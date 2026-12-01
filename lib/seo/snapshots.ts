/**
 * JB8.ai — SEO 快照写入 + 位移检测（migration-061，Lane C）。
 *
 * 依据：docs/SEO_COMPETITOR_INTEL_DESIGN_20261130.md §7.3 / §7.7 / §10、
 * ~/workspace/data-files/seo-impl-20261201/SEO_IMPL_SPEC_20261201.md §8.5 / §8.6。
 *
 * 口径：
 * - result_count 只计 position >= 1 的项；SerpResultItem 中 result_type 为
 *   'people_also_ask' / 'related_search' 且 position 为 0 的项是 PAA / 相关搜索
 *   结构化字段，要入库（seo_snapshot_items），但不计入 result_count。
 * - 单次快照成本记 6 位小数（$0.0006 不得记成 0）；seo_provider_usage 日汇总记 2 位小数。
 * - 竞品域名自动入库：position >= 1 的非 JB8 域名 upsert，appearances +1，
 *   first_seen_at 保留。
 *
 * 偏离说明（Step 3 lane 未落盘，见文件头 TODO）：
 * lib/seo/providers.ts 的 recordCall 尚未落地、签名未在 spec 中定义，
 * 本文件先以内联 upsert 实现完全相同的日汇总语义（calls +1、日成本 2 位小数）；
 * providers.ts 落盘后把 recordProviderUsage 改为调 recordCall 即可。
 */
import { newId, nowIso, type D1Like } from "@/lib/d1";
import type {
  SeoKeywordTargetRow,
  SeoMovement,
  SerpResult,
} from "@/lib/seo/types";

export const JB8_DOMAIN = "jb8.ai";

/** 是否 JB8.ai 自有域名（jb8.ai 或 *.jb8.ai）。 */
export function isJb8Domain(domain: string): boolean {
  const d = domain.trim().toLowerCase();
  return d === JB8_DOMAIN || d.endsWith(`.${JB8_DOMAIN}`);
}

/** 单次成本记 6 位小数。 */
export function roundCost6(costUsd: number): number {
  return Math.round(costUsd * 1e6) / 1e6;
}

/** 日汇总成本记 2 位小数。 */
export function roundCost2(costUsd: number): number {
  return Math.round(costUsd * 100) / 100;
}

export interface RunSnapshotOpts {
  providerId: string;
  costUsd: number;
}

export interface RunSnapshotResult {
  snapshotId: string;
  capturedAt: string;
  status: "ok" | "partial" | "failed";
  resultCount: number;
  jb8Position: number | null;
}

/**
 * 写一次快照：seo_snapshots 头 + seo_snapshot_items 明细 + 目标行更新 +
 * 竞品域名自动入库 + 服务商用量日汇总。
 * result.status 为 'not_connected' 时不产生真实调用：只写一条 failed 头
 * （便于追溯），不写明细、不记用量、不更新目标行。
 */
export async function runSnapshot(
  db: D1Like,
  target: SeoKeywordTargetRow,
  result: SerpResult,
  opts: RunSnapshotOpts,
): Promise<RunSnapshotResult> {
  const snapshotId = newId("seosnap");
  const capturedAt = nowIso();
  const status: "ok" | "partial" | "failed" =
    result.status === "ok" || result.status === "partial" ? result.status : "failed";
  const counted = result.items.filter((it) => it.position >= 1);
  const costUsd = result.status === "not_connected" ? 0 : roundCost6(opts.costUsd);

  await db
    .prepare(
      "INSERT INTO seo_snapshots (id, target_id, provider_id, engine, captured_at, status, result_count, cost_usd, provider_ref, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(
      snapshotId,
      target.id,
      opts.providerId,
      target.engine,
      capturedAt,
      status,
      counted.length,
      costUsd,
      result.provider_ref ?? "",
      result.error ?? "",
    )
    .run();

  if (result.status !== "not_connected") {
    // 明细：全部入库（含 position 为 0 的 PAA / 相关搜索结构化字段）。
    for (const it of result.items) {
      const isJb8 = isJb8Domain(it.domain) ? 1 : 0;
      await db
        .prepare(
          "INSERT INTO seo_snapshot_items (id, snapshot_id, position, domain, url, title, description, result_type, serp_features, is_jb8) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          newId("seosnapitem"),
          snapshotId,
          it.position,
          it.domain,
          it.url,
          it.title ?? "",
          it.description ?? "",
          it.result_type ?? "organic",
          it.serp_features ?? "[]",
          isJb8,
        )
        .run();
    }

    // JB8 位置：position >= 1 的自有结果中最小名次；未进 TOP depth 则 NULL。
    const jb8Items = counted.filter((it) => isJb8Domain(it.domain));
    const jb8Position = jb8Items.length > 0 ? Math.min(...jb8Items.map((it) => it.position)) : null;

    await db
      .prepare("UPDATE seo_keyword_targets SET last_checked_at = ?, last_position = ?, updated_at = ? WHERE id = ?")
      .bind(capturedAt, jb8Position, capturedAt, target.id)
      .run();

    // 竞品域名自动入库：position >= 1 的非 JB8 域名，appearances +1，first_seen 保留。
    const seen = new Set<string>();
    for (const it of counted) {
      if (isJb8Domain(it.domain)) continue;
      const domain = it.domain.trim().toLowerCase();
      if (!domain) continue;
      seen.add(domain);
    }
    for (const domain of seen) {
      const now = nowIso();
      await db
        .prepare(
          "INSERT INTO seo_competitor_domains (id, domain, first_seen_at, appearances, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?) " +
            "ON CONFLICT(domain) DO UPDATE SET appearances = seo_competitor_domains.appearances + 1, updated_at = excluded.updated_at",
        )
        .bind(newId("seocomp"), domain, now, now, now)
        .run();
    }

    // 用量日汇总：每次真实调用记 1 次；日成本 2 位小数。
    // TODO(SEO Step 3)：lib/seo/providers.ts 落盘后改为调 recordCall。
    const date = capturedAt.slice(0, 10);
    await recordProviderUsage(db, opts.providerId, date, roundCost2(costUsd));

    return { snapshotId, capturedAt, status, resultCount: counted.length, jb8Position };
  }

  return { snapshotId, capturedAt, status, resultCount: 0, jb8Position: null };
}

/**
 * 服务商用量日汇总（内联实现，与 providers.ts recordCall 同语义）。
 * 导出以便 providers.ts 落盘后比对 / 单测复用。
 */
export async function recordProviderUsage(
  db: D1Like,
  providerId: string,
  date: string,
  costUsd2dp: number,
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO seo_provider_usage (id, provider_id, date, calls, cost_usd) VALUES (?, ?, ?, 1, ?) " +
        "ON CONFLICT(provider_id, date) DO UPDATE SET calls = seo_provider_usage.calls + 1, cost_usd = ROUND(seo_provider_usage.cost_usd + excluded.cost_usd, 2)",
    )
    .bind(newId("seousg"), providerId, date, costUsd2dp)
    .run();
}

const MOVEMENT_THRESHOLDS = [50, 20, 10, 3] as const;

async function jb8PositionOfSnapshot(db: D1Like, snapshotId: string): Promise<number | null> {
  const row = await db
    .prepare(
      "SELECT MIN(position) AS p FROM seo_snapshot_items WHERE snapshot_id = ? AND is_jb8 = 1 AND position >= 1",
    )
    .bind(snapshotId)
    .first<{ p: number | null }>();
  return row?.p ?? null;
}

/**
 * 位移检测：取该目标最近两次快照的 JB8 位置，对 TOP 50/20/10/3 四档各生成
 * 进入 / 跌出事件。之前在档外或 NULL、现在在档内为 enter；反之为 exit；
 * 无变化不生成；只有一次快照时返回 []。
 */
export async function detectMovements(db: D1Like, targetId: string): Promise<SeoMovement[]> {
  const target = await db
    .prepare("SELECT id, keyword_text, engine, locale FROM seo_keyword_targets WHERE id = ?")
    .bind(targetId)
    .first<{ id: string; keyword_text: string; engine: string; locale: string }>();
  if (!target) return [];

  const snaps = await db
    .prepare(
      "SELECT id, captured_at FROM seo_snapshots WHERE target_id = ? ORDER BY captured_at DESC, id DESC LIMIT 2",
    )
    .bind(targetId)
    .all<{ id: string; captured_at: string }>();
  if (snaps.results.length < 2) return [];

  const [latest, prev] = snaps.results;
  const toPos = await jb8PositionOfSnapshot(db, latest.id);
  const fromPos = await jb8PositionOfSnapshot(db, prev.id);

  const out: SeoMovement[] = [];
  for (const t of MOVEMENT_THRESHOLDS) {
    const wasIn = fromPos !== null && fromPos <= t;
    const isIn = toPos !== null && toPos <= t;
    if (!wasIn && isIn) {
      out.push({
        target_id: targetId,
        keyword_text: target.keyword_text,
        engine: target.engine,
        locale: target.locale,
        threshold: t,
        direction: "enter",
        from_position: fromPos,
        to_position: toPos,
        captured_at: latest.captured_at,
      });
    } else if (wasIn && !isIn) {
      out.push({
        target_id: targetId,
        keyword_text: target.keyword_text,
        engine: target.engine,
        locale: target.locale,
        threshold: t,
        direction: "exit",
        from_position: fromPos,
        to_position: toPos,
        captured_at: latest.captured_at,
      });
    }
  }
  return out;
}
