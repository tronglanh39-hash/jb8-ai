import { execSync } from "node:child_process";
import { E2E_ADMIN, E2E_ANALYST } from "./test-admins";

/**
 * 全局后置：清掉本轮 E2E 在本地 D1 留下的测试数据（只删 e2e 前缀/账号，
 * 不动既有业务数据）。只用 `wrangler d1 execute --local`。
 * 清理失败不抛错（不掩盖测试结果）；残留行均带 e2e 前缀，可人工复查。
 */
const WRANGLER = "node_modules/.bin/wrangler";

export default function globalTeardown() {
  const sql = [
    `DELETE FROM admin_sessions WHERE user_id IN ('${E2E_ADMIN.id}', '${E2E_ANALYST.id}');`,
    `DELETE FROM admin_users WHERE id IN ('${E2E_ADMIN.id}', '${E2E_ANALYST.id}');`,
    `DELETE FROM community_posts WHERE title LIKE 'E2E %';`,
    `DELETE FROM user_sessions WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'e2e-user-%@test.local');`,
    `DELETE FROM users WHERE email LIKE 'e2e-user-%@test.local';`,
    `DELETE FROM platforms WHERE slug LIKE 'e2e-smoke-%';`,
  ].join(" ");
  const cmd = `${WRANGLER} d1 execute jb8-ai --local --command "${sql.replace(/"/g, '\\"')}"`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      execSync(cmd, { cwd: process.cwd(), stdio: "pipe", timeout: 240_000 });
      return;
    } catch {
      if (attempt === 2) {
        console.warn("[e2e teardown] 本地 D1 测试数据清理失败，残留行带 e2e 前缀，请人工检查");
      }
    }
  }
}
