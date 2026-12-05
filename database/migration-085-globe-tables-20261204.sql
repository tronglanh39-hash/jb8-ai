-- migration-085-globe-tables-20261204.sql
-- JB8.ai Globe module (globe-module-20261204): three new tables + idempotent seeds.
-- Source of truth: prototype JB8.ai___NASA______________________2_j7yw.html
--   ORBIT_LAYERS (L407) -> globe_orbit_layers; COUNTRY_PROFILES (L360) -> globe_countries.
--   Members: prototype SATELLITES (L274) order within group; pancake -> pancakeswap.
-- Micro-beacon config for empty tracks (T4/T5, prototype L826-836): 4 beacons per empty
--   track, sphere radius 0.14, opacity 0.55, angle = (k/4)*2PI + layerIndex. Rendering lane
--   applies this to any layer with zero members; no column needed.
-- Idempotent: CREATE TABLE IF NOT EXISTS + INSERT OR IGNORE. No BEGIN TRANSACTION.

CREATE TABLE IF NOT EXISTS globe_orbit_layers (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  radius REAL NOT NULL,
  tilt_x REAL NOT NULL,
  tilt_z REAL NOT NULL,
  speed REAL NOT NULL,
  color TEXT NOT NULL,
  opacity REAL NOT NULL,
  tube REAL NOT NULL,
  sort INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS globe_orbit_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  layer_id TEXT NOT NULL,
  platform_slug TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  UNIQUE(layer_id, platform_slug)
);

CREATE TABLE IF NOT EXISTS globe_countries (
  iso2 TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_zh TEXT,
  lat REAL,
  lng REAL,
  offline_json TEXT,
  online_text TEXT,
  updated_at TEXT
);

-- Orbit layers (prototype ORBIT_LAYERS verbatim; color 0xRRGGBB -> #RRGGBB).
INSERT OR IGNORE INTO globe_orbit_layers (id, slug, label, radius, tilt_x, tilt_z, speed, color, opacity, tube, sort, active) VALUES ('cex', 'cex', 'Track 1 · 主卫星 CEX', 8.6, 0.13, 0.07, 0.0028, '#F5C451', 0.62, 0.042, 1, 1);
INSERT OR IGNORE INTO globe_orbit_layers (id, slug, label, radius, tilt_x, tilt_z, speed, color, opacity, tube, sort, active) VALUES ('casino', 'casino', 'Track 2 · 加密赌场', 12.6, -0.1, -0.06, 0.0018, '#8B6FFF', 0.4, 0.03, 2, 1);
INSERT OR IGNORE INTO globe_orbit_layers (id, slug, label, radius, tilt_x, tilt_z, speed, color, opacity, tube, sort, active) VALUES ('dex', 'dex', 'Track 3 · DEX / 钱包', 16.6, 0.16, -0.1, 0.0011, '#22D3EE', 0.34, 0.026, 3, 1);
INSERT OR IGNORE INTO globe_orbit_layers (id, slug, label, radius, tilt_x, tilt_z, speed, color, opacity, tube, sort, active) VALUES ('expand1', 'expand1', 'Track 4 · L2/生态扩展预留', 20.2, -0.14, 0.12, 0.0007, '#6A4FE0', 0.18, 0.018, 4, 1);
INSERT OR IGNORE INTO globe_orbit_layers (id, slug, label, radius, tilt_x, tilt_z, speed, color, opacity, tube, sort, active) VALUES ('expand2', 'expand2', 'Track 5 · 社区/AI 扩展预留', 23.4, 0.08, -0.15, 0.0005, '#38BDF8', 0.13, 0.015, 5, 1);

-- Orbit members (33 total; hard cap 33; blacklist coinex/bk8/gmgn/sportsbet excluded).
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('cex', 'binance', 1);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('cex', 'bybit', 2);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('cex', 'okx', 3);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('cex', 'coinbase', 4);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('cex', 'bitget', 5);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('cex', 'kraken', 6);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'stake', 1);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'roobet', 2);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'shuffle', 3);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'rainbet', 4);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'bc-game', 5);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'cloudbet', 6);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'dexsport', 7);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'betfury', 8);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'betpanda', 9);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'duelbits', 10);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'fortunejack', 11);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'gamdom', 12);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'rollbit', 13);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('casino', 'thrill', 14);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', 'uniswap', 1);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', 'pancakeswap', 2);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', '1inch', 3);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', 'dydx', 4);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', 'gmx', 5);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', 'hyperliquid', 6);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', 'jupiter', 7);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', 'aster', 8);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', 'lighter', 9);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', 'paradex', 10);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', 'metamask', 11);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', 'tokenpocket', 12);
INSERT OR IGNORE INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES ('dex', 'imtoken', 13);

-- Country profiles (prototype COUNTRY_PROFILES verbatim; offline/online only.
-- Per-country slug lists are intentionally NOT stored (G9: fallback uses evaluation_countries).
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('US', 'United States of America', '美国', 39.8, -98.5, '["拉斯维加斯 Bellagio / Wynn / MGM Grand","大西洋城 Borgata"]', '分州发牌监管（新泽西、密歇根、宾州、内华达等），合法线上以 BetMGM、DraftKings、FanDuel 等本土持牌巨头为主。', datetime('now'));
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('CN', 'China', '中国（含澳门特别行政区）', 35, 104, '["澳门威尼斯人 (The Venetian Macao)","澳门永利皇宫 (Wynn Palace)","澳门银河综合度假城","美狮美高梅 (MGM Cotai)"]', '中国内地严禁一切形式线上线下博彩；澳门特别行政区由 DICJ 依法发牌监管实体综合度假城；跨境 Web3 玩家普遍使用多链自托管钱包与国际平台。', datetime('now'));
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('GB', 'United Kingdom', '英国', 54, -2, '["伦敦 The Hippodrome Casino","Les Ambassadeurs 私人贵宾俱乐部"]', 'UKGC 全球最严合规标杆市场，本土持牌体育与娱乐城生态成熟，同时也是欧洲 Web3 机构与协议研发重镇。', datetime('now'));
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('JP', 'Japan', '日本', 36.2, 138.2, '["大阪梦洲 MGM 综合度假城 (在建 IR)","东京/大阪官方赛马与竞艇场馆"]', '实体综合度假村推进中，日本加密社区高度活跃，偏好高美学、极速结算的国际 Web3 娱乐平台与 Solana/EVM DEX。', datetime('now'));
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('KR', 'South Korea', '韩国', 36.5, 127.8, '["仁川百乐达斯城 (Paradise City)","首尔华克山庄娱乐场","江原乐园"]', '全球加密交易最活跃的地区之一，链上永续 DEX（Hyperliquid / Jupiter / dYdX）与多链加密生态渗透率极高。', datetime('now'));
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('PH', 'Philippines', '菲律宾', 12.8, 121.8, '["马尼拉 Okada Manila 冈田度假城","Solaire Resort 晨丽度假城","City of Dreams 新濠天地马尼拉"]', '由 PAGCOR 统一监管实体娱乐城与持牌线上平台，东南亚加密 USDT 结算与国际 Web3 娱乐生态高度活跃。', datetime('now'));
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('KH', 'Cambodia', '柬埔寨', 12.5, 104.9, '["金边 NagaWorld 金界娱乐城","西哈努克港滨海综合度假娱乐城集群","波贝跨境度假区"]', '由 CGMC 规范商业博彩牌照体系；区域跨境商旅与加密生态高频使用 USDT 多链钱包与国际 Web3 平台。', datetime('now'));
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('AU', 'Australia', '澳大利亚', -25.2, 133.8, '["Crown Sydney 皇冠悉尼","The Star Sydney 星港城","Crown Melbourne 墨尔本皇冠"]', '线下综合度假城与体育投注高度发达，Web3 用户广泛使用合规交易所与 Solana/ETH 链上 DEX。', datetime('now'));
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('FR', 'France', '法国（含毗邻摩纳哥）', 46.2, 2.2, '["摩纳哥蒙特卡洛大赌场 (Casino de Monte-Carlo)","巴黎 Club Barrière","戛纳/尼斯滨海娱乐场"]', '由 ANJ 监管本土体育与扑克牌照；欧洲高净值客群与 Web3 开发者广泛活跃于合规 CEX 与链上协议。', datetime('now'));
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('BR', 'Brazil', '巴西', -14.2, -51.9, '["线下场馆信息正在核验中，请以官方渠道公布为准"]', '请遵守当地法律法规，通过持牌合规渠道参与，并以官方监管机构公布的信息为准。', datetime('now'));
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('CA', 'Canada', '加拿大', 56.1, -106.3, '["尼亚加拉瀑布 Fallsview Casino","温哥华 River Rock Casino","蒙特利尔 Casino de Montréal"]', '安大略省实行 iGaming Ontario 开放牌照监管，其余省份以国际合规加密娱乐与主流交易所生态为主。', datetime('now'));
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('AE', 'United Arab Emirates', '阿联酋（迪拜 / 拉斯海马）', 23.4, 53.8, '["线下场馆信息正在核验中，请以官方渠道公布为准"]', 'GCGRA 联邦博彩监管局成立推动中东高端娱乐合法化，同时迪拜 VARA 是全球头部 CEX 与 Web3 资本核心枢纽。', datetime('now'));
INSERT OR IGNORE INTO globe_countries (iso2, name_en, name_zh, lat, lng, offline_json, online_text, updated_at) VALUES ('MY', 'Malaysia', '马来西亚（含毗邻新加坡）', 4.2, 101.9, '["云顶高原 Resorts World Genting","毗邻新加坡滨海湾金沙 MBS / 圣淘沙名胜世界 RWS"]', '东南亚重要高净值度假与 Web3 社区，偏好 USDT 多链即时出入金及中文/多语国际娱乐平台。', datetime('now'));
