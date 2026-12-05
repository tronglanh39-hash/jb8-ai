/**
 * JB8.ai 自有品牌资产地址（2026-12-04：全站 Logo 换发光款，用户 10:31 点选）。
 *
 * 纯常量模块，无服务端依赖，服务端组件与客户端组件均可 import，是发光款
 * 地址的唯一事实来源（lib/site-config.ts、components/Logo.tsx、后台与
 * 登录页都从这里取，不要再各处手写字面量）。
 *
 * 发光款源文件：~/workspace/data-files/ai-asset-library/logo/variant-luminous.png
 * （1200×600 横版 lockup：水晶四角星 + “JB8.ai”白字 + 蓝星，水晶发光质感；
 * 深色底 baked 进图，上缘 #070D1F、下缘 #050914，与站内深色表面同色，
 * 页眉 #050914 / 页脚 #070d1f 上渲染不露边）。图标裁切版
 * logo-icon-luminous.png（440×440，PIL 按实测包围盒精确裁切，未拉伸）。
 * 动态版 logo-luminous-animated.mp4 仅品牌页展示用，不做站 Logo（170KB
 * 视频不适合 32–48px 的页眉/页脚槽位）。
 * favicon 仍用现有 /brand/favicon.svg，不动。
 */

/** 发光款横版 lockup（主 Logo）。 */
export const LUMINOUS_LOGO_URL = "/brand/logo-luminous.png";
/** 发光款独立图标（正方形裁切，页眉/后台等图标槽位用）。 */
export const LUMINOUS_LOGO_ICON_URL = "/brand/logo-icon-luminous.png";
/** 发光款动态版（MP4，仅品牌页展示）。 */
export const LUMINOUS_LOGO_ANIMATED_URL = "/brand/logo-luminous-animated.mp4";
/** 发光款横版 lockup 内在尺寸（<img> width/height 用，避免 CLS）。 */
export const LUMINOUS_LOGO_WIDTH = 1200;
export const LUMINOUS_LOGO_HEIGHT = 600;
/** 发光款独立图标内在尺寸（正方形）。 */
export const LUMINOUS_LOGO_ICON_SIZE = 440;
/** 旧默认 Logo（2026-12-04 前）：/brand/logo.svg。生产库 brand_theme 若仍
 * 存此值，按新默认（发光款）处理，不再回退内置动态星轨 Logo。 */
export const LEGACY_DEFAULT_LOGO_URL = "/brand/logo.svg";
