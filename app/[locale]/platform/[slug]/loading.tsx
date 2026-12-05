// 平台详情页骨架屏（2026-12-02 前端 P1）：导航跳转时立即显示。
// 骨架与详情页结构一致：头图区（Logo + 名称 + 评分）→ 六维雷达区 →
// 详情区块 ×2；纯占位不读字典、不查库，导航时立即显示。
export default function PlatformLoading() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-7xl min-w-0 animate-pulse px-4 py-8 sm:px-6"
    >
      <div className="flex flex-wrap items-start gap-4">
        <div className="h-16 w-16 rounded-2xl bg-white/10" />
        <div className="min-w-0 flex-1">
          <div className="h-8 w-56 max-w-full rounded-lg bg-white/10" />
          <div className="mt-3 flex gap-2">
            <div className="h-5 w-20 rounded-full bg-white/[0.06]" />
            <div className="h-5 w-16 rounded-full bg-white/[0.06]" />
            <div className="h-5 w-24 rounded-full bg-white/[0.06]" />
          </div>
        </div>
        <div className="h-14 w-24 rounded-2xl bg-white/[0.06]" />
      </div>
      <div className="mt-6 grid w-full grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl bg-white/[0.04] p-4 lg:col-span-2">
          <div className="mx-auto h-56 w-56 max-w-full rounded-full bg-white/[0.06]" />
          <div className="mx-auto mt-4 grid max-w-md grid-cols-3 gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-4 rounded bg-white/[0.07]" />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-2xl bg-white/[0.04] p-4">
              <div className="h-5 w-24 rounded bg-white/10" />
              <div className="mt-3 h-4 w-full rounded bg-white/[0.07]" />
              <div className="mt-2 h-4 w-2/3 rounded bg-white/[0.07]" />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="h-40 rounded-2xl bg-white/[0.04]" />
        ))}
      </div>
    </div>
  );
}
