// 评测总览骨架屏（2026-12-02 前端 P1）：导航跳转时立即显示。
// 骨架与评测页结构一致：标题 + 筛选行 → 评分卡片网格；
// 纯占位不读字典、不查库，导航时立即显示。
export default function EvaluationLoading() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-7xl min-w-0 animate-pulse px-4 py-8 sm:px-6"
    >
      <div className="h-8 w-48 rounded-lg bg-white/10" />
      <div className="mt-3 h-4 w-full max-w-md rounded bg-white/[0.07]" />
      <div className="mt-6 flex flex-wrap gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-9 w-24 rounded-full bg-white/[0.06]" />
        ))}
      </div>
      <div className="mt-8 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="rounded-2xl bg-white/[0.04] p-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-white/10" />
              <div className="h-5 w-24 rounded bg-white/10" />
            </div>
            <div className="mt-4 h-4 w-full rounded bg-white/[0.07]" />
            <div className="mt-2 h-4 w-2/3 rounded bg-white/[0.07]" />
            <div className="mt-4 h-8 w-20 rounded-full bg-white/[0.06]" />
          </div>
        ))}
      </div>
    </div>
  );
}
