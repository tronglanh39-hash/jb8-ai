/**
 * JB8.ai — 404 / 错误页文案的客户端可用副本（A 组，V3.8 本地化修复）。
 *
 * 背景：`app/[locale]/error.tsx` 是客户端错误边界，拿不到服务端的
 * `getDictionary`；`app/[locale]/not-found.tsx` 虽是服务端组件，但其
 * 文案同样被嵌进每个页面的 RSC 载荷——旧实现两处都写死中文，导致
 * /en、/ko 等页面的原始 HTML 里 grep 得到“页面不存在 / 抱歉…”等中文。
 *
 * 本表与 `locales/*.json` 的 `error` 组同值（另加词典没有的 `digest`
 * “错误编号”一行）。`tests/a-group-i18n.test.ts` 会断言本表与各语言
 * 字典的 error 组逐项一致，防止两处漂移；改文案时先改字典，再同步此处。
 */
import type { Locale } from "./i18n";

export interface ErrorStrings {
  title: string;
  body: string;
  retry: string;
  notFoundTitle: string;
  notFoundBody: string;
  backHome: string;
  digest: string;
}

export const ERROR_STRINGS: Record<Locale, ErrorStrings> = {
  "zh-CN": {
    title: "页面加载失败",
    body: "抱歉，当前页面加载时出现了问题，请重试；如果问题持续，请稍后再试。",
    retry: "重新加载",
    notFoundTitle: "页面不存在",
    notFoundBody: "抱歉，您访问的页面不存在或已被下架，请返回首页继续浏览。",
    backHome: "返回首页",
    digest: "错误编号：",
  },
  "zh-TW": {
    title: "頁面載入失敗",
    body: "抱歉，當前頁面載入時出現了問題，請重試；如果問題持續，請稍後再試。",
    retry: "重新載入",
    notFoundTitle: "頁面不存在",
    notFoundBody: "抱歉，您訪問的頁面不存在或已被下架，請返回首頁繼續瀏覽。",
    backHome: "返回首頁",
    digest: "錯誤編號：",
  },
  en: {
    title: "Page failed to load",
    body: "Sorry, something went wrong while loading this page. Please try again, or come back later if the problem persists.",
    retry: "Retry",
    notFoundTitle: "Page not found",
    notFoundBody: "Sorry, the page you visited doesn't exist or has been removed. Please return to the home page.",
    backHome: "Back to home",
    digest: "Error ID:",
  },
  ko: {
    title: "페이지를 불러오지 못했습니다",
    body: "죄송합니다. 페이지를 불러오는 중 문제가 발생했습니다. 다시 시도해 주세요. 문제가 계속되면 나중에 다시 시도해 주세요.",
    retry: "다시 시도",
    notFoundTitle: "페이지를 찾을 수 없습니다",
    notFoundBody: "죄송합니다. 방문하신 페이지가 존재하지 않거나 삭제되었습니다. 홈으로 돌아가 주세요.",
    backHome: "홈으로 돌아가기",
    digest: "오류 번호:",
  },
  ja: {
    title: "ページの読み込みに失敗しました",
    body: "申し訳ありません。ページの読み込み中に問題が発生しました。再試行してください。問題が続く場合は、しばらくしてから再度お試しください。",
    retry: "再読み込み",
    notFoundTitle: "ページが見つかりません",
    notFoundBody: "申し訳ありません。アクセスしたページは存在しないか、削除されました。ホームに戻ってください。",
    backHome: "ホームに戻る",
    digest: "エラー番号：",
  },
  ar: {
    title: "تعذّر تحميل الصفحة",
    body: "عذرًا، حدثت مشكلة أثناء تحميل هذه الصفحة. يرجى إعادة المحاولة، أو العودة لاحقًا إذا استمرت المشكلة.",
    retry: "إعادة المحاولة",
    notFoundTitle: "الصفحة غير موجودة",
    notFoundBody: "عذرًا، الصفحة التي زرتها غير موجودة أو تمت إزالتها. يرجى العودة إلى الصفحة الرئيسية.",
    backHome: "العودة إلى الرئيسية",
    digest: "معرّف الخطأ:",
  },
  th: {
    title: "โหลดหน้าไม่สำเร็จ",
    body: "ขออภัย เกิดปัญหาในการโหลดหน้านี้ โปรดลองอีกครั้ง หรือกลับมาใหม่ภายหลังหากปัญหายังคงอยู่",
    retry: "ลองอีกครั้ง",
    notFoundTitle: "ไม่พบหน้านี้",
    notFoundBody: "ขออภัย หน้าที่คุณเข้าชมไม่มีอยู่หรือถูกลบไปแล้ว โปรดกลับไปหน้าแรก",
    backHome: "กลับไปหน้าแรก",
    digest: "รหัสข้อผิดพลาด:",
  },
  es: {
    title: "La página no se pudo cargar",
    body: "Lo sentimos, se produjo un problema al cargar esta página. Inténtalo de nuevo o vuelve más tarde si el problema persiste.",
    retry: "Reintentar",
    notFoundTitle: "Página no encontrada",
    notFoundBody: "Lo sentimos, la página que visitaste no existe o ha sido eliminada. Vuelve a la página de inicio.",
    backHome: "Volver al inicio",
    digest: "ID de error:",
  },
  fr: {
    title: "Échec du chargement de la page",
    body: "Désolé, un problème est survenu lors du chargement de cette page. Veuillez réessayer ou revenir plus tard si le problème persiste.",
    retry: "Réessayer",
    notFoundTitle: "Page introuvable",
    notFoundBody: "Désolé, la page que vous avez visitée n'existe pas ou a été supprimée. Veuillez retourner à la page d'accueil.",
    backHome: "Retour à l'accueil",
    digest: "ID d'erreur :",
  },
  ru: {
    title: "Не удалось загрузить страницу",
    body: "К сожалению, при загрузке этой страницы произошла ошибка. Попробуйте ещё раз; если проблема сохраняется, вернитесь позже.",
    retry: "Повторить",
    notFoundTitle: "Страница не найдена",
    notFoundBody: "К сожалению, страница, которую вы посетили, не существует или была удалена. Вернитесь на главную.",
    backHome: "На главную",
    digest: "ID ошибки:",
  },
};

/** 客户端错误边界用：按 URL 语言取文案，未知语言回退英文。 */
export function getErrorStrings(locale: string | null | undefined): ErrorStrings {
  if (locale && locale in ERROR_STRINGS) return ERROR_STRINGS[locale as Locale];
  return ERROR_STRINGS.en;
}
