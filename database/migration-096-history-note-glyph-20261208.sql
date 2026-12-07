-- 096 历史快照 note 缺字符号：2026-12-01 / 2026-12-02 两条快照 note 里的 →（U+2192）
--   不在 Geist latin 子集内，字体受限环境显示为空框；统一改成 ›（U+203A，latin 子集
--   U+2000–206F 内；与第五批词典流程串做法一致）。
-- 范围：evaluation_translations 里这两条快照的 note 行（迁移 087 写入的 18 行；
--   含 → 的为其中 16 行，ar 两行用“من X إلى Y”写法、无 → 不动）。11-30 快照 note
--   无 →（074 的唯一 → 在注释里的部署顺序），不受影响。
-- zh-CN 原文不在表里（按 087 体例，缺行回退 lib/data/evaluation-history.json 原文），
--   JSON 源文件同步改（同批提交）。
-- 写法：UPDATE + REPLACE，WHERE 含 LIKE '%→%'，幂等：重跑改 0 行。
-- 可逆：ROLLBACK 文件把 › 换回 →（096 之前这些行不含 ›，等价还原）。
-- 本地验证：tests/evaluation-history-notes-096.test.ts（内存库 074+087+096 应用 /
--   回滚 / 幂等）。只写文件、不执行生产 D1；随下次部署应用。
-- 注意：不改 migration-087 文件本身（已应用迁移不可变；087 测试仍按原文断言）。

UPDATE evaluation_translations
SET text = REPLACE(text, '→', '›'), updated_at = datetime('now')
WHERE entity_type = 'history_snapshot'
  AND entity_key IN ('2026-12-01', '2026-12-02')
  AND module = ''
  AND field = 'note'
  AND text LIKE '%→%';
