(() => {
  "use strict";
  const ROOT = "https://raw.githubusercontent.com/TelegramMessenger/Telegram-Android/master/TMessagesProj/src/main/assets/models/diamond_ios/";
  const stages = new WeakMap();
  let threePromise;

  function loadThree() {
    if (!threePromise) threePromise = import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js");
    return threePromise;
  }

  async function loadDiamondGeometry(THREE) {
    const response = await fetch(ROOT + "vertices.bin", { mode: "cors", cache: "force-cache" });
    if (!response.ok) throw new Error("Telegram diamond geometry unavailable");
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength % 48 !== 0) throw new Error("Invalid Telegram diamond geometry");
    const source = new Float32Array(buffer);
    const count = source.length / 12;
    if (!count || count > 100000) throw new Error("Invalid Telegram diamond vertex count");
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const surfaces = new Float32Array(count * 3);
    let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
    for (let i=0;i<count;i++) {
      const o=i*12, p=i*3;
      const x=source[o], y=source[o+1], z=source[o+2];
      positions[p]=x; positions[p+1]=y; positions[p+2]=z;
      normals[p]=source[o+4]; normals[p+1]=source[o+5]; normals[p+2]=source[o+6];
      surfaces[p]=source[o+8]; surfaces[p+1]=source[o+9]; surfaces[p+2]=source[o+10];
      minX=Math.min(minX,x); minY=Math.min(minY,y); minZ=Math.min(minZ,z);
      maxX=Math.max(maxX,x); maxY=Math.max(maxY,y); maxZ=Math.max(maxZ,z);
    }
    const cx=(minX+maxX)/2, cy=(minY+maxY)/2, cz=(minZ+maxZ)/2;
    const scale=2.8/Math.max(maxX-minX,maxY-minY,maxZ-minZ,0.001);
    for(let i=0;i<positions.length;i+=3) {
      positions[i]=(positions[i]-cx)*scale;
      positions[i+1]=(positions[i+1]-cy)*scale;
      positions[i+2]=(positions[i+2]-cz)*scale;
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
    geometry.setAttribute("normal",new THREE.BufferAttribute(normals,3));
    geometry.setAttribute("surface",new THREE.BufferAttribute(surfaces,3));
    geometry.computeBoundingSphere();
    return geometry;
  }

  function makeDiamondMaterial(THREE) {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: {value:0} },
      vertexShader: `
        attribute vec3 surface;
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vLocal;
        varying vec3 vSurface;
        void main() {
          vec4 mv=modelViewMatrix*vec4(position,1.0);
          vNormal=normalize(normalMatrix*normal);
          vView=-mv.xyz;
          vLocal=position;
          if(surface.z>2.5) vSurface=vec3(surface.xy,1.0-surface.x-surface.y);\n          else vSurface=vec3(1.0-step(0.5,abs(surface.z)),1.0-step(0.5,abs(surface.z-1.0)),1.0-step(0.5,abs(surface.z-2.0)));
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        precision highp float;
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vLocal;
        varying vec3 vSurface;
        void main() {
          vec3 n=normalize(vNormal);
          vec3 v=normalize(vView);
          vec3 l1=normalize(vec3(-0.55,0.78,0.9));
          vec3 l2=normalize(vec3(0.85,0.18,-0.65));
          float diffuse1=max(dot(n,l1),0.0);
          float diffuse2=max(dot(n,l2),0.0);
          float fresnel=pow(1.0-max(dot(n,v),0.0),3.0);
          float crown=clamp(vSurface.y,0.0,1.0);
          float pavilion=clamp(vSurface.z,0.0,1.0);
          vec3 top=mix(vec3(0.015,0.34,0.98),vec3(0.43,0.91,1.0),0.35+0.65*diffuse1);
          vec3 crownColor=mix(vec3(0.015,0.30,0.95),vec3(0.70,0.98,1.0),0.18+0.82*diffuse1);
          vec3 pavilionColor=mix(vec3(0.008,0.08,0.62),vec3(0.20,0.77,1.0),0.12+0.88*diffuse2);
          vec3 color=top;
          color=mix(color,crownColor,crown);
          color=mix(color,pavilionColor,pavilion);
          float sweep=pow(max(dot(n,normalize(vec3(sin(uTime*0.42)*0.7,0.65,1.0))),0.0),9.0);
          float glint=pow(max(dot(reflect(-l1,n),v),0.0),34.0);
          color+=vec3(0.50,0.83,1.0)*(sweep*0.52+glint*0.82);
          color=mix(color,vec3(0.82,0.98,1.0),fresnel*0.72);
          color*=0.82+0.28*diffuse1+0.12*diffuse2;
          gl_FragColor=vec4(color,1.0);
        }`,
      side:THREE.DoubleSide
    });
  }

  async function mount(stage) {
    if (!stage || stages.has(stage)) return;
    stages.set(stage,{loading:true});
    try {
      const THREE=await loadThree();
      if(!stage.isConnected){stages.delete(stage);return;}
      const canvas=stage.querySelector("canvas");
      const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true, powerPreference:"high-performance"});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));
      renderer.setClearColor(0x000000,0);
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      const scene=new THREE.Scene();
      const camera=new THREE.PerspectiveCamera(31,1,0.1,100);
      camera.position.set(0,0,5.4);
      const group=new THREE.Group();
      scene.add(group);
      const geometry=await loadDiamondGeometry(THREE);
      if(!stage.isConnected){renderer.dispose();geometry.dispose();stages.delete(stage);return;}
      const material=makeDiamondMaterial(THREE);
      const gem=new THREE.Mesh(geometry,material);
      group.add(gem);
      group.rotation.x=-0.12;
      const state={renderer,scene,camera,group,material,dragging:false,lastX:0,lastY:0,lastTime:0,vx:0,vy:0,raf:0,started:performance.now()};
      stages.set(stage,state);
      const resize=()=>{
        if(!stage.isConnected)return;
        const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight);
        renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
      };
      const observer=new ResizeObserver(resize);observer.observe(stage);state.observer=observer;
      resize();
      const el=renderer.domElement;
      el.addEventListener("pointerdown",e=>{
        state.dragging=true;state.lastX=e.clientX;state.lastY=e.clientY;
        state.vx=state.vy=0;state.lastTime=performance.now();el.setPointerCapture?.(e.pointerId);
      });
      el.addEventListener("pointermove",e=>{
        if(!state.dragging)return;
        const dx=e.clientX-state.lastX,dy=e.clientY-state.lastY;
        const now=performance.now(),dt=Math.max(8,now-state.lastTime);
        group.rotation.y+=dx*0.009;
        group.rotation.x=Math.max(-1.1,Math.min(1.1,group.rotation.x+dy*0.009));
        state.vx=dx/dt*0.12;state.vy=dy/dt*0.12;
        state.lastX=e.clientX;state.lastY=e.clientY;state.lastTime=now;
      });
      const end=()=>{state.dragging=false;};
      el.addEventListener("pointerup",end);el.addEventListener("pointercancel",end);
      const animate=now=>{
        if(!stage.isConnected){observer.disconnect();renderer.dispose();geometry.dispose();material.dispose();cancelAnimationFrame(state.raf);stages.delete(stage);return;}
        state.raf=requestAnimationFrame(animate);
        if(document.hidden)return;
        const elapsed=(now-state.started)/1000;
        material.uniforms.uTime.value=elapsed;
        if(!state.dragging){
          group.rotation.y+=state.vx||0.0025;
          group.rotation.x+=state.vy;
          state.vx*=0.94;state.vy*=0.94;
          if(Math.abs(state.vx)<0.0004)state.vx=0;
          if(Math.abs(state.vy)<0.0004)state.vy=0;
        }
        renderer.render(scene,camera);
      };
      state.raf=requestAnimationFrame(animate);
    } catch(error) {
      console.error("[VPN Finder] Telegram diamond preview failed:",error);
      stage.classList.add("wallet-coin-error");
      const note=stage.querySelector(".wallet-coin-fallback");
      if(note)note.hidden=false;
    }
  }

  function scan(){
    document.querySelectorAll("#wallet-screen-content .wallet-coin-stage").forEach(mount);
  }
  new MutationObserver(scan).observe(document.getElementById("wallet-screen-content")||document.body,{childList:true,subtree:true});
  window.addEventListener("finder:wallet-screen-open",scan);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)scan();});
  scan();
})();