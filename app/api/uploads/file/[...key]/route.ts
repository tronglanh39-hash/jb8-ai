/**
 * GET /api/uploads/file/<key> — R2 图片读取（公开读，不记名）。
 * key 须严格符合 uploads/<purpose>/<yyyy>/<mm>/<32 hex>[.en].<ext>，否则 404；
 * 响应带长期缓存头（public, max-age=31536000, immutable，key 随机不可变）。
 * 不校验登录：帖子/文章/广告里的图片须对未登录访客可见。
 */
import { getUploadsBucket, isValidUploadKey } from "@/lib/uploads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  const { key } = await ctx.params;
  const fullKey = key.join("/");
  if (!isValidUploadKey(fullKey)) return new Response("Not found", { status: 404 });
  const bucket = getUploadsBucket();
  if (!bucket) return new Response("Storage unavailable", { status: 503 });
  const obj = await bucket.get(fullKey).catch(() => null);
  if (!obj) return new Response("Not found", { status: 404 });
  const buf = await obj.arrayBuffer();
  const contentType = obj.httpMetadata?.contentType ?? "application/octet-stream";
  return new Response(buf, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(buf.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
