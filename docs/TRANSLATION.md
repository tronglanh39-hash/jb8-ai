# JB8.ai 自动翻译说明（TRANSLATION）

依据：需求书多语言章节与 2026-11-25 整改要求。自动翻译只做“初稿”，
重要内容须人工审校；已审校（reviewed）的译文绝不被自动翻译覆盖。

## 1. 提供方：MyMemory（免费，无密钥）

- 接口：`GET https://api.mymemory.translated.net/get?q=…&langpair=<源>|<目标>`
  （实现见 `lib/translate.ts` 的 `translateWithMyMemory`）。
- **Google / DeepL 均未接入**（无密钥），本模块不声称接入。
- 限制（必须如实告知）：
  - 匿名调用约 **5000 字符/天**，超限返回 HTTP 429 / `responseStatus: 429`，
    提示 `MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY`，
    并告知下次可用时间。代码把这种情况识别为翻译失败（job 记 `failed`，
    可重试），**绝不把警告文本当作译文入库**。
  - 质量为免费机器翻译水平，仅作初稿；术语、品牌名、数字、链接须人工复核。
  - 单次请求不宜过长：实现按句切分（每段 ≤450 字符）分段翻译再拼接。
- 实测（2026-11-25，子代理 C）：直接调接口返回 HTTP 429，
  `MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.
  NEXT AVAILABLE IN 02 HOURS 16 MINUTES`——当日匿名额度已用完（出口 IP
  共享额度），翻译接口未能成功译出。`translateWithMyMemory` 对此抛错
  “MyMemory 免费额度已用完（429，匿名约 5000 字符/天），请稍后再试。”，
  翻译任务会记为 `failed`，待额度恢复（约 2 小时后）再调重试接口。
  如需稳定额度，应申请 MyMemory 免费 key（`key` 参数）或改用付费
  翻译服务——两者均需用户另外提供密钥，本次整改不代办。

## 2. 支持的语言（9 种）

`zh-CN` `zh-TW` `en` `ko` `ja` `ar` `th` `es` `fr`。
越南语 `vi` 已按 2026-11-25 整改文件移除，不在翻译接口的允许列表内
（`lib/translate.ts` 的 `SUPPORTED_TRANSLATION_LOCALES`）。

## 3. 术语表保护

- 术语来源：D1 `glossary`（`protected=1`），无 D1 或读不到时用
  `lib/translate.ts` 的 `FALLBACK_GLOSSARY`（与 `lib/d1.ts` 种子一致，
  如 JB8.ai、Binance、OKX、USDT、BTC、Telegram 等）。
- 做法：翻译前把术语替换为占位符 `__JB8TERM<n>__`（按词长降序，先换长词），
  译完再还原。占位符本身不参与翻译。
- 局限：免费机翻偶尔会改写/拆分占位符，还原失败时术语可能残留占位符；
  因此术语保护是“尽力而为”，审校时须重点检查品牌名与币种符号。

## 4. 缓存与“已审校不覆盖”

- 缓存：同一（`entity`、`field`、源文、`target_locale`）已有 `done` 的
  `translation_jobs` 时直接复用，不重复调接口（`findCachedTranslation`）。
- 已审校保护：同一实体/字段/目标语言已有 `status='reviewed'` 的记录时，
  `translateEntity` 直接返回该译文，**不建新 job、不调接口、不覆盖**
  （`findReviewedTranslation`）。
- 重试：失败的 job（`status='failed'`）可调
  `POST /api/admin/translate/[id]/retry` 重新翻译；`done` / `reviewed` /
  `pending` 的任务不可重试。

## 5. 接口

| 接口 | 权限 | 说明 |
| --- | --- | --- |
| `GET /api/admin/translate?status=&entity=&target_locale=&limit=&offset=` | 管理员，`translations` | 翻译任务列表 |
| `POST /api/admin/translate` | 管理员，`translations` | Body：`{ entity, entity_id, field, source_locale, target_locale, source_text }`（源文 ≤10000 字符，源语言 ≠ 目标语言）。成功返回 `{ ok:true, job:{id,status:"done"}, translatedText, cached, fromReviewed, provider:"mymemory" }`；翻译失败返回 502，但 job 已入库（含 `job.id` 与 `retry` 地址）。写操作记审计 |
| `POST /api/admin/translate/[id]/retry` | 管理员，`translations` | 仅 `failed` 可重试；成功改 `done`，失败仍为 `failed`（`error` 更新）。写操作记审计 |

`translation_jobs` 表字段见 `database/d1-schema.sql`（`status`：
`pending` / `done` / `failed` / `reviewed`，`provider` 默认为
`mymemory`）。

## 6. 平台动态自动翻译：Workers AI（2026-12-03，迁移 080）

- 提供方：Cloudflare Workers AI `@cf/meta/m2m100-1.2b`（同 Cloudflare 账号，
  无新密钥；`wrangler.toml` / `wrangler.staging.toml` 的 `[ai]` 绑定，
  实现见 `lib/workers-ai.ts`）。免费计划含 10,000 Neurons/天；实测单条
  短译约 1.1–1.2 Neurons，满量（约 40 条/天 × 9 语种）约 1,100 Neurons/天，
  约 $0.02/天，无需付费计划。2026-12-03 实测 REST API 三组语对
  （zh→en、ko→en、zh→ja）均 200。
- 与 MyMemory 无关：动态翻译**不用** MyMemory（匿名额度 5,000 字/天，
  流量约 72,000 字/天，不可行；2026-11-25 已在 Workers 共享 IP 上 429），
  无 MyMemory 回退——回退即原文。
- 设计：入库/发布时翻译一次、按语种存行（`evaluation_update_translations`
  表，`update_id` + `locale` 主键；每条动态 9 行，除源语种外全部语种；
  源语种读原文不存行；zh-CN 源文的 zh-TW 行直接抄原文、反之亦然，
  模型无繁简区分码）。读取按语种取 `published` 行、缺行回退原文；
  **绝不在请求路径翻译**（首页 SSR / SSE / 轮询只读 D1）。
- 写路径：导入（批量）与单条发布时同步译完（每请求最多 2 条；
  免费计划每请求 50 子请求上限，单条最多 18 次 AI 调用）；超出部分插
  `pending` 行，由每 30 分钟定时扫（`lib/worker-scheduled.ts`）补译，
  每次最多 2 条、只处理最近 7 天内发布的动态。AI 不可用 / 翻译失败时记
  `failed` 行，发布本身不阻塞；已有 `published` 行的语种不再重译。
- 读路径：`lib/featured-feed.ts` 的 `getLiveFeaturedUpdates`
  全语种进流（原 `FEATURED_UPDATE_LOCALES` 门已删除），`app/api/home/
  featured/stream/route.ts` 水位检查同口径。
- 质量：m2m100-1.2b 为免费小模型，短标题可读、偶有生硬译法；动态为
  官方公告原文链接的摘要展示，译文仅作初稿，不承诺人工审校水平。

## 7. 未完成 / 待用户决定

- MyMemory 当日匿名额度已用完（见第 1 节实测）：额度恢复前自动翻译
  均会失败；如需立即恢复使用，需用户提供 MyMemory key 或改用其他
  翻译服务（均不在本次整改范围内）。
- 自动翻译目前只写 `translation_jobs`，**不自动回写**
  `platform_translations` / `fun_site_translations` /
  `article_translations` 的正式译文字段；译文须经人工审校（置为
  `reviewed`）后再由内容流程发布。
