# JB8.ai — Vercel 免费部署指南（DEPLOY_VERCEL）

> 目标：把 JB8.ai 部署到 Vercel，用免费的 `*.vercel.app` 测试域名，**不购买域名、不产生任何付费费用**。
> 仓库已就绪：`~/workspace/jb8-ai` 是 git 仓库（分支 `main`，初始提交 `b919486`），`vercel.json` 已配置（Next.js，`buildCommand: npm run build`）。
> 本文档只写步骤与占位名，**不含任何真实密钥**。密钥一律在 Vercel Dashboard 里设置，绝不写进仓库。

## 0. 费用说明（先看完再动手）

- Vercel **Hobby（免费）计划**：`*.vercel.app` 子域名免费；每月有免费的构建时长、带宽与 Serverless 函数调用额度，JB8.ai 这个规模的门户在免费额度内。
- **不要绑定付款方式**：不绑定卡，就不会产生扣费；额度用完只会限流/提示，不会自动收费。
- **不要配自定义域名**：部署时只用 Vercel 自动分配的 `https://<项目名>.vercel.app`，不要在 Dashboard 里 Add Domain。
- `wrangler.toml` 是 Cloudflare 备选部署配置，与 Vercel 部署无关，留着不用删。

## 1. 前置条件（需要用户授权的 3 项）

| # | 授权/配置 | 用途 | 状态 |
| --- | --- | --- | --- |
| 1 | **GitHub 账号** | 托管代码，Vercel 从 GitHub 拉取并自动部署 | ⏳ 待用户授权/操作 |
| 2 | **Vercel 账号**（可用 GitHub 账号直接登录 Vercel） | 部署与托管，免费 `vercel.app` 域名 | ⏳ 待用户授权/操作 |
| 3 | **Supabase 免费项目**（可选，第一期可先不上） | 数据库 + 认证，后台统计真实入库 | ⏳ 可选，见第 5 节 |

> 本地准备工作（git 初始化、提交、vercel.json、构建验证）已全部完成，**不需要**用户密码，部署端的操作由用户在浏览器里点几下完成。

## 2. 步骤一：把代码推到 GitHub

在 GitHub 新建一个**空仓库**（不要勾选 README/.gitignore/license，否则会和本地冲突），例如 `jb8-ai`，然后在本地执行：

```bash
cd ~/workspace/jb8-ai
git remote add origin https://github.com/<你的用户名>/jb8-ai.git
git push -u origin main
```

- 推送前已检查：`.gitignore` 排除 `node_modules/`、`.next/`、`.env.local`、`.vercel/`；唯一入库的 `.env` 文件是**仅含占位名**的 `.env.example`，无真实密钥。
- 如果 GitHub 要求登录，按 GitHub 的提示用浏览器授权 / Personal Access Token 完成，**不要把密码或 Token 发在聊天里**。

## 3. 步骤二：在 Vercel 导入并部署

1. 打开 https://vercel.com ，用 GitHub 账号登录（首次会请你授权 Vercel 读取仓库——只授权 `jb8-ai` 这一个仓库即可）。
2. 点 **Add New → Project**，选择刚才的 `jb8-ai` 仓库，点 **Import**。
3. Framework Preset 应自动识别为 **Next.js**（仓库已有 `vercel.json`：`buildCommand: npm run build`，`framework: nextjs`，`installCommand: npm install`）。
4. **第一次部署可以先不填任何环境变量**，直接点 **Deploy**。网站仍可上线，五链浏览器走公开接口（见第 6 节）。
5. 部署成功后 Vercel 会给一个地址，例如 `https://jb8-ai-xxx.vercel.app`，记下它。

## 4. 步骤三：环境变量（全部只列占位名，按需填写）

在 Vercel 项目页 **Settings → Environment Variables** 中添加。分三组，**第一期只填第三组也行**：

### A. 上线即可用（可全部留空，先部署再说）

| 变量 | 说明 | 留空时的行为 |
| --- | --- | --- |
| `ETH_RPC_URL` | ETH 公开 RPC，默认 `https://ethereum.publicnode.com` | 用默认值 |
| `BSC_RPC_URL` | BSC 公开 RPC，默认 `https://bsc-dataseed.binance.org` | 用默认值 |
| `SOLANA_RPC_URL` | Solana 公开 RPC，默认 `https://api.mainnet-beta.solana.com` | 用默认值 |

### B. 推荐填写（提升额度与完整度，可选）

| 变量 | 说明 |
| --- | --- |
| `ETHERSCAN_API_KEY` | Etherscan V2 key；填了才能补 ETH 地址交易列表 |
| `BSCSCAN_API_KEY` | BscScan key；填了才能补 BSC 地址交易列表 |
| `TRONGRID_API_KEY` | TronGrid key；仅提高 TRON 限流额度，不填也能查 |

### C. 需要 Supabase / OAuth 后才填（后台完整功能）

| 变量 | 说明 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 项目 URL（见第 5 节） |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Anon Key（可公开） |
| `SUPABASE_SERVICE_ROLE_KEY` | **仅服务端**，绝不以 `NEXT_PUBLIC_` 开头 |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth（见 `docs/OAUTH.md`） |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_ID` | Telegram 登录（见 `docs/OAUTH.md`） |
| `NEXT_PUBLIC_SITE_URL` | **部署后填 Vercel 给的地址**，例如 `https://jb8-ai-xxx.vercel.app` |

> 每次改完环境变量都要点 **Deployments → … → Redeploy** 重新部署才生效。
> `ADMIN_INIT_EMAIL` / `ADMIN_INIT_PASSWORD` 是管理员初始化专用，生产部署时**不要**留在 Vercel 环境变量里常驻；按 `docs/ADMIN_INIT.md` 在 Supabase 里建管理员后立即删除/轮换。

## 5. 步骤四（可选）：Supabase 免费项目——数据库配置

不做这一步网站也能上线；做了之后广告/统计/用户数据才真实入库（现在是内存占位，重启即丢）。

1. 打开 https://supabase.com ，注册免费账号，新建一个 **Free 计划**项目。
2. 在 Supabase 项目里打开 **SQL Editor**，依次执行仓库里的 `database/schema.sql`（24 张表 + RLS 策略），再执行 `database/seed.sql`（31 家平台 + 8 社区 + 广告位）。
3. 把项目 **Settings → API** 里的 URL / Anon Key / Service Role Key 填到 Vercel 环境变量（上表 C 组），Redeploy。
4. 按 `docs/ADMIN_INIT.md` 创建首个管理员并改强密码。
5. 注意：Supabase 免费层有数据库大小与请求额度限制，够测试和小流量运营使用；RLS 策略说明见 `database/RLS.md`。

## 6. 无 Key 时的五链降级行为（已核验，与文档一致）

| 链 | 无 Key 时的数据源 | 行为 |
| --- | --- | --- |
| BTC | Blockstream 公开 API | 全功能，无需 Key |
| TRON | TronGrid 公开接口 | 全功能，无 Key 也可用；有 Key 仅提高限流额度 |
| Solana | 公开 RPC `api.mainnet-beta.solana.com` | 余额/交易/区块可用；Token 元数据 RPC 不提供，明确抛 `NOT_SUPPORTED` |
| ETH | 公开 RPC `ethereum.publicnode.com` | 余额/交易/区块/Token（eth_call）可用；地址交易列表返回 `txs: []` + `notSupported: ['tx-list']`，并在页面注明原因 |
| BSC | 公开 RPC `bsc-dataseed.binance.org` | 同 ETH |

> 降级逻辑在 `lib/blockchain/evm.ts`、`tron.ts`、`solana.ts` 中实现，**不编造数据**：查不到就如实标注 `notSupported` / `null`，绝不用 nonce 或当页条数冒充交易总数。实测记录见 `docs/CHAIN_VERIFY.json`（5/5 通过）。

## 7. 部署后验证清单

在 Vercel 给的 `https://<项目名>.vercel.app` 上逐项检查：

| # | 检查 | 预期结果 |
| --- | --- | --- |
| 1 | 打开首页 `/zh-CN` | 200，品牌主视觉、三条平台轨道、社区入口正常 |
| 2 | 打开 `/vi` | 200（越南语，第 9 种语言） |
| 3 | 打开 `/zh-CN/platform/aster` | 200，Aster 详情页 + 二次设计品牌牌 |
| 4 | 打开 `/zh-CN/explorer/result?q=1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa` | 200，真实 BTC 地址数据（余额 57.72 BTC 左右，随链上变化）+ 右侧广告位 A |
| 5 | 打开 `/api/health` | 200，`{"ok":true,"chains":5,"platforms":31,"locales":9}` |
| 6 | 打开 `/admin` | 后台总览可打开；未接 Supabase 时统计卡片标注“演示数据” |
| 7 | 点 Google / Telegram 登录 | 未配置 Key 时返回 400 提示（属预期，绝不假装登录成功）；配置后走真实授权 |
| 8 | 手机打开首页 | 无横向溢出，轨道可手指滑动 |

本地验证命令（部署前已全部通过，2026-11-25 实测）：

```bash
npm run typecheck  # tsc --noEmit，0 错误
npm run lint       # eslint，0 错误 0 警告
npm run build      # 生产构建通过，532 个静态页
npm test           # Vitest 28/28 通过
node scripts/verify-chains.mjs  # 五链真实验证 5/5
```

## 8. 常见问题

- **构建失败**：先看 Vercel Deployments 的构建日志；本地用 `npm run build` 复现，构建阻塞问题只修构建本身，不改功能。
- **改了环境变量没生效**：必须 Redeploy，环境变量只在部署时注入。
- **`/vi` 或 `/platforms/*.svg` 曾 307 跳转**：已在 `proxy.ts` 修复并加回归测试，如复现请先确认部署的是最新 `main`。
- **想换回 Cloudflare**：按 `docs/CLOUDFLARE_DEPLOY.md` + `wrangler.toml` 操作，与 Vercel 部署互不冲突。
