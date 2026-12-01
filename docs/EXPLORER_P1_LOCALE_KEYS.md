# P1 浏览器轮新增词典 key（explorer.* / home.* / nav.*）

> 约定（沿用 D 组）：**不直接改 `locales/*.json`**，由协调人统一合入
> 9 语言文件。代码中均有英文 fallback，未合入前非英文语言显示英文。
> zh-CN 翻译由本轮提供（供合入时参考）。

| key | en（代码 fallback） | zh-CN |
|---|---|---|
| explorer.incompatFormat | Incompatible: this address format does not match {chain}. | 不兼容：该地址格式与{chain}不符。 |
| explorer.incompatTx | Incompatible: {chain} does not support transaction lookup by hash. | 不兼容：{chain}不支持按哈希查交易。 |
| explorer.incompatToken | Incompatible: token lookup is not supported for {chain}. | 不兼容：{chain}暂不支持 Token 查询。 |
| explorer.incompatTokenUtxo | Incompatible: {chain} is a UTXO chain and has no token contracts. | 不兼容：{chain}为 UTXO 链，无 Token 合约。 |
| explorer.incompatWhy | Why are some chains unavailable? | 为什么有些链不可用？ |
| explorer.spamWarningTitle | Suspicious activity: possible spam tokens / address poisoning | 可疑活动：疑似垃圾币 / 地址投毒 |
| explorer.spamSignalSpamToken | Unquoted tokens with abnormally large, repeating-digit balances: {detail} | 无报价、数量异常大且为重复数字的代币：{detail} |
| explorer.spamSignalDust | Multiple micro inbound transfers: {detail} | 多笔微额入账：{detail} |
| explorer.spamSignalSimilarSenders | Micro-transfer senders have similar addresses: {detail} | 微额转账发送方地址相似：{detail} |
| explorer.spamWarningNote | Do not send funds to these tokens, and always verify the first and last characters before copying an address. This is a heuristic flag, not a blocklist verdict. | 请勿向这些代币转账；复制地址前务必核对首尾字符。本标记为启发式提示，不是黑名单结论。 |
| explorer.spamTokenBadge | Suspicious token | 疑似垃圾币 |
| explorer.copyVerifyAddress | This address was flagged as possible spam / address poisoning. Please verify the first and last characters carefully before using it. Copy anyway? | 该地址被标记为疑似垃圾币 / 地址投毒，使用前请仔细核对首尾字符。仍要复制吗？ |
| explorer.precisionUnavailable | Precision unavailable (raw value shown) | 精度暂不可用（显示原值） |
| explorer.showingOf | Showing {shown} of {total} transactions | 已显示 {shown} / 共 {total} 笔交易 |
| explorer.showingLatest | Showing the latest {shown} transactions (total unavailable — the data source does not provide a count) | 已显示最新 {shown} 笔交易（总数暂不可用——数据源不提供总数） |
| explorer.filtersMatched | Filters applied to the latest {scanned} transactions: {matched} match, showing {shown} | 筛选作用于最新 {scanned} 笔交易：{matched} 笔命中，已显示 {shown} 笔 |
| explorer.loadMore | Load more | 加载更多 |
| explorer.showLess | Show less | 收起 |
| explorer.csvScopeNote | CSV export contains the first 10 matching transactions (page 1 only) with the current filters applied. | CSV 导出仅包含当前筛选下的第 1 页 10 笔交易。 |
| explorer.timezone | Time zone | 时区 |
| explorer.timezoneUtc | UTC | UTC |
| explorer.timezoneLocal | Local | 本地 |
| home.entryExplorer | Explorer | 区块链浏览器 |
| home.entryExplorerDesc | 21 chains: address, tx & block | 21 条链：地址、交易与区块 |
| home.explorer_search_hint | （复用 explorer.enterQueryHint） | （复用 explorer.enterQueryHint） |
| home.explorer_entry | （复用 nav.explorer） | （复用 nav.explorer） |

说明：
- `nav.explorer` 已存在于词典（en "Explorer" / zh-CN "浏览器"），无需新增。
- `explorer.enterQueryHint` 已存在，首页提示复用该 key。
- 旧 key `explorer.txTotal` / `txTotalUnknown` / `prevPage` / `nextPage` /
  `page` 不再被结果页使用（改为 showingOf / showingLatest /
  filtersMatched / loadMore / showLess），保留在词典中即可，无需删除。
