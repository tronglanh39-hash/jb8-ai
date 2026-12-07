"use client";

/**
 * 通用图片本地上传组件（A 组，2026-11-28）。
 * 选文件 → POST /api/uploads（multipart，XMLHttpRequest 以显示上传进度）
 * → 成功后把 /api/uploads/file/… 地址交给父级；失败可重试；移除已传图时
 * 同时调 DELETE /api/uploads/{id} 清 R2 与 D1 记录。
 * 贴链接方式由父级保留，本组件只负责本地文件直传；手机 H5 同样可用
 * （input[type=file] + accept="image/*"，不依赖第三方脚本）。
 */
import { useRef, useState } from "react";
import type { UploadPurpose } from "@/lib/uploads";

export interface UploadLabels {
  uploadLocal: string;
  uploading: string;
  uploadFailed: string;
  uploadRetry: string;
  uploadTooLarge: string;
  uploadInvalidType: string;
  uploadRemove: string;
  uploadLimit: string;
  imageLoadFailed: string;
}

export const DEFAULT_UPLOAD_LABELS_EN: UploadLabels = {
  uploadLocal: "Upload from device",
  uploading: "Uploading…",
  uploadFailed: "Upload failed",
  uploadRetry: "Retry",
  uploadTooLarge: "File exceeds the size limit",
  uploadInvalidType: "Only JPEG/PNG/WebP/GIF images are supported",
  uploadRemove: "Remove image",
  uploadLimit: "Up to {max} images",
  imageLoadFailed: "Failed to load",
};

export const DEFAULT_UPLOAD_LABELS_ZH: UploadLabels = {
  uploadLocal: "本地上传",
  uploading: "正在上传…",
  uploadFailed: "上传失败",
  uploadRetry: "重试",
  uploadTooLarge: "文件超过大小上限",
  uploadInvalidType: "仅支持 JPEG/PNG/WebP/GIF 图片",
  uploadRemove: "移除图片",
  uploadLimit: "最多 {max} 张",
  imageLoadFailed: "无法加载",
};

const CLIENT_ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const CLIENT_MAX_BYTES = 20 * 1024 * 1024; // 客户端先拦 20MB 以上的明显超限文件；服务端以后台配置为准

interface PendingFile {
  name: string;
  progress: number;
  error: string;
  file: File;
}

export default function ImageUploader({
  purpose,
  value,
  onChange,
  labels,
  maxFiles,
  disabled,
}: {
  purpose: UploadPurpose;
  /** 已选图片地址（含外链与已上传）；上传成功后追加本站地址。 */
  value: string[];
  onChange: (next: string[]) => void;
  labels?: Partial<UploadLabels>;
  /** 本组件内再允许上传几张（undefined = 不限，由父级/服务端等级控制）。 */
  maxFiles?: number;
  disabled?: boolean;
}) {
  const L = { ...DEFAULT_UPLOAD_LABELS_EN, ...labels };
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [idByUrl, setIdByUrl] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());

  const uploadOne = (file: File) => {
    if (!CLIENT_ALLOWED.includes(file.type)) {
      setPending((p) => [...p, { name: file.name, progress: 0, error: L.uploadInvalidType, file }]);
      return;
    }
    if (file.size > CLIENT_MAX_BYTES) {
      setPending((p) => [...p, { name: file.name, progress: 0, error: L.uploadTooLarge, file }]);
      return;
    }
    setError("");
    setPending((p) => [...p.filter((x) => x.name !== file.name), { name: file.name, progress: 0, error: "", file }]);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("purpose", purpose);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const pct = Math.round((e.loaded / e.total) * 100);
      setPending((p) => p.map((x) => (x.name === file.name ? { ...x, progress: pct } : x)));
    };
    xhr.onload = () => {
      let data: { ok?: boolean; data?: { upload?: { id: string; url: string } }; error?: { code?: string; message?: string } } = {};
      try {
        data = JSON.parse(xhr.responseText) as typeof data;
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.ok && data.data?.upload) {
        const up = data.data.upload;
        setIdByUrl((m) => ({ ...m, [up.url]: up.id }));
        setPending((p) => p.filter((x) => x.name !== file.name));
        onChange([...value, up.url]);
      } else {
        const msg =
          data.error?.code === "FILE_TOO_LARGE"
            ? L.uploadTooLarge
            : data.error?.code === "INVALID_FILE_TYPE"
              ? L.uploadInvalidType
              : data.error?.code === "UNAUTHENTICATED"
                ? L.uploadFailed
                : `${L.uploadFailed}${xhr.status ? `（${xhr.status}）` : ""}`;
        setPending((p) => p.map((x) => (x.name === file.name ? { ...x, error: msg } : x)));
      }
    };
    xhr.onerror = () => {
      setPending((p) => p.map((x) => (x.name === file.name ? { ...x, error: L.uploadFailed } : x)));
    };
    xhr.send(fd);
  };

  const onFiles = (files: FileList | null) => {
    if (!files) return;
    const list = [...files];
    const room = maxFiles === undefined ? list.length : Math.max(0, maxFiles - value.length);
    if (room <= 0) {
      setError(L.uploadLimit.replace("{max}", String(maxFiles)));
      return;
    }
    list.slice(0, room).forEach(uploadOne);
    if (inputRef.current) inputRef.current.value = "";
  };

  const retry = (item: PendingFile) => {
    setPending((p) => p.filter((x) => x.name !== item.name));
    uploadOne(item.file);
  };

  const remove = async (url: string) => {
    const id = idByUrl[url];
    if (id) {
      try {
        await fetch(`/api/uploads/${encodeURIComponent(id)}`, { method: "DELETE" });
      } catch {
        // 删除接口失败也不阻塞移除展示；孤儿记录由后台用量页可见、可再删。
      }
      setIdByUrl((m) => {
        const next = { ...m };
        delete next[url];
        return next;
      });
    }
    onChange(value.filter((u) => u !== url));
  };

  const uploadingCount = pending.filter((p) => !p.error).length;
  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        className="hidden"
        disabled={disabled}
        onChange={(e) => onFiles(e.target.files)}
      />
      <button
        type="button"
        disabled={disabled || uploadingCount > 0}
        onClick={() => inputRef.current?.click()}
        className="min-h-11 rounded-lg border border-white/15 bg-white/[0.04] px-4 text-sm text-white hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff] disabled:opacity-50"
      >
        {L.uploadLocal}
      </button>
      {maxFiles !== undefined && (
        <span className="ml-2 text-xs text-slate-400">{L.uploadLimit.replace("{max}", String(maxFiles))}</span>
      )}
      {error && <p className="mt-1 text-xs text-red-300">{error}</p>}
      {pending.length > 0 && (
        <ul className="mt-2 space-y-1">
          {pending.map((p) => (
            <li key={p.name} className="flex items-center gap-2 text-xs text-slate-300">
              <span className="max-w-48 truncate">{p.name}</span>
              {p.error ? (
                <>
                  <span className="text-red-300">{p.error}</span>
                  <button type="button" onClick={() => retry(p)} className="rounded border border-white/15 px-2 py-0.5 text-slate-100 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#7cc4ff]">
                    {L.uploadRetry}
                  </button>
                </>
              ) : (
                <span className="text-slate-400">
                  {L.uploading} {p.progress}%
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {value.length > 0 && (
        <div className="mt-2 grid grid-cols-3 gap-2">
          {value.map((src) => (
            <div key={src} className="relative">
              {/* 用户图片（外链或本站上传），无法用 next/image 优化，沿用 img。 */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt=""
                loading="lazy"
                onError={() => setFailed((prev) => (prev.has(src) ? prev : new Set(prev).add(src)))}
                onLoad={() => setFailed((prev) => {
                  if (!prev.has(src)) return prev;
                  const next = new Set(prev);
                  next.delete(src);
                  return next;
                })}
                className={`aspect-[4/3] w-full rounded-lg bg-slate-900 object-cover ${failed.has(src) ? "opacity-40 ring-2 ring-red-500/70" : ""}`}
              />
              {failed.has(src) && (
                <span className="absolute inset-x-1 bottom-1 rounded bg-black/70 px-1 py-0.5 text-center text-[10px] text-red-300">
                  {L.imageLoadFailed}
                </span>
              )}
              <button
                type="button"
                aria-label={`${L.uploadRemove} ${src}`}
                onClick={() => void remove(src)}
                className="absolute right-1 top-1 flex min-h-8 min-w-8 items-center justify-center rounded-full bg-black/60 px-1.5 py-0.5 text-xs text-white hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-[#7cc4ff]"
              >
                {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
