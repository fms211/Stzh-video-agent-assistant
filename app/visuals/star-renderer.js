import { fullscreenVertex, particleVertex, lightFragment, particleFragment } from "./star-shaders";

// 星核和字符采样共用可复现的分布。
export function sequence(seed) {
  let value = seed;
  return () => {
    value = value * 16807 % 2147483647;
    return value / 2147483647;
  };
}

export function createRenderer(canvas, transparent = true) {
  const gl = canvas.getContext('webgl2', {
    alpha: transparent, antialias: false, depth: false, powerPreference: 'low-power'
  });
  if (!gl) return createCanvasRenderer(canvas);

  function pass(vertex, fragment) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    const locations = {};
    for (let i=0; i<gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(program, i);
      locations[name] = gl.getUniformLocation(program, name);
    }
    return {program, locations};
  }
  const light = pass(fullscreenVertex, lightFragment);
  const particles = pass(particleVertex, particleFragment);
  const atlas = document.createElement('canvas');
  atlas.width = 512;
  atlas.height = 32;
  const pen = atlas.getContext('2d');
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.font = 'bold 28px Consolas,monospace';
  Array.from('01+.:7xZ*#S/TA@%').forEach((c,i) => pen.fillText(c, i*32+16, 16));
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  function paint(frame) {
    const { diameter, quality, density, theme } = frame;
    const budget = [142, 230, 326, 440][quality];
    const radius = Math.max(34, Math.round(Math.min(diameter/2 * Math.min(2, devicePixelRatio), budget)));
    const w = Math.round(radius*4.92), h = Math.round(radius*3.46);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width=w;
      canvas.height=h;
      gl.viewport(0,0,w,h);
    }
    const maxPoints = [4200, 10500, 19500, 36500][quality];
    const population = theme === 2 ? .26 : theme === 1 ? .51 : 1;
    const count = Math.round(Math.min(maxPoints, diameter*diameter*.28) * population*density);
    for (const {program, locations} of [light, particles]) {
      gl.useProgram(program);
      gl.uniform2f(locations.size, w, h);
      gl.uniform2f(locations.mouse, frame.x, frame.y);
      gl.uniform1f(locations.radius, radius);
      gl.uniform1i(locations.theme, theme);
      gl.uniform1i(locations.foregroundRings, frame.foregroundRings ? 1 : 0);
      if (locations.shape) gl.uniform1i(locations.shape, frame.shape);
      for (const name of ['clock','seed','glow','energy','burst','gather','compact','glyphs','fill']) {
        if (locations[name]) gl.uniform1f(locations[name],frame[name]);
      }
      if (program === light.program) {
        gl.disable(gl.BLEND);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE);
        gl.drawArrays(gl.POINTS, 0, count);
      }
    }
    return count;
  }
  function dispose() {
    gl.deleteTexture(texture);
    gl.deleteProgram(light.program);
    gl.deleteProgram(particles.program);
  }
  return {paint, dispose, name:'WebGL 2'};
}

// 关闭硬件加速或浏览器不支持 WebGL 2 时使用轻量的二维轨道与字符投影。
export function createCanvasRenderer(canvas) {
  const pen = canvas.getContext('2d');
  function paint(frame) {
    const { theme, clock, seed, diameter, density, glow, energy, gather } = frame;
    const r = Math.min(240,Math.max(32,Math.round(diameter*.5)));
    if (canvas.width !== r*5) {
      canvas.width = r*5;
      canvas.height = Math.round(r*3.5);
    }
    const rand = sequence(seed);
    pen.setTransform(1,0,0,1,canvas.width/2,canvas.height/2);
    pen.clearRect(-3*r,-2*r,6*r,4*r);
    pen.rotate(-.27-frame.y*.15);
    pen.globalAlpha = Math.min(1, glow*gather);
    const shade = pen.createRadialGradient(-r*.2,-r*.2,0,0,0,r);
    shade.addColorStop(0,theme===1?'#030513':'#82e4fc');
    shade.addColorStop(.73,theme===1?'#030513':'#1b3381');
    shade.addColorStop(.9,theme===1?'#ff9c46':'#5173af');
    shade.addColorStop(1,'#010416');
    if (theme!==0) {
      pen.fillStyle = shade;
      pen.beginPath();
      for(let i=0;i<=180;i++){
        const a = i*Math.PI/90;
        const wave = theme === 2 ? .055*Math.sin(a*5+clock) : 0;
        pen.lineTo(r*Math.cos(a)*(1+wave),r*Math.sin(a)*(1+wave));
      }
      pen.fill();
    }
    const count = Math.round(Math.min(4500,diameter*10)*density);
    pen.font = Math.max(6,r*.066)+'px monospace';
    for(let i=0;i<count;i++){
      const orbit=rand()>.55 || theme===1;
      const a=rand()*Math.PI*2+clock*(orbit?.4:.22);
      const size=orbit?1.25+rand()*.75:1;
      const lat=rand()*2-1;
      const x=r*size*Math.cos(a)*(orbit?1:Math.sqrt(1-lat*lat));
      const y=orbit?r*size*(.22*Math.sin(a)+.05*rand()):lat*r;
      if (!frame.foregroundRings && orbit && y<0 && Math.hypot(x,y)<r) continue;
      if (!orbit && Math.sin(a)<0) continue;
      pen.globalAlpha=Math.min(1,glow*(.25+rand()*.67+energy*.25)*gather);
      pen.fillStyle=x<0?'#ffd39d':'#71deff';
      if(theme===0 || (theme===3 && !orbit)) pen.fillText('01TS+:'[i%6],x,y);
      else pen.fillRect(x,y,1.5,1.5);
    }
    pen.globalAlpha=1;
    return count;
  }
  return {paint, name:'Canvas 2D', dispose() { pen.clearRect(0,0,canvas.width,canvas.height); }};
}
