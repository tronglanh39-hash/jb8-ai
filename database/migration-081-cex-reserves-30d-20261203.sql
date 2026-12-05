-- 081 交易所储备三线图（2026-12-03）：cex_reserves_snapshots 加 30D 净流入列。
-- 30D 净流入与 24H 同口径：价格中性推导（最新日代币量 - 约 30 日前代币量）× 最新价；
-- 由采集 refineExchange 在提炼时算出，随快照 upsert 写入；旧快照该列为 NULL，
-- 读路径回退无 30D 查询，图表显示待接通空态，不编数。
-- 部署顺序：081 在 080 之后。
ALTER TABLE cex_reserves_snapshots ADD COLUMN net_inflow_30d_usd REAL;
