# Fun Web 调研与 Logo 核验（B 组，2026-11-27）

Fun Web 分类补齐的 8 家站点：官网、品牌事实、Logo 来源与处理。
Logo 口径（用户 2026-11-27 20:40 定）：**官方为准，同时二次设计**——能取到
官方发布的 Logo 资源时优先使用官方（逐家核对品牌色、字标、图形与官方一致，
不得 AI 伪造商标）；官方资源取不到时用与官方品牌身份一致的 JB8.ai 二次设计
顶上（统一容器与呈现方式不变）。种子数据 `logo_kind` 按实际来源如实记录。

## 1. 站点核验表

| 站点 | slug | 官网（国际站） | 品牌事实（已核实） | Logo |
|---|---|---|---|---|
| MissAV | `missav` | https://missav.ws | 免费日本成人视频流媒体，10 万+ 视频，每日更新 HD；按番号 / 女优 / 厂商搜索；多语言界面；无需注册。起源可追溯至 ThisAV（2009，香港）。 | 二次设计 `jb8`：官方未公布 Brand Kit / Logo 资源；粉色 `#F472B6` 为 JB8.ai 自选配色（呼应官网淡粉色调），非官方品牌色。 |
| Pornhub | `pornhub` | https://www.pornhub.com | 2007 年 5 月 25 日上线，蒙特利尔；Aylo 旗下；全球访问量最高的成人视频站（2026 年 10 月全球第 26 位）；免费专业 + 业余视频，用户上传，可选注册，Premium 订阅。 | 官方 `official`：黑底 + 白色 "Porn" + 橙色 `#F7971D` "hub" 块。品牌色 `#F7971D`（取自资产本身；LogoHub 另引 `#FF9900`）。 |
| XVideos | `xvideos` | https://www.xvideos.com | 2007 年 3 月 1 日创立于巴黎（Stéphane Pacaud），捷克公司 WGCZ Holding；全球最大成人视频分享站之一；免费用户上传 + 专业视频。 | 官方 `official`：2023 版字标，黑色文字 + 红色 `#E1351F` X。深色站底用官方白色变体（白字 + `#E1351F`）。品牌色 `#E1351F`。 |
| XNXX | `xnxx` | https://www.xnxx.com | 1997 年上线；现存最老的成人视频分享站之一；免费视频、多分类、可选账号、去广告高级版。 | 官方 `official`：PNG 字标，蓝色（主色采样 ≈ `#68A3FE`）+ 白字。文件为 PNG，存为 `xnxx.png`，`logo_path` 须显式指向 `.png`。 |
| xHamster | `xhamster` | https://www.xhamster.com | 总部塞浦路斯利马索尔；成人视频分享 + 流媒体、直播、图片、社交功能；免费，可选 Premium。**创立年份有争议（2005 vs 2007），内容中不写年份。** | 官方 `official`：Commons 只有浅色版（深灰 `#4c4c4e` 文字 + 红 `#e14449` X，深色底不可见）。按品牌自有深色呈现（官方 Instagram @xhamster9848：白字 + 红 X 黑底）做深色适配：仅改两处 `#4c4c4e` → `#FFFFFF`，图形不动。 |
| Brazzers | `brazzers` | https://www.brazzers.com | 蒙特利尔高级成人影视工作室与网络，Aylo 旗下；订阅制，自制工作室视频覆盖 30+ 关联站。**创立年份有争议（Wikipedia 信息框 2004 vs 多数来源 2005），内容中不写年份。** | 官方 `official`：Commons 只有浅色版（黑字 + 黄色 `#fbcb29` ZZ）。深色适配：仅改两处样式 `fill:#000000` → `fill:#FFFFFF`（组 `id="#000000ff"` 不动），图形不动。 |
| JavDB | `javdb` | https://javdb.com | 日本成人视频数据库 / 目录，2013 年建站（域名注册 2013-06-19）；可检索发行索引（元数据、封面、标签、用户评分），含磁力链信息；免费浏览。 | 二次设计 `jb8`：官方未公布 Brand Kit / Logo 资源（官网 favicon 请求被拦截）；蓝色 `#3273DC` 为 JB8.ai 自选配色，非官方品牌色。 |
| OnlyFans | `onlyfans` | https://www.onlyfans.com | 2016 年创立于英国（Fenix International Ltd）；创作者订阅平台，创作者发独家内容、粉丝付费订阅；亦有非成人创作者；创作者与订阅者须 18+ 并通过身份验证。 | 官方 `official`：官方品牌资源包（static.onlyfans.com）发布的字标；品牌蓝 `#00AFF0`（资产内用 `#00AEEF` / `#008CCF`）。 |

## 2. 官方 Logo 下载与校验

来源均为 Wikimedia Commons / Wikipedia（文件页注明来源为官网、作者为品牌方），
2026-11-27 下载于 `/tmp/funweb-logos/`，`file` 校验均为有效 SVG / PNG。
原始文件 SHA-256（深色适配前）：

| 文件 | SHA-256 |
|---|---|
| `pornhub.svg`（1,518 B） | `5703cf7b04801473003dfb511ee3dc799f8f32a249a695d6166988ff354082bd` |
| `xvideos-white.svg`（3,004 B，白色变体） | `37072cc5e04f5738ca5f4caf44a0469319de146e0d92d434bf08724f9cf4d31c` |
| `xvideos.svg`（2,907 B，黑色变体，未采用） | `6404681dd6443adbcd1cd31349726858e20bcbb405149633b58e371c433688b3` |
| `xnxx.png`（48,480 B，524×100 RGBA） | `ba9426365ba32f21031bcbca66c48e15e284f18d7151ccc8e61e2d58897333c6` |
| `xhamster.svg`（10,550 B） | `5de01c8b1da90d82dacbc835e70281a7e99a5c6697184cd8a6a5c58a4b21ffcd` |
| `brazzers.svg`（11,068 B） | `fa825ee24f2700d66a357187a64e1b685ce3f840cf361d8fc1025b86af5a14e3` |
| `onlyfans.svg`（6,840 B） | `c9245be0d1b7cc28a7c8fa6c3a03e944ec8c732752ecb5f89535983d31d575de` |

深色适配（仅两处，图形 / 路径 / 其余填色一字不动）：

- `xhamster.svg`：`#4c4c4e` ×2 → `#FFFFFF`（深灰字标改白字，红 X `#e14449` 不变）。
- `brazzers.svg`：样式 `fill:#000000` ×2 → `fill:#FFFFFF`（黑字改白字，黄 ZZ `#fbcb29`
  不变；组 `id="#000000ff"` 保留，未触动）。
- `xvideos.svg`：直接采用官方白色变体文件（`xvideos-white.svg`），无改动。
- `pornhub.svg` / `onlyfans.svg` / `xnxx.png`：原样采用，无改动。

二次设计（480×160 品牌牌样式，沿用 `docs/BRAND_ICONS_V3.1.md` 与 `thrill.svg`
结构：渐变 `id="g"` + `<g transform="translate(28 28)">` 几何图形 + Arial Bold 白字字标）：

- `missav.svg`：放大镜图形（按番号 / 女优搜索是该站标志功能）+ 字标 MissAV，
  渐变 `#F472B6` → `#F9A8D4`。
- `javdb.svg`：三层索引卡片图形（数据库 / 目录）+ 字标 JavDB，渐变 `#3273DC` → `#60A5FA`。
- 两文件均在注释中注明“JB8.ai 二次设计、配色为自选、非官方品牌色”。

## 3. 需注意的事实点

- **MissAV 域名史（不写入站内描述，仅备查）**：`missav.com` 已于 2025 年 1 月被
  美国法院裁定没收（FANZA 4.5M 美元缺席判决，大规模版权侵权）；当前主域名为
  `missav.ws`，另有 `missav.live`、`missav.ai`。站内描述只写服务事实，不写域名纠纷。
- **创立年份争议**：xHamster（2005 vs 2007）、Brazzers（2004 vs 2005）——
  站内文案一律不写年份，只写地点与业务事实。
- **Affiliate**：8 家均无公开通用 Affiliate 申请入口（OnlyFans 的创作者推荐
  计划不对普通导流站开放），种子数据 `affiliate_url` 留空，详情页只显示
  “官方网站”按钮，不编造佣金宣称。
- **合规**：全部 8 家均为 18+ 成人内容；详情页设合规区、卡片与详情页设 18+ 徽章、
  FAQ Q2 为 18+ 合规问答；成人内容在部分地区受限或被禁止，文案统一提示遵守
  当地法律法规。
- **官网可打开性**：本组无 live browser，未直接打开各站首页核验；间接依据为
  2026 年实测类评测来源（PornMeter 2026-08 实测 missav.ws 首页；PornVerdict
  2026-08-10 实测）与 Wikipedia 信息框官方域名。**上线前须由总协调人做一次
  live browser 复核**。
- **渲染核验**：本环境无 SVG 渲染器（无 rsvg / inkscape / chromium /
  cairosvg），Logo 只做了 XML 结构 + 填色校验，未做像素级渲染检查；
  **上线前须做一次渲染目视检查**（尤其 xhamster / brazzers 深色适配后）。

## 4. 内容与数据

- 内容源：`database/fun-web-content.json`（介绍 tagline + 描述 description，
  事实性、非露骨，9 语言）；种子：`database/seed-fun-web.sql`
  （`scripts/gen-fun-web-seed.py` 生成；8 平台行 + 72 翻译行 + 216 FAQ 行，
  `INSERT OR REPLACE` 幂等；`default_rating=5.0`；`sort_order` 10–80，
  fun-web 分类内唯一；分类行 `fun-web` 由种子自行补种，
  `seedIfEmpty` 只种 cex/dex/casino 三类）。
- 新增界面文案：`docs/i18n-patch-b.json`（`platform.adultOnlyBadge`、
  `platform.officialLogoNote`、`platform.funWebComplianceTitle`、
  `platform.funWebComplianceBody`、`platformCard.adultOnly`；
  另改写 `brand.intro` 以反映官方 Logo 与二次设计并存）。
- 前台：分类页有数据即自动脱离 Coming Soon 空状态（按 `items.length === 0`
  条件渲染，无需改代码）；卡片 18+ 徽章、详情页 18+ 徽章 + 合规区 +
  官方 / 二次设计区分说明、品牌页纳入 fun-web 分类。

## 5. Round-2 调整（B 组，2026-11-27 23:28 用户决定）

保留 5 家成人视频站（MissAV、Pornhub、XVideos、XNXX、xHamster），
软删除 Brazzers、JavDB、OnlyFans，新增 ESLive 体育赛事直播站。
迁移为 `database/migration-015-funweb-adjust.sql`（任务原文指定 015；
B 组初版曾暂编号 020 以避让当时 A 组的 015，F 组集成时按总协调人最终定号：
B 组 015、A 组 020。应用顺序注意：重建复制 `default_review_count` 列，
前置要求 migration-017 已应用，故实际应用顺序为 017 → 015 → 016 → 018 →
019 → 020，唯一偏离编号顺序处）。

### 5.1 下线三家

- `platforms` 行软删除（`active=0` + `deleted_at`，数据保留备查）；
  `platform_faqs` / `platform_rewards` / `platform_announcements` /
  `platform_detail_sections` 关联行硬删除（这几张表无 `deleted_at` 列）；
  翻译行、评价、点击历史保留（与 migration-010 GMGN 同款口径）。
- 内容源 `database/fun-web-content.json` 与种子 `database/seed-fun-web.sql`
  同步移除三家，重跑种子不再复活；品牌牌文件
  `public/platforms/{brazzers,javdb,onlyfans}.svg` 保留在仓库备查，
  前台不再引用。
- 前台查询均带 `active = 1 AND deleted_at IS NULL`，三家不再出现在列表、
  详情、搜索、轮播（轮播分类范围本就只有 cex/dex/casino，见 migration-020-home-order-carousel-rewards.sql）。

### 5.2 ESLive（体育赛事直播，非成人站）

- slug `eslive`，分类 fun-web，`sort_order` 60，`default_rating=5.0`，
  `is_adult=0`（不加 18+ 徽章，不显示成人合规区，改显示体育直播合规区）。
- 介绍（用户原文，"实习"为"实时"之误）：「高清无延迟，实时全球体育赛事
  直播，无广告，多语种直播源！」九语言精准翻译；描述两句事实性文案，
  仅用用户提供的信息（直播 + 试用规则），九语言；每语言 3 条 FAQ，
  Q2 为体育直播合规问答（不含 18+），Q1 答案即描述，Q3 沿用既定评价问答。
- 奖励 9 行（`platform_rewards`）：用户提供的活动信息——「实时全球体育
  蓝光直播，无广告；新用户验证邮箱免费试用 1 小时；验证 Telegram 免费试用
  12 小时」；`verified_by='用户提供'`，`verified_at='2026-11-27'`，
  `source_url` 留空（信息来自用户，非网页），`status='pending_verification'`
  （官网未核实，绝不写成已核实），`cta_label` 留空（待核实不放强促销按钮）。
- 官网 URL：**留空，未核实到可信官网，绝不编造**。联网核查（2026-11-27）：
  唯一同名站是 `eslive.tv`——电竞赛程/直播站（CS、LoL、Dota 等赛程与回放，
  首页实测 2026-11-27），与用户所述「全球体育赛事直播 + 邮箱/Telegram
  免费试用」不符，不能认定为同一站；另无其他可信的 ESLive 体育直播官网。
  Affiliate 入口同样未核实到，留空。**上线前须由总协调人做一次 live
  browser 复核**：确认用户所指 ESLive 的真实官网后，再由后台补填链接。
- Logo：用户上传图 `~/workspace/user/files/1000006690_0_sk10.png`
  （实为 JPEG 数据，514×152，黑底红 "ES" + 白 "LIVE"，左有红绿蓝三角
  播放标），像素原样转存为真 PNG `public/platforms/eslive.png`
  （SHA-256 `337b4cfbf186575b53f0509760c303c852a59cf7e9ca8d49bbdd6db6e5b60a3e`）。
  品牌红 `#E60F28` 为图中红字像素实测均值 (230,15,40)。
  `logo_kind='user'`（用户提供）：既非官方 Brand Kit 资源、亦非 JB8.ai
  二次设计；为此 migration-015 重建 `platforms` 表，把 CHECK 扩为
  `('jb8','official','user')`，管理后台与前台同步接受 `user`。
- 渲染核验：本环境无 PNG 渲染目视条件，只做了文件格式 + 尺寸校验；
  **上线前须做一次渲染目视检查**（黑底图在深色卡片/浅色奖励卡上的呈现）。

### 5.3 is_adult 列与前台接线

- migration-015 新增 `platforms.is_adult INTEGER NOT NULL DEFAULT 0`，
  5 家成人站置 1，ESLive 置 0，其余三类默认 0；重建完整复制截至
  migration-017 的全部列与两个索引（016/018/019 均未向 platforms 加列）。
- 卡片 18+ 徽章、详情页 18+ 徽章与成人合规区改以 `isAdult` 为准，
  不再以 `category='fun-web'` 一刀切；fun-web 非成人站显示体育直播合规区
  （新文案 `platform.sportsComplianceTitle` / `sportsComplianceBody`，九语言）；
  Logo 说明分三路（官方 / 用户提供 / 二次设计，
  新文案 `platform.userLogoNote`，九语言）。
- 后台对应：`/admin/platforms` 可编辑成人标记与 Logo 来源（含 `user` 选项，
  官方/用户提供均须填来源说明）；官方链接可留空（官网未核实不编造，
  但后台保存 ESLive 时不再被"官方链接不能为空"挡住）。
