/**
 * JB8.ai — SEO 竞品情报：服务商读写 + 状态机 + 成本记账（migration-061）。
 *
 * 护栏（实施细化方案 §5 / 设计 §5.2）：
 * - 月调用达免费额度 80% 告警、100% 停非核心快照（TOP 3 紧盯与新文章首月快照除外）；
 *   本模块只提供额度状态查询（getQuotaState），停不停由调用方（快照触发）执行，
 *   超额度不得自动转付费，也不得自动切换 provider。
 * - 连续失败 3 次自动 status='failed'（PROVIDER_FAIL_LIMIT）。
 * - 成本口径：单次调用记 6 位小数，seo_provider_usage 日汇总记 2 位小数。
 * - 成功不自动恢复 status（failed 须人工复核后手动恢复）；成功只清 fail_count、
 *   写 last_success_at。
 * - 探针成功翻转（markProviderConnected，G2 / CTO 定夺）：仅 not_connected →
 *   connected（真实调用成功后）；failed 不自动恢复（须人工复核），degraded /
 *   pending_phase2 不动；种子行一律 not_connected，不得预填 connected。
 */
import { newId, nowIso, type D1Like } from "@/lib/d1";
import {
  PROVIDER_FAIL_LIMIT,
  QUOTA_STOP_RATIO,
  QUOTA_WARN_RATIO,
  type SeoProviderRow,
} from "./types";

export interface RecordCallInput {
  providerId: string;
  /** 本次调用次数（一次快照调用通常为 1）。 */
  calls: number;
  /** 本次调用成本（美元；内部按 6 位小数计，汇总时按 2 位小数）。 */
  costUsd: number;
  /** 服务商侧任务/调用 ID（验收凭证；记入快照头，不记入日汇总表）。 */
  providerRef: string;
  /** 本次调用是否成功。 */
  ok: boolean;
  /** 失败时的错误信息（记入 last_error）。 */
  error?: string;
}

export interface RecordCallResult {
  providerId: string;
  date: string;
  calls: number;
  /** 本次成本（美元，6 位小数）。 */
  costUsd: number;
  providerRef: string;
  /** 成功后为 0；失败后为累计连续失败次数；服务商行不存在时为 null。 */
  failCount: number | null;
  /** 调用后的服务商状态；服务商行不存在时为 null。 */
  status: string | null;
}

export interface QuotaState {
  /** 当月已用调用次数。 */
  used: number;
  /** 月免费额度（0 表示该服务商未设定免费额度，不做额度拦截）。 */
  quota: number;
  /** used / quota；quota 为 0 时为 0。 */
  ratio: number;
  /** ratio >= 0.8（告警）。 */
  warn: boolean;
  /** ratio >= 1（停非核心快照）。 */
  stop: boolean;
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** 取服务商行；不存在返回 null（不编造）。 */
export async function getProvider(db: D1Like, id: string): Promise<SeoProviderRow | null> {
  return db
    .prepare("SELECT * FROM seo_providers WHERE id = ?")
    .bind(id)
    .first<SeoProviderRow>();
}

/** 服务商列表（按 id 排序）。 */
export async function listProviders(db: D1Like): Promise<SeoProviderRow[]> {
  const { results } = await db
    .prepare("SELECT * FROM seo_providers ORDER BY id")
    .all<SeoProviderRow>();
  return results;
}

/**
 * 记一次服务商调用：写 seo_provider_usage 日汇总（按 (provider_id, date) 累加），
 * 并更新服务商状态机。成功则 fail_count=0、last_success_at=now；
 * 失败则 fail_count+1、last_error 记下，连续 3 次失败自动 status='failed'。
 * 超额度不做任何自动切换或转付费动作。
 */
export async function recordCall(db: D1Like, input: RecordCallInput): Promise<RecordCallResult> {
  const now = nowIso();
  const date = now.slice(0, 10);
  const cost6 = round6(input.costUsd);
  const calls = Math.max(0, Math.trunc(input.calls));
  // 日汇总：INSERT ... ON CONFLICT 累加（单次 6 位小数计入，日汇总 2 位小数）。
  await db
    .prepare(
      `INSERT INTO seo_provider_usage (id, provider_id, date, calls, cost_usd, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(provider_id, date) DO UPDATE SET
         calls = seo_provider_usage.calls + excluded.calls,
         cost_usd = ROUND(seo_provider_usage.cost_usd + excluded.cost_usd, 2)`,
    )
    .bind(newId("seouse"), input.providerId, date, calls, round2(cost6), now)
    .run();

  const provider = await getProvider(db, input.providerId);
  if (!provider) {
    return { providerId: input.providerId, date, calls, costUsd: cost6, providerRef: input.providerRef, failCount: null, status: null };
  }
  if (input.ok) {
    await db
      .prepare("UPDATE seo_providers SET fail_count = 0, last_success_at = ?, last_error = '', updated_at = ? WHERE id = ?")
      .bind(now, now, input.providerId)
      .run();
    return { providerId: input.providerId, date, calls, costUsd: cost6, providerRef: input.providerRef, failCount: 0, status: provider.status };
  }
  const failCount = provider.fail_count + 1;
  const status = failCount >= PROVIDER_FAIL_LIMIT ? "failed" : provider.status;
  await db
    .prepare("UPDATE seo_providers SET fail_count = ?, last_error = ?, status = ?, updated_at = ? WHERE id = ?")
    .bind(failCount, input.error ?? "", status, now, input.providerId)
    .run();
  return { providerId: input.providerId, date, calls, costUsd: cost6, providerRef: input.providerRef, failCount, status };
}

export interface MarkConnectedResult {
  providerId: string;
  /** 翻转前状态；服务商行不存在时为 null。 */
  previousStatus: string | null;
  /** 是否发生了翻转（仅 not_connected → connected 为 true）。 */
  flipped: boolean;
  /** 翻转后状态；服务商行不存在时为 null。 */
  status: string | null;
}

/**
 * 探针成功翻转（G2 / CTO 定夺）：真实调用成功后才可把服务商翻为 connected。
 * 仅当当前状态为 not_connected 时翻转（写 status='connected'、fail_count=0、
 * last_success_at=now、last_error 清空）；failed 不自动恢复（须人工复核后手动
 * 恢复），degraded / pending_phase2 / 已 connected 均不动；行不存在返回
 * flipped=false、status=null（不编造）。
 */
export async function markProviderConnected(
  db: D1Like,
  providerId: string,
): Promise<MarkConnectedResult> {
  const provider = await getProvider(db, providerId);
  if (!provider) {
    return { providerId, previousStatus: null, flipped: false, status: null };
  }
  if (provider.status !== "not_connected") {
    return { providerId, previousStatus: provider.status, flipped: false, status: provider.status };
  }
  const now = nowIso();
  await db
    .prepare("UPDATE seo_providers SET status = 'connected', fail_count = 0, last_success_at = ?, last_error = '', updated_at = ? WHERE id = ?")
    .bind(now, now, providerId)
    .run();
  return { providerId, previousStatus: "not_connected", flipped: true, status: "connected" };
}

/**
 * 当月免费额度状态：used 为本月 seo_provider_usage calls 之和。
 * 服务商行不存在返回 null；monthly_free_quota 为 0 时不限额（warn/stop 均为 false）。
 */
export async function getQuotaState(db: D1Like, providerId: string): Promise<QuotaState | null> {
  const provider = await getProvider(db, providerId);
  if (!provider) return null;
  const month = nowIso().slice(0, 7);
  const row = await db
    .prepare("SELECT COALESCE(SUM(calls), 0) AS used FROM seo_provider_usage WHERE provider_id = ? AND date LIKE ?")
    .bind(providerId, `${month}%`)
    .first<{ used: number }>();
  const used = row?.used ?? 0;
  const quota = provider.monthly_free_quota;
  const ratio = quota > 0 ? used / quota : 0;
  return {
    used,
    quota,
    ratio,
    warn: quota > 0 && ratio >= QUOTA_WARN_RATIO,
    stop: quota > 0 && ratio >= QUOTA_STOP_RATIO,
  };
}
