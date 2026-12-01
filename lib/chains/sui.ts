/**
 * Sui 适配器 — 数据源：Sui GraphQL（https://graphql.mainnet.sui.io/graphql）。
 *
 * 背景：Sui 公开全节点的 JSON-RPC 已下线（2026-11-25 实测返回
 * "Method not found…migrate to gRPC or GraphQL"），故改用 GraphQL。
 * 实测可用的字段：address.balance(coinType) / address.balances(first) /
 * address.transactions(first) / transactionBlock(digest) / checkpoint(sequenceNumber)。
 * 交易金额：Sui 交易可含多对象操作，GraphQL 未直接返回转账金额，
 * 故交易列表/详情的 amount 为 null 并注明，不编造。
 */
import { resolveEndpoints } from "./config";
import { fetchJsonWithTimeout, formatUnits } from "../blockchain/http";
import { attachPrices } from "./common";
import {
  ChainError,
  type AddressInfo20,
  type BlockInfo20,
  type ChainAdapter20,
  type TokenBalance,
  type TokenInfo20,
  type TxInfo20,
  type TxSummary,
} from "./types";

const SOURCE = "Sui GraphQL";

interface GqlBalance {
  coinType: { repr: string };
  totalBalance: string;
}

interface GqlTxNode {
  digest: string;
  sender?: { address: string };
  effects?: { status: string; timestamp?: string };
}

interface GqlTxPage {
  pageInfo?: { hasNextPage?: boolean; endCursor?: string | null };
  nodes: GqlTxNode[];
}

interface GqlAddressResponse {
  data?: {
    address?: {
      balance?: GqlBalance | null;
      balances?: { nodes: GqlBalance[] };
      transactions?: GqlTxPage;
    } | null;
  };
  errors?: { message: string }[];
}

interface GqlTxListResponse {
  data?: {
    address?: {
      transactions?: GqlTxPage;
    } | null;
  };
  errors?: { message: string }[];
}

interface GqlTxResponse {
  data?: {
    transactionBlock?: {
      digest: string;
      sender?: { address: string };
      effects?: { status: string; timestamp?: string; gasUsed?: { totalGasCost?: string } };
    } | null;
  };
  errors?: { message: string }[];
}

interface GqlCheckpointResponse {
  data?: {
    checkpoint?: {
      sequenceNumber: number;
      digest: string;
      timestamp: string;
      // B4（2026-12-01 探针）：TransactionConnection 没有 totalCount 字段；
      // 取 transactions(first: 50) 的 edges 计数，hasNextPage=false 时即总数。
      transactions?: {
        edges: { node: { digest: string } }[];
        pageInfo?: { hasNextPage?: boolean };
      };
    } | null;
  };
  errors?: { message: string }[];
}

async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const { urls, timeoutMs } = await resolveEndpoints("sui");
  return fetchJsonWithTimeout<T>(urls[0], {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
    chain: "sui" as never,
    source: SOURCE,
    timeoutMs,
  });
}

function shortCoinType(repr: string): { symbol: string; name: string | null } {
  const parts = repr.split("::");
  const last = parts[parts.length - 1] ?? repr;
  return { symbol: last.length > 12 ? `${last.slice(0, 8)}…` : last, name: null };
}

function mapSuiTx(t: GqlTxNode): TxSummary {
  return {
    hash: t.digest,
    blockHeight: null,
    timestamp: t.effects?.timestamp ?? null,
    from: t.sender?.address ?? null,
    to: null,
    amount: null,
    amountRaw: null,
    fee: null,
    status: t.effects?.status === "Success" ? "confirmed" : t.effects?.status === "Failure" ? "failed" : "unknown",
    isTokenTransfer: false,
    tokenSymbol: null,
  };
}

export const suiAdapter: ChainAdapter20 = {
  chain: "sui",
  source: SOURCE,
  async getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    const page = Math.max(1, opts?.page ?? 1);
    const scanPages = opts?.pages ?? 0;
    const scanMode = scanPages > 0;
    const targetPages = scanMode ? scanPages : page;
    const query = `
      query($a: SuiAddress!) {
        address(address: $a) {
          balance(coinType: "0x2::sui::SUI") { totalBalance }
          balances(first: 10) { nodes { coinType { repr } totalBalance } }
          transactions(first: 10) { pageInfo { hasNextPage endCursor } nodes { digest sender { address } effects { status timestamp } } }
        }
      }`;
    const res = await gql<GqlAddressResponse>(query, { a: address });
    if (res.errors?.length) {
      throw new ChainError(`Sui 查询失败：${res.errors[0].message}`, {
        code: "UPSTREAM_ERROR",
        status: 502,
        source: SOURCE,
      });
    }
    const addr = res.data?.address;
    if (!addr) {
      throw new ChainError(`未找到该 Sui 地址：${address}`, { code: "NOT_FOUND", status: 404, source: SOURCE });
    }
    const suiRaw = addr.balance?.totalBalance ?? "0";
    const balances = (addr.balances?.nodes ?? []).filter(
      (b) => b.coinType.repr !== "0x0000000000000000000000000000000000000000000000000000000000000002::sui::SUI",
    );
    const tokens: TokenBalance[] = balances
      .filter((b) => b.totalBalance !== "0")
      .map((b) => {
        const { symbol } = shortCoinType(b.coinType.repr);
        return {
          contractAddress: b.coinType.repr,
          name: null,
          symbol,
          decimals: null,
          balance: b.totalBalance,
          balanceRaw: b.totalBalance,
          standard: "Coin",
          priceUsd: null,
          valueUsd: null,
          share: null,
          coingeckoId: null,
        } satisfies TokenBalance;
      });
    // P2-B：address.transactions 为 Relay 连接（first/after + pageInfo），
    // 无状态翻页时按 endCursor 逐页走到目标页；hasNextPage 即 txHasMore。
    // 总数上游不提供，txCount 恒为 null（未知），不编造。
    let txs: TxSummary[] = (addr.transactions?.nodes ?? []).map(mapSuiTx);
    let txHasMore = addr.transactions?.pageInfo?.hasNextPage ?? false;
    const cursor = addr.transactions?.pageInfo?.endCursor ?? null;
    if (targetPages > 1) {
      const collected: TxSummary[] = [...txs];
      let lastHasMore = txHasMore;
      let lastCursor = cursor;
      for (let p = 2; p <= targetPages; p++) {
        if (!lastHasMore || !lastCursor) {
          // 上游已证明无更多：目标页为空（非扫描模式），扫描模式则只返回已收集部分。
          if (!scanMode) txs = [];
          break;
        }
        const pageRes = await gql<GqlTxListResponse>(
          `query($a: SuiAddress!, $after: String) {
            address(address: $a) {
              transactions(first: 10, after: $after) { pageInfo { hasNextPage endCursor } nodes { digest sender { address } effects { status timestamp } } }
            }
          }`,
          { a: address, after: lastCursor },
        );
        if (pageRes.errors?.length) {
          throw new ChainError(`Sui 查询失败：${pageRes.errors[0].message}`, {
            code: "UPSTREAM_ERROR",
            status: 502,
            source: SOURCE,
          });
        }
        const conn = pageRes.data?.address?.transactions;
        const nodes = (conn?.nodes ?? []).map(mapSuiTx);
        collected.push(...nodes);
        lastHasMore = conn?.pageInfo?.hasNextPage ?? false;
        lastCursor = conn?.pageInfo?.endCursor ?? null;
        if (p === targetPages) {
          txHasMore = lastHasMore;
          txs = scanMode ? collected : nodes;
        }
      }
      if (scanMode) txs = collected.slice(0, scanPages * 10);
    }
    const notes = [
      "Sui 交易可含多对象操作，GraphQL 未直接返回转账金额与接收方，故交易列表不展示金额。",
    ];
    if (tokens.length > 0) {
      notes.push("代币余额只显示币种类型（Coin Type），未展示精度与估值（元数据需另查）。");
    }
    const base: AddressInfo20 = {
      chain: "sui",
      address,
      balance: formatUnits(suiRaw, 9),
      balanceRaw: suiRaw,
      symbol: "SUI",
      txCount: null,
      txs,
      tokens,
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore,
      source: SOURCE,
      fetchedAt,
      notes,
    };
    return attachPrices("sui", base);
  },

  async getTx(digest: string): Promise<TxInfo20> {
    const fetchedAt = new Date().toISOString();
    const query = `
      query($d: TransactionDigest!) {
        transactionBlock(digest: $d) {
          digest sender { address }
          effects { status timestamp gasUsed { totalGasCost } }
        }
      }`;
    const res = await gql<GqlTxResponse>(query, { d: digest });
    if (res.errors?.length) {
      throw new ChainError(`Sui 查询失败：${res.errors[0].message}`, {
        code: "UPSTREAM_ERROR",
        status: 502,
        source: SOURCE,
      });
    }
    const tx = res.data?.transactionBlock;
    if (!tx) {
      throw new ChainError(`未找到该 Sui 交易：${digest}`, { code: "NOT_FOUND", status: 404, source: SOURCE });
    }
    const gas = tx.effects?.gasUsed?.totalGasCost;
    return {
      chain: "sui",
      hash: tx.digest,
      status: tx.effects?.status === "Success" ? "confirmed" : tx.effects?.status === "Failure" ? "failed" : "unknown",
      blockHeight: null,
      timestamp: tx.effects?.timestamp ?? null,
      from: tx.sender?.address ?? null,
      to: null,
      amount: null,
      amountRaw: null,
      fee: gas === undefined ? null : formatUnits(gas, 9),
      feeRaw: gas ?? null,
      isTokenTransfer: false,
      tokenSymbol: null,
      source: SOURCE,
      fetchedAt,
      notes: ["Sui 交易可含多对象操作，GraphQL 未直接返回转账金额与接收方，故金额为空。"],
    };
  },

  async getToken(): Promise<never> {
    throw new ChainError(
      "Sui 代币详情请在地址页查看 balances 列表；Coin 元数据（精度/符号）暂不可用。",
      { code: "NOT_SUPPORTED", status: 400, source: SOURCE },
    );
  },

  async getBlock(height: number | string): Promise<BlockInfo20> {
    const fetchedAt = new Date().toISOString();
    // B4（2026-12-01 探针，证据 b4-checkpoint-first50.json 等）：
    // Checkpoint 上的字段是 `transactions`（不是 transactionBlocks），
    // `first` 上限 50（100 会被 GraphQL 拒绝），且无 totalCount 字段。
    // 当 hasNextPage=false 时 edges.length 即该检查点交易总数（实测 39–44 笔）；
    // hasNextPage=true（>50 笔）时绝不把 50 当总数，txCount 保持 null、不提供。
    const query = `
      query($seq: UInt53!) {
        checkpoint(sequenceNumber: $seq) {
          sequenceNumber digest timestamp
          transactions(first: 50) { edges { node { digest } } pageInfo { hasNextPage } }
        }
      }`;
    const res = await gql<GqlCheckpointResponse>(query, { seq: Number(height) });
    const cp = res.data?.checkpoint;
    if (!cp) {
      throw new ChainError(`未找到该 Sui 检查点：${height}`, { code: "NOT_FOUND", status: 404, source: SOURCE });
    }
    const edges = cp.transactions?.edges ?? [];
    const hasNextPage = cp.transactions?.pageInfo?.hasNextPage ?? false;
    return {
      chain: "sui",
      height: cp.sequenceNumber,
      hash: cp.digest,
      timestamp: cp.timestamp ?? null,
      txCount: hasNextPage ? null : edges.length,
      source: SOURCE,
      fetchedAt,
      notes: hasNextPage
        ? ["Sui 以检查点（checkpoint）作为区块单位。该检查点交易超过 50 笔，交易总数暂不提供。"]
        : ["Sui 以检查点（checkpoint）作为区块单位。"],
    };
  },

  async getLatestHeight(): Promise<number> {
    const query = `query { checkpoint { sequenceNumber } }`;
    const res = await gql<GqlCheckpointResponse>(query, {});
    const n = res.data?.checkpoint?.sequenceNumber;
    if (typeof n !== "number") {
      throw new ChainError("上游未返回最新检查点", { code: "UPSTREAM_ERROR", status: 502, source: SOURCE });
    }
    return n;
  },
};

export type { TokenInfo20 };
