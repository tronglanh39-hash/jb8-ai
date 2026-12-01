# JB8.ai 多链浏览器 — 逐链实测状态（V3.8 P0-4，D 组）

实测日期：2026-11-25（UTC+8）。实测环境：本机 VM 出口（`curl -4` / Node fetch；
IPv6 出口会超时）。价格为实测当时快照，非固定值。

## 0. 链数说明：计划称 20 条，实际清单为 21 条

任务清单 = 第一批 6（BTC、ETH、TRON、BNB、SOL、TON）+ 第二批 5
（Arbitrum、Optimism、Polygon、Base、Avalanche）+ 第三批 10（Cosmos、Sui、
Aptos、Near、Polkadot、Litecoin、Dogecoin、XRP、Cardano、Stellar）= **21 条**。
代码、测试与 D1 seeding 均按 21 条实现。如需改为 20 条，请总协调人指定删哪一条。

## 1. 总览：地址查询 21/21 通过

| 链 | 地址查询 | 余额（示例地址） | 交易列表 | 区块查询 | 交易详情 | 报价 |
| --- | --- | --- | --- | --- | --- | --- |
| Bitcoin | ✅ | 57.72015277 BTC | ✅ 10 条 | ✅ | ✅ | ✅ |
| Ethereum | ✅ | 5.79956412259302913 ETH | ⚠️ 需 Etherscan key | ✅ | —（无交易可测） | ✅ |
| TRON | ✅ | 773916.102806 TRX | ✅ 10 条 | ⚠️ 本机出口受限（见 §3） | ⚠️ 同左 | ✅ |
| BNB Chain | ✅ | 18148207.83 BNB | ⚠️ 需 BscScan key | ✅ | —（无交易可测） | ✅ |
| Solana | ✅ | 0.00236821 SOL | ⚠️ 未接（见 §3） | ✅ | —（无交易可测） | ✅ |
| TON | ✅ | 10744.630104784 TON | ✅ 10 条 | ✅ | ✅ | ✅ |
| Arbitrum | ✅ | 0.159411760907900921 ETH | ⚠️ 需 Etherscan key | ✅ | — | ✅ |
| Optimism | ✅ | 0.181079591875347535 ETH | ⚠️ 需 Etherscan key | ✅ | — | ✅ |
| Polygon | ✅ | 592.719867156693654977 POL | ⚠️ 需 Etherscan key | ✅ | — | ✅ |
| Base | ✅ | 3.128908190364306792 ETH | ⚠️ 需 Etherscan key | ✅ | — | ✅ |
| Avalanche | ✅ | 0.324952024142594956 AVAX | ⚠️ 需 Etherscan key | ✅ | — | ✅ |
| Cosmos Hub | ✅ | 0 ATOM（+1 IBC 代币） | ❌ 上游不支持 | ✅ | —（无交易可测） | ✅ |
| Sui | ✅ | 2400.568446767 SUI | ⚠️ 未接（见 §3） | ✅ | —（无交易可测） | ✅ |
| Aptos | ✅ | 0 APT | ⚠️ 未接（见 §3） | ✅ | —（无交易可测） | ✅ |
| NEAR | ✅ | 50.566669172332263955988973 NEAR | ✅ 10 条 | ✅ | ✅ | ✅ |
| Polkadot | ✅ | 2.5602365886 DOT | ❌ 不支持 | ✅ | — | ✅ |
| Litecoin | ✅ | 156.71119117 LTC | ✅ 10 条 | ✅ | ✅ | ✅ |
| Dogecoin | ✅ | 190233.9883524 DOGE | ✅ 10 条 | ✅ | ✅ | ✅ |
| XRP Ledger | ✅ | 13557.327043 XRP | ✅ 10 条 | ✅ | ✅ | ✅ |
| Cardano | ✅ | 107.019653 ADA | ✅ 1 条 | ✅（仅近 1000 区块） | ✅ | ✅ |
| Stellar | ✅ | 3.5 XLM | ✅ 5 条 | ✅ | ✅ | ✅ |

“—（无交易可测）”指示例地址的交易列表为空或未接，故无哈希可用于详情探针，
不代表详情接口不可用。地址查询 21/21、区块查询 20/21（仅 TRON 受本机出口限制）、
交易详情 8/8（有哈希可测的全部通过）。

## 2. 逐链实测记录

### 第一批

- **Bitcoin（Blockstream `blockstream.info/api`）**：地址 1831ms，余额
  57.72015277 BTC，10 条交易；区块 977524（3684 笔交易）；交易
  `e40ab03e7f17bd15…` 金额 0.0032493，状态 confirmed。报价 CoinGecko
  $58286，总估值 $3,364,276.82。
- **Ethereum（`ethereum.publicnode.com` + `eth.llamarpc.com`）**：地址 1695ms，
  余额 5.79956412259302913 ETH，4 个 Token（USDT/USDC/DAI/WETH/WBTC 中有余额者），
  总估值 $12,273.14。交易列表需 `ETHERSCAN_API_KEY`（未配置，前端如实标注
  `notSupported: ['tx-list']`）；区块 26492616（158 笔交易）。`rpc.ankr.com`
  公开端点现已要求 API key（返回 Unauthorized），已从默认列表与 D1 中剔除。
- **TRON（TronGrid + Tronscan，见 §3）**：地址 9665ms，余额 773916.102806 TRX，
  10 条交易，10 个 TRC-20 代币；总估值 null（部分小众代币无报价，按规则不编造）。
  交易/区块详情改走全节点 `/wallet/*` + Tronscan（见 §3）。
- **BNB Chain（`bsc-dataseed.binance.org` + publicnode）**：地址 2165ms，余额
  18148207.83 BNB（示例为黑洞地址），3 个 Token；交易列表需 `BSCSCAN_API_KEY`；
  区块 135666147（108 笔交易）。
- **Solana（publicnode + `api.mainnet-beta.solana.com`）**：地址 5375ms，余额
  0.00236821 SOL，4 个 SPL Token；总估值 null（SPL 代币无报价）。交易列表未接
  （`getSignaturesForAddress` 需另做分页与解析，首批未接，标注不支持）；
  区块 451783137。
- **TON（toncenter v2 + TonAPI v2）**：地址 2333ms，余额 10744.630104784 TON，
  10 条交易，总估值 $9,829.64；交易 `e2f50108051fe03a…` 金额 0.001 confirmed；
  区块 masterchain seqno 107723750。toncenter 免费档限 1 req/s，遇 429 自动退避
  1 秒重试（最多 2 次）。

### 第二批（EVM 链，共用适配器）

- **Arbitrum / Optimism / Polygon / Base / Avalanche**：地址查询均通过
  （1.8–3.0s），余额分别为 0.159 ETH / 0.181 ETH / 592.72 POL / 3.129 ETH /
  0.325 AVAX，Token 余额均已接（每链 3–4 个主流 Token），报价与总估值均有；
  区块查询均通过（高度见 §5 快照）；交易列表均需 Etherscan V2 key（同 ETH），
  未配置时标注不支持，不伪造。Polygon 的 `polygon-rpc.com` 为备用节点。

### 第三批

- **Cosmos Hub（LCD：publicnode + cosmos.directory）**：地址 2184ms，0 ATOM +
  1 个 IBC 代币；总估值 null（IBC 代币无报价）。交易列表查询
  （`/cosmos/tx/v1beta1/txs?events=...`）在两个节点上均返回 500
  "query cannot be empty"，列为不支持；余额、按哈希查交易、区块（34043022，
  2 笔交易）可用。
- **Sui（GraphQL `graphql.mainnet.sui.io/graphql`）**：地址 1508ms，余额
  2400.568446767 SUI，9 个 Coin 余额；总估值 null（部分 Coin 无报价）。公开
  JSON-RPC 全节点已下线（"Method not found…migrate to gRPC or GraphQL"），改用
  GraphQL。注意：`checkpoint` 字段参数是 `sequenceNumber`（不是 `id`），且
  `TransactionConnection` 无 `totalCount` 字段，检查点交易数暂为 null。区块
  349086474 查询通过。
- **Aptos（`api.mainnet.aptoslabs.com/v1`）**：地址 2557ms，示例地址（`0x1`）
  余额 0 APT，总估值 $0；区块 1208569137 查询通过。交易列表未接（需
  `/accounts/{address}/transactions` 分页，首批未接）。
- **NEAR（RPC + NearBlocks）**：地址 5027ms，余额 50.566669172332263955988973 NEAR，
  10 条交易（NearBlocks），总估值 $140.58；交易 `7yNpaZHj6xg6FGaS…` confirmed；
  区块 226163685。关键修复：NEAR RPC 要求 `params` 为对象（命名参数），数组形式
  会被 `rpc.mainnet.near.org` 以 HTTP 400 拒绝。示例地址为 `poolv1.near`
  （真实质押池账户）。`tx-count` 不支持（NearBlocks 不返回总数）。
- **Polkadot（`rpc.polkadot.io` + publicnode）**：地址 1077ms，余额
  2.5602365886 DOT，总估值 $1.60；区块 34032318（2 笔交易）。关键修复：
  Substrate 存储键的 Blake2-128 是“摘要长度 16 字节的 Blake2b”，不是 64 字节
  摘要截断——Node 的 `createHash('blake2b512')` 不支持 `outputLength`，故用纯
  TS 实现 Blake2b（`lib/chains/blake2b.ts`，与 python hashlib 校验向量一致；
  实测账户公钥的 blake2_128 = `000c143d12a73a70464df3694fdcc75a`，与
  `state_getKeysPaged` 取到的真实存储键中间段一致）。交易查询不支持
  （Substrate 需索引器，首批未接；`tx-list` 与 `tx-lookup` 均标注不支持）。
- **Litecoin（Litecoinspace，mempool 兼容 API）**：地址 1716ms，余额
  156.71119117 LTC，10 条交易，总估值 $6,237.11；交易 `d2f32cea6e674416…`
  金额 6.26825471 confirmed；区块 3219187（77 笔交易）。cursor 分页 `after=`，
  每页 10 条，最多 3 页。
- **Dogecoin（BlockCypher `api.blockcypher.com/v1/doge/main`）**：地址 1000ms，
  余额 190233.9883524 DOGE，10 条交易，总估值 $10,052.72；交易
  `c275402c316931ac…` 金额 10019.26092905 confirmed；区块 6472337（55 笔交易）。
  `dogechain.info` 301 跳转不稳定，未列入。
- **XRP Ledger（`s2.ripple.com:51234` + xrpscan）**：地址 1528ms，余额
  13557.327043 XRP，10 条交易，15 条信任线代币；总估值 null（IOU 代币无报价）。
  交易 `EDE20ECCBF6CDB45…` 金额 0.000001 confirmed；账本 108563399 查询通过。
  修复：最新账本号在 `result` 顶层（`result.ledger.ledger_index` 在 validated
  查询下缺失）。
- **Cardano（Koios `api.koios.rest/api/v1`）**：地址 5247ms，余额 107.019653 ADA，
  1 条交易，总估值 $14.73；交易 `b2293c6458144523…` 金额 107.019653 confirmed；
  区块 14246863（9 笔交易）。限制：`/block_info` 只接受区块哈希
  （`_block_hashes`），`_block_no` 返回 404；按高度查询改走 GET `/blocks`
  （最近 1000 个区块，约 5.5 小时），更旧的高度如实报 NOT_FOUND。
  Koios 用 POST：`address_info` / `address_txs` / `tx_info` / `block_info`；
  `/tip` 为 GET。
- **Stellar（Horizon `horizon.stellar.org`）**：地址 2143ms，余额 3.5 XLM，
  5 条交易（operations），总估值 $0.42；交易 `adef55c607d583c4…` 金额 1.0
  confirmed；区块（账本）65665757（919 笔交易）。Token 转账单独标识。

## 3. TRON 专项：本机出口受限，代码已就绪，待 Workers 线上验证

实测发现（2026-11-25，多次复现）：

1. TronGrid V1 API **没有** `/v1/transactions/{hash}` 与 `/v1/blocks/{number}`
   路由（均返回 Spring 404 "Not Found"；TronGrid 官方文档的 V1 端点也只有
   `/v1/accounts/...`、`/v1/contracts/.../events` 等）。旧适配器
   （`lib/blockchain/tron.ts`，非 D 组所有权）的交易/区块查询用的就是这两个
   404 路径。D 组在 `lib/chains/wrapped.ts` 中改走全节点接口
   （`/wallet/gettransactionbyid`、`/wallet/gettransactioninfobyid`、
   `/wallet/getblockbynum`、`/wallet/getnowblock`），失败时换 Tronscan
   （`/api/transaction-info`、`/api/block`），并补了 TRC-20 `transfer`
   调用数据解码（选择子 `a9059cbb`）与 TRON 地址 hex→Base58Check 转换
   （校验向量见 `tests/chains.test.ts`）。
2. 但从**本机 VM 出口**：`/wallet/*` 全节点接口持续超时（curl 与 Node 均为
   15s 超时，而同一主机的 `/v1/accounts` 正常 200）；Tronscan
   `apilist.tronscanapi.com` 免费档限 3 RPS，本机 IP 已被限流
   （"request rate exceeded the allowed_rps(3)…suspended for 58–103 s"）。
   因此 TRON 的交易详情、区块详情、最新高度**未能在本机实测通过**
   （地址、TRC-20 余额、交易列表均已通过）。
3. 配置修正：备用节点由 `https://api.tronscan.org`（本机出口连接失败）
   改为 `https://apilist.tronscanapi.com`（Tronscan 真实 API 主机）。
   D1 中 tron 行已同步修正。
4. **待总协调人安排**：在 Workers 线上环境（不同出口 IP）验证 TRON 交易 /
   区块 / 最新高度；如线上仍超时，需申请 TronGrid API Key
   （`TRONGRID_API_KEY`，服务端 Secret）或 Tronscan API Key。TRON 在 D1 中
   保持 `active`（地址查询已验证），失败时前端如实报错（上游失败与“未找到”
   已区分：全部源请求失败报 502 `UPSTREAM_ERROR`，源明确返回空才报 404）。

## 4. 行情报价

- CoinGecko 主 + Binance 备（先 `api.binance.com` 再 `data-api.binance.vision`；
  `api.binance.com` 在本机出口返回 451 地域限制，`data-api.binance.vision` 可用）。
- 60 秒内存缓存；两源都失败返回 null，前端显示“暂无报价”，绝不编造。
- 总估值仅在原生币与**全部**非零代币都有报价时才计算，否则为 null
  （TRON、Solana、Cosmos、Sui、XRP 的总估值因此为 null，属实）。

## 5. 其他实测要点

- `rpc.ankr.com/*` 公开端点已要求 API key，默认列表与 D1 均已剔除 ankr。
- `publicnode.com` 在本机出口偶发 Cloudflare 质询页，作备用节点；
  Workers 出口表现可能不同。
- 示例地址余额快照（2026-11-25，地址查询探针）：BTC 57.72015277、ETH
  5.79956412259302913、TRON 773916.102806、BNB 18148207.83（黑洞地址）、
  SOL 0.00236821、TON 10744.630104784、ARB 0.159 ETH、OP 0.181 ETH、
  POL 592.72、BASE 3.129 ETH、AVAX 0.325、Cosmos 0 ATOM、Sui 2400.568、
  Aptos 0、NEAR 50.567、DOT 2.5602365886、LTC 156.71119117、DOGE
  190233.9883524、XRP 13557.327043、ADA 107.019653、XLM 3.5。
- 区块高度快照（交易/区块探针当时）：BTC 977524、ETH 26492616、BSC
  135666147、SOL 451783137、TON 107723750、ARB 527439987、OP 160008015、
  POL 97939559、BASE 62122179、AVAX 101354281、Cosmos 34043022、Sui
  checkpoint 349086474、Aptos 1208569137、NEAR 226163685、DOT 34032318、
  LTC 3219187、DOGE 6472337、XRP 108563399、ADA 14246863、Stellar 65665757、
  TRON 约 88312593（由账户最新交易 blockNumber 推断）。

## 6. D1 seeding 记录（remote，2026-11-25）

- 只写 `browser_chains` 表。原 5 行（btc/eth/tron/bsc/solana，eth/solana 含已失效
  ankr URL，tron 备用为 api.tronscan.org）已全部修正并扩至 **21 行**，全部
  `status='active'`、`timeout_ms=8000`、`cache_ttl_s=30`、`api_key_name=''`。
  核对：21 行，ankr 与 tronscan.org 均已不存在。
- 回滚：用 git 检出改动文件 + 将 `browser_chains` 恢复为原 5 行
  （eth/solana 含 ankr 的旧数据见本文档 §6 上文；或以 D1 备份为准）。
  注意：首次 upsert 因 `api_key_name` 显式传 NULL 触发 NOT NULL 约束失败，
  改传 `''` 后成功；该次失败未写入任何数据。

## 7. 测试结果

- `tests/chains.test.ts`：**32/32 通过**（hermetic 单元测试，mock fetch，
  不访问真实网络）。覆盖：21 链注册表、USDT 合约、detectQuery20、Substrate
  工具（含 Blake2b 校验向量与实测存储键中间段）、行情回退、入口校验、
  EVM/Mempool/DOT mock 适配器、TRON hex→Base58Check / TRC-20 解码 /
  `/wallet` mock 交易与区块 / Tronscan 回退。
- `npx tsc --noEmit`：D 组文件 0 错误（注：全仓仍有其他组在途文件的类型错误，
  如 `app/[locale]/account/page.tsx`、`app/[locale]/apps/**`、
  `components/NotificationBell.tsx`，非 D 组所有权，未动）。
- `npx eslint`（D 组文件）：0 问题。
- 临时 live probe 文件（`tests/tmp-live20*.test.ts`）已删除，不在交付物内。
- 未跑全量 `next build`（按任务要求，并行冲突）；未部署；未提交 git。

## 8. 未完成 / 待协调

1. TRON 交易/区块/最新高度需 Workers 线上验证（§3）；可能需 TronGrid 或
   Tronscan API Key（由用户后续自行处理，D6b）。
2. EVM 链交易列表需 `ETHERSCAN_API_KEY` / `BSCSCAN_API_KEY`（服务端 Secret，
   未配置时入口标注不支持，不再催要，D6b）。
3. Solana / Sui / Aptos 交易列表首批未接（已标注 `notSupported`，按 D19
   逐步补）；Cosmos 交易列表上游不支持；Polkadot 交易查询不支持（需索引器）。
4. Cardano 按高度查区块仅覆盖最近 1000 个区块。
5. 本机 VM 出口多次触发上游限流（Tronscan 429、toncenter 429 已做退避重试、
   publicnode 质询页）；线上表现以 Workers 出口为准。

## 9. BTC 多源回退（2026-11-26，Blockstream 在 Workers 出口被限流后的根治）

- 根因：Blockstream 公共接口从 Workers 出口调用经常超时（第一查成功、第二查就超时；同一接口本地 curl 仅 0.7s），系上游对 Workers 共享出口 IP 的限流/降速，非代码问题。
- 方案（lib/chains/utxo.ts， 仅 BTC）：地址/交易/区块查询按 Blockstream → Blockchair → blockchain.info 顺序回退，每源单次尝试上限 4s，三源全败最坏约 12s；最新高度三源并行竞速。顺序回退而非竞速：各源余额口径不同（Blockstream 排除不可花费的创世 coinbase，创世地址 57.72 BTC；Blockchair/blockchain.info 计入，107.73 BTC），竞速会让余额跳变；降级时 source 字段与 notes 如实标注。404/400 不触发回退。
- 线上实测（版本 71202390）：创世地址连续 5 次 200（2.0–3.0s，Blockstream，57.72 BTC，67597 笔）；交易详情（创世 coinbase）200；区块高度 0（创世区块哈希）200；浏览器首页 BTC 高度 977558。强制回退验证（临时把 D1 btc 行指向死链，测完已恢复为 blockstream.info/api）：地址/交易/区块全部由 blockchain.info 接管（创世地址 107.73 BTC，67615 笔，3.1s），回退提示与口径说明正常渲染。
- 注意：Blockchair dashboards 在本机出口与 Workers 出口均疑似被限流（430），实测中回退链实际落到 blockchain.info；Blockchair 保留在链中（失败即快速跳过），若其恢复可用会自动接管。彻底摆脱共享出口限流仍需专用 Esplora 端点或 Blockchair API Key（由用户后续决定）。
- 回归测试：tests/chains.test.ts 新增 7 项（Blockchair 接管、blockchain.info 接管、三源全败 502、404 不回退、交易/区块/高度回退），全量 Vitest 226/226。
