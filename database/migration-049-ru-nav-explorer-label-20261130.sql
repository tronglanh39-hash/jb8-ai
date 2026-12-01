-- JB8.ai 俄语 ru 第十语言：nav_items explorer 行补 ru 标签 — migration-049（2026-11-30）
--
-- 背景：migration-047 把 explorer 行入库时只有九语言标签；俄语轮（第十语言）
-- 须把 ru 标签 "Обозреватель блокчейна"（用户 2026-11-30 07:13 定名决定：
-- explorer 按语言本地化命名，ru 为「Обозреватель блокчейна」）补进该行。
-- 其余 9 语言标签与 migration-047 完全一致，不动 href / sort_order / visible。
-- UPDATE（非 INSERT OR IGNORE）：该行已存在，INSERT OR IGNORE 会 no-op。
-- 幂等：重复执行结果相同（labels 写死为同一 10 语言 JSON）。
UPDATE nav_items SET labels = '{"zh-CN":"区块链浏览器","zh-TW":"區塊鏈瀏覽器","en":"Blockchain Explorer","ko":"블록체인 탐색기","ja":"ブロックチェーンエクスプローラー","ar":"مستكشف البلوك تشين","th":"ตัวสำรวจบล็อกเชน","es":"Explorador de blockchain","fr":"Explorateur de blockchain","ru":"Обозреватель блокчейна"}' WHERE id = 'explorer';
