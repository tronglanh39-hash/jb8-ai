// 社区发帖人 / 用户中心头像（B 组 2026-11-25）。
//  - 社区此前只显示作者名、没有任何头像展示；补一个首字母头像：
//    渐变环 + 深色底 + 首字母，悬停时淡淡发光；有真实头像地址时显示图片。
//  - 渐变色按名字稳定取（同一作者在列表、详情、评论、用户中心颜色一致），不是随机。
//  - 不伪造在线状态：没有“在线绿点”等状态指示（无真实在线数据）。
const GRADIENTS: Array<[string, string]> = [
  ["#7C5CFF", "#7CC4FF"],
  ["#00D18F", "#5CE8B5"],
  ["#F7A600", "#FFC53D"],
  ["#FF007A", "#FF6BA8"],
  ["#2E9BFF", "#7CE7F0"],
  ["#F6851B", "#FFB25E"],
];

function gradientIndex(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h % GRADIENTS.length;
}

export default function Avatar({
  name,
  src,
  size = 32,
  className = "",
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  const initial = (name || "?").trim().slice(0, 1).toUpperCase();
  const [from, to] = GRADIENTS[gradientIndex(name || "?")];
  return (
    <span
      aria-hidden="true"
      title={name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full p-[2px] transition hover:shadow-[0_0_12px_rgb(124_196_255/0.35)] ${className}`}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${from}, ${to})`,
      }}
    >
      <span
        className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#0e1730] font-bold text-slate-100"
        style={{ fontSize: Math.max(10, Math.round(size * 0.42)) }}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="h-full w-full object-cover" draggable={false} />
        ) : (
          initial
        )}
      </span>
    </span>
  );
}
