# JB8.ai B 轮测试报告（E2E + 负载 + 渗透自查）

- 时间：2026-11-28 07:23–01:00（CST）
- 执行人：B 轮测试实施员（子代理）
- 范围：只做本地工作。未部署、未写线上 D1、未 commit/stash/reset、未改 HEAD（HEAD e0f951d）。
- 服务：本地预览 `npm run cf:preview` / `npx wrangler dev --port 8787`（OpenNext + wrangler dev，本地 D1 绑定）。不用 `next start`——它没有 D1 绑定，`getDb()` 为 null，全部后台 API 会返回 503，管理员登录/CRUD 无法跑。
- 并行说明：同一代码树上 A 轮（R2 直传）与 MFA/TTFB 代理同时工作。本轮未碰任何含 upload/r2 的文件、未碰发帖图片组件、未碰 wrangler.toml 的 R2 绑定；`next.config.ts` 只做了最小安全头追加（见 §3.7）。

## 改动文件清单

| 文件 | 改动 |
|---|---|
| `playwright.config.ts`（新建） | E2E 配置：baseURL `http://127.0.0.1:8787`，webServer `npm run cf:preview`（`reuseExistingServer: true`，超时 600s），workers=1，chromium |
| `e2e/test-admins.ts`（新建） | 两名测试管理员定义（见下） |
| `e2e/global.setup.ts`（新建） | 前置：先 HTTP 登录探活，账号缺失时才用 `wrangler d1 execute --local` 插测试管理员 |
| `e2e/global.teardown.ts`（新建） | 后置：删测试账号/测试帖/测试平台（只删 e2e 前缀） |
| `e2e/home.spec.ts`（新建） | 首页 200/关键区块/PC+H5 无横向溢出、`/api/health` |
| `e2e/admin-login.spec.ts`（新建） | 登录页渲染、错密被拒、正确登录进后台 |
| `e2e/community.spec.ts`（新建） | 未登录发帖拦截、登录后发 XSS 载荷并验详情页转义 |
| `e2e/explorer.spec.ts`（新建） | BTC 创世地址余额、结果页不崩 |
| `e2e/admin-crud.spec.ts`（新建） | 登录后开 /admin 与平台列表、平台建/查/改/删、analyst 403 |
| `tests/b-round-pentest.test.ts`（新建） | 渗透自查 Vitest：未授权/越权/注入/XSS/泄漏/MFA 入口，6/6 通过 |
| `scripts/load-test.mjs`（新建） | 轻量负载脚本（原生 fetch + 并发池，无新依赖，不装 k6） |
| `docs/LOAD_TEST_B_ROUND.json`（新建） | 负载实测原始数据 |
| `next.config.ts`（修改） | 只追加：`poweredByHeader: false` + 安全响应头（见 §3.7） |
| `eslint.config.mjs`（修改） | 只追加忽略项：`.open-next/**`、`.wrangler/**`、`test-results/**`——全量 lint 原先把 2731 个生成文件（48MB）也 lint 进去导致 OOM（见 §5） |
| `docs/TEST_REPORT_B_ROUND.md`（本文件） | 测试报告 |

未改 `package.json`（Playwright 已装，E2E 用 `playwright/test` 导入——`playwright` 包自带该导出，已实测可用，无需加 `@playwright/test` 依赖）。

测试账号（仅本地 D1，密码均为 `E2eTest123`，PBKDF2-SHA256/10 万次迭代，与 `lib/auth.ts` 同算法离线算出；跑完即删，线上库无此账号）：

- `e2e-admin@test.local` / super_admin
- `e2e-analyst@test.local` / analyst
- E2E 内现注册的社区用户 `e2e-user-<时间戳>@test.local`（发完 XSS 帖即由管理员软删除，teardown 再清残留）

本轮用过的 D1 命令（全部 `--local`，无一次 `--remote`）：

- `npx wrangler d1 execute jb8-ai --local --command "SELECT …"`（只读探查）
- `node_modules/.bin/wrangler d1 execute jb8-ai --local --command "INSERT OR IGNORE INTO admin_users …"`（插测试管理员）
- `node_modules/.bin/wrangler d1 execute jb8-ai --local --command "DELETE FROM …"`（teardown 清理）

## 1. E2E（Playwright）

命令：`npx playwright test`。最终整轮结果：**12 个用例，11 通过，1 跳过，29.1 秒**。

| 用例 | 结果 |
|---|---|
| 首页 zh-CN 200，关键区块出现 | ✅ 通过 |
| PC 1280 与 H5 390 视口均无横向溢出 | ✅ 通过（溢出 0px） |
| `/api/health` 正常（21 链 / 43 平台 / 9 语言） | ✅ 通过 |
| 登录页渲染，错误密码被拒并停留在登录页 | ✅ 通过 |
| 正确登录后进入 /admin | ✅ 通过 |
| 未登录：发帖页提示登录，未登录调发帖接口 401 | ✅ 通过 |
| 登录后发 XSS 载荷：详情页 HTML 不含未转义 script/onerror | ✅ 通过 |
| BTC 创世地址余额约 57.72 或约 107.73 BTC | ⏭️ 跳过（见下） |
| BTC 结果页渲染不崩（上游失败时显示错误态而非白屏） | ✅ 通过 |
| 登录后 /admin 与 /admin/platforms 渲染 | ✅ 通过 |
| 平台建/查/改/删一轮（测完即删） | ✅ 通过 |
| 低权限 analyst：写平台 403，读总览 200 | ✅ 通过 |

### 1.1 BTC 用例跳过的原因与替代验证（未编造通过）

本沙箱出站走认证 MITM 代理（curl/Node 走代理环境变量 + 自签 CA 才能通）；workerd（miniflare）的 fetch 不走该代理、直连外网，于是 TLS 握手失败。实测：

- 本地预览 `/api/blockchain?chain=btc&query=1A1z…&type=address` → `502 {"code":"UPSTREAM_ERROR"}`（Blockstream→Blockchair→blockchain.info 三源逐个失败，均为 TLS 握手失败）；
- 同机 curl 直连：Blockstream 200、blockchain.info 200、CoinGecko 200；`/api/market` 在预览里返回全部 `price: null`——同一根因，不是应用 bug。线上 Workers 直连外网不受影响。

替代验证（Node/curl 直连上游，2026-11-28 23:30 实测）：

- **Blockstream：创世地址余额 5,772,159,695 聪 = 57.72159695 BTC，67,605 笔交易**——与“约 57.72 BTC”吻合（Blockstream 口径不含创世 coinbase）。
- blockchain.info：沙箱共享出口 IP 被限流（`Rate limited`）；Blockchair：430“IP 临时黑名单”（共享出口 IP 超量）——两者均印证既有结论“Blockchair 从共享出口易被限流，需专用 Esplora 端点或 API Key 才能彻底规避”。

E2E 的 BTC 余额用例在上游 502 时 `test.skip` 并注明原因；余额断言本身保留（57.72 ±1 或 107.73 ±1 BTC，`balanceSats/1e8`，见 `e2e/explorer.spec.ts`），线上/可直连环境跑即生效。

### 1.2 本轮 E2E 修过的测试侧问题（非产品 bug，均已复测通过）

- 首页价格区断言误命中隐藏的 `<option value="btc">BTC</option>`：改为 `getByRole("heading", {name: /实时价格|Live Prices/})`。
- 登录页水合竞态（实测根因）：`Field` 的 input 没有 `name` 属性，水合前点“登录”会走浏览器原生提交，得到裸 URL `/admin/login?`、不调 API、无错误提示。测试侧修复：填表前等水合信号（页面挂载后 useEffect 发出的 `/api/admin/setup` 请求，`Promise.all` 写法）。**不建议给 input 加 `name` 属性**：那样原生提交会把密码放进 URL 查询串（进历史记录与服务端日志），比现状更糟。
- 社区 XSS 断言过严：转义后的正文里仍含 `onerror=` 字样是正常的（纯文本）；改为“不成标签”判定（无 `<script`、无带 onerror 的真实标签、`href="javascript:` 不存在），与 `tests/b-round-pentest.test.ts` 的 Markdown 断言同一标准。
- `global.setup/teardown` 曾调 `npx wrangler d1 execute`，并行构建抢 CPU 时一次 120s 超时拖垮整轮：改为先 HTTP 登录探活（账号已在库即跳过 wrangler 调用），wrangler 调用改直连 `node_modules/.bin/wrangler`、240s 超时、重试一次。
- 3 次偶发 500（登录、发帖、analyst 登录各 1 次，重试即恢复）：与并行代理重建 `.open-next/worker.js` 触发 wrangler dev 热重载的时间吻合，属本地并行环境抖动；`loginApi` 助手对 500 重试一次（见 `e2e/admin-crud.spec.ts`）。

## 2. 负载测试

脚本：`scripts/load-test.mjs`（原生 fetch + 并发池，无新依赖）。命令：`node scripts/load-test.mjs --base http://127.0.0.1:8787 --out docs/LOAD_TEST_B_ROUND.json`。目标为本地预览服务（单 workerd 实例、1.5 核共享 VM，并行构建时更慢——数字只代表本机实测，不代表线上）。

| 目标 | 并发 | 请求数 | 成功 | 错误率 | avg | p50 | p95 | max | 429 | 5xx | rps |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 首页 /zh-CN | 5 | 30 | 30 | 0% | 449ms | 375ms | 573ms | 573ms | 0 | 0 | 11.1 |
| 首页 /zh-CN | 20 | 120 | 120 | 0% | 1387ms | 1387ms | 1561ms | 1567ms | 0 | 0 | 14.4 |
| 首页 /zh-CN | 50 | 300 | 300 | 0% | 3347ms | 3172ms | 4164ms | 4271ms | 0 | 0 | 14.8 |
| /api/health | 5 | 30 | 30 | 0% | 81ms | 79ms | 108ms | 109ms | 0 | 0 | 60.2 |
| /api/health | 20 | 120 | 120 | 0% | 170ms | 184ms | 195ms | 196ms | 0 | 0 | 113.6 |
| /api/health | 50 | 300 | 300 | 0% | 464ms | 393ms | 830ms | 881ms | 0 | 0 | 103.8 |
| BTC 创世地址 | 5 | 10 | 0 | 100% | 335ms | 313ms | 361ms | 361ms | 0 | 10（502） | 14.9 |
| BTC 创世地址 | 20 | 40 | 0 | 100% | 711ms | 722ms | 739ms | 740ms | 0 | 40（502） | 27.5 |
| BTC 创世地址 | 50 | 100 | 0 | 100% | 1572ms | 1612ms | 1629ms | 1630ms | 0 | 100（502） | 30.9 |

结论：

- **0 个 429、0 个非预期 5xx**：首页与 health 在 5/20/50 并发下全部 200，无限流、无崩溃。
- 首页延迟随并发明显上升（avg 449→1387→3347ms），吞吐卡在 ~15 rps：单 workerd 实例 + 本机 1.5 核的本地结果；首页每次渲染要查 D1 并尝试拉行情（沙箱里上游失败走回退链），线上多实例 + 直连上游的表现需另测，不能拿这组数字直接推断线上 TTFB。
- BTC 100% 502 是 §1.1 的沙箱出站限制，不是应用限流：测到的是错误路径延迟（随并发上升系三源回退超时叠加）。线上需重测该目标。

## 3. 渗透自查

实测分两层：Vitest（`tests/b-round-pentest.test.ts`，内存 D1 直接调路由处理器，**6/6 通过**）+ 本地预览 curl 实测。另有全量静态审计：对 `app/api/admin/**` 全部路由逐个核对守卫调用（脚本扫描 + 人工复核）。

### 3.1 未授权访问后台 API ✅ 通过

- Vitest：12 个主要后台路由无 Cookie 一律 **401**（平台列表/新建、总览、系统设置、管理员列表、广告活动、流量、审计日志、备份导出、社区帖子管理、翻译、`/api/admin/auth/me`）。
- 线上 curl 实测（本地预览，无 Cookie）：`/api/admin/platforms`、`/dashboard`、`/users`、`/ads/campaigns`、`/settings`、`/traffic`、`/audit`、`/backup/export`、`/community/posts`、`/auth/me` 全部 **401**。
- 全量静态审计：除登录/登出/setup/MFA 二步入口（按设计公开）外，全部后台路由均有 `guard(权限)` / `guardSuperAdmin()` / `requireAdmin(权限)`；无一遗漏。`users/[id] PATCH` 表面是裸 `guard()`，实际内部按 `kind` 分流：改管理员必 `guardSuperAdmin()`，改前台用户仅 super_admin/operator 可操作——已复核，无越权。

### 3.2 越权改他人数据 ✅ 通过

- analyst（仅 `dashboard` 权限）实测：POST 平台 **403**、GET 平台列表 **403**、POST 广告活动 **403**、POST 新建管理员 **403**、GET 审计日志 **403**、GET 总览 **200**；库里仍只有 1 名 super_admin，越权新建平台 0 行（Vitest 断言）。
- E2E 同款验证：analyst 写平台 403、读总览 200（`e2e/admin-crud.spec.ts`）。
- 权限语义已核对：`requireAdmin` 对 `audit:read` 等只读键的判断正确（`guard("audit")` 不存在，审计路由用 `guard("audit:read")`）；社区帖子无用户侧编辑/删除接口（只有管理员 `moderate`），无跨用户改帖向量；评论同样只有发表/举报，无用户侧删除。

### 3.3 帖子内容 XSS ✅ 通过

- Markdown 渲染器（`lib/cms-articles.ts renderMarkdownToHtml`）：先转义再组装标签；实测 `<script>`、`<img onerror>`、`<a onclick>`、`javascript:` 链接均不成标签（转义后字样仍在，属正常纯文本），合法粗体/链接正常渲染（Vitest）。
- 社区帖子正文：详情页与评论均以 React JSX 文本渲染（自动转义），无 `dangerouslySetInnerHTML`；E2E 真帖验证：提交 `<script>alert("xss-title")</script><img src=x onerror=…><a href="javascript:…">` 后，详情页 HTML 无原始 `<script>`、无带 onerror 的真实标签、无 `href="javascript:`，有 `&lt;script&gt;` 与正常文字；手动 curl 复核同样结果。
- 发帖图片 URL：`isSafeImageUrl` 拒 `javascript:`/`data:`/`vbscript:` 与 `//` 开头，只接受 http(s) 或本站上传路径（`lib/uploads.ts`）。

### 3.4 D1 参数注入 ✅ 通过

- 注入探针（super_admin 登录态）：`GET /api/admin/platforms?q=' OR '1'='1` → 200、total **0**（若拼接注入会拖出全部 43 家）；`q='; DROP TABLE platforms; --` → 200、total 0，表仍在（≥43 行）；社区公开列表 `category=' OR '1'='1` → 400（白名单校验，不进 SQL）。
- 静态检查：全部 `prepare()` 均为参数化绑定；模板拼接处只插常量列名/固定条件串（`SELECT …` 列清单、`WHERE` 固定条件），无用户输入进入拼接位；`ORDER BY` 无用户可控插值；`users/[id] PATCH` 的 `SET` 子句 key 全部为服务端白名单常量。
- 附注（非注入）：`q=%` 会按 LIKE 语义匹配全部——这是通配符本身的行为，不是注入；如需收紧可在参数层转义 `%`/`_`，本轮未改（行为与原有搜索一致，改动收益低）。

### 3.5 CSRF ⚠️ 风险低，未改动

- 现状：管理员与前台会话 Cookie 均为 `HttpOnly; SameSite=Lax; Path=/`（实测 `Set-Cookie`），`Secure` 只在生产环境开启（代码 `secure: process.env.NODE_ENV === "production"`，本地预览为 HTTP 故无 Secure，线上 Workers 为 HTTPS 且 `NODE_ENV=production`，应为 Secure——部署后需复核）。
- 评估：SameSite=Lax 下跨站 POST 不带 Cookie，跨站 GET 导航虽带 Cookie 但全部写操作均为 POST/PUT/PATCH/DELETE；唯一以 GET 写数据的接口是点击追踪类（`/api/track`、affiliate 点击），属按设计可被 img 像素触发的统计口，不改管理员数据。结论：**不引入 CSRF token**，避免破坏登录流程；如后续把管理操作改为跨站可嵌的形态再补 token。

### 3.6 敏感信息外泄 ✅ 通过（附 1 条偶发观察）

- 错误响应只含 `{ok:false,error:{code,message}}`，实测无效 chain、非法 JSON 登录体、未登录发帖的响应体均无堆栈、无 `.ts:行号`、无 `/home/`、`/workspace/`、无 `Error:` 前缀（Vitest 断言 + curl 复核）。
- 登录限流已存在：同一邮箱 + IP 5 分钟内 5 次失败后锁定 15 分钟（429 `LOGIN_LOCKED`，`lib/mfa.ts`，登录与 MFA 二步入口共用）。
- **偶发观察（未修，见 §4）**：本轮有 1 次登录请求返回 500，响应体为 Next 内部 `file-logger` 的堆栈（`Dynamic require of "fs" is not supported`，workerd 下 `console-file` 试图写日志文件所致）；重试即恢复，未复现。生产环境是否出现需部署后复核，不建议在本地改 Next 内部行为。

### 3.7 安全响应头 ✅ 已修（修前修后对比）

修前（本地预览实测）：页面与 API 响应均无 `X-Content-Type-Options` / `X-Frame-Options` / `Referrer-Policy` / `Permissions-Policy`，且带 `x-powered-by: Next.js`。

修复：`next.config.ts` 最小追加（精确改动见文件内 `B 轮安全头` 注释）——`poweredByHeader: false` + `headers()` 对 `/:path*` 下发四项：

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`

修后（本地预览实测，页面与 `/api/health` 均有四项，`x-powered-by` 已消失）：

```text
permissions-policy: camera=(), microphone=(), geolocation=()
referrer-policy: strict-origin-when-cross-origin
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
```

未加 CSP：站内有行内脚本/样式与多家外链图片，CSP 需逐项 allowlist，另立任务再做（已在 `next.config.ts` 注释中注明）。`cf:build` 已验证通过（见 §5）。

### 3.8 密钥扫描 ✅ 通过（只报告）

全仓 grep（排除 `node_modules`、`.open-next`、`.wrangler`、`.next`、`package-lock.json`）：未发现真实密钥/Token 硬编码。命中均为误报（迁移 SQL 里的日期时间串）或环境变量名引用（`TELEGRAM_BOT_TOKEN`、`GOOGLE_CLIENT_SECRET` 等只在服务端 `process.env` 读取，无真值）；`.env.example` 只有占位符；仓库内无 `.env`、`.pem`、`.key` 文件。按任务要求只报告，不删历史内容。

## 4. 未修项与原因

| # | 项目 | 原因 / 归属 |
|---|---|---|
| 1 | **migration-042 重号**：`database/migration-042-admin-mfa-20261128.sql`（MFA）与 `database/migration-042-uploads-20261128.sql`（A 轮）同号 | 部署时按号应用会漏掉一个。属 A/MFA 两轮的文件命名冲突，本轮不改他人在途文件；**部署前必须由主代理把其中一个重编号（如 043）并更新部署清单**。另注：`mfa/verify` 在缺表库上会抛 500 而非 401（`consumeMfaChallenge` 未 catch 缺表错误，登录限流则是 best-effort 不阻塞）——归 MFA 轮修。 |
| 2 | 注册无验证码 | 前台邮箱注册无 CAPTCHA，存在批量注册/垃圾帖风险；属产品决策（加验证码需用户定夺与接入），本轮只记录。已有缓解：发帖间隔 60s、每日上限、屏蔽词硬拦截、V5 以下先审后发（视后台开关）。 |
| 3 | `q=%` LIKE 通配符可拖全表 | 通配符语义本身，非注入；收紧需改搜索参数转义，收益低，未改。 |
| 4 | 偶发 500 响应体含 Next 内部堆栈（§3.6） | 只出现 1 次、未复现，疑似 workerd 下 Next 日志器行为；部署后复核线上是否出现再定。 |
| 5 | BTC 出站（Blockchair 限流 / 需专用 Esplora 或 Key） | 属另一并行任务（B 轮 BTC 回退）与既有已知问题，本轮只做了直连核实与 E2E 跳过处理，未改 `lib/chains/utxo.ts`。 |
| 6 | CSP 未加 | 见 §3.7，需逐项 allowlist，另立任务。 |
| 7 | 全量 ESLint 曾 OOM | **已修（本轮）**：根因是 `eslint.config.mjs` 未忽略 `.open-next/`（2731 个生成文件），已补忽略项，全量 lint 现 50 秒跑完 exit 0。见 §5。 |

## 6. 下一步部署清单（给主代理）

部署前必须先做（按顺序）：

1. **migration-042 重编号**：`database/migration-042-admin-mfa-20261128.sql` 与 `database/migration-042-uploads-20261128.sql` 同号，把其中一个改为 043（建议 uploads→043，因 MFA 的 042 已在登录错误文案与测试中引用），并同步更新部署清单/迁移自检期望集。
2. **R2 开通（A 轮阻塞项）**：用户在 Cloudflare Dashboard 启用 R2（需绑支付方式，免费额度 10GB 存储/月），再创建 `jb8-ai-uploads` 桶；否则上传接口 503。
3. **重新跑验收**：树一直在变（并行代理持续提交），部署前重跑 `npm run typecheck`、`npm run lint`、`npm test`、`npm run cf:build`、`npx playwright test`（本地预览，`reuseExistingServer` 会复用已起的服务），五项全绿再部署。
4. **备份**：部署前备份线上 D1 与代码（沿用既有备份流程）。
5. **应用迁移**：按号顺序应用待应用迁移（含重编号后的 043；核对 038/039/040/041 的线上状态，避免重复应用）。
6. **部署**：`npm run cf:deploy`（禁止本轮内由测试代理执行）。
7. **上线后立即验证（线上 URL）**：
   - 响应头四项 + 无 `x-powered-by`；`Set-Cookie` 带 `Secure`（生产 `NODE_ENV=production` 才有，须实测确认）；
   - 管理员登录（正确/错误/锁定）、后台 CRUD 一轮、社区发帖一轮；
   - BTC 创世地址查询 live：应返回 ok 且余额约 57.72 BTC（Blockstream 口径）；
   - 真机 H5 视口检查、语言自动适配（清掉旧 `jb8-locale` cookie 后测）；
   - 观察 24h 内是否出现 §3.6 的 500 堆栈体（若出现，定位 Next 日志器/workerd 行为）；
   - E2E 的 BTC 用例在线上应由 skip 变为通过（上游直连可达）。
8. **后续任务（不阻塞部署）**：CSP allowlist 逐项制定；注册验证码的产品决策；`q=%` LIKE 通配符转义；mfa/verify 缺表 500 加固（归 MFA 轮）。

## 5. 验收命令与输出

| 检查 | 命令 | 结果 |
|---|---|---|
| TypeScript | `npm run typecheck` | **0 错误**（末次运行 2026-11-28 00:54 后） |
| ESLint（本轮文件） | `npx eslint next.config.ts playwright.config.ts e2e/ tests/b-round-pentest.test.ts scripts/load-test.mjs` | **0 错误 0 警告** |
| ESLint（全量） | `npm run lint` | **exit 0，0 错误，8 警告**（警告全为既有 `scripts/top5-*.mjs` 里的多余 `eslint-disable no-console`，不在本轮文件）。修复经过：默认堆下曾 OOM exit 134；根因是 `eslint.config.mjs` 只忽略 `.next/`，未忽略 `.open-next/`（2731 个生成文件，48MB）——本轮补了 `.open-next/**`、`.wrangler/**`、`test-results/**` 忽略项后，全量 lint 50 秒跑完。 |
| Vitest 全量 | `npm test` | **896/898 通过**；2 个失败均为 5 秒超时（`f3-data-leftover-fixes` 的 `check-migrations` 子进程、`i18n-c-community` 的动态 import），与 E2E 并行抢 CPU 同期发生，非断言失败；两文件单独复跑 **43/43 通过** |
| Vitest（本轮） | `npx vitest run tests/b-round-pentest.test.ts` | **6/6 通过** |
| 生产构建 | `npm run cf:build` | **exit 0**（`Worker saved in .open-next/worker.js`，末次运行 2026-11-28 01:00 前后） |
| E2E | `npx playwright test` | **11 通过 / 1 跳过（BTC 上游）/ 0 失败**，29.1s |
| 负载 | `node scripts/load-test.mjs` | 见 §2 与 `docs/LOAD_TEST_B_ROUND.json` |

## 协调员补充（2026-11-28 09:35 CST，B 轮收尾验证后）

- **migration-042 重号已解决**：MFA 迁移已由协调员重编号为 `database/migration-043-admin-mfa-20261128.sql`（A 轮 uploads 保留 042）；同步更新了 8 处文案引用与 `tests/mfa.test.ts`、`tests/b-round-pentest.test.ts` 的文件引用（后者第 60 行曾是构建卡点）。本文上文“把其中一个重编号（如 043）”与“建议 uploads→043”的表述以此为准：最终采用 **MFA→043**。
- **`mfa/verify` 缺表 500 已修**：`app/api/admin/auth/mfa/verify/route.ts` 的 `getMfaChallenge` 调用已加 try/catch，迁移 043 未应用的旧库返回 503 `MFA_CONFIG_MISSING`（“请先应用 migration-043”），不再抛 500。
- **收尾验证（2026-11-28 09:27–09:40）**：`npm run typecheck` 0 错误；`npm run lint` exit 0（0 错误，8 个既有警告）；Vitest 全量 899/899（首跑 898/899 有 1 个未复现的偶发失败，复跑全过）；Playwright E2E 11 通过 / 1 跳过（首跑 1 个登录用例偶发失败，复跑全过）；`npm run cf:build` exit 0。构建已通过，具备部署条件。
