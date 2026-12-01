-- ============================================================================
-- JB8.ai — PostgreSQL 数据库结构（Supabase）
-- 唯一依据：~/workspace/user/files/JB8.ai_____________0_quo3.docx 第 14 节
-- 共 24 张表。导入顺序见 database/README.md：先执行本文件，再执行 seed.sql。
-- RLS：本文件末尾为每张业务表启用 RLS 并创建策略。
--   * 公开表：anon / authenticated 仅可 SELECT；
--   * 后台表（platforms、ad_*、advertisers、api_configs 等）：普通用户不可
--     INSERT / UPDATE / DELETE，管理员用 service_role 在服务端操作
--     （Supabase 中 service_role 默认绕过 RLS，策略同时写明以备查）；
--   * profiles：仅本人读写。
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- updated_at 自动维护
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------- 1. 用户资料
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email text,
  display_name text,
  avatar_url text,
  provider text, -- 'google' | 'telegram'
  provider_id text,
  locale text NOT NULL DEFAULT 'zh-CN',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.profiles IS '用户资料：与 auth.users 一一对应，仅本人读写';
CREATE INDEX IF NOT EXISTS idx_profiles_provider ON public.profiles (provider, provider_id);

-- ------------------------------------------------------------ 2. 平台分类
CREATE TABLE IF NOT EXISTS public.platform_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE, -- 'cex' | 'dex' | 'casino'
  name text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.platform_categories IS '平台分类：CEX / Chain DEX / Crypto Casino';

-- ---------------------------------------------------------------- 3. 平台
CREATE TABLE IF NOT EXISTS public.platforms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  category_id uuid REFERENCES public.platform_categories (id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('cex', 'dex', 'casino')),
  tagline text,
  description text,
  official_url text NOT NULL,
  affiliate_url text, -- 占位链接，上线前须替换为真实合作链接
  logo_url text,
  featured boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  chains text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.platforms IS '平台导航：31 个名额（CEX 10、DEX 9+1 个后台占位、Casino 11）';
CREATE INDEX IF NOT EXISTS idx_platforms_category ON public.platforms (category, sort_order);
CREATE INDEX IF NOT EXISTS idx_platforms_featured ON public.platforms (featured) WHERE featured = true;
CREATE INDEX IF NOT EXISTS idx_platforms_active ON public.platforms (active);

-- ------------------------------------------------------------ 4. 平台链接
CREATE TABLE IF NOT EXISTS public.platform_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_id uuid NOT NULL REFERENCES public.platforms (id) ON DELETE CASCADE,
  link_type text NOT NULL, -- 'official' | 'affiliate' | 'channel' | 'regional' | 'campaign'
  label text,
  url text NOT NULL,
  locale text,
  region text,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.platform_links IS '平台链接：官方链接、主推广链接、渠道链接、地区/语言专属链接、活动链接';
CREATE INDEX IF NOT EXISTS idx_platform_links_platform ON public.platform_links (platform_id, link_type);

-- ------------------------------------------------------------ 5. 社区链接
CREATE TABLE IF NOT EXISTS public.community_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE, -- telegram / tiktok / youtube / x / facebook / instagram / threads / whatsapp
  name text NOT NULL,
  url text, -- 未配置时为 NULL，不显示为已开通
  enabled boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.community_links IS '八大社区生态入口：链接由后台配置，未配置时 url 为 NULL';

-- ------------------------------------------------------------ 6. 趣站分类
CREATE TABLE IF NOT EXISTS public.site_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE, -- tools / news / tutorials / ecosystem / announcements
  name text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.site_categories IS '趣站分类：工具 / 资讯 / 教程 / 生态 / 公告';

-- ------------------------------------------------------------ 7. 趣站投稿
CREATE TABLE IF NOT EXISTS public.site_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  summary text,
  url text NOT NULL,
  category_id uuid REFERENCES public.site_categories (id) ON DELETE SET NULL,
  cover_color text,
  submitted_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  views integer NOT NULL DEFAULT 0,
  likes integer NOT NULL DEFAULT 0,
  featured boolean NOT NULL DEFAULT false,
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.site_submissions IS '趣站投稿：用户提交 → 后台审核 → 通过后展示';
CREATE INDEX IF NOT EXISTS idx_site_submissions_status ON public.site_submissions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_submissions_category ON public.site_submissions (category_id);

-- ------------------------------------------------------------ 8. 趣站评论
CREATE TABLE IF NOT EXISTS public.site_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid NOT NULL REFERENCES public.site_submissions (id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  content text NOT NULL,
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.site_comments IS '趣站评论';
CREATE INDEX IF NOT EXISTS idx_site_comments_site ON public.site_comments (site_id, created_at DESC);

-- ------------------------------------------------------------ 9. 用户收藏
CREATE TABLE IF NOT EXISTS public.user_favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  target_type text NOT NULL, -- 'platform' | 'site' | 'news'
  target_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, target_type, target_id)
);
COMMENT ON TABLE public.user_favorites IS '用户收藏：平台 / 趣站 / 资讯';
CREATE INDEX IF NOT EXISTS idx_user_favorites_user ON public.user_favorites (user_id, created_at DESC);

-- ----------------------------------------------------------- 10. 点击事件
CREATE TABLE IF NOT EXISTS public.click_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  target_type text NOT NULL, -- 'platform' | 'ad' | 'site' | 'community'
  target_id text NOT NULL,
  source text, -- telegram / tiktok / x / youtube / organic
  click_id text,
  country text,
  device text,
  locale text,
  referrer text,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.click_events IS 'Affiliate / 外链点击事件：只统计真实点击，绝不伪装成转化';
CREATE INDEX IF NOT EXISTS idx_click_events_target ON public.click_events (target_type, target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_click_events_click_id ON public.click_events (click_id);

-- ----------------------------------------------------------- 11. 广告位
CREATE TABLE IF NOT EXISTS public.ad_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE, -- 'A' | 'B' | 'C' | 'D' | 'E' | 'F'
  name text NOT NULL,
  placement text,
  sizes text[] NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.ad_slots IS '广告位：A 浏览器地址详情右侧、B 首页 Banner、C 分类页、D 详情页、E 移动端卡片、F 底部悬浮广告条';

-- ----------------------------------------------------------- 12. 广告主
CREATE TABLE IF NOT EXISTS public.advertisers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  contact_email text,
  contact_name text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.advertisers IS '广告主';

-- ----------------------------------------------------------- 13. 广告活动
CREATE TABLE IF NOT EXISTS public.ad_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advertiser_id uuid NOT NULL REFERENCES public.advertisers (id) ON DELETE CASCADE,
  name text NOT NULL,
  pricing_model text NOT NULL DEFAULT 'fixed' CHECK (pricing_model IN ('fixed', 'cpm', 'cpc')),
  price numeric(12, 2),
  currency text NOT NULL DEFAULT 'USD',
  start_at timestamptz,
  end_at timestamptz,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused', 'ended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.ad_campaigns IS '广告活动：固定按天/周/月、CPM 按有效曝光、 CPC 按有效点击';
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_advertiser ON public.ad_campaigns (advertiser_id, status);

-- ----------------------------------------------------------- 14. 广告素材
CREATE TABLE IF NOT EXISTS public.ad_creatives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.ad_campaigns (id) ON DELETE CASCADE,
  slot_code text REFERENCES public.ad_slots (code) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  image_url text,
  target_url text NOT NULL,
  format text NOT NULL DEFAULT 'image' CHECK (format IN ('image', 'text', 'banner', 'native', 'html')),
  sponsored boolean NOT NULL DEFAULT true, -- 广告必须标记 Sponsored / 广告
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'paused')),
  priority integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.ad_creatives IS '广告素材：图片 / 文字 / Banner / 原生广告；HTML 广告须经安全审核并隔离运行';
CREATE INDEX IF NOT EXISTS idx_ad_creatives_campaign ON public.ad_creatives (campaign_id, status);

-- ----------------------------------------------------------- 15. 广告曝光
CREATE TABLE IF NOT EXISTS public.ad_impressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creative_id uuid NOT NULL REFERENCES public.ad_creatives (id) ON DELETE CASCADE,
  slot_code text,
  country text,
  device text,
  locale text,
  is_valid boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.ad_impressions IS '广告曝光：仅记录有效曝光，用于 CPM 统计';
CREATE INDEX IF NOT EXISTS idx_ad_impressions_creative ON public.ad_impressions (creative_id, created_at DESC);

-- ----------------------------------------------------------- 16. 广告点击
CREATE TABLE IF NOT EXISTS public.ad_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creative_id uuid NOT NULL REFERENCES public.ad_creatives (id) ON DELETE CASCADE,
  slot_code text,
  click_id text,
  country text,
  device text,
  locale text,
  is_valid boolean NOT NULL DEFAULT true, -- 无效点击识别
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.ad_clicks IS '广告点击：仅记录有效点击，用于 CPC 统计；与 Affiliate 佣金分别统计';
CREATE INDEX IF NOT EXISTS idx_ad_clicks_creative ON public.ad_clicks (creative_id, created_at DESC);

-- ----------------------------------------------------------- 17. 广告账单
CREATE TABLE IF NOT EXISTS public.ad_billing_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advertiser_id uuid NOT NULL REFERENCES public.advertisers (id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.ad_campaigns (id) ON DELETE SET NULL,
  amount numeric(12, 2) NOT NULL,
  currency text NOT NULL DEFAULT 'USD',
  billing_type text NOT NULL CHECK (billing_type IN ('fixed', 'cpm', 'cpc')),
  period_start date,
  period_end date,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'overdue', 'void')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.ad_billing_records IS '广告账单记录';
CREATE INDEX IF NOT EXISTS idx_ad_billing_advertiser ON public.ad_billing_records (advertiser_id, created_at DESC);

-- ----------------------------------------------------------- 18. 资讯文章
CREATE TABLE IF NOT EXISTS public.news_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  summary text,
  content text,
  source text,
  author text,
  published_at timestamptz,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  views integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.news_articles IS '资讯文章';
CREATE INDEX IF NOT EXISTS idx_news_articles_published ON public.news_articles (published_at DESC) WHERE status = 'published';

-- ----------------------------------------------------------- 19. 公告
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  summary text,
  content text,
  pinned boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.announcements IS '官方公告';
CREATE INDEX IF NOT EXISTS idx_announcements_published ON public.announcements (published_at DESC);

-- ----------------------------------------------------------- 20. 翻译
CREATE TABLE IF NOT EXISTS public.translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  locale text NOT NULL, -- zh-CN / en / ja / ko / zh-TW / th / es / fr
  key text NOT NULL,
  value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (locale, key)
);
COMMENT ON TABLE public.translations IS '翻译：九种语言的词条，缺失时用 zh-CN 兜底';
CREATE INDEX IF NOT EXISTS idx_translations_locale ON public.translations (locale, key);

-- ----------------------------------------------------------- 21. 埋点事件
CREATE TABLE IF NOT EXISTS public.analytics_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  event_name text NOT NULL,
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.analytics_events IS '埋点事件：页面浏览、搜索等行为统计';
CREATE INDEX IF NOT EXISTS idx_analytics_events_name ON public.analytics_events (event_name, created_at DESC);

-- ----------------------------------------------------------- 22. 管理员角色
CREATE TABLE IF NOT EXISTS public.admin_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'editor', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
COMMENT ON TABLE public.admin_roles IS '管理员角色：admin / editor / viewer';

-- ----------------------------------------------------------- 23. 管理员审计日志
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text,
  target_id text,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.admin_audit_logs IS '管理员审计日志：后台操作留痕';
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_admin ON public.admin_audit_logs (admin_id, created_at DESC);

-- ----------------------------------------------------------- 24. 接口配置
CREATE TABLE IF NOT EXISTS public.api_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE, -- 如 etherscan_api_key、链上数据源配置键名
  provider text NOT NULL, -- btc / eth / tron / bsc / solana / etherscan 等
  value_encrypted text, -- 密钥只存服务端环境变量或加密存储，绝不写进前端代码
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.api_configs IS '接口配置：五链浏览器数据源与第三方 API 配置，密钥仅服务端使用';

-- ------------------------------------------------- updated_at 触发器
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'platform_categories', 'platforms', 'platform_links',
    'community_links', 'site_categories', 'site_submissions', 'site_comments',
    'ad_slots', 'advertisers', 'ad_campaigns', 'ad_creatives',
    'ad_billing_records', 'news_articles', 'announcements', 'translations',
    'admin_roles', 'api_configs'
  ] LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I; ' ||
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I ' ||
      'FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      t, t, t, t
    );
  END LOOP;
END $$;

-- ============================================================================
-- RLS 策略
-- 注意：Supabase 中 service_role 默认绕过 RLS；以下对 service_role 的策略
-- 为显式声明，便于审计。普通用户（anon / authenticated）对公开表仅 SELECT，
-- 对后台表无任何策略（即不可读写）；profiles 仅本人读写。
-- ============================================================================

-- 公开只读表：anon / authenticated 可 SELECT，写操作仅 service_role
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'platform_categories', 'platforms', 'platform_links', 'community_links',
    'site_categories', 'site_submissions', 'site_comments', 'news_articles',
    'announcements', 'translations', 'ad_slots', 'ad_creatives'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.%I; ' ||
      'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (true);',
      'read_' || t, t, 'read_' || t, t
    );
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.%I; ' ||
      'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
      'service_' || t, t, 'service_' || t, t
    );
  END LOOP;
END $$;

-- 后台表：普通用户无策略（不可读写），仅 service_role 操作
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'advertisers', 'ad_campaigns', 'ad_impressions', 'ad_clicks',
    'ad_billing_records', 'admin_roles', 'admin_audit_logs', 'api_configs'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.%I; ' ||
      'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
      'service_' || t, t, 'service_' || t, t
    );
  END LOOP;
END $$;

-- profiles：仅本人读写
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS read_own_profile ON public.profiles;
CREATE POLICY read_own_profile ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);
DROP POLICY IF EXISTS update_own_profile ON public.profiles;
CREATE POLICY update_own_profile ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS insert_own_profile ON public.profiles;
CREATE POLICY insert_own_profile ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS service_profiles ON public.profiles;
CREATE POLICY service_profiles ON public.profiles
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 补充：趣站投稿与广告素材仅公开已审核内容（覆盖上面 USING (true) 的通用读策略）
DROP POLICY IF EXISTS read_site_submissions ON public.site_submissions;
CREATE POLICY read_site_submissions ON public.site_submissions
  FOR SELECT TO anon, authenticated USING (status = 'approved');
DROP POLICY IF EXISTS read_ad_creatives ON public.ad_creatives;
CREATE POLICY read_ad_creatives ON public.ad_creatives
  FOR SELECT TO anon, authenticated USING (status = 'approved');

-- user_favorites：仅本人读写自己的收藏
ALTER TABLE public.user_favorites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS own_favorites ON public.user_favorites;
CREATE POLICY own_favorites ON public.user_favorites
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS service_user_favorites ON public.user_favorites;
CREATE POLICY service_user_favorites ON public.user_favorites
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- site_comments：所有人可读已审核评论；登录用户可发表自己的评论
ALTER TABLE public.site_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS read_site_comments ON public.site_comments;
CREATE POLICY read_site_comments ON public.site_comments
  FOR SELECT TO anon, authenticated USING (status = 'approved');
DROP POLICY IF EXISTS insert_own_comment ON public.site_comments;
CREATE POLICY insert_own_comment ON public.site_comments
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS service_site_comments ON public.site_comments;
CREATE POLICY service_site_comments ON public.site_comments
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- click_events / analytics_events：登录用户可写入自己的事件，普通用户不可读他人数据
ALTER TABLE public.click_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS insert_click_events ON public.click_events;
CREATE POLICY insert_click_events ON public.click_events
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id OR user_id IS NULL);
DROP POLICY IF EXISTS service_click_events ON public.click_events;
CREATE POLICY service_click_events ON public.click_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS insert_analytics_events ON public.analytics_events;
CREATE POLICY insert_analytics_events ON public.analytics_events
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id OR user_id IS NULL);
DROP POLICY IF EXISTS service_analytics_events ON public.analytics_events;
CREATE POLICY service_analytics_events ON public.analytics_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);
