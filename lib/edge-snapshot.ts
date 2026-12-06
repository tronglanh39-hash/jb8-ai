/**
 * JB8.ai — Cloudflare KV 边缘快照编译、读取与一键回滚工具（2026-12-06，visual-admin-seo 集成）。
 *
 * 来源：用户提供的 jb8-visual-admin-seo-starter 示意包 src/lib/edge-snapshot.ts，
 * 按 Phase A 结论改写（检查点 data-files/visual-admin-seo-20261206/PROGRESS.md）：
 * - 树里没有 cloudflare-env.d.ts，D1Database/KVNamespace 全局类型不存在；
 *   改用树里 lib/d1.ts 的 D1Like + 最小 KV 接口，绑定取法按 lib/uploads.ts 口径
 *   （getCloudflareContext().env），不引入新类型依赖。
 * - 账号当前 KV 命名空间为 0 个，wrangler.toml 无 EDGE_CONFIG_KV 绑定：
 *   绑定缺失时 fail-closed（抛明确错误），不静默回退 D1 全量读；创建命名空间
 *   与否由 CTO 定。
 * - D1 列已核对：nav_items / page_layouts.published_json（迁移 095 新增）/
 *   site_texts / system_settings kill_switch_% / edge_snapshot_versions（迁移 095 新建）。
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Like } from "./d1";
import {
  EdgeLocaleSnapshot,
  EdgeLocaleSnapshotSchema,
  type Locale,
} from "./admin-config-schema";

/** KV 最小读写面（只用到 get/put，与 Workers KVNamespace 子集同形）。 */
export interface KvLike {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
}

export interface EdgeEnv {
  DB: D1Like;
  EDGE_CONFIG_KV: KvLike;
}

const kvKeyForLocale = (locale: Locale) => `jb8:edge:snapshot:v1:${locale}`;

/**
 * 从请求上下文取边缘环境。DB 缺失返回 null（调用方按 DB_UNAVAILABLE 处理）；
 * KV 缺失时 EDGE_CONFIG_KV 为 null，由调用方决定 fail-closed 还是降级。
 */
export function getEdgeEnv(): { db: D1Like | null; kv: KvLike | null } {
  try {
    const ctx = getCloudflareContext();
    const env = ctx.env as unknown as { DB?: D1Like; EDGE_CONFIG_KV?: KvLike };
    return { db: env.DB ?? null, kv: env.EDGE_CONFIG_KV ?? null };
  } catch {
    return { db: null, kv: null };
  }
}

/**
 * 后台点击「发布」时调用：从 D1 聚合编译单份只读 JSON 写入 KV。
 * 前台读 KV 即可，零 D1 行读取压力。
 */
export async function rebuildEdgeSnapshot(
  env: EdgeEnv,
  locale: Locale,
  publishedBy: string
): Promise<EdgeLocaleSnapshot> {
  const [navRes, layoutRes, textRes, settingsRes, verRes] = await Promise.all([
    env.DB.prepare("SELECT * FROM nav_items WHERE visible = 1 ORDER BY sort_order ASC").all(),
    env.DB.prepare("SELECT page, published_json, version FROM page_layouts WHERE status = 'published'").all(),
    env.DB.prepare("SELECT page, key, value FROM site_texts WHERE locale = ? AND status = 'published'").bind(locale).all(),
    env.DB.prepare("SELECT key, value FROM system_settings WHERE key LIKE 'kill_switch_%'").all(),
    env.DB.prepare("SELECT bundle_version FROM edge_snapshot_versions WHERE locale = ?").bind(locale).first<{ bundle_version: number }>(),
  ]);

  const nextVersion = (verRes?.bundle_version ?? 0) + 1;
  const layouts: Record<string, unknown> = {};
  for (const row of layoutRes.results as Array<{ page: string; published_json: string | null; version: number }>) {
    if (row.published_json) {
      layouts[row.page] = JSON.parse(row.published_json);
    }
  }

  const siteTexts: Record<string, string> = {};
  for (const row of textRes.results as Array<{ page: string; key: string; value: string }>) {
    siteTexts[`${row.page}.${row.key}`] = row.value;
  }

  const killSwitches: Record<string, boolean> = {};
  for (const row of settingsRes.results as Array<{ key: string; value: string }>) {
    killSwitches[row.key] = row.value === "true" || row.value === "1";
  }

  const navItems = (navRes.results as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    href: String(r.href),
    sortOrder: Number(r.sort_order ?? 0),
    visible: Boolean(r.visible),
    devices: (r.devices as "all" | "desktop" | "mobile") ?? "all",
    authState: (r.auth_state as "all" | "guest" | "authenticated") ?? "all",
    labels: JSON.parse(String(r.labels ?? "{}")),
  }));

  const snapshot = EdgeLocaleSnapshotSchema.parse({
    locale,
    bundleVersion: nextVersion,
    generatedAt: new Date().toISOString(),
    navItems,
    layouts,
    siteTexts,
    killSwitches,
  });

  const payload = JSON.stringify(snapshot);
  const key = kvKeyForLocale(locale);
  await env.EDGE_CONFIG_KV.put(key, payload, { expirationTtl: 60 * 60 * 24 });

  const digestBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  const checksum = Array.from(new Uint8Array(digestBuf)).slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");

  await env.DB.prepare(
    `INSERT INTO edge_snapshot_versions (locale, bundle_version, kv_key, checksum, published_by)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(locale) DO UPDATE SET
       bundle_version = excluded.bundle_version,
       checksum = excluded.checksum,
       published_by = excluded.published_by,
       published_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
  ).bind(locale, nextVersion, key, checksum, publishedBy).run();

  return snapshot;
}

/**
 * 前台 SSR 读取：优先边缘 KV，未命中时兜底重建。
 * KV 未绑定时直接抛错（fail-closed，不静默回退 D1 全量读）。
 */
export async function getEdgeSnapshot(
  env: EdgeEnv,
  locale: Locale
): Promise<EdgeLocaleSnapshot> {
  const cached = await env.EDGE_CONFIG_KV.get(kvKeyForLocale(locale), "json");
  if (cached) {
    return cached as EdgeLocaleSnapshot;
  }
  return rebuildEdgeSnapshot(env, locale, "system-warmup");
}
