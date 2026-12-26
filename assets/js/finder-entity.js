(()=>{"use strict";
const screen=document.getElementById("screen-entity");
if(!screen)return;
const canvas=screen.querySelector("#finder-entity-canvas");
const fallback=screen.querySelector(".entity-stage-fallback");
const typeButtons=[...screen.querySelectorAll("[data-entity-type]")];
const nameNode=screen.querySelector("#entity-name");
const stateNode=screen.querySelector("#entity-state");
const memoryNode=screen.querySelector("#entity-memory-value");
const action=screen.querySelector("#entity-react");
const palettes={
 flow:[[.47,.34,.92],[.16,.82,.91],[.78,.57,1]],
 pulse:[[.98,.34,.55],[1,.55,.28],[.62,.35,.98]],
 core:[[.35,.61,1],[.48,.78,.95],[.72,.56,1]],
 wave:[[.12,.78,.78],[.34,.53,1],[.69,.55,.96]]
};
const labels={flow:"FLOW",pulse:"PULSE",core:"CORE",wave:"WAVE"};
let type="flow",gl=null,program=null,uniforms={},raf=0,started=false,drag=false,moved=false,lastX=0,lastY=0,rotX=0,rotY=0,targetX=0,targetY=0,pulse=0,events=0,lastReaction="Ожидает взаимодействия",lastFrame=0;
try{const saved=JSON.parse(localStorage.getItem("finder-entity-prototype")||"{}");if(palettes[saved.type])type=saved.type;events=Number(saved.events)||0;}catch(_){}
const vertex="attribute vec2 aPosition;void main(){gl_Position=vec4(aPosition,0.0,1.0);}";
const fragment=`precision highp float;
uniform vec2 uResolution;uniform float uTime;uniform vec2 uRotation;uniform float uPulse;uniform vec3 uA;uniform vec3 uB;uniform vec3 uC;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float sdTorus(vec3 p,vec2 t){return length(vec2(length(p.xz)-t.x,p.y))-t.y;}
float field(vec3 p){
 float n=sin(p.x*5.2+uTime*.52)*sin(p.y*4.4-uTime*.36)*sin(p.z*4.8+uTime*.28);
 float r=.66+.055*n+.035*sin(p.y*8.0+uTime*.6)+uPulse*.12*exp(-length(p)*2.0);
 float body=length(p)-r;
 vec3 q=p;q.xz=rot(.85+uTime*.13)*q.xz;q.xy=rot(.35+uTime*.08)*q.xy;
 float ring=sdTorus(q,vec2(.91,.014+uPulse*.012));
 return min(body,ring);
}
vec3 normalAt(vec3 p){vec2 e=vec2(.002,0.);return normalize(vec3(field(p+e.xyy)-field(p-e.xyy),field(p+e.yxy)-field(p-e.yxy),field(p+e.yyx)-field(p-e.yyx)));}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*uResolution)/min(uResolution.x,uResolution.y);
 vec3 ro=vec3(0.,0.,3.1),rd=normalize(vec3(uv,-1.65));
 ro.xz=rot(uRotation.y)*ro.xz;rd.xz=rot(uRotation.y)*rd.xz;
 ro.yz=rot(uRotation.x)*ro.yz;rd.yz=rot(uRotation.x)*rd.yz;
 float t=0.,d=0.;bool hit=false;vec3 p;
 for(int i=0;i<64;i++){p=ro+rd*t;d=field(p);if(d<.0015){hit=true;break;}t+=d*.72;if(t>6.)break;}
 vec3 col=vec3(.025,.025,.04);
 float vignette=1.-smoothstep(.35,1.35,length(uv));col*=vignette;
 float halo=exp(-abs(length(uv)-.39)*12.)*.035;col+=mix(uA,uB,.5)*halo;
 if(hit){
  vec3 n=normalAt(p),light=normalize(vec3(-.6,.8,1.2));
  float diff=max(dot(n,light),0.);
  float fres=pow(1.-max(dot(n,-rd),0.),2.2);
  float bands=.5+.5*sin(p.y*5.0+p.x*3.0+uTime*.24);
  vec3 base=mix(uA,uB,smoothstep(-.65,.65,p.y+bands*.22));
  base=mix(base,uC,smoothstep(.15,.9,p.x*.6+p.z*.5));
  col=base*(.22+.9*diff)+uC*fres*.8;
  col+=uB*pow(max(dot(reflect(-light,n),-rd),0.),18.)*.55;
  col+=uA*exp(-abs(d)*25.)*.14;
  float rim=pow(1.-max(dot(n,-rd),0.),4.);col+=mix(uB,uC,.5)*rim*.42;
 }
 // Sparse glints around the entity.
 float grain=fract(sin(dot(floor(gl_FragCoord.xy/3.),vec2(127.1,311.7)))*43758.5453);
 float sparkle=step(.997,grain)*(1.-smoothstep(.2,.9,length(uv)))*(.25+.35*sin(uTime*2.+grain*9.));
 col+=vec3(.55,.65,1.)*sparkle;
 col=col/(1.+col*.42);col=pow(max(col,0.),vec3(.92));
 gl_FragColor=vec4(col,1.);
}`;
function shader(kind,source){const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)||"Shader compile error");return s;}
function init(){
 if(!canvas)return;
 try{
  gl=canvas.getContext("webgl",{alpha:false,antialias:false,powerPreference:"low-power",depth:false,stencil:false,preserveDrawingBuffer:false});
  if(!gl)throw new Error("WebGL unavailable");
  program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||"Program link error");
  gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(program,"aPosition");gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();cancelAnimationFrame(raf);gl=null;fallback.hidden=false;},{passive:false});
  fallback.hidden=true;resize();if(!started){started=true;raf=requestAnimationFrame(draw);}
 }catch(err){console.warn("[Finder Entity] WebGL fallback:",err);fallback.hidden=false;}
}
function resize(){if(!gl||!canvas)return;const rect=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.35),w=Math.max(1,Math.floor(rect.width*dpr)),h=Math.max(1,Math.floor(rect.height*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}}
function draw(now){if(!gl||document.hidden||!screen.classList.contains("active")){raf=0;return;}raf=requestAnimationFrame(draw);if(now-lastFrame<30)return;lastFrame=now;resize();const p=palettes[type];gl.useProgram(program);gl.uniform2f(uniforms.uResolution,canvas.width,canvas.height);gl.uniform1f(uniforms.uTime,now*.001);rotX+=(targetX-rotX)*.055;rotY+=(targetY-rotY)*.055;gl.uniform2f(uniforms.uRotation,rotX,rotY);pulse*=.94;gl.uniform1f(uniforms.uPulse,pulse);gl.uniform3fv(uniforms.uA,p[0]);gl.uniform3fv(uniforms.uB,p[1]);gl.uniform3fv(uniforms.uC,p[2]);gl.drawArrays(gl.TRIANGLES,0,6);}
function save(){try{localStorage.setItem("finder-entity-prototype",JSON.stringify({type,events}));}catch(_){}}
function selectType(next){if(!palettes[next])return;type=next;typeButtons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.entityType===type)));screen.querySelector("#entity-type-label").textContent=labels[type];pulse=Math.max(pulse,.6);save();}
function react(){pulse=1.0;events++;lastReaction="Сущность отреагировала на прикосновение";memoryNode.textContent=lastReaction;stateNode.textContent="Активна";action.textContent="Сущность откликнулась";window.setTimeout(()=>{if(action.isConnected)action.textContent="Коснуться сущности";},1300);save();}
typeButtons.forEach(b=>b.addEventListener("click",()=>selectType(b.dataset.entityType)));
action?.addEventListener("click",react);
canvas?.addEventListener("pointerdown",e=>{drag=true;moved=false;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture?.(e.pointerId);});
canvas?.addEventListener("pointermove",e=>{if(!drag)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;if(Math.abs(dx)+Math.abs(dy)>3)moved=true;targetY+=dx*.009;targetX=Math.max(-.85,Math.min(.85,targetX+dy*.009));lastX=e.clientX;lastY=e.clientY;});
["pointerup","pointercancel","lostpointercapture"].forEach(n=>canvas?.addEventListener(n,()=>{drag=false;}));
canvas?.addEventListener("click",()=>{if(!moved)react();moved=false;});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&screen.classList.contains("active")&&gl&&!raf)raf=requestAnimationFrame(draw);});
const observer=new MutationObserver(()=>{if(screen.classList.contains("active")){if(!gl)init();else if(!raf)raf=requestAnimationFrame(draw);}else{cancelAnimationFrame(raf);raf=0;}});
observer.observe(screen,{attributes:true,attributeFilter:["class"]});
window.addEventListener("resize",resize,{passive:true});
selectType(type);
if(screen.classList.contains("active"))init();
})();