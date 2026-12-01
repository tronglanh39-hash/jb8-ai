# CMS 新增分类 exchange-review / fun-web-review（2026-11-30）

- 用户指令：2026-11-30 12:45 “按照亚洲五大赌场风格对照，差分类你就增加分类”。
- 范围：**只补分类 + 验证，不部署、不执行迁移、不动生产 D1、不碰 Logo / staging / 翻译稿正文。** 发布本身等用户点头。
- 对照基准：`casino-review`（赌场篇唯一不缺的分类），新分类按其风格一模一样补齐。

## 1. 结论

| 项 | 状态 |
|---|---|
| `exchange-review`（交易所篇 `top-5-crypto-exchanges-2026`） | ✅ 已补：代码常量 + 后台表单下拉 + 首页分类字典 + 10 语言标签 + 迁移 SQL |
| `fun-web-review`（成人篇 `top-5-adult-video-sites-2026`） | ✅ 同上 |
| 导入校验 | ✅ 两篇各 10 语言、`parseImportBody` 0 错误（见 §4） |
| 迁移 SQL 实测 | ✅ 内存 SQLite：旧行保留、新分类可入库、非法分类被 CHECK 拒绝（见 §4） |
| tsc / ESLint / 测试 | ✅ tsc 0、ESLint 0、相关 4 套件 41/41 通过（见 §4） |
| 部署 | ❌ 未部署；迁移文件只写未执行，生产 D1 未动 |

## 2. 逐语言对照表

`casino-review` 列为对照基准；新分类各语言译法按 `casino-review` 的译法类推
（如 zh-CN “评测”→“交易所评测 / 趣站评测”，en “Review”→“Exchange Review / Fun Web Review”）。
**除 zh-CN / zh-TW / en 外的 7 个语言未经母语者复核**（见 §5 遗留项）。

| 语言 | casino-review（基准） | exchange-review | fun-web-review |
|---|---|---|---|
| zh-CN | 赌场评测 | 交易所评测 | 趣站评测 |
| zh-TW | 賭場評測 | 交易所評測 | 趣站評測 |
| en | Casino Review | Exchange Review | Fun Web Review |
| ko | 카지노 리뷰 | 거래소 리뷰 | 펀 웹 리뷰 |
| ja | カジノレビュー | 取引所レビュー | ファンウェブレビュー |
| ar | مراجعة كازينو | مراجعة منصة التداول | مراجعة فان ويب |
| th | รีวิวคาสิโน | รีวิวตลาดแลกเปลี่ยน | รีวิวฟันเว็บ |
| es | Reseña de casino | Reseña de exchange | Reseña de Fun Web |
| fr | Avis casino | Avis exchange | Avis Fun Web |
| ru | Обзор казино | Обзор биржи | Обзор Fun Web |

## 3. 改动清单（文件）

分类定义在**代码常量 + D1 CHECK 约束两处**，两者都已同步：

| 位置 | 改动 |
|---|---|
| `lib/cms-articles.ts:19-31` | `CMS_CATEGORIES` 9 → 11 值（`casino-review` 后插入 `exchange-review`、`fun-web-review`，保持与 `casino-review` 相邻） |
| `lib/cms-articles.ts:33-45` | `CMS_CATEGORY_LABELS` 补 `exchange-review: "交易所评测"`、`fun-web-review: "趣站评测"` |
| `app/[locale]/(home)/page.tsx:492-498` | `ARTICLE_CATEGORY_DICT_KEY` 补 `"exchange-review": "exchangeReview"`、`"fun-web-review": "funWebReview"` |
| `locales/{zh-CN,zh-TW,en,ko,ja,ar,th,es,fr,ru}.json` | `articleCategory` 组各补 `exchangeReview` / `funWebReview` 两键（10 项，见 §2） |
| `database/migration-052-cms-new-categories-20261130.sql` | **新迁移（见下方编号说明）**：重建 `cms_articles`，category CHECK 9 值 → 11 值；表定义 = migration-030 + migration-038 的 4 列（`editor`、`brand_links_json`、`related_articles_json`、`update_log_json`），数据全量复制，索引重建；一次性迁移（与 030 同口径） |
| `docs/MIGRATION_QUEUE_20261130.md` | 登记 052 |
| `tests/p2-2-home-articles.test.ts:130-151` | `articleCategory` 期望 8 项 → 10 项（含新两键） |

下游自动生效，无需另改：后台表单下拉（`app/admin/articles/ArticleForm.tsx:15` 由 `CMS_CATEGORIES` 派生）、
导入校验（`parseImportDraft`）、新建/编辑分类校验（`app/api/admin/cms-articles/route.ts:76`、
`[id]/route.ts:61`）、关键词分类校验（`app/api/admin/cms-keywords/route.ts:51`）均读同一常量。

### 编号说明：051 撞号，已改 052

- 磁盘最大号原为 051，但存在**两个 051**：`migration-051-nav-ru-labels.sql`（俄语导航 ru 标签，AD-C）
  与本次分类迁移。台账 `docs/MIGRATION_QUEUE_20261130.md` 明确把 051 分配给 AD-C 导航单语
  （“先到先占；同一阶段内不得两个包各写一个同号迁移”），050 预留给 W-D 评分轮（未写文件）。
- 处理：分类迁移文件改名为 `migration-052-cms-new-categories-20261130.sql`，文件头注释同步改 051→052，
  台账登记 052。**内容除编号外未变**；051-nav 文件未动。
- 提醒：另有一并行 lane 在 12:49 前后也做了同一分类补齐并登记为 051——以本文件（052）为准，
  不要再写一个 051 分类迁移；部署时按 051-nav → 052-分类顺序执行。

## 4. 验证结果（2026-11-30 12:5x，本地实测）

### 4.1 导入校验（`parseImportBody` / `validateSeo`，`lib/cms-articles.ts`）

方法：esbuild 打包临时脚本，直接 import 仓库内 `lib/cms-articles.ts`；
两篇各按赌场篇 import 包格式组装（顶层 zh-CN + `translations[9]`），另逐语言单篇各跑一遍。
（注：两篇尚无赌场篇那样的 `-import.json` 成品包——由并行 lane 2 负责组装；此处用 20 个翻译稿 `.json` 原文件组装等效包验证。）

| 篇 | 包校验 | 逐语言单篇 |
|---|---|---|
| `top-5-crypto-exchanges-2026`（`exchange-review`） | 0 错误，drafts=1，translations=9 | 10/10 通过 |
| `top-5-adult-video-sites-2026`（`fun-web-review`） | 0 错误，drafts=1，translations=9 | 10/10 通过 |

20 个 `.json` 的 `category` 字段已逐个核对，与上表一致；`slug`/`locale` 亦一致。
此前 `category 须为 …` 报错已消除（分类不存在时 `parseImportDraft` 会报该错）。

### 4.2 迁移 SQL 实测（内存 SQLite 3.45.1）

按 migration-030 表定义 + migration-038 的 4 列建出现状表，插 2 行旧数据（含 `casino-review`），
执行 052 文件全文：

- 旧行 2 行全部保留（含 `casino-review` 行），列顺序与 030+038 一致（27 列）；
- `exchange-review` / `fun-web-review` 各插 1 行成功；
- 非法分类 `nope` 被 CHECK 拒绝（IntegrityError）。

### 4.3 tsc / ESLint / 测试

- `npx tsc --noEmit`：0 错误。
- `npx eslint lib/cms-articles.ts "app/[locale]/(home)/page.tsx" app/admin/articles/ArticleForm.tsx`：0 错误。
- `npx vitest run tests/cms-articles.test.ts tests/cms-top5-feature.test.ts tests/p2-2-home-articles.test.ts tests/top5-real-import.test.ts`：**41/41 通过**（17 + 11 + 8 + 5）。

## 5. 遗留待定项

1. **未部署、未执行**：迁移 052 只写文件，生产 D1 的 `cms_articles` CHECK 仍为 9 值；导入上线须随下次部署执行 052（在 051-nav 之后），再走导入 → 审核 → 发布流程。
2. **非中英译法待母语者复核**：ar / th / ja / ko / es / fr / ru 的 14 条新标签按 `casino-review` 类推，未经母语者确认；尤其 ar “مراجعة منصة التداول”、th “รีวิวตลาดแลกเปลี่ยน”、ja “ファンウェブレビュー”。不影响导入与发布流程，可后续修正（纯文案）。
3. **ru 行仍不可后台编辑**（与赌场篇 prep 文档 §0 相同遗留，非本轮范围）：`CMS_LOCALES` 不含 ru，`parseImportBody` 不校验 locale 白名单故 ru 翻译行可入库，但后台表单无法新建/编辑 ru 行；`/ru` 文章页回退链为 `[ru, en]`，ru 行一旦发布即向 ru 用户展示。
4. **050 仍空缺**：预留给 W-D 评分轮（`default_stars_3/2/1`），未写文件；下个新迁移号从 053 起取。
5. **小瑕疵（未改）**：`app/admin/articles/ArticleForm.tsx:14` 注释仍写“合并后 9 值”，实际已 11 值；纯注释，可顺手改，不影响功能。
6. **并行 lane 注意**：另有一 lane（12:47 派发）与本轮做同一任务——本轮已核实磁盘现状并以 052 为准收尾；该 lane 复核时请勿重复写迁移或把编号改回 051。
