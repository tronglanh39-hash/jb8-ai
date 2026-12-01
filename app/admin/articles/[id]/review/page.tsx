"use client";

/** 文章 CMS — 审核页 /admin/articles/[id]/review：通过 / 退回（退回须填理由）+ 审核记录。 */
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api, Area, Btn, Err, Ok, useErr } from "../../../client";
import { PageHead, Section, StatusPill, Table } from "../../../ui";

interface ReviewRow { id: string; reviewer: string; verdict: string; comment: string; created_at: string }

export default function AdminCmsArticleReviewPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { err, setErr, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  const [detail, setDetail] = useState<{ slug: string; status: string } | null>(null);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const d = await run(() => api<{ slug: string; status: string; reviews: ReviewRow[] }>(`/api/admin/cms-articles/${id}`));
    if (d) {
      setDetail({ slug: d.slug, status: d.status });
      setReviews(d.reviews ?? []);
    }
    setLoading(false);
  }, [id, run]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  const review = async (verdict: "approved" | "rejected") => {
    setErr("");
    const res = await run(() =>
      api<{ status: string }>(`/api/admin/cms-articles/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ verdict, comment }),
      }),
    );
    if (res) {
      setOkMsg(verdict === "approved" ? `审核通过，文章状态变为：${res.status}。` : "已退回，文章回到草稿前状态（rejected）。");
      setComment("");
      await load();
    }
  };

  if (loading) return <p className="text-sm text-zinc-400">加载中…</p>;
  if (!detail) return <p className="text-sm text-red-300">文章不存在。{err}</p>;

  return (
    <div>
      <PageHead
        title={`审核文章：${detail.slug}`}
        intro="只有待审（in_review）的文章可以审核。通过：有未来排期则进已排期，否则直接发布（须至少一个语言版本已发布）；退回须填写理由。"
      />
      <div className="mt-2"><StatusPill text={detail.status} /></div>
      <Err text={err} />
      <Ok text={okMsg} />
      <Section title="审核操作">
        <div className="p-4">
          <Area label="审核意见（退回时必填）" value={comment} onChange={setComment} rows={3} placeholder="通过可留空；退回请写明原因" />
          <div className="mt-4 flex gap-2">
            <Btn disabled={detail.status !== "in_review"} onClick={() => void review("approved")}>通过</Btn>
            <Btn kind="danger" disabled={detail.status !== "in_review"} onClick={() => void review("rejected")}>退回</Btn>
          </div>
          {detail.status !== "in_review" ? <p className="mt-2 text-xs text-zinc-500">当前状态不是待审，须先在列表页把草稿提交审核。</p> : null}
        </div>
      </Section>
      <Section title={`审核记录（共 ${reviews.length} 条）`}>
        <Table
          headers={["审核人", "结论", "意见", "时间"]}
          rows={reviews.map((r) => [
            <span key="r">{r.reviewer}</span>,
            <StatusPill key="v" text={r.verdict === "approved" ? "通过" : "退回"} />,
            <span key="c">{r.comment || "—"}</span>,
            <span key="t" className="text-xs">{r.created_at}</span>,
          ])}
        />
      </Section>
    </div>
  );
}
