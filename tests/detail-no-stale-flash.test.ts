/**
 * 平台详情页首屏闪错回归（2026-12-14 gap-scan 生产实测，lane
 * detail-stale-flash-fix）：/zh-CN/platform/binance 首渲染闪现旧总分
 * 58.2、旧六维、旧评测日期与“1000 USDT”奖励、平台动向为空，数秒后
 * 才换成现行 83.0 A- / 最高 100 美元。
 *
 * 根因：详情页此前 generateStaticParams 构建时预生成（构建环境无 D1，
 * getDb() 返回 null，预渲染 HTML 无六维评测、奖励“暂无奖励信息”、
 * 动向为空）+ revalidate=60 ISR。预渲染被填入 R2 增量缓存首访先给
 * 错数据；ISR stale-while-revalidate 过期首访先给陈旧页、后台重生成。
 * 代码里不存在 58.2 等旧分数常量——错数据只能来自陈旧渲染缓存。
 *
 * 修复：详情页 force-dynamic，每请求服务端直读 D1；导航期显示
 * loading.tsx 骨架。断言锁死：无 GSP、无 ISR revalidate、骨架在位、
 * 评测/奖励只来自 D1 查询（无静态 fallback 分数/金额常量）。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");
const stripComments = (src: string) =>
  src.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

const DETAIL = "app/[locale]/platform/[slug]/page.tsx";
const LOADING = "app/[locale]/platform/[slug]/loading.tsx";

describe("详情页首屏不闪现陈旧/种子数据", () => {
  const code = stripComments(read(DETAIL));

  it("force-dynamic 每请求直读，不走 ISR", () => {
    expect(code).toContain('export const dynamic = "force-dynamic";');
    expect(code).not.toContain("export const revalidate");
  });

  it("无 generateStaticParams 构建预生成（构建时无 D1 必出空数据页）", () => {
    expect(code).not.toContain("generateStaticParams");
    expect(code).not.toContain("lib/data/platforms");
  });

  it("评测与奖励只来自 D1 查询，无静态 fallback 分数/金额", () => {
    expect(code).toContain("getPublishedDetail(db, evalModule, platform.slug, locale)");
    expect(code).toContain("getPlatformReward(db, platform.slug, locale)");
    // 生产闪现的旧数据不得以任何常量形式回到代码里。
    expect(code).not.toContain("58.2");
    expect(code).not.toContain("1000 USDT");
  });

  it("导航期骨架屏在位（数据未就绪显示骨架，不显示错数据）", () => {
    const loading = read(LOADING);
    expect(loading).toContain("animate-pulse");
    expect(loading).not.toContain("58.2");
  });
});
