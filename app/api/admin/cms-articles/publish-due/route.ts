/**
 * 文章 CMS — 定时发布检查。
 * GET：列出已到期的排期文章（不发布，只读预演）。
 * POST：发布所有到期排期（管理员会话手动补发；发布逻辑见 lib/cms-publish-due.ts）。
 * 定时驱动：站内定时任务（lib/worker-scheduled.ts，每 30 分钟触发器）内部直调
 * publishDueArticles，不走 HTTP、不拼 Bearer（鉴权方案 C，见
 * docs/CMS_GAP_ASSESSMENT.md §4）。
 */
import { guard, ok, nowIso, clientIp } from "../../_lib";
import { listDueArticles, publishDueArticles } from "@/lib/cms-publish-due";

export const dynamic = "force-dynamic";

/** GET /api/admin/cms-articles/publish-due — 到期清单（dry-run）。 */
export async function GET() {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const due = await listDueArticles(g.db);
  return ok({ due, count: due.length, checked_at: nowIso() });
}

/** POST /api/admin/cms-articles/publish-due — 发布到期排期（管理员手动补发）。 */
export async function POST(req: Request) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const result = await publishDueArticles(g.db, g.user, { ip: clientIp(req) });
  return ok(result);
}
