"use client";

import Image from "next/image";
import { ArrowLeft, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { StarSurface, starStyles, useVisualSettings } from "./StarSurface";

const stories = [
  ["让每一个灵感成为画面", "从一个想法开始，和智能体一起找到故事的方向。"],
  ["把故事拆成镜头", "规划景别、运镜和节奏，让每一帧都有来处。"],
  ["让静态画面流动起来", "从角色与场景出发，串联素材和视频片段。"],
  ["让不同的创意彼此呼应", "让策划、编剧和视觉团队共同打磨方案。"],
];

export function EntryExperience({ splash, onIntro, children }: {
  splash: boolean; onIntro: () => void; children: ReactNode;
}) {
  const { variant, select, reduced, paused, setPaused, particles, restart } = useVisualSettings();
  const [slide, setSlide] = useState(0);
  const [editing, setEditing] = useState(false);
  const next = (direction: number) => setSlide(n => (n + direction + stories.length) % stories.length);
  useEffect(() => {
    if (splash || reduced || paused || editing) return;
    const timer = setTimeout(() => setSlide(n => (n + 1) % stories.length), 5200);
    return () => clearTimeout(timer);
  }, [splash, reduced, paused, editing, slide]);
  const canAnimate = !reduced && particles;
  return (
    <div className="brand-entry" data-scene={splash ? "intro" : "login"} data-still={reduced || paused}>
      <header>
        <button type="button" className="brand-signature" onClick={splash ? restart : onIntro}
          aria-label={splash ? "重新播放启动介绍" : "返回启动页"}>
          <Image src="/icons/icon-192.png" alt="" width={36} height={36} unoptimized />
          <strong>腾昇智和</strong><span>视频智能体</span>
        </button>
        <div className="entry-controls">
          {canAnimate && <button type="button" onClick={() => setPaused(!paused)}
            title={paused ? "继续动画" : "暂停动画"} aria-label={paused ? "继续动画" : "暂停动画"}>
            {paused ? <Play size={17} /> : <Pause size={17} />}
          </button>}
          {splash && canAnimate && <button type="button" onClick={restart} aria-label="重播字符聚合" title="重播字符聚合"><RotateCcw size={17} /></button>}
        </div>
      </header>
      <div className="entry-columns">
        <div className="entry-content" onFocusCapture={() => setEditing(true)} onBlurCapture={event=>{
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setEditing(false);
        }}>{children}</div>
        <div className="entry-picture">
          <motion.div className="entry-orb-position" layout="position" transition={{ duration: reduced || paused ? 0 : .46, ease: [.19,1,.25,1] }}>
            <StarSurface scene={splash ? "splash" : "gateway"} feature={splash ? 0 : slide} />
          </motion.div>
          {!splash && <section className="entry-story" aria-label="功能介绍">
            <h2>{stories[slide][0]}</h2>
            <p>{stories[slide][1]}</p>
            <div className="story-buttons">
              <button type="button" aria-label="上一项介绍" onClick={() => next(-1)}><ChevronLeft size={17} /></button>
              {stories.map(([name], i) => <button key={name} type="button" className="story-index"
                aria-label={name} aria-pressed={i===slide} onClick={() => setSlide(i)} />)}
              <button type="button" aria-label="下一项介绍" onClick={() => next(1)}><ChevronRight size={17} /></button>
            </div>
          </section>}
        </div>
      </div>
      <footer>
        {particles && <div role="group" className="star-styles" aria-label="核心风格">
          {starStyles.map((name, index) =>
            <button type="button" key={name} aria-pressed={index === variant} onClick={()=>select(index)}>
              <i aria-hidden="true" />{name}
            </button>)}
        </div>}
        {!splash && <button type="button" onClick={onIntro}><ArrowLeft size={16} />返回启动页</button>}
      </footer>
    </div>
  );
}
