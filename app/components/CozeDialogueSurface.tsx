"use client";

import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { StarSurface } from "@/app/visuals/StarSurface";
import { cozeDialoguePhase, cozeIdleFrame, type CozeDialoguePhase, type CozeDialogueState } from "@/app/lib/coze-dialogue-settings";
import { useCreativeMotion } from "@/app/hooks/useCreativeMotion";
const DialoguePhase = createContext<CozeDialoguePhase>("active");
export const useCozeDialoguePhase = () => useContext(DialoguePhase);

export function CozeDialogueSurface({ active, conversation, children }: { active: boolean; conversation?: CozeDialogueState; children: ReactNode }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const { reducedMotion } = useCreativeMotion();
  const [openingScope, setOpeningScope] = useState<string | null>(null);
  const lastSubmission = useRef("");
  const [area, setArea] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [panelHeight, setPanelHeight] = useState(0);
  const phase = conversation ? cozeDialoguePhase(conversation, active ? openingScope : null) : "active";
  const instant = reducedMotion || (!!conversation && area.height < 240) || !active;

  useLayoutEffect(() => {
    if (!conversation?.firstSubmission || !active || instant) { setOpeningScope(null); return; }
    const key = `${conversation.scope}:${conversation.firstSubmission}`;
    if (key === lastSubmission.current) return;
    lastSubmission.current = key;
    if (instant) return;
    setOpeningScope(key);
    const timer = window.setTimeout(() => setOpeningScope(current => current === key ? null : current), 520);
    return () => window.clearTimeout(timer);
  }, [conversation?.scope, conversation?.firstSubmission, active, instant]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || !active) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const box = stage.getBoundingClientRect();
      const next = { left: box.left, top: box.top, width: box.width, height: box.height };
      setArea(previous => Object.keys(next).every(key => next[key as keyof typeof next] === previous[key as keyof typeof next]) ? previous : next);
      const panel = stage.querySelector<HTMLElement>(".coze-context-header > .coze-context-panel:not([hidden])");
      setPanelHeight(panel ? Math.min(panel.scrollHeight, window.innerHeight * .35, 280) : 0);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(read); };
    const observer = new ResizeObserver(schedule); observer.observe(stage); read();
    window.addEventListener("resize", schedule); window.visualViewport?.addEventListener("resize", schedule);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener("resize", schedule); window.visualViewport?.removeEventListener("resize", schedule); };
  }, [active, conversation?.panelOpen, conversation?.scope]);

  const idle = conversation && (phase === "idle" || phase === "loading");
  const center = { x: area.left + area.width / 2, y: area.top + area.height / 2 };
  const rect = idle ? cozeIdleFrame(area, center, panelHeight) : { x: 0, y: 0, width: area.width, height: area.height };

  return (
    <div ref={stageRef} className={`coze-dialogue-stage${conversation ? "" : " coze-dialogue-stage--preview"}`}>
    {active && conversation && phase !== "loading" && !conversation.panelOpen && (
      <StarSurface scene={idle ? "welcome" : "reply"} />
    )}
    <motion.div className="coze-dialogue-surface" data-surface="open" data-phase={phase} data-reduced-motion={reducedMotion}
      initial={false} animate={conversation && area.width > 0 ? rect : undefined} transition={{ duration: instant || phase === "loading" ? 0 : .52, ease: [.22, 1, .36, 1] }}
      style={area.width === 0 ? { inset: 0 } : undefined}>
      <DialoguePhase.Provider value={phase}>{children}</DialoguePhase.Provider>
    </motion.div></div>
  );
}
