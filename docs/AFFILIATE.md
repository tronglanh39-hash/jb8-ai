# Affiliate 合作说明（AFFILIATE）

依据：需求书第 9 节（Affiliate 合作系统）、第 12 节（后台 Affiliate）、第 14 节（`platform_links`、`click_events` 表）。

## 链接结构

每个平台支持五类链接（存在 `platform_links` 表中，按类型与适用范围区分）：

| 链接类型 | 说明 |
| -------- | ---- |
| 官方链接 | 平台官方网站，不带推广参数 |
| 主推广链接 | 默认推广链接，全站通用 |
| 渠道链接 | 按渠道区分的推广链接（如 Telegram、TikTok、X、YouTube） |
| 地区 / 语言专属链接 | 按国家地区 / 语言定向的推广链接 |
| 活动链接 | 限时活动专用推广链接 |

后台管理见 `/admin/affiliate`。

## UTM + click_id

点击跳转接口：`GET /api/affiliate/click?slug=<平台 slug>&source=<来源>`。

- 校验 `slug` 在 31 家平台列表内，无效返回 400；平台尚未配置推广链接时返回 503。
- 每次点击生成唯一的 `clickId`，写入 D1 `affiliate_events`
  （`event_type='click'`，`status='pending'`）；无 D1 绑定时只生成
  `click_id` 不入库（响应头 `x-jb8-affiliate-recorded: memory`），
  写库失败也不阻塞跳转（响应头 `x-jb8-affiliate-recorded: failed`）。
- **click_id 生成规则**：`` `jb8_<Date.now().toString(36)>_<8 位随机 base36>` ``
  （`lib/affiliate.ts` 的 `generateClickId()`，如 `jb8_mwvri14c_8b3060b8`），
  D1 层 `click_id` UNIQUE，极小概率冲突时重新生成一次。
- 推广链接优先用 D1 `platforms.affiliate_url`（后台配置的真实推广链接），
  未配置时回落官方首页占位链接。
- 跳转目标为平台推广链接，并附加参数：

```text
?utm_source=<source>&utm_medium=affiliate&utm_campaign=jb8&click_id=<clickId>
```

示例：`GET /api/affiliate/click?slug=binance&source=telegram` → 跳转到 Binance 推广链接并带上 `utm_source=telegram&utm_medium=affiliate&utm_campaign=jb8&click_id=…`。

来源渠道包括 Telegram、TikTok、X、YouTube、自然搜索等，以 `source` 参数区分。

## 统计口径

- **点击**：经 `/api/affiliate/click` 跳转的真实点击，按来源、国家地区、设备、平台统计，来自 `click_events` 表。
- **注册 / 充值 / 佣金**：不由点击量推导，见下节。
- 点击量与转化分开统计、分别展示，不得混为一列。

## 转化回传（仅合作方提供时记录）

- 真实注册 / 充值 / 佣金**仅在合作方回传或提供报表时记录**。
- 回传接口：`POST /api/affiliate/postback`，Body
  `{ click_id, event_type: "register" | "conversion", amount?, currency?, note?, sig? }`，
  签名也可放请求头 `x-affiliate-signature`。
- 按 `click_id` 找到原点击行并推进状态（`click → register → conversion`，
  `affiliate_events.click_id` UNIQUE，一行对应一次点击）；同一事件重复
  回传去重，不重复计；`click_id` 不存在时返回 404，不凭空建转化；
  已是 `conversion` 时不再降级为 `register`。
- 签名校验：**仅当服务端配置了 `AFFILIATE_POSTBACK_SECRET` 时执行**。
  签名算法为 `HMAC-SHA256(secret, `click_id|event_type|amount|currency`)`
  （十六进制小写）；校验失败返回 401，不记录。**未配置密钥时不校验签名**，
  记录 `status='pending'`，并在响应（`signature_verified: false`、
  `signature_note: "未校验签名，待配置密钥"`）与本文档中明确标注。
  签名校验通过时记 `status='confirmed'`。点击绝不被当作注册/收入。

## 报表接口（2026-11-25 整改）

- `GET /api/affiliate/report?from=&to=&platform=&source=&format=csv`
  （管理员，权限 `affiliate`）：按平台 / 来源 / 日期聚合点击、注册、
  转化与各佣金状态（`pending` / `confirmed` / `settled` / `rejected`）；
  点击 = 该组全部行数，注册 = `event_type` 为 `register` 或 `conversion`
  的行数，转化 = `event_type` 为 `conversion` 的行数；转化金额仅对
  `conversion` 行的数值 `amount` 求和。`format=csv` 导出 CSV。
- 环境变量：`AFFILIATE_POSTBACK_SECRET`（服务端专用，绝不进前端与仓库；
  未配置时回传不校验签名，见上节）。

## 禁止伪造声明

- **不把点击量伪装成转化，不伪造佣金收入。**
- 后台总览页与 Affiliate 页的佣金在真实回传接入前显示为“—”，并标注“仅合作方回传时记录”。
- 推广链接占位说明：`app/api/affiliate/click/route.ts` 中的 `AFFILIATE_URLS` 目前为各平台官方首页占位链接；真实推广链接须由用户与各平台合作确认后替换，未配置真实推广链接的平台不得对外宣称已开通 Affiliate。
