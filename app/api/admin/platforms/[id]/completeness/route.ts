import { guard, ok, fail } from '../../../_lib';
import { platformCompleteness } from '@/lib/completeness';

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/platforms/[id]/completeness — 某平台四组内容（翻译/奖励/FAQ/公告）
 * 的九语言完整性 + 警告清单。发布界面在保存/发布前调本接口展示缺哪些语言，
 * 不允许悄悄发布后前台显示中文（缺失语言前台只回退英文并标注机器翻译）。
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const platform = await g.db.prepare("SELECT id, slug, name FROM platforms WHERE id = ? AND deleted_at IS NULL").bind(id).first();
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  return ok(await platformCompleteness(g.db, id));
}
