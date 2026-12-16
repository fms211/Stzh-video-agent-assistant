// 坐标以光核半径为单位。场景由同一台正交相机下的光场、点云和字符组成。
export const fullscreenVertex = `#version 300 es
void main() {
  vec2 uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`;

const sceneUniforms = `
precision highp float;
uniform vec2 size;
uniform vec2 mouse;
uniform float clock;
uniform float seed;
uniform float glow;
uniform float energy;
uniform float burst;
uniform float gather;
uniform float compact;
uniform float radius;
uniform bool foregroundRings;
uniform float fill;
uniform int theme;
uniform int shape;

const float TAU = 6.2831853;
mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
float sq(float v) { return v*v; }
float hash(vec2 p) {
  vec3 a = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  a += dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x), f.y);
}
float fbm(vec2 p) {
  float sum=0., amplitude=.52;
  for(int i=0;i<5;i++) {
    sum+=amplitude*noise(p);
    p=mat2(1.6,1.2,-1.2,1.6)*p+17.1;
    amplitude*=.49;
  }
  return sum;
}
float tilt(){return .265+.043*sin(clock*.32)+mouse.y*.15;}
float incline(){return .245+.044*cos(clock*.4)+mouse.x*.07;}
`;

export const lightFragment = `#version 300 es
` + sceneUniforms + `
out vec4 color;
const vec3 cyan = vec3(.09,.54,1.);
const vec3 blue = vec3(.075,.21,.95);
const vec3 ember = vec3(1.,.35,.063);
const vec3 pearl = vec3(.76,.93,1.);
const vec3 peach = vec3(1.,.69,.31);

vec3 star(vec2 uv, vec3 tint, float width) {
  vec2 d=abs(uv)/width;
  float h=exp(-d.x*2.-d.y*120.) + exp(-d.x*67.-d.y*5.);
  return tint*(h+2.7*exp(-length(d)*23.)+.28*exp(-length(d)*5.));
}

// 吸积盘各层随半径差速旋转。两条弧线用屏幕空间近似引力透镜。
vec3 plasma(float r,float a,float x){
  float phase=a + clock*.65/pow(max(r,.75),1.45);
  float turbulence=fbm(vec2(11.*r,sin(phase*3.+r*3.)+.3*cos(phase*11.)));
  float strands=noise(vec2(r*150.+turbulence*5.,sin(phase*9.)+r));
  float intensity=(.09+2.7*sq(turbulence))*(.13+1.53*strands);
  vec3 shade=mix(vec3(3.5,1.8,.67),vec3(1.6,.33,.06),smoothstep(.83,1.5,r));
  shade=mix(shade,vec3(.5,.14,.63),smoothstep(1.6,2.55,r));
  return shade*intensity*(1.25-.61*x)*smoothstep(.73,.87,r)*exp(-1.65*max(0.,r-.8));
}
vec3 singularity(vec2 p){
  float r=max(.001,length(p)), a=atan(p.y,p.x+.0001);
  float edge=abs(r-.77);
  float ny=p.y+.12*exp(-sq(p.x));
  vec2 disk=vec2(p.x,ny/incline());
  float rd=length(disk);
  float arc=.77+edge*(p.y>0.?1.:3.1)*(1.54+3.7*sq(p.x/r))+sq(edge);
  vec3 c=plasma(arc,a,p.x/r)*smoothstep(.02,.55,abs(p.y)/r);
  c+=ember*(.32*exp(-edge*4.)+exp(-edge*40.));
  c*=smoothstep(.75,.78,r);
  c+=peach*3.4*exp(-edge*194.);
  float front=1.-smoothstep(-.05,.04,ny);
  c*=1.-front*smoothstep(.73,.91,rd)*(1.-smoothstep(.92,2.5,rd));
  c+=plasma(rd,atan(disk.y,disk.x+.0001),disk.x/max(rd,.01))*
      (front+(1.-front)*smoothstep(.75,.9,r));
  return c;
}

// 法线投影到旋转的噪声场。轮廓位移和反射共用相同的相位。
vec3 liquid(vec2 p, bool fusion) {
  float r=max(.0001,length(p));
  vec2 dir=p/r;
  float t=clock*.22;
  float wave=sin(dir.x*6.+dir.y*4.+t*2.)*.38+sin(dir.y*5.-dir.x*3.-t)*.45;
  float edgeRadius=(fusion?.887:.93)+(fusion?.037:.155)*wave+
        (fusion?.012:.034)*sin(9.*dir.x+7.*dir.y+t*2.);
  float d=r/edgeRadius;
  float nz=sqrt(max(0.,1.-d*d));
  vec3 light=mix(ember,cyan,smoothstep(-.61,.72,dir.x*.74+dir.y*.45));
  vec3 c=light*(.096*exp(-abs(d-1.)*4.)+.115*exp(-abs(d-1.)*21.));
  if(d>1.05) return c;
  vec2 uv=turn(.95*nz+.36*sin(t))*(p/(.56+.7*nz)-mouse*.09);
  uv+=.07*vec2(sin(t+uv.y*4.),cos(t+uv.x*3.));
  vec2 drift=vec2(t*.63,-t*.47)+fract(seed*.013)*19.;
  float warp=fbm(uv*2.55+drift);
  vec2 current=uv+vec2(warp,fbm(uv*2.6-drift+warp))*.79;
  float cloud=fbm(current*3.4-drift);
  float stream=uv.y*.88+uv.x*.25+.83*warp+.44*cloud;
  float lace=sin(36.*stream+sin(17.*stream+clock*.34)*1.6);
  float silk=pow(.5+.5*lace,12.);
  float shine=exp(-abs(fract(stream*2.14+t*.12)-.51)*19.);
  float facing=dot(dir,normalize(vec2(.6,.72)+mouse*.22));
  float rim=pow(1.-nz,2.);
  vec3 body=mix(vec3(.0015,.005,.032),vec3(.026,.12,.47),smoothstep(.23,.76,cloud));
  vec3 palette=mix(blue,cyan,smoothstep(.3,.6,warp));
  palette=mix(palette,peach,smoothstep(.39,.78,-uv.y+.28*warp-.23*uv.x));
  if(fusion){
    float w=pow(max(0.,cloud+.04),3.);
    body+=palette*w*(.78+.61*silk+1.1*shine);
    body+=pearl*(silk*.39+shine*.48)*sq(warp)*smoothstep(.37,.78,cloud);
    body+=cyan*.13*exp(-r*3.);
    body+=peach*2.*exp(-28.*r)+star(p,vec3(.97,.58,.23),.56);
    body+=light*.11*sq(d);
  } else {
    float channel=smoothstep(.28,.59,cloud+.23*uv.x);
    body=vec3(.006,.011,.045)+palette*sq(channel)*(.35+.67*shine);
    body+=vec3(.05,.14,.29)*smoothstep(.48,.57,stream);
    body+=mix(vec3(.37,.26,.9),pearl,warp)*pow(shine,1.6)*1.9;
    body+=pearl*pow(.5+.5*sin(15.*stream+warp*2.),9.)*.95*channel;
    body+=peach*exp(-abs(stream-.31)*32.)*.76;
  }
  body+=mix(peach,pearl,.5+.5*facing)*rim*(1.2+sq(facing));
  float cut=1.-smoothstep(.994,1.005,d);
  c+=body*cut;
  c+=light*exp(-abs(d-1.)*170.)*1.64;
  return c;
}

vec3 ring(vec2 p,float angle,float width,float depth,float phase,vec3 pigment){
  vec2 q=turn(angle)*p;
  vec2 uv=vec2(q.x,q.y/depth);
  float dist=length(uv);
  float side=smoothstep(-.01,.01,q.y);
  float visibility=foregroundRings ? 1. : mix(1.,smoothstep(.87,.99,length(p)),side);
  float thickness=max(.0015,fwidth(dist)*.7);
  float band=abs(dist-width);
  float flare=.41+.59*sq(sin(atan(uv.y,uv.x+.001)+phase));
  vec3 line=pigment*(.5*exp(-band/thickness)+.046*exp(-band*41.))*flare;
  vec2 point=width*vec2(cos(phase),sin(phase)*depth);
  line+=star(q-point,pigment,.39);
  return line*visibility;
}

float rectangle(vec2 p, vec2 limits){
  vec2 q=abs(p)-limits;
  return length(max(q,0.))+min(max(q.x,q.y),0.);
}
vec3 panelLight(vec2 p, float idx){
  vec3 tint=mix(cyan,peach,idx*.5);
  float edge=rectangle(p,vec2(.435,.295));
  float sun=length(p-vec2(.16-.13*idx,.104));
  vec3 color=tint*.23*exp(-abs(edge)*13.);
  if(edge>0.) return color;
  float x=p.x+.036*clock+idx*2.;
  float peaks=fbm(vec2(x*4.,idx+2.));
  float back=.28*peaks-.19;
  float front=.21*fbm(vec2(x*5.,idx+7.))-.316;
  color+=tint*(.13+.34*(.3-p.y));
  color+=peach*exp(-sun*6.)*.46;
  color+=pearl*(1.-smoothstep(.064,.072,sun))*1.76;
  if(p.y<back) color=tint*(.035+.09*peaks);
  if(p.y<front) color=tint*.009;
  color+=pearl*.33*exp(-abs(p.y-back)*183.);
  return color;
}
vec3 featureArt(vec2 p){
  vec3 col=vec3(0.);
  if(shape==1){
    for(int j=0;j<3;j++){
      float index=float(j);
      vec2 center=vec2((index-1.)*1.01,(1.-index)*.165);
      col+=panelLight(p-center,index);
    }
  } else if(shape==2){
    vec2 uv=turn(-.26)*p;
    uv.y-=.125*sin(uv.x*2.+clock*.67);
    float cut=abs(uv.y);
    float frame=fract((uv.x+clock*.18)/.92);
    float slot=rectangle(vec2((fract((uv.x+clock*.18)*8.)-.5)*.125,cut-.423),vec2(.035,.029));
    if(cut<.498 && slot>0.) col+=mix(blue,cyan,.4)*.19;
    if(cut<.318) col+=panelLight(vec2((frame-.5)*.92,uv.y),1.);
    col*=1.-smoothstep(1.28,1.55,abs(uv.x));
  } else if(shape==3){
    for(int j=0;j<3;j++){
      float angle=float(j)*TAU/3.+clock*.19;
      vec2 uv=turn(-angle)*p;
      float d=length(uv-vec2(1.025,0.));
      vec3 tint=j==2?peach:cyan;
      col+=tint*(.47*exp(-d*6.)+exp(-abs(d-.277)*125.));
      col+=star(uv-vec2(1.025,0.),tint,.57);
      if(uv.x>0.&&uv.x<1.) col+=tint*.47*exp(-abs(uv.y)*197.);
      col+=star(uv-vec2(fract(clock*.48+angle),0.),pearl,.18);
    }
  }
  return col;
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*size)/radius;
  float fade=1.-smoothstep(.78,1.,max(abs(uv.x)/2.46,abs(uv.y)/1.73));
  vec2 p=turn(-tilt())*uv;
  float r=length(p);
  vec3 c=vec3(0.);
  if(theme==1){
    c=singularity(p);
  } else if(theme==2){
    c=liquid(p,false);
  } else {
    if(theme==3) c=liquid(p,true);
    else c=cyan*(.043*exp(-r*r)+.067*exp(-abs(r-.99)*23.));
    c+=ring(p,0.,1.67,incline(),clock*.36+3.53,peach);
    c+=ring(p,-.087,1.84,incline()*.97,-clock*.24+.14,cyan)*.74;
    c+=ring(p,.71,1.34,.43,clock*.33+2.78,cyan)*.39;
    c+=ring(p,-.035,1.49,incline()+.017,-clock*.31+1.8,pearl)*.31;
  }
  if(shape>0 && fill>.001) {
    c*=1.-fill*.946;
    c+=featureArt(uv)*fill;
  }
  float pulse=exp(-abs(r-.78-burst*.9)*30.)*sin(3.14159*burst);
  c+=mix(cyan,peach,burst)*pulse*.63;
  c+=cyan*.19*energy*exp(-r*r);
  c*=glow*fade*(1.+energy*.6)*smoothstep(.04,.78,gather);
  c=pow(1.-exp(-max(vec3(0.),c)),vec3(.71));
  // 预乘透明度让 WebGL 画布在独立的玻璃层中也能透出原有星环。
  color=vec4(c,max(c.r,max(c.g,c.b)));
}`;

export const particleVertex = `#version 300 es
` + sceneUniforms + `
out vec4 ink;
flat out float tile;
uniform float glyphs;
void main(){
  float id=float(gl_VertexID);
  float u=hash(vec2(id,seed)), v=hash(vec2(seed+1.,id*.37)), k=hash(vec2(id+5.,seed*.205));
  float a=TAU*fract(id*.618034)+clock*(.14+.04*u);
  float band=fract(id*.754877666)*2.-1.;
  float radial=sqrt(max(0.,1.-band*band));
  vec3 globe=vec3(cos(a)*radial,band,sin(a)*radial);
  float light=.49+.51*dot(globe,vec3(-.5,.6,.62));
  float side=globe.x*.56+globe.y*.65;
  vec3 cold=mix(vec3(.19,.53,1.),vec3(.48,.985,1.),k);
  vec3 warm=mix(vec3(1.,.4,.12),vec3(1.,.86,.56),k);
  vec3 tint=mix(warm,cold,smoothstep(-.55,.31,side));
  float orbit=1.45+.28*u+.09*step(.57,u)+.03*sin(11.*a);
  float phase=k*TAU+clock*.49/pow(orbit,1.46);
  float depth=incline();
  bool orbiting=v>.58;
  bool character=k<glyphs;
  float alpha=.75;
  float scale=1.;
  vec2 pos=globe.xy;
  float fuzz=(u-.5)*.05;
  if(theme==1){
    orbit=.83+u*u*1.55;
    phase=k*TAU+clock*1.05/pow(orbit,1.5);
    pos=orbit*vec2(cos(phase),depth*sin(phase));
    pos.y+=fuzz-.12*exp(-sq(pos.x));
    alpha=(.12+.45*v)*mix(1.,smoothstep(.74,.85,length(pos)),step(0.,sin(phase)));
    tint=mix(warm,vec3(.8,.45,1.),u*u);
    scale=.7;
    character=character && u>.53;
  } else if(theme==2){
    pos=globe.xy*(1.12+.86*u)+.034*sin(a+clock*.36);
    alpha=.4*k*smoothstep(.95,1.31,length(pos));
    character=false;
    scale=.82;
    tint=cold;
  } else if(orbiting){
    pos=orbit*vec2(cos(phase),depth*sin(phase));
    pos.y+=fuzz*(1.+2.*sin(id)*sin(id));
    float visibility=foregroundRings ? 1. : mix(1.,smoothstep(.9,1.02,length(pos)),step(0.,sin(phase)));
    alpha=visibility*(.15+.38*k);
    tint=mix(warm,cold,smoothstep(.55,.69,u));
    scale=.73;
    character=character && v>.91;
  } else {
    float wave=sin(21.*band+3.*sin(3.*a+1.1*band)+.81*cos(6.*a));
    if(theme==0){
      pos*=.988+fuzz*.25;
      alpha=(.24+.93*light+.2*wave)*smoothstep(-.21,.04,globe.z);
      character=true;
      scale=1.19;
    } else {
      pos*=.937+fuzz+.056*wave+.1*pow(k,7.);
      alpha=(.16+.52*light)*smoothstep(-.44,.04,globe.z)*(.47+.53*wave*wave);
      alpha*=mix(.26,1.,smoothstep(.55,.91,length(pos)));
      scale=.84;
    }
  }
  if(v>.956 && theme!=1){
    pos*=1.12+u*.68;
    alpha=.24+.41*sin(a+clock*.76)*sin(a+clock*.76);
    scale=1.+.94*k;
    character=u<.3;
  }
  pos=turn(tilt())*pos;
  vec2 delta=pos-mouse*1.85;
  float push=smoothstep(.015,.32,length(mouse));
  pos+=delta*(push*.55+energy*.4)*exp(-dot(delta,delta)*4.);
  if(shape>0 && v<.74){
    // 登录介绍中的分镜、胶片和协作节点。
    float col=floor(u*3.);
    vec2 box=vec2(fract(4.*k)*2.-1.,1.);
    if(k>.5) box.y=-1.;
    if(fract(2.*k)>.5) box=box.yx;
    vec2 target=vec2((col-1.)*1.01,(1.-col)*.165)+box*vec2(.435,.295);
    if(shape==2) target=turn(.26)*vec2((u-.5)*2.9,.498*sign(k-.5)+.125*sin((u-.5)*5.8+clock*.67));
    if(shape==3) target=.258*globe.xy+vec2(cos(col*TAU/3.+clock*.19),sin(col*TAU/3.+clock*.19))*1.025;
    pos=mix(pos,target+.011*globe.xy,fill);
    alpha=mix(alpha,.126+.13*v,fill);
    tint=mix(tint,mix(cold,warm,step(1.5,col)),fill);
  } else if(shape>0) alpha*=1.-.73*fill;
  float assembling=smoothstep(0.,.68+.32*k,gather);
  pos=turn((1.-assembling)*1.43)*pos*(1.+(1.-assembling)*(1.9+u));
  pos*=1.+.31*sin(burst*3.141592)*k;
  alpha*=smoothstep(0.,.23,gather)*(.96+.34*energy);
  float px=max(1.,radius*.009);
  float glyphSize=clamp(radius*.061,5.,17.);
  if(compact>.5) character=false;
  gl_PointSize=character?glyphSize*scale:clamp(px*scale*(1.+1.36*u),1.,8.);
  gl_Position=vec4(2.*pos*radius/size,0.,1.);
  tile=character?floor(fract(id*.137+light*.37)*16.):-1.;
  float edge=1.-smoothstep(.8,1.,max(abs(pos.x)/2.46,abs(pos.y)/1.73));
  ink=vec4(tint,alpha*glow*edge*mix(1.,.4,compact));
}`;

export const particleFragment = `#version 300 es
precision highp float;
in vec4 ink;
flat in float tile;
uniform sampler2D atlas;
out vec4 color;
void main(){
  vec2 q=gl_PointCoord-.5;
  float coverage;
  if(tile>=0.) coverage=texture(atlas,vec2((tile+gl_PointCoord.x)/16.,gl_PointCoord.y)).a;
  else coverage=exp(-dot(q,q)*15.);
  color=vec4(ink.rgb,coverage*ink.a);
}`;
