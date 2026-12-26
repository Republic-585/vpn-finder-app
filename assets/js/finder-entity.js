(()=>{"use strict";
const screen=document.getElementById("screen-entity");
if(!screen)return;
const canvas=screen.querySelector("#finder-entity-canvas");
const fallback=screen.querySelector(".entity-stage-fallback");
const typeButtons=[...screen.querySelectorAll("[data-entity-type]")];
const stateNode=screen.querySelector("#entity-state");
const memoryNode=screen.querySelector("#entity-memory-value");
const action=screen.querySelector("#entity-react");
const labels={flow:"FLOW",pulse:"PULSE",core:"CORE",wave:"WAVE"};
const palettes={
 flow:[[.47,.34,.92],[.16,.82,.91],[.78,.57,1]],
 pulse:[[.98,.34,.55],[1,.55,.28],[.62,.35,.98]],
 core:[[.35,.61,1],[.48,.78,.95],[.72,.56,1]],
 wave:[[.12,.78,.78],[.34,.53,1],[.69,.55,.96]]
};
const KEY="finder-entity-state-v2";
const blank=()=>({type:"flow",events:0,traits:{explore:0,save:0,connect:0,create:0,community:0},lastEvent:"Ожидает взаимодействия",lastAt:0});
let data=blank();
try{const stored=JSON.parse(localStorage.getItem(KEY)||"null");if(stored&&typeof stored==="object"){data={...data,...stored,traits:{...data.traits,...(stored.traits||{})}};}}catch(_){}
if(!palettes[data.type])data.type="flow";
let gl=null,program=null,uniforms={},raf=0,started=false,lastFrame=0;
let rotX=0,rotY=0,targetX=0,targetY=0,drag=false,moved=false,lastX=0,lastY=0;
let touch=[.5,.5],touchPulse=0,reaction=0;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const normalizedTraits=()=>Object.keys(data.traits).map(k=>Math.min(1,Math.log1p(Math.max(0,Number(data.traits[k])||0))/Math.log(13)));
function persist(){try{localStorage.setItem(KEY,JSON.stringify(data));}catch(_){}}
function setStatus(text){if(stateNode)stateNode.textContent=text;if(memoryNode)memoryNode.textContent=data.lastEvent;}
function recordActivity(name){
 const map={search:"explore",screen_view:"explore",service_view:"explore",filter_change:"explore",favorite_add:"save",favorite_remove:"save",compare_add:"save",compare_remove:"save",connect_click:"connect",provider_submit:"create",contact_submit:"community",review_submit:"community"};
 const trait=map[name];if(!trait)return;
 data.events=(Number(data.events)||0)+1;
 data.traits[trait]=(Number(data.traits[trait])||0)+1;
 data.lastEvent=({explore:"Исследование Finder",save:"Сохранение и сравнение",connect:"Переход к сервису",create:"Создание нового",community:"Взаимодействие с сообществом"})[trait];
 data.lastAt=Date.now();
 reaction=1;
 touchPulse=Math.max(touchPulse,.45);
 setStatus("Откликнулась");
 persist();
}
window.addEventListener("finder:activity",event=>recordActivity(String(event.detail?.eventName||"")));
const vertex="attribute vec2 aPosition;void main(){gl_Position=vec4(aPosition,0.0,1.0);}";
const fragment=`precision highp float;
uniform vec2 uResolution;uniform float uTime;uniform vec2 uRotation;uniform float uPulse;
uniform vec2 uTouch;uniform float uTouchPulse;uniform vec4 uTraits;
uniform vec3 uA;uniform vec3 uB;uniform vec3 uC;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float field(vec3 p){
 float t=uTime;
 float flow=.55+uTraits.x*.55+uTraits.w*.28;
 vec3 q=p;
 // Slow, overlapping domain warps make one continuous surface flow rather than separate lobes.
 q+=.055*vec3(sin(p.y*3.1+t*.31*flow)+sin(p.z*2.7-t*.23),
              sin(p.z*3.4-t*.27)+sin(p.x*2.6+t*.19*flow),
              sin(p.x*3.0+t*.22)+sin(p.y*2.8-t*.17));
 q+=.035*vec3(sin(q.z*6.0-t*.4),sin(q.x*5.2+t*.33),sin(q.y*5.7-t*.29));
 q.xz=rot(.13*sin(t*.17)+uTraits.z*.16)*q.xz;
 q.xy=rot(.11*cos(t*.13)+uTraits.y*.13)*q.xy;
 float asym=.045*sin(q.x*2.4+q.y*1.7+t*.18)+.035*cos(q.z*3.0-q.x*1.8-t*.14);
 float folds=.045*sin(q.x*4.2+q.z*2.1+t*.22*flow)*sin(q.y*3.6-t*.2);
 float r=.66+asym+folds+.025*sin(q.y*7.0+t*.38);
 // A local indentation and elastic rebound at the user's last touch point.
 vec2 touchPlane=vec2((uTouch.x-.5)*1.25,(.5-uTouch.y)*1.25);
 float touchDist=length(q.xy-touchPlane);
 float dent=exp(-touchDist*8.0)*uTouchPulse*.095;
 r-=dent;
 r+=uPulse*.035*exp(-length(q)*2.0);
 return length(q)-r;
}
vec3 normalAt(vec3 p){vec2 e=vec2(.002,0.);return normalize(vec3(field(p+e.xyy)-field(p-e.xyy),field(p+e.yxy)-field(p-e.yxy),field(p+e.yyx)-field(p-e.yyx)));}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*uResolution)/min(uResolution.x,uResolution.y);
 vec3 ro=vec3(0.,0.,2.8),rd=normalize(vec3(uv,-1.7));
 ro.xz=rot(uRotation.y)*ro.xz;rd.xz=rot(uRotation.y)*rd.xz;
 ro.yz=rot(uRotation.x)*ro.yz;rd.yz=rot(uRotation.x)*rd.yz;
 float travel=0.,d=0.;bool hit=false;vec3 p=ro;
 for(int i=0;i<76;i++){p=ro+rd*travel;d=field(p);if(d<.0015){hit=true;break;}travel+=max(d*.72,.002);if(travel>5.)break;}
 vec3 col=vec3(.018,.02,.034);
 float halo=exp(-abs(length(uv)-.39)*11.)*.025;
 col+=mix(uA,uB,.5)*halo;
 if(hit){
  vec3 n=normalAt(p),light=normalize(vec3(-.55,.82,1.1));
  float diff=max(dot(n,light),0.);
  float fres=pow(1.-max(dot(n,-rd),0.),2.0);
  float flowLine=.5+.5*sin(p.x*4.0+p.y*5.2-p.z*3.4+uTime*.25);
  vec3 base=mix(uA,uB,smoothstep(-.55,.65,p.y+flowLine*.3));
  base=mix(base,uC,smoothstep(-.25,.8,p.x*.75+p.z*.55));
  float explore=uTraits.x,save=uTraits.y,connect=uTraits.z,community=uTraits.w;
  base=mix(base,vec3(.18,.88,.86),explore*.18);
  base=mix(base,vec3(1.,.49,.72),save*.16);
  base=mix(base,vec3(.52,.62,1.),connect*.16);
  base=mix(base,vec3(1.,.68,.34),community*.18);
  col=base*(.24+.88*diff)+uC*fres*.58;
  // Translucent-looking internal strata and moving color currents.
  float strata=.5+.5*sin(p.y*12.0+p.x*5.0+uTime*(.32+explore*.2));
  col=mix(col,col*(.68+.42*strata)+uB*.12,smoothstep(.15,.95,strata));
  float inner=exp(-abs(length(p)-.38)*12.0);
  col+=mix(uB,uC,flowLine)*inner*(.10+save*.08);
  col+=uB*pow(max(dot(reflect(-light,n),-rd),0.),22.)*.38;
  col+=mix(uB,uC,.5)*fres*.28;
  float edge=pow(1.-max(dot(n,-rd),0.),3.2);
  col+=uA*edge*.16;
 }
 float grain=fract(sin(dot(floor(gl_FragCoord.xy/3.),vec2(127.1,311.7)))*43758.5453);
 col+=vec3(.5,.65,1.)*step(.998,grain)*(.15+.2*sin(uTime*2.+grain*9.));
 col=col/(1.+col*.38);col=pow(max(col,0.),vec3(.92));
 gl_FragColor=vec4(col,1.);
}`;
function compile(kind,source){const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)||"Shader compile error");return s;}
function init(){
 if(!canvas)return;
 try{
  gl=canvas.getContext("webgl",{alpha:false,antialias:false,powerPreference:"low-power",depth:false,stencil:false,preserveDrawingBuffer:false});
  if(!gl)throw new Error("WebGL unavailable");
  program=gl.createProgram();gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||"Program link error");
  gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(program,"aPosition");gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  ["uResolution","uTime","uRotation","uPulse","uTouch","uTouchPulse","uTraits","uA","uB","uC"].forEach(name=>uniforms[name]=gl.getUniformLocation(program,name));
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();cancelAnimationFrame(raf);raf=0;gl=null;if(fallback)fallback.hidden=false;},{passive:false});
  if(fallback)fallback.hidden=true;
  resize();if(!started){started=true;raf=requestAnimationFrame(draw);}
 }catch(err){console.warn("[Finder Entity] WebGL fallback:",err);if(fallback)fallback.hidden=false;}
}
function resize(){if(!gl||!canvas)return;const rect=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.15),w=Math.max(1,Math.floor(rect.width*dpr)),h=Math.max(1,Math.floor(rect.height*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}}
function draw(now){
 if(!gl||document.hidden||!screen.classList.contains("active")){raf=0;return;}
 raf=requestAnimationFrame(draw);if(now-lastFrame<33)return;lastFrame=now;resize();
 const palette=palettes[data.type],traits=normalizedTraits();
 gl.useProgram(program);
 gl.uniform2f(uniforms.uResolution,canvas.width,canvas.height);
 gl.uniform1f(uniforms.uTime,now*.001);
 rotX+=(targetX-rotX)*.045;rotY+=(targetY-rotY)*.045;
 gl.uniform2f(uniforms.uRotation,rotX,rotY);
 gl.uniform1f(uniforms.uPulse,reaction);
 gl.uniform2f(uniforms.uTouch,touch[0],touch[1]);
 gl.uniform1f(uniforms.uTouchPulse,touchPulse);
 gl.uniform4f(uniforms.uTraits,traits[0],traits[1],traits[2],traits[4]||0);
 gl.uniform3fv(uniforms.uA,palette[0]);gl.uniform3fv(uniforms.uB,palette[1]);gl.uniform3fv(uniforms.uC,palette[2]);
 gl.drawArrays(gl.TRIANGLES,0,6);
 reaction*=.975;touchPulse*=.955;
}
function persistType(next){if(!palettes[next])return;data.type=next;typeButtons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.entityType===next)));screen.querySelector("#entity-type-label").textContent=labels[next];reaction=Math.max(reaction,.55);persist();}
function manualTouch(x=.5,y=.5){touch=[x,y];touchPulse=1;reaction=1;data.lastEvent="Личное взаимодействие";data.lastAt=Date.now();setStatus("Откликнулась");persist();}
typeButtons.forEach(b=>b.addEventListener("click",()=>persistType(b.dataset.entityType)));
action?.addEventListener("click",()=>manualTouch());
canvas?.addEventListener("pointerdown",e=>{drag=true;moved=false;lastX=e.clientX;lastY=e.clientY;const r=canvas.getBoundingClientRect();touch=[clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1)];touchPulse=1;canvas.setPointerCapture?.(e.pointerId);});
canvas?.addEventListener("pointermove",e=>{if(!drag)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;if(Math.abs(dx)+Math.abs(dy)>3)moved=true;targetY+=dx*.008;targetX=clamp(targetX+dy*.008,-.8,.8);lastX=e.clientX;lastY=e.clientY;});
["pointerup","pointercancel","lostpointercapture"].forEach(n=>canvas?.addEventListener(n,()=>{drag=false;}));
canvas?.addEventListener("click",()=>{if(!moved)manualTouch(touch[0],touch[1]);moved=false;});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&screen.classList.contains("active")&&gl&&!raf)raf=requestAnimationFrame(draw);});
const observer=new MutationObserver(()=>{if(screen.classList.contains("active")){if(!gl)init();else if(!raf)raf=requestAnimationFrame(draw);}else{cancelAnimationFrame(raf);raf=0;}});
observer.observe(screen,{attributes:true,attributeFilter:["class"]});
window.addEventListener("resize",resize,{passive:true});
typeButtons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.entityType===data.type)));
screen.querySelector("#entity-type-label").textContent=labels[data.type];
setStatus(data.events?"Сформирована опытом":"Начальная форма");
if(screen.classList.contains("active"))init();
})();