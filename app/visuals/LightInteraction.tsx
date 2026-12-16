"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { useVisualSettings } from "./StarSurface";

const actionSelector = 'button, a[href], summary, [role="tab"], [role="option"], [role="switch"]';

// 单次动画帧同时更新命中的外壳、卡片和控件，避免为整页每个按钮注册监听器。
const surfaceSelector=[
  ".cws-glass:not(.liquid-material-backdrop,.liquid-popover-surface)",".creative-select__popover",
  ".liquid-material-host",".studio-memory-dialog",".cws-studio",".nav-notif-panel",
  ".coze-context-panel",".entry-auth-form",".gallery-preview-panel",
].join(",");
const cardSelector=[
  ".task-card",".task-detail",".center-card",".pc-card-btn",".stats-insight",".stats-chart-wrap",
  ".gallery-card",".provider-list article",".role-list article",".cws-theme-card",".glass-parameter-field",
  ".galaxy-settings-panel__field",".activity-calendar",".cws-image-parameter-row",".studio-wf-item",
  ".cws-studio__toggles .cws-check",".inspector-signal",".coze-message-group--agent .run-step",
].join(",");
const controlSelector=[
  actionSelector,".creative-select__trigger",".chat-input-capsule",".sidebar-search",
  ".provider-config__search",".squish-control","input:not([type=hidden])","textarea","[role=menuitem]",
].join(",");

type Spot = {target:HTMLElement; tag:string; x:string; y:string};
function installLightTracking(events:AbortController) {
  const {signal}=events;
  let active:Spot[]=[];
  let pressed:HTMLElement|null=null;
  let pending=0;
  let touchTimer=0;
  let latest:{el:Element;x:number;y:number}|null=null;
  const clear=(spot:Spot)=>{
    spot.target.removeAttribute(spot.tag);
    spot.target.style.removeProperty(spot.x);
    spot.target.style.removeProperty(spot.y);
  };
  const release=()=>{
    pressed?.removeAttribute("data-lens-press");
    pressed=null;
  };
  const reset=()=>{
    window.clearTimeout(touchTimer);
    cancelAnimationFrame(pending);
    pending=0;
    latest=null;
    active.forEach(clear);
    active=[];
    release();
  };
  const draw=()=>{
    pending=0;
    if(!latest || !latest.el.isConnected)return reset();
    const {el,x,y}=latest;
    const next:Spot[]=[];
    const shell=el.closest<HTMLElement>(surfaceSelector);
    const card=el.closest<HTMLElement>(cardSelector);
    const control=el.closest<HTMLElement>(controlSelector);
    if(shell)next.push({target:shell,tag:"data-lens-hot",x:"--lens-x",y:"--lens-y"});
    if(card)next.push({target:card,tag:"data-beam",x:"--beam-x",y:"--beam-y"});
    if(control && !control.closest("[disabled],[aria-disabled=true],[inert]")){
      const target=control.closest<HTMLElement>(".chat-input-capsule,.sidebar-search,.provider-config__search,.squish-control") || control;
      next.push({target,tag:"data-glint",x:"--light-x",y:"--light-y"});
    }
    const boxes=next.map(s=>s.target.getBoundingClientRect());
    for(const spot of active)if(!next.some(n=>n.target===spot.target && n.tag===spot.tag))clear(spot);
    next.forEach((spot,i)=>{
      const rect=boxes[i];
      if(!rect.width || !rect.height)return;
      spot.target.toggleAttribute(spot.tag,true);
      spot.target.style.setProperty(spot.x,Math.round(x-rect.x)+"px");
      spot.target.style.setProperty(spot.y,Math.round(y-rect.y)+"px");
    });
    active=next;
  };
  const track=(event:PointerEvent)=>{
    if(!(event.target instanceof Element) || !event.isPrimary)return;
    latest={el:event.target,x:event.clientX,y:event.clientY};
    if(!pending)pending=requestAnimationFrame(draw);
  };
  document.addEventListener("pointermove",event=>{if(event.pointerType!=="touch")track(event)},{signal,passive:true});
  document.addEventListener("pointerdown",event=>{
    if(event.button!==0||!(event.target instanceof Element))return;
    window.clearTimeout(touchTimer);
    track(event);
    release();
    const button=event.target.closest<HTMLElement>(actionSelector);
    if(button && !button.closest("[disabled],[aria-disabled=true],[inert]")){
      pressed=button;pressed.setAttribute("data-lens-press","");
    }
  },{signal,passive:true,capture:true});
  document.addEventListener("pointerup",event=>{
    release();
    if(event.pointerType!=="mouse")touchTimer=window.setTimeout(reset,370);
  },{signal,capture:true});
  document.addEventListener("pointercancel",reset,{signal});
  document.addEventListener("pointerleave",reset,{signal});
  document.addEventListener("visibilitychange",reset,{signal});
  window.addEventListener("blur",reset,{signal});
  window.addEventListener("resize",reset,{signal});
  window.addEventListener("scroll",reset,{signal,capture:true,passive:true});
  document.addEventListener("keydown",reset,{signal,capture:true});
  signal.addEventListener("abort",reset,{once:true});
}

function lightAt(target:Element,event:MouseEvent,soft:boolean) {
  const bounds=target.getBoundingClientRect();
  if(!bounds.width || !bounds.height)return;
  const x=event.detail ? event.clientX : bounds.x + bounds.width/2;
  const y=event.detail ? event.clientY : bounds.y + bounds.height/2;
  const host=target.closest("[popover]:popover-open,dialog[open]") || document.body;
  const spark=document.createElement("span");
  spark.className="action-spark";
  spark.setAttribute("aria-hidden","true");
  spark.style.left=x+"px";
  spark.style.top=y+"px";
  const tint=target.closest('.chat-input-send-btn,.entry-primary-action,.pc-btn--primary,.nav-tab')?'var(--glow-warm-soft)':'var(--glow-cool)';
  spark.style.setProperty("--spark-color",tint);
  for(const old of Array.from(host.querySelectorAll(':scope > .action-spark')).slice(0,-2))old.remove();
  host.append(spark);
  // 原生顶层弹窗上的滤镜会建立独立的定位坐标系。
  if(host!==document.body){
    const bounds=spark.getBoundingClientRect();
    spark.style.left=(2*x-bounds.left-bounds.width/2)+"px";
    spark.style.top=(2*y-bounds.top-bounds.height/2)+"px";
  }
  const pulse=spark.animate([
    {opacity:0, transform:"scale(.24)"},
    {opacity:soft?.26:.83,offset:.17},
    {opacity:0,transform:soft?"scale(.82)":"scale(1.4)"},
  ],{duration:soft?250:410,easing:"cubic-bezier(.16,.78,.26,1)"});
  pulse.onfinish=pulse.oncancel=()=>spark.remove();
}

export function LightInteraction({page}:{page:string}) {
  const {reduced,profile,paused}=useVisualSettings();
  const previous=useRef(page);
  const effect=reduced || paused ? "off" : profile.feedback;
  useLayoutEffect(()=>{
    const root=document.documentElement;
    root.dataset.lightFeedback=effect;
    return ()=>{delete root.dataset.lightFeedback};
  },[effect]);

  useEffect(()=>{
    const from=previous.current;
    previous.current=page;
    if (effect==="off" || from===page) return;
    const button=document.querySelector<HTMLElement>('.nav-tab[aria-current="page"] .nav-tab-icon');
    const transition=button?.animate([{filter:"brightness(1)"},{filter:"brightness(1.65) drop-shadow(0 0 5px currentColor)",offset:.4},{filter:"brightness(1)"}],
      {duration:330,easing:"cubic-bezier(.25,.65,.35,1)"});
    return ()=>transition?.cancel();
  },[page,effect]);

  useEffect(()=>{
    if(effect==="off")return;
    const events=new AbortController();
    installLightTracking(events);
    document.addEventListener("click",event=>{
      const target=event.target instanceof Element ? event.target.closest(actionSelector) : null;
      if(!target || target.closest('[disabled],[aria-disabled=true],[inert]') || event.button!==0)return;
      lightAt(target,event,effect==="soft");
    },{signal:events.signal,capture:true});
    return ()=>{
      events.abort();
      document.querySelectorAll(".action-spark").forEach(s=>s.remove());
    };
  },[effect,page]);
  return null;
}
