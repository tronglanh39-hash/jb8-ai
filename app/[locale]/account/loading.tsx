// 用户中心骨架屏（2026-12-02 前端 P1）：导航跳转时立即显示。
// 骨架与用户中心结构一致：标题 → 资料/安全/积分三区卡片网格；
// 纯占位不读字典、不查库，导航时立即显示。
export default function AccountLoading() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-7xl min-w-0 animate-pulse px-4 py-8 sm:px-6"
    >
      <div className="h-8 w-40 rounded-lg bg-white/10" />
      <div className="mt-6 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-2xl bg-white/[0.04] p-4">
            <div className="h-6 w-28 rounded bg-white/10" />
            <div className="mt-4 space-y-3">
              <div className="h-4 w-full rounded bg-white/[0.07]" />
              <div className="h-4 w-5/6 rounded bg-white/[0.07]" />
              <div className="h-4 w-2/3 rounded bg-white/[0.07]" />
            </div>
            <div className="mt-4 h-10 w-32 rounded-full bg-white/[0.06]" />
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-2xl bg-white/[0.04] p-4">
        <div className="h-6 w-32 rounded bg-white/10" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-4 w-full rounded bg-white/[0.07]" />
          ))}
        </div>
      </div>
    </div>
  );
}
