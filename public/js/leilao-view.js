// Tela do Dou-lhe Três!: palco de leilão com cortina, um pato leiloeiro de cartola atrás do púlpito
// (o martelinho bate no "dou-lhe uma", "dou-lhe duas" e desce com tudo no "vendido!") e o lote em
// cima de um giratório. Quando o lote é vendido ele vira de frente, abre (tampa, portas, abas…) e
// as coisas saem voando uma por uma, com o valor embaixo. Por cima do palco: o lance da vez, a
// barrinha do martelo, as coisas que você já sabe que tem dentro e os botões de lance.
// Sem WebGL, o mesmo leilão com o lote desenhado em emoji.
import { esc, clock } from './ui.js';
import { sfx } from './truco-view.js';
import { loadThree, hasWebGL } from './three.js';
import { createToy, threeStage, canvasTex, SEAT_COLORS } from './toyframe.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2;
const clamp01 = x => Math.max(0, Math.min(1, x));
const ease = x => 1 - (1 - x) * (1 - x);
const bounce = x => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
export const money = v => `${v < 0 ? '−' : ''}R$ ${Math.abs(Math.round(v)).toLocaleString('pt-BR')}`;
const BOX_ICON = { mala: '🧳', bau: '🧰', container: '🚢', cofre: '🔐', garagem: '🏚️', caixa: '📦' };
const TIER_COLOR = { lixo: '#868e96', meio: '#339af0', bom: '#9775fa', raro: '#f59f00', mico: '#e03131' };
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';

// ordem em que as coisas saem do lote (igual em todas as telas): embaralhada, a mais valiosa por último
export function revealOrder(G) {
  const n = G.items.length, h = i => ((i + 1) * 2654435761 + (G.lot + 1) * 40503) % 4093;
  const idx = [...Array(n).keys()].sort((a, b) => h(a) - h(b) || a - b);
  let best = 0;
  for (let i = 1; i < n; i++) if ((G.items[i]?.v ?? -1e9) > (G.items[best]?.v ?? -1e9)) best = i;
  return [...idx.filter(i => i !== best), best];
}
// quantas coisas já saíram do lote agora
function shownCount(G, now) {
  if ((G.phase !== 'open' && G.phase !== 'over') || !G.revealAt) return 0;
  return Math.max(0, Math.min(G.items.length, Math.floor((now - G.revealAt - G.revealBase) / G.revealItem) + 1));
}

// ---------- cena 3D ----------
function scene3d(TH, host, st) {
  const S = threeStage(TH, host, { fov: 38, bg: 0x160a10 });
  const { scene, cam } = S;
  const std = (color, roughness = 0.6, metalness = 0, extra = {}) => new TH.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  scene.add(new TH.HemisphereLight(0xffeedd, 0x2a1018, 0.5));
  const spot = new TH.SpotLight(0xfff0d0, 1.35, 22, 0.52, 0.55, 1);
  spot.position.set(0.4, 6.5, 4.2); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024);
  scene.add(spot, spot.target);
  const key2 = new TH.DirectionalLight(0xffd9b0, 0.35); key2.position.set(-4, 5, 6); scene.add(key2);
  for (const sx of [-1, 1]) { const p = new TH.PointLight(0xff6a3d, 0.5, 9); p.position.set(sx * 3.5, 3.2, -1.8); scene.add(p); }

  // tablado de madeira
  const plank = canvasTex(TH, 512, 512, (c, w, h) => {
    for (let r = 0; r < 8; r++) {
      let x = -((r * 97) % 200);
      while (x < w) {
        const len = 180 + ((r * 31 + x) % 140), l = 30 + ((r * 13 + x * 7) % 14);
        c.fillStyle = `hsl(26,48%,${l}%)`; c.fillRect(x, r * h / 8, len, h / 8);
        c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x, r * h / 8, 2, h / 8);
        x += len;
      }
      c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, r * h / 8, w, 2);
    }
    c.globalAlpha = 0.08; c.strokeStyle = '#000';
    for (let k = 0; k < 120; k++) { c.beginPath(); const y = Math.random() * h; c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + 4, w * 0.6, y - 4, w, y + 2); c.stroke(); }
  });
  plank.wrapS = plank.wrapT = TH.RepeatWrapping; plank.repeat.set(4, 2);
  const floor = new TH.Mesh(new TH.PlaneGeometry(18, 9), std(0xffffff, 0.75, 0, { map: plank }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = 0.5; floor.receiveShadow = true; scene.add(floor);
  const edge = new TH.Mesh(new TH.BoxGeometry(18, 0.4, 0.2), std(0x3a1d10, 0.7)); edge.position.set(0, -0.2, 5); scene.add(edge);

  // cortina de veludo e bambinela com franja dourada
  const velvet = canvasTex(TH, 512, 256, (c, w, h) => {
    for (let x = 0; x < w; x++) { const f = 0.5 + 0.5 * Math.cos(x / w * TAU * 16); c.fillStyle = `rgb(${90 + f * 80 | 0},${8 + f * 14 | 0},${20 + f * 18 | 0})`; c.fillRect(x, 0, 1, h); }
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(0.3, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.3)');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  });
  velvet.wrapS = TH.RepeatWrapping; velvet.repeat.set(2, 1);
  const curtain = new TH.Mesh(new TH.PlaneGeometry(18, 8), std(0xffffff, 0.9, 0, { map: velvet }));
  curtain.position.set(0, 3.6, -3); scene.add(curtain);
  const valance = new TH.Mesh(new TH.BoxGeometry(18, 0.8, 0.2), std(0x7a0d1c, 0.85)); valance.position.set(0, 5.2, -2.6); scene.add(valance);
  const fringe = new TH.Mesh(new TH.BoxGeometry(18, 0.1, 0.22), std(0xd4a017, 0.35, 0.6)); fringe.position.set(0, 4.78, -2.6); scene.add(fringe);
  // placa do leilão na cortina
  const signTex = canvasTex(TH, 512, 128, (c, w, h) => {
    c.fillStyle = '#2a1408'; c.beginPath(); c.roundRect?.(4, 4, w - 8, h - 8, 24); if (!c.roundRect) c.rect(4, 4, w - 8, h - 8); c.fill();
    c.strokeStyle = '#d4a017'; c.lineWidth = 6; c.stroke();
    c.fillStyle = '#ffd35c'; c.font = '700 68px "Limelight","Rye",serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LEILÃO', w / 2, h / 2 + 4);
    c.fillStyle = '#ffd35c'; for (let k = 0; k < 14; k++) { c.beginPath(); c.arc(28 + k * (w - 56) / 13, 14, 4, 0, TAU); c.arc(28 + k * (w - 56) / 13, h - 14, 4, 0, TAU); c.fill(); }
  });
  const sign = new TH.Mesh(new TH.PlaneGeometry(2.4, 0.6), new TH.MeshBasicMaterial({ map: signTex, transparent: true }));
  sign.position.set(3.6, 2.3, -2.95); sign.rotation.z = -0.04; scene.add(sign);

  // giratório onde o lote fica
  const turn = new TH.Group(); scene.add(turn);
  const disc = new TH.Mesh(new TH.CylinderGeometry(1.7, 1.78, 0.14, 64), std(0x2b2b33, 0.6, 0.25)); disc.position.y = 0.07; disc.receiveShadow = true; disc.castShadow = true; turn.add(disc);
  const discRing = new TH.Mesh(new TH.TorusGeometry(1.72, 0.035, 8, 80), std(0xd4a017, 0.3, 0.7)); discRing.rotation.x = Math.PI / 2; discRing.position.y = 0.14; turn.add(discRing);
  const holder = new TH.Group(); holder.position.y = 0.14; turn.add(holder);
  spot.target = holder;
  const glow = new TH.PointLight(0xffc96b, 0, 3.2); scene.add(glow);

  // ---------- os lotes ----------
  const leather = std(0x7b4a26, 0.55), leatherDk = std(0x4e2c14, 0.6), brass = std(0xd4a017, 0.3, 0.75), steel = std(0x9aa3ad, 0.35, 0.8);
  const inside = std(0x1b120c, 0.95);
  const woodTex = canvasTex(TH, 256, 256, (c, w, h) => {
    for (let y = 0; y < h; y += 32) { c.fillStyle = `hsl(28,45%,${34 + (y / 32 % 3) * 4}%)`; c.fillRect(0, y, w, 31); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(0, y + 31, w, 1); }
    c.globalAlpha = 0.15; c.strokeStyle = '#000'; for (let k = 0; k < 40; k++) { c.beginPath(); const y = Math.random() * h; c.moveTo(0, y); c.bezierCurveTo(w / 3, y + 3, w * 2 / 3, y - 3, w, y); c.stroke(); }
  });
  const wood = std(0xffffff, 0.7, 0, { map: woodTex });
  const ribTex = (col, dark) => canvasTex(TH, 256, 64, (c, w, h) => { for (let x = 0; x < w; x += 16) { c.fillStyle = col; c.fillRect(x, 0, 10, h); c.fillStyle = dark; c.fillRect(x + 10, 0, 6, h); } });
  const box = (w, h, d, m, x = 0, y = 0, z = 0, parent) => { const b = new TH.Mesh(new TH.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; parent?.add(b); return b; };
  // caixa aberta na frente (paredes, chão e teto) pra dar pra ver dentro quando a porta abre
  function shell(g, w, h, d, m, t = 0.05) {
    box(w, t, d, m, 0, t / 2, 0, g); box(w, t, d, m, 0, h - t / 2, 0, g);
    box(t, h, d, m, -w / 2 + t / 2, h / 2, 0, g); box(t, h, d, m, w / 2 - t / 2, h / 2, 0, g);
    box(w, h, t, m, 0, h / 2, -d / 2 + t / 2, g);
    box(w - 2 * t, h - 2 * t, 0.01, inside, 0, h / 2, -d / 2 + t + 0.01, g);
  }
  const BUILD = {
    mala() { // mala deitada, tampa abre pra trás
      const g = new TH.Group(), w = 1.3, d = 0.85;
      box(w, 0.26, d, leather, 0, 0.13, 0, g);
      box(w - 0.08, 0.02, d - 0.08, inside, 0, 0.265, 0, g);
      const lid = new TH.Group(); lid.position.set(0, 0.26, -d / 2); g.add(lid);
      box(w, 0.2, d, leather, 0, 0.1, d / 2, lid);
      for (const x of [-0.35, 0.35]) box(0.1, 0.012, d + 0.01, leatherDk, x, 0.205, d / 2, lid);
      const hnd = new TH.Mesh(new TH.TorusGeometry(0.12, 0.025, 8, 20, Math.PI), leatherDk); hnd.position.set(0, 0.1, d + 0.03); lid.add(hnd);
      for (const x of [-0.5, 0.5]) box(0.08, 0.06, 0.03, brass, x, 0.26, d / 2 + 0.01, g);
      const tag = new TH.Mesh(new TH.PlaneGeometry(0.16, 0.1), std(0xfff3bf, 0.8)); tag.position.set(-0.45, 0.05, d + 0.035); lid.add(tag);
      return { g, h: 0.46, mouth: new TH.Vector3(0, 0.3, 0.1), set: p => { lid.rotation.x = -p * 1.9; } };
    },
    bau() { // baú com tampa redonda e cintas de metal
      const g = new TH.Group(), w = 1.3, d = 0.8, hb = 0.55;
      box(w, hb, d, wood, 0, hb / 2, 0, g);
      box(w - 0.08, 0.02, d - 0.08, inside, 0, hb + 0.005, 0, g);
      for (const x of [-0.45, 0.45]) box(0.08, hb + 0.01, d + 0.02, steel, x, hb / 2, 0, g);
      const lid = new TH.Group(); lid.position.set(0, hb, -d / 2); g.add(lid);
      const top = new TH.Mesh(new TH.CylinderGeometry(d / 2, d / 2, w, 24, 1, false, 0, Math.PI), wood);
      top.rotation.z = Math.PI / 2; top.position.set(0, 0, d / 2); top.castShadow = true; lid.add(top);
      for (const x of [-0.45, 0.45]) { const b = new TH.Mesh(new TH.CylinderGeometry(d / 2 + 0.012, d / 2 + 0.012, 0.08, 24, 1, false, 0, Math.PI), steel); b.rotation.z = Math.PI / 2; b.position.set(x, 0, d / 2); lid.add(b); }
      box(0.16, 0.18, 0.04, brass, 0, hb - 0.06, d / 2 + 0.01, g);
      return { g, h: hb + d / 2, mouth: new TH.Vector3(0, hb, 0), set: p => { lid.rotation.x = -p * 1.75; } };
    },
    container() { // contêiner de navio com duas portas na frente
      const g = new TH.Group(), w = 2.4, h = 1.2, d = 1.15;
      const rib = ribTex('#c2410c', '#9a3412'); rib.wrapS = rib.wrapT = TH.RepeatWrapping; rib.repeat.set(4, 1);
      const m = std(0xffffff, 0.6, 0.2, { map: rib });
      shell(g, w, h, d, m, 0.06);
      const doors = [];
      for (const sx of [-1, 1]) {
        const p = new TH.Group(); p.position.set(sx * w / 2, 0, d / 2); g.add(p);
        const dr = box(w / 2, h, 0.05, m, -sx * w / 4, h / 2, 0, p);
        for (const k of [0.3, 0.7]) { const bar = new TH.Mesh(new TH.CylinderGeometry(0.02, 0.02, h - 0.1, 8), steel); bar.position.set(-sx * w / 2 * k, h / 2, 0.05); p.add(bar); }
        dr.material = m; doors.push([p, sx]);
      }
      const lock = box(0.1, 0.14, 0.04, steel, 0, h * 0.5, d / 2 + 0.05, g);
      return { g, h, mouth: new TH.Vector3(0, h * 0.45, d * 0.4), set: p => { for (const [pv, sx] of doors) pv.rotation.y = sx * p * 1.9; lock.visible = p < 0.05; } };
    },
    cofre() { // cofre verde com porta redonda de segredo
      const g = new TH.Group(), w = 0.9, h = 1.0, d = 0.85;
      const m = std(0x2f5d4a, 0.4, 0.55);
      shell(g, w, h, d, m, 0.07);
      for (const x of [-0.35, 0.35]) for (const z of [-0.3, 0.3]) { const f = new TH.Mesh(new TH.CylinderGeometry(0.05, 0.06, 0.08, 10), steel); f.position.set(x, -0.04, z); g.add(f); }
      g.children.forEach(c => { c.position.y += 0.08; });
      const door = new TH.Group(); door.position.set(-w / 2, 0.08, d / 2); g.add(door);
      box(w, h, 0.08, m, w / 2, h / 2, 0.02, door);
      const dial = new TH.Mesh(new TH.CylinderGeometry(0.13, 0.13, 0.05, 24), steel); dial.rotation.x = Math.PI / 2; dial.position.set(w / 2, h * 0.58, 0.09); door.add(dial);
      const knob = new TH.Mesh(new TH.CylinderGeometry(0.03, 0.03, 0.06, 8), brass); knob.rotation.x = Math.PI / 2; knob.position.set(w / 2, h * 0.58, 0.13); door.add(knob);
      box(0.24, 0.04, 0.05, steel, w / 2, h * 0.3, 0.08, door);
      return { g, h: h + 0.08, mouth: new TH.Vector3(0, 0.55, 0.3), set: p => { door.rotation.y = -p * 1.75; dial.rotation.y = p * 6; } };
    },
    garagem() { // garagenzinha com porta de enrolar
      const g = new TH.Group(), w = 2.0, h = 1.35, d = 1.25;
      const wall = std(0xd9cbb3, 0.9);
      shell(g, w, h, d, wall, 0.07);
      const roof = box(w + 0.2, 0.08, d + 0.2, std(0x5c5f66, 0.7), 0, h + 0.04, 0, g);
      roof.rotation.x = 0.03;
      box(w, 0.2, 0.06, wall, 0, h - 0.1, d / 2, g);
      const stripes = ribTex('#b8c0c8', '#8d969e'); stripes.wrapS = stripes.wrapT = TH.RepeatWrapping; stripes.rotation = Math.PI / 2; stripes.center.set(0.5, 0.5); stripes.repeat.set(1, 3);
      const door = box(w - 0.18, h - 0.27, 0.04, std(0xffffff, 0.5, 0.4, { map: stripes }), 0, 0, d / 2 + 0.01, g);
      const dh = h - 0.27;
      const handle = box(0.3, 0.04, 0.04, steel, 0, 0.12, d / 2 + 0.04, g);
      return {
        g, h: h + 0.08, mouth: new TH.Vector3(0, 0.45, d * 0.35),
        set: p => { const s = Math.max(0.06, 1 - p); door.scale.y = s; door.position.y = h - 0.2 - dh * s / 2; handle.position.y = h - 0.2 - dh * s + 0.12; },
      };
    },
    caixa() { // caixa de papelão com quatro abas
      const g = new TH.Group(), w = 1.0, h = 0.7, d = 0.75;
      const tape = canvasTex(TH, 128, 128, (c, W, H) => { c.fillStyle = '#c69c5d'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(0,0,0,.06)'; for (let y = 0; y < H; y += 4) c.fillRect(0, y, W, 1); c.fillStyle = '#d9b77a'; c.fillRect(W * 0.42, 0, W * 0.16, H); });
      const card = std(0xffffff, 0.95, 0, { map: tape });
      box(w, h, d, card, 0, h / 2, 0, g);
      box(w - 0.04, 0.01, d - 0.04, inside, 0, h + 0.002, 0, g);
      const flaps = [];
      const flap = (fw, fd, hx, hz, ax, sgn, dx, dz, y) => { const p = new TH.Group(); p.position.set(hx, h + y, hz); g.add(p); box(fw, 0.012, fd, card, dx, 0, dz, p); flaps.push([p, ax, sgn]); };
      flap(w, d / 2, 0, d / 2, 'x', 1, 0, -d / 4, 0.014);
      flap(w, d / 2, 0, -d / 2, 'x', -1, 0, d / 4, 0.014);
      flap(w / 2, d, -w / 2, 0, 'z', 1, w / 4, 0, 0.004);
      flap(w / 2, d, w / 2, 0, 'z', -1, -w / 4, 0, 0.004);
      return { g, h: h + 0.05, mouth: new TH.Vector3(0, h - 0.05, 0), set: p => { for (const [pv, ax, sg] of flaps) pv.rotation[ax] = sg * p * 2.3; } };
    },
  };

  // ---------- o pato leiloeiro ----------
  const auct = new TH.Group(); scene.add(auct);
  box(1.0, 0.95, 0.6, wood, 0, 0.475, 0, auct);
  box(1.1, 0.06, 0.7, std(0x3a1d10, 0.6), 0, 0.98, 0, auct);
  const podTex = canvasTex(TH, 256, 160, (c, w, h) => {
    c.fillStyle = '#7a0d1c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d4a017'; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = '#ffd35c'; c.font = '700 46px "Lilita One",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DOU-LHE', w / 2, h * 0.36); c.fillText('TRÊS!', w / 2, h * 0.7);
  });
  const podSign = new TH.Mesh(new TH.PlaneGeometry(0.8, 0.5), std(0xffffff, 0.6, 0, { map: podTex })); podSign.position.set(0, 0.55, 0.305); auct.add(podSign);
  const block = new TH.Mesh(new TH.CylinderGeometry(0.11, 0.12, 0.05, 20), std(0x3a1d10, 0.5)); block.position.set(0.37, 1.035, 0.18); auct.add(block);
  const duck = new TH.Group(); duck.position.set(0, 0, -0.22); auct.add(duck);
  const yel = std(0xffd43b, 0.5), orange = std(0xff8c1a, 0.5), black = std(0x15151a, 0.5);
  const body = new TH.Mesh(new TH.SphereGeometry(0.34, 22, 16), yel); body.scale.set(1, 1, 0.9); body.position.y = 1.08; body.castShadow = true; duck.add(body);
  const head = new TH.Group(); head.position.set(0, 1.55, 0.04); duck.add(head);
  const hd = new TH.Mesh(new TH.SphereGeometry(0.22, 20, 14), yel); hd.castShadow = true; head.add(hd);
  const beak = new TH.Mesh(new TH.ConeGeometry(0.075, 0.2, 12), orange); beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.04, 0.27); beak.scale.set(1.3, 1, 0.55); head.add(beak);
  for (const sx of [-1, 1]) {
    const e = new TH.Mesh(new TH.SphereGeometry(0.045, 10, 8), std(0xffffff, 0.3)); e.position.set(sx * 0.09, 0.06, 0.18); head.add(e);
    const pu = new TH.Mesh(new TH.SphereGeometry(0.024, 8, 6), black); pu.position.set(sx * 0.095, 0.06, 0.22); head.add(pu);
  }
  const hat = new TH.Group(); hat.position.y = 0.2; head.add(hat);
  hat.add(new TH.Mesh(new TH.CylinderGeometry(0.26, 0.26, 0.025, 24), black));
  const crown = new TH.Mesh(new TH.CylinderGeometry(0.15, 0.16, 0.26, 24), black); crown.position.y = 0.14; hat.add(crown);
  const band = new TH.Mesh(new TH.CylinderGeometry(0.162, 0.162, 0.05, 24), std(0xc92a2a, 0.5)); band.position.y = 0.05; hat.add(band);
  hat.rotation.z = -0.12;
  for (const sx of [-1, 1]) { const bw = new TH.Mesh(new TH.ConeGeometry(0.07, 0.13, 4), std(0xc92a2a, 0.5)); bw.rotation.z = sx * Math.PI / 2; bw.position.set(sx * 0.07, 1.34, 0.28); duck.add(bw); }
  const knot = new TH.Mesh(new TH.SphereGeometry(0.035, 8, 6), std(0xc92a2a, 0.5)); knot.position.set(0, 1.34, 0.3); duck.add(knot);
  const lwing = new TH.Mesh(new TH.SphereGeometry(0.13, 12, 8), yel); lwing.scale.set(0.6, 1, 0.9); lwing.position.set(-0.33, 1.08, 0.1); lwing.rotation.z = 0.5; duck.add(lwing);
  // martelinho na asa direita
  const gav = new TH.Group(); gav.position.set(0.05, 1.3, 0.4); auct.add(gav);
  const wingR = new TH.Mesh(new TH.SphereGeometry(0.12, 12, 8), yel); wingR.scale.set(1, 0.6, 0.8); wingR.position.set(0.02, 0, 0); gav.add(wingR);
  const handleG = new TH.Mesh(new TH.CylinderGeometry(0.022, 0.022, 0.38, 10), std(0x6b3f22, 0.5)); handleG.rotation.z = Math.PI / 2; handleG.position.x = 0.19; gav.add(handleG);
  const headG = new TH.Mesh(new TH.CylinderGeometry(0.06, 0.06, 0.2, 14), std(0x5a2e12, 0.45)); headG.rotation.x = Math.PI / 2; headG.position.x = 0.36; headG.castShadow = true; gav.add(headG);
  for (const z of [-0.1, 0.1]) { const r = new TH.Mesh(new TH.CylinderGeometry(0.062, 0.062, 0.02, 14), brass); r.rotation.x = Math.PI / 2; r.position.set(0.36, 0, z * 0.9); gav.add(r); }
  const REST = 0.55, HIT = -0.5;
  let gv = null, duckHop = 0;

  // ---------- as coisas que saem do lote ----------
  const sprites = new Map(); // índice → { spr, lab, t, slot }
  const texCache = new Map();
  function emojiTex(icon) {
    if (texCache.has(icon)) return texCache.get(icon);
    const t = canvasTex(TH, 128, 128, (c, w, h) => { c.font = `96px ${EMOJI_FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(icon, w / 2, h / 2 + 6); });
    texCache.set(icon, t); return t;
  }
  function labelTex(it) {
    return canvasTex(TH, 256, 72, (c, w, h) => {
      c.fillStyle = TIER_COLOR[it.tier] || '#495057';
      c.beginPath(); if (c.roundRect) c.roundRect(4, 6, w - 8, h - 12, 28); else c.rect(4, 6, w - 8, h - 12); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 4; c.stroke();
      c.fillStyle = '#fff'; c.font = '800 40px Outfit,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(money(it.v), w / 2, h / 2 + 2);
    });
  }
  const halo = canvasTex(TH, 128, 128, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,220,120,.95)'); g.addColorStop(1, 'rgba(255,200,80,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  function clearItems() { for (const s of sprites.values()) { scene.remove(s.grp); s.lab.material.map.dispose(); s.lab.material.dispose(); s.spr.material.dispose(); } sprites.clear(); }
  let portrait = false;
  function slotOf(k, n, h) {
    const perRow = portrait ? Math.min(n, 4) : n, row = Math.floor(k / perRow), inRow = Math.min(perRow, n - row * perRow), col = k - row * perRow;
    const sp = portrait ? 0.78 : Math.min(0.78, 5.2 / n);
    return new TH.Vector3((col - (inRow - 1) / 2) * sp, h + 0.95 + (portrait ? (Math.ceil(n / perRow) - 1 - row) * 0.78 : 0), 0.9);
  }

  // moedinhas quando alguém lucra
  const coins = [];
  const coinGeo = new TH.CylinderGeometry(0.06, 0.06, 0.015, 14);
  function burst(at, good) {
    if (RM) return;
    for (let k = 0; k < (good ? 26 : 10); k++) {
      const m = new TH.Mesh(coinGeo, good ? brass : std(0x6b6b6b, 0.6, 0.3));
      m.position.copy(at); scene.add(m);
      coins.push({ m, v: new TH.Vector3((Math.random() - 0.5) * 3, 2.5 + Math.random() * 2.5, (Math.random() - 0.2) * 2), w: new TH.Vector3(Math.random() * 9, Math.random() * 9, 0), t: 0 });
    }
  }

  // ---------- montagem de cada lote ----------
  let cur = null, curKey = '', dropT = 0, ang = 0;
  function setLot(G) {
    const key = `${G.lot}|${G.box.kind}`;
    if (key === curKey) return;
    curKey = key;
    if (cur) holder.remove(cur.g);
    clearItems();
    cur = (BUILD[G.box.kind] || BUILD.caixa)();
    cur.g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    holder.add(cur.g);
    cur.set(0);
    dropT = performance.now();
    ang = -0.6;
  }

  function place(aspect) {
    portrait = aspect < 0.85;
    sign.visible = !portrait;
    if (portrait) { cam.position.set(0, 2.9, 8.9); auct.position.set(-1.4, 0, -1.5); auct.rotation.y = 0.35; }
    else { cam.position.set(0, 2.5, 6.6); auct.position.set(-2.7, 0, 0.1); auct.rotation.y = 0.45; }
    cam.lookAt(0, 1.05, 0);
  }
  S.onSize = place;

  const tmp = new TH.Vector3();
  S.loop((dt, t) => {
    const G = st.g(), now = clock.now();
    if (G?.box) setLot(G);
    const opening = G && (G.phase === 'open' || G.phase === 'over');
    // giratório
    if (!opening) ang += dt * (RM ? 0.12 : 0.35);
    else { const tg = Math.round(ang / TAU) * TAU; ang += (tg - ang) * Math.min(1, dt * 4); }
    turn.rotation.y = ang;
    if (cur) {
      const d = clamp01((performance.now() - dropT) / 750);
      cur.g.position.y = (1 - bounce(d)) * 3.2;
      const p = opening && G.revealAt ? ease(clamp01((now - G.revealAt - 400) / 700)) : 0;
      cur.set(p);
      cur.g.updateMatrixWorld(true);
      tmp.copy(cur.mouth); cur.g.localToWorld(tmp);
      glow.position.copy(tmp); glow.intensity = p * 1.3;
      // coisas saindo
      if (opening && G.items.every(Boolean)) {
        const ord = revealOrder(G), n = ord.length;
        ord.forEach((i, k) => {
          const at = G.revealAt + G.revealBase + k * G.revealItem;
          if (now < at) return;
          let s = sprites.get(i);
          const it = G.items[i];
          if (!s) {
            const grp = new TH.Group();
            const spr = new TH.Sprite(new TH.SpriteMaterial({ map: emojiTex(it.icon), transparent: true }));
            const lab = new TH.Sprite(new TH.SpriteMaterial({ map: labelTex(it), transparent: true, depthTest: false }));
            lab.position.y = -0.36; lab.scale.set(0.62, 0.175, 1); lab.renderOrder = 3;
            grp.add(spr, lab);
            if (it.tier === 'raro') { const hl = new TH.Sprite(new TH.SpriteMaterial({ map: halo, transparent: true, blending: TH.AdditiveBlending, depthWrite: false })); hl.scale.set(1.2, 1.2, 1); hl.position.z = -0.05; grp.add(hl); }
            scene.add(grp);
            s = { grp, spr, lab, at, it, from: tmp.clone(), slot: slotOf(k, n, cur.h) };
            sprites.set(i, s);
          }
          const q = clamp01((now - s.at) / 650), e = ease(q);
          s.grp.position.lerpVectors(s.from, s.slot, e);
          s.grp.position.y += Math.sin(q * Math.PI) * 0.9;
          const sc = 0.15 + 0.5 * e;
          s.spr.scale.set(sc, sc, 1);
          s.lab.visible = q > 0.7;
          if (q >= 1 && !RM) {
            s.grp.position.y += Math.sin(t * 2 + i) * 0.03;
            if (it.tier === 'mico') s.grp.position.x += Math.sin(t * 30) * 0.01;
          }
        });
      }
    }
    // martelinho
    let gr = REST;
    if (gv) {
      const e = (performance.now() - gv.t) / 1000;
      if (gv.slam) gr = e < 0.18 ? REST + 0.45 * (e / 0.18) : e < 0.26 ? REST + 0.45 - (REST + 0.45 - HIT) * ((e - 0.18) / 0.08) : e < 0.7 ? HIT : e < 1 ? HIT + (REST - HIT) * ((e - 0.7) / 0.3) : (gv = null, REST);
      else gr = e < 0.09 ? REST - (REST - HIT) * (e / 0.09) : e < 0.32 ? HIT + (REST - HIT) * ((e - 0.09) / 0.23) : (gv = null, REST);
    }
    gav.rotation.z = gr;
    // pato balançando
    duckHop = Math.max(0, duckHop - dt * 2.5);
    duck.position.y = Math.sin(duckHop * Math.PI) * 0.12;
    head.rotation.z = RM ? 0 : Math.sin(t * 1.3) * 0.08;
    head.rotation.y = RM ? 0 : Math.sin(t * 0.7) * 0.25;
    // moedas
    for (let k = coins.length - 1; k >= 0; k--) {
      const c = coins[k]; c.t += dt;
      c.v.y -= 9 * dt; c.m.position.addScaledVector(c.v, dt);
      if (c.m.position.y < 0.02) { c.m.position.y = 0.02; c.v.y *= -0.35; c.v.x *= 0.7; c.v.z *= 0.7; }
      c.m.rotation.x += c.w.x * dt; c.m.rotation.y += c.w.y * dt;
      if (c.t > 2.2) { scene.remove(c.m); coins.splice(k, 1); }
    }
  });

  return {
    gavel(slam) { gv = { t: performance.now(), slam }; },
    hop() { duckHop = 1; },
    burst(good) { tmp.set(0, (cur?.h || 0.6) + 0.6, 0.5); burst(tmp.clone(), good); },
    destroy() { clearItems(); S.destroy(); },
  };
}

// ---------- sem 3D: o lote em emoji ----------
function scene2d(host, st) {
  const el = document.createElement('div');
  el.className = 'le-flat';
  el.innerHTML = '<div class="le-pod"><span class="duck">🦆</span><span class="gav">🔨</span><b>DOU-LHE TRÊS!</b></div><div class="le-lot2"><span class="le-box2"></span></div>';
  host.append(el);
  const bx = el.querySelector('.le-box2'), gavEl = el.querySelector('.gav');
  let key = '';
  const iv = setInterval(() => {
    const G = st.g(); if (!G?.box) return;
    const k = `${G.lot}|${G.box.kind}`;
    if (k !== key) { key = k; bx.textContent = BOX_ICON[G.box.kind] || '📦'; bx.classList.remove('open'); void bx.offsetWidth; bx.classList.add('in'); }
    bx.classList.toggle('open', G.phase === 'open' || G.phase === 'over');
    bx.classList.toggle('spin', G.phase === 'show' || G.phase === 'bid');
  }, 120);
  return {
    gavel(slam) { gavEl.classList.remove('tap', 'slam'); void gavEl.offsetWidth; gavEl.classList.add(slam ? 'slam' : 'tap'); },
    hop() {}, burst() {},
    destroy() { clearInterval(iv); el.remove(); },
  };
}

export function mount(root, ctx) {
  const F = createToy(root, { cls: 'le', ctx, loadText: 'Abrindo o salão do leilão…' });
  F.ctl.innerHTML = `<div class="le-items" id="leItems"></div>
    <div class="le-me" id="leMe"></div>
    <div class="le-bids" id="leBids"></div>`;
  const panel = document.createElement('div');
  panel.className = 'le-panel'; panel.id = 'lePanel'; panel.hidden = true;
  panel.innerHTML = `<div class="le-price"><small id="lePLabel">Lance</small><b id="lePrice">—</b><span id="leLead"></span></div><div class="le-call" id="leCall"><i id="leBar"></i><span id="leCallT"></span></div>`;
  F.stage.append(panel);
  let V = null, G = null, me = -1, S = null, dead = false, pend = null, lastShown = -1, shownLot = -1, itemsKey = '';
  const st = { g: () => G };
  const useScene = sc => { S = sc; F.loaded(); };
  const flat = () => { if (!dead) useScene(scene2d(F.scene, st)); };
  if (hasWebGL()) loadThree().then(TH => { if (dead) return; try { useScene(scene3d(TH, F.scene, st)); } catch (err) { console.warn(err); flat(); } }).catch(flat);
  else flat();

  // ---------- botões ----------
  function bidTargets() {
    if (!G) return [];
    const from = G.leader < 0 ? G.base : G.price;
    return G.leader < 0 ? [G.base, G.base + 50, G.base + 100, G.base + 200] : G.incs.map(d => from + d);
  }
  function doBid(to) {
    if (!G?.can.bid || pending()) return;
    if (to > G.cash[me]) return;
    pend = { to, at: Date.now(), price: G.price };
    sfx('flick', 0, 0.5);
    ctx.act({ t: 'bid', to });
    drawBids();
  }
  const pending = () => pend && Date.now() - pend.at < 1500 && G && G.price === pend.price && G.leader !== me;
  F.ctl.addEventListener('click', e => {
    const b = e.target.closest('[data-bid]'); if (b) { doBid(+b.dataset.bid); return; }
    if (e.target.closest('[data-lupa]') && G?.can.lupa) { sfx('whoosh', 0, 0.4); ctx.act({ t: 'lupa' }); }
  });
  function onKey(e) {
    if (!G || e.target.closest?.('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = ['1', '2', '3', '4'].indexOf(e.key);
    if (k >= 0) { const t = bidTargets()[k]; if (t) { doBid(t); e.preventDefault(); } }
    else if ((e.key === 'e' || e.key === 'E') && G.can.lupa) { ctx.act({ t: 'lupa' }); e.preventDefault(); }
  }
  addEventListener('keydown', onKey);

  // botões fixos (só muda texto e estado), pra um toque nunca cair num botão que acabou de ser trocado
  const bidsEl = F.q('leBids');
  bidsEl.innerHTML = [0, 1, 2, 3].map(k => `<button class="btn le-bid" data-k="${k}" title="Tecla ${k + 1}"><b></b><small></small></button>`).join('')
    + '<div class="le-lead-me" hidden>✋ O maior lance é seu!</div><button class="btn le-lupa" data-lupa title="Espiar mais uma coisa (E)">🔍<small></small></button>';
  const bidBtns = [...bidsEl.querySelectorAll('.le-bid')], leadEl = bidsEl.querySelector('.le-lead-me'), lupaBtn = bidsEl.querySelector('.le-lupa');
  const setTxt = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  function drawBids() {
    const show = !!G && me >= 0 && (G.phase === 'show' || G.phase === 'bid');
    bidsEl.hidden = !show;
    if (!show) return;
    const lead = G.leader === me && G.phase === 'bid', wait = pending();
    const tg = bidTargets(), cash = G.cash[me];
    const live = G.phase === 'bid' && G.can.bid && !wait;
    const lbl = G.leader < 0 ? ['Abrir', '+50', '+100', '+200'] : G.incs.map(d => '+' + d);
    bidBtns.forEach((b, k) => {
      const ok = live && tg[k] <= cash;
      b.hidden = lead;
      b.dataset.bid = tg[k];
      setTxt(b.firstChild, lbl[k]); setTxt(b.lastChild, money(tg[k]));
      b.disabled = !ok; b.classList.toggle('off', !ok);
    });
    leadEl.hidden = !lead;
    lupaBtn.disabled = !G.can.lupa; lupaBtn.classList.toggle('off', !G.can.lupa);
    setTxt(lupaBtn.lastChild, String(G.lupas[me]));
  }

  // ---------- coisas que você sabe ----------
  function drawItems(now) {
    const el = F.q('leItems');
    if (!G?.box) { el.innerHTML = ''; return; }
    const opening = G.phase === 'open' || G.phase === 'over';
    const shown = shownCount(G, now), ord = opening && G.items.every(Boolean) ? revealOrder(G) : null;
    const seen = new Set(ord ? ord.slice(0, shown) : []);
    const list = ord || G.items.map((_, i) => i);
    let html = list.map(i => {
      const it = G.items[i];
      const known = it && (!opening ? true : seen.has(i) || it.how === 'pub' || it.how === 'me');
      if (!known) return '<div class="le-it q"><span>?</span></div>';
      const tag = it.how === 'pub' ? 'todos veem' : it.how === 'me' ? (me >= 0 ? 'só você viu' : '') : '';
      return `<div class="le-it t-${it.tier}${seen.has(i) && it.how === 'new' ? ' pop' : ''}" title="${esc(it.name)}"><span>${it.icon}</span><b>${money(it.v)}</b><small>${esc(tag || it.name)}</small></div>`;
    }).join('');
    if (opening && G.sold) {
      const sum = [...seen].reduce((t, i) => t + G.items[i].v, 0);
      html += `<div class="le-sum"><small>Dentro</small><b>${money(sum)}</b></div>`;
    }
    const key = html;
    if (key !== itemsKey) { itemsKey = key; el.innerHTML = html; }
  }

  // ---------- painel do lance ----------
  function drawPanel(now) {
    const pn = F.q('lePanel');
    if (!G?.box || G.phase === 'over') { pn.hidden = true; return; }
    pn.hidden = false;
    const lab = F.q('lePLabel'), pr = F.q('lePrice'), ld = F.q('leLead'), bar = F.q('leBar'), ct = F.q('leCallT'), call = F.q('leCall');
    let L = 'Lance', P = '', who = '', col = '', frac = 0, txt = '', hot = false;
    if (G.phase === 'show') { L = 'Lance inicial'; P = money(G.base); txt = 'Olhem bem o lote…'; frac = clamp01(1 - (G.showEnd - now) / 4000); }
    else if (G.phase === 'bid') {
      if (G.leader < 0) { L = 'Quem dá'; P = money(G.base) + '?'; frac = clamp01((now - G.bidAt) / G.openWait); txt = 'Ninguém deu lance ainda'; hot = frac > 0.6; }
      else {
        P = money(G.price); who = V.seats[G.leader]?.name || '?'; col = SEAT_COLORS[G.leader % SEAT_COLORS.length];
        const st3 = G.stages, el = now - G.lastAt, stg = Math.min(2, G.stage);
        frac = clamp01(el / st3[2]);
        txt = G.stage === 0 ? (el > st3[0] - 600 ? 'Dou-lhe uma…' : `${who} na frente`) : G.stage === 1 ? 'Dou-lhe uma! Dou-lhe duas…' : 'Dou-lhe duas! Dou-lhe três…';
        hot = stg >= 1;
      }
    } else if (G.phase === 'open') {
      const shown = shownCount(G, now), ord = G.items.every(Boolean) ? revealOrder(G) : [];
      const sum = ord.slice(0, shown).reduce((t, i) => t + G.items[i].v, 0);
      if (G.sold) { L = `${V.seats[G.sold.by]?.name || '?'} pagou`; P = money(G.sold.price); col = SEAT_COLORS[G.sold.by % SEAT_COLORS.length]; who = ''; }
      else { L = 'Encalhou'; P = 'sem dono'; }
      txt = shown < G.items.length ? `Abrindo… ${shown}/${G.items.length}` : G.sold ? (sum - G.sold.price >= 0 ? `Lucro de ${money(sum - G.sold.price)}!` : `Prejuízo de ${money(G.sold.price - sum)}`) : `Tinha ${money(sum)} aí dentro`;
      frac = clamp01((now - G.revealAt) / Math.max(1, G.settleAt - G.revealAt));
      call.classList.toggle('good', shown >= G.items.length && G.sold && sum >= G.sold.price);
      call.classList.toggle('bad', shown >= G.items.length && G.sold && sum < G.sold.price);
    }
    if (G.phase !== 'open') call.classList.remove('good', 'bad');
    if (lab.textContent !== L) lab.textContent = L;
    if (pr.textContent !== P) { pr.textContent = P; pr.classList.remove('bump'); void pr.offsetWidth; pr.classList.add('bump'); }
    if (ld.textContent !== who) ld.textContent = who;
    ld.style.background = col || 'transparent'; ld.hidden = !who;
    bar.style.width = (frac * 100).toFixed(1) + '%';
    if (ct.textContent !== txt) ct.textContent = txt;
    call.classList.toggle('hot', hot);
  }

  function drawMe() {
    const el = F.q('leMe');
    const t = me < 0 || !G ? '' : `Seu caixa: <b>${money(G.cash[me])}</b>${G.won[me] ? ` · ${G.won[me]} lote${G.won[me] > 1 ? 's' : ''}` : ''}`;
    if (el.innerHTML !== t) el.innerHTML = t;
    el.hidden = !t;
  }

  // sons conforme as coisas saem
  function revealSounds(now) {
    if (!G || G.phase !== 'open' || !G.items.every(Boolean)) return;
    if (shownLot !== G.lot) { shownLot = G.lot; lastShown = Math.max(0, shownCount(G, now)); return; }
    const shown = shownCount(G, now);
    if (shown <= lastShown) return;
    const ord = revealOrder(G);
    for (let k = lastShown; k < shown; k++) {
      const it = G.items[ord[k]];
      if (it.tier === 'raro') { sfx('coins', 0, 0.9); sfx('ooh', 0.1, 0.5); }
      else if (it.tier === 'bom') sfx('ding', 0, 0.6);
      else if (it.tier === 'mico') sfx('bonk', 0, 0.6);
      else sfx('pop', 0, 0.35);
    }
    lastShown = shown;
  }

  function refresh() {
    if (!G) return;
    const now = clock.now();
    drawPanel(now); drawItems(now); drawBids(); drawMe(); revealSounds(now);
    let m = '';
    if (G.box) m = `${BOX_ICON[G.box.kind] || '📦'} Lote ${G.lot + 1}/${G.lots} · ${G.box.name} · ${G.box.n} coisas`;
    if (G.phase === 'over') m = G.msg;
    F.msg(m);
  }
  const iv = setInterval(refresh, 100);

  function update(v) {
    V = v; G = v.g;
    if (!G) return {};
    me = v.me.seat;
    F.update(v);
    if (pend && (G.price !== pend.price || G.leader === me)) pend = null;
    F.cards(v, {
      info: s => `<span class="le-score">💰${G.cash[s] < 0 ? '−' : ''}${Math.abs(G.cash[s]).toLocaleString('pt-BR')}${G.won[s] ? ` 📦${G.won[s]}` : ''}${G.peekers.includes(s) && G.phase !== 'open' ? ' 🔍' : ''}</span>`,
      active: G.phase === 'bid' ? G.leader : G.phase === 'open' && G.sold ? G.sold.by : -1,
    });
    F.runFx(G.fx, e => {
      if (e.k === 'lot') { F.big(e.last ? 'Último lote!' : `Lote ${e.n + 1}`, V.g.box?.name || '', 1700, 'small'); sfx('whoosh', 0, 0.6); sfx('clack', 0.55, 0.5); }
      else if (e.k === 'open') { F.big('Valendo!', `Lance inicial ${money(e.base)}`, 1300, 'small'); sfx('ding', 0, 0.6); S?.gavel(false); }
      else if (e.k === 'bid') {
        sfx('coins', 0, e.s === me ? 0.55 : 0.3); S?.hop();
        if (e.s !== me) F.setExpr(e.s, 'smug', 900);
        const card = F.anchor(e.s); if (card) pop(card, `${money(e.to)}`, e.s);
      } else if (e.k === 'going') { F.big(e.n === 1 ? 'Dou-lhe uma!' : 'Dou-lhe duas!', '', 1100, 'small'); sfx('knock', 0, 0.8); S?.gavel(false); }
      else if (e.k === 'sold') { F.big('VENDIDO!', `pra ${V.seats[e.s]?.name || '?'} por ${money(e.price)}`, 1900, 'boom'); sfx('slap', 0.2, 1); sfx('clack', 0.22, 0.8); S?.gavel(true); }
      else if (e.k === 'nosale') { F.big('Encalhou!', 'Ninguém deu lance', 1600, 'small'); sfx('wah', 0, 0.5); }
      else if (e.k === 'lupa') {
        if (e.s === me) sfx('ding', 0, 0.5);
        else { F.setExpr(e.s, 'smug', 1200); const a = F.anchor(e.s); if (a) pop(a, '🔍 espiou', e.s); sfx('flick', 0, 0.3); }
      } else if (e.k === 'result') {
        if (e.s < 0) { F.big(money(e.value), 'era o que tinha dentro', 1700, 'small'); return; }
        const nm = V.seats[e.s]?.name || '?', mine = e.s === me;
        if (e.diff >= 0) { F.big(`+${money(e.diff)}`, mine ? 'Você lucrou!' : `${nm} lucrou`, 1800, 'small'); sfx(e.diff >= 400 ? 'fanfare' : 'coins', 0, 0.6); S?.burst(true); }
        else { F.big(money(e.diff), mine ? 'Você levou prejuízo…' : `${nm} levou prejuízo`, 1800, 'small'); sfx('wah', 0, 0.5); S?.burst(false); }
        F.setExpr(e.s, e.diff >= 0 ? 'smug' : 'sad', 1800);
      }
    });
    refresh();
    if (v.status === 'ended') {
      const order = G.ranking || [];
      const H = G.history.filter(h => h.by >= 0);
      const best = H.reduce((b, h) => (!b || h.value - h.price > b.value - b.price ? h : b), null);
      const text = best ? `Melhor negócio: ${v.seats[best.by]?.name || '?'} pagou ${money(best.price)} e achou ${money(best.value)} (${best.best.icon} ${best.best.name}).` : 'Ninguém arrematou nada!';
      F.over(v, {
        title: G.draw ? 'Empate no leilão!' : G.winner === me ? 'Você saiu mais rico!' : `${v.seats[G.winner]?.name || '?'} saiu mais rico!`,
        text, win: G.winner === me,
        rows: order.map(s => ({ s, text: `${money(G.cash[s])} · ${G.won[s]} lote${G.won[s] === 1 ? '' : 's'} · ${G.profit[s] >= 0 ? '+' : ''}${money(G.profit[s])}` })),
      });
    } else F.over(v, {});
    return { myTurn: me >= 0 && !!G.can.bid };
  }

  // valorzinho que sobe do cartão de quem deu lance
  function pop(at, text, s) {
    const r = F.stage.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'le-pop'; el.textContent = text;
    el.style.left = Math.max(40, Math.min(r.width - 40, at.x - r.left)) + 'px';
    el.style.top = Math.max(8, at.y - r.top + 26) + 'px';
    el.style.setProperty('--sc', SEAT_COLORS[s % SEAT_COLORS.length]);
    F.stage.append(el);
    setTimeout(() => el.remove(), 1300);
  }

  return {
    update,
    destroy() { dead = true; clearInterval(iv); removeEventListener('keydown', onKey); S?.destroy(); F.destroy(); },
  };
}
