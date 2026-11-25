# 广告系统说明（ADS）

依据：需求书第 8 节（广告管理与商业投放）、第 12 节（后台广告系统）、第 14 节（`ad_slots`、`advertisers`、`ad_campaigns`、`ad_creatives`、`ad_impressions`、`ad_clicks`、`ad_billing_records` 表）。

## 广告位 A–E

| 广告位 | 页面位置 | 尺寸 |
| ------ | -------- | ---- |
| A | 浏览器地址详情页右侧；交易、Token、区块详情页可独立配置 | 300x250、300x600 |
| B | 首页 Banner、精选合作广告 | 970x250、728x90 |
| C | CEX、Chain DEX、Crypto Casino 分类页 | 728x90、970x250 |
| D | 平台详情、趣站详情、资讯详情页 | 300x250、336x280 |
| E | 手机端独立广告卡片 / 内容间广告，独立尺寸和位置 | 320x100、300x250 |

广告位定义见 `lib/ads.ts` 的 `AD_SLOTS`；后台管理见 `/admin/ads`。

布局要求（需求书第 8 节）：以 Etherscan 钱包地址详情右侧广告区为参考；广告不能遮挡余额、地址或交易内容；无广告时隐藏容器，不留空白。

## 广告形式

- 图片、文字、Banner、原生广告。
- **HTML 广告必须经过安全审核并隔离运行**（沙箱 / iframe 隔离，禁止直接注入可执行脚本到主页面）。
- 所有广告必须标记 **Sponsored / 广告**，不得伪装成平台内容或链上数据。

## 收费方式

| 方式 | 计费口径 |
| ---- | -------- |
| 固定 | 广告位按天 / 周 / 月收费 |
| CPM | 按有效曝光计费（每千次有效曝光） |
| CPC | 按有效点击计费（每次有效点击） |

广告收入与 Affiliate 佣金分别统计。账单记录在 `ad_billing_records` 表；后台「账单记录」子表格在真实账单接入前显示为演示占位，不伪造收入。

## 审核

- 广告上线前须经后台审核：广告主资质、素材内容、目标链接、定向范围。
- 博彩类广告须遵守目标地区法律、年龄要求和广告平台政策；不合规的广告不予上线。
- 审核状态：`draft`（草稿）→ `pending_review`（待审核）→ `active`（投放中）→ `paused`（暂停）/ `expired`（到期自动下线）。
- 排期支持开始 / 结束时间、暂停、到期自动下线（`isAdActive()` 按状态与时间判断，见 `lib/ads.ts`）。

## 统计字段

曝光、有效点击、CTR、地区、设备、语言、广告位、广告主、活动、收入。

- 数据链路：`POST /api/ads/impression` → D1 `ad_events`
  （`event_type='impression'`）；`POST /api/ads/click` → D1 `ad_events`
  （`event_type='click'`）。无 D1 绑定时回落服务端内存统计
  （`recorded: "memory"`），并在响应中明确标注。
- **CTR = 有效点击 / 有效曝光**，仅由真实记录算出；无曝光时 CTR 为空，不展示、不伪造。
- 统计口径以「有效」为准：无效曝光 / 无效点击先识别、后剔除，再计入统计与计费。

## 投放接口（2026-11-25 整改，D1 真实投放）

- `GET /api/ads/serve?slot=B&locale=zh-CN&device=desktop`（公开）：返回当前
  有效广告一条（campaign `status='active'`、时间窗内、device/locale 匹配、
  创意 `approved`、未超 `max_impressions` / `max_clicks`，按 `priority` DESC、
  `weight` DESC 排序）；无有效广告返回 `{ ok:true, ad:null }`，前端隐藏
  容器，不留空白占位。无 D1 时回落内置演示广告（`demo: true`，非真实投放）。
- `POST /api/ads/impression`：Body `{ slot, campaignId?, adId?, locale?, device? }`。
  只传 `slot` 时按该广告位当前投放的广告记（兼容旧前端 `AdSlot.tsx`）；
  无有效广告时返回 `counted:false`，不记脏数据。
- `POST /api/ads/click`：同上，记录后返回 `targetUrl` 由前端跳转；无有效
  广告时返回 404。
- 去重（`ad_events.dedupe_key` 唯一，重复 `INSERT OR IGNORE` 不计两次）：
  曝光 `impression:{campaign}:{IP 的 SHA-256}:{YYYY-MM-DD}`（同一 IP 当天
  只计一次）；点击 `click:{campaign}:{IP 的 SHA-256}:{YYYY-MM-DD-HH}`
  （同一 IP 一小时内只计一次）。IP 只存 SHA-256，不存原文。

## 报表接口（2026-11-25 整改）

- `GET /api/ads/report?from=&to=&slot=&campaign=&format=csv`（管理员，
  权限 `ads`）：按活动 / 广告位 / 日期聚合曝光、点击、独立用户
  （`COUNT DISTINCT ip_hash`）、CTR；`format=csv` 导出 CSV
  （含 TOTAL 合计行）。无 D1 时回落内存统计（`recordedFrom: "memory"`，
  独立用户为 0）。

## CSV 导出

- 入口：后台 `/admin/ads` 的统计子表格（接 Supabase 后提供导出按钮）。
- 导出内容：按广告位 / 广告主 / 活动 / 日期汇总的曝光、有效点击、CTR、收入。
- 导出文件须标注导出时间与统计口径，仅供对账使用。

## 无效点击识别思路

- 同一 IP / 设备在短时间内的重复点击只计一次有效点击。
- 识别机器人特征（异常 User-Agent、无鼠标 / 触摸行为轨迹、请求频率异常）。
- 同一 `click_id` / 会话的重复上报去重。
- 疑似无效点击先标记、不计入计费，人工复核后再决定是否剔除；识别规则与剔除记录保留在后台备查。

## 无广告隐藏

- 某广告位当前无可投放广告（无 active 且在期内的广告）时，前端隐藏该广告容器，不留空白占位。
- 参考实现：`getActiveAdsForSlot(slot)` 返回空数组时不渲染广告位（见 `lib/ads.ts`）。
