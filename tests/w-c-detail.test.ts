/**
 * W-C（2026-11-30，五阶段整改 W-3）：详情页统一标准实测。
 *
 * 只测 lib/detail-sections.ts 的 W-C 纯函数 + getPlatformFactsMeta（内存 D1）：
 * 结构化事实七行 / 奖金卡固定字段六行 / 问答式 About 九问 / 官方外链清单
 * 与逐条点通标注。原则：缺失写明、不编数——凡 D1 无列的字段一律返回 null。
 *
 * 评分：本文件不测 getEffectiveRating（W-D 包正在改它）；只测 builder 对
 * 调用方传入的 rating 值的原样呈现（null → 缺失行；传入的具体值 → 格式化），
 * 不断言任何模拟分数/默认值。
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

const { makeD1 } = await import("./fake-d1");

const {
 buildAboutQa,
 buildBonusFacts,
 buildOfficialLinks,
 buildPlatformFacts,
 checkExternalLink,
 getPlatformFactsMeta,
} = await import("@/lib/detail-sections");

const freshDb = new DatabaseSync(":memory:");
freshDb.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
const d1 = makeD1(freshDb);

function baseFacts() {
 return {
  categoryName: "CEX",
  tags: ["Spot", "Futures"],
  hasEligibilitySection: true,
  updatedLabel: "2026/11/27",
  rating: null as number | null,
 };
}

describe("W-C 结构化事实（buildPlatformFacts）", () => {
 it("固定七行、顺序固定：分类 / 支持链 / 语言 / 地区限制 / 功能特点 / 评分 / 更新时间", () => {
  const rows = buildPlatformFacts({ ...baseFacts(), rating: 4.5 });
  expect(rows.map((r) => r.key)).toEqual([
   "category",
   "chains",
   "languages",
   "regions",
   "features",
   "rating",
   "updated",
  ]);
  expect(rows.find((r) => r.key === "category")?.value).toBe("CEX");
  expect(rows.find((r) => r.key === "features")?.value).toEqual(["Spot", "Futures"]);
  expect(rows.find((r) => r.key === "updated")?.value).toBe("2026/11/27");
 });

 it("支持链 / 语言：D1 无列、调用方不传 → 缺失（null），不编数、不偷静态种子", () => {
  const rows = buildPlatformFacts(baseFacts());
  expect(rows.find((r) => r.key === "chains")?.value).toBeNull();
  expect(rows.find((r) => r.key === "languages")?.value).toBeNull();
  // 显式传空数组同样是缺失。
  const rows2 = buildPlatformFacts({ ...baseFacts(), chains: [], languages: [] });
  expect(rows2.find((r) => r.key === "chains")?.value).toBeNull();
  expect(rows2.find((r) => r.key === "languages")?.value).toBeNull();
 });

 it("调用方传入已核实的支持链/语言时原样展示，并去重、去空白", () => {
  const rows = buildPlatformFacts({
   ...baseFacts(),
   chains: ["Ethereum", " Solana ", "Ethereum"],
   languages: ["English"],
  });
  expect(rows.find((r) => r.key === "chains")?.value).toEqual(["Ethereum", "Solana"]);
  expect(rows.find((r) => r.key === "languages")?.value).toEqual(["English"]);
 });

 it("地区限制：有参与条件区时指向该区（不复述正文）；无区时缺失", () => {
  const withSection = buildPlatformFacts(baseFacts());
  const regions = withSection.find((r) => r.key === "regions");
  expect(regions?.pointsToEligibility).toBe(true);
  expect(regions?.value).toBeNull();
  const withoutSection = buildPlatformFacts({ ...baseFacts(), hasEligibilitySection: false });
  expect(withoutSection.find((r) => r.key === "regions")?.pointsToEligibility).toBe(false);
 });

 it("评分：null → 缺失行（前台显示“暂无评分”）；传入值只做一位小数格式化", () => {
  const missing = buildPlatformFacts(baseFacts());
  expect(missing.find((r) => r.key === "rating")?.value).toBeNull();
  const present = buildPlatformFacts({ ...baseFacts(), rating: 4.5 });
  expect(present.find((r) => r.key === "rating")?.value).toBe("4.5 / 5");
 });

 it("功能特点：无标签 → 缺失；有标签 → 原样列出", () => {
  const rows = buildPlatformFacts({ ...baseFacts(), tags: [] });
  expect(rows.find((r) => r.key === "features")?.value).toBeNull();
 });
});

describe("W-C 奖金卡固定字段（buildBonusFacts）", () => {
 it("固定六行：适用人群 / 流水 / 最低存款 / 最高提现 / 适用游戏 / 有效期", () => {
  const rows = buildBonusFacts({
   isAdult: false,
   reward: { expires_at: "2026-12-31", status: "published" },
   expiresLabel: "2026/12/31",
  });
  expect(rows.map((r) => r.key)).toEqual([
   "audience",
   "wagering",
   "minDeposit",
   "maxCashout",
   "gameTypes",
   "validUntil",
  ]);
  expect(rows.find((r) => r.key === "validUntil")?.value).toBe("2026/12/31");
 });

 it("流水 / 最低存款 / 最高提现 / 适用游戏：D1 无结构化列 → 一律缺失，不编数", () => {
  const rows = buildBonusFacts({
   isAdult: false,
   reward: { expires_at: "2026-12-31", status: "published" },
   expiresLabel: "2026/12/31",
  });
  for (const key of ["wagering", "minDeposit", "maxCashout", "gameTypes"] as const) {
   expect(rows.find((r) => r.key === key)?.value).toBeNull();
  }
 });

 it("适用人群：isAdult 为真 → 18+；否则缺失", () => {
  const adult = buildBonusFacts({
   isAdult: true,
   reward: { expires_at: null, status: "published" },
   expiresLabel: null,
  });
  expect(adult.find((r) => r.key === "audience")?.value).toBe("18+");
  const other = buildBonusFacts({
   isAdult: false,
   reward: { expires_at: null, status: "published" },
   expiresLabel: null,
  });
  expect(other.find((r) => r.key === "audience")?.value).toBeNull();
 });

 it("有效期：无 expires_at → 缺失；奖励已结束 → ended 标记且不显示日期", () => {
  const noExpiry = buildBonusFacts({
   isAdult: false,
   reward: { expires_at: null, status: "published" },
   expiresLabel: null,
  });
  expect(noExpiry.find((r) => r.key === "validUntil")?.value).toBeNull();
  expect(noExpiry.find((r) => r.key === "validUntil")?.ended).toBe(false);
  const ended = buildBonusFacts({
   isAdult: false,
   reward: { expires_at: "2026-11-01", status: "ended" },
   expiresLabel: "2026/11/1",
  });
  expect(ended.find((r) => r.key === "validUntil")?.value).toBeNull();
  expect(ended.find((r) => r.key === "validUntil")?.ended).toBe(true);
 });
});

describe("W-C 问答式 About（buildAboutQa）", () => {
 function baseQa() {
  return {
   name: "Example",
   description: "An example exchange.",
   categoryName: "CEX",
   officialUrl: "https://example.com",
   officialHost: "example.com",
   rewardTitle: "Welcome bonus",
   rewardStatus: "published",
   hasEligibilitySection: true,
   verifiedLabel: "2026/11/27",
  };
 }

 it("九问、顺序固定：可答的在前，暂无资料的在后", () => {
  const items = buildAboutQa(baseQa());
  expect(items.map((i) => i.id)).toEqual([
   "what-is",
   "category",
   "official-website",
   "rewards",
   "regions",
   "founders",
   "launched",
   "fees",
   "last-verified",
  ]);
 });

 it("可答的问：简介 / 分类 / 官网（链接 + 域名）/ 奖励标题 / 最后核验日期", () => {
  const items = buildAboutQa(baseQa());
  const byId = new Map(items.map((i) => [i.id, i]));
  expect(byId.get("what-is")?.answer).toBe("An example exchange.");
  expect(byId.get("what-is")?.kind).toBe("text");
  expect(byId.get("category")?.answer).toBe("CEX");
  const site = byId.get("official-website");
  expect(site?.kind).toBe("link");
  expect(site?.href).toBe("https://example.com");
  expect(site?.answer).toBe("example.com");
  expect(byId.get("rewards")?.answer).toBe("Welcome bonus");
  expect(byId.get("last-verified")?.answer).toBe("2026/11/27");
 });

 it("地区限制：有参与条件区时指向该区；无区时仍为缺失", () => {
  const items = buildAboutQa(baseQa());
  expect(items.find((i) => i.id === "regions")?.pointsToEligibility).toBe(true);
  const items2 = buildAboutQa({ ...baseQa(), hasEligibilitySection: false });
  expect(items2.find((i) => i.id === "regions")?.pointsToEligibility).toBe(false);
  expect(items2.find((i) => i.id === "regions")?.kind).toBe("missing");
 });

 it("创始人 / 上线时间 / 费率：D1 无字段 → 一律缺失，不编造", () => {
  const items = buildAboutQa(baseQa());
  for (const id of ["founders", "launched", "fees"] as const) {
   const item = items.find((i) => i.id === id);
   expect(item?.kind).toBe("missing");
   expect(item?.answer).toBeNull();
  }
 });

 it("无简介 / 无官网 / 无核验日期时对应问为缺失；奖励已结束带 ended 状态", () => {
  const items = buildAboutQa({
   ...baseQa(),
   description: "  ",
   officialUrl: "",
   officialHost: "",
   rewardTitle: null,
   rewardStatus: "ended",
   verifiedLabel: null,
  });
  const byId = new Map(items.map((i) => [i.id, i]));
  expect(byId.get("what-is")?.kind).toBe("missing");
  expect(byId.get("official-website")?.kind).toBe("missing");
  expect(byId.get("last-verified")?.kind).toBe("missing");
  expect(byId.get("rewards")?.rewardState).toBe("ended");
  const noActivity = buildAboutQa({ ...baseQa(), rewardTitle: null, rewardStatus: "no_activity" });
  expect(noActivity.find((i) => i.id === "rewards")?.rewardState).toBe("no_activity");
 });
});

describe("W-C 官方外链清单（buildOfficialLinks）", () => {
 it("只有官网时只列一条；备用链接不同时追加；与官网相同时去重", () => {
  expect(buildOfficialLinks({ officialUrl: "https://example.com", backupUrl: null })).toEqual([
   { kind: "official", url: "https://example.com", host: "example.com" },
  ]);
  const withBackup = buildOfficialLinks({
   officialUrl: "https://example.com",
   backupUrl: "https://backup.example.com/",
  });
  expect(withBackup.map((l) => l.kind)).toEqual(["official", "backup"]);
  expect(withBackup[1].host).toBe("backup.example.com");
  const dup = buildOfficialLinks({
   officialUrl: "https://example.com",
   backupUrl: "https://example.com",
  });
  expect(dup).toHaveLength(1);
 });

 it("无官网、无备用 → 空清单；非法 URL 的 host 回退原串", () => {
  expect(buildOfficialLinks({ officialUrl: "", backupUrl: "" })).toEqual([]);
  const bad = buildOfficialLinks({ officialUrl: "not a url", backupUrl: null });
  expect(bad[0].host).toBe("not a url");
 });
});

describe("W-C 官方外链逐条点通（checkExternalLink，注入 stub fetch，不联网）", () => {
 const stubFetch = (status: number) =>
  (async () => ({ status, ok: status >= 200 && status < 300 }) as Response) as typeof fetch;

 it("2xx / 3xx → ok；404 / 410 → unreachable；其它 4xx/5xx → unverified", async () => {
  await expect(checkExternalLink("https://example.com", stubFetch(200))).resolves.toEqual({
   url: "https://example.com",
   status: "ok",
  });
  await expect(checkExternalLink("https://example.com", stubFetch(301))).resolves.toEqual({
   url: "https://example.com",
   status: "ok",
  });
  await expect(checkExternalLink("https://example.com", stubFetch(404))).resolves.toEqual({
   url: "https://example.com",
   status: "unreachable",
  });
  await expect(checkExternalLink("https://example.com", stubFetch(410))).resolves.toEqual({
   url: "https://example.com",
   status: "unreachable",
  });
  await expect(checkExternalLink("https://example.com", stubFetch(403))).resolves.toEqual({
   url: "https://example.com",
   status: "unverified",
  });
  await expect(checkExternalLink("https://example.com", stubFetch(500))).resolves.toEqual({
   url: "https://example.com",
   status: "unverified",
  });
 });

 it("连接失败 → unreachable；超时 → unverified（超时 ≠ 失效）；非 http(s) → unverified", async () => {
  const failing = (async () => {
   throw new TypeError("fetch failed");
  }) as typeof fetch;
  await expect(checkExternalLink("https://example.com", failing)).resolves.toEqual({
   url: "https://example.com",
   status: "unreachable",
  });
  const timeoutErr = new Error("The operation timed out.");
  timeoutErr.name = "TimeoutError";
  const timingOut = (async () => {
   throw timeoutErr;
  }) as typeof fetch;
  await expect(checkExternalLink("https://example.com", timingOut)).resolves.toEqual({
   url: "https://example.com",
   status: "unverified",
  });
  await expect(checkExternalLink("ftp://example.com/file", stubFetch(200))).resolves.toEqual({
   url: "ftp://example.com/file",
   status: "unverified",
  });
  await expect(checkExternalLink("not a url", stubFetch(200))).resolves.toEqual({
   url: "not a url",
   status: "unverified",
  });
 });
});

describe("W-C 事实区元数据（getPlatformFactsMeta，内存 D1）", () => {
 it("读出现有列 updated_at / backup_url；未知 slug 与 db=null 返回 null", async () => {
  freshDb
   .prepare("INSERT OR IGNORE INTO platform_categories (slug, name) VALUES (?, ?)")
   .run("cex", "CEX");
  freshDb
   .prepare(
    "INSERT INTO platforms (id, slug, name, category, official_url, backup_url, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
   )
   .run("pl-wc", "wc-example", "WC Example", "cex", "https://example.com", "https://backup.example.com", "2026-11-27 10:00:00");
  await expect(getPlatformFactsMeta(d1, "wc-example")).resolves.toEqual({
   updatedAt: "2026-11-27 10:00:00",
   backupUrl: "https://backup.example.com",
  });
  await expect(getPlatformFactsMeta(d1, "no-such-slug")).resolves.toBeNull();
  await expect(getPlatformFactsMeta(null, "wc-example")).resolves.toBeNull();
 });
});
