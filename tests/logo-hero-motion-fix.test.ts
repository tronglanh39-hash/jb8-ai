import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const checkpointDir = path.resolve(
  __dirname,
  "../../data-files/logo-hero-motion-fix-20261204",
);
function read(p: string): string {
  return fs.readFileSync(path.join(root, p), "utf8");
}

// 2026-12-04 视觉修复（部署 #11 用户真机反馈）：去两处小蓝星、Logo/主星
// 动效、Hero 居中、页眉 Logo 去贴图感。像素级核查见检查点 PIL 脚本输出
//（~/workspace/data-files/logo-hero-motion-fix-20261204/PROGRESS.md）。
const SMALL_STAR_PATH =
  "M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z";

describe("logo-hero-motion-fix", () => {
  it("页眉 Logo 词标后无小蓝星", () => {
    expect(read("components/Logo.tsx")).not.toContain(SMALL_STAR_PATH);
  });

  it("Hero 词标后无小蓝星", () => {
    expect(read("app/[locale]/(home)/page.tsx")).not.toContain(
      SMALL_STAR_PATH,
    );
  });

  it("Logo 兜底 SVG 无深色圆角底座（去贴图）", () => {
    expect(read("components/Logo.tsx")).not.toContain("<rect");
  });

  it("发光 lockup 有呼吸动效", () => {
    expect(read("components/Logo.tsx")).toContain("logo-lockup-breathe");
    const css = read("components/LogoVisual.css");
    expect(css).toContain(".logo-lockup-breathe");
    expect(css).toContain("@keyframes logo-lockup-breathe");
  });

  it("Hero 大星星与轨道环有动效", () => {
    const page = read("app/[locale]/(home)/page.tsx");
    expect(page).toContain("hero-star-breathe");
    expect(page).toContain("hero-orbit-spin");
    const css = read("app/globals.css");
    expect(css).toContain("@keyframes hero-star-breathe");
    expect(css).toContain("@keyframes hero-orbit-spin");
  });

  it("发光 lockup 图已去小蓝星与底座（与备份比对：内容变了且更小）", () => {
    const edited = fs.readFileSync(
      path.join(root, "public/brand/logo-luminous.png"),
    );
    const backup = fs.readFileSync(
      path.join(checkpointDir, "logo-luminous-original.png"),
    );
    // PNG 魔数仍在
    expect(edited.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    // 内容已改（小蓝星清除 + 底座去底），且文件变小
    expect(
      crypto.createHash("sha256").update(edited).digest("hex"),
    ).not.toBe(crypto.createHash("sha256").update(backup).digest("hex"));
    expect(edited.length).toBeLessThan(backup.length);
  });
});
