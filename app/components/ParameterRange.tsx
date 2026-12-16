"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

type Props = {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  unit?: string;
  disabled?: boolean;
  description?: string;
  onChange: (value: number) => void;
};

export function ParameterRange({label,min,max,step,value,unit="",description,disabled,onChange}:Props) {
  const trigger=useRef<HTMLButtonElement>(null);
  const field=useRef<HTMLInputElement>(null);
  const sheet=useRef<HTMLDivElement>(null);
  const closing=useRef(false);
  const [draft,setDraft]=useState<string|null>(null);
  const [invalid,setInvalid]=useState(false);
  const editing=draft!==null;
  const bounded=(n:number)=>Number(Math.min(max,Math.max(min,min+Math.round((n-min)/step)*step)).toFixed(8));
  const amount=Number(value.toFixed(4));
  const fill=100*Math.min(1,Math.max(0,(value-min)/(max-min || 1)));

  useLayoutEffect(()=>{
    if(!editing)return;
    const panel=sheet.current;
    const button=trigger.current;
    if(!panel || !button)return;
    const place=()=>{
      const box=button.getBoundingClientRect();
      const width=window.visualViewport?.width ?? innerWidth;
      const height=window.visualViewport?.height ?? innerHeight;
      const top=box.bottom+6;
      panel.style.left=Math.max(12,Math.min(width-panel.offsetWidth-12,box.right-panel.offsetWidth))+"px";
      panel.style.top=(top+panel.offsetHeight+12<=height?top:Math.max(12,box.top-panel.offsetHeight-6))+"px";
    };
    closing.current = false;
    panel.showPopover?.();
    place();
    field.current?.focus({preventScroll:true});
    field.current?.select();
    const events=new AbortController();
    window.addEventListener("scroll", place, {capture:true,signal:events.signal});
    window.addEventListener("resize",place,{signal:events.signal});
    window.visualViewport?.addEventListener("resize",place,{signal:events.signal});
    return ()=>{
      events.abort();
      if(panel.matches(":popover-open"))panel.hidePopover();
    };
  },[editing]);

  function end(commit:boolean,refocus=true){
    // 焦点还给按钮时，输入框会同步触发 blur。一次关闭只能执行一次提交或取消。
    if (closing.current) return;
    if (commit && draft!==null) {
      const raw=draft.trim().replace(",",".");
      const n=Number(raw);
      if(!raw || !Number.isFinite(n)){
        if(refocus){
          setInvalid(true);
          field.current?.focus();
          return;
        }
      } else if (bounded(n)!==value) onChange(bounded(n));
    }
    closing.current = true;
    setDraft(null);
    setInvalid(false);
    if(refocus)trigger.current?.focus({preventScroll:true});
  }
  function adjust(event:KeyboardEvent,base:number,update:(n:number)=>void){
    if(event.nativeEvent.isComposing)return;
    const next:Record<string,number>={ArrowUp:base+step,ArrowDown:base-step,Home:min,End:max};
    if(next[event.key]===undefined)return;
    event.preventDefault();
    update(bounded(next[event.key]));
  }
  return <div className="galaxy-settings-panel__field">
    <span>{label}
      <button type="button" ref={trigger} className="parameter-readout" disabled={disabled} aria-expanded={editing}
        aria-label={"编辑"+label+"，当前 "+amount+unit}
        onClick={()=>{setInvalid(false);setDraft(String(amount));}}
        onKeyDown={event=>adjust(event,value,onChange)}>{amount}{unit}</button>
    </span>
    {description && <small>{description}</small>}
    <input type="range" disabled={disabled} aria-label={label} min={min} max={max} step={step}
      style={{"--studio-fill":fill+"%"} as CSSProperties} value={value} onChange={e=>onChange(e.currentTarget.valueAsNumber)}/>
    {editing && <div className="parameter-edit" role="group" aria-label={"调整"+label} popover="manual" ref={sheet}
      onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))end(true,false);}}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing)return;
        if(e.key==="Escape" || e.key==="Enter"){
          e.preventDefault();e.stopPropagation();end(e.key==="Enter");
        }else adjust(e,Number(draft)||0,n=>setDraft(String(n)));
      }}>
      <label><span>{label}</span>
        <input ref={field} autoComplete="off" inputMode="decimal" value={draft ?? ""}
          aria-invalid={invalid || undefined} onChange={e=>{setDraft(e.target.value);setInvalid(false);}}/>
      </label>
      <button type="button" aria-label="确认数值" onClick={()=>end(true)}>确定</button>
      <small className="parameter-edit__help" role="status">{invalid?"请输入有效数字，按 Esc 可取消。":min+" – "+max+unit+"　步长 "+step}</small>
    </div>}
  </div>;
}
