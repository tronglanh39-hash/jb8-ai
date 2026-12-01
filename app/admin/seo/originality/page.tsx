"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Ok, Pager, SelectField, useErr, type PageData } from "../../client";
import { EmptyState, PageHead, Section, StatusPill, Table } from "../../ui";
import { ORIGINALITY_NOTICE } from "@/lib/seo/types";

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];

const CHECK_TYPE_LABELS: Record<string, string> = {
  competitor_text: "竞品文字相似度",
  self_duplication: "自有文章重复度",
  structure: "结构相似度（二期）",
  source: "来源核验（二期）",
  image: "图片版权检查（二期）",
};

const RISK_LABELS: Record<string, string> = {
  low: "低风险",
  medium: "中风险",
  high: "高风险",
  block: "拦截",
};

function riskTone(risk: string): "green" | "amber" | "red" {
  if (risk === "low") return "green";
  if (risk === "medium") return "amber";
  return "red";
}

interface QueueArticle {
  id: string;
  slug: string;
  category: string;
  status: string;
  updated_at: string;
}

interface ReportItem {
  id: string;
  check_type: string;
  score: number;
  risk_level: string;
  details: Record<string, unknown>;
  checked_by: string;
  passed: number;
}

interface ReportGroup {
  locale: string;
  checked_at: string;
  overall_risk: string;
  passed: number;
  items: ReportItem[];
}

interface OriginalityDetail {
  article_id: string;
  latest: Record<string, ReportGroup>;
  history: ReportGroup[];
  total: number;
}

function asMatches(details: Record<string, unknown>): Array<{ url: string; score: number; snippet: string }> {
  const list = details.matches;
  if (!Array.isArray(list)) return [];
  return list
    .filter((m): m is Record<string, unknown> => !!m && typeof m === "object")
    .map((m) => ({
      url: typeof m.url === "string" ? m.url : "",
      score: typeof m.score === "number" ? m.score : 0,
      snippet: typeof m.snippet === "string" ? m.snippet : "",
    }));
}

/** SEO 原创检测：检测队列 + 结果页（五项分数/风险/命中对照）+ 人工复核 + 历史。 */
export default function AdminSeoOriginalityPage() {
  const [queue, setQueue] = useState<PageData<QueueArticle> | null>(null);
  const [queuePage, setQueuePage] = useState(1);
  const [locale, setLocale] = useState("zh-CN");
  const [selectedId, setSelectedId] = useState("");
  const [selectedSlug, setSelectedSlug] = useState("");
  const [report, setReport] = useState<OriginalityDetail | null>(null);
  const [resultLocale, setResultLocale] = useState("zh-CN");
  const [runningId, setRunningId] = useState("");
  const [reviewCheckId, setReviewCheckId] = useState("");
  const [verdict, setVerdict] = useState("approved");
  const [comment, setComment] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const { err, setErr, run } = useErr();

  const loadQueue = useCallback(
    (page: number) =>
      run(async () => {
        const data = await api<PageData<QueueArticle>>(
          `/api/admin/cms-articles?status=in_review&page=${page}&limit=10`,
        );
        setQueue(data);
      }),
    [run],
  );

  useEffect(() => {
    void loadQueue(queuePage);
  }, [loadQueue, queuePage]);

  const loadReport = useCallback(
    (articleId: string) =>
      run(async () => {
        const data = await api<OriginalityDetail>(`/api/admin/seo/originality/${articleId}`);
        setReport(data);
        const locales = Object.keys(data.latest);
        const first = locales.includes(locale) ? locale : (locales[0] ?? locale);
        setResultLocale(first);
        const firstGroup = data.latest[first];
        setReviewCheckId(firstGroup?.items[0]?.id ?? "");
      }),
    [locale, run],
  );

  const runCheck = (articleId: string, slug: string) =>
    run(async () => {
      setOkMsg("");
      setRunningId(articleId);
      try {
        await api(`/api/admin/seo/originality/run`, {
          method: "POST",
          body: JSON.stringify({ article_id: articleId, locale }),
        });
        setSelectedId(articleId);
        setSelectedSlug(slug);
        await loadReport(articleId);
        setOkMsg(`检测完成：${slug}（${locale}）`);
      } finally {
        setRunningId("");
      }
    });

  const submitReview = () =>
    run(async () => {
      setOkMsg("");
      if (!reviewCheckId) {
        setErr("请先选择一条检测记录");
        return;
      }
      await api(`/api/admin/seo/originality/${reviewCheckId}/review`, {
        method: "POST",
        body: JSON.stringify({ verdict, comment }),
      });
      setOkMsg(verdict === "approved" ? "复核通过已记录" : "驳回已记录，文章需修改后重新检测");
      setComment("");
      if (selectedId) await loadReport(selectedId);
    });

  const current = report?.latest[resultLocale] ?? null;

  return (
    <div>
      <PageHead
        title="原创检测"
        intro="发布前的最后一道原创关：竞品文字相似度与自有重复度自动检测，中风险须人工复核，高风险/拦截不得放行。"
        source="seo_originality_checks（migration-061）"
      />
      <p className="mt-3 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-sm text-text-dim">
        {ORIGINALITY_NOTICE}。阈值均为初值待校准（v1-initial），以实测语料校准后定终值。
      </p>
      <Err text={err} />
      <Ok text={okMsg} />

      <Section title="检测队列" desc="待审（in_review）文章按语言逐篇检测；先选语言，再对单篇运行检测。">
        <div className="flex flex-wrap items-end gap-3 border-b border-line bg-surface px-4 py-3">
          <div className="w-48">
            <SelectField
              label="检测语言"
              value={locale}
              onChange={setLocale}
              options={LOCALES.map((l) => ({ value: l, label: l }))}
            />
          </div>
          <span className="pb-2 text-xs text-text-faint">队列共 {queue?.total ?? 0} 篇待审文章</span>
        </div>
        <Table
          headers={["文章", "分类", "更新时间", "操作"]}
          rows={(queue?.items ?? []).map((a) => [
            <span key="s" className="font-medium text-text">{a.slug}</span>,
            a.category,
            <span key="t" className="text-text-dim">{a.updated_at?.slice(0, 19).replace("T", " ") ?? "—"}</span>,
            <span key="op" className="flex gap-2">
              <Btn disabled={runningId === a.id} onClick={() => void runCheck(a.id, a.slug)}>
                {runningId === a.id ? "检测中…" : "运行检测"}
              </Btn>
              <Btn
                kind="ghost"
                onClick={() => {
                  setSelectedId(a.id);
                  setSelectedSlug(a.slug);
                  void loadReport(a.id);
                }}
              >
                查看结果
              </Btn>
            </span>,
          ])}
          empty={<EmptyState title="暂无待审文章" desc="当前没有 in_review 状态的文章进入检测队列。" />}
        />
        {queue ? (
          <div className="border-t border-line bg-surface px-4 pb-4">
            <Pager page={queue.page} pages={queue.pages} total={queue.total} onPage={setQueuePage} />
          </div>
        ) : null}
      </Section>

      {selectedId ? (
        <Section
          title={`检测结果：${selectedSlug}`}
          desc="五项检测各自的分数、风险等级与命中对照（截断显示）；总体风险取五项最高者。"
        >
          {!report || Object.keys(report.latest).length === 0 ? (
            <EmptyState title="暂无检测记录" desc="该文章尚未运行过原创检测，请先在队列中运行检测。" />
          ) : (
            <div>
              <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-4 py-3">
                {Object.keys(report.latest).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => {
                      setResultLocale(l);
                      setReviewCheckId(report.latest[l]?.items[0]?.id ?? "");
                    }}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                      resultLocale === l
                        ? "bg-brand text-brand-ink"
                        : "border border-line bg-surface-2 text-text-dim"
                    }`}
                  >
                    {l}
                  </button>
                ))}
                {current ? (
                  <span className="ml-2 flex items-center gap-2 text-sm text-text-dim">
                    总体风险
                    <StatusPill text={RISK_LABELS[current.overall_risk] ?? current.overall_risk} tone={riskTone(current.overall_risk)} />
                    <span className="text-text-faint">检测于 {current.checked_at?.slice(0, 19).replace("T", " ")}</span>
                  </span>
                ) : null}
              </div>
              {current ? (
                <Table
                  headers={["检测项", "分数", "风险", "命中对照（截断）", "阈值"]}
                  rows={current.items.map((item) => {
                    const matches = asMatches(item.details);
                    const best = (item.details.best_match as { url?: string; snippet?: string } | null) ?? null;
                    return [
                      CHECK_TYPE_LABELS[item.check_type] ?? item.check_type,
                      `${(item.score * 100).toFixed(1)}%`,
                      <StatusPill
                        key="r"
                        text={RISK_LABELS[item.risk_level] ?? item.risk_level}
                        tone={riskTone(item.risk_level)}
                      />,
                      <div key="m" className="max-w-md space-y-1 text-xs text-text-dim">
                        {best?.url ? (
                          <p className="break-all">
                            <span className="text-brand">对照：</span>
                            {best.url}
                          </p>
                        ) : null}
                        {best?.snippet ? <p>“{best.snippet}”</p> : null}
                        {matches.length > 1
                          ? matches.slice(1).map((m) => (
                              <p key={m.url} className="break-all text-text-faint">
                                {m.url}（{(m.score * 100).toFixed(1)}%）
                              </p>
                            ))
                          : null}
                        {matches.length === 0 && typeof item.details.note === "string" ? (
                          <p>{item.details.note}</p>
                        ) : null}
                        {matches.length === 0 && !item.details.note ? <span>—</span> : null}
                      </div>,
                      <span key="t" className="text-xs text-text-faint">
                        {typeof item.details.threshold_note === "string" ? item.details.threshold_note : "初值待校准"}
                      </span>,
                    ];
                  })}
                />
              ) : null}
              <div className="border-t border-line bg-surface px-4 py-3 text-xs text-text-faint">
                {ORIGINALITY_NOTICE}。第 3–5 项（结构相似度 / 来源核验 / 图片版权检查）为二期实现，一期人工清单先行。
              </div>
            </div>
          )}
        </Section>
      ) : null}

      {current ? (
        <Section title="人工复核" desc="中风险须人工复核通过后才能发布；高风险/拦截只能驳回，不得人工放行；驳回须填写理由。">
          <div className="space-y-4 bg-surface px-4 py-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="检测记录"
                value={reviewCheckId}
                onChange={setReviewCheckId}
                options={current.items.map((item) => ({
                  value: item.id,
                  label: `${CHECK_TYPE_LABELS[item.check_type] ?? item.check_type}（${RISK_LABELS[item.risk_level] ?? item.risk_level}）`,
                }))}
              />
              <SelectField
                label="复核结论"
                value={verdict}
                onChange={setVerdict}
                options={[
                  { value: "approved", label: "通过" },
                  { value: "rejected", label: "驳回" },
                ]}
              />
            </div>
            <label className="block text-sm text-text-dim">
              <span className="font-medium text-text">复核意见{verdict === "rejected" ? "（必填）" : ""}</span>
              <textarea
                value={comment}
                rows={3}
                placeholder="填写复核理由；驳回时必填"
                onChange={(e) => setComment(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-text outline-none placeholder:text-text-faint"
              />
            </label>
            <div>
              <Btn onClick={() => void submitReview()}>提交复核</Btn>
            </div>
          </div>
        </Section>
      ) : null}

      {report && report.history.length > 0 ? (
        <Section title="检测历史" desc="按文章聚合历次检测（分数变化、检测时间）。">
          <Table
            headers={["语言", "检测时间", "总体风险", "通过"]}
            rows={report.history.map((h, i) => [
              h.locale,
              <span key={`t${i}`} className="text-text-dim">{h.checked_at?.slice(0, 19).replace("T", " ")}</span>,
              <StatusPill key={`r${i}`} text={RISK_LABELS[h.overall_risk] ?? h.overall_risk} tone={riskTone(h.overall_risk)} />,
              h.passed ? "通过" : "未通过",
            ])}
          />
        </Section>
      ) : null}
    </div>
  );
}
