/**
 * 太阳系舞台 — 程序化 Canvas 纹理（客户端 three.js 用）。
 *
 * 设计标准（用户 2026-12-03 置顶：高级金融观测台）：一切纹理克制、
 * 低饱和、微光收敛——宁可少而精，不要多而闹。行星昼面为 muted 底色 +
 * 细腻纹理；夜面只留品牌色微光（裂隙/城市光网/微点），不做霓虹。
 */
import * as THREE from "three";
import type { PlanetTexture } from "@/lib/solar-system";

function canvas2d(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D 不可用");
  return [canvas, ctx];
}

function toTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 确定性伪随机（按种子，同一链纹理稳定）。 */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const KIND_BASE: Record<PlanetTexture, [string, string]> = {
  corona: ["#FDE9B8", "#B45309"],
  rocky: ["#5B5470", "#2E2A3A"],
  cloudy: ["#C9A227", "#6B5410"],
  ocean: ["#3B6EA5", "#16283F"],
  desert: ["#8A2F26", "#3D130E"],
  gas: ["#5B7FA6", "#2C3E55"],
  ice: ["#9FC3E8", "#4A6B8A"],
  // 逐球特征底色（全部 muted、低饱和；夜面只留品牌色微光）。
  mercury: ["#8A8178", "#3A3630"],
  venus: ["#D8C49A", "#8A6F3F"],
  earth: ["#3B6EA5", "#16283F"],
  mars: ["#A85A44", "#4A1F14"],
  jupiter: ["#C8B49A", "#7A5A3A"],
  saturn: ["#D8C9A3", "#8A7A55"],
  uranus: ["#B8D4DE", "#6A8A9A"],
  neptune: ["#3A5A9A", "#16244A"],
  lunar: ["#9A9A9A", "#4A4A4A"],
  rubble: ["#6A6258", "#2E2A26"],
  kuiperIce: ["#A8C8E0", "#3A5A7A"],
};

/** 行星昼面纹理（512×256 等距圆柱投影）。 */
export function planetTexture(
  chainId: string,
  kind: PlanetTexture,
  brandColor: string,
): THREE.CanvasTexture {
  const [canvas, ctx] = canvas2d(512, 256);
  const rand = seeded(hashSeed(chainId));
  const [top, bottom] = KIND_BASE[kind];
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top);
  g.addColorStop(0.55, brandColor);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  // 压暗品牌色：昼面以 muted 底色为主，品牌色只作中段过渡。
  ctx.fillStyle = "rgba(10,8,20,0.28)";
  ctx.fillRect(0, 0, 512, 256);

  if (kind === "gas" || kind === "cloudy" || kind === "ice") {
    // 水平条带（柔和、低对比）。
    for (let i = 0; i < 11; i++) {
      const y = (i / 11) * 256 + rand() * 8;
      ctx.fillStyle = `rgba(255,255,255,${0.03 + rand() * 0.05})`;
      ctx.fillRect(0, y, 512, 5 + rand() * 12);
      ctx.fillStyle = `rgba(0,0,0,${0.03 + rand() * 0.05})`;
      ctx.fillRect(0, y + 10 + rand() * 8, 512, 4 + rand() * 8);
    }
  }
  if (kind === "rocky") {
    // 陨石坑（暗点 + 亮 rim，克制）。
    for (let i = 0; i < 70; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      const r = 1.5 + rand() * 7;
      ctx.fillStyle = `rgba(0,0,0,${0.08 + rand() * 0.1})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,${0.04 + rand() * 0.05})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, r, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  }
  if (kind === "ocean") {
    // 云层（柔和白团，低透明）。
    for (let i = 0; i < 26; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      const r = 12 + rand() * 30;
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, `rgba(255,255,255,${0.10 + rand() * 0.12})`);
      rg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (kind === "desert") {
    // 峡谷暗纹 + 极细熔岩裂隙（品牌红，克制）。
    ctx.strokeStyle = "rgba(0,0,0,0.16)";
    for (let i = 0; i < 14; i++) {
      ctx.lineWidth = 1 + rand() * 2;
      ctx.beginPath();
      let x = rand() * 512;
      let y = rand() * 256;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rand() - 0.5) * 90;
        y += (rand() - 0.2) * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = brandColor;
    ctx.globalAlpha = 0.4;
    for (let i = 0; i < 6; i++) {
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      let x = rand() * 512;
      let y = rand() * 256;
      ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (rand() - 0.5) * 46;
        y += (rand() - 0.5) * 22;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // ---- 逐球特征（按真实天体，全部克制、低对比） ----
  if (kind === "mercury") {
    // 水星：密集陨石坑，大小不一、暗心亮 rim。
    for (let i = 0; i < 130; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      const r = 1 + rand() * 9;
      ctx.fillStyle = `rgba(0,0,0,${0.08 + rand() * 0.12})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,${0.04 + rand() * 0.05})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, r, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  }
  if (kind === "venus") {
    // 金星：涡旋云——同心弧线 + 斜向柔雾，奶油色低对比。
    ctx.strokeStyle = "rgba(255,244,214,0.10)";
    for (let i = 0; i < 16; i++) {
      ctx.lineWidth = 2 + rand() * 5;
      ctx.beginPath();
      ctx.arc(256 + (rand() - 0.5) * 120, 128 + (rand() - 0.5) * 60, 20 + rand() * 90, rand() * Math.PI, rand() * Math.PI + Math.PI * (0.6 + rand() * 0.8));
      ctx.stroke();
    }
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.03 + rand() * 0.04})`;
      ctx.fillRect(0, rand() * 256, 512, 6 + rand() * 14);
    }
  }
  if (kind === "earth") {
    // 地球：大陆——数块 muted 绿褐不规则斑 + 柔和云层白团。
    for (let c = 0; c < 7; c++) {
      const cx = rand() * 512;
      const cy = 40 + rand() * 176;
      ctx.fillStyle = `rgba(96,110,64,${0.35 + rand() * 0.2})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 18 + rand() * 34, 10 + rand() * 20, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(120,96,58,${0.2 + rand() * 0.15})`;
      ctx.beginPath();
      ctx.ellipse(cx + (rand() - 0.5) * 30, cy + (rand() - 0.5) * 16, 10 + rand() * 18, 6 + rand() * 10, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 22; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      const r = 12 + rand() * 28;
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, `rgba(255,255,255,${0.08 + rand() * 0.1})`);
      rg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (kind === "mars") {
    // 火星：极冠（上下两端淡白横带）+ 峡谷暗纹。
    ctx.fillStyle = "rgba(235,240,244,0.55)";
    ctx.fillRect(0, 0, 512, 12 + rand() * 6);
    ctx.fillRect(0, 244 - rand() * 6, 512, 12 + rand() * 6);
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    for (let i = 0; i < 10; i++) {
      ctx.lineWidth = 1 + rand() * 2;
      ctx.beginPath();
      let x = rand() * 512;
      let y = 40 + rand() * 176;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rand() - 0.5) * 90;
        y += (rand() - 0.2) * 22;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  if (kind === "jupiter") {
    // 木星：宽水平条带（柔和）+ 大红斑（muted 砖红椭圆 + 淡 rim）。
    for (let i = 0; i < 9; i++) {
      const y = (i / 9) * 256 + rand() * 6;
      ctx.fillStyle = i % 2 === 0 ? `rgba(255,235,205,${0.05 + rand() * 0.05})` : `rgba(90,60,35,${0.06 + rand() * 0.06})`;
      ctx.fillRect(0, y, 512, 10 + rand() * 16);
    }
    ctx.fillStyle = "rgba(178,92,64,0.5)";
    ctx.beginPath();
    ctx.ellipse(330, 168, 30, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(235,200,170,0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(330, 168, 36, 21, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (kind === "saturn") {
    // 土星：极细条带，多而淡（环已由舞台另绘）。
    for (let i = 0; i < 22; i++) {
      const y = (i / 22) * 256 + rand() * 4;
      ctx.fillStyle = i % 2 === 0 ? `rgba(255,240,210,${0.04 + rand() * 0.04})` : `rgba(120,95,55,${0.04 + rand() * 0.04})`;
      ctx.fillRect(0, y, 512, 3 + rand() * 6);
    }
  }
  if (kind === "uranus") {
    // 天王星：刻意近乎无特征的苍白——仅两道极淡横带。
    for (const y of [96, 160]) {
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(0, y + rand() * 6, 512, 8);
    }
  }
  if (kind === "neptune") {
    // 海王星：暗斑（深蓝椭圆）+ 亮细条纹。
    ctx.fillStyle = "rgba(10,20,50,0.45)";
    ctx.beginPath();
    ctx.ellipse(190, 150, 22, 12, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    for (let i = 0; i < 6; i++) {
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rand() * 200, 60 + rand() * 140);
      ctx.lineTo(300 + rand() * 212, 60 + rand() * 140);
      ctx.stroke();
    }
  }
  if (kind === "lunar") {
    // 卫星：月海——大块暗灰平滑斑 + 稀疏小坑。
    for (let c = 0; c < 6; c++) {
      ctx.fillStyle = `rgba(40,42,48,${0.25 + rand() * 0.2})`;
      ctx.beginPath();
      ctx.ellipse(rand() * 512, rand() * 256, 20 + rand() * 42, 14 + rand() * 26, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 24; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      const r = 1.5 + rand() * 5;
      ctx.fillStyle = `rgba(0,0,0,${0.08 + rand() * 0.08})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (kind === "rubble") {
    // 带内链：碎石/岩块感——多边形碎块明暗点。
    for (let i = 0; i < 90; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      const s = 2 + rand() * 7;
      ctx.fillStyle = rand() > 0.5 ? `rgba(0,0,0,${0.1 + rand() * 0.14})` : `rgba(255,255,255,${0.05 + rand() * 0.07})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        ctx.lineTo(x + (rand() - 0.5) * s * 2, y + (rand() - 0.5) * s * 2);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  if (kind === "kuiperIce") {
    // 柯伊伯带：冰质冷光——淡蓝白霜纹 + 微闪点。
    ctx.strokeStyle = "rgba(220,238,255,0.12)";
    for (let i = 0; i < 12; i++) {
      ctx.lineWidth = 1 + rand() * 1.5;
      ctx.beginPath();
      let x = rand() * 512;
      let y = rand() * 256;
      ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (rand() - 0.5) * 70;
        y += (rand() - 0.5) * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.1 + rand() * 0.15})`;
      ctx.fillRect(rand() * 512, rand() * 256, 1.3, 1.3);
    }
  }
  // 细腻噪点。
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = `rgba(255,255,255,${rand() * 0.03})`;
    ctx.fillRect(rand() * 512, rand() * 256, 1.4, 1.4);
  }
  const tex = toTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * 夜面自发光纹理（256×128，黑底）：lava = 品牌色细裂隙；city = 暖金
 * 城市光网微点；brand = 品牌色稀疏微点。配合低 emissiveIntensity 使用。
 */
export function nightEmissiveTexture(
  chainId: string,
  glow: "lava" | "city" | "brand",
  brandColor: string,
): THREE.CanvasTexture {
  const [canvas, ctx] = canvas2d(256, 128);
  const rand = seeded(hashSeed(chainId) ^ 0x9e3779b9);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, 256, 128);
  if (glow === "lava") {
    ctx.strokeStyle = brandColor;
    for (let i = 0; i < 9; i++) {
      ctx.globalAlpha = 0.5 + rand() * 0.4;
      ctx.lineWidth = 0.8 + rand() * 0.8;
      ctx.beginPath();
      let x = rand() * 256;
      let y = rand() * 128;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rand() - 0.5) * 40;
        y += (rand() - 0.5) * 20;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (glow === "city") {
    // 城市光网：数团暖金微点。
    for (let c = 0; c < 7; c++) {
      const cx = rand() * 256;
      const cy = rand() * 128;
      for (let i = 0; i < 22; i++) {
        ctx.fillStyle = `rgba(255,214,140,${0.35 + rand() * 0.5})`;
        ctx.fillRect(cx + (rand() - 0.5) * 36, cy + (rand() - 0.5) * 18, 1.3, 1.3);
      }
    }
  } else {
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = brandColor;
      ctx.globalAlpha = 0.3 + rand() * 0.4;
      ctx.fillRect(rand() * 256, rand() * 128, 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }
  const tex = toTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** 太阳昼面：金色颗粒（512×256）。 */
export function sunTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = canvas2d(512, 256);
  const rand = seeded(0xb7c);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#FFF3C4");
  g.addColorStop(0.5, "#F5B942");
  g.addColorStop(1, "#C47A12");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 340; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.05 + rand() * 0.1})`;
    const r = 1 + rand() * 4;
    ctx.beginPath();
    ctx.arc(rand() * 512, rand() * 256, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(120,50,0,${0.05 + rand() * 0.08})`;
    ctx.beginPath();
    ctx.arc(rand() * 512, rand() * 256, 3 + rand() * 9, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = toTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** 柔和径向光晕（日冕 / 辉光精灵用；中心亮 → 边缘透明）。 */
export function glowTexture(inner: string, outer: string): THREE.CanvasTexture {
  const [canvas, ctx] = canvas2d(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, outer);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return toTexture(canvas);
}

/** 星云：极柔和的径向色团（低饱和、低透明，使用方再乘 opacity）。 */
export function nebulaTexture(color: string): THREE.CanvasTexture {
  const [canvas, ctx] = canvas2d(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, color);
  g.addColorStop(0.55, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.globalAlpha = 1;
  return toTexture(canvas);
}

/** 土星环带纹理（512×64，冰晶环带，低饱和）。 */
export function ringTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = canvas2d(512, 64);
  const rand = seeded(0x51ab);
  ctx.clearRect(0, 0, 512, 64);
  for (let x = 0; x < 512; x += 2) {
    const band = Math.sin(x * 0.11) * 0.5 + Math.sin(x * 0.031 + 1.7) * 0.5;
    const a = 0.22 + Math.max(0, band) * 0.4 + rand() * 0.08;
    ctx.fillStyle = `rgba(214,216,224,${Math.min(0.6, a)})`;
    ctx.fillRect(x, 0, 2, 64);
  }
  // 内缘一条细金线（克制点缀）。
  ctx.fillStyle = "rgba(212,175,55,0.5)";
  ctx.fillRect(0, 30, 512, 1.5);
  return toTexture(canvas);
}

/** 名称标签精灵纹理（小字、55% 白、克制）。 */
export function labelTexture(text: string): THREE.CanvasTexture {
  const [canvas, ctx] = canvas2d(256, 64);
  ctx.clearRect(0, 0, 256, 64);
  ctx.font = "600 26px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.fillText(text, 128, 34);
  return toTexture(canvas);
}

/** 太阳中心 ₿（官方 ₿ 字符，非字母替代）。 */
export function btcSymbolTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = canvas2d(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.font = "700 150px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(245,180,60,0.8)";
  ctx.shadowBlur = 22;
  ctx.fillStyle = "#F7C948";
  ctx.fillText("₿", 128, 138);
  return toTexture(canvas);
}

/** 流星拖尾（256×32，亮头 → 透明尾）。 */
export function meteorTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = canvas2d(256, 32);
  const g = ctx.createLinearGradient(256, 0, 0, 0);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.25, "rgba(245,200,90,0.55)");
  g.addColorStop(1, "rgba(245,200,90,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 12, 256, 7);
  const rg = ctx.createRadialGradient(248, 16, 0, 248, 16, 14);
  rg.addColorStop(0, "rgba(255,255,255,0.9)");
  rg.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(248, 16, 14, 0, Math.PI * 2);
  ctx.fill();
  return toTexture(canvas);
}

const logoCache = new Map<string, Promise<THREE.Texture | null>>();

/** 加载官方 Logo 图片为 three 纹理（CoinIcon 同款 URL；失败返回 null）。 */
export function loadLogoTexture(url: string): Promise<THREE.Texture | null> {
  const hit = logoCache.get(url);
  if (hit) return hit;
  const p = new Promise<THREE.Texture | null>((resolve) => {
    new THREE.TextureLoader().load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        resolve(tex);
      },
      undefined,
      () => resolve(null),
    );
  });
  logoCache.set(url, p);
  return p;
}
