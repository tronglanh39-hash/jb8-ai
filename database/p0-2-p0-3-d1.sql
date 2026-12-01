-- JB8.ai P0 轮 D1 应用（2026-11-30 04:32 CST，P0 实施组）。
-- 应用方式：python3 scripts/d1-exec.py --file database/p0-2-p0-3-d1.sql
-- 备份：~/workspace/jb8-ai-backups/d1-jb8-ai-20261130-0432.sql（应用前完整导出）。
-- 回滚：见同目录外备份 README（P0 轮一节）。
--
-- P0-2(a) 社区置顶“测试广告 TEST”清理：暂停活动 camp-test-community-banner
-- （方案 A，可逆）。素材 cr-test-community-banner 与广告位
-- slot-community-banner 不动；A–E 测试广告（cr-test-a~e / camp-test-a~e）不动。
UPDATE ad_campaigns SET status = 'paused', updated_at = datetime('now')
 WHERE id = 'camp-test-community-banner' AND status = 'active';

-- P0-2(b) BC.GAME 测试评价驳回：行 id=prev_mwwki5mlsesm71me（bc-game，5★，
-- 昵称 555，内容“遭够了兄弟们”，approved）。后台审核接口
-- POST /api/admin/reviews/{id}/moderate 需管理员会话，本轮无管理员会话可用，
-- 按任务书走 D1 回退路径；审计行按下文手工补记（与接口 audit() 同格式，
-- actor 标明为 P0 轮 D1 回退执行）。
UPDATE platform_reviews SET status = 'rejected', updated_at = datetime('now')
 WHERE id = 'prev_mwwki5mlsesm71me' AND status = 'approved';

-- 审计补记（接口同款 action/entity；actor_email 标明执行方为 P0 轮 D1 回退）。
INSERT INTO audit_logs (id, actor_id, actor_email, action, entity, entity_id, before_json, after_json, ip)
VALUES ('audit_p0_20261130_banner', '', 'p0-round@jb8.ai', 'ad_campaign.pause', 'ad_campaigns', 'camp-test-community-banner',
 '{"status":"active"}', '{"status":"paused","reason":"P0-2(a) 社区置顶测试广告清理（方案 A，可逆）"}', '');
INSERT INTO audit_logs (id, actor_id, actor_email, action, entity, entity_id, before_json, after_json, ip)
VALUES ('audit_p0_20261130_review', '', 'p0-round@jb8.ai', 'platform_review.reject', 'platform_reviews', 'prev_mwwki5mlsesm71me',
 '{"status":"approved","platform_slug":"bc-game","rating":5,"user_label":"555"}', '{"status":"rejected","reason":"测试内容清理","note":"P0-2(b) D1 回退执行（无管理员会话调 moderate 接口）"}', '');

-- P0-3 BC.GAME 奖励 badge：占位文案“JB8.ai Best Web3 App Community”同义翻译
-- → 真实优惠摘要（分阶段现金匹配首存礼包 + 第四次存款 BCD 返水最高 360%，
-- 来源：站内已核实 body（第三方链接已删）
-- 不采信 470% 等无出处数字）。只改 badge 列，其余列不动。
UPDATE platform_rewards SET badge = '首存礼包 · BCD返水最高360%', updated_at = datetime('now') WHERE id = 'rw-bcgame-zh-CN';
UPDATE platform_rewards SET badge = '首存禮包 · BCD返水最高360%', updated_at = datetime('now') WHERE id = 'rw-bcgame-zh-TW';
UPDATE platform_rewards SET badge = 'First-deposit pack · up to 360% BCD rakeback', updated_at = datetime('now') WHERE id = 'rw-bcgame-en';
UPDATE platform_rewards SET badge = '첫 입금 패키지 · 최대 360% BCD 레이크백', updated_at = datetime('now') WHERE id = 'rw-bcgame-ko';
UPDATE platform_rewards SET badge = '初回入金パック · BCDレーキバック最大360%', updated_at = datetime('now') WHERE id = 'rw-bcgame-ja';
UPDATE platform_rewards SET badge = 'حزمة الإيداع الأول · استرداد BCD حتى 360%', updated_at = datetime('now') WHERE id = 'rw-bcgame-ar';
UPDATE platform_rewards SET badge = 'แพ็กฝากแรก · รับ BCD คืนสูงสุด 360%', updated_at = datetime('now') WHERE id = 'rw-bcgame-th';
UPDATE platform_rewards SET badge = 'Pack de primer depósito · rakeback en BCD hasta el 360%', updated_at = datetime('now') WHERE id = 'rw-bcgame-es';
UPDATE platform_rewards SET badge = 'Pack de premier dépôt · rakeback en BCD jusqu''à 360%', updated_at = datetime('now') WHERE id = 'rw-bcgame-fr';

-- 核对查询（应用后应返回：paused 1 行；rejected 1 行；badge 9 行新值；占位 badge 0 行）。
-- SELECT id, status FROM ad_campaigns WHERE id = 'camp-test-community-banner';
-- SELECT id, status FROM platform_reviews WHERE id = 'prev_mwwki5mlsesm71me';
-- SELECT id, badge FROM platform_rewards WHERE id LIKE 'rw-bcgame-%' ORDER BY locale;
-- SELECT COUNT(*) AS n FROM platform_rewards WHERE badge LIKE '%Best Web3 App Community%' OR badge LIKE '%最佳Web3%';
