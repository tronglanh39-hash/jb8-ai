/**
 * GET /api/admin/glossary — 术语表列表（语言 SEO 页用；与 translations
 * 接口返回的只读 glossary 同源）。
 * POST /api/admin/glossary — 新增术语 {term, protected?, note?}。
 *
 * F2 G6（2026-11-28）：此前术语表只有只读展示、无任何写接口，术语变更
 * 须改代码/种子，与“一切后台可控”不符。现补增删改入口，改动记审计；
 * 翻译时 protected=1 的术语仍按 lib/translate.ts 占位保护。
 * 权限 translations（与 SEO 页一致）。
 */
import { guard, ok, fail, parseBody, asStr, asBool, audit, isUniqueViolation } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard("translations");
  if ("res" in g) return g.res;
  const { results } = await g.db
    .prepare("SELECT term, protected, note FROM glossary ORDER BY term")
    .all<Record<string, unknown>>();
  return ok({ items: results });
}

export async function POST(req: Request) {
  const g = await guard("translations", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const term = asStr(body.term);
  if (!term || term.length > 100) return fail("VALIDATION", "术语为必填，长度不超过 100 字", 400);
  const note = asStr(body.note);
  if (note.length > 200) return fail("VALIDATION", "说明不超过 200 字", 400);
  const prot = body.protected === undefined ? 1 : asBool(body.protected, true) ? 1 : 0;
  try {
    await g.db
      .prepare("INSERT INTO glossary (term, protected, note) VALUES (?, ?, ?)")
      .bind(term, prot, note)
      .run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", `术语已存在：${term}`, 409);
    throw e;
  }
  await audit(g.db, g.user, "glossary.create", "glossary", term, null, { term, protected: prot, note }, req);
  return ok({ term, protected: prot, note }, 201);
}
