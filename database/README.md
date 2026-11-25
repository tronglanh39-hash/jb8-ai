# JB8.ai — 数据库说明

## 文件

| 文件 | 内容 |
| --- | --- |
| `schema.sql` | 24 张表：主键 / 外键 / 索引 / `created_at` / `updated_at`（触发器自动维护）/ 中文表注释，以及全部 RLS 策略 |
| `seed.sql` | 种子数据：平台分类 3 条、30 条真实平台（+ 1 个 DEX 后台占位）、社区 8 个、趣站分类 5 个、广告位 A–E、广告主 / 活动 / 素材各 1 条示例 |
| `RLS.md` | 行级安全说明：每张表的读写权限矩阵、示例策略 SQL、核查方法 |

## 导入顺序（Supabase SQL Editor）

1. 打开 Supabase 项目 → **SQL Editor** → 新建查询。
2. 粘贴 `schema.sql` 全部内容，执行。确认 24 张表创建成功且 RLS 已启用（见 `RLS.md` 核查 SQL）。
3. 再新建查询，粘贴 `seed.sql` 全部内容，执行。
4. `seed.sql` 全部使用 `ON CONFLICT DO NOTHING`，可重复执行，不会产生重复行。

## 注意

- **DEX 第 10 个占位**：需求书只明确列出 9 家 DEX，第 10 个由管理员在后台配置确认，`seed.sql` 不擅自补入任何平台。
- **Affiliate 链接**：种子数据中的 `affiliate_url` 均为占位链接（官方域名 + UTM），上线前须替换为真实合作链接。
- **社区链接**：种子数据的 8 个社区 `url` 均为 `NULL`、`enabled` 为 `false`，由后台配置真实链接后才显示为已开通。
- **管理员角色**：`admin_roles.user_id` 引用 `profiles(id)`（即 `auth.users` 的 id），`seed.sql` 末尾给出 `admin` / `editor` / `viewer` 三条插入示例，须将 `<admin-user-uuid>` 等替换为真实管理员的 id 后再执行；直接用虚构 UUID 插入会因外键约束失败。
- **密钥**：`api_configs` 只存配置键名与加密值，真实密钥只放在服务端环境变量，绝不写进前端代码或提交到仓库。
- 之后如需改表结构，优先改 `schema.sql` 并通过迁移执行，不要只在控制台点改。
