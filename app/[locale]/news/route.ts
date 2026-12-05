import { NextResponse } from "next/server";
import { normalizeLocale } from "@/lib/i18n";

// 趣社区已下架（阶段 2，2026-12-05）：资讯列表页不再并入趣社区，真实 301 至 /articles。
// 用 Route Handler 发真实 301：page.tsx + permanentRedirect 在流式上下文里
// 只会返回 200 + meta refresh（见 Next 16 文档），不满足“301 跳转”的要求。
export async function GET(
  req: Request,
  { params }: { params: Promise<{ locale: string }> },
) {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocale(rawLocale);
  return NextResponse.redirect(new URL(`/${locale}/articles`, req.url), 301);
}
