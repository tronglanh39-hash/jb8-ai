# Top-5 三篇专题 · 并行准备文档（Batch Prep）

- 日期：2026-11-30（协调人汇编）
- 依据：用户 2026-11-30 09:17 批准（三篇翻译 + 发布 + 广告 + SEO 测试）；用户 2026-11-30 11:23 要求同时工作加快进度
- 性质：**只做准备，不部署**。本文档未改任何线上文章代码、未动 D1、未碰 Logo 文件。所有改动均以“文件清单 + diff 计划”形式列在 §7，等下一步指令再动手。
- 线上当前版本（背景）：2cff7340
- 工作方式：三组并行只读核查（源稿组 / 翻译组 / 发布·广告·SEO 组），本协调人本地复核后汇编。

## 0. 结论先行（实情）

| 项 | 实情 |
|---|---|
| 三篇是什么 | 见 §1，三篇均为仅 zh-CN 草稿（`.md` 各 1 份），未翻译、未入库、未发布、未部署 |
| 翻译完成度 | **0 / 9 语言**（每篇；zh-CN 为源，zh-TW/en/ko/ja/ar/th/es/fr/ru 全缺；连 zh-CN `.json` 都没有）。合计待建 57 个文件，译文约 19 万字符（估算） |
| 发布 | 通用 CMS 分支可用，但 2 个分类不存在、sitemap 未接入、ru 不在 `CMS_LOCALES` |
| 广告 | 每篇缺 9 创意 + 45 活动（三篇合计 27 + 135）；文章页内 D 位通用分支未挂载；弹窗单槽位已被 Asian 篇占用 |
| SEO | 通用分支缺 OG url/image、Twitter 卡片、全部 JSON-LD；sitemap 只硬编码 Asian 一篇 |
| 最大口径风险 | **MissAV 不是淡化的一句话**：成人篇 MissAV 节为完整 5 段 602 字、三处风险表述，L77 还有编辑手记口吻的元评论句，发布前必须改写/删除（见 §2） |
| 部署前置 | 至少 5 项用户决策未决（§8 标 ★），缺一不可开工其中多项 |

---

## 1. 三篇各是什么（源稿组核实）

三篇结构完全一致：头部元数据（标题/slug/分类/SEO/作者/发布日期 2026-11-30）+ H1 + 2 段导语 + 5 个 H2 品牌节（每节 5 段）+ 结尾小字。无目录/H3/列表/表格/评分/FAQ/参考资料节。

| 篇 | 标题 | slug（文件 L3） | 分类（稿头建议） | 5 家名单 | 正文字数 | 状态 |
|---|---|---|---|---|---|---|
| 交易所 | 2026年全球五大数字货币交易所：规模、合规与产品全评测 | `top-5-crypto-exchanges-2026` | exchange-review | Binance、OKX、Bybit、Coinbase、Bitget | 3,128 字 | 草稿：仅 zh-CN `.md` |
| 加密赌场 | 2026年全球五大加密赌场：规模、赞助与玩法全评测 | `top-5-crypto-casinos-2026` | casino-review | Stake、BC.GAME、Shuffle、Rainbet、Duelbits | 3,141 字 | 草稿：仅 zh-CN `.md` |
| 成人视频 | 2026年全球五大成人视频网站：内容、功能与合规全评测 | `top-5-adult-video-sites-2026` | fun-web-review | Pornhub、XVideos、XNXX、xHamster、MissAV | 3,067 字 | 草稿：仅 zh-CN `.md` |

- 状态依据：`docs/drafts/top5-2026-research-summary.md` L3 明写“只做调研与中文主稿；未翻译、未入库、未发布、未部署”。
- 三篇 slug 在 `database/`、`lib/`、`app/` 中 grep 0 命中（无 seed、无代码引用）。协调人本地复核 2026-11-30 11:2x：三篇 `.md` 存在（各约 9.2–9.3 KB），无任何 `.json`/翻译稿；`public/articles/` 下只有 `top5-casinos-2026/`。
- 对照已发布篇：`top5-asian-casinos-2026` 在 `docs/drafts/` 下有 19 个文件（9 语言 `.json` + `.md` + 检查表），正文 5,289 字，每品牌节 769–1,001 字；新稿每节仅 551–603 字，属约 3,100 字的宣传短稿体例。
- 结尾小字：交易所篇“投资有风险，请理性参与。具体优惠信息以官方网站为准。”；赌场篇“18+。请理性参与、量力而行；未成年人与禁赌地区居民不得参与。具体优惠信息以官方网站为准。”；成人篇“18+。本专题仅面向成年人，未成年人不得访问相关网站；请遵守所在地法律法规。”

---

## 2. 淡化版口径逐项核对（源稿组）

### 2.1 MissAV —— ⚠️ 不通过

- 保留在篇内：通过。第 5 节（L67–L77），SEO 标题/描述/关键词（L6–L8）与导语 L15 均具名。
- 无当前域名：通过。全文无 `missav.com` 或任何域名串；L77 明写“本专题不提供未经核实的现行域名，读者如需了解，请以公开的法院文件与权威报道为准”。
- 无配图：草稿层面通过——三篇 `.md` 均无任何 `![]` 图片引用；但发布层面仍缺图（见 §5）。
- **“只出现淡化一句话”：不通过。** MissAV 节是完整 5 段（602 字），风险表述出现在三处，而非一句：
  - L73：“不过，它的版权与合规背景与前四家不同，访问时须留意相关风险。”
  - L75：“它曾涉及版权判决，相关域名被查封后又频繁变更，访问时须注意相关风险。”
  - L77（三句）：“写MissAV不能只写它有多方便，更要写清它的另一面：版权判决、域名查封与频繁变更，本身就是访问风险的一部分。版权与域名层面的变化，提醒读者在访问时多留一份注意，也须留意仿冒网站的风险。本专题不提供未经核实的现行域名……”
  - 其中 L77 首句“写MissAV不能只写它有多方便……”是编辑手记口吻的元评论，不像可发布的正文，发布前必须改写或删除。
  - 汇总稿淡化记录称“版权判决与域名查封段 → 一句”，与文件实际（L73+L75+L77 三处）不符，汇总稿口径与成稿不一致，需发布组/用户裁定以哪版为准。
  - 次要问题：L71 同一段内“查封之前”重复两次。

### 2.2 三句残留提示句 —— 通过（原样保留，待用户拍板）

1. 赌场篇 Duelbits 节结尾（`top5-crypto-casinos-2026.md` L77）：“安全事件提醒玩家保持清醒，但它的产品与口碑依然值得认真对待。”
2. 交易所篇 Bybit 节结尾（`top5-crypto-exchanges-2026.md` L53）：“安全事件提醒每一位用户：再大的平台也要看安全记录。”
3. 交易所篇 Binance 节结尾（`top5-crypto-exchanges-2026.md` L29）：“合规短板同样真实存在，但这并不妨碍它成为全球加密市场的定价中心。”

### 2.3 七家引擎排名 —— 通过（正文无任何相关写法）

三篇 `.md` grep “七家引擎 / Yandex / Naver / 实测第” 0 命中。注意：汇总稿 §4 第 6 项“七家引擎逐一实测（如用户坚持）”仍是待办，不是已完成项。

### 2.4 其他敏感/禁词 —— 通过

三篇 grep “待核实 / 未核实 / 来源冲突 / 未获证实 / 被盗 / 认罪 / 罚款 / 缺席判决 / 盗版站 / 初步认定 / 立案 / 深度伪造 / 史上最大 / 数年内第二次” 0 命中；无具体奖励数字、无“返佣/佣金/分成/联盟计划”（赌场篇“返水、VIP、每日竞赛”等仅为定性表述，符合“奖励只定性”口径）。

---

## 3. 未核实事实清单（逐条标“未核实”，绝不编造）

引自汇总稿 §2/§4 或草稿自身措辞：

- **Bitget 是否持新加坡 MAS 牌照**——未核实。草稿自身承认各方说法直接冲突，“须以新加坡金融管理局官网登记为准”。
- **Binance 2026-10-29 约 63 亿美元被盗报道**——未核实，且主稿未写；发布前必须再核。
- **BC.GAME 牌照到期日**——未核实（2026-10 与“续至 2027-10”两种说法）；草稿只写“2024年10月签发”，未写到期日。莱斯特城终止草稿只写“2026年11月协商终止”，汇总稿给的是 2026-11-18——未核实。
- **Duelbits 2026-09-24 热钱包被盗约 700 万美元**——未核实（底层事实已被淡化句替代，草稿无金额/日期）。
- **Rainbet 运营方名称不统一**（Rain Group Ltd vs RBGAMING N.V.）、页脚验证徽章曾短暂显示牌照无效——未核实；草稿已回避运营方名。
- **Shuffle 游戏数 4,000–5,700 款口径不一、Trustpilot 评分曾因违规被暂停、泰国 2026-10 封禁报道**——未核实；草稿均未写。
- **OKX“2026年11月的一份综合评测里……满分十分里的八分位列第一”**（L33）——未核实，评测未具名。
- **Binance“2026年第二季度现货市场份额接近四成”**（L21）、**Bybit“约一成”**（L45）、**Coinbase“全球现货交易量位列第三至第七区间”**——未核实，来源未具名。
- **Duelbits“在一家覆盖四十九家加密赌场的榜单里……总分第一……赔付速度单项拿了满分”**（赌场篇 L73）——未核实，榜单未具名。
- **Rainbet“链上存款量在2026年一度冲到行业前三”**（L63）——未核实。
- **MissAV“片库据第三方指南称超过十万部完整视频”**（L69）、**“查封之前……月访问量超过三亿次，位列全球网站前六十、日本前十五”**（L71）——未核实（指南未具名；“查封之前”无日期）；且 MissAV 无官方成立年份、无可核实运营主体、无公开合规政策——未核实。
- **XNXX 创立年份 1997 vs 2000**——未核实（草稿取“品牌始于1997年”）；**Pornhub/XVideos/XNXX 欧盟 DSA 初步认定**——未核实，已淡化为各一句中性短句。
- **成人篇流量排名**（XVideos“2025年……第三十位左右”、XNXX“第四十四位左右”、xHamster“第二十九位左右”）——未核实，汇总稿 §2 指出 Semrush/Similarweb 口径与统计月份差异巨大，草稿未注明来源/口径。

---

## 4. 翻译准备（翻译组）

### 4.1 翻译量（实测）

三篇结构一致：前置元数据 10 行 + H1×1 + 导语 2 段 + 平台小节 5 个（每节 5 段）+ 风险尾注 1 段 = 正文 28 段/篇。

| 篇目 | 全文字符 | 去空白字符 | 汉字 (CJK) | 正文字符 | 行数 | 数字出现 |
|---|---|---|---|---|---|---|
| 交易所 | 3,635 | 3,542 | 2,551 | 3,205 | 80 | 57 |
| 加密赌场 | 3,650 | 3,549 | 2,472 | 3,226 | 80 | 45 |
| 成人视频 | 3,568 | 3,470 | 2,554 | 3,149 | 80 | 40 |
| 合计 | — | — | — | 约 9,580 | — | — |
| 对照 Asian 篇 | 5,424 | 5,289 | 3,624 | 5,024 | 80 | 136 |

- 待译语言（每篇）：zh-CN 为源，另 **9 语言待译：zh-TW、en、ko、ja、ar、th、es、fr、ru**。Asian 篇已有其中 8 个（缺 ru）；**ru 三篇均为从零新建**，Asian 篇也无 ru 版可参照。
- 按 Asian 篇实测膨胀比推算的译文体量（正文字符/篇）：zh-TW ~1.0×（≈3,200）、ko 1.52×（≈4,900）、ja 1.44×（≈4,600）、en 2.76×（≈8,900）、ar 2.63×（≈8,400）、th 2.58×（≈8,300）、es ~3.2×（≈10,300）、fr ~3.4×（≈10,800）、ru 按 en 级 2.7× 估算（≈8,600，纯估算，需实测修正）。三篇 9 语言译文合计约 **19 万字符**（不含前置元数据/SEO 字段）。
- **翻译完成度：每篇 0/9 语言，合计 0/27。** 另 zh-CN `.json` 亦缺（每篇 1 个），见 §4.4。
- 三篇正文均无具体奖励金额数字（只有定性表述），翻译时无奖励数字换算工作，但须核查不得自行补写任何金额。

### 4.2 Asian 篇翻译范式（对照总结）

- 文件命名：`top5-<stem>-2026.{locale}.md` + 同名 `.{locale}.json`；zh-CN 主稿无 locale 后缀。**注意陷阱**：文件名 stem ≠ JSON 内 `slug`。Asian 篇 slug 是 `top-5-asian-online-casinos-2026`，文件名却是 `top5-asian-casinos-2026`。三篇沿用此例：slug 为 `top-5-crypto-exchanges-2026` 等，文件名 stem 为 `top5-crypto-exchanges-2026` 等（仅 `top-5`→`top5`）。
- JSON 结构（21 个键，九语言完全一致）：`slug, category, locale, seo_title, meta_description, keywords, longtail, search_intent, h1, subtitle, author, publish_at, image{src,alt}, risk_disclosure, affiliate_disclosure, platform_card_slug, body_markdown, faq, internal_links, external_sources, sponsor_images`。`slug/category` 各语言不变；`image.src` 与 `platform_card_slug` 为空字符串。
- 标题/meta：本地化重写而非直译；前置元数据标签本身也被本地化（en 用英文标签；ar 用阿拉伯语标签，`slug/category` 值保持拉丁原文）；作者 zh“JB8.ai 内容运营组”→ en “JB8.ai Content Team” → ar “فريق محتوى JB8.ai”。
- 长度红线（构建器自检）：`seo_title ≤70 字符、meta_description ≤160 字符、subtitle ≤200 字符、keywords = 10 条、longtail = 7 条`。实测 Asian 篇 ar/th/es/fr 的 longtail 为 8 条（与“=7”断言不一致，属已知出入）。
- 平台名：拉丁品牌名一律保留原文，任何语言都不音译。中文品牌名保留中文 + 括号注拉丁名，但括号顺序因语言而异（en 首提拉丁在前；ar 首提中文在前；ar 的 SEO 标题/关键词用音译如 `بيناكل` + 保留拉丁作关键词）。
- 数字：年份、百分比、数量全部用西式阿拉伯数字，ar 亦然（无东阿拉伯数字 ٠-٩）；中文分数词换算为百分比（“四成”→ “close to 40%”）。
- 风险尾注（18+ 句）每语言完整本地化，不得留中文。
- ⚠️ **重要出入：检查表 ≠ 磁盘现状**：`top5-asian-casinos-2026-LOCALIZATION-CHECKLIST.md` 描述的是长版（正文 29,302 字符、H2 12 个、FAQ 7 条、外部来源 50 条）；但磁盘现存 Asian 篇是短版宣传重写稿（正文仅 4,991 字符、H2 5 个、`faq=[]、external_sources=[]、internal_links=[]`）。三篇新稿与短版同构（无 FAQ、无参考资料节、无比较表）。因此：**要么**新三篇按短版交付（JSON 的 faq/external/internal 留空数组，构建器 FAQ=7 / 外链 48 条等断言须改写），**要么**另行撰写 7 条 FAQ + 参考资料并逐语言翻译。**待拍板的开放决策，翻译组不得自行假设。**

### 4.3 翻译样稿（每篇 1 个代表段落：en + ru + ar）

**（1）交易所篇 — Binance 首段（源文）**
> 说到数字货币交易所，Binance是绕不开的第一个名字。2017年7月创立，九年时间从一家新交易所长成全球交易量断层第一的行业巨头，现货与衍生品双双居首，2026年第二季度现货市场份额接近四成，领先优势无人能及。

- EN: When it comes to crypto exchanges, Binance is the first name you cannot skip. Founded in July 2017, it grew in nine years from a newcomer into the industry's runaway leader by trading volume, ranking first in both spot and derivatives; in Q2 2026 its spot market share was close to 40%, a lead no rival could match.
- RU: Говоря о криптовалютных биржах, нельзя обойти стороной Binance — первое имя в списке. Основанная в июле 2017 года, за девять лет она выросла из новичка в безоговорочного лидера отрасли по объёму торгов, занимая первое место как на спотовом рынке, так и в деривативах; во втором квартале 2026 года её доля спотового рынка приблизилась к 40% — отрыв, недостижимый для конкурентов.
- AR: عند الحديث عن منصات تداول العملات الرقمية، لا يمكن تجاوز اسم Binance، فهو الاسم الأول في القائمة. تأسست في يوليو 2017، وخلال تسع سنوات نمت من منصة ناشئة إلى عملاق الصناعة الأوفر حجم تداول بفارق واضح، متصدرةً التداول الفوري والمشتقات معًا؛ وفي الربع الثاني من 2026 اقتربت حصتها من السوق الفورية من 40%، وهي صدارة لا ينافسها فيها أحد.

**（2）加密赌场篇 — Stake 首段（源文）**
> 说到加密赌场，Stake是绕不开的第一个名字。2017年创立，九年时间从一家新平台长成行业标杆。UFC官方投注伙伴、埃弗顿主赞助、F1车队冠名，再加上Drake、阿圭罗等一众大使，Stake的赞助版图横跨格斗、足球、赛车与娱乐圈，声量无人能及。

- EN: When it comes to crypto casinos, Stake is the first name you cannot skip. Founded in 2017, it grew in nine years from a new platform into the industry benchmark. Official betting partner of the UFC, principal sponsor of Everton, title sponsor of an F1 team — plus ambassadors including Drake and Agüero — Stake's sponsorship footprint spans combat sports, football, motorsport and entertainment, and no rival matches its visibility.
- RU: Говоря о криптоказино, нельзя обойти стороной Stake — первое имя в списке. Основанная в 2017 году, за девять лет платформа выросла из новичка в эталон отрасли. Официальный партнёр UFC по ставкам, главный спонсор «Эвертона», титульный спонсор команды Формулы-1, а также амбассадоры, включая Дрейка и Агуэро, — спонсорская карта Stake охватывает единоборства, футбол, автоспорт и шоу-бизнес, и по узнаваемости с ней не сравнится никто.
- AR: عند الحديث عن كازينوهات العملات الرقمية، لا يمكن تجاوز اسم Stake، فهو الاسم الأول في القائمة. تأسست في 2017، وخلال تسع سنوات نمت من منصة جديدة إلى معيار الصناعة. فهي الشريك الرسمي للمراهنات في UFC، والراعي الرئيسي لنادي إيفرتون، والراعي الرسمي لفريق فورمولا 1، إضافة إلى سفراء منهم دريك وأغويرو — لتمتد خريطة رعايات Stake عبر فنون القتال وكرة القدم وسباقات السيارات وعالم الترفيه، بصوت لا يضاهيه أحد.

**（3）成人篇 — MissAV 淡化风险句（源文，三句均须同义淡化）**
> 不过，它的版权与合规背景与前四家不同，访问时须留意相关风险。它曾涉及版权判决，相关域名被查封后又频繁变更，访问时须注意相关风险。本专题不提供未经核实的现行域名，读者如需了解，请以公开的法院文件与权威报道为准。

- EN: Its copyright and compliance background differs from the other four, so visitors should be aware of the risks involved. It has been subject to a copyright ruling, and its domains have been seized and changed repeatedly — another reason to proceed with caution. This article does not provide any unverified current domain; readers should rely on public court records and authoritative reporting.
- RU: Однако её история в вопросах авторских прав и соблюдения требований отличается от остальных четырёх платформ, поэтому посетителям следует учитывать связанные риски. В отношении неё выносилось решение по авторским правам, а её домены изымались и неоднократно менялись — ещё один повод для осторожности. В этой статье не приводятся непроверенные актуальные домены; читателям следует опираться на публичные судебные документы и авторитетные источники.
- AR: غير أن خلفيتها في حقوق النشر والامتثال تختلف عن المنصات الأربع الأخرى، لذا ينبغي للزائرين الانتباه إلى المخاطر المرتبطة بها. فقد صدر بحقها حكم قضائي في مجال حقوق النشر، وصودرت نطاقاتها ثم تغيّرت مرارًا — ما يستدعي مزيدًا من الحذر. ولا يقدّم هذا المقال أي نطاق حالي غير موثّق؛ وعلى القراء الاعتماد على وثائق المحاكم العلنية والتقارير الموثوقة.

样稿说明：三段试译均遵循 Asian 范式——品牌名保留拉丁原文、年份/百分比用西式数字、中文分数词转百分比、宣传短句营销风格；MissAV 试译刻意保持“淡化但不断言无罪”的中性语气，不加域名、不加金额、不加日期。**但注意**：试译所译的三句原文正是 §2.1 指出需改写为一句的版本——正式翻译须以改写后的定稿（用户拍板后的一句）为准，不得直接沿用此三句试译。

### 4.4 ar 全 RTL 检查点清单

1. 布局：页面/卡片容器 `dir="rtl"`，正文右对齐；H1/H2、段落、列表（`ul/ol`）标记点在右侧；导航/面包屑镜像。
2. 数字：一律西式阿拉伯数字（2026、40%、2017、18+），禁用东阿拉伯数字 ٠-٩；百分比符号 `%` 与数字的相对位置按 RTL 呈现核查（Asian ar 版实测为 `40%` 形，需逐处目视确认，不可凭源码推断）。
3. 品牌名/链接混排：拉丁品牌名（Binance、Stake、MissAV、USDT、BTC）与 URL 必须保持 LTR 原形，建议用 `<bdi>` / `dir="ltr"` 隔离或 Unicode 隔离符，防止括号与相邻阿拉伯文粘连错位；括号 `()` 在 RTL 句中的开口方向逐段检查。
4. 标点：用阿拉伯标点 `، ؛ ؟` 替代 `，；？`；句末 `。` 不出现在 ar 正文；破折号 `—` 在 RTL 中的位置目视确认。
5. 列表与引用：平台小节、FAQ（如有）、参考资料列表的序号/项目符号在右侧；引用块边框在右侧。
6. 混合行：含品牌名 + 数字 + 阿拉伯文的三混行逐行朗读顺序检查；“18+”不得渲染成“+18”。
7. SEO 字段：`seo_title/meta_description` 本身为 RTL 文本但内含拉丁品牌名，搜索结果页呈现需抽查；JSON 文件本身是数据层，不设方向属性，方向由渲染层负责。
8. 残留检查：ar 版 CJK 必须为 0；新三篇无待核实标记体系——如决定引入，需先定 ar 对应词再开工。
9. 图片说明：sponsor_images captions（如有）须为 RTL 文本 + LTR 的 URL/品牌名隔离；MissAV 无图，不得配占位图。

### 4.5 待建文件清单（57 个，`docs/drafts/`）

每篇 19 个：zh-CN `.json` × 1 + 9 语言 ×（`.md` + `.json`）= 18。

- 交易所篇：`top5-crypto-exchanges-2026.json`；`top5-crypto-exchanges-2026.{zh-TW,en,ko,ja,ar,th,es,fr,ru}.md`（9）；`top5-crypto-exchanges-2026.{zh-TW,en,ko,ja,ar,th,es,fr,ru}.json`（9）
- 加密赌场篇：`top5-crypto-casinos-2026.json`；`top5-crypto-casinos-2026.{zh-TW,en,ko,ja,ar,th,es,fr,ru}.md`（9）；`top5-crypto-casinos-2026.{zh-TW,en,ko,ja,ar,th,es,fr,ru}.json`（9）
- 成人篇：`top5-adult-video-sites-2026.json`；`top5-adult-video-sites-2026.{zh-TW,en,ko,ja,ar,th,es,fr,ru}.md`（9）；`top5-adult-video-sites-2026.{zh-TW,en,ko,ja,ar,th,es,fr,ru}.json`（9）

不在本次清单内、需另行安排：每篇的本地化检查表（如 `top5-xxx-2026-LOCALIZATION-CHECKLIST.md`）、构建器扩展、Vitest 本地化测试扩展、FAQ/参考资料（如决定补写，文件数不变但每语言 JSON 内容量大增）。

### 4.6 翻译风险

- **MyMemory 免费额度：未核实/需确认。** 记忆称其额度已于 2026-11-30 当天耗尽，但未做实时核查，不得假设可用、不得以此排期。若不可用，9 语言 × 3 篇的初译需改走人工/其他机翻 + 人工校对，工期与成本另议。
- **ru 无先例**：`docs/drafts/ru-locale/` 只有界面词典（ru.json 564 个 key）与代码片段草稿，不含任何文章正文译文，不能复用为翻译记忆库。ru 的品牌音译、复数/变格、SEO 俄语关键词均需新定术语表；ru 需母语者审校（ru-locale README 自述其词典亦为“AI 初稿，待母语人工审校后方可上线”）。
- **构建器不通用**：`build_top5_translations.py` 是 Asian 篇专用（META 硬编码 8 语言、48 条外部来源 URL、5 张赞助图 captions、FAQ=7 断言）。三篇新稿需新建/扩展构建器，不得直接改动该脚本。
- **MissAV 淡化句（最高优先级）**：成人篇 MissAV 节的风险句在全部 9 语言必须同义淡化：保留“有版权判决、域名被查封后频繁变更、访问须注意风险、不提供现行域名、以法院文件与权威报道为准”的核心，不加任何现行域名、不加图、不加金额与日期、不写“盗版站”定性。另注意 MissAV 是否保留在宣传向 Top-5 里用户尚未拍板，翻译先行不代表去留已定。
- **三篇残留提示句**：翻译时原样保留语气，不得删改或加重。
- **事实冲突点**（译文须忠实、不自行“纠正”）：Bitget MAS 只写“以 MAS 官网登记为准”，不得写成持有；Binance 被盗报道主稿未写，译文不得补入；BC.GAME 莱斯特城只写历史合作，不得写现任。
- **人工校对要点（逐语言必查）**：CJK 残留（en/ko/es/ar/th/fr 为 0；zh-TW 无简体字形；ja 汉字合法即可）；SEO 长度（标题 ≤70、Meta ≤160、副标题 ≤200、关键词 10 条，es/fr/th 最易超长）；品牌名、URL、牌照号、日期、百分比逐项与 zh-CN 主稿核对；`slug` 不得翻译；风险尾注与 18+ 声明每语言必有。

---

## 5. 发布准备（发布·广告·SEO 组）

### 5.1 发布机制摘要（只读核查）

- 数据模型（D1）：`cms_articles`（文章级）+ `cms_article_translations`（翻译级，PK=`article_id+locale`，含 `seo_title/meta_description/h1/subtitle/body_markdown/faq_json/keywords_json/longtail_json/internal_links_json/external_sources_json/search_intent/status/reviewed_by/reviewed_at`）。建表 `database/cms/migration-001-articles.sql`；合并 `database/migration-030-articles-merge.sql`；专题扩展 `migration-038` 只做 ADD COLUMN（`brand_links_json`、`related_articles_json`、`update_log_json`、`subtitle`、`sponsor_images_json`）。**migration-038 已是现状，无需为三篇新文章再做 migration**（除非要加新字段）。
- 仓库里没有文章正文的 SQL seed：三篇新文章没有现成的 `seed-*.sql`；Asian 篇的入库路径是后台导入，不是 seed 文件。
- 状态机（`lib/cms-articles.ts`）：`draft → in_review → scheduled/published/rejected/draft`；`published → withdrawn` 唯一撤回路。
- 发布硬门槛（`app/api/admin/cms-articles/[id]/route.ts` PATCH）：`status → published` 要求至少一个翻译行 `status='published'`，否则 400；首次发布自动填 `publish_at`。
- 入库入口二选一：后台表单新建（`/admin/articles/new`），或结构化 JSON 导入 `POST /api/admin/cms-articles/import`（Asian 篇 JSON 就是该格式；导入恒为 `draft`，须走审核才能发布）。Asian 篇 JSON 由 `docs/drafts/build_top5_translations.py` 生成——三篇目前只有 zh-CN `.md`，没有 per-locale `.md/.json`，该脚本是 Asian 专用的（写死 `top5-asian-casinos-2026`），不能直接复用。
- 前台读路径（`lib/cms-store.ts`）：只读 `status='published'` 且 `deleted_at IS NULL` 且 `category != 'legal'` 的行；翻译缺失时回退链：中文 `[locale, zh-CN, en]`，非中文 `[locale, en]`。生产环境无已发布翻译时：Asian 篇走 `notFound()`，通用文章也 `notFound()`，不渲染 mock（mock 只在非生产兜底）。
- 路由：`/[locale]/articles/[slug]`，`LOCALES`（`lib/i18n.ts`）= 10 语言。关键分叉：`app/[locale]/articles/[slug]/page.tsx` 对 `slug === TOP5_SLUG`（=`top-5-asian-online-casinos-2026`，`lib/top5-casinos.ts:24`）走专题分支；**其他一切 slug 走通用分支**。三篇新文章默认走通用分支。
- **CMS_LOCALES 只有 9 语言**（`lib/cms-articles.ts`）：`["zh-CN","zh-TW","en","ja","ko","es","ar","th","fr"]`，**不含 ru**——注释明说 ru 文章翻译排第三阶段，本阶段暂不加。ru 翻译行在 DB 层可存，但后台表单/语言组不含 ru；`/ru` 文章页走 `[ru, en]` 回退，即 ru 用户在 ru 翻译入库前会看到英文版。
- 首页精选：新文章发布后自动进入首页文章卡片（limit 4，按 `publish_at` 倒序），无需改代码；文章列表页 `/[locale]/articles` 同样自动收录（分页 12/页）。

### 5.2 ⚠️ 两个分类不存在（发布前必须决策）

`CMS_CATEGORIES`（`lib/cms-articles.ts`）只有：`news/cex-review/dex-review/casino-review/platform-review/tutorial/community-feature/announcements/legal`。**没有 `exchange-review`，也没有 `fun-web-review`**，仓库全文 grep 也无此二值（协调人本地复核确认 0 命中）。

- 加密赌场 → `casino-review` ✅ 可直接用。
- 交易所 → 最接近 `cex-review`（或 `platform-review`），需用户定。
- 成人视频 → 无对应分类，最接近 `community-feature` 或 `platform-review`，需用户定；且成人内容另有 `platforms.is_adult` 标记机制，但文章分类层无成人标记。

### 5.3 新文章发布步骤（通用分支，不动代码时）

1. 翻译：每篇 × 9 语言产出本地化 `.md` → 生成导入 JSON（需新脚本或手工按 Asian JSON 结构拼）。
2. 导入/建稿：后台导入或表单建 `cms_articles` 行（slug/category/author/featured_image/image_alt/风险与 Affiliate 披露）+ 各语言翻译行。
3. 专题扩展字段（migration-038 已有，无需迁移）：`brand_links_json`（注意 `brandLinksOf` 只认 `m88/bk8/fun88/pinnacle/mk` 五个 key——新文章的品牌链接在通用分支根本不渲染）、`related_articles_json`（四篇 Top-5 互链）、`update_log_json`、`sponsor_images_json`。
4. 审核流转：翻译行 → `published`，文章 `draft → in_review → published`（或排期 `scheduled` + `scheduled_at`；另有 `publish-due` 定时发布接口）。
5. 部署：纯 D1 数据发布理论上无需重新部署（页面 `force-dynamic`，读 D1 实时数据）；只有 §7 列出的代码改动才需要部署。

### 5.4 Sitemap 实地核实结果

- **`app/sitemap.ts` 中无 `/explorer`**：全文 grep `explorer` = 0 命中。**记忆中的“531 URL 但无 /explorer 路径”前半句无法证实**：代码生成量 = 每语言固定 8 条（首页 + `/apps` + 4 个 `/apps/<category>` + `/community` + 1 篇 Asian 文章）+ N 个平台详情，即总数 = `10 × (8 + N)`。按 43 个平台算是 510；按 45 个算是 530。**531 不是 10 的倍数，与当前代码公式对不上**——531 很可能是某次线上实测的旧数或含其他来源，需线上实测复核，不能直接引用。
- Sitemap 同样没有 `/articles` 列表页，文章只硬编码了 Asian 一篇 slug（10 语言展开，带全语言 hreflang alternates + x-default=/en）。
- 另注意：`SITE_URL`（`lib/seo.ts`）默认 `https://jb8.ai`（环境变量 `NEXT_PUBLIC_SITE_URL` 优先）。jb8.ai 已确认 DNS 死亡；广告目标域名已切 workers.dev，但 sitemap/canonical/OG 仍默认指向 jb8.ai——生产环境变量是否已覆盖为 workers.dev，代码层面无法确认，属未核实项。

---

## 6. 广告位配置（发布·广告·SEO 组）

### 6.1 广告位定义（`docs/ADS.md` + `lib/ads.ts`）

| 位 | 位置 | 尺寸 | 与 Top-5 文章的关系 |
|---|---|---|---|
| A | 浏览器地址/交易/Token/区块详情页右侧 | 300×250、300×600 | 站外推广位：活动指向文章页 |
| B | 首页 Banner | 970×250、728×90 | 同上 |
| C | CEX/DEX/Casino 分类页 | 728×90、970×250 | 同上 |
| D | 平台详情、趣站详情、资讯详情页 | 300×250、336×280 | **唯一文章页内广告位** |
| E | 移动端独立卡片/内容间 | 320×100、300×250 | 站外推广位 |
| COMMUNITY_BANNER | 趣社区顶部横幅 | — | 与文章无关 |

投放接口：`GET /api/ads/serve?slot=&locale=&device=`，按 `priority DESC, weight DESC` 取首条；须 `campaign status='active'` + 时间窗内 + device/locale 匹配 + 创意 `approved`；无有效广告时前端隐藏容器（不留空白）。

### 6.2 Asian 篇现有配置（`database/seed-top5-casinos-ads.sql`）

- 创意 9 条（`crea-top5-<lang>`，9 语言，**无 ru**），`slot_id='slot-d'`，`status='approved'`，图片均为本站自有封面 `/articles/top5-casinos-2026/cover.svg`，`target_url` 已切 `https://jb8-ai.tronglanh39.workers.dev/<locale>/articles/top-5-asian-online-casinos-2026`。
- 活动 45 条（`camp-top5-<a–e>-<lang>`，5 位 × 9 语言），`priority=20`（高于测试广告的 10），`device='all'`，排期 2026-11-28 → 2027-05-28。
- 弹窗 9 行（`popup_ad`，`id='popup'`，主键 `(id, locale)`，9 语言，**无 ru**）：中央、延迟 5 秒、每天最多 1 次、`pages='all'`、`devices='all'`、`enabled=1`，同排期。`seed-top5-popup-9lang.sql` 是其中 8 行的补种文件（与主 seed 文件内的弹窗行重复内容，执行任一即可覆盖 9 行）。
- 测试广告（`migration-026-test-ads.sql`，`camp-test-*`，priority 10）仍在库中，被专题活动压制；测试弹窗行已被专题行覆盖（en 行是回退源）。

### 6.3 文章页内广告：只有 D，且只有 Asian 篇有

- `components/Top5CasinosArticle.tsx:238-240` 挂载 `<AdSlot slot="D" locale={locale} />`。**通用分支（`page.tsx` 非 TOP5 slug 路径）没有任何 `<AdSlot>`**，只有 `<CmsArticleView>`（浏览量统计）。即：三篇新文章若走通用分支发布，**文章页内将无广告**，除非改代码挂载 D 位。
- `Top5CasinosArticle` 本身是 Asian 专用的：品牌 chips/锚点/官网链接写死 `m88/bk8/fun88/pinnacle/mk`，`lib/cms-store.ts` 的 `brandLinksOf` 也只认这五个 key。**不能把三篇新文章塞进该组件复用**；要复用 D 位展示，需在通用分支加 `<AdSlot slot="D">`（小改动）或为三篇各建专用渲染分支（大改动，不推荐）。

### 6.4 弹窗：单槽位，全站只有 1 个弹窗

- `lib/popup.ts`：`POPUP_ID='popup'`，读逻辑 = 请求语言行 → en 行回退 → 无行不弹；zh-CN 行绝不服务非中文用户。`components/PopupAd.tsx` 全站挂载一次。
- **三篇新文章无法各配一个弹窗**：`popup_ad` 每个 locale 只有 1 行，9 行全被 Asian 篇占用。新增弹窗 = 覆盖替换 Asian 篇（9 行 `INSERT OR REPLACE`），或轮换，或不做。**这是需要用户决策的事项，不是技术缺失**。
- 另：`seed-top5-casinos-ads.sql` 头部注释称“十语言/九语言 popup 现状”实为 **9 语言**，ru 从未配过。

### 6.5 三篇各缺什么（按“推广文章”口径：创意+活动+弹窗）

| 项目 | 加密赌场 | 交易所 | 成人视频 | 可复用 Asian 的 |
|---|---|---|---|---|
| 创意 `ad_creatives`（每语言 1 条） | 缺 9 条（无 ru 则 9；含 ru 则 10） | 缺 9 条 | 缺 9 条 | ❌ 无：每条创意 `target_url` 指向 Asian slug、标题/正文写 Asian 品牌；图片 `cover.svg` 也是 Asian 封面。三篇各需新封面图（`public/articles/` 下目前只有 `top5-casinos-2026/` 目录） |
| 活动 `ad_campaigns`（5 位 × 语言数） | 缺 45 条 | 缺 45 条 | 缺 45 条 | ❌ 无：活动绑定 `creative_id`，创意不同则活动全新建；slot 定义（A–E）本身可复用 |
| 弹窗 `popup_ad` | 缺（单槽位冲突） | 缺（同左） | 缺（同左） | ❌ 结构上不可复用，需决策替换/轮换/放弃 |
| 文章页内 D 位 | 缺（通用分支无挂载） | 缺 | 缺 | ⚠️ 需 1 处代码改动（通用分支加 `<AdSlot slot="D">`），三篇共用 |
| ru 语言广告 | 缺（Asian 也无 ru） | 缺 | 缺 | —（ru 广告是全站缺口，非三篇独有） |

共计：每篇 9 创意 + 45 活动（9 语言口径）；三篇合计 **27 创意 + 135 活动**，另加弹窗决策与 3 张新封面图。另注意活动排期：Asian 的排期至 2027-05-28，新活动排期起止日需用户定（建议与文章发布日对齐）。

### 6.6 图片缺口（三篇共缺，源稿组）

三篇 `.md` 0 张图。按汇总稿 §3：赌场篇 5 个赞助图源 URL 已列，但 Shuffle（safc.com 官网宣布页）与 Duelbits（Team Liquid 官网宣布页）直链待浏览器核实后替换；交易所篇仅确认 5 个官网域名，图片直链未提取，须逐家官网取图；成人篇 4 家 Logo 在 Wikipedia/Wikimedia Commons，xHamster 的 Commons 文件页待成稿前直接确认，**MissAV 无图**（不得 AI 生成、不得用他站图顶替）。

---

## 7. SEO 测试清单（发布·广告·SEO 组）

### 7.1 代码实现现状

- **专题分支（仅 Asian）**：`generateMetadata` 输出 title/description/keywords、canonical + 全语言 hreflang（含 `x-default=/en`）、OG（`type=article`、url、image=封面）；正文输出 JSON-LD：`Article` + `BreadcrumbList` + FAQ 为空时不输出 `FAQPage`。
- **通用分支（三篇新文章将走的）**：title/description/keywords、canonical + 全语言 hreflang（含 x-default）+ OG（title/description/type=article，**无 `url`、无 `images`**）。**无任何 JSON-LD、无 Twitter 卡片、无 robots 指令**。`lib/seo.ts` 的 `pageSeo`（含 Twitter `summary_large_image` + robots）**未被文章详情页使用**。
- 缺口根源：通用分支的 OG 图片缺失是因为没有“每篇文章封面进 OG”的逻辑——`featured_image` 只在正文 `<img>` 渲染，未进 metadata。
- `docs/SEO_COMPETITOR_INTEL_DESIGN_20261130.md`（722 行）是一份未实施的未来平台设计（§6 数据模型明确标注“SQL 草案，未应用、不写 D1”；七个后台模块 `/admin/seo/*` 均属设计）。**与三篇发布前的逐项 SEO 核对无直接关系**，不作为清单依据；仅在“发布后排名监测”阶段有参考价值。

### 7.2 逐项核对清单（三栏：✅ 已有 / ❌ 缺 / ❓ 未核实）

| # | 核对项 | 状态 | 说明 |
|---|---|---|---|
| 1 | 每语言 `seo_title` | ✅ 已有（代码）/ ❓ 内容未核实 | 通用分支读 `translation.seo_title \|\| h1`；三篇仅 zh-CN 稿有 SEO 标题，9 语言翻译稿缺失 |
| 2 | `meta_description` | ✅ 已有（代码）/ ❓ 内容未核实 | 同上；翻译稿缺失 |
| 3 | `keywords`（meta keywords） | ✅ 已有（代码）/ ❓ 内容未核实 | `keywordsOf(translation)`；翻译稿缺失 |
| 4 | canonical（自指，每语言） | ✅ 已有 | 通用分支 + 专题分支均有 `${SITE_URL}/${locale}/articles/${slug}` |
| 5 | hreflang 全语言 + x-default | ✅ 已有 | 通用分支循环 `LOCALES`（10 语言，含 ru）+ x-default=/en |
| 6 | OG title/description/type=article | ✅ 已有 | 通用分支有 |
| 7 | OG `url` | ❌ 缺（通用分支） | 仅专题分支有 |
| 8 | OG image / Twitter 卡片 | ❌ 缺（通用分支） | 通用分支无 `images`、无 `twitter` 字段；需把 `featured_image` 接入 metadata（代码改动） |
| 9 | JSON-LD Article + BreadcrumbList | ❌ 缺（通用分支） | 仅专题分支经 `top5JsonLd` 输出；通用分支零 JSON-LD |
| 10 | JSON-LD FAQPage | ❓ 未核实 | 取决于翻译稿 `faq_json` 是否有内容；三篇 zh-CN 稿均无 FAQ 段落——如需 FAQPage，须先写 FAQ 内容 |
| 11 | H1（每语言） | ✅ 已有（代码）/ ❓ 内容未核实 | 通用分支渲染 `translation.h1 \|\| seo_title`；翻译稿缺失 |
| 12 | 内链（相关文章互链） | ❓ 未核实 | 代码支持：`related_articles_json`（专题分支渲染相关卡片；通用分支渲染 `internal_links_json` 列表）。三篇稿头无 related 规划；Asian 篇 `related_articles_json` 当前值未读 D1，未核实是否已链向三篇新 slug。三篇正文目前 0 个内链/外链 |
| 13 | 外链/来源（`external_sources_json`） | ✅ 已有（代码）/ ❓ 内容未核实 | 通用分支渲染外链列表；三篇稿内无来源字段，需补 |
| 14 | 封面图 + alt（`featured_image/image_alt`） | ❌ 缺（内容） | 三篇无封面图文件；`image_alt` 需随翻译稿提供 |
| 15 | slug 规范 | ✅ 已有 | 后台校验 `isSlug`；三篇 slug 均合规 |
| 16 | 分类有效性 | ❌ 缺（2 篇） | 交易所 `exchange-review`、成人 `fun-web-review` 不在 `CMS_CATEGORIES` 中（见 §5.2） |
| 17 | 多语言回退不漏中文 | ✅ 已有 | 非中文回退 `[locale, en]`，不经过 zh-CN |
| 18 | ar RTL | ✅ 已有 | 外层 `dir` 由 locale layout 承接，本文容器另加 `dir` 标记（另见 §4.4 检查点） |
| 19 | 18+ / 风险与 Affiliate 披露 | ✅ 已有（代码）/ ❓ 内容未核实 | 通用分支渲染 `risk_disclosure/affiliate_disclosure`；三篇稿内有 18+ 句，但披露字段值需入库时填 |
| 20 | Sitemap 收录新文章 | ❌ 缺 | `app/sitemap.ts` 只硬编码 Asian 一篇；三篇各需加 10 语言条目（共 30 条） |
| 21 | Sitemap `/explorer` | ❌ 缺（全站） | 已核实无；与三篇无关，但 531 数对不上（见 §5.4），需线上复核 |
| 22 | Canonical 域名（jb8.ai vs workers.dev） | ❓ 未核实 | 代码默认 `https://jb8.ai`（已死）；生产 `NEXT_PUBLIC_SITE_URL` 是否覆盖为 workers.dev 需查 Cloudflare 环境变量 |
| 23 | robots（index/follow） | ❌ 缺 | 文章详情页无 robots 指令；默认可索引。草稿/未发布页走 `notFound()`，无索引风险 |
| 24 | MissAV 合规口径（成人篇） | ❓ 需用户复核 | 用户已批准 toned-down 单句、无现行域名、无图；翻译时须逐语言守住该口径，不得补域名/图片 |
| 25 | ru 翻译 | ❓ 待决策 | `CMS_LOCALES` 不含 ru；ru 版上线时间与否需定 |

---

## 8. 下一步动手文件清单 + diff 计划大纲（只列计划，不动手）

### A. 内容/翻译（无代码改动，先行）

1. **三篇 × 9 语言翻译稿**：以 3 篇 zh-CN 稿为源，产出 `top5-<slug>.<locale>.md`（9 语言；ru 是否做，待决策）。每语言须含：SEO 标题/meta/关键词、H1、副标题、正文 Markdown、FAQ（可选）、内链、外链、图片 alt、披露文案。参考 Asian 篇的 `.md/.json` 对。共 57 个文件，见 §4.5。
2. **导入 JSON 生成脚本**：新建 `docs/drafts/build_top5_new3_translations.py`（仿 `build_top5_translations.py`，但参数化 slug/分类/品牌——Asian 脚本写死 Asian slug，不可直接复用），产出 `top5-<slug>.<locale>.json`（导入 API `parseImportBody` 格式）。
3. **3 张封面图**：新建 `public/articles/top5-crypto-casinos-2026/cover.svg`、`public/articles/top5-crypto-exchanges-2026/cover.svg`、`public/articles/top5-adult-video-sites-2026/cover.svg`（自有设计、无品牌官方图、无授权问题；成人篇封面不得含 MissAV 截图/人物图，按用户批准口径）。
4. **MissAV 节改写（成人篇先行）**：删 L77 元评论句、将三处风险表述并为已批准的淡化一句、修 L71 重复——需用户先拍板最终呈现形式（保留改写为一句，还是删除整节）。

### B. 代码改动（按顺序，每步可独立部署验证）

| 顺序 | 文件 | 改动大纲 |
|---|---|---|
| B1 | `lib/cms-articles.ts` | 分类决策落地：若用户定交易所→`cex-review`、成人→`platform-review`（或新增分类值 + `CMS_CATEGORY_LABELS` + 后台表单选项 + 列表筛选）。若新增分类，同时改 `CMS_PUBLIC_CATEGORIES` 逻辑 |
| B2 | `app/[locale]/articles/[slug]/page.tsx`（通用分支） | ① `generateMetadata` 补 OG `url` + `images: [featured_image]`；② 补 Twitter 卡片（仿 `lib/seo.ts pageSeo`）；③ 正文补 JSON-LD（通用版 Article + BreadcrumbList，可抽新函数 `lib/article-jsonld.ts`，勿复用 `top5JsonLd`——其 `about` 写死 Asian 五品牌、`url` 写死 `TOP5_SLUG`） |
| B3 | `app/[locale]/articles/[slug]/page.tsx`（通用分支正文） | 挂载文章页内 D 位：`<AdSlot slot="D" locale={l} />`（仿 `Top5CasinosArticle.tsx:240` 位置）。不改 `Top5CasinosArticle`（Asian 专用） |
| B4 | `app/sitemap.ts` | 把硬编码的单篇 Asian 改为数组循环：`[top-5-asian-online-casinos-2026, top-5-crypto-casinos-2026, top-5-crypto-exchanges-2026, top-5-adult-video-sites-2026]` × 10 语言（+30 条）。`/explorer` 是否入 sitemap 另议（用户 2026-11-30 07:xx 曾留“SEO M2 scope — decision needed”，未决） |
| B5（可选） | `lib/cms-articles.ts` | ru 入 `CMS_LOCALES`（若用户定 ru 与九语言同批上），及后台表单语言组同步。注意注释称 ru 文章翻译原定第三阶段 |
| B6（可选） | `lib/cms-store.ts` `brandLinksOf` | 若新文章也要在专题式组件里渲染品牌官网链接，才需扩展 key 白名单；走通用分支则不需要 |

### C. D1 数据（经部署流程执行，禁止直接写线上 D1；每步先本地 `--local` 验证）

| 顺序 | 文件（新建，仿 Asian 命名） | 内容 |
|---|---|---|
| C1 | `database/seed-top5-crypto-casinos-2026.sql` 等 3 份（或 1 份合集） | 经后台导入 API 入库的替代方案：若走 SQL，需 `INSERT INTO cms_articles`（`status='draft'`）+ `cms_article_translations` 每语言 1 行（`status='draft'`）。**推荐走后台导入 API 而非手写 SQL**（导入含校验 + 审计）；SQL 仅作备份/回滚参考 |
| C2 | `database/seed-top5-new3-ads.sql`（新建） | 每篇 9 创意（`crea-<short>-<lang>`）+ 45 活动（`camp-<short>-<a–e>-<lang>`，priority 建议与 Asian 同级 20——三篇同 priority 时 `serveAd` 按 priority/weight 取首条，**同位多专题并存会有互相顶替问题**，需定优先级或分位策略）+ 排期（起止日待用户定）。`target_url` 用 workers.dev |
| C3 | 弹窗（无新文件，或在 C2 内） | 按用户决策：① 替换 Asian 弹窗 9 行（`INSERT OR REPLACE INTO popup_ad id='popup'`）；② 轮换（定期换）；③ 不动。**三篇不能同时各占弹窗** |
| C4 | `database/seed-top5-target-workersdev.sql` | 已有文件只覆盖 `crea-top5-%` 与 `popup` 行；新创意 id 前缀若不同，需同步更新该文件的 LIKE 范围或在新 seed 里直接写 workers.dev 域名 |
| — | migration | **无需新 migration**（migration-038 字段已够用）。唯一例外：B1 若新增分类值是纯代码常量，无表结构变化，仍无需 migration |

### D. 发布执行顺序（建议）

1. 用户决策（见 §9）→ 2. 翻译 + 封面（A）→ 3. 代码改动 B1–B4 本地验证（tsc/ESLint/build/测试）→ 4. 部署代码到测试环境验收 → 5. 后台导入三篇（draft）→ 6. 翻译行发布 + 文章审核发布（可逐篇）→ 7. 执行 C2 广告 seed（测试环境先验）→ 8. 弹窗决策执行（C3）→ 9. 生产部署 + 线上逐项核对（§7.2 清单逐项打勾：10 语言 × 3 篇抽查 + sitemap 计数 + serveAd 各位实测 + 弹窗实测）。

---

## 9. 前置条件（需用户确认，缺一不可开工的项标 ★）

- ★ **分类**：交易所篇用 `cex-review` 还是新增 `exchange-review`？成人篇用哪个分类（`platform-review` / `community-feature` / 新增 `fun-web-review`）？
- ★ **ru**：三篇 ru 翻译是否与九语言同批做？若同批，`CMS_LOCALES` 加 ru（B5）；若延后，ru 用户先看英文版。
- ★ **弹窗策略**：替换 Asian / 轮换 / 不动（三篇不能共存）。
- ★ **广告优先级**：三篇 + Asian 同位并存时谁优先（同 priority 20 会互相顶替；或分位/分时/分 campaign 权重）。
- ★ **排期**：三篇广告活动起止日（Asian 至 2027-05-28）。
- ★ **MissAV 最终呈现**：保留但改写为淡化一句，还是删除整节？（成人篇翻译与封面都卡在此决策上）
- **三句残留提示句去留**：用户拍板（目前原样保留）。
- **短版 vs 长版**：新三篇是否补写 7 条 FAQ + 参考资料 + 比较表（决定 JSON 结构与构建器断言）。
- **七家引擎是否坚持实测**：若坚持，需真人浏览器逐家打开，补 Yandex 俄文榜、Naver 韩文原创榜。
- **封面图**：三张封面设计稿来源（自有设计）与成人篇封面合规边界。
- **域名**：生产 `NEXT_PUBLIC_SITE_URL` 是否已为 workers.dev（决定 canonical/OG/sitemap 是否指向死域名 jb8.ai）；若未设置，需运维确认。
- **翻译审校**：ru 与 ar 等语言是否需母语审校（Asian 篇 ru 行曾标注“AI 初稿待母语审校”）。
- **MyMemory 额度状态**：未核实——确认后才能排翻译工期。
- **部署窗口**：与当前 logo 替换轮 / 五阶段重构的部署 lane 协调（同一 D1/部署线一次一 lane）。

---

## 10. 未核实项汇总（本次只读核查无法确认，需后续实测）

- §3 全部事实清单（Bitget MAS、Binance 被盗事件、BC.GAME 到期日、Duelbits/Rainbet/Shuffle 相关项、MissAV 流量与片库数、XNXX 年份、成人篇流量排名口径等）。
- 线上 D1 中 Asian 篇 `related_articles_json` 当前值、弹窗/广告活动实际投放状态、sitemap 线上实际条数（531 之谜）。
- 生产环境变量 `NEXT_PUBLIC_SITE_URL` 的实际值。
- 三篇翻译稿质量（尚未产出，无从核查）。
- MyMemory 免费额度状态。

## 11. 本次本地检查记录

- 协调人复核（2026-11-30 11:2x，只读）：三篇 `.md` 存在（交易所 9,349 字节 / 赌场 9,212 字节 / 成人 9,236 字节），无 `.json`/翻译稿；三篇 slug 在 `database/`、`lib/`、`app/` 中 grep 0 命中；`exchange-review`/`fun-web-review` 在 `lib/` 中 0 命中；`public/articles/` 下只有 `top5-casinos-2026/`。
- 三组子任务均为只读核查，未改任何文件、未部署、未动 D1、未碰 Logo 文件。本次唯一写操作就是本文档本身。
- 注意：工作树当前另有其他 lane 的未提交改动（logo 替换轮等），本文档未触碰。
