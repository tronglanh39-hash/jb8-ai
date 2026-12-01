# JB8.ai — Cloudflare 免费部署指南（DEPLOY_CLOUDFLARE）

> 目标：把 JB8.ai 部署到 Cloudflare 免费计划，**不买域名、不绑卡、不产生付费费用**。
> Vercel 已弃用（用户无手机号码验证），本指南取代 `docs/DEPLOY_VERCEL.md`；
> `vercel.json` 保留在仓库中不删除，仅作历史配置，不再使用。
> 本文档只写步骤与占位名，**不含任何真实密钥**。密钥一律在 Cloudflare
> Dashboard 里设置，绝不写进仓库。

## 0. 先说清楚：域名到底是什么（重要）

| 方案 | 域名 | API 路由（/api/*） | 结论 |
| --- | --- | --- | --- |
| **Cloudflare Workers + OpenNext（本指南采用）** | 部署时自动分配 `https://jb8-ai.<账号子域>.workers.dev`，免费 | 全部保留（广告、Affiliate、登录回调、链上查询 API） | ✅ 采用 |
| Cloudflare Pages + `@cloudflare/next-on-pages` | `*.pages.dev` | — | ❌ 不可用：该适配器已废弃，仅支持到 Next 14，不支持本项目的 Next 16.4.6 |
| Cloudflare Pages 纯静态导出（`output: 'export'`） | `*.pages.dev` | 全部丢失（无服务端，`/api/*` 不存在） | ❌ 不采用：会丢掉浏览器 API、登录回调和后台动态功能 |
| 以后接自定义域 `jb8.ai` | `https://jb8.ai` | 全部保留 | 可选，见第 6 节；测试期不需要 |

也就是说：**`*.pages.dev` 二级域名无法和完整 Next.js 服务端功能同时拿到**。
Cloudflare 自 2025 年 4 月起推荐新项目走 Workers（Pages 仍受支持，但新功能
投向 Workers）。本项目用 Workers 部署，域名是免费自动分配的
`*.workers.dev` 二级域名，**不用单独申请**——部署成功那一刻就有了，
和 `*.pages.dev` 一样免费、一样不用买域名。

## 1. 费用说明（先看完再动手）

- Cloudflare **Workers 免费计划**：每天有免费请求额度（以 Cloudflare 官网
  免费计划页面为准），静态资源请求不计入 Workers 请求数；JB8.ai 这种
  规模的门户做测试和小流量运营在免费额度内。
- **不要绑定付款方式**：不绑卡就不会扣费；额度用完只会限流/提示，
  不会自动收费。
- **不要配自定义域名**：测试期只用自动分配的 `*.workers.dev` 地址，
  不要在 Dashboard 里 Add Domain、不要买 `jb8.ai`。
- Supabase 免费项目、Etherscan / BscScan / TronGrid 免费 Key 也都不收费，
  全部是可选的（见第 4 节）。

## 2. 适配方案（2026-11-25 实测结论）

- **适配器**：`@opennextjs/cloudflare@1.20.18`（OpenNext，Cloudflare
  官方推荐、现行维护的路径；`@cloudflare/next-on-pages@1.13.16` 已废弃，
  明确不用）。`wrangler@4.168.0` 为其 peer 依赖，已一并安装为
  devDependency。
- **配置**：`open-next.config.ts`（默认配置，不启用 R2 增量缓存，避免
  部署前必须先建桶）、`wrangler.toml`（Workers 配置：`main =
  ".open-next/worker.js"`、`[assets] binding = "ASSETS" directory =
  ".open-next/assets"`、`compatibility_flags = ["nodejs_compat",
  "global_fetch_strictly_public"]`、自引用服务绑定
  `WORKER_SELF_REFERENCE`）。
- **构建命令**：`npm run cf:build`（即 `opennextjs-cloudflare build`，
  内部先跑 `next build` 再生成 `.open-next/`）；本地预览
  `npm run cf:preview`；部署 `npm run cf:deploy`（build + deploy）。
- **差距核对**：项目原有 `wrangler.toml` 是 Pages 口径（`wrangler pages
  dev .next`），已按 OpenNext 模板改写为 Workers 口径；
  `docs/CLOUDFLARE_DEPLOY.md` 顶部的旧 Pages 步骤已加注作废提示，以
  本文档为准。`next.config.ts` 无需改动；`proxy.ts`（Next 16 的
  middleware）可工作，但 OpenNext 构建时提示 “Node.js middleware
  support is experimental … Use at your own risk”，属于上游实验性支持，
  本地预览中根路径 307 跳转、`/vi`、静态资源放行均已验证正常。
- **实测结果（2026-11-25，本地）**：
  - `npm run typecheck`：0 错误；`npm run lint`：0 错误 0 警告；
    `npm run build`：通过（532 个静态页）；`npm run cf:build`：通过，
    生成 `.open-next/worker.js` + `.open-next/assets`。
  - `npm test`：28/28 通过；`node scripts/verify-chains.mjs`：五链 5/5
    通过（BTC 57.72015277 BTC、TRON 773804.10 TRX、Solana 0.00236821
    SOL、ETH 区块 0x19433f7、BSC 区块 0x814f82c）。
  - `npm run cf:preview`（workerd 本地）：`/api/health` 200 返回
    `{"ok":true,"chains":5,"platforms":31,"locales":9}`；`/` 307 跳转
    到 `/zh-CN`；`/zh-CN`、`/vi`、`/zh-CN/platform/aster`、
    `/platforms/aster.svg`、`/admin` 均为 200；未配置时
    `/api/auth/google` 返回 400（预期）。
  - **未验证项（诚实记录）**：本地 workerd 预览中，`/api/blockchain`
    的上游请求失败（`TLS handshake failed`）。同机 Node 直接请求
    Blockstream 正常、五链验证脚本 5/5 通过，说明是本沙箱内 workerd
    出站 TLS 被拦截所致，不是代码问题；但**上线后必须按第 5 节清单
    在真实 `*.workers.dev` 地址上重测一次链上查询**，通过前不算完成。
    另：内存占位统计在 Workers 下同样不持久（每个 isolate 各自内存，
    重启/调度即丢），接 Supabase 后才真实入库。

## 3. 前置条件（需要用户授权的 2 项）

| # | 授权/配置 | 用途 | 状态 |
| --- | --- | --- | --- |
| 1 | **Cloudflare 账号**（邮箱注册） | 部署与托管，免费 `*.workers.dev` 域名 | ⏳ 待用户注册/授权 |
| 2 | **GitHub 账号**（仅走 A 路线需要） | 托管代码，Cloudflare 从 GitHub 拉取并自动部署 | ⏳ 可选；走 B 路线可完全不用 GitHub |
| 3 | **Supabase 免费项目**（可选，第一期可先不上） | 数据库 + 认证，后台统计真实入库 | ⏳ 可选，见第 4 节 |

> 本地准备工作（适配器安装、配置、构建验证）已全部完成，**不需要**
> 用户密码，部署端的操作由用户在浏览器里点几下完成。

## 4. 部署步骤

### 注册 Cloudflare 账号（只需邮箱）

1. 打开 https://dash.cloudflare.com/sign-up ，用邮箱注册账号
   （只需邮箱和密码，**不要求手机验证**——以注册页实际提示为准；
   如遇额外验证请截图告诉我）。
2. 登录后记下你的 Workers 子域：Dashboard 左侧 Workers & Pages →
   你的 Worker 部署后地址形如 `https://jb8-ai.<你的子域>.workers.dev`。

### A 路线（推荐）：Dashboard 连接 Git，自动部署

1. 先把代码推到 GitHub（与 Vercel 指南相同）：在 GitHub 新建**空仓库**
   `jb8-ai`（不要勾选 README/.gitignore/license），本地执行：
   ```bash
   cd ~/workspace/jb8-ai
   git remote add origin https://github.com/<你的用户名>/jb8-ai.git
   git push -u origin main
   ```
   `.gitignore` 已排除 `node_modules/`、`.next/`、`.open-next/`、
   `.env.local`、`.vercel/`；唯一入库的 `.env` 文件是仅含占位名的
   `.env.example`，无真实密钥。不要把密码或 Token 发在聊天里。
2. 打开 Cloudflare Dashboard → Workers & Pages → Create →
   **Workers** → 选 **Import a repository**（或 Pages → Connect to
   Git 后按提示转 Workers 流程），授权 Cloudflare 读取 `jb8-ai`
   这一个仓库。
3. 构建配置：
   - Build command：`npm run cf:build`
   - Deploy command：系统按 `wrangler.toml` 处理（或填
     `npx opennextjs-cloudflare deploy`，按界面提示为准）
   - 首次部署**可以先不填任何环境变量**，直接 Deploy。
4. 部署成功后记下地址，例如
   `https://jb8-ai.<你的子域>.workers.dev`。
   **注意：Dashboard 自动部署不会自动应用 D1 迁移**——有新迁移文件时，
   部署前后都要手动执行 `npx wrangler d1 execute jb8-ai --remote --file
   database/migration-XXX.sql` 应用，再跑 `npm run db:check-migrations`
   自检（F3 G1，见 B 路线第 2 步）；自检失败时不要以为“部署成功即完成”。

### B 路线（不用 GitHub）：本地 wrangler 直接部署

1. 在本机执行 `npx wrangler login`，按提示在浏览器里用 Cloudflare
   账号授权（OAuth，不用密码给任何人）。
2. **先应用待部署的迁移并自检（F3 G1，2026-11-28）：** 每次部署前，先把
   `database/` 下新增的迁移文件应用到线上 D1，再跑完整性自检；自检
   失败（缺表/缺列）时**中断部署**，先补迁移、勿直接改线上库：
   ```bash
   cd ~/workspace/jb8-ai
   # 新迁移逐个应用（按编号顺序；已有 028 编号重复文件时逐个指定文件名）
   npx wrangler d1 execute jb8-ai --remote --file database/migration-029-f3-data-fixes.sql
   # 自检：对照库内迁移文件与线上 schema，缺失即报错退出码 1
   npm run db:check-migrations
   ```
   自检脚本 `scripts/check-migrations.py` 只读不写库；本地库可用
   `--local <sqlite 文件>` 检查。注意：本项目没有 migrations 已应用记录
   表，自检以“文件声明对象 vs 线上 schema”作对照；D1 远端禁止 PRAGMA，
   列用标量子查询探针验证（见脚本注释）。
3. 执行：
   ```bash
   cd ~/workspace/jb8-ai
   npm run cf:deploy
   ```
3. 部署成功后终端会打印 `https://jb8-ai.<你的子域>.workers.dev`，
   记下它。以后每次改代码，重新跑一次 `npm run cf:deploy` 即可。

### 环境变量（全部只列占位名，按需填写）

在 Cloudflare 项目页 **Settings → Variables** 中添加（Production /
Preview 分别设置）。**第一期只填第三组也行，甚至全不填也能上线**：

#### A. 上线即可用（可全部留空，先部署再说）

| 变量 | 说明 | 留空时的行为 |
| --- | --- | --- |
| `ETH_RPC_URL` | ETH 公开 RPC，默认 `https://ethereum.publicnode.com` | 用默认值 |
| `BSC_RPC_URL` | BSC 公开 RPC，默认 `https://bsc-dataseed.binance.org` | 用默认值 |
| `SOLANA_RPC_URL` | Solana 公开 RPC，默认 `https://api.mainnet-beta.solana.com` | 用默认值 |

#### B. 推荐填写（提升额度与完整度，可选）

| 变量 | 说明 |
| --- | --- |
| `ETHERSCAN_API_KEY` | Etherscan V2 key；填了才能补 ETH 地址交易列表 |
| `BSCSCAN_API_KEY` | BscScan key；填了才能补 BSC 地址交易列表 |
| `TRONGRID_API_KEY` | TronGrid key；仅提高 TRON 限流额度，不填也能查 |

#### C. 需要 Supabase / OAuth 后才填（后台完整功能）

| 变量 | 说明 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 项目 URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Anon Key（可公开） |
| `SUPABASE_SERVICE_ROLE_KEY` | **仅服务端**，绝不以 `NEXT_PUBLIC_` 开头 |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth（见 `docs/OAUTH.md`） |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_ID` | Telegram 登录（见 `docs/OAUTH.md`） |
| `NEXT_PUBLIC_SITE_URL` | **部署后填实际地址**，例如 `https://jb8-ai.<你的子域>.workers.dev` |

> 每次改完环境变量都要重新部署才生效。
> `ADMIN_INIT_EMAIL` / `ADMIN_INIT_PASSWORD` 是管理员初始化专用，
> 生产部署时**不要**留在环境变量里常驻；按 `docs/ADMIN_INIT.md`
> 在 Supabase 里建管理员后立即删除/轮换。
> 注意：`wrangler.toml` 的 `[vars]` 里 `NEXT_PUBLIC_SITE_URL` 目前是
> `https://jb8-ai.<账号名>.workers.dev` 占位，首次部署后请在 Dashboard
> 改成实际地址并重新部署。

### Supabase 免费项目（可选，第一期可先不上）

不做这一步网站也能上线；做了之后广告/统计/用户数据才真实入库
（现在是内存占位，重启即丢）。

1. 打开 https://supabase.com ，注册免费账号，新建一个 **Free 计划**项目。
2. 在 Supabase 项目里打开 **SQL Editor**，依次执行仓库里的
   `database/schema.sql`（24 张表 + RLS 策略），再执行
   `database/seed.sql`（31 家平台 + 8 社区 + 广告位）。
3. 把项目 **Settings → API** 里的 URL / Anon Key / Service Role Key
   填到 Cloudflare 环境变量（上表 C 组），重新部署。
4. 按 `docs/ADMIN_INIT.md` 创建首个管理员并改强密码。

## 5. 部署后验证清单

在 `https://jb8-ai.<你的子域>.workers.dev` 上逐项检查：

| # | 检查 | 预期结果 |
| --- | --- | --- |
| 1 | 打开首页 `/zh-CN` | 200，品牌主视觉、三条平台轨道、社区入口正常 |
| 2 | 打开 `/vi` | 200（越南语，第 9 种语言） |
| 3 | 打开 `/zh-CN/platform/aster` | 200，Aster 详情页 + 二次设计品牌牌 |
| 4 | 打开 `/zh-CN/explorer/result?q=1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa` | 200，真实 BTC 地址数据（余额 57.72 BTC 左右，随链上变化）+ 右侧广告位 A |
| 5 | 打开 `/api/blockchain?chain=btc&query=1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa&type=address` | 200 且 `ok: true`（**本地预览未通过此项，见第 2 节，必须在线上重测**） |
| 6 | 打开 `/api/health` | 200，`{"ok":true,"chains":5,"platforms":31,"locales":9}` |
| 7 | 打开 `/admin` | 后台总览可打开；未接 Supabase 时统计卡片标注“演示数据” |
| 8 | 点 Google / Telegram 登录 | 未配置 Key 时返回 400 提示（属预期，绝不假装登录成功）；配置后走真实授权 |
| 9 | 手机打开首页 | 无横向溢出，轨道可手指滑动 |

## 6. 自定义域 jb8.ai（以后再做，测试期不需要）

1. 在 Cloudflare 中将 `jb8.ai` 域名接入（DNS 托管到 Cloudflare）。
2. Workers 项目 → Settings → Domains → Add Custom Domain → 输入
   `jb8.ai`（另加 `www.jb8.ai`，按需做重定向）。
3. 等待 DNS 生效与证书签发；确认 `https://jb8.ai` 可访问。
4. 回调地址改用生产域名：Google OAuth 回调为
   `https://jb8.ai/api/auth/google/callback`（见 `docs/OAUTH.md`）；
   同时把 `NEXT_PUBLIC_SITE_URL` 改成 `https://jb8.ai` 并重新部署。

## 7. 无 Key 时的五链降级行为（已核验，与文档一致）

| 链 | 无 Key 时的数据源 | 行为 |
| --- | --- | --- |
| BTC | Blockstream 公开 API | 全功能，无需 Key |
| TRON | TronGrid 公开接口 | 全功能，无 Key 也可用；有 Key 仅提高限流额度 |
| Solana | 公开 RPC `api.mainnet-beta.solana.com` | 余额/交易/区块可用；Token 元数据 RPC 不提供，明确抛 `NOT_SUPPORTED` |
| ETH | 公开 RPC `ethereum.publicnode.com` | 余额/交易/区块/Token（eth_call）可用；地址交易列表返回 `txs: []` + `notSupported: ['tx-list']`，并在页面注明原因 |
| BSC | 公开 RPC `bsc-dataseed.binance.org` | 同 ETH |

> 降级逻辑在 `lib/blockchain/evm.ts`、`tron.ts`、`solana.ts` 中实现，
> **不编造数据**：查不到就如实标注 `notSupported` / `null`，绝不用
> nonce 或当页条数冒充交易总数。实测记录见 `docs/CHAIN_VERIFY.json`
> （Node 环境 5/5 通过；workerd 本地预览受沙箱网络限制，见第 2 节）。

## 8. 回滚

- **代码回滚**：Cloudflare Dashboard → Workers → jb8-ai →
  Deployments 中找到上一个正常部署，点击 Rollback（或重新部署上一
  个 Git 提交 / 本地 `npm run cf:deploy` 上一个版本）。
- **环境变量回滚**：在 Settings → Variables 中恢复上一组值后重新部署。
- **数据库回滚**：用 Supabase 备份恢复（上线前确认备份策略）；不要
  直接在生产库上执行未验证的 SQL。
- 回滚后重新执行第 5 节验证清单，确认健康检查与关键页面恢复正常。

## 9. 常见问题

- **构建失败**：先看 Cloudflare Deployments 的构建日志；本地用
  `npm run cf:build` 复现，构建阻塞问题只修构建本身，不改功能。
- **改了环境变量没生效**：必须重新部署，环境变量只在部署时注入。
- **`@cloudflare/next-on-pages` 相关报错**：该适配器已废弃且不支持
  Next 16，本项目已改用 `@opennextjs/cloudflare`，不要装回旧适配器。
- **`/vi` 或 `/platforms/*.svg` 曾 307 跳转**：已在 `proxy.ts` 修复
  并加回归测试，如复现请先确认部署的是最新 `main`。
- **想换回 Vercel**：按 `docs/DEPLOY_VERCEL.md` 操作（需手机验证，
  用户已明确不用 Vercel），与 Cloudflare 部署互不冲突。

## 10. 2026-11-25 整改后补充（D1 与已知问题）

### 10.1 部署方式（唯一可用方式）

- 不要用 `wrangler login`（浏览器 Turnstile 挡住，已放弃）；不要在聊天/文件里写 Token。
- 部署用 `python3 ~/workspace/custom-connectors/custom.cloudflare/bin/deploy.py`（内部用 authd surrogate 取 custom.cloudflare 的 Token 再跑 `npm run cf:deploy`）。
- D1 命令用 `python3 scripts/d1-exec.py --command "..."` 或 `python3 scripts/apply-d1.py <sql文件>`；通用 wrangler 命令用 `python3 scripts/cf-run.py <wrangler 参数>`。

### 10.2 D1 数据库

- 数据库 `jb8-ai`，uuid `31ac45d1-16c7-4019-9e15-c8cfbe007b0f`；绑定名 `DB`（`wrangler.toml` 的 `[[d1_databases]]`）。
- 建表：`python3 scripts/apply-d1.py database/d1-schema.sql`（25 张表）。
- 首次访问自动从 `lib/data/*` 播种（31 家平台、9 趣站、5 广告位、8 社区、5 链、术语表）。

### 10.3 已修复的部署期 Bug（不要回退）

- **proxy.ts 已删除**：OpenNext 1.20.18 中间件转换层在请求带 Cookie 时崩溃（`cookie.default.parse` 未定义），线上任意带 Cookie 请求均 500；Worker 入口对所有请求都先过中间件，matcher 排除无效。语言校验改由 `app/[locale]/layout.tsx` 承担。
- **PBKDF2 上限 100000 次**：Workers WebCrypto PBKDF2 超过 100000 次抛 NotSupportedError；`lib/auth.ts` 已取 100000 次。
- **报表日期比较**：D1 `datetime('now')` 是空格格式 `"YYYY-MM-DD HH:MM:SS"`，不要用 ISO `T` 格式做字符串比较（见 `lib/ads.ts`、`lib/affiliate.ts` 注释）。
- **旧 Supabase 方案已废弃**：生产数据库为 D1；`database/schema.sql` 仅作参考。

### 10.4 密钥配置（Dashboard → Workers → jb8-ai → Settings → Variables / Secrets）

- 可选：`ETHERSCAN_API_KEY`、`BSCSCAN_API_KEY`、`TRONGRID_API_KEY`、`SOLANA_RPC_URL`、`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`、`TELEGRAM_BOT_TOKEN`、`TELEGRAM_BOT_ID`、`AFFILIATE_POSTBACK_SECRET`。未配置时对应功能明确提示未配置，不假装可用。
