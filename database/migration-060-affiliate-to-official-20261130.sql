-- migration-060-affiliate-to-official-20261130.sql
-- 推广链接改官网链接（用户 2026-11-30 16:11 决定：全站各平台的推广链接全部换成各平台官网链接；
-- 三选一中选了第二项，不是“全部清空”）。
-- 审计结论（2026-11-30 16:2x，staging D1 jb8-ai-staging afb2bf95…只读）：
--   platforms 56 行：affiliate_url 全为空 ''，official_url 全有；真实 Affiliate 链接 0 条，
--   占位 jb8 UTM 链接 0 条。2026-11-28 的 migration-023 已把 44 条占位值清为空（生产亦然，
--   15:17 生产导出核对：platforms INSERT 56 行，0 行含 utm_source=jb8；仅 audit_logs 历史
--   快照里有 3 处旧值，非线上数据，不动）。platform_translations 467 行 affiliate_url 与
--   official_url 全为空，无覆盖行，无语句。
--   因此本迁移无占位值可换：按任务书“只动 affiliate_url 是占位或空的行”，把 56 行（含已下线
--   bk8/brazzers/gmgn/javdb/onlyfans，其 official_url 仍在；023 清理时亦含 bk8）affiliate_url
--   由旧值 '' 置为该行 official_url。改完 affiliate_url 字面等于 official_url，按
--   lib/link-fallback.ts isPlaceholderAffiliateUrl 仍属占位（同源同路径无归因参数），前台
--   resolveOutboundLink 继续直接链官网、hasAffiliate 全为 false，行为不变。
-- 幂等：每条 UPDATE 用 affiliate_url = '' 精确守卫旧值；第二遍 0 行（参考 055 的守卫写法）。
-- 执行：仅 staging D1（jb8-ai-staging，afb2bf95-25b1-4820-a561-6387b6ce2c1c）；生产 D1 绝不执行。
-- 首遍预期：56 行。

-- 1inch: 旧 affiliate_url='' -> 新 affiliate_url='https://1inch.io'
UPDATE platforms SET affiliate_url='https://1inch.io', updated_at=datetime('now') WHERE slug='1inch' AND affiliate_url='';
-- aster: 旧 affiliate_url='' -> 新 affiliate_url='https://www.asterdex.com'
UPDATE platforms SET affiliate_url='https://www.asterdex.com', updated_at=datetime('now') WHERE slug='aster' AND affiliate_url='';
-- bc-game: 旧 affiliate_url='' -> 新 affiliate_url='https://bc.game'
UPDATE platforms SET affiliate_url='https://bc.game', updated_at=datetime('now') WHERE slug='bc-game' AND affiliate_url='';
-- betfury: 旧 affiliate_url='' -> 新 affiliate_url='https://betfury.com'
UPDATE platforms SET affiliate_url='https://betfury.com', updated_at=datetime('now') WHERE slug='betfury' AND affiliate_url='';
-- betpanda: 旧 affiliate_url='' -> 新 affiliate_url='https://betpanda.io'
UPDATE platforms SET affiliate_url='https://betpanda.io', updated_at=datetime('now') WHERE slug='betpanda' AND affiliate_url='';
-- binance: 旧 affiliate_url='' -> 新 affiliate_url='https://www.binance.com'
UPDATE platforms SET affiliate_url='https://www.binance.com', updated_at=datetime('now') WHERE slug='binance' AND affiliate_url='';
-- bingx: 旧 affiliate_url='' -> 新 affiliate_url='https://www.bingx.com'
UPDATE platforms SET affiliate_url='https://www.bingx.com', updated_at=datetime('now') WHERE slug='bingx' AND affiliate_url='';
-- bitget: 旧 affiliate_url='' -> 新 affiliate_url='https://www.bitget.com'
UPDATE platforms SET affiliate_url='https://www.bitget.com', updated_at=datetime('now') WHERE slug='bitget' AND affiliate_url='';
-- bk8: 旧 affiliate_url='' -> 新 affiliate_url='https://bk8.io'
UPDATE platforms SET affiliate_url='https://bk8.io', updated_at=datetime('now') WHERE slug='bk8' AND affiliate_url='';
-- brazzers: 旧 affiliate_url='' -> 新 affiliate_url='https://www.brazzers.com'
UPDATE platforms SET affiliate_url='https://www.brazzers.com', updated_at=datetime('now') WHERE slug='brazzers' AND affiliate_url='';
-- bybit: 旧 affiliate_url='' -> 新 affiliate_url='https://www.bybit.com'
UPDATE platforms SET affiliate_url='https://www.bybit.com', updated_at=datetime('now') WHERE slug='bybit' AND affiliate_url='';
-- cloudbet: 旧 affiliate_url='' -> 新 affiliate_url='https://www.cloudbet.com'
UPDATE platforms SET affiliate_url='https://www.cloudbet.com', updated_at=datetime('now') WHERE slug='cloudbet' AND affiliate_url='';
-- coinbase: 旧 affiliate_url='' -> 新 affiliate_url='https://www.coinbase.com'
UPDATE platforms SET affiliate_url='https://www.coinbase.com', updated_at=datetime('now') WHERE slug='coinbase' AND affiliate_url='';
-- coinex: 旧 affiliate_url='' -> 新 affiliate_url='https://www.coinex.com'
UPDATE platforms SET affiliate_url='https://www.coinex.com', updated_at=datetime('now') WHERE slug='coinex' AND affiliate_url='';
-- cwallet: 旧 affiliate_url='' -> 新 affiliate_url='https://cwallet.com'
UPDATE platforms SET affiliate_url='https://cwallet.com', updated_at=datetime('now') WHERE slug='cwallet' AND affiliate_url='';
-- dexsport: 旧 affiliate_url='' -> 新 affiliate_url='https://dexsport.io'
UPDATE platforms SET affiliate_url='https://dexsport.io', updated_at=datetime('now') WHERE slug='dexsport' AND affiliate_url='';
-- duelbits: 旧 affiliate_url='' -> 新 affiliate_url='https://duelbits.io'
UPDATE platforms SET affiliate_url='https://duelbits.io', updated_at=datetime('now') WHERE slug='duelbits' AND affiliate_url='';
-- dydx: 旧 affiliate_url='' -> 新 affiliate_url='https://dydx.trade'
UPDATE platforms SET affiliate_url='https://dydx.trade', updated_at=datetime('now') WHERE slug='dydx' AND affiliate_url='';
-- eslive: 旧 affiliate_url='' -> 新 affiliate_url='https://yeslive.st/vip/'
UPDATE platforms SET affiliate_url='https://yeslive.st/vip/', updated_at=datetime('now') WHERE slug='eslive' AND affiliate_url='';
-- fortunejack: 旧 affiliate_url='' -> 新 affiliate_url='https://fortunejack.com'
UPDATE platforms SET affiliate_url='https://fortunejack.com', updated_at=datetime('now') WHERE slug='fortunejack' AND affiliate_url='';
-- gamdom: 旧 affiliate_url='' -> 新 affiliate_url='https://gamdom.com'
UPDATE platforms SET affiliate_url='https://gamdom.com', updated_at=datetime('now') WHERE slug='gamdom' AND affiliate_url='';
-- gate-io: 旧 affiliate_url='' -> 新 affiliate_url='https://www.gate.io'
UPDATE platforms SET affiliate_url='https://www.gate.io', updated_at=datetime('now') WHERE slug='gate-io' AND affiliate_url='';
-- gmgn: 旧 affiliate_url='' -> 新 affiliate_url='https://gmgn.ai'
UPDATE platforms SET affiliate_url='https://gmgn.ai', updated_at=datetime('now') WHERE slug='gmgn' AND affiliate_url='';
-- gmx: 旧 affiliate_url='' -> 新 affiliate_url='https://gmx.io'
UPDATE platforms SET affiliate_url='https://gmx.io', updated_at=datetime('now') WHERE slug='gmx' AND affiliate_url='';
-- htx: 旧 affiliate_url='' -> 新 affiliate_url='https://www.htx.com'
UPDATE platforms SET affiliate_url='https://www.htx.com', updated_at=datetime('now') WHERE slug='htx' AND affiliate_url='';
-- hyperliquid: 旧 affiliate_url='' -> 新 affiliate_url='https://hyperliquid.xyz'
UPDATE platforms SET affiliate_url='https://hyperliquid.xyz', updated_at=datetime('now') WHERE slug='hyperliquid' AND affiliate_url='';
-- imtoken: 旧 affiliate_url='' -> 新 affiliate_url='https://token.im'
UPDATE platforms SET affiliate_url='https://token.im', updated_at=datetime('now') WHERE slug='imtoken' AND affiliate_url='';
-- javdb: 旧 affiliate_url='' -> 新 affiliate_url='https://javdb.com'
UPDATE platforms SET affiliate_url='https://javdb.com', updated_at=datetime('now') WHERE slug='javdb' AND affiliate_url='';
-- jupiter: 旧 affiliate_url='' -> 新 affiliate_url='https://jup.ag'
UPDATE platforms SET affiliate_url='https://jup.ag', updated_at=datetime('now') WHERE slug='jupiter' AND affiliate_url='';
-- kraken: 旧 affiliate_url='' -> 新 affiliate_url='https://www.kraken.com'
UPDATE platforms SET affiliate_url='https://www.kraken.com', updated_at=datetime('now') WHERE slug='kraken' AND affiliate_url='';
-- kucoin: 旧 affiliate_url='' -> 新 affiliate_url='https://www.kucoin.com'
UPDATE platforms SET affiliate_url='https://www.kucoin.com', updated_at=datetime('now') WHERE slug='kucoin' AND affiliate_url='';
-- lighter: 旧 affiliate_url='' -> 新 affiliate_url='https://lighter.xyz'
UPDATE platforms SET affiliate_url='https://lighter.xyz', updated_at=datetime('now') WHERE slug='lighter' AND affiliate_url='';
-- metamask: 旧 affiliate_url='' -> 新 affiliate_url='https://metamask.io'
UPDATE platforms SET affiliate_url='https://metamask.io', updated_at=datetime('now') WHERE slug='metamask' AND affiliate_url='';
-- mexc: 旧 affiliate_url='' -> 新 affiliate_url='https://www.mexc.com'
UPDATE platforms SET affiliate_url='https://www.mexc.com', updated_at=datetime('now') WHERE slug='mexc' AND affiliate_url='';
-- missav: 旧 affiliate_url='' -> 新 affiliate_url='https://missav.ws'
UPDATE platforms SET affiliate_url='https://missav.ws', updated_at=datetime('now') WHERE slug='missav' AND affiliate_url='';
-- nordvpn: 旧 affiliate_url='' -> 新 affiliate_url='https://nordvpn.com'
UPDATE platforms SET affiliate_url='https://nordvpn.com', updated_at=datetime('now') WHERE slug='nordvpn' AND affiliate_url='';
-- okx: 旧 affiliate_url='' -> 新 affiliate_url='https://www.okx.com'
UPDATE platforms SET affiliate_url='https://www.okx.com', updated_at=datetime('now') WHERE slug='okx' AND affiliate_url='';
-- onlyfans: 旧 affiliate_url='' -> 新 affiliate_url='https://onlyfans.com'
UPDATE platforms SET affiliate_url='https://onlyfans.com', updated_at=datetime('now') WHERE slug='onlyfans' AND affiliate_url='';
-- pancakeswap: 旧 affiliate_url='' -> 新 affiliate_url='https://pancake.xyz'
UPDATE platforms SET affiliate_url='https://pancake.xyz', updated_at=datetime('now') WHERE slug='pancakeswap' AND affiliate_url='';
-- paradex: 旧 affiliate_url='' -> 新 affiliate_url='https://paradex.trade'
UPDATE platforms SET affiliate_url='https://paradex.trade', updated_at=datetime('now') WHERE slug='paradex' AND affiliate_url='';
-- phemex: 旧 affiliate_url='' -> 新 affiliate_url='https://www.phemex.com'
UPDATE platforms SET affiliate_url='https://www.phemex.com', updated_at=datetime('now') WHERE slug='phemex' AND affiliate_url='';
-- pornhub: 旧 affiliate_url='' -> 新 affiliate_url='https://www.pornhub.com'
UPDATE platforms SET affiliate_url='https://www.pornhub.com', updated_at=datetime('now') WHERE slug='pornhub' AND affiliate_url='';
-- rainbet: 旧 affiliate_url='' -> 新 affiliate_url='https://rainbet.com'
UPDATE platforms SET affiliate_url='https://rainbet.com', updated_at=datetime('now') WHERE slug='rainbet' AND affiliate_url='';
-- rollbit: 旧 affiliate_url='' -> 新 affiliate_url='https://rollbit.com'
UPDATE platforms SET affiliate_url='https://rollbit.com', updated_at=datetime('now') WHERE slug='rollbit' AND affiliate_url='';
-- roobet: 旧 affiliate_url='' -> 新 affiliate_url='https://roobet.com'
UPDATE platforms SET affiliate_url='https://roobet.com', updated_at=datetime('now') WHERE slug='roobet' AND affiliate_url='';
-- shuffle: 旧 affiliate_url='' -> 新 affiliate_url='https://shuffle.com'
UPDATE platforms SET affiliate_url='https://shuffle.com', updated_at=datetime('now') WHERE slug='shuffle' AND affiliate_url='';
-- sportsbet: 旧 affiliate_url='' -> 新 affiliate_url='https://sportsbet.io'
UPDATE platforms SET affiliate_url='https://sportsbet.io', updated_at=datetime('now') WHERE slug='sportsbet' AND affiliate_url='';
-- stake: 旧 affiliate_url='' -> 新 affiliate_url='https://stake.com'
UPDATE platforms SET affiliate_url='https://stake.com', updated_at=datetime('now') WHERE slug='stake' AND affiliate_url='';
-- surfshark: 旧 affiliate_url='' -> 新 affiliate_url='https://surfshark.com'
UPDATE platforms SET affiliate_url='https://surfshark.com', updated_at=datetime('now') WHERE slug='surfshark' AND affiliate_url='';
-- thrill: 旧 affiliate_url='' -> 新 affiliate_url='https://thrill.com'
UPDATE platforms SET affiliate_url='https://thrill.com', updated_at=datetime('now') WHERE slug='thrill' AND affiliate_url='';
-- tokenpocket: 旧 affiliate_url='' -> 新 affiliate_url='https://www.tokenpocket.pro'
UPDATE platforms SET affiliate_url='https://www.tokenpocket.pro', updated_at=datetime('now') WHERE slug='tokenpocket' AND affiliate_url='';
-- uniswap: 旧 affiliate_url='' -> 新 affiliate_url='https://uniswap.org'
UPDATE platforms SET affiliate_url='https://uniswap.org', updated_at=datetime('now') WHERE slug='uniswap' AND affiliate_url='';
-- upbit: 旧 affiliate_url='' -> 新 affiliate_url='https://upbit.com'
UPDATE platforms SET affiliate_url='https://upbit.com', updated_at=datetime('now') WHERE slug='upbit' AND affiliate_url='';
-- xhamster: 旧 affiliate_url='' -> 新 affiliate_url='https://www.xhamster.com'
UPDATE platforms SET affiliate_url='https://www.xhamster.com', updated_at=datetime('now') WHERE slug='xhamster' AND affiliate_url='';
-- xnxx: 旧 affiliate_url='' -> 新 affiliate_url='https://www.xnxx.com'
UPDATE platforms SET affiliate_url='https://www.xnxx.com', updated_at=datetime('now') WHERE slug='xnxx' AND affiliate_url='';
-- xvideos: 旧 affiliate_url='' -> 新 affiliate_url='https://www.xvideos.com'
UPDATE platforms SET affiliate_url='https://www.xvideos.com', updated_at=datetime('now') WHERE slug='xvideos' AND affiliate_url='';
