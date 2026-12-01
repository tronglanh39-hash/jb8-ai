"use client";

/** 文章 CMS — 发布记录与统计 /admin/articles/stats：到期排期检查 + 各文章表现统计。 */
import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, useErr, type PageData } from "../../client";
import { Card, ErrorState, PageHead, Section, StatusPill, Table } from "../../ui";
import { DonutChart, HBarList, LineChart } from "../../charts";
import { CMS_CATEGORY_OPTIONS } from "../ArticleForm";

interface ArticleRow {
  id: string; slug: string; category: string; status: string;
  publish_at: string | null; scheduled_at: string | null; expires_at: string | null;
  last_verified_at: string | null; view_count: number; click_count: number;
}

interface StatRow { article_id: string; date: string; views: number; clicks: number; ctr_note: string }

export default function AdminCmsStatsPage() {
  const { err, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  const [articles, setArticles] = useState<ArticleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [due, setDue] = useState<Array<{ slug: string; scheduled_at: string }>>([]);
  const [selectedId, setSelectedId] = useState("");
  const [stats, setStats] = useState<StatRow[]>([]);
  const [statForm, setStatForm] = useState({ date: "", views: "", clicks: "", ctr_note: "" });
  const [nowMs] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const res = await api<PageData<ArticleRow>>("/api/admin/cms-articles?limit=100");
      if (res) setArticles(res.items);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    }
    const dueRes = await run(() => api<{ due: Array<{ slug: string; scheduled_at: string }> }>("/api/admin/cms-articles/publish-due"));
    if (dueRes) setDue(dueRes.due);
    setLoading(false);
  }, [run]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  const loadStats = async (articleId: string) => {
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
      setOkMsg("统计已写入。");
      setStatForm({ date: "", views: "", clicks: "", ctr_note: "" });
      await loadStats(selectedId);
    }
  };

  const publishDue = async () => {
    const res = await run(() => api<{ published: Array<{ slug: string }>; skipped: Array<{ slug: string; reason: string }> }>("/api/admin/cms-articles/publish-due", { method: "POST" }));
    if (res) {
      setOkMsg(`定时发布检查完成：发布 ${res.published.length} 篇，跳过 ${res.skipped.length} 篇${res.skipped.length > 0 ? `（${res.skipped.map((s) => `${s.slug}：${s.reason}`).join("；")}）` : ""}。`);
      await load();
    }
  };

  const selected = articles.find((a) => a.id === selectedId);
  const totalViews = articles.reduce((n, a) => n + a.view_count, 0);
  // 分类占比：按文章分类分组（全部来自已加载的 articles）。
  const categoryDonut = CMS_CATEGORY_OPTIONS.map((c) => ({
    label: c.label,
    value: articles.filter((a) => a.category === c.value).length,
  })).filter((d) => d.value > 0);
  const otherCount = articles.filter((a) => !CMS_CATEGORY_OPTIONS.some((c) => c.value === a.category)).length;
  if (otherCount > 0) categoryDonut.push({ label: "其他", value: otherCount });

  return (
    <div>
      <PageHead title="发布记录与统计" intro="定时发布检查、已发布文章表现（浏览/点击按日统计）与失效提醒。浏览计数由前台详情页自动累加；管理员可手动补录单日统计。" source="D1 · cms_article_stats / cms_articles" />
      <Err text={err} />
      <Ok text={okMsg} />
      <Section title="定时发布">
        <div className="p-4">
          <p className="text-sm text-zinc-300">
            当前到期未发布的排期：<strong>{due.length}</strong> 篇
            {due.length > 0 ? `（${due.map((d) => d.slug).join("、")}）` : "。"}
          </p>
          <p className="mt-1 text-xs text-zinc-500">定时发布目前是手动触发接口（本地验证逻辑）；生产 cron 接入见 docs/CMS_GAP_ASSESSMENT.md §4。</p>
          <div className="mt-3"><Btn onClick={() => void publishDue()}>检查并发布到期排期</Btn></div>
        </div>
      </Section>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold text-white">分类占比</h3>
          <p className="mt-0.5 text-xs text-zinc-500">来源：cms_articles · 按分类统计篇数</p>
          <div className="mt-4">
            <DonutChart data={categoryDonut} size={170} thickness={24} centerLabel="文章" />
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="font-semibold text-white">浏览 / 点击总览</h3>
          <p className="mt-0.5 text-xs text-zinc-500">来源：cms_articles · 累计浏览 {totalViews} 次 · 选中单篇文章后下方显示按日趋势</p>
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
      <Section title={loadErr || (loading && articles.length === 0) ? "文章表现" : `文章表现（共 ${articles.length} 篇，累计浏览 ${totalViews} 次）`} desc="已过失效日或超 90 天未核验的已发布文章标红提醒复核。">
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={load} />
        ) : (
        <Table
          headers={["Slug", "分类", "状态", "发布", "浏览", "点击", "提醒", "操作"]}
          loading={loading}
          rows={articles.map((a) => {
            const expired = a.status === "published" && a.expires_at && Date.parse(a.expires_at) <= nowMs;
            const stale = a.status === "published" && (!a.last_verified_at || nowMs - Date.parse(a.last_verified_at) > 90 * 24 * 60 * 60 * 1000);
            return [
              <span key="s" className="font-mono text-xs">{a.slug}</span>,
              <span key="c">{CMS_CATEGORY_OPTIONS.find((x) => x.value === a.category)?.label ?? a.category}</span>,
              <StatusPill key="st" text={a.status} />,
              <span key="p" className="text-xs">{a.publish_at ? a.publish_at.slice(0, 10) : a.scheduled_at ? `排期 ${a.scheduled_at.slice(0, 10)}` : "—"}</span>,
              <span key="v">{a.view_count}</span>,
              <span key="cl">{a.click_count}</span>,
              <span key="w" className="text-xs text-red-300">{expired ? "已过失效日" : stale ? "超 90 天未核验" : "—"}</span>,
              <span key="op">
                <button type="button" className="text-[#7cc4ff] hover:underline" onClick={() => void loadStats(a.id)}>查看统计</button>
              </span>,
            ];
          })}
        />
        )}
      </Section>
      {selected ? (
        <Section title={`单日统计：${selected.slug}`}>
          <div className="px-4 pt-4">
            <LineChart
              series={[
                { label: "浏览", values: stats.map((s) => s.views), color: "#7C5CFF" },
                { label: "点击", values: stats.map((s) => s.clicks), color: "#7cc4ff" },
              ]}
              labels={stats.map((s) => s.date)}
              height={160}
            />
            <p className="mt-1 text-xs text-zinc-500">来源：cms_article_stats · 按日浏览/点击（管理员可手动补录单日统计）</p>
          </div>
          <Table
            headers={["日期", "浏览", "点击", "备注"]}
            rows={stats.map((s) => [
              <span key="d">{s.date}</span>,
              <span key="v">{s.views}</span>,
              <span key="c">{s.clicks}</span>,
              <span key="n">{s.ctr_note || "—"}</span>,
            ])}
          />
          <div className="grid gap-3 px-4 pt-4 sm:grid-cols-4">
            <Field label="日期（留空=今天）" value={statForm.date} onChange={(v) => setStatForm({ ...statForm, date: v })} placeholder="YYYY-MM-DD" />
            <Field label="浏览" value={statForm.views} onChange={(v) => setStatForm({ ...statForm, views: v })} placeholder="0" />
            <Field label="点击" value={statForm.clicks} onChange={(v) => setStatForm({ ...statForm, clicks: v })} placeholder="0" />
            <Field label="备注" value={statForm.ctr_note} onChange={(v) => setStatForm({ ...statForm, ctr_note: v })} placeholder="如：来源备注" />
          </div>
          <div className="mt-3 px-4 pb-4"><Btn onClick={() => void saveStat()}>写入当日统计</Btn></div>
        </Section>
      ) : null}
    </div>
  );
}
