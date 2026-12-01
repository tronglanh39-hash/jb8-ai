# JB8.ai 流量统计模块 D 组验证报告（2026-11-28）

本地验证，未部署生产，未写线上 D1。当前版本 8a1091bf。

## 结论

- tsc 0 错误；改动文件 ESLint 0 错误；生产构建 `npm run cf:build` 通过
  （首次被并发构建锁拦截、第二次遇 Turbopack 缓存损坏，清缓存后通过）。
- Vitest 全量：62 文件、807 用例全部通过（修复前）；修复后复跑 63 文件、
  813 用例全部通过——多出的 1 文件 5 用例是同期另一轮的
  tests/top5-real-import.test.ts，另 1 用例为 D 组新增；与本轮无关的
  失败为 0。
- 本地 D1 端到端：全新本地库依次应用 d1-schema + migration-031～039，
  migration-039 三次应用均成功（幂等）；HTTP 实测完整链路通过
  （上报去重 / 机器人 / DNT / 500 上限 / 聚合 / CSV / 无表降级）。

## 失败 exec 记录查明

本会话无法直接查看 A+B+C 组那条 exec 记录原文（无日志文件落盘）。
逐项核对未发现遗留未完成事项：全部 11 个新建文件与 4 个修改文件均在，
26 用例、tsc、ESLint 均复现通过。D 组在验证中复现了两次构建 exit 1，
均为环境原因而非代码缺失：

1. 首次 `cf:build` 被 “Another next build process is already running” 拦截——
   当时另一轮（核查轮）正在跑 `opennextjs-cloudflare build && deploy`。
2. 第二次 `cf:build` 失败于 Turbopack 缓存损坏
   （`.next/cache/turbopack/.../00000033.sst: No such file or directory`），
   很可能是并发构建中途被替换/中断所致；删除 `.next/cache/turbopack` 后
   重跑通过。
3. 另有一次第二台 `wrangler dev` 启动失败（`.open-next/worker.js` 不存在），
   同样是同一时刻另一轮正在重新构建 `.open-next`；其部署进程结束后重起成功。

最可能的解释：A+B+C 组那条失败 exec 就是在与核查轮并发构建时撞上
构建锁/缓存损坏。代码与测试本身无缺失。

## 全量验证

- `npx tsc --noEmit`：0 错误。
- ESLint 改动文件（13 个）：0 错误；全量 `npx eslint .` 堆内存溢出
  （exit 134，JavaScript heap out of memory，约 2GB 上限），与任务预期一致；
  改跑源码范围 `npx eslint app lib components tests scripts`：0 错误，
  8 warnings，全部位于另一轮的 scripts/top5-*.mjs（未使用的
  eslint-disable 指令），流量文件 0 警告。
- `npm run cf:build`：通过（exit 0）。98/98 静态页生成；路由含
  `/admin/traffic`、` /api/admin/traffic`、`/api/admin/traffic/export`、
  `/api/track/pageview`；无 Suspense / useSearchParams 报错；
  `TrafficBeacon` 在 `app/[locale]/layout.tsx` 中有 `<Suspense>` 包裹。
- Vitest 全量：62 文件、807 用例全部通过（修复前）。

## 本地 D1 端到端（wrangler --local，--persist-to /tmp/traffic-e2e/state）

- d1-schema + migration-031～039 依次 `--file` 应用，退出码均为 0
  （注意：不得用管道接 tail 取退出码，会掩盖 wrangler 的真实退出码）。
- migration-039 共应用 3 次，均 exit 0；核对：表存在、12 列、5 个命名索引
  + 2 个 autoindex、0 行——幂等成立。
- `wrangler dev`（端口 8787）实测：
  - POST /api/track/pageview：首报 counted:true；同 session 同页重复
    counted:false/deduped:true；不同页/会话分别计；机器人 UA
    counted:false/reason:bot；DNT:1 counted:false/dnt:true；
    非法 path 400 INVALID_PATH；utm 参数剥离后同页去重；
    同一 session 505 条不同 path：counted=500、limited=5，库内该会话正好 500 行。
  - GET /api/admin/traffic（2026-11-27）：summary {pv:506, uv:2, sessions:6}，
    与库内行数逐项核对一致；Top 页 /zh-CN pv=4；来源 google.com=1；
    设备 desktop 505/mobile 1；浏览器 chrome 505/safari 1；国家为空
    （本地无 cf-ipcountry）；语言 '' 501/zh-CN 5；默认 30d 返回 30 天序列。
  - GET /api/admin/traffic/export：200，UTF-8 BOM，两段结构，
    `date,pv,uv,sessions` 行 `2026-11-27,506,2,6`，Top 页行正确；
    Content-Disposition attachment，文件名含日期范围；未登录 401。
  - GET /api/admin/dashboard：trafficToday {pv:506, uv:2} 与报表一致。
  - /admin/traffic 页 200、含“流量统计”（客户端组件拉 API 渲染，
    SSR HTML 内无数字属预期）。
- 无表降级（仅 d1-schema 的全新本地库，端口 8788）：
  GET /api/admin/traffic 200 全 0；dashboard trafficToday {0,0}；
  export 200、CSV 零值行；三者均不崩。另：无表时 POST /api/track/pageview
  返回 502 RECORD_FAILED（见遗留说明）。

## 修复清单（D 组小修）

1. `lib/traffic.ts` parseTrafficRange：自定义日期范围的重复计算消除。
   原代码先调 `dayList()` 生成整段日期只为数长度，而 `getTrafficStats()`
   里又生成一次；改为日期算术直接算天数。附带发现：原截断分支是死代码——
   `dayList()` 内部上限 366，`days.length > 366` 永假，超长范围实际从不截断，
   与文档“超过 366 天时截断”不符；现按文档意图截断为 to 前 365 天。
2. `tests/traffic-admin.test.ts`：新增 1 用例锁定上述行为
   （2025-01-01..2026-11-27 截断为 from=2025-11-27；正好 366 天不截断）。
   流量测试 26 → 27 用例，tsc/ESLint 仍 0 错误。
3. 构建环境修复（非代码）：删除损坏的 `.next/cache/turbopack` 后构建通过。

注意：修复 1 改动了 `lib/traffic.ts`，发生在核查轮构建快照（22:01）之后；
其正在部署的包不含本次改动，行为等价（仅超 366 天范围按文档截断），
测试已覆盖。是否随下一轮部署带上，由父协调器决定。

## 仍未验证事项

- 真实浏览器与真机未验：TrafficBeacon 实际触发上报、报表页渲染交互、
  总览 KPI 卡视觉、H5 表现均未在浏览器中验证（本地 dev 仅 curl 测接口与 HTML）。
- 未部署生产：线上 D1 未应用 migration-039，线上流量统计未生效；
  部署前须按 migration-039 头注释顺序先备份、应用 031～039 再部署代码。
- 无表时 POST /api/track/pageview 返回 502（非静默丢弃）：当前认为是
  正确行为（迁移未应用属于部署顺序错误，应显性报错而非悄悄丢数据），
  但若产品要求“旧库上报也不报错”，需另行决定。
- ESLint 全量 OOM 已确认（exit 134，堆内存溢出），源码范围 0 错误、8 warnings
  （均在另一轮的 scripts/top5-*.mjs，不属本轮）。
- 另一轮 `opennextjs-cloudflare build && deploy` 在验证期间完成了一次部署
  （06:02，版本 619fc483，线上已应用迁移 029–037，038/039 待应用；
  线上流量上报目前返回 RECORD_FAILED，正因 039 未应用——与 D 组本地
  无表降级实测一致）；D 组未部署、未干预，该次部署内容不含本次 D 组小修。
