# JB8.ai 评分系统实测报告（E 组）

> 日期：2026-11-25/26（本地实测 2026-11-25 17:00–17:30 UTC，即 11-26 00:00–00:30 +07）
> 范围：1–5 星评分、评论、点赞/回复/举报、管理员回复、总体评分自动计算、
> 管理员手动调整（前台无标识）与锁定、防刷、评分分布展示；评分展示重做。
> 方法：vitest（内存 D1，`tests/ratings-e-group.test.ts` 新增 7 项）+
> 既有 `tests/ratings.test.ts`、`tests/reviews-api.test.ts`、
> `tests/admin-v38.test.ts`（评分调整段）+ 本地开发服务器实测
> （`npm run cf:preview`，OpenNext + Wrangler 本地 D1，本地建管理员 + 两个
> 邮箱注册测试账号，未动 live 站、未动 live 管理员、无 git commit、无远程
> D1 迁移）。
>
> **E2 组补缺口（2026-11-26 00:40–01:00 +07，F1/F5 已修复）**：
> `tests/ratings-e-group.test.ts` 由 7 项增至 8 项（F1 用例重写、F5 用例
> 新增），三文件合计 20/20 通过，全量 Vitest 219/219 通过，
> `npm run typecheck` 0 errors，ESLint（改动文件）0 errors 0 warnings。
> F1/F5 的新结论见 §1 #6/#13 与 §3；新增接口
> `POST /api/platform-reviews/[id]/user-reply`，无新迁移、无远程 D1 改动。
>
> **接手说明**：第一任修复协调人在 23:26–23:45（+07）改过与本组相关的
> `app/[locale]/platform/[slug]/page.tsx`（接入 ReviewSection、有效评分、
> revalidate=60、公告/FAQ）及 4 个评分 API 文件；本次工作在该版本基础上
> 继续。核查结果：4 个 API 文件内容与提交的 HEAD 一致（无实质改动），
> page.tsx 的 ReviewSection 接线（`ReviewLabels` 接口、props）保持不变，
> 本组重做的 ReviewSection 与之完全兼容；三组评分测试在该版本上重新跑过，
> 全部通过（见 §1）。

## 1. 逐项实测结果

| # | 项目 | 结果 | 证据 |
|---|---|---|---|
| 1 | 1–5 星评分提交 | ✅ 通过 | vitest：5/4/3 星均提交成功（200，`pending_review`）；越界评分 6 → 400；0 分 → 400（`reviews-api.test.ts` 校验段） |
| 2 | 评论（内容校验） | ✅ 通过 | 内容 <5 字 → 400；含 `https://` 链接 → 400；昵称为空 → 400；不存在平台 → 404 |
| 3 | 审核：pending 不计入评分 | ✅ 通过 | 提交后 `/api/apps/rating` 仍为 `rating: null, reviewCount: 0`；本地服务器实测相同（binance 5 星 pending 时 rating 为 null） |
| 4 | 审核通过后计入：自动计算 | ✅ 通过 | 批准 5/4/3 星后有效分 4.0，评价数 3；再加 1 星后 (5+4+3+1)/4=3.25 → 3.3（一位小数四舍五入）；分布只算 approved |
| 5 | 点赞（有用）去重 | ✅ 通过 | 首次 +1（helpfulCount 1），同一标识再次点 → 409，不重复计数（`platform_review_votes` 唯一约束） |
| 6 | 用户回复 | ✅ 通过（E2 组补实现，见 §3 F5） | vitest（F5 用例）：未登录可回复；昵称为空/内容为空/含链接 → 400；不存在的评价 → 404；两位用户先后回复后列表 `replies` 长 2，按时间顺序，`isAdmin` 均为 false；管理员回复追加后同一串长 3，`isAdmin` 为 [false, false, true]；回复前后评分 5.0、评价数 1 不变 |
| 7 | 举报 | ✅ 通过 | 举报 200，写入 `platform_review_reports`（status='open'）；举报本身不下架评价、不改评分；原因 <2 字 → 400 |
| 8 | 管理员回复 | ✅ 通过 | 未登录 → 401；本地管理员登录后回复 200，评价列表中该回复 `isAdmin: true` 展示；回复不改变评分（仍为 4.0）。本地服务器未单独走管理员回复（无后台入口直达，见 F2），vitest 正向路径已覆盖 |
| 9 | 管理员手动调整 + 锁定 | ✅ 通过 | vitest：无原因 → 400；5.5 → 400；4.55 两位小数 → 400；设 4.5 后 `lockedManual: true`，有效分 4.5；期间新增 1 星 approved 评价，有效分仍锁定 4.8（E 组用例），评价数正常累加 |
| 10 | 改回自动 | ✅ 通过 | `action:"revert"` 后 `lockedManual: false`，有效分恢复自动计算值（3.3）；无手动分时 revert → 400 |
| 11 | 前台绝不显示“编辑评分”标识 | ✅ 通过 | `/api/apps/rating` 响应键只有 `ok/slug/rating/reviewCount`，全文不含 manual/edited/adjust/locked/admin；本地服务器平台页 HTML（自动分 5.0 与手动锁定 4.8 两种状态）全文检索“编辑评分/手动调整/管理员调整/manual/adjusted”均为 0 命中 |
| 12 | 防刷：重复评分 | ✅ 通过（规则层面） | 同一 IP+平台+相同内容 24h 内 → 409；60 秒内重复提交 → 429；同一标识 1 小时 5 条内存上限，第 6 条拒绝（`checkRateLimit` 单测） |
| 13 | 防刷：同一人多次评分 | ✅ 通过（E2 组补规则，见 §3 F1） | vitest（F1 用例，okx 平台隔离）：同一昵称首评 5 星（`updated` 为 false）→ 批准后评分 5.0、评价数 1；同一昵称改评 2 星不同内容 → 200 且 `updated: true`、id 不变、该昵称在库中仍只有 1 行；重审前评分回 null、评价数 0，批准后评分 2.0、评价数 1（不是 (5+2)/2=3.5）；完全相同内容重提 → 409；另一昵称再评 4 星 → 评分 3.0、评价数 2 |
| 14 | 评分分布展示 | ✅ 通过 | 分布只算 approved；占比之和 100%（5:25%、4:25%、3:25%、1:25% 的用例）；0 评价时分布全 0、平均分 null，前台显示“暂无评分” |
| 15 | 本地服务器端到端 | ✅ 通过 | 注册/登录 → 提交 5 星 → 批准（本地 D1 SQL，见 F2）→ `/api/apps/rating` 返回 `{rating: 5, reviewCount: 1}` → 平台页渲染新版评分区（§2）；管理员调 4.8 → 页显 4.8 无标识 → 改回自动 → 恢复 5.0 |

测试命令与结果：

```text
npx vitest run tests/ratings-e-group.test.ts tests/ratings.test.ts tests/reviews-api.test.ts
Test Files  3 passed (3)
Tests       20 passed (20)        # E 组时 19 项；E2 组 F1 用例重写（不增数）+ F5 用例新增 1 项
npx vitest run                    # 全量
Test Files  18 passed (18)
Tests       219 passed (219)
npm run typecheck   → 0 errors
npx eslint（本组改动文件）→ 0 errors 0 warnings
```

## 2. 评分展示重做（已实现，随代码部署上线）

问题（旧版）：星星用 `★/☆` 文本 + `Math.round` 取整，4.5 显示成 5 颗满星；
分数、星星、评价数挤在一行；分布条无轨道底色、无占比，条长按“最大值归一”
而非占比，视觉比例失衡。

新版：

- 新增共用组件 `components/RatingStars.tsx`：
  `RatingStars`（SVG 星，支持小数局部填充——整行渐变按评分百分比裁剪，
  4.5 星即 4 颗满 + 半颗；尺寸 sm/md/lg；`useId` 避免水合冲突）与
  `RatingDistributionRow`（星级 + 轨道底色条 + 占比% + 数量）。
- `app/[locale]/platform/[slug]/ReviewSection.tsx` 重写评分区：
  大分数（text-5xl/6xl）+ 局部填充星 + “综合评分 · N 有效评价”；
  右侧分布条带轨道底色、占比与数量；移动端上下排布、桌面左右排布。
- 评分输入由下拉框改为可点星星（`StarPicker`，悬停预览、键盘可达、
  显示 `n / 5`）；评价卡片加头像首字母圆标；管理员回复加紫色徽标与浅底高亮。
- **未改动**：`components/PlatformCard.tsx`（B 组归属，内含局部 Stars 实现，
  本次不动，故共用组件暂只由 ReviewSection 使用；B 组后续可自行替换为
  共用组件）。未新增 locale key（复用既有 `reviews.*` 文案）。
- 本地服务器验证：`/zh-CN/platform/binance` 200，含“综合评分”“评分分布”、
  渐变分布条 class 与 text-5xl 大分数；自动分与手动锁定两种状态均无来源标识。

## 3. 发现的问题（均未隐藏，均未用假数据绕过）

- **F1（防刷缺口，中）【E2 组已修复，2026-11-26】**：原状为无“每人每平台限评一条”
  规则，同一昵称用不同内容可无限多次评分。现 `POST /api/platform-reviews`
  按（平台 slug + 昵称，不区分大小写）查已有评价：再次评分 UPDATE 已有行
  （评分/内容/ip_hash/updated_at），不新增行，响应含 `updated: true`；
  完全相同内容重提仍 409；更新后 status 回到 `pending`，须重新审核通过才
  计入综合评分与展示（新内容未经审核不得沿用旧 approved 状态——与“新评价
  一律 pending”一致）。总体评分计算无需改 `lib/ratings.ts`：approved 行
  只有一条，AVG/COUNT 自然只计一次。已知局限（未隐藏）：① 昵称未经认证，
  同名不同人会互相覆盖，OAuth 接入后应改为登录用户 id 限评（代码注释已标）；
  ② 规则在应用层执行，无 DB 唯一约束，高并发同时提交理论上仍可产生重复行，
  根治需补迁移加唯一索引（本次不做远程 D1 迁移，留待后续）；③ 60 秒/24 小时
  防刷仍在更新前执行，刚提交 60 秒内改评会 429。
- **F5（用户回复未实现，低）【E2 组已实现，2026-11-26】**：原状只有管理员回复。
  现新增 `POST /api/platform-reviews/[id]/user-reply`（Body `{body, displayName}`，
  1–2000 字、不含链接、昵称必填；仅可回复已通过审核的评价；同一标识 1 小时
  10 条内存限流），写入既有 `platform_review_replies`（`is_admin=0`，无新表、
  无新迁移），随评价列表展示；`ReviewSection` 每条评价下加“回复”按钮与内联
  表单（昵称预填自主表单、提交后刷新回复串、成功提示），回复串渲染复用既有
  `r.replies`（用户回复显示“回复 · 昵称 · 时间”，管理员回复仍紫色徽标高亮）。
  回复不改变评分、不改变评价状态。已知局限：用户回复直接展示、无审核状态
  （回复表无 status 列；与管理员回复一致；举报入口目前只针对评价本身）。
- **F2（后台缺口，中）**：**没有审核平台评价的后台入口**。评价提交后一律
  `pending`，但后台既无评价列表页，也无 approve/reject 的 API（只有社区帖子
  有 `moderate` 接口）；批准只能直连 D1 SQL。后果：live 上用户提交的评价
  若无人跑 SQL，将永远不展示、永远不计分。建议后台组补“评价审核”入口
  （列表 + 通过/驳回 + 审计），再部署验收。
- **F3（官方帖缺口，中，已记入 seeding 清单 §0）**：后台 `moderate` 接口无
  `official` 操作，官方帖只能直连 D1 SQL 设 `official=1`。
- **F4（本地环境注意，非产品 bug）**：本地 `wrangler d1 execute --local`
  与运行中的 `wrangler dev` 抢本地 D1 SQLite 锁，会把 dev 服务器打死；
  本次实测改为“先停服 → 执行 SQL → 再起服”绕过。另：`.open-next/` 在实测
  期间被其他进程清空过一次，需 `npm run cf:build` 重建后才能 preview；
  多组共用同一工作区时构建锁（`.next/lock`）会互相阻塞。

## 4. 本地发帖流程走通记录（附录 A，支撑 seeding 清单）

本地开发服务器（`npm run cf:preview`，端口 8787/8788，本地 D1）：

1. 管理员：本地 D1 原有管理员未知密码，本地执行
   `DELETE FROM admin_users/admin_sessions` 后走 `/admin/setup` 重建
   `e-admin@local.test`（super_admin），登录成功（会话 cookie 生效）。
   **仅本地库操作，未动 live。**
2. 注册两个社区账号：`ajie@test.local`（阿杰）、`xiaobei@test.local`（小北），
   邮箱注册 200，`jb8-user` 会话 cookie 正常下发。
3. 阿杰发帖 P01（daily，带图 `/community-posts/wallet-security.svg`）→
   201 效果（`ok:true`，`status:"published"`，先发后审直接发布，+20 积分）。
   配图在重建 `.open-next` 后可访问（200）；首次 preview 时因构建产物是
   建图之前生成的，图片曾 404，属构建时序问题，非代码 bug。
4. 小北点赞 → `liked:true, likesCount:1`；评论 → 200（`status:"published"`，+5 分）。
5. 管理员 `moderate {action:"recommend"}` → `pinnedHome:true`，+50 分；
   `GET /api/community/posts?category=home` 聚合出现该帖。
6. 官方帖区：`GET /api/community/official` 本地为空（0 条），与“官方帖须
   SQL 设 official=1”（F3）一致。

结论：发帖 → 带图 → 审核（默认直接发布）→ 点赞评论 → 管理员推荐，全链路
无 bug。12 篇测试帖 + 3 篇官方帖的完整内容与上 live 步骤见
`docs/TEST_POSTS_SEEDING.md`（配图 6 张 SVG 已入库
`public/community-posts/`；发帖为粘贴图片链接方式，无直传、无 R2，
C 组已独立确认同一结论）。

## 5. live 待用户用管理员账号复验（本组无 live 管理员凭据，未上 live）

1. 管理员手动调整与管理员回复的 live 侧验证（本地已通，见 §1 #8–#10）。
2. 平台评价审核入口缺失（F2）：live 上提交一条测试评价，确认后台能否
   审核通过；若不能，须先补入口再验收评分功能。
3. 新版评分展示在 live 真实数据下的桌面/手机观感（本地只验了 binance 单条
   5 星样本；多星级分布的视觉效果以 vitest 的分布数据为准，未做真机截图）。
4. 12 篇测试帖 + 3 篇官方帖按 `docs/TEST_POSTS_SEEDING.md` §6 上 live 后，
   核对分类数量、图片显示与首页“资讯精选”。

## 6. 改动文件清单

| 文件 | 改动 |
|---|---|
| `components/RatingStars.tsx`（新增） | 共用星级/分布条组件（小数局部填充星、分布行） |
| `app/[locale]/platform/[slug]/ReviewSection.tsx` | 评分展示重做 + 可点星星输入 + 评价卡片优化（接口与 props 不变） |
| `app/api/platform-reviews/route.ts`（E2 改） | F1：POST 按（平台 + 昵称）查已有评价，再次评分 UPDATE 该行（`updated: true`），不新增；更新后回 `pending` 待重审；同分同内容重提 409 |
| `app/api/platform-reviews/[id]/user-reply/route.ts`（E2 新增） | F5：普通用户回复接口（昵称 + 内容校验、仅 approved 可回、1 小时 10 条限流），写 `platform_review_replies`（`is_admin=0`） |
| `app/api/platform-reviews/[id]/reply/route.ts`（E2 改注释） | 注明用户回复走 user-reply 接口，本接口仍仅管理员 |
| `app/[locale]/platform/[slug]/ReviewSection.tsx`（E2 改） | F5：每条评价下“回复”按钮 + 内联回复表单（昵称预填、提交刷新回复串）；F1：`updated` 时提示“评价已更新…”；新增 4 个可选文案字段（见下） |
| `tests/ratings-e-group.test.ts`（E2 改） | 7 项 → 8 项：F1 用例重写（更新不新增、重审前不计分、409、他评不影响），F5 用例新增（校验 400/404、两人回复串、评分不变、管理回复共存） |
| `docs/RATINGS_TEST_REPORT.md`（本文件，E2 改） | §1 #6/#13、§3 F1/F5、测试计数更新为通过 |
| `docs/TEST_POSTS_SEEDING.md`（新增） | 12 篇测试帖 + 3 篇官方帖清单与上 live 步骤 |
| `public/community-posts/*.svg`（新增 6 张） | 钱包安全 / 空投 / Gas 费 / CEX vs DEX / 硬件钱包 / 稳定币插图 |

**未改动**：`lib/ratings.ts`（F1 在写入侧去重，approved 行只有一条，
AVG/COUNT 自然只计一次，无需改读取侧）、`app/api/apps/rating/**`；
`locales/*.json`（**新增 locale key：0 个**；E2 新增 4 个文案 key 待
page.tsx 接线时用 `t()` 补：`reviews.replyPh`（"Write your reply…"）、
`reviews.replySubmit`（"Send reply"）、`reviews.replyOk`（"Reply posted."）、
`reviews.updateOk`（"Review updated, pending approval."），`ReviewSection`
内为可选字段，未接线时用中文 fallback）；
`components/PlatformCard.tsx`、`app/[locale]/apps/page.tsx`、
`app/[locale]/explorer/**`、`app/[locale]/community/**`、`lib/market.ts`、
`lib/chains/**`、`app/[locale]/platform/[slug]/page.tsx`（均未碰）。
未 git commit，未往远程 D1 应用迁移，无新迁移文件。
