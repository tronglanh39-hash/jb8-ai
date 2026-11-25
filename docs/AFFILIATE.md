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
- 每次点击生成唯一的 `clickId`（`crypto.randomUUID()`），记录到内存（接 Supabase 后写入 `click_events` 表）。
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
- 回传方式由各合作方约定（如回传接口、定期报表）；回传数据以 `click_id` 与点击记录关联。
- 未回传前，转化与佣金一律显示为“—”，不估算、不补填。

## 禁止伪造声明

- **不把点击量伪装成转化，不伪造佣金收入。**
- 后台总览页与 Affiliate 页的佣金在真实回传接入前显示为“—”，并标注“仅合作方回传时记录”。
- 推广链接占位说明：`app/api/affiliate/click/route.ts` 中的 `AFFILIATE_URLS` 目前为各平台官方首页占位链接；真实推广链接须由用户与各平台合作确认后替换，未配置真实推广链接的平台不得对外宣称已开通 Affiliate。
