# 验收清单（对照需求书第 17 节 + 用户补充决定）

逐项对照需求书第 17 节「最终验收清单」及 2026-11-25 两次补充决定
（DEX 第 10 家 Aster 已确认；语言 9 种含越南语；平台商标直接二次设计，无需等待授权）。
状态：✅ 已完成、🔶 部分完成（需用户提供真实密钥/合作方数据后接通）。

> 本文件由总协调工程师在集成验收后更新，取代此前各分工负责人写的中间版本。

## 清单

| # | 需求书第 17 节验收项 | 状态 | 说明 / 对应文件或路由 |
| - | ------------------- | ---- | -------------------- |
| 1 | 首页排版清晰，内容不过度集中；登录入口只在独立登录/注册页 | ✅ 已完成 | 首页 `app/[locale]/page.tsx`（主视觉 + 搜索 + 三条轨道 + 精选 + 广告 B + 社区）；登录只在 `app/[locale]/login/page.tsx`，见截图 `docs/screenshots/home-desktop.png` |
| 2 | 31 家用户明确提供的平台全部保留；DEX 第 10 家 Aster 已确认 | ✅ 已完成 | 31 家真实平台（CEX 10、DEX 10 含 Aster、Casino 11），`lib/data/platforms.ts`、`database/seed.sql`、`app/admin/platforms/page.tsx`；Aster 官网 https://www.asterdex.com 已核验 |
| 3 | 三条 Logo 轨道可循环、可点击、手机端可滑动 | ✅ 已完成 | `components/LogoTrack.tsx`：三条独立轨道、循环、点击进详情、悬停放大暂停、移动端滑动、`prefers-reduced-motion`；轨道引用二次设计品牌牌 `public/platforms/*.svg` |
| 4 | 底部八个社区图标可点亮、可跳转，链接由后台配置 | ✅ 已完成 | `components/CommunityBar.tsx` + `components/Footer.tsx`：点亮切换，未配置链接显示“未开通”；链接来自 `community_links` 表，见 `app/admin/communities/page.tsx` |
| 5 | BTC、ETH、TRON、BSC、Solana 五链查询接入真实数据 | ✅ 已完成 | `lib/blockchain/{btc,eth,tron,bsc,solana}.ts` 独立 Adapter；`scripts/verify-chains.mjs` 实测 5/5 通过（见 `docs/CHAIN_VERIFY.json` 与 `docs/TEST_REPORT.md`）；结果页标注来源与更新时间 |
| 6 | 浏览器地址详情右侧广告位存在，其他广告位可后台动态配置 | ✅ 已完成 | 广告位 A 在 `app/[locale]/explorer/result/page.tsx` 用真实 `<AdSlot slot="A" />`（Etherscan 风格右侧栏）；B–E 见 `lib/data/ads.ts` 与 `app/admin/ads/page.tsx`；无广告隐藏容器 |
| 7 | 广告曝光、点击、CTR 和收费记录有真实数据链路，不伪造收入 | ✅ 已完成（链路）/ 🔶 入库待 Supabase | 链路：`POST /api/ads/impression`、`/api/ads/click`（当前内存占位，接 Supabase 后写入 `ad_impressions` / `ad_clicks`）；CTR 仅由真实记录算出；后台收入卡片明确标注演示数据，不伪造收入 |
| 8 | Affiliate 点击与合作方真实转化分开统计 | ✅ 已完成 | `GET /api/affiliate/click`（UTM + click_id，内存占位，接 Supabase 后写入 `click_events`）；转化仅合作方回传时记录，见 `docs/AFFILIATE.md` |
| 9 | 趣站投稿必须审核；外链有安全提示 | ✅ 已完成 | 投稿 `POST /api/sites/submit` 返回 `status: "pending_review"`，拒绝 `javascript:`；详情页有外链安全提示；审核队列见 `app/admin/sites/page.tsx` |
| 10 | Google / TG 登录真实授权；九种语言覆盖全站关键页面 | ✅ 已完成（入口）/ 🔶 回调待 Supabase Auth | OAuth 入口已建（未配置返回 400，绝不假装登录成功；已配置重定向真实授权地址），回调待接 Supabase Auth；9 种语言（zh-CN、en、ja、ko、zh-TW、th、es、fr、vi）字典齐全，`app/[locale]` 路由、hreflang、sitemap 均按 9 语言生成，见 `docs/I18N.md` |
| 11 | 后台角色权限、RLS、操作日志有效；无钱包地址监控功能 | ✅ 已完成（代码与 SQL）/ 🔶 生效待 Supabase 接通 | 角色权限矩阵与审计日志见 `lib/admin.ts`、`app/admin/audit/page.tsx`；RLS 策略在 `database/schema.sql`（公开只读、后台表仅 service_role）；本项目不含钱包地址监控功能 |
| 12 | PC / 手机无横向溢出，广告和交易数据不互相遮挡 | ✅ 已完成 | 全局 `overflow-x: hidden`、卡片 `min-w-0`；移动端截图 `docs/screenshots/home-mobile.png` 与 `explorer-mobile.png` 验证无横向溢出；广告位 A 为右侧栏，不遮挡数据 |
| 13 | 完成 TypeScript、Lint、生产构建、核心交互、权限和 API 测试 | ✅ 已完成 | `npm run typecheck` / `npm run lint` / `npm run build`（532 页）/ `npm test`（28 项）全部通过；五链真实验证 5/5；结果见 `docs/TEST_REPORT.md` |
| 14 | 交付源码、SQL、RLS、`.env.example`、配置说明、部署文档、测试报告和页面截图 | ✅ 已完成 | 源码 `~/workspace/jb8-ai`；`database/schema.sql`、`seed.sql`、`RLS.md`；`.env.example`；`docs/` 全部配置文档；`docs/TEST_REPORT.md`；截图 `docs/screenshots/`；`wrangler.toml` 已补 |
| 15 | 商标：31 家平台品牌牌直接二次设计交付（用户 2026-11-25 决定） | ✅ 已完成 | 31 个 SVG（`public/platforms/*.svg`，字母标 + 文字字标 + 品牌主色，统一 480×160）+ 品牌牌总览 `docs/BRAND_CARDS.md` + 前台 `/{locale}/brand`；核验表 `docs/TRADEMARK.md`；品牌指南 `docs/BRAND.md`；JB8.ai 自有品牌 `public/brand/`（横版/图标/Favicon/深浅版） |

## 未完成项（需用户提供真实密钥/合作方数据后接通，非代码缺失）

| 未完成项 | 说明 |
| -------- | ---- |
| 真实 OAuth 密钥 | Google Client ID / Secret、Telegram Bot Token / Bot ID（见 `docs/OAUTH.md`） |
| Etherscan / BscScan / TronGrid Key | `ETHERSCAN_API_KEY`、`BSCSCAN_API_KEY`、`TRONGRID_API_KEY` 及各链 RPC 地址（见 `.env.example`；无 key 时公开 RPC 降级可用，EVM 地址交易列表会标注不支持） |
| 合作方回传 | Affiliate 注册 / 充值 / 佣金数据依赖合作方回传或报表，未回传前不记转化 |
| 真实推广链接 | 各平台的真实 Affiliate 推广链接（当前为官方首页 + UTM 占位，见 `docs/AFFILIATE.md`） |
| 官方社区链接 | 8 大社区的官方账号链接（后台显示为“未开通”，由用户在后台填入） |
| Supabase 项目与管理员密码 | Supabase 项目创建、导入 SQL、首个管理员强密码（见 `docs/ADMIN_INIT.md`）；接通后内存占位统计改为真实入库 |
| 官方 Logo（可选，非必需） | 31 家平台品牌牌已直接二次设计交付，可直接上线；如想换官方授权 Logo，后台 `/admin/platforms` 有上传字段（可选替换），见 `docs/TRADEMARK.md` |
