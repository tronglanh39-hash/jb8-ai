"use client";

/** 文章 CMS — 发布记录与统计 /admin/articles/stats：到期排期检查 + 各文章表现统计。 */
import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, useDirtyGuard, useErr, type PageData } from "../../client";
import { Card, ErrorState, PageHead, Section, StatusPill, Table } from "../../ui";
import { DonutChart, HBarList, LineChart } from "../../charts";
import { useCategoryOptions } from "../ArticleForm";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface ArticleRow {
  id: string; slug: string; category: string; status: string;
  publish_at: string | null; scheduled_at: string | null; expires_at: string | null;
  last_verified_at: string | null; view_count: number; click_count: number;
}

interface StatRow { article_id: string; date: string; views: number; clicks: number; ctr_note: string }

export default function AdminCmsStatsPage() {
  const { err, run } = useErr();
  const t = getAdminDict(resolveAdminLocale()).articleStats;
  const [okMsg, setOkMsg] = useState("");
  const [articles, setArticles] = useState<ArticleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [due, setDue] = useState<Array<{ slug: string; scheduled_at: string }>>([]);
  const [selectedId, setSelectedId] = useState("");
  const [stats, setStats] = useState<StatRow[]>([]);
  const [statForm, setStatForm] = useState({ date: "", views: "", clicks: "", ctr_note: "" });
  // F2 G3：补录表单填了未保存的值时切文章先确认（切文章会清空表单）。
  const { guard, discardDialog } = useDirtyGuard(
    selectedId !== "" && Boolean(statForm.date || statForm.views || statForm.clicks || statForm.ctr_note),
  );
  const [nowMs] = useState(() => Date.now());
  // 分类占比与行标签：读后台频道（失败回退旧分类），与 ArticleForm 共用同一 hook。
  const { options: categoryOptions, labels: categoryLabels } = useCategoryOptions();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const res = await api<PageData<ArticleRow>>("/api/admin/cms-articles?limit=100");
      if (res) setArticles(res.items);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    }
    const dueRes = await run(() => api<{ due: Array<{ slug: string; scheduled_at: string }> }>("/api/admin/cms-articles/publish-due"));
    if (dueRes) setDue(dueRes.due);
    setLoading(false);
  }, [run, t.loadFailed]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  const loadStats = async (articleId: string) => {
    // 切到另一篇文章时清空补录表单：未填完的浏览/点击值不得带到另一篇文章名下误写。
    if (articleId !== selectedId) setStatForm({ date: "", views: "", clicks: "", ctr_note: "" });
    setSelectedId(articleId);
    const res = await run(() => api<PageData<StatRow>>(`/api/admin/cms-articles/${articleId}/stats`));
    if (res) setStats(res.items);
  };

  const saveStat = async () => {
    if (!selectedId) return;
    const res = await run(() =>
      api(`/api/admin/cms-articles/${selectedId}/stats`, {
        method: "POST",
        body: JSON.stringify({
          date: statForm.date || undefined,
          views: Number(statForm.views || 0),
          clicks: Number(statForm.clicks || 0),
          ctr_note: statForm.ctr_note,
        }),
      }),
    );
    if (res) {
      setOkMsg(t.statSaved);
      setStatForm({ date: "", views: "", clicks: "", ctr_note: "" });
      await loadStats(selectedId);
    }
  };

  const publishDue = async () => {
    const res = await run(() => api<{ published: Array<{ slug: string }>; skipped: Array<{ slug: string; reason: string }> }>("/api/admin/cms-articles/publish-due", { method: "POST" }));
    if (res) {
      setOkMsg(t.publishDueDone(res.published.length, res.skipped));
      await load();
    }
  };

  const selected = articles.find((a) => a.id === selectedId);
  const totalViews = articles.reduce((n, a) => n + a.view_count, 0);
  // 分类占比：按文章分类分组（全部来自已加载的 articles）。
  const categoryDonut = categoryOptions.map((c) => ({
    label: c.label,
    value: articles.filter((a) => a.category === c.value).length,
  })).filter((d) => d.value > 0);
  const otherCount = articles.filter((a) => !categoryOptions.some((c) => c.value === a.category)).length;
  if (otherCount > 0) categoryDonut.push({ label: t.otherCategory, value: otherCount });

  return (
    <div>
      <PageHead title={t.title} intro={t.intro} source="D1 · cms_article_stats / cms_articles" />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}
      <Section title={t.dueSection}>
        <div className="p-4">
          <p className="text-sm text-zinc-300">
            {t.duePrefix}<strong>{due.length}</strong>{t.dueUnit}
            {t.dueSlugs(due.map((d) => d.slug))}
          </p>
          <p className="mt-1 text-xs text-zinc-500">{t.dueNote}</p>
          <div className="mt-3"><Btn onClick={() => void publishDue()}>{t.publishDueBtn}</Btn></div>
        </div>
      </Section>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold text-white">{t.categoryShare}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">{t.categoryShareSource}</p>
          <div className="mt-4">
            <DonutChart data={categoryDonut} size={170} thickness={24} centerLabel={t.centerLabel} />
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="font-semibold text-white">{t.viewsClicks}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">{t.viewsClicksSource(totalViews)}</p>
          <div className="mt-4">
            <HBarList
              rows={[...articles]
                .sort((a, b) => b.view_count - a.view_count)
                .slice(0, 8)
                .map((a) => ({ label: a.slug, value: a.view_count }))}
            />
          </div>
        </Card>
      </div>
      <Section title={loadErr || (loading && articles.length === 0) ? t.performanceTitleEmpty : t.performanceTitle(articles.length, totalViews)} desc={t.performanceDesc}>
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={load} />
        ) : (
        <Table
          headers={["Slug", t.colCategory, t.colStatus, t.colPublish, t.colViews, t.colClicks, t.colReminder, t.colActions]}
          loading={loading}
          rows={articles.map((a) => {
            const expired = a.status === "published" && a.expires_at && Date.parse(a.expires_at) <= nowMs;
            const stale = a.status === "published" && (!a.last_verified_at || nowMs - Date.parse(a.last_verified_at) > 90 * 24 * 60 * 60 * 1000);
            return [
              <span key="s" className="font-mono text-xs">{a.slug}</span>,
              <span key="c">{categoryLabels[a.category] ?? a.category}</span>,
              <StatusPill key="st" text={a.status} />,
              <span key="p" className="text-xs">{a.publish_at ? a.publish_at.slice(0, 10) : a.scheduled_at ? t.scheduled(a.scheduled_at.slice(0, 10)) : "—"}</span>,
              <span key="v">{a.view_count}</span>,
              <span key="cl">{a.click_count}</span>,
              <span key="w" className="text-xs text-red-300">{expired ? t.expired : stale ? t.stale : "—"}</span>,
              <span key="op">
                <button type="button" className="text-[#7cc4ff] hover:underline" onClick={() => guard(() => void loadStats(a.id))}>{t.viewStats}</button>
              </span>,
            ];
          })}
        />
        )}
      </Section>
      {selected ? (
        <Section title={t.dailyStatsTitle(selected.slug)}>
          <div className="px-4 pt-4">
            <LineChart
              series={[
                { label: t.chartViews, values: stats.map((s) => s.views), color: "#7C5CFF" },
                { label: t.chartClicks, values: stats.map((s) => s.clicks), color: "#7cc4ff" },
              ]}
              labels={stats.map((s) => s.date)}
              height={160}
            />
            <p className="mt-1 text-xs text-zinc-500">{t.dailySource}</p>
          </div>
          <Table
            headers={[t.colDate, t.colViews, t.colClicks, t.colNote]}
            rows={stats.map((s) => [
              <span key="d">{s.date}</span>,
              <span key="v">{s.views}</span>,
              <span key="c">{s.clicks}</span>,
              <span key="n">{s.ctr_note || "—"}</span>,
            ])}
          />
          <div className="grid gap-3 px-4 pt-4 sm:grid-cols-4">
            <Field label={t.dateLabel} value={statForm.date} onChange={(v) => setStatForm({ ...statForm, date: v })} placeholder="YYYY-MM-DD" />
            <Field label={t.viewsLabel} value={statForm.views} onChange={(v) => setStatForm({ ...statForm, views: v })} placeholder="0" />
            <Field label={t.clicksLabel} value={statForm.clicks} onChange={(v) => setStatForm({ ...statForm, clicks: v })} placeholder="0" />
            <Field label={t.noteLabel} value={statForm.ctr_note} onChange={(v) => setStatForm({ ...statForm, ctr_note: v })} placeholder={t.notePlaceholder} />
          </div>
          <div className="mt-3 px-4 pb-4"><Btn onClick={() => void saveStat()}>{t.saveStatBtn}</Btn></div>
        </Section>
      ) : null}
    </div>
  );
}
