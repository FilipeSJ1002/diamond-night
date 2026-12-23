// Pênaltis 3D — um bate, o outro defende, e os papéis trocam a cada cobrança. Cinco pra cada (ou três),
// depois morte súbita. O batedor escolhe o canto e acerta a força no medidor; o goleiro escolhe pra onde
// pular. As duas escolhas ficam escondidas até a bola sair. Tudo é decidido no anfitrião.
import { fail, seatName, isAuto, strike } from './util.js';
import { rnd, fx, talk } from './duelcore.js';

export const info = { id: 'penaltis', title: 'Pênaltis 3D', minPlayers: 2, fullTable: true };
export const defaults = { lv: 'm', kicks: 5 };
export const seatCount = () => 2;
export const normSettings = s => ({ lv: ['f', 'm', 'd'].includes(s.lv) ? s.lv : 'm', kicks: [3, 5].includes(+s.kicks) ? +s.kicks : 5 });
export const botNames = [['Juju Boleira', 1, 'juju'], ['Seu Ademar', 1, 'ademar'], ['Bia Fichinha', 1, 'bia'], ['Zé Blefe', 1, 'ze']];

// metros: gol de 7,32 × 2,44, bola na marca a 11 m
export const GW = 3.66, GH = 2.44, SPOT = 11, BALL_R = 0.11;
export const SWEET = [0.55, 0.85]; // faixa boa do medidor de força
const AIM_MS = 15000, SHOW_MS = 3900, RUNUP = 650, MAXK = 15;
export const LATE = 900; // escolha que saiu no último segundo e chegou atrasada pela rede ainda vale

const gauss = () => { let u = 0; for (let k = 0; k < 6; k++) u += rnd(1e6) / 1e6; return (u - 3) / Math.sqrt(0.5); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r3 = n => Math.round(n * 1000) / 1000;

// velocidade da bola (m/s) pela força
export const speedOf = p => 15 + 15 * Math.min(p, 0.92);
// tempo de voo até a linha do gol, em ms (a tela usa o mesmo número)
export const flightMs = p => Math.round((SPOT / speedOf(p)) * 1000 * 1.6);

// O chute de verdade: a mira (x, y normalizados) mais um erro que cresce com força demais ou de menos.
export function strikeBall(aim, p, noise = gauss) {
  const over = Math.max(0, p - SWEET[1]), weak = p < 0.3 ? 0.3 - p : 0;
  const sig = 0.12 + over * 2.4 + weak * 0.6;
  const bx = aim.x * GW + noise() * sig, by = aim.y * GH + noise() * sig * 0.7 + over * 4;
  return { x: r3(bx), y: r3(Math.max(BALL_R, by)) };
}
// Alcance do goleiro: bola fraca dá mais tempo, ângulo alto é mais difícil.
export function reachOf(p, ball) {
  let R = 0.95 + (1 - Math.min(p, 0.9) / 0.9) * 0.6;
  if (ball.y > 1.8 && Math.abs(ball.x) > 2.7) R *= 0.72;
  return R;
}
// Resultado: 'goal' | 'save' | 'post' (trave, fora) | 'out' (pra fora/por cima). in: bateu na trave e entrou.
export function judge(ball, dive, p, luck = Math.random()) {
  const ax = Math.abs(ball.x), m = BALL_R + 0.06;
  if (ax > GW + m || ball.y > GH + m) return { res: 'out', over: ball.y > GH + m && ax <= GW + m };
  if (ax > GW - m || ball.y > GH - m) {
    if (ax > GW || ball.y > GH) return { res: 'post', bar: ball.y > GH - m && ax <= GW };
    // raspou na trave por dentro: o goleiro ainda pode pegar
  }
  // o goleiro voa do meio pro ponto escolhido: o corpo (do quadril até as luvas) cobre um segmento
  const d = dive || { x: 0, y: 0.4 }, hx = d.x * GW, hy = d.y * GH, fx0 = hx * 0.3, fy0 = 0.35;
  const sx = hx - fx0, sy = hy - fy0, L = sx * sx + sy * sy || 1;
  const t = clamp(((ball.x - fx0) * sx + (ball.y - fy0) * sy) / L, 0, 1);
  const dist = Math.hypot(ball.x - (fx0 + sx * t), ball.y - (fy0 + sy * t));
  const R = dive ? reachOf(p, ball) * (0.75 + 0.25 * t) : 0.6;
  // no meio do alcance pega sempre; na ponta dos dedos é sorte
  if (dist < R * 0.7 || (dist < R * 1.15 && luck < (R * 1.15 - dist) / (R * 0.45))) return { res: 'save', tip: dist >= R * 0.7 };
  return { res: 'goal', in: ax > GW - m || ball.y > GH - m };
}

// Cantos que o bot gosta: [x, y]
const ZONES = [[-0.8, 0.2], [-0.75, 0.8], [0, 0.2], [0, 0.75], [0.8, 0.2], [0.75, 0.8]];
const side = x => (x < -0.3 ? 0 : x > 0.3 ? 2 : 1);
export function botKick(lv, hist) {
  const W = { f: [2, 1, 2, 1, 2, 1], m: [3, 2, 1, 1, 3, 2], d: [3, 3, 0.5, 0.5, 3, 3] }[lv] || [3, 2, 1, 1, 3, 2];
  // o difícil foge do lado onde o goleiro mais pula
  if (lv === 'd' && hist.length >= 2) {
    const c = [0, 0, 0]; hist.forEach(h => c[side(h)]++);
    const fav = c.indexOf(Math.max(...c));
    ZONES.forEach((z, i) => { if (side(z[0]) === fav) W[i] *= 0.35; });
  }
  let t = Math.random() * W.reduce((a, b) => a + b, 0), i = 0;
  while ((t -= W[i]) > 0 && i < W.length - 1) i++;
  const j = { f: 0.25, m: 0.12, d: 0.08 }[lv] ?? 0.12;
  const aim = { x: clamp(ZONES[i][0] + (Math.random() - 0.5) * j * 2, -1, 1), y: clamp(ZONES[i][1] + (Math.random() - 0.5) * j * 2, 0.05, 0.95) };
  const pn = { f: 0.17, m: 0.1, d: 0.06 }[lv] ?? 0.1;
  return { aim, p: clamp(0.7 + gauss() * pn, 0, 1) };
}
// Goleiro bot: chuta um lado; o esperto lembra pra onde o batedor costuma bater.
export function botDive(lv, hist) {
  const read = { f: 0, m: 0.35, d: 0.6 }[lv] ?? 0.35;
  let sx;
  if (hist.length && Math.random() < read) {
    const c = [0, 0, 0]; hist.forEach(h => c[side(h)]++);
    sx = [-0.75, 0, 0.75][c.indexOf(Math.max(...c))];
  } else sx = [-0.75, 0, 0.75][rnd(3)];
  return { x: clamp(sx + (Math.random() - 0.5) * 0.3, -1, 1), y: Math.random() < 0.5 ? 0.25 : 0.7 };
}

const kickerOf = g => (g.first + g.n) % 2;
export function start(room, now) {
  const prev = room.g && room.g.series ? room.g.series : [0, 0];
  room.g = {
    now, phase: 'count', n: 0, first: rnd(2), goals: [0, 0], taken: [0, 0], kicks: [], sudden: false,
    pick: [null, null], botAt: [0, 0], deadline: 0, nextAt: now + 2600, showUntil: 0,
    result: null, winner: null, ranking: null, draw: false, msg: 'Sorteando quem começa…', fx: [], fxId: 0, series: prev, kid: 0,
  };
  fx(room, { k: 'coin', s: room.g.first });
}

function beginKick(room, now) {
  const g = room.g, kk = kickerOf(g);
  g.phase = 'aim'; g.pick = [null, null];
  g.deadline = room.offline ? 0 : now + AIM_MS;
  g.botAt = [0, 1].map(s => (isAuto(room, s, now) ? now + 1300 + rnd(2200) : 0));
  g.msg = `${seatName(room, kk)} vai bater`;
  g.nextAt = 0;
}
function autoPick(room, s, lv) {
  const g = room.g, kk = kickerOf(g);
  // o bot batedor lembra pra onde esse goleiro costuma pular; o bot goleiro, pra onde esse batedor costuma bater
  if (s === kk) g.pick[s] = botKick(lv, g.kicks.filter(k => k.kp === 1 - kk && k.dive).map(k => k.dive.x));
  else g.pick[s] = { dive: botDive(lv, g.kicks.filter(k => k.s === kk).map(k => k.aim.x)) };
}
function resolve(room, now) {
  const g = room.g, kk = kickerOf(g), kp = 1 - kk;
  const k = g.pick[kk], dv = g.pick[kp] && g.pick[kp].dive;
  const ball = strikeBall(k.aim, k.p), j = judge(ball, dv || null, k.p);
  const at = now + RUNUP, arr = at + flightMs(k.p);
  const rec = { id: ++g.kid, n: g.n, s: kk, kp, aim: { x: r3(k.aim.x), y: r3(k.aim.y) }, p: r3(k.p), ball, dive: dv ? { x: r3(dv.x), y: r3(dv.y) } : null, res: j.res, tip: !!j.tip, inPost: !!j.in, bar: !!j.bar, over: !!j.over, at, arr };
  g.kicks.push(rec);
  g.taken[kk]++;
  if (j.res === 'goal') g.goals[kk]++;
  g.phase = 'show'; g.deadline = 0; g.pick = [null, null];
  g.showUntil = arr + SHOW_MS - 1200; g.nextAt = g.showUntil;
  g.msg = { goal: `Gol de ${seatName(room, kk)}!`, save: `${seatName(room, kp)} defendeu!`, post: 'Na trave!', out: j.over ? 'Por cima!' : 'Pra fora!' }[j.res];
  g.n++;
  const dl = arr - now;
  if (j.res === 'goal') { talk(room, kk, 'win', 'brag', dl + 500, 0.5); talk(room, kp, 'lose', 'sad', dl + 1100, 0.3); }
  else if (j.res === 'save') { talk(room, kp, 'win', 'brag', dl + 500, 0.6); talk(room, kk, 'lose', 'sad', dl + 1100, 0.3); }
  else talk(room, kk, 'lose', 'sad', dl + 600, 0.5);
}

function decided(room) {
  const g = room.g, N = room.settings.kicks || 5, [a, b] = g.goals, [ta, tb] = g.taken;
  if (!g.sudden) {
    if (a + (N - ta) < b) return 1;
    if (b + (N - tb) < a) return 0;
    if (ta === N && tb === N) { g.sudden = true; fx(room, { k: 'stamp', t: 'MORTE SÚBITA!' }); }
    return -1;
  }
  if (ta === tb) { if (a !== b) return a > b ? 0 : 1; if (ta >= N + MAXK) return 2; }
  return -1;
}
function finishGame(room, w) {
  const g = room.g, [a, b] = g.goals;
  g.phase = 'over'; g.nextAt = 0; g.deadline = 0;
  if (w === 2) { g.draw = true; g.result = 'draw'; g.msg = `Empate em ${a} a ${b}`; fx(room, { k: 'stamp', t: 'EMPATE!' }); }
  else {
    g.winner = w; g.ranking = [w, 1 - w]; g.result = 'score';
    g.series = g.series.map((x, i) => x + (i === w ? 1 : 0));
    g.msg = `${seatName(room, w)} venceu nos pênaltis por ${Math.max(a, b)} a ${Math.min(a, b)}`;
    fx(room, { k: 'stamp', t: 'CAMPEÃO!' });
    talk(room, w, 'win', 'brag', 700); talk(room, 1 - w, 'lose', 'sad', 1600);
  }
  room.status = 'ended';
}

export function act(room, seat, a, now) {
  const g = room.g;
  if (!g || seat < 0) fail('Você não está jogando');
  g.now = now;
  if (g.phase !== 'aim') fail('Espera a próxima cobrança');
  if (g.pick[seat]) fail('Você já escolheu');
  const kk = kickerOf(g), num = (v, lo, hi) => { const n = Number(v); if (!Number.isFinite(n)) fail('Jogada inválida'); return clamp(n, lo, hi); };
  if (a.t === 'kick') {
    if (seat !== kk) fail('Agora você é o goleiro');
    g.pick[seat] = { aim: { x: num(a.x, -1.3, 1.3), y: num(a.y, 0, 1.4) }, p: num(a.p, 0, 1) };
  } else if (a.t === 'dive') {
    if (seat === kk) fail('Agora você é quem bate');
    g.pick[seat] = { dive: { x: num(a.x, -1, 1), y: num(a.y, 0, 1) } };
  } else fail('Jogada inválida');
  fx(room, { k: 'lock', s: seat });
  if (g.pick[0] && g.pick[1]) resolve(room, now);
  return true;
}

export function tick(room, now) {
  const g = room.g;
  if (!g || g.phase === 'over') return false;
  g.now = now;
  if (g.phase === 'count') { if (now >= g.nextAt) { beginKick(room, now); return true; } return false; }
  if (g.phase === 'show') {
    if (now < g.showUntil) return false;
    const w = decided(room);
    if (w >= 0) finishGame(room, w); else beginKick(room, now);
    return true;
  }
  // mirando: bots escolhem na hora deles, quem estourou o tempo vai no automático
  let changed = false;
  for (const s of [0, 1]) {
    if (g.pick[s]) continue;
    const bot = room.seats[s] && room.seats[s].bot;
    if (g.botAt[s] && now >= g.botAt[s]) { autoPick(room, s, bot ? room.settings.lv || 'm' : 'f'); fx(room, { k: 'lock', s }); changed = true; }
    else if (!g.botAt[s] && isAuto(room, s, now)) { g.botAt[s] = now + 900; changed = true; }
    else if (g.deadline && now >= g.deadline + LATE) { strike(room, s); autoPick(room, s, 'f'); fx(room, { k: 'lock', s, late: 1 }); changed = true; }
  }
  if (g.phase === 'aim' && g.pick[0] && g.pick[1]) { resolve(room, now); changed = true; }
  return changed;
}
export function nextAt(room) {
  const g = room.g;
  if (!g || g.phase === 'over') return null;
  if (g.phase === 'count') return g.nextAt;
  if (g.phase === 'show') return g.showUntil;
  let t = Infinity;
  for (const s of [0, 1]) if (!g.pick[s]) { if (g.botAt[s]) t = Math.min(t, g.botAt[s]); if (g.deadline) t = Math.min(t, g.deadline + LATE); }
  // humano que some vira automático: confere de vez em quando
  if (!room.offline) t = Math.min(t, (g.now || 0) + 2000);
  return t === Infinity ? null : t;
}

export function view(room, me) {
  const g = room.g, kk = g.phase === 'aim' ? kickerOf(g) : -1;
  return {
    phase: g.phase, n: g.n, kicker: kk, keeper: kk < 0 ? -1 : 1 - kk, first: g.first, goals: g.goals, taken: g.taken, sudden: g.sudden,
    kicks: g.kicks.slice(-40), locked: g.pick.map(Boolean), mine: me >= 0 ? g.pick[me] : null, deadline: g.deadline, nextAt: g.nextAt,
    total: room.settings.kicks || 5, series: g.series, result: g.result, winner: g.winner, ranking: g.ranking, draw: g.draw, msg: g.msg, fx: g.fx,
    can: { kick: me >= 0 && me === kk && !g.pick[me], dive: me >= 0 && kk >= 0 && me !== kk && !g.pick[me] },
  };
}
