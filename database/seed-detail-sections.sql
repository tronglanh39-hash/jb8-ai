-- JB8.ai — 详情页三区个别覆盖行种子（D 组，2026-11-27）
-- 仅写入有已核实特殊事实的平台覆盖行（zh-CN + en），INSERT OR REPLACE 幂等。
-- 类别共享模板（CEX / Chain DEX / Crypto Casino 各一套三区，全九语言）
-- 在 lib/detail-sections.ts 代码层，不逐平台逐语言种 DB 行
-- （30 家 × 9 语言 × 3 区 = 810 行）；后台写入的行优先于代码模板。
-- 其余七语言（zh-TW / ko / ja / ar / th / es / fr）的覆盖行译文已由 G 组
-- 2026-11-27 按 lib/detail-sections.ts 的读取方式合并进代码层
-- PLATFORM_DETAIL_OVERRIDES（docs/i18n-patch-d.json 的
-- detail_section_overrides 块）；DB 行优先于代码覆盖，后台仍可随时写入
-- 行来覆盖此处文本。合并前非中英文按现有回退机制读英文行并标注。
-- GMGN 已取消：不写任何行。
-- 前置：platforms 表须有对应 slug 行，migration-012 已应用。
-- 应用（本地）：对本地 miniflare D1 执行本文件；线上由总协调人随 migration-012 一起应用。
--
-- 来源与核验：
-- * Kraken 参与条件：官方条款明确“18 岁以上或当地成年年龄”；Intermediate
--  级验证、入金/交易各 ≥100 美元、英/加/瑞士/阿根廷/澳大利亚不合资格、
--  美国四州除外、奖励 30 天提款冻结——2026-11-27 奖励核查
--  （docs/REWARDS_RESEARCH_20261127.md §5）。
-- * Gate.io 操作指引：50 USDT 持仓券须交易 5,000 USDT 解锁；活动任务与
--  活动期 2026-11-20 至 2026-12-04 UTC——2026-11-27 奖励核查
--  （docs/REWARDS_RESEARCH_20261127.md §9，来源 gate.com 官方公告）。
-- * BC.GAME 风险披露：流水 40x–45x、最低存款约 10 美元、已解锁 BCD 无
--  有效期——2026-11-26 核查（第三方评测；
--  database/seed-platform-rewards-bcgame.sql）。

-- Kraken：参与条件（eligibility）
INSERT OR REPLACE INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status) VALUES
('ds-kraken-eligibility-zh-CN', (SELECT id FROM platforms WHERE slug = 'kraken'), 'zh-CN', 'eligibility', '参与条件', '1. 年龄：须年满 18 岁或达到当地成年年龄（以 Kraken 官方条款为准）。
2. 身份验证：须完成 Intermediate 级身份验证方可参与奖励活动。
3. 奖励条件（以官方活动页为准）：法币入金不少于 100 美元，且合格现货交易不少于 100 美元。
4. 地区限制：英国、加拿大、瑞士、阿根廷、澳大利亚居民不合资格；美国缅因州、纽约州、华盛顿州、佛罗里达州除外，具体以官方条款为准。
5. 奖励到账后 30 天内不可提现（提款冻结），以官方条款为准。', 0, 'published'),
('ds-kraken-eligibility-en', (SELECT id FROM platforms WHERE slug = 'kraken'), 'en', 'eligibility', 'Eligibility', '1. Age: you must be 18 or older, or of legal age in your jurisdiction (per Kraken''s official terms).
2. Identity verification: Intermediate-level verification is required to take part in reward promotions.
3. Reward conditions (per the official promotion page): a fiat deposit of at least $100 and at least $100 in eligible spot trading.
4. Regional limits: residents of the UK, Canada, Switzerland, Argentina and Australia are not eligible; Maine, New York, Washington and Florida are excluded in the US. See the official terms for details.
5. Rewards cannot be withdrawn for 30 days after they are credited (withdrawal hold), per the official terms.', 0, 'published');

-- Gate.io：操作指引（guide）
INSERT OR REPLACE INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status) VALUES
('ds-gate-io-guide-zh-CN', (SELECT id FROM platforms WHERE slug = 'gate-io'), 'zh-CN', 'guide', '操作指引', '1. 通过活动页报名（Join Now），并先完成身份验证。
2. 下载 Gate App 并首次登录。
3. 首存不少于 50 USDT 并持有 24 小时。
4. 按活动页完成任务：首笔期货交易量不少于 200 USDT、首笔 CFD 交易量不少于 500 USDT、首笔 Convert 交易不少于 10 USDT。
5. 50 USDT 持仓券须交易至少 5,000 USDT 方可解锁使用；奖励先到先得，发完即止。活动期限与全部条件以官方公告为准（本次核实活动：2026-11-20 至 2026-12-04 UTC）。', 1, 'published'),
('ds-gate-io-guide-en', (SELECT id FROM platforms WHERE slug = 'gate-io'), 'en', 'guide', 'How to use', '1. Sign up on the promotion page (Join Now) and complete identity verification first.
2. Download the Gate App and log in for the first time.
3. Make a first deposit of at least 50 USDT and hold it for 24 hours.
4. Complete the tasks on the promotion page: first futures trading volume of at least 200 USDT, first CFD trading volume of at least 500 USDT, and first Convert trade of at least 10 USDT.
5. The 50 USDT position voucher can only be unlocked after trading at least 5,000 USDT; rewards are first come, first served until they run out. The promotion period and full conditions are per the official announcement (verified promotion: 2026-11-20 to 2026-12-04 UTC).', 1, 'published');

-- BC.GAME：风险披露（risk）
INSERT OR REPLACE INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status) VALUES
('ds-bc-game-risk-zh-CN', (SELECT id FROM platforms WHERE slug = 'bc-game'), 'zh-CN', 'risk', '风险披露', '加密资产价格波动剧烈，投注资金可能损失全部本金。BC.GAME 新用户奖励附带 40x–45x 流水要求，未满足流水前奖金与相关盈利可能无法提现；已解锁的 BCD 没有有效期。最低存款约 10 美元。仅限 18 岁及以上用户参与；请理性投注、量力而行，遵守所在地区的法律法规。', 2, 'published'),
('ds-bc-game-risk-en', (SELECT id FROM platforms WHERE slug = 'bc-game'), 'en', 'risk', 'Risk disclosure', 'Crypto asset prices are highly volatile, and you may lose your entire stake. The BC.GAME new-player bonus carries a 40x–45x wagering requirement: bonus funds and related winnings may not be withdrawable until it is met; unlocked BCD never expires. The minimum deposit is around $10. Only users aged 18 or older may take part. Bet responsibly, within your means, and follow the laws of your region.', 2, 'published');

-- 共 6 行。GMGN 不写行。
