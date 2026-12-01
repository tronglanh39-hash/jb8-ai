# 文件认领登记 `.claims.json`

两个 lane 不能同时写同一个文件。动手前先登记要改的文件，登记撞车就先协调，不硬写。

## 文件

- `.claims.json`：项目根目录，共享登记表。格式：`{ "claims": [ { "lane": "lane 名", "files": ["app/..."], "at": "ISO 时间", "note": "" } ] }`。
- 路径用仓库相对路径（如 `app/admin/page.tsx`）。

## 用法

```sh
# 动手前登记（撞车会报错并拒绝，不写入）
node scripts/claims.mjs claim six-dim app/admin/evaluation/page.tsx lib/evaluation.ts

# 写完后释放（做完就释放，别占着）
node scripts/claims.mjs release six-dim

# 只查不登记：这些文件有没有别人认领（被认领 exit 1）
node scripts/claims.mjs check app/admin/evaluation/page.tsx

# 查看全部认领
node scripts/claims.mjs list
```

## 规则

1. 动手前先 `claim`，做完就 `release`；lane 名用固定简称（如 six-dim、seo、updates、history、gate）。
2. `claim` 撞车（文件已被另一 lane 认领）时先找对方协调，不绕过登记硬写。
3. 登记只覆盖要写的文件；只读工作不用登记。
4. 写入是原子的（临时文件 + 重命名），并发登记不会损坏登记表。
5. 登记表损坏或缺失时自动从空表开始；僵尸认领（lane 已结束未释放）由该 lane 或 CTO `release` 清掉。
