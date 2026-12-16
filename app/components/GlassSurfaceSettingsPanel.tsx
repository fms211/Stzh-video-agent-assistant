"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Layers3, RefreshCw, RotateCcw } from "lucide-react";
import { GLASS_PRESETS, defaultGlassSettings, type GlassSettings, type GlassPreset } from "@/app/lib/appearance-types";
import { CLEAR_GLASS_SURFACE, OFFICIAL_GLASS_SURFACE, GLASS_SURFACE_CONTROLS, normalizeGlassSurface, type GlassSurfaceSettings } from "@/app/lib/glass-surface-settings";
import { LiquidGlassSurface } from "./LiquidGlassSurface";
import SquishSwitch from "./SquishSwitch";

type Dial = {key:string;label:string;min:number;max:number;step:number;unit:string;hint:string};
const optics = {
  blurPx: {key:"blurPx",label:"磨砂模糊",min:0,max:36,step:1,unit:"px",hint:"调节玻璃后方景物的清晰度。"},
  edgeGlow: {key:"edgeGlow",label:"边缘辉光",min:0,max:.5,step:.01,unit:"",hint:"控制弧边反光和指针高光的明暗。"},
  wallpaperDim: {key:"wallpaperDim",label:"壁纸压暗联动",min:0,max:.6,step:.01,unit:"",hint:"保存时同步到当前壁纸。"},
  smartTint: {key:"smartTint",label:"智能取色上限",min:0,max:.25,step:.01,unit:"",hint:"选择壁纸并启用智能取色后生效。"},
} satisfies Record<string,Dial>;
const presetNames={clear:"清透",balanced:"平衡",deep:"实体"} as const;
const finishes:Record<GlassPreset,GlassSurfaceSettings>={
  clear:{...CLEAR_GLASS_SURFACE,backgroundOpacity:.15,saturation:1.6,borderWidth:.36,distortionScale:-108},
  balanced:{...CLEAR_GLASS_SURFACE},
  deep:{...CLEAR_GLASS_SURFACE,backgroundOpacity:.82,saturation:1.05,borderWidth:.15,distortionScale:-46},
};

function ParameterField({field,value,onChange,disabled=false,help=false}:{
  field:Dial;value:number;onChange:(n:number)=>void;disabled?:boolean;help?:boolean;
}){
  const id=useId();
  const [draft,setDraft]=useState(String(value));
  const editing=useRef(false);
  const before=useRef(value);
  useEffect(()=>{if(!editing.current)setDraft(String(value));},[value]);
  const rounded=(n:number)=>Number(Math.max(field.min,Math.min(field.max,
    field.min+Math.round((n-field.min)/field.step)*field.step)).toFixed(3));
  const update=(n:number)=>{
    if(Number.isFinite(n) && n!==value)onChange(n);
  };
  const finish=()=>{
    const next=draft.trim() && Number.isFinite(Number(draft))?rounded(Number(draft)):value;
    setDraft(String(next));
    update(next);
  };
  return <div className="glass-parameter-field" data-dial={field.key}>
    <label htmlFor={id}><span>{field.label}</span>
      <output>{field.min} – {field.max}{field.unit}</output>
    </label>
    <div className="glass-parameter-field__inputs">
      <input id={id} type="range" aria-label={field.label} min={field.min} max={field.max} step={field.step} value={value}
        disabled={disabled} style={{"--studio-fill":(value-field.min)*100/(field.max-field.min)+"%"} as React.CSSProperties}
        aria-valuetext={value+field.unit} onChange={e=>update(e.currentTarget.valueAsNumber)} />
      <input type="number" inputMode="decimal" aria-label={field.label+"数值"} disabled={disabled}
        min={field.min} max={field.max} step={field.step} value={draft}
        onFocus={e=>{editing.current=true;before.current=value;e.currentTarget.select()}}
        onChange={e=>{
          const input=e.currentTarget;
          setDraft(input.value);
          if(input.value!=="" && input.validity.valid)update(input.valueAsNumber);
        }}
        onBlur={()=>{editing.current=false;finish()}}
        onKeyDown={e=>{
          if(e.nativeEvent.isComposing || !["Enter","Escape"].includes(e.key))return;
          if(e.key==="Escape" && draft===String(before.current) && before.current===value)return;
          e.stopPropagation();e.preventDefault();
          if(e.key==="Escape"){setDraft(String(before.current));update(before.current)}
          else{finish();before.current=Number.isFinite(Number(draft)) && draft.trim()?rounded(Number(draft)):value}
        }}/>
    </div>
    {help && <small>{field.hint}</small>}
  </div>;
}

export function GlassSurfaceSettingsPanel({settings,onChange}:{
  settings:GlassSettings;onChange:(next:GlassSettings)=>void;
}){
  const surface=normalizeGlassSurface(settings.surface);
  const [warm,setWarm]=useState(false);
  const [advanced,setAdvanced]=useState(false);
  const [systemOpaque,setSystemOpaque]=useState(false);
  const advancedId=useId();
  useEffect(()=>{
    const query=matchMedia("(prefers-reduced-transparency: reduce)");
    const sync=()=>setSystemOpaque(query.matches);
    sync();
    query.addEventListener("change",sync);
    return ()=>query.removeEventListener("change",sync);
  },[]);
  const reset=()=>{
    const defaults=defaultGlassSettings();
    update({...defaults,videoAutoplay:settings.videoAutoplay,wallpaperDim:settings.wallpaperDim,smartTint:settings.smartTint});
  };
  const opaque=systemOpaque || settings.reduceTransparency;
  const refraction=settings.refractionEnabled && !opaque;
  const update=(patch:Partial<GlassSettings>)=>onChange({...settings,...patch});
  const setSurface=(patch:Partial<GlassSurfaceSettings>)=>update({surface:normalizeGlassSurface({...surface,...patch})});
  const choose=(preset:GlassPreset)=>{
    const {blurPx,opacity,refraction:strength,edgeGlow}=GLASS_PRESETS[preset];
    update({preset,blurPx,opacity,refraction:strength,edgeGlow,surface:{...finishes[preset]}});
  };
  const surfaceField=(key:keyof Omit<GlassSurfaceSettings,"map">,help=false)=>{
    const field=GLASS_SURFACE_CONTROLS.find(item=>item.key===key)!;
    const isRim=!["borderRadius","backgroundOpacity","saturation"].includes(key);
    const inactive=key!=="borderRadius" && (opaque || (isRim && (!refraction || (key!=="borderWidth" && surface.borderWidth===0))));
    return <ParameterField key={key} field={field} value={surface[key]} onChange={n=>setSurface({[key]:n})} disabled={inactive} help={help}/>;
  };
  const opticalField=(key:keyof typeof optics,help=false)=><ParameterField key={key} field={optics[key]}
    value={settings[key]} onChange={n=>update({[key]:n})} help={help} disabled={opaque && key==="blurPx"}/>;
  const same=(reference:Readonly<GlassSurfaceSettings>)=>
    Object.keys(reference).every(key=>reference[key as keyof GlassSurfaceSettings]===surface[key as keyof GlassSurfaceSettings]);
  const changed=!same(finishes[settings.preset]) || settings.blurPx!==GLASS_PRESETS[settings.preset].blurPx ||
    settings.edgeGlow!==GLASS_PRESETS[settings.preset].edgeGlow;

  return <section className="glass-parameters lens-editor" aria-label="液态玻璃参数">
    <div className="lens-preview" data-scene={warm?"ember":"nebula"} aria-label="玻璃实时预览">
      <LiquidGlassSurface variant="bar" className="cws-studio__preview-glass" settings={settings}>
        <span className="lens-icon"><Layers3 size={23} strokeWidth={1.6}/></span>
        <div>
          <b>{opaque?"降低透明度":presetNames[settings.preset]+(changed?" · 自定义":"")}</b>
          <small>{opaque?"实色面板":"底色 "+Math.round(surface.backgroundOpacity*100)+"%　模糊 "+settings.blurPx+" px"}</small>
        </div>
      </LiquidGlassSurface>
      <button type="button" aria-label="切换预览背景" onClick={()=>setWarm(!warm)}><RefreshCw size={14} aria-hidden="true"/>换背景</button>
    </div>
    <div className="lens-scroll">
    <div className="lens-presets" role="group" aria-label="玻璃层次">
      {(Object.keys(presetNames) as GlassPreset[]).map(key=><button key={key} type="button" aria-pressed={key===settings.preset}
          onClick={()=>choose(key)} disabled={opaque}>{presetNames[key]}</button>)}
      <button type="button" className="lens-reset" title="恢复默认玻璃材质" onClick={reset} disabled={systemOpaque}><RotateCcw size={14}/>恢复默认</button>
    </div>
    <div className="lens-flags">
      <label className="cws-check"><SquishSwitch checked={settings.refractionEnabled}
        onChange={e=>update({refractionEnabled:e.currentTarget.checked})}/>边缘折射</label>
      <label className="cws-check"><SquishSwitch checked={settings.reduceTransparency}
        onChange={e=>update({reduceTransparency:e.currentTarget.checked})}/>降低透明度</label>
    </div>
    {opaque && <p className="lens-status" role="status">{systemOpaque?"系统已启用降低透明度。关闭系统选项可恢复玻璃效果。":"已使用实色面板。关闭「降低透明度」即可调节透光与折射。"}</p>}
    {!opaque && (!refraction || !surface.borderWidth) && <p className="lens-status" role="status">
      {!refraction?"启用边缘折射后，可调节弧边宽度和色散。":"增大折射边缘宽度可恢复弧边效果。"}
    </p>}
    <div className="glass-parameters__grid">
      {surfaceField("backgroundOpacity")}{opticalField("blurPx")}
      {surfaceField("borderRadius")}{opticalField("edgeGlow")}
      {surfaceField("saturation")}{surfaceField("distortionScale")}
      {surfaceField("borderWidth")}{surfaceField("blur")}
    </div>
    <button type="button" className="glass-parameters__advanced-trigger cws-btn" aria-expanded={advanced} aria-controls={advancedId} onClick={()=>setAdvanced(!advanced)}>
      高级参数 · 位移、色散与壁纸联动 <ChevronDown size={15} aria-hidden="true"/>
    </button>
    {advanced && <div id={advancedId} className="lens-details">
      <div className="glass-parameters__presets">
        <button type="button" className="cws-btn" aria-pressed={same(CLEAR_GLASS_SURFACE)} onClick={()=>setSurface(CLEAR_GLASS_SURFACE)}>清透预设</button>
        <button type="button" className="cws-btn" aria-pressed={same(OFFICIAL_GLASS_SURFACE)} onClick={()=>setSurface(OFFICIAL_GLASS_SURFACE)}>载入原始预设</button>
        <button type="button" className="cws-btn" onClick={()=>setSurface(surface.map==="official"?OFFICIAL_GLASS_SURFACE:finishes[settings.preset])}>恢复当前预设</button>
      </div>
      <div className="glass-parameters__grid">
        {GLASS_SURFACE_CONTROLS.filter(field=>field.group==="advanced").map(field=>surfaceField(field.key,true))}
        {opticalField("wallpaperDim",true)}{opticalField("smartTint",true)}
      </div>
      <a href="https://reactbits.dev/components/glass-surface" target="_blank" rel="noopener noreferrer">玻璃参数参考 ↗</a>
    </div>}
    </div>
  </section>;
}
