-- 081 回滚：去掉 30D 净流入列（D1 SQLite 支持 DROP COLUMN）。
ALTER TABLE cex_reserves_snapshots DROP COLUMN net_inflow_30d_usd;
