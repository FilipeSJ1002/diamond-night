// Tela do Arremesso 3D: quadra de rua ao entardecer, cidade e varal de luzes ao fundo, a bola flutuando na
// sua frente e a cesta lá na frente. Arraste a bola pra cima e solte: o tamanho do arraste é a força,
// a inclinação é a mira. A bola voa com a mesma física que o anfitrião usa pra validar a cesta.
import { esc, clock } from './ui.js';
import { sfx } from './truco-view.js';
import { toon } from './toons.js';
import { lookOf, voiceOf } from '../lib/cast.js';
import { createTalk, createThrows } from './fun.js';
import { loadThree, hasWebGL } from './three.js';
import { spots, simulate, shotFrom, START_Y, RIM_Y, RIM_R, BOARD, BOARD_GAP, BALL_R } from '../lib/basquete.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmtD = d => d.toFixed(1).replace('.', ',') + ' m';
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---------- texturas desenhadas na hora (nada de imagem pra baixar) ----------
function canvasTex(TH, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new TH.CanvasTexture(c); t.anisotropy = 4; return t;
}
function courtTex(TH) {
  return canvasTex(TH, 1024, 1024, (g, W) => {
    const s = W / 18, P = (x, z) => [(x + 9) * s, (z + 4) * s];
    g.fillStyle = '#2b2e36'; g.fillRect(0, 0, W, W);
    for (let k = 0; k < 9000; k++) { g.fillStyle = Math.random() < 0.5 ? '#ffffff08' : '#00000014'; g.fillRect(Math.random() * W, Math.random() * W, 2, 2); }
    const [ax, az] = P(-7.5, -1.575), [bx, bz] = P(7.5, 12.4);
    g.fillStyle = '#1d5d8c'; g.fillRect(ax, az, bx - ax, bz - az);
    // garrafão
    const [kx, kz] = P(-2.45, -1.575), [kx2, kz2] = P(2.45, 4.225);
    g.fillStyle = '#e0703a'; g.fillRect(kx, kz, kx2 - kx, kz2 - kz);
    g.strokeStyle = '#f4f1e6'; g.lineWidth = 0.06 * s;
    g.strokeRect(ax, az, bx - ax, bz - az);
    g.strokeRect(kx, kz, kx2 - kx, kz2 - kz);
    g.beginPath(); g.arc(...P(0, 4.225), 1.8 * s, 0, Math.PI * 2); g.stroke();
    // linha de três
    const [r0x, r0z] = P(0, 0);
    g.beginPath(); g.moveTo(...P(-6.6, -1.575)); g.lineTo(...P(-6.6, 1.415));
    const a0 = Math.atan2(1.415, -6.6), a1 = Math.atan2(1.415, 6.6);
    g.arc(r0x, r0z, 6.75 * s, a0, a1, true); g.lineTo(...P(6.6, -1.575)); g.stroke();
    g.beginPath(); g.arc(...P(0, 12.4), 1.8 * s, Math.PI, 0); g.stroke();
    // marca da casa
    g.save(); g.translate(...P(0, 8.6)); g.rotate(Math.PI); g.scale(1, 0.62);
    g.font = `400 ${0.95 * s}px Limelight, serif`; g.textAlign = 'center'; g.fillStyle = '#ffd35c55';
    g.fillText('DIAMOND NIGHT', 0, 0); g.restore();
  });
}
function skyTex(TH) {
  return canvasTex(TH, 8, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#0d1238'); gr.addColorStop(0.3, '#2b2a6b'); gr.addColorStop(0.45, '#7b3f7a'); gr.addColorStop(0.5, '#ff8a5c'); gr.addColorStop(0.53, '#ffc37a'); gr.addColorStop(0.56, '#3a2a40'); gr.addColorStop(1, '#141018');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}
function windowsTex(TH) {
  const t = canvasTex(TH, 64, 128, (g, w, h) => {
    g.fillStyle = '#10142a'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h - 4; y += 10) for (let x = 5; x < w - 4; x += 9) {
      const r = Math.random();
      g.fillStyle = r < 0.32 ? (Math.random() < 0.7 ? '#ffd27a' : '#9fd3ff') : '#1b2140';
      g.fillRect(x, y, 5, 6);
    }
  });
  t.wrapS = t.wrapT = TH.RepeatWrapping; return t;
}
function fenceTex(TH) {
  const t = canvasTex(TH, 64, 64, (g, w) => {
    g.clearRect(0, 0, w, w); g.strokeStyle = '#b8c0cc'; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w, w); g.moveTo(w, 0); g.lineTo(0, w); g.stroke();
  });
  t.wrapS = t.wrapT = TH.RepeatWrapping; return t;
}
function ballTex(TH) {
  return canvasTex(TH, 512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f07a2e'); gr.addColorStop(0.5, '#e8641c'); gr.addColorStop(1, '#c9500f');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 2500; k++) { g.fillStyle = '#00000018'; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    g.strokeStyle = '#1b1006'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    for (const x of [0, w / 2]) { g.beginPath(); g.moveTo(x + 1, 0); g.lineTo(x + 1, h); g.stroke(); }
    for (const c of [w / 4, (3 * w) / 4]) { g.beginPath(); for (let y = 0; y <= h; y += 4) { const xx = c + Math.sin((y / h) * Math.PI) * w * 0.11 * (c < w / 2 ? 1 : -1); y ? g.lineTo(xx, y) : g.moveTo(xx, y); } g.stroke(); }
  });
}
function boardTex(TH) {
  return canvasTex(TH, 360, 210, (g, w, h) => {
    g.fillStyle = '#ffffffd8'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d62839'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
    // quadradinho em cima do aro: 0,59 × 0,45 m, base 0,15 m acima do aro
    const sx = w / 1.8, sy = h / 1.05, bw = 0.59 * sx, bh = 0.45 * sy, by = h - (RIM_Y + 0.15 - BOARD.y0) * sy;
    g.lineWidth = 7; g.strokeRect(w / 2 - bw / 2, by - bh, bw, bh);
  });
}

function scene3d(TH, stage, st) {
  const R = new TH.WebGLRenderer({ antialias: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  R.shadowMap.enabled = true; R.shadowMap.type = TH.PCFSoftShadowMap;
  stage.prepend(R.domElement);
  const scene = new TH.Scene();
  scene.fog = new TH.Fog(0x2a2440, 26, 70);
  const cam = new TH.PerspectiveCamera(55, 1, 0.05, 200);
  const disposables = [];
  const keep = o => (disposables.push(o), o);

  // céu, chão, cidade
  const sky = new TH.Mesh(new TH.SphereGeometry(90, 24, 16), new TH.MeshBasicMaterial({ map: keep(skyTex(TH)), side: TH.BackSide, fog: false }));
  scene.add(sky);
  const sun = new TH.Mesh(new TH.CircleGeometry(6, 32), new TH.MeshBasicMaterial({ color: 0xffb36b, fog: false, transparent: true, opacity: 0.85 }));
  sun.position.set(-18, 4, -80); scene.add(sun);
  scene.add(new TH.HemisphereLight(0x8fa8ff, 0x3a2a30, 0.55));
  const sunL = new TH.DirectionalLight(0xffc08a, 0.95);
  sunL.position.set(-8, 14, -10); sunL.castShadow = true; sunL.shadow.mapSize.set(1024, 1024);
  Object.assign(sunL.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  scene.add(sunL);
  const ground = new TH.Mesh(new TH.PlaneGeometry(18, 18), new TH.MeshStandardMaterial({ map: keep(courtTex(TH)), roughness: 0.92 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, 5); ground.receiveShadow = true; scene.add(ground);
  const street = new TH.Mesh(new TH.PlaneGeometry(200, 200), new TH.MeshStandardMaterial({ color: 0x1c1d22, roughness: 1 }));
  street.rotation.x = -Math.PI / 2; street.position.y = -0.01; scene.add(street);
  const win = keep(windowsTex(TH));
  const city = new TH.Group(); scene.add(city);
  for (let k = 0; k < 34; k++) {
    const w = 4 + Math.random() * 7, h = 7 + Math.random() * 26, dpt = 4 + Math.random() * 6;
    const t = win.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(h / 8)));
    keep(t);
    const m = new TH.Mesh(new TH.BoxGeometry(w, h, dpt), new TH.MeshBasicMaterial({ map: t, color: 0xb8bcd8 }));
    const ang = -Math.PI * 0.95 + (k / 33) * Math.PI * 0.9, rad = 34 + Math.random() * 14;
    m.position.set(Math.cos(ang) * rad * 1.3, h / 2, Math.sin(ang) * rad - 6);
    m.lookAt(0, h / 2, 6);
    city.add(m);
  }
  // alambrado e postes
  const fence = keep(fenceTex(TH));
  const fmat = new TH.MeshStandardMaterial({ map: fence, transparent: true, alphaTest: 0.3, side: TH.DoubleSide, metalness: 0.5, roughness: 0.6 });
  const fenceSide = (w, x, z, ry) => { const t = fence.clone(); t.needsUpdate = true; t.repeat.set(w / 0.35, 4 / 0.35); keep(t); const m = new TH.Mesh(new TH.PlaneGeometry(w, 4), fmat.clone()); m.material.map = t; m.position.set(x, 2, z); m.rotation.y = ry; scene.add(m); };
  fenceSide(18, 0, -4, 0); fenceSide(16, -9, 4, Math.PI / 2); fenceSide(16, 9, 4, Math.PI / 2);
  const postMat = new TH.MeshStandardMaterial({ color: 0x5b6270, metalness: 0.6, roughness: 0.4 });
  for (const [x, z] of [[-9, -4], [-3, -4], [3, -4], [9, -4], [-9, 2], [9, 2], [-9, 8], [9, 8]]) { const p = new TH.Mesh(new TH.CylinderGeometry(0.05, 0.05, 4.2, 8), postMat); p.position.set(x, 2.1, z); scene.add(p); }
  // varal de luzes
  const bulbs = new TH.Group(); scene.add(bulbs);
  const cols = [0xffd27a, 0xff8a5c, 0x9fd3ff, 0xffe9a8];
  for (let k = 0; k <= 28; k++) {
    const u = k / 28, x = -9 + u * 18, y = 5.2 - Math.sin(u * Math.PI) * 0.9;
    const b = new TH.Mesh(new TH.SphereGeometry(0.07, 8, 6), new TH.MeshBasicMaterial({ color: cols[k % 4] }));
    b.position.set(x, y, -3.9); bulbs.add(b);
  }
  // postes de luz
  for (const x of [-8.2, 8.2]) {
    const p = new TH.Mesh(new TH.CylinderGeometry(0.08, 0.1, 6, 10), postMat); p.position.set(x, 3, 3); scene.add(p);
    const head = new TH.Mesh(new TH.SphereGeometry(0.28, 16, 10), new TH.MeshBasicMaterial({ color: 0xfff0c8 })); head.position.set(x * 0.94, 6.05, 3); scene.add(head);
    const L = new TH.PointLight(0xffd9a0, 0.7, 22, 1.6); L.position.set(x * 0.94, 5.8, 3); scene.add(L);
  }

  // tabela, aro e rede
  const hoop = new TH.Group(); scene.add(hoop);
  const pole = new TH.Mesh(new TH.CylinderGeometry(0.09, 0.11, 3.5, 12), new TH.MeshStandardMaterial({ color: 0x2f3542, metalness: 0.5, roughness: 0.5 }));
  pole.position.set(0, 1.75, -1.75); pole.castShadow = true; hoop.add(pole);
  const arm = new TH.Mesh(new TH.BoxGeometry(0.12, 0.12, 1.3), pole.material); arm.position.set(0, 3.4, -1.1); hoop.add(arm);
  const pad = new TH.Mesh(new TH.BoxGeometry(0.34, 2.2, 0.34), new TH.MeshStandardMaterial({ color: 0x1d5d8c, roughness: 0.8 })); pad.position.set(0, 1.1, -1.75); pad.castShadow = true; hoop.add(pad);
  const board = new TH.Mesh(new TH.BoxGeometry(BOARD.w, BOARD.y1 - BOARD.y0, 0.05), [0, 0, 0, 0].map(() => new TH.MeshStandardMaterial({ color: 0xdfe6ee, transparent: true, opacity: 0.55 })).concat([new TH.MeshStandardMaterial({ map: keep(boardTex(TH)), transparent: true, opacity: 0.92, roughness: 0.2 }), new TH.MeshStandardMaterial({ color: 0xdfe6ee, transparent: true, opacity: 0.6 })]));
  board.position.set(0, (BOARD.y0 + BOARD.y1) / 2, -BOARD_GAP - 0.025); board.castShadow = true; hoop.add(board);
  const rimMat = new TH.MeshStandardMaterial({ color: 0xff4a1c, roughness: 0.35, metalness: 0.4, emissive: 0x3a0a00 });
  const rim = new TH.Mesh(new TH.TorusGeometry(RIM_R, 0.02, 10, 40), rimMat); rim.rotation.x = Math.PI / 2; rim.position.set(0, RIM_Y, 0); rim.castShadow = true; hoop.add(rim);
  const neck = new TH.Mesh(new TH.BoxGeometry(0.1, 0.04, 0.16), rimMat); neck.position.set(0, RIM_Y, -RIM_R - 0.07); hoop.add(neck);
  // rede: losangos ligando 5 anéis que afunilam
  const netPts = [], N = 14, rings = 5;
  const ringR = j => RIM_R - j * 0.025, ringY = j => -j * 0.1;
  for (let j = 0; j < rings - 1; j++) for (let i = 0; i < N; i++) {
    const a = ((i + (j % 2) * 0.5) / N) * Math.PI * 2;
    for (const s of [-0.5, 0.5]) {
      const b = ((i + (j % 2) * 0.5 + s) / N) * Math.PI * 2;
      netPts.push(Math.cos(a) * ringR(j), ringY(j), Math.sin(a) * ringR(j), Math.cos(b) * ringR(j + 1), ringY(j + 1), Math.sin(b) * ringR(j + 1));
    }
  }
  const netGeo = new TH.BufferGeometry(); netGeo.setAttribute('position', new TH.Float32BufferAttribute(netPts, 3));
  const net = new TH.LineSegments(netGeo, new TH.LineBasicMaterial({ color: 0xf4f4f4, transparent: true, opacity: 0.9 }));
  net.position.set(0, RIM_Y - 0.01, 0); hoop.add(net);

  // bola
  const ballGeo = new TH.SphereGeometry(BALL_R, 32, 20);
  const ballMat = new TH.MeshStandardMaterial({ map: keep(ballTex(TH)), roughness: 0.75, emissive: 0xff5a00, emissiveIntensity: 0 });
  const hand = new TH.Mesh(ballGeo, ballMat); hand.castShadow = true; scene.add(hand);
  const glow = new TH.Mesh(new TH.RingGeometry(0.15, 0.2, 32), new TH.MeshBasicMaterial({ color: 0xffd35c, transparent: true, opacity: 0.0, side: TH.DoubleSide, depthWrite: false }));
  scene.add(glow);
  const flying = [];

  function size() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 0.8 ? 68 : w / h < 1.2 ? 62 : 56; cam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(size); ro.observe(stage); size();

  // câmera segue o lugar do arremesso
  let from = null, to = null, moveT = 1;
  const camFor = sp => ({ x: -sp.x * 1.04, y: 1.8, z: sp.d + 2.1, lx: -sp.x * 0.2, ly: 3.0, lz: 0 });
  let C = camFor({ d: 4, x: 0 }), spot = { d: 4, x: 0 };
  function goSpot(sp, instant) {
    spot = sp; const target = camFor(sp);
    if (instant) { C = target; moveT = 1; return; }
    from = { ...C }; to = target; moveT = 0;
  }
  const ballHome = () => new TH.Vector3(-spot.x, START_Y, spot.d);

  let raf = 0, T = 0, netKick = 0, fire = 0, tilt = 0;
  const clk = new TH.Clock();
  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clk.getDelta(), 0.05); T += dt;
    if (moveT < 1) { moveT = Math.min(1, moveT + dt / 0.7); const e = ease(moveT); for (const k in C) C[k] = from[k] + (to[k] - from[k]) * e; }
    // a câmera levanta um pouco pra acompanhar a bola lá no alto
    let hi = 0;
    for (const f of flying) { const tt = (performance.now() - f.t0) / 1000; if (tt < 1.6 && f.m.position.y > hi) hi = f.m.position.y; }
    const want = Math.max(0, Math.min(1.5, (hi - 3.1) * 0.7));
    tilt += (want - tilt) * Math.min(1, dt * (want > tilt ? 7 : 1.8));
    cam.position.set(C.x, C.y, C.z); cam.lookAt(C.lx, C.ly + tilt, C.lz);
    // bola na mão
    const home = ballHome();
    hand.visible = st.ready() && moveT >= 1;
    const drag = st.drag;
    const bob = RM ? 0 : Math.sin(T * 2.2) * 0.035;
    hand.position.set(home.x + (drag ? drag.ox : 0), home.y + bob + (drag ? drag.oy : 0), home.z + (drag ? drag.oz : 0));
    hand.rotation.y += dt * (drag ? 3 : 0.7);
    fire += ((st.fire() ? 1 : 0) - fire) * Math.min(1, dt * 3);
    ballMat.emissiveIntensity = fire * (0.35 + Math.sin(T * 12) * 0.12);
    glow.visible = hand.visible; glow.position.set(hand.position.x, 0.02, hand.position.z); glow.rotation.x = -Math.PI / 2;
    glow.material.opacity = 0.25 + Math.sin(T * 3) * 0.1;
    // bolas voando
    const now = performance.now();
    for (const f of flying) {
      const tt = (now - f.t0) / 1000, i = tt * 60, a = Math.floor(i), p = f.path;
      if (a >= p.length - 1) {
        const q = p[p.length - 1];
        f.m.position.set(q[0] + f.ox, q[1], q[2] + f.oz);
        f.m.material.opacity = Math.max(0, 1 - (tt - (p.length - 1) / 60) * 2.5);
        if (f.m.material.opacity <= 0) { scene.remove(f.m); f.dead = true; }
        continue;
      }
      const u = i - a, q0 = p[a], q1 = p[a + 1];
      f.m.position.set(q0[0] + (q1[0] - q0[0]) * u + f.ox, q0[1] + (q1[1] - q0[1]) * u, q0[2] + (q1[2] - q0[2]) * u + f.oz);
      f.m.rotation.x -= dt * 9;
    }
    for (let k = flying.length - 1; k >= 0; k--) if (flying[k].dead) flying.splice(k, 1);
    // rede balança
    if (netKick > 0) { netKick = Math.max(0, netKick - dt * 2.2); const s = Math.sin((1 - netKick) * Math.PI * 3) * netKick; net.scale.set(1 - s * 0.12, 1 + s * 0.35, 1 - s * 0.12); }
    rim.rotation.z = netKick > 0.8 ? Math.sin(T * 60) * 0.01 : 0;
    bulbs.children.forEach((b, k) => { b.visible = RM || Math.sin(T * 1.7 + k * 1.3) > -0.85; });
    R.render(scene, cam);
  }
  raf = requestAnimationFrame(frame);

  const v3 = new TH.Vector3();
  return {
    goSpot,
    screenOfBall() { v3.copy(ballHome()); v3.project(cam); const r = stage.getBoundingClientRect(); return { x: (v3.x + 1) / 2 * r.width, y: (1 - v3.y) / 2 * r.height }; },
    launch(path, sp) {
      const mat = ballMat.clone(); mat.transparent = true;
      const m = new TH.Mesh(ballGeo, mat); m.castShadow = true; scene.add(m);
      flying.push({ m, path, t0: performance.now(), ox: -sp.x, oz: sp.d });
    },
    swish() { netKick = 1; },
    destroy() {
      cancelAnimationFrame(raf); ro.disconnect();
      scene.traverse(o => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => x.dispose?.()); });
      disposables.forEach(t => t.dispose?.());
      try { R.dispose(); R.forceContextLoss(); } catch { /* nada */ }
      R.domElement.remove();
    },
  };
}

export function mount(root, ctx) {
  root.innerHTML = `<div class="bq">
    <div class="bq-stage" id="bqStage">
      <div class="bq-hud">
        <div class="bq-card me" id="bqMe"></div>
        <div class="bq-clock" id="bqClock"><b>1:00</b><span id="bqSpot"></span></div>
        <div class="bq-card opp" id="bqOpp"></div>
      </div>
      <div class="bq-power" id="bqPower" hidden><i></i><span>Força</span></div>
      <div class="bq-aim" id="bqAim" hidden></div>
      <div class="bq-tip" id="bqTip">Arraste a bola pra cima e solte · mais longe a cesta, maior o arraste</div>
      <div class="bq-big" id="bqBig"></div>
      <div class="bq-fx" id="bqFx"></div>
      <p class="bq-load" id="bqLoad">Montando a quadra…</p>
      <button class="btn gold bq-flat" id="bqFlat" hidden>Segure pra carregar a força e solte</button>
    </div>
    <div class="du-over" id="bqOver" hidden><div class="du-over-in" id="bqOverIn"></div></div>
    <div class="du-spect" id="bqSpect" hidden></div>
  </div>`;
  const q = id => root.querySelector('#' + id);
  const stage = q('bqStage');
  let V = null, G = null, me = -1, opp = 1, S = null, dead = false, seed = null, SP = [], myK = 0;
  let lastFx = null, readyAt = 0, shotsTaken = 0, seen = new Set(), pending = 0, settledAt = 0, shotNo = 0;
  const dropped = new Set(); // arremessos que o anfitrião não aceitou (a animação da cesta é cancelada)
  const timers = new Set(), expr = {};
  const later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); f(); }, Math.max(0, ms)); timers.add(t); };
  const st = {
    drag: null,
    // só depois do apito e antes da buzina (no relógio do anfitrião)
    ready: () => !!G && G.phase === 'play' && me >= 0 && performance.now() >= readyAt && clock.now() >= G.startAt && clock.now() < G.endAt,
    fire: () => !!G && me >= 0 && G.pl[me].streak >= 3,
  };

  // ---------- rostos, balões, arremessos de tomate ----------
  const cardOf = s => (s === me || (me < 0 && s === 0) ? q('bqMe') : q('bqOpp'));
  const faceSvg = s => toon(lookOf(V?.seats[s]), expr[s] || 'none');
  function setExpr(s, e, ms = 1500) {
    expr[s] = e; const el = cardOf(s).querySelector('.toon'); if (el && V) el.innerHTML = faceSvg(s);
    const k = Math.random(); expr['k' + s] = k;
    later(() => { if (expr['k' + s] === k) { expr[s] = 'none'; const f = cardOf(s).querySelector('.toon'); if (f && V) f.innerHTML = faceSvg(s); } }, ms);
  }
  const talkRaw = createTalk(s => cardOf(s).querySelector('.bq-face'));
  const MOODEXP = { shout: 'shout', mock: 'laugh', brag: 'smug', sad: 'sad', normal: 'smug' };
  const talk = (s, text, mood = 'normal') => { const info = V?.seats[s]; if (talkRaw(s, text, mood, info?.bot ? voiceOf(info.ch) : 0)) setExpr(s, MOODEXP[mood] || 'smug', 1600); };
  const throws = createThrows({
    anchor: s => cardOf(s).querySelector('.toon'), send: ctx.send, stage,
    onHit: (s, nice, line) => { setExpr(s, nice ? 'love' : 'hit', 1600); if (line) later(() => talk(s, line, nice ? 'normal' : 'sad'), 250); },
  });
  throws.setMe(() => V?.me.seat ?? -1);
  root.addEventListener('click', e => {
    const f = e.target.closest('.bq-card .toon');
    if (f && V) { const s = +f.closest('[data-seat]').dataset.seat; if (s !== V.me.seat) throws.menu(s, f); return; }
    const op = e.target.closest('[data-op]'); if (op) { ctx.send(op.dataset.op); return; }
    const sit = e.target.closest('[data-sit]'); if (sit) ctx.send('sit', { seat: +sit.dataset.sit });
    if (e.target.closest('[data-peek]')) q('bqOver').classList.toggle('peek');
  });

  function big(text, cls = '', ms = 1100) {
    const d = document.createElement('div'); d.className = 'bq-pop ' + cls; d.textContent = text;
    q('bqFx').append(d); later(() => d.remove(), ms);
  }

  // ---------- 3D ----------
  function useScene(sc) { S = sc; q('bqLoad')?.remove(); if (SP.length) S.goSpot(SP[Math.min(myK, SP.length - 1)], true); }
  function flat() {
    if (dead) return;
    q('bqLoad').textContent = 'Seu aparelho não abriu o 3D, então vai no modo simples: segure o botão, solte na força certa.';
    S = null; q('bqFlat').hidden = false; flatMode();
  }
  if (hasWebGL()) loadThree().then(TH => { if (dead) return; try { useScene(scene3d(TH, stage, st)); } catch (e) { console.warn(e); flat(); } }).catch(flat);
  else flat();

  // ---------- arremesso ----------
  const spotNow = () => SP[Math.min(myK, SP.length - 1)];
  function fire(power, yaw) {
    if (!G || me < 0) return;
    const sp = spotNow(), v = shotFrom(sp, power, yaw), r = simulate(sp, v), k = myK, id = ++shotNo;
    pending++;
    Promise.resolve(ctx.act({ t: 'shot', v, k })).then(ok => {
      pending--; settledAt = performance.now();
      if (ok === false) { dropped.add(id); resync(); }
    });
    shotsTaken++; q('bqTip').classList.add('gone');
    sfx('whoosh');
    S?.launch(r.path, sp);
    const t0 = performance.now();
    for (const h of r.hits) later(() => sfx(h.k === 'rim' ? 'clack' : 'knock'), h.t * 1000);
    readyAt = t0 + 750;
    if (r.make) {
      myK++;
      later(() => { if (dropped.has(id)) return; S?.swish(); sfx(r.swish ? 'ding' : 'pop'); big(r.swish ? 'CHUÁ!' : 'CESTA!', r.swish ? 'gold' : ''); }, r.t * 1000);
      readyAt = t0 + r.t * 1000 + 500 + 700;
      later(() => { if (dropped.has(id)) return; const n = spotNow(); S?.goSpot(n); paintSpot(); }, r.t * 1000 + 450);
    } else if (r.hits.some(h => h.k === 'rim')) later(() => sfx('ooh'), r.t * 1000 - 200);
  }
  // o anfitrião é quem manda: volta pro lugar dele e libera a bola logo
  function resync() {
    if (!G || me < 0) return;
    const hk = G.pl[me].k;
    if (hk !== myK) { myK = hk; S?.goSpot(spotNow()); paintSpot(); }
    readyAt = Math.min(readyAt, performance.now() + 400);
  }
  // gesto de arrastar
  let down = null;
  stage.addEventListener('pointerdown', e => {
    if (!S || !st.ready() || e.target.closest('.bq-card,button')) return;
    down = { x: e.clientX, y: e.clientY, id: e.pointerId };
    stage.setPointerCapture?.(e.pointerId);
    st.drag = { ox: 0, oy: 0, oz: 0 };
  });
  function readDrag(e) {
    const r = stage.getBoundingClientRect(), H = r.height;
    const dy = down.y - e.clientY, dx = e.clientX - down.x;
    const power = Math.max(0, Math.min(1, dy / (0.55 * H)));
    const ang = Math.atan2(dx, Math.max(1, dy));
    return { power, yaw: Math.max(-0.7, Math.min(0.7, ang * 0.5)), dy, dx, ang };
  }
  stage.addEventListener('pointermove', e => {
    if (!down || e.pointerId !== down.id) return;
    const d = readDrag(e);
    st.drag = { ox: d.dx * 0.0009, oy: Math.min(0.22, Math.max(0, d.dy) * 0.0012), oz: -Math.min(0.2, Math.max(0, d.dy) * 0.0006) };
    const pw = q('bqPower'); pw.hidden = false; pw.firstChild.style.height = (d.power * 100) + '%';
    pw.classList.toggle('hot', d.power > 0.82);
    const aim = q('bqAim'), b = S.screenOfBall();
    aim.hidden = d.dy < 12;
    aim.style.left = b.x + 'px'; aim.style.top = b.y + 'px';
    aim.style.height = (30 + d.power * 120) + 'px'; aim.style.transform = `translate(-50%,-100%) rotate(${d.ang * 0.5}rad)`;
  });
  function endDrag(e, cancel) {
    if (!down || e.pointerId !== down.id) return;
    const d = readDrag(e);
    down = null; st.drag = null; q('bqPower').hidden = true; q('bqAim').hidden = true;
    if (cancel || d.dy < 30 || !st.ready()) return;
    if (G.phase === 'count') { big('Espera o apito!', 'small', 900); return; }
    fire(d.power, d.yaw);
  }
  stage.addEventListener('pointerup', e => endDrag(e, false));
  stage.addEventListener('pointercancel', e => endDrag(e, true));

  // modo simples (sem 3D): segura e solta, a força sobe e desce
  function flatMode() {
    const b = q('bqFlat'); let t0 = 0, raf = 0;
    const pw = q('bqPower');
    const level = () => { const t = (performance.now() - t0) / 1100; return 1 - Math.abs(1 - (t % 2)); };
    const loop = () => { pw.firstChild.style.height = (level() * 100) + '%'; raf = requestAnimationFrame(loop); };
    b.addEventListener('pointerdown', () => { if (!st.ready() || G.phase !== 'play') return; t0 = performance.now(); pw.hidden = false; loop(); });
    const up = () => { if (!t0) return; cancelAnimationFrame(raf); const p = level(); t0 = 0; pw.hidden = true; const sp = spotNow(); fire(p, Math.atan2(sp.x, sp.d)); };
    b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up);
  }

  // ---------- placar e relógio ----------
  const visibleMakes = s => G.pl[s].log.filter(x => x.make && clock.toLocal(x.at) <= Date.now()).length;
  function card(el, s) {
    const p = V.seats[s]; if (!p) { el.innerHTML = ''; return; }
    if (el.dataset.seat != s || !el.querySelector('.toon')) {
      el.dataset.seat = s;
      el.innerHTML = `<div class="bq-face"><button class="toon" aria-label="${s === me ? 'Você' : 'Jogar algo em ' + esc(p.name)}">${faceSvg(s)}</button></div>
        <div class="bq-who"><b>${esc(p.name)}${s === me ? ' <small>(você)</small>' : ''}</b><span class="bq-dots"></span></div><strong class="bq-n">0</strong>`;
    }
    const n = visibleMakes(s), nEl = el.querySelector('.bq-n');
    if (nEl.textContent !== String(n)) { nEl.textContent = n; nEl.classList.remove('bump'); void nEl.offsetWidth; nEl.classList.add('bump'); }
    const dots = G.pl[s].log.filter(x => clock.toLocal(x.at) <= Date.now()).slice(-6).map(x => `<i class="${x.make ? 'in' : ''}"></i>`).join('');
    const dEl = el.querySelector('.bq-dots'); if (dEl.innerHTML !== dots) dEl.innerHTML = dots;
    el.classList.toggle('fire', G.pl[s].streak >= 3);
  }
  function paintSpot() { const sp = spotNow(); if (sp) q('bqSpot').textContent = `${fmtD(Math.hypot(sp.d, sp.x))}${sp.d >= 6.6 ? ' · de três!' : ''}`; }
  let tickRaf = 0, lastSec = -1;
  function hudLoop() {
    tickRaf = requestAnimationFrame(hudLoop);
    if (!G) return;
    const now = Date.now();
    let txt = '';
    if (G.phase === 'count') {
      const s = Math.ceil((clock.toLocal(G.startAt) - now) / 1000);
      txt = s > 0 ? String(s) : 'JÁ!';
      if (s !== lastSec && s > 0 && s <= 3) { lastSec = s; q('bqBig').textContent = s; q('bqBig').className = 'bq-big on'; sfx('pop'); }
    } else if (G.phase === 'play') {
      const ms = Math.max(0, clock.toLocal(G.endAt) - now), s = Math.ceil(ms / 1000);
      txt = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      q('bqClock').classList.toggle('hurry', s <= 10);
      if (s <= 5 && s > 0 && s !== lastSec) { lastSec = s; sfx('clack'); }
    } else txt = '0:00';
    const b = q('bqClock').firstChild; if (b.textContent !== txt) b.textContent = txt;
    if (V) { card(q('bqMe'), me >= 0 ? me : 0); card(q('bqOpp'), me >= 0 ? opp : 1); }
  }
  tickRaf = requestAnimationFrame(hudLoop);

  function runFx(list) {
    const nowHost = clock.now();
    if (lastFx === null) lastFx = Math.max(0, ...list.filter(e => e.at < nowHost - 1200).map(e => e.id));
    for (const e of list) {
      if (e.id <= lastFx) continue;
      lastFx = Math.max(lastFx, e.id);
      const go = () => {
        if (e.k === 'say') talk(e.s, e.t, e.mood);
        else if (e.k === 'stamp') { q('bqBig').textContent = e.t; q('bqBig').className = 'bq-big on wide'; later(() => (q('bqBig').className = 'bq-big'), 1600); }
        else if (e.k === 'buzz') { sfx('horn'); if (!e.end) { q('bqBig').textContent = 'VALENDO!'; q('bqBig').className = 'bq-big on wide'; later(() => (q('bqBig').className = 'bq-big'), 1000); } else { q('bqBig').textContent = 'FIM DO TEMPO!'; q('bqBig').className = 'bq-big on wide'; later(() => (q('bqBig').className = 'bq-big'), 1600); } }
        else if (e.k === 'fire') { if (e.s === me) { big(`PEGANDO FOGO! ${e.n} seguidas`, 'fire', 1500); sfx('coins'); } }
      };
      const wait = clock.toLocal(e.at) - Date.now();
      if (wait > 20) later(go, wait); else go();
    }
  }
  // cestas do adversário: um aviso discreto quando a bola dele cai
  function oppShots() {
    if (me < 0) return;
    for (const x of G.pl[opp].log) {
      if (seen.has(x.id)) continue;
      seen.add(x.id);
      const wait = clock.toLocal(x.at) - Date.now();
      if (x.make && wait > -1500) later(() => { const el = q('bqOpp'); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }, wait);
    }
  }

  function over(v) {
    const o = q('bqOver');
    if (v.status !== 'ended') { o.hidden = true; delete o.dataset.done; return; }
    const a = G.pl[0].makes, b = G.pl[1].makes;
    const title = G.draw ? 'Empate!' : G.winner === me ? 'Você venceu!' : `${v.seats[G.winner]?.name || '?'} venceu!`;
    const mine = me >= 0 ? G.pl[me] : null;
    const stats = mine ? `<p class="bq-stats">Você: ${mine.makes} de ${mine.shots} (${mine.shots ? Math.round(mine.makes / mine.shots * 100) : 0}%) · melhor sequência ${mine.best}</p>` : '';
    const html = `<h2>${esc(title)}</h2><p>${esc(v.seats[0]?.name)} ${a} × ${b} ${esc(v.seats[1]?.name)}${G.ot ? ' (com prorrogação)' : ''}</p>${stats}
      ${v.host ? '<div class="row center"><button class="btn gold" data-op="restart">Revanche</button><button class="btn line" data-op="lobby">Voltar ao lobby</button></div>' : '<p class="hint">Esperando o anfitrião decidir a revanche…</p>'}
      <button class="btn ghost small du-peek" data-peek>Ver a quadra</button>`;
    if (q('bqOverIn').innerHTML !== html) q('bqOverIn').innerHTML = html;
    o.hidden = false;
    if (!o.dataset.done) { o.dataset.done = 1; sfx(G.draw ? 'ooh' : G.winner === me || me < 0 ? 'fanfare' : 'wah', 0.3); }
  }
  function spectate(v) {
    const sp = q('bqSpect');
    if (v.me.seat >= 0 || v.status !== 'playing') { sp.hidden = true; return; }
    const bots = v.seats.map((s, i) => (s && s.bot ? i : -1)).filter(i => i >= 0);
    sp.innerHTML = `<span>Você está assistindo.</span>${bots.map(i => `<button class="btn line small" data-sit="${i}">Assumir ${esc(v.seats[i].name)}</button>`).join('')}`;
    sp.hidden = false;
  }

  function update(v) {
    V = v; G = v.g;
    if (!G) return {};
    me = v.me.seat; opp = me >= 0 ? 1 - me : 1;
    if (G.seed !== seed) {
      seed = G.seed; SP = spots(seed); myK = me >= 0 ? G.pl[me].k : 0; seen = new Set(); lastSec = -1; readyAt = 0;
      S?.goSpot(SP[Math.min(myK, SP.length - 1)], true); paintSpot();
    }
    if (me >= 0 && G.pl[me].k > myK) { myK = G.pl[me].k; S?.goSpot(spotNow()); paintSpot(); }
    // sem arremesso a caminho e o placar do anfitrião diferente do meu: o dele vale
    if (me >= 0 && !pending && G.pl[me].k !== myK && performance.now() > settledAt + 1200 && performance.now() > readyAt) resync();
    q('bqTip').classList.toggle('gone', shotsTaken > 1 || me < 0 || G.phase === 'over');
    runFx(G.fx);
    oppShots();
    throws.update(v);
    spectate(v);
    over(v);
    return { myTurn: false };
  }
  return {
    update,
    destroy() { dead = true; cancelAnimationFrame(tickRaf); timers.forEach(clearTimeout); timers.clear(); throws.destroy(); S?.destroy(); },
  };
}
