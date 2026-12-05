/**
 * 太阳系舞台 — Three.js 实时星轨（客户端）。
 *
 * 设计标准（用户 2026-12-03 置顶：高级金融观测台）：克制、精致、高级。
 * 深黑底 + 金/紫点缀；缓动只用平滑物理感（easeOutQuint / 线性，禁用
 * 弹性与弹跳）；光晕低透明度小半径；星云低饱和低透明；流星细而淡；
 * 粒子稀疏微光。动效全部保留（绽放/公转/自转/昼夜/光波/流星/扫描），
 * 但执行方式一律收敛。第一眼须是高级金融产品，不是儿童玩具。
 *
 * 性能与节制：像素比上限 2；离开视口 / 切后台即停渲染与计时；
 * prefers-reduced-motion 时只渲染一帧静态画面。
 */
"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  BLOOM_DURATION_MS,
  METEOR_DURATION_MS,
  METEOR_INTERVAL_MS,
  beltRockParams,
  keplerRadius,
  orbitRadiusForMode,
  radiusForMode,
  type SolarChainListItem,
  type SolarScaleMode,
} from "@/lib/solar-system";
import {
  btcSymbolTexture,
  glowTexture,
  labelTexture,
  loadLogoTexture,
  meteorTexture,
  nebulaTexture,
  nightEmissiveTexture,
  planetTexture,
  ringTexture,
  sunTexture,
} from "./textures";

const BG = 0x04030b;
const ORBIT_LINE_COLOR = 0x6a5ae0;
const SUN_LIGHT_COLOR = 0xffe0b0;
/** 夜面 Logo 贴花：球面盖片的角径（弧度，θ 与 φ 同宽，Logo 近似正方形、无明显拉伸）。 */
const LOGO_CAP_ANGLE = 0.9;
/** 盖片 Logo 中心方向（局部坐标：盖片以赤道为中心，Logo 中心朝 +X）。 */
const LOGO_CENTER_DIR = new THREE.Vector3(1, 0, 0);
/** 链名标签精灵的世界尺寸（宽 × 高）；放大时按镜头距离等比缩小（见主循环）。 */
const LABEL_W = 9;
const LABEL_H = 2.25;

function easeOutQuint(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - x, 5);
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

interface Body {
  chain: SolarChainListItem;
  /** 公转轨道组（倾角挂这里）。 */
  orbitGroup: THREE.Group;
  /** 自转轴倾角组。 */
  tiltGroup: THREE.Group;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  /** 轨道线缩放组（比例切换时整体缩放）。 */
  lineGroup: THREE.Group;
  /** 名称标签精灵（仅 8 大行星）。 */
  labelSprite: THREE.Sprite | null;
  /** 绽放顺序（太阳 0，行星按轨道由内向外）。 */
  bloomOrder: number;
}

interface StageProps {
  chains: SolarChainListItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  scaleMode: SolarScaleMode;
}

export default function SolarSystemStage({ chains, selectedId, onSelect, scaleMode }: StageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef({ selectedId, onSelect, scaleMode });
  useEffect(() => {
    liveRef.current = { selectedId, onSelect, scaleMode };
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container || chains.length === 0) return;
    let disposed = false;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(BG, 1);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "pan-y";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2500);
    camera.position.set(0, 58, 168);

    // 光照：太阳点光源（无衰减，昼夜分明）+ 微弱冷色环境光（夜面不死黑）。
    // B6 评估结论（2026-12-03 cf:preview 实测）：decay=2 + 光强 800 / 环境光 0.9
    // 仍不能让外行星清晰可见（海王星辐照仅约 0.33，暗蓝纹理下几乎不可见；
    // 再提光强则内行星先过曝，11→49 动态范围约 20 倍无解），故保留 decay=0
    // 作为已接受的风格化，不改。
    const sunLight = new THREE.PointLight(SUN_LIGHT_COLOR, 2.4, 0, 0);
    scene.add(sunLight);
    scene.add(new THREE.AmbientLight(0x2a3550, 0.55));

    const systemGroup = new THREE.Group();
    scene.add(systemGroup);
    const bgGroup = new THREE.Group();
    scene.add(bgGroup);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(v: T): T => {
      disposables.push(v);
      return v;
    };

    /* ---------------- 背景：真实星海 + 星云（克制） ---------------- */
    {
      const star = (count: number, size: number, color: number, opacity: number, rMin: number, rMax: number) => {
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          const r = rMin + Math.random() * (rMax - rMin);
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
          pos[i * 3 + 1] = r * Math.cos(phi) * 0.6;
          pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
        }
        const geo = track(new THREE.BufferGeometry());
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        const mat = track(
          new THREE.PointsMaterial({ color, size, sizeAttenuation: true, transparent: true, opacity, depthWrite: false }),
        );
        bgGroup.add(new THREE.Points(geo, mat));
      };
      star(2200, 1.5, 0xffffff, 0.7, 420, 780);
      star(420, 2.6, 0xc7d2fe, 0.5, 420, 700);
      const nebulae: Array<[string, number, number, number, number]> = [
        ["#3b2f6b", -260, 60, -260, 340],
        ["#6b4e1e", 280, -40, -240, 300],
        ["#1e4a4a", 240, 80, 260, 280],
        ["#4a2a4a", -240, -70, 240, 260],
      ];
      for (const [color, x, y, z, scale] of nebulae) {
        const mat = track(
          new THREE.SpriteMaterial({
            map: nebulaTexture(color),
            transparent: true,
            opacity: 0.2,
            depthWrite: false,
          }),
        );
        const sprite = new THREE.Sprite(mat);
        sprite.position.set(x, y, z);
        sprite.scale.set(scale, scale, 1);
        bgGroup.add(sprite);
      }
    }

    /* ---------------- 太阳：金色日冕 + ₿ + 点光源 ---------------- */
    const sunChain = chains.find((c) => c.role === "sun");
    const bodies: Body[] = [];
    const clickable: THREE.Object3D[] = [];
    /** 夜面 Logo 贴花（球面盖片，贴合球面）：每颗星一个，bodyMesh 为其星球 mesh。 */
    const logoDecals: Array<{ mesh: THREE.Mesh; bodyMesh: THREE.Object3D; radius: number }> = [];
    let sunMesh: THREE.Mesh | null = null;
    let corona: THREE.Sprite | null = null;
    if (sunChain) {
      const geo = track(new THREE.SphereGeometry(1, 48, 32));
      const mat = track(new THREE.MeshBasicMaterial({ map: sunTexture(), transparent: true }));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.setScalar(sunChain.radius);
      mesh.userData.chainId = sunChain.id;
      systemGroup.add(mesh);
      sunMesh = mesh;
      clickable.push(mesh);
      const coronaMat = track(
        new THREE.SpriteMaterial({
          map: glowTexture("rgba(255,214,120,0.55)", "rgba(245,180,60,0.16)"),
          transparent: true,
          opacity: 0.5,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      corona = new THREE.Sprite(coronaMat);
      corona.scale.set(26, 26, 1);
      systemGroup.add(corona);
      const btcMat = track(
        new THREE.SpriteMaterial({ map: btcSymbolTexture(), transparent: true, opacity: 0.95, depthWrite: false }),
      );
      const btc = new THREE.Sprite(btcMat);
      btc.scale.set(6.4, 6.4, 1);
      btc.position.z = sunChain.radius + 0.4;
      systemGroup.add(btc);
    }

    /* ---------------- 行星 / 卫星 / 带内链 / 柯伊伯链 ---------------- */
    const makeBody = (
      chain: SolarChainListItem,
      parent: THREE.Object3D,
      bloomOrder: number,
      withLabel: boolean,
    ): Body => {
      const orbitGroup = new THREE.Group();
      orbitGroup.rotation.x = THREE.MathUtils.degToRad(chain.orbit.inclinationDeg);
      parent.add(orbitGroup);
      // 轨道线（真开普勒椭圆，太阳在焦点上；与星体位置同式，星体始终落在轨道线上）。
      const lineGroup = new THREE.Group();
      orbitGroup.add(lineGroup);
      {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 128; i++) {
          const a = (i / 128) * Math.PI * 2;
          const r = keplerRadius(chain.orbit.a, chain.orbit.e, a);
          pts.push(new THREE.Vector3(r * Math.cos(a), 0, r * Math.sin(a)));
        }
        const geo = track(new THREE.BufferGeometry().setFromPoints(pts));
        const mat = track(
          new THREE.LineBasicMaterial({ color: ORBIT_LINE_COLOR, transparent: true, opacity: 0.16 }),
        );
        lineGroup.add(new THREE.LineLoop(geo, mat));
      }
      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.z = THREE.MathUtils.degToRad(chain.axialTiltDeg);
      orbitGroup.add(tiltGroup);
      const geo = track(new THREE.SphereGeometry(1, 48, 32));
      const mat = track(
        new THREE.MeshStandardMaterial({
          map: planetTexture(chain.id, chain.texture, chain.brandColor),
          emissiveMap: nightEmissiveTexture(chain.id, chain.nightGlow, chain.brandColor),
          emissive: new THREE.Color(chain.brandColor),
          emissiveIntensity: 0.5,
          roughness: 0.85,
          metalness: 0.08,
          transparent: true,
        }),
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.setScalar(chain.radius);
      mesh.userData.chainId = chain.id;
      tiltGroup.add(mesh);
      clickable.push(mesh);
      // 夜面 Logo 贴花（球面盖片，贴合球面；异步加载官方图；失败即无贴花，不伪造）。
      // 挂在 systemGroup 下、每帧按世界坐标定位到背阳面（不受倾角/自转影响）。
      // 盖片以赤道为中心（θ 自 π/2−角/2 起，φ 居中），Logo 中心朝局部 +X；
      // 整幅纹理映射到盖片上（SphereGeometry 的 UV 按盖片归一化，不裁切）。
      void loadLogoTexture(chain.logoUrl).then((tex) => {
        if (!tex || disposed) return;
        const capGeo = track(
          new THREE.SphereGeometry(
            1,
            24,
            12,
            -LOGO_CAP_ANGLE / 2,
            LOGO_CAP_ANGLE,
            Math.PI / 2 - LOGO_CAP_ANGLE / 2,
            LOGO_CAP_ANGLE,
          ),
        );
        const capMat = track(
          new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          }),
        );
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.scale.setScalar(chain.radius * 1.02);
        cap.visible = false;
        systemGroup.add(cap);
        logoDecals.push({ mesh: cap, bodyMesh: mesh, radius: chain.radius });
      });
      let labelSprite: THREE.Sprite | null = null;
      if (withLabel) {
        const m = track(
          new THREE.SpriteMaterial({ map: labelTexture(chain.name), transparent: true, opacity: 0.8, depthWrite: false }),
        );
        labelSprite = new THREE.Sprite(m);
        labelSprite.scale.set(LABEL_W, LABEL_H, 1);
        labelSprite.position.y = chain.radius + 2.4;
        tiltGroup.add(labelSprite);
      }
      // 土星环 + 环上阴影（暗色弧段，实时朝向背阳面）。
      if (chain.rings === "saturn") {
        const ringGeo = track(new THREE.RingGeometry(chain.radius * 1.45, chain.radius * 2.3, 72));
        const ringMat = track(
          new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
        );
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        tiltGroup.add(ring);
        const shadowGeo = track(new THREE.RingGeometry(chain.radius * 1.45, chain.radius * 2.3, 32, 1, 0, Math.PI));
        const shadowMat = track(
          new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }),
        );
        const shadow = new THREE.Mesh(shadowGeo, shadowMat);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.06;
        shadow.userData.isRingShadow = true;
        tiltGroup.add(shadow);
      }
      if (chain.rings === "uranus") {
        const ringGeo = track(new THREE.RingGeometry(chain.radius * 1.6, chain.radius * 2.0, 64));
        const ringMat = track(
          new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
        );
        const ring = new THREE.Mesh(ringGeo, ringMat);
        tiltGroup.add(ring);
      }
      const body: Body = { chain, orbitGroup, tiltGroup, mesh, material: mat, lineGroup, labelSprite, bloomOrder };
      bodies.push(body);
      return body;
    };

    // 绽放顺序按日心轨道由内向外；卫星按母行星（ETH）轨道排，不在水星之前点亮。
    const ethA = chains.find((c) => c.id === "eth")?.orbit.a ?? 17.5;
    const effA = (c: SolarChainListItem) => (c.role === "moon" ? ethA + c.orbit.a * 0.1 : c.orbit.a);
    const sorted = [...chains].sort((a, b) => effA(a) - effA(b));
    const ethBody = { current: null as Body | null };
    const moonPivot = new THREE.Group();
    systemGroup.add(moonPivot);
    let bloomIndex = 1;
    for (const chain of sorted) {
      if (chain.role === "sun") continue;
      if (chain.role === "moon") continue;
      const body = makeBody(chain, systemGroup, bloomIndex++, chain.role === "planet");
      if (chain.id === "eth") ethBody.current = body;
    }
    // ETH 卫星：绕移动中的 ETH 同步公转（月轨圆挂在 moonPivot 上）。
    for (const chain of chains.filter((c) => c.role === "moon")) {
      makeBody(chain, moonPivot, bloomIndex++, false);
    }

    /* ---------------- 小行星带 / 柯伊伯带（实例化岩石） ---------------- */
    const rockInstances: Array<{
      mesh: THREE.InstancedMesh;
      items: Array<{ radius: number; angle: number; size: number; y: number; rot: number }>;
    }> = [];
    const makeBelt = (count: number, inner: number, outer: number, color: number, opacity: number) => {
      const geo = track(new THREE.DodecahedronGeometry(1, 0));
      const mat = track(new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0.02, transparent: true, opacity }));
      const inst = new THREE.InstancedMesh(geo, mat, count);
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const items: Array<{ radius: number; angle: number; size: number; y: number; rot: number }> = [];
      for (let i = 0; i < count; i++) {
        const p = beltRockParams(i, inner, outer);
        items.push({
          radius: p.radius,
          angle: p.angle,
          size: p.size,
          y: p.inclination * p.radius * 0.6,
          rot: i * 1.7,
        });
      }
      systemGroup.add(inst);
      rockInstances.push({ mesh: inst, items });
    };
    makeBelt(320, 24, 28, 0x8a7f70, 0.9);
    makeBelt(160, 57, 68, 0x7fa8c9, 0.9);

    /* ---------------- 太阳光波 + 扫描光束（克制） ---------------- */
    const waveGeo = track(new THREE.RingGeometry(0.96, 1, 72));
    const waveMat = track(
      new THREE.MeshBasicMaterial({ color: 0xd4af37, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    const wave = new THREE.Mesh(waveGeo, waveMat);
    wave.rotation.x = -Math.PI / 2;
    systemGroup.add(wave);
    const beamMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xd4af37,
        transparent: true,
        opacity: 0.045,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const beam = new THREE.Mesh(track(new THREE.PlaneGeometry(150, 2.4)), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.y = 0.5;
    systemGroup.add(beam);

    /* ---------------- 流星 ---------------- */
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
    meteor.scale.set(16, 1.6, 1);
    meteor.visible = false;
    scene.add(meteor);
    const meteorState = { nextAt: 0, start: 0, active: false, from: new THREE.Vector3(), to: new THREE.Vector3() };

    /* ---------------- 相机适配 ---------------- */
    const fitDistance = (maxOrbit: number) => maxOrbit * 2.35 + 34;
    const state = {
      elapsed: 30, // 初始相位：行星已散开（不在一条线上）。
      // reduced-motion 时直接取终态（单帧静态画面，不做绽放）。
      bloomStart: reducedMotion ? performance.now() - BLOOM_DURATION_MS : performance.now(),
      modeChangeStart: -1,
      modeFrom: "compressed" as SolarScaleMode,
      viewDistance: fitDistance(66),
      viewDir: new THREE.Vector3(0.32, 0.42, 0.84).normalize(),
      target: new THREE.Vector3(0, 0, 0),
      waveStart: performance.now() + 4000,
      visible: true,
      inView: true,
      raf: 0,
      disposed: false,
    };
    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    /* ---------------- 交互：拖拽旋转 / 滚轮缩放 / 点选 ---------------- */
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let dragStart: { x: number; y: number } | null = null;
    let dragged = false;
    let lastX = 0;
    let lastY = 0;
    const pick = (e: PointerEvent): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickable, false);
      const hit = hits[0];
      if (!hit) return null;
      const id = (hit.object.userData as { chainId?: string }).chainId;
      return typeof id === "string" ? id : null;
    };
    const onPointerDown = (e: PointerEvent) => {
      dragStart = { x: e.clientX, y: e.clientY };
      dragged = false;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragStart) {
        const id = pick(e);
        renderer.domElement.style.cursor = id ? "pointer" : "grab";
        return;
      }
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      if (Math.abs(e.clientX - dragStart.x) + Math.abs(e.clientY - dragStart.y) > 6) dragged = true;
      if (e.pointerType === "touch" && Math.abs(dx) < Math.abs(dy) * 1.2) return; // 纵向滑动交给页面滚动
      systemGroup.rotation.y += dx * 0.005;
      systemGroup.rotation.x = clamp(systemGroup.rotation.x + dy * 0.002, -0.55, 0.55);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (dragStart && !dragged) {
        const id = pick(e);
        if (id) liveRef.current.onSelect(id);
      }
      dragStart = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      state.viewDistance = clamp(state.viewDistance * (1 + e.deltaY * 0.001), 26, 320);
    };
    const el = renderer.domElement;
    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", onPointerUp);
    el.addEventListener("wheel", onWheel, { passive: false });

    const onVisibility = () => {
      state.visible = !document.hidden;
      if (state.visible) {
        // 切回可见时把流星计时顺延（计时随页面可见性暂停）。
        meteorState.nextAt = Math.max(meteorState.nextAt, performance.now() + 60_000);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    const io = new IntersectionObserver((entries) => {
      state.inView = entries[0]?.isIntersecting ?? true;
    });
    io.observe(container);

    /* ---------------- 轨道位置（逆时针，真开普勒椭圆，太阳在焦点上） ---------------- */
    const dummy = new THREE.Object3D();
    const tmpV = new THREE.Vector3();
    const tmpQ = new THREE.Quaternion();
    const tmpDir = new THREE.Vector3();
    const placeBody = (body: Body, elapsed: number, mix: number) => {
      const { chain } = body;
      const a = THREE.MathUtils.lerp(chain.orbit.a, orbitRadiusForMode(chain, "real"), mix);
      const angle =
        THREE.MathUtils.degToRad(chain.orbit.phaseDeg) - (Math.PI * 2 * elapsed) / chain.orbit.periodSec;
      const r = keplerRadius(a, chain.orbit.e, angle);
      const x = r * Math.cos(angle);
      const z = r * Math.sin(angle);
      body.tiltGroup.position.set(x, 0, z);
      const rad = THREE.MathUtils.lerp(chain.radius, radiusForMode(chain, "real"), mix);
      body.mesh.scale.setScalar(rad);
      if (body.labelSprite) body.labelSprite.position.y = rad + 2.4;
      body.lineGroup.scale.setScalar(Math.max(0.001, a / chain.orbit.a));
      return { x, z };
    };

    /* ---------------- 主循环 ---------------- */
    const clock = new THREE.Clock();
    let lastMode = liveRef.current.scaleMode;
    const animate = () => {
      if (state.disposed) return;
      state.raf = requestAnimationFrame(animate);
      if (!state.visible || !state.inView) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const now = performance.now();
      if (!reducedMotion) state.elapsed += dt;

      // 比例切换过渡（1 秒 easeOutQuint）。
      const live = liveRef.current;
      if (live.scaleMode !== lastMode) {
        state.modeChangeStart = now;
        state.modeFrom = lastMode;
        lastMode = live.scaleMode;
      }
      let mix = live.scaleMode === "real" ? 1 : 0;
      if (state.modeChangeStart >= 0) {
        const t = (now - state.modeChangeStart) / 1000;
        if (t >= 1) {
          state.modeChangeStart = -1;
        } else {
          const e = easeOutQuint(t);
          mix = live.scaleMode === "real" ? e : 1 - e;
        }
      }

      // 绽放（2.4 秒 easeOutQuint，太阳 → 由内向外依次点亮 + 微涟漪）。
      const bloom = easeOutQuint((now - state.bloomStart) / BLOOM_DURATION_MS);
      if (sunMesh) {
        const m = sunMesh.material as THREE.MeshBasicMaterial;
        m.opacity = Math.min(1, bloom * 1.6);
        const s = 0.55 + 0.45 * bloom;
        sunMesh.scale.setScalar((sunChain?.radius ?? 6) * s);
      }
      if (corona) {
        (corona.material as THREE.SpriteMaterial).opacity = 0.5 * bloom * (0.92 + 0.08 * Math.sin(now * 0.0005));
        corona.scale.setScalar(26 * (0.9 + 0.1 * bloom));
      }
      for (const body of bodies) {
        const local = clamp(bloom * 1.5 - body.bloomOrder * 0.09, 0, 1);
        body.material.opacity = local;
        if (body.labelSprite) {
          (body.labelSprite.material as THREE.SpriteMaterial).opacity = 0.8 * local;
          // 标签随镜头距离自适应缩放：放大时缩小世界尺寸，屏占比不暴涨，
          // 相邻轨道标签不再互相重叠；总览时恢复原尺寸（仍可辨认）。
          const ls = clamp(state.viewDistance / 190, 0.3, 1);
          body.labelSprite.scale.set(LABEL_W * ls, LABEL_H * ls, 1);
        }
        const pos = placeBody(body, state.elapsed, mix);
        void pos;
        body.mesh.rotation.y += (dt * Math.PI * 2) / body.chain.rotationSec;
        // 夜面 Logo 贴花：与星球同心（原点置于星心，半径为球半径 * 1.02），
        // 盖片 Logo 中心（局部 +X）旋向外向（背阳面），贴合球面、不飘浮。
        const decal = logoDecals.find((l) => l.bodyMesh === body.mesh);
        if (decal) {
          body.mesh.getWorldPosition(tmpV);
          const dir = tmpV.clone().normalize();
          const local = tmpV.clone();
          systemGroup.worldToLocal(local);
          decal.mesh.position.copy(local);
          systemGroup.getWorldQuaternion(tmpQ).invert();
          tmpDir.copy(dir).applyQuaternion(tmpQ);
          decal.mesh.quaternion.setFromUnitVectors(LOGO_CENTER_DIR, tmpDir);
          decal.mesh.scale.setScalar(body.mesh.scale.x * 1.02);
          decal.mesh.visible = body.material.opacity > 0.05;
        }
      }
      // 土星环阴影朝向背阳面。
      for (const body of bodies) {
        if (body.chain.rings !== "saturn") continue;
        const shadow = body.tiltGroup.children.find((c) => (c.userData as { isRingShadow?: boolean }).isRingShadow);
        if (shadow) {
          body.tiltGroup.getWorldPosition(tmpV);
          shadow.rotation.z = Math.atan2(tmpV.z, tmpV.x) + Math.PI / 2;
        }
      }
      // ETH 卫星绕移动中的 ETH 同步公转（位置/自转已在主循环内处理，
      // 这里只把 moonPivot 跟到 ETH 的世界坐标）。
      if (ethBody.current) {
        ethBody.current.mesh.getWorldPosition(tmpV);
        moonPivot.position.copy(tmpV);
      }
      // 小行星带 / 柯伊伯带岩石公转（开普勒角速度）。
      for (const belt of rockInstances) {
        for (let i = 0; i < belt.items.length; i++) {
          const it = belt.items[i];
          const speed = 0.05 * Math.pow(17.5 / it.radius, 1.5);
          it.angle -= speed * dt;
          dummy.position.set(it.radius * Math.cos(it.angle), it.y, it.radius * Math.sin(it.angle));
          dummy.rotation.set(it.rot, it.angle, 0);
          dummy.scale.setScalar(it.size);
          dummy.updateMatrix();
          belt.mesh.setMatrixAt(i, dummy.matrix);
        }
        belt.mesh.instanceMatrix.needsUpdate = true;
      }
      // 太阳周期光波（每 6 秒一次，2.4 秒扩散淡出）。
      if (now - state.waveStart > 6000) state.waveStart = now;
      const waveT = (now - state.waveStart) / 2400;
      if (waveT < 1) {
        const e = easeOutQuint(waveT);
        wave.scale.setScalar(1 + e * 34);
        waveMat.opacity = 0.22 * (1 - e);
      } else {
        waveMat.opacity = 0;
      }
      // 扫描光束（极慢、极淡）。
      beam.rotation.y += dt * 0.02;
      // 流星：每 5 分钟一颗（可见时才计时）。
      if (!meteorState.active && now >= meteorState.nextAt) {
        meteorState.active = true;
        meteorState.start = now;
        const side = Math.random() > 0.5 ? 1 : -1;
        meteorState.from.set(side * 150, 40 + Math.random() * 40, -30 + Math.random() * 40);
        meteorState.to.set(-side * 150, -20 - Math.random() * 30, -30 + Math.random() * 40);
        meteor.visible = true;
      }
      if (meteorState.active) {
        const t = (now - meteorState.start) / METEOR_DURATION_MS;
        if (t >= 1) {
          meteorState.active = false;
          meteor.visible = false;
          meteorState.nextAt = now + METEOR_INTERVAL_MS;
        } else {
          meteor.position.lerpVectors(meteorState.from, meteorState.to, t);
          const ang = Math.atan2(meteorState.to.y - meteorState.from.y, meteorState.to.x - meteorState.from.x);
          meteor.material.rotation = ang;
          (meteor.material as THREE.SpriteMaterial).opacity = Math.sin(Math.PI * t) * 0.65;
        }
      }
      if (meteorState.nextAt === 0) meteorState.nextAt = now + METEOR_INTERVAL_MS;

      // 相机：选中聚焦（跟随移动中的星体）或总览。
      // 跟踪系数按 dt 帧率无关化：60fps 时与旧系数（0.08/0.06/0.05）一致，
      // 低帧率自动补足，避免目标滞后致行星出画；聚焦距离拉远（ETH 23→29，
      // 下限 24），行星主体留足画面边距。
      const smooth = (base: number) => 1 - Math.pow(1 - base, dt * 60);
      const sel = live.selectedId ? bodies.find((b) => b.chain.id === live.selectedId) : undefined;
      const maxOrbit = live.scaleMode === "real" ? 100 : 66;
      if (sel) {
        sel.mesh.getWorldPosition(tmpV);
        state.target.lerp(tmpV, smooth(0.08));
        const want = Math.max(sel.mesh.scale.x * 6 + 20, 24);
        state.viewDistance = THREE.MathUtils.lerp(state.viewDistance, want, smooth(0.06));
      } else {
        state.target.lerp(new THREE.Vector3(0, 0, 0), smooth(0.06));
        state.viewDistance = THREE.MathUtils.lerp(state.viewDistance, fitDistance(maxOrbit), smooth(0.05));
      }
      camera.position.copy(state.target).addScaledVector(state.viewDir, state.viewDistance);
      camera.lookAt(state.target);
      renderer.render(scene, camera);
    };
    if (reducedMotion) {
      // 只渲染一帧静态画面（行星已散开）。
      animate();
      cancelAnimationFrame(state.raf);
    } else {
      state.raf = requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      state.disposed = true;
      cancelAnimationFrame(state.raf);
      resizeObserver.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("wheel", onWheel);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = (mesh as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      for (const d of disposables) {
        try {
          d.dispose();
        } catch {
          // 忽略重复释放。
        }
      }
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // chains 只在挂载时传入（父组件在取数完成后才挂载舞台）。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={containerRef} className="h-full w-full overflow-hidden" aria-hidden="true" />;
}
