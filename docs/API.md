# JB8.ai API 文档（整改后，2026-11-25）

- 基础地址：`https://jb8-ai.tronglanh39.workers.dev`
- 统一信封：成功 `{ok:true, data}`；失败 `{ok:false, error:{code, message}}`。公开追踪接口（广告曝光/点击）沿用旧信封 `{ok, counted, deduped}`，见下。
- 管理员接口一律需要登录（HttpOnly 会话 Cookie `jb8_admin_session`）；未登录 401，无权 403，数据库未接通 503。
- 列表接口通用参数：`?q=` 搜索、`?page=`（默认 1）、`?limit=`（默认 20，最大 100），返回 `{items, total, page, limit, pages}`。

## 公开接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查：`{ok, chains:5, platforms:31, locales:9}` |
| GET | `/api/content?type=platforms\|fun_sites\|communities\|articles\|ad_slots&locale=&category=` | 前台内容（D1 驱动，`source:"d1"`；无 D1 时回退静态种子并标注） |
| GET | `/api/blockchain?chain=btc\|eth\|tron\|bsc\|solana&query=&type=` | 五链查询；`type` 自动识别地址/交易/区块/Token；响应含 `source`、`fetchedAt`、`notes` |
| GET | `/api/blockchain/chains` | 每链 RPC 端点（尝试顺序）、状态、配置来源、Key 是否配置（仅布尔值） |
| GET | `/api/ads/serve?slot=A–E&locale=&device=` | 当前有效广告；无有效广告返回 `{ok:true, ad:null}` |
| POST | `/api/ads/impression` `{slot, campaignId?}` | 曝光记录（去重：同活动 + IP 哈希 + 当天）；返回 `{ok, counted, deduped, recorded}` |
| POST | `/api/ads/click` `{slot, campaignId?}` | 点击记录（去重：同活动 + IP 哈希 + 当小时）；返回 `{ok, counted, targetUrl}` |
| GET | `/api/affiliate/click?slug=&source=&medium=&campaign=` | 307 跳转到推广链接，生成 `click_id=jb8_…` 并记录点击；响应头 `x-jb8-affiliate-recorded: d1\|memory` |
| POST | `/api/affiliate/postback` `{click_id, event_type: register\|conversion, amount?, currency?}` | 合作方回传；按 click_id 去重；签名仅当 `AFFILIATE_POSTBACK_SECRET` 已配置时校验，否则 `signature_verified:false` |
| POST | `/api/sites/submit` `{title, url, description?, category?, submitter?}` | 趣站投稿，写入 D1（status=pending）；须后台审核通过才展示 |
| GET/POST | `/api/auth/google`、`/api/auth/telegram` 及其 `/callback` | 真实 OAuth 回调代码；未配置密钥时返回 400 并提示未配置 |

## 管理员接口（/api/admin/*，均需登录）

| 路径 | 权限 | 说明 |
|---|---|---|
| `auth/login` POST、`auth/logout` POST、`auth/me` GET | — | 登录/登出/当前用户 |
| `setup` GET/POST | 仅无管理员时 | GET 返回 `{setupNeeded}`；POST 创建首个 super_admin（密码 ≥8 位含字母数字），之后 403 |
| `dashboard` GET | dashboard | 真实 D1 计数 + 审计最新 10 条 |
| `platforms` GET/POST、`platforms/[id]` GET/PATCH/DELETE、`platforms/[id]/restore` POST、`platforms/batch` POST | platforms | 平台 CRUD、软删除/恢复、批量启用/停用/归档；排序冲突自动顺移 |
| `platform-categories` GET/POST、`platform-categories/[slug]` PATCH/DELETE | platforms | 分类管理；分类下有平台时删除 409 |
| `fun-sites` GET/POST、`fun-sites/[id]` GET/PATCH/DELETE、`fun-sites/[id]/review` POST、`fun-sites/[id]/restore` POST、`fun-sites/reports` GET、`fun-sites/reports/[id]` PATCH | fun_sites | 趣站 CRUD、审核（approve/reject/changes_requested，驳回须填意见）、举报处理 |
| `ads/slots`、`ads/creatives`、`ads/campaigns`（各含 `[id]`） | ads | 广告位/素材/活动 CRUD；素材未 approved 时设 active 400；被引用广告位删除 409 |
| `ads/report?from&to&slot&campaign&format=csv` | ads | 曝光/点击/独立用户/CTR 聚合 + CSV |
| `affiliate/report?from&to&platform&source&format=csv` | affiliate | 点击/注册/转化/佣金状态聚合 + CSV |
| `affiliate-events` GET | affiliate | Affiliate 事件只读列表 |
| `communities` GET、`communities/[slug]` PATCH | communities | 社区入口；启用前须配链接否则 400 |
| `articles` GET/POST、`articles/[id]`、`articles/[id]/restore`、`articles/batch` | articles | 资讯/公告 CRUD、批量发布/归档/转草稿 |
| `users?kind=admin\|user` GET、`users/[id]` PATCH/DELETE | super_admin（admin） | 管理员账号管理；禁删自己、禁删最后一名 super_admin |
| `audit?q=&entity=&actor=` GET | audit:read | 审计日志只读，可展开修改前后值 |
| `settings` GET/PUT | settings | `system_settings` 键值读写 |
| `chains` GET、`chains/[chain]` PATCH | chains | 五链配置（RPC 地址、状态、超时、缓存）+ 查询日志 |
| `translate` GET/POST、`translate/[id]/retry` POST | translations | 翻译任务（MyMemory，见 `docs/TRANSLATION.md`） |
| `translations` GET | translations | 翻译任务 + 术语表（只读） |

## 角色与权限

- `super_admin`：全部。`operator`：平台/趣站/广告/社区/资讯/翻译/链/设置/总览。`ad_operator`：广告/Affiliate/总览。`editor`：趣站/资讯/翻译/总览。`analyst`：只读总览。
- 密码：PBKDF2-SHA256，100000 次迭代（Cloudflare Workers WebCrypto 上限），随机 16 字节盐；会话 Token 只存 SHA-256 哈希，Cookie HttpOnly，7 天过期。

## 限流与错误

- 链查询：每链 8 秒超时、多 RPC 逐个尝试、30 秒内存缓存；上游失败返回 502（不返回模拟数据）。
- 翻译：MyMemory 匿名额度约 5000 字符/天，超限返回 502 且任务记 failed，可重试。
- 错误码：`UNAUTHENTICATED` 401、`FORBIDDEN` 403、`VALIDATION` 400、`NOT_FOUND` 404、`DB_UNAVAILABLE` 503、`TRANSLATE_FAILED` 502。
