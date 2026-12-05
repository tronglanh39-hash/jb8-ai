/**
 * 国家旗帜小图标（M12，可选点缀）：public/flags/<iso2小写>.svg。
 * 旗帜库不全（如 CN/KH/MY 缺文件），加载失败时回退为 ISO2 文字徽，
 * 不留破图、不报 404 占位。
 */
"use client";

import { useState } from "react";

export default function CountryFlag({
  iso2,
  size = 28,
}: {
  iso2: string;
  size?: number;
}) {
  const [ok, setOk] = useState(true);
  if (!ok) {
    return (
      <span
        aria-hidden="true"
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-white/10 font-mono text-[10px] font-bold text-white/70 ring-1 ring-white/25"
        style={{ width: size, height: size }}
      >
        {iso2}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/flags/${iso2.toLowerCase()}.svg`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={() => setOk(false)}
      className="shrink-0 rounded-full object-cover ring-1 ring-white/25"
      style={{ width: size, height: size }}
    />
  );
}
