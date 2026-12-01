# JB8.ai 俄罗斯语言适配（ru）设计文档

- 日期：2026-11-30
- 状态：设计轮（审计 + 设计 + 词典草稿），未实施
- 目标：在现有九语言（zh-CN / zh-TW / en / ko / ja / ar / th / es / fr）基础上，把俄语（ru）做成全站第十个语言
- 关键事实：俄语 LTR（不用 RTL）；西里尔字母；浏览器语言判定只按浏览器（不用 IP）；`ru` 目前在代码库中出现 0 次，是干净的新增

## 1. 审计结论总览

- 词典：`locales/*.json` 每语言 564 个叶子 key、27 个 section，九语言 key 集完全一致。ru 词典 = 同样 564 key。
- 语言清单是单点源头：`lib/i18n.ts` 的 `LOCALES` 数组。路由校验、字典加载、hreflang、sitemap、`/api/health`、后台语言设置默认值多处直接或间接引用它，改一处、处处跟随——但有 6 处例外需要手动改（见 §2.2）。
- 内容翻译全部是"行"（D1 每语言一行），无 locale CHECK 约束，加 ru 不需要 migration，只需新增数据行；回退链已存在（缺 ru 行时回退 en，见 §4）。
- 已知遗留（与 ru 无关、不在本轮修）：根布局 `<html lang="zh-CN">` 写死（`app/layout.tsx`，DocumentLocale 客户端同步修正）；Geist 字体只加载 `latin` 子集（见 §3.4）。

## 2. 审计清单：加 ru 要改的所有位置

### 2.1 改 `LOCALES` 即自动生效（无需另动）

| 位置 | 现状 | ru 生效方式 |
|---|---|---|
| `lib/i18n.ts` `LOCALES` | 9 语言数组（唯一源头） | 追加 `"ru"` |
| `app/[locale]/layout.tsx` | 用 `LOCALES` 校验 locale，非法重定向 `/zh-CN`；`dir` 仅 ar 为 rtl，其余 ltr | ru 自动通过校验、自动 ltr；`DocumentLocale` 自动同步 `lang="ru"` |
| `app/page.tsx`（根路径） | Cookie → `detectLocaleFromAcceptLanguage` → `enabled_locales` 检查 → fallback | 需 `localeFromBrowserLanguage` 加 ru 映射（§2.2 第 1 行）后自动生效 |
| `lib/seo.ts` `pageAlternates` | 遍历 `LOCALES` 生成 hreflang（P0-1 刚改） | 自动出第 10 条 hreflang；x-default 仍为 /en |
| `app/sitemap.ts` | 遍历 `LOCALES` 生成各语言 URL + alternates | 自动收录 /ru/*（注：sitemap 目前只含 1 篇专题文章 slug 与平台页，/articles 索引缺失是既有缺口，不在本轮修） |
| `app/api/health/route.ts` | `locales: LOCALES.length` | 自动 9→10 |
| `lib/top5-casinos.ts` `top5Hreflang` | 遍历 `LOCALES` | 自动出 ru |
| `app/admin/content/page.tsx` `DEFAULT_LANG` | `enabled_locales: [...LOCALES]` | 自动含 ru |
| `tests/a-group-i18n.test.ts` | 遍历 `LOCALES` 校验字典 | 自动覆盖 ru（key 缺失即失败，天然验收） |
| `lib/translate.ts` 之外各处 `isLocale()` 校验 | 以 `LOCALES` 为准 | 自动认 ru |

### 2.2 必须手动改的位置（LOCALES 覆盖不到）

| # | 文件 | 改动 |
|---|---|---|
| 1 | `lib/i18n.ts` `localeFromBrowserLanguage` | 加 `if (primary === "ru") return "ru";`。ru-RU / ru-UA / ru-BY / ru-KZ 均以 primary `ru` 命中 |
| 2 | `components/Header.tsx` `LANGUAGES` | 加 `{ code: "ru", label: "Русский" }`。切换器本身已保留当前路径 + 查询串（P1 L-4 改下拉时一并带上，见 §6） |
| 3 | `components/FlagIcon.tsx` `FLAG_FILE` + 新文件 `public/flags/ru.svg` | 加 `ru: "ru"`；新画俄罗斯三色旗（白/蓝/红横三条），40×40 方形画布、与 `gb.svg` 同风格、aria-label "俄罗斯国旗"。注意：无此文件时 `FlagIcon` 回退显示英国旗，必须随同上线 |
| 4 | `lib/site-config.ts` `DEFAULT_LANGUAGE_SETTINGS.enabled_locales` | 追加 `"ru"`（`ALL_LOCALES` 由此派生；`parseLanguageSettings` 按它校验后台存值） |
| 5 | `lib/translate.ts` `SUPPORTED_TRANSLATION_LOCALES` | 追加 `"ru"`（MyMemory 支持 ru；实施轮实测 langpair `zh-CN\|ru` 写法） |
| 6 | `lib/fun-web-subcategories.ts` `FUN_WEB_LOCALES` | 追加 `"ru"`（独立于 `LOCALES` 的自有清单；缺 ru 行时 `missingLocales` 会标出） |
| 7 | `lib/chains/notes-i18n.ts` `NoteLocale` + `noteLocale()` | 可选：加 `"ru"` 并补译文；不加则 ru 自动回退 en（技术笔记，en 可接受）。建议一期不译、二期再议 |
| 8 | 后台硬编码语言选项（7 处） | 各加 `["ru", "Русский"]`：`app/admin/platforms/page.tsx:714-716`、`app/admin/articles/keywords/page.tsx:69,77`、`app/admin/articles/page.tsx:110`、`app/admin/community/page.tsx:83-90`、`app/admin/popup/page.tsx:188`、`app/admin/tags/page.tsx:26-38`、`app/admin/traffic/page.tsx:32` |

### 2.3 `Record<Locale, …>` 类型强制补 ru 的位置（漏了编译即报错，天然防漏）

| 文件 | 内容 | 体量 |
|---|---|---|
| `lib/rewards.ts` `DEFAULT_DISCLAIMERS` | 奖励免责小字（"具体优惠信息以官方网站为准。"的 ru 版） | 1 条 |
| `lib/error-strings.ts` `ERROR_STRINGS` | 通用错误文案 | 1 组（key 数见词典草稿报告） |
| `lib/auth-errors.ts` `AUTH_ERROR_MESSAGES` | 登录/注册错误（约 12 个错误码） | 约 12 条 |
| `lib/review-errors.ts` `REVIEW_ERROR_MESSAGES` | 评论错误 | 1 组 |
| `lib/legal-content.ts` `LEGAL_CONTENT` + `LEGAL_OTHER_PAGES` | 7 篇法律页全文 | 大（见 §4.3，须专业翻译，勿机翻直上） |
| `lib/top5-casinos.ts` `TOP5_UI` / `TOP5_SEO` / `TOP5_SUBTITLES` | 专题文章 UI 文案与 SEO（`Record<string,…>`，类型不强制，须手动加） | UI 19 key；SEO 标题/描述/关键词各 1 组 |

### 2.4 回退链（ru 缺内容时发生什么——已验证的现有行为）

| 层 | 规则 | ru 表现 |
|---|---|---|
| 界面词典 `getDictionary` | 非中文语言缺 key 回退 en | ru.json 缺 key 显示英文，永不漏中文 |
| 平台描述 `localizePlatformDescription` | D1 已发布翻译行 > 内置多语言表 > 英文 > 中文原文 | 无 ru 行时显示英文描述 |
| 平台奖励 | 缺 ru 行时 `translation_status='fallback_en'` 并标注 | 前台显示英文奖励 + 回退标注 |
| 文章 `getPublishedTranslation` | 回退链 `[locale, "zh-CN", "en"]` | **问题：ru 缺翻译时会先回退 zh-CN（中文）再回退 en**，俄语用户可能看到中文文章。建议实施时把非中文语言的回退链改为 `[locale, "en"]`（见 §8 决定项 1） |
| 站内文案 `siteTextFallbackLocales` | 非中文语言 `[locale, "en"]` | ru 正常回退 en，无中文泄露 |
| 专题文章 `top5Seo` / `getTop5MockContent` | 缺语言时回退 en | ru 缺稿时显示英文专题 |
| 社区帖子 | UGC 无翻译、无 lang 字段（P1 L-2 待做） | 俄语用户看到原文帖子；与语言无关 |

### 2.5 测试（加 ru 必须同步改的断言）

- `tests/jb8.test.ts:83`：`LOCALES` 精确等于 9 语言数组——改成 10 语言。
- 按"每语言 9 行"断言的测试（加 ru 行后变 10 行，需参数化为 `LOCALES.length` 或改期望）：`tests/f-group-round2.test.ts:541,596`、`tests/fun-web.test.ts:224,282,284`、`tests/i-group-rewards-completion.test.ts:136,138`、`tests/i18n-a-platform.test.ts:215`、`tests/tags.test.ts:104`、`tests/top5-real-import.test.ts:96,245`、`tests/casino-rebate-cleanup-20261128.test.ts:540`。注意：这些断言多数是种子数据行数，实施轮决定是"种子补 ru 行并改期望为 10"还是"保持 9 行种子、ru 行另行导入"，见 §8 决定项 2。
- `tests/a-group-i18n.test.ts` 与 `tests/jb8.test.ts:87` 遍历 `LOCALES`——自动覆盖 ru。

### 2.6 日期数字格式（ru-RU，Intl 原生支持，无需手写）

- 日期：`toLocaleDateString("ru-RU")` → `30.11.2026`（日.月.年）；时间 `toLocaleString("ru-RU")` → `30.11.2026, 04:46:45`。
- 数字：`toLocaleString("ru-RU")` 千分位为空格（不换行空格 U+00A0），小数点为逗号：`1 234 567,89`。
- 大部分页面已用 `toLocaleString(locale)` / `toLocaleDateString(locale)`（`lib/rewards.ts:130` 用 `Intl.DateTimeFormat(locale, { timeZone: "UTC" })`），ru 自动正确。
- 例外（P1 L-3 范围，ru 会放大问题）：社区 4 处把语言写死成 `en ? "en-US" : "zh-CN"` 三元——`app/[locale]/community/[id]/page.tsx:128`、`app/[locale]/community/_components/CommentSection.tsx:88`、`app/[locale]/community/mine/page.tsx:133,157`、`app/[locale]/community/page.tsx:286`。ru 用户在这些位置会看到中文格式日期。实施时改为直接传 `locale`（与 L-3 同一批改，不另起）。
- 浏览器时间显示时区：L-3 正在定（默认 UTC、可切换），ru 不另定。

## 3. ru 接入方案

### 3.1 代码改动清单（按 §2.2 + §2.3，约 15 个文件 + 2 个新文件）

1. `lib/i18n.ts`：`LOCALES` 加 `"ru"`（放 `fr` 之后、`ar` 之前或末尾——建议顺序 zh-CN, en, ja, ko, zh-TW, th, es, fr, ar, ru，保持现有顺序只追加末尾，避免无谓 diff）；`localeFromBrowserLanguage` 加 ru 映射；文件头注释"9 种语言"改为 10 种。
2. `components/Header.tsx` `LANGUAGES` 加 ru（与 P1 L-4 下拉改造同一批，避免两次改切换器）。
3. `components/FlagIcon.tsx` + 新建 `public/flags/ru.svg`。
4. `lib/site-config.ts` 默认 `enabled_locales` 加 ru。
5. `lib/translate.ts` 加 ru。
6. `lib/fun-web-subcategories.ts` 加 ru。
7. `lib/rewards.ts` `DEFAULT_DISCLAIMERS` 加 ru。
8. `lib/error-strings.ts`、`lib/auth-errors.ts`、`lib/review-errors.ts` 各加 ru（词典草稿见 `docs/drafts/ru-locale/ru-code-snippets.md`）。
9. `lib/top5-casinos.ts` `TOP5_UI` / `TOP5_SEO` / `TOP5_SUBTITLES` 加 ru；`top5Hreflang` 自动。
10. `lib/legal-content.ts` 加 ru（7 篇法律页，见 §4.3——建议二期专业翻译，一期先以 en 回退，不硬上机翻）。
11. 7 处后台语言选项加 ru（§2.2 第 8 行）。
12. `lib/detail-sections.ts` 模板：`Partial` 可缺省，ru 缺时回退已有语言——一期不译，二期随内容走。
13. `lib/chains/notes-i18n.ts`：一期不译（回退 en），二期再议。
14. 测试：`tests/jb8.test.ts:83` 改 10 语言；§2.5 的行数断言按决定项 2 处理。
15. 注释与文案：全库"九语言 / 9 种语言"字样改为"十语言 / 10 种"（`lib/i18n.ts`、`lib/seo.ts`、`app/sitemap.ts`、`lib/translate.ts`、`app/layout.tsx` 的 description 等，grep "九"核对）。

### 3.2 上线必需的数据动作（不改表结构，只写行）

- `locales/ru.json` 上线（词典草稿 `docs/drafts/ru-locale/ru.json`，待人工审校后移入 `locales/`）。
- **关键操作点**：生产 D1 的 `system_settings.language_settings` 行可能已存了不含 ru 的 `enabled_locales`——`parseLanguageSettings` 以存值优先，代码默认值改了也不会自动把 ru 放进切换器。上线时必须同步更新该行（把 `"ru"` 加进 `enabled_locales`），或由管理员在 `/admin/content` 语言设置里重保存一次。否则代码上了、切换器里仍无俄语。
- 部署后验证：`/ru` 首页 200、`/api/health` 的 `locales` 为 10、sitemap 含 /ru/*、hreflang 10 条、切换器第十个入口可用、浏览器 `ru-RU` 自动进 /ru、Cookie `jb8-locale=ru` 优先。

### 3.3 俄语判定细节

- `Accept-Language: ru-RU,ru;q=0.9,en;q=0.8` → primary `ru` → `/ru`。
- `ru-UA` / `ru-BY` / `ru-KZ` 同样 primary `ru` → `/ru`（与 zh-TW/zh-HK/zh-MO → zh-TW 的口径一致）。
- 判定优先级不变：Cookie 手动选择 > 浏览器语言 > 默认/回退（en）；不用 IP。
- `isLocale("ru")` 在 `LOCALES` 更新后自动为真；非法 locale（如 `/vi`）仍重定向 `/zh-CN`。

### 3.4 字体与渲染（西里尔字母）

- 现状：`app/layout.tsx` 用 Geist，`subsets: ["latin"]`；body 字体栈为 `var(--font-geist-sans), Arial, Helvetica, sans-serif`。Geist 的 latin 子集不含西里尔字形，俄语会回退到 Arial/系统字体渲染——能正常显示，但与拉丁文不是同一字体观感。
- 方案：`subsets` 加 `"cyrillic"`（Geist 支持该子集，需实施轮实测构建通过；字体文件体积会增大，属可接受范围）。如构建或体积有问题，退路是保持 latin、接受系统字体回退（Arial 的西里尔覆盖完整，显示无问题）。
- ru 为 LTR：`dir="ltr"`、`DocumentLocale`、`rtl.css` 均无需改动；`isRtlLocale` 只认 ar，不变。

## 4. 内容范围方案：平台 / 奖励 / 文章 / 社区

内容翻译全部是 D1 行（无 CHECK 约束、无 migration），"行数 = 实体数 × 1"。本地库实测行数（2026-11-30，本地 D1 只读查询）：

| 内容 | 现有行数（9 语言合计） | ru 新增行数（估算） |
|---|---|---|
| 平台描述 `platform_translations` | 368 行（约 41 家有翻译行） | 约 41–51 行（在营 51 家） |
| 平台奖励 `platform_rewards` | 325 行 | 约 51 行（在营平台各 1 行 badge/body；部分平台多行） |
| 文章翻译 `cms_article_translations` | 17 行（9 篇文章） | 9 行起（每篇 1 行 ru 翻译；专题文章约 3,400 字量级） |
| 标签 `tags` | 16 个标签 | 16 行（每标签 1 个 ru 名） |
| 趣站子分类翻译 | 4 个子分类 | 4 行 |
| 弹窗 `popup_ad` | 10 行 | 1 行（专题弹窗 ru 行；测试弹窗不动） |
| 广告创意 `ad_creatives` | 15 行 | 每投放活动 1 行 ru 创意（专题活动 1 行起） |
| 法律页 `legal-content.ts` | 7 篇（代码内，非 D1） | 7 篇全文（见 §4.3） |
| 站内文案 `site_texts` | 0 行（空库，SEO 文案走词典） | 0 行起（ru SEO 走 `locales/ru.json` 的 `seo` 组） |

### 方案 (a) 全量翻译后上线

- 内容：界面词典 564 key + 平台描述/奖励全量 + 文章全量（含专题）+ 标签/子分类/弹窗/广告创意 + 法律页 7 篇。
- 工作量：界面约 564 条（已起草，待审校）；平台描述约 51 篇 × 60–100 词；奖励约 51 组；文章 9 篇（含专题长文 3,400 字 + 3 篇待批新专题各约 3,100–3,400 字，如同步翻俄语再加 3 篇）；法律 7 篇（长文，需专业译者）；标签/弹窗/广告少量。
- 优点：俄语用户全程无英文/中文残留；SEO 上 ru 页面内容完整。
- 缺点：上线最慢；法律页机翻风险高；3 篇新专题尚未定稿，翻了可能返工。

### 方案 (b) 回退上线（推荐）

- 内容：界面词典全量（审校后）+ 平台/奖励/文章缺 ru 行时按现有回退链显示英文，并在有回退标注的位置标注（如奖励的 `fallback_en`、平台的 `nameFallback` 模式）；法律页一期回退 en；弹窗/广告创意一期可先不上 ru 行（ru 用户不弹俄语弹窗、看到英文广告位，或按 popup 回退链走 en 行——实施轮确认 popup 的 en 回退行为）。
- 工作量：界面词典审校为主；内容翻译按批次后续补（平台描述 → 奖励 → 文章 → 标签 → 法律）。
- 优点：最快上线；不阻塞 P0/P1；回退链已验证（en 兜底不漏中文——除文章回退链的 zh-CN 问题，见 §2.4，需先修）。
- 缺点：初期 ru 页有英文内容；SEO 上 ru 文章页内容与 en 重复度高（canonical/hreflang 仍正确指向 /ru，不会判错语言，但内容重复可能影响排名）。

### 建议

- 选 (b) 上线、(a) 分批补：第一批界面词典（已起草）→ 第二批平台描述 + 奖励 → 第三批文章（专题先翻）→ 第四批标签/子分类/弹窗/广告 → 第五批法律页（专业翻译）。
- 文章回退链先修（§2.4）：非中文语言回退 `[locale, "en"]`，不经过 zh-CN。
- 社区 UGC 不翻译（与语言无关）；P1 L-2 的帖子 `lang` 字段上线后，ru 用户可按语言过滤帖子。

## 5. 与正在跑的各轮的衔接

| 在跑的轮 | 衔接点 / 冲突点 |
|---|---|
| P0-1 canonical/hreflang（主聊天 P0 轮，2026-11-30） | `pageAlternates` 已改为遍历 `LOCALES`，ru 接入后自动出第 10 条 hreflang。ru 实施必须以 P0-1 落地后的 `lib/seo.ts` 为基线，不要在 P0 轮改动期间另起一套 canonical |
| P1 L-4 语言切换器改下拉（15 项优化清单） | L-4 把"只有国旗图标"改成"带语言名的下拉"。ru 入口应与 L-4 同一批进切换器（`LANGUAGES` 加一行即可），避免两次改切换器；L-4 的逐页回归须把 /ru 加进去 |
| P1 L-1/L-3 语言混杂与日期格式 | ru 会放大 L-1（中英混杂）与 L-3（社区 4 处写死 `en ? en-US : zh-CN`，见 §2.6）；ru 实施前或同时修掉这 4 处，否则 ru 页仍有中文日期 |
| P1 L-2 帖子 lang 字段 | ru 社区体验依赖它（按语言过滤）；不是 ru 上线的前置条件，但应排在 ru 上线后不久 |
| SEO 竞品情报系统（设计轮，2026-11-30） | 用户 04:45 已定：俄语市场为二期扩展、重点监控 Yandex；一期九语言矩阵不含俄语。**本站 ru 语言适配与 Yandex 监控是两条线**：前者是站内第十语言（本设计），后者是二期 SEO 监控（俄语关键词排名）。两边不要互相等；Yandex 数据源核实（XML API 付费等）由 SEO 设计轮负责 |
| 三篇 Top-5 新专题（主稿待批） | 如文章翻俄语，三篇新专题的 ru 版应在中文主稿定稿后再翻，避免返工；专题图片与 SEO 字段与语言无关，可复用 |
| SEO 管理后台 /admin/seo（另一聊天 Phase A） | ru 的 hreflang/sitemap 检查应进 SEO 后台的检查项（M6 前台接入、M12 之类），由 SEO Phase A 在设计里留口子，不另起 |

## 6. 分期实施计划

- 第一期（代码 + 界面）：§3.1 全部代码改动 + `locales/ru.json`（审校后）+ `public/flags/ru.svg` + 存储的 `language_settings` 行补 ru + 文章回退链修正 + 测试更新。验收：/ru 全站可访问、切换器可用、health 为 10、sitemap/hreflang 含 ru、浏览器 ru 自动跳转、九语言回归 + ru 回归。
- 第二期（内容一批）：平台描述 + 奖励 ru 行（可用 MyMemory 打底 + 人工审校，或直接人工翻译；奖励数字以联盟站口径，免责小字用 `DEFAULT_DISCLAIMERS` 的 ru 版）。
- 第三期（内容二批）：文章 ru 翻译（专题优先；3 篇新专题等中文定稿后）；标签/子分类/弹窗/广告创意 ru 行。
- 第四期（内容三批 + SEO）：法律页 7 篇专业翻译；Yandex 俄语监控（SEO 情报系统二期）。

## 7. 待用户决定的事项

1. **文章回退规则**：ru 缺翻译时回退 en 还是按现有链先回 zh-CN 再回 en？建议改成非中文语言一律 `[locale, "en"]`（不经过中文）。
2. **内容方案**：(a) 全量翻译后上线，还是 (b) 回退上线、分批补？建议 (b)。
3. **文章是否翻俄语**：已上线专题 + 3 篇待批新专题是否进 ru 翻译、排第几批？
4. **法律页**：7 篇法律页是否专业翻译（推荐）、还是暂回退 en？
5. **实施排期**：ru 第一期插在 P0/P1 之后、还是与 P1 L-4 同批？建议与 L-4 同批（切换器只改一次）。
6. **词典审校**：564 key 的 ru 草稿由谁人工审校（需懂俄语者）；未审校不上线。
7. **Yandex 监控**：二期是否与 ru 上线挂钩，还是独立排期（建议独立）。

## 8. 验收标准（实施轮用）

- `/ru`、`/ru/apps`、`/ru/community`、`/ru/platform/<任一 slug>`、`/ru/articles/top-5-asian-online-casinos-2026` 全部 200，无中文残留（除品牌名与 UGC）。
- `/api/health` 返回 `locales: 10`；sitemap 含 /ru/* 且 hreflang 10 条；任一页 canonical 自引用 /ru。
- 浏览器语言 ru-RU 自动进 /ru；Cookie `jb8-locale=ru` 优先；切换器第十个入口（国旗 + Русский）可用、保留路径与查询串。
- `tsc` 0 错误、`ESLint` 0、生产构建通过、`vitest` 全过（含更新后的 `tests/jb8.test.ts:83` 与行数断言）。
- `tests/a-group-i18n.test.ts` 全过（ru 字典 key 齐全、无空串）。
- 日期数字按 ru-RU 格式（`30.11.2026`、空格千分位）；社区 4 处写死三元已改。
- 俄语西里尔字母渲染正常（Geist cyrillic 子集或系统回退，二者之一验证通过）。

## 附录：审计证据索引

- 词典：`locales/zh-CN.json` 等 9 文件各 564 key / 27 section，key 集一致；`locales/vi.json` 保留 9 key（已下线先例：LOCALES 除名 + 布局重定向）。
- 核心：`lib/i18n.ts`（LOCALES、localeFromBrowserLanguage、getDictionary 回退）、`app/[locale]/layout.tsx`（校验 + dir）、`app/page.tsx`（根路径判定）、`components/Header.tsx:25`（LANGUAGES）、`components/FlagIcon.tsx`（FLAG_FILE + /public/flags/*.svg 9 个）。
- SEO：`lib/seo.ts`（pageAlternates / x-default /en）、`app/sitemap.ts`、`app/layout.tsx`（Geist latin、html lang 写死 zh-CN）。
- 内容：`lib/platform-i18n.ts`（回退链）、`lib/content.ts`（mapPlatformRow）、`lib/rewards.ts`（DEFAULT_DISCLAIMERS、fallback_en）、`lib/cms-store.ts:246`（文章回退链）、`lib/site-config.ts:287`（siteTextFallbackLocales）、`lib/translate.ts`（MyMemory、SUPPORTED_TRANSLATION_LOCALES）。
- 本地 D1 行数（只读查询，2026-11-30）：platforms 57、platform_translations 368、platform_rewards 325、cms_articles 9、cms_article_translations 17、tags 16、popup_ad 10、ad_creatives 15、site_texts 0。
- 词典草稿：`docs/drafts/ru-locale/ru.json`（564 key，脚本实测与 zh-CN/en 零缺失零多余、占位符零错配、残留中文 0 处）+ `docs/drafts/ru-locale/ru-code-snippets.md`（TOP5_UI 19 条、ERROR_STRINGS 7 条、AUTH_ERROR_MESSAGES 24 码、REVIEW_ERROR_MESSAGES 23 码、DETAIL_SECTION_TEMPLATES 18 条、PLATFORM_DETAIL_OVERRIDES 9 条、Fun Web 子类目 4 名）+ `docs/drafts/ru-locale/README.md`。三文件均首行注明"AI 起草初稿，待母语人工审校后方可上线"。
- 词典草稿员发现的三件事（实施前须定）：(1) 俄语复数：20 条含 `{count}` 的 key 暂用属格复数通用形（5+ 形态），在 1–4 时语法错误——须决定是否升级 `fmt()` 支持俄语复数规则；(2) `community.fallback` 称趣社区"只提供中文与英文"，ru 上线后自相矛盾，须随回退规则决定同步修订；(3) `phemex.risk` 含 2025 年 1 月约 8,500 万美元安全事件负面事实——三篇 Top-5 稿件已定淡化负面事实，此处是否同样淡化须定夺（草稿忠实直译、未擅自改写）。
- LEGAL_CONTENT 体量（只统计、未翻译）：7 篇 × 9 语言 = 63 条、207 段、32,912 字符；ru 正文估算 5,300–5,800 词，建议单独一轮母语 + 法务复核，一期缺省回退 en。
- notes-i18n 体量（只统计、未翻译）：144 条中文原文 × 7 语言 = 1,008 条译文；ru 约 12–13 千字符、独立句式约 60–80 条，建议第二批做，术语与 `ru.json` 的 explorer 组保持一致。
