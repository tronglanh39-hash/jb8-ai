-- JB8.ai — D1 migration 016（C 组，2026-11-27，第二轮调整）
--
-- 标签系统：标签同时服务 Web3 平台与 Fun Web 站点（同一张表，靠 platform_id 关联）。
--   * tags：id、slug 唯一、sort_order、active。
--   * tag_translations：名称按语言行存放（tag_id、locale、name），与
--     platform_translations 同款惯例，不用 JSON 列；后台按语言逐行编辑。
--   * platform_tags：platform_id + tag_id 唯一（PRIMARY KEY 复合主键）。
--
-- 种子（与 lib/data/tags.ts 同源，见 tests/tags.test.ts 交叉校验）：
--   * 16 个标签 × 9 语言名称（共 144 行）。
--   * 44 家 Web3 平台首批打标 131 条（CEX 57 / DEX 25 / Casino 49）。
--   * Fun Web 打标不在本文件：H 组子类目（019）与 G 组 VPN（018）落定后，
--     由 F 组集成时统一落定，提议见 database/seed-tags-fun-web-proposed.sql。
--   * vpn / video-streaming 两个标签已定义、暂无打标（等 VPN 行与影视站落定）。
--
-- 幂等：全部 CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS /
--   INSERT OR IGNORE；重复执行结果不变，且不覆盖后台已改过的标签名
--   （INSERT OR IGNORE 只插缺失行）。打标行用 SELECT 守卫：平台行不存在
--   （如 ESLive 尚未由 B 组创建）或已软删除时自动跳过，不报错。
-- 前置：d1-schema.sql（platforms 表）。只改 D1，不动线上库；本地验证用 D1 本地库：
--   python3 scripts/apply-d1.py database/migration-016-tags.sql
--   或 wrangler d1 execute jb8-ai --local --file database/migration-016-tags.sql
-- F 组集成注意：tests/f-group-round2.test.ts 的 C1 断言要求 beforeAll 里
--   加一行 db.exec(read("database/migration-016-tags.sql"))（与 017/020 同款），
--   否则 platform_tags 表不存在、C1 失败。

CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tag_translations (
  tag_id TEXT NOT NULL REFERENCES tags(id),
  locale TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tag_id, locale)
);

CREATE TABLE IF NOT EXISTS platform_tags (
  platform_id TEXT NOT NULL REFERENCES platforms(id),
  tag_id TEXT NOT NULL REFERENCES tags(id),
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (platform_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_platform_tags_tag ON platform_tags(tag_id);
CREATE INDEX IF NOT EXISTS idx_tag_translations_locale ON tag_translations(locale);

-- 1) 标签定义（16 个；id = 'tag_' + slug 的 '-' 换 '_'，与 lib/data/tags.ts tagId 同款）
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_spot', 'spot', 10, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_futures', 'futures', 20, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_options', 'options', 30, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_staking', 'staking', 40, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_copy_trading', 'copy-trading', 50, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_swap', 'swap', 60, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_aggregator', 'aggregator', 70, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_wallet', 'wallet', 80, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_sports_betting', 'sports-betting', 90, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_live_casino', 'live-casino', 100, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_slots', 'slots', 110, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_live_stream', 'live-stream', 120, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_sports_live', 'sports-live', 130, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_adult_video', 'adult-video', 140, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_vpn', 'vpn', 150, 1);
INSERT OR IGNORE INTO tags (id, slug, sort_order, active) VALUES ('tag_video_streaming', 'video-streaming', 160, 1);

-- 2) 标签九语言名称（16 × 9 = 144 行）
-- spot 现货
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_spot', 'zh-CN', '现货');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_spot', 'zh-TW', '現貨');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_spot', 'en', 'Spot');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_spot', 'ko', '현물');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_spot', 'ja', '現物');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_spot', 'ar', 'التداول الفوري');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_spot', 'th', 'สปอต');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_spot', 'es', 'Spot');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_spot', 'fr', 'Spot');
-- futures 合约
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_futures', 'zh-CN', '合约');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_futures', 'zh-TW', '合約');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_futures', 'en', 'Futures');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_futures', 'ko', '선물');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_futures', 'ja', '先物');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_futures', 'ar', 'العقود الآجلة');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_futures', 'th', 'ฟิวเจอร์ส');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_futures', 'es', 'Futuros');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_futures', 'fr', 'Futures');
-- options 期权
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_options', 'zh-CN', '期权');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_options', 'zh-TW', '期權');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_options', 'en', 'Options');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_options', 'ko', '옵션');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_options', 'ja', 'オプション');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_options', 'ar', 'الخيارات');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_options', 'th', 'ออปชัน');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_options', 'es', 'Opciones');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_options', 'fr', 'Options');
-- staking 质押
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_staking', 'zh-CN', '质押');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_staking', 'zh-TW', '質押');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_staking', 'en', 'Staking');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_staking', 'ko', '스테이킹');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_staking', 'ja', 'ステーキング');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_staking', 'ar', 'الستيكينغ');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_staking', 'th', 'สเตกกิง');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_staking', 'es', 'Staking');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_staking', 'fr', 'Staking');
-- copy-trading 跟单
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_copy_trading', 'zh-CN', '跟单');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_copy_trading', 'zh-TW', '跟單');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_copy_trading', 'en', 'Copy Trading');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_copy_trading', 'ko', '카피 트레이딩');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_copy_trading', 'ja', 'コピートレード');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_copy_trading', 'ar', 'نسخ التداول');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_copy_trading', 'th', 'คัดลอกการเทรด');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_copy_trading', 'es', 'Copy Trading');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_copy_trading', 'fr', 'Copy Trading');
-- swap 兑换
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_swap', 'zh-CN', '兑换');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_swap', 'zh-TW', '兌換');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_swap', 'en', 'Swap');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_swap', 'ko', '스왑');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_swap', 'ja', 'スワップ');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_swap', 'ar', 'المبادلة');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_swap', 'th', 'สวอป');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_swap', 'es', 'Swap');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_swap', 'fr', 'Swap');
-- aggregator 聚合器
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_aggregator', 'zh-CN', '聚合器');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_aggregator', 'zh-TW', '聚合器');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_aggregator', 'en', 'Aggregator');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_aggregator', 'ko', '애그리게이터');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_aggregator', 'ja', 'アグリゲーター');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_aggregator', 'ar', 'المُجمِّع');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_aggregator', 'th', 'ตัวรวบรวมสภาพคล่อง');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_aggregator', 'es', 'Agregador');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_aggregator', 'fr', 'Agrégateur');
-- wallet 钱包
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_wallet', 'zh-CN', '钱包');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_wallet', 'zh-TW', '錢包');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_wallet', 'en', 'Wallet');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_wallet', 'ko', '지갑');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_wallet', 'ja', 'ウォレット');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_wallet', 'ar', 'المحفظة');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_wallet', 'th', 'กระเป๋าเงิน');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_wallet', 'es', 'Billetera');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_wallet', 'fr', 'Portefeuille');
-- sports-betting 体育博彩
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_betting', 'zh-CN', '体育博彩');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_betting', 'zh-TW', '體育博彩');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_betting', 'en', 'Sports Betting');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_betting', 'ko', '스포츠 베팅');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_betting', 'ja', 'スポーツベッティング');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_betting', 'ar', 'المراهنات الرياضية');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_betting', 'th', 'เดิมพันกีฬา');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_betting', 'es', 'Apuestas deportivas');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_betting', 'fr', 'Paris sportifs');
-- live-casino 真人娱乐
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_casino', 'zh-CN', '真人娱乐');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_casino', 'zh-TW', '真人娛樂');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_casino', 'en', 'Live Casino');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_casino', 'ko', '라이브 카지노');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_casino', 'ja', 'ライブカジノ');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_casino', 'ar', 'الكازينو المباشر');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_casino', 'th', 'คาสิโนสด');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_casino', 'es', 'Casino en vivo');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_casino', 'fr', 'Casino en direct');
-- slots 老虎机
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_slots', 'zh-CN', '老虎机');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_slots', 'zh-TW', '老虎機');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_slots', 'en', 'Slots');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_slots', 'ko', '슬롯');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_slots', 'ja', 'スロット');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_slots', 'ar', 'ماكينات القمار');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_slots', 'th', 'สล็อต');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_slots', 'es', 'Tragaperras');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_slots', 'fr', 'Machines à sous');
-- live-stream 直播
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_stream', 'zh-CN', '直播');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_stream', 'zh-TW', '直播');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_stream', 'en', 'Live Stream');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_stream', 'ko', '라이브 스트리밍');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_stream', 'ja', 'ライブ配信');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_stream', 'ar', 'البث المباشر');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_stream', 'th', 'ไลฟ์สตรีม');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_stream', 'es', 'Transmisión en vivo');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_live_stream', 'fr', 'Diffusion en direct');
-- sports-live 体育直播
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_live', 'zh-CN', '体育直播');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_live', 'zh-TW', '體育直播');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_live', 'en', 'Sports Live');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_live', 'ko', '스포츠 생중계');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_live', 'ja', 'スポーツ中継');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_live', 'ar', 'بث رياضي مباشر');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_live', 'th', 'ถ่ายทอดสดกีฬา');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_live', 'es', 'Deportes en vivo');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_sports_live', 'fr', 'Sport en direct');
-- adult-video 成人视频
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_adult_video', 'zh-CN', '成人视频');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_adult_video', 'zh-TW', '成人影片');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_adult_video', 'en', 'Adult Videos');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_adult_video', 'ko', '성인 동영상');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_adult_video', 'ja', 'アダルト動画');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_adult_video', 'ar', 'فيديوهات للبالغين');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_adult_video', 'th', 'วิดีโอผู้ใหญ่');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_adult_video', 'es', 'Vídeos para adultos');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_adult_video', 'fr', 'Vidéos pour adultes');
-- vpn
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_vpn', 'zh-CN', 'VPN');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_vpn', 'zh-TW', 'VPN');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_vpn', 'en', 'VPN');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_vpn', 'ko', 'VPN');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_vpn', 'ja', 'VPN');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_vpn', 'ar', 'VPN');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_vpn', 'th', 'VPN');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_vpn', 'es', 'VPN');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_vpn', 'fr', 'VPN');
-- video-streaming 影视
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_video_streaming', 'zh-CN', '影视');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_video_streaming', 'zh-TW', '影視');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_video_streaming', 'en', 'Video Streaming');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_video_streaming', 'ko', '영상 스트리밍');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_video_streaming', 'ja', '動画配信');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_video_streaming', 'ar', 'بث الفيديو');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_video_streaming', 'th', 'สตรีมวิดีโอ');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_video_streaming', 'es', 'Streaming de vídeo');
INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES ('tag_video_streaming', 'fr', 'Streaming vidéo');

-- 3) 44 家 Web3 平台首批打标（131 条；SELECT 守卫：平台行不存在或已软删除时跳过）
-- binance（5）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'binance' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'binance' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_options', 'seed-c-group' FROM platforms WHERE slug = 'binance' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_copy_trading', 'seed-c-group' FROM platforms WHERE slug = 'binance' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'binance' AND deleted_at IS NULL;
-- okx（6）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'okx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'okx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_options', 'seed-c-group' FROM platforms WHERE slug = 'okx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_copy_trading', 'seed-c-group' FROM platforms WHERE slug = 'okx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'okx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_wallet', 'seed-c-group' FROM platforms WHERE slug = 'okx' AND deleted_at IS NULL;
-- bybit（5）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'bybit' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'bybit' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_options', 'seed-c-group' FROM platforms WHERE slug = 'bybit' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_copy_trading', 'seed-c-group' FROM platforms WHERE slug = 'bybit' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'bybit' AND deleted_at IS NULL;
-- coinbase（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'coinbase' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'coinbase' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'coinbase' AND deleted_at IS NULL;
-- kraken（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'kraken' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'kraken' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'kraken' AND deleted_at IS NULL;
-- upbit（2）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'upbit' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'upbit' AND deleted_at IS NULL;
-- bitget（4）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'bitget' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'bitget' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_copy_trading', 'seed-c-group' FROM platforms WHERE slug = 'bitget' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'bitget' AND deleted_at IS NULL;
-- kucoin（4）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'kucoin' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'kucoin' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_copy_trading', 'seed-c-group' FROM platforms WHERE slug = 'kucoin' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'kucoin' AND deleted_at IS NULL;
-- gate-io（5）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'gate-io' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'gate-io' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_options', 'seed-c-group' FROM platforms WHERE slug = 'gate-io' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_copy_trading', 'seed-c-group' FROM platforms WHERE slug = 'gate-io' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'gate-io' AND deleted_at IS NULL;
-- cwallet（4）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'cwallet' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'cwallet' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'cwallet' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_wallet', 'seed-c-group' FROM platforms WHERE slug = 'cwallet' AND deleted_at IS NULL;
-- mexc（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'mexc' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'mexc' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'mexc' AND deleted_at IS NULL;
-- htx（4）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'htx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'htx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_copy_trading', 'seed-c-group' FROM platforms WHERE slug = 'htx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'htx' AND deleted_at IS NULL;
-- bingx（4）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'bingx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'bingx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_copy_trading', 'seed-c-group' FROM platforms WHERE slug = 'bingx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'bingx' AND deleted_at IS NULL;
-- coinex（2）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'coinex' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'coinex' AND deleted_at IS NULL;
-- phemex（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'phemex' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'phemex' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_copy_trading', 'seed-c-group' FROM platforms WHERE slug = 'phemex' AND deleted_at IS NULL;
-- 1inch（2）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_swap', 'seed-c-group' FROM platforms WHERE slug = '1inch' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_aggregator', 'seed-c-group' FROM platforms WHERE slug = '1inch' AND deleted_at IS NULL;
-- pancakeswap（2）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_swap', 'seed-c-group' FROM platforms WHERE slug = 'pancakeswap' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'pancakeswap' AND deleted_at IS NULL;
-- gmx（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_swap', 'seed-c-group' FROM platforms WHERE slug = 'gmx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'gmx' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'gmx' AND deleted_at IS NULL;
-- uniswap（1）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_swap', 'seed-c-group' FROM platforms WHERE slug = 'uniswap' AND deleted_at IS NULL;
-- hyperliquid（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'hyperliquid' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'hyperliquid' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'seed-c-group' FROM platforms WHERE slug = 'hyperliquid' AND deleted_at IS NULL;
-- tokenpocket（2）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_wallet', 'seed-c-group' FROM platforms WHERE slug = 'tokenpocket' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_swap', 'seed-c-group' FROM platforms WHERE slug = 'tokenpocket' AND deleted_at IS NULL;
-- imtoken（2）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_wallet', 'seed-c-group' FROM platforms WHERE slug = 'imtoken' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_swap', 'seed-c-group' FROM platforms WHERE slug = 'imtoken' AND deleted_at IS NULL;
-- metamask（2）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_wallet', 'seed-c-group' FROM platforms WHERE slug = 'metamask' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_swap', 'seed-c-group' FROM platforms WHERE slug = 'metamask' AND deleted_at IS NULL;
-- aster（2）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'aster' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'aster' AND deleted_at IS NULL;
-- dydx（1）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'dydx' AND deleted_at IS NULL;
-- jupiter（2）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_swap', 'seed-c-group' FROM platforms WHERE slug = 'jupiter' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_aggregator', 'seed-c-group' FROM platforms WHERE slug = 'jupiter' AND deleted_at IS NULL;
-- lighter（2）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_spot', 'seed-c-group' FROM platforms WHERE slug = 'lighter' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'lighter' AND deleted_at IS NULL;
-- paradex（1）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'paradex' AND deleted_at IS NULL;
-- bc-game（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'bc-game' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'bc-game' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'bc-game' AND deleted_at IS NULL;
-- stake（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'stake' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'stake' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'stake' AND deleted_at IS NULL;
-- shuffle（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'shuffle' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'shuffle' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'shuffle' AND deleted_at IS NULL;
-- thrill（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'thrill' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'thrill' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'thrill' AND deleted_at IS NULL;
-- bk8（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'bk8' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'bk8' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'bk8' AND deleted_at IS NULL;
-- betfury（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'betfury' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'betfury' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'betfury' AND deleted_at IS NULL;
-- betpanda（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'betpanda' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'betpanda' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'betpanda' AND deleted_at IS NULL;
-- rainbet（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'rainbet' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'rainbet' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'rainbet' AND deleted_at IS NULL;
-- cloudbet（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'cloudbet' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'cloudbet' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'cloudbet' AND deleted_at IS NULL;
-- dexsport（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'dexsport' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'dexsport' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'dexsport' AND deleted_at IS NULL;
-- roobet（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'roobet' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'roobet' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'roobet' AND deleted_at IS NULL;
-- duelbits（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'duelbits' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'duelbits' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'duelbits' AND deleted_at IS NULL;
-- rollbit（4）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'rollbit' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'rollbit' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'rollbit' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'seed-c-group' FROM platforms WHERE slug = 'rollbit' AND deleted_at IS NULL;
-- gamdom（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'gamdom' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'gamdom' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'gamdom' AND deleted_at IS NULL;
-- sportsbet（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'sportsbet' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'sportsbet' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'sportsbet' AND deleted_at IS NULL;
-- fortunejack（3）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_slots', 'seed-c-group' FROM platforms WHERE slug = 'fortunejack' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_casino', 'seed-c-group' FROM platforms WHERE slug = 'fortunejack' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_betting', 'seed-c-group' FROM platforms WHERE slug = 'fortunejack' AND deleted_at IS NULL;
