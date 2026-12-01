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
import ReviewClient from "./review-client";
import ReviewErrorState from "./review-error-state";

export const dynamic = "force-dynamic";

const REVIEW_PATH = "/admin/leaderboard/review";

function okUrl(message: string): string {
  return `${REVIEW_PATH}?ok=${encodeURIComponent(message)}`;
}

function errUrl(message: string): string {
  return `${REVIEW_PATH}?err=${encodeURIComponent(message)}`;
}

async function addWhitelistAction(formData: FormData) {
  "use server";
  const r = await requireAdmin("ads");
  if ("error" in r) redirect(errUrl(r.error));
  const category = String(formData.get("category") ?? "").trim();
  const res = await setWhitelistCategory(r.db, category, r.user);
  if ("error" in res) redirect(errUrl(res.error));
  revalidatePath(REVIEW_PATH);
  redirect(okUrl(`分类 ${category} 已加入白名单（已记审计）。`));
}

async function removeWhitelistAction(formData: FormData) {
  "use server";
  const r = await requireAdmin("ads");
  if ("error" in r) redirect(errUrl(r.error));
  const category = String(formData.get("category") ?? "").trim();
  const res = await removeWhitelistCategory(r.db, category, r.user);
  if ("error" in res) redirect(errUrl(res.error));
  revalidatePath(REVIEW_PATH);
  redirect(okUrl(`分类 ${category} 已移出白名单，该分类平台即刻下榜（已记审计）。`));
}

async function submitReviewAction(formData: FormData) {
  "use server";
  const r = await requireAdmin("ads");
  if ("error" in r) redirect(errUrl(r.error));
  const slug = String(formData.get("platform_slug") ?? "").trim();
  const highlights: LeaderboardHighlight[] = [];
  for (let i = 0; i < LEADERBOARD_CARD_HIGHLIGHT_COUNT; i++) {
    highlights.push({
      kind: String(formData.get(`h${i}_kind`) ?? "pro") === "con" ? "con" : "pro",
      text: String(formData.get(`h${i}_text`) ?? "").trim(),
    });
  }
  const res = await submitLeaderboardReview(r.db, slug, highlights, r.user);
  if ("error" in res) redirect(errUrl(res.error));
  revalidatePath(REVIEW_PATH);
  redirect(okUrl(`${slug} 已提交送审（待审核，暂不上榜；已记审计）。`));
}

async function decideReviewAction(formData: FormData) {
  "use server";
  const r = await requireAdmin("ads");
  if ("error" in r) redirect(errUrl(r.error));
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
  if ("error" in res) redirect(errUrl(res.error));
  revalidatePath(REVIEW_PATH);
  redirect(
    okUrl(
      decision === "approved"
        ? `${slug} 审核通过，已可上榜（已记审计）。`
        : `${slug} 已驳回，不上榜（已记审计）。`,
    ),
  );
}

const BTN_PRIMARY =
  "rounded-xl bg-[#7C5CFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6A4FE0] disabled:opacity-50";
const BTN_DANGER =
  "rounded-xl bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-300 ring-1 ring-red-500/30 hover:bg-red-500/25";

function statusLabel(status: string | null): string {
  if (status === "approved") return "已通过";
  if (status === "rejected") return "已驳回";
  if (status === "pending") return "待审核";
  return "未送审";
}

export default async function AdminLeaderboardReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const guard = await requireAdmin();
  if ("error" in guard) {
    return (
      <div>
        <PageHead title="榜单审核" intro="点击榜单白名单与内容安全审核（W-6）。" />
        <div className="mt-6">
          <ReviewErrorState text={`无权查看本页：${guard.error}。请先用管理员账号登录后台。`} />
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
        title="榜单审核 · Leaderboard Review"
        intro="点击榜单白名单与内容安全审核（W-6）：只有白名单内的分类可进榜单；新上榜 / 改动须送审，未审核通过不展示。榜单卡每卡 4 条要点，优缺点混列（含缺点直写）。"
        source="D1 · leaderboard_whitelist / leaderboard_reviews（migration-053）/ audit_logs（全部改动记审计）"
      />
      {sp.ok ? (
        <p className="mt-4 rounded-xl bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300 ring-1 ring-emerald-500/25">
          {sp.ok}
        </p>
      ) : null}
      {sp.err ? (
        <p className="mt-4 rounded-xl bg-red-500/10 px-4 py-2 text-sm text-red-300 ring-1 ring-red-500/25">
          {sp.err}
        </p>
      ) : null}
      {!migrationApplied ? (
        <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5">
          <h3 className="font-semibold text-amber-200">迁移 053 未应用 · Migration not applied</h3>
          <p className="mt-1 text-sm text-amber-100/80">
            白名单 / 审核表不存在，白名单与审核门控未启用，榜单暂按旧行为展示（全部放行）。
            请按部署流程应用 database/migration-053-leaderboard-whitelist-20261130.sql 后再做审核；
            迁移应用后、首轮审核通过之前榜单为空，属预期行为（不编造“已通过”记录）。
          </p>
        </div>
      ) : null}

      <Section
        title="白名单管理 · Whitelist"
        desc="只有白名单内的分类可进点击榜单。初始为空（不预设放行分类）；移出分类后该分类平台即刻下榜，全部操作记审计。"
      >
        {whitelist && whitelist.length > 0 ? (
          <Table
            headers={["分类 Category", "操作 Actions"]}
            rows={whitelist.map((category) => [
              <code key="c" className="text-xs text-sky-300">{category}</code>,
              <form key="f" action={removeWhitelistAction} data-remove-whitelist="true">
                <input type="hidden" name="category" value={category} />
                <button type="submit" className={BTN_DANGER}>移出白名单 Remove</button>
              </form>,
            ])}
          />
        ) : (
          <EmptyState
            title="白名单为空"
            desc="当前没有分类被放行，点击榜单为空（不编榜单）。请在下方加入需要上榜的分类。"
          />
        )}
        <form action={addWhitelistAction} className="flex flex-wrap items-end gap-2 border-t border-white/5 bg-[#050914] px-4 py-3">
          <label className="text-sm text-zinc-300">
            加入分类 Add category
            <select name="category" className={`${INPUT} mt-1 w-44`} defaultValue="cex">
              {LEADERBOARD_WHITELIST_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <button type="submit" className={BTN_PRIMARY}>加入白名单</button>
        </form>
      </Section>

      <Section
        title="提交送审 · Submit for review"
        desc="新上榜 / 改动后重新送审：提交即变为“待审核”，已通过的平台重新送审后也先下榜，直到再次通过。每卡 4 条要点，须混列优点与缺点（至少 1 条缺点直写，不只写优点）。"
      >
        <form action={submitReviewAction} className="space-y-3 bg-[#111a30] px-4 py-4">
          <label className="block max-w-sm text-sm text-zinc-300">
            平台 slug（如 binance）
            <input name="platform_slug" required placeholder="binance" className={`${INPUT} mt-1`} />
          </label>
          <div className="space-y-2">
            {Array.from({ length: LEADERBOARD_CARD_HIGHLIGHT_COUNT }, (_, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span className="w-14 shrink-0 text-xs text-zinc-400">要点 {i + 1}</span>
                <select name={`h${i}_kind`} className={`${INPUT} w-28 shrink-0`} defaultValue={i === 3 ? "con" : "pro"}>
                  <option value="pro">优点 Pro</option>
                  <option value="con">缺点 Con</option>
                </select>
                <input
                  name={`h${i}_text`}
                  required
                  maxLength={120}
                  placeholder={i === 3 ? "如：暂不支持某地区用户（缺点直写）" : "要点文字（≤120 字）"}
                  className={`${INPUT} min-w-52 flex-1`}
                />
              </div>
            ))}
          </div>
          <button type="submit" className={BTN_PRIMARY}>提交送审</button>
        </form>
      </Section>

      <Section
        title={`审核队列 · Review queue（共 ${queue?.length ?? 0} 个平台）`}
        desc="近 30 天有真实点击的平台 + 已有审核记录的平台，按点击量倒序。驳回须填原因；通过须已有合规的 4 条要点。"
      >
        {queue && queue.length > 0 ? (
          <Table
            headers={["平台 Platform", "分类", "近 30 天点击", "审核状态", "要点", "操作 Actions"]}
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
                <StatusPill key="s" text={statusLabel(item.status)} />,
                <span key="h" className="text-xs text-zinc-400">
                  {highlights.length > 0
                    ? `${highlights.length} 条（优点 ${highlights.length - cons} / 缺点 ${cons}）`
                    : "—"}
                </span>,
                <span key="a" className="flex flex-wrap items-center gap-2">
                  {item.status === "pending" ? (
                    <>
                      <form action={decideReviewAction}>
                        <input type="hidden" name="platform_slug" value={item.slug} />
                        <input type="hidden" name="decision" value="approved" />
                        <button type="submit" className={BTN_PRIMARY}>通过 Approve</button>
                      </form>
                      <form action={decideReviewAction} className="flex items-center gap-2">
                        <input type="hidden" name="platform_slug" value={item.slug} />
                        <input type="hidden" name="decision" value="rejected" />
                        <input name="reason" required placeholder="驳回原因（必填）" className={`${INPUT} w-36`} />
                        <button type="submit" className={BTN_DANGER}>驳回 Reject</button>
                      </form>
                    </>
                  ) : (
                    <span className="text-xs text-zinc-500">
                      {item.status === "approved" ? "已通过；改动请重新送审" : "未送审 / 已驳回；请用上方表单送审"}
                    </span>
                  )}
                </span>,
              ];
            })}
          />
        ) : (
          <EmptyState
            title="队列为空"
            desc="近 30 天没有真实点击且没有任何审核记录。榜单如实为空，不编造上榜平台。"
          />
        )}
      </Section>

      <Section
        title="审计记录 · Audit trail"
        desc="本页全部白名单 / 审核改动均写入 audit_logs（最近 20 条 leaderboard.* 操作）。"
      >
        {recentLeaderboardAudit.length > 0 ? (
          <Table
            headers={["时间 Time", "操作人 Actor", "动作 Action", "对象 Entity"]}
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
          <EmptyState title="暂无审计记录" desc="还没有任何白名单 / 审核操作；操作后这里会逐条留痕。" />
        )}
      </Section>
    </div>
    </ReviewClient>
  );
}
