-- migration-055-pancake-rebrand-20261130.sql
-- PancakeSwap → Pancake 改名（用户 2026-11-30 14:42 拍板：改成 Pancake，用新标上线；slug 保持 pancakeswap 不变）。
-- 幂等：5 条 UPDATE 全部按值守卫；第二遍 0 行。
--   注意：第 1 条的 `AND name <> 'Pancake'` 守卫是 2026-11-30 15:30 协调人补的——
--   原文无守卫时第二遍会重打 updated_at（1 行），不满足“第二遍 0 行”；加守卫后首遍
--   语义完全相同（WHERE 仍只命中 slug='pancakeswap' 的 1 行），重跑为真 no-op。
-- verified_at：platforms 表无 verified_at 列（已核实），无须保留；platform_rewards
--   的 verified_at 本迁移不写、不动。platform_rewards / platform_faqs 虽有 updated_at
--   列，本迁移亦不写（只改标题/问题文本）。
-- staging 预检实测（2026-11-30 15:30，staging D1 只读）：首遍预期 [1, 8, 9, 18, 1] = 37 行
--   （translations 8 行：ar/en/es/fr/ja/ko/th/zh-CN，zh-TW 无此名行；glossary 1 行）。
-- 执行：仅 staging D1；生产 D1 绝不执行。
UPDATE platforms SET name='Pancake', brand_name='Pancake', official_url='https://pancake.xyz', brand_color='#FFA158', logo_kind='official', logo_source='Pancake 官网 CDN：https://assets.pancakeswap.finance/web/homepage-v4/（nav-logo-mark.svg + footer-logo-wordmark.svg 拼合；旧 2021 kit 不用）', updated_at=datetime('now') WHERE slug='pancakeswap' AND name <> 'Pancake';
UPDATE platform_translations SET name='Pancake', updated_at=datetime('now') WHERE platform_id=(SELECT id FROM platforms WHERE slug='pancakeswap') AND name='PancakeSwap';
UPDATE platform_rewards SET title=REPLACE(title,'PancakeSwap','Pancake') WHERE platform_id=(SELECT id FROM platforms WHERE slug='pancakeswap') AND title LIKE '%PancakeSwap%';
UPDATE platform_faqs SET question=REPLACE(question,'PancakeSwap','Pancake') WHERE platform_id=(SELECT id FROM platforms WHERE slug='pancakeswap') AND question LIKE '%PancakeSwap%';
UPDATE glossary SET term='Pancake' WHERE term='PancakeSwap';
