"use client";

import { useState } from "react";

// 社区生态栏（Client Component）：8 个社区文字按钮。
// 点击后 useState 记录选中 slug（点亮仅代表界面选中，不代表已关注），
// 同时跳转后台配置的官方社区链接；url 为 null 时按钮置灰 disabled 并显示“未开通”。

export type CommunityLink = {
  slug: string;
  name: string;
  url: string | null;
};

export default function CommunityBar({
  locale,
  communities,
}: {
  locale: string;
  communities: CommunityLink[];
}) {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="w-full min-w-0">
      {/* 移动端横向滑动（.h-scroll：pan-x + 惯性滚动 + 隐藏滚动条），
          桌面端换行展示全部 8 个入口；滚动容器需 min-w-0 防止撑出横向溢出。 */}
      <div className="h-scroll flex gap-2 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {communities.map((c) => {
          const isSelected = selected === c.slug;
          if (!c.url) {
            return (
              <button
                key={c.slug}
                type="button"
                disabled
                className="shrink-0 cursor-not-allowed rounded-full border border-white/10 bg-white/[0.02] px-4 py-2 text-sm whitespace-nowrap text-slate-500 opacity-50"
                title="未开通"
              >
                {c.name} · 未开通
              </button>
            );
          }
          return (
            <a
              key={c.slug}
              href={c.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setSelected(c.slug)}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm whitespace-nowrap transition ${
                isSelected
                  ? "border-[#7cc4ff] bg-[#7cc4ff]/15 text-white shadow-[0_0_20px_rgb(124_196_255/0.3)]"
                  : "border-white/15 bg-white/[0.04] text-slate-200 hover:border-[#8b7fd4]/70 hover:text-white"
              }`}
            >
              {c.name}
            </a>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        点击点亮仅代表界面选中，不代表已关注；链接由后台配置，未开通的社区不提供跳转。
        <span className="sr-only">当前语言：{locale}</span>
      </p>
    </div>
  );
}
