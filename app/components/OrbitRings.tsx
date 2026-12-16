"use client";

import { useMemo } from "react";
import { useVisualSettings } from "@/app/visuals/StarSurface";
import { orbitGeometry, orbitTilt, palettes } from "@/app/visuals/light-profile";

export default function OrbitRings({
  reducedMotion = false, phase = "splash",
}: {
  resetKey?: number; burstKey?: number; reducedMotion?: boolean; phase?: string; morphKey?: number;
}) {
  const {profile,reduced,paused} = useVisualSettings();
  const rings = useMemo(() => orbitGeometry(profile.seed).slice(0, profile.count), [profile.seed, profile.count]);
  const colors = palettes[profile.palette].colors;
  const still = reduced || reducedMotion || paused || profile.speed === 0;
  const isWorkspace = phase === "workspace";
  const lightSeed = profile.seed;
  const resetKey = profile.seed;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[15] orbit-rings"
      data-bg-phase={phase}
      data-light-seed={lightSeed} data-orbit-count={rings.length} data-still={still}
      style={{ "--orbit-gain": profile.brightness/85 } as React.CSSProperties}
    >
      <style>{`
        @keyframes star-pulse {
          0%,100% { transform: translate(-50%,-50%) scale(1); opacity: 0.55; }
          50% { transform: translate(-50%,-50%) scale(1.1); opacity: 1; }
        }
        @keyframes star-enter {
          from { transform: translate(-50%,-50%) scale(0); opacity: 0; }
          to { transform: translate(-50%,-50%) scale(1); opacity: 1; }
        }
        @keyframes ring-appear {
          from { opacity: 0; filter: blur(6px); }
          to { opacity: 1; filter: blur(0); }
        }
        ${rings.length > 0 ? rings.map((r, i) => `
          @keyframes breathe-${i}-${resetKey} {
            0%,100% { opacity: ${r.breathePhase ? 1 : 0.2}; }
            50% { opacity: ${r.breathePhase ? 0.2 : 1}; }
          }
        `).join("") : ""}
        /* 入口阶段：环隐藏且动画暂停，省 GPU；工作区恢复 */
        .orbit-rings[data-bg-phase="splash"] .orbit-ring-inner,
        .orbit-rings[data-bg-phase="gateway"] .orbit-ring-inner {
          animation-play-state: paused !important;
        }
        .orbit-rings[data-bg-phase="splash"] .orbit-star,
        .orbit-rings[data-bg-phase="gateway"] .orbit-star {
          animation: none !important;
        }
      `}</style>

      {rings.map((r, i) => (
        <div
          key={i}
          className="orbit-track"
          style={{
            position: "absolute", left: "50%", top: "50%",
            width: r.size, height: r.size,
            transform: `translate(-50%,-50%) rotateX(${orbitTilt(r.rx,profile.tilt)}deg) rotateY(${r.ry}deg) scale(${profile.size/100})`,
            transition: `
              width 1.2s cubic-bezier(0.16,1,0.3,1),
              height 1.2s cubic-bezier(0.16,1,0.3,1),
              transform 1.2s cubic-bezier(0.16,1,0.3,1)
            `,
          }}
        >
          <div
            className="orbit-ring-inner"
            style={{
              width: "100%", height: "100%", borderRadius: "50%",
              border: `${(r.borderW*profile.weight/100).toFixed(1)}px solid color-mix(in srgb, ${colors[i % colors.length]} ${r.borderAlpha.toFixed(0)}%, transparent)`,
              boxShadow: `
                0 0 ${r.glow1.toFixed(0)}px color-mix(in srgb, ${colors[i % colors.length]} ${r.glowA1.toFixed(0)}%, transparent),
                0 0 ${r.glow2.toFixed(0)}px color-mix(in srgb, ${colors[i % colors.length]} ${r.glowA2.toFixed(0)}%, transparent),
                inset 0 0 ${r.glowIn.toFixed(0)}px color-mix(in srgb, ${colors[i % colors.length]} ${r.glowAI.toFixed(0)}%, transparent)
              `,
              transition: `
                border 1.2s cubic-bezier(0.16,1,0.3,1),
                box-shadow 1.2s cubic-bezier(0.16,1,0.3,1)
              `,
              animation: `
                ${!still && isWorkspace ? `ring-appear 0.5s cubic-bezier(0.16,1,0.3,1) ${0.1 + i * 0.1}s both,` : ""}
                ${still ? "" : `rotate-orbit ${r.speed * 100 / profile.speed}s linear infinite,`}
                breathe-${i}-${resetKey} ${r.breathe * 100 / Math.max(1,profile.speed)}s ease-in-out infinite
              `,
            }}
          />
        </div>
      ))}

      <style>{`
        @keyframes rotate-orbit {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
