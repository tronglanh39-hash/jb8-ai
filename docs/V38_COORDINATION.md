# JB8.ai V3.8 实施协调说明（总协调人维护）

## 依据
- 唯一依据：`docs/ULTIMATE_RECTIFICATION_PLAN_V3.8.md`（含第 9 节补充确认）+ `docs/ULTIMATE_RECTIFICATION_PLAN_V3.7.md`（V3.8 未改的部分）。
- V3.5 只作背景。预览图只作参考，不按图实施。

## 基线（2026-11-25 20:05 已核实）
- git HEAD `e0f951d`；工作区 93 个未提交文件（V3.2 产物：31 家平台 SVG 已重做、FlagIcon/Logo/loading/error/not-found、reviews API、migration-002）。
- 基线：`typecheck` 0 错误；`vitest` 44/45（唯一失败是 Cwallet SVG 未含全名，已修：SVG 文案改为 `Cwallet（1000X）`）。
- 远程 D1 `jb8-ai`：31 张表，platforms=31，categories 原有 cex/dex/casino + 脏数据 `uuu`；communities=8；articles=0（无资讯可迁移，官方置顶帖初始为空）；ad_creatives=0，ad_slots=0。
- 迁移 003 已应用到远程 D1（`database/migration-003-v38.sql`，44 条语句 ALL OK）。

## 迁移 003 新增（已在远程 D1）
- `users` 新增 `password_hash/avatar_url/bio` 列；`platform_categories` 增加 `fun-web`，删除脏分类 `uuu`。
- 新表：`community_categories/posts/comments/likes/views/reports`、`user_bans`、`ip_bans`、`platform_clicks`、`leaderboard_config`（已种单行 default）+`leaderboard_overrides`、`popup_ad`（空，未配广告）+`popup_events`、`site_texts`、`nav_items`（已种 3 项）+`page_layouts`（已种 home/apps/community）+`notifications`、`user_sessions`、`platform_rating_adjustments`。
- 评分规则：`platform_rating_adjustments` 有 `active=1` 的行即锁定手动分；否则由 `platform_reviews`（status='approved'）算平均分。**前台永不显示评分来源标识。**

## 共享库（已存在，只读复用，不改）
- `@/lib/auth`：`hashPassword/verifyPassword/sha256Hex/randomToken`、`requireAdmin`、`SESSION_COOKIE`（管理员会话）。
- `@/lib/d1`：`getDb/newId/nowIso/seedIfEmpty`；`@/lib/audit`：`writeAudit`；`app/api/admin/_lib.ts`：`guard/ok/fail/pageParams/pageResult/parseBody`。
- 用户会话：Cookie 名 `jb8-user`，值是随机 token，`user_sessions.token_hash = sha256Hex(token)`，过期吊销查 `user_sessions` 表。社区与用户中心共用此约定，各自实现，不互相 import。

## 分工与文件所有权（排他，任何人不得改别人的文件）
| 组 | 阶段 | 文件所有权 |
|---|---|---|
| A | P0-1 + P0-5 | `app/page.tsx`、`app/[locale]/layout.tsx`、`app/[locale]/page.tsx`、`app/[locale]/loading.tsx`、`error.tsx`、`not-found.tsx`、`components/Header.tsx`、`Footer.tsx`、`LogoTrack.tsx`、`CommunityBar.tsx`、`SearchBox.tsx`、`components/PriceBoard.tsx`（新）、`app/api/market/route.ts`（新）、`app/api/content/route.ts`、`lib/i18n.ts`、`lib/content.ts`、`lib/site-config.ts`（新）、`lib/data/ads.ts`、`app/globals.css`、`locales/*.json`、`app/[locale]/category/**`（301 跳转）、`app/[locale]/sites/**`（301 到 /community）、`app/sitemap.ts`、`robots.ts` |
| B | P0-2 | `app/[locale]/apps/**`、`app/[locale]/platform/**`、`app/[locale]/search/page.tsx`、`app/api/apps/**`、`app/api/leaderboard/route.ts`、`app/api/track/click/route.ts`、`app/api/admin/leaderboard/**`、`components/Leaderboard.tsx`、`lib/ratings.ts`、`lib/leaderboard.ts`、`tests/leaderboard.test.ts`、`tests/ratings.test.ts` |
| C | P0-3 | `app/[locale]/community/**`、`app/[locale]/news/**`（301 到 /community，旧文章映射官方帖）、`app/api/community/**`、`app/api/admin/community/**`、`lib/community.ts`、`tests/community.test.ts` |
| D | P0-4 | `app/[locale]/explorer/**`、`app/api/blockchain/**`、`lib/chains/**`、`app/api/admin/chains/**`（扩展）、`tests/chains.test.ts`、`docs/CHAIN_STATUS_V3.8.md` |
| E | P0-6 + P0-8 | `components/PopupAd.tsx`、`app/api/ads/popup/**`、`app/api/admin/popup/**`、`lib/popup.ts`、`app/[locale]/account/**`、`app/api/auth/email/**`、`app/api/auth/me/route.ts`、`lib/user-auth.ts`、`app/api/notifications/**`、`components/NotificationBell.tsx`（新，集成由总协调人做）、`tests/popup.test.ts`、`tests/user-auth.test.ts` |
| F | P0-7 | `app/admin/**` 全部页面、`app/api/admin/settings/**`、`app/api/admin/texts/**`、`app/api/admin/nav/**`、`app/api/admin/layouts/**`、`app/api/admin/platforms/[id]/rating/**`、`app/api/admin/dashboard/route.ts`（扩展）、`tests/admin-v38.test.ts` |

- 谁都不许动：`lib/auth.ts`、`lib/d1.ts`、`lib/audit.ts`、`app/api/admin/_lib.ts`、`database/d1-schema.sql`、migration-002/003、`package.json`、wrangler/opennext 配置、`lib/data/platforms.ts`、`public/platforms/*`、`tests/jb8.test.ts`、`tests/admin-api.test.ts`、`app/api/auth/google/*`、`app/api/auth/telegram/*`。
- 各组只在自己的文件里写代码；需要别的组配合的接口按下面“跨组契约”实现，不许直接改别人的文件。

## 跨组契约（固定，不得擅自改）
- 有效评分 `lib/ratings.ts`（B 建）：`getEffectiveRating(db, slug)` → `{ rating: number | null, reviewCount: number }`；手动锁定优先，否则 approved 评价平均（一小数）；无评价 → `null`（前台显示“暂无评分”）。前台只显示分数+星级，绝不出现来源标识。
- 点击统计 `POST /api/track/click {slug, type: 'card'|'outbound'}`（B 建）：写 `platform_clicks`，`viewer_hash=sha256Hex(ip+ua)`，`day=YYYY-MM-DD`；榜单按 `COUNT(DISTINCT viewer_hash||'|'||day)` 聚合。`GET /api/leaderboard?range=today|week|month` → `{items:[{slug,name,clicks}], updatedAt}` 或 `{items:[]}`（无数据不编造）。
- 榜单后台 `GET/POST /api/admin/leaderboard/config`、`GET/POST/DELETE /api/admin/leaderboard/overrides`（B 建，F 用）。
- 社区公开 API（C 建）：`GET /api/community/posts?category&sort&page`、`GET /api/community/posts/[id]`、`POST /api/community/posts`（需登录）、`POST /api/community/posts/[id]/like`、`GET/POST /api/community/posts/[id]/comments`、`GET /api/community/search?q`、`GET /api/community/official`。后台 API（C 建，F 用）：`GET /api/admin/community/posts`、`POST /api/admin/community/posts/[id]/moderate {action}`、`GET/POST /api/admin/community/settings {review_mode}`、`GET/POST /api/admin/community/bans`（用户+IP）、`GET /api/admin/community/reports`。
- 弹窗后台 `GET/PUT /api/admin/popup`（E 建，F 用）：单条记录，字段见 migration-003 `popup_ad`；`enabled=1` 最多一条。公开 `GET /api/ads/popup/serve`（E 建）+ `POST /api/ads/popup/event {type}`。
- 浏览器链配置 `browser_chains` 表（D 种 20 条链数据，F 用后台页查看；未接通的链 `status='disabled'` 且不显示）。
- 站点配置读取 `lib/site-config.ts`（A 建）：`getNavItems(db, locale)`、`getHomeLayout(db)`、`getSiteText(db, page, key, locale)`、`getSetting(db, key)`；各组只读调用，不改实现。
- 管理后台写接口一律 `requireAdmin(权限)` + `writeAudit`，信封 `{ok:true,data}` / `{ok:false,error:{code,message}}`。

## 硬性规则
- 语言只按浏览器语言判定（`Accept-Language` / `navigator.language`），不用 IP；`zh-TW/zh-HK/zh-MO`→`zh-TW`；手动切换（localStorage `jb8-locale` + Cookie）永远优先。
- 不编造任何数据；无报价显示“暂无报价”；无真实广告时广告位直接隐藏；榜单无数据显“暂无数据”。
- 浏览器只读查询，不做转账/钱包连接；接不通的链不支持、不显示。
- 密钥只存服务端 Secret；绝不在前端、代码、日志里出现；不让用户在聊天里贴 Token。
- 绝不用 `wrangler login`、不碰 Vercel、不自己部署、不提交 git。D1 写操作只许 D 组写 `browser_chains`、A 组删种子广告（先查后删）；其他组不写远程 D1。
- 每组完工自查：`npx tsc --noEmit`（只读）+ `npx eslint <自己文件>` + 自己的 vitest 文件；不跑全量 `next build`（并行会冲突，集成时由总协调人跑）。

## 汇报格式（每组完工必须给）
改了哪些文件、数据库操作、跑了哪些测试及结果、未完成/有风险的项、给总协调人的集成注意事项、回滚方法。
