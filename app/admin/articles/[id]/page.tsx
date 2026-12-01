"use client";

/** 文章 CMS — 编辑文章 /admin/articles/[id]：文章字段 + 翻译版本（按语言切换保存）。 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api, Btn, Err, Ok, useDirtyGuard, useErr } from "../../client";
import { ErrorState, PageHead, Section, Skeleton, StatusPill } from "../../ui";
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
  // 新建页跳转带回的反馈（?created=1 / ?translationError=…）：懒初始化读参回显（同 sites 页 ?tab=… 做法）。
  const [okMsg, setOkMsg] = useState(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("created") === "1"
      ? "文章已创建为草稿。"
      : "",
  );
  const [paramErr, setParamErr] = useState(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("translationError") ?? ""
      : "",
  );
  const [detail, setDetail] = useState<ArticleDetail | null>(null);
  const [article, setArticle] = useState<ArticleFormValue>(EMPTY_ARTICLE);
  const [translation, setTranslation] = useState<TranslationFormValue>(EMPTY_TRANSLATION);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [saving, setSaving] = useState(false);
  /** 上次加载/保存成功的表单快照：dirty = 当前值与快照不一致。 */
  const [baseline, setBaseline] = useState<{ article: ArticleFormValue; translation: TranslationFormValue } | null>(null);
  const dirty = useMemo(
    () =>
      baseline !== null &&
      (JSON.stringify(article) !== JSON.stringify(baseline.article) ||
        JSON.stringify(translation) !== JSON.stringify(baseline.translation)),
    [article, translation, baseline],
  );
  const { guard, discardDialog } = useDirtyGuard(dirty);

  const load = useCallback(async () => {
    setLoadErr("");
    try {
      const res = await api<ArticleDetail>(`/api/admin/cms-articles/${id}`);
      setDetail(res);
      const nextArticle = articleFromRow(res);
      const first = res.translations?.[0];
      const nextTranslation = first ? translationFromRow(first) : { ...EMPTY_TRANSLATION };
      setArticle(nextArticle);
      setTranslation(nextTranslation);
      setBaseline({ article: nextArticle, translation: nextTranslation });
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  // 读后即清：去掉 URL 上的 created/translationError，避免刷新重复回显。
  const paramsConsumedRef = useRef(false);
  useEffect(() => {
    if (paramsConsumedRef.current) return;
    paramsConsumedRef.current = true;
    const sp = new URLSearchParams(window.location.search);
    if (sp.has("created") || sp.has("translationError")) router.replace(`/admin/articles/${id}`);
  }, [id, router]);

  const loadTranslation = async (locale: string) => {
    const row = detail?.translations?.find((t) => String(t.locale) === locale);
    const next = row ? translationFromRow(row) : { ...EMPTY_TRANSLATION, locale };
    setTranslation(next);
    setBaseline((prev) => (prev ? { ...prev, translation: next } : prev));
  };

  const saveAll = async () => {
    setSaving(true);
    setErr("");
    setParamErr("");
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

  if (loading) {
    return (
      <div>
        <PageHead title="编辑文章" intro="正在加载…" />
        <div className="mt-6 grid gap-4">
          <Skeleton className="h-12" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }
  if (loadErr) {
    return (
      <div>
        <PageHead title="编辑文章" intro="文章字段与当前语言翻译版本一起保存。" />
        <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>
      </div>
    );
  }
  if (!detail) return <p className="text-sm text-red-300">文章不存在。{err}</p>;

  return (
    <div>
      <PageHead
        title={`编辑文章：${detail.slug}`}
        intro="文章字段与当前语言翻译版本一起保存；切换语言将丢弃当前语言未保存的修改，切换时会先弹出确认。"
        source={`状态：${detail.status}`}
      />
      <div className="mt-2"><StatusPill text={String(detail.status)} /></div>
      <Err text={err || (paramErr ? `文章已创建为草稿，但翻译保存失败：${paramErr}。请在编辑页重试。` : "")} />
      <Ok text={okMsg} />
      {discardDialog}
      <Section title="文章内容">
        <ArticleForm article={article} setArticle={setArticle} translation={translation} setTranslation={setTranslation} onLocaleChange={(v) => guard(() => void loadTranslation(v))} />
        <div className="flex flex-wrap items-center gap-2 px-4 pb-4">
          <Btn disabled={saving} onClick={() => void saveAll()}>{saving ? "保存中…" : "保存"}</Btn>
          <Btn kind="ghost" onClick={() => guard(() => router.push("/admin/articles"))}>返回列表</Btn>
          <Btn kind="subtle" onClick={() => guard(() => router.push(`/admin/articles/${id}/review`))}>去审核页</Btn>
        </div>
      </Section>
    </div>
  );
}
