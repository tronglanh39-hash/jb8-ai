-- JB8.ai — D1 migration 026（测试广告组，2026-11-28）
-- 用户决定（2026-11-28 02:03）：广告位全部开启，放一张测试广告。
-- 本文件只建测试投放数据，不碰线上 D1：由集成组统一应用，禁止直接
-- 对线上库执行。本地验证时只对本地 miniflare / wrangler --local 库执行。
--
-- 内容（处处明确标注“测试”，不得冒充真实商业投放）：
--   * 测试广告主：ad_creatives.advertiser = '测试广告主（TEST）'
--     （D1 没有独立 advertisers 表，广告主只以该文本字段记录）。
--   * 7 个广告位各一条测试活动/素材：A / B / C / D / E / F / COMMUNITY_BANNER，
--     素材图为站内 public/ads/ 下的 JB8.ai 品牌测试创意（图上已印
--     “测试广告 / TEST”字样，无任何优惠或收益承诺）。F 为 2026-11-30
--     第二阶段新增的浮条专用位（全设备投放，与 E 位移动端卡片分开）。
--   * 弹窗：popup_ad 中文 + 英文各一行（migration-007 后每种语言一条），
--     同一条测试广告，位置 center，延迟 5 秒，每天最多 1 次，可关闭。
--   * 落地链接一律本站首页 https://jb8-ai.tronglanh39.workers.dev/zh-CN
--     （后台校验要求 http(s) 绝对地址，故不用相对路径 /）。
--   * 排期：2026-11-27 00:00:00Z 至 2027-05-28 23:59:59Z（6 个月测试窗，
--     到期自动下线；延长/停用在 /admin/ads 里改）。
--   * 频次/上限：不设 max_impressions / max_clicks（测试曝光不计收入）；
--     曝光/点击仍按既有口径写 ad_events（IP 哈希去重），报表数字为真实
--     记录，测试流量不产生收入数据。
--   * 幂等：固定 id + INSERT OR IGNORE，重复应用不产生重复行。
--
-- 前置迁移：d1-schema.sql（ad_slots / ad_creatives / ad_campaigns 表）、
--   migration-003-v38.sql（popup_ad 表）、migration-007-locale-columns.sql
--   （popup_ad 主键改为 (id, locale)）、migration-009（COMMUNITY_BANNER
--   广告位定义，本文件用 INSERT OR IGNORE 再确保一次）。

-- ------------------------------------------------------------ 广告位（确保存在且开启）
INSERT OR IGNORE INTO ad_slots (id, code, name, placement, sizes, device, active, created_at, updated_at)
VALUES
  ('slot-a', 'A', '浏览器地址详情右侧', '浏览器地址详情页右侧；交易、Token、区块详情页可独立配置', '["300x250","300x600"]', 'all', 1, datetime('now'), datetime('now')),
  ('slot-b', 'B', '首页 Banner', '首页 Banner、精选合作广告', '["970x250","728x90"]', 'all', 1, datetime('now'), datetime('now')),
  ('slot-c', 'C', '分类页', 'CEX、DEX、Crypto Casino 分类页', '["728x90","970x250"]', 'all', 1, datetime('now'), datetime('now')),
  ('slot-d', 'D', '详情页', '平台详情、趣站详情、资讯详情页', '["300x250","336x280"]', 'all', 1, datetime('now'), datetime('now')),
  ('slot-e', 'E', '移动端卡片', '手机端独立广告卡片 / 内容间广告，独立尺寸和位置', '["320x100","300x250"]', 'all', 1, datetime('now'), datetime('now')),
  ('slot-f', 'F', '底部悬浮广告条', '全站底部悬浮横条（仅浮条使用，不与任何卡片位共用）', '["720x66","100%x109"]', 'all', 1, datetime('now'), datetime('now')),
  ('slot-community-banner', 'COMMUNITY_BANNER', '趣社区置顶横幅', '趣社区列表页与详情页顶部', '["970x250","728x90"]', 'all', 1, datetime('now'), datetime('now'));

-- ------------------------------------------------------------ 测试素材（已审核 approved）
-- 宽幅 1200x300：B / C / E / COMMUNITY_BANNER / 弹窗；
-- 卡片 600x500：A（300x250 / 300x600）/ D（300x250 / 336x280）。
INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, image_data, target_url, locale, status, version, created_at, updated_at)
VALUES
  ('cr-test-a', 'slot-a', '测试广告主（TEST）', '测试广告 TEST — JB8.ai', '测试素材，非真实商业投放；无任何优惠或收益承诺。Test creative — not a real ad; no offer.', 'https://jb8-ai.tronglanh39.workers.dev/ads/jb8-test-ad-card.svg', '', 'https://jb8-ai.tronglanh39.workers.dev/zh-CN', 'zh-CN', 'approved', 1, datetime('now'), datetime('now')),
  ('cr-test-b', 'slot-b', '测试广告主（TEST）', '测试广告 TEST — JB8.ai', '测试素材，非真实商业投放；无任何优惠或收益承诺。Test creative — not a real ad; no offer.', 'https://jb8-ai.tronglanh39.workers.dev/ads/jb8-test-ad-banner.svg', '', 'https://jb8-ai.tronglanh39.workers.dev/zh-CN', 'zh-CN', 'approved', 1, datetime('now'), datetime('now')),
  ('cr-test-c', 'slot-c', '测试广告主（TEST）', '测试广告 TEST — JB8.ai', '测试素材，非真实商业投放；无任何优惠或收益承诺。Test creative — not a real ad; no offer.', 'https://jb8-ai.tronglanh39.workers.dev/ads/jb8-test-ad-banner.svg', '', 'https://jb8-ai.tronglanh39.workers.dev/zh-CN', 'zh-CN', 'approved', 1, datetime('now'), datetime('now')),
  ('cr-test-d', 'slot-d', '测试广告主（TEST）', '测试广告 TEST — JB8.ai', '测试素材，非真实商业投放；无任何优惠或收益承诺。Test creative — not a real ad; no offer.', 'https://jb8-ai.tronglanh39.workers.dev/ads/jb8-test-ad-card.svg', '', 'https://jb8-ai.tronglanh39.workers.dev/zh-CN', 'zh-CN', 'approved', 1, datetime('now'), datetime('now')),
  ('cr-test-e', 'slot-e', '测试广告主（TEST）', '测试广告 TEST — JB8.ai', '测试素材，非真实商业投放；无任何优惠或收益承诺。Test creative — not a real ad; no offer.', 'https://jb8-ai.tronglanh39.workers.dev/ads/jb8-test-ad-banner.svg', '', 'https://jb8-ai.tronglanh39.workers.dev/zh-CN', 'zh-CN', 'approved', 1, datetime('now'), datetime('now')),
  ('cr-test-f', 'slot-f', '测试广告主（TEST）', '测试广告 TEST — JB8.ai', '测试素材，非真实商业投放；无任何优惠或收益承诺。Test creative — not a real ad; no offer.', 'https://jb8-ai.tronglanh39.workers.dev/ads/jb8-test-ad-banner.svg', '', 'https://jb8-ai.tronglanh39.workers.dev/zh-CN', 'zh-CN', 'approved', 1, datetime('now'), datetime('now')),
  ('cr-test-community-banner', 'slot-community-banner', '测试广告主（TEST）', '测试广告 TEST — JB8.ai', '测试素材，非真实商业投放；无任何优惠或收益承诺。Test creative — not a real ad; no offer.', 'https://jb8-ai.tronglanh39.workers.dev/ads/jb8-test-ad-banner.svg', '', 'https://jb8-ai.tronglanh39.workers.dev/zh-CN', 'zh-CN', 'approved', 1, datetime('now'), datetime('now'));

-- ------------------------------------------------------------ 测试活动（active，全语言）
-- E 只投移动端（device='mobile'）；其余全设备。locale='' 表示全部语言
-- （创意本身为中英双语，图上同时印“测试广告 / TEST AD”）。
INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country, max_impressions, max_clicks, freq_cap_per_day, created_by, created_at, updated_at)
VALUES
  ('camp-test-a', '测试活动：浏览器详情右侧 A（TEST）', 'slot-a', 'cr-test-a', 'active', '2026-11-27T00:00:00.000Z', '2027-05-28T23:59:59.000Z', 10, 1, 'all', '', '', NULL, NULL, NULL, 'test-ads-group', datetime('now'), datetime('now')),
  ('camp-test-b', '测试活动：首页 Banner B（TEST）', 'slot-b', 'cr-test-b', 'active', '2026-11-27T00:00:00.000Z', '2027-05-28T23:59:59.000Z', 10, 1, 'all', '', '', NULL, NULL, NULL, 'test-ads-group', datetime('now'), datetime('now')),
  ('camp-test-c', '测试活动：分类页 C（TEST）', 'slot-c', 'cr-test-c', 'active', '2026-11-27T00:00:00.000Z', '2027-05-28T23:59:59.000Z', 10, 1, 'all', '', '', NULL, NULL, NULL, 'test-ads-group', datetime('now'), datetime('now')),
  ('camp-test-d', '测试活动：详情页 D（TEST）', 'slot-d', 'cr-test-d', 'active', '2026-11-27T00:00:00.000Z', '2027-05-28T23:59:59.000Z', 10, 1, 'all', '', '', NULL, NULL, NULL, 'test-ads-group', datetime('now'), datetime('now')),
  ('camp-test-e', '测试活动：移动端卡片 E（TEST）', 'slot-e', 'cr-test-e', 'active', '2026-11-27T00:00:00.000Z', '2027-05-28T23:59:59.000Z', 10, 1, 'mobile', '', '', NULL, NULL, NULL, 'test-ads-group', datetime('now'), datetime('now')),
  ('camp-test-f', '测试活动：底部悬浮广告条 F（TEST）', 'slot-f', 'cr-test-f', 'active', '2026-11-27T00:00:00.000Z', '2027-05-28T23:59:59.000Z', 10, 1, 'all', '', '', NULL, NULL, NULL, 'test-ads-group', datetime('now'), datetime('now')),
  ('camp-test-community-banner', '测试活动：趣社区置顶横幅 COMMUNITY_BANNER（TEST）', 'slot-community-banner', 'cr-test-community-banner', 'active', '2026-11-27T00:00:00.000Z', '2027-05-28T23:59:59.000Z', 10, 1, 'all', '', '', NULL, NULL, NULL, 'test-ads-group', datetime('now'), datetime('now'));

-- ------------------------------------------------------------ 测试弹窗（每种语言一条，同一条广告）
-- 位置 center（主页中央），延迟 5 秒，frequency='day'（每天最多 1 次），
-- pages='home'（仅首页），devices='all'，trigger='delay'，可关闭。
INSERT INTO popup_ad
  (id, locale, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled, created_at, updated_at)
VALUES
  ('popup', 'zh-CN', '测试弹窗广告（TEST）', '测试素材，非真实商业投放；无任何优惠或收益承诺。Test creative — not a real ad; no offer.', 'https://jb8-ai.tronglanh39.workers.dev/ads/jb8-test-ad-banner.svg', 'https://jb8-ai.tronglanh39.workers.dev/zh-CN', 'utm_source=jb8_test&utm_medium=popup&utm_campaign=test_ads_20261128', 'center', 5, 'day', 'home', 'all', 'delay', '2026-11-27T00:00:00.000Z', '2027-05-28T23:59:59.000Z', 1, datetime('now'), datetime('now')),
  ('popup', 'en', 'Test Popup Ad (TEST)', 'Test creative — not a real ad; no offer. 测试素材，非真实商业投放；无任何优惠或收益承诺。', 'https://jb8-ai.tronglanh39.workers.dev/ads/jb8-test-ad-banner.svg', 'https://jb8-ai.tronglanh39.workers.dev/zh-CN', 'utm_source=jb8_test&utm_medium=popup&utm_campaign=test_ads_20261128', 'center', 5, 'day', 'home', 'all', 'delay', '2026-11-27T00:00:00.000Z', '2027-05-28T23:59:59.000Z', 1, datetime('now'), datetime('now'))
ON CONFLICT(id, locale) DO UPDATE SET
  title = excluded.title, body = excluded.body, image_url = excluded.image_url,
  target_url = excluded.target_url, utm = excluded.utm, position = excluded.position,
  delay_seconds = excluded.delay_seconds, frequency = excluded.frequency,
  pages = excluded.pages, devices = excluded.devices, trigger = excluded.trigger,
  starts_at = excluded.starts_at, ends_at = excluded.ends_at, enabled = excluded.enabled,
  updated_at = excluded.updated_at;
