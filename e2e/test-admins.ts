/**
 * E2E 测试管理员（仅本地 D1 种子，B 轮 2026-11-28）。
 *
 * 密码 E2eTest123 的 PBKDF2-SHA256（100000 次迭代、16 字节盐）哈希，
 * 与 lib/auth.ts hashPassword 完全一致的算法离线算出；
 * global.setup.ts 用 wrangler d1 execute --local INSERT OR IGNORE，
 * global.teardown.ts 跑完即删。线上库没有任何此类账号。
 */
export const E2E_ADMIN = {
  id: "e2e_admin",
  email: "e2e-admin@test.local",
  password: "E2eTest123",
  hash: "qLZVz26Dz5Z8sPqHSa/0F2ze47dnJwEP5TvKGGiRhjg=",
  salt: "8bA3ItOHFeg8Lbg8hiJx/Q==",
  role: "super_admin",
};

export const E2E_ANALYST = {
  id: "e2e_analyst",
  email: "e2e-analyst@test.local",
  password: "E2eTest123",
  hash: "qLZVz26Dz5Z8sPqHSa/0F2ze47dnJwEP5TvKGGiRhjg=",
  salt: "8bA3ItOHFeg8Lbg8hiJx/Q==",
  role: "analyst",
};
