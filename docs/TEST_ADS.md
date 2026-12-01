# JB8.ai 测试广告投放 — 配置清单（测试广告组，2026-11-28）

用户决定（2026-11-28 02:03）：广告位全部开启，放一张测试广告。
本清单对应种子文件 `database/migration-026-test-ads.sql`（由集成组统一应用到
线上 D1；**不要直接对线上 D1 执行**）。测试身份处处明确，测试流量只产生
真实记录的曝光/点击事件，不产生任何收入数据。

## 创意

| 文件 | 尺寸 | 用途 |
| --- | --- | --- |
| `public/ads/jb8-test-ad-banner.svg` | 1200×300 横幅 | B / C / E / COMMUNITY_BANNER / 弹窗 |
| `public/ads/jb8-test-ad-card.svg` | 600×500 卡片 | A / D |

- 风格：深紫/蓝紫渐变（`#1b1440` → `#2a1a5e` → `#14264d`）+ 低饱和金色
  （`#c9a86a`），与站内视觉一致。
- 图上文字：`JB8.ai`、`测试广告 TEST AD`、`测试素材 · 非真实商业投放 ·
  无任何优惠或收益承诺`（中英双语）；右上角 `TEST` 徽章。
- 无任何优惠、收益、返佣承诺；不冒充任何真实广告主。

## 测试广告主

- 名称：`测试广告主（TEST）`（D1 无独立 advertisers 表，记在
  `ad_creatives.advertiser` 文本字段）。
- 全部素材 `status='approved'`，标题均为 `测试广告 TEST — JB8.ai`。

## 活动与排期（6 个广告位各一条）

| 活动 id | 广告位 | 素材 id | 设备 | 优先级 | 状态 | 排期（UTC） |
| --- | --- | --- | --- | --- | --- | --- |
| `camp-test-a` | A 浏览器详情右侧 | `cr-test-a` | all | 10 | active | 2026-11-27 → 2027-05-28 23:59:59 |
| `camp-test-b` | B 首页 Banner | `cr-test-b` | all | 10 | active | 同上 |
| `camp-test-c` | C 分类页 | `cr-test-c` | all | 10 | active | 同上 |
| `camp-test-d` | D 详情页 | `cr-test-d` | all | 10 | active | 同上 |
| `camp-test-e` | E 移动端卡片 | `cr-test-e` | **mobile** | 10 | active | 同上 |
| `camp-test-community-banner` | COMMUNITY_BANNER 趣社区置顶横幅 | `cr-test-community-banner` | all | 10 | active | 同上 |

- 语言：活动 `locale=''`（全部语言；创意本身中英双语）。
- 上限：不设 `max_impressions` / `max_clicks` / `freq_cap_per_day`。
- 落地链接（全部）：`https://jb8-ai.tronglanh39.workers.dev/zh-CN`（本站首页；
  后台校验要求 http(s) 绝对地址，故不用相对路径 `/`）。

## 弹窗（只一条）

| 项 | 值 |
| --- | --- |
| 记录 | `popup_ad`，`id='popup'`，中文 + 英文各一行（每种语言一条） |
| 标题 | `测试弹窗广告（TEST）` / `Test Popup Ad (TEST)` |
| 素材 / 落地 | 横幅图 `jb8-test-ad-banner.svg` / 本站首页（同上） |
| 位置 | `center`（主页中央；两个位置二选一，同一条广告） |
| 延迟 | 5 秒（`delay_seconds=5`，`trigger='delay'`） |
| 频次 | 每天最多 1 次（`frequency='day'`），关闭后当天不再展示 |
| 页面 / 设备 | `pages='home'`（仅首页）、`devices='all'` |
| 排期 | 2026-11-27 → 2027-05-28 23:59:59（UTC），`enabled=1` |
| UTM | `utm_source=jb8_test&utm_medium=popup&utm_campaign=test_ads_20261128` |

## 前端挂载（本次代码改动）

| 广告位 | 挂载位置 | 说明 |
| --- | --- | --- |
| A | 浏览器结果页右侧（既有） | `app/[locale]/explorer/result/page.tsx` |
| B | 首页底部（既有） | `app/[locale]/page.tsx` |
| C | **新增**：分类页底部 | `app/[locale]/apps/[category]/page.tsx`（CEX / DEX / Casino / Fun Web） |
| D | 平台详情页（既有） | `app/[locale]/platform/[slug]/page.tsx`、趣站详情 `components/SiteDetail.tsx` |
| E | **新增**：首页移动端专区 | `app/[locale]/page.tsx`，`md:hidden` 包裹，仅移动端渲染 |
| COMMUNITY_BANNER | 趣社区列表/详情页顶部（既有） | `app/[locale]/community/page.tsx`、`[id]/page.tsx`，经 `BannerAd` 渲染 |
| 弹窗 | 全站（仅首页弹出） | `components/PopupAd.tsx`（既有） |

- `components/AdSlotClient.tsx`：有 `imageUrl` 时真实渲染素材图（`<img>`），
  无图时保留原占位渐变块 + 标题；标题/正文/`Sponsored` 标注/落地链接不变。
- 无有效投放时各广告位仍直接隐藏，不留空白（既有行为不变）。

## 验证

- 新增 `tests/test-ads.test.ts`（7 项）：创意文件内容、6 位投放（serveAd /
  getAdForSlot / 社区横幅）、E 位仅移动端、弹窗规则与频控、种子 SQL 幂等。
- 本地：`npx tsc --noEmit`、`npx eslint <改动文件>`、`npm run build`、
  `npx vitest run tests/test-ads.test.ts` 全部通过（见测试广告组汇报）。

## 前置迁移

应用 `migration-026-test-ads.sql` 前须已应用：`d1-schema.sql`、
`migration-003-v38.sql`（`popup_ad` 表）、`migration-007-locale-columns.sql`
（`popup_ad` 主键改为 `(id, locale)`）、`migration-009`（`COMMUNITY_BANNER`
广告位定义；本文件会再 `INSERT OR IGNORE` 确保一次）。

## 停用 / 下线

- 到期（2027-05-28）自动下线；提前停用在 `/admin/ads` 里把对应活动改为
  `paused`，或把弹窗 `enabled` 置 0。
- 彻底清理：删除 `camp-test-*` / `cr-test-*` 行与 `popup_ad` 测试行即可；
  `ad_events` / `popup_events` 历史保留（报表仍可查，不删数）。
