/**
 * JB8.ai — 法律页九语言全文（B 组，C-01）。
 * ru 一期无全文：一期回退 en（2026-11-30 俄语轮决定；7 篇法律全文只统计、
 * 未翻译，绝不上机翻）。为此 LEGAL_CONTENT / LEGAL_OTHER_PAGES 的内层
 * 类型为 Partial<Record<Locale, …>>，ru 缺省时读路径回退 en（见
 * getLegalContent / getLegalTitles 的 ?? en 兜底）；二期专业翻译后再补 ru 行。
 *
 * 来源优先级（与平台简介 `lib/platform-i18n.ts` 的回退口径一致）：
 * 1. `cms_article_translations` 表（统一文章表，2026-11-28 合并）：后台「文章 CMS」
 *    新建 slug 为 about / terms / privacy / risk / cookies / affiliate-disclosure /
 *    disclaimer、状态为 published 的文章，并在翻译接口
 *    PUT /api/admin/cms-articles/[id]/translations 发布对应语言行时，
 *    前台优先用表里的标题与正文（正文按空行分段）。改完发布立即生效
 *    （本页 force-dynamic，每次请求都读库，不依赖缓存失效）。
 * 2. 无已发布行时用本文件 `LEGAL_CONTENT` 的九语言全文（兜底种子内容，
 *    人工逐字翻译，非机翻直出；风险披露的 18 / 21 岁年龄要求与博彩成瘾
 *    提示在九语言中全部保留）。
 * 注意：文章翻译在后台「文章 CMS → 编辑 → 翻译」按语言编辑
 * （接 PUT /api/admin/cms-articles/[id]/translations，
 * 已发布行即刻生效）；未写入前前台显示本文件内容。
 * `LEGAL_OTHER_PAGES` 为页尾「其他法律页面」文案；面包屑与「首页」走字典
 *（apps.breadcrumb / nav.home，已有九语言）。
 */
import { unstable_cache } from "next/cache";
import type { D1Like } from "./d1";
import { getDb } from "./d1";
import type { Locale } from "./i18n";

export type LegalPageSlug =
  | "about"
  | "terms"
  | "privacy"
  | "risk"
  | "cookies"
  | "affiliate-disclosure"
  | "disclaimer";

export const LEGAL_PAGE_SLUGS: LegalPageSlug[] = [
  "about",
  "terms",
  "privacy",
  "risk",
  "cookies",
  "affiliate-disclosure",
  "disclaimer",
];

export interface LegalPageContent {
  title: string;
  body: string[];
}

/** 页尾「其他法律页面」——法律页 chrome 文案（字典里没有 legal 组，放此处）。ru 一期缺省，回退 en。 */
export const LEGAL_OTHER_PAGES: Partial<Record<Locale, string>> = {
  "zh-CN": "其他法律页面",
  "zh-TW": "其他法律頁面",
  en: "Other legal pages",
  ko: "기타 법률 페이지",
  ja: "その他の法務ページ",
  ar: "صفحات قانونية أخرى",
  th: "หน้ากฎหมายอื่น ๆ",
  es: "Otras páginas legales",
  fr: "Autres pages légales",
};

export const LEGAL_CONTENT: Record<LegalPageSlug, Partial<Record<Locale, LegalPageContent>>> = {
  about: {
    "zh-CN": {
      title: "关于我们",
      body: [
        "JB8.ai 是全球 Web3 综合门户，汇聚 CEX、DEX 与 We3 Betting 平台导航、多链区块链浏览器、趣站分享与资讯，并提供八大社区入口。",
        "本站致力于提供清晰、可核验的导航与内容服务：平台信息、链接与排序由后台管理，内容来源与更新时间会尽力标注；第三方平台的服务条款、费用与风险由其各自承担。",
        "如需联系我们，请通过后台配置的官方社区渠道或联系方式与我们取得联系。",
      ],
    },
    "zh-TW": {
      title: "關於我們",
      body: [
        "JB8.ai 是全球 Web3 綜合入口，匯聚 CEX、DEX 與 We3 Betting 平台導航、多鏈區塊鏈瀏覽器、趣站分享與資訊，並提供八大社群入口。",
        "本站致力於提供清晰、可核驗的導航與內容服務：平台資訊、連結與排序由後台管理，內容來源與更新時間會盡力標註；第三方平台的服務條款、費用與風險由其各自承擔。",
        "如需聯絡我們，請透過後台設定的官方社群管道或聯絡方式與我們取得聯絡。",
      ],
    },
    en: {
      title: "About Us",
      body: [
        "JB8.ai is a global Web3 portal, bringing together navigation for CEX, DEX and We3 Betting platforms, a multi-chain blockchain explorer, fun-site sharing and news, plus eight community entry points.",
        "We aim to provide clear, verifiable navigation and content: platform information, links and ordering are managed in the admin panel, and sources and update times are labelled wherever possible. Each third-party platform is responsible for its own terms of service, fees and risks.",
        "To contact us, please use the official community channels or contact details configured in the admin panel.",
      ],
    },
    ko: {
      title: "회사 소개",
      body: [
        "JB8.ai는 글로벌 Web3 종합 포털로, CEX·DEX·We3 Betting 플랫폼 탐색, 멀티체인 블록체인 탐색기, 재미 사이트 공유 및 뉴스, 그리고 8개의 커뮤니티 입구를 제공합니다.",
        "본 사이트는 명확하고 검증 가능한 탐색 및 콘텐츠 서비스를 제공하고자 합니다. 플랫폼 정보, 링크 및 순서는 관리자 페이지에서 관리되며, 출처와 업데이트 시간을 가능한 한 표기합니다. 제3자 플랫폼의 서비스 약관, 수수료 및 위험은 각 플랫폼이 책임집니다.",
        "문의하시려면 관리자 페이지에 설정된 공식 커뮤니티 채널이나 연락처를 이용해 주세요.",
      ],
    },
    ja: {
      title: "私たちについて",
      body: [
        "JB8.aiはグローバルなWeb3総合ポータルであり、CEX・DEX・We3 Bettingプラットフォームのナビゲーション、マルチチェーン対応のブロックチェーンエクスプローラー、面白サイトの共有やニュース、そして8つのコミュニティ入口を提供しています。",
        "本サイトは、明確で検証可能なナビゲーションとコンテンツの提供を目指しています。プラットフォーム情報、リンク、並び順は管理画面で管理し、出典と更新時刻を可能な限り明記します。第三者プラットフォームの利用規約、手数料、リスクは、各プラットフォームがそれぞれ責任を負います。",
        "お問い合わせは、管理画面に設定された公式コミュニティチャンネルまたは連絡先をご利用ください。",
      ],
    },
    ar: {
      title: "من نحن",
      body: [
        "JB8.ai بوابة Web3 عالمية شاملة، تجمع التنقل بين منصات CEX وDEX وWe3 Betting، ومستكشف بلوكتشين متعدد السلاسل، ومشاركة المواقع الممتعة والأخبار، إضافة إلى ثماني نقاط دخول للمجتمع.",
        "نلتزم بتقديم خدمات تنقل ومحتوى واضحة وقابلة للتحقق: تتم إدارة معلومات المنصات وروابطها وترتيبها من لوحة الإدارة، ويتم توضيح المصادر وأوقات التحديث قدر الإمكان. وتتحمل كل منصة خارجية مسؤولية شروط الخدمة والرسوم والمخاطر الخاصة بها.",
        "للتواصل معنا، يرجى استخدام قنوات المجتمع الرسمية أو بيانات الاتصال المُعدّة في لوحة الإدارة.",
      ],
    },
    th: {
      title: "เกี่ยวกับเรา",
      body: [
        "JB8.ai คือพอร์ทัล Web3 ระดับโลกแบบครบวงจร รวบรวมการนำทางแพลตฟอร์ม CEX, DEX และ We3 Betting, เบราว์เซอร์บล็อกเชนหลายเชน, การแชร์เว็บไซต์น่าสนใจและข่าวสาร พร้อมทางเข้าแปดชุมชน",
        "เว็บไซต์นี้มุ่งให้บริการนำทางและเนื้อหาที่ชัดเจนและตรวจสอบได้ ข้อมูลแพลตฟอร์ม ลิงก์ และการจัดลำดับจัดการผ่านหลังบ้าน โดยจะระบุแหล่งที่มาและเวลาอัปเดตเท่าที่ทำได้ ส่วนข้อกำหนดการให้บริการ ค่าธรรมเนียม และความเสี่ยงของแพลตฟอร์มภายนอกเป็นความรับผิดชอบของแพลตฟอร์มนั้นๆ",
        "หากต้องการติดต่อเรา โปรดใช้ช่องทางชุมชนทางการหรือข้อมูลติดต่อที่กำหนดไว้ในหลังบ้าน",
      ],
    },
    es: {
      title: "Sobre nosotros",
      body: [
        "JB8.ai es un portal global integral de Web3 que reúne la navegación de plataformas CEX, DEX y We3 Betting, un explorador de blockchain multicadena, sitios de interés y noticias, además de ocho puntos de entrada a la comunidad.",
        "Nuestro objetivo es ofrecer navegación y contenido claros y verificables: la información, los enlaces y el orden de las plataformas se gestionan desde el panel de administración, y las fuentes y las fechas de actualización se indican siempre que es posible. Cada plataforma de terceros es responsable de sus propios términos de servicio, tarifas y riesgos.",
        "Para contactarnos, utiliza los canales oficiales de la comunidad o los datos de contacto configurados en el panel de administración.",
      ],
    },
    fr: {
      title: "À propos de nous",
      body: [
        "JB8.ai est un portail Web3 mondial complet, qui rassemble la navigation vers les plateformes CEX, DEX et We3 Betting, un explorateur de blockchain multichaîne, le partage de sites ludiques et d'actualités, ainsi que huit points d'entrée vers la communauté.",
        "Nous nous engageons à fournir une navigation et des contenus clairs et vérifiables : les informations, les liens et l'ordre des plateformes sont gérés dans le panneau d'administration, et les sources ainsi que les dates de mise à jour sont indiquées dans la mesure du possible. Chaque plateforme tierce est responsable de ses propres conditions d'utilisation, frais et risques.",
        "Pour nous contacter, veuillez utiliser les canaux officiels de la communauté ou les coordonnées configurées dans le panneau d'administration.",
      ],
    },
  },
  terms: {
    "zh-CN": {
      title: "服务条款",
      body: [
        "使用本站即表示你已阅读并同意本条款。本站提供的导航、搜索、资讯与社区内容仅供参考，不构成投资、法律或税务建议。",
        "你承诺遵守所在国家或地区的法律法规，不将本站服务用于任何非法用途；未成年用户请在监护人指导下使用。",
        "第三方平台与外链网站由其各自运营，本站对其内容、可用性与安全性不承担责任；点击外链前请自行核实域名与资质。",
        "本站可根据运营需要更新本条款，更新后继续使用即视为接受最新版本。",
      ],
    },
    "zh-TW": {
      title: "服務條款",
      body: [
        "使用本站即表示你已閱讀並同意本條款。本站提供的導航、搜尋、資訊與社群內容僅供參考，不構成投資、法律或稅務建議。",
        "你承諾遵守所在國家或地區的法律法規，不將本站服務用於任何非法用途；未成年用戶請在監護人指導下使用。",
        "第三方平台與外部連結網站由其各自營運，本站對其內容、可用性與安全性不承擔責任；點擊外部連結前請自行核實網域與資質。",
        "本站可根據營運需要更新本條款，更新後繼續使用即視為接受最新版本。",
      ],
    },
    en: {
      title: "Terms of Service",
      body: [
        "By using this site, you confirm that you have read and agree to these terms. The navigation, search, news and community content provided here is for reference only and does not constitute investment, legal or tax advice.",
        "You agree to comply with the laws and regulations of your country or region, and not to use this site's services for any unlawful purpose. Minors should use this site under the guidance of a guardian.",
        "Third-party platforms and external websites are operated by their respective owners. This site is not responsible for their content, availability or security. Before clicking an external link, verify the domain and the operator's credentials yourself.",
        "We may update these terms as needed for operations. Continued use after an update means you accept the latest version.",
      ],
    },
    ko: {
      title: "서비스 약관",
      body: [
        "본 사이트를 이용함으로써 귀하는 본 약관을 읽고 동의하였음을 확인합니다. 본 사이트에서 제공하는 탐색, 검색, 뉴스 및 커뮤니티 콘텐츠는 참고용일 뿐이며 투자, 법률 또는 세무 자문이 아닙니다.",
        "귀하는 거주 국가 또는 지역의 법령을 준수하고 본 사이트의 서비스를 불법적인 목적으로 사용하지 않을 것에 동의합니다. 미성년자는 보호자의 지도 하에 이용해 주세요.",
        "제3자 플랫폼 및 외부 링크 사이트는 각 운영자가 운영합니다. 본 사이트는 그 내용, 이용 가능성 또는 안전성에 대해 책임지지 않습니다. 외부 링크를 클릭하기 전에 도메인과 운영자의 자격을 직접 확인해 주세요.",
        "본 사이트는 운영상의 필요에 따라 본 약관을 업데이트할 수 있습니다. 업데이트 후에도 계속 이용하는 경우 최신 약관에 동의한 것으로 간주합니다.",
      ],
    },
    ja: {
      title: "利用規約",
      body: [
        "本サイトを利用することで、あなたは本規約を読み、同意したものとみなされます。本サイトが提供するナビゲーション、検索、ニュース、コミュニティのコンテンツは参考情報に過ぎず、投資、法律、税務に関する助言を構成するものではありません。",
        "あなたは、居住する国または地域の法令を遵守し、本サイトのサービスをいかなる違法な目的にも使用しないことに同意します。未成年の方は、保護者の指導のもとでご利用ください。",
        "第三者のプラットフォームおよび外部リンク先のサイトは、それぞれの運営者によって運営されています。本サイトは、その内容、利用可能性、安全性について責任を負いません。外部リンクをクリックする前に、ドメインと運営者の資格を各自でご確認ください。",
        "本サイトは、運営上の必要に応じて本規約を更新することがあります。更新後も引き続き利用した場合、最新版に同意したものとみなされます。",
      ],
    },
    ar: {
      title: "شروط الخدمة",
      body: [
        "باستخدامك هذا الموقع، فإنك تؤكد أنك قرأت هذه الشروط ووافقت عليها. إن التنقل والبحث والأخبار ومحتوى المجتمع المقدم هنا هو لأغراض مرجعية فقط، ولا يُعد نصيحة استثمارية أو قانونية أو ضريبية.",
        "أنت توافق على الالتزام بقوانين ولوائح بلدك أو منطقتك، وعدم استخدام خدمات هذا الموقع لأي غرض غير قانوني. ويجب على القاصرين استخدام الموقع تحت إشراف ولي الأمر.",
        "يتم تشغيل منصات الطرف الثالث والمواقع الخارجية من قبل مالكيها. وهذا الموقع غير مسؤول عن محتواها أو توفرها أو أمنها. وقبل النقر على أي رابط خارجي، تحقق بنفسك من النطاق ومؤهلات الجهة المشغلة.",
        "يجوز لنا تحديث هذه الشروط عند الحاجة لأغراض التشغيل. ويعني استمرار الاستخدام بعد أي تحديث أنك تقبل أحدث نسخة.",
      ],
    },
    th: {
      title: "ข้อกำหนดการให้บริการ",
      body: [
        "การใช้งานเว็บไซต์นี้ถือว่าคุณได้อ่านและยอมรับข้อกำหนดเหล่านี้แล้ว การนำทาง การค้นหา ข่าวสาร และเนื้อหาชุมชนที่ให้ไว้มีไว้เพื่ออ้างอิงเท่านั้น ไม่ถือเป็นคำแนะนำด้านการลงทุน กฎหมาย หรือภาษี",
        "คุณตกลงที่จะปฏิบัติตามกฎหมายและข้อบังคับของประเทศหรือภูมิภาคที่คุณอาศัยอยู่ และจะไม่ใช้บริการของเว็บไซต์นี้เพื่อวัตถุประสงค์ที่ผิดกฎหมาย ผู้ใช้ที่ยังไม่บรรลุนิติภาวะควรใช้งานภายใต้คำแนะนำของผู้ปกครอง",
        "แพลตฟอร์มภายนอกและเว็บไซต์ลิงก์ภายนอกดำเนินการโดยเจ้าของแต่ละราย เว็บไซต์นี้ไม่รับผิดชอบต่อเนื้อหา ความพร้อมใช้งาน หรือความปลอดภัยของเว็บไซต์เหล่านั้น ก่อนคลิกลิงก์ภายนอก โปรดตรวจสอบโดเมนและคุณสมบัติของผู้ให้บริการด้วยตนเอง",
        "เว็บไซต์นี้อาจปรับปรุงข้อกำหนดเหล่านี้ตามความจำเป็นในการดำเนินงาน การใช้งานต่อหลังจากการปรับปรุงถือว่าคุณยอมรับเวอร์ชันล่าสุด",
      ],
    },
    es: {
      title: "Términos de servicio",
      body: [
        "Al usar este sitio, confirmas que has leído y aceptas estos términos. La navegación, la búsqueda, las noticias y el contenido de la comunidad que se ofrecen aquí son solo de referencia y no constituyen asesoramiento de inversión, legal ni fiscal.",
        "Te comprometes a cumplir las leyes y normativas de tu país o región y a no utilizar los servicios de este sitio para ningún fin ilícito. Los menores deben usar el sitio bajo la supervisión de un tutor.",
        "Las plataformas de terceros y los sitios web externos son operados por sus respectivos propietarios. Este sitio no se hace responsable de su contenido, disponibilidad o seguridad. Antes de hacer clic en un enlace externo, verifica por tu cuenta el dominio y la legitimidad del operador.",
        "Podremos actualizar estos términos según las necesidades operativas. Si sigues usando el sitio después de una actualización, se entenderá que aceptas la versión más reciente.",
      ],
    },
    fr: {
      title: "Conditions d'utilisation",
      body: [
        "En utilisant ce site, vous confirmez avoir lu et accepté les présentes conditions. La navigation, la recherche, les actualités et le contenu communautaire fournis ici sont donnés à titre de référence uniquement et ne constituent pas un conseil en investissement, juridique ou fiscal.",
        "Vous vous engagez à respecter les lois et règlements de votre pays ou région, et à ne pas utiliser les services de ce site à des fins illégales. Les mineurs doivent utiliser le site sous la supervision d'un tuteur.",
        "Les plateformes tierces et les sites web externes sont exploités par leurs propriétaires respectifs. Ce site n'est pas responsable de leur contenu, de leur disponibilité ou de leur sécurité. Avant de cliquer sur un lien externe, vérifiez vous-même le domaine et la légitimité de l'opérateur.",
        "Nous pouvons mettre à jour les présentes conditions selon les besoins de l'exploitation. Toute utilisation continue après une mise à jour vaut acceptation de la version la plus récente.",
      ],
    },
  },
  privacy: {
    "zh-CN": {
      title: "隐私政策",
      body: [
        "本站仅在提供服务所必需的范围内收集信息，例如你主动提交的投稿内容、语言偏好与登录授权信息；不会出售你的个人信息。",
        "Google 与 Telegram 登录仅用于身份验证，授权范围以你确认的授权页面为准；账号绑定与解绑需你主动确认，不会仅凭昵称或邮箱自动合并账号。",
        "统计数据（如广告曝光、点击）以聚合形式呈现，不会用于识别个人身份。你可以随时联系我们申请查看、更正或删除你的个人信息。",
      ],
    },
    "zh-TW": {
      title: "隱私政策",
      body: [
        "本站僅在提供服務所必需的範圍內收集資訊，例如你主動提交的投稿內容、語言偏好與登入授權資訊；不會出售你的個人資訊。",
        "Google 與 Telegram 登入僅用於身分驗證，授權範圍以你確認的授權頁面為準；帳號綁定與解綁需你主動確認，不會僅憑暱稱或電子郵件自動合併帳號。",
        "統計數據（如廣告曝光、點擊）以彙總形式呈現，不會用於識別個人身分。你可以隨時聯絡我們申請查看、更正或刪除你的個人資訊。",
      ],
    },
    en: {
      title: "Privacy Policy",
      body: [
        "We collect information only to the extent necessary to provide our services — for example, content you submit, your language preference and sign-in authorisation details. We do not sell your personal information.",
        "Google and Telegram sign-in are used only for identity verification, and the authorised scope is whatever you confirm on the authorisation page. Linking or unlinking accounts requires your explicit confirmation; accounts are never merged automatically based on a nickname or email address alone.",
        "Statistics (such as ad impressions and clicks) are presented in aggregate form and are never used to identify individuals. You may contact us at any time to request access to, correction of, or deletion of your personal information.",
      ],
    },
    ko: {
      title: "개인정보처리방침",
      body: [
        "본 사이트는 서비스 제공에 필요한 범위 내에서만 정보를 수집합니다. 예를 들어 귀하가 직접 제출한 게시물 내용, 언어 설정, 로그인 인증 정보 등이 해당합니다. 귀하의 개인정보를 판매하지 않습니다.",
        "Google 및 Telegram 로그인은 본인 확인 용도로만 사용되며, 인증 범위는 귀하가 인증 페이지에서 확인한 내용에 따릅니다. 계정 연결 및 해제는 귀하의 명시적 확인이 필요하며, 닉네임이나 이메일만으로는 계정이 자동 통합되지 않습니다.",
        "통계 데이터(광고 노출, 클릭 등)는 집계 형태로 제공되며 개인을 식별하는 데 사용되지 않습니다. 귀하는 언제든지 당사에 연락하여 개인정보의 조회, 정정 또는 삭제를 요청할 수 있습니다.",
      ],
    },
    ja: {
      title: "プライバシーポリシー",
      body: [
        "本サイトは、サービス提供に必要な範囲でのみ情報を収集します。たとえば、あなたが自ら投稿したコンテンツ、言語設定、ログイン認証情報などです。あなたの個人情報を販売することはありません。",
        "GoogleおよびTelegramログインは、本人確認の目的にのみ使用され、認証範囲はあなたが認証ページで確認した内容に準じます。アカウントの紐付けや解除には、あなたの明示的な確認が必要です。ニックネームやメールアドレスのみでアカウントが自動的に統合されることはありません。",
        "統計データ（広告の表示回数やクリック数など）は集計形式で提供され、個人の特定には使用されません。あなたは、個人情報の閲覧、訂正、削除をいつでも当サイトに申請できます。",
      ],
    },
    ar: {
      title: "سياسة الخصوصية",
      body: [
        "نجمع المعلومات فقط بالقدر اللازم لتقديم خدماتنا — على سبيل المثال، المحتوى الذي ترسله، وتفضيلات اللغة، وبيانات تفويض تسجيل الدخول. ولا نبيع معلوماتك الشخصية.",
        "يُستخدم تسجيل الدخول عبر Google وTelegram للتحقق من الهوية فقط، ويكون نطاق التفويض وفقًا لما تؤكده على صفحة التفويض. ويتطلب ربط الحسابات أو إلغاء ربطها تأكيدًا صريحًا منك؛ ولا يتم دمج الحسابات تلقائيًا بناءً على الاسم المستعار أو البريد الإلكتروني وحده.",
        "يتم عرض البيانات الإحصائية (مثل مرات ظهور الإعلانات والنقرات) بشكل مجمع، ولا تُستخدم أبدًا لتحديد هوية الأفراد. ويمكنك الاتصال بنا في أي وقت لطلب الاطلاع على معلوماتك الشخصية أو تصحيحها أو حذفها.",
      ],
    },
    th: {
      title: "นโยบายความเป็นส่วนตัว",
      body: [
        "เว็บไซต์นี้เก็บรวบรวมข้อมูลเฉพาะเท่าที่จำเป็นในการให้บริการเท่านั้น เช่น เนื้อหาที่คุณส่งมา การตั้งค่าภาษา และข้อมูลการอนุญาตเข้าสู่ระบบ เราจะไม่ขายข้อมูลส่วนบุคคลของคุณ",
        "การเข้าสู่ระบบด้วย Google และ Telegram ใช้เพื่อยืนยันตัวตนเท่านั้น ขอบเขตการอนุญาตเป็นไปตามที่คุณยืนยันในหน้าการอนุญาต การผูกหรือยกเลิกการผูกบัญชีต้องได้รับการยืนยันจากคุณโดยชัดแจ้ง จะไม่มีการรวมบัญชีโดยอัตโนมัติเพียงเพราะชื่อเล่นหรืออีเมลตรงกัน",
        "ข้อมูลสถิติ (เช่น การแสดงโฆษณาและการคลิก) นำเสนอในรูปแบบรวม และจะไม่ใช้เพื่อระบุตัวตนของบุคคล คุณสามารถติดต่อเราได้ตลอดเวลาเพื่อขอดู แก้ไข หรือลบข้อมูลส่วนบุคคลของคุณ",
      ],
    },
    es: {
      title: "Política de privacidad",
      body: [
        "Solo recopilamos información en la medida necesaria para prestar nuestros servicios, por ejemplo, el contenido que envías, tu preferencia de idioma y los datos de autorización de inicio de sesión. No vendemos tu información personal.",
        "El inicio de sesión con Google y Telegram se usa únicamente para verificar tu identidad, y el alcance autorizado es el que confirmes en la página de autorización. Vincular o desvincular cuentas requiere tu confirmación explícita; las cuentas nunca se fusionan automáticamente solo por coincidir el apodo o el correo electrónico.",
        "Los datos estadísticos (como las impresiones y los clics en anuncios) se presentan de forma agregada y nunca se usan para identificar a personas. Puedes contactarnos en cualquier momento para solicitar el acceso, la corrección o la eliminación de tu información personal.",
      ],
    },
    fr: {
      title: "Politique de confidentialité",
      body: [
        "Nous ne collectons des informations que dans la mesure nécessaire pour fournir nos services — par exemple, le contenu que vous soumettez, votre préférence de langue et les données d'autorisation de connexion. Nous ne vendons pas vos informations personnelles.",
        "La connexion Google et Telegram sert uniquement à vérifier votre identité, et la portée autorisée est celle que vous confirmez sur la page d'autorisation. Lier ou dissocier des comptes exige votre confirmation explicite ; les comptes ne sont jamais fusionnés automatiquement sur la seule base d'un pseudo ou d'une adresse e-mail.",
        "Les données statistiques (telles que les impressions et les clics publicitaires) sont présentées sous forme agrégée et ne servent jamais à identifier des personnes. Vous pouvez nous contacter à tout moment pour demander l'accès, la rectification ou la suppression de vos informations personnelles.",
      ],
    },
  },
  risk: {
    "zh-CN": {
      title: "风险披露",
      body: [
        "加密资产价格波动剧烈，可能在短时间内大幅下跌甚至归零；投资加密资产存在亏损全部本金的风险，请根据自身风险承受能力谨慎决策，切勿借贷投资。",
        "本站内容不构成任何投资建议；过往表现不代表未来收益；请在决策前自行研究并咨询持牌专业人士。",
        "We3 Betting 相关内容仅面向符合当地法律年龄要求的用户：通常须年满 18 周岁，部分地区要求年满 21 周岁；博彩有成瘾风险，请理性参与，遵守所在地区关于博彩的法律法规，未达法定年龄或所在地区禁止者请勿参与。",
        "区块链交易不可逆，请妥善保管私钥与助记词，警惕钓鱼网站与诈骗信息。",
      ],
    },
    "zh-TW": {
      title: "風險披露",
      body: [
        "加密資產價格波動劇烈，可能在短時間內大幅下跌甚至歸零；投資加密資產存在虧損全部本金的風險，請根據自身風險承受能力謹慎決策，切勿借貸投資。",
        "本站內容不構成任何投資建議；過往表現不代表未來收益；請在決策前自行研究並諮詢持牌專業人士。",
        "We3 Betting 相關內容僅面向符合當地法律年齡要求的用戶：通常須年滿 18 週歲，部分地區要求年滿 21 週歲；博彩有成癮風險，請理性參與，遵守所在地區關於博彩的法律法規，未達法定年齡或所在地區禁止者請勿參與。",
        "區塊鏈交易不可逆，請妥善保管私鑰與助記詞，警惕釣魚網站與詐騙資訊。",
      ],
    },
    en: {
      title: "Risk Disclosure",
      body: [
        "Crypto asset prices are highly volatile and can fall sharply or even to zero in a short period. Investing in crypto assets carries the risk of losing your entire principal. Make decisions carefully according to your own risk tolerance, and never invest with borrowed money.",
        "Nothing on this site constitutes investment advice. Past performance does not indicate future returns. Do your own research and consult a licensed professional before making decisions.",
        "We3 Betting content is only for users who meet the legal age requirement in their jurisdiction: usually 18 years or older, and 21 years or older in some regions. Gambling carries a risk of addiction — participate responsibly, comply with the gambling laws of your region, and do not participate if you are under the legal age or if gambling is prohibited where you live.",
        "Blockchain transactions are irreversible. Keep your private keys and seed phrases safe, and beware of phishing websites and scams.",
      ],
    },
    ko: {
      title: "위험 고지",
      body: [
        "암호화폐 가격은 변동성이 매우 커서 단기간에 급락하거나 심지어 0이 될 수 있습니다. 암호화폐 투자에는 원금 전액을 잃을 위험이 있습니다. 자신의 위험 감수 능력에 따라 신중하게 결정하고, 절대 빌린 돈으로 투자하지 마세요.",
        "본 사이트의 내용은 어떠한 투자 조언도 아닙니다. 과거의 성과가 미래의 수익을 보장하지 않습니다. 결정하기 전에 직접 조사하고 면허를 가진 전문가와 상담하세요.",
        "We3 Betting 관련 콘텐츠는 거주 지역의 법적 연령 요건을 충족하는 사용자만을 대상으로 합니다. 일반적으로 만 18세 이상이어야 하며, 일부 지역에서는 만 21세 이상이어야 합니다. 도박에는 중독 위험이 있으므로 책임감 있게 참여하고 거주 지역의 도박 관련 법령을 준수하며, 법적 연령에 미달하거나 거주 지역에서 금지된 경우 참여하지 마세요.",
        "블록체인 거래는 되돌릴 수 없습니다. 개인 키와 니모닉 문구를 안전하게 보관하고, 피싱 사이트와 사기에 주의하세요.",
      ],
    },
    ja: {
      title: "リスク開示",
      body: [
        "暗号資産の価格は変動が激しく、短期間に大幅に下落し、場合によってはゼロになることもあります。暗号資産への投資には、元本の全額を失うリスクがあります。ご自身のリスク許容度に応じて慎重に判断し、借入金での投資は絶対におやめください。",
        "本サイトの内容は、いかなる投資助言にもあたりません。過去のパフォーマンスは将来の収益を保証するものではありません。判断する前にご自身で調査し、資格を持つ専門家に相談してください。",
        "We3 Betting関連のコンテンツは、居住地域の法定年齢要件を満たす方のみを対象としています。通常は18歳以上、一部の地域では21歳以上である必要があります。ギャンブルには依存症のリスクがあります。責任を持って参加し、居住地域のギャンブル関連法規を遵守してください。法定年齢に達していない方、または居住地域で禁止されている方は参加しないでください。",
        "ブロックチェーン上の取引は取り消すことができません。秘密鍵とシードフレーズは大切に保管し、フィッシングサイトや詐欺にご注意ください。",
      ],
    },
    ar: {
      title: "الإفصاح عن المخاطر",
      body: [
        "أسعار الأصول المشفرة شديدة التقلب، وقد تنخفض بشكل حاد أو حتى تصل إلى الصفر خلال فترة قصيرة. ويحمل الاستثمار في الأصول المشفرة خطر خسارة كامل رأس المال. اتخذ قراراتك بحذر وفقًا لقدرتك على تحمل المخاطر، ولا تستثمر أبدًا بأموال مقترضة.",
        "لا يُعد أي محتوى في هذا الموقع نصيحة استثمارية. والأداء السابق لا يدل على العوائد المستقبلية. قم بأبحاثك الخاصة واستشر متخصصًا مرخصًا قبل اتخاذ أي قرار.",
        "محتوى We3 Betting مخصص فقط للمستخدمين الذين يستوفون شرط السن القانونية في منطقتهم: عادةً 18 عامًا أو أكثر، و21 عامًا أو أكثر في بعض المناطق. والمقامرة تحمل خطر الإدمان — شارك بمسؤولية، والتزم بقوانين المقامرة في منطقتك، ولا تشارك إذا كنت دون السن القانونية أو إذا كانت المقامرة محظورة في مكان إقامتك.",
        "معاملات البلوكتشين لا رجعة فيها. احتفظ بمفاتيحك الخاصة وعبارات الاسترداد بأمان، واحذر من مواقع التصيد الاحتيالي والمعلومات الاحتيالية.",
      ],
    },
    th: {
      title: "การเปิดเผยความเสี่ยง",
      body: [
        "ราคาสินทรัพย์คริปโตมีความผันผวนสูง อาจร่วงลงอย่างรุนแรงหรือเหลือศูนย์ในเวลาอันสั้น การลงทุนในสินทรัพย์คริปโตมีความเสี่ยงที่จะสูญเสียเงินต้นทั้งหมด โปรดตัดสินใจอย่างรอบคอบตามความสามารถในการรับความเสี่ยงของตนเอง และอย่าลงทุนด้วยเงินกู้โดยเด็ดขาด",
        "เนื้อหาในเว็บไซต์นี้ไม่ถือเป็นคำแนะนำด้านการลงทุน ผลการดำเนินงานในอดีตไม่ได้บ่งบอกถึงผลตอบแทนในอนาคต โปรดศึกษาด้วยตนเองและปรึกษาผู้เชี่ยวชาญที่มีใบอนุญาตก่อนตัดสินใจ",
        "เนื้อหาที่เกี่ยวกับ We3 Betting มีไว้สำหรับผู้ใช้ที่มีอายุตรงตามข้อกำหนดทางกฎหมายในพื้นที่ของคุณเท่านั้น โดยทั่วไปต้องมีอายุ 18 ปีขึ้นไป และบางพื้นที่กำหนด 21 ปีขึ้นไป การพนันมีความเสี่ยงต่อการเสพติด โปรดเข้าร่วมอย่างมีสติ ปฏิบัติตามกฎหมายการพนันในพื้นที่ของคุณ และอย่าเข้าร่วมหากอายุไม่ถึงเกณฑ์ตามกฎหมายหรือพื้นที่ของคุณห้ามการพนัน",
        "ธุรกรรมบนบล็อกเชนไม่สามารถย้อนกลับได้ โปรดเก็บรักษาคีย์ส่วนตัวและวลีช่วยจำให้ปลอดภัย และระวังเว็บไซต์ฟิชชิ่งและข้อมูลหลอกลวง",
      ],
    },
    es: {
      title: "Divulgación de riesgos",
      body: [
        "Los precios de los criptoactivos son muy volátiles y pueden caer bruscamente o incluso llegar a cero en poco tiempo. Invertir en criptoactivos conlleva el riesgo de perder todo el capital. Decide con prudencia según tu propia tolerancia al riesgo y nunca inviertas con dinero prestado.",
        "Nada de lo publicado en este sitio constituye asesoramiento de inversión. El rendimiento pasado no garantiza rendimientos futuros. Investiga por tu cuenta y consulta a un profesional autorizado antes de tomar decisiones.",
        "El contenido relacionado con We3 Betting está dirigido únicamente a usuarios que cumplen el requisito de edad legal de su jurisdicción: normalmente 18 años o más, y 21 años o más en algunas regiones. El juego conlleva riesgo de adicción: participa con responsabilidad, cumple las leyes sobre el juego de tu región y no participes si no tienes la edad legal o si el juego está prohibido donde vives.",
        "Las transacciones en blockchain son irreversibles. Guarda bien tus claves privadas y frases semilla, y ten cuidado con los sitios de phishing y las estafas.",
      ],
    },
    fr: {
      title: "Divulgation des risques",
      body: [
        "Les prix des crypto-actifs sont très volatils et peuvent chuter fortement, voire tomber à zéro, en peu de temps. Investir dans des crypto-actifs comporte le risque de perdre l'intégralité du capital. Décidez prudemment en fonction de votre propre tolérance au risque, et n'investissez jamais avec de l'argent emprunté.",
        "Aucun contenu de ce site ne constitue un conseil en investissement. Les performances passées ne préjugent pas des rendements futurs. Faites vos propres recherches et consultez un professionnel agréé avant de prendre une décision.",
        "Le contenu relatif aux We3 Betting s'adresse uniquement aux utilisateurs qui remplissent l'exigence d'âge légal de leur juridiction : généralement 18 ans ou plus, et 21 ans ou plus dans certaines régions. Le jeu comporte un risque d'addiction — participez de manière responsable, respectez les lois sur les jeux d'argent de votre région, et ne participez pas si vous n'avez pas l'âge légal ou si les jeux d'argent sont interdits là où vous vivez.",
        "Les transactions sur blockchain sont irréversibles. Conservez précieusement vos clés privées et vos phrases de récupération, et méfiez-vous des sites d'hameçonnage et des arnaques.",
      ],
    },
  },
  cookies: {
    "zh-CN": {
      title: "Cookie 政策",
      body: [
        "本站使用 Cookie 及类似技术保存语言偏好、登录状态等必要功能，以及用于聚合统计以改进服务。",
        "你可以通过浏览器设置拒绝或删除 Cookie，但部分功能（如保持登录、语言偏好）可能因此无法正常使用。",
        "第三方服务（如登录提供方、统计工具）可能按其自身政策设置 Cookie，详情请查阅其隐私政策。",
      ],
    },
    "zh-TW": {
      title: "Cookie 政策",
      body: [
        "本站使用 Cookie 及類似技術保存語言偏好、登入狀態等必要功能，以及用於彙總統計以改進服務。",
        "你可以透過瀏覽器設定拒絕或刪除 Cookie，但部分功能（如保持登入、語言偏好）可能因此無法正常使用。",
        "第三方服務（如登入提供方、統計工具）可能按其自身政策設定 Cookie，詳情請查閱其隱私政策。",
      ],
    },
    en: {
      title: "Cookie Policy",
      body: [
        "We use cookies and similar technologies to store necessary functions such as your language preference and sign-in status, and for aggregate statistics to improve our services.",
        "You can refuse or delete cookies through your browser settings, but some features (such as staying signed in and your language preference) may stop working properly.",
        "Third-party services (such as sign-in providers and analytics tools) may set cookies under their own policies. See their privacy policies for details.",
      ],
    },
    ko: {
      title: "쿠키 정책",
      body: [
        "본 사이트는 언어 설정, 로그인 상태 등 필수 기능을 저장하고 서비스 개선을 위한 집계 통계를 위해 쿠키 및 유사 기술을 사용합니다.",
        "브라우저 설정에서 쿠키를 거부하거나 삭제할 수 있지만, 일부 기능(로그인 유지, 언어 설정 등)이 제대로 동작하지 않을 수 있습니다.",
        "제3자 서비스(로그인 제공업체, 통계 도구 등)는 자체 정책에 따라 쿠키를 설정할 수 있습니다. 자세한 내용은 해당 개인정보처리방침을 참조하세요.",
      ],
    },
    ja: {
      title: "Cookieポリシー",
      body: [
        "本サイトは、言語設定やログイン状態などの必要な機能の保存、およびサービス改善のための集計統計のために、Cookieおよび類似の技術を使用しています。",
        "ブラウザの設定からCookieを拒否または削除できますが、一部の機能（ログイン状態の維持や言語設定など）が正常に動作しなくなる場合があります。",
        "第三者のサービス（ログイン提供者や統計ツールなど）は、自社のポリシーに基づいてCookieを設定する場合があります。詳しくは各社のプライバシーポリシーをご確認ください。",
      ],
    },
    ar: {
      title: "سياسة ملفات تعريف الارتباط",
      body: [
        "نستخدم ملفات تعريف الارتباط (Cookies) والتقنيات المماثلة لحفظ الوظائف الضرورية مثل تفضيلات اللغة وحالة تسجيل الدخول، ولأغراض الإحصاءات المجمعة لتحسين خدماتنا.",
        "يمكنك رفض ملفات تعريف الارتباط أو حذفها من خلال إعدادات المتصفح، ولكن قد تتوقف بعض الميزات (مثل البقاء مسجلاً للدخول وتفضيلات اللغة) عن العمل بشكل صحيح.",
        "قد تقوم خدمات الطرف الثالث (مثل مقدمي تسجيل الدخول وأدوات التحليلات) بتعيين ملفات تعريف ارتباط وفقًا لسياساتها الخاصة. راجع سياسات الخصوصية الخاصة بها لمزيد من التفاصيل.",
      ],
    },
    th: {
      title: "นโยบายคุกกี้",
      body: [
        "เว็บไซต์นี้ใช้คุกกี้และเทคโนโลยีที่คล้ายกันเพื่อบันทึกฟังก์ชันที่จำเป็น เช่น การตั้งค่าภาษาและสถานะการเข้าสู่ระบบ รวมถึงสถิติแบบรวมเพื่อปรับปรุงบริการ",
        "คุณสามารถปฏิเสธหรือลบคุกกี้ได้ผ่านการตั้งค่าเบราว์เซอร์ แต่ฟังก์ชันบางอย่าง (เช่น การคงสถานะเข้าสู่ระบบและการตั้งค่าภาษา) อาจใช้งานไม่ได้ตามปกติ",
        "บริการของบุคคลที่สาม (เช่น ผู้ให้บริการเข้าสู่ระบบและเครื่องมือสถิติ) อาจตั้งค่าคุกกี้ตามนโยบายของตนเอง โปรดดูนโยบายความเป็นส่วนตัวของบริการเหล่านั้นสำหรับรายละเอียด",
      ],
    },
    es: {
      title: "Política de cookies",
      body: [
        "Utilizamos cookies y tecnologías similares para guardar funciones necesarias, como tu preferencia de idioma y tu estado de sesión, así como para estadísticas agregadas que nos ayudan a mejorar los servicios.",
        "Puedes rechazar o eliminar las cookies desde la configuración de tu navegador, pero algunas funciones (como mantener la sesión iniciada y la preferencia de idioma) podrían dejar de funcionar correctamente.",
        "Los servicios de terceros (como los proveedores de inicio de sesión y las herramientas de análisis) pueden establecer cookies según sus propias políticas. Consulta sus políticas de privacidad para más detalles.",
      ],
    },
    fr: {
      title: "Politique relative aux cookies",
      body: [
        "Nous utilisons des cookies et des technologies similaires pour conserver des fonctions nécessaires telles que votre préférence de langue et votre état de connexion, ainsi que pour des statistiques agrégées visant à améliorer nos services.",
        "Vous pouvez refuser ou supprimer les cookies via les paramètres de votre navigateur, mais certaines fonctionnalités (comme le maintien de la connexion ou la préférence de langue) pourraient alors ne plus fonctionner correctement.",
        "Les services tiers (tels que les fournisseurs de connexion et les outils d'analyse) peuvent définir des cookies selon leurs propres politiques. Consultez leurs politiques de confidentialité pour plus de détails.",
      ],
    },
  },
  "affiliate-disclosure": {
    "zh-CN": {
      title: "Affiliate 披露",
      body: [
        "本站部分平台链接为 Affiliate 合作链接：你通过该链接注册或交易时，本站可能获得合作方支付的佣金，你无需为此支付额外费用。",
        "Affiliate 关系不影响平台的排序与介绍内容；点击量与真实注册、充值、佣金分别统计，不把点击量伪装成转化，不伪造佣金收入。",
        "真实注册、充值与佣金数据仅在合作方回传或提供报表时记录；具体合作条款以各平台官方说明为准。",
      ],
    },
    "zh-TW": {
      title: "Affiliate 披露",
      body: [
        "本站部分平台連結為 Affiliate 合作連結：你透過該連結註冊或交易時，本站可能獲得合作方支付的佣金，你無需為此支付額外費用。",
        "Affiliate 關係不影響平台的排序與介紹內容；點擊量與真實註冊、儲值、佣金分別統計，不把點擊量偽裝成轉化，不偽造佣金收入。",
        "真實註冊、儲值與佣金數據僅在合作方回傳或提供報表時記錄；具體合作條款以各平台官方說明為準。",
      ],
    },
    en: {
      title: "Affiliate Disclosure",
      body: [
        "Some platform links on this site are affiliate links: when you register or trade through such a link, we may receive a commission paid by the partner. You do not pay any extra fee for this.",
        "Affiliate relationships do not affect platform ordering or descriptions. Clicks, real registrations, deposits and commissions are counted separately — clicks are never presented as conversions, and commission income is never fabricated.",
        "Real registration, deposit and commission data is recorded only when a partner reports it back or provides statements. The specific terms of each partnership are as stated by the respective platform.",
      ],
    },
    ko: {
      title: "제휴(Affiliate) 고지",
      body: [
        "본 사이트의 일부 플랫폼 링크는 제휴(Affiliate) 링크입니다. 해당 링크를 통해 가입하거나 거래하면 당사는 파트너가 지급하는 수수료를 받을 수 있습니다. 귀하가 추가로 비용을 부담하지는 않습니다.",
        "제휴 관계는 플랫폼의 순서나 소개 내용에 영향을 주지 않습니다. 클릭 수와 실제 가입, 입금, 수수료는 별도로 집계되며, 클릭 수를 전환으로 위장하거나 수수료 수익을 조작하지 않습니다.",
        "실제 가입, 입금 및 수수료 데이터는 파트너가 회신하거나 보고서를 제공할 때만 기록됩니다. 구체적인 제휴 조건은 각 플랫폼의 공식 안내에 따릅니다.",
      ],
    },
    ja: {
      title: "アフィリエイト開示",
      body: [
        "本サイトの一部のプラットフォームリンクはアフィリエイト提携リンクです。そのリンク経由で登録または取引をした場合、当サイトは提携先から手数料を受け取る場合があります。そのためにあなたが追加の費用を負担することはありません。",
        "アフィリエイト関係は、プラットフォームの並び順や紹介内容に影響しません。クリック数と実際の登録、入金、手数料はそれぞれ別々に集計され、クリック数をコンバージョンとして偽ったり、手数料収入を捏造したりすることはありません。",
        "実際の登録、入金、手数料のデータは、提携先から報告またはレポートが提供された場合にのみ記録されます。具体的な提携条件は、各プラットフォームの公式説明に準じます。",
      ],
    },
    ar: {
      title: "الإفصاح عن الشراكة التابعة",
      body: [
        "بعض روابط المنصات على هذا الموقع هي روابط تابعة (Affiliate): عندما تسجل أو تتداول عبر هذا الرابط، قد نتلقى عمولة يدفعها الشريك، دون أن تدفع أنت أي رسوم إضافية.",
        "لا تؤثر علاقات الشراكة التابعة على ترتيب المنصات أو أوصافها. ويتم احتساب النقرات والتسجيلات الحقيقية والإيداعات والعمولات بشكل منفصل — فلا يتم تقديم النقرات على أنها تحويلات، ولا يتم اختلاق دخل العمولات.",
        "يتم تسجيل بيانات التسجيل والإيداع والعمولات الحقيقية فقط عندما يرسل الشريك تقريرًا أو يقدم كشوفات. وتخضع الشروط المحددة لكل شراكة لما تعلنه كل منصة رسميًا.",
      ],
    },
    th: {
      title: "การเปิดเผย Affiliate",
      body: [
        "ลิงก์แพลตฟอร์มบางส่วนในเว็บไซต์นี้เป็นลิงก์ Affiliate: เมื่อคุณสมัครหรือซื้อขายผ่านลิงก์ดังกล่าว เว็บไซต์นี้อาจได้รับค่าคอมมิชชันจากพันธมิตร โดยคุณไม่ต้องจ่ายค่าธรรมเนียมเพิ่มเติม",
        "ความสัมพันธ์แบบ Affiliate ไม่มีผลต่อการจัดลำดับหรือเนื้อหาแนะนำของแพลตฟอร์ม จำนวนคลิก การสมัครจริง การฝากเงิน และค่าคอมมิชชันจะนับแยกกัน ไม่มีการนำจำนวนคลิกมาแอบอ้างว่าเป็นการแปลง และไม่มีการปลอมแปลงรายได้ค่าคอมมิชชัน",
        "ข้อมูลการสมัคร การฝากเงิน และค่าคอมมิชชันจริงจะถูกบันทึกเฉพาะเมื่อพันธมิตรส่งข้อมูลกลับหรือให้รายงานเท่านั้น เงื่อนไขความร่วมมือเฉพาะให้ยึดตามคำชี้แจงอย่างเป็นทางการของแต่ละแพลตฟอร์ม",
      ],
    },
    es: {
      title: "Divulgación de afiliación",
      body: [
        "Algunos enlaces de plataformas de este sitio son enlaces de afiliación: cuando te registras o operas a través de uno de ellos, es posible que recibamos una comisión pagada por el socio. No pagas ninguna tarifa adicional por ello.",
        "Las relaciones de afiliación no afectan al orden ni a las descripciones de las plataformas. Los clics, los registros reales, los depósitos y las comisiones se cuentan por separado: los clics nunca se presentan como conversiones ni se fabrican ingresos por comisiones.",
        "Los datos reales de registro, depósito y comisión solo se registran cuando el socio los comunica o proporciona informes. Las condiciones específicas de cada colaboración son las indicadas oficialmente por cada plataforma.",
      ],
    },
    fr: {
      title: "Divulgation d'affiliation",
      body: [
        "Certains liens de plateformes sur ce site sont des liens d'affiliation : lorsque vous vous inscrivez ou tradez via un tel lien, nous pouvons recevoir une commission versée par le partenaire. Vous ne payez aucuns frais supplémentaires pour cela.",
        "Les relations d'affiliation n'influent ni sur l'ordre ni sur les descriptions des plateformes. Les clics, les inscriptions réelles, les dépôts et les commissions sont comptés séparément — les clics ne sont jamais présentés comme des conversions, et les revenus de commissions ne sont jamais inventés.",
        "Les données réelles d'inscription, de dépôt et de commission ne sont enregistrées que lorsque le partenaire les communique ou fournit des relevés. Les conditions spécifiques de chaque partenariat sont celles indiquées officiellement par chaque plateforme.",
      ],
    },
  },
  disclaimer: {
    "zh-CN": {
      title: "免责声明",
      body: [
        "本站内容按“现状”提供，不对准确性、完整性、及时性或适用性作任何明示或暗示保证；平台信息、价格与数据可能随时变化，请以官方渠道为准。",
        "因使用本站内容、第三方平台或外链服务而产生的任何损失，本站在法律允许的最大范围内不承担责任。",
        "本站不提供任何收益承诺；涉及加密资产与博彩的内容请结合本页“风险披露”与所在地区法律审慎判断。",
      ],
    },
    "zh-TW": {
      title: "免責聲明",
      body: [
        "本站內容按「現狀」提供，不對準確性、完整性、及時性或適用性作任何明示或暗示保證；平台資訊、價格與數據可能隨時變化，請以官方管道為準。",
        "因使用本站內容、第三方平台或外部連結服務而產生的任何損失，本站在法律允許的最大範圍內不承擔責任。",
        "本站不提供任何收益承諾；涉及加密資產與博彩的內容請結合本頁「風險披露」與所在地區法律審慎判斷。",
      ],
    },
    en: {
      title: "Disclaimer",
      body: [
        "Content on this site is provided 'as is', without any express or implied warranty as to its accuracy, completeness, timeliness or fitness for a particular purpose. Platform information, prices and data may change at any time — please rely on official channels.",
        "To the maximum extent permitted by law, this site is not liable for any loss arising from the use of its content, third-party platforms or external services.",
        "This site makes no promise of returns. For content involving crypto assets and gambling, please judge carefully with reference to the 'Risk Disclosure' on this page and the laws of your region.",
      ],
    },
    ko: {
      title: "면책 조항",
      body: [
        "본 사이트의 콘텐츠는 '있는 그대로' 제공되며, 정확성, 완전성, 적시성 또는 적합성에 대해 명시적 또는 묵시적 보증을 하지 않습니다. 플랫폼 정보, 가격 및 데이터는 언제든지 변경될 수 있으므로 공식 채널을 확인해 주세요.",
        "본 사이트 콘텐츠, 제3자 플랫폼 또는 외부 서비스 이용으로 인해 발생한 어떠한 손실에 대해서도, 본 사이트는 법률이 허용하는 최대 범위 내에서 책임지지 않습니다.",
        "본 사이트는 어떠한 수익도 보장하지 않습니다. 암호화폐 및 도박 관련 콘텐츠는 본 페이지의 '위험 고지'와 거주 지역의 법률을 함께 참고하여 신중하게 판단해 주세요.",
      ],
    },
    ja: {
      title: "免責事項",
      body: [
        "本サイトのコンテンツは「現状有姿」で提供され、その正確性、完全性、適時性、適合性について、明示または黙示のいかなる保証も行いません。プラットフォーム情報、価格、データは随時変更される場合がありますので、公式チャンネルでご確認ください。",
        "本サイトのコンテンツ、第三者プラットフォーム、または外部サービスの利用により生じたいかなる損失についても、本サイトは法律で認められる最大限の範囲において責任を負いません。",
        "本サイトは、いかなる収益も保証しません。暗号資産やギャンブルに関するコンテンツについては、本ページの「リスク開示」と居住地域の法律を踏まえて慎重にご判断ください。",
      ],
    },
    ar: {
      title: "إخلاء المسؤولية",
      body: [
        "يُقدم محتوى هذا الموقع 'كما هو'، دون أي ضمان صريح أو ضمني بشأن دقته أو اكتماله أو حداثته أو ملاءمته. وقد تتغير معلومات المنصات والأسعار والبيانات في أي وقت — يرجى الاعتماد على القنوات الرسمية.",
        "إلى أقصى حد يسمح به القانون، لا يتحمل هذا الموقع أي مسؤولية عن أي خسارة ناتجة عن استخدام محتواه أو منصات الطرف الثالث أو الخدمات الخارجية.",
        "لا يقدم هذا الموقع أي وعد بالعوائد. وبالنسبة للمحتوى المتعلق بالأصول المشفرة والمقامرة، يرجى الحكم بحذر بالرجوع إلى 'الإفصاح عن المخاطر' في هذه الصفحة وقوانين منطقتك.",
      ],
    },
    th: {
      title: "ข้อจำกัดความรับผิด",
      body: [
        "เนื้อหาในเว็บไซต์นี้ให้ไว้ตามสภาพ 'ตามที่เป็นอยู่' โดยไม่มีการรับประกันใดๆ ทั้งโดยชัดแจ้งหรือโดยนัยเกี่ยวกับความถูกต้อง ความครบถ้วน ความทันเวลา หรือความเหมาะสม ข้อมูลแพลตฟอร์ม ราคา และข้อมูลอาจเปลี่ยนแปลงได้ตลอดเวลา โปรดยึดตามช่องทางทางการ",
        "สำหรับความสูญเสียใดๆ ที่เกิดจากการใช้เนื้อหาในเว็บไซต์นี้ แพลตฟอร์มภายนอก หรือบริการลิงก์ภายนอก เว็บไซต์นี้จะไม่รับผิดชอบภายในขอบเขตสูงสุดที่กฎหมายอนุญาต",
        "เว็บไซต์นี้ไม่มีการรับประกันผลตอบแทนใดๆ สำหรับเนื้อหาที่เกี่ยวกับสินทรัพย์คริปโตและการพนัน โปรดพิจารณาอย่างรอบคอบโดยอ้างอิง 'การเปิดเผยความเสี่ยง' ในหน้านี้และกฎหมายในพื้นที่ของคุณ",
      ],
    },
    es: {
      title: "Aviso legal",
      body: [
        "El contenido de este sitio se ofrece «tal cual», sin ninguna garantía expresa o implícita sobre su exactitud, integridad, actualidad o idoneidad. La información, los precios y los datos de las plataformas pueden cambiar en cualquier momento: consulta los canales oficiales.",
        "En la máxima medida permitida por la ley, este sitio no se hace responsable de ninguna pérdida derivada del uso de su contenido, de plataformas de terceros o de servicios externos.",
        "Este sitio no promete ningún rendimiento. En el caso del contenido relacionado con criptoactivos y juegos de azar, valora con prudencia teniendo en cuenta la «Divulgación de riesgos» de esta página y las leyes de tu región.",
      ],
    },
    fr: {
      title: "Avertissement",
      body: [
        "Le contenu de ce site est fourni « tel quel », sans aucune garantie expresse ou implicite quant à son exactitude, son exhaustivité, son actualité ou son adéquation. Les informations, prix et données des plateformes peuvent changer à tout moment — veuillez vous référer aux canaux officiels.",
        "Dans la limite maximale autorisée par la loi, ce site décline toute responsabilité pour toute perte résultant de l'utilisation de son contenu, de plateformes tierces ou de services externes.",
        "Ce site ne promet aucun rendement. Pour les contenus liés aux crypto-actifs et aux jeux d'argent, veuillez juger avec prudence en vous référant à la « Divulgation des risques » de cette page et aux lois de votre région.",
      ],
    },
  },
};

/**
 * 法律页取文：优先读 `cms_article_translations` 已发布行（后台可编辑），
 * 无行、无库或查询失败时回退本文件九语言全文。标题与正文须同时取到、
 * 正文按空行切出至少一段才算命中，否则同样回退（避免只取到空标题）。
 * F2 N13（2026-11-28）：slug 不再只限内置 7 个——后台在「文章 CMS」
 * 新建分类为 `legal` 的文章（slug 任意）并发布翻译后，即成为
 * 新法律页（/legal/<slug>），无需改代码；无内置文案且无文章的 slug 返回 null。
 */
export async function getLegalContent(
  db: D1Like | null,
  slug: string,
  locale: Locale,
): Promise<LegalPageContent | null> {
  const builtin = (LEGAL_CONTENT as Record<string, Record<Locale, LegalPageContent>>)[slug];
  const fallback = builtin ? (builtin[locale] ?? builtin.en) : null;
  if (db) {
    try {
      const row = await db
        .prepare(
          `SELECT a.slug AS a_slug, t.h1 AS t_h1, t.body_markdown AS t_body
             FROM cms_articles a
             LEFT JOIN cms_article_translations t
               ON t.article_id = a.id AND t.locale = ? AND t.status = 'published'
            WHERE a.slug = ? AND a.status = 'published' AND a.deleted_at IS NULL`,
        )
        .bind(locale, slug)
        .first<{ a_slug: string | null; t_h1: string | null; t_body: string | null }>();
      const tTitle = (row?.t_h1 ?? "").trim();
      const tBody = (row?.t_body ?? "")
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (tTitle && tBody.length > 0) return { title: tTitle, body: tBody };
      // 内置 slug：只有已发布翻译行才覆盖；草稿/无行一律回内置全文，
      // 不取文章原文（文章原文只是翻译的源文本，不是法律页正文）。
      if (builtin) return fallback;
      if (row) {
        // 动态 slug（后台新增的 legal 文章）：当前语言无已发布翻译时，
        // 回退英文翻译，再回退 zh-CN 翻译行（合并时旧原文已提升为 zh-CN 行）。
        const enRow = await db
          .prepare(
            `SELECT t.h1 AS t_h1, t.body_markdown AS t_body
               FROM cms_articles a
               LEFT JOIN cms_article_translations t
                 ON t.article_id = a.id AND t.locale = 'en' AND t.status = 'published'
              WHERE a.slug = ? AND a.status = 'published' AND a.deleted_at IS NULL`,
          )
          .bind(slug)
          .first<{ t_h1: string | null; t_body: string | null }>();
        const enTitle = (enRow?.t_h1 ?? "").trim();
        const enBody = (enRow?.t_body ?? "")
          .split(/\n\s*\n/)
          .map((p) => p.trim())
          .filter(Boolean);
        if (enTitle && enBody.length > 0) return { title: enTitle, body: enBody };
        const zhRow = await db
          .prepare(
            `SELECT t.h1 AS t_h1, t.body_markdown AS t_body
               FROM cms_articles a
               LEFT JOIN cms_article_translations t
                 ON t.article_id = a.id AND t.locale = 'zh-CN' AND t.status = 'published'
              WHERE a.slug = ? AND a.status = 'published' AND a.deleted_at IS NULL`,
          )
          .bind(slug)
          .first<{ t_h1: string | null; t_body: string | null }>();
        const zhTitle = (zhRow?.t_h1 ?? "").trim();
        const zhBody = (zhRow?.t_body ?? "")
          .split(/\n\s*\n/)
          .map((p) => p.trim())
          .filter(Boolean);
        if (zhTitle && zhBody.length > 0) return { title: zhTitle, body: zhBody };
      }
    } catch {
      // 查询失败时回退内置全文，前台不崩。
    }
  }
  return fallback;
}

/** 全部法律页 slug：内置 7 个 + 后台新增的 `legal` 分类已发布文章。 */
export async function getLegalSlugs(db: D1Like | null): Promise<string[]> {
  const slugs: string[] = [...LEGAL_PAGE_SLUGS];
  if (db) {
    try {
      const { results } = await db
        .prepare(
          "SELECT DISTINCT slug FROM cms_articles WHERE category = 'legal' AND status = 'published' AND deleted_at IS NULL",
        )
        .all<{ slug: string }>();
      for (const r of results ?? []) {
        const s = (r.slug ?? "").trim();
        if (s && !slugs.includes(s)) slugs.push(s);
      }
    } catch {
      // 查询失败时只用内置 slug。
    }
  }
  return slugs;
}

/**
 * 页尾「其他法律页面」导航的标题表：一次查询取回全部法律页的已发布译名，
 * 有行用表里的、无行用内置标题（与 getLegalContent 同一回退口径）。
 * 动态 slug（后台新增的 legal 分类文章）同样收录：当前语言无翻译时
 * 回退英文翻译，再回退 zh-CN 翻译行（合并时旧原文已提升为 zh-CN 行）。
 */
export async function getLegalTitles(
  db: D1Like | null,
  locale: Locale,
): Promise<Record<string, string>> {
  const titles: Record<string, string> = {};
  for (const slug of LEGAL_PAGE_SLUGS) {
    titles[slug] = LEGAL_CONTENT[slug][locale]?.title ?? LEGAL_CONTENT[slug].en?.title ?? slug;
  }
  if (db) {
    try {
      const { results } = await db
        .prepare(
          `SELECT a.slug AS slug,
                  t.h1 AS t_h1, te.h1 AS te_h1, tz.h1 AS tz_h1
             FROM cms_articles a
             LEFT JOIN cms_article_translations t
               ON t.article_id = a.id AND t.locale = ? AND t.status = 'published'
             LEFT JOIN cms_article_translations te
               ON te.article_id = a.id AND te.locale = 'en' AND te.status = 'published'
             LEFT JOIN cms_article_translations tz
               ON tz.article_id = a.id AND tz.locale = 'zh-CN' AND tz.status = 'published'
            WHERE a.status = 'published' AND a.deleted_at IS NULL
              AND (a.category = 'legal' OR a.slug IN (${LEGAL_PAGE_SLUGS.map(() => "?").join(", ")}))`,
        )
        .bind(locale, ...LEGAL_PAGE_SLUGS)
        .all<{ slug: string; t_h1: string | null; te_h1: string | null; tz_h1: string | null }>();
      for (const r of results ?? []) {
        if (!r.slug) continue;
        const isBuiltin = (LEGAL_PAGE_SLUGS as readonly string[]).includes(r.slug);
        // 内置页：只有当前语言已发布翻译才覆盖内置标题；草稿/无行时用内置标题，
        // 不取文章原文（文章原文只是翻译的源文本）。
        // 动态页（后台新增的 legal 文章）：当前语言 → en 翻译 → zh-CN 翻译。
        const title = isBuiltin
          ? (r.t_h1 ?? "").trim()
          : (r.t_h1 ?? "").trim() || (r.te_h1 ?? "").trim() || (r.tz_h1 ?? "").trim();
        if (title) titles[r.slug] = title;
      }
    } catch {
      // 查询失败时用内置标题，前台不崩。
    }
  }
  return titles;
}

/* ------------------------------------------------------------------ */
/* 页脚法律标题跨请求缓存（页面缓存 2026-12-01，page-cache lane）         */
/* 只缓存根布局页脚用的标题 Map；法律页正文仍由 legal/[page]/page.tsx    */
/* force-dynamic 每请求直读（不受本缓存影响，改完发布立即生效）。原函数   */
/* getLegalTitles 保留原签名（测试传内存 D1 依赖它）。revalidate 60 与    */
/* 布局 revalidate=60 同口径；标签 layout-data，后台写接口 revalidateHome() */
/* 内 revalidateTag 立即失效。法律翻译发布接口目前不调 revalidateHome，  */
/* 页脚标题最迟 60 秒同步（在布局已声明的 60 秒陈旧窗口内），正文不受影响。*/
/* ------------------------------------------------------------------ */

/** 法律标题 Map（跨请求 60 秒缓存，layout-data 标签）。 */
export const getCachedLegalTitles = unstable_cache(
  async (locale: Locale): Promise<Record<string, string>> => getLegalTitles(getDb(), locale),
  ["layout-legal-titles"],
  { tags: ["layout-data"], revalidate: 60 },
);
