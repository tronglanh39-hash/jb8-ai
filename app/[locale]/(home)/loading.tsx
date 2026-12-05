// 首页骨架屏（V3.8）：导航跳转时立即显示，内容流式补齐。
// 结构与新首页一致：主视觉 + 搜索框 → Partners 单排轮播 →
// 实时价格 6 卡 → 官方置顶帖精选 → 社区生态。
export default function LocaleLoading() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-7xl min-w-0 animate-pulse px-4 py-8 sm:px-6"
    >
      {/* 主视觉占位 */}
      <section className="skeleton-shimmer py-6 text-center sm:py-8">
        <div className="mx-auto h-10 w-48 rounded-lg bg-white/10" />
        <div className="mx-auto mt-3 h-5 w-full max-w-2xl rounded bg-white/[0.07]" />
        <div className="mx-auto mt-4 h-12 w-full max-w-xl rounded-full bg-white/[0.07]" />
      </section>
      {/* Partners 单排轮播骨架 */}
      <div className="skeleton-shimmer mt-2">
        <div className="mb-3 h-6 w-44 rounded bg-white/10" />
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 w-36 shrink-0 rounded-2xl bg-white/[0.06]" />
          ))}
        </div>
      </div>
      {/* 实时价格 6 卡骨架 */}
      <div className="skeleton-shimmer mt-12">
        <div className="mb-3 h-6 w-32 rounded bg-white/10" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-white/[0.06]" />
          ))}
        </div>
      </div>
      {/* 官方置顶帖精选骨架 */}
      <div className="skeleton-shimmer mt-12">
        <div className="mb-3 h-6 w-32 rounded bg-white/10" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-32 rounded-2xl bg-white/[0.06]" />
          ))}
        </div>
      </div>
      {/* 社区生态骨架 */}
      <div className="skeleton-shimmer mt-12 h-11 rounded-full bg-white/[0.04]" />
    </div>
  );
}
