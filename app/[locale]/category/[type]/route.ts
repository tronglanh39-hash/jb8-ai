import { NextResponse } from "next/server";
import { normalizeLocale } from "@/lib/i18n";

// V3.8 P0-1：旧分类路由下线，301 永久跳转到 Web3 App 总览。
// 用 Route Handler 发真实 301：page.tsx + permanentRedirect 在 [locale]/(home)/loading.tsx
// 的 Suspense 流式上下文里只会返回 200 + meta refresh（见 Next 16 文档），
// 不满足“301 跳转”的要求；旧 /category/cex|dex|casino 的内容已由
// B 组 /[locale]/apps/[category] 承接。
export async function GET(
  req: Request,
  { params }: { params: Promise<{ locale: string; type: string }> },
) {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocale(rawLocale);
  return NextResponse.redirect(new URL(`/${locale}/apps`, req.url), 301);
}
