(() => {
  "use strict";
  const ROOT = "https://raw.githubusercontent.com/TelegramMessenger/Telegram-Android/master/TMessagesProj/src/main/assets/models/";
  const FILES = ["coin_outer.binobj", "coin_inner.binobj", "coin_logo.binobj", "coin_stars.binobj"];
  const stages = new WeakMap();
  let threePromise;

  function loadThree() {
    if (!threePromise) threePromise = import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js");
    return threePromise;
  }

  async function loadMesh(file) {
    const response = await fetch(ROOT + file, { mode: "cors", cache: "force-cache" });
    if (!response.ok) throw new Error("Coin model unavailable: " + file);
    const buffer = await response.arrayBuffer();
    const view = new DataView(buffer);
    let offset = 0;
    const readFloats = () => {
      const count = view.getInt32(offset, false); offset += 4;
      if (count < 0 || count > 2000000) throw new Error("Invalid coin model");
      const values = new Float32Array(count);
      for (let i = 0; i < count; i++, offset += 4) values[i] = view.getFloat32(offset, false);
      return values;
    };
    const vertices = readFloats();
    const uvs = readFloats();
    const normals = readFloats();
    const count = view.getInt32(offset, false); offset += 4;
    if (count < 0 || count > 2000000) throw new Error("Invalid coin faces");
    const positions = new Float32Array(count * 3);
    const texcoords = new Float32Array(count * 2);
    const vertexNormals = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const vi = view.getInt32(offset, false) * 3; offset += 4;
      const ti = view.getInt32(offset, false) * 2; offset += 4;
      const ni = view.getInt32(offset, false) * 3; offset += 4;
      positions.set(vertices.subarray(vi, vi + 3), i * 3);
      texcoords[i * 2] = ti >= 0 && ti < uvs.length ? uvs[ti] : 0;
      texcoords[i * 2 + 1] = ti + 1 >= 0 && ti + 1 < uvs.length ? 1 - uvs[ti + 1] : 0;
      vertexNormals.set(normals.subarray(ni, ni + 3), i * 3);
    }
    const THREE = await loadThree();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(texcoords, 2));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(vertexNormals, 3));
    geometry.computeBoundingSphere();
    return geometry;
  }

  function makeMaterial(THREE, index) {
    return new THREE.ShaderMaterial({
      uniforms: { part: { value: index } },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vPositionView;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vPositionView = mv.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        precision highp float;
        uniform int part;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vPositionView;
        void main() {
          vec2 uv = vUv;
          if (part == 2) { uv *= 2.0; uv = fract(uv); }
          uv.x = 1.0 - uv.x;
          float d = clamp(((uv.x + uv.y) * 0.5 - 0.15) / 0.6, 0.0, 1.0);
          vec3 color;
          if (part == 0) color = mix(vec3(0.95686,0.47451,0.93725), vec3(0.46274,0.49411,0.996), d);
          else if (part == 1) color = mix(vec3(0.67059,0.25490,0.8), vec3(0.39608,0.18824,0.98039), d);
          else if (part == 3) color = mix(vec3(0.95686,0.47451,0.93725), vec3(0.46274,0.49411,0.996), d) * 0.7 + vec3(0.3);
          else color = mix(vec3(0.91373,0.62353,0.99608), vec3(0.67451,0.58824,1.0), clamp((uv.y-0.1)/0.8,0.0,1.0)) * 1.02;
          vec3 n = normalize(vNormalView);
          vec3 l = normalize(vec3(-0.45, -0.55, 1.8));
          float diffuse = max(dot(n,l),0.0);
          vec3 viewDir = normalize(-vPositionView);
          vec3 halfDir = normalize(l+viewDir);
          float specular = pow(max(dot(n,halfDir),0.0), part == 1 ? 34.0 : 22.0);
          color *= 0.78 + 0.34 * diffuse;
          color = mix(color, vec3(1.0), min(0.68, specular * (part == 0 ? 0.72 : 0.42)));
          gl_FragColor = vec4(color,1.0);
        }`,
      side: THREE.DoubleSide
    });
  }

  async function mount(stage) {
    if (!stage || stages.has(stage)) return;
    stages.set(stage, { loading: true });
    try {
      const THREE = await loadThree();
      if (!stage.isConnected) { stages.delete(stage); return; }
      const renderer = new THREE.WebGLRenderer({ canvas: stage.querySelector("canvas"), alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
      camera.position.set(0, 0, 5.2);
      const group = new THREE.Group();
      scene.add(group);
      const geometries = await Promise.all(FILES.map(loadMesh));
      if (!stage.isConnected) { renderer.dispose(); geometries.forEach(g => g.dispose()); stages.delete(stage); return; }
      geometries.forEach((geometry, i) => group.add(new THREE.Mesh(geometry, makeMaterial(THREE, i))));
      const bounds = new THREE.Box3().setFromObject(group);
      const center = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3());
      group.position.sub(center);
      group.scale.setScalar(2.55 / Math.max(size.x, size.y, size.z, 0.001));
      group.rotation.x = -0.13;
      const state = { renderer, scene, camera, group, dragging: false, lastX: 0, lastY: 0, vx: 0, vy: 0, lastTime: 0, raf: 0 };
      stages.set(stage, state);
      const resize = () => {
        if (!stage.isConnected) return;
        const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      new ResizeObserver(resize).observe(stage);
      resize();
      renderer.render(scene, camera);
      const canvas = renderer.domElement;
      canvas.addEventListener("pointerdown", e => {
        state.dragging = true; state.lastX = e.clientX; state.lastY = e.clientY;
        state.vx = state.vy = 0; state.lastTime = performance.now();
        canvas.setPointerCapture?.(e.pointerId);
      });
      canvas.addEventListener("pointermove", e => {
        if (!state.dragging) return;
        const dx = e.clientX - state.lastX, dy = e.clientY - state.lastY;
        const now = performance.now(), dt = Math.max(8, now - state.lastTime);
        group.rotation.y += dx * 0.009;
        group.rotation.x = Math.max(-1.25, Math.min(1.25, group.rotation.x + dy * 0.009));
        state.vx = dx / dt * 0.12; state.vy = dy / dt * 0.12;
        state.lastX = e.clientX; state.lastY = e.clientY; state.lastTime = now;
      });
      const endDrag = () => { state.dragging = false; };
      canvas.addEventListener("pointerup", endDrag);
      canvas.addEventListener("pointercancel", endDrag);
      const animate = now => {
        if (!stage.isConnected) { renderer.dispose(); cancelAnimationFrame(state.raf); stages.delete(stage); return; }
        state.raf = requestAnimationFrame(animate);
        if (document.hidden) return;
        const dt = state.lastTime ? Math.min(0.05, (now - state.lastTime) / 1000) : 0.016;
        if (!state.dragging) {
          group.rotation.y += state.vx || 0.0035;
          group.rotation.x += state.vy;
          state.vx *= 0.94; state.vy *= 0.94;
          if (Math.abs(state.vx) < 0.0004) state.vx = 0;
          if (Math.abs(state.vy) < 0.0004) state.vy = 0;
        }
        renderer.render(scene, camera);
      };
      state.raf = requestAnimationFrame(animate);
    } catch (error) {
      console.error("[VPN Finder] Telegram coin preview failed:", error);
      stage.classList.add("wallet-coin-error");
      const note = stage.querySelector(".wallet-coin-fallback");
      if (note) note.hidden = false;
    }
  }

  function scan() {
    document.querySelectorAll("#wallet-screen-content .wallet-coin-stage").forEach(mount);
  }
  new MutationObserver(scan).observe(document.getElementById("wallet-screen-content") || document.body, { childList: true, subtree: true });
  window.addEventListener("finder:wallet-screen-open", scan);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) scan(); });
  scan();
})();