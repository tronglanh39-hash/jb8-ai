"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SelectField, useErr, type PageData } from "../../client";
import { EmptyState, PageHead, Section, Table } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface DomainOption {
  id: string;
  domain: string;
}
interface ArticleListRow {
  id: string;
  domain_id: string;
  domain: string | null;
  url: string;
  title: string;
  description: string;
  word_count: number | null;
  first_seen_keyword: string;
  fetched_at: string | null;
  content_hash: string;
}
interface Heading {
  level?: number;
  text?: string;
  tag?: string;
  children?: Heading[];
}
interface ArticleDetail extends ArticleListRow {
  headings: Heading[];
  topics: string[];
  images: Array<{ url?: string; alt?: string } | string>;
  internal_links: string[];
  external_links: string[];
}

function headingText(h: Heading): string {
  if (typeof h.text === "string" && h.text) return h.text;
  return "";
}
function headingLevel(h: Heading): number {
  if (typeof h.level === "number") return h.level;
  if (typeof h.tag === "string") {
    const m = /^h([1-3])$/i.exec(h.tag);
    if (m) return Number(m[1]);
  }
  return 2;
}
function flattenHeadings(list: Heading[], depth = 0): Array<{ text: string; level: number; depth: number }> {
  const out: Array<{ text: string; level: number; depth: number }> = [];
  for (const h of list) {
    const text = headingText(h);
    if (text) out.push({ text, level: headingLevel(h), depth });
    if (Array.isArray(h.children)) out.push(...flattenHeadings(h.children, depth + 1));
  }
  return out;
}

/** 竞品文章分析：文章列表 + 详情（H1–H3 结构树 + 覆盖对比）。只含结构化字段，无正文。 */
export default function AdminSeoCompetitorArticlesPage() {
  const t = getAdminDict(resolveAdminLocale()).seo;
  const [rows, setRows] = useState<PageData<ArticleListRow> | null>(null);
  const [detail, setDetail] = useState<ArticleDetail | null>(null);
  const [peers, setPeers] = useState<ArticleListRow[]>([]);
  const [domainId, setDomainId] = useState("");
  const [domains, setDomains] = useState<DomainOption[]>([]);
  const [keyword, setKeyword] = useState("");
  const [topic, setTopic] = useState("");
  const [page, setPage] = useState(1);
  const [okMsg, setOkMsg] = useState("");
  const { err, setErr, run } = useErr();

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (domainId.trim()) sp.set("domain_id", domainId.trim());
    if (keyword.trim()) sp.set("keyword", keyword.trim());
    if (topic.trim()) sp.set("topic", topic.trim());
    setRows(await api<PageData<ArticleListRow>>(`/api/admin/seo/competitor-articles?${sp}`));
  }, [page, domainId, keyword, topic]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  // 域名筛选下拉的选项：取自竞品域名库（显示域名、值传 domain_id）。
  useEffect(() => {
    void run(async () => {
      const d = await api<PageData<DomainOption>>("/api/admin/seo/competitors?limit=200");
      setDomains(d.items);
    });
  }, [run]);

  async function openDetail(a: ArticleListRow) {
    const d = await run(() => api<ArticleDetail>(`/api/admin/seo/competitor-articles/${a.id}`));
    if (!d) return;
    setDetail(d);
    setOkMsg("");
    // 覆盖对比：同首次关键词的其他竞品文章（真实入库数据）。
    if (d.first_seen_keyword) {
      const sp = new URLSearchParams({ keyword: d.first_seen_keyword, limit: "20" });
      const list = await run(() => api<PageData<ArticleListRow>>(`/api/admin/seo/competitor-articles?${sp}`));
      setPeers((list?.items ?? []).filter((p) => p.id !== d.id));
    } else {
      setPeers([]);
    }
  }

  async function refreshDetail() {
    if (!detail) return;
    setErr("");
    setOkMsg("");
    try {
      await api(`/api/admin/seo/competitor-articles/${detail.id}/refresh`, { method: "POST", body: JSON.stringify({}) });
      setOkMsg(t.competitorArticles.refreshed);
      await openDetail(detail);
    } catch (e) {
      // 本轮无凭证：后端返回 NOT_CONNECTED，仅可查看已入库的结构化字段。
      setErr(e instanceof Error ? e.message : t.competitorArticles.refreshFailed);
    }
  }

  const flat = detail ? flattenHeadings(detail.headings) : [];
  return (
    <div>
      <PageHead
        title={t.competitorArticles.title}
        intro={t.competitorArticles.intro}
        source={t.competitorArticles.source}
        actions={detail ? (
          <span className="flex items-center gap-2">
            {/* 后端写死 503 NOT_CONNECTED（无服务商凭证）：按钮禁用，仅展示已入库的结构化字段；凭证接通后去掉 disabled 即可恢复。 */}
            <Btn disabled onClick={refreshDetail}>{t.competitorArticles.refreshBtn}</Btn>
            <span className="text-xs text-text-faint">{t.competitorArticles.refreshNotConnected}</span>
          </span>
        ) : null}
      />
      <Err text={err} />
      <Ok text={okMsg} />

      <Section title={t.competitorArticles.listTitle} desc={t.competitorArticles.listDesc}>
        <div className="flex flex-wrap gap-3 border-b border-line bg-surface-2 p-4">
          <div className="w-64">
            <SelectField label={t.competitorArticles.domainFilterLabel} value={domainId} onChange={(v) => { setDomainId(v); setPage(1); }} options={[{ value: "", label: t.competitorArticles.allDomains }, ...domains.map((d) => ({ value: d.id, label: d.domain }))]} />
          </div>
          <div className="w-64">
            <Field label={t.competitorArticles.keywordLabel} value={keyword} onChange={(v) => { setKeyword(v); setPage(1); }} placeholder={t.competitorArticles.keywordPlaceholder} />
          </div>
          <div className="w-64">
            <Field label={t.competitorArticles.topicLabel} value={topic} onChange={(v) => { setTopic(v); setPage(1); }} placeholder={t.competitorArticles.topicPlaceholder} />
          </div>
        </div>
        <Table
          headers={[t.competitorArticles.colTitle, t.competitorArticles.colDomain, t.competitorArticles.colWordCount, t.competitorArticles.colFirstKeyword, t.competitorArticles.colFetchedAt, t.competitorArticles.colActions]}
          rows={(rows?.items ?? []).map((a) => [
            <span key="t" className="font-medium text-text">{a.title || "—"}</span>,
            a.domain ?? "—",
            a.word_count === null ? "—" : String(a.word_count),
            a.first_seen_keyword || "—",
            a.fetched_at ?? "—",
            <Btn key="b" kind="ghost" onClick={() => openDetail(a)}>{t.competitorArticles.detailBtn}</Btn>,
          ])}
          empty={<EmptyState title={t.competitorArticles.emptyTitle} desc={t.competitorArticles.emptyDesc} />}
        />
        {rows ? <div className="p-4"><Pager page={rows.page} pages={rows.pages} total={rows.total} onPage={setPage} /></div> : null}
      </Section>

      {detail ? (
        <Section
          title={t.competitorArticles.detailTitle(detail.title || "—")}
          desc={detail.url}
          actions={<Btn kind="ghost" onClick={() => { setDetail(null); setPeers([]); }}>{t.competitorArticles.closeDetail}</Btn>}
        >
          <div className="grid gap-4 p-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-line bg-surface p-4">
              <h4 className="text-sm font-semibold text-text">{t.competitorArticles.headingsTitle}</h4>
              {flat.length === 0 ? (
                <p className="mt-2 text-sm text-text-faint">{t.competitorArticles.noHeadings}</p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm text-text-dim">
                  {flat.map((h, i) => (
                    <li key={i} style={{ paddingLeft: `${(h.level - 1) * 12 + h.depth * 8}px` }}>
                      <span className="text-brand mr-1.5">H{h.level}</span>
                      {h.text}
                    </li>
                  ))}
                </ul>
              )}
              <h4 className="mt-5 text-sm font-semibold text-text">{t.competitorArticles.topicsTitle}</h4>
              <p className="mt-2 text-sm text-text-dim">{detail.topics.length > 0 ? detail.topics.join("、") : "—"}</p>
              <h4 className="mt-5 text-sm font-semibold text-text">{t.competitorArticles.descTitle}</h4>
              <p className="mt-2 text-sm text-text-dim">{detail.description || "—"}</p>
              <p className="mt-3 text-xs text-text-faint">
                {t.competitorArticles.metaLine(detail.word_count === null ? "—" : String(detail.word_count), detail.first_seen_keyword || "—", detail.fetched_at ?? "—")}
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <h4 className="text-sm font-semibold text-text">{t.competitorArticles.imagesTitle}</h4>
              {detail.images.length === 0 ? (
                <p className="mt-2 text-sm text-text-faint">{t.competitorArticles.noImages}</p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm text-text-dim">
                  {detail.images.map((img, i) => (
                    <li key={i} className="break-all">
                      {typeof img === "string" ? img : `${img.url ?? ""}${img.alt ? `（${img.alt}）` : ""}`}
                    </li>
                  ))}
                </ul>
              )}
              <h4 className="mt-5 text-sm font-semibold text-text">{t.competitorArticles.internalLinks(detail.internal_links.length)}</h4>
              <p className="mt-2 text-sm break-all text-text-dim">{detail.internal_links.length > 0 ? detail.internal_links.join("、") : "—"}</p>
              <h4 className="mt-5 text-sm font-semibold text-text">{t.competitorArticles.externalLinks(detail.external_links.length)}</h4>
              <p className="mt-2 text-sm break-all text-text-dim">{detail.external_links.length > 0 ? detail.external_links.join("、") : "—"}</p>
            </div>
          </div>
          <div className="border-t border-line p-4">
            <h4 className="text-sm font-semibold text-text">{t.competitorArticles.compareTitle}</h4>
            {peers.length === 0 ? (
              <p className="mt-2 text-sm text-text-faint">{t.competitorArticles.noPeers}</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm text-text-dim">
                {peers.map((p) => (
                  <li key={p.id}>
                    <span className="text-text font-medium">{p.domain ?? "—"}</span>
                    {" — "}
                    {p.title || p.url}
                    {p.word_count !== null ? t.competitorArticles.peerWords(p.word_count) : ""}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-text-faint">
              {t.competitorArticles.compareNote(detail.topics.length > 0 ? detail.topics.join("、") : "—")}
            </p>
          </div>
        </Section>
      ) : null}
    </div>
  );
}
