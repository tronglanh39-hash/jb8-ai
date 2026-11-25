# JB8.ai — 品牌指南（BRAND）

## 1. 品牌定位

- 品牌名：**JB8.ai**；品牌主符号采用星芒概念（✦），与字标融合。
- 定位：全球 Web3 综合门户。
- 视觉要求：高级、简洁、科技感；避免廉价霓虹、过度渐变和信息堆叠。

## 2. 配色规范

| 用途 | 颜色 | 色值 |
| --- | --- | --- |
| 深蓝黑底（主背景） | 深蓝黑 | `#050914` |
| 卡片底 | 深蓝黑（浅） | `#0B1220` |
| 面板底 | 深蓝黑（中） | `#070D1F` |
| 低饱和紫（主点缀） | 紫 | `#7B61FF` |
| 低饱和紫（柔和） | 浅紫 | `#9B8CFF` |
| 冰蓝（次点缀） | 冰蓝 | `#7CC4FF` |
| 正文 | 银白 | `#E8EDF7` |
| 次要文字 | 灰蓝 | `#94A3B8` |

配色常量见 `lib/data/brands.ts` 的 `JB8_PALETTE`；全局样式见 `app/globals.css`。

## 3. JB8.ai 自有品牌资产（随源码交付）

| 文件 | 用途 | 尺寸 |
| --- | --- | --- |
| `public/brand/logo.svg` | 横版 Logo（深色底） | 480×120 |
| `public/brand/logo-light.svg` | 横版 Logo（深色底，与 logo.svg 同版） | 480×120 |
| `public/brand/logo-dark.svg` | 横版 Logo（浅色底，深色字） | 480×120 |
| `public/brand/logo-icon.svg` | 独立图标（星芒） | 120×120 |
| `public/brand/favicon.svg` | Favicon | 64×64 |

- 星轨 Stellar Orbit（2026-11-25 整改重做，旧版只有单颗星芒、无星轨）：
  四角星芒（JB8 几何核心，科技紫 `#7C5CFF` → 冰蓝渐变）+ 倾斜椭圆环绕星轨
  （紫 → 浅紫 → 冰蓝描边）+ 轨道上的卫星点 + 微光星点；字标：Arial Bold，字间距 0.5；
  深浅背景版齐全，缩小至 16px 仍可辨识，无白边拉伸；
- 浅色底版 `logo-dark.svg` 副行用深灰蓝 `#5B6B8C`（旧版冰蓝在浅底对比度不足）；
- 使用位置：页眉（`components/Header.tsx` 用 `logo-icon.svg`）、页脚（`logo.svg`）、
  品牌总览页（`/{locale}/brand`）。
- Favicon：`public/brand/favicon.svg`；`app/favicon.ico` 为 Next.js 默认占位，
  上线前可将 `favicon.svg` 转换为 `.ico` 替换。

## 4. 平台品牌牌（二次设计）

> **用户决定（2026-11-25，正式依据）：按用户决定，直接二次设计，无需等待授权；**
> **本设计为 JB8.ai 门户展示用二次设计，平台名称归各自权利人所有。**
> 授权不再是上线阻塞项；后台保留 Logo 上传字段（可选替换，非必需）。

- 文件：`public/platforms/{slug}.svg`，共 31 个，统一 480×160；
- 结构：首字母/缩写字母标（96×96 圆角方块，品牌主色描边 + 16% 底色）
  + 平台全名文字字标（Arial Bold，按名字长度 44/36/30px）
  + 副行 `JB8.ai ✦ {分类}`（冰蓝，15px）+ 品牌主色下划线（64×4）；
- 背景：深蓝黑渐变 + 左上低饱和紫光晕；圆角 24，边框白 12% 透明度；
- 不复制、不仿制官方图形商标；不直接使用官方 Logo 文件；
- 生成脚本：`scripts/generate-brand-assets.py`（数据源 `lib/data/platforms.ts`、
  `lib/data/brands.ts`，改动品牌色/名字后重新运行即可再生全部品牌牌）；
- 总览：`docs/BRAND_CARDS.md` 与前台 `/{locale}/brand`；
- 使用位置：首页三条轨道（`components/LogoTrack.tsx`）、分类页、
  平台详情页（详情页另有“商标归各自权利人所有”标注）、品牌总览页；
- 交互：轨道悬停放大 + 暂停、点亮效果见 `app/globals.css`（`.logo-track`）与
  `components/LogoTrack.tsx`；移动端可滑动；支持 `prefers-reduced-motion`。

## 5. 商标核验

31 家平台的商标/品牌名、官方域名、品牌主色、权属与 Logo 使用说明见
`docs/TRADEMARK.md`（逐一核验表）。要点：

- Aster 官方网站为 https://www.asterdex.com；asterdex-dex.com 不是官方网站；
- Cwallet 官方网站为 https://cwallet.com；cwalleet.com 为仿冒域名；
- 本站仅作平台导航与信息展示，不声称与任何平台存在官方合作或代言关系。
