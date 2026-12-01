# JB8.ai 首页 TTFB 优化报告（B 轮，2026-11-28）

> 范围：只做本地工作，未部署、未写线上 D1、未改 HEAD（e0f951d）。线上“优化后”数据不存在——本报告不编造，见 §6。
> 测量时区：Asia/Shanghai（CST，UTC+8）。线上基线时间 2026-11-28 07:23–07:24 CST。

## 1. 基线实测（线上，优化前）

方法：本沙箱 `curl -o /dev/null -s -w` 直测线上地址，
`https://jb8-ai.tronglanh39.workers.dev/zh-CN` 与对照 `/api/health`，
每次记录 `time_starttransfer`（TTFB）/ `time_total` / HTTP 状态 / 体积。

| 次数 | /zh-CN TTFB | /zh-CN total | 状态 | 体积 | /api/health TTFB | /api/health total |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2.055 s | 2.667 s | 200 | 204,002 B | 0.565 s | 0.603 s |
| 2 | 1.627 s | 1.719 s | 200 | 203,947 B | 0.781 s | 0.848 s |
| 3 | 1.504 s | 1.787 s | 200 | 203,949 B | 0.567 s | 0.608 s |
| 4 | 1.862 s | 2.162 s | 200 | 203,950 B | — | — |
| 5 | 1.883 s | 2.080 s | 200 | 203,865 B | — | — |
| **均值 / 中位** | **1.786 s / 1.862 s** | 2.083 s | — | ~204 KB | **0.638 s** | 0.686 s |

- 线上响应头（`/zh-CN`，`curl -D -` 实测）：
  `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`；
  无 `cf-cache-status` 头（即无边缘缓存命中）；`x-opennext: 1`；
  `Vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch`；
  `Content-Encoding: gzip` 正常。`/api/health` 同样无缓存头。
- 结论：与用户实测 1.5–1.8 s 一致。每次请求都全量 SSR；零 IO 的 `/api/health`
  也要 0.57–0.78 s，说明 Workers 冷启动 + 到 Cloudflare 边缘的网络往返本身
  占约 0.6 s（从本沙箱看），剩余约 1.0–1.2 s 是首页 SSR + D1 查询。

## 2. 耗时定位

### 2.1 为什么 `revalidate = 60` 没起作用（根因）

首页与布局都写了 `export const revalidate = 60`，但构建路由表里 `/[locale]` 是
`ƒ (Dynamic)`，且本地 `next start` 连续请求也始终返回
`private, no-cache`（TTFB 每次 0.30–0.43 s，全量重渲染，无 `s-maxage`）。
两个叠加原因：

1. **路由本身是动态的**：`[locale]` 没有 `generateStaticParams`
   （全站只有 `legal/[page]` 有），渲染树里也没有可静态化的依据，
   Next 每次都动态渲染，`revalidate` 落不到任何缓存上。
2. **OpenNext 默认增量缓存是 dummy**（实测源码依据：
   `node_modules/@opennextjs/cloudflare/dist/api/config.js`
   `resolveIncrementalCache(value = "dummy")`；`open-next.config.ts` 为默认配置，
   注释明确写着“不启用 R2 增量缓存”）。即使 Next 想缓存 ISR，
   也没有可持久化的存储——每次请求在每个 isolate 里都是缓存未命中。
   OpenNext 官方缓存文档的结论一致：带 revalidate 的小站须配 R2 增量缓存
   + 队列 + Tag Cache（见 §7 部署步骤）。

### 2.2 首屏 SSR 链路（首字节前约 16 次 D1 查询，分 3 个渲染阶段）

| 阶段 | 查询（优化前） | 是否串行 |
| --- | --- | --- |
| `generateMetadata` | 词典（文件）+ `site_texts` 1 次 + `brand_theme` 1 次 | 是：3 次串行 await |
| `LocaleLayout` | `nav_items` 1 次 + `site_texts`（缓存命中）+ `brand_theme`（缓存命中）+ `getLegalTitles` 1 次 + `language_settings` 1 次；另 Header 入参里又调一次 `getLanguageSettingsCached`（缓存命中，多余） | 是：5 次串行 await |
| 首页 `HomePage` | `Promise.all` 5 路：`page_layouts` 1 次、`getHomeData`（种子 `COUNT(*)` 1 次 + 平台 1 次 + 标签 1 次 + 社区 1 次 + 官方帖 1 次）+ `site_texts`（缓存命中）+ 轮播分类 1 次 + 奖励精选分类 1 次；**然后专题卡片查询串行在后**：文章 1 次 + 翻译（最多 3 次语言回退） | 前 5 路并行，专题 1–2 次串行在后 |

- 首字节前 D1 查询总数约 16 次，串行深度约 10 次（元数据 3 + 布局 5 + 专题 2），
  其余在 `Promise.all` 内重叠。D1 支持并发查询，串行是纯浪费。
- `seedIfEmpty` 每次 `getSeededDb()` 都先做一次 `COUNT(*)`（种子检查）；
  首页一次渲染里至少调两次（`getHomeData` + `AdSlot` 的 `getAdForSlot`，
  后者在首字节之后流式渲染）。单次 `COUNT(*)` 很便宜，不动它。
- **行情不阻塞 TTFB**：`PricesSection` 在 `Suspense` 边界内，
  服务端快照有 4 秒竞速上限，取不到退回客户端拉取 + 骨架屏；
  但它的服务端行情缓存在各 isolate 内存里（`lib/market.ts` 的 Map），
  冷 isolate 仍要走一次上游（CoinGecko 在 Workers 出口已知不可用，走引擎兜底）。
- **广告不阻塞 TTFB**：`AdSlot` 是 `dynamic()` 懒加载（自带 `loading` 骨架），流式后补。
- **阻塞资源**：`public/` 共 1.2 MB；平台 Logo 均为 ~1 KB 的 SVG；
  专题图片 48–310 KB 只在文章页，不在首页；字体为 `next/font` 的 2 个 woff2
  预加载，正常。首页图片缺 `width/height` 属性，但 Logo 宽高比各不相同，
  写死属性会挤压变形（`h-12 w-auto` 下属性宽高会参与宽高比计算），故不加——
  这是 CLS 问题，不是 TTFB 问题。

## 3. 实施的优化（3 个文件，不改业务逻辑、不关功能）

### 3.1 `next.config.ts`：首页加边缘缓存头（主优化）

在已有的安全头 `headers()` 里追加一条（与 B 轮安全头的 `/:path*` 规则共存，
互不冲突，本地实测两者同时出现在响应头里）：

- 源：`/:locale(zh-CN|zh-TW|en|ko|ja|ar|th|es|fr)`（仅单段首页路径，
  不含 `/:locale/apps` 等子页与 `/api/*`）；
- 头：`Cache-Control: public, s-maxage=60, stale-while-revalidate=300`。
- 本地验证通过（`next start` 与 workerd 预览都返回该头，见 §5）：
  优化前 `private, no-cache` → 优化后 `public, s-maxage=60, stale-while-revalidate=300`；
  `/zh-CN/apps` 仍为 `private, no-cache`，`/api/health` 无缓存头——作用域正确。
- 取舍（写清）：TTL 60 秒与现有 `revalidate=60` 同口径；后台改动最迟 60 秒可见。
  `revalidateHome()` 的主动失效只清 Next 缓存，清不掉 Cloudflare 边缘缓存，
  因此后台保存后有最长 60 秒的陈旧窗口（与原来“最迟 60 秒同步”的承诺一致）。
  首页 HTML 无按用户区分的服务端内容（登录态全在客户端，Header 只有菜单/
  语言切换状态），可匿名共享缓存；9 个语言 URL 不同，各自缓存，互不串味。
  预期效果：边缘缓存命中时 TTFB 只剩用户到最近边缘节点的往返（通常 <0.2 s）；
  未命中时仍付全量 SSR（见 §6 瓶颈）。

### 3.2 `app/[locale]/layout.tsx`：元数据与布局查询并行化

- `generateMetadata`：词典 + `site_texts` + `brand_theme` 由 3 次串行 await
  改为一次 `Promise.all`（两者走 React `cache()`，与布局渲染去重，不多查）。
- `LocaleLayout`：导航 + 文案 + 主题 + 法律标题 + 语言设置由 5 次串行 await
  改为一次 `Promise.all`；`getLegalTitles` 失败仍回退 `undefined`
  （`.catch(() => null)`，与原 `try/catch` 同口径）。
- 顺带消除一次重复调用：Header 的 `enabledLocales` 改用已并行取到的
  `languageSettings.enabled_locales`，不再在 JSX 里又调一次
  `getLanguageSettingsCached(getDb())`（原来虽命中缓存，也是多余的一次 await）。
- 行为不变：渲染结果、回退逻辑、CSS 变量注入均与原来一致。

### 3.3 `app/[locale]/(home)/page.tsx`：专题卡片查询并入主 `Promise.all`

- 专题卡片查询（文章 1 次 + 翻译最多 3 次）原来在主 `Promise.all` 之后串行 await，
  现抽成 `getFeaturedArticleCard(locale)` 并进同一批 `Promise.all` 与首页数据并行。
- 行为完全不变：有 D1 时取已发布 CMS 文章；无 D1 时开发环境用 mock 卡片、
  生产环境不展示；查询失败返回 `null`。

### 3.4 评估过、决定不做的项

- **`generateStaticParams`（9 语言预渲染）**：不做。构建期无 D1，只能用静态种子
  数据预渲染；在 dummy 缓存下，预渲染 HTML 有被当作静态资源直接 served、
  导致线上长期显示构建期种子数据（后台改动永不生效）的风险；须部署后验证
  失效行为再决定（见 §7 第 6 步）。
- **`system_settings` 批量查询（一次 `WHERE key IN (...)` 取 7 个键）**：不做。
  并行化之后 4 个单键查询已重叠，批量只能省并发查询数、省不掉关键路径；
  且 `getSetting` 被多处共用，改动收益低、回归面大。
- **R2 增量缓存 + `enableCacheInterception`**（OpenNext 官方推荐的 ISR 方案）：
  本轮不做——需用户在 Dashboard 启用 R2 并新建桶（A 轮已确认账号未启用 R2，
  API 报 403/10042，且开通需绑付款方式），还需新增 wrangler 绑定与 DO 队列、
  D1 Tag Cache；且 A 轮正在同一棵树上做 R2 上传绑定，不宜抢改。
  作为 §7 的部署步骤给出精确配置。
- **`lib/market.ts` / `lib/chains/*`**：不动。行情已是 Suspense 隔离；
  BTC 多源兜底是同批 B 轮另一位协调员的工作（`lib/chains/utxo.ts` 明确禁重改）。
- **`package.json`**：未改。`wrangler.toml`：未碰（A 轮 R2 绑定原样）。

## 4. 优化后复测（本地实测；线上复测需部署后进行）

> 注意：以下“优化后”数字全部是本地实测，不是线上数字。线上复测必须部署后重做（§7）。

### 4.1 `next start`（Node，无 D1 绑定，前后同条件：静态种子回退）

| | 优化前（原代码） | 优化后（本轮代码） |
| --- | --- | --- |
| /zh-CN TTFB（5 次内） | 0.426 / 0.410 / 0.302 s（n=3，另 1 次预热）均值 **0.379 s** | 0.098 / 0.200 / 0.096 / 0.112 / 0.114 s（n=5，另 1 次预热）均值 **0.124 s** |
| 响应头 | `private, no-cache, no-store, max-age=0, must-revalidate` | `public, s-maxage=60, stale-while-revalidate=300`（+ 安全头 4 项） |
| 体积 | 175,751 B | 175,772 B（同一份 HTML，内容无变化） |
| 作用域抽查 | — | `/zh-CN/apps` 仍 `private, no-cache`；`/api/health` 无缓存头 |

### 4.2 `cf:preview`（workerd 本地预览 + 本地 D1，43 平台 / 8 社区 / 9 趣站已播种）

| | 优化前（原代码） | 优化后（本轮代码） |
| --- | --- | --- |
| /zh-CN TTFB | 11.408 / 3.202 / 3.076 / 2.816 / 1.570 s，均值 4.41 s，中位 **3.08 s** | 0.311 / 0.593 / 0.123 / 0.194 / 0.418 s，均值 0.33 s，中位 **0.31 s** |
| /api/health TTFB（对照） | 2.363 / 1.076 / 1.109 s，中位 **1.11 s** | 0.319 / 0.103 / 0.169 s，中位 **0.17 s** |
| SSR 溢价（首页中位 − health 中位） | **1.97 s** | **0.14 s** |
| 响应头 | `private, no-cache` | `public, s-maxage=60, stale-while-revalidate=300`（经 Worker 全程保留） |
| 体积 | 164,222 B | 164,222 B（同一 D1、同一内容） |

**可信度说明（必须读）**：`cf:preview` 两组数据的测量环境不同——优化前测时
机器负载 15–36（多轮并行跑测试/构建），零 IO 的 health 对照也从 0.09 s
恶化到 1.1–4.6 s；优化后测时负载已回落到 7.8，health 对照回到 0.17 s。
因此 workerd 的 3.08 s → 0.31 s 不能全算成代码优化，其中一部分是环境回落。
能站得住的结论只有两点：① 响应头已正确改为可缓存（前后对照明确）；
② SSR 溢价（首页 − health 中位）从 1.97 s 降到 0.14 s，与“串行深度 10 → 3”
的改动方向一致。`next start` 的 0.38 s → 0.12 s 同样有预热噪声，
只作辅助证据。本地 D1 是 SQLite 直连，远快于线上远程 D1，
本地 SSR 数字本身不能外推到线上。

### 4.3 测量中发现的两个本地现象（与线上无关，记下来）

- **空库首次请求极慢**：本地 D1 为空时，首个首页请求 TTFB 16.0 s——
  `seedIfEmpty` 要顺序执行约 150 次 INSERT（平台 43×2、趣站、社区、术语表…）。
  线上库已播种，不受影响；但全新 D1 的第一次访问会这样，部署新库时注意。
- **种子门控的坑**：迁移文件本身预插了 3 个 fun-web 平台（eslive/nordvpn/
  surfshark），`seedIfEmpty` 以 `COUNT(*) > 0` 判定“已播种”而直接返回，
  导致本地 D1 一度只有 3 个平台、轮播为空。本轮本地复测是先删掉这 3 行、
  触发完整播种（43 平台）后再测的；这是本地搭库问题，不是线上 bug。

## 5. 验证命令与真实输出

在真实代码树（`~/workspace/jb8-ai`）跑的验证（并行轮次进行中，机器负载高，
构建/测试耗时比平时长）：

- `npx tsc --noEmit`：**0 错误**（`TSC_EXIT=0`）。
  注：本轮刚开始时类型检查曾失败，7 个错误全在并行 B 轮安全组新建的
  未跟踪 MFA 路由里（引用了不存在的 `../../../_lib`）；我未碰这些文件，
  该组随后自行修复了导入路径（现为 `../../../../_lib`），复查时已通过。
- `npx eslint next.config.ts "app/[locale]/layout.tsx" "app/[locale]/(home)/page.tsx"`：
  **0 错误 0 警告**（`ESLINT_EXIT=0`）。
- `npm test`（Vitest 全量）：**70 文件 / 898 测试全部通过**（`EXIT=0`，
  Duration 241.9 s，含并行负载影响）。
- `npm run cf:build`：在与真实树同步的优化后副本里 **EXIT=0**
  （`Worker saved in .open-next/worker.js`，`OpenNext build complete.`）；
  随后在真实树里重跑同样 **EXIT=0**（`OpenNext build complete.`，
  日志 `/tmp/jb8-cfbuild-real.log`）。副本做法的原因：真实树由多轮共享，
  构建产物与 MFA 未跟踪文件在当时会互相干扰；副本用 `rsync` 同步自真实树
  （含本轮 3 处改动与 B 轮安全头），仅删了当时损坏的 MFA 路由以便构建。

## 6. 结论：目标是否达成

**本地可验证的部分已达成；线上目标（<1 s）无法在本轮证实，也不宣称达成。**

- 已证实的改进：① 首页响应头从不可缓存改为 60 秒边缘缓存（本地两端验证）；
  ② 首屏串行深度从约 10 次 D1 往返降到 3 批并行（本地 SSR 溢价中位 1.97 s → 0.14 s，
  含环境回落成分）；③ 本地 `next start` 均值 0.38 s → 0.12 s。
- 未证实：线上 TTFB。部署后缓存未命中时仍要付全量 SSR + Workers 冷启动，
  按基线拆解（health 地板 0.57–0.78 s + SSR 约 1.0–1.2 s）估计在 1.0–1.5 s；
  只有边缘缓存命中（第二次及以后的访问，60 秒内）才能稳定 <1 s。
  **因此 <1 s 是否达成，取决于部署后边缘缓存命中率，不是本地数字。**
  想让“所有访问”都 <1 s，必须做 §7 第 5 步的 R2 ISR 缓存（命中时不启动 Next，
  官方实测 3–5 ms 级）或接受首次访问仍慢。

### 瓶颈（按影响排序）

1. **无持久 ISR 缓存（dummy）**：`revalidate=60` 是空头支票，每请求全量 SSR。
   本轮的 `s-maxage` 是“够用但不彻底”的替代：依赖 Cloudflare 边缘缓存，
   不受 `revalidatePath` 控制，有 60 秒陈旧窗口。
2. **Workers 冷启动 + 网络地板约 0.6 s**（零 IO 的 health 实测 0.57–0.78 s，
   从本沙箱看）：任何优化都削不掉这部分，只能靠边缘缓存命中绕过。
3. **远程 D1 往返**：首字节前约 16 次查询；本地 SQLite 测不出线上延迟，
   并行化后仍有 3 批串行依赖（元数据 → 布局 → 页面，Next 渲染阶段本身串行）。
4. **行情上游**：不阻塞 TTFB（Suspense 隔离），但冷 isolate 的价格区仍要等
   上游（CoinGecko 在 Workers 出口不可用），首屏价格可能晚到 4 秒。
5. **沙箱测量噪声**：本轮 `cf:preview` 受并行轮次负载影响极大
   （health 对照 0.09 s → 4.6 s），本地 workerd 数字只能作定性参考。

## 7. 下一步部署后复测清单（给总协调人）

1. **部署本轮**（只需部署代码，无迁移、无需动 D1、无需改 Dashboard 配置）。
2. **线上复测（与基线同一方法、同 URL、相近时段）**：
   `curl` 5 次 `https://jb8-ai.tronglanh39.workers.dev/zh-CN`
   + 3 次 `/api/health`，记录每次 TTFB / total / 状态 / `cf-cache-status` /
   `Cache-Control`；第 1 次应为 `MISS`（或无此头），第 2 次起应为 `HIT`，
   HIT 的 TTFB 应明显 <1 s；把数字填进下表再判断目标是否达成。
3. **核对作用域**：`/zh-CN/apps`、`/zh-CN/platform/<slug>`、
   `/api/health` 不应带 `s-maxage`；9 个语言首页各自缓存、互不串味
   （抽查 `/en`、`/ar` 的头与内容）。
4. **核对后台可见性**：在后台改一处首页可见内容（如轮播排序或文案），
   保存后 60 秒内线上应可见（边缘缓存 TTL）；确认无超过 60 秒的陈旧。
5. **（彻底方案，需用户配合）R2 ISR 缓存**：Dashboard 启用 R2
   （Storage & databases → R2 → Enable R2，需绑付款方式，免费额度内 $0；
   A 轮已确认账号尚未启用），新建**独立桶**（如 `jb8-ai-isr-cache`，
   不要复用 A 轮的 `jb8-ai-uploads`），再改 `open-next.config.ts`：
   ```ts
   import { defineCloudflareConfig } from "@opennextjs/cloudflare";
   import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
   // 另需：queue（DO 队列）、tagCache（d1NextTagCache，供 revalidatePath 用）
   export default defineCloudflareConfig({
     incrementalCache: r2IncrementalCache,
     queue: doQueue,
     tagCache: d1NextTagCache,
     enableCacheInterception: true,
   });
   ```
   并在 `wrangler.toml` 加对应的 R2 绑定与 DO 绑定（与 A 轮的上传绑定区分开）。
   部署后验证：响应头出现 `x-opennext-cache: HIT`，`revalidatePath` 仍能立即
   失效，后台改动不再依赖 60 秒 TTL。
6. **（可选，需先验证）`generateStaticParams`**：在 `[locale]` 布局加 9 语言
   静态参数；部署后必须验证预渲染 HTML 会随 `revalidate=60` 刷新、
   且后台改动能生效，确认无“构建期种子数据冻结”再保留，否则回退。
7. **（可选）`system_settings` 单查询批量取**：若部署后 MISS 的 TTFB 仍高，
   且确认远程 D1 往返是主因，再把品牌主题/语言设置/轮播分类/奖励分类/
   市场配置 7 个键合并为一次 `WHERE key IN (...)` 查询。

## 8. 附：改动文件与未改动声明

- 改了 3 个文件：
  - `next.config.ts`（首页 `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`，附在已有安全头规则之后）；
  - `app/[locale]/layout.tsx`（元数据与布局查询并行化，消除一次重复语言设置读取）；
  - `app/[locale]/(home)/page.tsx`（专题卡片查询并入主 `Promise.all`）。
- 没改：`package.json`、`wrangler.toml`（A 轮 R2 绑定原样）、`open-next.config.ts`、
  `lib/market.ts`、`lib/chains/*`、任何含 upload/r2 的文件、发帖图片组件、
  MFA 路由与测试（并行轮次所有）。未部署、未写线上 D1、未 commit/stash/reset。
- 临时副本 `~/workspace/jb8-ttfb-before` 与 `~/workspace/jb8-ttfb-after`
  （含各自的 `.next`、`.open-next`、`.wrangler` 本地 D1）是测量用的隔离沙箱，
  报告交付后删除，不作为交付物。
