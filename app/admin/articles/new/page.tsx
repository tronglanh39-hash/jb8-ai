"use client";

/** 文章 CMS — 新建文章 /admin/articles/new。先建草稿，再保存首个语言翻译版本。 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, Btn, Err, Ok, useErr } from "../../client";
import { PageHead, Section } from "../../ui";
import ArticleForm, {
  EMPTY_ARTICLE, EMPTY_TRANSLATION, saveTranslation, articleToPayload,
  type ArticleFormValue, type TranslationFormValue,
} from "../ArticleForm";

export default function AdminCmsArticleNewPage() {
  const router = useRouter();
  const { err, setErr, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  const [article, setArticle] = useState<ArticleFormValue>(EMPTY_ARTICLE);
  const [translation, setTranslation] = useState<TranslationFormValue>(EMPTY_TRANSLATION);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    setErr("");
    const created = await run(() =>
      api<{ id: string }>("/api/admin/cms-articles", { method: "POST", body: JSON.stringify(articleToPayload(article)) }),
    );
    if (!created) { setSaving(false); return; }
    const trErr = await saveTranslation(created.id, translation);
    setSaving(false);
    if (trErr) {
      setOkMsg(`文章已创建为草稿，但翻译保存失败：${trErr}。请到编辑页重试。`);
      router.push(`/admin/articles/${created.id}`);
      return;
    }
    setOkMsg("文章已创建为草稿。");
    router.push(`/admin/articles/${created.id}`);
  };

  return (
    <div>
      <PageHead title="新建文章" intro="先建草稿，再走审核流程：草稿 → 待审 → 已排期/已发布。发布前至少一个语言版本须为已发布。" />
      <Err text={err} />
      <Ok text={okMsg} />
      <Section title="文章内容">
        <ArticleForm article={article} setArticle={setArticle} translation={translation} setTranslation={setTranslation} />
        <div className="flex gap-2 px-4 pb-4">
          <Btn disabled={saving} onClick={() => void save()}>{saving ? "保存中…" : "保存为草稿"}</Btn>
          <Btn kind="ghost" onClick={() => router.push("/admin/articles")}>返回列表</Btn>
        </div>
      </Section>
    </div>
  );
}
