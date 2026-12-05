/**
 * 首页 Server Component 不得挂事件处理器（2026-12-03 生产首页 P0 回归测试）。
 *
 * 根因：部署 #6 在 app/[locale]/(home)/page.tsx 的 OfficialSection
 *（Server Component）静态文章卡片里写了带 onError 的 <img>；RSC 无法序列化
 * 事件处理器，服务端渲染抛 "Event handlers cannot be passed to Client
 * Component props"，整页落入错误边界（生产错误编号 1016465934，/zh-CN
 * 与 /en 双语同挂）。构建时预渲染用 mock 卡片（imageUrl=null，不渲染
 * img）所以门禁与部署复验全过，首轮 revalidate 用生产 D1 重渲染时 3 篇
 * top-5 文章均有 featured_image，3 张图全抛错。
 *
 * 修复：封面抽成 client 组件 components/home/FeaturedArticleImage.tsx，
 * 事件处理器只留在 client 组件里。本测试锁死这条线：首页服务端文件
 * 不得出现任何事件处理器属性；封面必须走 client 组件。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

// React 事件处理器属性（JSX 里的 onXxx= 写法）；服务端文件出现即炸 SSR。
const EVENT_HANDLER_ATTRS = [
  "onError=",
  "onClick=",
  "onChange=",
  "onSubmit=",
  "onKeyDown=",
  "onLoad=",
  "onMouseEnter=",
  "onMouseLeave=",
];

describe("首页服务端文件不得挂事件处理器", () => {
  it("app/[locale]/(home)/page.tsx 仍是 Server Component，且不含任何事件处理器", () => {
    const home = read("app/[locale]/(home)/page.tsx");
    expect(home).not.toContain('"use client"');
    expect(home).not.toContain("'use client'");
    for (const attr of EVENT_HANDLER_ATTRS) {
      expect(home, `首页服务端文件不得含 ${attr}`).not.toContain(attr);
    }
  });

  it("静态文章封面走 client 组件 FeaturedArticleImage（坏图隐藏行为保留）", () => {
    const home = read("app/[locale]/(home)/page.tsx");
    expect(home).toContain("FeaturedArticleImage");
    expect(home).toContain('<FeaturedArticleImage src={a.imageUrl} />');
    const img = read("components/home/FeaturedArticleImage.tsx");
    expect(img).toContain('"use client"');
    expect(img).toContain("onError=");
    expect(img).toContain('style.display = "none"');
    expect(img).toContain("aspect-[16/9]");
  });
});
