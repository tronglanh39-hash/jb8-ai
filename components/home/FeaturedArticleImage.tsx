"use client";

/**
 * 首页资讯精选静态文章封面（坏图时隐藏）。
 *
 * 必须是 client 组件：事件处理器只能挂在 client 组件里。2026-12-03 生产
 * 首页 P0 故障根因就是把带 onError 的 <img> 直接写在 Server Component
 *（app/[locale]/(home)/page.tsx 的 OfficialSection）里——RSC 无法序列化
 * 事件处理器，服务端渲染抛 "Event handlers cannot be passed to Client
 * Component props"，整页落入错误边界。不要把这个 onError 搬回服务端文件。
 */
export default function FeaturedArticleImage({ src }: { src: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      loading="lazy"
      className="mb-3 aspect-[16/9] w-full rounded-xl object-cover"
      onError={(e) => {
        (e.currentTarget as HTMLImageElement).style.display = "none";
      }}
    />
  );
}
