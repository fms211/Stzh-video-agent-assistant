"use client";

import { useId, useState, useEffect, useRef } from "react";
import Image from "next/image";
import type { MediaItem } from "@/app/lib/workspace-media";
import { needsUnoptimized } from "@/app/lib/needsUnoptimized";
import { ModalDialog } from "./ModalDialog";
import HeadingContent from "./HeadingContent";
import "./GalleryMedia.css";

export default function GalleryPreview({ item, onClose, origin }: { item: MediaItem; onClose: () => void; origin?: HTMLButtonElement | null }) {
  const photo=useRef<HTMLImageElement>(null);
  const play=useRef<Animation | null>(null);
  const closing=useRef(false);
  useEffect(()=>()=>{play.current?.cancel();},[]);
  function travel(reverse:boolean) {
    const img=photo.current;
    if(!img || !origin?.isConnected || !img.complete || document.documentElement.dataset.reducedMotion==="true" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    play.current?.cancel();
    const target=img.getBoundingClientRect();
    const source=origin.getBoundingClientRect();
    if(!target.width || !source.width)return;
    const dx=source.left+source.width/2-target.left-target.width/2;
    const dy=source.top+source.height/2-target.top-target.height/2;
    const scale=Math.min(source.width/target.width,source.height/target.height);
    const simple=scale<1/3 || innerWidth<=700 || source.bottom<0 || source.top>=innerHeight;
    const first={opacity:.25,transform:simple?"none":"translate("+dx+"px,"+dy+"px) scale("+scale+")"};
    const last={opacity:1,transform:"none"};
    play.current=img.animate(reverse?[last,first]:[first,last],{duration:reverse?180:240,easing:"cubic-bezier(.2,.8,.2,1)"});
    return play.current;
  }
  function dismiss(){
    if(closing.current)return;
    closing.current=true;
    const animation=travel(true);
    const finish=()=>{
      onClose();
      if(origin?.isConnected) requestAnimationFrame(()=>{
        if (!origin.isConnected) return;
        origin.focus({preventScroll:true});
        origin.scrollIntoView({block:"nearest",behavior:"instant"});
      });
    };
    if(animation)animation.onfinish=finish;
    else finish();
  }
  const titleId = useId();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  return <ModalDialog className="gallery-preview" labelledBy={titleId} onClose={dismiss}>
    <div className="gallery-preview-panel">
      <header className="gallery-preview-header">
        <h3 id={titleId}><HeadingContent>{item.sessionTitle}</HeadingContent></h3>
        <button type="button" autoFocus className="gallery-filter-btn" onClick={dismiss}>关闭预览</button>
      </header>
      {failed ? <div className="gallery-preview-error" role="alert"><p>图片暂时无法显示，原作品记录仍保留。可重新加载，或关闭预览后从作品卡片打开原件。</p><button type="button" className="gallery-filter-btn" onClick={() => { setFailed(false); setRevision(value => value + 1); }}>重新加载图片</button></div>
        : <Image key={revision} ref={photo} onLoad={()=>{if(!closing.current)travel(false);}} src={item.url} alt={item.sessionTitle} width={1200} height={900} sizes="90vw" unoptimized={needsUnoptimized(item.url)} onError={() => setFailed(true)} />}
    </div>
  </ModalDialog>;
}
