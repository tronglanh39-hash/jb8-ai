-- ROLLBACK 087：删除本迁移写入的 18 行历史快照 note 译文（不删表、不动 074 的行）。

DELETE FROM evaluation_translations WHERE entity_type = 'history_snapshot' AND entity_key IN ('2026-12-01', '2026-12-02');
