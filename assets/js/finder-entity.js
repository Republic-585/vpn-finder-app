(()=>{"use strict";
const screen=document.getElementById("screen-entity");
const canvas=screen?.querySelector("#finder-entity-canvas");
if(!screen||!canvas)return;

// A single continuous body with a cool, mineral-water palette.
let palette=[ [.075,.34,.43], [.28,.66,.70], [.80,.87,.96] ];
let aiGlow=.35,brainRequestAt=0,brainRequestId=0,brainStatusTimer=0,brainOpenRequested=false;
const BRAIN_COOLDOWN_MS=30_000;
const brainStatus=document.getElementById("entity-ai-status");
function setBrainStatus(state,label,resetToOnline=false){
 if(!brainStatus)return;
 brainStatus.dataset.state=state;
 brainStatus.textContent=label;
 brainStatus.hidden=false;
 clearTimeout(brainStatusTimer);
 if(resetToOnline)brainStatusTimer=setTimeout(()=>setBrainStatus("online","ИИ на связи"),3200);
}
const ENTITY_BRAIN_URL="https://januqesxribuqzmmmdun.supabase.co/functions/v1/entity-brain";
let gl=null,program=null,uniforms={},raf=0,lastFrame=0;
let morph=[0,0,0,0],targetMorph=[0,0,0,0],pulse=0,lastFrameTime=0,morphUntil=0;
let rotation=[0,0],targetRotation=[0,0],pointer=null,dragged=false;
const vertex="attribute vec2 aPosition;void main(){gl_Position=vec4(aPosition,0.0,1.0);}";
const fragment=`precision highp float;
uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uA;uniform vec3 uB;uniform vec3 uC;
uniform vec4 uMorph;uniform float uPulse;uniform float uGlow;uniform vec2 uRotation;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float field(vec3 p){
 float t=uTime;
 vec3 q=p;
 // One continuous organic membrane, never a torus or separate lobes.
 q.xz=rot(.22+sin(t*.10)*.045)*q.xz;
 q.yz=rot(-.12+cos(t*.08)*.035)*q.yz;
 q.xy=rot(t*.075)*q.xy;
 float r=max(length(q),.0001);
 float az=atan(q.y,q.x);
 float el=acos(clamp(q.z/r,-1.0,1.0));
 float waveA=sin(az+uMorph.w*.55)*sin(el);
 float waveB=cos(2.0*az-uMorph.w*.7)*sin(el)*sin(el);
 float waveC=cos(2.0*el+uMorph.w*.35);
 float waveD=sin(az*1.5+el*2.0+t*.12);
 float asymmetry=sin(az*.85+uMorph.w*.4)*sin(el*.8);
 float breathing=.012*sin(az*2.0-t*.22)+.008*sin(el*3.0+t*.16);
 // Uneven radial deformation creates a visibly changing soft body, never a hollow ring.
 float naturalShape=.045*waveA+.032*waveB+.026*waveC+.018*asymmetry;
 float globalShape=.205*uMorph.x*waveA+.175*uMorph.y*waveB+.145*uMorph.z*waveC+.075*uMorph.x*asymmetry;
 float livingRipple=.016*waveD+.008*sin(az*3.0-el*2.0+t*.19);
 float pulseShape=uPulse*.035*(.5+.5*sin(az*2.0+el*2.0+uMorph.w));
 float radius=max(.17,.365+breathing+naturalShape+globalShape+livingRipple+pulseShape);
 return r-radius;
}
vec3 normalAt(vec3 p){
 vec2 e=vec2(.0028,0.);
 return normalize(vec3(field(p+e.xyy)-field(p-e.xyy),field(p+e.yxy)-field(p-e.yxy),field(p+e.yyx)-field(p-e.yyx)));
}
float hash31(vec3 p){
 p=fract(p*.1031);
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float noise3(vec3 x){
 vec3 i=floor(x),f=fract(x);
 f=f*f*(3.0-2.0*f);
 float a=hash31(i),b=hash31(i+vec3(1.,0.,0.));
 float c=hash31(i+vec3(0.,1.,0.)),d=hash31(i+vec3(1.,1.,0.));
 float e=hash31(i+vec3(0.,0.,1.)),f1=hash31(i+vec3(1.,0.,1.));
 float g=hash31(i+vec3(0.,1.,1.)),h=hash31(i+vec3(1.,1.,1.));
 return mix(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),
            mix(mix(e,f1,f.x),mix(g,h,f.x),f.y),f.z);
}
float softNoise(vec3 p){
 return .58*noise3(p)+.28*noise3(p*2.03+7.1)+.14*noise3(p*4.07-3.4);
}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*uResolution)/min(uResolution.x,uResolution.y);
 vec3 ro=vec3(0.,0.,2.45),rd=normalize(vec3(uv,-1.72));
 float travel=0.,d=0.;bool hit=false;vec3 p=ro;
 for(int i=0;i<72;i++){
  p=ro+rd*travel;d=field(p);
  if(d<.0012){hit=true;break;}
  travel+=max(d*.62,.0012);
  if(travel>4.8)break;
 }
 if(!hit){gl_FragColor=vec4(0.);return;}
 vec3 n=normalAt(p),view=normalize(ro-p);
 vec3 key=normalize(vec3(-.48,.78,1.15));
 float diffuse=max(dot(n,key),0.);
 float facing=max(dot(n,view),0.);
 float fresnel=pow(1.0-facing,2.25);
 float sweep=.5+.5*sin(p.y*2.2-p.x*1.5+p.z*1.2+uTime*.13);
 float ringAngle=atan(p.y,p.x);
 float colorFlow=.5+.5*sin(ringAngle-uTime*.19);
 vec3 body=mix(uA,uB,smoothstep(.02,.98,colorFlow));
 body=mix(body,uC,.5+.5*sin(ringAngle+uTime*.19)*.22);

 // Fine, low-contrast nacre grain: visible only in the light, never as noisy speckles.
 float grain=softNoise(p*vec3(76.,92.,76.)+vec3(uTime*.012,0.,uTime*.009));
 float micro=softNoise(p*vec3(148.,162.,148.)-vec3(0.,uTime*.008,0.));
 float grainMask=smoothstep(.12,.88,diffuse+.16*fresnel);
 body*=.982+.035*(grain-.5)*grainMask;
 body+=vec3(.018,.032,.045)*(micro-.5)*grainMask;

 // Pearlescent interference shifts gently from aqua to opal-violet with viewing angle.
 float film=.5+.5*sin(2.4*facing+p.x*1.15-p.y*.72+p.z*.88+uTime*.045);
 vec3 pearl=mix(vec3(.72,.91,.94),vec3(.76,.72,.91),film);
 body=mix(body,pearl,.13+.10*sweep);
 float broadSpec=pow(max(dot(reflect(-key,n),view),0.),10.0);
 float satinSpec=pow(max(dot(reflect(-key,n),view),0.),24.0);

 // Subsurface light and delicate inner filaments remain embedded in the single body.
 float backLight=pow(max(dot(-n,key),0.),1.7);
 float depthTint=exp(-abs(length(p)-.39)*4.0);
 float filaments=.5+.5*sin(p.x*5.2+p.y*3.8-p.z*4.6+uTime*.11);
 filaments*=.5+.5*sin(p.z*3.7-p.y*4.4+p.x*2.8-uTime*.08);
 float innerVeil=smoothstep(.58,.94,filaments)*depthTint;
 vec3 color=body*(.43+.58*diffuse);
 color+=mix(uB,uC,.42)*backLight*.13;
 color+=mix(vec3(.36,.78,.82),vec3(.58,.54,.82),film)*fresnel*.23;
 color+=vec3(.72,.91,.96)*broadSpec*.19;
 color+=vec3(.82,.88,1.0)*satinSpec*.10;
 color+=mix(uB,uC,.36)*innerVeil*.095;
 color+=mix(uB,uC,.5)*depthTint*.045;
 color+=mix(uB,uC,.5)*uGlow*.035;
 color=color/(1.0+color*.19);
 color=pow(max(color,0.0),vec3(.96));
 float alpha=.90+.10*fresnel;
 gl_FragColor=vec4(color,alpha);
}`;
function compile(kind,source){
 const shader=gl.createShader(kind);gl.shaderSource(shader,source);gl.compileShader(shader);
 if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader)||"Shader compile error");
 return shader;
}
function resize(){
 if(!gl)return;
 const rect=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.35);
 const w=Math.max(1,Math.floor(rect.width*dpr)),h=Math.max(1,Math.floor(rect.height*dpr));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
}
function draw(now){
 if(!gl||document.hidden||!screen.classList.contains("active")){raf=0;return;}
 raf=requestAnimationFrame(draw);
 if(now-lastFrame<33)return;
 const dt=Math.min(.08,(now-(lastFrameTime||now))*.001);lastFrameTime=now;
 if(now>morphUntil)targetMorph=[0,0,0,0];
 for(let i=0;i<4;i++)morph[i]+=(targetMorph[i]-morph[i])*(1-Math.exp(-dt*2.35));
 for(let i=0;i<2;i++)rotation[i]+=(targetRotation[i]-rotation[i])*(1-Math.exp(-dt*7.5));
 pulse=Math.max(0,pulse-dt*.48);
 lastFrame=now;resize();
 gl.useProgram(program);
 gl.uniform2f(uniforms.uResolution,canvas.width,canvas.height);
 gl.uniform1f(uniforms.uTime,now*.001);
 gl.uniform3fv(uniforms.uA,palette[0]);gl.uniform3fv(uniforms.uB,palette[1]);gl.uniform3fv(uniforms.uC,palette[2]);
 gl.uniform4fv(uniforms.uMorph,morph);gl.uniform1f(uniforms.uPulse,pulse);gl.uniform1f(uniforms.uGlow,aiGlow);
 gl.uniform2fv(uniforms.uRotation,rotation);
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
  ["uResolution","uTime","uA","uB","uC","uMorph","uPulse","uGlow","uRotation"].forEach(name=>uniforms[name]=gl.getUniformLocation(program,name));
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  resize();if(!raf)raf=requestAnimationFrame(draw);
 }catch(error){console.warn("[Finder Entity] Renderer unavailable:",error);canvas.hidden=true;}
}

function applyBrainCommand(command){
 if(!command||typeof command!=="object")return;
 const intensity=Math.max(.78,Math.min(1,Number(command.intensity)||.85));
 aiGlow=Math.max(.68,Math.min(1,Number(command.glow)||.82));
 const mood=String(command.mood||"").toLowerCase();
 const palettes={
  delighted_curiosity:[[.26,.82,.67],[.22,.84,.78],[.26,.72,.94]],
  curious:[[.28,.82,.72],[.24,.78,.9],[.58,.72,.96]],
  calm:[[.66,.82,.84],[.48,.78,.8],[.72,.76,.9]],
  playful:[[.56,.68,.94],[.42,.82,.86],[.8,.66,.92]],
  attentive:[[.3,.7,.9],[.28,.82,.78],[.64,.78,.92]]
 };
 if(palettes[mood])palette=palettes[mood];
 const motion=String(command.motion||"").toLowerCase();
 // AI-selected motion controls the complete body's morphology.
 const shapes=[[1,-.92,.88,.35],[-.94,1,-.82,1.15],[.96,.94,1,2.1],[-1,-.86,.94,2.8],[1,-1,-.92,4.0],[-.9,.92,1,5.1]];
 let shapeIndex=0;
 if(/stretch|elongat|length|вытян/.test(motion))shapeIndex=0;
 else if(/bend|curve|lean|изгиб/.test(motion))shapeIndex=1;
 else if(/expand|bloom|open|расшир/.test(motion))shapeIndex=2;
 else if(/fold|curl|coil|сверн/.test(motion))shapeIndex=3;
 else if(/wave|flow|ripple|вол|тек/.test(motion))shapeIndex=4;
 else if(/twist|turn|spiral|скрут/.test(motion))shapeIndex=5;
 else shapeIndex=Math.abs(mood.split("").reduce((n,c)=>n+c.charCodeAt(0),0))%shapes.length;
 const shape=shapes[shapeIndex];
 targetMorph=[shape[0]*intensity,shape[1]*intensity,shape[2],shape[3]];
 morphUntil=performance.now()+6200;
 pulse=Math.max(pulse,1);
}
async function askEntityBrain(eventName){
 const initData=window.Telegram?.WebApp?.initData;
 const now=Date.now();
 if(!initData){setBrainStatus("error","Нет связи с Telegram");return;}
 if(eventName==="user_opened_entity"&&brainOpenRequested)return;
 if(now-brainRequestAt<BRAIN_COOLDOWN_MS)return;
 if(eventName==="user_opened_entity")brainOpenRequested=true;
 setBrainStatus("loading",eventName==="user_touched_entity"?"ИИ анализирует касание…":"Проверяю связь с ИИ…");
 brainRequestAt=now;
 const requestId=++brainRequestId;
 try{
  const response=await fetch(ENTITY_BRAIN_URL,{
   method:"POST",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({initData,event:eventName})
  });
  if(response.status===429){
   if(requestId===brainRequestId)setBrainStatus("online","ИИ бережёт ресурс");
   return;
  }
  if(!response.ok)throw new Error("Entity brain HTTP "+response.status);
  const payload=await response.json();
  if(requestId!==brainRequestId||!screen.classList.contains("active"))return;
  if(payload?.ok!==true||!payload.command||typeof payload.command.motion!=="string")throw new Error("Invalid AI command payload");
  applyBrainCommand(payload.command);
  setBrainStatus("success",eventName==="user_touched_entity"?"ИИ изменил форму":"ИИ на связи",true);
 }catch(error){
  console.warn("[Finder Entity] AI reaction unavailable; local animation remains active.",error);
  if(requestId===brainRequestId)setBrainStatus("error","ИИ не ответил");
 }
}
function touchMorph(){
 // Immediate visible whole-body change while the AI chooses its own motion.
 const shapes=[[1,-.92,.88,.35],[-.94,1,-.82,1.15],[.96,.94,1,2.1],[-1,-.86,.94,2.8],[1,-1,-.92,4.0],[-.9,.92,1,5.1]];
 const shape=shapes[Math.floor(Math.random()*shapes.length)];
 targetMorph=[shape[0],shape[1],shape[2],shape[3]];
 morphUntil=performance.now()+6200;
 pulse=1;
 aiGlow=Math.max(aiGlow,.82);
 // No greeting text and no haptic feedback on the entity screen.
}
// Drag with one finger/mouse to rotate the entire continuous body.
// A stationary tap still triggers the existing random soft deformation.
screen.addEventListener("pointerdown",event=>{
 if(!screen.classList.contains("active")||event.isPrimary===false)return;
 pointer={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY};
 dragged=false;
 try{screen.setPointerCapture(event.pointerId);}catch(_){}
},{passive:true});
screen.addEventListener("pointermove",event=>{
 if(!pointer||event.pointerId!==pointer.id)return;
 const dx=event.clientX-pointer.lastX,dy=event.clientY-pointer.lastY;
 if(Math.abs(event.clientX-pointer.x)+Math.abs(event.clientY-pointer.y)>5)dragged=true;
 if(dragged){
  targetRotation[0]+=dx*.012;
  targetRotation[1]+=dy*.012;
  targetRotation[1]=Math.max(-1.15,Math.min(1.15,targetRotation[1]));
 }
 pointer.lastX=event.clientX;pointer.lastY=event.clientY;
},{passive:true});
function finishPointer(event){
 if(!pointer||event.pointerId!==pointer.id)return;
 if(!dragged){touchMorph();askEntityBrain("user_touched_entity");}
 pointer=null;dragged=false;
}
screen.addEventListener("pointerup",finishPointer,{passive:true});
screen.addEventListener("pointercancel",event=>{if(pointer?.id===event.pointerId){pointer=null;dragged=false;}},{passive:true});
screen.addEventListener("contextmenu",event=>event.preventDefault());
const observer=new MutationObserver(()=>{
 if(screen.classList.contains("active")){if(!gl)init();else if(!raf)raf=requestAnimationFrame(draw);askEntityBrain("user_opened_entity");}
 else{cancelAnimationFrame(raf);raf=0;pointer=null;}
});
observer.observe(screen,{attributes:true,attributeFilter:["class"]});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&screen.classList.contains("active")&&gl&&!raf)raf=requestAnimationFrame(draw);});
window.addEventListener("resize",resize,{passive:true});
if(screen.classList.contains("active"))init();
})();