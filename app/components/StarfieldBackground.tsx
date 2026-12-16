"use client";

import { useEffect, useRef, useMemo, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { useVisualSettings } from "@/app/visuals/StarSurface";
import * as THREE from "three";
import gsap from "gsap";

function createGlowTexture(size: number, falloff: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(falloff, "rgba(255,255,255,0.3)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
let glowTex: THREE.CanvasTexture | null = null;
function getGlowTexture() {
  if (!glowTex) glowTex = createGlowTexture(128, 0.5);
  return glowTex;
}

function readCSSColor(varname: string): THREE.Color {
  if (typeof document === "undefined") return new THREE.Color("#ffffff");
  const val = getComputedStyle(document.documentElement).getPropertyValue(varname).trim();
  return new THREE.Color(val || "#ffffff");
}

// 高斯随机（Box-Muller），用于星团内粒子散布
function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

type Cluster = { x: number; y: number; s: number };

function makeClusters(spread: number, n: number): Cluster[] {
  const clusters: Cluster[] = [];
  for (let i = 0; i < n; i++) {
    clusters.push({
      x: (Math.random() - 0.5) * spread,
      y: (Math.random() - 0.5) * spread * 0.6,
      s: 0.08 + Math.random() * 0.10,
    });
  }
  return clusters;
}

// ── Autonomous entrance particles; pointer interaction is disabled ──
function ParticleLayer({
  count, spread, size, colorVar, opacity, depthBias, thinking,
  maxAge, clusters, densityFactor = 1,
}: {
  count: number; spread: number; size: number;
  colorVar: string; opacity: number; depthBias: number; thinking: boolean;
  maxAge: number;
  clusters?: Cluster[]; densityFactor?: number;
}) {
  // 视频壁纸降载：densityFactor=0.6（规划 §2.4 粒子默认降低 40%）
  const effectiveCount = Math.max(1, Math.round(count * densityFactor));
  const meshRef = useRef<THREE.Points>(null);
  const cachedColor = useRef(readCSSColor(colorVar));
  const stateRef = useRef<Float32Array>(new Float32Array(0));
  const originRef = useRef<Float32Array>(new Float32Array(0));

  const { positions } = useMemo(() => {
    const pos = new Float32Array(effectiveCount * 3);
    const orig = new Float32Array(effectiveCount * 3);
    const st = new Float32Array(effectiveCount * 6); // age, maxAge, phase, spare, vx, vy
    const clusterList = clusters && clusters.length > 0
      ? clusters
      : makeClusters(spread, 4);
    for (let i = 0; i < effectiveCount; i++) {
      let px: number, py: number;
      if (clusters && clusters.length > 0 && i % 3 !== 0) {
        // 2/3 粒子聚向最近星团中心（高斯散布）
        const c = clusterList[i % clusterList.length];
        px = c.x + gauss() * c.s * spread * 0.5;
        py = c.y + gauss() * c.s * spread * 0.5 * 0.6;
      } else {
        // 游离尘埃：均匀散布
        px = (Math.random() - 0.5) * spread;
        py = (Math.random() - 0.5) * spread * 0.6;
      }
      pos[i * 3] = px; pos[i * 3 + 1] = py; pos[i * 3 + 2] = depthBias + Math.random() * 2;
      orig[i * 3] = px; orig[i * 3 + 1] = py; orig[i * 3 + 2] = 0;
      st[i * 6] = Math.random() * maxAge;
      st[i * 6 + 1] = maxAge * (0.5 + Math.random());
      st[i * 6 + 2] = Math.random() * Math.PI * 2;
      st[i * 6 + 4] = 0; st[i * 6 + 5] = 0;
    }
    originRef.current = orig;
    stateRef.current = st;
    return { positions: pos };
  }, [effectiveCount, spread, depthBias, maxAge, clusters]);

  // 主题切换时更新颜色（MutationObserver 监听 data-theme，避免 useFrame 内轮询 getComputedStyle）
  useEffect(() => {
    const update = () => { cachedColor.current = readCSSColor(colorVar); };
    update();
    const obs = new MutationObserver(update);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, [colorVar]);

  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return g;
  }, [positions]);

  useFrame((state) => {
    if (!meshRef.current) return;

    // 颜色由 MutationObserver 维护，此处只应用缓存值
    const mat = meshRef.current.material as THREE.PointsMaterial;
    mat.color.copy(cachedColor.current);

    const t = state.clock.elapsedTime;
    const posArr = meshRef.current.geometry.attributes.position.array as Float32Array;
    const orig = originRef.current;
    const st = stateRef.current;
    const halfSpread = spread / 2;
    const halfSpreadY = halfSpread * 0.6;

    for (let i = 0; i < effectiveCount; i++) {
      const i3 = i * 3;
      const i6 = i * 6;
      let age = st[i6];
      const maxLife = st[i6 + 1];
      const phase = st[i6 + 2];
      let vx = st[i6 + 4];
      let vy = st[i6 + 5];

      // Lifecycle
      age += 0.016;
      if (age > maxLife) {
        age = 0; vx = 0; vy = 0;
        st[i6 + 1] = maxAge * (0.5 + Math.random());
        const npx = (Math.random() - 0.5) * spread;
        const npy = (Math.random() - 0.5) * spread * 0.6;
        orig[i3] = npx; orig[i3 + 1] = npy;
        posArr[i3] = npx; posArr[i3 + 1] = npy;
      }
      st[i6] = age;

      const lifeProgress = age / maxLife;
      const lifeAlpha = lifeProgress < 0.1 ? lifeProgress / 0.1
        : lifeProgress > 0.75 ? (1 - lifeProgress) / 0.25
        : 1;

      let px = posArr[i3];
      let py = posArr[i3 + 1];
      const ox = orig[i3];
      const oy = orig[i3 + 1];

      // Drift
      vx += Math.sin(t * 0.15 + phase) * 0.003;
      vy += Math.cos(t * 0.18 + phase) * 0.003;

      // Spring
      vx += (ox - px) * 0.00015;
      vy += (oy - py) * 0.00015;

      // Vortex
      if (thinking) {
        const vdx = halfSpread - px;
        const vdy = halfSpreadY - py;
        const vdist = Math.sqrt(vdx * vdx + vdy * vdy) + 0.01;
        const vforce = 0.001 + 0.0006 * Math.sin(t * 2 + phase);
        vx += (vdx / vdist) * vforce;
        vy += (vdy / vdist) * vforce;
      }

      // Damp
      vx *= 0.94;
      vy *= 0.94;

      px += vx;
      py += vy;

      st[i6 + 4] = vx;
      st[i6 + 5] = vy;

      posArr[i3] = px;
      posArr[i3 + 1] = py;
      posArr[i3 + 2] = depthBias + 0.3 + lifeAlpha * 1.4;
    }
    meshRef.current.geometry.attributes.position.needsUpdate = true;
  });

  return (
    <points ref={meshRef} geometry={geom}>
      <pointsMaterial
        map={getGlowTexture()}
        color="#ffffff"
        size={size}
        transparent
        opacity={opacity}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}

// ── Constellation Lines（仅工作区星环模式渲染）──
function ConstellationLines({ count, spread, threshold, colorVar, visible }: {
  count: number; spread: number; threshold: number; colorVar: string; visible: boolean;
}) {
  const lineRef = useRef<THREE.LineSegments>(null);
  const cachedColor = useRef(readCSSColor(colorVar));

  const geom = useMemo(() => {
    const pos: [number, number][] = [];
    for (let i = 0; i < count; i++) {
      pos.push([(Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread * 0.6]);
    }
    const verts: number[] = [];
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const dx = pos[i][0] - pos[j][0];
        const dy = pos[i][1] - pos[j][1];
        if (dx * dx + dy * dy < threshold * threshold) {
          verts.push(pos[i][0], pos[i][1], 0, pos[j][0], pos[j][1], 0);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    return g;
  }, [count, spread, threshold]);

  useFrame(({ clock }) => {
    if (!lineRef.current) return;
    const mat = lineRef.current.material as THREE.LineBasicMaterial;
    if (Math.floor(clock.elapsedTime * 10) % 6 === 0) {
      cachedColor.current = readCSSColor(colorVar);
    }
    mat.color.copy(cachedColor.current);
    mat.opacity = 0.04 + Math.sin(clock.elapsedTime * 0.3) * 0.015;
  });

  if (!visible) return null;
  return (
    <lineSegments ref={lineRef} geometry={geom}>
      <lineBasicMaterial color="#ffffff" transparent opacity={0.04}
        blending={THREE.AdditiveBlending} depthWrite={false} />
    </lineSegments>
  );
}

// ── Scene ──
function Scene({ thinkingMode, mode, densityFactor = 1 }: { thinkingMode: boolean; mode: "dust" | "ring-backdrop"; densityFactor?: number }) {
  // 入口阶段（dust）：星团尘埃——聚类星团 + 细尘层，无线
  // 工作区（ring-backdrop）：柔和星野——均匀粒子 + 星座线，为星环让位
  const clusters = useMemo(() => makeClusters(30, 12), []);

  if (mode === "dust") {
    return (
      <>
        {/* 细尘基底：大范围、小粒子、低透明度——收敛进视口提高可见 */}
        <ParticleLayer count={800} spread={30} size={0.06}
          colorVar="--glow-cool" opacity={0.3} depthBias={-1.8} maxAge={40}
          thinking={false} densityFactor={densityFactor} />
        {/* 星团：聚类粒子，暖色为主 */}
        <ParticleLayer count={300} spread={30} size={0.11}
          colorVar="--glow-warm" opacity={0.4} depthBias={-1} maxAge={30}
          thinking={thinkingMode} clusters={clusters} densityFactor={densityFactor} />
        {/* 星团核心亮点 */}
        <ParticleLayer count={120} spread={30} size={0.2}
          colorVar="--foreground" opacity={0.5} depthBias={0.5} maxAge={22}
          thinking={thinkingMode} clusters={clusters} densityFactor={densityFactor} />
      </>
    );
  }

  // ring-backdrop：工作区柔和星野
  return (
    <>
      <ParticleLayer count={150} spread={30} size={0.07}
        colorVar="--glow-cool" opacity={0.3} depthBias={-2} maxAge={30}
        thinking={thinkingMode} densityFactor={densityFactor} />
      <ConstellationLines count={25} spread={26} threshold={5} colorVar="--glow-warm" visible />
      <ParticleLayer count={100} spread={22} size={0.12}
        colorVar="--foreground" opacity={0.35} depthBias={0} maxAge={24}
        thinking={thinkingMode} densityFactor={densityFactor} />
      <ParticleLayer count={50} spread={16} size={0.18}
        colorVar="--glow-warm" opacity={0.3} depthBias={1} maxAge={18}
        thinking={thinkingMode} densityFactor={densityFactor} />
    </>
  );
}

export default function StarfieldBackground({ thinkingMode = false, phase = "splash", morphKey = 0, densityFactor = 1 }: {
  thinkingMode?: boolean;
  phase?: string;
  morphKey?: number;
  densityFactor?: number;
}) {
  const { reduced, paused } = useVisualSettings();
  // 在挂载 Three 场景前确认浏览器实际允许创建上下文。
  const [available] = useState(() => {
    try {
      const probe = document.createElement("canvas").getContext("webgl2", { powerPreference: "low-power" });
      if (!probe) return false;
      probe.getExtension("WEBGL_lose_context")?.loseContext();
      return true;
    } catch {
      return false;
    }
  });
  const reducedMotion = reduced || !available;
  const wrapRef = useRef<HTMLDivElement>(null);
  const mode: "dust" | "ring-backdrop" = phase === "workspace" ? "ring-backdrop" : "dust";

  // 幻变：进入工作区时尘埃层收缩退让给星环（reduced motion 直接隐藏到终态）
  useEffect(() => {
    if (morphKey === 0 || !wrapRef.current) return;
    const el = wrapRef.current;
    if (reducedMotion) {
      gsap.set(el, { scale: 0.82, opacity: 0.3 });
      return;
    }
    const tl = gsap.timeline();
    tl.to(el, { scale: 0.82, opacity: 0.3, duration: 0.45, ease: "power2.inOut" });
    return () => { tl.kill(); };
  }, [morphKey, reducedMotion]);

  if (reducedMotion) {
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
        style={{ background: "radial-gradient(ellipse at center, rgba(10, 18, 40, 0.28) 0%, rgba(5, 10, 20, 0.12) 70%, transparent 100%)" }} />
    );
  }

  return (
    <div ref={wrapRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-20">
      <Canvas frameloop={paused ? "never" : "always"} camera={{ position: [0, 0, 5], fov: 70 }} dpr={[1, 1.5]} gl={{ alpha: true, antialias: true }}>
        <Scene thinkingMode={thinkingMode} mode={mode} densityFactor={densityFactor} />
      </Canvas>
    </div>
  );
}
