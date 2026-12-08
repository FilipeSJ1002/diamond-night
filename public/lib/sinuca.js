// Sinuca 3D em cima da física do bilhar.js, com três modos e quatro mesas.
// O anfitrião recebe só a tacada (direção, força e efeito), calcula o resultado e aplica a regra no
// fim da animação; cada aparelho recalcula a MESMA tacada quadro a quadro pra mostrar as bolas andando.
// Modos:
//  - Bola 8 (lisas × listradas, de bar, simplificada): mesa aberta até alguém encaçapar direito
//    depois da saída; a 8 só no fim, cantando a caçapa; 8 antes da hora, na caçapa errada ou junto
//    com falta perde.
//  - Bola 9: bolas 1 a 9, sempre bater primeiro na menor da mesa; matou qualquer uma, continua;
//    quem matar a 9 numa tacada sem falta (até de tabela ou combinada, até na saída) ganha.
//  - Bola da vez (pontos): bolas 1 a 10, cada uma vale o seu número; bater primeiro na menor da
//    mesa; falta dá pro outro os pontos da bola da vez (no mínimo 4) e as bolas que caíram na falta
//    voltam pra mesa. Acabou a mesa (ou não dá mais pra virar), ganha quem tem mais pontos.
// Falta em qualquer modo (branca na caçapa, não bater em nada, bater primeiro na bola errada,
// nenhuma bola na tabela depois do choque) dá bola na mão pro outro, em qualquer lugar da mesa.
import { fail, isAuto, seatName, strike, humanDueAt } from './util.js';
import { rnd, newDuel, fx, talk, beginTurn, finish } from './duelcore.js';
import * as B from './bilhar.js';

export const info = { id: 'sinuca', title: 'Sinuca 3D', minPlayers: 2, fullTable: true };
export const MODES = { 8: 'Bola 8', 9: 'Bola 9', vez: 'Bola da vez' };
export const TABLES = { bar: 'Mesa de bar', boteco: 'Mesinha do boteco', clube: 'Mesa do clube', neon: 'Fliperama neon' };
export const defaults = { lv: 'm', modo: '8', mesa: 'bar', timer: 90 };
export const seatCount = () => 2;
export const normSettings = s => ({
  lv: ['f', 'm', 'd'].includes(s.lv) ? s.lv : 'm',
  modo: MODES[s.modo] ? String(s.modo) : '8',
  mesa: TABLES[s.mesa] ? s.mesa : 'bar',
});
export const botNames = [['Seu Ademar', 1, 'ademar'], ['Zé Blefe', 1, 'ze'], ['Dona Neide', 1, 'neide']];

export const VMAX = 10; // tacada mais forte, em m/s (uma saída bem dada)
export const groupOf = n => (n === 0 || n === 8 ? 0 : n < 8 ? 1 : 2);
export const GROUP = { 1: 'lisas', 2: 'listradas' };
export const FOUL_MIN = 4; // bola da vez: falta vale no mínimo isto
const { R } = B;
const q = (x, k) => Math.round(x * k) / k;
const tb = g => B.getTable(g.tab);
const lowest = balls => balls.reduce((m, b) => (b.n && b.n < m ? b.n : m), 99);
export const pointsLeft = balls => balls.reduce((t, b) => t + b.n, 0);

// Em quais bolas este lugar pode bater primeiro agora?
export function targets(g, seat, balls = g.balls) {
  if (g.mode !== '8') { const lo = lowest(balls); return lo < 99 ? [lo] : []; }
  if (g.brk) return balls.filter(b => b.n).map(b => b.n);
  const my = g.grp[seat];
  if (!my) return balls.filter(b => b.n && b.n !== 8).map(b => b.n);
  const own = balls.filter(b => groupOf(b.n) === my).map(b => b.n);
  return own.length ? own : [8];
}
export const onEight = (g, seat) => g.mode === '8' && !g.brk && !!g.grp[seat] && !g.balls.some(b => groupOf(b.n) === g.grp[seat]);

// ---------- partida ----------
export function start(room, now) {
  const prev = room.g;
  const breaker = prev && prev.breaker != null ? 1 - prev.breaker : rnd(2); // na revanche, sai o outro
  const mode = MODES[room.settings.modo] ? String(room.settings.modo) : '8', tab = TABLES[room.settings.mesa] ? room.settings.mesa : 'bar';
  const T = B.getTable(tab);
  const rackOf = mode === '9' ? B.rack9 : mode === 'vez' ? B.rack10 : B.rack;
  const balls = rackOf(rnd, T).map(b => ({ n: b.n, x: b.x, y: b.y }));
  const same = prev && prev.mode === mode;
  room.g = newDuel(room, now, {
    mode, tab, balls, grp: [0, 0], pts: [0, 0], breaker, brk: true, hand: 'k', shot: null, pend: null, rollEnd: 0, aim: null, aimAt: 0,
    plan: null, sid: 0, series: same ? prev.series || [0, 0] : [0, 0], last: null,
  });
  fx(room, { k: 'stamp', t: `${MODES[mode]}!`, small: true });
  turn(room, now, breaker, 900);
}

function turn(room, now, seat, extra = 0) {
  const g = room.g;
  g.plan = null; g.aim = null;
  const lo = lowest(g.balls);
  const label = g.brk ? ' (saída)' : g.hand ? ' (bola na mão)' : onEight(g, seat) ? ' (na 8)' : g.mode === '9' && lo === 9 ? ' (na 9)' : g.mode === 'vez' && lo < 99 ? ` (na ${lo})` : '';
  beginTurn(room, now, seat, extra, label);
  if (g.autoTurn) g.nextAt += 600 + rnd(700); // bot "pensa" um pouco antes de mirar
}

// Tacada já validada: simula, guarda o filme (início + tacada) e deixa a regra pro fim da animação.
function shoot(room, seat, s, now) {
  const g = room.g, T = tb(g);
  const start = g.balls.map(b => ({ ...b }));
  if (g.hand) {
    let cb = start.find(b => b.n === 0);
    if (!cb) { cb = { n: 0, x: 0, y: 0 }; start.unshift(cb); }
    cb.x = s.cx; cb.y = s.cy;
  }
  const cue = { dx: s.dx, dy: s.dy, v: s.v, a: s.a, b: s.b };
  const r = B.simulate(start.map(b => B.mk(b.n, b.x, b.y)), cue, T);
  const dur = Math.round(r.t * 1000);
  g.shot = { id: ++g.sid, s: seat, start, cue, at: now, dur };
  g.pend = {
    events: r.events.map(e => ({ ...e })), balls: r.balls.filter(b => b.on).map(b => ({ n: b.n, x: b.x, y: b.y })),
    call: s.call ?? -1, eight: onEight(g, seat), low: lowest(g.balls),
  };
  g.phase = 'roll'; g.rollEnd = now + dur + 650; g.nextAt = g.rollEnd; g.deadline = 0; g.aim = null; g.plan = null;
  g.msg = `${seatName(room, seat)} tacou…`;
}

// o que aconteceu na tacada
function readShot(ev) {
  let first = 0, firstT = Infinity;
  for (const e of ev) if (e.k === 'b' && (e.a === 0 || e.b === 0)) { first = e.a === 0 ? e.b : e.a; firstT = e.t; break; }
  const pots = ev.filter(e => e.k === 'p');
  return {
    first, pots, scratch: pots.some(e => e.a === 0), obj: pots.filter(e => e.a !== 0).map(e => e.a),
    railAfter: ev.some(e => e.k === 'r' && e.t >= firstT),
  };
}

// Bolas paradas: aplica a regra.
function commit(room, now) {
  const g = room.g, P = g.pend;
  g.pend = null; g.phase = 'play';
  const wasBreak = g.brk;
  g.brk = false;
  g.balls = P.balls;
  const r = readShot(P.events);
  if (g.mode === '9') return commit9(room, now, P, r, wasBreak);
  if (g.mode === 'vez') return commitVez(room, now, P, r, wasBreak);
  return commit8(room, now, P, r, wasBreak);
}
// falta comum aos modos da bola da vez (9 e pontos)
function lowFoul(r, low, wasBreak) {
  if (r.scratch) return 'A branca caiu';
  if (!r.first) return 'Não bateu em nenhuma bola';
  if (r.first !== low) return `Tinha que bater primeiro na ${low}`;
  if (!wasBreak && !r.obj.length && !r.railAfter) return 'Nenhuma bola foi na tabela';
  return '';
}
// passa a vez (com ou sem falta) ou continua
function next(room, now, seat, foul, keep) {
  const g = room.g, opp = 1 - seat;
  if (foul) {
    g.hand = 'a';
    talk(room, seat, 'oops', 'sad', 300, 0.35);
    talk(room, opp, 'gift', 'mock', 1100, 0.25);
    return turn(room, now, opp, 400);
  }
  g.hand = '';
  if (keep) return turn(room, now, seat);
  if (Math.random() < 0.12) talk(room, seat, 'lose', 'sad', 200, 1);
  turn(room, now, opp, 200);
}

function commit8(room, now, P, r, wasBreak) {
  const g = room.g, seat = g.shot.s, opp = 1 - seat;
  const { first, scratch, obj, railAfter, pots } = r;
  const myG = g.grp[seat], at8 = P.eight;
  let foul = '';
  if (scratch) foul = 'A branca caiu';
  else if (!first) foul = 'Não bateu em nenhuma bola';
  else if (!wasBreak) {
    const okFirst = at8 ? first === 8 : myG ? groupOf(first) === myG : first !== 8;
    if (!okFirst) foul = at8 ? 'Tinha que bater na 8 primeiro' : first === 8 ? 'Bateu na 8 primeiro' : 'Bateu primeiro na bola do outro';
    else if (!obj.length && !railAfter) foul = 'Nenhuma bola foi na tabela';
  }
  g.last = { id: g.shot.id, s: seat, foul, pots: obj, scratch };
  // bola 8
  if (obj.includes(8)) {
    if (wasBreak) {
      B.respot(g.balls, 8, tb(g));
      fx(room, { k: 'stamp', t: 'A 8 caiu na saída: volta pro lugar', small: true });
    } else {
      const p8 = pots.find(e => e.a === 8).p;
      if (at8 && !foul && p8 === P.call) return win(room, seat, 'eight', `${seatName(room, seat)} matou a 8 e venceu!`);
      const why = !at8 ? 'matou a 8 antes da hora' : foul ? 'matou a 8 com falta' : 'matou a 8 na caçapa errada';
      return win(room, opp, 'eight-foul', `${seatName(room, seat)} ${why}`);
    }
  }
  // grupos: o primeiro que encaçapa direito depois da saída escolhe
  if (!wasBreak && !foul && !myG) {
    const f = obj.find(n => n !== 8);
    if (f) {
      g.grp[seat] = groupOf(f); g.grp[opp] = 3 - groupOf(f);
      fx(room, { k: 'stamp', t: `${seatName(room, seat)}: ${GROUP[g.grp[seat]]}`, small: true, grp: g.grp[seat], s: seat });
    }
  }
  if (scratch) placeCue(g);
  if (foul) fx(room, { k: 'foul', t: foul, s: seat });
  const mine = g.grp[seat] ? obj.some(n => groupOf(n) === g.grp[seat]) : obj.some(n => n !== 8);
  if (!foul && !wasBreak && obj.length >= 2 && mine) talk(room, seat, 'win', 'brag', 200, 0.4);
  next(room, now, seat, foul, wasBreak ? obj.length > 0 : mine);
}

function commit9(room, now, P, r, wasBreak) {
  const g = room.g, seat = g.shot.s;
  const foul = lowFoul(r, P.low, wasBreak);
  g.last = { id: g.shot.id, s: seat, foul, pots: r.obj, scratch: r.scratch };
  if (r.obj.includes(9)) {
    if (!foul) return win(room, seat, 'nine', wasBreak ? `${seatName(room, seat)} matou a 9 na saída!` : `${seatName(room, seat)} matou a 9 e venceu!`);
    B.respot(g.balls, 9, tb(g));
    fx(room, { k: 'stamp', t: 'A 9 caiu com falta: volta pra mesa', small: true });
  }
  if (r.scratch) placeCue(g);
  if (foul) fx(room, { k: 'foul', t: foul, s: seat });
  else if (r.obj.length >= 2) talk(room, seat, 'win', 'brag', 200, 0.4);
  next(room, now, seat, foul, r.obj.length > 0);
}

function commitVez(room, now, P, r, wasBreak) {
  const g = room.g, seat = g.shot.s, opp = 1 - seat;
  const foul = lowFoul(r, P.low, wasBreak);
  let gain = 0, pen = 0;
  if (foul) {
    pen = Math.max(FOUL_MIN, P.low < 99 ? P.low : 0);
    g.pts[opp] += pen;
    for (const n of r.obj.sort((a, b) => a - b)) B.respot(g.balls, n, tb(g));
    fx(room, { k: 'foul', t: `${foul} · +${pen} pra ${seatName(room, opp)}`, s: seat });
    if (r.obj.length) fx(room, { k: 'stamp', t: r.obj.length > 1 ? 'As bolas da falta voltam pra mesa' : `A ${r.obj[0]} volta pra mesa`, small: true });
  } else if (r.obj.length) {
    gain = r.obj.reduce((t, n) => t + n, 0);
    g.pts[seat] += gain;
    fx(room, { k: 'pts', t: `+${gain}`, s: seat });
    if (r.obj.length >= 2) talk(room, seat, 'win', 'brag', 200, 0.4);
  }
  g.last = { id: g.shot.id, s: seat, foul, pots: r.obj, scratch: r.scratch, gain, pen };
  if (r.scratch) placeCue(g);
  const left = pointsLeft(g.balls), [a, b] = g.pts;
  if (!left || Math.abs(a - b) > left) {
    const w = a === b ? seat : a > b ? 0 : 1;
    return win(room, w, 'points', left ? `${seatName(room, w)} fez ${g.pts[w]} pontos: não dá mais pra virar!` : `${seatName(room, w)} venceu por ${g.pts[w]} a ${g.pts[1 - w]}!`);
  }
  next(room, now, seat, foul, !foul && r.obj.length > 0);
}

function win(room, w, why, text) {
  const g = room.g;
  g.series = g.series.map((x, i) => x + (i === w ? 1 : 0));
  g.hand = '';
  const stamp = why === 'eight' ? 'MATOU A 8!' : why === 'nine' ? 'MATOU A 9!' : 'FIM DE JOGO!';
  finish(room, w, why, text, stamp);
}

// branca de volta pra mesa (quem vai jogar escolhe o lugar; isto é só o ponto inicial)
function placeCue(g) {
  if (g.balls.some(b => b.n === 0)) return;
  const T = tb(g);
  for (let k = 0; k < 60; k++) {
    const y = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.03;
    if (B.freeSpot(g.balls, T.HEAD_X, y, false, T)) { g.balls.unshift({ n: 0, x: T.HEAD_X, y }); return; }
  }
  g.balls.unshift({ n: 0, x: -T.HL + 0.1, y: 0 });
}

// ---------- ações ----------
export function act(room, seat, a, now) {
  const g = room.g;
  if (!g || seat < 0) fail('Você não está jogando');
  g.now = now;
  if (a.t === 'resign') {
    if (g.phase === 'over') fail('A partida acabou');
    g.pend = null;
    win(room, 1 - seat, 'resign', `${seatName(room, seat)} desistiu`);
    return true;
  }
  if (g.phase === 'over') fail('A partida acabou');
  if (a.t === 'aim') {
    if (g.phase !== 'play' || g.turnSeat !== seat) return false;
    if (now - g.aimAt < 90) return false;
    const dx = +a.dx, dy = +a.dy, p = +a.p;
    if (![dx, dy, p].every(Number.isFinite)) return false;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-6) return false;
    g.aim = { dx: q(dx / len, 1e4), dy: q(dy / len, 1e4), p: q(Math.max(0, Math.min(1, p)), 100) };
    if (g.hand && Number.isFinite(+a.cx) && Number.isFinite(+a.cy)) { g.aim.cx = q(+a.cx, 1e4); g.aim.cy = q(+a.cy, 1e4); }
    g.aimAt = now;
    return true;
  }
  if (a.t !== 'shot') fail('Jogada inválida');
  if (g.phase !== 'play') fail('Espera as bolas pararem');
  if (g.turnSeat !== seat) fail('Não é a sua vez');
  shoot(room, seat, cleanShot(g, seat, a), now);
  return true;
}

// Confere e arredonda a tacada (o número arredondado é o que todo mundo simula).
export function cleanShot(g, seat, a) {
  let dx = +a.dx, dy = +a.dy, v = +a.v, sa = +(a.a || 0), sb = +(a.b || 0);
  if (![dx, dy, v, sa, sb].every(Number.isFinite)) fail('Tacada inválida');
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1e-6) fail('Tacada inválida');
  dx = q(dx / len, 1e6); dy = q(dy / len, 1e6);
  v = q(Math.max(0.05, Math.min(VMAX, v)), 1e3);
  const off = sa * sa + sb * sb;
  if (off > 0.25) { const k = 0.5 / Math.sqrt(off); sa *= k; sb *= k; }
  sa = q(sa, 1e3); sb = q(sb, 1e3);
  const s = { dx, dy, v, a: sa, b: sb };
  if (g.hand) {
    const cb = g.balls.find(b => b.n === 0);
    const T = tb(g);
    const cx = Number.isFinite(+a.cx) ? q(+a.cx, 1e5) : cb ? cb.x : T.HEAD_X;
    const cy = Number.isFinite(+a.cy) ? q(+a.cy, 1e5) : cb ? cb.y : 0;
    if (!B.freeSpot(g.balls, cx, cy, g.hand === 'k', T)) fail(g.hand === 'k' ? 'Na saída a branca fica atrás da linha' : 'Não dá pra pôr a branca aí');
    s.cx = cx; s.cy = cy;
  }
  if (onEight(g, seat)) {
    const c = +a.call;
    if (!Number.isInteger(c) || c < 0 || c >= tb(g).pockets.length) fail('Escolha a caçapa da bola 8');
    s.call = c;
  }
  return s;
}

// ---------- relógio ----------
export function tick(room, now) {
  const g = room.g;
  if (!g || g.phase === 'over') return false;
  g.now = now;
  if (g.phase === 'roll') { if (now >= g.rollEnd) { commit(room, now); return true; } return false; }
  const seat = g.turnSeat;
  if (g.autoTurn) {
    if (now < g.nextAt) return false;
    const lv = room.seats[seat]?.bot ? room.settings.lv || 'm' : 'f';
    if (!g.plan) { // primeiro mira (todo mundo vê o taco), depois taca
      g.plan = plan(g, seat, lv);
      g.aim = { dx: g.plan.dx, dy: g.plan.dy, p: q(Math.min(1, g.plan.v / VMAX), 100) };
      if (g.hand) { g.aim.cx = g.plan.cx; g.aim.cy = g.plan.cy; }
      g.nextAt = now + 900 + rnd(700);
      return true;
    }
    shoot(room, seat, cleanShot(g, seat, g.plan), now);
    return true;
  }
  if (isAuto(room, seat, now)) { if (now >= g.turnAt + 600) { shoot(room, seat, cleanShot(g, seat, plan(g, seat, 'f')), now); return true; } return false; }
  if (g.deadline && now >= g.deadline) { strike(room, seat); shoot(room, seat, cleanShot(g, seat, plan(g, seat, 'f')), now); return true; }
  return false;
}
export function nextAt(room) {
  const g = room.g;
  if (!g || g.phase === 'over') return null;
  if (g.phase === 'roll') return g.rollEnd;
  let t = g.nextAt || null;
  if (!g.autoTurn) t = Math.min(g.deadline || Infinity, humanDueAt(room, g.turnSeat, 0));
  return Number.isFinite(t) && t ? t : null;
}

export function view(room, me) {
  const g = room.g;
  const rolling = g.phase === 'roll';
  return {
    phase: g.phase, turn: g.turnSeat, balls: rolling ? g.shot.start : g.balls, grp: g.grp, brk: g.brk, hand: rolling ? '' : g.hand,
    shot: g.shot, aim: g.aim, last: rolling ? null : g.last, eight: !rolling && g.phase === 'play' && onEight(g, g.turnSeat),
    mode: g.mode, tab: g.tab, pts: g.pts,
    targets: g.phase === 'play' ? targets(g, g.turnSeat) : [], series: g.series, breaker: g.breaker,
    result: g.result, winner: g.winner, ranking: g.ranking, draw: g.draw, msg: g.msg, deadline: g.deadline, fx: g.fx,
    can: { shoot: me >= 0 && g.phase === 'play' && g.turnSeat === me },
  };
}

// ---------- bot ----------
// Procura tacadas de verdade: pra cada bola que pode bater e cada caçapa, vê se o caminho está livre,
// testa algumas forças e efeitos com a física de verdade (corrigindo o "throw" na mira) e escolhe a
// que encaçapa e deixa a branca bem pra próxima. Depois treme a mão conforme o nível.
const NOISE = { f: [0.009, 0.12, 0.12], m: [0.004, 0.06, 0.06], d: [0.0016, 0.03, 0.03] }; // mira (rad), força, efeito
const BUDGET = { f: 10, m: 26, d: 48 }; // quantas simulações cada nível pode testar
function gauss() { let u = 0; for (let k = 0; k < 6; k++) u += rnd(1e6) / 1e6; return (u - 3) / Math.sqrt(0.5); }
const unit = (x, y) => { const l = Math.sqrt(x * x + y * y) || 1; return [x / l, y / l]; };

// caminho livre entre dois pontos (nenhuma bola no meio, fora as citadas)
function clear(balls, x1, y1, x2, y2, s1, s2, c = 2 * R) {
  const ex = x2 - x1, ey = y2 - y1, l2 = ex * ex + ey * ey || 1e-9;
  for (const b of balls) {
    if (b.n === s1 || b.n === s2) continue;
    let t = ((b.x - x1) * ex + (b.y - y1) * ey) / l2;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const px = x1 + ex * t - b.x, py = y1 + ey * t - b.y;
    if (px * px + py * py < c * c) return false;
  }
  return true;
}
// linhas de tacada direta a partir da branca em (cx, cy)
export function lines(balls, cx, cy, tg, T = B.TABLE) {
  const out = [];
  for (const n of tg) {
    const O = balls.find(b => b.n === n);
    if (!O) continue;
    for (const pk of T.pockets) {
      const [ax, ay] = pk.aim;
      const d2 = Math.sqrt((ax - O.x) * (ax - O.x) + (ay - O.y) * (ay - O.y));
      if (d2 < 1e-4) continue;
      const ux = (ax - O.x) / d2, uy = (ay - O.y) / d2;
      const [ox, oy] = unit(pk.out[0], pk.out[1]);
      if (ux * ox + uy * oy < (pk.kind === 'c' ? 0.62 : 0.5)) continue; // ângulo de entrada impossível
      const gx = O.x - 2 * R * ux, gy = O.y - 2 * R * uy;
      const d1 = Math.sqrt((gx - cx) * (gx - cx) + (gy - cy) * (gy - cy));
      if (d1 < 1e-4) continue;
      const wx = (gx - cx) / d1, wy = (gy - cy) / d1, cut = wx * ux + wy * uy;
      if (cut < 0.3) continue; // corte fino demais (mais de ~72°)
      if (!clear(balls, cx, cy, gx, gy, 0, n)) continue;
      if (!clear(balls, O.x, O.y, ax, ay, n, 0, 2 * R - 0.004)) continue;
      out.push({ n, pk: pk.id, dx: wx, dy: wy, d1, d2, cut, score: (d1 + 1.6 * d2) / (cut * cut) });
    }
  }
  return out.sort((a, b) => a.score - b.score);
}
// velocidade que leva a bola da vez até a caçapa chegando ainda com um pouco de força
function baseSpeed(L) {
  const vob = Math.sqrt(0.235 * L.d2 + 0.2) * 1.4;
  const vc = vob / (0.97 * L.cut);
  return Math.min(6.5, Math.max(0.9, 1.4 * Math.sqrt(vc * vc + 0.235 * L.d1)));
}
const rot = (dx, dy, t) => { const c = Math.cos(t), s = Math.sin(t); return [dx * c - dy * s, dx * s + dy * c]; };

function trial(g, seat, balls, cx, cy, shot) {
  const bs = balls.map(b => B.mk(b.n, b.n === 0 ? cx : b.x, b.n === 0 ? cy : b.y));
  if (!bs.some(b => b.n === 0)) bs.unshift(B.mk(0, cx, cy));
  const r = B.simulate(bs, shot, tb(g));
  const { first, pots, scratch, railAfter } = readShot(r.events);
  const obj = pots.filter(e => e.a !== 0);
  const tg = targets(g, seat, balls);
  const legalFirst = tg.includes(first) && (g.mode !== '8' || g.grp[seat] || first !== 8 || g.brk);
  const foul = scratch || !first || !legalFirst || (!obj.length && !railAfter);
  const p8 = g.mode === '8' ? obj.find(e => e.a === 8) : null;
  const win9 = g.mode === '9' && !foul && obj.some(e => e.a === 9);
  const mine = g.mode !== '8' ? obj : obj.filter(e => e.a !== 8 && (!g.grp[seat] || groupOf(e.a) === g.grp[seat]));
  const left = r.balls.filter(b => b.on);
  const cue = left.find(b => b.n === 0);
  return { foul, scratch, p8, win9, mine, left, cue, obj, value: obj.reduce((t, e) => t + e.a, 0) };
}
// quantas tacadas boas a branca deixa pra quem joga em seguida
function leave(g, seat, res, who) {
  if (!res.cue) return 0;
  const after = res.left.filter(b => b.n);
  let tg;
  if (g.mode !== '8') { const lo = lowest(after); tg = lo < 99 ? [lo] : []; }
  else {
    const grp = g.grp[who] || 0;
    tg = grp ? after.filter(b => groupOf(b.n) === grp).map(b => b.n) : after.filter(b => b.n !== 8).map(b => b.n);
    if (grp && !tg.length) tg = [8];
  }
  const ls = lines(after, res.cue.x, res.cue.y, tg, tb(g));
  return ls.length ? Math.min(3, ls.filter(l => l.score < 4).length) + 2 / ls[0].score : 0;
}

export function plan(g, seat, lv = 'm') {
  const s = think(g, seat, lv);
  if (onEight(g, seat) && !Number.isInteger(s.call)) s.call = nearestPocket(tb(g), g.balls.find(b => b.n === 8));
  if (!onEight(g, seat)) delete s.call;
  if (!g.hand) { delete s.cx; delete s.cy; }
  return s;
}
function think(g, seat, lv) {
  const [ea, ev, es] = NOISE[lv] || NOISE.m;
  const T = tb(g);
  const shake = s => {
    const [dx, dy] = rot(s.dx, s.dy, gauss() * ea);
    return { ...s, dx, dy, v: Math.max(0.3, Math.min(VMAX, s.v * (1 + gauss() * ev))), a: (s.a || 0) + gauss() * es * 0.3, b: (s.b || 0) + gauss() * es };
  };
  // saída: branca perto do meio da linha, pancada no bico do triângulo
  if (g.brk) {
    const cx = T.HEAD_X, cy = q((rnd(9) - 4) * 0.02, 1e5);
    const ob = g.balls.filter(b => b.n).reduce((m, b) => (b.x < m.x ? b : m));
    const [dx, dy] = unit(ob.x - cx, ob.y - cy);
    const v = { f: 7.4, m: 8.6, d: 9.6 }[lv] || 8.6;
    return shake({ dx, dy, v, a: 0, b: -0.12, cx, cy });
  }
  const balls = g.balls;
  let budget = BUDGET[lv] || BUDGET.m;
  let cx, cy;
  const tg = targets(g, seat, balls);
  if (g.hand) [cx, cy] = placeHand(g, balls, tg);
  else { const cb = balls.find(b => b.n === 0); cx = cb.x; cy = cb.y; }
  const others = balls.filter(b => b.n !== 0);
  const ls = lines(others, cx, cy, tg, T).slice(0, lv === 'f' ? 3 : lv === 'm' ? 5 : 7);
  let best = null;
  const take = (s, res, L, bonus) => {
    const sc = bonus + leave(g, seat, res, seat) * 3 - L.score;
    if (!best || sc > best.sc) best = { s, sc };
  };
  const SPINS = [[1, 0], [1.35, 0.3], [1.35, -0.35], [1.9, 0]];
  outer: for (const L of ls) {
    const v0 = baseSpeed(L);
    for (const [m, b] of SPINS) {
      // mira com correção do throw: tenta reto, depois um tiquinho pra cada lado
      for (const off of [0, 0.006, -0.006, 0.012, -0.012]) {
        if (budget-- <= 0) break outer;
        const [dx, dy] = off ? rot(L.dx, L.dy, off) : [L.dx, L.dy];
        const s = { dx, dy, v: Math.min(VMAX, v0 * m), a: 0, b, cx, cy, call: L.n === 8 ? L.pk : undefined };
        const res = trial(g, seat, balls, cx, cy, s);
        if (res.foul) continue;
        if (g.mode === '8') {
          if (L.n === 8) { if (res.p8 && res.p8.p === L.pk) { take(s, res, L, 1000); break; } continue; }
          if (res.p8) continue; // 8 junto: perde
        }
        if (res.win9) { take(s, res, L, 1000); break; }
        if (res.mine.length) { take(s, res, L, 100 + res.mine.length * 5 + (g.mode === 'vez' ? res.value * 4 : 0)); break; }
      }
    }
  }
  if (best) return shake(best.s);
  return safety(g, seat, balls, cx, cy, tg, budget, shake);
}

// sem tacada boa: bate de leve numa bola sua e tenta não deixar nada fácil pro outro
function safety(g, seat, balls, cx, cy, tg, budget, shake) {
  const opp = 1 - seat;
  let best = null;
  const cands = [];
  for (const n of tg) {
    const O = balls.find(b => b.n === n);
    if (!O) continue;
    for (const side of [0, 1.2, -1.2]) {
      const [ux, uy] = unit(O.x - cx, O.y - cy);
      const tx = O.x - uy * side * R, ty = O.y + ux * side * R;
      if (!clear(balls, cx, cy, tx, ty, 0, n, 1.9 * R)) continue;
      const [dx, dy] = unit(tx - cx, ty - cy);
      cands.push({ n, dx, dy, d: Math.hypot(O.x - cx, O.y - cy) });
    }
  }
  cands.sort((a, b) => a.d - b.d);
  for (const c of cands) {
    for (const v of [1.5, 2.6]) {
      if (budget-- <= -8) break;
      const s = { dx: c.dx, dy: c.dy, v, a: 0, b: 0, cx, cy };
      const res = trial(g, seat, balls, cx, cy, s);
      if (res.foul || res.p8) continue;
      const sc = (res.win9 ? 1000 : 0) + (res.mine.length ? 50 + res.value : 0) - leave(g, seat, res, opp) * 4;
      if (!best || sc > best.sc) best = { s, sc };
    }
  }
  if (best) return shake(best.s);
  // nada limpo: toca na bola mais perto
  const O = tg.map(n => balls.find(b => b.n === n)).filter(Boolean).sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0];
  const [dx, dy] = O ? unit(O.x - cx, O.y - cy) : [1, 0];
  const call = g.mode === '8' && tg.length === 1 && tg[0] === 8 ? nearestPocket(tb(g), O) : undefined;
  return shake({ dx, dy, v: 2, a: 0, b: 0, cx, cy, call });
}
function nearestPocket(T, O) {
  let best = 0, bd = Infinity;
  for (const pk of T.pockets) { const d = Math.hypot(pk.x - (O?.x || 0), pk.y - (O?.y || 0)); if (d < bd) { bd = d; best = pk.id; } }
  return best;
}

// bola na mão: põe a branca reta atrás de uma bola boa de matar
function placeHand(g, balls, tg) {
  const T = tb(g), kitchen = g.hand === 'k';
  const others = balls.filter(b => b.n !== 0);
  let best = null;
  const tryAt = (x, y) => {
    x = q(x, 1e5); y = q(y, 1e5);
    if (!B.freeSpot(others, x, y, kitchen, T)) return;
    const ls = lines(others, x, y, tg, T);
    if (!ls.length) return;
    const sc = ls[0].score - Math.min(3, ls.length) * 0.2;
    if (!best || sc < best.sc) best = { x, y, sc };
  };
  if (kitchen) {
    for (let x = -T.HL + 0.12; x <= T.HEAD_X; x += 0.11) for (let y = -T.HW + 0.1; y <= T.HW - 0.1; y += 0.1) tryAt(x, y);
  } else {
    for (const n of tg) {
      const O = others.find(b => b.n === n);
      if (!O) continue;
      for (const pk of T.pockets) {
        const [ux, uy] = unit(pk.aim[0] - O.x, pk.aim[1] - O.y);
        for (const k of [0.16, 0.3]) for (const ang of [0, 0.25, -0.25]) {
          const [wx, wy] = rot(ux, uy, ang);
          tryAt(O.x - 2 * R * ux - wx * k, O.y - 2 * R * uy - wy * k);
        }
      }
    }
  }
  if (best) return [best.x, best.y];
  const cb = balls.find(b => b.n === 0);
  if (cb && B.freeSpot(others, cb.x, cb.y, kitchen, T)) return [cb.x, cb.y];
  for (let k = 0; k < 60; k++) {
    const y = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.03;
    if (B.freeSpot(others, T.HEAD_X, y, kitchen, T)) return [T.HEAD_X, y];
  }
  return [T.HEAD_X - 0.1, 0];
}
