// JB8 游戏大厅骨架屏（fun-removal 阶段 3）：标题 + 搜索框 → 分类区 → 列表区。
// 纯占位不读字典、不查库，导航时立即显示。
export default function GamesLoading() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-7xl min-w-0 animate-pulse px-4 py-8 sm:px-6"
    >
      <div className="h-8 w-44 rounded-lg bg-white/10" />
      <div className="mt-3 h-4 w-full max-w-md rounded bg-white/[0.07]" />
      <div className="mt-6 h-11 w-full max-w-xl rounded-full bg-white/[0.06]" />
      <div className="mt-8 h-6 w-28 rounded bg-white/10" />
      <div className="mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-2xl bg-white/[0.06]" />
        ))}
      </div>
    </div>
  );
}
