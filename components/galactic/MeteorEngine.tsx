/**
 * GALACTIC ATLAS — 流星/粒子/交互特效层（任务 C）。
 *
 * Three.js WebGL 特效层，与 GalaxyBackground（任务 A）、ConstellationMap
 * （任务 B）分层画布、共用暂停/降级纪律：离开视口 / 切后台即停渲染；
 * prefers-reduced-motion 时不飞流星、交互只给静态单帧反馈。
 *
 * 复用口径（CTO 裁定：不建第三套流星系统）：
 * - 流星渲染与飞行模型复用太阳系 SolarSystemStage：同一张
 *   meteorTexture() 金白拖尾贴图、同一飞行时长 1800ms
 *   （@/lib/solar-system 的 METEOR_DURATION_MS）、同一不透明度
 *   包络 sin(πt)×0.65、同一方向角 atan2；单精灵复用，并发上限 1 颗。
 * - 流星间隔取 galactic.config.ts 各档 meteorIntervalMs
 *   （low 120s / med 60s / high 30s），再加 ±30% 随机抖动。
 * - 手动冷却 10 秒（与地球仪 meteor.ts 同值）：点 Logo / 提交搜索
 *   触发的交互流星 10 秒内只飞一颗；星环本身不受冷却限制（每点必有
 *   反馈，单环复用、重触发即重启）。
 *
 * 特效三件套（全部由 lib/galactic-interactions.ts 的事件总线驱动，
 * InteractionController 发、本层收）：
 * - 流星：welcome（首次进入一次，挂载后 1.2s）、ambient（普通，
 *   受控随机 70%）、galactic（银河，30%，紫色 tint 更亮）、
 *   interaction（交互触发，Logo / 搜索提交，金色 tint）。
 * - 星环：点 Logo 触发，金色环自 Logo 处扩散（Logo 在页眉、容器
 *   上方时环心钳到容器顶缘内，下弧扫入 Hero）；搜索提交触发能量
 *   扩散，冰蓝大环自搜索框处扩散（提交本身照常走，绝不拦截）。
 * - 聚拢：搜索框聚焦时 48 颗星点自全容器向搜索框中心收拢（簇半径
 *   7 世界单位），失焦时散回原位；聚拢目标取搜索框实测中心坐标
 *   （InteractionController 由 DOM rect 换算传入，非写死坐标）。
 *
 * 挂载约定（任务 D 接线）：由调用方以 dynamic(ssr: false) 挂载到
 * HeroVisual 的 relative 容器内、ConstellationMap 之后；本组件自身
 * absolute inset-0，pointer-events 一律不拦截，touchAction: pan-y。
 * 调试探针（实拍断言用）：容器 data-galaxy-effects 记录已触发的
 * 特效名（逗号分隔，如 welcome,ring:logo,burst:search），
 * data-galaxy-meteors 记录流星发射计数。
 */
"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { glowTexture, meteorTexture } from "@/components/home/solar-system/textures";
import { METEOR_DURATION_MS } from "@/lib/solar-system";
import {
  GALACTIC_BURST_DURATION_MS,
  GALACTIC_BURST_MAX_RADIUS,
  GALACTIC_GATHER_CLUSTER_RADIUS,
  GALACTIC_GATHER_PARTICLES,
  GALACTIC_RING_DURATION_MS,
  GALACTIC_RING_MAX_RADIUS,
  GALACTIC_WELCOME_DELAY_MS,
  clamp,
  gatherPointPositions,
  isManualCooling,
  meteorEndpoints,
  meteorOpacityAt,
  meteorPositionAt,
  meteorRotationAt,
  nextAmbientIntervalMs,
  onGalacticEffect,
  pickAmbientKind,
  ringOpacityAt,
  ringRadiusAt,
  smoothstep01,
  type GalacticEffectEvent,
  type GalacticMeteorKind,
} from "@/lib/galactic-interactions";
import {
  DEFAULT_GALAXY_INTENSITY,
  GALAXY_COLORS,
  GALAXY_INTENSITY_CONFIG,
  parseGalaxyParam,
  resolveGalaxyIntensity,
  shouldRenderStatic,
  type GalaxyIntensity,
} from "./galactic.config";
import { projectNormalized } from "@/lib/galactic";

interface MeteorEngineProps {
  /** 显式指定强度；不传则读 ?galaxy= 参数，缺省 med（与背景/星图层同档）。 */
  intensity?: GalaxyIntensity;
  /** 容器类名补充（定位与 pointer-events 由组件自带，不可覆盖）。 */
  className?: string;
}

/** 与背景/星图层同款相机（fov 55°、相机 z=60），投影口径一致。 */
const CAMERA_Z = 60;
/** 流星精灵尺寸（世界单位；太阳系同款 16×1.6，Hero 可见高约 62）。 */
const METEOR_SCALE = { x: 16, y: 1.6 } as const;
/** 聚拢星点尺寸。 */
const GATHER_POINT_SIZE = 1.4;
/** 聚拢动画时长（毫秒）：收拢 0.8s、散开 1.2s。 */
const GATHER_IN_MS = 800;
const GATHER_OUT_MS = 1200;
/** 聚拢点位种子（定死，刷新不跳变）。 */
const GATHER_SEED = 0x9e3779b9;
/** 特效日志上限（防 data 属性无限增长）。 */
const EFFECT_LOG_MAX = 32;

/** 流星种类 → 精灵 tint（纹理本身金白；galactic 紫、interaction 金）。 */
const METEOR_TINT: Record<GalacticMeteorKind, number> = {
  welcome: 0xffffff,
  ambient: 0xffffff,
  galactic: 0xa78bfa,
  interaction: 0xe8c97a,
};

export default function MeteorEngine({ intensity, className }: MeteorEngineProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let disposed = false;

    /* ---------- 强度解析：?galaxy= 参数 → 低端自动降档（与 A/B 层同款） ---------- */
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

    /* ---------- 渲染器（透明底、pointer-events 一律不拦截） ---------- */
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
    camera.position.set(0, 0, CAMERA_Z);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(v: T): T => {
      disposables.push(v);
      return v;
    };

    const whiteGlow = track(glowTexture("rgba(255,255,255,1)", "rgba(255,255,255,0)"));

    /* ---------- 特效日志（实拍断言探针） ---------- */
    const effectLog: string[] = [];
    let meteorCount = 0;
    const logEffect = (name: string) => {
      effectLog.push(name);
      if (effectLog.length > EFFECT_LOG_MAX) effectLog.splice(0, effectLog.length - EFFECT_LOG_MAX);
      container.dataset.galaxyEffects = effectLog.join(",");
      container.dataset.galaxyMeteors = String(meteorCount);
    };

    /* ---------- 流星：单精灵复用（太阳系同款），归一化起止点 ---------- */
    const meteorMat = track(
      new THREE.SpriteMaterial({
        map: meteorTexture(),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const meteor = new THREE.Sprite(meteorMat);
    meteor.scale.set(METEOR_SCALE.x, METEOR_SCALE.y, 1);
    meteor.visible = false;
    scene.add(meteor);
    const meteorState = {
      active: false,
      kind: "ambient" as GalacticMeteorKind,
      start: 0,
      from: { nx: 0.5, ny: 0 },
      to: { nx: 0.5, ny: 1 },
      /** 下次环境流星最早发射时刻（performance.now 基准）。 */
      nextAt: 0,
      welcomeFired: false,
      lastManualAt: null as number | null,
    };
    const mountAt = performance.now();
    // 欢迎流星：挂载后 1.2s 发一次（只一次；减弱动效时不发）。
    meteorState.nextAt = staticOnly ? Number.POSITIVE_INFINITY : mountAt + GALACTIC_WELCOME_DELAY_MS;

    const launchMeteor = (kind: GalacticMeteorKind, now: number, origin?: { nx: number; ny: number }) => {
      const ends = meteorEndpoints(kind, Math.random, origin);
      meteorState.active = true;
      meteorState.kind = kind;
      meteorState.start = now;
      meteorState.from = ends.from;
      meteorState.to = ends.to;
      (meteorMat as THREE.SpriteMaterial).color.setHex(METEOR_TINT[kind]);
      meteor.visible = true;
      meteorCount += 1;
      logEffect(`meteor:${kind}`);
      if (kind === "welcome") meteorState.welcomeFired = true;
      if (kind === "interaction") meteorState.lastManualAt = now;
    };

    const finishMeteor = (now: number) => {
      meteorState.active = false;
      meteor.visible = false;
      // 下次环境流星：基础间隔 × [0.7, 1.3] 随机抖动。
      meteorState.nextAt = now + nextAmbientIntervalMs(cfg.meteorIntervalMs, Math.random);
    };

    /* ---------- 星环：Logo 金环 + 搜索冰蓝能量环（太阳系光波环同款 RingGeometry） ---------- */
    const makeRing = (colorHex: string) => {
      const geo = track(new THREE.RingGeometry(0.96, 1, 72));
      const mat = track(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(colorHex),
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, mat };
    };
    const logoRing = makeRing(GALAXY_COLORS.gold);
    const searchBurst = makeRing(GALAXY_COLORS.starIce);
    const ringState = {
      active: false,
      start: 0,
      center: { nx: 0.5, ny: 0.02 },
      duration: GALACTIC_RING_DURATION_MS,
      maxRadius: GALACTIC_RING_MAX_RADIUS,
      mesh: logoRing.mesh,
      mat: logoRing.mat,
    };
    const burstState = {
      active: false,
      start: 0,
      center: { nx: 0.5, ny: 0.3 },
      duration: GALACTIC_BURST_DURATION_MS,
      maxRadius: GALACTIC_BURST_MAX_RADIUS,
      mesh: searchBurst.mesh,
      mat: searchBurst.mat,
    };

    /* ---------- 聚拢星点：48 颗，失焦散布全容器、聚焦收拢到搜索框 ---------- */
    const gatherDefs = gatherPointPositions(GALACTIC_GATHER_PARTICLES, GATHER_SEED);
    const gatherGeo = track(new THREE.BufferGeometry());
    const gatherPos = new Float32Array(GALACTIC_GATHER_PARTICLES * 3);
    gatherGeo.setAttribute("position", new THREE.BufferAttribute(gatherPos, 3));
    const gatherMat = track(
      new THREE.PointsMaterial({
        color: new THREE.Color(GALAXY_COLORS.starIce),
        size: GATHER_POINT_SIZE,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        map: whiteGlow,
        blending: THREE.AdditiveBlending,
      }),
    );
    const gatherPoints = new THREE.Points(gatherGeo, gatherMat);
    gatherPoints.visible = false;
    scene.add(gatherPoints);
    const gatherState = {
      target: null as { nx: number; ny: number } | null,
      /** 当前聚拢因子 0–1（0=全散、1=全聚）。 */
      g: 0,
      /** 目标因子（聚焦→1、失焦→0）。 */
      targetG: 0,
      /** 本次过渡起止时刻。 */
      fromG: 0,
      transitionStart: 0,
      transitionMs: GATHER_IN_MS,
    };

    /* ---------- 坐标：归一化 → 世界（与 A/B 层同款相机，随容器宽高比实时算） ---------- */
    const worldOf = (nx: number, ny: number, z = 0): THREE.Vector3 => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      const p = projectNormalized(nx, ny, w / h);
      return new THREE.Vector3(p.x, p.y, z);
    };

    const placeGather = () => {
      const g = smoothstep01(gatherState.g);
      const target = gatherState.target ?? { nx: 0.5, ny: 0.3 };
      const targetW = worldOf(target.nx, target.ny, 0.5);
      for (let i = 0; i < gatherDefs.length; i++) {
        const def = gatherDefs[i];
        const homeW = worldOf(def.home.nx, def.home.ny, 0.5);
        const cx = targetW.x + def.offset.dx * GALACTIC_GATHER_CLUSTER_RADIUS;
        const cy = targetW.y + def.offset.dy * GALACTIC_GATHER_CLUSTER_RADIUS;
        gatherPos[i * 3] = homeW.x + (cx - homeW.x) * g;
        gatherPos[i * 3 + 1] = homeW.y + (cy - homeW.y) * g;
        gatherPos[i * 3 + 2] = 0.5;
      }
      gatherGeo.attributes.position.needsUpdate = true;
      gatherMat.opacity = 0.9 * g;
      gatherPoints.visible = g > 0.01;
    };

    const renderStatic = () => {
      renderer.render(scene, camera);
    };

    /* ---------- 尺寸 ---------- */
    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      placeGather();
      if (staticOnly) renderStatic();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    /* ---------- 暂停纪律：离开视口 / 切后台即停渲染（与 A/B 层同款） ---------- */
    const state = { visible: !document.hidden, inView: true, raf: 0 };
    const onVisibility = () => {
      state.visible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibility);
    const io = new IntersectionObserver((entries) => {
      state.inView = entries[0]?.isIntersecting ?? true;
    });
    io.observe(container);

    /* ---------- 事件总线：InteractionController 发、本层收 ---------- */
    const handleEffect = (e: GalacticEffectEvent) => {
      const now = performance.now();
      if (e.kind === "meteor") {
        const kind = e.meteorKind ?? "ambient";
        if (staticOnly) {
          logEffect("meteor:skipped-static");
          return;
        }
        if (meteorState.active) return; // 并发上限 1：在飞的未完不叠加
        if (kind === "interaction" && isManualCooling(now, meteorState.lastManualAt)) {
          logEffect("meteor:cooling");
          return;
        }
        launchMeteor(kind, now, { nx: e.nx, ny: e.ny });
        return;
      }
      if (e.kind === "ring") {
        // 星环：每点必有反馈（单环复用，重触发即重启）；减弱动效时只画一帧静态环。
        ringState.active = true;
        ringState.start = now;
        ringState.center = { nx: clamp(e.nx, 0.02, 0.98), ny: clamp(e.ny, 0.0, 0.98) };
        ringState.duration = GALACTIC_RING_DURATION_MS;
        ringState.maxRadius = GALACTIC_RING_MAX_RADIUS;
        ringState.mesh = logoRing.mesh;
        ringState.mat = logoRing.mat;
        ringState.mesh.visible = true;
        logEffect("ring:logo");
        if (staticOnly) {
          const c = worldOf(ringState.center.nx, ringState.center.ny, 0);
          ringState.mesh.position.copy(c);
          ringState.mesh.scale.setScalar(ringRadiusAt(0.6, ringState.maxRadius));
          ringState.mat.opacity = ringOpacityAt(0.6);
          renderStatic();
        }
        return;
      }
      if (e.kind === "burst") {
        burstState.active = true;
        burstState.start = now;
        burstState.center = { nx: clamp(e.nx, 0.02, 0.98), ny: clamp(e.ny, 0.02, 0.98) };
        burstState.duration = GALACTIC_BURST_DURATION_MS;
        burstState.maxRadius = GALACTIC_BURST_MAX_RADIUS;
        burstState.mesh = searchBurst.mesh;
        burstState.mat = searchBurst.mat;
        burstState.mesh.visible = true;
        logEffect("burst:search");
        if (staticOnly) {
          const c = worldOf(burstState.center.nx, burstState.center.ny, 0);
          burstState.mesh.position.copy(c);
          burstState.mesh.scale.setScalar(ringRadiusAt(0.6, burstState.maxRadius));
          burstState.mat.opacity = ringOpacityAt(0.6);
          renderStatic();
        }
        // 搜索提交同时触发一颗交互流星（冷却内则只出环、不出流星）。
        if (!staticOnly && !meteorState.active && !isManualCooling(now, meteorState.lastManualAt)) {
          launchMeteor("interaction", now, { nx: e.nx, ny: e.ny });
        }
        return;
      }
      if (e.kind === "gather") {
        gatherState.target = { nx: clamp(e.nx, 0.02, 0.98), ny: clamp(e.ny, 0.02, 0.98) };
        gatherState.fromG = gatherState.g;
        gatherState.targetG = 1;
        gatherState.transitionStart = now;
        gatherState.transitionMs = GATHER_IN_MS;
        logEffect("gather:search");
        if (staticOnly) {
          gatherState.g = 1;
          placeGather();
          renderStatic();
        }
        return;
      }
      if (e.kind === "disperse") {
        gatherState.fromG = gatherState.g;
        gatherState.targetG = 0;
        gatherState.transitionStart = now;
        gatherState.transitionMs = GATHER_OUT_MS;
        logEffect("disperse:search");
        if (staticOnly) {
          gatherState.g = 0;
          placeGather();
          renderStatic();
        }
        return;
      }
    };
    const unsubscribe = onGalacticEffect(handleEffect);

    /* ---------- 主循环：流星飞行 + 星环扩散 + 聚拢过渡 ---------- */
    const animate = () => {
      if (disposed) return;
      state.raf = requestAnimationFrame(animate);
      if (!state.visible || !state.inView) return;
      const now = performance.now();

      // 欢迎流星：挂载后 1.2s 发一次（只一次；若当时有流星在飞则顺延）。
      if (!meteorState.welcomeFired && !meteorState.active && now >= meteorState.nextAt) {
        launchMeteor("welcome", now);
      } else if (
        meteorState.welcomeFired &&
        !meteorState.active &&
        now >= meteorState.nextAt &&
        meteorState.nextAt > 0 &&
        meteorState.nextAt !== Number.POSITIVE_INFINITY
      ) {
        // 环境流星：受控随机（70% 普通 / 30% 银河），间隔取各档 meteorIntervalMs × [0.7, 1.3]。
        launchMeteor(pickAmbientKind(Math.random), now);
      }

      // 流星飞行（太阳系同款：线性飞行 + sin 包络不透明度 + 方向角旋转）。
      if (meteorState.active) {
        const t = (now - meteorState.start) / METEOR_DURATION_MS;
        if (t >= 1) {
          finishMeteor(now);
        } else {
          const fromW = worldOf(meteorState.from.nx, meteorState.from.ny, -2);
          const toW = worldOf(meteorState.to.nx, meteorState.to.ny, -2);
          const p = meteorPositionAt(fromW, toW, t);
          meteor.position.set(p.x, p.y, -2);
          meteorMat.rotation = meteorRotationAt(fromW, toW);
          meteorMat.opacity = meteorOpacityAt(t);
        }
      }

      // 星环扩散（Logo 金环）。
      if (ringState.active) {
        const t = (now - ringState.start) / ringState.duration;
        if (t >= 1) {
          ringState.active = false;
          ringState.mesh.visible = false;
        } else {
          const c = worldOf(ringState.center.nx, ringState.center.ny, 0);
          ringState.mesh.position.copy(c);
          ringState.mesh.scale.setScalar(Math.max(0.05, ringRadiusAt(t, ringState.maxRadius)));
          ringState.mat.opacity = ringOpacityAt(t);
        }
      }

      // 能量扩散（搜索提交冰蓝大环）。
      if (burstState.active) {
        const t = (now - burstState.start) / burstState.duration;
        if (t >= 1) {
          burstState.active = false;
          burstState.mesh.visible = false;
        } else {
          const c = worldOf(burstState.center.nx, burstState.center.ny, 0);
          burstState.mesh.position.copy(c);
          burstState.mesh.scale.setScalar(Math.max(0.05, ringRadiusAt(t, burstState.maxRadius)));
          burstState.mat.opacity = ringOpacityAt(t);
        }
      }

      // 聚拢过渡（聚焦收拢 0.8s、失焦散开 1.2s，smoothstep 平滑）。
      if (gatherState.g !== gatherState.targetG) {
        const t = (now - gatherState.transitionStart) / gatherState.transitionMs;
        if (t >= 1) {
          gatherState.g = gatherState.targetG;
        } else {
          gatherState.g =
            gatherState.fromG + (gatherState.targetG - gatherState.fromG) * smoothstep01(t);
        }
        placeGather();
      }

      renderer.render(scene, camera);
    };

    if (staticOnly) {
      // 减弱动效：只渲染一帧（空场景；交互来时再按事件各画一帧静态反馈）。
      renderStatic();
    } else {
      state.raf = requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(state.raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      unsubscribe();
      meteor.visible = false;
      logoRing.mesh.visible = false;
      searchBurst.mesh.visible = false;
      gatherPoints.visible = false;
      scene.remove(meteor, logoRing.mesh, searchBurst.mesh, gatherPoints);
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
      data-galaxy-effects=""
      data-galaxy-meteors="0"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className ?? ""}`}
    />
  );
}
