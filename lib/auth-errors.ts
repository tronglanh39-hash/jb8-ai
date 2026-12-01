/**
 * JB8.ai — 邮箱登录 / 注册 API 的错误码与本地化 message（B 组，B-04）。
 *
 * 背景：`lib/user-auth.ts` 的 registerUser / loginUser / changePassword
 * 返回 `{ error: "<中文>" }`，路由曾把中文原样放进 `error.message`，
 * 再由 `account/client.tsx` 原样展示给全部语言用户（审计 B-04）。
 * 本模块是路由层的翻译表：
 * - 每个错误一个稳定错误码（`error.code`），客户端按码取本地化文案；
 * - `error.message` 按请求 `Accept-Language` 本地化（`detectLocaleFromAcceptLanguage`），
 *   直接调 API 的调用方也能拿到对应语言的文案；
 * - `LEGACY_MESSAGE_TO_CODE` 把 user-auth.ts 的旧中文错误串映射到码。
 *   user-auth.ts 已由 F 组（2026-11-26）改为直接返回错误码，本映射表
 *   不再被路由使用；保留只因 tests/i18n-b-account-legal.test.ts
 *   锁定其映射关系（历史兼容），不要新增键。
 * 文案与 `docs/i18n-patch-b.json` 的客户端 labels.errors 保持同值；
 * 改文案时两处同步，`tests/i18n-b-account-legal.test.ts` 会断言一致。
 */
import { detectLocaleFromAcceptLanguage, type Locale } from "./i18n";

export type AuthErrorCode =
  | "DB_UNAVAILABLE"
  | "UNAUTHENTICATED"
  | "VALIDATION"
  | "INVALID_EMAIL"
  | "WEAK_PASSWORD"
  | "INVALID_DISPLAY_NAME"
  | "IP_BANNED_LOGIN"
  | "IP_BANNED_REGISTER"
  | "EMAIL_TAKEN"
  | "WRITE_FAILED"
  | "INVALID_CREDENTIALS"
  | "RATE_LIMITED"
  | "ACCOUNT_BANNED"
  | "MISSING_CREDENTIALS"
  | "MISSING_PASSWORDS"
  | "WRONG_CURRENT_PASSWORD"
  | "USER_NOT_FOUND"
  | "MISSING_SESSION_ID"
  | "CANNOT_REVOKE_CURRENT"
  | "NOT_FOUND"
  | "INVALID_AVATAR_URL"
  | "BIO_TOO_LONG"
  | "NOTHING_TO_UPDATE"
  | "OAUTH_UNAVAILABLE";

export const AUTH_ERROR_CODES: AuthErrorCode[] = [
  "DB_UNAVAILABLE",
  "UNAUTHENTICATED",
  "VALIDATION",
  "INVALID_EMAIL",
  "WEAK_PASSWORD",
  "INVALID_DISPLAY_NAME",
  "IP_BANNED_LOGIN",
  "IP_BANNED_REGISTER",
  "EMAIL_TAKEN",
  "WRITE_FAILED",
  "INVALID_CREDENTIALS",
  "RATE_LIMITED",
  "ACCOUNT_BANNED",
  "MISSING_CREDENTIALS",
  "MISSING_PASSWORDS",
  "WRONG_CURRENT_PASSWORD",
  "USER_NOT_FOUND",
  "MISSING_SESSION_ID",
  "CANNOT_REVOKE_CURRENT",
  "NOT_FOUND",
  "INVALID_AVATAR_URL",
  "BIO_TOO_LONG",
  "NOTHING_TO_UPDATE",
  "OAUTH_UNAVAILABLE",
];

export const AUTH_ERROR_MESSAGES: Record<AuthErrorCode, Record<Locale, string>> = {
  DB_UNAVAILABLE: {
    "zh-CN": "数据库未接通，请稍后重试。",
    "zh-TW": "資料庫未接通，請稍後再試。",
    en: "Database unavailable. Please try again later.",
    ko: "데이터베이스에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.",
    ja: "データベースに接続できません。しばらくしてからもう一度お試しください。",
    ar: "قاعدة البيانات غير متاحة. يرجى المحاولة مرة أخرى لاحقًا.",
    th: "ไม่สามารถเชื่อมต่อฐานข้อมูลได้ โปรดลองอีกครั้งในภายหลัง",
    es: "La base de datos no está disponible. Inténtalo de nuevo más tarde.",
    fr: "Base de données indisponible. Veuillez réessayer plus tard.",
    ru: "База данных недоступна. Попробуйте позже.",
  },
  UNAUTHENTICATED: {
    "zh-CN": "未登录，请先登录。",
    "zh-TW": "未登入，請先登入。",
    en: "You are not signed in. Please sign in first.",
    ko: "로그인되어 있지 않습니다. 먼저 로그인해 주세요.",
    ja: "ログインしていません。まずログインしてください。",
    ar: "لم تقم بتسجيل الدخول. يرجى تسجيل الدخول أولاً.",
    th: "คุณยังไม่ได้เข้าสู่ระบบ โปรดเข้าสู่ระบบก่อน",
    es: "No has iniciado sesión. Inicia sesión primero.",
    fr: "Vous n'êtes pas connecté. Veuillez vous connecter d'abord.",
    ru: "Вы не вошли в систему. Сначала войдите.",
  },
  VALIDATION: {
    "zh-CN": "请求有误，请检查后重试。",
    "zh-TW": "請求有誤，請檢查後再試。",
    en: "Invalid request. Please check and try again.",
    ko: "요청이 올바르지 않습니다. 확인 후 다시 시도해 주세요.",
    ja: "リクエストが正しくありません。確認してからもう一度お試しください。",
    ar: "الطلب غير صالح. يرجى التحقق والمحاولة مرة أخرى.",
    th: "คำขอไม่ถูกต้อง โปรดตรวจสอบแล้วลองอีกครั้ง",
    es: "Solicitud no válida. Revísala e inténtalo de nuevo.",
    fr: "Requête invalide. Veuillez vérifier et réessayer.",
    ru: "Некорректный запрос. Проверьте данные и попробуйте ещё раз.",
  },
  INVALID_EMAIL: {
    "zh-CN": "邮箱格式不正确。",
    "zh-TW": "電子郵件格式不正確。",
    en: "The email address format is invalid.",
    ko: "이메일 주소 형식이 올바르지 않습니다.",
    ja: "メールアドレスの形式が正しくありません。",
    ar: "صيغة البريد الإلكتروني غير صحيحة.",
    th: "รูปแบบอีเมลไม่ถูกต้อง",
    es: "El formato del correo electrónico no es válido.",
    fr: "Le format de l'adresse e-mail n'est pas valide.",
    ru: "Неверный формат адреса электронной почты.",
  },
  WEAK_PASSWORD: {
    "zh-CN": "密码至少 8 位，且包含字母与数字。",
    "zh-TW": "密碼至少 8 位，且包含字母與數字。",
    en: "Password must be at least 8 characters and contain both letters and numbers.",
    ko: "비밀번호는 8자 이상이며 문자와 숫자를 모두 포함해야 합니다.",
    ja: "パスワードは8文字以上で、英字と数字の両方を含める必要があります。",
    ar: "يجب أن تتكون كلمة المرور من 8 أحرف على الأقل وتحتوي على أحرف وأرقام.",
    th: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร และประกอบด้วยตัวอักษรและตัวเลข",
    es: "La contraseña debe tener al menos 8 caracteres e incluir letras y números.",
    fr: "Le mot de passe doit contenir au moins 8 caractères, avec des lettres et des chiffres.",
    ru: "Пароль должен содержать минимум 8 символов, включая буквы и цифры.",
  },
  INVALID_DISPLAY_NAME: {
    "zh-CN": "昵称须为 1–30 个字符。",
    "zh-TW": "暱稱須為 1–30 個字元。",
    en: "Nickname must be 1–30 characters.",
    ko: "닉네임은 1–30자여야 합니다.",
    ja: "ニックネームは1〜30文字で入力してください。",
    ar: "يجب أن يتكون الاسم المستعار من 1 إلى 30 حرفًا.",
    th: "ชื่อเล่นต้องมีความยาว 1–30 ตัวอักษร",
    es: "El apodo debe tener entre 1 y 30 caracteres.",
    fr: "Le pseudo doit contenir de 1 à 30 caractères.",
    ru: "Никнейм должен содержать от 1 до 30 символов.",
  },
  IP_BANNED_LOGIN: {
    "zh-CN": "当前网络已被限制登录。",
    "zh-TW": "目前網路已被限制登入。",
    en: "Sign-in from the current network is restricted.",
    ko: "현재 네트워크에서는 로그인이 제한되어 있습니다.",
    ja: "現在のネットワークからのログインは制限されています。",
    ar: "تم تقييد تسجيل الدخول من الشبكة الحالية.",
    th: "การเข้าสู่ระบบจากเครือข่ายปัจจุบันถูกจำกัด",
    es: "El inicio de sesión desde la red actual está restringido.",
    fr: "La connexion depuis le réseau actuel est restreinte.",
    ru: "Вход с текущей сети ограничен.",
  },
  IP_BANNED_REGISTER: {
    "zh-CN": "当前网络已被限制注册。",
    "zh-TW": "目前網路已被限制註冊。",
    en: "Registration from the current network is restricted.",
    ko: "현재 네트워크에서는 가입이 제한되어 있습니다.",
    ja: "現在のネットワークからの登録は制限されています。",
    ar: "تم تقييد التسجيل من الشبكة الحالية.",
    th: "การลงทะเบียนจากเครือข่ายปัจจุบันถูกจำกัด",
    es: "El registro desde la red actual está restringido.",
    fr: "L'inscription depuis le réseau actuel est restreinte.",
    ru: "Регистрация с текущей сети ограничена.",
  },
  EMAIL_TAKEN: {
    "zh-CN": "该邮箱已被注册。",
    "zh-TW": "該電子郵件已被註冊。",
    en: "This email address is already registered.",
    ko: "이 이메일 주소는 이미 가입되어 있습니다.",
    ja: "このメールアドレスは既に登録されています。",
    ar: "هذا البريد الإلكتروني مسجل بالفعل.",
    th: "อีเมลนี้ได้ลงทะเบียนไว้แล้ว",
    es: "Este correo electrónico ya está registrado.",
    fr: "Cette adresse e-mail est déjà enregistrée.",
    ru: "Этот адрес электронной почты уже зарегистрирован.",
  },
  WRITE_FAILED: {
    "zh-CN": "注册写入后读取失败，请重试。",
    "zh-TW": "註冊寫入後讀取失敗，請再試一次。",
    en: "Registration failed while saving. Please try again.",
    ko: "가입 정보를 저장하는 중 오류가 발생했습니다. 다시 시도해 주세요.",
    ja: "登録情報の保存中にエラーが発生しました。もう一度お試しください。",
    ar: "تعذر حفظ بيانات التسجيل. يرجى المحاولة مرة أخرى.",
    th: "ไม่สามารถบันทึกข้อมูลการลงทะเบียนได้ โปรดลองอีกครั้ง",
    es: "No se pudo guardar el registro. Inténtalo de nuevo.",
    fr: "Échec de l'enregistrement. Veuillez réessayer.",
    ru: "Не удалось сохранить данные регистрации. Попробуйте ещё раз.",
  },
  INVALID_CREDENTIALS: {
    "zh-CN": "账号或密码错误。",
    "zh-TW": "帳號或密碼錯誤。",
    en: "Incorrect email or password.",
    ko: "이메일 또는 비밀번호가 올바르지 않습니다.",
    ja: "メールアドレスまたはパスワードが正しくありません。",
    ar: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    th: "อีเมลหรือรหัสผ่านไม่ถูกต้อง",
    es: "Correo electrónico o contraseña incorrectos.",
    fr: "E-mail ou mot de passe incorrect.",
    ru: "Неверная электронная почта или пароль.",
  },
  RATE_LIMITED: {
    "zh-CN": "登录失败次数过多，请 10 分钟后再试。",
    "zh-TW": "登入失敗次數過多，請 10 分鐘後再試。",
    en: "Too many failed sign-in attempts. Please try again in 10 minutes.",
    ko: "로그인 실패 횟수가 너무 많습니다. 10분 후에 다시 시도해 주세요.",
    ja: "ログイン失敗回数が多すぎます。10分後にもう一度お試しください。",
    ar: "عدد كبير جدًا من محاولات تسجيل الدخول الفاشلة. يرجى المحاولة مرة أخرى بعد 10 دقائق.",
    th: "พยายามเข้าสู่ระบบล้มเหลวหลายครั้งเกินไป โปรดลองอีกครั้งใน 10 นาที",
    es: "Demasiados intentos fallidos de inicio de sesión. Inténtalo de nuevo en 10 minutos.",
    fr: "Trop de tentatives de connexion échouées. Veuillez réessayer dans 10 minutes.",
    ru: "Слишком много неудачных попыток входа. Попробуйте ещё раз через 10 минут.",
  },
  ACCOUNT_BANNED: {
    "zh-CN": "账号已被封禁，请联系管理员。",
    "zh-TW": "帳號已被停用，請聯絡管理員。",
    en: "This account has been banned. Please contact the administrator.",
    ko: "이 계정은 정지되었습니다. 관리자에게 문의해 주세요.",
    ja: "このアカウントは停止されています。管理者にお問い合わせください。",
    ar: "تم حظر هذا الحساب. يرجى الاتصال بالمسؤول.",
    th: "บัญชีนี้ถูกระงับ โปรดติดต่อผู้ดูแลระบบ",
    es: "Esta cuenta ha sido suspendida. Ponte en contacto con el administrador.",
    fr: "Ce compte a été suspendu. Veuillez contacter l'administrateur.",
    ru: "Эта учётная запись заблокирована. Обратитесь к администратору.",
  },
  MISSING_CREDENTIALS: {
    "zh-CN": "邮箱与密码均为必填。",
    "zh-TW": "電子郵件與密碼皆為必填。",
    en: "Email and password are both required.",
    ko: "이메일과 비밀번호를 모두 입력해 주세요.",
    ja: "メールアドレスとパスワードの両方が必要です。",
    ar: "البريد الإلكتروني وكلمة المرور مطلوبان.",
    th: "ต้องกรอกทั้งอีเมลและรหัสผ่าน",
    es: "El correo electrónico y la contraseña son obligatorios.",
    fr: "L'e-mail et le mot de passe sont obligatoires.",
    ru: "Электронная почта и пароль обязательны.",
  },
  MISSING_PASSWORDS: {
    "zh-CN": "当前密码与新密码均为必填。",
    "zh-TW": "目前密碼與新密碼皆為必填。",
    en: "Current password and new password are both required.",
    ko: "현재 비밀번호와 새 비밀번호를 모두 입력해 주세요.",
    ja: "現在のパスワードと新しいパスワードの両方が必要です。",
    ar: "كلمة المرور الحالية وكلمة المرور الجديدة مطلوبتان.",
    th: "ต้องกรอกทั้งรหัสผ่านปัจจุบันและรหัสผ่านใหม่",
    es: "La contraseña actual y la nueva son obligatorias.",
    fr: "Le mot de passe actuel et le nouveau sont obligatoires.",
    ru: "Текущий и новый пароли обязательны.",
  },
  WRONG_CURRENT_PASSWORD: {
    "zh-CN": "当前密码不正确。",
    "zh-TW": "目前密碼不正確。",
    en: "The current password is incorrect.",
    ko: "현재 비밀번호가 올바르지 않습니다.",
    ja: "現在のパスワードが正しくありません。",
    ar: "كلمة المرور الحالية غير صحيحة.",
    th: "รหัสผ่านปัจจุบันไม่ถูกต้อง",
    es: "La contraseña actual no es correcta.",
    fr: "Le mot de passe actuel est incorrect.",
    ru: "Текущий пароль неверен.",
  },
  USER_NOT_FOUND: {
    "zh-CN": "用户不存在。",
    "zh-TW": "使用者不存在。",
    en: "User not found.",
    ko: "사용자를 찾을 수 없습니다.",
    ja: "ユーザーが見つかりません。",
    ar: "المستخدم غير موجود.",
    th: "ไม่พบผู้ใช้",
    es: "Usuario no encontrado.",
    fr: "Utilisateur introuvable.",
    ru: "Пользователь не найден.",
  },
  MISSING_SESSION_ID: {
    "zh-CN": "session_id 为必填。",
    "zh-TW": "session_id 為必填。",
    en: "session_id is required.",
    ko: "session_id는 필수 항목입니다.",
    ja: "session_id は必須です。",
    ar: "معرّف الجلسة (session_id) مطلوب.",
    th: "จำเป็นต้องระบุ session_id",
    es: "session_id es obligatorio.",
    fr: "session_id est obligatoire.",
    ru: "Требуется session_id.",
  },
  CANNOT_REVOKE_CURRENT: {
    "zh-CN": "不能撤销当前会话，请用退出登录。",
    "zh-TW": "無法撤銷目前工作階段，請使用登出。",
    en: "You can't revoke the current session. Use sign out instead.",
    ko: "현재 세션은 취소할 수 없습니다. 로그아웃을 이용해 주세요.",
    ja: "現在のセッションは取り消せません。ログアウトをご利用ください。",
    ar: "لا يمكنك إلغاء الجلسة الحالية. استخدم تسجيل الخروج بدلاً من ذلك.",
    th: "ไม่สามารถเพิกถอนเซสชันปัจจุบันได้ โปรดใช้ออกจากระบบแทน",
    es: "No puedes revocar la sesión actual. Usa cerrar sesión.",
    fr: "Impossible de révoquer la session actuelle. Utilisez la déconnexion.",
    ru: "Нельзя отозвать текущую сессию. Воспользуйтесь выходом из системы.",
  },
  NOT_FOUND: {
    "zh-CN": "会话不存在或已撤销。",
    "zh-TW": "工作階段不存在或已撤銷。",
    en: "Session not found or already revoked.",
    ko: "세션을 찾을 수 없거나 이미 취소되었습니다.",
    ja: "セッションが見つからないか、既に取り消されています。",
    ar: "الجلسة غير موجودة أو تم إلغاؤها بالفعل.",
    th: "ไม่พบเซสชันหรือถูกเพิกถอนแล้ว",
    es: "Sesión no encontrada o ya revocada.",
    fr: "Session introuvable ou déjà révoquée.",
    ru: "Сессия не найдена или уже отозвана.",
  },
  INVALID_AVATAR_URL: {
    "zh-CN": "头像须为 http(s) 地址。",
    "zh-TW": "頭像須為 http(s) 位址。",
    en: "Avatar must be an http(s) URL.",
    ko: "아바타는 http(s) 주소여야 합니다.",
    ja: "アバターは http(s) の URL である必要があります。",
    ar: "يجب أن تكون صورة الملف الشخصي رابطًا يبدأ بـ http(s).",
    th: "รูปประจำตัวต้องเป็นลิงก์ http(s)",
    es: "El avatar debe ser una URL http(s).",
    fr: "L'avatar doit être une URL http(s).",
    ru: "Аватар должен быть ссылкой http(s).",
  },
  BIO_TOO_LONG: {
    "zh-CN": "简介不能超过 500 字。",
    "zh-TW": "簡介不能超過 500 字。",
    en: "Bio must not exceed 500 characters.",
    ko: "소개는 500자를 초과할 수 없습니다.",
    ja: "自己紹介は500文字以内で入力してください。",
    ar: "يجب ألا يتجاوز النبذة التعريفية 500 حرف.",
    th: "ประวัติต้องไม่เกิน 500 ตัวอักษร",
    es: "La biografía no debe superar los 500 caracteres.",
    fr: "La biographie ne doit pas dépasser 500 caractères.",
    ru: "Описание не должно превышать 500 символов.",
  },
  NOTHING_TO_UPDATE: {
    "zh-CN": "没有可更新的字段。",
    "zh-TW": "沒有可更新的欄位。",
    en: "Nothing to update.",
    ko: "업데이트할 항목이 없습니다.",
    ja: "更新する項目がありません。",
    ar: "لا يوجد شيء لتحديثه.",
    th: "ไม่มีข้อมูลให้อัปเดต",
    es: "No hay nada que actualizar.",
    fr: "Rien à mettre à jour.",
    ru: "Нечего обновлять.",
  },
  // OAuth 登录未配置/未实现（F 组 2026-11-26，任务 13）：Google/Telegram
  // 入口与回调此前返回裸字符串 "OAuth 暂不可用"。登录页按钮已禁用，
  // 仅直接调 API 可达；客户端 labels.errors 经 lib/account-strings.ts
  // 复用本表，新码自动流入客户端（词典无需加键）。
  OAUTH_UNAVAILABLE: {
    "zh-CN": "OAuth 登录暂不可用，请稍后再试。",
    "zh-TW": "OAuth 登入暫不可用，請稍後再試。",
    en: "OAuth sign-in is temporarily unavailable. Please try again later.",
    ko: "OAuth 로그인을 일시적으로 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.",
    ja: "OAuth ログインは現在ご利用いただけません。しばらくしてからもう一度お試しください。",
    ar: "تسجيل الدخول عبر OAuth غير متاح مؤقتًا. يرجى المحاولة مرة أخرى لاحقًا.",
    th: "การเข้าสู่ระบบด้วย OAuth ไม่พร้อมใช้งานชั่วคราว โปรดลองอีกครั้งในภายหลัง",
    es: "El inicio de sesión con OAuth no está disponible temporalmente. Inténtalo de nuevo más tarde.",
    fr: "La connexion OAuth est temporairement indisponible. Veuillez réessayer plus tard.",
    ru: "Вход через OAuth временно недоступен. Попробуйте позже.",
  },
};

/** 取某错误码在某语言下的文案；缺失时回落英文，永不回落中文。 */
export function authErrorMessage(code: AuthErrorCode, locale: Locale): string {
  return AUTH_ERROR_MESSAGES[code]?.[locale] ?? AUTH_ERROR_MESSAGES[code]?.en ?? code;
}

/** 按请求 Accept-Language 取本地化 message（API 路由用；无请求时默认英文）。 */
export function authErrorMessageForRequest(
  code: AuthErrorCode,
  req?: Request | null,
): string {
  if (!req) return authErrorMessage(code, "en");
  return authErrorMessage(code, detectLocaleFromAcceptLanguage(req.headers.get("accept-language")));
}

/**
 * user-auth.ts 旧中文错误串 → 错误码（过渡映射）。
 * 仅供 app/api/auth/email/* 路由把 `{ error: "<中文>" }` 转码用；
 * 键是旧串原文（须与 lib/user-auth.ts 的返回值逐字一致），不要新增。
 */
export const LEGACY_MESSAGE_TO_CODE: Record<string, AuthErrorCode> = {
  "邮箱格式不正确": "INVALID_EMAIL",
  "密码至少 8 位，且包含字母与数字": "WEAK_PASSWORD",
  "新密码至少 8 位，且包含字母与数字": "WEAK_PASSWORD",
  "昵称须为 1–30 个字符": "INVALID_DISPLAY_NAME",
  "当前网络已被限制注册": "IP_BANNED_REGISTER",
  "当前网络已被限制登录": "IP_BANNED_LOGIN",
  "该邮箱已被注册": "EMAIL_TAKEN",
  "注册写入后读取失败": "WRITE_FAILED",
  "邮箱与密码均为必填": "MISSING_CREDENTIALS",
  "登录失败次数过多，请 10 分钟后再试": "RATE_LIMITED",
  "账号已被封禁，请联系管理员": "ACCOUNT_BANNED",
  "账号或密码错误": "INVALID_CREDENTIALS",
  "当前密码不正确": "WRONG_CURRENT_PASSWORD",
  "用户不存在": "USER_NOT_FOUND",
  "头像须为 http(s) 地址": "INVALID_AVATAR_URL",
  "头像地址格式不正确": "INVALID_AVATAR_URL",
  "简介不能超过 500 字": "BIO_TOO_LONG",
  "没有可更新的字段": "NOTHING_TO_UPDATE",
};

/** 旧中文错误串 → 错误码；未命中时回落 VALIDATION（不把中文原样外泄）。 */
export function authErrorCodeFromLegacyMessage(message: string): AuthErrorCode {
  return LEGACY_MESSAGE_TO_CODE[message] ?? "VALIDATION";
}
