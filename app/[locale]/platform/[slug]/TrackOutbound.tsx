"use client";

/** 外链（官网 / 合作推广入口）：点击记一次 outbound 点击统计，失败不阻塞跳转。 */
export default function TrackOutbound({
  slug,
  href,
  className,
  rel,
  affiliate,
  children,
}: {
  slug: string;
  href: string;
  className?: string;
  rel?: string;
  affiliate?: boolean;
  children: React.ReactNode;
}) {
  const track = () => {
    try {
      void fetch("/api/track/click", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, type: "outbound" }),
        keepalive: true,
      });
    } catch {
      // 统计失败不阻塞跳转。
    }
  };
  return (
    <a
      href={href}
      target="_blank"
      rel={rel ?? "noopener noreferrer"}
      data-affiliate={affiliate ? "true" : undefined}
      onClick={track}
      className={className}
    >
      {children}
    </a>
  );
}
