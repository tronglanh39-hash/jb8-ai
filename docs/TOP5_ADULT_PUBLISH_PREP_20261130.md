# Top-5 成人视频篇 · 发布准备文档（只做准备，不发布）

- 日期：2026-11-30
- 范围：**只做成人篇**（slug `top-5-adult-video-sites-2026`，分类 `fun-web-review`）。交易所篇、赌场篇不动。
- 依据：用户 2026-11-30 09:17 批准（三篇翻译 + 发布 + 广告 + SEO 测试；MissAV 保留为淡化单句、无当前域名、无图；三句残留提示句保留）；用户 2026-11-30 12:13 批准 MissAV 改写稿（见 §1.3）；`docs/TOP5_BATCH_PREP_20261130.md` §2–§3（MissAV 口径与未核实事实清单）；模板对照赌场篇 `docs/TOP5_CASINOS_PUBLISH_PREP_20261130.md`。
- 性质：**只做准备，不发布、不部署、不动 D1、不碰 Logo 与 staging 实拍。** 用户点头后按 §6 顺序动手。
- 路径说明：任务单写的 `~/workspace/docs/` 即本仓库 `docs/`（`~/workspace/jb8-ai/docs/`）；以下路径均为仓库内相对路径，与赌场篇文档口径一致。

## 0. 结论先行

| 项 | 实情 |
|---|---|
| 发布包 | ✅ 齐全：`docs/drafts/top5-adult-video-sites-2026-import.json`（1 篇 + 9 翻译行，159,666 字节），按 `POST /api/admin/cms-articles/import` 的 `parseImportBody` 格式组装；Python 复核（对照 `lib/cms-articles.ts` 的 `parseImportDraft` / `validateSeo` 规则）0 错误 |
| 逐项核对 | ✅ 10/10 语言通过（见 §1.2）：slug / 分类 / publish_at / SEO 长度 / 关键词 / 正文与 .md 逐字一致 / 正文无 http 与域名 / 18+ 残留提示句 10 语言齐全 / MissAV 定稿句 10 语言各出现恰好 1 次 |
| MissAV | ✅ 通过：磁盘上的稿子确是用户 2026-11-30 12:13 批准的改写稿（见 §1.3）；10 语言定稿句逐项核对一致，无一处擅自改写 |
| 分类 | ✅ 代码层已存在：`fun-web-review` 在 `CMS_CATEGORIES` 中（`lib/cms-articles.ts:25`，9→11 值）；D1 层待迁移 **052** 随下次部署落地后才能入库（见 §1.4）——未新建分类迁移 |
| 域名 | ✅ 已核实（赌场篇 §3.5，2026-11-30 12:28 线上实测）：`wrangler.toml` `[vars]` 的 `NEXT_PUBLIC_SITE_URL` = `https://jb8-ai.tronglanh39.workers.dev`；线上 Asian 篇 canonical 与 `og:url` 均为 workers.dev，全页无 `jb8.ai` 残留；本篇 §3.2 / §3.4 的 URL 直接沿用 |
| 封面图 | ✅ 已定：SVG 文字封面手写设计——`public/articles/top5-adult-video-sites-2026/cover.svg` + `cover.png`（2048×1152，已目视核对，见 §3.2）；导入包 10 语言 `image.src` 已填，9 创意 `image_url` 已填 |
| 广告 | ⚠️ 清单齐全但不可执行：9 创意 + 45 活动已列成 `docs/drafts/top5-adult-video-sites-2026-ads.json`，起止日、优先级、弹窗三项均为 TBD，未编任何值 |
| 文章页内 D 位 | ❌ 缺：通用分支无 `<AdSlot>` 挂载，需 1 处代码改动（B3，与赌场篇共用），未做 |
| 弹窗 | ❌ 未定：单槽位已被 Asian 篇占用；赌场篇已定轮换（方案 B），成人篇作为第三家加入轮换 / 替换 / 放弃均未定（见 §4.3） |
| SEO 代码缺口 | ❌ 缺（通用分支，与赌场篇共用）：OG `url`、OG 图片、Twitter 卡片、全部 JSON-LD、robots 指令——需代码改动（B2），未做 |
| Sitemap | ❌ 缺：只硬编码 Asian 一篇，需加成人篇 10 条（§3.4 已列出，代码改动 B4，与赌场篇共用），未做 |
| ru | ⚠️ 可导入、不可后台编辑：`parseImportBody` 不校验 locale 白名单，ru 翻译行可入库；但 `CMS_LOCALES`（`lib/cms-articles.ts:54` 与 `ArticleForm.tsx`）不含 ru，后台表单无法新建/编辑 ru 行；`/ru` 文章页回退链为 `[ru, en]`，ru 行一旦发布即向 ru 用户展示 |

## 1. 发布包

### 1.1 文件

| 文件 | 内容 | 大小 |
|---|---|---|
| `docs/drafts/top5-adult-video-sites-2026-import.json` | 导入包：`{ drafts: [ <唯一对象> ] }`，顶层 zh-CN 样稿 + `translations[]` 9 行（zh-TW/en/ko/ja/ar/th/es/fr/ru），每行 21 键（`slug/category/locale/seo_title/meta_description/keywords/longtail/search_intent/h1/subtitle/author/publish_at/image/risk_disclosure/affiliate_disclosure/platform_card_slug/body_markdown/faq/internal_links/external_sources/sponsor_images`） | 159,666 字节 |
| `docs/drafts/top5-adult-video-sites-2026-ads.json` | 广告清单（机器可读草稿）：9 创意 + 45 活动，起止日/优先级/`status` 为 null/TBD，见 §4；另含 `popup` 一项（TBD） | 30,767 字节 |
| 源稿（只读，未改） | `docs/drafts/top5-adult-video-sites-2026.{md,json}` + 9 语言 `.md/.json`，共 19 个文件；另有 `docs/drafts/top5-adult-video-sites-2026-missav-rewrite.md`（改写稿）与翻译构建脚本 `build_adult.py` / `check_adult.py`（翻译轮产物，本次只读复核，未改） | — |

导入方式：`POST /api/admin/cms-articles/import`，请求体 `{ drafts: [ <本包唯一对象> ] }`（`parseImportBody` 接受单篇对象或 `{ drafts: [...] }`）。导入恒为 `draft`，须走审核才能发布；slug 重复时单篇失败不影响其余（本包只有一篇）。

发布硬门槛（`app/api/admin/cms-articles/[id]/route.ts` PATCH）：文章 `status → published` 要求至少一个翻译行 `status='published'`，否则 400；首次发布自动填 `publish_at`。导入后执行顺序：翻译行逐一审核 → `published`，再文章 `draft → in_review → published`（或排期 `scheduled` + `scheduled_at`）。

### 1.2 逐项核对结果（10/10 通过）

核对方法：Python 从磁盘重读 10 个 `.json` + 10 个 `.md`；`.md` 去掉 11 行 front-matter 与 `# H1` 行后与 `body_markdown` 逐字比对；SEO 限值按 `validateSeo`（标题 ≤70、Meta ≤160、关键词 1–10 条、longtail ≤10 条）与 `validateSubtitle`（副标题 ≤200）；MissAV 定稿句按 `build_adult.py` 的 `MISSAV_FIXED` 逐语言核对出现次数与段落位置；18+ 残留提示句按正文 `18` 出现次数与 `risk_disclosure` 出现次数核对；另独立复核 `check_adult.py`（其唯一“问题”是 zh-CN `image.src` 已填——该脚本的期望已过时，封面已定后填入是正确行为，见 §1.4）。

| 语言 | slug | 分类 | publish_at | 标题/字符 | Meta/字符 | 关键词 | longtail | 段落 | H2 | .md=JSON | 正文 http | 正文域名 | 18+ 提示句 | MissAV 定稿句 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| zh-CN | top-5-adult-video-sites-2026 | fun-web-review | 2026-11-30T13:00:00+08:00 | 54 | 80 | 10 | 7 | 26 | 5 | ✅ | 无 | 无 | ✅ 5 处 | ✅ 恰 1 次 |
| zh-TW | 同上 | 同上 | 同上 | 54 | 80 | 10 | 7 | 26 | 5 | ✅ | 无 | 无 | ✅ 5 处 | ✅ 恰 1 次 |
| en | 同上 | 同上 | 同上 | 70 | 160 | 10 | 7 | 26 | 5 | ✅ | 无 | 无 | ✅ 5 处 | ✅ 恰 1 次 |
| ko | 同上 | 同上 | 同上 | 62 | 118 | 10 | 7 | 26 | 5 | ✅ | 无 | 无 | ✅ 5 处 | ✅ 恰 1 次 |
| ja | 同上 | 同上 | 同上 | 57 | 105 | 10 | 7 | 26 | 5 | ✅ | 无 | 无 | ✅ 5 处 | ✅ 恰 1 次 |
| ar | 同上 | 同上 | 同上 | 69 | 149 | 10 | 7 | 26 | 5 | ✅ | 无 | 无 | ✅ 5 处 | ✅ 恰 1 次 |
| th | 同上 | 同上 | 同上 | 69 | 140 | 10 | 7 | 26 | 5 | ✅ | 无 | 无 | ✅ 5 处 | ✅ 恰 1 次 |
| es | 同上 | 同上 | 同上 | 66 | 145 | 10 | 7 | 26 | 5 | ✅ | 无 | 无 | ✅ 5 处 | ✅ 恰 1 次 |
| fr | 同上 | 同上 | 同上 | 67 | 139 | 10 | 7 | 26 | 5 | ✅ | 无 | 无 | ✅ 5 处 | ✅ 恰 1 次 |
| ru | 同上 | 同上 | 同上 | 65 | 141 | 10 | 7 | 26 | 5 | ✅ | 无 | 无 | ✅ 5 处 | ✅ 恰 1 次 |

补充核对：

- `faq` / `internal_links` / `external_sources` / `sponsor_images` 10 语言全部 `[]`（短版交付）；`platform_card_slug` 10 语言全部 `''`；`image.src` 10 语言在**导入包**中全部为 `/articles/top5-adult-video-sites-2026/cover.png`（见 §1.4），`image.alt` 为各语言本地化标题（见 §3.2）。
- 作者按语言本地化（zh-CN “JB8.ai 内容运营组”；zh-TW “JB8.ai 內容營運組”；en “JB8.ai Content Team”；ko “JB8.ai 콘텐츠 운영팀”；ja “JB8.ai コンテンツ運営チーム”；ar “فريق محتوى JB8.ai”；th “ทีมเนื้อหา JB8.ai”；es “Equipo de contenido de JB8.ai”；fr “Équipe éditoriale JB8.ai”；ru “Команда контента JB8.ai”）。
- 副标题长度：fr 171、es 148、ru 130，均 ≤200（`validateSubtitle` 上限，逐语言核对通过；en/ar 114、th 120）。
- **零余量项**：en `seo_title` 恰为 70 字符（上限）、en `meta_description` 恰为 160 字符（上限）——通过但无余量，后续改标题/Meta 须重算。
- 18+ 提示句：每语言 5 处（Pornhub、XVideos、XNXX、xHamster 四节收尾各 1 句 + 文末 `risk_disclosure` 行 1 句；MissAV 节收尾即文末 `risk_disclosure` 行，不另起一句）。正文 `18` 出现次数 10 语言均为 5，`risk_disclosure` 在正文出现次数均为 1。
- ar 检查：`18+` 已做双向隔离（`check_adult.py` 复核通过）；正文无东阿拉伯数字。
- 未核实事实 12 项（翻译时照实译出，未纠正、未补来源，正文未加“未核实”标记；发布前用户可逐项复核）：见本节末尾清单。

### 1.3 MissAV 核对结论（红线项，通过，无报停）

- **磁盘上的稿子确是批准的改写稿，不是旧的 5 段 602 字版。** zh-CN `.md` MissAV 节现为 3 段正文 + 文末 18+ 行：简介段、检索功能段、定稿句段。批准句逐字一致：
  > “它的版权与合规背景与前四家不同，曾涉及版权判决、相关域名被查封后又频繁变更，访问时请留意相关风险并提防仿冒网站。”
- **旧版痕迹 0 处**：编辑手记句（“写MissAV不能只写它有多方便……”）0 出现；“本专题不提供未经核实的现行域名，读者如需了解，请以公开的法院文件与权威报道为准。”0 出现；“查封之前”在 MissAV 节只出现 1 次（检索功能段内，无重复句）；正文 0 个 `http`、0 个域名（含 `missav.com` 0 出现——正文中的 `MissAV` 均为品牌名本身）。
- **10 语言逐项核对一致，无一处不一致、无一处擅自改写**：每语言 MissAV 节均为 5 个块（`## MissAV` 标题行 + 简介段 + 检索段 + 定稿句段 + 18+ 行），定稿句在正文出现次数均为恰好 1 次，且位于检索段之后、18+ 行之前，与 zh-CN 结构相同。各语言定稿句（与翻译稿 `MISSAV_FIXED` 逐字一致）：
  - zh-TW：“它的版權與合規背景與前四家不同，曾涉及版權判決、相關網域被查封後又頻繁變更，瀏覽時請留意相關風險並提防仿冒網站。”
  - en：“Its copyright and compliance background differs from the other four: it has faced copyright rulings and seen related domains seized and then changed frequently, so please be aware of the risks when visiting and watch out for copycat sites.”
  - ko：“저작권 및 컴플라이언스 배경은 앞의 네 곳과 달라, 저작권 판결을 받은 적이 있고 관련 도메인이 압수된 뒤에도 자주 변경되어 왔으므로, 접속 시 관련 위험에 유의하고 사칭 사이트를 조심하시기 바랍니다。”
  - ja：“著作権とコンプライアンスの背景はほかの4サイトとは異なり、著作権判決を受けたことがあり、関連ドメインが差し押さえられた後に頻繁に変更されてきたため、アクセスする際は関連するリスクに注意し、模倣サイトにご注意ください。”
  - ar：“تختلف خلفيتها في مجال حقوق النشر والامتثال عن المواقع الأربعة الأخرى، إذ سبق أن صدرت بحقها أحكام قضائية في مجال حقوق النشر، وصودرت نطاقات مرتبطة بها ثم تغيرت مرارا، لذا يرجى الانتباه إلى المخاطر ذات الصلة عند الزيارة والحذر من المواقع المقلدة。”
  - th：“พื้นหลังด้านลิขสิทธิ์และการปฏิบัติตามกฎระเบียบของเว็บนี้แตกต่างจากสี่เว็บแรก เคยมีคำพิพากษาด้านลิขสิทธิ์และโดเมนที่เกี่ยวข้องถูกยึดแล้วเปลี่ยนบ่อยครั้ง โปรดระวังความเสี่ยงที่เกี่ยวข้องเมื่อเข้าชมและระวังเว็บไซต์เลียนแบบ”
  - es：“Sus antecedentes en materia de derechos de autor y cumplimiento difieren de los de los otros cuatro: ha enfrentado sentencias por derechos de autor y sus dominios relacionados fueron incautados y luego cambiaron con frecuencia, así que tenga en cuenta los riesgos al visitarlo y tenga cuidado con los sitios imitadores.”
  - fr：“Son contexte en matière de droits d'auteur et de conformité diffère de celui des quatre autres : il a fait l'objet de décisions de justice sur les droits d'auteur et des domaines associés ont été saisis puis ont changé fréquemment, alors soyez attentif aux risques liés à la visite et méfiez-vous des sites imitateurs.”
  - ru：“Её опыт в области авторских прав и соблюдения требований отличается от четырёх остальных: она сталкивалась с судебными решениями по авторским правам, а связанные с ней домены изымались, а затем часто менялись, поэтому при посещении учитывайте связанные риски и остерегайтесь сайтов-подделок。”
- 备注：th 定稿句无句末标点（与翻译稿原文一致，属泰文标点习惯，未改动）。

### 1.4 分类与封面填入说明（两处与源稿的偏差，均已注明）

- **分类 `fun-web-review`：代码层已存在，D1 层待迁移 052 落地。** 分类轮已完成（2026-11-30 12:51）：`CMS_CATEGORIES` 9→11 值（`lib/cms-articles.ts:19-31`，`fun-web-review` 在列，标签“趣站评测”）；各语言标签已补；迁移文件是 `database/migration-052-cms-new-categories-20261130.sql`（**注意是 052，不是 051**——051 已被俄语导航迁移占用，原先写 051 是撞号，已改成 052；本次未新建任何分类迁移）。`parseImportBody` 对本包 0 错误（分类轮已验证，本次独立复核同样 0 错误）。**但迁移 052 尚未执行**——随下次部署落地、在 051-nav 之后执行；生产 D1 的 `cms_articles` CHECK 约束在 052 落地前仍不含 `fun-web-review`，生产导入前须确认 052 已部署（测试环境导入可先行验证）。
- **封面路径填入：只改导入包，未改源稿。** zh-CN 源稿 `.json` 的 `image.src` 本就已填 cover.png；其余 9 语言源稿 `.json` 的 `image.src` 仍为 `''`（翻译轮留待导入包时填）。本次在导入包中把 10 语言 `image.src` 统一填为 `/articles/top5-adult-video-sites-2026/cover.png`，源稿 19 个文件一字未动。广告创意 9 条 `image_url` 同填该路径（封面已在磁盘上核实存在，见 §3.2）。

### 1.5 未核实事实清单（12 项，照实译出、未纠正）

来源：`docs/TOP5_BATCH_PREP_20261130.md` §3 成人相关条目 + 正文逐项复核。发布前用户可逐项复核（不复核也可发，译文已照实译出、正文未加“未核实”标记）。

1. MissAV“片库据第三方指南称超过十万部完整视频”——指南未具名。
2. MissAV“查封之前……月访问量超过三亿次，位列全球网站前六十、日本前十五”——“查封之前”无日期；且 MissAV 无官方成立年份、无可核实运营主体、无公开合规政策。
3. XNXX 品牌始于 1997 年——另有 2000 年之说，草稿取 1997 年。
4. Pornhub / XVideos / XNXX 欧盟 DSA 初步认定——未核实，已淡化为各一句中性短句。
5. 成人篇流量排名：XVideos“2025 年……第三十位左右”、XNXX“2026 年……第四十四位左右”、xHamster“2025 年……第二十九位左右”——来源/口径未注明，Semrush / Similarweb 口径与统计月份差异巨大。
6. Pornhub“全球访问量最大的成人网站”“全球访问量前三十的网站之一”——来源/口径未注明。
7. XVideos 2012 年“一度是全球最大的成人网站，当年月页面浏览量超过千亿次，MindGeek 当年曾试图收购，未能成功”——未具名来源。
8. XNXX“2014 年的一项学术研究收录了它超过一百一十六万条视频的元数据与七万多个标签”——研究未具名。
9. 《金融时报》2023 年报道“WGCZ 旗下两站合计月访问量约六十亿次”——未核对原文。
10. xHamster“支持约三十种语言”“2017 年 1 月还成为首批采用全站加密连接的大型成人站之一”——未核实。
11. 创始人与运营方登记：XVideos / XNXX 创始人斯特凡·米歇尔·帕卡德、运营方 NKL Associates；xHamster 创始人奥列格·内特片科与德米特里·古谢夫、运营方 Hammy Media；Pornhub 2007 年 5 月蒙特利尔上线、隶属 Aylo 集团——均未逐项核对登记文件。
12. Pornhub“自 2020 年 12 月起仅允许通过验证的上传者发布内容”“自愿加入美国国家失踪与受虐儿童中心的报告计划”——未核对原始公告/报告。

## 2. 导入后还需补的文章级字段（导入包里没有，需在后台或后续步骤填）

- `related_articles_json`：四篇 Top-5 互链。导入包未填（其余两篇尚在准备/未发布，目标 slug 只有 Asian 篇 `top-5-asian-online-casinos-2026` 已发布）。发布时在后台补：`["top-5-asian-online-casinos-2026", "top-5-crypto-exchanges-2026", "top-5-crypto-casinos-2026"]`（后两者待其发布后才有效，勿提前链向未发布页）。
- `brand_links_json`：通用分支不渲染（`brandLinksOf` 只认 Asian 五品牌 key），本篇不需要；五家品牌官网链接在正文收尾处为文字提及，无外链（正文 0 个链接，符合“文案里不放三方链接”规则）。
- `featured_image` / `image_alt`：封面图已定（§3.2），导入包 10 语言 `image.src` 已填；导入后核对后台 `featured_image` 是否随导入落库（`parseImportDraft` 的 `image.src` → `featured_image` 映射），若未落库则在后台补填，OG 图片随之生效（需 B2 代码改动先行）。
- `risk_disclosure` / `affiliate_disclosure`：10 语言均已在翻译稿中提供，随导入入库（18+ 与“品牌链接现为公开官方链接”声明各语言齐全）。
- `platform_card_slug`：10 语言全部 `''`——成人篇五家均不在平台收录体系内（`platforms.is_adult` 标记机制另议），通用分支的收录卡片区不展示，无需补。

## 3. SEO 准备

### 3.1 通用分支现状（`app/[locale]/articles/[slug]/page.tsx` `generateMetadata`，已读代码核实，与赌场篇共用同一缺口）

| 项 | 状态 | 说明 |
|---|---|---|
| title / description / keywords | ✅ 已有 | 读 `translation.seo_title \|\| h1` / `meta_description` / `keywordsOf` |
| canonical（自指，每语言） | ✅ 已有 | `${SITE_URL}/${locale}/articles/${slug}` |
| hreflang 全语言 + x-default | ✅ 已有 | 循环 `LOCALES`（10 语言，含 ru）+ `x-default=/en` |
| OG title / description / type=article | ✅ 已有 | 通用分支有 |
| OG `url` | ❌ 缺 | 仅专题分支（Asian）有；通用分支无 |
| OG image | ❌ 缺 | 通用分支无 `images`；封面图本身已定（本篇无此双重缺口，见 §3.2） |
| Twitter 卡片 | ❌ 缺 | 通用分支无 `twitter` 字段；`lib/seo.ts` 的 `pageSeo`（含 Twitter `summary_large_image` + robots）未被文章详情页使用 |
| JSON-LD Article + BreadcrumbList | ❌ 缺 | 仅专题分支经 `top5JsonLd` 输出；通用分支零 JSON-LD |
| JSON-LD FAQPage | 不适用 | `faq_json` 为空，Asian 行为是不输出 FAQPage |
| robots（index/follow） | ❌ 缺 | 文章详情页无 robots 指令；默认可索引。草稿/未发布页走 `notFound()`，无索引风险 |
| H1（每语言） | ✅ 已有 | 渲染 `translation.h1 \|\| seo_title` |

### 3.2 待接入字段值（代码改动 B2 时直接用，不用再查）

基础地址（已核实，赌场篇 §3.5）：`SITE_URL = https://jb8-ai.tronglanh39.workers.dev`。

- **封面图（已核实存在，文字无错）**：
  - `public/articles/top5-adult-video-sites-2026/cover.svg`（2,663 字节，1200×630）与 `cover.png`（2048×1152，RGB，1,407,879 字节）均在磁盘上。
  - SVG 文字内容逐字核对：“TOP 5”“2026 成人视频网站”“五大成人视频网站精选 · 仅限成年人 · JB8.ai 专题”“JB8.ai”——无错别字；播放三角 + 柔光抽象图形，无人物、无品牌官方图、无 MissAV 截图，符合批准口径（“仅限成年人”）。
  - 导入包与广告创意统一用 PNG 路径：`/articles/top5-adult-video-sites-2026/cover.png`（与 zh-CN 源稿 `.json` 的 `image.src` 一致；Asian 篇广告用的是 `.svg`，本篇用 `.png`，以导入包为准）。
- **Canonical / OG url（10 条，每语言 1 条）**：
  - `https://jb8-ai.tronglanh39.workers.dev/zh-CN/articles/top-5-adult-video-sites-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/zh-TW/articles/top-5-adult-video-sites-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-adult-video-sites-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/ko/articles/top-5-adult-video-sites-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/ja/articles/top-5-adult-video-sites-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/ar/articles/top-5-adult-video-sites-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/th/articles/top-5-adult-video-sites-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/es/articles/top-5-adult-video-sites-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/fr/articles/top-5-adult-video-sites-2026`
  - `https://jb8-ai.tronglanh39.workers.dev/ru/articles/top-5-adult-video-sites-2026`
- **OG image / Twitter image**：`https://jb8-ai.tronglanh39.workers.dev/articles/top5-adult-video-sites-2026/cover.png`（封面已定，可直接用；B2 代码改动时填入 `images: [featured_image]`）。
  - 各语言 `image.alt`（已随翻译稿提供，B2 时直接用）：zh-CN“2026年全球五大成人视频网站”；zh-TW“2026年全球五大成人影片網站”；en“Top 5 Adult Video Sites in the World 2026”；ko“2026 세계 5대 성인 동영상 사이트”；ja“2026年世界5大アダルト動画サイト”；ar“أفضل 5 مواقع فيديو للبالغين في العالم 2026”；th“5 เว็บวิดีโอผู้ใหญ่ระดับโลก 2026”；es“Los 5 grandes sitios de vídeos para adultos del mundo en 2026”；fr“Top 5 des sites de vidéos pour adultes dans le monde en 2026”；ru“Топ-5 сайтов видео для взрослых в мире 2026 года”。
- **Twitter 卡片**：`twitter: { card: "summary_large_image", title: <各语言 seo_title>, description: <各语言 meta_description>, images: [封面 URL] }`（仿 `lib/seo.ts pageSeo`）。
- **JSON-LD Article（每语言 1 份，`top5JsonLd` 同款字段）**：
  - `@type: Article`；`headline` = 各语言 `seo_title`；`description` = 各语言 `meta_description`；`image` = `[SITE_URL + 封面路径]`；`author` = `{ "@type": "Organization", "name": <各语言 author>, "url": SITE_URL }`；`datePublished` = `2026-11-30`；`dateModified` = 发布时 `updated_at` 日期（导入时未知，发布后填实际值）；`mainEntityOfPage` = 对应语言 canonical URL。
  - **JSON-LD BreadcrumbList**：`Home（SITE_URL/{locale}）> 文章（SITE_URL/{locale}/articles）> <各语言 h1>`，每语言 1 份。
  - **JSON-LD FAQPage**：不输出（`faq` 为空）。

### 3.3 代码改动清单（只列计划，未动手；与赌场篇共用 B2/B3/B4，不要重复做代码改动）

| 顺序 | 文件 | 改动大纲 |
|---|---|---|
| B2 | `app/[locale]/articles/[slug]/page.tsx`（通用分支） | ① `generateMetadata` 补 OG `url` + `images: [featured_image]`；② 补 Twitter 卡片（仿 `lib/seo.ts pageSeo`）；③ 正文补 JSON-LD（通用版 Article + BreadcrumbList，可抽新函数 `lib/article-jsonld.ts`，勿复用 `top5JsonLd`——其 `about` 写死 Asian 五品牌、`url` 写死 `TOP5_SLUG`、封面写死 Asian `cover.svg`）。**赌场篇与成人篇共用此一次改动**，勿各做一份 |
| B3 | 同上（通用分支正文） | 挂载文章页内 D 位：`<AdSlot slot="D" locale={l} />`（仿 `Top5CasinosArticle.tsx:240` 位置）。不改 `Top5CasinosArticle`（Asian 专用）。**三篇共用，1 处改动** |
| B4 | `app/sitemap.ts` | 把硬编码的单篇 Asian 改为数组循环，加赌场篇、交易所篇、成人篇各 10 条（共 +30 条；本篇 10 条见 §3.4）。`/explorer` 是否入 sitemap 另议，与本篇无关 |

### 3.4 Sitemap 需加的 10 条

在现有 Asian 条目后加成人篇条目（同款式：`changeFrequency: "weekly"`，`priority: 0.8`，`alternates.languages` 为全语言 hreflang）：

- `https://jb8-ai.tronglanh39.workers.dev/zh-CN/articles/top-5-adult-video-sites-2026`
- `https://jb8-ai.tronglanh39.workers.dev/zh-TW/articles/top-5-adult-video-sites-2026`
- `https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-adult-video-sites-2026`
- `https://jb8-ai.tronglanh39.workers.dev/ko/articles/top-5-adult-video-sites-2026`
- `https://jb8-ai.tronglanh39.workers.dev/ja/articles/top-5-adult-video-sites-2026`
- `https://jb8-ai.tronglanh39.workers.dev/ar/articles/top-5-adult-video-sites-2026`
- `https://jb8-ai.tronglanh39.workers.dev/th/articles/top-5-adult-video-sites-2026`
- `https://jb8-ai.tronglanh39.workers.dev/es/articles/top-5-adult-video-sites-2026`
- `https://jb8-ai.tronglanh39.workers.dev/fr/articles/top-5-adult-video-sites-2026`
- `https://jb8-ai.tronglanh39.workers.dev/ru/articles/top-5-adult-video-sites-2026`

注：现行 `app/sitemap.ts` 只硬编码 Asian 一篇（`sitemap.ts:61`）；本篇发布后 sitemap 增加 10 条，三篇合计 +30 条。赌场篇文档提到的计数公式与“531 条”之谜未复核，本篇不引用。

### 3.5 域名核实（赌场篇已核实，本篇沿用，不再是未核实项）

- 代码：`lib/seo.ts:25-26` 默认 `https://jb8.ai`，环境变量优先；`wrangler.toml` `[vars]` 已设 `NEXT_PUBLIC_SITE_URL = "https://jb8-ai.tronglanh39.workers.dev"`（生产部署配置）。
- 线上实测（赌场篇 2026-11-30 12:28，curl 公开页）：`https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-asian-online-casinos-2026` 返回 200，`rel="canonical"` 与 `og:url` 均为 workers.dev，全页无 `jb8.ai` 字符串残留。
- 结论：生产 canonical / OG / sitemap 域名已是 workers.dev，本篇 §3.2 / §3.4 的 URL 可直接用；`jb8.ai` 只剩代码默认值，未生效。

## 4. 广告准备

### 4.1 亚洲篇现有配置（对照，`database/seed-top5-casinos-ads.sql` 已读）

- 创意 9 条（`crea-top5-<lang>`，9 语言，无 ru），`slot_id='slot-d'`，`status='approved'`，图片均为本站自有封面 `/articles/top5-casinos-2026/cover.svg`，`target_url` 已切 workers.dev。
- 活动 45 条（`camp-top5-<a–e>-<lang>`，5 位 × 9 语言），`priority=20`，`device='all'`，排期 2026-11-28 → 2027-05-28。
- 弹窗 9 行（`popup_ad`，`id='popup'`，中央、延迟 5 秒、每天最多 1 次、`pages='all'`、`devices='all'`、`enabled=1`），同排期。

### 4.2 成人篇缺的 9 创意 + 45 活动（清单，见机器可读文件）

完整清单：`docs/drafts/top5-adult-video-sites-2026-ads.json`（9 创意 + 45 活动，id 唯一性已校验；创意 id 与活动 id 各自无重复，45 条活动的 `creative_id` 均指向本篇 9 创意之一）。

- **创意（9 条，9 语言，无 ru——与 Asian 口径一致；ru 广告是全站缺口，见 §5）**：id `crea-adult-<lang>`（`zh-cn / zh-tw / en / ko / ja / ar / th / es / fr`）；`slot_id='slot-d'`；`advertiser='JB8.ai'`；`title` = 各语言 `seo_title`；`body` = 各语言 `subtitle`；`target_url` = `https://jb8-ai.tronglanh39.workers.dev/{locale}/articles/top-5-adult-video-sites-2026`；`image_url` = **已填** `/articles/top5-adult-video-sites-2026/cover.png`（封面已在磁盘上核实，见 §3.2）；`status` = **TBD（Asian 范式为 `approved`，须用户点头后才置为可投放）**。
- **活动（45 条，5 位 × 9 语言）**：id `camp-adult-<a–e>-<lang>`；`slot_id` 对应 `slot-a` / `slot-b` / `slot-c` / `slot-d` / `slot-e`；`creative_id` 对应本篇创意；`device='all'`；`weight=1`（Asian 同款）；`starts_at` / `ends_at` = **TBD（null，未定）**；`priority` = **TBD（null，未定）**；`status` = **TBD（Asian 范式为 `active`，须用户定排期后才激活）**。
- **对照（用户已定、供参考，不得直接套用）**：Asian 篇 `priority=20`、排期 2026-11-28 → 2027-05-28；赌场篇已定“亚洲优先、赌场靠后、同排期到 2027-05-28、弹窗轮换”（赌场篇 priority 低于 20，具体数值 seed 时定）。成人篇三项（起止日、优先级、弹窗）用户均未定，文件里全部留 null/TBD，未编任何数字。

### 4.3 两个阻塞点（未擅自决定）

**阻塞点 1 — 文章页内 D 位未挂载（代码改动 B3，与赌场篇共用）。**
通用分支（`app/[locale]/articles/[slug]/page.tsx` 非 TOP5 slug 路径）正文只有 `<CmsArticleView>`（浏览量统计），没有任何 `<AdSlot>`（已读代码核实，见 §3.1）。只有 Asian 专用组件 `components/Top5CasinosArticle.tsx:238-240` 挂了 `<AdSlot slot="D" />`。即：成人篇若走通用分支发布，**文章页内将无广告**，除非做 B3 改动（通用分支加 `<AdSlot slot="D">`，三篇共用，1 处改动）。不改 `Top5CasinosArticle`（Asian 专用，品牌 chips/锚点写死 m88/bk8/fun88/pinnacle/mk，不可复用）。

**阻塞点 2 — 弹窗单槽位已被 Asian 篇占用，且赌场篇已定轮换。**
`lib/popup.ts`：`POPUP_ID='popup'`，全站只有 1 个弹窗；`popup_ad` 每个 locale 只有 1 行，9 行全被 Asian 篇占用（中央、延迟 5 秒、每天最多 1 次，2026-11-28 → 2027-05-28）。赌场篇已定方案 B 轮换（2026-11-30 12:31：Asian 篇与赌场篇按时间段轮换弹窗内容，同一时间只有一篇；需另写轮换执行表，无现成机制，切换周期待定）。成人篇作为第三家，未定。可选方案（需用户选其一）：

| 方案 | 做法 | 后果 |
|---|---|---|
| A. 替换 | 9 行 `INSERT OR REPLACE INTO popup_ad id='popup'` 改为成人篇 | Asian 篇与赌场篇失去弹窗；两篇的站外广告位（A–E）不受影响 |
| B. 加入轮换 | 三篇按时间段轮换弹窗内容（Asian / 赌场 / 成人），同一时间只有一篇；需另写三篇轮换执行表，无现成机制 | 三篇都能弹，但每篇分到的弹窗时间更少；切换周期待定 |
| C. 放弃 | 成人篇不做弹窗，只做 A–E 位 + 文章页内 D 位 | 推广力度弱于 Asian 篇与赌场篇，但零冲突、零执行成本 |

## 5. 还缺的用户决策（发布前必须定）

| # | 决策 | 现状 / 建议 |
|---|---|---|
| 0 ★ | 分类迁移 052 部署 | 代码层已完成（`fun-web-review` 在 `CMS_CATEGORIES`，见 §1.4）；D1 层迁移 `database/migration-052-cms-new-categories-20261130.sql` **尚未执行**，随下次部署落地、在 051-nav 之后执行。生产导入前须确认 052 已部署，否则 `cms_articles` CHECK 约束会拒收本篇分类 |
| 1 ★ | 弹窗策略 | ❌ 未定：替换 / 加入三篇轮换 / 放弃（见 §4.3）；赌场篇已定轮换（方案 B），切换周期待定 |
| 2 ★ | 广告优先级 | ❌ 未定：Asian 篇 priority=20、赌场篇靠后（低于 20）；成人篇排第几、具体数值多少均未定。同 priority 互相顶替的问题由分级解决（赌场篇已定方向） |
| 3 ★ | 广告排期 | ❌ 未定：Asian 篇 2026-11-28 → 2027-05-28；赌场篇已定同排期到 2027-05-28；成人篇起止日未定 |
| 4 | 封面图 | ✅ 已定：`public/articles/top5-adult-video-sites-2026/cover.svg` + `cover.png` 已在磁盘上，文字无错（见 §3.2） |
| 5 | ru 是否与九语言同批发布 | ru 翻译行可随导入入库并向 `/ru` 用户展示（回退链 `[ru, en]`）；但后台表单无法新建/编辑 ru 行（`CMS_LOCALES` 不含 ru）。若 ru 延后，导入时可先不发布 ru 翻译行（保持 `draft`），ru 用户先看英文版 |
| 6 | 短版 vs 长版 | 本次按短版交付（FAQ / 参考资料 / 比较表全空）。如要补 7 条 FAQ + 参考资料，需另行撰写并逐语言翻译，`faq_json` 非空后 FAQPage JSON-LD 才会输出 |
| 7 | 相关文章互链 | 发布时在后台补 `related_articles_json`（见 §2）；其余两篇未发布前勿链向未发布页 |
| 8 | 12 项未核实事实 | 见 §1.5；发布前用户可逐项复核（不复核也可发，译文已照实译出、未加“未核实”标记） |

★ 为缺一不可开工的项（其中 0–3 直接卡住导入与广告完整形态；5–8 可在发布后补，但须在发布前知会用户）。

## 6. 发布执行顺序（用户点头后，按此顺序做，本次未动手）

1. 用户决策（§5 的 0–3 项）→ 2. 确认迁移 052 已随部署落地（生产 D1 `cms_articles` CHECK 含 `fun-web-review`）→ 3. 代码改动 B2–B4 本地验证（tsc / ESLint / build / 测试；与赌场篇共用一次改动，勿重复做）→ 4. 部署代码到测试环境验收（OG / Twitter / JSON-LD / D 位 / sitemap 逐项）→ 5. 后台导入成人篇（`docs/drafts/top5-adult-video-sites-2026-import.json`，draft）→ 6. 翻译行审核发布 + 文章审核发布（可先发 9 语言，ru 按 §5 第 5 项决定）→ 7. 执行广告 seed（测试环境先验 9 创意 + 45 活动，`serveAd` 各位实测）→ 8. 弹窗决策执行（§4.3）→ 9. 生产部署 + 线上逐项核对（10 语言抽查 + sitemap 计数 + 各广告位实测 + 弹窗实测）。

## 7. 本次核查记录

- 核查时间：2026-11-30 12:4x–12:5x；只读核查 + 生成 3 个新文件（导入包、广告清单、本文档）。未改线上文章代码、未动 D1、未碰 Logo 文件与 staging 实拍、未发布、未部署。未新建分类迁移（引用既有 052，见 §1.4）。
- 导入包校验：Python 复核对照 `parseImportDraft` / `validateSeo` / `validateSubtitle` 规则，0 错误；10 语言 `.md` 与 `.json` 正文逐字一致；正文无 http、无域名；MissAV 定稿句 10 语言各恰好 1 次；18+ 提示句 10 语言各 5 处。
- MissAV 核对：zh-CN 磁盘稿确为 2026-11-30 12:13 批准的改写稿（见 §1.3）；10 语言定稿句逐项一致，0 不一致；旧版痕迹 0 处。
- 域名核实：沿用赌场篇 §3.5（2026-11-30 12:28 线上实测 workers.dev）。
- 封面核实：`cover.svg` 文字逐字读过，无错；`cover.png` 2048×1152 已确认。
- 分类核实：`fun-web-review` 在 `lib/cms-articles.ts:25`；迁移 `database/migration-052-cms-new-categories-20261130.sql` 已读（CHECK 含 11 值）；迁移尚未执行（分类轮 12:51 确认，随下次部署落地）。
- 通用分支核实：`app/[locale]/articles/[slug]/page.tsx` 通用分支 `generateMetadata` 的 OG 无 `url`/无 `images`、无 `twitter`、正文无 JSON-LD、无 `<AdSlot>`（已读代码）；`app/sitemap.ts:61` 只硬编码 Asian 一篇。
- 未核实项：线上 D1 中 Asian 篇 `related_articles_json` 当前值、弹窗/广告活动实际投放状态、sitemap 线上实际条数；成人篇 12 项事实（见 §1.5）；7 个非中英分类标签为按赌场风格推断（分类轮备注，需母语者复核，与本篇发布无直接关系）。

## 8. 用户补充决定（2026-11-30 12:35）：全部放在资讯精选里

- 用户决定：三篇 Top-5 专题**全部放在首页“资讯精选”里**（不只是赌场篇）。
- 机制已核实（代码，不是推断）：首页资讯精选 = `getFeaturedArticleCards(db, locale, 4)`（`lib/cms-store.ts`），只读 CMS 已发布行，按 `publish_at` 倒序，最多 4 篇，按 slug 去重；“新文章发布后自动出现，不再只认一个 slug”。未批准的草稿绝不出现。
- 算数：三篇新文章 publish_at 均为 2026-11-30T13:00:00+08:00，加上已发布的亚洲篇，正好 4 篇，恰好占满 4 个卡位；之后再发新文章会按 publish_at 把旧的顶出去。
- 对发布流程的影响：不需要额外代码改动，发布即进入资讯精选；但分类缺口当时仍在——现已解决代码层（`fun-web-review` 在 `CMS_CATEGORIES`），只剩迁移 052 部署落地（§5 第 0 项）。
- 封面图已定（§5 第 4 项）；ru 同批、短版 vs 长版、互链、12 项事实复核仍待定。
