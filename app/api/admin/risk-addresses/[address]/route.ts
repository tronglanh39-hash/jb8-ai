import { guardSuperAdmin, ok, fail, parseBody, asStr, nowIso, audit } from "../../_lib";
import type { D1Like } from "@/lib/d1";
import { isChainId20 } from "@/lib/chains/types";
import { isRiskAddressKind, normalizeRiskAddress, type RiskAddressRow } from "@/lib/explorer-risk-addresses";

export const dynamic = "force-dynamic";

async function findRow(db: D1Like, address: string) {
  return db
    .prepare(
      "SELECT address, chain, entity_slug, kind, label, source, source_url, first_listed_at, note, updated_at, updated_by FROM explorer_risk_addresses WHERE address = ?",
    )
    .bind(address)
    .first<Record<string, unknown>>();
}

/**
 * PUT /api/admin/risk-addresses/[address] — 更新一行（仅 super_admin）。
 * 体：部分字段 { chain?, entitySlug?, kind?, label?, source?, sourceUrl?, firstListedAt?, note? }。
 * 地址本身不可改（改地址请删后重建）。写一条 risk_address.update 审计记录。
 */
export async function PUT(req: Request, ctx: { params: Promise<{ address: string }> }) {
  const g = await guardSuperAdmin();
  if ("res" in g) return g.res;
  const { address: raw } = await ctx.params;
  const address = normalizeRiskAddress(decodeURIComponent(raw));
  if (!address) return fail("VALIDATION", "地址须为 0x + 40 位十六进制", 400);
  const before = await findRow(g.db, address).catch(() => null);
  if (!before) return fail("VALIDATION", "该地址不在名单中", 404);
  const body = await parseBody(req);
  const sets: string[] = [];
  const args: unknown[] = [];
  const set = (col: string, v: unknown) => {
    sets.push(`${col} = ?`);
    args.push(v);
  };
  if (body?.chain !== undefined) {
    const chain = asStr(body.chain);
    if (!isChainId20(chain)) return fail("VALIDATION", `未知链：${chain}`, 400);
    set("chain", chain);
  }
  if (body?.entitySlug !== undefined) set("entity_slug", asStr(body.entitySlug) || "htx");
  if (body?.kind !== undefined) {
    const kind = asStr(body.kind);
    if (!isRiskAddressKind(kind)) return fail("VALIDATION", `未知种类：${kind}`, 400);
    set("kind", kind);
  }
  if (body?.label !== undefined) {
    const label = asStr(body.label);
    if (!label) return fail("VALIDATION", "标签不能为空", 400);
    set("label", label);
  }
  if (body?.source !== undefined) {
    const source = asStr(body.source);
    if (!source) return fail("VALIDATION", "来源不能为空", 400);
    set("source", source);
  }
  if (body?.sourceUrl !== undefined) set("source_url", asStr(body.sourceUrl));
  if (body?.firstListedAt !== undefined) set("first_listed_at", asStr(body.firstListedAt) || "2026-12-01");
  if (body?.note !== undefined) set("note", asStr(body.note));
  if (sets.length === 0) return fail("VALIDATION", "没有要更新的字段", 400);
  sets.push("updated_at = ?");
  args.push(nowIso());
  sets.push("updated_by = ?");
  args.push(g.user.email);
  args.push(address);
  await g.db
    .prepare(`UPDATE explorer_risk_addresses SET ${sets.join(", ")} WHERE address = ?`)
    .bind(...args)
    .run();
  const after = await findRow(g.db, address).catch(() => null);
  await audit(g.db, g.user, "risk_address.update", "explorer_risk_addresses", address, before as unknown as RiskAddressRow | null, after as unknown as RiskAddressRow | null, req);
  return ok({ address });
}

/**
 * DELETE /api/admin/risk-addresses/[address] — 删除一行（仅 super_admin）。
 * 写一条 risk_address.delete 审计记录。
 */
export async function DELETE(_req: Request, ctx: { params: Promise<{ address: string }> }) {
  const g = await guardSuperAdmin();
  if ("res" in g) return g.res;
  const { address: raw } = await ctx.params;
  const address = normalizeRiskAddress(decodeURIComponent(raw));
  if (!address) return fail("VALIDATION", "地址须为 0x + 40 位十六进制", 400);
  const before = await findRow(g.db, address).catch(() => null);
  if (!before) return fail("VALIDATION", "该地址不在名单中", 404);
  await g.db.prepare("DELETE FROM explorer_risk_addresses WHERE address = ?").bind(address).run();
  await audit(g.db, g.user, "risk_address.delete", "explorer_risk_addresses", address, before as unknown as RiskAddressRow | null, null, _req);
  return ok({ address });
}
