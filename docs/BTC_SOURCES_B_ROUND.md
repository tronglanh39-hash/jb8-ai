# JB8.ai BTC 数据源 B 轮根治记录（2026-11-28）

> 范围：BTC 免费数据源根治，全程不需付费、不需用户绑卡。本地工作，未部署、未写线上 D1。
> 线上实际走的 BTC 链路是 21 链系统 `lib/chains/utxo.ts`（`createMempoolAdapter`），
> 旧 5 链 `lib/blockchain/btc.ts` 已废弃（健康检查注释亦有说明）；本轮两处都改了，
> 但以后台与线上行为为准的是 `lib/chains` 一侧。
> **本机实测 ≠ Workers 共享出口实测**：以下所有“实测”均指从本开发机出口的 curl /
> Node 直连；Workers 共享出口的表现只能等部署后复测（Blockchair 曾在 Workers
> 出口被 430 限流，本机也曾通，就是明证）。

## 1. 最终数据源清单与回退顺序

```
地址 / 交易 / 区块查询（顺序回退，前一个彻底失败才试下一个；404/400 不回退）：
  ① https://blockstream.info/api        Esplora 兼容，无 Key
  ② https://mempool.space/api         Esplora 兼容，无 Key
  ③ https://btcscan.org/api           Esplora 兼容，无 Key
  ④ https://api.blockchair.com         dashboards API，需单独适配（已实现），无 Key 可 keyless 用
  ⑤ https://blockchain.info            /rawaddr、/rawtx、/block-height?format=json + /rawblock，需单独适配（已实现），无 Key

最新高度（并行竞速，先成功者为准；高度值各源一致，竞速安全）：
  Blockstream /blocks/tip/height ｜ Blockchair /bitcoin/stats ｜ blockchain.info /latestblock
```

顺序回退而非并行竞速的原因：各源余额口径不同（见 §4），竞速会让同一地址的
余额在两次查询间跳变。顺序回退保证主源可用时永远用主源口径。

## 2. 候选源调研（以查到的实际页面为准，2026-11-28）

| 候选 | 端点 | 需 Key | 免费额度 / 限流（来源） | Esplora 兼容性 |
| --- | --- | --- | --- | --- |
| Blockstream Esplora | `https://blockstream.info/api` | 否 | 免费；第三方汇总称约 50 req/s（官方未公布数字，仅作参考） | 原生 Esplora |
| mempool.space | `https://mempool.space/api` | 否 | 免费；**官方未公布数字上限**。官方文档（`mempool.space/docs/api/rest`）原文：限流会被执行，超限返回 HTTP 429，反复超限可被封禁；更高额度需 Enterprise 赞助。第三方说法不一（约 10 req/s 或约 10 req/min），均未证实 | **完全兼容**：官方文档列出 `/address/{address}`、`/address/{address}/txs`、`/tx/{txid}`、`/block-height/{height}`、`/block/{hash}`、`/blocks/tip/height`，与 Blockstream 路径一致，可直接进 fallback 列表 |
| btcscan.org | `https://btcscan.org/api` | 否 | 免费；无公开额度说明（独立运营的浏览器） | **兼容**：实测与 Blockstream 返回逐项一致（见 §3） |
| mempool.emzy.de | `https://mempool.emzy.de/api` | 否 | 免费；无公开额度说明 | 兼容，但**已排除**（见 §3.3） |
| Blockchair | `https://api.blockchair.com` | 可选（见 §5） | 官方文档 v2.0.80：keyless ≤ **1440 次/天**（日计数 00:00 UTC 重置）、硬上限 **30 次/分钟**、软上限 5 次/秒（仅高负载时开启，超限报 435）；超限报 402/429；**多次超限无 Key 会被 430/434/503 拉黑**，有有效 Key 则不会被拉黑、已拉黑的 IP 用 Key 后自动解封。套餐页另写免费试用 1000 次/天“仅几天”，与文档 1440 不一致，以文档为准、试用期后收紧 | **不兼容**：dashboards API（`/bitcoin/dashboards/address\|transaction\|block`、`/bitcoin/stats`），需单独适配（2026-11-26 已实现，本轮只加 Key 拼参） |
| blockchain.info | `https://blockchain.info` | 否（老端点） | 官方定价页（`blockchain.com/explorer/pricing`）：免费档 **3 req/s、300 次/天**（地址与交易端点）。老端点（`/rawaddr`、`/rawtx` 等）实际使用无需注册 | **不兼容**：`/rawaddr/{address}`、`/rawtx/{txid}`、`/block-height/{height}?format=json` + `/rawblock/{hash}`，需单独适配（已实现） |
| BlockCypher | `https://api.blockcypher.com/v1/btc/main` | 否 | 免费约 3 req/s、2000 次/天（第三方汇总） | 不兼容（自有 API 形态），BTC 已有五源覆盖，**未采用**；DOGE 已在用 BlockCypher，与本轮无关 |
| 其他社区 Esplora 实例（mempool.ninja、mempool.bitaroo.net 等，见 stuckbtc.com  relay 清单） | 各自 `/api` | 否 | 无公开额度 | 理论上兼容，但**本轮未逐个实测，未进默认列表**；如后续三源仍不够，可按本文件 §3 的方法实测后从后台加 |

## 3. 本机实测（2026-11-28，curl / Node 直连，非 Workers 出口）

创世地址：`1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa`；创世 coinbase 交易：
`4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b`；
区块高度 0 的哈希：`000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f`。
实测时链尖高度 977863（Blockchair `stats.blocks` = 977864，即高度 + 1，口径一致）。

### 3.1 单次查询

| 查询 | Blockstream | mempool.space | mempool.emzy.de | btcscan.org | Blockchair | blockchain.info |
| --- | --- | --- | --- | --- | --- | --- |
| 地址（余额） | 200，0.86s，`funded 5772159695` sats = **57.72159695 BTC** | 200，1.18s，**同一数值** | 200，1.42s，同一数值 | 200，1.45s，同一数值 | **430**，1.07s（见 §3.3） | 200，1.25s，`final_balance 10773195983` sats = **107.73195983 BTC** |
| 交易（创世 coinbase） | 200，0.60s | 200，1.04s | — | — | **430**，1.20s | 200，0.87s |
| `/block-height/0` | 200，0.66s，正确哈希 | 200，1.25s，正确哈希 | — | 200，0.70s，正确哈希 | **430** | 200，0.80s，正确哈希 |
| 链尖高度 | 200，0.90s，977863 | 200，1.21s，977863 | — | 200，0.62s，977863 | 200（`/bitcoin/stats`），1.26s，blocks 977864 | 200（`/latestblock`），0.93s，height 977863 |

### 3.2 连续 10 次查询（同地址，顺序执行）

| 源 | 结果 | 总耗时 |
| --- | --- | --- |
| Blockstream | 10/10 全 200 | 8.1s |
| mempool.space | 10/10 全 200 | 8.6s |
| mempool.emzy.de | 10/10 全 200 | 15.0s（单次约 1.5s，最慢） |
| btcscan.org | 10/10 全 200 | 11.2s |
| blockchain.info | **9/10**，第 10 次 **429** | 9.4s |
| Blockchair `/bitcoin/stats` | 10/10 全 200 | 11.3s |
| Blockchair dashboards | **0/10，全 430** | 13.5s |

### 3.3 关键发现

- **Blockchair dashboards 在本机已被 430 拉黑**（返回体原文：`Your IP address is
  temporary blacklisted due to exceeding usage of API resources. Please apply for
  an API key by contacting us at info@blockchair.com`），但同一 IP 的 `/bitcoin/stats`
  仍 10/10 通过——拉黑按端点组/用量算，不是一刀切。这正是 Blockchair 只能排第 4
  位、不能当主源的原因；也是 Key 占位存在的意义（有有效 Key 不会被拉黑）。
- **blockchain.info 10 连查第 10 次即 429**，与官方免费档 3 req/s、300 次/天一致；
  它只能当最后兜底，不能提前。
- **mempool.emzy.de 在约 20 次调用后突然全部 429**（`{"error":"rate_limited",
  "message":"Too many requests. Please contact email: emzy@emzy.de ... "}`），
   burst 当时还是 10/10。单运营方社区实例限流很严，**已排除在默认列表外**，
  不建议只凭一次 burst 就采纳某社区实例。
- **分页 bug（本轮顺带修复）**：旧代码用 `/address/{addr}/txs?after=<last_txid>` 翻页，
  实测 Blockstream 与 mempool.space **都忽略该参数**——第 2 页与第 1 页完全重叠
  （Blockstream 25/25 重叠；mempool.space 50/50 重叠）；`?after_txid=` 在 `/txs`
  上同样被忽略。正确的 Esplora 标准分页端点是 **`/txs/chain/<last_txid>`**：
  Blockstream 第 2 页首笔 `622f5282…@976837`、与第 1 页零重叠；mempool.space 与
  btcscan.org 实测一致（btcscan.org 第 2 页首笔同样是 `622f5282…`）。代码已改用
  `/txs/chain/<txid>`（`lib/chains/utxo.ts`，BTC 与 LTC 共用该路径）。
  附带差异：mempool.space 的 `/txs` 第 1 页返回 **50 条**（前 25 条与 Blockstream
  逐项一致，后 25 条继续往旧走），Blockstream / btcscan.org 返回 25 条；代码按
  “取前 10 条、游标取最后一条”处理，两边行为一致，无跳号。
- Esplora 三源的地址余额、交易、区块高度、链尖高度**逐项一致**，mempool.space 与
  btcscan.org 可直接进 fallback 列表，无需单独适配。

## 4. 余额口径说明（不“统一”数字）

- Esplora 三源（Blockstream / mempool.space / btcscan.org）**排除**不可花费的创世
  coinbase：创世地址余额约 **57.72 BTC**（本次实测 57.72159695 BTC）。
- Blockchair / blockchain.info **计入**创世 coinbase：同一地址约 **107.73 BTC**
  （本次实测 107.73195983 BTC）。
- 降级时 `source` 字段写清实际命中的数据源，`notes` 写明“备用数据源的余额统计口径
  与主数据源可能不同（例如创世地址含不可花费的创世 coinbase）”；Esplora 三源内
  回退时 `notes` 写清实际命中的 host（如 `mempool.space`）。绝不改余额数字去凑一致。
- 代码注释位置：`lib/chains/utxo.ts` 文件头、`lib/blockchain/btc.ts` 沿用旧口径说明；
  文档位置：`docs/CHAIN_API.md` §2（BTC）与 §5 第 9 条。

## 5. Blockchair 免费 Key：结论是没有免费自助注册的 Key

官方文档（Blockchair API v2.0.80，`github.com/Blockchair/Blockchair.Support`）原文政策：

- 个人/测试偶尔用、≤1440 次/天：**不需要 Key**。
- 非商业/学术项目 ≤1440 次/天：不需要 Key；超过 1440 次/天须申请 Premium Key（可享
  最高 50% 折扣，合作伙伴最高 100%）。
- **商业项目无论用量都须申请 Premium Key**（合作伙伴最高 10% 折扣）。JB8.ai 是带广告
  与 Affiliate 的商业项目，按政策属于须持 Key 的一类。
- **Key 只能通过付费获得**，没有免费自助注册入口。精确步骤（以官方文档为准）：
  1. 打开套餐页 **https://blockchair.com/api/plans** 选套餐（Pay-As-You-Go 一次性 Key
     $1 / 1000 次，$10 / 10000 次起售，1 年有效；月付 Specialist $25 起；只接受
     **PayPal** 付款，也可用 PayPal 绑定的卡；电汇/加密货币付款须邮件联系）。
  2. 付款后会收到一个**一次性密码**；打开 Premium 控制台 **https://api.blockchair.com/premium**，
     在 “I want to activate an API key I've just purchased...” 表单里输入该一次性密码，
     再填一份个人信息表，即可生成并激活 Key。
  3. 把 Key 填到 **Cloudflare Dashboard → Workers → jb8-ai → Settings → Variables**
     （或 `wrangler secret put BLOCKCHAIR_API_KEY`），变量名 `BLOCKCHAIR_API_KEY`。
     代码只读该环境变量（有 Key 时拼 `?key=` / `&key=`，无 Key 时照常 keyless 参与回退），
     **绝不在代码、文档或聊天记录里写真实 Key**。`.env.example` 与 `wrangler.toml`
     里只有占位注释。
  4. Key 的管理（查用量、续费）同样在 https://api.blockchair.com/premium，用 Key 登录
     “I already have an API key...” 表单；续费需再买一次性延期密码。
  5. 免费替代路径（非自助）：发邮件到 **info@blockchair.com** 申请——非商业/学术项目
     可申请折扣 Key；已被 430 拉黑且自认未滥用时也可通过该邮箱申诉。官方 430 报错信息
     本身也是这样指引的。
- 用 Key 的好处（官方文档）：有有效 Key **不会被拉黑**，且已拉黑的 IP 开始用 Key 后会
  **自动解封**。JB8.ai 若日后 Blockchair 仍频繁 430，买一个 $10 的 Pay-As-You-Go Key
  是最便宜的解法（10000 次，按 1440 次/天 keyless 额度算约等于 7 天量，但 Key 额度
  是按购买量计而非按天，且不受 IP 拉黑影响）。

## 6. 超时与缓存策略

- **每源超时 4 秒**（`lib/chains/utxo.ts` 的 `BTC_ATTEMPT_TIMEOUT_MS = 4000`；D1
  `timeout_ms` 更大时仍以 4 秒为准）。健康源实测 0.6–1.6 秒，4 秒已留足余量；
  任务书示例的 5 秒与 4 秒无实质差别，沿用已有 4 秒常量，不另起新值。
  全败最坏耗时：地址/交易/区块约 3×4s（Esplora）+ 4s（Blockchair）+ 4s
  （blockchain.info）= **20 秒 < Workers 30 秒上限**。最新高度三源并行竞速，每路
  上限 5 秒，失败 1.2 秒后重试一次。
- **失败不阻塞次要查询**：既有行为保留——地址查询里最近交易列表失败时只返回余额
  与交易总数，并在 `notes` 里说明；404/400（地址/交易不存在）不触发回退，直接返回。
  本轮把该规则从适配器层（Blockchair / blockchain.info 之间）延伸到了 Esplora 三源
  内部：`fetchJsonFallback` / `fetchTextFallback`（`lib/blockchain/http.ts`，
  `isDeterministicError`）遇到 404/400 立即抛，不再换下一个 base——三源扩容后若不加
  此判断，主源 404 会被当成可重试错误，备用源 mock/空对象可能被误当成成功。
- **缓存（三层，只缓存成功结果，失败不缓存）**：
  1. `queryChain20` 内存缓存（`lib/chains/index.ts`，`Map`，TTL **30 秒**，按
     `链:类型:查询值:页码:币种筛选` 作 key，覆盖 BTC 地址/交易/区块全部查询；
     命中时 `source` 记为 `cache` 并照常写查询日志）。
  2. API 路由响应头 `Cache-Control: public, s-maxage=30, stale-while-revalidate=60`
    （`app/api/blockchain/route.ts` 已有，Cloudflare 边缘缓存层，与内存缓存同为
     30 秒口径）。这就是任务书说的“等效手段”——**未另写 `caches.default`**：
     OpenNext 的 Node 运行时与本地 `next dev` 下 `caches` 全局对象不存在，直接调用
     会报错；已有的 s-maxage 边缘缓存 + 30 秒内存缓存已达到同样的“减少重复上游调用”
     效果，不再为凑一层 API 而引入运行环境分支。
  3. 各上游自身的响应缓存（Blockchair 文档注明多数响应有缓存，不可控，不依赖）。

## 7. 来源标注

- 地址查询：`source` = 实际命中的数据源（Blockstream / Blockchair / blockchain.info）；
  Esplora 三源内回退时 `notes` 有 `主节点不可用，已自动切换到备用节点 <host>（第 N 个节点）。`。
- 交易 / 区块查询：本轮补齐——之前只有地址查询有该标注，tx/block 的 Esplora 源内
  回退是静默的；现 tx/block 也把 `fallbackNote(tried, base)` 写进 `notes`
  （`BtcTxData` / `BtcBlockData` 新增 `esploraFallbackNote` 字段透传）。
- 降级到 Blockchair / blockchain.info 时 `notes` 首条为
  `主节点 Blockstream 不可用，已自动切换到备用数据源 <label>。` + 口径说明。

## 8. 改动文件

- `lib/chains/config.ts`：`DEFAULT_ENDPOINTS.btc` 由 1 个 base 扩为 3 个；文件头注释同步。
- `lib/chains/utxo.ts`：分页改用 `/txs/chain/<last_txid>`；Blockchair 全部 5 处请求
  （BTC 地址/交易/区块、BTC stats、DOGE stats）经 `blockchairUrl()` 拼 Key 参数；
  tx/block 补 Esplora 源内回退标注；文件头注释更新（回退顺序、超时、Key 政策、分页修正）。
- `lib/blockchain/config.ts`：旧 5 链 `DEFAULT_RPC_URLS.btc` 同步为 3 个 base（该适配器
  已废弃，仅保持一致）。
- `lib/d1.ts`：新库种子 `browser_chains` 的 btc 行同步为 3 个 base（`INSERT OR IGNORE`，
  只影响新库）。
- `lib/blockchain/btc.ts`：**未改**——旧 5 链适配器已废弃，且它只有单 base、无 Blockchair /
  blockchain.info 回退代码（任务书“之前修过三源回退”的说法指的是 `lib/chains/utxo.ts`
  一侧，不是这个文件）；线上行为不受它影响。
- `.env.example`：仅追加 `BLOCKCHAIR_API_KEY=` 占位 + 注释（A 轮的 R2/MFA 内容未动）。
- `wrangler.toml`：仅在注释的服务端密钥清单末尾追加 `BLOCKCHAIR_API_KEY` 一行（未改任何配置值）。
- `docs/CHAIN_API.md`：§1 表格、§1.1（D1 优先提醒）、§2（BTC 方法与口径）、§3（环境变量表）、
  §4（超时 4s 与缓存三层说明）、§5（新增第 9–11 条）同步更新。
- `docs/BTC_SOURCES_B_ROUND.md`：本文件（新建）。
- `lib/blockchain/http.ts`：`fetchJsonFallback` / `fetchTextFallback` 遇 404/400
  立即抛、不换 base（`isDeterministicError`；三源扩容后的必要收紧，见 §6）。
- `tests/chains.test.ts`：404 用例与区块回退用例的 mock 同步为三源前提（404 三源
  都 404；区块回退须三源全败才轮到 blockchain.info）。
- `tests/f1-frontend-wiring.test.ts`：N15 mock `stubMempool` 的游标解析由旧
  `?after=` 查询参数改为 `/txs/chain/<last_txid>` 路径（mock 行为与新代码一致；
  旧参数本就被上游忽略）。

## 9. 测试

- 新增 `tests/btc-sources.test.ts` 13 个单测，全部 mock fetch、不访问真实网络：
  默认端点三源顺序、新旧配置一致、Blockstream 429 → mempool.space、两源 429 →
  btcscan.org、三源 + Blockchair 430 → blockchain.info（107.73 BTC 口径）、tx/block
  回退标注、`fetchJsonWithTimeout` 50ms 超时机制、适配器级真实计时 4s 超时换源、
  `queryChain20` 两次查询第二次零上游请求、分页 `/txs/chain/`（第 2 页不再重复第 1 页）、
  Blockchair 有 Key 拼 `?key=` / 无 Key 不拼、创世口径注释存在（读 `utxo.ts` 与
  `docs/CHAIN_API.md` 源码断言）。
- 本地真实查询验证：本地 `next dev` + 创世地址连续 5 次 `GET /api/blockchain` 查询
  （见父代理汇报里的命令输出；本文件不复述结果，数字以汇报为准）。

## 10. 已知局限

- **本机实测 ≠ Workers 出口实测**。Blockchair 在本机曾通、Workers 曾 430；反过来本机
  现被 430 的 dashboards 在 Workers 出口未必同样被拉黑（Workers 共享出口 IP 与本机不同）。
  部署后必须在**线上**复测：创世地址查询、连续多次查询、各源降级是否如预期。
- **D1 优先于代码默认值**：线上 `browser_chains` 的 btc 行如仍是单 Blockstream URL，
  代码改了也无效——部署清单第 1 条就是同步该行（见 §11）。
- mempool.space 与 btcscan.org 的免费额度均无官方数字承诺；流量上去后仍可能 429，
  届时回退链会接住，但响应会变慢（每多一个源最多 +4 秒）。
- blockchain.info 官方免费档只有 300 次/天，且 10 连查即 429，只能当最后兜底。
- Blockchair 无免费 Key；JB8.ai 按官方政策属商业项目，严格说须持 Key。当前无 Key
  可用时它仍以 keyless 身份参与回退，但日 1440 次上限 + 430 拉黑风险仍在。
- 创世地址余额在不同源之间**永远不一致**（57.72 vs 107.73 BTC），这是口径差异不是 bug，
  不要“修”它。

## 11. 下一步部署清单（部署时按顺序做，本轮未做任何一项）

1. **同步线上 D1**：`PATCH /api/admin/chains/btc`（或直接改库）把 `browser_chains`
   的 btc 行 `rpc_urls` 改为
   `["https://blockstream.info/api", "https://mempool.space/api", "https://btcscan.org/api"]`。
   只改代码不改库，线上仍只走 Blockstream。**新库种子已改，老库不受种子影响。**
2. 部署后线上复测（Workers 出口）：创世地址 `GET /api/blockchain?chain=btc&type=address&query=1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa`
   连续 5 次、交易与区块查询各 1 次，记录各次 `source` / `notes` / 耗时，确认无 429/430。
3. （可选，不阻塞上线）按 §5 买 Blockchair Pay-As-You-Go Key（$10 / 10000 次）并填
   `BLOCKCHAIR_API_KEY` 到 Cloudflare Dashboard；填后线上复测一次 Blockchair 降级路径
   （无 Key 时它可能仍是 430，无法在线上验证其 dashboards 代码路径）。
4. 观察一周：若 mempool.space / btcscan.org 出现 429 导致查询变慢，考虑在后台把
   `browser_chains` 的 btc 行调回两源，或按 §2 末尾的办法实测新的社区 Esplora 实例补位。
