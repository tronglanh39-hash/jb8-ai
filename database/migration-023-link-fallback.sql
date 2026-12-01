-- ============================================================================
-- JB8.ai — 链接兜底迁移 023（2026-11-28，链接兜底组）
--
-- 用户决定（2026-11-28 01:55）：真实 Affiliate 链接到位之前，全站所有
-- 平台/站点的对外链接一律用官方网址。本文件只做两件事：
--   (A) official_url 补填：核查结论为 52 家在营站点全部已有已核验的
--       官方网址，无需补填（核查表见 docs/LINK_FALLBACK_20261128.md）；
--       本节因此无 UPDATE，只有 BK8 一条修正（集成组已按用户 2026-11-27
--       “国际站以 BK8.io 为准”的决定取消注释执行，见 (A-附)）。
--   (B) 清除 44 家 Web3 平台的占位 affiliate_url（官方域名 + jb8 UTM
--       参数，不带合作方归因，点击不产生佣金），置为空字符串；此后
--       /api/affiliate/click 与前台一律兜底到 official_url。
--
-- *** 不要直接应用到线上 D1：由集成组统一应用 ***
-- 幂等：每条 UPDATE 都用 affiliate_url 精确值匹配，已清空的行不再匹配，
-- 可重复执行。真实 Affiliate 链接不可能匹配本文件的精确占位值，
-- 不会被误删。ESLive（eslive）不在本文件任何语句中：其 official_url
-- https://yeslive.st/vip/ 由用户直接在库里填好，一律不动；其
-- affiliate_url 本来就是空，也无需清理。8 家 Fun Web 的 affiliate_url
-- 本来就是空，无需清理。platform_translations 无任何 affiliate_url /
-- official_url 覆盖行（2026-11-28 核查），无需处理。GMGN / Brazzers /
-- JavDB / OnlyFans 已下线（active=0，有 deleted_at），不在处理范围。
-- ============================================================================

-- ----------------------------------------------------------------------------
-- (A) official_url 补填：无。52 家在营站点 official_url 齐全且已逐家核对
-- （来源：docs/TRADEMARK.md、docs/EXPANSION_CANDIDATES_20261127.md、
-- docs/FUN_WEB_RESEARCH_20261127.md、docs/FUN_WEB_VPN_RESEARCH_20261127.md、
-- lib/data/brands.ts）。核查后唯一存疑的是 BK8，见下节（默认不改）。
-- 验证查询（只读，应用后可执行核对）：
--   SELECT slug, official_url FROM platforms
--    WHERE active = 1 AND deleted_at IS NULL
--      AND (official_url IS NULL OR official_url = ''); -- 期望 0 行
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- (A-附) BK8（集成组 2026-11-28 执行：用户 2026-11-27 已定国际站以
--   BK8.io 为准，扩容复核亦写 “BK8 (BK8.io) re-verified”，故本条取消注释执行）：
UPDATE platforms SET official_url = 'https://bk8.io', updated_at = datetime('now') WHERE slug = 'bk8' AND official_url = 'https://www.bk8.com';
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- (B) 清除占位 affiliate_url（44 家 Web3 平台，精确值匹配，幂等）
-- ----------------------------------------------------------------------------
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'bc-game' AND affiliate_url = 'https://bc.game?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-bc-game';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'betfury' AND affiliate_url = 'https://betfury.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-betfury';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'betpanda' AND affiliate_url = 'https://betpanda.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-betpanda';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'bk8' AND affiliate_url = 'https://www.bk8.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-bk8';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'cloudbet' AND affiliate_url = 'https://www.cloudbet.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-cloudbet';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'dexsport' AND affiliate_url = 'https://dexsport.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-dexsport';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'duelbits' AND affiliate_url = 'https://duelbits.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-duelbits';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'fortunejack' AND affiliate_url = 'https://fortunejack.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-fortunejack';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'gamdom' AND affiliate_url = 'https://gamdom.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-gamdom';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'rainbet' AND affiliate_url = 'https://rainbet.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-rainbet';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'rollbit' AND affiliate_url = 'https://rollbit.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-rollbit';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'roobet' AND affiliate_url = 'https://roobet.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-roobet';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'shuffle' AND affiliate_url = 'https://shuffle.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-shuffle';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'sportsbet' AND affiliate_url = 'https://sportsbet.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-sportsbet';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'stake' AND affiliate_url = 'https://stake.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-stake';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'thrill' AND affiliate_url = 'https://thrill.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-thrill';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'binance' AND affiliate_url = 'https://www.binance.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-binance';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'bingx' AND affiliate_url = 'https://www.bingx.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-bingx';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'bitget' AND affiliate_url = 'https://www.bitget.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-bitget';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'bybit' AND affiliate_url = 'https://www.bybit.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-bybit';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'coinbase' AND affiliate_url = 'https://www.coinbase.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-coinbase';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'coinex' AND affiliate_url = 'https://www.coinex.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-coinex';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'cwallet' AND affiliate_url = 'https://cwallet.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-cwallet';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'gate-io' AND affiliate_url = 'https://www.gate.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-gate-io';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'htx' AND affiliate_url = 'https://www.htx.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-htx';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'kraken' AND affiliate_url = 'https://www.kraken.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-kraken';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'kucoin' AND affiliate_url = 'https://www.kucoin.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-kucoin';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'mexc' AND affiliate_url = 'https://www.mexc.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-mexc';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'okx' AND affiliate_url = 'https://www.okx.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-okx';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'phemex' AND affiliate_url = 'https://www.phemex.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-phemex';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'upbit' AND affiliate_url = 'https://upbit.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-upbit';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = '1inch' AND affiliate_url = 'https://1inch.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-1inch';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'aster' AND affiliate_url = 'https://www.asterdex.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-aster';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'dydx' AND affiliate_url = 'https://dydx.trade?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-dydx';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'gmx' AND affiliate_url = 'https://gmx.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-gmx';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'hyperliquid' AND affiliate_url = 'https://hyperliquid.xyz?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-hyperliquid';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'imtoken' AND affiliate_url = 'https://token.im?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-imtoken';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'jupiter' AND affiliate_url = 'https://jup.ag?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-jupiter';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'lighter' AND affiliate_url = 'https://lighter.xyz?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-lighter';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'metamask' AND affiliate_url = 'https://metamask.io?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-metamask';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'pancakeswap' AND affiliate_url = 'https://pancakeswap.finance?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-pancakeswap';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'paradex' AND affiliate_url = 'https://paradex.trade?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-paradex';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'tokenpocket' AND affiliate_url = 'https://www.tokenpocket.pro?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-tokenpocket';
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now') WHERE slug = 'uniswap' AND affiliate_url = 'https://uniswap.org?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-uniswap';

-- 应用后核对（只读）：
--   SELECT COUNT(*) FROM platforms WHERE active = 1 AND deleted_at IS NULL
--     AND affiliate_url LIKE '%utm_source=jb8%'; -- 期望 0
--   SELECT slug, official_url FROM platforms WHERE slug = 'eslive';
--     -- 期望 official_url 仍为 https://yeslive.st/vip/，affiliate_url 为空
