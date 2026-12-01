# database/cms/ — 文章 CMS 迁移与样稿（内容运营第一阶段 + 2026-11-28 合并）

本目录与主 `database/migration-*.sql` 编号体系隔离，避免与并行轮次冲突。

| 文件 | 说明 |
|---|---|
| `migration-001-articles.sql` | 6 张 `cms_*` 表 + 索引。幂等（`IF NOT EXISTS`）。 |
| `sample-drafts.json` | 2 篇样稿（BC.GAME 赌场评测、Binance CEX 评测），导入格式示例；仅格式验证用，内容须内容组复核后才能发布，导入后状态均为 `draft`。BC.GAME 的 en 翻译行为完整 en 稿（7151 字、5 条 FAQ），见合并说明。 |
| `README.md` | 本文件。 |

## 应用顺序（部署前置条件）

1. 等并行“全盘前后台对应核查”轮次部署完成。
2. 再按顺序应用本迁移（本轮未部署、未写线上 D1）：
   `wrangler d1 execute jb8-ai --remote --file=database/cms/migration-001-articles.sql`
3. **再应用合并迁移 `database/migration-030-articles-merge.sql`**（主编号体系，--file 方式；把旧 `articles`/`article_translations` 与 8 条静态种子并入统一表，应用后逐表计数核对，见 `docs/ARTICLE_MERGE_PLAN.md` §6）。
4. 本地验证（已做）：`wrangler d1 execute jb8-ai --local --file=database/cms/migration-001-articles.sql` 建表；
   样稿导入走 `POST /api/admin/cms-articles/import`（须管理员会话）或 Vitest `tests/cms-articles.test.ts`。

## 为什么是 `cms_` 前缀

库里已有旧 `articles` / `article_translations`（站内公告，三态 CHECK 约束），
本轮硬约束不得改动现有表结构，故新表全部加 `cms_` 前缀；旧公告体系不动、不迁移。
详见 `docs/CMS_GAP_ASSESSMENT.md` §0。

## 2026-11-28 合并（用户定夺：合并成一套）

旧体系与新 CMS 已合并为统一的一套文章系统（方案 `docs/ARTICLE_MERGE_PLAN.md`，迁移 `database/migration-030-articles-merge.sql`）：
统一管理 API `/api/admin/cms-articles/*`、统一公开 API `/api/cms-articles/*`、统一后台页 `/admin/articles`、统一前台 `/[locale]/articles/*`；
旧路由 `app/api/admin/articles/*` 已删除、`/admin/sites` 的“资讯公告”标签页已删除；旧公告与静态种子全部并入统一表（草稿），一条不丢。
旧表在 `database/d1-schema.sql` 中保留定义作 legacy 备份，DROP 须满足合并方案 §6 的 6 项前置条件且经用户书面确认后才执行。
