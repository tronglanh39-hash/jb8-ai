/**
 * JB8.ai — Worker scheduled 处理器（Cloudflare Cron Trigger 入口）。
 *
 * 背景：/api/cron/originality-scan 的定时扫（每 30 分钟）需要一个触发器。
 * opennextjs-cloudflare 生成的 `.open-next/worker.js` 没有 `scheduled`
 * 处理器，且每次构建都会被适配器模板覆盖；适配器本身也无 scheduled 挂钩
 * （defineCloudflareConfig 无此选项，1.20.18 已核实）。因此 wrangler.toml
 * 的 `main` 指到仓库内的 `worker-entry.mjs`，由它 re-export 生成 worker
 * 并挂本模块的 scheduled 处理器；构建产物本身不动。
 *
 * 本模块直接调函数，不走 HTTP 自调、不拼 Bearer（scheduled 事件已在
 * Worker 内、有 env 权限）：originality-scan 调
 * `scanInReviewOriginality(env.DB)`；cex-reserves（每日 02:00 UTC）调
 * `collectCexReserves(env.DB)`（2026-12-04 瘦身后轻采集接线：每家只拉
 * /tvl 约 18 字节，Worker 内可跑完；30D 净流入 Worker 内无值，VM 侧全量补）。
 * 平台动态翻译扫（迁移 080）：同一触发器内补译最近 7 天已发布、尚缺译文的
 * 官方动态（每次最多 2 条）；AI 不可用 / 表未建时跳过，不影响原扫描。
 * 定时发布（决策包第 2 项，2026-12-05）：同一触发器内直调
 * `publishDueArticles(env.DB, PUBLISH_DUE_SCHEDULER_ACTOR)`（lib/cms-publish-due.ts，
 * 鉴权方案 C：内部直调，不走 HTTP、不拼 Bearer），到期排期每 30 分钟
 * 发布一次；独立 try/catch，失败不影响原扫描的 ok。
 */
import { scanInReviewOriginality } from "./seo/originality-scan";
import { collectCexReserves } from "./cex-reserves";
import { PUBLISH_DUE_SCHEDULER_ACTOR, publishDueArticles, type PublishDueResult } from "./cms-publish-due";
import type { D1Like } from "./d1";
import { sweepUpdateTranslations } from "./update-translations";
import type { AiBinding } from "./workers-ai";

/** originality-scan 的 cron 表达式（须与 wrangler.toml [triggers] 一致）。 */
export const ORIGINALITY_SCAN_CRON = "*/30 * * * *";

/** cex-reserves 的 cron 表达式（须与 wrangler.toml [triggers] 一致）。 */
export const CEX_RESERVES_CRON = "0 2 * * *";

/** scheduled 处理器需要的 env 子集（Worker env.DB 即 D1 绑定，env.AI 即 Workers AI 绑定）。 */
export interface WorkerScheduledEnv {
  DB?: D1Like;
  AI?: AiBinding;
}

export interface ScheduledOutcome {
  ok: boolean;
  /** 非 originality-scan 触发器时填跳过原因，本次不跑。 */
  skipped?: string;
  /** 失败原因（DB 缺失或扫描抛错）。 */
  error?: string;
  /** 扫描汇总（仅成功跑完时有）。 */
  result?: Awaited<ReturnType<typeof scanInReviewOriginality>>;
  /** 储备金采集汇总（仅 cex-reserves 触发器跑完时有）。 */
  cexReserves?: Awaited<ReturnType<typeof collectCexReserves>>;
  /** 平台动态翻译扫汇总（AI 不可用 / 表未建时为跳过原因，不影响 ok）。 */
  translationSweep?: Awaited<ReturnType<typeof sweepUpdateTranslations>>;
  /** 定时发布汇总（失败时为跳过原因，不影响 ok）。 */
  publishDue?: PublishDueResult | { skipped: string };
}

/**
 * 储备金轻采集（每日 02:00 UTC）：直接调 collectCexReserves，不走 HTTP
 * 端口、不拼 CRON_SECRET（scheduled 事件已在 Worker 内）。失败返回
 * ok:false（不抛错，避免触发器误判为 Worker 崩溃）；成功返回汇总。
 * 注意：轻采集只写总额/24h 变化/时间戳，30D 净流入记 null，须 VM 侧全量
 * 补；勿与 VM 全量同日双写同一快照（轻量行会以 null 覆盖净流入字段）。
 */
async function runCexReserves(env: WorkerScheduledEnv): Promise<ScheduledOutcome> {
  const db = env.DB;
  if (!db) {
    console.error("[worker-scheduled] cex-reserves 跳过：DB 绑定缺失");
    return { ok: false, error: "DB_UNAVAILABLE" };
  }
  let result: Awaited<ReturnType<typeof collectCexReserves>>;
  try {
    result = await collectCexReserves(db);
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e ?? "");
    console.error(`[worker-scheduled] cex-reserves 失败：${error}`);
    return { ok: false, error };
  }
  if (!result.ok) {
    console.error(`[worker-scheduled] cex-reserves 失败：${result.error ?? "采集失败"}`);
    return { ok: false, error: result.error ?? "采集失败", cexReserves: result };
  }
  console.log(
    `[worker-scheduled] cex-reserves 完成：snapshotDate=${result.snapshotDate} ` +
      `updated=${result.updated.length} failed=${result.failed.length}`,
  );
  return { ok: true, cexReserves: result };
}

/**
 * Cron 触发入口：按 cron 表达式分流——cex-reserves 触发器跑储备金轻采集，
 * originality-scan 触发器（或无 cron 参数的本地/测试调用）跑原创性扫描；
 * 其他 cron 一律跳过；DB 缺失时记日志并返回失败（不抛错，避免触发器误判
 * 为 Worker 崩溃）。
 */
export async function handleScheduled(
  env: WorkerScheduledEnv,
  cron?: string,
): Promise<ScheduledOutcome> {
  if (cron === CEX_RESERVES_CRON) {
    return runCexReserves(env);
  }
  if (cron !== undefined && cron !== ORIGINALITY_SCAN_CRON) {
    return { ok: true, skipped: `非 originality-scan 触发器（cron=${cron}），跳过` };
  }
  const db = env.DB;
  if (!db) {
    console.error("[worker-scheduled] originality-scan 跳过：DB 绑定缺失");
    return { ok: false, error: "DB_UNAVAILABLE" };
  }
  let result: Awaited<ReturnType<typeof scanInReviewOriginality>> | undefined;
  try {
    result = await scanInReviewOriginality(db);
    console.log(
      `[worker-scheduled] originality-scan 完成：checked=${result.checked.length} ` +
        `failed=${result.failed.length} capped=${result.capped} run_recorded=${result.run_recorded}`,
    );
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e ?? "");
    console.error(`[worker-scheduled] originality-scan 失败：${error}`);
    return { ok: false, error };
  }
  // 平台动态翻译扫（迁移 080）：与原扫描同触发器、独立 try/catch；
  // AI 不可用 / 表未建时跳过，不影响本次 cron 的 ok。
  let translationSweep: Awaited<ReturnType<typeof sweepUpdateTranslations>> | undefined;
  try {
    translationSweep = await sweepUpdateTranslations(env.AI ?? null, db);
    console.log(
      `[worker-scheduled] 动态翻译扫完成：checked=${translationSweep.checked} ` +
        `translated=${translationSweep.translated} failed=${translationSweep.failed}` +
        (translationSweep.skipped ? ` skipped=${translationSweep.skipped}` : ""),
    );
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e ?? "");
    console.error(`[worker-scheduled] 动态翻译扫失败：${error}`);
    translationSweep = { ok: false, checked: 0, translated: 0, failed: 0, skipped: error };
  }
  // 定时发布（决策包第 2 项，鉴权方案 C）：与原扫描同触发器、独立 try/catch；
  // 失败只记日志，不影响本次 cron 的 ok。
  let publishDue: PublishDueResult | { skipped: string } | undefined;
  try {
    publishDue = await publishDueArticles(db, PUBLISH_DUE_SCHEDULER_ACTOR);
    console.log(
      `[worker-scheduled] 定时发布完成：published=${publishDue.published.length} ` +
        `skipped=${publishDue.skipped.length}`,
    );
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e ?? "");
    console.error(`[worker-scheduled] 定时发布失败：${error}`);
    publishDue = { skipped: error };
  }
  return { ok: true, result, translationSweep, publishDue };
}
