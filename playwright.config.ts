import { defineConfig, devices } from "playwright/test";

/**
 * JB8.ai E2E（B 轮 2026-11-28）。
 *
 * 本地运行，目标为 `npm run cf:preview`（OpenNext + wrangler dev，本地 D1
 * 绑定，端口 8787）。不用 `next start`：它没有 D1 绑定，getDb() 为 null，
 * 全部后台 API 会返回 503，管理员登录/CRUD 无法跑。
 *
 * 前置：e2e/global.setup.ts 用 `wrangler d1 execute --local` 往本地 D1
 * 插两名测试管理员（e2e-admin@test.local / e2e-analyst@test.local，密码
 * E2eTest123，见 e2e/test-admins.ts）；e2e/global.teardown.ts 在跑完后
 * 清理测试账号与测试数据。只碰本地库，绝不碰线上 D1。
 *
 * 已知环境限制（沙箱）：workerd 出站 fetch 走不到本沙箱的认证 MITM
 * 代理直连外网，全部上游查询（BTC/行情）在本地预览里会 502/空值；
 * 线上 Workers 直连外网不受影响。BTC 用例因此在上游不可达时 skip，
 * 并用直连上游（Node fetch）另行核实余额，见 e2e/explorer.spec.ts。
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global.setup.ts",
  globalTeardown: "./e2e/global.teardown.ts",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e/report" }]],
  use: {
    baseURL: "http://127.0.0.1:8787",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: "npm run cf:preview",
    url: "http://127.0.0.1:8787/api/health",
    reuseExistingServer: true,
    timeout: 600_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
