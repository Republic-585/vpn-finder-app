(()=>{"use strict";
const screen=document.getElementById("screen-entity");
const canvas=screen?.querySelector("#finder-entity-canvas");
if(!screen||!canvas)return;

// A single continuous organic plasma body with living internal light.
let palette=[ [.035,.18,.28], [.12,.72,.78], [.42,.28,.82] ];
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
const RING_CENTER=[.25,-.08],REST_POSITION=[-.21,.12,0];
let bodyPosition=[...REST_POSITION],orbitState=null;
const vertex="attribute vec2 aPosition;void main(){gl_Position=vec4(aPosition,0.0,1.0);}";
const fragment=`precision highp float;
uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uA;uniform vec3 uB;uniform vec3 uC;
uniform vec4 uMorph;uniform float uPulse;uniform float uGlow;uniform vec2 uRotation;
uniform vec3 uBodyPosition;uniform vec4 uOrbit;uniform float uBodyScale;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float bodyField(vec3 p){
 float t=uTime;
 // Rotate one continuous volume; all shape changes use smooth, low-frequency fields.
 vec3 q=p-uBodyPosition;
 q.xz=rot(uRotation.x)*q.xz;
 q.yz=rot(uRotation.y)*q.yz;
 q.xy=rot(uOrbit.x+1.5707963*uOrbit.w)*q.xy;
 // No autonomous spin: pointer rotation controls the body's orientation directly.
 float r=max(length(q),.0001);
 vec3 d=q/r;
 // Cartesian harmonics avoid angular seams and fractional-frequency pinching.
 // Directional, low-frequency volume gives the body a persistent organic identity.
 // Broad Gaussian shoulders blend into the same surface; there are no separate lobes.
 float shoulderA=exp(-dot(d-vec3(.62,.24,.18),d-vec3(.62,.24,.18))*2.15);
 float shoulderB=exp(-dot(d-vec3(-.48,-.30,.22),d-vec3(-.48,-.30,.22))*2.7);
 float waveA=d.y*(.55+.45*d.x);
 float waveB=d.x*d.z*1.6+d.x*.35;
 float waveC=d.z*d.z-d.x*d.x*.35-d.y*d.y*.65;
 float waveD=d.x*d.y*d.z*2.0;
 float asymmetry=.72*d.x+.38*d.z+.22*d.y*d.z;
 float breathing=.0045*sin(d.y*1.15-t*.13)+.0035*sin(d.x*.95+d.z*.8+t*.10);
 float slowDrift=.004*sin(d.x*.75+d.y*.6+t*.09)+.003*cos(d.z*.7-d.y*.5-t*.075);
 // Directional base profile creates a coherent asymmetric body instead of a round sphere.
 float baseProfile=.345+.052*d.x-.031*d.y+.024*d.z
   +.018*d.x*d.y-.014*d.y*d.z;
 float naturalShape=.027*asymmetry+.020*shoulderA-.015*shoulderB
   +.020*waveA+.016*waveB+.012*waveC+.010*waveD+slowDrift;
 // Touch redistributes volume in several directions; no single axis can create a pill.
 float globalShape=.052*uMorph.x*waveA+.047*uMorph.y*waveB
   +.043*uMorph.z*waveC+.038*uMorph.w*waveD;
 float livingRipple=.0035*waveD+.0025*sin(d.x*1.2-d.y*.9+d.z*.8+t*.08);
 float orbitFlow=uOrbit.y*uOrbit.z*(.018*d.x+.014*d.x*d.y+.010*sin(d.x*2.0+d.y*1.3+t*.2));
 float pulseShape=uPulse*.006*(.5+.5*sin(d.x*.9+d.y*.8+d.z*1.0+t*.18));
 float radius=clamp(baseProfile+breathing+naturalShape+globalShape+livingRipple+orbitFlow+pulseShape,.255,.465)*uBodyScale;
 return r-radius;
}
float ringField(vec3 p){float radial=length(p.xy-vec2(.25,-.08))-.24;return length(vec2(radial,p.z))-.014;}
float field(vec3 p){return min(bodyField(p),ringField(p));}
vec3 normalAt(vec3 p){
 vec2 e=vec2(.0018,0.);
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
 for(int i=0;i<96;i++){
  p=ro+rd*travel;d=field(p);
  if(d<.00075){hit=true;break;}
  travel+=max(d*.72,.0008);
  if(travel>4.8)break;
 }
 if(!hit){gl_FragColor=vec4(0.);return;}
 vec3 n=normalAt(p),view=normalize(ro-p);
 if(ringField(p)<bodyField(p)){
  float angle=atan(p.y+.08,p.x-.25),pulseRing=.5+.5*sin(angle*2.0-uTime*.72);
  vec3 ringColor=mix(uB,uC,.38+.42*pulseRing)*(.72+.28*max(dot(n,normalize(vec3(-.35,.72,1.0))),0.0));
  ringColor+=vec3(.08,.38,.58)*(.16+.18*pulseRing);
  gl_FragColor=vec4(pow(max(ringColor,0.0),vec3(.88)),.94);return;
 }
 vec3 key=normalize(vec3(-.48,.78,1.15));
 float diffuse=max(dot(n,key),0.);
 float facing=max(dot(n,view),0.);
 float fresnel=pow(1.0-facing,2.25);
 // Organic plasma: layered subsurface energy, not a pearlescent hard shell.
 float depth=clamp(1.0-length(p)*.92,0.0,1.0);
 float flowA=.5+.5*sin(p.x*3.1-p.y*2.4+p.z*2.7-uTime*.22);
 float flowB=.5+.5*sin(p.z*3.8+p.y*2.1-p.x*1.7+uTime*.17);
 float flowC=.5+.5*sin(p.x*1.8+p.y*3.2+p.z*2.4-uTime*.13);
 float plasmaFlow=smoothstep(.12,.9,.42*flowA+.34*flowB+.24*flowC);
 vec3 deep=mix(vec3(.012,.035,.095),uA,.42);
 vec3 cyan=uB;
 vec3 violet=uC;
 vec3 rose=mix(uC,vec3(.86,.24,.52),.42);
 vec3 body=mix(deep,cyan,smoothstep(.05,.88,plasmaFlow));
 body=mix(body,violet,smoothstep(.48,.96,flowB)*.58);
 body=mix(body,rose,smoothstep(.76,.99,flowC)*.22);
 float rim=pow(1.0-facing,1.45);
 float broadSpec=pow(max(dot(reflect(-key,n),view),0.),5.0);
 float current1=.5+.5*sin(p.x*7.0-p.y*4.4+p.z*5.2-uTime*.31);
 float current2=.5+.5*sin(p.z*6.2+p.y*5.1-p.x*4.3+uTime*.24);
 float currents=smoothstep(.58,.94,current1*.56+current2*.44);
 float innerCore=exp(-length(p*vec3(1.0,1.12,.92))*3.25);
 float innerGlow=innerCore*(.45+.55*plasmaFlow);
 float subsurface=depth*(.35+.65*flowC);
 vec3 color=body*(.34+.42*diffuse);
 color+=mix(cyan,violet,flowB)*currents*.22;
 color+=mix(cyan,rose,flowC)*subsurface*.18;
 color+=mix(violet,cyan,flowA)*innerGlow*.42;
 color+=mix(cyan,violet,rim)*fresnel*.42;
 color+=vec3(.38,.88,1.0)*broadSpec*.16;
 color+=vec3(.08,.38,.55)*uGlow*.10;
 color+=vec3(.08,.34,.48)*innerCore*.18;
 color=color/(1.0+color*.12);
 color=pow(max(color,0.0),vec3(.88));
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
 const rect=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.8);
 const w=Math.max(1,Math.floor(rect.width*dpr)),h=Math.max(1,Math.floor(rect.height*dpr));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
}
function draw(now){
 if(!gl||document.hidden||!screen.classList.contains("active")){raf=0;return;}
 raf=requestAnimationFrame(draw);
 if(now-lastFrame<33)return;
 const dt=Math.min(.08,(now-(lastFrameTime||now))*.001);lastFrameTime=now;
 if(now>morphUntil)targetMorph=[0,0,0,0];
 for(let i=0;i<4;i++)morph[i]+=(targetMorph[i]-morph[i])*(1-Math.exp(-dt*1.15));
 for(let i=0;i<2;i++)rotation[i]+=(targetRotation[i]-rotation[i])*(1-Math.exp(-dt*7.5));
 let orbitUniform=[0,0,0,0],bodyScale=.82;
 if(orbitState){
  const elapsed=Math.max(0,(now-orbitState.startedAt)*.001),progress=Math.max(0,Math.min(1,elapsed/orbitState.approachSeconds));
  const eased=progress*progress*(3-2*progress),orbitElapsed=Math.max(0,elapsed-orbitState.approachSeconds);
  const phase=orbitState.startAngle+orbitState.direction*orbitState.speed*orbitElapsed;
  const radius=orbitState.radius+Math.sin(orbitElapsed*.62)*orbitState.wobble;
  const destination=[RING_CENTER[0]+Math.cos(phase)*radius,RING_CENTER[1]+Math.sin(phase)*radius,0];
  bodyPosition=orbitState.origin.map((v,i)=>v+(destination[i]-v)*eased);
  orbitUniform=[phase,orbitState.wrap,orbitState.strength,1];bodyScale=.90;
 }
 pulse=Math.max(0,pulse-dt*.34);
 lastFrame=now;resize();
 gl.useProgram(program);
 gl.uniform2f(uniforms.uResolution,canvas.width,canvas.height);
 gl.uniform1f(uniforms.uTime,now*.001);
 gl.uniform3fv(uniforms.uA,palette[0]);gl.uniform3fv(uniforms.uB,palette[1]);gl.uniform3fv(uniforms.uC,palette[2]);
 gl.uniform4fv(uniforms.uMorph,morph);gl.uniform1f(uniforms.uPulse,pulse);gl.uniform1f(uniforms.uGlow,aiGlow);
 gl.uniform2fv(uniforms.uRotation,rotation);
 gl.uniform3fv(uniforms.uBodyPosition,bodyPosition);gl.uniform4fv(uniforms.uOrbit,orbitUniform);gl.uniform1f(uniforms.uBodyScale,bodyScale);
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
  ["uResolution","uTime","uA","uB","uC","uMorph","uPulse","uGlow","uRotation","uBodyPosition","uOrbit","uBodyScale"].forEach(name=>uniforms[name]=gl.getUniformLocation(program,name));
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  resize();if(!raf)raf=requestAnimationFrame(draw);
 }catch(error){console.warn("[Finder Entity] Renderer unavailable:",error);canvas.hidden=true;}
}

function startCircleOrbit(command){
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number(v)||min));
 const origin=[...bodyPosition],dx=origin[0]-RING_CENTER[0],dy=origin[1]-RING_CENTER[1],motion=String(command.motion||"").toLowerCase();
 orbitState={startedAt:performance.now(),origin,startAngle:Math.atan2(dy,dx),
  approachSeconds:clamp(command.approach_seconds,.85,2.1),radius:clamp(command.orbit_radius,.34,.48),
  speed:clamp(command.orbit_speed,.20,.82),direction:Number(command.direction)<0?-1:1,
  wrap:clamp(command.wrap_amount,.25,.95),wobble:clamp(command.orbit_wobble,.015,.085),strength:clamp(command.morph_strength,.35,.95)};
 if(/spiral|coil|спирал|виток/.test(motion))orbitState.wobble=Math.min(.10,orbitState.wobble+.025);
 const random=()=>Math.random()*1.1-.55;targetMorph=[random(),random(),random(),random()];morphUntil=performance.now()+9000;pulse=1;
}
function applyBrainCommand(command,eventName){
 if(!command||typeof command!=="object")return;
 aiGlow=Math.max(.68,Math.min(1,Number(command.glow)||.82));
 const mood=String(command.mood||"").toLowerCase();
 const palettes={delighted_curiosity:[[.035,.2,.3],[.12,.78,.78],[.48,.26,.82]],curious:[[.025,.16,.28],[.1,.66,.86],[.44,.32,.88]],calm:[[.04,.2,.28],[.16,.62,.7],[.38,.34,.72]],playful:[[.08,.16,.34],[.24,.66,.88],[.72,.28,.68]],attentive:[[.025,.18,.32],[.1,.72,.82],[.4,.28,.8]]};
 if(palettes[mood])palette=palettes[mood];
 if(eventName==="user_touched_circle"){startCircleOrbit(command);return;}
 const random=()=>Math.random()*1.1-.55;targetMorph=[random(),random(),random(),random()];morphUntil=performance.now()+4300;pulse=1;
}
async function askEntityBrain(eventName){
 const initData=window.Telegram?.WebApp?.initData;
 const now=Date.now();
 if(!initData){setBrainStatus("error","Нет связи с Telegram");return;}
 if(eventName==="user_opened_entity"&&brainOpenRequested)return;
 if(now-brainRequestAt<BRAIN_COOLDOWN_MS)return;
 if(eventName==="user_opened_entity")brainOpenRequested=true;
 setBrainStatus("loading",eventName==="user_touched_circle"?"ИИ выбирает движение…":"ИИ анализирует событие…");
 brainRequestAt=now;
 const requestId=++brainRequestId;
 try{
  const response=await fetch(ENTITY_BRAIN_URL,{
   method:"POST",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({initData,event:eventName})
  });
  if(response.status===429){
   if(requestId===brainRequestId){
    if(eventName==="user_touched_circle"){
     const variation=()=>Math.random();
     applyBrainCommand({
      mood:"curious",motion:"organic_free_orbit",
      orbit_speed:.28+variation()*.28,
      orbit_radius:.36+variation()*.07,
      wrap_amount:.42+variation()*.38,
      direction:variation()<.5?-1:1,
      approach_seconds:1.1+variation()*.65,
      orbit_wobble:.025+variation()*.035,
      morph_strength:.48+variation()*.32,
      glow:.84
     },eventName);
     setBrainStatus("online","ИИ бережёт ресурс · локальный режим");
    }else{
     touchMorph();
     setBrainStatus("online","ИИ бережёт ресурс");
    }
   }
   return;
  }
  if(!response.ok)throw new Error("Entity brain HTTP "+response.status);
  const payload=await response.json();
  if(requestId!==brainRequestId||!screen.classList.contains("active"))return;
  if(payload?.ok!==true||!payload.command||typeof payload.command.motion!=="string")throw new Error("Invalid AI command payload");
  applyBrainCommand(payload.command,eventName);
  setBrainStatus("success",eventName==="user_touched_entity"?"ИИ изменил форму":"ИИ на связи",true);
 }catch(error){
  console.warn("[Finder Entity] AI reaction unavailable; local animation remains active.",error);
  if(requestId===brainRequestId)setBrainStatus("error","ИИ не ответил");
 }
}
function touchMorph(){
 // Immediate visible whole-body change while the AI chooses its own motion.
 // Each touch creates a fresh combination of gentle, low-frequency shape fields.
 const variation=()=>Math.random()*1.25-.625;
 targetMorph=[variation(),variation(),variation(),variation()];
 morphUntil=performance.now()+4300;
 pulse=1;
 aiGlow=Math.max(aiGlow,.82);
 // No greeting text and no haptic feedback on the entity screen.
}
// Drag with one finger/mouse to rotate the entire continuous body.
// A stationary tap still triggers the existing random soft deformation.
screen.addEventListener("pointerdown",event=>{
 if(!screen.classList.contains("active")||event.isPrimary===false)return;
 const rect=screen.getBoundingClientRect(),unit=Math.min(rect.width,rect.height);
 const px=(event.clientX-rect.left-rect.width*.5)/unit,py=(rect.height*.5-(event.clientY-rect.top))/unit;
 const onCircle=Math.hypot(px-RING_CENTER[0],py-RING_CENTER[1])<.31;
 pointer={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,rotationX:targetRotation[0],rotationY:targetRotation[1],onCircle};
 dragged=false;
 try{screen.setPointerCapture(event.pointerId);}catch(_){}
},{passive:true});
screen.addEventListener("pointermove",event=>{
 if(!pointer||event.pointerId!==pointer.id)return;
 const totalX=event.clientX-pointer.x,totalY=event.clientY-pointer.y;
 if(Math.abs(totalX)+Math.abs(totalY)>5)dragged=true;
 if(dragged){
  targetRotation[0]=pointer.rotationX+totalX*.009;
  targetRotation[1]=Math.max(-1.25,Math.min(1.25,pointer.rotationY+totalY*.009));
 }
 pointer.lastX=event.clientX;pointer.lastY=event.clientY;
},{passive:true});
function finishPointer(event){
 if(!pointer||event.pointerId!==pointer.id)return;
 if(!dragged){if(pointer.onCircle)askEntityBrain("user_touched_circle");else touchMorph();}
 pointer=null;dragged=false;
}
screen.addEventListener("pointerup",finishPointer,{passive:true});
screen.addEventListener("pointercancel",event=>{if(pointer?.id===event.pointerId){pointer=null;dragged=false;}},{passive:true});
screen.addEventListener("contextmenu",event=>event.preventDefault());
const observer=new MutationObserver(()=>{
 if(screen.classList.contains("active")){if(!gl)init();else if(!raf)raf=requestAnimationFrame(draw);}
 else{cancelAnimationFrame(raf);raf=0;pointer=null;}
});
observer.observe(screen,{attributes:true,attributeFilter:["class"]});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&screen.classList.contains("active")&&gl&&!raf)raf=requestAnimationFrame(draw);});
window.addEventListener("resize",resize,{passive:true});
if(screen.classList.contains("active"))init();
})();