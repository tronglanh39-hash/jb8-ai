# JB8.ai — 行级安全（RLS）说明

> 与 `schema.sql` 一致。`schema.sql` 已包含全部 RLS 语句（`ALTER TABLE … ENABLE ROW LEVEL SECURITY` + `CREATE POLICY`），执行 `schema.sql` 即完成启用；本文件用于说明原理与核查方法，不需要单独执行（示例 SQL 除外，见下）。

## 原则

| 对象 | anon（未登录） | authenticated（已登录普通用户） | service_role（服务端） |
| --- | --- | --- | --- |
| 公开表：`platform_categories`、`platforms`、`platform_links`、`community_links`、`site_categories`、`news_articles`、`announcements`、`translations`、`ad_slots` | 仅 SELECT | 仅 SELECT | 全部操作 |
| 已审核内容：`site_submissions`、`site_comments`、`ad_creatives` | 仅 SELECT 已审核（`status = 'approved'`） | 仅 SELECT 已审核；`site_comments` 可 INSERT 自己的评论 | 全部操作 |
| `profiles` | 不可读写 | 仅读写本人（`auth.uid() = id`） | 全部操作 |
| `user_favorites` | 不可读写 | 仅读写自己的收藏 | 全部操作 |
| `click_events`、`analytics_events` | 不可读写 | 可 INSERT 自己的事件，不可读他人数据 | 全部操作 |
| 后台表：`advertisers`、`ad_campaigns`、`ad_impressions`、`ad_clicks`、`ad_billing_records`、`admin_roles`、`admin_audit_logs`、`api_configs` | 不可读写 | 不可读写 | 全部操作 |

关键点：

- **普通用户不能 INSERT / UPDATE / DELETE `platforms`、`ad_*` 等后台表**——这些表对 `anon` / `authenticated` 没有任何策略，默认拒绝；管理员操作一律走服务端 `service_role`（Supabase 中 `service_role` 默认绕过 RLS）。
- **后台写操作绝不在浏览器端用 `anon` key 执行**，只能在服务端（API 路由 / Edge Function / 管理脚本）用 `SUPABASE_SERVICE_ROLE_KEY` 执行；该密钥只放在服务端环境变量，绝不写进前端代码。
- `profiles.id` 对应 `auth.users.id`；用户注册后由服务端（触发器或注册回调）创建对应 `profiles` 行，本人只能读写自己的行。

## 示例策略 SQL（与 schema.sql 一致）

```sql
-- 公开表：所有人只读
ALTER TABLE public.platforms ENABLE ROW LEVEL SECURITY;
CREATE POLICY read_platforms ON public.platforms
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY service_platforms ON public.platforms
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 已审核内容才公开（趣站投稿、广告素材同理）
ALTER TABLE public.site_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY read_site_submissions ON public.site_submissions
  FOR SELECT TO anon, authenticated USING (status = 'approved');

-- 后台表：普通用户无策略，即不可读写；仅 service_role 操作
ALTER TABLE public.ad_campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_ad_campaigns ON public.ad_campaigns
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- profiles：仅本人读写
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY read_own_profile ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY update_own_profile ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY insert_own_profile ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- 收藏：仅本人读写自己的收藏
ALTER TABLE public.user_favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_favorites ON public.user_favorites
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
```

## 核查

在 Supabase SQL Editor 执行，确认每张业务表都已启用 RLS：

```sql
SELECT schemaname, tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;
-- 24 张业务表 rowsecurity 都应为 true
```

再以 `anon` 身份验证写操作被拒绝，例如尝试 `INSERT INTO public.platforms …` 应返回权限错误；以 `service_role` 执行的管理端写入应成功。

## 常见误区

- 只在表上 `ENABLE ROW LEVEL SECURITY` 却不建策略，会导致连 `service_role` 之外的所有访问都被拒绝（含公开读）——`schema.sql` 已为每张表配好策略，不要只执行一半。
- 不要为图方便给 `anon` / `authenticated` 建 `FOR ALL USING (true)` 策略，那等于关闭 RLS。
- 新增表时，记得同步在 `schema.sql` 中加 `ENABLE ROW LEVEL SECURITY` 与对应策略，并更新本文件。
