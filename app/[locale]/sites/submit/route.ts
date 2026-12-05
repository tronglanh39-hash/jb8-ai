import { NextResponse } from "next/server";
import { normalizeLocale } from "@/lib/i18n";

// V3.8 P0-1：趣站前台入口全部移除，趣站投稿页 301 永久跳转到 Web3 资讯
// （趣社区已下架，原目标 /community 已改向 /articles，阶段 2 改为直跳 /articles）。
// （投稿入口已取消。）
export async function GET(
  req: Request,
  { params }: { params: Promise<{ locale: string }> },
) {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocale(rawLocale);
  return NextResponse.redirect(new URL(`/${locale}/articles`, req.url), 301);
}
