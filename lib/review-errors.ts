/**
 * JB8.ai — 评价接口错误码 + 按语言本地化 message（A 组，2026-11-26，A-10）。
 *
 * 用户侧评价接口（POST /api/platform-reviews 及其 [id] 子路由）不再返回
 * 中文错误字符串：统一返回 { ok:false, error:{ code, message } }，
 * message 按请求语言本地化（?locale= → body.locale → Accept-Language → en）。
 * 旧式字符串 error 由 ReviewSection 兼容读取（见 ReviewSection.apiErrorMessage），
 * 新接口一律返回对象形式。
 *
 * lib/reviews.ts 的 validate* 仍返回中文字符串（资讯评论接口与旧测试共用，
 * 不改返回值）；本模块用 validatorCodeFor() 把已知中文串映射为错误码。
 */
import { LOCALES, type Locale } from "./i18n";

export type ReviewErrorCode =
  | "MISSING_SLUG"
  | "INVALID_JSON"
  | "INVALID_RATING"
  | "BODY_TOO_SHORT"
  | "BODY_TOO_LONG"
  | "BODY_HAS_LINK"
  | "LABEL_REQUIRED"
  | "LABEL_TOO_LONG"
  | "DB_UNAVAILABLE"
  | "PLATFORM_NOT_FOUND"
  | "RATE_LIMIT_HOURLY"
  | "RATE_LIMIT_60S"
  | "DUPLICATE_24H"
  | "REVIEW_NOT_FOUND"
  | "REVIEW_NOT_APPROVED"
  | "TOO_MANY_REQUESTS"
  | "ALREADY_HELPFUL"
  | "REPORT_REASON_INVALID"
  | "REPLY_BODY_INVALID"
  | "REPLY_BODY_HAS_LINK"
  | "REPLY_TOO_FREQUENT"
  | "SUBMITTED_NOTE"
  | "UPDATED_NOTE"
  /** 未登录（P1 A-5）：评论须登录，服务端 401 拦截。 */
  | "LOGIN_REQUIRED"
  /** Turnstile 未配置密钥时不校验；已配置时 token 缺失/无效分别拒绝（P1 A-5）。 */
  | "TURNSTILE_REQUIRED"
  | "TURNSTILE_INVALID";

/** 十语言错误文案（人工翻译；ru 行 2026-11-30 俄语轮补，AI 初稿待母语审校；与 docs/i18n-patch-a.json 的前台文案口径一致）。 */
export const REVIEW_ERROR_MESSAGES: Record<Locale, Record<ReviewErrorCode, string>> = {
  "zh-CN": {
    MISSING_SLUG: "缺少 slug 参数",
    INVALID_JSON: "请求体须为 JSON",
    INVALID_RATING: "评分须为 1–5 的整数",
    BODY_TOO_SHORT: "评价内容至少 5 个字符",
    BODY_TOO_LONG: "评价内容不超过 2000 个字符",
    BODY_HAS_LINK: "评价内容不能包含链接",
    LABEL_REQUIRED: "昵称不能为空",
    LABEL_TOO_LONG: "昵称不超过 40 个字符",
    DB_UNAVAILABLE: "数据库未接通，评价暂不可用",
    PLATFORM_NOT_FOUND: "平台不存在或已下架",
    RATE_LIMIT_HOURLY: "提交过于频繁，请 1 小时后再试",
    RATE_LIMIT_60S: "提交过于频繁，请 60 秒后再试",
    DUPLICATE_24H: "24 小时内已提交过相同评价",
    REVIEW_NOT_FOUND: "评价不存在",
    REVIEW_NOT_APPROVED: "评价不存在或尚未通过审核",
    TOO_MANY_REQUESTS: "操作过于频繁，请稍后再试",
    ALREADY_HELPFUL: "已经点过“有用”了",
    REPORT_REASON_INVALID: "举报原因须为 2–500 个字符",
    REPLY_BODY_INVALID: "回复内容须为 1–2000 个字符",
    REPLY_BODY_HAS_LINK: "回复内容不能包含链接",
    REPLY_TOO_FREQUENT: "回复过于频繁，请稍后再试",
    SUBMITTED_NOTE: "评价已提交，待审核通过后展示；综合评分只由审核通过的有效评价计算。",
    UPDATED_NOTE: "评价已更新，待审核通过后展示；综合评分只由审核通过的有效评价计算。",
    LOGIN_REQUIRED: "请先登录再提交评价",
    TURNSTILE_REQUIRED: "请先完成人机验证",
    TURNSTILE_INVALID: "人机验证未通过，请重试",
  },
  "zh-TW": {
    MISSING_SLUG: "缺少 slug 參數",
    INVALID_JSON: "請求體須為 JSON",
    INVALID_RATING: "評分須為 1–5 的整數",
    BODY_TOO_SHORT: "評價內容至少 5 個字元",
    BODY_TOO_LONG: "評價內容不超過 2000 個字元",
    BODY_HAS_LINK: "評價內容不能包含連結",
    LABEL_REQUIRED: "暱稱不能為空",
    LABEL_TOO_LONG: "暱稱不超過 40 個字元",
    DB_UNAVAILABLE: "資料庫未接通，評價暫不可用",
    PLATFORM_NOT_FOUND: "平台不存在或已下架",
    RATE_LIMIT_HOURLY: "提交過於頻繁，請 1 小時後再試",
    RATE_LIMIT_60S: "提交過於頻繁，請 60 秒後再試",
    DUPLICATE_24H: "24 小時內已提交過相同評價",
    REVIEW_NOT_FOUND: "評價不存在",
    REVIEW_NOT_APPROVED: "評價不存在或尚未通過審核",
    TOO_MANY_REQUESTS: "操作過於頻繁，請稍後再試",
    ALREADY_HELPFUL: "已經點過「有用」了",
    REPORT_REASON_INVALID: "舉報原因須為 2–500 個字元",
    REPLY_BODY_INVALID: "回覆內容須為 1–2000 個字元",
    REPLY_BODY_HAS_LINK: "回覆內容不能包含連結",
    REPLY_TOO_FREQUENT: "回覆過於頻繁，請稍後再試",
    SUBMITTED_NOTE: "評價已提交，待審核通過後展示；綜合評分只由審核通過的有效評價計算。",
    UPDATED_NOTE: "評價已更新，待審核通過後展示；綜合評分只由審核通過的有效評價計算。",
    LOGIN_REQUIRED: "請先登入再提交評價",
    TURNSTILE_REQUIRED: "請先完成人機驗證",
    TURNSTILE_INVALID: "人機驗證未通過，請重試",
  },
  en: {
    MISSING_SLUG: "Missing slug parameter",
    INVALID_JSON: "Request body must be JSON",
    INVALID_RATING: "Rating must be an integer from 1 to 5",
    BODY_TOO_SHORT: "Review must be at least 5 characters",
    BODY_TOO_LONG: "Review must be no more than 2000 characters",
    BODY_HAS_LINK: "Reviews cannot contain links",
    LABEL_REQUIRED: "Nickname is required",
    LABEL_TOO_LONG: "Nickname must be no more than 40 characters",
    DB_UNAVAILABLE: "Database unavailable. Reviews are temporarily unavailable.",
    PLATFORM_NOT_FOUND: "Platform not found or unavailable",
    RATE_LIMIT_HOURLY: "Too many submissions. Please try again in 1 hour.",
    RATE_LIMIT_60S: "Too many submissions. Please try again in 60 seconds.",
    DUPLICATE_24H: "You have already submitted the same review within 24 hours.",
    REVIEW_NOT_FOUND: "Review not found",
    REVIEW_NOT_APPROVED: "Review not found or not yet approved",
    TOO_MANY_REQUESTS: "Too many requests. Please try again later.",
    ALREADY_HELPFUL: "You have already marked this as helpful.",
    REPORT_REASON_INVALID: "Report reason must be 2–500 characters.",
    REPLY_BODY_INVALID: "Reply must be 1–2000 characters.",
    REPLY_BODY_HAS_LINK: "Replies cannot contain links.",
    REPLY_TOO_FREQUENT: "Too many replies. Please try again later.",
    SUBMITTED_NOTE: "Review submitted. It will be shown after approval; the overall rating only counts approved reviews.",
    UPDATED_NOTE: "Review updated. It will be shown after approval; the overall rating only counts approved reviews.",
    LOGIN_REQUIRED: "Please sign in before submitting a review",
    TURNSTILE_REQUIRED: "Please complete the human verification first",
    TURNSTILE_INVALID: "Human verification failed. Please try again.",
  },
  ko: {
    MISSING_SLUG: "slug 매개변수가 없습니다",
    INVALID_JSON: "요청 본문은 JSON이어야 합니다",
    INVALID_RATING: "평점은 1–5 사이의 정수여야 합니다",
    BODY_TOO_SHORT: "리뷰는 최소 5자 이상이어야 합니다",
    BODY_TOO_LONG: "리뷰는 2000자를 초과할 수 없습니다",
    BODY_HAS_LINK: "리뷰에는 링크를 포함할 수 없습니다",
    LABEL_REQUIRED: "닉네임을 입력해 주세요",
    LABEL_TOO_LONG: "닉네임은 40자를 초과할 수 없습니다",
    DB_UNAVAILABLE: "데이터베이스에 연결할 수 없습니다. 리뷰를 일시적으로 사용할 수 없습니다.",
    PLATFORM_NOT_FOUND: "플랫폼을 찾을 수 없거나 이용할 수 없습니다",
    RATE_LIMIT_HOURLY: "제출이 너무 잦습니다. 1시간 후에 다시 시도해 주세요.",
    RATE_LIMIT_60S: "제출이 너무 잦습니다. 60초 후에 다시 시도해 주세요.",
    DUPLICATE_24H: "24시간 이내에 동일한 리뷰를 이미 제출했습니다.",
    REVIEW_NOT_FOUND: "리뷰를 찾을 수 없습니다",
    REVIEW_NOT_APPROVED: "리뷰를 찾을 수 없거나 아직 승인되지 않았습니다",
    TOO_MANY_REQUESTS: "요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요.",
    ALREADY_HELPFUL: "이미 “유용함”으로 표시했습니다.",
    REPORT_REASON_INVALID: "신고 사유는 2–500자여야 합니다.",
    REPLY_BODY_INVALID: "답글은 1–2000자여야 합니다.",
    REPLY_BODY_HAS_LINK: "답글에는 링크를 포함할 수 없습니다.",
    REPLY_TOO_FREQUENT: "답글이 너무 잦습니다. 잠시 후 다시 시도해 주세요.",
    SUBMITTED_NOTE: "리뷰가 제출되었습니다. 승인 후 표시되며, 종합 평점은 승인된 리뷰만으로 계산합니다.",
    UPDATED_NOTE: "리뷰가 업데이트되었습니다. 승인 후 표시되며, 종합 평점은 승인된 리뷰만으로 계산합니다.",
    LOGIN_REQUIRED: "리뷰를 제출하려면 먼저 로그인해 주세요",
    TURNSTILE_REQUIRED: "먼저 사람 확인을 완료해 주세요",
    TURNSTILE_INVALID: "사람 확인에 실패했습니다. 다시 시도해 주세요.",
  },
  ja: {
    MISSING_SLUG: "slug パラメータがありません",
    INVALID_JSON: "リクエストボディはJSONである必要があります",
    INVALID_RATING: "評価は1〜5の整数で入力してください",
    BODY_TOO_SHORT: "レビューは5文字以上で入力してください",
    BODY_TOO_LONG: "レビューは2000文字以内で入力してください",
    BODY_HAS_LINK: "レビューにリンクを含めることはできません",
    LABEL_REQUIRED: "ニックネームを入力してください",
    LABEL_TOO_LONG: "ニックネームは40文字以内で入力してください",
    DB_UNAVAILABLE: "データベースに接続できません。レビューは一時的にご利用いただけません。",
    PLATFORM_NOT_FOUND: "プラットフォームが見つからないか、ご利用いただけません",
    RATE_LIMIT_HOURLY: "送信回数が多すぎます。1時間後に再度お試しください。",
    RATE_LIMIT_60S: "送信回数が多すぎます。60秒後に再度お試しください。",
    DUPLICATE_24H: "24時間以内に同じレビューをすでに送信しています。",
    REVIEW_NOT_FOUND: "レビューが見つかりません",
    REVIEW_NOT_APPROVED: "レビューが見つからないか、まだ承認されていません",
    TOO_MANY_REQUESTS: "リクエストが多すぎます。しばらくしてから再度お試しください。",
    ALREADY_HELPFUL: "すでに「役に立った」と評価しています。",
    REPORT_REASON_INVALID: "報告理由は2〜500文字で入力してください。",
    REPLY_BODY_INVALID: "返信は1〜2000文字で入力してください。",
    REPLY_BODY_HAS_LINK: "返信にリンクを含めることはできません。",
    REPLY_TOO_FREQUENT: "返信回数が多すぎます。しばらくしてから再度お試しください。",
    SUBMITTED_NOTE: "レビューを送信しました。承認後に表示されます。総合評価は承認済みのレビューのみで計算します。",
    UPDATED_NOTE: "レビューを更新しました。承認後に表示されます。総合評価は承認済みのレビューのみで計算します。",
    LOGIN_REQUIRED: "レビューを送信するには、まずサインインしてください",
    TURNSTILE_REQUIRED: "まず人間確認を完了してください",
    TURNSTILE_INVALID: "人間確認に失敗しました。もう一度お試しください。",
  },
  ar: {
    MISSING_SLUG: "معلمة slug مفقودة",
    INVALID_JSON: "يجب أن يكون نص الطلب بتنسيق JSON",
    INVALID_RATING: "يجب أن يكون التقييم عددًا صحيحًا من 1 إلى 5",
    BODY_TOO_SHORT: "يجب أن يتكون التقييم من 5 أحرف على الأقل",
    BODY_TOO_LONG: "يجب ألا يتجاوز التقييم 2000 حرف",
    BODY_HAS_LINK: "لا يمكن أن تحتوي التقييمات على روابط",
    LABEL_REQUIRED: "الاسم المستعار مطلوب",
    LABEL_TOO_LONG: "يجب ألا يتجاوز الاسم المستعار 40 حرفًا",
    DB_UNAVAILABLE: "قاعدة البيانات غير متاحة. التقييمات غير متاحة مؤقتًا.",
    PLATFORM_NOT_FOUND: "المنصة غير موجودة أو غير متاحة",
    RATE_LIMIT_HOURLY: "عمليات إرسال كثيرة جدًا. يُرجى المحاولة مرة أخرى بعد ساعة واحدة.",
    RATE_LIMIT_60S: "عمليات إرسال كثيرة جدًا. يُرجى المحاولة مرة أخرى بعد 60 ثانية.",
    DUPLICATE_24H: "لقد أرسلت التقييم نفسه خلال الـ 24 ساعة الماضية.",
    REVIEW_NOT_FOUND: "التقييم غير موجود",
    REVIEW_NOT_APPROVED: "التقييم غير موجود أو لم تتم الموافقة عليه بعد",
    TOO_MANY_REQUESTS: "طلبات كثيرة جدًا. يُرجى المحاولة مرة أخرى لاحقًا.",
    ALREADY_HELPFUL: "لقد وضعت علامة «مفيد» على هذا التقييم من قبل.",
    REPORT_REASON_INVALID: "يجب أن يكون سبب الإبلاغ من 2 إلى 500 حرف.",
    REPLY_BODY_INVALID: "يجب أن يتكون الرد من حرف واحد إلى 2000 حرف.",
    REPLY_BODY_HAS_LINK: "لا يمكن أن تحتوي الردود على روابط.",
    REPLY_TOO_FREQUENT: "ردود كثيرة جدًا. يُرجى المحاولة مرة أخرى لاحقًا.",
    SUBMITTED_NOTE: "تم إرسال التقييم. سيظهر بعد الموافقة؛ ويُحتسب التقييم العام من التقييمات المعتمدة فقط.",
    UPDATED_NOTE: "تم تحديث التقييم. سيظهر بعد الموافقة؛ ويُحتسب التقييم العام من التقييمات المعتمدة فقط.",
    LOGIN_REQUIRED: "يُرجى تسجيل الدخول قبل إرسال التقييم",
    TURNSTILE_REQUIRED: "يُرجى إكمال التحقق البشري أولًا",
    TURNSTILE_INVALID: "فشل التحقق البشري. يُرجى المحاولة مرة أخرى.",
  },
  th: {
    MISSING_SLUG: "ไม่มีพารามิเตอร์ slug",
    INVALID_JSON: "เนื้อหาคำขอต้องเป็น JSON",
    INVALID_RATING: "คะแนนต้องเป็นจำนวนเต็ม 1–5",
    BODY_TOO_SHORT: "รีวิวต้องมีอย่างน้อย 5 ตัวอักษร",
    BODY_TOO_LONG: "รีวิวต้องไม่เกิน 2000 ตัวอักษร",
    BODY_HAS_LINK: "รีวิวไม่สามารถมีลิงก์ได้",
    LABEL_REQUIRED: "กรุณากรอกชื่อเล่น",
    LABEL_TOO_LONG: "ชื่อเล่นต้องไม่เกิน 40 ตัวอักษร",
    DB_UNAVAILABLE: "ไม่สามารถเชื่อมต่อฐานข้อมูลได้ รีวิวใช้งานไม่ได้ชั่วคราว",
    PLATFORM_NOT_FOUND: "ไม่พบแพลตฟอร์มหรือแพลตฟอร์มไม่พร้อมใช้งาน",
    RATE_LIMIT_HOURLY: "ส่งบ่อยเกินไป โปรดลองอีกครั้งใน 1 ชั่วโมง",
    RATE_LIMIT_60S: "ส่งบ่อยเกินไป โปรดลองอีกครั้งใน 60 วินาที",
    DUPLICATE_24H: "คุณได้ส่งรีวิวเดียวกันภายใน 24 ชั่วโมงแล้ว",
    REVIEW_NOT_FOUND: "ไม่พบรีวิว",
    REVIEW_NOT_APPROVED: "ไม่พบรีวิวหรือรีวิวยังไม่ได้รับการอนุมัติ",
    TOO_MANY_REQUESTS: "คำขอถี่เกินไป โปรดลองอีกครั้งภายหลัง",
    ALREADY_HELPFUL: "คุณได้กด “มีประโยชน์” สำหรับรีวิวนี้แล้ว",
    REPORT_REASON_INVALID: "เหตุผลในการรายงานต้องมี 2–500 ตัวอักษร",
    REPLY_BODY_INVALID: "การตอบกลับต้องมี 1–2000 ตัวอักษร",
    REPLY_BODY_HAS_LINK: "การตอบกลับไม่สามารถมีลิงก์ได้",
    REPLY_TOO_FREQUENT: "ตอบกลับถี่เกินไป โปรดลองอีกครั้งภายหลัง",
    SUBMITTED_NOTE: "ส่งรีวิวแล้ว จะแสดงหลังจากได้รับการอนุมัติ คะแนนโดยรวมคำนวณจากรีวิวที่ได้รับการอนุมัติเท่านั้น",
    UPDATED_NOTE: "อัปเดตรีวิวแล้ว จะแสดงหลังจากได้รับการอนุมัติ คะแนนโดยรวมคำนวณจากรีวิวที่ได้รับการอนุมัติเท่านั้น",
    LOGIN_REQUIRED: "กรุณาเข้าสู่ระบบก่อนส่งรีวิว",
    TURNSTILE_REQUIRED: "กรุณาทำการยืนยันว่าเป็นมนุษย์ก่อน",
    TURNSTILE_INVALID: "การยืนยันว่าเป็นมนุษย์ไม่สำเร็จ โปรดลองอีกครั้ง",
  },
  es: {
    MISSING_SLUG: "Falta el parámetro slug",
    INVALID_JSON: "El cuerpo de la solicitud debe ser JSON",
    INVALID_RATING: "La puntuación debe ser un número entero de 1 a 5",
    BODY_TOO_SHORT: "La reseña debe tener al menos 5 caracteres",
    BODY_TOO_LONG: "La reseña no debe superar los 2000 caracteres",
    BODY_HAS_LINK: "Las reseñas no pueden contener enlaces",
    LABEL_REQUIRED: "El apodo es obligatorio",
    LABEL_TOO_LONG: "El apodo no debe superar los 40 caracteres",
    DB_UNAVAILABLE: "Base de datos no disponible. Las reseñas no están disponibles temporalmente.",
    PLATFORM_NOT_FOUND: "Plataforma no encontrada o no disponible",
    RATE_LIMIT_HOURLY: "Demasiados envíos. Inténtalo de nuevo dentro de 1 hora.",
    RATE_LIMIT_60S: "Demasiados envíos. Inténtalo de nuevo dentro de 60 segundos.",
    DUPLICATE_24H: "Ya enviaste la misma reseña en las últimas 24 horas.",
    REVIEW_NOT_FOUND: "Reseña no encontrada",
    REVIEW_NOT_APPROVED: "Reseña no encontrada o aún no aprobada",
    TOO_MANY_REQUESTS: "Demasiadas solicitudes. Inténtalo de nuevo más tarde.",
    ALREADY_HELPFUL: "Ya marcaste esta reseña como útil.",
    REPORT_REASON_INVALID: "El motivo del reporte debe tener entre 2 y 500 caracteres.",
    REPLY_BODY_INVALID: "La respuesta debe tener entre 1 y 2000 caracteres.",
    REPLY_BODY_HAS_LINK: "Las respuestas no pueden contener enlaces.",
    REPLY_TOO_FREQUENT: "Demasiadas respuestas. Inténtalo de nuevo más tarde.",
    SUBMITTED_NOTE: "Reseña enviada. Se mostrará tras su aprobación; la puntuación general solo cuenta las reseñas aprobadas.",
    UPDATED_NOTE: "Reseña actualizada. Se mostrará tras su aprobación; la puntuación general solo cuenta las reseñas aprobadas.",
    LOGIN_REQUIRED: "Inicia sesión antes de enviar una reseña",
    TURNSTILE_REQUIRED: "Completa primero la verificación humana",
    TURNSTILE_INVALID: "La verificación humana falló. Inténtalo de nuevo.",
  },
  fr: {
    MISSING_SLUG: "Paramètre slug manquant",
    INVALID_JSON: "Le corps de la requête doit être au format JSON",
    INVALID_RATING: "La note doit être un entier de 1 à 5",
    BODY_TOO_SHORT: "L'avis doit contenir au moins 5 caractères",
    BODY_TOO_LONG: "L'avis ne doit pas dépasser 2000 caractères",
    BODY_HAS_LINK: "Les avis ne peuvent pas contenir de liens",
    LABEL_REQUIRED: "Le pseudo est obligatoire",
    LABEL_TOO_LONG: "Le pseudo ne doit pas dépasser 40 caractères",
    DB_UNAVAILABLE: "Base de données indisponible. Les avis sont temporairement indisponibles.",
    PLATFORM_NOT_FOUND: "Plateforme introuvable ou indisponible",
    RATE_LIMIT_HOURLY: "Trop d'envois. Veuillez réessayer dans 1 heure.",
    RATE_LIMIT_60S: "Trop d'envois. Veuillez réessayer dans 60 secondes.",
    DUPLICATE_24H: "Vous avez déjà envoyé le même avis au cours des dernières 24 heures.",
    REVIEW_NOT_FOUND: "Avis introuvable",
    REVIEW_NOT_APPROVED: "Avis introuvable ou pas encore approuvé",
    TOO_MANY_REQUESTS: "Trop de requêtes. Veuillez réessayer plus tard.",
    ALREADY_HELPFUL: "Vous avez déjà marqué cet avis comme utile.",
    REPORT_REASON_INVALID: "Le motif du signalement doit contenir entre 2 et 500 caractères.",
    REPLY_BODY_INVALID: "La réponse doit contenir entre 1 et 2000 caractères.",
    REPLY_BODY_HAS_LINK: "Les réponses ne peuvent pas contenir de liens.",
    REPLY_TOO_FREQUENT: "Trop de réponses. Veuillez réessayer plus tard.",
    SUBMITTED_NOTE: "Avis envoyé. Il s'affichera après approbation ; la note globale ne tient compte que des avis approuvés.",
    UPDATED_NOTE: "Avis mis à jour. Il s'affichera après approbation ; la note globale ne tient compte que des avis approuvés.",
    LOGIN_REQUIRED: "Veuillez vous connecter avant d'envoyer un avis",
    TURNSTILE_REQUIRED: "Veuillez d'abord effectuer la vérification humaine",
    TURNSTILE_INVALID: "La vérification humaine a échoué. Veuillez réessayer.",
  },
  ru: {
    MISSING_SLUG: "Отсутствует параметр slug",
    INVALID_JSON: "Тело запроса должно быть в формате JSON",
    INVALID_RATING: "Оценка должна быть целым числом от 1 до 5",
    BODY_TOO_SHORT: "Отзыв должен содержать минимум 5 символов",
    BODY_TOO_LONG: "Отзыв должен содержать не более 2000 символов",
    BODY_HAS_LINK: "Отзывы не могут содержать ссылки",
    LABEL_REQUIRED: "Никнейм обязателен",
    LABEL_TOO_LONG: "Никнейм должен содержать не более 40 символов",
    DB_UNAVAILABLE: "База данных недоступна. Отзывы временно недоступны.",
    PLATFORM_NOT_FOUND: "Платформа не найдена или недоступна",
    RATE_LIMIT_HOURLY: "Слишком много отправок. Попробуйте ещё раз через 1 час.",
    RATE_LIMIT_60S: "Слишком много отправок. Попробуйте ещё раз через 60 секунд.",
    DUPLICATE_24H: "Вы уже отправляли такой же отзыв за последние 24 часа.",
    REVIEW_NOT_FOUND: "Отзыв не найден",
    REVIEW_NOT_APPROVED: "Отзыв не найден или ещё не одобрен",
    TOO_MANY_REQUESTS: "Слишком много запросов. Попробуйте позже.",
    ALREADY_HELPFUL: "Вы уже отметили этот отзыв как полезный.",
    REPORT_REASON_INVALID: "Причина жалобы должна содержать от 2 до 500 символов.",
    REPLY_BODY_INVALID: "Ответ должен содержать от 1 до 2000 символов.",
    REPLY_BODY_HAS_LINK: "Ответы не могут содержать ссылки.",
    REPLY_TOO_FREQUENT: "Слишком много ответов. Попробуйте позже.",
    SUBMITTED_NOTE: "Отзыв отправлен. Он будет показан после одобрения; общая оценка учитывает только одобренные отзывы.",
    UPDATED_NOTE: "Отзыв обновлён. Он будет показан после одобрения; общая оценка учитывает только одобренные отзывы.",
    LOGIN_REQUIRED: "Сначала войдите, чтобы отправить отзыв.",
    TURNSTILE_REQUIRED: "Сначала пройдите проверку «я не робот».",
    TURNSTILE_INVALID: "Проверка «я не робот» не пройдена. Попробуйте ещё раз.",
  },
};

/** 把 lib/reviews.ts 校验器返回的中文串映射为错误码；未知串返回 null。 */
export function validatorCodeFor(message: string | null): ReviewErrorCode | null {
  if (!message) return null;
  if (message === "评分须为 1–5 的整数") return "INVALID_RATING";
  if (message.startsWith("评价内容至少")) return "BODY_TOO_SHORT";
  if (message.startsWith("评价内容不超过")) return "BODY_TOO_LONG";
  if (message === "评价内容不能包含链接") return "BODY_HAS_LINK";
  if (message === "昵称不能为空") return "LABEL_REQUIRED";
  if (message.startsWith("昵称不超过")) return "LABEL_TOO_LONG";
  return null;
}

/**
 * 解析请求语言：?locale= → body.locale → Accept-Language 首选 → en。
 * zh-TW/zh-HK/zh-MO → zh-TW，其余 zh → zh-CN；未知语言 → en。
 */
export function resolveReviewLocale(req: Request, bodyLocale?: unknown): Locale {
  try {
    const q = new URL(req.url).searchParams.get("locale");
    if (q && (LOCALES as readonly string[]).includes(q)) return q as Locale;
  } catch {
    // 忽略 URL 解析失败，走后续分支。
  }
  if (typeof bodyLocale === "string" && (LOCALES as readonly string[]).includes(bodyLocale)) {
    return bodyLocale as Locale;
  }
  const accept = req.headers.get("accept-language") ?? "";
  const first = accept.split(",")[0]?.trim().toLowerCase() ?? "";
  if (first.startsWith("zh-tw") || first.startsWith("zh-hk") || first.startsWith("zh-mo")) return "zh-TW";
  if (first.startsWith("zh")) return "zh-CN";
  const tag = first.split("-")[0];
  if ((LOCALES as readonly string[]).includes(tag)) return tag as Locale;
  if ((LOCALES as readonly string[]).includes(first)) return first as Locale;
  return "en";
}

/** 取某错误码在某语言下的本地化 message（未知语言回退 en）。 */
export function reviewMessage(code: ReviewErrorCode, locale: Locale): string {
  return REVIEW_ERROR_MESSAGES[locale]?.[code] ?? REVIEW_ERROR_MESSAGES.en[code];
}

/** 统一错误体：{ ok:false, error:{ code, message } }。 */
export function reviewErrorBody(code: ReviewErrorCode, locale: Locale): {
  ok: false;
  error: { code: ReviewErrorCode; message: string };
} {
  return { ok: false, error: { code, message: reviewMessage(code, locale) } };
}
