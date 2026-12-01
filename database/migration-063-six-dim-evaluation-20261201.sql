-- 063 六维评测：表结构 + We3 Betting 更名（2026-12-01）
-- 幂等：全部 IF NOT EXISTS / INSERT OR IGNORE；重跑 0 变更。
-- 只建新表，不动现有表；不设跨表外键（platform_slug 只存文本）。
-- 数据不进迁移文件：17 家品牌数据走 import-betting-15.json + 后台导入 API。
-- 综合分不在 SQL 里算（取整规则是 JS 浮点规则 Number(x.toFixed(1))），DB 只存锁定值。

CREATE TABLE IF NOT EXISTS evaluation_modules (
  module TEXT PRIMARY KEY,              -- betting | cex | dex
  name TEXT NOT NULL,                   -- We3 Betting / CEX / Chain DEX
  dimensions_json TEXT NOT NULL,        -- [{key,name,weight}...] 合计 100
  grade_scale_json TEXT NOT NULL,       -- [{grade,min,label}...]
  fund_ref_weights_json TEXT,           -- {por,isolation,insurance,scale,withdrawal}；dex 为 NULL
  status TEXT NOT NULL DEFAULT 'draft', -- draft | active
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS evaluation_scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform_slug TEXT NOT NULL,
  module TEXT NOT NULL,
  dimension_key TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
  evidence TEXT NOT NULL,               -- 证据句（必填，后端强制）
  source TEXT NOT NULL,                 -- 来源（必填，后端强制）
  source_type TEXT,                     -- 九站/登记册/官网条款/Tanzanite/站内口碑（五类下拉）
  reviewed_at TEXT NOT NULL DEFAULT '2026-11-30',
  updated_by TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (platform_slug, module, dimension_key)
);
CREATE INDEX IF NOT EXISTS idx_eval_scores_slug ON evaluation_scores (platform_slug, module);

CREATE TABLE IF NOT EXISTS evaluation_meta (
  platform_slug TEXT NOT NULL,
  module TEXT NOT NULL,
  composite REAL,                       -- 锁定值（发布时写入）；草稿也有计算值，但前台不读
  grade TEXT,                           -- A | A- | B+ | B | C+ | C | D
  intro TEXT,                           -- 品牌导语（文章 lede）
  operator TEXT,                        -- 运营主体
  year INTEGER,                         -- 上线年份
  license_text TEXT,
  license_status TEXT CHECK (license_status IN ('可核验','部分可核验','存疑','待核验','未查到')),
  license_note TEXT,
  fund_risk TEXT CHECK (fund_risk IN ('中低','中','中高','高','极高')),
  fund_risk_note TEXT,
  market_share TEXT,                    -- 如 '51.5%' / '-' / '约 0.7%*' / '冲突' / '估计'
  market_share_note TEXT,
  deposits TEXT,                        -- 链上存款规模，如 '$24.00bn'，无数据为 NULL
  fund_ref_score REAL,                  -- 资金保障参考分（总分，不并入综合分）
  fund_ref_breakdown_json TEXT,         -- {por,isolation,insurance,scale,withdrawal}；未知项为 null
  fund_ref_note TEXT,
  rewards_note TEXT,
  video_url TEXT,                       -- 可选；为空时前台用 YouTube 搜索 embed
  regions_json TEXT,                    -- 华人常问五地 {CN,HK,TW,SG,MO} 状态 + note；v1 只存不渲染
  status TEXT NOT NULL DEFAULT 'draft', -- draft | published（前台只读 published）
  published_version INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  review_date TEXT NOT NULL DEFAULT '2026-11-30',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (platform_slug, module)
);
CREATE INDEX IF NOT EXISTS idx_eval_meta_module ON evaluation_meta (module, status);

CREATE TABLE IF NOT EXISTS evaluation_countries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform_slug TEXT NOT NULL,
  module TEXT NOT NULL,
  country_iso TEXT NOT NULL,            -- ISO-3166 alpha-2 大写
  country_name TEXT NOT NULL,           -- 中文名
  status TEXT NOT NULL CHECK (status IN ('restricted','supported','unconfirmed')),
  source TEXT,
  note TEXT,
  version_date TEXT NOT NULL DEFAULT '2026-11-30',
  UNIQUE (platform_slug, module, country_iso, status)
);
CREATE INDEX IF NOT EXISTS idx_eval_countries_slug ON evaluation_countries (platform_slug, module, status);

CREATE TABLE IF NOT EXISTS evaluation_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform_slug TEXT,                   -- 模块级改动（如权重）时为 NULL
  module TEXT NOT NULL,
  action TEXT NOT NULL,                 -- score_update | weights_update | publish | unpublish | import | meta_update | countries_update
  field_name TEXT,
  old_value TEXT,
  new_value TEXT,
  operator TEXT NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_eval_audit_slug ON evaluation_audit (platform_slug, created_at);
CREATE INDEX IF NOT EXISTS idx_eval_audit_module ON evaluation_audit (module, created_at);

-- 模块定义：Betting 维度与权重取自 PDF v3；CEX/DEX 按设计提案；评级标尺三模块共用。
INSERT OR IGNORE INTO evaluation_modules (module, name, dimensions_json, grade_scale_json, fund_ref_weights_json, status) VALUES
('betting', 'We3 Betting',
 '[{"key":"kyc","name":"KYC 与风控","weight":15},{"key":"license","name":"合规与牌照","weight":20},{"key":"ui","name":"UI 体验","weight":10},{"key":"service","name":"客服服务","weight":10},{"key":"games","name":"游戏场馆","weight":20},{"key":"rewards","name":"奖励与出金","weight":25}]',
 '[{"grade":"A","min":85,"label":"85+"},{"grade":"A-","min":80,"label":"80-84.9"},{"grade":"B+","min":75,"label":"75-79.9"},{"grade":"B","min":70,"label":"70-74.9"},{"grade":"C+","min":65,"label":"65-69.9"},{"grade":"C","min":60,"label":"60-64.9"},{"grade":"D","min":0,"label":"60以下"}]',
 '{"por":35,"isolation":15,"insurance":5,"scale":30,"withdrawal":15}',
 'draft'),
('cex', 'CEX',
 '[{"key":"license","name":"合规与牌照","weight":20},{"key":"funds","name":"资金安全","weight":20},{"key":"depth","name":"交易深度与流动性","weight":20},{"key":"fees","name":"费用水平","weight":10},{"key":"product","name":"产品与体验","weight":15},{"key":"support","name":"客服与口碑","weight":15}]',
 '[{"grade":"A","min":85,"label":"85+"},{"grade":"A-","min":80,"label":"80-84.9"},{"grade":"B+","min":75,"label":"75-79.9"},{"grade":"B","min":70,"label":"70-74.9"},{"grade":"C+","min":65,"label":"65-69.9"},{"grade":"C","min":60,"label":"60-64.9"},{"grade":"D","min":0,"label":"60以下"}]',
 '{"por":35,"isolation":15,"insurance":5,"scale":30,"withdrawal":15}',
 'draft'),
('dex', 'Chain DEX',
 '[{"key":"audit","name":"合约安全与审计","weight":25},{"key":"liquidity","name":"流动性深度","weight":20},{"key":"experience","name":"交易体验","weight":15},{"key":"fees","name":"费用水平","weight":10},{"key":"coverage","name":"链与资产覆盖","weight":15},{"key":"community","name":"社区与口碑","weight":15}]',
 '[{"grade":"A","min":85,"label":"85+"},{"grade":"A-","min":80,"label":"80-84.9"},{"grade":"B+","min":75,"label":"75-79.9"},{"grade":"B","min":70,"label":"70-74.9"},{"grade":"C+","min":65,"label":"65-69.9"},{"grade":"C","min":60,"label":"60-64.9"},{"grade":"D","min":0,"label":"60以下"}]',
 NULL,
 'draft');

-- 更名：Crypto Casino → We3 Betting（D1 为展示名来源；代码回退值另改）。
-- 执行前先 SELECT 核对行存在；幂等（已是新名时 0 行变更）。
UPDATE platform_categories SET name = 'We3 Betting' WHERE slug = 'casino';
