import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * POST /api/sites/submit — 已下线（410 Gone）。
 * 趣站分享已于 V3.5 取消、趣站已于 V3.8 下线（后台归档只读，前端不再展示）；
 * 用户 2026-11-25 22:46 再次确认趣站不恢复。
 * 2026-11-25 质量审计（自由裁量权改正）：此前本接口仍可公开写入 fun_sites
 *（status=pending），等于给已归档只读的表留了一个公开写入口，逻辑不一致，
 * 故改为 410 拒绝一切提交，不再写库。旧投稿代码已删除，不再恢复。
 */
export async function POST() {
  return NextResponse.json(
    { ok: false, error: "趣站投稿已下线（gone）：趣站分享已取消，趣站内容已归档只读，不再接受新投稿。" },
    { status: 410 },
  );
}
