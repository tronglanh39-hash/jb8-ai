import type { ReactNode } from "react";

/** 后台各页共用的标题、说明与表格样式（演示占位，无真实写操作）。 */
export function PageHead({ title, intro }: { title: string; intro: string }) {
  return (
    <div>
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="mt-1 text-sm text-zinc-400">{intro}</p>
      <p className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
        后台动态管理：接 Supabase 后替换为 API 数据。当前为静态示例，不做真实写操作。
      </p>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h3 className="text-base font-semibold">{title}</h3>
      <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-800">{children}</div>
    </section>
  );
}

export function Table({
  headers,
  rows,
}: {
  headers: string[];
  rows: ReactNode[][];
}) {
  return (
    <table className="w-full min-w-[640px] border-collapse bg-[#111a30] text-sm">
      <thead>
        <tr className="border-b border-zinc-800 text-left text-zinc-400">
          {headers.map((h) => (
            <th key={h} className="px-4 py-3 font-medium">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} className="border-b border-zinc-800/60 last:border-0">
            {row.map((cell, j) => (
              <td key={j} className="px-4 py-2.5 align-top">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function StatusPill({ text }: { text: string }) {
  return (
    <span className="inline-block rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-200">
      {text}
    </span>
  );
}
