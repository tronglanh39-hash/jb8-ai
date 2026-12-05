import { guard, guardSuperAdmin, ok, fail, parseBody, asStr, nowIso, audit } from "../_lib";
import { isChainId20 } from "@/lib/chains/types";
import {
  isRiskAddressKind,
  listRiskAddresses,
  normalizeRiskAddress,
} from "@/lib/explorer-risk-addresses";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/risk-addresses — 已知风险地址列表（任意登录管理员可读）。
 * 返回全部行 + migrated（迁移 070 是否已应用）+ canWrite（仅 super_admin 可写）。
 * 表未建时返回空列表与 migrated:false，不 500。
 */
export async function GET() {
  const g = await guard();
  if ("res" in g) return g.res;
  try {
    const items = await listRiskAddresses(g.db);
    return ok({ items, migrated: true, canWrite: g.user.role === "super_admin" });
  } catch {
    return ok({ items: [], migrated: false, canWrite: g.user.role === "super_admin" });
  }
}

/**
 * POST /api/admin/risk-addresses — 新增一行（仅 super_admin）。
 * 体：{ address, chain, entitySlug, kind, label, source, sourceUrl?, firstListedAt?, note? }。
 * 地址归一化为小写后唯一；已存在返回 409；表未建返回 400（提示先应用迁移 070）。
 * 写一条 risk_address.create 审计记录。
 */
export async function POST(req: Request) {
  const g = await guardSuperAdmin();
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  const address = normalizeRiskAddress(asStr(body?.address));
  if (!address) return fail("VALIDATION", "地址须为 0x + 40 位十六进制", 400);
  const chain = asStr(body?.chain);
  if (!isChainId20(chain)) return fail("VALIDATION", `未知链：${chain}`, 400);
  const kind = asStr(body?.kind);
  if (!isRiskAddressKind(kind)) return fail("VALIDATION", `未知种类：${kind}`, 400);
  const entitySlug = asStr(body?.entitySlug) || "htx";
  const label = asStr(body?.label);
  if (!label) return fail("VALIDATION", "标签不能为空", 400);
  const source = asStr(body?.source);
  if (!source) return fail("VALIDATION", "来源不能为空", 400);
  const sourceUrl = asStr(body?.sourceUrl);
  const firstListedAt = asStr(body?.firstListedAt) || "2026-12-01";
  const note = asStr(body?.note);
  try {
    await g.db
      .prepare(
        `INSERT INTO explorer_risk_addresses (address, chain, entity_slug, kind, label, source, source_url, first_listed_at, note, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(address, chain, entitySlug, kind, label, source, sourceUrl, firstListedAt, note, nowIso(), g.user.email)
      .run();
  } catch {
    const existing = await g.db
      .prepare("SELECT address FROM explorer_risk_addresses WHERE address = ?")
      .bind(address)
      .first<{ address: string }>()
      .catch(() => null);
    if (existing) return fail("VALIDATION", "该地址已在名单中", 409);
    return fail("VALIDATION", "保存失败：迁移 070 未应用", 400);
  }
  await audit(g.db, g.user, "risk_address.create", "explorer_risk_addresses", address, null, { address, chain, entitySlug, kind, label, source }, req);
  return ok({ address });
}
