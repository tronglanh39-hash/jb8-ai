"use client";

/** 文章 CMS — 审核页 /admin/articles/[id]/review：通过 / 退回（退回须填理由）+ 审核记录。 */
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api, Area, Btn, Err, Ok, useDirtyGuard, useErr } from "../../../client";
import { ErrorState, PageHead, Section, Skeleton, SkeletonTable, StatusPill, Table } from "../../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface ReviewRow { id: string; reviewer: string; verdict: string; comment: string; created_at: string }

export default function AdminCmsArticleReviewPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { err, setErr, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  const [detail, setDetail] = useState<{ slug: string; status: string } | null>(null);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const t = getAdminDict(resolveAdminLocale()).articleReview;
  const { guard, discardDialog } = useDirtyGuard(comment.trim() !== "");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const d = await api<{ slug: string; status: string; reviews: ReviewRow[] }>(`/api/admin/cms-articles/${id}`);
      if (d) {
        setDetail({ slug: d.slug, status: d.status });
        setReviews(d.reviews ?? []);
      }
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [id, t.loadFailed]);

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
      setOkMsg(verdict === "approved" ? t.approved(res.status) : t.rejected);
      setComment("");
      await load();
    }
  };

  if (loading) return (
    <div className="space-y-4" aria-label={t.loading}>
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-full max-w-2xl" />
      <Skeleton className="h-36" />
      <SkeletonTable rows={3} cols={4} />
    </div>
  );
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;
  if (!detail) return <p className="text-sm text-red-300">{t.notFound}</p>;

  return (
    <div>
      <PageHead
        title={t.title(detail.slug)}
        intro={t.intro}
      />
      <div className="mt-2"><StatusPill text={detail.status} /></div>
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}
      <Section title={t.reviewSection}>
        <div className="p-4">
          <Area label={t.commentLabel} value={comment} onChange={setComment} rows={3} placeholder={t.commentPlaceholder} />
          <div className="mt-4 flex gap-2">
            <Btn disabled={detail.status !== "in_review"} onClick={() => void review("approved")}>{t.approve}</Btn>
            <Btn kind="danger" disabled={detail.status !== "in_review"} onClick={() => void review("rejected")}>{t.reject}</Btn>
            <Btn kind="ghost" onClick={() => guard(() => router.push(`/admin/articles/${id}`))}>{t.backToEdit}</Btn>
          </div>
          {detail.status !== "in_review" ? <p className="mt-2 text-xs text-zinc-500">{t.notInReview}</p> : null}
        </div>
      </Section>
      <Section title={t.recordsTitle(reviews.length)}>
        <Table
          headers={[t.reviewer, t.verdict, t.comment, t.time]}
          rows={reviews.map((r) => [
            <span key="r">{r.reviewer}</span>,
            <StatusPill key="v" text={r.verdict === "approved" ? t.verdictApproved : t.verdictRejected} />,
            <span key="c">{r.comment || "—"}</span>,
            <span key="t" className="text-xs">{r.created_at}</span>,
          ])}
        />
      </Section>
    </div>
  );
}
