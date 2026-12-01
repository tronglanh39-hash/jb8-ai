# JB8.ai 前后台对应盘点（A 组，2026-11-28）

> 盘点员：A 组（只盘点，不改代码、不动数据库、不部署）。基准：工作区 `~/workspace/jb8-ai` 未提交工作树（HEAD `e0f951d`，含 2026-11-28 清理轮改动）、线上版本 `8a1091bf`（平台 44 家 + Fun Web 8 站）。
> 方法：逐文件读前台渲染代码（`app/[locale]/**`、`components/**`、`lib/**`）核对数据来源，再核对后台入口（`app/admin/**`、`app/api/admin/**`）与写接口的缓存失效；线上只读接口抽查。
> 线上抽查（2026-11-28 02:5x，curl）：`/api/health` 200 `{"ok":true,"chains":21,"platforms":44,"locales":9}`；`/api/market` 200（BTC/ETH/SOL 实时价）；`/api/apps/platforms?category=fun-web` 200（MissAV 等 8 站，`hasAffiliate:false`）。
> 本文档是对 `docs/FRONTEND_BACKEND_MAP.md`（E 组 2026-11-26/27）的重新逐项核对，不是复制：凡与该表结论不同的地方，均以本次代码实测为准，并在备注中说明。
>
> 状态：✅ 已接通（后台改完前台生效） · ⚠️ 部分接通（有缺口，见缺口清单） · ❌ 未接通（后台改了前台不动，或前台无后台入口） · 🔒 按设计不可改（真实数据/上游数据，禁止手动改）。
> 生效机制（通用）：后台写接口成功后调 `revalidateHome()` / `revalidatePlatform()`（`app/api/admin/_lib.ts`）主动失效各语言首页/详情页缓存，下一请求即生效；首页与详情页另有 `revalidate = 60` 兜底；分类页、社区页、浏览器页为 `force-dynamic`，即时生效。

## 1. 首页

| # | 前台显示项 | 数据来源 | 后台入口 | 状态 | 备注 |
|---|---|---|---|---|---|
| H1 | 链上搜索框（地址/交易哈希/区块/合约） | `components/SearchBox.tsx`：像链上查询进 `/explorer/result`，否则进 `/search`；占位文案 `site_texts home:search_placeholder` 覆盖词典 | 内容编辑 → 全站文案 `/admin/content`（home 页） | ✅ | 路由分流逻辑写死在代码中，属功能逻辑而非内容 |
| H2 | Hero 副标题 | `site_texts home:hero_subtitle` 覆盖 `locales hero.subtitle` | 内容编辑 → 全站文案（home） | ✅ | |
| H3 | 首页入口卡片（趣社区 / Web3 App）文案 | 只走词典 `home.entryFun/entryFunDesc/entryApps/entryAppsDesc`，未接 `site_texts`（无 `ov()`） | 无直接入口；改词典文件 `locales/*.json` | ⚠️ | 见 N05；与 H2 已接 `ov()` 的做法不一致 |
| H4 | Partners 轮播（平台名、Logo、品牌色、顺序、上下线） | D1 `platforms`（`featured` + `sort_order` + `active`，`lib/content.ts getHomeData`） | 平台管理 `/admin/platforms` | ✅ | |
| H5 | 轮播分类范围（只放 CEX/DEX/Casino 44 家，Fun Web 排除） | `system_settings.home_carousel_categories`（默认 `["cex","dex","casino"]`，`lib/site-config.ts getHomeCarouselCategories`） | 内容编辑 `/admin/content`「首页范围」卡（HomeScopeCard）+ `POST /api/admin/settings` 校验 + 审计 + `revalidateHome` | ✅ | 空列表时 `LogoTrack` 返回 null，不留空区 |
| H6 | 轮播副标题“44 家合作平台” | 只走词典 `home.partnersSub`（`locales/zh-CN.json` 写死“44 家合作平台，点击查看详情”），未接 `site_texts`，数字不跟随平台数/轮播范围 | 无直接入口；改词典文件 | ⚠️ | 见 N04；平台增减或轮播范围改动后副标题数字会失真 |
| H7 | 行情板币种清单与刷新间隔（默认 BTC/ETH/SOL/TRX/BNB/TON，30s） | `system_settings market_coins_default / market_coins_expanded / market_refresh_seconds`（`lib/market.ts getMarketConfig`） | 系统设置 `/admin/settings`「市场行情」区 | ✅ | 未配/损坏回内置默认 |
| H8 | 行情板标题与加载文案 | `site_texts home:prices_title`、`common:loading` | 内容编辑 → 全站文案（home/common） | ✅ | |
| H9 | 行情板实时价格/涨跌/成交量 | `/api/market` → CoinGecko 首选，CoinPaprika→Kraken→CoinLore→Binance 兜底（`lib/market.ts`）；API Key 在服务端环境变量 | 无后台入口（数据源与 Key 用户自理） | 🔒 | 上游真实数据，不可手动改；无报价时显示“暂无报价” |
| H10 | 奖励精选区内容（标题/正文/条款/徽章/更新时间/免责） | D1 `platform_rewards` 已发布行（`lib/rewards.ts getFeaturedRewards`，每区 6 条），无有效奖励整区隐藏 | 奖励与平台内容 `/admin/platforms/rewards` | ✅ | |
| H11 | 奖励精选分类范围（只放博彩与交易所奖励，Fun Web 不进精选） | `system_settings.home_featured_reward_categories`（默认 `["cex","dex","casino"]`），与轮播范围分开配置 | 内容编辑 `/admin/content`「首页范围」卡 | ✅ | Fun Web 奖励仍在各自详情页展示 |
| H12 | 奖励精选区标题 | 只走词典 `home.rewardsTitle`（`lib/apps-strings.ts getHomeRewardsStrings`），未接 `site_texts` | 无直接入口；改词典文件 | ⚠️ | 见 N05 |
| H13 | 首页模块顺序与显隐（搜索/Partners/价格/奖励/官方/社区） | D1 `page_layouts`（home 行 modules 数组；`lib/site-config.ts getHomeLayout`），默认 `["search","partners","prices","rewards","official","community"]`（价格在奖励之上，migration-020） | 内容编辑 → 排布编辑 `/admin/content`（layouts 标签：上移/下移、隐藏/恢复、草稿/发布/回滚） | ✅ | |
| H14 | 三大分类区块（Crypto CEX / Chain DEX / Crypto Casino / Fun Web 四卡片） | 已移除：`app/[locale]/page.tsx` 的 `CategoriesSection` 整段删除，`DEFAULT_HOME_LAYOUT` 无 `categories`，`getHomeLayout` 只保留已知模块名，D1 旧排布残留 `categories` 会被丢弃（非 CSS 隐藏） | 不适用（按用户 2026-11-28 02:00 决定移除，migration-025） | ✅ | 确认首页不在；分类入口只剩导航与 `/apps` |
| H15 | 官方置顶帖（Featured Updates） | `community_posts official=1` 已发布（按当前语言取，无当前语言行且无 en 回退时整区隐藏） | 趣社区管理 `/admin/community`（设为官方/取消官方、首页置顶） | ✅ | 空状态文案 `site_texts home:empty`；但词典 `home.officialEmpty` 中文行含乱码，见 N11 |
| H16 | 社区栏（Telegram、YouTube、X、WhatsApp、Threads 五家） | D1 `communities`（仅 `url` 已配且 `enabled` 的入口渲染；TikTok 已禁用不渲染） | 社区生态 `/admin/communities`（链接、图标、排序、启用） | ✅ | 接线已通；数据层面 YouTube/X/WhatsApp/Threads 仍为占位链接，待用户自行替换真实链接（见 MEMORY 2026-11-28 清理轮），Telegram 为真实链接 |
| H17 | 页脚（品牌介绍、版权、风险提示、法律链接、品牌总览入口） | `site_texts footer:*` 11 键（tagline/legal/brand/rights/legal_*）覆盖词典；法律链接指向 `/[locale]/legal/*` | 内容编辑 → 全站文案（footer 页） | ✅ | 法律页 slug 清单本身为代码常量，见 S10 |
| H18 | 广告位 B（首页通栏）、E（仅移动端） | `ad_slots` + `ad_campaigns`（active + 时间窗 + 语言/设备定向）关联已审核 `ad_creatives`；无有效投放整区隐藏 | 广告系统 `/admin/ads`（广告位/素材/活动/排期/报表） | ✅ | E 位外层 `md:hidden` 写死为移动端限定，属设计；测试广告 6 活动 A–E + 社区横幅 + 弹窗在库，6 个月有效期，创意标“测试广告 TEST AD” |

## 2. 分类页与 Web3 App 总览

| # | 前台显示项 | 数据来源 | 后台入口 | 状态 | 备注 |
|---|---|---|---|---|---|
| C1 | 总览四分类卡片名称与描述 | 显示时 `categoryLabel/categoryDescription`（`lib/apps-strings.ts`）**优先读词典 `category/categoryDesc`**，D1 `platform_categories` 仅作未知分类回退 | 平台管理 `/admin/platforms` 内分类区（`GET/POST/PATCH/DELETE /api/admin/platform-categories`）+ 词典文件 | ⚠️ | 见 N03：后台改名/改描述对 cex/dex/casino/fun-web 四个已知分类前台不动 |
| C2 | 总览/分类页分类计数（如“共 N 个平台”） | 实时 SQL `COUNT(*) FROM platforms WHERE category = slug AND active = 1 AND deleted_at IS NULL`（`app/[locale]/apps/page.tsx`） | 平台管理（上下线/删除即改计数） | ✅ | |
| C3 | 排序：评分 / 热度（点击）/ 最新 / 名称（`?sort=`，默认 rating） | D1 实时字段：有效评分、去重点击、创建时间/`sort_order`；`?sort=` 进 URL 可分享 | 无后台开关（排序选项为固定功能逻辑） | ✅ | 评分排序以有效评分→评价数→`sort_order`；最新排序无创建时间时退回 `sort_order` |
| C4 | 分类内搜索（`?q=`） | `lib/search.ts` 模糊匹配（平台名/简介/标签） | 无后台入口（匹配规则见 S4/N12） | ✅ | 功能正常；规则不可配见 N12 |
| C5 | 标签筛选（`?tag=<slug>`，与 sort/sub/q 可叠加） | D1 `tags` + `tag_translations` + `platform_tags`（`lib/tags.ts`） | 标签管理 `/admin/tags`（九语言名、排序、启用、使用计数）+ 平台管理行内「标签」入口 | ✅ | 未知标签视为未筛选 |
| C6 | Fun Web 子类目筛选（`?sub=<slug>`） | D1 `fun_web_subcategories` + `fun_web_subcategory_translations` + `platform_subcategory`（migration-019） | 平台管理「Fun Web 子类目」专区 + 平台编辑表单归属勾选 + `/api/admin/fun-web-subcategories` | ✅ | |
| C7 | Fun Web 按子类目分组 + 影视 Coming Soon | 同 C6；无筛选时按子类目 `sort_order` 分组，空子类目（影视，0 站）显示 Coming Soon 占位，不塞假站 | 同 C6 | ✅ | 影视为空按设计；用户后续在后台添加站点后自动消失 |
| C8 | 平台卡片（名、简介、Logo、分类、评分、标签、18+ 徽章、浏览/点击） | D1 `platforms` + `platform_translations` + `platform_tags` + `display_overrides`（手动展示数覆盖） | 平台管理 `/admin/platforms` + 标签管理 + 数据调整 `/admin/display-overrides` | ✅ | |
| C9 | 卡片点击量 / 热度 | `platform_clicks` 真实去重点击（同一浏览者每天每平台计 1 次） | 无手动改入口 | 🔒 | 广告/Affiliate 点击数据按设计不可手动改 |
| C10 | 右侧点击榜单（总览页与分类页均有；数量、范围、排序、置顶/隐藏/排除） | `platform_clicks` + `leaderboard_config` + `leaderboard_overrides`（`lib/leaderboard.ts`） | 点击榜单 `/admin/leaderboard`（开关、数量、范围、排序、位置、置顶/隐藏/排除、按范围重置） | ✅ | |
| C11 | 榜单行点击跳转 | 行链接到对应平台详情页（卡片/详情页） | 同 C10 | ✅ | 用户 2026-11-25 20:01 确认行为 |
| C12 | 分类页广告位 C | `ad_slots`（slot C）+ 活动/素材，同 H18 | 广告系统 `/admin/ads` | ✅ | |
| C13 | 分类页空状态（无平台 / 无匹配 / 标签无结果） | 实时查询结果为空时渲染本地化空状态（词典 `apps.noPlatforms/noMatch/noTagMatch`） | 平台管理（上架平台后自动消失） | ✅ | |
| C14 | Fun Web 卡片与详情页子类目 chip（紫色独立 chip，与标签互不干扰） | D1 `platform_subcategory`（`app/[locale]/apps/[category]/page.tsx`、`platform/[slug]/page.tsx`） | 同 C6 | ✅ | |
| C15 | 分类上下线（总览是否出现该分类） | D1 `platform_categories.active`（总览 SQL 只取 `active = 1`） | 平台管理内分类区（启用/停用切换） | ✅ | |
| C16 | 新增分类的前台名称 | 新 slug 无词典 `category.<slug>` 行时，`categoryLabel` 回退参数在总览页传 `""`，名称可能为空 | 平台管理可新增分类行；但名称展示须同步补词典 | ⚠️ | 见 N03：新增分类需“后台建行 + 词典补名”两步，单改后台不够 |

## 3. 平台详情页

| # | 前台显示项 | 数据来源 | 后台入口 | 状态 | 备注 |
|---|---|---|---|---|---|
| P1 | 品牌头（Logo、名称、分类、一句话介绍、品牌色） | D1 `platforms` + `platform_translations`（当前语言→en 回退） | 平台管理 `/admin/platforms`（基础字段 + 翻译面板九语言） | ✅ | |
| P2 | Logo（三来源：官方 / 二次设计 / 用户提供）与回滚 | `platforms.logo_path` + `logo_kind` + `logo_source` + `logo_path_prev`（migration-013/015） | 平台管理 Logo 块（地址 + 预览 + 来源切换 + 回滚）+ `POST /api/admin/platforms/[id]/logo-rollback` | ✅ | 无文件直传（无 R2/上传接口），只换地址，与主 Logo 方式一致 |
| P3 | 平台简介九语言 | `platform_translations` 已发布行优先，`lib/platform-i18n.ts` 代码表只作回退 | 平台管理 → 翻译面板（`PUT /api/admin/platforms/[id]/translations`） | ✅ | |
| P4 | 官方 / 推广 / 备用链接（编辑字段） | D1 `platforms.official_url / affiliate_url / backup_url` | 平台管理编辑表单 | ✅ | 官网可留空（ESLive 口径：未核实不编造链接） |
| P5 | 「前往平台」主按钮 + 「官方网站」双按钮 | 有真实 Affiliate 时主按钮走 `/api/affiliate/click?slug=…`（带 `rel sponsored`，`TrackOutbound` 计点击）；官方网站按钮直达官网 | 平台管理（推广链接字段） | ✅ | |
| P6 | 无 Affiliate 时官方兜底（主按钮直接链官网，不标 sponsored，不走推广统计；两者皆无不渲染按钮） | `lib/link-fallback.ts` + 详情页条件渲染（`app/[locale]/platform/[slug]/page.tsx` 2026-11-28 兜底逻辑）；点击 307 → 官方 URL，`x-jb8-link-kind: official` | 平台管理（留空 `affiliate_url` 即兜底） | ✅ | 线上抽查 missav 点击 307 → missav.ws（见 MEMORY 清理轮）；52/52 官方 URL 齐全 |
| P7 | 奖励卡（标题、文案、条款、按钮、徽章、免责小字，按语言） | D1 `platform_rewards`（当前语言→en 回退并标注） | 奖励与平台内容 `/admin/platforms/rewards` | ✅ | |
| P8 | 奖励可追溯字段（来源 URL、核验日期、核验人、五态、最后核验时间） | `platform_rewards.source_url / verified_at / verified_by / status`（migration-011）；前台显示来源链接与“最后核验时间” | 同 P7（非草稿须三项齐全，来源须 HTTPS，日期须 YYYY-MM-DD，服务端校验） | ✅ | 6 家待核实平台（KuCoin/TokenPocket 等）显示“待核实”，属内容进度 |
| P9 | 交易所奖励口径：只展示面向用户的欢迎奖励，不展示返佣/佣金分成 | `platform_rewards` 内容改写（migration-027，2026-11-28：251 行重写，0 返佣行残留，含简介 170 + FAQ Q1 81 ×9 语言）；前台无服务端关键词拦截 | 同 P7；选中 CEX/DEX 时奖励区顶部有口径提示，占位文案为用户向示例 | ✅ | 口径靠内容改写 + 表单提示执行（“手续费折扣”等合法文案含敏感词，拦截会误伤，故不做服务端拦截） |
| P10 | 参与条件 / 操作指引 / 风险披露三区（按语言） | D1 `platform_detail_sections` 已发布行优先于类别模板/平台覆盖（`lib/detail-sections.ts`）；无行无模板时该区不渲染 | 平台管理行内「详情三区」按钮（九语言 × 三区，标题/正文/排序/状态）+ `/api/admin/platforms/[id]/detail-sections` | ✅ | |
| P11 | FAQ（按语言） | D1 `platform_faqs`（当前语言→en 回退） | 同 P7（奖励与平台内容页 FAQ 区） | ✅ | |
| P12 | FAQ Q2 披露句「本页包含联盟佣金链接，但不影响平台的独立客观排名」 | D1 `platform_faqs` Q2 行（28 平台 ×9 语言 = 252 行，种子文件 `database/seed-platform-faqs.sql` 含该句 31 处引用） | 同 P7（FAQ 行可编辑） | ⚠️ | 只记录现状，不改：该句是全站 Affiliate 合规披露还是平台返佣残留，用户尚未定夺去留（见 MEMORY 清理轮 OPEN DECISION），见 N08 |
| P13 | 综合评分与星级分布（默认 10 人 5 星） | `platform_reviews` 仅 approved 计入 + `platforms.default_rating`（默认 5.0）+ `default_review_count`（默认 10，migration-017）；无有效评价时 10 条全 5 星；手动锁定分优先（`lib/ratings.ts`） | 平台管理评分面板（默认评分 + 默认评价数，原因必填，记审计）+ `GET/POST /api/admin/platforms/[id]/rating` | ✅ | 用户 2026-11-27 23:28 明确覆盖“评价数须真实”旧规则：默认 10 条全 5 星直至真实评价接管 |
| P14 | 用户评价列表与官方回复 | `platform_reviews`（approved 才展示）+ `platform_review_replies` | 评价审核 `/admin/reviews`（通过/驳回须填原因、官方回复、举报处理） | ✅ | 前台不显示“已调整”标识（V3.8 决定，审计日志可见） |
| P15 | 评价提交（昵称评分）、有用、回复、举报 | `platform_reviews` + `/api/platform-reviews/*`（helpful/reply/report/user-reply） | 评价审核 `/admin/reviews`（举报处理） | ✅ | 提交后待审核才展示 |
| P16 | 关联平台（同分类其他平台） | D1 同 `category` 平台（`getPlatforms(locale, platform.category)`） | 平台管理（改分类即改关联范围） | ✅ | |
| P17 | 详情页标签 chip | `platform_tags` + `tag_translations` | 标签管理 + 平台管理行内「标签」入口 | ✅ | |
| P18 | 18+ 徽章与成人合规区（仅成人站） | `platforms.is_adult`（migration-015；5 家成人视频站 =1） | 平台管理编辑表单「成人内容（18+）」开关 | ✅ | |
| P19 | 体育直播合规提示（ESLive，不加 18+） | `is_adult=0` 的 fun-web 站走体育直播提示分支 | 同 P18（`is_adult` 可调） | ✅ | ESLive 奖励为用户提供试用信息（验证邮箱 1 小时 / 验证 Telegram 12 小时），`status='pending_verification'`，官网 https://yeslive.st/vip/ 已核实填入 |
| P20 | 平台公告区 | 后台 `platform_announcements` 有 CRUD，但详情页明确不渲染（代码注释“保留供后续公告流复用，不在详情页渲染”） | 奖励与平台内容页可增删改，但前台看不到 | ❌ | 见 N06（G4 未决，待用户/总协调人定夺：恢复公告流或后台隐藏该编辑） |
| P21 | 平台展示数据（浏览/点击等手动覆盖） | 自动统计，手动值锁定时用 `display_overrides` 覆盖 | 数据调整 `/admin/display-overrides`（改回自动）+ 平台管理「数据」按钮 | ✅ | 广告/Affiliate 点击、转化、结算金额明确排除在外（只认真实回传） |
| P22 | 详情页右侧广告位 D（Etherscan 风格右栏广告） | `ad_slots`（slot D）+ 活动/素材，同 H18 | 广告系统 `/admin/ads` | ✅ | 无投放时隐藏 |

## 4. 趣社区

| # | 前台显示项 | 数据来源 | 后台入口 | 状态 | 备注 |
|---|---|---|---|---|---|
| F1 | 帖子列表（标题、分类、作者、浏览/点赞/评论数） | `community_posts` 已发布 + `community_comments` 计数（`lib/community.ts listPublishedPosts`） | 趣社区管理 `/admin/community`（审核、隐藏/恢复、置顶、设为官方、数据调整、删除软删除） | ✅ | 列表页 `force-dynamic` |
| F2 | 分类导航（首页推荐/日常生活/自由集市/羊毛分享） | D1 `community_categories` 表（仅启用分类进导航；表空回退内置常量） | 趣社区管理 → 分类管理（增删改名、排序、显隐，中英文名；home 不可删、有帖分类不可删） | ✅ | 发帖表单、详情页分类名、校验均按表渲染 |
| F3 | 排序：最新 / 热门（`?sort=latest|hot`） | D1 帖子时间/热度字段 | 无后台开关（固定两种排序） | ✅ | 功能逻辑，非内容 |
| F4 | 站内搜索（帖子标题/正文，`?q=`） | `/api/community/search`（`?limit=` 1–50）+ Google CSE 补充（`community_settings.google_cse_id`） | 趣社区管理（CSE ID 保存）+ 系统设置（搜索上限，见 S3） | ✅ | 新帖仅靠站内搜索可找到（Google  alone 找不到新帖，已补即时搜索） |
| F5 | 标签筛选（`?tag=`） | 帖子标签字段（列表页 `tag` 参数） | 趣社区管理（帖子编辑可改标签） | ✅ | |
| F6 | 分页（`?page=`，每页 20） | D1 分页查询（`limit 20, offset (page-1)*20`） | 无后台入口（每页条数写死） | ✅ | 功能逻辑；条数不可配，未列为缺口（未见用户要求） |
| F7 | 官方置顶区（列表页顶部） | `community_posts official=1`（`listOfficialPosts`，5 条） | 趣社区管理（设为官方/取消官方） | ✅ | 与首页官方区同源 |
| F8 | 置顶横幅广告（标题、文案、图片、链接、时间窗、语言；详情页是否显示） | 广告位 `COMMUNITY_BANNER` 下 active 活动 + 已审核素材（`lib/community.ts getCommunityBanner`，与广告位同口径）；详情页显示由 `community_settings.banner_show_detail` 控制 | 广告系统 `/admin/ads`（素材/活动）+ 趣社区管理（仅详情页显示开关）；旧 `community_settings.banner_*` 内容字段已停用 | ✅ | 无有效投放隐藏 |
| F9 | 帖子详情（正文、作者等级徽章、点赞/收藏/关注、浏览/评论/收藏数） | `community_posts` + `user_levels` + `getUserPostFlags`；展示数可被 `display_overrides` 覆盖 | 趣社区管理（帖子审核/数据调整）+ 等级管理 | ✅ | 作者行显示 `V{level} {name} {badge}` |
| F10 | 评论区（发表、回复、有用、举报、官方回复） | `community_comments` + `/api/community/posts/[id]/comments/*` | 趣社区管理（举报处理、评论管理） | ✅ | 评论须审核/屏蔽词校验 |
| F11 | 发帖（标题、正文、分类、标签、图片链接） | `POST /api/community/posts`；分类按 `community_categories` 表渲染；图片张数上限按等级，服务端提示 | 趣社区管理（审核模式、屏蔽词；发帖校验） | ✅ | 发帖时记录语言；先发后审默认，可后台切先审后发 |
| F12 | 审核模式（先发后审/先审后发）、屏蔽词、CSE | `community_settings.review_mode / blocked_words / google_cse_id` | 趣社区管理 → 帖子审核（模式切换二次确认、屏蔽词保存、CSE ID 保存） | ✅ | V5+ 用户先审后发模式下仍免审（但屏蔽词硬拦截 + 举报仍适用） |
| F13 | 积分（签到、发帖、评论、被赞、被收藏、推荐、扣分、每日上限、防刷） | `points_config` + `user_points` 明细（`lib/community.ts awardPoints`） | 趣社区管理 → 积分管理（规则配置、手动加减分须填原因、明细导出 CSV） | ✅ | 手动调整须填原因并记审计、通知用户 |
| F14 | 等级 V1–V10（阈值、名称、徽章、权益 JSON；V5+ 免审） | `level_config` + `user_levels`（手动锁定可解除） | 趣社区管理 → 等级管理 | ✅ | 违规可降级；自动提升写通知 |
| F15 | 签到（连续天数奖励、补签） | `checkins` + `points_config`（`/api/community/checkin`，`CheckinCard` 显示连续天数与下次奖励） | 趣社区管理 → 积分管理（签到规则） | ✅ | 前台签到入口在社区列表页 `CheckinCard`；用户中心无签到区，见 N02 |
| F16 | 封禁（用户主、IP 辅，只封写操作；原因、期限、审计、解封） | `users` + `user_bans` / `ip_bans`（IP 只存哈希） | 趣社区管理 → 社区用户/封禁记录；用户与登录 `/admin/users`（只读镜像） | ✅ | 封禁/解封均写通知 |
| F17 | 举报（帖子/评论举报处理） | `community_reports` + `/api/admin/community/reports/[id]/resolve` | 趣社区管理 → 举报处理（成立/驳回须填原因、记审计、通知作者） | ✅ | |
| F18 | 管理动作通知用户（审核/封禁/积分/等级/举报结果） | `notifyUser` 写 `notifications` 表；用户端铃铛轮询 `/api/notifications/unread`；后台 `/admin/notifications` 只读核查送达 | 趣社区管理各动作自动触发；后台通知页只读 | ⚠️ | 送达链路真实（G10 已核查），但通知标题/正文目前只写中文，未按用户语言本地化；后台无代发/群发入口，见 N09 |

## 5. 区块链浏览器

| # | 前台显示项 | 数据来源 | 后台入口 | 状态 | 备注 |
|---|---|---|---|---|---|
| B1 | 21 链选择器（BTC/ETH/TRON/BNB/SOL/TON/Arbitrum/Optimism/Polygon/Base/Avalanche/Cosmos/Sui/Aptos/Near/Polkadot/LTC/DOGE/XRP/Cardano/Stellar） | `lib/chains/types.ts CHAIN_METAS`（实测 21 键）+ `browser_chains` 状态；`listEnabledChains20()` 只返回启用链 | 区块链 API `/admin/chains`（状态/超时/缓存/RPC/Key 引用名；停用二次确认） | ✅ | 命名残留：函数/类型仍称 `*20`，与 21 链实况不符，见 N11 |
| B2 | 查询：钱包地址 / 交易哈希 / 区块高度 / Token 合约地址（自动识别类型） | 各链适配器（`lib/chains/*`、`lib/blockchain/*`）；BTC  fallback Blockstream → Blockchair → blockchain.info | 区块链 API `/admin/chains`（链启用/停用、超时、缓存）；数据源 Key 在服务端环境变量 | ✅ | 404/400 不触发 fallback；TRON 交易总数暂不可用（需 Key），结果页明示 |
| B3 | 同格式地址歧义时提示选链（ETH/BSC 等） | 前端 `chooseChainHint` + 结果页链切换 chips | 同 B1 | ✅ | |
| B4 | 钱包地址结果：链切换 chips、资产总览、每 Token 表、Token 筛选、分页交易 | 各链适配器实时数据；总估值仅在有可靠报价时显示 | 同 B1 | ✅ | |
| B5 | 交易表（发送方/接收方、数量、状态、时间） | 各链适配器实时数据 | 同 B1 | ✅ | |
| B6 | 筛选（发送方/接收方、金额上下限、状态、日期范围） | 前端按当前已加载页在内存中过滤（`filterScopeNote` 明示“筛选仅作用于当前已加载页”） | 无后台入口 | ⚠️ | 见 N15：非全量筛选，用户可能误以为筛全部交易 |
| B7 | 分页（仅展示前 3 页，最新 30 笔） | 上游返回截断 + 前端 `pageLimitNote` 明示 | 无后台入口（上限写死） | ⚠️ | 见 N15 |
| B8 | 下载 CSV | `/api/blockchain/export`（按当前查询导出） | 无后台入口 | ✅ | |
| B9 | Token 合约详情页（名称、符号、标准、合约、总供应量、持有人数） | Token 合约查询适配器（持有人数上游提供时才显示） | 同 B1 | ✅ | |
| B10 | 链上报价 / Token 价格（多源引擎） | CoinGecko / CoinPaprika / Kraken / CoinLore / Binance 按实际命中来源显示；无报价显示“暂无报价”，不编造 | 无后台入口（数据源与 Key 在服务端环境变量，用户自理） | 🔒 | |
| B11 | 停用链前台隐藏（未接通的链不出现） | `browser_chains.status=disabled` 的链不进选择器 | 区块链 API `/admin/chains`（停用即隐藏） | ✅ | |
| B12 | 浏览器提示文案与数据说明 | 词典 `explorer.*`；英文 fallback 写“Supports 20 chains.”，中文 `explorer.hint` 只列 BTC/ETH/TRON/BSC/Solana 五条 | 改词典文件（`site_texts` 未覆盖 explorer 提示键） | ⚠️ | 见 N11：与 21 链实况不符；`site_texts` TEXT_PAGES 含 explorer 页但提示键未接 `ov()` |

## 6. 搜索、登录注册、用户中心、通知

| # | 前台显示项 | 数据来源 | 后台入口 | 状态 | 备注 |
|---|---|---|---|---|---|
| S1 | 全站搜索：平台结果 | `lib/search.ts searchPlatforms`（平台名/简介/标签模糊匹配）+ D1 平台全量 | 系统设置「站内搜索」区（范围开关，见 S3） | ✅ | |
| S2 | 全站搜索：趣社区帖子结果 | `/api/community/search`（`?limit=`） | 系统设置「站内搜索」区（范围开关与上限，见 S3） | ✅ | 关闭的范围整组隐藏 |
| S3 | 搜索范围与每组上限（默认各 20 条） | `system_settings search_scope_platforms / search_scope_community / search_limit_platforms / search_limit_community`（`lib/search.ts getSearchConfig`） | 系统设置 `/admin/settings`「站内搜索」区（服务端校验 1–50） | ✅ | |
| S4 | 搜索匹配规则与排序权重（模糊评分、字段权重） | 写死在 `lib/search.ts`（纯函数，无配置读取） | 无后台入口 | ⚠️ | 见 N12（G8 残留：范围/上限已可配，权重仍须改代码） |
| S5 | 搜索页占位文案与标题 | `site_texts search:placeholder` 优先（`TEXT_PAGES` 含 search）+ 词典 `siteSearch.*` | 内容编辑 → 全站文案（search 页） | ✅ | 首页搜索框占位见 H1（`home:search_placeholder`） |
| S6 | 邮箱登录 / 注册（密码 ≥8 位含字母数字，失败 5 次限速 10 分钟） | `users` 表 + `lib/user-auth.ts`（PBKDF2）；会话 30 天 | 用户与登录 `/admin/users`（管理员增删改查、角色、启停、密码重置） | ✅ | |
| S7 | Google 登录按钮 | 按钮在 `app/[locale]/login/page.tsx:72-75` 写死 `disabled`（无 onClick、无环境变量判断）；后端 `/api/auth/google` 路由存在 | 用户与登录页经 `GET /api/admin/auth/providers` 只显示环境变量配置状态（实时读，不返回密钥） | ❌ | 见 N01：即使配好 OAuth 环境变量，前台按钮仍不可点；账号安全区文案称“Google 登录：暂不可用” |
| S8 | Telegram 登录按钮 | 同 S7（`login/page.tsx` 写死 `disabled`）；后端 `/api/auth/telegram` 路由存在 | 同 S7 | ❌ | 见 N01 |
| S9 | OAuth 账号绑定（登录页文案称“登录后在用户中心 → 账号安全中主动确认绑定”） | 无：用户中心安全区只有邮箱登录状态 + Google/Telegram“暂不可用” + 改密表单，无绑定按钮/入口 | 无 | ❌ | 见 N01：文案承诺的功能不存在；Google/Telegram 账号不会自动合并 |
| S10 | 用户中心：个人资料（昵称、头像地址、简介）、账号安全（改密） | `users` 表（`display_name/avatar_url/bio`）+ `/api/auth/email/change-password` | 用户与登录 `/admin/users`（注册用户启停、封禁记录查看） | ✅ | 头像为外链地址填写，无文件上传 |
| S11 | 用户中心：登录会话（当前/其他会话撤销、全部撤销） | `user_sessions`（`listUserSessions`，`/api/auth/email/sessions`） | 同 S10（改密与封禁会吊销全部会话） | ✅ | |
| S12 | 用户中心：我的帖子/评论/收藏/评分、浏览历史 | `community_posts/comments` + 点赞记录 + `platform_reviews` + 本地浏览历史（`getMyContent`） | 趣社区管理（帖子/评论/评价审核） | ✅ | 帖子行显示状态与浏览/点赞数 |
| S13 | 用户中心：账号注销 | `POST /api/auth/email/delete-request`：不直接删号，写审计 + 发受理通知；处理完成前账号仍可用 | 管理员在审计日志检索 `user.delete_request` 受理；`/admin/users` 未定位到注销申请受理入口 | ⚠️ | 见 N16：受理入口未在代码中确认，修复组须核实是走审计日志人工受理还是缺入口 |
| S14 | 通知铃铛（未读数、列表、全部已读）与通知偏好 | `notifications` 表（`/api/notifications`、`/unread`、`/read-all`、`/preferences`）；偏好存 Cookie | 后台通知 `/admin/notifications` 只读核查（类型/用户/未读筛选） | ✅ | |
| S15 | 通知内容多语言 | 通知标题/正文写死中文（随管理动作写入 `notifications` 表） | 无后台入口（无多语言模板、无代发/群发） | ⚠️ | 见 N09 |

## 7. 多语言与 RTL、全站（导航/页脚/品牌/法律/广告/弹窗/SEO）

| # | 前台显示项 | 数据来源 | 后台入口 | 状态 | 备注 |
|---|---|---|---|---|---|
| L1 | 顶部导航 3 项（首页 / 趣社区 / Web3 App：名称、链接、顺序、显隐、设备、登录状态） | D1 `nav_items`（`lib/site-config.ts getNavItems`；缺 label 按语言回退） | 内容编辑 → 导航编辑 `/admin/content`（nav 标签） | ✅ | |
| L2 | 语言切换器（只展示启用语言） | `system_settings.language_settings.enabled_locales`（`app/[locale]/layout.tsx` 传 `Header`；当前语言即使被停用也保留） | 内容编辑 → 品牌主题（语言自适应卡片） | ✅ | |
| L3 | 语言自适应（浏览器语言判定，不用 IP；zh-TW 得繁体） | `system_settings.language_settings`（`lib/site-config.ts getLanguageSettings`，唯一事实来源；`lib/i18n.ts` 按浏览器语言判定）+ 根路径重定向（手动选择优先 → 关自适应去默认语言 → 浏览器语言被停用去回退语言） | 同 L2 | ✅ | 旧独立键 `default_locale/fallback_locale` 已停用（历史行遗留，不再读取） |
| L4 | 九语言页面（zh-CN/zh-TW/en/ko/ja/ar/th/es/fr） | `lib/i18n.ts LOCALES`（9 项）+ `locales/*.json` 词典；缺 key 按语系兜底 | 语言 SEO `/admin/seo`（翻译任务重试、术语表只读）+ 内容编辑（`site_texts` 九语言行） | ✅ | `locales/vi.json` 仍在仓库但已下线（不在 LOCALES 内，`/vi/*` 重定向到 `/zh-CN`），属孤儿文件未清理 |
| L5 | 阿拉伯语完整 RTL | `app/[locale]/layout.tsx`：`dir={locale === "ar" ? "rtl" : "ltr"}` + `rtl.css`；`dir-arrow` 等方向类 | 无后台入口（布局方向为固定实现） | ✅ | 代码层面已接线；真实阿语页面像素级 RTL 未用真机核实（历次遗留） |
| L6 | 品牌主题（Logo 地址、主色、按钮样式、圆角、字体、动效速度） | `system_settings.brand_theme`（`lib/site-config.ts getBrandTheme`，根布局注入 `--jb8-primary/--jb8-radius/--jb8-logo-speed` 等 CSS 变量；`Logo.tsx` 主色走变量） | 内容编辑 → 品牌主题 `/admin/content`（brand 标签；`logo_dark_url / logo_icon_url / favicon_url` 三字段 + 预览） | ✅ | 保存后写接口 `revalidatePath` 失效布局缓存，下一请求生效；无文件直传，资产须先放 `public/brand/` 或外链后填 URL |
| L7 | 品牌总览页（`/brand`：4 张品牌图、品牌说明、分类 Logo 墙） | `brand_theme` 四图地址 + `platforms`（品牌牌墙）+ `site_texts brand:*` | 内容编辑（品牌主题 + 全站文案 brand 页） | ✅ | 未配地址时用 `public/brand/` 内置文件 |
| L8 | 页脚（见 H17） | 同 H17 | 内容编辑 → 全站文案（footer） | ✅ | |
| L9 | 法律页内容（服务条款/隐私/风险披露/Cookie/免责声明/Affiliate 披露/关于） | `articles` 表 slug 相同文章各语言翻译优先，无行时用 `lib/legal-content.ts` 九语言内置常量；标题 `getLegalTitles` 同口径 | 趣站资讯 `/admin/sites?tab=articles`（文章 CRUD/批量/翻译发布） | ✅ | 内容可后台改；新增页面类型见 L10 |
| L10 | 新增法律页（新 slug） | 页脚法律链接清单 `LEGAL_PAGE_SLUGS` 为 `lib/legal-content.ts` 代码常量 | 无后台入口（新增 slug 须改代码 + 补词典 `footer.legal_*`） | ⚠️ | 见 N13 |
| L11 | 广告系统全站（广告位 A–E、社区横幅、活动/素材/排期/报表） | `ad_slots` + `ad_campaigns` + `ad_creatives` + `ad_events`（曝光/点击真实事件） | 广告系统 `/admin/ads`（广告位/素材/活动/排期/报表） | ✅ | 广告位落点：A 浏览器结果页、B 首页、C 分类页、D 详情页右侧、E 首页移动端；无投放隐藏 |
| L12 | 弹窗广告（1 条，中央/右下角二选一，默认 5 秒、每天 1 次，可关闭） | D1 `popup_ad`（每种语言一行；`components/PopupAd.tsx` 按访问语言取行，缺失回退 en；`/api/ads/popup/serve` 按路径/设备过滤） | 弹窗广告 `/admin/popup`（9 语言选择器、位置、延迟、频次、页面、设备、排期、删除行） | ✅ | |
| L13 | 弹窗统计（曝光/点击/关闭/CTR/关闭率） | `popup_events`（实际展示才算，去重） | 弹窗广告 `/admin/popup`（只读统计） | 🔒 | |
| L14 | SEO（hreflang、sitemap、robots、各语言标题/描述） | 路由语言路径 + `app/sitemap.ts` + `generateMetadata` 读 `site_texts home:hero_title/subtitle` | 语言 SEO `/admin/seo`（翻译任务重试、术语表只读、九语言与 sitemap 链接）+ 内容编辑（文案） | ✅ | 术语表只读不可编辑（E 组遗留 G14） |
| L15 | 备份与恢复 | 无自动备份、无一键恢复；靠人工 `scripts/cf-run.py d1 export`（见 `docs/BACKUP_RECOVERY.md`） | 系统设置页仅有设置 JSON 导出（明确标注仅配置快照，非全库备份） | ⚠️ | 见 N14（G11 未彻底解决） |

## 8. 统计

| 状态 | 数量 |
|---|---|
| ✅ 已接通 | 93 |
| ⚠️ 部分接通 | 15 |
| ❌ 未接通 | 4 |
| 🔒 按设计不可改 | 4 |
| 合计 | 116 |

分节：首页 18（✅14 / ⚠️3 / 🔒1）；分类页与总览 16（✅13 / ⚠️2 / 🔒1）；详情页 22（✅20 / ⚠️1 / ❌1）；趣社区 18（✅17 / ⚠️1）；浏览器 12（✅8 / ⚠️3 / 🔒1）；搜索/登录/用户中心/通知 15（✅9 / ⚠️3 / ❌3）；多语言与全站 15（✅12 / ⚠️2 / 🔒1）。

## 9. 缺口清单（供修复组）

| 编号 | 缺口 | 影响 | 建议修复 |
|---|---|---|---|
| N01 | Google / Telegram 登录按钮前台写死 `disabled`（`app/[locale]/login/page.tsx:72-75`，无环境变量判断），后端 `/api/auth/google`、`/api/auth/telegram` 路由存在但 UI 不可达；用户中心安全区无 OAuth 绑定入口，而登录页 `login.noMergeNote` 文案承诺“用户中心 → 账号安全”可绑定 | OAuth 登录形同未上线；用户按文案去绑定会找不到入口；管理员在 `/admin/users` 看到“已配置”也无法让用户用上 | 按 `GET /api/admin/auth/providers` 状态动态启用/隐藏两按钮（未配置时显示不可用原因）；用户中心安全区补 Google/Telegram 绑定/解绑入口；或先把 `noMergeNote` 文案改诚实 |
| N02 | 用户中心无积分/等级/签到展示（`app/[locale]/account/page.tsx` 只有资料/安全/会话/通知/我的帖子·评论·收藏·评分/浏览历史/注销，无 points/level 区） | 用户无法在用户中心查看自己的积分、等级、签到连续天数；积分等级只能在趣社区签到卡与帖子作者行看到 | 用户中心加积分/等级/签到卡（读 `user_points`/`user_levels`/`checkins` 现成接口），或在用户中心放趣社区签到入口链接 |
| N03 | 分类名/描述后台改名被词典覆盖：`categoryLabel/categoryDescription` 优先读 `locales category/categoryDesc`，D1 `platform_categories` 改名仅对未知分类生效；总览页新分类回退参数传 `""`，名称可能为空 | 后台分类管理“改名/改描述/新增分类”改完前台不动或显示空白，管理员会误以为已生效 | 二选一：(a) 前台改 D1 优先、词典只作回退（与平台简介 `platform_translations` 优先口径一致）；(b) 保持词典优先，但在分类管理页明确提示“改名须同步改词典”，新增分类强制要求填九语言名 |
| N04 | 轮播副标题“44 家”写死在词典 `home.partnersSub`，未接 `site_texts` 且数字不跟随平台数/轮播范围 | 平台增减或轮播范围改动后副标题数字失真（如改成 50 家仍显示 44 家） | 副标题改为模板 `共 {count} 家合作平台`，计数取轮播实际平台数；或把 `home:partners_subtitle` 接入 `site_texts` |
| N05 | 多处标题/卡片文案只走词典未接 `site_texts`：奖励精选标题 `home.rewardsTitle`、首页入口卡片 `home.entryFun/entryApps*`（与已接 `ov()` 的 hero/官方区不一致） | 管理员在“全站文案”里找不到这些文案，须改词典文件才能改 | 把上述键接入 `site_texts`（home 页），与 H2/H15 同口径；`TEXT_PAGES` 已含 home，无需新页 |
| N06 | 平台公告孤儿功能（G4 未决）：后台 `/admin/platforms/rewards` 可增删改 `platform_announcements`，前台详情页不渲染 | 管理员维护的公告永远无人看到；或反之用户要的“奖励信息”区已被奖励卡覆盖，公告编辑成摆设 | 待用户定夺：恢复详情页公告流入口，或后台隐藏公告编辑并告知管理员 |
| N07 | 趣分享孤儿功能（G9 未决）：后台 `/admin/sites` 仍可新增/审核/举报处理 `fun_sites`，前台分享入口与提交页已取消（`/sites/**` 路由已删，`/api/sites/submit` 410 Gone） | 后台新增的趣站无前台可展示 | 待用户定夺：后台该页标注“前台入口已下线，仅作历史数据管理”，或恢复前台入口 |
| N08 | FAQ Q2 披露句待用户定夺：28 平台 ×9 语言 = 252 行 Q2 含“本页包含联盟佣金链接，但不影响平台的独立客观排名” | 该句是全站 Affiliate 合规披露（应保留）还是平台返佣残留（应删除），定夺前修复组不得擅自改 | 只记录现状；请用户决定保留或删除，决定后由内容组批量处理 Q2 行 |
| N09 | 通知只写中文 + 后台无代发/群发：通知标题/正文随管理动作写入时只写中文，未按用户语言本地化；`/admin/notifications` 只读，无代发/群发入口 | 非中文用户收到中文通知；运营无法主动发系统通知 | 通知写入时按收件用户语言取模板（词典 `notifications.*` 已有九语言键）；代发/群发须产品定夺后立项 |
| N10 | 广告主无独立表（G13）：广告主列表由素材 `advertiser` 字段聚合 | 同名打字会产生重复广告主；改名须逐条改素材；无联系方式/状态/结算信息可维护 | 单独立项：新 migration 建 `advertisers` 表（name UNIQUE、联系方式、状态、备注）+ 回填去重 + `ad_creatives.advertiser_id` 外键 + 后台广告主 CRUD；涉投放与结算归属链，须单独回归 |
| N11 | 浏览器与首页文案过期/损坏：英文 fallback “Supports 20 chains.”、中文 `explorer.hint` 只列 5 条链，实际 21 链；类型/函数名仍称 `ChainId20/listEnabledChains20`；`locales/zh-CN.json home.officialEmpty` 含乱码 `���无官方置顶帖。` | 文案与实况不符；乱码行若被 `site_texts home:empty` 之外的路径读到会直接展示乱码 | 改词典：`explorer.hint` 改为 21 链或去掉具体数字；修 `officialEmpty` 乱码行；`ChainId20` 重命名为 `ChainId`（纯重构，低优先级） |
| N12 | 搜索匹配规则与排序权重写死 `lib/search.ts`，无后台开关（仅范围/上限可配，G8 残留） | 想调“标题权重高于简介”等须改代码发版 | 如用户要求：把字段权重做成 `system_settings search_weights_*`；否则接受现状，不列为必修 |
| N13 | 法律页新增 slug 须改代码：页脚法律链接清单 `LEGAL_PAGE_SLUGS` 为 `lib/legal-content.ts` 代码常量 | 后台文章只能覆盖已有法律页内容，不能新增一种法律页 | 法律页清单改读 `articles`（按 slug 去重）或在内容编辑加法律页管理；低优先级 |
| N14 | 备份与恢复（G11）：无自动备份、无一键恢复，靠人工 D1 导出；系统设置页只有设置 JSON 导出（非全库备份） | 误删/故障时恢复依赖人工流程与历史导出文件 | 用户定夺：接定时 D1 导出 + 一键恢复演练，或接受人工流程并写入运维手册 |
| N15 | 浏览器筛选与分页上限写死：筛选仅作用于当前已加载页（前端内存过滤）；分页仅展示前 3 页（最新 30 笔） | 用户可能误以为筛的是全部交易、能翻全部历史；大额地址历史查不全 | 文案已明示现状；如要真修：筛选/分页改为服务端按全量查询（涉各链适配器分页能力，逐链评估），或保持现状并保留提示 |
| N16 | 账号注销申请后台受理入口未定位：`POST /api/auth/email/delete-request` 只写审计 + 发通知，`app/admin/users/page.tsx` 中未见注销申请受理入口 | 注销申请可能只能靠审计日志人工受理，无工单式处理流；须修复组核实 | 核实受理流程：如确无入口，在 `/admin/users` 或通知页加注销申请列表（待处理/通过/驳回） |
| N17 | 部分后台子面板缺未保存提醒（E 组遗留）：平台管理主表单/标签对话框/奖励页已补，但评分/展示数据/翻译/子类目改名/详情三区等子面板尚未逐一加提醒 | 管理员在子面板改完直接离开会丢改动且无提示 | 修复组按面板逐一补 `useDirtyGuard` + 关闭/取消二次确认 |

## 10. 备注（已确认无缺口，但修复组应知）

- 首页分类区块移除已三重确认：页面代码删除 + `DEFAULT_HOME_LAYOUT` 无 `categories` + `getHomeLayout` 丢弃 D1 旧残留；`/apps` 与 `/apps/[category]` 不受影响。
- 返佣清理已验证：migration-027 重写 251 行，0 返佣行残留；FAQ Q2 披露句不在清理范围内（见 N08）。
- 链接兜底已验证：52/52 官方 URL 齐全；无 Affiliate 时主按钮直链官网；BK8 已为 bk8.io；ESLive 官网 https://yeslive.st/vip/ 已核实填入。
- 社区五家现状：Telegram 真实链接；YouTube/X/WhatsApp/Threads 为占位链接（后台可替换）；TikTok 已禁用且错误 URL 已清空。
- 影视子类目 Coming Soon、Fun Web 影视 0 站、ESLive/VPN 奖励“待核实”均为按设计/内容进度，非缺口。
- 未在本轮实测、仍须真机/真人核实的项（历次遗留，不计入本次状态）：真实浏览器点击（详情按钮、社区链接、弹窗 5 秒/关闭行为）、首页行情/奖励像素顺序、真实手机 H5 视口、线上管理员登录 CRUD、E 位移动端渲染、阿语 RTL 像素级检查、Gate.io 指引 2026-12-04 到期。
- 本轮未改任何代码、数据库与部署；未做 git commit。
