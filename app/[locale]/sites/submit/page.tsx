"use client";

import { useState } from "react";
import { SITE_CATEGORIES, type SiteCategorySlug } from "@/lib/data/sites";

// 趣站投稿页（Client Component）。
// 提交后显示“已提交，等待审核，不会自动公开”；
// 尝试 POST /api/sites/submit，失败也显示同一提示并说明为演示（不实际入库）。

export default function SiteSubmitPage() {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(SITE_CATEGORIES[0].slug);
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [demoNote, setDemoNote] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!title.trim() || !url.trim()) {
      setError("请填写标题与外链。");
      return;
    }
    try {
      const res = await fetch("/api/sites/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          description: description.trim(),
          url: url.trim(),
        }),
      });
      if (!res.ok) setDemoNote(true);
    } catch {
      // 后端未就绪时仍显示已提交提示，并注明演示。
      setDemoNote(true);
    }
    setSubmitted(true);
  }

  if (submitted) {
    return (
      <div className="mx-auto w-full max-w-2xl min-w-0 px-4 py-12 sm:px-6">
        <div className="card text-center">
          <p className="text-2xl" aria-hidden="true">
            ✦
          </p>
          <h1 className="mt-2 text-xl font-bold text-slate-100">
            已提交，等待审核，不会自动公开
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            感谢投稿！内容将由后台审核，通过后才会公开展示。
            {demoNote
              ? "（演示说明：投稿接口暂未接通后端，本次提交未实际入库。）"
              : ""}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-100">投稿趣站</h1>
      <p className="mt-2 text-sm text-slate-400">
        提交后需经后台审核，通过后才会公开；请勿提交钓鱼、诈骗或侵权链接。
      </p>
      <form onSubmit={submit} className="card mt-6 flex flex-col gap-4">
        <div>
          <label htmlFor="site-title" className="mb-1 block text-sm text-slate-200">
            标题 *
          </label>
          <input
            id="site-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
            placeholder="趣站标题"
          />
        </div>
        <div>
          <label htmlFor="site-category" className="mb-1 block text-sm text-slate-200">
            分类 *
          </label>
          <select
            id="site-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as SiteCategorySlug)}
            className="w-full rounded-xl border border-white/15 bg-[#0e1730] px-3 py-2 text-sm text-slate-100"
          >
            {SITE_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="site-desc" className="mb-1 block text-sm text-slate-200">
            简介
          </label>
          <textarea
            id="site-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
            placeholder="一句话介绍这个趣站"
          />
        </div>
        <div>
          <label htmlFor="site-url" className="mb-1 block text-sm text-slate-200">
            外链 *
          </label>
          <input
            id="site-url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
            className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
            placeholder="https://example.com"
          />
        </div>
        {error ? <p className="text-sm text-red-400">{error}</p> : null}
        <button type="submit" className="btn-primary self-start">
          提交审核
        </button>
      </form>
    </div>
  );
}
