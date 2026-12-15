// 메인 '웹스랩 철학' 섹션 배경 — three.js 홀로그램 지구본.
// 2026-12-09 사용자가 준 데모(web-demo/live.js)를 섹션 배경용으로 옮긴 것. 장면(점 대륙·도시 연결선·궤도 고리·
// 받침대·HUD 패널·블룸)은 데모 그대로이고, 아래만 사이트에 맞게 바꿨다.
//   - 화면 전체가 아니라 섹션의 <canvas class="ws-philo__bg">에 그린다. 지구 위치·크기는 섹션 크기에 맞춘다
//     (넓은 화면: 오른쪽 가운데 / 좁은 화면: 아래 가운데, 패널 숨김).
//   - 육지 마스크는 이미 쓰던 earth-land.png(Natural Earth, 퍼블릭 도메인)를 쓴다 — topojson·지도 JSON을 싣지 않는다.
//   - 데모의 DOM 계기판(ROT·LATENCY·THROUGHPUT 등)은 넣지 않는다. 지구 위 조준 고리 + 좌표 라벨만 남긴다.
//   - 30fps 상한, 화면 밖·숨은 탭에서 멈춤, 픽셀 수 상한, 움직임 줄이기 설정이면 한 장면만(CLAUDE.md 속도 원칙).
//   - 마우스만 반응한다(터치는 페이지 스크롤과 겹쳐서 제외). 끌기는 지구를 잡았을 때만.
//
// 빌드: pnpm build:globe → 웹스랩 리뉴얼본/assets/webslab/philosophy-globe-v2.js (IIFE, window.WSPhiloGlobe.mount)
//       그 뒤 pnpm sync:renewal. 고치면 philosophy-v2.js 안의 ?v= 를 올릴 것.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const LAND_SRC = '/assets/webslab/earth-land.png?v=20261105-1';
const FPS = 30, T = 16, TAU = Math.PI * 2;
const FOV = 30, TAN = Math.tan((FOV / 2) * Math.PI / 180);
const BASE_DIST = 6.4;          // 데모의 카메라 거리 — 시차·높이는 이 값 대비 비율로 맞춘다
const MAX_PIXELS = 2.0e6;       // 블룸까지 도는 버퍼 픽셀 상한
const PANELS_PER_FRAME = 4;     // 패널 8장을 프레임마다 절반씩 다시 그린다(각 15fps)

// 큰 준비 작업 사이에 한 번씩 손을 놓는다 — 한 덩어리로 돌면 스크롤이 멈칫한다(2026-12-15 측정)
const breathe = () => new Promise((r) => setTimeout(r, 0));

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function mount(root, canvas) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const CYAN = new THREE.Color('#5fd4ff'), ICE = new THREE.Color('#d8f6ff'), HOT = new THREE.Color('#ff7a45');
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // ---------- 육지 마스크 ----------
  const img = await loadImage(LAND_SRC);
  const MW = img.naturalWidth, MH = img.naturalHeight;
  const mask = document.createElement('canvas'); mask.width = MW; mask.height = MH;
  const mg = mask.getContext('2d', { willReadFrequently: true }); mg.drawImage(img, 0, 0);
  const md = mg.getImageData(0, 0, MW, MH).data;
  const isLand = (lat, lon) => {
    const x = Math.floor(((lon + 180) / 360) * MW) % MW, y = Math.min(MH - 1, Math.floor(((90 - lat) / 180) * MH));
    return md[(y * MW + x) * 4] > 128;
  };
  const ll2v = (lat, lon, r = 1) => {
    const p = THREE.MathUtils.degToRad(90 - lat), t = THREE.MathUtils.degToRad(lon + 180);
    return new THREE.Vector3(-r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t));
  };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  // 셰이더 오류 검사를 끈다 — 켜 두면 셰이더마다 컴파일이 끝날 때까지 메인 스레드가 기다린다(스크롤 멈칫의 주원인, 2026-12-15)
  renderer.debug.checkShaderErrors = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 2, 0.1, 100);

  // ---------- 배경: 지구 뒤가 밝은 방사형 그라데이션 + 먼 대시보드 벽 ----------
  const wall = document.createElement('canvas'); wall.width = 1920; wall.height = 1080;
  {
    const g = wall.getContext('2d');
    g.globalAlpha = 0.07; g.strokeStyle = '#5fd4ff'; g.lineWidth = 1;
    for (let i = 0; i < 26; i++) {
      const x = 60 + rnd() * 1800, y = 80 + rnd() * 650, w = 80 + rnd() * 220, h = 30 + rnd() * 90; g.strokeRect(x, y, w, h);
      g.beginPath(); for (let k = 0; k <= 20; k++) { const px = x + k * w / 20, py = y + h * (0.3 + 0.5 * rnd()); k ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
    }
    g.globalAlpha = 0.05; for (let y = 0; y < 1080; y += 4) { g.fillStyle = y % 8 ? '#000' : '#0b2a40'; g.fillRect(0, y, 1920, 1); }
  }
  const bgC = document.createElement('canvas'); bgC.width = 1920; bgC.height = 1080;
  const bgTex = new THREE.CanvasTexture(bgC); bgTex.colorSpace = THREE.SRGBColorSpace; scene.background = bgTex;
  let bgKey = '';
  const drawBg = (fx, fy) => {
    const key = fx.toFixed(2) + '/' + fy.toFixed(2); if (key === bgKey) return; bgKey = key;
    const g = bgC.getContext('2d'); const cx = 1920 * fx, cy = 1080 * fy;
    const rg = g.createRadialGradient(cx, cy - 40, 50, cx, cy, 1100);
    rg.addColorStop(0, '#0a2236'); rg.addColorStop(0.45, '#04101d'); rg.addColorStop(1, '#010309');
    g.globalAlpha = 1; g.fillStyle = rg; g.fillRect(0, 0, 1920, 1080); g.drawImage(wall, 0, 0);
    bgTex.needsUpdate = true;
  };

  await breathe();
  // ---------- 지구 ----------
  const tilt = new THREE.Group(); tilt.rotation.set(0.38, 0, -0.12); scene.add(tilt);
  const globe = new THREE.Group(); tilt.add(globe);
  const uTime = { value: 0 };
  const uScale = { value: 2015 };   // 버퍼 높이 / (2·tan(fov/2)) — 점 크기를 화면 크기에 맞춘다

  { // 육지 점 — 구면 피보나치로 고르게 깔고 육지만 남긴다
    const N = 42000, pos = [], rr = [];
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i;
      const v = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
      const lat = 90 - THREE.MathUtils.radToDeg(Math.acos(v.y));
      let lon = THREE.MathUtils.radToDeg(Math.atan2(v.z, -v.x)) - 180; if (lon < -180) lon += 360;
      if (lat < -62) continue;
      if (isLand(lat, lon)) { pos.push(v.x, v.y, v.z); rr.push(rnd()); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aRand', new THREE.Float32BufferAttribute(rr, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime, uScale, uC1: { value: CYAN }, uC2: { value: ICE } },
      vertexShader: `attribute float aRand; varying float vF; varying float vR; uniform float uTime; uniform float uScale;
        void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*position);
        vF=dot(n,normalize(-mv.xyz)); vR=aRand; gl_PointSize=0.0115*uScale/(-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying float vF; varying float vR; uniform float uTime; uniform vec3 uC1; uniform vec3 uC2;
        void main(){ vec2 c=gl_PointCoord-.5; float d=length(c); if(d>.5) discard; float a=smoothstep(.5,.15,d);
        float tw=.55+.45*sin(6.2831853*(uTime/16.*3.+vR*7.));
        float front=smoothstep(-.15,.35,vF); vec3 col=mix(uC1,uC2,step(.93,vR)*tw);
        float b=mix(.16,1.,front)*(.6+.4*tw); gl_FragColor=vec4(col*b*.8,a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    globe.add(new THREE.Points(geo, mat));
  }

  { // 바다 점(성기게) — 홀로그램 느낌
    const N = 9000, pos = []; const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) { const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i; pos.push(Math.cos(th) * r * .997, y * .997, Math.sin(th) * r * .997); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    globe.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: '#1c6a96', size: 2.2, sizeAttenuation: false, transparent: true, opacity: .22, depthWrite: false, blending: THREE.AdditiveBlending })));
  }

  { // 안쪽 에너지 구
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        float h(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
        float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float fbm(vec3 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*n3(p); p*=2.03; a*=.5; } return s; }
        void main(){ float ph=6.2831853*uTime/16.; vec3 o=vec3(cos(ph),sin(ph),cos(ph)*.5)*.9;
          float f=fbm(vP*2.4+o); float vein=pow(1.-abs(f-.5)*2.,10.);
          float fr=pow(1.-max(dot(vN,vV),0.),2.4);
          float core=pow(max(dot(vN,vV),0.),3.);
          vec3 col=vec3(.02,.09,.18)*core*.8 + vec3(.35,.8,1.)*vein*.22*core + vec3(.3,.75,1.)*fr*.55;
          gl_FragColor=vec4(col,1.); }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    });
    globe.add(new THREE.Mesh(new THREE.SphereGeometry(0.985, 96, 64), mat));
  }

  { // 경위선
    const pts = [];
    for (let lon = -180; lon < 180; lon += 20) for (let lat = -80; lat < 80; lat += 2) { pts.push(ll2v(lat, lon, 1.002), ll2v(lat + 2, lon, 1.002)); }
    for (let lat = -60; lat <= 60; lat += 20) for (let lon = -180; lon < 180; lon += 2) { pts.push(ll2v(lat, lon, 1.002), ll2v(lat, lon + 2, 1.002)); }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    globe.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#2c8fc4', transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false })));
  }

  { // 대기
    const mat = new THREE.ShaderMaterial({
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vV; void main(){ float d=dot(vN,vV); float i=pow(clamp(.62+d,0.,1.),5.)*1.6; gl_FragColor=vec4(vec3(.25,.7,1.)*i,1.); }`,
      side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    });
    tilt.add(new THREE.Mesh(new THREE.SphereGeometry(1.16, 96, 64), mat));
  }

  function radialTex(stops) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); stops.forEach(([o, col]) => r.addColorStop(o, col));
    g.fillStyle = r; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
  }
  { // 뒤쪽 빛
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex([[0, 'rgba(120,210,255,.28)'], [.35, 'rgba(40,140,220,.12)'], [1, 'rgba(0,0,0,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.scale.set(4.2, 4.2, 1); s.position.z = -0.6; s.renderOrder = -1; scene.add(s);
  }

  await breathe();
  // ---------- 도시 · 연결선 ----------
  const C = { seoul: [37.57, 126.98], tokyo: [35.68, 139.69], sing: [1.35, 103.82], sydney: [-33.87, 151.21], sf: [37.77, -122.42], ny: [40.71, -74.0], london: [51.5, -0.12], frank: [50.11, 8.68], dubai: [25.2, 55.27], mumbai: [19.07, 72.88], sao: [-23.55, -46.63], la: [34.05, -118.24], hk: [22.3, 114.17], seattle: [47.6, -122.33], paris: [48.85, 2.35], jakarta: [-6.2, 106.8], toronto: [43.65, -79.38], amster: [52.37, 4.9] };
  const routes = [['seoul', 'sf'], ['seoul', 'ny'], ['seoul', 'london'], ['seoul', 'sing'], ['seoul', 'sydney'], ['seoul', 'dubai'], ['seoul', 'tokyo'], ['seoul', 'frank'], ['tokyo', 'la'], ['hk', 'mumbai'], ['sf', 'ny'], ['ny', 'london'], ['london', 'dubai'], ['frank', 'sao'], ['sing', 'jakarta'], ['seattle', 'tokyo'], ['paris', 'toronto'], ['amster', 'mumbai'], ['sing', 'dubai'], ['la', 'sao']];
  const periods = [1, 2, 2, 1, 3, 2, 4, 2, 2, 1, 2, 3, 1, 2, 4, 2, 1, 2, 3, 2];
  const arcMats = [];
  routes.forEach(([a, b], i) => {
    const va = ll2v(...C[a]), vb = ll2v(...C[b]); const ang = va.angleTo(vb); const lift = 0.03 + ang * 0.1;
    const q = new THREE.Quaternion().setFromUnitVectors(va.clone().normalize(), vb.clone().normalize());
    const pts = [];
    for (let k = 0; k <= 80; k++) {
      const s = k / 80; const vs = va.clone().applyQuaternion(new THREE.Quaternion().slerp(q, s));
      vs.multiplyScalar(1 + Math.sin(Math.PI * s) * lift); pts.push(vs);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const hub = a === 'seoul';
    const mat = new THREE.ShaderMaterial({
      uniforms: { uP: { value: 0 }, uC: { value: hub ? HOT.clone().lerp(ICE, .15) : CYAN }, uBase: { value: hub ? .22 : .12 } },
      vertexShader: `varying float vU; void main(){ vU=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uP; uniform vec3 uC; uniform float uBase; varying float vU;
        void main(){ float d=uP-vU; float head=d>=0.? exp(-d*9.) : exp(d*140.);
        float b=uBase + head*1.6*step(-.02,d)*step(d,1.) ; gl_FragColor=vec4(uC*b*(1.+head*.8),1.); }`,
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    });
    mat.userData = { period: T / periods[i], phase: rnd() };
    arcMats.push(mat);
    globe.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 120, hub ? 0.0042 : 0.003, 6, false), mat));
  });

  // 가림 구 — 뒷면 연결선·표식을 가려 또렷하게. 마우스가 지구 위인지 재는 데도 쓴다
  const occMesh = new THREE.Mesh(new THREE.SphereGeometry(0.96, 64, 48), new THREE.MeshBasicMaterial({ colorWrite: false }));
  occMesh.renderOrder = -10; globe.add(occMesh);

  // 도시 표식 + 퍼지는 고리
  const pings = [];
  const ringGeo = new THREE.RingGeometry(0.85, 1, 48);
  Object.entries(C).forEach(([k, ll]) => {
    const hub = k === 'seoul'; const v = ll2v(...ll, 1.004);
    const g = new THREE.Group(); g.position.copy(v); g.lookAt(v.clone().multiplyScalar(2)); globe.add(g);
    g.add(new THREE.Mesh(new THREE.CircleGeometry(hub ? .016 : .009, 20), new THREE.MeshBasicMaterial({ color: hub ? HOT : ICE, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    const n = hub ? 3 : 1;
    for (let j = 0; j < n; j++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: hub ? HOT : CYAN, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      g.add(m); pings.push({ m, hub, ph: hub ? j / 3 : rnd(), per: hub ? T / 4 : T / 2 });
    }
    if (hub) { // 서울 — 세로 신호 기둥
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.002, .006, .32, 8, 1, true), new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.rotation.x = Math.PI / 2; beam.position.z = .16; g.add(beam);
    }
  });

  // 위아래로 훑는 고리
  const scan = new THREE.Mesh(new THREE.TorusGeometry(1, 0.0025, 8, 160), new THREE.MeshBasicMaterial({ color: ICE, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scan.rotation.x = Math.PI / 2; tilt.add(scan);

  // 궤도 고리 + 위성
  const orbits = [];
  [[1.32, 1.25, .3, 1], [1.5, -0.95, -.4, -1], [1.7, 1.48, .9, 2]].forEach(([r, rx, rz, dir], i) => {
    const g = new THREE.Group(); g.rotation.set(rx, 0, rz); scene.add(g);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.0016, 6, 240), new THREE.MeshBasicMaterial({ color: '#4fb8ea', transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false })));
    const tp = [];
    for (let k = 0; k < 120; k++) { if (k % 3) continue; const a = k / 120 * TAU; tp.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0), new THREE.Vector3(Math.cos(a) * (r + .025), Math.sin(a) * (r + .025), 0)); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tp), new THREE.LineBasicMaterial({ color: '#4fb8ea', transparent: true, opacity: .25, blending: THREE.AdditiveBlending })));
    const sat = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex([[0, 'rgba(255,255,255,1)'], [.2, 'rgba(150,230,255,.8)'], [1, 'rgba(0,0,0,0)']]), blending: THREE.AdditiveBlending, depthWrite: false }));
    sat.scale.set(.09, .09, 1); g.add(sat);
    orbits.push({ sat, r, dir, k: i + 1 });
  });

  // ---------- 받침대 ----------
  const base = new THREE.Group(); base.position.y = -1.42; scene.add(base);
  {
    const flat = (m) => { m.rotation.x = -Math.PI / 2; return m; };
    base.add(flat(new THREE.Mesh(new THREE.CircleGeometry(2.6, 96), new THREE.MeshBasicMaterial({ map: radialTex([[0, 'rgba(90,200,255,.45)'], [.3, 'rgba(30,110,180,.18)'], [1, 'rgba(0,0,0,0)']]), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))));
    [[.75, .012, .8], [1.05, .006, .5], [1.4, .004, .35], [1.85, .003, .2]].forEach(([r, w, o]) => base.add(flat(new THREE.Mesh(new THREE.RingGeometry(r - w, r + w, 160), new THREE.MeshBasicMaterial({ color: '#6fd8ff', transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false })))));
  }
  function tickTex(n, seg) {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.translate(512, 512); g.strokeStyle = 'rgba(140,225,255,1)';
    for (let i = 0; i < n; i++) { const a = i / n * TAU; const long = i % 10 === 0; g.lineWidth = long ? 3 : 1.5; g.beginPath(); g.moveTo(Math.cos(a) * 470, Math.sin(a) * 470); g.lineTo(Math.cos(a) * (long ? 430 : 452), Math.sin(a) * (long ? 430 : 452)); g.stroke(); }
    g.lineWidth = 6; for (let s = 0; s < seg; s++) { const a0 = s / seg * TAU; g.beginPath(); g.arc(0, 0, 400, a0, a0 + TAU / seg * .55); g.stroke(); }
    return new THREE.CanvasTexture(c);
  }
  const tick1 = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7), new THREE.MeshBasicMaterial({ map: tickTex(180, 6), transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }));
  tick1.rotation.x = -Math.PI / 2; base.add(tick1);
  const tick2 = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: tickTex(360, 12), transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }));
  tick2.rotation.x = -Math.PI / 2; base.add(tick2);

  // ---------- 얌전한 별자리(2026-12-09 사용자 지시 — 떠다니던 입자 900개 대신. '왜 웹스랩' 배경과 같은 결) ----------
  // 지구 뒤 먼 곳에 드문드문 놓인 점이 아주 천천히 흔들리고, 가까운 점끼리만 옅은 선으로 이어진다.
  const SN = innerWidth < 768 ? 30 : 60;
  const sBase = [], sPh = [];
  // 자리는 화면 비율(0~1)로 잡아 두고 그릴 때 보이는 범위에 맞춘다 — 화면 폭이 달라도 고르게 퍼진다. 지구 뒤 점은 가림 구가 가린다.
  for (let i = 0; i < SN; i++) { sBase.push([-.04 + rnd() * 1.08, -.04 + rnd() * 1.08, -3.6 + rnd() * 1.8]); sPh.push([rnd() * TAU, rnd() * TAU, .05 + rnd() * .08]); }
  const sPos = new Float32Array(SN * 3);
  const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const sPts = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: '#a9c4ff', size: 3.6, sizeAttenuation: false, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
  sPts.frustumCulled = false; scene.add(sPts);
  const S_MAX = SN * 6, sLinePos = new Float32Array(S_MAX * 6), sLineCol = new Float32Array(S_MAX * 6);
  const sLineGeo = new THREE.BufferGeometry();
  sLineGeo.setAttribute('position', new THREE.BufferAttribute(sLinePos, 3)); sLineGeo.setAttribute('color', new THREE.BufferAttribute(sLineCol, 3));
  const sLines = new THREE.LineSegments(sLineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sLines.frustumCulled = false; scene.add(sLines);
  function drawStars(t) {
    for (let i = 0; i < SN; i++) { const b = sBase[i], f = sPh[i]; const hh = (dist - b[2]) * TAN / (H / 2);
      sPos[i * 3] = (b[0] * W - vcx) * hh + Math.sin(t * f[2] + f[0]) * .3; sPos[i * 3 + 1] = (vcy - b[1] * H) * hh + Math.sin(t * f[2] * .8 + f[1]) * .22; sPos[i * 3 + 2] = b[2]; }
    const S_LINK = (dist + 2.7) * TAN * (wide ? .58 : .5);
    let L = 0;
    for (let i = 0; i < SN; i++) for (let j = i + 1; j < SN && L < S_MAX; j++) {
      const dx = sPos[i * 3] - sPos[j * 3], dy = sPos[i * 3 + 1] - sPos[j * 3 + 1], dz = sPos[i * 3 + 2] - sPos[j * 3 + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > S_LINK) continue;
      const k = Math.pow(1 - d / S_LINK, 1.4) * .85, c = L * 6;
      for (let q = 0; q < 3; q++) { sLinePos[c + q] = sPos[i * 3 + q]; sLinePos[c + 3 + q] = sPos[j * 3 + q]; }
      sLineCol[c] = sLineCol[c + 3] = .45 * k; sLineCol[c + 1] = sLineCol[c + 4] = .6 * k; sLineCol[c + 2] = sLineCol[c + 5] = k; L++;
    }
    sLineGeo.setDrawRange(0, L * 2);
    sGeo.attributes.position.needsUpdate = true; sLineGeo.attributes.position.needsUpdate = true; sLineGeo.attributes.color.needsUpdate = true;
  }

  await breathe();
  // ---------- HUD 패널(지구 양옆, 캔버스에 그리는 움직이는 화면) ----------
  const PW = 640, PH = 420;
  const FONT = 'Menlo, "SF Mono", Consolas, monospace';
  const words = ['SYNC', 'ROUTE', 'NODE', 'PKT', 'AUTH', 'EDGE', 'CDN', 'API', 'QUEUE', 'SHARD'];
  const logLines = Array.from({ length: 60 }, () => {
    const h = () => Math.floor(rnd() * 0xffffff).toString(16).padStart(6, '0').toUpperCase();
    return `${h()}  ${words[Math.floor(rnd() * words.length)].padEnd(6)} ${(rnd() * 99).toFixed(2).padStart(6)}  ${rnd() > .2 ? 'OK' : 'WAIT'}`;
  });
  const wave = (t, seedv, n = 4) => { let s = 0; for (let k = 1; k <= n; k++) s += Math.sin(TAU * (k * t / T) + seedv * k * 3.1) / k; return s; };
  const mapThumb = document.createElement('canvas'); mapThumb.width = 584; mapThumb.height = 292;
  { const g = mapThumb.getContext('2d'); for (let y = 0; y < 292; y += 6) for (let x = 0; x < 584; x += 6) { const lat = 90 - (y + 3) / 292 * 180, lon = (x + 3) / 584 * 360 - 180; if (lat > -60 && isLand(lat, lon)) { g.fillStyle = 'rgba(110,210,255,.7)'; g.fillRect(x, y, 3.2, 3.2); } } }

  function frame(g, title, sub) {
    g.clearRect(0, 0, PW, PH);
    const bg = g.createLinearGradient(0, 0, 0, PH); bg.addColorStop(0, 'rgba(30,110,170,.22)'); bg.addColorStop(1, 'rgba(10,50,90,.10)');
    g.fillStyle = bg; g.fillRect(0, 0, PW, PH);
    g.strokeStyle = 'rgba(120,215,255,.55)'; g.lineWidth = 2; g.strokeRect(4, 4, PW - 8, PH - 8);
    g.strokeStyle = 'rgba(190,240,255,1)'; g.lineWidth = 4; const L = 26;
    [[4, 4, 1, 1], [PW - 4, 4, -1, 1], [4, PH - 4, 1, -1], [PW - 4, PH - 4, -1, -1]].forEach(([x, y, dx, dy]) => { g.beginPath(); g.moveTo(x + dx * L, y); g.lineTo(x, y); g.lineTo(x, y + dy * L); g.stroke(); });
    g.fillStyle = 'rgba(210,245,255,1)'; g.font = '600 22px ' + FONT; g.fillText(title, 28, 46);
    g.fillStyle = 'rgba(120,210,255,.75)'; g.font = '16px ' + FONT; g.fillText(sub, 28, 72);
    g.fillStyle = 'rgba(120,215,255,.5)'; g.fillRect(28, 86, PW - 56, 1.5);
  }
  const draws = [
    (g, t) => { frame(g, 'NETWORK TRAFFIC', 'Gbps · REAL-TIME'); const x0 = 28, y0 = 110, w = PW - 56, h = 270;
      g.strokeStyle = 'rgba(100,190,240,.15)'; g.lineWidth = 1; for (let i = 0; i <= 5; i++) { g.beginPath(); g.moveTo(x0, y0 + i * h / 5); g.lineTo(x0 + w, y0 + i * h / 5); g.stroke(); }
      for (const [sv, col, fill] of [[.3, 'rgba(120,220,255,1)', true], [1.7, 'rgba(255,140,90,.9)', false]]) { g.beginPath();
        for (let i = 0; i <= 60; i++) { const tt = t + i * T / 120; const v = .5 + .22 * wave(tt, sv, 5); const x = x0 + i * w / 60, y = y0 + h * (1 - v); i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.strokeStyle = col; g.lineWidth = 3; g.stroke(); if (fill) { g.lineTo(x0 + w, y0 + h); g.lineTo(x0, y0 + h); g.closePath(); const gr = g.createLinearGradient(0, y0, 0, y0 + h); gr.addColorStop(0, 'rgba(90,200,255,.35)'); gr.addColorStop(1, 'rgba(90,200,255,0)'); g.fillStyle = gr; g.fill(); } } },
    (g, t) => { frame(g, 'NODE LOAD', 'CLUSTER A-12'); const n = 14, x0 = 28, y0 = 110, w = PW - 56, h = 270, bw = w / n * .62;
      for (let i = 0; i < n; i++) { const v = .55 + .35 * wave(t, i * .37, 3) / 1.8; const x = x0 + i * w / n; g.fillStyle = 'rgba(80,190,250,.18)'; g.fillRect(x, y0, bw, h);
        const gr = g.createLinearGradient(0, y0 + h * (1 - v), 0, y0 + h); gr.addColorStop(0, i === 4 ? 'rgba(255,140,90,1)' : 'rgba(170,235,255,1)'); gr.addColorStop(1, 'rgba(40,140,220,.5)'); g.fillStyle = gr; g.fillRect(x, y0 + h * (1 - v), bw, h * v); } },
    (g, t) => { frame(g, 'UPTIME', 'SLA MONITOR'); const cx = PW / 2, cy = 255, R = 120;
      g.lineWidth = 16; g.strokeStyle = 'rgba(80,180,240,.18)'; g.beginPath(); g.arc(cx, cy, R, .75 * Math.PI, 2.25 * Math.PI); g.stroke();
      const v = .82 + .1 * Math.sin(TAU * t / T); g.strokeStyle = 'rgba(150,230,255,1)'; g.beginPath(); g.arc(cx, cy, R, .75 * Math.PI, (.75 + 1.5 * v) * Math.PI); g.stroke();
      g.lineWidth = 2; g.strokeStyle = 'rgba(120,210,255,.5)'; g.beginPath(); g.arc(cx, cy, R - 30, 0, TAU); g.stroke();
      for (let i = 0; i < 60; i++) { const a = i / 60 * TAU + TAU * t / T; g.beginPath(); g.moveTo(cx + Math.cos(a) * (R + 18), cy + Math.sin(a) * (R + 18)); g.lineTo(cx + Math.cos(a) * (R + (i % 5 ? 24 : 32)), cy + Math.sin(a) * (R + (i % 5 ? 24 : 32))); g.stroke(); }
      g.fillStyle = '#e6f9ff'; g.font = '600 48px ' + FONT; g.textAlign = 'center'; g.fillText((99.9 + v * .09).toFixed(2) + '%', cx, cy + 16); g.textAlign = 'left'; },
    (g, t) => { frame(g, 'SYSTEM LOG', 'STREAM · ENCRYPTED'); g.save(); g.beginPath(); g.rect(20, 96, PW - 40, PH - 112); g.clip();
      const lh = 27, off = (t / T) * 60 * lh; g.font = '17px ' + FONT;
      for (let i = 0; i < 18; i++) { const idx = Math.floor(off / lh) + i; const y = 120 + i * lh - (off % lh); const s = logLines[idx % 60];
        g.fillStyle = s.endsWith('WAIT') ? 'rgba(255,150,100,.95)' : 'rgba(150,225,255,.85)'; g.fillText(s, 30, y); } g.restore(); },
    (g, t) => { frame(g, 'GLOBAL MAP', 'ACTIVE REGIONS'); g.drawImage(mapThumb, 28, 104, PW - 56, (PW - 56) / 2);
      Object.values(C).forEach(([la, lo], i) => { const x = 28 + (lo + 180) / 360 * (PW - 56), y = 104 + (90 - la) / 180 * (PW - 56) / 2; const p = ((t / T) * 4 + i * .17) % 1;
        g.strokeStyle = `rgba(255,150,100,${1 - p})`; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 4 + p * 18, 0, TAU); g.stroke(); g.fillStyle = '#ffd2bd'; g.fillRect(x - 2.5, y - 2.5, 5, 5); }); },
    (g, t) => { frame(g, 'THREAT SCAN', 'PERIMETER · CLEAR'); const cx = PW / 2, cy = 252, R = 130; g.strokeStyle = 'rgba(120,210,255,.35)'; g.lineWidth = 1.5;
      [1, .66, .33].forEach(k => { g.beginPath(); g.arc(cx, cy, R * k, 0, TAU); g.stroke(); }); g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
      const a = TAU * t / T * 2; const gr = g.createConicGradient ? g.createConicGradient(a - .9, cx, cy) : null;
      if (gr) { gr.addColorStop(0, 'rgba(120,220,255,0)'); gr.addColorStop(.14, 'rgba(120,220,255,.45)'); gr.addColorStop(.1401, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill(); }
      [[.4, .7], [2.2, .45], [4.1, .8], [5.3, .3]].forEach(([b, r]) => { const d = ((a - b) % TAU + TAU) % TAU; const al = Math.max(0, 1 - d / 3); g.fillStyle = `rgba(200,245,255,${.2 + al})`; g.beginPath(); g.arc(cx + Math.cos(b) * R * r, cy + Math.sin(b) * R * r, 5, 0, TAU); g.fill(); }); },
  ];

  const PR = 2.55; // 패널이 붙는 원통 반지름
  const panels = [];
  [[-104, .40, 0], [-128, .48, 2], [-106, -.38, 3], [-130, -.30, 1], [104, .42, 4], [128, .50, 5], [106, -.36, 1], [130, -.28, 0]].forEach(([deg, y, di]) => {
    const c = document.createElement('canvas'); c.width = PW; c.height = PH;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = -1; tex.offset.x = 1;
    const arc = 0.36; const th = THREE.MathUtils.degToRad(deg);
    const geo = new THREE.CylinderGeometry(PR, PR, arc / PW * PH * PR, 32, 1, true, th - arc / 2, arc);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.y = y; scene.add(m);
    panels.push({ g: c.getContext('2d'), tex, draw: draws[di], m, y, ph: rnd(), left: deg < 0, drawn: false });
  });

  // ---------- 후처리(블룸) ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.35, 0.5));
  composer.addPass(new OutputPass());

  // ---------- 조준 고리 + 좌표 라벨 ----------
  const ret = new THREE.Group(); globe.add(ret);
  const retRing = new THREE.Mesh(new THREE.RingGeometry(.055, .062, 64), new THREE.MeshBasicMaterial({ color: HOT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const retRing2 = new THREE.Mesh(new THREE.RingGeometry(.09, .093, 64, 1, 0, Math.PI * 1.5), new THREE.MeshBasicMaterial({ color: ICE, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const retDot = new THREE.Mesh(new THREE.CircleGeometry(.012, 20), new THREE.MeshBasicMaterial({ color: '#ffd9c7', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  ret.add(retRing, retRing2, retDot); ret.visible = false;
  const retLabel = document.createElement('div'); retLabel.className = 'ws-philo__ret'; retLabel.setAttribute('aria-hidden', 'true');
  const retCoord = document.createElement('b'); const retKind = document.createElement('span');
  retLabel.append(retCoord, retKind); root.appendChild(retLabel);

  // ---------- 크기 · 배치 ----------
  let W = 1, H = 1, wide = true, dist = BASE_DIST, vcx = 0, vcy = 0;
  function layout() {
    const rect = canvas.getBoundingClientRect();
    const nw = Math.max(1, Math.round(rect.width)), nh = Math.max(1, Math.round(rect.height));
    if (nw === W && nh === H) return false;
    W = nw; H = nh;
    let pr = Math.min(window.devicePixelRatio || 1, 2);
    const cap = Math.sqrt(MAX_PIXELS / (W * H * pr * pr)); if (cap < 1) pr *= cap;
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    composer.setPixelRatio(pr); composer.setSize(W, H);
    uScale.value = (H * pr) / (2 * TAN);
    wide = W > 768;
    // 넓은 화면: 지구는 오른쪽 가운데 · 좁은 화면: 글 아래 가운데(섹션 아래 여백 360px 안)
    const snug = W < 1280;   // 태블릿·작은 노트북: 글과 겹치지 않게 조금 작게, 더 오른쪽으로
    const rPx = wide ? Math.min(H * 0.2915, W * (snug ? 0.175 : 0.19)) : Math.min(W * 0.37, 145);
    const cx = wide ? W * (snug ? 0.74 : 0.7) : W * 0.5, cy = wide ? H * 0.5 : H - 175; vcx = cx; vcy = cy;
    dist = H / (2 * TAN) / rPx;
    camera.aspect = W / H;
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);   // updateProjectionMatrix 포함
    drawBg(cx / W, cy / H);
    panels.forEach((o) => { o.m.visible = wide; o.m.material.opacity = o.left ? .16 : 1; });   // 글자 뒤에 오는 왼쪽 패널은 흔적만(글이 읽혀야 한다)
    return true;
  }

  // ---------- 마우스 ----------
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, px: 0, py: 0, in: false };
  let yaw = 0, yawVel = 0, dragging = false, lastX = 0, hovering = false;
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  function setMouse(e) {
    const r = canvas.getBoundingClientRect();
    mouse.px = e.clientX - r.left; mouse.py = e.clientY - r.top;
    mouse.x = mouse.px / r.width * 2 - 1; mouse.y = -(mouse.py / r.height * 2 - 1); mouse.in = true;
  }
  if (!reduce.matches) {
    root.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !dragging) setMouse(e); }, { passive: true });
    root.addEventListener('pointerleave', () => { if (!dragging) { mouse.x = 0; mouse.y = 0; mouse.in = false; } });
    root.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !hovering || e.target.closest('a,button')) return;
      dragging = true; lastX = e.clientX; root.classList.add('is-grabbing'); e.preventDefault();
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      yawVel = (e.clientX - lastX) * 0.004; yaw += yawVel; lastX = e.clientX; setMouse(e);
    }, { passive: true });
    const drop = () => { if (dragging) { dragging = false; root.classList.remove('is-grabbing'); } };
    window.addEventListener('pointerup', drop); window.addEventListener('pointercancel', drop); window.addEventListener('blur', drop);
  }

  // ---------- 한 장면 그리기 ----------
  let clock = 0, panelCursor = 0, retAlpha = 0;
  function renderAt(dt) {
    clock += dt; const t = clock, p = t / T; uTime.value = t;
    const k = 1 - Math.pow(0.0025, dt); mouse.sx += (mouse.x - mouse.sx) * k; mouse.sy += (mouse.y - mouse.sy) * k;
    if (!dragging) { yaw += yawVel; yawVel *= Math.pow(0.04, dt); }
    globe.rotation.y = -TAU * t / 48 + 2.3 + yaw;
    tilt.rotation.x = 0.38 - mouse.sy * 0.16; tilt.rotation.z = -0.12 - mouse.sx * 0.05;
    const s = dist / BASE_DIST;
    camera.position.set(mouse.sx * 0.9 * s, (0.42 + mouse.sy * 0.45) * s, dist); camera.lookAt(0, -0.08, 0);
    panels.forEach((o, i) => { o.m.position.x = -mouse.sx * (0.18 + (i % 2) * 0.12); });
    base.position.x = mouse.sx * 0.15;

    // 마우스가 지구 위인지
    let hit = null;
    if (mouse.in) { ndc.set(mouse.x, mouse.y); camera.updateMatrixWorld(); ray.setFromCamera(ndc, camera); tilt.updateMatrixWorld(true); hit = ray.intersectObject(occMesh, false)[0] || null; }
    if (!!hit !== hovering) { hovering = !!hit; root.classList.toggle('is-globe', hovering); }
    retAlpha += ((hit ? 1 : 0) - retAlpha) * Math.min(1, k * 1.4);
    ret.visible = retAlpha > 0.02;
    if (hit) {
      const lp = globe.worldToLocal(hit.point.clone()).normalize().multiplyScalar(1.006); ret.position.copy(lp); ret.lookAt(lp.clone().multiplyScalar(2));
      const v = lp.clone().normalize(); const lat = 90 - Math.acos(v.y) * 180 / Math.PI; let lon = Math.atan2(v.z, -v.x) * 180 / Math.PI - 180; if (lon < -180) lon += 360;
      retCoord.textContent = `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`;
      retKind.textContent = isLand(lat, lon) ? 'LAND NODE · SCANNING' : 'OCEAN LINK · IDLE';
      retLabel.style.transform = `translate(${Math.round(mouse.px + 26)}px, ${Math.round(mouse.py - 18)}px)`;
    }
    retLabel.style.opacity = retAlpha.toFixed(3);
    const rs = 1 + 0.12 * Math.sin(t * 5); retRing.scale.set(rs, rs, 1); retRing2.rotation.z = -t * 2.2;
    retRing.material.opacity = retAlpha; retDot.material.opacity = retAlpha; retRing2.material.opacity = retAlpha * .7;

    arcMats.forEach((m) => { const q = ((t / m.userData.period) + m.userData.phase) % 1; m.uniforms.uP.value = q * 1.6 - .1; });
    pings.forEach((o) => { const q = ((t / o.per) + o.ph) % 1; const sc = (o.hub ? .02 : .012) + q * (o.hub ? .11 : .05); o.m.scale.set(sc, sc, sc); o.m.material.opacity = (1 - q) * (o.hub ? 1 : .8); });
    const sy = Math.cos(TAU * p * 2) * .92; scan.position.y = sy; const sr = Math.sqrt(Math.max(0, 1 - sy * sy)) * 1.01; scan.scale.set(sr, sr, 1); scan.material.opacity = .25 + .6 * sr;
    orbits.forEach((o) => { const a = TAU * p * o.k * o.dir; o.sat.position.set(Math.cos(a) * o.r, Math.sin(a) * o.r, 0); });
    tick1.rotation.z = TAU * p; tick2.rotation.z = -TAU * p * .5;
    drawStars(t);
    if (wide) {
      for (let n = 0; n < panels.length; n++) {
        const o = panels[n]; o.m.position.y = o.y + Math.sin(TAU * (p + o.ph)) * .035;
        const due = !o.drawn || ((n - panelCursor + panels.length) % panels.length) < PANELS_PER_FRAME;
        if (due) { o.draw(o.g, t); o.tex.needsUpdate = true; o.drawn = true; }
      }
      panelCursor = (panelCursor + PANELS_PER_FRAME) % panels.length;
    }
    composer.render();
  }

  // ---------- 돌리기: 30fps, 화면 밖·숨은 탭에서 멈춤, 움직임 줄이기면 한 장면 ----------
  let raf = 0, visible = false, shown = false, last = 0, lost = false;
  function still() { layout(); clock = 4; renderAt(0); reveal(); }
  function reveal() { if (!shown) { shown = true; root.classList.add('is-gl'); } }
  function loop(now) {
    raf = 0;
    if (!visible || document.hidden || reduce.matches || lost) return;
    const el = now - last;
    if (el >= 1000 / FPS - 2) { last = now; layout(); renderAt(Math.min(0.05, el / 1000)); reveal(); }
    raf = requestAnimationFrame(loop);
  }
  function kick() {
    if (lost) return;
    if (reduce.matches) { still(); return; }
    if (!raf && visible && !document.hidden) { last = performance.now() - 1000 / FPS; raf = requestAnimationFrame(loop); }
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) kick(); }, { rootMargin: '120px' }).observe(canvas);
  } else { visible = true; }
  document.addEventListener('visibilitychange', kick);
  if (reduce.addEventListener) reduce.addEventListener('change', kick);
  window.addEventListener('resize', () => { if (!raf && !lost && shown) { layout(); renderAt(0); } }, { passive: true });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); raf = 0; shown = false; root.classList.remove('is-gl'); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; W = H = 1; kick(); });

  // 셰이더는 병렬로 미리 컴파일해 둔다(KHR_parallel_shader_compile — 첫 장면에서 한꺼번에 굳지 않게)
  await breathe();
  if (renderer.compileAsync) { try { await renderer.compileAsync(scene, camera); } catch (e) { /* 그냥 첫 장면에서 컴파일 */ } }
  // 첫 장면은 바로 한 번 그려 둔다(관찰자 알림이 늦어도 빈 화면이 아니게)
  layout(); clock = 4; renderAt(0); reveal();
  kick();
  return true;
}
