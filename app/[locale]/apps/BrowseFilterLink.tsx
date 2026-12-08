"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";

/**
 * 筛选 / 排序链接（apps-filter-click-fix，2026-12-09）。
 * ------------------------------------------------------------------
 * 背景：生产 #18 浏览器实测（2026-12-09 00:24，两次复现）——在 /en/apps
 * 点 "CEX (14)" pill 后 URL 变为 /en/apps?sort=rating&category=cex，
 * 但标题仍是 "49 platforms"、"All (49)" 仍高亮、49 张卡全留；直接加载
 * 同一 URL 则正确显示 14 张。服务端渲染本身正确（文档直载与 RSC 载荷
 * 均返回过滤后的内容），缺陷在客户端软导航。
 *
 * 根因（Next 16.4 段缓存，见 node_modules/next/dist/client/components/
 * render-tree.js updateRenderTreeOnNavigation）：只改查询参数的软导航
 * （Link 点击 = Gesture 策略）会先查当前段记录的 varyParams——若其中不含
 * search-params vary id，就直接复用当前段数据、不发动态请求；URL 照常
 * 更新，于是出现“新 URL + 旧列表”，且复用的节点继续携带旧 varyParams，
 * 重复点击也无法自愈。复现极依赖当时的段缓存状态（预取壳条目/流式
 * 渲染窗口），本地 dev / next start / 生产新会话多次复测均正常，
 * 唯用户 00:24 两次复现（当时正值 1102 风暴，渲染常被打断）。
 *
 * 修复：点按时先 router.push 再 router.refresh()。refresh 用 RefreshAll
 * 策略强制重取当前路由的动态段，绕过上述复用判定，保证列表一定按新
 * URL 重渲染；仅拦截普通左键，Cmd/Ctrl/Shift/Alt/中键仍走浏览器默认
 * 行为（新标签页文档加载，本身即正确）。prefetch={false}：不预取，
 * 避免预取的壳条目进入段缓存。无 JS 时退化为普通 <a> 文档导航，同样正确。
 */
export default function BrowseFilterLink({
  href,
  className,
  ariaCurrent,
  ariaPressed,
  title,
  children,
}: {
  href: string;
  className?: string;
  ariaCurrent?: "true";
  ariaPressed?: boolean;
  title?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return;
    }
    e.preventDefault();
    router.push(href);
    router.refresh();
  };
  return (
    <Link
      href={href}
      prefetch={false}
      onClick={onClick}
      aria-current={ariaCurrent}
      aria-pressed={ariaPressed}
      title={title}
      className={className}
    >
      {children}
    </Link>
  );
}
