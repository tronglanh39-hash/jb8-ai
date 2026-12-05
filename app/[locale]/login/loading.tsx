// 登录页骨架屏（2026-12-02 前端 P1）：导航跳转时立即显示。
// 骨架与登录页结构一致：居中卡片（Logo + 说明 → 邮箱/密码输入 → 登录按钮）；
// 纯占位不读字典、不查库，导航时立即显示。
export default function LoginLoading() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-md min-w-0 animate-pulse px-4 py-16 sm:px-6"
    >
      <div className="rounded-2xl bg-white/[0.04] p-6 text-center">
        <div className="mx-auto h-11 w-11 rounded-full bg-white/10" />
        <div className="mx-auto mt-4 h-4 w-3/4 rounded bg-white/[0.07]" />
        <div className="mt-6 flex gap-2">
          <div className="h-11 flex-1 rounded-lg bg-white/[0.06]" />
          <div className="h-11 flex-1 rounded-lg bg-white/[0.06]" />
        </div>
        <div className="mt-4 space-y-3">
          <div className="h-11 rounded-lg bg-white/[0.06]" />
          <div className="h-11 rounded-lg bg-white/[0.06]" />
          <div className="h-11 rounded-full bg-white/10" />
        </div>
      </div>
    </div>
  );
}
