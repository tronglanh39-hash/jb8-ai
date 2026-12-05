-- 078 交易所资产看板（DefiLlama CEX Transparency，2026-12-02）
-- cex_reserves_snapshots：每小时采集提炼后的快照，每家一行，(slug, snapshot_date) 唯一；
-- snapshot_date 为 DefiLlama 数据点本身的 UTC 日期（日快照口径），不是抓取时间；
-- 同一天多次采集 upsert 同一行（日内更新点会修正当日数值）。
-- 只建新表，不动现有表；采集运行记录复用 evaluation_collection_runs（071，
-- platform_slug='cex-reserves'）。
-- 部署顺序：078 在 077 之后。
CREATE TABLE IF NOT EXISTS cex_reserves_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'unavailable')),
  total_assets_usd REAL,
  change_24h_usd REAL,
  change_24h_pct REAL,
  net_inflow_24h_usd REAL,
  btc_amount REAL,
  btc_usd REAL,
  eth_amount REAL,
  eth_usd REAL,
  usdt_amount REAL,
  usdt_usd REAL,
  usdc_amount REAL,
  usdc_usd REAL,
  snapshot_date TEXT NOT NULL,
  source_url TEXT,
  por_url TEXT,
  fetched_at TEXT NOT NULL,
  UNIQUE(slug, snapshot_date)
);
CREATE INDEX IF NOT EXISTS idx_cex_reserves_snapshot_date ON cex_reserves_snapshots(snapshot_date);
