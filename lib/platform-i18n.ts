/**
 * JB8.ai — 平台描述多语言翻译表（A 组，V3.8 本地化修复，2026-11-25）。
 *
 * 根因：D1 `platforms.description` 与 `lib/data/platforms.ts` 种子描述只有中文，
 * `platform_translations` 种子行也只有 zh-CN；`lib/content.ts` 在非中文语言下
 * 无已发布翻译行时直接回退中文原文，导致 /en/apps、/ko/apps 等全站出现中文描述。
 *
 * 本表是种子中文描述的直译（翻译，不是新编数据；平台事实、名称、链接均不动）。
 * 优先级见 `localizePlatformDescription`：D1 已发布翻译行 > 本表对应语言 >
 * 本表英文（非中文语言的兜底）> 中文原文。后台一旦为某语言发布正式翻译，
 * 即自动优先于本表，无需改代码。
 *
 * 多语言后台化（F 组，2026-11-27，database/migration-013-platform-i18n-seed.sql）：
 * 本表 30 家 × 7 语言的全部内容已逐行转录进 D1 `platform_translations`
 * （status='published'，INSERT OR IGNORE，库里已有的 zh-CN / ar 行未被覆盖），
 * 前台读取是 DB 优先（`lib/content.ts` mapPlatformRow：已发布翻译行 >
 * 本函数）。本文件自此只作回退层保留：迁移 013 未应用的旧库、以及后台
 * 新增平台（无翻译行、无本表条目）仍靠它兜底；不要删除本文件，也不要
 * 在此继续追加新平台的翻译——新翻译一律走后台 /admin/platforms 翻译面板
 * 写进 platform_translations。
 *
 * zh-TW 不在本表：与 zh-CN 共用原文（与站内其他中文内容现行口径一致）。
 * `Cwallet（1000X）`等品牌名按需求书原文保留，不做翻译。
 */
import type { Locale } from "./i18n";

/** 非中文语言才查本表；中文语言直接用原文。 */
export function isChineseLocale(locale: Locale): boolean {
  return locale.startsWith("zh");
}

/**
 * 平台 slug -> 各语言描述。键为 `locales/*.json` 的语言码（不含 zh-CN/zh-TW）。
 * 每个值都是对种子中文描述的直译。
 */
export const PLATFORM_DESCRIPTION_I18N: Record<
  string,
  Partial<Record<Exclude<Locale, "zh-CN" | "zh-TW">, string>>
> = {
  binance: {
    en: "One of the largest crypto trading platforms in the world, offering spot and derivatives trading with a multilingual interface.",
    ko: "세계 최대 규모의 암호화폐 거래 플랫폼 중 하나로, 현물 및 파생상품 거래를 다국어 인터페이스로 제공합니다.",
    ja: "世界最大級の暗号資産取引プラットフォームの一つで、現物取引やデリバティブ取引を多言語インターフェースで提供しています。",
    ar: "واحدة من أكبر منصات تداول العملات الرقمية في العالم، تقدم التداول الفوري والمشتقات بواجهة متعددة اللغات.",
    th: "หนึ่งในแพลตฟอร์มเทรดคริปโตที่ใหญ่ที่สุดในโลก ให้บริการเทรดสปอตและอนุพันธ์พร้อมอินเทอร์เฟซหลายภาษา",
    es: "Una de las plataformas de trading de criptomonedas más grandes del mundo, con trading al contado y de derivados en varios idiomas.",
    fr: "L'une des plus grandes plateformes de trading de crypto-actifs au monde, avec du trading au comptant et sur dérivés dans plusieurs langues.",
  },
  okx: {
    en: "A crypto platform offering spot and derivatives trading plus Web3 wallet services, covering markets worldwide.",
    ko: "현물 및 파생상품 거래와 Web3 지갑 서비스를 제공하는 암호화폐 플랫폼으로, 전 세계 여러 시장에 진출해 있습니다.",
    ja: "現物取引、デリバティブ取引、Web3ウォレットサービスを提供する暗号資産プラットフォームで、世界の多くの市場をカバーしています。",
    ar: "منصة عملات رقمية تقدم التداول الفوري والمشتقات وخدمات محفظة Web3، وتغطي أسواقًا عديدة حول العالم.",
    th: "แพลตฟอร์มคริปโตที่ให้บริการเทรดสปอต อนุพันธ์ และกระเป๋า Web3 ครอบคลุมหลายตลาดทั่วโลก",
    es: "Plataforma cripto con trading al contado y de derivados, además de billetera Web3, presente en mercados de todo el mundo.",
    fr: "Plateforme crypto proposant du trading au comptant, des dérivés et un portefeuille Web3, présente sur de nombreux marchés dans le monde.",
  },
  bybit: {
    en: "A crypto exchange known for derivatives trading, also offering spot trading and wealth-management services.",
    ko: "파생상품 거래로 잘 알려진 암호화폐 거래 플랫폼으로, 현물 거래와 자산관리 서비스도 제공합니다.",
    ja: "デリバティブ取引に強みを持つ暗号資産取引プラットフォームで、現物取引や資産運用サービスも提供しています。",
    ar: "منصة تداول عملات رقمية معروفة بتداول المشتقات، وتقدم أيضًا التداول الفوري وخدمات إدارة الثروات.",
    th: "แพลตฟอร์มเทรดคริปโตที่โดดเด่นด้านอนุพันธ์ พร้อมบริการเทรดสปอตและการบริหารสินทรัพย์",
    es: "Exchange de criptomonedas destacado en derivados, que también ofrece trading al contado y servicios de gestión patrimonial.",
    fr: "Plateforme d'échange crypto réputée pour les dérivés, proposant aussi du trading au comptant et des services de gestion de patrimoine.",
  },
  coinbase: {
    en: "A US-listed crypto exchange offering spot trading and custody services, with a strong compliance record.",
    ko: "미국 상장 암호화폐 거래 플랫폼으로, 현물 거래와 수탁 서비스를 제공하며 규제 준수 수준이 높습니다.",
    ja: "米国上場の暗号資産取引プラットフォームで、現物取引やカストディサービスを提供し、コンプライアンス水準が高いです。",
    ar: "منصة تداول عملات رقمية مدرجة في الولايات المتحدة، تقدم التداول الفوري وخدمات الحفظ، وبمستوى عالٍ من الامتثال.",
    th: "แพลตฟอร์มเทรดคริปโตที่จดทะเบียนในสหรัฐอเมริกา ให้บริการเทรดสปอตและการรับฝากสินทรัพย์ พร้อมมาตรฐานการปฏิบัติตามกฎระเบียบที่สูง",
    es: "Exchange de criptomonedas que cotiza en EE. UU., con trading al contado y servicios de custodia, y un alto nivel de cumplimiento normativo.",
    fr: "Plateforme d'échange crypto cotée aux États-Unis, proposant du trading au comptant et des services de conservation, avec un haut niveau de conformité.",
  },
  kraken: {
    en: "A long-established crypto exchange offering spot and futures trading to users worldwide.",
    ko: "오래된 암호화폐 거래 플랫폼으로, 전 세계 사용자에게 현물 및 선물 거래 서비스를 제공합니다.",
    ja: "歴史のある暗号資産取引プラットフォームで、世界中のユーザーに現物取引や先物取引を提供しています。",
    ar: "منصة تداول عملات رقمية عريقة تقدم التداول الفوري والعقود الآجلة للمستخدمين حول العالم.",
    th: "แพลตฟอร์มเทรดคริปโตที่ก่อตั้งมาอย่างยาวนาน ให้บริการเทรดสปอตและฟิวเจอร์สแก่ผู้ใช้ทั่วโลก",
    es: "Exchange de criptomonedas con larga trayectoria que ofrece trading al contado y de futuros a usuarios de todo el mundo.",
    fr: "Plateforme d'échange crypto de longue date, proposant du trading au comptant et des contrats à terme aux utilisateurs du monde entier.",
  },
  upbit: {
    en: "One of South Korea's leading crypto exchanges, offering spot trading in a wide range of crypto assets.",
    ko: "한국의 주요 암호화폐 거래 플랫폼 중 하나로, 다양한 암호화폐의 현물 거래 서비스를 제공합니다.",
    ja: "韓国を代表する暗号資産取引プラットフォームの一つで、様々な暗号資産の現物取引サービスを提供しています。",
    ar: "واحدة من منصات تداول العملات الرقمية الرئيسية في كوريا الجنوبية، تقدم التداول الفوري لمجموعة واسعة من العملات الرقمية.",
    th: "หนึ่งในแพลตฟอร์มเทรดคริปโตชั้นนำของเกาหลีใต้ ให้บริการเทรดสปอตสำหรับคริปโตหลากหลายสกุล",
    es: "Uno de los principales exchanges de criptomonedas de Corea del Sur, con trading al contado de una amplia variedad de criptoactivos.",
    fr: "L'une des principales plateformes d'échange crypto de Corée du Sud, proposant du trading au comptant sur un large éventail de crypto-actifs.",
  },
  bitget: {
    en: "A crypto exchange offering spot, futures and copy trading to users worldwide.",
    ko: "전 세계 사용자에게 현물, 선물, 카피 트레이딩 서비스를 제공하는 암호화폐 거래 플랫폼입니다.",
    ja: "世界中のユーザーに現物取引、先物取引、コピートレードを提供する暗号資産取引プラットフォームです。",
    ar: "منصة تداول عملات رقمية تقدم التداول الفوري والعقود والتداول بالنسخ للمستخدمين حول العالم.",
    th: "แพลตฟอร์มเทรดคริปโตที่ให้บริการเทรดสปอต สัญญา และคัดลอกการเทรดแก่ผู้ใช้ทั่วโลก",
    es: "Exchange de criptomonedas con trading al contado, de futuros y copy trading para usuarios de todo el mundo.",
    fr: "Plateforme d'échange crypto proposant du trading au comptant, des contrats à terme et du copy trading aux utilisateurs du monde entier.",
  },
  kucoin: {
    en: "A crypto exchange with a wide range of listed coins, offering spot and futures trading.",
    ko: "상장 코인이 다양한 암호화폐 거래 플랫폼으로, 현물 및 선물 등 다양한 거래 서비스를 제공합니다.",
    ja: "上場銘柄が豊富な暗号資産取引プラットフォームで、現物取引や先物取引など多様なサービスを提供しています。",
    ar: "منصة تداول عملات رقمية تضم تشكيلة واسعة من العملات المدرجة، وتقدم التداول الفوري والعقود.",
    th: "แพลตฟอร์มเทรดคริปโตที่มีเหรียญให้เลือกหลากหลาย ให้บริการเทรดสปอตและสัญญา",
    es: "Exchange de criptomonedas con una amplia variedad de monedas listadas, que ofrece trading al contado y de futuros.",
    fr: "Plateforme d'échange crypto avec un large choix de cryptomonnaies listées, proposant du trading au comptant et à terme.",
  },
  "gate-io": {
    en: "A crypto exchange offering spot, futures and wealth-management services, with a large selection of listed assets.",
    ko: "현물, 선물, 자산관리 서비스를 제공하는 암호화폐 거래 플랫폼으로, 상장 자산 종류가 많습니다.",
    ja: "現物取引、先物取引、資産運用サービスを提供する暗号資産取引プラットフォームで、上場資産の種類が豊富です。",
    ar: "منصة تداول عملات رقمية تقدم التداول الفوري والعقود وإدارة الثروات، مع تشكيلة كبيرة من الأصول المدرجة.",
    th: "แพลตฟอร์มเทรดคริปโตที่ให้บริการเทรดสปอต สัญญา และการบริหารสินทรัพย์ โดยมีสินทรัพย์ให้เลือกมากมาย",
    es: "Exchange de criptomonedas con trading al contado, de futuros y gestión patrimonial, y una gran variedad de activos listados.",
    fr: "Plateforme d'échange crypto proposant du trading au comptant, des contrats à terme et de la gestion de patrimoine, avec un grand choix d'actifs listés.",
  },
  cwallet: {
    en: "A crypto platform offering wallet and trading services, listed in the requirements as Cwallet (1000X).",
    ko: "지갑 및 거래 서비스를 제공하는 암호화폐 플랫폼으로, 요구사항 문서에는 Cwallet(1000X)으로 표기되어 있습니다.",
    ja: "ウォレットと取引サービスを提供する暗号資産プラットフォームで、要件書では Cwallet（1000X）と記載されています。",
    ar: "منصة عملات رقمية تقدم خدمات المحفظة والتداول، ومُدرجة في وثيقة المتطلبات باسم Cwallet (1000X).",
    th: "แพลตฟอร์มคริปโตที่ให้บริการกระเป๋าและการเทรด โดยระบุไว้ในเอกสารความต้องการว่า Cwallet (1000X)",
    es: "Plataforma cripto con servicios de billetera y trading, identificada en los requisitos como Cwallet (1000X).",
    fr: "Plateforme crypto proposant des services de portefeuille et de trading, désignée dans le cahier des charges comme Cwallet (1000X).",
  },
  "1inch": {
    en: "A decentralized exchange aggregator that pools liquidity across DEXs to help users find better swap routes.",
    ko: "탈중앙화 거래 애그리게이터로, 여러 탈중앙화 거래소의 유동성을 모아 사용자에게 더 나은 교환 경로를 찾아줍니다.",
    ja: "分散型取引所アグリゲーターで、複数のDEXの流動性を集約し、ユーザーにより良いスワップルートを見つけます。",
    ar: "مجمّع تداول لامركزي يجمع السيولة من عدة منصات لامركزية لمساعدة المستخدمين على إيجاد أفضل مسارات المبادلة.",
    th: "ตัวรวบรวมการเทรดแบบกระจายศูนย์ที่รวมสภาพคล่องจาก DEX หลายแห่ง เพื่อช่วยให้ผู้ใช้หาเส้นทางการแลกเปลี่ยนที่ดีกว่า",
    es: "Agregador de exchanges descentralizados que reúne la liquidez de varios DEX para ayudar a encontrar mejores rutas de intercambio.",
    fr: "Agrégateur d'échanges décentralisés qui regroupe la liquidité de plusieurs DEX pour aider à trouver de meilleurs itinéraires d'échange.",
  },
  pancakeswap: {
    en: "An automated market maker DEX that started on BNB Chain, offering swaps and liquidity services.",
    ko: "BNB Chain에서 시작된 자동화 마켓 메이커 기반 탈중앙화 거래소로, 교환 및 유동성 서비스를 제공합니다.",
    ja: "BNB Chain発の自動マーケットメイカー型分散型取引所で、スワップと流動性提供サービスを提供しています。",
    ar: "منصة تداول لامركزية تعتمد على صانع السوق الآلي، انطلقت من BNB Chain، وتقدم خدمات المبادلة والسيولة.",
    th: "แพลตฟอร์มเทรดกระจายศูนย์แบบ AMM ที่เริ่มต้นบน BNB Chain ให้บริการแลกเปลี่ยนและสภาพคล่อง",
    es: "DEX de creador de mercado automatizado originado en BNB Chain, con servicios de intercambio y liquidez.",
    fr: "DEX à teneur de marché automatisé né sur BNB Chain, proposant des échanges et des services de liquidité.",
  },
  gmx: {
    en: "A decentralized perpetuals exchange where users trade with leverage directly on-chain from a self-custody wallet.",
    ko: "탈중앙화 무기한 선물 거래 플랫폼으로, 사용자가 자가 수탁 지갑으로 직접 온체인 레버리지 거래를 할 수 있습니다.",
    ja: "分散型無期限先物取引プラットフォームで、ユーザーは自己管理ウォレットから直接オンチェーンでレバレッジ取引ができます。",
    ar: "منصة تداول عقود دائمة لامركزية تتيح للمستخدمين التداول بالرافعة المالية مباشرة على السلسلة من محفظة ذاتية الحفظ.",
    th: "แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ ผู้ใช้สามารถเทรดเลเวอเรจบนเชนโดยตรงจากกระเป๋าแบบดูแลตนเอง",
    es: "Plataforma descentralizada de perpetuos donde los usuarios operan con apalancamiento directamente en cadena desde una billetera de autocustodia.",
    fr: "Plateforme décentralisée de contrats perpétuels où les utilisateurs tradent avec effet de levier directement on-chain depuis un portefeuille en auto-conservation.",
  },
  uniswap: {
    en: "One of the most iconic AMM DEXs, supporting token swaps and liquidity provision across multiple chains.",
    ko: "가장 대표적인 AMM 탈중앙화 거래소 중 하나로, 여러 체인에서 토큰 교환과 유동성 제공을 지원합니다.",
    ja: "最も代表的なAMM型分散型取引所の一つで、複数チェーンでのトークン交換と流動性提供に対応しています。",
    ar: "واحدة من أشهر منصات التداول اللامركزية بنموذج صانع السوق الآلي، وتدعم مبادلة الرموز وتوفير السيولة عبر عدة سلاسل.",
    th: "หนึ่งใน DEX แบบ AMM ที่เป็นที่รู้จักมากที่สุด รองรับการแลกเปลี่ยนโทเค็นและการให้สภาพคล่องบนหลายเชน",
    es: "Uno de los DEX AMM más emblemáticos, con intercambio de tokens y provisión de liquidez en varias cadenas.",
    fr: "L'un des DEX AMM les plus emblématiques, prenant en charge les échanges de jetons et la fourniture de liquidité sur plusieurs chaînes.",
  },
  hyperliquid: {
    en: "A decentralized exchange focused on on-chain perpetuals trading, running on its own Layer 1 chain.",
    ko: "자체 레이어 1 체인에서 운영되는, 온체인 무기한 선물 거래에 특화된 탈중앙화 거래 플랫폼입니다.",
    ja: "独自のレイヤー1チェーン上で稼働する、オンチェーン無期限先物取引に特化した分散型取引プラットフォームです。",
    ar: "منصة تداول لامركزية تركز على تداول العقود الدائمة على السلسلة، وتعمل على سلسلة الطبقة الأولى الخاصة بها.",
    th: "แพลตฟอร์มเทรดกระจายศูนย์ที่มุ่งเน้นการเทรดสัญญาไม่จำกัดอายุบนเชน โดยทำงานบนเลเยอร์ 1 ของตนเอง",
    es: "Exchange descentralizado centrado en el trading de perpetuos en cadena, que funciona sobre su propia cadena de capa 1.",
    fr: "Plateforme d'échange décentralisée spécialisée dans le trading de contrats perpétuels on-chain, fonctionnant sur sa propre chaîne de couche 1.",
  },
  tokenpocket: {
    en: "A multi-chain self-custody wallet supporting asset management and dApp access across chains, with private keys held by the user.",
    ko: "멀티체인 자가 수탁 지갑으로, 여러 퍼블릭 체인에서 자산 관리와 디앱 이용을 지원하며 개인 키는 사용자가 직접 보관합니다.",
    ja: "マルチチェーンの自己管理ウォレットで、複数のパブリックチェーンでの資産管理やdApp利用に対応し、秘密鍵はユーザーが自身で管理します。",
    ar: "محفظة ذاتية الحفظ متعددة السلاسل تدعم إدارة الأصول والوصول إلى التطبيقات اللامركزية عبر عدة سلاسل، والمفاتيح الخاصة بيد المستخدم.",
    th: "กระเป๋าแบบดูแลตนเองแบบมัลติเชน รองรับการจัดการสินทรัพย์และการเข้าถึง dApp บนหลายเชน โดยผู้ใช้เป็นผู้เก็บคีย์ส่วนตัว",
    es: "Billetera de autocustodia multichain para gestionar activos y acceder a dApps en varias cadenas; las claves privadas las guarda el usuario.",
    fr: "Portefeuille multichaîne en auto-conservation pour gérer ses actifs et accéder aux dApps sur plusieurs chaînes ; les clés privées restent entre les mains de l'utilisateur.",
  },
  imtoken: {
    en: "A self-custody crypto wallet supporting multi-chain asset management and dApps, with private keys held by the user.",
    ko: "자가 수탁 암호화폐 지갑으로, 멀티체인 자산 관리와 디앱을 지원하며 개인 키는 사용자가 직접 보관합니다.",
    ja: "自己管理型の暗号資産ウォレットで、マルチチェーンの資産管理やdAppに対応し、秘密鍵はユーザーが自身で管理します。",
    ar: "محفظة عملات رقمية ذاتية الحفظ تدعم إدارة الأصول متعددة السلاسل والتطبيقات اللامركزية، والمفاتيح الخاصة بيد المستخدم.",
    th: "กระเป๋าคริปโตแบบดูแลตนเอง รองรับการจัดการสินทรัพย์แบบมัลติเชนและ dApp โดยผู้ใช้เป็นผู้เก็บคีย์ส่วนตัว",
    es: "Billetera cripto de autocustodia con gestión de activos multichain y dApps; las claves privadas las guarda el usuario.",
    fr: "Portefeuille crypto en auto-conservation avec gestion d'actifs multichaîne et dApps ; les clés privées restent entre les mains de l'utilisateur.",
  },
  metamask: {
    en: "A widely used self-custody crypto wallet offering a Web3 gateway via browser extension and mobile app.",
    ko: "널리 사용되는 자가 수탁 암호화폐 지갑으로, 브라우저 확장 프로그램과 모바일 앱을 통해 Web3 진입점을 제공합니다.",
    ja: "広く使われている自己管理型暗号資産ウォレットで、ブラウザ拡張機能とモバイルアプリでWeb3への入口を提供しています。",
    ar: "محفظة عملات رقمية ذاتية الحفظ واسعة الاستخدام، توفر بوابة إلى Web3 عبر إضافة المتصفح وتطبيق الجوال.",
    th: "กระเป๋าคริปโตแบบดูแลตนเองที่ใช้งานกันอย่างแพร่หลาย เป็นประตูสู่ Web3 ผ่านส่วนขยายเบราว์เซอร์และแอปมือถือ",
    es: "Billetera cripto de autocustodia muy utilizada, puerta de acceso a Web3 mediante extensión de navegador y app móvil.",
    fr: "Portefeuille crypto en auto-conservation très utilisé, porte d'entrée vers le Web3 via une extension de navigateur et une application mobile.",
  },
  aster: {
    en: "A decentralized perpetuals exchange offering spot and perpetuals trading across multiple chains, with no asset custody required.",
    ko: "탈중앙화 무기한 선물 거래 플랫폼으로, 여러 체인에서 현물 및 무기한 선물 거래를 제공하며 자산 위탁 없이 거래할 수 있습니다.",
    ja: "分散型無期限先物取引プラットフォームで、複数チェーンで現物取引と無期限先物取引を提供し、資産を預けることなく取引できます。",
    ar: "منصة تداول عقود دائمة لامركزية تقدم التداول الفوري والعقود الدائمة عبر عدة سلاسل دون الحاجة إلى إيداع الأصول.",
    th: "แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ ให้บริการเทรดสปอตและสัญญาไม่จำกัดอายุบนหลายเชน โดยไม่ต้องฝากสินทรัพย์",
    es: "Exchange descentralizado de perpetuos con trading al contado y de perpetuos en varias cadenas, sin necesidad de custodiar activos.",
    fr: "Plateforme décentralisée de contrats perpétuels proposant du trading au comptant et sur perpétuels sur plusieurs chaînes, sans garde d'actifs.",
  },
  "bc-game": {
    en: "An online entertainment platform supporting crypto assets, offering a variety of games and sports betting. Please follow local laws and age requirements.",
    ko: "암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임과 스포츠 베팅 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.",
    ja: "暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームやスポーツベッティングを提供しています。現地の法律と年齢制限を遵守してください。",
    ar: "منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة ومراهنات رياضية. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.",
    th: "แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลายและการเดิมพันกีฬา โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ",
    es: "Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos y apuestas deportivas. Respeta las leyes locales y los requisitos de edad.",
    fr: "Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux et paris sportifs. Respectez les lois locales et les conditions d'âge.",
  },
  stake: {
    en: "A well-known crypto entertainment platform offering a variety of games and sports betting. Please follow local laws and age requirements.",
    ko: "잘 알려진 암호화폐 엔터테인먼트 플랫폼으로, 다양한 게임과 스포츠 베팅 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.",
    ja: "有名な暗号資産エンターテインメントプラットフォームで、様々なゲームやスポーツベッティングを提供しています。現地の法律と年齢制限を遵守してください。",
    ar: "منصة ترفيه بالعملات الرقمية معروفة، تقدم ألعابًا متنوعة ومراهنات رياضية. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.",
    th: "แพลตฟอร์มความบันเทิงคริปโตที่มีชื่อเสียง ให้บริการเกมหลากหลายและการเดิมพันกีฬา โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ",
    es: "Conocida plataforma de entretenimiento cripto con una variedad de juegos y apuestas deportivas. Respeta las leyes locales y los requisitos de edad.",
    fr: "Plateforme de divertissement crypto bien connue, avec divers jeux et paris sportifs. Respectez les lois locales et les conditions d'âge.",
  },
  shuffle: {
    en: "An online entertainment platform supporting crypto assets, offering a variety of games. Please follow local laws and age requirements.",
    ko: "암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.",
    ja: "暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームを提供しています。現地の法律と年齢制限を遵守してください。",
    ar: "منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.",
    th: "แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลาย โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ",
    es: "Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos. Respeta las leyes locales y los requisitos de edad.",
    fr: "Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux. Respectez les lois locales et les conditions d'âge.",
  },
  thrill: {
    en: "An online entertainment platform supporting crypto assets, offering a variety of games. Please follow local laws and age requirements.",
    ko: "암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.",
    ja: "暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームを提供しています。現地の法律と年齢制限を遵守してください。",
    ar: "منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.",
    th: "แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลาย โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ",
    es: "Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos. Respeta las leyes locales y los requisitos de edad.",
    fr: "Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux. Respectez les lois locales et les conditions d'âge.",
  },
  betfury: {
    en: "An online entertainment platform supporting crypto assets, offering a variety of games. Please follow local laws and age requirements.",
    ko: "암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.",
    ja: "暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームを提供しています。現地の法律と年齢制限を遵守してください。",
    ar: "منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.",
    th: "แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลาย โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ",
    es: "Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos. Respeta las leyes locales y los requisitos de edad.",
    fr: "Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux. Respectez les lois locales et les conditions d'âge.",
  },
  betpanda: {
    en: "An online entertainment platform supporting crypto assets, offering a variety of games and sports betting. Please follow local laws and age requirements.",
    ko: "암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임과 스포츠 베팅 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.",
    ja: "暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームやスポーツベッティングを提供しています。現地の法律と年齢制限を遵守してください。",
    ar: "منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة ومراهنات رياضية. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.",
    th: "แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลายและการเดิมพันกีฬา โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ",
    es: "Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos y apuestas deportivas. Respeta las leyes locales y los requisitos de edad.",
    fr: "Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux et paris sportifs. Respectez les lois locales et les conditions d'âge.",
  },
  rainbet: {
    en: "An online entertainment platform supporting crypto assets, offering a variety of games. Please follow local laws and age requirements.",
    ko: "암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.",
    ja: "暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームを提供しています。現地の法律と年齢制限を遵守してください。",
    ar: "منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.",
    th: "แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลาย โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ",
    es: "Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos. Respeta las leyes locales y los requisitos de edad.",
    fr: "Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux. Respectez les lois locales et les conditions d'âge.",
  },
  cloudbet: {
    en: "An early crypto-supporting online entertainment platform, offering games and sports betting. Please follow local laws and age requirements.",
    ko: "암호화폐를 일찍부터 지원한 온라인 엔터테인먼트 플랫폼으로, 게임과 스포츠 베팅 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.",
    ja: "暗号資産への対応が早かったオンラインエンターテインメントプラットフォームで、ゲームやスポーツベッティングを提供しています。現地の法律と年齢制限を遵守してください。",
    ar: "منصة ترفيه إلكترونية من أوائل الداعمين للعملات الرقمية، تقدم ألعابًا ومراهنات رياضية. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.",
    th: "แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโตมาตั้งแต่แรก ให้บริการเกมและการเดิมพันกีฬา โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ",
    es: "Plataforma de entretenimiento en línea pionera en criptomonedas, con juegos y apuestas deportivas. Respeta las leyes locales y los requisitos de edad.",
    fr: "Plateforme de divertissement en ligne parmi les premières à accepter les crypto-actifs, avec des jeux et des paris sportifs. Respectez les lois locales et les conditions d'âge.",
  },
  dexsport: {
    en: "A decentralized sports betting platform running on smart contracts. Please follow local laws and age requirements.",
    ko: "스마트 컨트랙트 기반으로 운영되는 탈중앙화 스포츠 베팅 플랫폼입니다. 현지 법률과 연령 제한을 준수해 주세요.",
    ja: "スマートコントラクトで運営される分散型スポーツベッティングプラットフォームです。現地の法律と年齢制限を遵守してください。",
    ar: "منصة مراهنات رياضية لامركزية تعمل بالعقود الذكية. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.",
    th: "แพลตฟอร์มเดิมพันกีฬาแบบกระจายศูนย์ที่ทำงานบนสมาร์ตคอนแทร็กต์ โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ",
    es: "Plataforma descentralizada de apuestas deportivas basada en contratos inteligentes. Respeta las leyes locales y los requisitos de edad.",
    fr: "Plateforme décentralisée de paris sportifs fonctionnant sur des contrats intelligents. Respectez les lois locales et les conditions d'âge.",
  },
  roobet: {
    en: "An online entertainment platform supporting crypto assets, offering a variety of games. Please follow local laws and age requirements.",
    ko: "암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.",
    ja: "暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームを提供しています。現地の法律と年齢制限を遵守してください。",
    ar: "منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.",
    th: "แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลาย โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ",
    es: "Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos. Respeta las leyes locales y los requisitos de edad.",
    fr: "Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux. Respectez les lois locales et les conditions d'âge.",
  },
};

/**
 * 取某平台在某语言下的描述。
 *
 * 调用方（`lib/content.ts`）已先取 D1 已发布翻译行（`t_description`），
 * 本函数只处理“无已发布翻译行”的回退：中文语言返回原文；其他语言
 * 优先本表对应语言，没有则用本表英文，最后才返回中文原文。
 * 未知 slug（后台新增平台）直接返回原文，不编造。
 */
export function localizePlatformDescription(
  slug: string,
  description: string,
  locale: Locale,
): string {
  if (isChineseLocale(locale)) return description;
  const entry = PLATFORM_DESCRIPTION_I18N[slug];
  if (!entry) return description;
  return entry[locale as keyof typeof entry] ?? entry.en ?? description;
}
