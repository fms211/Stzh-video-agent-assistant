"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useAuth } from "@/app/components/AuthProvider";

export const starStyles = ["数字意识", "星际奇点", "液态智能", "创意生命体"] as const;
export const palettes = {
  theme: { name: "跟随主题", colors: ["var(--glow-warm)", "var(--glow-cool)", "var(--glow-aurora)"] },
  dusk: { name: "琥珀余晖", colors: ["#ffc472", "#ff8055", "#fff0c9"] },
  tide: { name: "冰海潮汐", colors: ["#91ebff", "#558dff", "#76ebcb"] },
  iris: { name: "紫藤星雾", colors: ["#d9b5ff", "#9675ff", "#ff99c3"] },
} as const;
export type LightProfile = {
  variant: number;
  seed: number;
  randomize: boolean;
  count: 0 | 1 | 2 | 5;
  palette: keyof typeof palettes;
  size: number;
  tilt: number;
  weight: number;
  brightness: number;
  speed: number;
  density: number;
  glow: number;
  rotation: number;
  light: number;
  spread: number;
  track: boolean;
  feedback: "soft" | "full" | "off";
};
export const defaults: LightProfile = {
  variant: 3, seed: 1365597, randomize: true, count: 5, palette: "theme",
  size: 100, tilt: 0, weight: 95, brightness: 85, speed: 100,
  density: 100, glow: 100, rotation: 100, light: 100, spread: 115,
  track: true, feedback: "full",
};
export const limits = {
  size: [65,130,1], tilt: [-20,20,1], weight: [35,140,5], brightness: [0,100,1], speed: [0,200,5],
  density: [25,150,5], glow: [30,155,5], rotation: [0,200,5], light: [10,150,5], spread: [40,220,5]
} as const;
export function normalizeLight(value: Partial<LightProfile>): LightProfile {
  const settings = {...defaults};
  for(const key of Object.keys(limits) as Array<keyof typeof limits>) {
    const n = value[key];
    const [low,high] = limits[key];
    if (typeof n === "number" && Number.isFinite(n)) settings[key]=Math.min(high,Math.max(low,n));
  }
  if (Number.isInteger(value.variant) && starStyles[value.variant!]) settings.variant=value.variant!;
  if (Number.isInteger(value.seed) && value.seed!>0 && value.seed!<2147483647) settings.seed=value.seed!;
  if (value.palette && Object.hasOwn(palettes,value.palette)) settings.palette=value.palette;
  if (value.count!==undefined && [0,1,2,5].includes(value.count)) settings.count=value.count;
  if (typeof value.track==="boolean") settings.track=value.track;
  if (typeof value.randomize==="boolean") settings.randomize=value.randomize;
  if (value.feedback && ["full","soft","off"].includes(value.feedback)) settings.feedback=value.feedback;
  return settings;
}

export function nextOrbitSeed() {
  return 1+Math.floor(Math.random()*2147483646);
}

const store = new Map<string,LightProfile>();
const listeners = new Set<()=>void>();
const subscribe = (fn:()=>void) => {
  listeners.add(fn);
  return ()=>{ listeners.delete(fn); };
};

function read(key:string) {
  if (!store.has(key)) {
    let next={...defaults};
    try {
      const value=localStorage.getItem(key);
      if (value) next=normalizeLight(JSON.parse(value));
      else {
        const index=starStyles.findIndex(name=>name===localStorage.getItem("tszh:appearance:star"));
        if(index>=0) next.variant=index;
      }
    } catch { /* 当前标签页仍可调节。 */ }
    store.set(key,next);
  }
  return store.get(key)!;
}

export function useLightProfile(resetKey:number) {
  const {user}=useAuth();
  const key="tszh:v2:"+(user?"user:"+user.id:"guest")+":light-studio";
  const profile=useSyncExternalStore(subscribe,()=>read(key),()=>defaults);
  const update=useCallback((patch:Partial<LightProfile>)=>{
    const value=normalizeLight({...read(key),...patch});
    store.set(key,value);
    listeners.forEach(fn=>fn());
    try { localStorage.setItem(key,JSON.stringify(value)); }
    catch { return false; }
    return true;
  },[key]);
  const select=useCallback((index:number)=>{
    if(!starStyles[index])return;
    update({variant:index});
    if(!user) {
      try { sessionStorage.setItem("tszh:light-intro-choice",String(index)); } catch {}
    }
  },[update,user]);
  const lastReset=useRef("");
  useEffect(()=>{
    const id=key+"-"+resetKey;
    if(id===lastReset.current)return;
    lastReset.current=id;
    const patch:Partial<LightProfile>={};
    if (read(key).randomize) patch.seed=nextOrbitSeed();
    if (user) {
      try {
        const selection=sessionStorage.getItem("tszh:light-intro-choice");
        if(selection!==null && starStyles[Number(selection)])patch.variant=Number(selection);
        sessionStorage.removeItem("tszh:light-intro-choice");
      } catch {}
    }
    if(Object.keys(patch).length)update(patch);
  },[key,resetKey,update,user]);
  return {profile,update,select};
}

export function orbitGeometry(seed:number) {
  let state=seed;
  const between=(min:number,max:number)=>{
    state=(state*16807)%2147483647;
    return min+state/2147483647*(max-min);
  };
  return [700,550,430,316,206].map((base,index)=>({
    size:between(base*.86,base*1.14), speed:between(28-index*4,42-index*5),
    rx:between(42,68),ry:between(-32,32),breathe:between(2.5,4),
    breathePhase:between(0,1)<.5,borderW:between(3,5.5),borderAlpha:between(70,88),
    glow1:between(14,30),glow2:between(30,65),glowIn:between(8,16),
    glowA1:between(50,75),glowA2:between(20,40),glowAI:between(25,45)
  }));
}
export const orbitTilt=(rx:number,delta:number)=>Math.min(78, Math.max(22,rx+delta));
export const openLightStudio=()=>window.dispatchEvent(new Event("tszh:light-studio"));
