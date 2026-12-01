import { execSync } from "node:child_process";
import { E2E_ADMIN, E2E_ANALYST } from "./test-admins";

/**
 * 全局前置：保证本地 D1 里有两名 E2E 测试管理员（INSERT OR IGNORE，幂等）。
 * 只用 `wrangler d1 execute --local`，绝不碰线上库。
 *
 * 先走 HTTP 登录探活：账号已存在则跳过 wrangler 调用（wrangler 启动在
 * 本机并行构建抢 CPU 时可达数十秒，曾 120s 超时拖垮整轮 E2E）。
 */
const BASE = process.env.E2E_BASE_URL ?? "http://127.0.0.1:8787";
const WRANGLER = "node_modules/.bin/wrangler";

function seedViaWrangler(): void {
  const sql = [E2E_ADMIN, E2E_ANALYST]
    .map(
      (a) =>
        `INSERT OR IGNORE INTO admin_users (id, email, display_name, password_hash, password_salt, role, status) ` +
        `VALUES ('${a.id}', '${a.email}', 'E2E Test ${a.role}', '${a.hash}', '${a.salt}', '${a.role}', 'active');`,
    )
    .join(" ");
  const cmd = `${WRANGLER} d1 execute jb8-ai --local --command "${sql.replace(/"/g, '\\"')}"`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      execSync(cmd, { cwd: process.cwd(), stdio: "pipe", timeout: 240_000 });
      return;
    } catch (e) {
      if (attempt === 2) throw e;
      console.warn(`[e2e setup] wrangler 种子第 ${attempt} 次失败，重试一次…`);
    }
  }
}

export default async function globalSetup() {
  for (const a of [E2E_ADMIN, E2E_ANALYST]) {
    try {
      const res = await fetch(`${BASE}/api/admin/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: a.email, password: a.password }),
        signal: AbortSignal.timeout(60_000),
      });
      if (res.status === 200) continue; // 该账号已在库
    } catch {
      // 服务未起或探活失败：走 wrangler 种子。
    }
    seedViaWrangler();
    return;
  }
}
