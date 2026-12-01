-- ROLLBACK for migration-055-pancake-rebrand-20261130.sql (Pancake -> PancakeSwap).
-- STAGING ONLY unless a production rollback is explicitly decided by the user.
-- Restores the values observed in the staging D1 pre-checks on 2026-11-30 15:52
-- (platforms row then: name/brand_name 'PancakeSwap', official_url
-- 'https://pancakeswap.finance', brand_color '#1FC7D4', logo_kind 'jb8';
-- translations 8 rows, rewards titles 9, faq questions 18, glossary 1).
-- NOTE: (1) does NOT restore original updated_at timestamps; (2) logo_source
-- is deliberately NOT touched — the pre-055 staging value was not recorded
-- and the field only documents logo provenance; (3) code rollback is separate:
-- git revert the Pancake tree changes + move
-- docs/archive/pancakeswap-jb8-secondary-20261129.svg back to
-- public/platforms/pancakeswap.svg + restore public/platforms/pancakeswap.png
-- handling per docs/drafts/pancake-rename-change-list-20261130.md §1.8.
-- Never run against production D1 without an explicit user decision.
UPDATE platforms SET name='PancakeSwap', brand_name='PancakeSwap', official_url='https://pancakeswap.finance', brand_color='#1FC7D4', logo_kind='jb8', updated_at=datetime('now') WHERE slug='pancakeswap' AND name='Pancake';
UPDATE platform_translations SET name='PancakeSwap', updated_at=datetime('now') WHERE platform_id=(SELECT id FROM platforms WHERE slug='pancakeswap') AND name='Pancake';
UPDATE platform_rewards SET title=REPLACE(title,'Pancake','PancakeSwap') WHERE platform_id=(SELECT id FROM platforms WHERE slug='pancakeswap') AND title LIKE '%Pancake%';
UPDATE platform_faqs SET question=REPLACE(question,'Pancake','PancakeSwap') WHERE platform_id=(SELECT id FROM platforms WHERE slug='pancakeswap') AND question LIKE '%Pancake%';
UPDATE glossary SET term='PancakeSwap' WHERE term='Pancake';
