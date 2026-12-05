-- 067 链数据源与限速后台可配：browser_chains 补两列（2026-12-01）
-- 原因：管理端完整性审计 2026-12-01（admin-completeness-audit.md §链管理）——
-- 数据源（source）与限速（rateLimitPerMin）只由代码配置（CHAIN_METAS.source /
-- RATE_LIMIT_PER_MIN）决定，后台只能看不能改。补列后 D1 优先、代码兜底：
-- data_source 为 NULL/空 = 用 CHAIN_METAS.source；rate_limit_per_min 为
-- NULL = 用 RATE_LIMIT_PER_MIN；取数逻辑（lib/chains/config.ts
-- getChainConfig）读库，无行/无值时行为不变；067 未应用的旧库上新代码
-- 读路径分级回退到旧列查询，不影响 rpc_urls 等既有配置。
-- ALTER 不可重复执行，本文件只执行一次（与 migration-064 同例）；
-- 重跑前先 SELECT pragma_table_info(browser_chains) 核对，列已存在则跳过本文件。
ALTER TABLE browser_chains ADD COLUMN data_source TEXT;
ALTER TABLE browser_chains ADD COLUMN rate_limit_per_min INTEGER;
