/**
 * UTXO 链适配器：
 * - mempool.space 兼容 API：BTC（Blockstream）、LTC（Litecoinspace）。
 *   地址交易列表分页用 Esplora 标准 `/txs/chain/<last_txid>`（B 轮 2026-11-28
 *   修正：旧代码用的 `/txs?after=<txid>` 经实测在 Blockstream 与 mempool.space
 *   上均被忽略，第 2 页会重复返回第 1 页；见 docs/BTC_SOURCES_B_ROUND.md）。
 * - BTC 多源回退（2026-11-26，Blockstream 在 Workers 出口被限流/超时后的根治）：
 *   主源 Blockstream → 备用 Blockchair（dashboards API）→ 备用 blockchain.info。
 *   顺序回退而非并行竞速：各源余额口径不同——Blockstream 排除不可花费的创世
 *   coinbase（创世地址 57.72 BTC），Blockchair/blockchain.info 计入（107.73 BTC）；
 *   竞速会让同一地址的余额在两次查询间跳变。顺序回退保证主源可用时永远用主源
 *   口径，降级时在 source 字段与 notes 里如实标注实际数据源。404/400（如地址/
 *   交易不存在）不触发回退，直接返回。每源单次尝试上限 4s，三源全败最坏约 12s
 *   （在 Workers 30s 上限内）。最新高度三源并行竞速（高度值各源一致，竞速安全）。
 *   Blockchair 无 key 免费档有速率限制（本机出口曾短暂 430 拉黑；Workers 出口
 *   Blockchair stats 已证实可用，见 DOGE 高度竞速）；blockchain.info 免 key、无需注册。
 * - BTC B 轮根治（2026-11-28，实测记录见 docs/BTC_SOURCES_B_ROUND.md）：
 *   Esplora 兼容 base 扩为三源：Blockstream → mempool.space → btcscan.org
 *   （三源均为独立运营方，同一套 Esplora 路径；mempool.emzy.de 实测约 20 次
 *   调用后即 429，已排除）。三源之后仍按 Blockchair → blockchain.info 回退，
 *   全败最坏约 3×4s + 4s + 4s = 20s（< Workers 30s 上限）。每源上限仍为 4s
 *   （健康源实测 0.6–1.6s，4s 已留足余量；D1 timeout_ms 更大时仍以 4s 为准）。
 *   Blockchair Key：官方没有免费自助注册的 Key——无 key 可 keyless 用 ≤1440 次/天
 *   （商业项目按政策须持 key，Key 须走 Premium 付费购买）；代码只读环境变量
 *   BLOCKCHAIR_API_KEY 占位（有 key 时拼 `?key=` / `&key=`，无 key 时照常参与
 *   回退），绝不写真实 Key。
 * - BlockCypher API：DOGE（dogechain.info 301 跳转不稳定，改用 BlockCypher
 *   为主；分页用 before 游标走页 + 按哈希去重，扫描模式一次取多页）。
 *   DOGE 最新高度另有 Blockchair 公开 stats 作备用源（主源免 Key 限流 429
 *   时用；只取高度）。
 * UTXO 链无 Token 合约：tokens 恒为空，tokenSupport 为 none。
 */
import { resolveEndpoints } from "./config";
import { fetchJsonFallback, fetchJsonWithTimeout, fetchTextFallback, formatUnits, toIso } from "../blockchain/http";
import { attachPrices, fallbackNote } from "./common";
import {
  ChainError,
  type AddressInfo20,
  type BlockInfo20,
  type ChainAdapter20,
  type ChainFetchOptions,
  type TxInfo20,
  type TxSummary,
} from "./types";

interface MempoolAddressResponse {
  address: string;
  chain_stats: { funded_txo_sum: number; spent_txo_sum: number; tx_count: number };
  mempool_stats: { funded_txo_sum: number; spent_txo_sum: number; tx_count: number };
}

interface MempoolTx {
  txid: string;
  status: { confirmed: boolean; block_height?: number; block_time?: number };
  fee: number;
  vin: { prevout?: { scriptpubkey_address?: string; value?: number } | null }[];
  vout: { scriptpubkey_address?: string; value: number }[];
}

interface MempoolBlock {
  id: string;
  height: number;
  timestamp: number;
  tx_count: number;
  size: number;
  weight: number;
  merkle_root: string;
}

function mapMempoolTx(tx: MempoolTx): TxSummary {
  const outputSum = tx.vout.reduce((sum, o) => sum + (o.value ?? 0), 0);
  // from/to 只取第 1 个输入/输出（展示用）；方向判定与相关性过滤必须用
  // 全量集合（见 inputAddresses/outputAddresses），否则被查地址在第 2 个
  // 及之后的输入/输出里时会被误判为 unknown（实测：创世地址交易
  // 9cc9edd1… 的创世地址在 vout[1]，vout[0] 是另一地址）。
  const inputAddresses = tx.vin
    .map((v) => v.prevout?.scriptpubkey_address)
    .filter((a): a is string => typeof a === "string" && a.length > 0);
  const outputAddresses = tx.vout
    .map((o) => o.scriptpubkey_address)
    .filter((a): a is string => typeof a === "string" && a.length > 0);
  return {
    hash: tx.txid,
    blockHeight: tx.status.block_height ?? null,
    timestamp: toIso(tx.status.block_time),
    from: tx.vin.find((v) => v.prevout?.scriptpubkey_address)?.prevout?.scriptpubkey_address ?? null,
    to: tx.vout[0]?.scriptpubkey_address ?? null,
    amount: formatUnits(outputSum, 8),
    amountRaw: String(outputSum),
    fee: formatUnits(tx.fee, 8),
    status: tx.status.confirmed ? "confirmed" : "pending",
    isTokenTransfer: false,
    tokenSymbol: null,
    inputAddresses,
    outputAddresses,
  };
}

/* ------------------------------------------------------------------ */
/* BTC 备用数据源：Blockchair 与 blockchain.info（仅 BTC 用）          */
/* ------------------------------------------------------------------ */

const BLOCKCHAIR_API = "https://api.blockchair.com";
const BLOCKCHAIN_INFO_API = "https://blockchain.info";
/** BTC 备用源单次尝试上限（主源 Blockstream 健康时 0.7–2.6s，4s 足够）。 */
const BTC_ATTEMPT_TIMEOUT_MS = 4000;

/**
 * Blockchair 免费 Key（可选，环境变量 BLOCKCHAIR_API_KEY，只读占位）。
 * 官方没有免费自助注册的 Key：无 key 可 keyless 用 ≤1440 次/天（硬上限
 * 30 次/分钟；多次超限无 key 会被 430 拉黑，有 key 则不会被拉黑）；
 * Key 须走 Premium 付费购买（blockchair.com/api/plans，PayPal 付款后在
 * api.blockchair.com/premium 凭一次性密码生成），商业项目按官方政策无论
 * 用量都须持 key。无 key 时 Blockchair 照常作为无 key 公开端点参与回退。
 */
function blockchairUrl(url: string): string {
  const key = process.env.BLOCKCHAIR_API_KEY?.trim();
  if (!key) return url;
  return `${url}${url.includes("?") ? "&" : "?"}key=${encodeURIComponent(key)}`;
}

function btcFallbackNote(label: string): string {
  return `主节点 Blockstream 不可用，已自动切换到备用数据源 ${label}。`;
}

const BTC_BALANCE_NOTE =
  "备用数据源的余额统计口径与主数据源可能不同（例如创世地址含不可花费的创世 coinbase）。";

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Blockchair 时间 "YYYY-MM-DD HH:MM:SS" → ISO；已是 ISO 的原样解析；非法返回 null。 */
function parseBlockchairTime(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0) return null;
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(value);
  const d = new Date(m ? `${m[1]}T${m[2]}Z` : value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

interface BtcAddressData {
  balanceSats: number;
  txCount: number;
  txs: TxSummary[];
  txHasMore: boolean;
  /** 交易列表是否成功取回（失败时只展示余额，并在 notes 里说明）。 */
  txListOk: boolean;
  extraNotes: string[];
}

/** 交易详情中间形态 = TxSummary + 原始手续费（TxInfo20 需要 feeRaw）。 */
type BtcTxData = TxSummary & {
  feeRaw: string | null;
  /** Esplora 三源内回退时命中的实际 host 标注（未回退时为 null）。 */
  esploraFallbackNote?: string | null;
};

interface BtcBlockData {
  height: number;
  hash: string;
  timestamp: string | null;
  txCount: number;
  extra?: Record<string, string | number | null>;
  /** Esplora 三源内回退时命中的实际 host 标注（未回退时为 null）。 */
  esploraFallbackNote?: string | null;
}

interface BlockchairTxLike {
  hash?: unknown;
  block_id?: unknown;
  time?: unknown;
  input_total?: unknown;
  output_total?: unknown;
  fee?: unknown;
  inputs?: unknown;
  outputs?: unknown;
}

function mapBlockchairTx(tx: BlockchairTxLike): TxSummary {
  const hash = typeof tx.hash === "string" ? tx.hash : "";
  if (!hash) {
    throw new ChainError("Blockchair 返回的交易缺少哈希", {
      code: "UPSTREAM_ERROR",
      status: 502,
      source: "Blockchair",
    });
  }
  const inputs = Array.isArray(tx.inputs) ? tx.inputs : [];
  const outputs = Array.isArray(tx.outputs) ? tx.outputs : [];
  const inputAddresses = inputs
    .map((i) => (i as { address?: unknown })?.address)
    .filter((a): a is string => typeof a === "string" && a.length > 0);
  const outputAddresses = outputs
    .map((o) => (o as { address?: unknown })?.address)
    .filter((a): a is string => typeof a === "string" && a.length > 0);
  const outputSum =
    outputs.length > 0
      ? outputs.reduce((s, o) => s + (asNumber((o as { value?: unknown })?.value) ?? 0), 0)
      : (asNumber(tx.output_total) ?? 0);
  const fee = asNumber(tx.fee);
  const blockHeight = asNumber(tx.block_id);
  return {
    hash,
    blockHeight,
    timestamp: parseBlockchairTime(tx.time),
    from: inputAddresses[0] ?? null,
    to: outputAddresses[0] ?? null,
    amount: formatUnits(outputSum, 8),
    amountRaw: String(outputSum),
    fee: fee === null ? null : formatUnits(fee, 8),
    status: blockHeight !== null ? "confirmed" : "pending",
    isTokenTransfer: false,
    tokenSymbol: null,
    inputAddresses,
    outputAddresses,
  };
}

interface BlockchainInfoTxLike {
  hash?: unknown;
  block_height?: unknown;
  time?: unknown;
  fee?: unknown;
  inputs?: unknown;
  out?: unknown;
}

function mapBlockchainInfoTx(tx: BlockchainInfoTxLike): TxSummary {
  const hash = typeof tx.hash === "string" ? tx.hash : "";
  if (!hash) {
    throw new ChainError("blockchain.info 返回的交易缺少哈希", {
      code: "UPSTREAM_ERROR",
      status: 502,
      source: "blockchain.info",
    });
  }
  const inputs = Array.isArray(tx.inputs) ? tx.inputs : [];
  const outputs = Array.isArray(tx.out) ? tx.out : [];
  const inputAddresses = inputs
    .map((i) => (i as { prev_out?: { addr?: unknown } })?.prev_out?.addr)
    .filter((a): a is string => typeof a === "string" && a.length > 0);
  const outputAddresses = outputs
    .map((o) => (o as { addr?: unknown })?.addr)
    .filter((a): a is string => typeof a === "string" && a.length > 0);
  const outputSum = outputs.reduce((s, o) => s + (asNumber((o as { value?: unknown })?.value) ?? 0), 0);
  const fee = asNumber(tx.fee);
  const blockHeight = asNumber(tx.block_height);
  return {
    hash,
    blockHeight,
    timestamp: toIso(asNumber(tx.time)),
    from: inputAddresses[0] ?? null,
    to: outputAddresses[0] ?? null,
    amount: formatUnits(outputSum, 8),
    amountRaw: String(outputSum),
    fee: fee === null ? null : formatUnits(fee, 8),
    status: blockHeight !== null ? "confirmed" : "pending",
    isTokenTransfer: false,
    tokenSymbol: null,
    inputAddresses,
    outputAddresses,
  };
}

interface BlockchairDashboardEntry {
  address?: { balance?: unknown; transaction_count?: unknown };
  transactions?: unknown[];
  transaction?: Record<string, unknown>;
  inputs?: unknown[];
  outputs?: unknown[];
  block?: Record<string, unknown>;
}

function blockchairEntry(data: unknown, key: string): BlockchairDashboardEntry | null {
  if (typeof data !== "object" || data === null) return null;
  const record = data as Record<string, unknown>;
  const direct = record[key];
  if (typeof direct === "object" && direct !== null) return direct as BlockchairDashboardEntry;
  const first = Object.values(record)[0];
  if (typeof first === "object" && first !== null) return first as BlockchairDashboardEntry;
  return null;
}

/** Blockchair dashboards 单页取回（offset 步进，单次 limit=25 为既有口径）。 */
async function fetchBlockchairAddressPage(
  address: string,
  offset: number,
  timeoutMs: number,
): Promise<{ balance: number; txCount: number; rawTxs: unknown[] }> {
  const url = blockchairUrl(`${BLOCKCHAIR_API}/bitcoin/dashboards/address/${encodeURIComponent(address)}?limit=25&offset=${offset}`);
  const res = await fetchJsonWithTimeout<{ data?: unknown }>(url, {
    chain: "btc" as never,
    source: "Blockchair",
    timeoutMs,
  });
  const entry = blockchairEntry(res.data, address);
  const balance = asNumber(entry?.address?.balance);
  const txCount = asNumber(entry?.address?.transaction_count);
  if (!entry || balance === null || txCount === null) {
    throw new ChainError("Blockchair 未返回地址余额", {
      code: "UPSTREAM_ERROR",
      status: 502,
      source: "Blockchair",
    });
  }
  return { balance, txCount, rawTxs: Array.isArray(entry.transactions) ? entry.transactions : [] };
}

async function fetchBtcAddressFromBlockchair(
  address: string,
  page: number,
  timeoutMs: number,
  pages?: number,
): Promise<BtcAddressData> {
  // 扫描模式（pages）：offset 步进 25 循环取回，直到凑够 pages×10 笔或
  // 上游取尽（单次 limit=25 不变）；无 pages 时为旧行为（当页 offset，
  // 取前 10 笔）。
  if (pages === undefined || pages <= 0) {
    const offset = (page - 1) * 10;
    const { balance, txCount, rawTxs } = await fetchBlockchairAddressPage(address, offset, timeoutMs);
    const txs = rawTxs.slice(0, 10).map((t) => mapBlockchairTx(t as BlockchairTxLike));
    return {
      balanceSats: balance,
      txCount,
      txs,
      txHasMore: offset + rawTxs.length < txCount,
      txListOk: true,
      extraNotes: [],
    };
  }
  const want = pages * 10;
  const all: TxSummary[] = [];
  let balance = 0;
  let txCount = 0;
  let hasMore = false;
  let offset = 0;
  while (all.length < want) {
    const { balance: b, txCount: n, rawTxs } = await fetchBlockchairAddressPage(address, offset, timeoutMs);
    balance = b;
    txCount = n;
    all.push(...rawTxs.map((t) => mapBlockchairTx(t as BlockchairTxLike)));
    hasMore = offset + rawTxs.length < txCount;
    if (rawTxs.length < 25 || all.length >= want) break;
    offset += rawTxs.length;
  }
  return {
    balanceSats: balance,
    txCount,
    txs: all.slice(0, want),
    txHasMore: hasMore,
    txListOk: true,
    extraNotes: [],
  };
}

/** blockchain.info rawaddr 单页取回（offset 步进，单次 limit=25 为既有口径）。 */
async function fetchBlockchainInfoAddressPage(
  address: string,
  offset: number,
  timeoutMs: number,
): Promise<{ balance: number; txCount: number; rawTxs: unknown[] }> {
  const url = `${BLOCKCHAIN_INFO_API}/rawaddr/${encodeURIComponent(address)}?limit=25&offset=${offset}`;
  const res = await fetchJsonWithTimeout<{
    final_balance?: unknown;
    n_tx?: unknown;
    txs?: unknown[];
  }>(url, { chain: "btc" as never, source: "blockchain.info", timeoutMs });
  const balance = asNumber(res.final_balance);
  const txCount = asNumber(res.n_tx);
  if (balance === null || txCount === null) {
    throw new ChainError("blockchain.info 未返回地址余额", {
      code: "UPSTREAM_ERROR",
      status: 502,
      source: "blockchain.info",
    });
  }
  return { balance, txCount, rawTxs: Array.isArray(res.txs) ? res.txs : [] };
}

async function fetchBtcAddressFromBlockchainInfo(
  address: string,
  page: number,
  timeoutMs: number,
  pages?: number,
): Promise<BtcAddressData> {
  // 扫描模式（pages）：offset 步进 25 循环取回，直到凑够 pages×10 笔或
  // 上游取尽；无 pages 时为旧行为（当页 offset，取前 10 笔）。
  if (pages === undefined || pages <= 0) {
    const offset = (page - 1) * 10;
    const { balance, txCount, rawTxs } = await fetchBlockchainInfoAddressPage(address, offset, timeoutMs);
    const txs = rawTxs.slice(0, 10).map((t) => mapBlockchainInfoTx(t as BlockchainInfoTxLike));
    return {
      balanceSats: balance,
      txCount,
      txs,
      txHasMore: offset + rawTxs.length < txCount,
      txListOk: true,
      extraNotes: [],
    };
  }
  const want = pages * 10;
  const all: TxSummary[] = [];
  let balance = 0;
  let txCount = 0;
  let hasMore = false;
  let offset = 0;
  while (all.length < want) {
    const { balance: b, txCount: n, rawTxs } = await fetchBlockchainInfoAddressPage(address, offset, timeoutMs);
    balance = b;
    txCount = n;
    all.push(...rawTxs.map((t) => mapBlockchainInfoTx(t as BlockchainInfoTxLike)));
    hasMore = offset + rawTxs.length < txCount;
    if (rawTxs.length < 25 || all.length >= want) break;
    offset += rawTxs.length;
  }
  return {
    balanceSats: balance,
    txCount,
    txs: all.slice(0, want),
    txHasMore: hasMore,
    txListOk: true,
    extraNotes: [],
  };
}

async function fetchBtcTxFromBlockchair(txid: string, timeoutMs: number): Promise<BtcTxData> {
  const url = blockchairUrl(`${BLOCKCHAIR_API}/bitcoin/dashboards/transaction/${encodeURIComponent(txid)}`);
  const res = await fetchJsonWithTimeout<{ data?: unknown }>(url, {
    chain: "btc" as never,
    source: "Blockchair",
    timeoutMs,
  });
  const entry = blockchairEntry(res.data, txid);
  const txObj = (entry?.transaction ?? entry ?? {}) as BlockchairTxLike;
  const inputs = entry?.inputs ?? txObj.inputs ?? [];
  const outputs = entry?.outputs ?? txObj.outputs ?? [];
  const summary = mapBlockchairTx({ ...txObj, inputs, outputs });
  const fee = asNumber(txObj.fee);
  return { ...summary, feeRaw: fee === null ? null : String(fee) };
}

async function fetchBtcTxFromBlockchainInfo(txid: string, timeoutMs: number): Promise<BtcTxData> {
  const url = `${BLOCKCHAIN_INFO_API}/rawtx/${encodeURIComponent(txid)}`;
  const tx = await fetchJsonWithTimeout<BlockchainInfoTxLike>(url, {
    chain: "btc" as never,
    source: "blockchain.info",
    timeoutMs,
  });
  const summary = mapBlockchainInfoTx(tx);
  const fee = asNumber(tx.fee);
  return { ...summary, feeRaw: fee === null ? null : String(fee) };
}

async function fetchBtcBlockFromBlockchair(
  height: number | string,
  timeoutMs: number,
  coin: "bitcoin" | "dogecoin" | "litecoin" = "bitcoin",
): Promise<BtcBlockData> {
  const url = blockchairUrl(`${BLOCKCHAIR_API}/${coin}/dashboards/block/${encodeURIComponent(String(height))}`);
  const res = await fetchJsonWithTimeout<{ data?: unknown }>(url, {
    chain: "btc" as never,
    source: "Blockchair",
    timeoutMs,
  });
  const entry = blockchairEntry(res.data, String(height));
  const block = (entry?.block ?? entry ?? {}) as {
    id?: unknown;
    hash?: unknown;
    height?: unknown;
    time?: unknown;
    transaction_count?: unknown;
    size?: unknown;
  };
  // Blockchair 各币种的 block 形态不统一（实测 2026-11-30）：
  // BTC：height 为数字、id 为哈希字符串；DOGE：无 height 字段、id 为
  // 数字高度、hash 字段才是哈希。两种都认，任一缺失即判失败。
  const h = asNumber(block.height) ?? asNumber(block.id);
  const hash =
    typeof block.hash === "string" ? block.hash : typeof block.id === "string" ? block.id : null;
  const txCount = asNumber(block.transaction_count);
  if (h === null || !hash || txCount === null) {
    throw new ChainError("Blockchair 未返回区块信息", {
      code: "UPSTREAM_ERROR",
      status: 502,
      source: "Blockchair",
    });
  }
  const size = asNumber(block.size);
  return {
    height: h,
    hash,
    timestamp: parseBlockchairTime(block.time),
    txCount,
    extra: size === null ? undefined : { size },
  };
}

async function fetchBtcBlockFromBlockchainInfo(
  height: number | string,
  timeoutMs: number,
): Promise<BtcBlockData> {
  const listUrl = `${BLOCKCHAIN_INFO_API}/block-height/${encodeURIComponent(String(height))}?format=json`;
  const list = await fetchJsonWithTimeout<{ blocks?: Array<{ hash?: unknown }> }>(listUrl, {
    chain: "btc" as never,
    source: "blockchain.info",
    timeoutMs,
  });
  const hash = list.blocks?.[0]?.hash;
  if (typeof hash !== "string" || !hash) {
    throw new ChainError("blockchain.info 未找到该高度的区块", {
      code: "NOT_FOUND",
      status: 404,
      source: "blockchain.info",
    });
  }
  const block = await fetchJsonWithTimeout<{
    hash?: unknown;
    height?: unknown;
    time?: unknown;
    n_tx?: unknown;
    size?: unknown;
  }>(`${BLOCKCHAIN_INFO_API}/rawblock/${hash}`, {
    chain: "btc" as never,
    source: "blockchain.info",
    timeoutMs,
  });
  const h = asNumber(block.height);
  const txCount = asNumber(block.n_tx);
  if (h === null || txCount === null) {
    throw new ChainError("blockchain.info 未返回区块信息", {
      code: "UPSTREAM_ERROR",
      status: 502,
      source: "blockchain.info",
    });
  }
  const size = asNumber(block.size);
  return {
    height: h,
    hash,
    timestamp: toIso(asNumber(block.time)),
    txCount,
    extra: size === null ? undefined : { size },
  };
}

export function createMempoolAdapter(chain: "btc" | "litecoin", source: string, symbol: string): ChainAdapter20 {
  const PAGE_SIZE = 10;

  /** Mempool 系单源取地址（含交易列表分页，after=上一页末条 txid）。 */
  async function fetchMempoolAddressPage(
    address: string,
    page: number,
    urls: string[],
    timeoutMs: number,
    pages?: number,
  ): Promise<BtcAddressData> {
    const httpOpts = { chain: chain as never, source, timeoutMs };
    const { data: info, base, tried } = await fetchJsonFallback<MempoolAddressResponse>(
      urls,
      `/address/${encodeURIComponent(address)}`,
      httpOpts,
    );
    const balanceSats = info.chain_stats.funded_txo_sum - info.chain_stats.spent_txo_sum;
    const txCount = info.chain_stats.tx_count + info.mempool_stats.tx_count;
    const extraNotes: string[] = [];
    const fb = fallbackNote(tried, base);
    if (fb) extraNotes.push(fb);
    // 分页：逐页用 Esplora 标准 `/txs/chain/<last_txid>` 取回，直到目标页；
    // 扫描模式（pages）时一次取回第 1..pages 页的合并交易（每页取前 10 笔）。
    // 注意：旧代码用的 `/txs?after=<txid>` 经 2026-11-28 实测在 Blockstream
    // 与 mempool.space 上均被忽略（第 2 页重复返回第 1 页），故改用
    // `/txs/chain/<txid>`（三源实测一致，第 2 页首笔均为 622f5282…，零重叠）。
    // 单次走页上限 50（后台 explorer_tx_* 配置上限），防上游无尽循环。
    const collectAll = pages !== undefined && pages > 0;
    const lastPage = Math.max(1, Math.min(collectAll ? pages : page, 50));
    let txs: TxSummary[] = [];
    let hasMore = false;
    let cursor: string | undefined;
    let ok = true;
    for (let p = 1; p <= lastPage; p++) {
      try {
        const path =
          cursor === undefined
            ? `/address/${encodeURIComponent(address)}/txs`
            : `/address/${encodeURIComponent(address)}/txs/chain/${encodeURIComponent(cursor)}`;
        const { data: list } = await fetchJsonFallback<MempoolTx[]>(urls, path, httpOpts);
        const mapped = list.map(mapMempoolTx);
        hasMore = list.length >= 25; // mempool 接口每页最多 25 条
        if (collectAll) txs.push(...mapped.slice(0, PAGE_SIZE));
        else if (p === page) txs = mapped.slice(0, PAGE_SIZE);
        if (list.length > 0) cursor = list[list.length - 1].txid;
        if (list.length < 25) {
          hasMore = false;
          if (p < page && !collectAll) txs = [];
          break;
        }
      } catch {
        ok = false;
        break;
      }
    }
    return { balanceSats, txCount, txs, txHasMore: hasMore, txListOk: ok, extraNotes };
  }

  /** BTC 地址查询：Blockstream → Blockchair → blockchain.info 顺序回退。 */
  async function getBtcAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    const page = Math.max(1, opts?.page ?? 1);
    const { urls, timeoutMs } = await resolveEndpoints(chain);
    const attemptTimeoutMs = Math.min(timeoutMs, BTC_ATTEMPT_TIMEOUT_MS);
    const attempts: Array<{ label: string; run: () => Promise<BtcAddressData> }> = [
      {
        label: "Blockstream",
        run: () => fetchMempoolAddressPage(address, page, urls, attemptTimeoutMs, opts?.pages),
      },
      { label: "Blockchair", run: () => fetchBtcAddressFromBlockchair(address, page, attemptTimeoutMs, opts?.pages) },
      {
        label: "blockchain.info",
        run: () => fetchBtcAddressFromBlockchainInfo(address, page, attemptTimeoutMs, opts?.pages),
      },
    ];
    let lastError: unknown = null;
    for (let i = 0; i < attempts.length; i++) {
      try {
        const data = await attempts[i].run();
        const notes = [...data.extraNotes];
        if (i > 0) {
          notes.push(btcFallbackNote(attempts[i].label));
          notes.push(BTC_BALANCE_NOTE);
        }
        if (!data.txListOk) {
          notes.push(
            page === 1
              ? "最近交易列表暂不可用，仅展示余额与交易总数。"
              : "该页交易列表暂不可用，请返回上一页或稍后重试。",
          );
        }
        notes.push("交易金额为该笔交易的输出总额（vout 之和），非单一接收方金额。");
        notes.push("UTXO 交易可有多个输入/输出地址：方向按全部输入/输出判定，列表只显示与被查地址相关的交易。");
        const result: AddressInfo20 = {
          chain,
          address,
          balance: formatUnits(data.balanceSats, 8),
          balanceRaw: String(data.balanceSats),
          symbol,
          txCount: data.txCount,
          txs: data.txs,
          tokens: [],
          totalValueUsd: null,
          priceUsd: null,
          priceSource: null,
          txHasMore: data.txHasMore,
          source: attempts[i].label,
          fetchedAt,
          notes: notes.length > 0 ? notes : undefined,
        };
        return attachPrices(chain, result);
      } catch (error) {
        // 404/400（地址不存在）不是上游故障，不回退，直接返回。
        if (error instanceof ChainError && (error.status === 404 || error.status === 400)) throw error;
        lastError = error;
        console.warn(
          `[jb8 chains] BTC 地址查询 ${attempts[i].label} 失败：${error instanceof Error ? error.message : String(error)}；尝试下一个数据源。`,
        );
      }
    }
    if (lastError instanceof ChainError) throw lastError;
    throw new ChainError("BTC 地址查询失败：Blockstream、Blockchair、blockchain.info 均不可用。", {
      code: "UPSTREAM_ERROR",
      status: 502,
      source,
    });
  }

  async function getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    if (chain === "btc") return getBtcAddress(address, opts);
    const fetchedAt = new Date().toISOString();
    const page = Math.max(1, opts?.page ?? 1);
    const { urls, timeoutMs } = await resolveEndpoints(chain);
    const data = await fetchMempoolAddressPage(address, page, urls, timeoutMs, opts?.pages);
    const notes = [...data.extraNotes];
    if (!data.txListOk) {
      notes.push(
        page === 1
          ? "最近交易列表暂不可用，仅展示余额与交易总数。"
          : "该页交易列表暂不可用，请返回上一页或稍后重试。",
      );
    }
    notes.push("交易金额为该笔交易的输出总额（vout 之和），非单一接收方金额。");
    notes.push("UTXO 交易可有多个输入/输出地址：方向按全部输入/输出判定，列表只显示与被查地址相关的交易。");
    const result: AddressInfo20 = {
      chain,
      address,
      balance: formatUnits(data.balanceSats, 8),
      balanceRaw: String(data.balanceSats),
      symbol,
      txCount: data.txCount,
      txs: data.txs,
      tokens: [],
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore: data.txHasMore,
      source,
      fetchedAt,
      notes: notes.length > 0 ? notes : undefined,
    };
    return attachPrices(chain, result);
  }

  /** BTC 交易详情：Blockstream → Blockchair → blockchain.info 顺序回退。 */
  async function getBtcTx(txid: string): Promise<TxInfo20> {
    const fetchedAt = new Date().toISOString();
    const { urls, timeoutMs } = await resolveEndpoints(chain);
    const attemptTimeoutMs = Math.min(timeoutMs, BTC_ATTEMPT_TIMEOUT_MS);
    const attempts: Array<{ label: string; run: () => Promise<BtcTxData> }> = [
      {
        label: "Blockstream",
        run: async () => {
          const { data: tx, base, tried } = await fetchJsonFallback<MempoolTx>(
            urls,
            `/tx/${encodeURIComponent(txid)}`,
            { chain: chain as never, source, timeoutMs: attemptTimeoutMs },
          );
          const summary = mapMempoolTx(tx);
          // B 轮：tx 查询也要标注 Esplora 三源内实际命中的 host（地址查询
          // 已有 fallbackNote，此处补齐，否则降级时 source 仍写 Blockstream
          // 却看不出实际走了 mempool.space / btcscan.org）。
          return { ...summary, feeRaw: String(tx.fee), esploraFallbackNote: fallbackNote(tried, base) };
        },
      },
      { label: "Blockchair", run: () => fetchBtcTxFromBlockchair(txid, attemptTimeoutMs) },
      { label: "blockchain.info", run: () => fetchBtcTxFromBlockchainInfo(txid, attemptTimeoutMs) },
    ];
    let lastError: unknown = null;
    for (let i = 0; i < attempts.length; i++) {
      try {
        const d = await attempts[i].run();
        const notes = ["金额为该笔交易的输出总额（vout 之和），非单一接收方金额。"];
        if (d.esploraFallbackNote) notes.push(d.esploraFallbackNote);
        if (i > 0) notes.unshift(btcFallbackNote(attempts[i].label));
        return {
          chain,
          hash: d.hash,
          status: d.status,
          blockHeight: d.blockHeight,
          timestamp: d.timestamp,
          from: d.from,
          to: d.to,
          amount: d.amount,
          amountRaw: d.amountRaw,
          fee: d.fee,
          feeRaw: d.feeRaw,
          isTokenTransfer: false,
          tokenSymbol: null,
          source: attempts[i].label,
          fetchedAt,
          notes,
        };
      } catch (error) {
        if (error instanceof ChainError && (error.status === 404 || error.status === 400)) throw error;
        lastError = error;
        console.warn(
          `[jb8 chains] BTC 交易查询 ${attempts[i].label} 失败：${error instanceof Error ? error.message : String(error)}；尝试下一个数据源。`,
        );
      }
    }
    if (lastError instanceof ChainError) throw lastError;
    throw new ChainError("BTC 交易查询失败：全部数据源均不可用。", {
      code: "UPSTREAM_ERROR",
      status: 502,
      source,
    });
  }

  async function getTx(txid: string): Promise<TxInfo20> {
    if (chain === "btc") return getBtcTx(txid);
    const fetchedAt = new Date().toISOString();
    const { urls, timeoutMs } = await resolveEndpoints(chain);
    const { data: tx } = await fetchJsonFallback<MempoolTx>(
      urls,
      `/tx/${encodeURIComponent(txid)}`,
      { chain: chain as never, source, timeoutMs },
    );
    const outputSum = tx.vout.reduce((sum, o) => sum + (o.value ?? 0), 0);
    return {
      chain,
      hash: tx.txid,
      status: tx.status.confirmed ? "confirmed" : "pending",
      blockHeight: tx.status.block_height ?? null,
      timestamp: toIso(tx.status.block_time),
      from: tx.vin.find((v) => v.prevout?.scriptpubkey_address)?.prevout?.scriptpubkey_address ?? null,
      to: tx.vout[0]?.scriptpubkey_address ?? null,
      amount: formatUnits(outputSum, 8),
      amountRaw: String(outputSum),
      fee: formatUnits(tx.fee, 8),
      feeRaw: String(tx.fee),
      isTokenTransfer: false,
      tokenSymbol: null,
      source,
      fetchedAt,
      notes: ["金额为该笔交易的输出总额（vout 之和），非单一接收方金额。"],
    };
  }

  async function getToken(): Promise<never> {
    throw new ChainError(`${symbol} 不支持 Token 合约查询（UTXO 链）。`, {
      code: "NOT_SUPPORTED",
      status: 400,
      source,
    });
  }

  /** BTC 区块查询：Blockstream → Blockchair → blockchain.info 顺序回退。 */
  async function getBtcBlock(height: number | string, opts?: ChainFetchOptions): Promise<BlockInfo20> {
    const fetchedAt = new Date().toISOString();
    const { urls, timeoutMs } = await resolveEndpoints(chain);
    const attemptTimeoutMs = Math.min(timeoutMs, BTC_ATTEMPT_TIMEOUT_MS);
    const attempts: Array<{ label: string; run: () => Promise<BtcBlockData> }> = [
      {
        label: "Blockstream",
        run: async () => {
          // 预算模式（首页传 maxAttempts）下内层 Esplora 只试首源：
          // maxAttempts 的语义是“尝试次数”，第 2 次留给源级故障转移
          // （Blockchair），而不是在同一源内再烧一次子请求——否则
          // 6 区块 ×（2 + 2）次 Esplora 调用会把冷渲染扇出推过上限。
          // 用户主动查询不传 maxAttempts，内层保持 3 源全试。
          const innerMaxAttempts = opts?.maxAttempts === undefined ? undefined : 1;
          const httpOpts = { chain: chain as never, source, timeoutMs: attemptTimeoutMs, maxAttempts: innerMaxAttempts };
          const { text: hash, base: hashBase, tried: hashTried } = await fetchTextFallback(
            urls,
            `/block-height/${encodeURIComponent(String(height))}`,
            httpOpts,
          );
          const { data: block, base: blockBase, tried: blockTried } = await fetchJsonFallback<MempoolBlock>(urls, `/block/${hash.trim()}`, httpOpts);
          // B 轮：区块查询也要标注 Esplora 三源内实际命中的 host（两次调用
          // 可能走不同 base，优先取 /block 调用的标注，其次取 /block-height 的）。
          const esploraFallbackNote =
            fallbackNote(blockTried, blockBase) ?? fallbackNote(hashTried, hashBase);
          return {
            height: block.height,
            hash: block.id,
            timestamp: toIso(block.timestamp),
            txCount: block.tx_count,
            extra: { size: block.size, weight: block.weight, merkleRoot: block.merkle_root },
            esploraFallbackNote,
          };
        },
      },
      { label: "Blockchair", run: () => fetchBtcBlockFromBlockchair(height, attemptTimeoutMs) },
      {
        label: "blockchain.info",
        run: () => fetchBtcBlockFromBlockchainInfo(height, attemptTimeoutMs),
      },
    ];
    let lastError: unknown = null;
    // maxAttempts 如实封顶源数（2026-11-30 第二轮修复：旧写法
    // `=== 1 ? 1 : 全部` 把 maxAttempts=2 当成全量故障转移，6 区块
    // 会烧掉预算；现 maxAttempts=2 只试 Blockstream + Blockchair）。
    const attemptLimit = Math.min(attempts.length, opts?.maxAttempts ?? attempts.length);
    for (let i = 0; i < attemptLimit; i++) {
      try {
        const d = await attempts[i].run();
        const notes: string[] = [];
        if (d.esploraFallbackNote) notes.push(d.esploraFallbackNote);
        if (i > 0) notes.push(btcFallbackNote(attempts[i].label));
        return {
          chain,
          height: d.height,
          hash: d.hash,
          timestamp: d.timestamp,
          txCount: d.txCount,
          source: attempts[i].label,
          fetchedAt,
          extra: d.extra,
          notes: notes.length > 0 ? notes : undefined,
        };
      } catch (error) {
        if (error instanceof ChainError && (error.status === 404 || error.status === 400)) throw error;
        lastError = error;
        console.warn(
          `[jb8 chains] BTC 区块查询 ${attempts[i].label} 失败：${error instanceof Error ? error.message : String(error)}；尝试下一个数据源。`,
        );
      }
    }
    if (lastError instanceof ChainError) throw lastError;
    throw new ChainError("BTC 区块查询失败：全部数据源均不可用。", {
      code: "UPSTREAM_ERROR",
      status: 502,
      source,
    });
  }

  async function getBlock(height: number | string, opts?: ChainFetchOptions): Promise<BlockInfo20> {
    if (chain === "btc") return getBtcBlock(height, opts);
    const fetchedAt = new Date().toISOString();
    const { urls, timeoutMs } = await resolveEndpoints(chain);
    const httpOpts = { chain: chain as never, source, timeoutMs, maxAttempts: opts?.maxAttempts };
    const { text: hash, base, tried } = await fetchTextFallback(
      urls,
      `/block-height/${encodeURIComponent(String(height))}`,
      httpOpts,
    );
    const { data: block } = await fetchJsonFallback<MempoolBlock>(urls, `/block/${hash.trim()}`, httpOpts);
    const notes: string[] = [];
    const fb = fallbackNote(tried, base);
    if (fb) notes.push(fb);
    return {
      chain,
      height: block.height,
      hash: block.id,
      timestamp: toIso(block.timestamp),
      txCount: block.tx_count,
      source,
      fetchedAt,
      extra: { size: block.size, weight: block.weight, merkleRoot: block.merkle_root },
      notes: notes.length > 0 ? notes : undefined,
    };
  }

  /** BTC 最新高度：三源并行竞速（高度值各源一致，竞速安全），失败 1.2s 后重试一次。
   * maxAttempts=1（首页批量取数）时只竞速一轮、不重试。 */
  async function getBtcLatestHeight(urls: string[], timeoutMs: number, maxAttempts?: number): Promise<number> {
    const attemptTimeoutMs = Math.min(timeoutMs, 5000);
    const raceOnce = (): Promise<number> =>
      Promise.any([
        (async () => {
          const { text } = await fetchTextFallback(urls, "/blocks/tip/height", {
            chain: chain as never,
            source,
            timeoutMs: attemptTimeoutMs,
            maxAttempts,
          });
          const n = Number.parseInt(text.trim(), 10);
          if (!Number.isInteger(n)) throw new Error("Blockstream 未返回最新区块高度");
          return n;
        })(),
        (async () => {
          const stats = await fetchJsonWithTimeout<{ data?: { blocks?: number } }>(
            blockchairUrl(`${BLOCKCHAIR_API}/bitcoin/stats`),
            { chain: chain as never, source: "Blockchair", timeoutMs: attemptTimeoutMs },
          );
          const n = stats.data?.blocks;
          if (typeof n === "number") return n;
          throw new Error("Blockchair 未返回区块高度");
        })(),
        (async () => {
          const latest = await fetchJsonWithTimeout<{ height?: number }>(
            `${BLOCKCHAIN_INFO_API}/latestblock`,
            { chain: chain as never, source: "blockchain.info", timeoutMs: attemptTimeoutMs },
          );
          if (typeof latest.height === "number") return latest.height;
          throw new Error("blockchain.info 未返回区块高度");
        })(),
      ]);
    try {
      return await raceOnce();
    } catch (firstError) {
      if (maxAttempts === 1) {
        throw new ChainError("上游未返回最新区块高度（Blockstream、Blockchair、blockchain.info 均失败）", {
          code: "UPSTREAM_ERROR",
          status: 502,
          source,
        });
      }
      console.warn(
        `[jb8 chains] BTC 最新高度三源均失败（首次）：${firstError instanceof Error ? firstError.message : String(firstError)}；1.2s 后重试一次。`,
      );
      await new Promise((resolve) => setTimeout(resolve, 1200));
      try {
        return await raceOnce();
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.warn(`[jb8 chains] BTC 最新高度重试仍失败：${msg}。`);
        throw new ChainError("上游未返回最新区块高度（Blockstream、Blockchair、blockchain.info 均失败）", {
          code: "UPSTREAM_ERROR",
          status: 502,
          source,
        });
      }
    }
  }

  async function getLatestHeight(opts?: ChainFetchOptions): Promise<number> {
    const { urls, timeoutMs } = await resolveEndpoints(chain);
    if (chain === "btc") return getBtcLatestHeight(urls, timeoutMs, opts?.maxAttempts);
    const { text } = await fetchTextFallback(urls, "/blocks/tip/height", {
      chain: chain as never,
      source,
      timeoutMs,
      maxAttempts: opts?.maxAttempts,
    });
    const n = Number.parseInt(text.trim(), 10);
    if (!Number.isInteger(n)) throw new ChainError("上游未返回最新区块高度", { code: "UPSTREAM_ERROR", status: 502, source });
    return n;
  }

  return { chain, source, getAddress, getTx, getToken, getBlock, getLatestHeight };
}

interface BlockcypherBalance {
  address: string;
  final_balance: number;
  n_tx: number;
}

interface BlockcypherTx {
  hash: string;
  block_height?: number;
  confirmed?: string;
  fees?: number;
  inputs?: { addresses?: string[] }[];
  outputs?: { addresses?: string[]; value?: number }[];
}

interface BlockcypherFull {
  address: string;
  final_balance: number;
  n_tx: number;
  txs?: BlockcypherTx[];
}

function mapBlockcypherTx(tx: BlockcypherTx): TxSummary {
  const outputSum = (tx.outputs ?? []).reduce((s, o) => s + (o.value ?? 0), 0);
  // 同 mempool：from/to 只取第 1 个输入/输出（展示用），方向判定与相关性
  // 过滤用全量输入/输出地址集合。
  const inputAddresses = (tx.inputs ?? []).flatMap((i) => i.addresses ?? []);
  const outputAddresses = (tx.outputs ?? []).flatMap((o) => o.addresses ?? []);
  return {
    hash: tx.hash,
    blockHeight: tx.block_height ?? null,
    timestamp: tx.confirmed ?? null,
    from: tx.inputs?.[0]?.addresses?.[0] ?? null,
    to: tx.outputs?.[0]?.addresses?.[0] ?? null,
    amount: formatUnits(outputSum, 8),
    amountRaw: String(outputSum),
    fee: tx.fees === undefined ? null : formatUnits(tx.fees, 8),
    status: tx.block_height !== undefined ? "confirmed" : "pending",
    isTokenTransfer: false,
    tokenSymbol: null,
    inputAddresses,
    outputAddresses,
  };
}

/**
 * BlockCypher 适配器（DOGE 首选；LTC 作 Litecoinspace 的兜底复用）。
 * baseOverride：LTC 兜底时传入 BlockCypher LTC 端点（Esplora 与 BlockCypher
 * 形态不兼容，不能共用 config 的同一 urls 列表）。
 */
export function createBlockcypherAdapter(
  chain: "dogecoin" | "litecoin",
  source: string,
  symbol: string,
  baseOverride?: string[],
): ChainAdapter20 {
  const PAGE_SIZE = 10;
  /** Blockchair 币种口径：DOGE/LTC 各走自家 stats/dashboards 端点。 */
  const blockchairCoin = chain === "litecoin" ? "litecoin" : "dogecoin";
  /** 端点解析：有覆盖时只换 urls，超时仍取本链配置。 */
  async function endpoints() {
    const { urls: cfgUrls, timeoutMs } = await resolveEndpoints(chain);
    return { urls: baseOverride ?? cfgUrls, timeoutMs };
  }

  async function getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    const page = Math.max(1, opts?.page ?? 1);
    const { urls, timeoutMs } = await endpoints();
    const httpOpts = { chain: chain as never, source, timeoutMs };
    // F1（N15）：单次 limit=50 为保守上限；扫描模式（pages）或深分页时用
    // before 游标（区块高度）逐页走回，直到凑够所需笔数或上游取尽。
    // before 取“最后一条已确认交易的高度 + 1”，配合按哈希去重：同区块
    // 的交易不会在游标处漏取，也不会重复计入；单区块交易数超过一页时
    // 无新交易即停（防无尽循环）。最多走 12 次调用。
    const scanMode = (opts?.pages ?? 0) > 0;
    const need = (scanMode ? (opts?.pages ?? 0) : page) * PAGE_SIZE;
    const collected: TxSummary[] = [];
    const seen = new Set<string>();
    let before: number | undefined;
    let nTx = 0;
    let finalBalance = 0;
    let fbNote: string | null = null;
    let calls = 0;
    while (collected.length < need && calls < 12) {
      calls++;
      const qs = `/addrs/${encodeURIComponent(address)}/full?limit=50${before !== undefined ? `&before=${before}` : ""}`;
      const { data, base, tried } = await fetchJsonFallback<BlockcypherFull>(urls, qs, httpOpts);
      if (calls === 1) fbNote = fallbackNote(tried, base);
      nTx = data.n_tx;
      finalBalance = data.final_balance;
      const batch = (data.txs ?? []).map(mapBlockcypherTx);
      let newCount = 0;
      for (const t of batch) {
        if (!seen.has(t.hash)) {
          seen.add(t.hash);
          collected.push(t);
          newCount++;
        }
      }
      if (batch.length < 50 || newCount === 0) break;
      const lastConfirmedHeight = [...batch].reverse().find((t) => t.blockHeight !== null)?.blockHeight ?? null;
      if (lastConfirmedHeight === null) break;
      before = lastConfirmedHeight + 1;
    }
    const notes: string[] = [];
    if (fbNote) notes.push(fbNote);
    notes.push("交易金额为该笔交易的输出总额（outputs 之和），非单一接收方金额。");
    notes.push("UTXO 交易可有多个输入/输出地址：方向按全部输入/输出判定，列表只显示与被查地址相关的交易。");
    const txs = scanMode ? collected.slice(0, need) : collected.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    // 更多交易：上游总数大于已取回的累计笔数（旧口径用 limit 比较，现改
    // 用累计笔数，扫描/深分页同样适用）。
    const cumulative = scanMode ? txs.length : (page - 1) * PAGE_SIZE + txs.length;
    const result: AddressInfo20 = {
      chain,
      address,
      balance: formatUnits(finalBalance, 8),
      balanceRaw: String(finalBalance),
      symbol,
      txCount: nTx,
      txs,
      tokens: [],
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore: nTx > cumulative,
      source,
      fetchedAt,
      notes: notes.length > 0 ? notes : undefined,
    };
    return attachPrices(chain, result);
  }

  async function getTx(hash: string): Promise<TxInfo20> {
    const fetchedAt = new Date().toISOString();
    const { urls, timeoutMs } = await endpoints();
    const { data: tx } = await fetchJsonFallback<BlockcypherTx>(
      urls,
      `/txs/${encodeURIComponent(hash)}`,
      { chain: chain as never, source, timeoutMs },
    );
    const outputSum = (tx.outputs ?? []).reduce((s, o) => s + (o.value ?? 0), 0);
    return {
      chain,
      hash: tx.hash,
      status: tx.block_height !== undefined ? "confirmed" : "pending",
      blockHeight: tx.block_height ?? null,
      timestamp: tx.confirmed ?? null,
      from: tx.inputs?.[0]?.addresses?.[0] ?? null,
      to: tx.outputs?.[0]?.addresses?.[0] ?? null,
      amount: formatUnits(outputSum, 8),
      amountRaw: String(outputSum),
      fee: tx.fees === undefined ? null : formatUnits(tx.fees, 8),
      feeRaw: tx.fees === undefined ? null : String(tx.fees),
      isTokenTransfer: false,
      tokenSymbol: null,
      source,
      fetchedAt,
      notes: ["金额为该笔交易的输出总额（outputs 之和），非单一接收方金额。"],
    };
  }

  async function getToken(): Promise<never> {
    throw new ChainError(`${symbol} 不支持 Token 合约查询（UTXO 链）。`, {
      code: "NOT_SUPPORTED",
      status: 400,
      source,
    });
  }

  async function getBlock(height: number | string, opts?: ChainFetchOptions): Promise<BlockInfo20> {
    const fetchedAt = new Date().toISOString();
    const { urls, timeoutMs } = await endpoints();
    // BlockCypher 按高度查区块：先取链信息确认高度有效，再按高度取区块。
    // 2026-11-30 第二轮修复：BlockCypher 单源，Workers 出口实测 429；
    // maxAttempts=1（首页预算模式）时不回退，maxAttempts=2 或用户主动
    // 查询时用 Blockchair 兜底（与 BTC 区块回退同一接口形态）。
    try {
      const { data } = await fetchJsonFallback<{ hash: string; height: number; time: string; n_tx: number }>(
        urls,
        `/blocks/${encodeURIComponent(String(height))}`,
        { chain: chain as never, source, timeoutMs, maxAttempts: opts?.maxAttempts },
      );
      return {
        chain,
        height: data.height,
        hash: data.hash,
        timestamp: data.time ?? null,
        txCount: data.n_tx,
        source,
        fetchedAt,
      };
    } catch (firstError) {
      if (opts?.maxAttempts === 1) throw firstError;
      if (firstError instanceof ChainError && (firstError.status === 404 || firstError.status === 400)) {
        throw firstError;
      }
      console.warn(
        `[jb8 chains] ${symbol} 区块查询 BlockCypher 失败：${firstError instanceof Error ? firstError.message : String(firstError)}；尝试 Blockchair。`,
      );
      const d = await fetchBtcBlockFromBlockchair(height, timeoutMs, blockchairCoin);
      return {
        chain,
        height: d.height,
        hash: d.hash,
        timestamp: d.timestamp,
        txCount: d.txCount,
        source: "Blockchair",
        fetchedAt,
        extra: d.extra,
        notes: ["主节点 BlockCypher 不可用，已自动切换到备用数据源 Blockchair。"],
      };
    }
  }

  async function getLatestHeight(opts?: ChainFetchOptions): Promise<number> {
    const { urls, timeoutMs } = await endpoints();
    // 2026-11-25 D 组修正：旧代码顺序尝试——BlockCypher 限流 429 时先耗
    // 掉 8s 超时，Blockchair 还没试就被首页 10s 竞速截断 → 显示“暂无”。
    // 改为两源并行竞速（每路单设 5s 上限），先成功者为准；全败时 1.2s
    // 后重试一次；仍失败才抛 502，不编造高度。
    // maxAttempts=1（首页批量取数）时只竞速一轮、不重试。
    const attemptTimeoutMs = Math.min(timeoutMs, 5000);
    const raceOnce = (): Promise<number> =>
      Promise.any([
        (async () => {
          const { data } = await fetchJsonFallback<{ height: number }>(urls, "", {
            chain: chain as never,
            source,
            timeoutMs: attemptTimeoutMs,
            maxAttempts: opts?.maxAttempts,
          });
          if (typeof data.height === "number") return data.height;
          throw new Error("BlockCypher 未返回区块高度");
        })(),
        (async () => {
          // 2026-12-08 DOGE/LTC 错字段修复：/stats 的 data.blocks 是区块
          // 总数而非链尖高度（DOGE 实测 blocks 比 best_block_height 高约
          // 14.2 万，LTC 高 1），必须读 best_block_height；缺失时按原有
          // 安全行为抛错，不编造高度。
          const stats = await fetchJsonWithTimeout<{ data?: { best_block_height?: number } }>(
            blockchairUrl(`https://api.blockchair.com/${blockchairCoin}/stats`),
            { chain: chain as never, source: "Blockchair", timeoutMs: attemptTimeoutMs },
          );
          const n = stats.data?.best_block_height;
          if (typeof n === "number") return n;
          throw new Error("Blockchair 未返回区块高度");
        })(),
      ]);
    try {
      return await raceOnce();
    } catch (firstError) {
      if (opts?.maxAttempts === 1) {
        throw new ChainError("上游未返回最新区块高度（BlockCypher 与 Blockchair 均失败）", {
          code: "UPSTREAM_ERROR",
          status: 502,
          source,
        });
      }
      console.warn(
        `[jb8 chains] ${symbol} 最新高度双源均失败（首次）：${firstError instanceof Error ? firstError.message : String(firstError)}；1.2s 后重试一次。`,
      );
      await new Promise((resolve) => setTimeout(resolve, 1200));
      try {
        return await raceOnce();
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.warn(`[jb8 chains] ${symbol} 最新高度重试仍失败：${msg}。`);
        throw new ChainError("上游未返回最新区块高度（BlockCypher 与 Blockchair 均失败）", {
          code: "UPSTREAM_ERROR",
          status: 502,
          source,
        });
      }
    }
  }

  return { chain, source, getAddress, getTx, getToken, getBlock, getLatestHeight };
}

/* ------------------------------------------------------------------ */
/* DOGE 备用数据源：dogechain.info（免 Key）                            */
/* ------------------------------------------------------------------ */

/**
 * dogechain.info 适配器（DOGE 的 BlockCypher 兜底，2026-12-02 实测）：
 * - 余额 /api/v1/address/balance/{addr}：200，
 *   {"balance":"130071.56629019","confirmed":...,"success":1}，与 BlockCypher
 *   余额逐字一致。
 * - 交易列表 /api/v1/address/transactions/{addr}/{offset}：200，每页 10 笔，
 *   offset 步进 10；条目只有 block/hash/time/value，无对手方地址（from/to
 *   置 null 并附注），无交易总数（txCount 为 null）。
 * - 交易详情 /api/v1/transaction/{hash} 实测 404；区块详情未验证——
 *   getTx/getBlock 明确抛 NOT_SUPPORTED，由复合适配器回落到主源错误，
 *   绝不编造。最新高度走 Blockchair stats（与 BlockCypher 适配器同源）。
 */
const DOGECHAIN_API = "https://dogechain.info/api/v1";

interface DogechainBalance {
  balance?: string;
  success?: number;
}

interface DogechainTx {
  block?: number;
  hash?: string;
  time?: number;
  value?: string;
}

/** DOGE 字符串金额 → 聪（sats，8 位精度），非法返回 null。 */
function dogeToSats(value: string | undefined): bigint | null {
  if (value === undefined) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return BigInt(Math.round(n * 100_000_000));
}

function mapDogechainTx(t: DogechainTx): TxSummary {
  const sats = dogeToSats(t.value);
  return {
    hash: t.hash ?? "",
    blockHeight: typeof t.block === "number" ? t.block : null,
    timestamp: toIso(t.time),
    from: null,
    to: null,
    amount: sats === null ? null : formatUnits(sats, 8),
    amountRaw: sats === null ? null : sats.toString(),
    fee: null,
    status: typeof t.block === "number" ? "confirmed" : "pending",
    isTokenTransfer: false,
    tokenSymbol: null,
  };
}

export function createDogechainAdapter(): ChainAdapter20 {
  const chain = "dogecoin" as const;
  const source = "dogechain.info";

  async function getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    const { timeoutMs } = await resolveEndpoints(chain);
    const httpOpts = { chain: chain as never, source, timeoutMs };
    const page = Math.max(1, opts?.page ?? 1);
    const scanMode = (opts?.pages ?? 0) > 0;
    const want = (scanMode ? (opts?.pages ?? 0) : page) * 10;
    // 多取一页作 hasMore 探针（dogechain 无总数，探针是唯一判定）。
    const offsets = Array.from({ length: Math.ceil(want / 10) + 1 }, (_, i) => i * 10);
    const [balanceRes, ...txPages] = await Promise.all([
      fetchJsonWithTimeout<DogechainBalance>(
        `${DOGECHAIN_API}/address/balance/${encodeURIComponent(address)}`,
        httpOpts,
      ),
      ...offsets.map((off) =>
        fetchJsonWithTimeout<{ transactions?: DogechainTx[] }>(
          `${DOGECHAIN_API}/address/transactions/${encodeURIComponent(address)}/${off}`,
          httpOpts,
        ).catch(() => ({ transactions: [] as DogechainTx[] })),
      ),
    ]);
    const balanceSats = dogeToSats(balanceRes.balance);
    if (balanceRes.success !== 1 || balanceSats === null) {
      throw new ChainError("dogechain 未返回该 DOGE 地址余额", {
        code: "UPSTREAM_ERROR",
        status: 502,
        source,
      });
    }
    const all = txPages.flatMap((p) => (p.transactions ?? []).map(mapDogechainTx));
    const txs = scanMode
      ? all.slice(0, want)
      : all.slice((page - 1) * 10, page * 10);
    const txHasMore = all.length > want;
    const base: AddressInfo20 = {
      chain,
      address,
      balance: formatUnits(balanceSats, 8),
      balanceRaw: balanceSats.toString(),
      symbol: "DOGE",
      txCount: null,
      txs,
      tokens: [],
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore,
      source,
      fetchedAt,
      notes: [
        "主源 BlockCypher 不可用，已自动切换到备用数据源 dogechain.info。",
        "交易对手方未由 dogechain 返回，仅展示金额与区块。",
        "交易总数未由 dogechain 返回，暂不可用。",
      ],
    };
    return attachPrices(chain, base);
  }

  async function getTx(hash: string): Promise<TxInfo20> {
    throw new ChainError(`dogechain 未提供交易详情接口：${hash}`, {
      code: "NOT_SUPPORTED",
      status: 400,
      source,
    });
  }

  async function getToken(): Promise<never> {
    throw new ChainError("DOGE 不支持 Token 合约查询（UTXO 链）。", {
      code: "NOT_SUPPORTED",
      status: 400,
      source,
    });
  }

  async function getBlock(height: number | string): Promise<BlockInfo20> {
    throw new ChainError(`dogechain 未提供区块详情接口：${height}`, {
      code: "NOT_SUPPORTED",
      status: 400,
      source,
    });
  }

  async function getLatestHeight(): Promise<number> {
    const { timeoutMs } = await resolveEndpoints(chain);
    // 2026-12-08 DOGE 错字段修复：同竞速腿，/stats 的 data.blocks 不是链尖
    // 高度（实测比 best_block_height 高约 14.2 万），改读 best_block_height；
    // 缺失时按原有安全行为抛错，不编造高度。
    const stats = await fetchJsonWithTimeout<{ data?: { best_block_height?: number } }>(
      blockchairUrl("https://api.blockchair.com/dogecoin/stats"),
      { chain: chain as never, source: "Blockchair", timeoutMs },
    );
    const n = stats.data?.best_block_height;
    if (typeof n !== "number") {
      throw new ChainError("上游未返回最新区块高度", {
        code: "UPSTREAM_ERROR",
        status: 502,
        source: "Blockchair",
      });
    }
    return n;
  }

  return { chain, source, getAddress, getTx, getToken, getBlock, getLatestHeight };
}

/**
 * 主备复合适配器：主源失败时试备用源；备用源也失败时：
 * - 备用源明确 NOT_SUPPORTED（该方法无兜底）→ 抛主源错误（不掩盖真实失败原因）；
 * - 否则抛备用源错误（最后一次尝试的结果）。
 * getToken 直接走主源（UTXO 链两源均不支持）。
 */
function createFallbackAdapter(primary: ChainAdapter20, fallback: ChainAdapter20): ChainAdapter20 {
  async function withFallback<T>(runPrimary: () => Promise<T>, runFallback: () => Promise<T>): Promise<T> {
    try {
      return await runPrimary();
    } catch (primaryError) {
      try {
        return await runFallback();
      } catch (fallbackError) {
        if (fallbackError instanceof ChainError && fallbackError.code === "NOT_SUPPORTED") {
          throw primaryError;
        }
        throw fallbackError;
      }
    }
  }
  return {
    chain: primary.chain,
    source: `${primary.source} + ${fallback.source}（备用）`,
    getAddress: (address, opts) =>
      withFallback(() => primary.getAddress(address, opts), () => fallback.getAddress(address, opts)),
    getTx: (hash) => withFallback(() => primary.getTx(hash), () => fallback.getTx(hash)),
    getToken: (address) => primary.getToken(address),
    getBlock: (height, opts) =>
      withFallback(() => primary.getBlock(height, opts), () => fallback.getBlock(height, opts)),
    getLatestHeight: (opts) =>
      withFallback(() => primary.getLatestHeight(opts), () => fallback.getLatestHeight(opts)),
  };
}

/** LTC：Litecoinspace 首选 + BlockCypher 兜底（2026-12-02 实测 BlockCypher LTC 200）。 */
export function createLitecoinAdapter(): ChainAdapter20 {
  const primary = createMempoolAdapter("litecoin", "Litecoinspace", "LTC");
  const fallback = createBlockcypherAdapter("litecoin", "BlockCypher", "LTC", [
    "https://api.blockcypher.com/v1/ltc/main",
  ]);
  return createFallbackAdapter(primary, fallback);
}

/** DOGE：BlockCypher 首选 + dogechain.info 兜底（余额/列表实测 200，详情 404 不接）。 */
export function createDogecoinAdapter(): ChainAdapter20 {
  const primary = createBlockcypherAdapter("dogecoin", "BlockCypher", "DOGE");
  const fallback = createDogechainAdapter();
  return createFallbackAdapter(primary, fallback);
}

export type { BlockcypherBalance };
