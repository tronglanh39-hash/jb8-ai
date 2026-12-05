/**
 * GALACTIC ATLAS — Hero 星图导航语言层（任务 B）。
 *
 * Three.js WebGL 星图层，与 GalaxyBackground（任务 A）分层画布、
 * 共用暂停/降级纪律：离开视口 / 切后台即停渲染；prefers-reduced-motion
 * 时只渲染一帧静态星图；强度读 ?galaxy= 参数（默认 med），低端设备
 * 自动降一档（galactic.config.ts 的 resolveGalaxyIntensity）。
 *
 * CTO 裁定 M10 方案一（红线）：星图只是导航语言——星点与航道把
 * 视线引向搜索框与三张入口卡片；绝不建第二套 21 链星图，不映射
 * 任何链、不读任何链数据。航道全部是装饰性引导线（kind "guide"，
 * 见 lib/galactic.ts 航道关系证据表），不表达任何数据关系。
 *
 * 挂载约定（任务 D 接线）：由调用方以 dynamic(ssr: false) 挂载到
 * HeroVisual 的 relative 容器内、GalaxyBackground 之后；本组件自身
 * absolute inset-0，pointer-events 一律不拦截（不挡搜索/按钮/链接/
 * 触摸/滚动），touchAction: pan-y（竖滑滚页面不受 Canvas 拦截）。
 * 节点位置由 lib/galactic.ts 的布局表定死（刷新不跳变），随容器
 * 宽高比选宽/窄档；尺寸变化时重建位置。
 */
"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { glowTexture } from "@/components/home/solar-system/textures";
import {
  DEFAULT_GALAXY_INTENSITY,
  parseGalaxyParam,
  resolveGalaxyIntensity,
  shouldRenderStatic,
  type GalaxyIntensity,
} from "./galactic.config";
import {
  getConstellationLayout,
  laneLinkStarPositions,
  nodeColorHex,
  projectNormalized,
  sampleLaneCurve,
  type ConstellationLayout,
} from "@/lib/galactic";

interface ConstellationMapProps {
  /** 显式指定强度；不传则读 ?galaxy= 参数，缺省 med（与背景层同档）。 */
  intensity?: GalaxyIntensity;
  /** 容器类名补充（定位与 pointer-events 由组件自带，不可覆盖）。 */
  className?: string;
}

/** 与 GalaxyBackground 同款相机（fov 55°、相机 z=60），投影口径一致。 */
const CAMERA_Z = 60;
/** 航道线采样段数（贝塞尔曲线离散化）。 */
const LANE_SEGMENTS = 24;
/** 航道线基础不透明度（加色混合下已足够醒目，再亮会抢前景文字）。 */
const LANE_OPACITY = 0.42;
/** 节点辉光精灵基础尺寸（世界单位；乘节点 size 系数）。 */
const NODE_GLOW_SCALE = 6.5;
/** 节点亮核精灵基础尺寸（世界单位）。 */
const NODE_CORE_SCALE = 2.0;
/** 链点星尺寸。 */
const LINK_STAR_SIZE = 1.7;

export default function ConstellationMap({ intensity, className }: ConstellationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let disposed = false;

    /* ---------- 强度解析：?galaxy= 参数 → 低端自动降档（与背景层同款） ---------- */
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
    const staticOnly = shouldRenderStatic({ reducedMotion });
    container.dataset.galaxyIntensity = resolved;

    /* ---------- 渲染器（透明底、pointer-events 一律不拦截） ---------- */
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "low-power",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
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

    // 共享白色辉光贴图（节点色由材质 color  tint，不必每节点一张贴图）。
    const whiteGlow = track(glowTexture("rgba(255,255,255,1)", "rgba(255,255,255,0)"));

    const constellationGroup = new THREE.Group();
    scene.add(constellationGroup);

    // 节点辉光材质（供闪烁循环调 opacity；每节点一个材质实例）。
    const twinkleMats: Array<{ mat: THREE.SpriteMaterial; base: number; phase: number }> = [];

    const disposeGroupChildren = (group: THREE.Group) => {
      for (const child of [...group.children]) {
        group.remove(child);
        child.traverse((obj) => {
          const mesh = obj as THREE.Points | THREE.Line | THREE.Sprite;
          const geo = (mesh as THREE.Points).geometry as THREE.BufferGeometry | undefined;
          if (geo) geo.dispose();
          const mat = (mesh as THREE.Points).material as THREE.Material | undefined;
          if (mat) mat.dispose();
        });
      }
    };

    /* ---------- 重建：按当前容器宽高比选布局档，节点/航道/链点星一次建齐 ---------- */
    const build = () => {
      disposeGroupChildren(constellationGroup);
      twinkleMats.length = 0;
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      const aspect = w / h;
      const layout: ConstellationLayout = getConstellationLayout(aspect);
      container.dataset.constellationLayout = layout.variant;

      const place = (nx: number, ny: number, z = 0): THREE.Vector3 => {
        const p = projectNormalized(nx, ny, aspect);
        return new THREE.Vector3(p.x, p.y, z);
      };

      // 节点：辉光精灵 + 亮核精灵（亮核不闪烁，辉光缓慢呼吸）。
      layout.nodes.forEach((node, i) => {
        const hex = nodeColorHex(node);
        const pos = place(node.nx, node.ny, 0);
        const glowMat = new THREE.SpriteMaterial({
          map: whiteGlow,
          color: new THREE.Color(hex),
          transparent: true,
          opacity: 0.75,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const glow = new THREE.Sprite(glowMat);
        glow.position.copy(pos);
        const s = NODE_GLOW_SCALE * node.size;
        glow.scale.set(s, s, 1);
        constellationGroup.add(glow);
        twinkleMats.push({ mat: glowMat, base: 0.75, phase: i * 1.7 });

        const coreMat = new THREE.SpriteMaterial({
          map: whiteGlow,
          color: new THREE.Color("#ffffff"),
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const core = new THREE.Sprite(coreMat);
        core.position.copy(pos);
        const cs = NODE_CORE_SCALE * node.size;
        core.scale.set(cs, cs, 1);
        constellationGroup.add(core);
      });

      // 航道：二次贝塞尔线，顶点色由起点色渐变到终点色、两端淡出
      //（加色混合下黑色=不可见，故用颜色亮度做淡出包络）。
      const nodeById = new Map(layout.nodes.map((n) => [n.id, n]));
      for (const lane of layout.lanes) {
        const from = nodeById.get(lane.from);
        const to = nodeById.get(lane.to);
        if (!from || !to) continue;
        const curve = sampleLaneCurve(from, to, lane.bow, LANE_SEGMENTS);
        const positions = new Float32Array(curve.length * 3);
        const colors = new Float32Array(curve.length * 3);
        const cFrom = new THREE.Color(nodeColorHex(from));
        const cTo = new THREE.Color(nodeColorHex(to));
        curve.forEach((p, i) => {
          const t = i / (curve.length - 1);
          const wPos = place(p.nx, p.ny, -1);
          positions[i * 3] = wPos.x;
          positions[i * 3 + 1] = wPos.y;
          positions[i * 3 + 2] = wPos.z;
          // 淡出包络：两端→0、中间→1（sin 曲线，端点处严格为 0）。
          const envelope = Math.pow(Math.sin(Math.PI * t), 0.7);
          const c = cFrom.clone().lerp(cTo, t).multiplyScalar(envelope);
          colors[i * 3] = c.r;
          colors[i * 3 + 1] = c.g;
          colors[i * 3 + 2] = c.b;
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        const mat = new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: LANE_OPACITY,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        constellationGroup.add(new THREE.Line(geo, mat));

        // 链点星：沿航道的小亮点（数量随强度档变化，位置由种子定死）。
        const stars = laneLinkStarPositions(lane, layout, resolved);
        if (stars.length > 0) {
          const sp = new Float32Array(stars.length * 3);
          stars.forEach((s, i) => {
            const wPos = place(s.nx, s.ny, -0.5);
            sp[i * 3] = wPos.x;
            sp[i * 3 + 1] = wPos.y;
            sp[i * 3 + 2] = wPos.z;
          });
          const sGeo = new THREE.BufferGeometry();
          sGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
          const mid = cFrom.clone().lerp(cTo, 0.5);
          const sMat = new THREE.PointsMaterial({
            color: mid,
            size: LINK_STAR_SIZE,
            sizeAttenuation: true,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
            map: whiteGlow,
            blending: THREE.AdditiveBlending,
          });
          constellationGroup.add(new THREE.Points(sGeo, sMat));
        }
      }
    };

    build();

    /* ---------- 尺寸：相机宽高比跟随容器；布局档变化时重建 ---------- */
    let resizeRaf = 0;
    let lastVariant = container.dataset.constellationLayout;
    let lastAspect = container.clientWidth / Math.max(1, container.clientHeight);
    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      const aspect = w / h;
      const variant = getConstellationLayout(aspect).variant;
      if (variant !== lastVariant || Math.abs(aspect - lastAspect) > 0.05) {
        lastVariant = variant;
        lastAspect = aspect;
        build();
        if (staticOnly) renderer.render(scene, camera);
      }
    };
    resize();
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(resize);
    });
    ro.observe(container);

    /* ---------- 暂停纪律：离开视口 / 切后台即停渲染（与背景层同款） ---------- */
    const state = { visible: !document.hidden, inView: true, raf: 0 };
    const onVisibility = () => {
      state.visible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibility);
    const io = new IntersectionObserver((entries) => {
      state.inView = entries[0]?.isIntersecting ?? true;
    });
    io.observe(container);

    /* ---------- 主循环：节点辉光缓慢呼吸（减弱动效时只渲染一帧） ---------- */
    const clock = new THREE.Clock();
    const animate = () => {
      if (disposed) return;
      state.raf = requestAnimationFrame(animate);
      if (!state.visible || !state.inView) return;
      const t = clock.getElapsedTime();
      for (const { mat, base, phase } of twinkleMats) {
        mat.opacity = base * (0.82 + 0.18 * Math.sin(t * 1.1 + phase));
      }
      renderer.render(scene, camera);
    };

    if (staticOnly) {
      renderer.render(scene, camera);
    } else {
      state.raf = requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(state.raf);
      cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      disposeGroupChildren(constellationGroup);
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
      data-constellation-layout="wide"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className ?? ""}`}
    />
  );
}
