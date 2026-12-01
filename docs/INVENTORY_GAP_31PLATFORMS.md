# JB8.ai 现状盘点与差距清单 — 对照《31家合作平台视觉设计与前后台实施规范》（Musa 执行版）

> 盘点日期：2026-11-27 · 盘点员：只盘点，不改代码、不动数据库、不部署、不提交 Git
> 对照文档：`~/workspace/user/files/JB8_ai_31_…_Musa_执行版_0_f7gl.docx`（2026-11-27 20:22 上传）
> 现行线上版本：`abf0e7a1-26f0-42e8-bfe6-72559695f531`（2026-11-26 05:58 部署）
> 核查依据：线上 D1 实查（`platforms` 31 行、`platform_rewards` 9 行、`platform_faqs` 837 行，与本地导出一致）+ 本地 D1 导出 `~/workspace/jb8-ai-backups/d1-jb8-ai-20261127-2009.sql`（677,056 字节，64 表）+ 代码逐文件核对 + 本轮实测 `tsc --noEmit` 0 错误、`vitest run` 26 文件 383/383 通过。
> 口径：✅ 已实现 · △ 部分实现 · ✗ 未实现 · ⏸ 需用户决策（四处冲突，见第 10 节）· ❓ 本轮未验证（需浏览器/真机复查，不作结论）

---

## 1. 31 家平台清单（文档 §2）

线上 D1 `platforms` 表实查：**31 家，CEX 10 / Chain DEX 10 / Crypto Casino 11，数量与文档一致**。名称、大小写、拼写逐家核对如下。

### CEX（10/10 ✅，与文档完全一致）

| # | 文档 | 线上 D1（slug / name） | 状态 |
|---|---|---|---|
| 1 | Binance | `binance` / Binance | ✅ |
| 2 | OKX | `okx` / OKX | ✅ |
| 3 | Bybit | `bybit` / Bybit | ✅ |
| 4 | Coinbase | `coinbase` / Coinbase | ✅ |
| 5 | Kraken | `kraken` / Kraken | ✅ |
| 6 | Upbit | `upbit` / Upbit | ✅ |
| 7 | Bitget | `bitget` / Bitget | ✅ |
| 8 | KuCoin | `kucoin` / KuCoin | ✅ |
| 9 | Gate.io | `gate-io` / Gate.io | ✅ |
| 10 | Cwallet（1000X） | `cwallet` / Cwallet（1000X） | ✅ |

### Chain DEX（9/10 一致，1 处冲突 ⏸）

| # | 文档 | 线上 D1（slug / name） | 状态 |
|---|---|---|---|
| 1 | 1inch | `1inch` / 1inch | ✅ |
| 2 | PancakeSwap | `pancakeswap` / PancakeSwap | ✅ |
| 3 | GMX | `gmx` / GMX | ✅ |
| 4 | Uniswap | `uniswap` / Uniswap | ✅ |
| 5 | Hyperliquid | `hyperliquid` / Hyperliquid | ✅ |
| 6 | GMGN | `gmgn` / GMGN | ✅ |
| 7 | TokenPocket | `tokenpocket` / TokenPocket | ✅ |
| 8 | imToken | `imtoken` / imToken | ✅ |
| 9 | MetaMask | `metamask` / MetaMask | ✅ |
| 10 | **Trust** | **Aster**（`aster` / Aster） | ⏸ **冲突 1**：文档第 10 家是 Trust，线上现行是 Aster（2026-11-25 已定决策：Trust 不加）。本轮未擅自改动。 |

### Crypto Casino（11/11 ✅，与文档完全一致）

BC.GAME、Stake、Shuffle、Thrill、BK8、BetFury、Betpanda、Rainbet、Cloudbet、Dexsport、Roobet —— 11 家全部在库，slug 与名称一致。

### 平台表字段（`platforms`，对照文档 §6 建议字段）

| 文档建议字段 | 现行字段 | 状态 |
|---|---|---|
| id / name / slug / category | `id, name, slug, category`（category 外键 `platform_categories.slug`） | ✅ |
| logo | `logo_path` + `logo_kind`（`'jb8'│'official'`）+ `logo_source` | ✅（字段在，但全部 31 家 `logo_kind='jb8'`，见 §2） |
| summary | `tagline` + `description`（中文原文）+ `platform_translations`（见 §7） | △ |
| official_url / affiliate_url | `official_url` / `affiliate_url` / `backup_url`；`platform_translations` 可按语言覆盖链接（migration-006） | ✅ |
| sort_order / is_featured / status | `sort_order` / `featured` / `active`（1/0）+ `deleted_at` 软删除 | ✅（无独立草稿/已发布/下架三态，用 `active` + 软删除实现） |
| updated_at | `updated_at` / `created_at` / `created_by` / `updated_by` | ✅ |
| — | `brand_name` / `brand_color` / `default_rating`（默认 5.0） | ✅ 现行扩展字段 |

分类表 `platform_categories`：`cex`（CEX）、`dex`（Chain DEX）、`casino`（Crypto Casino）+ `fun-web`（Fun Web，趣应用，**内容为空**，见 §3）。

---

## 2. Logo 现状（文档 §2.1 / §2.2）

### 现状事实

- 31 个文件齐全：`public/platforms/*.svg`，按 slug 命名（`binance.svg`、`pancakeswap.svg`、……、`aster.svg`），**无 `trust.svg`**。
- 全部为 **JB8.ai 二次设计**（`platforms.logo_kind='jb8'`，31/31；`logo_source` 均为“JB8.ai 二次设计展示素材（首字母标 + 文字字标，不复制官方图形商标）”）。
- 规格：480×160 横向品牌牌（`viewBox 0 0 480 160`），透明底，Arial Bold 字标 + 原创几何图形（柱状/波浪/三角/圆环/箭头/骰子等 6 种版式轮换，渐变角度 31 家各不相同）；依据 `docs/BRAND_ICONS_V3.1.md` 与 `docs/TRADEMARK.md`（2026-11-25 既定决策：直接二次设计，不等授权）。
- 详情页有免责标注：“品牌牌为 JB8.ai 二次设计……平台名称与商标归各自权利人所有”（`app/[locale]/platform/[slug]/page.tsx`，`platform.brandNote`）。

### 与文档的差距

| 文档要求 | 现状 | 差距 |
|---|---|---|
| 优先使用官方 Brand Kit / 官方域名可验证的 SVG/PNG；不得凭印象重绘、不得 AI 生成近似 Logo 冒充官方商标 | 全部 31 家均为 JB8.ai 二次设计，**无一家使用官方 Logo 文件**；`logo_kind='official'` 的取值存在但无行使用 | ⏸ **冲突 2**（需用户决策，见 §10） |
| 官方资源缺失时显示品牌首字母占位 + 待补资源标记；后台可替换资源并预览 | 后台 `/admin/platforms` 只有 `logo_path` 文本框 + 图片预览，**无上传接口**（`app/api/admin/` 下无 upload/media/logo 路由；亦无 R2 存储）；`logo_kind`/`logo_source` 字段在表里，但后台表单未提供切换入口 | ✗ 上传/替换/回滚/校验均无；仅能手填已有文件路径或外链 URL |
| 容器 72×72px（桌面）/ 60×60px（移动），`object-fit: contain`，不裁切不拉伸 | 现行 Logo 为 480×160 横向品牌牌：详情页 `h-20 w-auto`、卡片 `h-16 w-auto`，容器为横向条而非方形；`object-contain` 有使用 | △ 尺寸体系不同（横牌 vs 方形容器） |
| 浅色/深色 Logo 适配底板；仅官方 Logo 透明且对比度不足时用中性底板 | 二次设计本身为透明底 + 白字标（适配深色站底）；奖励暖色卡上已垫深色底芯片（2026-11-26 修复）；OKX 白字对比度 19.44:1（`docs/BRAND_ICONS_V3.1.md`） | △ 底板逻辑是为二次设计服务的，与文档的官方 Logo 场景不同 |
| 卡片悬浮：上移 2–4px、边框亮度略增、Logo 放大 1.03 倍；键盘焦点清晰；移动端触控 ≥44×44px | 卡片仅有边框颜色变化（`hover:border-[#7cc4ff]/40`），**无上移、无 Logo 缩放**（`app/[locale]/apps/PlatformCard.tsx`）；焦点样式未在本轮核查 | ✗ 悬浮动效不达标；焦点 ❓ 未验证 |
| Logo 加载骨架、失败占位、图片错误日志；不允许空白/破图图标 | 无 Logo 骨架/失败占位组件；`img` 无 `onError` 回退；`logo_path` 为空时回退 `/platforms/{slug}.svg`（文件均存在，实际不触发） | ✗ |

### 官方资源可得性（本轮说明）

- 本轮**未逐家核查**各平台官方 Brand Kit / 媒体资源页的下载入口与授权条款；仅知各平台官网均已核验可达（`docs/TRADEMARK.md` 逐家官网与品牌主色核验表）。
- 授权状态：**从未申请过**（按 2026-11-25 既定决策“直接二次设计，无需等待授权”，授权不再是上线阻塞项）。若改走官方路线，需逐家确认 Brand Kit 下载方式与使用授权，工作量与合规风险另行评估。

---

## 3. 首页结构对照（文档 §3.1）

现行首页 `app/[locale]/page.tsx`（V3.8 结构，模块顺序由后台 `page_layouts.home` 控制）。

| # | 文档 §3.1 要求 | 现行首页 | 状态 |
|---|---|---|---|
| 1 | 顶部导航：Logo、首页、CEX、Chain DEX、Crypto Casino、趣站、资讯；右侧语言切换 + 登录 | 导航为 **3 项**：首页 / 趣社区 / Web3 App（D1 `nav_items` 驱动，`components/Header.tsx`）；圆形国旗语言切换 + 登录入口在 | ⏸ **冲突 3**（需用户决策，见 §10） |
| 2 | 首屏 Hero：一句定位文案、简短说明、主搜索入口 | ✅ 有（“JB8.ai”+ 副标题 + 搜索框）；另有两张入口卡片（趣社区 / Web3 App） | ✅ |
| 3 | 区块链浏览器入口：搜索框型入口，不改成完整浏览器；搜索类型与支持网络说明清晰 | ✅ 有（`components/SearchBox`：地址/交易哈希/区块高度/Token 合约）；完整浏览器在独立路由 `/[locale]/explorer` | ✅ |
| 4 | 精选合作平台：突出精选平台，不挤压三大分类入口 | △ 有 Partners 轮播（31 家 Logo 跑马灯，`components/LogoTrack.tsx`，`featured` 排序），但**首页无“三大分类”区块**（分类入口只在 `/apps` 总览页）；精选 = 轮播本身，无独立精选区 | △ |
| 5 | 三大平台分类：各自标题、数量、查看全部入口、滑动/网格区 | ✗ 首页无；仅 `/apps` 总览页有 4 张分类卡片（CEX/DEX/Casino/Fun Web，含数量）+ 分类页 `/apps/[cex\|dex\|casino\|fun-web]` | ✗（位置不同） |
| 6 | 奖励精选区：只展示已核实且仍有效的活动；展示更新时间与条件摘要 | ✗ 首页无奖励精选区；奖励只在各平台详情页（且仅 BC.GAME 有内容，见 §5） | ✗ |
| 7 | 广告位：图片/横幅、跳转链接、起止时间、设备适配、启停；明确广告标识 | △ 首页有广告位 B（`AdSlot slot="B"`，无投放时隐藏）；广告系统支持排期/定向/启停/标识（见 §6）；首页仅 1 处广告位 | △ |
| 8 | 趣站分享、资讯内容、社区生态入口完整保留，不得删除 | ✗ 趣站分享前台入口已全部移除（V3.8 决定）；资讯列表页 301 到趣社区（`app/[locale]/news/route.ts`），`articles` 表 0 行；首页“资讯精选”改为趣社区官方置顶帖；社区生态区保留（仅显示已配置链接的入口） | ⏸ **冲突 4**（需用户决策，见 §10） |
| 9 | 页脚：8 个社区入口（TG、TikTok、YouTube、X、Facebook、Instagram、Threads、WhatsApp）+ 版权、隐私、条款、风险提示 | △ 页脚有版权、风险提示、政策链接（`components/Footer.tsx`，文案后台可改）；**社区入口不在页脚**（V3.2 已删页脚重复社区区，只留首页 CommunityBar）；8 个入口中仅 Telegram 有真实链接 `https://t.me/wwnn`，TikTok/YouTube 的 URL 字段填的是**后台管理页地址**（见 §9 数据缺陷），X/Facebook/Instagram/Threads/WhatsApp 无链接不显示 | △ |

**首页模块清单（现行，5 个）**：链上搜索 Hero → Partners 轮播（31 家）→ 实时价格（默认 6 币，可展开）→ 资讯精选（官方置顶帖）→ 社区生态 → 广告位 B → 页脚。

---

## 4. 分类页与详情页模板对照（文档 §3.2 / §3.3）

### 4.1 分类列表页（§3.2）

路由：`/[locale]/apps/[cex|dex|casino|fun-web]`（`app/[locale]/apps/[category]/page.tsx`），旧 `/category/[type]` 已不在前台。

| 文档要求 | 现状 | 状态 |
|---|---|---|
| 顶部显示分类名称、简短介绍、平台总数 | ✅ 有（分类名 + 描述 + 数量，描述走字典） | ✅ |
| 支持搜索/筛选/排序；筛选项按实际数据配置，不显示无效筛选 | ✅ 分类内模糊搜索（`lib/search.ts`，精确 > 前缀 > 子串 > 别名 > 容错）+ 排序（评分/热度/名称）；无多余筛选项 | ✅ |
| 桌面 3–4 列网格；平板 2–3 列；手机 1–2 列 | △ 桌面为 **2 列卡片 + 右侧点击榜单边栏**（`grid-cols-1 sm:grid-cols-2`，外层 `lg:grid-cols-3` 含榜单列），非 3–4 列纯网格；手机 1 列、平板 2 列 | △ |
| 每张卡片：Logo、名称、简短定位、奖励/特色摘要、详情入口；官方访问与详情按钮区分 | △ 卡片有 Logo、名称、简介、评分/评价数、详情入口（`PlatformCard.tsx`）；**无奖励/特色摘要**；详情页内才有“前往平台 / 官方网站”双按钮区分 | △ |
| 分页或加载更多稳定；切换语言/筛选/返回时保留上下文 | ❓ 分页：分类页为整列表（31 家量级无分页）；上下文保留未在本轮验证 | ❓ |
| Fun Web 分类 | ✅ 路由与卡片存在，内容为空时显示 Coming Soon 空状态，不编造平台 | ✅（空分类，符合 V3.7 决定） |

### 4.2 平台详情页模板（§3.3，七个区域）

路由：`/[locale]/platform/[slug]`（`app/[locale]/platform/[slug]/page.tsx`），31 家均有独立详情页 ✅（用户 2026-11-27 强调点 2 已满足：不是只有首页）。

| # | 文档区域 | 现行详情页 | 状态 |
|---|---|---|---|
| 1 | 品牌头部：官方 Logo、名称、分类、简介、官方站点入口、**资料最后核验时间** | Logo（二次设计）、名称、分类标签、简介、官方网站 + 前往平台双按钮、浏览/热度；**无“资料最后核验时间”显示**；`platforms` 表无核验时间字段 | △（缺核验时间） |
| 2 | 活动/奖励：名称、奖励内容、币种/金额、适用对象、地区限制、活动期限、名额/库存 | 奖励卡存在（标题、文案、条款、徽章、CTA、免责小字），但**仅 BC.GAME 有内容**（见 §5）；无币种/金额、适用对象、地区限制、期限、名额等结构化字段；`platform_rewards` 表只有 `title/body/terms/cta_label/badge/disclaimer/status/locale` | △（结构缺失 + 30/31 空） |
| 3 | 参与条件：注册要求、身份验证、入金/交易/投注条件、领取步骤、排除条件 | ✗ **无此区域**（FAQ 与奖励文案中零散提及，不成体系） | ✗ |
| 4 | 条款说明：流水/交易量要求、锁定期、提现限制、活动地区、年龄要求；未知标注待核实 | △ 仅奖励卡 `terms` 自由文本（如 BC.GAME 的 40x–45x 流水）；无线构化字段；未知信息无“待核实”标记机制 | △ |
| 5 | 操作指引：按步骤说明，配图可选；按钮文案清楚，不误导 | ✗ **无此区域** | ✗ |
| 6 | 关联内容：同类别其他平台、相关指南、常见问题；不得编造评价或排名 | △ 同类平台（≤4 个）+ FAQ（3 条/平台/语言）+ 真实用户评价；**无相关指南链接**；评价与排名均真实（默认 5.0 仅在无评价时显示，后台可调） | △ |
| 7 | 风险披露：资产波动、平台/交易/博彩风险、地区法规、责任博彩提示 | ✗ **无独立区域**；仅有：详情页底部 Affiliate 说明小字、FAQ Q2 统一合规答案（“仅限18+合规地区用户……”）、页脚风险提示 | ✗ |

**详情页现有区域清单**：面包屑 → 品牌头部卡片 → 右侧广告位 D → 奖励信息区 → FAQ → 用户评价（评分分布 + 写评价）→ 关联平台。

---

## 5. 奖励真实性（文档 §3.3 奖励真实性规则）

### 现状事实

- 奖励表 `platform_rewards`：**仅 BC.GAME 有行（9 个语言各 1 行，`status='published'`）**；其余 30 家 0 行，前台显示本地化空状态（“暂无奖励”，不编造）✅。
- BC.GAME 内容（zh-CN）：“新用户首存礼包为分阶段现金匹配；第四次存款可享 BCD 返水，最高 360%。流水要求为 40x–45x；已解锁的 BCD 没有有效期；最低存款约 10 美元。”条款与免责小字齐全。内容来源为 第三方评测 评测页（2026-11-26 人工核查），但**未写入数据库字段**。
- FAQ 表 `platform_faqs`：837 行 = 31 家 × 9 语言 × 3 条，Q2 为全平台统一合规格式。

### 差距（关键）

| 文档要求 | 现状 | 状态 |
|---|---|---|
| 所有奖励信息保存来源 URL、核验日期、核验人、状态 | `platform_rewards` 表**无 `source_url` / `verified_at` / `verified_by`（核验人）字段**（`lib/rewards.ts` 的 `PlatformReward` 接口亦无）；后台奖励表单只有标题/按钮文案/徽章/状态/文案/条款/免责小字 7 组字段，无来源与核验字段 | ✗ |
| 奖励金额、期限、条件均有可追溯官方来源；未核实/已过期/不适用显示“待核实/已结束/地区受限”，并停用强促销按钮 | 30/31 平台无奖励行（空状态，无促销按钮，诚实）；BC.GAME 的内容无来源 URL 可追溯；无“已结束/地区受限”状态值（`status` 仅 `draft/published`） | ✗ |
| 一个平台可关联多条活动；活动有独立有效期与状态 | 表结构为 `UNIQUE(platform_id, locale)`，**每平台每语言仅 1 条奖励**；无 `starts_at` / `ends_at` 字段 | ✗ |
| 奖励内容按平台业务类型配置，不把交易所奖励字段机械套到 DEX/Casino | 表结构统一（同一套字段），内容目前仅 1 家有，无法判断机械套用问题 | ❓ |

---

## 6. 后台模块对照（文档 §5）

后台入口：`/admin`（角色：super_admin / operator / ad_operator / editor / analyst；写接口服务端鉴权 + 审计日志，`app/api/admin/_lib.ts`）。以下按文档 §5 逐项核对（另见 `docs/FRONTEND_BACKEND_MAP.md`，E 组 2026-11-26 审计）。

| # | 文档模块 | 现行后台 | 状态 |
|---|---|---|---|
| 1 | 平台管理：新增、编辑、删除（软删除优先）、上下架、分类、排序、推荐、状态、批量导入/导出 | `/admin/platforms`：新增/编辑/软删除/上下架（`active`）/分类/排序/推荐（`featured`）/状态；API 含 `batch` 批量；**批量导入/导出未见入口**（仅设置页有配置 JSON 导出） | △（缺批量导入/导出） |
| 2 | Logo/品牌资源：上传 SVG/PNG/WebP、预览、替换、资源校验、回滚；限制文件类型与大小 | 仅 `logo_path` 文本框 + 图片预览（`/admin/platforms`）；**无上传接口、无 R2、无文件校验、无回滚**；品牌主题页（`/admin/content` brand 标签）可填 Logo URL（外链或先放 `public/brand/`），同样无直传 | ✗（上传/校验/回滚全无） |
| 3 | 奖励管理：多条活动、起止时间、状态、适用地区、条件、条款、来源链接、核验时间 | `/admin/platforms/rewards`：按平台、按语言编辑奖励（标题/文案/条款/按钮/徽章/免责/状态）+ FAQ + 公告；**无多条活动、无起止时间、无适用地区、无来源链接、无核验时间**（见 §5） | △（基础编辑有，结构字段缺） |
| 4 | 详情页内容：介绍、步骤、FAQ、风险提示、SEO 标题/描述、封面图、相关平台 | 介绍（`description` + `platform_translations`）✅；FAQ ✅；**步骤、风险提示、SEO 标题/描述、封面图无编辑入口**；相关平台为自动同类推荐（不可配） | △ |
| 5 | 推广链接：官网 URL、联盟推广 URL、按钮标签、打开方式、地区/语言差异；保存修改日志 | 官网/推广/备用链接 ✅（`platforms` + 按语言覆盖）；推广跳转走 `/api/affiliate/click`（服务端受控跳转 + `click_id` + 审计）；**按钮标签无后台入口**（走词典）；链接变更记审计 ✅ | △（按钮标签缺） |
| 6 | 多语言：九种语言字段状态、机器翻译草稿、人工校对、发布/回退；缺译提醒 | `/admin/seo` 翻译任务（`translation_jobs`，失败重试、已校对不覆盖、术语表只读）+ `/admin/translations`；`platform_translations` 有 `status/reviewed` 字段；但平台简介翻译**仅 zh-CN 与 ar 两行在库**（62 行），其余 7 语言靠代码内翻译表 `lib/platform-i18n.ts`（**不在后台**）；缺译提醒机制未核查 | △ |
| 7 | 广告管理：广告位、素材、目标链接、设备端、排期、优先级、启停、点击统计 | `/admin/ads`：广告位（6 个：A–E + 社区横幅）/素材/活动/排期/报表 ✅；广告主无独立表（G13，见 §9） | △（广告主表缺） |
| 8 | 首页管理：模块开关、模块排序、精选平台、推荐奖励、分类顺序 | `/admin/content`（layouts 标签）：模块开关/排序 ✅；精选平台 = `platforms.featured` ✅；**推荐奖励无入口**（首页无奖励区）；分类顺序：`platform_categories` 有管理页（`/api/admin/platform-categories`）✅ | △（推荐奖励缺） |
| 9 | 审计与权限：管理员角色、操作日志、重要字段变更记录、删除确认、定期备份 | 角色 5 种 + `audit_logs`（操作者/对象/变更前后值）✅；删除二次确认 ✅；**备份为人工流程**（`docs/BACKUP_RECOVERY.md`），无自动备份/一键恢复，恢复演练未做（G11） | △（备份缺） |

**补充**：弹窗广告（`/admin/popup`，按语言行，中央/右下二选一）、点击榜单（`/admin/leaderboard`）、区块链 API（`/admin/chains`，21 链）、Affiliate（`/admin/affiliate`，点击/转化/结算，回传为准）、通知（`/admin/notifications` 只读）、展示数据手动编辑（`/admin/display-overrides`，原因 + 审计）均已实现；前后台对应关系见 `docs/FRONTEND_BACKEND_MAP.md`（44 项 A1–A44）。

---

## 7. 响应式与多语言（文档 §4）

| 文档要求 | 现状 | 状态 |
|---|---|---|
| 断点至少覆盖 360 / 390 / 768 / 1024 / 1440；流式布局 + Grid/Flex，不锁死固定宽度 | Tailwind v4 默认断点（sm 640 / md 768 / lg 1024 / xl 1280 / 2xl 1536），`app/globals.css` 无自定义 `--breakpoint`；**360/390 无专用断点**（靠流式基础样式），**1440 无专用断点**（落在 xl–2xl 之间）；768/1024 为 md/lg ✅；全站无固定宽度锁死 ✅ | △ |
| 标题可换行；长平台名、网址、奖励金额不溢出；按钮按内容伸缩；详情内容不可截断 | 奖励徽章用 `clamp(10px,3.1vw,13px)` + `whitespace-nowrap`（360px 实测 294px ≤ 卡片 328px，无溢出，2026-11-26 Playwright）；详情正文 `whitespace-pre-line` 不截断；长地址/哈希可复制换行 | ✅（以 2026-11-26 复验为准；本轮未重跑浏览器） |
| Logo 用 `object-fit: contain`；广告图明确比例与裁切焦点；不拉伸 | Logo 普遍 `object-contain` ✅；广告素材比例由 `ad_slots.sizes` 约束 | ✅ |
| 九语言：zh-CN / zh-TW / en / ko / ja / ar / th / es / fr | ✅ `locales/*.json` 9 个文件；`lib/i18n.ts` `LOCALES` 9 项；字典 25 组 473 key，九语言 key 集一致（2026-11-26 合并后）；`locales/vi.json` 保留在仓库但**已下线**（/vi 重定向到 /zh-CN） | ✅ |
| 翻译：平台名保留官方拼写；描述与活动文字支持译文编辑、校对、回退；翻译失败不得显示空白 | 平台名保留 ✅；奖励/FAQ 按语言行 + en 回退并标注 ✅；平台简介：D1 翻译行仅 zh-CN/ar，其余 7 语言靠 `lib/platform-i18n.ts` 代码表（人工翻译，非机器翻译；**不在后台**）；翻译失败回退 en，不空白 ✅ | △ |
| 阿拉伯语 RTL：导航顺序、对齐、图标方向、表格、表单；Logo 本身不镜像 | ✅ 根布局 `dir="rtl"`（`app/[locale]/layout.tsx`）+ `app/[locale]/rtl.css`（导航/Logo 轨道/方向箭头 `.dir-arrow`）；2026-11-25 浏览器复验 /ar RTL 正确 | ✅（以 2026-11-25 复验为准；本轮未重跑） |
| 可访问性：键盘可操作、焦点可见、图片有 alt、颜色对比足够；`prefers-reduced-motion` | 图片有 alt ✅；Logo 动效尊重 `prefers-reduced-motion`（品牌主题 `animation_enabled` 开关）；OKX 对比度 19.44:1 ✅；键盘焦点可见性未在本轮逐项核查 | △（焦点 ❓） |

---

## 8. 验收清单对照（文档 §7，12 项）

| # | 文档验收项 | 结论 | 依据 |
|---|---|---|---|
| 1 | 前台 31 家全部存在，分类 10/10/11 | ✅ 通过（数量） | D1 实查 31 行；唯 Trust/Aster 命名与文档冲突（§10） |
| 2 | 31 个 Logo 一一对应，无错图/变形/模糊/白边/破图/错误占位 | △ 部分通过 | 31 文件齐全、SHA 各异、逐家差异化设计；但**非官方 Logo**（文档要求官方）；像素级目视验收本轮未做 ❓ |
| 3 | 桌面/平板/手机无横向溢出，卡片不重叠，文字不截断 | ❓ 未验证 | 本轮未跑浏览器；2026-11-26 Playwright 360px 复验通过（奖励卡无溢出） |
| 4 | 卡片悬浮/聚焦/点击/横向滑动正常；移动端纵向滚动不受阻 | △ 部分未通过 | 悬浮仅边框变色，无上移 2–4px、无 Logo ×1.03；横向滑动（Logo 轨道/导航）有 `touch-action: pan-x` 处理；聚焦 ❓ 未验证 |
| 5 | 每家有独立详情页，内容与类别相符 | △ 部分通过 | 31 个独立详情页 ✅；但 7 区模板缺 3 区（参与条件、操作指引、风险披露），奖励区 30/31 为空 |
| 6 | 奖励金额/期限/条件均有可追溯官方来源；未核实明确标记，不编造 | ✗ 未通过 | 无来源 URL/核验日期/核验人字段；仅 BC.GAME 有内容且无来源记录；其余为空状态（诚实但无内容） |
| 7 | 后台可新增/编辑/上下架/排序/替换 Logo/维护奖励和链接 | △ 部分通过 | 除 Logo 替换（仅填路径，无上传）与批量导入/导出外均可 |
| 8 | 后台保存后前台正确更新；无缓存导致的长期旧数据 | ✅ 通过 | `revalidate=60` + 写接口 `revalidateHome()` 主动失效；2026-11-26 实测通过 |
| 9 | 九种语言切换正常；阿拉伯语 RTL 正常；缺译有回退 | ✅ 通过 | 字典 473 key × 9 一致；RTL 复验通过；回退 en 并标注（2026-11-26） |
| 10 | 广告位、趣站、资讯、底部八个社区入口及原有功能未被误删 | △ 部分通过 | 广告位 6 个在；趣站/资讯按既定决策下线（非误删，见 §10）；社区入口仅 Telegram 有真实链接，TikTok/YouTube 为占位 URL（§9 缺陷） |
| 11 | 权限控制、表单校验、审计日志、错误处理、备份策略正常 | △ 部分通过 | 权限/校验/审计 ✅；备份为人工流程，无自动备份与恢复演练（G11） |
| 12 | 完成 typecheck、lint、测试、生产构建；部署后线上 PC/H5 回归 | △ 部分通过 | 本轮实测：`tsc --noEmit` 0 错误 ✅；`vitest run` 383/383 ✅；ESLint 全量本轮未跑（历史问题：共享机内存不足，全量 lint 会 OOM，改动文件 0 错误）；生产构建本轮未重跑；线上 PC/H5 回归本轮未做 |

---

## 9. 差距清单（按优先级排序）

### P0 — 需用户决策后才能动手（四处冲突，见 §10）

| # | 差距 | 影响 |
|---|---|---|
| P0-1 | Chain DEX 第 10 家：文档 Trust vs 线上 Aster | 平台清单、Logo、详情页、FAQ、奖励、Affiliate 全部随之而变 |
| P0-2 | Logo 路线：官方 Brand Kit vs JB8.ai 二次设计 | 31 个 Logo 资源全部重做或保留；涉及授权申请与合规 |
| P0-3 | 导航：文档 7 项 vs 现行 3 项 | 首页结构、路由、分类入口全部随之而变 |
| P0-4 | 趣站分享与资讯：文档要求完整保留 vs 现行已取消（V3.5/V3.8） | 是否恢复两大模块 |

### P0 — 不依赖决策、可立即排期（内容真实性）

| # | 差距 | 说明 |
|---|---|---|
| P0-5 | 奖励无来源与核验字段 | `platform_rewards` 缺 `source_url` / `verified_at` / `verified_by`；后台表单亦无；需新迁移 + 表单 + 前台展示（“资料最后核验时间”） |
| P0-6 | 30/31 平台无奖励内容 | 仅 BC.GAME 有 9 语言奖励；其余 30 家为空状态。内容需按当前网上信息逐家核实后录入（另有奖励调研并行进行，覆盖 31 家 + Trust 候选） |
| P0-7 | 详情页缺 3 个区域 | 参与条件、操作指引、风险披露三区完全缺失；需新表/字段 + 后台编辑 + 前台模板 |

### P1 — 功能与体验缺口

| # | 差距 | 说明 |
|---|---|---|
| P1-1 | Logo 无上传/替换/回滚能力 | 无上传接口与存储（R2 未开通）；后台仅 `logo_path` 文本框 + 预览；`logo_kind` 切换无入口 |
| P1-2 | 平台简介多语言后台不完整 | `platform_translations` 仅 zh-CN + ar 两行/平台；其余 7 语言描述在代码表 `lib/platform-i18n.ts`，后台改不了 |
| P1-3 | 首页缺两大区 | 无“三大分类”区块、无“奖励精选区”（文档 §3.1-5/6） |
| P1-4 | 分类页桌面仅 2 列卡片 + 榜单边栏 | 文档要求 3–4 列纯网格；卡片无奖励/特色摘要 |
| P1-5 | 卡片悬浮动效不达标 | 无上移 2–4px、无 Logo ×1.03；焦点可见性未验证 |
| P1-6 | 社区入口数据缺陷 | TikTok、YouTube 的 `communities.url` 填的是后台管理页地址且 `enabled=1`，前台会渲染并链向 `/admin/communities`（`components/CommunityBar.tsx` 只校验 `isHttpUrl`）；X/Facebook/Instagram/Threads/WhatsApp 无链接 |
| P1-7 | 详情页缺“资料最后核验时间” | `platforms` 表无核验时间字段；品牌头部无此显示 |
| P1-8 | 奖励单条限制 | `UNIQUE(platform_id, locale)`，每平台每语言仅 1 条活动；无起止时间、适用地区、名额字段 |

### P2 — 后台与工程缺口

| # | 差距 | 说明 |
|---|---|---|
| P2-1 | 广告主无独立表（G13） | 广告主由素材 `advertiser` 字段聚合；同名打字会重复、改名须逐条改、无联系方式/状态/结算信息；正确做法需新表 + 外键 + 回填，涉结算归属链，须单独一轮 |
| P2-2 | 平台公告为孤儿功能（G4） | 后台可增删改 `platform_announcements`，前台详情页不渲染（已被奖励区替换）；0 行数据 |
| P2-3 | 趣分享后台孤儿（G9） | 后台可新增/审核趣站，前台入口已取消（`/sites/**` 301 到社区，提交接口 410 Gone） |
| P2-4 | 批量导入/导出缺失 | 平台管理无批量导入/导出；仅设置页有配置 JSON 导出 |
| P2-5 | 详情页内容后台缺口 | 步骤、风险提示、SEO 标题/描述、封面图无编辑入口；相关平台自动推荐不可配；推广按钮标签走词典 |
| P2-6 | 备份为人工流程（G11） | 无自动备份/一键恢复；恢复演练未做 |
| P2-7 | 搜索权重与匹配规则无后台开关（G8 剩余） | 范围与结果上限已可配；匹配规则与排序权重仍写死在 `lib/search.ts` |
| P2-8 | 通知仅中文、无代发/群发入口（G10 剩余） | 送达链路真实，但标题/正文只写中文；后台无群发入口 |
| P2-9 | 断点覆盖不完整 | 360/390/1440 无专用断点（Tailwind 默认断点 + 流式布局） |
| P2-10 | 页脚无社区入口 | 社区入口只在首页；页脚仅版权/风险/政策链接 |

---

## 10. 四处冲突 — 现状事实（供用户定夺，本轮未改任何一处）

### 冲突 1：Chain DEX 第 10 家 — Trust vs Aster

- **文档**：Chain DEX 第 10 家为 **Trust**（§2 清单）。
- **现行**：D1 `platforms` 第 10 家为 **Aster**（`aster`，2026-11-25 已定决策：Trust 不加；Aster 官网 `asterdex.com` 已核验；`public/platforms/aster.svg` 已上线；FAQ 837 行与 Affiliate 调研均含 Aster、无 Trust）。
- **若改 Trust**：需新增平台行 + Logo + 详情页 + FAQ（31×9×3 中 27 行）+ 奖励 + Affiliate 入口，并处理 Aster 下线（软删除、链接、榜单、点击数据）。
- **用户 2026-11-27 20:24 决定**：四处冲突由用户自己定，实施暂缓。

### 冲突 2：Logo 来源 — 官方 Brand Kit vs JB8.ai 二次设计

- **文档**：优先官方 Brand Kit / 官方 SVG，不得凭印象重绘、不得 AI 生成近似 Logo 冒充官方商标（§2.1）。
- **现行**：31 家全部为 JB8.ai 二次设计（原创几何图形 + 文字字标，`docs/TRADEMARK.md` / `docs/BRAND_ICONS_V3.1.md`；2026-11-25 既定决策：直接二次设计，不等授权；后台保留 `logo_path` 替换位）。
- **事实补充**：现行 Logo 未使用任何官方 Logo 文件；品牌主色取自各平台公开品牌色（`lib/data/brands.ts` 核验）；详情页有二次设计免责标注。用户 2026-11-27 20:24 强调：**31 家 Logo 必须准确，禁止 AI 伪造商标**。
- **若改官方路线**：需逐家确认 Brand Kit 下载入口与授权条款，替换 31 个 SVG（容器改为 72×72 方形体系），并补上传/校验/回滚能力（目前无）。

### 冲突 3：导航 — 文档 7 项 vs 现行 3 项

- **文档**：首页、CEX、Chain DEX、Crypto Casino、趣站、资讯（§3.1-1，7 项）。
- **现行**：首页 / 趣社区 / Web3 App（3 项，D1 `nav_items` 驱动，后台可编辑；V3.5/V3.8 最终决定）。分类入口在 `/apps` 总览页与分类页；资讯已并入趣社区官方置顶帖。
- **若改 7 项**：导航、首页结构、路由（恢复 `/category/[type]`、`/news`）、分类页入口全部要动。

### 冲突 4：趣站分享与资讯 — 文档要求保留 vs 现行已取消

- **文档**：趣站分享、资讯内容、社区生态入口完整保留，不得在改版时删除（§3.1-8）。
- **现行**：趣站分享前台入口全部移除（V3.5/V3.8 决定；`/sites/[slug]` 301 到趣社区，提交接口 410 Gone；D1 `fun_sites` 9 行保留为归档数据）；资讯列表页 301 到趣社区（`app/[locale]/news/route.ts`），`articles` 表 0 行；首页“资讯精选”改为趣社区官方置顶帖。
- **后台残留**：`/admin/sites` 仍可管理趣分享（G9）与资讯公告（`articles` CRUD，来源为官方置顶帖）。

---

## 11. 已实现的部分（对照文档的完成度总览）

- **平台清单**：31 家在库，分类 10/10/11，名称拼写与文档一致（除 Trust/Aster 一处）；每家有独立详情页（用户强调点 2 已满足）。
- **详情页基础**：品牌头部、奖励卡、FAQ（837 行，9 语言）、用户评价（审核 + 官方回复 + 举报）、关联平台、官方/推广双按钮、受控 Affiliate 跳转。
- **奖励机制**：奖励表 + 后台编辑（按平台、按语言）+ 前台奖励卡 + 单行免责小字；BC.GAME 内容真实（来源 第三方评测 评测，2026-11-26 核查）。
- **后台运营能力**：平台/奖励/FAQ/广告/弹窗/榜单/社区/积分/等级/用户/链/SEO/文字/导航/排布/品牌主题/展示数据编辑，基本全部可控（对应表 `docs/FRONTEND_BACKEND_MAP.md`，44 项）；写接口服务端鉴权 + 审计日志；前台保存后即时生效。
- **多语言与 RTL**：9 语言字典 473 key 一致；浏览器语言自适应（不用 IP）；阿拉伯语 RTL；回退 en 且标注；vi 已下线重定向。
- **广告与 Affiliate**：6 个广告位 + 素材/活动/排期/报表 + 弹窗（单条、5 秒、每天 1 次）+ Affiliate 点击追踪与回传结算；31 家 Affiliate 入口已于 2026-11-27 逐家核实（24 家有真实入口，7 家无公开计划）。
- **区块链浏览器**：21 链，地址/交易/区块/Token 查询，真实数据，不可连的链隐藏。
- **工程质量（本轮实测）**：`tsc --noEmit` 0 错误；`vitest run` 26 文件 383/383 通过。ESLint 全量与生产构建本轮未重跑（历史：全量 lint 共享机内存不足会 OOM；2026-11-26 部署时改动文件 0 错误、构建通过）。

---

## 附录 A：盘点方法与依据文件

- 代码：`app/[locale]/page.tsx`、`app/[locale]/layout.tsx`、`app/[locale]/platform/[slug]/page.tsx`、`app/[locale]/apps/[category]/page.tsx`、`app/[locale]/apps/page.tsx`、`app/[locale]/apps/PlatformCard.tsx`、`components/Header.tsx`、`components/Footer.tsx`、`components/CommunityBar.tsx`、`components/LogoTrack.tsx`、`lib/content.ts`、`lib/rewards.ts`、`lib/i18n.ts`、`lib/platform-i18n.ts`、`app/admin/platforms/page.tsx`、`app/admin/platforms/rewards/page.tsx`、`app/globals.css`、`app/[locale]/rtl.css`。
- 数据：线上 D1 实查（`platforms`/`platform_rewards`/`platform_faqs` 计数与备份一致）+ `~/workspace/jb8-ai-backups/d1-jb8-ai-20261127-2009.sql`。
- 文档：`docs/BRAND_ICONS_V3.1.md`、`docs/TRADEMARK.md`、`docs/FRONTEND_BACKEND_MAP.md`（E 组 2026-11-26）、`docs/ACCEPTANCE_CHECKLIST.md`、`docs/TRANSLATION_AUDIT.md`、`docs/DELIVERY_REPORT_V38.md`。
- 未做：未改代码、未动数据库、未部署、未提交 Git；未跑浏览器/真机（§8 中 ❓ 项需线上 PC/H5 回归时复核）。

## 附录 B：建议的实施阶段（按文档 §8，仅供用户定夺后参考）

1. **品牌资源与图标**：先定冲突 2（官方 vs 二次设计）；若走官方，逐家取 Brand Kit + 补上传/校验/回滚；同时修 P1-6（TikTok/YouTube 占位链接）。
2. **首页与分类页**：先定冲突 3/4；补奖励精选区、三大分类区块、分类页 3–4 列网格与卡片奖励摘要、卡片悬浮动效。
3. **31 家详情页模板与内容结构**：补参与条件/操作指引/风险披露三区 + 核验时间 + 奖励结构化字段（来源 URL、核验日期/人、起止时间、适用地区、多条活动）；30 家奖励内容按当前网上信息逐家核实录入。
4. **后台平台/奖励/Logo/链接/多语言管理**：Logo 上传、批量导入/导出、简介多语言后台化、SEO/封面图/步骤/风险编辑、广告主独立表（G13 单独一轮）。
5. **响应式与 RTL**：补 360/390/1440 断点验证、焦点可见性核查、像素级 Logo 目视验收。
6. **测试、构建、部署与线上复验**：全量 typecheck/ESLint/测试/生产构建 + 线上 PC/H5 回归 + 验收清单逐项打勾。
