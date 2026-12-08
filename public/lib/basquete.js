// Arremesso 3D — cada um com a sua cesta e a sua bola, só arremesso: quem fizer mais cestas no tempo ganha.
// A física é determinística (só soma, multiplicação, divisão e raiz): o celular de quem arremessa anima a bola
// e o anfitrião roda a mesma conta pra validar a cesta. Os bots arremessam com a mesma física, com mira tremida.
import { fail, seatName } from './util.js';
import { rnd, fx, talk } from './duelcore.js';

export const info = { id: 'basquete', title: 'Arremesso 3D', minPlayers: 2, fullTable: true };
export const defaults = { lv: 'm', dur: 60 };
export const seatCount = () => 2;
export const normSettings = s => ({ lv: ['f', 'm', 'd'].includes(s.lv) ? s.lv : 'm', dur: [45, 60, 90].includes(+s.dur) ? +s.dur : 60 });
export const botNames = [['Quinzinho', 1, 'quinzinho'], ['Juju Boleira', 1, 'juju'], ['Zé Blefe', 1, 'ze']];

// mundo em metros: a bola sai de (0, START_Y, 0) e o aro fica em (x, RIM_Y, -d)
export const GRAV = 9.8, RIM_Y = 3.05, RIM_R = 0.26, TUBE = 0.02, BALL_R = 0.12, BOARD_GAP = 0.4, START_Y = 1.45;
export const BOARD = { w: 1.8, y0: 2.85, y1: 3.9 };
export const VMIN = 5.2, VMAX = 11.6, ASSIST = 0.4, THETA = 1.12; // ~64°: entra de cima, como arremesso de verdade
export const OT = 20; // prorrogação, segundos
export const GRACE = 1500; // arremesso que saiu antes da buzina mas chegou atrasado pela rede ainda vale
export const GAP = 300;    // tempo mínimo entre dois arremessos (o aparelho já segura mais; aqui é só contra spam,
                           // com folga pro atraso da rede juntar dois arremessos)
const STEP = 240, MAXT = 3.5;

// Lugares de arremesso: a cada cesta você vai pro próximo, cada vez mais longe e mais de lado.
// Gerador inteiro (igual em todo aparelho); os dois jogadores enfrentam a mesma sequência.
export function spots(seed, n = 80) {
  let s = seed >>> 0;
  const r = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 16777216; };
  const out = [];
  for (let k = 0; k < n; k++) {
    const lv = Math.min(k, 12);
    const d = Math.min(7.2, Math.round((3.1 + lv * 0.3 + r() * 0.6) * 100) / 100);
    const xm = 0.15 + lv * 0.1;
    out.push({ d, x: Math.round((r() * 2 - 1) * xm * 100) / 100 });
  }
  return out;
}

// Voo da bola. v = [vx, vy, vz] (m/s). Devolve se foi cesta, se foi de chuá, quando, e o caminho a 60 quadros/s.
export function simulate(sp, v) {
  const cx = sp.x, cz = -sp.d, zb = cz - BOARD_GAP, min = BALL_R + TUBE, inner = (RIM_R - 0.06) * (RIM_R - 0.06);
  let x = 0, y = START_Y, z = 0, vx = v[0], vy = v[1], vz = v[2];
  const dt = 1 / STEP, path = [[x, y, z]], hits = [];
  let make = false, clean = true, tMake = 0, end = MAXT, floor = 0, t = 0;
  for (let i = 1; i <= STEP * MAXT; i++) {
    t = i / STEP;
    const py = y;
    vy -= GRAV * dt; x += vx * dt; y += vy * dt; z += vz * dt;
    // tabela
    if (vz < 0 && z - BALL_R < zb && z > zb - 0.25 && x > cx - BOARD.w / 2 && x < cx + BOARD.w / 2 && y > BOARD.y0 && y < BOARD.y1) {
      z = zb + BALL_R; vz = -vz * 0.55; vx *= 0.9; vy *= 0.9; clean = false;
      hits.push({ t, k: 'board' });
    }
    // aro (toro): ponto mais perto do círculo do aro
    const dx = x - cx, dz = z - cz, hd = Math.sqrt(dx * dx + dz * dz);
    const ry = y - RIM_Y;
    if (ry < min && ry > -min && hd - RIM_R < min && RIM_R - hd < min) {
      const qx = hd > 1e-9 ? cx + (dx / hd) * RIM_R : cx + RIM_R, qz = hd > 1e-9 ? cz + (dz / hd) * RIM_R : cz;
      const nx = x - qx, ny = ry, nz = z - qz, dist = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (dist < min && dist > 1e-9) {
        const ux = nx / dist, uy = ny / dist, uz = nz / dist, vn = vx * ux + vy * uy + vz * uz;
        x = qx + ux * min; y = RIM_Y + uy * min; z = qz + uz * min;
        if (vn < 0) { vx = (vx - 1.6 * vn * ux) * 0.92; vy = (vy - 1.6 * vn * uy) * 0.92; vz = (vz - 1.6 * vn * uz) * 0.92; }
        clean = false;
        if (!hits.length || t - hits[hits.length - 1].t > 0.06) hits.push({ t, k: 'rim' });
      }
    }
    // cesta: atravessa o plano do aro descendo, por dentro
    if (!make && py >= RIM_Y && y < RIM_Y && vy < 0) {
      const ex = x - cx, ez = z - cz;
      if (ex * ex + ez * ez < inner) { make = true; tMake = t; end = t + 0.75; }
    }
    if (make && t - tMake < 0.3) { vx *= 0.96; vz *= 0.96; } // a rede segura
    // chão
    if (y < BALL_R) {
      y = BALL_R;
      if (vy < 0) { vy = -vy * 0.55; vx *= 0.8; vz *= 0.8; floor++; if (!make && floor === 1 && t + 0.9 < end) end = t + 0.9; }
    }
    if (i % 4 === 0) path.push([x, y, z]);
    if (t >= end) break;
  }
  return { make, swish: make && clean, t: make ? tMake : Math.min(t, 2.4), dur: t, path, hits };
}

// Velocidade "perfeita" pro centro do aro, saindo a THETA de elevação.
export function perfect(sp) {
  const hd = Math.sqrt(sp.x * sp.x + sp.d * sp.d), dh = RIM_Y - START_Y, c = Math.cos(THETA), tn = Math.tan(THETA);
  return { v: Math.sqrt((GRAV * hd * hd) / (2 * c * c * (hd * tn - dh))), yaw: Math.atan2(sp.x, sp.d) };
}
const q = n => Math.round(n * 1000) / 1000;
// Do gesto pro chute: força 0..1 e direção (radianos, + = direita). Um pouco de ajuda puxa pro certo.
export function shotFrom(sp, power, yaw) {
  const P = perfect(sp), vu = VMIN + Math.max(0, Math.min(1, power)) * (VMAX - VMIN);
  const v = P.v + (vu - P.v) * ASSIST, a = P.yaw + (yaw - P.yaw) * ASSIST;
  const vh = v * Math.cos(THETA);
  return [q(vh * Math.sin(a)), q(v * Math.sin(THETA)), q(-vh * Math.cos(a))];
}
// força ideal (0..1) pra um lugar — pra calibrar bot e testes
export const idealPower = sp => (perfect(sp).v - VMIN) / (VMAX - VMIN);
function gauss() { let u = 0; for (let k = 0; k < 6; k++) u += rnd(1e6) / 1e6; return (u - 3) / Math.sqrt(0.5); }
const BOTERR = { f: [0.075, 0.07], m: [0.05, 0.05], d: [0.032, 0.032] }; // erro de força, erro de mira (rad)
export function botShot(sp, lv) {
  const [ep, ea] = BOTERR[lv] || BOTERR.m, P = perfect(sp);
  return shotFrom(sp, idealPower(sp) + gauss() * ep, P.yaw + gauss() * ea);
}

const pOf = (g, s) => g.pl[s];
export function start(room, now) {
  const seed = rnd(2 ** 31);
  const prevWins = room.g && room.g.series ? room.g.series : [0, 0];
  room.g = {
    now, seed, spots: spots(seed), phase: 'count', startAt: now + 3600, endAt: now + 3600 + room.settings.dur * 1000, ot: 0,
    pl: room.seats.map(() => ({ makes: 0, shots: 0, k: 0, readyAt: 0, lastAt: 0, log: [], next: 0, streak: 0, best: 0 })),
    result: null, winner: null, ranking: null, draw: false, msg: 'Prepare-se…', fx: [], fxId: 0, nextAt: now + 3600, sid: 0, series: prevWins,
  };
  room.seats.forEach((s, i) => { if (s && s.bot) room.g.pl[i].next = room.g.startAt + 900 + rnd(900); });
  fx(room, { k: 'count' });
}

function shoot(room, seat, v, now) {
  const g = room.g, p = pOf(g, seat), sp = g.spots[Math.min(p.k, g.spots.length - 1)];
  const r = simulate(sp, v);
  p.shots++;
  const shot = { id: ++g.sid, s: seat, at: now + Math.round(r.t * 1000), make: r.make, swish: r.swish, k: p.k, v };
  if (r.make) {
    p.makes++; p.k++; p.streak++; p.best = Math.max(p.best, p.streak);
    if (p.streak === 3 || p.streak === 6 || p.streak === 10) fx(room, { k: 'fire', s: seat, n: p.streak }, Math.round(r.t * 1000));
    if (r.swish && Math.random() < 0.35) talk(room, seat, 'win', 'brag', Math.round(r.t * 1000) + 200, 1);
  } else { p.streak = 0; if (Math.random() < 0.12) talk(room, seat, 'lose', 'sad', Math.round(r.t * 1000) + 300, 1); }
  p.log.push(shot);
  if (p.log.length > 90) p.log.splice(0, p.log.length - 90);
  p.readyAt = now + 650; p.lastAt = now;
  return shot;
}

export function act(room, seat, a, now) {
  const g = room.g;
  if (!g || seat < 0) fail('Você não está jogando');
  g.now = now;
  if (a.t !== 'shot') fail('Jogada inválida');
  if (g.phase === 'count' && now >= g.startAt) tick(room, now);
  if (g.phase === 'count' || now < g.startAt) fail('Espera o apito');
  if ((g.phase !== 'play' && g.phase !== 'settle') || now > g.endAt + GRACE) fail('Acabou o tempo');
  const p = pOf(g, seat);
  if (now < (p.lastAt || 0) + GAP) fail('Calma, a bola ainda não voltou');
  if (+a.k !== p.k) fail('Bola fora do lugar');
  const v = Array.isArray(a.v) ? a.v.map(Number) : [];
  if (v.length !== 3 || !v.every(Number.isFinite)) fail('Arremesso inválido');
  const sp = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  if (sp > 14 || v[1] <= 0 || v[2] >= 0) fail('Arremesso inválido');
  return shoot(room, seat, v.map(q), now);
}

function finishGame(room, now) {
  const g = room.g, [a, b] = [g.pl[0].makes, g.pl[1].makes];
  if (a === b && !g.ot) {
    g.ot = 1; g.phase = 'play'; g.endAt = now + 1500 + OT * 1000; g.msg = 'Empate! Prorrogação de 20 segundos';
    fx(room, { k: 'stamp', t: 'PRORROGAÇÃO!' });
    g.pl.forEach((p, i) => { if (room.seats[i]?.bot) p.next = now + 1500 + rnd(800); });
    return;
  }
  g.phase = 'over'; g.nextAt = 0;
  if (a === b) { g.draw = true; g.result = 'draw'; g.msg = `Empate em ${a} a ${b}`; fx(room, { k: 'stamp', t: 'EMPATE!' }); }
  else {
    const w = a > b ? 0 : 1;
    g.winner = w; g.ranking = [w, 1 - w]; g.result = 'score';
    g.series = g.series.map((x, i) => x + (i === w ? 1 : 0));
    g.msg = `${seatName(room, w)} venceu por ${Math.max(a, b)} a ${Math.min(a, b)}`;
    fx(room, { k: 'stamp', t: 'FIM DE JOGO!' });
    talk(room, w, 'win', 'brag', 700); talk(room, 1 - w, 'lose', 'sad', 1600);
  }
  room.status = 'ended';
}

export function tick(room, now) {
  const g = room.g;
  if (!g || g.phase === 'over') return false;
  g.now = now;
  let changed = false;
  if (g.phase === 'count' && now >= g.startAt) { g.phase = 'play'; g.msg = 'Valendo!'; fx(room, { k: 'buzz' }); changed = true; }
  if (g.phase === 'play') {
    room.seats.forEach((s, i) => {
      const p = g.pl[i];
      if (!s || !s.bot || now < p.next || now > g.endAt) return;
      const sp = g.spots[Math.min(p.k, g.spots.length - 1)];
      const shot = shoot(room, i, botShot(sp, room.settings.lv), now);
      p.next = Math.max(now + 1200, shot.at) + 300 + rnd(1100);
      changed = true;
    });
    if (now >= g.endAt) { g.phase = 'settle'; g.msg = 'Fim do tempo!'; g.nextAt = g.endAt + 2600; fx(room, { k: 'buzz', end: 1 }); changed = true; }
  }
  if (g.phase === 'settle' && now >= g.nextAt) { finishGame(room, now); changed = true; }
  return changed;
}
export function nextAt(room) {
  const g = room.g;
  if (!g || g.phase === 'over') return null;
  if (g.phase === 'count') return g.startAt;
  if (g.phase === 'settle') return g.nextAt;
  let t = g.endAt;
  room.seats.forEach((s, i) => { if (s && s.bot) t = Math.min(t, Math.max(g.pl[i].next, g.now || 0)); });
  return t;
}

export function view(room, me) {
  const g = room.g;
  return {
    phase: g.phase, startAt: g.startAt, endAt: g.endAt, ot: g.ot, seed: g.seed, dur: room.settings.dur,
    pl: g.pl.map(p => ({ makes: p.makes, shots: p.shots, k: p.k, readyAt: p.readyAt, best: p.best, streak: p.streak, log: p.log.slice(-40).map(({ v, ...r }) => r) })),
    series: g.series, result: g.result, winner: g.winner, ranking: g.ranking, draw: g.draw, msg: g.msg, fx: g.fx,
    can: { shoot: me >= 0 && (g.phase === 'play' || g.phase === 'count') },
  };
}
