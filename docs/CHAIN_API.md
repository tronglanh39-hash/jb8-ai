# JB8.ai 多链浏览器 — 五链 API 配置说明

依据：需求文档第七节（多链区块链浏览器）。本浏览器只做用户主动查询；
**明确禁止钱包地址监控、余额变化提醒、交易监听、Webhook 与监控后台**，
代码中不存在上述功能的入口、定时任务或订阅逻辑。

## 1. 五链数据源一览

| 链 | 数据源 | 公开端点（按尝试顺序） | 密钥 | 代码位置 |
| --- | --- | --- | --- | --- |
| BTC | Blockstream Esplora | `https://blockstream.info/api` | 不需要 | `lib/blockchain/btc.ts` |
| ETH | 公开 JSON-RPC | `https://ethereum.publicnode.com` → `https://rpc.ankr.com/eth` | 不需要；Etherscan V2 补充需 key | `lib/blockchain/eth.ts` + `lib/blockchain/evm.ts` |
| TRON | TronGrid V1 | `https://api.trongrid.io` → `https://api.tronscan.org` | 可选 `TRONGRID_API_KEY` | `lib/blockchain/tron.ts` |
| BSC | 公开 JSON-RPC | `https://bsc-dataseed.binance.org` → `https://bsc.publicnode.com` | 不需要；BscScan（Etherscan V2）补充需 key | `lib/blockchain/bsc.ts` + `lib/blockchain/evm.ts` |
| Solana | Solana JSON-RPC | `https://solana.publicnode.com` → `https://rpc.ankr.com/solana` → `https://api.mainnet-beta.solana.com` | 不需要 | `lib/blockchain/solana.ts` |

统一入口：`lib/blockchain/index.ts` 的 `getChainAdapter(chainId)` / `queryChain(chainId, type, value)`；
HTTP API：`GET /api/blockchain?chain=…&query=…&type=…`；链列表：`GET /api/blockchain/chains`
（返回每链的 `rpcEndpoints` 尝试顺序、`status`、`configSource`，以及 key 是否配置的布尔值）。

## 1.1 RPC 配置来源（D1 优先）

- 有 D1 绑定时，各链的 RPC 列表、超时、缓存 TTL、状态一律读 D1
  `browser_chains`（`rpc_urls` JSON、`timeout_ms`、`cache_ttl_s`、`status`），
  由后台 `GET /api/admin/chains` 查看、`PATCH /api/admin/chains/[chain]` 修改
  （权限 `chains`，写操作记审计）。配置在服务端内存缓存 60 秒。
- 无 D1 绑定时回落到服务端环境变量（`ETH_RPC_URL` / `BSC_RPC_URL` /
  `SOLANA_RPC_URL`，排在默认列表首位）或上表内置公开默认值。
- 链在 D1 被标记 `disabled` 时查询直接返回 503，不再尝试任何上游；
  `degraded` 仅作状态展示，不改变尝试逻辑。
- 多节点逐个尝试：每个节点用同一超时（默认 8 秒，D1 `timeout_ms` 可调），
  失败在服务端日志记一条 `console.warn` 并换下一个节点，全部失败才抛错；
  命中非首选节点时在返回的 `notes` 中如实标注实际命中的节点 host。
  实现：`lib/blockchain/config.ts`（配置读取）与 `lib/blockchain/http.ts`
  的 `rpcPostFallback` / `fetchJsonFallback` / `fetchTextFallback`。

## 1.2 Solana 备用 RPC（2026-11-25 整改）

`api.mainnet-beta.solana.com` 从 Cloudflare Workers 调用时曾返回 HTTP 403
（2026-11-25 两次复测），故不再作为首选节点。当前顺序为 publicnode →
ankr → mainnet-beta；任一节点 8 秒超时即换下一个。

备用 RPC 实测记录（2026-11-25，子代理 C，`getBalance` 查
`4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM`，每节点 8 秒超时，
从本机开发环境直连；Workers 侧的 403 为此前线上复测结论，见 MEMORY）：
- `https://solana.publicnode.com`：HTTP 200，774ms，余额 2368210 lamports
  （0.00236821 SOL）——首选节点可用。
- `https://rpc.ankr.com/solana`：8 秒超时（`TimeoutError`，8003ms）——
  本次实测未通；按顺序超时后自动换下一个节点，不阻塞查询。
- `https://api.mainnet-beta.solana.com`：HTTP 200，625ms，余额同样为
  2368210 lamports——与 publicnode 结果一致，可作备用节点；但从 Workers
  侧曾返回 403，故只排第三，不作首选。
- 端到端（`GET /api/blockchain?chain=solana&type=address&query=4uQe…`，本地
  `next dev`，无 D1 绑定）：`ok:true`，余额 0.00236821 SOL，
  `source: "Solana RPC"`，`fetchedAt` 正常标注；五链 vitest 实测 12/12 通过
  （BTC 创世地址 57.72015277 BTC、ETH 零地址 14156.95 ETH、BSC 零地址
  99247.06 BNB、TRON 773916.10 TRX，均为真实上游数据）。
- 注意：ankr 超时意味着“首选节点挂掉时”最坏要等 8 秒才轮到第三节点；
  如后续 ankr 持续超时，可在后台把 `browser_chains` 的 Solana 列表改为
  publicnode → mainnet-beta 两节点，缩短 fallback 时间。

## 1.3 查询日志

每次 `queryChain` 调用（含内存缓存命中，`source` 记为 `cache`）都 best-effort
写一行 D1 `browser_query_logs`（`chain` / `query_type` / `query_hash` /
`status` / `latency_ms` / `source`），只存查询内容的 SHA-256，不存原始
地址/哈希原文；写日志失败绝不破坏查询。后台可通过
`GET /api/admin/chains` 看最近 24 小时各链成功/失败数。

## 1.4 USDT 三条链合约（绝不混淆）

| USDT | 链 | 合约地址 | 查询方式 |
| --- | --- | --- | --- |
| ERC-20 | Ethereum | `0xdAC17F958D2ee523a2206206994597C13D831ec7` | `GET /api/blockchain?chain=eth&type=token&query=0xdAC17F958D2ee523a2206206994597C13D831ec7`（`eth_call` 查 name/symbol/decimals/totalSupply） |
| TRC-20 | TRON | `TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t` | `GET /api/blockchain?chain=tron&type=token&query=TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`（TronGrid `/v1/trc20/info?contract_list=…`） |
| BEP-20 | BNB Smart Chain | `0x55d398326f99059fF775485246999027B3197955` | `GET /api/blockchain?chain=bsc&type=token&query=0x55d398326f99059fF775485246999027B3197955`（`eth_call`） |

Token 查询一律按用户选的链走对应 Adapter：ETH 查 ERC-20、TRON 查 TRC-20、
BSC 查 BEP-20；跨链混用合约地址会查到错误 Token 或 `NOT_FOUND`。
常量见 `lib/blockchain/types.ts` 的 `USDT_CONTRACTS`；命中 USDT 合约时返回的
`notes` 会注明所属标准（ERC-20 / TRC-20 / BEP-20）。

## 1.5 价格数据：没有，不编造

本浏览器**不提供任何价格数据**：没有接任何可信价格源（CoinGecko /
CoinMarketCap 等均未接），地址/交易/Token 响应中不含价格字段；如未来接入，
须在响应中标注价格来源与更新时间，缺失时价格字段为 `null` 并注明原因。

## 2. 每链支持的方法与字段

- **BTC（Blockstream）**：`GET /address/{address}`（余额 satoshi→BTC、交易总数）、
  `GET /address/{address}/txs`（最近交易）、`GET /tx/{txid}`、
  `GET /block-height/{height}`（纯文本哈希）+ `GET /block/{hash}`。
  BTC 无 Token 合约，`getToken` 明确抛 `NOT_SUPPORTED`。
- **ETH / BSC（EVM 公开 RPC）**：`eth_getBalance`（wei→ETH/BNB）、
  `eth_getBlockByNumber`、`eth_getTransactionByHash`（+ `eth_getTransactionReceipt`
  算手续费）、`eth_getBlockTransactionCountByNumber`；
  Token 用 `eth_call` 查询 `name()` / `symbol()` / `decimals()` / `totalSupply()`。
- **TRON（TronGrid）**：`GET /v1/accounts/{address}`（余额 sun→TRX）、
  `GET /v1/accounts/{address}/transactions`（最近交易）、
  `GET /v1/transactions/{txid}`、`GET /v1/blocks/{height}`、
  TRC-20 Token 用 `GET /v1/trc20/info?contract_list={address}`。
- **Solana（JSON-RPC）**：`getBalance`（lamports→SOL）、
  `getSignaturesForAddress`（最近交易签名）、`getTransaction`（`jsonParsed`）、
  `getBlock`（按 slot，`transactionDetails: 'signatures'`）。

## 3. 环境变量（全部只读于服务端，绝不在客户端暴露）

| 变量 | 用途 | 必填 |
| --- | --- | --- |
| `ETH_RPC_URL` | 无 D1 时覆盖 ETH 默认公开 RPC（排在默认列表首位）；有 D1 时以库里配置为准 | 否 |
| `BSC_RPC_URL` | 无 D1 时覆盖 BSC 默认公开 RPC（排在默认列表首位）；有 D1 时以库里配置为准 | 否 |
| `SOLANA_RPC_URL` | 无 D1 时覆盖 Solana 默认公开 RPC（排在默认列表首位）；有 D1 时以库里配置为准 | 否 |
| `TRONGRID_API_KEY` | TronGrid `TRON-PRO-API-KEY` 请求头，提高限流额度；无 key 也能用公开接口 | 否 |
| `ETHERSCAN_API_KEY` | 仅作 ETH 地址交易列表的补充（Etherscan V2，chainid 1） | 否 |
| `BSCSCAN_API_KEY` | 仅作 BSC 地址交易列表的补充（Etherscan V2，chainid 56） | 否 |

不硬编码任何 key；`/api/blockchain/chains` 只返回“是否已配置 key”的布尔值。

## 4. 限流 / 超时 / 缓存 / 降级

- **超时**：所有 fetch 带 `AbortController`，默认 8s（校验脚本 15s）；超时抛
  `ChainError`（code `TIMEOUT`），API 层映射为 502。**多节点时每个节点各
  享一次完整超时**（如 Solana 三节点最坏约 24 秒才最终失败）。
- **缓存**：`queryChain` 内存缓存（`Map`，TTL 30s，仅缓存成功结果）；
  API 路由响应头 `Cache-Control: public, s-maxage=30, stale-while-revalidate=60`。
- **错误**：参数错误 400、未找到 404、上游失败/超时 502，信封
  `{ ok: false, error: { code, message } }`；成功信封
  `{ ok, chain, type, data, source, fetchedAt }`，每条结果均标注来源与更新时间。
- **降级**：
  - BTC 最近交易列表失败不阻塞余额查询，返回空列表并在 `notes` 中说明。
  - Etherscan V2 补充失败/无 key 时静默降级，余额查询不受影响。
  - EVM 交易回执/区块时间查询失败不阻塞交易本身，相关字段为 null。

## 5. 已知的公开数据源限制（必须如实展示，绝不编造数据）

1. **EVM 公开 RPC 不支持地址交易列表**：标准 JSON-RPC 没有该方法。
   无 Etherscan/BscScan key 时，地址详情返回 `txs: []` 并标注
   `notSupported: ['tx-list']`；`txCount` 为 null（`eth_getTransactionCount`
   返回的只是发送方 nonce，不等于交易总数，故不用它冒充总数）。
   有 key 时用 Etherscan V2 `txlist` 补充最近 10 条；一页不足 10 条时才认定为总数。
2. **TRON 交易总数**：TronGrid 交易列表响应不含总数，`txCount` 仅在
   `meta.total` 存在时填充，否则为 null 并在 `notes` 中说明。
3. **Solana 交易总数**：Solana RPC 不返回地址交易总数，仅展示最近签名，`txCount` 为 null。
4. **Token 持有人数**：公开 RPC / TronGrid `/v1/trc20/info` 均不提供，
   `holders` 为 null 并标注 `notSupported: ['holders']`。
5. **Solana Token 元数据**：公开 RPC 的 `getAccountInfo` 不直接返回
   name/symbol/decimals，`getToken` 明确抛 `NOT_SUPPORTED`，后续可接
   Token-2022 / Metaplex 元数据源再支持。
6. **TRON Token 端点**：Token 元数据必须用 `/v1/trc20/info?contract_list=…`；
   `/v1/contracts/{address}` 返回的是合约交易信息而非 Token 元数据，
   对 USDT 合约实测返回 404，故不用它查 Token（2026-11-25 实测）。
7. **Solana 金额口径**：交易可含多条指令，金额仅在解析到 System Program
   transfer 时展示；`blockHeight` 为交易所在 slot。
8. **BTC 金额口径**：交易金额为输出总额（vout 之和），非单一接收方金额。

## 6. 校验

运行 `node scripts/verify-chains.mjs`，依次真实调用五链公开接口，
汇总写入 `docs/CHAIN_VERIFY.json`，控制台打印每链 ok/fail、耗时、HTTP 状态与数据摘要；
脚本不 throw 导致整体失败，退出码恒为 0，失败如实记入 JSON。

校验地址核实记录（2026-11-25）：
- BTC 创世地址 `1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa`：Blockstream 实测可用。
- TRON `T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb`：TronGrid 实测可用。
  `TNPee2u6vXBBmXbX5u3GzZ7JxK2x7vXxX` 与 `TN3W4H6rK2cevt7q2e3pGf7Y8hV3q5Q6Q`
  只有 33 字符，不是合法 TRON 地址，TronGrid 实测返回 400，不可用。
- Solana `4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM`：合法 32 字节公钥；
  `vines1vzrYbzLMRdu58ou5XT6az9AiJXtHzxnPErL` 解码只有 31 字节，
  RPC 实测返回 `Invalid param: WrongSize`，不是系统程序地址，不可用；
  备用地址为系统程序 `11111111111111111111111111111111`。
- ETH/BSC 零地址 `0x0000000000000000000000000000000000000000`：余额不是 0
  （2026-11-25 实测 ETH 零地址余额约 14156.95 ETH），校验脚本只如实打印返回值，
  不做“余额为 0”的断言。

## 7. 禁止监控功能声明

本模块不提供、不实现以下功能：钱包地址监控、余额变化提醒、交易监听、
Webhook、监控后台、定时轮询用户地址。所有查询均为用户在浏览器页面或 API
中主动发起的一次性查询；无后台任务、无订阅、无推送。
