/**
 * JB8.ai — 区块链浏览器交易分页 / 筛选扫描配置（F1，N15）。
 *
 * 两个 system_settings 键（无此键用默认值；非法值回退默认值；均在后台
 * /admin/settings「区块链浏览器」区可配，服务端再校验一次）：
 * - explorer_tx_max_pages：地址交易分页上限（默认 10，钳制 1–50）。
 *   此前写死 3 页（最新 30 笔），第 4 页起不可达。
 * - explorer_tx_filter_scan_pages：带筛选（发送方/接收方/金额/状态/
 *   日期）或币种筛选时，服务端一次扫描的页数（默认 10，钳制 1–50）。
 *   筛选在扫描到的窗口内全量生效，再切出当前 UI 页；超出窗口的更早
 *   历史不在筛选范围内，前台如实标注（txScanTruncated）。
 *
 * UI 每页固定 10 笔（各适配器既定口径），故扫描窗口 = 页数 × 10 笔。
 */
import type { D1Like } from "../d1";
import { getSetting } from "../site-config";

/** 交易分页上限（页），默认 10。 */
export const DEFAULT_EXPLORER_TX_MAX_PAGES = 10;
/** 筛选扫描页数（页），默认 10。 */
export const DEFAULT_EXPLORER_TX_FILTER_SCAN_PAGES = 10;
/** 两项配置的合法范围上限（页）。 */
export const EXPLORER_TX_PAGES_LIMIT = 50;

export interface ExplorerTxConfig {
  /** 地址交易分页上限（页，1–50）。 */
  maxPages: number;
  /** 带筛选时服务端一次扫描的页数（页，1–50）。 */
  filterScanPages: number;
}

function parsePages(raw: string | null, fallback: number): number {
  const n = raw === null ? Number.NaN : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(EXPLORER_TX_PAGES_LIMIT, Math.floor(n)));
}

/** 读浏览器交易分页/扫描配置（无 D1 或无键时全用默认值）。 */
export async function getExplorerTxConfig(db: D1Like | null): Promise<ExplorerTxConfig> {
  const [maxRaw, scanRaw] = await Promise.all([
    getSetting(db, "explorer_tx_max_pages"),
    getSetting(db, "explorer_tx_filter_scan_pages"),
  ]);
  return {
    maxPages: parsePages(maxRaw, DEFAULT_EXPLORER_TX_MAX_PAGES),
    filterScanPages: parsePages(scanRaw, DEFAULT_EXPLORER_TX_FILTER_SCAN_PAGES),
  };
}
