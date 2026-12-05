"use client";

import { useRef, useState, type ReactNode } from "react";
import { useDirtyGuard } from "../../client";
import { ConfirmDialog } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";
import { resolveReviewNoticeText, type ReviewNoticeKind } from "./review-notices";

/**
 * 榜单审核页（服务端组件）的最小 client 包装，复用 review-error-state.tsx 的模式：
 * 1) 驳回原因输入框（name="reason"）填了一半离开即丢——监听输入，任一原因框
 *    非空即 dirty，接 useDirtyGuard（beforeunload 提醒；站内 SPA 跳转不在
 *    beforeunload 覆盖范围，与其它页共同说明一致）；
 * 2) "移出白名单"表单直接提交、整分类下榜——提交前弹共享 ConfirmDialog，
 *    确认后才放行本次提交。
 * 不把整页改成 client 组件；送审/通过等其它表单不受影响。
 */
export default function ReviewClient({ children }: { children: ReactNode }) {
  const t = getAdminDict(resolveAdminLocale()).leaderboardReview;
  const wrapRef = useRef<HTMLDivElement>(null);
  const [reasonDirty, setReasonDirty] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<{ form: HTMLFormElement; category: string } | null>(null);
  const confirmedRef = useRef(false);
  const { discardDialog } = useDirtyGuard(reasonDirty);

  function handleInput(e: React.FormEvent) {
    const target = e.target as HTMLInputElement;
    if (target.name !== "reason") return;
    const inputs = wrapRef.current?.querySelectorAll('input[name="reason"]') ?? [];
    setReasonDirty(Array.from(inputs).some((el) => (el as HTMLInputElement).value.trim() !== ""));
  }

  function handleSubmit(e: React.FormEvent) {
    const form = e.target as HTMLFormElement;
    if (!form.dataset.removeWhitelist) return;
    if (confirmedRef.current) {
      confirmedRef.current = false;
      return;
    }
    e.preventDefault();
    const category = form.querySelector('input[name="category"]')?.getAttribute("value") ?? "";
    setPendingRemove({ form, category });
  }

  return (
    <div ref={wrapRef} onInput={handleInput} onSubmit={handleSubmit}>
      {discardDialog}
      <ConfirmDialog
        open={pendingRemove !== null}
        title={t.removeTitle}
        desc={t.removeWhitelistDesc(pendingRemove?.category ?? "")}
        confirmLabel={t.removeConfirmLabel}
        onConfirm={() => {
          const pending = pendingRemove;
          setPendingRemove(null);
          if (!pending) return;
          confirmedRef.current = true;
          pending.form.requestSubmit();
        }}
        onCancel={() => setPendingRemove(null)}
      />
      {children}
    </div>
  );
}

/**
 * server action 提示横幅（⑤-L 小 lane）：服务端 action 只把“键 + 参数”经 redirect
 * 传回（?ok=<key>&okp=<p> / ?err=<key>&errp=<p>），文案由本客户端组件按自身词典拼出——
 * 照 evaluation 页先例（客户端拼提示文案），服务端无 document 拼不出英文。
 * 未知键原样展示（旧链接兼容）。
 */
export function ReviewNotice({
  kind,
  noticeKey,
  param,
}: {
  kind: ReviewNoticeKind;
  noticeKey: string;
  param?: string;
}) {
  const t = getAdminDict(resolveAdminLocale()).leaderboardReview;
  const text = resolveReviewNoticeText(t, kind, noticeKey, param);
  if (!text) return null;
  return (
    <p
      className={
        kind === "ok"
          ? "mt-4 rounded-xl bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300 ring-1 ring-emerald-500/25"
          : "mt-4 rounded-xl bg-red-500/10 px-4 py-2 text-sm text-red-300 ring-1 ring-red-500/25"
      }
    >
      {text}
    </p>
  );
}
