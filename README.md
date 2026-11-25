# JB8.ai — 全球 Web3 综合门户

JB8.ai 定位为全球 Web3 综合门户，整合 Web3 平台导航、多链区块链浏览器、趣站分享、资讯、社区入口、广告投放及 Affiliate 合作。目标是建设可部署、可维护、可持续运营的产品，而非只有首页视觉的静态模板。

需求依据：`~/workspace/user/files/JB8.ai_____________0_quo3.docx`（完整产品需求与设计方案）。

## 产品规模

- **31 家平台**：CEX 10 家、Chain DEX 明确列出的 9 家（第 10 个由管理员后台配置确认，不擅自补入）、Crypto Casino 11 家
- **5 条公链浏览器**：BTC、ETH、TRON、BSC、Solana，独立 API Adapter，真实链上数据
- **8 大社区入口**：Telegram、TikTok、YouTube、X、Facebook、Instagram、Threads、WhatsApp
- **9 种语言**：zh-CN、en、ja、ko、zh-TW、th、es、fr、vi（越南语）
- **广告系统**：广告位 A–E（浏览器详情右侧、首页 Banner、分类页、详情页、移动端），固定 / CPM / CPC 收费
- **Affiliate**：UTM + click_id 追踪，转化仅合作方回传时记录，不伪造佣金
- **后台**：总览、用户与登录、平台管理、社区生态、趣站资讯、广告系统、Affiliate、区块链 API、语言 SEO、权限日志、系统设置

## 技术栈

Next.js 16.4.6、React 19、TypeScript（strict）、Tailwind CSS 4、App Router；Supabase / PostgreSQL（数据与认证）；Cloudflare（DNS、CDN、WAF）。

## 快速开始

```bash
npm install
cp .env.example .env.local   # 填入真实密钥（见 .env.example 注释）
npm run dev                  # 开发服务器 http://localhost:3000
npm run build                # 生产构建
npm run start                # 生产启动
npm run lint                 # ESLint 检查
```

> 注意：本仓库未提交 `test` 脚本；测试说明见 `docs/ACCEPTANCE.md`。不要在未配置真实密钥的情况下把演示后台当作生产后台使用。

## 目录结构

```text
app/
  [locale]/            # 前端负责人：多语言前台页面（进行中）
  admin/               # 后台：总览、平台、社区、趣站、广告、Affiliate、区块链 API、用户、语言 SEO、权限日志、系统设置
  api/
    ads/               # 广告曝光 / 点击记录
    affiliate/click    # Affiliate 点击跳转（UTM + click_id）
    sites/submit       # 趣站投稿（审核后展示）
    auth/google        # Google OAuth 入口与回调
    auth/telegram      # Telegram 登录入口与回调
    health             # 健康检查
components/            # 前端负责人：共享组件
lib/
  ads.ts               # 广告类型、广告位 A–E、内存统计（真实入库点：ad_impressions / ad_clicks）
  admin.ts             # 后台菜单、角色权限矩阵、审计日志（真实入库点：admin_audit_logs）
  analytics.ts         # 服务端事件统计（真实入库点：analytics_events）
  auth/                # 认证（接 Supabase Auth 后实现）
  blockchain/          # 区块链负责人：btc / eth / tron / bsc / solana 独立 Adapter
  data/                # 数据负责人：平台、社区、趣站、资讯数据与 locales
locales/               # 9 种语言翻译（含 vi 越南语）
database/              # 数据库负责人：schema.sql、seed.sql、RLS 策略
docs/
  ADMIN_INIT.md        # 管理员初始化
  OAUTH.md             # Google / Telegram 登录配置
  ADS.md               # 广告位、收费、统计、无效点击识别
  AFFILIATE.md         # 推广链接结构、UTM、转化回传口径
  CLOUDFLARE_DEPLOY.md # Cloudflare 部署步骤
  ACCEPTANCE.md        # 对照需求书第 17 节的验收清单
public/                # 静态资源：public/platforms/ 31 个二次设计品牌牌 + public/brand/ JB8.ai 品牌资产
```

## 演示与真实数据的边界

- 后台 `/admin` 目前是**演示后台**，不做真实鉴权；生产必须接 Supabase Auth + RLS（见 `docs/ADMIN_INIT.md`）。
- 广告曝光 / 点击、Affiliate 点击目前只记服务端内存，进程重启后丢失；真实入库点已在代码注释中标注（Supabase `ad_impressions` / `ad_clicks` / `click_events`）。
- 总览页的流量、用户、收入数字在真实统计接入前一律显示为“—”，**不伪造转化与收入**；转化仅合作方回传时记录。
- OAuth 未配置时 `/api/auth/google` 与 `/api/auth/telegram` 返回 400，绝不假装登录成功。

## 部署

见 [docs/CLOUDFLARE_DEPLOY.md](docs/CLOUDFLARE_DEPLOY.md) 与根目录 `wrangler.toml`：Cloudflare Pages / Workers 部署、环境变量在 Cloudflare 控制台设置、自定义域 `jb8.ai`、WAF / CDN、回滚步骤。

## 已知限制（需用户提供）

- **平台品牌牌**：31 家平台品牌牌已直接二次设计交付（`public/platforms/*.svg`，字母标 + 文字字标 + 品牌主色，不复制官方图形商标；平台名称归各自权利人所有，见 `docs/TRADEMARK.md`）。按用户 2026-11-25 决定，无需等待官方授权 Logo 即可上线；后台 `/admin/platforms` 保留 Logo 上传字段（可选替换）。
- **密钥需用户提供**：Supabase、Etherscan / BscScan / TronGrid、Google OAuth、Telegram Bot Token 等真实密钥未包含在仓库中，见 `.env.example`。
- **Chain DEX 第 10 个**：由管理员后台配置确认，不擅自补入。
- **合作方回传**：Affiliate 注册 / 充值 / 佣金数据依赖合作方回传或报表，未回传前不记转化。
