/**
 * 社区列表首屏空白修复 lane（2026-12-03 community-skeleton）：
 * 桌面巡查 ②：从首页点“趣社区”站内跳转，首屏只有页眉页脚、主区全空白、
 * 无骨架屏，约 1 秒后内容才弹出。根因（本地流式取证）：loading.tsx 骨架
 * 与正文同批流出（dev 实测仅差约 3ms / 预取 RSC 仅差约 16ms），骨架没有
 * 可见窗口——页体顶层 await 了全部 D1 帖子查询才返回任何 JSX。
 * 修复：壳（标题/搜索）只等字典/文案 + 1 条分类校验查询即流出，全部 D1
 * 帖子查询后置进页内 Suspense（CommunityListContent），等待期间显示与
 * loading.tsx 同款灰条骨架（CommunityListSkeleton）。只改流式结构，
 * 不改文案、数据、查询与行为；force-dynamic 与 loading.tsx 保持不变。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");

const PAGE = "app/[locale]/community/page.tsx";
const LOADING = "app/[locale]/community/loading.tsx";

/** 去注释源码：断言只看代码，避免历史注释误触发。 */
const stripComments = (src: string) =>
  src.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

/** 外层壳源码：自 CommunityPage 起、至 CommunityListContent 定义止。 */
const outerOf = (src: string) => {
  const start = src.indexOf("export default async function CommunityPage(");
  const end = src.indexOf("async function CommunityListContent(");
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return src.slice(start, end);
};

/** 数据区源码：自 CommunityListContent 定义起至文件末尾。 */
const contentOf = (src: string) => {
  const start = src.indexOf("async function CommunityListContent(");
  expect(start).toBeGreaterThan(-1);
  return src.slice(start);
};

describe("社区列表首屏骨架：壳先流出、数据区后置 Suspense", () => {
  const src = read(PAGE);

  it("缓存语义不变：仍为显式 force-dynamic", () => {
    expect(src).toContain('export const dynamic = "force-dynamic";');
  });

  it("外层壳不等待任何 D1 帖子查询（查询只存在于数据区）", () => {
    const outer = stripComments(outerOf(src));
    for (const q of [
      "listPublishedPosts",
      "listOfficialPosts",
      "getActiveCommunityCategories",
      "getCommunityBanner",
      "getSessionUser",
      "applyPostDisplayOverrides",
    ]) {
      expect(outer).not.toContain(q);
    }
    // 壳只做分类校验（1 条小表查询，供搜索框隐藏字段沿用校验后的值）。
    expect(outer).toContain("getCommunityCategorySlugs");
  });

  it("全部 D1 帖子查询集中在 CommunityListContent 内", () => {
    const content = stripComments(contentOf(src));
    for (const q of [
      "listPublishedPosts(db",
      "listOfficialPosts(db",
      "getActiveCommunityCategories(db",
      "getCommunityBanner(db",
      "getSessionUser(db)",
      "applyPostDisplayOverrides(db",
    ]) {
      expect(content).toContain(q);
    }
  });

  it("数据区包进页内 Suspense，fallback 为灰条骨架", () => {
    const outer = outerOf(src);
    expect(outer).toContain("<Suspense fallback={<CommunityListSkeleton />}>");
    expect(outer).toContain("<CommunityListContent");
    expect(src).toContain("function CommunityListSkeleton()");
    expect(src).toContain("animate-pulse");
  });

  it("骨架只画数据区灰条（分类行 + 帖子卡片 ×3），侧栏留空不画签到卡", () => {
    const start = src.indexOf("function CommunityListSkeleton()");
    const end = src.indexOf("export default async function CommunityPage(");
    const skeleton = stripComments(src.slice(start, end));
    expect(skeleton).toContain("h-9 w-20 rounded-full");
    expect(skeleton).toContain("h-36 rounded-lg");
    expect(skeleton).not.toContain("CheckinCard");
    expect(skeleton).not.toContain("签到");
  });

  it("搜索框仍在壳内、隐藏字段沿用校验后的 category（行为不变）", () => {
    const outer = outerOf(src);
    expect(outer).toContain('<form action={`/${locale}/community`}');
    expect(outer).toContain('{category && <input type="hidden" name="category" value={category} />}');
  });

  it("loading.tsx 保留（导航瞬时态仍由它负责），未被删除或改名", () => {
    const loading = read(LOADING);
    expect(loading).toContain("export default function CommunityLoading()");
    expect(loading).toContain("animate-pulse");
  });

  it("无新增动态读数：页内仍无 headers()/AdSlot（E1 跟进 lane 既有断言口径）", () => {
    const code = stripComments(src);
    expect(code).not.toContain("headers()");
    expect(code).not.toContain("AdSlot");
  });
});
