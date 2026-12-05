/**
 * JB8.ai — 点击榜单白名单 + 内容安全审核（W-6，第二批 W-F）。
 *
 * Server Component + Server Actions（Next.js mutating-data 指南）：
 * 读路径 requireAdmin()、每个写 Action 内 requireAdmin("ads") 再写库，
 * 与 /api/admin/leaderboard/* 的鉴权口径一致；全部写操作经
 * lib/leaderboard.ts 写入 D1 audit_logs（action 前缀 leaderboard.*）。
 *
 * 流程：白名单先放行分类 → 平台送审（须附 4 条要点，优缺点混列，
 * 至少 1 条缺点直写）→ 审核通过 / 驳回（驳回须填原因）。未通过不展示，
 * 重新送审会先下榜、直到再次通过。迁移 053 未应用时本页明确提示
 * “门控未启用”，不展示编造的通过状态。
 *
 * 文案：后台页沿用站内后台中文为主，每组标题附英文对照（中英双语有据可查）；
 * 前台榜单文案仍走 locales/*.json 词典（本页不产生前台文案）。
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { readAudit } from "@/lib/audit";
import {
  LEADERBOARD_CARD_HIGHLIGHT_COUNT,
  LEADERBOARD_WHITELIST_CATEGORIES,
  decideLeaderboardReview,
  getLeaderboardReviewQueue,
  getLeaderboardReviews,
  getLeaderboardWhitelist,
  removeWhitelistCategory,
  setWhitelistCategory,
  submitLeaderboardReview,
  type LeaderboardHighlight,
} from "@/lib/leaderboard";
import { EmptyState, INPUT, PageHead, Section, StatusPill, Table } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";
import ReviewClient, { ReviewNotice } from "./review-client";
import ReviewErrorState from "./review-error-state";
import { toErrNotice, type ReviewNoticeRef } from "./review-notices";

export const dynamic = "force-dynamic";

const REVIEW_PATH = "/admin/leaderboard/review";

/** ok 提示经 redirect 传“键 + 参数”，由客户端 ReviewNotice 按自身词典拼文案（evaluation 页先例）。 */
function okUrl(key: string, param?: string): string {
  const qs = new URLSearchParams({ ok: key });
  if (param !== undefined) qs.set("okp", param);
  return `${REVIEW_PATH}?${qs}`;
}

/** err 提示经 redirect 传映射后的键 + 参数（调用处映射 lib 错误原文，不改 lib）。 */
function errUrl(ref: ReviewNoticeRef): string {
  const qs = new URLSearchParams({ err: ref.key });
  if (ref.param !== undefined) qs.set("errp", ref.param);
  return `${REVIEW_PATH}?${qs}`;
}

async function addWhitelistAction(formData: FormData) {
  "use server";
  const r = await requireAdmin("ads");
  if ("error" in r) redirect(errUrl(toErrNotice(r.error)));
  const category = String(formData.get("category") ?? "").trim();
  const res = await setWhitelistCategory(r.db, category, r.user);
  if ("error" in res) redirect(errUrl(toErrNotice(res.error)));
  revalidatePath(REVIEW_PATH);
  redirect(okUrl("whitelistAdded", category));
}

async function removeWhitelistAction(formData: FormData) {
  "use server";
  const r = await requireAdmin("ads");
  if ("error" in r) redirect(errUrl(toErrNotice(r.error)));
  const category = String(formData.get("category") ?? "").trim();
  const res = await removeWhitelistCategory(r.db, category, r.user);
  if ("error" in res) redirect(errUrl(toErrNotice(res.error)));
  revalidatePath(REVIEW_PATH);
  redirect(okUrl("whitelistRemoved", category));
}

async function submitReviewAction(formData: FormData) {
  "use server";
  const r = await requireAdmin("ads");
  if ("error" in r) redirect(errUrl(toErrNotice(r.error)));
  const slug = String(formData.get("platform_slug") ?? "").trim();
  const highlights: LeaderboardHighlight[] = [];
  for (let i = 0; i < LEADERBOARD_CARD_HIGHLIGHT_COUNT; i++) {
    highlights.push({
      kind: String(formData.get(`h${i}_kind`) ?? "pro") === "con" ? "con" : "pro",
      text: String(formData.get(`h${i}_text`) ?? "").trim(),
    });
  }
  const res = await submitLeaderboardReview(r.db, slug, highlights, r.user);
  if ("error" in res) redirect(errUrl(toErrNotice(res.error)));
  revalidatePath(REVIEW_PATH);
  redirect(okUrl("reviewSubmitted", slug));
}

async function decideReviewAction(formData: FormData) {
  "use server";
  const r = await requireAdmin("ads");
  if ("error" in r) redirect(errUrl(toErrNotice(r.error)));
  const slug = String(formData.get("platform_slug") ?? "").trim();
  const decision = String(formData.get("decision") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const res = await decideLeaderboardReview(
    r.db,
    slug,
    decision === "approved" ? "approved" : "rejected",
    reason,
    r.user,
  );
  if ("error" in res) redirect(errUrl(toErrNotice(res.error)));
  revalidatePath(REVIEW_PATH);
  redirect(okUrl(decision === "approved" ? "reviewApproved" : "reviewRejected", slug));
}

const BTN_PRIMARY =
  "rounded-xl bg-[#7C5CFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6A4FE0] disabled:opacity-50";
const BTN_DANGER =
  "rounded-xl bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-300 ring-1 ring-red-500/30 hover:bg-red-500/25";

export default async function AdminLeaderboardReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; okp?: string; errp?: string }>;
}) {
  const sp = await searchParams;
  const t = getAdminDict(resolveAdminLocale()).leaderboardReview;
  const guard = await requireAdmin();
  if ("error" in guard) {
    return (
      <div>
        <PageHead title={t.title} intro={t.noPermIntro} />
        <div className="mt-6">
          <ReviewErrorState text={t.noPermission(guard.error)} />
        </div>
      </div>
    );
  }
  const { db } = guard;
  const [whitelist, reviews, queue, auditRows] = await Promise.all([
    getLeaderboardWhitelist(db),
    getLeaderboardReviews(db),
    getLeaderboardReviewQueue(db),
    readAudit(db, 100, 0),
  ]);
  const migrationApplied = whitelist !== null && reviews !== null && queue !== null;
  const recentLeaderboardAudit = auditRows
    .filter((row) => String((row as { action?: unknown }).action ?? "").startsWith("leaderboard."))
    .slice(0, 20);

  return (
    <ReviewClient>
    <div>
      <PageHead
        title={t.pageTitle}
        intro={t.intro}
        source="D1 · leaderboard_whitelist / leaderboard_reviews（migration-053）/ audit_logs（全部改动记审计）"
      />
      {sp.ok ? <ReviewNotice kind="ok" noticeKey={sp.ok} param={sp.okp} /> : null}
      {sp.err ? <ReviewNotice kind="err" noticeKey={sp.err} param={sp.errp} /> : null}
      {!migrationApplied ? (
        <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5">
          <h3 className="font-semibold text-amber-200">{t.migrationTitle}</h3>
          <p className="mt-1 text-sm text-amber-100/80">
            {t.migrationBody}
          </p>
        </div>
      ) : null}

      <Section
        title={t.whitelistTitle}
        desc={t.whitelistDesc}
      >
        {whitelist && whitelist.length > 0 ? (
          <Table
            headers={t.whitelistHeaders}
            rows={whitelist.map((category) => [
              <code key="c" className="text-xs text-sky-300">{category}</code>,
              <form key="f" action={removeWhitelistAction} data-remove-whitelist="true">
                <input type="hidden" name="category" value={category} />
                <button type="submit" className={BTN_DANGER}>{t.removeWhitelistBtn}</button>
              </form>,
            ])}
          />
        ) : (
          <EmptyState
            title={t.whitelistEmptyTitle}
            desc={t.whitelistEmptyDesc}
          />
        )}
        <form action={addWhitelistAction} className="flex flex-wrap items-end gap-2 border-t border-white/5 bg-[#050914] px-4 py-3">
          <label className="text-sm text-zinc-300">
            {t.addCategoryLabel}
            <select name="category" className={`${INPUT} mt-1 w-44`} defaultValue="cex">
              {LEADERBOARD_WHITELIST_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <button type="submit" className={BTN_PRIMARY}>{t.addWhitelistBtn}</button>
        </form>
      </Section>

      <Section
        title={t.submitTitle}
        desc={t.submitDesc}
      >
        <form action={submitReviewAction} className="space-y-3 bg-[#111a30] px-4 py-4">
          <label className="block max-w-sm text-sm text-zinc-300">
            {t.slugLabel}
            <input name="platform_slug" required placeholder="binance" className={`${INPUT} mt-1`} />
          </label>
          <div className="space-y-2">
            {Array.from({ length: LEADERBOARD_CARD_HIGHLIGHT_COUNT }, (_, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span className="w-14 shrink-0 text-xs text-zinc-400">{t.highlightLabel(i + 1)}</span>
                <select name={`h${i}_kind`} className={`${INPUT} w-28 shrink-0`} defaultValue={i === 3 ? "con" : "pro"}>
                  <option value="pro">{t.highlightKindLabels.pro}</option>
                  <option value="con">{t.highlightKindLabels.con}</option>
                </select>
                <input
                  name={`h${i}_text`}
                  required
                  maxLength={120}
                  placeholder={i === 3 ? t.highlightConPlaceholder : t.highlightPlaceholder}
                  className={`${INPUT} min-w-52 flex-1`}
                />
              </div>
            ))}
          </div>
          <button type="submit" className={BTN_PRIMARY}>{t.submitBtn}</button>
        </form>
      </Section>

      <Section
        title={t.queueTitle(queue?.length ?? 0)}
        desc={t.queueDesc}
      >
        {queue && queue.length > 0 ? (
          <Table
            headers={t.queueHeaders}
            rows={queue.map((item) => {
              const review = reviews?.get(item.slug);
              const highlights = review?.highlights ?? [];
              const cons = highlights.filter((h) => h.kind === "con").length;
              return [
                <span key="p">
                  <span className="block font-medium text-zinc-100">{item.name}</span>
                  <code className="text-xs text-zinc-500">{item.slug}</code>
                </span>,
                <code key="c" className="text-xs text-sky-300">{item.category}</code>,
                <span key="k" className="tabular-nums">{item.clicks}</span>,
                <StatusPill key="s" text={t.statusLabel(item.status)} />,
                <span key="h" className="text-xs text-zinc-400">
                  {highlights.length > 0
                    ? t.highlightsText(highlights.length, highlights.length - cons, cons)
                    : "—"}
                </span>,
                <span key="a" className="flex flex-wrap items-center gap-2">
                  {item.status === "pending" ? (
                    <>
                      <form action={decideReviewAction}>
                        <input type="hidden" name="platform_slug" value={item.slug} />
                        <input type="hidden" name="decision" value="approved" />
                        <button type="submit" className={BTN_PRIMARY}>{t.approveBtn}</button>
                      </form>
                      <form action={decideReviewAction} className="flex items-center gap-2">
                        <input type="hidden" name="platform_slug" value={item.slug} />
                        <input type="hidden" name="decision" value="rejected" />
                        <input name="reason" required placeholder={t.rejectReasonPlaceholder} className={`${INPUT} w-36`} />
                        <button type="submit" className={BTN_DANGER}>{t.rejectBtn}</button>
                      </form>
                    </>
                  ) : (
                    <span className="text-xs text-zinc-500">
                      {item.status === "approved" ? t.approvedNote : t.notApprovedNote}
                    </span>
                  )}
                </span>,
              ];
            })}
          />
        ) : (
          <EmptyState
            title={t.queueEmptyTitle}
            desc={t.queueEmptyDesc}
          />
        )}
      </Section>

      <Section
        title={t.auditTitle}
        desc={t.auditDesc}
      >
        {recentLeaderboardAudit.length > 0 ? (
          <Table
            headers={t.auditHeaders}
            rows={recentLeaderboardAudit.map((row) => {
              const r = row as { created_at?: string; actor_email?: string; action?: string; entity_id?: string };
              return [
                <span key="t" className="text-xs text-zinc-400">{r.created_at ?? "—"}</span>,
                <span key="a" className="text-xs">{r.actor_email ?? "—"}</span>,
                <code key="c" className="text-xs text-sky-300">{r.action ?? "—"}</code>,
                <code key="e" className="text-xs text-zinc-300">{r.entity_id ?? "—"}</code>,
              ];
            })}
          />
        ) : (
          <EmptyState title={t.auditEmptyTitle} desc={t.auditEmptyDesc} />
        )}
      </Section>
    </div>
    </ReviewClient>
  );
}
