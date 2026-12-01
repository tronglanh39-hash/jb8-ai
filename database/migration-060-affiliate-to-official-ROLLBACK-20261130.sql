-- migration-060-affiliate-to-official-ROLLBACK-20261130.sql
-- 回滚 migration-060：把 56 行 affiliate_url 由 official_url 还原为空 ''（迁移前旧值）。
-- 幂等：每条 UPDATE 用 affiliate_url = '<official_url>' 精确守卫；第二遍 0 行。
-- 执行：仅 staging D1；生产 D1 绝不执行。

-- 1inch: affiliate_url='https://1inch.io' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='1inch' AND affiliate_url='https://1inch.io';
-- aster: affiliate_url='https://www.asterdex.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='aster' AND affiliate_url='https://www.asterdex.com';
-- bc-game: affiliate_url='https://bc.game' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='bc-game' AND affiliate_url='https://bc.game';
-- betfury: affiliate_url='https://betfury.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='betfury' AND affiliate_url='https://betfury.com';
-- betpanda: affiliate_url='https://betpanda.io' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='betpanda' AND affiliate_url='https://betpanda.io';
-- binance: affiliate_url='https://www.binance.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='binance' AND affiliate_url='https://www.binance.com';
-- bingx: affiliate_url='https://www.bingx.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='bingx' AND affiliate_url='https://www.bingx.com';
-- bitget: affiliate_url='https://www.bitget.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='bitget' AND affiliate_url='https://www.bitget.com';
-- bk8: affiliate_url='https://bk8.io' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='bk8' AND affiliate_url='https://bk8.io';
-- brazzers: affiliate_url='https://www.brazzers.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='brazzers' AND affiliate_url='https://www.brazzers.com';
-- bybit: affiliate_url='https://www.bybit.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='bybit' AND affiliate_url='https://www.bybit.com';
-- cloudbet: affiliate_url='https://www.cloudbet.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='cloudbet' AND affiliate_url='https://www.cloudbet.com';
-- coinbase: affiliate_url='https://www.coinbase.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='coinbase' AND affiliate_url='https://www.coinbase.com';
-- coinex: affiliate_url='https://www.coinex.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='coinex' AND affiliate_url='https://www.coinex.com';
-- cwallet: affiliate_url='https://cwallet.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='cwallet' AND affiliate_url='https://cwallet.com';
-- dexsport: affiliate_url='https://dexsport.io' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='dexsport' AND affiliate_url='https://dexsport.io';
-- duelbits: affiliate_url='https://duelbits.io' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='duelbits' AND affiliate_url='https://duelbits.io';
-- dydx: affiliate_url='https://dydx.trade' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='dydx' AND affiliate_url='https://dydx.trade';
-- eslive: affiliate_url='https://yeslive.st/vip/' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='eslive' AND affiliate_url='https://yeslive.st/vip/';
-- fortunejack: affiliate_url='https://fortunejack.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='fortunejack' AND affiliate_url='https://fortunejack.com';
-- gamdom: affiliate_url='https://gamdom.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='gamdom' AND affiliate_url='https://gamdom.com';
-- gate-io: affiliate_url='https://www.gate.io' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='gate-io' AND affiliate_url='https://www.gate.io';
-- gmgn: affiliate_url='https://gmgn.ai' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='gmgn' AND affiliate_url='https://gmgn.ai';
-- gmx: affiliate_url='https://gmx.io' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='gmx' AND affiliate_url='https://gmx.io';
-- htx: affiliate_url='https://www.htx.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='htx' AND affiliate_url='https://www.htx.com';
-- hyperliquid: affiliate_url='https://hyperliquid.xyz' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='hyperliquid' AND affiliate_url='https://hyperliquid.xyz';
-- imtoken: affiliate_url='https://token.im' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='imtoken' AND affiliate_url='https://token.im';
-- javdb: affiliate_url='https://javdb.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='javdb' AND affiliate_url='https://javdb.com';
-- jupiter: affiliate_url='https://jup.ag' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='jupiter' AND affiliate_url='https://jup.ag';
-- kraken: affiliate_url='https://www.kraken.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='kraken' AND affiliate_url='https://www.kraken.com';
-- kucoin: affiliate_url='https://www.kucoin.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='kucoin' AND affiliate_url='https://www.kucoin.com';
-- lighter: affiliate_url='https://lighter.xyz' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='lighter' AND affiliate_url='https://lighter.xyz';
-- metamask: affiliate_url='https://metamask.io' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='metamask' AND affiliate_url='https://metamask.io';
-- mexc: affiliate_url='https://www.mexc.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='mexc' AND affiliate_url='https://www.mexc.com';
-- missav: affiliate_url='https://missav.ws' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='missav' AND affiliate_url='https://missav.ws';
-- nordvpn: affiliate_url='https://nordvpn.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='nordvpn' AND affiliate_url='https://nordvpn.com';
-- okx: affiliate_url='https://www.okx.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='okx' AND affiliate_url='https://www.okx.com';
-- onlyfans: affiliate_url='https://onlyfans.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='onlyfans' AND affiliate_url='https://onlyfans.com';
-- pancakeswap: affiliate_url='https://pancake.xyz' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='pancakeswap' AND affiliate_url='https://pancake.xyz';
-- paradex: affiliate_url='https://paradex.trade' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='paradex' AND affiliate_url='https://paradex.trade';
-- phemex: affiliate_url='https://www.phemex.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='phemex' AND affiliate_url='https://www.phemex.com';
-- pornhub: affiliate_url='https://www.pornhub.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='pornhub' AND affiliate_url='https://www.pornhub.com';
-- rainbet: affiliate_url='https://rainbet.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='rainbet' AND affiliate_url='https://rainbet.com';
-- rollbit: affiliate_url='https://rollbit.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='rollbit' AND affiliate_url='https://rollbit.com';
-- roobet: affiliate_url='https://roobet.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='roobet' AND affiliate_url='https://roobet.com';
-- shuffle: affiliate_url='https://shuffle.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='shuffle' AND affiliate_url='https://shuffle.com';
-- sportsbet: affiliate_url='https://sportsbet.io' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='sportsbet' AND affiliate_url='https://sportsbet.io';
-- stake: affiliate_url='https://stake.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='stake' AND affiliate_url='https://stake.com';
-- surfshark: affiliate_url='https://surfshark.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='surfshark' AND affiliate_url='https://surfshark.com';
-- thrill: affiliate_url='https://thrill.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='thrill' AND affiliate_url='https://thrill.com';
-- tokenpocket: affiliate_url='https://www.tokenpocket.pro' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='tokenpocket' AND affiliate_url='https://www.tokenpocket.pro';
-- uniswap: affiliate_url='https://uniswap.org' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='uniswap' AND affiliate_url='https://uniswap.org';
-- upbit: affiliate_url='https://upbit.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='upbit' AND affiliate_url='https://upbit.com';
-- xhamster: affiliate_url='https://www.xhamster.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='xhamster' AND affiliate_url='https://www.xhamster.com';
-- xnxx: affiliate_url='https://www.xnxx.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='xnxx' AND affiliate_url='https://www.xnxx.com';
-- xvideos: affiliate_url='https://www.xvideos.com' -> ''
UPDATE platforms SET affiliate_url='', updated_at=datetime('now') WHERE slug='xvideos' AND affiliate_url='https://www.xvideos.com';
