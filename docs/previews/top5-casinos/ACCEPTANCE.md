# 专题《2026年亚洲五大在线赌场顶级品牌测评》— 验收包（集成测试组更新）

- 专题 slug：`top-5-asian-online-casinos-2026`（分类 `casino-review`）
- 集成测试组验收日期：2026-11-28（本地测试 only，未部署生产，未写线上 D1，未 git commit）
- 本地 D1 文章 id：`cmsart_mwzjini0vyw1dl5k`（已发布，九语言翻译行全部 published）
- 本地预览（CMS 真实渲染）：先 `npx opennextjs-cloudflare build`，再 `npx wrangler dev --local --port 3001`，访问 `http://localhost:3001/zh-CN/articles/top-5-asian-online-casinos-2026`（9 语言同理换 locale）。**注意：`npm run dev` 无 D1 绑定，只能看到 mock 兜底，不能作为 CMS 验收。**
- 事实依据：`docs/TOP5_CASINO_RESEARCH_20261128.md`；正式主稿：`docs/drafts/top5-asian-casinos-2026.json` + 8 份翻译 JSON（zh-TW、en、ko、ja、ar、th、es、fr）——**ar 译稿已交付**（`docs/drafts/top5-asian-casinos-2026.ar.json`，126,303 字节），前端组验收包中“ar 缺失”的说法已过期。
- 验收结论：**有条件通过**（见 §9：2 个部署前须处理项（均为广告）+ 若干已知限制；其余全部通过）。
- **更新 2026-11-28（配图整合组）**：五张赞助图片已全部补齐并接入九语言 CMS（见 §7）；MK 自称官网 sportsmk.com 已失效，品牌链接已移除（见 §2）；照片待补充不再是未完成项（见 §9 已消除）。2 项部署前广告阻塞（§9 第 1、2 项）仍在，不在本轮范围，未动。**曾新增 §9 第 3 项（生产构建被并行 B 轮新建文件阻塞），收尾组已消除（见下条）。**
- **更新 2026-11-28（配图收尾组）**：B 轮已修复其新建文件，`npx tsc --noEmit` 0 错误，生产构建通过（98/98 页）；本地 D1 九语言 `sponsor_images_json` 已入库（见 §5）；CMS 真实渲染重拍完成，九语言图片核查 9/9 通过（见 §6）。§9 第 3 项（构建阻塞）已消除；第 1、2 项广告部署阻塞仍在，不在本轮范围，未动。

## 1. 代码改动清单

前端组交付（见原验收包）之外，集成测试组在本轮实测中发现并修复 2 处缺陷（均属本专题范围，未碰其他组文件）：

| 文件 | 改动 |
|---|---|
| `app/[locale]/articles/[slug]/page.tsx` | **mock 生产泄漏修复**：mock 兜底只在 `NODE_ENV !== "production"` 时启用；生产环境 CMS 无已发布翻译时 metadata 走通用标题、页面走 `notFound()`（与其他 CMS 文章一致）。实测：撤回文章后页面返回 404（非 mock），恢复发布后恢复 200 + CMS 内容。 |
| `app/[locale]/(home)/page.tsx` | 首页 mock 卡片同样只在非生产环境启用（无 D1 时）；生产有 D1 但文章未发布时为 null，原有逻辑不变。 |
| `lib/top5-casinos.ts`（`splitBodyByBrands`） | **CMS 分段修复**：（1）去掉正文首行 `# 标题`（否则九语言全出重复 H1）；（2）去掉 zh-CN 主稿首行杂质 `>`（否则渲染成孤立 `<p>&gt;</p>`）；（3）章节路由改为九语言关键词（原先只认中文，非中文 7 语言的比较表/趋势/参考资料/免责声明会被误并入 MK 章节正文，趋势区改渲染 mock 趋势、比较区改渲染结构化表）；（4）导语小节头由组件 H2 承载，分段时去掉头行，其余导语前小节保留为 `##` 标题。 |
| `tests/top5-real-import.test.ts`（新增） | 真实九语言稿件导入 → 逐语言发布 → 审核 → 发布 → 回读全流程（5 测试，内存 D1 + 真实路由处理器）。 |
| `tests/top5-split-i18n.test.ts`（新增） | 九语言实稿分段回归（18 测试；第 48 行 `brand_links` 类型问题由主协调人修好：用真实已核实官网链接，mk 留空字符串不编造）。 |
| `scripts/top5-integration-checks.mjs`（新增） | Playwright 扩展核查：九语言 SEO/JSON-LD/canonical/hreflang/OG/品牌链接/锚点/回退提示、首页卡片排首位、sitemap、H5 抽查。输出 `integration-checks.json`。 |

未碰：流量统计组文件（`app/admin/traffic/*`、`lib/traffic*.ts`、`tests/traffic-*.test.ts`）、其他组文件、线上 D1。

## 2. 页面结构与内容来源（实测修正）

封面（H1 唯一、副标题、作者/日期、语言中立封面图）→ 文章目录（点击跳转，已实测 `#brand-bk8` 跳转成功）→ 导语 → 五家章节 → 每家资料卡 + 口径提示 + 官网按钮 → 赞助图片区 → 五家横向比较表 → 广告位 D → 市场趋势 → FAQ → 参考资料 → 免责声明 + 更新记录 → 相关文章 → 返回顶部。

**内容来源（实测后修正表述）**：CMS 优先，但页面是“CMS 正文 + mock 结构化数据”混合渲染——SEO/副标题/FAQ/导语/五家正文/比较表/趋势/参考资料/免责声明来自 CMS 实稿；**品牌资料卡（字段值/状态徽章/口径提示）、结构化比较表（CMS 比较表缺失时回退）、品牌视觉、界面文案来自 `lib/top5-casinos.ts` 的 mock 常量**，不在后台可编辑之列。这是当前架构的既定设计（mock 模块兼作结构化数据源，不可直接删除），不是导入失败；如需资料卡后台可编辑，须另立后端字段，前端组/后端组排期。

品牌链接：CMS `brand_links_json` 导入后为 `'{}'`——主稿无 `brand_links` 键，导入层按设计忽略翻译行的 `brand_links`；渲染回退 `lib/top5-casinos.ts` 的已核实默认值：m88 `https://www.m88.io/`、bk8 `https://bk8.io/`、fun88 `https://global.fun88.com/`、pinnacle `https://www.pinnacle.com/`、**mk 留空不链接**（自称官网 sportsmk.com 已失效，2026-11-28 打开为 GoDaddy 域名出售页；官网按钮渲染为不可点的禁用态 + “该品牌自称官网已失效”提示）。实测 9 语言页面外链均无 `/platform/bk8`、无 `bk8.com`、无 `m88.com`/`fun88.com`/`mk-sports.com` 作为链接目标（正文散文提及 `m88.com` 是“另有域名”口径说明本身，非链接）；全站不再有指向 sportsmk.com 的链接。

## 3. SEO 检查结果（本地服务实测，`integration-checks.json`）

| 项 | 结果 |
|---|---|
| SEO 标题（zh-CN） | `2026年亚洲五大在线赌场评测：M88、BK8、FUN88、平博与MK体育`，与任务书给定值一字不差；其余 8 语言标题/描述/关键词与各译稿 `seo_title`/`meta_description`/`keywords` 逐字一致（9/9） |
| Meta Description / 关键词 | 9/9 与译稿逐字一致（en 描述恰为 160 字符上限，通过校验） |
| H1 | **全页唯一（9/9，PC + H5）**——修复前 CMS 渲染为 2 个（正文首行 `# 标题` 导致），修复后为 1 个 |
| 结构化数据 | Article + BreadcrumbList + FAQPage 三段 JSON-LD（9/9；FAQ 均为 7 条，与正文一致） |
| Canonical + hreflang | 9 语言 canonical 与 hreflang（9/9；canonical 为 `https://jb8-ai.tronglanh39.workers.dev/<locale>/articles/...`，即 `NEXT_PUBLIC_SITE_URL`，本地预览亦然，属既定设计） |
| Open Graph | 标题/描述/类型 article/URL/封面图（9/9；封面 `/articles/top5-casinos-2026/cover.svg`） |
| 图片 ALT | 封面 ALT = CMS `image_alt`（`头图占位：五品牌赞助主题头图，图片组另行提供，授权待确认`），**不是** SEO 标题（原验收包说法不准确）；赞助图片位 ALT = caption |
| 内部链接 | 目录锚点（已实测跳转）、相关文章（CMS `related_articles_json` 为空，本稿无相关文章）、首页资讯精选卡片 |
| Sitemap | `sitemap.xml` 含九语言专题 URL（9/9；每 URL 出现 10 次 = 1 loc + 9 hreflang） |
| 品牌链接 | 见 §2；BK8 一律 `bk8.io`，解析层拒绝 `/platform/bk8` 与 `bk8.com`（Vitest 断言 + 实测外链核对） |

## 4. 首页与广告

- 首页资讯精选：专题卡片排首位（文章卡片中第一张；“查看全部”链接不计入），带“JB8.ai 专题”标识，链接到文章页；卡片标题为 CMS H1、摘要为 CMS 描述、日期 2026/11/27（`publish_at` 为审核通过时间）。无已发布文章时该区行为与原来一致（已实测撤回后卡片消失）。
- 广告种子 `database/seed-top5-casinos-ads.sql`（已在本地 D1 执行验证）：创意 9 条（9 语言）+ 活动 45 条（A–E × 9 语言，投放期 2026-11-28 至 2027-05-28，priority 10）+ 弹窗 1 条（首页中央 `center`、延迟 5 秒、每天最多 1 次 `frequency=day`、可关闭、目标 zh-CN 文章页），计数与文件宣称一致。
- **弹窗限制（已核实，修正原说法）**：`popup_ad` 表**有** `locale` 列（migration-007，主键 `(id, locale)`，默认 `zh-CN`；“无 locale 列”的说法已过期）。多语言弹窗在表结构上可行，但后台仍是单条编辑界面（无语言选择器），且投放读路径只认 `id='popup'`。
- **种子弹窗缺陷（部署前须处理，见 §9 第 1 项）**：种子弹窗 id 为 `popup-top5-2026`，而全部投放读路径（`lib/popup.ts` `POPUP_ID='popup'`）只读 `id='popup'` 的行；实测：种子应用后 `GET /api/ads/popup/serve?path=/zh-CN` 仍返回 `ad: null`（测试弹窗停用后），启用测试弹窗时返回测试弹窗。种子弹窗现状是“入库但永不投放”。
- **广告位投放提醒（见 §9 第 2 项）**：`serveAd` 取排序后第一条（locale 匹配 → priority → weight，无随机）；测试活动与专题活动同为 priority 10、weight 1 时，先入库的测试活动胜出（实测 A/D 位 3/3 返回测试活动）。专题活动要实际展示，须先停用/删除测试活动或调高专题 priority。
- 弹窗规则未改代码：`components/PopupAd.tsx` + `lib/popup.ts` 已实现只一条、延迟 5 秒、每天 1 次、可关闭（localStorage + Cookie + 服务端频控）。本地 D1 原有 2 条启用的测试弹窗（zh-CN + en，id 均为 `popup`）；种子验证时按要求先停用，验证后已恢复启用（见 §10）。

## 5. 测试结果

- 新增 `tests/top5-real-import.test.ts`：**5/5 通过**（真实九语言导入 0 校验错误、逐语言发布回读逐字一致、审核流拦截与通过、公开回读九语言无回退、种子 9/45/1 + 弹窗 id 缺陷断言）。
- 新增 `tests/top5-split-i18n.test.ts`：**18/18 通过**（九语言分段：五家齐全、比较/趋势/来源/免责均来自 CMS、导语无 H1 与杂质、MK 不吞比较表）。
- `tests/top5-casinos.test.ts`：20/20；`tests/top5-localization.test.ts`：**7/7 通过**（ar 译稿已交付，前端组验收包中的 6 失败已不存在）；`tests/cms-top5-feature.test.ts`：11/11；`tests/cms-articles.test.ts`：17/17。
- TypeScript `npx tsc --noEmit`：**0 错误**（含主协调人修复的 `top5-split-i18n.test.ts:48` TS2739；早前一次全量曾出现的 `app/api/apps/platforms/route.ts` 7 处错误未复现，该路由 `const db = getDb()` 在位）。
- ESLint：全量 `npx eslint .` 在本机 OOM 中止（exit 134，`Aborted`，与核查轮“full-run still OOM”一致，未完成）；改动范围 ESLint（`lib/top5-casinos.ts`、文章页、首页、组件、新增测试与脚本）**0 错误 0 警告**。
- Vitest 全量：**64 文件、831/831 通过**（含新增 `top5-real-import` 5 个与 `top5-split-i18n` 18 个）。
- 生产构建 `npm run build`：**通过，98/98 页**（最终树实测；`cf:build` 亦通过）。此前阻塞项已消除：并行流量统计组的 `app/admin/traffic/page.tsx` 引用的 `../client`、`../ui` 与 `@/lib/traffic` 在磁盘均已存在。流量组文件本组未碰。

**配图整合组更新 2026-11-28（本地）**：
- 本轮改动文件 Vitest：`tests/top5-casinos.test.ts`、`tests/top5-real-import.test.ts`、`tests/top5-split-i18n.test.ts`、`tests/top5-localization.test.ts` + 相关 `tests/cms-articles.test.ts`、`tests/cms-top5-feature.test.ts`，**6 文件、78/78 通过**。
- Vitest 全量：**864/865 通过**，1 失败为 `tests/i18n-d-fallback.test.ts` F-02（ja 字典）——**并行 MFA 轮新增的 `mfa.*` 键所致，本轮未碰该文件，须由该轮补测试期望**（该测试只 import locales + `@/lib/chains/notes-i18n`，与本轮改动无交集）。
- TypeScript `npx tsc --noEmit`：本轮改动完成时 **0 错误**；随后并行 B 轮（安全/性能/E2E，07:20 派发）新建的 `e2e/*.spec.ts`、`playwright.config.ts`、`tests/b-round-pentest.test.ts` 使全量 tsc 出现 7 处错误（`@playwright/test` 未安装 + pentest 测试参数个数错误），**均为他轮文件，本轮未动**。
- ESLint 改动文件：**0 错误**（`lib/top5-casinos.ts`、`components/Top5CasinosArticle.tsx`、4 测试文件、翻译构建脚本；另有 5 条既存警告，均在未改动的 `scripts/top5-integration-checks.mjs` 中，为既存未用 `eslint-disable` 指令）。
**配图收尾组更新 2026-11-28（本地，CMS 重拍已完成）**：
- **生产构建阻塞已消除（配图收尾组 2026-11-28）**：B 轮随后修复了其新建文件，`npx tsc --noEmit` **0 错误**；`npx opennextjs-cloudflare build` **通过**（Compiled successfully，静态页 98/98，`OpenNext build complete`，BUILD EXIT 0）。构建前确认无并发构建：当时在跑的一次 `opennextjs-cloudflare build`（他轮）已自然结束，B 轮 `wrangler dev`（8787 端口）未动。
- **本地 D1 翻译入库完成（配图收尾组 2026-11-28 08:09）**：新插本地管理员测试会话 `sess_top5cms_20261128`（超管 `e-admin@local.test`，仅本地库，7 天有效；整合组旧会话 token 值未记录，不可复用）；`TOP5_ADMIN_TOKEN=… node /tmp/top5-local-d1-update.mjs` 对 `cmsart_mwzjini0vyw1dl5k` 逐语言 PUT，**9/9 返回 200**；D1 直查验证 `sponsor_images_json` 由 `[]` 变为 1785–2848 字符/语言（zh-CN/zh-TW 1785、ja 1958、ko 2024、ar 2525、th 2602、en 2623、es 2826、fr 2848），首条均为站内 `/articles/top5-casinos-2026/m88-sponsorship.png`。
- **CMS 真实渲染重拍与九语言图片核查完成（见 §6）**：截图 8/8 通过；九语言图片核查 **9/9 通过**（输出 `docs/previews/top5-casinos/image-checks-9lang.json`）。mock 模式的逐语言 caption 缺陷已确认消除：CMS 渲染下 9 语言 caption 各不相同（zh-CN/en/ar 互不相等，zh-TW 为繁体），不再是 zh-CN 常量。
- **Vitest 全量（配图收尾组 2026-11-28 08:48–08:49）**：70 文件、**879 通过 / 20 跳过 / 899**；2 个文件级失败均为他轮，与本轮无关，未动：`tests/mfa.test.ts` 与 `tests/b-round-pentest.test.ts` 在 beforeAll 读 `database/migration-042-admin-mfa-20261128.sql` 报 ENOENT——该文件实际已改名为 `database/migration-043-admin-mfa-20261128.sql`（A 轮占用了 042 号），两处引用未同步更新，须由 MFA/B 轮修正引用。上轮失败的 `tests/i18n-d-fallback.test.ts` F-02（ja 字典）**本轮已通过（38/38）**。
- 临时验证（**mock 渲染，非 CMS**）：`next dev`（端口 3002，无 D1 绑定，mock 兜底）+ 九语言图片核查，**9/9 通过**（输出 `/tmp/top5-dev-check/image-checks-9lang.json`）：每语言 200、H1 唯一、5 张赞助图全部加载（naturalWidth 与文件实测一致）、站内 src 正确、caption/ALT 非空、来源链接 https、无 sportsmk 链接、无“图片待补充”、MK 为禁用态 span、ar `dir=rtl`、0 JS 错误、0 失败请求。**诚实说明**：mock 模式下各语言 caption 均取 zh-CN mock 常量，九语言 caption 差异仅在数据层验证（9 份 JSON 逐项校验 + `top5-real-import.test.ts` 真实导入断言），CMS 模式下的逐语言 caption 渲染仍待构建恢复后重拍确认。**收尾组注：CMS 重拍已完成，逐语言 caption 渲染已确认（见 §6），本条临时验证不再作为依据。**

## 6. 截图验收（`docs/previews/top5-casinos/`，CMS 真实渲染后重拍）

`TOP5_BASE_URL=http://localhost:3001 node scripts/top5-screenshots.mjs`（原脚本，见下注）分段重拍：**ALL CHECKS PASSED**（2026-11-28 08:18–08:20，本地 Workers 服务 + 已发布 CMS 数据，含五张赞助图入库后的真实渲染）。

| 页面 | 溢出 | H1 | 方向 | JS 错误 |
|---|---|---|---|---|
| 文章 zh-CN PC 1440 / H5 390 | 无 | 1 | ltr | 0 |
| 文章 en PC / H5 | 无 | 1 | ltr | 0 |
| 文章 ar PC / H5 | 无 | 1 | **rtl** | 0 |
| 首页 zh-CN PC / H5 | 无 | —（首页原无 H1，既存） | ltr | 0 |

截图文件：`article-{zh,en,ar}-{pc,h5}.png` + `-full.png` 全页长图、`home-zh-{pc,h5}.png` + `-full.png`、`checks.json`、`integration-checks.json`（九语言扩展核查）。目视确认：PC/H5 均无图片变形与文字拥挤；比较表 H5 横向滚动不溢出；ar 版导语、标题、目录全部右对齐。截图左下角黑色 “N” 圆标为 Next.js 开发模式指示器，仅开发环境出现，生产构建无。扩展核查（`scripts/top5-integration-checks.mjs`）：九语言文章页状态 200、H1 唯一、JSON-LD 三段、FAQ 7 条、目录锚点 `#brand-bk8` 跳转成功、无回退提示、无 JS 错误、无失败请求；H5 390（zh/en/ar）无溢出。

**配图收尾组注（2026-11-28 08:18–08:20）**：上述截图为**五张赞助图入库后的 CMS 真实渲染重拍**，取代 2026-11-28 22:22–22:23 的旧截图（旧图赞助图片位仍为“待补充”占位，已覆盖）。重拍经过：原脚本 `scripts/top5-screenshots.mjs` 首次执行在首张全页长图时被系统 OOM 杀掉（当时并行多轮，内存仅 ~1.4GB 可用）；改用等价分段脚本 `/tmp/top5-screenshots-split.mjs`（每页单独起/关浏览器 + `--disable-dev-shm-usage`，同检查、同输出文件名，`checks.json` 逐页增量写入），8 页全部完成。结果：8/8 无溢出、文章页 H1 唯一、ar RTL、0 JS 错误、0 失败请求（见 `checks.json`）。目视：全页长图（`-full.png`）中五张赞助图均正常显示（全页截图时视口拉长触发懒加载）；视口截图（非 full）因赞助图区在首屏之下未入镜，属正常。另：重拍中途运行环境重启一次，B 轮 `wrangler dev`（8787）与本轮 3001 服务均被重启杀掉；3001 已重启恢复（文章页 200，0.37 秒），D1 入库数据与截图文件均完好；8787 非本轮服务，未代为重启。
**九语言图片核查（CMS 真实渲染，2026-11-28 08:46，输出 `image-checks-9lang.json`）**：**9/9 通过**。每语言 200、H1 唯一、5 张赞助图全部加载（naturalWidth 与文件实测一致：1420/1024/1648/1024/699）、站内 src 正确、caption/ALT 非空且逐语言不同（zh-CN/en/ar 互不相等，zh-TW 繁体）、来源链接 https、无 sportsmk 链接、无“图片待补充”、MK 为禁用态 span、ar `dir=rtl`、0 JS 错误、0 失败请求。过程说明：原脚本 `/tmp/top5-image-check-9lang.mjs`（不滚动）9/9 报 `loaded=false`——赞助图为 `loading="lazy"` 且图区在首屏之下，不滚动时浏览器根本不请求，属正常懒加载行为，非破图；改用滚动触发版 `/tmp/top5-image-check-9lang-scroll.mjs`（逐图滚动进视口后等待 complete，其余判定与原脚本一致）后首轮 8/9（zh-CN 首语言冷启动未加载）、环境重启恢复后重跑 **9/9 通过**。直接 curl 五张站内图片均为 200（m88 0.05 秒）。
**集成核查重跑（2026-11-28 08:48，输出 `integration-checks.json`）**：九语言文章页 200、H1 唯一、JSON-LD 三段、FAQ 7 条、无溢出、0 错误；ar RTL；首页资讯精选卡片排首位（首个文章链接即专题）；sitemap 200、含九语言 URL（90 条）；H5 390（zh/en/ar）无溢出、H1 唯一、ar RTL；无回退提示、无失败请求；品牌链接 m88/bk8/fun88/pinnacle 均为已核实官网（无 `/platform/bk8`、无 sportsmk）。

## 7. 图片及来源

- 封面：本站自有 SVG（`public/articles/top5-casinos-2026/cover.svg`），无授权问题。
- 赞助图片：**5 项全部已补齐**（站内路径，不热链官方原站；九语言 CMS `sponsor_images` 已接入，每家图片说明、来源链接、ALT 文本、授权状态齐全；`license_status` 均为 `official`——官方渠道图片，用户 2026-11-28 决定免授权流程，附来源链接）：
  - M88：站内 `/articles/top5-casinos-2026/m88-sponsorship.png`（1420×800，SHA-256 已校验）——AC 米兰官网 2022-08-01 合作宣布现场照；M88 Mansion 为 AC 米兰亚洲区扑克与赌场合作伙伴（2022–2024，**合作已结束**）。来源：`https://www.acmilan.com/en/news/articles/sponsor/2022-08-01/ac-milan-welcomes-m88-mansion-as-regional-partner-in-asia`
  - BK8：站内 `/articles/top5-casinos-2026/bk8-sponsorship.jpg`（1024×683，未达 1200px 偏好，约 800px 展示宽度下可接受）——Gresini 车队官网 2026 "Pure Essence" 涂装发布图；BK8 News 为车队 2025–2026 两赛季冠名赞助商。来源：`https://www.gresiniracing.com/en/bk8-gresini-racing-motogp-pure-essence/`（备选 Commons 公有领域 Álex Márquez 2025 荷兰 TT 照只记入文档，不用）
  - FUN88：站内 `/articles/top5-casinos-2026/fun88-sponsorship.jpg`（1648×992）——热刺官网 2021-11-15 合作续约仪式合影；FUN88 为热刺亚洲及拉美官方投注伙伴（2012–2024）。画面另有 getir / AIA 等第三方标志，属实拍原有内容，说明中注明。来源：`https://www.tottenhamhotspur.com/news/991419/club-extends-partnership-with-fun88`
  - Pinnacle：站内 `/articles/top5-casinos-2026/pinnacle-sponsorship.jpg`（1024×512）——官网 2023-07-25 Pinnacle Cup V 赛事公告横幅。**这是官方平面设计图，不是实况照片**，图片说明如实写明，不得写成“比赛实况”。来源：`https://www.pinnacle.com/en/corporate/press/press-release/pinnacle-cup-v-csgo-launch`（备选 Commons DreamHack 2017 实况照只记入文档，不用）
  - MK/阿拉维斯：站内 `/articles/top5-casinos-2026/mk-sponsorship.jpg`（699×800，未达 1200px 偏好，约 800px 展示宽度下可接受）——2025/26 主场球衣照（Puma，蓝白竖纹，胸前 "MK体育 NEWS" 清晰可辨）；MK TIYU NEWS 以体育新闻品牌名义出任俱乐部球衣胸前主赞助商，属俱乐部级赞助，非西甲联盟赞助；其与 MK体育博彩平台的关联未获证实。来源：`https://www.footballkitarchive.com/deportivo-alaves-2025-26-home-kit-385026/`（原图来自俱乐部官方商店；另有第三球衣图备选）
- 详见 `docs/TOP5_CASINO_IMAGES_20261128.md` / `.json`（五家全部由“待补充”改为已补，含直链、来源、授权/来源状态、分辨率）与三份发现文件（`docs/top5-images-m88-bk8-findings.md`、`docs/top5-images-fun88-pinnacle-findings.md`、`docs/top5-images-mk-findings.md`）。
- 正文全部来源链接见页面“参考资料”区（与 `docs/TOP5_CASINO_RESEARCH_20261128.md` 一致；该文档已于 2026-11-28 更正 sportsmk.com 死链与 DLmWE34SZXQ 误标）。

## 8. 九语言检查（本地服务实测，全部已发布）

| 语言 | SEO/界面/FAQ | 正文 | 状态 |
|---|---|---|---|
| zh-CN | 全文（正式主稿，SEO 与给定值一字不差） | 正式主稿 29,301 字符（入库 trim 后）、FAQ 7 条 | ✅ 已验证渲染（CMS H1、比较表、趋势、参考资料、免责均来自 CMS） |
| zh-TW | 全文（译稿） | 译稿全文、FAQ 7 条 | ✅ 已验证渲染 |
| en | 全文（译稿） | 译稿全文、FAQ 7 条 | ✅ 已验证渲染（分段修复后比较表/趋势改走 CMS，不再用 mock 表） |
| ja / ko / th / es / fr | SEO + 界面 + FAQ 已本地化 | 译稿全文、FAQ 7 条 | ✅ 已验证渲染（分段修复后同上） |
| ar | SEO + 界面 + FAQ 已本地化；RTL 已验证（dir=rtl） | 译稿全文、FAQ 7 条 | ✅ 已验证渲染 |

注：zh-CN 主稿无 `subtitle` 键，入库 subtitle 为空，渲染回退 mock 通用副标题（`品牌实力、体育赞助与市场评测：每一项事实都标注来源状态……`），与其他 8 语言的 CMS 副标题（西甲球衣/MotoGP 主题）不一致——属写作组源稿缺口，后台 subtitle 字段已存在，可由管理员补填；zh-CN 主稿亦无 `editor` 键，入库 editor 为空。`brand_links` 见 §2（CMS 存 `{}`，渲染用已核实默认值）。

## 9. 未完成 / 未验证 / 阻塞事项清单

**部署前须处理（有条件通过的原因）：**

1. **种子弹窗 id 错误，永不投放**：`database/seed-top5-casinos-ads.sql` 的弹窗 id 为 `popup-top5-2026`，而投放读路径只认 `id='popup'`。修正方案二选一：（a）种子改为对 `('popup','zh-CN')` 行的 upsert（须先停用测试弹窗；`INSERT OR IGNORE` 在主键冲突时会被静默跳过，不能直接改 id）；（b）后台在管理端编辑 `popup` 行（zh-CN）为专题内容。其他 8 语言弹窗行须后台语言选择器支持（表结构已有 locale 列，管理端无入口）。
2. **专题广告活动与测试活动同优先级，投放时测试活动胜出**：种子活动 priority 10 与测试活动相同，`serveAd` 取排序首条且无随机，实测 A/D 位均返回测试活动。部署前须停用/删除测试活动，或把专题活动 priority 调到 10 以上（种子或后台改）。

**已知限制（不阻塞验收，须写入部署说明）：**

4. 品牌资料卡/结构化比较表/品牌视觉/界面文案仍来自 mock 常量，后台不可编辑（见 §2）；CMS 只覆盖正文与 SEO/FAQ/副标题/链接/图片位。
5. 回退提示文案只区分中/英文：翻译回退链为 请求语言 → zh-CN → en，但 `top5FallbackNotice` 对非中英语言回退 zh-CN 时仍写“显示英文版本”（小问题，仅在某语言未发布时出现；本次九语言全已发布，不触发）。
6. 封面 ALT 为 CMS `image_alt`（占位措辞），不是 SEO 标题（见 §3）。
7. zh-CN 副标题与 editor 缺失（见 §8 注）。
8. 弹窗多语言：表有 locale 列，但后台无语言选择器；种子弹窗目标仅 zh-CN 文章页。

**未验证事项：**

9. 真实浏览器点击未验证：目录锚点跳转、官网外链、返回顶部、弹窗 5 秒/关闭行为须在部署前用真实浏览器点一遍（Playwright 仅验证渲染与无溢出；锚点跳转已用 Playwright 点击验证通过）。
10. 真机 H5 未验证（仅 Playwright 390px 视口）。
11. 生产部署未做：migration-038 与广告种子**未应用到线上 D1**（本地 only）；部署顺序按既定流程：核查轮部署 → 备份 → 应用 migration-038 → 导入九语言稿件 → 执行广告种子（先停用测试弹窗/测试活动）→ 部署本轮代码（含 mock 门禁与分段修复）。核查轮已部署上线（619fc483），流量统计迁移 039 已应用到线上 D1，与本专题无关。

**已消除（原验收包中的阻塞/缺失，不再成立）：**

- 赞助图片待补充：**五张已全部补齐**（站内路径 + 九语言 CMS 接入，见 §7），不再是未完成项。
- 生产构建阻塞（流量组文件缺失）：当时已消除、构建通过（见 §5）；2026-11-28 配图整合组注：构建曾被并行 B 轮新建文件类型错误再次阻塞，**收尾组确认已消除**（B 轮修复后 tsc 0 错误、构建 98/98 通过，见 §5），与流量组无关。
- 生产构建阻塞（B 轮新建文件）：**已消除（2026-11-28 配图收尾组）**——B 轮修复其文件后 `npx tsc --noEmit` 0 错误，生产构建通过（98/98 页）；本地 D1 翻译更新与 CMS 真实渲染重拍均已完成（见 §5、§6）。原 §9 第 3 项删除。
- `tests/i18n-d-fallback.test.ts` F-02（ja 字典，MFA 轮新增 `mfa.*` 键所致）：**已通过（2026-11-28 配图收尾组，38/38）**，不再是失败项。
- ar 译稿缺失：已交付，本地化测试 7/7 通过。
- 本地 D1 联调未做：已完成（见 §10）。
- `app/api/apps/platforms/route.ts` 7 处瞬时错误：未复现，tsc 0 错误。
- 首页无 H1（既存）、本地无 D1 时 `/api/notifications/unread` 503（既存噪音，与专题无关）、ar hydration 警告（本次实测未再现）。

## 10. 集成测试记录（本地 D1，`cmsart_mwzjini0vyw1dl5k`）

- 迁移验证：全新空库依次应用 `database/d1-schema.sql`（前置基础）→ `database/cms/migration-001-articles.sql` → `database/migration-030-articles-merge.sql` → `database/migration-038-cms-top5-feature-20261128.sql` 全部成功；038 核对（4+2 列、0 NULL）通过；重复应用 038 报 `duplicate column name: editor`（符合其“非幂等”说明）。共享本地 D1（`.wrangler/state/v3/d1/...`）此前已含 001+030+038，故未重复应用；操作前已备份至 `/tmp/jb8-local-d1-backup-20261128.sqlite`。
- 导入：HTTP `POST /api/admin/cms-articles/import`（本地 `wrangler dev --local --port 3001`，OpenNext 构建），主稿 + `translations[8]` 一次导入，201，`succeeded=1, failed=0, validation_errors=[]`，1 篇 + 9 翻译行（草稿）。随后逐语言 PUT `status=published`（9/9，200），PATCH `in_review`，POST review `approved` → `published`（`publish_at` 为审核通过时间）。回读：九语言 `seo_title`/`meta_description`/`h1`/正文长度与实稿逐字一致（正文入库 trim 首尾空白，长度各减 1）；FAQ 各 7 条；无 `/platform/bk8`、无占位链接目标。
- 管理员会话：本地 D1 已有超管 `e-admin@local.test`，密码未知；按既往核查轮做法（`docs/BACKEND_AUDIT_20261128.md`）直接插入测试会话行 `sess_top5integ_20261128`（仅本地库，7 天有效），未改动管理员账号。收尾组 2026-11-28：同法新插 `sess_top5cms_20261128`（超管 `e-admin@local.test`，仅本地库，7 天有效至 2026-12-05），用于九语言 `sponsor_images_json` 入库；旧 `sess_top5integ_20261128` 的 token 值未记录，不可复用。
- 撤回验证：PATCH `published → withdrawn` 后文章页返回 **404**（mock 门禁生效），再经 `withdrawn → draft → in_review → approved` 恢复发布，页面恢复 200 + CMS 内容。
- 广告种子：本地执行前先停用 2 条测试弹窗（`UPDATE popup_ad SET enabled=0 WHERE id='popup'`），执行种子后计数 9/45/1，serve 验证后**已恢复测试弹窗启用**（2 条 enabled=1，serve 恢复返回测试弹窗）。
- 后台编辑入口：文章管理 `/admin/articles`（CMS 文章列表/详情：标题/SEO/FAQ/正文/翻译/副标题/赞助图片/品牌链接/相关文章/更新记录均可编辑；状态流转 draft → in_review → published/withdrawn/rejected；审核记录与审计日志完整）。广告管理 `/admin/ads`（活动/创意/广告位），弹窗管理单条编辑（默认 zh-CN 行）。

---

## 11. 改写版验收（接线轮：CMS 入库＋截图＋复验，2026-11-28，本地 only，未部署、未 git commit）

- 验收范围：中文主稿＋八语译稿（`docs/drafts/top5-asian-casinos-2026*.json/.md`，九语言）替换本地 D1 旧版已发布译稿；模板/代码轮的改动本轮未动（封面 5 品牌标签可点锚点、封面 SVG 宣传口吻、赞助图进品牌节、FAQ/参考资料/比较表/趋势/资料卡 5 节删除、JSON-LD 空 FAQ 时仅 2 段、mock 回退文案清零、顶栏 H5 四按钮核对）。
- 本地 D1 文章：`cmsart_mwzjini0vyw1dl5k`（与旧验收包同一篇，slug `top-5-asian-online-casinos-2026`，线上 id 不同，以 slug 为准）。
- 本地预览：`npm run cf:build` 后 `npx wrangler dev --local --port 3002`（本轮端口；模板轮的 3001 服务已失联——进程在、无监听，故另起 3002），`http://localhost:3002/<locale>/articles/top-5-asian-online-casinos-2026`。mock 对照用 `next dev -p 3000`（无 D1 绑定，mock 兜底）。

### 11.1 入库（真实后台状态机，HTTP API，非直写 SQL）

- 管理员会话：按既往核查轮做法直接插入本地测试会话行 `sess_top5rewrite_20261128`（超管 `e-admin@local.test`，仅本地库，7 天有效至 2026-12-05；旧两轮 token 值未记录，不可复用）。审计执行者如实记为 `e-admin@local.test`——**未伪造身份**：本地库不存在 `deploy@jb8.ai` 这个管理员账号（全库检索无此用户/邮箱），故未冒用该名；部署轮口径仅指流程本身。
- 流程（脚本 `/tmp/top5-rewrite-import.mjs`，token 仅存 `/tmp/top5-rewrite-token.txt`，均未进仓库）：PATCH `image_alt` → PATCH `published → withdrawn → draft`（`published → in_review` 不在状态机允许转移内，须经 withdrawn/draft，与集成轮撤回验证同一路径）→ 逐语言 PUT 翻译 `status=published`（9/9，200；API 绑定参数，无大 SQL 字面量，SQLITE_TOOBIG 教训不触发）→ PATCH `draft → in_review` → POST review `approved`（`cmsrev_mwzvc04m00xzd0a4`）→ `published`。审计：9 条 `cms_article.translation.upsert`＋4 条 `cms_article.update`＋1 条 `cms_article.review_approved`，执行者均为 `e-admin@local.test`。
- 更新字段：九语言 `body_markdown`、`subtitle`（新稿宣传口吻；zh-CN 首次有副标题，旧“zh-CN 副标题缺失→mock 回退”缺口已闭合）、`faq_json=[]`、`external_sources_json=[]`、`internal_links_json=[]`、`sponsor_images_json`（新图片说明）、`image_alt="2026年亚洲五大在线赌场"`、`seo_title/meta_description/h1/keywords/longtail/search_intent`（新稿值）。
- 保留原值（新稿没有的字段）：`brand_links_json='{}'`（渲染时 `parseBrandLinks` 回退已核实默认值 m88.io/bk8.io/global.fun88.com/pinnacle.com，MK 留空）、`related_articles_json=[]`、`update_log_json=[]`、`editor=""`。状态保持已发布（本地预览用）。
- `publish_at` 由 2026-11-27T22:25:01Z 变为 **2026-11-28T03:46:29Z**（审核通过时间，状态机固有行为；首页卡片日期随之变为 2026/11/28）。
- D1 直读回验：九语言正文与稿件**逐字一致**（仅入库 trim 首尾空白：ar/es/fr/th 各减 1 字符，与部署轮同一现象）；SEO 标题/描述/H1/关键词九语言**一字不差**；`longtail`/`search_intent` 与旧版有差——均为改写本身的清理（删“核实待核实事项”类尾句；zh-CN/zh-TW/en/ja/ko 的 longtail 删“平博888是Pinnacle吗/피나클888 피나클 맞나/is Pinnacle888 Pinnacle”一条，其余逐字一致），已按定稿原样入库，未擅自改稿。
- 入库前备份：`/tmp/jb8-d1-backup-20261128-rewrite.sqlite`（本地 D1 镜像全库拷贝）。

### 11.2 九语言逐项核查（CMS 真实渲染，生产构建预览）

新稿字数（DB 入库值，`body_markdown` 字符数）：zh-CN 4991（CJK 3414 字，约 3,600 字口吻量级）/ zh-TW 4984 / en 13791 / ko 7598 / ja 7167 / ar 13141 / th 12858 / es 15851 / fr 16643。

| 语言 | 状态/H1 | 封面 alt | 可见文本禁词 | JSON-LD | FAQ/来源/比较/趋势/资料卡 | 赞助图 5 张（位置＋链接） | 封面芯片锚点 |
|---|---|---|---|---|---|---|---|
| zh-CN | 200 / 1 | 2026年亚洲五大在线赌场 | 0 | 2（Article＋BreadcrumbList） | 均无 | 全部加载（1420/1024/1648/1024/699），介绍段→图→收尾段，MK 禁用 | 5/5 跳转 |
| zh-TW | 200 / 1 | 同上（见注 1） | 0（繁体等价词） | 2 | 均无 | 同上 | #brand-bk8 ✓ |
| en | 200 / 1 | 同上 | 0 | 2 | 均无 | 同上 | #brand-bk8 ✓ |
| ja / ko / th / es / fr | 200 / 1 | 同上 | 0（各语言等价词，见注 2） | 2 | 均无 | 同上 | #brand-bk8 ✓ |
| ar | 200 / 1，dir=rtl | 同上 | 0 | 2 | 均无 | 同上 | #brand-bk8 ✓ |

- 判定口径：`verify-9lang.json`（`main.innerText` 可见文本＋DOM 结构，脚本 `.top5-rewrite/verify-9lang.mjs`）：**9/9 通过**；`verify-top5.mjs`（上一轮脚本原样复用，生产构建预览）：**33/33 通过**（上一轮 30/33，见 §11.5）；`integration-checks.json`（`scripts/top5-integration-checks.mjs` 原样重跑，仅头注释更新为 2 段口径）：九语言 200、H1 唯一、JSON-LD 2 段、FAQ 0、无溢出、0 JS 错误、0 失败请求；首页卡片排首位；sitemap 200、含九语言 URL（90 条）；H5 390（zh/en/ar）无溢出、H1 唯一、ar RTL。
- 顶栏 H5 四按钮（生产构建预览，`verify-top5.mjs` mobile 段）：汉堡开导航 ✓ / 国旗开 9 语言菜单 ✓ / 登录跳 `/zh-CN/login` ✓ / 铃铛未登录跳登录 ✓ / 移动端芯片 BK8 跳 `#brand-bk8` 且入视口 ✓。
- 渲染章节（九语言一致）：导语＋五家品牌节＋免责声明＋更新记录；**无** FAQ、参考资料、比较表、趋势、资料卡（`#faq/#sources/#comparison/#trends` 均不存在；“更新记录”为空节壳，`update_log_json=[]`，属组件既有行为，非新增内容）。
- 注 1：封面 alt 九语言均为中文 `"2026年亚洲五大在线赌场"`——`image_alt` 是 `cms_articles` 的**单列**，各语言译文只存在于稿件 JSON 的 `image.alt`，页面渲染取文章级单值（既有设计，非入库遗漏）。
- 注 2：各语言禁词等价词取自**旧版 D1 文本实测**（每词均在旧译稿中出现过）：en `to be verified / pending verification / unverified / fact-check / conflicting sources` 等；ja `未確認 / 未解決`；ko `미확인`；th `ยังไม่ได้รับการยืนยัน / ตรวจสอบข้อเท็จจริง`；es `pendiente de verificación / verificación de hechos`；fr `à vérifier / vérification des faits`；ar `التحقق من الحقائق / بحاجة إلى تحقق`；zh-TW 繁体九词。

### 11.3 FAQ 出入点实测结论（上一轮报告两处说法）

- 实测：**mock 与 CMS 两路 JSON-LD 都只有 2 段**（Article＋BreadcrumbList，无 FAQPage），页面无任何 FAQ 渲染（mock 路 zh/en curl 直验：JSON-LD 2 段、禁词 0、无“常见问题/参考资料/资料卡”、H1 唯一、封面 alt 新值）。
- 出入解释：“mock FAQ 置空”是**渲染行为**的准确说法（`getTop5MockContent` 的 `faq: []`；`resolveTop5Content` 用 `cmsFaq ?? mock.faq`，CMS `[]` 不触发回退）；“FAQ 9 语言重写为 5 条宣传口径问答”指的是 `lib/top5-casinos.ts` 的 `TOP5_FAQ` 常量——**死数据**：`getTop5Faq` 在全库无任何调用方（grep 0 引用），`lib/top5-casinos.ts` 全文件禁词 0 命中。该常量不渲染、不进 JSON-LD，留待后续清理，不属本轮入库范围，未动。

### 11.4 截图（重拍，同名覆盖，生产构建预览）

- `docs/previews/top5-casinos/`：`article-{zh,en,ar}-{pc,h5}.png`＋`-full.png` 全页长图（16 个文件，en-h5 为旧包同款一并重拍）、`home-zh-{pc,h5}.png`＋`-full.png`、`checks.json`（8/8：无溢出、文章页 H1 唯一、ar RTL、0 JS 错误、0 失败请求；首页 H1 为 0，首页原无 H1，既存）、`image-checks-9lang.json`（9/9：五图全部加载，naturalWidth 与文件实测一致 1420/1024/1648/1024/699，caption/ALT 逐语言不同且无“图片待补充”，MK 禁用态，ar RTL；滚动触发懒加载版脚本）、`verify-9lang.json`（新增，九语言逐项核查结果）、`integration-checks.json`（重跑）。
- 目视：zh PC 副标题为新宣传口吻、日期 2026-11-28、封面 SVG 为宣传口吻（"Top Picks 2026 · Exclusive Offers"）、封面下 5 标签双语（平博888 (Pinnacle888)、MK体育 (MK Sports)）；ar H5 RTL、芯片右对齐、顶栏四按钮齐全。封面 SVG 内的旧式小标签（M88/BK8/FUN88/平博/MK体育）为静态图内文字，既有设计，可点的是封面下方的 5 个锚点按钮。
- 重拍方式：沿用旧 `scripts/top5-screenshots.mjs` 的页表与判定，改分段脚本 `.top5-rewrite/screenshots-split.mjs`（每页单独起/关浏览器＋`--disable-dev-shm-usage`，防上一轮 OOM），`checks.json` 逐页增量写入。

### 11.5 上一轮 30/33 失败项逐项说明

- 模板轮未留下 verify 日志（`.top5-rewrite/` 内无其 verify 输出文件），无法从文件逐项点名其 3 项失败；以下为**证据指向的说明**，非逐项复核：
  1. 模板轮遗留的调试脚本 `debug-mobile.mjs`（03:34）只调试 H5 顶栏三按钮（汉堡、国旗、铃铛），目标为 `next dev`（`http://127.0.0.1:3000`）——三项失败极可能就是这三个 JS 驱动按钮在 `next dev` 下 HMR 未水合、点击无反应（登录是普通链接，不受水合影响；封面芯片是锚点，同样不受影响）。
  2. 本轮在**生产构建预览**上复跑同一脚本：**33/33 通过**，含上述三按钮全部可点——属已知沙箱/HMR 问题，非代码问题（任务书亦已注明该口径）。
  3. 其余 30 项（封面 alt、H2、芯片、禁词、JSON-LD、赞助图位置与链接）当时通过的是**旧数据**（旧 FAQ/旧正文/旧 alt）；本轮在新数据上全部重验通过，见 §11.2。

### 11.6 测试

- `npx tsc --noEmit`：**0 错误**（入库前、入库后各一次）。
- `npm run cf:build`：**通过**（`Compiled successfully`，静态页 98/98，`OpenNext build complete`；日志 `.top5-rewrite/cf-build-round2.log`）。
- Vitest 专题/CMS：`tests/top5-casinos.test.ts`（21）、`tests/top5-real-import.test.ts`、`tests/top5-split-i18n.test.ts`（18）、`tests/top5-localization.test.ts`（7）、`tests/cms-top5-feature.test.ts`、`tests/cms-articles.test.ts`（17）——**6 文件、79/79 通过**。
- Vitest 全量：**70 文件、900/900 通过**（与模板轮一致）。
- ESLint 未跑全量（既往 OOM，不在本轮范围）。

### 11.7 文档更新（本轮）

- `docs/TOP5_CASINO_IMAGES_20261128.md` / `.json`：MK 图片说明九语言已删“其与 MK体育博彩平台的关联未获证实”从句（新稿 caption 为准）；照片位置改为品牌章节内、介绍段落之后、收尾段落之前（原资料卡位置），不再是章节末尾独立“赞助图片区”。
- `scripts/top5-integration-checks.mjs`：仅头注释更新（JSON-LD 3 段→2 段、FAQ 7 条→0 条），并注明 `sponsorPendingCount` 与 `coverAlt` 两个度量口径的 artifact（见 §11.8）；检查逻辑与输出格式未动。

### 11.8 已知限制 / 观察项（不阻塞，须写入部署说明）

1. `integration-checks.json` 的 `sponsorPendingCount`（zh 3、en 10、ar 4）与 `coverAlt: ""` 是**脚本度量 artifact，非内容泄露**：前者因脚本用 `body.textContent` 计数，把内联 RSC/JSON 负载里的全站词典字符串也算入（实测定位：`explorer.pendingBlock`、`statusPending`、`reportOk: "Reported. Pending review."`、`platform.rewardPending: "Pending verification"`，均为页面脚本载荷，非可见文本；可见文本 `main.innerText` 核查九语言均为 0，SSR 裸 HTML 中 `待补充/Pending` 在正文区亦为 0）；后者因脚本取页面第一个 `img[alt]`（站点头图 Logo，alt 为空），封面 alt 以 `verify-9lang.json` 为准。
2. 封面 alt 九语言同为中文单值（见 §11.2 注 1）。
3. 首页 Partners 副标题本地仍显示 **“44 家合作平台”**：副标题计数为动态值（cex/dex/casino 三类在营轮播平台数），本地 D1 的 BK8 行仍为 `active=1`（BK8 下架未落到本本地库；`tests/bk8-removal.test.ts:265` 期望的是 43 家）。属 BK8 下架轮范围，本轮未动平台数据，特此提请协调人确认。
4. “更新记录”为空节壳（见 §11.2）。
5. `TOP5_FAQ` 九语言 5 条宣传口径问答为死数据（见 §11.3），建议后续清理轮删除或明确标注备用。
6. §9 的两项部署前广告阻塞（种子弹窗 id、`serveAd` 同优先级）仍在，不在本轮范围，未动。migration-038/042/043、广告种子、A/B 两路文件（uploads、mfa、BTC、TTFB）、稿件 JSON 均未动。

### 11.9 未验证事项

- 真机 H5（仅 Playwright 390px 视口）；真实浏览器点击（Playwright 点击已通过：5 封面芯片、目录锚点、H5 四按钮；真人手点未做）；弹窗 5 秒/1 天 1 次（种子弹窗 id 问题仍在，见 §9）；登录后铃铛面板（本轮仅验未登录跳登录）；线上页面（本地 only，未部署；线上 D1 仍是旧版译稿，部署时须重走本轮入库流程——线上 id `cmsart_mwzqtvxajp55z4nt`，按 slug 找文）。
- 模板轮残留服务：`wrangler dev`（03:32 起，PID 4371）与 `opennextjs-cloudflare preview`（PID 4281）进程仍在但均已失联（无监听端口）；本轮 `wrangler dev --local --port 3002` 在跑（供复验，父协调人用完可停）；`next dev -p 3000`（mock 对照）本轮已停。

---

## 12. 部署验收（线上复验，2026-11-28 12:35–12:50 CST，HTTP 层实测，未用浏览器）

- 线上地址：`https://jb8-ai.tronglanh39.workers.dev`；任务书称新版本 `36338d02-fe97-4107-8868-bfee15fbc95e`（2026-11-28 12:29 部署）。
- 线上文章：slug `top-5-asian-online-casinos-2026`，id `cmsart_mwzqtvxajp55z4nt`（任务书给定），状态 published，审核记录 `cmsrev_mwzwzsd5srheyc7k`，`publish_at` 2026-11-28T04:32:58.457Z（任务书给定；线上 JSON-LD `datePublished: 2026-11-28` 与之吻合，页面可见日期 `2026-11-28`）。
- 复验方法：curl 抓取 + HTML 分析（脚本 `/tmp/top5-online-verify.py`），可见文本口径为剥离 `<script>/<style>/注释` 后再查禁词；原始 HTML 命中另行报告。**本轮子代理无 live browser，故未做视口/点击/截图类核查（见 §12.9），未擅自改平台数据、未重跑迁移、未动 D1 文章内容。**
- 机器可读全量结果：`docs/previews/top5-casinos/online-verify-20261128.json`（新增）。

### 12.1 逐项结果

| # | 项 | 结果 | 证据 |
|---|---|---|---|
| 1 | 九语言文章页全 200 | ✅ 通过 9/9 | zh-CN、zh-TW、en、ko、ja、ar、th、es、fr 全部 200；每语言 H1 唯一（zh-CN H1 `2026年亚洲五大在线赌场：品牌实力、体育赞助与市场评测`）；ar `dir=rtl`；正文与稿件抽查逐字一致（zh-CN 导语首句与 FUN88 中段句子均在可见文本中命中） |
| 2 | 可见文本禁词 0 | ✅ 通过 9/9 | 九语言等价词表（沿用 §11.2）在可见文本中 0 命中；FAQ 词 0 命中。注：原始 HTML 在 zh-CN/zh-TW/ko/ja/th 有少量命中，定位均为全站 i18n 词典串在 RSC/script 载荷内（如 `rewardPending:"待核实"`、`pendingBlock:"待确认"`、`pendingBlock:"확인 대기 중"`），非文章可见文本——与 §11.8 的已知 artifact 同类，不属内容泄露 |
| 3 | JSON-LD 恰 2 段 + Canonical/hreflang | ✅ 通过 9/9 | 每语言恰 2 段 `Article` + `BreadcrumbList`，无 FAQPage；canonical 为 `https://jb8-ai.tronglanh39.workers.dev/<locale>/articles/...`；hreflang 9 条/语言（9 语言全集；初测 0 条是正则大小写问题——实际属性为驼峰 `hrefLang`，已纠正重计）。sitemap 含专题 90 次（9 URL × 10，同本地验收） |
| 4 | 5 张赞助图全部加载 | ✅ 通过（HTTP 层） | m88/bk8/fun88/pinnacle/mk 站内图直访全部 200，Content-Type 与字节数与仓库文件逐字节一致（310862/73848/175971/48393/74966）；SSR HTML 中每图位于对应品牌节内（节标题之后、下一节之前），MK 无官网链接（禁用态口径与本地一致）；封面 `cover.svg` 200。浏览器渲染 naturalWidth/懒加载后可视未测（见 §12.9） |
| 5 | 封面下 5 品牌标签可点跳转 | ⚠️ SSR 通过，点击未验证 | 九语言 SSR HTML 中 5 个锚点齐全：`#brand-m88/#brand-bk8/#brand-fun88/#brand-pinnacle/#brand-mk`，文案双语（平博888 (Pinnacle888)、MK体育 (MK Sports)）；品牌节 `id="brand-*"` 全部存在。真实点击跳转须浏览器验证，未做 |
| 6 | 首页资讯精选卡片排首位 | ✅ 通过 | `/zh-CN` 首页 200；资讯精选区第一张卡片即专题（首个 `/articles/` 链接就是该 slug），标 `JB8.ai 专题 · Casino Review`，标题为 CMS H1，日期 `2026/11/28` |
| 7 | 广告位 A–E 与弹窗返回专题活动 | ⚠️ 部分通过（见备注） | A–E 在 zh-CN/en/ar 抽查下全部返回 TOP5 专题活动（`camp-top5-{a..e}-{locale}`，priority 20 压过测试活动 priority 10——§9 第 2 项阻塞在投放层已消除）。弹窗 zh-CN（PC/H5）返回专题弹窗：`id='popup'`、`position=center`、`delay_seconds=5`、`trigger=delay`——§9 第 1 项阻塞（种子弹窗 id 错误）在**线上 zh-CN 已消除**。**但是**：`/en`、`/ja`、`/zh-TW` 的弹窗仍返回测试弹窗 `Test Popup Ad (TEST)`（`id='popup'` locale en 行仍启用，作回退）。即非中文用户仍会看到测试弹窗，须由广告/部署轮决定是否停用 en 测试弹窗行或补齐 9 语言专题弹窗。弹窗 5 秒真实弹出与每天 1 次频控未做真实点击验证（仅接口 + 代码层：`lib/popup.ts` 实现频控），也未触发真实曝光事件（未写线上 D1） |
| 8 | 顶栏按钮可用 | ⚠️ SSR 存在，点击未验证 | 文章页 SSR HTML 含登录链接（`/zh-CN/login`）、铃铛/语言/菜单相关标记；PC/H5 真实点击（汉堡开导航、国旗开 9 语言菜单、登录跳转、铃铛未登录跳登录）须浏览器验证，未做。本轮未用 `next dev`，不存在 HMR 未水合误判问题 |
| 9 | 首页 Partners 副标题 43 家 | ✅ 通过 | `/zh-CN` 首页可见文本为 `JB8 Web3 Partners 43 家合作平台，点击查看详情`；`44 家` 0 命中。线上 BK8 已下架与计数一致，无需改平台数据 |

### 12.2 补充观察（非阻塞）

1. 广告/弹窗的 `target_url` 为 `https://jb8.ai/<locale>/articles/...`（种子文件既定值，非 workers.dev 域名）。按种子设计属预期；jb8.ai 域名是否已解析上线不在本轮核查范围，提请协调人确认点击落点。
2. 新版本号 `36338d02-fe97-4107-8868-bfee15fbc95e` **未独立确认**：站点无版本接口/响应头；`wrangler deployments list` 需 `CLOUDFLARE_API_TOKEN`，本子代理无此凭证。线上内容（改写版正文、2026-11-28 发布日期、TOP5 广告/弹窗投放）与新构建一致，可作旁证，不能替代部署记录。
3. 旧 §11.8 第 3 项（本地 Partners 仍显示 44 家）在线上已不存在；本地库 BK8 行状态问题仍属本地环境，不影响线上结论。

### 12.3 截图清单（本轮未重拍，见 §12.9）

- 任务书要求的 16 张线上实拍（文章 zh/en/ar PC+H5 含全页长图、首页 zh PC+H5 含全页长图）**本轮未产出**：`docs/previews/top5-casinos/` 内现有 16 张 PNG 仍为 §11 改写版**本地**重拍（2026-11-28 03:52–03:53），未被覆盖，未冒充线上截图。
- 同理 `checks.json`、`image-checks-9lang.json`、`verify-9lang.json`、`integration-checks.json` 四份浏览器口径 JSON **未覆盖改写**——其字段（溢出、JS 错误、naturalWidth、点击）无浏览器无法重测，覆写即造假。新增 `online-verify-20261128.json` 为本轮 HTTP 层实测的完整记录。

### 12.4 未验证项

- 真机 H5（仅 HTTP 抓取，无视口渲染）；PC/H5 真实点击（封面 5 芯片跳转、顶栏四按钮、目录锚点、官网外链、返回顶部）；弹窗 5 秒真实弹出、关闭行为与每天 1 次频控；登录后铃铛面板；图片浏览器渲染（naturalWidth/懒加载可视）；线上截图 16 张与四份浏览器 JSON 的重拍/重跑。
- 版本号独立确认（见 §12.2 第 2 条）；广告点击落点 jb8.ai 域名的可达性。

### 12.5 未解决阻塞

- **弹窗非中文语言仍为测试广告**（§12.1 第 7 项）：en 行测试弹窗启用中，ja/zh-TW 等回退到它。是否停用/替换，由协调人决策——本轮未动线上 D1。
- **截图与浏览器点击复验待有浏览器能力的代理接手**：需按 §12.3 清单重拍 16 张并重跑四份 JSON，覆盖同名文件后本节可追加补记。

---

## 13. 补漏修复验收（删除 visual 模块死数据＋重新部署，2026-11-28 12:56–13:05 CST，HTTP 层实测，未用浏览器）

> 编号说明：任务书称“在 §11 之后追加 §12 补漏节”，但 §12（部署验收）已由上一轮写入，故本节顺延为 §13，内容即任务书所指的补漏节。

- 任务：删除每家 tagline/visual/highlight 与 `TOP5_FAQ`、`TOP5_COMPARE` 死数据及 `Top5CasinosArticle.tsx` 的 `BrandVisual` 渲染，重新部署并线上复验。CMS 文章内容、广告种子、弹窗数据、平台数据、迁移文件均未动；未重新入库。
- 线上地址：`https://jb8-ai.tronglanh39.workers.dev`；slug `top-5-asian-online-casinos-2026`。
- 复验方法：curl 抓取线上 HTML + 可见文本分析（脚本 `/tmp/online-verify/verify.py`，九语言原始 HTML 存 `/tmp/online-verify/<locale>.html`）；可见文本口径为剥离 `<script>/<style>` 后再查禁词；visual 字样同时 grep 原始 HTML 与可见文本。**本子代理无 live browser，未做视口/点击/截图类核查。**
- 机器可读全量结果：`docs/previews/top5-casinos/online-verify-gapfix-20261128.json`（新增）。

### 13.1 删除内容（代码组执行，本轮核对）

| 位置 | 删除内容 |
|---|---|
| `lib/top5-casinos.ts`（1090 → 944 行） | 五家 `tagline`、`visual`（timeline/spotlight/legacy/principles/kit）、`highlight` 数组；`TOP5_FAQ`；`TOP5_COMPARE` |
| `components/Top5CasinosArticle.tsx`（377 → 301 行） | `BrandVisual` 组件及每家章节内的渲染调用 |
| 核对 | 当前两文件 grep `BrandVisual` / `tagline` / `TOP5_FAQ` / `TOP5_COMPARE` 均为 0 命中 |

### 13.2 构建 / 测试结果（构建验证组结论，本轮未重跑）

- `tsc` 0 错误；`cf:build` 98/98；Vitest 899/899（0 失败）；本地生产预览（8787 端口）九语言文章页逐项全过（200、visual 文本 0、5 图、5 锚点、禁词 0、JSON-LD 恰 2 段、均渲染自 CMS）。

### 13.3 部署前备份与远程 BK8 核实

| 项 | 结果 |
|---|---|
| 线上 D1 导出 | `~/workspace/jb8-ai-backups/d1-jb8-ai-20261128-1258.sql`，3,337,712 字节（`wrangler d1 export jb8-ai --remote`，经 `scripts/cf-run.py`） |
| 代码快照 | `~/workspace/jb8-ai-backups/jb8-ai-code-20261128-1258.tar.gz`，32,299,158 字节，1240 个文件（排除 node_modules / .open-next / .git / .wrangler / test-results / .next；首版误含 node_modules 达 288MB，已删除重打） |
| 远程 BK8 状态（只查不改） | `platforms` 行 slug `bk8`：`active=0`，`deleted_at=2026-11-27 21:46:07`——线上 migration-037 已应用，BK8 已下线，无需改动。远程 `active=1` 总数 51（含 Fun Web 等全站平台）；Web3 App 计数 43 见 health |
| 本地“44 家” | 本地 D1 陈旧（BK8 行仍 `active=1`，migration-037 未应用到本地库），非代码问题；线上不受影响 |

### 13.4 部署

- 部署方式：`python3 ~/workspace/custom-connectors/custom.cloudflare/bin/deploy.py`（`npm run cf:deploy`），2026-11-28 约 13:02 CST 完成，exit 0。
- **新版本号：`ef31dbd9-00dd-422b-9730-8c269974ed1f`**（wrangler 输出 `Current Version ID`）。
- `/api/health`：`{"ok":true,"chains":21,"platforms":43,"locales":9}`，HTTP 200，与预期一致。

### 13.5 线上复验逐项结果

| # | 项 | 结果 | 证据 |
|---|---|---|---|
| 1 | 九语言文章页全 200 | ✅ 通过 9/9 | zh-CN、zh-TW、en、ko、ja、ar、th、es、fr 全部 HTTP 200（curl 直取；首轮 urllib 因分块传输 IncompleteRead 失败，改 curl 后全部成功） |
| 2 | 可见文本禁词 0 | ✅ 通过 9/9 | 九语言禁词表（zh 待核实/未核实/来源冲突/未获证实及繁体，en to be verified/unverified/source conflict/not yet verified/unconfirmed/pending verification，ko/ja/ar/th/es/fr 等价词，共 40 词）在剥离 script/style 后的可见文本中 0 命中。注：原始 HTML 在 zh-CN、zh-TW 各有 1 处命中，均为全站 i18n 词典串在 `<script>` 载荷内（`"rewardPending":"待核实"`，奖励状态文案，非文章可见文本），见 §13.6 |
| 3 | visual 模块字样线上 0 命中 | ✅ 通过 9/9 | 直接 grep 线上页面原始 HTML＋可见文本：M88 tagline 整句“近二十年赞助积淀的亚洲老牌之选：豪门球衣与西甲赛场都曾留下它的名字”、BK8 tagline 整句及 spotlight meta（“车队官方证实”“BWF 官方公告”“均已结束”）、FUN88 legacy 网格值“2012–2024（12 年）”“2017–2025（8 年）”及 meta“现代足球赞助史上最长久合作之一”、平博 principles（“主流博彩公司首家”“100 万笔”“首笔电竞投注”）、MK kit meta（“球衣赞助名义”“俱乐部级，非联赛级”）、M88 时间线标题“2006–2010”、英文 tagline 五句，九语言页面**全部 0 命中**。对照：被删旧数据取自 12:25 代码备份 `jb8-ai-code-20261128-1225.tar.gz` 内 `lib/top5-casinos.ts`；正文合法事实句未作断言（如正文“从 2012 年走到 2024 年”“第一笔电竞投注”“一百万笔”与 visual 字样格式不同，不在 grep 之列） |
| 4 | 5 张赞助图逐个 200 | ✅ 通过 5/5 | `/articles/top5-casinos-2026/m88-sponsorship.png`、bk8/fun88/pinnacle/mk-sponsorship.jpg 逐个 curl 均为 200；SSR HTML 内五图齐全（另含 cover.svg） |
| 5 | 封面 5 标签锚点齐全 | ✅ 通过 9/9 | 九语言 SSR HTML 均含 `#brand-m88`、`#brand-bk8`、`#brand-fun88`、`#brand-pinnacle`、`#brand-mk` 五个 href 及对应品牌节 id。真实点击跳转未验证（见 §13.7） |
| 6 | 首页资讯精选卡片排首位、Partners 副标题“43 家” | ✅ 通过 | `/zh-CN` 首页 200；首个 `/articles/` 链接即专题 slug（`/zh-CN/articles/top-5-asian-online-casinos-2026`）；可见文本含“43 家”，“44 家”0 命中 |
| 7 | JSON-LD 恰 2 段（无 FAQPage） | ✅ 通过 9/9 | 每语言真实 `<script type="application/ld+json">` 标签恰 2 个，类型 `Article` + `BreadcrumbList`；`FAQPage` 0 命中。注：原始字符串 `application/ld+json` 出现 4 次，多出的 2 次是 RSC flight 载荷内的转义复本，不是真实 JSON-LD 块（见 §13.6） |

### 13.6 补充观察（非阻塞）

1. JSON-LD 计数口径： naive 字符串计数会得 4（含 RSC 载荷复本）；以真实 script 标签计为 2，与 §11/§12 结论一致。
2. 原始 HTML 禁词命中（§13.5 第 2 项注）：zh-CN、zh-TW 各 1 处 `"rewardPending":"待核实"`，位于全站 i18n 词典的 script 载荷内，是奖励状态的通用文案键，非文章内容、页面上不渲染。与 §12.2 同类 artifact；如用户要求原始 HTML 零字样，需另立轮次改 locale 词典（改动面超出本轮“不改代码”范围，本轮未动）。
3. 本地预览“44 家”与线上“43 家”不一致的原因已确认是本地 D1 陈旧（§13.3），线上 health 与首页均为 43。

### 13.7 未验证项（本轮范围外，如实列出）

- 真实浏览器点击（封面 5 芯片跳转、顶栏登录/汉堡/语言/铃铛、目录锚点、官网外链）；真机 H5 视口渲染；线上截图重拍（`docs/previews/top5-casinos/` 内 16 张 PNG 仍为 §11 本地重拍，未覆盖）；四份浏览器口径 JSON 未重跑。
- 弹窗 5 秒真实弹出与每天 1 次频控；登录后铃铛面板；图片浏览器渲染（naturalWidth/懒加载可视）。
- 遗留未决（沿用 §12.5）：非中文语言弹窗仍为测试广告（en 行启用）；`deploy@jb8.ai` 账号去留；广告 `target_url` 的 `https://jb8.ai` 域名可达性。
