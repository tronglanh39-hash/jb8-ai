-- JB8.ai — Fun Web 标签提议种子（C 组，2026-11-27，第二轮调整）
--
-- 状态：只交付、不自动落库。Fun Web 打标由 F 组集成时统一落定
-- （H 组子类目 migration-019 与 G 组 VPN migration-018 落定后执行本文件）。
-- 前置：database/migration-016-tags.sql 已应用（tags / tag_translations 表已存在）。
-- 幂等：INSERT OR IGNORE + SELECT 守卫；平台行不存在（如 ESLive 尚未由 B 组
-- 创建、VPN 行尚未由 G 组创建）或已软删除时自动跳过，不报错，可重复执行。
-- 依据：docs/FUN_WEB_RESEARCH_20261127.md（5 家成人视频站业务事实；
-- xHamster 明确含直播）+ 用户 2026-11-27 23:28 决定（ESLive 体育直播，非成人）。
-- VPN 两站待 G 组行落定后补打 vpn 标签（slug 待 G 组确定后填入下表）；
-- 影视站待用户后续添加后打 video-streaming 标签。
-- Apply（F 组集成时）：python3 scripts/apply-d1.py database/seed-tags-fun-web-proposed.sql
--   或 wrangler d1 execute jb8-ai --local --file database/seed-tags-fun-web-proposed.sql

-- missav（1）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_adult_video', 'seed-c-group-fun-web-proposed' FROM platforms WHERE slug = 'missav' AND deleted_at IS NULL;
-- pornhub（1）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_adult_video', 'seed-c-group-fun-web-proposed' FROM platforms WHERE slug = 'pornhub' AND deleted_at IS NULL;
-- xvideos（1）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_adult_video', 'seed-c-group-fun-web-proposed' FROM platforms WHERE slug = 'xvideos' AND deleted_at IS NULL;
-- xnxx（1）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_adult_video', 'seed-c-group-fun-web-proposed' FROM platforms WHERE slug = 'xnxx' AND deleted_at IS NULL;
-- xhamster（2）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_adult_video', 'seed-c-group-fun-web-proposed' FROM platforms WHERE slug = 'xhamster' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_stream', 'seed-c-group-fun-web-proposed' FROM platforms WHERE slug = 'xhamster' AND deleted_at IS NULL;
-- eslive（2）
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_sports_live', 'seed-c-group-fun-web-proposed' FROM platforms WHERE slug = 'eslive' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_live_stream', 'seed-c-group-fun-web-proposed' FROM platforms WHERE slug = 'eslive' AND deleted_at IS NULL;

-- VPN 两站（F 组集成时填：G 组 migration-018 已落盘，slug 为 nordvpn / surfshark）。
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_vpn', 'seed-c-group-fun-web-proposed' FROM platforms WHERE slug = 'nordvpn' AND deleted_at IS NULL;
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_vpn', 'seed-c-group-fun-web-proposed' FROM platforms WHERE slug = 'surfshark' AND deleted_at IS NULL;