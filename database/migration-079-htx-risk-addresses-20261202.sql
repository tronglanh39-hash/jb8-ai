-- 079 HTX 风险地址补 2 个升级地址入种子（2026-12-02）
-- 背景：HTX 跟进 lane（htx-followup-20261202）已把 2 个地址写入生产 D1
-- （现任热钱包 0x9Be5b8A7…、财库 Safe 0xdAA43930…，二次确认后由中可信度
-- 升级为高可信度），但 migration-070 原文未改，全新部署环境不带这 2 行。
-- 本迁移只补种子，不建表、不改 070 原文、不动现有行；生产 D1 已有此 2 行，
-- 部署时 INSERT OR IGNORE 0 变更，仅供新环境复现。
-- 幂等：INSERT OR IGNORE；重跑 0 变更。
-- 值与生产 D1 逐字一致（取自 ~/workspace/jb8-ai-backups/htx-followup-20261202.sql，
-- 含 updated_by='htx-followup-20261202'，保证新环境行与生产行完全相同）。

INSERT OR IGNORE INTO explorer_risk_addresses (address, chain, entity_slug, kind, label, source, source_url, first_listed_at, note, updated_by) VALUES
  ('0x9be5b8a7314552fa47feb1355cd5b4adc7bb7516', 'eth', 'htx', 'hot_wallet', 'HTX 热钱包（现任）', 'Arkham', 'https://arkm.com/explorer/address/0x9be5b8a7314552fa47feb1355cd5b4adc7bb7516', '2026-12-02', '2026-06-04 迁移后现任热钱包；Arkham 标注 HTX: Hot Wallet；2026-03-14 归集至 HTX 48 后迁入；标签商传导标注 EU/UK Sanctioned（实体制裁，非地址级制裁）', 'htx-followup-20261202'),
  ('0xdaa4393013f359fd63a133a3b893d311aba4e471', 'eth', 'htx', 'treasury', 'HTX 财库 Safe 多签', 'Stablescan', 'https://stablescan.achivx.com/entity/htx', '2026-12-02', 'HTX 财库 Safe 多签合约；HTX 2026-09 储备证明点名此地址；Stablescan 列为 HTX wallet', 'htx-followup-20261202');
