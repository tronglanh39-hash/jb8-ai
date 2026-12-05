-- 070 浏览器已知风险地址（实体归属层，2026-12-01）
-- 幂等：全部 IF NOT EXISTS / INSERT OR IGNORE；重跑 0 变更。
-- 约定（沿用 063/066/068）：只建新表，不动现有表；不设跨表外键
-- （chain / entity_slug 只存文本，应用层关联）；审计复用 audit_logs
-- （action 为 risk_address.create / .update / .delete，无需改表）。
-- 语义：地址存小写 0x 格式，全仓唯一；浏览器地址结果页按
-- （address, chain）查一行，命中即展示实体归属横幅；未命中无横幅。
-- 启发式风险分析（lib/chains/risks.ts）不动：本表是另一层“实体归属”，
-- 只认名单里的已知地址，不做行为判定。
-- 种子只放 7 个高可信度地址（HTX 热钱包 3、2023-09 黑客 2、2023-11
-- Heco 桥黑客收款与运营方密钥 2）；2 个中可信度地址（2026-06-04 迁移后
-- 现任热钱包 0x9Be5b8A7314552FA47FeB1355CD5b4ADC7Bb7516、HTX 财库 Safe
-- 多签 0xdAA4393013F359fD63a133A3b893D311Aba4e471）单源待二次确认，不入种子。

CREATE TABLE IF NOT EXISTS explorer_risk_addresses (
  address TEXT NOT NULL PRIMARY KEY,            -- 小写 0x 地址（0x + 40 位十六进制）
  chain TEXT NOT NULL,                          -- 链 id（如 eth）
  entity_slug TEXT NOT NULL,                    -- 实体 slug（如 htx）
  kind TEXT NOT NULL CHECK (kind IN ('hot_wallet','hacker','operator','treasury')),
  label TEXT NOT NULL,                          -- 展示标签（如 HTX 热钱包）
  source TEXT NOT NULL,                         -- 来源（如 Arkham）
  source_url TEXT NOT NULL DEFAULT '',          -- 来源链接（无可信深链时为空）
  first_listed_at TEXT NOT NULL DEFAULT '2026-12-01',
  note TEXT NOT NULL DEFAULT '',                -- 备注（如事件与金额）
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_explorer_risk_addresses_entity ON explorer_risk_addresses (entity_slug);
CREATE INDEX IF NOT EXISTS idx_explorer_risk_addresses_chain ON explorer_risk_addresses (chain);

-- 种子：HTX 热钱包（Arkham 标注 HTX: Hot Wallet）
INSERT OR IGNORE INTO explorer_risk_addresses (address, chain, entity_slug, kind, label, source, source_url, first_listed_at, note, updated_by) VALUES
  ('0x0577a79cfc63bbc0df38833ff4c4a3bf2095b404', 'eth', 'htx', 'hot_wallet', 'HTX 热钱包', 'Arkham', '', '2026-12-01', 'Arkham 标注 HTX: Hot Wallet', 'migration-070'),
  ('0xf66852bc122fd40bfecc63cd48217e88bda12109', 'eth', 'htx', 'hot_wallet', 'HTX 热钱包', 'Arkham', '', '2026-12-01', 'Arkham 标注 HTX: Hot Wallet', 'migration-070'),
  ('0x2abc22eb9a09ebbe7b41737ccde147f586efeb6a', 'eth', 'htx', 'hot_wallet', 'HTX 热钱包（2023-09 被盗受害方）', 'Cyvers / Cointelegraph', '', '2026-12-01', '2023-09 被盗受害方，转出 4999 ETH（约 790 万美元）', 'migration-070');

-- 种子：已知攻击者地址（2023-09 HTX 热钱包被盗，Justin Sun 公开点名）
INSERT OR IGNORE INTO explorer_risk_addresses (address, chain, entity_slug, kind, label, source, source_url, first_listed_at, note, updated_by) VALUES
  ('0xdb1d74467c9042517a354304256e0d658d8aec83', 'eth', 'htx', 'hacker', '已知攻击者地址（2023-09）', 'Justin Sun 公开点名', '', '2026-12-01', '2023-09 HTX 热钱包被盗事件相关地址', 'migration-070'),
  ('0x799982b75ba538f211871cba50fa1a42ada9ab5e', 'eth', 'htx', 'hacker', '已知攻击者地址（2023-09）', 'Justin Sun 公开点名', '', '2026-12-01', '2023-09 HTX 热钱包被盗事件相关地址', 'migration-070');

-- 种子：2023-11 Heco 桥被盗（黑客收款地址与被盗用的运营方密钥地址）
INSERT OR IGNORE INTO explorer_risk_addresses (address, chain, entity_slug, kind, label, source, source_url, first_listed_at, note, updated_by) VALUES
  ('0xfc146d1caf6ba1d1ce6dcb5b35dcbf895f50b0c4', 'eth', 'htx', 'hacker', '已知攻击者地址（2023-11 Heco 桥）', '链上取证', '', '2026-12-01', '2023-11 Heco 桥被盗事件收款地址（约 8660 万美元）', 'migration-070'),
  ('0x3d655889d197125fb90dcb72e4a287a8410ed1b9', 'eth', 'htx', 'operator', 'Heco 桥运营方密钥地址', 'PeckShield', '', '2026-12-01', '2023-11 Heco 桥运营方密钥被盗用', 'migration-070');
