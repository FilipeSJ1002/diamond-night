// Dou-lhe Três! — leilão de lotes misteriosos (mala perdida, baú da vovó, contêiner do porto…).
// Cada lote esconde de 3 a 7 coisas: tralha, coisa boa, raridade e até mico (que custa dinheiro).
// Todo mundo vê uma coisa pela fresta; cada um espia, sozinho, mais uma — e cada pessoa pode ter
// espiado uma diferente. Cada um tem 2 lupas no jogo pra espiar mais uma. O lance é ao vivo: cada
// lance reinicia o "dou-lhe uma, dou-lhe duas, dou-lhe três… vendido!". Quem arremata paga o lance
// e fica com o que tiver dentro (o valor entra quando o lote é aberto). No fim, mais dinheiro ganha.
// Quem decide tudo é o anfitrião: o relógio dele manda no martelo; ninguém vê o que o outro espiou.
import { isBot, seatName, fail } from './util.js';
import { say as castSay } from './cast.js';

const rnd = n => { const a = new Uint32Array(1); globalThis.crypto.getRandomValues(a); return a[0] % n; };
const rf = (a, b) => a + (rnd(1e6) / 1e6) * (b - a);
const gauss = () => { let u = 0; for (let k = 0; k < 6; k++) u += rnd(1e6) / 1e6; return (u - 3) / Math.sqrt(0.5); };
const clampInt = (v, a, b, d) => (Number.isFinite(+v) ? Math.max(a, Math.min(b, Math.round(+v))) : d);
const r10 = x => Math.round(x / 10) * 10;
const brl = v => `${v < 0 ? '−' : ''}R$ ${Math.abs(v).toLocaleString('pt-BR')}`;

export const START_CASH = 1000;
export const SHOW = 4000;                  // o lote fica na vitrine antes de abrir os lances
export const OPEN_WAIT = 7000;             // ninguém deu lance nesse tempo: lote encalhado
export const STAGES = [1700, 3200, 4700];  // dou-lhe uma, dou-lhe duas, dou-lhe três (vendido), desde o último lance
export const REVEAL_BASE = 1500, REVEAL_ITEM = 800, REVEAL_END = 2200;
export const INCS = [10, 50, 100, 200];
export const MAX_JUMP = 500;               // ninguém sobe mais que isso de uma vez
export const LUPAS = 2;

// ---------- o que pode ter dentro ----------
// [nome, ícone, valor] — o valor de cada coisa varia um pouco de lote pra lote
export const TIERS = {
  lixo: [['Meia furada', '🧦', 2], ['Jornal velho', '📰', 3], ['Fita de vídeo', '📼', 8], ['Ursinho caolho', '🧸', 6], ['Guarda-chuva quebrado', '☂️', 5],
    ['Sapato sem par', '👞', 6], ['Lanterna sem pilha', '🔦', 10], ['Frigideira amassada', '🍳', 18], ['Bexiga murcha', '🎈', 1], ['Telefone de disco', '☎️', 25],
    ['Disquete', '💾', 4], ['Lâmpada queimada', '💡', 2]],
  meio: [['Rádio de pilha', '📻', 70], ['Violão', '🎸', 180], ['Bicicleta', '🚲', 160], ['Relógio de parede', '🕰️', 110], ['Fliperama de mesa', '🕹️', 210],
    ['Câmera antiga', '📷', 150], ['Skate', '🛹', 75], ['Patinete', '🛴', 90], ['Bateria de brinquedo', '🥁', 65], ['TV de tubo', '📺', 95], ['Sofá rasgado', '🛋️', 60], ['Panela de barro', '🍲', 50]],
  bom: [['Saxofone', '🎷', 520], ['Violino', '🎻', 450], ['Trompete', '🎺', 380], ['Coleção de discos', '📀', 360], ['Notebook', '💻', 600], ['Lambreta', '🛵', 700],
    ['Quadro a óleo', '🖼️', 420], ['Relógio de ouro', '⌚', 330], ['Teclado', '🎹', 340], ['Telescópio', '🔭', 400], ['Moto velha', '🏍️', 650]],
  raro: [['Diamante', '💎', 2000], ['Anel de ouro', '💍', 1100], ['Saco de dinheiro', '💰', 1600], ['Bilhete premiado', '🎫', 2400], ['Estátua antiga', '🗿', 1400],
    ['Troféu de ouro', '🏆', 1300], ['Coroa cravejada', '👑', 1800], ['Medalha de ouro', '🥇', 1000]],
  mico: [['Família de ratos', '🐀', -120], ['Formigueiro', '🐜', -150], ['Aranha cabeluda', '🕷️', -80], ['Conta atrasada', '💸', -200], ['Surpresa fedida', '💩', -60],
    ['Taxa de descarte', '🗑️', -100], ['Cobra no fundo', '🐍', -130]],
};
const TIER_KEYS = Object.keys(TIERS);
const MEAN = Object.fromEntries(TIER_KEYS.map(t => [t, TIERS[t].reduce((s, x) => s + x[2], 0) / TIERS[t].length]));

// os lotes: quantas coisas e a chance de cada tipo
export const BOXES = {
  mala: { name: 'Mala perdida do aeroporto', n: [4, 5], w: { lixo: 5, meio: 3.2, bom: 1.1, raro: 0.22, mico: 0.7 } },
  bau: { name: 'Baú da vovó', n: [4, 6], w: { lixo: 4, meio: 3, bom: 1.8, raro: 0.35, mico: 0.9 } },
  container: { name: 'Contêiner do porto', n: [6, 7], w: { lixo: 5, meio: 3, bom: 1.3, raro: 0.25, mico: 1.2 } },
  cofre: { name: 'Cofre enferrujado', n: [3, 4], w: { lixo: 2, meio: 1, bom: 2, raro: 0.9, mico: 1.4 } },
  garagem: { name: 'Garagem trancada', n: [5, 6], w: { lixo: 4, meio: 3.5, bom: 1.2, raro: 0.2, mico: 1.1 } },
  caixa: { name: 'Caixa de achados e perdidos', n: [4, 5], w: { lixo: 6, meio: 2.5, bom: 0.8, raro: 0.25, mico: 0.6 } },
};
// valor esperado de uma coisa qualquer desse lote (é o que os bots e o preço inicial usam)
export function itemMean(box) {
  const w = BOXES[box].w; let s = 0, t = 0;
  for (const k of TIER_KEYS) { s += w[k] * MEAN[k]; t += w[k]; }
  return s / t;
}
const lotMean = box => itemMean(box) * (BOXES[box].n[0] + BOXES[box].n[1]) / 2;

function pickTier(box) {
  const w = BOXES[box].w; let tot = 0;
  for (const k of TIER_KEYS) tot += w[k];
  let x = rf(0, tot);
  for (const k of TIER_KEYS) { x -= w[k]; if (x <= 0) return k; }
  return 'lixo';
}
function makeItems(box) {
  const [a, b] = BOXES[box].n, n = a + rnd(b - a + 1), used = new Set(), out = [];
  while (out.length < n) {
    const tier = pickTier(box), list = TIERS[tier], [name, icon, v] = list[rnd(list.length)];
    if (used.has(name)) continue;
    used.add(name);
    const val = Math.abs(v) < 20 ? v : Math.round(v * rf(0.8, 1.2) / 5) * 5;
    out.push({ name, icon, v: val, tier });
  }
  return out;
}

export const info = { id: 'leilao', title: 'Dou-lhe Três!', minPlayers: 2, fullTable: true };
export const defaults = { size: 4, lots: 8, lv: 'm', timer: 0 };
export const seatCount = s => clampInt(s.size, 2, 6, 4);
export const normSettings = s => ({ size: clampInt(s.size, 2, 6, 4), lots: [6, 8, 10].includes(+s.lots) ? +s.lots : 8, lv: ['f', 'm', 'd'].includes(s.lv) ? s.lv : 'm' });
export const botNames = [['Dona Neide', 1, 'neide'], ['Zé Blefe', 1, 'ze'], ['Seu Ademar', 1, 'ademar'], ['Tia Ruth', 1, 'ruth'], ['Doutor Lima', 1, 'lima'], ['Bia Fichinha', 1, 'bia']];

// ---------- efeitos e falas ----------
function fx(room, ev, delay = 0) { const g = room.g; g.fx.push({ id: ++g.fxId, at: g.now + delay, ...ev }); if (g.fx.length > 30) g.fx.splice(0, g.fx.length - 30); }
function talk(room, seat, kind, mood, delay = 0, chance = 1) {
  const s = room.seats[seat];
  if (!s || !s.bot || Math.random() > chance) return;
  fx(room, { k: 'say', s: seat, t: castSay(s.ch, kind), mood }, delay);
}

// ---------- partida ----------
export function start(room, now) {
  const n = room.seats.length, S = normSettings(room.settings);
  room.g = {
    now, phase: 'show', lot: -1, lots: S.lots, deck: [],
    cash: Array(n).fill(START_CASH), won: Array(n).fill(0), profit: Array(n).fill(0), lupas: Array(n).fill(LUPAS),
    cur: null, base: 0, price: 0, leader: -1, lastAt: 0, stage: 0, bids: 0, showEnd: 0, bidAt: 0, revealAt: 0, settleAt: 0, revealEnd: 0, settled: false, sold: null,
    history: [], botAt: Array(n).fill(Infinity), botMax: Array(n).fill(0), botSnipe: Array(n).fill(false),
    winner: null, ranking: null, draw: false, msg: '', fx: [], fxId: 0, nextAt: 0,
  };
  nextLot(room, now);
}

function nextLot(room, now) {
  const g = room.g, n = room.seats.length;
  g.lot++;
  if (g.lot >= g.lots) return finish(room);
  // sorteia o tipo sem repetir o anterior; o último é sempre um contêiner (o maior)
  const last = g.cur?.box;
  let box;
  if (g.lot === g.lots - 1) box = 'container';
  else { const keys = Object.keys(BOXES).filter(k => k !== last && k !== 'container' || (k === 'container' && last !== 'container' && rnd(3) === 0)); box = keys[rnd(keys.length)]; }
  const items = makeItems(box);
  const pub = rnd(items.length);
  const known = [];
  for (let s = 0; s < n; s++) { const others = items.map((_, i) => i).filter(i => i !== pub); known.push([others[rnd(others.length)]]); }
  g.cur = { box, items, pub, known, peekers: [] };
  g.base = Math.max(20, r10(lotMean(box) * 0.12));
  g.price = 0; g.leader = -1; g.lastAt = 0; g.stage = 0; g.bids = 0; g.sold = null;
  g.phase = 'show'; g.showEnd = now + SHOW; g.bidAt = 0; g.revealAt = 0; g.settleAt = 0; g.revealEnd = 0; g.settled = false;
  g.msg = `Lote ${g.lot + 1} de ${g.lots}: ${BOXES[box].name}`;
  fx(room, { k: 'lot', n: g.lot, box, last: g.lot === g.lots - 1 });
  // bots: avaliam e talvez espiem com a lupa durante a vitrine
  for (let s = 0; s < n; s++) {
    g.botMax[s] = isBot(room, s) ? estimate(room, s) : 0;
    g.botAt[s] = isBot(room, s) && g.lupas[s] > 0 ? now + rf(900, SHOW - 600) : Infinity;
  }
  g.nextAt = now + 50;
}

// a abertura: uma coisa por vez; o resultado entra logo depois da última
function openLot(room, now) {
  const g = room.g, n = g.cur.items.length;
  g.phase = 'open'; g.revealAt = now;
  g.settleAt = now + REVEAL_BASE + REVEAL_ITEM * n + 300;
  g.revealEnd = g.settleAt + REVEAL_END;
  g.botAt.fill(Infinity);
}

// lance aceito
function bid(room, seat, to, now) {
  const g = room.g;
  g.price = to; g.leader = seat; g.lastAt = now; g.stage = 0; g.bids++;
  g.msg = `${seatName(room, seat)}: ${brl(to)}`;
  fx(room, { k: 'bid', s: seat, to });
  planBots(room, now);
}

function sell(room, now) {
  const g = room.g, by = g.leader, c = g.cur;
  const value = c.items.reduce((t, it) => t + it.v, 0);
  g.cash[by] -= g.price;
  g.sold = { by, price: g.price, value };
  openLot(room, now);
  g.msg = `Vendido pra ${seatName(room, by)} por ${brl(g.price)}!`;
  fx(room, { k: 'sold', s: by, price: g.price });
  talk(room, by, 'sold', 'brag', 400, 0.6);
}
function noSale(room, now) {
  const g = room.g;
  g.sold = null;
  openLot(room, now);
  g.msg = 'Ninguém quis! Vamos ver o que tinha…';
  fx(room, { k: 'nosale' });
}
// depois de abrir: o valor entra pra quem arrematou
function settle(room) {
  const g = room.g, c = g.cur, S = g.sold;
  const value = c.items.reduce((t, it) => t + it.v, 0);
  g.settled = true;
  if (!S) fx(room, { k: 'result', s: -1, value, price: 0, diff: 0 });
  else {
    g.cash[S.by] += value; g.profit[S.by] += value - S.price; g.won[S.by]++;
    const diff = value - S.price;
    fx(room, { k: 'result', s: S.by, value, price: S.price, diff });
    g.msg = diff >= 0 ? `${seatName(room, S.by)} lucrou ${brl(diff)}!` : `${seatName(room, S.by)} perdeu ${brl(-diff)}…`;
    if (diff >= 400) talk(room, S.by, 'treasure', 'brag', 300, 0.8);
    else if (diff <= -150) talk(room, S.by, 'junk', 'sad', 300, 0.8);
  }
  g.history.push({ lot: g.lot, box: c.box, by: S ? S.by : -1, price: S ? S.price : 0, value, best: c.items.reduce((m, it) => (it.v > m.v ? it : m), c.items[0]) });
}

function finish(room) {
  const g = room.g, n = room.seats.length;
  const order = [...Array(n).keys()].sort((a, b) => g.cash[b] - g.cash[a] || g.profit[b] - g.profit[a] || a - b);
  g.phase = 'over'; g.ranking = order; g.nextAt = 0; g.botAt.fill(Infinity);
  if (n > 1 && g.cash[order[0]] === g.cash[order[1]]) {
    g.draw = true; g.winner = null;
    g.msg = `Empate com ${brl(g.cash[order[0]])}!`;
    fx(room, { k: 'stamp', t: 'EMPATE!' });
  } else {
    g.winner = order[0];
    g.msg = `${seatName(room, order[0])} saiu com ${brl(g.cash[order[0]])}!`;
    fx(room, { k: 'stamp', t: 'Fim do leilão!' });
    talk(room, order[0], 'win', 'brag', 900);
  }
  room.status = 'ended';
}

// ---------- bots ----------
const BOT = {
  f: { noise: 0.38, margin: [0.72, 1.08], react: [800, 2000], lupa: 0.3, snipe: 0.15 },
  m: { noise: 0.2, margin: [0.78, 0.96], react: [600, 1600], lupa: 0.45, snipe: 0.25 },
  d: { noise: 0.08, margin: [0.84, 0.94], react: [500, 1400], lupa: 0.6, snipe: 0.3 },
};
const botLv = room => BOT[room.settings.lv] || BOT.m;
// quanto o bot acha que o lote vale e até onde vai
function estimate(room, s) {
  const g = room.g, c = g.cur, P = botLv(room);
  const kn = new Set([c.pub, ...c.known[s]]);
  let known = 0;
  for (const i of kn) known += c.items[i].v;
  const unknown = (c.items.length - kn.size) * itemMean(c.box) * Math.max(0.2, 1 + gauss() * P.noise);
  const est = known + unknown;
  // guarda dinheiro pros próximos lotes (no último vale tudo)
  const last = g.lot === g.lots - 1;
  const cap = last ? g.cash[s] : Math.floor(g.cash[s] * Math.min(0.9, 0.55 + 0.45 * g.lot / Math.max(1, g.lots - 1)));
  return Math.max(0, Math.min(cap, r10(est * rf(P.margin[0], P.margin[1]))));
}
// depois de cada lance, cada bot decide se e quando cobre
function planBots(room, now) {
  const g = room.g, P = botLv(room);
  room.seats.forEach((_, s) => {
    if (!isBot(room, s) || s === g.leader) { if (isBot(room, s)) g.botAt[s] = Infinity; return; }
    const min = g.leader < 0 ? g.base : g.price + 10;
    if (min > g.botMax[s] || min > g.cash[s]) {
      if (g.botAt[s] !== Infinity && g.leader >= 0 && rnd(4) === 0) talk(room, s, 'pass', 'normal', rf(300, 900), 1);
      g.botAt[s] = Infinity; return;
    }
    g.botSnipe[s] = Math.random() < P.snipe;
    // quem gosta de emoção espera o "dou-lhe duas"
    g.botAt[s] = g.botSnipe[s] && g.leader >= 0 ? now + rf(STAGES[1] - 100, STAGES[2] - 350) : now + rf(P.react[0], P.react[1]);
  });
}
function botStep(room, s, now) {
  const g = room.g;
  g.botAt[s] = Infinity;
  if (g.phase === 'show') { // espiar com a lupa
    if (g.lupas[s] > 0 && !g.cur.peekers.includes(s) && Math.random() < botLv(room).lupa * (g.cur.items.length >= 5 || g.cur.box === 'cofre' ? 1.3 : 0.8)) {
      lupa(room, s); g.botMax[s] = estimate(room, s);
    }
    return;
  }
  if (g.phase !== 'bid' || g.leader === s) return;
  const min = g.leader < 0 ? g.base : g.price + 10;
  const max = Math.min(g.botMax[s], g.cash[s]);
  if (min > max) return;
  // longe do limite, pula alto (pra não ficar de dez em dez); perto, vai no mínimo
  const gap = max - min;
  let to = min;
  if (gap > 250) to += r10(gap * rf(0.12, 0.4));
  else if (gap > 80) to += [0, 40, 90][rnd(3)];
  to = Math.min(r10(to), max - (max % 10), (g.leader < 0 ? g.base : g.price) + MAX_JUMP);
  if (to < min) return;
  bid(room, s, to, now);
  talk(room, s, 'bid', 'normal', 150, 0.16);
}

function lupa(room, seat) {
  const g = room.g, c = g.cur;
  const kn = new Set([c.pub, ...c.known[seat]]);
  const hidden = c.items.map((_, i) => i).filter(i => !kn.has(i));
  if (!hidden.length) return false;
  c.known[seat].push(hidden[rnd(hidden.length)]);
  g.lupas[seat]--; c.peekers.push(seat);
  fx(room, { k: 'lupa', s: seat });
  return true;
}

// ---------- relógio ----------
export function tick(room, now) {
  const g = room.g;
  if (!g || g.phase === 'over') return false;
  g.now = now;
  let ch = false;
  const bots = () => room.seats.forEach((_, s) => { if (isBot(room, s) && now >= g.botAt[s] && (g.phase === 'show' || g.phase === 'bid')) { botStep(room, s, now); ch = true; } });
  if (g.phase === 'show') {
    bots();
    if (now >= g.showEnd) {
      g.phase = 'bid'; g.bidAt = now; g.msg = `Lance inicial: ${brl(g.base)}`;
      fx(room, { k: 'open', base: g.base });
      planBots(room, now); ch = true;
    }
  }
  if (g.phase === 'bid') {
    bots();
    if (g.leader < 0) { if (now >= g.bidAt + OPEN_WAIT) { noSale(room, now); ch = true; } }
    else {
      while (g.phase === 'bid' && g.stage < 3 && now - g.lastAt >= STAGES[g.stage]) {
        g.stage++; ch = true;
        if (g.stage < 3) fx(room, { k: 'going', n: g.stage });
        else sell(room, now);
      }
    }
  }
  if (g.phase === 'open' && !g.settled && now >= g.settleAt) { settle(room); ch = true; }
  if (g.phase === 'open' && now >= g.revealEnd) { nextLot(room, now); ch = true; }
  schedule(room, now);
  return ch;
}
function schedule(room, now) {
  const g = room.g;
  if (g.phase === 'over') { g.nextAt = 0; return; }
  const ts = [];
  if (g.phase === 'show') ts.push(g.showEnd);
  if (g.phase === 'bid') ts.push(g.leader < 0 ? g.bidAt + OPEN_WAIT : g.lastAt + STAGES[Math.min(2, g.stage)]);
  if (g.phase === 'open') ts.push(g.settled ? g.revealEnd : g.settleAt);
  if (g.phase === 'show' || g.phase === 'bid') for (const t of g.botAt) if (Number.isFinite(t)) ts.push(t);
  g.nextAt = ts.length ? Math.max(now + 15, Math.min(...ts)) : now + 1000;
}
export function nextAt(room) { return room.g?.phase === 'over' ? 0 : room.g?.nextAt || 0; }

// ---------- ações ----------
export function act(room, seat, a, now) {
  const g = room.g;
  if (!g || seat < 0) fail('Você não está no leilão');
  g.now = now;
  if (g.phase === 'over') fail('O leilão acabou');
  tick(room, now); // o martelo pode ter batido antes do lance chegar
  if (a.t === 'lupa') {
    if (g.phase !== 'show' && g.phase !== 'bid') fail('Agora não dá pra espiar');
    if (g.lupas[seat] <= 0) fail('Acabaram as suas lupas');
    if (g.cur.peekers.includes(seat)) fail('Você já espiou esse lote');
    if (!lupa(room, seat)) fail('Você já sabe tudo desse lote');
    schedule(room, now);
    return true;
  }
  if (a.t !== 'bid') fail('Jogada inválida');
  if (g.phase === 'show') fail('Calma, o leilão já vai abrir');
  if (g.phase !== 'bid') fail('Esse lote já foi vendido');
  const to = Number.isFinite(+a.to) ? Math.round(+a.to) : NaN;
  if (!Number.isFinite(to) || to <= 0) fail('Lance inválido');
  if (g.leader === seat) fail('O maior lance já é seu');
  const from = g.leader < 0 ? g.base : g.price, min = g.leader < 0 ? g.base : g.price + 10;
  if (to < min) fail(g.leader < 0 ? `O lance mínimo é ${brl(g.base)}` : 'Alguém cobriu antes!');
  if (to % 10) fail('O lance vai de 10 em 10');
  if (to > from + MAX_JUMP) fail('Pulo grande demais');
  if (to > g.cash[seat]) fail('Você não tem esse dinheiro');
  bid(room, seat, to, now);
  schedule(room, now);
  return true;
}

export function view(room, me, now = Date.now()) {
  const g = room.g, c = g.cur;
  const open = g.phase === 'open' || g.phase === 'over';
  const kn = new Set(c ? [c.pub, ...(me >= 0 ? c.known[me] : [])] : []);
  const min = g.leader < 0 ? g.base : g.price + 10;
  return {
    phase: g.phase, lot: g.lot, lots: g.lots, cash: g.cash, won: g.won, profit: g.profit, lupas: g.lupas,
    box: c ? { kind: c.box, name: BOXES[c.box].name, n: c.items.length } : null,
    items: c ? c.items.map((it, i) => (open || kn.has(i) ? { name: it.name, icon: it.icon, v: it.v, tier: it.tier, how: i === c.pub ? 'pub' : kn.has(i) ? 'me' : 'new' } : null)) : [],
    peekers: c ? c.peekers : [],
    base: g.base, price: g.price, leader: g.leader, lastAt: g.lastAt, stage: g.stage, stages: STAGES, bidAt: g.bidAt, openWait: OPEN_WAIT,
    showEnd: g.showEnd, revealAt: g.revealAt, settleAt: g.settleAt, revealEnd: g.revealEnd, revealBase: REVEAL_BASE, revealItem: REVEAL_ITEM,
    sold: g.sold, history: g.history,
    min, incs: INCS, maxJump: MAX_JUMP,
    can: {
      bid: me >= 0 && g.phase === 'bid' && g.leader !== me && min <= g.cash[me],
      lupa: me >= 0 && (g.phase === 'show' || g.phase === 'bid') && g.lupas[me] > 0 && !!c && !c.peekers.includes(me) && kn.size < c.items.length,
    },
    msg: g.msg, winner: g.winner, ranking: g.ranking, draw: g.draw, fx: g.fx,
  };
}
