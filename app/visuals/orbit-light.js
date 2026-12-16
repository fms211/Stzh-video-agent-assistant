import { sequence } from "./star-renderer";

// 获取原背景环的屏幕投影。以 DOM 中正在渲染的半径和旋转矩阵为准，原有环继续负责底色与呼吸。
function readOrbit(ring) {
  const mount=ring.parentElement;
  const matrix=new DOMMatrixReadOnly(getComputedStyle(mount).transform);
  const rect=mount.getBoundingClientRect();
  const radius=(mount.offsetWidth-parseFloat(getComputedStyle(ring).borderTopWidth))/2;
  return {
    cx:rect.left+rect.width/2, cy:rect.top+rect.height/2,
    ax:matrix.a*radius, ay:matrix.b*radius, bx:matrix.c*radius, by:matrix.d*radius
  };
}
function orbitPoint(orbit,a) {
  const cos=Math.cos(a), sin=Math.sin(a);
  return {
    x:orbit.cx+orbit.ax*cos+orbit.bx*sin,
    y:orbit.cy+orbit.ay*cos+orbit.by*sin
  };
}
function closestPoint(orbit,x,y) {
  let angle=0,distance=Infinity;
  function test(a){
    const point=orbitPoint(orbit,a);
    const d=(point.x-x)**2+(point.y-y)**2;
    if(d<distance){distance=d;angle=a;}
  }
  const step=Math.PI/22;
  for(let i=0;i<44;i++) test(i*step);
  for(let d=step*.5;d>.0006;d*=.5){
    const center=angle;
    test(center-d);
    test(center+d);
  }
  return {angle,distance:Math.sqrt(distance)};
}
export function createOrbitLight(plane, signal) {
  const canvas=document.createElement('canvas');
  canvas.className='studio-orbit-light';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d',{alpha:true});
  const pointer={x:0,y:0,mouse:false};
  let seed = 0;
  let specks = [];
  let phases = [];
  function resetLight(nextSeed) {
    seed = nextSeed;
    const random = sequence(seed);
    phases = [random() * Math.PI * 2, random() * Math.PI * 2];
    specks = Array.from({ length: 210 }, () => ({
      phase: random() * Math.PI * 2,
      speed: .025 + random() * .065,
      spread: (random() - .5) * .075,
      size: random() * 1.3 + .56,
    }));
    current = -1;
    for (const item of accents) item.strength = 0;
  }
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let previous=0,current=-1;
  const accents=Array.from({length:5},()=>({angle:0,strength:0}));
  document.addEventListener('pointermove',event=>{
    pointer.mouse=event.pointerType==='mouse' && event.target instanceof Element && !!event.target.closest('.cws-conversation');
    pointer.x=event.clientX;
    pointer.y=event.clientY;
  },{passive:true,signal});
  document.addEventListener('pointerleave',()=>pointer.mouse=false,{signal});
  window.addEventListener('blur',()=>pointer.mouse=false,{signal});
  function hide(){
    flight?.remove();
    if(canvas.hidden) return;
    canvas.hidden=true;
    current=-1;
    for(const item of accents) item.strength=0;
  }
  function flare(point,radius,color,alpha) {
    if(radius<=0||alpha<.002) return;
    const g=ctx.createRadialGradient(point.x,point.y,0,point.x,point.y,radius);
    g.addColorStop(0,color);
    g.addColorStop(.28,'color-mix(in srgb,'+color+' 33%,transparent)');
    g.addColorStop(1,'transparent');
    ctx.globalAlpha=Math.min(1,alpha);
    ctx.fillStyle=g;
    ctx.fillRect(point.x-radius,point.y-radius,radius*2,radius*2);
  }
  function sweep(orbit,center,extent,alpha,color,radius,width){
    if(alpha<.004) return;
    const head=orbitPoint(orbit,center);
    // 一束光分成两侧逐渐衰减的短弧，椭圆在大倾角下仍贴合原轨道。
    for(const dir of [-1,1]){
      let from=head;
      for(let i=1;i<=22;i++){
        const amount=1-(i-1)/22;
        const point=orbitPoint(orbit,center+dir*extent*i/22);
        ctx.strokeStyle=color;
        ctx.globalAlpha=Math.min(1,alpha*amount*amount);
        ctx.lineWidth=width*(.35+.62*amount);
        ctx.beginPath();
        ctx.moveTo(from.x,from.y);
        ctx.lineTo(point.x,point.y);
        ctx.stroke();
        from=point;
      }
    }
    flare(head,radius,color,alpha*.47);
    flare(head,radius*.29,color,alpha*.92);
    flare(head,4.6,'#fff2d0',alpha);
  }
  let lastPhase = "", previousTurn = "", phaseAt = 0, flashAt = -10000;
  // 一次发送和回复各产生一条短光迹。坐标跟随页面的实际按钮、轨道和最新回复。
  let flight;
  function fly(from,to,hue,soft) {
    flight?.remove();
    if (soft || !from || !to || Math.hypot(to.x-from.x,to.y-from.y)<15) return;
    const light=document.createElement("span");
    light.className="orbit-flight";
    light.setAttribute("aria-hidden","true");
    light.style.color=hue;
    const frame=plane.getBoundingClientRect();
    const point=(x,y,scale)=>"translate3d("+(x-frame.left)+"px,"+(y-frame.top)+"px,0) scale("+scale+")";
    const dx=to.x-from.x,dy=to.y-from.y;
    const bend=Math.min(36,Math.hypot(dx,dy)*.16);
    plane.append(light);
    flight=light;
    const path=Array.from({length:17},(_,i)=>{
      const t=i/16, curve=Math.sin(Math.PI*t);
      return {offset:t,opacity:Math.min(1,curve*3),
        transform:point(from.x+dx*t-bend*curve,from.y+dy*t-bend*.34*curve,.55+curve*.62)};
    });
    const motion=light.animate(path,{duration:510,easing:"cubic-bezier(.27,.08,.3,1)"});
    motion.onfinish=motion.oncancel=()=>light.remove();
  }
  let transfer="";
  let settle=false;

  let lastProgress = 0;
  const tap = {x:0,y:0,time:-10000};
  const anchor = {x:0,y:0};
  document.addEventListener("pointerdown",event=>{
    if (!(event.target instanceof Element) || !event.target.closest(".cws-conversation") ||
        event.target.closest("dialog,.creative-select__popover")) return;
    tap.x=event.clientX;
    tap.y=event.clientY;
    tap.time=performance.now();
  },{signal,passive:true});

  function render(surface,card,t,staticMode,profile,scene) {
    if (staticMode || media.matches || !profile.count || !profile.brightness ||
        document.hidden || !surface.isConnected) return hide();
    const now=performance.now();
    const dt=Math.min(.08,(now-previous)*.001);
    const dialog=surface.querySelector(".coze-dialogue");
    const state=dialog?.dataset.lightState || "idle";
    const turn=dialog?.dataset.lightEvent || "";
    const progress=Number(dialog?.dataset.lightProgress || 0);
    const isReply=scene==="reply";
    const pointerLive=pointer.mouse && profile.track && profile.feedback!=="off";
    const compact=innerWidth<720;
    const soft=profile.feedback==="soft";
    const events=profile.feedback!=="off";
    if (state!==lastPhase || turn!==previousTurn){
      settle=!!turn && turn===previousTurn && ["sending","queued","running","paused","interrupted"].includes(lastPhase);
      transfer=state==="sending" || (state==="completed" && settle) ? state : "";
      lastPhase=state;
      previousTurn=turn;
      phaseAt=now;
      lastProgress=progress;
      flashAt=-10000;
      if (state==="sending"){
        const origin=surface.closest(".cws-center")?.querySelector(".chat-input-send-btn")?.getBoundingClientRect();
        anchor.x=origin?origin.left+origin.width/2:card.right-40;
        anchor.y=origin?origin.top+origin.height/2:card.bottom+60;
      }
    }
    if(lastProgress!==progress){
      lastProgress=progress;
      if(state==="running")flashAt=now;
    }
    const age=(now-phaseAt)/1000;
    const sparkAge=(now-tap.time)/1000;
    const brief=events && (age<1.4 || sparkAge<.65);
    const frameRate=pointerLive||brief ? (compact?32:55) : (compact?18:28);
    if(dt<1/frameRate)return;
    previous=now;
    if (!canvas.isConnected) plane.append(canvas);
    const group=plane.querySelector(".orbit-rings");
    const nextSeed=Number(group?.dataset.lightSeed);
    if(!group || !nextSeed)return hide();
    if(seed!==nextSeed)resetLight(nextSeed);
    const orbits=Array.from(group.querySelectorAll(".orbit-ring-inner"),readOrbit);
    const base=Number(getComputedStyle(plane).getPropertyValue("--orbit-opacity"));
    const visibility=base*profile.brightness/85;
    if (!orbits.length || !visibility) return hide();
    const ratio=Math.min(devicePixelRatio,1.5,1750/Math.max(innerWidth,innerHeight));
    const span=Math.max(...orbits.map(o=>Math.max(Math.hypot(o.ax,o.bx),Math.hypot(o.ay,o.by))));
    const side=Math.ceil((span*2+192)/80)*80;
    const pixels=Math.round(side*ratio);
    const x0=orbits[0].cx-side/2, y0=orbits[0].cy-side/2;
    if(canvas.width!==pixels || canvas.height!==pixels){
      canvas.width=canvas.height=pixels;
      canvas.style.width=canvas.style.height=side+"px";
    }
    canvas.hidden=false;
    const origin=plane.getBoundingClientRect();
    canvas.style.transform="translate("+(x0-origin.left)+"px,"+(y0-origin.top)+"px)";
    canvas.style.opacity=String(Math.min(1,visibility*1.8)*(isReply?.88:1));
    if(canvas.dataset.phase!==state)canvas.dataset.phase=state;
    ctx.setTransform(ratio,0,0,ratio,-x0*ratio,-y0*ratio);
    ctx.clearRect(x0,y0,side,side);
    ctx.globalCompositeOperation="lighter";
    ctx.lineCap="round";
    const style=getComputedStyle(plane);
    const warm=style.getPropertyValue("--glow-warm").trim()||"#ffbe65";
    const blue=style.getPropertyValue("--glow-cool").trim()||"#699aff";
    const violet=style.getPropertyValue("--glow-aurora").trim()||"#b49af6";
    const themes={theme:[warm,blue,violet],dusk:["#ffc472","#ff8055","#fff0c9"],
      tide:["#91ebff","#558dff","#76ebcb"],iris:["#d9b5ff","#9675ff","#ff99c3"]};
    const colors=themes[profile.palette]||themes.theme;
    const strength=profile.light/100*(soft?.6:1);
    const blocked=!!document.querySelector("dialog[open],.creative-select__popover,.cws-side-scrim,.nav-notif-panel");
    if(transfer && age<.48 && !blocked && events) {
      if(transfer==="sending"){
        const entry=closestPoint(orbits[0],anchor.x,anchor.y);
        fly(anchor,orbitPoint(orbits[0],entry.angle),warm,soft);
      }else{
        const reply=dialog.querySelector(".is-current-turn .msg-agent")?.getBoundingClientRect();
        const view=dialog.querySelector(".chat-viewport")?.getBoundingClientRect();
        if(reply && view && reply.top>=view.top-8 && reply.top+12<view.bottom){
          const end={x:reply.left+6,y:reply.top+13};
          const contact=closestPoint(orbits[0],end.x,end.y);
          fly(orbitPoint(orbits[0],contact.angle-.62),end,"#91efda",soft);
        }
      }
    }
    transfer="";
    const touch=events && profile.track && sparkAge<.68;
    const running=(pointerLive||touch) && !blocked;
    const mouseX=touch?tap.x:pointer.x,mouseY=touch?tap.y:pointer.y;
    const nearest=running?orbits.map(o=>closestPoint(o,mouseX,mouseY)):[];
    let best=0;
    for(let i=1;i<nearest.length;i++)if(nearest[i].distance<nearest[best].distance)best=i;
    if(current<0 || current>=orbits.length || (running && nearest[best].distance+5<nearest[current].distance)) current=best;
    const tracking=running && nearest[best]?.distance<profile.spread ? String(current+1) : "0";
    if(canvas.dataset.tracking!==tracking)canvas.dataset.tracking=tracking;
    const progressFlash=Math.max(0,1-(now-flashAt)/780);
    const isPaused=events && ["paused","interrupted"].includes(state);
    const success=events && state==="completed";
    const failure=events && (state==="failed"||state==="cancelled");
    const phaseColor=state==="running"?"#88d7ff":isPaused?"#ffc47d":success?"#8fe5cc":failure?"#ff9989":warm;
    const width=2.15*profile.weight/100;
    const radius=47*Math.sqrt(strength);
    for(let i=0;i<orbits.length;i++){
      const o=orbits[i],accent=accents[i],hue=colors[i%3];
      let target=0;
      if(running){
        const proximity=Math.max(0,1-nearest[i].distance/profile.spread);
        target=proximity*strength*(i===current?1.48:.52)*(touch?1+Math.sin(Math.PI*sparkAge/.68)*.52:1);
        if(target>.01){
          const delta=nearest[i].angle-accent.angle;
          accent.angle+=Math.atan2(Math.sin(delta),Math.cos(delta))*(accent.strength<.015?1:1-Math.exp(-dt*14));
        }
      }
      accent.strength+=(target-accent.strength)*(1-Math.exp(-dt*(target>accent.strength?13:6)));
      const angle=phases[i%2]+i*1.7;
      if(!isPaused && i<2 && profile.speed>0){
        sweep(o,angle+t*(i?-.19:.15),.66,(isReply?.24:.38)*strength,hue,radius*.7,1.35);
      }
      if(events && !blocked){
        if(state==="sending" && age<1.2){
          const point=closestPoint(o,anchor.x,anchor.y);
          const x=Math.max(0,Math.min(1,(age-.28)/.67));
          sweep(o,point.angle+x*.8,.78,(1-x*.62)*strength/(1+i*.35),warm,radius,width);
        }else if(state==="queued" && i===0){
          const pulse=.5+.44*Math.sin(3*t);
          sweep(o,angle,.28,pulse*strength,phaseColor,radius*.9,width);
        }else if(state==="running" && i<3){
          const direction=i%2===0?1:-1;
          const pace=.59+i*.17;
          const power=(.98+progressFlash*.57)/(1+.25*i);
          sweep(o,angle+t*pace*direction,1.02,power*strength,i===1?colors[0]:phaseColor,radius*.94,width*1.12);
          if(i===0)sweep(o,angle+t*pace+Math.PI,.45,.39*strength,phaseColor,radius*.6,width);
        }else if(isPaused && i===0){
          for(const offset of [-.06,.06])sweep(o,angle+offset,.022,.83*strength,phaseColor,19,width);
        }else if((success || failure) && settle && age<1.65){
          const k=Math.max(0,age-i*.07);
          const peak=Math.max(0,1-k/1.46)**1.6;
          const a=success?angle+k*1.1:angle-k*.26;
          sweep(o,a,success?1.14:.43,peak*1.46*strength,phaseColor,radius,width);
        }
      }
      sweep(o,accent.angle,.45+profile.spread/177,accent.strength,hue,radius,width);
      sweep(o,accent.angle+.07,.47,accent.strength*.65,"#f2f8ff",radius*.49,width*.56);
    }
    for(let i=0;i<specks.length;i++){
      const item=specks[i],index=i%orbits.length;
      const o=orbits[index],a=item.phase+t*item.speed;
      const point=orbitPoint(o,a);
      const bright=accents[index].strength*Math.max(0,Math.cos(a-accents[index].angle))**13;
      const k=1+item.spread;
      ctx.globalAlpha=Math.min(1,(isReply?.14:.22)+bright*.56);
      ctx.fillStyle=colors[index%3];
      ctx.fillRect(o.cx+(point.x-o.cx)*k,o.cy+(point.y-o.cy)*k,item.size,item.size);
    }
    // 只压低文字正下方的辉光。阅读时两侧轨道仍可跟随指针。
    ctx.globalCompositeOperation="destination-out";
    ctx.globalAlpha=1;
    ctx.save();
    ctx.translate(card.left+card.width/2,card.top+card.height*(isReply?.5:.42));
    ctx.scale(Math.min(1,card.width/490),isReply?Math.max(.5,card.height/370):.55);
    const mask=ctx.createRadialGradient(0,0,35,0,0,224);
    mask.addColorStop(0,isReply?"#000b":"#000");
    mask.addColorStop(.52,isReply?"#0008":"#000e");
    mask.addColorStop(1,"transparent");
    ctx.fillStyle=mask;
    ctx.fillRect(-230,-230,460,460);
    ctx.restore();
  }
  signal.addEventListener('abort',()=>{canvas.remove();flight?.remove();},{once:true});
  return {render,hide};
}
