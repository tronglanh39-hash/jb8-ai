# JB8.ai 整改未完成事项清单（2026-11-25，诚实标注）

状态定义：已完成 / 测试中 / 未实现。未实现项不得当作已完成。

## 测试中

| 项 | 状态 | 说明与下一步 |
|---|---|---|
| MyMemory 成功翻译 | 测试中 | 2026-11-25 测试时当日匿名额度已用完（HTTP 403/429），失败路径已验证（任务记 failed、可重试）；成功翻译与术语保护还原需额度恢复后重测一次。如需稳定额度，用户提供 MyMemory API Key 或改用其他翻译服务 |
| 翻译人工校对流程 | 测试中 | 任务表、缓存、重试、已 reviewed 不覆盖均已实现；未做真实人工校对端到端（需额度恢复后走一遍） |
| TRON 备用节点 api.tronscan.org | 测试中 | 已接入为第二候选，未单独验证其 `/v1/*` 兼容性；主节点 TronGrid 线上实测正常 |
| 广告素材上传（图片文件） | 测试中 | 素材元数据 CRUD 已实现；R2 未启用（Cloudflare 返回 403 需在 Dashboard 开通），图片当前以 URL / data URL（≤2MB）方式保存，未做 R2 存储与缩略图生成 |
| H5 真机测试 | 测试中 | Playwright iPhone/Android 仿真 14/14 通过；未在真实 iPhone/Android/平板上人工复测 |

## 未实现（需要用户提供密钥/账号或开通服务）

| 项 | 需要用户提供什么 | 现状 |
|---|---|---|
| Google OAuth 真实登录 | Google Cloud OAuth 客户端 ID 与 Secret | 回调代码已实现；未配置时入口返回 400 并明确提示未配置，不假装登录成功 |
| Telegram 登录 | Telegram Bot Token 与 Bot ID | 同上 |
| Etherscan API Key | Etherscan API Key | 未配置时 ETH 地址交易列表为 `notSupported: ['tx-list']`，余额查询正常 |
| BscScan API Key | BscScan API Key | 同上（BSC） |
| Solana 专用 RPC Key | Helius / Alchemy 等 Solana RPC Key（可选） | 当前用免费公开 RPC（publicnode 首选）线上已通；高并发/高可用需专用 Key |
| Affiliate 回传签名密钥 | `AFFILIATE_POSTBACK_SECRET` | 未配置时回传照常记录但标注 `signature_verified:false`，不校验签名 |
| 广告账单/结算 | 真实广告主结算数据 | 无真实账单数据，未做账单模块；曝光/点击统计真实 |
| R2 对象存储 | 在 Cloudflare Dashboard 开通 R2 | 未启用；素材暂用 URL/data URL |
| MFA（管理员双重验证） | 无 | 未实现；密码策略 + 会话过期 + 登录速率限制已实现（速率限制见 `docs/API.md`） |
| 端到端 / 压力 / 安全渗透测试 | 无 | 只有 Vitest 自动化测试（39/39）与线上真实验证；未做 E2E、压力、渗透测试 |

## 已知限制（非未实现，但用户应知）

- D1 免费额度：D1 免费计划有读写行数与存储上限，当前用量极低；规模化后需关注 Cloudflare 账单页。
- MyMemory 免费翻译：匿名约 5000 字符/天（共享出口 IP 额度），质量有限，不可用于大批量生产翻译；见 `docs/TRANSLATION.md`。
- 广告曝光统计口径：曝光按接口调用去重（同广告活动 + IP 哈希 + 当天），未做可视区域（IntersectionObserver）判定；点击按小时去重。
- 语言包：ar 语言包为本次人工翻译，未经母语者校对；动态内容翻译依赖 MyMemory（见上）。
- 旧 Supabase 方案已废弃：`database/schema.sql`、`database/RLS.md` 为旧 Supabase 设计，仅作参考；生产数据库为 D1（`database/d1-schema.sql`）。
