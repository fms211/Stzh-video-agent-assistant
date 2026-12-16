"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { useVisualSettings } from "./StarSurface";

const iconButton = [
  ".wsd-rail__toggle", ".wsd-rail__settings", ".wsd-dock__settings", ".wsd-dock__collapse",
  ".cws-inspector-rail__toggle", ".cws-inspector__close", ".chat-input-file-btn",
  ".chat-input-send-btn", ".gallery-actions button[aria-label]", ".nav-notif-btn",
  ".cws-studio__close", ".nav-user-chip", ".coze-context-export",
].join(",");

export function useSelectionIndicator(active: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const track = ref.current;
    const button = track?.querySelector<HTMLElement>('[aria-current=page],[aria-selected=true],.is-active');
    if (!track || !button) return;
    function update() {
      if (!button?.offsetWidth || !track) return;
      track.style.setProperty("--pick-left", button.offsetLeft + "px");
      track.style.setProperty("--pick-top", button.offsetTop + "px");
      track.style.setProperty("--pick-width", button.offsetWidth + "px");
      track.style.setProperty("--pick-height", button.offsetHeight + "px");
      track.toggleAttribute("data-moving-pick", true);
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(track);
    observer.observe(button);
    return () => observer.disconnect();
  }, [active]);
  return ref;
}

// 仅处理视觉提示。事件仍交给原生按钮、React Aria 与当前弹层。
export function InteractionFeedback() {
  const { reduced: motionReduced, profile, paused } = useVisualSettings();
  const reduced = motionReduced || profile.feedback === "off" || paused;
  useEffect(() => {
    const events = new AbortController();
    const { signal } = events;
    const hint = document.createElement("div");
    hint.id = "motion-hint";
    hint.popover = "manual";
    hint.setAttribute("aria-hidden", "true");
    let target: HTMLElement | null = null;
    let lastHide = -1000, lastKeyboard = -1000, timer = 0;
    function hide(){
      window.clearTimeout(timer);
      if (hint.isConnected) {
        hint.remove();
        lastHide = performance.now();
      }
      if (target?.dataset.nativeTitle && !target.title) {
        target.title = target.dataset.nativeTitle;
        delete target.dataset.nativeTitle;
      }
      target = null;
    }
    function show(button: HTMLElement, keyboard: boolean) {
      const message = button.getAttribute("aria-label") || button.title;
      if (!message || target === button || button.matches(":disabled,[aria-expanded=true]")) return;
      hide();
      target = button;
      if (button.title) {
        button.dataset.nativeTitle = button.title;
        button.removeAttribute("title");
      }
      function place(){
        if (!button.getClientRects().length || target !== button) return hide();
        hint.textContent = message;
        (button.closest("dialog[open]") || document.body).append(hint);
        hint.showPopover?.();
        const box = button.getBoundingClientRect();
        let x = box.left + (box.width-hint.offsetWidth)/2;
        let y = box.bottom+8;
        if (box.top > 72 && (box.left < 72 || box.right > innerWidth-72)) {
          x = box.left<72 ? box.right+8 : box.left-hint.offsetWidth-8;
          y = box.top+(box.height-hint.offsetHeight)/2;
        } else if (y+hint.offsetHeight > innerHeight-8) y=box.top-hint.offsetHeight-8;
        hint.style.left=Math.max(8,Math.min(x,innerWidth-hint.offsetWidth-8))+"px";
        hint.style.top=Math.max(8,Math.min(y,innerHeight-hint.offsetHeight-8))+"px";
        if (!reduced) hint.animate([{opacity:.3,translate:"0 2px"},{opacity:1,translate:"0 0"}],{duration:120,easing:"ease-out"});
      }
      if (keyboard || performance.now()-lastHide<300) place();
      else timer=window.setTimeout(place,350);
    }
    document.addEventListener("pointerover", event => {
      if (!(event.target instanceof Element)) return;
      const button=event.target.closest<HTMLElement>(iconButton);
      if (button && event.pointerType==="mouse") show(button,false);
    },{signal});
    document.addEventListener("pointerout",event=>{
      if(target && !target.contains(event.relatedTarget as Node | null))hide();
    },{signal});
    document.addEventListener("keydown",e=>{
      if (e.key==="Tab"||e.key.startsWith("Arrow"))lastKeyboard=performance.now();
      if (e.key==="Escape" && hint.isConnected){
        hide();
        // 弹窗里的快捷提示和按钮共享一次 Escape，焦点交还实际打开弹窗的控件。
        if (e.target instanceof Element && e.target.closest("dialog[open]")) return;
        e.preventDefault();
        e.stopPropagation();
      }
    },{signal,capture:true});
    document.addEventListener("focusin",e=>{
      if (e.target instanceof HTMLElement && performance.now()-lastKeyboard<280 && e.target.matches(iconButton)) show(e.target,true);
    },{signal});
    document.addEventListener("focusout",hide,{signal});
    document.addEventListener("pointerdown",hide,{signal,capture:true});
    window.addEventListener("scroll",hide,{signal,capture:true,passive:true});
    window.addEventListener("blur",hide,{signal});
    window.addEventListener("resize",hide,{signal});
    return ()=>{events.abort();hide();};
  },[reduced]);
  return null;
}
