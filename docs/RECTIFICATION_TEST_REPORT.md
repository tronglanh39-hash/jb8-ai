# JB8.ai 整改测试报告（2026-11-25，线上真实验证）

- 线上地址：https://jb8-ai.tronglanh39.workers.dev
- 部署版本：见 wrangler 输出（整改后最新一次部署；git 提交 0b56caf）
- 测试账号：临时测试管理员 `test-admin@jb8.local`（验证后已删除，生产库无残留测试账号；审计日志保留测试操作记录）
- 自动化：`npx tsc --noEmit` 0 错误；ESLint（app/lib/components/tests 分批）0 错误；Vitest 39/39 通过（`tests/jb8.test.ts` 28 + `tests/admin-api.test.ts` 11）

## 1. 部署与基础

| 检查 | 方法 | 结果 |
|---|---|---|
| /api/health | curl | 200 `{"ok":true,"chains":5,"platforms":31,"locales":9}` |
| 首页 /zh-CN | curl | 200，含趣站区（Etherscan），无“精选平台” |
| /vi | curl | 307 → /zh-CN |
| /ar | curl | 200，HTML 含 `dir="rtl"` |
| /zh-CN/platform/aster | curl | 200 |
| /admin、/admin/login、/admin/setup | curl | 200 |
| /api/content?type=platforms | curl | `ok:true, source:"d1"`，31 家 |
| /api/content?type=fun_sites | curl | `source:"d1"`，9 条 |
| /api/content?type=communities | curl | `source:"d1"`，8 条 |

## 2. 阻塞性 Bug 修复（本次整改中发现并修复）

### 2.1 OpenNext 中间件 Cookie 崩溃（P0，已修复）

- 现象：线上任意带 `Cookie` 请求头的请求均 500（error 1101），`/api/health` 与首页均然。
- 根因：OpenNext 1.20.18 的中间件转换层 `convertFrom` 在有 Cookie 时调用 `cookie.default.parse`，而 `default` 未定义；且 Worker 入口对所有请求都先过中间件（matcher 排除无效）。
- 修复：删除根目录 `proxy.ts`（不再使用 Next 中间件）；语言校验与非法语言重定向改由 `app/[locale]/layout.tsx` 承担（非法语言 → `redirect("/zh-CN")`）；根路径重定向由 `app/page.tsx` 承担。
- 验证：`curl -H "Cookie: foo=bar" /api/health` 由 500 变为 200；带 Cookie 的首页 200。

### 2.2 PBKDF2 迭代次数超限（P0，已修复）

- 现象：`POST /api/admin/auth/login` 恒 500（错密码也 500）。
- 根因：Cloudflare Workers WebCrypto PBKDF2 上限为 100000 次迭代，`lib/auth.ts` 原写 210000 次，抛 `NotSupportedError: Pbkdf2 failed: iteration counts above 100000 are not supported`（临时诊断路由复现并定位，已删除）。
- 修复：迭代次数改为 100000（Workers 上限，仍属强哈希）。
- 验证：错密码 401；正确密码 200，`GET /api/admin/auth/me` 200，`last_login_at` 已更新。

### 2.3 报表日期过滤失效（P1，已修复）

- 现象：广告/Affiliate 报表在已有事件时仍返回 0 行。
- 根因：D1 `datetime('now')` 存为 `"YYYY-MM-DD HH:MM:SS"`（空格分隔），报表用 ISO `"T00:00:00.000Z"` 做字符串比较，空格 < `T`，当天事件全被滤掉。
- 修复：`lib/ads.ts` `getAdReport` 与 `lib/affiliate.ts` `getAffiliateReport` 改用 `"YYYY-MM-DD 00:00:00"` 边界。
- 验证：广告报表 rows 1（曝光 1、独立用户 1、CTR 0）；Affiliate 报表 rows 1（点击 3、注册 1）。

### 2.4 趣站投稿未写库（P0，已修复）

- 现象：`POST /api/sites/submit` 返回成功但待审列表为空，文案写“接 Supabase 后写入”。
- 修复：投稿写入 D1 `fun_sites`（status=pending，source=submission），无 D1 时返回 503 而不是假装成功。
- 验证：投稿后待审列表出现该条；审核通过后公开内容变为 10 条且前台可见。

## 3. 端到端验证（线上，真实 D1）

| 流程 | 结果 |
|---|---|
| 首次建号检查 `GET /api/admin/setup` | `setupNeeded:true`（清理后恢复） |
| 登录（错/对密码） | 401 / 200，HttpOnly 会话 Cookie 生效 |
| 未登录访问 `GET /api/admin/auth/me` | 401；伪造 Cookie 401 |
| 总览 `GET /api/admin/dashboard` | 真实 D1 计数：平台 31/31、待审趣站、今日广告曝光/点击、Affiliate 点击、近 7 天链查询、审计最新 10 条；无数据即 0 |
| 平台新增 TestVerify | 201；公开内容变为 32 条；分类页出现该平台 |
| 平台编辑改名 + 下线 | 200；公开内容回落 31 条，该平台消失 |
| 平台软删除 / 恢复 | 200 / 200（恢复后排序 99 保留） |
| 审计日志 | create/update/delete/restore/login 均有记录，含操作者与前后值 |
| 趣站投稿 → 待审 → 审核通过 | 投稿 200 入库 pending；审核 200 approved；公开内容 9→10 |
| 广告曝光/点击 | 曝光 `counted:true, recorded:"d1"`；报表 + CSV 均有真实行与 TOTAL 行 |
| Affiliate 点击 | 307 跳转，`click_id=jb8_…`，响应头 `x-jb8-affiliate-recorded: d1` |
| Affiliate 回传 register | 200，`signature_verified:false`，明确标注“未校验签名，待配置密钥”；报表注册数 1，点击不被当作注册 |

## 4. 五链真实查询（线上）

| 链 | 查询 | 结果 |
|---|---|---|
| BTC | 创世地址 | 57.72015277 BTC，tx 67595 |
| TRON | T9yD… | 773916.102788 TRX（余额随链上变化） |
| ETH | 零地址 | 14156.95 ETH（余额，不含交易列表，无 Etherscan Key） |
| BSC | 零地址 | 99247.06 BNB（同上，无 BscScan Key） |
| Solana | 4uQe… | **0.00236821 SOL——已修复**，备用 RPC publicnode 首选生效；此前 mainnet-beta 从 Workers 返回 403 |

## 5. 语言与 H5（子代理 B 实测）

- 新 9 语言切换正常；`/ar`、`/ar/category/dex`、`/ar/platform/aster` 均 200，`document.documentElement.dir === "rtl"`。
- Playwright iPhone 390×844 触屏拖拽 14/14 通过：导航 `touch-action: pan-x`、滑动 scrollLeft 0→125、当前栏目高亮、趣站两列、社区栏可滑、全站无横向溢出。
- sitemap：4374 条 `xhtml:link`、486 条 `hreflang="ar"`、0 条 `/vi/`。
- 星轨 Logo 已重做（SVG 深浅版 + favicon.ico 16/32/48）。

## 6. 翻译（诚实记录）

- MyMemory 免费接口在测试时返回 HTTP 403/429（当日匿名额度已用完，出口 IP 共享额度），翻译任务正确记为 `failed` 并返回 502 + 重试地址，未把警告文本当译文入库。
- **成功翻译路径尚未实测**（额度约 2 小时后恢复，需重测）。见 `docs/RECTIFICATION_UNFINISHED.md`。

## 7. 测试数据清理

- 已删除：测试平台、测试趣站、测试管理员及会话、测试广告/Affiliate 事件、失败的翻译任务、链查询日志。
- 保留：审计日志中的测试操作记录（审计证据）；生产库现为平台 31、趣站 9、`setupNeeded:true`。
