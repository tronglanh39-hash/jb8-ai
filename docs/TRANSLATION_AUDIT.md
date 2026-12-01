# JB8.ai 全站翻译审计报告（TRANSLATION_AUDIT）

- 审计日期：2026-11-26（重做；上一任审计员未留下结果，本文件为首次完整版）
- 审计员：全站翻译审计员（只审计、不改代码）
- 范围：全部 9 个语言（zh-CN / zh-TW / en / ko / ja / ar / th / es / fr）、全部用户可见页面与文案
- 代码基线：`~/workspace/jb8-ai`（Next.js 16.4.6 + React 19 + TS strict + Tailwind 4，Cloudflare Workers + D1 `jb8-ai`）
- 方法：
  - `python3` + 正则 `[\u4e00-\u9fff]` 扫描 `app/`、`components/`、`lib/` 全部 `.ts/.tsx`（去注释后，注释内中文不计入），共 **约 2,931 行**含中文代码行；其中用户前台 320 行、后台 1,235 行、API 路由 686 行、库 570 行、种子数据 118 行。
  - `python3` 逐 key 对比 9 个语言字典（`locales/*.json`，各 335 key、22 组）。
  - 逐一核对全部 `t(dict, path, fallback)` / `ov(page, key, fallback)` / `pick()` 调用的 key 是否真实存在于字典。
  - 只读查询本地 D1（`.wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite`，只读模式打开，未写库）；核对 `database/*.sql` 表结构与 `lib/*` 的翻译回退链。
  - 未跑构建、未部署、未写数据库。

## 结论总览

| 指标 | 结果 |
|---|---|
| 分组后问题总数 | **34 组**（见下文 A-01…D-08） |
| 用户前台硬编码中文代码行（去注释） | **320 行**（`app/[locale]` 304 行 + `components` 16 行） |
| 字典缺 key 总数 | **0**（9 语言 × 335 key，22 组，key 完全一致） |
| 代码层缺失的字典 key（`t()` 永远走中文 fallback） | **5 个**，6 处调用，全部在平台详情页 |
| `t()` / `ov()` 中文 fallback 调用 | 33 处（其中 6 处必触发，其余多为字典已覆盖的死 fallback 或 `site_texts` 为空时的兜底） |
| 用户上报症状的根因 | 已确认：见 A-01（FAQ 全中文硬编码）+ A-02（`platform.*` key 不存在）+ A-05（简介回退中文）；“User reviews 下方中文”主要是用户评价正文（UGC，不翻译是预期行为）与中文错误提示混杂 |

**最核心的判断：字典本身已经修好了（0 缺 key，`getDictionary` 回退也不再漏中文），漏翻集中在三个地方——(1) 根本没走字典的硬编码中文（用户中心、法律页、品牌页、平台详情页 FAQ/分类/披露文案）；(2) 走了 `t()` 但 key 在字典里不存在（平台详情页 5 个 key）；(3) 数据库内容只有中文且前端无翻译回退或根本不读翻译表（平台 FAQ/公告/奖励、通知、广告/弹窗文案、官方帖）。**

## 最严重的 10 处

1. **A-01 平台详情页 FAQ 三问三答全中文硬编码**（`app/[locale]/platform/[slug]/page.tsx:210-224`）——用户上报的原症状；8 个非中文语言全中；且前端根本不读 `platform_faqs` 表，后台填了翻译也不显示。
2. **A-02 平台详情页 5 个 `platform.*` 字典 key 不存在**（同文件 173/178/192/194/198/240）——“前往平台 / 官方网站 / 平台公告 / 暂无公告。/ 相关平台”在**全部 9 个语言**下都显示中文 fallback。
3. **B-01 用户中心 `client.tsx` 全中文**（`app/[locale]/account/client.tsx`，56 行）——登录/注册/改密/会话/通知/注销全部中文，完全没接字典；8 个非中文语言全中。
4. **B-02 用户中心 `page.tsx` 标题三元表达式**（`app/[locale]/account/page.tsx:55,60`）——ko/ja/ar/th/es/fr 六个语言直接拿到简体中文“用户中心 / 登录 JB8.ai”。
5. **C-01 法律页 6 篇全文硬编码中文**（`app/[locale]/legal/[page]/page.tsx:16-70`）——关于我们/服务条款/隐私政策/风险披露（含 18/21 岁年龄要求）/Cookie/免责声明，8 个非中文语言全中。
6. **A-08 平台公告区是假的**（同平台页 192-201）——永远只显示“暂无公告。”，从不查询 `platform_announcements` 表；奖励信息区（用户已要求的“奖励信息”卡片）页面上根本不存在。
7. **D-01 站内通知标题/正文只有中文**（`lib/user-auth.ts:167-168,271-272,443-444,472-473`）——欢迎/异地登录/改密/注销通知经 `NotificationBell` 原样展示给全部语言用户。
8. **A-10 评价提交失败提示中文**（`ReviewSection.tsx:165,172,213,221`）+ 评价 API 全中文错误串（`app/api/platform-reviews/route.ts:40-117`）——评价提交被限流/重复提交时，非中文用户看到中文报错。
9. **E-01 首页官方置顶帖中文直出**（`app/[locale]/page.tsx:277` + `lib/content.ts:726-786`）——官方帖无语言过滤、无翻译，英文首页也会出现中文帖标题/正文。
10. **F-01 弹窗广告 `popup_ad` 表无 locale 列**（`database/d1-schema.sql` 的 `popup_ad`；`lib/popup.ts:78`）——一条广告文案服务全部语言；广告位 `AdSlotClient` 的“了解更多 / 广告”按钮也是中文硬编码。

---

## A. 平台详情页（P0，优先级最高）

### A-01 FAQ 三问三答全中文硬编码
- 文件：`app/[locale]/platform/[slug]/page.tsx:210-224`
- 原文：
  - Q1 `"{platform.name} 是什么？"` / A1 `{platform.description || "…相关介绍由后台配置。"}`（:210-212）
  - Q2 `"如何访问 {platform.name} 官网？"` / A2 `"点击本页“官方网站”按钮前往…请自行核实网址与所在地区合规要求，谨防仿冒网站。"`（:216-218）
  - Q3 `"如何提交评价？"` / A3 `"在下方评价区选择 1–5 星并写下使用体验即可提交；评价须经审核通过后展示。"`（:222-224）
- 影响语言：全部 8 个非中文语言（zh-CN/zh-TW 不受影响）。
- 与用户上报症状的对应关系：**完全吻合**。Q1 答案取 `platform.description`——该字段经 `lib/platform-i18n.ts` 的 31 平台 × 7 语言直译表本地化（见 D-03），所以英文页 Q1 答案是英文；Q2/Q3 是写死中文，所以英文页 FAQ 呈现“第一题英文、后两题中文”。
- 建议修法：FAQ 文案进字典（新增 `platform.faq*` 组或复用 `platform_faqs` 表）；Q1 答案仍用本地化后的简介。注意：`platform_faqs` 表已存在于 `database/migration-006-platform-rewards.sql:44`（含 `locale` 列），但**前台代码没有任何地方读它**（仅 `lib/rewards.ts:148-187` 的通用读写函数引用表名，无用户页调用）。
- 附带：`lib/rewards.ts` 的 FAQ/公告读写函数存在，但平台页未调用；FAQ 的多语言后台管理入口与前台渲染需一起补。

### A-02 `platform.*` 组在字典里根本不存在（`t()` 永远走中文 fallback）
- 文件：`app/[locale]/platform/[slug]/page.tsx:173,178,192,194,198,240`
- 原文（fallback）：`"前往平台"`、`"官方网站"`、`"平台公告"`（aria-label 与 h2 各一次）、`"暂无公告。"`、`"相关平台"`
- 影响语言：**全部 9 个语言**（含 zh-TW——`locales/*.json` 22 组里没有 `platform` 组，`platform.visit/official/announcements/noAnnouncements/related` 5 个 key 全缺）。
- 建议修法：在 `locales/*.json` 补 `platform` 组 5 个 key（9 语言），或改走已有的 `apps`/`reviews` 组。核对方法：逐一核对全部 125 处 `t()/ov()` 调用后，仅此 5 个 key 缺失（其余文件的 `t()` key 均存在；搜索页的 `siteSearch.*` 是按组取词，不缺）。

### A-03 分类标签 `CATEGORY_LABEL` 中文硬编码
- 文件：`app/[locale]/platform/[slug]/page.tsx:34-35`
- 原文：`cex: "CEX · 中心化交易所"`、`dex: "Chain DEX · 去中心化交易"`（`casino: "Crypto Casino"` 是英文，无问题）
- 影响：面包屑（:115-121）与分类 chip（:144-146）在 8 个非中文语言下显示中文。
- 建议修法：改用字典已有的 `category` 组（`category.cex/dex` 9 语言齐全），与 `lib/apps-strings.ts` 的 `categoryLabel()` 一致。注意搜索页（`app/[locale]/search/page.tsx:24-30`）的同款表已是英文，无问题。

### A-04 面包屑与品牌牌说明中文硬编码
- 文件：同上 `:113,115,136,152-153`
- 原文：`aria-label="面包屑"`、`"首页"`、`alt="{platform.name} 品牌牌"`、`"品牌牌为 JB8.ai 二次设计（首字母标 + 文字字标 + 品牌主色点缀），不复制官方图形商标；平台名称与商标归各自权利人所有。"`
- 影响语言：8 个非中文语言。`alt` 文案应走字典 `platformCard.brandAlt`（9 语言齐全，`"{name} 品牌牌"` 模板已存在）。
- 建议修法：面包屑走 `apps.breadcrumb`（字典已有）；品牌牌说明进字典新增 key。

### A-05 简介缺失时的中文回退
- 文件：同上 `:161,212`
- 原文：`"{platform.name} 相关介绍由后台配置。"`
- 影响语言：8 个非中文语言（仅当某平台无简介时触发；当前 31 平台种子均有简介，主要风险在后台新增平台未填简介时）。
- 建议修法：进字典新增 `platform.noDescription` key；Q1 答案缺简介时同样处理。

### A-06 Affiliate 合作标识说明中文硬编码
- 文件：同上 `:183`
- 原文：`"推广链接含 Affiliate 合作标识，点击将通过本站合作链接跳转；本站不承诺任何收益，参与前请自行核实平台资质与所在地区合规要求。"`
- 影响语言：8 个非中文语言。
- 建议修法：进字典新增 key（与法律页 Affiliate 披露 `legal/[page]` 的中文原文对应，见 C-01）。

### A-07 公告区下方说明中文硬编码
- 文件：同上 `:201`
- 原文：`"平台公告由后台发布后在此展示；请以平台官网发布的信息为准。"`
- 影响语言：8 个非中文语言。建议修法：进字典新增 key。

### A-08 公告区从不读数据库（功能性缺失，不只是翻译）
- 文件：同上 `:192-201`；对照 `database/migration-006-platform-rewards.sql:61`（`platform_announcements` 表，含 `locale` 列）与 `app/api/platforms/[slug]/announcements/route.ts`（读接口已存在）
- 现状：公告区是静态写死的“暂无公告。”，不查询 `platform_announcements` 表；后台即使按语言发布了公告，前台也不显示。
- 影响语言：全部 9 个语言（功能缺失）。
- 建议修法：平台页按当前语言查询公告（回退链：当前语言 → en → zh-CN，与 `lib/rewards.ts:120-128` 的奖励回退一致）；无公告时显示本地化空状态。

### A-09 “奖励信息”区页面上不存在
- 文件：`app/[locale]/platform/[slug]/page.tsx`（全文无 `reward` 引用）
- 现状：`platform_rewards` 表（`migration-006:24`，`UNIQUE(platform_id, locale)`，含 `translation_status/fallback_locale/machine_translated`）与读接口（`app/api/platforms/[slug]/rewards/route.ts`）及 `lib/rewards.ts:120-139`（按语言取，缺失回退 en）都已存在，但**平台详情页没有渲染奖励信息的任何代码**。用户 2026-11-26 03:41/03:43 要求的“平台公告 → 奖励信息”替换（含小字“具体优惠以官方网站为准”，9 语言）尚未实施——设计稿待用户批准，见 MEMORY。
- 影响语言：全部 9 个语言（功能缺失）。
- 建议修法：按已批准的设计稿实施；奖励文案按语言取行，无当前语言行时回退 en（已有代码逻辑），小字进字典 9 语言。

### A-10 评价区（ReviewSection）中文错误提示与 API 中文报错
- 文件：`app/[locale]/platform/[slug]/ReviewSection.tsx:165,172,213,221`
- 原文：`setNotice(json.error ?? "提交失败")`、`setNotice("提交失败，请稍后重试")`、`setNotice(json.error ?? "回复失败")`、`setNotice("回复失败，请稍后重试")`
- 影响语言：8 个非中文语言（仅在提交/回复失败时触发，属高频操作路径）。
- 上游：`app/api/platform-reviews/route.ts:40-117` 的错误串全是中文，且被前端原样展示：`"缺少 slug 参数"`、`"请求体须为 JSON"`、`"slug 不能为空"`、`"数据库未接通，评价暂不可用"`、`"平台不存在或已下架"`、`"提交过于频繁，请 1 小时后再试"`、`"提交过于频繁，请 60 秒后再试"`、`"24 小时内已提交过相同评价"`（×2）。同类中文 API 错误串共 686 行分布在 126 个 API 路由文件（多数为后台接口，不直接展示；用户侧可达的主要是评价/社区/登录注册接口，见 B-04）。
- 建议修法：客户端提示进字典（或按语言取 API 错误码映射）；API 返回错误码 + 按 `Accept-Language` / 路由语言返回本地化 message，至少用户侧接口先做。
- 其余评价区文案**已本地化**：`reviews.*` 23 个 key 9 语言齐全（`title/average/count/distribution/noReviews/writeTitle/yourRating/yourReview/nickname/nicknamePh/submit/submitOk/loginNote/helpful/reply/report/reportReason/reportOk/adminReply/replyPh/replySubmit/replyOk/updateOk`），父级 `page.tsx:84-108` 的 `t()` fallback 均为死代码（字典已覆盖）。`ReviewSection.tsx:127-130` 的中文 `??` fallback 同样是死代码（父级必传），但应改为英文 fallback 以防未来漏传。
- “User reviews 下方中文”的说明：标题 `reviews.title` 英文版确为 `"User reviews"`（`locales/en.json` 已核实）；其下方中文主要是**用户评价正文（UGC）**，不做机器翻译是预期行为（见 D-08），不是 bug；但评价卡片时间用 `new Date(...).toLocaleString()`（无 locale 参数，见 D-07）会跟随浏览器语言而非页面语言。

### A-11 评价区星级 aria-label 中文
- 文件：`components/RatingStars.tsx:110`
- 原文：`aria-label={`${stars} 星占 ${pct}%（${count} 条）`}`
- 影响语言：8 个非中文语言（读屏用户）。建议修法：进字典或用 `reviews.distribution` 模板。

---

## B. 用户中心 / 登录注册（P0–P1）

### B-01 用户中心客户端全中文（最严重的单文件）
- 文件：`app/[locale]/account/client.tsx`（56 行中文代码行，全站用户前台单文件最高）
- 原文（节选）：登录/注册表单——`"邮箱登录" / "邮箱注册" / "昵称（1–30 个字符）" / "邮箱" / "密码（至少 8 位，含字母与数字）" / "登录" / "注册" / "提交中…"`（:76-89）；`"使用 Google 登录" / "使用 Telegram 登录"`（:94-98，按钮 disabled 且 `title="Google 登录暂不可用"`）；提示 `"Google / Telegram 登录暂不可用；邮箱密码登录已可用。登录失败 5 次后将限速 10 分钟。"`（:102）；全部操作反馈 `"操作失败" / "登录成功，正在进入用户中心…" / "注册成功，正在进入用户中心…" / "网络异常，请稍后重试" / "保存失败" / "已保存" / "两次输入的新密码不一致" / "密码已修改，其他设备的登录会话已被撤销。" / "撤销失败" / "已撤销其他全部会话"`（:52-60,130-138,180-198,234-247）；资料/安全/通知/注销区——`"昵称" / "头像地址（http(s) 图片链接）" / "简介（最多 500 字）" / "保存资料" / "当前密码" / "新密码…" / "确认新密码" / "修改密码" / "当前会话" / "其他会话" / "已撤销" / "有效期至" / "撤销" / "撤销其他全部会话" / "系统通知" / "评论回复" / "审核结果" / "封禁通知" / "降级通知" / "开关保存失败，请重试" / "网络异常，开关未保存" / "关闭的类型不再推送到列表与铃铛未读数。本站只发站内通知，不发营销短信/邮件。" / "最近通知" / "全部已读" / "暂无通知" / "提交失败" / "注销申请已提交，管理员审核后处理。处理完成前账号仍可正常使用。" / "注销原因（选填）" / "我确认提交账号注销申请（需管理员审核，不会立即删号）" / "提交注销申请" / "退出登录" / "暂无浏览历史" / "清空浏览历史"`（:147-159,206-210,256-268,290-294,312-321,345-354,396-417,435,475,490）。
- 影响语言：全部 8 个非中文语言。注意通知类型标签（:290-294）与字典 `notifications.type*` 重复造轮子——字典已有 9 语言版，应复用。
- 建议修法：整文件接字典（新增 `account` 组；登录/注册标题复用 `login` 组）。该文件是客户端组件，需由父级服务端组件传 labels（与 ReviewSection 同款模式）。

### B-02 用户中心服务端页标题三元表达式（6 个语言拿中文）
- 文件：`app/[locale]/account/page.tsx:55,60,65,72,83,85,111-228`
- 原文：
  - `:55` `locale === "en" ? "User Center" : locale === "zh-TW" ? "用戶中心" : "用户中心"`——**ko/ja/ar/th/es/fr 直接显示简体中文“用户中心”**（无 `site_texts` 覆盖行时；本地 D1 的 `site_texts` 为 0 行，见 D-05）。
  - `:60` 同款：`"Log in to JB8.ai" / "登入 JB8.ai" / "登录 JB8.ai"`——6 个语言拿中文。
  - `:65` `locale === "zh-TW" ? "註冊 JB8.ai" : locale.startsWith("zh") ? "注册 JB8.ai" : "Register for JB8.ai"`——此行非中文语言拿英文，正确。
  - `:72` `ov("common", "error_retry", "数据库未接通，请稍后重试。")`——无覆盖行时全部非中文语言显示中文。
  - `:83,85` `"请先登录后查看你的真实用户数据。" / "去登录"`；`:111-228` 全部 Section 标题与空状态写死中文：`"个人资料" / "账号安全" / "邮箱登录：已启用" / "Google 登录：暂不可用" / "Telegram 登录：暂不可用" / "登录会话" / "会话有效期 30 天；改密与封禁会吊销全部会话。" / "消息通知" / "我的帖子" / "暂无帖子" / "浏览" / "赞" / "我的评论" / "暂无评论" / "我的收藏" / "暂无收藏" / "收藏为你点赞过的帖子。" / "我的评分" / "暂无评分" / "星" / "浏览历史" / "账号注销" / "提交注销申请后由管理员审核处理，处理完成前账号仍可正常使用。"`；`:119` `"注册于 {date}"`。
- 影响语言：8 个非中文语言（其中 :55/:60 的 6 个语言问题最严重）。
- 建议修法：标题进字典 `account` 组；Section/空状态全部进字典；`error_retry` 改英文 fallback（`site_texts` 回退链目标语言 → en → zh-CN，见 D-05，中文行可能被当作兜底显示给 ko/ja 用户）。

### B-03 登录页部分中文硬编码
- 文件：`app/[locale]/login/page.tsx:52,61,75-76,80`
- 原文：`"使用邮箱登录或注册，也可以选择以下方式登录。"`、`"或使用以下方式"`、`"Google 账号与 Telegram 账号不会自动合并；如需绑定同一用户中心账号，请登录后在“用户中心 → 账号安全”中主动确认绑定。"`、`"← 返回首页"`。
- 影响语言：8 个非中文语言。`:40,67,70` 的 `login.title/google/telegram` 走字典（9 语言齐全），无问题；`:43` 注册标题三元表达式非中文语言拿英文，正确。
- 建议修法：4 处进字典 `login` 组新增 key。

### B-04 登录注册 API 错误串中文（经 `account/client.tsx` 原样展示）
- 文件：`app/api/auth/email/login/route.ts`、`register/route.ts`、`change-password/route.ts`、`sessions/route.ts` 等（API 路由中文错误串共 686 行，见附录；用户侧可达的以登录注册/评价/社区为主）
- 现状：`account/client.tsx:52,130,188,234,243,396` 的 `setMsg(j.error?.message ?? "…中文…")` 把 API 返回的中文 `error.message` 原样显示给全部语言用户。
- 建议修法：与 A-10 同款——API 返回错误码，客户端按语言映射文案。

---

## C. 法律页 / 品牌页（P1）

### C-01 法律页 6 篇全文硬编码中文
- 文件：`app/[locale]/legal/[page]/page.tsx:16-70`
- 原文：关于我们（:16-20）、服务条款（:24-29）、隐私政策（:33-37）、风险披露（:41-46，含 `"Crypto Casino 相关内容仅面向符合当地法律年龄要求的用户：通常须年满 18 周岁，部分地区要求年满 21 周岁；博彩有成瘾风险，请理性参与…"`)、Cookie 政策（:50-54）、Affiliate 披露（:58-62）、免责声明（:66-70）——全文中文；另 `:87,89,103` 面包屑 `"面包屑" / "首页"` 与 `"其他法律页面"`。
- 影响语言：全部 8 个非中文语言。法律文本无任何语言分支，是全站最大的整页级漏翻（33 行中文代码行，但对应 6 篇完整文章）。
- 建议修法：法律文本进 `article_translations` 表（表已存在，`database/d1-schema.sql:238`）或进字典 `legal` 组，按语言渲染；年龄提示（18/21 岁）必须随语言翻译，不可只翻标题。

### C-02 品牌页全文中文
- 文件：`app/[locale]/brand/page.tsx:13-14,31-36,40-44,48-52,63,79,89`
- 原文：`"CEX · 中心化交易所" / "Chain DEX · 去中心化交易"`、`"品牌总览"`、`"31 家平台品牌牌均为 JB8.ai 二次设计（统一深蓝黑底、低饱和紫 + 冰蓝点缀；首字母标 + 文字字标 + 品牌主色点缀；统一圆角容器、统一字重、统一尺寸），不复制、不仿制官方图形商标。平台名称与商标归各自权利人所有。"`、`"JB8.ai 自有品牌"`、`"星轨 Stellar Orbit：四角星芒 + JB8 几何结构 + 环绕星轨，科技紫 #7C5CFF、冰蓝与银白，克制国际化。深色底用 logo.svg / logo-light.svg，浅色底用 logo-dark.svg。"`、3 处 img `alt`（`"JB8.ai 横版 Logo（深色底）" / "（浅色底）" / "JB8.ai 独立图标"`）、`alt="{p.name} 品牌牌"`、`"品牌主色"`。
- 影响语言：8 个非中文语言。建议修法：进字典新增 `brand` 组；分类标签复用 `category` 组。

---

## D. 社区 / 通知 / 广告 / 浏览器 / 日期格式

### D-01 站内通知标题与正文只有中文（铃铛下拉）
- 文件：`lib/user-auth.ts:167-168,271-272,443-444,472-473`；渲染：`components/NotificationBell.tsx:182-183`
- 原文：`"欢迎加入 JB8.ai" / "你的账号已创建成功。可以在用户中心完善头像、昵称与简介。"`、`"新会话登录提醒" / "你的账号刚刚在新会话中登录。如非本人操作，请及时修改密码并在用户中心撤销全部会话。"`、`"密码已修改" / "你的账号密码已修改，其他设备的登录会话已被撤销。如非本人操作请联系管理员。"`、`"账号注销申请已提交" / "你的注销申请已提交，管理员审核后处理。处理完成前账号仍可正常使用；如需撤回请联系管理员。"`
- 影响语言：全部 8 个非中文语言（铃铛自身的界面文案已本地化：`notifications.*` 12 key 9 语言齐全；只有通知**内容**是中文，见 `NotificationBell.tsx:36` 注释自认）。
- 建议修法：通知生成时按用户语言存多语言标题/正文，或按通知类型存 key + 参数、渲染时按当前语言取词。

### D-02 趣社区：zh/en 双语设计内的残留中文
- 设计口径（已确认，**不是 bug**）：趣社区只做 zh-CN / en；`app/[locale]/community/page.tsx:1-9,112`、`[id]/page.tsx:34`、`new/page.tsx:15`、`mine/page.tsx:21` 对非 zh/en 语言 `redirect()` 到 `/en/...`。`TEXT` 双语表（`page.tsx:56-103`、`CheckinCard.tsx:11-31`）覆盖 zh/en。V3.4 规定社区仅 zh-CN 与 en，见 MEMORY。
- 残留问题（仍需修）：
  - `community/page.tsx:38` `aria-label="查看帖子图片"`、`:194` `aria-label="分类"`——英文页也是中文（aria-label 未随语言切换）。
  - `community/mine/page.tsx:116` `aria-label="查看帖子图片"`——同款。
  - `community/_components/BannerAd.tsx:47,54,63`——`alt={banner.title || "广告"}`、`"广告"` 徽标、`aria-label="关闭广告"`，英文页也是中文。
  - `community/_components/PostForm.tsx:105` 占位 `"Web3, 空投"`（中文示例标签）、`:113` 图片提示仅中文分支（英文分支缺失该句的后半段说明）、`:135` `"无法加载"`。
  - `community/_components/CheckinCard.tsx:88,96,143`——`"签到失败"` / `"签到失败，请重试"` / 加载文案默认 `"加载中…"`（父级未传 `loadingText` 时）。
  - `PostForm/CommentSection/PostActions` 的 `en ? "English" : "中文"` 二元写法在 zh/en 设计内正确，但 API 返回的中文错误（见 A-10 同类）会原样显示；`window.prompt("请填写举报原因：")`（`CommentSection.tsx:61`、`PostActions.tsx:66`）在英文页也是中文 prompt。
  - 列表页重定向带 `?fallback=1` 提示一次（`page.tsx:68` 的 `fallback` 文案），但详情/发帖/我的内容页的重定向（`[id]:34`、`new:15`、`mine:21`）**没有**该提示——ko/ja 等用户会被静默切到英文页。
- 建议修法：aria-label 与 BannerAd 标签进 `community` 字典或 TEXT 表；错误提示与 prompt 走双语文案；三个子页重定向补 `?fallback=1`。

### D-03 平台简介：代码翻译表已覆盖，但数据库无非中文行
- 机制（已核实）：`lib/content.ts:347-385`（`d1Platforms/d1Platform`）按语言取 `platform_translations` 已发布行，无行时回退 `localizePlatformDescription()`；`lib/platform-i18n.ts` 的 `PLATFORM_DESCRIPTION_I18N` 覆盖 **31 个平台 × 7 个非中文语言（en/ko/ja/ar/th/es/fr），无缺失**；zh-TW 与 zh-CN 共用原文（文件头注释口径）。
- 本地 D1 实测：`platform_translations` 只有 zh-CN 行（31 行，全部 `published`），**非中文语言 0 行**（`SELECT locale, COUNT(*) … GROUP BY locale`）。即当前非中文简介完全依赖代码里的直译表；后台一旦为某语言发布正式翻译即优先（`lib/platform-i18n.ts` 头注释），逻辑正确。
- 风险：代码翻译表是“直译种子中文描述”，非后台可管内容；新增平台若只加种子中文、忘加翻译表行，非中文页将回退英文表（`localizePlatformDescription` 的 en 兜底）而非中文——机制正确，但需把“新平台必须补 7 语言描述”列入上架检查清单。
- 另：`lib/data/platforms.ts` 种子描述本身是中文（34 行 CJK 中的一部分），属种子源，不直接展示。

### D-04 区块链浏览器：链备注只翻英文；其余已本地化
- 已本地化（无问题）：浏览器首页与结果页文案全部走字典 `explorer.*`（134 key，9 语言齐全），`t(dict, 'explorer.xxx', 'English fallback')` 的 key 均存在；`explorer/page.tsx:131-160` 的 `search.chain/auto/button` key 存在，中文 fallback 是死代码。
- 部分翻译：`lib/chains/notes-i18n.ts:172-184` 的 `translateChainNote()`——**只维护了中文 → 英文映射表（`NOTE_EN`，约 60 条）**，ko/ja/ar/th/es/fr 全部拿到英文备注；未命中映射时返回通用英文 `"Additional on-chain data is limited; see the data source."`。在 `explorer/page.tsx:172` 与 `result/page.tsx:851,903,998,1158,1212,1254` 调用。另 `lib/chains/*.ts` 与 `CHAIN_METAS`（`lib/chains/types.ts`，63 行 CJK）里的中文 `notes/tokenSupportNote/description` 均经此函数在渲染边界翻译，不直接漏中文——但 ko/ja 等用户看到的是英文而非本语言。
- 建议修法：把 `NOTE_EN` 扩展为 9 语言映射表（或进字典）；至少先覆盖高频备注。
- 注：TRON 地址“暂无报价”类提示走字典 `explorer.noQuote`，9 语言齐全，无问题。

### D-05 `site_texts`（后台文字编辑器）本地为空，回退链可能把中文推给非中文页
- 机制（已核实）：`lib/site-config.ts:159-260`，`getSiteTexts` 批量取当前语言 + en + zh-CN 的已发布行，优先级 目标语言 → en → zh-CN；无行时返回空 Map，调用方用字典/代码 fallback 兜底。
- 本地 D1 实测：`site_texts` **0 行**（本地库较旧，见 D-09）。因此全部 `ov(page, key, fallback)` 实际都走了代码 fallback；其中中文 fallback（`account/page.tsx:72` 的 `"数据库未接通，请稍后重试。"`）与三元表达式（B-02）在无覆盖行时直接显示给非中文用户。
- 建议修法：中文字符串不得作为 `ov()` 的 fallback（改英文 fallback）；`site_texts` 为空时前台不得出现中文兜底，需有测试覆盖。

### D-06 广告与弹窗：创意支持 locale，弹窗不支持
- 广告位：`lib/ads.ts:384-413` 的 `serveAd` 按 `locale` 匹配创意（`c.locale = '' OR c.locale = ?`，当前语言优先），`ad_creatives.locale` 列存在（`database/d1-schema.sql:169`，默认 `'zh-CN'`）——机制正确。但本地 D1 `ad_creatives` **0 行**，线上各语言创意覆盖率无法核实（远程 D1 不可达，见 D-09）。
- 广告位 UI：`components/AdSlotClient.tsx:55,60,65`——CTA `"了解更多"`、容器 `aria-label="广告"`、`"Sponsored / 广告"`，在全部 9 个语言下都是中文（`components/AdSlot.tsx` 服务端部分未见中文，问题集中在客户端组件）。
- 弹窗：`popup_ad` 表**无 `locale` 列**（`database/d1-schema.sql`；`lib/popup.ts:78` 按 id 取整行），标题/正文/图片单语言服务全部用户；弹窗自身 chrome 已本地化（`popup.close/dontShowToday/learnMore` 3 key 9 语言齐全，经 `lib/apps-strings.ts` 的 `getPopupStrings`）。
- 建议修法：`AdSlotClient` 三处进字典（复用 `common.ad/sponsored` 与 `popup.learnMore`）；`popup_ad` 加 `locale` 列或改走 `ad_creatives` 的 locale 机制；上线前按语言检查广告创意覆盖。

### D-07 日期 / 数字格式未按页面语言格式化
- 现状：多处直接调无参 `toLocaleString()` / `toLocaleDateString()` / `toLocaleTimeString()`，格式跟随**浏览器**语言而非页面语言：
  - `ReviewSection.tsx:281,304`（评价与回复时间）、`account/client.tsx:256-257,362,485`（会话/通知/浏览历史时间）、`account/page.tsx:119`（注册日期）、`explorer/result/page.tsx:452,535,1114,1238`（更新时间/交易时间）、`PriceBoard.tsx:202`（更新时间）、`NotificationBell.tsx:180`（通知时间）。
  - `components/Leaderboard.tsx:51` 数字 `shown.toLocaleString()`（千分位分隔符随浏览器语言）。
  - `app/[locale]/page.tsx:50` 有一处 `toLocaleDateString()` 同样无参。
- 影响语言：全部非中文语言中浏览器语言与页面语言不一致时（例如英文浏览器看中文页、中文浏览器看英文页——用户反馈的“英文浏览器仍看到中文”场景同类）。
- 建议修法：统一传页面 locale（如 `toLocaleString(locale)` / `Intl.DateTimeFormat(locale)`），数字用 `Intl.NumberFormat(locale)`。

### D-08 用户生成内容（UGC）不翻译——预期行为，不算 bug
- 社区帖子/评论、用户评价正文、用户昵称：原文展示，不做机器翻译。符合 V3.8 与用户口径。
- 但需注意边界：**官方帖**（`community_posts.official=1`、首页 `OfficialSection`）与**种子测试帖**是运营方内容，中文原文会出现在全部语言首页（见 E-01）；官方内容应按语言发布或走 `article_translations`。

### D-09 本地 D1 陈旧、远程 D1 不可达——线上内容统计未能核实
- 本地 D1（`.wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite`，只读打开）状态：`platforms` 32 行（含 1 个疑似非平台行，待核对种子）、`platform_translations` 仅 zh-CN 31 行、`community_posts` 2 行、`platform_reviews` 1 行（本地只有 2 条帖子、1 条评价，与线上 15 条测试帖不符）、`fun_sites` 9 行、`fun_site_translations` 0 行、`articles` 0 行、`article_translations` 0 行、`site_texts` 0 行、`ad_creatives` 0 行、`popup_ad` 1 行；**`platform_faqs` / `platform_announcements` / `platform_rewards` 三张表不存在**（migration-006 未在本地应用）。
- 远程 D1 尝试：`npx wrangler d1 execute jb8-ai --remote` 在本环境失败——`CLOUDFLARE_API_TOKEN` 未设置（非交互环境要求 token），无法读取线上真实内容统计。**本报告的全部 D1 数字均为本地库快照，不代表线上。** 线上 `platform_translations` 非中文行数、`site_texts` 各语言覆盖、`ad_creatives` 各语言覆盖、`platform_faqs/announcements/rewards` 内容量，需在有 Cloudflare 凭证的环境重查。
- 表结构层面已核实：`platform_translations`（`d1-schema.sql:76-83`，主键 `(platform_id, locale)`）、`fun_site_translations`（`:137`）、`article_translations`（`:238`）、`platform_rewards/faqs/announcements`（`migration-006`，均含 `locale` 列）——翻译表结构齐全，缺的是**内容行**与**前台读取**。

---

## E. 首页 / Web3 App / 搜索页

### E-01 首页官方置顶帖中文直出（英文首页也有中文帖）
- 文件：`app/[locale]/page.tsx:277`（`OfficialSection`）+ `lib/content.ts:726-786`（`getHomeData` → `listOfficialPosts`，`lib/community.ts:858`）
- 现状：官方帖按 `pinned_home` 取，不按语言过滤、不翻译；标题/正文原文展示。社区本身只做 zh/en，但首页是 9 语言的，ko/ja/ar/th/es/fr 首页同样会看到中文官方帖。
- 建议修法：官方帖按语言发布（`community_posts` 无 locale 列，需加列或走 `article_translations`），或首页官方区仅在 zh/en 显示、其他语言显示英文版官方帖。

### E-02 首页 / Web3 App / 搜索页界面文案已本地化（无问题，列出以证排查过）
- 首页：`home.*` 15 key、`hero.*` 2 key、`market.*` 14 key 9 语言齐全；`ov()` fallback 均为英文（`page.tsx:132-136,153-167,249,270-272`）。
- Web3 App 列表与分类页：`apps.*` 22 key、`category.*` 4 key、`categoryDesc.*` 4 key、`platformCard.*` 8 key、`leaderboard.*` 12 key 9 语言齐全；`getAppsStrings/getPlatformCardStrings/getLeaderboardStrings`（`lib/apps-strings.ts`）缺 key 时英文兜底；`apps/page.tsx:143` 的 `ov("apps","title","Web3 App")` fallback 是语言中立品牌词，无问题。
- 搜索页：`siteSearch.*` 15 key 9 语言齐全（`search/page.tsx` 按 `dict.siteSearch[key]` 取词，英文 fallback）；`search.*` 6 key 齐全。
- 导航：3 项（Home | Fun Community | Web3 App），`nav.*` 15 key 齐全；无 D1 时的默认导航大字按语言取（`lib/site-config.ts:39-56` 的 `DEFAULT_NAV_LABELS`，9 语言齐全）。
- 404/错误页：走 `error.*` 6 key（`not-found.tsx`）与 `lib/error-strings.ts`（与字典逐项一致，测试断言覆盖）；`loading.tsx` 未见文案。
- 弹窗 chrome：`popup.*` 3 key 齐全。
- 根路由语言判定：`app/page.tsx` 按 Cookie → Accept-Language（zh-TW/zh-HK/zh-MO → zh-TW，其余 zh → zh-CN，其余 → en），不用 IP，符合 V3.8 §4.1。

---

## F. 字典与回退机制（已核实，多为好消息）

### F-01 字典 0 缺 key
- 9 个语言各 **335 key、22 组**（`admin/apps/category/categoryDesc/comments/common/community/error/explorer/footer/hero/home/leaderboard/login/market/nav/notifications/platformCard/popup/reviews/search/siteSearch`），逐 key 对比**缺失总数为 0**。
- `getDictionary`（`lib/i18n.ts`）：中文语言缺 key 回退 zh-CN，其他语言回退 en——**不再一律回退 zh-CN**（V3.8 已修，文件头注释自述）。字典层已不会向非中文页漏中文。
- 但字典齐全 ≠ 前台无中文：漏翻发生在字典之外（硬编码、不存在的 key、DB 中文内容），见 A/B/C/D。

### F-02 字典疑似未翻值（低置信度，需母语者复核）
- ja：4 个值与 zh-CN 完全相同——`notifications.label="通知"`、`explorer.statusOk="正常"`、`explorer.direction="方向"`、`leaderboard.rangeToday="今日"`。这 4 个词在日语中也是合法汉字词，不能断定为漏翻，列为“疑似”，建议母语者复核。ja 其余 CJK 均为合法日文汉字/假名（262 处含 CJK 字符，均为日文）。
- zh-TW：51 个值与 zh-CN 相同，但经简繁映射表逐字核查，**0 个含简体专属字**（“平台/後台”中的“台”在繁体中即为“台”，非漏转）——zh-TW 字典转换合格。
- en/ko/ar/th/es/fr：字典值中 **0 个 CJK 字符**。en 其余 7 个与 zh-CN 相同的值均为英文品牌词（`"Crypto Casino" / "JB8 Web3 Partners" / "CEX" / "Chain DEX" / "Web3 App"`），不是漏翻。
- `admin` 组 9 语言各 1 key，值均为对应语言的“管理后台”（如 en 为 `"Admin Panel"`），无问题。（注：后台本身无语言路由，见 G-01。）

### F-03 `t()` fallback 语言分布
- 全部 125 处 `t()/ov()` 调用中，中文 fallback 33 处、英文 fallback 92 处。33 处中文 fallback 里，6 处（`platform.*`）**必触发**；其余因字典已覆盖多为死代码，但属于隐患——一旦字典 key 被误删即漏中文。建议：非中文页的 fallback 一律改英文（与 `lib/apps-strings.ts` 的 `pick()` 口径一致）。

### F-04 vi（越南语）遗留已核实
- `locales/vi.json` 仍在仓库，但 `LOCALES` 不含 vi；`app/[locale]/layout.tsx:50-57` 对非法语言（含 vi）`redirect("/zh-CN")`（Next.js `redirect()` 默认 307）。`SUPPORTED_TRANSLATION_LOCALES`（`lib/translate.ts`）不含 vi。备注即可，无需处理。

### F-05 翻译生产链路现状（背景信息）
- 自动翻译走 MyMemory 免费接口（`lib/translate.ts`），匿名约 5000 字符/天；据 `docs/TRANSLATION.md`，2026-11-25 实测已返回 429（额度用完），`translation_jobs` 会记 `failed` 可重试；Google/DeepL 未接入。术语表保护（`glossary`）与“已审校不覆盖”逻辑存在。**机翻额度耗尽可解释为何 DB 翻译行长期为空**，但不改变本报告的问题清单。

---

## G. 不算 bug 的项（已核实，备注）

- **G-01 后台全中文**：`app/admin/**` 22 个文件 1,235 行中文代码行；后台无 `[locale]` 路由、无字典接线。按现有产品口径，后台为中文运营界面（面向中文运营者），**不计入用户侧问题**。若未来后台要开放多语言，需另立项。
- **G-02 趣社区仅 zh/en**：见 D-02 设计口径。ko/ja/ar/th/es/fr 用户被重定向到英文社区是既定设计，不是 bug；但重定向无提示（详情/发帖/我的内容页）与残留中文 aria/错误提示仍算问题（D-02）。
- **G-03 UGC 不翻译**：见 D-08。
- **G-04 趣站（Fun Sites）**：`fun_sites` 标题/摘要中文（`lib/data/sites.ts:50-147`，如 Etherscan/CoinGecko 等摘要全中文），`fun_site_translations` 表存在但本地 0 行；但 `getSites` 在 `app/` 与 `components/` **无任何调用方**，趣站分享已取消、趣站详情组件 `components/SiteDetail.tsx`（9 行中文）无引用——属**休眠代码**，不计入前台问题；恢复趣站时需先补翻译。
- **G-05 资讯（NEWS/ANNOUNCEMENTS）**：静态中文（`lib/data/sites.ts:167-232`），`article_translations` 表存在但本地 0 行；但 `getArticles` 在用户页**无调用方**，`/news` 路由 301 跳转到社区——属休眠内容，不计入前台问题。
- **G-06 品牌名与术语不翻译**：Binance/OKX/USDT/BTC 等保留原文，符合术语表（`lib/translate.ts` 的 `FALLBACK_GLOSSARY`）。
- **G-07 Header 语言名**：`components/Header.tsx:26-30` 的 `"简体中文" / "日本語" / "繁體中文"` 是语言自名（endonym），正确。

---

## 附录 1：用户前台硬编码中文逐文件统计（去注释扫描）

| 文件 | 中文代码行 | 主要内容 |
|---|---|---|
| `app/[locale]/account/client.tsx` | 56 | 登录/注册/改密/会话/通知/注销全部文案（B-01） |
| `app/[locale]/platform/[slug]/page.tsx` | 41 | FAQ/分类/面包屑/披露/公告/奖励缺失（A-01…A-09） |
| `app/[locale]/legal/[page]/page.tsx` | 33 | 6 篇法律全文（C-01） |
| `app/[locale]/account/page.tsx` | 29 | 标题三元表达式/Section/空状态（B-02） |
| `app/[locale]/community/page.tsx` | 21 | TEXT 双语表内中文半边 + aria 中文（D-02） |
| `app/[locale]/community/_components/PostForm.tsx` | 20 | 发帖表单双语半边 + 中文占位/提示（D-02） |
| `app/[locale]/brand/page.tsx` | 16 | 品牌页全文（C-02） |
| `app/[locale]/community/_components/CommentSection.tsx` | 14 | 评论区双语半边 + 中文 prompt（D-02） |
| `app/[locale]/community/mine/page.tsx` | 14 | 我的内容双语半边 + aria 中文（D-02） |
| `app/[locale]/community/_components/CheckinCard.tsx` | 12 | 签到双语半边 + 中文失败提示（D-02） |
| `app/[locale]/community/[id]/page.tsx` | 10 | 详情页双语半边（D-02） |
| `app/[locale]/community/_components/PostActions.tsx` | 10 | 点赞/收藏/举报双语半边（D-02） |
| `app/[locale]/login/page.tsx` | 9 | 登录页说明文字（B-03） |
| `app/[locale]/platform/[slug]/ReviewSection.tsx` | 8 | 中文失败提示 + 死 fallback（A-10） |
| `app/[locale]/community/new/page.tsx` | 4 | 发帖页标题/提示双语半边（D-02） |
| `app/[locale]/explorer/page.tsx` | 4 | 中文 fallback（死代码，key 已存在） |
| `app/[locale]/community/_components/BannerAd.tsx` | 3 | “广告”标签/alt/aria（D-02） |
| `components/AdSlotClient.tsx` | 3 | CTA/aria/“Sponsored / 广告”（D-06） |
| `components/Header.tsx` | 3 | 语言自名（G-07，非问题） |
| `components/RatingStars.tsx` | 1 | 星级 aria 中文（A-11） |
| `components/SiteDetail.tsx` | 9 | 趣站详情（无引用，休眠，G-04） |
| **小计** | **320** | |

另：`lib/` 570 行（含 `lib/chains/notes-i18n.ts` 的中文→英文映射表本身、链适配器中文备注——已在渲染边界翻译；`lib/user-auth.ts` 通知中文见 D-01；`lib/platform-i18n.ts` 31 行中文种子描述直译表本身）；`lib/data/` 种子数据 118 行（中文种子描述/趣站摘要/资讯）；`app/api/` 686 行（中文错误串与后台接口文案，用户侧可达部分见 A-10/B-04）；`app/admin/` 1,235 行（后台中文，G-01）。

## 附录 2：代码层缺失的字典 key（必触发中文 fallback）

| key | 调用处 | fallback 原文 |
|---|---|---|
| `platform.visit` | `platform/[slug]/page.tsx:173` | 前往平台 |
| `platform.official` | `platform/[slug]/page.tsx:178` | 官方网站 |
| `platform.announcements` | `platform/[slug]/page.tsx:192,194` | 平台公告 |
| `platform.noAnnouncements` | `platform/[slug]/page.tsx:198` | 暂无公告。 |
| `platform.related` | `platform/[slug]/page.tsx:240` | 相关平台 |

## 附录 3：测试盲区（`tests/a-group-i18n.test.ts` 未覆盖）

现有测试断言：en/ko/th/es/fr/ar 字典无 CJK、notifications 组齐全、导航默认值、404/错误页与字典一致、404/错误页/铃铛/价格板去注释后无中文。**未覆盖**：平台详情页、用户中心、法律页、品牌页、社区组件、ReviewSection 错误提示、AdSlotClient、SiteDetail、API 错误串、链备注多语言、`site_texts` 为空时的 fallback。建议按下次修复范围补断言（去注释扫描 + `t()` key 存在性检查即可自动化）。

## 附录 4：未核实项（需后续在有凭证/真机环境重查）

1. 线上 D1 真实内容统计（`platform_translations` 非中文行、`site_texts` 各语言覆盖、`ad_creatives` 各语言覆盖、`platform_faqs/announcements/rewards` 内容量）——本环境无 `CLOUDFLARE_API_TOKEN`，远程 D1 不可达。
2. 真机 H5 实际渲染（语言自动适配、弹窗、广告位）。
3. 后台登录后的 CRUD 与翻译管理实际可用性（无管理员凭证，未验证）。
4. ja 字典 4 个疑似未翻值（F-02）需母语者复核。
