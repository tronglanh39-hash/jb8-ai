# Top-5 数字货币交易所篇 · 发布准备文档（只做准备，不发布）

- 日期：2026-11-30
- 范围：**只做交易所篇**（slug `top-5-crypto-exchanges-2026`，分类 `exchange-review`）。赌场篇、成人篇不动。
- 依据：用户 2026-11-30 09:17 批准（三篇翻译 + 发布 + 广告 + SEO 测试）；翻译已全部完成；`docs/TOP5_BATCH_PREP_20261130.md` §2–§3（残留句与未核实事实）；模板对照已发布 Asian 篇与赌场篇发布准备文档 `docs/TOP5_CASINOS_PUBLISH_PREP_20261130.md`。
- 性质：**只做准备，不发布、不部署、不动 D1、不碰 Logo 与 staging 实拍、不改应用代码。** 用户点头后按 §6 顺序动手。

## 0. 结论先行

| 项 | 实情 |
|---|---|
| 发布包 | ✅ 齐全：`docs/drafts/top5-crypto-exchanges-2026-import.json`（1 篇 + 9 翻译行，172,534 字节），按 `POST /api/admin/cms-articles/import` 的 `parseImportBody` 格式组装；Python 复核（对照 `lib/cms-articles.ts` 的 `parseImportDraft` / `validateSeo` 规则）0 错误 |
| 逐项核对 | ✅ 10/10 语言通过（见 §1.2）：slug / 分类 / publish_at / SEO 长度 / 关键词 / 正文与 .md 逐字一致 / 正文无 http 与域名 / Bybit 与 Binance 两句残留提示句 10 语言齐全 |
| 分类 | ✅ `exchange-review` 已在 `CMS_CATEGORIES` 中（`lib/cms-articles.ts:24`，标签“交易所评测”）；分类 lane 已完成并验证 `parseImportBody` 0 错误。数据库侧迁移为 **`database/migration-052-cms-new-categories-20261130.sql`**（注意是 052，不是 051——051 已被俄语导航迁移占用，分类迁移原先写 051 是撞号，已改成 052）。⚠️ 迁移尚未部署，生产 D1 的 `cms_articles` CHECK 约束在 052 落地前仍不接受 `exchange-review`——生产导入须等 052 随下次部署落地（见 §1.3） |
| 域名 | ✅ 已核实：`wrangler.toml` `[vars]` 的 `NEXT_PUBLIC_SITE_URL` = `https://jb8-ai.tronglanh39.workers.dev`；赌场篇 2026-11-30 12:28 实测线上 Asian 篇 canonical 与 `og:url` 均为 workers.dev，全页无 `jb8.ai` 残留（本篇沿用该结论，本次未重复做线上实测，见 §3.5） |
| 封面图 | ✅ 已定且已核对：`public/articles/top5-crypto-exchanges-2026/cover.png`（2048×1152，1,058,485 字节；目视核对文字无错：“TOP 5 / 2026 加密交易所 / JB8.ai”）；导入包 10 语言 `image.src` 已填，9 创意 `image_url` 已填。与赌场篇不同：本篇封面在成包前已存在，广告清单里 `image_url` 是真实路径，不是 TBD |
| 广告 | ⚠️ 清单齐全但不可执行：9 创意 + 45 活动已列成 `docs/drafts/top5-crypto-exchanges-2026-ads.json`，起止日、优先级、弹窗三项用户还没定，全部留 TBD，未编任何值（见 §4） |
| 文章页内 D 位 | ❌ 缺：通用分支无 `<AdSlot>` 挂载，需 1 处代码改动（B3，与赌场篇共用同一缺口），未做 |
| 弹窗 | ⚠️ 未定：全站单槽位已被 Asian 篇占用，赌场篇已定轮换（方案 B）；交易所篇加入后是三方轮换还是另定方案，用户还没定（见 §4.3） |
| SEO 代码缺口 | ❌ 缺（通用分支，与赌场篇共用）：OG `url`、OG 图片、Twitter 卡片、全部 JSON-LD、robots 指令——需代码改动（B2），未做；一处改动同时服务三篇，勿重复做 |
| Sitemap | ❌ 缺：只硬编码 Asian 一篇，需加交易所篇 10 条（§3.4 已列出，代码改动 B4，未做；与赌场篇的 10 条、成人篇的 10 条同属一次改动，共 +30 条） |
| ru | ⚠️ 可导入、不可后台编辑：`parseImportBody` 不校验 locale 白名单，ru 翻译行可入库；但 `CMS_LOCALES`（`lib/cms-articles.ts:52-54` 与 `ArticleForm.tsx`）不含 ru，后台表单无法新建/编辑 ru 行；`/ru` 文章页回退链为 `[ru, en]`，ru 行一旦发布即向 ru 用户展示 |

## 1. 发布包

### 1.1 文件

| 文件 | 内容 | 大小 |
|---|---|---|
| `docs/drafts/top5-crypto-exchanges-2026-import.json` | 导入包：顶层 zh-CN 样稿 + `translations[]` 9 行（zh-TW/en/ko/ja/ar/th/es/fr/ru），每行 21 键原样取自对应翻译稿 `.json`（`slug/category/locale/seo_title/meta_description/keywords/longtail/search_intent/h1/subtitle/author/publish_at/image/risk_disclosure/affiliate_disclosure/platform_card_slug/body_markdown/faq/internal_links/external_sources/sponsor_images`），唯一改动是 9 个翻译行的 `image.src` 由空填为封面路径（源稿未动，见 §1.2 补充核对） | 172,534 字节 |
| `docs/drafts/top5-crypto-exchanges-2026-ads.json` | 广告清单（机器可读草稿）：9 创意 + 45 活动，起止日/优先级为 null（TBD），`image_url` 为真实封面路径，见 §4 | 35,414 字节 |
| 源稿（只读，未改） | `docs/drafts/top5-crypto-exchanges-2026.{md,json}` + 9 语言 `.md/.json`，共 **20 个文件**（任务书写的“19 个文件”是笔误：主稿 2 个 + 9 语言 × 2 个 = 20 个；赌场篇源稿同样是 20 个） | — |

导入方式：`POST /api/admin/cms-articles/import`，请求体 `{ drafts: [ <本包唯一对象> ] }`（`parseImportBody` 接受单篇对象或 `{ drafts: [...] }`）。导入恒为 `draft`，须走审核才能发布；slug 重复时单篇失败不影响其余（本包只有一篇）。

发布硬门槛（`app/api/admin/cms-articles/[id]/route.ts` PATCH）：文章 `status → published` 要求至少一个翻译行 `status='published'`，否则 400；首次发布自动填 `publish_at`。导入后执行顺序：翻译行逐一审核 → `published`，再文章 `draft → in_review → published`（或排期 `scheduled` + `scheduled_at`）。

### 1.2 逐项核对结果（10/10 通过）

核对方法：Python 从磁盘重读 10 个 `.json` + 10 个 `.md`；`.md` 去掉 11 行前置元数据 + 空行与 `# H1` 行后与 `body_markdown` 逐字比对；SEO 限值按 `validateSeo`（标题 ≤70、Meta ≤160、关键词 1–10 条、longtail ≤10 条、副标题 ≤200）；残留句按 Bybit / Binance 两节收尾段逐语言核对；正文域名用正则 `[a-z0-9-]+\.(com|ai|net|org|io|gg|tv)` 扫全篇。

| 语言 | slug | 分类 | publish_at | 标题/字符 | Meta/字符 | 副标题/字符 | 关键词 | longtail | 段落 | H2 | .md=JSON | 正文 http | 正文域名 | 残留句（2 句） |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| zh-CN | top-5-crypto-exchanges-2026 | exchange-review | 2026-11-30T13:00:00+08:00 | 52 | 77 | 44 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅✅ |
| zh-TW | 同上 | 同上 | 同上 | 52 | 77 | 44 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅✅ |
| en | 同上 | 同上 | 同上 | 66 | 155 | 159 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅✅ |
| ko | 同上 | 同上 | 同上 | 57 | 98 | 71 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅✅ |
| ja | 同上 | 同上 | 同上 | 54 | 90 | 65 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅✅ |
| ar | 同上 | 同上 | 同上 | 69 | 158 | 148 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅✅ |
| th | 同上 | 同上 | 同上 | 67 | 154 | 164 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅✅ |
| es | 同上 | 同上 | 同上 | 66 | 155 | 193 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅✅ |
| fr | 同上 | 同上 | 同上 | 67 | 151 | 195 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅✅ |
| ru | 同上 | 同上 | 同上 | 65 | 155 | 163 | 10 | 7 | 33 | 5 | ✅ | 无 | 无 | ✅✅ |

残留提示句（两句，10 语言齐全，照实译出、未改写；按 2026-11-30 09:17 批准原样保留）：

- Bybit 节收尾——zh-CN“安全事件提醒每一位用户：再大的平台也要看安全记录。”；en“Security incidents remind every user: no matter how big a platform is, always check its security record.”；ko“보안 사고는 모든 사용자에게 상기시킵니다. 아무리 큰 플랫폼이라도 보안 기록을 반드시 확인해야 한다는 것을.”；ja“セキュリティインシデントは、すべてのユーザーにこう思い出させます。どんなに大きなプラットフォームでも、セキュリティの記録を確認しなければならない、と。”；ar“وتذكّر الحوادث الأمنية كل مستخدم: مهما بلغ حجم المنصة، انظر دائما إلى سجلها الأمني.”；th“เหตุการณ์ด้านความปลอดภัยเตือนผู้ใช้ทุกคนว่า ไม่ว่าแพลตฟอร์มจะใหญ่แค่ไหน ก็ต้องดูประวัติความปลอดภัยด้วย”；es“Los incidentes de seguridad recuerdan a cada usuario que, por muy grande que sea una plataforma, siempre hay que revisar su historial de seguridad.”；fr“Les incidents de sécurité rappellent à chaque utilisateur que, quelle que soit la taille d'une plateforme, il faut toujours vérifier son historique en matière de sécurité.”；ru“Инциденты в области безопасности напоминают каждому пользователю: какой бы крупной ни была платформа, всегда проверяйте её историю в области безопасности.”；zh-TW“安全事件提醒每一位使用者：再大的平臺也要看安全記錄。”
- Binance 节收尾——zh-CN“合规短板同样真实存在，但这并不妨碍它成为全球加密市场的定价中心。”；en“Its compliance gaps are just as real, but that does not stop it from being the pricing centre of the global crypto market.”；其余 8 语言同义句均已逐一核对在 Bybit / Binance 两节收尾段内（ko“규제의 약점 역시 실제로 존재하지만……”；ja“コンプライアンスの弱点も同じく現実に存在しますが……”；ar“كما أن نقاط الضعف في الامتثال حقيقية بالقدر نفسه……”；th“จุดอ่อนด้านการกำกับดูแลก็มีอยู่จริงเช่นกัน……”；es“Sus deficiencias en materia de regulación son igual de reales……”；fr“Ses lacunes en matière de conformité sont tout aussi réelles……”；ru“Недостатки в регулировании столь же реальны……”；zh-TW“合規短板同樣真實存在……”）。

补充核对：

- `faq` / `internal_links` / `external_sources` / `sponsor_images` 10 语言全部 `[]`（短版交付）；`platform_card_slug` 10 语言全部 `''`；源稿 `image.src` 仅 zh-CN 已填封面路径，其余 9 语言为 `''`（导入包里已统一填为 `/articles/top5-crypto-exchanges-2026/cover.png`，源稿文件未改动）；`image.alt` 为各语言本地化标题（见 §3.2）。
- 作者按语言本地化（zh-CN “JB8.ai 内容运营组”；en “JB8.ai Content Team”；ko/ja 为“콘텐츠 운영팀 / コンテンツ運営チーム”，与 Asian 篇的“콘텐츠팀 / コンテンツチーム”不同，以本次翻译指令为准；ar “فريق محتوى JB8.ai”；th “ทีมเนื้อหา JB8.ai”；es “Equipo de contenido de JB8.ai”；fr “Équipe éditoriale JB8.ai”；ru “Команда контента JB8.ai”）。
- 副标题长度：fr 195、es 193，均 ≤200（`validateSubtitle` 上限，逐语言核对通过；en 159、ar 148、th 164）。
- en `meta_description` 155 字符、ar 158 字符，接近 160 上限但未超；ar `seo_title` 69 字符，接近 70 上限但未超。
- 三句残留提示句中，交易所篇占两句（Bybit、Binance，见上表）；赌场篇的 Duelbits 一句不在本篇，不适用。
- 未核实事实 6 项（翻译时照实译出，未纠正、未补来源，正文未加“未核实”标记；发布前用户可逐项复核）：Bitget 是否持新加坡 MAS 牌照——各方说法直接冲突，草稿自身写明“须以新加坡金融管理局官网登记为准”；Binance 2026-10-29 约 63 亿美元被盗报道——未核实，且主稿未写，发布前必须再核；OKX“2026年11月的一份综合评测里……满分十分里的八分位列第一”——评测未具名；Binance“2026年第二季度现货市场份额接近四成”、Bybit“约一成”、Coinbase“全球现货交易量位列第三至第七区间”——来源均未具名；Binance“多家资料称2026年7月起暂停了多数欧盟服务”——“多家资料”未具名；Bybit 安全事件——只写“安全事件提醒……看安全记录”，未说明事件性质与时间。以上均引自 `docs/TOP5_BATCH_PREP_20261130.md` §3，未另行核实、未新增断言。

### 1.3 分类状态（本次核实结论）

- 代码侧：`exchange-review` 已在 `CMS_CATEGORIES`（`lib/cms-articles.ts:19-31`，共 11 值）与 `CMS_CATEGORY_LABELS`（“交易所评测”）中；首页 `ARTICLE_CATEGORY_DICT_KEY` 映射与 10 语言 `articleCategory.exchangeReview` 均已补。分类 lane 已验证 `parseImportBody` 对本篇 0 错误；本次 Python 复核（对照 `parseImportDraft` / `validateSeo` 规则）同样 0 错误。
- 数据库侧：迁移文件是 **`database/migration-052-cms-new-categories-20261130.sql`**（重建 `cms_articles`，CHECK 含 11 个分类值）。**不要再新建一个分类迁移**——并行分类 lane 已做完，052 即为该迁移；051 是俄语导航迁移，两者勿混淆。
- ⚠️ 前置条件：052 尚未部署，生产 D1 的 CHECK 约束在 052 落地前仍会拒绝 `exchange-review`。生产导入必须等 052 随下次部署落地；测试环境导入前也要先确认该环境已应用 052。代码校验通过 ≠ 数据库已接受。

## 2. 导入后还需补的文章级字段（导入包里没有，需在后台或后续步骤填）

- `related_articles_json`：四篇 Top-5 互链。导入包未填（其余两篇尚在准备/未发布）。发布时在后台补：`["top-5-asian-online-casinos-2026", "top-5-crypto-casinos-2026", "top-5-adult-video-sites-2026"]`（后两者待其发布后才有效，勿提前链向未发布页）。
- `brand_links_json`：通用分支不渲染（`brandLinksOf` 只认 Asian 五品牌 key），本篇不需要；五家交易所官网链接在正文收尾“去官网看一看”处为文字提及，无外链（正文 0 个链接，符合“文案里不放三方链接”规则）。
- `featured_image` / `image_alt`：✅ 已随导入包入库——导入路由（`app/api/admin/cms-articles/import/route.ts:47-58`）把顶层 `image.src` / `image.alt` 写进 `cms_articles.featured_image` / `image_alt`，即封面 `/articles/top5-crypto-exchanges-2026/cover.png` 与 zh-CN alt。注意：翻译行里的 `image.src` 不入库（`cms_article_translations` 无图片列），导入包里 9 个翻译行填封面路径只是与赌场篇包保持同款式，不产生数据库写入。
- `risk_disclosure` / `affiliate_disclosure`：10 语言均已在翻译稿中提供，随导入入库（投资风险与“官网链接现为公开官方链接、后续可能更换为推广链接”声明各语言齐全；交易所篇风险提示无 18+ 表述，与赌场篇/成人篇不同，以本篇译文为准）。

## 3. SEO 准备

### 3.1 通用分支现状（`app/[locale]/articles/[slug]/page.tsx` `generateMetadata`，本次已读代码核实，与赌场篇结论一致）

| 项 | 状态 | 说明 |
|---|---|---|
| title / description / keywords | ✅ 已有 | 读 `translation.seo_title \|\| h1` / `meta_description` / `keywordsOf` |
| canonical（自指，每语言） | ✅ 已有 | `${SITE_URL}/${locale}/articles/${slug}` |
| hreflang 全语言 + x-default | ✅ 已有 | 循环 `LOCALES`（10 语言，含 ru）+ `x-default=/en` |
| OG title / description / type=article | ✅ 已有 | 通用分支有 |
| OG `url` | ❌ 缺 | 仅专题分支（Asian）有；通用分支无 |
| OG image | ❌ 缺 | 通用分支无 `images`；封面图本身已有（§0），只差代码接线 |
| Twitter 卡片 | ❌ 缺 | 通用分支无 `twitter` 字段；`lib/seo.ts` 的 `pageSeo`（含 Twitter `summary_large_image` + robots）未被文章详情页使用 |
| JSON-LD Article + BreadcrumbList | ❌ 缺 | 仅专题分支经 `top5JsonLd` 输出；通用分支零 JSON-LD |
| JSON-LD FAQPage | 不适用 | `faq_json` 为空，Asian 行为是不输出 FAQPage |
| robots（index/follow） | ❌ 缺 | 文章详情页无 robots 指令；默认可索引。草稿/未发布页走 `notFound()`，无索引风险 |
| H1（每语言） | ✅ 已有 | 渲染 `translation.h1 \|\| seo_title` |

### 3.2 待接入字段值（代码改动 B2 时直接用，不用再查）

基础地址（已核实，见 §3.5）：`SITE_URL = https://jb8-ai.tronglanh39.workers.dev`。封面路径：`/articles/top5-crypto-exchanges-2026/cover.png`（已存在、已核对）。

- **Canonical / OG url（10 条，每语言 1 条）**：
  - `https://jb8-ai.tronglanh39.workers.dev/zh-CN/articles/top-5-crypto-exchanges-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/zh-TW/articles/top-5-crypto-exchanges-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-crypto-exchanges-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/ko/articles/top-5-crypto-exchanges-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/ja/articles/top-5-crypto-exchanges-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/ar/articles/top-5-crypto-exchanges-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/th/articles/top-5-crypto-exchanges-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/es/articles/top-5-crypto-exchanges-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/fr/articles/top-5-crypto-exchanges-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/ru/articles/top-5-crypto-exchanges-2026`
- **OG image / Twitter image**：`https://jb8-ai.tronglanh39.workers.dev/articles/top5-crypto-exchanges-2026/cover.png`（2048×1152，已核对）。
  - 各语言 `image.alt`（已随翻译稿提供，B2 接线时直接用）：zh-CN“2026年全球五大数字货币交易所”；zh-TW“2026年全球五大數位貨幣交易所”；en“Top 5 Crypto Exchanges in the World 2026”；ko“2026년 세계 5대 암호화폐 거래소”；ja“2026年世界5大暗号資産取引所”；ar“أفضل 5 بورصات للعملات الرقمية في العالم 2026”；th“5 แพลตฟอร์มซื้อขายคริปโทชั้นนำของโลก 2026”；es“Las 5 mejores bolsas de criptomonedas del mundo en 2026”；fr“Top 5 des plateformes d'échange de cryptomonnaies dans le monde en 2026”；ru“Топ-5 криптобирж мира 2026 года”。
- **Twitter 卡片**：`twitter: { card: "summary_large_image", title: <各语言 seo_title>, description: <各语言 meta_description>, images: [封面 URL] }`（仿 `lib/seo.ts pageSeo`）。
- **JSON-LD Article（每语言 1 份，`top5JsonLd` 同款字段）**：
  - `@type: Article`；`headline` = 各语言 `seo_title`；`description` = 各语言 `meta_description`；`image` = `[SITE_URL + 封面路径]`；`author` = `{ "@type": "Organization", "name": <各语言 author>, "url": SITE_URL }`；`datePublished` = `2026-11-30`；`dateModified` = 发布时 `updated_at` 日期（导入时未知，发布后填实际值）；`mainEntityOfPage` = 对应语言 canonical URL。
  - **JSON-LD BreadcrumbList**：`Home（SITE_URL/{locale}）> 文章（SITE_URL/{locale}/articles）> <各语言 h1>`，每语言 1 份。
  - **JSON-LD FAQPage**：不输出（`faq` 为空）。

### 3.3 代码改动清单（只列计划，未动手；与赌场篇共用同一批缺口 B2/B3/B4）

| 顺序 | 文件 | 改动大纲 |
|---|---|---|
| B2 | `app/[locale]/articles/[slug]/page.tsx`（通用分支） | ① `generateMetadata` 补 OG `url` + `images: [featured_image]`；② 补 Twitter 卡片（仿 `lib/seo.ts pageSeo`）；③ 正文补 JSON-LD（通用版 Article + BreadcrumbList，可抽新函数 `lib/article-jsonld.ts`，勿复用 `top5JsonLd`——其 `about` 写死 Asian 五品牌、`url` 写死 `TOP5_SLUG`、封面写死 Asian `cover.svg`）。一处改动同时服务赌场篇、交易所篇、成人篇三篇，勿按篇重复做 |
| B3 | 同上（通用分支正文） | 挂载文章页内 D 位：`<AdSlot slot="D" locale={l} />`（仿 `Top5CasinosArticle.tsx:240` 位置）。本次 grep 确认：该文件全文无 `AdSlot`，通用分支确实未挂载。不改 `Top5CasinosArticle`（Asian 专用） |
| B4 | `app/sitemap.ts` | 把硬编码的单篇 Asian 改为数组循环，加交易所篇 10 条（见 §3.4），与赌场篇 10 条、成人篇 10 条同一次改动，共 +30 条。`/explorer` 是否入 sitemap 另议，与本篇无关 |

### 3.4 Sitemap 需加的 10 条

在现有 Asian 条目后加交易所篇条目（同款式：`changeFrequency: "weekly"`，`priority: 0.8`，`alternates.languages` 为全语言 hreflang；现行 `app/sitemap.ts` 已读确认：专题文章目前只硬编码 Asian 一篇）：

- `https://jb8-ai.tronglanh39.workers.dev/zh-CN/articles/top-5-crypto-exchanges-2026`
- `https://jb8-ai.tronglanh39.workers.dev/zh-TW/articles/top-5-crypto-exchanges-2026`
- `https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-crypto-exchanges-2026`
- `https://jb8-ai.tronglanh39.workers.dev/ko/articles/top-5-crypto-exchanges-2026`
- `https://jb8-ai.tronglanh39.workers.dev/ja/articles/top-5-crypto-exchanges-2026`
- `https://jb8-ai.tronglanh39.workers.dev/ar/articles/top-5-crypto-exchanges-2026`
- `https://jb8-ai.tronglanh39.workers.dev/th/articles/top-5-crypto-exchanges-2026`
- `https://jb8-ai.tronglanh39.workers.dev/es/articles/top-5-crypto-exchanges-2026`
- `https://jb8-ai.tronglanh39.workers.dev/fr/articles/top-5-crypto-exchanges-2026`
- `https://jb8-ai.tronglanh39.workers.dev/ru/articles/top-5-crypto-exchanges-2026`

注：现行 `app/sitemap.ts` 的计数公式为 `10 × (8 + N)`（N = 平台数），与记忆中的“531 条”对不上（43 平台应为 510）；531 很可能是旧数或含其他来源，需线上实测复核，不能直接引用。本篇发布后 sitemap 增加 10 条（三篇共 +30 条）。

### 3.5 域名核实（沿用赌场篇已核实结论，本次未重复线上实测）

- 代码：`lib/seo.ts:25-26` 默认 `https://jb8.ai`，环境变量优先；`wrangler.toml` `[vars]` 已设 `NEXT_PUBLIC_SITE_URL = "https://jb8-ai.tronglanh39.workers.dev"`（生产部署配置，本次已读确认仍在）。
- 线上实测（赌场篇 2026-11-30 12:28，curl 公开页）：`https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-asian-online-casinos-2026` 返回 200，`rel="canonical"` 与 `og:url` 均为 `https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-asian-online-casinos-2026`，全页无 `jb8.ai` 字符串残留。
- 结论：生产 canonical / OG / sitemap 域名已是 workers.dev，本篇 §3.2 / §3.4 的 URL 可直接用；`jb8.ai` 只剩代码默认值，未生效。本篇上线后仍需按 §6 第 9 步抽查 10 语言 canonical / OG。

## 4. 广告准备

### 4.1 亚洲篇现有配置（对照，`database/seed-top5-casinos-ads.sql` 已读）

- 创意 9 条（`crea-top5-<lang>`，9 语言，无 ru），`slot_id='slot-d'`，`status='approved'`，图片均为本站自有封面 `/articles/top5-casinos-2026/cover.svg`，`target_url` 已切 workers.dev。
- 活动 45 条（`camp-top5-<a–e>-<lang>`，5 位 × 9 语言），`priority=20`，`device='all'`，排期 2026-11-28 → 2027-05-28。
- 弹窗 9 行（`popup_ad`，`id='popup'`，中央、延迟 5 秒、每天最多 1 次、`pages='all'`、`devices='all'`、`enabled=1`），同排期。

### 4.2 交易所篇缺的 9 创意 + 45 活动（清单，见机器可读文件）

完整清单：`docs/drafts/top5-crypto-exchanges-2026-ads.json`（9 创意 + 45 活动，id 唯一性已校验，活动 `creative_id` 引用全部有效）。

- **创意（9 条，9 语言，无 ru——与 Asian 口径一致；ru 广告是全站缺口，见 §5）**：id `crea-exchanges-<lang>`（`zh-cn / zh-tw / en / ko / ja / ar / th / es / fr`）；`slot_id='slot-d'`；`advertiser='JB8.ai'`；`title` = 各语言 `seo_title`；`body` = 各语言 `subtitle`；`target_url` = `https://jb8-ai.tronglanh39.workers.dev/{locale}/articles/top-5-crypto-exchanges-2026`；`image_url` = **真实封面路径 `/articles/top5-crypto-exchanges-2026/cover.png`（已核对存在，2048×1152）**；`status` = **TBD（Asian 范式为 `approved`，须用户定排期/优先级/弹窗后才置为可投放）**。
- **活动（45 条，5 位 × 9 语言）**：id `camp-exchanges-<a–e>-<lang>`；`slot_id` 对应 `slot-a` / `slot-b` / `slot-c` / `slot-d` / `slot-e`；`creative_id` 对应本篇创意；`device='all'`；`weight=1`（Asian 同款）；`starts_at` / `ends_at` = **TBD（null，未编任何值）**；`priority` = **TBD（null，未编任何值）**；`status` = **TBD（Asian 范式为 `active`，须用户定排期后才激活）**。
- 对照（写清，不编数）：Asian 篇 `priority=20`、排期 2026-11-28 → 2027-05-28；赌场篇已定“亚洲优先、赌场靠后、同排期到 2027-05-28、弹窗轮换”——赌场篇 priority 低于 20、具体数值 seed 时定；交易所篇三项（起止日、优先级、弹窗）用户还没定，全部留 TBD。交易所篇在三篇里的优先级顺位也未定（见 §5 第 2 项）。

### 4.3 两个阻塞点（未擅自决定）

**阻塞点 1 — 文章页内 D 位未挂载（代码改动 B3）。**
通用分支（`app/[locale]/articles/[slug]/page.tsx` 非 TOP5 slug 路径）正文没有任何 `<AdSlot>`（本次 grep 全文 0 命中）。只有 Asian 专用组件 `components/Top5CasinosArticle.tsx:238-240` 挂了 `<AdSlot slot="D" />`。即：交易所篇若走通用分支发布，**文章页内将无广告**，除非做 B3 改动（通用分支加 `<AdSlot slot="D">`，三篇共用，1 处改动）。不改 `Top5CasinosArticle`（Asian 专用）。

**阻塞点 2 — 弹窗单槽位已被 Asian 篇占用，赌场篇已定轮换，交易所篇是第三篇。**
`lib/popup.ts`：`POPUP_ID='popup'`，全站只有 1 个弹窗；`popup_ad` 每个 locale 只有 1 行，9 行全被 Asian 篇占用（中央、延迟 5 秒、每天最多 1 次，2026-11-28 → 2027-05-28）。赌场篇已定方案 B 轮换（用户 2026-11-30 12:31）：Asian 篇与赌场篇按时间段轮换弹窗内容，同一时间只有一篇；需另写轮换执行表，无现成机制，切换周期待定。交易所篇加入后，可选方案（需用户选其一）：

| 方案 | 做法 | 后果 |
|---|---|---|
| A. 三方轮换 | Asian / 赌场 / 交易所三篇按时间段轮换弹窗内容，同一时间只有一篇 | 三篇都能弹，但每篇分到的弹窗时间更少；需轮换执行表与切换周期 |
| B. 交易所不弹 | 交易所篇不做弹窗，只做 A–E 位 + 文章页内 D 位 | 推广力度弱于另两篇，但零冲突、零执行成本 |
| C. 替换 | 9 行 `INSERT OR REPLACE INTO popup_ad id='popup'` 改为交易所篇 | Asian 篇与赌场篇失去弹窗；不推荐（赌场篇轮换已定） |

## 5. 还缺的用户决策（发布前必须定）

| # | 决策 | 现状 / 建议 |
|---|---|---|
| 1 ★ | 弹窗策略 | ⚠️ 未定：赌场篇已定轮换（Asian ↔ 赌场）；交易所篇加入后是三方轮换（§4.3 方案 A）还是不弹（方案 B），须用户选。切换周期同样待定 |
| 2 ★ | 广告优先级 | ⚠️ 未定：Asian 篇 priority=20 已定；赌场篇已定“靠后、低于 20、具体数值 seed 时定”；交易所篇在三篇里的顺位与具体数值未定。注意：同 priority 会互相顶替（`serveAd` 按 priority/weight 取首条），三篇须分级 |
| 3 ★ | 广告排期 | ⚠️ 未定：Asian 篇 2026-11-28 → 2027-05-28；赌场篇已定跟亚洲篇同排期到 2027-05-28；交易所篇起止日未定（是否同样到 2027-05-28，须用户定） |
| 4 | ru 是否与九语言同批发布 | ru 翻译行可随导入入库并向 `/ru` 用户展示（回退链 `[ru, en]`）；但后台表单无法新建/编辑 ru 行（`CMS_LOCALES` 不含 ru）。若 ru 延后，导入时可先不发布 ru 翻译行（保持 `draft`），ru 用户先看英文版。短版/长版口径沿用赌场篇待定口径，不擅自定 |
| 5 | 短版 vs 长版 | 本次按短版交付（FAQ / 参考资料 / 比较表全空）。如要补 7 条 FAQ + 参考资料，需另行撰写并逐语言翻译，`faq_json` 非空后 FAQPage JSON-LD 才会输出 |
| 6 | 相关文章互链 | 发布时在后台补 `related_articles_json`（见 §2）；其余两篇未发布前勿链向未发布页 |
| 7 | 6 项未核实事实 | 见 §1.2 末尾清单；发布前用户可逐项复核（不复核也可发，译文已照实译出、未加“未核实”标记）。其中 Binance 被盗报道一项主稿未写，发布前必须再核 |
| 8 | 分类迁移部署 | ✅ 分类已加（migration-052），但尚未部署：生产导入须等 052 随下次部署落地（见 §1.3）。这不是决策项，是执行前置条件 |

★ 为缺一不可开工的项（其中 1–3 直接卡住广告完整形态；4–7 可在发布后补，但须在发布前知会用户）。

## 6. 发布执行顺序（用户点头后，按此顺序做，本次未动手）

1. 用户决策（§5 的 1–3 项）→ 2. 分类迁移 052 随下次代码部署落地（生产 D1 CHECK 接受 `exchange-review` 后方可导入生产；测试环境导入前先确认已应用 052）→ 3. 代码改动 B2–B4 本地验证（tsc / ESLint / build / 测试；B2–B4 与赌场篇、成人篇共用，一次改动服务三篇）→ 4. 部署代码到测试环境验收（OG / Twitter / JSON-LD / D 位 / sitemap 逐项）→ 5. 后台导入交易所篇（`docs/drafts/top5-crypto-exchanges-2026-import.json`，draft）→ 6. 翻译行审核发布 + 文章审核发布（可先发 9 语言，ru 按 §5 第 4 项决定）→ 7. 执行广告 seed（测试环境先验 9 创意 + 45 活动，`serveAd` 各位实测）→ 8. 弹窗决策执行（§4.3）→ 9. 生产部署 + 线上逐项核对（10 语言抽查 + sitemap 计数 + 各广告位实测 + 弹窗实测）。

## 7. 本次核查记录

- 核查时间：2026-11-30 12:48–12:53；只读核查 + 生成 3 个新文件（导入包、广告清单、本文档）。未改线上文章代码、未动 D1、未碰 Logo 文件与 staging 实拍、未发布、未部署、未新建分类迁移。
- 导入包校验：Python 复核对照 `parseImportDraft` / `validateSeo` 规则，0 错误；10 语言 `.md` 与 `.json` 正文逐字一致；正文无 http、无域名；Bybit 与 Binance 两句残留句 10 语言齐全；分类 lane 同日验证 `parseImportBody` 0 错误（与本次复核一致）。
- 封面核对：`public/articles/top5-crypto-exchanges-2026/cover.png` 2048×1152（`file` + PIL 双重确认），目视核对文字无错（“TOP 5 / 2026 加密交易所 / JB8.ai”）。
- 代码核实（只读）：通用分支 OG/Twitter/JSON-LD 缺口与 `AdSlot` 0 命中、`app/sitemap.ts` 只硬编码 Asian 一篇、`wrangler.toml` 域名 workers.dev、导入路由 `image.src → featured_image` 映射，均已读代码确认。
- 未核实项：线上 D1 中 Asian 篇 `related_articles_json` 当前值、弹窗/广告活动实际投放状态、sitemap 线上实际条数（531 之谜，需线上实测复核）；交易所篇 6 项事实（见 §1.2）；域名线上实测沿用赌场篇 12:28 结论，本次未重复测。

## 8. 用户补充决定（与本篇相关，已发生的）

- 用户决定（2026-11-30 12:35）：三篇 Top-5 专题**全部放在首页“资讯精选”里**（不只是赌场篇）。
- 机制已核实（代码，不是推断）：首页资讯精选 = `getFeaturedArticleCards(db, locale, 4)`（`lib/cms-store.ts`），只读 CMS 已发布行，按 `publish_at` 倒序，最多 4 篇，按 slug 去重；“新文章发布后自动出现，不再只认一个 slug”。未批准的草稿绝不出现。
- 算数：三篇新文章 publish_at 均为 2026-11-30T13:00:00+08:00，加上已发布的亚洲篇，正好 4 篇，恰好占满 4 个卡位；之后再发新文章会按 publish_at 把旧的顶出去。注意：三篇新文章 `publish_at` 完全相同，资讯精选内三篇之间的先后顺序由数据库排序 tie-break 决定，本次未核实——发布后需在首页实测确认，不影响导入。
- 分类决定（2026-11-30 12:45–12:49）：用户“按亚洲赌场风格对照，缺分类就增加分类”；分类 lane 已完成——`exchange-review` + `fun-web-review` 入 `CMS_CATEGORIES`（9→11 值）与各语言标签，迁移文件为 `database/migration-052-cms-new-categories-20261130.sql`（052，不是 051）。本次准备文档引用分类迁移一律写 052，不再新建分类迁移。
- 封面决定（2026-11-30 12:37）：用户“图你来出”；交易所篇封面已出并核对（§0）。赌场篇、成人篇封面同批以手写 SVG 完成，与本篇无关。
- 弹窗 / 优先级 / 排期决定：仅赌场篇已定（轮换、亚洲优先靠后、同排期到 2027-05-28）；交易所篇三项均未定（§5 第 1–3 项）。
- ru 同批、短版 vs 长版：沿用赌场篇待定口径，不擅自定。
