"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Pin, PinOff, SlidersHorizontal } from "lucide-react";

const REST_DELAY = 5000;
const GRIP_DELAY = 140;
type Props = {
  children: ReactNode;
  owner: string;
  suspended: boolean;
  blocked: boolean;
  compact: boolean;
  summary: string;
  reduced: boolean;
};

// 保留一份参数栏 DOM，避免折叠时重置已选参数、撤销栈或弹层触发器。
export function CreativeParameterDrawer({children,owner,suspended,blocked,compact,summary,reduced}:Props) {
  const root=useRef<HTMLDivElement>(null);
  const grip=useRef<HTMLButtonElement>(null);
  // 上层以账号为 key 挂载，每个账号单独读取自己的常开偏好。
  const storageKey="tszh:v2:"+owner+":parameter-pinned";
  const [pinned,setPinned]=useState(()=>{
    try {return localStorage.getItem(storageKey)==="1";} catch {return false;}
  });
  const [open,setOpen]=useState(pinned || !compact);
  const [pinError,setPinError]=useState(false);
  const hovering=useRef(false);
  const usingKeyboard=useRef(false);
  const autoShow=useRef(0);
  const hoverOpenedAt=useRef(-1000);
  const idle=useRef(0);

  const changePin=(value:boolean)=>{
    setPinned(value);
    if(value)setOpen(true);
    try {
      localStorage.setItem(storageKey,value?"1":"0");
      setPinError(false);
    }catch{setPinError(true);}
  };

  const stopTimers=useCallback(()=>{
    window.clearTimeout(autoShow.current);
    window.clearTimeout(idle.current);
  },[]);

  const schedule=useCallback(()=>{
    window.clearTimeout(idle.current);
    const node=root.current;
    if(!node || !open || pinned || suspended || blocked || document.hidden)return;
    if(hovering.current || node.querySelector('[aria-expanded="true"]:not(.parameter-grip)'))return;
    if(usingKeyboard.current && node.contains(document.activeElement))return;
    idle.current=window.setTimeout(()=>{
      if(!node.isConnected || document.hidden || hovering.current ||
        (usingKeyboard.current && node.contains(document.activeElement)) ||
        node.querySelector('[aria-expanded="true"]:not(.parameter-grip)'))return;
      if(node.contains(document.activeElement))grip.current?.focus({preventScroll:true});
      setOpen(false);
    },REST_DELAY);
  },[open,pinned,suspended,blocked]);

  useEffect(()=>{
    const node=root.current;
    if(!node)return;
    const observer=new MutationObserver(schedule);
    observer.observe(node,{subtree:true,attributes:true,attributeFilter:["aria-expanded"]});
    document.addEventListener("visibilitychange",schedule);
    const leave=()=>{hovering.current=false;schedule()};
    window.addEventListener("blur",leave);
    schedule();
    return ()=>{
      observer.disconnect();
      document.removeEventListener("visibilitychange",schedule);
      window.removeEventListener("blur",leave);
      stopTimers();
    };
  },[schedule,stopTimers]);

  const wasCompact=useRef(compact);
  useEffect(()=>{
    if(compact && !wasCompact.current && !pinned && !suspended && !hovering.current &&
      !root.current?.contains(document.activeElement))setOpen(false);
    if(!compact && wasCompact.current)setOpen(true);
    wasCompact.current=compact;
  },[compact,pinned,suspended]);

  const expand=(focus=false)=>{
    if(blocked || suspended)return;
    stopTimers();
    setOpen(true);
    if(focus)requestAnimationFrame(()=>{
      root.current?.querySelector<HTMLButtonElement>(".creative-select__trigger")?.focus({preventScroll:true});
    });
  };
  const collapse=()=>{
    if(suspended || blocked || root.current?.querySelector('.cws-parameter-bar [aria-expanded="true"]'))return;
    if(pinned)changePin(false);
    stopTimers();
    grip.current?.focus({preventScroll:true});
    setOpen(false);
  };

  const label=open?(pinned?"取消固定并收起创作参数":"收起创作参数"):"展开创作参数";
  return <div ref={root} className="parameter-drawer" data-open={open} data-pinned={pinned}
    data-reduced={reduced} data-compact={compact} inert={blocked||undefined}
    onPointerEnter={event=>{
      if(event.pointerType==="mouse"){hovering.current=true;window.clearTimeout(idle.current);}
    }}
    onPointerLeave={event=>{
      if(event.pointerType==="mouse"){hovering.current=false;window.clearTimeout(autoShow.current);schedule();}
    }}
    onPointerDownCapture={()=>{usingKeyboard.current=false;stopTimers();}}
    onPointerUp={schedule}
    onPointerCancel={()=>{hovering.current=false;schedule();}}
    onFocusCapture={event=>{
      if(event.target.matches(":focus-visible"))usingKeyboard.current=true;
      schedule();
    }}
    onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null)){
      usingKeyboard.current=false;queueMicrotask(schedule);
    }}}
    onKeyDown={event=>{
      usingKeyboard.current=true;
      window.clearTimeout(idle.current);
      if(event.defaultPrevented || event.nativeEvent.isComposing || event.key!=="Escape" || !open ||
          suspended || root.current?.querySelector('.cws-parameter-bar [aria-expanded="true"]'))return;
      if(!pinned){event.preventDefault();event.stopPropagation();collapse();}
    }}>
    <button ref={grip} type="button" className={"parameter-grip"+(compact?" mobile-parameter-toggle":"")}
      aria-label={label} aria-expanded={open} aria-controls="workshop-parameters" title={label}
      onPointerEnter={event=>{
        if(event.pointerType==="mouse" && !open)autoShow.current=window.setTimeout(()=>{
          hoverOpenedAt.current=performance.now();
          expand();
        },GRIP_DELAY);
      }}
      onPointerLeave={()=>window.clearTimeout(autoShow.current)}
      onKeyDown={event=>{
        if(event.key==="ArrowDown"){event.preventDefault();usingKeyboard.current=true;expand(true)}
      }}
      onClick={event=>{
        if(event.detail && open && performance.now()-hoverOpenedAt.current<550)return;
        if(open)collapse();else expand(event.detail===0);
      }}>
      <span className="parameter-grip__rail" aria-hidden="true"/>
      <span className="parameter-grip__summary" aria-hidden="true">
        <SlidersHorizontal size={13}/><span>参数</span><span>{summary}</span><ChevronDown size={13}/>
      </span>
    </button>
    <div className="cws-parameter-bar-shell" id="workshop-parameters" aria-hidden={!open} inert={!open || undefined}>
      <div className="parameter-drawer__sheet">
        {children}
        <button type="button" aria-label={pinned?"取消固定参数栏":"固定参数栏"}
          aria-pressed={pinned} className="parameter-pin" title={pinned?"取消固定，离开 5 秒后收起":"固定常开"}
          onClick={()=>changePin(!pinned)}>
          {pinned?<PinOff size={15} aria-hidden="true"/>:<Pin size={15} aria-hidden="true"/>}
        </button>
      </div>
    </div>
    {pinError && <span className="parameter-pin-error" role="status">本次固定设置仅在当前页面生效</span>}
  </div>;
}
