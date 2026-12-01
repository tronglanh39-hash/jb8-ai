# Pancake 新品牌 Logo — 候选文件（2026-11-30）

> 状态：**候选文件，仅供验收，未接入站内任何位置。** 是否改名、改 slug、是否上线，等用户拍板（见 `docs/LOGO_REMAKE_PLAN_20261130.md` §6 第 2 项）。

## 来源

PancakeSwap 2026-11-18 更名为 Pancake，新官网 `https://pancake.xyz`。新锁形没有公开品牌包下载，官方品牌页至今只提供旧版 2021 kit。本次从官网 JS bundle 的资源清单里定位到官网自有 CDN，直接下载——不是第三方聚合站：

- CDN 根：`https://assets.pancakeswap.finance/web/homepage-v4/`
- 旧 GitHub 仓库 `pancakeswap/pancake-frontend` 与 `pancakeswap/pancake-document` 已 404，不存在；唯一存世的 `pancake-toolkit` 停更 4 年，只有旧标。

## 文件清单

| 文件 | 说明 | 来源 | sha256（前 16 位） |
|---|---|---|---|
| `pancake-nav-logo-mark.svg` | 新兔子头标志（官方文件原样） | CDN `nav-logo-mark.svg` | `0598daef50ea8b9d` |
| `pancake-nav-logo-wordmark.svg` | “Pancake” 深色字标（官方文件原样） | CDN `nav-logo-wordmark.svg` | `a2665f08e334b21e` |
| `pancake-footer-logo-wordmark.svg` | “Pancake” 白色字标（官方文件原样） | CDN `footer-logo-wordmark.svg` | `998464f6f4fd029b` |
| `pancake-lockup-dark.svg` | 拼合锁形：兔子头 + 深色字标，透明底（浅底用） | 本地拼合，路径数据与官方文件逐字节一致 | — |
| `pancake-lockup-light.svg` | 拼合锁形：兔子头 + 白色字标，透明底（深底用） | 本地拼合，路径数据与官方文件逐字节一致 | — |
| `pancake-logo.png` | 圆形应用图标 512×512（青色圆底 + 兔子头） | `https://pancake.xyz/logo.png` | `39c08d280e7f4636` |
| `pancake-preview-20261130.html` | 拼合锁形的本地预览页（未上传，仅留档） | 本地生成 | — |

拼合锁形几何：标志 25.9634×26.9403，字标 108.472×18.52 垂直居中、间隔 8px，合成 viewBox `0 0 142.435 26.94`。字标 7 条路径 = 7 个字母。

## 核验记录（2026-11-30）

- **浏览器截图核验（13:29）**：直接打开两个官方 SVG——字标逐字母读出 `P-a-n-c-a-k-e`，是 “Pancake” 不是 “PancakeSwap”，画面中没有 “Swap”；标志是浅橙色兔子头、深棕色描边、两只竖耳、两只深棕色椭圆眼睛，无文字。
- **结构核验**：两个拼合锁形 XML 解析通过，各 11 条路径（标志 4 条 + 字标 7 条）；拼合文件的标志与字标内层内容与官方文件逐字节一致；几何换算复核通过。
- **未做**：拼合锁形本身没有截图渲染（后台会话无法上传预览页）；未改站内任何 Logo 文件、代码与 D1；未部署。

## 注意

- 旧版 2021 kit（`pancakeswap-logos-0f919191.zip`）与旧 `LogoWithText`（viewBox 1281×199）仍是 “PancakeSwap” 全称字标，**不得作为新品牌上线**。
- 新标志配色：描边 `#502600`、填充 `#FFA158`（比旧版 `#D1884F` 更亮）；字标深色版 `#08060B`、白色版 `white`。
