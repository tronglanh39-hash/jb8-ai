# JB8.ai — 测试报告（TEST_REPORT）

生成时间：2026-11-25（UTC+7 上午，链验证以 `docs/CHAIN_VERIFY.json` 的 `generatedAt` 为准）。
环境：Node.js v24.22.1、npm 10.9.4、Next.js 16.4.6、React 19、TypeScript strict、Tailwind CSS 4。
命令均在 `~/workspace/jb8-ai` 下真实执行，非文档声称。

## 1. 依赖安装

| 命令 | 结果 |
| --- | --- |
| `npx create-next-app`（初始脚手架） | 通过，361 个包 |
| `npm install -D vitest@3.2.4` | 通过，49 个包。注：vitest@5 与项目 `@types/node@20` 存在 peer 冲突（要求 `@types/node@^22/\^24`），改用 vitest@3.2.4 解决，见下文“已知问题” |
| `npm i -D playwright` + `npx playwright install chromium` | 通过（完整 Chromium `chromium-1255` 已下载；headless shell 下载曾两次失败，已改用完整 Chromium 可执行文件截图，见 `scripts/screenshot.mjs`） |

## 2. TypeScript / ESLint / 生产构建

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 类型检查 | `npm run typecheck`（`tsc --noEmit`） | ✅ 通过，0 错误 |
| Lint | `npm run lint`（`eslint`） | ✅ 通过，0 错误 0 警告（曾有 13 个错误：登录页 `<a>` 跳 API 路由、`lib/i18n.ts` 变量名 `module`、未使用导入等，已全部修复） |
| 生产构建 | `npm run build` | ✅ 通过，`Compiled successfully`，生成 **532 个静态页**（9 语言 × 各路由；含品牌总览页 `/{locale}/brand`） |

构建中修复过的真实问题：
- `next.config.ts` 的 `cacheComponents` 与 API 路由 `force-dynamic` 冲突导致构建失败，
  已移除 `cacheComponents` / `partialPrefetching`（API 路由需动态渲染）。
- `proxy.ts` 语言清单漏写 `vi` 且未放行带扩展名的静态资源，导致 `/vi` 与
  `/platforms/*.svg` 被 307 重定向到 `/zh-CN/...`；已修复并加回归测试。

## 3. 自动化测试

| 命令 | 结果 |
| --- | --- |
| `npm test`（Vitest，`tests/jb8.test.ts` + `vitest.config.ts`） | ✅ **28/28 通过** |

覆盖项：平台总数 31（CEX 10 / DEX 10 / Casino 11，Aster 为已确认的 DEX 第 10 家）、
社区 8 个（未配置链接不显示为已开通）、语言 9 种（字典 9 个 section、29 个 key 集合一致）、
链 5 条与 `detectQuery`、广告位 A–E 与 Sponsored 标记、Affiliate UTM + click_id、
数据库 24 张表 + RLS 策略、seed 含 31 家平台与 Aster、31 个平台 SVG 齐全（含平台名与品牌主色）、
JB8.ai 品牌资产 5 个、轨道/分类/详情页引用品牌牌 SVG、proxy 回归（vi 与静态资源放行）、
健康检查由真实数据源计数、无钱包监控/Webhook 实现。

## 4. 五链真实验证

| 命令 | 结果 |
| --- | --- |
| `node scripts/verify-chains.mjs` | ✅ **5/5 通过**，报告见 `docs/CHAIN_VERIFY.json`（`generatedAt: 2026-11-25T04:07:19.113Z`） |

| 链 | 检查 | 结果 |
| --- | --- | --- |
| BTC | Blockstream 创世地址 `1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa` | HTTP 200，余额 57.72015277 BTC，tx_count 67595 |
| TRON | TronGrid 账户 `T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb` | HTTP 200，余额 773804.102788 TRX |
| Solana | RPC `getBalance 4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM` | HTTP 200，余额 0.00236821 SOL |
| ETH | 公开 RPC `eth_blockNumber` + 零地址余额 | HTTP 200，区块 0x1943364，零地址余额 14156.95 ETH |
| BSC | 公开 RPC `eth_blockNumber` + 零地址余额 | HTTP 200，区块 0x814e8d9，零地址余额 99247.06 BNB |

已知限制（代码中如实标注，不伪造）：
- EVM 公开 RPC 不支持地址交易列表，无 Etherscan/BscScan key 时返回 `txs: []` +
  `notSupported: ['tx-list']`；`txCount` 为 null（`eth_getTransactionCount` 只是 nonce）。
- TRON 交易总数、Solana 交易总数、Token 持有人数在公开数据源不提供时为 null。
- Solana Token 元数据（name/symbol/decimals）公开 RPC 不直接提供，`getToken` 明确抛 `NOT_SUPPORTED`。

## 5. 生产服务与截图

生产构建启动：`PORT=3100 npm run start`，检查：

| 检查 | 结果 |
| --- | --- |
| `GET /zh-CN` | 200 |
| `GET /vi` | 200（曾 307，已修复） |
| `GET /zh-CN/brand` | 200 |
| `GET /zh-CN/platform/aster` | 200 |
| `GET /platforms/aster.svg` | 200（曾 307，已修复） |
| `GET /api/health` | 200，`{"ok":true,"chains":5,"platforms":31,"locales":9}`（曾硬编码 `locales: 8`，已改为真实数据源计数） |
| `GET /zh-CN/explorer/result?q=1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa` | 200，真实 BTC 数据 + 右侧广告位 A（截图已验证） |

截图：`node scripts/screenshot.mjs`（Playwright + 完整 Chromium），8 张全部 HTTP 200、无横向溢出：

| 文件 | 尺寸 | 说明 |
| --- | --- | --- |
| `docs/screenshots/home-desktop.png` | 1440×900 全页 | 首页：品牌主视觉、三条轨道（SVG 品牌牌）、精选平台、广告 B、社区 |
| `docs/screenshots/home-mobile.png` | 390×844 全页 | 移动端首页，无横向溢出 |
| `docs/screenshots/explorer-desktop.png` | 1440×900 | 浏览器首页 |
| `docs/screenshots/explorer-result-desktop.png` | 1440×900 | 真实 BTC 地址详情 + 右侧广告位 A（Sponsored，不遮挡数据） |
| `docs/screenshots/explorer-mobile.png` | 390×844 | 移动端浏览器，无横向溢出 |
| `docs/screenshots/admin-desktop.png` | 1440×900 | 后台总览 |
| `docs/screenshots/brand-desktop.png` | 1440×900 全页 | 品牌总览：JB8.ai 品牌 + 31 张平台品牌牌 |
| `docs/screenshots/platform-aster-desktop.png` | 1440×900 | Aster 详情页（含品牌牌与商标归属标注） |

截图均已人工目视检查：首页轨道品牌牌正常渲染；浏览器结果页为真实链上数据
（57.72015277 BTC、67595 笔交易、最近交易列表）且广告位 A 不遮挡数据；
品牌总览页 31 张卡片全部显示（含 Dexsport、Roobet）。
修复记录：品牌页初期因 `loading="lazy"` 导致全页截图时末两行卡片未加载，
已改为 eager 加载后重新截图验证通过；页脚描述文案曾误用 `footer.about` 短标签，
已改为完整介绍句。

## 6. 已知问题与未完成项（需用户提供，非代码缺失）

- **vitest@5  peer 冲突**：与 `@types/node@20` 冲突，项目改用 vitest@3.2.4；如升级
  `@types/node` 到 22/24 可再升 vitest@5。
- **Playwright headless shell 下载失败**（两次）：`chromium-headless-shell` 下载报错，
  已改用已下载的完整 Chromium（`chromium-1255/chrome-linux64/chrome`）截图；
  如需 headless shell 可在网络正常时重试 `npx playwright install chromium-headless-shell`。
- **真实密钥与合作方数据**：Google/TG OAuth 密钥、Etherscan/BscScan/TronGrid Key、
  真实 Affiliate 推广链接、官方社区链接、Supabase 项目与管理员密码（见
  `docs/ACCEPTANCE.md`“未完成项”表）；未提供前相关入口诚实返回 400/提示，不伪造。
- **广告/统计入库**：`ad_impressions` / `ad_clicks` / `click_events` 等当前为服务端内存占位，
  接通 Supabase 后改为真实写入（替换点已在代码与文档中标注）。
- **品牌主色**：部分平台（Hyperliquid、GMGN、BC.GAME、Shuffle、Thrill、BK8、BetFury、
  Betpanda、Rainbet、Cloudbet、Dexsport、Roobet 等）展示色为按公开视觉资料选取的近似色，
  已在 `docs/TRADEMARK.md` 标注“待官方品牌指南最终确认”。
- **官方 Logo（可选，非必需）**：31 家品牌牌已直接二次设计交付，可直接上线；
  后台 `/admin/platforms` 保留 Logo 上传字段（可选替换）。
