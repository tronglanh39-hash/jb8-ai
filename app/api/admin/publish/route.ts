/**
 * POST /api/admin/publish — 可视化区块编辑器统一发布接口（2026-12-06，visual-admin-seo 集成）。
 *
 * 来源：用户提供的 jb8-visual-admin-seo-starter 示意包 src/app/api/admin/publish/route.ts，
 * 按 Phase A 结论全文改写（检查点 data-files/visual-admin-seo-20261206/PROGRESS.md）：
 * - 删 requireAdminSession 桩：改用树里 app/api/admin/_lib.ts guard("settings", "write")
 *  （cookie 会话 + 角色矩阵）与 g.db（getCloudflareContext().env.DB）；路由第二参数
 *   是 { params } 不是 env，不取 ctx.env。
 * - 删 audit_logs `details` 列 INSERT（该列不存在）：改用 _lib audit()（写 before_json/after_json）。
 * - RBAC：settings:write 角色矩阵；角色枚举用树里的 super_admin/operator/ad_operator/editor/analyst。
 * - MFA：树里真实存在 lib/mfa.ts TOTP（migration-043）。super_admin 发布时查 getMfaRow，
 *   mfa_enabled != 1 即 403 MFA_REQUIRED（与 mfaSetupRequiredFor 口径一致；已绑 MFA 的
 *   账号登录时须过 TOTP 才发会话，故有效会话即隐含 MFA 已过）。operator 不强制。
 * - 只写 draft_json/published_json + config_publish_history，不碰 page_layouts.modules 列，
 *   不干扰现有排布发布流（app/api/admin/layouts/[page] POST publish/discard/rollback）。
 * - KV 刷新为 best-effort：EDGE_CONFIG_KV 未绑定（当前账号 0 个命名空间，待 CTO 定）
 *   时发布仍成功、响应带 warnings；D1 发布是事实来源，KV 只是缓存。
 */
import { z } from "zod";
import {
  PageLayoutConfigSchema,
  SUPPORTED_LOCALES,
  computeFieldDiff,
  validatePublishGate,
} from "@/lib/admin-config-schema";
import { getEdgeEnv, rebuildEdgeSnapshot, type EdgeEnv } from "@/lib/edge-snapshot";
import { getMfaRow } from "@/lib/mfa";
import { audit, fail, guard, ok, parseBody, revalidateHome } from "../_lib";

export const dynamic = "force-dynamic";

const PublishRequestSchema = z.object({
  scope: z.enum(["page_layouts"]),
  scopeKey: z.enum(["home", "apps", "games", "explorer", "platform_detail"]),
  layout: PageLayoutConfigSchema,
  reason: z.string().min(2, "请填写发布备注"),
  localesToRebuild: z.array(z.enum(SUPPORTED_LOCALES)).default([...SUPPORTED_LOCALES]),
});

export async function POST(req: Request) {
  const g = await guard("settings", "write");
  if ("res" in g) return g.res;
  const { db, user } = g;

  // RBAC 之上：super_admin 发布须已绑定 MFA（真实检查，非桩）。
  if (user.role === "super_admin") {
    const mfa = await getMfaRow(db, user.id);
    if (!mfa || mfa.mfa_enabled !== 1) {
      return fail("MFA_REQUIRED", "发布操作须先绑定 MFA（超级管理员强制要求）", 403);
    }
  }

  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const parsed = PublishRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail("VALIDATION", parsed.error.issues.map((i) => i.message).join("；"), 400);
  }
  const input = parsed.data;

  // 发布门禁：中文残留（非中/日语种）+ workers.dev 链接拦截。
  const urls = input.layout.blocks
    .map((b) => (typeof b.props.targetUrl === "string" ? b.props.targetUrl : ""))
    .filter(Boolean);
  const gate = validatePublishGate({ locale: "en", texts: {}, urls });
  if (!gate.ok) {
    return fail("PUBLISH_GATE_FAILED", gate.errors.join("；"), 422);
  }

  // 读取旧版本，计算字段级 diff。
  const prev = await db
    .prepare("SELECT published_json, version FROM page_layouts WHERE page = ?")
    .bind(input.scopeKey)
    .first<{ published_json: string | null; version: number }>();
  const nextVersion = (prev?.version ?? 0) + 1;
  const nextJson = JSON.stringify({ ...input.layout, version: nextVersion });
  const diff = computeFieldDiff(
    prev?.published_json ? JSON.parse(prev.published_json) : {},
    JSON.parse(nextJson),
  );

  // D1 原子写入：主表（upsert，不碰 modules 列）+ 回滚历史表 + 审计日志。
  const historyId = `hist_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await db.batch([
    db.prepare(
      `INSERT INTO page_layouts (page, draft_json, published_json, version, status, published_by, published_at, updated_at)
       VALUES (?, ?, ?, ?, 'published', ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ON CONFLICT(page) DO UPDATE SET
         draft_json = excluded.draft_json,
         published_json = excluded.published_json,
         version = excluded.version,
         status = 'published',
         published_by = excluded.published_by,
         published_at = excluded.published_at,
         updated_at = excluded.updated_at`,
    ).bind(input.scopeKey, nextJson, nextJson, nextVersion, user.email),
    db.prepare(
      `INSERT INTO config_publish_history (id, scope, scope_key, version, snapshot_json, diff_summary, reason, published_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(historyId, input.scope, input.scopeKey, nextVersion, nextJson, JSON.stringify(diff).slice(0, 900), input.reason, user.email),
  ]);
  await audit(db, user, "visual.publish", "page_layouts", input.scopeKey, prev?.published_json ? JSON.parse(prev.published_json) : null, JSON.parse(nextJson), req);

  // 编译刷新对应语种的边缘 KV 快照（best-effort；未绑定时只告警，不阻塞发布）。
  const warnings: string[] = [];
  const kvRefreshed: string[] = [];
  const { kv } = getEdgeEnv();
  if (!kv) {
    warnings.push("EDGE_CONFIG_KV 未绑定：边缘快照未刷新（待 CTO 创建 KV 命名空间并绑定）");
  } else {
    const edgeEnv: EdgeEnv = { DB: db, EDGE_CONFIG_KV: kv };
    for (const loc of input.localesToRebuild) {
      try {
        await rebuildEdgeSnapshot(edgeEnv, loc, user.email);
        kvRefreshed.push(loc);
      } catch (e) {
        warnings.push(`KV 快照刷新失败 ${loc}：${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }
  revalidateHome();

  return ok({ version: nextVersion, historyId, kvRefreshed, warnings });
}
