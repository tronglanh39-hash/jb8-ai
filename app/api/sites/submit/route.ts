import { NextResponse } from "next/server";
import { getDb, newId, seedIfEmpty } from "@/lib/d1";

export const dynamic = "force-dynamic";

/**
 * POST /api/sites/submit — 趣站投稿（写 D1）。
 * Body: { title: string, url: string, description?: string, category?: string, submitter?: string }
 * 校验标题与链接（URL 格式、仅允许 http/https，拒绝 javascript: 等），
 * 通过后写入 D1 fun_sites（status=pending，source=submission），
 * 必须经后台审核通过后才展示，禁止未经审核自动公开。
 * 无 D1 绑定时返回 503，不假装提交成功。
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
  const submitter = typeof body === "object" && body !== null && typeof (body as Record<string, unknown>).submitter === "string"
    ? ((body as Record<string, unknown>).submitter as string).slice(0, 200)
    : "";
  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "数据库未接通（D1 未配置），投稿暂不可用" }, { status: 503 });
  }
  await seedIfEmpty(db);
  const base = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "site";
  let slug = base.slice(0, 60);
  for (let i = 1; i <= 20; i++) {
    const exists = await db.prepare("SELECT id FROM fun_sites WHERE slug = ?").bind(slug).first<{ id: string }>();
    if (!exists) break;
    slug = `${base.slice(0, 55)}-${i}`;
  }
  const id = newId("site");
  await db
    .prepare(
      "INSERT INTO fun_sites (id, slug, title, summary, url, category, cover_color, views, likes, featured, status, sort_order, source, submitter) VALUES (?, ?, ?, ?, ?, ?, '#7C5CFF', 0, 0, 0, 'pending', 0, 'submission', ?)",
    )
    .bind(id, slug, title.trim(), typeof description === "string" ? description.trim().slice(0, 500) : "", url.trim(), typeof category === "string" && category.trim() !== "" ? category.trim() : "tools", submitter)
    .run();
  return NextResponse.json({
    ok: true,
    status: "pending_review",
    id,
    slug,
    note: "投稿已提交并写入数据库，待后台审核通过后才会在前台展示。",
  });
}
