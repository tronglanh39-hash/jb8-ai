/**
 * MFA（B 轮 2026-11-28）测试：TOTP / 密钥加解密 / 恢复码 / 限流 / 挑战 token
 * 单次使用 / 登录两步流程 / 超级管理员撤销，全部用 tests/fake-d1.ts 的
 * 内存 D1（node:sqlite）+ 迁移 043 实测路由处理器。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";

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

const { db, cookieJar } = await import("./fake-d1");
import { makeD1 } from "./fake-d1";
import {
  base32Encode,
  base32Decode,
  generateTotpSecret,
  totpCode,
  verifyTotp,
  encryptTotpSecret,
  decryptTotpSecret,
  resolveMfaKey,
  generateRecoveryCodes,
  hashRecoveryCodes,
  consumeRecoveryCode,
  parseRecoveryHashes,
  createMfaChallenge,
  consumeMfaChallenge,
  recordLoginAttempt,
  getLoginLockState,
  setMfaFields,
  mfaSetupRequiredFor,
} from "@/lib/mfa";
import { hashPassword } from "@/lib/auth";

const d1 = makeD1(db);
const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as { ok: boolean; data?: Record<string, unknown>; error?: { code: string; message: string } };
  return { status: r.status, body };
};

async function createAdmin(email: string, role = "operator") {
  const { hash, salt } = await hashPassword("Passw0rd1");
  const id = `admin_${email.split("@")[0]}`;
  await d1
    .prepare("INSERT INTO admin_users (id, email, display_name, password_hash, password_salt, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'active', datetime('now'), datetime('now'))")
    .bind(id, email, email.split("@")[0], hash, salt, role)
    .run();
  return id;
}

beforeAll(() => {
  // 测试用 32 字节密钥（base64），与生产密钥格式一致。
  process.env.MFA_ENCRYPTION_KEY = Buffer.from("0123456789abcdef0123456789abcdef").toString("base64");
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-043-admin-mfa-20261128.sql"), "utf8"));
});

describe("base32 与 TOTP", () => {
  it("base32 编解码往返", () => {
    const bytes = new Uint8Array([0, 1, 2, 3, 250, 255, 128, 64]);
    expect(base32Decode(base32Encode(bytes))).toEqual(bytes);
    expect(base32Decode("gezdgnbvgy3tqojq")).toEqual(new TextEncoder().encode("1234567890"));
  });

  it("RFC 6238 SHA1 测试向量（T=59s → 287082；T=1111111109s → 081804）", async () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // ASCII "12345678901234567890"
    expect(await totpCode(secret, 59_000)).toBe("287082");
    expect(await totpCode(secret, 1_111_111_109_000)).toBe("081804");
  });

  it("当前码验证通过，错误码被拒", async () => {
    const secret = generateTotpSecret();
    const code = await totpCode(secret);
    expect(await verifyTotp(secret, code)).toBe(true);
    expect(await verifyTotp(secret, "000000")).toBe(false);
    expect(await verifyTotp(secret, "12345")).toBe(false);
    expect(await verifyTotp(secret, "abcdef")).toBe(false);
  });

  it("时间窗口容差：±1 步长通过，±2 步长拒绝", async () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    const prev = await totpCode(secret, now - 30_000);
    const next = await totpCode(secret, now + 30_000);
    const far = await totpCode(secret, now + 60_000);
    expect(await verifyTotp(secret, prev, now)).toBe(true);
    expect(await verifyTotp(secret, next, now)).toBe(true);
    expect(await verifyTotp(secret, far, now)).toBe(false);
  });
});

describe("密钥加解密", () => {
  it("AES-GCM 加密往返；错密钥解密失败", async () => {
    const { key, status } = await resolveMfaKey();
    expect(status).toBe("env");
    expect(key).not.toBeNull();
    const secret = generateTotpSecret();
    const enc = await encryptTotpSecret(secret, key!);
    expect(enc.startsWith("v1.")).toBe(true);
    expect(enc).not.toContain(secret);
    expect(await decryptTotpSecret(enc, key!)).toBe(secret);
    const other = new Uint8Array(32).fill(7);
    await expect(decryptTotpSecret(enc, other)).rejects.toThrow();
  });

  it("非法密钥返回 invalid；缺失时开发环境走 dev-fallback", async () => {
    const saved = process.env.MFA_ENCRYPTION_KEY;
    process.env.MFA_ENCRYPTION_KEY = "not-base64-32-bytes";
    expect((await resolveMfaKey()).status).toBe("invalid");
    delete process.env.MFA_ENCRYPTION_KEY;
    expect((await resolveMfaKey()).status).toBe("dev-fallback");
    process.env.MFA_ENCRYPTION_KEY = saved;
  });
});

describe("恢复码", () => {
  it("10 个唯一码、哈希验证通过、一次性失效", async () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) expect(c).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    const hashes = await hashRecoveryCodes(codes);
    expect(parseRecoveryHashes(JSON.stringify(hashes))).toEqual(hashes);
    const first = await consumeRecoveryCode(codes[0], hashes);
    expect(first.matched).toBe(true);
    expect(first.remaining).toHaveLength(9);
    const second = await consumeRecoveryCode(codes[0], first.remaining);
    expect(second.matched).toBe(false);
    const wrong = await consumeRecoveryCode("AAAAA-AAAAA", hashes);
    expect(wrong.matched).toBe(false);
  });
});

describe("登录限流", () => {
  it("5 分钟内 5 次失败后锁定，4 次不锁定", async () => {
    const email = "lock-a@jb8.ai";
    for (let i = 0; i < 4; i++) await recordLoginAttempt(d1, email, "1.2.3.4", false);
    expect((await getLoginLockState(d1, email, "1.2.3.4")).locked).toBe(false);
    await recordLoginAttempt(d1, email, "1.2.3.4", false);
    const locked = await getLoginLockState(d1, email, "1.2.3.4");
    expect(locked.locked).toBe(true);
    expect(locked.retryAfterSeconds).toBeGreaterThan(0);
    expect(locked.retryAfterSeconds).toBeLessThanOrEqual(900);
    // 不同 IP / 不同邮箱不受影响。
    expect((await getLoginLockState(d1, email, "9.9.9.9")).locked).toBe(false);
    expect((await getLoginLockState(d1, "other@jb8.ai", "1.2.3.4")).locked).toBe(false);
  });

  it("超过 5 分钟的旧失败不计入锁定", async () => {
    const email = "lock-b@jb8.ai";
    const old = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    for (let i = 0; i < 5; i++) {
      await d1
        .prepare("INSERT INTO admin_login_attempts (id, email, ip, success, attempted_at) VALUES (?, ?, ?, 0, ?)")
        .bind(`old_${i}`, email, "5.6.7.8", old)
        .run();
    }
    expect((await getLoginLockState(d1, email, "5.6.7.8")).locked).toBe(false);
  });
});

describe("挑战 token", () => {
  it("单次使用：第二次消费报 MFA_TOKEN_USED", async () => {
    const uid = await createAdmin("challenge@jb8.ai");
    const token = await createMfaChallenge(d1, uid, "1.1.1.1");
    const first = await consumeMfaChallenge(d1, token);
    expect(first.ok).toBe(true);
    const second = await consumeMfaChallenge(d1, token);
    expect(second).toEqual({ ok: false, error: "MFA_TOKEN_USED" });
  });

  it("未知 token 报 MFA_TOKEN_INVALID；过期报 MFA_TOKEN_EXPIRED", async () => {
    expect(await consumeMfaChallenge(d1, "no-such-token")).toEqual({ ok: false, error: "MFA_TOKEN_INVALID" });
    const uid = await createAdmin("challenge2@jb8.ai");
    const token = await createMfaChallenge(d1, uid, "1.1.1.1");
    const { sha256Hex } = await import("@/lib/mfa");
    await d1.prepare("UPDATE admin_mfa_challenges SET expires_at = ? WHERE token_hash = ?").bind(new Date(Date.now() - 1000).toISOString(), await sha256Hex(token)).run();
    expect(await consumeMfaChallenge(d1, token)).toEqual({ ok: false, error: "MFA_TOKEN_EXPIRED" });
  });
});

describe("登录两步流程（路由实测）", () => {
  it("无 MFA 账号登录流程不变；绑定后走两步验证；恢复码可登录且一次性失效", async () => {
    const { POST: loginPost } = await import("@/app/api/admin/auth/login/route");
    const { POST: startPost } = await import("@/app/api/admin/auth/mfa/setup/start/route");
    const { POST: confirmPost } = await import("@/app/api/admin/auth/mfa/setup/confirm/route");
    const { POST: verifyPost } = await import("@/app/api/admin/auth/mfa/verify/route");

    const email = "mfa-user@jb8.ai";
    await createAdmin(email);
    cookieJar.clear();

    // 1. 未绑定：直接登录成功。
    let r = await call(loginPost(json({ email, password: "Passw0rd1" })));
    expect(r.status).toBe(200);
    expect(r.body.data?.user).toBeTruthy();
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();

    // 2. 发起绑定：返回 otpauth URL + 可扫码的二维码 + 手动密钥。
    r = await call(startPost(req("/api/admin/auth/mfa/setup/start", { method: "POST" })));
    expect(r.status).toBe(200);
    const setup = r.body.data as { otpauthUrl: string; qrDataUrl: string; secret: string };
    expect(setup.otpauthUrl).toMatch(/^otpauth:\/\/totp\/JB8\.ai:/);
    expect(setup.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(setup.secret).toMatch(/^[A-Z2-7]{32}$/);

    // 3. 错误码绑定失败；正确码绑定成功并一次返回 10 个恢复码。
    r = await call(confirmPost(json({ code: "000000" })));
    expect(r.status).toBe(401);
    expect(r.body.error?.code).toBe("MFA_CODE_INVALID");
    r = await call(confirmPost(json({ code: await totpCode(setup.secret) })));
    expect(r.status).toBe(200);
    const recoveryCodes = (r.body.data as { recoveryCodes: string[] }).recoveryCodes;
    expect(recoveryCodes).toHaveLength(10);

    // 4. 再次登录：只返回 mfaRequired + mfaToken，不发会话。
    cookieJar.clear();
    r = await call(loginPost(json({ email, password: "Passw0rd1" })));
    expect(r.status).toBe(200);
    expect(r.body.data?.mfaRequired).toBe(true);
    const mfaToken = String(r.body.data?.mfaToken ?? "");
    expect(mfaToken.length).toBeGreaterThan(20);
    expect(cookieJar.get("jb8_admin_session")).toBeUndefined();

    // 5. 错误码第二步被拒（MFA_CODE_INVALID，不是账号密码错误）。
    r = await call(verifyPost(json({ mfaToken, code: "000000" })));
    expect(r.status).toBe(401);
    expect(r.body.error?.code).toBe("MFA_CODE_INVALID");

    // 6. 正确码通过，建会话；token 已消耗，重用报 MFA_TOKEN_USED。
    r = await call(verifyPost(json({ mfaToken, code: await totpCode(setup.secret) })));
    expect(r.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
    r = await call(verifyPost(json({ mfaToken, code: await totpCode(setup.secret) })));
    expect(r.status).toBe(401);
    expect(r.body.error?.code).toBe("MFA_TOKEN_USED");

    // 7. 恢复码登录成功且一次性失效。
    cookieJar.clear();
    r = await call(loginPost(json({ email, password: "Passw0rd1" })));
    const token2 = String(r.body.data?.mfaToken ?? "");
    r = await call(verifyPost(json({ mfaToken: token2, code: recoveryCodes[0] })));
    expect(r.status).toBe(200);
    expect(r.body.data?.usedRecoveryCode).toBe(true);
    cookieJar.clear();
    r = await call(loginPost(json({ email, password: "Passw0rd1" })));
    const token3 = String(r.body.data?.mfaToken ?? "");
    r = await call(verifyPost(json({ mfaToken: token3, code: recoveryCodes[0] })));
    expect(r.status).toBe(401);
    expect(r.body.error?.code).toBe("MFA_CODE_INVALID");
  }, 60000);

  it("5 次密码错误后第 6 次返回 429 LOGIN_LOCKED", async () => {
    const { POST: loginPost } = await import("@/app/api/admin/auth/login/route");
    const email = "lock-user@jb8.ai";
    await createAdmin(email);
    for (let i = 0; i < 5; i++) {
      const r = await call(loginPost(json({ email, password: "WrongPass1" })));
      expect(r.status).toBe(401);
    }
    const r = await call(loginPost(json({ email, password: "WrongPass1" })));
    expect(r.status).toBe(429);
    expect(r.body.error?.code).toBe("LOGIN_LOCKED");
  }, 60000);

  it("super_admin 撤销 MFA 后账号恢复仅密码登录；撤销全部会话删 admin_sessions", async () => {
    const { POST: loginPost } = await import("@/app/api/admin/auth/login/route");
    const { POST: verifyPost } = await import("@/app/api/admin/auth/mfa/verify/route");
    const { POST: revokePost } = await import("@/app/api/admin/users/[id]/mfa/revoke/route");
    const { POST: revokeSessionsPost } = await import("@/app/api/admin/users/[id]/sessions/revoke/route");

    const email = "mfa-user2@jb8.ai";
    const userId = await createAdmin(email);
    const superEmail = "super@jb8.ai";
    await createAdmin(superEmail, "super_admin");
    cookieJar.clear();

    // 给 user2 直接启用 MFA（加密密钥 + 恢复码哈希写入 D1）。
    const { key } = await resolveMfaKey();
    const secret = generateTotpSecret();
    const enc = await encryptTotpSecret(secret, key!);
    const hashes = await hashRecoveryCodes(generateRecoveryCodes());
    await setMfaFields(d1, userId, { mfa_enabled: 1, mfa_secret_enc: enc, mfa_recovery_hashes: JSON.stringify(hashes), mfa_enabled_at: new Date().toISOString() });

    // user2 登录须走第二步。
    let r = await call(loginPost(json({ email, password: "Passw0rd1" })));
    expect(r.body.data?.mfaRequired).toBe(true);
    const token = String(r.body.data?.mfaToken ?? "");
    r = await call(verifyPost(json({ mfaToken: token, code: await totpCode(secret) })));
    expect(r.status).toBe(200);
    const sess = await d1.prepare("SELECT COUNT(*) AS n FROM admin_sessions WHERE user_id = ?").bind(userId).first<{ n: number }>();
    expect(sess?.n).toBeGreaterThan(0);

    // 超级管理员登录后撤销：缺 confirm 先被拒，带 confirm 成功。
    cookieJar.clear();
    r = await call(loginPost(json({ email: superEmail, password: "Passw0rd1" })));
    expect(r.status).toBe(200);
    const ctx = { params: Promise.resolve({ id: userId }) };
    r = await call(revokePost(req("", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }), ctx));
    expect(r.status).toBe(400);
    r = await call(revokePost(req("", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: true }) }), ctx));
    expect(r.status).toBe(200);
    const sess2 = await d1.prepare("SELECT COUNT(*) AS n FROM admin_sessions WHERE user_id = ?").bind(userId).first<{ n: number }>();
    expect(sess2?.n).toBe(0);

    // 撤销后 user2 恢复仅密码登录。
    cookieJar.clear();
    r = await call(loginPost(json({ email, password: "Passw0rd1" })));
    expect(r.status).toBe(200);
    expect(r.body.data?.mfaRequired).toBeUndefined();
    expect(r.body.data?.user).toBeTruthy();

    // 撤销全部会话接口：再登录一次产生会话，super 撤销后清零。
    const sess3 = await d1.prepare("SELECT COUNT(*) AS n FROM admin_sessions WHERE user_id = ?").bind(userId).first<{ n: number }>();
    expect(sess3?.n).toBeGreaterThan(0);
    cookieJar.clear();
    await call(loginPost(json({ email: superEmail, password: "Passw0rd1" })));
    r = await call(revokeSessionsPost(req("", { method: "POST" }), ctx));
    expect(r.status).toBe(200);
    const sess4 = await d1.prepare("SELECT COUNT(*) AS n FROM admin_sessions WHERE user_id = ?").bind(userId).first<{ n: number }>();
    expect(sess4?.n).toBe(0);
  }, 60000);
});

describe("MFA 强制（super_admin，2026-12-02）", () => {
  it("mfaSetupRequiredFor：仅 super_admin 未绑定时为 true；迁移未应用（null）时不锁死", () => {
    const enabled = { mfa_enabled: 1, mfa_secret_enc: "enc", mfa_recovery_hashes: "[]", mfa_enabled_at: "2026-12-02T00:00:00Z", mfa_pending_secret_enc: "", mfa_pending_expires_at: null };
    const disabled = { ...enabled, mfa_enabled: 0, mfa_secret_enc: "" };
    expect(mfaSetupRequiredFor("super_admin", enabled)).toBe(false);
    expect(mfaSetupRequiredFor("super_admin", disabled)).toBe(true);
    expect(mfaSetupRequiredFor("super_admin", null)).toBe(false);
    expect(mfaSetupRequiredFor("operator", disabled)).toBe(false);
    expect(mfaSetupRequiredFor("editor", disabled)).toBe(false);
  });

  it("super_admin 未绑定 MFA 登录返回 mfaSetupRequired；operator 不带该标记", async () => {
    const { POST: loginPost } = await import("@/app/api/admin/auth/login/route");
    await createAdmin("force-super@jb8.ai", "super_admin");
    await createAdmin("force-op@jb8.ai", "operator");
    cookieJar.clear();
    let r = await call(loginPost(json({ email: "force-super@jb8.ai", password: "Passw0rd1" })));
    expect(r.status).toBe(200);
    expect(r.body.data?.mfaSetupRequired).toBe(true);
    cookieJar.clear();
    r = await call(loginPost(json({ email: "force-op@jb8.ai", password: "Passw0rd1" })));
    expect(r.status).toBe(200);
    expect(r.body.data?.mfaSetupRequired).toBeUndefined();
  }, 60000);

  it("super_admin 本人解绑 MFA 被 403（即使验证码正确）", async () => {
    const { POST: loginPost } = await import("@/app/api/admin/auth/login/route");
    const { POST: verifyPost } = await import("@/app/api/admin/auth/mfa/verify/route");
    const { POST: disablePost } = await import("@/app/api/admin/auth/mfa/disable/route");
    const email = "force-super2@jb8.ai";
    const userId = await createAdmin(email, "super_admin");
    const { key } = await resolveMfaKey();
    const secret = generateTotpSecret();
    const enc = await encryptTotpSecret(secret, key!);
    const hashes = await hashRecoveryCodes(generateRecoveryCodes());
    await setMfaFields(d1, userId, { mfa_enabled: 1, mfa_secret_enc: enc, mfa_recovery_hashes: JSON.stringify(hashes), mfa_enabled_at: new Date().toISOString() });
    cookieJar.clear();
    let r = await call(loginPost(json({ email, password: "Passw0rd1" })));
    expect(r.body.data?.mfaRequired).toBe(true);
    const token = String(r.body.data?.mfaToken ?? "");
    r = await call(verifyPost(json({ mfaToken: token, code: await totpCode(secret) })));
    expect(r.status).toBe(200);
    r = await call(disablePost(json({ code: await totpCode(secret) })));
    expect(r.status).toBe(403);
    expect(r.body.error?.code).toBe("MFA_REQUIRED_FOR_SUPER_ADMIN");
  }, 60000);

  it("重置密码后目标账号全部会话被吊销，操作者会话不受影响", async () => {
    const { POST: loginPost } = await import("@/app/api/admin/auth/login/route");
    const { PATCH: patchUser } = await import("@/app/api/admin/users/[id]/route");
    const targetId = await createAdmin("reset-target@jb8.ai", "operator");
    await createAdmin("reset-super@jb8.ai", "super_admin");
    // 目标先登录一次，产生会话。
    cookieJar.clear();
    let r = await call(loginPost(json({ email: "reset-target@jb8.ai", password: "Passw0rd1" })));
    expect(r.status).toBe(200);
    const before = await d1.prepare("SELECT COUNT(*) AS n FROM admin_sessions WHERE user_id = ?").bind(targetId).first<{ n: number }>();
    expect(before?.n).toBeGreaterThan(0);
    // 超级管理员登录后重置目标密码。
    cookieJar.clear();
    r = await call(loginPost(json({ email: "reset-super@jb8.ai", password: "Passw0rd1" })));
    expect(r.status).toBe(200);
    const ctx = { params: Promise.resolve({ id: targetId }) };
    r = await call(patchUser(json({ password: "NewPassw0rd9" }, "PATCH"), ctx));
    expect(r.status).toBe(200);
    const afterTarget = await d1.prepare("SELECT COUNT(*) AS n FROM admin_sessions WHERE user_id = ?").bind(targetId).first<{ n: number }>();
    expect(afterTarget?.n).toBe(0);
    // 目标用新密码仍可登录，旧密码不行。
    cookieJar.clear();
    r = await call(loginPost(json({ email: "reset-target@jb8.ai", password: "NewPassw0rd9" })));
    expect(r.status).toBe(200);
    cookieJar.clear();
    r = await call(loginPost(json({ email: "reset-target@jb8.ai", password: "Passw0rd1" })));
    expect(r.status).toBe(401);
  }, 60000);

  it("超级管理员撤销另一名超级管理员的 MFA 返回 403，目标 MFA 与会话不受影响，审计有记录", async () => {
    const { POST: loginPost } = await import("@/app/api/admin/auth/login/route");
    const { POST: verifyPost } = await import("@/app/api/admin/auth/mfa/verify/route");
    const { POST: revokePost } = await import("@/app/api/admin/users/[id]/mfa/revoke/route");
    const targetEmail = "revoke-target-super@jb8.ai";
    const targetId = await createAdmin(targetEmail, "super_admin");
    const actorEmail = "revoke-actor-super@jb8.ai";
    await createAdmin(actorEmail, "super_admin");
    const { key } = await resolveMfaKey();
    const secret = generateTotpSecret();
    const enc = await encryptTotpSecret(secret, key!);
    const hashes = await hashRecoveryCodes(generateRecoveryCodes());
    await setMfaFields(d1, targetId, { mfa_enabled: 1, mfa_secret_enc: enc, mfa_recovery_hashes: JSON.stringify(hashes), mfa_enabled_at: new Date().toISOString() });
    // 目标先登录一次，产生会话。
    cookieJar.clear();
    let r = await call(loginPost(json({ email: targetEmail, password: "Passw0rd1" })));
    expect(r.body.data?.mfaRequired).toBe(true);
    const token = String(r.body.data?.mfaToken ?? "");
    r = await call(verifyPost(json({ mfaToken: token, code: await totpCode(secret) })));
    expect(r.status).toBe(200);
    const sessBefore = await d1.prepare("SELECT COUNT(*) AS n FROM admin_sessions WHERE user_id = ?").bind(targetId).first<{ n: number }>();
    expect(sessBefore?.n).toBeGreaterThan(0);
    // 另一名超级管理员登录后越权撤销：403，目标不受影响。
    cookieJar.clear();
    r = await call(loginPost(json({ email: actorEmail, password: "Passw0rd1" })));
    expect(r.status).toBe(200);
    const ctx = { params: Promise.resolve({ id: targetId }) };
    const deniedBefore = await d1.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'admin.mfa.revoke.denied' AND entity_id = ?").bind(targetId).first<{ n: number }>();
    r = await call(revokePost(json({ confirm: true }), ctx));
    expect(r.status).toBe(403);
    expect(r.body.error?.code).toBe("FORBIDDEN");
    const mfa = await d1.prepare("SELECT mfa_enabled FROM admin_users WHERE id = ?").bind(targetId).first<{ mfa_enabled: number }>();
    expect(mfa?.mfa_enabled).toBe(1);
    const sessAfter = await d1.prepare("SELECT COUNT(*) AS n FROM admin_sessions WHERE user_id = ?").bind(targetId).first<{ n: number }>();
    expect(sessAfter?.n).toBe(sessBefore?.n);
    const deniedAfter = await d1.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'admin.mfa.revoke.denied' AND entity_id = ?").bind(targetId).first<{ n: number }>();
    expect((deniedAfter?.n ?? 0) - (deniedBefore?.n ?? 0)).toBe(1);
  }, 60000);

  it("超级管理员撤销自己的 MFA 走正常流程（200，MFA 清除）", async () => {
    const { POST: loginPost } = await import("@/app/api/admin/auth/login/route");
    const { POST: verifyPost } = await import("@/app/api/admin/auth/mfa/verify/route");
    const { POST: revokePost } = await import("@/app/api/admin/users/[id]/mfa/revoke/route");
    const email = "revoke-self-super@jb8.ai";
    const userId = await createAdmin(email, "super_admin");
    const { key } = await resolveMfaKey();
    const secret = generateTotpSecret();
    const enc = await encryptTotpSecret(secret, key!);
    const hashes = await hashRecoveryCodes(generateRecoveryCodes());
    await setMfaFields(d1, userId, { mfa_enabled: 1, mfa_secret_enc: enc, mfa_recovery_hashes: JSON.stringify(hashes), mfa_enabled_at: new Date().toISOString() });
    cookieJar.clear();
    let r = await call(loginPost(json({ email, password: "Passw0rd1" })));
    expect(r.body.data?.mfaRequired).toBe(true);
    const token = String(r.body.data?.mfaToken ?? "");
    r = await call(verifyPost(json({ mfaToken: token, code: await totpCode(secret) })));
    expect(r.status).toBe(200);
    const ctx = { params: Promise.resolve({ id: userId }) };
    r = await call(revokePost(json({ confirm: true }), ctx));
    expect(r.status).toBe(200);
    const mfa = await d1.prepare("SELECT mfa_enabled FROM admin_users WHERE id = ?").bind(userId).first<{ mfa_enabled: number }>();
    expect(mfa?.mfa_enabled).toBe(0);
    // 撤销后恢复仅密码登录。
    cookieJar.clear();
    r = await call(loginPost(json({ email, password: "Passw0rd1" })));
    expect(r.status).toBe(200);
    expect(r.body.data?.mfaRequired).toBeUndefined();
  }, 60000);
});
