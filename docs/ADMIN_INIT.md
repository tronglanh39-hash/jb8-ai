# 管理员初始化（ADMIN_INIT）

依据：需求书第 12 节（后台管理）、第 14 节（`profiles`、`admin_roles`、`admin_audit_logs` 表）、第 15 节（RLS、服务端鉴权、操作日志、备份恢复）。

> 当前 `/admin` 是演示后台，不做真实鉴权。按本页完成初始化并接通 Supabase Auth + RLS 后，才能用于生产。

## 1. Supabase 建库

1. 在 [Supabase](https://supabase.com) 新建项目（建议区域就近选择，如新加坡）。
2. 记录项目 URL 与 anon key、service role key，填入 `.env.local`（见 `.env.example`）。
3. **Service Role Key 只放服务端环境变量**，绝不以 `NEXT_PUBLIC_` 开头、绝不提交到仓库、绝不写入前端代码。

## 2. 导入数据库结构与种子数据

数据库 SQL 由数据库负责人交付（`database/schema.sql`、`database/seed.sql`，含 RLS 策略）。在 Supabase SQL Editor 中按顺序执行：

```sql
-- 1) 先执行 database/schema.sql：建表 profiles、platforms、platform_categories、
--    platform_links、community_links、site_categories、site_submissions、
--    site_comments、user_favorites、click_events、ad_slots、advertisers、
--    ad_campaigns、ad_creatives、ad_impressions、ad_clicks、
--    ad_billing_records、news_articles、announcements、translations、
--    analytics_events、admin_roles、admin_audit_logs、api_configs，
--    并配置外键、索引与 RLS 策略。
-- 2) 再执行 database/seed.sql：写入 31 家平台、8 大社区、广告位 A–E 等种子数据。
```

执行后检查：表齐全、RLS 已启用、普通用户（anon / authenticated）不能修改后台业务数据。

## 3. 创建首个管理员

**密码绝不明文写在 SQL 里。** 管理员账号必须走 Supabase Auth 创建，密码由 Supabase Auth 做哈希存储：

1. 在 Supabase 控制台 → Authentication → Users → Add user，填入 `ADMIN_INIT_EMAIL`（见 `.env.example`，如 `admin@jb8.ai`）与强密码（`ADMIN_INIT_PASSWORD` 仅初始化用，生产改强密码，初始化后立即修改并轮换）。
2. 记下新建用户的 `id`（auth.users 的 UUID），在 SQL Editor 中执行：

```sql
-- profiles 行：id 与 auth.users.id 一致
insert into profiles (id, email, display_name)
values ('<新建用户的 UUID>', 'admin@jb8.ai', 'JB8 管理员')
on conflict (id) do nothing;

-- 授予 admin 角色
insert into admin_roles (user_id, role)
values ('<新建用户的 UUID>', 'admin')
on conflict (user_id) do nothing;
```

3. 角色说明（完整矩阵见 `lib/admin.ts` 的 `PERMISSIONS`）：
   - `admin`：全部权限（含用户与角色管理、系统设置、审计日志）；
   - `editor`：内容与投放类写操作，不可改角色、不可看审计日志；
   - `viewer`：只读。

## 4. 首个管理员登录

1. 启动项目（`npm run dev`），打开独立登录页（登录入口只在独立登录/注册页，不在首页主视觉）。
2. 用 Google 或 Telegram 登录（见 `docs/OAUTH.md`），或用上一步创建的邮箱账号登录。
3. 登录后访问 `/admin`，确认能看到总览与一级菜单。
4. **禁止仅凭昵称或邮箱自动合并账号**：Google / Telegram 账号绑定与解绑须由用户主动确认。

## 5. 角色分配

- 在后台「权限日志」页（`/admin/audit`）查看角色矩阵；在 Supabase 中向 `admin_roles` 表增删行来分配角色。
- 每次角色变更都应写入审计日志（`admin_audit_logs`），记录操作人、操作与时间。
- 变更后让被调整的管理员重新登录，以刷新权限。

## 6. 审计日志查看

- 审计日志表：`admin_audit_logs`（字段：`actor_id`、`action`、`detail`、`created_at`）。
- 查看方式：后台「权限日志」页（`/admin/audit`），或在 Supabase SQL Editor 中查询：

```sql
select created_at, actor_id, action, detail
from admin_audit_logs
order by created_at desc
limit 100;
```

- 只有 `admin` 角色可读审计日志（RLS 控制）；`editor` / `viewer` 不可查看。
- 审计日志只记录真实发生的管理操作，不伪造记录。

## 7. 上线前检查

- [ ] RLS 已启用，普通用户不能修改后台业务数据。
- [ ] Service Role Key 只在服务端使用。
- [ ] 首个管理员密码已改为强密码，`ADMIN_INIT_PASSWORD` 已轮换。
- [ ] 备份策略已确认（Supabase 自动备份 + 定期导出）。
- [ ] 演示后台提示已确认：未接通 Auth + RLS 前不得用于生产。
