/**
 * JB8.ai — 图片上传共享库（A 组，2026-11-28）。
 *
 * 存储：Cloudflare R2（bucket jb8-ai-uploads，wrangler.toml 绑定名 UPLOADS）。
 * 元数据：D1 uploads 表（migration-042）。访问：GET /api/uploads/file/<key>。
 *
 * 安全红线：
 * - 只认文件头魔数，不认扩展名/客户端声明的 MIME。
 * - 文件名随机化，不用用户原始文件名作存储路径（防冲突与路径遍历）。
 * - 不存原始 IP，不引第三方上传脚本，不把任何密钥写进代码；R2 只走
 *   wrangler 绑定，不走 S3 兼容密钥。
 * - 帖子图片 URL 只接受 http(s) 外链或本站 /api/uploads/file/ 路径，
 *   拒绝 javascript:/data:/vbscript: 与协议相对 URL。
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb, newId, type D1Like } from "./d1";

/** R2 binding 的最小接口（只用 put/get/delete/head，便于测试 mock）。 */
export interface R2BucketLike {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string } },
  ): Promise<unknown>;
  get(key: string): Promise<{
    arrayBuffer(): Promise<ArrayBuffer>;
    httpMetadata?: { contentType?: string };
    size: number;
  } | null>;
  delete(key: string): Promise<void>;
  head?(key: string): Promise<{ size: number } | null>;
}

export function getUploadsBucket(): R2BucketLike | null {
  try {
    const ctx = getCloudflareContext();
    const bucket = (ctx.env as unknown as { UPLOADS?: R2BucketLike }).UPLOADS;
    return bucket ?? null;
  } catch {
    return null;
  }
}

/** Logo 替换轮 B 组：品牌 Logo 直传用途（后台品牌管理页每品牌独立上传/替换）。 */
export const UPLOAD_PURPOSES = ["post", "article", "ad", "logo"] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

export function isUploadPurpose(v: unknown): v is UploadPurpose {
  return typeof v === "string" && (UPLOAD_PURPOSES as readonly string[]).includes(v);
}

export const ALLOWED_MIMES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

export interface UploadConfig {
  /** 单文件上限（MB），后台可配，钳制 1–20。 */
  maxFileSizeMB: number;
  /** 允许的 MIME（魔数校验后为准），后台可配，只取白名单交集。 */
  allowedMimes: string[];
  /** 每用户每小时上传上限（防刷，D1 计数），后台可配。 */
  maxUploadsPerHour: number;
  /** 每用户每天上传上限（防刷，D1 计数），后台可配。 */
  maxUploadsPerDay: number;
}

export const DEFAULT_UPLOAD_CONFIG: UploadConfig = {
  maxFileSizeMB: 5,
  allowedMimes: [...ALLOWED_MIMES],
  maxUploadsPerHour: 20,
  maxUploadsPerDay: 100,
};

export const UPLOAD_CONFIG_KEY = "upload_config";

/** 读后台上传配置（system_settings.upload_config JSON）；缺键/损坏/越界时回默认。 */
export async function getUploadConfig(db: D1Like): Promise<UploadConfig> {
  try {
    const row = await db
      .prepare("SELECT value FROM system_settings WHERE key = ?")
      .bind(UPLOAD_CONFIG_KEY)
      .first<{ value: string }>();
    if (!row?.value) return { ...DEFAULT_UPLOAD_CONFIG, allowedMimes: [...ALLOWED_MIMES] };
    const raw = JSON.parse(row.value) as Partial<UploadConfig>;
    const maxFileSizeMB =
      typeof raw.maxFileSizeMB === "number" && Number.isFinite(raw.maxFileSizeMB)
        ? Math.min(20, Math.max(1, Math.floor(raw.maxFileSizeMB)))
        : DEFAULT_UPLOAD_CONFIG.maxFileSizeMB;
    const allowedMimes = Array.isArray(raw.allowedMimes)
      ? raw.allowedMimes.filter((m): m is string => typeof m === "string" && (ALLOWED_MIMES as readonly string[]).includes(m))
      : [...ALLOWED_MIMES];
    const clampInt = (v: unknown, fallback: number, min: number, max: number): number =>
      typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : fallback;
    return {
      maxFileSizeMB,
      allowedMimes: allowedMimes.length > 0 ? allowedMimes : [...ALLOWED_MIMES],
      maxUploadsPerHour: clampInt(raw.maxUploadsPerHour, 20, 1, 1000),
      maxUploadsPerDay: clampInt(raw.maxUploadsPerDay, 100, 1, 10000),
    };
  } catch {
    return { ...DEFAULT_UPLOAD_CONFIG, allowedMimes: [...ALLOWED_MIMES] };
  }
}

/**
 * 文件头魔数 → 真实 MIME；不匹配白名单返回 null。
 * JPEG: FF D8 FF ｜ PNG: 89 50 4E 47 0D 0A 1A 0A ｜
 * GIF: "GIF87a"/"GIF89a" ｜ WebP: "RIFF" + 8 字节后 "WEBP"。
 */
export function detectImageMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return "image/png";
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61
  ) return "image/gif";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "image/webp";
  return null;
}

export function extensionForMime(mime: string): string | null {
  switch (mime) {
    case "image/jpeg": return "jpg";
    case "image/png": return "png";
    case "image/webp": return "webp";
    case "image/gif": return "gif";
    default: return null;
  }
}

export function randomHex(bytes = 16): string {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** 存储 key：uploads/<purpose>/<yyyy>/<mm>/<32 位随机 hex>.<ext>（不用原始文件名）。 */
export function buildUploadKey(purpose: UploadPurpose, mime: string, now = new Date()): string | null {
  const ext = extensionForMime(mime);
  if (!ext) return null;
  const y = String(now.getUTCFullYear());
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `uploads/${purpose}/${y}/${m}/${randomHex()}.${ext}`;
}

/** key 须严格符合 buildUploadKey 的形状（文件读取路由用，防路径遍历）。
 * 另放行地球仪贴图固定键（lane 3b，2026-12-04）：uploads/globe/earth-<5 个
 * 已知名>-4k.(jpg|png)，锚定全串、只认这 5 个文件名，拒绝 .. 越界与
 * 非常规后缀；不放宽成无限制前缀。
 * K5-B（2026-12-04）：同 5 个名再放行 WebP 主用键（day/night 为 jpg|webp，
 * water/clouds/normal 为 png|webp，按既有源格式分档收紧），并放行 5 个
 * 512 预览键 uploads/globe/preview/earth-<5 个已知>-512.webp；其余键形
 * （未知名、非常规尺寸/后缀、.. 越界）一律拒绝。 */
export function isValidUploadKey(key: string): boolean {
  // 可选 .en 后缀：十二月大事记时间线图的英文版与中文版成对上传
  //（同 32 hex，加 .en；见 sync-chart.py 与 lib/featured-covers.ts），
  //其余键形仍严格限定，.. 越界与非白名单后缀一律拒绝。
  if (/^uploads\/(post|article|ad|logo)\/\d{4}\/\d{2}\/[0-9a-f]{32}(\.en)?\.(jpg|png|webp|gif)$/.test(key)) return true;
  if (/^uploads\/globe\/earth-(day|night)-4k\.(jpg|webp)$/.test(key)) return true;
  if (/^uploads\/globe\/earth-(water|clouds|normal)-4k\.(png|webp)$/.test(key)) return true;
  return /^uploads\/globe\/preview\/earth-(day|night|water|clouds|normal)-512\.webp$/.test(key);
}

export function uploadUrlForKey(key: string): string {
  return `/api/uploads/file/${key}`;
}

/**
 * 帖子/文章/广告图片 URL 安全校验：只接受 http(s) 外链、本站上传路径
 * 或同站静态资源窄前缀（/community-posts/，社区帖子配图）。
 * 拒绝 javascript:/data:/vbscript:/协议相对 // 与其他相对路径。
 */
export function isSafeImageUrl(url: string): boolean {
  const v = url.trim();
  if (!v) return false;
  if (/^(javascript|data|vbscript):/i.test(v)) return false;
  if (v.startsWith("//")) return false;
  if (v.startsWith("/api/uploads/file/")) {
    return isValidUploadKey(v.slice("/api/uploads/file/".length));
  }
  // 同站静态资源窄前缀白名单（2026-12-01 走查修复③）：社区帖子配图
  // public/community-posts/ 下的 SVG；只放行该前缀，拒绝 .. 越界。
  if (v.startsWith("/community-posts/") && !v.includes("..")) return true;
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export interface UploadRecord {
  id: string;
  ownerId: string;
  ownerEmail: string;
  ownerKind: string;
  r2Key: string;
  url: string;
  mime: string;
  sizeBytes: number;
  purpose: UploadPurpose;
  originalName: string;
  createdAt: string;
}

export function uploadRowToRecord(row: Record<string, unknown>): UploadRecord {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id ?? ""),
    ownerEmail: String(row.owner_email ?? ""),
    ownerKind: String(row.owner_kind ?? "user"),
    r2Key: String(row.r2_key ?? ""),
    url: String(row.url ?? ""),
    mime: String(row.mime ?? ""),
    sizeBytes: Number(row.size_bytes ?? 0),
    purpose: (isUploadPurpose(row.purpose) ? row.purpose : "post") as UploadPurpose,
    originalName: String(row.original_name ?? ""),
    createdAt: String(row.created_at ?? ""),
  };
}

export async function insertUpload(
  db: D1Like,
  rec: Omit<UploadRecord, "id" | "createdAt" | "url"> & { url?: string },
): Promise<UploadRecord> {
  const id = newId("upl");
  const url = rec.url ?? uploadUrlForKey(rec.r2Key);
  await db
    .prepare(
      "INSERT INTO uploads (id, owner_id, owner_email, owner_kind, r2_key, url, mime, size_bytes, purpose, original_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(id, rec.ownerId, rec.ownerEmail, rec.ownerKind, rec.r2Key, url, rec.mime, rec.sizeBytes, rec.purpose, rec.originalName)
    .run();
  return { ...rec, id, url, createdAt: new Date().toISOString() };
}

export async function getUploadById(db: D1Like, id: string): Promise<UploadRecord | null> {
  const row = await db.prepare("SELECT * FROM uploads WHERE id = ?").bind(id).first<Record<string, unknown>>();
  return row ? uploadRowToRecord(row) : null;
}

export async function deleteUploadRow(db: D1Like, id: string): Promise<number> {
  const r = await db.prepare("DELETE FROM uploads WHERE id = ?").bind(id).run();
  return r.meta?.changes ?? 0;
}

/** 防刷计数：该用户最近 1 小时 / 当日（UTC 日期前缀）的上传数。 */
export async function countRecentUploads(db: D1Like, ownerId: string): Promise<{ hour: number; day: number }> {
  const hourRow = await db
    .prepare("SELECT COUNT(*) AS n FROM uploads WHERE owner_id = ? AND created_at >= datetime('now', '-1 hour')")
    .bind(ownerId)
    .first<{ n: number }>()
    .catch(() => null);
  const dayRow = await db
    .prepare("SELECT COUNT(*) AS n FROM uploads WHERE owner_id = ? AND substr(created_at, 1, 10) = substr(datetime('now'), 1, 10)")
    .bind(ownerId)
    .first<{ n: number }>()
    .catch(() => null);
  return { hour: hourRow?.n ?? 0, day: dayRow?.n ?? 0 };
}

export interface StorageUsage {
  totalBytes: number;
  totalCount: number;
  byPurpose: Array<{ purpose: string; bytes: number; count: number }>;
}

export async function getStorageUsage(db: D1Like): Promise<StorageUsage> {
  const total = await db
    .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(size_bytes), 0) AS bytes FROM uploads")
    .first<{ n: number; bytes: number }>()
    .catch(() => null);
  const rows = await db
    .prepare("SELECT purpose, COUNT(*) AS n, COALESCE(SUM(size_bytes), 0) AS bytes FROM uploads GROUP BY purpose")
    .all<{ purpose: string; n: number; bytes: number }>()
    .catch(() => ({ results: [] as Array<{ purpose: string; n: number; bytes: number }> }));
  return {
    totalBytes: Number(total?.bytes ?? 0),
    totalCount: Number(total?.n ?? 0),
    byPurpose: rows.results.map((r) => ({ purpose: String(r.purpose), bytes: Number(r.bytes ?? 0), count: Number(r.n ?? 0) })),
  };
}

/** 校验一次上传：大小 → 魔数 → 白名单；返回错误码或通过的 mime。 */
export function validateUploadBytes(
  bytes: Uint8Array,
  config: UploadConfig,
): { ok: true; mime: string } | { ok: false; code: string; message: string } {
  if (bytes.length === 0) return { ok: false, code: "VALIDATION", message: "文件为空" };
  if (bytes.length > config.maxFileSizeMB * 1024 * 1024) {
    return { ok: false, code: "FILE_TOO_LARGE", message: `文件超过 ${config.maxFileSizeMB}MB 上限` };
  }
  const mime = detectImageMime(bytes);
  if (!mime) return { ok: false, code: "INVALID_FILE_TYPE", message: "文件不是受支持的图片（仅 JPEG/PNG/WebP/GIF）" };
  if (!config.allowedMimes.includes(mime)) {
    return { ok: false, code: "INVALID_FILE_TYPE", message: "该图片类型未被允许" };
  }
  return { ok: true, mime };
}

/** 供路由层复用：当前进程是否有 D1（无则调用方报 503）。 */
export function getUploadsDb(): D1Like | null {
  return getDb();
}
