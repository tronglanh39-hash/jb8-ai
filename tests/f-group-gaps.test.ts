/**
 * F 组补缺（2026-11-26）实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：
 * - G8 站内搜索后台配置 getSearchConfig：缺键回默认、范围开关、上限夹取；
 * - 任务 13 用户侧统一错误体 apiFail：{ ok:false, error:{code,message} }；
 * - G-5 品牌资产地址解析 resolveBrandAssetUrl：空回内置、安全直通、危险回退。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { makeD1 } from "./fake-d1";
import { getSearchConfig, DEFAULT_SEARCH_CONFIG } from "@/lib/search";
import { apiFail } from "@/lib/api-errors";
import { resolveBrandAssetUrl } from "@/lib/site-config";

function freshDb() {
  const database = new DatabaseSync(":memory:");
  database.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
  return { database, db: makeD1(database) };
}

function setSetting(database: DatabaseSync, key: string, value: string) {
  database
    .prepare("INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(key, value, "2026-11-26T00:00:00.000Z");
}

describe("G8 getSearchConfig", () => {
  it("无键时全开、各 20 条", async () => {
    const { db } = freshDb();
    expect(await getSearchConfig(db)).toEqual(DEFAULT_SEARCH_CONFIG);
    expect(await getSearchConfig(null)).toEqual(DEFAULT_SEARCH_CONFIG);
  });

  it("范围开关 0 关闭对应范围；1 保持开启", async () => {
    const { database, db } = freshDb();
    setSetting(database, "search_scope_platforms", "0");
    setSetting(database, "search_scope_community", "1");
    const c = await getSearchConfig(db);
    expect(c.platformsEnabled).toBe(false);
    expect(c.communityEnabled).toBe(true);
  });

  it("上限 1–50 生效；越界/非数字回默认 20", async () => {
    const { database, db } = freshDb();
    setSetting(database, "search_limit_platforms", "5");
    setSetting(database, "search_limit_community", "99");
    expect(await getSearchConfig(db)).toMatchObject({ limitPlatforms: 5, limitCommunity: 20 });
    setSetting(database, "search_limit_platforms", "0");
    setSetting(database, "search_limit_community", "abc");
    expect(await getSearchConfig(db)).toMatchObject({ limitPlatforms: 20, limitCommunity: 20 });
  });
});

describe("任务 13 apiFail", () => {
  it("错误体为 { ok:false, error:{code,message} }，状态码与附加字段透传", async () => {
    const r = apiFail("INVALID_JSON", "请求体须为 JSON", 400);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({
      ok: false,
      error: { code: "INVALID_JSON", message: "请求体须为 JSON" },
    });
    const r2 = apiFail("MISSING_SIGNATURE", "缺少回传签名", 401, { signature_verified: false });
    expect(r2.status).toBe(401);
    expect(await r2.json()).toEqual({
      ok: false,
      error: { code: "MISSING_SIGNATURE", message: "缺少回传签名" },
      signature_verified: false,
    });
  });
});

describe("G-5 resolveBrandAssetUrl", () => {
  it("空值回内置文件；站内相对路径与 https 外链直通；危险地址回内置文件", () => {
    expect(resolveBrandAssetUrl("", "/brand/logo-dark.svg")).toBe("/brand/logo-dark.svg");
    expect(resolveBrandAssetUrl("/brand/custom-dark.png", "/brand/logo-dark.svg")).toBe("/brand/custom-dark.png");
    expect(resolveBrandAssetUrl("https://cdn.example.com/fav.svg", "/brand/favicon.svg")).toBe("https://cdn.example.com/fav.svg");
    expect(resolveBrandAssetUrl("javascript:alert(1)", "/brand/favicon.svg")).toBe("/brand/favicon.svg");
    expect(resolveBrandAssetUrl("//evil.example.com/x.png", "/brand/favicon.svg")).toBe("/brand/favicon.svg");
  });
});
