-- ROLLBACK 073：把 4 行恢复为迁移前的值（Gamdom body 回空串、BC.GAME terms 回原复述文本）。
-- 各语句带新值条件，只回滚本次迁移改过的值；未改过的行不受影响。

UPDATE platform_rewards SET body = '', updated_at = datetime('now')
WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'zh-CN' AND body = '加密娱乐场平台，新用户注册后可参与游戏与平台活动；奖励内容与条款以官方网站为准。';

UPDATE platform_rewards SET body = '', updated_at = datetime('now')
WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'zh-TW' AND body = '加密娛樂場平台，新用戶註冊後可參與遊戲與平台活動；獎勵內容與條款以官方網站為準。';

UPDATE platform_rewards SET terms = '流水要求 40x–45x；BCD 解锁无有效期；最低存款约 10 美元。具体条款以官方网站为准。', updated_at = datetime('now')
WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'zh-CN' AND terms = '礼包分阶段到账；未达条件前奖金与相关盈利无法提现；仅限 18 岁及以上用户参与。';

UPDATE platform_rewards SET terms = '流水要求 40x–45x；BCD 解鎖無有效期；最低存款約 10 美元。具體條款以官方網站為準。', updated_at = datetime('now')
WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'zh-TW' AND terms = '禮包分階段到賬；未達條件前獎金與相關盈利無法提現；僅限 18 歲及以上用戶參與。';
