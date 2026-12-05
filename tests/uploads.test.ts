/**
 * 图片上传 A 组用例（vitest + node:sqlite 内存 D1 替身 + 内存 R2 替身）。
 * 覆盖：魔数校验（不认扩展名）、URL 安全校验、鉴权（未登录 401 / 他人删 403）、
 * 超限 413、非法类型 400、上传→读取→删除全链路、每小时限流、后台用量统计。
 * R2 用 Map 替身注入 getCloudflareContext().env.UPLOADS；不碰线上 D1/R2。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const r2Store = new Map<string, { bytes: Uint8Array; contentType: string }>();
const fakeR2 = {
  put: async (key: string, value: ArrayBuffer | Uint8Array, options?: { httpMetadata?: { contentType?: string } }) => {
    const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
    r2Store.set(key, { bytes, contentType: options?.httpMetadata?.contentType ?? "application/octet-stream" });
  },
  get: async (key: string) => {
    const obj = r2Store.get(key);
    if (!obj) return null;
    return {
      arrayBuffer: async () => obj.bytes.buffer.slice(obj.bytes.byteOffset, obj.bytes.byteOffset + obj.bytes.byteLength) as ArrayBuffer,
      httpMetadata: { contentType: obj.contentType },
      size: obj.bytes.length,
    };
  },
  delete: async (key: string) => {
    r2Store.delete(key);
  },
};

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db), UPLOADS: fakeR2 } }) };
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

const { db, cookieJar } = await import("./fake-d1");
import { makeD1 } from "./fake-d1";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 2]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
const TEXT = new TextEncoder().encode("this is not an image at all");

const USER_TOKEN = "user-token-uploads-test";
const OTHER_TOKEN = "other-token-uploads-test";

function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

function uploadReq(file: File, purpose = "post"): Request {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("purpose", purpose);
  return new Request("http://localhost/api/uploads", { method: "POST", body: fd });
}

async function callJson(res: Promise<Response>) {
  const r = await res;
  const body = (await r.json()) as { ok: boolean; data?: Record<string, unknown>; error?: { code: string; message: string } };
  return { status: r.status, body };
}

describe("上传共享库（魔数 / URL 安全 / 配置）", () => {
  it("魔数定类型：四种真图识别，改名伪装的文本/可执行文件拒绝", async () => {
    const lib = await import("@/lib/uploads");
    expect(lib.detectImageMime(PNG)).toBe("image/png");
    expect(lib.detectImageMime(JPEG)).toBe("image/jpeg");
    expect(lib.detectImageMime(GIF)).toBe("image/gif");
    expect(lib.detectImageMime(WEBP)).toBe("image/webp");
    expect(lib.detectImageMime(TEXT)).toBeNull();
    expect(lib.detectImageMime(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull(); // MZ 可执行头
  });

  it("超限与非法类型：validateUploadBytes 按后台配置返回明确错误码", async () => {
    const lib = await import("@/lib/uploads");
    const cfg = { ...lib.DEFAULT_UPLOAD_CONFIG };
    expect(lib.validateUploadBytes(PNG, cfg).ok).toBe(true);
    expect(lib.validateUploadBytes(TEXT, cfg)).toEqual(
      expect.objectContaining({ ok: false, code: "INVALID_FILE_TYPE" }),
    );
    const big = new Uint8Array(6 * 1024 * 1024);
    big.set(PNG);
    expect(lib.validateUploadBytes(big, cfg)).toEqual(
      expect.objectContaining({ ok: false, code: "FILE_TOO_LARGE" }),
    );
  });

  it("帖子图片 URL：只接受 http(s) 与本站上传路径，拒绝危险协议与遍历", async () => {
    const lib = await import("@/lib/uploads");
    expect(lib.isSafeImageUrl("https://example.com/a.png")).toBe(true);
    expect(lib.isSafeImageUrl("http://example.com/a.png")).toBe(true);
    expect(lib.isSafeImageUrl("/api/uploads/file/uploads/post/2026/11/" + "a".repeat(32) + ".png")).toBe(true);
    expect(lib.isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(lib.isSafeImageUrl("data:image/png;base64,xxx")).toBe(false);
    expect(lib.isSafeImageUrl("//evil.example.com/a.png")).toBe(false);
    expect(lib.isSafeImageUrl("/api/uploads/file/../../etc/passwd")).toBe(false);
    expect(lib.isSafeImageUrl("/api/uploads/file/uploads/post/2026/11/evil.exe")).toBe(false);
    expect(lib.isSafeImageUrl("")).toBe(false);
  });

  it("key 随机化：两次 key 不同且符合严格形状", async () => {
    const lib = await import("@/lib/uploads");
    const k1 = lib.buildUploadKey("post", "image/png", new Date("2026-11-28T00:00:00Z"));
    const k2 = lib.buildUploadKey("post", "image/png", new Date("2026-11-28T00:00:00Z"));
    expect(k1).toMatch(/^uploads\/post\/2026\/11\/[0-9a-f]{32}\.png$/);
    expect(k1).not.toBe(k2);
    expect(lib.isValidUploadKey(k1 ?? "")).toBe(true);
  });

  it("地球仪贴图键：5 个固定 globe 键放行，.. 越界与非常规键拒绝（lane 3b）", async () => {
    const lib = await import("@/lib/uploads");
    // 5 个键形全部放行（含法线贴图 earth-normal-4k，lane 3a 登记后同形）
    expect(lib.isValidUploadKey("uploads/globe/earth-day-4k.jpg")).toBe(true);
    expect(lib.isValidUploadKey("uploads/globe/earth-night-4k.jpg")).toBe(true);
    expect(lib.isValidUploadKey("uploads/globe/earth-water-4k.png")).toBe(true);
    expect(lib.isValidUploadKey("uploads/globe/earth-clouds-4k.png")).toBe(true);
    expect(lib.isValidUploadKey("uploads/globe/earth-normal-4k.png")).toBe(true);
    // .. 越界拒绝
    expect(lib.isValidUploadKey("uploads/globe/../article/2026/12/" + "a".repeat(32) + ".png")).toBe(false);
    expect(lib.isValidUploadKey("uploads/globe/earth-day-4k.jpg/../../etc/passwd")).toBe(false);
    expect(lib.isValidUploadKey("uploads/../globe/earth-day-4k.jpg")).toBe(false);
    // 非常规后缀 / 未知名 / 无限制前缀拒绝
    expect(lib.isValidUploadKey("uploads/globe/earth-day-4k.gif")).toBe(false);
    // K5-B：WebP 主用键放行（lane 3b 时 WebP 未落地才拒绝，现已改为放行）
    expect(lib.isValidUploadKey("uploads/globe/earth-day-4k.webp")).toBe(true);
    expect(lib.isValidUploadKey("uploads/globe/earth-water-4k.webp")).toBe(true);
    // K5-B：512 预览键放行（其余键形收紧见 tests/globe-k5b.test.ts）
    expect(lib.isValidUploadKey("uploads/globe/preview/earth-day-512.webp")).toBe(true);
    expect(lib.isValidUploadKey("uploads/globe/preview/earth-clouds-512.webp")).toBe(true);
    expect(lib.isValidUploadKey("uploads/globe/earth-moon-4k.jpg")).toBe(false);
    expect(lib.isValidUploadKey("uploads/globe/earth-day-8k.jpg")).toBe(false);
    expect(lib.isValidUploadKey("uploads/globe/random-name.png")).toBe(false);
    expect(lib.isValidUploadKey("uploads/globe/earth-day-4k.jpg.exe")).toBe(false);
    // 既有严格键形不受影响
    expect(lib.isValidUploadKey("uploads/post/2026/11/" + "a".repeat(32) + ".png")).toBe(true);
    // globe 键经 isSafeImageUrl 同样放行
    expect(lib.isSafeImageUrl("/api/uploads/file/uploads/globe/earth-day-4k.jpg")).toBe(true);
    expect(lib.isSafeImageUrl("/api/uploads/file/uploads/globe/earth-moon-4k.jpg")).toBe(false);
  });

  it("英文版成对键：<32hex>.en.<ext> 放行，其他语种后缀与畸形拒绝（december-cover-en）", async () => {
    const lib = await import("@/lib/uploads");
    const hex = "1c7bb98de43c5fa79b1c5637d66e67c1";
    // 十二月大事记英文图成对键放行
    expect(lib.isValidUploadKey(`uploads/article/2026/12/${hex}.en.png`)).toBe(true);
    expect(lib.isValidUploadKey(`uploads/article/2026/12/${hex}.en.jpg`)).toBe(true);
    expect(lib.isSafeImageUrl(`/api/uploads/file/uploads/article/2026/12/${hex}.en.png`)).toBe(true);
    // 原中文键不受影响
    expect(lib.isValidUploadKey(`uploads/article/2026/12/${hex}.png`)).toBe(true);
    // 其他语种后缀不放行（只认 .en）
    expect(lib.isValidUploadKey(`uploads/article/2026/12/${hex}.fr.png`)).toBe(false);
    expect(lib.isValidUploadKey(`uploads/article/2026/12/${hex}.zh.png`)).toBe(false);
    // 畸形：hex 不足 32 位、双后缀、越界
    expect(lib.isValidUploadKey(`uploads/article/2026/12/${"a".repeat(31)}.en.png`)).toBe(false);
    expect(lib.isValidUploadKey(`uploads/article/2026/12/${hex}.en.en.png`)).toBe(false);
    expect(lib.isValidUploadKey(`uploads/article/2026/12/${hex}.en.png/../../etc/passwd`)).toBe(false);
    expect(lib.isSafeImageUrl(`/api/uploads/file/uploads/article/2026/12/${hex}.fr.png`)).toBe(false);
  });

  it("配置：缺键回默认；后台 JSON 可改上限，越界值被钳制", async () => {
    const lib = await import("@/lib/uploads");
    const d1 = makeD1(db);
    const def = await lib.getUploadConfig(d1);
    expect(def.maxFileSizeMB).toBe(5);
    expect(def.allowedMimes).toContain("image/webp");
    await d1
      .prepare("INSERT INTO system_settings (key, value) VALUES ('upload_config', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(JSON.stringify({ maxFileSizeMB: 99, allowedMimes: ["image/png", "text/html"], maxUploadsPerHour: 0, maxUploadsPerDay: 5 }))
      .run();
    const custom = await lib.getUploadConfig(d1);
    expect(custom.maxFileSizeMB).toBe(20); // 钳制到 20
    expect(custom.allowedMimes).toEqual(["image/png"]); // text/html 不在白名单
    expect(custom.maxUploadsPerHour).toBe(1); // 钳制到 ≥1
    expect(custom.maxUploadsPerDay).toBe(5);
    await d1.prepare("DELETE FROM system_settings WHERE key = 'upload_config'").run();
    expect((await lib.getUploadConfig(d1)).maxFileSizeMB).toBe(5);
  });
});

describe("上传接口（内存 D1 + 内存 R2 实测）", () => {
  beforeAll(() => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-042-uploads-20261128.sql"), "utf8"));
    const now = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    for (const [id, token] of [["user-1", USER_TOKEN], ["user-2", OTHER_TOKEN]] as const) {
      db.prepare("INSERT INTO users (id, provider, provider_id, email, display_name, status) VALUES (?, 'email', ?, ?, ?, 'active')").run(id, id, `${id}@test.local`, id);
      db.prepare("INSERT INTO user_sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)").run(`sess-${id}`, id, sha256(token), now);
    }
  });

  it("未登录上传被拒 401；登录后 PNG 上传成功，R2 与 D1 均有记录", async () => {
    const route = await import("@/app/api/uploads/route");
    cookieJar.clear();
    const anon = await callJson(route.POST(uploadReq(new File([PNG], "a.png", { type: "image/png" }))));
    expect(anon.status).toBe(401);
    expect(anon.body.error?.code).toBe("UNAUTHENTICATED");

    cookieJar.set("jb8-user", USER_TOKEN);
    const res = await callJson(route.POST(uploadReq(new File([PNG], "photo.png", { type: "image/png" }))));
    expect(res.status).toBe(201);
    const up = res.body.data?.upload as { id: string; url: string; key: string; mime: string; size: number };
    expect(up.mime).toBe("image/png");
    expect(up.url).toBe(`/api/uploads/file/${up.key}`);
    expect(r2Store.has(up.key)).toBe(true);
    const row = db.prepare("SELECT * FROM uploads WHERE id = ?").get(up.id) as Record<string, unknown> | undefined;
    expect(row?.owner_id).toBe("user-1");
    expect(row?.mime).toBe("image/png");
    expect(row?.original_name).toBe("photo.png");
    const audit = db.prepare("SELECT * FROM audit_logs WHERE entity = 'upload' AND action = 'upload.create'").get() as Record<string, unknown> | undefined;
    expect(audit?.entity_id).toBe(up.id);
  });

  it("非法类型被拒 400（文本冒充 PNG）；超大文件被拒 413", async () => {
    const route = await import("@/app/api/uploads/route");
    cookieJar.set("jb8-user", USER_TOKEN);
    const fake = await callJson(route.POST(uploadReq(new File([TEXT], "evil.png", { type: "image/png" }))));
    expect(fake.status).toBe(400);
    expect(fake.body.error?.code).toBe("INVALID_FILE_TYPE");
    // 后台把上限临时改为 1MB，再传 2MB 真 PNG
    db.prepare("INSERT INTO system_settings (key, value) VALUES ('upload_config', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(JSON.stringify({ maxFileSizeMB: 1, allowedMimes: ["image/jpeg", "image/png", "image/webp", "image/gif"], maxUploadsPerHour: 20, maxUploadsPerDay: 100 }));
    const big = new Uint8Array(2 * 1024 * 1024);
    big.set(PNG);
    const over = await callJson(route.POST(uploadReq(new File([big], "big.png", { type: "image/png" }))));
    expect(over.status).toBe(413);
    expect(over.body.error?.code).toBe("FILE_TOO_LARGE");
    db.prepare("DELETE FROM system_settings WHERE key = 'upload_config'").run();
  });

  it("读取：上传的图片可公开访问且带长期缓存；删除后不可访问", async () => {
    const route = await import("@/app/api/uploads/route");
    const fileRoute = await import("@/app/api/uploads/file/[...key]/route");
    const idRoute = await import("@/app/api/uploads/[id]/route");
    cookieJar.set("jb8-user", USER_TOKEN);
    const res = await callJson(route.POST(uploadReq(new File([JPEG], "b.jpg", { type: "image/jpeg" }), "post")));
    const up = res.body.data?.upload as { id: string; url: string; key: string };
    expect(res.status).toBe(201);
    const got = await fileRoute.GET(new Request("http://localhost" + up.url), { params: Promise.resolve({ key: up.key.split("/") }) });
    expect(got.status).toBe(200);
    expect(got.headers.get("Content-Type")).toBe("image/jpeg");
    expect(got.headers.get("Cache-Control")).toContain("immutable");
    expect(new Uint8Array(await got.arrayBuffer()).slice(0, 3)).toEqual(JPEG.slice(0, 3));

    // 他人删除被拒 403
    cookieJar.set("jb8-user", OTHER_TOKEN);
    const forbidden = await callJson(idRoute.DELETE(new Request("http://localhost/api/uploads/" + up.id, { method: "DELETE" }), { params: Promise.resolve({ id: up.id }) }));
    expect(forbidden.status).toBe(403);
    expect(r2Store.has(up.key)).toBe(true);
    // 本人删除成功，R2 与 D1 同时清理，读取变 404
    cookieJar.set("jb8-user", USER_TOKEN);
    const del = await callJson(idRoute.DELETE(new Request("http://localhost/api/uploads/" + up.id, { method: "DELETE" }), { params: Promise.resolve({ id: up.id }) }));
    expect(del.status).toBe(200);
    expect(r2Store.has(up.key)).toBe(false);
    expect(db.prepare("SELECT * FROM uploads WHERE id = ?").get(up.id)).toBeUndefined();
    const gone = await fileRoute.GET(new Request("http://localhost" + up.url), { params: Promise.resolve({ key: up.key.split("/") }) });
    expect(gone.status).toBe(404);
    // 路径遍历读取 404
    const trav = await fileRoute.GET(new Request("http://localhost/api/uploads/file/..%2F..%2Fsecret"), { params: Promise.resolve({ key: ["..", "..", "secret"] }) });
    expect(trav.status).toBe(404);
  });

  it("限流：每小时上限 1 时第二次上传 429", async () => {
    const route = await import("@/app/api/uploads/route");
    cookieJar.set("jb8-user", USER_TOKEN);
    db.prepare("INSERT INTO system_settings (key, value) VALUES ('upload_config', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(JSON.stringify({ maxFileSizeMB: 5, allowedMimes: ["image/jpeg", "image/png", "image/webp", "image/gif"], maxUploadsPerHour: 1, maxUploadsPerDay: 100 }));
    // user-1 本小时已有上传，直接再传应被拒
    const limited = await callJson(route.POST(uploadReq(new File([GIF], "c.gif", { type: "image/gif" }))));
    expect(limited.status).toBe(429);
    expect(limited.body.error?.code).toBe("RATE_LIMITED");
    db.prepare("DELETE FROM system_settings WHERE key = 'upload_config'").run();
  });

  it("后台配置往返：PUT /api/admin/settings 写 upload_config 后上传接口即按新上限校验", async () => {
    const settings = await import("@/app/api/admin/settings/route");
    const route = await import("@/app/api/uploads/route");
    // 管理员建号（首次 201；若已建则 403，继续登录即可）
    const setup = await import("@/app/api/admin/setup/route");
    const setupRes = await callJson(setup.POST(new Request("http://localhost/api/admin/setup", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" }),
    })));
    expect([200, 201, 403].includes(setupRes.status)).toBe(true);
    const login = await import("@/app/api/admin/auth/login/route");
    const loginRes = await callJson(login.POST(new Request("http://localhost/api/admin/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@test.local", password: "Test1234" }),
    })));
    expect(loginRes.status).toBe(200);
    const putRes = await callJson(settings.PUT(new Request("http://localhost/api/admin/settings", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: { upload_config: JSON.stringify({ maxFileSizeMB: 1, allowedMimes: ["image/png"], maxUploadsPerHour: 20, maxUploadsPerDay: 100 }) } }),
    })));
    expect(putRes.status).toBe(200);
    // JPEG 现被类型白名单拒绝；2MB PNG 被新 1MB 上限拒绝；小 PNG 通过
    cookieJar.set("jb8-user", USER_TOKEN);
    const jpegRejected = await callJson(route.POST(uploadReq(new File([JPEG], "j.jpg", { type: "image/jpeg" }))));
    expect(jpegRejected.status).toBe(400);
    expect(jpegRejected.body.error?.code).toBe("INVALID_FILE_TYPE");
    const big = new Uint8Array(2 * 1024 * 1024);
    big.set(PNG);
    const overRejected = await callJson(route.POST(uploadReq(new File([big], "big2.png", { type: "image/png" }))));
    expect(overRejected.status).toBe(413);
    const smallOk = await callJson(route.POST(uploadReq(new File([PNG], "ok.png", { type: "image/png" }))));
    expect(smallOk.status).toBe(201);
    // 恢复默认配置
    await callJson(settings.PUT(new Request("http://localhost/api/admin/settings", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: { upload_config: JSON.stringify({ maxFileSizeMB: 5, allowedMimes: ["image/jpeg", "image/png", "image/webp", "image/gif"], maxUploadsPerHour: 20, maxUploadsPerDay: 100 }) } }),
    })));
  });

  it("列表：只列自己的上传；管理员用量统计可读", async () => {
    const route = await import("@/app/api/uploads/route");
    cookieJar.set("jb8-user", USER_TOKEN);
    const mine = await callJson(route.GET(new Request("http://localhost/api/uploads")));
    expect(mine.status).toBe(200);
    const items = mine.body.data?.items as Array<{ url: string }>;
    expect(items.length).toBeGreaterThanOrEqual(1);
    expect(items.every((i) => i.url.startsWith("/api/uploads/file/uploads/post/"))).toBe(true);
    cookieJar.set("jb8-user", OTHER_TOKEN);
    const others = await callJson(route.GET(new Request("http://localhost/api/uploads")));
    expect((others.body.data?.items as unknown[]).length).toBe(0);

    // 管理员建号 + 登录后读用量统计
    const setup = await import("@/app/api/admin/setup/route");
    const setupRes = await callJson(setup.POST(new Request("http://localhost/api/admin/setup", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" }),
    })));
    expect([200, 201, 403].includes(setupRes.status)).toBe(true);
    const login = await import("@/app/api/admin/auth/login/route");
    const loginRes = await callJson(login.POST(new Request("http://localhost/api/admin/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@test.local", password: "Test1234" }),
    })));
    expect(loginRes.status).toBe(200);
    const stats = await import("@/app/api/admin/uploads/stats/route");
    const s = await callJson(stats.GET());
    expect(s.status).toBe(200);
    const usage = (s.body.data as { usage: { totalCount: number; totalBytes: number }; config: { maxFileSizeMB: number } }).usage;
    expect(usage.totalCount).toBeGreaterThanOrEqual(1);
    expect(usage.totalBytes).toBeGreaterThan(0);
    expect((s.body.data as { config: { maxFileSizeMB: number } }).config.maxFileSizeMB).toBe(5);
  });
});
