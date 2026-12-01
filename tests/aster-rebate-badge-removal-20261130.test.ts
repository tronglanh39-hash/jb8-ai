/**
 * 第一阶段：去掉 Aster 返佣 badge（含全站同类排查）—— migration-048 回归。
 *
 * 内存库演练：6 家命中平台 × 9 语言 = 54 行旧 badge/title（线上实查值）+ 2 行
 * 对照行（binance / nordvpn 干净 badge 不动）；应用整文件 SQL 后断言：
 * aster/okx/gamdom/rollbit/jupiter badge 全空，aster/rollbit/jupiter title 全空，
 * bc-game badge 只留首存礼包部分，okx/gamdom/bc-game title 不动；重跑幂等（0 行再改）。
 * 另断言纵深防御：formatRewardAmount 对 rebate_up_to / referral 旧值返回 null，
 * rewardAmountTemplatesFromDict 不再产出 rebate/referral 模板。
 * body/terms 正文不在本阶段改写范围，本测试不覆盖。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { formatRewardAmount, rewardAmountTemplatesFromDict } from "@/lib/rewards";

const OLD_ROWS: Array<[string, string, string, string]> = [
  ["aster", "ar", "استرداد رسوم 5%", "استرداد رسوم Aster"],
  ["aster", "en", "5% fee rebate", "Aster Fee Rebate"],
  ["aster", "es", "Reembolso del 5% en comisiones", "Reembolso de comisiones de Aster"],
  ["aster", "fr", "Remboursement de 5 % sur les frais", "Remboursement de frais Aster"],
  ["aster", "ja", "手数料還元5%", "Aster 手数料還元"],
  ["aster", "ko", "수수료 환급 5%", "Aster 수수료 환급"],
  ["aster", "th", "เงินคืนค่าธรรมเนียม 5%", "เงินคืนค่าธรรมเนียม Aster"],
  ["aster", "zh-CN", "5% 手续费返还", "Aster 手续费返还"],
  ["aster", "zh-TW", "5% 手續費返還", "Aster 手續費返還"],
  ["okx", "ar", "استرداد كامل للصفقة الأولى", "مكافأة المستخدمين الجدد من OKX"],
  ["okx", "en", "First trade fully rebated", "OKX New User Bonus"],
  ["okx", "es", "Primera operación reembolsada íntegra", "Bono para usuarios nuevos de OKX"],
  ["okx", "fr", "Première transaction intégralement remboursée", "Bonus nouveaux utilisateurs OKX"],
  ["okx", "ja", "初回取引全額還元", "OKX 新規ユーザーボーナス"],
  ["okx", "ko", "첫 거래 전액 환급", "OKX 신규 사용자 보너스"],
  ["okx", "th", "คืนเงินเต็มจำนวนการเทรดแรก", "โบนัสผู้ใช้ใหม่ OKX"],
  ["okx", "zh-CN", "首笔交易全额返还", "OKX 新用户奖励"],
  ["okx", "zh-TW", "首筆交易全額返還", "OKX 新用戶獎勵"],
  ["gamdom", "ar", "استرداد 15% لمدة 7 أيام بعد التسجيل", "مكافأة اللاعبين الجدد من Gamdom"],
  ["gamdom", "en", "15% rakeback for 7 days", "Gamdom New Player Bonus"],
  ["gamdom", "es", "15% de rakeback 7 días", "Bono para jugadores nuevos de Gamdom"],
  ["gamdom", "fr", "15 % de rakeback pendant 7 jours", "Bonus nouveaux joueurs Gamdom"],
  ["gamdom", "ja", "登録後7日間15%レーキバック", "Gamdom 新規プレイヤーボーナス"],
  ["gamdom", "ko", "가입 후 7일 15% 레이크백", "Gamdom 신규 플레이어 보너스"],
  ["gamdom", "th", "เรคแบ็ก 15% ใน 7 วันแรก", "โบนัสผู้เล่นใหม่ Gamdom"],
  ["gamdom", "zh-CN", "注册 7 天 15% 返水", "Gamdom 新用户奖励"],
  ["gamdom", "zh-TW", "註冊 7 天 15% 返水", "Gamdom 新用戶獎勵"],
  ["rollbit", "ar", "استرداد 15% خلال أول 24 ساعة", "مكافآت الاسترداد من Rollbit"],
  ["rollbit", "en", "15% rakeback for the first 24 hours", "Rollbit Rakeback Rewards"],
  ["rollbit", "es", "15% de rakeback las primeras 24 horas", "Recompensas de rakeback de Rollbit"],
  ["rollbit", "fr", "15 % de rakeback les 24 premières heures", "Récompenses de rakeback Rollbit"],
  ["rollbit", "ja", "登録後24時間15%レーキバック", "Rollbit レーキバック特典"],
  ["rollbit", "ko", "가입 후 24시간 15% 레이크백", "Rollbit 레이크백 리워드"],
  ["rollbit", "th", "เรคแบ็ก 15% ใน 24 ชั่วโมงแรก", "รางวัลเรคแบ็ก Rollbit"],
  ["rollbit", "zh-CN", "首 24 小时 15% 返水", "Rollbit 返水奖励"],
  ["rollbit", "zh-TW", "首 24 小時 15% 返水", "Rollbit 返水獎勵"],
  ["bc-game", "ar", "حزمة الإيداع الأول · استرداد BCD حتى 360%", "مكافأة BC.GAME للاعبين الجدد"],
  ["bc-game", "en", "First-deposit pack · up to 360% BCD rakeback", "BC.GAME New Player Bonus"],
  ["bc-game", "es", "Pack de primer depósito · rakeback en BCD hasta el 360%", "Bono para nuevos jugadores de BC.GAME"],
  ["bc-game", "fr", "Pack de premier dépôt · rakeback en BCD jusqu'à 360%", "Bonus de bienvenue BC.GAME"],
  ["bc-game", "ja", "初回入金パック · BCDレーキバック最大360%", "BC.GAME 新規プレイヤーボーナス"],
  ["bc-game", "ko", "첫 입금 패키지 · 최대 360% BCD 레이크백", "BC.GAME 신규 플레이어 보너스"],
  ["bc-game", "th", "แพ็กฝากแรก · รับ BCD คืนสูงสุด 360%", "โบนัสผู้เล่นใหม่ BC.GAME"],
  ["bc-game", "zh-CN", "首存礼包 · BCD返水最高360%", "BC.GAME 新用户奖励"],
  ["bc-game", "zh-TW", "首存禮包 · BCD返水最高360%", "BC.GAME 新用戶獎勵"],
  ["jupiter", "ar", "استرداد نقدي 2%", "استرداد نقدي من بطاقة Jupiter"],
  ["jupiter", "en", "2% cashback", "Jupiter Card Cashback"],
  ["jupiter", "es", "2% de reembolso", "Reembolso con la tarjeta Jupiter"],
  ["jupiter", "fr", "Cashback de 2 %", "Cashback carte Jupiter"],
  ["jupiter", "ja", "キャッシュバック2%", "Jupiter カードキャッシュバック"],
  ["jupiter", "ko", "캐시백 2%", "Jupiter 카드 캐시백"],
  ["jupiter", "th", "เงินคืน 2%", "เงินคืนบัตร Jupiter"],
  ["jupiter", "zh-CN", "消费返现 2%", "Jupiter 持卡消费返现"],
  ["jupiter", "zh-TW", "消費返現 2%", "Jupiter 持卡消費返現"],
];

const BC_NEW: Record<string, string> = {
  "ar": "حزمة الإيداع الأول",
  "en": "First-deposit pack",
  "es": "Pack de primer depósito",
  "fr": "Pack de premier dépôt",
  "ja": "初回入金パック",
  "ko": "첫 입금 패키지",
  "th": "แพ็กฝากแรก",
  "zh-CN": "首存礼包",
  "zh-TW": "首存禮包",
};

function buildDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE platforms (id TEXT PRIMARY KEY, slug TEXT);
    CREATE TABLE platform_rewards (id TEXT PRIMARY KEY, platform_id TEXT, locale TEXT, title TEXT, badge TEXT);`);
  const insP = db.prepare("INSERT INTO platforms (id, slug) VALUES (?, ?)");
  for (const slug of [...new Set(OLD_ROWS.map((r) => r[0])), "binance", "nordvpn"]) {
    insP.run(`pl-${slug}`, slug);
  }
  const insR = db.prepare(
    "INSERT INTO platform_rewards (id, platform_id, locale, title, badge) VALUES (?, ?, ?, ?, ?)",
  );
  for (const [slug, locale, badge, title] of OLD_ROWS) {
    insR.run(`rw-${slug}-${locale}`, `pl-${slug}`, locale, title, badge);
  }
  insR.run(`rw-binance-en`, `pl-binance`, "en", "Binance New User Bonus", "Up to $100");
  insR.run(`rw-nordvpn-en`, `pl-nordvpn`, "en", "NordVPN new-user offer", "30-day money-back guarantee");
  return db;
}

function readRewards(db: DatabaseSync): Map<string, { badge: string; title: string }> {
  const out = new Map<string, { badge: string; title: string }>();
  const q = db.prepare(
    "SELECT p.slug AS slug, r.locale AS locale, r.badge AS badge, r.title AS title FROM platform_rewards r JOIN platforms p ON p.id = r.platform_id",
  );
  for (const row of q.all() as Array<{ slug: string; locale: string; badge: string; title: string }>) {
    out.set(`${row.slug}|${row.locale}`, { badge: row.badge, title: row.title });
  }
  return out;
}

describe("migration-048 Aster 返佣 badge 去除", () => {
  it("54 行按 slug+locale 精确改写，干净行不动，重跑幂等", () => {
    const db = buildDb();
    const sql = fs.readFileSync(
      path.join(process.cwd(), "database/migration-048-aster-rebate-badge-removal.sql"),
      "utf8",
    );
    db.exec(sql);
    const after = readRewards(db);
    expect(after.size).toBe(56);
    for (const [slug, locale, , title] of OLD_ROWS) {
      const key = `${slug}|${locale}`;
      const got = after.get(key);
      if (slug === "bc-game") {
        expect(got?.badge, key).toBe(BC_NEW[locale]);
        expect(got?.title, key).toBe(title);
      } else if (slug === "aster" || slug === "rollbit" || slug === "jupiter") {
        expect(got?.badge, key).toBe("");
        expect(got?.title, key).toBe("");
      } else {
        expect(got?.badge, key).toBe("");
        expect(got?.title, key).toBe(title);
      }
    }
    // 对照行：干净 badge 原样不动。
    expect(after.get("binance|en")?.badge).toBe("Up to $100");
    expect(after.get("nordvpn|en")?.badge).toBe("30-day money-back guarantee");
    // 幂等：重跑整文件不报错、状态不变。
    const snapshot = JSON.stringify([...after.entries()]);
    db.exec(sql);
    expect(JSON.stringify([...readRewards(db).entries()])).toBe(snapshot);
  });

  it("纵深防御：旧 qualifier 与旧模板 key 不再渲染返佣", () => {
    const t = rewardAmountTemplatesFromDict({});
    expect("rebateUpTo" in t).toBe(false);
    expect("referral" in t).toBe(false);
    expect(JSON.stringify(t)).not.toMatch(/rebate|referral/i);
    expect(formatRewardAmount({ amount: 30, currency: "", qualifier: "rebate_up_to" }, "en", t)).toBeNull();
    expect(formatRewardAmount({ amount: 10, currency: "", qualifier: "referral" }, "en", t)).toBeNull();
    expect(formatRewardAmount({ amount: 5100, currency: "USDT", qualifier: "up_to" }, "en", t)).toBe(
      "Up to 5,100 USDT",
    );
  });
});
