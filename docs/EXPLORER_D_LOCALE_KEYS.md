# Explorer 新增 locale key 清单（D 组，待协调人合入 locales/*.json）

> 来源：`app/[locale]/explorer/result/page.tsx`（getLabels）与 `app/[locale]/explorer/page.tsx`。
> 规则：代码里全部用 `t('explorer.<key>', 'English fallback')` 调用；本清单只含 **9 个语言文件里目前都没有** 的 key（以 2026-11-25 17:35 的 `locales/en.json` / `zh-CN.json` 核对）。
> 已存在于语言文件、无需合入的 key：`copied`、`copy`、`hint`、`inbound`、`latestBlock`、`noData`、`outbound`、`statusUnknown`、`title`、`tokenAssets`、`tokenStandard`。
> `moreChains` 是旧页面已在用的 key，语言文件里同样缺失，一并列入。
> `{n}` / `{page}` / `{count}` / `{q}` / `{source}` 为占位符，翻译时保留。
> 注意：`hint0xLength` 的 fallback 里含 `{n}`；`unrecognizedBody` 含 `{q}`；`txTotal` / `txTotalUnknown` 含 `{count}`；`viewInExplorer` 含 `{source}`；`page` 含 `{page}`。

| key | zh-CN | en |
|---|---|---|
| addressLabel | 地址 | Address |
| all | 全部 | All |
| allShown | 已展示全部可查交易 | All available transactions shown |
| amount | 金额 | Amount |
| backToExplorer | 返回浏览器首页 | Back to explorer |
| balance | 余额 | Balance |
| block | 区块 | Block |
| blockDetail | 区块详情 | Block details |
| blockHash | 区块哈希 | Block hash |
| blockHeight | 区块高度 | Block height |
| chainDisabled | 该链暂不可用，请选择其他链，或稍后再试。 | This chain is unavailable. Choose another chain or try again later. |
| chainLabel | 所属链 | Chain |
| chooseChain | 请选择链 | Choose a chain |
| chooseChainAria | 选择链 | Choose chain |
| chooseChainHint | 查询内容可能属于多条链，请选择一条链查看： | This query may belong to multiple chains. Choose one: |
| contract | 合约地址 | Contract address |
| dataNote | 数据说明：全部结果为实时链上数据，每条结果均标注数据来源与更新时间；不使用模拟数据。本浏览器只做你主动发起的查询，不提供转账、交易、钱包连接、钱包监控、余额提醒或交易监听。未接通的链不会出现在选择器里。行情报价由多源引擎提供（CoinGecko / CoinPaprika / Kraken / CoinLore / Binance），按实际命中来源显示，无报价时显示“暂无报价”。 | Data note: all results are real-time on-chain data, each labelled with its source and update time; no mock data is used. This explorer only runs queries you initiate; it offers no transfers, trading, wallet connections, monitoring, balance alerts or listeners. Chains that are not connected do not appear in the selector. Prices come from a multi-source engine (CoinGecko / CoinPaprika / Kraken / CoinLore / Binance) and show the source actually hit; assets without a quote show “No quote”. |
| dataSource | 数据源 | Data source |
| decimals | 精度 | Decimals |
| direction | 方向 | Direction |
| directionSelf | 自己 | Self |
| directionUnknown | 未知方向 | Unknown direction |
| downloadCsv | 下载 CSV | Download CSV |
| enterQuery | 请输入要查询的内容 | Enter something to search |
| enterQueryHint | 支持钱包地址、交易哈希/签名、区块高度与 Token 合约地址。 | Supports wallet addresses, transaction hashes/signatures, block heights and token contract addresses. |
| excludedNote | 未计入总估值（无可靠报价） | Excluded from total (no reliable quote) |
| fee | 手续费 | Fee |
| filterApply | 应用筛选 | Apply filters |
| filterDateFrom | 开始日期 | From date |
| filterDateTo | 结束日期 | To date |
| filterFrom | 发送方 | From |
| filterMaxAmount | 最大金额 | Max amount |
| filterMinAmount | 最小金额 | Min amount |
| filterReset | 清空筛选 | Clear filters |
| filterScopeNote | 筛选仅作用于当前已加载页。 | Filters apply to the currently loaded page only. |
| filterStatus | 状态 | Status |
| filterTitle | 筛选 | Filters |
| filterTo | 接收方 | To |
| hint0xChars | 0x 值只能包含十六进制字符（0-9、a-f、A-F），请检查是否有其他字符。 | A 0x value may only contain hexadecimal characters (0-9, a-f, A-F). Check for other characters. |
| hint0xLength | 0x 值应为 42 位地址（0x + 40 位十六进制）、66 位交易哈希（0x + 64 位十六进制）或 Aptos 短地址，当前为 {n} 位，请检查是否多输或少输了字符。 | A 0x value should be a 42-character address (0x + 40 hex chars), a 66-character transaction hash (0x + 64 hex chars) or an Aptos short address; it is currently {n} characters. Check for missing or extra characters. |
| hint2 | 输入钱包地址、交易哈希/签名、区块高度或 Token 合约地址，自动识别链与查询类型；存在歧义时由你选择链。 | Enter a wallet address, transaction hash/signature, block height or token contract address. The chain is auto-detected; if it is ambiguous, you choose the chain. |
| hintBlockHeight | 纯数字按区块高度处理（最多 10 位）；交易哈希请输入 64 位十六进制哈希。 | A plain number is treated as a block height (max 10 digits). For a transaction hash, enter a 64-digit hexadecimal hash. |
| hintBtc | 看起来像 BTC 地址：BTC 地址以 1、3 或 bc1 开头，长度 26–62 位，请检查长度与字符。 | This looks like a BTC address: BTC addresses start with 1, 3 or bc1 and are 26–62 characters long. Check the length and characters. |
| hintCardano | 看起来像 Cardano 地址：Cardano 地址以 addr1 开头，请检查长度与字符。 | This looks like a Cardano address: Cardano addresses start with addr1. Check the length and characters. |
| hintCosmos | 看起来像 Cosmos 地址：Cosmos 地址以 cosmos1 开头，长度 45 位，请检查长度与字符。 | This looks like a Cosmos address: Cosmos addresses start with cosmos1 and are 45 characters long. Check the length and characters. |
| hintDoge | 看起来像 Dogecoin 地址：Dogecoin 地址以 D 开头，长度 34 位，请检查长度与字符。 | This looks like a Dogecoin address: Dogecoin addresses start with D and are 34 characters long. Check the length and characters. |
| hintFormats | 支持的格式：BTC 地址（以 1/3/bc1 开头）、LTC 地址（L/ltc1）、DOGE 地址（D）、TRON 地址（T，34 位）、Solana 地址（Base58，32–44 位）、TON 地址（EQ/UQ）、Cosmos 地址（cosmos1）、Cardano 地址（addr1）、Stellar 地址（G，56 位）、XRP 地址（r）、Polkadot 地址（SS58，47–48 位）、NEAR 账户（以 .near 结尾）、0x 地址（42 位）、交易哈希（64 位十六进制）与区块高度（纯数字）。 | Supported formats: BTC addresses (starting with 1/3/bc1), LTC addresses (L/ltc1), DOGE addresses (D), TRON addresses (T, 34 chars), Solana addresses (Base58, 32–44 chars), TON addresses (EQ/UQ), Cosmos addresses (cosmos1), Cardano addresses (addr1), Stellar addresses (G, 56 chars), XRP addresses (r), Polkadot addresses (SS58, 47–48 chars), NEAR accounts (ending .near), 0x addresses (42 chars), transaction hashes (64 hex chars) and block heights (plain numbers). |
| hintLtc | 看起来像 Litecoin 地址：Litecoin 地址以 L 或 ltc1 开头，请检查长度与字符。 | This looks like a Litecoin address: Litecoin addresses start with L or ltc1. Check the length and characters. |
| hintNear | 看起来像 NEAR 账户：NEAR 账户以 .near 结尾，请检查拼写。 | This looks like a NEAR account: NEAR accounts end with .near. Check the spelling. |
| hintStellar | 看起来像 Stellar 地址：Stellar 地址以 G 开头，长度 56 位，请检查长度与字符。 | This looks like a Stellar address: Stellar addresses start with G and are 56 characters long. Check the length and characters. |
| hintTon | 看起来像 TON 地址：TON 地址以 EQ 或 UQ 开头，长度 48 位，请检查长度与字符。 | This looks like a TON address: TON addresses start with EQ or UQ and are 48 characters long. Check the length and characters. |
| hintTron | 看起来像 TRON 地址：TRON 地址以 T 开头，长度 34 位，请检查长度与字符。 | This looks like a TRON address: TRON addresses start with T and are 34 characters long. Check the length and characters. |
| hintXrp | 看起来像 XRP 地址：XRP 地址以 r 开头，长度 25–35 位，请检查长度与字符。 | This looks like an XRP address: XRP addresses start with r and are 25–35 characters long. Check the length and characters. |
| holders | 持有人数 | Holders |
| holdings | 持仓 | Holdings |
| holdingsEmpty | 无 Token 资产 | No token assets |
| moreChains | 更多链 | More chains |
| name | 名称 | Name |
| native | 原生 | Native |
| nativeBalance | 原生币余额 | Native balance |
| nextPage | 下一页 | Next |
| noHash | （无哈希） | (No hash) |
| noQuote | 暂无报价 | No quote |
| noQuoteNote | 全部资产均无可靠报价，因此不显示总估值。 | No asset has a reliable quote, so no total is shown. |
| noTx | 暂无交易。 | No transactions yet. |
| noTxToken | 该 Token 暂无交易。 | No transactions for this token. |
| page | 第 {page} 页 | Page {page} |
| pageLimitNote | 仅展示前 3 页（最新 30 笔）。 | Only the first 3 pages (latest 30) are shown. |
| pendingBlock | 待确认 | Pending |
| prevPage | 上一页 | Previous |
| priceSource | 报价来源 | Price sources |
| queryFailed | 查询失败 | Query failed |
| rawValue | 原始值 | Raw value |
| receiver | 接收方 | To |
| resultTitle | 查询结果 | Results |
| retry | 重试 | Retry |
| sameFormatHint | 注意：ETH 与 BSC（以及 Arbitrum、Optimism、Polygon、Base、Avalanche）共用同一地址格式，同一地址在各链上的余额可能不同。 | Note: ETH and BSC (plus Arbitrum, Optimism, Polygon, Base and Avalanche) share the same address format; the same address may hold different balances on each chain. |
| searchLabel | 搜索地址、交易哈希、区块高度或 Token 合约 | Search address, transaction hash, block height or token contract |
| searchPlaceholder | 地址 / 交易哈希 / 区块高度 / Token 合约地址 | Address / tx hash / block height / token contract address |
| sender | 发送方 | From |
| share | 占比 | Share |
| status | 状态 | Status |
| statusConfirmed | 已确认 | Confirmed |
| statusFailed | 失败 | Failed |
| statusPending | 待确认 | Pending |
| supply | 总供应量 | Total supply |
| supportedChains | 支持的链 | Supported chains |
| switchChain | 切换链 | Switch chain |
| symbol | 符号 | Symbol |
| tabsBalances | 代币余额 | Token balances |
| tabsToken | 代币转账 | Token transfers |
| tabsTxs | 交易 | Transactions |
| time | 时间 | Time |
| token | Token | Token |
| tokenDetail | Token 详情 | Token details |
| tokenSupport | Token 支持 | Token support |
| tokenSupportFull | 完整 | Full |
| tokenSupportNone | 无 | None |
| tokenSupportPartial | 部分 | Partial |
| tokenTransfer | Token 转账 | Token transfer |
| totalValue | 总资产 | Total value |
| tryIt | 试一试 | Try it |
| txCount | 交易笔数 | Transactions |
| txCountLabel | 交易笔数 | Tx count |
| txCountUnavailable | 暂不可用（数据源不提供） | Unavailable (not provided by the data source) |
| txDetail | 交易详情 | Transaction details |
| txHash | 交易哈希 | Tx hash |
| txListUnavailable | 公共 API 不支持该链的地址交易列表；余额为真实链上数据。 | The public API does not support address transaction lists; balances shown are real on-chain data. |
| txTotal | 共 {count} 笔交易 | Total {count} transactions |
| txTotalUnknown | 展示最新 {count} 笔（总数暂不可用） | Showing the latest {count} transactions (total unavailable) |
| txType | 类型 | Type |
| unitPrice | 单价 | Unit price |
| unrecognized | 无法识别的查询 | Unrecognized query |
| unrecognizedBody | {q} 不是可识别的地址、交易哈希、区块高度或 Token 合约地址。 | {q} is not a recognizable address, transaction hash, block height or token contract address. |
| updatedAt | 更新于 | Updated |
| value | 估值 | Value |
| viewInExplorer | 在 {source} 浏览器查看 | View in {source} explorer |
