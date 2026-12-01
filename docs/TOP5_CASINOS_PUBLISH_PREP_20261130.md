# Top-5 加密赌场篇 · 发布准备文档（只做准备，不发布）

- 日期：2026-11-30
- 范围：**只做赌场篇**（slug `top-5-crypto-casinos-2026`，分类 `casino-review`）。交易所篇、成人篇不动。
- 依据：用户 2026-11-30 09:17 批准（三篇翻译 + 发布 + 广告 + SEO 测试）；翻译已全部完成（57 个新文件）；`docs/TOP5_BATCH_PREP_20261130.md` §5–§8（发布/广告/SEO 缺口清单）；模板对照已发布 Asian 篇。
- 性质：**只做准备，不发布、不部署、不动 D1、不碰 Logo 与 staging 实拍。** 用户点头后按 §6 顺序动手。

## 0. 结论先行

| 项 | 实情 |
|---|---|
| 发布包 | ✅ 齐全：`docs/drafts/top5-crypto-casinos-2026-import.json`（1 篇 + 9 翻译行，103,718 字符），按 `POST /api/admin/cms-articles/import` 的 `parseImportBody` 格式组装；Python 复核（对照 `lib/cms-articles.ts` 的 `parseImportDraft` / `validateSeo` 规则）0 错误 |
| 逐项核对 | ✅ 10/10 语言通过（见 §1.2）：slug / 分类 / publish_at / SEO 长度 / 关键词 / 正文与 .md 逐字一致 / 正文无 http 与域名 / Duelbits 残留提示句 10 语言齐全 |
| 分类 | ✅ `casino-review` 在 `CMS_CATEGORIES` 中已存在，是三篇里唯一分类不缺的 |
| 域名 | ✅ 已核实：`wrangler.toml` `[vars]` 的 `NEXT_PUBLIC_SITE_URL` = `https://jb8-ai.tronglanh39.workers.dev`；2026-11-30 12:28 实测线上 Asian 篇 canonical 与 `og:url` 均为 workers.dev，全页无 `jb8.ai` 残留（见 §3.5） |
| 封面图 | ✅ 已定（用户 2026-11-30 12:39）：SVG 文字封面手写设计——`public/articles/top5-crypto-casinos-2026/cover.svg` + `cover.png`（2048×1152，已目视核对）；导入包 10 语言 `image.src` 已填，9 创意 `image_url` 已填。成人篇封面同批完成（`top5-adult-video-sites-2026/cover.svg` + `cover.png`，中文 JSON `image.src` 已填）。 |
| 广告 | ⚠️ 清单齐全但不可执行：9 创意 + 45 活动已列成 `docs/drafts/top5-crypto-casinos-2026-ads.json`，起止日、优先级、封面图均为 TBD，未编任何值 |
| 文章页内 D 位 | ❌ 缺：通用分支无 `<AdSlot>` 挂载，需 1 处代码改动（B3），未做 |
| 弹窗 | ✅ 已定（用户 2026-11-30 12:31）：方案 B 轮换——Asian 篇与赌场篇按时间段轮换弹窗内容，同一时间只有一篇；需另写轮换执行表，无现成机制，切换周期待定 |
| SEO 代码缺口 | ❌ 缺（通用分支）：OG `url`、OG 图片、Twitter 卡片、全部 JSON-LD、robots 指令——需代码改动（B2），未做 |
| Sitemap | ❌ 缺：只硬编码 Asian 一篇，需加赌场篇 10 条（§3.4 已列出，代码改动 B4，未做） |
| ru | ⚠️ 可导入、不可后台编辑：`parseImportBody` 不校验 locale 白名单，ru 翻译行可入库；但 `CMS_LOCALES`（`lib/cms-articles.ts:50` 与 `ArticleForm.tsx`）不含 ru，后台表单无法新建/编辑 ru 行；`/ru` 文章页回退链为 `[ru, en]`，ru 行一旦发布即向 ru 用户展示 |

## 1. 发布包

### 1.1 文件

| 文件 | 内容 | 大小 |
|---|---|---|
| `docs/drafts/top5-crypto-casinos-2026-import.json` | 导入包：顶层 zh-CN 样稿 + `translations[]` 9 行（zh-TW/en/ko/ja/ar/th/es/fr/ru），每行 21 键原样取自对应翻译稿 `.json`（`slug/category/locale/seo_title/meta_description/keywords/longtail/search_intent/h1/subtitle/author/publish_at/image/risk_disclosure/affiliate_disclosure/platform_card_slug/body_markdown/faq/internal_links/external_sources/sponsor_images`） | 168,114 字节 |
| `docs/drafts/top5-crypto-casinos-2026-ads.json` | 广告清单（机器可读草稿）：9 创意 + 45 活动，起止日/优先级/`image_url` 为 null（TBD），见 §4 | 28,150 字节 |
| 源稿（只读，未改） | `docs/drafts/top5-crypto-casinos-2026.{md,json}` + 9 语言 `.md/.json`，共 19 个文件 | — |

导入方式：`POST /api/admin/cms-articles/import`，请求体 `{ drafts: [ <本包唯一对象> ] }`（`parseImportBody` 接受单篇对象或 `{ drafts: [...] }`）。导入恒为 `draft`，须走审核才能发布；slug 重复时单篇失败不影响其余（本包只有一篇）。

发布硬门槛（`app/api/admin/cms-articles/[id]/route.ts` PATCH）：文章 `status → published` 要求至少一个翻译行 `status='published'`，否则 400；首次发布自动填 `publish_at`。导入后执行顺序：翻译行逐一审核 → `published`，再文章 `draft → in_review → published`（或排期 `scheduled` + `scheduled_at`）。

### 1.2 逐项核对结果（10/10 通过）

核对方法：Python 从磁盘重读 10 个 `.json` + 10 个 `.md`；`.md` 去掉 11 行 front-matter 与 `# H1` 行后与 `body_markdown` 逐字比对；SEO 限值按 `validateSeo`（标题 ≤70、Meta ≤160、关键词 1–10 条、longtail ≤10 条）；残留句按 Duelbits 收尾段逐语言核对。

| 语言 | slug | 分类 | publish_at | 标题/字符 | Meta/字符 | 关键词 | longtail | 段落 | H2 | .md=JSON | 正文 http | 正文域名 | Duelbits 残留句 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| zh-CN | top-5-crypto-casinos-2026 | casino-review | 2026-11-30T13:00:00+08:00 | 54 | 79 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅“安全事件提醒玩家保持清醒……” |
| zh-TW | 同上 | 同上 | 同上 | 54 | 79 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅ 同义繁体句 |
| en | 同上 | 同上 | 同上 | 69 | 152 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅“Security incidents remind players to stay alert……” |
| ko | 同上 | 同上 | 同上 | 61 | 113 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅“보안 사건은 플레이어에게 경각심을 일깨우지만……” |
| ja | 同上 | 同上 | 同上 | 57 | 103 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅“セキュリティ上の出来事はプレイヤーに冷静さを促すが……” |
| ar | 同上 | 同上 | 同上 | 68 | 152 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅“فالحوادث الأمنية تذكّر اللاعبين بضرورة البقاء يقظين……” |
| th | 同上 | 同上 | 同上 | 63 | 145 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅“เหตุการณ์ด้านความปลอดภัยเตือนให้ผู้เล่นตื่นตัวอยู่เสมอ……” |
| es | 同上 | 同上 | 同上 | 69 | 147 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅“Los incidentes de seguridad recuerdan a los jugadores que deben mantenerse alerta……” |
| fr | 同上 | 同上 | 同上 | 70 | 139 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅“Les incidents de sécurité rappellent aux joueurs de rester vigilants……” |
| ru | 同上 | 同上 | 同上 | 68 | 132 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅“Инциденты в сфере безопасности напоминают игрокам……” |

补充核对：

- `faq` / `internal_links` / `external_sources` / `sponsor_images` 10 语言全部 `[]`（短版交付）；`platform_card_slug` 10 语言全部 `''`；`image.src` 10 语言全部 `''`，`image.alt` 为各语言本地化标题（见 §3.2）。
- 作者按语言本地化（zh-CN “JB8.ai 内容运营组”；en “JB8.ai Content Team”；ko/ja 为“콘텐츠 운영팀 / コンテンツ運営チーム”，与 Asian 篇的“콘텐츠팀 / コンテンツチーム”不同，以本次翻译指令为准）。
- 副标题长度：es 196、fr 180、ru 177，均 ≤200（`validateSubtitle` 上限，逐语言核对通过；en 149、ar 161、th 144）。
- 法语 `seo_title` 恰为 70 字符（上限，无余量）；en `meta_description` 152 字符。
- 三句残留提示句中，赌场篇只有 Duelbits 一句适用；交易所篇的两句（Bybit、Binance）不在本篇，不适用。
- 未核实事实 12 项（翻译时照实译出，未纠正、未补来源，正文未加“未核实”标记；发布前用户可逐项复核）：BC.GAME 牌照到期日未写入正文（2027-10-01 之说未核实）；莱斯特城终止日期 2026-11 未具名；Duelbits 榜单（49 家、总分第一、赔付满分）未具名；Rainbet 链上存款行业前三无来源；Shuffle 游戏数口径不一（自研十余款、第三方数千款，均为约数）；Stake“规模最大、赞助最强”、BC.GAME“规模仅次于头名、币种最广”等最高级断言无数据支撑；Shuffle“各大榜单前五”未具名、桑德兰首秀日期未核实；Rainbet Kick 首家赞助、NiP 首秀日期未核实；Duelbits 过往赞助只给姓氏（McGregor、Suárez，未补全名）；Duelbits 安全事件未说明性质/时间；Stake F1 车队全名未写。

## 2. 导入后还需补的文章级字段（导入包里没有，需在后台或后续步骤填）

- `related_articles_json`：四篇 Top-5 互链。导入包未填（其余三篇尚在准备/未发布，目标 slug 只有 Asian 篇 `top-5-asian-online-casinos-2026` 已发布）。发布时在后台补：`["top-5-asian-online-casinos-2026", "top-5-crypto-exchanges-2026", "top-5-adult-video-sites-2026"]`（后两者待其发布后才有效，勿提前链向未发布页）。
- `brand_links_json`：通用分支不渲染（`brandLinksOf` 只认 Asian 五品牌 key），本篇不需要；五家品牌官网链接在正文收尾“去官网看一看”处为文字提及，无外链（正文 0 个链接，符合“文案里不放三方链接”规则）。
- `featured_image` / `image_alt`：封面图缺失（§3.2），导入后 `featured_image` 为空；封面做好后在后台补填，OG 图片随之生效（需 B2 代码改动先行）。
- `risk_disclosure` / `affiliate_disclosure`：10 语言均已在翻译稿中提供，随导入入库（18+ 与理性参与声明各语言齐全）。

## 3. SEO 准备

### 3.1 通用分支现状（`app/[locale]/articles/[slug]/page.tsx` `generateMetadata`，已读代码核实）

| 项 | 状态 | 说明 |
|---|---|---|
| title / description / keywords | ✅ 已有 | 读 `translation.seo_title \|\| h1` / `meta_description` / `keywordsOf` |
| canonical（自指，每语言） | ✅ 已有 | `${SITE_URL}/${locale}/articles/${slug}` |
| hreflang 全语言 + x-default | ✅ 已有 | 循环 `LOCALES`（10 语言，含 ru）+ `x-default=/en` |
| OG title / description / type=article | ✅ 已有 | 通用分支有 |
| OG `url` | ❌ 缺 | 仅专题分支（Asian）有；通用分支无 |
| OG image | ❌ 缺 | 通用分支无 `images`；且封面图本身缺失（双重缺口） |
| Twitter 卡片 | ❌ 缺 | 通用分支无 `twitter` 字段；`lib/seo.ts` 的 `pageSeo`（含 Twitter `summary_large_image` + robots）未被文章详情页使用 |
| JSON-LD Article + BreadcrumbList | ❌ 缺 | 仅专题分支经 `top5JsonLd` 输出；通用分支零 JSON-LD |
| JSON-LD FAQPage | 不适用 | `faq_json` 为空，Asian 行为是不输出 FAQPage |
| robots（index/follow） | ❌ 缺 | 文章详情页无 robots 指令；默认可索引。草稿/未发布页走 `notFound()`，无索引风险 |
| H1（每语言） | ✅ 已有 | 渲染 `translation.h1 \|\| seo_title` |

### 3.2 待接入字段值（代码改动 B2 时直接用，不用再查）

基础地址（已核实，见 §3.5）：`SITE_URL = https://jb8-ai.tronglanh39.workers.dev`。

- **Canonical / OG url（10 条，每语言 1 条）**：
  - `https://jb8-ai.tronglanh39.workers.dev/zh-CN/articles/top-5-crypto-casinos-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/zh-TW/articles/top-5-crypto-casinos-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-crypto-casinos-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/ko/articles/top-5-crypto-casinos-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/ja/articles/top-5-crypto-casinos-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/ar/articles/top-5-crypto-casinos-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/th/articles/top-5-crypto-casinos-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/es/articles/top-5-crypto-casinos-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/fr/articles/top-5-crypto-casinos-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/ru/articles/top-5-crypto-casinos-2026`
- **OG image / Twitter image**：TBD——取决于封面图。封面路径沿用 Asian 范式：`/articles/top5-crypto-casinos-2026/cover.svg`（本站自有设计，不挪用品牌官方图片与商标图形）。封面未做之前，`images` 不可填占位 URL。
  - 各语言 `image.alt`（已随翻译稿提供，封面做好后直接用）：zh-CN“2026年全球五大加密赌场”；zh-TW“2026年全球五大加密賭場”；en“Top 5 Crypto Casinos in the World 2026”；ko“2026 세계 5대 크립토 카지노”；ja“2026年世界5大クリプトカジノ”；ar“أفضل 5 كازينوهات كريبتو في العالم 2026”；th“5 คาสิโนคริปโตชั้นนำของโลก 2026”；es“Los 5 grandes casinos de criptomonedas del mundo en 2026”；fr“Top 5 des casinos crypto dans le monde en 2026”；ru“Топ-5 крипто-казино мира 2026”。
- **Twitter 卡片**：`twitter: { card: "summary_large_image", title: <各语言 seo_title>, description: <各语言 meta_description>, images: [封面 URL] }`（仿 `lib/seo.ts pageSeo`；封面未定前 `images` 留空，不得编 URL）。
- **JSON-LD Article（每语言 1 份，`top5JsonLd` 同款字段）**：
  - `@type: Article`；`headline` = 各语言 `seo_title`；`description` = 各语言 `meta_description`；`image` = `[SITE_URL + 封面路径]`（封面未定前留空数组，不得编）；`author` = `{ "@type": "Organization", "name": <各语言 author>, "url": SITE_URL }`；`datePublished` = `2026-11-30`；`dateModified` = 发布时 `updated_at` 日期（导入时未知，发布后填实际值）；`mainEntityOfPage` = 对应语言 canonical URL。
  - **JSON-LD BreadcrumbList**：`Home（SITE_URL/{locale}）> 文章（SITE_URL/{locale}/articles）> <各语言 h1>`，每语言 1 份。
  - **JSON-LD FAQPage**：不输出（`faq` 为空）。

### 3.3 代码改动清单（只列计划，未动手）

| 顺序 | 文件 | 改动大纲 |
|---|---|---|
| B2 | `app/[locale]/articles/[slug]/page.tsx`（通用分支） | ① `generateMetadata` 补 OG `url` + `images: [featured_image]`；② 补 Twitter 卡片（仿 `lib/seo.ts pageSeo`）；③ 正文补 JSON-LD（通用版 Article + BreadcrumbList，可抽新函数 `lib/article-jsonld.ts`，勿复用 `top5JsonLd`——其 `about` 写死 Asian 五品牌、`url` 写死 `TOP5_SLUG`、封面写死 Asian `cover.svg`） |
| B3 | 同上（通用分支正文） | 挂载文章页内 D 位：`<AdSlot slot="D" locale={l} />`（仿 `Top5CasinosArticle.tsx:240` 位置）。不改 `Top5CasinosArticle`（Asian 专用） |
| B4 | `app/sitemap.ts` | 把硬编码的单篇 Asian 改为数组循环，加赌场篇 10 条（见 §3.4）。`/explorer` 是否入 sitemap 另议，与本篇无关 |

### 3.4 Sitemap 需加的 10 条

在现有 Asian 条目后加赌场篇条目（同款式：`changeFrequency: "weekly"`，`priority: 0.8`，`alternates.languages` 为全语言 hreflang）：

- `https://jb8-ai.tronglanh39.workers.dev/zh-CN/articles/top-5-crypto-casinos-2026`
- `https://jb8-ai.tronglanh39.workers.dev/zh-TW/articles/top-5-crypto-casinos-2026`
- `https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-crypto-casinos-2026`
- `https://jb8-ai.tronglanh39.workers.dev/ko/articles/top-5-crypto-casinos-2026`
- `https://jb8-ai.tronglanh39.workers.dev/ja/articles/top-5-crypto-casinos-2026`
- `https://jb8-ai.tronglanh39.workers.dev/ar/articles/top-5-crypto-casinos-2026`
- `https://jb8-ai.tronglanh39.workers.dev/th/articles/top-5-crypto-casinos-2026`
- `https://jb8-ai.tronglanh39.workers.dev/es/articles/top-5-crypto-casinos-2026`
- `https://jb8-ai.tronglanh39.workers.dev/fr/articles/top-5-crypto-casinos-2026`
- `https://jb8-ai.tronglanh39.workers.dev/ru/articles/top-5-crypto-casinos-2026`

注：现行 `app/sitemap.ts` 的计数公式为 `10 × (8 + N)`（N = 平台数），与记忆中的“531 条”对不上（43 平台应为 510）；531 很可能是旧数或含其他来源，需线上实测复核，不能直接引用。本篇发布后 sitemap 增加 10 条。

### 3.5 域名核实（本次已核实，不再是未核实项）

- 代码：`lib/seo.ts:25-26` 默认 `https://jb8.ai`，环境变量优先；`wrangler.toml` `[vars]` 已设 `NEXT_PUBLIC_SITE_URL = "https://jb8-ai.tronglanh39.workers.dev"`（生产部署配置）。
- 线上实测（2026-11-30 12:28，curl 公开页）：`https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-asian-online-casinos-2026` 返回 200，`rel="canonical"` 与 `og:url` 均为 `https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-asian-online-casinos-2026`，全页无 `jb8.ai` 字符串残留。
- 结论：生产 canonical / OG / sitemap 域名已是 workers.dev，赌场篇 §3.2 / §3.4 的 URL 可直接用；`jb8.ai` 只剩代码默认值，未生效。

## 4. 广告准备

### 4.1 亚洲篇现有配置（对照，`database/seed-top5-casinos-ads.sql` 已读）

- 创意 9 条（`crea-top5-<lang>`，9 语言，无 ru），`slot_id='slot-d'`，`status='approved'`，图片均为本站自有封面 `/articles/top5-casinos-2026/cover.svg`，`target_url` 已切 workers.dev。
- 活动 45 条（`camp-top5-<a–e>-<lang>`，5 位 × 9 语言），`priority=20`，`device='all'`，排期 2026-11-28 → 2027-05-28。
- 弹窗 9 行（`popup_ad`，`id='popup'`，中央、延迟 5 秒、每天最多 1 次、`pages='all'`、`devices='all'`、`enabled=1`），同排期。

### 4.2 赌场篇缺的 9 创意 + 45 活动（清单，见机器可读文件）

完整清单：`docs/drafts/top5-crypto-casinos-2026-ads.json`（9 创意 + 45 活动，id 唯一性已校验）。

- **创意（9 条，9 语言，无 ru——与 Asian 口径一致；ru 广告是全站缺口，见 §5）**：id `crea-casinos-<lang>`（`zh-cn / zh-tw / en / ko / ja / ar / th / es / fr`）；`slot_id='slot-d'`；`advertiser='JB8.ai'`；`title` = 各语言 `seo_title`；`body` = 各语言 `subtitle`；`target_url` = `https://jb8-ai.tronglanh39.workers.dev/{locale}/articles/top-5-crypto-casinos-2026`；`image_url` = **TBD（封面图未做）**；`status` = **TBD（Asian 范式为 `approved`，须封面做好 + 用户点头后才置为可投放）**。
- **活动（45 条，5 位 × 9 语言）**：id `camp-casinos-<a–e>-<lang>`；`slot_id` 对应 `slot-a` / `slot-b` / `slot-c` / `slot-d` / `slot-e`；`creative_id` 对应本篇创意；`device='all'`；`weight=1`（Asian 同款）；`starts_at` / `ends_at` = **已定（用户 2026-11-30 12:34）：跟亚洲篇同排期，2026-11-30（发布日）→ 2027-05-28**；`priority` = **已定方向（用户 2026-11-30 12:32）：亚洲篇优先、赌场篇靠后，即赌场篇 priority 低于 Asian 的 20，具体数值 seed 时定；同 priority 互相顶替的问题由分级解决**；`status` = **TBD（Asian 范式为 `active`，须用户定排期后才激活）**。
- 封面图未做之前，创意与弹窗的 `image_url` 均不可填（不得用 Asian 封面或他站图顶替）。

### 4.3 两个阻塞点（未擅自决定）

**阻塞点 1 — 文章页内 D 位未挂载（代码改动 B3）。**
通用分支（`app/[locale]/articles/[slug]/page.tsx` 非 TOP5 slug 路径）正文只有 `<CmsArticleView>`（浏览量统计），没有任何 `<AdSlot>`。只有 Asian 专用组件 `components/Top5CasinosArticle.tsx:238-240` 挂了 `<AdSlot slot="D" />`。即：赌场篇若走通用分支发布，**文章页内将无广告**，除非做 B3 改动（通用分支加 `<AdSlot slot="D">`，三篇共用，1 处改动）。不改 `Top5CasinosArticle`（Asian 专用，品牌 chips/锚点写死 m88/bk8/fun88/pinnacle/mk，不可复用）。

**阻塞点 2 — 弹窗单槽位已被 Asian 篇占用。**
`lib/popup.ts`：`POPUP_ID='popup'`，全站只有 1 个弹窗；`popup_ad` 每个 locale 只有 1 行，9 行全被 Asian 篇占用（中央、延迟 5 秒、每天最多 1 次，2026-11-28 → 2027-05-28）。赌场篇无法各配一个弹窗。可选方案（需用户选其一）：

| 方案 | 做法 | 后果 |
|---|---|---|
| A. 替换 | 9 行 `INSERT OR REPLACE INTO popup_ad id='popup'` 改为赌场篇（标题/正文/封面/目标 URL 全换赌场篇，排期重定） | Asian 篇失去弹窗；Asian 篇的站外广告位（A–E）不受影响，仍可推广 |
| B. 轮换 ✅ 已选（2026-11-30 12:31） | 按时间段轮换弹窗内容（如 Asian 篇与赌场篇按周/月切换，需另写轮换执行表，无现成机制） | 两篇都能弹，但同一时间只有一篇；需有人定期执行切换；切换周期待定 |
| C. 放弃 | 赌场篇不做弹窗，只做 A–E 位 + 文章页内 D 位 | 推广力度弱于 Asian 篇，但零冲突、零执行成本 |

## 5. 还缺的用户决策（发布前必须定）

| # | 决策 | 现状 / 建议 |
|---|---|---|
| 1 ★ | 弹窗策略 | ✅ 已定：轮换（2026-11-30 12:31），切换周期待定 |
| 2 ★ | 广告优先级 | ✅ 已定：亚洲篇优先、赌场篇靠后（2026-11-30 12:32），赌场篇 priority 低于 20，具体数值待定 |
| 3 ★ | 广告排期 | ✅ 已定：跟亚洲篇同排期，2026-11-30（发布日）→ 2027-05-28（2026-11-30 12:34） |
| 4 ★ | 封面图 | `public/articles/top5-crypto-casinos-2026/cover.svg`（本站自有设计）由谁出、何时出；封面未定则 OG 图片、创意图、弹窗图全部无法填 |
| 5 | ru 是否与九语言同批发布 | ru 翻译行可随导入入库并向 `/ru` 用户展示（回退链 `[ru, en]`）；但后台表单无法新建/编辑 ru 行（`CMS_LOCALES` 不含 ru）。若 ru 延后，导入时可先不发布 ru 翻译行（保持 `draft`），ru 用户先看英文版 |
| 6 | 短版 vs 长版 | 本次按短版交付（FAQ / 参考资料 / 比较表全空）。如要补 7 条 FAQ + 参考资料，需另行撰写并逐语言翻译，`faq_json` 非空后 FAQPage JSON-LD 才会输出 |
| 7 | 相关文章互链 | 发布时在后台补 `related_articles_json`（见 §2）；其余两篇未发布前勿链向未发布页 |
| 8 | 12 项未核实事实 | 见 §1.2 末尾清单；发布前用户可逐项复核（不复核也可发，译文已照实译出、未加“未核实”标记） |

★ 为缺一不可开工的项（其中 1–4 直接卡住广告与 SEO 完整形态；5–8 可在发布后补，但须在发布前知会用户）。

## 6. 发布执行顺序（用户点头后，按此顺序做，本次未动手）

1. 用户决策（§5 的 1–4 项）→ 2. 封面图制作 → 3. 代码改动 B2–B4 本地验证（tsc / ESLint / build / 测试）→ 4. 部署代码到测试环境验收（OG / Twitter / JSON-LD / D 位 / sitemap 逐项）→ 5. 后台导入赌场篇（`docs/drafts/top5-crypto-casinos-2026-import.json`，draft）→ 6. 翻译行审核发布 + 文章审核发布（可先发 9 语言，ru 按 §5 第 5 项决定）→ 7. 执行广告 seed（测试环境先验 9 创意 + 45 活动，`serveAd` 各位实测）→ 8. 弹窗决策执行（§4.3）→ 9. 生产部署 + 线上逐项核对（10 语言抽查 + sitemap 计数 + 各广告位实测 + 弹窗实测）。

## 7. 本次核查记录

- 核查时间：2026-11-30 12:2x–12:3x；只读核查 + 生成 3 个新文件（导入包、广告清单、本文档）。未改线上文章代码、未动 D1、未碰 Logo 文件与 staging 实拍、未发布、未部署。
- 导入包校验：Python 复核对照 `parseImportDraft` / `validateSeo` 规则，0 错误；10 语言 `.md` 与 `.json` 正文逐字一致；正文无 http、无域名；Duelbits 残留句 10 语言齐全。
- 域名核实：线上 Asian 篇 canonical / og:url 实测为 workers.dev（§3.5）。
- 未核实项：线上 D1 中 Asian 篇 `related_articles_json` 当前值、弹窗/广告活动实际投放状态、sitemap 线上实际条数（531 之谜，需线上实测复核）；赌场篇 12 项事实（见 §1.2）。

## 8. 用户补充决定（2026-11-30 12:35）：全部放在资讯精选里

- 用户决定：三篇 Top-5 专题**全部放在首页“资讯精选”里**（不只是赌场篇）。
- 机制已核实（代码，不是推断）：首页资讯精选 = `getFeaturedArticleCards(db, locale, 4)`（`lib/cms-store.ts`），只读 CMS 已发布行，按 `publish_at` 倒序，最多 4 篇，按 slug 去重；“新文章发布后自动出现，不再只认一个 slug”。未批准的草稿绝不出现。
- 算数：三篇新文章 publish_at 均为 2026-11-30T13:00:00+08:00，加上已发布的亚洲篇，正好 4 篇，恰好占满 4 个卡位；之后再发新文章会按 publish_at 把旧的顶出去。
- 对发布流程的影响：不需要额外代码改动，发布即进入资讯精选；但分类缺口仍在——导入校验要求分类存在，交易所篇 `exchange-review`、成人篇 `fun-web-review` 不在 `CMS_CATEGORIES` 中，仍需补分类（或用户另定分类方案）才能入库发布。
- 封面图决定仍未定（§5 第 4 项）；ru 同批、短版 vs 长版、互链、12 项事实复核仍待定。
