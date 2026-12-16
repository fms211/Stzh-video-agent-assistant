"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Dices, Orbit, Pause, Play, RotateCcw, Sparkles, SunMedium } from "lucide-react";
import { useVisualSettings } from "@/app/visuals/StarSurface";
import { defaults, limits, nextOrbitSeed, orbitGeometry, orbitTilt, palettes, starStyles, type LightProfile } from "@/app/visuals/light-profile";
import { createCanvasRenderer, createRenderer } from "@/app/visuals/star-renderer";
import { ParameterRange } from "./ParameterRange";
import SquishSwitch from "@/app/components/SquishSwitch";

type RangeKey=keyof typeof limits;
const descriptions = [
  "点阵字符聚成球面，沿经纬线缓慢转动。",
  "暖色吸积盘围绕暗核向内卷动。",
  "半透明波纹在蓝色表面起伏。",
  "星尘和字符绕过明暗交界，汇入星核。",
];

function LiveCore({profile,stopped}:{profile:LightProfile;stopped:boolean}) {
  const host=useRef<HTMLDivElement>(null);
  const live=useRef(profile);
  const time=useRef(2.1);
  const paint=useRef<(()=>void)|null>(null);
  const playing=useRef(!stopped);
  const rings=useMemo(()=>orbitGeometry(profile.seed).slice(0,profile.count),[profile.seed,profile.count]);
  useLayoutEffect(()=>{
    live.current=profile;
    playing.current=!stopped;
    paint.current?.();
  },[profile,stopped]);
  useEffect(()=>{
    const box=host.current;
    if(!box)return;
    let canvas=document.createElement("canvas");
    let renderer:ReturnType<typeof createRenderer>;
    try{renderer=createRenderer(canvas);}
    catch{canvas=document.createElement("canvas");renderer=createCanvasRenderer(canvas);}
    box.prepend(canvas);
    window.dispatchEvent(new CustomEvent("tszh:light-preview",{detail:true}));
    let frame=0,last=0,px=0,py=0;
    const draw=()=>{
      const p=live.current;
      renderer.paint({
        diameter:114,theme:p.variant,quality:1,density:p.density/100,glow:p.glow/100,
        seed:317,clock:time.current,x:px,y:py,energy:0,burst:0,gather:1,shape:0,fill:0,compact:0,glyphs:.46,foregroundRings:true,
      });
    };
    const tick=(now:number)=>{
      frame=0;
      if (!playing.current) return;
      if(now-last>32 && !document.hidden){
        if(last)time.current+=Math.min(.06,(now-last)/1000)*live.current.rotation/100;
        last=now;draw();
      }
      frame=requestAnimationFrame(tick);
    };
    const move=(e:PointerEvent)=>{
      if(!playing.current || !live.current.track)return;
      const rect=box.getBoundingClientRect();
      px=(e.clientX-rect.x)/rect.width-.5;py=.5-(e.clientY-rect.y)/rect.height;
    };
    const leave=()=>{px=0;py=0;};
    box.addEventListener("pointermove",move);
    box.addEventListener("pointerleave",leave);
    paint.current=()=>{
      if (!playing.current) { px=0;py=0; }
      draw();
      if(!frame && playing.current)frame=requestAnimationFrame(tick);
    };
    paint.current();
    return ()=>{
      paint.current=null;
      window.dispatchEvent(new CustomEvent("tszh:light-preview",{detail:false}));
      box.removeEventListener("pointermove",move);
      box.removeEventListener("pointerleave",leave);
      cancelAnimationFrame(frame);renderer.dispose();canvas.remove();
    };
  },[]);
  return <div className="agent-preview" ref={host} aria-hidden="true">
    {rings.map((ring,i)=>{
      const tint=palettes[profile.palette].colors[i%3];
      return <span key={i} className="agent-preview-ring" style={{
        width:ring.size*.61*profile.size/100+"px",color:tint,
        transform:"translate(-50%,-50%) rotateX("+orbitTilt(ring.rx,profile.tilt)+"deg) rotateY("+ring.ry+"deg)",
        opacity:profile.brightness/130,borderWidth:Math.max(.6,ring.borderW*profile.weight/210),
      }}>
        {!stopped && profile.speed>0 && <i style={{animationDuration:(5.4+i*.97)*100/profile.speed+"s",animationDelay:(-i*1.25)+"s",opacity:Math.min(1,profile.light/100)}}/>}
      </span>;
    })}
  </div>;
}

export function CozeGlowSettingsPanel({onEnable}:{onEnable:()=>void}) {
  const {profile,update,reduced,particles,paused}=useVisualSettings();
  const [previewPaused,setPreviewPaused]=useState(false);
  const [storageError,setStorageError]=useState(false);
  const change=(patch:Partial<LightProfile>)=>setStorageError(!update(patch));
  const range=(name:RangeKey,label:string,unit="%",disabled=false)=>{
    const [min,max,step]=limits[name];
    return <ParameterRange key={name} label={label} min={min} max={max} step={step} value={profile[name]} unit={unit}
      disabled={disabled} onChange={value=>change({[name]:value})}/>;
  };
  const off=profile.count===0;
  return <section className="light-studio" aria-label="生态智能体与星环设置">
    <header className="light-studio-head">
      <div><h3>智能体与星环</h3><p>调整会即时预览，偏好保存在此浏览器。</p></div>
      <button type="button" className="cws-btn" onClick={()=>change({...defaults,seed:nextOrbitSeed()})}><RotateCcw size={14}/>恢复默认</button>
    </header>
    {storageError && <p role="alert">浏览器无法保存，当前标签页仍可预览。</p>}
    {!particles && <div className="light-muted">工作区的粒子效果已关闭。<button className="cws-btn" onClick={onEnable}>启用粒子效果</button></div>}
    <div className="light-showcase">
      <LiveCore profile={profile} stopped={reduced||previewPaused||paused}/>
      <div className="light-caption"><b>{starStyles[profile.variant]}</b><span>{descriptions[profile.variant]}</span></div>
      {!reduced && !paused && <button type="button" className="preview-pause" aria-pressed={previewPaused} aria-label={previewPaused?"播放预览":"暂停预览"} onClick={()=>setPreviewPaused(v=>!v)}>
        {previewPaused?<Play size={16}/>:<Pause size={16}/>}
      </button>}
    </div>
    <div className="light-section-heading"><h4><Sparkles size={16}/>生态智能体</h4></div>
    <div role="group" className="agent-choices" aria-label="切换智能体形态">
      {starStyles.map((name,i)=><button type="button" aria-pressed={profile.variant===i} key={name} onClick={()=>change({variant:i})}>
        <i className={"agent-glyph shape-"+i} aria-hidden="true"/><span>{name}</span>
        {profile.variant===i&&<Check size={14} aria-hidden="true"/>}
      </button>)}
    </div>
    <div className="light-section-heading"><h4><Orbit size={17}/>背景星环</h4>
      <button type="button" className="mix-orbits" disabled={off} onClick={()=>change({seed:nextOrbitSeed()})}><Dices size={15}/>换一组</button>
    </div>
    <div role="group" aria-label="星环数量" className="light-options">
      {([5,2,1,0] as const).map((count,i)=><button key={count} type="button" aria-pressed={count===profile.count} onClick={()=>change({count})}>{["原生五环","外侧双环","单环","隐藏"][i]}</button>)}
    </div>
    <div className="light-row"><span>光色</span><div role="group" className="palette-choices" aria-label="星环光色">
      {(Object.keys(palettes) as Array<keyof typeof palettes>).map(k=><button type="button" key={k} title={palettes[k].name} aria-label={palettes[k].name} aria-pressed={profile.palette===k} onClick={()=>change({palette:k})}>
        <i style={{background:"linear-gradient(125deg,"+palettes[k].colors.join(",")+")"}}/>{profile.palette===k&&<Check size={13}/>}
      </button>)}
    </div><span className="chosen-tone">{palettes[profile.palette].name}</span></div>
    <div className="light-flags">
      <label className="cws-check"><SquishSwitch checked={profile.randomize} onChange={e=>change({randomize:e.target.checked})}/>新对话随机</label>
      <label className="cws-check"><SquishSwitch checked={profile.track} onChange={e=>change({track:e.target.checked})}/>指针追光</label>
    </div>
    {!profile.randomize && <p className="light-note">当前轨道形状已固定。点击「换一组」可手动重排。</p>}
    <div className="light-ranges">
      {range("brightness","星环亮度","%",off)}{range("speed","流光速度","%",off)}
      {range("size","星环大小","%",off)}{range("tilt","倾角偏移","°",off)}
      {range("weight","环线粗细","%",off)}{range("spread","追光距离"," px",off||!profile.track)}
    </div>
    <div className="light-section-heading"><h4><SunMedium size={16}/>星体与互动</h4></div>
    <div className="light-ranges">{range("density","粒子密度")}{range("glow","星体亮度")}{range("rotation","星体转速")}{range("light","扫光强度","%",off)}</div>
    <div className="light-row light-motion"><span>操作反馈</span>
      <div className="light-options" role="group" aria-label="操作光效强度">{(["full","soft","off"] as const).map((v,i)=>
       <button type="button" key={v} aria-pressed={profile.feedback===v} onClick={()=>change({feedback:v})}>{["标准","柔和","关闭"][i]}</button>)}</div>
    </div>
    <p className="light-note">{reduced?"已启用减少动画，当前以静态标记显示状态。":"点击、任务推进和收到回复时，光会随操作和状态变化。"}</p>
  </section>;
}
