# JB8.ai 备份与恢复手册（Cloudflare D1，2026-11-25）

## 1. 数据库是什么

- 生产数据库：Cloudflare D1，数据库名 `jb8-ai`，uuid `31ac45d1-16c7-4019-9e15-c8cfbe007b0f`，账号 Tronglanh39@gmail.com。
- 表结构：`database/d1-schema.sql` + `database/migration-*.sql`（2026-11-28 自检：74 张表；
  完整性自检见 `scripts/check-migrations.py`，部署前必跑，见 `docs/DEPLOY_CLOUDFLARE.md`）。
- 种子数据来源：`lib/data/*`（44 家平台、Fun Web、5 个广告位、8 个社区、5 链配置、术语表）；首次读取时自动播种（`lib/d1.ts` 的 `seedIfEmpty`）。

## 2. 备份（导出）

D1 没有自动每日备份到用户侧；用以下任一方式导出（需 Cloudflare API Token，见 `docs/DEPLOY_CLOUDFLARE.md` 的部署方式）：

### 方式零（推荐，F3 N14，2026-11-28）：后台一键导出

系统设置页（`/admin/settings`）“备份与监控”卡片 → **导出全库备份 SQL ↓** 或
**导出全库备份 JSON ↓**，浏览器直接下载文件，同时在 `backup_records` 表记一条
备份记录（格式、表数、行数、字节数、导出人、时间；最近 5 条显示在同一卡片）。
接口：`GET /api/admin/backup/export?format=sql|json`（仅超级管理员；
普通管理员点按钮会返回 403“仅超级管理员可操作”），
记录列表：`GET /api/admin/backup`（须 settings 权限）。

- SQL 导出含全部表建表语句 + 全量 INSERT，恢复时直接回放（见 §3）；
  JSON 导出为 `{ exported_at, database, tables: { 表名: [行...] } }`。
- 导出文件含管理员账号哈希等敏感字段，妥善保管、不得外传；不要把备份文件提交到公开仓库。
- 备份文件命名：`jb8-ai-backup-YYYYMMDD-HHMMSS.sql|json`，保留最近 4 周。

### 方式一：wrangler 导出整个数据库为 SQL 文件（每周一次）

```bash
python3 scripts/cf-run.py d1 export jb8-ai --remote --output backups/jb8-ai-YYYY-MM-DD.sql
```

### 方式二：只导出核心表（用 D1 API 逐表 SELECT，见 scripts/apply-d1.py 的调用方式）

- 备份文件命名：`backups/jb8-ai-YYYY-MM-DD.sql`，保留最近 4 周；不要把备份文件提交到公开仓库。
- 代码与素材备份：git 仓库即备份（`~/workspace/jb8-ai`，当前 main 分支）；静态素材在 `public/`，随代码备份。

## 3. 恢复

### 从后台导出的 SQL 文件恢复（F3 N14）

```bash
# 3.0 先清空目标库（生产库恢复前务必先用方式零再导一份当前备份，防误操作）
#     D1 没有 TRUNCATE 全库命令：逐表 DELETE，或删除重建数据库后重新绑定。
#     以 wrangler 为例（先确认 database_id，见 wrangler.toml）：
npx wrangler d1 execute jb8-ai --remote --command "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
# 3.1 回放备份 SQL（文件内含建表语句 + 全量 INSERT；含 BEGIN/COMMIT）
npx wrangler d1 execute jb8-ai --remote --file jb8-ai-backup-YYYYMMDD-HHMMSS.sql
# 或用仓库脚本逐条执行（同款调用，见 scripts/apply-d1.py）
python3 scripts/apply-d1.py jb8-ai-backup-YYYYMMDD-HHMMSS.sql
```

> 注意：SQL 导出不含本次导出时新增的 `backup_records` 行本身（先读表、后写记录），
> 不影响恢复；恢复后该表只有备份文件导出时已有的历史记录。
> JSON 导出不能直接回放：须自行把各表行写回（或转 SQL 后再按上法恢复）。

```bash
# 3.2 新建一个 D1 数据库（灾难恢复时）或清空现有库后执行备份 SQL
python3 scripts/apply-d1.py backups/jb8-ai-YYYY-MM-DD.sql

# 3.3 如是新库，把 wrangler.toml 里 [[d1_databases]] 的 database_id 改成新库 uuid，重新部署
python3 ~/workspace/custom-connectors/custom.cloudflare/bin/deploy.py

# 3.4 验证：打开 https://jb8-ai.tronglanh39.workers.dev/api/content?type=platforms，
#     应返回 source:"d1" 且 44 家；再打开 /admin 检查登录与数据。
```

- 若只有个别表损坏：从备份 SQL 中截取该表的 INSERT 语句单独执行，不要全库覆盖。
- 若数据库完全丢失且无备份：重新执行 `database/d1-schema.sql`，首次访问会自动从 `lib/data/*` 播种 31 家平台等基础数据；但管理员账号、广告活动、审核记录、统计数据无法恢复——须重新走 `/admin/setup` 建号。

## 4. 恢复演练

- 每季度做一次：在新 D1 库上执行一次恢复流程并验证平台数与登录（不要在生产库上演练覆盖）。
- 演练记录写进 `docs/RECTIFICATION_TEST_REPORT.md` 的附录（本次整改未做恢复演练，见未完成清单）。

## 5. 回滚部署

- 部署回滚：Cloudflare Dashboard → Workers → jb8-ai → Deployments → 选择上一个版本 → Rollback；或本地 `git revert` 后重新执行 `deploy.py`。
- 代码回滚不影响 D1 数据；如新代码改了表结构，回滚代码前先确认旧代码兼容当前表结构。

## 6. 全自动定时备份（未实现，F3 N14 明确说明）

- 现状：只有上面 §2 方式零的人工一键导出 + wrangler 手动导出；**没有定时自动备份**，
  不要把“已导出过一次”当成“已有自动备份”。
- 如需自动定时备份，须另行立项接入 Cloudflare Cron Trigger（定时触发 Worker）
  + R2（存放备份文件）自动导出，并补：失败告警、保留期清理、定期恢复演练。
  在此之前，请按 §2 每周人工导出一次并异地保存。
