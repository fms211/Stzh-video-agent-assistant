"use client";

import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useCreativeMotion } from "@/app/hooks/useCreativeMotion";
import { createCanvasRenderer, createRenderer } from "./star-renderer";
import { createOrbitLight } from "./orbit-light";

import { useLightProfile } from "./light-profile";
export { starStyles } from "./light-profile";
type Frame = { x: number; y: number; d: number };
type Handoff = Frame & { time: number; clock: number };
type MotionState = ReturnType<typeof useLightProfile> & {
  variant: number;
  reduced: boolean;
  paused: boolean;
  particles: boolean;
  setPaused: (value: boolean) => void;
  replay: number;
  restart: () => void;
  anchor: { current: Handoff | null };
};
const VisualContext = createContext<MotionState | null>(null);

export function VisualProvider({ children, reduced, particles, resetKey }: { children: ReactNode; reduced: boolean; particles: boolean; resetKey: number }) {
  const { reducedMotion: systemReduced } = useCreativeMotion();
  const { profile, update, select } = useLightProfile(resetKey);
  const [paused, setPaused] = useState(false);
  const [replay, setReplay] = useState(0);
  const anchor = useRef<Handoff | null>(null);
  return (
    <VisualContext.Provider value={{
      profile, update, variant: profile.variant, select, reduced: reduced || !!systemReduced, paused, particles, setPaused, replay,
      restart: () => { setReplay(n => n + 1); setPaused(false); }, anchor,
    }}>
      {children}
    </VisualContext.Provider>
  );
}

export function useVisualSettings() {
  const state = useContext(VisualContext);
  if (!state) throw new Error("星核需要位于产品界面内");
  return state;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
function ease(v: number) {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
}
function write(el: HTMLElement, key: string, value: string) {
  if (el.style.getPropertyValue(key) !== value) el.style.setProperty(key, value);
}

// 以标题真实排版和项目工具条的可见边界求中心，收放侧栏和输入换行时重新测量。
function placeWelcome(stage: HTMLElement, surface: HTMLElement, area: DOMRect) {
  const label = surface.querySelector<HTMLElement>(".chat-welcome-eyebrow");
  const toolbar = surface.querySelector<HTMLElement>(".coze-context-toolbar") ?? surface.querySelector<HTMLElement>(".coze-dialogue-intro p");
  if (!label || !toolbar || !area.height || !area.width) return null;
  const frame = surface.getBoundingClientRect();
  const top = label.getBoundingClientRect().top - frame.top;
  const bottom = toolbar.getBoundingClientRect().bottom - frame.top;
  const translation = getComputedStyle(surface).translate;
  const [cx, cy] = translation === "none" ? [0, 0] : translation.split(" ").map(parseFloat);
  const left = frame.left - area.left - (cx || 0);
  const y = frame.top - area.top - (cy || 0);
  const spare = area.height - (bottom - top);
  const compact = area.width < 340 || spare < 135 || (area.height - frame.height) / 2 < 68;
  const d = compact ? 29 : Math.min(168, area.width * .3, (area.height - frame.height) * .52, spare * .78);
  const gap = compact ? 0 : Math.max(12, d * .14);
  const hero = compact ? 0 : d + gap;
  const dy = (spare + hero) / 2 - top - y;
  const dx = (area.width - frame.width) / 2 - left;
  if (!stage.hasAttribute("data-welcome-aligned")) stage.setAttribute("data-welcome-aligned", "");
  write(stage, "--welcome-x", dx.toFixed(3) + "px");
  write(stage, "--welcome-y", dy.toFixed(3) + "px");
  stage.toggleAttribute("data-fusion-mark", compact);
  if (compact) {
    const dot = surface.querySelector<HTMLElement>(".chat-welcome-dot")?.getBoundingClientRect();
    if (dot) return { x: dot.left - area.left - 14, y: dot.top - area.top + 4, d };
  }
  return { x: area.width / 2, y: (spare - hero) / 2 + d / 2, d };
}

type Scene = "splash" | "gateway" | "welcome" | "reply";
export function StarSurface({ scene, feature = 0 }: { scene: Scene; feature?: number }) {
  const mount = useRef<HTMLDivElement>(null);
  const state = useVisualSettings();
  const live = useRef({ ...state, scene, feature });
  useLayoutEffect(() => { live.current = { ...state, scene, feature }; });
  const entry = scene === "splash" || scene === "gateway";
  const enabled = state.particles;
  useLayoutEffect(() => {
    const anchor = mount.current;
    const shell = anchor?.closest<HTMLElement>(".product-shell");
    if (!anchor || !shell || !enabled) return;
    const stage = entry ? anchor : anchor.closest<HTMLElement>(".coze-dialogue-stage");
    const surface = stage?.querySelector<HTMLElement>(".coze-dialogue-surface");
    const orbitPlane = entry ? null : shell.querySelector<HTMLElement>(".product-shell__orbits");
    if (!stage || (!entry && (!surface || !orbitPlane))) return;

    // 星场、星体、五道星环与流光共用背景坐标系。对话组件只提供几何位置和状态。
    const layer = entry ? anchor : document.createElement("div");
    const background = orbitPlane?.parentElement;
    if (orbitPlane) {
      layer.className = "fusion-layer";
      layer.setAttribute("aria-hidden", "true");
      orbitPlane.before(layer);
    }

    const events = new AbortController();
    const { signal } = events;
    const orbit = orbitPlane ? createOrbitLight(orbitPlane, signal) : null;
    let canvas = document.createElement("canvas");
    layer.append(canvas);
    let renderer: ReturnType<typeof createRenderer>;
    try { renderer = createRenderer(canvas); }
    catch {
      canvas.remove();
      canvas = document.createElement("canvas");
      layer.append(canvas);
      renderer = createCanvasRenderer(canvas);
    }
    let frame = 0;
    let last = 0;
    let clock = 0;
    let orbitClock = 0;
    let aimX = 0, aimY = 0, x = 0, y = 0;
    let dirty = true;
    let position: Frame | null = null;
    let source: Frame | null = null;
    let phase: Scene | undefined;
    let arrivalAt = 0;
    let pulse = -5000;
    let lastFeature = 0;
    let featureAt = 0;
    let replay = -1;
    let waiting = false;
    let finishedAt = -5000;
    let measurementUntil = 0;

    function schedule() {
      if (!frame && !signal.aborted && !document.hidden) frame = requestAnimationFrame(render);
    }
    function invalidate() {
      dirty = true;
      measurementUntil = performance.now() + 600;
      schedule();
    }
    let previewing=!!document.querySelector(".cws-studio[open] .agent-preview");
    window.addEventListener("tszh:light-preview",event=>{
      previewing=!!(event as CustomEvent<boolean>).detail;
      if(!previewing)invalidate();
    },{signal});
    const observer = new ResizeObserver(invalidate);
    observer.observe(stage);
    if (surface) observer.observe(surface);
    const changes = new MutationObserver(invalidate);
    if (surface) changes.observe(surface,{subtree:true, childList:true, attributes:true, attributeFilter:["hidden","data-phase","data-light-state","data-light-progress"]});
    changes.observe(anchor,{attributes:true,attributeFilter:["data-state","data-cycle","data-shape","data-reduced","data-paused","data-variant","data-orbit-settings"]});
    window.addEventListener("resize", invalidate, { signal });
    window.visualViewport?.addEventListener("resize", invalidate,{signal});
    document.addEventListener("visibilitychange",()=>{last=0;invalidate();},{signal});
    document.addEventListener("pointermove",e=>{
      if (e.pointerType !== "mouse" || live.current.reduced || live.current.paused) return;
      aimX = (e.clientX/innerWidth-.5)*(entry?1.1:.65);
      aimY = (.5-e.clientY/innerHeight)*(entry?1.1:.65);
    },{signal,passive:true});
    document.addEventListener("pointerleave",()=>{aimX=aimY=0;},{signal});
    stage.parentElement?.closest(".cws-center")?.addEventListener("input",()=>{
      pulse = performance.now();
      invalidate();
    }, {signal});
    canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();},{signal});
    canvas.addEventListener("webglcontextrestored",()=>{renderer=createRenderer(canvas);invalidate();},{signal});

    function clearWelcome(){
      if(!stage!.hasAttribute("data-welcome-aligned"))return;
      stage!.removeAttribute("data-welcome-aligned");
      stage!.removeAttribute("data-fusion-mark");
      stage!.style.removeProperty("--welcome-x");
      stage!.style.removeProperty("--welcome-y");
    }
    function render(now: number) {
      frame=0;
      if(signal.aborted || document.hidden) return;
      if(previewing && !entry) {orbit?.hide();return;}
      const current=live.current;
      const still=current.reduced || current.paused;
      const nextPhase=current.scene;
      const changed=phase!==nextPhase;
      if(!dirty && !changed && now-last<1000/61) {schedule();return}
      const dt=last ? clamp((now-last)/1000,0,.09) : 0;
      const area=stage!.getBoundingClientRect();
      if (!area.width || !area.height) {
        if (!entry) layer.hidden = true;
        orbit?.hide();
        return;
      }
      if (background) {
        layer.hidden = false;
        if (dirty || changed) Object.assign(layer.dataset, anchor!.dataset);
        const origin = background.getBoundingClientRect();
        write(layer, "width", area.width + "px");
        write(layer, "height", area.height + "px");
        write(layer, "translate", (area.left - origin.left) + "px " + (area.top - origin.top) + "px");
      }
      const first=changed || replay!==current.replay;
      if(first) {
        arrivalAt=now;
        source=position;
        phase=nextPhase;
        replay=current.replay;
        if(entry) clock=0;
      }
      let target: Frame | null=null;
      let fade=1;
      if(entry) {
        target={x:area.width/2, y:area.height/2, d:Math.min(area.width,area.height)};
        current.anchor.current={x:area.left+target.x,y:area.top+target.y,d:target.d,clock,time:now};
      }else if(surface && nextPhase==="welcome"){
        if(surface.querySelector(".coze-context-panel:not([hidden])")) {
          clearWelcome();
          orbit?.hide();
          canvas.hidden=true;
          return;
        }
        target=placeWelcome(stage!,surface,area);
        const origin=current.anchor.current;
        if(first && target && origin && now-origin.time<2200) {
          const dx=origin.x-area.left-target.x,dy=origin.y-area.top-target.y;
          const weight=Math.min(1,32/Math.max(1,Math.hypot(dx,dy)));
          source={x:target.x+dx*weight,y:target.y+dy*weight,d:target.d*.96};
          clock=origin.clock;
        }
        current.anchor.current=null;

      }else if(surface) {
        clearWelcome();
        const status=surface.querySelector<HTMLElement>(".coze-task-status");
        if(waiting && !status)finishedAt=now;
        waiting=!!status;
        const title=surface.querySelector<HTMLElement>(".coze-welcome-title__silver");
        const box=(status || title)?.getBoundingClientRect();
        if(box && (status || (!still && now-finishedAt<1450))) {
          const edge=surface.querySelector(".chat-viewport")?.getBoundingClientRect() || area;
          target={x:box.right-area.left+34,y:box.top+box.height/2-area.top,d:27};
          fade=box.right+65>edge.right || (status && (box.top<edge.top||box.bottom>edge.bottom)) ? 0 :
            status?1:1-ease((now-finishedAt-400)/1050);
        }
      }
      const taskStill=surface?.querySelector('.coze-dialogue:is([data-light-state=paused],[data-light-state=interrupted])');
      if (!still && !taskStill) {
        orbitClock += dt * current.profile.speed / 100;
        clock += dt * current.profile.rotation / 100;
      }
      if (surface && orbit) {
        orbit.render(surface, surface.getBoundingClientRect(), orbitClock, still, current.profile, nextPhase);
      }
      if (!target) {
        canvas.hidden = true;
        last = now;
        dirty = false;
        if (!still && current.profile.count && current.profile.brightness) schedule();
        return;
      }
      const duration=entry?460:nextPhase==="welcome"?340:520;
      const progress=still?1:ease((now-arrivalAt)/duration);
      if(source && progress<1 && !entry) {
        for(const key of ["x","y","d"] as const)target[key]=source[key]+(target[key]-source[key])*progress;
      }
      const moved=!position || Math.abs(position.x-target.x)+Math.abs(position.y-target.y)+Math.abs(position.d-target.d)>.01;
      if(!still || now<measurementUntil) schedule();
      if(!dirty && !moved && still)return;
      position=target;
      dirty=false;
      last=now;
      if(lastFeature!==current.feature){lastFeature=current.feature;featureAt=now;}
      x+=(aimX-x)*(1-Math.exp(-dt*5));
      y+=(aimY-y)*(1-Math.exp(-dt*5));
      const {d}=target;
      const width=d*2.46,height=d*1.73;
      canvas.hidden=false;
      write(canvas,"width",width+"px");
      write(canvas,"height",height+"px");
      write(canvas,"transform","translate3d("+(target.x-width/2)+"px,"+(target.y-height/2)+"px,0)");
      write(layer,"opacity",String(fade));
      const age=(now-arrivalAt)/1000;
      const burst=still?0:clamp((now-pulse)/1100);
      renderer.paint({
        diameter:d,theme:current.variant,density:current.profile.density / 100,quality:entry?2:1,glow:current.profile.glow / 100,seed:317,
        foregroundRings: !entry,
        clock:current.reduced?2.4:clock,x:still?0:x,y:still?0:y,compact:d<80?1:0,
        energy:still?0:Math.max(waiting?.2:0,(1-ease((now-pulse)/840))*.42),
        gather:!still && nextPhase==="splash"?ease(age/.76):1,burst,
        shape:current.feature,fill:current.feature?(still?1:ease((now-featureAt)/540)):0,glyphs:.46,
      });
    }
    schedule();
    return ()=>{
      events.abort();
      observer.disconnect();
      changes.disconnect();
      cancelAnimationFrame(frame);
      clearWelcome();
      renderer.dispose();
      canvas.remove();
      if (!entry) layer.remove();
    };
  },[entry,enabled]);

  return <div ref={mount} className={entry?"entry-star":"fusion-anchor"} aria-hidden="true"
    data-state={scene} data-cycle={state.replay} data-shape={feature} data-variant={state.variant}
    data-reduced={state.reduced} data-paused={state.paused} data-orbit-settings={JSON.stringify(state.profile)} />;
}
