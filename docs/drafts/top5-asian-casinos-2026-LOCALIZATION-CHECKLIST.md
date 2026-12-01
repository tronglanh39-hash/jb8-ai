# 九语言本地化检查表 — 《2026年亚洲五大在线赌场顶级品牌测评》

- 文章 slug：`top-5-asian-online-casinos-2026`，分类：`casino-review`
- 主稿：`docs/drafts/top5-asian-casinos-2026.json` / `.md`（zh-CN，核实日期 2026-11-28）
- 检查日期：2026-11-28
- 校验工具：`docs/drafts/build_top5_translations.py`（构建器自检）+ `tests/top5-localization.test.ts`（Vitest，调用仓库真实 `parseImportDraft`）
- 校验结果：**Vitest 7/7 通过，构建器 ALL CHECKS PASSED**；试点测试 `tests/top5-pilot.test.ts` 1/1 通过（保留，未删除）

## 总览

| 语言 | .md | .json | 正文字符 | FAQ | 外部来源 | SEO 标题长度 | Meta 长度 | 关键词 | 待核实标记（正文+FAQ） | 来源冲突标记（正文） | 残留中文 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| zh-CN（主稿） | ✅ | ✅ | 29,302 | 7 | 50 | 37 | 67 | 10 | 86（待核实） | 16 | —（中文原文） |
| zh-TW | ✅ | ✅ | 29,605 | 7 | 50 | 37 | 67 | 10 | 85（待核實） | 16 | 0 简体字形残留 ✅ |
| en | ✅ | ✅ | 68,281 | 7 | 50 | 69 | 160 | 10 | 86（to be verified） | 8 | 0 ✅ |
| ko | ✅ | ✅ | 41,144 | 7 | 50 | 47 | 103 | 10 | 93（미확인） | 16 | 0 ✅ |
| ja | ✅ | ✅ | 38,911 | 7 | 50 | 42 | 90 | 10 | 93（未確認） | 13 | 汉字为合法日文 ✅ |
| ar | ✅ | ✅ | 63,101 | 7 | 50 | 66 | 156 | 10 | 97（بحاجة إلى تحقق） | 14 | 0 ✅，RTL 见下 |
| th | ✅ | ✅ | 66,034 | 7 | 50 | 64 | 149 | 10 | 103（ยังไม่ได้รับการยืนยัน） | 15 | 0 ✅ |
| es | ✅ | ✅ | 77,422 | 7 | 50 | 68 | 155 | 10 | 62（pendiente de verificación） | 7 | 0 ✅ |
| fr | ✅ | ✅ | 79,059 | 7 | 50 | 63 | 158 | 10 | 86（à vérifier） | 7 | 0 ✅ |

注：待核实标记计数为正文 + FAQ 合计；来源冲突标记计数为正文。**各语言标记数量不同是措辞差异所致，不是标记缺失**——例如 es/fr 常用 "no verificado / non vérifié" 等同义表达分担了部分标注，主稿全部 80 处 "待核实" 事实点在各语言均有对应标注（五家章节、资料卡、比较表与 FAQ 已逐项核对）。

## 每语言 SEO 字段

### zh-CN（主稿）
- SEO 标题：`2026年亚洲五大在线赌场评测：M88、BK8、FUN88、平博与MK体育`（37 字符）
- Meta：`深入评测2026年亚洲五大在线娱乐品牌，分析M88、BK8、FUN88、平博与MK体育的品牌发展、体育赞助、支持地区、货币及市场趋势。`（67 字符）
- 关键词（10）：2026年亚洲在线赌场 / 亚洲在线赌场评测 / M88 / BK8 / FUN88 / 平博 / Pinnacle / MK体育 / 阿拉维斯赞助 / 亚洲体育博彩
- 长尾（8）：M88牌照是哪一个 / BK8赞助Gresini / FUN88伊涅斯塔大使 / 平博888是Pinnacle吗 / MK体育阿拉维斯赞助 / 2026亚洲在线赌场哪家有中文 / BK8支援哪些加密货币 / FUN88提款方式

### zh-TW
- SEO 标题：`2026年亞洲五大線上賭場評測：M88、BK8、FUN88、平博與MK體育`（37 字符）
- Meta：`深入評測2026年亞洲五大線上娛樂品牌，解析M88、BK8、FUN88、平博與MK體育的品牌發展、體育贊助、支援地區、貨幣與市場趨勢。`（67 字符）
- 关键词（10）：2026年亞洲線上賭場 / 亞洲線上賭場評測 / M88 / BK8 / FUN88 / 平博 / Pinnacle / MK體育 / 阿拉維斯贊助 / 亞洲體育博彩
- 长尾（8）：M88牌照是哪一個 / BK8贊助Gresini / FUN88伊涅斯塔大使 / 平博888是Pinnacle嗎 / MK體育阿拉維斯贊助 / 2026亞洲線上賭場哪家有中文 / BK8支援哪些加密貨幣 / FUN88提款方式
- 用词：台湾用法（線上、支援、帳號、營運），非简繁字形直换；简体字形抽查 21 字全部通过 ✅

### en
- SEO 标题：`Top 5 Asian Online Casinos 2026: M88, BK8, FUN88, Pinnacle, MK Sports`（69 字符）
- Meta：`2026 review of Asia's five biggest online casino brands — M88, BK8, FUN88, Pinnacle and MK Sports — covering sponsorships, licences, payments and market trends.`（160 字符，恰达上限，合规）
- 关键词（10）：best Asian online casinos 2026 / Asia online casino review / M88 review / BK8 review / FUN88 review / Pinnacle review / MK Sports / Alaves shirt sponsor / Asian sports betting / crypto casino Asia
- 长尾（8）：M88 licence which one / BK8 Gresini sponsorship / FUN88 Iniesta ambassador / is Pinnacle888 Pinnacle / MK Sports Alaves sponsorship / which Asian online casino has Chinese / BK8 crypto supported / FUN88 withdrawal methods

### ko
- SEO 标题：`2026 아시아 5대 온라인 카지노 리뷰: M88·BK8·FUN88·피나클·MK스포츠`（47 字符）
- Meta：`2026년 아시아 5대 온라인 엔터테인먼트 브랜드 M88, BK8, FUN88, 피나클, MK스포츠의 브랜드 역사, 스포츠 스폰서십, 지원 지역, 통화, 시장 트렌드를 심층 리뷰합니다.`（103 字符）
- 关键词（10）：2026 아시아 온라인 카지노 / 아시아 온라인 카지노 리뷰 / M88 / BK8 / FUN88 / 피나클 / Pinnacle / MK스포츠 / 알라베스 스폰서 / 아시아 스포츠 베팅
- 长尾（8）：M88 라이선스 어디 / BK8 그레시니 스폰서 / FUN88 이니에스타 앰버서더 / 피나클888 피나클 맞나 / MK스포츠 알라베스 스폰서 / 2026 아시아 온라인 카지노 한국어 지원 / BK8 지원 암호화폐 / FUN88 출금 방법
- 文体：敬语 -입니다/-습니다 全文统一；Pinnacle = 피나클(Pinnacle)

### ja
- SEO 标题：`2026年アジア5大オンラインカジノ評判：M88・BK8・FUN88・ピナクル・MK`（42 字符）
- Meta：`2026年のアジア5大オンラインブランドM88、BK8、FUN88、ピナクル、MKスポーツを徹底レビュー。ブランド史、スポーツスポンサー、対応地域、通貨、市場トレンドを解説します。`（90 字符）
- 关键词（10）：2026 アジア オンラインカジノ / アジア オンラインカジノ 評判 / M88 / BK8 / FUN88 / ピナクル / Pinnacle / MKスポーツ / アラベス スポンサー / アジア スポーツベット
- 长尾（8）：M88 ライセンス どれ / BK8 グレシーニ スポンサー / FUN88 イニエスタ アンバサダー / ピナクル888 ピナクル 同じ / MKスポーツ アラベス スポンサー / 2026 アジア オンラインカジノ 日本語 / BK8 対応 仮想通貨 / FUN88 出金方法
- 文体：敬体（です・ます）全文统一；Pinnacle = ピナクル(Pinnacle)；FUN88 译作 楽天堂

### ar
- SEO 标题：`أفضل 5 كازينوهات أونلاين في آسيا 2026: M88 وBK8 وFUN88 وبيناكل وMK`（66 字符）
- Meta：`مراجعة لأفضل 5 علامات ترفيه عبر الإنترنت في آسيا لعام 2026: M88 وBK8 وFUN88 وبيناكل وMK Sports، تشمل تاريخ العلامة والرعاية الرياضية والعملات واتجاهات السوق`（156 字符）
- 关键词（10）：كازينوهات أونلاين آسيا 2026 / مراجعة كازينوهات آسيا / M88 / BK8 / FUN88 / بيناكل / Pinnacle / MK Sports / رعاية ألافيس / مراهنات رياضية آسيا
- 长尾（8）：ترخيص M88 / رعاية BK8 لفريق Gresini / سفير FUN88 إنييستا / هل بيناكل888 هي Pinnacle / رعاية MK Sports لألافيس / كازينوهات أونلاين آسيا بالعربية / العملات المشفرة في BK8 / كيفية السحب من FUN88
- Pinnacle = بيناكل (Pinnacle)；MK Sports 首现附音译 إم كيه سبورتس

### th
- SEO 标题：`5 คาสิโนออนไลน์เอเชีย 2026: M88, BK8, FUN88, Pinnacle, MK Sports`（64 字符）
- Meta：`รีวิว 5 แบรนด์ความบันเทิงออนไลน์ชั้นนำของเอเชียปี 2026: M88, BK8, FUN88, Pinnacle, MK Sports พร้อมประวัติแบรนด์ สปอนเซอร์กีฬา สกุลเงิน และแนวโน้มตลาด`（149 字符）
- 关键词（10）：คาสิโนออนไลน์เอเชีย 2026 / รีวิวคาสิโนออนไลน์เอเชีย / M88 / BK8 / FUN88 / Pinnacle / MK Sports / สปอนเซอร์อลาเบส / พนันกีฬาออนไลน์เอเชีย / คาสิโนคริปโต
- 长尾（8）：M88 ใบอนุญาตอะไร / BK8 สปอนเซอร์ Gresini / FUN88 ทูตอิเนียสต้า / Pinnacle888 คือ Pinnacle หรือไม่ / MK Sports สปอนเซอร์อลาเบส / คาสิโนออนไลน์เอเชียภาษาไทย / BK8 รองรับคริปโตอะไร / FUN88 ถอนเงินอย่างไร
- 备注：初版标题 71 字符、描述 178 字符超限，已缩短后通过校验（删 "ยอดนิยม"、"พื้นที่ให้บริการ" 等）

### es
- SEO 标题：`Top 5 casinos online Asia 2026: M88, BK8, FUN88, Pinnacle, MK Sports`（68 字符）
- Meta：`Reseña 2026 de las 5 grandes marcas de entretenimiento en línea en Asia: M88, BK8, FUN88, Pinnacle y MK Sports. Patrocinios, licencias, pagos y tendencias.`（155 字符）
- 关键词（10）：mejores casinos online Asia 2026 / reseña casino online Asia / M88 / BK8 / FUN88 / Pinnacle / MK Sports / patrocinador Alavés / apuestas deportivas Asia / casino con criptomonedas
- 长尾（8）：qué licencia tiene M88 / BK8 patrocinio Gresini / FUN88 embajador Iniesta / Pinnacle888 es Pinnacle / MK Sports patrocinio Alavés / casino online asiático en español / qué criptomonedas acepta BK8 / cómo retirar en FUN88
- 备注：初版标题 72 字符超限，已缩短后通过；中性拉美倾向西语（billetera electrónica = 电子钱包）

### fr
- SEO 标题：`Top 5 casinos en ligne Asie 2026: M88, BK8, FUN88, Pinnacle, MK`（63 字符）
- Meta：`Analyse 2026 des 5 grandes marques de divertissement en ligne en Asie : M88, BK8, FUN88, Pinnacle et MK Sports. Parrainages, licences, paiements et tendances.`（158 字符）
- 关键词（10）：meilleurs casinos en ligne Asie 2026 / avis casino en ligne Asie / M88 / BK8 / FUN88 / Pinnacle / MK Sports / sponsor Alavés / paris sportifs Asie / casino crypto
- 长尾（8）：quelle licence M88 / BK8 parrainage Gresini / FUN88 ambassadeur Iniesta / Pinnacle888 est-il Pinnacle / MK Sports parrainage Alavés / casino asiatique en français / quelles cryptos accepte BK8 / comment retirer FUN88
- 备注：初版标题 71 字符超限，已缩短后通过

## 强制口径合规

### ① "平博888" 仍需核实（各语言）
- 各语言统一用 Pinnacle（平博）对应译名：zh-TW 平博（Pinnacle）、ko 피나클(Pinnacle)、ja ピナクル(Pinnacle)、ar بيناكل (Pinnacle)、th พินนาเคิล (Pinnacle)、es/fr/en Pinnacle。
- "888" 不出现在任何语言的 seo_title 或 h1 中（Vitest 断言通过）。
- "888" 出现位置（正文 / FAQ）均已逐行核查，只出现在以下合规位置：平博章节导语（提出核实问题）、"关于 Pinnacle888" 核实说明、平博不足/展望段落（明确标注未核实）、比较表 Pinnacle 行、相关 FAQ、原文来源 URL（`https://www.sbo.net/reviews/pinacle888/` 与 FUN88 通稿 URL 中的 `FUN888-TV`）。
- 各语言 "888" 计数：zh-CN 26/6、zh-TW 26/6、en 24/5、ko 24/5、ja 24/5、ar 26/6、th 24/5、es 24/5、fr 24/5（正文/FAQ；计数差异源于 "Pinnacle888" 在核实说明句内的重复提及次数）。

### ② MK 赞助口径（各语言）
- 各语言均写清：**俱乐部级球衣主赞助（非西甲联盟级赞助）**，并区分三者：MK TIYU NEWS（体育新闻品牌）、MK Sports 博彩平台、Deportivo Alavés 俱乐部主赞助商。
- 各语言均未把 MK 写成联赛级赞助。注意：zh-CN / zh-TW / en 正文中出现的 "LaLiga 官方赞助商" / "official LaLiga sponsor" 均位于否定句中（"本文不写……" / "This article does not use wording such as……"），是被引用的禁用表述，不是肯定性陈述——Vitest 已改为否定语境感知断言（引用行必须同时含否定词），7/7 通过。

### ③ 品牌官网链接
- 各语言 `brand_links` 完全一致：m88 `https://www.m88.io/`、bk8 `https://bk8.io/`、fun88 `https://global.fun88.com/`、pinnacle `https://www.pinnacle.com/`（zh-CN 主稿无 `brand_links` 字段，因主稿先于该字段存在；正文 URL 已核查一致）。
- 任何语言均无 `/platform/bk8` 链接，无 `https://bk8.com` / `https://www.bk8.com` 链接目标（BK8 资料卡中作为牌照登记域名出现的纯文本 `bk8.com` 除外，非链接）。

## 阿拉伯文 RTL 检查 ✅
- 正文含阿拉伯文（U+0600–U+06FF）✅
- URL 保持 LTR 原形：`https://bk8.io/`、`https://www.pinnacle.com/` 完整无损 ✅
- 数字用西式阿拉伯数字：正文含 2026、2025 等 ✅；无东阿拉伯数字（٠-٩）✅
- 无中文残留（CJK 0）✅
- 标点按阿拉伯文习惯（، ؛ ؟），品牌名与 URL 保持拉丁原文
- 待核实标记：`بحاجة إلى تحقق` 97 处（正文 91 + FAQ 6）；冲突标记：`تعارض في المصادر` 14 处

## 残留中文检查
- en / ko / es / ar / th / fr：CJK 字符 0 ✅（Vitest 断言通过）
- zh-TW：简体字形抽查（说/为/与/从/让/时/实/对/关/发/这/还/过/进/远/国/个/会/来/长）全部通过 ✅
- ja：CJK 8,411 字符均为合法日文汉字（kanji），非中文残留；测试已明确排除 ja 的 CJK 断言 ✅
- ar：CJK 0 ✅（见 RTL 检查）

## 完整性（每语言）
- 副标题、正文（五家章节、资料卡、比较表、趋势分析）、7 条 FAQ、50 条参考资料标题、免责声明、图片说明占位：全部翻译 ✅
- H2 数量：每语言 12 个（导语、核实方法、五家章节、横向比较、趋势分析、FAQ、参考资料、免责声明）✅
- 内部链接：每语言 2 条（`https://jb8-ai.tronglanh39.workers.dev/<locale>` 首页 + `/explorer`）✅
- 风险披露与推广链接披露：每语言已本地化 ✅

## 校验记录
- 构建器：`python3 docs/drafts/build_top5_translations.py` → `ALL CHECKS PASSED`（8 个翻译语言；SEO 长度、FAQ=7、无 `/platform/bk8`、无 bk8.com 链接、888 逐行打印核查、标记计数、CJK 扫描）
- Vitest：`npx vitest run tests/top5-localization.test.ts` → **7/7 通过**（2026-11-28 21:48）
  - 九语言 JSON 全部存在且 `parseImportDraft` 0 错误
  - 每语言 FAQ 7 条、SEO 长度合规、待核实标记保留
  - 品牌官网链接不变：BK8 一律 bk8.io，无 `/platform/bk8`
  - "888" 只出现在平博核实说明 / 相关 FAQ / 原文来源 URL 中（含 MK 联赛级表述否定语境断言）
  - 非中文版无中文正文残留（ja 汉字除外）
  - zh-TW 无简体字形残留
  - ar 版 RTL：阿拉伯文正文 + URL 保持 LTR 原形
- 试点测试：`npx vitest run tests/top5-pilot.test.ts` → 1/1 通过（保留）
- 测试修正记录（测试本身缺陷，非译文问题）：① zh-CN 主稿无 `brand_links` 字段，断言改为字段存在时才校验精确值；② "LaLiga 官方赞助商" 禁用表述在否定句中被引用，断言改为否定语境感知；③ ja 日文汉字属 CJK 码段，从 CJK 残留断言中排除。

## 交付文件
- JSON（9 份）：`docs/drafts/top5-asian-casinos-2026.json`（zh-CN 主稿）+ `docs/drafts/top5-asian-casinos-2026.{zh-TW,en,ko,ja,ar,th,es,fr}.json`
- 全文 .md（9 份）：同目录同名 `.md`
- 构建器：`docs/drafts/build_top5_translations.py`
- 测试：`tests/top5-localization.test.ts`、`tests/top5-pilot.test.ts`
- 本检查表：`docs/drafts/top5-asian-casinos-2026-LOCALIZATION-CHECKLIST.md`

## 待办 / 注意事项（非本地化组范围）
- 图片占位均为文字说明（*[图片说明占位：…… 图片组另行提供，授权待确认]*），真实图片由图片组另行提供。
- 上线前须由图片/发布组再次点开确认各官网链接（主稿参考资料节已有此提示）。
- 本地构建与校验完成，未做代码改动、未写数据库、未部署。
