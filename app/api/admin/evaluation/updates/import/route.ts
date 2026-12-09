/**
 * POST /api/admin/evaluation/updates/import — 批量导入动态批次（§3.2 格式）。
 * 模式与六维导入 API 一致：先逐项校验、整批拒绝不写半批 → dryRun 只返回
 * 统计（管理端预览用；自动化采集脚本不再发 dryRun，提交自带全量校验、
 * 失败零写，见 1102 P0-2）→ 提交时逐条定状态（2026-12-02 用户定：
 * 实时采集实时发布——verified → published 直接发布；未核实 → draft，
 * 永不自动发布）→ 去重两道：URL 去重（只查本批 URL，1102 P0-1；ON CONFLICT
 * (platform_slug, url) DO NOTHING，重导入不重复）+ 内容去重（同平台、
 * publishedAt ±2h 窗口内标题归一化相同即跳过，防 TG 腿与回填腿同一事件
 * 各用一种 URL 入库的跨渠道重复，见 Binance 469/501 等 6 组）→ 写一条
 * update_import 审计 + 通用 audit()。审计 platform_slug 取首条品牌 slug，
 * new_value 写批次摘要（方案 §2.4 二选一之其一）。新发布动态的翻译全改
 * 异步 pending 入队，由每 30 分钟定时扫补译（1102 P0-3），不再在请求内
 * 同步调 AI。
 */
import { guard, ok, fail, parseBody, audit, revalidateEvaluationHub, revalidatePlatformDetail } from "../../../_lib";
import type { D1Like } from "@/lib/d1";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import { isUpdatesUnavailableError } from "@/lib/evaluation-updates";
import { validateUpdatesBatch, normalizeUpdateTitle, isContentDuplicateWindow } from "@/lib/evaluation-updates-import";
import { enqueueUpdateTranslations } from "@/lib/update-translations";

export const dynamic = "force-dynamic";

/**
 * 采集运行记录（设计文档 §2.3，迁移 071 evaluation_collection_runs）。
 * 每次导入（成功或失败）写一行，公开读只暴露最近一条成功/失败的时间戳
 * （GET /api/evaluation/updates 的 lastCollectedAt / lastRunStatus）。
 * 失败写行本身失败也不阻塞主流程：表未建（迁移 071 未应用）时直接静默，
 * 调用方一律不处理返回值、不 try/catch。
 */
interface CollectionRun {
  platformSlug: string;
  batch: string;
  status: "success" | "failed";
  published: number;
  draft: number;
  skipped: number;
  error?: string | null;
  runBy: string;
}

/** 采集运行记录行对应的 INSERT 语句（1102 P0-4：多行可一次 db.batch 提交）。 */
function collectionRunStatement(db: D1Like, run: CollectionRun) {
  return db
    .prepare(
      `INSERT INTO evaluation_collection_runs
       (platform_slug, batch, status, items_published, items_draft, items_skipped, error, run_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      run.platformSlug,
      run.batch,
      run.status,
      run.published,
      run.draft,
      run.skipped,
      run.error ?? null,
      run.runBy,
    );
}

async function recordCollectionRun(db: D1Like, run: CollectionRun): Promise<void> {
  try {
    await collectionRunStatement(db, run).run();
  } catch {
    // 写行失败不阻塞导入主流程（表未建时即走这里）。
  }
}

/** 一次提交多行采集运行记录（1102 P0-4：成功路径每品牌 + 汇总共 s+1 行，逐条 await 改一次 batch）。 */
async function recordCollectionRuns(db: D1Like, runs: CollectionRun[]): Promise<void> {
  if (runs.length === 0) return;
  try {
    await db.batch(runs.map((run) => collectionRunStatement(db, run)));
  } catch {
    // 写行失败不阻塞导入主流程（表未建时即走这里）。
  }
}

interface AccountRow {
  id: number;
  platformSlug: string;
  channel: string;
  handle: string;
  isOfficial: number;
  autoPublish: number;
}

function accountKey(slug: string, channel: string, handle: string) {
  return `${slug}\n${channel}\n${handle}`;
}

export async function POST(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  const doc =
    body && typeof body === "object" && !Array.isArray(body) && "doc" in body
      ? (body as Record<string, unknown>).doc
      : body;
  const dryRun =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>).dryRun === true
      : false;
  const v = validateUpdatesBatch(doc);
  const batch =
    doc && typeof doc === "object" && !Array.isArray(doc) && typeof (doc as Record<string, unknown>).batch === "string"
      ? ((doc as Record<string, unknown>).batch as string)
      : "manual";
  if (!v.ok) {
    // 校验失败也记一行 failed（品牌未知时记全站汇总行 slug = ''），失败本身
    // 有记录，前端才能区分“采集失败”和“无新内容”（设计文档 §2.3 / §5.4）。
    await recordCollectionRun(g.db, {
      platformSlug: "",
      batch,
      status: "failed",
      published: 0,
      draft: 0,
      skipped: 0,
      error: v.errors[0]?.slice(0, 200) ?? "校验失败",
      runBy: g.user.email,
    });
    return fail("VALIDATION", v.errors.join("；"), 400);
  }

  try {
    // 账号匹配（本批次涉及的品牌）与已存在 URL（去重）。
    const slugs = [...new Set(v.items.map((i) => i.platformSlug))];
    const placeholders = slugs.map(() => "?").join(",");
    const { results: accountRows } = await g.db
      .prepare(
        `SELECT id, platform_slug AS platformSlug, channel, handle,
          is_official AS isOfficial, auto_publish AS autoPublish
         FROM evaluation_accounts WHERE platform_slug IN (${placeholders})`,
      )
      .bind(...slugs)
      .all<AccountRow>();
    const accounts = new Map<string, AccountRow>();
    for (const a of accountRows) accounts.set(accountKey(a.platformSlug, a.channel, a.handle), a);
    // 1102 P0-1：去重只取本批 URL。旧查询 `WHERE platform_slug IN (...)`
    // 取回品牌全部历史 URL，结果集随表增长而无界（解析量随表长大）。
    // 新查询按品牌分组 `platform_slug = ? AND url IN (本批 urls)`，
    // 结果集 O(本批)；(platform_slug, url) 唯一约束（迁移 066）即索引，
    // 前缀查找可用，无需新迁移。
    const existing = new Set<string>();
    const urlsBySlug = new Map<string, string[]>();
    for (const item of v.items) {
      const list = urlsBySlug.get(item.platformSlug) ?? [];
      list.push(item.url);
      urlsBySlug.set(item.platformSlug, list);
    }
    for (const [slug, urls] of urlsBySlug) {
      const uniqueUrls = [...new Set(urls)];
      const urlPlaceholders = uniqueUrls.map(() => "?").join(",");
      const { results: existingRows } = await g.db
        .prepare(
          `SELECT url FROM evaluation_updates WHERE platform_slug = ? AND url IN (${urlPlaceholders})`,
        )
        .bind(slug, ...uniqueUrls)
        .all<{ url: string }>();
      for (const r of existingRows) existing.add(`${slug}\n${r.url}`);
    }

    // 内容去重第二道（Binance 跨渠道重复 6 组，2026-12-09）：TG 腿把帖内嵌
    // 公告链接入库、回填腿把同一帖以 t.me 链接入库，URL 去重拦不住。按品牌
    // 取本批时间窗内的候选行（已发布与草稿都算；归档不算），内存里按归一化
    // 标题 + publishedAt ±2h 窗口比对。预查范围 = 本批时段 ±2h 再扩到整日
    // （覆盖一方为 UTC 午夜日期精度行的同日情形），另加 5 分钟余量防 ISO
    // 字符串格式（带/不带毫秒）边界比较漏行；候选集 O(本批时间窗)，不扫
    // 全表，与 P0-1 同模式叠加、无冲突。ON CONFLICT 兜底仍在。
    interface ContentCandidate {
      normTitle: string;
      publishedAt: string;
    }
    const contentCandidates = new Map<string, ContentCandidate[]>();
    for (const slug of urlsBySlug.keys()) {
      const times = v.items
        .filter((i) => i.platformSlug === slug)
        .map((i) => new Date(i.publishedAt).getTime());
      const minT = Math.min(...times);
      const maxT = Math.max(...times);
      const dayStart = new Date(minT);
      dayStart.setUTCHours(0, 0, 0, 0);
      const dayEnd = new Date(maxT);
      dayEnd.setUTCHours(23, 59, 59, 999);
      const low = new Date(Math.min(minT - 2 * 60 * 60 * 1000, dayStart.getTime()) - 5 * 60 * 1000).toISOString();
      const high = new Date(Math.max(maxT + 2 * 60 * 60 * 1000, dayEnd.getTime()) + 5 * 60 * 1000).toISOString();
      const { results: candRows } = await g.db
        .prepare(
          `SELECT title, published_at AS publishedAt FROM evaluation_updates
           WHERE platform_slug = ? AND status IN ('published', 'draft')
           AND published_at >= ? AND published_at <= ?`,
        )
        .bind(slug, low, high)
        .all<{ title: string; publishedAt: string }>();
      contentCandidates.set(
        slug,
        candRows
          .map((r) => ({ normTitle: normalizeUpdateTitle(r.title), publishedAt: r.publishedAt }))
          .filter((c) => c.normTitle !== ""),
      );
    }
    // 批内已接纳条（防双腿同批：同一批里先收的公告 URL 版，后到的 t.me 版
    // 在库里还查不到，须与批内已接纳条比对）。
    const acceptedInBatch = new Map<string, ContentCandidate[]>();
    const isContentDuplicate = (slug: string, normTitle: string, publishedAt: string): boolean => {
      if (normTitle === "") return false;
      const pools = [
        ...(contentCandidates.get(slug) ?? []),
        ...(acceptedInBatch.get(slug) ?? []),
      ];
      return pools.some(
        (c) => c.normTitle === normTitle && isContentDuplicateWindow(c.publishedAt, publishedAt),
      );
    };

    // 逐条定状态（2026-12-02 用户定：实时采集实时发布——已核实 verified
    // → 导入即 published 直接发布；未核实 → draft，永不自动发布。
    // kind（official/hot）与账号 auto_publish 不再做门控，核实即唯一标准；
    // account 仍匹配，仅用于落库 account_id（前台展示账号名）。
    // 跳过优先级：URL 重复先于内容重复（同一条重导入时 URL 已命中，
    // 不再重复计内容跳过）；内容重复计 skippedContentDuplicate，不入库。
    const plan = v.items.map((item) => {
      const duplicate = existing.has(`${item.platformSlug}\n${item.url}`);
      const normTitle = normalizeUpdateTitle(item.title);
      const contentDuplicate = !duplicate && isContentDuplicate(item.platformSlug, normTitle, item.publishedAt);
      if (!duplicate && !contentDuplicate) {
        const list = acceptedInBatch.get(item.platformSlug) ?? [];
        list.push({ normTitle, publishedAt: item.publishedAt });
        acceptedInBatch.set(item.platformSlug, list);
      }
      let account: AccountRow | undefined;
      if (item.accountHandle) {
        account = accounts.get(accountKey(item.platformSlug, item.channel, item.accountHandle));
      }
      const publishable = !duplicate && !contentDuplicate && item.verified;
      return {
        item,
        accountId: account?.id ?? null,
        duplicate,
        contentDuplicate,
        status: publishable ? "published" : ("draft" as const),
      };
    });
    const skippedDuplicate = plan.filter((p) => p.duplicate).length + v.duplicateInDoc;
    const skippedContentDuplicate = plan.filter((p) => p.contentDuplicate).length;
    const publishable = plan.filter((p) => !p.duplicate && !p.contentDuplicate && p.status === "published").length;
    const drafts = plan.filter((p) => !p.duplicate && !p.contentDuplicate && p.status === "draft").length;
    const stats = {
      batch,
      items: v.items.length,
      publishable,
      drafts,
      skippedDuplicate,
      skippedContentDuplicate,
    };
    if (dryRun) return ok(stats);

    const toInsert = plan.filter((p) => !p.duplicate && !p.contentDuplicate);
    // 分批写入（每批 ≤50 条），ON CONFLICT 兜底去重（防并发重复）。
    const CHUNK = 50;
    for (let i = 0; i < toInsert.length; i += CHUNK) {
      const chunk = toInsert.slice(i, i + CHUNK);
      await g.db.batch(
        chunk.map((p) =>
          g.db
            .prepare(
              `INSERT INTO evaluation_updates
               (platform_slug, module, account_id, channel, kind, title, summary, url,
                media_url, published_at, status, sort_order, is_pinned, source_batch, verified)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
               ON CONFLICT(platform_slug, url) DO NOTHING`,
            )
            .bind(
              p.item.platformSlug, p.item.module, p.accountId, p.item.channel, p.item.kind,
              p.item.title, p.item.summary, p.item.url, p.item.mediaUrl, p.item.publishedAt,
              p.status, batch, p.item.verified ? 1 : 0,
            ),
        ),
      );
    }
    const first = v.items[0];
    // 1102 P0-3：新发布动态的翻译全改异步 pending 入队，不再在请求内同步调 AI
    // （同步翻译每条最多约 17 次 Workers AI 子请求，单请求最多约 34 次，是
    // 单请求 CPU 的大头之一）。pending 行由每 30 分钟的定时扫
    // （lib/worker-scheduled.ts → sweepUpdateTranslations，每轮最多 2 条）
    // 补齐；读路径缺行回退原文，非中文页短暂显示原文，不空白。
    // 兜底口径：典型批次（≤2 条已发布）30 分钟内补齐；单批大发布（>2 条）
    // 按 2 条/轮消化，最迟约 2 小时；单条发布路径仍同步译，不受影响。
    try {
      const publishedPlan = plan.filter((p) => !p.duplicate && !p.contentDuplicate && p.status === "published");
      if (publishedPlan.length > 0) {
        const orConds = publishedPlan.map(() => "(platform_slug = ? AND url = ?)").join(" OR ");
        const orArgs = publishedPlan.flatMap((p) => [p.item.platformSlug, p.item.url]);
        const { results: insertedRows } = await g.db
          .prepare(
            `SELECT id, title, summary FROM evaluation_updates WHERE ${orConds}`,
          )
          .bind(...orArgs)
          .all<{ id: number; title: string; summary: string | null }>();
        for (const row of insertedRows) {
          await enqueueUpdateTranslations(g.db, row);
        }
      }
    } catch {
      // 翻译入队失败不阻塞导入。
    }
    const summary = JSON.stringify({ ...stats, published: publishable, drafts });
    await g.db.batch([
      evalAuditStatement(g.db, {
        platformSlug: first.platformSlug,
        module: first.module,
        action: "update_import",
        fieldName: "batch",
        oldValue: null,
        newValue: summary,
        operator: g.user.email,
      }),
    ]);
    await audit(g.db, g.user, "evaluation_updates_import", "evaluation_updates", batch, null, JSON.parse(summary), req);
    if (publishable > 0) {
      revalidateEvaluationHub();
      const publishedSlugs = [...new Set(plan.filter((p) => p.status === "published").map((p) => p.item.platformSlug))];
      for (const slug of publishedSlugs) revalidatePlatformDetail(slug);
    }
    // 成功后写 success 行：每品牌一行（公开读按品牌查）+ 全站汇总行（slug = ''）。
    // v1 无需通知推送层：SSE 服务端每 5 秒轮询 D1 即能发现新已发布行
    // （设计文档 §3.4），不要在这里加 notify 调用，防后人重复做。
    // 1102 P0-4：s+1 行一次 db.batch 提交，不再逐条 await。
    const runRows: CollectionRun[] = slugs.map((slug) => {
      const rows = plan.filter((p) => p.item.platformSlug === slug);
      return {
        platformSlug: slug,
        batch,
        status: "success" as const,
        published: rows.filter((p) => !p.duplicate && !p.contentDuplicate && p.status === "published").length,
        draft: rows.filter((p) => !p.duplicate && !p.contentDuplicate && p.status === "draft").length,
        skipped: rows.filter((p) => p.duplicate || p.contentDuplicate).length,
        runBy: g.user.email,
      };
    });
    runRows.push({
      platformSlug: "",
      batch,
      status: "success",
      published: publishable,
      draft: drafts,
      skipped: skippedDuplicate + skippedContentDuplicate,
      runBy: g.user.email,
    });
    await recordCollectionRuns(g.db, runRows);
    return ok({ ...stats, published: publishable });
  } catch (e) {
    // 写入异常也记一行 failed（不阻塞错误本身的返回；表未建时写行静默失败）。
    await recordCollectionRun(g.db, {
      platformSlug: "",
      batch,
      status: "failed",
      published: 0,
      draft: 0,
      skipped: 0,
      error: (e instanceof Error ? e.message : String(e)).slice(0, 200),
      runBy: g.user.email,
    });
    if (isUpdatesUnavailableError(e)) {
      return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
