"use client";

/** 文章 CMS — 新建文章 /admin/articles/new。先建草稿，再保存首个语言翻译版本。 */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, Btn, Err, useDirtyGuard, useErr } from "../../client";
import { PageHead, Section } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";
import ArticleForm, {
  EMPTY_ARTICLE, EMPTY_TRANSLATION, saveTranslation, articleToPayload,
  type ArticleFormValue, type TranslationFormValue,
} from "../ArticleForm";

export default function AdminCmsArticleNewPage() {
  const router = useRouter();
  const { err, setErr, run } = useErr();
  const [article, setArticle] = useState<ArticleFormValue>(EMPTY_ARTICLE);
  const [translation, setTranslation] = useState<TranslationFormValue>(EMPTY_TRANSLATION);
  const [saving, setSaving] = useState(false);
  const t = getAdminDict(resolveAdminLocale()).articleNew;

  const dirty = useMemo(
    () =>
      JSON.stringify(article) !== JSON.stringify(EMPTY_ARTICLE) ||
      JSON.stringify(translation) !== JSON.stringify(EMPTY_TRANSLATION),
    [article, translation],
  );
  const { guard, discardDialog } = useDirtyGuard(dirty);

  const save = async () => {
    setSaving(true);
    setErr("");
    const created = await run(() =>
      api<{ id: string }>("/api/admin/cms-articles", { method: "POST", body: JSON.stringify(articleToPayload(article)) }),
    );
    if (!created) { setSaving(false); return; }
    const trErr = await saveTranslation(created.id, translation);
    setSaving(false);
    // 反馈随跳转丢失（§25）：把结果带进查询参数，由编辑页读后回显一次再清除。
    if (trErr) {
      router.push(`/admin/articles/${created.id}?translationError=${encodeURIComponent(trErr)}`);
      return;
    }
    router.push(`/admin/articles/${created.id}?created=1`);
  };

  return (
    <div>
      <PageHead title={t.title} intro={t.intro} />
      <Err text={err} />
      {discardDialog}
      <Section title={t.contentTitle}>
        <ArticleForm article={article} setArticle={setArticle} translation={translation} setTranslation={setTranslation} />
        <div className="flex gap-2 px-4 pb-4">
          <Btn disabled={saving} onClick={() => void save()}>{saving ? t.saving : t.saveDraft}</Btn>
          <Btn kind="ghost" onClick={() => guard(() => router.push("/admin/articles"))}>{t.backToList}</Btn>
        </div>
      </Section>
    </div>
  );
}
