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
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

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
  const t = getAdminDict(resolveAdminLocale()).articleForm;
  // 新建页跳转带回的反馈（?created=1 / ?translationError=…）：懒初始化读参回显（同 sites 页 ?tab=… 做法）。
  const [okMsg, setOkMsg] = useState(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("created") === "1"
      ? t.createdMsg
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
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [id, t.loadFailed]);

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
    // /docs/drafts/assets/ 下的稿件图只在仓库内，不对外提供：存成头图后
    // 管理端预览与前台文章页都会破图。须用下方 R2 上传或改用公开路径。
    if (article.featured_image.startsWith("/docs/")) {
      setErr(t.docsImageError);
      setSaving(false);
      return;
    }
    const saved = await run(() =>
      api(`/api/admin/cms-articles/${id}`, { method: "PATCH", body: JSON.stringify(articleToPayload(article)) }),
    );
    if (!saved) { setSaving(false); return; }
    const trErr = await saveTranslation(id, translation);
    setSaving(false);
    if (trErr) { setErr(t.translationSaveFailed(trErr)); return; }
    setOkMsg(t.savedMsg);
    await load();
  };

  if (loading) {
    return (
      <div>
        <PageHead title={t.editTitle} intro={t.loadingIntro} />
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
        <PageHead title={t.editTitle} intro={t.introShort} />
        <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>
      </div>
    );
  }
  if (!detail) return <p className="text-sm text-red-300">{t.notFound}{err}</p>;

  return (
    <div>
      <PageHead
        title={t.title(detail.slug)}
        intro={t.intro}
        source="D1 · /api/admin/cms-articles"
      />
      <div className="mt-2"><StatusPill text={String(detail.status)} /></div>
      <Err text={err || (paramErr ? t.createdTranslationFailed(paramErr) : "")} />
      <Ok text={okMsg} />
      {discardDialog}
      <Section title={t.contentTitle}>
        <ArticleForm article={article} setArticle={setArticle} translation={translation} setTranslation={setTranslation} onLocaleChange={(v) => guard(() => void loadTranslation(v))} />
        <div className="flex flex-wrap items-center gap-2 px-4 pb-4">
          <Btn disabled={saving} onClick={() => void saveAll()}>{saving ? t.saving : t.save}</Btn>
          <Btn kind="ghost" onClick={() => guard(() => router.push("/admin/articles"))}>{t.backToList}</Btn>
          <Btn kind="subtle" onClick={() => guard(() => router.push(`/admin/articles/${id}/review`))}>{t.goReview}</Btn>
        </div>
      </Section>
    </div>
  );
}
