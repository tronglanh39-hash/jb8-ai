import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * POST /api/sites/submit — 趣站投稿。
 * Body: { title: string, url: string, description?: string, category?: string }
 * 校验标题与链接（URL 格式、仅允许 http/https，拒绝 javascript: 等），
 * 通过后返回 { ok: true, status: "pending_review" }。
 * 投稿必须经后台审核通过后才展示，禁止未经审核自动公开。
 * 当前不做持久化；接 Supabase 后写入 site_submissions 表。
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "请求体须为 JSON" }, { status: 400 });
  }
  const { title, url, description, category } = (body ?? {}) as {
    title?: unknown;
    url?: unknown;
    description?: unknown;
    category?: unknown;
  };

  if (typeof title !== "string" || title.trim() === "" || title.trim().length > 200) {
    return NextResponse.json({ ok: false, error: "title 不能为空且不超过 200 字符" }, { status: 400 });
  }
  if (typeof url !== "string" || url.trim() === "") {
    return NextResponse.json({ ok: false, error: "url 不能为空" }, { status: 400 });
  }
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return NextResponse.json({ ok: false, error: "url 格式无效" }, { status: 400 });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return NextResponse.json(
      { ok: false, error: "url 仅允许 http/https，拒绝 javascript: 等危险协议" },
      { status: 400 },
    );
  }
  if (typeof description !== "undefined" && typeof description !== "string") {
    return NextResponse.json({ ok: false, error: "description 须为字符串" }, { status: 400 });
  }
  if (typeof category !== "undefined" && typeof category !== "string") {
    return NextResponse.json({ ok: false, error: "category 须为字符串" }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    status: "pending_review",
    note: "投稿已提交，待后台审核；接 Supabase 后写入 site_submissions",
  });
}
