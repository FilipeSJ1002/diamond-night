// Física da sinuca. A grande reclamação de jogo de sinuca é bola que anda "no trilho", sem efeito de
// verdade; aqui cada bola tem velocidade E giro (3 eixos), e o resto sai das leis da física:
//  - pano: a bola primeiro DESLIZA (atrito de deslize) até casar giro com velocidade e aí ROLA
//    (resistência de rolamento, bem menor). Efeito lateral (giro em pé) vai morrendo devagar.
//  - choque entre bolas quase elástico e COM atrito entre elas: aparece o "throw" (a bola da vez sai
//    uns graus fora da linha do corte) e o efeito passa de uma pra outra. Daí saem sozinhas a regra
//    dos 90° (branca deslizando sai na tangente) e dos 30° (branca rolando), a puxada e o siga.
//  - tabela: a borracha bate acima do centro da bola; o quique perde mais força quanto mais forte a
//    batida, e o atrito com a borracha faz o efeito lateral abrir ou fechar o ângulo de saída.
//  - caçapas com boca, quinas arredondadas e garganta: bola que pega a quina espirra ou "chacoalha".
//  - tacada fora do centro: menos velocidade e mais giro, e a branca desvia um tiquinho pro lado
//    contrário do efeito (squirt), como num taco de verdade.
// Determinística: só soma, subtração, multiplicação, divisão e raiz quadrada (que dão o MESMO
// resultado em qualquer navegador). Por isso o anfitrião calcula a tacada pra aplicar a regra e cada
// celular recalcula a mesma tacada pra animar, quadro a quadro, sem mandar o filme pela rede.

export const R = 0.028575;               // raio da bola (57,15 mm)
const G = 9.81;
const MU_S = 0.2;        // atrito de deslize bola-pano
const MU_R = 0.012;      // resistência de rolamento (pano de bar, um pouco mais lento que o de torneio)
const SPIN_DEC = 10.9;   // rad/s² — quanto o giro em pé (efeito lateral) perde por segundo
const MU_B = 0.05;       // atrito bola-bola (throw)
const E_B = 0.95;        // restituição bola-bola
const MU_C = 0.35;       // atrito bola-borracha (efeito a favor abre o ângulo, contra fecha)
const SIN_C = 0.27;      // a borracha toca a bola 27% do raio acima do centro
const COS_C = Math.sqrt(1 - SIN_C * SIN_C);
const MASS_RATIO = 0.315; // bola / taco (170 g / 540 g)
export const FR = 1 / 240; // um quadro da simulação
const MAX_MOVE = 0.003;    // nenhuma bola anda mais que 3 mm por subpasso
const MAXT = 40;           // segurança: nenhuma tacada dura mais que isso (s)

// ---------- mesas ----------
// Cada mesa tem a área de jogo (L × W, em metros) e o tamanho das bocas (k: 1 = caçapa normal,
// maior = mais larga, menor = mais justa). A bola é sempre a mesma, então mesa grande com caçapa
// justa é bem mais difícil que a mesinha do boteco com caçapa larga.
export const SPECS = {
  bar: { L: 2.24, W: 1.12, k: 1 },       // mesa de bar (2,24 × 1,12 m)
  boteco: { L: 1.98, W: 0.99, k: 1.15 }, // mesinha de boteco, caçapa larga
  clube: { L: 2.54, W: 1.27, k: 0.9 },   // mesa grande de clube, caçapa justa
  neon: { L: 2.24, W: 1.12, k: 1 },      // mesma medida da de bar, outra cara
};
const JC = [0.788, 0.616]; // direção da quina do canto (38° da tabela)
const JS = [0.242, 0.970]; // direção da quina do meio (104°)
const JLC = 0.07, JLS = 0.045;

export function makeTable({ L, W, k = 1 }, key = '') {
  const HL = L / 2, HW = W / 2;
  const CM = 0.0884 * k;  // da quina do canto até a ponta da boca, em cada tabela (boca de ~12,5 cm)
  const SM = 0.0675 * k;  // meia boca da caçapa do meio (13,5 cm)
  const segs = [], pockets = [];
  // tabelas retas entre as caçapas
  for (const sy of [1, -1]) {
    segs.push([-HL + CM, sy * HW, -SM, sy * HW]);
    segs.push([SM, sy * HW, HL - CM, sy * HW]);
  }
  for (const sx of [1, -1]) segs.push([sx * HL, -HW + CM, sx * HL, HW - CM]);
  // caçapas: quinas (segmentos), linha onde a bola cai, ponto de mira e o buraco (pra desenhar)
  const rc = (CM - 0.0072) * Math.SQRT1_2 + 0.007, oc = rc * Math.SQRT1_2 - CM / 2 + 0.0295;
  let id = 0;
  for (const sy of [1, -1]) for (const sx of [-1, 1]) {
    const ax = sx * (HL - CM), ay = sy * HW, bx = sx * HL, by = sy * (HW - CM);
    const a2x = ax + sx * JC[0] * JLC, a2y = ay + sy * JC[1] * JLC;
    const b2x = bx + sx * JC[1] * JLC, b2y = by + sy * JC[0] * JLC;
    segs.push([ax, ay, a2x, a2y], [bx, by, b2x, b2y]);
    // cai quando o centro passa da linha entre os pontos a 60% das quinas
    const f = 0.6;
    const d1x = ax + (a2x - ax) * f, d1y = ay + (a2y - ay) * f, d2x = bx + (b2x - bx) * f, d2y = by + (b2y - by) * f;
    pockets.push({ id: id++, kind: 'c', x: sx * HL, y: sy * HW, drop: [d1x, d1y, d2x, d2y], out: [sx, sy],
      aim: [(ax + bx) / 2 + sx * 0.012, (ay + by) / 2 + sy * 0.012], mouth: [ax, ay, bx, by],
      jaws: [[a2x, a2y], [b2x, b2y]], hole: [sx * (HL + oc), sy * (HW + oc), rc] });
  }
  const rs = 0.058 * k;
  for (const sy of [1, -1]) {
    const ax = -SM, bx = SM, y = sy * HW;
    const a2 = [ax + JS[0] * JLS, y + sy * JS[1] * JLS], b2 = [bx - JS[0] * JLS, y + sy * JS[1] * JLS];
    segs.push([ax, y, a2[0], a2[1]], [bx, y, b2[0], b2[1]]);
    pockets.push({ id: id++, kind: 's', x: 0, y: sy * (HW + 0.03), drop: [-SM, y + sy * 0.014, SM, y + sy * 0.014], out: [0, sy * 2],
      aim: [0, y + sy * 0.01], mouth: [ax, y, bx, y], jaws: [a2, b2], hole: [0, sy * (HW + 0.01 + rs), rs] });
  }
  // segmentos com 1/|e|² já calculado (pra achar o ponto mais perto sem dividir toda hora)
  const SEGS = segs.map(([ax, ay, bx, by]) => [ax, ay, bx, by, 1 / ((bx - ax) * (bx - ax) + (by - ay) * (by - ay))]);
  return { key, L, W, HL, HW, k, CM, SM, segs, SEGS, pockets, HEAD_X: -HL / 2, FOOT: [HL / 2, 0] };
}
const CACHE = {};
export const getTable = key => CACHE[key] || (CACHE[key] = makeTable(SPECS[key] || SPECS.bar, SPECS[key] ? key : 'bar'));
// mesa padrão (a de bar) e os nomes de sempre, pra quem não liga pra mesa
export const TABLE = getTable('bar');
export const { L, W, HL, HW, HEAD_X, FOOT } = TABLE; // HEAD_X: linha de saída; FOOT: marca do triângulo
export const POCKETS = TABLE.pockets;

// ---------- bolas ----------
// estado: n (0 = branca), x, y, vx, vy, wx, wy, wz, on (na mesa), p (caçapa onde caiu)
export const mk = (n, x, y) => ({ n, x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, on: true, p: -1 });
export const clone = bs => bs.map(b => ({ ...b }));
const moving = b => b.vx !== 0 || b.vy !== 0 || b.wx !== 0 || b.wy !== 0;

// Tacada: d = direção (unitária), v = velocidade que a branca sairia batendo no centro (m/s),
// a = efeito lateral (+ = direita), b = alto/baixo (+ = alto), os dois em frações do raio (|a,b| ≤ 0,5).
export function cueHit(ball, { dx, dy, v, a = 0, b = 0 }) {
  let n = Math.sqrt(dx * dx + dy * dy);
  dx /= n; dy /= n;
  const off = a * a + b * b;
  if (off > 0.25) { const k = 0.5 / Math.sqrt(off); a *= k; b *= k; }
  const speed = v * (1 + MASS_RATIO) / (1 + MASS_RATIO + 2.5 * (a * a + b * b));
  const k = 2.5 * speed / R; // 5v/(2R²) × (offset = fração × R)
  // giro: ω = k·[a·ẑ + b·(−dy, dx, 0)]
  ball.wz = k * a;
  ball.wx = -k * b * dy;
  ball.wy = k * b * dx;
  // squirt: a branca escapa um pouquinho pro lado contrário do efeito
  const sq = 0.06 * a, sx = dy, sy = -dx; // lado direito
  let ex = dx - sq * sx, ey = dy - sq * sy;
  n = Math.sqrt(ex * ex + ey * ey);
  ball.vx = speed * ex / n; ball.vy = speed * ey / n;
}

// Movimento de uma bola durante dt: deslize → rolamento → parada, e o giro em pé morrendo.
function roll(b, dt) {
  let t = dt;
  const ux = b.vx - R * b.wy, uy = b.vy + R * b.wx, us = Math.sqrt(ux * ux + uy * uy);
  if (us > 1e-9) {
    const ex = ux / us, ey = uy / us;
    const tSlide = us / (3.5 * MU_S * G);
    const ts = tSlide < t ? tSlide : t;
    const dv = MU_S * G * ts, dw = 2.5 * MU_S * G / R * ts;
    b.x += (b.vx - 0.5 * dv * ex) * ts; b.y += (b.vy - 0.5 * dv * ey) * ts;
    b.vx -= dv * ex; b.vy -= dv * ey;
    b.wx -= dw * ey; b.wy += dw * ex;
    t -= ts;
    if (ts === tSlide) { b.wx = -b.vy / R; b.wy = b.vx / R; } // casou: agora rola
  }
  if (t > 0) {
    const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (sp > 0) {
      const dv = MU_R * G * t;
      if (sp <= dv) {
        const tt = sp / (MU_R * G);
        b.x += b.vx * 0.5 * tt; b.y += b.vy * 0.5 * tt;
        b.vx = 0; b.vy = 0; b.wx = 0; b.wy = 0;
      } else {
        const k = (sp - dv) / sp;
        b.x += b.vx * (1 + k) * 0.5 * t; b.y += b.vy * (1 + k) * 0.5 * t;
        b.vx *= k; b.vy *= k; b.wx = -b.vy / R; b.wy = b.vx / R;
      }
    }
  }
  if (b.wz !== 0) {
    const d = SPIN_DEC * dt;
    if (b.wz > d) b.wz -= d; else if (b.wz < -d) b.wz += d; else b.wz = 0;
  }
}

// Choque entre duas bolas (n aponta de a pra b). Devolve a velocidade do choque.
function ballHit(a, b, nx, ny) {
  const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (vn <= 0) return 0;
  const jn = (1 + E_B) * vn * 0.5; // impulso por unidade de massa
  a.vx -= jn * nx; a.vy -= jn * ny;
  b.vx += jn * nx; b.vy += jn * ny;
  // atrito no ponto de contato (velocidade relativa da superfície, em 3D)
  // vc = (va − vb) + R·((ωa + ωb) × n), n = (nx, ny, 0)
  const sx = a.wx + b.wx, sy = a.wy + b.wy, sz = a.wz + b.wz;
  let cx = (a.vx - b.vx) + R * (-sz * ny);
  let cy = (a.vy - b.vy) + R * (sz * nx);
  let cz = R * (sx * ny - sy * nx);
  const cn = cx * nx + cy * ny;
  cx -= cn * nx; cy -= cn * ny;
  const s = Math.sqrt(cx * cx + cy * cy + cz * cz);
  if (s > 1e-9) {
    const jt0 = s / 7, jt = MU_B * jn < jt0 ? MU_B * jn : jt0; // por unidade de massa
    const tx = cx / s, ty = cy / s, tz = cz / s;
    a.vx -= jt * tx; a.vy -= jt * ty;
    b.vx += jt * tx; b.vy += jt * ty;
    // Δω = −(jt·m·R / I)(n × t̂) pras duas bolas; I = 0,4·m·R²
    const k = jt / (0.4 * R);
    const qx = ny * tz, qy = -nx * tz, qz = nx * ty - ny * tx; // n × t̂
    a.wx -= k * qx; a.wy -= k * qy; a.wz -= k * qz;
    b.wx -= k * qx; b.wy -= k * qy; b.wz -= k * qz;
  }
  return vn;
}

// Choque com a borracha. (nx, ny) = normal pra dentro da mesa. Devolve a velocidade da batida.
function railHit(b, nx, ny) {
  const vin = -(b.vx * nx + b.vy * ny);
  if (vin <= 0) return 0;
  let e = 0.9 - 0.05 * vin; if (e < 0.66) e = 0.66;
  // normal do contato inclinada (a borracha pega acima do centro): N = (n·cos, −sen)
  const Nx = nx * COS_C, Ny = ny * COS_C, Nz = -SIN_C;
  const jn = (1 + e) * vin / COS_C; // por unidade de massa
  b.vx += jn * Nx; b.vy += jn * Ny; // parte horizontal do impulso: (1+e)·vin na direção n (a vertical o pano segura)
  // atrito: ponto de contato r = R·(−n·cos, sen); velocidade do ponto vc = v + ω × r
  const rx = -nx * COS_C * R, ry = -ny * COS_C * R, rz = SIN_C * R;
  let cx = b.vx + (b.wy * rz - b.wz * ry);
  let cy = b.vy + (b.wz * rx - b.wx * rz);
  let cz = (b.wx * ry - b.wy * rx);
  const cn = cx * Nx + cy * Ny + cz * Nz;
  cx -= cn * Nx; cy -= cn * Ny; cz -= cn * Nz;
  const s = Math.sqrt(cx * cx + cy * cy + cz * cz);
  if (s > 1e-9) {
    const jt0 = s / 3.5, jt = MU_C * jn < jt0 ? MU_C * jn : jt0;
    const tx = cx / s, ty = cy / s, tz = cz / s;
    b.vx -= jt * tx; b.vy -= jt * ty;
    // Δω = r × (−jt·t̂) / (0,4·R²)
    const k = -jt / (0.4 * R * R);
    b.wx += k * (ry * tz - rz * ty);
    b.wy += k * (rz * tx - rx * tz);
    b.wz += k * (rx * ty - ry * tx);
  }
  // a borracha empurra a bola contra o pano durante a batida: o atrito do pano nesse instante
  // come parte do giro de cima/de baixo (senão a bola sai da tabela fazendo curva demais)
  const jt2 = jn * SIN_C * MU_S;
  const ux = b.vx - R * b.wy, uy = b.vy + R * b.wx, us = Math.sqrt(ux * ux + uy * uy);
  if (us > 1e-9) {
    const j = jt2 < us / 3.5 ? jt2 : us / 3.5, ex = ux / us, ey = uy / us;
    b.vx -= j * ex; b.vy -= j * ey;
    b.wx -= 2.5 * j / R * ey; b.wy += 2.5 * j / R * ex;
  }
  return vin;
}

// lado de fora da linha onde a bola cai (o "fora" aponta pra longe do centro da mesa)
function past(b, pk) {
  const [x1, y1, x2, y2] = pk.drop;
  const ex = x2 - x1, ey = y2 - y1;
  let nx = ey, ny = -ex; // perpendicular
  if (nx * pk.out[0] + ny * pk.out[1] < 0) { nx = -nx; ny = -ny; }
  return (b.x - x1) * nx + (b.y - y1) * ny > 0;
}

const NEAR = R + 0.11; // só confere tabela/caçapa quando a bola está perto da borda

// Uma tacada. balls: lista de bolas (é modificada). onEvent(e) recebe cada choque, tabela e caçapa.
export function createSim(balls, cue, onEvent, T = TABLE) {
  const { HL, HW, SEGS, pockets: POCKETS } = T;
  const cb = balls.find(b => b.n === 0 && b.on);
  if (cb && cue) cueHit(cb, cue);
  const sim = { balls, t: 0, done: false, events: [] };
  const emit = e => { sim.events.push(e); if (onEvent) onEvent(e); };
  const R2 = 4 * R * R;
  const mov = [];
  function sub(dt) {
    // só quem está andando (ou girando em pé) precisa de conta
    mov.length = 0;
    for (const b of balls) if (b.on && (moving(b) || b.wz !== 0)) { roll(b, dt); if (moving(b)) mov.push(b); }
    if (!mov.length) return;
    // bola com bola. Na saída várias se encostam no mesmo subpasso: resolve na ORDEM em que os
    // choques aconteceram (quem encostou primeiro), senão a força vai toda pra um lado do triângulo.
    let pairs = null;
    for (const a of mov) {
      for (const b of balls) {
        if (b === a || !b.on || (moving(b) && b.n < a.n)) continue; // par de duas andando: conta uma vez só
        const dx = b.x - a.x, dy = b.y - a.y;
        if (dx > 2 * R || dx < -2 * R || dy > 2 * R || dy < -2 * R) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 >= R2 || d2 === 0) continue;
        (pairs || (pairs = [])).push(a, b);
      }
    }
    if (pairs) {
      for (let it = 0; it < 120; it++) {
        let bi = -1, bt = -1, bnx = 0, bny = 0;
        for (let p = 0; p < pairs.length; p += 2) {
          const a = pairs[p], b = pairs[p + 1];
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
          const nx = dx / d, ny = dy / d, vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (vn <= 1e-9) continue;
          const tau = (2 * R - d) / vn; // há quanto tempo encostaram
          if (tau > bt) { bt = tau; bi = p; bnx = nx; bny = ny; }
        }
        if (bi < 0) break;
        const a = pairs[bi], b = pairs[bi + 1];
        const v = ballHit(a, b, bnx, bny);
        if (v > 0) emit({ t: sim.t, k: 'b', a: a.n, b: b.n, v });
        if (!moving(b)) continue;
        if (mov.indexOf(b) < 0) mov.push(b); // a bola parada que levou o choque agora anda
      }
      for (let p = 0; p < pairs.length; p += 2) {
        const a = pairs[p], b = pairs[p + 1];
        const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 >= R2) continue;
        const d = Math.sqrt(d2), o = (2 * R - d) * 0.5, nx = dx / d, ny = dy / d;
        a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
      }
    }
    // tabelas, quinas e caçapas
    for (const b of mov) {
      if (!b.on) continue;
      if (b.x < HL - NEAR && b.x > -HL + NEAR && b.y < HW - NEAR && b.y > -HW + NEAR) continue;
      for (const s of SEGS) {
        // ponto do segmento mais perto do centro da bola
        const ax = s[0], ay = s[1], ex = s[2] - ax, ey = s[3] - ay;
        let t = ((b.x - ax) * ex + (b.y - ay) * ey) * s[4];
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const qx = ax + ex * t, qy = ay + ey * t;
        const dx = b.x - qx, dy = b.y - qy, d2 = dx * dx + dy * dy;
        if (d2 >= R * R || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        const v = railHit(b, nx, ny);
        if (v > 0) emit({ t: sim.t, k: 'r', a: b.n, v });
        b.x = qx + nx * R; b.y = qy + ny * R;
      }
      for (const pk of POCKETS) {
        if (Math.abs(b.x - pk.x) < 0.2 && Math.abs(b.y - pk.y) < 0.2 && past(b, pk)) {
          b.on = false; b.p = pk.id; b.vx = b.vy = b.wx = b.wy = b.wz = 0;
          emit({ t: sim.t, k: 'p', a: b.n, p: pk.id });
          break;
        }
      }
      // escapou da mesa por algum vão (não devia): conta como caçapa mais perto
      if (b.on && (b.x > HL + 0.08 || b.x < -HL - 0.08 || b.y > HW + 0.08 || b.y < -HW - 0.08)) {
        let best = POCKETS[0], bd = Infinity;
        for (const pk of POCKETS) { const d = (b.x - pk.x) * (b.x - pk.x) + (b.y - pk.y) * (b.y - pk.y); if (d < bd) { bd = d; best = pk; } }
        b.on = false; b.p = best.id; b.vx = b.vy = b.wx = b.wy = b.wz = 0;
        emit({ t: sim.t, k: 'p', a: b.n, p: best.id });
      }
    }
  }
  // avança um quadro
  sim.frame = () => {
    if (sim.done) return false;
    let vmax = 0, any = false;
    for (const b of balls) {
      if (!b.on || !moving(b)) continue;
      any = true;
      const s = Math.abs(b.vx) + Math.abs(b.vy) + R * (Math.abs(b.wx) + Math.abs(b.wy)) * 0.5;
      if (s > vmax) vmax = s;
    }
    if (!any || sim.t >= MAXT) { sim.done = true; for (const b of balls) { b.wz = 0; } return false; }
    let n = Math.ceil(vmax * FR / MAX_MOVE); if (n < 1) n = 1; if (n > 80) n = 80;
    const dt = FR / n;
    for (let k = 0; k < n; k++) sub(dt);
    sim.t += FR;
    return true;
  };
  sim.advance = t => { while (!sim.done && sim.t + FR <= t + 1e-9) sim.frame(); return !sim.done; };
  sim.finish = () => { while (sim.frame()); return sim; };
  return sim;
}

// Tacada inteira de uma vez (o anfitrião e os bots usam isto).
export function simulate(balls, cue, T = TABLE) {
  const sim = createSim(balls, cue, null, T);
  sim.finish();
  return { balls, events: sim.events, t: sim.t };
}

// ---------- geometria de mira (linha guia e bots) ----------
// Raio saindo do centro da branca: primeira bola que ele pega (bola fantasma) ou a tabela.
export function aimRay(balls, cx, cy, dx, dy, skip = 0, T = TABLE) {
  const { HL, HW } = T;
  let best = Infinity, hit = null;
  for (const b of balls) {
    if (b.on === false || b.n === skip) continue;
    const ox = b.x - cx, oy = b.y - cy, along = ox * dx + oy * dy;
    if (along <= 0) continue;
    const perp2 = ox * ox + oy * oy - along * along, r2 = 4 * R * R;
    if (perp2 >= r2) continue;
    const t = along - Math.sqrt(r2 - perp2);
    if (t < best) { best = t; hit = b; }
  }
  // tabela (caixa onde o centro da bola pode andar)
  const lim = (p, d, h) => (d > 0 ? (h - R - p) / d : d < 0 ? (-h + R - p) / d : Infinity);
  const tw = Math.min(lim(cx, dx, HL), lim(cy, dy, HW));
  if (!hit || tw < best) return { t: tw, ball: null, x: cx + dx * tw, y: cy + dy * tw };
  const gx = cx + dx * best, gy = cy + dy * best;
  return { t: best, ball: hit, x: gx, y: gy, nx: (hit.x - gx) / (2 * R), ny: (hit.y - gy) / (2 * R) };
}

// Posição livre pra branca (bola na mão)?
export function freeSpot(balls, x, y, kitchen = false, T = TABLE) {
  if (x > T.HL - R || x < -T.HL + R || y > T.HW - R || y < -T.HW + R) return false;
  if (kitchen && x > T.HEAD_X) return false;
  return balls.every(b => b.on === false || b.n === 0 || (b.x - x) * (b.x - x) + (b.y - y) * (b.y - y) >= 4 * R * R * 1.0001);
}

// Triângulo da bola 8: 15 bolas, a 8 no meio, uma lisa e uma listrada nos cantos de trás.
// rand(n) → inteiro aleatório (o anfitrião sorteia; as posições viajam prontas).
export function rack(rand, T = TABLE) {
  const lisas = [1, 2, 3, 4, 5, 6, 7], listr = [9, 10, 11, 12, 13, 14, 15];
  const take = arr => arr.splice(rand(arr.length), 1)[0];
  const c1 = take(lisas), c2 = take(listr);
  const rest = shuffle([...lisas, ...listr], rand);
  const order = [];
  let k = 0;
  // linhas 1..5 (5 bolas na última); posição 4 (meio da 3ª linha) é a 8; cantos de trás 10 e 14
  for (let idx = 0; idx < 15; idx++) {
    if (idx === 4) order.push(8);
    else if (idx === 10) order.push(rand(2) ? c1 : c2);
    else if (idx === 14) order.push(order[10] === c1 ? c2 : c1);
    else order.push(rest[k++]);
  }
  return place([1, 2, 3, 4, 5], order, rand, T);
}
// Bola 9: losango 1-2-3-2-1, a 1 na frente (na marca) e a 9 no meio.
export function rack9(rand, T = TABLE) {
  const rest = shuffle([2, 3, 4, 5, 6, 7, 8], rand), order = [];
  for (let idx = 0, k = 0; idx < 9; idx++) order.push(idx === 0 ? 1 : idx === 4 ? 9 : rest[k++]);
  return place([1, 2, 3, 2, 1], order, rand, T);
}
// Bola da vez: triângulo de 10 (1-2-3-4), a 1 na frente e o resto sorteado.
export function rack10(rand, T = TABLE) {
  return place([1, 2, 3, 4], [1, ...shuffle([2, 3, 4, 5, 6, 7, 8, 9, 10], rand)], rand, T);
}
function shuffle(a, rand) {
  for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// monta as fileiras (rows = quantas bolas em cada uma, da frente pra trás) a partir da marca
function place(rows, order, rand, T) {
  const gap = 0.00005, dxr = (2 * R + gap) * 0.8660254037844386, balls = [mk(0, T.HEAD_X, 0)];
  let idx = 0;
  rows.forEach((n, row) => {
    for (let i = 0; i < n; i++) {
      const jit = (rand(7) - 3) * 0.000004;
      balls.push(mk(order[idx++], T.FOOT[0] + row * dxr + jit, (i - (n - 1) / 2) * (2 * R + gap) + jit));
    }
  });
  return balls;
}

// Põe de volta na mesa uma bola que caiu e precisa voltar: na marca do triângulo ou, se estiver
// ocupada, o mais perto dela na linha do meio (primeiro pra trás). balls: [{n, x, y}].
export function respot(balls, n, T = TABLE) {
  for (let k = 0; k < 60; k++) {
    for (const sgn of [1, -1]) {
      const x = T.FOOT[0] + sgn * k * (2 * R + 0.0005);
      if (x > T.HL - R || x < -T.HL + R) continue;
      if (balls.every(b => (b.x - x) * (b.x - x) + b.y * b.y >= 4 * R * R * 1.0001)) { balls.push({ n, x, y: 0 }); return; }
    }
  }
  balls.push({ n, x: T.FOOT[0], y: 0.2 });
}
