-- ============================================================================
-- JB8.ai — 种子数据（Supabase SQL Editor 中在 schema.sql 之后执行）
-- 与 lib/data/platforms.ts、lib/data/communities.ts、lib/data/ads.ts 一致。
-- 全部使用 ON CONFLICT DO NOTHING，可重复执行。
--
-- DEX 第 10 家已确认：Aster（用户 2026-11-25 补充决定），官方网站
-- https://www.asterdex.com（Wikipedia / OKX 上币公告 / LinkedIn 核验一致；
-- 注意 asterdex-dex.com 不是官方网站，不要使用）。
-- 平台总数：CEX 10 + DEX 10 + Casino 11 = 31 家真实平台。
-- ============================================================================

-- ------------------------------------------------------------ 平台分类（3 条）
INSERT INTO public.platform_categories (slug, name, description, sort_order, active)
VALUES
  ('cex', 'CEX', '中心化交易所', 1, true),
  ('dex', 'Chain DEX', '去中心化交易所与钱包', 2, true),
  ('casino', 'Crypto Casino', '加密娱乐平台', 3, true)
ON CONFLICT (slug) DO NOTHING;

-- ------------------------------------------------------------ 平台（31 家真实平台）
-- affiliate_url 均为占位链接（官方域名 + UTM），上线前须替换为真实合作链接。
INSERT INTO public.platforms
  (slug, name, category, tagline, description, official_url, affiliate_url, featured, sort_order, active, chains)
VALUES
  -- CEX（10 家）
  ('binance', 'Binance', 'cex', 'Global crypto exchange', '全球规模较大的加密资产交易平台之一，提供现货与衍生品等多种交易服务，支持多语种界面。', 'https://www.binance.com', 'https://www.binance.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-binance', true, 1, true, '{}'),
  ('okx', 'OKX', 'cex', 'Crypto exchange and Web3 wallet', '提供现货、衍生品交易与 Web3 钱包服务的加密资产平台，覆盖全球多个市场。', 'https://www.okx.com', 'https://www.okx.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-okx', true, 2, true, '{}'),
  ('bybit', 'Bybit', 'cex', 'Crypto derivatives and spot exchange', '以衍生品交易见长的加密资产交易平台，同时提供现货交易与理财等服务。', 'https://www.bybit.com', 'https://www.bybit.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-bybit', true, 3, true, '{}'),
  ('coinbase', 'Coinbase', 'cex', 'US-listed crypto exchange', '美国上市的加密资产交易平台，提供现货交易与托管等服务，合规化程度较高。', 'https://www.coinbase.com', 'https://www.coinbase.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-coinbase', true, 4, true, '{}'),
  ('kraken', 'Kraken', 'cex', 'Established crypto exchange', '成立较早的加密资产交易平台，提供现货与期货等交易服务，面向全球用户。', 'https://www.kraken.com', 'https://www.kraken.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-kraken', true, 5, true, '{}'),
  ('upbit', 'Upbit', 'cex', 'Korea-leading crypto exchange', '韩国主要的加密资产交易平台之一，提供多种加密资产的现货交易服务。', 'https://upbit.com', 'https://upbit.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-upbit', true, 6, true, '{}'),
  ('bitget', 'Bitget', 'cex', 'Crypto exchange with copy trading', '提供现货、合约与跟单等服务的加密资产交易平台，面向全球用户。', 'https://www.bitget.com', 'https://www.bitget.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-bitget', false, 7, true, '{}'),
  ('kucoin', 'KuCoin', 'cex', 'Altcoin-friendly crypto exchange', '上线币种较为丰富的加密资产交易平台，提供现货与合约等多种交易服务。', 'https://www.kucoin.com', 'https://www.kucoin.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-kucoin', false, 8, true, '{}'),
  ('gate-io', 'Gate.io', 'cex', 'Crypto exchange with broad listings', '提供现货、合约与理财等服务的加密资产交易平台，上线资产种类较多。', 'https://www.gate.io', 'https://www.gate.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-gate-io', false, 9, true, '{}'),
  ('cwallet', 'Cwallet（1000X）', 'cex', 'Crypto wallet and exchange', '提供钱包与交易服务的加密资产平台，需求书中标注为 Cwallet（1000X）。', 'https://cwallet.com', 'https://cwallet.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-cwallet', false, 10, true, '{}'),
  -- DEX（10 家，第 10 家 Aster 已确认）
  ('1inch', '1inch', 'dex', 'DEX aggregator', '去中心化交易聚合器，聚合多家去中心化交易所的流动性，帮助用户寻找较优兑换路径。', 'https://1inch.io', 'https://1inch.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-1inch', false, 11, true, ARRAY['Ethereum', 'BNB Chain', 'Polygon', 'Arbitrum', 'Optimism']),
  ('pancakeswap', 'PancakeSwap', 'dex', 'AMM DEX on BNB Chain', '基于自动做市商机制的去中心化交易所，起源于 BNB Chain，提供兑换与流动性服务。', 'https://pancakeswap.finance', 'https://pancakeswap.finance?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-pancakeswap', false, 12, true, ARRAY['BNB Chain', 'Ethereum', 'Arbitrum']),
  ('gmx', 'GMX', 'dex', 'Decentralized perpetual exchange', '去中心化永续合约交易平台，用户可通过自托管钱包直接在链上进行杠杆交易。', 'https://gmx.io', 'https://gmx.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-gmx', false, 13, true, ARRAY['Arbitrum', 'Avalanche']),
  ('uniswap', 'Uniswap', 'dex', 'Leading AMM DEX', '最具代表性的自动做市商去中心化交易所之一，支持多条链上的代币兑换与流动性提供。', 'https://uniswap.org', 'https://uniswap.org?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-uniswap', false, 14, true, ARRAY['Ethereum', 'Polygon', 'Arbitrum', 'Optimism', 'Base']),
  ('hyperliquid', 'Hyperliquid', 'dex', 'On-chain perpetual exchange', '专注于链上永续合约交易的去中心化交易平台，运行于自有 Layer 1 链上。', 'https://hyperliquid.xyz', 'https://hyperliquid.xyz?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-hyperliquid', false, 15, true, ARRAY['Hyperliquid']),
  ('gmgn', 'GMGN', 'dex', 'Meme coin trading and analytics', '面向 Meme 币交易的链上交易与数据工具，提供代币行情、聪明钱追踪等参考信息。', 'https://gmgn.ai', 'https://gmgn.ai?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-gmgn', false, 16, true, ARRAY['Solana', 'Ethereum', 'BNB Chain', 'Base']),
  ('tokenpocket', 'TokenPocket', 'dex', 'Multi-chain self-custody wallet', '多链自托管钱包，支持多条公链的资产管理与去中心化应用访问，私钥由用户自行保管。', 'https://www.tokenpocket.pro', 'https://www.tokenpocket.pro?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-tokenpocket', false, 17, true, ARRAY['Ethereum', 'BNB Chain', 'Solana', 'Tron']),
  ('imtoken', 'imToken', 'dex', 'Self-custody crypto wallet', '自托管加密资产钱包，支持多链资产管理与去中心化应用，私钥由用户自行保管。', 'https://token.im', 'https://token.im?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-imtoken', false, 18, true, ARRAY['Ethereum', 'Bitcoin', 'Tron']),
  ('metamask', 'MetaMask', 'dex', 'Self-custody wallet for Web3', '广为使用的自托管加密资产钱包，以浏览器扩展与移动应用提供 Web3 入口。', 'https://metamask.io', 'https://metamask.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-metamask', false, 19, true, ARRAY['Ethereum', 'BNB Chain', 'Polygon', 'Arbitrum']),
  ('aster', 'Aster', 'dex', 'Decentralized perpetual exchange', '去中心化永续合约交易平台，提供现货与永续合约交易，支持多条链，无需托管资产即可交易。', 'https://www.asterdex.com', 'https://www.asterdex.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-aster', false, 20, true, ARRAY['BNB Chain', 'Ethereum', 'Solana', 'Arbitrum']),
  -- Crypto Casino（11 家）
  ('bc-game', 'BC.GAME', 'casino', 'Crypto casino and sportsbook', '支持加密资产的在线娱乐平台，提供多种游戏与体育竞猜服务，请遵守当地法律与年龄要求。', 'https://bc.game', 'https://bc.game?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-bc-game', false, 20, true, '{}'),
  ('stake', 'Stake', 'casino', 'Crypto casino and sportsbook', '知名的加密资产娱乐平台，提供多种游戏与体育竞猜服务，请遵守当地法律与年龄要求。', 'https://stake.com', 'https://stake.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-stake', false, 21, true, '{}'),
  ('shuffle', 'Shuffle', 'casino', 'Crypto casino', '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。', 'https://shuffle.com', 'https://shuffle.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-shuffle', false, 22, true, '{}'),
  ('thrill', 'Thrill', 'casino', 'Crypto casino', '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。', 'https://thrill.com', 'https://thrill.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-thrill', false, 23, true, '{}'),
  ('bk8', 'BK8', 'casino', 'Online casino and sportsbook', '面向亚洲市场的在线娱乐平台，提供游戏与体育竞猜服务，请遵守当地法律与年龄要求。', 'https://www.bk8.com', 'https://www.bk8.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-bk8', false, 24, true, '{}'),
  ('betfury', 'Betfury', 'casino', 'Crypto casino', '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。', 'https://betfury.com', 'https://betfury.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-betfury', false, 25, true, '{}'),
  ('betpanda', 'Betpanda', 'casino', 'Crypto casino and sportsbook', '支持加密资产的在线娱乐平台，提供游戏与体育竞猜服务，请遵守当地法律与年龄要求。', 'https://betpanda.io', 'https://betpanda.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-betpanda', false, 26, true, '{}'),
  ('rainbet', 'Rainbet', 'casino', 'Crypto casino', '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。', 'https://rainbet.com', 'https://rainbet.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-rainbet', false, 27, true, '{}'),
  ('cloudbet', 'Cloudbet', 'casino', 'Crypto casino and sportsbook', '较早支持加密资产的在线娱乐平台，提供游戏与体育竞猜服务，请遵守当地法律与年龄要求。', 'https://www.cloudbet.com', 'https://www.cloudbet.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-cloudbet', false, 28, true, '{}'),
  ('dexsport', 'Dexsport', 'casino', 'Decentralized sports betting', '去中心化体育竞猜平台，基于智能合约运行，请遵守当地法律与年龄要求。', 'https://dexsport.io', 'https://dexsport.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-dexsport', false, 29, true, '{}'),
  ('roobet', 'Roobet', 'casino', 'Crypto casino', '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。', 'https://roobet.com', 'https://roobet.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-roobet', false, 30, true, '{}')
ON CONFLICT (slug) DO NOTHING;

-- ------------------------------------------------------------ 社区（8 个，url 均为 NULL，enabled false）
INSERT INTO public.community_links (slug, name, url, enabled, sort_order)
VALUES
  ('telegram', 'Telegram', NULL, false, 1),
  ('tiktok', 'TikTok', NULL, false, 2),
  ('youtube', 'YouTube', NULL, false, 3),
  ('x', 'X', NULL, false, 4),
  ('facebook', 'Facebook', NULL, false, 5),
  ('instagram', 'Instagram', NULL, false, 6),
  ('threads', 'Threads', NULL, false, 7),
  ('whatsapp', 'WhatsApp', NULL, false, 8)
ON CONFLICT (slug) DO NOTHING;

-- ------------------------------------------------------------ 趣站分类（5 个）
INSERT INTO public.site_categories (slug, name, description, sort_order, active)
VALUES
  ('tools', '工具', '链上查询、行情与数据工具。', 1, true),
  ('news', '资讯', '行业资讯与市场动态。', 2, true),
  ('tutorials', '教程', '新手入门与使用教程。', 3, true),
  ('ecosystem', '生态', '公链与项目生态入口。', 4, true),
  ('announcements', '公告', 'JB8.ai 官方公告。', 5, true)
ON CONFLICT (slug) DO NOTHING;

-- ------------------------------------------------------------ 广告位（A–E）
INSERT INTO public.ad_slots (code, name, placement, sizes, active)
VALUES
  ('A', '浏览器地址详情右侧', '浏览器地址详情页右侧；交易、Token、区块详情页可独立配置', ARRAY['300x250', '300x600'], true),
  ('B', '首页 Banner', '首页 Banner、精选合作广告', ARRAY['970x250', '728x90'], true),
  ('C', '分类页', 'CEX、DEX、Crypto Casino 分类页', ARRAY['728x90', '970x90'], true),
  ('D', '详情页', '平台详情、趣站详情、资讯详情页', ARRAY['300x250', '336x280'], true),
  ('E', '移动端卡片', '手机端独立广告卡片 / 内容间广告，独立尺寸和位置', ARRAY['320x100', '300x250'], true)
ON CONFLICT (code) DO NOTHING;

-- ------------------------------------------- 广告主 + 活动 + 素材（各 1 条示例）
INSERT INTO public.advertisers (id, name, contact_email, status)
VALUES ('00000000-0000-0000-0000-000000000001', '示例广告主', 'ads@example.com', 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.ad_campaigns (id, advertiser_id, name, pricing_model, price, currency, status)
VALUES ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', '示例合作推广', 'fixed', 0.00, 'USD', 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.ad_creatives (id, campaign_id, slot_code, title, description, target_url, format, sponsored, status, priority)
VALUES ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000002', 'B', 'JB8.ai 精选合作伙伴', 'JB8.ai 首页精选合作推广，详情请访问合作方官方页面。', 'https://www.jb8.ai', 'banner', true, 'approved', 1)
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------ 管理员角色
-- 注意：admin_roles.user_id 引用 profiles(id)，即 auth.users 的 id。
-- 以下三条为角色定义示例，须将 user_id 替换为真实管理员的 profiles id 后再执行；
-- 未替换时以下语句因外键约束会失败，不影响上面已插入的数据。
-- INSERT INTO public.admin_roles (user_id, role) VALUES
--   ('<admin-user-uuid>', 'admin'),
--   ('<editor-user-uuid>', 'editor'),
--   ('<viewer-user-uuid>', 'viewer')
-- ON CONFLICT (user_id, role) DO NOTHING;
