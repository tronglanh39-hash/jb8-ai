import { guard, ok } from "../_lib";

export const dynamic = "force-dynamic";

/** GET /api/admin/layouts — 全部页面排布（已发布）+ 草稿提示。 */
export async function GET() {
  const g = await guard("settings");
  if ("res" in g) return g.res;
  const { results } = await g.db
    .prepare("SELECT page, modules, status, updated_at FROM page_layouts ORDER BY page")
    .all<Record<string, unknown>>();
  const items = results.map((r) => {
    let modules: unknown = [];
    try {
      modules = JSON.parse(String(r.modules ?? "[]"));
    } catch {
      modules = [];
    }
    return { page: r.page, modules, status: r.status, updated_at: r.updated_at };
  });
  const { results: drafts } = await g.db
    .prepare("SELECT key, value FROM system_settings WHERE key LIKE 'layout_draft_%'")
    .all<{ key: string; value: string }>();
  const draftPages = drafts.map((d) => d.key.replace("layout_draft_", ""));
  return ok({ items, draftPages });
}
