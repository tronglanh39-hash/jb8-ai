import { NextResponse } from "next/server";
import { normalizeLocale } from "@/lib/i18n";

// V3.8 P0-1：趣站前台入口全部移除（Fun Sites 分享取消），
// 趣站列表页 301 永久跳转到趣社区。
// 用 Route Handler 发真实 301（理由见 category/[type]/route.ts）。
export async function GET(
  req: Request,
  { params }: { params: Promise<{ locale: string }> },
) {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocale(rawLocale);
  return NextResponse.redirect(new URL(`/${locale}/community`, req.url), 301);
}
