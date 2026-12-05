/**
 * GALACTIC ATLAS — 银河背景层（任务 A）。
 *
 * Hero 环境背景（Three.js WebGL，复用 SolarSystemStage 的背景模式：
 * 真实星海 + 星云精灵，程序化 Canvas 纹理，无外部贴图依赖）。
 * 只做背景，不含链节点（CTO 裁定 M10 方案一：太阳系保留为唯一链详情
 * 模块，不得另建第二套 21 链星图）；不含流星与交互（任务 C）。
 *
 * 挂载约定（任务 D 接线）：由调用方以 dynamic(ssr: false) 挂载到
 * HeroVisual 的 relative 容器内首位；本组件自身 absolute inset-0，
 * pointer-events 一律不拦截（不挡搜索/按钮/链接/触摸/滚动），
 * touchAction: pan-y（竖滑滚页面不受 Canvas 拦截）。
 *
 * 性能纪律（与 SolarSystemStage 同款）：离开视口 / 切后台即停渲染；
 * prefers-reduced-motion 时只渲染一帧静态星图；组件卸载时清理
 * requestAnimationFrame、监听器与全部 GPU 资源。
 * 强度切换：客户端读 ?galaxy=low|med|high（默认 med），低端设备
 * 自动降一档（见 galactic.config.ts）。
 */
"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { glowTexture, nebulaTexture } from "@/components/home/solar-system/textures";
import {
  DEFAULT_GALAXY_INTENSITY,
  GALAXY_COLORS,
  GALAXY_INTENSITY_CONFIG,
  NEBULA_ARM_COLORS,
  parseGalaxyParam,
  resolveGalaxyIntensity,
  shouldRenderStatic,
  type GalaxyIntensity,
} from "./galactic.config";

interface GalaxyBackgroundProps {
  /** 显式指定强度；不传则读 ?galaxy= 参数，缺省 med。 */
  intensity?: GalaxyIntensity;
  /** 容器类名补充（定位与 pointer-events 由组件自带，不可覆盖）。 */
  className?: string;
}

/** 星点在相机前方的分布盒（x 宽、y 高、z 纵深；相机位于 z=60 处）。 */
const STAR_BOX = { x: 95, y: 38, zMin: -90, zMax: -15 } as const;

export default function GalaxyBackground({ intensity, className }: GalaxyBackgroundProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let disposed = false;

    /* ---------- 强度解析：?galaxy= 参数 → 低端自动降档 ---------- */
    const param = new URLSearchParams(window.location.search).get("galaxy");
    const requested = intensity ?? parseGalaxyParam(param);
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const resolved = resolveGalaxyIntensity(requested, {
      deviceMemory: nav.deviceMemory,
      hardwareConcurrency: navigator.hardwareConcurrency,
      reducedMotion,
      saveData: nav.connection?.saveData,
    });
    const cfg = GALAXY_INTENSITY_CONFIG[resolved];
    const staticOnly = shouldRenderStatic({ reducedMotion });
    container.dataset.galaxyIntensity = resolved;

    /* ---------- 渲染器（透明底：页底色 #050914 透出，无硬矩形边） ---------- */
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "low-power",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, cfg.pixelRatioCap));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "pan-y";
    renderer.domElement.style.pointerEvents = "none";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 500);
    camera.position.set(0, 0, 60);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(v: T): T => {
      disposables.push(v);
      return v;
    };

    /* ---------- 星海：远 / 中 / 近三层 + 环境尘埃 ---------- */
    const galaxyGroup = new THREE.Group();
    scene.add(galaxyGroup);

    const makeStars = (
      count: number,
      size: number,
      color: number,
      opacity: number,
      map: THREE.Texture | null,
    ): THREE.PointsMaterial => {
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() * 2 - 1) * STAR_BOX.x;
        pos[i * 3 + 1] = (Math.random() * 2 - 1) * STAR_BOX.y;
        pos[i * 3 + 2] = STAR_BOX.zMin + Math.random() * (STAR_BOX.zMax - STAR_BOX.zMin);
      }
      const geo = track(new THREE.BufferGeometry());
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const mat = track(
        new THREE.PointsMaterial({
          color,
          size,
          sizeAttenuation: true,
          transparent: true,
          opacity,
          depthWrite: false,
          ...(map ? { map, blending: THREE.AdditiveBlending } : {}),
        }),
      );
      galaxyGroup.add(new THREE.Points(geo, mat));
      return mat;
    };

    // 星点贴图：白色径向柔光（与近层、ConstellationMap、MeteorEngine
    // 同款），四层共用——无贴图的 PointsMaterial 默认渲染方形点，
    // 任务 E 实拍确认方形显生硬，改圆点；贴图由材质 color 着色。
    const starDot = track(glowTexture("rgba(255,255,255,1)", "rgba(255,255,255,0)"));
    // 远层：小、暗、铺满（银白）；中层：中等亮度（冰蓝白）。
    makeStars(cfg.farStars, 1.2, 0xffffff, 0.55, starDot);
    makeStars(cfg.midStars, 2.0, 0xcfe4ff, 0.75, starDot);
    // 尘埃：极淡紫色微光（粒子层）。
    makeStars(cfg.dust, 0.9, 0x8b7fd4, 0.28, starDot);
    // 近层：带辉光的亮星（圆形柔光贴图，加色混合）。
    const nearMat = makeStars(cfg.nearStars, 3.4, 0xbfe3ff, 0.9, starDot);

    /* ---------- 银河旋臂：星云精灵沿两条对数螺线分布（椭圆压扁贴合 Hero 宽带） ---------- */
    const armGroup = new THREE.Group();
    galaxyGroup.add(armGroup);
    for (let i = 0; i < cfg.nebulae; i++) {
      const t = cfg.nebulae === 1 ? 0.5 : i / (cfg.nebulae - 1);
      const arm = i % 2; // 两条旋臂交替
      const theta = -0.4 * Math.PI + t * 1.5 * Math.PI + arm * Math.PI;
      const r = 16 + t * 68;
      const x = r * Math.cos(theta);
      const y = r * Math.sin(theta) * 0.42 + 4; // 椭圆压扁：贴合 Hero 宽高比
      const z = -55 - t * 12;
      const color = NEBULA_ARM_COLORS[i % NEBULA_ARM_COLORS.length];
      const mat = track(
        new THREE.SpriteMaterial({
          map: track(nebulaTexture(color)),
          transparent: true,
          // 内臂亮、外臂淡；整体不透明度上限 0.30（保前景文字对比度）。
          opacity: cfg.nebulaOpacity * (0.55 + 0.45 * cfg.armBrightness * (1 - t * 0.5)),
          depthWrite: false,
        }),
      );
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(x, y, z);
      const scale = 38 + t * 32;
      sprite.scale.set(scale, scale, 1);
      armGroup.add(sprite);
    }

    /* ---------- 银河核心辉光：词标上方中央，紫罗兰微光（不压文字） ---------- */
    const coreMat = track(
      new THREE.SpriteMaterial({
        map: track(nebulaTexture(GALAXY_COLORS.nebulaViolet)),
        transparent: true,
        opacity: cfg.coreGlowOpacity,
        depthWrite: false,
      }),
    );
    const core = new THREE.Sprite(coreMat);
    core.position.set(0, 8, -62);
    core.scale.set(95, 95, 1);
    galaxyGroup.add(core);

    /* ---------- 尺寸：窄屏压扁旋臂组（核心与内臂留在视野内） ---------- */
    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      const aspect = w / h;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      armGroup.scale.x = Math.min(1, aspect / 1.6);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    /* ---------- 暂停纪律：离开视口 / 切后台即停渲染 ---------- */
    const state = { visible: !document.hidden, inView: true, raf: 0 };
    const onVisibility = () => {
      state.visible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibility);
    const io = new IntersectionObserver((entries) => {
      state.inView = entries[0]?.isIntersecting ?? true;
    });
    io.observe(container);

    /* ---------- 主循环：缓慢漂移 + 亮星闪烁（减弱动效时只渲染一帧） ---------- */
    const clock = new THREE.Clock();
    const nearBaseOpacity = cfg.nearStars > 0 ? 0.9 : 0;
    const animate = () => {
      if (disposed) return;
      state.raf = requestAnimationFrame(animate);
      if (!state.visible || !state.inView) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      galaxyGroup.rotation.z += dt * cfg.driftSpeed;
      if (cfg.twinkle) {
        nearMat.opacity = nearBaseOpacity * (0.85 + 0.15 * Math.sin(t * 1.3));
      }
      renderer.render(scene, camera);
    };

    if (staticOnly) {
      // prefers-reduced-motion：只渲染一帧静态星图，不启动循环。
      renderer.render(scene, camera);
    } else {
      state.raf = requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(state.raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [intensity]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-galaxy-intensity={intensity ?? DEFAULT_GALAXY_INTENSITY}
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className ?? ""}`}
    />
  );
}
