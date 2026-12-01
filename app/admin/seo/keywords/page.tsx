"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Ok, Pager, SelectField, useErr, downloadCsv, type PageData } from "../../client";
import { EmptyState, PageHead, Section, StatusPill, Table } from "../../ui";

interface Keyword {
  id: string; keyword: string; locale: string; category: string;
  search_volume_note: string; difficulty_note: string; status: string;
}

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];
/** 语言 × 引擎矩阵（实施细化 §4）：每词按所属语言的引擎数生成目标行。 */
const MATRIX: Record<string, { engines: string[]; country: string; note?: string }> = {
  "zh-CN": { engines: ["google", "bing", "yahoo"], country: "global" },
  "zh-TW": { engines: ["google", "bing", "yahoo"], country: "TW" },
  en: { engines: ["google", "bing", "yahoo", "duckduckgo"], country: "global" },
  ko: { engines: ["naver", "google", "bing"], country: "KR", note: "Naver 行无设备维度" },
  ja: { engines: ["yahoo_jp", "google", "bing"], country: "JP", note: "yahoo_jp 行未接入（enabled=0）" },
  ar: { engines: ["google", "bing"], country: "global" },
  th: { engines: ["google", "bing"], country: "TH" },
  es: { engines: ["google", "bing"], country: "ES" },
  fr: { engines: ["google", "bing"], country: "FR" },
  ru: { engines: ["google", "bing"], country: "global", note: "一期只接 Google、Bing；Yandex 不接" },
};
/** 词库待补齐的语言（现状库无词，目标行待补齐后生成）。 */
const PENDING_BANK = ["fr", "th", "ru"];

/** 关键词库：复用 cms_article_keywords + 目标矩阵展开说明。 */
export default function AdminSeoKeywordsPage() {
  const [keywords, setKeywords] = useState<PageData<Keyword> | null>(null);
  const [locale, setLocale] = useState("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (locale) sp.set("locale", locale);
    setKeywords(await api<PageData<Keyword>>(`/api/admin/cms-keywords?${sp}`));
  }, [page, locale]);

  useEffect(() => { void run(load); }, [load, run]);

  const matrix = locale ? MATRIX[locale] : null;

  function exportCsv() {
    if (!keywords) return;
    downloadCsv("seo-keywords.csv", keywords.items.map((k) => ({
      keyword: k.keyword, locale: k.locale, category: k.category,
      search_volume_note: k.search_volume_note || "待实测",
      difficulty_note: k.difficulty_note || "待实测", status: k.status,
    })), ["keyword", "locale", "category", "search_volume_note", "difficulty_note", "status"]);
    setOkMsg("关键词已导出 CSV。");
  }

  return (
    <div>
      <PageHead title="关键词库" intro="关键词唯一管理入口（复用 cms_article_keywords）；每词按语言 × 引擎矩阵展开监控目标。搜索量/难度未回填前显示“待实测”，不编数字。" actions={<Btn kind="subtle" onClick={exportCsv}>导出 CSV</Btn>} />
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40">
          <SelectField label="语言" value={locale} onChange={(v) => { setLocale(v); setPage(1); }}
            options={[{ value: "", label: "全部" }, ...LOCALES.map((l) => ({ value: l, label: PENDING_BANK.includes(l) ? `${l}（词库待补齐）` : l }))]} />
        </div>
      </div>

      {locale && PENDING_BANK.includes(locale) ? (
        <p className="mt-4 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-text-dim">
          {locale} 词库待补齐：现状库无该语言词，待按词库规则补齐（每语言组 6 主题 × 5 词）后生成目标行。
        </p>
      ) : null}
      {locale && matrix?.note ? (
        <p className="mt-4 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-text-dim">{matrix.note}</p>
      ) : null}
      {locale === "ko" ? (
        <p className="mt-4 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-text-dim">ko Naver 行：无设备维度（device 仍记 desktop，报表标注不支持，不伪造设备分排名）。</p>
      ) : null}
      {locale === "ja" ? (
        <p className="mt-4 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-text-dim">ja yahoo_jp 行：未接入（目标行生成但 enabled=0；ja 先用 Google + Bing 覆盖）。</p>
      ) : null}

      <Section title={`关键词（共 ${keywords?.total ?? 0} 条）`} desc="搜索量/难度只记定性备注；量未回填时显示“待实测”。">
        {!keywords ? (
          <p className="text-sm text-text-faint">加载中…</p>
        ) : keywords.items.length === 0 ? (
          <EmptyState title="暂无关键词" desc={locale ? "该语言暂无关键词（词库待补齐）。" : "关键词库为空。"} />
        ) : (
          <Table
            headers={["关键词", "语言", "分类", "搜索量", "难度", "状态", "目标矩阵"]}
            rows={keywords.items.map((k) => [
              <span key="k" className="font-medium text-text">{k.keyword}</span>,
              k.locale,
              k.category,
              k.search_volume_note || <span key="v" className="text-text-faint">待实测</span>,
              k.difficulty_note || <span key="d" className="text-text-faint">待实测</span>,
              <StatusPill key="s" text={k.status} />,
              <Btn key="m" kind="subtle" onClick={() => setExpanded(expanded === k.id ? null : k.id)}>
                {expanded === k.id ? "收起" : "展开目标"}
              </Btn>,
            ])}
          />
        )}
      </Section>
      {keywords ? <Pager page={keywords.page} pages={keywords.pages} total={keywords.total} onPage={setPage} /> : null}

      {expanded && keywords ? (
        <Section title="目标矩阵展开" desc="该词按所属语言的引擎矩阵生成的监控目标组合（引擎 × 国家 × 语言 × 设备，桌面端先行）。">
          {(() => {
            const k = keywords.items.find((x) => x.id === expanded);
            if (!k) return <p className="text-sm text-text-faint">—</p>;
            const m = MATRIX[k.locale];
            if (!m) return <p className="text-sm text-text-faint">该语言暂无矩阵定义。</p>;
            return (
              <div>
                <p className="mb-3 text-sm text-text-dim">
                  关键词「{k.keyword}」（{k.locale}）共 {m.engines.length} 个组合：{m.engines.join("、")}，国家 {m.country}，设备 desktop，深度 TOP10，频率 weekly。
                </p>
                <Table
                  headers={["引擎", "国家", "语言", "设备", "深度", "频率", "备注"]}
                  rows={m.engines.map((e) => [
                    e,
                    m.country,
                    k.locale,
                    e === "naver" ? "desktop（无设备维度）" : "desktop",
                    "TOP10",
                    "weekly",
                    e === "yahoo_jp" ? "未接入" : e === "naver" ? "无设备维度" : "—",
                  ])}
                />
              </div>
            );
          })()}
        </Section>
      ) : null}
    </div>
  );
}
