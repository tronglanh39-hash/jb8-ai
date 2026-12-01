# 共享冻结标志 `.freeze`

部署构建窗口内禁止写树。以前靠 CTO 逐条消息通知，容易漏看；现在用工作区一个共享文件作标志，各 lane 写树前先读它。

## 文件

- `.freeze`：项目根目录。存在 = 冻结中（只读工作）；不存在 = 未冻结（可写树）。
- 内容是 JSON：`{ "by": "部署负责人", "at": "ISO 时间", "reason": "部署原因" }`。

## 用法

```sh
# 部署负责人：部署开始时创建
node scripts/freeze.mjs on "production deploy bf9c0c46"

# 部署负责人：部署结束时删除（不要留僵尸标志）
node scripts/freeze.mjs off

# 任何人：查看状态
node scripts/freeze.mjs status

# 写树前检查（可放进脚本开头）：未冻结 exit 0，冻结中 exit 1
node scripts/freeze.mjs check
```

## 规则

1. 部署开始创建、部署结束删除，**只由部署负责人操作**。
2. 已冻结时 `on` 会失败（不覆盖），未冻结时 `off` 会失败（不误删）。
3. 各 lane 写树前先跑 `node scripts/freeze.mjs check`；冻结中只做只读工作（检查、清单、核验、文档）。
4. 绝不手工编辑 `.freeze`；僵尸标志（部署已结束但文件还在）由部署负责人 `off` 删除。
5. `.freeze` 不进业务代码、不参与构建、不部署到生产。
