import { NextResponse } from "next/server";
import { normalizeLocale } from "@/lib/i18n";

// V3.8 P0-1：趣站前台入口全部移除，趣站投稿页 301 永久跳转到趣社区。
// （投稿入口已取消；趣社区发帖入口由 C 组在 /[locale]/community 提供。）
export async function GET(
  req: Request,
  { params }: { params: Promise<{ locale: string }> },
) {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocale(rawLocale);
  return NextResponse.redirect(new URL(`/${locale}/community`, req.url), 301);
}
