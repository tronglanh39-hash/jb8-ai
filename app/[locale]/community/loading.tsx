// 社区列表骨架屏（2026-12-01 走查修复④）：分类/排序/语言导航是服务端
// Link 跳转，无 loading.tsx 时慢导航零反馈、看起来像“点了没反应”。
// 骨架与列表页结构一致：标题 + 搜索框 → 分类/排序/语言行 → 帖子卡片
// ×3；纯占位不读字典、不查库，导航时立即显示。
// 侧栏签到卡片故意不画骨架（2026-12-02 登录卡闪烁修复）：fallback
// 不知道登录态，画空白框就是抽查看到的“先闪空白框、加载完才出登录
// 提示”；未登录时真卡片首屏直接渲染登录提示，导航期间侧栏留空即可。
export default function CommunityLoading() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-7xl min-w-0 animate-pulse px-4 py-8 sm:px-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="h-8 w-40 rounded-lg bg-white/10" />
          <div className="mt-3 h-4 w-full max-w-md rounded bg-white/[0.07]" />
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <div className="h-11 flex-1 rounded-lg bg-white/[0.06] sm:w-24 sm:flex-none" />
          <div className="h-11 flex-1 rounded-lg bg-white/[0.06] sm:w-24 sm:flex-none" />
        </div>
      </div>
      <div className="mt-6 h-11 rounded-lg bg-white/[0.06]" />
      <div className="mt-6 flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-9 w-20 rounded-full bg-white/[0.06]" />
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-9 w-16 rounded-full bg-white/[0.06]" />
          ))}
        </div>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-2xl bg-white/[0.04] p-4">
              <div className="h-6 w-3/4 rounded bg-white/10" />
              <div className="mt-3 h-36 rounded-lg bg-white/[0.06]" />
              <div className="mt-3 h-4 w-full rounded bg-white/[0.07]" />
              <div className="mt-2 h-4 w-2/3 rounded bg-white/[0.07]" />
            </div>
          ))}
        </div>
        {/* 侧栏留空：签到卡片不画骨架（见文件头注释），避免先闪空白框。 */}
      </div>
    </div>
  );
}
