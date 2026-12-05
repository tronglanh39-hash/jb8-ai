/**
 * E1 同款 Suspense 缺陷修复 lane（2026-12-03 04:35）：
 * ① 详情页 headers()/会话读数隔离进 Suspense；② 文章页 AdSlot slot="D" 包进 Suspense；
 * ③ 社区/App 约 1 秒骨架屏调查结论：不同原因（见③断言），不修。
 * GSP 根治（2026-12-03，lane gsp-root-fix）：Suspense 隔离在 Cloudflare Workers
 * 生产仍 500（DYNAMIC_SERVER_USAGE），故彻底根除动态读数——pageUrl 改静态
 * SITE_URL、会话改 ReviewSection 客户端 fetch /api/auth/me，详情页渲染路径
 * 不再含任何 headers()/cookies() 调用，generateStaticParams 恢复。
 * 断言：① 详情页渲染路径无动态 API；② pageUrl 静态拼接、只出现 1 次；
 * ③ 会话读数已移入 ReviewSection 客户端；④ 文章页 slot D 在 Suspense 内、
 * force-dynamic 保持不变；⑤ 社区/App 无 headers()/AdSlot，其动态来自
 * searchParams + 会话读数（force-dynamic 是显式配置）。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");

const DETAIL = "app/[locale]/platform/[slug]/page.tsx";
const REVIEW = "app/[locale]/platform/[slug]/ReviewSection.tsx";
const ARTICLE = "app/[locale]/articles/[slug]/page.tsx";
const COMMUNITY = "app/[locale]/community/page.tsx";
const APPS = "app/[locale]/apps/page.tsx";

/** 去注释源码：断言只看代码，避免历史注释误触发。 */
const stripComments = (src: string) =>
  src.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

describe("GSP 根治（详情页无动态 API）", () => {
  const src = read(DETAIL);
  const code = stripComments(src);

  it("revalidate=60 仍在位", () => {
    expect(src).toContain("export const revalidate = 60;");
  });

  it("generateStaticParams 已恢复，按 active 排除已下线（含 coinex）", () => {
    expect(src).toContain("export async function generateStaticParams()");
    // 平台数 lane（2026-12-03）：GSP 由按 slug 排除 coinex 改为按 active 过滤，
    // coinex 与 sportsbet 均 active: false，不预生成（42 → 41 家，420 → 410 路）；
    // e1-generate-static-params.test.ts 已同步，本处是同一断言的遗漏。
    expect(src).toContain("PLATFORMS.filter((p) => p.active)");
    expect(src).not.toContain('p.slug !== "coinex"');
  });

  it("页体不再读 headers()/cookies()/会话，包装子组件已删除", () => {
    expect(code).not.toContain("headers()");
    expect(code).not.toContain("cookies()");
    expect(code).not.toContain("getCurrentUser");
    expect(code).not.toContain("EvaluationArticleSection");
    expect(code).not.toContain("ReviewSectionWithSession");
    expect(code).not.toContain("Suspense");
  });

  it("pageUrl 只出现 1 次，且为静态 SITE_URL 拼接", () => {
    const hits = [...code.matchAll(/const pageUrl = /g)].map((m) => m.index ?? -1);
    expect(hits).toHaveLength(1);
    expect(code).toContain("const pageUrl = `${SITE_URL}/${locale}/platform/${platform.slug}`;");
  });

  it("EvaluationArticle 与 ReviewSection 直接渲染，行为不变", () => {
    expect(code).toMatch(/<EvaluationArticle\s/);
    expect(code).toContain("pageUrl={pageUrl}");
    expect(code).toMatch(/<ReviewSection\s/);
    expect(code).toContain("loginUrl={`/${locale}/login`}");
    expect(code).toContain("turnstileSiteKey={turnstileSiteKey}");
  });

  it("会话读数已移入 ReviewSection 客户端 fetch /api/auth/me", () => {
    const review = stripComments(read(REVIEW));
    expect(review).toContain('fetch("/api/auth/me")');
    expect(review).toContain("parseMeResponse");
    expect(review).toContain("setLoggedIn(true)");
    expect(review).toContain("setDisplayName(me.displayName)");
    // 服务端不再传登录态：page.tsx 不再出现 loggedIn=/displayName= prop。
    expect(code).not.toContain("loggedIn={");
    expect(code).not.toContain("displayName={");
  });
});

describe("E1 同款 Suspense 隔离（文章页 slot D）", () => {
  const src = read(ARTICLE);

  it("AdSlot slot=D 包进 Suspense fallback={null}", () => {
    expect(src).toMatch(/<Suspense fallback=\{null\}>\s*<AdSlot slot="D" locale=\{l\} \/>/);
  });

  it("dynamic = force-dynamic 保持不变（CMS 实时读库，不改缓存语义）", () => {
    expect(src).toContain('export const dynamic = "force-dynamic";');
  });
});

describe("社区/App 骨架屏调查（③：不同原因，不修）", () => {
  it("两页均无 headers()/AdSlot，不存在 E1 同款读数", () => {
    for (const f of [COMMUNITY, APPS]) {
      const src = read(f);
      expect(src).not.toContain("headers()");
      expect(src).not.toContain("AdSlot");
    }
  });

  it("两页均为显式 force-dynamic，且动态来自 searchParams/会话读数", () => {
    for (const f of [COMMUNITY, APPS]) {
      const src = read(f);
      expect(src).toContain('export const dynamic = "force-dynamic";');
      expect(src).toContain("await searchParams");
    }
    expect(read(COMMUNITY)).toContain("getSessionUser(db)");
  });
});
