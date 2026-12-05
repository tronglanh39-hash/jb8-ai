/**
 * JB8.ai — 浏览器已知风险地址（实体归属层，迁移 070，D1 explorer_risk_addresses 表）。
 *
 * 与启发式风险分析（lib/chains/risks.ts）的区别：启发式只看地址自身的
 * 行为信号（垃圾币 / 微额入账 / 相似发送方），不查外部名单，认不出
 * “这是火币的地址”；本层是名单制——地址命中 D1 里的已知行，即展示
 * 实体归属横幅。本模块不改 risks.ts，不动评测侧。
 *
 * 服务端判定：查表失败（表未建/库不可用）即返回 null，地址页无横幅，
 * 故迁移前后、部署前后行为一致；后台改完下一请求即生效。
 * 地址一律小写存储与比对（0x + 40 位十六进制）；非 0x 地址（如 BTC /
 * TRON / bech32）不在本表覆盖范围，查不到即无横幅。
 */
import type { D1Like } from "@/lib/d1";
import { isChainId20, type ChainId20 } from "@/lib/chains/types";

/** 风险地址种类：热钱包 / 攻击者地址 / 运营方地址 / 财库地址。 */
export type RiskAddressKind = "hot_wallet" | "hacker" | "operator" | "treasury";

export const RISK_ADDRESS_KINDS: RiskAddressKind[] = ["hot_wallet", "hacker", "operator", "treasury"];

/** 种类 → 中文说明（后台管理页用）。 */
export const RISK_ADDRESS_KIND_LABELS: Record<RiskAddressKind, string> = {
  hot_wallet: "热钱包",
  hacker: "攻击者地址",
  operator: "运营方地址",
  treasury: "财库地址",
};

export function isRiskAddressKind(v: unknown): v is RiskAddressKind {
  return typeof v === "string" && (RISK_ADDRESS_KINDS as string[]).includes(v);
}

/** explorer_risk_addresses 表的一行（address 为小写）。 */
export interface RiskAddressRow {
  address: string;
  chain: ChainId20;
  entitySlug: string;
  kind: RiskAddressKind;
  label: string;
  source: string;
  sourceUrl: string;
  firstListedAt: string;
  note: string;
  updatedAt: string;
  updatedBy: string;
}

/** 输入归一化为小写 0x 地址；非法返回 null（不抛错）。 */
export function normalizeRiskAddress(input: string): string | null {
  const v = input.trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(v)) return null;
  return v;
}

function rowFromDb(r: Record<string, unknown>): RiskAddressRow | null {
  const address = typeof r.address === "string" ? r.address : "";
  const chain = typeof r.chain === "string" ? r.chain : "";
  const kind = r.kind;
  if (!normalizeRiskAddress(address) || !isChainId20(chain) || !isRiskAddressKind(kind)) return null;
  return {
    address: address.toLowerCase(),
    chain: chain as ChainId20,
    entitySlug: typeof r.entity_slug === "string" ? r.entity_slug : "",
    kind,
    label: typeof r.label === "string" ? r.label : "",
    source: typeof r.source === "string" ? r.source : "",
    sourceUrl: typeof r.source_url === "string" ? r.source_url : "",
    firstListedAt: typeof r.first_listed_at === "string" ? r.first_listed_at : "",
    note: typeof r.note === "string" ? r.note : "",
    updatedAt: typeof r.updated_at === "string" ? r.updated_at : "",
    updatedBy: typeof r.updated_by === "string" ? r.updated_by : "",
  };
}

const RISK_ADDRESS_COLUMNS =
  "address, chain, entity_slug, kind, label, source, source_url, first_listed_at, note, updated_at, updated_by";

/**
 * 按（小写地址 + 链）查一行；未命中或表未建（迁移 070 未应用）返回 null。
 * 同一 0x 地址在不同 EVM 链上是不同账户，故必须同时匹配链，避免误标。
 */
export async function lookupRiskAddress(
  db: D1Like | null,
  address: string,
  chain: string,
): Promise<RiskAddressRow | null> {
  const normalized = normalizeRiskAddress(address);
  if (!db || !normalized || !isChainId20(chain)) return null;
  try {
    const row = await db
      .prepare(`SELECT ${RISK_ADDRESS_COLUMNS} FROM explorer_risk_addresses WHERE address = ? AND chain = ?`)
      .bind(normalized, chain)
      .first<Record<string, unknown>>();
    return row ? rowFromDb(row) : null;
  } catch {
    return null;
  }
}

/** 后台列表：全部行按实体、种类、地址排序；表未建时抛错（调用方据此报迁移未应用）。 */
export async function listRiskAddresses(db: D1Like): Promise<RiskAddressRow[]> {
  const { results } = await db
    .prepare(`SELECT ${RISK_ADDRESS_COLUMNS} FROM explorer_risk_addresses ORDER BY entity_slug, kind, address`)
    .all<Record<string, unknown>>();
  return results.map(rowFromDb).filter((r): r is RiskAddressRow => r !== null);
}

/** 横幅文案取用的标签（结果页 ResultLabels 的子集，结构类型避免循环导入）。 */
export interface RiskAddressBannerLabels {
  entityAttributionTitle: string;
  entityHotWalletBody: string;
  entityHackerBodyHeco: string;
  entityHackerBodySep: string;
  entityOperatorBody: string;
}

export interface RiskAddressBannerCopy {
  /** 横幅标题，如“实体归属：HTX 热钱包”。 */
  title: string;
  /** 横幅正文（种类对应的定稿文案）。 */
  body: string;
  /** 是否附“查看 HTX 评测”链接（实体自有地址才附；攻击者地址不附）。 */
  showEvaluationLink: boolean;
}

/**
 * 行 → 横幅文案。黑客地址按备注区分事件：备注含 Heco 桥用 2023-11
 * Heco 桥收款文案，其余用 2023-09 HTX 热钱包被盗文案。
 */
export function riskAddressBannerCopy(
  row: RiskAddressRow,
  labels: RiskAddressBannerLabels,
): RiskAddressBannerCopy {
  const title = `${labels.entityAttributionTitle}：${row.label}`;
  if (row.kind === "hacker") {
    return {
      title,
      body: row.note.includes("Heco") ? labels.entityHackerBodyHeco : labels.entityHackerBodySep,
      showEvaluationLink: false,
    };
  }
  if (row.kind === "operator") {
    return { title, body: labels.entityOperatorBody, showEvaluationLink: row.entitySlug === "htx" };
  }
  return {
    title,
    body: labels.entityHotWalletBody,
    showEvaluationLink: row.entitySlug === "htx",
  };
}
