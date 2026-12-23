// Tela da Sinuca 3D: mesa debaixo de um lustre, bolas numeradas que giram de verdade (o giro vem da
// física), taco, linha de mira com bola fantasma, efeito (onde o taco pega na branca) e força puxando
// o taco. Cada aparelho recalcula a tacada que o anfitrião mandou, quadro a quadro.
// As caçapas são buracos de verdade: o pano e a madeira são recortados e a bola afunda dentro.
// Cada mesa (bar, boteco, clube, neon) tem a sua medida (vem do bilhar.js) e a sua cara (aqui).
// Sem WebGL, a mesma mesa aparece vista de cima, desenhada em 2D, com os mesmos controles.
import { esc, clock } from './ui.js';
import { sfx } from './truco-view.js';
import { toon } from './toons.js';
import { lookOf, voiceOf } from '../lib/cast.js';
import { createTalk, createThrows } from './fun.js';
import { loadThree, hasWebGL } from './three.js';
import * as B from '../lib/bilhar.js';
import { VMAX, groupOf, GROUP, lines, MODES, TABLES } from '../lib/sinuca.js';

const { R } = B;
const BASE = { 1: '#f3c419', 2: '#1d4fbf', 3: '#d42a1f', 4: '#5b2a90', 5: '#f06c10', 6: '#14814a', 7: '#7c1d22', 8: '#141414' };
export const ballColor = n => (n === 0 ? '#f7f3e8' : BASE[n > 8 ? n - 8 : n]);
const powerToV = p => 0.25 + (VMAX - 0.25) * p * p;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEBUG = /[?&]debug/.test(location.search);
const CD = 0.05, CH = 0.037, RW = 0.13, RH = 0.05; // borracha (fundo, altura), madeira (largura, altura)

// a cara de cada mesa
const THEMES = {
  bar: { cloth: '#156443', cush: 0x0f5034, wood: '#5a2e14', grain: ['#3d1d0a55', '#7a42204d'], body: 0x3a1c0c, bg: 0x0e0b0a, shade: 0x1f5a3a, liner: 0x1a120c, light: 0xfff1d6, bulb: 0xfff3d6, text: 'DIAMOND NIGHT' },
  boteco: { cloth: '#8c2330', cush: 0x6d1a25, wood: '#a8743e', grain: ['#6e421e55', '#d0a2664d'], body: 0x7a4f27, bg: 0x150d07, shade: 0xc0392b, liner: 0x2a1a10, light: 0xffe0a0, bulb: 0xffe7b0, text: 'BOTECO DO PATO' },
  clube: { cloth: '#1f4f9c', cush: 0x173e7e, wood: '#241810', grain: ['#0d080555', '#46302049'], body: 0x160e09, bg: 0x090b10, shade: 0x2b3340, liner: 0xc8c8d0, light: 0xf4f6ff, bulb: 0xf8faff, text: 'CLUBE DO PATO' },
  neon: { cloth: '#4a1d7c', cush: 0x3a1563, wood: '#17121e', grain: ['#00000055', '#2e263a4d'], body: 0x0c0912, bg: 0x06040b, shade: 0x1b1030, liner: 0xff3fb4, light: 0xe8dcff, bulb: 0xd8f8ff, neon: [0x2ef2ff, 0xff3fb4], text: 'PATO NEON' },
};

// ---------- geometria da mesa (serve pro 3D e pro 2D) ----------
const frameOf = T => ({ X: T.HL + CD, Y: T.HW + CD });
// Contorno de um retângulo [x0,x1]×[y0,y1] (anti-horário) com as mordidas dos buracos: onde a borda
// entra num buraco, o contorno segue a beira do buraco pelo lado de dentro do retângulo.
function notched(x0, y0, x1, y1, holes) {
  const inside = (x, y) => holes.some(([cx, cy, r]) => (x - cx) * (x - cx) + (y - cy) * (y - cy) < r * r);
  const per = [], step = 0.004;
  const edge = (ax, ay, bx, by) => { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step)); for (let i = 0; i < n; i++) per.push([ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n]); };
  edge(x0, y0, x1, y0); edge(x1, y0, x1, y1); edge(x1, y1, x0, y1); edge(x0, y1, x0, y0);
  const N = per.length, s = per.findIndex(p => !inside(p[0], p[1]));
  const inRect = (x, y) => x > x0 - 1e-9 && x < x1 + 1e-9 && y > y0 - 1e-9 && y < y1 + 1e-9;
  const cross = (a, b) => { let lo = a, hi = b; for (let k = 0; k < 30; k++) { const m = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2]; if (inside(m[0], m[1])) hi = m; else lo = m; } return lo; };
  const out = [];
  for (let k = 0; k < N; k++) {
    const p = per[(s + k) % N];
    if (!inside(p[0], p[1])) { out.push(p); continue; }
    let j = k; while (j < N && inside(...per[(s + j) % N])) j++;
    const e1 = cross(per[(s + k - 1 + N) % N], p), e2 = cross(per[(s + j) % N], per[(s + j - 1) % N]);
    const [cx, cy, r] = holes.find(([hx, hy, hr]) => (p[0] - hx) * (p[0] - hx) + (p[1] - hy) * (p[1] - hy) < hr * hr);
    const a1 = Math.atan2(e1[1] - cy, e1[0] - cx), a2 = Math.atan2(e2[1] - cy, e2[0] - cx);
    let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    if (!inRect(cx + r * Math.cos(a1 + d / 2), cy + r * Math.sin(a1 + d / 2))) d += d > 0 ? -2 * Math.PI : 2 * Math.PI;
    const n = Math.max(4, Math.ceil((Math.abs(d) * r) / 0.003));
    out.push(e1);
    for (let t = 1; t < n; t++) out.push([cx + r * Math.cos(a1 + (d * t) / n), cy + r * Math.sin(a1 + (d * t) / n)]);
    out.push(e2);
    k = j - 1;
  }
  // tira os pontos no meio de reta
  return out.filter((p, i) => {
    const a = out[(i - 1 + out.length) % out.length], b = out[(i + 1) % out.length];
    return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-12;
  });
}
// borrachas: 6 blocos com as quinas cortadas em ângulo nas bocas
function cushionPolys(T) {
  const { HL, HW, CM, SM } = T, { X, Y } = frameOf(T), P = T.pockets, jaw = (id, w) => P[id].jaws[w];
  const out = [];
  for (const [sy, cl, cr, sd] of [[1, 0, 1, 4], [-1, 2, 3, 5]]) {
    const A2 = jaw(cl, 0), S2 = jaw(sd, 0), S3 = jaw(sd, 1), B2 = jaw(cr, 0);
    out.push([A2, [-(HL - CM), sy * HW], [-SM, sy * HW], S2, [S2[0], sy * Y], [A2[0], sy * Y]]);
    out.push([S3, [SM, sy * HW], [HL - CM, sy * HW], B2, [B2[0], sy * Y], [S3[0], sy * Y]]);
  }
  for (const [sx, cb, ct] of [[1, 3, 1], [-1, 2, 0]]) {
    const Bt = jaw(ct, 1), Bb = jaw(cb, 1);
    out.push([Bb, [sx * HL, -(HW - CM)], [sx * HL, HW - CM], Bt, [sx * X, Bt[1]], [sx * X, Bb[1]]]);
  }
  return out;
}
// madeira: 4 peças (as compridas pegam os cantos), cada uma com a mordida dos buracos
function railRects(T) {
  const { X, Y } = frameOf(T);
  return [[-X - RW, Y, X + RW, Y + RW, 'h'], [-X - RW, -Y - RW, X + RW, -Y, 'h'], [X, -Y, X + RW, Y, 'v'], [-X - RW, -Y, -X, Y, 'v']];
}

// ---------- texturas desenhadas na hora ----------
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function ballCanvas(n) {
  return canvas(256, 128, (g, w, h) => {
    const col = ballColor(n), stripe = n > 8;
    g.fillStyle = stripe || n === 0 ? '#f7f3e8' : col; g.fillRect(0, 0, w, h);
    if (stripe) { g.fillStyle = col; g.fillRect(0, h * 0.27, w, h * 0.46); }
    if (n === 0) { // branca com pintinhas vermelhas: dá pra ver o efeito girando
      g.fillStyle = '#d42a1f';
      for (const [u, v] of [[0, 0.5], [0.25, 0.5], [0.5, 0.5], [0.75, 0.5]]) { g.beginPath(); g.arc(u * w, v * h, 5, 0, 7); g.fill(); g.beginPath(); g.arc(u * w + w, v * h, 5, 0, 7); g.fill(); }
      g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);
      return;
    }
    for (const u of [0.25, 0.75]) {
      g.fillStyle = '#f7f3e8'; g.beginPath(); g.ellipse(u * w, h / 2, 19, 19, 0, 0, 7); g.fill();
      g.fillStyle = '#141414'; g.font = `800 ${n > 9 ? 22 : 26}px Outfit, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(n), u * w, h / 2 + 1);
      if (n === 6 || n === 9) g.fillRect(u * w - 6, h / 2 + 12, 12, 2);
    }
  });
}
// pano: cobre a área de jogo e o que fica debaixo das borrachas
function clothCanvas(T, th) {
  const PX = 420; // pixels por metro
  const { X, Y } = frameOf(T), WD = 2 * X, HT = 2 * Y;
  return canvas(Math.round(WD * PX), Math.round(HT * PX), (g, w, h) => {
    const PXx = x => (x + X) * PX, PYy = y => (Y - y) * PX;
    g.fillStyle = th.cloth; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.6);
    gr.addColorStop(0, '#ffffff10'); gr.addColorStop(1, '#00000038');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 14000; k++) { g.fillStyle = Math.random() < 0.5 ? '#ffffff07' : '#00000010'; g.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
    // linha de saída e marcas
    g.strokeStyle = '#ffffff2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(PXx(T.HEAD_X), PYy(T.HW)); g.lineTo(PXx(T.HEAD_X), PYy(-T.HW)); g.stroke();
    g.fillStyle = '#ffffff55'; g.beginPath(); g.arc(PXx(T.FOOT[0]), PYy(0), 4, 0, 7); g.fill();
    g.beginPath(); g.arc(PXx(T.HEAD_X), PYy(0), 3, 0, 7); g.fill();
    g.font = '700 26px Limelight, serif'; g.fillStyle = '#ffffff12'; g.textAlign = 'center';
    g.fillText(th.text, PXx(-T.HL / 2 - 0.12), PYy(0) + 9);
  });
}
function woodCanvas(th) {
  return canvas(512, 64, (g, w, h) => {
    g.fillStyle = th.wood; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 90; k++) { g.strokeStyle = th.grain[Math.random() < 0.5 ? 0 : 1]; g.lineWidth = 1 + Math.random() * 2; g.beginPath(); const y = Math.random() * h; g.moveTo(0, y); g.bezierCurveTo(w / 3, y + Math.random() * 8 - 4, (2 * w) / 3, y + Math.random() * 8 - 4, w, y + Math.random() * 6 - 3); g.stroke(); }
  });
}

// ---------- cena 3D ----------
function scene3d(TH, stage, T, th) {
  const Rr = new TH.WebGLRenderer({ antialias: true });
  Rr.setPixelRatio(Math.min(devicePixelRatio, 2));
  Rr.shadowMap.enabled = true; Rr.shadowMap.type = TH.PCFSoftShadowMap;
  stage.prepend(Rr.domElement);
  const { HL, HW } = T, { X, Y } = frameOf(T);
  const scene = new TH.Scene();
  scene.background = new TH.Color(th.bg);
  scene.fog = new TH.Fog(th.bg, 2.8 + HL, 7.5 + HL);
  const cam = new TH.PerspectiveCamera(50, 1, 0.02, 40);
  const keep = [];
  const tex = c => { const t = new TH.CanvasTexture(c); t.anisotropy = Math.min(8, Rr.capabilities.getMaxAnisotropy()); keep.push(t); return t; };
  const W2 = (x, y) => [x, -y]; // mesa (x, y) → mundo (X, Z)
  const flatMesh = (geo, mat, y) => { const m = new TH.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; scene.add(m); return m; };
  const shapeOf = pts => new TH.Shape(pts.map(([x, y]) => new TH.Vector2(x, y)));
  const holes = T.pockets.map(pk => pk.hole);

  // luz: lustre em cima da mesa
  scene.add(new TH.HemisphereLight(0xffe7c4, 0x1a120c, 0.5));
  const lamp = new TH.DirectionalLight(th.light, 0.9);
  lamp.position.set(0.25, 3.2, 0.35); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 1024);
  Object.assign(lamp.shadow.camera, { left: -X - 0.3, right: X + 0.3, top: Y + 0.3, bottom: -Y - 0.3, near: 1, far: 5 });
  lamp.shadow.bias = -0.0004;
  scene.add(lamp);
  const fill = new TH.PointLight(th.light, 0.55, 4.5); fill.position.set(0, 1.1, 0); scene.add(fill);
  const lamps = new TH.Group(); scene.add(lamps);
  for (const x of [-HL * 0.62, HL * 0.62]) {
    const shade = new TH.Mesh(new TH.CylinderGeometry(0.12, 0.3, 0.2, 24, 1, true), new TH.MeshStandardMaterial({ color: th.shade, roughness: 0.6, side: TH.DoubleSide }));
    shade.position.set(x, 1.15, 0); lamps.add(shade);
    const bulb = new TH.Mesh(new TH.CircleGeometry(0.28, 24), new TH.MeshBasicMaterial({ color: th.bulb }));
    bulb.rotation.x = Math.PI / 2; bulb.position.set(x, 1.06, 0); lamps.add(bulb);
  }
  const rod = new TH.Mesh(new TH.BoxGeometry(HL * 1.44, 0.02, 0.02), new TH.MeshStandardMaterial({ color: 0x8a6a3a, metalness: 0.7, roughness: 0.3 }));
  rod.position.set(0, 1.26, 0); lamps.add(rod);

  // pano recortado nas caçapas
  const clothGeo = new TH.ShapeGeometry(shapeOf(notched(-X, -Y, X, Y, holes)));
  const uv = clothGeo.attributes.uv, pos = clothGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + X) / (2 * X), (pos.getY(i) + Y) / (2 * Y));
  const cloth = flatMesh(clothGeo, new TH.MeshStandardMaterial({ map: tex(clothCanvas(T, th)), roughness: 0.95 }), 0);
  cloth.receiveShadow = true;
  // borrachas, com as quinas em ângulo
  const cushMat = new TH.MeshStandardMaterial({ color: th.cush, roughness: 0.9 });
  for (const poly of cushionPolys(T)) {
    const m = flatMesh(new TH.ExtrudeGeometry(shapeOf(poly), { depth: CH, bevelEnabled: false }), cushMat, 0);
    m.castShadow = true; m.receiveShadow = true;
  }
  // madeira em volta (recortada nos buracos), com os diamantes
  const woodTex = (rotate) => { const t = tex(woodCanvas(th)); t.wrapS = t.wrapT = TH.RepeatWrapping; if (rotate) { t.rotation = Math.PI / 2; } t.repeat.set(1.4, 8); return t; };
  const woodH = new TH.MeshStandardMaterial({ map: woodTex(false), roughness: 0.45, metalness: 0.05 });
  const woodV = new TH.MeshStandardMaterial({ map: woodTex(true), roughness: 0.45, metalness: 0.05 });
  for (const [x0, y0, x1, y1, dir] of railRects(T)) {
    const m = flatMesh(new TH.ExtrudeGeometry(shapeOf(notched(x0, y0, x1, y1, holes)), { depth: RH + 0.06, bevelEnabled: false }), dir === 'h' ? woodH : woodV, -0.06);
    m.castShadow = true; m.receiveShadow = true;
  }
  const bodyMat = new TH.MeshStandardMaterial({ color: th.body, roughness: 0.6 });
  const body = new TH.Mesh(new TH.BoxGeometry(2 * (X + RW) - 0.04, 0.22, 2 * (Y + RW) - 0.04), bodyMat);
  body.position.set(0, -0.17, 0); scene.add(body);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new TH.Mesh(new TH.BoxGeometry(0.14, 0.7, 0.14), bodyMat); leg.position.set(x * (HL - 0.05), -0.6, z * (HW - 0.05)); scene.add(leg);
  }
  const floor = new TH.Mesh(new TH.PlaneGeometry(16, 16), new TH.MeshStandardMaterial({ color: 0x120d0a, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.95; floor.receiveShadow = true; scene.add(floor);
  const pearl = new TH.MeshStandardMaterial({ color: th.neon ? th.neon[0] : 0xf2ead8, roughness: 0.3, emissive: th.neon ? th.neon[0] : 0, emissiveIntensity: th.neon ? 0.8 : 0 });
  const dia = new TH.CircleGeometry(0.008, 12);
  const diamond = (x, y) => { const d = new TH.Mesh(dia, pearl); const [Xw, Zw] = W2(x, y); d.rotation.x = -Math.PI / 2; d.position.set(Xw, RH + 0.001, Zw); scene.add(d); };
  for (let k = 1; k < 8; k++) if (k !== 4) for (const s of [1, -1]) diamond(-HL + (k * HL) / 4, s * (Y + RW / 2));
  for (let k = 1; k < 4; k++) for (const s of [1, -1]) diamond(s * (X + RW / 2), -HW + (k * HW) / 2);
  // caçapas: copo escuro debaixo do buraco e a borda de couro em cima da madeira
  const cupMat = new TH.MeshStandardMaterial({ color: 0x050403, roughness: 1, side: TH.BackSide });
  const bottomMat = new TH.MeshBasicMaterial({ color: 0x020202 });
  const linerMat = new TH.MeshStandardMaterial({ color: th.liner, roughness: th.liner === 0xc8c8d0 ? 0.3 : 0.7, metalness: th.liner === 0xc8c8d0 ? 0.8 : 0, emissive: th.neon ? th.liner : 0, emissiveIntensity: th.neon ? 0.6 : 0 });
  for (const [hx, hy, r] of holes) {
    const [Xw, Zw] = W2(hx, hy);
    const cup = new TH.Mesh(new TH.CylinderGeometry(r, r * 0.92, 0.055, 32, 1, true), cupMat); cup.position.set(Xw, -0.0275, Zw); scene.add(cup);
    const bot = new TH.Mesh(new TH.CircleGeometry(r, 28), bottomMat); bot.rotation.x = -Math.PI / 2; bot.position.set(Xw, -0.054, Zw); scene.add(bot);
    // pedaço da beira que fica em cima da madeira (fora do pano)
    let a0 = null, len = 0;
    for (let k = 0; k < 360; k++) {
      const a = (k * Math.PI) / 180, x = hx + r * Math.cos(a), y = hy + r * Math.sin(a), out = Math.abs(x) > X + 0.002 || Math.abs(y) > Y + 0.002;
      const prevOut = (() => { const b = ((k - 1) * Math.PI) / 180, px = hx + r * Math.cos(b), py = hy + r * Math.sin(b); return Math.abs(px) > X + 0.002 || Math.abs(py) > Y + 0.002; })();
      if (out && !prevOut) a0 = a;
      if (out) len++;
    }
    if (a0 != null && len) {
      const ring = new TH.Mesh(new TH.RingGeometry(r, r + 0.014, 40, 1, a0, (len * Math.PI) / 180), linerMat);
      ring.rotation.x = -Math.PI / 2; ring.position.set(Xw, RH + 0.0015, Zw); scene.add(ring);
    }
  }
  // fliperama: neon em volta da mesa
  if (th.neon) {
    const [c1, c2] = th.neon;
    const strip = (w, d, x, z, c) => { const m = new TH.Mesh(new TH.BoxGeometry(w, 0.012, d), new TH.MeshBasicMaterial({ color: c })); m.position.set(x, RH - 0.03, z); scene.add(m); };
    strip(2 * (X + RW) + 0.01, 0.012, 0, Y + RW, c1); strip(2 * (X + RW) + 0.01, 0.012, 0, -Y - RW, c1);
    strip(0.012, 2 * (Y + RW) + 0.01, X + RW, 0, c2); strip(0.012, 2 * (Y + RW) + 0.01, -X - RW, 0, c2);
    for (const [x, c] of [[-HL, c1], [HL, c2]]) { const pl = new TH.PointLight(c, 0.7, 2.6); pl.position.set(x, 0.25, 0); scene.add(pl); }
  }

  // bolas
  const geo = new TH.SphereGeometry(R, 32, 20);
  const meshes = new Map();
  const ballMesh = n => {
    let m = meshes.get(n);
    if (m) return m;
    m = new TH.Mesh(geo, new TH.MeshStandardMaterial({ map: tex(ballCanvas(n)), roughness: 0.16, metalness: 0.02 }));
    m.castShadow = true; m.receiveShadow = true;
    m.quaternion.setFromEuler(new TH.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
    scene.add(m); meshes.set(n, m); return m;
  };
  for (let n = 0; n <= 15; n++) ballMesh(n).visible = false;

  // taco: ponta pra +Y (local), corpo pra trás
  const cue = new TH.Group();
  const part = (r1, r2, len, y, color, rough = 0.5) => {
    const m = new TH.Mesh(new TH.CylinderGeometry(r1, r2, len, 16), new TH.MeshStandardMaterial({ color, roughness: rough }));
    m.position.y = y; m.castShadow = true; cue.add(m); return m;
  };
  part(0.0062, 0.0064, 0.008, -0.004, 0x2a5bd7, 0.9); // giz na ponta
  part(0.0064, 0.0066, 0.025, -0.0205, 0xf4f1e6, 0.4);
  part(0.0066, 0.0105, 0.78, -0.423, 0xe8cf9a, 0.45);
  part(0.0105, 0.0145, 0.55, -1.088, 0x3b1a0a, 0.35);
  part(0.0145, 0.0148, 0.06, -1.393, 0x111111, 0.6);
  scene.add(cue); cue.visible = false;

  // guia de mira
  const lineMat = new TH.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });
  const mkLine = mat => { const g = new TH.BufferGeometry(); g.setAttribute('position', new TH.BufferAttribute(new Float32Array(6), 3)); const l = new TH.Line(g, mat); l.frustumCulled = false; scene.add(l); return l; };
  const lAim = mkLine(lineMat), lObj = mkLine(new TH.LineBasicMaterial({ color: 0xffd35c, transparent: true, opacity: 0.9 })), lTan = mkLine(new TH.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
  const ghost = new TH.Mesh(new TH.SphereGeometry(R, 20, 14), new TH.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.45 }));
  scene.add(ghost);
  const setLine = (l, x1, y1, x2, y2, h = R) => { const a = l.geometry.attributes.position.array; a[0] = x1; a[1] = h; a[2] = -y1; a[3] = x2; a[4] = h; a[5] = -y2; l.geometry.attributes.position.needsUpdate = true; l.visible = true; };
  // cozinha (bola na mão na saída), anel da branca na mão e anel da bola da vez
  const kitchen = new TH.Mesh(new TH.PlaneGeometry(T.HEAD_X + HL, HW * 2), new TH.MeshBasicMaterial({ color: 0xffd35c, transparent: true, opacity: 0.08, depthWrite: false }));
  kitchen.rotation.x = -Math.PI / 2; kitchen.position.set((-HL + T.HEAD_X) / 2, 0.0015, 0); scene.add(kitchen);
  const ringMesh = (r1, r2, color) => { const m = new TH.Mesh(new TH.RingGeometry(r1, r2, 36), new TH.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false })); m.rotation.x = -Math.PI / 2; scene.add(m); return m; };
  const handRing = ringMesh(R * 1.25, R * 1.6, 0xffd35c), targetRing = ringMesh(R * 1.12, R * 1.38, 0x7fe0ff);

  // câmera
  const camPos = new TH.Vector3(-2.2, 1.6, 0), camLook = new TH.Vector3(0, 0, 0), wantPos = new TH.Vector3(), wantLook = new TH.Vector3(), wantUp = new TH.Vector3(0, 1, 0);
  let first = true, aspect = 1;
  function size() {
    const r = stage.getBoundingClientRect(); if (!r.width) return;
    Rr.setSize(r.width, r.height, false); aspect = r.width / r.height; cam.aspect = aspect; cam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(size); ro.observe(stage); size();
  const qd = new TH.Quaternion(), ax = new TH.Vector3();
  const v3 = new TH.Vector3(), ray = new TH.Raycaster(), ndc = new TH.Vector2(), plane = new TH.Plane(new TH.Vector3(0, 1, 0), -R);

  return {
    render(fs) {
      // bolas
      const seen = new Set();
      for (const b of fs.balls) {
        const m = ballMesh(b.n); seen.add(b.n);
        if (!b.on && !b.drop) { m.visible = false; continue; }
        m.visible = true;
        if (b.drop) m.position.set(b.drop.x, R - b.drop.s * 0.085, -b.drop.y);
        else m.position.set(b.x, R, -b.y);
        const wx = b.wx || 0, wy = b.wy || 0, wz = b.wz || 0, w = Math.sqrt(wx * wx + wy * wy + wz * wz);
        if (w > 0.01 && fs.dt > 0) { ax.set(wx / w, wz / w, -wy / w); qd.setFromAxisAngle(ax, w * fs.dt); m.quaternion.premultiply(qd); }
      }
      for (const [n, m] of meshes) if (!seen.has(n)) m.visible = false;
      // taco
      const A = fs.aim;
      if (A && A.show) {
        cue.visible = true;
        const dx = Math.cos(A.ang), dy = Math.sin(A.ang), el = 0.1 + (A.b < 0 ? -A.b * 0.12 : 0);
        const tip = new TH.Vector3(dx * Math.cos(el), -Math.sin(el), -dy * Math.cos(el));
        cue.quaternion.setFromUnitVectors(new TH.Vector3(0, 1, 0), tip);
        const gap = 0.012 + A.pull * 0.32 + (A.stroke || 0);
        const rx = dy, rz = dx; // lado direito da mira, no mundo
        cue.position.set(A.x + rx * A.a * R - tip.x * (R + gap), R + A.b * R - tip.y * (R + gap), -A.y + rz * A.a * R - tip.z * (R + gap));
      } else cue.visible = false;
      // guia
      const Gd = fs.guide;
      if (Gd) {
        setLine(lAim, Gd.x0, Gd.y0, Gd.x1, Gd.y1);
        ghost.visible = !!Gd.ball; ghost.position.set(Gd.x1, R, -Gd.y1);
        ghost.material.color.set(Gd.ball && !Gd.legal ? 0xff5a4a : 0xffffff);
        if (Gd.ball) {
          const bx = Gd.x1 + Gd.nx * 2 * R, by = Gd.y1 + Gd.ny * 2 * R;
          setLine(lObj, bx, by, bx + Gd.nx * Gd.lo, by + Gd.ny * Gd.lo);
          setLine(lTan, Gd.x1, Gd.y1, Gd.x1 + Gd.tx * Gd.lt, Gd.y1 + Gd.ty * Gd.lt);
        } else { lObj.visible = false; lTan.visible = false; }
      } else { lAim.visible = lObj.visible = lTan.visible = ghost.visible = false; }
      kitchen.visible = !!fs.kitchen;
      const pulse = 0.5 + 0.3 * Math.sin(performance.now() / 180);
      handRing.visible = !!fs.hand;
      if (fs.hand) { handRing.position.set(fs.hand[0], 0.002, -fs.hand[1]); handRing.material.opacity = pulse; }
      targetRing.visible = !!fs.target;
      if (fs.target) { targetRing.position.set(fs.target[0], 0.0025, -fs.target[1]); targetRing.material.opacity = pulse; }
      // câmera
      const C = fs.cam;
      if (C.mode === 'top') {
        const fov = cam.fov * Math.PI / 360, port = aspect < 0.95;
        const ex = X + RW + 0.06, ey = Y + RW + 0.06;
        const h = port ? Math.max(ey / (Math.tan(fov) * aspect), ex / Math.tan(fov)) : Math.max(ey / Math.tan(fov), ex / (Math.tan(fov) * aspect));
        wantPos.set(0, h, 0.0001); wantLook.set(0, 0, 0); wantUp.set(port ? 1 : 0, 0, port ? 0 : -1);
      } else {
        const dx = Math.cos(C.ang), dy = Math.sin(C.ang);
        const watch = C.mode === 'watch';
        const back = watch ? 0.75 + HL * 0.3 : C.zoom, up = watch ? 0.75 + HL * 0.3 : 0.1 + C.zoom * 0.52;
        wantPos.set(C.x - dx * back, up, -(C.y - dy * back));
        const ahead = watch ? 0.7 : 0.3 + C.zoom * 0.3;
        wantLook.set(C.x + dx * ahead, 0, -(C.y + dy * ahead));
        wantUp.set(0, 1, 0);
      }
      cam.fov = aspect < 0.95 ? 62 : 48; cam.updateProjectionMatrix();
      const k = first || RM ? 1 : 1 - Math.exp(-fs.dt * 5.5);
      first = false;
      camPos.lerp(wantPos, k); camLook.lerp(wantLook, k); cam.up.lerp(wantUp, k).normalize();
      cam.position.copy(camPos); cam.lookAt(camLook);
      lamps.visible = camPos.y < 0.95; // de cima o lustre tapa a mesa
      Rr.render(scene, cam);
    },
    toTable(cx, cy) {
      const r = stage.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, cam);
      const hit = ray.ray.intersectPlane(plane, v3);
      return hit ? [hit.x, -hit.z] : null;
    },
    toScreen(x, y, h = R) {
      v3.set(x, h, -y).project(cam);
      const r = stage.getBoundingClientRect();
      return { x: ((v3.x + 1) / 2) * r.width, y: ((1 - v3.y) / 2) * r.height, behind: v3.z > 1 };
    },
    destroy() {
      ro.disconnect();
      scene.traverse(o => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => x.dispose?.()); });
      keep.forEach(t => t.dispose());
      try { Rr.dispose(); Rr.forceContextLoss(); } catch { /* nada */ }
      Rr.domElement.remove();
    },
  };
}

// ---------- mesa vista de cima, em 2D (aparelho sem WebGL) ----------
function scene2d(stage, T, th) {
  const cv = document.createElement('canvas');
  stage.prepend(cv);
  const g = cv.getContext('2d');
  const { HL, HW } = T, { X, Y } = frameOf(T);
  const clothImg = clothCanvas(T, th), woodImg = woodCanvas(th);
  const hex = c => '#' + c.toString(16).padStart(6, '0');
  const cush = cushionPolys(T), clothPath = notched(-X, -Y, X, Y, T.pockets.map(pk => pk.hole));
  let s = 1, ox = 0, oy = 0, port = false, dpr = 1;
  function size() {
    const r = stage.getBoundingClientRect(); if (!r.width) return;
    dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = r.width * dpr; cv.height = r.height * dpr;
    port = r.width / r.height < 0.95;
    const ex = (X + RW + 0.05) * 2, ey = (Y + RW + 0.05) * 2;
    s = port ? Math.min(r.width / ey, r.height / ex) : Math.min(r.width / ex, r.height / ey);
    ox = r.width / 2; oy = r.height / 2;
  }
  const ro = new ResizeObserver(size); ro.observe(stage); size();
  // mesa (x, y) → tela; no celular em pé a mesa fica deitada na vertical
  const P = (x, y) => (port ? [ox - y * s, oy - x * s] : [ox + x * s, oy - y * s]);
  const ball = (n, x, y, sc = 1) => {
    const [Xs, Ys] = P(x, y), r = R * s * sc;
    g.fillStyle = '#0005'; g.beginPath(); g.arc(Xs + r * 0.25, Ys + r * 0.3, r, 0, 7); g.fill();
    const col = ballColor(n);
    g.fillStyle = n > 8 || n === 0 ? '#f7f3e8' : col; g.beginPath(); g.arc(Xs, Ys, r, 0, 7); g.fill();
    if (n > 8) { g.save(); g.beginPath(); g.arc(Xs, Ys, r, 0, 7); g.clip(); g.fillStyle = col; g.fillRect(Xs - r, Ys - r * 0.5, r * 2, r); g.restore(); }
    if (n) { g.fillStyle = '#f7f3e8'; g.beginPath(); g.arc(Xs, Ys, r * 0.48, 0, 7); g.fill(); g.fillStyle = '#141414'; g.font = `800 ${Math.max(7, r * 0.62)}px Outfit, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, Xs, Ys + 0.5); }
    g.fillStyle = '#ffffff55'; g.beginPath(); g.arc(Xs - r * 0.35, Ys - r * 0.35, r * 0.25, 0, 7); g.fill();
  };
  const line = (x1, y1, x2, y2, col, w = 1.5) => { const [a, b] = P(x1, y1), [c, d] = P(x2, y2); g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
  const poly = (pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => { const [a, b] = P(x, y); if (i) g.lineTo(a, b); else g.moveTo(a, b); }); g.closePath(); g.fill(); };
  const ring = (x, y, r, col) => { const [Xs, Ys] = P(x, y); g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(Xs, Ys, r * s, 0, 7); g.stroke(); };
  return {
    render(fs) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = hex(th.bg); g.fillRect(0, 0, cv.width, cv.height);
      // madeira, pano (já com as mordidas), buracos e borrachas
      g.save(); g.translate(ox, oy); if (port) g.rotate(-Math.PI / 2);
      g.drawImage(woodImg, -(X + RW) * s, -(Y + RW) * s, 2 * (X + RW) * s, 2 * (Y + RW) * s);
      g.restore();
      for (const [hx, hy, r] of T.pockets.map(pk => pk.hole)) { const [Xs, Ys] = P(hx, hy); g.fillStyle = '#' + th.liner.toString(16).padStart(6, '0'); g.beginPath(); g.arc(Xs, Ys, (r + 0.012) * s, 0, 7); g.fill(); }
      g.save(); g.beginPath(); clothPath.forEach(([x, y], i) => { const [a, b] = P(x, y); if (i) g.lineTo(a, b); else g.moveTo(a, b); }); g.closePath(); g.clip();
      g.translate(ox, oy); if (port) g.rotate(-Math.PI / 2);
      g.drawImage(clothImg, -X * s, -Y * s, 2 * X * s, 2 * Y * s);
      g.restore();
      for (const [hx, hy, r] of T.pockets.map(pk => pk.hole)) { const [Xs, Ys] = P(hx, hy); g.fillStyle = '#050505'; g.beginPath(); g.arc(Xs, Ys, r * s, 0, 7); g.fill(); }
      for (const c of cush) poly(c, hex(th.cush));
      if (fs.kitchen) { const [a, b] = P(-HL, HW), [c, d] = P(T.HEAD_X, -HW); g.fillStyle = '#ffd35c18'; g.fillRect(Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b)); }
      const Gd = fs.guide;
      if (Gd) {
        line(Gd.x0, Gd.y0, Gd.x1, Gd.y1, '#ffffffbb');
        ring(Gd.x1, Gd.y1, R, Gd.ball && !Gd.legal ? '#ff5a4a' : '#ffffffaa');
        if (Gd.ball) { const bx = Gd.x1 + Gd.nx * 2 * R, by = Gd.y1 + Gd.ny * 2 * R; line(bx, by, bx + Gd.nx * Gd.lo, by + Gd.ny * Gd.lo, '#ffd35c'); line(Gd.x1, Gd.y1, Gd.x1 + Gd.tx * Gd.lt, Gd.y1 + Gd.ty * Gd.lt, '#ffffff66'); }
      }
      if (fs.target) ring(fs.target[0], fs.target[1], R * 1.35, '#7fe0ff');
      for (const b of fs.balls) {
        if (b.drop) ball(b.n, b.drop.x, b.drop.y, 1 - b.drop.s * 0.6);
        else if (b.on) ball(b.n, b.x, b.y);
      }
      if (fs.hand) ring(fs.hand[0], fs.hand[1], R * 1.5, '#ffd35c');
      const A = fs.aim;
      if (A && A.show) {
        const dx = Math.cos(A.ang), dy = Math.sin(A.ang), gap = 0.012 + A.pull * 0.32 + (A.stroke || 0) + R;
        line(A.x - dx * gap, A.y - dy * gap, A.x - dx * (gap + 1.2), A.y - dy * (gap + 1.2), '#e8cf9a', Math.max(3, 0.018 * s));
      }
    },
    toTable(cx, cy) {
      const r = stage.getBoundingClientRect(), Xs = cx - r.left - ox, Ys = cy - r.top - oy;
      return port ? [-Ys / s, -Xs / s] : [Xs / s, -Ys / s];
    },
    toScreen(x, y) { const [Xs, Ys] = P(x, y); return { x: Xs, y: Ys }; },
    destroy() { ro.disconnect(); cv.remove(); },
  };
}

// ---------- tela ----------
export function mount(root, ctx) {
  root.innerHTML = `<div class="sn">
    <div class="sn-stage" id="snStage">
      <div class="sn-hud">
        <div class="sn-card me" id="snMe"></div>
        <div class="sn-card opp" id="snOpp"></div>
      </div>
      <div class="sn-rack" id="snRack" hidden></div>
      <div class="sn-msg" id="snMsg"></div>
      <div class="sn-calls" id="snCalls"></div>
      <div class="sn-ctl" id="snCtl" hidden>
        <div class="sn-spin" id="snSpin" role="slider" aria-label="Efeito: onde o taco pega na branca" title="Efeito: arraste o ponto (toque duplo volta pro meio)"><i></i><span>Efeito</span></div>
        <div class="sn-fine">
          <button class="btn ghost small" data-fine="-1" aria-label="Mira um pouco pra esquerda">◀</button>
          <button class="btn ghost small" id="snCam" aria-label="Trocar câmera">🎥</button>
          <button class="btn ghost small" data-fine="1" aria-label="Mira um pouco pra direita">▶</button>
        </div>
        <div class="sn-pow" id="snPow" role="slider" aria-label="Força: puxe pra baixo e solte"><div class="sn-pow-tr"><i></i><b></b></div><span>Puxe ↓</span></div>
      </div>
      <button class="btn ghost small sn-view" id="snView" aria-label="Trocar câmera">🎥</button>
      <div class="sn-big" id="snBig"></div>
      <p class="sn-load" id="snLoad">Montando a mesa…</p>
    </div>
    <div class="du-over" id="snOver" hidden><div class="du-over-in" id="snOverIn"></div></div>
    <div class="du-spect" id="snSpect" hidden></div>
  </div>`;
  const q = id => root.querySelector('#' + id);
  const stage = q('snStage');
  let V = null, G = null, me = -1, S = null, dead = false, raf = 0, lastT = performance.now(), is2d = false, TH = null;
  let T = B.TABLE, sceneTab = '';
  const timers = new Set(), expr = {};
  const later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); f(); }, Math.max(0, ms)); timers.add(t); };
  let camMode = (() => { try { return localStorage.getItem('mv_sn_cam') || 'aim'; } catch { return 'aim'; } })();
  const portrait = () => { const r = stage.getBoundingClientRect(); return r.width / (r.height || 1) < 0.95; };
  let zoom = portrait() ? 0.95 : 0.7;
  // estado da minha vez
  let aimAng = 0, spin = { a: 0, b: 0 }, pull = 0, stroke = 0, hand = null, call = -1, callManual = false, turnKey = '', waitShot = 0, lastAimSent = 0, aimDirty = false;
  // o que está passando na mesa
  let play = null, statics = [], shown = { ang: 0, pull: 0 };
  const drops = new Map();
  const mode = () => (G && G.mode) || '8';
  const lowBall = () => statics.reduce((m, b) => (b.n && b.n < m ? b.n : m), 99);

  // ---------- rostos, balões, arremessos ----------
  const cardOf = s => ((me >= 0 ? s === me : s === 0) ? q('snMe') : q('snOpp'));
  const faceSvg = s => toon(lookOf(V?.seats[s]), expr[s] || 'none');
  function setExpr(s, e, ms = 1500) {
    expr[s] = e; const el = cardOf(s).querySelector('.toon'); if (el && V) el.innerHTML = faceSvg(s);
    const k = Math.random(); expr['k' + s] = k;
    later(() => { if (expr['k' + s] === k) { expr[s] = 'none'; const f = cardOf(s).querySelector('.toon'); if (f && V) f.innerHTML = faceSvg(s); } }, ms);
  }
  const talkRaw = createTalk(s => cardOf(s).querySelector('.sn-face'));
  const MOODEXP = { shout: 'shout', mock: 'laugh', brag: 'smug', sad: 'sad', normal: 'smug' };
  const talk = (s, text, mood = 'normal') => { const info = V?.seats[s]; if (talkRaw(s, text, mood, info?.bot ? voiceOf(info.ch) : 0)) setExpr(s, MOODEXP[mood] || 'smug', 1600); };
  const throws = createThrows({
    anchor: s => cardOf(s).querySelector('.toon'), send: ctx.send, stage,
    onHit: (s, nice, line) => { setExpr(s, nice ? 'love' : 'hit', 1600); if (line) later(() => talk(s, line, nice ? 'normal' : 'sad'), 250); },
  });
  throws.setMe(() => V?.me.seat ?? -1);
  root.addEventListener('click', e => {
    const f = e.target.closest('.sn-card .toon');
    if (f && V) { const s = +f.closest('[data-seat]').dataset.seat; if (s !== V.me.seat) throws.menu(s, f); return; }
    const op = e.target.closest('[data-op]'); if (op) { ctx.send(op.dataset.op); return; }
    const sit = e.target.closest('[data-sit]'); if (sit) ctx.send('sit', { seat: +sit.dataset.sit });
    if (e.target.closest('[data-peek]')) q('snOver').classList.toggle('peek');
    const c = e.target.closest('[data-call]'); if (c) { call = +c.dataset.call; callManual = true; sfx('pop'); paintCalls(); }
  });
  function big(text, small = '', ms = 1700, cls = '') {
    const el = q('snBig'); el.innerHTML = `${esc(text)}${small ? `<small>${esc(small)}</small>` : ''}`; el.className = 'sn-big on ' + cls;
    const k = Math.random(); el.dataset.k = k; later(() => { if (el.dataset.k == k) el.className = 'sn-big'; }, ms);
  }

  // ---------- 3D (ou 2D), montada pra mesa da partida ----------
  let want3d = hasWebGL();
  function ensureScene() {
    if (dead || !G) return;
    const tab = G.tab || 'bar';
    if (S && sceneTab === tab) return;
    if (want3d && !TH) return; // ainda carregando o three.js
    T = B.getTable(tab);
    S?.destroy(); S = null;
    try { S = want3d ? scene3d(TH, stage, T, THEMES[tab] || THEMES.bar) : scene2d(stage, T, THEMES[tab] || THEMES.bar); }
    catch (e) { console.warn(e); if (!want3d) throw e; want3d = false; return ensureScene(); }
    sceneTab = tab; q('snLoad')?.remove();
    if (!want3d) { is2d = true; camMode = 'top'; q('snView').hidden = true; q('snCam').hidden = true; }
  }
  if (want3d) loadThree().then(t => { TH = t; ensureScene(); }).catch(() => { want3d = false; ensureScene(); });
  const setCam = m => { if (is2d) return; camMode = m; try { localStorage.setItem('mv_sn_cam', m); } catch { /* sem armazenamento */ } };
  q('snView').onclick = q('snCam').onclick = () => { setCam(camMode === 'top' ? 'aim' : 'top'); sfx('pop'); };

  // ---------- regras locais (só pra ajudar a mirar) ----------
  const myTurn = () => !!G && me >= 0 && G.phase === 'play' && G.turn === me && !waitShot;
  const cueBall = () => (hand ? { n: 0, x: hand[0], y: hand[1] } : statics.find(b => b.n === 0));
  function guide() {
    const cb = cueBall(); if (!cb) return null;
    const dx = Math.cos(aimAng), dy = Math.sin(aimAng);
    const others = statics.filter(b => b.n !== 0).map(b => ({ ...b, on: true }));
    const h = B.aimRay(others, cb.x, cb.y, dx, dy, 0, T);
    const out = { x0: cb.x, y0: cb.y, x1: h.x, y1: h.y, ball: h.ball ? h.ball.n : 0 };
    if (!h.ball) return out;
    const dn = dx * h.nx + dy * h.ny;
    let tx = dx - dn * h.nx, ty = dy - dn * h.ny; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    return { ...out, nx: h.nx, ny: h.ny, tx, ty, lo: 0.1 + 0.45 * dn, lt: 0.05 + 0.25 * (1 - dn), legal: (G.targets || []).includes(h.ball.n) };
  }
  // caçapa cantada automática: pra onde a mira está mandando a 8
  function autoCall(gd) {
    if (!gd || gd.ball !== 8) return call;
    const b8 = statics.find(b => b.n === 8);
    let best = call, bc = -2;
    for (const pk of T.pockets) { const [ux, uy] = [pk.aim[0] - b8.x, pk.aim[1] - b8.y], l = Math.hypot(ux, uy); const c = (ux * gd.nx + uy * gd.ny) / l; if (c > bc) { bc = c; best = pk.id; } }
    return best;
  }
  // começo da minha vez: mira já apontada pra uma bola boa
  function startTurn() {
    spin = { a: 0, b: 0 }; pull = 0; callManual = false; call = -1;
    const cb = statics.find(b => b.n === 0);
    hand = G.hand ? [cb ? cb.x : T.HEAD_X, cb ? cb.y : 0] : null;
    if (G.hand === 'k' && hand && !B.freeSpot(statics, hand[0], hand[1], true, T)) hand = [T.HEAD_X, 0];
    const c = cueBall();
    if (!c) return;
    if (G.brk) { aimAng = 0; paintSpin(); return; }
    const others = statics.filter(b => b.n !== 0);
    const ls = lines(others, c.x, c.y, G.targets || [], T);
    if (ls.length) aimAng = Math.atan2(ls[0].dy, ls[0].dx);
    else {
      // sem tacada direta: aponta pra um pedaço de bola que pode (sem outra no caminho)
      const tg = (G.targets || []).map(n => others.find(b => b.n === n)).filter(Boolean).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
      let found = false;
      const on = others.map(b => ({ ...b, on: true }));
      for (const O of tg) {
        const base = Math.atan2(O.y - c.y, O.x - c.x), d = Math.hypot(O.x - c.x, O.y - c.y);
        for (const f of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 1.9, -1.9]) {
          const ang = base + Math.asin(clamp((f * R) / d, -1, 1));
          const h = B.aimRay(on, c.x, c.y, Math.cos(ang), Math.sin(ang), 0, T);
          if (h.ball && h.ball.n === O.n) { aimAng = ang; found = true; break; }
        }
        if (found) break;
      }
      if (!found && tg[0]) aimAng = Math.atan2(tg[0].y - c.y, tg[0].x - c.x);
    }
    shown.ang = aimAng;
    paintSpin();
  }
  function sendAim(force = false) {
    if (!myTurn()) return;
    const now = performance.now();
    if (!force && now - lastAimSent < 160) { aimDirty = true; return; }
    lastAimSent = now; aimDirty = false;
    const a = { t: 'aim', dx: Math.cos(aimAng), dy: Math.sin(aimAng), p: pull };
    if (hand) { a.cx = hand[0]; a.cy = hand[1]; }
    ctx.act(a);
  }

  // ---------- tacada ----------
  function fire(p) {
    if (!myTurn() || p < 0.02) return;
    const cb = cueBall(); if (!cb) return;
    const s = { t: 'shot', dx: Math.cos(aimAng), dy: Math.sin(aimAng), v: powerToV(p), a: spin.a, b: spin.b };
    if (hand) { s.cx = hand[0]; s.cy = hand[1]; }
    if (G.eight) { if (call < 0) { big('Escolha a caçapa', 'toque num dos círculos', 1600); return; } s.call = call; }
    ctx.act(s);
    waitShot = performance.now();
    const v = s.v;
    stroke = -(0.012 + p * 0.32); // o taco vai pra frente
    sfx('cue', 0, Math.min(1, v / 6));
    q('snCtl').hidden = true;
  }

  // ---------- filme da tacada ----------
  function onEvent(e, quiet) {
    if (e.k === 'p') {
      const b = play.balls.find(x => x.n === e.a), pk = T.pockets[e.p];
      drops.set(e.a, { t0: performance.now(), x0: b.x, y0: b.y, pk });
      if (!quiet) { sfx('drop'); if (e.a === 0) later(() => sfx('ooh'), 150); }
      return;
    }
    if (quiet) return;
    if (e.k === 'b') { if (performance.now() - (onEvent.lb || 0) > 22 || e.v > 1.5) { onEvent.lb = performance.now(); sfx('ball', 0, e.v / 3); } }
    else if (e.k === 'r') { if (performance.now() - (onEvent.lr || 0) > 30) { onEvent.lr = performance.now(); sfx('rail', 0, e.v / 3); } }
  }
  function startShot(sh) {
    const balls = sh.start.map(b => B.mk(b.n, b.x, b.y));
    let quiet = true;
    play = { id: sh.id, s: sh.s, balls, t0: clock.toLocal(sh.at), done: false, ang: Math.atan2(sh.cue.dy, sh.cue.dx), x: 0, y: 0 };
    const cb = sh.start.find(b => b.n === 0); if (cb) { play.x = cb.x; play.y = cb.y; }
    play.sim = B.createSim(balls, sh.cue, e => onEvent(e, quiet), T);
    drops.clear();
    const late = (Date.now() - play.t0) / 1000;
    if (late > 0.3) play.sim.advance(late);
    quiet = false;
    if (sh.s !== me) { sfx('cue', 0, Math.min(1, sh.cue.v / 6)); shown.pull = 0; }
    waitShot = 0; stroke = 0; pull = 0; hand = null;
  }

  // ---------- controles ----------
  const ctl = q('snCtl'), pow = q('snPow'), spinEl = q('snSpin');
  function paintPow() { pow.querySelector('i').style.height = (pull * 100) + '%'; pow.querySelector('b').style.top = (pull * 100) + '%'; pow.querySelector('span').textContent = pull > 0.01 ? Math.round(powerToV(pull) * 3.6) + ' km/h' : 'Puxe ↓'; pow.classList.toggle('hot', pull > 0.85); }
  function paintSpin() { const d = spinEl.querySelector('i'); d.style.left = (50 + spin.a * 2 * 38) + '%'; d.style.top = (50 - spin.b * 2 * 38) + '%'; }
  let powDrag = null;
  pow.addEventListener('pointerdown', e => {
    if (!myTurn()) return;
    e.preventDefault(); pow.setPointerCapture?.(e.pointerId);
    powDrag = { y: e.clientY, id: e.pointerId, h: pow.querySelector('.sn-pow-tr').getBoundingClientRect().height };
  });
  pow.addEventListener('pointermove', e => {
    if (!powDrag || e.pointerId !== powDrag.id) return;
    pull = clamp((e.clientY - powDrag.y) / (powDrag.h * 0.95), 0, 1); paintPow(); sendAim();
  });
  const powEnd = (e, cancel) => {
    if (!powDrag || e.pointerId !== powDrag.id) return;
    powDrag = null;
    const p = pull;
    if (cancel || p < 0.02) { pull = 0; paintPow(); sendAim(true); return; }
    fire(p); pull = 0; paintPow();
  };
  pow.addEventListener('pointerup', e => powEnd(e, false));
  pow.addEventListener('pointercancel', e => powEnd(e, true));
  let spinDrag = null, lastTap = 0;
  const setSpin = e => {
    const r = spinEl.getBoundingClientRect();
    let a = ((e.clientX - r.left) / r.width - 0.5) * 2 * 0.5 / 0.76, b = -((e.clientY - r.top) / r.height - 0.5) * 2 * 0.5 / 0.76;
    const l = Math.hypot(a, b); if (l > 0.5) { a *= 0.5 / l; b *= 0.5 / l; }
    spin = { a: Math.round(a * 100) / 100, b: Math.round(b * 100) / 100 }; paintSpin();
  };
  spinEl.addEventListener('pointerdown', e => {
    if (!myTurn()) return;
    e.preventDefault(); spinEl.setPointerCapture?.(e.pointerId); spinDrag = e.pointerId;
    const t = performance.now(); if (t - lastTap < 320) { spin = { a: 0, b: 0 }; paintSpin(); spinDrag = null; return; } lastTap = t;
    setSpin(e);
  });
  spinEl.addEventListener('pointermove', e => { if (spinDrag === e.pointerId) setSpin(e); });
  spinEl.addEventListener('pointerup', () => { spinDrag = null; });
  spinEl.addEventListener('pointercancel', () => { spinDrag = null; });
  // ajuste fino: segurando, vai girando devagar (e acelera um pouco se segurar mais)
  let fineT = 0, fineN = 0;
  const fineGo = dir => { aimAng -= dir * (fineN++ < 20 ? 0.0008 : 0.002); sendAim(); fineT = setTimeout(() => fineGo(dir), fineN > 1 ? 40 : 300); };
  root.querySelectorAll('[data-fine]').forEach(b => {
    b.addEventListener('pointerdown', e => { if (!myTurn()) return; e.preventDefault(); clearTimeout(fineT); fineN = 0; fineGo(+b.dataset.fine); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { clearTimeout(fineT); fineT = 0; });
  });
  // branca na mão: se o lugar estiver ocupado, encosta do lado da bola que está no caminho
  function spotNear(x, y) {
    const k = G.hand === 'k';
    const fit = (px, py) => [clamp(px, -T.HL + R, k ? T.HEAD_X : T.HL - R), clamp(py, -T.HW + R, T.HW - R)];
    [x, y] = fit(x, y);
    for (let it = 0; it < 5; it++) {
      if (B.freeSpot(statics, x, y, k, T)) return [x, y];
      const o = statics.find(b => b.n && Math.hypot(b.x - x, b.y - y) < 2 * R * 1.0002);
      if (!o) break;
      const d = Math.hypot(x - o.x, y - o.y) || 1e-6;
      [x, y] = fit(o.x + ((x - o.x) / d) * 2 * R * 1.002, o.y + ((y - o.y) / d) * 2 * R * 1.002);
    }
    return B.freeSpot(statics, x, y, k, T) ? [x, y] : null;
  }
  // arrastar na mesa: mira (ou mexe a branca, se estiver na mão); dois dedos: zoom; toque: mira ali
  let drag = null;
  const touches = new Map();
  let pinch = null;
  stage.addEventListener('pointerdown', e => {
    if (!S || e.target.closest('.sn-card,.sn-ctl,button,.sn-calls')) return;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2 && camMode === 'aim') {
      const [a, b] = [...touches.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: zoom };
      if (drag) { aimAng = drag.ang; drag = null; } // o primeiro dedo não era mira
      return;
    }
    if (!myTurn() || touches.size > 1) return;
    const cb = cueBall();
    let mode = 'aim';
    if (hand && cb) {
      const p = S.toScreen(cb.x, cb.y), r = stage.getBoundingClientRect(), e2 = S.toScreen(cb.x + R, cb.y);
      const rad = Math.max(46, Math.hypot(e2.x - p.x, e2.y - p.y) * 3);
      if (Math.hypot(e.clientX - r.left - p.x, e.clientY - r.top - p.y) < rad) mode = 'hand';
    }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ang: aimAng, mode, moved: false };
    stage.setPointerCapture?.(e.pointerId);
    if (mode === 'aim' && camMode === 'top') aimAt(e);
  });
  function aimAt(e) {
    const p = S.toTable(e.clientX, e.clientY), cb = cueBall();
    if (!p || !cb) return;
    const d = Math.hypot(p[0] - cb.x, p[1] - cb.y);
    if (d > 0.02) aimAng = Math.atan2(p[1] - cb.y, p[0] - cb.x);
  }
  stage.addEventListener('pointermove', e => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && touches.size >= 2) {
      const [a, b] = [...touches.values()];
      zoom = clamp(pinch.z * pinch.d / (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1), 0.3, 1.6);
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
    if (drag.mode === 'hand') {
      const p = S.toTable(e.clientX, e.clientY); if (!p) return;
      const spot = spotNear(p[0], p[1]);
      if (spot) hand = spot;
      sendAim();
      return;
    }
    if (camMode === 'top') aimAt(e);
    else {
      // devagar = ajuste fino, rápido = gira bastante
      const ddx = e.clientX - drag.lx; drag.lx = e.clientX;
      const k = (0.0011 + 0.0036 * Math.min(1, Math.abs(ddx) / 14)) * (e.shiftKey ? 0.3 : 1);
      aimAng -= ddx * k;
    }
    sendAim();
  });
  const dragEnd = e => {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (drag && e.pointerId === drag.id) {
      // toque rápido na câmera de mira: mira no ponto tocado
      if (!drag.moved && drag.mode === 'aim' && camMode === 'aim' && e.type === 'pointerup') aimAt(e);
      drag = null; sendAim(true);
    }
  };
  stage.addEventListener('pointerup', dragEnd);
  stage.addEventListener('pointercancel', dragEnd);
  stage.addEventListener('wheel', e => { if (camMode !== 'aim') return; e.preventDefault(); zoom = clamp(zoom + Math.sign(e.deltaY) * 0.08, 0.3, 1.6); }, { passive: false });
  // teclado: setas miram (Shift = fino), espaço segura e solta pra tacar, C troca a câmera, +/− zoom
  let spaceT = 0;
  const onKey = e => {
    if (dead || !G || e.target.closest?.('input,textarea')) return;
    if (e.type === 'keydown' && (e.key === 'c' || e.key === 'C')) { setCam(camMode === 'top' ? 'aim' : 'top'); return; }
    if (e.type === 'keydown' && (e.key === '+' || e.key === '=' || e.key === '-')) { zoom = clamp(zoom + (e.key === '-' ? 0.08 : -0.08), 0.3, 1.6); return; }
    if (!myTurn()) return;
    if (e.type === 'keydown' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); aimAng += (e.key === 'ArrowLeft' ? 1 : -1) * (e.shiftKey ? 0.0008 : 0.006); sendAim(); }
    if (e.key === ' ') {
      e.preventDefault();
      if (e.type === 'keydown' && !spaceT) spaceT = performance.now();
      if (e.type === 'keyup' && spaceT) { const p = pull; spaceT = 0; fire(p); pull = 0; paintPow(); }
    }
    if (e.type === 'keydown' && e.key === 'Escape' && spaceT) { spaceT = 0; pull = 0; paintPow(); }
  };
  addEventListener('keydown', onKey); addEventListener('keyup', onKey);

  // ---------- quadro a quadro ----------
  function frame() {
    raf = requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    if (!G || !S) return;
    if (spaceT) { pull = clamp((now - spaceT) / 1500, 0, 1); paintPow(); }
    if (aimDirty && now - lastAimSent > 170) sendAim();
    if (waitShot && now - waitShot > 4000) { waitShot = 0; if (myTurn()) q('snCtl').hidden = false; } // a tacada não chegou: libera de novo
    if (stroke < 0) stroke = Math.min(0, stroke + dt * 2.4);
    let balls;
    if (play) {
      const t = (Date.now() - play.t0) / 1000;
      if (t > 0 && !play.sim.done) play.sim.advance(t);
      balls = play.balls.map(b => {
        const d = drops.get(b.n);
        if (d) {
          // escorrega pro buraco e afunda
          const u = Math.min(1, (now - d.t0) / 340), m = Math.min(1, u * 1.7), [hx, hy] = d.pk.hole;
          return { n: b.n, on: false, drop: u < 1 ? { s: Math.max(0, (u - 0.2) / 0.8), x: d.x0 + (hx - d.x0) * m * 0.85, y: d.y0 + (hy - d.y0) * m * 0.85 } : null };
        }
        return b;
      });
    } else balls = statics.map(b => ({ ...b, on: true, ...(hand && b.n === 0 ? { x: hand[0], y: hand[1] } : {}) }));
    if (!play && hand && !statics.some(b => b.n === 0)) balls.push({ n: 0, x: hand[0], y: hand[1], on: true });
    // taco e mira
    let aim = null, gd = null, cam, target = null;
    const mine = myTurn();
    const cb = play ? null : cueBall();
    if (mine && cb) {
      gd = guide();
      if (G.eight && !callManual) { const c = autoCall(gd); if (c !== call) { call = c; paintCalls(); } }
      aim = { show: true, x: cb.x, y: cb.y, ang: aimAng, pull, a: spin.a, b: spin.b, stroke };
      cam = { mode: camMode, x: cb.x, y: cb.y, ang: aimAng, zoom };
      if (mode() !== '8') { const lo = statics.find(b => b.n === lowBall()); if (lo) target = [lo.x, lo.y]; }
    } else if (!play && G.phase === 'play' && cb) {
      const A = G.aim;
      const tgt = A ? Math.atan2(A.dy, A.dx) : shown.ang;
      let d = tgt - shown.ang; d = Math.atan2(Math.sin(d), Math.cos(d));
      shown.ang += d * Math.min(1, dt * 6);
      shown.pull += ((A ? A.p : 0) - shown.pull) * Math.min(1, dt * 8);
      const hx = A && A.cx != null ? A.cx : cb.x, hy = A && A.cy != null ? A.cy : cb.y;
      if (A && A.cx != null) { const c0 = balls.find(b => b.n === 0); if (c0) { c0.x = hx; c0.y = hy; } }
      aim = { show: true, x: hx, y: hy, ang: shown.ang, pull: shown.pull, a: 0, b: 0 };
      cam = { mode: camMode === 'top' ? 'top' : 'watch', x: hx, y: hy, ang: shown.ang, zoom };
    } else if (play) {
      aim = waitShot || (now - play.t0 < 350) ? { show: true, x: play.x, y: play.y, ang: play.ang, pull: 0, a: 0, b: 0, stroke: -0.02 } : null;
      if (aim && (Date.now() - play.t0) > 250) aim = null;
      cam = { mode: camMode === 'top' ? 'top' : 'watch', x: play.x, y: play.y, ang: play.ang, zoom };
    } else {
      cam = { mode: 'top', x: 0, y: 0, ang: 0, zoom };
    }
    if (mine && waitShot && cb) aim = { show: true, x: cb.x, y: cb.y, ang: aimAng, pull: 0, a: spin.a, b: spin.b, stroke };
    S.render({ balls, dt, aim, guide: mine ? gd : null, cam, kitchen: mine && G.hand === 'k', hand: mine && hand ? hand : null, target });
    if (G.eight && mine) placeCalls();
  }
  raf = requestAnimationFrame(frame);

  // ---------- caçapa da 8 ----------
  function paintCalls() {
    const box = q('snCalls');
    const show = myTurn() && G.eight;
    if (!show) { if (box.innerHTML) box.innerHTML = ''; return; }
    if (!box.children.length) box.innerHTML = T.pockets.map(pk => `<button class="sn-call" data-call="${pk.id}" aria-label="Cantar a caçapa ${pk.id + 1}">8</button>`).join('');
    box.querySelectorAll('[data-call]').forEach(b => b.classList.toggle('on', +b.dataset.call === call));
  }
  function placeCalls() {
    const box = q('snCalls');
    for (const b of box.children) {
      const pk = T.pockets[+b.dataset.call], [hx, hy] = pk.hole, p = S.toScreen(hx, hy, 0.05);
      b.style.left = p.x + 'px'; b.style.top = p.y + 'px'; b.hidden = !!p.behind;
    }
  }

  // ---------- placar ----------
  const dot = (n, cls = '') => `<i class="${cls}${n > 8 ? ' st' : ''}" style="--c:${ballColor(n)}"></i>`;
  function card(el, s) {
    const p = V.seats[s]; if (!p) { el.innerHTML = ''; return; }
    if (el.dataset.seat != s || !el.querySelector('.toon')) {
      el.dataset.seat = s;
      el.innerHTML = `<div class="sn-face"><button class="toon" aria-label="${s === me ? 'Você' : 'Jogar algo em ' + esc(p.name)}">${faceSvg(s)}</button></div>
        <div class="sn-who"><b>${esc(p.name)}${s === me ? ' <small>(você)</small>' : ''}</b><span class="sn-grp"></span></div><em class="sn-clock"></em>`;
    }
    const onTable = new Set((play ? play.balls.filter(b => b.on) : statics).map(b => b.n));
    const turn = G.phase === 'play' && G.turn === s;
    let html;
    if (mode() === 'vez') html = `<b class="sn-pts">${G.pts ? G.pts[s] : 0}</b><small>pontos</small>`;
    else if (mode() === '9') html = turn && !play && lowBall() < 99 ? `<small>bola da vez</small>${dot(lowBall(), 'big')}` : '<small>bola 9</small>';
    else {
      const grp = G.grp[s];
      if (!grp) html = '<small>mesa aberta</small>';
      else {
        const ns = grp === 1 ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
        const left = ns.filter(n => onTable.has(n));
        html = `<small>${GROUP[grp]}</small>` + ns.map(n => dot(n, onTable.has(n) ? '' : 'out')).join('') + (left.length ? '' : '<i class="b8" style="--c:#141414"></i>');
      }
    }
    const gEl = el.querySelector('.sn-grp'); if (gEl.innerHTML !== html) gEl.innerHTML = html;
    el.classList.toggle('turn', turn);
    const cl = el.querySelector('.sn-clock');
    const secs = turn && G.deadline ? Math.max(0, Math.ceil((clock.toLocal(G.deadline) - Date.now()) / 1000)) : 0;
    const t = secs ? String(secs) : '';
    if (cl.textContent !== t) cl.textContent = t;
    cl.classList.toggle('hurry', secs > 0 && secs <= 10);
  }
  // fileira das bolas (bola 9 e bola da vez): quais ainda estão na mesa e qual é a da vez
  function rack() {
    const el = q('snRack'), m = mode();
    if (m === '8') { el.hidden = true; return; }
    const onTable = new Set((play ? play.balls.filter(b => b.on) : statics).map(b => b.n));
    const top = m === '9' ? 9 : 10, lo = lowBall();
    let html = '';
    for (let n = 1; n <= top; n++) html += dot(n, (onTable.has(n) ? '' : 'out') + (n === lo && !play ? ' lo' : ''));
    if (m === 'vez') { let left = 0; for (const n of onTable) left += n; html += `<small>${left} na mesa</small>`; }
    if (el.innerHTML !== html) el.innerHTML = html;
    el.hidden = false;
  }
  function hud() {
    if (!V || !G) return;
    card(q('snMe'), me >= 0 ? me : 0); card(q('snOpp'), me >= 0 ? 1 - me : 1);
    rack();
    let msg = G.msg || '';
    const lo = lowBall();
    if (myTurn()) {
      msg = G.brk ? `Sua saída! ${mode() === '8' ? 'Mire no triângulo' : 'Bata primeiro na 1'} e capriche na força`
        : G.hand === 'a' ? 'Bola na mão: arraste a branca pra onde quiser'
          : G.eight ? 'Na 8! Escolha a caçapa (círculos) e mate'
            : mode() === '9' ? (lo === 9 ? 'Na 9! Mate e ganhe' : `Sua vez: bata primeiro na ${lo}`)
              : mode() === 'vez' ? `Sua vez: bata primeiro na ${lo}`
                : 'Sua vez';
    } else if (G.phase === 'roll') msg = '';
    const m = q('snMsg'); if (m.textContent !== msg) m.textContent = msg;
    m.hidden = !msg;
  }
  const hudT = setInterval(hud, 250);

  // ---------- efeitos do anfitrião ----------
  let lastFx = null;
  function runFx(list) {
    const nowHost = clock.now();
    if (lastFx === null) lastFx = Math.max(0, ...list.filter(e => e.at < nowHost - 1200).map(e => e.id));
    for (const e of list) {
      if (e.id <= lastFx) continue;
      lastFx = Math.max(lastFx, e.id);
      const go = () => {
        if (e.k === 'say') talk(e.s, e.t, e.mood);
        else if (e.k === 'stamp') { big(e.t, '', 1800, e.small ? 'small' : ''); if (e.grp) sfx('ding'); }
        else if (e.k === 'foul') { const [a, b] = e.t.split(' · '); big('FALTA!', b ? `${a} · ${b}` : a, 2200, 'foul'); sfx(e.s === me ? 'wah' : 'bonk'); }
        else if (e.k === 'pts') { big(e.t, e.s === me ? 'pra você' : `pra ${V.seats[e.s]?.name || '?'}`, 1400, 'small pts'); sfx('ding'); }
      };
      const wait = clock.toLocal(e.at) - Date.now();
      if (wait > 20) later(go, wait); else go();
    }
  }

  function over(v) {
    const o = q('snOver');
    if (v.status !== 'ended') { o.hidden = true; delete o.dataset.done; return; }
    const title = G.winner === me ? 'Você venceu!' : `${v.seats[G.winner]?.name || '?'} venceu!`;
    const [a, b] = G.series || [0, 0];
    const pts = mode() === 'vez' && G.pts ? `<p class="sn-series">${G.pts[0]} × ${G.pts[1]} <small>pontos</small></p>` : '';
    const html = `<h2>${esc(title)}</h2><p>${esc(G.msg || '')}</p>${pts}<p class="sn-series">${esc(v.seats[0]?.name)} ${a} × ${b} ${esc(v.seats[1]?.name)}</p>
      <p class="sn-mode">${esc(MODES[mode()] || '')} · ${esc(TABLES[G.tab] || '')}</p>
      ${v.host ? '<div class="row center"><button class="btn gold" data-op="restart">Revanche</button><button class="btn line" data-op="lobby">Voltar ao lobby</button></div>' : '<p class="hint">Esperando o anfitrião decidir a revanche…</p>'}
      <button class="btn ghost small du-peek" data-peek>Ver a mesa</button>`;
    if (q('snOverIn').innerHTML !== html) q('snOverIn').innerHTML = html;
    o.hidden = false;
    if (!o.dataset.done) { o.dataset.done = 1; sfx(G.winner === me || me < 0 ? 'fanfare' : 'wah', 0.3); }
  }
  function spectate(v) {
    const sp = q('snSpect');
    if (v.me.seat >= 0 || v.status !== 'playing') { sp.hidden = true; return; }
    const bots = v.seats.map((s, i) => (s && s.bot ? i : -1)).filter(i => i >= 0);
    sp.innerHTML = `<span>Você está assistindo.</span>${bots.map(i => `<button class="btn line small" data-sit="${i}">Assumir ${esc(v.seats[i].name)}</button>`).join('')}`;
    sp.hidden = false;
  }

  function update(v) {
    V = v; G = v.g;
    if (!G) return {};
    me = v.me.seat;
    T = B.getTable(G.tab || 'bar');
    ensureScene();
    // tacada nova: roda o filme
    if (G.phase === 'roll' && G.shot && (!play || play.id !== G.shot.id)) startShot(G.shot);
    if (G.phase !== 'roll') {
      if (play) {
        // a conta daqui tem que bater com a do anfitrião (os testes conferem isso)
        if (DEBUG && G.shot && play.id === G.shot.id) {
          if (!play.sim.done) play.sim.finish();
          let worst = play.balls.filter(b => b.on).length === G.balls.length ? 0 : 1;
          for (const b of G.balls) { const m = play.balls.find(x => x.n === b.n && x.on); worst = Math.max(worst, m ? Math.hypot(m.x - b.x, m.y - b.y) : 1); }
          (window.__snSync ||= []).push(worst);
        }
        play = null; drops.clear();
      }
      statics = G.balls.map(b => ({ ...b }));
    } else if (!play) statics = G.balls.map(b => ({ ...b }));
    const key = `${G.shot ? G.shot.id : 0}:${G.turn}:${G.phase}:${G.hand}:${G.tab}:${G.mode}`;
    if (key !== turnKey) {
      turnKey = key;
      if (myTurn()) { startTurn(); waitShot = 0; }
      else { hand = null; pull = 0; }
      paintPow(); paintCalls();
    }
    ctl.hidden = !myTurn();
    q('snView').hidden = !ctl.hidden || is2d;
    runFx(G.fx);
    throws.update(v);
    spectate(v);
    over(v);
    hud();
    return { myTurn: myTurn() };
  }
  return {
    update,
    destroy() {
      dead = true; cancelAnimationFrame(raf); clearInterval(hudT); clearTimeout(fineT);
      removeEventListener('keydown', onKey); removeEventListener('keyup', onKey);
      timers.forEach(clearTimeout); timers.clear(); throws.destroy(); S?.destroy();
    },
  };
}
