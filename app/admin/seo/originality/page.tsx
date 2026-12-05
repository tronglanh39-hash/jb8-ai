"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Btn, Err, Ok, Pager, SelectField, useDirtyGuard, useErr, type PageData } from "../../client";
import { EmptyState, PageHead, Section, StatusPill, Table } from "../../ui";
import { ORIGINALITY_NOTICE } from "@/lib/seo/types";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];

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
  const t = getAdminDict(resolveAdminLocale()).seo;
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
  const commentDirty = useMemo(() => comment.trim() !== "", [comment]);
  const { guard: commentGuard, discardDialog: commentDiscardDialog } = useDirtyGuard(commentDirty);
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
        setOkMsg(t.originality.checkDone(slug, locale));
      } finally {
        setRunningId("");
      }
    });

  const submitReview = () =>
    run(async () => {
      setOkMsg("");
      if (!reviewCheckId) {
        setErr(t.originality.selectRecordFirst);
        return;
      }
      const verdictLabel = verdict === "approved" ? t.originality.verdictApproved : t.originality.verdictRejected;
      if (!window.confirm(t.originality.confirmReview(verdictLabel))) return;
      await api(`/api/admin/seo/originality/${reviewCheckId}/review`, {
        method: "POST",
        body: JSON.stringify({ verdict, comment }),
      });
      setOkMsg(verdict === "approved" ? t.originality.reviewApproved : t.originality.reviewRejected);
      setComment("");
      if (selectedId) await loadReport(selectedId);
    });

  const current = report?.latest[resultLocale] ?? null;

  return (
    <div>
      <PageHead
        title={t.originality.title}
        intro={t.originality.intro}
        source={t.originality.source}
      />
      <p className="mt-3 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-sm text-text-dim">
        {ORIGINALITY_NOTICE}{t.originality.thresholdNote}
      </p>
      <Err text={err} />
      <Ok text={okMsg} />
      {commentDiscardDialog}

      <Section title={t.originality.queueTitle} desc={t.originality.queueDesc}>
        <div className="flex flex-wrap items-end gap-3 border-b border-line bg-surface px-4 py-3">
          <div className="w-48">
            <SelectField
              label={t.originality.languageLabel}
              value={locale}
              onChange={setLocale}
              options={LOCALES.map((l) => ({ value: l, label: l }))}
            />
          </div>
          <span className="pb-2 text-xs text-text-faint">{t.originality.queueTotal(queue?.total ?? 0)}</span>
        </div>
        <Table
          headers={[t.originality.colArticle, t.originality.colCategory, t.originality.colUpdated, t.originality.colActions]}
          rows={(queue?.items ?? []).map((a) => [
            <span key="s" className="font-medium text-text">{a.slug}</span>,
            a.category,
            <span key="t" className="text-text-dim">{a.updated_at?.slice(0, 19).replace("T", " ") ?? "—"}</span>,
            <span key="op" className="flex gap-2">
              <Btn disabled={runningId === a.id} onClick={() => void runCheck(a.id, a.slug)}>
                {runningId === a.id ? t.originality.running : t.originality.runCheck}
              </Btn>
              <Btn
                kind="ghost"
                onClick={() =>
                  commentGuard(() => {
                    setComment("");
                    setSelectedId(a.id);
                    setSelectedSlug(a.slug);
                    void loadReport(a.id);
                  })
                }
              >
                {t.originality.viewResults}
              </Btn>
            </span>,
          ])}
          empty={<EmptyState title={t.originality.emptyQueue} desc={t.originality.emptyQueueDesc} />}
        />
        {queue ? (
          <div className="border-t border-line bg-surface px-4 pb-4">
            <Pager page={queue.page} pages={queue.pages} total={queue.total} onPage={setQueuePage} />
          </div>
        ) : null}
      </Section>

      {selectedId ? (
        <Section
          title={t.originality.resultTitle(selectedSlug)}
          desc={t.originality.resultDesc}
        >
          {!report || Object.keys(report.latest).length === 0 ? (
            <EmptyState title={t.originality.emptyReport} desc={t.originality.emptyReportDesc} />
          ) : (
            <div>
              <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-4 py-3">
                {Object.keys(report.latest).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() =>
                      commentGuard(() => {
                        setComment("");
                        setResultLocale(l);
                        setReviewCheckId(report.latest[l]?.items[0]?.id ?? "");
                      })
                    }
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
                    {t.originality.overallRisk}
                    <StatusPill text={t.originality.riskLabels[current.overall_risk] ?? current.overall_risk} tone={riskTone(current.overall_risk)} />
                    <span className="text-text-faint">{t.originality.checkedAt(current.checked_at?.slice(0, 19).replace("T", " ") ?? "—")}</span>
                  </span>
                ) : null}
              </div>
              {current ? (
                <Table
                  headers={[t.originality.colCheck, t.originality.colScore, t.originality.colRisk, t.originality.colMatches, t.originality.colThreshold]}
                  rows={current.items.map((item) => {
                    const matches = asMatches(item.details);
                    const best = (item.details.best_match as { url?: string; snippet?: string } | null) ?? null;
                    return [
                      t.originality.checkTypeLabels[item.check_type] ?? item.check_type,
                      `${(item.score * 100).toFixed(1)}%`,
                      <StatusPill
                        key="r"
                        text={t.originality.riskLabels[item.risk_level] ?? item.risk_level}
                        tone={riskTone(item.risk_level)}
                      />,
                      <div key="m" className="max-w-md space-y-1 text-xs text-text-dim">
                        {best?.url ? (
                          <p className="break-all">
                            <span className="text-brand">{t.originality.comparePrefix}</span>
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
                        {typeof item.details.threshold_note === "string" ? item.details.threshold_note : t.originality.thresholdDefault}
                      </span>,
                    ];
                  })}
                />
              ) : null}
              <div className="border-t border-line bg-surface px-4 py-3 text-xs text-text-faint">
                {ORIGINALITY_NOTICE}{t.originality.phase2Note}
              </div>
            </div>
          )}
        </Section>
      ) : null}

      {current ? (
        <Section title={t.originality.reviewTitle} desc={t.originality.reviewDesc}>
          <div className="space-y-4 bg-surface px-4 py-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label={t.originality.recordLabel}
                value={reviewCheckId}
                onChange={setReviewCheckId}
                options={current.items.map((item) => ({
                  value: item.id,
                  label: t.originality.recordOption(t.originality.checkTypeLabels[item.check_type] ?? item.check_type, t.originality.riskLabels[item.risk_level] ?? item.risk_level),
                }))}
              />
              <SelectField
                label={t.originality.verdictLabel}
                value={verdict}
                onChange={setVerdict}
                options={[
                  { value: "approved", label: t.originality.verdictApproved },
                  { value: "rejected", label: t.originality.verdictRejected },
                ]}
              />
            </div>
            <label className="block text-sm text-text-dim">
              <span className="font-medium text-text">{t.originality.commentLabel}{verdict === "rejected" ? t.originality.requiredSuffix : ""}</span>
              <textarea
                value={comment}
                rows={3}
                placeholder={t.originality.commentPlaceholder}
                onChange={(e) => setComment(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-text outline-none placeholder:text-text-faint"
              />
            </label>
            <div>
              <Btn onClick={() => void submitReview()}>{t.originality.submitReview}</Btn>
            </div>
          </div>
        </Section>
      ) : null}

      {report && report.history.length > 0 ? (
        <Section title={t.originality.historyTitle} desc={t.originality.historyDesc}>
          <Table
            headers={[t.originality.colLanguage, t.originality.colCheckedAt, t.originality.colOverallRisk, t.originality.colPassed]}
            rows={report.history.map((h, i) => [
              h.locale,
              <span key={`t${i}`} className="text-text-dim">{h.checked_at?.slice(0, 19).replace("T", " ")}</span>,
              <StatusPill key={`r${i}`} text={t.originality.riskLabels[h.overall_risk] ?? h.overall_risk} tone={riskTone(h.overall_risk)} />,
              h.passed ? t.originality.passedYes : t.originality.passedNo,
            ])}
          />
        </Section>
      ) : null}
    </div>
  );
}
