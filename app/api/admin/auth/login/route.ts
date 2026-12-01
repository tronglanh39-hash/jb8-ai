import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/lib/d1";
import { loginAdmin, verifyAdminPassword, SESSION_COOKIE, SESSION_TTL_MS } from "@/lib/auth";
import {
  getMfaRow,
  createMfaChallenge,
  recordLoginAttempt,
  getLoginLockState,
  MFA_CHALLENGE_TTL_MS,
} from "@/lib/mfa";
import { writeAudit } from "@/lib/audit";
import { fail, parseBody, asStr, clientIp } from '../../_lib';

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/auth/login — 管理员登录，成功写 HttpOnly 会话 Cookie。
 *
 * MFA 过渡（B 轮 2026-11-28）：未绑定 MFA 的账号流程与以前完全一致；
 * 已绑定 MFA 的账号密码正确后不直接发会话，返回 { mfaRequired: true, mfaToken }
 *（挑战 token 15 分钟过期、单次使用），前端凭它调 /api/admin/auth/mfa/verify
 * 完成第二步。限流：同一邮箱 + 同一 IP 5 分钟内 5 次失败后锁定 15 分钟（429）。
 */
export async function POST(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const email = asStr(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return fail("VALIDATION", "邮箱与密码均为必填", 400);
  const ip = clientIp(req) || "";
  const ua = req.headers.get("user-agent");

  const lock = await getLoginLockState(db, email, ip);
  if (lock.locked) {
    return NextResponse.json(
      { ok: false, error: { code: "LOGIN_LOCKED", message: `登录失败次数过多，已暂时锁定，请 ${Math.ceil(lock.retryAfterSeconds / 60)} 分钟后再试`, retryAfterSeconds: lock.retryAfterSeconds } },
      { status: 429 },
    );
  }

  const v = await verifyAdminPassword(db, email, password);
  if ("error" in v) {
    await recordLoginAttempt(db, email, ip, false);
    return fail("INVALID_CREDENTIALS", v.error, 401);
  }

  // 已启用 MFA：只发挑战 token，不建会话、不写 Cookie。
  const mfa = await getMfaRow(db, v.user.id);
  if (mfa && mfa.mfa_enabled === 1 && mfa.mfa_secret_enc) {
    let mfaToken: string;
    try {
      mfaToken = await createMfaChallenge(db, v.user.id, ip || null);
    } catch {
      return fail("MFA_CONFIG_MISSING", "MFA 挑战创建失败：请先应用 migration-043", 503);
    }
    await writeAudit(db, { id: v.user.id, email: v.user.email }, "admin.mfa.challenge", "admin_users", v.user.id, null, { email: v.user.email }, ip);
    return NextResponse.json({
      ok: true,
      data: { mfaRequired: true, mfaToken, expiresInSeconds: Math.floor(MFA_CHALLENGE_TTL_MS / 1000) },
    });
  }

  // 未绑定 MFA：原流程不变。
  const r = await loginAdmin(db, email, password, ip || null, ua);
  if ("error" in r) {
    await recordLoginAttempt(db, email, ip, false);
    return fail("INVALID_CREDENTIALS", r.error, 401);
  }
  await recordLoginAttempt(db, email, ip, true);
  await writeAudit(db, { id: r.user.id, email: r.user.email }, "admin.login", "admin_users", r.user.id, null, { email: r.user.email }, ip);
  const res = NextResponse.json({ ok: true, data: { user: r.user } });
  const store = await cookies();
  store.set(SESSION_COOKIE, r.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
  return res;
}
