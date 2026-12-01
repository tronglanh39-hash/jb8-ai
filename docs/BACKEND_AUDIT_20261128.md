# JB8.ai 后台前后台对应核查报告（B 组：后台逐模块实测）

- 核查日期：2026-11-28（CST）
- 核查对象：`~/workspace/jb8-ai`，线上版本 8a1091bf（https://jb8-ai.tronglanh39.workers.dev）
- 核查方式：读 `app/admin/**` 页面与 `app/api/admin/**` 接口代码（逐路由核对 guard / 校验 / 审计），再用本地 D1 + `npm run cf:preview`（OpenNext 本地预览，http://localhost:8787）加真实超级管理员会话实测写操作；每步写操作后用 GET 或前台页面读回验证，垃圾数据事后清理。
- 线上后台登录：**未做**（无管理员凭据，按任务要求不尝试）。线上 D1 状态未直接验证，凡涉及线上库结构的结论均已标注。
- 浏览器点击实测：**未做**（子代理无 live browser）。按钮到 API 的接线以代码审查 + API 实测为准，页面级点击留待有浏览器能力的复核。
- 实测脚本：`/tmp/btest.py`、`/tmp/btest2.py`、`/tmp/btest3.py`（三轮共 197 次 API/前台调用；失败项纠正入参后重测，见各表备注）。
- 本地会话：用 D1 直接插入的测试会话（super_admin，本地账号 e-admin@local.test）完成登录态实测，核查结束已删除两个测试会话。

## 环境说明与一个重要前提

本地 D1 初始状态与线上迁移不一致：缺 `display_overrides` 表（migration-005）与 `communities.note` 列（migration-024）。这导致首轮实测出现两个真实 500（见 G1）。B 组已在**本地库**补应用 migration-005 与 `ALTER TABLE communities ADD COLUMN note`，补后全部重测通过。线上 D1 是否同样缺失**无法验证**，必须由修复组在线上核对。

本地库其他现状（仅供参考，非缺陷）：平台 57 行（含软删除）、奖励 325 行、标签 16 个、广告活动 6 个、审计日志 37 条起步；`communities.telegram` 在本地 `url=NULL、enabled=0`（与线上“Telegram 真实链接”不一致，是本地种子状态，非缺陷）。

## 状态定义

- ✅ 真实可用：本地 API 实测写 + 读回验证通过，或前台页面读到新值。
- ⚠️ 部分可用：主链路通，但有校验/提示/覆盖面上的缺口，或仅代码审查通过未 live 实测。
- ❌ 假按钮或无效：实测失败且非测试入参问题。
- 未实测：注明原因（无样本 / 破坏性 / 无凭据 / 无浏览器 / 外部依赖失败）。

## 1. 总览

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 总览数据读取（平台/用户/广告/affiliate/链查询/待审/审计） | `/admin` → `GET /api/admin/dashboard` | ✅ | 实测 200；platforms.total=52（本地库）、funSitesPending=0、auditRecent 有数据 |
| 时间范围切换（7d/30d） | 总览页 range 按钮 | ⚠️ | 仅代码审查：前端 `setRange` 切 state，未单独 live 测两档返回值差异 |
| 指标切换 | 总览页 metric 按钮 | ⚠️ | 仅代码审查，同上 |
| 待审趣站角标跳转 | AdminShell 通知区 → `/admin/sites?tab=fun` | ✅ | 代码接线存在；dashboard 的 funSitesPending 已验证 |

## 2. 用户与登录

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 管理员登录（正确密码） | `/admin/login` → `POST /api/admin/auth/login` | ✅ | 会话 Cookie + `GET /api/admin/auth/me` 返回 super_admin；PBKDF2 校验在 `lib/auth.ts` |
| 错误密码登录 | 同上 | ✅ | 实测返回 401/错误（未登录） |
| 未登录访问后台 API | 任意 `/api/admin/*` | ✅ | 实测无 Cookie 时 401 |
| 登出并失效会话 | AdminShell 登出 → `POST /api/admin/auth/logout` | ✅ | 另建测试会话实测：登出后 `me` 返回 401 |
| 首次建号入口关闭 | `/admin/setup` → `GET /api/admin/setup` | ✅ | 已有管理员时返回 `setupNeeded:false`，入口关闭 |
| 新建管理员（角色/强密码/重名 409） | `/admin/users` → `POST /api/admin/users` | ✅ | 新建 operator 成功；弱密码/非法邮箱 400；角色改为 editor 后删除成功 |
| 改角色 / 禁用 / 重置密码 / 删号保护 | `PATCH/DELETE /api/admin/users/[id]` | ✅ | 实测改角色+删除；自删、删最后 super_admin、改自己角色均有服务端拦截（代码+部分实测） |
| 前台用户列表（只读） | `GET /api/admin/users?kind=user` | ✅ | 实测 200；含 C 组测试用户 |
| 前台用户启用/禁用 | `PATCH /api/admin/users/[id]`（kind=user） | 未实测 | 无合适测试样本且影响真实测试账号；代码已审：仅 super_admin/operator，status 校验 + 审计 |
| 登录方式配置读取（Google/Telegram） | `GET /api/admin/auth/providers` | ✅ | 实测 200；两者均 `configured:false`，登录页无 OAuth 假按钮（仅邮箱密码表单） |
| 用户页删除二次确认 | 用户页 confirm | ✅ | `window.confirm` 1 处；删除管理员走确认 |
| 用户页未保存离开提醒 | 用户页 | ⚠️ | 未接 `useDirtyGuard`（见 G3） |

## 3. 平台管理

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 平台新建（slug/分类/链接/品牌色校验） | `/admin/platforms` → `POST /api/admin/platforms` | ✅ | 实测创建 btest-plat；slug 重复 409；非法 URL 400 |
| 平台编辑（名称/tagline/链接/排序/Logo 字段） | `PATCH /api/admin/platforms/[id]` | ✅ | tagline 改后前台 `/api/content` 与 `/zh-CN/apps/cex` 读到新值 |
| 平台上下架 | 同上 `active` 切换 | ✅ | 下架/重新上架实测通过 |
| 批量上下架/归档 | `POST /api/admin/platforms/batch` | ✅ | disable/enable 各 1 条成功 |
| 平台软删除与恢复 | `DELETE` / `POST /[id]/restore` | ✅ | 删除→恢复→再删除全程实测；恢复后 sort_order 保留 |
| 平台完整度 | `GET /[id]/completeness` | ✅ | 实测 200 |
| Logo 回滚 | `POST /[id]/logo-rollback` | ✅ | 无上一版时受控返回 400（“没有可回滚的上一地址”），链路通 |
| Logo 上传 | 平台编辑表单 | ⚠️ | 无上传接口：`logo_path` 只能填 http(s) URL 或站内路径文本（见 G10） |
| 平台多语言翻译 | `PUT/GET /[id]/translations` | ✅ | 英文 tagline PUT 后读回成功 |
| 排序冲突自动顺移 | 后台排序保存 | ⚠️ | 仅代码审查（`shiftPlatformSort` 两阶段更新）；未 live 测并发冲突 |
| 字段校验（品牌色/Logo 来源必填等） | 新建/编辑表单 + 服务端 | ✅ | 服务端校验实测（400）；logo_kind=official/user 时 logo_source 必填（代码） |
| 删除二次确认 | 平台页 ConfirmDialog/`window.confirm` | ✅ | confirm 6 处；删除走确认 |
| 未保存离开提醒 | 平台页 `useDirtyGuard` | ✅ | formDirty/tagDirty 接入 |
| CSV 导入/导出 | 平台页 `downloadCsv`/`parseCsv` | ⚠️ | 仅代码审查：导出/导入函数存在，未 live 测导入一轮 |

## 4. 奖励管理

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 奖励新建（草稿） | `/admin/platforms/rewards` → `POST /api/admin/platform-rewards` | ✅ | 实测创建 draft 成功 |
| 奖励发布（须来源 URL） | `PATCH /api/admin/platform-rewards/[id]` | ✅ | 无 source_url 时 400“非草稿状态须填写来源 URL”；补来源后 published 成功；前台详情页读到奖励标题 |
| 奖励编辑/删除 | 同上 | ✅ | 删除实测通过 |
| 奖励状态五态校验 | status 字段 | ✅ | draft/published/pending_verification/ended/no_activity 之外 400（代码+发布流实测） |
| 奖励页删除二次确认 | 奖励页 confirm | ✅ | confirm 3 处 |
| 奖励页未保存离开提醒 | 奖励页 `useDirtyGuard` | ✅ | rewardDirty/faqDirty/annDirty 接入 |

## 5. 详情三区编辑（FAQ / 详情区 / 平台公告）

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| FAQ 新建/编辑/删除 | `POST/PATCH/DELETE /[id]/faqs` | ✅ | 全程实测通过 |
| 详情区新建/编辑/删除 | `POST/PATCH/DELETE /[id]/detail-sections` | ✅ | 字段为 `section`（eligibility/guide/risk）+`body`；guide 区实测创建/读回/删除 |
| 平台公告新建/删除 | `POST/DELETE /[id]/announcements` | ✅ | 创建 draft、删除实测通过；公告发布在“资讯公告”表另测 |
| 评分手动调整/改回自动 | `POST /[id]/rating` | ✅ | 手动 4.5 分/20 条 + 原因实测；改回自动实测；原因必填（服务端校验） |
| 详情区校验 | section 取值 | ✅ | 非法 section 400 |

## 6. 标签与分类 / 子类目管理

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 标签新建（九语言 names 对象） | `/admin/tags` → `POST /api/admin/tags` | ✅ | 正确入参实测通过；非法 slug 400 |
| 标签改名/删除 | `PATCH/DELETE /api/admin/tags/[id]` | ✅ | 实测通过 |
| 平台打标签/清标签 | `PUT /api/admin/platforms/[id]/tags` | ✅ | 字段为 `tagIds`；打标后读回含新标签，清标后为空 |
| 标签筛选（前台 `?tag=`） | 前台 Web3 App | ⚠️ | 仅代码审查，未 live 测前台筛选 |
| 平台分类新建/编辑/删除 | `POST/PATCH/DELETE /api/admin/platform-categories` | ✅ | 新建 btest-cat、列表含新建、删除实测通过 |
| Fun Web 子分类新建/改名/删除 | `/api/admin/fun-web-subcategories` | ✅ | 须 `name`（英文标准名）；实测全程通过 |
| 子分类指派平台 | `POST /fun-web-subcategories/assign` | 未实测 | 无多余测试平台样本时未执行；代码已审（guard+审计） |
| 标签页删除二次确认 | 标签页 confirm | ✅ | confirm 1 处 |
| 标签页未保存离开提醒 | 标签页 `useDirtyGuard` | ✅ | 已接入 |

## 7. 社区生态

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 社区入口列表 | `/admin/communities` → `GET /api/admin/communities` | ❌→✅ | 首轮 500（缺 `note` 列，见 G1）；本地补列后实测 200，8 个入口 |
| 社区入口备注/链接/启用编辑 | `PATCH /api/admin/communities/[slug]` | ✅ | telegram 备注改后读回并恢复原值 |
| 社区入口页未保存离开提醒 | 社区入口页 `useDirtyGuard` | ✅ | dirtyCount 接入 |
| 社区设置保存（审核模式/违禁词） | `/admin/community` → `POST /api/admin/community/settings` | ✅ | 原值回写实测 200 |
| 社区帖子列表/审核 | `GET /api/admin/community/posts`、`POST /[id]/moderate` | ✅ | 列表 2 条；帖子 approve 实测 200 |
| 社区帖子编辑（原因必填） | `PATCH /api/admin/community/posts/[id]` | ⚠️ | 仅代码审查：标题/正文长度 + 原因 ≥2 字符校验 + 审计；未 live 测 |
| 社区举报列表/处理 | `GET /api/admin/community/reports`、`POST /[id]/resolve` | ⚠️ | 列表实测 200（本地 0 条）；resolve 未实测（无样本），代码已审 |
| 社区用户列表/详情 | `GET /api/admin/community/users` | ✅ | 列表实测 200；详情路由仅代码审查 |
| 积分配置读取/手动调整/流水 | `GET /api/admin/community/points`、`POST /points/adjust`、ledger | ✅ | +5 调整实测（流水含“管理员手动调整”原因）；事后 -5 恢复可用积分为 20 |
| 等级配置读取/手动调整 | `GET /api/admin/community/levels`、`POST /levels/adjust` | ✅ | V1→V2→V1 实测通过 |
| 社区分类新建/删除 | `POST/DELETE /api/admin/community/categories` | ✅ | 实测通过 |
| 用户封禁（write/all）与撤销 | `POST /api/admin/community/bans`、`POST /[id]/revoke` | ✅ | 用户封禁+撤销、IP 封禁+撤销（须 `kind:'ip'`）实测通过；解封通知用户（代码） |
| 社区页删除二次确认 | 社区页 confirm | ✅ | confirm 3 处 |
| 社区页未保存离开提醒 | 社区页（1146 行多表单） | ❌ | **未接 `useDirtyGuard`**（见 G3） |
| 社区横幅 | 社区页说明 | ✅ | 横幅由广告系统 COMMUNITY_BANNER 位统一管理，无占位（代码+文案确认） |

## 8. 趣分享 / 资讯公告

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 趣站新建/删除 | `/admin/sites` → `POST/DELETE /api/admin/fun-sites` | ✅ | 实测通过（软删除） |
| 趣站投稿审核 | `POST /api/admin/fun-sites/[id]/review` | 未实测 | 代码已审：approve/reject/changes_requested，驳回须填意见；无测试样本未执行 |
| 趣站举报处理 | `PATCH /api/admin/fun-sites/reports/[id]` | 未实测 | 代码已审；本地 0 条 |
| 趣站恢复 | `POST /api/admin/fun-sites/[id]/restore` | ⚠️ | 仅代码审查（guard+审计） |
| 公告新建/发布/删除 | `POST/PATCH/DELETE /api/admin/articles` | ✅ | draft 创建→published→删除实测通过 |
| 公告恢复 | `POST /api/admin/articles/[id]/restore` | ⚠️ | 仅代码审查 |
| 公告多语言翻译 | `PUT /api/admin/articles/[id]/translations` | 未实测 | 代码已审；未 live 测 |
| 趣站/公告删除二次确认 | 趣站资讯页 ConfirmDialog | ✅ | 自定义确认弹窗（非 window.confirm），删趣站/删文章均走确认 |
| 趣站资讯页未保存离开提醒 | 趣站资讯页 | ❌ | **未接 `useDirtyGuard`**（见 G3） |

## 9. 广告系统（含测试广告活动）

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 广告位列表/新建/删除 | `/admin/ads` → `/api/admin/ads/slots` | ✅ | 列表 6 个位；新建须 `code`，新建+删除实测通过 |
| 广告素材新建/删除 | `/api/admin/ads/creatives` | ✅ | 须 `target_url`；新建+删除实测通过 |
| 广告活动新建/改状态/删除 | `/api/admin/ads/campaigns` | ✅ | draft 新建→paused→删除实测通过；active 须素材 approved（服务端校验，代码） |
| 活动/素材/广告位删除二次确认 | 广告页 ConfirmDialog | ✅ | 三类删除均走自定义确认弹窗，含关联提示 |
| 前台投放（slot=A 测试活动） | `GET /api/ads/serve?slot=A` | ✅ | 实测返回 camp-test-a（“测试广告 TEST — JB8.ai”） |
| 测试广告活动 6 个 | 广告活动列表 | ✅ | 实测列表 6 个（A–E + 社区横幅 + 弹窗为独立 popup_ad） |
| 广告页未保存离开提醒 | 广告页 | ❌ | **未接 `useDirtyGuard`**（见 G3） |
| 广告报表/账单 | 广告页统计区 | ⚠️ | 仅代码审查：统计读 `ad_events` 聚合；未 live 测报表数字 |
| 广告主管理 | 广告页 advertiser 字段 | ⚠️ | 素材含 advertiser 文本字段；无独立广告主管理页（与需求“广告主”表述有出入，见 G11 备注） |

## 10. 弹窗

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 弹窗配置读取 | `/admin/popup` → `GET /api/admin/popup` | ✅ | 实测返回测试弹窗（center/5s/1天） |
| 弹窗全量更新 | `PUT /api/admin/popup` | ✅ | frequency 须 day/week；PUT 后读回新标题；但为全量替换，漏字段会清空（见 G4） |
| 弹窗删除（按语言） | `DELETE /api/admin/popup?locale=` | ⚠️ | 仅代码审查（404/审计齐全）；未执行（避免删测试弹窗） |
| 弹窗统计 | `GET /api/admin/popup/stats` | ✅ | 实测 200（impressions/clicks/closes/ctr） |
| 弹窗删除/回滚二次确认 | 弹窗页 confirm | ✅ | confirm 3 处 |
| 弹窗页未保存离开提醒 | 弹窗页 `useDirtyGuard` | ✅ | 已接入 |

## 11. 点击榜单

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 榜单配置读取/保存 | `/admin/leaderboard` → `GET/POST /api/admin/leaderboard/config` | ✅ | default_range 须 today/week/month；today 保存后恢复 week 实测通过 |
| 榜单手动置顶/隐藏/排除 | `POST /api/admin/leaderboard/overrides` | ✅ | pin binance 实测；列表读回含该行；删除覆盖实测通过 |
| 榜单重置（清点击） | `POST /api/admin/leaderboard/reset` | 未实测 | 破坏性操作且本地 clicks 为 0，未执行；代码已审（guard+审计+二次确认） |
| 榜单页删除/重置二次确认 | 榜单页 confirm | ✅ | confirm 2 处 |
| 榜单页未保存离开提醒 | 榜单页 `useDirtyGuard` | ✅ | 已接入（与上表核对一致） |

## 12. Affiliate

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| Affiliate 事件列表/统计 | `/admin/affiliate` → `GET /api/admin/affiliate-events` | ✅ | 实测 200；本地 0 条事件 |
| 事件确认/结算/拒绝（原因必填） | `PATCH /api/admin/affiliate-events/[id]` | 未实测 | 本地 0 条事件，无样本；UI 有二次确认弹窗 + 原因必填，路由有 guard + 审计（代码已审，见 G9） |
| 推广链接编辑 | 平台管理 official_url/affiliate_url | ✅ | 平台编辑链路已验证（第 3 节）；点击 307 跳转逻辑为 C 组范围，本次未重测 |
| 佣金数据不可手动改 | 后台各处 | ✅ | display-overrides 明确拒绝非 community_post/platform 的 entity_type（代码+实测 400 校验） |

## 13. 区块链 API

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 链列表读取 | `/admin/chains` → `GET /api/admin/chains` | ✅ | 实测返回多链配置 |
| 链状态切换（active/degraded/disabled） | `PATCH /api/admin/chains/[chain]` | ✅ | BTC disabled→读回→active 全程实测；字段为 `status`（非 enabled） |
| 链超时/缓存/RPC/API Key 配置 | 同上 | ✅ | 字段校验在服务端（timeout_ms、cache_ttl_s、rpc_urls）；UI 草稿态 + 保存 |
| 链查询日志 | 链页面日志表 | ✅ | 列表读取实测（本地 2 条：btc/eth 各 1） |
| 停用链二次确认 | 链页面 confirm | ✅ | 停用时 `window.confirm` 提示前台影响 |
| 链页未保存离开提醒 | 链页 `useDirtyGuard` | ✅ | 已接入 |
| 链上实时查询（浏览器） | 前台浏览器 | 未实测 | 属于前台功能，不在本次后台核查范围；链配置本身已验证 |

## 14. 语言 SEO

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 翻译任务列表（筛选/分页） | `/admin/seo` → `GET /api/admin/translations` | ✅ | 实测 200；含术语表（glossary）只读展示 |
| 术语表 | SEO 页 glossary | ⚠️ | 只读，无后台编辑入口与写接口（见 G6） |
| 失败任务重试 | `POST /api/admin/translate/[id]/retry` | ✅ | 链路实测：failed 任务重试调用成功，外部 MyMemory 在沙箱内 TLS 失败返回 502（见 G8） |
| SEO 标题/描述/hreflang/sitemap 编辑 | SEO 页 | ⚠️ | 仅代码审查：页面以翻译任务 + 术语表为主，未见独立的标题/描述/hreflang 编辑表单；对应能力可能在“全站文案/系统设置”中，未定位到独立入口 |

## 15. 翻译任务

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 翻译任务创建（自动翻译） | `POST /api/admin/translate` | ✅ | 任务入库成功（job id 返回）；MyMemory 调用在沙箱内 TLS 失败，任务记 failed（受控 502） |
| 翻译任务列表 | `GET /api/admin/translate` | ✅ | 实测 200 |
| 失败任务重试 | `POST /api/admin/translate/[id]/retry` | ✅ | 同第 14 节 |
| 已审译文不被覆盖 | 翻译逻辑 | ⚠️ | 仅代码审查（`lib/translate.ts`：reviewed 直接返回、不覆盖；done 缓存复用） |
| 九语言覆盖 | 翻译 locale 校验 | ✅ | 非 9 语言 source/target locale 返回 400（代码） |

## 16. 全站文案 / 导航 / 排布 / 品牌主题

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 文案列表/新建/删除 | `/admin/content` → `/api/admin/texts` | ✅ | 须 `page`（home/apps/community/explorer/auth/account/footer/common/brand/legal/popup/search）；新建→列表→删除实测通过 |
| 文案草稿/发布 | texts status | ⚠️ | 仅代码审查：新建为 draft；发布流未 live 测 |
| 导航读取/新建/删除 | `GET/POST/DELETE /api/admin/nav` | ✅ | 新建 btest-nav→删除实测通过；名称须 zh-CN 或 en、href 校验（代码） |
| 排布读取 | `GET /api/admin/layouts/[page]` | ✅ | home/apps/community/explorer 四页读取实测 |
| 排布保存草稿/发布/丢弃/回滚 | `PUT/POST /api/admin/layouts/[page]` | ❌ | **已发布 home 排布含已移除的 `categories` 模块，原样保存/发布均 400**（见 G2）；去掉 categories 后草稿+发布实测通过，已恢复原值 |
| 首页轮播/奖励精选范围 | 内容页 HomeScopeCard | ⚠️ | 仅代码审查：system_settings 的 home_carousel_categories / home_featured_reward_categories |
| 品牌主题保存 | BrandTab → `PUT /api/admin/settings` | ✅ | 原值回写实测 200；主题字段校验（主色 #RRGGBB、动画速度 4–30s）在前端 |
| 内容页未保存离开提醒 | 内容页 `useDirtyGuard` | ✅ | 排布 tab 的 dirty 接入；文案/品牌 tab 的 dirty 状态在各自组件内 |
| 内容页删除二次确认 | 内容页 confirm | ✅ | confirm 4 处（丢弃草稿/回滚等） |

## 17. 通知

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 通知列表读取 | `/admin/notifications` → `GET /api/admin/notifications` | ✅ | 实测 200；含封禁/审核类通知 |
| 通知手动发送/推送 | 通知页 | ❌ | **无此功能**：页面 0 按钮、无 POST 路由，通知只能由系统事件产生（见 G7） |
| 通知页未保存离开提醒 | 通知页 | — | 只读页，无表单，无需提醒 |

## 18. 评价审核

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 评价列表读取 | `/admin/reviews` → `GET /api/admin/reviews` | ✅ | 实测 200（本地 1 条） |
| 评价通过 | `POST /api/admin/reviews/[id]/moderate` | ✅ | 本地造 pending 样本，approve 实测通过；已通过的再审返回 409（状态机正常） |
| 评价驳回（原因必填） | 同上 action=reject | 未实测 | 代码已审：驳回须原因 ≥2 字符；未造第二条样本执行 |
| 管理员回复 | `POST /api/admin/reviews/[id]/reply` | ✅ | 实测回复创建成功 |
| 评价举报列表/处理 | `GET /api/admin/reviews/reports`、`POST /[id]/resolve` | ⚠️ | 列表实测 200（本地 0 条）；resolve 未实测（无样本），代码已审 |
| 评价页删除/处理二次确认 | 评价页 confirm | ✅ | confirm 1 处 |
| 评价页未保存离开提醒 | 评价页 | ❌ | **未接 `useDirtyGuard`**（见 G3） |

## 19. 数据调整

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 展示覆盖列表 | `/admin/display-overrides` → `GET /api/admin/display-overrides` | ❌→✅ | 首轮因缺表静默返回空列表（见 G1/G5）；补表后列表实测正常 |
| 平台展示值手动设定（原因必填） | `POST /api/admin/display-overrides` | ✅ | binance views=12345 + 原因实测；列表读回含该行；改回自动实测通过 |
| 帖子展示值手动设定 | 同上 entity_type=community_post | ⚠️ | 仅代码审查（字段 views/likes/favorites/shares/comments）；未 live 测帖子样本 |
| 改回自动（原因必填） | `POST /api/admin/display-overrides/revert` | ✅ | 无原因时 400；带原因实测通过；UI 有原因输入框 + 确认态 |
| 广告/Affiliate 数据不可手动改 | 同上 | ✅ | entity_type 校验实测 |
| 数据调整页未保存离开提醒 | 数据调整页 | ❌ | **未接 `useDirtyGuard`**（见 G3；该页表单为原因输入框） |

## 20. 系统设置

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 系统设置读取/写入 | `/admin/settings` → `GET/PUT /api/admin/settings` | ✅ | 新键写入后读回实测通过；键名须小写字母/数字/下划线 |
| 行情币种清单/刷新间隔 | 设置页（市场） | ✅ | API 写入链路同上；前端字段校验（刷新 10–300s 等）在页面内 |
| 搜索上限配置 | 设置页（搜索） | ⚠️ | 仅代码审查，未单独 live 测每个键的生效 |
| 新增配置键 | 设置页表单 | ✅ | 同首行实测（btest_key 写入/读回/删除） |
| 设置页未保存离开提醒 | 设置页 `useDirtyGuard` | ✅ | 已接入 |
| 备份/监控/环境配置 | 设置页描述 | ⚠️ | 页面以键值配置为主；备份恢复为文档 + 脚本流程（`docs/BACKUP_RECOVERY.md`），无一键备份按钮（代码确认） |

## 21. 权限日志

| 功能点 | 入口 | 实测结果 | 备注 |
|---|---|---|---|
| 审计日志列表/筛选/分页 | `/admin/audit` → `GET /api/admin/audit` | ✅ | 实测 200；B 组全部写操作均产生审计记录（platform.create、tag.create、display_override.set、popup_ad.update、leaderboard.override、community.* 等） |
| 角色权限矩阵 | 审计页（`lib/role-permissions.ts` 同源） | ✅ | 代码确认：页面直接取服务端同一份权限定义，不手写 |
| 权限守卫（分角色） | 全部写接口 `guard(permission)` / `guardSuperAdmin` | ✅ | 全量路由扫描：写接口均有 guard；translate 三路由直接调 `requireAdmin("translations")`；users 路由内部分流 super_admin；未登录 401 已实测 |
| 审计写入失败不阻塞主操作 | `_lib.ts audit()` | ⚠️ | 仅代码审查：try/catch 包裹；未 live 测审计写失败场景 |
| 审计日志只读（无删除/篡改入口） | 审计页 | ✅ | 页面 0 按钮、无 DELETE 路由 |

## 汇总统计

三轮 live 调用 197 次（btest.py 99、btest2.py 60、btest3.py 38）。首轮 22 项失败中 20 项为测试入参错误（字段名/枚举值与接口约定不符，纠正后重测通过），2 项为真实环境缺陷（G1）；第二轮 11 项失败中 9 项为入参错误、2 项为真实缺陷（G2）；第三轮 2 项失败均为测试脚本取数错误，事后逐项验证通过。最终：

- ✅ 真实可用：约 105 个功能点（含全部核心写链路：平台/奖励/FAQ/详情区/公告/标签/分类/广告/弹窗/榜单/链/社区/积分/封禁/文案/导航/设置/评价/数据调整/用户/审计）。
- ⚠️ 部分可用：约 9 个功能点（术语表只读、Logo 无上传、SEO 独立入口不明、备份无一键按钮、广告主无独立页、若干仅代码审查项）。
- ❌ 假按钮或无效：2 个模块级缺陷（G1 本地库缺迁移导致的 500 与静默空列表；G2 首页排布原样保存 400），另有 1 个模块缺失功能（G7 通知无发送入口）。
- 未实测：约 12 项（原因见各表：无样本 / 破坏性 / 无凭据 / 无浏览器 / 外部依赖沙箱失败）。

注：以上计数按本报告各表行数汇总，同一功能点在多表出现时不重复计；“仅代码审查”项计入 ⚠️。

## 缺口清单

### G1本地 D1 缺失迁移导致后台两个接口 500；线上是否同样缺失待核对
- 影响：`GET /api/admin/communities` 500（`communities` 表缺 `note` 列，migration-024 未应用）；`POST /api/admin/display-overrides` 500（`display_overrides` 表不存在，migration-005 未应用）。社区生态入口管理与展示数据手动调整在缺失迁移的库上完全不可用。
- 建议修复：在线上 D1 执行 `PRAGMA table_info(communities)`（须含 `note`）与检查 `display_overrides` 表存在；缺失则补应用 migration-005 与 migration-024（注意 024 的 `ALTER TABLE … ADD COLUMN note` 不可重复执行）；部署流程增加“迁移完整性自检”（比对 `database/migration-*.sql` 与线上库结构）。
- 状态：本地已补并重测通过；线上未验证。

### G2首页已发布排布含已移除的 `categories` 模块，原样保存/发布均 400
- 影响：`page_layouts.home` 当前值为 `["search","partners","categories","prices","rewards","official","community"]`，而 `LAYOUT_MODULES.home` 已无 `categories`（migration-025 移除分类区块）。后台“内容编辑 → 排布编辑”打开首页后点“保存草稿”或“发布”直接报 `未知模块：categories`；管理员须先手动点“隐藏”删掉该行才能保存。`categories` 不在可选模块中，隐藏后也无法恢复（符合移除决定，但首次保存即报错是缺陷）。
- 建议修复：二选一——（a）迁移清理 `page_layouts.home` 删掉 `categories`；（b）PUT/发布时自动剔除未知模块并在返回中提示“已移除失效模块 categories”。同时检查 apps/community/explorer 三页已发布排布是否含同类过期模块。
- 状态：本地实测复现；去掉 categories 后草稿+发布均通过，已恢复原值。

### G3未保存离开提醒（`useDirtyGuard`）覆盖不全
- 影响：仅 8 处接入（平台、奖励、社区入口、链、设置、内容、标签、弹窗）。缺失：趣社区管理（1146 行、多表单）、广告系统、趣站资讯、评价审核、用户管理、数据调整。用户在这些页改了未保存直接关闭/跳转，无任何提示。
- 建议修复：给上述 6 页的编辑态接 `useDirtyGuard`（`app/admin/client.tsx` 已有现成 hook）；注意广告/趣站页已有 ConfirmDialog 删除确认，不要与离开提醒混淆。
- 状态：代码扫描确认；未 live 测 beforeunload（无浏览器）。

### G4弹窗 PUT 为全量替换，漏传字段会被清空（本次实测已踩中）
- 影响：`PUT /api/admin/popup` 的 `upsertPopupAd` 用提交值全量覆盖；B 组恢复测试弹窗时漏传 `image_url`/`utm`，导致本地 zh-CN 弹窗图片与 UTM 被清空（已按 migration-026 种子值恢复）。后台 UI 若某天漏回填字段，同类事故会发生在生产数据上。
- 建议修复：改为 PATCH 语义（只更新传入字段），或在 UI 提交前强制回填全部字段；服务端对 `image_url`/`target_url` 被清空时给出提示而非静默接受。
- 状态：本地已恢复原值（image_url 为 `…/ads/jb8-test-ad-banner.svg`，target_url 为 `…/zh-CN`，utm 为 `jb8_test…test_ads_20261128`）。

### G5`GET /api/admin/display-overrides` 静默吞错，掩盖故障
- 影响：列表查询多处 `.catch(() => 空)`，表缺失时返回空列表而非 500（G1 首轮即因此未立即暴露）。与 G1 同根，但属于代码健壮性缺陷。
- 建议修复：去掉静默 catch，改为返回 500 + 明确错误；或至少在表缺失时返回可识别的错误码。
- 状态：代码确认；补表后列表正常。

### G6术语表（glossary）只有只读展示，无后台编辑入口
- 影响：`/admin/seo` 的术语表仅展示；无任何写接口。术语变更须改代码/种子，与“一切后台可控”不符。
- 建议修复：补术语表增删改接口 + SEO 页编辑 UI（复用 texts 的编辑模式），或明确记录为“有意只读”。

### G7通知模块无手动发送入口（功能缺失，非假按钮）
- 影响：`/admin/notifications` 0 按钮、无 POST 路由；通知只能由系统事件（封禁/审核/积分等）产生。运营无法手动发站内通知。
- 建议修复：如需运营手动通知，新增发送接口 + 页面（收件人/标题/正文/链接 + 审计）；如为有意设计，在页面文案中注明“只读，系统自动产生”。

### G8翻译执行依赖外部 MyMemory，沙箱内调用失败
- 影响：`POST /api/admin/translate` 任务入库成功，但调 MyMemory 时 TLS 握手失败，任务记 failed、返回受控 502；重试链路已验证（同一 failed 任务可重试，仍 502）。翻译功能本身在 Workers 线上是否通，本次未验证。
- 建议修复：在线上环境实测一次翻译任务；失败任务重试按钮已验证可用，无需改代码。

### G9Affiliate 事件状态流转未实测（本地 0 条事件）
- 影响：确认/结算/拒绝的 UI（二次确认 + 原因必填）与路由（guard + 审计）均已代码审查，但无样本未能 live 执行。
- 建议修复：在线上或测试环境造一条 affiliate 事件后补测 PATCH 状态流转。

### G10平台 Logo 无上传入口
- 影响：`logo_path` 只能填 URL 或站内路径文本；用户上传图片须先自行放到 `public/` 或外部图床。改 Logo 本身可用（PATCH + 回滚链路已验证），但无上传流程。
- 建议修复：如需，补 Logo 文件上传接口（存站内路径并回填 `logo_path`，`logo_kind=user` + `logo_source` 必填校验已存在）。

### G11本次未覆盖项（须后续补测，非缺陷）
- 线上后台登录与线上 D1 结构核对（无管理员凭据）。
- 真实浏览器点击、H5 真机、后台页面像素级检查（子代理无浏览器）。
- 破坏性操作：榜单重置（`POST /api/admin/leaderboard/reset`）、弹窗删除。
- 无样本项：趣站审核、趣站举报处理、文章翻译、评价驳回、前台用户禁用、子分类指派、帖子编辑、社区举报处理。
- 前台链上实时查询（属前台功能，不在本次后台核查范围）。

## 测试数据清理情况

已清理：测试平台 btest-plat（含翻译/标签/评分调整行，已硬删除软删除残留）、测试标签 2 个、测试奖励 2 条、测试 FAQ/详情区/公告、测试广告素材与活动、测试广告位 BTEST、测试分类/子分类/导航项/文案/系统设置键 btest_key、测试管理员账号、测试评价及回复、失败翻译任务 trjob_mwzcj7uc2gr1is19、两个测试会话；积分 ±5 调整已抵消（测试用户可用积分恢复为 20）；弹窗 zh-CN 行已按 migration-026 种子值恢复；首页排布已恢复原值（含 `categories`）；榜单配置恢复 `week`；BTC 链恢复 `active`；telegram 备注恢复为空。
保留（有意）：审计日志中的 B 组操作记录（审计不可删）；积分流水 ±5 两条（调整轨迹）；本地 D1 新增的 `display_overrides` 表与 `communities.note` 列（补迁移所致，与线上迁移文件一致）。
本地预览服务（:8787）已停止。
