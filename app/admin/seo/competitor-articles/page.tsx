"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, useErr, type PageData } from "../../client";
import { EmptyState, PageHead, Section, Table } from "../../ui";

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
  const [rows, setRows] = useState<PageData<ArticleListRow> | null>(null);
  const [detail, setDetail] = useState<ArticleDetail | null>(null);
  const [peers, setPeers] = useState<ArticleListRow[]>([]);
  const [domainId, setDomainId] = useState("");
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
      setOkMsg("已重新拉取结构。");
      await openDetail(detail);
    } catch (e) {
      // 本轮无凭证：后端返回 NOT_CONNECTED，仅可查看已入库的结构化字段。
      setErr(e instanceof Error ? e.message : "刷新失败");
    }
  }

  const flat = detail ? flattenHeadings(detail.headings) : [];
  return (
    <div>
      <PageHead
        title="竞品文章分析"
        intro="竞品文章的结构化拆解（标题 / 描述 / H1–H3 结构 / 主题 / 图片清单 / 内外链），只参考结构与事实，不复制文字、不存整页正文。"
        source="竞品文章库（seo_competitor_articles）"
        actions={detail ? <Btn onClick={refreshDetail}>重新拉取结构</Btn> : null}
      />
      <Err text={err} />
      <Ok text={okMsg} />

      <Section title="文章列表" desc="按域名 / 关键词 / 主题筛选。">
        <div className="flex flex-wrap gap-3 border-b border-line bg-surface-2 p-4">
          <div className="w-64">
            <Field label="域名 ID" value={domainId} onChange={(v) => { setDomainId(v); setPage(1); }} placeholder="按域名 ID 筛选…" />
          </div>
          <div className="w-64">
            <Field label="关键词" value={keyword} onChange={(v) => { setKeyword(v); setPage(1); }} placeholder="按首次关键词筛选…" />
          </div>
          <div className="w-64">
            <Field label="主题" value={topic} onChange={(v) => { setTopic(v); setPage(1); }} placeholder="按主题筛选…" />
          </div>
        </div>
        <Table
          headers={["标题", "域名", "字数", "首次关键词", "抓取时间", "操作"]}
          rows={(rows?.items ?? []).map((a) => [
            <span key="t" className="font-medium text-text">{a.title || "—"}</span>,
            a.domain ?? "—",
            a.word_count === null ? "—" : String(a.word_count),
            a.first_seen_keyword || "—",
            a.fetched_at ?? "—",
            <Btn key="b" kind="ghost" onClick={() => openDetail(a)}>详情</Btn>,
          ])}
          empty={<EmptyState title="暂无竞品文章" desc="文章由快照 TOP 结果与人工入库沉淀；当前筛选下没有记录。" />}
        />
        {rows ? <div className="p-4"><Pager page={rows.page} pages={rows.pages} total={rows.total} onPage={setPage} /></div> : null}
      </Section>

      {detail ? (
        <Section
          title={`文章详情：${detail.title || "—"}`}
          desc={detail.url}
          actions={<Btn kind="ghost" onClick={() => { setDetail(null); setPeers([]); }}>关闭详情</Btn>}
        >
          <div className="grid gap-4 p-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-line bg-surface p-4">
              <h4 className="text-sm font-semibold text-text">H1–H3 结构树</h4>
              {flat.length === 0 ? (
                <p className="mt-2 text-sm text-text-faint">暂无标题结构。</p>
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
              <h4 className="mt-5 text-sm font-semibold text-text">主题标签</h4>
              <p className="mt-2 text-sm text-text-dim">{detail.topics.length > 0 ? detail.topics.join("、") : "—"}</p>
              <h4 className="mt-5 text-sm font-semibold text-text">描述</h4>
              <p className="mt-2 text-sm text-text-dim">{detail.description || "—"}</p>
              <p className="mt-3 text-xs text-text-faint">
                字数 {detail.word_count === null ? "—" : detail.word_count} · 首次关键词 {detail.first_seen_keyword || "—"} · 抓取时间 {detail.fetched_at ?? "—"}
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <h4 className="text-sm font-semibold text-text">图片清单（URL + alt，不存图本身）</h4>
              {detail.images.length === 0 ? (
                <p className="mt-2 text-sm text-text-faint">暂无图片。</p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm text-text-dim">
                  {detail.images.map((img, i) => (
                    <li key={i} className="break-all">
                      {typeof img === "string" ? img : `${img.url ?? ""}${img.alt ? `（${img.alt}）` : ""}`}
                    </li>
                  ))}
                </ul>
              )}
              <h4 className="mt-5 text-sm font-semibold text-text">内链（{detail.internal_links.length}）</h4>
              <p className="mt-2 text-sm break-all text-text-dim">{detail.internal_links.length > 0 ? detail.internal_links.join("、") : "—"}</p>
              <h4 className="mt-5 text-sm font-semibold text-text">外链（{detail.external_links.length}）</h4>
              <p className="mt-2 text-sm break-all text-text-dim">{detail.external_links.length > 0 ? detail.external_links.join("、") : "—"}</p>
            </div>
          </div>
          <div className="border-t border-line p-4">
            <h4 className="text-sm font-semibold text-text">覆盖对比（同关键词的其他竞品文章）</h4>
            {peers.length === 0 ? (
              <p className="mt-2 text-sm text-text-faint">同关键词下暂无其他竞品文章可对比。</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm text-text-dim">
                {peers.map((p) => (
                  <li key={p.id}>
                    <span className="text-text font-medium">{p.domain ?? "—"}</span>
                    {" — "}
                    {p.title || p.url}
                    {p.word_count !== null ? `（${p.word_count} 字）` : ""}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-text-faint">
              对比口径：本篇文章的主题标签为 {detail.topics.length > 0 ? detail.topics.join("、") : "—"}；上表为同一首次关键词下的其他竞品文章，供判断覆盖缺口时参考。
            </p>
          </div>
        </Section>
      ) : null}
    </div>
  );
}
