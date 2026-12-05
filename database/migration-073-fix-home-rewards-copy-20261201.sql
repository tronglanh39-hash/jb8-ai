-- 073 首页奖励精选文案修复（2026-12-01）
-- 背景：首页视觉走查（2026-12-01 23:38–23:45，正式站实拍 1280/390）发现两处奖励数据问题：
-- ② Gamdom 卡近乎空白：zh-CN / zh-TW 的 body 为空 —— migration-062（2026-11-30 返佣清理）
--    有意清空了 9 语种 Gamdom body（整格即返水表述）。本次补一段无返佣 / 返水表述的描述，
--    与其他五卡对齐；其余 7 语种同为空卡，待翻译 lane 补（本迁移只动 zh-CN / zh-TW）。
-- ③ BC.GAME 卡描述自我重复：zh-CN / zh-TW 的 terms 是 body 三事实（40x–45x 流水、
--    BCD 无有效期、最低存款约 10 美元）的浓缩复述。本次重写 terms，不再重复三事实。
-- 幂等：UPDATE 按 (platform_id, locale) 定位 + 旧值条件，重跑改 0 行；只动 body/terms
--    与 updated_at，不动标题、badge、状态与其他语种。
-- 部署顺序：067 → 068 → 069 → 070 → 071 → 072 → 073。
-- 可逆：ROLLBACK 文件把 4 行恢复为旧值（Gamdom body 回空串、BC.GAME terms 回原复述文本）。

UPDATE platform_rewards SET body = '加密娱乐场平台，新用户注册后可参与游戏与平台活动；奖励内容与条款以官方网站为准。', updated_at = datetime('now')
WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'zh-CN' AND body = '';

UPDATE platform_rewards SET body = '加密娛樂場平台，新用戶註冊後可參與遊戲與平台活動；獎勵內容與條款以官方網站為準。', updated_at = datetime('now')
WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'zh-TW' AND body = '';

UPDATE platform_rewards SET terms = '礼包分阶段到账；未达条件前奖金与相关盈利无法提现；仅限 18 岁及以上用户参与。', updated_at = datetime('now')
WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'zh-CN' AND terms = '流水要求 40x–45x；BCD 解锁无有效期；最低存款约 10 美元。具体条款以官方网站为准。';

UPDATE platform_rewards SET terms = '禮包分階段到賬；未達條件前獎金與相關盈利無法提現；僅限 18 歲及以上用戶參與。', updated_at = datetime('now')
WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'zh-TW' AND terms = '流水要求 40x–45x；BCD 解鎖無有效期；最低存款約 10 美元。具體條款以官方網站為準。';
