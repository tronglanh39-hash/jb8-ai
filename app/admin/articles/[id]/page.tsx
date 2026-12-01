"use client";

/** 文章 CMS — 编辑文章 /admin/articles/[id]：文章字段 + 翻译版本（按语言切换保存）。 */
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api, Btn, Err, Ok, useErr } from "../../client";
import { PageHead, Section, StatusPill } from "../../ui";
import ArticleForm, {
  EMPTY_ARTICLE, EMPTY_TRANSLATION, saveTranslation, translationFromRow, articleFromRow, articleToPayload,
  type ArticleFormValue, type TranslationFormValue,
} from "../ArticleForm";

interface ArticleDetail extends Record<string, unknown> {
  id: string;
  slug: string;
  status: string;
  translations: Array<Record<string, unknown>>;
}

export default function AdminCmsArticleEditPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { err, setErr, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  const [detail, setDetail] = useState<ArticleDetail | null>(null);
  const [article, setArticle] = useState<ArticleFormValue>(EMPTY_ARTICLE);
  const [translation, setTranslation] = useState<TranslationFormValue>(EMPTY_TRANSLATION);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await run(() => api<ArticleDetail>(`/api/admin/cms-articles/${id}`));
    if (res) {
      setDetail(res);
      setArticle(articleFromRow(res));
      const first = res.translations?.[0];
      setTranslation(first ? translationFromRow(first) : { ...EMPTY_TRANSLATION });
    }
    setLoading(false);
  }, [id, run]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  const loadTranslation = async (locale: string) => {
    const row = detail?.translations?.find((t) => String(t.locale) === locale);
    if (row) setTranslation(translationFromRow(row));
    else setTranslation({ ...EMPTY_TRANSLATION, locale });
  };

  const saveAll = async () => {
    setSaving(true);
    setErr("");
    const saved = await run(() =>
      api(`/api/admin/cms-articles/${id}`, { method: "PATCH", body: JSON.stringify(articleToPayload(article)) }),
    );
    if (!saved) { setSaving(false); return; }
    const trErr = await saveTranslation(id, translation);
    setSaving(false);
    if (trErr) { setErr(`文章已保存，翻译保存失败：${trErr}`); return; }
    setOkMsg("已保存。");
    await load();
  };

  if (loading) return <p className="text-sm text-zinc-400">加载中…</p>;
  if (!detail) return <p className="text-sm text-red-300">文章不存在。{err}</p>;

  return (
    <div>
      <PageHead
        title={`编辑文章：${detail.slug}`}
        intro="文章字段与当前语言翻译版本一起保存；切换语言前请先保存当前语言。"
        source={`状态：${detail.status}`}
      />
      <div className="mt-2"><StatusPill text={String(detail.status)} /></div>
      <Err text={err} />
      <Ok text={okMsg} />
      <Section title="文章内容">
        <ArticleForm article={article} setArticle={setArticle} translation={translation} setTranslation={setTranslation} onLocaleChange={(v) => void loadTranslation(v)} />
        <div className="flex flex-wrap items-center gap-2 px-4 pb-4">
          <Btn disabled={saving} onClick={() => void saveAll()}>{saving ? "保存中…" : "保存"}</Btn>
          <Btn kind="ghost" onClick={() => router.push("/admin/articles")}>返回列表</Btn>
          <Btn kind="subtle" onClick={() => router.push(`/admin/articles/${id}/review`)}>去审核页</Btn>
        </div>
      </Section>
    </div>
  );
}
