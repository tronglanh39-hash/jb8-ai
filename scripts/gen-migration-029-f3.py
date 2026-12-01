#!/usr/bin/env python3
"""Generate database/migration-029-f3-data-fixes.sql (F3, 2026-11-28).

Gate.io guide rows are transcribed VERBATIM from
lib/detail-sections.ts PLATFORM_DETAIL_OVERRIDES["gate-io"] (code fallback,
9 locales) -- this script parses them out so no hand transcription is needed.
FortuneJack reward body/terms are the F3 rewrite (14-day missions kept,
credited spins 3 days, weekly Reload 7 days distinguished; source_url moved
from the affiliate site fortunejackpartners.com to the official site
https://fortunejack.com -- the deep bonus-terms path could not be verified
from the public crawl, the JS-gated official site exposes no stable terms
URL to crawlers, so the verified official homepage is used as the source).

Usage: python3 scripts/gen-migration-029-f3.py
Output: database/migration-029-f3-data-fixes.sql (review it before applying).
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "lib" / "detail-sections.ts"
OUT = ROOT / "database" / "migration-029-f3-data-fixes.sql"

LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"]
# Already in D1 as platform_detail_sections rows (ds-gate-io-guide-en/zh-CN):
# only their expires_at is updated; the other 7 locales are inserted.
EXISTING = {"en", "zh-CN"}
GATEIO_PLATFORM_ID = "seed_gate-io"
EXPIRES = "2026-12-04"


def sql_str(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def unescape_ts(s: str) -> str:
    # TS double-quoted literal: only \\n, \\", \\\\ and \uXXXX occur here.
    out = []
    i = 0
    while i < len(s):
        c = s[i]
        if c == "\\" and i + 1 < len(s):
            n = s[i + 1]
            if n == "n":
                out.append("\n")
                i += 2
            elif n == '"':
                out.append('"')
                i += 2
            elif n == "\\":
                out.append("\\")
                i += 2
            elif n == "u":
                out.append(chr(int(s[i + 2:i + 6], 16)))
                i += 6
            else:
                out.append(n)
                i += 2
        else:
            out.append(c)
            i += 1
    return "".join(out)


def extract_gateio() -> dict:
    text = SRC.read_text(encoding="utf-8")
    m = re.search(r'"gate-io":\s*\{', text)
    assert m, "gate-io block not found in lib/detail-sections.ts"
    # Stay inside the gate-io block: it ends at the first line "  }," after it.
    end = text.find("\n  },", m.end())
    assert end > 0, "gate-io block end not found"
    seg = text[m.end():end]
    found = {}
    for loc in LOCALES:
        # Locale keys are quoted for zh-CN/zh-TW but bare (en:, ja: ...) for
        # the rest -- accept both, and stay inside the gate-io block: the
        # block ends at the line starting with "  }," right after ar.
        pat = re.compile(
            r'"?' + re.escape(loc) + r'"?:\s*\{\s*guide:\s*"((?:[^"\\]|\\.)*)"',
        )
        mm = pat.search(seg)
        assert mm, f"gate-io guide missing for locale {loc}"
        found[loc] = unescape_ts(mm.group(1))
    return found


# FortuneJack reward rewrite (body/terms), 9 locales.
# Sources: D1 rows 2026-11-27 (body/terms as stored) + 2026-11-28 cross-check
# (CasinoBee / nosymag / online.casino / ultragambler): 4 missions within
# 14 days of choosing the bonus; credited free spins must be used within
# 3 days; weekly Reload is a separate offer with 7-day validity.
FJ = {
    "zh-CN": (
        "娱乐场 500% 分 4 项任务免费旋转共最高 5,000 次（100%/150%/100%/150%，10 倍流水，最低 20 美元）；4 项任务须在选择奖励后 14 天内完成，到账的免费旋转须在 3 天内用完；体育 100% 免费投注最高 200 美元（3 倍流水）。",
        "每周 Reload 奖励有效期为 7 天，与迎新 4 项任务的 14 天期限不同。具体条款以官方网站为准。",
    ),
    "zh-TW": (
        "娛樂場 500% 分 4 項任務免費旋轉共最高 5,000 次（100%/150%/100%/150%，10 倍流水，最低 20 美元）；4 項任務須在選擇獎勵後 14 天內完成，到帳的免費旋轉須在 3 天內用完；體育 100% 免費投注最高 200 美元（3 倍流水）。",
        "每週 Reload 獎勵有效期為 7 天，與迎新 4 項任務的 14 天期限不同。具體條款以官方網站為準。",
    ),
    "en": (
        "Casino: 500% across 4 missions as free spins, up to 5,000 total (100%/150%/100%/150%, 10x wagering, $20 minimum); all 4 missions must be completed within 14 days of choosing the bonus, and credited free spins must be used within 3 days; sports: 100% free bet up to $200 (3x wagering).",
        "The weekly Reload bonus has a separate 7-day validity, different from the 14-day limit for the 4 welcome missions. See the official website for full terms.",
    ),
    "ko": (
        "카지노: 4개 미션에 걸쳐 500% 무료 스핀, 총 최대 5,000회(100%/150%/100%/150%, 10배 베팅, 최소 20달러). 4개 미션은 보너스 선택 후 14일 이내에 완료해야 하며, 지급된 무료 스핀은 3일 이내에 사용해야 합니다. 스포츠: 100% 무료 베팅 최대 200달러(3배 베팅).",
        "주간 리로드 보너스의 유효 기간은 7일로, 웰컴 4개 미션의 14일 기한과 다릅니다. 자세한 약관은 공식 웹사이트를 참조하세요.",
    ),
    "ja": (
        "カジノ：4つのミッションで500%分のフリースピン、合計最大5,000回（100%/150%/100%/150%、賭け条件10倍、最低20ドル）。4つのミッションは特典選択後14日以内に完了し、付与されたフリースピンは3日以内に使用する必要があります。スポーツ：100%フリーベット最大200ドル（賭け条件3倍）。",
        "毎週のリロードボーナスの有効期限は7日間で、ウェルカム4ミッションの14日間とは別です。詳細は公式サイトをご確認ください。",
    ),
    "ar": (
        "الكازينو: 500% عبر 4 مهام على شكل لفات مجانية، بإجمالي يصل إلى 5,000 لفة (100%/150%/100%/150%، رهان 10 أضعاف، حد أدنى 20 دولارًا)؛ ويجب إكمال المهام الأربع خلال 14 يومًا من اختيار المكافأة، واستخدام اللفات المجانية المضافة خلال 3 أيام؛ والرياضة: رهان مجاني بنسبة 100% حتى 200 دولار (رهان 3 أضعاف).",
        "مكافأة إعادة الشحن الأسبوعية لها صلاحية منفصلة مدتها 7 أيام، تختلف عن مهلة 14 يومًا لمهام الترحيب الأربع. راجع الموقع الرسمي للاطلاع على الشروط الكاملة.",
    ),
    "th": (
        "คาสิโน ฟรีสปิน 500% แบ่ง 4 ภารกิจ รวมสูงสุด 5,000 ครั้ง (100%/150%/100%/150% เทิร์น 10 เท่า ฝากขั้นต่ำ $20) ต้องทำ 4 ภารกิจให้ครบภายใน 14 วันหลังเลือกรับโบนัส และฟรีสปินที่ได้รับต้องใช้ภายใน 3 วัน กีฬา เดิมพันฟรี 100% สูงสุด $200 (เทิร์น 3 เท่า)",
        "โบนัสรีโหลดรายสัปดาห์มีอายุ 7 วัน แยกจากกำหนด 14 วันของ 4 ภารกิจต้อนรับ โปรดดูข้อกำหนดฉบับเต็มบนเว็บไซต์ทางการ",
    ),
    "es": (
        "Casino: 500% en 4 misiones como giros gratis, hasta 5.000 en total (100%/150%/100%/150%, apuesta 10x, mínimo $20); las 4 misiones deben completarse dentro de los 14 días posteriores a elegir el bono, y los giros gratis acreditados deben usarse en un plazo de 3 días; deportes: apuesta gratis del 100% hasta $200 (apuesta 3x).",
        "El bono de recarga semanal tiene una validez aparte de 7 días, distinta del plazo de 14 días de las 4 misiones de bienvenida. Consulta los términos completos en el sitio web oficial.",
    ),
    "fr": (
        "Casino : 500 % en 4 missions sous forme de tours gratuits, jusqu'à 5 000 au total (100 %/150 %/100 %/150 %, mise 10x, minimum 20 $) ; les 4 missions doivent être terminées dans les 14 jours suivant le choix du bonus, et les tours gratuits crédités doivent être utilisés dans un délai de 3 jours ; sports : pari gratuit de 100 % jusqu'à 200 $ (mise 3x).",
        "Le bonus de recharge hebdomadaire a une validité distincte de 7 jours, différente du délai de 14 jours des 4 missions de bienvenue. Consultez les conditions complètes sur le site officiel.",
    ),
}

HEADER = """-- ============================================================================
-- JB8.ai — D1 migration 029：F3 数据与遗留项修复（2026-11-28）
--
-- 覆盖项（见 docs/FRONTEND_AUDIT_20261128.md / BACKEND_AUDIT_20261128.md /
-- docs/LEFTOVERS_AUDIT_20261128.md；F3 只做以下，其余项别碰）：
--   G1  迁移完整性：本文件即补齐手段；线上 D1 已实测含有
--       display_overrides 表（migration-005）与 communities.note 列
--       （migration-024），故 005/024 无需重补；部署前自检见
--       scripts/check-migrations.py（缺失即报错中断部署）。
--   C5  Gate.io 指引到期：platform_detail_sections / platform_rewards
--       新增 expires_at（YYYY-MM-DD）；到期后前台不展示（lib 层过滤，
--       后台仍可见可改）。Gate.io guide 九语言正文自 lib/detail-sections.ts
--       的代码覆盖逐字转录入 D1（本文件由 scripts/gen-migration-029-f3.py
--       生成，转录无手工改写），到期日 2026-12-04。
--   C7  FortuneJack：保留 14 天；文案区分迎新任务 14 天 / 到账免费旋转
--       3 天内用完 / 每周 Reload 7 天；source_url 由联盟站
--       fortunejackpartners.com 改为官方站 https://fortunejack.com
--       （官方站为 JS 渲染、爬虫拿不到稳定的条款深链，故用已核实的
--       官网首页作来源；拿到深链后可在后台直接替换）。
--   C3  清理 GMGN 软删除行残留的 UTM 占位 affiliate_url；并清理全部
--       软删除行中同类 utm_source=jb8 占位链接（线上实测仅 GMGN 一行）。
--   C9  标签补齐（逐家核实产品真实性后打标，标签均已在 16 标签体系内）：
--       Jupiter += 合约、质押；Phemex += 质押；CoinEx += 质押、兑换、跟单。
--   C6  品牌色：Rollbit #FFD100 / FortuneJack #D9A441 仍为未核实暂用值，
--       本文件不改色值；新增 platforms.brand_color_verified 列（默认 0 =
--       未核实），两家显式标 0，后台可勾选“已核实”。
--   N14 备份记录表 backup_records（备份导出 API 写行；全自动定时备份
--       未实现，见 docs/BACKUP_RECOVERY.md）。
--
-- *** 不要直接应用到线上 D1：由集成组统一应用 ***
-- 用法（集成组执行一次）：
--   python3 scripts/apply-d1.py database/migration-029-f3-data-fixes.sql
-- 本地验证不要用它，改用：
--   npx wrangler d1 execute jb8-ai --local --file database/migration-029-f3-data-fixes.sql
--
-- 幂等说明：
--   * 三条 ALTER TABLE ... ADD COLUMN 不可重复执行：列已存在时 SQLite
--     报 duplicate column name。本文件只执行一次（与 migration-024 同款
--     约定；部署前自检 scripts/check-migrations.py 会先报缺失、应用后
--     报齐全）。
--   * 其余语句均可重复执行：Gate.io 用 INSERT OR IGNORE（已存在行不
--     覆盖管理员改动）+ 按 id 精确 UPDATE；FortuneJack / GMGN / 奖励
--     expires_at 均为按主键或精确条件 UPDATE；标签用 INSERT OR IGNORE。
-- 不碰：FAQ Q2 披露句（去留由用户定，F3 不动）；平台上下线状态；
-- 任何 affiliate_url（除 C3 清理的软删除行占位链接外）。
-- ============================================================================

-- §1 结构：到期字段 + 品牌色核实标记 + 备份记录表。
ALTER TABLE platform_detail_sections ADD COLUMN expires_at TEXT;
ALTER TABLE platform_rewards ADD COLUMN expires_at TEXT;
ALTER TABLE platforms ADD COLUMN brand_color_verified INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS backup_records (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT NOT NULL DEFAULT '',
  created_by_email TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL CHECK (format IN ('sql', 'json')),
  table_count INTEGER NOT NULL DEFAULT 0,
  row_count INTEGER NOT NULL DEFAULT 0,
  byte_size INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_backup_records_created_at ON backup_records (created_at);

-- §2 C5：Gate.io guide 九语言落库 + 到期日 2026-12-04。
-- 已有 en / zh-CN 两行：只补 expires_at，不动正文（管理员如已改过正文，
-- 绝不覆盖）。
UPDATE platform_detail_sections SET expires_at = '2026-12-04', updated_at = datetime('now')
  WHERE platform_id = 'seed_gate-io' AND section = 'guide' AND locale IN ('en', 'zh-CN');
-- 其余 7 语言：自 lib/detail-sections.ts 代码覆盖逐字转录（title 留 NULL =
-- 沿用类别模板标题；sort_order 与已有行一致为 1）。
"""

TAIL = """
-- §2b C5：Gate.io 奖励行同样于 2026-12-04 到期（同一活动；到期后前台
-- 不再展示该奖励卡，后台仍可见）。
UPDATE platform_rewards SET expires_at = '2026-12-04', updated_at = datetime('now')
  WHERE platform_id = 'seed_gate-io';

-- §3 C7：FortuneJack 奖励九语言：保留 14 天，区分三种期限，来源换官方站。
"""

TAIL2 = """
-- §4 C3：清空软删除行残留的 UTM 占位推广链接（线上实测仅 GMGN 一行；
-- 条件覆盖全部软删除行，防止将来恢复时上线假推广链接）。
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now')
  WHERE deleted_at IS NOT NULL AND affiliate_url LIKE '%utm_source=jb8%';

-- §5 C9：标签补齐（Jupiter 合约/质押；Phemex 质押；CoinEx 质押/兑换/跟单）。
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) VALUES ('cand_jupiter', 'tag_futures', 'migration-029-f3');
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) VALUES ('cand_jupiter', 'tag_staking', 'migration-029-f3');
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) VALUES ('cand_phemex', 'tag_staking', 'migration-029-f3');
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) VALUES ('cand_coinex', 'tag_staking', 'migration-029-f3');
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) VALUES ('cand_coinex', 'tag_swap', 'migration-029-f3');
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) VALUES ('cand_coinex', 'tag_copy_trading', 'migration-029-f3');

-- §6 C6：品牌色核实标记——Rollbit / FortuneJack 显式标未核实（0），
-- 色值本身不改（未核实，绝不编造）；其余平台默认 0，核实后由后台勾选。
UPDATE platforms SET brand_color_verified = 0 WHERE slug IN ('rollbit', 'fortunejack');

-- 核查（应用后）：
--   SELECT COUNT(*) FROM platform_detail_sections WHERE platform_id = 'seed_gate-io' AND section = 'guide' AND expires_at = '2026-12-04'; -- 应为 9
--   SELECT locale, source_url FROM platform_rewards WHERE platform_id = 'cand_fortunejack'; -- 9 行，source_url 均为 https://fortunejack.com
--   SELECT slug, affiliate_url FROM platforms WHERE deleted_at IS NOT NULL AND affiliate_url <> ''; -- 应为 0 行
--   SELECT COUNT(*) FROM platform_tags WHERE platform_id IN ('cand_jupiter','cand_phemex','cand_coinex'); -- jupiter 4 / phemex 4 / coinex 5
"""


def main() -> None:
    gateio = extract_gateio()
    parts = [HEADER]
    for loc in LOCALES:
        if loc in EXISTING:
            continue
        body = gateio[loc]
        parts.append(
            "INSERT OR IGNORE INTO platform_detail_sections "
            "(id, platform_id, locale, section, title, body, sort_order, status, expires_at, created_at, updated_at) VALUES "
            f"({sql_str(f'ds-gate-io-guide-{loc}')}, {sql_str(GATEIO_PLATFORM_ID)}, {sql_str(loc)}, 'guide', NULL, "
            f"{sql_str(body)}, 1, 'published', {sql_str(EXPIRES)}, datetime('now'), datetime('now'));\n"
        )
    parts.append(TAIL)
    for loc in LOCALES:
        body, terms = FJ[loc]
        parts.append(
            "UPDATE platform_rewards SET body = "
            f"{sql_str(body)}, terms = {sql_str(terms)}, "
            "source_url = 'https://fortunejack.com', verified_at = '2026-11-28', updated_at = datetime('now') "
            f"WHERE platform_id = 'cand_fortunejack' AND locale = {sql_str(loc)};\n"
        )
    parts.append(TAIL2)
    OUT.write_text("".join(parts), encoding="utf-8")
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    sys.exit(main())
