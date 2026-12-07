/**
 * P1 E-4：地址“疑似垃圾币 / 地址投毒”启发式标记（lib/chains/risks.ts）。
 *
 * 判定规则（实测依据：TRON 地址 TJt1bMiG7WiB7rUCTxVmgy7dVwMi96oyoQ，
 * 2026-11-30 TronGrid 实测；规则本身是链无关的启发式，只用已加载的
 * 地址数据——持仓代币 + 本页交易列表，不访问任何外部名单）：
 *
 * 信号 A——可疑代币（spam token）：持仓代币无可靠报价（priceUsd 为 null，
 * 即已计入 excludedFromTotal 的一类），且原值（balanceRaw）呈现
 * 机器生成的重复数字形态（连续 6 位及以上相同数字，如 888888、
 * 9999999999、4444444444）或原值数值 ≥ 10^9 且无名称/符号。
 * 正常空投通常只有 1 个此类代币且无其他信号，故单个信号不单独标记。
 *
 * 信号 B——微额多笔入账（dust）：已加载交易中，≥3 笔原生币转入，
 * 每笔金额 ≤ 微额阈值（TRON：1 sun = 0.000001 TRX；其他链按
 * amount 显示值 ≤ 0.000001 原生币计），且来自 ≥2 个不同发送方。
 * 正常的小额转账/测试转账通常只有 1–2 笔且发送方单一。
 *
 * 信号 C——来源地址相似（look-alike senders）：信号 B 的发送方中，
 * ≥2 个地址的首部（去链前缀后前 2 字符）或尾部（末 2 字符）相同
 * （如 TJt1 案例中两笔 dust 发送方尾部同为 "LA"）。TRON 地址首字
 * 母 T 为链前缀，不参与比较；其他链同样只比第 2–3 位与末 2 位。
 *
 * 标记条件（防误标正常空投）：(A + B) 同时成立，或 (A + C)，或
 * (B + C)，或单一信号极强——可疑代币 ≥3 个，或 dust ≥5 笔。
 * 满足条件时返回 flagged=true 与命中的信号说明；否则返回 null。
 * 本函数只做标记建议，不屏蔽、不删除任何数据；前端默认折叠展示，
 * 用户复制地址时另行提示核对。
 */
import type { AddressInfo20, TxSummary } from "./types";

/** 单个命中信号（key 供前端取词典文案，detail 为已验证的具体数值）。 */
export interface RiskSignal {
  key: "spamToken" | "dust" | "similarSenders";
  detail: string;
}

export interface AddressRisk {
  flagged: boolean;
  signals: RiskSignal[];
  /** 被判定为可疑的代币标识（符号或合约地址）。 */
  spamTokens: string[];
  /** 微额入账笔数（信号 B 的计数）。 */
  dustCount: number;
  /** 微额入账的不同发送方。 */
  dustSenders: string[];
}

/** 原值中连续相同数字的最小长度（6 位：888888 / 999999 / 000000）。 */
const REPEAT_RUN = 6;
/** 无名称/符号且原值 ≥ 该值时视为数量异常大（配合无报价使用）。 */
const HUGE_RAW = 1_000_000_000;

/** 原值是否呈现重复数字形态，或数值异常大。 */
export function isSuspiciousRaw(balanceRaw: string): boolean {
  if (!balanceRaw) return false;
  if (new RegExp(`(\\d)\\1{${REPEAT_RUN - 1},}`).test(balanceRaw)) return true;
  const n = Number(balanceRaw);
  return Number.isFinite(n) && n >= HUGE_RAW;
}

/**
 * 是否为可疑代币：无报价 + 原值可疑。priceUsd !== null（有报价的
 * USDT 等稳定币/主流币）永不标记；有名称/符号且原值 < 10^9 的
 * 正常空投币也不标记（需同时满足无报价与原值可疑）。
 */
export function isSuspiciousToken(balanceRaw: string, priceUsd: number | null): boolean {
  if (priceUsd !== null) return false;
  return isSuspiciousRaw(balanceRaw);
}

function dustThresholdRaw(chain: string): number | null {
  // TRON 原值单位为 sun：1 sun = 0.000001 TRX（实测 dust 均为 amount=1）。
  if (chain === "tron") return 1;
  return null;
}

/** 是否为微额入账：原生币转入、方向 in、金额 ≤ 阈值。 */
function isDustTx(tx: TxSummary, chain: string): boolean {
  if (tx.isTokenTransfer) return false;
  if (tx.direction !== "in") return false;
  const threshold = dustThresholdRaw(chain);
  if (threshold !== null) {
    const raw = tx.amountRaw === null ? NaN : Number(tx.amountRaw);
    return Number.isFinite(raw) && raw > 0 && raw <= threshold;
  }
  const amount = tx.amount === null ? NaN : Number(tx.amount);
  return Number.isFinite(amount) && amount > 0 && amount <= 0.000001;
}

/** 两个地址是否相似：去首字符（链前缀）后前 2 位相同，或末 2 位相同。 */
function looksSimilar(a: string, b: string): boolean {
  if (a === b || a.length < 4 || b.length < 4) return false;
  const headA = a.slice(1, 3);
  const headB = b.slice(1, 3);
  const tailA = a.slice(-2);
  const tailB = b.slice(-2);
  return headA === headB || tailA === tailB;
}

export function analyzeAddressRisks(info: AddressInfo20): AddressRisk | null {
  const spamTokens = (info.tokens ?? [])
    .filter((t) => isSuspiciousToken(t.balanceRaw, t.priceUsd))
    .map((t) => t.symbol ?? t.contractAddress ?? "unknown-token");
  const dustTxs = (info.txs ?? []).filter((t) => isDustTx(t, info.chain));
  const dustSenders = [...new Set(dustTxs.map((t) => t.from).filter((f): f is string => typeof f === "string" && f.length > 0))];
  const hasSimilarSenders = dustSenders.some((a, i) => dustSenders.slice(i + 1).some((b) => looksSimilar(a, b)));

  const signals: RiskSignal[] = [];
  if (spamTokens.length > 0) {
    signals.push({
      key: "spamToken",
      detail: `${spamTokens.length}× ${spamTokens.slice(0, 3).join(", ")}${spamTokens.length > 3 ? "…" : ""}`,
    });
  }
  if (dustTxs.length >= 3 && dustSenders.length >= 2) {
    signals.push({ key: "dust", detail: `${dustTxs.length}× <=0.000001 ${info.symbol} / ${dustSenders.length} senders` });
  }
  if (hasSimilarSenders) {
    signals.push({ key: "similarSenders", detail: `${dustSenders.length} senders` });
  }

  // 标记条件：任意两信号同时成立，或单一信号极强（≥3 可疑代币 / ≥5 笔 dust）。
  const strongSingle = spamTokens.length >= 3 || dustTxs.length >= 5;
  const flagged = signals.length >= 2 || strongSingle;
  if (!flagged) return null;
  return { flagged: true, signals, spamTokens, dustCount: dustTxs.length, dustSenders };
}
