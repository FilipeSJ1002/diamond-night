// Simulações rápidas do motor: muitas partidas com relógio simulado, jogadas humanas aleatórias,
// checando conservação de fichas e que tudo termina sem erro.
import { createRoom, handle, tick, nextAt, viewFor } from '../public/lib/rooms.js';
import { best } from '../public/lib/poker.js';
import { trickResult } from '../public/lib/palpite.js';
import { randomFleet as randomFleetN } from '../public/lib/naval.js';
import * as MS from '../public/lib/misterio.js';
import * as MG from '../public/lib/magnata.js';
import * as RB from '../public/lib/rabisco.js';
import * as STP from '../public/lib/stop.js';
import * as DOM from '../public/lib/domino.js';
import * as PAL from '../public/lib/palito.js';
import * as CX from '../public/lib/caxeta.js';
import * as XZ from '../public/lib/xadrez.js';
import * as FC from '../public/lib/forca.js';
import * as VH from '../public/lib/velha.js';
import * as BQ from '../public/lib/basquete.js';
import * as PK from '../public/lib/penaltis.js';
import * as DM from '../public/lib/damas.js';
import * as GO from '../public/lib/go.js';
import { PHRASES } from '../public/lib/phrases.js';
import * as BL from '../public/lib/bilhar.js';
import * as SN from '../public/lib/sinuca.js';
import * as BR from '../public/lib/barril.js';
import * as TB from '../public/lib/tubarao.js';
import * as PE from '../public/lib/pescaria.js';
import * as LE from '../public/lib/leilao.js';
import assert from 'node:assert/strict';

let fails = 0;
const check = (name, fn) => { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; try { fn(); console.log('ok  ', name); } catch (e) { fails++; console.log('FAIL', name, '\n', e); } };

check('avaliação de mãos', () => {
  const s = cs => best(cs).s;
  assert.equal(s(['As', 'Ks', 'Qs', 'Js', 'Ts', '2d', '3c'])[0], 8);
  assert.equal(s(['Ah', '2s', '3d', '4c', '5h', '9d', 'Kc'])[0], 4);
  assert.equal(s(['Ah', 'Ad', 'Ac', 'Kd', 'Kh', '2c', '3c'])[0], 6);
  assert.equal(s(['2h', '7h', '9h', 'Jh', 'Kh', 'Ad', 'Ac'])[0], 5);
  assert.equal(s(['2h', '2d', '9h', '9c', 'Kh', 'Ad', '3c'])[0], 2);
});

function simulate({ humans = 1, bots = 3, offline = true, timer = 0, chips = 500, maxSteps = 20000, chaos = false }) {
  let now = 1_000_000;
  const { room, pid, token } = createRoom({ code: 'TEST', game: 'poker', name: 'Ana', offline, now });
  const people = [{ pid, token }];
  for (let h = 1; h < humans; h++) {
    const r = handle(room, { op: 'join', name: 'P' + h }, now);
    people.push({ pid: r.res.pid, token: r.res.token });
  }
  handle(room, { op: 'settings', pid, token, settings: { chips, bb: 20, blindUp: 6, timer } }, now);
  for (let b = 0; b < bots; b++) handle(room, { op: 'addBot', pid, token, seat: room.seats.indexOf(null) }, now);
  handle(room, { op: 'start', pid, token }, now);
  const total = room.seats.filter(Boolean).length * chips;
  let steps = 0;
  while (room.status === 'playing' && steps++ < maxSteps) {
    const sum = room.g.P.reduce((s, p) => s + (p ? p.chips + p.total : 0), 0);
    const settledHand = room.g.phase === 'handover' || room.g.phase === 'over';
    // durante a mão, fichas + apostas = total; depois do pagamento o pote já foi para os vencedores
    if (!settledHand) assert.equal(sum, total, 'fichas não conservadas');
    else assert.equal(room.g.P.reduce((s, p) => s + (p ? p.chips : 0), 0), total, 'pagamento errado');
    // humanos agem às vezes
    for (const pp of people) {
      if (!room.players[pp.pid]) continue;
      const v = viewFor(room, pp.pid, now);
      // ninguém vê cartas alheias antes do showdown
      v.g.seats.forEach((s, i) => { if (s && i !== v.me.seat && !v.g.reveal) assert.ok(s.hole.every(c => c === null), 'vazou carta'); });
      if (v.g.ctl && Math.random() < 0.7) {
        const r = Math.random(), c = v.g.ctl;
        const a = r < 0.15 ? { t: 'fold' } : r < 0.75 || !c.canRaise ? { t: 'call' } : { t: 'raise', to: c.minTo + Math.floor(Math.random() * (c.maxTo - c.minTo + 1)) };
        handle(room, { op: 'act', pid: pp.pid, token: pp.token, a }, now);
      } else if (v.g.phase === 'handover' && Math.random() < 0.3) {
        handle(room, { op: 'act', pid: pp.pid, token: pp.token, a: { t: 'ready' } }, now);
      }
      if (!offline && Math.random() < 0.8) handle(room, { op: 'sync', pid: pp.pid, token: pp.token, touch: true }, now);
    }
    if (chaos && Math.random() < 0.002 && people.length > 1) {
      const pp = people[1 + Math.floor(Math.random() * (people.length - 1))];
      if (room.players[pp.pid]) handle(room, { op: 'leave', pid: pp.pid, token: pp.token }, now);
    }
    const t = nextAt(room);
    now = t ? Math.max(now + 50, Math.min(t, now + 3000)) : now + 500;
    tick(room, now);
  }
  return { room, steps };
}

check('100 partidas offline 1 humano + 3 bots', () => {
  let ended = 0;
  for (let k = 0; k < 100; k++) { const { room } = simulate({}); if (room.status === 'ended') ended++; }
  assert.ok(ended >= 95, `só ${ended} terminaram`);
});
check('40 partidas online 3 humanos + 3 bots com timer', () => {
  for (let k = 0; k < 40; k++) simulate({ humans: 3, bots: 3, offline: false, timer: 20 });
});
check('30 partidas online com gente saindo', () => {
  for (let k = 0; k < 30; k++) simulate({ humans: 4, bots: 2, offline: false, timer: 20, chaos: true });
});
check('heads-up 2 humanos', () => {
  for (let k = 0; k < 40; k++) simulate({ humans: 2, bots: 0, offline: false, timer: 45 });
});

check('lobby: entrar, sentar, remover, anfitrião', () => {
  const now = 1;
  const { room, pid, token } = createRoom({ code: 'ABCD', game: 'poker', name: 'Ana', now });
  const b = handle(room, { op: 'join', name: 'Beto' }, now).res;
  assert.equal(room.seats[1].pid, b.pid);
  handle(room, { op: 'sit', pid: b.pid, token: b.token, seat: 4 }, now);
  assert.equal(room.seats[4].pid, b.pid); assert.equal(room.seats[1], null);
  assert.throws(() => handle(room, { op: 'start', pid: b.pid, token: b.token }, now));
  handle(room, { op: 'fillBots', pid, token }, now);
  assert.equal(room.seats.filter(Boolean).length, 6);
  handle(room, { op: 'remove', pid, token, seat: 1 }, now);
  assert.equal(room.seats[1], null);
  handle(room, { op: 'leave', pid, token }, now);
  assert.equal(room.hostId, b.pid);
  const r2 = handle(room, { op: 'join', pid: b.pid, token: b.token }, now).res;
  assert.equal(r2.pid, b.pid);
  assert.throws(() => handle(room, { op: 'sync', pid: b.pid, token: 'x' }, now));
});

function simTruco({ humans = 1, offline = true, timer = 0, maxSteps = 40000, chaos = false }) {
  let now = 5_000_000;
  const { room, pid, token } = createRoom({ code: 'TRCO', game: 'truco', name: 'Ana', offline, now });
  const people = [{ pid, token }];
  for (let h = 1; h < humans; h++) { const r = handle(room, { op: 'join', name: 'P' + h }, now); people.push({ pid: r.res.pid, token: r.res.token }); }
  handle(room, { op: 'settings', pid, token, settings: { timer } }, now);
  handle(room, { op: 'fillBots', pid, token }, now);
  handle(room, { op: 'start', pid, token }, now);
  let steps = 0;
  const stats = { calls: 0, runs: 0, hands: 0 };
  while (room.status === 'playing' && steps++ < maxSteps) {
    const g = room.g;
    assert.ok(g.score.every(x => x >= 0 && x <= 15), 'placar fora');
    for (const pp of people) {
      if (!room.players[pp.pid]) continue;
      const v = viewFor(room, pp.pid, now), tg = v.g, me = v.me.seat;
      tg.hands.forEach((h, i) => {
        if (i === me) return;
        const mateOk = tg.showMate && i === (me + 2) % 4;
        if (!mateOk) assert.ok(h.every(c => c === null), 'vazou carta do truco');
      });
      tg.fx.forEach(e => assert.ok(!e.vis || e.vis.includes(me), 'fx privado vazou'));
      const send = a => { try { handle(room, { op: 'act', pid: pp.pid, token: pp.token, a }, now); } catch (e) { if (!/vez|dá|com você|Agora|responder/.test(e.message)) throw e; } };
      const r = Math.random();
      if (tg.can.answer && r < 0.6) send({ t: tg.can.up && Math.random() < 0.2 ? 'up' : Math.random() < 0.7 ? 'acc' : 'run' });
      else if (tg.can.truco && r < 0.15) { stats.calls++; send({ t: 'truco' }); }
      else if (tg.can.play && r < 0.6) send({ t: 'play', k: Math.floor(Math.random() * tg.hands[me].length) });
      else if (tg.can.sig && r < 0.03) send({ t: 'sig', s: ['wink', 'brows', 'side', 'tongue', 'bite', 'blank'][Math.random() * 6 | 0] });
      else if (tg.can.askSig && r < 0.01) send({ t: 'askSig' });
      else if (r < 0.01) send({ t: 'zoar' });
      else if (tg.phase === 'end' && r < 0.3) send({ t: 'ready' });
      if (!offline) handle(room, { op: 'sync', pid: pp.pid, token: pp.token, touch: true }, now);
    }
    if (chaos && Math.random() < 0.001 && people.length > 1) {
      const pp = people[1 + Math.floor(Math.random() * (people.length - 1))];
      if (room.players[pp.pid]) handle(room, { op: 'leave', pid: pp.pid, token: pp.token }, now);
    }
    const t = nextAt(room);
    now = t ? Math.max(now + 50, Math.min(t, now + 2000)) : now + 300;
    tick(room, now);
  }
  return { room, steps };
}
check('voz: lista de quem está na conversa e personagem trocado no lobby', () => {
  const now = 1;
  const { room, pid, token } = createRoom({ code: 'VOZE', game: 'poker', name: 'Ana', now });
  const b = handle(room, { op: 'join', name: 'Beto' }, now).res;
  handle(room, { op: 'voice', pid, token, on: true, peer: 'diamondnight-v1-voze' }, now);
  handle(room, { op: 'voice', pid: b.pid, token: b.token, on: true, peer: 'abc-123', muted: true }, now);
  let v = viewFor(room, pid, now);
  assert.deepEqual(v.voice.map(x => [x.name, x.peer, x.muted]), [['Ana', 'diamondnight-v1-voze', false], ['Beto', 'abc-123', true]]);
  assert.throws(() => handle(room, { op: 'voice', pid, token, on: true, peer: '<img src=x>' }, now));
  // sumiu da sala: sai da lista; reconectou: o registro velho é apagado
  room.players[b.pid].lastSeen = now - 60000;
  assert.equal(viewFor(room, pid, now).voice.length, 1);
  handle(room, { op: 'join', pid: b.pid, token: b.token }, now);
  assert.equal(room.players[b.pid].voice, undefined);
  handle(room, { op: 'voice', pid, token, on: false }, now);
  assert.equal(viewFor(room, pid, now).voice.length, 0);
  // personagem montado vai pra sala filtrado; lixo vira visual padrão
  handle(room, { op: 'look', pid: b.pid, token: b.token, av: { skin: '#123456', hat: 'crown', hatc: 'red;x', evil: '<script>' } }, now);
  const av = viewFor(room, pid, now).seats[1].av;
  assert.equal(av.hat, 'crown'); assert.equal(av.hatc, undefined); assert.equal(av.evil, undefined);
  const off = createRoom({ code: 'SOLO', game: 'poker', name: 'Eu', offline: true, now });
  assert.throws(() => handle(off.room, { op: 'voice', pid: off.pid, token: off.token, on: true, peer: 'abcd' }, now));
});

check('truco: 60 partidas offline 1 humano + 3 bots', () => {
  let ended = 0;
  for (let k = 0; k < 60; k++) { const { room } = simTruco({}); if (room.status === 'ended') { ended++; assert.ok(room.g.score.includes(15)); } }
  assert.equal(ended, 60);
});
check('truco: 30 partidas online 4 humanos com timer', () => {
  for (let k = 0; k < 30; k++) { const { room } = simTruco({ humans: 4, offline: false, timer: 20 }); assert.equal(room.status, 'ended'); }
});
check('truco: 30 partidas online 2 humanos saindo', () => {
  for (let k = 0; k < 30; k++) { const { room } = simTruco({ humans: 2, offline: false, timer: 20, chaos: true }); assert.equal(room.status, 'ended'); }
});
check('truco: precisa da mesa cheia', () => {
  const { room, pid, token } = createRoom({ code: 'X', game: 'truco', name: 'A' });
  assert.throws(() => handle(room, { op: 'start', pid, token }), /complete com bots/);
  handle(room, { op: 'fillBots', pid, token });
  assert.deepEqual(room.seats.slice(1).map(s => s.name), ['Zé do Bar', 'Tonhão', 'Dona Cida']);
});

function simGeneric(game, { humans = 1, bots = 3, offline = true, timer = 0, settings = {}, onStep, maxSteps = 60000 }) {
  let now = 9_000_000;
  const { room, pid, token } = createRoom({ code: 'GEN', game, name: 'Ana', offline, now });
  const people = [{ pid, token }];
  for (let h = 1; h < humans; h++) { const r = handle(room, { op: 'join', name: 'P' + h }, now); people.push({ pid: r.res.pid, token: r.res.token }); }
  handle(room, { op: 'settings', pid, token, settings: { ...settings, timer } }, now);
  for (let b = 0; b < bots; b++) handle(room, { op: 'addBot', pid, token, seat: room.seats.indexOf(null) }, now);
  handle(room, { op: 'start', pid, token }, now);
  let steps = 0;
  while (room.status === 'playing' && steps++ < maxSteps) {
    for (const pp of people) {
      if (!room.players[pp.pid]) continue;
      const v = viewFor(room, pp.pid, now);
      const send = a => { try { handle(room, { op: 'act', pid: pp.pid, token: pp.token, a }, now); } catch (e) { if (!/vez|inválid|Não|Espera|Compre|pegar|gritar|Escolha|combina|Jogue/.test(e.message)) throw e; } };
      onStep(room, v, send);
      if (!offline) handle(room, { op: 'sync', pid: pp.pid, token: pp.token, touch: true }, now);
    }
    const t = nextAt(room);
    now = t ? Math.max(now + 50, Math.min(t, now + 2000)) : now + 300;
    tick(room, now);
  }
  return room;
}
const palpiteStep = (room, v, send) => {
  const g = v.g, me = v.me.seat, R = room.g;
  assert.ok(R.lives.every(l => l >= 0), 'vida negativa');
  g.hands.forEach((h, i) => {
    if (g.n === 1) { if (i === me) assert.ok(h.every(c => c === null), 'viu a própria carta na testa'); }
    else if (i !== me) assert.ok(h.every(c => c === null), 'vazou carta (fodinha)');
  });
  if (R.phase === 'play' && R.trick.length === 0 && R.done === 0) {
    const al = R.lives.map((l, i) => (l > 0 ? i : -1)).filter(i => i >= 0);
    assert.notEqual(al.reduce((s, i) => s + R.bets[i], 0), R.n, 'soma dos palpites fechou');
  }
  if (g.can.bet) {
    const opts = [...Array(g.n + 1).keys()].filter(x => x !== g.can.bet.forbidden);
    send({ t: 'bet', v: opts[Math.random() * opts.length | 0] });
  } else if (g.can.play && Math.random() < 0.7) send({ t: 'play', k: Math.random() * g.hands[me].length | 0 });
  else if (g.phase === 'score' && Math.random() < 0.3) send({ t: 'ready' });
};
const maumauStep = (room, v, send) => {
  const g = v.g, me = v.me.seat, R = room.g;
  const total = R.hands.reduce((s, h) => s + h.length, 0) + R.draw.length + R.pile.length;
  assert.equal(total, 52, 'cartas do mau-mau não conservadas');
  g.hands.forEach((h, i) => { if (i !== me) assert.ok(h.every(c => c === null), 'vazou carta (mau-mau)'); });
  if (g.can.mau && Math.random() < 0.6) send({ t: 'mau' });
  if (g.can.catch != null && Math.random() < 0.05) send({ t: 'catch' });
  if (g.can.play.length && Math.random() < 0.7) {
    const k = g.can.play[Math.random() * g.can.play.length | 0];
    send({ t: 'play', k, suit: 'shdc'[Math.random() * 4 | 0] });
  } else if (g.can.pass && Math.random() < 0.5) send({ t: 'pass' });
  else if (g.can.draw && !g.can.play.length && Math.random() < 0.7) send({ t: 'draw' });
  else if (g.phase === 'round' && Math.random() < 0.3) send({ t: 'ready' });
};
check('fodinha: 60 partidas offline (1 humano + 3 bots)', () => {
  for (let k = 0; k < 60; k++) { const r = simGeneric('palpite', { onStep: palpiteStep }); assert.equal(r.status, 'ended'); }
});
check('fodinha: 25 partidas online 3 humanos + 3 bots, 7 vidas, até 7 cartas', () => {
  for (let k = 0; k < 25; k++) { const r = simGeneric('palpite', { humans: 3, bots: 3, offline: false, timer: 20, settings: { lives: 7, maxCards: 7 }, onStep: palpiteStep }); assert.equal(r.status, 'ended'); }
});
check('fodinha: embuchar (cartas iguais se anulam)', () => {
  const r = trickResult([{ seat: 0, card: '3s' }, { seat: 1, card: '3h' }, { seat: 2, card: 'Kd' }], '7c');
  assert.equal(r.win, 2); assert.deepEqual(r.cancelled, [0, 1]);
  const m = trickResult([{ seat: 0, card: '5s' }, { seat: 1, card: '5h' }], '7c');
  assert.equal(m.win, null);
  const z = trickResult([{ seat: 0, card: 'Qc' }, { seat: 1, card: 'Qd' }], '7c'); // Q é manilha com vira 7
  assert.equal(z.win, 0);
});
check('mau-mau: 60 partidas offline (1 humano + 3 bots)', () => {
  for (let k = 0; k < 60; k++) { const r = simGeneric('maumau', { onStep: maumauStep }); assert.equal(r.status, 'ended'); }
});
check('mau-mau: 25 partidas online 4 humanos + 2 bots, até 5', () => {
  for (let k = 0; k < 25; k++) { const r = simGeneric('maumau', { humans: 4, bots: 2, offline: false, timer: 20, settings: { target: 5 }, onStep: maumauStep }); assert.equal(r.status, 'ended'); }
});
check('arremesso: bot leva tomate e às vezes revida', () => {
  let back = 0;
  for (let k = 0; k < 40; k++) {
    const { room, pid, token } = createRoom({ code: 'T', game: 'maumau', name: 'Ana' });
    handle(room, { op: 'fillBots', pid, token });
    handle(room, { op: 'throw', pid, token, to: 1, item: 'tomate' });
    const th = room.feed.filter(f => f.kind === 'throw');
    assert.ok(th[0].line, 'bot sem fala ao levar tomate');
    if (th.length > 1) { back++; assert.equal(th[1].to, 0); }
  }
  assert.ok(back > 5 && back < 35, 'revide fora do esperado: ' + back);
});

const ludoStep = (room, v, send) => {
  const g = v.g, R = room.g;
  for (const c of R.cols) assert.ok(R.pos[c].every(p => p >= -1 && p <= 56), 'peão fora do tabuleiro');
  if (g.can.roll && Math.random() < 0.8) send({ t: 'roll' });
  else if (g.can.move.length && Math.random() < 0.8) send({ t: 'move', i: g.can.move[Math.random() * g.can.move.length | 0] });
};
check('ludo: 40 partidas 4 cores (1 humano + 3 bots)', () => {
  for (let k = 0; k < 40; k++) { const r = simGeneric('ludo', { onStep: ludoStep, maxSteps: 120000 }); assert.equal(r.status, 'ended'); }
});
check('ludo: 30 partidas 2 cores online com timer', () => {
  for (let k = 0; k < 30; k++) { const r = simGeneric('ludo', { humans: 2, bots: 0, offline: false, timer: 20, settings: { mode: 2 }, onStep: ludoStep, maxSteps: 120000 }); assert.equal(r.status, 'ended'); }
});
check('ludo: comer manda o peão pra base', () => {
  const { room, pid, token } = createRoom({ code: 'L', game: 'ludo', name: 'A', offline: true });
  handle(room, { op: 'settings', pid, token, settings: { mode: 2 } });
  handle(room, { op: 'fillBots', pid, token });
  handle(room, { op: 'start', pid, token });
  const g = room.g; let now = Date.now() + 5000;
  g.pos.r = [3, -1, -1, -1]; g.pos.b = [-1, -1, -1, -1];
  // azul (início 26) em casa absoluta 5 = posição 31 do azul; vermelho em 3 tirando 2 cai em 5 e come
  g.pos.b[0] = (5 - 26 + 52) % 52;
  g.turn = 0; g.phase = 'move'; g.dice = 2; g.rolled = true; g.autoMove = null; g.autoTurn = false;
  handle(room, { op: 'act', pid, token, a: { t: 'move', i: 0 } }, now);
  assert.equal(g.pos.r[0], 5); assert.equal(g.pos.b[0], -1); assert.equal(g.after, 'again');
});

const navalStep = (room, v, send) => {
  const g = v.g, R = room.g;
  if (v.me.seat >= 0) { const o = 1 - v.me.seat; assert.equal(g.enemyFleet === null || R.phase === 'over', true, 'frota inimiga vazou'); assert.ok(!('fleets' in g)); }
  if (g.can.place && Math.random() < 0.5) {
    const ships = R.fleets[v.me.seat] ? null : (globalThis.__rf ||= null);
    send({ t: 'ready', ships: randomFleetN(R.lv) });
  } else if (g.can.shoot && Math.random() < 0.8) {
    const free = []; for (let r = 0; r < g.n; r++) for (let c = 0; c < g.n; c++) if (!g.myShots[r + ',' + c]) free.push([r, c]);
    const [r, c] = free[Math.random() * free.length | 0]; send({ t: 'shoot', r, c });
  }
};
check('naval: 30 partidas médio (1 humano + bot)', () => {
  for (let k = 0; k < 30; k++) { const r = simGeneric('naval', { bots: 1, onStep: navalStep, maxSteps: 120000 }); assert.equal(r.status, 'ended'); }
});
check('naval: 20 partidas fácil e difícil online com timer', () => {
  for (const lv of ['f', 'd']) for (let k = 0; k < 10; k++) { const r = simGeneric('naval', { humans: 2, bots: 0, offline: false, timer: 20, settings: { lv }, onStep: navalStep, maxSteps: 200000 }); assert.equal(r.status, 'ended'); }
});
check('naval: frota inválida é recusada', () => {
  const { room, pid, token } = createRoom({ code: 'N', game: 'naval', name: 'A', offline: true });
  handle(room, { op: 'fillBots', pid, token }); handle(room, { op: 'start', pid, token });
  assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'ready', ships: [{ id: 0, r: 0, c: 0, v: false }] } }), /Frota inválida/);
  const f = randomFleetN('m'); f[1] = { ...f[0], id: 1 };
  assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'ready', ships: f } }), /Frota inválida/);
});

const cidadeStep = (room, v, send) => {
  const g = v.g, R = room.g, me = v.me.seat;
  g.roles.forEach((r, i) => {
    if (r == null) return;
    const ok = R.phase === 'over' || i === me || !R.alive[i] || (R.roles[me] === 'assassino' && R.roles[i] === 'assassino');
    assert.ok(ok, 'papel vazou no cidade dorme');
  });
  if (g.can.night && Math.random() < 0.6) {
    const ts = R.alive.map((a, i) => (a ? i : -1)).filter(i => i >= 0 && !(R.roles[me] === 'assassino' && R.roles[i] === 'assassino') && !(R.roles[me] === 'xerife' && i === me));
    send({ t: 'night', target: ts[Math.random() * ts.length | 0] });
  } else if (g.can.vote && Math.random() < 0.6) {
    const ts = [-1, ...R.alive.map((a, i) => (a && i !== me ? i : -1)).filter(i => i >= 0)];
    send({ t: 'vote', target: ts[Math.random() * ts.length | 0] });
  } else if (g.can.ready && Math.random() < 0.2) send({ t: 'ready' });
  else if (Math.random() < 0.02) send({ t: 'chat', text: 'Acho que foi o Zé!' });
};
check('cidade dorme: 30 partidas de 8 (1 humano + 7 bots)', () => {
  const win = { town: 0, killers: 0 };
  for (let k = 0; k < 30; k++) { const r = simGeneric('cidade', { bots: 7, onStep: cidadeStep, maxSteps: 200000 }); assert.equal(r.status, 'ended'); win[r.g.winner]++; }
  assert.ok(win.town > 0 && win.killers > 0, 'só um lado ganha: ' + JSON.stringify(win));
});
check('cidade dorme: 15 partidas de 6 e 10 online', () => {
  for (const size of [6, 10]) for (let k = 0; k < 8; k++) { const r = simGeneric('cidade', { humans: 3, bots: size - 3, offline: false, timer: 20, settings: { size }, onStep: cidadeStep, maxSteps: 300000 }); assert.equal(r.status, 'ended'); }
});

const misterioStep = (room, v, send) => {
  const g = v.g, R = room.g, me = v.me.seat;
  g.hands.forEach((h, i) => { if (i !== me) assert.equal(typeof h, 'number', 'mão alheia vazou (mistério)'); });
  if (g.sugg && g.sugg.shown && typeof g.sugg.shown === 'string') assert.ok(me === g.sugg.by || me === g.sugg.shower, 'carta mostrada vazou');
  assert.equal(g.secret, R.phase === 'over' ? R.secret : null, 'envelope vazou');
  const pick = a => a[Math.random() * a.length | 0];
  if (g.can.show) send({ t: 'show', card: pick(g.can.show) });
  else if (g.can.suggest && Math.random() < 0.7) send({ t: 'suggest', s: pick(MS.SUSPECTS.map(x => 's:' + x[0])), i: pick(MS.ITEMS.map(x => 'i:' + x[0])), p: pick(MS.PLACES.map(x => 'p:' + x[0])) });
  else if (g.can.end && Math.random() < 0.8) send({ t: 'end' });
  else if (g.can.accuse && Math.random() < 0.02) send({ t: 'accuse', s: pick(MS.SUSPECTS.map(x => 's:' + x[0])), i: pick(MS.ITEMS.map(x => 'i:' + x[0])), p: pick(MS.PLACES.map(x => 'p:' + x[0])) });
};
check('mistério: 40 partidas (1 humano + 3 bots) terminam', () => {
  let solved = 0;
  for (let k = 0; k < 40; k++) { const r = simGeneric('misterio', { onStep: misterioStep, maxSteps: 200000 }); assert.equal(r.status, 'ended'); if (r.g.winner != null) solved++; }
  assert.ok(solved >= 30, 'pouca gente resolve: ' + solved);
});
check('mistério: 15 partidas online 3 humanos + 3 bots', () => {
  for (let k = 0; k < 15; k++) { const r = simGeneric('misterio', { humans: 3, bots: 3, offline: false, timer: 20, onStep: misterioStep, maxSteps: 300000 }); assert.equal(r.status, 'ended'); }
});

const magnataStep = (room, v, send) => {
  const g = v.g, R = room.g;
  R.players.forEach(s => {
    if (R.out.includes(s)) assert.equal(R.cash[s], 0, 'falido com grana');
    else assert.ok(R.cash[s] >= 0, 'saldo negativo sem falir: ' + R.cash[s]);
  });
  Object.keys(R.owner).forEach(i => {
    assert.ok(!R.out.includes(R.owner[i]), 'falido ainda tem imóvel');
    assert.equal(MG.BOARD[i][1], 'prop', 'dono em casa que não é imóvel');
  });
  Object.keys(R.houses).forEach(i => {
    if (!R.houses[i]) return;
    assert.ok(R.houses[i] <= 3, 'casa demais');
    assert.ok(R.owner[i] != null, 'casa sem dono');
  });
  if (g.can.bail && Math.random() < 0.3) send({ t: 'bail' });
  else if (g.can.roll) send({ t: 'roll' });
  else if (g.can.skip) send({ t: g.can.buy && Math.random() < 0.7 ? 'buy' : 'skip' });
  else if (g.can.build.length && Math.random() < 0.5) send({ t: 'build', i: g.can.build[0] });
  else if (g.can.end && Math.random() < 0.7) send({ t: 'end' });
};
check('patópolis: 40 partidas de 20 rodadas (1 humano + 3 bots)', () => {
  let busts = 0;
  for (let k = 0; k < 40; k++) {
    const r = simGeneric('magnata', { onStep: magnataStep, maxSteps: 300000 });
    assert.equal(r.status, 'ended'); assert.ok(r.g.winner != null); assert.equal(r.g.ranking.length, 4);
    busts += r.g.out.length;
  }
  assert.ok(busts > 0, 'ninguém nunca vai à falência');
});
check('patópolis: sem limite termina por falência; 6 jogadores online', () => {
  for (let k = 0; k < 10; k++) { const r = simGeneric('magnata', { settings: { rounds: 0 }, onStep: magnataStep, maxSteps: 600000 }); assert.equal(r.status, 'ended'); }
  for (let k = 0; k < 10; k++) { const r = simGeneric('magnata', { humans: 3, bots: 3, offline: false, timer: 20, settings: { rounds: 12 }, onStep: magnataStep, maxSteps: 400000 }); assert.equal(r.status, 'ended'); }
});

const rabiscoStep = (room, v, send) => {
  const g = v.g, R = room.g, me = v.me.seat;
  const knows = me === R.drawer || R.guessed.includes(me) || R.phase === 'reveal' || R.phase === 'over';
  if (g.word) assert.ok(knows, 'palavra vazou no rabisco');
  if (R.word && !knows) {
    const shown = [...g.mask].filter((ch, i) => ch !== '_' && /[a-zà-ú]/i.test(R.word[i])).length;
    assert.equal(shown, R.hints, 'dica mostrou letra demais');
    assert.ok(R.hints <= 2);
  }
  g.chat.forEach(m => { if (m.k === 'near') assert.equal(m.s, me, 'quase-acerto de outro vazou'); if (m.k === 'in') assert.ok(knows, 'conversa de quem acertou vazou'); });
  assert.ok(R.score.every(x => x >= 0));
  const rnd = n => Math.random() * n | 0;
  if (g.can.pick) send({ t: 'pick', k: rnd(3) });
  else if (g.can.draw) {
    if (Math.random() < 0.05) send({ t: 'undo' });
    else send({ t: 'draw', id: 's' + rnd(4), c: rnd(12), w: rnd(4), p: Array.from({ length: 1 + rnd(30) }, () => RB.enc(rnd(1200), rnd(900))).join('') });
  } else if (g.can.guess && R.phase === 'draw' && Math.random() < 0.3) {
    send({ t: 'guess', text: Math.random() < 0.08 ? R.word.toUpperCase() : Math.random() < 0.2 ? R.word.slice(0, -1) : 'batata' });
  }
};
check('rabisco: 20 partidas (1 humano + 3 bots) e bots acertam desenho de bot', () => {
  let botHits = 0, humanHits = 0;
  for (let k = 0; k < 20; k++) {
    const r = simGeneric('rabisco', { onStep: (room, v, send) => {
      const R = room.g;
      if (R.phase === 'draw' && R.drawer !== 0 && R.guessed.length) botHits++;
      if (R.guessed.includes(0)) humanHits++;
      rabiscoStep(room, v, send);
    }, settings: { laps: 1 }, maxSteps: 100000 });
    assert.equal(r.status, 'ended');
    assert.equal(r.g.ranking.length, 4);
  }
  assert.ok(botHits > 0 && humanHits > 0, `ninguém acerta: bots ${botHits} humano ${humanHits}`);
});
check('rabisco: 10 partidas online 3 humanos + 5 bots, aceita acento e caixa', () => {
  for (let k = 0; k < 10; k++) { const r = simGeneric('rabisco', { humans: 3, bots: 5, offline: false, timer: 20, settings: { size: 8, laps: 1, draw: 60 }, onStep: rabiscoStep, maxSteps: 200000 }); assert.equal(r.status, 'ended'); }
  assert.equal(RB.norm('Pão de Queijo!'), 'pao de queijo');
  assert.equal(RB.norm('guarda-chuva'), 'guarda chuva');
});
check('rabisco: traço inválido e folha cheia são recusados', () => {
  let now = 1;
  const { room, pid, token } = createRoom({ code: 'RBRB', game: 'rabisco', name: 'Eu', offline: true, now });
  handle(room, { op: 'addBot', pid, token, seat: 1 }, now);
  handle(room, { op: 'start', pid, token }, now);
  while (!(room.g.phase === 'choose' && room.g.drawer === 0)) { now += 500; tick(room, now); if (room.status !== 'playing') throw new Error('não chegou minha vez'); }
  handle(room, { op: 'act', pid, token, a: { t: 'pick', k: 0 } }, now);
  assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'draw', id: 'a', p: '<scr' } }, now));
  assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'guess', text: room.g.word } }, now), /dica/);
  const chunk = RB.enc(5, 5).repeat(400);
  assert.throws(() => { for (let k = 0; k < 40; k++) handle(room, { op: 'act', pid, token, a: { t: 'draw', id: 'z' + k, c: 0, w: 0, p: chunk } }, now); }, /folha/);
  handle(room, { op: 'act', pid, token, a: { t: 'clear' } }, now);
  assert.equal(room.g.strokes.length, 0);
});


const stopStep = (room, v, send) => {
  const g = v.g, R = room.g, me = v.me.seat;
  if (['letter', 'write', 'stop'].includes(R.phase)) assert.equal(g.answers, null, 'respostas vazaram antes do STOP');
  if (g.mine) assert.deepEqual(g.mine, R.ans[me]);
  assert.ok(R.score.every(x => x >= 0));
  const rnd = n => Math.random() * n | 0;
  if (g.can.write && Math.random() < 0.3) {
    const a = g.cats.map((c, k) => (Math.random() < 0.8 ? (Math.random() < 0.85 ? R.letter : 'X') + 'abc' + rnd(9) : ''));
    send({ t: 'ans', a });
    if (g.can.stop && Math.random() < 0.05) send({ t: 'stop', a: g.cats.map(() => R.letter + 'zz') });
  } else if (g.can.vote && Math.random() < 0.3) send({ t: 'vote', c: rnd(g.cats.length), s: rnd(room.seats.length) });
  else if (g.can.ready && Math.random() < 0.1) send({ t: 'ready' });
};
check('stop: 20 partidas (1 humano + 3 bots), pontos 10/5/0 batem', () => {
  let stops = 0, botPts = 0;
  for (let k = 0; k < 20; k++) {
    const r = simGeneric('stop', { onStep: (room, v, send) => {
      const R = room.g;
      if (R.phase === 'score' && v.me.seat === 0 && !R._checked) {
        R._checked = true;
        if (R.stopBy >= 0) stops++;
        for (const s of Object.keys(R.pts)) R.pts[s].forEach((p, c) => {
          assert.ok([0, 5, 10].includes(p));
          if (p) assert.ok(!STP.autoBad(R.ans[s][c], R.letter), 'pontuou resposta inválida');
          if (+s > 0) botPts += p;
        });
      }
      if (R.phase !== 'score') delete R._checked;
      stopStep(room, v, send);
    }, settings: { rounds: 3 }, maxSteps: 100000 });
    assert.equal(r.status, 'ended');
  }
  assert.ok(stops > 0, 'ninguém gritou STOP'); assert.ok(botPts > 0, 'bots não pontuam');
});
check('stop: 10 partidas online 3 humanos + 5 bots, completo', () => {
  for (let k = 0; k < 10; k++) { const r = simGeneric('stop', { humans: 3, bots: 5, offline: false, timer: 20, settings: { size: 8, rounds: 3, mode: 'completo', time: 60 }, onStep: stopStep, maxSteps: 200000 }); assert.equal(r.status, 'ended'); }
});
check('stop: regras de pontos, STOP e votação', () => {
  let now = 1;
  const { room, pid, token } = createRoom({ code: 'STST', game: 'stop', name: 'Eu', offline: true, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res; // dois humanos (sala offline só pra simplificar)
  handle(room, { op: 'start', pid, token }, now);
  while (room.g.phase !== 'write') { now += 500; tick(room, now); }
  const L = room.g.letter, n = room.g.cats.length;
  assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'stop', a: [L + 'a'] } }, now), /Preencha/);
  handle(room, { op: 'act', pid: b.pid, token: b.token, a: { t: 'ans', a: Array(n).fill(L + 'ola') } }, now);
  const mine = Array(n).fill('').map((_, k) => (k === 0 ? L + 'ola' : k === 1 ? 'Zzz' + (L === 'Z' ? 'q' : '') : L + 'único' + k));
  mine[1] = (L === 'A' ? 'B' : 'A') + 'rara';
  handle(room, { op: 'act', pid, token, a: { t: 'stop', a: mine.map(x => x || L + 'x') } }, now);
  assert.equal(room.g.phase, 'stop');
  // Bia derruba minha 3ª resposta
  now += 4000; tick(room, now);
  assert.equal(room.g.phase, 'vote');
  handle(room, { op: 'act', pid: b.pid, token: b.token, a: { t: 'vote', c: 2, s: 0 } }, now);
  assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'vote', c: 0, s: 0 } }, now), /própria/);
  handle(room, { op: 'act', pid, token, a: { t: 'ready' } }, now);
  handle(room, { op: 'act', pid: b.pid, token: b.token, a: { t: 'ready' } }, now);
  now += 2000; tick(room, now);
  assert.equal(room.g.phase, 'score');
  const p = room.g.pts[0];
  assert.equal(p[0], 5, 'repetida vale 5'); assert.equal(p[1], 0, 'letra errada vale 0'); assert.equal(p[2], 0, 'derrubada pela mesa vale 0'); assert.equal(p[3], 10, 'única vale 10');
  assert.equal(room.g.pts[1][0], 5);
});

const duvidoStep = (room, v, send) => {
  const g = v.g, R = room.g, me = v.me.seat;
  const total = R.hands.reduce((n, h) => n + h.length, 0) + R.pile.length;
  assert.equal(total, 4 * R.ranks.length * R.decks, 'carta sumiu ou duplicou no duvido');
  g.hands.forEach((h, i) => { if (i !== me) assert.ok(h.every(c => c === null), 'mão alheia vazou (duvido)'); });
  if (R.phase !== 'reveal') assert.equal(g.reveal, null, 'cartas jogadas vazaram antes do duvido');
  if (g.can.play) {
    const h = R.hands[me], r = g.need;
    const real = h.map((c, k) => (c[0] === r ? k : -1)).filter(k => k >= 0).slice(0, 4);
    send({ t: 'play', ks: real.length && Math.random() < 0.8 ? real : [Math.random() * h.length | 0] });
  } else if (g.can.doubt && Math.random() < 0.04) send({ t: 'doubt' });
};
const duvidoStats = { turns: [], capped: 0, lies: 0, truths: 0 };
check('duvido: 40 partidas (1 humano + 3 bots) terminam com alguém sem cartas', () => {
  for (let k = 0; k < 40; k++) {
    const r = simGeneric('duvido', { onStep: (room, v, send) => {
      const R = room.g;
      if (R.phase === 'reveal' && !R._seen) { R._seen = 1; if (R.reveal.lie) duvidoStats.lies++; else duvidoStats.truths++; }
      if (R.phase !== 'reveal') R._seen = 0;
      duvidoStep(room, v, send);
    }, maxSteps: 200000 });
    assert.equal(r.status, 'ended');
    duvidoStats.turns.push(r.g.turns);
    if (r.g.turns >= 500) duvidoStats.capped++;
    else assert.equal(r.g.hands[r.g.winner].length, 0, 'vencedor ainda tem carta');
  }
  const avg = duvidoStats.turns.reduce((a, b) => a + b, 0) / duvidoStats.turns.length;
  console.log(`     média ${avg.toFixed(0)} jogadas · ${duvidoStats.capped} no limite · duvidou e era mentira ${duvidoStats.lies}, verdade ${duvidoStats.truths}`);
  assert.ok(duvidoStats.capped <= 2, 'partidas não acabam');
  assert.ok(duvidoStats.lies > 0 && duvidoStats.truths > 0);
});
check('duvido: 15 partidas online de 8 (dois baralhos completos) com timer', () => {
  for (let k = 0; k < 15; k++) { const r = simGeneric('duvido', { humans: 3, bots: 5, offline: false, timer: 20, settings: { size: 8, deck: 'completo' }, onStep: duvidoStep, maxSteps: 400000 }); assert.equal(r.status, 'ended'); assert.equal(r.g.decks, 2); }
});
check('duvido: mentira leva a pilha, verdade castiga quem duvidou', () => {
  let now = 1;
  const { room, pid, token } = createRoom({ code: 'DVDV', game: 'duvido', name: 'Eu', offline: true, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res;
  handle(room, { op: 'addBot', pid, token, seat: 2 }, now);
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g;
  g.turn = 0; g.need = 0; g.phase = 'play'; g.autoTurn = false; g.ranks = 'A23456789TJQK';
  g.hands[0] = ['As', '5c', '9d']; g.hands[1] = ['2s', '3s']; g.hands[2] = ['Kd'];
  handle(room, { op: 'act', pid, token, a: { t: 'play', ks: [0, 1] } }, now); // Ás + 5 dizendo "2 Ases"
  assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'doubt' } }, now), /si mesmo/);
  handle(room, { op: 'act', pid: b.pid, token: b.token, a: { t: 'doubt' } }, now);
  assert.equal(g.reveal.lie, true); assert.equal(g.reveal.taker, 0);
  now += 5000; tick(room, now);
  assert.deepEqual(g.hands[0].length, 3); assert.equal(g.pile.length, 0);
  // agora a Bia joga 1 "Dois" de verdade e eu duvido
  g.turn = 1; g.need = 1; g.phase = 'play'; g.autoTurn = false;
  handle(room, { op: 'act', pid: b.pid, token: b.token, a: { t: 'play', ks: [0] } }, now);
  handle(room, { op: 'act', pid, token, a: { t: 'doubt' } }, now);
  assert.equal(g.reveal.lie, false); assert.equal(g.reveal.taker, 0);
  assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'play', ks: [0, 0] } }, now));
});

const dominoStep = (room, v, send) => {
  const g = v.g, R = room.g, me = v.me.seat;
  const all = [...R.hands.flat(), ...R.line.map(([a, b]) => `${Math.min(a, b)}${Math.max(a, b)}`)];
  assert.equal(all.length, 28, 'peça sumiu ou duplicou (dominó)');
  assert.equal(new Set(all).size, 28, 'peça repetida (dominó)');
  for (let k = 1; k < R.line.length; k++) assert.equal(R.line[k - 1][1], R.line[k][0], 'linha do dominó não encaixa');
  if (R.phase === 'play') g.hands.forEach((h, i) => { if (i !== me) assert.ok(h.every(t => t === null), 'mão alheia vazou (dominó)'); });
  if (g.moves.length && Math.random() < 0.9) { const m = g.moves[Math.random() * g.moves.length | 0]; send({ t: 'play', tile: m.t, end: m.end }); }
};
const domStats = { kinds: {}, hands: 0, games: 0 };
check('dominó: 60 partidas (1 humano + 3 bots) até a meta, com batidas e trancas', () => {
  for (let k = 0; k < 60; k++) {
    let seen = 0;
    const r = simGeneric('domino', { bots: 3, settings: { target: 6 }, maxSteps: 200000, onStep: (room, v, send) => {
      const R = room.g;
      if (R.result && R.hand !== seen && R.phase !== 'play') { seen = R.hand; domStats.hands++; domStats.kinds[R.result.kind + (R.result.team === null ? '-empate' : '')] = (domStats.kinds[R.result.kind + (R.result.team === null ? '-empate' : '')] || 0) + 1; }
      dominoStep(room, v, send);
    } });
    assert.equal(r.status, 'ended');
    assert.ok(r.g.score[r.g.winner] >= 6 && r.g.score[1 - r.g.winner] < 6 + 4 * 8);
    assert.deepEqual(r.g.ranking.map(i => i % 2), [r.g.winner, r.g.winner, 1 - r.g.winner, 1 - r.g.winner]);
    domStats.games++;
  }
  console.log(`     ${domStats.hands} mãos em ${domStats.games} partidas:`, JSON.stringify(domStats.kinds));
  assert.ok(domStats.kinds.simples > 0 && domStats.kinds.carroca > 0 && domStats.kinds.tranca > 0);
});
check('dominó: 15 partidas online (2 humanos + 2 bots) com timer', () => {
  for (let k = 0; k < 15; k++) { const r = simGeneric('domino', { humans: 2, bots: 2, offline: false, timer: 20, settings: { target: 3 }, onStep: dominoStep, maxSteps: 200000 }); assert.equal(r.status, 'ended'); }
});
check('dominó: carroça de sena abre, lá e lô, cruzada, tranca com empate dobra', () => {
  let now = 1;
  const { room, pid, token } = createRoom({ code: 'DOMI', game: 'domino', name: 'Eu', offline: true, now });
  handle(room, { op: 'fillBots', pid, token }, now);
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g;
  assert.ok(g.hands[g.starter].includes('66'));
  assert.equal(g.forced, '66');
  const me = 0, setup = (line, hands, turn = 0) => {
    g.line = line; g.c = 0; g.hands = hands; g.turn = turn; g.phase = 'play'; g.forced = null; g.mustPass = false; g.autoTurn = false; g.result = null;
  };
  // lá e lô: pontas 2 e 5, última peça [2|5] → 3 pontos
  setup([[2, 3], [3, 5]], [['25'], ['00', '01'], ['02', '03'], ['04', '05']]);
  assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'play', tile: '44', end: 'L' } }, now), /não é sua/);
  handle(room, { op: 'act', pid, token, a: { t: 'play', tile: '25', end: 'L' } }, now);
  assert.equal(g.result.kind, 'laelo'); assert.equal(g.result.pts, 3); assert.deepEqual(g.score, [3, 0]);
  // cruzada: pontas 4 e 4, última peça [4|4] → 4 pontos
  setup([[4, 1], [1, 4]], [['44'], ['00', '01'], ['02', '03'], ['05', '06']]);
  handle(room, { op: 'act', pid, token, a: { t: 'play', tile: '44', end: 'R' } }, now);
  assert.equal(g.result.kind, 'cruzada'); assert.equal(g.score[0], 7);
  assert.equal(room.status, 'ended'); assert.equal(g.winner, 0);
  // tranca: [0|1] na ponta 0 deixa as pontas 1 e 1 com os sete "uns" na mesa
  const LOCK = [[0, 5], [5, 1], [1, 1], [1, 2], [2, 6], [6, 1], [1, 3], [3, 4], [4, 1]];
  room.status = 'playing'; g.score = [0, 0]; g.mult = 1;
  setup(LOCK.map(x => x.slice()), [['01', '55'], ['66', '24'], ['56', '33'], ['45']]);
  handle(room, { op: 'act', pid, token, a: { t: 'play', tile: '01', end: 'L' } }, now);
  assert.equal(g.result.kind, 'tranca'); assert.deepEqual(g.result.pips, [27, 27]);
  assert.equal(g.result.team, null); assert.equal(g.mult, 2); assert.deepEqual(g.score, [0, 0]);
  setup(LOCK.map(x => x.slice()), [['01', '55'], ['66', '24'], ['56', '33'], ['46', '23']]);
  handle(room, { op: 'act', pid, token, a: { t: 'play', tile: '01', end: 'L' } }, now);
  assert.equal(g.result.team, 0); assert.equal(g.result.pts, 2, 'a mão dobrada vale 2'); assert.deepEqual(g.score, [2, 0]); assert.equal(g.mult, 1);
  assert.equal(g.next, 0, 'abre quem tem menos pintas na dupla vencedora');
});

check('placar da noite: soma partidas, troca de jogo no lobby e prêmios', () => {
  let now = 50_000_000;
  const { room, pid, token } = createRoom({ code: 'NITE', game: 'duvido', name: 'Ana', offline: true, now });
  handle(room, { op: 'fillBots', pid, token }, now);
  const playOut = (step, maxSteps = 200000) => {
    handle(room, { op: room.status === 'lobby' ? 'start' : 'restart', pid, token }, now);
    let n = 0;
    while (room.status === 'playing' && n++ < maxSteps) {
      const v = viewFor(room, pid, now);
      step(room, v, a => { try { handle(room, { op: 'act', pid, token, a }, now); } catch (e) { if (!/vez|inválid|Não|Escolha|Jogue|não/.test(e.message)) throw e; } });
      const t = nextAt(room);
      now = t ? Math.max(now + 50, Math.min(t, now + 2000)) : now + 300;
      tick(room, now);
    }
    assert.equal(room.status, 'ended');
  };
  assert.equal(viewFor(room, pid, now).night, null, 'placar aparece antes de qualquer partida');
  playOut(duvidoStep);
  let N = viewFor(room, pid, now).night;
  assert.equal(N.games.length, 1); assert.equal(N.games[0].game, 'duvido');
  assert.equal(N.people.reduce((a, p) => a + p.pts, 0), 3 + 2 + 1, 'pontos de uma partida de 4');
  assert.equal(N.people.filter(p => p.wins).length, 1);
  // recomeçar não conta duas vezes a mesma partida
  for (let k = 0; k < 5; k++) tick(room, now += 1000);
  assert.equal(viewFor(room, pid, now).night.games.length, 1);
  // trocar de jogo: só no lobby e só o anfitrião
  assert.throws(() => handle(room, { op: 'game', pid, token, game: 'domino' }, now), /começou/);
  handle(room, { op: 'lobby', pid, token }, now);
  assert.throws(() => handle(room, { op: 'game', pid, token, game: 'pebolim' }, now), /indisponível/);
  handle(room, { op: 'game', pid, token, game: 'domino' }, now);
  assert.equal(room.game, 'domino'); assert.equal(room.seats.length, 4);
  assert.equal(room.seats[0].pid, pid, 'anfitrião continua sentado');
  assert.ok(room.seats.every(Boolean), 'solo completa a mesa com bots');
  assert.deepEqual(Object.keys(room.settings).sort(), ['target', 'timer']);
  playOut(dominoStep);
  N = viewFor(room, pid, now).night;
  assert.equal(N.games.length, 2); assert.equal(N.games[0].game, 'domino'); assert.equal(N.games[0].win.length, 2);
  assert.equal(N.people.filter(p => p.games === 2).length >= 1, true, 'a Ana jogou as duas');
  const ana = N.people.find(p => p.me); assert.ok(ana && ana.games === 2);
  // jogo em dupla: quem ganha leva 3 cada, quem perde 0
  // arremessos contam para os prêmios
  handle(room, { op: 'lobby', pid, token }, now);
  handle(room, { op: 'game', pid, token, game: 'naval' }, now);
  assert.equal(room.seats.length, 2); assert.equal(room.seats[0].pid, pid);
  for (let k = 0; k < 3; k++) { now += 1500; handle(room, { op: 'throw', pid, token, to: 1, item: 'tomate' }, now); }
  N = viewFor(room, pid, now).night;
  assert.ok(N.awards.some(a => a.t === 'Saco de pancada' || a.t === 'Braço de ouro'), 'arremessos não viraram prêmio');
  assert.ok(N.awards[0].t === 'Lenda da noite');
  // o placar sobrevive ao JSON (o anfitrião guarda a sala pra voltar se recarregar a página)
  const copy = JSON.parse(JSON.stringify(room));
  assert.deepEqual(viewFor(copy, pid, now).night.games, N.games);
});
check('placar da noite: truco e dominó contam a dupla inteira', () => {
  for (const [game, settings, mk] of [['truco', {}, 2], ['domino', { target: 3 }, 2]]) {
    let now = 60_000_000;
    const { room, pid, token } = createRoom({ code: 'TIME', game, name: 'Ana', offline: false, now });
    handle(room, { op: 'fillBots', pid, token }, now);
    handle(room, { op: 'settings', pid, token, settings }, now);
    handle(room, { op: 'start', pid, token }, now);
    // humano ausente: o motor joga por ele no piloto automático
    room.players[pid].afk = true;
    let n = 0;
    while (room.status === 'playing' && n++ < 300000) { const t = nextAt(room); now = t ? Math.max(now + 50, Math.min(t, now + 2000)) : now + 300; tick(room, now); }
    assert.equal(room.status, 'ended', game + ' não terminou');
    const N = viewFor(room, pid, now).night;
    assert.equal(N.games[0].win.length, mk, game + ': dupla vencedora');
    assert.equal(N.people.filter(p => p.pts === 3).length, 2, game + ': os dois da dupla levam 3');
    assert.equal(N.people.filter(p => p.pts === 0).length, 2);
  }
});

check('palito fúria: desafio de pontos com tentativas, bots simulados e placar', () => {
  for (const tries of [1, 2, 3]) {
    const runs = {}; let ended = 0;
    const room = simGeneric('palito', {
      bots: 3, settings: { tries, size: 4 },
      onStep(room, v, send) {
        const g = v.g, me = v.me.seat, P = g.p[me];
        assert.equal(g.tries, tries);
        if (P.done) return;
        const now = room.g.now;
        if (!P.cur) { send({ t: 'go' }); runs[me] = { at: now, n: 0 }; return; }
        const r = runs[me];
        if (++r.n < 6) send({ t: 'live', score: r.n * 900, wave: 1 + (r.n >> 1), kills: r.n * 2, combo: r.n });
        else { send({ t: 'end', score: 4000 + Math.random() * 30000, wave: 3, kills: 14, combo: 9, won: false }); ended++; }
      },
    });
    assert.equal(room.status, 'ended');
    assert.equal(ended, tries, 'humano fez todas as tentativas');
    const g = room.g;
    for (const i of [0, 1, 2, 3]) {
      assert.equal(g.p[i].runs.length, tries, 'cada um usou as tentativas: ' + i);
      assert.equal(g.p[i].best, Math.max(...g.p[i].runs.map(r => r.score)));
      assert.ok(g.p[i].done && !g.p[i].cur);
    }
    for (let k = 1; k < 4; k++) assert.ok(g.p[g.ranking[k - 1]].best >= g.p[g.ranking[k]].best, 'ranking pela melhor tentativa');
    assert.equal(g.winner, g.ranking[0]);
    assert.ok(room.night.games.length === 1, 'placar da noite contou');
  }
  // bots: pontuação plausível e corrida termina
  for (let k = 0; k < 300; k++) { const r = PAL.simRun(0.7 + Math.random() * 0.7); assert.ok(r.final.score >= 0 && r.final.wave >= 1 && r.final.wave <= PAL.BOSS && r.dur > 0); }
});
check('palito fúria: validações, desistência, ausência e quem sai no meio', () => {
  let now = 70_000_000;
  const { room, pid, token } = createRoom({ code: 'PALI', game: 'palito', name: 'Ana', offline: false, now });
  const b = handle(room, { op: 'join', name: 'Beto' }, now).res;
  handle(room, { op: 'settings', pid, token, settings: { tries: 2, size: 4 } }, now);
  handle(room, { op: 'addBot', pid, token, seat: 2 }, now);
  handle(room, { op: 'start', pid, token }, now);
  const act = (who, a) => handle(room, { op: 'act', ...who, a }, now);
  const A = { pid, token }, B = { pid: b.pid, token: b.token };
  assert.throws(() => act(A, { t: 'end', score: 10 }), /Nenhuma/);
  act(A, { t: 'go' });
  act(A, { t: 'live', score: -50, wave: 99, kills: 3 });
  assert.equal(room.g.p[0].cur.score, 0); assert.equal(room.g.p[0].cur.wave, PAL.BOSS);
  act(A, { t: 'live', score: 1e12 });
  assert.equal(room.g.p[0].cur.score, 5e6, 'pontuação absurda é cortada');
  act(A, { t: 'end', score: 1200, wave: 2, kills: 5, combo: 4 });
  act(A, { t: 'quit' });
  assert.ok(room.g.p[0].done && room.g.p[0].runs.length === 1, 'desistiu com 1 tentativa');
  assert.throws(() => act(A, { t: 'go' }), /acabaram/);
  // o Beto começa e some: depois do tempo sem sinal a corrida dele vale o que tinha
  act(B, { t: 'go' }); act(B, { t: 'live', score: 777, wave: 1, kills: 2, combo: 2 });
  let n = 0;
  while (room.status === 'playing' && n++ < 5000) {
    handle(room, { op: 'sync', pid, token, touch: true }, now);
    const t = nextAt(room); now = t ? Math.max(now + 50, Math.min(t, now + 3000)) : now + 500; tick(room, now);
  }
  assert.equal(room.status, 'ended');
  assert.equal(room.g.p[1].runs[0].score, 777);
  assert.ok(room.g.p[2].runs.length === 2, 'bot terminou as dele');
  // quem sai no meio da corrida vira bot e a corrida fecha sem travar
  now += 1000;
  handle(room, { op: 'restart', pid, token }, now);
  act(B, { t: 'go' }); act(B, { t: 'live', score: 500, wave: 1, kills: 1, combo: 1 });
  handle(room, { op: 'leave', ...B }, now);
  act(A, { t: 'quit' });
  n = 0;
  while (room.status === 'playing' && n++ < 5000) { const t = nextAt(room); now = t ? Math.max(now + 50, Math.min(t, now + 3000)) : now + 500; tick(room, now); }
  assert.equal(room.status, 'ended');
  assert.ok(room.g.p[1].runs.length === 2 && room.g.p[1].runs[0].score === 500, 'corrida do Beto fechou e o bot fez a outra');
  // mesa só de bots (anfitrião assistindo) resolve na hora
  const r2 = createRoom({ code: 'PALB', game: 'palito', name: 'Ana', offline: true, now });
  handle(r2.room, { op: 'fillBots', pid: r2.pid, token: r2.token }, now);
  handle(r2.room, { op: 'stand', pid: r2.pid, token: r2.token }, now);
  handle(r2.room, { op: 'addBot', pid: r2.pid, token: r2.token, seat: 0 }, now);
  handle(r2.room, { op: 'start', pid: r2.pid, token: r2.token }, now);
  for (let k = 0; k < 5 && r2.room.status === 'playing'; k++) { now = nextAt(r2.room) || now + 100; tick(r2.room, now); }
  assert.equal(r2.room.status, 'ended');
});

check('caxeta: trincas, sequências, curinga e batida', () => {
  const q = (cs, W = '2') => CX.meldQ(cs.split(' '), W);
  assert.equal(q('7h 7s 7c'), 0); assert.equal(q('7h 7h 7c'), -1, 'trinca precisa de naipes diferentes');
  assert.equal(q('7h 7s 7c 7d'), 0); assert.equal(q('7h 7s 7c 7d 7h'), -1);
  assert.equal(q('4h 5h 6h'), 0); assert.equal(q('4h 5s 6h'), -1);
  assert.equal(q('Ah 2h 3h', '9'), 0, 'Ás antes do 2'); assert.equal(q('Qh Kh Ah'), 0, 'Ás depois do Rei'); assert.equal(q('Kh Ah 2h', '9'), -1, 'não dá a volta');
  assert.equal(q('4h 6h 2c'), 1, 'curinga no buraco'); assert.equal(q('4h 5h 2c'), 1, 'curinga na ponta'); assert.equal(q('9h 9s 2c'), 1);
  assert.equal(q('9h 2s 2c'), -1, 'no máximo um curinga por jogo');
  assert.equal(q('Ah 2h 3h 2s', '2'), 1, 'carta do curinga no lugar dela + outra de curinga');
  assert.equal(q('2h 2s 2c', '2'), 0); assert.equal(q('3d 4d 2s 6d 7d'), 1);
  assert.equal(CX.wildOf('Kh'), 'A'); assert.equal(CX.wildOf('9s'), 'T');
  const b = CX.beatOf('7h 7s 7c 4d 5d 6d Jc Qc Kc 3s'.split(' '), '2');
  assert.ok(b && b.discard === '3s' && b.clean && b.melds.length === 3);
  const b10 = CX.beatOf('7h 7s 7c 4d 5d 6d Jc Qc Kc Ac'.split(' '), '2');
  assert.ok(b10 && b10.discard === null, 'bate com as 10');
  const dirty = CX.beatOf('7h 7s 2c 4d 5d 6d Jc Qc Kc 3s'.split(' '), '2');
  assert.ok(dirty && !dirty.clean);
  assert.equal(CX.beatOf('7h 7s 9c 4d 5d 6d Jc Qc Kc 3s'.split(' '), '2'), null);
  assert.equal(CX.beatOf('7h 7s 7c 4d 5d 6d Jc Qc Kc 3s'.split(' '), '2', '3s'), null, 'não bate descartando a carta do lixo');
  // prefere a batida limpa quando dá pra escolher
  const pref = CX.beatOf('7h 7s 7c 2d 5d 6d 4d Jc Qc Kc'.split(' '), '2');
  assert.ok(pref && pref.clean && pref.discard === '2d');
  const ar = CX.arrange('7h Kc 7s 2c 4d 9h 5d Qc 3s'.split(' '), '2');
  assert.equal(ar.melds.flat().length + ar.rest.length, 9);
});
const caxetaStep = (room, v, send) => {
  const g = v.g, me = v.me.seat, R = room.g;
  const total = R.hands.reduce((a, h) => a + h.length, 0) + R.monte.length + R.lixo.length + 1;
  assert.equal(total, 104, 'carta sumiu ou apareceu');
  g.hands.forEach((h, i) => { if (i !== me) assert.ok(h.every(c => c === null), 'vazou carta'); });
  if (me < 0 || g.turn !== me) return;
  if (g.can.draw) { send({ t: g.can.take && Math.random() < 0.3 ? 'take' : 'draw' }); return; }
  if (g.can.beat && Math.random() < 0.9) { send({ t: 'beat' }); return; }
  if (g.can.discard) { const h = g.hands[me].filter(c => c !== g.took); send({ t: 'discard', c: h[Math.random() * h.length | 0] }); }
};
check('caxeta: partidas completas com bots, pontos caindo até sobrar um', () => {
  const stats = { games: 0, hands: 0, clean: 0, dirty: 0, void: 0, turns: 0 };
  for (let k = 0; k < 25; k++) {
    const size = [2, 3, 4, 5, 6][k % 5];
    const room = simGeneric('caxeta', { bots: size - 1, settings: { size, pts: 3 }, onStep: caxetaStep, maxSteps: 200000 });
    assert.equal(room.status, 'ended', 'não terminou');
    const g = room.g;
    assert.equal(g.ranking.length, size);
    assert.ok(g.pts[g.winner] > 0 && g.ranking.slice(1).every(i => g.pts[i] <= 0));
    stats.games++; stats.hands += g.handNo;
  }
  // só bots, pra medir o ritmo
  for (let k = 0; k < 20; k++) {
    let now = 80_000_000;
    const { room, pid, token } = createRoom({ code: 'CAXB', game: 'caxeta', name: 'Ana', offline: false, now });
    handle(room, { op: 'fillBots', pid, token }, now);
    handle(room, { op: 'start', pid, token }, now);
    room.players[pid].afk = true;
    let n = 0, lastHand = 0;
    while (room.status === 'playing' && n++ < 400000) {
      const g = room.g;
      if (g.phase === 'show' && g.handNo !== lastHand) { lastHand = g.handNo; if (g.show.void) stats.void++; else { stats[g.show.clean ? 'clean' : 'dirty']++; stats.turns += g.turns; } }
      const t = nextAt(room); now = t ? Math.max(now + 50, Math.min(t, now + 2000)) : now + 300; tick(room, now);
    }
    assert.equal(room.status, 'ended');
  }
  console.log('     ', JSON.stringify(stats), '· jogadas por mão (bots):', (stats.turns / (stats.clean + stats.dirty)).toFixed(1));
  assert.ok(stats.clean + stats.dirty > 30 && stats.void < (stats.clean + stats.dirty) / 4, 'mãos demais sem batida');
});
check('caxeta: validações, lixo, tempo esgotado e jogar no automático', () => {
  let now = 90_000_000;
  const { room, pid, token } = createRoom({ code: 'CAXV', game: 'caxeta', name: 'Ana', offline: false, now });
  handle(room, { op: 'settings', pid, token, settings: { size: 2, pts: 3, timer: 20 } }, now);
  handle(room, { op: 'addBot', pid, token, seat: 1 }, now);
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g, act = a => handle(room, { op: 'act', pid, token, a }, now);
  // força a vez do humano
  g.turn = 0; g.phase = 'draw'; g.autoTurn = false; g.deadline = now + 20000; g.nextAt = g.deadline;
  assert.throws(() => act({ t: 'discard', c: g.hands[0][0] }), /Compre/);
  assert.throws(() => act({ t: 'beat' }), /Compre/);
  const top = g.lixo[g.lixo.length - 1];
  act({ t: 'take' });
  assert.equal(g.took, top); assert.equal(g.hands[0].length, 10);
  assert.throws(() => act({ t: 'draw' }), /já comprou/);
  assert.throws(() => act({ t: 'discard', c: top }), /acabou de pegar/);
  assert.throws(() => act({ t: 'discard', c: 'Xx' }), /não está/);
  if (!g.beat) assert.throws(() => act({ t: 'beat' }), /Ainda não/);
  act({ t: 'discard', c: g.hands[0].find(c => c !== top) });
  assert.equal(g.hands[0].length, 9); assert.equal(g.turn, 1);
  assert.throws(() => act({ t: 'draw' }), /vez/);
  // deixa o tempo correr: o bot joga e, na vez do humano, o relógio joga por ele
  let n = 0;
  while (g.turn !== 0 && n++ < 100) { handle(room, { op: 'sync', pid, token, touch: true }, now); const t = nextAt(room); now = t ? Math.max(now + 50, t) : now + 300; tick(room, now); }
  if (g.phase === 'draw' && g.turn === 0) {
    const before = g.turns;
    now = g.deadline + 1; handle(room, { op: 'sync', pid, token, touch: true }, now); tick(room, now);
    assert.equal(g.phase, 'discard', 'comprou sozinho no tempo esgotado');
    now = g.deadline + 1; handle(room, { op: 'sync', pid, token, touch: true }, now); tick(room, now);
    assert.ok(g.turns > before || g.phase === 'show', 'descartou sozinho');
    assert.ok(room.players[pid].afk, 'dois tempos esgotados = ausente');
  }
});

// ---------- jogos de tabuleiro 1 contra 1 ----------
check('xadrez: perft (geração de lances) confere com os números conhecidos', () => {
  assert.equal(XZ.perft(XZ.fromFEN(XZ.START), 3), 8902);
  assert.equal(XZ.perft(XZ.fromFEN('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 2), 2039);
  assert.equal(XZ.perft(XZ.fromFEN('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 3), 2812);
  const p = XZ.fromFEN('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
  assert.equal(XZ.san(p, XZ.bestMove(p, 'm')), 'Ta8#');
});
const duelStep = mod => (room, v, send) => {
  const g = v.g;
  if (!g || !g.can) return;
  if (mod === 'xadrez' && g.can.move) { const ms = XZ.legalMoves(g.pos); const m = ms[Math.random() * ms.length | 0]; send({ t: 'move', f: m.f, to: m.t, pr: 'Q' }); }
  if (mod === 'damas' && g.can.move) { const ms = DM.legalMoves(g.pos); const m = ms[Math.random() * ms.length | 0]; send({ t: 'move', f: m.f, path: m.path }); }
  if (mod === 'velha' && g.can.play) { const f = g.b.map((x, i) => (x ? -1 : i)).filter(i => i >= 0); send({ t: 'play', i: f[Math.random() * f.length | 0] }); }
  if (mod === 'go') {
    if (g.can.play) { const pts = GO.legalPoints(g.pos).filter(i => !GO.isEye(g.pos, i, g.pos.turn)); send(pts.length && Math.random() < 0.97 ? { t: 'play', i: pts[Math.random() * pts.length | 0] } : { t: 'pass' }); }
    else if (g.can.score && !g.agree[v.me.seat]) send({ t: 'agree' });
  }
};
for (const game of ['xadrez', 'damas', 'go', 'velha']) {
  check(`${game}: partidas inteiras contra o bot terminam com vencedor ou empate`, () => {
    const ends = {};
    for (let k = 0; k < 3; k++) {
      const room = simGeneric(game, { bots: 1, settings: { lv: 'f' }, onStep: duelStep(game), maxSteps: 3000 });
      assert.equal(room.status, 'ended', 'partida não terminou');
      const g = room.g;
      assert.ok(g.draw || (g.winner === 0 || g.winner === 1), 'sem resultado');
      ends[g.result] = (ends[g.result] || 0) + 1;
    }
    console.log('     ', JSON.stringify(ends));
  });
}
check('xadrez/damas/go: vez, desistência, empate combinado e cores trocam na revanche', () => {
  const now = 50_000_000;
  const { room, pid, token } = createRoom({ code: 'DUEL', game: 'xadrez', name: 'Ana', offline: false, now });
  const r = handle(room, { op: 'join', name: 'Bia' }, now), b = r.res;
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g, white = g.white;
  const actAs = (seat, a) => handle(room, { op: 'act', ...(seat === 0 ? { pid, token } : { pid: b.pid, token: b.token }), a }, now);
  assert.throws(() => actAs(1 - white, { t: 'move', f: 52, to: 36 }), /vez/);
  assert.throws(() => actAs(white, { t: 'move', f: 52, to: 28 }), /inválido/);
  actAs(white, { t: 'move', f: 52, to: 36 });
  actAs(1 - white, { t: 'offer' });
  assert.equal(room.g.offer, 1 - white);
  actAs(white, { t: 'accept' });
  assert.equal(room.status, 'ended'); assert.ok(room.g.draw);
  assert.equal(room.night.games[0].win[0], 'Empate');
  handle(room, { op: 'restart', pid, token }, now);
  assert.equal(room.g.white, 1 - white, 'cores trocam na revanche');
  actAs(0, { t: 'resign' });
  assert.equal(room.g.winner, 1);
  // Go: dois passes levam à contagem; tocar num grupo marca como morto; os dois confirmam
  const R2 = createRoom({ code: 'GOGO', game: 'go', name: 'Ana', offline: false, now });
  const b2 = handle(R2.room, { op: 'join', name: 'Bia' }, now).res;
  handle(R2.room, { op: 'start', pid: R2.pid, token: R2.token }, now);
  const G2 = R2.room.g, as = s => (s === 0 ? { pid: R2.pid, token: R2.token } : { pid: b2.pid, token: b2.token });
  const blackSeat = G2.black;
  handle(R2.room, { op: 'act', ...as(blackSeat), a: { t: 'play', i: 40 } }, now);
  assert.throws(() => handle(R2.room, { op: 'act', ...as(1 - blackSeat), a: { t: 'play', i: 40 } }, now), /Não pode/);
  handle(R2.room, { op: 'act', ...as(1 - blackSeat), a: { t: 'play', i: 0 } }, now);
  handle(R2.room, { op: 'act', ...as(blackSeat), a: { t: 'pass' } }, now);
  handle(R2.room, { op: 'act', ...as(1 - blackSeat), a: { t: 'pass' } }, now);
  assert.equal(G2.phase, 'score');
  const deadBefore = G2.dead.includes(0);
  handle(R2.room, { op: 'act', ...as(0), a: { t: 'toggle', i: 0 } }, now);
  assert.equal(G2.dead.includes(0), !deadBefore);
  handle(R2.room, { op: 'act', ...as(0), a: { t: 'agree' } }, now);
  handle(R2.room, { op: 'act', ...as(1), a: { t: 'agree' } }, now);
  assert.equal(R2.room.status, 'ended');
  assert.ok(R2.room.g.winner === 0 || R2.room.g.winner === 1);
});

check('velha: bot difícil nunca perde, série alterna quem começa e conta as velhas', () => {
  // o difícil nunca perde, nem começando nem respondendo, contra lances aleatórios
  for (let k = 0; k < 200; k++) {
    const b = Array(9).fill(null), bot = k % 2 ? 'X' : 'O';
    let p = 'X', w = null;
    while (!(w = VH.winner(b))) { const f = b.map((x, i) => (x ? -1 : i)).filter(i => i >= 0); b[p === bot ? VH.botMove(b, bot, 'd') : f[Math.random() * f.length | 0]] = p; p = p === 'X' ? 'O' : 'X'; }
    assert.ok(w.p === bot || w.p === 'D', 'bot difícil perdeu');
  }
  // médio fecha a vitória quando pode
  assert.equal(VH.botMove(['O', 'O', null, 'X', 'X', null, null, null, null], 'O', 'm'), 2);
  const now = 60_000_000;
  const { room, pid, token } = createRoom({ code: 'VELH', game: 'velha', name: 'Ana', offline: false, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res;
  handle(room, { op: 'settings', pid, token, settings: { wins: 2 } }, now);
  handle(room, { op: 'start', pid, token }, now);
  const as = s => (s === 0 ? { pid, token } : { pid: b.pid, token: b.token });
  const g = room.g, xs = g.xSeat, rid0 = g.rid;
  const play = (seat, i) => handle(room, { op: 'act', ...as(seat), a: { t: 'play', i } }, now);
  assert.throws(() => play(1 - xs, 4), /vez/);
  // X faz a linha de cima
  play(xs, 0); assert.throws(() => play(1 - xs, 0), /ocupada/); play(1 - xs, 3); play(xs, 1); play(1 - xs, 4); play(xs, 2);
  assert.equal(g.phase, 'gap'); assert.deepEqual(g.roundEnd.line, [0, 1, 2]); assert.equal(g.score[xs], 1);
  assert.throws(() => play(1 - xs, 5), /próxima rodada/);
  tick(room, g.nextAt);
  assert.equal(room.g.round, 2); assert.equal(room.g.mark, 'O', 'quem começa troca');
  assert.equal(room.g.turnSeat, 1 - xs);
  // rodada 2: velha
  for (const [s, i] of [[1, 0], [0, 1], [1, 2], [0, 4], [1, 3], [0, 5], [1, 7], [0, 6], [1, 8]]) play(s ? 1 - xs : xs, i);
  assert.equal(room.g.draws, 1); assert.equal(room.g.roundEnd.w, null);
  tick(room, room.g.nextAt);
  // rodada 3: X começa de novo e ganha a série
  assert.equal(room.g.mark, 'X');
  play(xs, 0); play(1 - xs, 1); play(xs, 4); play(1 - xs, 2); play(xs, 8);
  tick(room, room.g.nextAt);
  assert.equal(room.status, 'ended'); assert.equal(room.g.winner, xs);
  assert.deepEqual(room.g.history.length, 3);
  handle(room, { op: 'restart', pid, token }, now);
  assert.equal(room.g.xSeat, 1 - xs, 'X troca na revanche');
  assert.ok(room.g.rid > rid0, 'rid novo na revanche');
});

const forcaStep = (room, v, send) => {
  const g = v.g, R = room.g;
  if (!g) return;
  // a palavra nunca vaza antes da hora
  if (R.phase === 'play') { assert.ok(g.word.every((x, i) => !x.c || R.cur.got.includes(x.c)), 'vazou letra'); assert.equal(g.word.length, R.cur.w.length); if (!R.cur.hint) assert.equal(g.hint, ''); }
  if (g.can.guess) { if (Math.random() < 0.1 && g.can.hint) send({ t: 'hint' }); send({ t: 'guess', c: FC.botLetter(R, 'm').toLowerCase() }); }
  else if (g.can.next && Math.random() < 0.5) send({ t: 'next' });
};
check('forca: campanhas inteiras (sozinho, com bots, nos três níveis) terminam zeradas ou sem vidas', () => {
  const ends = {};
  for (const nivel of FC.LEVELS) for (const [size, bots] of [[1, 0], [3, 2]]) for (const fases of [10, 25]) {
    const room = simGeneric('forca', { bots, settings: { nivel, size, fases }, onStep: forcaStep, maxSteps: 20000 });
    assert.equal(room.status, 'ended', 'campanha não terminou');
    const g = room.g;
    assert.ok(g.lives >= 0 && g.lives <= FC.MAXL);
    assert.ok(g.result === 'done' ? g.ph === fases : g.lives === 0);
    assert.deepEqual([...g.ranking].sort(), g.order.slice().sort());
    const key = `${nivel}/${size}`; ends[key] = (ends[key] || '') + (g.result === 'done' ? 'Z' : g.ph);
  }
  console.log('     ', JSON.stringify(ends));
});
check('forca: vez, letra repetida, 3 seguidas, dica do difícil custa parte, palavra perfeita dá vida', () => {
  const now = 70_000_000;
  const { room, pid, token } = createRoom({ code: 'FORC', game: 'forca', name: 'Ana', offline: false, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res;
  handle(room, { op: 'settings', pid, token, settings: { nivel: 'dificil', size: 2 } }, now);
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g, as = s => (s === 0 ? { pid, token } : { pid: b.pid, token: b.token });
  const act = (s, a) => handle(room, { op: 'act', ...as(s), a }, now);
  g.cur.w = 'BANANA'; g.cur.got = []; g.cur.bad = [];
  const t = g.turnSeat;
  assert.throws(() => act(1 - t, { t: 'guess', c: 'a' }), /vez/);
  assert.throws(() => act(1 - t, { t: 'hint' }), /vez/);
  act(t, { t: 'hint' }); assert.equal(g.cur.parts, 1, 'enigma custa uma parte');
  assert.throws(() => act(t, { t: 'hint' }), /aberta/);
  act(t, { t: 'guess', c: 'á' }); assert.equal(g.turnSeat, 1 - t, 'chutou, passa a vez'); assert.equal(g.pts[t], 30);
  assert.throws(() => act(1 - t, { t: 'guess', c: 'A' }), /já foi/);
  act(1 - t, { t: 'guess', c: 'N' }); act(t, { t: 'guess', c: 'X' });
  assert.equal(g.cur.parts, 2);
  act(1 - t, { t: 'guess', c: 'B' });
  assert.equal(g.phase, 'gap'); assert.equal(g.card.kind, 'win'); assert.equal(g.ph, 1);
  assert.ok(viewFor(room, pid, now).g.word.every(x => x.c), 'mostra a palavra no fim');
  handle(room, { op: 'act', ...as(0), a: { t: 'next' } }, now);
  assert.equal(g.phase, 'play'); assert.equal(g.ph, 1);
  // 3 seguidas tiram uma parte; palavra sem erro dá vida
  g.cur.w = 'ABCD'; g.cur.parts = 2; const lives = g.lives;
  act(g.turnSeat, { t: 'guess', c: 'A' }); act(g.turnSeat, { t: 'guess', c: 'B' }); act(g.turnSeat, { t: 'guess', c: 'C' });
  assert.equal(g.cur.parts, 1, '3 seguidas (do time) tiram uma parte');
  act(g.turnSeat, { t: 'guess', c: 'D' });
  assert.equal(g.card.kind, 'perfect'); assert.equal(g.lives, lives + 1);
  tick(room, g.nextAt);
  // enforcar tira vida e troca a palavra da mesma fase
  const ph = g.ph, before = g.list[ph]; g.cur.w = 'QQQ';
  for (const c of 'ABCDEF') act(g.turnSeat, { t: 'guess', c });
  assert.equal(g.card.kind, 'lose'); assert.equal(g.lives, lives); assert.notEqual(g.list[ph], before); assert.equal(g.ph, ph);
});

// ---------- Arremesso 3D ----------
check('basquete: física determinística, arremesso perfeito entra de todo lugar, fraco não', () => {
  for (const seed of [1, 7, 12345, 2 ** 31 - 1, 987654321]) {
    const a = BQ.spots(seed), b = BQ.spots(seed);
    assert.deepEqual(a, b, 'mesma semente, mesmos lugares');
    for (const sp of a.slice(0, 30)) {
      assert.ok(sp.d >= 3.1 && sp.d <= 7.2 && Math.abs(sp.x) <= 1.5, 'lugar fora da quadra');
      const P = BQ.perfect(sp), v = BQ.shotFrom(sp, BQ.idealPower(sp), P.yaw);
      const r1 = BQ.simulate(sp, v), r2 = BQ.simulate(sp, v);
      assert.deepEqual(r1, r2, 'simulação não é determinística');
      assert.ok(r1.make, `perfeito errou em d=${sp.d} x=${sp.x}`);
      assert.ok(!BQ.simulate(sp, BQ.shotFrom(sp, 0, P.yaw)).make, 'fraquinho entrou');
      assert.ok(!BQ.simulate(sp, BQ.shotFrom(sp, BQ.idealPower(sp), P.yaw + 0.6)).make, 'torto entrou');
    }
  }
  // bot difícil acerta mais que o fácil
  const rate = lv => { let m = 0; const sp = BQ.spots(42); for (let i = 0; i < 400; i++) if (BQ.simulate(sp[i % 20], BQ.botShot(sp[i % 20], lv)).make) m++; return m / 400; };
  const f = rate('f'), d = rate('d');
  assert.ok(d > f + 0.15, `bot difícil (${d}) não é melhor que o fácil (${f})`);
});
const basqueteStep = (room, v, send) => {
  const R = room.g, me = v.me.seat, p = R.pl[me];
  for (const pl of v.g.pl) for (const s of pl.log) assert.equal(s.v, undefined, 'vazou a velocidade do arremesso');
  if (R.phase !== 'play' || p.readyAt > R.now || Math.random() < 0.4) return;
  const sp = R.spots[p.k], P = BQ.perfect(sp);
  const good = Math.random() < 0.5;
  send({ t: 'shot', k: p.k, v: BQ.shotFrom(sp, BQ.idealPower(sp) + (good ? 0 : Math.random() - 0.5), P.yaw + (good ? 0 : Math.random() - 0.5)) });
};
check('basquete: partidas contra bot (3 níveis) e entre 2 humanos online terminam com placar certo', () => {
  const games = [];
  for (const lv of ['f', 'm', 'd']) for (const dur of [45, 90]) games.push(simGeneric('basquete', { bots: 1, settings: { lv, dur }, onStep: basqueteStep }));
  for (let k = 0; k < 4; k++) games.push(simGeneric('basquete', { humans: 2, bots: 0, offline: false, settings: { dur: 45 }, onStep: basqueteStep }));
  for (const room of games) {
    const g = room.g, [a, b] = g.pl.map(p => p.makes);
    assert.equal(room.status, 'ended');
    g.pl.forEach(p => { assert.equal(p.makes, p.log.filter(s => s.make).length); assert.ok(p.shots >= p.makes); assert.equal(p.k, p.makes); });
    if (g.draw) assert.equal(a, b); else { assert.equal(g.winner, a > b ? 0 : 1); assert.deepEqual(g.ranking, [g.winner, 1 - g.winner]); }
    assert.ok(g.pl.some(p => p.shots > 3), 'ninguém arremessou');
  }
});
check('basquete: anfitrião valida o arremesso; empate vai pra prorrogação e depois fica empatado', () => {
  let now = 80_000_000;
  const { room, pid, token } = createRoom({ code: 'BASQ', game: 'basquete', name: 'Ana', offline: false, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res;
  handle(room, { op: 'settings', pid, token, settings: { dur: 45 } }, now);
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g, sp = g.spots[0], good = BQ.shotFrom(sp, BQ.idealPower(sp), BQ.perfect(sp).yaw);
  const shot = (who, a) => handle(room, { op: 'act', ...(who ? { pid: b.pid, token: b.token } : { pid, token }), a }, now);
  assert.throws(() => shot(0, { t: 'shot', k: 0, v: good }), /apito/);
  now = g.startAt;
  assert.throws(() => shot(0, { t: 'shot', k: 3, v: good }), /lugar/);
  assert.equal(g.phase, 'play', 'o apito vale mesmo antes do relógio da sala andar');
  assert.throws(() => shot(0, { t: 'shot', k: 0, v: [0, 30, -5] }), /inválido/);
  assert.throws(() => shot(0, { t: 'shot', k: 0, v: [0, 5, 2] }), /inválido/);
  assert.throws(() => shot(0, { t: 'shot', k: 0, v: ['x', 5, -5] }), /inválido/);
  shot(0, { t: 'shot', k: 0, v: good });
  assert.equal(g.pl[0].makes, 1); assert.equal(g.pl[0].k, 1);
  assert.throws(() => shot(0, { t: 'shot', k: 1, v: good }), /Calma/);
  // dois arremessos que a rede juntou (menos de 650 ms de diferença) valem os dois
  now += BQ.GAP; shot(0, { t: 'shot', k: 1, v: BQ.shotFrom(g.spots[1], BQ.idealPower(g.spots[1]), BQ.perfect(g.spots[1]).yaw) });
  assert.equal(g.pl[0].shots, 2);
  g.pl[0].makes = 1; g.pl[0].k = 1; g.pl[0].log.splice(1); g.pl[0].shots = 1; // volta pro placar de antes
  // a Bia empata e ninguém mais acerta
  shot(1, { t: 'shot', k: 0, v: good });
  assert.equal(g.pl[1].makes, 1);
  now = g.endAt; tick(room, now);
  assert.equal(g.phase, 'settle');
  // saiu antes da buzina e chegou atrasado: ainda conta (aqui, um arremesso pra fora)
  now = g.endAt + 600; shot(0, { t: 'shot', k: 1, v: [0, 3, -3] });
  assert.equal(g.pl[0].makes, 1);
  now = g.endAt + BQ.GRACE + 1;
  assert.throws(() => shot(0, { t: 'shot', k: 1, v: good }), /tempo/);
  now = g.nextAt; tick(room, now);
  assert.equal(g.ot, 1); assert.equal(g.phase, 'play'); assert.equal(room.status, 'playing');
  now = g.endAt; tick(room, now); now = g.nextAt; tick(room, now);
  assert.equal(room.status, 'ended'); assert.equal(g.draw, true); assert.equal(g.winner, null);
  // revanche guarda a série
  handle(room, { op: 'restart', pid, token }, now);
  assert.deepEqual(room.g.series, [0, 0]);
});

// ---------- Pênaltis 3D ----------
const penaltisStep = (room, v, send) => {
  const R = room.g, g = v.g, me = v.me.seat;
  // a escolha do outro nunca aparece antes da bola sair
  if (g.phase === 'aim') { assert.equal(g.kicks.length, R.kicks.length); const other = 1 - me; if (R.pick[other]) assert.notDeepEqual(g.mine, R.pick[other]); }
  if (Math.random() < 0.5) return;
  if (g.can.kick) send({ t: 'kick', x: Math.random() * 2.4 - 1.2, y: Math.random() * 1.2, p: Math.random() });
  if (g.can.dive) send({ t: 'dive', x: Math.random() * 2 - 1, y: Math.random() });
};
check('pênaltis: chance de gol realista e goleiro que adivinha o canto ajuda', () => {
  let goals = 0, saves = 0;
  for (let i = 0; i < 3000; i++) { const k = PK.botKick('m', []), j = PK.judge(PK.strikeBall(k.aim, k.p), PK.botDive('m', []), k.p); if (j.res === 'goal') goals++; if (j.res === 'save') saves++; }
  assert.ok(goals > 3000 * 0.6 && goals < 3000 * 0.9, `gols ${goals}`);
  assert.ok(saves > 3000 * 0.1, `defesas ${saves}`);
  const still = { aim: { x: -0.8, y: 0.2 }, p: 0.7 };
  let right = 0, wrong = 0;
  for (let i = 0; i < 500; i++) { const b = PK.strikeBall(still.aim, still.p); if (PK.judge(b, { x: -0.75, y: 0.25 }, 0.7).res === 'save') right++; if (PK.judge(b, { x: 0.75, y: 0.25 }, 0.7).res === 'save') wrong++; }
  assert.ok(right > 400 && wrong < 25, `certo ${right} errado ${wrong}`);
  assert.equal(PK.judge({ x: 0, y: 3.4 }, null, 1).res, 'out');
  assert.equal(PK.judge({ x: 3.7, y: 1 }, null, 0.7).res, 'post');
  assert.ok(PK.flightMs(0.9) < PK.flightMs(0.3), 'chute forte chega antes');
});
check('pênaltis: partidas contra bot e entre 2 humanos online terminam com placar e revezamento certos', () => {
  const rooms = [];
  for (const lv of ['f', 'm', 'd']) for (const kicks of [3, 5]) rooms.push(simGeneric('penaltis', { bots: 1, settings: { lv, kicks }, onStep: penaltisStep }));
  for (let k = 0; k < 6; k++) rooms.push(simGeneric('penaltis', { humans: 2, bots: 0, offline: false, settings: { kicks: 5 }, onStep: penaltisStep }));
  for (const room of rooms) {
    const g = room.g, N = room.settings.kicks;
    assert.equal(room.status, 'ended');
    g.kicks.forEach((k, i) => { assert.equal(k.n, i); assert.equal(k.s, (g.first + i) % 2, 'batedor fora da vez'); assert.equal(k.kp, 1 - k.s); });
    const goals = [0, 1].map(s => g.kicks.filter(k => k.s === s && k.res === 'goal').length);
    assert.deepEqual(goals, g.goals);
    assert.ok(Math.abs(g.taken[0] - g.taken[1]) <= 1);
    if (g.draw) assert.equal(goals[0], goals[1]);
    else {
      assert.ok(goals[g.winner] > goals[1 - g.winner]);
      if (!g.sudden) { const l = 1 - g.winner; assert.ok(goals[l] + (N - g.taken[l]) < goals[g.winner], 'acabou antes da hora'); }
      else assert.equal(g.taken[0], g.taken[1], 'morte súbita termina com o mesmo número de cobranças');
    }
  }
});
check('pênaltis: vez de cada um, escolha escondida, morte súbita e fim antecipado', () => {
  let now = 90_000_000;
  const { room, pid, token } = createRoom({ code: 'PENA', game: 'penaltis', name: 'Ana', offline: false, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res;
  handle(room, { op: 'settings', pid, token, settings: { kicks: 3 } }, now);
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g, who = s => (s === 0 ? { pid, token } : { pid: b.pid, token: b.token });
  const act = (s, a) => handle(room, { op: 'act', ...who(s), a }, now);
  const view = s => viewFor(room, who(s).pid, now).g;
  assert.throws(() => act(0, { t: 'dive', x: 0, y: 0 }), /próxima/);
  now = g.nextAt; tick(room, now);
  assert.equal(g.phase, 'aim');
  const goal = () => { const kk = (g.first + g.n) % 2; act(kk, { t: 'kick', x: 0, y: 0.5, p: 0.7 }); act(1 - kk, { t: 'dive', x: 1, y: 0.1 }); now = g.showUntil; tick(room, now); };
  const miss = () => { const kk = (g.first + g.n) % 2; act(kk, { t: 'kick', x: 0, y: 1.4, p: 1 }); act(1 - kk, { t: 'dive', x: 0, y: 0.5 }); now = g.showUntil; tick(room, now); };
  const kk = (g.first + g.n) % 2;
  assert.throws(() => act(1 - kk, { t: 'kick', x: 0, y: 0.5, p: 0.7 }), /goleiro/);
  assert.throws(() => act(kk, { t: 'dive', x: 0, y: 0.5 }), /bate/);
  assert.throws(() => act(kk, { t: 'kick', x: 'a', y: 0.5, p: 0.7 }), /inválida/);
  act(kk, { t: 'kick', x: -0.8, y: 0.2, p: 0.7 });
  assert.throws(() => act(kk, { t: 'kick', x: 0, y: 0.5, p: 0.7 }), /já escolheu/);
  const kv = view(1 - kk);
  assert.equal(kv.mine, null); assert.deepEqual(kv.locked, [true, true].map((x, i) => i === kk)); assert.equal(kv.kicks.length, 0);
  assert.equal(JSON.stringify(kv).includes('-0.8'), false, 'vazou a mira pro goleiro');
  act(1 - kk, { t: 'dive', x: 1, y: 0.1 });
  assert.equal(g.phase, 'show'); assert.equal(g.kicks.length, 1);
  now = g.showUntil; tick(room, now);
  // 3 pra cada, todos gol → morte súbita
  for (let i = 1; i < 6; i++) goal();
  assert.equal(g.sudden, true); assert.equal(room.status, 'playing');
  goal(); miss();
  assert.equal(room.status, 'ended'); assert.equal(g.winner, g.first); assert.deepEqual(g.goals.map(x => x).sort(), [3, 4]);
  // revanche: fim antecipado (2 gols contra 2 erros em 3 cobranças)
  handle(room, { op: 'restart', pid, token }, now);
  const h = room.g; now = h.nextAt; tick(room, now);
  const order = [() => { const k = (h.first + h.n) % 2; act(k, { t: 'kick', x: 0, y: 0.5, p: 0.7 }); act(1 - k, { t: 'dive', x: 1, y: 0.1 }); now = h.showUntil; tick(room, now); },
    () => { const k = (h.first + h.n) % 2; act(k, { t: 'kick', x: 0, y: 1.4, p: 1 }); act(1 - k, { t: 'dive', x: 0, y: 0.5 }); now = h.showUntil; tick(room, now); }];
  order[0](); order[1](); order[0](); order[1]();
  assert.equal(room.status, 'ended', 'acaba quando o outro não alcança mais'); assert.equal(h.taken[0] + h.taken[1], 4);
  assert.equal(h.winner, h.first); assert.deepEqual(h.series.reduce((a, x) => a + x, 0), 2);
});
check('pênaltis: tempo estourado escolhe no automático e conta falta', () => {
  let now = 95_000_000;
  const { room, pid, token } = createRoom({ code: 'PENB', game: 'penaltis', name: 'Ana', offline: false, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res;
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g;
  now = g.nextAt; tick(room, now);
  for (const x of [pid, b.pid]) handle(room, { op: 'sync', pid: x, token: x === pid ? token : b.token, touch: true }, g.deadline - 100);
  // a escolha que chega um pouquinho depois do prazo (atraso da rede) ainda vale
  now = g.deadline + 300; tick(room, now);
  assert.equal(g.phase, 'aim');
  const kk = (g.first + g.n) % 2, who = kk === 0 ? { pid, token } : { pid: b.pid, token: b.token };
  handle(room, { op: 'act', ...who, a: { t: 'kick', x: 0.6, y: 0.3, p: 0.6 } }, now);
  now = g.deadline + PK.LATE; tick(room, now);
  assert.equal(g.phase, 'show'); assert.equal(g.kicks.length, 1);
  assert.equal(g.kicks[0].aim.x, 0.6, 'a escolha atrasada foi trocada pela automática');
  assert.equal(room.players[who.pid].strikes || 0, 0);
  assert.equal(room.players[kk === 0 ? b.pid : pid].strikes, 1);
});

check('frases rápidas: só da lista, sem metralhadora, e bot responde às vezes', () => {
  let now = 96_000_000;
  const { room, pid, token } = createRoom({ code: 'FRAS', game: 'truco', name: 'Ana', offline: false, now });
  handle(room, { op: 'fillBots', pid, token }, now);
  assert.throws(() => handle(room, { op: 'chat', pid, token, i: 999 }, now), /Frase inválida/);
  assert.throws(() => handle(room, { op: 'chat', pid, token, i: 'oi' }, now), /Frase inválida/);
  handle(room, { op: 'chat', pid, token, i: PHRASES.indexOf('Boa!') }, now);
  handle(room, { op: 'chat', pid, token, i: PHRASES.indexOf('Kkkkk') }, now + 300); // rápido demais: ignora
  const mine = room.feed.filter(f => f.kind === 'chat' && !f.bot);
  assert.equal(mine.length, 1); assert.equal(mine[0].name, 'Ana'); assert.equal(mine[0].seat, 0);
  let replies = 0;
  for (let k = 0; k < 40; k++) {
    now += 2000;
    handle(room, { op: 'chat', pid, token, i: PHRASES.indexOf('Boa partida!') }, now);
    const r = room.feed.filter(f => f.kind === 'chat' && f.bot && f.t > now + 1200);
    if (r.length) { replies++; assert.ok(['Boa partida!', '👏'].includes(PHRASES[r[0].i])); assert.ok(room.seats[r[0].seat].bot); }
  }
  assert.ok(replies > 5 && replies < 35, `respostas de bot: ${replies}`);
  assert.ok(viewFor(room, pid, now).feed.some(f => f.kind === 'chat'));
});


// ---------- sinuca ----------
const sDeg = r => r * 180 / Math.PI;
check('sinuca: física — 90° no corte seco, 30° rolando, throw, puxada, siga e efeito na tabela', () => {
  const { R, mk, createSim, simulate } = BL;
  // branca deslizando sem giro, corte de 30°: sai ~90° da bola da vez, que sai com 1-3° de throw
  {
    const cut = Math.PI / 6, dx = Math.cos(cut), dy = Math.sin(cut);
    const cb = mk(0, -2 * R - dx * 0.0005, -dy * 0.0005), ob = mk(1, 0, 0);
    cb.vx = dx * 2; cb.vy = dy * 2;
    const sim = createSim([cb, ob], null); for (let k = 0; k < 6; k++) sim.frame();
    const sep = sDeg(Math.atan2(cb.vy, cb.vx) - Math.atan2(ob.vy, ob.vx)), thr = sDeg(Math.atan2(ob.vy, ob.vx));
    assert.ok(sep > 80 && sep < 92, `separação no corte seco: ${sep}`);
    assert.ok(thr > 0.8 && thr < 3.5, `throw: ${thr}`);
  }
  // branca rolando, meia-bola: depois de voltar a rolar, desvia uns 30°
  {
    const cut = Math.PI / 6, dx = Math.cos(cut), dy = Math.sin(cut);
    const cb = mk(0, -2 * R - dx * 0.5, -dy * 0.5), ob = mk(1, 0, 0);
    const sim = createSim([cb, ob], { dx, dy, v: 1.4, a: 0, b: 0.4 });
    let hit = false;
    while (sim.frame()) { if (sim.events.some(e => e.k === 'b')) hit = true; if (hit && sim.t > 0 && Math.abs(cb.vx - R * cb.wy) < 1e-6 && Math.abs(cb.vy + R * cb.wx) < 1e-6 && sim.events.at(-1).t < sim.t - 0.05) break; }
    const dev = Math.abs(sDeg(Math.atan2(dy, dx) - Math.atan2(cb.vy, cb.vx)));
    assert.ok(dev > 25 && dev < 37, `regra dos 30°: ${dev}`);
  }
  // reta a 60 cm: puxada volta, bate-e-para fica, siga continua
  const straight = (v, b) => { const cb = mk(0, -0.6, 0), ob = mk(1, 0, 0); simulate([cb, ob], { dx: 1, dy: 0, v, a: 0, b }); return cb.x + 2 * R; };
  assert.ok(straight(3, -0.5) < -0.15, 'puxada não voltou');
  assert.ok(Math.abs(straight(2.2, -0.22)) < 0.08, 'bate-e-para andou demais');
  assert.ok(straight(2.2, 0.45) > 0.25, 'siga não seguiu');
  // efeito na tabela: a favor fecha o ângulo (sai mais rente), contra abre
  const rail = a => {
    const cb = mk(0, -0.3, 0), sim = createSim([cb], { dx: Math.SQRT1_2, dy: Math.SQRT1_2, v: 1.6, a, b: 0 });
    while (sim.frame() && cb.vy >= 0);
    for (let k = 0; k < 30; k++) sim.frame();
    return sDeg(Math.atan2(-cb.vy, cb.vx));
  };
  const none = rail(0), run = rail(0.45), rev = rail(-0.45);
  assert.ok(run < none - 5 && rev > none + 4, `tabela: sem ${none}, a favor ${run}, contra ${rev}`);
  // velocidade nunca aumenta sozinha numa tacada qualquer (energia só cai)
  const bs = BL.rack(() => 0), sim = createSim(bs, { dx: 1, dy: 0.002, v: 8 });
  const ke = () => bs.reduce((t, b) => t + (b.on ? b.vx * b.vx + b.vy * b.vy + 0.4 * R * R * (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz) : 0), 0);
  let last = ke();
  while (sim.frame()) { const e = ke(); assert.ok(e <= last * 1.0001 + 1e-9, 'energia aumentou'); last = e; }
});
check('sinuca: caçapas aceitam bola certa e cospem bola na quina; saída espalha o triângulo', () => {
  const { R, mk, simulate, HL, HW } = BL;
  const roll = (x, y, dx, dy, v) => { const b = mk(0, x, y); const l = Math.hypot(dx, dy); simulate([b], { dx: dx / l, dy: dy / l, v, a: 0, b: 0.4 }); return b.on ? -1 : b.p; };
  assert.equal(roll(HL - 0.4, HW - 0.4, 1, 1, 1), 1, 'canto em diagonal');
  assert.equal(roll(HL - 0.6, HW - R - 0.0005, 1, 0, 0.8), 1, 'canto colado na tabela, devagar');
  assert.equal(roll(HL - 0.6, HW - R - 0.0005, 1, 0, 3), 1, 'canto colado na tabela, forte');
  assert.equal(roll(0, 0, 0, 1, 1), 4, 'meio reto devagar');
  assert.equal(roll(0, 0, 0, 1, 4), 4, 'meio reto forte');
  assert.equal(roll(-0.35, HW - 0.12, 0.94, 0.342, 2), -1, 'meio em ângulo fechado não entra');
  assert.equal(roll(HL - 0.5, HW - 0.44, 1, 1, 1.5), -1, 'pegando a quina não entra');
  let s = 99; const rand = n => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) % n; };
  let pots = 0, spread = 0, scratch = 0;
  for (let k = 0; k < 24; k++) {
    const bs = BL.rack(rand);
    const r = simulate(bs, { dx: 1, dy: ((k % 7) - 3) * 0.0015, v: 9.5, a: 0, b: -0.1 });
    const on = r.balls.filter(b => b.on);
    // pode sobrar bola parada na boca da caçapa (passou da tabela, mas não da garganta)
    for (const b of on) assert.ok(Math.abs(b.x) < HL + 0.03 && Math.abs(b.y) < HW + 0.03 && (Math.abs(b.x) <= HL - R + 1e-6 || Math.abs(b.y) <= HW - R + 1e-6 || Math.abs(b.x) > HL - 0.1), 'bola fora da mesa');
    for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) assert.ok(Math.hypot(on[i].x - on[j].x, on[i].y - on[j].y) > 2 * R * 0.995, 'bolas uma dentro da outra');
    pots += bs.filter(b => !b.on && b.n).length; if (!bs[0].on) scratch++;
    const ob = on.filter(b => b.n); spread += ob.reduce((a, b) => a + Math.hypot(b.x - BL.FOOT[0], b.y), 0) / ob.length;
  }
  assert.ok(spread / 24 > 0.6, `saída não espalhou: ${spread / 24}`);
  assert.ok(pots / 24 > 0.15 && pots / 24 < 2.5, `bolas por saída: ${pots / 24}`);
  assert.ok(scratch <= 6, `branca caiu demais na saída: ${scratch}`);
  const a = simulate(BL.rack(() => 3), { dx: 1, dy: 0.001, v: 9 }), b = simulate(BL.rack(() => 3), { dx: 1, dy: 0.001, v: 9 });
  assert.equal(JSON.stringify(a), JSON.stringify(b), 'simulação não é determinística');
});
// mesa montada na mão pra testar regra
function snRoom(balls, extra = {}, settings = null) {
  const now = 50_000_000;
  const { room, pid, token } = createRoom({ code: 'SNK', game: 'sinuca', name: 'Ana', offline: true, now });
  if (settings) handle(room, { op: 'settings', pid, token, settings }, now);
  handle(room, { op: 'addBot', pid, token, seat: 1 }, now);
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g;
  Object.assign(g, { balls: balls.map(([n, x, y]) => ({ n, x, y })), brk: false, hand: '', grp: [0, 0], phase: 'play', turnSeat: 0, autoTurn: false, plan: null }, extra);
  const shoot = (a, t = now + 100) => {
    handle(room, { op: 'act', pid, token, a: { t: 'shot', ...a } }, t);
    assert.equal(g.phase, 'roll');
    tick(room, g.rollEnd + 1);
  };
  return { room, g, pid, token, shoot, now };
}
// tacada reta da branca em (cx, cy) pra mandar a bola em (x, y) na direção do ponto de mira da caçapa
function snAim(cx, cy, x, y, pk) {
  const [ax, ay] = BL.POCKETS[pk].aim, l = Math.hypot(ax - x, ay - y), ux = (ax - x) / l, uy = (ay - y) / l;
  const gx = x - 2 * BL.R * ux, gy = y - 2 * BL.R * uy, d = Math.hypot(gx - cx, gy - cy);
  return { dx: (gx - cx) / d, dy: (gy - cy) / d };
}
check('sinuca: regras da bola 8 (grupo, falta, bola na mão, 8 cantada)', () => {
  const HL = BL.HL, HW = BL.HW;
  // mesa aberta: matou a 3 direito → fica com as lisas e continua
  {
    const { g, shoot } = snRoom([[0, 0.4, 0.15], [3, 0.8, 0.35], [11, -0.8, -0.3], [8, -0.5, 0.2]]);
    shoot({ ...snAim(0.4, 0.15, 0.8, 0.35, 1), v: 2 });
    assert.deepEqual(g.grp, [1, 2]); assert.equal(g.turnSeat, 0); assert.equal(g.hand, '');
    assert.ok(!g.balls.some(b => b.n === 3));
  }
  // branca na caçapa: falta, bola na mão pro outro, branca volta pra mesa
  {
    const { g, shoot } = snRoom([[0, HL - 0.4, HW - 0.4], [3, -0.8, 0.3], [11, -0.8, -0.3], [8, -0.5, 0]], { grp: [1, 2] });
    shoot({ dx: Math.SQRT1_2, dy: Math.SQRT1_2, v: 1.2 });
    assert.equal(g.turnSeat, 1); assert.equal(g.hand, 'a'); assert.ok(g.balls.some(b => b.n === 0));
    assert.equal(g.last.foul, 'A branca caiu');
  }
  // bater primeiro na bola do outro é falta
  {
    const { g, shoot } = snRoom([[0, 0, 0], [11, 0.4, 0], [3, -0.8, 0.3], [8, -0.5, 0.3]], { grp: [1, 2] });
    shoot({ dx: 1, dy: 0, v: 2 });
    assert.equal(g.turnSeat, 1); assert.equal(g.hand, 'a'); assert.match(g.last.foul, /bola do outro/);
  }
  // encostar de leve sem ninguém ir na tabela é falta
  {
    const { g, shoot } = snRoom([[0, 0, 0], [3, 0.1, 0], [11, -0.8, 0.3], [8, -0.5, 0.3]], { grp: [1, 2] });
    shoot({ dx: 1, dy: 0, v: 0.25 });
    assert.match(g.last.foul, /tabela/); assert.equal(g.turnSeat, 1);
  }
  // matar a 8 antes da hora perde
  {
    const { room, g, shoot } = snRoom([[0, 0.4, 0.15], [8, 0.8, 0.35], [3, -0.8, 0.3], [11, -0.8, -0.3]], { grp: [1, 2] });
    shoot({ ...snAim(0.4, 0.15, 0.8, 0.35, 1), v: 2 });
    assert.equal(g.phase, 'over'); assert.equal(g.winner, 1); assert.equal(room.status, 'ended');
  }
  // na 8: sem cantar não deixa; cantada certa ganha, errada perde
  {
    const { room, g, pid, token, shoot, now } = snRoom([[0, 0.4, 0.15], [8, 0.8, 0.35], [11, -0.8, -0.3]], { grp: [1, 2] });
    assert.ok(SN.onEight(g, 0));
    assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'shot', ...snAim(0.4, 0.15, 0.8, 0.35, 1), v: 2 } }, now + 50), /caçapa/);
    shoot({ ...snAim(0.4, 0.15, 0.8, 0.35, 1), v: 2, call: 1 });
    assert.equal(g.winner, 0); assert.equal(g.result, 'eight'); assert.deepEqual(g.series, [1, 0]);
  }
  {
    const { g, shoot } = snRoom([[0, 0.4, 0.15], [8, 0.8, 0.35], [11, -0.8, -0.3]], { grp: [1, 2] });
    shoot({ ...snAim(0.4, 0.15, 0.8, 0.35, 1), v: 2, call: 3 });
    assert.equal(g.winner, 1); assert.equal(g.result, 'eight-foul');
  }
  // bola na mão: não pode pôr em cima de outra bola; na saída só atrás da linha
  {
    const { room, g, pid, token, now } = snRoom([[0, 0, 0], [3, 0.5, 0], [11, -0.8, -0.3], [8, -0.5, 0.3]], { grp: [1, 2], hand: 'a' });
    assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'shot', dx: 1, dy: 0, v: 1, cx: 0.5, cy: 0.01 } }, now + 50), /branca/);
    g.hand = 'k';
    assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'shot', dx: 1, dy: 0, v: 1, cx: 0.2, cy: 0 } }, now + 50), /linha/);
    assert.throws(() => handle(room, { op: 'act', pid, token, a: { t: 'shot', dx: 'x', dy: 0, v: 1 } }, now + 50), /inválida/);
    handle(room, { op: 'act', pid, token, a: { t: 'shot', dx: 1, dy: 0, v: 3, cx: BL.HEAD_X - 0.1, cy: 0 } }, now + 50);
    assert.equal(g.shot.start.find(b => b.n === 0).x, BL.HEAD_X - 0.1);
  }
  // a 8 que cai na saída volta pro lugar e a vez continua
  {
    const { g, shoot } = snRoom([[0, 0.4, 0.15], [8, 0.8, 0.35], [3, -0.8, 0.3], [11, -0.8, -0.3]], { brk: true, hand: 'k' });
    shoot({ ...snAim(BL.HEAD_X, 0.15, 0.8, 0.35, 1), v: 2.5, cx: BL.HEAD_X, cy: 0.15 });
    const b8 = g.balls.find(b => b.n === 8);
    assert.ok(b8 && Math.abs(b8.y) < 1e-9, 'a 8 não voltou'); assert.equal(g.phase, 'play');
  }
});
check('sinuca: bola 9 e bola da vez (bater na menor, 9 ganha, pontos, falta devolve bola)', () => {
  // bola 9: bater primeiro em outra que não a menor é falta, bola na mão pro outro
  {
    const { g, shoot } = snRoom([[0, 0, 0], [3, 0.4, 0], [1, -0.8, 0.3], [9, -0.5, 0.3]], {}, { modo: '9' });
    assert.equal(g.mode, '9'); assert.deepEqual(SN.targets(g, 0), [1]);
    shoot({ dx: 1, dy: 0, v: 2 });
    assert.equal(g.turnSeat, 1); assert.equal(g.hand, 'a'); assert.match(g.last.foul, /primeiro na 1/);
  }
  // matou a menor: continua
  {
    const { g, shoot } = snRoom([[0, 0.4, 0.15], [2, 0.8, 0.35], [5, -0.8, -0.3], [9, -0.5, 0.2]], {}, { modo: '9' });
    shoot({ ...snAim(0.4, 0.15, 0.8, 0.35, 1), v: 2 });
    assert.equal(g.turnSeat, 0); assert.equal(g.last.foul, ''); assert.ok(!g.balls.some(b => b.n === 2));
  }
  // matou a 9 sem falta: ganhou
  {
    const { room, g, shoot } = snRoom([[0, 0.4, 0.15], [9, 0.8, 0.35]], {}, { modo: '9' });
    shoot({ ...snAim(0.4, 0.15, 0.8, 0.35, 1), v: 2 });
    assert.equal(g.winner, 0); assert.equal(g.result, 'nine'); assert.equal(room.status, 'ended');
  }
  // a 9 que cai com falta (bateu nela antes da menor) volta pra mesa
  {
    const { g, shoot } = snRoom([[0, 0.4, 0.15], [9, 0.8, 0.35], [4, -0.8, -0.3]], {}, { modo: '9' });
    shoot({ ...snAim(0.4, 0.15, 0.8, 0.35, 1), v: 2 });
    assert.equal(g.phase, 'play'); assert.equal(g.turnSeat, 1); assert.ok(g.balls.some(b => b.n === 9 && b.y === 0), 'a 9 não voltou');
  }
  // bola da vez: matar dá os pontos do número e continua
  {
    const { g, shoot } = snRoom([[0, 0.4, 0.15], [3, 0.8, 0.35], [7, -0.8, -0.3], [10, -0.5, 0.2]], {}, { modo: 'vez', mesa: 'bar' });
    shoot({ ...snAim(0.4, 0.15, 0.8, 0.35, 1), v: 2 });
    assert.deepEqual(g.pts, [3, 0]); assert.equal(g.turnSeat, 0);
  }
  // falta: o outro ganha a bola da vez (mínimo 4) e a bola que caiu volta
  {
    const { g, shoot } = snRoom([[0, 0.4, 0.15], [6, 0.8, 0.35], [2, -0.8, -0.3], [10, -0.5, 0.2]], {}, { modo: 'vez' });
    shoot({ ...snAim(0.4, 0.15, 0.8, 0.35, 1), v: 2 });
    assert.deepEqual(g.pts, [0, 4]); assert.equal(g.turnSeat, 1); assert.equal(g.hand, 'a');
    assert.ok(g.balls.some(b => b.n === 6), 'a 6 não voltou');
  }
  {
    const { g, shoot } = snRoom([[0, 0, 0], [9, 0.4, 0], [7, -0.8, 0.3], [10, -0.5, 0.3]], {}, { modo: 'vez' });
    shoot({ dx: 1, dy: 0, v: 2 });
    assert.deepEqual(g.pts, [0, 7]);
  }
  // última bola: ganha quem tem mais pontos; e quem não pode mais ser alcançado ganha antes
  {
    const { room, g, shoot } = snRoom([[0, 0.4, 0.15], [10, 0.8, 0.35]], { pts: [20, 25] }, { modo: 'vez' });
    shoot({ ...snAim(0.4, 0.15, 0.8, 0.35, 1), v: 2 });
    assert.equal(room.status, 'ended'); assert.equal(g.winner, 0); assert.deepEqual(g.pts, [30, 25]);
  }
  {
    const { room, g, shoot } = snRoom([[0, 0.4, 0.15], [3, 0.8, 0.35], [4, -0.8, -0.3]], { pts: [10, 25] }, { modo: 'vez' });
    shoot({ ...snAim(0.4, 0.15, 0.8, 0.35, 1), v: 2 });
    assert.equal(room.status, 'ended'); assert.equal(g.winner, 1); assert.equal(g.result, 'points');
  }
  // mesas: cada uma com a sua medida, as racks cabem e a física continua determinística
  for (const key of Object.keys(BL.SPECS)) {
    const T = BL.getTable(key);
    for (const fn of [BL.rack, BL.rack9, BL.rack10]) {
      const bs = fn(() => 1, T);
      for (const b of bs) assert.ok(Math.abs(b.x) < T.HL - BL.R && Math.abs(b.y) < T.HW - BL.R, `${key}: bola fora`);
      const a = BL.simulate(fn(() => 2, T), { dx: 1, dy: 0.003, v: 9 }, T), b = BL.simulate(fn(() => 2, T), { dx: 1, dy: 0.003, v: 9 }, T);
      assert.equal(JSON.stringify(a), JSON.stringify(b), `${key}: não é determinística`);
    }
    // o buraco fica pra fora da área de jogo
    for (const pk of T.pockets) { const [hx, hy, hr] = pk.hole; assert.ok(hr > 0.04 && (Math.abs(hx) > T.HL || Math.abs(hy) > T.HW), `${key}: buraco dentro da mesa`); }
  }
  assert.ok(BL.getTable('clube').HL > BL.getTable('bar').HL && BL.getTable('boteco').CM > BL.getTable('bar').CM);
  // configuração estranha cai no padrão
  assert.deepEqual(SN.normSettings({ modo: 'x', mesa: 'y', lv: 'z' }), { lv: 'm', modo: '8', mesa: 'bar' });
});
const sinucaStep = (room, v, send) => {
  const g = v.g, R = room.g, me = v.me.seat, T = BL.getTable(R.tab);
  for (const b of g.balls) assert.ok(Math.abs(b.x) < T.HL + 0.03 && Math.abs(b.y) < T.HW + 0.03, 'bola fora da mesa');
  if (R.mode === 'vez') assert.equal(R.pts[0] + R.pts[1] + SN.pointsLeft(R.balls) >= 55, true, 'ponto sumiu');
  if (g.phase === 'roll') assert.ok(g.shot && g.shot.start.length >= g.balls.length - 1);
  if (g.can.shoot && Math.random() < 0.85) {
    if (Math.random() < 0.2) send({ t: 'aim', dx: Math.random() - 0.5, dy: 0.3, p: 0.4 });
    else send({ t: 'shot', ...SN.plan(R, me, ['f', 'm', 'd'][Math.random() * 3 | 0]) });
  }
};
check('sinuca: partidas inteiras contra bot e entre 2 pessoas online (com quem some) terminam', () => {
  const games = [];
  for (const lv of ['f', 'm', 'd']) games.push(simGeneric('sinuca', { bots: 1, settings: { lv }, onStep: sinucaStep }));
  games.push(simGeneric('sinuca', { humans: 2, bots: 0, offline: false, timer: 20, onStep: sinucaStep }));
  games.push(simGeneric('sinuca', { humans: 2, bots: 0, offline: false, timer: 20, onStep: (room, v, send) => { if (v.me.seat === 0) sinucaStep(room, v, send); } }));
  for (const room of games) {
    assert.equal(room.status, 'ended', `partida não terminou: ${room.g.msg}`);
    assert.ok([0, 1].includes(room.g.winner));
    assert.ok(['eight', 'eight-foul'].includes(room.g.result), room.g.result);
  }
  // os outros modos, em todas as mesas
  const more = [];
  for (const [modo, mesa, lv] of [['9', 'bar', 'm'], ['9', 'clube', 'd'], ['9', 'boteco', 'f'], ['vez', 'neon', 'm'], ['vez', 'boteco', 'd'], ['vez', 'clube', 'f'], ['8', 'clube', 'm'], ['8', 'boteco', 'm']]) {
    more.push([modo, simGeneric('sinuca', { bots: 1, settings: { lv, modo, mesa }, onStep: sinucaStep })]);
  }
  more.push(['9', simGeneric('sinuca', { humans: 2, bots: 0, offline: false, timer: 20, settings: { modo: '9', mesa: 'boteco' }, onStep: sinucaStep })]);
  more.push(['vez', simGeneric('sinuca', { humans: 2, bots: 0, offline: false, timer: 20, settings: { modo: 'vez' }, onStep: sinucaStep })]);
  for (const [modo, room] of more) {
    assert.equal(room.status, 'ended', `partida (${modo}) não terminou: ${room.g.msg}`);
    assert.equal(room.g.mode, modo);
    const ok = { 8: ['eight', 'eight-foul'], 9: ['nine'], vez: ['points'] }[modo];
    assert.ok(ok.includes(room.g.result), `${modo}: ${room.g.result}`);
    if (modo === 'vez') { const [a, b] = room.g.pts, w = room.g.winner; assert.ok(room.g.pts[w] >= room.g.pts[1 - w], `pontos ${a} × ${b}, ganhou ${w}`); }
  }
  // revanche: a saída troca de lado
  const r = games[0], first = r.g.breaker;
  handle(r, { op: 'restart', pid: Object.keys(r.players)[0], token: Object.values(r.players)[0].token }, 99_000_000);
  assert.equal(r.g.breaker, 1 - first); assert.equal(r.g.brk, true);
});

// ---------- brinquedos de roleta (Pula Barril, Tubarão Dentuço) ----------
const roletaStep = (room, v, send) => {
  const g = v.g, me = v.me.seat, R = room.g;
  assert.ok(R.lives.every(l => l >= 0 && l <= R.maxLives), 'vida fora do lugar');
  if (R.phase === 'play') {
    assert.equal(g.trap, -1, 'vazou o furo/dente premiado');
    assert.equal(JSON.stringify({ ...g, know: null }).includes('"trap":' + R.trap + ','), false, 'trap no view');
  }
  if (g.know) assert.deepEqual(g.know, R.know[me], 'conhecimento de outro jogador');
  if (g.can.poke && Math.random() < 0.3) { const free = g.used.map((u, i) => (u < 0 ? i : -1)).filter(i => i >= 0); send({ t: 'poke', i: free[Math.random() * free.length | 0] }); return; }
  if (g.can.stop && Math.random() < 0.4) { send({ t: 'stop' }); return; }
  if (g.can.pick && Math.random() < 0.7) {
    const free = g.used.map((u, i) => (u < 0 ? i : -1)).filter(i => i >= 0 && !(g.know && g.know.trap === i && free0(g) > 1));
    send({ t: 'pick', i: free[Math.random() * free.length | 0] });
  }
};
const free0 = g => g.used.filter(u => u < 0).length;
const checkRoletaEnd = room => {
  const g = room.g, n = room.seats.length;
  assert.equal(room.status, 'ended', `partida não terminou: ${g.msg}`);
  assert.equal(g.phase, 'over');
  assert.equal(g.ranking.length, n, 'ranking incompleto');
  assert.deepEqual([...g.ranking].sort(), [...Array(n).keys()], 'ranking repetido');
  assert.equal(g.ranking[0], g.winner);
  assert.ok(g.lives[g.winner] > 0, 'vencedor sem vida');
  g.ranking.slice(1).forEach(s => assert.equal(g.lives[s], 0));
  assert.deepEqual(g.ranking.slice(1), [...g.out].reverse(), 'ranking fora da ordem de saída');
};

check('pula barril e tubarão: partidas com bots (3 níveis) e com 2 pessoas online terminam com ranking certo', () => {
  for (const game of ['barril', 'tubarao']) {
    for (const lv of ['f', 'm', 'd']) checkRoletaEnd(simGeneric(game, { bots: 3, settings: { lv, lives: 2, size: 4 }, onStep: roletaStep }));
    checkRoletaEnd(simGeneric(game, { humans: 2, bots: 2, offline: false, timer: 20, settings: { lives: 3, size: 4 }, onStep: roletaStep }));
    checkRoletaEnd(simGeneric(game, { humans: 3, bots: 3, offline: false, timer: 20, settings: { lives: 1, size: 6 }, onStep: roletaStep }));
    // quem some: só a primeira pessoa joga, o tempo estoura para a outra
    checkRoletaEnd(simGeneric(game, { humans: 2, bots: 0, offline: false, timer: 20, settings: { size: 2 }, onStep: (room, v, send) => { if (v.me.seat === 0) roletaStep(room, v, send); } }));
  }
});

check('pula barril: um furo por vez, furo ocupado recusado, pato pula e perde vida', () => {
  let now = 91_000_000;
  const { room, pid, token } = createRoom({ code: 'BARR', game: 'barril', name: 'Ana', offline: false, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res;
  handle(room, { op: 'settings', pid, token, settings: { size: 2, lives: 2, timer: 0 } }, now);
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g, who = s => (s === 0 ? { pid, token } : { pid: b.pid, token: b.token });
  const act = (s, a) => handle(room, { op: 'act', ...who(s), a }, now);
  assert.equal(g.used.length, BR.HOLES);
  const t = g.turn;
  assert.throws(() => act(1 - t, { t: 'pick', i: 0 }), /vez/);
  assert.throws(() => act(t, { t: 'stop' }), /Aperte|inválid/);
  assert.throws(() => act(t, { t: 'poke', i: 0 }), /inválid/);
  assert.throws(() => act(t, { t: 'pick', i: 99 }));
  const safe = [...Array(BR.HOLES).keys()].find(i => i !== g.trap);
  act(t, { t: 'pick', i: safe });
  assert.equal(g.turn, 1 - t, 'barril: uma espada por vez');
  assert.throws(() => act(1 - t, { t: 'pick', i: safe }));
  act(1 - t, { t: 'pick', i: g.trap });
  assert.equal(g.phase, 'boom'); assert.equal(g.lives[1 - t], 1);
  assert.equal(viewFor(room, who(t).pid, now).g.trap, g.last.i, 'mostra o furo depois do pulo');
  now = g.nextAt; tick(room, now);
  assert.equal(g.phase, 'play'); assert.ok(g.used.every(u => u < 0), 'barril não esvaziou'); assert.equal(g.turn, 1 - t, 'quem fez pular começa');
});

check('tubarão: até 3 dentes, parar, estrela de coragem e cutucada só pra quem cutucou', () => {
  let now = 92_000_000;
  const { room, pid, token } = createRoom({ code: 'TUBA', game: 'tubarao', name: 'Ana', offline: false, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res;
  handle(room, { op: 'settings', pid, token, settings: { size: 2, lives: 2, timer: 0 } }, now);
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g, who = s => (s === 0 ? { pid, token } : { pid: b.pid, token: b.token });
  const act = (s, a) => handle(room, { op: 'act', ...who(s), a }, now);
  const view = s => viewFor(room, who(s).pid, now).g;
  assert.equal(g.used.length, TB.TEETH);
  const t = g.turn, o = 1 - t, safe = () => [...Array(TB.TEETH).keys()].filter(i => i !== g.trap && g.used[i] < 0);
  assert.throws(() => act(t, { t: 'stop' }), /Aperte/);
  assert.throws(() => act(t, { t: 'poke', i: 0 }), /estrela/);
  // 3 dentes seguidos: ganha estrela e passa a vez sozinho
  const [a1, a2, a3] = safe();
  act(t, { t: 'pick', i: a1 }); act(t, { t: 'pick', i: a2 });
  assert.equal(g.stars[t], 1, 'estrela por apertar mais de um');
  act(t, { t: 'pick', i: a3 });
  assert.equal(g.stars[t], 2, 'cada dente a mais vale uma estrela');
  assert.equal(g.turn, o, 'passa depois do terceiro');
  // o outro aperta um e para
  act(o, { t: 'pick', i: safe()[0] });
  assert.throws(() => act(o, { t: 'poke', i: safe()[0] }), /começo/);
  act(o, { t: 'stop' });
  assert.equal(g.turn, t); assert.equal(g.stars[o], 0, 'um dente só não dá estrela');
  // cutucada: só quem cutucou sabe
  const target = g.trap;
  act(t, { t: 'poke', i: target });
  assert.equal(g.stars[t], 1, 'cutucada gasta estrela');
  assert.equal(view(t).know.trap, target);
  assert.equal(view(o).know.trap, -1, 'vazou a cutucada');
  assert.equal(JSON.stringify(view(o)).includes('"trap":' + target + ','), false);
  assert.throws(() => act(t, { t: 'poke', i: safe()[0] }), /começo|estrela/);
  // mordida
  act(t, { t: 'pick', i: target });
  assert.equal(g.phase, 'boom'); assert.equal(g.lives[t], 1);
  now = g.nextAt; tick(room, now);
  assert.equal(view(t).know.trap, -1, 'conhecimento zera na rodada nova');
  assert.ok(g.stars[t] <= TB.STAR_CAP);
});

// ---------- Pescaria ----------
const pescariaStep = (room, v, send) => {
  const g = v.g, me = v.me.seat, R = room.g;
  const sum = R.fishN.reduce((a, b) => a + b, 0) + R.gold.reduce((a, b) => a + b, 0) * (PE.GOLD_PTS - 1);
  assert.equal(R.pts.reduce((a, b) => a + b, 0), sum, 'pontos não batem com os peixes');
  assert.ok(R.fish.every(f => f.by >= -1 && f.by < room.seats.length));
  if (g.can.cast && v.now >= g.cd && Math.random() < 0.35) {
    const free = g.fish.map((f, i) => (f.by < 0 ? i : -1)).filter(i => i >= 0);
    if (free.length) send({ t: 'cast', f: free[Math.random() * free.length | 0], at: v.now - (Math.random() * 300 | 0) });
  }
};
const checkPescariaEnd = room => {
  const g = room.g, n = room.seats.length;
  assert.equal(room.status, 'ended', `pescaria não terminou: ${g.msg}`);
  assert.equal(g.phase, 'over'); assert.equal(g.hooks.length, 0);
  assert.deepEqual([...g.ranking].sort(), [...Array(n).keys()]);
  for (let k = 1; k < n; k++) assert.ok(g.pts[g.ranking[k - 1]] >= g.pts[g.ranking[k]], 'ranking fora de ordem');
  if (!g.draw) assert.equal(g.winner, g.ranking[0]);
};

check('pescaria: partidas com bots (3 níveis), com pessoas online e com quem some terminam com placar certo', () => {
  for (const lv of ['f', 'm', 'd']) {
    const r = simGeneric('pescaria', { bots: 3, settings: { lv, time: 60 }, onStep: pescariaStep });
    checkPescariaEnd(r);
    assert.ok(r.g.fishN.slice(1).every(x => x >= 8), `bot ${lv} quase não pescou: ${r.g.fishN}`);
  }
  checkPescariaEnd(simGeneric('pescaria', { humans: 3, bots: 3, offline: false, settings: { size: 6, time: 90 }, onStep: pescariaStep }));
  // só a primeira pessoa pesca; a outra fica parada olhando
  const r = simGeneric('pescaria', { humans: 2, bots: 0, offline: false, settings: { size: 2, time: 60 }, onStep: (room, v, send) => { if (v.me.seat === 0) pescariaStep(room, v, send); } });
  checkPescariaEnd(r);
});

check('pescaria: boca aberta fisga, fechada escapa, um anzol por vez, peixe disputado e atraso de rede', () => {
  let now = 93_000_000;
  const { room, pid, token } = createRoom({ code: 'PESC', game: 'pescaria', name: 'Ana', offline: false, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res;
  handle(room, { op: 'settings', pid, token, settings: { size: 2, time: 60 } }, now);
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g, who = s => (s === 0 ? { pid, token } : { pid: b.pid, token: b.token });
  const act = (s, a) => handle(room, { op: 'act', ...who(s), a }, now);
  const view = s => viewFor(room, who(s).pid, now).g;
  const sync = () => { for (const s of [0, 1]) handle(room, { op: 'sync', ...who(s), touch: true }, now); };
  assert.equal(g.fish.length, PE.SLOTS);
  assert.throws(() => act(0, { t: 'cast', f: 0, at: now }), /apito/);
  now = g.t0; sync(); tick(room, now);
  assert.equal(g.phase, 'play');
  // acha um instante em que a boca do peixe f vai estar bem aberta (ou fechada) quando o anzol chegar
  const when = (f, open) => { let t = now + 10; while (open ? PE.mouthAt(g.fish[f], g.t0, t + PE.DROP) < 0.9 : PE.mouthAt(g.fish[f], g.t0, t + PE.DROP) > 0) t += 5; return t; };
  now = when(0, true); sync(); tick(room, now);
  const kind = g.fish[0].kind, gen = g.fish[0].gen;
  act(0, { t: 'cast', f: 0, at: now });
  act(1, { t: 'cast', f: 0, at: now }); // os dois no mesmo peixe: quem lançou primeiro leva
  assert.throws(() => act(0, { t: 'cast', f: 1, at: now }), /água/);
  assert.throws(() => act(0, { t: 'cast', f: 99, at: now }), /inválida/);
  assert.equal(view(1).hooks.length, 2, 'anzóis aparecem pra todo mundo');
  assert.equal(view(0).can.cast, false);
  now += PE.DROP; sync(); tick(room, now);
  assert.equal(g.fish[0].by, 0, 'boca aberta não fisgou');
  assert.equal(g.pts[0], kind === 'g' ? PE.GOLD_PTS : 1); assert.equal(g.pts[1], 0);
  assert.equal(g.hooks.length, 0);
  assert.throws(() => act(0, { t: 'cast', f: 2, at: now }), /Espera/);
  // boca fechada: escapa
  now += 1300; sync(); tick(room, now);
  const f1 = g.fish.findIndex((f, i) => i > 0 && f.by < 0);
  now = when(f1, false); sync(); tick(room, now);
  act(0, { t: 'cast', f: f1, at: now });
  now += PE.DROP; sync(); tick(room, now);
  assert.equal(g.fish[f1].by, -1, 'boca fechada fisgou'); assert.equal(g.casts[0], 2);
  assert.ok(g.cd[0] > now + 1000, 'errou e não esperou a linha voltar');
  // toque muito atrasado vale no máximo 700 ms antes (e não fura a espera da linha)
  now += 1300; sync(); tick(room, now);
  assert.throws(() => act(0, { t: 'cast', f: g.fish.findIndex((f, i) => i > 0 && f.by < 0), at: now - 5000 }), /Espera/);
  now += 800; sync(); tick(room, now);
  const f2 = g.fish.findIndex((f, i) => i > 0 && f.by < 0);
  act(0, { t: 'cast', f: f2, at: now - 5000 });
  // o anzol 'chegou' no passado: já se resolve na hora, contado a partir de 700 ms atrás
  assert.equal(g.casts[0], 3); assert.equal(g.hooks.length, 0);
  const last = g.fx.filter(e => e.k === 'catch' || e.k === 'miss').pop();
  assert.equal(last.f, f2); assert.equal(last.s, 0);
  assert.ok(g.cd[0] <= now - PE.LAG + PE.DROP + 1100);
  // peixe pescado volta pro lago
  now = Math.max(now + 400, g.fish[0].back); sync(); tick(room, now);
  assert.equal(g.fish[0].by, -1); assert.equal(g.fish[0].gen, gen + 1);
  // buzina: acaba e quem pescou mais ganha
  now = g.endAt; sync(); tick(room, now);
  if (room.status !== 'ended') { now += 500; tick(room, now); }
  checkPescariaEnd(room);
  assert.equal(g.winner, 0); assert.throws(() => act(1, { t: 'cast', f: 3, at: now }));
});

check('pescaria: ninguém pescou é empate; desempate por dourados', () => {
  let now = 94_000_000;
  const { room, pid, token } = createRoom({ code: 'PESD', game: 'pescaria', name: 'Ana', offline: false, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res;
  handle(room, { op: 'settings', pid, token, settings: { size: 2, time: 60 } }, now);
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g;
  while (room.status === 'playing') { now += 1000; for (const p of [{ pid, token }, b]) handle(room, { op: 'sync', pid: p.pid, token: p.token, touch: true }, now); tick(room, now); }
  assert.equal(g.draw, true); assert.equal(g.winner, null);
  // mesmo placar: quem tem mais dourado fica na frente
  g.pts = [3, 3]; g.gold = [0, 1]; g.casts = [3, 1];
  assert.deepEqual([...Array(2).keys()].sort((a, c) => g.pts[c] - g.pts[a] || g.gold[c] - g.gold[a]), [1, 0]);
});

// ---------- Dou-lhe Três! (leilão) ----------
const leilaoStep = (room, v, send) => {
  const g = v.g, me = v.me.seat, R = room.g;
  // o que cada um vê: só a fresta e o que espiou (até abrir)
  if (R.cur && (R.phase === 'show' || R.phase === 'bid')) {
    const kn = new Set([R.cur.pub, ...(me >= 0 ? R.cur.known[me] : [])]);
    assert.equal(g.items.filter(Boolean).length, kn.size, 'vazou coisa escondida');
  }
  assert.ok(R.price === 0 || R.price >= R.base);
  if (me < 0) return;
  if (g.can.lupa && Math.random() < 0.02) send({ t: 'lupa' });
  if (g.can.bid && Math.random() < 0.08) {
    const from = g.leader < 0 ? g.base : g.price, d = [10, 50, 100, 200, 30][Math.random() * 5 | 0];
    const to = g.leader < 0 ? g.base + (d === 10 ? 0 : d) : from + d;
    if (to <= g.cash[me]) send({ t: 'bid', to });
  }
};
const checkLeilaoEnd = room => {
  const g = room.g, n = room.seats.length;
  assert.equal(room.status, 'ended', `leilão não terminou: ${g.msg}`);
  assert.equal(g.phase, 'over');
  assert.equal(g.history.length, g.lots);
  assert.deepEqual([...g.ranking].sort(), [...Array(n).keys()]);
  for (let k = 1; k < n; k++) assert.ok(g.cash[g.ranking[k - 1]] >= g.cash[g.ranking[k]], 'ranking fora de ordem');
  if (!g.draw) assert.equal(g.winner, g.ranking[0]);
  // dinheiro conservado: cada lote vendido muda o caixa de quem arrematou em (valor - preço)
  const delta = g.history.reduce((t, h) => t + (h.by >= 0 ? h.value - h.price : 0), 0);
  assert.equal(g.cash.reduce((a, b) => a + b, 0), n * LE.START_CASH + delta, 'dinheiro sumiu ou apareceu');
  assert.equal(g.profit.reduce((a, b) => a + b, 0), delta);
  for (let s = 0; s < n; s++) assert.equal(g.won[s], g.history.filter(h => h.by === s).length);
  assert.ok(g.lupas.every(x => x >= 0 && x <= LE.LUPAS));
};

check('leilão: partidas com bots (3 níveis, 6/8/10 lotes), com pessoas online e com quem fica parado', () => {
  for (const [lv, lots] of [['f', 6], ['m', 8], ['d', 10]]) {
    const r = simGeneric('leilao', { bots: 3, settings: { lv, lots }, onStep: leilaoStep });
    checkLeilaoEnd(r);
    assert.ok(r.g.history.filter(h => h.by >= 0).length >= lots / 2, `quase nada foi vendido (${lv})`);
    // só os bots dando lance: eles compram a maior parte dos lotes
    const q = simGeneric('leilao', { bots: 3, settings: { lv, lots }, onStep: () => {} });
    checkLeilaoEnd(q);
    assert.ok(q.g.history.filter(h => h.by > 0).length >= lots * 0.7, `bots ${lv} quase não compraram`);
  }
  checkLeilaoEnd(simGeneric('leilao', { humans: 3, bots: 3, offline: false, settings: { size: 6 }, onStep: leilaoStep }));
  // duas pessoas e ninguém dá lance: tudo encalha e dá empate
  const r = simGeneric('leilao', { humans: 2, bots: 0, offline: false, settings: { size: 2, lots: 6 }, onStep: () => {} });
  checkLeilaoEnd(r);
  assert.ok(r.g.history.every(h => h.by < 0)); assert.equal(r.g.draw, true);
});

check('leilão: lances, martelo, lupa, segredo de cada um, abertura e conta', () => {
  let now = 95_000_000;
  const { room, pid, token } = createRoom({ code: 'LEIL', game: 'leilao', name: 'Ana', offline: false, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res;
  const c = handle(room, { op: 'join', name: 'Caio' }, now).res;
  handle(room, { op: 'settings', pid, token, settings: { size: 3, lots: 6 } }, now);
  handle(room, { op: 'start', pid, token }, now);
  const g = room.g, ppl = [{ pid, token }, b, c];
  const act = (s, a) => handle(room, { op: 'act', ...ppl[s], a }, now);
  const view = s => viewFor(room, ppl[s].pid, now).g;
  const sync = () => { for (const p of ppl) handle(room, { op: 'sync', pid: p.pid, token: p.token, touch: true }, now); };
  const go = ms => { now += ms; sync(); tick(room, now); };
  assert.equal(g.phase, 'show'); assert.equal(g.lot, 0);
  assert.deepEqual(g.cash, [1000, 1000, 1000]);
  const cur = g.cur, n = cur.items.length;
  assert.ok(n >= LE.BOXES[cur.box].n[0] && n <= LE.BOXES[cur.box].n[1]);
  // cada um vê a fresta e mais uma coisa só dele
  for (let s = 0; s < 3; s++) {
    const v = view(s);
    const kn = new Set([cur.pub, ...cur.known[s]]);
    assert.equal(cur.known[s].length, 1); assert.notEqual(cur.known[s][0], cur.pub);
    v.items.forEach((it, i) => assert.equal(!!it, kn.has(i)));
    assert.equal(v.items[cur.pub].how, 'pub'); assert.equal(v.items[cur.known[s][0]].how, 'me');
  }
  assert.equal(view(0).box.n, n, 'todo mundo sabe quantas coisas tem');
  // quem só assiste vê só a fresta
  const spec = handle(room, { op: 'join', name: 'Zé' }, now).res;
  assert.equal(viewFor(room, spec.pid, now).g.items.filter(Boolean).length, 1);
  assert.throws(() => act(0, { t: 'bid', to: g.base }), /abrir/);
  // lupa: mais uma coisa, só pra quem espiou; uma por lote
  act(1, { t: 'lupa' });
  assert.equal(cur.known[1].length, 2); assert.equal(g.lupas[1], LE.LUPAS - 1);
  assert.deepEqual(view(0).peekers, [1]);
  assert.equal(view(1).items.filter(Boolean).length, new Set([cur.pub, ...cur.known[1]]).size);
  assert.equal(view(0).items.filter(Boolean).length, new Set([cur.pub, ...cur.known[0]]).size, 'a lupa da Bia vazou pra Ana');
  assert.throws(() => act(1, { t: 'lupa' }), /já espiou/);
  go(LE.SHOW);
  assert.equal(g.phase, 'bid');
  const base = g.base;
  assert.ok(base >= 20 && base % 10 === 0);
  assert.throws(() => act(0, { t: 'bid', to: base - 10 }), /mínimo/);
  assert.throws(() => act(0, { t: 'bid', to: base + 5 }), /10 em 10/);
  assert.throws(() => act(0, { t: 'bid', to: base + LE.MAX_JUMP + 10 }), /grande/);
  act(0, { t: 'bid', to: base });
  assert.equal(g.price, base); assert.equal(g.leader, 0);
  assert.throws(() => act(0, { t: 'bid', to: base + 10 }), /já é seu/);
  assert.throws(() => act(1, { t: 'bid', to: base }), /cobriu/);
  assert.throws(() => act(1, { t: 'bid', to: 1010 }), /grande|dinheiro/);
  // dou-lhe uma, dou-lhe duas… e um lance novo reinicia o martelo
  go(LE.STAGES[0]); assert.equal(g.stage, 1);
  go(LE.STAGES[1] - LE.STAGES[0]); assert.equal(g.stage, 2);
  act(2, { t: 'bid', to: base + 100 });
  assert.equal(g.stage, 0); assert.equal(g.leader, 2);
  assert.equal(view(1).can.bid, true); assert.equal(view(2).can.bid, false);
  go(LE.STAGES[2] - 10); assert.equal(g.phase, 'bid');
  go(10);
  // vendido: paga na hora, o valor só entra depois de abrir
  assert.equal(g.phase, 'open'); assert.equal(g.sold.by, 2); assert.equal(g.sold.price, base + 100);
  assert.equal(g.cash[2], 1000 - base - 100);
  const value = cur.items.reduce((t, it) => t + it.v, 0);
  assert.equal(view(0).items.filter(Boolean).length, n, 'abriu e não mostrou tudo');
  assert.throws(() => act(0, { t: 'bid', to: base + 200 }), /vendido/);
  assert.throws(() => act(0, { t: 'lupa' }), /espiar/);
  go(g.settleAt - now - 1); assert.equal(g.cash[2], 1000 - base - 100);
  go(1);
  assert.equal(g.cash[2], 1000 - base - 100 + value); assert.equal(g.won[2], 1); assert.equal(g.profit[2], value - base - 100);
  assert.ok(g.fx.some(e => e.k === 'result' && e.s === 2 && e.diff === value - base - 100));
  go(g.revealEnd - now);
  assert.equal(g.lot, 1); assert.equal(g.phase, 'show');
  assert.equal(g.history[0].by, 2); assert.equal(g.history[0].value, value);
  // lupa vale de novo no lote novo, mas acaba depois de 2 no jogo
  act(1, { t: 'lupa' });
  assert.equal(g.lupas[1], 0);
  go(LE.SHOW);
  assert.throws(() => act(1, { t: 'lupa' }), /lupas|já espiou/);
  // ninguém dá lance: encalha e ninguém paga nada
  const cash = [...g.cash];
  go(LE.OPEN_WAIT);
  assert.equal(g.phase, 'open'); assert.equal(g.sold, null);
  go(g.revealEnd - now);
  assert.deepEqual(g.cash, cash); assert.equal(g.history[1].by, -1);
  // não dá pra dar lance maior que o caixa
  go(LE.SHOW);
  const keep = g.cash[0];
  g.cash[0] = g.base + 20;
  assert.throws(() => act(0, { t: 'bid', to: g.base + 30 }), /dinheiro/);
  assert.equal(view(0).can.bid, true);
  g.cash[0] = g.base - 10;
  assert.equal(view(0).can.bid, false, 'sem dinheiro nem pro lance mínimo');
  g.cash[0] = keep;
  act(0, { t: 'bid', to: g.base + 20 });
  // até o fim: tudo encalha, quem tem mais dinheiro ganha
  while (room.status === 'playing') go(500);
  checkLeilaoEnd(room);
  assert.throws(() => act(1, { t: 'bid', to: 100 }));
});

check('leilão: empate no dinheiro e configurações', () => {
  assert.deepEqual(LE.normSettings({}), { size: 4, lots: 8, lv: 'm' });
  assert.deepEqual(LE.normSettings({ size: 9, lots: 7, lv: 'x' }), { size: 6, lots: 8, lv: 'm' });
  assert.deepEqual(LE.normSettings({ size: '2', lots: '10', lv: 'd' }), { size: 2, lots: 10, lv: 'd' });
  for (const k of Object.keys(LE.BOXES)) {
    assert.ok(LE.itemMean(k) > 50, k);
    for (let r = 0; r < 30; r++) {
      const room = { seats: [{ bot: true, ch: 'ze', name: 'Z' }, { bot: true, ch: 'bia', name: 'B' }], players: {}, settings: { lots: 6 } };
      LE.start(room, 1000);
      const it = room.g.cur.items;
      assert.equal(new Set(it.map(x => x.name)).size, it.length, 'coisa repetida no lote');
      assert.ok(it.every(x => Number.isFinite(x.v) && x.icon && LE.TIERS[x.tier]));
    }
  }
  let now = 96_000_000;
  const { room, pid, token } = createRoom({ code: 'LEIE', game: 'leilao', name: 'Ana', offline: false, now });
  const b = handle(room, { op: 'join', name: 'Bia' }, now).res;
  handle(room, { op: 'settings', pid, token, settings: { size: 2, lots: 6 } }, now);
  handle(room, { op: 'start', pid, token }, now);
  while (room.status === 'playing') { now += 700; for (const p of [{ pid, token }, b]) handle(room, { op: 'sync', pid: p.pid, token: p.token, touch: true }, now); tick(room, now); }
  assert.equal(room.g.draw, true); assert.equal(room.g.winner, null);
});

if (fails) { console.log(`\n${fails} falha(s)`); process.exit(1); }

console.log('\ntudo certo');
