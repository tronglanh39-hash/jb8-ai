# locales — 界面词典

> **ru.json 是 AI 起草初稿，待母语人工审校后方可视为定稿。**
> `locales/ru.json` — черновик, подготовленный ИИ; перед признанием его
> окончательным требуется проверка носителем языка.
> （与 `docs/drafts/ru-locale/README.md`、`docs/drafts/ru-locale/ru-code-snippets.md`
> 首行标注同一口径；上线不等于已审校。）

## 语言

- 10 种语言：zh-CN、zh-TW、en、ko、ja、ar、th、es、fr、ru（2026-11-30 接入）。
- 每语言 702 key / 28 section，key 集完全一致（`tests/i18n-keys.test.ts` 强制）。
  （2026-11-30 俄语轮初为 701 key；线上复验补 `common.loading` 一 key，遂为 702。）
- `vi.json` 为已下线语言的保留文件，不计入 LOCALES。

## ru.json 的来源与偏差（2026-11-30 俄语轮）

- 基础：`docs/drafts/ru-locale/ru.json`（564 key，AI 初稿）。
- 补齐 138 key：草稿成稿时词典已从 564 增至 701 key，缺失部分（community 83、
  explorer 22、apps 13、articleCategory 8、platform 5、home 4、reviews 2、
  leaderboard 1）由本轮按同一 AI 初稿口径补译，见
  `docs/drafts/ru-locale/ru-supplement-138keys.json`；同样待母语审校。
- 删 1 key：草稿的 `home.featuredArticleLabel` 已在 P2 轮删除，其余 9 语言无此 key，
  ru 一并删除以保 key 集一致。
- 改 3 值（用户 2026-11-30 07:13 定名决定优先于草稿）：`nav.explorer` /
  `explorer.title` / `explorer.resultTitle` 统一为「Обозреватель блокчейна」
  （草稿分别为「Обозреватель」「Мультичейн-обозреватель блокчейна」「Результаты запроса」）。
- 改 1 值（用户决定）：`community.fallback` 九语言 + ru 一并改写（旧文案称趣社区
  「只提供中文与英文」，ru 上线后自相矛盾）。
- 复数：`platformCard.reviews/clicks/views`、`leaderboard.rankUp/rankDown` 用
  `lib/apps-strings.ts` 的 `{name:one|few|many}` 俄语复数语法；其余 `{count}` key
  中语法上仍有瑕疵的已改写为与数字无关的标签式（见 `tests/ru-plural-fmt.test.ts`）。
