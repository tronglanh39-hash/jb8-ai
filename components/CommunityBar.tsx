"use client";

import { useState } from "react";
import arDict from "@/locales/ar.json";
import enDict from "@/locales/en.json";
import esDict from "@/locales/es.json";
import frDict from "@/locales/fr.json";
import jaDict from "@/locales/ja.json";
import koDict from "@/locales/ko.json";
import ruDict from "@/locales/ru.json";
import thDict from "@/locales/th.json";
import zhCNDict from "@/locales/zh-CN.json";
import zhTWDict from "@/locales/zh-TW.json";

// 社区生态栏（Client Component）：只渲染已配置官方链接且已启用的入口。
// 未配置链接或未启用的社区不渲染、不显示灰色“未开通”。
// 图标为 /communities/<slug>.svg（圆形容器、悬停点亮、柔和发光、点击缩放）。
// 链接一律来自后台 D1 配置，本组件不硬编码任何社区地址。
// 底部说明文案走 locales/*.json（community.note），不写死中文。

type CommunityDict = {
  community?: Record<string, string>;
};

const DICTS: Record<string, CommunityDict> = {
  "zh-CN": zhCNDict as CommunityDict,
  "zh-TW": zhTWDict as CommunityDict,
  en: enDict as CommunityDict,
  ko: koDict as CommunityDict,
  ja: jaDict as CommunityDict,
  ar: arDict as CommunityDict,
  th: thDict as CommunityDict,
  es: esDict as CommunityDict,
  fr: frDict as CommunityDict,
  ru: ruDict as CommunityDict,
};

export type CommunityLink = {
  slug: string;
  name: string;
  url: string | null;
  enabled?: boolean;
  /** 图标地址（D1 communities.icon）；为空时用 /communities/<slug>.svg。 */
  icon?: string | null;
};

function isHttpUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const u = new URL(value.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export default function CommunityBar({
  locale,
  communities,
}: {
  locale: string;
  communities: CommunityLink[];
}) {
  const [selected, setSelected] = useState<string | null>(null);

  // 只显示有有效 URL 且已启用的入口；enabled 缺省时以有无链接为准。
  const visible = communities.filter(
    (c) => isHttpUrl(c.url) && c.enabled !== false,
  );

  if (visible.length === 0) return null;

  return (
    <div className="w-full min-w-0">
      {/* 移动端横向滑动（.h-scroll：pan-x + 惯性滚动 + 隐藏滚动条），
          桌面端换行展示全部已开通入口；滚动容器需 min-w-0 防止撑出横向溢出。 */}
      <div className="h-scroll flex gap-2 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {visible.map((c) => {
          const isSelected = selected === c.slug;
          return (
            <a
              key={c.slug}
              href={c.url as string}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setSelected(c.slug)}
              aria-label={c.name}
              className={`group flex shrink-0 items-center gap-2 rounded-full border py-1.5 pr-4 pl-1.5 text-sm whitespace-nowrap transition-all duration-200 active:scale-95 ${
                isSelected
                  ? "border-[#7cc4ff] bg-[#7cc4ff]/15 text-white shadow-[0_0_20px_rgb(124_196_255/0.35)]"
                  : "border-white/15 bg-white/[0.04] text-slate-200 hover:border-[#8b7fd4]/70 hover:text-white hover:shadow-[0_0_16px_rgb(139_127_212/0.25)]"
              }`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full transition-transform duration-200 group-hover:scale-110 group-active:scale-95">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={c.icon || `/communities/${c.slug}.svg`}
                  alt=""
                  width={32}
                  height={32}
                  className="h-8 w-8 rounded-full object-cover"
                  loading="lazy"
                />
              </span>
              {c.name}
            </a>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-slate-400">
        {(DICTS[locale] ?? DICTS["zh-CN"]).community?.note ??
          "Only official community links are shown."}
      </p>
    </div>
  );
}
