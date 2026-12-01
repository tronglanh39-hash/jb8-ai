/**
 * 社区生态五家落地（用户决定 2026-11-28 02:01，vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：
 * 1. migration-024 应用到“线上缺陷态”库（TikTok/YouTube 行 url 为后台管理页地址
 *    且 enabled=1，见 migration-013）后：五家启用 + 链接 + 排序 + 图标路径 + 备注，
 *    TikTok 禁用且 url 置 NULL（错值彻底清除）、Facebook/Instagram 保持禁用，
 *    全表恰好 5 行 enabled=1。
 * 2. 五个新图标 SVG：文件存在、为有效 SVG、品牌色圆盘正确、字形路径与
 *    Simple Icons 14.15.0 原文件（tests/fixtures/simple-icons/，CC0）逐字一致、
 *    不含旧版 <text> 近似字形。
 * 3. 前台 CommunityBar：五家渲染且 href/icon 正确；TikTok 不渲染；无可用入口时不输出。
 * 4. 无 D1 回退（lib/data/communities.ts）：五家启用且链接正确。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeAll } from "vitest";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

vi.mock("next/headers", async () => {
  const m = await import("./fake-d1");
  return {
    cookies: async () => ({
      get: (name: string) => {
        const v = m.cookieJar.get(name);
        return v === undefined ? undefined : { value: v };
      },
      set: (name: string, value: string) => {
        m.cookieJar.set(name, value);
      },
    }),
  };
});

const { db } = await import("./fake-d1");

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

const FIVE = [
  { slug: "telegram", name: "Telegram", url: "https://t.me/wwnn", sort: 1, brand: "#26A5E4", placeholder: false },
  { slug: "youtube", name: "YouTube", url: "https://www.youtube.com", sort: 2, brand: "#FF0000", placeholder: true },
  { slug: "x", name: "X", url: "https://x.com", sort: 3, brand: "#000000", placeholder: true },
  { slug: "whatsapp", name: "WhatsApp", url: "https://www.whatsapp.com", sort: 4, brand: "#25D366", placeholder: true },
  { slug: "threads", name: "Threads", url: "https://www.threads.net", sort: 5, brand: "#000000", placeholder: true },
] as const;

type Row = { slug: string; name: string; url: string | null; enabled: number; sort_order: number; icon: string; note: string };

function extractPathD(svg: string): string {
  const m = svg.match(/<path d="([^"]+)"[^>]*>/);
  if (!m) throw new Error("SVG 中没有 <path d=...>");
  return m[1];
}

describe("社区生态五家（migration-024 + 新图标 + CommunityBar）", () => {
  let rows: Row[] = [];

  beforeAll(() => {
    // 1) 先造出线上缺陷态：8 行都在，TikTok/YouTube 的 url 为后台管理页地址且 enabled=1
    //    （migration-013 只禁用未清值；本次迁移须把错值彻底清掉）。
    const insert = db.prepare(
      "INSERT INTO communities (slug, name, url, enabled, sort_order, icon) VALUES (?, ?, ?, ?, ?, '')",
    );
    const seed: Array<[string, string, string | null, number, number]> = [
      ["telegram", "Telegram", null, 0, 1],
      ["tiktok", "TikTok", "https://jb8-ai.tronglanh39.workers.dev/admin/communities", 1, 2],
      ["youtube", "YouTube", "https://jb8-ai.tronglanh39.workers.dev/admin/communities", 1, 3],
      ["x", "X", null, 0, 4],
      ["facebook", "Facebook", null, 0, 5],
      ["instagram", "Instagram", null, 0, 6],
      ["threads", "Threads", null, 0, 7],
      ["whatsapp", "WhatsApp", null, 0, 8],
    ];
    for (const [slug, name, url, enabled, sort] of seed) insert.run(slug, name, url, enabled, sort);
    // 2) 应用 migration-024（只执行一次；ALTER TABLE ADD COLUMN note 不可重复执行，
    //    与 migration-007 等文件的既有约定一致）。
    db.exec(read("database/migration-024-communities-five.sql"));
    rows = db.prepare("SELECT slug, name, url, enabled, sort_order, icon, note FROM communities ORDER BY sort_order").all() as Row[];
  });

  it("migration-024：五家启用 + 链接 + 排序 + 图标 + 备注；全表恰好 5 行启用", () => {
    expect(rows.filter((r) => r.enabled === 1)).toHaveLength(5);
    for (const f of FIVE) {
      const r = rows.find((x) => x.slug === f.slug);
      expect(r).toBeDefined();
      expect(r?.name).toBe(f.name);
      expect(r?.url).toBe(f.url);
      expect(r?.enabled).toBe(1);
      expect(r?.sort_order).toBe(f.sort);
      expect(r?.icon).toBe(`/communities/${f.slug}.svg`);
      if (f.placeholder) expect(r?.note).toMatch(/占位链接/);
      else expect(r?.note).toMatch(/真实官方链接/);
    }
    expect(rows.map((r) => r.slug)).toEqual([
      "telegram", "youtube", "x", "whatsapp", "threads", "tiktok", "facebook", "instagram",
    ]);
  });

  it("migration-024：TikTok 禁用且错误地址已清空（url NULL、note 为空）；Facebook/Instagram 保持禁用", () => {
    const tiktok = rows.find((r) => r.slug === "tiktok");
    expect(tiktok?.enabled).toBe(0);
    expect(tiktok?.url).toBeNull();
    expect(tiktok?.note).toBe("");
    // 数据库里不再留任何后台管理页地址。
    expect(rows.map((r) => r.url).join("|")).not.toMatch(/\/admin\//);
    for (const slug of ["facebook", "instagram"]) {
      const r = rows.find((x) => x.slug === slug);
      expect(r?.enabled).toBe(0);
      expect(r?.url).toBeNull();
    }
  });

  it("D1 → 前台取数 getCommunities() 返回五家（含图标路径）", async () => {
    const { getCommunities } = await import("@/lib/content");
    const list = await getCommunities();
    const visible = list.filter((c) => c.enabled && c.url);
    expect(visible.map((c) => [c.slug, c.url, c.icon])).toEqual(
      FIVE.map((f) => [f.slug, f.url, `/communities/${f.slug}.svg`]),
    );
  });

  it("新图标 SVG：存在、有效、品牌色正确、字形路径与 Simple Icons 14.15.0 原文件逐字一致", () => {
    for (const f of FIVE) {
      const file = path.join(root, "public/communities", `${f.slug}.svg`);
      expect(fs.existsSync(file)).toBe(true);
      const svg = fs.readFileSync(file, "utf8");
      expect(svg).toMatch(/^<svg /);
      expect(svg).toContain('viewBox="0 0 120 120"');
      expect(svg).toContain(`fill="${f.brand}"`); // 官方品牌色圆盘
      expect(svg).not.toContain("<text"); // 旧版 Threads 用 <text>@</text> 近似，已废弃
      const fixture = read(`tests/fixtures/simple-icons/${f.slug}.svg`);
      expect(extractPathD(svg)).toBe(extractPathD(fixture));
      expect(svg).toContain('fill="#FFFFFF"'); // 白色官方字形
    }
  });

  it("CommunityBar：渲染五家且 href/icon 正确；TikTok 不渲染；无可用入口时不输出", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { default: CommunityBar } = await import("@/components/CommunityBar");
    const communities = rows.map((r) => ({
      slug: r.slug,
      name: r.name,
      url: r.url,
      enabled: r.enabled === 1,
      icon: r.icon,
    }));
    const html = renderToStaticMarkup(createElement(CommunityBar, { locale: "zh-CN", communities }));
    for (const f of FIVE) {
      expect(html).toContain(`href="${f.url}"`);
      expect(html).toContain(`src="/communities/${f.slug}.svg"`);
      expect(html).toContain(f.name);
    }
    expect(html).not.toContain("TikTok");
    expect(html).not.toContain("tiktok");
    expect(html).not.toContain("/admin/");
    expect((html.match(/<a /g) ?? []).length).toBe(5);
    // 只有 TikTok（禁用、无链接）时不输出任何内容。
    const empty = renderToStaticMarkup(
      createElement(CommunityBar, {
        locale: "zh-CN",
        communities: [{ slug: "tiktok", name: "TikTok", url: null, enabled: false, icon: "/communities/tiktok.svg" }],
      }),
    );
    expect(empty).toBe("");
  });

  it("无 D1 回退：getEnabledCommunities() 返回五家且链接正确", async () => {
    const { getEnabledCommunities } = await import("@/lib/data/communities");
    expect(getEnabledCommunities().map((c) => [c.slug, c.url])).toEqual(
      FIVE.map((f) => [f.slug, f.url]),
    );
  });
});
