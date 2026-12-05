-- 080 平台动态多语言译文表（2026-12-03）
-- 背景：首页实时流的平台动态（evaluation_updates）此前无译文，只在
--   zh-CN / zh-TW 混入实时流，其他 8 语种首页零平台动态
--   （lib/featured-feed.ts FEATURED_UPDATE_LOCALES 门）。
--   CTO 2026-12-03 批复：Workers AI @cf/meta/m2m100-1.2b 自动翻译
--   （同 Cloudflare 账号、无新密钥、免费 10,000 Neurons/天；满量约
--   1,100 Neurons/天，约 $0.02/天；MyMemory 匿名额度仅 5,000 字/天、
--   流量约 72,000 字/天，不可行，且 2026-11-25 已在 Workers 共享 IP 上 429）。
-- 设计（入库/发布时翻译一次、按语种存行、读取回退原文；绝不在请求路径翻译）：
--   update_id：evaluation_updates.id；locale：目标语种（10 语种之一）；
--   title / summary：该语种译文（summary 为空时存空串，不调 AI）；
--   source_locale：检测到的源语种（detectTextLanguage，zh-CN/zh-TW 不硬分，
--     默认 zh-CN）；status：published（已译完，可读）/ pending（待定时扫补译）
--     / failed（AI 失败，定时扫重试）；provider：workers-ai（无 MyMemory 回退，
--     回退即原文）；error：失败原因（截 200 字，仅 failed 行有值）。
--   每条动态存 9 行（除源语种外的全部语种；源语种读原文，不存行；zh-CN 源文
--   的 zh-TW 行直接抄原文、zh-TW 源文的 zh-CN 行同理，不调 AI——模型无繁简区分码）。
--   读路径：getLiveFeaturedUpdates 按请求语种查 published 行，缺行回退原文。
--   写路径：导入/发布时同步译完（每请求最多 2 条动态，免费计划每请求 50 子请求
--   上限；超出部分插 pending 行，由每 30 分钟定时扫补译，每次最多 2 条）。
-- 内容：本迁移只建表，不写译文行；译文由发布管线生成。
-- 幂等：CREATE TABLE IF NOT EXISTS + INSERT OR IGNORE（PK 去重），重跑改 0 行。
-- 部署顺序：先应用本迁移再部署代码（读路径缺表时回退原文、不抛错；写路径缺表时
--   跳过翻译、不阻塞发布）。
-- 可逆：ROLLBACK 文件删表（DROP TABLE evaluation_update_translations；译文随表删除）。

CREATE TABLE IF NOT EXISTS evaluation_update_translations (
  update_id INTEGER NOT NULL,
  locale TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  source_locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'pending', 'failed')),
  provider TEXT NOT NULL DEFAULT 'workers-ai',
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (update_id, locale)
);
CREATE INDEX IF NOT EXISTS idx_eut_status ON evaluation_update_translations (status, update_id);
