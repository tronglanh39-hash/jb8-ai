# JB8.ai 备份与恢复手册（Cloudflare D1，2026-11-25）

## 1. 数据库是什么

- 生产数据库：Cloudflare D1，数据库名 `jb8-ai`，uuid `31ac45d1-16c7-4019-9e15-c8cfbe007b0f`，账号 Tronglanh39@gmail.com。
- 表结构：`database/d1-schema.sql`（25 张表，2026-11-25 已执行）。
- 种子数据来源：`lib/data/*`（31 家平台、9 个趣站、5 个广告位、8 个社区、5 链配置、术语表）；首次读取时自动播种（`lib/d1.ts` 的 `seedIfEmpty`）。

## 2. 备份（导出）

D1 没有自动每日备份到用户侧；用以下任一方式导出（需 Cloudflare API Token，见 `docs/DEPLOY_CLOUDFLARE.md` 的部署方式）：

```bash
# 方式一：wrangler 导出整个数据库为 SQL 文件（推荐，每周一次）
python3 scripts/cf-run.py d1 export jb8-ai --remote --output backups/jb8-ai-YYYY-MM-DD.sql

# 方式二：只导出核心表（用 D1 API 逐表 SELECT，见 scripts/apply-d1.py 的调用方式）
```

- 备份文件命名：`backups/jb8-ai-YYYY-MM-DD.sql`，保留最近 4 周；不要把备份文件提交到公开仓库。
- 代码与素材备份：git 仓库即备份（`~/workspace/jb8-ai`，当前 main 分支）；静态素材在 `public/`，随代码备份。

## 3. 恢复

```bash
# 3.1 新建一个 D1 数据库（灾难恢复时）或清空现有库后执行备份 SQL
python3 scripts/apply-d1.py backups/jb8-ai-YYYY-MM-DD.sql

# 3.2 如是新库，把 wrangler.toml 里 [[d1_databases]] 的 database_id 改成新库 uuid，重新部署
python3 ~/workspace/custom-connectors/custom.cloudflare/bin/deploy.py

# 3.3 验证：打开 https://jb8-ai.tronglanh39.workers.dev/api/content?type=platforms，
#     应返回 source:"d1" 且 31 家；再打开 /admin 检查登录与数据。
```

- 若只有个别表损坏：从备份 SQL 中截取该表的 INSERT 语句单独执行，不要全库覆盖。
- 若数据库完全丢失且无备份：重新执行 `database/d1-schema.sql`，首次访问会自动从 `lib/data/*` 播种 31 家平台等基础数据；但管理员账号、广告活动、审核记录、统计数据无法恢复——须重新走 `/admin/setup` 建号。

## 4. 恢复演练

- 每季度做一次：在新 D1 库上执行一次恢复流程并验证平台数与登录（不要在生产库上演练覆盖）。
- 演练记录写进 `docs/RECTIFICATION_TEST_REPORT.md` 的附录（本次整改未做恢复演练，见未完成清单）。

## 5. 回滚部署

- 部署回滚：Cloudflare Dashboard → Workers → jb8-ai → Deployments → 选择上一个版本 → Rollback；或本地 `git revert` 后重新执行 `deploy.py`。
- 代码回滚不影响 D1 数据；如新代码改了表结构，回滚代码前先确认旧代码兼容当前表结构。
