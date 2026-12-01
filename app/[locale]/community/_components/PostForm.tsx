"use client";

/**
 * 发帖表单（客户端）：标题、正文、分类、标签、图片 URL（可选）。
 * 图片链接粘贴后即时显示缩略图预览（加载失败标红提示、可逐张移除），
 * 提交到 POST /api/community/posts；先审后发或含屏蔽词时提示待审。
 * 本地直传（A 组）：ImageUploader 经 POST /api/uploads 上传到 R2，
 * 成功后地址追加进图片列表，与贴链接方式共存；张数上限按发帖人等级
 * 由服务端校验并返回提示。
 * 文案全部走字典 community 组（P1 L-1，不再写死中英文三元）。
 */
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import ImageUploader from "@/components/ImageUploader";
import {
  DEFAULT_COMMUNITY_LABELS_EN,
  communityErrorMessage,
  type CommunityLabels,
} from "./errorText";

const CATEGORIES = [
  { slug: "daily", zh: "日常生活", en: "Daily", ru: "Повседневная жизнь" },
  { slug: "bazaar", zh: "自由集市", en: "Bazaar", ru: "Базар" },
  { slug: "deals", zh: "羊毛分享", en: "Deals & Savings", ru: "Скидки и акции" },
] as const;

export default function PostForm({
  locale,
  postPlaceholder,
  labels,
  categories,
}: {
  locale: string;
  postPlaceholder?: string;
  /** 服务端父级从字典 community 组取词后传入；未传时用英文兜底。 */
  labels?: Partial<CommunityLabels>;
  /** 发帖表单分类（服务端按后台 community_categories 表传入；未传时回退内置常量）。 */
  categories?: readonly { slug: string; zh: string; en: string; ru?: string }[];
}) {
  const localeIsRu = locale === "ru";
  const en = locale === "en";
  const L = { ...DEFAULT_COMMUNITY_LABELS_EN, ...labels };
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const postCategories = categories && categories.length > 0 ? categories : CATEGORIES;
  const [category, setCategory] = useState(postCategories[0]?.slug ?? "daily");
  const [tags, setTags] = useState("");
  const [images, setImages] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  // 图片列表：由链接文本派生；预览/加载失败标记/移除由 ImageUploader 负责。
  const imageList = useMemo(
    () => images.split(/\s+/).map((t) => t.trim()).filter(Boolean),
    [images],
  );

  const submit = async () => {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/community/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          body,
          category,
          locale,
          tags: tags.split(/[,，\s]+/).map((t) => t.trim()).filter(Boolean),
          images: images.split(/\s+/).map((t) => t.trim()).filter(Boolean),
        }),
      });
      const data = (await r.json()) as { ok: boolean; data?: { post?: { id: string; status: string }; pointsAwarded?: number }; error?: { code?: string; message: string } };
      if (!data.ok) {
        // API 的中文 message 不原样显示，按错误码取双语文案（D-02）。
        setMsg(data.error ? communityErrorMessage(data.error, L) : L.publishFailed);
        return;
      }
      const post = data.data?.post;
      if (post?.status === "pending") {
        setMsg(L.formSubmittedPending);
        router.push(`/${locale}/community/mine?type=posts`);
      } else if (post) {
        router.push(`/${locale}/community/${post.id}`);
      }
    } catch {
      setMsg(L.publishFailedRetry);
    } finally {
      setBusy(false);
    }
  };

  const input = "w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 focus:border-[#7cc4ff]/60 focus:outline-none";
  return (
    <div className="card flex flex-col gap-4">
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-300" htmlFor="post-title">{L.formTitle}</label>
        <input id="post-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={input} placeholder={L.formTitlePh} />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-300" htmlFor="post-category">{L.formCategory}</label>
        <select id="post-category" value={category} onChange={(e) => setCategory(e.target.value)} className={input}>
          {postCategories.map((c) => (
            <option key={c.slug} value={c.slug}>{localeIsRu ? (c.ru || c.en) : en ? c.en : c.zh}</option>
          ))}
        </select>
        <p className="mt-1 text-xs text-slate-500">{L.homeNotPostable}</p>
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-300" htmlFor="post-body">{L.formBody}</label>
        <textarea id="post-body" value={body} onChange={(e) => setBody(e.target.value)} rows={10} maxLength={10000} className={input} placeholder={postPlaceholder ?? L.postBodyPh} />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-300" htmlFor="post-tags">{L.formTags}</label>
        <input id="post-tags" value={tags} onChange={(e) => setTags(e.target.value)} className={input} placeholder={L.tagsPlaceholder} />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-300" htmlFor="post-images">{L.formImages}</label>
        <textarea id="post-images" value={images} onChange={(e) => setImages(e.target.value)} rows={3} className={input} placeholder="https://…" />
        <p className="mt-1 text-xs text-slate-500">
          {L.imageTip}
        </p>
        <div className="mt-2">
          <ImageUploader
            purpose="post"
            value={imageList}
            onChange={(next) => setImages(next.join("\n"))}
            labels={{
              uploadLocal: L.uploadLocal, uploading: L.uploading, uploadFailed: L.uploadFailed,
              uploadRetry: L.uploadRetry, uploadTooLarge: L.uploadTooLarge,
              uploadInvalidType: L.uploadInvalidType, uploadRemove: L.uploadRemove, uploadLimit: L.uploadLimit,
              imageLoadFailed: L.imageLoadFailed,
            }}
          />
        </div>
      </div>
      <div>
        <button type="button" disabled={busy || !title.trim() || !body.trim()} onClick={submit} className="min-h-11 w-full rounded-lg bg-[#6A4FE0] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff] sm:w-auto">
          {L.formPublish}
        </button>
        {msg && <p className="mt-2 text-sm text-slate-300">{msg}</p>}
      </div>
    </div>
  );
}
