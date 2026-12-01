-- ============================================================================
-- JB8.ai — 种子数据（Supabase SQL Editor 中在 schema.sql 之后执行）
-- 与 lib/data/platforms.ts、lib/data/communities.ts、lib/data/ads.ts 一致。
-- 全部使用 ON CONFLICT DO NOTHING，可重复执行。
--
-- DEX 第 10 家已确认：Aster（用户 2026-11-25 补充决定），官方网站
-- https://www.asterdex.com（Wikipedia / OKX 上币公告 / LinkedIn 核验一致；
-- 注意 asterdex-dex.com 不是官方网站，不要使用）。
-- 平台总数：CEX 15 + DEX 13 + Casino 15 = 43 家真实平台（30 家原有 + 2026-11-27 扩容 14 家；GMGN 已于 2026-11-27 下线，BK8 已于 2026-11-28 下线）。
-- ============================================================================

-- ------------------------------------------------------------ 平台分类（3 条）
INSERT INTO public.platform_categories (slug, name, description, sort_order, active)
VALUES
  ('cex', 'CEX', '中心化交易所', 1, true),
  ('dex', 'Chain DEX', '去中心化交易所与钱包', 2, true),
  ('casino', 'Crypto Casino', '加密娱乐平台', 3, true)
ON CONFLICT (slug) DO NOTHING;

-- ------------------------------------------------------------ 平台（43 家真实平台）
-- affiliate_url 一律留空（2026-11-28 链接兜底组：真实 Affiliate 链接到位
-- 之前不填官方域名 + jb8 UTM 的占位链接；对外跳转由 /api/affiliate/click
-- 兜底到 official_url，真实合作链接须申请获批后在后台替换）。
INSERT INTO public.platforms
  (slug, name, category, tagline, description, official_url, affiliate_url, featured, sort_order, active, chains)
VALUES
  -- CEX（10 家）
  ('binance', 'Binance', 'cex', 'Global crypto exchange', '全球规模较大的加密资产交易平台之一，提供现货与衍生品等多种交易服务，支持多语种界面。', 'https://www.binance.com', '', true, 1, true, '{}'),
  ('okx', 'OKX', 'cex', 'Crypto exchange and Web3 wallet', '提供现货、衍生品交易与 Web3 钱包服务的加密资产平台，覆盖全球多个市场。', 'https://www.okx.com', '', true, 2, true, '{}'),
  ('bybit', 'Bybit', 'cex', 'Crypto derivatives and spot exchange', '以衍生品交易见长的加密资产交易平台，同时提供现货交易与理财等服务。', 'https://www.bybit.com', '', true, 3, true, '{}'),
  ('coinbase', 'Coinbase', 'cex', 'US-listed crypto exchange', '美国上市的加密资产交易平台，提供现货交易与托管等服务，合规化程度较高。', 'https://www.coinbase.com', '', true, 4, true, '{}'),
  ('kraken', 'Kraken', 'cex', 'Established crypto exchange', '成立较早的加密资产交易平台，提供现货与期货等交易服务，面向全球用户。', 'https://www.kraken.com', '', true, 5, true, '{}'),
  ('upbit', 'Upbit', 'cex', 'Korea-leading crypto exchange', '韩国主要的加密资产交易平台之一，提供多种加密资产的现货交易服务。', 'https://upbit.com', '', true, 6, true, '{}'),
  ('bitget', 'Bitget', 'cex', 'Crypto exchange with copy trading', '提供现货、合约与跟单等服务的加密资产交易平台，面向全球用户。', 'https://www.bitget.com', '', false, 7, true, '{}'),
  ('kucoin', 'KuCoin', 'cex', 'Altcoin-friendly crypto exchange', '上线币种较为丰富的加密资产交易平台，提供现货与合约等多种交易服务。', 'https://www.kucoin.com', '', false, 8, true, '{}'),
  ('gate-io', 'Gate.io', 'cex', 'Crypto exchange with broad listings', '提供现货、合约与理财等服务的加密资产交易平台，上线资产种类较多。', 'https://www.gate.io', '', false, 9, true, '{}'),
  ('cwallet', 'Cwallet（1000X）', 'cex', 'Crypto wallet and exchange', '提供钱包与交易服务的加密资产平台，需求书中标注为 Cwallet（1000X）。', 'https://cwallet.com', '', false, 10, true, '{}'),
  -- DEX（9 家；GMGN 已于 2026-11-27 下线，Aster 保留）
  ('1inch', '1inch', 'dex', 'DEX aggregator', '去中心化交易聚合器，聚合多家去中心化交易所的流动性，帮助用户寻找较优兑换路径。', 'https://1inch.io', '', false, 11, true, ARRAY['Ethereum', 'BNB Chain', 'Polygon', 'Arbitrum', 'Optimism']),
  ('pancakeswap', 'Pancake', 'dex', 'AMM DEX on BNB Chain', '基于自动做市商机制的去中心化交易所，起源于 BNB Chain，提供兑换与流动性服务。', 'https://pancake.xyz', '', false, 12, true, ARRAY['BNB Chain', 'Ethereum', 'Arbitrum']),
  ('gmx', 'GMX', 'dex', 'Decentralized perpetual exchange', '去中心化永续合约交易平台，用户可通过自托管钱包直接在链上进行杠杆交易。', 'https://gmx.io', '', false, 13, true, ARRAY['Arbitrum', 'Avalanche']),
  ('uniswap', 'Uniswap', 'dex', 'Leading AMM DEX', '最具代表性的自动做市商去中心化交易所之一，支持多条链上的代币兑换与流动性提供。', 'https://uniswap.org', '', false, 14, true, ARRAY['Ethereum', 'Polygon', 'Arbitrum', 'Optimism', 'Base']),
  ('hyperliquid', 'Hyperliquid', 'dex', 'On-chain perpetual exchange', '专注于链上永续合约交易的去中心化交易平台，运行于自有 Layer 1 链上。', 'https://hyperliquid.xyz', '', false, 15, true, ARRAY['Hyperliquid']),
  ('tokenpocket', 'TokenPocket', 'dex', 'Multi-chain self-custody wallet', '多链自托管钱包，支持多条公链的资产管理与去中心化应用访问，私钥由用户自行保管。', 'https://www.tokenpocket.pro', '', false, 17, true, ARRAY['Ethereum', 'BNB Chain', 'Solana', 'Tron']),
  ('imtoken', 'imToken', 'dex', 'Self-custody crypto wallet', '自托管加密资产钱包，支持多链资产管理与去中心化应用，私钥由用户自行保管。', 'https://token.im', '', false, 18, true, ARRAY['Ethereum', 'Bitcoin', 'Tron']),
  ('metamask', 'MetaMask', 'dex', 'Self-custody wallet for Web3', '广为使用的自托管加密资产钱包，以浏览器扩展与移动应用提供 Web3 入口。', 'https://metamask.io', '', false, 19, true, ARRAY['Ethereum', 'BNB Chain', 'Polygon', 'Arbitrum']),
  ('aster', 'Aster', 'dex', 'Decentralized perpetual exchange', '去中心化永续合约交易平台，提供现货与永续合约交易，支持多条链，无需托管资产即可交易。', 'https://www.asterdex.com', '', false, 20, true, ARRAY['BNB Chain', 'Ethereum', 'Solana', 'Arbitrum']),
  -- Crypto Casino（10 家）
  ('bc-game', 'BC.GAME', 'casino', 'Crypto casino and sportsbook', '支持加密资产的在线娱乐平台，提供多种游戏与体育竞猜服务，请遵守当地法律与年龄要求。', 'https://bc.game', '', false, 20, true, '{}'),
  ('stake', 'Stake', 'casino', 'Crypto casino and sportsbook', '知名的加密资产娱乐平台，提供多种游戏与体育竞猜服务，请遵守当地法律与年龄要求。', 'https://stake.com', '', false, 21, true, '{}'),
  ('shuffle', 'Shuffle', 'casino', 'Crypto casino', '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。', 'https://shuffle.com', '', false, 22, true, '{}'),
  ('thrill', 'Thrill', 'casino', 'Crypto casino', '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。', 'https://thrill.com', '', false, 23, true, '{}'),
  ('betfury', 'Betfury', 'casino', 'Crypto casino', '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。', 'https://betfury.com', '', false, 25, true, '{}'),
  ('betpanda', 'Betpanda', 'casino', 'Crypto casino and sportsbook', '支持加密资产的在线娱乐平台，提供游戏与体育竞猜服务，请遵守当地法律与年龄要求。', 'https://betpanda.io', '', false, 26, true, '{}'),
  ('rainbet', 'Rainbet', 'casino', 'Crypto casino', '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。', 'https://rainbet.com', '', false, 27, true, '{}'),
  ('cloudbet', 'Cloudbet', 'casino', 'Crypto casino and sportsbook', '较早支持加密资产的在线娱乐平台，提供游戏与体育竞猜服务，请遵守当地法律与年龄要求。', 'https://www.cloudbet.com', '', false, 28, true, '{}'),
  ('dexsport', 'Dexsport', 'casino', 'Decentralized sports betting', '去中心化体育竞猜平台，基于智能合约运行，请遵守当地法律与年龄要求。', 'https://dexsport.io', '', false, 29, true, '{}'),
  ('roobet', 'Roobet', 'casino', 'Crypto casino', '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。', 'https://roobet.com', '', false, 30, true, '{}'),
  ('mexc', 'MEXC', 'cex', '全球化加密资产交易平台，现货与衍生品品类齐全，新人礼包最高 10,000 USDT。', '成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面。', 'https://www.mexc.com', '', false, 31, true, '{}'),
  ('htx', 'HTX', 'cex', '老牌全球加密资产交易平台（原火币），现货与合约交易。', '原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台，提供现货与合约交易服务。', 'https://www.htx.com', '', false, 32, true, '{}'),
  ('bingx', 'BingX', 'cex', '全球加密资产交易平台，以跟单交易见长。', '2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长。', 'https://www.bingx.com', '', false, 33, true, '{}'),
  ('coinex', 'CoinEx', 'cex', '全球加密资产交易平台，提供现货与衍生品交易服务。', '2017 年成立的全球加密资产交易平台，提供现货与衍生品交易服务。', 'https://www.coinex.com', '', false, 34, true, '{}'),
  ('phemex', 'Phemex', 'cex', '全球加密资产交易平台，2019 年成立，合约与现货交易。', '2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明，提供合约与现货交易服务。2025 年 1 月曾发生约 8,500 万美元安全事件。', 'https://www.phemex.com', '', false, 35, true, '{}'),
  ('dydx', 'dYdX', 'dex', '去中心化永续合约交易平台，交易在链上结算。', '去中心化永续合约交易平台，交易在链上结算；美国/加拿大等受限地区不可用。', 'https://dydx.trade', '', false, 36, true, '{}'),
  ('jupiter', 'Jupiter', 'dex', 'Solana 生态去中心化交易聚合器，聚合多家 DEX 流动性。', 'Solana 生态去中心化交易聚合器，聚合多个去中心化交易所的流动性，帮助用户获得更优兑换价格。', 'https://jup.ag', '', false, 37, true, '{}'),
  ('lighter', 'Lighter', 'dex', '零知识证明二层永续与现货去中心化交易平台。', '基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线。', 'https://lighter.xyz', '', false, 38, true, '{}'),
  ('paradex', 'Paradex', 'dex', 'Starknet 生态永续合约去中心化交易平台。', 'Starknet 生态永续合约去中心化交易平台，2023 年上线。', 'https://paradex.trade', '', false, 39, true, '{}'),
  ('duelbits', 'Duelbits', 'casino', '加密娱乐场与体育博彩平台，5,000+ 游戏，迎新免费旋转与返水奖励。', '加密娱乐场与体育博彩平台，提供 4,000–5,000+ 游戏；新人活动 Rookie Rush 含 500 次免费旋转与 100 美元免费投注，另有 Ace''s Rewards 返水奖励。', 'https://duelbits.io', '', false, 40, true, '{}'),
  ('rollbit', 'Rollbit', 'casino', '加密娱乐场与 1000 倍杠杆交易平台，首日 15% 返水。', '加密娱乐场与交易平台，提供 10,000+ 娱乐场游戏与最高 1000 倍杠杆期货；注册后首 24 小时 15% 返水，之后 5% 持续返水。', 'https://rollbit.com', '', false, 41, true, '{}'),
  ('gamdom', 'Gamdom', 'casino', '加密娱乐场平台，注册 7 天 15% 返水。', '加密娱乐场平台；注册后 7 天内 15% 返水（须在注册后 6 小时内激活，返水无流水要求）。', 'https://gamdom.com', '', false, 42, true, '{}'),
  ('sportsbet', 'Sportsbet.io', 'casino', '加密体育博彩与娱乐场平台，2016 年成立，首存 100% 最高 300 USDT。', 'Yolo Group 旗下加密体育博彩与娱乐场平台，2016 年成立；首存 100% 匹配最高 300 USDT（体育或娱乐场）。', 'https://sportsbet.io', '', false, 43, true, '{}'),
  ('fortunejack', 'FortuneJack', 'casino', '老牌比特币娱乐场与体育博彩平台，2014 年成立，迎新免费旋转与免费投注。', '2014 年成立的老牌比特币娱乐场与体育博彩平台；娱乐场迎新分 4 项任务，免费旋转共最高 5,000 次，体育免费投注最高 200 美元。', 'https://fortunejack.com', '', false, 44, true, '{}')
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

-- ------------------------------------------------------------ 广告位（A–F）
INSERT INTO public.ad_slots (code, name, placement, sizes, active)
VALUES
  ('A', '浏览器地址详情右侧', '浏览器地址详情页右侧；交易、Token、区块详情页可独立配置', ARRAY['300x250', '300x600'], true),
  ('B', '首页 Banner', '首页 Banner、精选合作广告', ARRAY['970x250', '728x90'], true),
  ('C', '分类页', 'CEX、DEX、Crypto Casino 分类页', ARRAY['728x90', '970x90'], true),
  ('D', '详情页', '平台详情、趣站详情、资讯详情页', ARRAY['300x250', '336x280'], true),
  ('E', '移动端卡片', '手机端独立广告卡片 / 内容间广告，独立尺寸和位置', ARRAY['320x100', '300x250'], true)
ON CONFLICT (code) DO NOTHING;

-- ------------------------------------------- 广告主 + 活动 + 素材
-- 2026-11-25 质量审计已删除：此前此处种了一条虚构“示例广告主”及其活动与
-- 素材（slot B，target https://www.jb8.ai），等于用假广告冒充真实投放。
-- 广告只由后台人工创建；无广告时前台广告位直接隐藏。此处不再种任何广告数据。

-- ------------------------------------------------------------ 管理员角色
-- 注意：admin_roles.user_id 引用 profiles(id)，即 auth.users 的 id。
-- 以下三条为角色定义示例，须将 user_id 替换为真实管理员的 profiles id 后再执行；
-- 未替换时以下语句因外键约束会失败，不影响上面已插入的数据。
-- INSERT INTO public.admin_roles (user_id, role) VALUES
--   ('<admin-user-uuid>', 'admin'),
--   ('<editor-user-uuid>', 'editor'),
--   ('<viewer-user-uuid>', 'viewer')
-- ON CONFLICT (user_id, role) DO NOTHING;
