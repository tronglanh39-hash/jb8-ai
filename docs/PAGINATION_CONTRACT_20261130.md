# 分页契约（冻结，2026-11-30，P2-B 前置）

入口签名冻结：`queryChain20(chain, type, value, opts)`（`lib/chains/index.ts`），
`getAddress(address, { page, pages, minTimestampMs, maxTimestampMs })`（`lib/chains/types.ts`）。
冻结后不改签名；UI 的 25 条先览 + View all 由组件层（P2-D）实现，不进适配器。

- 页：`page` 为 1 起的 UI 页；每页固定 10 笔（`PAGE_SIZE = 10`，各链一致）。
  `page` 超过后台上限时钳制到上限（`explorer_tx_max_pages`，默认 10，1–50），不报错、不返回空页。
- 适配器只负责“某一页数据 + 总数/hasMore”：无筛选时返回当页 ≤10 笔；
  扫描模式（`pages > 0`）一次返回第 1..pages 页合并交易，由入口筛选后切页。
- 总数：`txCount` 为上游真实总数；拿不到时为 `null`（未知），绝不编造；
  `null` ≠ 0——真实零值只在上游证明总数为 0 时才写 0。
- 更多：`txHasMore` 仅在上游证明还有更多时为 `true`（多取 1 行探针 / 游标 /
  marker / 总数比较）；无法证明时为 `false`，UI 不展示下一页。
  例外：EVM（Etherscan offset）与 NEAR（per_page）中 offset/per_page 是
  每页条数而非绝对偏移，多取 1 行会错位漏笔，改用下一页探针判定。
  代币转账 `tokenTxs / tokenTxCount / tokenTxHasMore` 同理。
- 失败态 ≠ 真实零值：上游失败时 `txs: [] + txCount: null`，并以 `notes` /
  `notSupported: ["tx-list"]` 如实标注，不静默变空白。
- 游标链（TON lt/hash、SUI GraphQL after、Aptos sequence、Solana before、
  Stellar paging_token、TRON fingerprint、DOGE before）无状态翻页：
  适配器内部按游标逐页走到目标页；深页成本为 O(page) 次上游调用。
- 各链分页机制：EVM Etherscan V2 `page/offset`；Cardano Koios `limit/offset`；
  NEAR NearBlocks `page/per_page`；Cosmos LCD `query + pagination.limit/offset/count_total`；
  Stellar Horizon `cursor/limit`；XRP rippled `marker`；BTC/LTC Esplora `/txs/chain`；
  TRON TronGrid `fingerprint`；DOGE BlockCypher `before`；Polkadot 需 Subscan Key（见下）。
- EVM Key 核实结论（2026-11-30）：**未核实**。仓库只证明代码路径与密钥名占位
  （`ETHERSCAN_API_KEY` / `BSCSCAN_API_KEY`，见 `.env.example` 与 `wrangler.toml` 注释），
  生产 Workers 环境是否真实配置了该 Secret，本环境无 Dashboard / API 权限可查。
  无 key 时 EVM 交易列表走 `notSupported: ["tx-list"]`，不静默变空白。
- Polkadot：Subscan REST 现须 API Key（不再发新免费 Key），无 `SUBSCAN_API_KEY`
  时交易列表如实标注不支持；有 key 时走 `POST /api/scan/transfers`（`page` 0 起，`row=10`）。
- 本契约不含线上实测：上游常 429，验收以 mock 分页测试 + 代码走查为准。
