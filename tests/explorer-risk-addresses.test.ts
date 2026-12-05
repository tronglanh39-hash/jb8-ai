/**
 * 已知风险地址（实体归属层，迁移 070）实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：地址归一化（EIP-55 → 小写；非法 → null）→ 种类校验 →
 * 迁移 070 种子 7 行（2 个中可信度地址不在种子内）→ 按（地址+链）命中
 * 与链不匹配不命中 → 横幅文案分流（热钱包 / 黑客 Heco / 黑客 09 /
 * 运营方；评测链接只给实体自有地址）→ 表未建时 lookup 返回 null、
 * list 抛错（后台据此报迁移未应用）→ 回滚删表。
 */
import { describe, expect, it, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { makeD1 } from "./fake-d1";
import {
  isRiskAddressKind,
  listRiskAddresses,
  lookupRiskAddress,
  normalizeRiskAddress,
  riskAddressBannerCopy,
  type RiskAddressBannerLabels,
  type RiskAddressRow,
} from "@/lib/explorer-risk-addresses";

const MIGRATION = path.join(process.cwd(), "database/migration-070-explorer-risk-addresses-20261201.sql");
const ROLLBACK = path.join(process.cwd(), "database/migration-070-explorer-risk-addresses-20261201-ROLLBACK.sql");

const LABELS: RiskAddressBannerLabels = {
  entityAttributionTitle: "实体归属",
  entityHotWalletBody: "HOT",
  entityHackerBodyHeco: "HECO",
  entityHackerBodySep: "SEP",
  entityOperatorBody: "OPERATOR",
};

const SEED_ADDRESSES = [
  "0x0577a79cfc63bbc0df38833ff4c4a3bf2095b404",
  "0xf66852bc122fd40bfecc63cd48217e88bda12109",
  "0x2abc22eb9a09ebbe7b41737ccde147f586efeb6a",
  "0xdb1d74467c9042517a354304256e0d658d8aec83",
  "0x799982b75ba538f211871cba50fa1a42ada9ab5e",
  "0xfc146d1caf6ba1d1ce6dcb5b35dcbf895f50b0c4",
  "0x3d655889d197125fb90dcb72e4a287a8410ed1b9",
];

// 中可信度（单源，待二次确认）：绝不能出现在种子里。
const NOT_SEEDED = [
  "0x9be5b8a7314552fa47feb1355cd5b4adc7bb7516",
  "0xdaa4393013f359fd63a133a3b893d311aba4e471",
];

describe("normalizeRiskAddress", () => {
  it("EIP-55 校验和地址归一化为小写", () => {
    expect(normalizeRiskAddress("0x0577a79Cfc63Bbc0Df38833Ff4C4a3BF2095b404")).toBe(
      "0x0577a79cfc63bbc0df38833ff4c4a3bf2095b404",
    );
  });
  it("非法输入返回 null", () => {
    expect(normalizeRiskAddress("")).toBeNull();
    expect(normalizeRiskAddress("0x1234")).toBeNull();
    expect(normalizeRiskAddress("0xZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ")).toBeNull();
    expect(normalizeRiskAddress("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb")).toBeNull();
    expect(normalizeRiskAddress("  0x2Abc22eb9A09EbBE7b41737CCde147F586EfeB6A  ")).toBe(
      "0x2abc22eb9a09ebbe7b41737ccde147f586efeb6a",
    );
  });
});

describe("isRiskAddressKind", () => {
  it("四种合法，非法为 false", () => {
    for (const k of ["hot_wallet", "hacker", "operator", "treasury"]) expect(isRiskAddressKind(k)).toBe(true);
    expect(isRiskAddressKind("exchange")).toBe(false);
    expect(isRiskAddressKind("")).toBe(false);
    expect(isRiskAddressKind(null)).toBe(false);
  });
});

describe("migration 070 + lookup", () => {
  let d1: ReturnType<typeof makeD1>;

  beforeAll(() => {
    const fresh = new DatabaseSync(":memory:");
    fresh.exec(fs.readFileSync(MIGRATION, "utf8"));
    d1 = makeD1(fresh);
  });

  it("种子 7 行，全部小写、唯一、htx、eth", async () => {
    const rows = await listRiskAddresses(d1);
    expect(rows).toHaveLength(7);
    expect(rows.map((r) => r.address).sort()).toEqual([...SEED_ADDRESSES].sort());
    for (const r of rows) {
      expect(r.address).toBe(r.address.toLowerCase());
      expect(r.entitySlug).toBe("htx");
      expect(r.chain).toBe("eth");
      expect(isRiskAddressKind(r.kind)).toBe(true);
      expect(r.label.length).toBeGreaterThan(0);
      expect(r.source.length).toBeGreaterThan(0);
    }
    expect(rows.filter((r) => r.kind === "hot_wallet")).toHaveLength(3);
    expect(rows.filter((r) => r.kind === "hacker")).toHaveLength(3);
    expect(rows.filter((r) => r.kind === "operator")).toHaveLength(1);
  });

  it("中可信度地址不在种子内", async () => {
    for (const a of NOT_SEEDED) {
      expect(await lookupRiskAddress(d1, a, "eth")).toBeNull();
    }
  });

  it("按（地址+链）命中；大写输入亦命中；链不匹配不命中", async () => {
    const hit = await lookupRiskAddress(d1, "0x0577a79Cfc63Bbc0Df38833Ff4C4a3BF2095b404", "eth");
    expect(hit?.kind).toBe("hot_wallet");
    expect(hit?.label).toBe("HTX 热钱包");
    expect(await lookupRiskAddress(d1, "0x0577a79cfc63bbc0df38833ff4c4a3bf2095b404", "bsc")).toBeNull();
    expect(await lookupRiskAddress(d1, "0x0000000000000000000000000000000000000000", "eth")).toBeNull();
  });

  it("重跑迁移幂等（仍 7 行）", async () => {
    const fresh = new DatabaseSync(":memory:");
    fresh.exec(fs.readFileSync(MIGRATION, "utf8"));
    fresh.exec(fs.readFileSync(MIGRATION, "utf8"));
    expect((await listRiskAddresses(makeD1(fresh))).length).toBe(7);
  });
});

describe("riskAddressBannerCopy", () => {
  const row = (over: Partial<RiskAddressRow>): RiskAddressRow => ({
    address: "0x0577a79cfc63bbc0df38833ff4c4a3bf2095b404",
    chain: "eth",
    entitySlug: "htx",
    kind: "hot_wallet",
    label: "HTX 热钱包",
    source: "Arkham",
    sourceUrl: "",
    firstListedAt: "2026-12-01",
    note: "",
    updatedAt: "",
    updatedBy: "",
    ...over,
  });

  it("热钱包：热钱包文案 + 评测链接", () => {
    const c = riskAddressBannerCopy(row({}), LABELS);
    expect(c.title).toBe("实体归属：HTX 热钱包");
    expect(c.body).toBe("HOT");
    expect(c.showEvaluationLink).toBe(true);
  });

  it("黑客 Heco 备注：Heco 文案，不附评测链接", () => {
    const c = riskAddressBannerCopy(
      row({ kind: "hacker", label: "已知攻击者地址（2023-11 Heco 桥）", note: "2023-11 Heco 桥被盗事件收款地址" }),
      LABELS,
    );
    expect(c.body).toBe("HECO");
    expect(c.showEvaluationLink).toBe(false);
  });

  it("黑客 09 备注：09 文案，不附评测链接", () => {
    const c = riskAddressBannerCopy(
      row({ kind: "hacker", label: "已知攻击者地址（2023-09）", note: "2023-09 HTX 热钱包被盗事件相关地址" }),
      LABELS,
    );
    expect(c.body).toBe("SEP");
    expect(c.showEvaluationLink).toBe(false);
  });

  it("运营方：运营方文案 + 评测链接", () => {
    const c = riskAddressBannerCopy(
      row({ kind: "operator", label: "Heco 桥运营方密钥地址", note: "2023-11 Heco 桥运营方密钥被盗用" }),
      LABELS,
    );
    expect(c.body).toBe("OPERATOR");
    expect(c.showEvaluationLink).toBe(true);
  });
});

describe("表未建与回滚", () => {
  it("lookup 在无表库上返回 null（不抛错）", async () => {
    const fresh = new DatabaseSync(":memory:");
    expect(await lookupRiskAddress(makeD1(fresh), "0x0577a79cfc63bbc0df38833ff4c4a3bf2095b404", "eth")).toBeNull();
  });

  it("list 在无表库上抛错（后台据此报迁移未应用）", async () => {
    const fresh = new DatabaseSync(":memory:");
    await expect(listRiskAddresses(makeD1(fresh))).rejects.toThrow();
  });

  it("回滚删表后 lookup 返回 null", async () => {
    const fresh = new DatabaseSync(":memory:");
    fresh.exec(fs.readFileSync(MIGRATION, "utf8"));
    fresh.exec(fs.readFileSync(ROLLBACK, "utf8"));
    expect(await lookupRiskAddress(makeD1(fresh), "0x0577a79cfc63bbc0df38833ff4c4a3bf2095b404", "eth")).toBeNull();
  });
});
