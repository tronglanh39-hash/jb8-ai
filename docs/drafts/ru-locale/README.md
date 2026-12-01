# ru-locale — 俄语词典草稿（AI 初稿，待人工审校）

> **本批译文为 AI 起草初稿，待母语人工审校后方可上线。**
> Черновик, подготовленный ИИ; перед публикацией требуется проверка носителем языка.

## 文件

| 文件 | 内容 |
|---|---|
| `ru.json` | 主界面词典：27 个 section、**564 个 key**，与 `locales/zh-CN.json` 一一对应（缺 0 / 多 0，脚本逐项核对；占位符 0 错配；无残留中文） |
| `ru-code-snippets.md` | 小型按语言映射的 ru 草稿（TOP5_UI 19、ERROR_STRINGS 7、AUTH_ERROR_MESSAGES 24、REVIEW_ERROR_MESSAGES 23、详情页模板 18 + 平台覆盖 9、Fun Web 子类目 4）+ LEGAL_CONTENT 与 chains notes 的体量统计与处理建议 + `{count}` 清单 + 最需复核的 10 条 |
| `README.md` | 本说明 |

## 关键数字（脚本实测）

- **564 个 key，不是 563**：任务书所写 563 与文件实测不符。`locales/zh-CN.json` 与 `locales/en.json` 的递归叶子 key 数均为 **564**（多出的 1 个是 `market.retry`「重试」/「Retry」，已补译为「Повторить」）。ru.json 与 zh-CN 逐 section 对照：27/27 个 section 键数一致，缺 key 0、多 key 0。
- 含 `{count}` 的 key：**20 条**（清单见 `ru-code-snippets.md` §9，复数形态需人工复核）。
- 其他含占位符的 key：16 条（`{n}` `{page}` `{q}` `{source}` `{max}` `{range}` `{name}` `{date}` `{views}` `{likes}` `{platform}` `{rating}` `{stars}` `{pct}` `{label}`），已逐条核对原样保留。
- LEGAL_CONTENT：7 篇 × 9 语言 = 63 条、207 段、32,912 字符（9 语言合计）；ru 正文估算约 5,300–5,800 词——**只统计，未翻译**。
- chains notes-i18n：144 条中文原文 × 7 语言 = 1,008 条译文（75,866 字符）+ 5 条动态模板 × 7 语言 = 35 条模板译文——**只统计，未翻译**。

## 翻译口径

- 自然、专业、符合俄罗斯用户习惯的俄语（西里尔字母），中性正式，「вы」口吻；界面文案简短优先。
- 品牌名、产品名、币种代码、缩写不译：JB8.ai、Binance、OKX、Bybit、BTC、ETH、USDT、TRX、BNB、SOL、TON、MetaMask、Telegram、KYC、Gas 等保持原文；「18+」保持原样。
- 模板占位符原样保留；不确定的译法宁可直译并在片段文件里标注「待审」。
- 俄语 3 种复数形态与现有 `fmt()` 简单替换冲突：本稿一律用属格复数通用形（5+ 形态），`{count}` 清单已列出，须人工复核/决定是否升级 `fmt()`。

## 未做的事

- 未改任何代码、未碰数据库：只新增本目录下 3 个文件。
- 未翻译 LEGAL_CONTENT 正文与 notes-i18n 全文（只统计 + 处理建议，见片段文件 §7–§8）。
- 未处理 `docs/i18n-patch-d.json` 等其他补丁文件中的其余七语言译文、平台名/奖励/FAQ/文章等 DB 内容——不在本次任务范围内。
