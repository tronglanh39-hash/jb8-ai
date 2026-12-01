# JB8.ai 竞品研究与系统性整改报告

- 日期：2026-11-30
- 范围：区块链浏览器 12 家、博彩评测网站 6 家、平台榜单站 4 家、懂球帝/虎扑 H5 与底部广告通用做法；另含 OKLink 与懂球帝的真机观察（两环境）、第一阶段只读检查（`docs/PHASE1_INSPECTION_20261130.md`，以该文件为准）的差距对照。
- 结论先行：**先出方案，再集体改进。** 本报告是方案，不改代码、不改 D1、不部署。实施按既定五阶段排：浏览器 → Web3 App → 广告+导航语言 → PC/手机回归；Logo 全站替换、俄语修复批次、三篇 Top-5 专题排队在整改之后（见 §8）。
- 详细分报告：浏览器 12 家全文见 `~/workspace/jb8-ai-competitor-explorer-12-20261130.md`（约 82KB）；各组要点存档见 `/tmp/competitor-research/`（group-b、group-b-h5、group-c、group-c-h5、group-d）。

## 0. 方法与证据口径（先读）

- 各组只读公开页面，用 `browser.search` / `browser.open` 文本抓取，未登录、未购买、未改任何东西。**没有真机点击/输入交互**，凡“分步操作”指按页面结构与官方指南还原的可走流程；凡未在抓取文本中直接看到的，一律写“未核实”，不编造。
- **像素级结论一律未核实**：精确按钮尺寸、是否横向溢出、真实触摸大小、键盘弹出时固定元素行为、safe-area 数值、底部广告是否挡操作——文本抓取看不到，需要真机复核才能补。
- **懂球帝手机站两个云浏览器环境均被 Forbidden 拦截**（白底左上角仅一行纯文本“Forbidden”，无任何可交互元素，两次刷新结果相同），底部悬浮广告条无法实地观察。**唯一可用的形态参考是用户 2026-11-30 10:25 发的第一张截图本身**：懂球帝手机页底部有一条黑色悬浮条（懂球帝图标 + “免费下载懂球帝App / 比分直播·进球提醒·完整数据” + 黄色“免费下载”按钮），见 §1.4。
- **OKLink 两环境数据均加载失败**，结论以静态骨架为准：居中 Hero 单搜索框、先链内搜索再全站搜索、地址页单栏卡片、失败态显示 $0/空态易误读为真实零值。两环境截图均为 1919×998 桌面宽度，未能切换为约 390px 手机窄视口，手机专属表现（底部安全区、键盘顶起）无法作答。OKLink 最新区块/交易、链切换列表、搜索类型识别、地址真实持仓与交易列表均未验证成功，见 §1.5。
- 第三方商店 App（OKLink / Tronscan / Blockchair 的同名 App）发布者均为 Blokz.DEV，属第三方封装、非官方，引用时须注明；OKLink 版已于 2024-08 下架。
- 抓取时效：各组抓取于 2026-11-30 02:30 UTC 前后；CoinGecko 榜单页抓取件爬取于 2026-10-31，排名与数字已过期，仅作结构参考；BscScan 首页为 2026-06-11 缓存、Polygonscan 首页为 2026-05-31 缓存、Basescan 首页 129 天前缓存，结构与 Etherscan 同源。

---

## 1. 逐家竞品发现

### 1.1 区块链浏览器组（12 家）

#### OKLink（首要参考）— https://www.oklink.com/zh-hans
- 首页抓取仅得 4 行文本（JS 重型页）：“区块链浏览器查询 | 欧科云链 OKLink”“中心化机构资产看板 / 可视化展现主流交易所资产分布和资金流向”。搜索框、链列表、最新区块/交易在文本抓取中未出现。
- 官网英文首页文案（search 缓存）：“OKLink | The Best Multi-crypto Blockchain Explorer & Search Engine”，副标题 “Intelligent Web3 data platform / Explorer, data analytics, and service provider”，“One explorer, 40 chains”，随后按链列出 Bitcoin / Ethereum / X Layer / Solana / TRON / BNB Chain，每链带市值、24h 交易量、最佳手续费等指标。链数口径冲突：官网称 40+，另有资料称 170+（以官网 40+ 为准，170+ 未核实）。
- 搜索：多家第三方资料一致称“一个搜索框可查交易、区块、钱包地址、智能合约，覆盖 40+ 链”；跨链统一搜索是其公开卖点。自动识别类型、搜索建议/下拉/历史/清空/错误提示：未核实。
- 链切换：无独立“切换链”下拉的直接证据；模式是 URL 按链分流（/zh-hans/eth、/zh-hans/btc）+ 首页“One explorer, 40 chains”可定制链列表（官网有 “Customize” 字样）。是否可搜索链、常用链优先、移动端形态：未核实。
- 地址/交易/区块/代币详情：均未直接打开成功。第三方称有跨链地址视图（同一地址多链活动一次查询）、地址标签库、ERC-4337 UserOp / EntryPoint 详情、代币跨链统一供应量/持有人视图（同一稳定币多链合计）——均为第三方转述，未在抓取中直接看到。
- 分页、筛选、数据来源/更新时间/无数据/故障标注/不支持字段、移动端、广告：全部未核实。
- **可借鉴**：① 一个搜索框跨 40+ 链（先识别格式再定链）；② 链页“全部数据”+ 机构资产看板（交易所资金流向做独立分析模块）；③ 代币跨链统一视图。**不可照搬**：链数口径（40+ 与 170+ 混用）与“全部数据”这类空占位文案；须写清实际覆盖链数与不支持项。

#### Etherscan — https://etherscan.io/
- 首页（2026-11-30 新鲜抓取）：标题 “The Ethereum Blockchain Explorer” → 广告位（文本仅标 “Ad”，紧贴标题下方）→ 概览卡：Ether Price $1,655.98 @ 0.027636 BTC (+0.77%)、Market Cap $202,469,326,032、Transactions 3,879.33 M (21.2 TPS)、Med Gas Price 0.043 Gwei (<$0.01)、Last Finalized Block 26525015、Last Safe Block 26525079 → “Transaction History in 14 days” 图表 → 第二个 “Ad” → 左右双栏：Latest Blocks（6 条：高度、x secs ago、Fee Recipient、txn 数、耗时、奖励 ETH）与 Latest Transactions（6 条：TX# 全哈希、x secs ago、From、To、金额 ETH）。
- 搜索：顶部搜索框，支持地址、交易哈希、区块号、代币名/合约、ENS 名；自动识别（按 0x 长度/纯数字/ENS 后缀分流）；搜索建议有——下拉按 Tokens / Addresses / Name Tags / Labels / Websites 分组，带 logo、价格、verified 标记（接口描述；输入框内行为本身未做真机输入，未完全核实）；历史记录/清空按钮、错误提示：未核实。
- 链切换：本站单链（以太坊主网），无链切换器；多链靠同团队兄弟站（BscScan/Arbiscan/Polygonscan/Basescan 各自独立域名）。
- 地址详情（实测 https://etherscan.io/address/0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae ，EthDev 合约）：顶部 Contract 标签 + 完整地址 + Overview 卡（ETH Balance 4,774.55 ETH、Eth Value $7,906,562.28）；More Info：ContractCreator；Multichain Info：“4 addresses found via”；Tab 分组：Transactions / Internal Transactions / Token Transfers (ERC-20) / NFT Transfers / Other Transactions / Contract / Events / Analytics / Assets / Cards；交易表列：Txn Hash、Method、Block、Age、From、方向 IN/OUT、To、Value、Txn Fee；有 “HIDE LOW VALUE” 开关；每组只先给 Latest 25 条 + “View all transactions / View All” 链接。
- 交易详情（实测 https://etherscan.io/tx/0x6092f23c8139426fce57db5b0e652d74f39c317e92ea8a30b7fbead0978644d1 ）：Transaction Hash 全文、Status: Success、Block、Timestamp “25 secs ago”、From/To、Value 0.0707 ETH ($117.12)、Transaction Fee、Gas Price 0.0407 Gwei、Gas Limit & Usage 29,022 | 29,022 (100%)、Gas Fees（Base/Max/Max Priority）、Burnt & Txn Savings Fees、Other Attributes（Txn Type 2 EIP-1559、Nonce、Position In Block）、Input Data、“More Details: Click to show more / less” 折叠、Private Note（需登录）、Internal Transactions 表、Transaction Receipt Event Logs 表。确认数在本页抓取文本中未直接出现（未核实；区块页有 Status: Unfinalized/Finalized 的区分）。
- 区块详情（实测 https://etherscan.io/block/26525108）：Block Height、Status: Unfinalized、Timestamp、Proposed On（slot 15765149, epoch 492660）、Transactions、Fee Recipient、Block Reward 0.0265 ETH、Total Difficulty: 0、Size: 165,254 bytes、Gas Used 40,507,328 (67.51%)、Gas Limit 60,000,000、Base Fee Per Gas、Burnt Fees、Extra Data、Hash/Parent Hash/StateRoot/WithdrawalsRoot/Nonce、“More Details” 折叠内含 Slot/Epoch/Proposer Index/Blob Tx 等；另有按参与者统计的 Rank 表。
- 代币详情（实测 https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7 ，USDT）：Max Total Supply 80,284,169,409.65 USDT、Holders 15,499,064、Price $0.999369、Onchain Market Cap $80.23B、Circulating Supply Market Cap $173.58B、24H Volume $34.74B、Market Data Source 标注 CoinMarketCap；合约信息（TetherToken、编译器 v0.4.18、Optimization No、License -NA-）、ABI 全文。精度（decimals）在 ABI 内可推，未在概览卡直接看到（未完全核实）。
- 分页：地址页明确 “Latest 25 from a total of …” + View All 进独立列表页；API 文档用 page + offset 分页。前端列表页是否真实请求新数据、页码/总数/每页条数是否准确：未核实（仅证实“先给 25 条、再进全量页”的两级模式）。
- 筛选：站内 Advanced Filter（API 文档为证）：可按 from/to、起止区块、sort asc/desc、合约地址过滤普通/内部/ERC-20/721/1155 转账。页面级筛选控件未直接看到（未完全核实）。
- 数据来源/更新时间：价格/市值未标来源（代币页市值标了 CoinMarketCap）；时间全部用相对时间（x secs ago / x days ago）。不支持字段以 “-NA-”（License）、空白字段呈现，未见“不支持”字样。
- 移动端：文本抓取为桌面版结构。间接证据：手机截图（facebook.com 帖文，2026-10-21）显示移动端为单列卡片（顶部 logo + Sign In + 汉堡菜单、搜索框、Sponsored（eToro）、概览卡纵向堆叠、14 天交易历史图）；实测文章（kriptometa.com，2026-09-24）称同一 USDT 交易页在 390px 宽度下“无横向页面溢出”，交易哈希多行换行，状态与区块信息仍可读，但数据卡片、赞助区与 Cookie 提示拉长了纵向阅读路径，首屏实际记录空间被压缩。表格在手机上如何处理：未直接核实。
- 广告：首页两处 “Ad” 标记（标题下、图表上方）；交易页有 “Sponsored:” 栏；地址页有 “Sponsored” 文案。另据 flexe.io：Etherscan 卖首页横幅、搜索广告、头部文字广告（CPM）、按钮广告、Newsletter 位；BscScan/Basescan 广告走同一投放表单。广告是否挡操作：未核实。
- **可借鉴**：① 地址页 Tab 分组 + 先给 25 条再进全量页的两级模式；② 交易页 “More Details” 折叠（核心字段在上，高级字段折叠）；③ 标签即入口（Titan Builder、Circle: USDC Token 等名称标签）+ 余额美元价值并列。**不可照搬**：首页双 “Ad” 与交易页 Sponsored 的密度与位置；JB8.ai 广告须单一定位、标赞助、不挡操作。

#### BscScan — https://bscscan.com/
- 首页（2026-06-11 缓存，171 天前）：与 Etherscan 同模板，仅指标换成 BNB：BNB Price $599.19 @ 0.009532 BTC (+1.18%)、BNB Market Cap on Bsc $65.19B、Transactions 13,237.44 M (237.8 TPS)、Med Gas Price 0.1 Gwei、Latest Block 103623043 (0.45s)、Voting Power 25,657,658.91 BNB → “BNB SMART CHAIN Transaction History in 14 days” → “AdAdAd”（三处广告标记连写）→ Latest Blocks（6 条：高度、x secs ago、Validated By Validator: BNBEve/Turing (Consensus)、txn 数、耗时、奖励 BNB）→ Latest Transactions（6 条）。
- 搜索同 Etherscan 模板（合约地址、交易哈希、钱包地址、代币名）；自动识别是；建议/历史/清空/错误：未核实。链切换：无（单链站）。
- 地址/交易/区块/代币详情：未直接打开新页；据指南：BNB 余额、BEP-20 持仓、NFT、交易历史、内部交易；代币页含 Total supply、Holders、Contract address；交易详情含发送/接收地址、金额、Gas 费、区块高度、确认状态、时间戳、合约交互、内部交易、BEP-20/721/1155 转账；区块含验证者（Validator）字段为 BNB 特色。实测抓取未覆盖，写未完全核实。
- 分页、筛选、数据来源：未核实（同 Etherscan 模板推断，未实测）。
- 移动端：Instagram 手机录屏（2026-04-25）显示代币页在手机上为单列，顶部有 bc.game 赞助横幅；另一手机截图（2026-11-23）显示代币页 Overview/Market/Other Info 纵向堆叠 + Transfers/Info/Contract/Analytics/Cards Tab。表格处理细节未核实。另据评测：BscScan 移动端可用性 8.4 分（权重 15%），缺点为 “Heavy ads and bot checks”（广告重、机器人验证多）。
- 广告：首页实测 “AdAdAd” 三处；代币页顶部有赞助横幅（bc.game 200% 存款红利、Jack.com 等）。是否明确标 “Sponsored”：首页文本仅标 “Ad”，代币页截图未看清标注（未完全核实）。
- **可借鉴**：① 区块行突出验证者（Validated By + 共识标签）；② 14 天交易历史图 + TPS/最新块/投票权同排概览；③ 代币页 Overview/Market/Other Info 三段式。**不可照搬**：首页 “AdAdAd” 三连广告与代币页赌场横幅；以及与 Etherscan 完全相同的版式。

#### Tronscan — https://tronscan.org/
- 首页（2026-11-29 05:05 UTC 抓取成功，110 行，含大量 “-” 占位）：顶部 Blocks 列表（#88418089 OKCoinJapan、#88418088 Binance Staking 等，每块：2 mins ago、444 Transactions、8 TRX、128 TRX、30.84 TRX 等）→ “More” → TVL 表（Project/Category/Total Value Locked/Change 24h：TRX Staking $13.52B、JustLend $6.02B、USDD、Just Cryptos、SUN.io 等）→ 热门代币表（# / Token / Transfer Volume Yesterday / Transfers Yesterday / Market Cap：USDT $12.15B、USDD、TRX、JST、BTT）→ TRON USDT 专区（7 天转账量 $169.1B、7 天转账 15,797,533、总供应 94,207,320,125、持有人 77,430,276、昨日活跃账户 909,815）→ Charts（Active Accounts Yesterday 4,532,415 −9.96%、Revenue Yesterday $5,693,018、Revenue 30d $206.97M）→ View More Data。搜索框在文本抓取中未出现（JS 导致），位置未核实；多份指南一致称首页顶部有单一通用搜索栏。
- 搜索：单一通用搜索栏，粘贴 TxID（64 位 hex）、T 地址（Base58，以 T 开头）、区块号、代币名，系统自动识别类型进对应页（三份指南一致）。建议/历史/清空/错误提示：未核实。
- 链切换：无（单链 TRON；主网/ Nile 测试网分域名）。移动端：据 Gate Learn，移动版 2025 年完全重做，针对手机优化（手势导航、交易确认与价格提醒推送、离线模式、二维码增强扫描）——文字宣称，未做真机验证。
- 地址详情（实测为 Nile 测试网地址页缓存，主网结构相同）：顶部 Account + 地址（中间截断显示两段）→ Latest Activity / Created on（UTC 绝对时间）→ Assets 总额 $5,118.66 → 明细表：TRX Available 1,230.88 TRX、TRX Staked 0、Transactions 191、Transfers 65 (33/32)、Energy Available 0/0、Bandwidth 600/600、Votes 0/0、Unclaimed Voting Rewards 0 TRX → Tab：Tokens(3) / DeFi(0) / NFTs(0) / Approval(1) → 代币金额列表 → 转账表（Txn Hash / Block / Age / From / To / Amount / Token，含 +/− 方向与 USDT 合约简写）。另有 Resources Tab（Energy/Bandwidth）与质押/投票入口（需连接 TronLink/Ledger 钱包）。
- 交易详情（据三方指南一致）：Hash、Result（Successful / OUT_OF_ENERGY 等失败原因）、Status（CONFIRMED / UNCONFIRMED）、Block & Time（UTC）、Resources Consumed & Fee（Energy、Bandwidth、烧掉的 TRX）、Owner Address、Contract Address、Token Transfers。确认数以 Status CONFIRMED/UNCONFIRMED 代替数字确认数，未见数字（未核实）。
- 区块/代币详情：完整字段未直接打开（未核实）。
- 分页（实测，Nile 地址页）：“A total of 58 TRC20 transfers”“A total of 302 TRC20 transfers”，页码 1-2-3-4-5-…-16 + “20 / page” + “Go to Page” 跳页框。属真实分页器（带总数与每页条数），但是否每次翻页真实请求新数据：未完全核实；筛选后是否回第一页：未核实。
- 筛选（实测，地址转账表顶部）：All / TRC20 / TRX / TRC721 / TRC1155 / TRC10 按代币标准过滤；另有“按代币下拉过滤交易记录”。时间/方向/状态/金额筛选：未在抓取中看到（未核实）。
- 数据来源/更新时间：时间用 “x days ago” 相对值 + 部分 UTC 绝对时间；价格/TVL 未标来源。无数据时显示 “(0)” 计数与空表。
- 广告：首页抓取文本中未见广告；是否投放：未核实。
- **可借鉴**：① 交易页 Result + Status 双字段（Successful + CONFIRMED 才算到账）；② 地址页资源卡（TRX 可用/质押、Energy/Bandwidth、投票/未领奖励）——链原生资源可视化；③ 转账表按代币标准过滤 + 20/页 + 跳页框。**不可照搬**：把质押/投票/连接钱包的操作入口与只读查询混在同一页；JB8.ai 浏览器只做只读查询，操作入口须隔离或不做。

#### Solscan — https://solscan.io/
- 首页（2026-11-30 抓取仅 8 行，JS 重型）：SOL Supply 638,407,024.68、Circulating Supply 592,485,269.65 SOL (92.81%)、Non-circulating 45,921,755.03 (7.19%)、Current Epoch 1,100（91.26%、Slot Range、Time Remain 0d 2h 14m 18s）、Network Transactions 568,959,073,452、Block Height 453,606,540、Slot Height 475,594,269、TPS 1,860.05、Avg Fee、Total Stake 424,119,683.5 SOL、Current Stake 99.97%、Delinquent Stake 0.0317%。
- 搜索：顶部/中央搜索框，自动识别：交易签名（约 88 字符）、地址（32–44 位 Base58）、代币名或代码、.sol 域名（SNS 解析）。输入代币名会出多个同名候选建议（明确提示假币风险）。历史/清空/错误提示：未核实。
- 地址详情（实测，多页 search 缓存一致，例 https://solscan.io/account/CxCTVjvgK3bWcgavMKo8PushR8ycw1atrWiSTruZrdtT ）：顶部 SOL 价格（$69.34 −5.25%）→ Account + 完整地址 + Tip 按钮 → Overview 卡：Total Value $33.73、SOL Balance 0.108346742 ($7.51)、Token Balance 345 Tokens ($26.21)、1.79M SPL Token (~$15.28) → More info：Owner（System Program）、isOnCurve True、Stake 0 SOL、Tags、Funded by / Funding out（767 accounts, View）、Misc、Personal label（需登录添加）→ 下方交易表列 Signature / Time / Action / By / Tokens / Value (SOL) / Program；Action 含 Transfer、Swap、Sell、Pool: Create、Position: Open、burn_tokens、migrate 等可读动词；另有 “Spam Dusting” 标签。Tab 结构（官方信息中心）：Transactions / Transfers / Activities（DeFi Activities、NFT Activities）/ Balance Changes / Portfolio（Tokens / Positions / NFTs / Domains）三段式。
- 交易详情：未直接打开。据指南：状态（成功/失败置顶）、签名、Slot、发送/接收、金额、费用（基础费 + 优先费，例简单转账 5,000 lamports = 0.000005 SOL）、指令列表、TX Map 图。确认数：Solana 用 Slot/确认机制，数字确认数未核实。
- 区块/代币详情：代币页据指南：供应量、持有人、转账、市场数据，须以 mint 地址为准（同名假币多）。区块页未直接打开（未核实）。
- 分页（实测，地址页底部）：“Show [ ] per page”“Item 1 to 10”——带当前范围与每页条数选择器；总数表述未在抓取中看到（未完全核实）；是否真实请求新数据：未核实。
- 筛选：地址页底部横幅：“Full historical data is now indexed, including raw and decoded transactions. Use filters to see exactly what you need.”——筛选存在，但具体筛选项未在抓取中看到（未核实）。
- 移动端：手机截图证据较多（facebook.com 帖文）：深色模式，顶部 SOL 价 $102.33 (+0.04%) 与平均费；主区 190.44K transfers；表格列为 Signature / Time / Action，行内签名截断，右侧蓝色 TRANSFER 按钮；账户页 Tab 为 Transactions / Transfers / Activities / Balance Change，转账列表 63.83K 笔，列 Amount / Value / Token / Program；钱包总览 Total Value $552,873.60、SOL Balance 104.487405888、Token Balance 7 tokens；底部有 Cookie 同意弹窗（“Got it!” 按钮）。表格在手机上仍为表格（列精简），未见卡片化；是否横向滚动：未核实。一段手机录屏中“赌场广告 bc.game 与 Stake 覆盖在界面上”（悬浮覆盖还是页内横幅、能否关闭、是否挡操作：未完全核实）。移动端分页截图实测 “Page 1 of 100”。
- 广告：地址页抓取文本中出现 “Ad” 标记（Overview 与交易表之间一处）。是否标 Sponsored、是否挡操作：未核实。
- **可借鉴**：① 地址页 Total Value / SOL Balance / Token Balance 三数并列 + Portfolio（Tokens/Positions/NFTs/Domains）；② Action 列用可读动词而非原始指令哈希；③ 底部 “Item 1 to 10 + 每页条数选择” 的轻量分页器。**不可照搬**：同名代币多候选只靠列表呈现、无假币强提醒的做法；JB8.ai 须以合约/mint 地址为准并显式提示同名风险。

#### Blockchair — https://blockchair.com/
- 首页（2026-11-29 抓取成功，1,450 行）：标题 “Blockchain explorer, analytics and web services”“Explore data stored on 48 blockchains” → AI 助手 Cuborg 浮层 → 48 条链的卡片墙，每卡：链名、币价、币种、Latest block（高度 + x seconds/minutes ago）、Average fee（美元）；无数据时写 “N/A”（如 Beacon Chain、Galactica EVM 的 Average fee 为 N/A）。无传统“最新区块/最新交易”双栏——首页即链选择墙。
- 搜索：中央搜索框，一个框查 48 链：粘贴交易哈希/钱包地址/区块号/区块哈希，系统按格式自动识别链（BTC 64 位 hex、ETH 0x 开头；识别不出时可点搜索框旁下拉手动选链）。建议/历史/清空/错误：未核实。
- 链切换：首页本身就是链墙（48 卡片，无下拉）；进入链内页后 URL 按链分流（/bitcoin、/ethereum…）。无“可搜索的链下拉”，链墙即选择器；常用链是否优先：卡片顺序为 Bitcoin、Ethereum、Aptos、Arbitrum One… 未证实按热度排序（未核实）。
- 地址详情：未直接打开。据指南：余额、Total received、Total sent、首/末交易日期、UTXO 集、交易历史（可按日期过滤）；ETH 地址页另有 ERC-20 持仓、合约创建者/创建交易。
- 交易详情：未直接打开。据指南：状态（confirmed/pending）、区块高度与时间戳、总转账额、手续费（聪/BTC、费率 sat/vbyte）、全部输入输出地址；ETH 页另有 value、fee、gas used/limit、gas price、nonce、内部调用、ERC-20 转账、事件日志。确认数：据指南有确认数（可作过滤条件）。
- 区块/代币详情：未直接打开。据指南：矿工/验证者地址、时间戳、大小、交易数、总费用、全部包含交易；代币为 ERC-20 合约页（名/符号/精度）。
- 分页（实测，交易列表页底部，https://blockchair.com/bitcoin/transactions ）：“1,372,987,786” 总数 + “more rows” + “Get this dataset in .tsv format”——总数为全链交易总数量级，表体每次约 10 行。页码器本身未在抓取中看到（未完全核实）；是否真实请求新数据：未核实。
- 筛选（最强，第三方一致 + 官方文档口径）：列表页右上 “Filters” 打开侧边栏；也可用 URL 查询串（可收藏/分享），例 `blockchair.com/bitcoin/transactions?q=value(10000000000..),time(2026-06-13..)`；可筛：金额范围（原生单位或 USD）、日期时间范围（小时精度）、费率（sat/byte 或 Gwei）、输入/输出数、交易类型（coinbase/SegWit/taproot；合约创建/代币转账）、区块高度范围、确认数；另支持排序（s=）、聚合（a=，类 SQL GROUP BY，beta）、每页最多 100 行、offset 上限 10,000、每查询最多 5 个过滤 + 2 个排序。筛选后是否回第一页：未核实。
- 数据来源/更新时间：每卡标 “x seconds ago”；无数据明确写 “N/A”，是十二家中唯一在抓取中直接看到 “N/A” 标注的。另有隐私卖点：可用 Tor、无需账号。
- 移动端：两份资料冲突——datawallet 评测称“无专用原生 App，但浏览器完全响应式，在移动浏览器中运行流畅”；learncrypto 旧评测称“在手机上试过，肯定不是为移动浏览优化的”。均为定性表述，无像素/截图证据；移动端布局未核实。
- 广告（实测，交易列表页顶部）：连续四条赌场广告（Win 8.88 BTC / Claim 18.8 BTC CYBET / Win 20 BTC / Claim 10 BTC BC.GAME / Get 250K Coins Stake），每条带多行卖点，广告在表格上方堆叠，未见 “Sponsored/Ad” 标注文字（抓取文本中无标注，写“未见标注”而非“无标注”）。是否挡操作：未核实。
- **可借鉴**：① 筛选最强：金额/时间/费率/类型/高度/确认数 + URL 查询串可收藏分享（q=/s=/a=）；② 首页 48 链卡片墙（每卡币价+最新块+平均费）——多链总览一屏可比；③ 无数据明确写 “N/A”，不支持不留白、不编数。**不可照搬**：交易列表页顶部四条无标注赌场广告堆叠；JB8.ai 广告必须标赞助且与数据表分离。

#### Arbiscan — https://arbiscan.io/
- 首页（2026-11-17 缓存）：与 Etherscan 同模板 + Arbitrum 特色：ETH Price、Arbitrum Price $0.132149、Latest Block 525,146,118 (0.29s)、Transactions 2,948.37 M (16.5 TPS)、Latest L1 Batch 1.38 M、14 天交易历史图、Latest Blocks（每块仅 2–5 txns，0–1 秒）、Latest Transactions；独有模块 **Latest L1→L2 Transactions**（Block#、L1 Tx#、L2 Tx# 对照）与搜索建议区的 Trending Tokens（USDC $0.999631、USDT0、AIShib…带合约地址）与 Trending Addresses、Pages 快捷入口（Multichain API、Gas Tracker、Advanced Filter、Token Flow Visualizer、Input Data Decoder）。
- 搜索：顶部搜索框，支持地址、代币、合约、交易、区块；建议下拉含 Trending Tokens/Addresses（实测有该分组与 “Navigate, Close, Enter” 键盘提示）。自动识别：同 Etherscan 系，是。历史/清空/错误：未核实。
- 地址/交易/区块/代币详情：未直接打开；据指南：ETH 余额及美元价值、代币余额；交易按类型分 Transactions / Internal Txns / ERC-20、721、1155 Token Txns；交易详情含哈希、状态、区块、时间戳、发起/目的地址（或交互合约）、Gas 费；区块含高度、时间、交易数、Gas 用量；L1 Batch 字段为 L2 特色。
- 分页、筛选：未核实（同模板推断 25 条先览 + View all，未实测；Advanced Filter 入口实测存在，具体筛选项未核实）。
- 移动端：未核实（无手机截图、无移动端文字证据；同 Etherscan 模板，移动端大概率同为单列堆叠 + 汉堡菜单，但属推断，写未核实）。coinblocklab 对比矩阵记 Arbiscan Mobile App 为 ❌（无 App）。
- 广告：首页抓取文本中未见 “Ad” 标记；是否投放：未核实。
- **可借鉴**：① L1→L2 交易对照模块（L1 Tx# ↔ L2 Tx#），L2 浏览器必备；② 首页搜索建议区 Trending Tokens / Addresses（带合约地址，防同名）；③ Pages 快捷入口（Gas Tracker / Advanced Filter / Token Flow Visualizer / Input Data Decoder）。**不可照搬**：Etherscan 系整套视觉与文案；只借结构，不抄样式。

#### Polygonscan — https://polygonscan.com/
- 首页（2026-05-31 缓存）：同 Etherscan 模板：POL Price $0.09、POL Market Cap on Polygon $965,197,385、Transactions 7,405.06 M (97.8 TPS)、Med Gas Price 282.763 Gwei (<$0.00001)、Latest Block 87,699,297 (1.75s)、14 天交易历史、Latest Blocks（Validated By 0x25B9…、146 txns in 2 secs、21.73 POL 奖励）、Latest Transactions。原生币已由 MATIC 改为 POL（2024-09-04 1:1 迁移）。
- 搜索：支持交易哈希、钱包地址、合约地址、区块号、代币名/代码；自动识别是；建议/历史/清空/错误：未核实。链切换：无（单链 Polygon PoS，chain ID 137）。
- 地址/交易/区块/代币详情：未直接打开；据指南：POL 余额及美元价值、其他代币价值、交易按 Transactions / Internal / ERC-20 / ERC-721 / ERC-1155 分组；另有 Token Approval Checker（查授权并可撤销，需连钱包）；交易详情含哈希、状态、区块、时间、发起/目的地址、金额、方法、Gas 费（POL 计价）；区块含验证者与 Gas；代币页含持有人、转账、总供应、源码（已验证时）。
- 分页、筛选、数据来源、移动端、广告：未核实。
- **可借鉴**：① 原生币迁移（MATIC→POL）后全站统一口径的做法；② Token Approval Checker（查授权并可撤销）作为地址页增值工具；③ 区块行同时给验证者、交易数、耗时、奖励四要素。**不可照搬**：与 Etherscan 相同的模板化首页；JB8.ai 须有自己的首页信息优先级（搜索+链选择优先）。

#### Basescan — https://basescan.org/
- 实际打开验证：直接 open https://basescan.org/ 返回 HTTP 403 access denied（本次唯一直接打开失败的站）；首页与地址页证据来自 browser.search 返回的 basescan.org 缓存文本（多次抓取一致，129 天前首页 + 13–113 天前地址页）。
- 首页（search 缓存）：同 Etherscan 模板 + L2 特色：ETH Price $1,864.50、Market Cap $235.8B、Latest Block 49,032,230 (2.00s)、Transactions 7,035.07 M (75.7 TPS)、Latest L1 Txn Batch 2.32 M、Latest L1 State Batch 12086、BASE Transaction History in 14 days、Latest Blocks。另有 Deposit Txns / Withdrawal Txns 为 Base 特有 Tab。
- 搜索：同 Etherscan 系；支持地址、哈希、区块、代币、.base.eth 域名（地址页实测 az-blockchain.base.eth、wassa.base.eth、iamcoded.base.eth 均可解析）。自动识别是。建议/历史/清空/错误：未核实。
- 地址详情（实测，search 缓存多页，例 https://basescan.org/address/0x446a3e8dea79f232ebf35010b39578c30c8e7f94 ）：顶部域名 + 完整地址 + “Sponsored” 栏 → Overview：ETH Balance 0.00434 ETH、ETH Value $8.34 (@ $1,919.38/ETH)、Token Holdings：ERC-20 Tokens (42) → Multichain Info：“6 addresses found via” → Tab：Transactions / Internal Transactions / Deposit Txns / Token Transfers (ERC-20) / NFT Transfers / Other Transactions / Analytics / Assets / Cards New → 交易表列 Transaction Hash / Action / Block / Age / From / 方向 / To / Amount / Txn Fee，Action 为可读动词（Swap、Approve、Claim、Mint、Bridge、Deposit Native、Execute、Check In、Vote…），并有 “Latest 25 internal transactions (View All)” 与 “View all transactions”。另有合约页 “Latest 25 from a total of 1,083 transactions” 的总数表述。
- 交易/区块/代币详情：未直接打开（未完全核实）。分页：地址页 “Latest 25 from a total of N” 两级模式实测；翻页器本身未核实。筛选：未核实。
- 广告：地址页实测 “Sponsored” 栏（文案 “Explore a diverse range of leading cryptoassets and trade them alongside stocks, ETFs, and more.” + Authority 字样），位于地址与 Overview 之间；首页广告未核实。是否挡操作：未核实。
- 移动端：未核实。
- **可借鉴**：① 地址页 Action 列可读动词 + .base.eth 域名解析展示；② Deposit / Withdrawal Txns 独立 Tab（L2 桥接交易单独分组）；③ “Latest 25 from a total of N” 的总数表述。**不可照搬**：地址页顶部 Sponsored 栏夹在地址与余额之间；JB8.ai 赞助位不得插在核心数据之间。

#### Snowtrace — https://snowtrace.io/
- 首页（2026-11-30 新鲜抓取，20 行，JS 重型）：标题 “Snowtrace Multichain Explorer / Transactions, tokens and contracts across the Avalanche chains” → AVAX Price $6.38 @ 0.00010622 BTC (−0.88%)、Market Cap $2.85B、Transactions、Med Gas Price、Burnt Fees 5.17M AVAX、Transactions · daily 1,064,516 (+18.7%, Nov 29, 2026 vs previous day)、Full chart →、交易流（每条：x secs ago + 代币图标 + 🔥 金额）。注意：原 Etherscan 驱动的 Snowtrace 已于 2023-11-30 停用，现由 Routescan 运营，首页自称 Multichain Explorer（跨 Avalanche 各链/Subnet/L1），不再是纯 C-Chain 单链站。Latest Blocks / Latest Transactions 双栏在文本抓取中未出现（未核实）。
- 搜索：搜索框粘贴交易哈希后选匹配交易进详情；支持地址、代币、合约。自动识别：未直接证实（未完全核实）。建议/历史/清空/错误：未核实。
- 链切换：有——多链形态：首页即 Multichain，交易页明确标 Blockchain：C-Chain (43114)，URL 带 ?chainId=43114。是否可搜索链、常用链优先、移动端形态：未核实。
- 地址详情：未直接打开；据指南：AVAX 余额、代币持仓、交易历史；Routescan API 支持地址余额、ERC-20 与 NFT 持仓。
- 交易详情（实测，search 缓存多页，例 https://snowtrace.io/tx/0xc466bcf6ad84684dfcde274f5701b41466ccfd4a170089111c292dd28da27a3b?chainId=43114 ）：Transaction Details、Blockchain C-Chain (43114)、Transaction Hash 全文、Status Success、Block 7,358,042 + 90,005,090 Block Confirmations（确认数以大数字直接给出，为其特色）、Timestamp “5 y ago (Nov-24-2021 7:56:13 AM UTC)”（相对 + 绝对 UTC 并列）、From、Interacted With (To)（带标签如 Multichain: Deployer / Router V4 / Binance / Betswap.gg）、ERC-20 Tokens Transferred N、Value 0 AVAX $0.00、Transaction Fee（AVAX + 美元）、Gas Price（nAVAX + 换算）。事件日志：未在抓取中看到（未核实）。
- 区块/代币详情、分页、筛选、数据来源：未直接打开/未核实。
- 移动端：未核实（两次检索均无移动端文字或截图证据；Routescan 多链新版首页为 JS 重型，文本抓取仅 20 行）。
- 广告：首页抓取文本中未见广告；交易页缓存顶部有一条 Avalanche Helicon 升级公告横幅（非商业广告，属站内公告）。商业广告是否投放：未核实。
- **可借鉴**：① 交易页确认数直接给大数字（90,005,090 Block Confirmations）+ 时间相对与绝对 UTC 并列；② 交易页首行标 Blockchain: C-Chain (43114) + URL ?chainId=，链归属永不含糊；③ 首页 Multichain 定位 + 日交易量同比（1,064,516，+18.7% vs previous day）。**不可照搬**：Etherscan→Routescan 换基建后新旧两套 URL/字段并存的混乱（?chainId= 有时有有时无）；JB8.ai 链参数须全站统一。

#### NearBlocks — https://nearblocks.io/
- 首页（2026-10-27 缓存抓取，187 行）：标题 “The NEAR Blockchain Explorer” → Latest Blocks 卡片流（高度 221,892,582、a few seconds ago、14.44 Tgas、Author staked.poolv1.near、4 txns；连续 10 块）→ “View all blocks” → Latest Transactions（表头 From/To 为主，哈希/金额在抓取中多为空占位）→ “View all transactions”。搜索过滤器选项在抓取尾部实测：“All Filters, Txns, Blocks, Addresses, Tokens, MT Tokens, NFT Tokens, Access Keys, Receipts”。无币价/市值/TPS 概览卡（与 EVM 系差异最大的一点）；NEAR 账户为人类可读名（*.near）是其根本差异。
- 搜索：按上述过滤器分类型搜索；支持 Txns/Blocks/Addresses/Tokens/MT/NFT/Access Keys/Receipts。自动识别：未直接证实（未完全核实）。建议/历史/清空/错误：未核实。
- 链切换：无（单链 NEAR；但有语言版本路径 /vi、/zh-hk，属语言切换非链切换）。
- 地址详情（实测，search 缓存，例 https://nearblocks.io/address/staking4all.poolv1.near ）：NEAR Account: staking4all.poolv1.near → Overview：Balance 2,881.302671、Value $4,638.90 @$1.61、Tokens、Information：Staked Balance 1,189,454.877657、Storage used 437.59 kB、Created 6 years ago at txn ADX3… → “More than 13,796 transactions found” + CSV Export → 交易表列 Transaction Hash / Method / Deposit Value / From / 方向 IN/OUT/SELF / To / Block，Method 为可读动词（ping、unstake、deposit_and_stake、withdraw、TRANSFER、ADD_KEY、DELETE_KEY、act_proposal、add_proposal、Batch Txn）。
- 交易详情：未直接打开；据表结构应有哈希、方法、存入值、收发、区块。状态/费用/确认数：未核实。
- 区块详情：首页仅见高度/时间/Gas（Tgas）/作者（验证者池名）/交易数；完整字段未直接打开。代币详情：Tokens/MT/NFT 三类，字段未核实。
- 分页：地址页有 “More than N transactions found” 总数表述 + “View all transactions”；翻页器本身未核实。
- 筛选：首页过滤器（Txns/Blocks/Addresses/Tokens/MT/NFT/Access Keys/Receipts）实测；交易列表是否支持时间/方向/状态/金额筛：未核实。
- 移动端：有开源 PR 级移动端证据（https://github.com/Nearblocks/nearblocks/pull/1468 ，2026-05-23 合并，标题 mobile UI polish and layout standardization）：PageHeading 在手机上堆叠、隐藏 API 徽章、收紧边距；Header 的主题 + 网络选择移入全宽移动下拉；首页最新区块/交易在手机上只显示 4 行，From/To 列对齐；分析热力图在手机上横向滚动；下拉/弹出框用 collisionPadding 保持在视口内；交易/区块总览内容贴边、哈希行内复制；详情卡统一为列表卡片模式，哈希行用 `min-w-30 break-all` 换行 + 行内 flex 复制图标，移除固定高度 wrapper（此前在手机上会错位复制图标、破坏换行）；操作卡在手机上用小图标、无行内复制按钮、方法名用 code 包裹换行。以上为已合并代码的文字描述，未做真机验证渲染效果。性能与流量（hypestat.com）：桌面 91.62% vs 移动 8.38%；移动速度指数 40（Poor），LCP 移动 5.2s、INP 500ms、FCP 2.7s；即移动端流量占比低且加载慢，属反面教材。
- 广告：首页与地址页抓取文本中未见广告；是否投放未核实。
- **可借鉴**：① 人类可读账户名（*.near）为第一标识，地址页 Balance/Value/Staked/Storage/Created 五要素卡；② 交易表 Method 列可读动词 + CSV Export（全量历史导出）；③ 首页搜索过滤器按实体类型分（Txns/Blocks/Addresses/Tokens/MT/NFT/Access Keys/Receipts）。**不可照搬**：首页无币价/市值/TPS 概览、交易表大量空占位的“先上架后补数”做法；JB8.ai 上线字段须完整或明确写不支持。

#### Aptos Explorer — https://explorer.aptoslabs.com/
- 首页（2026-11-30 新鲜抓取，10 行，JS 重型）：标题 “Aptos Explorer - Blockchain Explorer” → “Skip to main content”（无障碍）→ 副标题 “Search the chain, then jump straight to transactions, blocks, validators, or analytics.” → 搜索提示行：“Account address or name · Txn hash or version · Block height · Coin type · ANS name” → TOTAL TRANSACTIONS: -（抓取时为空值，未核实是加载中还是抓取缺失）→ 三个入口按钮：Browse Transactions / View Latest Blocks / Open Analytics。据官方文档首页另有总供应、质押量、TPS、活跃验证者、最新交易滚动列表；模块顺序未完全核实。
- 搜索（官方 Guide 实测文案）：“Type in the search box… You do not have to pick an entity type first — the explorer detects what you entered.” 支持：账户地址（含 0x1 短式）、ANS 名（.apt / .petra 后缀解析）、交易 version（数字）或哈希（0x + 64 hex）、区块高度（数字）、Move 币种类型（0x1::aptos_coin::AptosCoin）、代币名/符号、纯 emoji（emojicoin 市场）。可分享搜索 `/?search={query}`；唯一明确结果时头部搜索可直接跳转。建议下拉：官方旧版文档称“输入后不按回车，点搜索框下方绿框高亮的交易结果”——有即时下拉结果。历史/清空：页脚有 Clear Cache（清的是浏览器搜索结果缓存，非链上数据），历史记录本身未核实。
- 链切换：有——网络选择器（Network selector）在顶部右侧：mainnet 默认，?network=testnet / devnet / local；官方明确“每页都按网络划定范围，同一标识在测试网是不同对象”。语言选择器、浅/深色主题、钱包连接也在同一顶栏。是否为可搜索下拉：未核实。
- 地址详情（官方 URL 模板，未直接打开成功——末批 open 遇 429）：/account/{address}，Tab：transactions / coins / tokens / resources / modules / multisig / info；可查余额、资源、模块、交易历史；模块页含版本选择器（可浏览任意历史发布版本的代码）、代码查看（源码 + WASM 反编译 + 反汇编）、执行/只读调用入口。
- 交易详情（官方模板）：/txn/{version} 或 /txn/{hash}，Tab：overview / events / payload / modules（发布/升级模块时）/ changes / balanceChange / payments（识别为支付时）/ trace（实验性 Sentio Move 调用轨迹，主网）；Overview 含状态、发送方、Gas、函数与解析后的 Actions（swap、transfer 等）；Balance Change 含币与 FA 余额差（含 Gas）。确认数：Aptos 用 version 序列，数字确认数概念不适用。
- 区块详情：/block/{height}，Tab overview / transactions；列表页 /blocks 支持 ?start=&end= 高度范围（默认 20 块窗口）。代币详情：Coin 页 /coin/{type}；NFT /token/{tokenId}；Move object /object/{address}。以上均为官方模板，未直接打开页面验证字段（未完全核实）。
- 分页：交易列表 /transactions 为分页列表；区块列表默认 20 块窗口 + 高度范围参数。页码/总数/每页条数是否准确显示：未直接看到（未核实）。
- 筛选：交易列表支持 User vs All（仅用户提交 vs 全部含 block_metadata/state_checkpoint）+ 按入口函数过滤（?type=user&fn_addr=&fn_module=&fn_name=，三字段递进）；账户交易历史同样支持该过滤（服务端索引列）。时间/方向/状态/金额筛：未核实。
- 移动端：源码结构描述（https://deepwiki.com/aptos-labs/explorer/3.1-layout-and-navigation-shell ，基于 aptos-labs/explorer 仓库）：断点以下用汉堡式 NavMobile（MUI Menu），抽屉内容含全部标准导航链接 + Settings 入口 + WalletConnector；选路由后菜单立即关闭（handleCloseAndNavigate）；桌面为横向 Nav，移动为汉堡抽屉；头部为 sticky MuiAppBar，滚动过 40px 阈值后背景透明度变化；含 skip-to-content、高对比模式、aria-label / aria-expanded。钱包选择弹窗（WalletsModal）按偏好排序（Petra、OKX 优先），有关闭按钮。抽屉菜单的触摸大小、表格在手机上的处理均无文本证据（未核实）。
- 广告：首页与官方文档中未见广告；是否投放未核实（官方浏览器，大概率无商业广告，但写未核实）。
- **可借鉴**：① 搜索零前置选择：地址/ANS/version/哈希/高度/币种/emoji 全自动识别 + /?search= 可分享；② 网络选择器置顶且全站按网络划定范围（main/test/dev/local，同一标识不同网络是不同对象）；③ 交易/账户/区块全部用 Tab + URL 路径分段（/txn/{id}/events|payload|balanceChange…），可直链、可收藏。**不可照搬**：TOTAL TRANSACTIONS 抓取时显示 “-” 的空值状态与 JS 重型首屏（无 JS 几乎无内容）；JB8.ai 须服务端渲染首屏关键数据。

### 1.2 博彩评测网站组（6 家）

#### 头部加密评测站 A — 加密赌场榜单页（链接已按用户要求删除）
- 流程：顶部方法声明（10 家、同 8 项标准、满分 5 分）→ “Best Crypto Casinos: Our Top Picks” 前 3 名（Stake 4.1/5、Cloudbet 3.9/5、Thrill 3.4/5，每家一段定性评语）→ “Compare Every Crypto Casino We Rate” 对比表（提取文本中表体为空行）→ 逐家详评（每家含 “Know before you deposit” 风险段）→ 存款流水对照表（Cloudbet 1x/验证后 0.25x、FortuneJack 最高 2x、Stake 100% 存款）→ “What Separates a Crypto Casino…”（可验证公平套件、币种+网络、封顶条款三段）→ 类型/奖金类型/存取款指南 → “Gamble With Crypto Responsibly” → “How We Rate Crypto Casinos”（权重表）→ FAQ。
- 榜单：编辑精选 Top 10 单页长文，**未见交互筛选器**；排序即综合评分顺序，平分时以有据可查的提款记录优先。
- 评分：数字 x.x/5，一位小数；方法页另有 5 个维度分（Trust & Safety、Experience、Selection、Fees & Value、Support）；**无用户评分数、无评分分布**（纯专家分）。
- 详情：榜单页本身即详评合集，每家结构为 Logo + 评分 + 一段定性 + “Know before you deposit”；另有独立横向对照表（流水、牌照、封顶）。信息密度高、段落长，偏“证据型长文”，无优缺点两栏清单。
- 优惠：奖金不是主角，headline 金额常被弱化，重点是 wagering/流水倍数、最大提现、有效期缺失时明确写“未公布”（如 BetFury 590% 套餐无公开 wagering 倍数，只在注册后 bonus 卡上显示）。区分新人福利与返佣/rakeback/VIP：Stake 无存款匹配奖金、奖励走 rakeback+VIP；BC.Game 欢迎奖是按月分期解锁的 locked rakeback。返佣数字出现在正文叙述中，未见独立返佣徽章。
- 披露：很强。榜单页顶行：“Operators can pay to be included in our directory. Payment never determines rankings or scores.” 方法页：“Those links are marked as sponsored, and listings that include paid placement carry a Sponsored label.”“All operator links are marked as sponsored.”另有独立 Affiliate Disclosure 页（链接已删，仅搜索摘要，未单独打开验证全文）。理性博彩：榜单页尾独立章节，逐家列出自我排除/存款限额的有无与缺陷，并链 BeGambleAware、Gamblers Anonymous；方法页尾亦有 18+ 说明。
- 推广链接：未核实（文本提取中未见 Visit/Claim/Play Now 等按钮文案）。用户评价/投诉：无用户评论区；声誉维度用独立 watchdog 投诉模式分析、监管处罚令、Trustpilot 摘录（如 Parimatch Trustpilot 3,406 条中 87% 一星，2026-08-12 核查）。
- 移动端：未核实（无视口验证）。页面自身文字提到 “Mobile is where most of this traffic lands”，并链有 mobile casinos 专题页（链接已删；移动榜单页为纵向编号列表：Top 3 + 1–9 号条目，每条 logo+评分+一段说明；排序逻辑是“手机产品优先，其次才是 App 与总分”）；底部悬浮条/底部导航、触摸尺寸、键盘与安全区、移动端分页与筛选：全部未核实。
- 搜索与导航：站内搜索框未核实；导航为专题分流链接（By game / By coin / By need：No KYC、instant withdrawals、VIP、no deposit、free spins 等）。
- **可借鉴**：① “Know before you deposit”风险段：每家固定一段只讲提款/封顶/牌照硬伤；② 存款流水对照表：把最易踩坑的 turnover 单独成表、逐家列条款编号；③ 方法页公开权重+锚点（5/3/1 分各长什么样），评分可复核。**不可照搬**：其“奖金 headline 弱化、长文为主”的形态——JB8 赌场板块需要榜单卡片一眼见奖金，不宜全站长文。

#### AskGamblers — https://www.askgamblers.com/online-casinos/certified
- 流程：认证榜单 → “What Does ‘Certified’ Mean?”（Certificate of Trust：8 项强制标准+附加标准，至少每 9 个月复评，不达标给 30 天整改期，否则暂停认证并下榜）→ “How This List Is Maintained” → FAQ。单家详情（https://www.askgamblers.com/online-casinos/reviews/ivi-casino ）：顶部状态横幅（该例：IVI Casino has been terminated）→ CasinoRank、Player rating、Complaint response → “What we like / What we don’t like” 两栏 → Affiliate disclosure 段落 → “IVI Casino Details”（General / Payments / Games / Responsible Gambling / Customer Support 五个标签分组）→ 正文分节（Restricted Countries、Mobile Gaming、Security and Fairness、Support、Virtual Games）→ “IVI Casino Complaint Stats” → “Review This Casino” → “Top Reviews From Our Players”（含官方回复）→ “Compare IVI Casino to Other Casinos” 对比表（提款时间、限额、投诉解决数、支付方式图标、牌照）。
- 榜单：认证榜单 + 通用榜单并行；筛选据 FAQ 为 rating、review count、bonus type、licence、payment method、game provider、currency、language——六家筛选维度文字证据最全；排序按 rating / review count 等。
- 评分：**双评分制**：CasinoRank（算法分，1–10，如 IVI 6.2、GreySnow 8.1，每日重算）+ Player Rating（用户分 /10）；榜单项与详情页均显示评分数（如 “Player rating 21 reviews”“34 reviews”）；评分分布未核实。
- 详情：分节最完整：概况、支付、游戏、理性博彩、客服五标签 + 正文长评 + 投诉统计 + 用户评价 + 横向对比表。
- 优惠：详情页奖金不是独立大章节；FAQ 与榜单筛选含 bonus type；wagering/有效期/条款链接在提取中未见逐条呈现——未核实。返佣：站内另有独立 Affiliate Programs 榜单（revshare 如 20–40%），与面向玩家的 casino 奖金分开。
- 披露：详情页有 Responsible Gambling 标签分组；联盟披露在详情页优缺点之后独立成段：“Our content contains affiliate links and we may make a commission on operator registrations and deposits made through these links. We only recommend licensed operators…”；18+ / 年龄确认弹窗：未核实。
- 推广链接：未核实。用户评价/投诉：**六家中最强**。用户评价可按 Date / Relevance / Player rating 排序，含用户名、国家、评价数、日期、/10 分、官方回复；投诉：独立 Complaint Service（AGCCS），单案页有状态徽章 RESOLVED、投诉信息、玩家–赌场–AskGamblers 三方时间线对话；详情页投诉统计（Resolved 19/21、Avg. Amount $1,198、Avg. Complaint Duration 7 days、Avg. Response Time 2 days）；年度报告称过去 12 个月返还玩家 $15.35M、6,037 起投诉。
- 移动端：未核实。详情页 CasinoRank 历史表上方明确写 **“Rotate your phone to view the full chart”**——六家唯一明确证实“手机上表格需横屏/横向查看”的文字，说明该表在竖屏手机上未完全适配。评论区用 URL 分页（数字分页形态）；老虎机页可按 provider、paylines、reels、bonus game、progressive jackpot 筛选，搜索框在“top-left”；筛选器在手机上的形态：未核实。
- 搜索与导航：站内搜索框未核实；面包屑有证据（Home – Casino Complaints – 案件标题）。
- **可借鉴**：① 双评分制：专家分与用户分并列、互不覆盖；② 投诉统计卡：Resolved x/y、平均金额、平均处理天数、平均响应天数四数常驻详情页；③ 投诉三方时间线：玩家–赌场–平台调解员同页对话+状态徽章。**不可照搬**：CasinoRank 黑箱算法分——JB8 既有 35 人模拟评分规则，不宜再造一个不可解释的算法分。

#### Casino.org — https://www.casino.org/real-money/
- 流程：/real-money/ → “Top-ranked sites available where you are this November” 排名榜（第 4–15 名可见，每家：Logo、排名数字、”Accepts Georgia players” 地区标签、奖金 headline、3 条卖点）→ “Best casinos by category: My top picks” 表（Best overall / Best bonus / Best for slots / live dealer / roulette / crypto / fastest payout / mobile，各一名）→ 免责声明 → 按类别展开的导购段 → “How do we rate casino sites?”（25-step review process，六维度：奖金条款、游戏、支付、移动、安全牌照、客服）→ 注册流程、安全性问答 → “Gamble responsibly” → 作者署名 → Sources → FAQ（含 18+/21+ 年龄说明）。/us/reviews/ 另有：顶部双赌场横向对比表（Expert rating、Bonus to unlock、Wagering requirements、Bonus validity、Payout time、Payment methods），“More online casinos reviewed by our experts”（每家一段专家第一人称引言 + Read review 链接），“Our latest online casino reviews for November 2026” 表，“US online casinos to avoid” 黑名单段 + “Report casino” 入口。
- 榜单：按地区分站（/real-money/、/us/reviews/、/canada/reviews/），按“你所在地区可用”过滤呈现；**未见通用交互筛选器**，组织方式是“总榜 + 按类别最佳 + 最新评测表”。
- 评分：专家数字分 x.x/5 + 文字档（如 4.9 Excellent、4.5/5）；无用户评分数、无评分分布。
- 详情：本轮未单独打开一家完整详情页（未核实）；汇总页方法分节：legitimacy、bonuses & offers、software & games、withdrawal speed、security、mobile、customer care、overall rating。
- 优惠：奖金 headline 突出（金额/GC+SC/免费 spins），并在对比表中单列 Wagering requirements（1x / N/A）与 Bonus validity（60 days / 48 hours）——六家中在榜单层同时给 wagering 与有效期的少数例子。另有专属 bonus 页面分流。返佣：未见返佣展示。
- 披露：理性博彩在页尾独立 “Gamble responsibly” 节 + 责任博彩指南链接 + 求助组织；FAQ 明确年龄（英国/爱尔兰 18+，美国新泽西/宾州等 21+）；联盟披露措辞在提取文本中未见——未核实。
- 推广链接：未核实。用户评价/投诉：无站内用户评论区（只有具名专家引言）；有 “US online casinos to avoid” 名单 + “Report casino” 入口，属用户举报通道而非公开评论/投诉时间线。
- 移动端：未核实；移动榜单页（https://www.casino.org/canada/mobile/ ）为纵向编号卡片流，每卡 logo+奖金+Payout+Win Rate；有 5 列/3 列/2 列对照表多张，手机形态未核实；未见分页/筛选控件（以“按类别最佳”表代替）。
- 搜索与导航：站内搜索框未核实；分类导航清晰（按类别/按地区/按游戏类型专题页互链）。
- **可借鉴**：① 按类别最佳表：Best overall/bonus/slots/live/crypto/fast payout/mobile 各一名，一眼分流；② 对比表单列 wagering 与有效期：榜单层即可比奖金真实价值；③ 地区感知榜单：标题与卡片明示 “Accepts X players”，地区不可用先说清。**不可照搬**：其扫荡式地区分站（/us/、/canada/ 各一套榜单）——JB8 九语言已有 locale 路由（现为十语言，见 §6），不宜再按地区复制榜单。

#### Chipy — https://chipy.com/casinos/software/felt-gaming
- 流程：/casinos/software/felt-gaming → 导语（153 家、153 家对美国玩家可用、筛选说明）→ “All Felt Gaming Online Casino Sites 153 Casinos” 列表（每家：Logo、国旗、评分数字+文字档+括号内票数、建立日期、首存奖金）→ “New Felt Gaming Casinos (Established in the Last 12 Months)” 子榜 → “About Felt Gaming” 说明文 → “Felt Gamin Casino List”（详情页分 Bonus Offers / Player Reviews / Casino Details 三大类）→ 按地区子榜。/bonus-blog/best-casino-bonuses → “Best Bonuses in Your Country” 热门榜 → “Show 20 more” → 过滤行（Verified / Free / Player Type、816 results、Newest 排序、展开/收起视图切换）→ 奖金卡片流（每张：代码、Logo、Player Type、Wagering、Min. deposit、Max cash out、Game types、Valid until、条款全文、Claim at、Bonus worked? 反馈）→ “Checked and Verified Casino Promotions”（577 results）。
- 榜单：**数据库式榜单**（按软件商/地区/类型分面），筛选：版本（Mobile App / Live Dealer）、Verified / Free / Player Type；排序：Relevant / Top Rated / Newest；另有 “Load More Casinos (+50)” 分页式加载。
- 评分：数字 + 文字档 + 票数，如 “4.1 Very Good (161)”“4.2 Excellent (83)”；**无评分时明确显示 “0 Not rated (0)”**——六家无评分形态证据最明确；另有 1–5 星投票分布（SweepBurger 详情摘要：4.4 Excellent、5 votes，Terrible 0 / Poor 0 / Average 1 / Very Good 1 / Excellent 3）。
- 详情：分三大部分 Bonus Offers、Player Reviews、Casino Details；Sweepstakes 详情另有评分投票区、Bonus Offers（Welcome Pack 分 1st/2nd/3rd purchase、Daily Login、VIP 等）、Video Overview、长评正文（Rating: 9.4/10、Reviewed by 署名作者、Key Takeaways、Is it Legit?、Coin Packs 表）。
- 优惠：**六家中最结构化**。每张奖金卡固定字段：Player Type（New players / Account holders）、Wagering（60xB / 40xB / 0）、Min. deposit（Free）、Max cash out（$100 / $50 / 无上限时明写）、Game types、Valid until（Dec 07, 2026 等，含 “Expires today” 标记）、适用/不适用国家长清单、适用游戏。另有 “Verified + Verified on Mar 15, 2026 / Verified 3 days ago” 时间戳与 “Bonus worked?” 玩家反馈入口。返佣：未见面向玩家的返佣/rakeback 独立展示。
- 披露：榜单页尾有 “Gambling Tools” 标题（内容未展开——未核实）；Advertiser Disclosure 页（https://CHIPY.COM/help/advertiser-disclosure ，搜索摘要）：18+ 才能成为会员、非运营商、仅信息门户、点击 “Visit” 链接后存款可能产生佣金、无隐藏费用、倡导理性博彩并链 Gamblers Anonymous / Responsible Gambling 页。
- 推广链接：按钮文案 “Visit”，位于每张奖金卡 “Claim at:” 之下；榜单项另有 “Read Review”；跳转方式未核实；提取中未见逐按钮 Sponsored 字样——未核实。
- 用户评价/投诉：有 Player Reviews 与投票；奖金卡有 “Bonus worked? / Provide feedback” 众包验证（成功率 >50% 且至少 2 个 like 才进 Best Bonuses 榜）；无 AskGamblers 式公开投诉调解时间线。
- 移动端：未核实；Bonus Blog 页为纵向流（热门榜→奖金类型格→奖金卡片，字段按图标行堆叠）；筛选证据六家最完整（“Show 20 more” + 8,104 results + 三维筛选 + 排序 Newest / Most Liked / Expiring Soonest + 双视图切换），但筛选器在手机上的形态：未核实。
- 搜索与导航：站内搜索框未核实；分类导航为分面榜单 + 视图切换。
- **可借鉴**：① 奖金卡固定字段：Player Type/Wagering/Min. deposit/Max cash out/Game types/Valid until，缺失写明；② “0 Not rated (0)”：无评分时不留空星、不编分，直接写未评分；③ Bonus worked? 众包验证 + Verified 时间戳（Verified 3 days ago）。**不可照搬**：其超长不适用国家清单逐字铺在卡片内——JB8 应折叠/弹窗呈现，卡片只留一句地区提示。

#### CasinoGuru — https://casino.guru/top-online-casinos/592
- 流程：顶部标签 All (37) / Recommended / Newly opened / Big brands → 地区限制行（Not available in CA, CT, ID, IN, LA, ME, MT, NV, NY, TN, and WA. T&Cs apply.）→ 榜单卡片流（每家：名称、Since 年份、**Safety Index 数字+档位**、4 条要点、Read more / Read less 展开、支付方式数量、奖金类型、Play Bonus Booster）→ “Show More Casinos (+10)” + 分页 1…4 → “Recent updates to our top casino list and database” 表 → “Our method, your safety: how we rate casinos”（Safety Index 四因子：T&Cs 公平性、赌场规模、玩家投诉、黑名单）→ “Our top expert-rated casinos” 对照表（Casino / Safety Index / Live games / Bonus / Visit）→ “What sets the best apart” 导购段（奖金透明度、游戏、支付、**Seamless mobile experiences：70% 以上玩家用手机**、牌照、客服与纠纷解决）→ “High-value bonus offers” 卡片。
- 榜单：顶部标签分流 + “Show More (+10)” + 数字分页；方法页文字称可用 filters 按游戏/游戏供应商筛选，另有 crypto / live dealer / high roller 等专题筛选描述；筛选控件本身在文本提取中未逐项列出——具体筛选项清单未核实。
- 评分：**Safety Index，x.x/10 + 文字档**（如 9.8 Very high、8.7 High、7.7 Fresh casino）；榜单卡同时给 4 条要点（优点与缺点混列，如 “No live chat” 直接列在要点中）；专家分与用户分分离：详情页另有 User feedback 档与用户评价数（如 Spirit 184 条 Excellent、Twin 17 条 Good、Maria 6 条 Good）。
- 详情：据搜索摘要，详情页含 Safety Index 详解、Player complaints（直接投诉数+关联赌场投诉数+ **black points** 总数，如 Maria 1,776、Twin 20,861、Pribet 未解决 3 起约 5,900 黑点）、User reviews and feedback（含防刷说明：用户分**不计入** Safety Index）、关联赌场提示、支付/游戏/客服等事实段；未单独打开一家详情页全文，分节顺序未核实。
- 优惠：榜单卡只给奖金类型（No deposit bonus / Deposit bonus / No Bonus available）+ 奖金 headline（如 100,000 GC + 2.5 SC）；“Play Bonus Booster / Boosted / T&Cs apply” 为可玩的奖金增强入口（交互细节未核实）；Wagering/有效期在榜单层未见。
- 披露：榜单卡片要点中常含 “Various responsible gaming options available”；联盟披露措辞在打开的榜单页提取文本中未见——未核实。
- 推广链接：按钮文案 “Visit”（专家对照表末列），另有 “Play Bonus Booster”；跳转方式/赞助标注：未核实。
- 用户评价/投诉：有，且与评分挂钩最系统。投诉：Complaint Resolution Center（方法页称已处理 53,000+ 投诉），详情页量化：Opened / Unresolved / Resolved / Rejected 四态计数、black points、投诉主题（delayed payments 最常见）；用户评价可写评价、按 Very positive→Very negative 分布展示，并明示过滤刷评的努力。
- 移动端：未核实；榜单底部同时出现 “Show More Casinos (+10)”（加载更多）与数字分页 “1 2…4 / 1 2…7” + “Go to page __ of 7 pages”——六家分页证据最完整；筛选器在手机上的形态：未核实。
- 搜索与导航：站内搜索框未核实；分类导航为顶部标签 + 专题分流。
- **可借鉴**：① Safety Index 式单一信任分 + 文字档（High/Very high），榜单卡一眼可比；② 投诉 black points 与四态计数（Opened/Unresolved/Resolved/Rejected）量化风险；③ 榜单卡 4 条要点混列优缺点（含 “No live chat” 这类缺点直写）。**不可照搬**：Safety Index 名称、黑点算法与 “Fresh casino” 等品牌化评分体系——JB8 用自有评分口径，只借“信任分+缺点直写”的做法。

#### CryptoCasinos — https://www.cryptocasinos.com
- 流程：首页 → 导语（fast payouts、no-KYC、provably fair、crypto-specific bonuses；9+ 评审标准）→ 顶部类别 chips（Ethereum Casinos / Casino Bonus / No KYC Casinos / Crash Games）→ “Best Crypto Casinos November 2026” 排名榜 1–11 名（每家：Logo、排名、Highlights 2 条、Cryptos accepted 图标列、标签如 VPN Friendly / No Deposit Bonus / High-Roller）→ “Compare all Casinos” 入口 → 对照表（Casino Name / Top Feature / Welcome Bonus）→ “Highest Rated and Best Bitcoin Casinos at a Glance”（表体未展开）→ “What Crypto Casino Players Value Most in 2026”（数据表：Fast Withdrawals 82% 等）→ 专题分流（Best VPN Crypto Casinos / Best New Casinos / Best No-KYC Casinos）→ “Meet Our Experts”（具名专家+年限+引言+评分，如 Betplay 9.9、BitStarz 9.5、BC.Game 9.7）→ “How We Rate the Best Crypto Casinos”（权重表）→ Pros & Cons。
- 榜单：首页即 Top 11 排名榜 + 对照表 + 按需求专题；**交互筛选器未见**（只有类别 chips 跳转）；排序即排名顺序，未见用户可切换的排序控件。
- 评分：专家数字分（9.9 / 9.7 / 9.5 / 8.6 / 7.0 等；提取文本中未明示 “/10” 后缀——分母标注形式未核实）；权重表公开：Licensing & Reputation 15%、Withdrawal Speed & Reliability 15%、Security & Player Protection 15%、Provably Fair & Game Fairness 15%、Crypto Coverage 10%、KYC/Privacy 10%、Bonuses 10%、Game Selection 5%、UX & Support 5%；无用户评分数、无评分分布（首页未见）。
- 详情：未核实——只打开首页，未打开一家完整详情页；首页专家卡结构：Logo + 数字分 + 一句引言 + Read Review。
- 优惠：对照表单列 Welcome Bonus headline（如 250% up to 5,000 USDT、100% up to 1 BTC、100% up to 5 BTC + 180 FS；Thrill 为 N/A）；正文提醒：200% 60x 不如 100% 30x，要算真实价值；Wagering/有效期/条款链接在首页未逐条呈现——未核实；返佣/rakeback：Thrill 条目标注 “Up to 70% Casino Rakeback”，属亮点提及而非独立返佣区。
- 披露：首页顶部信任行有 “100% Independent / Real expert writers / Responsible gambling” 字样；联盟披露措辞在 .com 首页提取文本中未见——未核实（注意域名混淆：cryptocasinos.cc 与 crypto-casinos.com 均不是任务指定的 cryptocasinos.com，其披露页不作为本站证据）。
- 推广链接：未核实。用户评价/投诉：未核实。移动端：未核实；首页为纵向排名卡片 + 对照表；未见分页/筛选控件（顶部主题标签作分类入口）；详情页大量底部栏文字均为被评测运营商的（Flush/BC.Game/Winna 的 5 项底部导航），只能作“赛道常见形态”参考，不能当作本站自身 H5 的结论。
- 搜索与导航：站内搜索框未核实；分类导航为顶部 chips + 专题分流。
- **可借鉴**：① 榜单项 Highlights 只给 2 条 + 接受币种图标列，卡片极简；② 对照表（Top Feature / Welcome Bonus）与排名榜分离：先看亮点，再看奖金；③ 权重表全公开且单列 Provably Fair 与 KYC/隐私权重，crypto 赌场针对性强。**不可照搬**：其首页重榜单、轻详情的结构——JB8 详情页已有既定结构，不宜把详情压缩成一句引言+分数。

### 1.3 平台榜单组（4 家）

#### CoinGecko — https://www.coingecko.com/en/exchanges
- 榜单：标题 “Top Crypto Exchanges Ranked by Trust Score”，1–100 名排名、Trust Score、24h 交易量（BTC 计价）；表头 `# | Exchange | Trust Score | 24h Volume | Last 7 Days`；Trust Score 列表头 tooltip：“Trust Score is a rating algorithm developed by CoinGecko to evaluate the legitimacy of an exchange's trading volume. Trust Score is calculated on a range of metrics such as liquidity, scale of operations, cybersecurity score, and more.”；行内徽章式标注 “Reserve data available”“Exchange has 3rd Party Audit(s) for Assets”；行点击 → 详情页 /en/exchanges/<slug>；榜单分页（?page=2，每页 100 条，文案 “Showing 101 to 163 of 163 results”）；页眉实时汇总文案：“As of today, we track 163 crypto exchanges with a total 24h trading volume of $103 Billion, a -4.63% change in the last 24 hours. Currently, the 3 largest cryptocurrency exchanges are Coinbase Exchange, Binance, and Kraken.”（不同快照总数/头部三家会变，实时汇总文案）。
- 搜索：榜单页未看到榜单内搜索框；全局站内搜索是否存在、有无建议：未核实。筛选：未看到现货/衍生品、地区、法币、功能筛选器；仅见 ?page=2&view=cybersecurity 参数痕迹，未核实。
- 排序：默认 Trust Score 降序；表头是否可点切换：未核实。
- 信任评分：现货 Trust Score 1–10 整数分；方法论页（https://www.coingecko.com/en/methodology ）：Liquidity、Regulation、Cybersecurity、Past Incidents、Proof of Reserves 五项；详情页权重：Liquidity 50%、Cybersecurity 20%、Regulation 15%、Incident 10%、Proof of Reserves 5%，注 “Score reflects additional qualitative review”；沿革：Trust Score 1（2019-05）、Trust Score 2（2019-09）、Cybersecurity update（2020-07）、Team Presence & Incidents（2020-11）、Trust Score 3 PoR（2023-01）、Basilisk Update（2026-05：以直接交易量与订单簿深度评估取代 web traffic，引入 Regulation Score，按同行曲线打分）；衍生品：方法论原文 “Trust Score is currently unavailable for Derivative Exchanges. Derivative exchanges are ranked based on their respective Open Interest and Trading Volume figures as reported.”；无评分时：榜单第 81 名 N/A；详情页缺失项 “-”、 “Regulatory information not available.”、“Exchange Reserves data is currently unavailable for …”；无“评分不足”类文案。
- 详情页（Bitunix / Gate US / Coinbase Exchange 快照）：顶部：类型标签（Centralized Exchange）、名称、24h 交易量及涨跌幅、Trust Score 大字、“Start Trading / Affiliate disclosures” 链接、产品标签（Perpetuals, Futures）、“✨ New Listings” 区；中部 “Spot Markets” 表（# / Coin / Pair / Price / Spread / +2% Depth / -2% Depth / 24h Volume / Volume % / Last Updated，相对时间）；“About <所名>”：一段简介 + 事实句（成立年份、注册国家、币种数/交易对数、24h 量及变化、储备金总额、最活跃交易对）+ Website / Email / API ID / Address / # Coins / # Pairs / Year Established / Incorporation Country Code；“<所名> Statistics”：Volume by Market Pair（占比条）、Volume by Currency、Exchange Trade Volume 图表、CSV / Excel 导出链接；“<所名> Trust Score”：总分 + 五项权重 + 分项明细（Liquidity：Reported Trading Volume、Average Bid-Ask Spread、Liquidity assessment High/Moderate/Low；Regulation：牌照列表如 BitLicense，注 “Regulatory data is sourced with the assistance of AI and is periodically reviewed which may not reflect the most current licensing status.”；Cybersecurity：Penetration Test / Proof of Reserves Audit / Bug Bounty、Last Updated 与数据提供方如 “Data provided by CORE3.io” / “cer.live”；Incident：“No incidents recorded”，注 “Exchanges receive a 10% penalty if a security incident has occurred within the past 12 months.”）。费用、社交链接、风险提示横幅：未在抓取中看到（未核实）。
- 推广/推荐：榜单未见 Sponsored / Featured 标记；详情页有 “Start Trading” 与 “Affiliate disclosures” 入口，披露文案全文、图标形态未见（部分核实，细节未核实）。
- 移动端：无 m. 子域，同一域名响应式 Web + 原生 App；App 引导页（https://www.coingecko.com/en/mobile ）称覆盖 16,000+ 币种、200+ 链，支持 25+ 语言、50+ 货币，提供 App Store / Play 商店 / .apk 三种下载，页内自称“Rated 4.8 by over 2 million crypto investors”；App 截图（官方 Facebook，非 Web）显示深色模式、顶部 Global Market Cap 与 24H Volume（各带迷你走势图）、排名列表、顶部 Cryptocurrency / Categories / RWA / NFT 标签、筛选项 All / Trending / Top Gainers；Play 商店列表标注该 App “Contains ads”（形态、位置、是否可关闭——未核实）；手机 Web 榜单形态、一屏几行、底部悬浮条/底部栏、触摸尺寸、表格处理、键盘与安全区、移动端分页与筛选：全部未核实。桌面/全量榜单共 11 列（#、Coin、Price、1h、24h、7d、30d、24h Volume、Circulating Supply、Total Supply、Market Cap）。
- 数据来源与更新：方法论：量=各交易对之和、剔除拉黑/超 3h 未更新对、BPI 换算；详情页多处 Last Updated + 数据方（CORE3.io/cer.live）；榜单统一更新标注：未见。
- **可借鉴**：① Trust Score 五项权重拆解 + 每项明细与数据方/更新时间（JB8 可用同样“总分 + 可展开的分项 + 来源/更新时间”结构承载自己的 35 人模拟评分与储备金/安全信号，但权重与文案须用自己的）；② 表头 tooltip 一句话讲清评分含义并链向方法论页；页眉一句实时汇总；③ Spot Markets 表含 Spread、±2% Depth、Volume %、Last Updated（相对时间），让“量”可被验证而非只有一个总数。**不可照搬**：Trust Score 的 1–10 分制、五项权重、Basilisk 等方法论名称与 “Reserve data available” 等徽章文案——那是 CoinGecko 的品牌方法论与 UI 文案；JB8 的评分口径（35 人模拟评分）与之不同，不得直接套用分数外观造成“评分由 CoinGecko 背书”的误解。

#### CoinMarketCap — https://coinmarketcap.com/rankings/exchanges/
- 榜单：标题 “Top Cryptocurrency Spot Exchanges”，导语：“CoinMarketCap ranks and scores exchanges based on traffic, liquidity, trading volumes, and confidence in the legitimacy of trading volumes reported.”；表头 `# | Exchange | Trading volume (24h) | Avg. Liquidity | Weekly Visits | # Markets | # Coins | Fiat Supported | Volume Graph (7d)`；前 10 名（2026-11-30 抓取时）：1 Binance $5,099,510,095 / 流动性 917 / 周访问 7,388,027 / 2,236 市场 / 949 币 / 法币 “ARS, AUD, BRL and +86 more”；2 Coinbase Exchange $1,132,284,376 / 780 / 4,050,086 / 507 / 406；3 Upbit $663,648,407 / 477 / 890,352 / 886 / 369 / KRW；4 OKX；5 Bybit；6 Bitget；7 Gate；8 KuCoin；9 MEXC；10 HTX；每行末尾 7 日交易量迷你图。行点击 → 详情页 /exchanges/<slug>/。另有四类榜单分 tab（第三方指南与 CMC 帮助中心表述，非本次抓取直接所见）：Spot、Derivatives、DEX (spot)、DEX (derivatives)——榜单页抓取文本中未呈现这四个 tab 的控件本身，故记为第三方转述，未直接核实。
- 搜索：榜单页未看到榜单内搜索框；全局搜索第三方评测称右上搜索框输入即出建议、App 描述称搜索有 suggestions 与 history——第三方转述，未直接核实。
- 筛选：榜单页未看到现货/衍生品、地区、法币、功能筛选器；衍生品/DEX 榜单均为转述，未直接打开验证。
- 排序：默认排序**不是纯交易量**——实测：Bybit 24h 量 $1.62B 高于第 2 名 Coinbase 的 $1.13B 却排第 5；Upbit 量 $0.66B 排第 3；方法论称排名是多因子动态加权模型输出。表头是否可点排序：未核实。
- 信任评分：榜单页**不直接显示 0–10 的交易所总分列**；信任通过三处体现：(a) 排名本身的方法论因子；(b) Avg. Liquidity（0–1,200 量级）；(c) Confidence Indicator（市场对级别，High >75%、Moderate 50–75%、Low <50%，见 CMC Academy 文章转述）。方法论（官方支持页 https://support.coinmarketcap.com/hc/en-us/articles/360043836851-Ranking-Cryptoasset-Market-Pair-Exchange ，更新于 2026-08-27）：多因子 = Traffic、Liquidity、Trading volumes & Confidence Indicator、Reported volume legitimacy、Qualitative factors（longevity, reputation, Proof-of-Reserves audits, licenses, user feedback）；“These inputs feed a dynamically weighted machine learning model… Exchanges reporting suspicious volumes are penalized.”；权重**不公开**；Liquidity Score：取头部交易对均值、剔除稳定币兑稳定币对；Web Traffic Factor：相对分、每月更新。第三方指南称交易所总分为 0.0–10.0，但本次官方榜单抓取中未看到该分数字段（转述、未直接核实）。无评分/无数据时：详情页显示 “Volume data is untracked / This project is featured as an 'Untracked Listing'” 与 “No data available”；未看到“评分不足”类文案。
- 详情页（Binance 页实测抓取）：问答式 About：What Is Binance?（“world's largest cryptocurrency exchange by user count and trading volume, with over $217 billion in daily volume across spot and futures markets as of June 2025… 280+ million of users… 500+ cryptocurrencies and more than 1,500 trading pairs…”）、Who Are the Founders?（CZ 与 Yi He，2017 年创立；现任 CEO Richard Teng，自 2023-11 起）、When Did Binance Launch?（2017-06）、Restricted Countries（美国、加拿大安大略、伊朗、古巴、克里米亚、朝鲜等，链向 Binance Terms of Use）、Fees（常规用户现货 maker/taker 均 0.1% 起，BNB 支付/VIP 折扣、部分 BTC 与 FDUSD 对零费，链向官方 Fee Structure 页）、Leverage/Margin（现货杠杆最高 10x；期货 USDT/币本位永续最高 125x）。交易量图表、市场/交易对表、社交链接、储备金数据未进入抓取文本（未核实）。
- 推广/推荐：榜单页未看到 Sponsored / Featured 行或推荐位；详情页/免责页核实到两处机制：(a) Disclaimer 页（https://coinmarketcap.com/disclaimer/ ）“Affiliate Disclosure” 原文：“CoinMarketCap may receive compensation for affiliate links… Each affiliate link is clearly marked with an icon next to it.”；(b) 多个交易所详情页底部统一文案：“Disclaimer: This page may contain affiliate links. CoinMarketCap may be compensated if you visit any affiliate links and you take certain actions such as signing up and transacting with these affiliate platforms.”；(c) “Non Endorsement” 条款。榜单内推荐位是否与自然排名视觉区分：未核实。
- 移动端：无 m. 子域，同一域名响应式 Web + 原生 App；App 页（https://coinmarketcap.com/mobile/ ）称覆盖 35,000+ 活跃市场，Watchlist 在 App 与电脑端之间同步，另有 Portfolio 与社区功能；功能页称移动端体验包括 Portfolio 与 Watchlist、价格提醒、K 线图、日 OHLCV、币种对比、涨幅/跌幅榜与新闻；手机 Web 榜单形态、一屏几行、底部悬浮条/底部栏、触摸尺寸、表格处理、键盘与安全区、移动端分页与筛选：全部未核实。App 内筛选有官方视频证据（DexScan 筛选演示视频，2025-09-26）：Markets 标签页 → Filters → Custom Filters 开关、“Hide Moonshot”、Market Cap “>= $250K”，点 “Apply (2)” 后出结果列表；筛选面板是底部抽屉还是全屏页——视频未说明，未核实。2018 年 TechCrunch 对首版 iOS App 的描述称“a single banner ad at the bottom of the app, and … no way to pay for an ad-free version”——该证据已是 8 年前，现状未核实，不可作为当前结论引用。第三方抓取文档旁证（非官方）：首页首屏加载约 101 个币种（100 + 1），页面存在可点击的 “Next” 分页链接；另一份抓取指南称加载全量榜单需处理 “Infinite Scroll and Pagination”——两者结合只能说明桌面 Web 存在 100 条/页 + Next 翻页，移动端形态未核实。
- 数据来源与更新：方法论：数据来自交易所 API 上报的价格/量/订单簿；价格为成交量加权均价；分 Reported Volume（全部现货市场）与 Adjusted Volume（剔除零费与交易挖矿市场）；Web Traffic Factor 每月更新；榜单页未看到“更新于 X 分钟前”统一标注（未核实）。
- **可借鉴**：① 一行同时给“量 + 流动性 + 访问量 + 市场数 + 币种数 + 法币 + 7 日迷你图”，七个维度让用户一眼判断“大所还是刷量所”（JB8 只列自己有真实数据的维）；② 问答式 About（是什么/创始人/上线时间/受限国家/费用/杠杆），每个答案链向官方来源；③ 不用单一总分，而用“流动性分 + 交易量可信度分档（High/Moderate/Low）+ 方法论页说明权重不公开”的组合；可疑量明确惩罚并写进方法论。**不可照搬**：CMC 的排名模型本身（动态加权机器学习模型、Liquidity 0–1,200 量表、Confidence Indicator 三档阈值）与 “Top Cryptocurrency Spot Exchanges” 的标题/榜单命名——权重不公开的黑盒模型无法复核，JB8 不应声称采用同一模型。

#### DeFiLlama — https://defillama.com
- 首页：顶部 “Today in DeFi / Updated 1h ago”；“Total Value Locked in DeFi as of Nov 30, 2026 $68.038b +1.20% over 24h”；Key Metrics：Stablecoins Market Cap $278.312b（7d -0.78%，USDT Dominance 62.33%）、DEXs Volume 24h $4.462b / 7d $39.069b（周 -19.79%，DEX vs CEX Dominance 21.66%）、Perps Volume 24h $16.456b / 7d $154.925b（周 -18.68%）；同页 “Protocol rankings” 表头切换词为 “1d, 7d, 30d, Fees, Revenue, Spot, Perps, TVL, Growth”；前 50 行可见，末尾注 “50 of 7053 protocols”。
- 榜单：协议榜单每行：Logo + 名称 + “N chains”（如 Aave 23 chains、Morpho 46 chains、Uniswap 51 chains）+ 类别标签（可点，如 Lending、Liquid Staking、Restaking、Risk Curators、Basis Trading、CDP、Yield、RWA、Dexs、Privacy、Onchain Capital Allocator；无类别时该格为空）+ TVL + 1d/7d/30d 变化 + 交易量类列 + 费用/收入列；前 5：Aave $16.555b、Lido $16.093b、Morpho $9.545b、Binance staked ETH $6.416b、JustLend $5.808b；链榜单（https://defillama.com/chains ）：609 条链，$68.068b TVL；最大为 Ethereum ($36.287b)、Base ($5.005b)、Solana ($4.574b)；每行：链名 + 协议数（如 Ethereum 2156、Base 1256、Solana 743、Tron 87、BSC 1290）+ TVL + 1d/7d/30d 变化 + 稳定币市值、DEX 量、费用等多列（链表列名未核实）。
- 搜索：首页/协议页未看到搜索框；第三方指南称搜索框输入 `compare` 可比较链/协议；API 侧支持按 name/slug/ticker、chain、category、最小 TVL 搜索协议；站内搜索框是否存在、有无建议：未核实。
- 筛选：榜单页未呈现筛选面板；第三方指南称有 Category 筛选与 Chains 切换、以及 “Top Protocols by Chain & Category” 交叉表（行=链，列=类别，格=该链该类 TVL 最高协议）；交叉表页在搜索结果中出现（https://defillama.com/top-protocols?ref=threshold.network），本次未直接打开验证。
- 排序：默认 TVL 降序（协议榜与链榜皆是）；表头切换词表明可按这些维度切换视图/排序，点击行为未验证（切换控件存在为抓取所见，排序是否即时生效未核实）。
- 信任评分：**无评分/无 Trust Score**；信任由方法论透明度承担；无数据时格子留空（如 Binance staked ETH 的量/费列为空），费用/收入为 $0 时直接显示 $0；无“评分不足”类文案。
- 详情页（Aave 页实测，https://defillama.com/protocol/aave ）：顶部 TVL 大字（$16.625b）+ “TVL by Chain” 明细（Ethereum $14.229b、Base $457.19m、Arbitrum $393.85m……Fantom $2,386，23 条全列）；Key Metrics：Fees 30d/7d/24h/Cumulative（各自由链拆分）、Revenue、Holders Revenue（多为 $0，照实列出）、Incentives、Earnings、Collateral Liquidated（均按链拆分+多周期）；代币信息：Market Cap $1.408b、$AAVE Price $91.18、FDV、Volume 24h $164.85m（CEX $104.44m / DEX $470.6m）、Staked $227.08m、Active Loans $11.275b、Treasury $87.18m、Total Raised $48.7m（融资轮次逐条）、Annual Operational Expenses $18.07m；图表时间切换 USD/ETH/D/W/M/Q/Y/C；“Methodology” 区逐条定义 TVL、Fees（链向 GitHub adapter 定义）、Collateral Liquidated、Incentives、Earnings；“Income statement” 表：Yearly/Quarterly/Monthly/Cumulative 切换，行 = Gross Protocol Revenue / Borrow Interest / Liquidation Fees / Flashloan Fees / Borrow Interest GHO / Chainlink SVR / GSM Swap Fees / Paraswap Partner Fees / CowSwap Partner Fees / Borrow Interest GSM / Cost of Revenue / Gross Profit / Incentives / Earnings，列 = 季度（Q4 2026* 至 Q1 2020）。**无简介段落、无社交链接、无费用表（费率）、无风险提示横幅**——纯数据页。
- 推广/推荐：首页、协议榜、链榜、Aave 详情页均未看到 Sponsored / Featured / 推荐位；顶部仅一条自家 Research 提示；是否存在付费推广位：未核实。
- 移动端：无 m. 子域，单一响应式站点；App 于 2026-08-03 上线（AppBrain：v1.2.0，62.9 MB，标注 “Ads: No ads”；App 以 LlamaAI 对话为中心，覆盖 9,401 个协议、610 条链）；手机上榜单形态、一屏几行、底部悬浮条/底部栏、触摸尺寸、表格处理、键盘与安全区：全部未核实；首页榜单首屏显示 “50 of 7053 protocols”，即每页 50 条（已验证），但翻页控件是数字分页、加载更多还是无限滚动——文本未显示控件，未核实；筛选形态：首页榜单顶部有一组指标切换（1d / 7d / 30d、Fees、Revenue、Spot、Perps、TVL、Growth），属于常驻横向切换条；链/类别筛选器在移动端的形态：未核实。
- 数据来源与更新：首页标 “Updated 1h ago” 与 “as of Nov 30, 2026”；Aave 详情页方法论区直接定义 TVL 为 “Total value of all coins held in the smart contracts of the protocol”，每项 Fees 定义链向 GitHub adapter；第三方转述：TVL 由开源 adapter 读链上合约余额、CoinGecko 定价（缺失时链上定价）、剔除未流通代币、同一协议内重复存款只计一次、借出资产不计、原生质押不计、按用户存入链归属；多数数字每小时刷新；官方 docs（docs.llama.fi）本次未直接打开（未核实）。
- **可借鉴**：① 每行 “N chains” + 类别标签 + TVL + 1d/7d/30d 三档变化 + 费用/收入并列；详情页所有指标按链拆分、按 24h/7d/30d/累计四档呈现；② 详情页内嵌 Methodology 区，每项指标一句话定义并链向 GitHub adapter 定义；③ 页眉先给全站总览（总 TVL + 日期 + 24h 变化）再给 Key Metrics，榜单是总览的下钻。**不可照搬**：DeFiLlama 的极简、无简介、无评分、无推荐的“纯数据终端”形态与开源 adapter 治理模式——JB8 是面向普通用户的导购型 Web3 App（需要简介、评分、奖励、推荐区分与风险提示），照搬极简数据页会丢掉 JB8 的核心差异；且其 TVL 口径（含借贷/质押的特殊剔除规则）不适用于中心化交易所榜单，不得直接套用到 CEX 排名。

#### DappRadar — https://dappradar.com/
- 首页：顶部指标条：Total Market Cap $2.12T +1.50% 24h、Tracked Dapps 14,265 +0.01% 24h、24h Volume $57.89B -24.70% 24h、Total TVL $818.98B +0.02% 24h、24h UAW 2.53M -5.21% 24h；同页：Trending Projects、On the Radar（Trending Tokens / Top Gainers 24h / Fresh Pairs）、DEX Screener（5m/1h/6h/24h 表）、Newly Added、Discover by Category（“Browse 145 categories”）、Narratives、Crypto Gambling · On-Chain 专区、Top Dapps Overall（前 10）、Market Heatmap、Market Sentiment（Fear & Greed 66 Greed）、Market Overview（BTC 57.4% / ETH 9.6% / SOL 2% / Others 31%）。
- 榜单（https://dappradar.com/rankings?period=7d&cur=USD&chain=base ）：Top Dapps Overall / Rankings 表头：`# | Name | Chain | Market Cap | Price | 24h % | Volume (24h 或 7d，随 period 参数变） | UAW | TVL | 7d Chart`；行内排名升降标记（如 Virtuals Protocol “+1”、Curve “+29”、LayerZero “+26”、PancakeSwap “+11”）与多链图标；首页前 10：1 Hyperliquid（HYPE，市值 $16.92B，$75.98，+2.12%，量 $492.53M，TVL $6.41B）、2 Lido Staked Ether、3 Dogecoin、4 Rain、5 Wrapped stETH、6 Trustful、7 Chainlink、8 Dai、9 LAB、10 USDT0；Base 链 7d 榜前 5：icprize、Virtuals Protocol、Venice、Curve、LayerZero；行点击：名称为详情页链接（URL 未在成功打开中取得，详情页 URL 形态未核实）；另有 “★” 收藏星标列；注意：首页 Top Dapps Overall 混排了代币/协议（如 DOGE、DAI、LINK）与 dapp，榜单口径与 “dapp” 字面含义不完全一致。榜单页为 10 列表格，每页 50 行（第 1–50 名），页脚写 “Showing dapps with recorded activity. Show all”。
- 搜索：榜单页/首页未看到搜索框；搜索建议：未核实。
- 筛选：**四家筛选最显性、抓取直接所见**。Rankings 页左侧链筛选树，分组：Layer 1（All Chains、Algorand 65、Aptos 123、Avalanche C-Chain 886、Bahamut 20、Cardano 129、Celo 166、…、Ethereum 3,132、Solana 1,002、TRON 928、TON 306 等）、Layer 2（Abstract 62、Arbitrum 1,164、Base 1,099、OP Mainnet 566、Polygon 2,272…）、EVM（BNB Smart Chain 4,696、Cronos 212、Linea 260…）、Gaming（Immutable X 66、Starknet 69…）、Other（Aleph Zero 14、Bitcoin Cash 5、…、Other 331）；**每个筛选项后带数字（该链 dapp 数）**，数字为 0/缺失的项（如 Whitechain、Binance Chain、Loom、RGG 未标数字）仍列出——即**全部列出，非仅展示有数据项**；URL 参数即筛选状态：`?period=7d&cur=USD&chain=base`，`period`（7d/month）、`cur`（USD/EUR/ETH/BTC）、`chain`、`all=1`（Show all）均进 URL，可分享/回退；分类筛选：另有 `/rankings/category/<name>`（搜索结果所见）与首页 “145 categories”；时间周期筛选：period 参数（24h/7d/month，榜单 Volume 列随之在 24h/7d 间切换）。
- 排序：默认排序未在抓取文本中明示为哪一列；官方博客《DappRadar Rankings Explained》（https://dappradar.com/blog/dappradar-rankings-explained ，搜索结果所见）称按 Balance、Unique Active Wallets、Volume 三个指标排序，呈现于三个时间周期；榜单页表头是否可点切换排序：未核实；行内 “+N” 升降标记表明排名是与上一周期比较的动态排名。
- 信任评分：**无信任分/无评分**；核心指标 UAW（Unique Active Wallets）：官方博客定义 “the number of individual Web3 wallets that have connected to a dapp over a given period of time”，并明确 “UAW differs from a regular user count because one person can have multiple wallets”；只计与 dapp 智能合约交互的钱包，链下行为不计；无 UAW/TVL 时显示 “—”（大量行如此）；无“评分不足”类文案。另首页 Gambling 专区自带方法论脚注：“Measured from verified casino hot / deposit wallets on Ethereum, BSC, Solana and Tron. Raw inbound flow can include treasury and market-maker transfers, so figures are indicative of on-chain scale rather than exact player deposits.”——四家唯一在榜单区直接写出“数字是示意性、非精确值”的免责句式。
- 详情页：未直接打开验证（一次打开尝试遇 429，按要求未重试）；间接证据：官方博客称 Rankings 页有 Category / Balance / UAW / Volume / Activity（趋势线）五部分；首页 Gambling 专区结构：Deposit Volume（24h 链上，$47.94M）、Depositors（24h 唯一钱包，58.40k）、On-chain Balance（$206.02M）、Casinos Tracked（43，ETH·BSC·Solana·Tron）、Daily Deposit Volume（近 15 日图）、Active Players（每日唯一存款钱包，近 15 日图）、Top Casinos 24h；详情页是否含简介、费用、社交链接、风险提示：全部未核实。
- 推广/推荐：首页与 Rankings 页未看到 Sponsored / Featured 标记；但首页有 “Trending Projects / On the Radar / Hot Pairs LIVE / Newly Added / Narratives” 等编辑策划区，与 Top Dapps Overall 榜单分区呈现，未见“推荐”与“自然”的文字区分；是否存在付费推广位：未核实。
- 移动端：无 m. 子域；**原生 App 已不存在**——AppBrain 记录 “DappRadar: Web3 NFT Portfolio” 于 2025-02-15 从 Google Play 下架（最后版本 1.0.43643，2023-11-10 更新，88k 安装，标注 No ads）；因此移动端当前只有响应式 Web 一条线；手机上榜单形态、一屏几行、底部悬浮条/底部栏、触摸尺寸、表格处理、键盘与安全区：全部未核实；**数字分页已验证**：URL 形态为 /rankings/protocol/base/page/2/、/page/3/，即服务端数字分页，每页 50 条；移动端分页控件是完整数字页码还是仅 Prev/Next——未核实；链选择器在手机上是下拉、底部抽屉还是常驻列表——未核实。
- 数据来源与更新：首页自述 “Live, near real-time data across 90+ chains”“now ticking by the second”；指标条带 24h 变化；Market Sentiment 区注 “Sentiment & index computed by DappRadar from live market data — approximations, not official figures.”；数据刷新频率的具体分钟数、来源链/节点：未核实。
- **可借鉴**：① 左侧链筛选树按 L1/L2/EVM/Gaming/Other 分组、每项带数量、筛选状态进 URL（?period/cur/chain/all），可分享、可回退（JB8 的链筛选器可用同样“分组 + 计数 + URL 同步”做法；计数须为真实后端计数，无数据项仍列出时要标 0 而不是隐藏，除非产品定义为仅展示有数据项）；② UAW（唯一活跃钱包）+ Volume + Balance + TVL 四列并行 + 行内 “+N” 升降标记 + “Showing dapps with recorded activity. Show all” 的口径开关；③ Gambling 专区在榜单区直接写 “figures are indicative of on-chain scale rather than exact player deposits”，以及 Sentiment 区 “approximations, not official figures”——JB8 对无法精确核实的数字（尤其赌场/链上估算值）应学这种“在数字旁边写清口径”的做法，而不是只在页脚放免责。**不可照搬**：DappRadar 的榜单口径——首页 “Top Dapps Overall” 把代币（DOGE、DAI、LINK）与 dapp 混排、且 UAW 只计触链钱包（链下活跃大、链上动作少的 dapp 会被系统性低估）；JB8 不得照搬这种“代币与应用混排、单链上口径定排名”的做法；CEX/赌场类以链下运营为主的平台若用 UAW 排名会失真，须用 JB8 自己的多维口径。

### 1.4 懂球帝与虎扑 H5、底部悬浮广告

#### 懂球帝 — https://m.dongqiudi.com/
- 文本抓取实测（2026-11-30 02:30 UTC）：移动站首页标题“头条新闻资讯_懂球帝”，提取到 14 条列表项，形态为单列标题流；前 4 条为“置顶”商业冠名标题，如“置顶剑南春｜曼城 2-2 阿森纳距榜首 6 分，恩佐破门，廷贝尔扳平 28955 评论”；其余为时间流。全文检索提取文本：**无任何“下载 App / 打开 App / 底部广告 / 关闭 / 收起 / 广告”字样，无底部导航文字，无底部悬浮条文字**。
- 移动站下载引导页 https://m.dongqiudi.com/guide ：标题“懂球帝 App 官方下载（iPhone / 安卓 / 鸿蒙）_懂球帝”；分步安装指引；官方渠道分述：iPhone/iPad 在 App Store 搜“懂球帝”，应用名“懂球帝 - 球迷优选 · 大赛标配”，需 iOS 13.0+；安卓在应用宝搜或点本页“下载”按钮获取官方包（来自 `apk.dongqiudi.com`）；纯血鸿蒙在华为应用市场搜；网页版手机打开 `m.dongqiudi.com`，电脑打开 `www.dongqiudi.com`；内容栏目介绍：比赛直播、足球新闻、赛事数据（积分榜、射手榜）。该页提取文本中**同样无底部悬浮广告条文字、无关闭按钮文字**。下载引导是集中在独立页面，而非在首页文本中以悬浮条形式出现（是否另有 JS 渲染的悬浮条，文本抓取看不到——未核实）。
- 桌面站对照 https://dongqiudi.com/ ：标题“懂球帝_足球新闻_2026 世界杯_NBA/CBA 新闻_足球直播比分_英超西甲数据”；顶部模块“今日重要赛事 11 月 30 日 · 42 场”，随后 11 条卡片，含分类（足球/篮球/英超/西甲/中超/五洲）、时间、评论数；桌面提取文本同样无底部广告/下载条/关闭按钮文字；移动与桌面在文本层面的差异主要是：移动为纯标题时间流，桌面多了“今日重要赛事·42 场”聚合头与分类标签。
- **底部悬浮广告逐项结论（懂球帝）：位置、尺寸与高度、是否随滚动固定、是否可关闭、可否收起、关闭后是否再次出现、是否遮挡底部导航或按钮、滑动列表时是否影响手势、键盘弹出时如何处理、iOS/Android 底部安全区适配——全部未核实。** 文本抓取无位置信息。
- **用户截图是唯一形态参考**：用户 2026-11-30 10:25 发的第一张截图本身就是懂球帝手机页，底部有一条黑色悬浮条（懂球帝图标 + “免费下载懂球帝App / 比分直播·进球提醒·完整数据” + 黄色“免费下载”按钮）。这是目前唯一可用的懂球帝底部条形态证据；其滚动固定、关闭、遮挡、安全区等行为仍须真机复核。
- 间接证据（非直接实测，仅供警示）：工信部 2026-11-23 通报（2026 年第 7 批，总第 60 批）：23 款 App/SDK 存在“信息窗口乱跳转、信息窗口无法关闭”等问题，懂球帝、虎扑等在列；用户投诉（Threads，2026-11-16 前后）称懂球帝“广告多、界面乱”“摇一摇触发广告跳转、小广告难关闭”，属个人体验陈述，非实测。来源：https://3g.k.sohu.com/t/n1082268491 、https://www.sohu.com/a/1105341567_118779 。
- **可借鉴**：① 单列标题流 + 置顶标识 + 时间/评论数：每条一眼可扫标题、时间、评论量；置顶有明确文字标识，不伪装成普通内容（适用于 JB8.ai 首页、分类页、资讯/文章列表）；② “今日重要赛事 · 场次总数”聚合头（桌面站实测）：用一行聚合头先给全天概览，再列明细（适用于 JB8.ai 首页、浏览器页今日数据概览头）；③ App 下载引导集中到独立 `/guide` 页：分 iOS/Android/鸿蒙三路写清步骤与官方来源域名，不依赖每页悬浮条反复推销（适用于 JB8.ai 的 App/下载引导，减轻全站悬浮条压力）。**不可照搬**：信息窗口乱跳转 / 摇一摇误触跳转的做法（工信部通报点名懂球帝“信息窗口乱跳转”；用户投诉称摇一摇即跳转、小广告难关闭）；JB8.ai 不可采用任何晃动触发跳转、关闭键位置不定、点击穿透式跳转。

#### 虎扑 — https://m.hupu.com/
- 移动站首页（2026-11-30 02:30 UTC）：标题“虎扑体育-手机虎扑网”；提取到 30 条列表项，形态为“[分区]标题 + 回复数/亮数 + 分类”，例如“[流言板]Shams：爵士两年合同签下卡梅伦-托马斯，裁掉托尼-布拉德利 339 50 篮球资讯”；列表末尾提取到一张图片元素：`[Image 0: 打开虎扑App]`，地址 `https://activity-static.hoopchina.com.cn/images/22613-o0xdvurc-upload-1655126754737-2.png`——本次唯一与“打开 App”相关的页面元素证据。**关键限定**：文本抓取不提供该图片在视口中的位置、尺寸、是否 `fixed`、是否可关闭，**不能据此断定它就是“底部悬浮广告/下载条”**——它可能只是页面内一张 App 引导图。位置、固定、关闭等均写未核实。
- 移动站详情页 https://m.hupu.com/bbs/631647702.html （标题“垃圾虎扑，为什么总是自己弹出广告，关-步行街主干道-虎扑社区”）：楼主帖（2025-04-12，安徽）：“有没有其他看球软件，不想用虎扑了，总是切回界面时自动下载广告 APP，烦死了”；回复中有“收起”控件文字；另有 GIF、亮了、回复等互动元素；该页提取文本中无底部悬浮广告/下载条/关闭按钮文字。
- 桌面站 https://www.hupu.com/ （实际返回 https://hupu.com/ ）：顶部“虎扑资讯”、赛程入口行（英雄联盟/CS2/王者荣耀/绝地求生/无畏契约/和平精英赛程）、“篮球热榜 Top 10”“足球热榜 Top 10”“步行街热榜 Top 10”、热门话题分区（步行街/影视娱乐/游戏/装备/数码/汽车）；桌面提取文本同样无底部广告/下载条文字；移动与桌面差异：移动是单列时间流，桌面是多栏“热榜 Top 10 + 分区导航”。
- 底部悬浮广告逐项结论（虎扑）：位置、尺寸与高度、是否随滚动固定、是否可关闭、可否收起、关闭后是否再次出现、是否遮挡底部导航或按钮、滑动列表时是否影响手势、键盘弹出时如何处理、iOS/Android 底部安全区适配——全部未核实。
- 间接证据（非直接实测，仅供警示）：虎扑社区帖（2026-11-24，https://bbs.hupu.com/644184342.html ）多名用户投诉开屏广告：关闭键位置不固定（“一会左下角一会右上角”）、“每次一动手机就跳转到广告”“摇一摇跳转”、切回 App 跳转支付宝/下载页；另一帖（https://bbs.hupu.com/644185803.html ）称“之前一切换别的 APP 回来，虎扑就跳到支付宝去”“直接下载软件，比应用下的都快，还不能取消”。以上为用户投诉原文摘要，非实测，且针对的是 App 开屏广告而非 H5 底部条，不可直接等同于 H5 形态。工信部 2026-11-23 通报同样点名虎扑“信息窗口乱跳转”。
- **可借鉴**：① 帖子卡片 = [分区]标题 + 回复数 + 亮数 + 分类：分区标签让用户未点开即知内容类型与热度（适用于 JB8.ai 分类页、社区/资讯列表、排行榜卡片）；② 桌面站 Top 10 热榜分栏（篮球/足球/步行街各 Top 10）+ 热门话题分区导航（适用于 JB8.ai 首页榜单区、浏览器页桌面端）；③ 详情页互动元素就近放置：回复、亮了、收起等操作紧贴内容，不另开一层（适用于 JB8.ai 详情页、社区帖详情）。**不可照搬**：开屏广告关闭键位置不固定、切回 App 即跳转/自动下载的做法（用户投诉关闭键“一会左下角一会右上角”、切回即跳支付宝/下载页；工信部同日通报亦点名虎扑乱跳转）；JB8.ai 的关闭键位置必须固定、一次点击即关闭、绝不自动下载。

#### 底部悬浮广告通用做法（行业资料，非两站实测）
- 形态与尺寸：最常用形态是底部锚定条（sticky footer / anchor ad），`position: fixed; bottom: 0`，随滚动保持可见；移动端常用 320×50，较大者 320×100，桌面 728×90。来源：https://weforads.com/blog/sticky-ads-best-practices/ 。高度上限有两套口径：WeForAds 建议移动端不超过视口高度 15%（667px 视口约 ≤100px，最稳 50–70px）；Better Ads Standards / Google 的硬线是**不超过 30% 屏幕**，超过即属“large sticky ad”违规体验。来源：同上；https://cafemedia.com/best-practices-for-sticky-elements-in-ux-design/ ；https://www.betterads.org/news/pg-backed-group-targets-annoying-ads 。同一视口只允许一个 sticky 展示单元；顶部 + 底部不可同时出现；容器须不透明、有明确边界/阴影，与正文区分。
- 出现时机：建议滚动 100–200px 后以 200–300ms ease-out 滑入，而非首屏立即弹出；Google anchor 广告则在用户与页面交互后出现，顶部锚点仅在用户下滚足够远、不遮挡品牌/导航时才出现。来源：同上；https://support.google.com/adsense/answer/15484692?hl=en&ref_topic=9261304 。
- 关闭 / 收起 / 记忆 / 频次：关闭按钮是 Google 政策与 Better Ads 的硬性要求：可见、可立即操作（不等待广告渲染完成）、图标与背景对比清晰；视觉尺寸 ≥24×24px，移动端触摸目标 44×44px，位置通常在容器右上角。关闭行为：关闭后本页会话内应保持关闭，不可在同一页再次弹出；下一页导航后重新出现是可接受的。Google 要求关闭是“整个容器消失”，而不只是缩成更小尺寸。收起（collapsible）：Google AdSense 2024-11-14 推出的可折叠锚点广告会在移动端自动加高以提升可见度，用户可立即折叠回标准锚点尺寸；动态锚点（dynamic anchors）还可扩大、折叠或缩到角落；移动端动态锚点按用户做频次上限。频次控制通用做法：除 Google 的按用户频次上限外，行业指南建议刷新间隔 ≥30 秒且仅在可见时刷新；关闭率健康区间 5–15%，>25% 说明过于侵扰。
- 与底部导航共存：正文/页脚须加与广告条等高的 `padding-bottom`，使最后一段与导航不被遮挡；广告条与浏览器 UI（iOS 地址栏/底部导航）之间至少留 10px 空隙；横屏时应隐藏或缩小，否则占比过大。
- 安全区 safe-area：前提是 `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`，否则 `env()` 不生效；iOS 11.2+ 用 `env()`，更早用 `constant()`，两者须同时写且顺序不可换。做法：底部固定条用 `padding-bottom: env(safe-area-inset-bottom)`（iPhone X+ 底部 Home Indicator 约 34px），或 `height: calc(55px + env(safe-area-inset-bottom))`、`bottom: calc(0.85rem + env(safe-area-inset-bottom))`；左右亦可用 `max(16px, env(safe-area-inset-left/right))`。来源：https://juejin.cn/post/7398044739893936165 、https://juejin.cn/post/6844904106088202254 。百度白皮书 5.0 亦要求：iOS 全面屏手机底部横线不可遮挡页面具体功能和内容；首屏主体内容须占 50% 以上；列表页一屏广告面积 <1/3；正文标题至正文结束前禁止插广告。**注意：百度对搜索落地页的要求是“禁止底部悬浮广告”，与 JB8.ai 自有站内广告位是不同场景，不可混用口径**——JB8.ai 应以 Better Ads 30% 线 + 自有频次控制为准，而非照搬百度落地页禁令。
- 键盘避让：iOS Safari 上 `position: fixed` 元素在虚拟键盘弹出时**不会随视觉视口重定位**，会被键盘盖住或盖住输入框；Android Chrome 108+ 起默认只缩小视觉视口，`fixed` 同样留在原地被键盘覆盖。通用解法（三选一，需实测组合）：(1) 输入聚焦时隐藏底部固定条/导航（监听 `focusin/focusout` 或 `visualViewport.resize`，当 `visualViewport.height < innerHeight × 0.75` 判定键盘打开）；键盘关闭后恢复；(2) Android 用 `interactive-widget=resizes-content` 让布局视口随键盘收缩（iOS 不支持，需 JS `visualViewport` 回退）；(3) 关键操作条改用 `position: sticky; bottom: 0` 而非 `fixed`。另需保证输入框 `scrollIntoView` 后不被固定条遮挡；输入字号 ≥16px 避免 iOS 自动缩放。

#### H5 整体页面升级的通用模式（公开资料，非两站实测）
- 列表与卡片：移动端一屏 3–5 条、单列大卡片；把图片、标题、关键属性（评分/分类/价格）压缩进一张卡片；卡片优于 dense 表格，触摸目标更大、布局更易伸缩。
- 筛选器：默认收起，筛选与排序收进底部抽屉或顶部折叠条，默认不展开；高频维度精简到 3–5 个，其余进高级筛选。底部抽屉规范：最大高度 50–70%（不超过 80%），顶部有拖拽把手（40×4），背景点击关闭，内有滚动区，底部常驻 CTA；筛选条件以标签形式置顶显示，可逐个取消。桌面与移动对照：桌面可用左侧常驻面板，移动必须收进抽屉/折叠条。
- 底部导航栏：3–5 个一级目的地，超过 5 个改抽屉/“更多”；主操作放底部拇指自然区（屏幕下半部），顶部 20% 避免放主操作。底部导航与悬浮广告不可叠加：二者须在垂直空间上分区（导航在最底、广告在其上，或二选一），且内容区 `padding-bottom` 须等于两者高度之和 + 安全区。
- 搜索框位置：拇指可达，放顶部常驻或作为底部导航独立入口；点击后全宽展开并自动聚焦唤起键盘。移动端联想建议只给 3–4 条（桌面 6–8 条），每多一条都挤压结果预览。零结果页必须设计出路（推荐/清空筛选/热门），不可空白；弱网要有超时提示与重试按钮、图片占位与渐进加载。
- 分页 / 无限滚动 / 加载更多：三者不可互换，按任务选：分页适用于需回访/比较/分享定位的集合（搜索结果、筛选后目录），每页有稳定 URL；无限滚动适用于无明确目标的浏览流（资讯流、时间线）；“加载更多”按钮是折中，适用于列表有明确终点、页脚须可达、每次加载有成本（流量/API 计费）的场景。关键实现点：无限滚动触发点应在距底部约一屏时预加载；每页量以填满视口约两倍为宜（行列表约 20 条）；必须保留返回后位置恢复、加载态、到底提示与“返回顶部并调整筛选”；分页切换后须滚动到顶、管理焦点。
- 触摸区域与按钮尺寸：Apple HIG 44×44pt、Material 48×48dp、WCAG 2.2 AA 最低 24×24 CSS px（AAA 44×44）；通用落地标准：**所有可交互元素 ≥44×44 CSS px**，视觉图标更小时用 padding 撑大触摸区；相邻目标间距 ≥8px。正文 16 CSS px 起步；勿依赖 hover（触屏无 hover）；行操作须有可见控件或带视觉提示的滑动操作，不可只藏在 hover 里。
- 横向溢出处理：禁止整页横向滚动；表格/图表改为局部横向滚动、堆叠或分页，页面本身 `overflow-x: clip`（用 `clip` 而非 `hidden`，以免破坏 `position: sticky`）。
- 骨架屏与加载态：等待 >400ms 用骨架屏而非转圈 spinner，感知速度明显更好；骨架须与最终布局同形，避免布局抖动（CLS）；图片用占位 + 渐进加载。

### 1.5 OKLink 与懂球帝真机观察（两环境，2026-11-30 10:29–10:34 CST）

两环境结论一致，均为失败/部分失败；以下只写实际看到的东西。

- **视口问题仍未解决**：两环境截图均为 1919×998 桌面宽度，未能切换为约 390px 手机窄视口；浏览器工具中没有可用的视口尺寸设置。因此“真机手机视口”观察点在本环境下仍无法实现；以下 OKLink 结论均为该宽屏渲染下的观察，底部安全区、键盘顶起等手机专属表现无法作答。
- **懂球帝 https://m.dongqiudi.com —— 仍是 Forbidden**：打开即白底左上角仅一行纯文本“Forbidden”，无任何可交互元素（refs=0）、无验证入口；两次刷新（第二次前等待 30 秒）结果完全相同。按“已拒绝则不再换路”的结果，未再尝试其他路径。因此底部悬浮广告条的全部观察点（滚动时是否固定、高度与形态、有无关闭/收起按钮、关闭后是否消失、是否遮挡内容或按钮、是否影响上下滑动、底部安全区处理）均无法作答。这是两个环境下连续复现的拦截结果。懂球帝需改用可正常访问该站的网络/真机复核。
- **OKLink https://www.oklink.com/zh-hans —— 静态骨架可看，动态数据在新环境下同样加载失败**：
  - 首页：顶部仅 OKLINK logo、“浏览器”下拉、语言图标；首屏黑色 Hero 居中大标题“全球领先的 Web3 数据分析平台”、副标题“区块链浏览器、链上数据分析及服务”；搜索框居中、占位“搜索地址 / 交易 / 区块 / 代币”，右侧紫色圆形搜索按钮，输入后出现清除×按钮。下方依次为“多链数据，一站解决 自定义”、“区块链之旅，从这里开始”（中心化机构资产看板、Gas Tracker、用户体验反馈、字节码反编译卡片）、邮箱订阅区、页脚链列表与用户条款/隐私条款；右下角有蓝色圆形客服/反馈悬浮按钮；首页未见底部悬浮广告条。
  - 最新区块/交易模块：多链数据区显示“数据加载失败 / 请刷新后重试”并有“刷新”按钮，与上一环境完全一致，未出现最新区块、最新交易列表。Gas Tracker 卡片显示“ETH 最佳手续费 0 Gwei”，疑似陈旧/占位值，不可采信。
  - 链切换：点击顶部“浏览器”下拉，左侧仅一段平台介绍文案，右侧只显示望远镜插画与“未找到相关结果”，未加载出任何链列表，该入口在本环境下不可用。替代入口是页脚的链文字链接：Litecoin、Bitcoin、Bitcoin Cash、Tether USD、Ethereum、EthereumPoW、Ethereum Classic、TRON、DASH、OKT Chain、BNB Chain、Polygon、Solana、Avalanche-C、Optimism、Fantom、Aptos、Arbitrum One、zkSync Era、StarkNet、Beacon Chain、X Layer、Sui、Dogecoin 等。
  - 搜索框与建议：单点搜索框不弹出建议；输入以太坊地址 0x742d35Cc6634C0532925a3b844Bc454e4438f44e 后先显示“搜索中…”骨架，随后为“无搜索结果 / 未在当前链找到相关结果，请确认搜索内容或点击 搜索全站 进行全站搜索”，未见地址/交易/区块/代币等类型识别标签——搜索默认按当前链先行匹配，未自动识别该地址所属的以太坊链。全站搜索跳转至 https://www.oklink.com/zh-hans/multi-search#key=0x742d35Cc6634C0532925a3b844Bc454e4438f44e ，结果为“未找到数据 / 抱歉，全站搜索暂不支持搜索您输入的内容”，无结果列表。
  - 地址详情页（直接打开 https://www.oklink.com/zh-hans/ethereum/address/0x742d35Cc6634C0532925a3b844Bc454e4438f44e ，/eth/ 会 301 重定向为 /ethereum/）：先长时间停留在“加载中”旋转态，加载完成后为单栏窄卡片布局：顶部为地址全串（可复制）与 Ethereum 标签；资产总览“总资产 $0.00、ETH 0、USDT 0、USDC 0”；其下持仓区仅有代币/金额占位条与“持仓信息更新于 --”；交易区为“该地址下暂无交易”空态插画。地址页顶部另有“Ethereum”链下拉与搜索框，次级导航为“区块链 / 代币 & NFT / 开发者 / 更多”。向下滚动一屏后即到页脚，中间大面积空白，未见持仓/交易列表的切换 Tab 或表格。Env 1 另显示“首次交易时间 2016/08/01 07:21:36 +UTC”与“在 ETH 区块链上共完成了 3,900 笔交易”，Env 2 未显示这两项，数据缺失程度更重。**$0/0 笔与该地址的公开已知活跃度明显不符，应判定为本环境数据接口未取到真实数据，而非真实余额，不可引用为该地址的真实资产结论。**
- **与 JB8.ai 可对照的差异（仅基于所见）**：OKLink 采用“居中 Hero 单搜索框 + 先链内搜索、再全站搜索”的两段式搜索；链切换主入口为顶部“浏览器”下拉（本次未加载出列表），页脚另有纯文字链列表；地址页为单栏卡片式，资产总览在上、持仓与交易空态在下，无多 Tab 切换；**数据失败时以“$0/暂无交易”空态呈现，容易被误读为真实零余额——这是 JB8.ai 可对照的风险点：失败态应与真实零值明确区分。**
- 未完成：懂球帝底部广告条全部观察点；OKLink 最新区块/交易、链切换列表、搜索建议类型识别、地址真实持仓与交易列表（两环境均数据加载失败）；约 390px 真机手机视口下的全部布局、键盘与底部安全区。懂球帝需改用可正常访问该站的网络/真机复核，OKLink 需在数据接口可达的环境或真机上复核。

---

## 1.6 用户提供的 OKLink 手机截图（第一手证据，2026-11-30 10:38）

用户在自己手机上截了三张 OKLink 图，作为浏览器交互的第一手参考。地址与我们浏览器截图（用户 10:25 第三张）是同一个 TRON 地址 **TJZ3ju3HumAZDt3nj69YpHepBpnshm4sWQ**。以下逐张记录截图所见，不加推断。

**图 1：搜索建议页。** 输入 TRON 地址后：搜索框带清除 × 与“取消”；结果按类型分 Tab，当前为“地址”Tab；链 chip（TRON 红标）；结果数“地址 (1)”；结果卡片显示完整地址 + TRON 标签。——这是 OKLink 搜索建议的实机形态：**类型 Tab + 链 chip + 结果计数 + 完整地址卡片 + 清除/取消**，五要素同屏。

**图 2：TRON 地址页（浅色 H5）。** 黑顶栏 OKLINK + 搜索/九宫格图标；“TRON 浏览器”标题 + 链标 + “更多”下拉；地址区：彩色 identicon 头像 + “地址” + 复制/二维码/分享三个操作按钮；地址大字换行显示；资产卡：“TRON 链总资产 < $0.01”、-99.59% 红色跌幅 + “点击查看全部资产”按钮；TRX/USDT/USDC 持仓分行列出；“展开”收起按钮；三 Tab：交易 / 代币转账 / 代币余额；日期范围选择器 2026/06/03 → 2026/11/30；右下角蓝色圆形客服悬浮按钮。——这是 OKLink 地址页的实机 H5 形态：**黑顶栏 + identicon + 三操作按钮 + 资产总卡 + 持仓列表 + 展开折叠 + 三 Tab + 日期范围 + 右下角客服浮钮**。资产数值以截图显示为准（“< $0.01、-99.59%”为截图当时的显示值，未独立核实该地址真实余额）。

**图 3：代币转账 Tab。** TRC20 / NFT / TRC10 子 Tab；筛选行：代币“全部”下拉、数量排序、日期；“仅展示数量 ≥ 1 的转账”开关；总数 351；条目带代币图标 + 名称；数量筛选是底部弹出层（最小值–最大值输入 + 重置/确定按钮）。——这是 OKLink 转账筛选的实机形态：**代币标准子 Tab + 代币下拉 + 数量排序 + 日期 + 数量下限开关 + 总数 + 底部弹出层数量筛选（最小值–最大值 + 重置/确定）**。

**这三张图补上了本报告最大的 OKLink H5 缺口。** (a) 组文本抓取中 OKLink H5 全部未核实（JS 重型页仅得 4 行文本）；云端浏览器两环境又都是 1919×998 桌面宽度且数据加载失败。用户手机截图是目前唯一真实的 OKLink H5 证据，浏览器整改的搜索建议、地址页、转账筛选三处验收以这三张图为准（见 §7.1）。但 OKLink 只是其中一家参考：用户明确要求**不要只参考 OKLink，要参考其他头部区块链浏览器**——Etherscan、BscScan、Tronscan、Solscan、Blockchair、Arbiscan、Polygonscan、Basescan、Snowtrace、NearBlocks、Aptos Explorer 必须同等深度研究，尤其 H5 端；浏览器整改的验收标准对齐头部水平，不只抄 OKLink 一家。§1.1、§2.1、§3.1、§4.1 已按此要求逐家写清交互模式与可借鉴点；§7.1 的验收条逐项注明出处竞品，不只写 OKLink。

## 1.7 用户提供的懂球帝手机截图（第一手证据，2026-11-30 10:39–10:40）

用户补发两张自己手机上的懂球帝截图（红笔圈出底部），明确说“这是懂球帝的底部广告”。两张图滚动位置不同，底部条形态一致。以下逐项记录截图所见：

- **形态**：一条固定在屏幕底部的黑色横条，约 60–70px 高，滚动时一直悬停在底部，内容列表在它上方滚动、不被它盖住操作区。两张图、不同滚动位置，条的位置与高度都一样。
- **条内内容（从左到右）**：绿色懂球帝图标 + 加粗标题“免费下载懂球帝App” + 小字副文案“比分直播 · 进球提醒 · 完整数据” + 右侧黄色药丸按钮“免费下载”。
- **关闭按钮**：条上没有看到关闭 × 按钮（以截图为准，如需确认可再核）。
- **客服浮钮**：同一屏右侧还有一个独立的紫色圆形“客服 8:00~24:00”悬浮按钮，位置在底部横条上方，不与横条重叠。
- **与 §1.4 的关系**：(d) 组文本抓取中懂球帝底部条全部未核实、云端浏览器两环境均 Forbidden；这两张用户截图是目前唯一实证的懂球帝底部条形态，更新 §1.4 的“未核实”结论：**位置（底部固定）、高度（约 60–70px）、滚动固定（一直悬停）、内容在上方滚动不盖操作区、条内无可见关闭×、客服浮钮在条上方不重叠**——六项已证实。仍未核实：关闭/收起行为（条上无 ×，是否可关闭、可否收起、关闭后是否重现）、频次、键盘弹出时行为、安全区处理。

**注意与我们指令的差别（重要）：懂球帝这条本身看不到关闭按钮，但我们的悬浮广告按 2026-11-30 10:25 指令必须可关闭、可收起，关闭后按规则记忆状态、不频繁重现——形态学懂球帝，关闭与频控按我们的指令做。** 即：学它的固定黑条形态（约 60–70px、滚动悬停、内容上方滚动、图标+标题+副文案+黄色药丸 CTA、客服浮钮分层不重叠），不学它“无关闭按钮”的做法。我们的条必须带固定位置的关闭键（44×44 触摸目标）、可收起、关闭后记忆状态、与弹窗互斥、键盘避让、安全区适配——见 §7.3 验收。这两张截图作为底部悬浮广告的验收对照样本：验收时逐项对照条的位置、高度、滚动行为、内容滚动、CTA 形态、客服浮钮分层六项，再逐项核对我们指令要求的关闭/收起/记忆/频控/键盘/安全区六项。

---

---

## 1.8 用户提供的咖菲直播 APP 底部悬浮广告参考图（2026-11-30）

用户又补了一张底部悬浮广告的参考图（咖菲直播 APP），并明确说：**加一个关闭符号就行**。以下记录截图所见：

- **形态**：白色圆角悬浮卡片，左右留边、不贴满全宽，带圆角与阴影，悬浮在内容上方。
- **卡片内容（从左到右）**：左侧橙色圆角图标（电视机图形）+ 加粗标题“咖菲直播 APP” + 小字副文案“更流畅、更高清、不卡顿” + 右侧橙色药丸按钮“立即下载” + **最右侧一个灰色 × 关闭符号**。
- **与懂球帝条的差别**：懂球帝是贴满全宽的黑色固定横条（§1.7，条上无可见关闭 ×）；咖菲是左右留边、不贴满的白色圆角悬浮卡片，带明确的 × 关闭符号。

**结论（写清，照用户原话执行）：我们底部悬浮广告的形态取两家之长——懂球帝式底部固定横条的布局（图标 + 标题 + 副文案 + 右侧药丸 CTA），加上这张图的 × 关闭符号（放最右侧）。** 关闭后按 2026-11-30 10:25 指令记忆状态、不频繁重现，并与弹窗互斥协调。验收时逐项对照：条的位置与高度、滚动固定、内容在上方滚动（懂球帝样本，§1.7）+ × 关闭符号在最右侧、可关闭、可收起、关闭后记忆状态、频次控制、与弹窗互斥、键盘避让、安全区适配（§7.3）。

---

## 2. 竞品对比矩阵

图例：● 有（实测看到） ◐ 有（第三方/官方文档证实，未直接打开页面） ○ 无（实测结构中无此物） ？ 未核实；✕ 无；△ 部分有。矩阵只写各组实际看到的东西，看不到的写“未核实”，不编造。

### 2.1 区块链浏览器组（12 家）

| 功能 | OKLink | Etherscan | BscScan | Tronscan | Solscan | Blockchair | Arbiscan | Polygonscan | Basescan | Snowtrace | NearBlocks | Aptos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 首页概览卡（币价/市值/TPS/Gas） | ◐ 按链指标卡 | ● 6项 | ● 6项 | ◐ TRX价/TVL/24h量 | ● 供应/质押/TPS/费 | ● 48链价/最新块/均费 | ● ETH+ARB价/最新块/TPS/L1 Batch | ● POL价/市值/TPS/Gas | ● ETH价/市值/最新块/TPS/L1 Batch | ● AVAX价/市值/日交易/烧毁费 | ○ 无概览卡 | ◐ 总供应/质押/TPS/验证者 |
| 最新区块 + 最新交易双栏 | ？ | ● 各6条 | ● 各6条 | ◐ 区块流+TVL/代币表 | ◐ 近期交易/热门代币 | ○ 链墙代替双栏 | ● 双栏+L1→L2 | ● 双栏 | ● 双栏 | ？ 交易流，无双栏文本 | ● 双栏（交易表多空占位） | ◐ 最新交易列表 |
| 搜索自动识别类型 | ◐ 跨链识别 | ● 0x/数字/ENS | ● 同系 | ● TxID/T地址/块/代币名 | ● 签名/地址/代币/.sol | ● 按哈希格式识别链 | ● 同系 | ● 同系 | ● 同系+.base.eth | ◐ 未直接证实 | ◐ 未直接证实 | ● 地址/ANS/version/哈希/高度/币种 |
| 搜索建议下拉 | ● 用户截图：地址Tab+链chip+地址(1)+完整地址卡（见 §1.6） | ◐ 分组建议 | ？ | ？ | ◐ 同名多候选 | ？ | ● Trending代币/地址+键盘提示 | ？ | ？ | ？ | ？ | ◐ 即时下拉结果 |
| 历史记录 | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？（仅Clear Cache） |
| 链切换器 | ◐ URL分链+40链定制 | ○ 单链无 | ○ 单链无 | ○ 单链无（主/测试网分域名） | ○ 单链无 | ○ 链墙即选择器 | ○ 单链无 | ○ 单链无 | ○ 单链无 | ● Multichain+?chainId= | ○ 单链无 | ● 网络选择器main/test/dev/local |
| 地址详情（余额+代币+交易） | ● 用户截图：资产总卡+持仓列表+三Tab+日期范围（见 §1.6） | ● 余额+Tab分组 | ◐ 同模板 | ● Assets+Tokens/DeFi/NFT/Approval+资源 | ● Total Value/SOL/SPL+Portfolio | ◐ 余额/收发/UTXO | ◐ 余额+按类型分组 | ◐ POL余额+分组 | ● ETH余额+ERC-20数+Tab | ◐ AVAX余额+持仓 | ● 余额/质押/存储/创建时间 | ◐ Tab:交易/币/代币/资源/模块 |
| 交易详情（状态/块/时间/收发/金额/费/确认数） | ◐ 常规+ERC-4337 | ● 齐全，确认数未见 | ◐ 常规 | ● Result+Status双字段，确认数以状态代 | ◐ 状态/Slot/费/指令 | ◐ 状态/块/费/输入输出 | ◐ 常规 | ◐ 常规 | ◐ 同模板 | ● 状态/块/确认数大数字/费 | ◐ 哈希/方法/存入值/收发/块 | ◐ 状态/发送方/Gas/函数/Actions |
| 区块详情 | ？ | ● 高度/状态/奖励/大小/Gas/Blob | ◐ 验证者字段 | ◐ 高度/出块方/交易数 | ？ | ◐ 矿工/大小/交易数/总费 | ◐ 高度/时间/交易数/Gas | ◐ 验证者/Gas | ？ | ？ | ◐ 高度/时间/Tgas/作者 | ◐ 高度/交易 |
| 代币详情（合约/精度/供应/持有/转账） | ◐ 跨链统一视图 | ● 供应/持有/价格/市值/合约+ABI | ◐ 供应/持有/合约 | ◐ 合约/持有/转账/事件 | ◐ 供应/持有/转账（须mint地址） | ◐ ERC-20名/符号/精度 | ◐ ERC-20/721 | ◐ 持有/转账/供应/源码 | ？ | ？ | ◐ Tokens/MT/NFT三类 | ◐ Coin/NFT/Object页 |
| 真实分页（页码/总数/每页条数） | ◐ 用户截图：代币转账总数351+底部弹出层筛选（见 §1.6） | ◐ 25条先览+View All | ？ | ● 页码+总数+20/页+跳页 | ● Item 1 to 10+每页选择 | ◐ 总数+more rows | ？ | ？ | ◐ 25条+总数 | ？ | ◐ 总数+View All | ◐ 分页列表+20块窗口 |
| 筛选 | ◐ 用户截图：TRC20/NFT/TRC10子Tab+代币下拉+数量排序+日期+数量≥1开关（见 §1.6） | ◐ Advanced Filter | ？ | ● 按代币标准筛 | ◐ 有筛选入口，项未见 | ● 金额/时间/费率/类型/高度/确认数 | ◐ Advanced Filter入口 | ？ | ？ | ？ | ● 类型过滤器 | ● User/All+入口函数 |
| 数据来源标注 | ？ | ◐ 代币市值标CoinMarketCap | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ |
| 更新时间标注 | ？ | ● 相对时间 | ● 相对时间 | ● 相对+部分UTC | ● 相对时间 | ● 相对时间 | ● 相对时间 | ● 相对时间 | ● 相对时间 | ● 相对+绝对UTC并列 | ● 相对时间 | ？ |
| 移动端表格处理 | ● 用户截图：单列卡片+三Tab+底部弹出层筛选（见 §1.6） | ◐ 单列卡片（截图） | ◐ 单列堆叠（截图） | ◐ 2025重做 | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ |
| 广告位形态 | ？ | ● 首页2×Ad+交易页Sponsored | ● 首页AdAdAd+代币页横幅 | ？ | ● 地址页1×Ad | ● 列表页顶部4条赌场广告，无标注文字 | ○ 首页未见Ad | ○ 首页未见Ad | ● 地址页Sponsored栏 | ○ 首页未见商业广告 | ○ 未见广告 | ○ 未见广告 |

注：OKLink 列中“搜索建议下拉、地址详情、真实分页、筛选、移动端表格处理”五格已按用户 2026-11-30 10:38 手机截图更新（见 §1.6）；其余 OKLink 格仍为 (a) 组文本抓取结论。

### 2.2 博彩评测网站组（6 家）

| 核心功能 | 头部加密评测站 A | AskGamblers | Casino.org | Chipy | CasinoGuru | CryptoCasinos (.com) |
|---|---|---|---|---|---|---|
| 榜单筛选 | ✕（编辑 Top 10，无交互筛选） | ✓（rating、review count、bonus type、licence、payment、provider、currency、language，FAQ 原文） | △（按地区/类别分站分流，无通用筛选器） | ✓（Verified/Free/Player Type；Mobile App/Live Dealer 版本筛） | △（顶部 All/Recommended/Newly opened/Big brands + 方法文称可按游戏/供应商筛；控件清单未核实） | ✕（仅类别 chips 跳转，无筛选器） |
| 排序 | ✓ 综合评分顺序 | ✓ rating / review count 等 | ✓ 专家评分/类别最佳 | ✓ Relevant / Top Rated / Newest | ✓ Safety Index 顺序 + Show More/分页 | ✓ 排名顺序，无切换控件 |
| 评分展示 | 数字 x.x/5 | 双分：CasinoRank 1–10 + Player Rating /10 | 数字 x.x/5 + Excellent 等文字档 | 数字 + 文字档（Very Good/Excellent） | Safety Index x.x/10 + High/Very high 等 | 数字（如 9.9；“/10”后缀未核实） |
| 评分数量 | ✕（无评分数） | ✓（如 21 / 34 reviews） | ✕（仅 400+ casinos reviewed 总量） | ✓（票数，如 (161)；1–5 星分布票数） | ✓（用户评价数，如 6/17/184） | 未核实（首页未见） |
| 奖金呈现 | △（headline 弱化，重 wagering/流水/封顶；缺失时明写未公布） | △（榜单筛含 bonus type；详情奖金条款细节未核实） | ✓（headline + 对比表单列 wagering 与有效期） | ✓（最结构化：Player Type/Wagering/Min. deposit/Max cash out/Game types/Valid until/国家清单） | △（仅奖金类型+headline；wagering 未见） | △（对照表单列 Welcome Bonus headline） |
| 理性博彩提示 | ✓（独立章节，逐家列工具缺失+求助链接） | ✓（详情页 Responsible Gambling 标签分组） | ✓（页尾 Gamble responsibly + FAQ 年龄） | △（Advertiser Disclosure 提及 RG；榜单页 Gambling Tools 内容未核实） | △（卡片要点含 responsible gaming options） | △（首页信任行有 Responsible gambling 字样；详情未核实） |
| 联盟披露 | ✓（页顶句+方法页 Sponsored label+独立披露页） | ✓（详情页独立 Affiliate disclosure 段） | 未核实（提取中未见措辞） | ✓（独立 Advertiser Disclosure 页：Visit 链接佣金） | 未核实（打开页未见措辞；第三方文章不算） | 未核实（.com 首页未见；.cc 披露不属于本站） |
| 推广链接处理 | 未核实（未见按钮文案） | 未核实（未见按钮文案） | 未核实（未见按钮文案） | ✓ Visit（Claim at 之下） | ✓ Visit（对照表末列）+ Play Bonus Booster | 未核实（只见 Read Review/Compare） |
| 用户评价/投诉 | ✕用户评论；△投诉模式分析（无站内投诉流程） | ✓✓（用户评价+官方回复+AGCCS 三方投诉时间线+统计） | ✕评论；△ Report casino 举报入口+避坑名单 | ✓（Player Reviews+投票分布+Bonus worked? 众包验证；无投诉调解） | ✓✓（User reviews+投诉四态计数+black points+关联赌场） | 未核实（首页未见） |
| 移动端布局 | 未核实（像素级）；页面自述移动流量为主 | 未核实；详情页有 Mobile Gaming 内容节 | 未核实；有 mobile 方法段与 Best mobile 类别 | 未核实；Mobile App 为筛选维 | 未核实；页面自述 70%+ 手机，要求响应式 | 未核实 |
| 站内搜索 | 未核实（只见专题分流） | 未核实（面包屑有证据：Home–Casino Complaints–标题） | 未核实（分类导航清晰） | 未核实（分面榜单+视图切换） | 未核实（标签+专题分流） | 未核实（类别 chips） |

### 2.3 平台榜单组（4 家）

| 核心功能 | CoinGecko | CoinMarketCap | DeFiLlama | DappRadar |
|---|---|---|---|---|
| 榜单搜索 | 榜单内搜索框：抓取未见，未核实；全局搜索建议：未核实 | 榜单内搜索框：抓取未见，未核实；全局搜索：第三方称右上搜索框输入即出建议，转述未直接核实 | 榜单内搜索框：抓取未见，未核实；第三方称搜索框可输 compare 比较协议/链，转述未核实 | 榜单内搜索框：抓取未见，未核实；建议：未核实 |
| 筛选 | 抓取未见筛选器；仅见 view=cybersecurity 参数痕迹，未核实 | 榜单页抓取未见筛选器；Spot/衍生品/DEX 分 tab 与 DEX 链筛均为转述，未直接核实 | 抓取未见筛选面板；类别/链交叉表为搜索结果所见，未直接打开，未核实 | 有，抓取直接所见：左侧链树（L1/L2/EVM/Gaming/Other 分组，每项带 dapp 数）+ 分类页 + period/cur/chain/all URL 参数；全部列出（无数字项仍列出） |
| 排序 | 默认 Trust Score 降序；表头可点排序：未核实 | 默认多因子模型分（非纯量）；表头可点排序：未核实 | 默认 TVL 降序；表头有 1d/7d/30d/Fees/Revenue/Spot/Perps/TVL/Growth 切换词，点击生效未核实 | 默认排序口径未明示；官方博客称按 Balance/UAW/Volume 排；表头可点排序：未核实；行内有 “+N” 升降标记 |
| 信任/评分展示 | 有：Trust Score 1–10 整数分 + 五项权重拆解 + 分项明细（流动性/监管/安全/事故/储备金）+ 方法论页 | 无总分列：排名=多因子模型（权重不公开）+ Avg. Liquidity（0–1,200）+ Confidence Indicator（High>75%/Moderate 50–75%/Low<50%） | 无评分：以 TVL/费用/收入等硬指标 + 开源 adapter 方法论代替信任分 | 无评分：以 UAW（唯一活跃钱包）+ Volume + Balance + TVL 为核心指标 |
| 无评分处理 | N/A / - / “unavailable”；无“评分不足”文案 | “Volume data is untracked / Untracked Listing”“No data available”；无“评分不足”文案 | 空格留空 / $0 照实显示；无“评分不足”文案 | —；无“评分不足”文案 |
| 详情页结构 | 简介+事实字段、Spot Markets 表（价/点差/±2%深度/量/占比/更新时间）、Volume by Pair/Currency、Trade Volume 图、Trust Score 五项拆解、CSV/Excel 导出；费率/社交链接未见 | 问答式 About（简介/创始人/上线/受限国家/费用/杠杆）+ 官方链接外跳；交易对表/图表/社交链接未进入抓取，未核实 | 纯数据页：TVL by Chain、Fees/Revenue/Holders Revenue/Incentives/Earnings/清算量（均按链拆分+多周期）、代币/国库/融资/运营开支、Methodology 定义、Income Statement 季表；无简介/社交/费率 | 未直接打开验证；间接证据：Category/Balance/UAW/Volume/Activity；Gambling 专区有存款量/存款人/链上余额/近15日图/Top Casinos |
| 推荐与自然区分 | 榜单未见 Sponsored 标记；详情页有 “Affiliate disclosures” 入口，披露全文未见 | 榜单未见 Sponsored 行；详情页统一 Affiliate 免责 + Disclaimer 页 “affiliate link 以图标标记” 条款 | 抓取全站未见 Sponsored/Featured；仅自家 Research 提示 | 抓取未见 Sponsored/Featured；编辑策划区与榜单分区呈现，无文字区分 |
| 移动端表格处理 | 宽表（榜单 5 列、市场表 10 列）；手机形态：未核实 | 宽表（9 列+法币长串+迷你图）；手机形态：未核实 | 超宽表（协议约 10 列、链约 13 列）；手机形态：未核实 | 宽表（9 列）+ 左侧上百项筛选树；手机形态：未核实 |
| 数据来源与更新时间标注 | 方法论页：量=各交易对之和、剔除拉黑/超 3h 未更新对、BPI 换算；详情页多处 Last Updated + 数据方（CORE3.io/cer.live）；榜单统一更新标注：未见 | 交易所 API 上报、VWAP 定价、Reported vs Adjusted Volume、Web Traffic 每月更新；榜单统一更新标注：未见 | 首页 “Updated 1h ago / as of Nov 30, 2026”；详情页 Methodology 逐条定义并链向 GitHub adapter；第三方称多数每小时刷新 | 首页 “Live, near real-time… ticking by the second”；Sentiment 注 “approximations, not official figures”；具体刷新频率未核实 |

### 2.4 底部悬浮广告形态（懂球帝 / 虎扑 / 参考标准）

| 维度 | 懂球帝 m.dongqiudi.com | 虎扑 m.hupu.com | Google AdSense 锚点（参考标准） | 百度落地页白皮书 5.0（参考标准） |
|---|---|---|---|---|
| 位置 | ● 底部固定横条（用户截图证实，见 §1.7） | 未核实（仅首页末尾一张 alt“打开虎扑 App”图片） | 顶部或底部边缘；顶部仅下滚足够远时出现；可设“仅底部” | 搜索落地页禁止任何位置悬浮/弹窗/遮屏广告 |
| 高度 | ● 约 60–70px（用户截图目测，见 §1.7） | 未核实 | 移动 320×50 为主，可折叠动态锚点自动加高；须 ≤30% 屏 | 一屏广告面积 <1/3；首屏顶部优质广告 ≤一屏 10% |
| 关闭/收起 | 条上未见关闭×（以截图为准；是否可关闭未核实） | 未核实 | 可关闭（必须）；可折叠锚点可立即折叠；关闭=整个容器消失 | 要求信息窗口可关闭（工信部通报口径） |
| 滚动固定 | ● 是，滚动时一直悬停底部，内容在上方滚动（用户截图证实，两滚动位置一致） | 未核实 | 是，随滚动保持可见（fixed 锚定） | —（禁止该形态） |
| 是否挡操作 | 内容列表在条上方滚动、不盖住操作区（用户截图所见）；是否挡底部导航/输入框：未核实 | 未核实 | 顶部锚点须不遮挡品牌/导航；底部须留内容 padding、不盖浏览器 UI | iOS 底部横线不可遮挡功能/内容；广告与功能按钮须有明显间距 |
| 安全区适配 | 未核实 | 未核实 | 须用 env(safe-area-inset-bottom) 避让 | 要求机型适配，iOS 全面屏底部横线不遮挡内容 |
| 关闭记忆 | 未核实 | 未核实 | 关闭后本页会话内保持关闭；动态锚点按用户频次上限 | 未提及 |
| 频次 | 未核实 | 未核实 | 动态锚点移动端按用户频次上限；刷新 ≥30 秒且仅可见时刷新 | 未提及 |

注：懂球帝列已按用户 2026-11-30 10:39–10:40 手机截图更新（见 §1.7）；虎扑列仍为 (d) 组 2026-11-30 02:30 UTC 文本抓取结论。百度白皮书针对搜索落地页（禁止底部悬浮广告），与 JB8.ai 自有站内广告位是不同场景，不可混用口径——JB8.ai 以 Better Ads 30% 线 + 自有频次控制为准。

## 3. 每家“可借鉴的三点 + 不可照搬的一点”

### 3.1 区块链浏览器组（12 家）

| 竞品 | 可借鉴 ① | 可借鉴 ② | 可借鉴 ③ | 不可照搬 |
|---|---|---|---|---|
| OKLink | 一个搜索框跨 40+ 链（JB8.ai 多链正需此模式：先识别格式再定链） | 链页“全部数据”+ 机构资产看板：把交易所资金流向做成独立分析模块，而非塞进首页 | 代币跨链统一视图（同一稳定币多链供应/持有人合计） | 不可照搬：链数口径（40+ 与 170+ 混用）与“全部数据”这类空占位文案；JB8.ai 须写清实际覆盖链数与不支持项 |
| OKLink（用户手机截图补充，§1.6） | 搜索建议五要素同屏：类型 Tab + 链 chip + 结果计数 + 完整地址卡片 + 清除/取消 | 地址页：identicon + 复制/二维码/分享三操作按钮 + 资产总卡 + 持仓列表 + 展开折叠 + 三 Tab + 日期范围 | 转账筛选：代币标准子 Tab + 代币下拉 + 数量排序 + 日期 + 数量≥1 开关 + 总数 + 底部弹出层数量筛选（最小值–最大值 + 重置/确定） | 不可照搬：数据失败时以“$0/暂无交易”空态呈现、易被误读为真实零余额的做法（云端两环境均见）；JB8.ai 失败态须与真实零值明确区分 |
| Etherscan | 地址页 Tab 分组（交易/内部/代币/NFT/合约/事件/分析）+ 先给 25 条再进全量页的两级模式 | 交易页 “More Details” 折叠：核心字段在上，高级字段（Nonce/Position/Blob）折叠 | 标签即入口（Titan Builder、Circle: USDC Token 等名称标签）+ 余额美元价值并列 | 不可照搬：首页双 “Ad” 与交易页 Sponsored 的密度与位置；JB8.ai 广告须单一定位、标赞助、不挡操作（另见用户 10:25 广告指令） |
| BscScan | 区块行突出验证者（Validated By + 共识标签），JB8.ai 可对应写出块方/验证者 | 14 天交易历史图 + TPS/最新块/投票权同排概览，信息密度模板可直接参考结构 | 代币页 Overview/Market/Other Info 三段式 | 不可照搬：首页 “AdAdAd” 三连广告与代币页赌场横幅；以及与 Etherscan 完全相同的版式（须做 JB8.ai 自己的视觉） |
| Tronscan | 交易页 Result + Status 双字段（Successful + CONFIRMED 才算到账），比单一“成功”更防误读 | 地址页资源卡（TRX 可用/质押、Energy/Bandwidth、投票/未领奖励）——链原生资源可视化 | 转账表按代币标准过滤（All/TRC20/TRX/TRC721/TRC1155/TRC10）+ 20/页 + 跳页框 | 不可照搬：把质押/投票/连接钱包的操作入口与只读查询混在同一页；JB8.ai 浏览器只做只读查询，操作入口须隔离或不做 |
| Solscan | 地址页 Total Value / SOL Balance / Token Balance 三数并列 + Portfolio（Tokens/Positions/NFTs/Domains） | Action 列用可读动词（Transfer/Swap/Sell/Pool: Create…）而非原始指令哈希 | 底部 “Item 1 to 10 + 每页条数选择” 的轻量分页器 | 不可照搬：同名代币多候选只靠列表呈现、无假币强提醒的做法；JB8.ai 须以合约/mint 地址为准并显式提示同名风险 |
| Blockchair | 筛选最强：金额/时间/费率/类型/高度/确认数 + URL 查询串可收藏分享（q=/s=/a=） | 首页 48 链卡片墙（每卡币价+最新块+平均费）——多链总览一屏可比 | 无数据明确写 “N/A”（Beacon/Galactica 平均费），不支持不留白、不编数 | 不可照搬：交易列表页顶部四条无标注赌场广告堆叠；JB8.ai 广告必须标赞助且与数据表分离 |
| Arbiscan | L1→L2 交易对照模块（L1 Tx# ↔ L2 Tx#），L2 浏览器必备，JB8.ai 若接 L2 可照此做 | 首页搜索建议区 Trending Tokens / Addresses（带合约地址，防同名） | Pages 快捷入口（Gas Tracker / Advanced Filter / Token Flow Visualizer / Input Data Decoder） | 不可照搬：Etherscan 系整套视觉与文案；只借结构，不抄样式 |
| Polygonscan | 原生币迁移（MATIC→POL）后全站统一口径的做法：价格/ gas/余额同名 | Token Approval Checker（查授权并可撤销）作为地址页增值工具 | 区块行同时给验证者、交易数、耗时、奖励四要素 | 不可照搬：与 Etherscan 相同的模板化首页；JB8.ai 须有自己的首页信息优先级（用户 10:25 要求搜索+链选择优先） |
| Basescan | 地址页 Action 列可读动词（Swap/Approve/Claim/Mint/Bridge…）+ .base.eth 域名解析展示 | Deposit / Withdrawal Txns 独立 Tab（L2 桥接交易单独分组） | “Latest 25 from a total of N” 的总数表述（先给总数再给先览） | 不可照搬：地址页顶部 Sponsored 栏夹在地址与余额之间；JB8.ai 赞助位不得插在核心数据之间 |
| Snowtrace | 交易页确认数直接给大数字（90,005,090 Block Confirmations）+ 时间相对与绝对 UTC 并列 | 交易页首行标 Blockchain: C-Chain (43114) + URL ?chainId=，链归属永不含糊 | 首页 Multichain 定位 + 日交易量同比（1,064,516，+18.7% vs previous day） | 不可照搬：Etherscan→Routescan 换基建后新旧两套 URL/字段并存的混乱（?chainId= 有时有有时无）；JB8.ai 链参数须全站统一 |
| NearBlocks | 人类可读账户名（*.near）为第一标识，地址页 Balance/Value/Staked/Storage/Created 五要素卡 | 交易表 Method 列可读动词 + CSV Export（全量历史导出） | 首页搜索过滤器按实体类型分（Txns/Blocks/Addresses/Tokens/MT/NFT/Access Keys/Receipts） | 不可照搬：首页无币价/市值/TPS 概览、交易表大量空占位的“先上架后补数”做法；JB8.ai 上线字段须完整或明确写不支持 |
| Aptos Explorer | 搜索零前置选择：地址/ANS/version/哈希/高度/币种/emoji 全自动识别 + /?search= 可分享 | 网络选择器置顶且全站按网络划定范围（main/test/dev/local，同一标识不同网络是不同对象） | 交易/账户/区块全部用 Tab + URL 路径分段（/txn/{id}/events\|payload\|balanceChange…），可直链、可收藏 | 不可照搬：TOTAL TRANSACTIONS 抓取时显示 “-” 的空值状态与 JS 重型首屏（无 JS 几乎无内容）；JB8.ai 须服务端渲染首屏关键数据 |

### 3.2 博彩评测网站组（6 家）

| 竞品 | 可借鉴 ① | 可借鉴 ② | 可借鉴 ③ | 不可照搬的一点 |
|---|---|---|---|---|
| 头部加密评测站 A | “Know before you deposit”风险段：每家固定一段只讲提款/封顶/牌照硬伤 | 存款流水对照表：把最易踩坑的 turnover 单独成表、逐家列条款编号 | 方法页公开权重+锚点（5/3/1 分各长什么样），评分可复核 | 不照搬其“奖金 headline 弱化、长文为主”的形态——JB8 赌场板块需要榜单卡片一眼见奖金，不宜全站长文 |
| AskGamblers | 双评分制：专家分与用户分并列、互不覆盖 | 投诉统计卡：Resolved x/y、平均金额、平均处理天数、平均响应天数四数常驻详情页 | 投诉三方时间线：玩家–赌场–平台调解员同页对话+状态徽章 | 不照搬 CasinoRank 黑箱算法分——JB8 既有 35 人模拟评分规则，不宜再造一个不可解释的算法分 |
| Casino.org | 按类别最佳表：Best overall/bonus/slots/live/crypto/fast payout/mobile 各一名，一眼分流 | 对比表单列 wagering 与有效期：榜单层即可比奖金真实价值 | 地区感知榜单：标题与卡片明示 “Accepts X players”，地区不可用先说清 | 不照搬其扫荡式地区分站（/us/、/canada/ 各一套榜单）——JB8 十语言已有 locale 路由，不宜再按地区复制榜单 |
| Chipy | 奖金卡固定字段：Player Type/Wagering/Min. deposit/Max cash out/Game types/Valid until，缺失写明 | “0 Not rated (0)”：无评分时不留空星、不编分，直接写未评分 | Bonus worked? 众包验证 + Verified 时间戳（Verified 3 days ago） | 不照搬其超长不适用国家清单逐字铺在卡片内——JB8 应折叠/弹窗呈现，卡片只留一句地区提示 |
| CasinoGuru | Safety Index 式单一信任分 + 文字档（High/Very high），榜单卡一眼可比 | 投诉 black points 与四态计数（Opened/Unresolved/Resolved/Rejected）量化风险 | 榜单卡 4 条要点混列优缺点（含 “No live chat” 这类缺点直写） | 不照搬 Safety Index 名称、黑点算法与 “Fresh casino” 等品牌化评分体系——JB8 用自有评分口径，只借“信任分+缺点直写”的做法 |
| CryptoCasinos (.com) | 榜单项 Highlights 只给 2 条 + 接受币种图标列，卡片极简 | 对照表（Top Feature / Welcome Bonus）与排名榜分离：先看亮点，再看奖金 | 权重表全公开且单列 Provably Fair 与 KYC/隐私权重，crypto 赌场针对性强 | 不照搬其首页重榜单、轻详情的结构——JB8 详情页已有既定结构，不宜把详情压缩成一句引言+分数 |

### 3.3 平台榜单组（4 家）

| 竞品 | 可借鉴 ① | 可借鉴 ② | 可借鉴 ③ | 不可照搬的一点 |
|---|---|---|---|---|
| CoinGecko | Trust Score 五项权重拆解（流动性 50 / 安全 20 / 监管 15 / 事故 10 / 储备金 5）+ 每项明细与数据方/更新时间；JB8 可用同样“总分 + 可展开的分项 + 来源/更新时间”结构承载自己的 35 人模拟评分与储备金/安全信号，但权重与文案须用自己的 | 表头 tooltip 一句话讲清评分含义并链向方法论页；页眉一句实时汇总（“在榜 X 家、24h 总量 $Y、涨跌 Z%、当前前三是…”）；JB8 榜单页眉可用同样句式（数字须为真实后端数据） | Spot Markets 表含 Spread、±2% Depth、Volume %、Last Updated（相对时间），让“量”可被验证而非只有一个总数；JB8 详情页如有市场/交易对数据，可照此列结构 | 不照搬 Trust Score 的 1–10 分制、五项权重、Basilisk 等方法论名称与 “Reserve data available” 等徽章文案——那是 CoinGecko 的品牌方法论与 UI 文案；JB8 的评分口径（35 人模拟评分）与之不同，不得直接套用分数外观造成“评分由 CoinGecko 背书”的误解 |
| CoinMarketCap | 一行同时给“量 + 流动性 + 访问量 + 市场数 + 币种数 + 法币 + 7 日迷你图”，七个维度让用户一眼判断“大所还是刷量所”；JB8 榜单可在自己有真实数据的维度上照此“多维一行”思路（没有的维度留空/不显示，不编造） | 问答式 About（是什么/创始人/上线时间/受限国家/费用/杠杆），每个答案链向官方来源（Terms / Fee Structure / Futures Rules）；JB8 详情页简介区可用同样“问答 + 官方外链”结构，答案须以官方/可核实来源为准 | 不用单一总分，而用“流动性分 + 交易量可信度分档（High/Moderate/Low）+ 方法论页说明权重不公开”的组合；可疑量明确惩罚并写进方法论；JB8 如不公开评分权重，应同样在方法论/说明页写清“哪些因子参与、不公开权重、可疑数据如何处理” | 不照搬 CMC 的排名模型本身（动态加权机器学习模型、Liquidity 0–1,200 量表、Confidence Indicator 三档阈值）与 “Top Cryptocurrency Spot Exchanges” 的标题/榜单命名——权重不公开的黑盒模型无法复核，JB8 不应声称采用同一模型 |
| DeFiLlama | 每行 “N chains” + 类别标签 + TVL + 1d/7d/30d 三档变化 + 费用/收入并列；详情页所有指标按链拆分、按 24h/7d/30d/累计四档呈现；JB8 的 DEX/协议类榜单可用同样“多链归属 + 多周期变化 + 费用/收入”结构 | 详情页内嵌 Methodology 区，每项指标一句话定义并链向 GitHub adapter 定义；TVL 定义只有一句话；JB8 可在详情页用同样“指标定义 + 来源链接”的做法，让每个数字可追溯 | 页眉先给全站总览（总 TVL + 日期 + 24h 变化）再给 Key Metrics（稳定币市值、DEX 量、Perps 量、DEX vs CEX 占比），榜单是总览的下钻；JB8 首页/榜单页可用同样“总览 → 榜单”层级 | 不照搬 DeFiLlama 的极简、无简介、无评分、无推荐的“纯数据终端”形态与开源 adapter 治理模式——JB8 是面向普通用户的导购型 Web3 App（需要简介、评分、奖励、推荐区分与风险提示），照搬极简数据页会丢掉 JB8 的核心差异；且其 TVL 口径（含借贷/质押的特殊剔除规则）不适用于中心化交易所榜单，不得直接套用到 CEX 排名 |
| DappRadar | 左侧链筛选树按 L1/L2/EVM/Gaming/Other 分组、每项带数量、筛选状态进 URL（?period/cur/chain/all），可分享、可回退；JB8 的链筛选器可用同样“分组 + 计数 + URL 同步”做法；计数须为真实后端计数，无数据项仍列出时要标 0 而不是隐藏（除非产品定义为仅展示有数据项） | UAW（唯一活跃钱包）+ Volume + Balance + TVL 四列并行 + 行内 “+N” 升降标记 + “Showing dapps with recorded activity. Show all” 的口径开关；JB8 可在榜单引入“活跃地址/用户数”类链上活跃度列时照此“指标 + 升降 + 口径开关”组合，但须写清 UAW 的定义与局限（钱包数≠人数、链下行为不计） | Gambling 专区在榜单区直接写 “figures are indicative of on-chain scale rather than exact player deposits”（数字为示意规模、非精确值），以及 Sentiment 区 “approximations, not official figures”；JB8 对无法精确核实的数字（尤其赌场/链上估算值）应学这种“在数字旁边写清口径”的做法，而不是只在页脚放免责 | 不照搬 DappRadar 的榜单口径——首页 “Top Dapps Overall” 把代币（DOGE、DAI、LINK）与 dapp 混排、且 UAW 只计触链钱包（链下活跃大、链上动作少的 dapp 会被系统性低估）；JB8 不得照搬这种“代币与应用混排、单链上口径定排名”的做法；CEX/赌场类以链下运营为主的平台若用 UAW 排名会失真，须用 JB8 自己的多维口径 |

### 3.4 懂球帝 / 虎扑与底部广告组

| 竞品 | 可借鉴 ① | 可借鉴 ② | 可借鉴 ③ | 不可照搬的一点 |
|---|---|---|---|---|
| 懂球帝 | 单列标题流 + 置顶标识 + 时间/评论数，每条一眼可扫，置顶有明确文字标识不伪装成普通内容——适用于 JB8.ai 首页、分类页、资讯/文章列表 | “今日重要赛事 · 场次总数”聚合头（桌面站实测）——适用于 JB8.ai 首页、浏览器页（今日数据概览头） | App 下载引导集中到独立 /guide 页，分系统写清步骤与官方来源——适用于 JB8.ai 的 App/下载引导，减轻全站悬浮条压力 | 不照搬信息窗口乱跳转 / 摇一摇误触跳转（工信部通报点名；用户投诉摇一摇即跳转、小广告难关闭）——JB8.ai 不可采用晃动触发跳转、关闭键位置不定、点击穿透式跳转 |
| 懂球帝底部条（用户截图补充，§1.7） | 固定黑条约 60–70px、滚动时一直悬停、内容在上方滚动不盖操作区 | 条内左→右：图标 + 加粗标题 + 小字副文案 + 右侧黄色药丸 CTA，信息密度与视觉层级可直接参考 | 客服浮钮独立在条上方、不与横条重叠的分层做法 | 不照搬“条上无关闭按钮”的做法——我们的条必须带最右侧 × 关闭符号（咖菲样本，§1.8），可关闭/可收起、关闭后记忆状态 |
| 虎扑 | 帖子卡片 = [分区]标题 + 回复数 + 亮数 + 分类——适用于 JB8.ai 分类页、社区/资讯列表、排行榜卡片 | 桌面站 Top 10 热榜分栏（篮球/足球/步行街各 Top 10）+ 热门话题分区导航——适用于 JB8.ai 首页榜单区、浏览器页桌面端 | 详情页互动元素就近放置（回复、亮了、收起紧贴内容）——适用于 JB8.ai 详情页、社区帖详情 | 不照搬开屏广告关闭键位置不固定、切回 App 即跳转/自动下载（用户投诉关闭键“一会左下角一会右上角”、切回即跳支付宝/下载页；工信部同日通报点名乱跳转）——JB8.ai 关闭键位置必须固定、一次点击即关闭、绝不自动下载 |
| 咖菲直播 APP 底部卡（用户截图补充，§1.8） | 白色圆角悬浮卡片、左右留边不贴满、带圆角与阴影——悬浮卡形态可直接参考 | 最右侧灰色 × 关闭符号：关闭入口固定在卡片最右侧，位置明确 | 图标 + 加粗标题 + 小字副文案 + 右侧药丸 CTA 的信息结构与懂球帝条一致，可互换 | 不照搬卡片本身的品牌元素（橙色电视机图标、“咖菲直播 APP”标题与文案、橙色按钮）——只借“圆角悬浮卡 + 最右侧 ×”的形态 |

---

## 4. H5 / 移动端专章

本章只写文本层面能证实的东西。像素级内容——精确按钮尺寸、是否溢出（除明确实测的一处外）、真实触摸大小、键盘弹出时固定元素行为、safe-area 数值——文本抓取看不到，一律写“未核实”，不编造。**没有任何一家竞品有 m. 子域证据**，均为响应式单域名 + 原生 App（DappRadar App 已于 2025-02-15 下架）；十二家浏览器中检索未发现任何一家的 m. 子域或 /mobile 专版 URL（写“检索未发现”，不等同于“确认不存在”）。

### 4.1 区块链浏览器 H5（12 家）

| H5 项 | OKLink | Etherscan | BscScan | Tronscan | Solscan | Blockchair | Arbiscan | Polygonscan | Basescan | Snowtrace | NearBlocks | Aptos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 响应式网页（非 m. 子域） | ● 用户截图：浅色单列 H5（见 §1.6） | ● 390px无横向溢出 | ◐ 截图可用 | ◐ 2025重做宣称 | ● 多张手机截图 | ◐ 响应式（资料冲突） | ？ | ？ | ？ | ？ | ● PR级移动优化 | ● 汉堡抽屉导航 |
| m. 子域 / /mobile 专版 | 检索未发现 | 检索未发现 | 检索未发现 | 检索未发现 | 检索未发现 | 检索未发现 | 检索未发现 | 检索未发现 | 检索未发现 | 检索未发现 | 检索未发现 | 检索未发现 |
| 官方原生 App | ○（商店版为第三方） | ● Etherscan App | ？ | ○（商店版为第三方） | ○ 无官方App | ○（商店版为第三方） | ○ 无App | ？ | ？ | ？ | ？ | ○ 无浏览器App（Petra为钱包） |
| 手机单列堆叠 | ● 用户截图：地址页单列卡片（见 §1.6） | ● 概览卡纵向堆叠 | ● 代币页纵向堆叠 | ？ | ● 总览/列表纵向 | ？ | ？ | ？ | ？ | ？ | ● 标题堆叠/首页4行 | ● 抽屉导航 |
| 表格处理 | ● 用户截图：三Tab+底部弹出层筛选（见 §1.6） | ◐ 列精简为Age/From/To | ◐ 仍为表格，列精简 | ？ | ◐ 仍为表格，列精简 | ？ | ？ | ？ | ？ | ？ | ◐ 详情卡列表化；热力图横滑 | ？ |
| 底部悬浮广告 | ？ | ○ 未发现（页内Sponsored） | ？ | ？ | ◐ 录屏见广告覆盖，未证实悬浮 | ？ | ？ | ？ | ？ | ？ | ○ 未发现 | ○ 未发现 |
| 底部栏 / 底部导航 | ● 用户截图：右下角蓝色圆形客服浮钮（见 §1.6） | ？ | ◐ Android系统导航可见 | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ○ 顶部抽屉，无底部栏 |
| 触摸目标尺寸 | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ |
| 键盘 / safe-area | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ |
| 移动端分页 | ◐ 用户截图：代币转账总数351（见 §1.6） | ● Page 1 of 4 | ● Page 1 of 6 | ？ | ● Page 1 of 100 | ？ | ？ | ？ | ？ | ？ | ？ | ？ |
| 移动端筛选形态 | ● 用户截图：底部弹出层数量筛选（见 §1.6） | ？（仅见Advanced Filter按钮） | ？（仅见筛选按钮） | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ | ？ |

逐家 H5 要点（只写证实的部分）：

- **OKLink**：用户手机截图（§1.6）是目前唯一真实的 OKLink H5 证据：浅色单列卡片布局，黑顶栏 + “TRON 浏览器”标题 + “更多”下拉；地址区 identicon + 复制/二维码/分享三按钮；资产总卡 + 持仓列表 + 展开折叠；三 Tab（交易/代币转账/代币余额）+ 日期范围 2026/06/03→2026/11/30；代币转账 Tab 用 TRC20/NFT/TRC10 子 Tab + 底部弹出层数量筛选（最小值–最大值 + 重置/确定）；右下角蓝色圆形客服悬浮按钮。云端两环境均为 1919×998 桌面宽度、数据加载失败，手机专属表现以用户截图为准。商店同名 App 为第三方 Blokz.DEV 封装（2024-08 已下架），非官方。
- **Etherscan**（本组 H5 证据最完整）：390px 实测“无横向页面溢出”（kriptometa.com，2026-09-24 实测、09-26 复核，单页观察）；交易哈希多行换行，状态与区块信息仍可读；但数据卡片、赞助区与 Cookie 提示拉长纵向阅读路径，首屏实际记录空间被压缩。手机截图（facebook.com 2026-10-21）：顶部 logo + Sign In + 汉堡菜单、搜索框、Sponsored（eToro）、概览卡纵向堆叠、14 天交易历史图——移动端为单列纵向堆叠，桌面双栏改为单栏。地址交易列表在手机上仍为表格，列精简为 Age / From / To（地址截断），每行带绿色 IN 徽章；顶部有 “Download Page Data” 与 “Advanced Filter” 两个按钮。移动端分页截图实测 “Page 1 of 4”。官方 App “Etherscan: Ethereum Explorer” 存在。
- **BscScan**：手机截图（facebook.com 2026-10-14、Instagram 2026-04-25、2026-11-23）显示代币页 Overview / Market / Other Info 纵向堆叠，Tab 为 Transfers / Info / Contract / Analytics / Cards；交易历史表仍为表格，列精简，行含 Transfer 动作、区块号、Age、From 列截断地址。移动端分页截图实测 “Page 1 of 6”。代币页顶部有赞助横幅（bc.game / Jack.com），是否悬浮、是否挡操作未核实。另据评测：移动端可用性 8.4 分，缺点为 “Heavy ads and bot checks”（广告重、机器人验证多）。
- **Tronscan**：Gate Learn 称移动版 2025 年完全重做（手势导航、交易确认与价格提醒推送、离线模式、二维码增强扫描）——文字宣称，未做真机验证；具体布局、表格处理、分页、筛选形态全部未核实。商店同名 App 为第三方 Blokz.DEV 封装，非官方；trxnews.org 明确称“没有官方独立 TRONSCAN App”。
- **Solscan**：手机截图证据较多（facebook.com 多张帖文，深色模式）：顶部 SOL 价 + 平均费；主区 190.44K transfers；表格列为 Signature / Time / Action，行内签名截断，右侧蓝色 TRANSFER 按钮；账户页 Tab 为 Transactions / Transfers / Activities / Balance Change，转账列表 63.83K 笔，列 Amount / Value / Token / Program；钱包总览 Total Value $552,873.60、SOL Balance、Token Balance；底部有 Cookie 同意弹窗（“Got it!” 按钮）。表格在手机上仍为表格（列精简），未见卡片化；是否横向滚动未核实。一段手机录屏中“赌场广告 bc.game 与 Stake 覆盖在界面上”——是悬浮覆盖还是页内横幅、能否关闭、是否挡操作，未完全核实。移动端分页截图实测 “Page 1 of 100”。无官方原生 App。
- **Blockchair**：两份资料冲突，照实记录——datawallet 评测称“无专用原生 App，但浏览器完全响应式，在移动浏览器中运行流畅”；learncrypto 旧评测称“在手机上试过，肯定不是为移动浏览优化的”。均为定性表述，无像素/截图证据；移动端布局、表格处理、分页、筛选、底部条全部未核实。商店同名 App 为第三方 Blokz.DEV 封装，非官方。
- **Arbiscan / Polygonscan / Basescan / Snowtrace**：移动端布局无任何截图或文字证据，完全依赖与 Etherscan 同模板的推断——推断不列为证据，全部未核实。Arbiscan 移动 App 为 ❌（无 App）；Basescan 直接 open 首页曾返回 HTTP 403。
- **NearBlocks**（有开源 PR 级移动端证据，https://github.com/Nearblocks/nearblocks/pull/1468 ，2026-05-23 合并，标题 mobile UI polish and layout standardization）：PageHeading 在手机上堆叠、隐藏 API 徽章、收紧边距；Header 的主题 + 网络选择移入全宽移动下拉；首页最新区块/交易在手机上只显示 4 行，From/To 列对齐；分析热力图在手机上横向滚动；下拉/弹出框用 collisionPadding 保持在视口内；交易/区块总览内容贴边、哈希行内复制；详情卡统一为列表卡片模式，哈希行用 `min-w-30 break-all` 换行 + 行内 flex 复制图标，移除固定高度 wrapper（此前在手机上会错位复制图标、破坏换行）；操作卡在手机上用小图标、无行内复制按钮、方法名用 code 包裹换行。以上为已合并代码的文字描述，未做真机验证渲染效果。性能与流量（hypestat.com）：桌面 91.62% vs 移动 8.38%；移动速度指数 40（Poor），LCP 移动 5.2s、INP 500ms、FCP 2.7s——移动端流量占比低且加载慢，属反面教材。
- **Aptos Explorer**（有导航源码结构证据，https://deepwiki.com/aptos-labs/explorer/3.1-layout-and-navigation-shell ，基于 aptos-labs/explorer 仓库）：断点以下用汉堡式 NavMobile（MUI Menu），抽屉内容含全部标准导航链接 + Settings 入口 + WalletConnector；选路由后菜单立即关闭（handleCloseAndNavigate）；桌面为横向 Nav，移动为汉堡抽屉；头部为 sticky MuiAppBar，滚动过 40px 阈值后背景透明度变化；含 skip-to-content、高对比模式、aria-label / aria-expanded。钱包选择弹窗（WalletsModal）按偏好排序（Petra、OKX 优先），有关闭按钮。抽屉菜单的触摸大小、表格在手机上的处理均无文本证据（未核实）。无官方浏览器 App（Petra 钱包 App 为钱包非浏览器）。

浏览器 H5 可借鉴模式清单（适用于 JB8.ai 浏览器 H5）：
1. **390px 无横向溢出为硬指标（Etherscan，kriptometa 实测）**。哈希多行换行、状态/区块可读；Cookie 提示与赞助区不得挤占首屏核心记录——JB8.ai 的浮动底部广告更须留出首屏空间（用户 10:25 广告指令：可关闭/可折叠、记住关闭态、绝不挡滚动/点击/输入/手势、键盘避让 + 安全区）。
2. **手机表格先做“列精简 + 截断地址 + 方向徽章”（Etherscan/BscScan/Solscan 截图一致）**。保留 Age / From / To / 金额 / 状态（IN/OUT 徽章），其余列进详情页；不要在手机上硬塞桌面全列。卡片化为第二步，须真机验证后再定。
3. **移动端分页用 “Page X of N” 文字分页（Etherscan Page 1 of 4、BscScan Page 1 of 6、Solscan Page 1 of 100 三家一致）**。比桌面页码串更省宽；筛选入口（Advanced Filter / 筛选按钮）与下载按钮放同一行，筛选器形态待真机定抽屉还是折叠条——本次十二家均未核实，不可凭空选型。**例外：OKLink 用户截图证实数量筛选为底部弹出层（最小值–最大值 + 重置/确定），JB8.ai 转账金额筛选可照此做底部弹出层。**
4. **导航：汉堡抽屉 + 选后即关（Aptos NavMobile）与主题/网络进全宽移动下拉（NearBlocks PR）**。链切换器在手机上不得用桌面下拉原样缩小，须进全宽下拉或抽屉；哈希行用 break-all 换行 + 行内复制图标，禁用固定高度 wrapper（NearBlocks PR 的教训）。
5. **详情卡统一列表卡片模式 + 标题手机堆叠、隐藏次要徽章（NearBlocks PR #1468）**。余额卡右侧空白问题（用户 10:25 截图 3 红框焦点）正属此类：在手机上标题与数值堆叠、次要信息折叠，而非左右留白。
6. **不要学：Solscan 录屏中赌场广告覆盖界面、Blockchair 桌面四条无标注广告、Etherscan 首屏被赞助 + Cookie 挤压。** JB8.ai H5 广告只做可关闭的底部浮动条（懂球帝式 + 咖菲 ×，见 §1.7–1.8），与内容区分离，留 safe-area 与浏览器工具栏 40px 安全间距（通用移动 Web 经验，非竞品实测，须真机验证）。

### 4.2 博彩评测网站 H5（6 家）

| 站 | 布局（文本可证实的形态） | 底部栏（本站自身） | 表格处理 | 分页 | 筛选 |
|---|---|---|---|---|---|
| 头部加密评测站 A | 纵向编号列表：Top 3 + 1–9 条目，每条 logo+评分+一段说明；一屏几条未核实 | 未核实 | 有 5 列对照表（USDT/ETH 页），手机形态未核实 | 未见分页控件 | 未见筛选控件 |
| AskGamblers | 详情页纵向流：奖金→评分→Details 折叠分组→正文→CasinoRank→评论；Mobile Slots 为纯文章流 | 未核实（Jackpotter 底部菜单属运营商） | CasinoRank 表明确提示 “Rotate your phone to view the full chart”；其余未核实 | 数字分页（评论 /42、Page 7） | 有筛选（provider/paylines/reels 等）+ 顶部搜索框；手机形态未核实 |
| Casino.org | 纵向编号卡片流，每卡 logo+奖金+Payout+Win Rate | 未核实（BC.Game 汉堡菜单属运营商） | 5 列/3 列/2 列对照表多张，手机形态未核实 | 未见分页控件 | 未见筛选控件（以“按类别最佳”表代替） |
| Chipy | 纵向流：热门榜→奖金类型格→奖金卡片（字段按图标行堆叠） | 未核实（Casino Click 滑出菜单属运营商） | 5–6 列对照表多张，手机形态未核实 | “Show 20 more” 加载更多；8,104 results | 有筛选（Free / Bonuses Type / Player Type）+ 排序 Newest / Most Liked / Expiring Soonest + 双视图切换；手机形态未核实 |
| CasinoGuru | 纵向卡片流，每卡 Safety Index + 4 条 Pros/Cons + Read more/Read less 折叠 | 未核实 | 6–7 列对照表多张，手机形态未核实 | “Show More Casinos (+10)” + 数字分页 “1 2…4 / 1 2…7”，Go to page | 有筛选（Recommended 标签 + filters list，含 Mobile-friendly casinos）；手机形态未核实 |
| CryptoCasinos.com | 纵向编号榜单 1–11，每条 logo+Highlights+币种图标行；“Compare all Casinos” 入口 | 未核实（Flush/BC.Game/Winna 的 5 项底部导航均属运营商） | 3 列对照表 + 2 列键值奖金表 + 4 列支付表，手机形态未核实 | 未见分页控件 | 未见筛选控件（顶部主题标签作分类入口） |

要点：六家均无 m. 专版证据，均为响应式单域名；文本抓取能证实的 H5 差异主要在榜单结构、分页与筛选的有无：CasinoGuru（Show More + 数字分页 + 筛选列表）与 Chipy（Show 20 more + 8,104 results + 三维筛选 + 排序）最完整；AskGamblers 有数字分页与老虎机筛选；其余三家在打开页文本中未见分页/筛选控件。**唯一明确证实手机表格不适配的文字是 AskGamblers 的 “Rotate your phone to view the full chart”**——该表在竖屏手机上未完全适配。底部悬浮广告/底部栏、触摸尺寸、键盘与安全区：六家本站自身全部未核实；详情页中所有底部栏证据（Flush/BC.Game/Winna 的 5 项底部导航、Jackpotter 底部菜单、Casino Click 滑出菜单）均为被评测运营商的，只能作“赛道常见形态”参考，不能当作评测站自身 H5 的结论。另：头部加密评测站 A 移动榜单页明确说明排序逻辑是“手机产品优先，其次才是 App 与总分”，与桌面榜单排序不同——这是内容排序，不是 H5 交互；CasinoGuru 页面自述 70%+ 玩家用手机，要求响应式设计、移动游戏全量、速度与触控响应。

### 4.3 平台榜单站 H5（4 家）

| 站点 | 布局（手机榜单形态） | 底部栏 / 底部悬浮广告 | 表格处理 | 分页 | 筛选 |
|---|---|---|---|---|---|
| CoinGecko | 响应式 Web + App；Web 形态未核实；App 为单列列表行（排名/币名/价格/24h%）+ 顶部标签 | 未核实（仅知 App 含广告，形态未核实） | 11 列表格，手机呈现未核实 | 未核实（API 默认 100 条/页，非 UI 证据） | App：顶部 All/Trending/Top Gainers 横向 chips；Web 筛选形态未核实 |
| CoinMarketCap | 响应式 Web + App；Web 形态未核实；App 含 Watchlist/Portfolio/社区 | 未核实（2018 年 App 曾有底部横幅广告，现状未核实） | 多列表格，手机呈现未核实 | 未核实（第三方证据：Web 约 100 条/页 + Next 翻页） | App：Filters 面板 + Apply 确认按钮（抽屉形态未核实）；Web 未核实 |
| DeFiLlama | 单一响应式站，无 m. 站；手机形态未核实 | 未核实（App 标注无广告；Web 未核实） | 10–12 列表格，手机呈现未核实 | 每页 50 条已验证（“50 of 7053 protocols”）；控件形态未核实 | 顶部常驻指标切换（1d/7d/30d、Fees/Revenue/TVL 等）；链/类别筛选形态未核实 |
| DappRadar | 响应式 Web only（App 已于 2025-02-15 下架）；手机形态未核实 | 未核实 | 10 列表格，每页 50 行；手机呈现未核实 | 数字分页已验证（/page/2/、/page/3/，每页 50 条） | 分组链列表 + ?cur= 计价切换；手机形态未核实 |

要点：四家均无 m. 子域、均以响应式 Web 为主；DappRadar App 已下架；DeFiLlama 首页 50 条/页、DappRadar 数字分页 + 每页 50 条；CMC App 内 DexScan 筛选流程、CoinGecko App 列表形态均需标注“App 截图/视频，非手机 Web”；2018 年 TechCrunch 对 CMC 首版 iOS App 的描述（底部一条横幅广告、无付费去广告）已是 8 年前，现状未核实，不可作为当前结论引用；DeFiLlama App 于 2026-08-03 上线（AppBrain：v1.2.0，62.9 MB，标注 “Ads: No ads”），以 LlamaAI 对话为中心。

### 4.4 懂球帝 / 虎扑 H5 与底部广告通用做法

- **懂球帝**：文本抓取中移动站为单列标题流（14 条，前 4 条为“置顶”商业冠名标题），无底部悬浮条/关闭按钮文字；下载引导集中在独立 /guide 页（分 iPhone/Android/鸿蒙三路，写清步骤与官方来源域名）。**用户手机截图（§1.7）是唯一实证的底部条形态**：固定黑条约 60–70px、滚动悬停、内容上方滚动、图标+标题+副文案+黄色药丸 CTA、条上无可见关闭 ×、客服浮钮在条上方不重叠。云端两环境均 Forbidden，无法实地观察。
- **虎扑**：移动站为 30 条“[分区]标题 + 回复数/亮数 + 分类”单列流；列表末尾一张 alt“打开虎扑 App”图片——位置/尺寸/是否 fixed/能否关闭均未核实，**不能断定为底部悬浮条**。详情页有用户投诉帖（切回界面自动下载广告 App），回复中有“收起”控件文字；该页无底部悬浮广告/下载条/关闭按钮文字。
- **通用做法（行业资料，非两站实测）**：底部锚定条 `position: fixed; bottom: 0`，随滚动保持可见；移动端常用 320×50，较大 320×100；高度建议 ≤视口 15%（667px 视口约 ≤100px，最稳 50–70px），硬线 ≤30%（Better Ads Standards）；同一视口只允许一个 sticky 单元，顶部 + 底部不可同时出现；容器须不透明、有明确边界/阴影。出现时机：滚动 100–200px 后以 200–300ms ease-out 滑入，而非首屏立即弹出。关闭按钮是 Google 政策与 Better Ads 的硬性要求：可见、可立即操作、图标与背景对比清晰；视觉尺寸 ≥24×24px，移动端触摸目标 44×44px，位置通常在容器右上角；关闭后本页会话内应保持关闭，不可在同一页再次弹出；关闭是“整个容器消失”，而不只是缩成更小尺寸。收起：Google AdSense 2024-11-14 可折叠锚点广告，移动端自动加高，用户可立即折叠回标准尺寸；动态锚点可扩大、折叠或缩到角落，按用户频次上限。频次：刷新间隔 ≥30 秒且仅在可见时刷新；关闭率健康区间 5–15%，>25% 说明过于侵扰。与底部导航共存：正文/页脚须加与广告条等高的 `padding-bottom`，使最后一段与导航不被遮挡；广告条与浏览器 UI 之间至少留 10px 空隙；横屏时应隐藏或缩小。安全区：前提是 `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`，否则 `env()` 不生效；iOS 11.2+ 用 `env()`，更早用 `constant()`，两者须同时写且顺序不可换；底部固定条用 `padding-bottom: env(safe-area-inset-bottom)`（iPhone X+ 底部 Home Indicator 约 34px），或 `height: calc(55px + env(safe-area-inset-bottom))`。键盘避让三选一：(1) 输入聚焦时隐藏底部固定条/导航（监听 `focusin/focusout` 或 `visualViewport.resize`，当 `visualViewport.height < innerHeight × 0.75` 判定键盘打开）；(2) Android 用 `interactive-widget=resizes-content` 让布局视口随键盘收缩（iOS 不支持，需 JS `visualViewport` 回退）；(3) 关键操作条改用 `position: sticky; bottom: 0` 而非 `fixed`。另需保证输入框 `scrollIntoView` 后不被固定条遮挡；输入字号 ≥16px 避免 iOS 自动缩放。

### 4.5 H5 整体页面升级的通用模式（公开资料，非两站实测）

- **列表与卡片**：移动端一屏 3–5 条、单列大卡片；把图片、标题、关键属性（评分/分类/价格）压缩进一张卡片；卡片优于 dense 表格，触摸目标更大、布局更易伸缩。
- **筛选器**：默认收起，筛选与排序收进底部抽屉或顶部折叠条，默认不展开；高频维度精简到 3–5 个，其余进高级筛选。底部抽屉规范：最大高度 50–70%（不超过 80%），顶部有拖拽把手（40×4），背景点击关闭，内有滚动区，底部常驻 CTA；筛选条件以标签形式置顶显示，可逐个取消。桌面与移动对照：桌面可用左侧常驻面板，移动必须收进抽屉/折叠条。
- **底部导航栏**：3–5 个一级目的地，超过 5 个改抽屉/“更多”；主操作放底部拇指自然区（屏幕下半部），顶部 20% 避免放主操作。底部导航与悬浮广告不可叠加：二者须在垂直空间上分区（导航在最底、广告在其上，或二选一），且内容区 `padding-bottom` 须等于两者高度之和 + 安全区。
- **搜索框位置**：拇指可达，放顶部常驻或作为底部导航独立入口；点击后全宽展开并自动聚焦唤起键盘。移动端联想建议只给 3–4 条（桌面 6–8 条），每多一条都挤压结果预览。零结果页必须设计出路（推荐/清空筛选/热门），不可空白；弱网要有超时提示与重试按钮、图片占位与渐进加载。
- **分页 / 无限滚动 / 加载更多**：三者不可互换，按任务选：分页适用于需回访/比较/分享定位的集合（搜索结果、筛选后目录），每页有稳定 URL；无限滚动适用于无明确目标的浏览流（资讯流、时间线）；“加载更多”按钮是折中，适用于列表有明确终点、页脚须可达、每次加载有成本（流量/API 计费）的场景。关键实现点：无限滚动触发点应在距底部约一屏时预加载；每页量以填满视口约两倍为宜（行列表约 20 条）；必须保留返回后位置恢复、加载态、到底提示与“返回顶部并调整筛选”；分页切换后须滚动到顶、管理焦点。
- **触摸区域与按钮尺寸**：Apple HIG 44×44pt、Material 48×48dp、WCAG 2.2 AA 最低 24×24 CSS px（AAA 44×44）；通用落地标准：**所有可交互元素 ≥44×44 CSS px**，视觉图标更小时用 padding 撑大触摸区；相邻目标间距 ≥8px。正文 16 CSS px 起步；勿依赖 hover（触屏无 hover）；行操作须有可见控件或带视觉提示的滑动操作，不可只藏在 hover 里。
- **横向溢出处理**：禁止整页横向滚动；表格/图表改为局部横向滚动、堆叠或分页，页面本身 `overflow-x: clip`（用 `clip` 而非 `hidden`，以免破坏 `position: sticky`）。
- **骨架屏与加载态**：等待 >400ms 用骨架屏而非转圈 spinner，感知速度明显更好；骨架须与最终布局同形，避免布局抖动（CLS）；图片用占位 + 渐进加载。

---

## 5. 与 JB8.ai 现状的差距对照（以第一阶段只读检查为准，不粉饰）

第一阶段只读检查全文见 `docs/PHASE1_INSPECTION_20261130.md`。本章把它的结论与竞品做法并列，差距等级：**严重**（用户已投诉或核心功能缺失）、**较重**（与头部竞品差一档）、**一般**（细节待补）。现状版本：线上 f7d9d4be 之后，Aster 修复已部署（版本 2bbea68e，迁移 048，测试 992/992，9 语言 0 返佣 badge，线上已复验）；俄语已部署（版本 2e4f14cd，health locales 10，/ru 上线）；三篇 Top-5 专题未开工；Logo 替换未开工。

### 5.1 广告系统（严重）

| # | JB8.ai 现状（第一阶段检查） | 头部竞品 / 通用做法 | 差距 |
|---|---|---|---|
| A-1 | 手机首页同一赞助广告连续出现两次。根因已定位：B（全端底部）与 E（仅移动端）双插槽各自独立取数（`lib/content.ts` d1AdForSlot，ORDER BY priority LIMIT 1），无跨插槽去重、无设备端过滤、无频次检查；线上 B、E 各有 9 条 TOP5 活动（priority 20，高于 TEST 的 10），手机端各取同一创意连着渲染两次，桌面端 E 被 md:hidden 隐藏只出现一次 | Etherscan 首页两处 Ad 但创意不同、位置分离；Blockchair 四条广告堆叠被本报告列为反面教材；Google 锚点：同一视口只允许一个 sticky 单元 | 严重：同一创意连着出现两次，是全站最显眼的重复缺陷 |
| A-2 | 渲染路径只校验插槽/活动/创意/时间窗/locale，不查 device、不查 max_impressions/max_clicks、不读 freq_cap_per_day（全库 NULL，无代码读取）；`lib/ads.ts` serveAd 有设备端与上限校验但渲染不走它 | DappRadar 筛选状态进 URL、可分享/回退；Google 动态锚点按用户频次上限、刷新 ≥30 秒且仅可见时刷新 | 严重：频次与上限字段全库为空、代码不读，频控等于没有 |
| A-3 | 全站无底部悬浮广告组件（fixed bottom 零命中）；弹窗 5 秒/每天 1 次、仅 1 条×9 语言、无 ru 行，与悬浮广告无互斥逻辑 | 懂球帝固定黑条约 60–70px（用户截图 §1.7）+ 咖菲白色圆角卡 + 最右侧 ×（用户截图 §1.8）；Google 锚点关闭后本页会话内保持关闭 | 严重：用户 10:25 点名的核心形态全站没有 |
| A-4 | 插槽 B 就是指令要求删除的首页底部广告位，仍在线上 | — | 严重：待删除项仍在渲染 |
| A-5 | 后台广告表单缺频次/曝光/点击上限字段、无预览 | Chipy 奖金卡有 Verified 时间戳；CoinGecko 详情页有 Last Updated 与数据方 | 较重：后台管不了频次与上限，前台无法预览 |
| A-6 | 广告标注：测试广告印“测试广告 TEST AD”；正式赞助卡片标注形态未在检查中逐项核对 | 头部加密评测站 A 页顶句 + Sponsored 标注 + 独立披露页；Etherscan 首页 “Ad” 标记；Blockchair 四条无标注广告为反面教材 | 一般：正式广告的赞助标注须在整改中逐页核对 |

### 5.2 区块链浏览器（严重）

| # | JB8.ai 现状（第一阶段检查） | 头部竞品做法 | 差距 |
|---|---|---|---|
| B-1 | 首页无最新区块/最新交易/热门代币模块 | Etherscan：概览卡 6 项 + 14 天交易历史 + 最新区块/交易双栏各 6 条；Tronscan：区块流 + TVL 表 + 热门代币表 + TRON USDT 专区；Blockchair：48 链卡片墙 | 严重：浏览器首页没有“最新”内容，不像浏览器 |
| B-2 | 搜索无建议/历史/错误提示；链切换器不可搜索 | OKLink 用户截图（§1.6）：类型 Tab + 链 chip + 地址 (1) + 完整地址卡片 + 清除/取消；Aptos：零前置选择 + /?search= 可分享；Arbiscan：Trending 代币/地址 + 键盘提示；Blockchair：按哈希格式识别链、识别不出可手动选链 | 严重：搜索只有输入框，没有建议、没有历史、没有错误提示 |
| B-3 | 分页逐项核实结果：TRON（TronGrid 游标）、BTC/LTC（Blockchair offset 真实总数）、DOGE（BlockCypher before 游标）、XRP（marker）为真；Cardano 是全量取回后内存切片；EVM×7 与 TON/SUI/Aptos/NEAR/Cosmos/Stellar/Solana 只有最新 10 笔（EVM 写死 page=1&offset=10、txHasMore=false，无 key 时交易列表直接 notSupported）；Polkadot 无交易列表 | Tronscan：页码 + 总数 + 20/页 + 跳页框；Solscan：Item 1 to 10 + 每页选择；Etherscan/Basescan：25 条先览 + View all 进全量页；OKLink 用户截图：代币转账总数 351；DappRadar：数字分页 /page/2/，每页 50 条 | 严重：8 条链只有最新 10 笔、1 条链无交易列表、1 条链内存切片——与“真实分页”要求差得远 |
| B-4 | 持仓无排序/搜索/分页；区块详情无交易列表；代币详情无持有人列表/转账记录；交易详情无确认数/事件/代币转账；筛选只扫前 10 页窗口，CSV 导出恒为第 1 页 10 笔 | Solscan：Total Value/SOL/Token 三数并列 + Portfolio；Etherscan：交易页 More Details 折叠 + 事件日志表；Snowtrace：确认数大数字 + 时间相对与绝对 UTC 并列；NearBlocks：交易表 Method 可读动词 + CSV Export；Blockchair：金额/时间/费率/类型/高度/确认数筛选 + URL 查询串可收藏 | 严重：四个详情页各缺一块，筛选与导出名不副实 |
| B-5 | 地址页总资产卡片右侧大片留白（用户截图 3 红圈焦点）。根因：总览卡 flex 两端分布，右侧 dl 只有 2–3 个短字段，手机端换行后上半行右侧留白；复制按钮 text-xs 对比度低触摸目标小；交易表 min-w-[880px] 9 列横向滚动 text-[13px]；标题左缘截断静态检查未定位，需真机复现 | OKLink 用户截图（§1.6）：资产总卡 + 持仓列表 + 展开折叠，手机单列无留白；Solscan：三数并列 + Portfolio；NearBlocks PR #1468：详情卡列表卡片模式 + 标题手机堆叠、隐藏次要徽章、哈希 break-all + 行内复制图标 | 严重：用户红笔圈出的问题，根因已定位，须按 NearBlocks/OKLink 的手机堆叠模式重做 |
| B-6 | 数据失败时呈现形态未在检查中逐项核对；无数据字段的标注方式不统一 | Blockchair：无数据明确写 “N/A”；OKLink 云端两环境：数据失败时显示 $0/暂无交易，易被误读为真实零值（反面教材）；CoinGecko：N/A / - / “unavailable”；DappRadar：数字旁写 “indicative… rather than exact” | 较重：失败态与真实零值必须明确区分，OKLink 的教训就在眼前 |
| B-7 | 移动端：交易表 9 列横向滚动、字体 13px；链切换器、搜索建议、筛选的手机形态均未做 | Etherscan 390px 实测无横向溢出；Etherscan/BscScan/Solscan 手机表格列精简为 Age/From/To + IN/OUT 徽章；三家移动端分页均为 “Page X of N”；OKLink 数量筛选为底部弹出层 | 严重：手机端表格与筛选形态与头部竞品差两档（见 §6） |

### 5.3 Web3 App（较重到严重）

| # | JB8.ai 现状（第一阶段检查） | 头部竞品做法 | 差距 |
|---|---|---|---|
| C-1 | 总览页无筛选/排序；分类页无公链/语言/地区/功能筛选 | DappRadar：左侧链筛选树分组 + 每项带数量 + 筛选进 URL；Chipy：三维筛选 + 排序 Newest/Most Liked/Expiring Soonest + 双视图切换；CasinoGuru：Show More + 数字分页 + 筛选列表；AskGamblers：rating/review count/bonus type/licence/payment/provider/currency/language 八维筛选 | 严重：榜单没有筛选与排序，头部竞品全部有 |
| C-2 | 卡片无推荐/推广标记、无官网链接、无支持链、无风险信息 | CMC：affiliate 链接以图标标记 + 详情页统一免责句；头部加密评测站 A：Sponsored 标注 + 页顶句 + 独立披露页；CryptoCasinos：榜单项 Highlights 2 条 + 接受币种图标列；CasinoGuru：榜单卡 4 条要点混列优缺点（含 “No live chat”） | 较重：推荐与自然不区分、卡片信息不足 |
| C-3 | 无评分时渲染空星星 ☆☆☆☆☆ + “评价不足”；35 人模拟评分与“暂无评分”均未实现（strings.noRating 已定义未使用） | Chipy：无评分时明确显示 “0 Not rated (0)”；CoinGecko：N/A / - / “unavailable”；CMC：“No data available”；十二家浏览器与四家榜单均无一家用空星星表示无评分 | 严重：用户 10:25 已改定评分规则（默认 35 人真实模拟评分、无评分显示“暂无评分”、绝不显示空星星），现状仍是旧形态 |
| C-4 | 详情页无结构化支持链/语言/地区限制/功能特点/更新时间 | CoinGecko：简介 + 事实字段 + Spot Markets 表（价/点差/±2%深度/量/占比/更新时间）+ Trust Score 五项拆解；CMC：问答式 About（简介/创始人/上线/受限国家/费用/杠杆）+ 官方外链；Chipy：奖金卡固定字段（Player Type/Wagering/Min. deposit/Max cash out/Game types/Valid until） | 较重：详情页没有统一的结构化字段标准 |
| C-5 | 点击榜单无分类白名单、无内容安全审核；外链无有效性校验 | AskGamblers：投诉统计卡 + AGCCS 三方投诉时间线；CasinoGuru：black points + 投诉四态计数；头部加密评测站 A：“Know before you deposit”风险段 | 较重：榜单与外链的安全机制缺失 |
| C-6 | 移动端：分类页与详情页未按手机重适配 | 4.2–4.3：六家评测站与四家榜单站均为单列纵向卡片流；Chipy 奖金卡字段按图标行堆叠；CasinoGuru 每卡 Safety Index + 4 条要点 + Read more/Read less 折叠 | 较重：手机端列表与卡片形态须重做（见 §6） |

### 5.4 导航与语言（较重）

| # | JB8.ai 现状（第一阶段检查） | 头部竞品做法 | 差距 |
|---|---|---|---|
| D-1 | Header.tsx 桌面与汉堡菜单均显式渲染双语（label + labelEn）；Web3 App 单语是因为 D1 各语言 label 全是 “Web3 App” | 十二家浏览器、六家评测站、四家榜单站：导航均为单语（按当前语言显示）；Aptos：断点以下汉堡抽屉，选路由后立即关闭 | 较重：用户截图 4 的问题，导航中英双语并列，全站仅此一家这样做 |
| D-2 | nav_items 其余 3 行缺 ru 标签；LOCALES 已是 10 项（含 ru），与指令“九语言”表述不一致——按十语言算（俄语已上线），除非用户另有说法 | CoinGecko App 支持 25+ 语言；OKLink 多语言路径 /zh-hans 等 | 一般：补 ru 标签，语言数按十语言算 |
| D-3 | `<html lang>` 冷访问不一致仍存在（root layout 看不到 URL locale；Cookie > Accept-Language > en；/en + jb8-locale=zh-CN cookie 显示 lang="zh-CN"；完整修复需中间件架构变更，proxy.ts 已删，OpenNext 中间件遇 Cookie 崩溃） | —（竞品未核实此项） | 一般：等用户定夺（中间件架构变更或维持现状） |
| D-4 | resolveLocale 用户选择优先于浏览器已实现；ar dir=rtl 接线存在，镜像完整度未逐项核对 | Aptos：含 skip-to-content、高对比模式、aria-label / aria-expanded；NearBlocks PR：主题 + 网络选择移入全宽移动下拉 | 一般：ar RTL 须逐项核对镜像完整度 |

### 5.5 可直接复用的已有功能（整改不用重做）

AdSlot/AdSlotClient、/api/ads/*、后台广告 CRUD 与报表、serveAd 的设备端/上限校验、弹窗 1 天 1 次、detectQuery20、notSupported 标注、SourceLine、queryChain20 累计分页与后台分页配置、时区切换、垃圾币标记、分类页排序/搜索/标签/对比、加权搜索、getEffectiveRatings、榜单真实点击引擎、resolveLocale 优先级、replaceLocaleInPath、dir=rtl。整改的原则是**接线与补齐，不是推倒重写**：渲染路径改走 serveAd、分页补真实服务端分页、评分接 35 人模拟规则、导航去掉 labelEn 渲染、链选择器与搜索建议在现有 detectQuery20 与加权搜索之上做。

---

## 6. 我们 H5 的差距清单（用户原话：H5 端做得很差）

本章对照已知问题逐项写：竞品是怎么做的、我们差在哪、改到什么标准。标准写清可验收的数值与形态，不写空话。

### 6.1 手机首页同一赞助广告重复两次

- **竞品怎么做**：Etherscan 首页两处 Ad 但创意不同、位置分离（标题下、图表上方）；Google 锚点规则：同一视口只允许一个 sticky 单元，顶部 + 底部不可同时出现；DappRadar 筛选状态进 URL、可分享/回退；Chipy 奖金卡每张字段固定、不重复渲染同一创意。
- **我们差在哪**：B（全端底部）与 E（仅移动端）双插槽各自独立取数（`lib/content.ts` d1AdForSlot，ORDER BY priority LIMIT 1），无跨插槽去重、无设备端过滤、无频次检查；线上 B、E 各有 9 条 TOP5 活动（priority 20，高于 TEST 的 10），手机端各取同一创意连着渲染两次；桌面端 E 被 md:hidden 隐藏只出现一次，所以桌面看不到、手机必现。渲染路径不走有设备端与上限校验的 serveAd；freq_cap_per_day 全库 NULL、无代码读取。
- **改到什么标准**：同一视口、同一页面、同一创意只出现一次（手机与桌面分别验收）；渲染统一走 serveAd（设备端 + 上限 + 频次校验）；跨插槽去重（同一创意在 B 出现后 E 不再取）；后台表单补频次/曝光/点击上限字段；插槽 B 删除。验收：手机首页连续滚动三屏，同一赞助广告只出现一次；后台改频次后前台实时生效；测试广告与正式广告分别验证。

### 6.2 浏览器地址页总资产卡片右侧留白与标题截断

- **竞品怎么做**：OKLink 用户截图（§1.6）：资产总卡 + 持仓列表 + 展开折叠，手机单列纵向堆叠，无左右留白；Solscan：Total Value / SOL Balance / Token Balance 三数并列 + Portfolio；NearBlocks PR #1468：详情卡统一列表卡片模式，标题在手机上堆叠、隐藏次要徽章，哈希行 break-all 换行 + 行内复制图标，移除固定高度 wrapper；Etherscan 390px 实测无横向溢出，哈希多行换行。
- **我们差在哪**：总览卡 flex 两端分布，右侧 dl 只有 2–3 个短字段，手机端换行后上半行右侧留白（用户截图 3 红圈焦点，根因已定位）；复制按钮 text-xs 对比度低、触摸目标小；标题左缘截断静态检查未定位，需真机复现。
- **改到什么标准**：手机端（390px）总资产卡改为单列堆叠：标题与数值上下排列、次要信息折叠进“展开”，右侧零留白；复制按钮 ≥44×44px、对比度达标、点击有明确反馈（复制成功提示）；地址/哈希行 break-all 换行 + 行内复制图标，不截断、不溢出；标题在 390px 下完整显示、无左缘截断（真机复核确认）。验收：390px 真机截图，地址页首屏无右侧留白、无标题截断、无横向溢出；复制按钮可点且有反馈。

### 6.3 交易表格字体小、列挤

- **竞品怎么做**：Etherscan / BscScan / Solscan 手机截图一致：表格仍为表格，但列精简为 Age / From / To（地址截断显示），每行带绿色 IN / 蓝色 TRANSFER 方向徽章；其余列进详情页；移动端分页均为 “Page X of N”（Etherscan Page 1 of 4、BscScan Page 1 of 6、Solscan Page 1 of 100）；OKLink 用户截图：代币转账用 TRC20/NFT/TRC10 子 Tab + 底部弹出层数量筛选。
- **我们差在哪**：交易表 min-w-[880px] 9 列横向滚动、text-[13px]；手机端硬塞桌面全列，字体小、列挤、须横向拖动才能看全；筛选只扫前 10 页窗口，CSV 导出恒为第 1 页 10 笔。
- **改到什么标准**：手机端交易列表列精简为时间 / 收发 / 金额 / 状态（IN/OUT 徽章），其余列进详情页；正文 ≥16px；禁止整页横向滚动（页面 `overflow-x: clip`），表格局部横向滚动或堆叠二选一、真机验证后定；分页用 “Page X of N” 文字分页；筛选进底部抽屉（高 ≤70%、带把手、背景点击关闭、底部常驻 CTA）或 OKLink 式底部弹出层（数量筛选最小值–最大值 + 重置/确定）；筛选真实生效、翻页真实请求新数据、CSV 导出为当前筛选的真实页。验收：390px 真机，交易列表无需横向拖动即可读完每行核心信息；分页与筛选逐项点通。

### 6.4 导航中英双语并列

- **竞品怎么做**：十二家浏览器、六家评测站、四家榜单站，导航均为单语（按当前语言显示）；Aptos：断点以下汉堡抽屉，选路由后菜单立即关闭；NearBlocks PR：主题 + 网络选择移入全宽移动下拉。
- **我们差在哪**：Header.tsx 桌面与汉堡菜单均显式渲染双语（label + labelEn）；Web3 App 单语只是因为 D1 各语言 label 全是 “Web3 App”；nav_items 其余 3 行缺 ru 标签；用户截图 4 的问题至今未改。
- **改到什么标准**：导航除“Web3 App”外只显示用户当前语言，不再中英双语；桌面与汉堡菜单同改；nav_items 补齐 ru 标签；语言数按十语言算（俄语已上线）；用户选择优先于浏览器自动识别（已实现，保持）；ar 正确 RTL（逐项核对镜像完整度）；汉堡抽屉选路由后立即关闭。验收：十语言逐一切换，导航均为单语；汉堡菜单打开/选择/关闭全程可用；ar 下导航与图标镜像正确。

### 6.5 底部悬浮层挡操作的风险

- **竞品怎么做**：懂球帝（用户截图 §1.7）：固定黑条约 60–70px、滚动悬停、内容在上方滚动不盖操作区；客服浮钮独立在条上方、不与横条重叠。咖菲（用户截图 §1.8）：白色圆角悬浮卡、左右留边、带圆角与阴影、最右侧灰色 × 关闭符号。Google 锚点：关闭按钮可见、可立即操作、触摸目标 44×44px；关闭后本页会话内保持关闭；内容区须加与广告条等高的 `padding-bottom`；广告条与浏览器 UI 之间至少留 10px 空隙；键盘弹出时隐藏底部固定条（visualViewport 检测）或改用 sticky；安全区用 `padding-bottom: env(safe-area-inset-bottom)`。反面：Solscan 录屏中赌场广告覆盖界面；Blockchair 桌面四条无标注广告堆叠；Etherscan 首屏被赞助 + Cookie 挤压。
- **我们差在哪**：全站无底部悬浮广告组件（fixed bottom 零命中），所以“挡操作”尚未发生，但也没有任何防挡机制；弹窗 5 秒/每天 1 次、仅 1 条×9 语言、无 ru 行，与悬浮广告无互斥逻辑；一旦按指令加上悬浮条，若不做 padding-bottom 补偿、键盘避让、安全区适配，必然挡住底部导航、输入框与最后一段内容。
- **改到什么标准**：形态取两家之长——懂球帝式底部固定横条布局（图标 + 标题 + 副文案 + 右侧药丸 CTA）+ 咖菲式最右侧 × 关闭符号（见 §1.7–1.8）；高度约 60–70px、≤视口 15%（硬线 30%）；关闭键固定在最右侧、触摸目标 44×44px、一次点击即关闭（整个容器消失）；关闭后按规则记忆状态、不频繁重现；与弹窗互斥（同一时段只出现一种）；内容区 `padding-bottom` = 广告高 + 导航高 + 安全区；键盘弹出时隐藏；安全区 `env(safe-area-inset-bottom)`；明确标注赞助/推广；同一视口仅一个 sticky 单元。验收：390px 真机，滚动、点击、输入、手势全程不受遮挡；关闭后本页不再出现；键盘弹出时输入框不被遮挡；iOS/Android 安全区均有留白。

---

## 7. 整体页面升级方案与整改计划（先出方案，再集体改进）

实施按既定五阶段排：**第一阶段检查（已完成）→ 第二阶段浏览器 → 第三阶段 Web3 App → 第四阶段广告 + 导航语言 → 第五阶段 PC/Android/iOS 回归**。每阶段提交改动文件、功能说明和测试结果；真实修改现有项目并部署到当前线上环境；验收：所有页面真实可访问、按钮有实际功能、分页真实可用、搜索真实调用正确接口、评分默认 35 人真实模拟评分、不得破坏登录/后台/平台数据/API、不得删除已确认功能、完成 TS/ESLint/生产构建/相关测试、部署后分别检查 PC 与手机端。**浏览器整改的验收标准对齐头部水平，不只抄 OKLink 一家**——每项验收条注明出处竞品。

优先级：P0 = 必须做（用户已投诉或核心功能缺失）；P1 = 重要（与头部竞品差一档）；P2 = 细节补齐。评分规则贯穿第二、三阶段：**默认评分 = 35 人真实模拟评分；没有评分时显示“暂无评分”，绝不显示空星星**（2026-11-30 10:25 指令改定，取代 P0-2 的真实聚合 / <5 条显示“评价不足”规则）。

### 7.1 第二阶段：浏览器（P0，最高优先）

| # | 整改项 | 优先级 | 对标竞品与做法 | 验收要点 |
|---|---|---|---|---|
| E-1 | 统一搜索：一个搜索框自动识别类型（0x 地址/哈希、T 地址、Solana Base58、BTC 格式、区块数字、代币名、.sol/.apt/.base.eth 域名），识别不出时给手动选链下拉，不要静默跳错链 | P0 | OKLink 跨链识别；Aptos 零前置选择 + /?search= 可分享；Blockchair 按哈希格式识别链、识别不出可手动选链 | 粘贴 6 类输入各 2 个，全部进正确详情页；识别不出时出现手动选链下拉、不跳错链 |
| E-2 | 搜索建议下拉：类型 Tab + 链 chip + 结果计数 + 完整地址卡片 + 清除/取消；移动端联想建议 3–4 条；零结果页给推荐/清空筛选/热门，不可空白；弱网超时提示与重试 | P0 | OKLink 用户截图（§1.6）：地址 Tab + TRON 红标 chip + 地址 (1) + 完整地址卡 + 清除× + 取消；Arbiscan Trending 代币/地址 + 键盘提示；Etherscan 分组建议 | 输入 TRON 地址，出现与 OKLink 截图同结构的建议（Tab/chip/计数/卡片/清除/取消）；无效输入有明确错误提示；零结果有出路 |
| E-3 | 搜索历史：本地保存最近搜索，可逐条清除与全部清空 | P1 | Aptos 页脚 Clear Cache（仅清缓存，非历史——须做真正的历史记录）；通用模式：搜索框历史下拉 | 历史可保存、可清除、可点回填；隐私：不上传、不跨设备同步 |
| E-4 | 链选择器：可搜索下拉 + 链墙卡片（每卡币价/最新块/平均费）；URL 按链分流，切换链后搜索上下文保留；不支持的链隐藏、不伪造 | P0 | Blockchair 48 链卡片墙（每卡币价+最新块+平均费）；Aptos 网络选择器置顶且全站按网络划定范围；Snowtrace 交易页首行标 Blockchain: C-Chain (43114) + URL ?chainId= | 链下拉可搜索；链墙每卡三项真实数据；URL 含链参数、可分享/回退；未接通的链不出现 |
| E-5 | 浏览器首页：概览卡（币价/市值/TPS/Gas/最新块）+ 14 天交易历史 + 最新区块/交易双栏各 6 条 + 热门代币；只接真实数据，没有数据的模块不渲染、不编数 | P0 | Etherscan 双栏各 6 条；Tronscan 区块流 + TVL 表 + 热门代币表；Blockchair 链墙 | 首页首屏有概览卡与双栏；最新区块/交易为真实数据；无数据的模块写“不支持/不提供”或不渲染 |
| E-6 | 地址页三段式：上：完整地址 + 复制按钮 + 标签；中：原生币余额（币 + 美元）/ 代币持仓总数与价值 / 链原生资源（如有）；下：Tab 分组交易（全部/转入/转出/代币/NFT/合约交互），先给 25 条 + View all | P0 | Solscan Total Value/SOL/Token 三数并列 + Portfolio；Etherscan Tab 分组 + 25 条先览；OKLink 用户截图：identicon + 复制/二维码/分享 + 资产总卡 + 持仓列表 + 展开折叠 + 三 Tab + 日期范围；Tronscan 资源卡（Energy/Bandwidth/投票） | 地址页三段完整；复制按钮 ≥44px 且有反馈；持仓可排序/搜索/分页；垃圾币默认折叠（已有功能保留） |
| E-7 | 交易页：Result + Status 双字段（成功/失败原因 + 已确认/未确认）；确认数直接给数字；核心字段在上，Nonce/Position/Gas 明细/事件日志折叠在“更多详情”内；时间相对与绝对 UTC 并列；代币转账列表 | P0 | Tronscan Result + Status 双字段；Snowtrace 确认数大数字 + 时间相对与绝对 UTC 并列；Etherscan “More Details” 折叠 + 事件日志表 | 交易页双状态 + 确认数 + 折叠高级字段 + 事件/代币转账四项齐全；失败交易有失败原因 |
| E-8 | 区块页：高度/状态/时间/交易数/大小/Gas 用量与上限/出块方或验证者/奖励/哈希链 + 交易列表 | P0 | Etherscan 区块详情（高度/状态/奖励/大小/Gas/Blob）；BscScan 区块行突出验证者 | 区块页含交易列表；出块方/验证者字段真实 |
| E-9 | 代币页：合约/精度/供应量/持有人数/转账记录/价格与市值（注明来源）；同名代币以合约/mint 地址为准并显式提示同名风险 | P0 | Etherscan 代币页（供应/持有/价格/市值/合约+ABI，市值注 CoinMarketCap）；Solscan 同名多候选提示（反面：无假币强提醒不可学） | 代币页五项齐全；同名代币有明确风险提示；价格注明来源 |
| E-10 | 真实分页逐项验证并补齐：TRON/BTC/LTC/DOGE/XRP 保持真实；Cardano 改服务端分页；EVM×7 与 TON/SUI/Aptos/NEAR/Cosmos/Stellar/Solana 补真实分页（不再只有最新 10 笔）；Polkadot 补交易列表；翻页真实请求新数据，筛选后回第一页 | P0 | Tronscan 页码 + 总数 + 20/页 + 跳页框；Solscan Item 1 to 10 + 每页选择；Etherscan/Basescan 25 条先览 + View all；DappRadar 数字分页 /page/2/ 每页 50 条；OKLink 代币转账总数 351 | 逐链验收：21 条链逐项点通翻页，总数真实、每页条数真实、翻页后数据变化；Cardano 不再内存切片；Polkadot 有交易列表 |
| E-11 | 筛选：快筛（全部/原生币/各代币标准）+ 高级筛选（时间范围、方向、状态、代币、金额范围）；高级筛选参数进 URL，可收藏分享；数量筛选做底部弹出层（最小值–最大值 + 重置/确定） | P0 | Tronscan 按代币标准过滤（All/TRC20/TRX/TRC721/TRC1155/TRC10）；Blockchair 金额/时间/费率/类型/高度/确认数 + URL 查询串；OKLink 用户截图：TRC20/NFT/TRC10 子 Tab + 代币下拉 + 数量排序 + 日期 + 数量≥1 开关 + 底部弹出层数量筛选 | 快筛与高级筛选逐项点通；筛选后回第一页；URL 含筛选参数、可分享；数量筛选为底部弹出层 |
| E-12 | CSV 导出为当前筛选的真实页（不再恒为第 1 页 10 笔）；导出按钮与筛选同行放置 | P1 | NearBlocks CSV Export（全量历史导出）；Etherscan “Download Page Data” 按钮 | 导出内容与当前筛选/页码一致 |
| E-13 | 不支持字段明确显示“不支持”/“不提供”，绝不拿别链数据冒充；无数据写 “N/A”；价格注明来源；加载中给骨架/加载态，接口故障给明确错误与重试；失败态与真实零值明确区分 | P0 | Blockchair 无数据写 “N/A”；CoinGecko N/A / - / “unavailable”；DappRadar 数字旁写 “indicative… rather than exact”；反面：OKLink 云端两环境数据失败时显示 $0/暂无交易、易被误读为真实零值 | 不支持字段逐页核对；接口故障时显示错误与重试、不显示 $0；价格有来源标注 |
| E-14 | H5：390px 无横向溢出；交易列表列精简为时间/收发/金额/状态（IN/OUT 徽章），其余列进详情页；正文 ≥16px；分页用 “Page X of N”；详情卡列表卡片模式 + 标题手机堆叠；哈希 break-all 换行 + 行内复制图标；链切换器进全宽下拉或抽屉；汉堡抽屉选后即关 | P0 | Etherscan 390px 实测无横向溢出 + 列精简 Age/From/To + Page 1 of 4；BscScan Page 1 of 6；Solscan Page 1 of 100；NearBlocks PR #1468（列表卡片模式、标题堆叠、哈希换行 + 行内复制、禁用固定高度 wrapper）；Aptos 汉堡抽屉选后即关；OKLink 用户截图（单列卡片 + 三 Tab + 底部弹出层筛选） | 390px 真机逐页验收：无横向溢出、无标题截断、无右侧留白；交易列表无需横向拖动；分页与筛选点通；复制按钮可点且有反馈 |

### 7.2 第三阶段：Web3 App（P0）

| # | 整改项 | 优先级 | 对标竞品与做法 | 验收要点 |
|---|---|---|---|---|
| W-1 | 搜索/筛选/排序：总览页与分类页均有搜索框；筛选：公链/语言/地区/功能（高频 3–5 个外露，其余进高级筛选）；排序：评分 → sort_order → 评价数（已定规则保留）+ 用户可切排序；筛选状态进 URL，可分享/回退 | P0 | DappRadar 左侧链筛选树分组 + 每项带数量 + 筛选进 URL；Chipy 三维筛选 + 排序 Newest/Most Liked/Expiring Soonest；CasinoGuru Show More + 数字分页 + 筛选列表；AskGamblers 八维筛选 | 筛选逐项点通且结果真实；排序切换生效；URL 含筛选参数 |
| W-2 | 推荐与自然列表区分并标记推广：推荐位标“推荐/推广”，自然位不标；推广链接以图标标记 + 统一免责句；奖励数字按联盟站口径 + 单行小字“具体优惠信息以官方网站为准。”；返佣/佣金数字不展示（已定规则，Aster 修复已执行） | P0 | CMC affiliate 链接以图标标记 + 详情页统一免责句；头部加密评测站 A 页顶句 + Sponsored 标注 + 独立披露页；Casino.org 地区感知榜单（“Accepts X players”） | 推荐与自然视觉区分明确；推广链接有标记与免责；9 语言 0 返佣数字（复验 Aster 标准） |
| W-3 | 详情页统一标准：结构化支持链/语言/地区限制/功能特点/更新时间；简介 + 事实字段；奖金卡固定字段（适用人群/流水/最低存款/最高提现/适用游戏/有效期，缺失写明）；对比表列 wagering 与有效期；问答式 About（是什么/创始人/上线时间/受限国家/费用）+ 官方外链 | P0 | CoinGecko 简介 + 事实字段 + Spot Markets 表 + Trust Score 五项拆解；CMC 问答式 About + 官方外链；Chipy 奖金卡固定字段；Casino.org 对比表单列 wagering 与有效期 | 详情页字段逐项核对；奖金字段缺失时写明、不编数；官方外链逐条点通 |
| W-4 | 评分：默认 35 人真实模拟评分；无评分显示“暂无评分”，绝不显示空星星；评分旁给评分数与方法说明入口 | P0 | Chipy “0 Not rated (0)”；CoinGecko N/A / - / “unavailable”；头部加密评测站 A 方法页公开权重 + 锚点；CryptoCasinos 权重表全公开 | 无评分平台显示“暂无评分”而非空星星；评分方法页可打开 |
| W-5 | 外链检查：官网/推广链接逐条有效性校验，失效链接标注并走回退规则（无真实 Affiliate 链接时走官方网址 307，不带 UTM/click_id、不记 Affiliate 事件；两者皆无返回 503） | P1 | —（竞品未核实外链检查机制；按 JB8.ai 已定链接规则执行） | 43 家外链逐条点通；失效链接有标注与回退 |
| W-6 | 点击榜单白名单 + 内容安全审核：榜单只收白名单分类；上榜前内容安全审核；榜单卡 4 条要点混列优缺点（含缺点直写） | P1 | CasinoGuru 榜单卡 4 条要点混列优缺点（含 “No live chat”）；AskGamblers 投诉统计卡；CasinoGuru black points + 投诉四态计数 | 白名单与审核流程可演示；榜单卡有缺点直写 |
| W-7 | 移动端重适配：单列大卡片一屏 3–5 条；筛选默认收起进底部抽屉（高 ≤70%、带把手、背景点击关闭、底部常驻 CTA）；触摸目标 ≥44×44px；正文 ≥16px；禁整页横向滚动 | P0 | 4.2–4.3：六家评测站与四家榜单站均为单列纵向卡片流；Chipy 奖金卡字段按图标行堆叠；CasinoGuru 每卡 Safety Index + 4 条要点 + Read more/Read less 折叠 | 390px 真机：分类页与详情页单列卡片、无横向溢出、筛选抽屉可用、触摸目标达标 |

### 7.3 第四阶段：广告 + 导航语言（P0）

| # | 整改项 | 优先级 | 对标与做法 | 验收要点 |
|---|---|---|---|---|
| AD-1 | 底部悬浮广告：形态取两家之长——懂球帝式底部固定横条布局（图标 + 标题 + 副文案 + 右侧药丸 CTA）+ 咖菲式最右侧 × 关闭符号（§1.7–1.8 用户截图为验收对照样本）；高度约 60–70px、≤视口 15%（硬线 30%）；桌面与手机不同布局 | P0 | 懂球帝固定黑条（用户截图）；咖菲白色圆角卡 + 最右侧 ×（用户截图）；Google 锚点：关闭按钮可见、可立即操作、触摸目标 44×44px | 逐项对照两张用户截图：位置、高度、滚动固定、内容上方滚动、CTA 形态、× 在最右侧；桌面与手机布局分别验收 |
| AD-2 | 关闭/收起/记忆/频控：关闭键固定在最右侧、触摸目标 44×44px、一次点击即关闭（整个容器消失）；可收起；关闭后按规则记忆状态、不频繁重现；频次上限（freq_cap_per_day 接线）；与弹窗互斥（同一时段只出现一种）；关闭率 >25% 即复核侵扰度 | P0 | Google 锚点：关闭后本页会话内保持关闭；动态锚点按用户频次上限；咖菲 × 在最右侧（用户截图）；反面：懂球帝条无可见关闭 ×、虎扑关闭键位置不定、工信部通报乱跳转 | 关闭后本页不再出现；关闭状态记忆跨页生效；弹窗与悬浮条不同时出现；频次上限后台可配 |
| AD-3 | 不挡操作：内容区 `padding-bottom` = 广告高 + 导航高 + 安全区；广告条与浏览器 UI 之间至少留 10px 空隙；键盘弹出时隐藏底部固定条；安全区 `env(safe-area-inset-bottom)`；横屏时隐藏或缩小；客服浮钮独立在条上方、不与横条重叠 | P0 | 懂球帝客服浮钮在条上方不重叠（用户截图 §1.7）；Google 锚点：底部须留内容 padding、不盖浏览器 UI；通用做法：visualViewport 检测键盘、interactive-widget=resizes-content（Android）+ iOS JS 回退 | 390px 真机：滚动、点击、输入、手势全程不受遮挡；键盘弹出时输入框不被遮挡；iOS/Android 安全区均有留白；客服浮钮与横条不重叠 |
| AD-4 | 删除首页底部独立广告位（插槽 B）；全站去重 + 频次控制 + 展示位置管理；渲染统一走 serveAd（设备端 + 上限 + 频次校验）；后台表单补频次/曝光/点击上限字段 + 预览；广告明确标注赞助/推广 | P0 | Etherscan 首页 “Ad” 标记；头部加密评测站 A Sponsored 标注 + 独立披露页；反面：Blockchair 四条无标注赌场广告堆叠 | 插槽 B 已删除；手机首页同一广告只出现一次；后台频次改动前台实时生效；广告有预览；赞助标注逐页核对 |
| AD-5 | 浏览器右侧广告桌面端保留、手机端重设计（不插在核心数据之间、不挡操作） | P1 | Basescan 地址页 Sponsored 栏夹在地址与余额之间（反面，不可学）；Etherscan 交易页 Sponsored 栏与数据表分离 | 桌面右侧广告保留；手机端重设计后不插核心数据之间、不挡操作 |
| AD-6 | 导航除“Web3 App”外只显示用户当前语言，不再中英双语；桌面与汉堡菜单同改；nav_items 补齐 ru 标签；语言数按十语言算；用户选择优先于浏览器自动识别；ar 正确 RTL（逐项核对镜像完整度）；汉堡抽屉选路由后立即关闭 | P0 | 十二家浏览器、六家评测站、四家榜单站导航均为单语；Aptos 汉堡抽屉选后即关；NearBlocks PR 主题 + 网络进全宽移动下拉 | 十语言逐一切换，导航均为单语；汉堡菜单全程可用；ar 镜像逐项核对通过 |
| AD-7 | `<html lang>` 冷访问不一致：按用户定夺（中间件架构变更或维持现状）后执行 | P2 | —（竞品未核实此项） | 按用户决定执行并验收 |

### 7.4 第五阶段：PC / Android / iOS 回归（P1）

| # | 整改项 | 验收要点 |
|---|---|---|
| R-1 | PC 端全站回归：首页、浏览器、Web3 App、社区、后台逐页访问，按钮有实际功能，分页真实可用，搜索真实调用正确接口 | 21 条链逐项点通；43 家平台卡片与详情页逐页打开；后台 CRUD 真实可用 |
| R-2 | Android 真机回归：390px 视口，重点复核图三标题左缘截断、汉堡菜单、弹窗视觉、H5 serve、底部悬浮条行为（滚动/关闭/键盘/安全区） | 真机截图存档；标题截断复现或排除；底部条六项验收（§6.5）逐项通过 |
| R-3 | iOS 真机回归：同 R-2，另核 safe-area（Home Indicator 34px）与键盘避让（iOS Safari fixed 元素行为） | iOS 真机截图存档；安全区与键盘逐项通过 |
| R-4 | 性能与无障碍复核：LCP/CLS/INP、对比度 ≥4.5:1、焦点可见、键盘可操作；Lighthouse CI 首次真实运行（P2 已建工作流但从未跑过） | Lighthouse 报告存档；axe 0 严重违规 |
| R-5 | 部署后逐页线上复验（PC 与手机分别检查），TS 0、ESLint 0、生产构建通过、相关测试通过，备份先行 | 备份文件与版本号记录；线上复验清单逐项打勾 |

### 7.5 实施顺序与纪律

- 顺序：第二阶段浏览器 → 第三阶段 Web3 App → 第四阶段广告 + 导航语言 → 第五阶段回归；每阶段部署 + 线上复验后汇报，再进下一阶段。同树/同 D1/同部署线一次只跑一路。
- 评分规则（35 人真实模拟评分 / “暂无评分” / 绝不空星星）在第二、三阶段内落地，不单独成轮。
- 方案确认前不擅自实施或部署；内容审批必须把全文贴在聊天里等用户明确批准后才翻译/发布/部署。
- 每次部署前先做新备份（1012 备份已过期，早于俄语修复批次 1+2）。

## 8. 排队事项（五阶段整改之后）

| 事项 | 状态 | 排队位置与要点 |
|---|---|---|
| 43 家品牌 Logo 全站替换 | 终极交付包已清点，未开工 | 整改之后；**测试环境先行**（先在测试环境替换 + 验收，再部署正式站，绝不直接覆盖线上资源，避免缓存新旧 Logo 混杂）；质量不足素材单独列出，绝不用错误图标凑数（Dexsport/Sportsbet 在 1024×640 画布内仅约 44–48px、OKX 160×48、BC.GAME 288×64、Binance 200×200、Gate.io/Rollbit/Duelbits 截图来源约 300–470px 宽）；白字 Logo 需深色变体处理；Bybit PNG 带标语；Coinbase 仅 C 标；Cwallet 显示名保留“（1000X）”后缀、不加简介；Paradex/PancakeSwap 限制照旧 |
| 俄语修复批次 2 | 已写好代码，未部署、未备份 | 整改之后；/ru/community 签到卡加载态中文“加载中…”；**部署前先做新备份**（1012 备份已过期）；修复批次 3 被 10:25 暂停令拦住，待定 |
| 三篇 Top-5 专题 | 已批准，未开工 | 整改之后；翻译十语言 + 发布 + 广告 + SEO 测试；发布前必核：牌照号与运营方用真实浏览器开官网页脚核对（尤其 Rainbet）；Shuffle（safc.com）、Duelbits（Team Liquid）官方图直链；五家交易所官网图片直链；Bitget 新加坡 MAS 牌照以 MAS 官网为准（主稿未写持有）；Binance 2026-10-29 被盗事件官网口径（主稿未写）；xHamster Commons Logo 文件页确认；MissAV 无合适图（文字卡片/占位，禁用 AI 图与别家图顶替）；MissAV 留着、淡化后一句中性短句、不给现行域名、不配图；三句残留提示句不动；七家引擎不逐家实测，对外绝不写成“七家引擎实测排名” |
| SEO 竞品情报系统（免费部分） | 设计完成，等对齐/排队 | 与侧聊天 SEO 后台 Phase B 对齐后排队；下一个可用迁移号 049（048 已被 Aster 修复使用）；付费部分等主域名 jb8.ai 接入并上线后再考虑 |
| 浏览器修复轮（NEAR v3 等） | 审计完成，等用户定夺 | 按“先用免费”原则；用户未回复是否开轮，不要重发推送 |
| `<html lang>` 冷访问不一致 | 等用户定夺 | 见 §7.3 AD-7 |

## 9. 未核实事项与后续复核清单

### 9.1 本报告的硬边界（方法所限，不是遗漏）

- **像素级结论一律未核实**：精确按钮尺寸、是否横向溢出（除 Etherscan 390px 实测一处外）、真实触摸大小、键盘弹出时固定元素行为、safe-area 数值、底部广告是否挡操作——文本抓取看不到，需要真机复核才能补。
- **懂球帝底部条**：云端两环境均 Forbidden，无法实地观察；已证实的部分只来自用户手机截图（§1.7–1.8）：位置、高度、滚动固定、内容上方滚动、条内无可见关闭 ×、客服浮钮分层。仍未核实：关闭/收起行为、关闭记忆、频次、键盘、安全区。需可正常访问该站的网络/真机复核。
- **OKLink 动态数据与约 390px 手机视口**：云端两环境均为 1919×998 桌面宽度且数据加载失败；OKLink 最新区块/交易、链切换列表、搜索类型识别、地址真实持仓与交易列表均未验证成功。用户手机截图（§1.6）补上了 H5 交互形态，但地址资产数值以截图显示为准，未独立核实。
- **各竞品移动端像素级结论**：触摸尺寸、溢出、键盘、安全区、底部条是否挡操作——十二家浏览器、六家评测站、四家榜单站基本全部未核实；筛选器是抽屉还是折叠条，十二家均未核实，不可凭空选型。
- **图三标题左缘截断**：静态检查未定位，需真机复现。
- **Basescan 首页**：直接 open 返回 HTTP 403，证据来自 search 缓存文本，未做直接 open 验证。
- **末批 open 遇 429**：Aptos /account/0x1、NearBlocks 地址页、Snowtrace 交易页、Solscan 地址页、Blockchair /bitcoin/blocks、OKLink /zh-hans/btc 六次 open 在同一批中均返回 429，未重试；上述页面的字段证据来自此前 search 缓存，已在正文中标注来源，未冒充直接打开。
- **OKLink 链数口径冲突**：官网称 40+，另有资料称 170+，未解决；以官网 40+ 为准。
- **第三方商店 App**：OKLink / Tronscan / Blockchair 的同名 App 发布者均为 Blokz.DEV，属第三方封装、非官方；OKLink 版已于 2024-08 下架。引用时须注明。
- **CoinGecko 榜单页抓取件**：爬取于 2026-10-31，排名与数字已过期，仅作结构参考；BscScan 首页为 2026-06-11 缓存、Polygonscan 首页为 2026-05-31 缓存、Basescan 首页 129 天前缓存，结构与 Etherscan 同源。
- **工信部通报与用户投诉**：针对的是 App（主要开屏广告），是否同样存在于 H5 移动站未核实，不可直接等同。

### 9.2 后续复核清单（真机/实地，按优先级）

1. 懂球帝底部条：可正常访问该站的网络/真机，核关闭/收起、关闭记忆、频次、键盘、安全区六项。
2. OKLink：数据接口可达的环境或真机，核最新区块/交易、链切换列表、搜索类型识别、地址真实持仓与交易列表；约 390px 手机视口布局。
3. 各竞品移动端：真机浏览器逐家补一次手机实测（榜单是否横滚/卡片化、一屏行数、底部广告与底部栏、触摸尺寸、键盘与安全区、分页与筛选控件形态）。
4. 图三标题左缘截断：真机复现并定位。
5. 汉堡菜单与中文手机版式、弹窗真实浏览器视觉与 H5 serve：真机验证。
6. Basescan 首页直接打开（403 原因）、Aptos /account/0x1 等 429 页面：换环境重试。

### 9.3 来源 URL 清单（本报告引用的主要页面）

- OKLink：https://www.oklink.com/zh-hans 、https://www.oklink.com/zh-hans/eth
- Etherscan：https://etherscan.io/ 、https://etherscan.io/address/0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae 、https://etherscan.io/tx/0x6092f23c8139426fce57db5b0e652d74f39c317e92ea8a30b7fbead0978644d1 、https://etherscan.io/block/26525108 、https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7
- BscScan：https://bscscan.com/
- Tronscan：https://tronscan.org/
- Solscan：https://solscan.io/ 、https://solscan.io/account/CxCTVjvgK3bWcgavMKo8PushR8ycw1atrWiSTruZrdtT
- Blockchair：https://blockchair.com/ 、https://blockchair.com/bitcoin/transactions
- Arbiscan：https://arbiscan.io/
- Polygonscan：https://polygonscan.com/
- Basescan：https://basescan.org/ 、https://basescan.org/address/0x446a3e8dea79f232ebf35010b39578c30c8e7f94
- Snowtrace：https://snowtrace.io/ 、https://snowtrace.io/tx/0xc466bcf6ad84684dfcde274f5701b41466ccfd4a170089111c292dd28da27a3b?chainId=43114
- NearBlocks：https://nearblocks.io/ 、https://nearblocks.io/address/staking4all.poolv1.near 、https://github.com/Nearblocks/nearblocks/pull/1468
- Aptos Explorer：https://explorer.aptoslabs.com/ 、https://deepwiki.com/aptos-labs/explorer/3.1-layout-and-navigation-shell
- 头部加密评测站 A：加密赌场榜单页、移动榜单页、独立披露页（链接已按用户要求删除）
- AskGamblers：https://www.askgamblers.com/online-casinos/certified 、https://www.askgamblers.com/online-casinos/reviews/ivi-casino
- Casino.org：https://www.casino.org/real-money/ 、https://www.casino.org/us/reviews/ 、https://www.casino.org/canada/mobile/
- Chipy：https://chipy.com/casinos/software/felt-gaming 、https://chipy.com/bonus-blog/best-casino-bonuses 、https://CHIPY.COM/help/advertiser-disclosure
- CasinoGuru：https://casino.guru/top-online-casinos/592
- CryptoCasinos：https://www.cryptocasinos.com
- CoinGecko：https://www.coingecko.com/en/exchanges 、https://www.coingecko.com/en/methodology 、https://www.coingecko.com/en/mobile
- CoinMarketCap：https://coinmarketcap.com/rankings/exchanges/ 、https://coinmarketcap.com/exchanges/binance/ 、https://coinmarketcap.com/disclaimer/ 、https://coinmarketcap.com/mobile/ 、https://support.coinmarketcap.com/hc/en-us/articles/360043836851-Ranking-Cryptoasset-Market-Pair-Exchange
- DeFiLlama：https://defillama.com 、https://defillama.com/chains 、https://defillama.com/protocol/aave 、https://defillama.com/app
- DappRadar：https://dappradar.com/ 、https://dappradar.com/rankings?period=7d&cur=USD&chain=base 、https://dappradar.com/blog/dappradar-rankings-explained
- 懂球帝：https://m.dongqiudi.com/ 、https://m.dongqiudi.com/guide 、https://dongqiudi.com/
- 虎扑：https://m.hupu.com/ 、https://m.hupu.com/bbs/631647702.html 、https://www.hupu.com/ 、https://bbs.hupu.com/644184342.html 、https://bbs.hupu.com/644185803.html
- 参考标准：https://support.google.com/adsense/answer/15484692 、https://www.betterads.org/news/pg-backed-group-targets-annoying-ads 、https://weforads.com/blog/sticky-ads-best-practices/ 、https://cafemedia.com/best-practices-for-sticky-elements-in-ux-design/
- 第一阶段只读检查：`docs/PHASE1_INSPECTION_20261130.md`（以该文件为准）
- 浏览器 12 家分报告全文：`~/workspace/jb8-ai-competitor-explorer-12-20261130.md`
- 各组要点存档：`/tmp/competitor-research/group-b-casino-review.md`、`/tmp/competitor-research/group-b-h5-supplement.md`、`/tmp/competitor-research/group-c-listings.md`、`/tmp/competitor-research/group-c-h5-supplement.md`、`/tmp/competitor-research/group-d-dongqiudi-h5.md`

---

## 附：聊天版要点总结（可直接发在聊天里）

竞品研究与系统性整改报告已完成，路径：`docs/COMPETITOR_RESEARCH_RECTIFICATION_20261130.md`。

研究了 24 家竞品：区块链浏览器 12 家（OKLink、Etherscan、BscScan、Tronscan、Solscan、Blockchair、Arbiscan、Polygonscan、Basescan、Snowtrace、NearBlocks、Aptos）、博彩评测站 6 家（头部加密评测站 A、AskGamblers、Casino.org、Chipy、CasinoGuru、CryptoCasinos）、平台榜单站 4 家（CoinGecko、CoinMarketCap、DeFiLlama、DappRadar），另有懂球帝/虎扑 H5 与底部广告。报告含四张对比矩阵、每家“可借鉴的三点 + 不可照搬的一点”、H5 专章、与第一阶段检查合并的差距对照、H5 差距清单、五阶段整改计划（每项写清优先级与验收要点）。

三个第一手证据已记入报告：用户手机上的三张 OKLink 截图（搜索建议：地址 Tab + TRON 链 chip + 地址 (1) + 完整地址卡；地址页：identicon + 复制/二维码/分享 + 资产总卡 + 三 Tab + 日期范围；代币转账：TRC20/NFT/TRC10 子 Tab + 底部弹出层数量筛选）；两张懂球帝截图（固定黑条约 60–70px、滚动悬停、内容在上方滚动、条内无关闭 ×、客服浮钮在条上方）；一张咖菲直播截图（白色圆角卡 + 最右侧 × 关闭符号）。结论：我们底部悬浮广告取两家之长——懂球帝式底部固定横条布局 + 咖菲式最右侧 ×，关闭后记忆状态、不频繁重现、与弹窗互斥。

差距不粉饰：手机首页同一广告重复两次（B/E 双插槽独立取数、无去重、无频控）；浏览器首页无最新区块/交易模块、搜索无建议/历史/错误提示、8 条链只有最新 10 笔、Polkadot 无交易列表、Cardano 内存切片、地址页总资产卡右侧留白、交易表 9 列横向滚动 13px；Web3 App 无筛选/排序、无推荐标记、无评分时仍是空星星（35 人模拟评分与“暂无评分”未实现）；导航中英双语并列。浏览器整改验收标准对齐头部水平，不只抄 OKLink 一家。

下一步按既定五阶段实施：浏览器 → Web3 App → 广告 + 导航语言 → PC/Android/iOS 回归；Logo 全站替换、俄语修复批次 2、三篇 Top-5 专题排队在整改之后。未核实项已单列：懂球帝底部条的关闭/频次/键盘/安全区、OKLink 动态数据与 390px 视口、各竞品移动端像素级结论，均需真机复核。
