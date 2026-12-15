// 홈 '왜 웹스랩일까요?'(검증 지표, .ws-numbers__inner) 배경 — three.js 점 파도 + 별자리 네트워크.
// 2026-12-09 사용자가 준 데모(web-demo 2/webs-bg.js)를 그대로 옮기고 사이트 규칙만 맞췄다:
// 30fps 상한 · 픽셀 비율 1.5 상한 · 마우스에만 반응(터치 제외) · 화면 밖/탭 숨김 정지(원본 그대로).
// scripts/ws-three.src.mjs가 철학 지구본과 한 파일로 묶는다(pnpm build:globe).
import * as THREE from 'three';

export function createWebsBackground(container, opts = {}) {
  const o = Object.assign({
    nodeCount: 92,        // constellation nodes
    linkDist: 3.6,         // max link distance between nodes
    waveCols: 260, waveRows: 80,
    colorA: '#7b5cff',     // left / violet
    colorB: '#3b82f6',     // right / blue
    colorC: '#9be7ff',     // highlights
    interactive: true,
    maxDpr: 1.5,
    manual: false,         // true = no RAF loop, call step(t) yourself (for recording)
    intro: true,           // wave rises when section first becomes visible
  }, (typeof innerWidth !== 'undefined' && innerWidth < 768) ? { nodeCount: 60, waveCols: 150, waveRows: 60, maxDpr: 1.25 } : {}, opts);

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dpr = Math.min(devicePixelRatio || 1, o.maxDpr);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!o.manual });
  renderer.debug.checkShaderErrors = false; // 켜 두면 컴파일이 끝날 때까지 메인 스레드가 기다린다(2026-12-15)
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.className = 'ws-numbers__gl'; canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', pointerEvents: 'none', zIndex: '0' });
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  container.prepend(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const cA = new THREE.Color(o.colorA), cB = new THREE.Color(o.colorB), cC = new THREE.Color(o.colorC);

  // additive in color, alpha = brightness -> composites over CSS background without dark fringes
  const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, premultipliedAlpha: true };

  // deterministic rng
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // ---------- 1. dot wave ----------
  const waveU = {
    uTime: { value: 0 }, uAmp: { value: o.intro ? 0 : 1 }, uSize: { value: 52 * dpr },
    uMouse: { value: new THREE.Vector2(999, 999) }, uMouseOn: { value: 0 },
    uA: { value: cA }, uB: { value: cB }, uC: { value: cC },
  };
  {
    const pos = new Float32Array(o.waveCols * o.waveRows * 3); let k = 0;
    for (let r = 0; r < o.waveRows; r++) for (let c = 0; c < o.waveCols; c++) {
      pos[k++] = -62 + (c / (o.waveCols - 1)) * 124; pos[k++] = 0; pos[k++] = -36 + (r / (o.waveRows - 1)) * 47;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: waveU, ...ADD,
      vertexShader: `
        uniform float uTime, uAmp, uSize, uMouseOn; uniform vec2 uMouse; uniform vec3 uA, uB, uC;
        varying vec3 vCol; varying float vAlpha;
        void main(){
          vec3 p = position; float t = uTime;
          float h = sin(p.x*.26 + t*.50)*.55 + sin(p.z*.40 + t*.65)*.35 + sin((p.x+p.z)*.17 - t*.42)*.6;
          float d = distance(p.xz, uMouse);
          float rip = uMouseOn * exp(-d*d*.018) * sin(d*1.05 - t*3.2) * .75;
          h += rip;
          p.y = h*uAmp - 4.6 + (1.-uAmp)*-1.5;
          vec4 mv = modelViewMatrix*vec4(p,1.);
          gl_Position = projectionMatrix*mv;
          gl_PointSize = uSize*(1. + max(h,0.)*.45)/-mv.z;
          vec3 col = mix(uA, uB, smoothstep(-30., 26., p.x));
          col = mix(col, uC, clamp(smoothstep(.7, 1.5, h)*.75 + abs(rip)*.9, 0., 1.));
          vCol = col;
          float depth = smoothstep(-36., -12., p.z) * (1. - smoothstep(7., 11., p.z));
          float edge = 1. - smoothstep(34., 60., abs(p.x));
          vAlpha = depth*edge*(.38 + .9*smoothstep(-1.2, 1.3, h))*uAmp;
        }`,
      fragmentShader: `
        varying vec3 vCol; varying float vAlpha;
        void main(){ float d = length(gl_PointCoord-.5); if(d>.5) discard;
          float a = smoothstep(.5, .05, d); vec3 c = vCol*a*vAlpha*1.9; gl_FragColor = vec4(c, max(c.r, max(c.g, c.b))); }`,
    });
    scene.add(new THREE.Points(geo, mat));
  }

  // ---------- 2. constellation ----------
  const N = o.nodeCount;
  const base = [], amp = [], frq = [], phs = [];
  for (let i = 0; i < N; i++) {
    base.push(new THREE.Vector3((rnd() * 2 - 1) * 19, -1.2 + rnd() * 7.6, -9 + rnd() * 10));
    amp.push(new THREE.Vector3(.4 + rnd() * .9, .3 + rnd() * .6, .3 + rnd() * .6));
    frq.push(new THREE.Vector3(.05 + rnd() * .12, .05 + rnd() * .12, .05 + rnd() * .1));
    phs.push(new THREE.Vector3(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28));
  }
  const nodePos = new Float32Array(N * 3), nodeGlow = new Float32Array(N), nodeSize = new Float32Array(N);
  for (let i = 0; i < N; i++) nodeSize[i] = rnd() < .12 ? 2.2 : (.8 + rnd() * .7);
  const nodeGeo = new THREE.BufferGeometry();
  nodeGeo.setAttribute('position', new THREE.BufferAttribute(nodePos, 3));
  nodeGeo.setAttribute('aGlow', new THREE.BufferAttribute(nodeGlow, 1));
  nodeGeo.setAttribute('aSize', new THREE.BufferAttribute(nodeSize, 1));
  const nodeU = { uSize: { value: 70 * dpr }, uA: { value: cA }, uC: { value: cC }, uFade: { value: o.intro ? 0 : 1 } };
  const nodes = new THREE.Points(nodeGeo, new THREE.ShaderMaterial({
    uniforms: nodeU, ...ADD,
    vertexShader: `attribute float aGlow; attribute float aSize; uniform float uSize; varying float vG; varying float vDepth;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; vG = aGlow;
        vDepth = smoothstep(-30., -12., mv.z); gl_PointSize = uSize*aSize*(1.+aGlow*1.2)/-mv.z; }`,
    fragmentShader: `uniform vec3 uA, uC; uniform float uFade; varying float vG; varying float vDepth;
      void main(){ float d = length(gl_PointCoord-.5); if(d>.5) discard;
        float core = smoothstep(.16, .0, d); float halo = exp(-d*d*28.)*.55;
        vec3 col = mix(vec3(.62,.74,1.), uC, vG);
        vec3 c = col*(core + halo)*(.6 + .9*vDepth + vG*.8)*uFade; gl_FragColor = vec4(c, max(c.r, max(c.g, c.b))); }`,
  }));
  scene.add(nodes);

  const MAXL = N * 14 + N;
  const linePos = new Float32Array(MAXL * 6), lineCol = new Float32Array(MAXL * 6);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
  const lines = new THREE.LineSegments(lineGeo, new THREE.ShaderMaterial({ ...ADD,
    vertexShader: `attribute vec3 color; varying vec3 vC; void main(){ vC = color; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vC; void main(){ gl_FragColor = vec4(vC, max(vC.r, max(vC.g, vC.b))); }` }));
  scene.add(lines);

  // pulses travelling along links
  const P = 9; const pulses = [];
  const pulsePos = new Float32Array(P * 3);
  const pulseGeo = new THREE.BufferGeometry(); pulseGeo.setAttribute('position', new THREE.BufferAttribute(pulsePos, 3));
  const pulseMat = new THREE.ShaderMaterial({ uniforms: { uSize: { value: 150 * dpr }, uC: { value: cC }, uFade: nodeU.uFade }, ...ADD,
    vertexShader: `uniform float uSize; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_PointSize = uSize/-mv.z; }`,
    fragmentShader: `uniform vec3 uC; uniform float uFade; void main(){ float d = length(gl_PointCoord-.5); if(d>.5) discard; float a = exp(-d*d*40.) + smoothstep(.08,.0,d);
      vec3 c = mix(uC, vec3(1.), .4)*a*uFade; gl_FragColor = vec4(c, max(c.r, max(c.g, c.b))); }` });
  scene.add(new THREE.Points(pulseGeo, pulseMat));
  for (let i = 0; i < P; i++) pulses.push({ a: 0, b: 1, t0: -rnd() * 3, dur: 1.4 + rnd() * 1.2 });

  // ---------- interaction ----------
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, on: 0, target: 0 };
  const cursor3 = new THREE.Vector3(999, 999, 999);
  const ray = new THREE.Raycaster(), planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 2), planeY = new THREE.Plane(new THREE.Vector3(0, 1, 0), 4.6);
  const tmp = new THREE.Vector3();
  function setMouse(nx, ny, inside = true) { mouse.x = nx; mouse.y = ny; mouse.target = inside ? 1 : 0; }
  function onMove(e) { if (e.pointerType && e.pointerType !== 'mouse') return; const r = container.getBoundingClientRect(); const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    setMouse(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1), inside); }
  if (o.interactive && !o.manual) addEventListener('pointermove', onMove, { passive: true });

  // ---------- size ----------
  let W = 1, H = 1;
  function resize() { const r = container.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); }
  resize();
  const ro = new ResizeObserver(resize); ro.observe(container);

  // ---------- frame ----------
  let introStart = o.intro ? null : -1e9, lastT = 0;
  const ease = x => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3);
  function step(t) {
    const dt = Math.min(.05, Math.max(0, t - lastT)); lastT = t;
    if (introStart === null) introStart = t;
    const intro = ease((t - introStart) / 2.4);
    waveU.uAmp.value = intro; nodeU.uFade.value = ease((t - introStart - .3) / 2);
    const k = 1 - Math.pow(.004, dt);
    mouse.sx += (mouse.x - mouse.sx) * k; mouse.sy += (mouse.y - mouse.sy) * k; mouse.on += (mouse.target - mouse.on) * k;

    const wide = Math.max(1, camera.aspect / 1.9);
    camera.position.set(mouse.sx * 1.3, 3.0 + mouse.sy * .6, 17); camera.lookAt(mouse.sx * .3, -1.5, 0);
    waveU.uTime.value = t;

    // cursor in 3D
    ray.setFromCamera(new THREE.Vector2(mouse.x, mouse.y), camera);
    if (ray.ray.intersectPlane(planeZ, tmp)) cursor3.copy(tmp);
    if (ray.ray.intersectPlane(planeY, tmp)) waveU.uMouse.value.set(tmp.x, tmp.z); 
    waveU.uMouseOn.value = mouse.on;

    // nodes
    for (let i = 0; i < N; i++) {
      const b = base[i], a = amp[i], f = frq[i], p = phs[i];
      const x = b.x * wide + Math.sin(t * f.x + p.x) * a.x, y = b.y + Math.sin(t * f.y + p.y) * a.y, z = b.z + Math.sin(t * f.z + p.z) * a.z;
      nodePos[i * 3] = x; nodePos[i * 3 + 1] = y; nodePos[i * 3 + 2] = z;
      const dx = x - cursor3.x, dy = y - cursor3.y; const dc = Math.sqrt(dx * dx + dy * dy);
      nodeGlow[i] = mouse.on * Math.max(0, 1 - dc / 5.5);
    }
    nodeGeo.attributes.position.needsUpdate = true; nodeGeo.attributes.aGlow.needsUpdate = true;

    // links
    let L = 0; const LD = o.linkDist, LD2 = LD * LD; const links = [];
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const dx = nodePos[i * 3] - nodePos[j * 3], dy = nodePos[i * 3 + 1] - nodePos[j * 3 + 1], dz = nodePos[i * 3 + 2] - nodePos[j * 3 + 2];
      const d2 = dx * dx + dy * dy + dz * dz; if (d2 > LD2 || L >= MAXL - N) continue;
      const s = Math.pow(1 - Math.sqrt(d2) / LD, 1.6) * .95 * nodeU.uFade.value;
      const g = Math.max(nodeGlow[i], nodeGlow[j]);
      const ci = L * 6;
      for (let q = 0; q < 3; q++) { linePos[ci + q] = nodePos[i * 3 + q]; linePos[ci + 3 + q] = nodePos[j * 3 + q]; }
      const r = (.45 + g * .4) * s * (1 + g * 2.2), gg = (.55 + g * .35) * s * (1 + g * 2.2), bb = 1 * s * (1 + g * 2.2);
      lineCol[ci] = r; lineCol[ci + 1] = gg; lineCol[ci + 2] = bb; lineCol[ci + 3] = r; lineCol[ci + 4] = gg; lineCol[ci + 5] = bb;
      links.push(i, j); L++;
    }
    // cursor links
    if (mouse.on > .02) for (let i = 0; i < N; i++) { if (nodeGlow[i] < .02) continue; const ci = L * 6;
      linePos[ci] = cursor3.x; linePos[ci + 1] = cursor3.y; linePos[ci + 2] = cursor3.z;
      for (let q = 0; q < 3; q++) linePos[ci + 3 + q] = nodePos[i * 3 + q];
      const s = nodeGlow[i] * .9; lineCol[ci] = cC.r * s; lineCol[ci + 1] = cC.g * s; lineCol[ci + 2] = cC.b * s; lineCol[ci + 3] = cC.r * s * .5; lineCol[ci + 4] = cC.g * s * .5; lineCol[ci + 5] = cC.b * s * .5; L++; }
    lineGeo.setDrawRange(0, L * 2); lineGeo.attributes.position.needsUpdate = true; lineGeo.attributes.color.needsUpdate = true;

    // pulses
    pulses.forEach((p, n) => {
      let q = (t - p.t0) / p.dur;
      if (q >= 1 || q < 0 && t - p.t0 > p.dur) { if (links.length) { const e = Math.floor(rnd() * links.length / 2) * 2; p.a = links[e]; p.b = links[e + 1]; } p.t0 = t; p.dur = 1.2 + rnd() * 1.4; q = 0; }
      q = Math.max(0, q); const sq = q * q * (3 - 2 * q);
      for (let c = 0; c < 3; c++) pulsePos[n * 3 + c] = nodePos[p.a * 3 + c] + (nodePos[p.b * 3 + c] - nodePos[p.a * 3 + c]) * sq;
    });
    pulseGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);
  }

  // ---------- loop / visibility ----------
  let raf = 0, visible = true, running = !o.manual;
  const t0 = performance.now();
  let lastFrame = 0;
  const tick = (now) => { raf = 0; if (!running || !visible || document.hidden) return;
    if (!now || now - lastFrame >= 31) { lastFrame = now || performance.now(); step((performance.now() - t0) / 1000); }   // 30fps 상한
    raf = requestAnimationFrame(tick); };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf && running) raf = requestAnimationFrame(tick); }, { threshold: 0 });
  if (!o.manual) {
    if (reduce) { introStart = -1e9; step(8); running = false; }
    else {
      // 셰이더를 병렬로 미리 컴파일한 뒤 돌리기 시작(첫 장면에서 한꺼번에 굳지 않게). 그동안은 CSS 배경이 보인다
      const ready = renderer.compileAsync ? renderer.compileAsync(scene, camera).catch(() => {}) : Promise.resolve();
      ready.then(() => { if (running) io.observe(container); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden && !raf && running && visible) raf = requestAnimationFrame(tick); }); }
  }

  return {
    step, setMouse,
    setPaused(p) { running = !p; if (!p && !raf) raf = requestAnimationFrame(tick); },
    destroy() { running = false; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); removeEventListener('pointermove', onMove);
      scene.traverse(ob => { ob.geometry?.dispose(); ob.material?.dispose(); }); renderer.dispose(); canvas.remove(); },
  };
}
