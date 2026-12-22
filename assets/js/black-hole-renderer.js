/* VPN Finder — native WebGL black-hole renderer.
   Tune FinderBlackHoleConfig below; no external viewer or model host is used. */
(() => {
  "use strict";
  const config = window.FinderBlackHoleConfig = Object.assign({
    rotationSpeed: 0.22,
    diskTilt: 0.30,
    diskWidth: 0.20,
    diskBrightness: 1.25,
    lensStrength: 0.075,
    coreRadius: 0.19,
    glow: 1.15,
    colorInner: [1.0, 0.72, 0.43],
    colorOuter: [0.30, 0.48, 1.0],
    starDensity: 0.00022,
    exposure: 1.12,
    pixelRatio: 1.5
  }, window.FinderBlackHoleConfig || {});
  const vertexSource = `
    attribute vec2 position;
    varying vec2 vUv;
    void main(){ vUv=position*0.5+0.5; gl_Position=vec4(position,0.0,1.0); }
  `;
  const fragmentSource = `
    precision highp float;
    varying vec2 vUv;
    uniform vec2 resolution;
    uniform float time;
    uniform float rotationSpeed;
    uniform float diskTilt;
    uniform float diskWidth;
    uniform float diskBrightness;
    uniform float lensStrength;
    uniform float coreRadius;
    uniform float glow;
    uniform vec3 colorInner;
    uniform vec3 colorOuter;
    uniform float starDensity;
    uniform float exposure;
    float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float noise(vec2 p){
      vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                 mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
    }
    void main(){
      vec2 p=(vUv-0.5)*vec2(resolution.x/resolution.y,1.0);
      float t=time*rotationSpeed;
      float r=length(p);
      float a=atan(p.y,p.x);
      float bend=lensStrength/(r*r+0.035);
      float warped=a+bend;
      float ca=cos(warped), sa=sin(warped);
      vec2 q=vec2(ca*p.x-sa*p.y,sa*p.x+ca*p.y);
      float diskR=length(vec2(q.x,q.y/max(0.10,diskTilt)));
      float angle=atan(q.y/max(0.10,diskTilt),q.x)-t;
      float inner=coreRadius*1.12;
      float outer=inner+diskWidth+0.12;
      float band=exp(-pow((diskR-(inner+diskWidth*0.48))/max(0.035,diskWidth*0.56),2.0));
      float turbulence=noise(vec2(angle*5.0+time*0.16,diskR*25.0));
      float filaments=0.72+0.28*turbulence+0.12*sin(angle*18.0+diskR*42.0-time*1.7);
      float radial=smoothstep(inner-0.045,inner+0.035,diskR)*(1.0-smoothstep(outer-0.02,outer+0.09,diskR));
      float hot=exp(-pow((diskR-inner)/max(0.035,diskWidth*0.22),2.0));
      float mixCol=clamp((diskR-inner)/max(0.08,diskWidth+0.08),0.0,1.0);
      vec3 diskColor=mix(colorInner,colorOuter,pow(mixCol,0.82));
      float brightness=(band*0.82+hot*0.65)*radial*filaments*diskBrightness;
      float lensRing=exp(-pow((r-(coreRadius*1.16))/0.012,2.0))*0.95;
      float horizon=1.0-smoothstep(coreRadius*0.92,coreRadius*1.02,r);
      float halo=exp(-pow((r-coreRadius*1.28)/0.10,2.0))*glow*0.36;
      float stars=step(1.0-starDensity*4200.0,hash(floor(vUv*resolution*0.65)));
      float twinkle=0.65+0.35*sin(time*1.4+hash(floor(vUv*resolution))*30.0);
      vec3 col=vec3(0.0015,0.002,0.006);
      col+=vec3(0.13,0.20,0.42)*halo;
      col+=diskColor*brightness;
      col+=vec3(1.0,0.78,0.55)*lensRing*0.72;
      col=mix(col,vec3(0.0),horizon);
      col+=vec3(0.55,0.68,1.0)*stars*twinkle*(1.0-smoothstep(0.3,0.9,r))*0.7;
      col=vec3(1.0)-exp(-col*exposure);
      gl_FragColor=vec4(col,1.0);
    }
  `;
  let canvas=null, gl=null, program=null, buffer=null, raf=0, active=false, start=0, resizeObserver=null, lastFrame=0;
  const uniform=(name)=>gl.getUniformLocation(program,name);
  function compile(type,source){
    const shader=gl.createShader(type); gl.shaderSource(shader,source); gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(shader);gl.deleteShader(shader);throw new Error(msg);}
    return shader;
  }
  function init(){
    canvas=document.getElementById("owner-promo-canvas"); if(!canvas) return false;
    gl=canvas.getContext("webgl",{alpha:false,antialias:false,powerPreference:"high-performance",depth:false,stencil:false}) ||
       canvas.getContext("experimental-webgl",{alpha:false,antialias:false});
    if(!gl) return false;
    try{
      const vs=compile(gl.VERTEX_SHADER,vertexSource), fs=compile(gl.FRAGMENT_SHADER,fragmentSource);
      program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
      const loc=gl.getAttribLocation(program,"position");gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
      resizeObserver=new ResizeObserver(resize);resizeObserver.observe(canvas);resize();
      canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();stop();gl=null;},{passive:false});
      return true;
    }catch(error){console.error("[Finder] Black-hole renderer init failed:",error);return false;}
  }
  function resize(){
    if(!gl||!canvas)return;
    const dpr=Math.min(window.devicePixelRatio||1,Number(config.pixelRatio)||1.5);
    const w=Math.max(1,Math.floor(canvas.clientWidth*dpr)),h=Math.max(1,Math.floor(canvas.clientHeight*dpr));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
  }
  function draw(now){
    if(!active||!gl)return;
    raf=requestAnimationFrame(draw);
    if(now-lastFrame<30)return; lastFrame=now;
    const seconds=(now-start)/1000;
    gl.useProgram(program);
    gl.uniform2f(uniform("resolution"),canvas.width,canvas.height);
    gl.uniform1f(uniform("time"),seconds);
    gl.uniform1f(uniform("rotationSpeed"),Number(config.rotationSpeed)||0.22);
    gl.uniform1f(uniform("diskTilt"),Number(config.diskTilt)||0.30);
    gl.uniform1f(uniform("diskWidth"),Number(config.diskWidth)||0.20);
    gl.uniform1f(uniform("diskBrightness"),Number(config.diskBrightness)||1.25);
    gl.uniform1f(uniform("lensStrength"),Number(config.lensStrength)||0.075);
    gl.uniform1f(uniform("coreRadius"),Number(config.coreRadius)||0.19);
    gl.uniform1f(uniform("glow"),Number(config.glow)||1.15);
    gl.uniform3fv(uniform("colorInner"),config.colorInner);
    gl.uniform3fv(uniform("colorOuter"),config.colorOuter);
    gl.uniform1f(uniform("starDensity"),Number(config.starDensity)||0.00022);
    gl.uniform1f(uniform("exposure"),Number(config.exposure)||1.12);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  function stop(){active=false;if(raf)cancelAnimationFrame(raf);raf=0;}
  function setActive(value){
    if(value){
      if(!canvas) { if(!init()) return; }
      if(!gl) return;
      resize();if(active)return;active=true;start=performance.now();lastFrame=0;raf=requestAnimationFrame(draw);
    }else stop();
  }
  window.FinderBlackHoleRenderer={setActive,config,refresh:()=>{if(active){stop();setActive(true);}}};
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();else if(document.getElementById("screen-owner-promo")?.classList.contains("active"))setActive(true);});
})();