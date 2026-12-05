# 文件认领登记 `.claims.json`

两个 lane 不能同时写同一个文件。动手前先登记要改的文件，登记撞车就先协调，不硬写。

## 文件

- `.claims.json`：项目根目录，共享登记表。格式：`{ "claims": [ { "lane": "lane 名", "files": ["app/..."], "at": "ISO 时间", "note": "", "zones": { "app/...": "区域说明" } } ] }`。
- 路径用仓库相对路径（如 `app/admin/page.tsx`）。
- 旧格式 `{ "id": "...", "owner": "lane 名", "created": "ISO 时间", "files": [...] }` 读入时自动归一为上面一种格式（owner → lane，created → at），下一次写盘后表里只剩一种格式。

## 用法

```sh
# 动手前登记（撞车会报错并拒绝，不写入）
node scripts/claims.mjs claim six-dim app/admin/evaluation/page.tsx lib/evaluation.ts

# 登记时直接带区域标注（分区裁定写进登记表）
node scripts/claims.mjs claim seo-p1 app/page.tsx --zone=app/page.tsx="JSON-LD only, lines 1-120"

# 事后给已认领的文件补区域标注（CTO 分区裁定用这条）
node scripts/claims.mjs zone seo-p1 app/page.tsx JSON-LD only, reward-card header excluded

# 写完后释放（做完就释放，别占着）
node scripts/claims.mjs release six-dim

# 只查不登记：这些文件有没有别人认领（被认领 exit 1）
node scripts/claims.mjs check app/admin/evaluation/page.tsx

# 查看全部认领（超 2 小时未释放的标 [STALE]，附年龄）
node scripts/claims.mjs list

# 硬门禁：树里有改动却无认领的，报警并 exit 1
node scripts/claims.mjs audit
```

## 规则

1. 动手前先 `claim`，做完就 `release`；lane 名用固定简称（如 six-dim、seo、updates、history、gate）。
2. `claim` 撞车（文件已被另一 lane 认领）时先找对方协调，不绕过登记硬写。
3. 登记只覆盖要写的文件；只读工作不用登记。
4. 写入是原子的（临时文件 + 重命名），并发登记不会损坏登记表。
5. 登记表缺失时从空表开始；僵尸认领（lane 已结束未释放）由该 lane 或 CTO `release` 清掉。登记表损坏见第 9 条，不自动从空表开始。
6. **区域标注（zone）**：多个 lane 分区并行改同一个文件时，每方在登记里写明自己能动的区域/行范围（`zone` 命令或 `claim --zone=`）。`list`/`check` 会显示该区域，下一方先看分区再动手，不靠口头裁定。
7. **Stale 判定**：认领超过 2 小时未释放，`list` 标 `[STALE]`。Stale 认领仍然挡 `claim`/`check`，必须先确认该 lane 确实已死，再由 CTO 或该 lane `release`，不许直接覆盖。
8. **硬门禁（audit）**：`git status` 里的每个改动文件都必须有认领，否则 `audit` 报警 exit 1。写树前先跑 `audit`；报警的处置是补登记或释放僵尸认领，不是绕过。
9. **登记表损坏不静默清表**：表文件存在但读不懂（JSON 损坏或形状不对）时，所有命令直接报错退出，不会用空表覆盖原文件；先从 `.claims.json.bak` 或 `~/workspace/jb8-ai-backups/claims-backup-20261202.json` 恢复。每次写盘前旧表自动拷一份 `.claims.json.bak`。
