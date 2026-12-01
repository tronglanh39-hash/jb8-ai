"use client";

import { useRef, useState, type ReactNode } from "react";
import { useDirtyGuard } from "../../client";
import { ConfirmDialog } from "../../ui";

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
  const wrapRef = useRef<HTMLDivElement>(null);
  const [reasonDirty, setReasonDirty] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<{ form: HTMLFormElement; category: string } | null>(null);
  const confirmedRef = useRef(false);
  const { discardDialog } = useDirtyGuard(reasonDirty);

  function handleInput(e: React.FormEvent) {
    const t = e.target as HTMLInputElement;
    if (t.name !== "reason") return;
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
        title="移出白名单"
        desc={`确定将分类 ${pendingRemove?.category ?? ""} 移出白名单吗？该分类的全部平台即刻下榜，该操作记审计日志。`}
        confirmLabel="移出白名单"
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
