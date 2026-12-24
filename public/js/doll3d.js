// Boneco 3D de corpo inteiro do Diamond Night (provador do editor e, no futuro, dentro dos jogos 3D).
// Estilo bonequinho de vinil: cabeça grande, corpo arredondado, rosto próprio (olhos pretos brilhantes).
// Do personagem 2D vêm pele, cabelo, chapéu, óculos e acessórios; as roupas são do provador (look.fit).
// buildDoll(THREE, look) → THREE.Group com os pés em y=0, olhando para +z, com ~4,1 de altura.
let T = null;

import { PARTS, fitOf } from '../lib/cast.js';
export const FIT = PARTS.fit;
export { fitOf };


const col = h => new T.Color(h || '#888888').convertSRGBToLinear();
const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: col(c), roughness: 0.55, metalness: 0, ...o });
const lum = c => { const v = [1, 3, 5].map(i => parseInt((c || '#888888').slice(i, i + 2), 16)); return (v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11) / 255; };
const mixHex = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const shade = (c, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * (1 - t)).toString(16).padStart(2, '0')).join('');

const HS = [1, 1.07, 0.95];
function headGeo(r = 1, phiStart = 0, phiLen = Math.PI * 2) {
  const g = new T.SphereGeometry(r, 64, 48, phiStart, phiLen);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r;
    if (y < 0) { const k = Math.pow(-y, 1.6); x *= 1 - 0.14 * k; z *= 1 - 0.05 * k; }
    p.setXYZ(i, x * r * HS[0], y * r * HS[1], z * r * HS[2]);
  }
  g.computeVertexNormals();
  return g;
}
const mesh = (geo, m, pos, rot, scl) => {
  const o = new T.Mesh(geo, m);
  if (pos) o.position.set(...pos);
  if (rot) o.rotation.set(...rot);
  if (scl) o.scale.set(...scl);
  return o;
};
const sph = (r, seg = 24) => new T.SphereGeometry(r, seg, Math.round(seg * 0.75));
// calota de esfera (cabelo, chapéu): cobre o topo até "th" e inclina pra trás pra mostrar a testa
const cap = (r, th, tilt, m) => mesh(new T.SphereGeometry(r, 48, 24, 0, Math.PI * 2, 0, th), m, null, [tilt, 0, 0]);
// casca ao redor da cabeça com abertura no rosto (cabelo chanel, comprido)
const shell = (r, th, gap, m) => mesh(new T.SphereGeometry(r, 48, 32, Math.PI / 2 + gap, Math.PI * 2 - 2 * gap, 0, th), m);
// pontos espalhados numa esfera (cachos, black power)
function fib(n) { const out = []; const g = Math.PI * (3 - Math.sqrt(5)); for (let i = 0; i < n; i++) { const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y); out.push([Math.cos(g * i) * r, y, Math.sin(g * i) * r]); } return out; }
const cone = (r, h, m, at, n) => {
  const o = mesh(new T.ConeGeometry(r, h, 16), m);
  const v = new T.Vector3(...n).normalize();
  o.position.set(...at).addScaledVector(v, h * 0.35);
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v);
  return o;
};

// bastão entre dois pontos (hastes dos óculos)
function rod(a, b, r, m) {
  const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A);
  const o = mesh(new T.CylinderGeometry(r, r, d.length(), 8), m);
  o.position.copy(A).add(B).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  return o;
}
// textura de fios: listras finas claras/escuras que viram brilho e relevo no cabelo
let STRANDS = null;
function strands() {
  if (STRANDS) return STRANDS;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 256, 256);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 520; i++) {
    const x = rnd() * 256, w = 0.6 + rnd() * 1.6, v = 150 + rnd() * 105 | 0;
    g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = w;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (rnd() - 0.5) * 18, 90, x + (rnd() - 0.5) * 18, 170, x + (rnd() - 0.5) * 10, 256); g.stroke();
  }
  STRANDS = new T.CanvasTexture(c); STRANDS.wrapS = STRANDS.wrapT = T.RepeatWrapping; STRANDS.repeat.set(3, 1);
  return STRANDS;
}
const hairMat = (c, o = {}) => mat(c, { roughness: 0.45, map: strands(), bumpMap: strands(), bumpScale: 0.025, ...o });
function hair(L, skull) {
  const hm = hairMat(L.hc);
  const bangs = (n, y, spread, r) => { for (let i = 0; i < n; i++) { const a = -spread + (i / (n - 1)) * spread * 2; skull.add(mesh(sph(r, 20), hm, [Math.sin(a) * 0.93, y - Math.abs(a) * 0.12, Math.cos(a) * 0.93 - 0.05], [0, a, 0], [1, 0.72, 0.55])); } };
  const swoop = () => { for (const sx of [-1, 1]) skull.add(mesh(sph(0.5, 28), hm, [sx * 0.4, 0.74, 0.52], [0.3, 0, sx * -0.55], [0.95, 0.36, 0.5])); };
  const add = o => skull.add(o);
  const cones = (n, r, h, spread, seed = 1) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + seed, b = 0.25 + ((i * 7) % 5) / 5 * spread;
      const v = [Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b) - 0.25];
      const l = Math.hypot(...v), n3 = v.map(x => x / l);
      add(cone(r, h * (0.8 + ((i * 3) % 4) / 10), hm, n3.map(x => x * 0.98), n3));
    }
  };
  switch (L.hair) {
    case 'bald':
      add(mesh(sph(1), hm, [-0.9, 0.12, -0.25], null, [0.14, 0.26, 0.45])); add(mesh(sph(1), hm, [0.9, 0.12, -0.25], null, [0.14, 0.26, 0.45])); break;
    case 'buzz': add(cap(1.025, 0.47 * Math.PI, -0.32, mat(mixHex(L.hc, L.skin, 0.25), { roughness: 0.95 }))); break;
    case 'slick':
      add(cap(1.07, 0.48 * Math.PI, -0.28, hm)); add(mesh(sph(1, 32), hm, [-0.25, 0.72, 0.38], [0, 0, 0.5], [0.62, 0.32, 0.5])); break;
    case 'messy': add(cap(1.06, 0.48 * Math.PI, -0.3, hm)); cones(16, 0.2, 0.5, 0.9, 0.4); break;
    case 'spiky': add(cap(1.05, 0.48 * Math.PI, -0.3, hm)); cones(12, 0.2, 0.72, 0.75, 0); break;
    case 'mohawk':
      add(cap(1.02, 0.47 * Math.PI, -0.32, mat(mixHex(L.hc, L.skin, 0.55), { roughness: 0.95 })));
      for (let i = 0; i < 7; i++) { const a = -0.55 + i * 0.32, n = [0, Math.cos(a), Math.sin(a)]; add(cone(0.2, 0.75 - Math.abs(i - 2) * 0.05, hm, n.map(x => x * 0.98), n)); }
      break;
    case 'bob':
      add(cap(1.09, 0.5 * Math.PI, -0.18, hm)); add(shell(1.1, 0.7 * Math.PI, 0.95, hairMat(L.hc, { side: T.DoubleSide }))); bangs(7, 0.66, 0.85, 0.26); break;
    case 'long': {
      add(cap(1.08, 0.5 * Math.PI, -0.24, hm)); swoop(); add(shell(1.1, 0.66 * Math.PI, 1.0, hairMat(L.hc, { side: T.DoubleSide })));
      add(mesh(new T.CylinderGeometry(1.08, 1.2, 1.9, 40, 1, true, 1.2, Math.PI * 2 - 2.4), hairMat(L.hc, { side: T.DoubleSide }), [0, -0.9, -0.05]));
      break;
    }
    case 'pony': {
      add(cap(1.07, 0.5 * Math.PI, -0.24, hm)); swoop();
      const pts = [[0, 0.55, -1.0, 0.3], [0, 0.35, -1.25, 0.3], [0, 0.05, -1.35, 0.28], [0, -0.25, -1.35, 0.25], [0, -0.55, -1.28, 0.21], [0, -0.82, -1.18, 0.16]];
      for (const [x, y, z, r] of pts) add(mesh(sph(r), hm, [x, y, z]));
      add(mesh(new T.TorusGeometry(0.24, 0.07, 10, 24), mat('#ff5fa2'), [0, 0.5, -0.98], [1.2, 0, 0]));
      break;
    }
    case 'braids': {
      add(cap(1.07, 0.5 * Math.PI, -0.2, hm)); swoop();
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 7; i++) add(mesh(sph(0.19), hm, [sx * (0.98 + i * 0.015), -0.1 - i * 0.24, 0.02], null, [1, 0.9, 1]));
        add(mesh(new T.CylinderGeometry(0.1, 0.1, 0.12, 12), mat('#ffd60a'), [sx * 1.08, -1.82, 0.02]));
      }
      break;
    }
    case 'curly':
      add(cap(1.04, 0.5 * Math.PI, -0.25, hm));
      for (const [x, y, z] of fib(140)) if (y > 0.05 - z * 0.25 && !(z > 0.55 && y < 0.62)) add(mesh(sph(0.21, 12), hm, [x * 1.07, y * 1.07, z * 1.07]));
      break;
    case 'afro':
      add(cap(1.05, 0.52 * Math.PI, -0.25, hm));
      for (const [x, y, z] of fib(120)) if (y > -0.35 && !(z > 0.3 && y < 0.62)) add(mesh(sph(0.42, 14), hm, [x * 1.22, y * 1.22 + 0.12, z * 1.22 - 0.12]));
      break;
    case 'puff': add(cap(1.06, 0.5 * Math.PI, -0.28, hm)); add(mesh(sph(0.6, 32), hm, [0, 1.28, -0.2])); break;
    case 'bun':
      add(cap(1.05, 0.5 * Math.PI, -0.25, hm)); add(mesh(sph(0.4, 28), hm, [0, 1.02, -0.52]));
      add(mesh(new T.TorusGeometry(0.3, 0.06, 10, 24), mat(shade(L.hc, 0.25)), [0, 0.85, -0.42], [1.0, 0, 0]));
      break;
    case 'cap': add(cap(1.03, 0.52 * Math.PI, -0.15, hm)); break;
    default: break;
  }
}
function lathe(pts, m, pos, rot) { return mesh(new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), 48), m, pos, rot); }
function hat(L, skullIn) {
  let skull = skullIn;
  const lift = { afro: 0.38, puff: 0.5, curly: 0.08, bun: 0.12, mohawk: 0.2, spiky: 0.15 }[L.hair] || 0;
  const g0 = new T.Group(); g0.position.y = (L.hat ? lift : 0); skull.add(g0); skull = g0;
  const kind = L.hat || (L.hair === 'cap' ? 'cap' : ''), c = L.hatc || (L.hair === 'cap' ? L.cap : '') || '#e63946';
  const m = mat(c, { roughness: 0.6 }), add = o => skull.add(o);
  switch (kind) {
    case 'cap':
      add(cap(1.12, 0.5 * Math.PI, -0.1, m));
      add(mesh(new T.CylinderGeometry(0.95, 0.95, 0.07, 32, 1, false, -Math.PI / 2, Math.PI), mat(shade(c, 0.15)), [0, 0.3, 0.72], [0.22, 0, 0], [1, 1, 1.05]));
      add(mesh(sph(0.09), mat(shade(c, 0.2)), [0, 1.11, -0.11]));
      break;
    case 'beanie':
      add(cap(1.13, 0.55 * Math.PI, -0.18, m));
      add(mesh(new T.TorusGeometry(1.06, 0.17, 14, 48), mat(shade(c, 0.12), { roughness: 0.85 }), [0, 0.3, -0.06], [Math.PI / 2 - 0.18, 0, 0]));
      add(mesh(sph(0.3), mat('#fffdf5', { roughness: 0.95 }), [0, 1.18, -0.22]));
      break;
    case 'cowboy':
      add(lathe([[0.01, 0.95], [0.6, 0.95], [0.78, 0.82], [0.88, 0.2], [0.95, 0.06], [1.6, 0.02], [1.9, 0.16], [1.98, 0.3]], mat(c, { roughness: 0.75, side: T.DoubleSide }), [0, 0.62, -0.05], [-0.12, 0, 0]));
      add(mesh(new T.CylinderGeometry(0.9, 0.93, 0.16, 40, 1, true), mat('#2a1a10', { side: T.DoubleSide }), [0, 0.86, -0.07], [-0.12, 0, 0]));
      break;
    case 'straw':
      add(lathe([[0.01, 0.75], [0.6, 0.74], [0.8, 0.6], [0.9, 0.08], [1.8, 0.0], [1.92, -0.06]], mat('#ecc66a', { roughness: 0.85, side: T.DoubleSide }), [0, 0.65, -0.05], [-0.1, 0, 0]));
      add(mesh(new T.CylinderGeometry(0.88, 0.9, 0.18, 40, 1, true), mat(c, { side: T.DoubleSide }), [0, 0.86, -0.07], [-0.1, 0, 0]));
      break;
    case 'crown': {
      const gold = mat('#ffcf3a', { metalness: 0.85, roughness: 0.28 });
      add(mesh(new T.CylinderGeometry(0.72, 0.66, 0.3, 32, 1, true), mat('#ffcf3a', { metalness: 0.85, roughness: 0.28, side: T.DoubleSide }), [0, 1.02, -0.08]));
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(mesh(new T.ConeGeometry(0.13, 0.34, 12), gold, [Math.sin(a) * 0.68, 1.33, Math.cos(a) * 0.68 - 0.08])); }
      add(mesh(sph(0.1), mat(c, { roughness: 0.15 }), [0, 1.02, 0.66]));
      break;
    }
    case 'party':
      add(mesh(new T.ConeGeometry(0.48, 1.25, 32), m, [0.2, 1.48, -0.05], [0, 0, -0.22]));
      add(mesh(sph(0.16), mat('#ffd60a'), [0.34, 2.1, -0.05]));
      break;
    case 'chef': {
      const w = mat('#fffdf5', { roughness: 0.9 });
      add(mesh(new T.CylinderGeometry(0.82, 0.8, 0.62, 32), w, [0, 1.12, -0.1]));
      for (const [x, z] of [[0, 0], [-0.45, 0.05], [0.45, 0.05], [0, -0.45], [-0.3, 0.38], [0.3, 0.38]]) add(mesh(sph(0.5), w, [x, 1.55, z - 0.1]));
      break;
    }
    case 'halo': add(mesh(new T.TorusGeometry(0.72, 0.07, 14, 48), mat('#ffd60a', { emissive: col('#ffb700'), emissiveIntensity: 0.6, metalness: 0.4, roughness: 0.3 }), [0, 1.55, -0.1], [Math.PI / 2 - 0.15, 0, 0])); break;
    case 'horns':
      for (const sx of [-1, 1]) add(cone(0.16, 0.5, m, [sx * 0.46, 0.86, 0.2], [sx * 0.45, 1, 0.1]));
      break;
    default: break;
  }
}
function accessories(L, e, head) {
  const add = o => head.add(o);
  const ink = mat('#1c1a2a', { roughness: 0.35 });
  const ez = 0.97;
  if (L.glasses) {
    for (const sx of [-1, 1]) {
      add(mesh(new T.TorusGeometry(0.3, 0.035, 10, 40), ink, [sx * 0.41, 0.01, ez]));
      add(mesh(new T.CircleGeometry(0.29, 32), new T.MeshStandardMaterial({ color: 0xd9f2ff, transparent: true, opacity: 0.18, roughness: 0.05 }), [sx * 0.41, 0.01, ez - 0.01]));
      add(rod([sx * 0.7, 0.05, 0.86], [sx * 1.0, 0.05, 0.05], 0.028, ink));
    }
    add(mesh(new T.TorusGeometry(0.1, 0.03, 8, 16, Math.PI), ink, [0, 0.04, ez + 0.02]));
  }
  if (L.shades && e !== 'hit' && e !== 'love') {
    const g = mat('#14131d', { roughness: 0.12, metalness: 0.3 });
    for (const sx of [-1, 1]) add(mesh(new T.CylinderGeometry(0.31, 0.31, 0.06, 32), g, [sx * 0.4, 0.0, ez + 0.01], [Math.PI / 2, 0, 0], [1.15, 1, 0.85]));
    add(mesh(new T.BoxGeometry(0.22, 0.05, 0.05), g, [0, 0.08, ez + 0.03]));
  }
  if (L.patch) {
    add(mesh(new T.CylinderGeometry(0.28, 0.28, 0.05, 28), ink, [-0.41, 0.0, ez - 0.02], [Math.PI / 2, 0, 0], [1, 1, 0.92]));
    add(mesh(new T.TorusGeometry(1.0, 0.03, 8, 64), ink, [0, 0.08, -0.02], [Math.PI / 2 + 0.12, 0, 0.42], [1.03, 0.98, 1]));
  }
  if (L.monocle) add(mesh(new T.TorusGeometry(0.31, 0.04, 10, 40), mat('#d4a017', { metalness: 0.8, roughness: 0.3 }), [0.41, 0.01, ez + 0.01]));
  if (L.earrings) for (const sx of [-1, 1]) add(mesh(sph(0.075), mat('#ffd60a', { metalness: 0.8, roughness: 0.25 }), [sx * 1.0, -0.33, 0.02]));
}
function skullExtras(L, skull) {
  if (L.band) skull.add(mesh(new T.TorusGeometry(1.0, 0.075, 10, 64), mat(L.band), [0, 0.42, -0.08], [Math.PI / 2 - 0.42, 0, 0]));
  if (L.phones) {
    skull.add(mesh(new T.TorusGeometry(1.1, 0.06, 10, 40, Math.PI), mat('#2b2d42'), [0, 0, -0.05]));
    for (const sx of [-1, 1]) skull.add(mesh(new T.CylinderGeometry(0.27, 0.27, 0.2, 24), mat('#ff5fa2'), [sx * 1.05, -0.02, -0.05], [0, 0, Math.PI / 2]));
  }
}

const v3 = (x, y, z) => new T.Vector3(x, y, z);
// perfil de revolução suave (tronco, quadril, saia, jaqueta)
function body3(prof, m, phiStart = 0, phiLen = Math.PI * 2, sz = 0.78) {
  const g = new T.LatheGeometry(prof.map(([r, y]) => new T.Vector2(r, y)), 48, phiStart, phiLen);
  const o = new T.Mesh(g, m); o.scale.z = sz; return o;
}
const smooth = (pts, n = 4) => {
  const c = new T.SplineCurve(pts.map(([r, y]) => new T.Vector2(r, y)));
  return c.getPoints(pts.length * n).map(p => [Math.max(0.001, p.x), p.y]);
};
// membro liso: tubo curvo passando pelos pontos (ombro→cotovelo→pulso), com pontas redondas
function limb(group, pts, r, m, capA = true, capB = true) {
  const curve = new T.CatmullRomCurve3(pts.map(p => v3(...p)));
  group.add(new T.Mesh(new T.TubeGeometry(curve, 20, r, 18, false), m));
  if (capA) group.add(mesh(sph(r, 18), m, pts[0]));
  if (capB) group.add(mesh(sph(r, 18), m, pts[pts.length - 1]));
}
const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
let TORSO = null, HIPS = null; // perfis do tronco e quadril (montados quando o Three.js já carregou)
const SH = [0.5, 2.36], EL = [0.64, 1.92], WR = [0.7, 1.5];
const WAIST = 1.55, HIP = 0.2, KNEE = 0.78, ANK = 0.2;

function face(L, head) {
  const add = o => (head.add(o), o);
  const black = mat('#15101c', { roughness: 0.12, metalness: 0.1 });
  const F = { eyes: [], shines: [], brows: [] }; // peças do rosto que as animações mexem
  for (const sx of [-1, 1]) {
    F.eyes.push(add(mesh(sph(1, 24), black, [sx * 0.36, 0.02, 0.86], [0, sx * 0.35, 0], [0.13, 0.18, 0.07])));
    F.shines.push(add(mesh(sph(0.045, 10), mat('#ffffff', { roughness: 0.1, emissive: col('#ffffff'), emissiveIntensity: 0.4 }), [sx * 0.36 + 0.04, 0.09, 0.93])));
    add(mesh(new T.CircleGeometry(0.13, 24), new T.MeshStandardMaterial({ color: col('#ff6b81'), transparent: true, opacity: 0.38, roughness: 0.9, depthWrite: false }), [sx * 0.55, -0.22, 0.8], [0, sx * 0.6, 0], [1.2, 0.75, 1]));
  }
  const bc = lum(L.hc) > 0.7 ? shade(L.hc, 0.45) : L.hc;
  for (const sx of [-1, 1]) F.brows.push(add(rod([sx * 0.24, 0.3, 0.93], [sx * 0.46, 0.27, 0.86], 0.035, mat(bc, { roughness: 0.7 }))));
  const lip = mat(L.lipstick ? '#d0153a' : '#3a1e1e', { roughness: 0.4 });
  F.mouth = add(mesh(new T.TorusGeometry(0.15, 0.03, 8, 24, Math.PI), lip, [0, -0.3, 0.9], [0.25, 0, Math.PI]));
  // boca de susto ("O"), escondida até alguma animação pedir
  F.mouthO = add(mesh(sph(1, 20), mat('#3a1e1e', { roughness: 0.4 }), [0, -0.33, 0.9], [0.2, 0, 0], [0.09, 0.12, 0.05]));
  F.mouthO.visible = false;
  add(mesh(sph(L.nose ? 0.16 : 0.09, 20), L.nose ? mat('#e63946', { roughness: 0.25 }) : mat(L.skin), [0, -0.12, L.nose ? 0.97 : 0.95]));
  const fh = lum(L.hc) > 0.75 ? '#cfc8bf' : L.hc;
  if (L.stache) for (const sx of [-1, 1]) add(mesh(sph(1, 16), hairMat(fh), [sx * 0.12, -0.2, 0.95], [0, 0, sx * -0.35], [0.14, 0.055, 0.06]));
  if (L.beard) {
    add(mesh(new T.SphereGeometry(1.02, 40, 20, Math.PI / 2 + 0.5, Math.PI * 2 - 1.0, Math.PI * 0.58, Math.PI * 0.36), hairMat(fh, { side: T.DoubleSide }), [0, -0.02, 0], null, [1, 1.07, 0.95]));
    add(mesh(sph(1, 24), hairMat(fh), [0, -0.66, 0.6], null, [0.42, 0.26, 0.3]));
  }
  if (L.goatee) add(mesh(sph(0.13, 16), hairMat(fh), [0, -0.5, 0.86], null, [1, 1.2, 0.7]));
  if (L.freckles) for (const [x, y] of [[-0.48, -0.08], [-0.55, -0.14], [-0.44, -0.16], [0.48, -0.08], [0.55, -0.14], [0.44, -0.16]]) add(mesh(sph(0.018, 6), mat('#9c4f2a'), [x, y, Math.sqrt(1 - x * x - y * y) * 0.95 + 0.01]));
  return F;
}

function outfit(L, F, g) {
  const skin = mat(L.skin, { roughness: 0.5 });
  const top = mat(F.topc, { roughness: 0.75 }), bot = mat(F.bottomc, { roughness: 0.8 });
  const jac = F.jacket ? mat(F.jacketc, { roughness: F.jacket === 'blazer' ? 0.55 : 0.7 }) : null;
  // pescoço e tronco
  g.add(mesh(new T.CylinderGeometry(0.15, 0.17, 0.3, 16), skin, [0, 2.62, 0]));
  g.add(body3(TORSO, top));
  if (F.top === 'tank') g.add(body3(smooth([[0.3, 2.56], [0.4, 2.48], [0.47, 2.36]]), skin)); // ombros de fora
  if (F.top === 'hoodie') {
    g.add(mesh(new T.TorusGeometry(0.33, 0.12, 12, 32), top, [0, 2.58, -0.08], [Math.PI / 2 + 0.25, 0, 0], [1, 0.8, 1]));
    for (const sx of [-1, 1]) g.add(rod([sx * 0.1, 2.5, 0.36], [sx * 0.12, 2.15, 0.4], 0.018, mat('#f8f9fa')));
    g.add(mesh(new T.BoxGeometry(0.5, 0.22, 0.04), mat(shade(F.topc, 0.12), { roughness: 0.8 }), [0, 1.78, 0.36]));
  }
  if (F.top === 'shirt') {
    for (const sx of [-1, 1]) g.add(mesh(new T.ConeGeometry(0.09, 0.2, 3), top, [sx * 0.1, 2.56, 0.17], [-0.9, 0, sx * 0.5], [1, 1, 0.4]));
    for (let i = 0; i < 4; i++) g.add(mesh(sph(0.025, 8), mat('#f8f9fa'), [0, 2.4 - i * 0.22, 0.395 - (i > 1 ? 0.01 : 0)]));
  }
  if (L.tie) {
    const tm = mat(L.tie, { roughness: 0.5 });
    g.add(mesh(new T.BoxGeometry(0.09, 0.08, 0.05), tm, [0, 2.5, 0.27], [-0.5, 0, 0]));
    g.add(mesh(new T.ConeGeometry(0.075, 0.55, 4), tm, [0, 2.17, 0.39], [Math.PI - 0.12, Math.PI / 4, 0], [1, 1, 0.3]));
  }
  if (L.chain) g.add(mesh(new T.TorusGeometry(0.24, 0.02, 8, 32), mat('#ffd60a', { metalness: 0.85, roughness: 0.25 }), [0, 2.47, 0.12], [Math.PI / 2 - 0.7, 0, 0]));
  if (L.pearls) for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + (i / 11) * Math.PI; g.add(mesh(sph(0.035, 10), mat('#fffaf0', { roughness: 0.2 }), [Math.sin(a) * 0.22, 2.52 - Math.cos(a) * 0.06, Math.cos(a) * 0.2 + 0.08])); }
  if (L.scarf) {
    const sm = mat(L.scarf, { roughness: 0.9 });
    g.add(mesh(new T.TorusGeometry(0.22, 0.09, 12, 28), sm, [0, 2.58, 0], [Math.PI / 2 - 0.2, 0, 0]));
    g.add(mesh(new T.BoxGeometry(0.16, 0.45, 0.06), sm, [0.13, 2.3, 0.33], [-0.2, 0, 0.1]));
  }
  // braços: manga conforme a peça de cima (a jaqueta cobre o braço todo).
  // Cada braço fica num grupo com o pivô no ombro, para poder acenar e comemorar.
  const arms = {};
  for (const sx of [-1, 1]) {
    const ag = new T.Group(); ag.position.set(sx * SH[0], SH[1], 0); g.add(ag); arms[sx < 0 ? 'left' : 'right'] = ag;
    const o = [sx * SH[0], SH[1], 0], loc = p => p.map((v, i) => v - o[i]);
    const S = [0, 0, 0], E = loc([sx * EL[0], EL[1], 0.02]), W = loc([sx * WR[0], WR[1], 0.1]);
    const sleeveLong = jac || F.top === 'shirt' || F.top === 'hoodie';
    const sm = jac || top;
    if (F.top === 'tank' && !jac) limb(ag, [S, E, W], 0.125, skin);
    else if (sleeveLong) limb(ag, [S, E, W], 0.14, sm);
    else {
      const mid = lerp3(S, E, 0.6);
      limb(ag, [S, lerp3(S, E, 0.3), mid], 0.155, sm, true, false);
      ag.add(mesh(new T.CylinderGeometry(0.158, 0.158, 0.05, 18), mat(shade(F.topc, 0.12), { roughness: 0.8 }), mid, [0, 0, sx * 0.29]));
      limb(ag, [mid, E, W], 0.12, skin, false, true);
    }
    if (sleeveLong) ag.add(mesh(new T.CylinderGeometry(0.145, 0.145, 0.07, 16), mat(shade(jac ? F.jacketc : F.topc, 0.15), { roughness: 0.8 }), W, [0, 0, sx * 0.14]));
    ag.add(mesh(sph(0.13, 20), skin, loc([sx * (WR[0] + 0.03), WR[1] - 0.13, 0.12]), null, [0.85, 1.05, 0.8]));
  }
  // jaqueta: casca aberta na frente por cima do tronco, com gola
  if (jac) {
    const prof = TORSO.map(([r, y]) => [r + 0.045, y]).filter(([, y]) => y < 2.6).concat([[0.47, 1.45]]);
    const shell = body3(prof, jac, 0.32, Math.PI * 2 - 0.64);
    shell.material.side = T.DoubleSide; g.add(shell);
    for (const sx of [-1, 1]) g.add(mesh(new T.BoxGeometry(0.1, 0.42, 0.03), mat(shade(F.jacketc, 0.18), { roughness: 0.6 }), [sx * 0.16, 2.3, 0.36], [-0.25, sx * 0.35, sx * -0.3]));
    if (F.jacket === 'blazer') for (let i = 0; i < 2; i++) g.add(mesh(sph(0.03, 8), mat('#d4a017', { metalness: 0.8, roughness: 0.3 }), [0.2, 1.95 - i * 0.2, 0.34]));
  }
  // quadril, pernas e peça de baixo
  g.add(body3(HIPS, F.bottom === 'skirt' ? top : bot));
  g.add(mesh(new T.TorusGeometry(0.42, 0.035, 8, 40), mat(shade(F.bottom === 'skirt' ? F.bottomc : F.bottomc, 0.3), { roughness: 0.6 }), [0, 1.58, 0], [Math.PI / 2, 0, 0], [1, 0.78, 1]));
  for (const sx of [-1, 1]) {
    const H = [sx * HIP, 1.3, 0], K = [sx * (HIP + 0.01), KNEE, 0.03], A = [sx * (HIP + 0.02), ANK + 0.08, 0];
    if (F.bottom === 'pants') { limb(g, [H, K, A], 0.165, bot); g.add(mesh(new T.CylinderGeometry(0.168, 0.172, 0.07, 18), mat(shade(F.bottomc, 0.15)), A)); }
    else if (F.bottom === 'shorts') { const Ku = [K[0], K[1] + 0.12, K[2]]; limb(g, [H, lerp3(H, Ku, 0.5), Ku], 0.18, bot, true, false); limb(g, [[K[0], K[1] + 0.14, K[2]], K, A], 0.125, skin, false, true); }
    else limb(g, [H, K, A], 0.125, skin);
  }
  if (F.bottom === 'skirt') g.add(body3(smooth([[0.4, 1.6], [0.46, 1.4], [0.58, 1.12], [0.66, 0.95]]), mat(F.bottomc, { roughness: 0.75, side: T.DoubleSide })));
  // sapatos
  for (const sx of [-1, 1]) {
    const x = sx * (HIP + 0.02), c = F.shoesc;
    if (F.shoes === 'sneakers') {
      g.add(mesh(sph(1, 24), mat(c, { roughness: 0.6 }), [x, 0.13, 0.07], null, [0.17, 0.13, 0.3]));
      g.add(mesh(new T.CylinderGeometry(1, 1, 1, 24), mat('#ffffff', { roughness: 0.7 }), [x, 0.04, 0.07], null, [0.175, 0.07, 0.31]));
      g.add(mesh(new T.BoxGeometry(0.16, 0.02, 0.14), mat(shade(c, 0.35)), [x, 0.22, 0.17], [-0.4, 0, 0]));
    } else if (F.shoes === 'shoes') {
      g.add(mesh(sph(1, 24), mat(c, { roughness: 0.18, metalness: 0.15 }), [x, 0.1, 0.06], null, [0.15, 0.1, 0.28]));
      g.add(mesh(new T.CylinderGeometry(1, 1, 1, 24), mat('#1a1414', { roughness: 0.5 }), [x, 0.025, 0.06], null, [0.15, 0.05, 0.28]));
    } else {
      g.add(mesh(new T.CylinderGeometry(0.175, 0.17, 0.5, 20), mat(c, { roughness: 0.5 }), [x, 0.33, 0]));
      g.add(mesh(sph(1, 24), mat(c, { roughness: 0.5 }), [x, 0.11, 0.06], null, [0.17, 0.12, 0.29]));
      g.add(mesh(new T.CylinderGeometry(1, 1, 1, 24), mat('#2a1a10', { roughness: 0.7 }), [x, 0.03, 0.06], null, [0.175, 0.06, 0.3]));
    }
  }
  return arms;
}

export function buildDoll(THREE, look = {}) {
  T = THREE;
  if (!TORSO) {
    TORSO = smooth([[0.16, 2.62], [0.3, 2.56], [0.44, 2.44], [0.5, 2.25], [0.48, 1.95], [0.43, 1.7], [0.42, 1.55]]);
    HIPS = smooth([[0.42, 1.62], [0.43, 1.45], [0.42, 1.28], [0.3, 1.18], [0.02, 1.15]]);
  }
  const L = { skin: '#e8b48c', hc: '#3d2817', shirt: '#4361ee', ...look };
  const F = fitOf(L);
  const root = new T.Group();
  const shadow = new T.Mesh(new T.CircleGeometry(0.75, 40), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.005; shadow.scale.set(1, 0.6, 1); root.add(shadow);
  const arms = outfit(L, F, root);
  const head = new T.Group(); head.position.set(0, 3.22, 0.02); head.scale.setScalar(0.64); root.add(head);
  const skinM = mat(L.skin, { roughness: 0.5 });
  head.add(new T.Mesh(headGeo(1), skinM));
  for (const sx of [-1, 1]) head.add(mesh(sph(1, 24), skinM, [sx * 0.97, -0.02, -0.02], null, [0.17, 0.26, 0.14]));
  const faceParts = face(L, head);
  const skull = new T.Group(); skull.scale.set(...HS); head.add(skull);
  hair(L, skull); hat(L, skull); skullExtras(L, skull);
  accessories(L, 'none', head);
  // tronco e braços num grupo com pivô na cintura, para inclinar e rebolar (pernas ficam paradas)
  const upper = new T.Group(); upper.position.y = WAIST; root.add(upper);
  const box = new T.Box3(), c = new T.Vector3();
  for (const o of [...root.children]) {
    if (o === shadow || o === upper) continue;
    let y = o.position.y;
    if (o.isMesh) { o.updateMatrix(); o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrix); y = box.getCenter(c).y; }
    if (y > 1.65) { root.remove(o); o.position.y -= WAIST; upper.add(o); }
  }
  // pernas com pivô no quadril (andar, chutar, abrir no pulo do goleiro)
  const legs = {};
  for (const sx of [-1, 1]) { const lg = new T.Group(); lg.position.set(sx * HIP, 1.3, 0); root.add(lg); legs[sx < 0 ? 'legL' : 'legR'] = lg; }
  for (const o of [...root.children]) {
    if (!o.isMesh || o === shadow) continue;
    o.updateMatrix(); o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrix); box.getCenter(c);
    if (c.y < 1.34 && Math.abs(c.x) > 0.08) { const lg = c.x < 0 ? legs.legL : legs.legR; root.remove(o); o.position.sub(lg.position); lg.add(o); }
  }
  root.userData.parts = { head, ...arms, ...legs, upper, shadow, ...faceParts };
  // posição de descanso de cada peça, para as animações voltarem sempre ao mesmo lugar
  root.userData.rest = new Map([head, upper, arms.left, arms.right, legs.legL, legs.legR, faceParts.mouth, ...faceParts.eyes, ...faceParts.shines, ...faceParts.brows]
    .map(o => [o, { p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone() }]));
  return root;
}
// libera a memória de um boneco que saiu de cena
export function disposeDoll(g) { g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
