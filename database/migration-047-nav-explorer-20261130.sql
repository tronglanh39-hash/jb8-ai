-- JB8.ai 导航 4 项：Explorer 进 D1 nav_items — migration-047（2026-11-30）
--
-- 背景：用户 2026-11-30 决定接受 4 项导航（首页 / 趣社区 / Web3 App /
-- Blockchain Explorer），早先"导航保持 3 项"的决定作废。P1 E-7 曾把
-- Explorer 以硬编码追加在 components/Header.tsx（不进 D1 配置）；
-- 本迁移把 explorer 行补进 nav_items，本轮同步拆掉 Header 硬编码，
-- 4 项全部走 D1（后台导航编辑可见可改）。
--
-- labels：九语言显示名（用户 2026-11-30 定稿，按语言翻译）：
--   zh-CN 区块链浏览器 / zh-TW 區塊鏈瀏覽器 / en Blockchain Explorer /
--   ko 블록체인 탐색기 / ja ブロックチェーンエクスプローラー /
--   ar مستكشف البلوك تشين / th ตัวสำรวจบล็อกเชน /
--   es Explorador de blockchain / fr Explorateur de blockchain
-- 词典 nav.explorer / explorer.title / explorer.resultTitle 同步改成这组值。
-- INSERT OR IGNORE：已存在时 no-op，可重复执行；不改 migration-003
--（已在线上应用过），新库跑完 003 再跑本迁移自然有 4 项。
INSERT OR IGNORE INTO nav_items (id, labels, href, sort_order, visible, devices, auth_state) VALUES
  ('explorer', '{"zh-CN":"区块链浏览器","zh-TW":"區塊鏈瀏覽器","en":"Blockchain Explorer","ko":"블록체인 탐색기","ja":"ブロックチェーンエクスプローラー","ar":"مستكشف البلوك تشين","th":"ตัวสำรวจบล็อกเชน","es":"Explorador de blockchain","fr":"Explorateur de blockchain"}', '/explorer', 3, 1, 'all', 'all');
