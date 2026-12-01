# Staging 验收 4 缺陷修复（2026-11-30）

> 来源：云端浏览器 2026-11-30 14:55–14:57 实拍 staging 8c565661（1919px）发现 3 项 +
> 用户 15:09 手机实拍反馈追加第 4 项。只改工作树，未部署（部署线被 Logo 修复轮 4
> 占用，待轮 4 落地后统一重推复验）；未动生产 D1、迁移文件、Logo 文件、Top-5
> 文章文件、跑马灯瓷砖。收尾：tsc 0 错、ESLint 0 错、`npm run build` 通过、
> `npx vitest run` 94 文件 / 1223 测试全过。

## 缺陷 1 — 浏览器首页“最新区块”栏目加载失败

**复现证据（staging 8c565661）：** `curl` 首页 200（~5.3s），页面显示
“该栏目加载失败，数据源可能暂时不可用。”+“重新加载”按钮；概览最新区块有值
（#26,526,449，后 #26,526,461），最新区块列表 0 条链接。BSC、Polygon 浏览器页
同样失败（各 5 次，0 条链接）。单查区块结果页正常（`…/result?q=26526449&chain=eth&type=block`
200，7.6s，区块渲染，hash `0x6d6d0f51…`）——适配器本身没坏。

**根因（`wrangler tail jb8-ai-staging` 日志）：** Workers 单次调用子请求上限 50，
首页一次渲染约 138 个子请求：21 链高度（每链最多 3 节点）+ 21 链 × `getChainPrice`
（每链向 5 个报价源扇出，约 105 个）+ 6 个区块 × 2 次 RPC
（`eth_getBlockByNumber` + `eth_getBlockTransactionCountByNumber`，12 个）。
区块查询排最后，全部确定性失败。日志：18 次 `eth_getBlockByNumber` 失败
“Too many subrequests by single Worker invocation”（每节点 6 次 × 3 节点），另 2 次
`eth_blockNumber`、1 次 Avalanche `1rpc.io/avax/c` 用量上限。不是上游偶发失败，是
代码的请求扇出超出平台上限。

**改动：**
- `lib/chains/evm.ts` `getBlock`：笔数直接取 `eth_getBlockByNumber` 返回的
  `transactions` 数组长度（同一区块的同一计数），`transactions` 缺失时才回退到
  `eth_getBlockTransactionCountByNumber`。每次区块查询省 1 个子请求。
- `app/[locale]/explorer/page.tsx`：取数顺序改为高度（21）→ 区块（6，沿用
  `queryChain20`，12s 超时兜底）→ 一次批量 `getPrices(全部链 coingeckoId)`。
  批量后总计约 72 个子请求（高度+区块 27 个先拿到，超额只降级个别报价源，中位
  数引擎容忍单源失败）。`chainWallItems` 改为同步用批量结果构建；`homeOverview.failed`
  改为 `batchPrices === null && homeHeight === null`。Base 与 ETH 共用 coingeckoId
  `ethereum`，`getPrices` 去重，报价与改前一致。

**本地验证：** 新增 mock 测试（`tests/chains.test.ts`）：`transactions` 有数组时
`getBlock` 只发 1 次 RPC、txCount 取数组长度；缺失时回退计数接口（2 次 RPC、
txCount 42）。本地 `next start` 实测首页 HTML 含 6 条 ETH 区块详情链接
（#26526634–#26526629）；“该栏目加载失败”仅存于 RSC 词典 payload
（`homeLoadFailed` key），可见内容无失败态。

**残留风险（须写明，不隐藏）：** 批量后最坏冷启动仍约 72 个子请求，超 50 上限；
报价排最后、逐源降级，所以只影响个别报价，不会再整栏失败。staging 重推后仍须
实拍复验最新区块列表（冷/热两种状态）。

## 缺陷 2 — 结果页分页文案矛盾 + 桌面表格横向滚动条

**根因：** 三处口径各说各话——列表首屏显示 25 条（`PREVIEW_TX_COUNT`，第 1 页
先览），页脚却写“第 1 页/10”（`pageTotal` 是后台分页上限默认 10 页，不是总页
数）；CSV 说明写“当前页的 10 笔交易”，而导出接口 `queryChain20` 不带
`cumulativePages`，恒导单页 10 行，与屏幕显示的 25 行不一致。桌面横向滚动条：
表格 `min-w-[880px]`，而 1919px 有广告栏时表区仅 868px（容器 max-w-7xl 1280 −
px 32 − 广告 300 − 间距 24 − 卡片内边距），底宽本身就溢出 12px；另时间列
`whitespace-nowrap`（完整时间戳约 175px）与精度缺失的 Token 金额说明（约 250px
单行）也是溢出源。

**改动：**
- `app/[locale]/explorer/result/_components/utils.ts`：新增共享函数
  `sliceDisplayedTxs(rows, page)`——第 1 页切前 25 笔，其余页返回累计全部行；
  注释写明显示与导出必须共用此函数。`exportHref` 注释同步新口径。
- `AddressResult.tsx`：`displayTxs = sliceDisplayedTxs(activeTxs, query.page)`；
  删除 `pageTotal`；页脚只写当前页（`Page {page}`），不再写“/ N”，上限仍由
  `pageLimitNote` 在触顶时说明；CSV 说明改为
  `fmtTemplate(labels.csvScopeNote, {count: String(displayTxs.length)})`。
- `app/api/blockchain/export/route.ts`：导出改用同一累计口径
  （`cumulativePages: Math.max(page, 3)`）+ 同一切片 `sliceDisplayedTxs`——
  第 1 页导 25 笔，其余页导累计行；文案 `{count}` 即实际导出行数。
- `labels.ts` + `locales/*.json`（10 语言，各 1 处）：`csvScopeNote` 改为动态
  `{count}` 口径（例 zh-CN“CSV 导出包含当前屏幕显示的 {count} 笔交易
  （已应用当前筛选）。”）。
- `TxTable.tsx`：桌面表 `min-w-[880px]` → `min-w-[840px]`；时间列去掉
  `whitespace-nowrap`（可折成两行）；精度缺失的 Token 金额说明改为
  `block text-xs whitespace-normal`（另起一行且可换行，数值本身仍单行）。

**本地验证：** 新增测试（`tests/p2-f-filter-export.test.ts`）：第 1 页 30 笔→25 笔、
不足 25 笔全量、第 2/3 页累计全量；十语言 `csvScopeNote` 均含 `{count}`、代入
25 后无残留占位。`tests/chains.test.ts` 不变。本地 `next start` + Playwright 实测
（BTC 地址页，真实 Blockstream 数据，67609 笔）：wrapper 收窄到 868px（复现
1919px 有广告栏几何）后 `wrapClientWidth = wrapScrollWidth = tableScrollWidth = 868`，
`hasHScroll: false`，无横向滚动条；页脚无“/ N”（`hasPageSlash: false`）；CSV 说明实测
“CSV 导出包含当前屏幕显示的 25 笔交易（已应用当前筛选）。”与显示行数一致。
精度缺失说明的换行只经代码 + 单元测试验证，未做布局实测（见下）。

**待 staging 复验：** 1919px 有广告栏的地址结果页（页脚 + CSV 说明 + 表格无滚动条）；
Token 转账多、含精度缺失行的地址页（说明换行后的表宽）。

## 缺陷 3 — 英文首页入口卡片标题截断

**根因：** `app/[locale]/(home)/page.tsx` 三张入口卡片标题 span 均用 `truncate`，
单行截断；en “Blockchain Explorer” 最长，在卡片宽度下被截成 “Blockchain Expl…”。

**改动：** 三处 `block truncate …` → `block break-words …`（允许换行，不截断）。
10 语言入口标题全查：en “Blockchain Explorer”、zh-CN “区块链浏览器”、zh-TW
“區塊鏈瀏覽器”、ko “블록체인 탐색기”、ja “ブロックチェーンエクスプローラー”、ar
“مستكشف البلوك تشين”、th “ตัวสำรวจบล็อกเชน”、es “Explorador de blockchain”、fr
“Explorateur de blockchain”、ru “Обозреватель блокчейна”——三张卡片同一改法覆盖全部语言。

**本地验证：** 本地 `next start` + Playwright 截图已看图确认：/en 1440px 第三张卡片
显示两行完整 “Blockchain / Explorer”，无截断；/en 390px 同样完整单行显示；
其余两张卡片（Fun Community、Web3 App）无变化。

**待 staging 复验：** /en 首页 1919px 与 390px 真机确认（尤其 ja/ar/ru 长标题是否换行正常）。

## 缺陷 4 — 手机浮动广告条“完全看不到广告”

**用户反馈（15:09 手机实拍 `workspace/user/files/1000006847_4_8rm6.png`）：**
浮条本身在底部出现了，但内容看不清——创意缩略图是一小块很暗的图（亚洲 Top-5
封面偏暗，字基本看不清）、标题截断成“2026年亚…”、赞助行截断成“赞助广告 · M8…”、
黄色“了解更多”按钮看得见，但整条看不出在推什么；浮条底色与页面深色底接近，不显眼。

**根因：** `components/FloatingAd.tsx` 单行 60px 布局：缩略图 `object-cover` 40px
裁切深色横图封面的暗角；标题/赞助行 `truncate` 单行；条底色 `rgba(27,16,56,0.95)`
与页底 `#050914` 接近，无描边/阴影。

**改动（只改渲染，不动互斥逻辑与 7 天关闭记忆）：**
- `components/FloatingAd.tsx`：改为两行栅格（`app/globals.css` `.floating-ad-grid`）——
  移动端第 1 行缩略图 + 标题（`line-clamp-2`）+ 收起 chevron + ×，第 2 行赞助行
  （`line-clamp-2`）+ CTA；桌面端同一栅格收成一行（标题/赞助行上下叠放）。
  缩略图改为白底亮底 + `object-contain` 全图可见（48px，桌面 44px）；条底色改为
  `rgba(43,27,96,0.97)` + 顶部描边 + 阴影，与页底拉开区分；× / chevron / Sponsored
  标注保持原位可用。
- `app/globals.css`：`--jb8-floating-bar-h` 由 60px 改为移动端 109px、桌面端 66px
  （实测值，已含描边：移动端 border-t 1px、桌面端 border 上下各 1px），spacer 同步，
  否则页尾内容被条盖住。

**本地验证（390px 视口截图已看图确认，非代码推断）：**
本地 `next start` + Playwright，`/api/ads/serve` 在浏览器层拦截、按
`database/seed-top5-casinos-ads.sql` 真实创意文案返回（只测渲染，不测投放）。
- 390px zh-CN：标题完整两行“2026年亚洲五大在线赌场评测”；赞助行两行
  “赞助广告 · M88、BK8、FUN88、平博与MK体育：品牌实力、体育赞助与市场评测。”；
  缩略图白底可见金色封面标题；条底紫色与页底明显区分；CTA“了解更多”+ chevron + × 齐全。
- 390px en：标题完整两行“Top 5 Asian Online Casinos 2026”；赞助行两行
  “Sponsored · M88, BK8, FUN88, Pinnacle & MK Sports: brand strength, sponsorships and…”；
  CTA “Learn more” + chevron + × 齐全。
- 1440px en：桌面单行 66px，标题单行 + 赞助行两行，缩略图/CTA/按钮齐全。
- 实测条高：移动端 109px、桌面端 66px，与 spacer 变量一致；各页无横向溢出。
- 截图与度量：`~/workspace/data-files/staging-defect-fix-20261130/`（`shots.json` +
  7 张 PNG）；截图脚本：`~/workspace/automation-scripts/defect-fix-shots-20261130.mjs`。
- 测试更新：`tests/ad-a-floating-bar.test.ts` 与 `tests/p2-e-h5.test.ts` 中
  `--jb8-floating-bar-h: 60px` 断言改为 109px/66px（旧值是回归锚点，随修复更新）。

**待 staging 复验：** 真机 390px 浮条观感（缩略图亮度、标题/赞助行完整度、条与页底区分度）；
关闭 × 与收起 chevron 真机可用；7 天关闭记忆与弹窗互斥不变（未动代码）。

## 改动文件清单

| 文件 | 改动 |
|---|---|
| `lib/chains/evm.ts` | `getBlock` 笔数取 `transactions` 长度，缺失才回退计数接口 |
| `app/[locale]/explorer/page.tsx` | 取数顺序 高度→区块→批量报价；`getChainPrice`→`getPrices` |
| `app/[locale]/explorer/result/_components/utils.ts` | 新增 `sliceDisplayedTxs`；`exportHref` 注释同步 |
| `app/[locale]/explorer/result/_components/AddressResult.tsx` | 页脚去“/ N”；CSV 说明动态 `{count}`；`displayTxs` 用共享切片 |
| `app/[locale]/explorer/result/_components/labels.ts` | `csvScopeNote` 动态 `{count}` 兜底 |
| `locales/*.json`（10 个） | `csvScopeNote` 动态 `{count}` 各 1 处 |
| `app/api/blockchain/export/route.ts` | 导出与屏幕同一累计口径 + 同一切片 |
| `app/[locale]/explorer/result/_components/TxTable.tsx` | `min-w` 880→840；时间列可换行；精度说明换行 |
| `app/[locale]/(home)/page.tsx` | 入口卡片标题 `truncate`→`break-words`（3 处） |
| `components/FloatingAd.tsx` | 两行栅格、白底缩略图、两行标题/赞助行、更亮条底 + 描边/阴影 |
| `app/globals.css` | `--jb8-floating-bar-h` 109px/66px；`.floating-ad-grid` 栅格 |
| `tests/chains.test.ts` | `getBlock` 1 次 RPC / 回退计数 2 个 mock 测试 |
| `tests/p2-f-filter-export.test.ts` | `sliceDisplayedTxs` + 十语言 `csvScopeNote` 测试；旧测试名去“10 笔” |
| `tests/p2-e-h5.test.ts` | `min-w-[840px]`、页脚无“/ N”、精度说明换行、`--jb8-floating-bar-h` 新值 |
| `tests/ad-a-floating-bar.test.ts` | `--jb8-floating-bar-h` 新值断言 + 文件头注释 |

## Staging 重推后复验清单（云端浏览器实拍）

1. 浏览器首页最新区块列表：冷/热两种状态下 6 条区块链接均渲染，无失败态。
2. 地址结果页 1919px 有广告栏：表格无横向滚动条；页脚“第 1 页”无“/ N”；
   CSV 说明数 = 显示行数；实际下载 CSV 行数与文案一致（第 1 页 25 笔）。
3. Token 转账多、含精度缺失行的地址页：表宽无滚动条。
4. /en 首页 1919px 与 390px：三张入口卡片标题完整无截断（重点 ja/ar/ru）。
5. 真机 390px 浮动广告条：缩略图可认、标题/赞助行完整、条与页底区分、× 与
   chevron 可用；关闭记忆与弹窗互斥不变。
