/**
 * Cosmos Hub 适配器 — 数据源：Cosmos LCD（REST）。
 *
 * 实测（2026-11-25）：余额接口与区块/交易按哈希接口可用；交易列表查询
 * （/cosmos/tx/v1beta1/txs?events=...）在 publicnode 与 cosmos.directory
 * 两个节点上均返回 500 "query cannot be empty"。P2-B 改用 SDK 0.50+ 的
 * `query=message.sender='…'` 形式（events 参数 0.47 后已废弃），失败时
 * 回退 legacy `events=` 形式；两者都失败才列为不支持。
 * B6（2026-12-01 探针）：接收方不用 `message.recipient`（对几分钟前刚
 * 确认的收款也返回 0），改用 `transfer.recipient`（精确召回）；分页用
 * SDK 0.50 的 `limit`/`page` 参数（`pagination.limit` 被节点忽略），
 * `order_by=ORDER_BY_DESC` 取最新在前；总数取顶层 `total`。两路合并按
 * 哈希去重，合并总数无法准确统计时为 null，不编造；`message.action`
 * 查询会超时/HTTP 500，勿用。
 */
import { resolveEndpoints } from "./config";
import { fetchJsonFallback, formatUnits } from "../blockchain/http";
import { attachPrices, fallbackNote } from "./common";
import {
  ChainError,
  type AddressInfo20,
  type BlockInfo20,
  type ChainAdapter20,
  type ChainFetchOptions,
  type TokenBalance,
  type TokenInfo20,
  type TxInfo20,
  type TxSummary,
} from "./types";

const SOURCE = "Cosmos LCD";

interface BankBalances {
  balances: { denom: string; amount: string }[];
}

interface TendermintBlock {
  block_id: { hash: string };
  block: {
    header: { height: string; time: string };
    data: { txs: unknown[] | null };
  };
}

interface CosmosTxResponse {
  tx_response?: {
    txhash: string;
    height: string;
    timestamp?: string;
    code?: number;
    gas_used?: string;
    tx?: {
      body?: {
        messages?: {
          "@type"?: string;
          from_address?: string;
          to_address?: string;
          amount?: { denom: string; amount: string }[];
        }[];
      };
      auth_info?: {
        fee?: { amount?: { denom: string; amount: string }[] };
      };
    };
  };
}

interface CosmosTxBody {
  messages?: {
    "@type"?: string;
    from_address?: string;
    to_address?: string;
    amount?: { denom: string; amount: string }[];
  }[];
}

interface CosmosTxAuthInfo {
  fee?: { amount?: { denom: string; amount: string }[] };
}

interface CosmosTxListItem {
  txhash: string;
  height: string;
  timestamp?: string;
  code?: number;
  gas_used?: string;
  tx?: {
    body?: CosmosTxBody;
    auth_info?: CosmosTxAuthInfo;
  };
}

interface CosmosTxListResponse {
  tx_responses?: CosmosTxListItem[];
  // B6：GetTxsEventResponse 的总数在顶层 `total`（探针实测 pagination 为 null）。
  total?: string;
  pagination?: { next_key?: string | null; total?: string };
}

async function lcdGet<T>(path: string, options?: { maxAttempts?: number }): Promise<{ data: T; tried: number; base: string }> {
  const { urls, timeoutMs } = await resolveEndpoints("cosmos");
  return fetchJsonFallback<T>(urls, path, { chain: "cosmos" as never, source: SOURCE, timeoutMs, maxAttempts: options?.maxAttempts });
}

function denomToToken(denom: string, amount: string): TokenBalance {
  if (denom === "uatom") {
    return {
      contractAddress: null,
      name: "Cosmos Hub Atom",
      symbol: "ATOM",
      decimals: 6,
      balance: formatUnits(amount, 6),
      balanceRaw: amount,
      standard: "Bank",
      priceUsd: null,
      valueUsd: null,
      share: null,
      coingeckoId: "cosmos",
    };
  }
  return {
    contractAddress: null,
    name: null,
    symbol: denom.length > 20 ? `${denom.slice(0, 12)}…` : denom,
    decimals: null,
    balance: amount,
    balanceRaw: amount,
    standard: "Bank",
    priceUsd: null,
    valueUsd: null,
    share: null,
    coingeckoId: null,
  };
}

export const cosmosAdapter: ChainAdapter20 = {
  chain: "cosmos",
  source: SOURCE,
  async getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    const { data, base, tried } = await lcdGet<BankBalances>(
      `/cosmos/bank/v1beta1/balances/${encodeURIComponent(address)}`,
    );
    const balances = data.balances ?? [];
    const atom = balances.find((b) => b.denom === "uatom");
    const atomRaw = atom ? BigInt(atom.amount) : BigInt(0);
    const others = balances.filter((b) => b.denom !== "uatom");
    const tokens: TokenBalance[] = others.slice(0, 20).map((b) => denomToToken(b.denom, b.amount));
    const notes: string[] = [];
    const fb = fallbackNote(tried, base);
    if (fb) notes.push(fb);
    // P2-B：LCD GetTxsEvent 真实分页。Cosmos Hub 现为 SDK 0.50+，优先用
    // `query=message.sender='…'`（events 参数 0.47 后已废弃，2025 年实测
    // 在两个节点上 500）；query 失败时回退 legacy `events=` 形式；两者
    // 都失败才标 notSupported。
    // B6（2026-12-01 探针）：接收方再查 `transfer.recipient`（`message.recipient`
    // 对银行收款召回为 0，不可用），与发送方合并按哈希去重、按高度降序；
    // 接收方分页用 SDK 0.50 的 `limit`/`page`（`pagination.limit` 被节点
    // 忽略）与 `order_by=ORDER_BY_DESC`；总数取顶层 `total`（回退
    // pagination.total），两路总数无法直接相加，拿不到准确总数时为 null。
    let txs: TxSummary[] = [];
    let txCount: number | null = null;
    let txHasMore = false;
    let txListOk = false;
    {
      const page = Math.max(1, opts?.page ?? 1);
      const scanPages = opts?.pages ?? 0;
      const scanMode = scanPages > 0;
      const limit = scanMode ? scanPages * 10 + 1 : 11;
      const offset = scanMode ? 0 : (page - 1) * 10;
      const want = scanMode ? scanPages * 10 : 10;
      const recipientPage = scanMode ? 1 : page;
      const mapRow = (r: CosmosTxListItem): TxSummary => {
        const msg = r.tx?.body?.messages?.find((m) => m["@type"] === "/cosmos.bank.v1beta1.MsgSend");
        const amountEntry = msg?.amount?.[0];
        const feeEntry = r.tx?.auth_info?.fee?.amount?.[0];
        return {
          hash: r.txhash,
          blockHeight: Number.parseInt(r.height, 10),
          timestamp: r.timestamp ?? null,
          from: msg?.from_address ?? null,
          to: msg?.to_address ?? null,
          amount:
            amountEntry && amountEntry.denom === "uatom"
              ? formatUnits(amountEntry.amount, 6)
              : (amountEntry?.amount ?? null),
          amountRaw: amountEntry?.amount ?? null,
          fee:
            feeEntry && feeEntry.denom === "uatom"
              ? formatUnits(feeEntry.amount, 6)
              : (feeEntry?.amount ?? null),
          status: r.code === 0 ? "confirmed" : "failed",
          isTokenTransfer: false,
          tokenSymbol: amountEntry?.denom === "uatom" ? "ATOM" : (amountEntry?.denom ?? null),
        } satisfies TxSummary;
      };
      // 顶层 `total` 优先（探针实测），回退 pagination.total（旧 mock/旧节点）。
      const totalOf = (list: CosmosTxListResponse): number | null => {
        const raw = list.total ?? list.pagination?.total;
        const n = raw !== undefined ? Number.parseInt(raw, 10) : Number.NaN;
        return Number.isFinite(n) ? n : null;
      };
      const fetchList = async (useQuery: boolean): Promise<CosmosTxListResponse> => {
        const eventParam = useQuery
          ? `query=${encodeURIComponent(`message.sender='${address}'`)}`
          : `events=${encodeURIComponent(`message.sender='${address}'`)}`;
        const path =
          `/cosmos/tx/v1beta1/txs?${eventParam}` +
          `&pagination.limit=${limit}&pagination.offset=${offset}` +
          `&pagination.count_total=true&order_by=2`;
        const { data } = await lcdGet<CosmosTxListResponse>(path);
        return data;
      };
      const fetchRecipientList = async (useQuery: boolean): Promise<CosmosTxListResponse> => {
        const eventParam = useQuery
          ? `query=${encodeURIComponent(`transfer.recipient='${address}'`)}`
          : `events=${encodeURIComponent(`transfer.recipient='${address}'`)}`;
        const path =
          `/cosmos/tx/v1beta1/txs?${eventParam}` +
          `&limit=${limit}&page=${recipientPage}` +
          `&order_by=ORDER_BY_DESC`;
        const { data } = await lcdGet<CosmosTxListResponse>(path);
        return data;
      };
      try {
        let list: CosmosTxListResponse;
        try {
          list = await fetchList(true);
        } catch {
          list = await fetchList(false);
        }
        const senderRows = (list.tx_responses ?? []).map(mapRow);
        const senderTotal = totalOf(list);
        const senderHasMore =
          senderRows.length > want || (senderTotal !== null && offset + want < senderTotal);
        txListOk = true;
        // B6：接收方一路。失败时不影响发送方展示，仅注记，总数仍为发送方总数。
        try {
          let rlist: CosmosTxListResponse;
          try {
            rlist = await fetchRecipientList(true);
          } catch {
            rlist = await fetchRecipientList(false);
          }
          const recipientRows = (rlist.tx_responses ?? []).map(mapRow);
          const recipientTotal = totalOf(rlist);
          const recipientHasMore =
            recipientRows.length > want ||
            (recipientTotal !== null && (recipientPage - 1) * want + want < recipientTotal);
          const merged = [...senderRows];
          const seen = new Set(senderRows.map((r) => r.hash));
          for (const r of recipientRows) {
            if (!seen.has(r.hash)) {
              seen.add(r.hash);
              merged.push(r);
            }
          }
          // 两路均为最新在前；合并后按高度降序（同高度按时间降序）再截取本页。
          merged.sort(
            (a, b) =>
              (b.blockHeight ?? 0) - (a.blockHeight ?? 0) ||
              String(b.timestamp ?? "").localeCompare(String(a.timestamp ?? "")),
          );
          txs = merged.slice(0, want);
          txHasMore = merged.length > want || senderHasMore || recipientHasMore;
          // 合并总数：只有一路为 0 时另一路总数即合并总数；两路都非 0 时
          // 重叠未知，无法准确统计，保持 null，不编造。
          if (recipientTotal === 0) txCount = senderTotal;
          else if (senderTotal === 0) txCount = recipientTotal;
          else txCount = null;
          notes.push(
            "交易列表覆盖发送方（message.sender）与接收方（transfer.recipient）交易，按哈希去重；发送与接收两路总数无法直接相加，合并后总数未知时不展示。",
          );
        } catch {
          txs = senderRows.slice(0, want);
          txHasMore = senderHasMore;
          txCount = senderTotal;
          notes.push("接收方（transfer.recipient）交易查询暂不可用，仅展示发送方交易。");
        }
      } catch {
        notes.push(
          "公开 LCD 的交易列表查询暂不可用（上游返回错误），仅展示余额与代币余额；交易请按哈希单独查询。",
        );
      }
    }
    if (others.length > 20) notes.push(`代币余额仅展示前 20 种，共 ${others.length} 种。`);
    const baseInfo: AddressInfo20 = {
      chain: "cosmos",
      address,
      balance: formatUnits(atomRaw, 6),
      balanceRaw: atomRaw.toString(),
      symbol: "ATOM",
      txCount,
      txs,
      tokens,
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore,
      source: SOURCE,
      fetchedAt,
      notSupported: txListOk ? undefined : ["tx-list"],
      notes,
    };
    return attachPrices("cosmos", baseInfo);
  },

  async getTx(hash: string): Promise<TxInfo20> {
    const fetchedAt = new Date().toISOString();
    const { data } = await lcdGet<CosmosTxResponse>(
      `/cosmos/tx/v1beta1/txs/${encodeURIComponent(hash)}`,
    );
    const r = data.tx_response;
    if (!r) {
      throw new ChainError(`未找到该交易：${hash}`, { code: "NOT_FOUND", status: 404, source: SOURCE });
    }
    const msg = r.tx?.body?.messages?.find((m) => m["@type"] === "/cosmos.bank.v1beta1.MsgSend");
    const amountEntry = msg?.amount?.[0];
    const feeEntry = r.tx?.auth_info?.fee?.amount?.[0];
    return {
      chain: "cosmos",
      hash: r.txhash,
      status: r.code === 0 ? "confirmed" : "failed",
      blockHeight: Number.parseInt(r.height, 10),
      timestamp: r.timestamp ?? null,
      from: msg?.from_address ?? null,
      to: msg?.to_address ?? null,
      amount:
        amountEntry && amountEntry.denom === "uatom"
          ? formatUnits(amountEntry.amount, 6)
          : (amountEntry?.amount ?? null),
      amountRaw: amountEntry?.amount ?? null,
      fee:
        feeEntry && feeEntry.denom === "uatom"
          ? formatUnits(feeEntry.amount, 6)
          : (feeEntry?.amount ?? null),
      feeRaw: feeEntry?.amount ?? null,
      isTokenTransfer: false,
      tokenSymbol: amountEntry?.denom === "uatom" ? "ATOM" : (amountEntry?.denom ?? null),
      source: SOURCE,
      fetchedAt,
      notes: msg ? undefined : ["该交易不是银行转账（MsgSend），金额未解析。"],
    };
  },

  async getToken(): Promise<never> {
    throw new ChainError(
      "Cosmos 代币详情请直接在地址页查看银行余额列表；IBC 币种无独立合约地址可查。",
      { code: "NOT_SUPPORTED", status: 400, source: SOURCE },
    );
  },

  async getBlock(height: number | string, opts?: ChainFetchOptions): Promise<BlockInfo20> {
    const fetchedAt = new Date().toISOString();
    const { data } = await lcdGet<TendermintBlock>(
      `/cosmos/base/tendermint/v1beta1/blocks/${encodeURIComponent(String(height))}`,
      opts,
    );
    return {
      chain: "cosmos",
      height: Number.parseInt(data.block.header.height, 10),
      hash: data.block_id.hash,
      timestamp: data.block.header.time ?? null,
      txCount: data.block.data.txs?.length ?? 0,
      source: SOURCE,
      fetchedAt,
    };
  },

  async getLatestHeight(opts?: ChainFetchOptions): Promise<number> {
    const { data } = await lcdGet<TendermintBlock>("/cosmos/base/tendermint/v1beta1/blocks/latest", opts);
    return Number.parseInt(data.block.header.height, 10);
  },
};

export type { TokenInfo20 };
