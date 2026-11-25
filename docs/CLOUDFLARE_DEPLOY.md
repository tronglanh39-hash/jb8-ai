# Cloudflare 部署说明（CLOUDFLARE_DEPLOY）

> **2026-11-25 更新（以 `docs/DEPLOY_CLOUDFLARE.md` 为准）**：本文件旧版写的是
> Cloudflare Pages + `wrangler pages dev .next`，该路径对本项目已作废——
> `@cloudflare/next-on-pages` 已废弃、不支持 Next 16，Pages 纯静态导出又会
> 丢失全部 `/api/*` 路由。现行方案是 **OpenNext（`@opennextjs/cloudflare`）
> 部署到 Cloudflare Workers**，免费自动分配 `*.workers.dev` 二级域名，
> 步骤、环境变量与验证清单见 `docs/DEPLOY_CLOUDFLARE.md`；`wrangler.toml`
> 已按 OpenNext 模板改写为 Workers 配置。以下旧内容仅保留作自定义域、
> WAF、回滚等通用参考，其中凡与新指南冲突的部署步骤以新指南为准。

依据：需求书第 13 节（Cloudflare 用于 DNS、CDN、WAF）、第 16 节（阶段 5：部署、备份、监控和验收）。

## 部署文件

- `wrangler.toml`（仓库根目录）：Workers / Pages 配置，`name = "jb8-ai"`，`compatibility_date = "2026-11-01"`，`nodejs_compat`；`[vars]` 仅放非敏感占位，密钥一律在 Cloudflare 控制台设置，不写进仓库。
- 本地预览：`npm run build && npx wrangler pages dev .next`（或 `wrangler pages dev` 按提示选择输出目录）。

## 部署方式

JB8.ai 为 Next.js 16 App Router 应用，部署到 **Cloudflare Pages**（推荐；静态 + 服务端渲染由 Pages 的 Workers 运行时承载）或 **Cloudflare Workers**（使用 OpenNext 适配器时）。以下以 Cloudflare Pages 为主。

## 部署步骤

### 1. 准备

- Node.js 20+（本地与构建环境一致）。
- 代码已推送到 Git 仓库（GitHub / GitLab）。
- 已在 Supabase 建库并导入 `database/schema.sql` 与 `database/seed.sql`（见 `docs/ADMIN_INIT.md`）。

### 2. 创建 Pages 项目

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → Workers & Pages → Create → Pages → Connect to Git。
2. 选择 JB8.ai 仓库与生产分支（如 `main`）。
3. 构建配置：
   - Framework preset：Next.js
   - Build command：`npm install && npm run build`
   - Build output directory：按 Cloudflare 的 Next.js 预设留空（由适配器决定），不要手动填 `.next` 之外的目录。
   - Node.js 版本：20+（在环境变量或 `.nvmrc` 中指定）。

### 3. 环境变量（在 Cloudflare 控制台设置）

在 Pages 项目 → Settings → Environment variables 中，按环境（Production / Preview）分别设置，**不要把密钥写进仓库**：

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY        # 仅服务端，绝不暴露
ETH_RPC_URL
BSC_RPC_URL
ETHERSCAN_API_KEY
BSCSCAN_API_KEY
TRONGRID_API_KEY
SOLANA_RPC_URL
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET             # 仅服务端
TELEGRAM_BOT_TOKEN               # 仅服务端
TELEGRAM_BOT_ID
NEXT_PUBLIC_SITE_URL=https://jb8.ai
ADMIN_INIT_EMAIL
ADMIN_INIT_PASSWORD              # 仅初始化用，生产改强密码
```

完整清单与占位见 `.env.example`。修改环境变量后须重新部署才能生效。

### 4. 自定义域 jb8.ai

1. 在 Cloudflare 中将 `jb8.ai` 域名接入（DNS 托管到 Cloudflare）。
2. Pages 项目 → Custom domains → Set up a custom domain → 输入 `jb8.ai`（另加 `www.jb8.ai`，按需做重定向）。
3. 等待 DNS 生效与证书签发；确认 `https://jb8.ai` 可访问。
4. 回调地址使用生产域名：Google OAuth 回调为 `https://jb8.ai/api/auth/google/callback`（见 `docs/OAUTH.md`）。

### 5. WAF / CDN

- DNS：域名经 Cloudflare 代理（橙色云朵开启），自动获得 CDN 与 DDoS 防护。
- WAF：Cloudflare Dashboard → Security → WAF，开启托管规则（Managed Rules），并按需添加自定义规则（如限制 `/api/*` 的异常高频请求）。
- 缓存：静态资源由 CDN 缓存；API 路由（`/api/*`）与后台（`/admin/*`）不缓存动态响应。
- HTTPS：SSL/TLS 设为 Full (strict)，开启 HSTS。

### 6. Supabase 连接

- 应用通过 `NEXT_PUBLIC_SUPABASE_URL` 与 anon key 连接 Supabase；服务端操作使用 Service Role Key。
- 确认 Supabase 项目的 RLS 策略已启用（普通用户不能修改后台业务数据），并确认 Cloudflare 出口 IP 未被 Supabase 限制。
- 五链 API Key 只放服务端环境变量，通过服务端 Adapter 调用，不经过浏览器。

### 7. 验证

部署完成后检查：

- [ ] `https://jb8.ai` 首页可打开，无横向溢出。
- [ ] `https://jb8.ai/api/health` 返回 `{ ok: true, chains: 5, platforms: 31, locales: 9 }`。
- [ ] `/admin` 演示提示可见（生产接通 Auth + RLS 前不得当作正式后台）。
- [ ] OAuth 未配置时 `/api/auth/google` 返回 400（不假装登录成功）。
- [ ] 语言切换、平台轨道、社区入口按验收清单检查（见 `docs/ACCEPTANCE.md`）。

## 回滚

- **代码回滚**：在 Cloudflare Pages → Deployments 中找到上一个正常部署，点击「Rollback to this deployment」（或重新部署上一个 Git 提交）。
- **环境变量回滚**：在 Settings → Environment variables 中恢复上一组值后重新部署。
- **数据库回滚**：用 Supabase 备份恢复（上线前确认备份策略）；不要直接在生产库上执行未验证的 SQL。
- 回滚后重新执行上节「验证」清单，确认健康检查与关键页面恢复正常。
