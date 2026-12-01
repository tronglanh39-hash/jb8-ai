# JB8.ai Phase 0 源码审计报告 + 首轮安全修补

**审计基准：**《JB8.ai_后台可视化控制中心_需求书_V2.0.md》  
**源码包：** `JB8.ai 源码 20261201.zip`  
**审计日期：** 2026-12-01  
**范围：** 静态源码、项目文档、SQL schema / migrations、后台页面与 API 路由。  
**重要边界：** 本次没有连接 Cloudflare、没有访问远端 D1、没有部署，也没有对生产数据执行任何写操作。

---

## 1. 执行结论

JB8.ai 已经具备相当完整的后台基础，不应另起 CMS 或推翻现有后台。源码中已存在后台壳层、平台 CRUD、CMS、广告、Affiliate、社区、Explorer、SEO、六维评测、语言词典、导航、页面排布、主题配置、MFA 和审计等实现。

本轮已完成：
1. 对源码包进行只读盘点；
2. 核对后台页面、后台 API、角色权限、D1 schema 与迁移台账；
3. 标记与 V2.0 的关键差距；
4. 对首页排布编辑器补上真正的拖放排序，保留上移/下移按钮；
5. 修正源码中关于 21 条链和 PBKDF2 迭代次数的过期注释。

**未完成/未宣称：** 完整依赖安装、tsc 全量检查、ESLint、生产构建、Vitest、浏览器视觉验收、远端 D1 实际 schema 核验、staging 部署。

## 2. 技术栈与项目结构

`package.json` 核对结果：

| 项目 | 当前源码版本 |
|---|---|
| Next.js | 16.4.6 |
| React / React DOM | 19.3.0 |
| TypeScript | ^5 |
| Tailwind CSS | 4.3.3 |
| OpenNext Cloudflare | ^1.20.18 |
| Wrangler | ^4.168.0 |
| Vitest | ^3.2.4 |

部署配置：
- `wrangler.toml`：Worker `jb8-ai`，D1 binding `DB`，R2 binding `UPLOADS`。
- `wrangler.staging.toml`：Worker `jb8-ai-staging`，D1 指向独立 `jb8-ai-staging`，配置 `STAGING=1`；文件注释说明 R2 沿用正式桶但 staging 禁止上传写操作。
- `lib/d1.ts`、`lib/staging.ts` 是数据库与测试环境接线的重点复核位置。
- 本次未读取任何 `.env` 或 Secret，也未执行任何 Wrangler 命令。

项目目录实际包含 `app/`、`lib/`、`database/`、`components/`、`locales/`、`tests/`、`e2e/`、`docs/`、`scripts/` 等。

## 3. 后台页面与 API 盘点

### 3.1 页面规模

- `app/admin/**/page.tsx`：**39 个后台页面文件**。
- `lib/admin.ts` 的一级菜单 13 项，`app/admin/AdminShell.tsx` 追加 9 项，当前菜单合计 **22 项**。
- 后台布局由 `app/admin/layout.tsx` + `app/admin/AdminShell.tsx` 承担，包含桌面侧栏折叠、H5 抽屉、顶部工具区、登录状态检查。

### 3.2 后台 API

- `app/api/admin/**/route.ts`：**150 个后台 API route handler 文件**。
- 除登录、登出、MFA 验证、首次管理员 setup 这 4 类公开入口外，其余后台 route 文件均能检索到 `guard` / `guardSuperAdmin` / `requireAdmin` 保护调用。
- 重点 API 领域分布：

| API 领域 | Route 文件数 |
|---|---:|
| ads | 9 |
| affiliate-events | 2 |
| audit | 1 |
| auth | 11 |
| backup | 2 |
| chains | 2 |
| cms-articles | 9 |
| cms-keywords | 2 |
| cms-topics | 2 |
| communities | 2 |
| community | 17 |
| dashboard | 1 |
| deletion-requests | 2 |
| display-overrides | 2 |
| evaluation | 7 |
| fun-sites | 6 |
| fun-web-subcategories | 3 |
| glossary | 2 |
| layouts | 2 |
| leaderboard | 3 |
| nav | 2 |
| notifications | 2 |
| platform-categories | 2 |
| platform-rewards | 2 |
| platforms | 15 |
| popup | 2 |
| reviews | 5 |
| seo | 18 |
| settings | 1 |
| setup | 1 |
| tags | 2 |
| texts | 1 |
| traffic | 2 |
| translate | 2 |
| translations | 1 |
| uploads | 1 |
| users | 4 |
| **合计** | **150** |

以上是文件数，不代表每个 API 都已通过运行时权限测试。

### 3.3 现有模块与 V2.0 对照

| V2.0 需求域 | 源码现状 | 审计判断 |
|---|---|---|
| 后台工作台 | `/admin`、`/api/admin/dashboard` | 已有，需检查 KPI 是否全部来自真实数据 |
| 页面与导航 | `/admin/content`，含文案/导航/排布/品牌四个 Tab | 已有基础能力，视觉编辑器未完整 |
| Web3 App 平台 | `/admin/platforms`，平台 API 及分类/标签/详情/FAQ/奖励接口 | 已有较完整 CRUD |
| 六维评测 | `/admin/evaluation`，`/api/admin/evaluation/**`，evaluation_* 表 | 已有专项，按 V2.0 只接入，不重做 |
| CMS | `/admin/articles/**`，CMS API、翻译、审核等 | 已有，需逐项验收审批门槛与多语言发布规则 |
| 广告 | `/admin/ads`，slots / advertisers / creatives / campaigns / report / schedule | 已有，需核查频控、互斥、去重和移动端表现 |
| Affiliate | `/admin/affiliate`、affiliate-events API | 已有，需验证终态不可改与真实回传 |
| Explorer | `/admin/chains`、21 链注册表与适配器 | 已有，后台文案和链配置能力需进一步统一 |
| 趣社区 | `/admin/community`、community API | 已有 |
| 语言中心 | `/admin/content` 文案 Tab、translations API、10 个启用 locale | 有基础词典管理，独立任务中心仍需评估 |
| SEO 基础/情报 | `/admin/seo/**`、seo API、seo_* 表 | SEO 情报已有专项，只接入，不重做 |
| 用户与权限 | `/admin/users`、MFA、session 管理 | 已有五角色体系 |
| 审计与版本 | `/admin/audit`、`audit_logs`、页面排布回滚 | 有基础审计；全局配置版本能力尚未统一 |

## 4. 管理员权限与安全

### 4.1 角色（`lib/role-permissions.ts`）

当前确认为五角色：

| `super_admin` | 全部权限 |
| `operator` | 平台、趣站、广告、社区、文章、翻译、链、设置、审计只读、工作台、SEO |
| `ad_operator` | 广告、Affiliate、工作台 |
| `editor` | 趣站、文章、翻译、工作台、SEO |
| `analyst` | 工作台只读 |

与 V2.0 的五角色要求一致，不应压缩成四角色。

### 4.2 鉴权实现

- `lib/auth.ts`：D1 管理员账号、PBKDF2-SHA256 密码校验、随机会话 Token、Token SHA-256 哈希入库、7 天会话 Cookie。
- `app/api/admin/_lib.ts`：后台 API 共用 `guard(permission)` / `guardSuperAdmin()`。
- `app/api/admin/auth/mfa/**`、`lib/mfa.ts`：MFA 挑战、验证、恢复码等。
- `lib/audit.ts`：真实审计写入 `audit_logs`。
- 6 个 API 文件使用 `guardSuperAdmin()` 做超级管理员限制。

### 4.3 关键差距

1. **权限目前以模块级为主**：`ROLE_PERMISSIONS` 例如 `ads`、`articles`、`settings`，尚未形成 V2.0 要求的 view/create/edit/delete/publish/export/rollback 等动作级权限矩阵。
2. **审计失败策略偏宽松**：`app/api/admin/_lib.ts` 的 `audit()` 捕获 `writeAudit` 异常后不阻止主操作。对评分、权限、封禁、积分、发布等高风险动作，后续应设计事务/失败关闭策略，不能只吞掉审计失败。
3. `lib/admin.ts` 仍保留未发现调用者的内存 `auditLog/listAuditLogs` 旧辅助函数及旧说明，容易造成审计实现认知混淆；真实写入应统一走 `lib/audit.ts`。
4. `lib/auth.ts` 顶部 PBKDF2 注释原写 210000 次，实际 WebCrypto 实现是 100000 次（文件内也说明 Workers 上限）；本轮已修正注释，未更改密码算法参数。

## 5. 可视化页面编辑器审计

### 5.1 已有能力

- UI：`app/admin/content/page.tsx` 的 `LayoutsTab`。
- API：`app/api/admin/layouts/route.ts`、`app/api/admin/layouts/[page]/route.ts`。
- 数据：`page_layouts` 保存已发布模块顺序；`system_settings.layout_draft_*` 保存草稿。
- 已有保存草稿、发布、丢弃草稿、回滚上一个发布版本，并写审计记录。
- 可管理首页、Web3 App、趣社区、Explorer 四个页面的模块显隐和顺序。

### 5.2 原实现的真实缺口

1. 界面原先标注“拖动排序”，代码只有上移/下移按钮，没有 HTML Drag & Drop。
2. 预览区域是模块名称和顺序的示意框，不是真实前台页面预览；原 UI 已明确说明只展示模块顺序。
3. 只有 PC/H5 两种示意宽度；没有平板断点。
4. 没有语言预览选择器；阿拉伯语 RTL 无法在此编辑器内直接验收。
5. 模块属性面板不存在：当前 API 数据模型主要是 `modules: string[]`，没有标题、文案、数据源、卡片数、间距、背景 Token、动效、PC/H5 独立参数等字段。
6. 没有完整的“草稿 iframe 预览令牌 → 前台读取未发布草稿”闭环。不能把现有模块列表示意称为完整页面预览。

### 5.3 本轮已做的首个修补

文件：`app/admin/content/page.tsx`

- 增加原生 HTML5 拖放排序；
- 支持将模块放在目标模块之前或之后；
- 保留原有上移/下移按钮，作为触屏/键盘替代操作；
- 保留现有草稿、发布、丢弃和回滚 API，不改变数据模型、不新增迁移。

此修补只补齐排序交互，不代表可视化编辑器全部完成。

## 6. D1 Schema 与迁移台账

### 6.1 Schema 结构

- `database/d1-schema.sql` 基础文件中静态声明 32 张表。
- `scripts/check-migrations.py` 将 `d1-schema.sql` 与 `database/migration-*.sql` 汇总后，静态识别出 **95 张预期表、48 个新增列声明**。
- 迁移 SQL 文件共 69 个（含 rollback 和 wrapper 文件）。
- `database/MIGRATION_QUEUE_20261130.md` 不存在；真实台账在 `docs/MIGRATION_QUEUE_20261130.md`。

### 6.2 迁移风险

1. 台账记载 061 SEO、063/064 六维、065 广告 G 位等专项均已占用；056 曾由并行开发线预留；不得擅自重用。
2. `migration-052-apply-prod-wrapper-20261130.sql` 与 `migration-052-cms-new-categories-20261130.sql` 同号是有意的 wrapper/原迁移关系，生产应遵守台账使用 wrapper 的说明，不得直接执行原文件。
3. 多个迁移存在独立 rollback 文件；迁移检查脚本按 schema 对象期望集合比较，不是 D1 迁移执行历史账本。
4. 源码没有可证明远端 D1 当前真实 schema 的数据库快照。本次无法独立验证 staging 或 production 现状。
5. `docs/MIGRATION_QUEUE_20261130.md` 的记录显示 065 G 位当时尚未执行到 staging；后续执行状态须以最新部署协调记录和 staging 只读查询为准。

### 6.3 数据库安全

- 本轮只读取压缩包内 SQL/配置文件。
- 没有调用 Wrangler、没有连接 D1、没有运行迁移、没有修改生产或 staging 数据。
- 下一阶段如确需迁移，先核对最新迁移台账、确认 066 是否已被其他开发线占用，并制作回滚与 scratch 演练；本次不创建新迁移。

## 7. 与 V2.0 产品约束的重点差异

| 项目 | 当前源码证据 | 处理意见 |
|---|---|---|
| 十语言 | `locales/` 含 zh-CN / zh-TW / en / ko / ja / ar / th / es / fr / ru；另有 vi.json | 运行时启用语言以 `lib/i18n.ts` 为准；vi 文件先不删除 |
| 21 条链 | `lib/chains/types.ts` 有 21 个 ChainId；`CHAIN_IDS20` 实际数组为 21 项 | 已修正文案中“五链/20 链”的过期注释；不改内部历史常量命名 |
| 首页 B 广告位 | 首页 JSX 未发现 `<AdSlot slot="B" />`；`lib/data/ads.ts` 仍保留 B 类型/定义 | 首页未插入 B；后台不得让 B 重新成为首页模块。是否彻底移除全局 B 定义需结合广告历史确认 |
| 趣站分享 | 未发现名为“趣站分享”的首页布局模块；仍存在 `/admin/sites` “趣站资讯”及 fun_sites API | 不将“趣站分享”与现存“趣站资讯”自动视为同一功能；先确认产品语义，不误删现有数据 |
| 首页顺序 | `lib/site-config.ts` 默认顺序为 search → partners → prices → rewards → official → community | 与 V2.0 核心顺序一致；编辑器可调整顺序，发布前需校验核心约束 |
| 主题 Token | 后台现有多个组件仍使用直接色值（例如 AdminShell 的黄黑色值） | 后续新组件必须使用共享 Token；逐步收敛旧代码，不在本轮大面积换色 |
| 广告系统 | 已有多层 API、后台 Tab、广告位/广告主/素材/活动 | 仍需实测渲染路径是否完整使用频控、互斥、去重与设备定向 |
| 媒体库 | 有 R2 上传接口/组件，但未发现独立完整媒体库管理页面 | 需要确认素材引用、搜索、分类、版权备注和安全删除能力 |

## 8. 首轮代码改动清单

| 文件 | 改动 |
|---|---|
| `app/admin/content/page.tsx` | 为页面排布列表增加真正的拖放排序，保留方向按钮 |
| `lib/admin.ts` | 后台菜单说明由“五链数据源”更正为“21 条链数据源” |
| `app/admin/chains/page.tsx` | 修正过期“五链配置”注释 |
| `app/api/admin/chains/route.ts` | 修正过期“20 链配置”注释 |
| `app/api/blockchain/chains/route.ts` | 修正过期“20 链列表”注释 |
| `components/explorer/SearchSuggestions.tsx` | 修正过期“20 条链”注释 |
| `lib/chains/config.ts` | 修正过期“20 链端点配置”注释 |
| `lib/chains/types.ts` | 修正过期“20 链”注释 |
| `lib/auth.ts` | PBKDF2 顶部注释更正为实际 100000 次 |

## 9. 测试与验证记录

| 检查 | 结果 |
|---|---|
| 源码包完整读取 | 完成 |
| 页面/API/迁移静态盘点 | 完成 |
| 修改 TSX 语法转译检查 | 通过（TypeScript `transpileModule` 无语法诊断） |
| `npm ci --offline` | 未完成：npm cache 缺少 `zod-validation-error@4.0.2` |
| 普通 `npm ci` | 在执行环境 60 秒限制内未完成；依赖目录不完整 |
| `tsc --noEmit` | 无法作为项目结果判定：依赖未安装，出现大量缺少 react / vitest / @types/node 等声明的错误 |
| ESLint | 未运行（依赖未安装） |
| Production build | 未运行（依赖未安装） |
| Vitest | 未运行（依赖未安装） |
| Staging 浏览器验收 | 未运行 |
| 远端 D1 schema 核验 | 未运行；本轮未连接远端 |
| 生产部署 | 未执行 |

**不要将依赖缺失导致的 TypeScript 错误认定为源码本身 0/非 0；必须在完整 `npm ci` 后重跑。**

## 10. Phase 1–5 的最小实施顺序

### Phase 1：复用既有后台基础
1. 保留 `AdminShell`、`app/admin/ui.tsx`、`app/admin/client.tsx`，不重建后台壳层。
2. 将角色权限从模块级扩展为模块 + 动作级；先生成权限矩阵，再逐 API 接线。
3. 高风险写操作审计采用可验证的事务/失败关闭策略；先梳理 D1 batch 能力，不直接更改所有 API。
4. 统一错误结构、表单状态、上传、确认、Toast、空/错/加载状态；先复用既有 UI。
5. 对现有版本/发布能力做清单，不重复造第二套版本表。

### Phase 2：完成真正可视化页面编辑
1. 当前拖放排序已补；下一步增加模块属性 Schema 和属性面板。
2. 实现真实前台预览通道：草稿预览必须隔离正式发布配置，不能只显示模块名。
3. 支持 PC / 平板 / 390px H5 与十语言预览，重点 ar RTL。
4. 首页发布校验核心模块顺序与禁用项；B 插槽和“趣站分享”不得出现在首页模块库。

### Phase 3：运营内容管理
复用平台、CMS、广告、社区、媒体上传现有实现，逐模块补缺口；六维与 SEO 情报只接入现有专项。

### Phase 4：Explorer 与系统管理
复用 21 链注册表、适配器、链健康查询与现有设置；不得手改链上事实数据。

### Phase 5：验收
完整依赖安装后依次执行 `npm run typecheck`、`npm run lint`、`npm run build`、`npm test`；staging 桌面 + 390px H5 + 十语言/RTL 验收。没有证据不宣称完成。

---

## 11. 交付声明

本包包含源码首轮修补和 Phase 0 静态审计报告。它不是已部署版本，也不是全部 V2.0 需求已完成的声明。生产 D1 未连接、未写入；没有创建任何数据库迁移。
