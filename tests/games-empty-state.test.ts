/**
 * JB8 游戏模块定向测试（fun-removal 阶段 3，迁移 089）。
 * 只测纯函数，不接 D1、不跑 build：
 * - 空库时筛选/排序返回空（铁律：无真实数据不上架空列表）；
 * - 分类/搜索筛选与 hot/latest/name 三种排序；
 * - slug 校验、试玩入口判定（仅已发布 + 真实 http(s) 链接才可玩）；
 * - 接入状态预留位当前全部未接入（不伪造）；
 * - 词典取词：缺 key 回落英文，不漏中文。
 */
import { describe, expect, it } from "vitest";
import {
  GAME_INTEGRATION_STATUS,
  filterAndSortGames,
  isGamePlayable,
  isValidGameSlug,
  parseGameSortParam,
  type GameListItem,
} from "@/lib/games";
import { getGameStrings } from "@/lib/game-strings";
import type { Dictionary } from "@/lib/i18n";

function row(partial: Partial<GameListItem>): GameListItem {
  return {
    id: "g1",
    slug: "demo-game",
    title: "Demo Game",
    summary: "",
    description: "",
    rules: "",
    category_id: "c1",
    provider_id: "p1",
    status: "published",
    featured: 0,
    sort_order: 0,
    play_url: "",
    logo_path: "",
    cover_color: "#7C5CFF",
    published_at: "2026-12-05T00:00:00.000Z",
    created_at: "2026-12-05T00:00:00.000Z",
    updated_at: "2026-12-05T00:00:00.000Z",
    category_name: "Arcade",
    category_slug: "arcade",
    provider_name: "Demo Provider",
    provider_slug: "demo-provider",
    provider_integration_status: "not_connected",
    ...partial,
  };
}

describe("JB8 游戏空态（无真实数据不上架空列表）", () => {
  it("空列表筛选/排序后仍为空", () => {
    expect(filterAndSortGames([], { sort: "hot" })).toEqual([]);
    expect(filterAndSortGames([], { category: "arcade", q: "x", sort: "latest" })).toEqual([]);
  });

  it("分类与搜索筛选只返回真实匹配行", () => {
    const games = [
      row({ id: "g1", slug: "alpha", title: "Alpha Quest", category_slug: "arcade" }),
      row({ id: "g2", slug: "beta", title: "Beta Cards", category_slug: "cards", category_name: "Cards" }),
    ];
    expect(filterAndSortGames(games, { category: "cards" }).map((g) => g.slug)).toEqual(["beta"]);
    expect(filterAndSortGames(games, { q: "alpha" }).map((g) => g.slug)).toEqual(["alpha"]);
    expect(filterAndSortGames(games, { q: "不存在" })).toEqual([]);
  });

  it("hot 排序：featured 优先，其次 sort_order；latest 按创建时间倒序；name 按标题字母序", () => {
    const games = [
      row({ id: "g1", slug: "b-game", title: "B Game", featured: 0, sort_order: 2, created_at: "2026-12-01T00:00:00.000Z" }),
      row({ id: "g2", slug: "a-game", title: "A Game", featured: 1, sort_order: 9, created_at: "2026-12-02T00:00:00.000Z" }),
      row({ id: "g3", slug: "c-game", title: "C Game", featured: 0, sort_order: 1, created_at: "2026-12-03T00:00:00.000Z" }),
    ];
    expect(filterAndSortGames(games, { sort: "hot" }).map((g) => g.slug)).toEqual(["a-game", "c-game", "b-game"]);
    expect(filterAndSortGames(games, { sort: "latest" }).map((g) => g.slug)).toEqual(["c-game", "a-game", "b-game"]);
    expect(filterAndSortGames(games, { sort: "name" }).map((g) => g.slug)).toEqual(["a-game", "b-game", "c-game"]);
  });
});

describe("JB8 游戏 slug / 排序参数 / 试玩入口判定", () => {
  it("slug 只接受小写字母、数字、连字符", () => {
    expect(isValidGameSlug("black-jack-2")).toBe(true);
    expect(isValidGameSlug("BlackJack")).toBe(false);
    expect(isValidGameSlug("black_jack")).toBe(false);
    expect(isValidGameSlug("")).toBe(false);
  });

  it("非法排序参数回落 hot", () => {
    expect(parseGameSortParam("bogus")).toBe("hot");
    expect(parseGameSortParam(undefined)).toBe("hot");
    expect(parseGameSortParam("latest")).toBe("latest");
  });

  it("试玩入口仅在已发布 + 真实 http(s) 链接时可展示", () => {
    expect(isGamePlayable({ status: "published", play_url: "https://example.com/play" })).toBe(true);
    expect(isGamePlayable({ status: "published", play_url: "" })).toBe(false);
    expect(isGamePlayable({ status: "draft", play_url: "https://example.com/play" })).toBe(false);
    expect(isGamePlayable({ status: "published", play_url: "javascript:alert(1)" })).toBe(false);
  });
});

describe("JB8 游戏接入状态预留位（不伪造）", () => {
  it("供应商 API / 虚拟积分钱包 / 结算接口当前全部未接入", () => {
    expect(GAME_INTEGRATION_STATUS).toEqual({
      providerApi: "not_connected",
      wallet: "not_connected",
      settlement: "not_connected",
    });
  });
});

describe("JB8 游戏词典取词", () => {
  it("缺 key 回落英文，不漏中文", () => {
    const s = getGameStrings({} as Dictionary);
    expect(s.empty).toBe("No games yet");
    expect(s.title).toBe("JB8 Games");
  });

  it("有 key 时取词典值", () => {
    const s = getGameStrings({ game: { title: "测试标题", empty: "暂无游戏" } } as Dictionary);
    expect(s.title).toBe("测试标题");
    expect(s.empty).toBe("暂无游戏");
  });
});
