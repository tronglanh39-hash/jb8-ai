"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, Err } from "./client";

interface DashboardData {
  platforms: { total: number; active: number };
  funSitesPending: number;
  adsToday: { impressions: number; clicks: number };
  affiliate: { clicksTotal: number; clicksToday: number };
  chainQueries7d: number;
  chainQueriesByChain7d: Array<{ chain: string; n: number }>;
  usersActive: number;
  auditRecent: Array<{ id: string; actor_email: string; action: string; entity: string; entity_id: string; created_at: string }>;
}

/** 后台总览：全部数字来自 /api/admin/dashboard 的真实 D1 计数，无数据即为 0。 */
export default function AdminOverviewPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<DashboardData>("/api/admin/dashboard")
      .then(setData)
      .catch((e: Error) => setErr(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="text-sm text-zinc-400">正在加载真实统计…</p>;
  if (!data) return <Err text={err || "总览加载失败"} />;

  const cards = [
    { label: "平台（总数 / 已上架）", value: `${data.platforms.total} / ${data.platforms.active}`, href: "/admin/platforms" },
    { label: "待审趣站", value: String(data.funSitesPending), href: "/admin/sites" },
    { label: "今日广告曝光 / 点击", value: `${data.adsToday.impressions} / ${data.adsToday.clicks}`, href: "/admin/ads" },
    { label: "Affiliate 点击（累计 / 今日）", value: `${data.affiliate.clicksTotal} / ${data.affiliate.clicksToday}`, href: "/admin/affiliate" },
    { label: "近 7 天链查询", value: String(data.chainQueries7d), href: "/admin/chains" },
    { label: "活跃注册用户", value: String(data.usersActive), href: "/admin/users" },
  ];

  return (
    <div>
      <h2 className="text-xl font-bold">总览</h2>
      <p className="mt-1 text-sm text-zinc-400">以下全部为 D1 真实计数；没有数据时显示 0，不编造收入与转化。</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <Link key={card.label} href={card.href} className="rounded-xl border border-zinc-800 bg-[#111a30] p-5 hover:border-zinc-600">
            <p className="text-sm text-zinc-400">{card.label}</p>
            <p className="mt-2 text-3xl font-bold">{card.value}</p>
          </Link>
        ))}
      </div>

      {data.chainQueriesByChain7d.length > 0 ? (
        <div className="mt-8 rounded-xl border border-zinc-800 bg-[#111a30] p-5">
          <h3 className="font-semibold">近 7 天链查询（按链）</h3>
          <ul className="mt-3 space-y-1 text-sm text-zinc-300">
            {data.chainQueriesByChain7d.map((c) => (
              <li key={c.chain}>
                {c.chain.toUpperCase()}：{c.n} 次
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-8 rounded-xl border border-zinc-800 bg-[#111a30] p-5">
        <h3 className="font-semibold">最新审计日志（10 条）</h3>
        {data.auditRecent.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-400">暂无审计记录。</p>
        ) : (
          <table className="mt-3 w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-left text-zinc-400">
                <th className="py-2 pr-3 font-medium">时间</th>
                <th className="py-2 pr-3 font-medium">操作人</th>
                <th className="py-2 pr-3 font-medium">动作</th>
                <th className="py-2 font-medium">对象</th>
              </tr>
            </thead>
            <tbody>
              {data.auditRecent.map((l) => (
                <tr key={l.id} className="border-b border-zinc-800/60 last:border-0">
                  <td className="py-2 pr-3 text-zinc-400">{l.created_at.slice(0, 19).replace("T", " ")}</td>
                  <td className="py-2 pr-3">{l.actor_email}</td>
                  <td className="py-2 pr-3">{l.action}</td>
                  <td className="py-2 text-zinc-400">{l.entity} / {l.entity_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-3 text-sm">
          <Link href="/admin/audit" className="text-sky-400 underline">查看全部审计日志 →</Link>
        </p>
      </div>
    </div>
  );
}
