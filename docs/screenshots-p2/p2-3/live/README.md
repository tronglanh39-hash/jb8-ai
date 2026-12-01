# 线上 Workers 实测：未完成（沙箱网络限制）

2026-11-30 07:38（UTC+8）尝试用同一脚本测线上 P1 版本
`https://jb8-ai.tronglanh39.workers.dev`：

- `curl` 可达：`GET /zh-CN` 200，2.67s（经沙箱代理，不代表真实 TTFB）。
- 沙箱内 Chrome（Lighthouse 与 Playwright 均用同一 Chromium）打不开该域名：
  Lighthouse 报 `CHROME_INTERSTITIAL_ERROR`（被重定向到
  `chrome-error://chromewebdata/`），Playwright 报
  `net::ERR_TUNNEL_CONNECTION_FAILED`。
- 结论：线上分数**未测到**，不是线上站挂了（curl 200），是本 VM 的沙箱
  浏览器出不去。需在能正常访问公网的浏览器/CI Runner 上重跑
  `JB8_BASE_URL=https://jb8-ai.tronglanh39.workers.dev npm run lh`
  （注意：线上目前仍是 P1 版本 44d004dd，本轮 P2-3 修复尚未部署，
  线上分数反映的是 P1 代码）。

本目录原先生成的 12 个 lh-*.html/json 均为上述错误的空报告，已删除，
避免误读。
