/**
 * 六维评分历史记录（前端展示用，静态数据文件驱动，不碰 D1、不碰评分逻辑）。
 *
 * 数据源：lib/data/evaluation-history.json（由
 * ~/workspace/data-files/six-dim-impl-20261201/tools/gen-evaluation-history-data.py
 * 从 history-scores-20261130.json 压缩生成，只含综合分、各维度分、评级、
 * 排名、评估日期、数据来源与快照说明；逐项解析的 evidence/source 长文本
 * 不进仓库文件，完整快照见数据文件）。
 *
 * 追加约定（HISTORY_SCORES.md）：快照永不修改，只追加——按主文件追加方法
 * 往 history-scores-20261130.json 追加新快照后重跑生成脚本，前台 UI 不用改。
 * 综合分公式与评分逻辑一律不动：此处只读取已算好的 composite，不重算、
 * 不改权重、不改评级（校验时用 lib/evaluation.ts 的 computeComposite 核对）。
 */
import historyData from "./data/evaluation-history.json";
import type { ModuleId } from "./evaluation";

export interface HistoryDimensionDef {
  key: string;
  name: string;
  weight: number;
}

export interface HistoryBrand {
  slug: string;
  name: string;
  composite: number;
  grade: string;
  rank: number | null;
  reviewDate: string | null;
  dataSource: string | null;
  /**
   * 数据来源按语言译文（locale → 译文）；只对含中文原文的 dataSource 加，
   * 缺某语种时回退 dataSource 原文。快照只追加不修改：新快照由生成脚本带
   * 该字段，旧快照缺字段时行为不变。
   */
  dataSourceI18n?: Record<string, string> | null;
  /** 各维度分（key -> 0–100）。 */
  dims: Record<string, number>;
}

export interface HistoryModule {
  module: ModuleId;
  moduleName: string;
  reviewDate: string;
  sourceDoc: string | null;
  sourceType: string | null;
  dimensions: HistoryDimensionDef[];
  brands: HistoryBrand[];
}

export interface HistorySnapshot {
  snapshotId: string;
  snapshotDate: string;
  reviewDate: string;
  note: string | null;
  modules: HistoryModule[];
}

export interface HistoryFile {
  version: number;
  description: string;
  snapshots: HistorySnapshot[];
}

/** 仓库内历史数据（快照按 snapshotDate 升序，基线在首位）。 */
export const EVALUATION_HISTORY: HistoryFile = historyData as unknown as HistoryFile;

/** 全部快照（升序）。 */
export function listHistorySnapshots(): HistorySnapshot[] {
  return EVALUATION_HISTORY.snapshots;
}

/** 最新快照（无快照时为 null）。 */
export function latestHistorySnapshot(): HistorySnapshot | null {
  const list = EVALUATION_HISTORY.snapshots;
  return list.length > 0 ? list[list.length - 1] : null;
}

/** 按 snapshotId 取快照（无此 id 时回最新快照）。 */
export function getHistorySnapshot(snapshotId: string | null | undefined): HistorySnapshot | null {
  if (!snapshotId) return latestHistorySnapshot();
  return EVALUATION_HISTORY.snapshots.find((s) => s.snapshotId === snapshotId) ?? latestHistorySnapshot();
}

/** 给定快照的上一条快照（基线快照无上期时为 null）。 */
export function prevHistorySnapshot(snapshotId: string): HistorySnapshot | null {
  const idx = EVALUATION_HISTORY.snapshots.findIndex((s) => s.snapshotId === snapshotId);
  return idx > 0 ? EVALUATION_HISTORY.snapshots[idx - 1] : null;
}

/** 某快照的某模块（无此模块时为 null）。 */
export function getHistoryModule(
  snapshot: HistorySnapshot | null,
  module: ModuleId,
): HistoryModule | null {
  if (!snapshot) return null;
  return snapshot.modules.find((m) => m.module === module) ?? null;
}

/** 某品牌在该模块全部快照中的记录（升序；无记录时为空数组）。 */
export function getBrandHistory(
  module: ModuleId,
  slug: string,
): Array<{ snapshot: HistorySnapshot; brand: HistoryBrand }> {
  const out: Array<{ snapshot: HistorySnapshot; brand: HistoryBrand }> = [];
  for (const snapshot of EVALUATION_HISTORY.snapshots) {
    const mod = snapshot.modules.find((m) => m.module === module);
    const brand = mod?.brands.find((b) => b.slug === slug);
    if (brand) out.push({ snapshot, brand });
  }
  return out;
}

export interface HistoryDelta {
  /** 综合分变化（本期 − 上期；无上期时为 null）。 */
  composite: number | null;
  /** 排名变化（上期排名 − 本期排名；正数 = 上升；无上期或缺排名时为 null）。 */
  rank: number | null;
  /** 各维度分变化（key -> 本期 − 上期；无上期时为空对象）。 */
  dims: Record<string, number>;
}

/** 两期之间的变化（prev 为上期品牌记录，可为 null）。 */
export function historyDelta(
  current: HistoryBrand,
  prev: HistoryBrand | null,
): HistoryDelta {
  if (!prev) return { composite: null, rank: null, dims: {} };
  const dims: Record<string, number> = {};
  for (const [key, score] of Object.entries(current.dims)) {
    if (typeof prev.dims[key] === "number") dims[key] = score - prev.dims[key];
  }
  return {
    composite: Number((current.composite - prev.composite).toFixed(1)),
    rank:
      typeof current.rank === "number" && typeof prev.rank === "number"
        ? prev.rank - current.rank
        : null,
    dims,
  };
}

/** 快照数据形状校验（供测试与生成脚本复核；不抛错，只返回问题清单）。 */
export function validateHistoryFile(data: unknown): string[] {
  const problems: string[] = [];
  if (typeof data !== "object" || data === null) return ["history file is not an object"];
  const file = data as Partial<HistoryFile>;
  if (!Array.isArray(file.snapshots) || file.snapshots.length === 0) {
    problems.push("snapshots is empty");
    return problems;
  }
  const seen = new Set<string>();
  for (const snapshot of file.snapshots) {
    if (seen.has(snapshot.snapshotId)) problems.push(`duplicate snapshotId ${snapshot.snapshotId}`);
    seen.add(snapshot.snapshotId);
    if (!Array.isArray(snapshot.modules) || snapshot.modules.length === 0) {
      problems.push(`snapshot ${snapshot.snapshotId} has no modules`);
      continue;
    }
    for (const mod of snapshot.modules) {
      if (!Array.isArray(mod.dimensions) || mod.dimensions.length !== 6) {
        problems.push(`snapshot ${snapshot.snapshotId} module ${mod.module} dimensions != 6`);
      }
      const weights = (mod.dimensions ?? []).reduce((n, d) => n + (d.weight ?? 0), 0);
      if (weights !== 100) {
        problems.push(`snapshot ${snapshot.snapshotId} module ${mod.module} weights sum ${weights}`);
      }
      const slugs = new Set<string>();
      for (const brand of mod.brands ?? []) {
        if (slugs.has(brand.slug)) {
          problems.push(`snapshot ${snapshot.snapshotId} module ${mod.module} duplicate slug ${brand.slug}`);
        }
        slugs.add(brand.slug);
        for (const dim of mod.dimensions ?? []) {
          if (typeof brand.dims?.[dim.key] !== "number") {
            problems.push(
              `snapshot ${snapshot.snapshotId} ${brand.slug} missing dim ${dim.key}`,
            );
          }
        }
      }
    }
  }
  return problems;
}
