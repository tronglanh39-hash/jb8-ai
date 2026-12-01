-- JB8.ai — D1 migration 031（F4 组，2026-11-28，G13 广告主独立表）
--
-- 缺口（FRONTEND_BACKEND_MAP.md G13）：广告主此前只有素材 ad_creatives
-- 的 advertiser 文本字段聚合——同名打字会产生重复广告主、改名须逐条改
-- 素材、无联系方式/状态/结算信息可维护。
--
-- 本迁移：
--   1. 新建 advertisers 表（id、name UNIQUE COLLATE NOCASE、contact_name、
--      contact_email、contact_im、status、notes、created_at/updated_at）。
--      status 取值与 lib/ads.ts 的 Advertiser 类型一致：
--      draft（未启用）/ active（投放中）/ suspended（已停用）。
--   2. 回填：把已有 advertiser 字符串去重建行（TRIM 去空格、大小写不敏感
--      去重，如 "Acme" / "Acme " / "ACME" 只建一行；空字符串不建行）。
--   3. ad_creatives 新增 advertiser_id 外键列（REFERENCES advertisers(id)；
--      D1 与本项目其它外键一样由应用层守卫，不依赖数据库强制约束）。
--      advertiser 文本列保留作展示冗余：旧素材无 advertiser_id 时前台与
--      报表回退显示 advertiser 文本；写接口双写保持两者一致。
--   4. 回填关联：按名称把已有素材挂到对应广告主行。
--
-- 停用语义（应用层，见 lib/advertisers.ts 与 lib/ads.ts serveAd）：
--   status='suspended' 的广告主名下素材立即停止投放（serveAd 排除），
--   但素材本身的 approved 状态不动，恢复 active 后即恢复投放；活动行
--   状态亦不动。draft 同理不投放。
--
-- 幂等说明：建表 / 索引 IF NOT EXISTS、回填 INSERT OR IGNORE、关联
--   UPDATE 只写 advertiser_id IS NULL 的行，重复执行结果不变。
--   例外是 SQLite 没有 ADD COLUMN IF NOT EXISTS，本文件 ALTER 只执行一次
--   （与 migration-008/013/017 同款口径）；重复执行会在该语句报错退出，
--   库内容不变，属预期行为，执行前请备份 D1。
--   应用层已做兼容：旧库缺 advertisers 表 / 缺 advertiser_id 列时，
--   serveAd 与素材读写接口回退到纯 advertiser 文本口径，前台展示不受影响。
-- 应用（本地）：python3 scripts/apply-d1.py database/migration-031-advertisers.sql
-- 线上由总协调人随部署一起应用；应用前请备份 D1。禁止直接对线上库执行。

CREATE TABLE IF NOT EXISTS advertisers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  contact_name TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL DEFAULT '',
  contact_im TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'suspended')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- §1 回填：已有 advertiser 字符串去重建行（TRIM + 大小写不敏感；
-- 同名不同写法的行只保留第一次出现的写法作标准名）。
INSERT OR IGNORE INTO advertisers (id, name, status, created_at, updated_at)
SELECT 'adv_' || lower(hex(randomblob(8))), TRIM(advertiser), 'active', datetime('now'), datetime('now')
  FROM (SELECT DISTINCT TRIM(advertiser) AS advertiser FROM ad_creatives WHERE TRIM(advertiser) <> '');

-- §2 素材挂广告主外键（保留 advertiser 文本作展示冗余）。
ALTER TABLE ad_creatives ADD COLUMN advertiser_id TEXT REFERENCES advertisers(id);

CREATE INDEX IF NOT EXISTS idx_ad_creatives_advertiser_id ON ad_creatives(advertiser_id);

-- §3 回填关联：按名称（大小写不敏感，NOCASE 排序规则）挂行。
UPDATE ad_creatives
   SET advertiser_id = (SELECT a.id FROM advertisers a WHERE a.name = TRIM(ad_creatives.advertiser))
 WHERE advertiser_id IS NULL AND TRIM(advertiser) <> '';
