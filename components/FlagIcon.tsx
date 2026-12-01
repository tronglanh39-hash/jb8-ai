// 圆形国旗图标（V3.2 A 组）：语言切换只用圆形国旗，不渲染任何语言文字。
// 语言代码 → 国旗文件映射（en 用英国旗，ar 用沙特旗，见 V3.2 第 4.3 节）。
// 方形容器 + rounded-full overflow-hidden + object-cover：任意比例的国旗
// SVG 都被圆形裁切且不变形。

export const FLAG_FILE: Record<string, string> = {
  "zh-CN": "zh-cn",
  "zh-TW": "zh-tw",
  en: "gb",
  ko: "kr",
  ja: "jp",
  ar: "sa",
  th: "th",
  es: "es",
  fr: "fr",
  ru: "ru",
};

export default function FlagIcon({
  code,
  size = 34,
  className = "",
}: {
  code: string;
  size?: number;
  className?: string;
}) {
  const file = FLAG_FILE[code] ?? "gb";
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 overflow-hidden rounded-full ring-1 ring-white/25 ${className}`}
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/flags/${file}.svg`}
        alt=""
        draggable={false}
        className="h-full w-full object-cover"
      />
    </span>
  );
}
