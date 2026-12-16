"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { playTitle } from "@/app/visuals/title-particles";
import { useVisualSettings } from "@/app/visuals/StarSurface";

export default function SplashScreen({ onEnter }: { onEnter: () => void }) {
  const pitch = useRef<HTMLElement>(null);
  const [igniting, setIgniting] = useState(false);
  const { reduced, paused, particles, replay } = useVisualSettings();
  const begin = useCallback(() => setIgniting(true), []);

  useLayoutEffect(() => {
    if (!pitch.current || reduced || !particles || paused || igniting) return;
    return playTitle(pitch.current);
  }, [replay, reduced, particles, paused, igniting]);

  useEffect(() => {
    if (!igniting) return;
    const timer = window.setTimeout(onEnter, reduced ? 0 : 90);
    return () => window.clearTimeout(timer);
  }, [igniting, onEnter, reduced]);

  useEffect(() => {
    const enter = (event: KeyboardEvent) => {
      if (event.isComposing || event.repeat || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      if (event.target instanceof Element && event.target.closest("button,a,input,textarea,select,[contenteditable]")) return;
      event.preventDefault();
      begin();
    };
    window.addEventListener("keydown", enter);
    return () => window.removeEventListener("keydown", enter);
  }, [begin]);

  return (
    <section ref={pitch} className="entry-pitch" aria-label="产品启动入口">
      <h1>点火，进入<br />创作工作区</h1>
      <p>从构思、分镜到视频，<br />让 AI 短视频导演陪你完成创作。</p>
      <canvas aria-hidden="true" hidden />
      <div className="entry-start">
        <button type="button" className="entry-primary-action" onClick={begin} disabled={igniting}>
          {igniting ? "正在点火" : "点火并继续"}
          <motion.span layoutId="brand-core" transition={{duration:reduced ? 0 : .18}}><ArrowRight size={18} /></motion.span>
        </button>
        <span>或按 <kbd>Enter</kbd></span>
      </div>
    </section>
  );
}
