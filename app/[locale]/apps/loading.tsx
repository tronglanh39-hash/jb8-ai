// Web3 App 总览骨架屏（2026-12-02 前端 P1）：导航跳转时立即显示。
// 骨架与总览页结构一致：标题 + 副标题 → 分类卡片区 → 推荐平台区 → 搜索区；
// 纯占位不读字典、不查库，导航时立即显示。
export default function AppsLoading() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-7xl min-w-0 animate-pulse px-4 py-8 sm:px-6"
    >
      <div className="h-8 w-44 rounded-lg bg-white/10" />
      <div className="mt-3 h-4 w-full max-w-md rounded bg-white/[0.07]" />
      <div className="mt-8 grid w-full grid-cols-1 gap-6 lg:grid-cols-3">
        <div>
          <div className="h-6 w-28 rounded bg-white/10" />
          <div className="mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 rounded-2xl bg-white/[0.06]" />
            ))}
          </div>
        </div>
        <div>
          <div className="h-6 w-28 rounded bg-white/10" />
          <div className="mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 rounded-2xl bg-white/[0.06]" />
            ))}
          </div>
        </div>
        <div>
          <div className="h-6 w-28 rounded bg-white/10" />
          <div className="mt-4 h-11 rounded-full bg-white/[0.06]" />
          <div className="mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="h-24 rounded-2xl bg-white/[0.06]" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
