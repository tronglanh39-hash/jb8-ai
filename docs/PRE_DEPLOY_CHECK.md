# 部署前检查（pre-deploy-check）

主会话部署前跑一次，一次查完三件事：冻结标志、备份、门禁。

## 跑法

```bash
node scripts/pre-deploy-check.mjs            # 全量：冻结 + 备份 + 全部 6 项门禁
node scripts/pre-deploy-check.mjs --fast     # 快速：冻结 + 备份 + 4 项快门禁（跳过 vitest + build）
npm run pre-deploy-check                     # = 全量
```

## 检查项

| 检查 | 通过条件 | 失败含义 |
| --- | --- | --- |
| freeze flag | `.freeze` 不存在 | 有另一场部署正在进行，或上次冻结没清——先处理再部署 |
| backup | `~/workspace/jb8-ai-backups/` 里最新的 `d1-jb8-ai-*.sql` 和 `jb8-ai-code-*.tar.gz` 都在且 < 24h | 部署前没备份（D1 + 代码），先备份再部署 |
| gate: tsc | `npx tsc --noEmit` exit 0 | 类型错误未清 |
| gate: eslint | `npm run lint` exit 0 | lint 错误未清 |
| gate: route-slugs | 同层动态段同名 | 路由冲突（5d44ad10 全站 500 的根因） |
| gate: tokens | 引用的自定义 token 都有定义 | 引用了被删的 token 类，上线即无样式 |
| gate: vitest | 全量测试 exit 0（--fast 跳过） | 测试失败未清 |
| gate: build | `npm run build` exit 0（--fast 跳过） | 构建失败 |

## 结果

- 每项一行 `PASS` / `FAIL` + 原因；末尾一行总结论。
- 全部通过 exit 0；任一项失败 exit 1，**不要部署**，先修 FAIL 项。
- build 被另一场构建占锁时会 FAIL（提示锁冲突），等对方构建结束再跑。

## 说明

- 本脚本只检查、不写树、不部署、不动 D1。
- 备份时效 24h：部署前备份（D1 + 代码 tar）是部署流程的硬性步骤，超过 24h 视为过期。
- 检查函数（checkFreeze / checkBackup / runGate）已导出，见 `tests/pre-deploy-check.test.ts` 的正反测试。
