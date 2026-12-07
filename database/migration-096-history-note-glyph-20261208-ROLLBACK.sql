-- ROLLBACK 096：把 2026-12-01 / 2026-12-02 两条快照 note 里的 › 换回 →。
-- 096 之前这些行不含 ›，REPLACE 等价还原；不删行、不动 11-30 快照与其他行。

UPDATE evaluation_translations
SET text = REPLACE(text, '›', '→'), updated_at = datetime('now')
WHERE entity_type = 'history_snapshot'
  AND entity_key IN ('2026-12-01', '2026-12-02')
  AND module = ''
  AND field = 'note'
  AND text LIKE '%›%';
