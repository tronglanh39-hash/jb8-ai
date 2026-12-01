-- migration-045-p1-rewards-i18n-community-20261130.sql — P1 语言与社区组（L-1 / L-2 / C-2）
--
-- 内容：
--   1. platform_rewards 加结构化金额列：amount（REAL，金额数值；无金额为 NULL）、
--      currency（TEXT，货币/代币代码，如 USD、USDT、BTC、UNI；非法币金额不套
--      Intl 货币格式，见 components/RewardAmount.tsx）、qualifier（TEXT，金额
--      语义：up_to 最高 / limited_time 限时活动 / percent_up_to 最高百分比 /
--      rebate_up_to 最高返佣百分比 / referral 推荐奖励百分比 / points 积分奖励 /
--      token_reward 代币奖励；无金额语义为 NULL）。
--      旧 badge 列保留：结构化值齐全时前台优先渲染结构化金额（按 locale 用
--      Intl 格式化），缺失时回退 badge 原文；后台仍可编辑 badge。
--   2. 回填：以下徽章原文在九语言行完全一致（从未本地化），按 badge 原文
--      精确匹配回填——数值与币种均来自 badge 原文 + 奖励 body 核对，
--      未新增任何事实：
--        bybit 最高 5,100 USDT        -> 5100 USDT up_to
--        coinbase 最高 $2,000 BTC     -> 2000 USD up_to（美元计价、BTC 发放，见 body）
--        cloudbet 最高 $2,500 现金    -> 2500 USD up_to
--        gate-io 最高 10,000+ USDT    -> 10000 USDT up_to（“10,000+”取下限 10000）
--        shuffle 200% 最高 $2,000     -> 2000 USD up_to
--        stake 200% 最高 $4,000       -> 4000 USD up_to
--        betpanda 100% 最高 1 BTC     -> 1 BTC up_to
--        upbit 限时活动               -> limited_time（无金额）
--        aster 最高 30% 返佣          -> 30 rebate_up_to
--        betfury 最高 590% + 225 免费旋转 -> 590 percent_up_to（旋转次数在 body 中）
--        hyperliquid 10% 推荐奖励     -> 10 referral
--        metamask 积分奖励            -> points（无金额）
--        uniswap UNI 奖励             -> UNI token_reward
--   3. 三枚多值徽章无法用单 amount 表达（dexsport 体育/娱乐场双百分比、
--      gmx 5%–15% 区间、rainbet 百分比 + 免费旋转次数），改按语言逐行翻译
--      badge（仅翻译，不改数值与事实；zh-CN 行保持原文）。
--      其余徽章（kraken $5–$100 BTC、cwallet 10 USDC + 2 USDC、nordvpn /
--      surfshark 各语言已本地化的退款保证、bc-game 英文）无中文残留，不动。
--   4. 社区分类 home 改名 Web3（P1 C-2：与主导航 Home 重名）：只改
--      community_categories 的中英文显示名，slug 保持 home 不变，
--      已有帖子不受影响；lib/community.ts 内置常量同步改名。
--
-- 幂等说明：SQLite 没有 ADD COLUMN IF NOT EXISTS，本文件的 3 条 ALTER
-- 只执行一次——列已存在时重跑会报 duplicate column；UPDATE 均按精确
-- 旧值匹配，可重复执行（第二次匹配 0 行）。应用前请先备份。
-- 部署顺序：先应用本迁移，再部署含结构化奖励的代码；代码对未应用迁移
-- 的旧库有回退（lib/rewards.ts 缺列时按无结构化值读 badge，不 500）。
-- 应用（本地）：npx wrangler d1 execute jb8-ai --local --file database/migration-045-p1-rewards-i18n-community-20261130.sql
-- 线上由总协调人随部署一起应用；不要直接对线上库做本文件以外的操作。

ALTER TABLE platform_rewards ADD COLUMN amount REAL;
ALTER TABLE platform_rewards ADD COLUMN currency TEXT;
ALTER TABLE platform_rewards ADD COLUMN qualifier TEXT;

-- 2) 结构化回填（按平台 slug + badge 原文精确匹配，九语言行一次性回填）
UPDATE platform_rewards SET amount = 5100, currency = 'USDT', qualifier = 'up_to'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'bybit') AND badge = '最高 5,100 USDT';
UPDATE platform_rewards SET amount = 2000, currency = 'USD', qualifier = 'up_to'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'coinbase') AND badge = '最高 $2,000 BTC';
UPDATE platform_rewards SET amount = 2500, currency = 'USD', qualifier = 'up_to'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'cloudbet') AND badge = '最高 $2,500 现金';
UPDATE platform_rewards SET amount = 10000, currency = 'USDT', qualifier = 'up_to'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gate-io') AND badge = '最高 10,000+ USDT';
UPDATE platform_rewards SET amount = 2000, currency = 'USD', qualifier = 'up_to'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'shuffle') AND badge = '200% 最高 $2,000';
UPDATE platform_rewards SET amount = 4000, currency = 'USD', qualifier = 'up_to'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'stake') AND badge = '200% 最高 $4,000';
UPDATE platform_rewards SET amount = 1, currency = 'BTC', qualifier = 'up_to'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'betpanda') AND badge = '100% 最高 1 BTC';
UPDATE platform_rewards SET qualifier = 'limited_time'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'upbit') AND badge = '限时活动';
UPDATE platform_rewards SET amount = 30, qualifier = 'rebate_up_to'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'aster') AND badge = '最高 30% 返佣';
UPDATE platform_rewards SET amount = 590, qualifier = 'percent_up_to'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'betfury') AND badge = '最高 590% + 225 免费旋转';
UPDATE platform_rewards SET amount = 10, qualifier = 'referral'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'hyperliquid') AND badge = '10% 推荐奖励';
UPDATE platform_rewards SET qualifier = 'points'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'metamask') AND badge = '积分奖励';
UPDATE platform_rewards SET currency = 'UNI', qualifier = 'token_reward'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'uniswap') AND badge = 'UNI 奖励';

-- 3) 三枚多值徽章逐语言翻译（仅翻译，不改数值与事实）
-- dexsport：体育 60% / 娱乐场 480%
UPDATE platform_rewards SET badge = 'Sports 60% / Casino 480%'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'dexsport') AND locale = 'en' AND badge = '体育 60% / 娱乐场 480%';
UPDATE platform_rewards SET badge = '體育 60% / 娛樂場 480%'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'dexsport') AND locale = 'zh-TW' AND badge = '体育 60% / 娱乐场 480%';
UPDATE platform_rewards SET badge = 'スポーツ 60% / カジノ 480%'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'dexsport') AND locale = 'ja' AND badge = '体育 60% / 娱乐场 480%';
UPDATE platform_rewards SET badge = '스포츠 60% / 카지노 480%'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'dexsport') AND locale = 'ko' AND badge = '体育 60% / 娱乐场 480%';
UPDATE platform_rewards SET badge = 'رياضة 60% / كازينو 480%'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'dexsport') AND locale = 'ar' AND badge = '体育 60% / 娱乐场 480%';
UPDATE platform_rewards SET badge = 'กีฬา 60% / คาสิโน 480%'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'dexsport') AND locale = 'th' AND badge = '体育 60% / 娱乐场 480%';
UPDATE platform_rewards SET badge = 'Deportes 60% / Casino 480%'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'dexsport') AND locale = 'es' AND badge = '体育 60% / 娱乐场 480%';
UPDATE platform_rewards SET badge = 'Sports 60 % / Casino 480 %'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'dexsport') AND locale = 'fr' AND badge = '体育 60% / 娱乐场 480%';
-- gmx：5%–15% 返佣
UPDATE platform_rewards SET badge = '5%–15% rebate'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gmx') AND locale = 'en' AND badge = '5%–15% 返佣';
UPDATE platform_rewards SET badge = '5%–15% 返佣'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gmx') AND locale = 'zh-TW' AND badge = '5%–15% 返佣';
UPDATE platform_rewards SET badge = '5%–15% リベート'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gmx') AND locale = 'ja' AND badge = '5%–15% 返佣';
UPDATE platform_rewards SET badge = '5%–15% 리베이트'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gmx') AND locale = 'ko' AND badge = '5%–15% 返佣';
UPDATE platform_rewards SET badge = 'عمولة 5%–15%'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gmx') AND locale = 'ar' AND badge = '5%–15% 返佣';
UPDATE platform_rewards SET badge = 'รีเบต 5%–15%'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gmx') AND locale = 'th' AND badge = '5%–15% 返佣';
UPDATE platform_rewards SET badge = 'Reembolso del 5%–15%'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gmx') AND locale = 'es' AND badge = '5%–15% 返佣';
UPDATE platform_rewards SET badge = 'Remise de 5 % à 15 %'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gmx') AND locale = 'fr' AND badge = '5%–15% 返佣';
-- rainbet：250% + 60 免费旋转
UPDATE platform_rewards SET badge = '250% + 60 free spins'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rainbet') AND locale = 'en' AND badge = '250% + 60 免费旋转';
UPDATE platform_rewards SET badge = '250% + 60 次免費旋轉'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rainbet') AND locale = 'zh-TW' AND badge = '250% + 60 免费旋转';
UPDATE platform_rewards SET badge = '250% + フリースピン60回'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rainbet') AND locale = 'ja' AND badge = '250% + 60 免费旋转';
UPDATE platform_rewards SET badge = '250% + 무료 스핀 60회'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rainbet') AND locale = 'ko' AND badge = '250% + 60 免费旋转';
UPDATE platform_rewards SET badge = '250% + 60 لفة مجانية'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rainbet') AND locale = 'ar' AND badge = '250% + 60 免费旋转';
UPDATE platform_rewards SET badge = '250% + ฟรีสปิน 60 ครั้ง'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rainbet') AND locale = 'th' AND badge = '250% + 60 免费旋转';
UPDATE platform_rewards SET badge = '250% + 60 giros gratis'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rainbet') AND locale = 'es' AND badge = '250% + 60 免费旋转';
UPDATE platform_rewards SET badge = '250 % + 60 tours gratuits'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rainbet') AND locale = 'fr' AND badge = '250% + 60 免费旋转';

-- 4) 社区分类 home 改名 Web3（P1 C-2；只改显示名，slug 不变）
UPDATE community_categories SET name_zh = 'Web3', name_en = 'Web3' WHERE slug = 'home';
