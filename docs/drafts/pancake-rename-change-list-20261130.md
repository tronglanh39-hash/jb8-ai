# Pancake 改名 — 逐文件改法清单（2026-11-30）

> 只读核查后写成的新文件。**不要直接按行号硬改**：9 个目标文件当前正被另一修复 lane 改动（git status 为 M），行号是 2026-11-30 约 15:30 的快照；应用前必须按“旧值”逐项 grep 复核，旧值对不上就停下找主协调人。
>
> 已拍板（不用再确认）：品牌改成 **Pancake**，用新标上线；**slug 保持 `pancakeswap` 不变**；上线用 `https://pancake.xyz`（实测：`pancake.xyz` 返回 200；`pancakeswap.finance` 返回 302 到 `https://pancake.xyz/`，不是 301）。
>
> 已就绪的准备（本次新建，不动线上）：
>
> - 迁移：`database/migration-055-pancake-rebrand-20261130.sql`（5 条 UPDATE，见 §0）
> - 新 Logo：`public/platforms/pancakeswap.png`（900×170，透明底，实测亮度 215.8，四角 alpha 均为 0，sha256 `8c342d33601293d2060fd5e15304d1be76182fbf3eea80ce2e304682baa8924c`）
> - 台账登记：`docs/MIGRATION_QUEUE_20261130.md` 末尾已追加 055 登记行
> - 本清单：`docs/drafts/pancake-rename-change-list-20261130.md`
>
> 应用条件：修复 lane（agent bfb43364）空闲后，由主协调人应用；不部署 staging/正式站、不写 D1、不跑 `wrangler d1 export --remote`（准备阶段已做完，见 §0）。

## §0 已准备好的两件东西（应用时直接用，不用重做）

### 0.1 迁移 055（已写好，只待执行）

`database/migration-055-pancake-rebrand-20261130.sql`，5 条语句（执行走主会话部署流程）：

1. `platforms` 行：`name`/`brand_name` → `Pancake`，`official_url` → `https://pancake.xyz`，`brand_color` → `#FFA158`，`logo_kind` → `official`，`logo_source` → 官网 CDN 说明，`updated_at` 重打。
2. `platform_translations`：`name='PancakeSwap'` 的行 → `Pancake`。
3. `platform_rewards`：`title` 中 `PancakeSwap` → `Pancake`（REPLACE）。
4. `platform_faqs`：`question` 中 `PancakeSwap` → `Pancake`（REPLACE）。
5. `glossary`：`term='PancakeSwap'` → `Pancake`。

本地临时 sqlite 库实测（`/tmp` 临时库，方案见验证日志 `~/workspace/pancake055-work/verify055b.log`，库本身已随 `/tmp` 清理而销毁）：

| 预检 | 实测值 |
|---|---|
| (a) `platforms` pancakeswap 行 | `name='PancakeSwap'`、`brand_name=''`、`official_url='https://pancakeswap.finance'`、`brand_color='#7C5CFF'`、`logo_kind='jb8'` |
| (b) `platform_translations` 中 `name='PancakeSwap'` | **7 行**：ar / en / es / fr / ja / ko / th 各 1 行；**zh-CN / zh-TW 为 0 行**（见 §5 差异 5） |
| (c) `platform_rewards` 标题含 `PancakeSwap` | **9 行**（9 语言各 1） |
| (d) `platform_faqs` 问题含 `PancakeSwap` | **18 行**（9 语言 × Q1/Q2；Q3 不含品牌名） |
| (e) `glossary` 中 `term='PancakeSwap'` | **0 行**（见 §5 差异 4） |

055 两遍执行（逐条行数）：第一遍 `[1, 7, 9, 18, 0]` 合计 35 行；第二遍 `[1, 0, 0, 0, 0]` 合计 **1 行**——不是 0，见 §5 差异 3（仅 `platforms.updated_at` 重打时间戳，业务值已收敛）。执行后复核：(a) `Pancake / Pancake / https://pancake.xyz / #FFA158 / official`；(b) `name='Pancake'` 7 行、`'PancakeSwap'` 0 行；(c)(d) 含 `PancakeSwap` 0 行。

### 0.2 新 Logo PNG（已渲染好，只待接线）

源文件 `docs/drafts/pancake-new-logo-20261130/pancake-lockup-light.svg`（白字锁形，官方 CDN 文件拼合：`nav-logo-mark.svg` 新兔子头 + `footer-logo-wordmark.svg` 白字）。渲染工具：本环境无 resvg / cairosvg（二者均不可用，已查），复用 sharp（libvips + librsvg，仓库 `node_modules` 已有）渲染；SVG 为纯路径无 `<text>`，librsvg 渲染无失真风险。实测：**900×170**（viewBox 142.435×26.94，比例 5.2886，900/5.2886 ≈ 170.2 → 170），透明底，不另加留白；四角 alpha 均为 0；不透明像素 Rec.709 平均亮度 **215.8**；主色白（240,240,240）+ 橙（240,160,80 ≈ `#FFA158`）+ 深棕（80,32,0 ≈ `#502600`），与源 SVG 填色一致。文件已在 `public/platforms/pancakeswap.png`，不要重新渲染。

---

## §1 代码（8 处）

### 1.1 `lib/data/platforms.ts`（约 L216–229，当前 M，应用前复核）

旧值（已核对）：

```ts
    slug: 'pancakeswap',
    brandColor: '#1FC7D4',
    name: 'PancakeSwap',
    ...
    officialUrl: 'https://pancakeswap.finance',
```

改三处，别的不动（`slug`、`category: 'dex'`、`tagline`、`description`、`chains` 均无品牌名，不动）：

- `name: 'PancakeSwap'` → `name: 'Pancake'`
- `brandColor: '#1FC7D4'` → `brandColor: '#FFA158'`
- `officialUrl: 'https://pancakeswap.finance'` → `officialUrl: 'https://pancake.xyz'`

### 1.2 `lib/data/brands.ts:59`

旧值：

```ts
  pancakeswap: { color: "#1FC7D4", displayColor: "#1FC7D4", owner: "PancakeSwap（去中心化项目）", mark: "P", verified: "官方网站 pancakeswap.finance 已核验；品牌青色 #1FC7D4 为公开品牌色。" },
```

新值（按同文件其他行口径推导：`color`/`displayColor` 同取公开品牌色，`verified` 写“官网 + 品牌色 + 公开品牌色”）：

```ts
  pancakeswap: { color: "#FFA158", displayColor: "#FFA158", owner: "Pancake（去中心化项目）", mark: "P", verified: "官方网站 pancake.xyz 已核验；品牌橙 #FFA158 为公开品牌色。" },
```

`mark: "P"` 不变。

### 1.3 `lib/d1.ts:141`（术语表种子，当前 M，应用前复核）

`glossary` 数组中的 `"PancakeSwap"` → `"Pancake"`（该数组内仅此一处）。注意：这是**生产库 glossary 行的种子来源**（`INSERT OR IGNORE`）；已落库的旧行靠 055 第 5 条改，代码改动只影响今后新库播种，两处都要做，缺一不可。

### 1.4 `lib/translate.ts:90`（FALLBACK_GLOSSARY，当前 M，应用前复核）

`FALLBACK_GLOSSARY` 数组中的 `"PancakeSwap"` → `"Pancake"`（仅此一处；注释“与 lib/d1.ts 种子一致”仍成立，改完两边仍一致）。

### 1.5 `lib/logo-manifest.ts`（计数 + 条目迁移）

`logoManifestCounts()` 是从条目实时计算的，改条目后计数自动跟上；以下注释行须手工同步：

| 位置 | 旧值 | 新值 |
|---|---|---|
| L7 | `状态：ready 29 / quality_insufficient 12 / restricted 2。` | `状态：ready 30 / quality_insufficient 12 / restricted 1。` |
| L22 | `29 张 ready 全部真透明` | `30 张 ready 全部真透明` |
| L30–31 | `restricted = 使用受限，Paradex（Media Kit 禁止用于自有产品）与 PancakeSwap（2021 版旧 kit、品牌已更名 Pancake，新锁形未取得、绝不伪造）保持现有 JB8 二次设计 SVG，官方素材仅存档。` | `restricted = 使用受限，仅 Paradex（Media Kit 禁止用于自有产品）保持现有 JB8 二次设计 SVG，官方素材仅存档；Pancake 已于 2026-11-30 改用官方新锁形 PNG 上线，不再受限。` |
| L59 | `// ---- ready 29 ----` | `// ---- ready 30 ----` |
| L102 | `// ---- restricted 2：保持现有 JB8 二次设计 SVG，官方素材仅存档 ----` | `// ---- restricted 1：保持现有 JB8 二次设计 SVG，官方素材仅存档 ----` |

条目迁移（删旧 L103 restricted 条目，在 ready 区按字母序插入，位于 `mexc`（L81）与 `phemex`（L82）之间）：

删：

```ts
  pancakeswap: { slug: "pancakeswap", width: 900, height: 140, luminance: 47, luminanceClass: "dark", background: "transparent", surface: "light", status: "restricted", note: "官方文档包仍分发 2021 版 kit；品牌已更名 Pancake 并换新 logo，新锁形未从官方渠道取得，绝不伪造；旧版不得作为现品牌上线" },
```

增（`luminance: 216` 为实测 215.8 按同文件整数口径取整；`luminanceClass: "white"` 白字锁形；`surface: "dark"` 白字深底直接用，不垫白瓷砖，即 `logoNeedsLightChip` 为 false；`background: "transparent"`）：

```ts
  pancakeswap: { slug: "pancakeswap", width: 900, height: 170, luminance: 216, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "官方新锁形：Pancake 官网 CDN assets.pancakeswap.finance/web/homepage-v4/ nav-logo-mark.svg（新兔子头）+ footer-logo-wordmark.svg（白字）拼合；public/platforms/pancakeswap.png 900×170，亮度 215.8，白字需深色底；旧 JB8 二次设计 SVG 已归档 docs/archive/pancakeswap-jb8-secondary-20261129.svg" },
```

`resolveLogoPath` 不用改：`status === "ready"` 即返回 `/platforms/pancakeswap.png`（L116–118 已核对）。

### 1.6 `lib/logo-dims.ts:67`

```ts
  "pancakeswap": [900, 140],
```

→

```ts
  "pancakeswap": [900, 170],
```

与实测 PNG（900×170）一致。

### 1.7 `app/api/affiliate/click/route.ts:80`（OFFICIAL_URLS 兜底，当前 M，应用前复核）

```ts
  pancakeswap: "https://pancakeswap.finance",
```

→

```ts
  pancakeswap: "https://pancake.xyz",
```

L45 `PLATFORM_SLUGS` 集合中的 `"pancakeswap"` 是 slug，不变。

### 1.8 `public/platforms/pancakeswap.svg` → 归档（移走，不删除）

文件已核对：914 字节，JB8.ai 二次设计（`<svg … aria-label="PancakeSwap — JB8.ai 二次设计品牌牌">`，注释 `JB8.ai 二次设计：原创几何图形，未复制官方图形商标`，480×160，青 `#1FC7D4` 叠盘 + `PancakeSwap` 文字）。`docs/archive/` 目前**不存在**，先建目录再移：

```bash
mkdir -p docs/archive
git mv public/platforms/pancakeswap.svg docs/archive/pancakeswap-jb8-secondary-20261129.svg
```

移走后全仓无代码引用旧路径（已扫：`.tsx` 零命中；`resolveLogoPath` 在 ready 状态下返回 `.png`，不再回退 `.svg`）。

---

## §2 种子（3 个文件，只改值，不改结构）

### 2.1 `database/seed.sql:40`（当前 M，应用前复核）

```sql
  ('pancakeswap', 'PancakeSwap', 'dex', 'AMM DEX on BNB Chain', '基于自动做市商机制的去中心化交易所，起源于 BNB Chain，提供兑换与流动性服务。', 'https://pancakeswap.finance', '', false, 12, true, ARRAY['BNB Chain', 'Ethereum', 'Arbitrum']),
```

→ `name` 改为 `'Pancake'`，`official_url` 改为 `'https://pancake.xyz'`；其余不动（`ARRAY[...]` / `public.` 前缀是该文件的 Supabase 方言，保持原样，不要“顺手”改）。

### 2.2 `database/seed-platform-rewards-20261127.sql:178–186`（9 行标题）

每行 `title` 中的 `PancakeSwap` → `Pancake`，其余字段（`body` / `terms` / `source_url` / `verified_at` 等）一律不动：

| locale | 旧标题 | 新标题 |
|---|---|---|
| zh-CN | `PancakeSwap 奖励活动` | `Pancake 奖励活动` |
| zh-TW | `PancakeSwap 獎勵活動` | `Pancake 獎勵活動` |
| en | `PancakeSwap Rewards Program` | `Pancake Rewards Program` |
| ko | `PancakeSwap 리워드 프로그램` | `Pancake 리워드 프로그램` |
| ja | `PancakeSwap リワードプログラム` | `Pancake リワードプログラム` |
| ar | `PancakeSwap برنامج المكافآت` | `Pancake برنامج المكافآت` |
| th | `PancakeSwap โปรแกรมรางวัล` | `Pancake โปรแกรมรางวัล` |
| es | `PancakeSwap Programa de recompensas` | `Pancake Programa de recompensas` |
| fr | `PancakeSwap Programme de récompenses` | `Pancake Programme de récompenses` |

**`source_url` 不动**：9 行的 `source_url` 均为 `https://docs.pancakeswap.finance/archive/archived-affiliate-program.md`（`verified_at` 2026-11-27），这是历史归档文档链接，不是现官网链接，改名不牵连它。**历史迁移不改**：线上现标题以 `migration-021-rewards-completion.sql:101–109` 的 UPDATE 为准（`PancakeSwap 奖励 / 獎勵 / Rewards / 리워드 / 特典 / مكافآت / รางวัล / Programa de recompensas / Programme de récompenses`，已结束口径），055 第 3 条的 REPLACE 在执行时覆盖线上行；不要去改 021。

### 2.3 `database/seed-platform-faqs.sql:312–338`（27 行，其中 18 格问题含品牌名）

每语言 Q1、Q2 的 `question` 中的 `PancakeSwap` → `Pancake`；Q3（`如何提交评价？` 等）与全部 `answer` 均不含品牌名，不动：

| locale | Q1 旧 → 新 | Q2 旧 → 新 |
|---|---|---|
| zh-CN | `PancakeSwap 是什么？` → `Pancake 是什么？` | `您是否可以使用PancakeSwap？` → `您是否可以使用Pancake？` |
| zh-TW | `PancakeSwap 是什麼？` → `Pancake 是什麼？` | `您是否可以使用PancakeSwap？` → `您是否可以使用Pancake？` |
| en | `What is PancakeSwap?` → `What is Pancake?` | `Can you use PancakeSwap?` → `Can you use Pancake?` |
| ko | `PancakeSwap이란 무엇인가요?` → `Pancake이란 무엇인가요?` | `PancakeSwap을(를) 사용할 수 있나요?` → `Pancake을(를) 사용할 수 있나요?` |
| ja | `PancakeSwapとは何ですか?` → `Pancakeとは何ですか?` | `PancakeSwapを利用できますか?` → `Pancakeを利用できますか?` |
| ar | `ما هي PancakeSwap؟` → `ما هي Pancake؟` | `هل يمكنك استخدام PancakeSwap؟` → `هل يمكنك استخدام Pancake؟` |
| th | `PancakeSwap คืออะไร?` → `Pancake คืออะไร?` | `คุณสามารถใช้ PancakeSwap ได้หรือไม่?` → `คุณสามารถใช้ Pancake ได้หรือไม่?` |
| es | `¿Qué es PancakeSwap?` → `¿Qué es Pancake?` | `¿Puedes usar PancakeSwap?` → `¿Puedes usar Pancake?` |
| fr | `Qu'est-ce que PancakeSwap ?` → `Qu'est-ce que Pancake ?` | `Peux-tu utiliser PancakeSwap ?` → `Peux-tu utiliser Pancake ?` |

---

## §3 测试（2 个文件，与 §1 同步）

### 3.1 `tests/logo-manifest-staging.test.ts`

| 位置 | 改法 |
|---|---|
| L3 注释 | `（ready 29 / quality_insufficient 12 / restricted 2）` → `（ready 30 / quality_insufficient 12 / restricted 1）` |
| L19 用例名 | `counts match the verified A-group inventory (29 / 12 / 2)` → `counts match the verified A-group inventory (30 / 12 / 1)` |
| L21–23 期望值 | `{ ready: 29, quality_insufficient: 12, restricted: 2 }` → `{ ready: 30, quality_insufficient: 12, restricted: 1 }` |
| L27–31 ready 用例 | 增加一行：`expect(resolveLogoPath("pancakeswap", "/platforms/pancakeswap.svg")).toBe("/platforms/pancakeswap.png");` |
| L34–39 restricted 用例 | 删除 pancakeswap 两行期望，只留 paradex：`expect(resolveLogoPath("paradex", "/platforms/paradex.svg")).toBe("/platforms/paradex.svg");` |
| L76–87 芯片用例 | 在 `false` 组（aster / jupiter / betfury 之后）增加一行：`expect(logoNeedsLightChip("pancakeswap", "/platforms/pancakeswap.svg")).toBe(false);`（白字锁形，深底直接用，不垫瓷砖） |

其余用例（quality-insufficient 列表、baked 背景断言、staging flag）不受影响。

### 3.2 `tests/search-fuzzy.test.ts:22`（fixture 改名）

```ts
  { slug: "pancakeswap", name: "PancakeSwap", category: "dex", tagline: "AMM DEX on BNB Chain", description: "An automated market maker DEX that started on BNB Chain, offering swaps and liquidity services." },
```

→ `name: "Pancake"`，其余字段不动（`description` 不含品牌名）。

期望值推导（已按 `lib/search.ts` 的 `tokenScore` + `DEFAULT_SEARCH_WEIGHTS` 逐项验算，`tokenScore` 取最先命中的最高级，不累加；同分按名称升序）：

| 用例 | 改名前结论 | 改名后 | 推导 |
|---|---|---|---|
| L84 `slugs("cake")` → `["pancakeswap"]` | 别名精确命中 | **期望值不变** | `PLATFORM_ALIASES`（`lib/search.ts:40`）`pancakeswap: ["cake"]` 不变，别名精确（alias 90）+ 整串精确加分（bonusExactQuery 1000）仍命中 |
| L114 `slugs("pancakswp")` 含 `pancakeswap` | 子序列命中 | **期望值不变** | `pancakswp` 是 slug 紧凑形式 `pancakeswap` 的子序列（subsequence 60）；新名 `pancake` 不含该子序列，但 slug 未变，仍命中 |
| L132–134 `slugs("swap")` → `["pancakeswap", "uniswap", "1inch"]` | PancakeSwap / Uniswap 名称命中在前 | **期望值不变，注释必须改** | 改名后 pancakeswap 由 **slug 子串**命中：`slug.includes("swap")` → substring 70 + 整串子串加分 bonusSubstringQuery 600 = 670，与 Uniswap 的名称子串 670 持平；同分按名称升序，`"Pancake" < "Uniswap"` 仍排第一；1inch 只是描述命中（text 30，无加分），仍最后。L132 注释 `// "swap"：PancakeSwap / Uniswap 是名称命中，1inch 只是描述命中，` 改为 `// "swap"：Uniswap 是名称命中，Pancake 是 slug 子串命中（slug "pancakeswap" 含 "swap"），1inch 只是描述命中，`，其余注释行不变 |

---

## §4 文档（6 个文件）

### 4.1 `docs/LOGO_REPLACEMENT_INVENTORY_20261130.md`

| 位置 | 旧值 | 新值 |
|---|---|---|
| L23 | `状态：✅ 可换 ready 29 家　⚠️ 质量不足 quality_insufficient 12 家　⛔ 受限未换 restricted 2 家` | `状态：✅ 可换 ready 30 家　⚠️ 质量不足 quality_insufficient 12 家　⛔ 受限未换 restricted 1 家` |
| L66（第 40 行） | `\| 40 \| PancakeSwap \| pancakeswap \| DEX \| ⛔ 受限未换 \| 900×140（19.23%） \| dark \| 官方文档包仍分发 2021 版 kit；品牌于 2026-11-29 前后宣布更名为 Pancake 并换新 logo，新锁形未从官方渠道取得，绝不伪造；旧版不得作为现品牌上线。 \|` | `\| 40 \| Pancake \| pancakeswap \| DEX \| ✅ 可换 \| 900×170（23.35%） \| white \| 官方 CDN 新锁形（nav-logo-mark.svg + footer-logo-wordmark.svg 拼合），白字，需深色底；public/platforms/pancakeswap.png 900×170，实测亮度 215.8。 \|`（170/728 = 23.35%，与表中 140/728 = 19.23% 同口径） |
| L83 | `- PancakeSwap：官方文档包仍分发 **2021 版 kit**；品牌于 2026-11-29 前后宣布更名为 Pancake 并换新 logo，新锁形未从官方渠道取得，绝不伪造；旧版不得作为现品牌上线。⛔ 受限未换。` | **整行删除**（只留 L82 Paradex 一条） |
| L90 | `29 家 ready 可直接接线；其中白字 14 家 + BetFury 必须只出现在深色底/深色卡上，浅色底禁用。` | 按清单实测改写，不要只 +1：清单实测 ready 的 `luminanceClass: "white"` 为 12 家、深底面（`surface: "dark"`）为 15 家；加 Pancake 后白字 13 家、深底面 16 家。另注意**既有出入**：清单的 12 与本文的“白字 14 家”本来就对不上，应用时以 `lib/logo-manifest.ts` 实测计数为准重写本行 |
| L91 | `12 家 quality_insufficient 与 2 家 restricted 不得直接上线，需先取得更好来源或用户另行决策；…` | `12 家 quality_insufficient 与 1 家 restricted 不得直接上线，需先取得更好来源或用户另行决策；…`（后半句不动） |

### 4.2 `docs/LOGO_REMAKE_PLAN_20261130.md`（⚠️ 任务书所说的“§6 第 2 项”不存在）

实测：全文 179 行，只有 §0–§5；§5 批次表只有第 1 批一行，文件在该行中断（未写完）。**不要凭空编一个 §6。** 最接近的正确改法是改 §2（PancakeSwap 专节）：

- §2.6（L约102–107，“更新（2026-11-30 13:26）：新锁形已拿到”）末尾追加：`2026-11-30 14:42 用户已决：用新标上线，品牌 Pancake，slug 保持 pancakeswap 不变；§2.5 的三选一不再待决。`
- §2.5（L约98–100，候选方案 ①②③）行尾加注：`（已决 2026-11-30：用新标上线，见 §2.6。）`
- §4.3 否决项（L约170）**不改**：`用错品牌（…或旧版品牌（BC.GAME 旧标、PancakeSwap 旧标）` 仍有效——旧版 PancakeSwap 标继续禁用，新标是唯一可用版本。

请主协调人确认“§6 第 2 项”所指；若指的是别的文档，在此登记后补改。

### 4.3 `docs/TRADEMARK.md:38`（当前 M，应用前复核）

旧值：

```
| PancakeSwap | Chain DEX | https://pancakeswap.finance | `#1FC7D4`（展示 `#1FC7D4`） | PancakeSwap（去中心化项目） | 官方网站 pancakeswap.finance 已核验；品牌青色 #1FC7D4 为公开品牌色。 |
```

新值：

```
| Pancake | Chain DEX | https://pancake.xyz | `#FFA158`（展示 `#FFA158`） | Pancake（去中心化项目） | 官方网站 pancake.xyz 已核验；品牌橙 #FFA158 为公开品牌色。 |
```

### 4.4 `docs/BRAND_CARDS.md:20`（当前 M，应用前复核）

旧值：

```
| PancakeSwap | Chain DEX | `#1FC7D4` | `pancakeswap.svg` | P |
```

新值：

```
| Pancake | Chain DEX | `#FFA158` | `pancakeswap.png` | P |
```

并在行后或表下加注：本行不再是 JB8.ai 二次设计，改走官方新锁形 PNG；旧 SVG 见 `docs/archive/pancakeswap-jb8-secondary-20261129.svg`。另注意：文档首部称“30 家平台品牌牌为 JB8.ai 直接二次设计”——此行退出后只剩 29 家为二次设计，应用时按表实测复核首部数字再决定是否同步改为 29，不要盲改。

### 4.5 `docs/BRAND_ICONS_V3.1.md`

| 位置 | 改法 |
|---|---|
| L68（DEX 表） | `\| PancakeSwap \| \`pancakeswap.svg\` \| 叠盘（三层椭圆盘 + 顶圆） \| \`#1FC7D4\` / \`#7CE7F0\` \| C \| 镜像构图；叠盘图形 \|` → `\| Pancake \| \`pancakeswap.png\`（官方新锁形） \| 官方兔子头 + 白字 lockup \| \`#FFA158\` / \`#502600\` \| — \| JB8 二次设计（叠盘）已退役，SVG 归档 docs/archive/pancakeswap-jb8-secondary-20261129.svg \|`（`#FFA158` 兔子橙、`#502600` 深棕描边，取自源 SVG 实测） |
| L138（§7 第 1 项） | `（重点：长名 \`PancakeSwap\` / \`Hyperliquid\` / \`TokenPocket\` 是否溢出、OKX 底板是否正常）` → `（重点：长名 \`Hyperliquid\` / \`TokenPocket\` 是否溢出、OKX 底板是否正常）`（Pancake 7 字母已是短名，不再是溢出风险） |
| L150（§8 文件清单） | `pancakeswap` 后加注 `（已归档，见 docs/archive/pancakeswap-jb8-secondary-20261129.svg）`；“31 个 SVG”是 V3.1 的历史动作记录，数字不动 |

### 4.6 `docs/LINK_FALLBACK_20261128.md`

- L58：`| pancakeswap | dex | https://pancakeswap.finance | 占位（官方域名 + jb8 UTM） | TRADEMARK.md |` → URL 改为 `https://pancake.xyz`，其余不动。
- L78 DEX 名单：`1inch、pancakeswap、gmx、…` 是 slug 列表，slug 未变，**不动**。

---

## §5 本次不改、不接的东西（已逐项核实，应用时不要“顺手”动）

| 位置 | 为什么不动 |
|---|---|
| 深色字标锁形 `docs/drafts/pancake-new-logo-20261130/pancake-lockup-dark.svg` 与 512 圆形图标 `pancake-logo.png` | 本次不接入，留在 drafts 目录（任务已定） |
| 奖励 `source_url`（9 行，`https://docs.pancakeswap.finance/archive/archived-affiliate-program.md`） | 历史归档文档链接，不是现官网链接；只改标题 |
| `lib/search.ts:40` 别名 `pancakeswap: ["cake"]` | 仍有效（CAKE 代币简称；slug 未变）；§3.2 已验算三处期望值均不受影响 |
| `lib/platform-i18n.ts:139`（pancakeswap 描述，7 语言） | 只有描述文本，不含品牌名，无需改 |
| `lib/data/tags.ts:327`（`pancakeswap: ["swap", "staking"]`） | 按 slug 挂标签，slug 未变 |
| `tests/i-group-rewards-completion.test.ts:216` | 只断言 `status === "ended"`、`body` 含 `已归档下线`、不含 `3%`，无标题断言 |
| 历史迁移 `migration-013 / 016 / 021`（含 021:101–109 的线上标题） | 永不改历史迁移；线上标题由 055 REPLACE 覆盖 |
| 历史研究文档（`docs/REWARDS_RESEARCH_20261127.md`、`docs/TOPIC_BANK_202612.md` 的 `P05｜PancakeSwap 评测` 选题、`docs/SITE_RESEARCH_20261128.md` 等） | 历史记录；选题是未来内容规划，不属本次改名范围 |
| `docs/drafts/pancake-new-logo-20261130/*.svg` 内的 `<g id="PancakeSwap">` | 官方文件内部图层 id，不要动官方文件 |
| `app/api/affiliate/click/route.ts:45` slug 集合 | slug 未变 |

---

## §6 与任务书不一致的现状（已如实记录，请主协调人定夺）

1. **REMAKE 计划无 §6**：`docs/LOGO_REMAKE_PLAN_20261130.md` 全文 179 行，只有 §0–§5；§5 批次表只有第 1 批一行且文件在该行中断。任务书“§6 第 2 项标记已决”无所指；本清单 §4.2 给出最接近的正确改法（§2.6 追加决议 + §2.5 标注已决），请确认。
2. **`platform_rewards` / `platform_faqs` 其实有 `updated_at` 列**：任务书称“三表无 updated_at 列”——核实：`glossary` 确实没有（只有 `term / protected / note`），但 `platform_rewards` 与 `platform_faqs` 在 `migration-006` 建表时即有 `updated_at`（011 重建后仍保留，021 等迁移也在写它）。055 原文不写这两个表的 `updated_at`，语句本身正确，无影响；仅纠正任务书的前提表述。
3. **055 第二遍不是 0 行变化，是 1 行**：第二遍 `[1, 0, 0, 0, 0]`——第 1 条 `UPDATE platforms … WHERE slug='pancakeswap'` 没有名字守卫，每次重跑都会重打 `updated_at`，计 1 行；其余 4 条均为 0 行，业务值已收敛。迁移是“状态幂等”，不是“字面 0 行”。若主协调人要求字面 0 行，需给第 1 条加守卫（如 `AND name <> 'Pancake'`），但那要改已写好的 055 文件——本次未改，请定夺。
4. **本地预检 (e) glossary 为 0 行**：仓库 SQL 里没有任何 `glossary` 种子（表是空的）；`PancakeSwap` 术语来自代码种子 `lib/d1.ts:141`（`INSERT OR IGNORE`），生产库应有该行。055 第 5 条在本地是 no-op，在生产库才是实改——语句正确，无需改。
5. **本地预检 (b) 为 7 行不是 9 行**：`migration-013` 只给 pancakeswap 写了 7 行翻译（en / ko / ja / ar / th / es / fr）；zh-CN / zh-TW 的翻译行在仓库任何 SQL 文件里都不存在（013 注释称“库里已有的行”——生产库有，本地配方里没有）。055 第 2 条按 `name='PancakeSwap'` 匹配，生产 9 行、本地 7 行都能覆盖，无需改。
6. **INVENTORY L90 “白字 14 家”与清单实测不符（既有出入）**：`lib/logo-manifest.ts` 实测 ready 中 `luminanceClass: "white"` 为 12 家、深底面 15 家；本文写“白字 14 家”对不上。加 Pancake 后应为白字 13 家、深底面 16 家；应用时按清单重算，不要只 +1。
7. **本地库搭建路线的三处既定偏离（均有文件内依据，已记入验证日志）**：(a) 015/017 顺序——`migration-015` 文件头明文要求实际顺序为 017 → 015（编号顺序跑 015 会因缺 `default_review_count` 列失败）；(b) `database/cms/migration-001-articles.sql` 须在 030 之前应用（030 文件头的前置要求），否则 030/038/052 失败；(c) `database/seed.sql` 是 Supabase 方言（`public.` 前缀、`ARRAY[...]`、`chains` 列在 D1 表结构中不存在），本地验证时做了机械转换（去 `public.`、去 `chains` 列、`ARRAY` 转 JSON 文本），另因该文件不写 `platforms.id`（本地会全为 NULL），补了一次 `id='seed_'||slug` 回填；以及 013/021/022 在种子后重放一次（种子重跑后 021 必须重放，是种子文件头的原话）。以上只影响本地验证库的搭建方式，不影响 055 本身；生产 D1 不走这条路。
8. **渲染工具**：resvg、cairosvg 在本环境均不可用（无二进制、无模块）；改用仓库已有的 sharp（libvips + librsvg）渲染，像素级验算通过（§0.2）。若主协调人要求 resvg 逐像素复核，可在有 resvg 的环境重跑比对。

---

## §7 应用后验收（主协调人执行）

1. `tsc --noEmit`（只读可跑；若报与 Pancake 无关的既有错误，如实记录，不要修——本次准备阶段未跑，因修复 lane 可能在构建）。
2. `vitest` 至少跑 `tests/logo-manifest-staging.test.ts` 与 `tests/search-fuzzy.test.ts`（期望：计数 30/12/1；`resolveLogoPath("pancakeswap", …)` → `.png`；`slugs("swap")` 仍为 `["pancakeswap", "uniswap", "1inch"]`）。
3. 执行 055 到目标库后复核 §0 的 5 条预检（执行后值）。
4. Staging 部署后实拍：首页/分类卡/品牌页的 Pancake 锁形（白字深底清晰、900×170 无变形）、跑马灯基线、详情页奖励标题（`Pancake 奖励活动` 等 9 语言）与 FAQ Q1/Q2。
5. 确认旧 SVG 已不在 `public/platforms/`（只剩归档件），且 `docs/archive/pancakeswap-jb8-secondary-20261129.svg` 在位。
