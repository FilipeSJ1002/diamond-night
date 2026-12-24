// Tela dos Pênaltis 3D: estádio à noite, gol com rede, e os bonecos 3D dos jogadores: quem defende no gol
// (pula no canto escolhido) e quem bate (corre e chuta). Depois do lance cada um comemora ou lamenta.
// Quem bate vê por trás da bola: toca no gol pra mirar e acerta a força no medidor.
// Quem defende vê por trás do gol: toca onde vai pular. Ninguém vê a escolha do outro até a bola sair.
import { esc, clock } from './ui.js';
import { sfx } from './truco-view.js';
import { toon } from './toons.js';
import { lookOf, voiceOf } from '../lib/cast.js';
import { createTalk, createThrows } from './fun.js';
import { loadThree, hasWebGL } from './three.js';
import { buildDoll, disposeDoll } from './doll3d.js';
import { animator } from './dollmoves.js';
import { GW, GH, SPOT, BALL_R, SWEET, flightMs } from '../lib/penaltis.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => 1 - Math.pow(1 - t, 3);
const meterAt = ms => 1 - Math.abs(((ms / 650) % 2) - 1); // 0→1→0 a cada 1,3 s

// Caminho da bola (segundos desde o chute) — o mesmo na tela 3D e na simples.
function track(k) {
  const T = flightMs(k.p) / 1000, bx = k.ball.x, by = k.ball.y;
  const h = 0.15 + (1 - Math.min(k.p, 0.9)) * 0.5, bend = bx * 0.12;
  const sgn = Math.sign(bx || (k.dive ? -k.dive.x : 1)) || 1;
  return t => {
    if (t <= T) { const u = t / T; return { x: bx * u + bend * 4 * u * (1 - u), y: BALL_R + (by - BALL_R) * u + h * 4 * u * (1 - u), z: SPOT * (1 - u), spin: 1 }; }
    const s = t - T;
    if (k.res === 'goal') {
      const u = Math.min(1, s / 0.22), zz = -1.85 * ease(u);
      const yy = s < 0.22 ? by - (by - Math.max(BALL_R, by * 0.85)) * u : Math.max(BALL_R, by * 0.85 - 4.9 * (s - 0.22) * (s - 0.22));
      return { x: bx * (1 - 0.05 * u), y: yy, z: zz, spin: 0.3, net: s < 0.9 ? 1 - s / 0.9 : 0 };
    }
    if (k.res === 'save' && !k.tip) return { hold: true, spin: 0 };
    if (k.res === 'save' || k.res === 'post') {
      // espalmou ou bateu na trave: volta pro campo quicando
      const vx = sgn * (k.res === 'post' ? 1.2 : 3.2), vy = k.res === 'post' ? 1.5 : 3, vz = k.res === 'post' ? 6 : 3.5;
      let y = by + vy * s - 4.9 * s * s, b = 0;
      if (y < BALL_R) { const t0 = (vy + Math.sqrt(vy * vy + 19.6 * (by - BALL_R))) / 9.8, s2 = s - t0, v2 = 0.45 * (vy - 9.8 * t0) * -1; y = Math.max(BALL_R, BALL_R + v2 * s2 - 4.9 * s2 * s2); b = 1; }
      return { x: bx + vx * s, y, z: vz * s * (b ? 0.85 : 1), spin: 0.6 };
    }
    // pra fora: segue reto pra arquibancada
    return { x: bx + bx * 0.15 * s * 8, y: by + 0.8 * s * 8 * 0.3, z: -s * 8, spin: 0.6, fade: Math.min(1, s / 0.8) };
  };
}
// Tamanho dos bonecos no campo (o boneco tem ~4,1 de altura → ~2,3 m, goleiro de desenho animado)
const DOLL = 0.56;
// Mergulho do goleiro: pé e ângulo pra luva chegar no ponto escolhido (do pé até a luva com o braço esticado)
const HAND = 3.32 * DOLL;
function divePose(d) {
  if (!d) return { fx: 0, fy: 0, th: 0 };
  const hx = d.x * GW, hy = Math.max(0.3, d.y * GH);
  let fx = hx * 0.3, fy = 0;
  let vx = hx - fx, vy = hy - fy;
  const L = Math.hypot(vx, vy) || 1;
  fx = hx - (vx / L) * HAND; fy = Math.max(0, hy - (vy / L) * HAND);
  vx = hx - fx; vy = hy - fy;
  return { fx, fy, th: Math.atan2(-vx, vy) };
}

// ---------- texturas na hora ----------
function canvasTex(TH, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new TH.CanvasTexture(c); t.anisotropy = 4; return t;
}
function pitchTex(TH) {
  // x de -25 a 25, z de -8 a 36 (metros)
  return canvasTex(TH, 1024, 1024, (g, W) => {
    const sx = W / 50, sz = W / 44, P = (x, z) => [(x + 25) * sx, (z + 8) * sz];
    for (let k = 0; k < 11; k++) { g.fillStyle = k % 2 ? '#2f8a3a' : '#2a7f35'; const [, a] = P(0, -8 + k * 4); g.fillRect(0, a, W, 4 * sz + 1); }
    for (let k = 0; k < 14000; k++) { g.fillStyle = Math.random() < 0.5 ? '#ffffff08' : '#0000000f'; g.fillRect(Math.random() * W, Math.random() * W, 2, 3); }
    g.strokeStyle = '#f4f8f0'; g.lineWidth = 0.12 * sx;
    const rect = (x0, z0, x1, z1) => { const [a, b] = P(x0, z0), [c, d] = P(x1, z1); g.strokeRect(a, b, c - a, d - b); };
    const [l0, gz] = P(-25, 0), [l1] = P(25, 0); g.beginPath(); g.moveTo(l0, gz); g.lineTo(l1, gz); g.stroke();
    rect(-9.16, 0, 9.16, 5.5); rect(-20.16, 0, 20.16, 16.5);
    const [px, pz] = P(0, SPOT); g.fillStyle = '#f4f8f0'; g.beginPath(); g.arc(px, pz, 0.14 * sx, 0, 7); g.fill();
    g.beginPath(); const a0 = Math.acos(5.5 / 9.15); g.ellipse(px, pz, 9.15 * sx, 9.15 * sz, Math.PI / 2, -a0, a0); g.stroke();
  });
}
function crowdTex(TH) {
  return canvasTex(TH, 1024, 256, (g, W, H) => {
    g.fillStyle = '#141826'; g.fillRect(0, 0, W, H);
    const cols = ['#ffd60a', '#38b000', '#e63946', '#3a86ff', '#f8f9fa', '#ff9f1c', '#9b5de5'];
    for (let r = 0; r < 14; r++) for (let c = 0; c < 92; c++) {
      const x = c * 11.2 + (r % 2) * 5 + Math.random() * 3, y = 10 + r * 17.5 + Math.random() * 3;
      g.fillStyle = cols[(Math.random() * cols.length) | 0]; g.globalAlpha = 0.55 + Math.random() * 0.45;
      g.fillRect(x - 4, y + 3, 8, 9);
      g.fillStyle = ['#f3cfa8', '#c98b5a', '#8d5a3b', '#e8b48c'][(Math.random() * 4) | 0]; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    for (let k = 0; k < 9; k++) { g.fillStyle = cols[k % cols.length]; const x = Math.random() * W, y = Math.random() * H * 0.7; g.fillRect(x, y, 26, 16); g.fillStyle = '#0006'; g.fillRect(x, y, 2, 30); }
  });
}
function adsTex(TH) {
  return canvasTex(TH, 2048, 96, (g, W, H) => {
    const grd = g.createLinearGradient(0, 0, W, 0); grd.addColorStop(0, '#0b2a6b'); grd.addColorStop(0.5, '#14408f'); grd.addColorStop(1, '#0b2a6b');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.font = '900 54px Outfit, system-ui, sans-serif'; g.textBaseline = 'middle';
    const words = ['DIAMOND NIGHT', '⚽ PÊNALTIS', 'QUAC QUAC', 'DIAMOND NIGHT', 'FAZ O GOL!'];
    let x = 30; let k = 0;
    while (x < W) { const w = words[k++ % words.length]; g.fillStyle = k % 2 ? '#ffd60a' : '#ffffff'; g.fillText(w, x, H / 2 + 3); x += g.measureText(w).width + 90; }
  });
}
function skyTex(TH) {
  return canvasTex(TH, 16, 256, (g, W, H) => {
    const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#05060f'); grd.addColorStop(0.45, '#0d1330'); grd.addColorStop(0.62, '#1d2350'); grd.addColorStop(1, '#141826');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
  });
}
function ballTex(TH) {
  return canvasTex(TH, 512, 256, (g, W, H) => {
    g.fillStyle = '#f7f7f2'; g.fillRect(0, 0, W, H);
    const f = (1 + Math.sqrt(5)) / 2, V = [];
    for (const a of [-1, 1]) for (const b of [-f, f]) V.push([0, a, b], [a, b, 0], [b, 0, a]);
    g.fillStyle = '#1b1b22';
    for (const [x, y, z] of V) {
      const L = Math.hypot(x, y, z), th = Math.acos(y / L), ph = Math.atan2(z / L, -x / L);
      const u = (((ph / (2 * Math.PI)) % 1) + 1) % 1, cx = u * W, cy = (th / Math.PI) * H;
      const sx = 1 / Math.max(0.25, Math.sin(th));
      for (const off of [-W, 0, W]) {
        g.beginPath();
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - Math.PI / 2; g.lineTo(cx + off + Math.cos(a) * 26 * sx, cy + Math.sin(a) * 26); }
        g.fill();
      }
    }
  });
}

function scene3d(TH, stage, st) {
  const R = new TH.WebGLRenderer({ antialias: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  R.shadowMap.enabled = true; R.shadowMap.type = TH.PCFSoftShadowMap;
  stage.prepend(R.domElement);
  const scene = new TH.Scene();
  scene.fog = new TH.Fog(0x141826, 45, 110);
  const cam = new TH.PerspectiveCamera(50, 1, 0.05, 260);
  const disposables = [], keep = o => (disposables.push(o), o);
  const std = (color, extra = {}) => new TH.MeshStandardMaterial({ color, roughness: 0.6, ...extra });

  scene.add(new TH.Mesh(new TH.SphereGeometry(150, 24, 16), new TH.MeshBasicMaterial({ map: keep(skyTex(TH)), side: TH.BackSide, fog: false })));
  scene.add(new TH.HemisphereLight(0xbfd4ff, 0x1d3a20, 0.6));
  const flood = new TH.DirectionalLight(0xffffff, 0.9);
  flood.position.set(10, 22, 18); flood.castShadow = true; flood.shadow.mapSize.set(1024, 1024);
  Object.assign(flood.shadow.camera, { left: -12, right: 12, top: 14, bottom: -6, near: 1, far: 60 });
  scene.add(flood);
  const fill = new TH.DirectionalLight(0x9fb8ff, 0.35); fill.position.set(-14, 16, -12); scene.add(fill);

  const pitch = new TH.Mesh(new TH.PlaneGeometry(50, 44), new TH.MeshStandardMaterial({ map: keep(pitchTex(TH)), roughness: 0.95 }));
  pitch.rotation.x = -Math.PI / 2; pitch.position.set(0, 0, 14); pitch.receiveShadow = true; scene.add(pitch);
  const outer = new TH.Mesh(new TH.PlaneGeometry(240, 240), new TH.MeshStandardMaterial({ color: 0x225f2b, roughness: 1 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.02; scene.add(outer);

  // arquibancadas em volta, placas de propaganda, torres de luz
  const crowd = keep(crowdTex(TH));
  const stand = (w, x, z, ry, h = 14) => {
    const t = crowd.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = TH.RepeatWrapping; t.repeat.set(w / 26, 2); keep(t);
    const m = new TH.Mesh(new TH.PlaneGeometry(w, h), new TH.MeshBasicMaterial({ map: t, color: 0x9da3bd }));
    m.position.set(x, 1.4 + h / 2 * Math.sin(0.6), z); m.rotation.set(0, ry, 0); m.rotateX(-0.6); scene.add(m);
  };
  stand(70, 0, -14, 0); stand(70, 0, 42, Math.PI); stand(60, -27, 14, Math.PI / 2); stand(60, 27, 14, -Math.PI / 2);
  const ads = keep(adsTex(TH)); ads.wrapS = TH.RepeatWrapping;
  const adBoard = (w, x, z, ry) => { const t = ads.clone(); t.needsUpdate = true; t.wrapS = TH.RepeatWrapping; t.repeat.set(w / 40, 1); keep(t); const m = new TH.Mesh(new TH.PlaneGeometry(w, 0.9), new TH.MeshBasicMaterial({ map: t })); m.position.set(x, 0.45, z); m.rotation.y = ry; scene.add(m); return t; };
  const adTex = [adBoard(44, 0, -5.5, 0), adBoard(36, -21, 14, Math.PI / 2), adBoard(36, 21, 14, -Math.PI / 2)];
  for (const [x, z] of [[-24, -9], [24, -9], [-24, 38], [24, 38]]) {
    const tw = new TH.Mesh(new TH.CylinderGeometry(0.35, 0.5, 30, 8), std(0x30364a)); tw.position.set(x, 15, z); scene.add(tw);
    const panel = new TH.Mesh(new TH.BoxGeometry(5, 3, 0.5), new TH.MeshBasicMaterial({ color: 0xfafcff })); panel.position.set(x, 30, z); panel.lookAt(0, 0, 10); scene.add(panel);
  }

  // gol: traves, rede (fundo com "barriga" quando a bola entra)
  const white = std(0xf4f6f8, { roughness: 0.35, metalness: 0.2 });
  const goal = new TH.Group(); scene.add(goal);
  const postGeo = new TH.CylinderGeometry(0.06, 0.06, GH + 0.06, 14);
  for (const s of [-1, 1]) { const p = new TH.Mesh(postGeo, white); p.position.set(s * (GW + 0.06), (GH + 0.06) / 2, 0); p.castShadow = true; goal.add(p); }
  const bar = new TH.Mesh(new TH.CylinderGeometry(0.06, 0.06, GW * 2 + 0.24, 14), white); bar.rotation.z = Math.PI / 2; bar.position.set(0, GH + 0.06, 0); bar.castShadow = true; goal.add(bar);
  const backZ = -2, backTop = 1.9;
  for (const s of [-1, 1]) { const p = new TH.Mesh(new TH.CylinderGeometry(0.03, 0.03, backTop, 8), white); p.position.set(s * GW, backTop / 2, backZ); goal.add(p); }
  const netMat = new TH.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
  const step = 0.2, cols = Math.round((GW * 2) / step), rows = Math.round(backTop / step);
  const backBase = [];
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) backBase.push([-GW + i * step, j * step]);
  const idx = (i, j) => i * (rows + 1) + j;
  const backIdx = [];
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) { if (i < cols) backIdx.push(idx(i, j), idx(i + 1, j)); if (j < rows) backIdx.push(idx(i, j), idx(i, j + 1)); }
  const backPos = new Float32Array(backBase.length * 3);
  backBase.forEach(([x, y], k) => { backPos[k * 3] = x; backPos[k * 3 + 1] = y; backPos[k * 3 + 2] = backZ; });
  const backGeo = new TH.BufferGeometry(); backGeo.setAttribute('position', new TH.BufferAttribute(backPos, 3)); backGeo.setIndex(backIdx);
  goal.add(new TH.LineSegments(backGeo, netMat));
  const pts = [];
  // teto e laterais
  for (let i = 0; i <= cols; i++) { const x = -GW + i * step; pts.push(x, GH, 0, x, backTop, backZ); }
  for (let j = 0; j <= 10; j++) { const u = j / 10; pts.push(-GW, GH + (backTop - GH) * u, backZ * u, GW, GH + (backTop - GH) * u, backZ * u); }
  for (const s of [-1, 1]) {
    for (let j = 0; j <= 12; j++) { const y = (j / 12) * GH; const zb = y <= backTop ? backZ : backZ * (GH - y) / (GH - backTop); pts.push(s * GW, y, 0, s * GW, y, zb); }
    for (let j = 0; j <= 10; j++) { const z = (j / 10) * backZ, top = GH + (backTop - GH) * (z / backZ); pts.push(s * GW, 0, z, s * GW, top, z); }
  }
  const sideGeo = new TH.BufferGeometry(); sideGeo.setAttribute('position', new TH.Float32BufferAttribute(pts, 3));
  goal.add(new TH.LineSegments(sideGeo, netMat));
  function bulge(bx, by, amt) {
    for (let k = 0; k < backBase.length; k++) {
      const [x, y] = backBase[k], d2 = (x - bx) ** 2 + (y - by) ** 2;
      backPos[k * 3 + 2] = backZ - amt * 0.9 * Math.exp(-d2 / 0.45);
    }
    backGeo.attributes.position.needsUpdate = true;
  }

  // goleiro: o boneco de quem defende, com luvas. duck = pés (posição), body = gira no pulo
  const duck = new TH.Group(); scene.add(duck);
  const body = new TH.Group(); duck.add(body);
  const gloveM = std(0xb5ff3a, { roughness: 0.5 });
  const arms = [];
  let keeper = null, keeperKey = '', kAnim = null;
  // quem bate: fica de lado antes da corrida, fora da frente do gol
  const kickerG = new TH.Group(); scene.add(kickerG);
  let kicker = null, kickerKey = '', bAnim = null;
  const START = { x: -1.45, z: SPOT + 1.0 }, AT_BALL = { x: -0.32, z: SPOT + 0.34 }, PARTY = { x: -2.6, z: SPOT - 6 };
  const shadowsOn = d => d.traverse(o => { if (o.isMesh && o.geometry.type !== 'CircleGeometry') o.castShadow = true; });
  function setKeeper(look) {
    const k = JSON.stringify(look || {}); if (k === keeperKey) return; keeperKey = k;
    if (keeper) { body.remove(keeper); disposeDoll(keeper); }
    keeper = buildDoll(TH, look); keeper.scale.setScalar(DOLL); shadowsOn(keeper); body.add(keeper);
    keeper.userData.parts.shadow.visible = false;
    kAnim = animator(keeper);
    arms.length = 0;
    for (const [s, a] of [[-1, keeper.userData.parts.left], [1, keeper.userData.parts.right]]) {
      const hand = a.children[a.children.length - 1];
      const gl = new TH.Mesh(new TH.SphereGeometry(0.2, 14, 10), gloveM); gl.position.copy(hand.position); gl.scale.set(1, 1.15, 0.75); gl.castShadow = true; a.add(gl);
      arms.push({ g: a, s, glove: gl });
    }
  }
  function setKicker(look) {
    const k = JSON.stringify(look || {}); if (k === kickerKey) return; kickerKey = k;
    if (kicker) { kickerG.remove(kicker); disposeDoll(kicker); }
    kicker = buildDoll(TH, look); kicker.scale.setScalar(DOLL); shadowsOn(kicker); kickerG.add(kicker);
    kicker.userData.parts.shadow.visible = false;
    bAnim = animator(kicker);
  }
  setKeeper({}); setKicker({});
  duck.position.set(0, 0, 0.35);
  // reação depois do lance: goleiro e batedor (gesto do animador por cima da pose)
  let react = null;

  // bola na marca e mira
  const ballGeo = new TH.SphereGeometry(BALL_R, 28, 18);
  const ball = new TH.Mesh(ballGeo, new TH.MeshStandardMaterial({ map: keep(ballTex(TH)), roughness: 0.5, transparent: true }));
  ball.castShadow = true; scene.add(ball);
  const aimRing = new TH.Mesh(new TH.RingGeometry(0.2, 0.28, 32), new TH.MeshBasicMaterial({ color: 0xffd35c, transparent: true, opacity: 0.95, side: TH.DoubleSide, depthTest: false }));
  aimRing.renderOrder = 5; scene.add(aimRing);
  const aimDot = new TH.Mesh(new TH.CircleGeometry(0.06, 16), aimRing.material); aimRing.add(aimDot);
  const diveRing = new TH.Mesh(new TH.RingGeometry(0.42, 0.52, 36), new TH.MeshBasicMaterial({ color: 0xb5ff3a, transparent: true, opacity: 0.9, side: TH.DoubleSide, depthTest: false }));
  diveRing.renderOrder = 5; scene.add(diveRing);
  aimRing.visible = diveRing.visible = false;

  // câmeras: quem bate fica atrás da bola; quem defende, atrás do gol
  const CAMS = {
    kick: { p: [0, 1.55, SPOT + 4.4], l: [0, 1.3, 0], span: 8.8 },
    keep: { p: [0, 2.9, -8.5], l: [0, 1.1, 6], span: 9 },
  };
  let role = 'kick', dolly = 0;
  const camNow = { p: [...CAMS.kick.p], l: [...CAMS.kick.l] };
  function size() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    R.setSize(w, h, false); cam.aspect = w / h;
    const c = CAMS[role], dist = Math.hypot(c.p[2] - 0, c.p[1] - 1.2);
    const hf = 2 * Math.atan(c.span / 2 / dist);
    cam.fov = clamp((2 * Math.atan(Math.tan(hf / 2) / cam.aspect) * 180) / Math.PI, 36, 86);
    cam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(size); ro.observe(stage); size();

  let play = null, pose = { fx: 0, fy: 0, th: 0 }, lean = 0, shake = 0, raf = 0, T = 0;
  const clk = new TH.Clock();
  function setPose(fx, fy, th, armUp) {
    duck.position.set(fx, fy, 0.35); body.rotation.z = th;
    if (!keeper) return;
    kAnim.tick(T);
    if (react?.keep && !armUp) return; // comemorando/lamentando: o gesto manda no corpo
    const P = keeper.userData.parts;
    // braços: abertos esperando, esticados no pulo; pernas abertas
    for (const a of arms) { a.g.rotation.z = a.s * (armUp ? 2.95 : 0.75 + Math.sin(T * 5) * 0.08); a.g.rotation.x = armUp ? 0 : -0.35; }
    P.legL.rotation.z = -(armUp ? 0.35 : 0.16); P.legR.rotation.z = armUp ? 0.35 : 0.16;
    P.upper.rotation.x = armUp ? 0 : 0.12; P.head.rotation.x = armUp ? 0 : -0.1;
  }
  // batedor: parado esperando, corre até a bola e chuta (t em segundos; t=0 é o chute)
  function kickerPose(t) {
    if (!kicker) return;
    const P = kicker.userData.parts;
    bAnim.tick(T);
    let x = START.x, z = START.z, yaw = Math.PI + 0.42, run = 0, swing = 0;
    if (t != null && t > -0.66) {
      const u = clamp((t + 0.65) / 0.55, 0, 1);
      x = START.x + (AT_BALL.x - START.x) * u; z = START.z + (AT_BALL.z - START.z) * u;
      yaw = Math.PI + 0.42 * (1 - u) + 0.12 * u; run = u < 1 ? 1 : 0;
      // chute: perna direita vai pra trás e solta pra frente na hora do toque
      swing = t < -0.1 ? clamp((t + 0.2) / 0.1, 0, 1) * 0.9 : t < 0.12 ? 0.9 - (t + 0.1) / 0.22 * 2.2 : Math.max(-1.3, -1.3 + (t - 0.12) * 2);
      if (t > 1.2) swing = 0;
      // depois do chute: corre uns metros pra frente (sai da frente da câmera) e vira pra comemorar de frente
      if (t > 0.3) {
        const v = clamp((t - 0.3) / 1.1, 0, 1), e = ease(v);
        x = AT_BALL.x + (PARTY.x - AT_BALL.x) * e; z = AT_BALL.z + (PARTY.z - AT_BALL.z) * e;
        run = v < 1 ? 1 : 0; swing = 0;
        const turn = clamp((t - 1.3) / 0.4, 0, 1);
        yaw = Math.PI + 0.25 + (0.3 - Math.PI - 0.25) * turn;
      }
    }
    kickerG.position.set(x, 0, z); kickerG.rotation.y = yaw;
    if (react?.kick) return;
    const step = Math.sin(T * 16) * 0.6 * run;
    P.legL.rotation.x = run ? step : 0;
    P.legR.rotation.x = run ? -step : swing;
    P.left.rotation.x = run ? -step * 0.8 : swing * 0.4; P.right.rotation.x = run ? step * 0.8 : 0;
    P.left.rotation.z = -0.25 - Math.abs(swing) * 0.3; P.right.rotation.z = 0.2;
    P.upper.rotation.x = run ? 0.12 : -swing * 0.08;
    kicker.position.y = run ? Math.abs(Math.sin(T * 16)) * 0.08 : 0;
  }
  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clk.getDelta(), 0.05); T += dt;
    // câmera
    const c = CAMS[role];
    for (let i = 0; i < 3; i++) { camNow.p[i] += (c.p[i] - camNow.p[i]) * Math.min(1, dt * 4); camNow.l[i] += (c.l[i] - camNow.l[i]) * Math.min(1, dt * 4); }
    const sh = shake > 0 ? (Math.random() - 0.5) * shake * 0.12 : 0; shake = Math.max(0, shake - dt * 2.5);
    cam.position.set(camNow.p[0] + sh, camNow.p[1] + sh, camNow.p[2] - (role === 'kick' ? dolly * 1.4 : 0));
    cam.lookAt(camNow.l[0], camNow.l[1], camNow.l[2]);
    adTex.forEach(t => { t.offset.x = (T * 0.04) % 1; });
    const now = performance.now();
    if (play) {
      const t = (now - play.t0) / 1000, k = play.k, Tf = play.T;
      dolly = t < 0 ? clamp(1 + t / 0.65, 0, 1) : Math.max(0, 1 - t * 1.5);
      // goleiro: espera, pula no tempo certo, cai no chão
      const d0 = Tf * 0.22, up = t - Tf - 1.25; // up > 0: goleiro que não tomou gol já se levantou
      if (t < d0 || !play.pose) setPose(Math.sin(T * 3) * 0.15, 0, 0, false);
      else if (up > 0 && k.res !== 'goal') {
        const P = play.pose, g = clamp(up / 0.35, 0, 1), th = (Math.sign(P.th) * Math.PI / 2) * (Math.abs(P.th) > 0.3 ? 1 - g : 0);
        setPose(P.fx, 0, th, g < 1);
      } else {
        const u = clamp((t - d0) / (Tf - d0), 0, 1), e = ease(u), P = play.pose;
        let fy = P.fy * e + Math.sin(u * Math.PI) * 0.25 * Math.abs(Math.sin(P.th));
        let th = P.th * e;
        const fall = clamp((t - Tf - 0.45) / 0.4, 0, 1);
        if (fall > 0) { fy = Math.max(0, fy - fall * (fy + 0.0)); th = P.th + (Math.sign(P.th) * Math.PI / 2 - P.th) * fall * (Math.abs(P.th) > 0.3 ? 1 : 0); }
        setPose(P.fx * e, fy, th, true);
      }
      if (t >= 0) {
        const q = play.f(t);
        if (q.hold) {
          const gp = arms[play.pose && play.pose.th > 0 ? 0 : 1].glove.getWorldPosition(new TH.Vector3());
          ball.position.lerp(gp, Math.min(1, dt * 12));
        } else { ball.position.set(q.x, q.y, q.z); ball.rotation.x -= dt * 22 * (q.spin ?? 1); ball.rotation.y += dt * 6 * (q.spin ?? 1); }
        ball.material.opacity = 1 - (q.fade || 0);
        if (q.net != null) bulge(k.ball.x, k.ball.y, q.net);
        if (!play.hit && t >= Tf) { play.hit = 1; if (k.res !== 'out') shake = k.res === 'goal' ? 0.6 : 1; }
      } else ball.position.set(0, BALL_R, SPOT);
      // depois do lance: quem bate comemora ou lamenta; o goleiro que não tomou gol levanta e comemora
      if (!react && t > Math.max(Tf + 0.35, 1.75)) {
        react = { kick: true, keep: false };
        bAnim?.play(k.res === 'goal' ? 'cheer' : k.res === 'save' ? 'sad' : 'shock', 2);
      }
      if (react && !react.keep && k.res !== 'goal' && t > Tf + 1.6) { react.keep = true; kAnim?.play('cheer', 2); }
      kickerPose(t);
    } else {
      dolly = 0;
      ball.position.set(0, BALL_R, SPOT); ball.material.opacity = 1;
      const target = st.diveLean();
      lean += ((target ? clamp(-target.x * 0.35, -0.35, 0.35) : 0) - lean) * Math.min(1, dt * 5);
      setPose(RM ? 0 : Math.sin(T * 2.4) * 0.18, RM ? 0 : Math.abs(Math.sin(T * 4.8)) * 0.04, lean, false);
      kickerPose(null);
    }
    aimRing.lookAt(cam.position); diveRing.lookAt(cam.position);
    const pul = 1 + Math.sin(T * 6) * 0.06; aimRing.scale.setScalar(pul);
    R.render(scene, cam);
  }
  raf = requestAnimationFrame(frame);

  const ray = new TH.Raycaster(), plane = new TH.Plane(new TH.Vector3(0, 0, 1), 0), hit = new TH.Vector3(), ndc = new TH.Vector2();
  return {
    setRole(r) {
      const nr = r === 'keep' ? 'keep' : 'kick';
      if (nr !== role) { role = nr; camNow.p = [...CAMS[role].p]; camNow.l = [...CAMS[role].l]; }
      size();
    },
    reset() { play = null; react = null; bulge(0, 0, 0); aimRing.visible = diveRing.visible = false; },
    // bonecos de quem defende e de quem bate
    players(keeperLook, kickerLook) { setKeeper(keeperLook); setKicker(kickerLook); },
    pick(cx, cy) {
      const r = stage.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, cam);
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      if (Math.abs(hit.x) > GW * 1.6 || hit.y > GH * 1.8 || hit.y < -0.6) return null;
      return { x: clamp(hit.x / GW, -1.3, 1.3), y: clamp(hit.y / GH, 0, 1.4) };
    },
    mark(kind, p) {
      aimRing.visible = kind === 'aim' && !!p; diveRing.visible = kind === 'dive' && !!p;
      if (!p) return;
      (kind === 'aim' ? aimRing : diveRing).position.set(p.x * GW, Math.max(0.12, p.y * GH), kind === 'aim' ? 0.08 : 0.6);
    },
    play(k, t0) {
      aimRing.visible = diveRing.visible = false;
      play = { k, t0, T: flightMs(k.p) / 1000, f: track(k), pose: k.dive ? divePose(k.dive) : null, hit: 0 }; react = null;
    },
    destroy() {
      cancelAnimationFrame(raf); ro.disconnect();
      scene.traverse(o => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => x.dispose?.()); });
      disposables.forEach(t => t.dispose?.());
      try { R.dispose(); R.forceContextLoss(); } catch { /* nada */ }
      R.domElement.remove();
    },
  };
}

// Modo simples (sem 3D): o gol desenhado, toque pra mirar/pular, a bola anda até o ponto.
function sceneFlat(stage) {
  const el = document.createElement('div'); el.className = 'pk-flat';
  el.innerHTML = '<div class="pk-fgoal"><i class="pk-fduck">🦆</i><b class="pk-fmark"></b><span class="pk-fball">⚽</span></div>';
  stage.prepend(el);
  const goalEl = el.querySelector('.pk-fgoal'), duck = el.querySelector('.pk-fduck'), mark = el.querySelector('.pk-fmark'), ball = el.querySelector('.pk-fball');
  const toPct = p => ({ l: 50 + (p.x * 50) / 1.3, b: (p.y * 100) / 1.4 });
  let raf = 0;
  const home = () => { ball.style.cssText = 'left:50%;bottom:-24%;transform:translate(-50%,0) scale(1.4)'; duck.style.cssText = 'left:50%;bottom:0;transform:translateX(-50%)'; };
  home();
  return {
    setRole() {}, players() {},
    reset() { cancelAnimationFrame(raf); home(); mark.hidden = true; },
    pick(cx, cy) {
      const r = goalEl.getBoundingClientRect();
      const x = ((cx - r.left) / r.width - 0.5) * 2 * 1.3, y = (1 - (cy - r.top) / r.height) * 1.4;
      if (y < -0.3 || Math.abs(x) > 1.8) return null;
      return { x: clamp(x, -1.3, 1.3), y: clamp(y, 0, 1.4) };
    },
    mark(kind, p) { mark.hidden = !p; if (!p) return; const q = toPct(p); mark.className = 'pk-fmark ' + kind; mark.style.left = q.l + '%'; mark.style.bottom = q.b + '%'; },
    play(k, t0) {
      mark.hidden = true;
      const T = flightMs(k.p) / 1000, end = toPct({ x: k.ball.x / GW, y: k.ball.y / GH }), dv = k.dive ? toPct(k.dive) : null;
      const step = () => {
        const t = (performance.now() - t0) / 1000;
        if (t >= 0) {
          const u = clamp(t / T, 0, 1);
          ball.style.cssText = `left:${50 + (end.l - 50) * u}%;bottom:${-24 + (end.b + 24) * u}%;transform:translate(-50%,0) scale(${1.4 - u * 0.6})`;
          if (dv) { const e = ease(clamp((t - T * 0.2) / (T * 0.8), 0, 1)); duck.style.cssText = `left:${50 + (dv.l - 50) * e}%;bottom:${dv.b * e * 0.7}%;transform:translateX(-50%) rotate(${(dv.l - 50) * e * 1.6}deg)`; }
        }
        if (t < T + 1.5) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    },
    destroy() { cancelAnimationFrame(raf); el.remove(); },
  };
}

export function mount(root, ctx) {
  root.innerHTML = `<div class="pk">
    <div class="pk-stage" id="pkStage">
      <div class="pk-hud">
        <div class="pk-card me" id="pkMe"></div>
        <div class="pk-score" id="pkScore"><b>0 × 0</b><span id="pkRound"></span><i id="pkClock"></i></div>
        <div class="pk-card opp" id="pkOpp"></div>
      </div>
      <div class="pk-role" id="pkRole"></div>
      <div class="pk-meter" id="pkMeter" hidden><b style="bottom:${SWEET[0] * 100}%;height:${(SWEET[1] - SWEET[0]) * 100}%"></b><i></i><span>Força</span></div>
      <div class="pk-bottom">
        <p class="pk-tip" id="pkTip"></p>
        <button class="btn gold pk-go" id="pkGo" hidden></button>
      </div>
      <div class="pk-big" id="pkBig"></div>
      <p class="pk-load" id="pkLoad">Acendendo os refletores…</p>
    </div>
    <div class="du-over" id="pkOver" hidden><div class="du-over-in" id="pkOverIn"></div></div>
    <div class="du-spect" id="pkSpect" hidden></div>
  </div>`;
  const q = id => root.querySelector('#' + id);
  const stage = q('pkStage');
  let V = null, G = null, me = -1, S = null, dead = false, curN = -1, role = 'watch', lastFx = null, seen = null, first = true;
  let aim = null, dive = null, meter = 0, sent = false, dragging = false, playing = null;
  const timers = new Set(), expr = {};
  const later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); f(); }, Math.max(0, ms)); timers.add(t); };
  const st = { diveLean: () => (role === 'keep' && !sent ? dive : null) };

  // ---------- rostos e falas ----------
  const leftSeat = () => (me >= 0 ? me : 0), cardOf = s => (s === leftSeat() ? q('pkMe') : q('pkOpp'));
  const faceSvg = s => toon(lookOf(V?.seats[s]), expr[s] || 'none');
  function setExpr(s, e, ms = 1500) {
    expr[s] = e; const el = cardOf(s).querySelector('.toon'); if (el && V) el.innerHTML = faceSvg(s);
    const k = Math.random(); expr['k' + s] = k;
    later(() => { if (expr['k' + s] === k) { expr[s] = 'none'; const f = cardOf(s).querySelector('.toon'); if (f && V) f.innerHTML = faceSvg(s); } }, ms);
  }
  const talkRaw = createTalk(s => cardOf(s).querySelector('.pk-face'));
  const MOODEXP = { shout: 'shout', mock: 'laugh', brag: 'smug', sad: 'sad', normal: 'smug' };
  const talk = (s, text, mood = 'normal') => { const info = V?.seats[s]; if (talkRaw(s, text, mood, info?.bot ? voiceOf(info.ch) : 0)) setExpr(s, MOODEXP[mood] || 'smug', 1600); };
  const throws = createThrows({
    anchor: s => cardOf(s).querySelector('.toon'), send: ctx.send, stage,
    onHit: (s, nice, line) => { setExpr(s, nice ? 'love' : 'hit', 1600); if (line) later(() => talk(s, line, nice ? 'normal' : 'sad'), 250); },
  });
  throws.setMe(() => V?.me.seat ?? -1);

  function big(text, cls = '', ms = 1700) {
    const b = q('pkBig'); b.textContent = text; b.className = 'pk-big on ' + cls;
    const k = Math.random(); b.dataset.k = k; later(() => { if (b.dataset.k == k) b.className = 'pk-big'; }, ms);
  }

  // ---------- 3D ----------
  function useScene(sc) { S = sc; q('pkLoad')?.remove(); sync(true); }
  function flat() { if (dead) return; q('pkLoad').textContent = ''; useScene(sceneFlat(stage)); stage.classList.add('is-flat'); }
  if (hasWebGL()) loadThree().then(TH => { if (dead) return; try { useScene(scene3d(TH, stage, st)); } catch (e) { console.warn(e); flat(); } }).catch(flat);
  else flat();

  // ---------- controles ----------
  function send() {
    if (sent || !G || G.phase !== 'aim') return;
    // se o anfitrião não aceitar, libera pra escolher de novo (a não ser que a cobrança já tenha andado)
    const n = G.n, back = ok => { if (ok === false && G && G.n === n && G.phase === 'aim' && !G.mine) { sent = false; paintControls(); } };
    if (role === 'kick' && aim) { const p = meter ? meterAt(performance.now() - meter) : 0.5; Promise.resolve(ctx.act({ t: 'kick', x: aim.x, y: aim.y, p: Math.round(p * 1000) / 1000 })).then(back); sent = true; meter = 0; sfx('pop'); }
    else if (role === 'keep' && dive) { Promise.resolve(ctx.act({ t: 'dive', x: dive.x, y: dive.y })).then(back); sent = true; sfx('pop'); }
    paintControls();
  }
  function setPoint(p) {
    if (!p || sent || !G || G.phase !== 'aim') return;
    if (role === 'kick') { if (meter) return; aim = p; S?.mark('aim', p); }
    else if (role === 'keep') { dive = { x: clamp(p.x, -1, 1), y: clamp(p.y, 0, 1) }; S?.mark('dive', dive); }
    paintControls();
  }
  function goBtn() {
    if (role === 'kick') { if (!aim) return; if (!meter) { meter = performance.now(); paintControls(); return; } send(); }
    else if (role === 'keep') send();
  }
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('button, .pk-card')) return;
    if (role === 'kick' && meter && !sent) { send(); return; }
    if (role === 'watch' || sent || !S) return;
    dragging = true; stage.setPointerCapture?.(e.pointerId);
    setPoint(S.pick(e.clientX, e.clientY));
  });
  stage.addEventListener('pointermove', e => { if (dragging && S) setPoint(S.pick(e.clientX, e.clientY)); });
  const up = () => { dragging = false; };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  q('pkGo').addEventListener('click', goBtn);
  function onKey(e) {
    if (!G || G.phase !== 'aim' || sent || role === 'watch' || e.target.closest('input, textarea')) return;
    const cur = (role === 'kick' ? aim : dive) || { x: 0, y: 0.5 };
    const mv = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key];
    if (mv) { e.preventDefault(); setPoint({ x: clamp(cur.x + mv[0], -1.3, 1.3), y: clamp(cur.y + mv[1], 0, 1.4) }); }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!(role === 'kick' ? aim : dive)) setPoint(cur); else goBtn(); }
  }
  addEventListener('keydown', onKey);
  root.addEventListener('click', e => {
    const f = e.target.closest('.pk-card .toon');
    if (f && V) { const s = +f.closest('[data-seat]').dataset.seat; if (s !== V.me.seat) throws.menu(s, f); return; }
    const op = e.target.closest('[data-op]'); if (op) { ctx.send(op.dataset.op); return; }
    const sit = e.target.closest('[data-sit]'); if (sit) ctx.send('sit', { seat: +sit.dataset.sit });
    if (e.target.closest('[data-peek]')) q('pkOver').classList.toggle('peek');
  });

  function paintControls() {
    const go = q('pkGo'), tip = q('pkTip'), aimPh = G && G.phase === 'aim';
    let label = '', dis = false, text = '';
    const other = role === 'kick' ? G?.keeper : G?.kicker, otherName = other >= 0 ? V?.seats[other]?.name || 'o outro' : '';
    const otherLocked = aimPh && other >= 0 && G.locked[other];
    if (!aimPh || role === 'watch') { go.hidden = true; text = role === 'watch' && aimPh ? 'Você está assistindo' : ''; }
    else if (sent) { go.hidden = true; text = otherLocked ? 'Lá vai!' : role === 'kick' ? `Esperando ${otherName} escolher o canto…` : `Esperando ${otherName} bater…`; }
    else if (role === 'kick') {
      go.hidden = false;
      if (!aim) { dis = true; label = 'Mire primeiro'; text = 'Toque no gol onde você quer chutar (dá pra arrastar)'; }
      else if (!meter) { label = 'Bater! ⚽'; text = 'Agora acerte a força: pare o medidor na faixa verde'; }
      else { label = 'AGORA!'; text = 'Toque na tela quando o medidor estiver no verde'; }
      if (otherLocked) text = `${otherName} já escolheu o canto… ` + text;
    } else {
      go.hidden = false;
      if (!dive) { dis = true; label = 'Escolha o canto'; text = 'Toque no gol onde você vai pular'; }
      else { label = 'Pular aqui! 🧤'; text = 'Pode trocar o canto até confirmar'; }
      if (otherLocked) text = `${otherName} já escolheu… ` + text;
    }
    go.disabled = dis; if (label && go.textContent !== label) go.textContent = label;
    go.classList.toggle('hot', role === 'kick' && !!meter && !sent);
    if (tip.textContent !== text) tip.textContent = text;
    tip.hidden = !text;
    q('pkMeter').hidden = !(role === 'kick' && aimPh && !sent && meter);
  }

  // ---------- placar ----------
  const shown = k => clock.toLocal(k.arr) <= Date.now();
  function card(el, s) {
    const p = V.seats[s]; if (!p) { el.innerHTML = ''; return; }
    if (el.dataset.seat != s || !el.querySelector('.toon')) {
      el.dataset.seat = s;
      el.innerHTML = `<div class="pk-face"><button class="toon" aria-label="${s === me ? 'Você' : 'Jogar algo em ' + esc(p.name)}">${faceSvg(s)}</button></div>
        <div class="pk-who"><b>${esc(p.name)}${s === me ? ' <small>(você)</small>' : ''}</b><em class="pk-tag"></em><span class="pk-dots"></span></div>`;
    }
    const mine = G.kicks.filter(k => k.s === s), vis = mine.filter(shown);
    const slots = Math.max(G.total, vis.length + (G.phase === 'over' ? 0 : 1) * (G.sudden ? 1 : 0), G.total);
    let dots = '';
    for (let i = 0; i < slots; i++) { const k = vis[i]; dots += `<i class="${k ? (k.res === 'goal' ? 'in' : 'out') : ''}">${k ? (k.res === 'goal' ? '✔' : '✘') : ''}</i>`; }
    const dEl = el.querySelector('.pk-dots'); if (dEl.innerHTML !== dots) dEl.innerHTML = dots;
    const tag = G.phase === 'aim' ? (G.kicker === s ? 'bate ⚽' : 'no gol 🧤') + (G.locked[s] ? ' · pronto' : '') : '';
    const tEl = el.querySelector('.pk-tag'); if (tEl.textContent !== tag) tEl.textContent = tag;
    el.classList.toggle('turn', G.phase === 'aim' && !G.locked[s]);
  }
  let tickRaf = 0, lastSec = -1;
  function hudLoop() {
    tickRaf = requestAnimationFrame(hudLoop);
    if (!G || !V) return;
    const vis = G.kicks.filter(shown), sc = [0, 1].map(s => vis.filter(k => k.s === s && k.res === 'goal').length);
    const l = leftSeat(), r = 1 - l, txt = `${sc[l]} × ${sc[r]}`;
    const b = q('pkScore').firstChild; if (b.textContent !== txt) b.textContent = txt;
    const n = Math.floor(vis.length / 2) + 1;
    const round = G.phase === 'over' ? 'Fim' : G.sudden && vis.length >= G.total * 2 ? 'Morte súbita' : `Cobrança ${Math.min(n, G.total)} de ${G.total}`;
    if (q('pkRound').textContent !== round) q('pkRound').textContent = round;
    let clk = '';
    if (G.phase === 'aim' && G.deadline) {
      const s = Math.max(0, Math.ceil((clock.toLocal(G.deadline) - Date.now()) / 1000)); clk = s + 's';
      if (s <= 3 && s !== lastSec && s > 0 && !sent && role !== 'watch') { lastSec = s; sfx('clack'); }
      if (!sent && role !== 'watch' && clock.toLocal(G.deadline) - Date.now() < 350 && (role === 'kick' ? aim : dive)) send();
    }
    if (q('pkClock').textContent !== clk) q('pkClock').textContent = clk;
    card(q('pkMe'), l); card(q('pkOpp'), r);
    if (meter && !sent) { const p = meterAt(performance.now() - meter), m = q('pkMeter'); m.querySelector('i').style.height = p * 100 + '%'; m.classList.toggle('hot', p > SWEET[1]); }
  }
  tickRaf = requestAnimationFrame(hudLoop);

  // ---------- cobranças ----------
  const RES = {
    goal: k => (k.inPost ? ['GOLAÇO!', 'gold'] : ['GOOOL!', 'gold']),
    save: k => (k.tip ? ['ESPALMOU!', 'cyan'] : ['DEFENDEU!', 'cyan']),
    post: k => (k.bar ? ['NO TRAVESSÃO!', 'red'] : ['NA TRAVE!', 'red']),
    out: k => (k.over ? ['POR CIMA!', 'red'] : ['PRA FORA!', 'red']),
  };
  function animate(k) {
    const t0 = performance.now() + (clock.toLocal(k.at) - Date.now());
    playing = k;
    if (S) { S.players(lookOf(V.seats[k.kp]), lookOf(V.seats[k.s])); S.play(k, t0); }
    const wait = clock.toLocal(k.at) - Date.now(), arr = clock.toLocal(k.arr) - Date.now();
    later(() => sfx('whoosh'), wait);
    later(() => {
      const [t, cls] = RES[k.res](k);
      big(t, cls);
      const mine = me >= 0 && (k.s === me || k.kp === me), good = (k.res === 'goal') === (k.s === me);
      if (k.res === 'goal') { sfx('horn'); later(() => sfx(mine && !good ? 'wah' : 'fanfare', 0.25), 200); }
      else if (k.res === 'save') { sfx('slap'); later(() => sfx('quack'), 250); }
      else if (k.res === 'post') sfx('clack');
      else sfx('ooh');
      setExpr(k.s, k.res === 'goal' ? 'laugh' : 'sad', 1800); setExpr(k.kp, k.res === 'goal' ? 'sad' : 'laugh', 1800);
    }, arr);
  }
  function sync(instant) {
    if (!G) return;
    if (seen === null) seen = new Set(G.kicks.filter(k => clock.toLocal(k.arr) < Date.now() - 1500).map(k => k.id));
    if (G.phase === 'aim' && G.n !== curN) {
      curN = G.n; aim = null; dive = null; meter = 0; sent = !!G.mine; playing = null;
      role = me < 0 ? 'watch' : G.kicker === me ? 'kick' : 'keep';
      if (S) { S.reset(); S.setRole(role === 'keep' ? 'keep' : 'kick'); S.players(lookOf(V.seats[G.keeper]), lookOf(V.seats[G.kicker])); }
      const banner = q('pkRole');
      banner.textContent = role === 'kick' ? 'Sua vez de bater!' : role === 'keep' ? 'Você está no gol!' : `${V.seats[G.kicker]?.name || '?'} vai bater`;
      banner.className = 'pk-role on ' + role;
      later(() => (banner.className = 'pk-role'), 1800);
      if (!instant && role !== 'watch') sfx('ding');
    }
    if (S && !playing && G.phase !== 'aim') S.setRole(role === 'keep' ? 'keep' : 'kick');
    for (const k of G.kicks) { if (seen.has(k.id)) continue; seen.add(k.id); animate(k); }
    if (G.phase === 'aim' && G.mine) sent = true;
    paintControls();
  }

  function runFx(list) {
    const nowHost = clock.now();
    if (lastFx === null) lastFx = Math.max(0, ...list.filter(e => e.at < nowHost - 1200).map(e => e.id));
    for (const e of list) {
      if (e.id <= lastFx) continue;
      lastFx = Math.max(lastFx, e.id);
      const go = () => {
        if (e.k === 'say') talk(e.s, e.t, e.mood);
        else if (e.k === 'stamp') big(e.t, 'wide', 1800);
        else if (e.k === 'coin') { const n = V.seats[e.s]?.name || '?'; big(e.s === me ? 'Você começa!' : `${n} começa`, 'wide', 1800); sfx('coins'); }
        else if (e.k === 'lock' && e.s !== me && me >= 0) sfx('knock');
      };
      const wait = clock.toLocal(e.at) - Date.now();
      if (wait > 20) later(go, wait); else go();
    }
  }

  function over(v) {
    const o = q('pkOver');
    if (v.status !== 'ended') { o.hidden = true; delete o.dataset.done; return; }
    const [a, b] = G.goals;
    const title = G.draw ? 'Empate!' : G.winner === me ? 'Você venceu nos pênaltis!' : `${v.seats[G.winner]?.name || '?'} venceu!`;
    const saves = me >= 0 ? G.kicks.filter(k => k.kp === me && k.res === 'save').length : 0;
    const mine = me >= 0 ? G.kicks.filter(k => k.s === me) : [];
    const stats = me >= 0 ? `<p class="pk-stats">Você: ${mine.filter(k => k.res === 'goal').length} de ${mine.length} cobranças · ${saves} defesa${saves === 1 ? '' : 's'}</p>` : '';
    const html = `<h2>${esc(title)}</h2><p>${esc(v.seats[0]?.name)} ${a} × ${b} ${esc(v.seats[1]?.name)}${G.sudden ? ' (na morte súbita)' : ''}</p>${stats}
      ${v.host ? '<div class="row center"><button class="btn gold" data-op="restart">Revanche</button><button class="btn line" data-op="lobby">Voltar ao lobby</button></div>' : '<p class="hint">Esperando o anfitrião decidir a revanche…</p>'}
      <button class="btn ghost small du-peek" data-peek>Ver o gramado</button>`;
    if (q('pkOverIn').innerHTML !== html) q('pkOverIn').innerHTML = html;
    o.hidden = false;
    if (!o.dataset.done) { o.dataset.done = 1; sfx(G.draw ? 'ooh' : G.winner === me || me < 0 ? 'fanfare' : 'wah', 0.3); }
  }
  function spectate(v) {
    const sp = q('pkSpect');
    if (v.me.seat >= 0 || v.status !== 'playing') { sp.hidden = true; return; }
    const bots = v.seats.map((s, i) => (s && s.bot ? i : -1)).filter(i => i >= 0);
    sp.innerHTML = `<span>Você está assistindo.</span>${bots.map(i => `<button class="btn line small" data-sit="${i}">Assumir ${esc(v.seats[i].name)}</button>`).join('')}`;
    sp.hidden = false;
  }

  function update(v) {
    const prevG = G;
    V = v; G = v.g;
    if (!G) return {};
    me = v.me.seat;
    if (prevG && G.kicks.length < prevG.kicks.length) { seen = null; curN = -1; lastFx = null; } // revanche
    sync(first); first = false;
    runFx(G.fx);
    throws.update(v);
    spectate(v);
    over(v);
    return { myTurn: G.phase === 'aim' && me >= 0 && !G.locked[me] };
  }
  return {
    update,
    destroy() { dead = true; cancelAnimationFrame(tickRaf); removeEventListener('keydown', onKey); timers.forEach(clearTimeout); timers.clear(); throws.destroy(); S?.destroy(); },
  };
}
