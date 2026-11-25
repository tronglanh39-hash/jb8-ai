#!/usr/bin/env python3
"""JB8.ai — 生成平台品牌牌 SVG 与 JB8.ai 自有品牌资产。

依据：用户 2026-11-25 决定——直接二次设计，不等待官方授权 Logo。
设计系统（docs/BRAND.md）：
- 统一深蓝黑底 (#0B1220)、低饱和紫 (#7B61FF) + 冰蓝 (#7CC4FF) 点缀；
- 每个平台一个原创 SVG：首字母/缩写字母标 + 平台全名文字字标 + 品牌主色点缀，
  统一圆角容器、统一字重、统一尺寸（480x160）；
- 不复制、不仿制官方图形商标，不直接使用官方 Logo 文件；
  平台名称与商标归各自权利人所有（详情页与 docs/TRADEMARK.md 有标注）。

数据源：lib/data/platforms.ts（slug/name/category/brandColor）
        lib/data/brands.ts（mark 字母标）
输出：public/platforms/{slug}.svg（31 个）、public/brand/*.svg（5 个）、
      docs/BRAND_CARDS.md（品牌牌总览）。

用法：python3 scripts/generate-brand-assets.py
"""
import html
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
PLATFORMS_TS = ROOT / "lib/data/platforms.ts"
BRANDS_TS = ROOT / "lib/data/brands.ts"
OUT_DIR = ROOT / "public/platforms"
BRAND_DIR = ROOT / "public/brand"
OVERVIEW = ROOT / "docs/BRAND_CARDS.md"

CATEGORY_LABEL = {"cex": "CEX", "dex": "Chain DEX", "casino": "Crypto Casino"}


def parse_platforms():
    text = PLATFORMS_TS.read_text()
    section = text.split("export const PLATFORMS", 1)[1]
    slug_matches = list(re.finditer(r"slug: '([^']+)'", section))
    platforms = []
    for i, m in enumerate(slug_matches):
        end = slug_matches[i + 1].start() if i + 1 < len(slug_matches) else len(section)
        window = section[m.start() : end]
        name = re.search(r"name: '([^']+)'", window)
        category = re.search(r"category: '([^']+)'", window)
        color = re.search(r"brandColor: '([^']+)'", window)
        if name and category and color:
            platforms.append(
                {
                    "slug": m.group(1),
                    "name": name.group(1),
                    "category": category.group(1),
                    "color": color.group(1),
                }
            )
    return platforms


def parse_marks():
    marks = {}
    for line in BRANDS_TS.read_text().splitlines():
        m = re.match(r'\s+"?([\w-]+)"?: \{.*mark: "([^"]+)"', line)
        if m:
            marks[m.group(1)] = m.group(2)
    return marks


def font_size(name: str) -> int:
    n = len(name)
    if n <= 7:
        return 44
    if n <= 10:
        return 36
    return 30


def platform_svg(p, mark: str) -> str:
    name = html.escape(p["name"])
    color = p["color"]
    size = font_size(p["name"])
    cat = CATEGORY_LABEL.get(p["category"], p["category"])
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="480" height="160" viewBox="0 0 480 160" role="img" aria-label="{name} — JB8.ai 二次设计品牌牌">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#121A33"/>
      <stop offset="1" stop-color="#0B1220"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.12" cy="0.1" r="0.9">
      <stop offset="0" stop-color="#7B61FF" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#7B61FF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="1" y="1" width="478" height="158" rx="24" fill="url(#bg)" stroke="#FFFFFF" stroke-opacity="0.12"/>
  <rect x="1" y="1" width="478" height="158" rx="24" fill="url(#glow)"/>
  <rect x="32" y="32" width="96" height="96" rx="22" fill="{color}" fill-opacity="0.16" stroke="{color}" stroke-width="2"/>
  <text x="80" y="102" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="56" font-weight="700" fill="{color}">{html.escape(mark)}</text>
  <text x="152" y="86" font-family="Arial, Helvetica, sans-serif" font-size="{size}" font-weight="700" fill="#F2F5FB" letter-spacing="0.5">{name}</text>
  <text x="152" y="118" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="600" fill="#7CC4FF" letter-spacing="2">JB8.ai &#10022; {cat}</text>
  <rect x="152" y="132" width="64" height="4" rx="2" fill="{color}"/>
</svg>
"""


STAR = "M60 8 L71 49 L112 60 L71 71 L60 112 L49 71 L8 60 L49 49 Z"


def jb8_logo_svg(text_color: str) -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="480" height="120" viewBox="0 0 480 120" role="img" aria-label="JB8.ai">
  <defs>
    <linearGradient id="star" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7B61FF"/>
      <stop offset="1" stop-color="#7CC4FF"/>
    </linearGradient>
  </defs>
  <path d="{STAR}" transform="translate(0,0) scale(1)" fill="url(#star)"/>
  <text x="132" y="78" font-family="Arial, Helvetica, sans-serif" font-size="56" font-weight="700" fill="{text_color}" letter-spacing="0.5">JB8.ai</text>
  <text x="134" y="104" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="600" fill="#7CC4FF" letter-spacing="4">GLOBAL WEB3 PORTAL</text>
</svg>
"""


def jb8_icon_svg() -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120" role="img" aria-label="JB8.ai">
  <defs>
    <linearGradient id="star" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7B61FF"/>
      <stop offset="1" stop-color="#7CC4FF"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="116" height="116" rx="28" fill="#0B1220" stroke="#FFFFFF" stroke-opacity="0.14"/>
  <path d="{STAR}" fill="url(#star)"/>
</svg>
"""


def jb8_favicon_svg() -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" role="img" aria-label="JB8.ai">
  <defs>
    <linearGradient id="star" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7B61FF"/>
      <stop offset="1" stop-color="#7CC4FF"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="#050914"/>
  <path d="M32 6 L37 27 L58 32 L37 37 L32 58 L27 37 L6 32 L27 27 Z" fill="url(#star)"/>
</svg>
"""


def main() -> None:
    platforms = parse_platforms()
    marks = parse_marks()
    assert len(platforms) == 31, f"platforms={len(platforms)}"
    assert len(marks) == 31, f"marks={len(marks)}"
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    BRAND_DIR.mkdir(parents=True, exist_ok=True)
    for p in platforms:
        mark = marks[p["slug"]]
        (OUT_DIR / f"{p['slug']}.svg").write_text(platform_svg(p, mark))
    (BRAND_DIR / "logo.svg").write_text(jb8_logo_svg("#F2F5FB"))
    (BRAND_DIR / "logo-light.svg").write_text(jb8_logo_svg("#F2F5FB"))
    (BRAND_DIR / "logo-dark.svg").write_text(jb8_logo_svg("#0B1220"))
    (BRAND_DIR / "logo-icon.svg").write_text(jb8_icon_svg())
    (BRAND_DIR / "favicon.svg").write_text(jb8_favicon_svg())

    rows = "\n".join(
        f"| {p['name']} | {CATEGORY_LABEL[p['category']]} | `{p['color']}` | `{p['slug']}.svg` | {marks[p['slug']]} |"
        for p in platforms
    )
    OVERVIEW.write_text(
        "# JB8.ai — 平台品牌牌总览\n\n"
        "按用户 2026-11-25 决定：31 家平台品牌牌为 JB8.ai 直接二次设计，"
        "无需等待官方授权 Logo，授权不再是上线阻塞项。设计系统见 `docs/BRAND.md`，"
        "商标核验见 `docs/TRADEMARK.md`。平台名称与商标归各自权利人所有。\n\n"
        "统一规格：480×160 SVG；深蓝黑底 + 低饱和紫/冰蓝点缀；"
        "首字母/缩写字母标 + 平台全名文字字标 + 品牌主色点缀；"
        "统一圆角容器、统一字重、统一尺寸；不复制官方图形商标。\n\n"
        "| 平台 | 分类 | 品牌主色 | 品牌牌文件 | 字母标 |\n"
        "| --- | --- | --- | --- | --- |\n"
        f"{rows}\n\n"
        "## JB8.ai 自有品牌资产\n\n"
        "| 文件 | 用途 |\n"
        "| --- | --- |\n"
        "| `public/brand/logo.svg` | 横版 Logo（深色底） |\n"
        "| `public/brand/logo-light.svg` | 横版 Logo（深色底，与 logo.svg 同版） |\n"
        "| `public/brand/logo-dark.svg` | 横版 Logo（浅色底，深色字） |\n"
        "| `public/brand/logo-icon.svg` | 独立图标（星芒） |\n"
        "| `public/brand/favicon.svg` | Favicon |\n\n"
        "## 使用位置\n\n"
        "- 首页三条轨道：`components/LogoTrack.tsx` 引用 `public/platforms/*.svg`；\n"
        "- 分类页：`app/[locale]/category/[type]/page.tsx`；\n"
        "- 平台详情页：`app/[locale]/platform/[slug]/page.tsx`（含“商标归各自权利人所有”标注）；\n"
        "- 品牌总览页：`/{locale}/brand`；\n"
        "- 后台：`app/admin/platforms/page.tsx`“品牌牌 / Logo 管理”区（Logo 上传字段为可选替换，非必需）。\n"
    )
    print(f"generated {len(platforms)} platform SVGs + 5 brand SVGs + docs/BRAND_CARDS.md")


if __name__ == "__main__":
    main()
