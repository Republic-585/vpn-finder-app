(()=>{"use strict";
const screen=document.getElementById("screen-entity");
const canvas=screen?.querySelector("#finder-entity-canvas");
if(!screen||!canvas)return;
const palettes={
 flow:[[.47,.34,.92],[.16,.82,.91],[.78,.57,1]],
 pulse:[[.98,.34,.55],[1,.55,.28],[.62,.35,.98]],
 core:[[.35,.61,1],[.48,.78,.95],[.72,.56,1]],
 wave:[[.12,.78,.78],[.34,.53,1],[.69,.55,.96]]
};
const KEY="finder-entity-state-v2";
let type="flow";
try{const saved=JSON.parse(localStorage.getItem(KEY)||"null");if(saved&&palettes[saved.type])type=saved.type;}catch(_){}
let gl=null,program=null,uniforms={},raf=0,lastFrame=0;
let morph=[0,0,0,0],targetMorph=[0,0,0,0],pulse=0,lastMorphTime=0,touchCount=0;
const vertex="attribute vec2 aPosition;void main(){gl_Position=vec4(aPosition,0.0,1.0);}";
const fragment=`precision highp float;
uniform vec2 uResolution;uniform float uTime;uniform vec3 uA;uniform vec3 uB;uniform vec3 uC;uniform vec4 uMorph;uniform float uPulse;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float field(vec3 p){
 float t=uTime;
 float flow=.72;
 vec3 q=p;
 q+=.055*vec3(sin(p.y*3.1+t*.31*flow)+sin(p.z*2.7-t*.23),
              sin(p.z*3.4-t*.27)+sin(p.x*2.6+t*.19*flow),
              sin(p.x*3.0+t*.22)+sin(p.y*2.8-t*.17));
 q+=.035*vec3(sin(q.z*6.0-t*.4),sin(q.x*5.2+t*.33),sin(q.y*5.7-t*.29));
 q+=uMorph.x*.105*vec3(sin(q.y*2.7+t*.18+uMorph.z),sin(q.z*3.1-t*.16+uMorph.w),sin(q.x*2.4+t*.21-uMorph.z));
 q+=uMorph.y*.065*vec3(cos(q.z*4.1+t*.13),sin(q.x*3.8-t*.17),cos(q.y*4.4+t*.12));
 q.xz=rot(.13*sin(t*.17))*q.xz;
 q.xy=rot(.11*cos(t*.13))*q.xy;
 float asym=.045*sin(q.x*2.4+q.y*1.7+t*.18)+.035*cos(q.z*3.0-q.x*1.8-t*.14);
 float folds=.045*sin(q.x*4.2+q.z*2.1+t*.22*flow)*sin(q.y*3.6-t*.2);
 float randomFold=uMorph.z*.055*sin(q.x*5.4+q.y*3.7-q.z*4.1+uMorph.w);
 float pulseFold=uPulse*.095*sin(q.x*8.0+q.y*6.0+q.z*5.0+t*.8)*exp(-abs(length(q)-.66)*3.2);
 float r=.66+asym+folds+randomFold+pulseFold+uMorph.w*.035*cos(q.y*8.0-q.x*4.0+t*.24);
 return length(q)-r;
}
vec3 normalAt(vec3 p){vec2 e=vec2(.002,0.);return normalize(vec3(field(p+e.xyy)-field(p-e.xyy),field(p+e.yxy)-field(p-e.yxy),field(p+e.yyx)-field(p-e.yyx)));}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*uResolution)/min(uResolution.x,uResolution.y);
 vec3 ro=vec3(0.,0.,2.35),rd=normalize(vec3(uv,-1.7));
 float travel=0.,d=0.;bool hit=false;vec3 p=ro;
 for(int i=0;i<52;i++){p=ro+rd*travel;d=field(p);if(d<.0015){hit=true;break;}travel+=max(d*.72,.002);if(travel>4.5)break;}
 if(!hit){gl_FragColor=vec4(0.);return;}
 vec3 n=normalAt(p),light=normalize(vec3(-.55,.82,1.1));
 float diff=max(dot(n,light),0.);
 float fres=pow(1.-max(dot(n,normalize(ro-p)),0.),2.0);
 float current=.5+.5*sin(p.x*4.0+p.y*5.2-p.z*3.4+uTime*.25);
 vec3 base=mix(uA,uB,smoothstep(-.55,.65,p.y+current*.3));
 base=mix(base,uC,smoothstep(-.25,.8,p.x*.75+p.z*.55));
 float strata=.5+.5*sin(p.y*12.0+p.x*5.0+uTime*.32);
 base=mix(base,base*(.72+.34*strata)+uB*.10,smoothstep(.15,.95,strata));
 float inner=exp(-abs(length(p)-.38)*12.0);
 vec3 col=base*(.34+.78*diff)+uC*fres*.2;
 col+=mix(uB,uC,current)*inner*.12;
 col+=uB*pow(max(dot(reflect(-light,n),-normalize(ro-p)),0.),22.)*.2;
 col=col/(1.+col*.28);
 col=pow(max(col,0.),vec3(.94));
 gl_FragColor=vec4(col,1.);
}`;
function compile(kind,source){const shader=gl.createShader(kind);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader)||"Shader compile error");return shader;}
function resize(){
 if(!gl)return;
 const rect=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.2);
 const w=Math.max(1,Math.floor(rect.width*dpr)),h=Math.max(1,Math.floor(rect.height*dpr));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
}
function draw(now){
 if(!gl||document.hidden||!screen.classList.contains("active")){raf=0;return;}
 raf=requestAnimationFrame(draw);
 if(now-lastFrame<50)return;
 const dt=Math.min(.1,(now-(lastMorphTime||now))*.001);lastMorphTime=now;
 for(let i=0;i<4;i++)morph[i]+=(targetMorph[i]-morph[i])*(1-Math.exp(-dt*2.15));
 pulse=Math.max(0,pulse-dt*1.35);
 lastFrame=now;resize();
 const palette=palettes[type];
 gl.useProgram(program);
 gl.uniform2f(uniforms.uResolution,canvas.width,canvas.height);
 gl.uniform1f(uniforms.uTime,now*.001);
 gl.uniform3fv(uniforms.uA,palette[0]);gl.uniform3fv(uniforms.uB,palette[1]);gl.uniform3fv(uniforms.uC,palette[2]);
 gl.uniform4fv(uniforms.uMorph,morph);gl.uniform1f(uniforms.uPulse,pulse);
 gl.drawArrays(gl.TRIANGLES,0,6);
}
function init(){
 try{
  gl=canvas.getContext("webgl",{alpha:true,antialias:true,powerPreference:"low-power",depth:false,stencil:false,preserveDrawingBuffer:false});
  if(!gl)throw new Error("WebGL unavailable");
  program=gl.createProgram();
  gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));
  gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||"Program link error");
  gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  const position=gl.getAttribLocation(program,"aPosition");
  gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  ["uResolution","uTime","uA","uB","uC","uMorph","uPulse"].forEach(name=>uniforms[name]=gl.getUniformLocation(program,name));
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  resize();
  if(!raf)raf=requestAnimationFrame(draw);
 }catch(error){console.warn("[Finder Entity] Renderer unavailable:",error);canvas.hidden=true;}
}
function triggerTouchTransformation(){
 touchCount++;
 const random=()=>Math.random()*2-1;
 targetMorph=[random(),random(),Math.random()*Math.PI*2,Math.random()*Math.PI*2];
 pulse=1;
 try{window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.("light");}catch(_){}
}
screen.addEventListener("pointerdown",event=>{
 if(!screen.classList.contains("active")||event.isPrimary===false)return;
 event.preventDefault();
 triggerTouchTransformation();
},{passive:false});
screen.addEventListener("contextmenu",event=>event.preventDefault());
const observer=new MutationObserver(()=>{
 if(screen.classList.contains("active")){if(!gl)init();else if(!raf)raf=requestAnimationFrame(draw);}
 else{cancelAnimationFrame(raf);raf=0;}
});
observer.observe(screen,{attributes:true,attributeFilter:["class"]});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&screen.classList.contains("active")&&gl&&!raf)raf=requestAnimationFrame(draw);});
window.addEventListener("resize",resize,{passive:true});
if(screen.classList.contains("active"))init();
})();