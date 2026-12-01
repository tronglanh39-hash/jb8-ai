# JB8.ai 网站研究记录（内容运营依据）

- 研究日期：2026-11-28（抓取时间 2026-11-27 19:23–19:24 UTC，即 2026-11-28 03:23–03:24 CST）
- 线上站：https://jb8-ai.tronglanh39.workers.dev
- 研究时版本：8a1091bf（以 `/api/health` 实测为准：`{"ok":true,"chains":21,"platforms":44,"locales":9}`）
- 研究方法：`browser.open` 抓取各页面正文 + `curl` 补抓（凡 browser.open 一次失败未重复刷，只换 curl 取 HTML 文本核对）+ 只读本地代码（`app/[locale]/` 路由、首页、lib/d1.ts、lib/content.ts、database/d1-schema.sql）。未部署、未写线上 D1、未 git commit、未登录任何账号。
- 语言基准：以下均以 `zh-CN` 页面为准；其他 8 种语言只核对了路由与代码，未逐页抓取。

## 0. 结论先行（给内容运营的最重要判断）

1. **站内目前没有独立的文章系统（无新闻/教程/评测文章前台栏目）。** 这是本次研究的关键结论，证据见 §8。
2. 首页“资讯精选”本质是趣社区官方置顶帖，不是文章列表；点“查看全部”进 `/zh-CN/community`。
3. 可内链的真实页面只有：首页、4 个 Web3 分类页、52 个平台详情页（44 Web3 + 8 Fun Web）、社区首页/分类/帖子详情、浏览器首页/结果页、品牌总览、7 个法律页。样稿内链只能用这些（清单见 §9），不要编造 `/news/xxx`、`/tutorials/xxx`、`/reviews/xxx` 之类的 URL。
4. 后台存在文章管理 API（`/api/admin/articles`，表 `articles` + `article_translations`），但线上 D1 的 `articles` 表是空的（实测 `/api/content?type=articles&locale=zh-CN` 返回 `{"ok":true,"data":{"items":[]},"source":"d1"}`），且前台没有任何文章列表/详情路由——新文章即使入库，前台也无处展示，除非新增路由或转为社区官方帖。

## 1. 现有栏目与 URL 结构

顶栏导航只有 3 项（与 V3.5/V3.8 决策一致）：**首页 Home｜趣社区 Fun Community｜Web3 App**，另有“登录”入口。

| 栏目 | URL（`/{locale}` 前缀，locale = zh-CN / zh-TW / en / ko / ja / ar / th / es / fr） | 状态 |
|---|---|---|
| 首页 | `/zh-CN` | 已抓到，见 §2 |
| Web3 App 总览 | `/zh-CN/apps` | 已抓到（只渲染“推荐平台”前 7 张卡片，其余需滚动/分页逻辑，抓取文本截断于 Upbit；分类入口见下） |
| CEX 分类 | `/zh-CN/apps/cex` | browser.open 一次失败未重刷；curl 200 已核对，15 家全 |
| DEX 分类 | `/zh-CN/apps/dex` | 已抓到，13 家全 |
| Casino 分类 | `/zh-CN/apps/casino` | 已抓到，16 家全 |
| Fun Web 分类 | `/zh-CN/apps/fun-web` | 已抓到，8 站全，4 个子分类 |
| 平台详情 | `/zh-CN/platform/{slug}` | 已抓到 6 家（Binance、OKX、Uniswap、MissAV、NordVPN 用 browser.open；BC.GAME 用 curl 200 核对）。注意：详情路由是 `/platform/`，不是 `/apps/{slug}`——后者实测 404 |
| 趣社区 | `/zh-CN/community` | 已抓到（15 篇测试帖） |
| 发帖 | `/zh-CN/community/new` | 代码存在；未抓取（需登录） |
| 我的帖子 | `/zh-CN/community/mine` | 代码存在；未抓取（需登录） |
| 帖子详情 | `/zh-CN/community/{id}` | 代码存在；官方帖 id 形如 `official-{id}`；未逐篇抓取 |
| 区块链浏览器 | `/zh-CN/explorer` | 已抓到 |
| 浏览器结果 | `/zh-CN/explorer/result?q=&chain=&type=` | 代码存在；未抓取 |
| 全站搜索 | `/zh-CN/search` | 代码存在；未抓取（首页有“全站搜索”入口） |
| 品牌总览 | `/zh-CN/brand` | 已抓到（52 张品牌牌） |
| 法律页 | `/zh-CN/legal/{about\|terms\|privacy\|risk\|cookies\|affiliate-disclosure\|disclaimer}` | terms 已抓到；其余 6 页只核对了页脚链接存在，未逐页抓正文 |
| 登录 | `/zh-CN/login` | 代码存在；未抓取 |
| 个人中心 | `/zh-CN/account` | 代码存在；未抓取 |
| 后台登录 | `/admin/login` | 已抓到（公开页，只看未登录），见 §7 |
| 旧资讯路由 | `/zh-CN/news`、`/zh-CN/news/{slug}` | **真实 301 跳转到 `/zh-CN/community`**（代码 `app/[locale]/news/route.ts`；browser.open 抓到的 /news 内容与 /community 完全一致就是因为跳转）。旧文章 slug 若在 `articles` 表中查到已发布行，则 301 到 `/community/official-{id}`，否则到社区首页 |
| 趣站投稿 | `/zh-CN/sites/submit`、`sites/[slug]` | 仅有 `route.ts`（代码层面）；前台趣站分享已取消（V3.8），未验证其行为，不列入内链清单 |

## 2. 首页模块顺序与内容（`/zh-CN`，代码注释与抓取一致）

代码（`app/[locale]/(home)/page.tsx` 注释）规定的顺序：**链上搜索区 → JB8 Web3 Partners 轮播 → 实时价格 → 奖励精选 → 资讯精选（趣社区官方置顶帖）→ 社区生态 → 页脚**。抓取实测顺序一致：

1. **Hero**：Logo “JB8.ai” + 标语“一站式发现交易平台、去中心化应用与链上数据。”+“全站搜索”入口 + 两个入口卡片：“趣社区 帖子、羊毛与集市”“Web3 应用 CEX、DEX 与加密娱乐”。
2. **JB8 Web3 Partners**（轮播）：“44 家合作平台，点击查看详情”。抓取时 44 家全在列，顺序：BC.GAME、Stake、Shuffle、Thrill、BK8、BetFury、Betpanda、Rainbet、Cloudbet、Dexsport、Roobet、Duelbits、Rollbit、Gamdom、Sportsbet.io、FortuneJack、Binance、OKX、Bybit、Coinbase、Kraken、Upbit、Bitget、KuCoin、Gate.io、Cwallet（1000X）、MEXC、HTX、BingX、CoinEx、Phemex、1inch、PancakeSwap、GMX、Uniswap、Hyperliquid、TokenPocket、imToken、MetaMask、Aster、dYdX、Jupiter、Lighter、Paradex。**Fun Web 不进轮播**（后台分类配置默认只含 cex/dex/casino）。
3. **实时行情 Live Prices**：默认 6 币 BTC、ETH、SOL、TRX、BNB、TON，含涨跌幅、价格、24h 成交量；抓取时标注“更新于 19:23:52 · 来源: kraken”；代码配置 30 秒刷新、可扩展更多币种。
4. **奖励精选**：抓取时显示 6 张 Casino 奖励卡（BK8、Duelbits、Rollbit、Gamdom、Sportsbet.io、FortuneJack），只展示已发布奖励；奖励精选只取 Casino + 交易所奖励，Fun Web 奖励不在此区。每张卡含标题、奖励摘要、条款要点、“更新于 2026/11/27”与单行免责“具体优惠信息以官方网站为准。”。
5. **资讯精选**：3 篇官方置顶帖（与社区首页前 3 篇相同，见 §5）+“查看全部”→ `/zh-CN/community`。
6. **社区生态**：5 个入口 Telegram、YouTube、X、WhatsApp、Threads（图标为品牌 SVG），下方小字“仅展示官方社区入口。”。TikTok 未展示（已禁用）。Telegram 为真实链接 `https://t.me/wwnn`；其余为官方首页占位链接（用户后续自行替换，见记忆）。
7. **页脚**：见 §7。另有弹窗广告与右侧广告位（代码存在；本次文本抓取未捕获弹窗行为）。

## 3. 平台清单（按分类逐家核对 slug 与名称）

详情页 URL 均为 `/zh-CN/platform/{slug}`。分类页与品牌页交叉核对一致：CEX 15 + DEX 13 + Casino 16 = 44；Fun Web 8 站另计（52 张品牌牌）。

### 3.1 CEX（15 家，`/zh-CN/apps/cex` 顺序）
| # | 名称 | slug | 详情 URL |
|---|---|---|---|
| 1 | Binance | `binance` | /zh-CN/platform/binance |
| 2 | OKX | `okx` | /zh-CN/platform/okx |
| 3 | Bybit | `bybit` | /zh-CN/platform/bybit |
| 4 | Coinbase | `coinbase` | /zh-CN/platform/coinbase |
| 5 | Kraken | `kraken` | /zh-CN/platform/kraken |
| 6 | Upbit | `upbit` | /zh-CN/platform/upbit |
| 7 | Bitget | `bitget` | /zh-CN/platform/bitget |
| 8 | KuCoin | `kucoin` | /zh-CN/platform/kucoin |
| 9 | Gate.io | `gate-io` | /zh-CN/platform/gate-io |
| 10 | Cwallet（1000X） | `cwallet` | /zh-CN/platform/cwallet |
| 11 | MEXC | `mexc` | /zh-CN/platform/mexc |
| 12 | HTX | `htx` | /zh-CN/platform/htx |
| 13 | BingX | `bingx` | /zh-CN/platform/bingx |
| 14 | CoinEx | `coinex` | /zh-CN/platform/coinex |
| 15 | Phemex | `phemex` | /zh-CN/platform/phemex |

### 3.2 DEX（13 家，`/zh-CN/apps/dex` 顺序）
1inch（`1inch`）、PancakeSwap（`pancakeswap`）、GMX（`gmx`）、Uniswap（`uniswap`）、Hyperliquid（`hyperliquid`）、TokenPocket（`tokenpocket`）、imToken（`imtoken`）、MetaMask（`metamask`）、Aster（`aster`）、dYdX（`dydx`）、Jupiter（`jupiter`）、Lighter（`lighter`）、Paradex（`paradex`）。注：TokenPocket / imToken / MetaMask 为钱包，按 DEX 分类收录；GMX 已确认在列（任务书称“GMGN 已取消”——GMGN 不在站内，GMX 与 GMGN 是两个不同产品，不要混淆）。

### 3.3 Crypto Casino（16 家，`/zh-CN/apps/casino` 顺序）
Stake（`stake`）、Shuffle（`shuffle`）、Thrill（`thrill`）、BK8（`bk8`）、BetFury（`betfury`）、Betpanda（`betpanda`）、Rainbet（`rainbet`）、Cloudbet（`cloudbet`）、Dexsport（`dexsport`）、Roobet（`roobet`）、Duelbits（`duelbits`）、Rollbit（`rollbit`）、Gamdom（`gamdom`）、Sportsbet.io（`sportsbet`，logo 文件为 `sportsbet.svg`）、FortuneJack（`fortunejack`）、BC.GAME（`bc-game`）。

### 3.4 Fun Web（8 站，`/zh-CN/apps/fun-web`，4 个子分类）
- **成人视频（5）**：MissAV（`missav`）、Pornhub（`pornhub`）、XVideos（`xvideos`）、XNXX（`xnxx`）、xHamster（`xhamster`），均带 18+ 标识。
- **影视（0）**：空分类，显示“即将上线 / 该子类目暂无站点，敬请期待。”
- **VPN（2）**：NordVPN（`nordvpn`）、Surfshark（`surfshark`），均有真实 Affiliate 计划（已核实）。
- **体育直播（1）**：ESLive（`eslive`），非成人、无 18+ 标识；Logo 为用户上传图（`logo_kind='user'`），官网 `https://yeslive.st/vip/`。

分类页底部均有“点击榜单 Top 10”（右侧榜单，后台可调）；卡片均显示评分 5.0、10 条评价（默认值，见 §10）、热度数字、奖励标题（如有）、“更新于 2026年11月27日”。

## 4. 平台详情页模板结构（以 6 家实测为准）

6 家详情页（Binance、OKX、BC.GAME、Uniswap、MissAV、NordVPN；另补抓 ESLive 核对 Fun Web 变体）结构完全一致，仅按类别切换文案模板：

1. **面包屑**：首页 / 分类 / 平台名（如“首页 / 加密娱乐 / BC.GAME”）。
2. **品牌头**：分类名 + 标签（可点击筛选用，如 Binance：现货/合约/期权/质押/跟单；OKX 另有“钱包”；Uniswap 只有“兑换”；MissAV：成人视频；NordVPN：VPN）+ 品牌牌图片 + 平台名 + 热度数字 + 一行 Logo 来源声明（多数为“品牌牌为 JB8.ai 二次设计（首字母标 + 文字字标 + 品牌主色点缀），不复制官方图形商标；平台名称与商标归各自权利人所有。”；NordVPN 为“所示 Logo 为该平台的官方 Logo，仅用于识别。”；ESLive 为“所示 Logo 为用户提供的该平台品牌标志……”）。
3. **简介**：一句话描述（各平台不同，见分类页）。
4. **前往平台按钮**：文案“前往平台”（MissAV 实测链接到 `missav.ws`；BC.GAME 实测同按钮）。按钮下方固定声明：“此链接直接通往平台官网，不含 Affiliate 推广标识；本站不承诺任何收益，参与前请自行核实平台资质与所在地区合规要求。”（即当前多数平台无真实 Affiliate 链接时走官网直连；有真实 Affiliate 链接的平台此句与链接形态以 `hasAffiliate` 字段为准。）
5. **奖励信息卡**：标题（如“Binance 新用户奖励”）、评分“5.0 / 5”、奖励亮点（badge，如“最高 100 美元”）、奖励正文、条款要点、“最后核验：2026/11/27”+“来源”（外链到官方页面，如 binance.com / okx.com / support.uniswap.org）、单行免责“具体优惠信息以官方网站为准。”。无奖励时显示“暂无奖励信息”（MissAV）；奖励待核实时显示“待核实”（ESLive）。
   - 各家实测奖励标题：Binance“最高 100 美元”（新人任务手续费返还券）；OKX“首笔交易全额返还”；BC.GAME“JB8.ai 最佳Web3 应用社区”（标题文案异常，见 §10）；Uniswap“UNI 奖励”（v4 流动性池 UNI 奖励）；NordVPN“30 天退款保证”（长期套餐折扣+加赠 3 个月）；ESLive“免费试用”。
6. **详情三区**（按类别切换模板文案）：
   - **参与条件**：CEX 为注册/KYC/年龄地区/奖励领取 4 条；DEX 为钱包/资产与网络/KYC/地区 4 条；Casino 为年龄 18+/注册与验证/地区限制/奖励 4 条；成人视频为年龄/地区/账号/合规 4 条；VPN 为订阅/系统/合法使用/年龄 4 条；ESLive 为观看/免费试用/订阅/地区 4 条。
   - **操作指引**：CEX 5 步（注册→入金→交易→提现→奖励）；DEX 5 步（连钱包→选交易对→签名→等确认→备份助记词）；Casino 5 步；成人视频 4 步；VPN 4 步；ESLive 4 步。
   - **风险披露**：按类别一段式风险提示（CEX 讲波动/杠杆/托管；DEX 讲非托管/合约风险/不可逆；Casino 讲可能损失全部本金与流水要求，BC.GAME 页明确写了 40x–45x 流水；成人视频讲 18+ 与隐私；VPN 讲不能保证绝对匿名与个别国家禁用；ESLive 讲转播权与订阅续费）。
7. **FAQ**：每家 3 条，固定模板：第 1 条“{平台}是什么？”（= 简介）；第 2 条“您是否可以使用{平台}？”（CEX/DEX/Casino 统一答案：“仅限18+合规地区用户。本页包含联盟佣金链接，但不影响平台的独立客观排名。请遵守当地法律法规。”——注意与第 4 点“不含 Affiliate 推广标识”矛盾，见 §10；成人视频与 VPN 的第 2 条为类别定制答案，如 MissAV“仅限 18+ 成年人使用……”；NordVPN 第 2 条为“使用 VPN 合法吗？”）；第 3 条固定“如何提交评价？”。
8. **用户评价区**：“5.0 综合评分 · 10 有效评价”+ 评分分布（10 个 5 星，100%）+“写评价”表单（评分 1–5 星 + 昵称 + 评价内容，注明“评价以昵称提交，须经审核后展示”）。**例外：BC.GAME 为 1 条真实评价**（“5 555 2026/11/25 20:20:01 遭够了兄弟们”，有用 0，可回复/举报）——全站唯一已抓到的真实用户评价。
9. **相关平台**：4 家同类平台卡片（同分类内；Fun Web 的相关平台跨子分类，如 NordVPN 的相关平台是 MissAV / Pornhub / XVideos / XNXX）。
10. **广告位**：详情页底部有“赞助广告”测试广告（BC.GAME 页实测：“测试广告主（TEST） 测试广告 TEST — JB8.ai 测试素材，非真实商业投放；无任何优惠或收益承诺。”+“了解更多”）。

补充：详情页另有类别提示横条——MissAV 页有“18+ · 仅限成人”专区；NordVPN / ESLive 页有“体育直播提示”（ESLive 页亦有此条，疑似模板复用，见 §10）。

## 5. 趣社区结构（`/zh-CN/community`）

- **分类**（代码 `lib/community.ts`）：home 首页推荐（聚合，不可直接投稿）、daily 日常生活、bazaar 自由集市、deals 羊毛分享（Deals & Savings）。可投稿分类只有 daily / bazaar / deals；支持按分类、标签（#官方 #防骗 #新手 #USDT #硬件钱包 #Gas #羊毛 等）、排序（最新/最热）筛选，分页每页 20 条。
- **置顶帖**：无分类筛选时顶部展示官方置顶帖（`official=1`），即首页“资讯精选”的 3 篇（见下）。发帖入口 `/community/new`，我的帖子 `/community/mine`；发帖须注册登录。
- **帖子列表实测（15 篇，全为 2026/11/25 的测试帖，作者 阿杰/集市小二/老陈/小北）**：
  1. 防骗公告：JB8.ai 绝不会以任何名义索要你的助记词（#官方 #防骗，阿杰，浏览 2）
  2. 新手必读：第一次买币之前，先搞懂这 5 件事（#官方 #新手，阿杰，浏览 1）
  3. JB8.ai 趣社区发帖指南：先看这篇再发帖（#官方 #指南，阿杰）
  4. 出两本 Web3 入门书：《精通比特币》《加密资产入门》，包邮（#书籍 #入门 #闲置，阿杰）
  5. 闲置 USDT 小额兑换：长期收售，汇率按实时价（#USDT #兑换，集市小二）
  6. 求购：想收一个二手的 Trezor，预算 500 以内（#求购 #硬件钱包，老陈）
  7. 出一套闲置硬件钱包（Ledger Nano S Plus，9 成新）（#硬件钱包 #闲置 #安全，老陈）
  8. 冷钱包 + 多签：我给家里人做的资产保管方案（#冷钱包 #多签 #安全，集市小二）
  9. 稳定币理财小结：年化 5% 的地方我都试了一遍（#稳定币 #理财 #USDT，集市小二）
  10. 交易所新人礼包横评：哪家给的实在？（#交易所 #新手礼包 #横评，小北）
  11. 每月白嫖 Gas：这几个 Layer 2 的免费额度别浪费（#Layer2 #Gas #羊毛，小北）
  12. CEX 和 DEX 到底怎么选？一张图讲清（#CEX #DEX #新手，阿杰）
  13. 空投不是天上掉馅饼：我踩过的 3 个坑（#空投 #交互 #防骗，老陈）
  14. 以太坊 Gas 费太贵？这 4 个错峰技巧亲测有效（#以太坊 #Gas #省钱，小北）
  15. 新手第一课：助记词到底该怎么保管（#钱包 #安全 #新手，阿杰，浏览 4 点赞 1 评论 1）
- 每篇帖子显示作者、日期、浏览/点赞/评论/收藏/分享数（多为 0）。帖子正文为 150–300 字左右的实用短文，带配图（`/community-posts/*.svg`）。
- **规则要点**（帖子与发帖指南原文）：内容真实有用，禁广告/钓鱼链接/索要助记词；集市只做信息发布，**不做担保交易、不接支付**（bazaar 分类提示）；优质内容推荐到首页并获积分，V5 及以上发帖免审；积分等级 V1–V10。
- 社区生态（首页）与趣社区是两个东西：前者是站外官方账号入口（Telegram 等 5 个），后者是站内论坛。

## 6. 区块链浏览器（`/zh-CN/explorer`）

- 定位文案：“多链区块链浏览器。支持 BTC、ETH、TRON、BSC 与 Solana。输入钱包地址、交易哈希/签名、区块高度或 Token 合约地址，自动识别链与查询类型；存在歧义时由你选择链。”
- **支持链**：`/api/health` 称 21 条；代码 `lib/chains/config.ts` 的 21 条为：BTC、ETH、TRON、BNB Smart Chain、Solana、TON、Arbitrum、Optimism、Polygon、Base、Avalanche、Cosmos、Sui、Aptos、Near、Polkadot、Litecoin、Dogecoin、XRP、Cardano、Stellar。抓取文本只展开了 BTC、ETH、TRON 3 张卡片 + BSC 标题（其余链在“更多链”折叠选择器中，文本抓取未展开；页面代码有链选择 chips + “More chains ▾”）。
- **搜索类型**：钱包地址、交易哈希/签名、区块高度、Token 合约地址；结果页 `/zh-CN/explorer/result?q=&chain=&type=`，可切链。
- **各链卡片实测**：BTC（数据源 Blockstream，Token 支持：无，最新区块 #977839，试一试：比特币创世地址）；ETH（数据源 Ethereum public RPC，Token 支持：部分，最新区块 #26508618，试一试：Vitalik 地址）；TRON（数据源 TronGrid，Token 支持：完整，最新区块 #88377712，试一试：Binance 热钱包地址）。
- **数据说明**（页底原文要点）：全部结果为实时链上数据，每条标注来源与更新时间，不用模拟数据；只做主动查询，不提供转账、交易、钱包连接、钱包监控、余额提醒或交易监听；未接通的链不出现在选择器里；行情报价由多源引擎（CoinGecko / CoinPaprika / Kraken / CoinLore / Binance）提供，按实际命中来源显示，无报价显示“暂无报价”。

## 7. 页脚、法律页、品牌与后台登录页

- **页脚**（curl 抓 HTML 核对；browser.open 文本抓取不含页脚）：导航“首页 / 趣社区 / Web3 App / 登录”；“法律信息”栏：关于我们（`/zh-CN/legal/about`）、服务条款（`terms`）、隐私政策（`privacy`）、风险披露（`risk`）、Cookie 政策（`cookies`）、Affiliate 披露（`affiliate-disclosure`）、免责声明（`disclaimer`）、品牌总览（`/zh-CN/brand`）。页脚风险提示原文：“风险提示：加密资产价格波动剧烈，投资有亏损风险，本站内容不构成投资建议；Crypto Casino 相关内容仅面向符合当地法律年龄要求（通常 18 周岁以上，部分地区 21 周岁以上）的用户，请遵守所在地区法律法规，理性参与。”© 2026 JB8.ai 版权所有。
- **法律页实测**：`/zh-CN/legal/terms` 正文（已抓到）：“使用本站即表示你已阅读并同意本条款。本站提供的导航、搜索、资讯与社区内容仅供参考，不构成投资、法律或税务建议。你承诺遵守所在国家或地区的法律法规……第三方平台与外链网站由其各自运营，本站对其内容、可用性与安全性不承担责任……”。其余 6 个法律页未逐页抓正文；代码 `lib/legal-content.ts` 内置 7 个 slug 的九语言全文，后台新建分类为 `legal` 的已发布文章也可成为新法律页（`/legal/<slug>`），无需改代码。
- **品牌总览**（`/zh-CN/brand`）：52 张平台品牌牌 + JB8.ai 自有品牌说明。JB8.ai Logo 名为“星轨 Stellar Orbit”（四角星芒 + JB8 几何结构 + 环绕星轨），主色科技紫 `#7C5CFF`，配冰蓝与银白；深色底用 `logo.svg` / `logo-light.svg`，浅色底用 `logo-dark.svg`。平台品牌牌统一深蓝黑底、低饱和紫配冰蓝点缀，首字母标 + 文字字标 + 品牌主色点缀，统一圆角容器；能取到官方 Logo 的平台按官方原样展示；Logo 不复制、不模仿官方图形商标。各平台品牌主色见品牌页（如 Binance `#F0B90B`、OKX `#FFFFFF`、Uniswap `#FF007A`、MissAV `#F472B6`、NordVPN `#4580FF`、ESLive `#E60F28`）。
- **视觉风格**：整体深色主题（深蓝黑底 + 紫色主色 + 冰蓝点缀），卡片圆角，移动端与桌面端同一套响应式。
- **语言切换**：9 种语言 zh-CN（默认）、en、ja、ko、zh-TW、th、es、fr、ar；语言只由浏览器语言决定（不用 IP；zh-TW/zh-HK/zh-MO → zh-TW），手动选择后记 Cookie `jb8-locale`；阿拉伯语完整 RTL（`app/[locale]/rtl.css`）。越南语已下线。
- **后台登录页**（`/admin/login`，公开页，未登录）：标题“管理员登录”，说明“仅管理员可进入后台；登录状态保存 7 天。”，字段：邮箱*、密码*，链接“← 返回前台”。后台模块（代码路由，仅作结构参考，未登录查看）：平台、奖励、广告、Affiliate、社区、内容（文章）、标签、排行榜、弹窗、链、用户、审核、SEO、设置等。

## 8. 关键结论：站内目前有没有文章系统

**结论：没有可用的前台文章系统。只有后台文章管理能力 + 空表 + 旧路由跳转。**

证据链（全部实测/只读代码）：

1. **前台无文章列表、无文章详情页**。`/zh-CN/news` 与 `/zh-CN/news/{slug}` 都是真实 301 跳转到 `/zh-CN/community`（`app/[locale]/news/route.ts`，注释写明“资讯列表页已并入趣社区”“旧文章转为官方置顶帖”）。browser.open 抓到的 /news 内容与 /community 一字不差，就是跳转后的社区页。
2. **线上 D1 的 `articles` 表是空的**。公开接口实测：`GET /api/content?type=articles&locale=zh-CN` → `{"ok":true,"data":{"items":[]},"source":"d1"}`。即没有任何已发布文章可供展示。
3. **首页“资讯精选”不是文章，是社区官方置顶帖**。3 篇均为 2026/11/25 的社区测试帖（防骗公告、新手必读、发帖指南），“查看全部”指向 `/zh-CN/community`。
4. **文章能力只存在于后台与数据库层**：D1 表 `articles`（id、slug、title、body、category 默认 `announcements`、cover_color 默认 `#7C5CFF`、status draft/published/archived、published_at、deleted_at）+ `article_translations`（按 locale 的标题正文，status draft/reviewed/published）+ 后台 API `/api/admin/articles`（列表/新建/翻译/恢复/批量）+ 后台页面 `/admin/content`。另有旧 Postgres  schema 里的 `news_articles` 表（`database/schema.sql`，历史遗留，D1 实际用的是 `articles`）。静态种子 `lib/data/sites.ts` 里还有 4 条旧 NEWS（多链浏览器上线、平台导航分类更新、社区入口陆续开通、趣站投稿功能开放，2026-11-22–24，作者 JB8.ai 编辑部），但那只是 D1 不可用时的兜底种子，且其中“趣站投稿功能开放”所写功能前台已取消——**不要把这 4 条当作已发布文章引用**。
5. **对内容运营的直接影响**：月度 76 篇原创（新闻 30 / CEX·DEX 评测 12 / 平台评测 8 / Casino 评测 8 / 教程 12 / 社区特写 6）目前**没有前台落点**。样稿阶段只能产出稿件、题库与关键词库；正式发布需要先由开发侧实现前台文章路由（或明确改为“文章以社区官方帖形式发布”，走 `official-{id}` 置顶帖路径——旧文章迁移口径就是这条）。在开发侧确认之前，不要在样稿里写“发布于 /news/xxx”之类的内链。

## 9. 可用于内链的真实页面清单（给样稿组）

基准域名：`https://jb8-ai.tronglanh39.workers.dev`；以下均为已验证真实存在的 URL（`{locale}` 可替换为 en / ja / ko / zh-TW / th / es / fr / ar；中文样稿用 zh-CN）：

- 首页：`/{locale}`
- Web3 总览与分类：`/{locale}/apps`、`/apps/cex`、`/apps/dex`、`/apps/casino`、`/apps/fun-web`
- 平台详情（52 个）：`/{locale}/platform/{slug}`，slug 见 §3（示例：binance、okx、bybit、uniswap、bc-game、missav、nordvpn、eslive、stake、hyperliquid、aster）
- 品牌总览：`/{locale}/brand`
- 趣社区：`/{locale}/community`，分类：`/community?category=daily`、`/community?category=bazaar`、`/community?category=deals`（home 为默认聚合，无需参数）；排序：`?sort=latest` / `?sort=hot`
- 浏览器：`/{locale}/explorer`、`/explorer/result?q={地址/哈希/高度/合约}&chain={btc|eth|tron|bsc|solana|ton|…}&type={address|tx|block|token}`
- 法律页：`/{locale}/legal/about`、`/legal/terms`、`/legal/privacy`、`/legal/risk`、`/legal/cookies`、`/legal/affiliate-disclosure`、`/legal/disclaimer`
- 全站搜索：`/{locale}/search`（代码存在，未实测交互）

**不要用作内链的 URL**：`/news`、`/news/{slug}`（301 到社区）、`/tutorials/*`、`/reviews/*`、`/guides/*`、`/sites/*`（前台趣站分享已取消）、`/apps/{slug}`（404，详情页是 `/platform/{slug}`）。

**站内可引用的真实内容锚点**：各平台详情页的奖励卡（带“最后核验 2026/11/27 + 来源外链”）、FAQ、评价区；社区 15 篇测试帖（标题见 §5，其中“交易所新人礼包横评”“CEX 和 DEX 到底怎么选”“空投不是天上掉馅饼”“以太坊 Gas 费太贵”“新手第一课：助记词到底该怎么保管”等与教程/评测主题直接相关，可作为新文章的站内呼应对象，但须注明它们是社区帖不是文章）；浏览器各链卡片与示例地址。

## 10. 不适合做内容或需注意的点

1. **18+ 合规红线**：Casino 类（16 家）与成人视频类（5 站）内容仅面向 18+ 成年人；详情页有固定 18+ 提示与风险披露。样稿涉及 Casino/成人站时必须保留 18+ 与“遵守当地法律法规”表述，不得写诱导性、保证收益的文案；成人站只做事实性介绍（名称、类型、功能、合规提示），不得写露骨/色情描述。ESLive 是体育直播、不是成人站，不要给它加 18+ 标签。
2. **Affiliate 披露现状不一致（样稿不要自行发挥）**：详情页按钮下方写“此链接直接通往平台官网，不含 Affiliate 推广标识”，但同页 FAQ 第 2 条又写“本页包含联盟佣金链接”。两者矛盾；按记忆，FAQ Q2 的该句已决定删除（并入正在进行的前后台核对轮次），奖励区统一只留单行“具体优惠信息以官方网站为准。”。样稿中涉及奖励/链接时，只写这一句免责，不要自创“联盟链接/返佣”表述；交易所奖励只写面向用户的迎新奖励，**不要写返佣/佣金比例**。
3. **评分与评价数是默认值**：除 BC.GAME（1 条真实评价）外，所有平台均为“5.0 / 10 条评价”（10 人全 5 星），是用户明确要求的默认值，不是真实口碑。样稿不得把“5.0 分”“10 条好评”写成真实用户反馈；评测文章不得虚构“我实测/我亲测提现”等第一手体验。
4. **奖励信息有时效与口径差异**：奖励卡自带“最后核验 2026/11/27 + 来源链接”，部分奖励标注“待核实”（如 ESLive 试用、KuCoin/TokenPocket），部分条款在来源间说法不一（如 BK8 流水 25x–35x、FortuneJack 有效期 14 天待定）。样稿引用奖励数字时必须以详情页奖励卡 + 其来源链接为准，过期活动（如 Gate.io 指南 2026-12-04 到期）不要引用。
5. **不要编造合作关系**：站内“44 家合作平台”是导航收录口径，不等于 44 家都有 Affiliate 合作；多数平台当前是官网直连。样稿不得写“JB8.ai 与 XX 达成独家合作/官方合作”等表述；BC.GAME 奖励卡标题“JB8.ai 最佳Web3 应用社区”疑似脏数据（与其他平台“XX 新用户奖励”格式不符），引用 BC.GAME 奖励时以正文（首存礼包、BCD 返水最高 360%、流水 40x–45x）为准，不要引用该标题。
6. **社区帖是测试数据**：15 篇帖子均为 2026/11/25 的测试账号（阿杰/集市小二/老陈/小北）所发，浏览/点赞多为 0。引用时可作主题参考，不要写成“社区用户热议/高赞”。
7. **测试广告**：站内广告位目前只有测试广告（明确标注“测试广告 TEST AD / 非真实商业投放”），不要在内容中把测试广告主当作真实投放或合作方。
8. **模板化文案占比高**：详情页参与条件/操作指引/风险披露/FAQ 大量为按类别复用的模板（如 CEX 四家参与条件完全相同；NordVPN 与 ESLive 页都出现“体育直播提示”横条，疑似模板串位）。评测类样稿应写平台特有的事实差异点，不要复述模板通用句。
9. **语言与本地化**：9 语言站，样稿的中文原稿要注意术语保护（品牌名、币种、平台名不得改译，后台有 glossary 保护词表）；ar 版需 RTL 适配，标题不宜过长。

## 11. 未抓到 / 待核实（不要当作已确认事实引用）

- `/zh-CN/apps/cex`：browser.open 一次抓取失败（未重刷），后用 curl 200 核对，15 家顺序以 curl 解析的 H2 为准。
- `/zh-CN/platform/bc-game`：browser.open 一次抓取失败（“no extractable content”，未重刷），后用 curl 200 核对全文；其余 5 家详情页为 browser.open 实测。
- 浏览器页其余 17 条链的卡片：抓取文本只展开 BTC/ETH/TRON/BSC，Solana 等 17 条链的存在以代码配置 + `/api/health`（chains:21）为准，未在文本抓取中逐一看到。
- 页脚：browser.open 文本不含页脚，以 curl 抓 HTML 核对链接与文案为准。
- `/zh-CN/search`、`/zh-CN/login`、`/zh-CN/account`、`/explorer/result`、发帖页：代码路由存在，未做前台抓取。
- 6 个法律页（about/privacy/risk/cookies/affiliate-disclosure/disclaimer）正文未逐页抓取，只核对了页脚链接与代码内置文案。
- 移动端（H5）渲染、弹窗广告 5 秒/每日 1 次行为、后台登录后功能：本次未验证（文本抓取无法覆盖），不在本记录结论内。
