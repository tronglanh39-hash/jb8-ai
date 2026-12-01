# JB8.ai 多链浏览器 — 五链 API 配置说明

依据：需求文档第七节（多链区块链浏览器）。本浏览器只做用户主动查询；
**明确禁止钱包地址监控、余额变化提醒、交易监听、Webhook 与监控后台**，
代码中不存在上述功能的入口、定时任务或订阅逻辑。

## 1. 五链数据源一览

| 链 | 数据源 | 公开端点（按尝试顺序） | 密钥 | 代码位置 |
| --- | --- | --- | --- | --- |
| BTC | Blockstream Esplora → mempool.space → btcscan.org（三源均为 Esplora 兼容 base，独立运营方）→ Blockchair → blockchain.info | `https://blockstream.info/api` → `https://mempool.space/api` → `https://btcscan.org/api` | 不需要；Blockchair Key 可选 `BLOCKCHAIR_API_KEY`（无免费自助 Key，见 §3） | `lib/chains/utxo.ts`（线上）+ `lib/blockchain/btc.ts`（旧 5 链，已废弃） |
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
- **BTC B 轮根治（2026-11-28，实测记录见 `docs/BTC_SOURCES_B_ROUND.md`）**：
  Esplora 兼容 base 扩为三源（Blockstream → mempool.space → btcscan.org），
  三源之后仍按 Blockchair → blockchain.info 回退；每源上限 4 秒（健康源实测
  0.6–1.6 秒），全败最坏约 20 秒（< Workers 30 秒上限）。**注意：D1
  `browser_chains` 的 btc 行（如已存在）优先于代码默认值**——上线后须在后台
  （`PATCH /api/admin/chains/btc` 或直接改库）把该行 `rpc_urls` 同步改成三源，
  否则线上仍只走 Blockstream；新库种子（`lib/d1.ts`）已同步三源。
  另修了一个旧分页 bug：`/txs?after=<txid>` 经实测在 Blockstream 与
  mempool.space 上均被忽略（第 2 页重复返回第 1 页），已改用 Esplora 标准
  `/txs/chain/<last_txid>`（三源实测一致）。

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

- **BTC（Blockstream / mempool.space / btcscan.org 三源 Esplora 兼容 + Blockchair + blockchain.info）**：`GET /address/{address}`（余额 satoshi→BTC、交易总数）、
  `GET /address/{address}/txs`（最近交易，第 1 页）与 `GET /address/{address}/txs/chain/{last_txid}`（第 2 页起分页）、`GET /tx/{txid}`、
  `GET /block-height/{height}`（纯文本哈希）+ `GET /block/{hash}`；降级到
  Blockchair 时用 dashboards API（`/bitcoin/dashboards/address|transaction|block`），
  降级到 blockchain.info 时用 `/rawaddr|/rawtx|/block-height?format=json + /rawblock`。
  BTC 无 Token 合约，`getToken` 明确抛 `NOT_SUPPORTED`。
  **余额口径（不“统一”数字，如实标注）**：Esplora 三源排除不可花费的创世
  coinbase，创世地址余额约 **57.72 BTC**（2026-11-28 实测 57.72159695 BTC）；
  Blockchair / blockchain.info 计入创世 coinbase，同一地址余额约 **107.73 BTC**
  （实测 107.73195983 BTC）。降级时 `notes` 会写明口径可能不同，`source`
  字段写清实际命中的数据源（Blockchair / blockchain.info），Esplora 三源内
  回退时 `notes` 写清实际命中的 host（如 mempool.space）。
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
| `BLOCKCHAIR_API_KEY` | Blockchair API Key：有 key 时拼 `?key=` / `&key=`；无 key 时照常 keyless 参与回退（≤1440 次/天）。**官方没有免费自助注册的 Key**——Key 须走 Premium 付费购买（`blockchair.com/api/plans` 选套餐 → `api.blockchair.com/premium` 凭付款后的一次性密码生成），商业项目按官方政策无论用量都须持 key；注册步骤见 `docs/BTC_SOURCES_B_ROUND.md` §5 | 否 |
| `ETHERSCAN_API_KEY` | 仅作 ETH 地址交易列表的补充（Etherscan V2，chainid 1） | 否 |
| `BSCSCAN_API_KEY` | 仅作 BSC 地址交易列表的补充（Etherscan V2，chainid 56） | 否 |

不硬编码任何 key；`/api/blockchain/chains` 只返回“是否已配置 key”的布尔值。

## 4. 限流 / 超时 / 缓存 / 降级

- **超时**：所有 fetch 带 `AbortController`，默认 8s（校验脚本 15s）；超时抛
  `ChainError`（code `TIMEOUT`），API 层映射为 502。**多节点时每个节点各
  享一次完整超时**（如 Solana 三节点最坏约 24 秒才最终失败）。
  BTC 例外：每源上限 4s（`BTC_ATTEMPT_TIMEOUT_MS`，D1 `timeout_ms` 更大时仍以
  4s 为准；健康源实测 0.6–1.6s），五源全败最坏约 20s（< Workers 30s 上限）。
- **缓存**：`queryChain` / `queryChain20` 内存缓存（`Map`，TTL 30s，仅缓存成功结果，失败不缓存）；
  API 路由响应头 `Cache-Control: public, s-maxage=30, stale-while-revalidate=60`
  （Cloudflare 边缘缓存层，与内存缓存同为 30 秒口径；Node 开发环境无
  `caches` 全局对象时不依赖 Cache API，只靠上述两层，故无需额外 guard）。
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
9. **BTC 余额口径（创世 coinbase）**：Esplora 三源（Blockstream / mempool.space /
   btcscan.org）排除不可花费的创世 coinbase，创世地址约 57.72 BTC；Blockchair /
   blockchain.info 计入，同一地址约 107.73 BTC。**不改余额数字去“统一”口径**，
   降级时以 `source` + `notes` 如实标注实际数据源与口径差异。
10. **BTC 免费额度（2026-11-28 查官方文档 + 本机实测，见 `docs/BTC_SOURCES_B_ROUND.md`）**：
    mempool.space 官方不限流数字（只写超限 429、反复超限可封禁）、blockstream.info
    免费约 50 req/s；Blockchair keyless ≤1440 次/天、硬上限 30 次/分钟，多次超限无
    key 会被 HTTP 430 拉黑（本机实测 dashboards 已 430，stats 未被拉黑）；
    blockchain.info 官方免费档 3 req/s、300 次/天（本机 10 连查第 10 次即 429）。
    mempool.emzy.de 实测约 20 次调用后即 429，已排除在默认列表外。
11. **BTC 分页**：第 2 页起用 Esplora 标准 `/txs/chain/<last_txid>`；旧参数
    `/txs?after=<txid>` 经实测在 Blockstream 与 mempool.space 上均被忽略
    （第 2 页重复返回第 1 页），已废弃。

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

## 8. P1 轮（2026-11-30，E-1–E-7、L-3 explorer 部分）

### E-1 链切换只亮兼容链（`lib/chains/types.ts` matchChainsForQuery）
与 `detectQuery20` 同一套格式正则，改为返回全部兼容链：0x42 地址 →
7 条 EVM 链；T… → 仅 TRON；bc1/1/3 → 仅 BTC；64 位哈希的交易查询 →
20 条链（Polkadot 不支持按哈希查交易）；区块高度 → 21 条链。
Solana 的 Base58 32–44 规则是兜底，仅当无任何专属格式命中时才算
Solana（否则 TRON/BTC 等 34 位 Base58 地址会被误判为同时兼容 Solana）。
不兼容链置灰（不可点），原因分三类：地址格式不符 / 不支持按哈希查交易 /
无 Token 合约查询（UTXO 链另注明）。

### E-2 对外浏览器品牌名（`ChainMeta.explorerName`）
“View in {source} explorer”旧文案用数据源名（如 TronGrid），与实际跳转
目标（tronscan.org）不一致。现文案用 `explorerName`（TRON = Tronscan），
`source` 仍保留为数据来源；链接（`explorerUrl`）不动。21 条链均已填
品牌名（Etherscan / BscScan / Solscan / TONScan / Arbiscan /
Optimistic Etherscan / PolygonScan / BaseScan / Snowtrace / Mintscan /
SuiScan / Aptos Explorer / NearBlocks / Subscan / Litecoinspace /
Dogechain / XRPScan / CardanoScan / Stellar Expert / Blockstream）。

### E-3 TRC-10 / TRC-20 金额、符号、精度（`lib/chains/wrapped.ts`）
- TRC-10：`TransferAssetContract` 的 `asset_name` 是资产 id，
  用 `GET /v1/assets/{id}` 取链上 `precision`/`abbr`/`name` 再换算。
  实测（2026-11-30，TronGrid）：资产 1005190（DuGame / ha138com）
  precision=6，500000000 原值 = 500 ha138com。
- TRC-20：元数据（`/v1/trc20/info`）取不到时不再默认精度 6
  （旧默认会把 2 位精度的 @SBQB 888888 显示成 0.888888，与链上
  8888.88 不符）：金额置 null、只留原值与合约地址；仅 USDT/USDC
  两个已知合约可用链上已知精度 6 兜底（trc20/info 实测均为 6）。
- 前端 Amount 列：Token 转账绝不回退显示原生币符号（旧代码
  `tokenSymbol ?? symbol` 会把 USDT 转账显示成“500 TRX”）；
  符号缺失时显示合约/资产标识（截断），金额缺失时显示原值 +
  “精度暂不可用”，不再显示“—”。持仓行符号缺失时同样显示合约地址。

### E-4 疑似垃圾币 / 地址投毒标记（`lib/chains/risks.ts`）
判定规则（只用已加载的地址数据——持仓代币 + 本页交易列表）：
- 信号 A（可疑代币）：持仓代币无可靠报价，且原值呈现连续 6 位及以上
  相同数字（如 888888、9999999999、4444444444）或原值数值 ≥ 10^9；
- 信号 B（微额多笔）：已加载交易中 ≥3 笔原生币转入，每笔 ≤ 微额阈值
  （TRON：1 sun = 0.000001 TRX；其他链按显示值 ≤ 0.000001 原生币计），
  且来自 ≥2 个不同发送方；
- 信号 C（来源相似）：信号 B 的发送方中 ≥2 个去首字符后前 2 位相同
  或末 2 位相同（TRON 首字母 T 为链前缀，不参与比较）。
标记条件：任意两信号同时成立，或单一极强信号（≥3 个可疑代币 /
≥5 笔微额入账）。单个信号不单独标记，避免误标正常空投。
实测依据：TRON 地址 `TJt1bMiG7WiB7rUCTxVmgy7dVwMi96oyoQ`（2026-11-30
TronGrid 直查）：@SBQB 原值 888888 无报价；最新 10 笔原生交易中有
3 笔 1 sun 入账，发送方 `TEojks…LA`、`TY2Ygn…LA`、`TXidHh…SM`
（两尾同为 LA）；另有 24 个 TRC-10 持仓（assetV2，未在持仓页展示），
多为 88888888 / 9999999999 / 4444444444 类重复数字。
前端：标记默认折叠（`<details>`），可疑代币行另有徽标；复制该地址时
弹确认框提示核对首尾字符。本函数只做标记建议，不屏蔽、不删除数据。

### E-5 分页、筛选范围与 CSV 导出范围（`lib/chains/index.ts`）
- “加载更多”：结果页传 `cumulativePages: page`，入口累计返回第
  1..N 页交易（无筛选时并行取各页再合并去重；带筛选/币种筛选时一次
  全窗口扫描、切累计片，不重复扫描）。不传该参数时保持旧单页行为
  （导出接口与 `/api/blockchain` 不受影响）。
- 文案统一口径（同一组数字）：无筛选且总数已知——“已显示 X / 总数 Y”；
  总数未知——“仅显示最新 X 笔（总数暂不可用）”；带筛选——“筛选作用于
  最新 S 笔，M 笔命中、已显示 X 笔”，截断时另注扫描笔数。
- CSV 导出范围：导出接口按单页工作，结果页链接不带 page 参数，始终
  导出当前筛选下的第 1 页 10 笔；页面下方有明确说明。导出全部已加载
  行需改导出接口（本次未改，见下）。

### E-6 价格多源中位数（`lib/chains/price.ts` getPrices）
CoinGecko、CoinPaprika、Kraken、CoinLore、Binance 五源并行问价，每币种
取各源报价的中位数（偶数个取中间两值均值）；涨跌幅同样取中位数；
成交量因各源口径不同（全市场 vs 单所）不取中位数，按优先级取首个可用值。
任一源故障只跳过该源。`sources[id]` 记中位数出自的源（两值均值时记
"mixed"）。CoinMarketCap 不在默认方案内（付费 key 方案，“先用免费”决定）。
单源场景行为与旧“先到先得”一致。

### E-7 / L-3
- E-7：主导航追加固定 Explorer 入口（桌面 + 移动端共用；D1 nav_items
  仍为 3 项）；首页 hero 搜索框下加输入格式提示与 Explorer 链接，
  另加 Blockchain Explorer 入口卡片（与趣社区 / Web3 App 并列）。
- L-3（explorer 部分）：结果页全部时间（交易时间、详情时间、更新时间）
  走 `<ExplorerTime>` 客户端组件，默认 UTC，可切本地时区；选择存
  localStorage（`jb8-explorer-timezone`），同页广播同步。服务端始终
  渲染 UTC，无 hydration 偏差。

### P1 未做 / 后续建议
- CSV 导出全部已加载行：需改 `app/api/blockchain/export/route.ts`
  （接受累计行数或直接复用累计查询），本次范围外，只做了范围说明。
- TRC-10 持仓（assetV2）目前不在持仓页展示（仅 TRC-20），E-4 判定
  也只用已展示的 TRC-20 持仓；如需展示 assetV2 需另做一轮。
- 价格引擎 Workers 子请求预算：`getPrices` 现并行问 5 源；持仓代币
  多时 Paprika/Kraken 按币种逐个请求，单次调用约 25 个子请求以内，
  加上适配器本身的上游调用仍在 Workers 50 子请求预算内；如后续
  报价币种数大增，需改为分批或缩减并行源。
