# 链接兜底核查清单（2026-11-28，链接兜底组）

用户决定（2026-11-28 01:55）：真实 Affiliate 链接到位之前，全站所有平台/站点的对外链接一律用官方网址。链接由用户后续自行添加；本组只做“先用官方”的兜底，不编造任何 URL，不删任何链接。

核查时间：2026-11-28 02:00（CST），线上 D1 `jb8-ai` 实查（`scripts/d1-exec.py --command`，只读查询）。在营口径：`active = 1 AND deleted_at IS NULL`，共 **52** 家（Web3 44 + Fun Web 8）。下线 4 家（GMGN、Brazzers、JavDB、OnlyFans）不在处理范围。

## 1. 审计结论（摘要）

- **official_url：52/52 齐全**，且逐家与已核验文档比对一致（见 §2 表）。**无需补填**，留空清单为空（§4）。
- **affiliate_url：0 条真实链接。**44 家 Web3 全为占位链接——官方域名 + `?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-<slug>`，不带任何合作方归因参数（与 `lib/data/platforms.ts` 原注释一致，点击不产生佣金）；8 家 Fun Web 为空。占位一律按缺失处理。
- **翻译表**：`platform_translations` 无任何 `affiliate_url` / `official_url` 非空覆盖行（467 行全查），点击路由与内容层只读主表即可。
- **ESLive**：`official_url = https://yeslive.st/vip/` 由用户直接入库，本组**未动其任何字段**；`affiliate_url` 本来就是空。迁移文件无任何针对 eslive 的 UPDATE 语句。

## 2. 逐家核查表（线上 D1 实查值）

| slug | 分类 | official_url（线上 D1） | affiliate_url 状态 | 核验来源 |
|---|---|---|---|---|
| bc-game | casino | https://bc.game | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| betfury | casino | https://betfury.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| betpanda | casino | https://betpanda.io | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| bk8 | casino | https://www.bk8.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md（bk8.com 已核验；bk8.io 为镜像，见未决事项） |
| cloudbet | casino | https://www.cloudbet.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| dexsport | casino | https://dexsport.io | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| duelbits | casino | https://duelbits.io | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| fortunejack | casino | https://fortunejack.com | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| gamdom | casino | https://gamdom.com | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| rainbet | casino | https://rainbet.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| rollbit | casino | https://rollbit.com | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| roobet | casino | https://roobet.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| shuffle | casino | https://shuffle.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| sportsbet | casino | https://sportsbet.io | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| stake | casino | https://stake.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| thrill | casino | https://thrill.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| binance | cex | https://www.binance.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| bingx | cex | https://www.bingx.com | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| bitget | cex | https://www.bitget.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| bybit | cex | https://www.bybit.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| coinbase | cex | https://www.coinbase.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| coinex | cex | https://www.coinex.com | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| cwallet | cex | https://cwallet.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| gate-io | cex | https://www.gate.io | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| htx | cex | https://www.htx.com | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| kraken | cex | https://www.kraken.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| kucoin | cex | https://www.kucoin.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| mexc | cex | https://www.mexc.com | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| okx | cex | https://www.okx.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| phemex | cex | https://www.phemex.com | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| upbit | cex | https://upbit.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| 1inch | dex | https://1inch.io | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| aster | dex | https://www.asterdex.com | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| dydx | dex | https://dydx.trade | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| gmx | dex | https://gmx.io | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| hyperliquid | dex | https://hyperliquid.xyz | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| imtoken | dex | https://token.im | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| jupiter | dex | https://jup.ag | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| lighter | dex | https://lighter.xyz | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| metamask | dex | https://metamask.io | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| pancakeswap | dex | https://pancake.xyz | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| paradex | dex | https://paradex.trade | 占位（官方域名 + jb8 UTM） | EXPANSION_CANDIDATES_20261127.md |
| tokenpocket | dex | https://www.tokenpocket.pro | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| uniswap | dex | https://uniswap.org | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |
| eslive | fun-web | https://yeslive.st/vip/ | 空（缺失） | 用户 2026-11-28 01:55 直接入库（不动） |
| missav | fun-web | https://missav.ws | 空（缺失） | FUN_WEB_RESEARCH_20261127.md |
| nordvpn | fun-web | https://nordvpn.com | 空（缺失） | FUN_WEB_VPN_RESEARCH_20261127.md |
| pornhub | fun-web | https://www.pornhub.com | 空（缺失） | FUN_WEB_RESEARCH_20261127.md |
| surfshark | fun-web | https://surfshark.com | 空（缺失） | FUN_WEB_VPN_RESEARCH_20261127.md |
| xhamster | fun-web | https://www.xhamster.com | 空（缺失） | FUN_WEB_RESEARCH_20261127.md |
| xnxx | fun-web | https://www.xnxx.com | 空（缺失） | FUN_WEB_RESEARCH_20261127.md |
| xvideos | fun-web | https://www.xvideos.com | 空（缺失） | FUN_WEB_RESEARCH_20261127.md |

注：BK8 的 official_url 线上为 `https://www.bk8.com`（TRADEMARK.md 已核验，bk8.io 记为镜像）；用户 2026-11-27 决定“国际站以 BK8.io 为准”。本组未擅自改动，见 §6 未决事项。

## 3. 占位清单（affiliate_url 按缺失处理，共 44 家）

判定标准见 `lib/link-fallback.ts`：与 official_url 同源同路径、去掉 jb8 占位 UTM（`utm_source=jb8` / `utm_medium=affiliate` / `utm_campaign=platform-*`）与 `click_id` 后无剩余参数，即为占位。

CEX（15）：binance、okx、bybit、coinbase、kraken、upbit、bitget、kucoin、gate-io、cwallet、mexc、htx、bingx、coinex、phemex。
DEX（13）：1inch、pancakeswap、gmx、uniswap、hyperliquid、tokenpocket、imtoken、metamask、aster、dydx、jupiter、lighter、paradex。
Casino（16）：bc-game、stake、shuffle、thrill、bk8、betfury、betpanda、rainbet、cloudbet、dexsport、roobet、duelbits、rollbit、gamdom、sportsbet、fortunejack。

另有 8 家 Fun Web 的 affiliate_url 为空（missav、pornhub、xvideos、xnxx、xhamster、eslive、nordvpn、surfshark），同样按缺失处理，走官方直达。

## 4. 补填清单与留空清单

- **official_url 补填：无。**52 家在营站点全部已有已核验的官方网址，无缺失可补。迁移文件 `database/migration-023-link-fallback.sql` 的 (A) 节因此无 UPDATE。
- **留空的 official_url：无。**没有任何一家在营站点缺官方网址，故无“核实不到留空”的情况。
- **affiliate_url 清理（迁移文件 (B) 节，44 条精确匹配 UPDATE，幂等）：**将上述 44 家占位值置空；WHERE 子句用占位完整值精确匹配，真实链接不可能命中。ESLive、Fun Web、下线站点均无语句。

## 5. 改动文件清单

| 文件 | 改动 |
|---|---|
| `lib/link-fallback.ts`（新增） | 占位判定 `isPlaceholderAffiliateUrl` / `isRealAffiliateUrl`、归一化 `normalizeAffiliateUrl`、解析 `resolveOutboundLink`（affiliate / official / none） |
| `app/api/affiliate/click/route.ts` | 读 D1 的 `affiliate_url + official_url`；真实 Affiliate 沿用旧行为（记 `affiliate_events`、附加 UTM + click_id、307）；无真实链接时 307 到 official_url，不附加 UTM / click_id，不写 `affiliate_events`，响应头 `x-jb8-link-kind: official`；两者皆无 503 `OUTBOUND_URL_UNAVAILABLE`；硬编码表由 `AFFILIATE_URLS` 改为 `OFFICIAL_URLS`（仅 D1 不可用时作官方兜底）；GMGN 仍不在白名单（400） |
| `lib/content.ts` | `ContentPlatform` 新增 `hasAffiliate`；`mapPlatformRow` / `staticPlatforms` 中占位 affiliate 归一化为空，前台不再渲染占位链接 |
| `app/api/content/route.ts` | 静态回退分支同样归一化 `affiliate_url` |
| `app/[locale]/platform/[slug]/page.tsx` | 主按钮：有真实 Affiliate 走推广跳转（sponsored），否则直接链官方网址（不标 sponsored）；两者皆无不渲染出站按钮；奖励 CTA 的 sponsored 标记与 `affiliate` 属性同样按 `hasAffiliate` 区分；免责文案按有无 Affiliate 区分（`platform.affiliateNote` / 新增 `platform.officialNote` / 无链接时 `platform.noOutboundLink`） |
| `locales/*.json`（9 语言） | 新增 `platform.officialNote`、`platform.noOutboundLink` |
| `lib/data/platforms.ts` | 删除占位 `affiliateUrl()` 生成函数与 44 行占位值；注释改为“真实链接到位之前一律留空” |
| `database/seed.sql` | 44 处占位 affiliate_url 改为空字符串 |
| `database/seed-expansion-candidates-20261127.sql` | 14 处占位 affiliate_url 改为空字符串，注释同步 |
| `database/migration-023-link-fallback.sql`（新增，未应用） | (A) official_url 无需补填；(A-附) BK8 可选修正已注释（默认不执行）；(B) 44 条清除占位 affiliate_url 的精确匹配 UPDATE |
| `tests/link-fallback.test.ts`（新增） | 见 §7 |
| `tests/gmgn-removal.test.ts`（夹具 1 行） | 旧库夹具中 aster 的 `official_url` 由 `https://example.com/aster` 改为真实官网 `https://www.asterdex.com`：兜底后 official_url 是真实跳转目的地，断言平台须用真实值；其余 30 行 example.com 占位值保留（从未被点击断言读到）。另：路由对 D1 已配置的 official_url 以库为准、不二次核验域名（线上 52 家均为真实官网），`lib/link-fallback.ts` 内有注释说明 |
| `docs/LINK_FALLBACK_20261128.md`（本文件） | 核查清单 |

未改动：返佣文案（另一组）、真实 Affiliate 链接（线上本就不存在）、ESLive 任何字段、任何链接的删除（只做兜底与补填）、广告点击路径（`/api/ads/click`，与平台链接无关）、Fun Web 详情页直链逻辑（本来就直接链官方网址）。

## 6. 行为说明（兜底后）

- 详情页“前往平台”：44 家 Web3 + 8 家 Fun Web 全部可点（有官方网址）；点击落到官方网址，不带 jb8 UTM，不带 click_id，不标 sponsored，不进 Affiliate 统计。普通出站点击仍由前台 `TrackOutbound` 经 `POST /api/track/click`（`type: outbound`）记入 `platform_clicks`，与 `affiliate_events` 分开。
- 真实 Affiliate 链接一旦由用户在后台填入：判定为真实（不同源/不同路径，或带 ref / invite / code 等归因参数），自动恢复旧行为（307 + click_id + UTM + `affiliate_events` 统计 + sponsored 标记），无需改代码。
- 无任何链接的平台：详情页不渲染出站按钮，显示本地化提示“暂无可用的官方链接。”（当前 52 家均有官方网址，此分支为防御性诚实显示）。
- D1 不可用时：点击路由回落到代码内已核验的官方首页表（官方兜底），内容层回落静态种子（affiliate 已清空，同样兜底官方）。

## 7. 测试

`tests/link-fallback.test.ts`（vitest + node:sqlite 内存 D1 替身）：

- 判定单元测试：空 / `#` / example 域名 / jb8 UTM 占位 / 与官方网址完全相同 → 占位；带 `ref` 参数 / 不同合作方域名 / 不同推广路径 → 真实；`resolveOutboundLink` 三态。
- 点击路由实测：占位平台点击 307 到官方网址（无 UTM、无 click_id），`affiliate_events` 0 行，响应头 `x-jb8-link-kind: official`；真实链接平台点击 307 到推广链接（带 UTM + click_id），`affiliate_events` 1 行，`x-jb8-link-kind: affiliate`；双无链接 503；非法 slug 400。
- 内容层实测：D1 行含占位 affiliate 时 `getPlatform` 返回 `affiliateUrl === ""` 且 `hasAffiliate === false`；真实链接行原样返回且 `hasAffiliate === true`；ESLive `officialUrl` 仍为 `https://yeslive.st/vip/`。
- 种子/迁移静态断言：`lib/data/platforms.ts`、`database/seed.sql`、`database/seed-expansion-candidates-20261127.sql`、`app/api/affiliate/click/route.ts` 不再含 `utm_source=jb8` 占位链接；迁移文件无针对 eslive 的 UPDATE 语句；迁移文件 44 条 UPDATE 在内存 D1 上执行后占位清零且 ESLive 不变。

## 8. 未决事项（需用户 / 集成组确认，本组未擅自处理）

1. **BK8 官方站：`https://www.bk8.com` 还是 `https://bk8.io`？**线上现值为 www.bk8.com（TRADEMARK.md 已核验；bk8.io 记为镜像，“正式上线前以合作方确认为准”）；用户 2026-11-27 决定“国际站以 BK8.io 为准”，扩容复核亦写 “BK8 (BK8.io) re-verified”。迁移文件 (A-附) 节已给出注释掉的可选 UPDATE，默认不执行；确认后由集成组取消注释或删除该节。
   **已解决（集成组 2026-11-28）：**迁移 023 的 BK8 UPDATE 已取消注释并应用到线上 D1，official_url 现为 `https://bk8.io`；点击路由静态兜底表同步改为 bk8.io。
2. **迁移文件未应用到线上 D1**（按任务要求，由集成组统一应用）。应用前线上 44 家的 affiliate_url 仍为占位值，但代码兜底已使其行为等同于缺失；应用后 DB 状态与代码一致。应用后请按文件末尾的核对查询验证（占位计数 0、ESLive 不变）。
3. **浏览器实测未做**：本组无 live browser 权限。集成/部署后需在真实浏览器点一遍详情页“前往平台”（占位平台应落到官网、无 sponsored 标记）与奖励 CTA，并确认线上 `/api/affiliate/click?slug=binance` 响应为 307 到 `https://www.binance.com` 且无 click_id。
4. **真实 Affiliate 链接仍为 0 条**：待用户逐家申请获批后在后台填入；填入后自动恢复推广跳转与统计，无需改代码。
5. **集成组变更（2026-11-28）：Fun Web 走点击路由。**本组原设计“Fun Web 不走 `/api/affiliate/click`”（非法 slug 400），与集成线上复验要求“无 Affiliate 的站（如 missav）307 到官方网址”冲突。集成组已将 Fun Web 8 家加入点击路由白名单与静态官方兜底表（URL 与线上 D1 一致），affiliate 均为空故一律 307 到官网、无 UTM、无 click_id、不写 Affiliate 统计；`tests/link-fallback.test.ts` 对应断言已同步改为 eslive/missav 307。详情页本身仍直链官方网址，未改。
