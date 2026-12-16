import { sequence } from "./star-renderer";

const clamp=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v));
function smooth(x) {
  const t=clamp(x);
  return t*t*(3-2*t);
}

// 读取真实中文行盒，解码过程中不改变标题和段落的可访问文本。
export function playTitle(pitch) {
  const title=pitch.querySelector('h1');
  const subtitle=pitch.querySelector('p');
  const canvas=pitch.querySelector('canvas');
  const ctx=canvas.getContext('2d');
  const print=document.createElement('canvas');
  const paint=print.getContext('2d',{willReadFrequently:true});
  const glyphs='01+*:=#%$X7TZH@/';
  const noMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let particles=[], copy=[], settings, invalid=true;

  function invalidate(){
    invalid=true;
  }
  const layout=new ResizeObserver(invalidate);
  for(const node of [title,subtitle,pitch]) layout.observe(node);
  document.fonts.ready.then(invalidate);

  function measureLetters(el,origin){
    const range=document.createRange();
    const result=[];
    for(const node of el.childNodes) {
      if(node.nodeType!==Node.TEXT_NODE) continue;
      for(let i=0;i<node.length;i++){
        range.setStart(node,i);
        range.setEnd(node,i+1);
        const rect=range.getBoundingClientRect();
        if(rect.width>0 && node.data[i]!==' ') result.push({
          char:node.data[i],
          x:rect.left-origin.left+rect.width/2,
          y:rect.top-origin.top+rect.height/2,
          height:rect.height
        });
      }
    }
    return result;
  }

  function sample(seed){
    const random=sequence(seed);
    const font=getComputedStyle(title);
    const em=parseFloat(font.fontSize);
    const hint=getComputedStyle(subtitle);
    const origin=pitch.getBoundingClientRect();
    const width=Math.ceil(origin.width);
    const height=Math.ceil(title.getBoundingClientRect().height);
    const margin=Math.round(em*.91);
    const scale=Math.min(3,Math.max(2,devicePixelRatio));
    const w=width+margin*2;
    const h=Math.ceil(origin.height+2*margin);
    canvas.width=Math.ceil(w*scale);
    canvas.height=Math.ceil(h*scale);
    Object.assign(canvas.style,{left:-margin+'px',top:-margin+'px',width:w+'px',height:h+'px'});
    ctx.setTransform(scale,0,0,scale,margin*scale,margin*scale);
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    print.width=Math.ceil(width*scale);
    print.height=Math.ceil(height*scale);
    paint.setTransform(scale,0,0,scale,0,0);
    paint.font='700 '+em+'px '+font.fontFamily;
    paint.textAlign='center';
    paint.textBaseline='middle';
    const gradient=paint.createLinearGradient(0,0,width,height);
    gradient.addColorStop(0,'#ffcb78');
    gradient.addColorStop(.27,'#fff3d9');
    gradient.addColorStop(.52,'#edf9ff');
    gradient.addColorStop(.82,'#b1e2ff');
    gradient.addColorStop(1,'#78beff');
    paint.fillStyle=gradient;
    const letters=measureLetters(title,origin);
    for(const letter of letters) paint.fillText(letter.char,letter.x,letter.y+em*.028);
    const bitmap=paint.getImageData(0,0,print.width,print.height).data;
    particles=[];
    const step=Math.max(1.84,em*.045);
    const palette=['#ffa34d','#ffc582','#ffe6bd','#fff1dd','#fff6ee','#eff9ff','#e6f6ff','#d8f5ff','#b4edff','#87d9ff','#77b9ff'];
    for(let y=step*.57;y<height;y+=step*1.18){
      for(let x=step*.48;x<width;x+=step){
        const offset=(Math.floor(y*scale)*print.width+Math.floor(x*scale))*4;
        if(bitmap[offset+3]<86) continue;
        const flow=clamp((x/width)*.68+(y/height)*.32);
        const angle=random()*2*Math.PI;
        const dist=2+random()*14;
        const tone=clamp(Math.floor(flow*11+random()*2-.9),0,palette.length-1);
        particles.push({
          x,y,dx:Math.cos(angle)*dist,dy:Math.sin(angle)*dist*.84,
          char:glyphs[Math.floor(random()*glyphs.length)],code:Math.floor(random()*glyphs.length),
          tone:palette[tone],delay:flow*.30+random()*.11,
          duration:.21+random()*.14,strength:.57+random()*.43
        });
      }
    }
    copy=measureLetters(subtitle,origin).map((letter,i)=>({...letter,code:i+Math.floor(random()*7)}));
    settings={em,step,width,height,margin,scale,fullHeight:h,subtitleFont:hint.fontSize+' '+hint.fontFamily,hintSize:parseFloat(hint.fontSize)};
    invalid=false;
  }

  function drawCopy(t){
    const {hintSize,subtitleFont}=settings;
    for(const [i,letter] of copy.entries()){
      const age=t-.48-(i/Math.max(1,copy.length))*.16;
      if(age<0) continue;
      const decode=age<.14;
      ctx.globalAlpha=decode?clamp(age*13,.12,.88):1;
      ctx.fillStyle=decode?(i%3?'#8edafa':'#ffd58a'):'#b8c8dd';
      ctx.font=decode?hintSize+'px Consolas,monospace':subtitleFont;
      const value=decode?glyphs[(letter.code+Math.floor((age+.5)*18))%glyphs.length]:letter.char;
      ctx.fillText(value,letter.x,letter.y+hintSize*.025);
    }
  }
  function paintFrame(time){
    if (invalid) sample(317);
    if (!settings || !particles.length) return;
    canvas.hidden=false;
    pitch.classList.add('ascii-active','ascii-decoding');
    const {em,step,width,height,margin,fullHeight}=settings;
    ctx.clearRect(-margin,-margin,width+margin*2,fullHeight);
    const clarity=em<56?.87:.65;
    const found=smooth((time-.28)/.46);
    // 浅色底笔画保证细横、逗号和偏旁在高密度字符中仍可辨认。
    ctx.globalAlpha=.075+(clarity-.075)*found;
    ctx.drawImage(print,0,0,width,height);
    ctx.font='bold '+(step*1.51)+'px Consolas,monospace';
    for(const point of particles){
      const age=time-point.delay;
      const progress=clamp(age/point.duration);
      const drift=(1-progress)**3;
      const spiral=1.06*drift;
      const x=point.x+drift*(Math.cos(spiral)*point.dx-Math.sin(spiral)*point.dy);
      const y=point.y+drift*(Math.sin(spiral)*point.dx+Math.cos(spiral)*point.dy);
      const fade=point.strength*(.13+.87*smooth((age+.05)/.18));
      ctx.globalAlpha=fade;
      ctx.fillStyle=point.tone;
      ctx.fillText(progress<.84?glyphs[(point.code+Math.floor(time*13))%glyphs.length]:point.char,x,y);
    }
    drawCopy(time);
    ctx.globalAlpha=1;
  }
  const started=performance.now();
  let frame;
  function finish(){
    cancelAnimationFrame(frame);
    layout.disconnect();
    canvas.hidden=true;
    pitch.classList.remove('ascii-active','ascii-decoding');
  }
  function tick(now){
    const time=(now-started)/1000;
    if(noMotion.matches || time>=.78 || (innerHeight<=430&&innerWidth>innerHeight)) return finish();
    paintFrame(Math.max(0,time));
    frame=requestAnimationFrame(tick);
  }
  if(ctx && paint && pitch.offsetWidth) tick(started);
  return finish;
}
