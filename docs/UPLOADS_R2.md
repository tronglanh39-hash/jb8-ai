# JB8.ai 图片上传（R2）— 设计与部署清单（A 组，2026-11-28）

## 现状（2026-11-28 实测）

- R2 **未开通**：Cloudflare API 对账号 `48244dd664108089dcc7e64da54f7bb7`
  返回 `403 / code 10042 / "Please enable R2 through the Cloudflare Dashboard"`，
  列桶与建桶均失败。Token 本身有效（verify 通过），10042 是“账号未启用
  R2 产品”，不是 Token 权限问题（但当前 Token 按 Workers 模板建，未必含
  R2 权限，启用后重试若再报权限错，需给 Token 加 R2 Edit 权限）。
- 代码侧已全部就绪（本地，未部署）：见下。

## 架构

| 层 | 实现 |
| --- | --- |
| 存储 | R2 bucket `jb8-ai-uploads`，wrangler.toml `[[r2_buckets]] binding = "UPLOADS"`；无密钥、无 S3 兼容密钥，只走 Worker 绑定 |
| 元数据 | D1 `uploads` 表（migration-042）：id / owner_id / owner_email / owner_kind(user\|admin) / r2_key UNIQUE / url / mime / size_bytes / purpose(post\|article\|ad) / original_name / created_at；不存原始 IP |
| 上传 | `POST /api/uploads`（multipart/form-data：file + purpose），社区登录用户或管理员可用；魔数校验类型（JPEG/PNG/WebP/GIF）、单文件上限后台可配（默认 5MB）、文件名随机化 `uploads/<purpose>/<yyyy>/<mm>/<32 hex>.<ext>`、每小时/每日上限防刷、失败记明确错误码、D1 写失败时清掉已上传的 R2 对象、写 audit_logs |
| 读取 | `GET /api/uploads/file/<key>` 公开读（帖子图须对未登录访客可见）；key 须严格符合形状，否则 404；`Cache-Control: public, max-age=31536000, immutable` |
| 删除 | `DELETE /api/uploads/{id}`：本人或管理员；同时清 R2 对象与 D1 记录并记审计 |
| 列表/统计 | `GET /api/uploads`（自己的；管理员 `all=1`）、`GET /api/admin/uploads/stats`（配置 + 总量/按用途用量） |
| 前端 | `components/ImageUploader.tsx`（选文件、XHR 上传进度、失败重试、预览、删除已传图；手机 H5 可用）；已接入：发帖表单（与贴链接共存）、文章封面 `featured_image`、广告素材 `image_url` |
| 后台可配 | `/admin/settings`「图片上传」节：单文件上限（1–20MB）、允许类型（JPEG/PNG/WebP/GIF 复选）、每小时/每日上限、存储用量展示；配置存 `system_settings.upload_config` JSON，缺键回 `lib/uploads.ts` 默认值 |
| 安全 | 帖子发帖接口校验图片 URL（`lib/uploads.ts isSafeImageUrl`）：只接受 http(s) 外链或本站上传路径，拒绝 `javascript:`/`data:`/`vbscript:`/协议相对 URL；详情页与列表页渲染前再过滤一次（历史脏数据不渲染）；不引第三方上传脚本 |

## 部署清单（按顺序，总协调人执行）

1. **用户在 Dashboard 启用 R2 并建桶**（API 绕不过）：
   dash.cloudflare.com（Tronglanh39@gmail.com）→ 左侧 **Storage & databases → R2 → Overview**
   → 点 **Enable R2**（开通需绑定付款方式；免费额度每月 10GB 存储/100 万次写/1000 万次读，额度内 $0）
   → 回到 R2 Overview → **Create bucket** → 名称 `jb8-ai-uploads` → Location **Automatic** → Storage class **Standard** → Create。
   建好后用 API `GET /client/v4/accounts/<id>/r2/buckets` 核实桶在列表中（开通后计费同步通常需 1–2 分钟）。
2. **（若重试报权限错）**给部署 Token 加 R2 Edit 权限，或按 Workers 模板重建 Token。
3. 备份 D1 与代码（按 DEPLOY_CLOUDFLARE.md 第 10 节口径）。
4. 应用迁移到线上 D1：`npx wrangler d1 execute jb8-ai --remote --file database/migration-042-uploads-20261128.sql`
   （注意：与 B 轮并行，部署前核对 migration-042 编号未被 B 轮占用；若 B 轮已占 042，本文件须重编号并同步更新 tests 与本文档）。
   再跑 `npm run db:check-migrations` 自检（含 uploads 表即通过）。
5. 部署：`npm run cf:deploy`（或 deploy.py）。注意 wrangler.toml 已声明 R2 绑定，桶不存在时部署本身不报错，但上传接口会报 503。
6. 线上验证：登录用户上传一张本地图 → 发帖 → 帖子页图片显示；未登录上传 401；超大/非法类型 413/400；删除后图片 404；后台设置页改上限后立即生效。
7. Git：本轮改动随总协调人统一提交（工作树本就脏，HEAD e0f951d，本轮未 commit）。

## 本地验证（已做，2026-11-28 00:06–00:15）

- `tests/uploads.test.ts` 11/11：魔数、超限、非法类型、未登录 401、他人删 403、上传→读取→删除全链路、每小时限流、管理员用量统计、后台配置往返（`PUT /api/admin/settings` 写 `upload_config` 后上传接口即按新上限/类型校验）（内存 D1 + 内存 R2 替身）。
- 生产构建：在仓库内 `npm run cf:build` 失败，原因全是 B 轮进行中的文件
  （`app/api/admin/auth/mfa/*` 路由的 `_lib` 相对路径错、`tests/b-round-pentest.test.ts`、`e2e/*.spec.ts` + `playwright.config.ts` 缺 `@playwright/test` 类型），与本轮文件无关。
  为隔离验证，在 `~/workspace/jb8-a-verify`（仓库的副本，node_modules 硬链接复用，
  仅副本内 `next.config.ts` 临时加 `typescript.ignoreBuildErrors`，仓库原文件未动）
  跑 `npm run cf:build`：exit 0，OpenNext 构建完成。验证后副本已删除。
- 真实 Worker 实测（副本 + `wrangler dev` 本地 Miniflare R2/D1，preview 在 :8788；
  注意 :8787 当时被 B 轮的 preview 占用，首次误测命中了 B 轮服务——其本地库
  未应用 migration-042，上传报 503；改测 :8788 后全部通过）：
  注册 → 未登录上传 401 → 登录后 PNG 上传 201（R2 key `uploads/post/2026/11/<32hex>.png`，
  D1 有记录）→ 读图 200、字节与原文件一致、`Cache-Control: public, max-age=31536000, immutable`
  → 伪装文本冒充 PNG 400、6MB 超限 413 → 带上传图发帖 201 → 帖子详情页 200 且含
  `<img src="/api/uploads/file/…">`、社区列表页也含该图 → `javascript:` 图片发帖 400
  → 删除上传 200 后读图 404 → 管理员建号登录后 `/api/admin/uploads/stats` 200
  （配置 + 用量）→ 发帖页 200 且含“本地上传”按钮文案；`/ar/community/new` 307 到
  `/en/community/new?fallback=1`（趣社区仅 zh/en，符合既有规则）。
  后台设置页 curl 只拿到管理壳（AdminShell 客户端鉴权后才渲染正文，既有行为，
  市场行情等老栏目同样不在 SSR HTML 里）；“图片上传”节文案已确认在构建产物
  JS chunk 内，功能由 stats API 200 覆盖。
- 未做：真机 H5 点击上传（无真机；组件用原生 `<input type=file>`，与既有移动端表单同口径）；
  线上 R2 桶未建，线上验证待部署清单第 1–6 步。

## 已知局限

- R2 桶未建：线上上传在桶建好并部署前不可用，接口明确报 503（不假装成功）。
- 图片不做服务端压缩/缩略图：原图直存直出，大图流量计入 R2 读出（免费额度 10GB/月读出内免费，超额才计费）；缩略图如需再立项。
- 帖子图片删除只清 R2 与 D1：已发帖子引用的图片被删后帖子页对应图位消失（符合“删除后不可访问”），不做帖子正文反向清理。
- `vi.json` 为无 community 组的历史 stub（越南语已移出 9 语言），未补上传文案；趣社区只服务 zh-CN/en，不受影响。
