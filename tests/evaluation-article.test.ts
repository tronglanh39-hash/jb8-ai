/**
 * 六维文章 / 排行榜 / 对比 / 旗标前端测试（2026-12-01，前端 coordinator）。
 * 纯函数单测（helpers，含 17 家 PDF 真实数据标题）+ 源码断言（文章结构、
 * 无来源渲染、五地表不渲染、无待评占位、紫色 token、无写死色值、接线与更名）。
 * 不测后端（迁移/导入/后台见 evaluation-import.test.ts 与 evaluation-admin.test.ts）。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  buildArticleTitle,
  groupCountriesByContinent,
  highestIndexes,
  strongestWeakest,
  youtubeEmbedUrl,
  youtubeSearchUrl,
  type DimLike,
} from "@/components/evaluation/evaluation-helpers";
import { ISO_TO_CONTINENT } from "@/lib/evaluation-continents";
import { METHODOLOGY_VERBATIM, buildEvaluationLabels } from "@/components/evaluation/labels";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const evalDir = fs
  .readdirSync(path.join(process.cwd(), "components/evaluation"))
  .filter((f) => f.endsWith(".ts") || f.endsWith(".tsx"))
  .map((f) => read(`components/evaluation/${f}`))
  .join("\n");

interface PreviewBrand {
  slug: string;
  name: string;
  composite: number;
  grade: string;
  dims: Record<string, { evidence: string; score: number }>;
  restricted: Array<[string, string]>;
  restrictedCountLabel: string;
}

const preview = JSON.parse(read("docs/drafts/six-dim-preview-data.json")) as {
  brands: PreviewBrand[];
  dimensions: Array<{ key: string; name: string; weight: number }>;
};

function dimsOf(b: PreviewBrand): DimLike[] {
  return preview.dimensions.map((d) => ({
    key: d.key,
    name: d.name,
    score: b.dims[d.key].score,
    weight: d.weight,
  }));
}

describe("编辑标题由真实数据生成（17 家 PDF 数据）", () => {
  it("全部 17 家标题含综合分 + 评级 + 最强/最弱维度名", () => {
    for (const b of preview.brands) {
      const title = buildArticleTitle(b.name, b.composite, b.grade, dimsOf(b));
      expect(title).toContain(`${b.name} 六维评测`);
      expect(title).toContain(`${b.composite.toFixed(1)} 分 ${b.grade} 级`);
      expect(title).toMatch(/最强、.*最弱$/);
    }
  });
  it("Stake 标题：85.6 分 A 级，游戏场馆最强、奖励与出金最弱（82 并列取权重更高者）", () => {
    const stake = preview.brands.find((b) => b.slug === "stake")!;
    expect(buildArticleTitle(stake.name, stake.composite, stake.grade, dimsOf(stake))).toBe(
      "Stake 六维评测：85.6 分 A 级，游戏场馆最强、奖励与出金最弱",
    );
  });
  it("BetFury 标题取整 80.3（不取 80.4）", () => {
    const betfury = preview.brands.find((b) => b.slug === "betfury")!;
    expect(buildArticleTitle(betfury.name, betfury.composite, betfury.grade, dimsOf(betfury))).toContain(
      "80.3 分 A- 级",
    );
  });
  it("最强/最弱并列规则：同分取权重更高者，再并列取顺序在前者", () => {
    const dims: DimLike[] = [
      { key: "a", name: "甲", score: 80, weight: 10 },
      { key: "b", name: "乙", score: 80, weight: 25 },
      { key: "c", name: "丙", score: 60, weight: 25 },
      { key: "d", name: "丁", score: 60, weight: 10 },
    ];
    const { strongest, weakest } = strongestWeakest(dims);
    expect(strongest?.name).toBe("乙");
    expect(weakest?.name).toBe("丙");
  });
});

describe("YouTube embed（不编造视频 ID）", () => {
  it("watch 链接转 embed（静音自动播放）", () => {
    expect(youtubeEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ", "Stake casino review")).toBe(
      "https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&mute=1&playsinline=1&rel=0",
    );
  });
  it("youtu.be 短链转 embed", () => {
    expect(youtubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ", "Stake casino review")).toContain(
      "/embed/dQw4w9WgXcQ?",
    );
  });
  it("无指定视频用官方搜索 embed（listType=search），不编造 ID", () => {
    const url = youtubeEmbedUrl(null, "Stake casino review");
    expect(url).toContain("listType=search");
    expect(url).toContain(encodeURIComponent("Stake casino review"));
    expect(url).not.toMatch(/\/embed\/[A-Za-z0-9_-]{6,}/);
  });
  it("搜索结果页链接与 embed 查询一致", () => {
    expect(youtubeSearchUrl("Stake casino review")).toBe(
      "https://www.youtube.com/results?search_query=Stake%20casino%20review",
    );
  });
  it("videoUrl 为 null 不渲染播放器（搜索 embed 播不了，不留播不了的 iframe）", () => {
    // 验收 FAIL 4a：Stake videoUrl 为 null 时旧实现仍渲染搜索 embed；现只在
    // 有真实 videoUrl 时渲染 iframe，搜索链接（真实外链）保留作回退。
    const article = read("components/evaluation/EvaluationArticle.tsx");
    expect(article).toContain("{detail.videoUrl ? (");
    expect(article).toContain("youtubeEmbedUrl(detail.videoUrl, videoQuery)");
    expect(article).toContain("youtubeSearchUrl(videoQuery)");
  });
});

describe("受限国家按大洲分组（Stake 44 国复现预览）", () => {
  it("分组计数与预览一致：亚洲7/欧洲20/北美洲6/南美洲4/非洲6/大洋洲1", () => {
    const stake = preview.brands.find((b) => b.slug === "stake")!;
    const groups = groupCountriesByContinent(
      stake.restricted.map(([iso, name]) => ({ iso, name })),
      (iso) => ISO_TO_CONTINENT[iso],
    );
    expect(Object.fromEntries(groups.map((g) => [g.continent, g.entries.length]))).toEqual({
      亚洲: 7,
      欧洲: 20,
      北美洲: 6,
      南美洲: 4,
      非洲: 6,
      大洋洲: 1,
    });
  });
  it("受限数量标签按 PDF 原样保留（不修正为列表条数）", () => {
    const stake = preview.brands.find((b) => b.slug === "stake")!;
    expect(stake.restrictedCountLabel).toBe("受限 45-46");
    // 列表实际条数 = 大洲分组之和；标签印的是另一口径，不许“修正”为条数。
    const groups = groupCountriesByContinent(
      stake.restricted.map(([iso, name]) => ({ iso, name })),
      (iso) => ISO_TO_CONTINENT[iso],
    );
    const total = groups.reduce((s, g) => s + g.entries.length, 0);
    expect(total).toBe(stake.restricted.length);
    expect(stake.restrictedCountLabel).not.toContain(String(total));
  });
});

describe("对比表最高分判定", () => {
  it("并列最高分全标，null 视为最低分", () => {
    expect(highestIndexes([80, 90, 90])).toEqual([false, true, true]);
    expect(highestIndexes([null, 70, null])).toEqual([false, true, false]);
    expect(highestIndexes([null, null])).toEqual([false, false]);
  });
});

describe("文章结构（源码断言）", () => {
  const article = read("components/evaluation/EvaluationArticle.tsx");
  it("文章区含 slot G 细长条（逐项解析与牌照与资金之间）", () => {
    expect(article).toContain('<AdSlot slot="G" variant="strip"');
    expect(article).toContain('data-testid="evaluation-article"');
  });
  it("无官网品牌不渲染访问官网按钮（officialUrl 守卫）", () => {
    expect(article).toContain("{detail.officialUrl ? (");
  });
  it("五地表不渲染", () => {
    expect(article).not.toContain("五地");
    expect(article).not.toContain("regions_json");
  });
  it("页面不列参考来源：不渲染逐维来源与来源清单", () => {
    expect(article).not.toMatch(/\.source\b/);
    expect(article).not.toContain("sourceType");
    expect(article).not.toContain("来源清单");
  });
  it("方法论原文逐字渲染（labels.methodology）", () => {
    expect(article).toContain("{labels.methodology}");
    const labels = buildEvaluationLabels((_, f) => f);
    expect(labels.methodology).toBe(METHODOLOGY_VERBATIM);
  });
  it("上下一家按综合分名次，URL 同步 ?brand=", () => {
    expect(article).toContain("?brand=${prev.slug}");
    expect(article).toContain("?brand=${next.slug}");
    expect(article).toContain("EvalMemoryWriter");
  });
});

describe("新数据政策：评测面无待评占位文案", () => {
  it("六维组件 + hub 页不含“待评分”/“暂无数据”文案", () => {
    expect(evalDir).not.toContain("待评分");
    expect(evalDir).not.toContain("暂无数据");
    expect(read("app/[locale]/evaluation/page.tsx")).not.toContain("待评分");
    expect(read("app/[locale]/evaluation/page.tsx")).not.toContain("暂无数据");
  });
  it("无分数时徽章不渲染（EvaluationBadge 空值返回 null）", () => {
    const badge = read("components/evaluation/EvaluationBadge.tsx");
    expect(badge).toContain("return null;");
    expect(badge).not.toContain("pendingLabel");
  });
  it("Top10Block 空行不渲染", () => {
    expect(read("components/evaluation/Top10Block.tsx")).toContain("if (rows.length === 0) return null;");
  });
});

describe("紫色 token（无写死色值、无已废弃评级变量）", () => {
  it("六维组件无十六进制色值、无 --grade-*、无黄黑 token", () => {
    expect(evalDir).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(evalDir).not.toContain("--grade-");
    expect(evalDir).not.toContain("F0B90B");
    expect(evalDir).not.toContain("--color-brand");
  });
  it("评级色用原紫色 token（--jb8-primary / lilac / ice）", () => {
    expect(evalDir).toContain("var(--jb8-primary");
    expect(evalDir).toContain("var(--color-lilac)");
    expect(evalDir).toContain("var(--color-ice)");
  });
});

describe("接线（详情页 / 分类页 / hub）", () => {
  it("详情页接入文章区（评分摘要之后、平台事实之前）", () => {
    const page = read("app/[locale]/platform/[slug]/page.tsx");
    expect(page).toContain("getPublishedDetail");
    expect(page).toContain("<EvaluationArticle");
    expect(page.indexOf("<EvaluationArticle")).toBeGreaterThan(page.indexOf("</article>"));
    expect(page.indexOf("<EvaluationArticle")).toBeLessThan(page.indexOf('data-testid="platform-facts"'));
  });
  it("分类页接入 Top10 + 综合分排序 + 卡片徽章", () => {
    const page = read("app/[locale]/apps/[category]/page.tsx");
    expect(page).toContain("<Top10Block");
    expect(page).toContain("listPublishedRanking");
    expect(page).toContain('["composite", evalLabels.sortComposite]');
    expect(page).toContain("evaluationComposite={");
  });
  it("hub 页含排行榜 + Web3 App 展示双 tab", () => {
    const page = read("app/[locale]/evaluation/page.tsx");
    expect(page).toContain("<RankingList");
    expect(page).toContain("tabHref(\"apps\"");
    expect(page).toContain("tabHref(\"ranking\"");
    expect(page).toContain("<PlatformCard");
  });
  it("hub 模块切换重挂载 RankingList（点 CEX/DEX 即切列表，不残留旧模块行）", () => {
    // 验收 FAIL 2：RankingList 是客户端组件，useState(initialItems) 只在首挂
    // 用初始值；服务端重渲染换 initialItems 时 state 不更新，导致点 pill 只变
    // 标题与 URL、列表仍是旧模块。按模块（+brand）给 key，切换即重挂载。
    const page = read("app/[locale]/evaluation/page.tsx");
    const at = page.indexOf("<RankingList");
    expect(at).toBeGreaterThan(-1);
    const block = page.slice(at, at + 400);
    expect(block).toContain("key={`${moduleId}|${brand ?? \"\"}`}");
  });
});

describe("更名 Crypto Casino → We3 Betting", () => {
  it("10 语种词典 category.casino 均为 We3 Betting", () => {
    for (const f of ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"]) {
      const d = JSON.parse(read(`locales/${f}.json`)) as { category: { casino: string } };
      expect(d.category.casino).toBe("We3 Betting");
    }
  });
  it("代码回退值已更名", () => {
    expect(read("lib/categories.ts")).toContain('casino: "We3 Betting"');
    expect(read("lib/data/platforms.ts")).toContain("name: 'We3 Betting'");
    expect(read("lib/legal-content.ts")).not.toContain("Crypto Casino");
    expect(read("lib/legal-content.ts")).toContain("We3 Betting");
  });
  it("evaluation.* 键在 zh-CN 与 en 均存在，方法论原文一致", () => {
    for (const f of ["zh-CN", "en"]) {
      const d = JSON.parse(read(`locales/${f}.json`)) as { evaluation: Record<string, string> };
      expect(d.evaluation.title).toBeTruthy();
      expect(d.evaluation.methodology).toBe(METHODOLOGY_VERBATIM);
      expect(d.evaluation.sortComposite).toBeTruthy();
      expect(d.evaluation.top10Title).toBeTruthy();
    }
  });
});
