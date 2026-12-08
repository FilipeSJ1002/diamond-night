// Salas: lobby, lugares, bots, anfitrião e roteamento das jogadas para o jogo.
// Motor puro: quem hospeda a sala (o navegador do anfitrião, ou a página no modo offline)
// chama handle()/tick() e manda para cada jogador o resultado de viewFor().
import * as poker from './poker.js';
import * as truco from './truco.js';
import * as palpite from './palpite.js';
import * as maumau from './maumau.js';
import * as caxeta from './caxeta.js';
import * as palito from './palito.js';
import * as domino from './domino.js';
import * as duvido from './duvido.js';
import * as stop from './stop.js';
import * as rabisco from './rabisco.js';
import * as magnata from './magnata.js';
import * as misterio from './misterio.js';
import * as cidade from './cidade.js';
import * as naval from './naval.js';
import * as ludo from './ludo.js';
import * as xadrez from './xadrez.js';
import * as velha from './velha.js';
import * as forca from './forca.js';
import * as basquete from './basquete.js';
import * as penaltis from './penaltis.js';
import * as damas from './damas.js';
import * as go from './go.js';
import * as sinuca from './sinuca.js';
import * as barril from './barril.js';
import * as tubarao from './tubarao.js';
import * as pescaria from './pescaria.js';
import * as leilao from './leilao.js';
import { rid, cleanName, isAuto, seatName, fail, STALE_MS } from './util.js';
import { THROWABLES, CAST, cleanAv, say as castSay } from './cast.js';
import { PHRASES, botReply } from './phrases.js';

export const GAMES = { poker, truco, palpite, maumau, ludo, naval, cidade, misterio, magnata, rabisco, stop, duvido, domino, palito, caxeta, xadrez, damas, go, velha, forca, basquete, penaltis, sinuca, barril, tubarao, pescaria, leilao };
export const REACTIONS = ['👏', '😂', '😱', '😡', '🤔', '🔥'];
const MAX_PEOPLE = 16;

const G = room => GAMES[room.game];
const seatOf = (room, pid) => room.seats.findIndex(s => s && !s.bot && s.pid === pid);
const humans = room => Object.keys(room.players);

export function createRoom({ code, game, name, av, offline = false, now = Date.now() }) {
  const Game = GAMES[game];
  if (!Game) fail('Jogo indisponível');
  const pid = rid(6), token = rid(12);
  const settings = { ...Game.defaults, timer: offline ? 0 : (Game.defaults.timer ?? 45) };
  const room = {
    code, game, offline, created: now, ver: 1, status: 'lobby', hostId: pid, settings,
    players: { [pid]: { name: cleanName(name), av: cleanAv(av), token, lastSeen: now, strikes: 0, afk: false } },
    seats: Array(Game.seatCount(settings)).fill(null), g: null, feed: [], kicked: [],
  };
  room.seats[0] = { pid };
  return { room, pid, token };
}

function freeBotName(room) {
  const used = new Set(room.seats.filter(s => s && s.bot).map(s => s.name));
  const pool = G(room).botNames;
  const pick = pool.find(([n]) => !used.has(n)) || pool[used.size % pool.length];
  return { bot: true, name: pick[0], agg: pick[1], ch: pick[2] || 0 };
}

function needHost(room, pid) { if (room.hostId !== pid) fail('Só o anfitrião pode fazer isso'); }
function needLobby(room) { if (room.status !== 'lobby') fail('A partida já começou'); }

// Humano sai do lugar durante a partida: um bot assume para não travar o jogo.
function botTakeover(room, seat) {
  const s = room.seats[seat];
  const name = seatName(room, seat);
  room.seats[seat] = { bot: true, name: `${name} 🤖`.slice(0, 20), agg: 1, was: s && s.pid, av: s && room.players[s.pid]?.av };
}

function transferHost(room) {
  if (room.players[room.hostId]) return;
  const seated = room.seats.filter(s => s && !s.bot).map(s => s.pid);
  room.hostId = seated[0] || humans(room)[0] || null;
}

export function handle(room, msg, now = Date.now()) {
  const op = msg.op;
  let pid = msg.pid;
  let changed = false;

  if (op === 'join') {
    const known = pid && room.players[pid];
    if (known && known.token === msg.token) {
      known.lastSeen = now; known.afk = false; known.strikes = 0;
      delete known.voice; // reconectou: a conexão de voz antiga morreu (quem ainda está na voz anuncia de novo)
      bump(room);
      return { pid, res: { pid, token: known.token } };
    }
    if (room.kicked.includes(msg.token)) fail('Você foi removido desta sala', 403);
    if (humans(room).length >= MAX_PEOPLE) fail('A sala está lotada');
    pid = rid(6);
    const token = rid(12);
    room.players[pid] = { name: cleanName(msg.name), av: cleanAv(msg.av), token, lastSeen: now, strikes: 0, afk: false };
    if (room.status === 'lobby') {
      const free = room.seats.indexOf(null);
      if (free >= 0) room.seats[free] = { pid };
    }
    feedPush(room, { kind: 'join', name: room.players[pid].name, t: now });
    bump(room);
    return { pid, res: { pid, token } };
  }

  const me = room.players[pid];
  if (!me || me.token !== msg.token) fail('Sessão inválida — entre de novo na sala', 401);
  if (now - me.lastSeen > 1000 || msg.touch) me.lastSeen = now;
  const seat = seatOf(room, pid);
  const isHost = room.hostId === pid;

  switch (op) {
    case 'sync': break;
    case 'look': me.av = cleanAv(msg.av); changed = true; break;
    case 'voice': {
      if (room.offline) fail('A voz só funciona em sala online');
      if (msg.on) {
        const peer = String(msg.peer || '');
        if (!/^[\w-]{4,64}$/.test(peer)) fail('Conexão de voz inválida');
        const muted = !!msg.muted;
        if (me.voice?.peer === peer && me.voice.muted === muted) break;
        me.voice = { peer, muted };
      } else if (me.voice) delete me.voice;
      else break;
      changed = true; break;
    }
    case 'back': if (me.afk || me.strikes) { me.afk = false; me.strikes = 0; changed = true; } break;
    case 'react': {
      const e = REACTIONS.includes(msg.e) ? msg.e : null;
      if (e) { feedPush(room, { kind: 'react', pid, seat, e, t: now }); nightOf(room, 'p:' + pid, me.name).cheers++; changed = true; }
      break;
    }
    case 'chat': {
      const i = Number.isInteger(msg.i) && msg.i >= 0 && msg.i < PHRASES.length ? msg.i : -1;
      if (i < 0) fail('Frase inválida');
      if (now - (me.chatAt || 0) < 1500) break; // sem metralhadora de frase
      me.chatAt = now;
      feedPush(room, { kind: 'chat', pid, seat, name: me.name, i, t: now });
      // um bot da mesa às vezes responde (no máximo uma resposta por frase)
      const bots = room.seats.map((b, j) => (b && b.bot ? j : -1)).filter(j => j >= 0);
      const r = bots.length && Math.random() < 0.45 ? botReply(i) : -1;
      if (r >= 0) {
        const b = bots[Math.random() * bots.length | 0];
        feedPush(room, { kind: 'chat', seat: b, name: seatName(room, b), i: r, bot: 1, t: now + 1300 + (Math.random() * 900 | 0) });
      }
      changed = true; break;
    }
    case 'throw': {
      const to = +msg.to, item = THROWABLES.find(x => x.id === msg.item);
      if (!item || !room.seats[to]) fail('Não dá pra acertar ninguém aí');
      if (now - (me.thrownAt || 0) < 1200) break;
      me.thrownAt = now;
      const t = room.seats[to];
      const nice = item.id === 'rosa' || item.id === 'beijo';
      const ev = { kind: 'throw', from: seat, to, item: item.id, t: now };
      if (t.bot) ev.line = castSay(CAST[t.ch] ? t.ch : '_', nice ? 'love' : 'hit');
      feedPush(room, ev);
      nightOf(room, 'p:' + pid, me.name).threw++;
      nightOf(room, seatKey(room, to), seatName(room, to))[nice ? 'love' : 'hits']++;
      // Bot revida às vezes (com outra coisa), e quem estava assistindo também pode levar.
      if (t.bot && seat >= 0 && Math.random() < (nice ? 0.5 : 0.45)) {
        const back = nice ? (Math.random() < 0.5 ? 'rosa' : 'beijo') : ['tomate', 'chinelo', 'ovo', 'paodequeijo'][Math.random() * 4 | 0];
        feedPush(room, { kind: 'throw', from: to, to: seat, item: back, t: now + 1500 });
        nightOf(room, seatKey(room, to), seatName(room, to)).threw++;
        nightOf(room, 'p:' + pid, me.name)[nice ? 'love' : 'hits']++;
      }
      changed = true; break;
    }
    case 'settings': {
      needHost(room, pid); needLobby(room);
      const Game = G(room);
      const s = { ...room.settings, ...(Game.normSettings ? Game.normSettings({ ...room.settings, ...msg.settings }) : {}) };
      s.timer = [0, 20, 45, 90].includes(+msg.settings?.timer) ? +msg.settings.timer : room.settings.timer;
      room.settings = s;
      const n = Game.seatCount(s);
      if (n !== room.seats.length) {
        const keep = room.seats.filter(Boolean);
        room.seats = Array(n).fill(null).map((_, i) => keep[i] || null);
      }
      changed = true; break;
    }
    case 'game': {
      needHost(room, pid); needLobby(room);
      const Game = GAMES[msg.game];
      if (!Game) fail('Jogo indisponível');
      if (msg.game === room.game) break;
      room.game = msg.game; room.g = null;
      room.settings = { ...Game.defaults, timer: room.settings.timer };
      // quem é gente continua sentado (anfitrião primeiro); quem não couber assiste
      const people = room.seats.filter(x => x && !x.bot).sort((a, b) => (b.pid === room.hostId) - (a.pid === room.hostId));
      const n = Game.seatCount(room.settings);
      room.seats = Array(n).fill(null).map((_, i) => people[i] || null);
      if (room.offline) seedBots(room);
      feedPush(room, { kind: 'game', game: msg.game, t: now });
      changed = true; break;
    }
    case 'addBot': {
      needHost(room, pid); needLobby(room);
      const i = +msg.seat;
      if (room.seats[i] !== null) fail('Lugar ocupado');
      room.seats[i] = freeBotName(room); changed = true; break;
    }
    case 'fillBots': {
      needHost(room, pid); needLobby(room);
      room.seats.forEach((s, i) => { if (!s) room.seats[i] = freeBotName(room); });
      changed = true; break;
    }
    case 'remove': {
      needHost(room, pid);
      const i = +msg.seat, s = room.seats[i];
      if (!s) break;
      if (s.bot) { needLobby(room); room.seats[i] = null; }
      else {
        if (s.pid === pid) fail('Use "Sair" para deixar a sala');
        const kickedName = room.players[s.pid]?.name, kickedPid = s.pid;
        room.kicked.push(room.players[s.pid]?.token);
        if (room.status === 'lobby') room.seats[i] = null; else botTakeover(room, i);
        delete room.players[kickedPid];
        feedPush(room, { kind: 'leave', name: kickedName, t: now });
      }
      changed = true; break;
    }
    case 'sit': {
      const i = +msg.seat, s = room.seats[i];
      if (!(i >= 0 && i < room.seats.length)) fail('Lugar inválido');
      if (room.status === 'lobby') {
        if (s) fail('Lugar ocupado');
        if (seat >= 0) room.seats[seat] = null;
        room.seats[i] = { pid };
      } else {
        if (seat >= 0) fail('Você já está sentado');
        if (s && !s.bot) fail('Lugar ocupado');
        if (!s && room.game !== 'poker') fail('Lugar indisponível');
        room.seats[i] = { pid };
        if (!s && room.status === 'playing' && G(room).onSit) G(room).onSit(room, i, now);
      }
      me.afk = false; me.strikes = 0;
      changed = true; break;
    }
    case 'stand': {
      needLobby(room);
      if (seat >= 0) { room.seats[seat] = null; changed = true; }
      break;
    }
    case 'start': case 'restart': {
      needHost(room, pid);
      if (op === 'start') needLobby(room);
      const Game = G(room);
      const filled = room.seats.filter(Boolean).length;
      if (filled < Game.info.minPlayers) fail(`Precisa de pelo menos ${Game.info.minPlayers} jogadores — complete com bots`);
      if (Game.info.fullTable && filled < room.seats.length) fail('Todos os lugares precisam estar ocupados — complete com bots');
      Object.values(room.players).forEach(p => { p.afk = false; p.strikes = 0; });
      room.status = 'playing';
      Game.start(room, now);
      changed = true; break;
    }
    case 'lobby': {
      needHost(room, pid);
      room.status = 'lobby'; room.g = null;
      room.seats = room.seats.map(s => (s && s.bot && s.was && room.players[s.was] ? { pid: s.was } : s));
      changed = true; break;
    }
    case 'leave': {
      if (seat >= 0) { if (room.status === 'lobby') room.seats[seat] = null; else botTakeover(room, seat); }
      delete room.players[pid];
      transferHost(room);
      feedPush(room, { kind: 'leave', name: me.name, t: now });
      changed = true; break;
    }
    case 'act': {
      if (room.status !== 'playing' || !room.g) fail('A partida não está rolando');
      if (seat < 0) fail('Você está só assistindo');
      me.afk = false; me.strikes = 0;
      changed = !!G(room).act(room, seat, msg.a || {}, now);
      noteEnd(room, now);
      break;
    }
    default: fail('Operação desconhecida');
  }
  if (changed) bump(room);
  return { pid, res: {} };
}

function feedPush(room, item) {
  room.feed.push(item);
  if (room.feed.length > 24) room.feed.splice(0, room.feed.length - 24);
}
function bump(room) { room.ver = (room.ver || 0) + 1; }

export function tick(room, now = Date.now()) {
  if (room.status !== 'playing' || !room.g) return false;
  let changed = false;
  for (let k = 0; k < 6 && G(room).tick(room, now); k++) changed = true;
  if (changed) { noteEnd(room, now); bump(room); }
  return changed;
}

export function nextAt(room) {
  if (room.status !== 'playing' || !room.g) return null;
  return G(room).nextAt(room);
}

export function viewFor(room, pid, now = Date.now()) {
  const me = room.players[pid];
  const seat = seatOf(room, pid);
  return {
    code: room.code, game: room.game, status: room.status, offline: room.offline, now, ver: room.ver,
    host: room.hostId === pid,
    me: { pid, seat, name: me?.name || '', afk: !!me?.afk, av: me?.av },
    settings: room.settings,
    seats: room.seats.map((s, i) => s && {
      name: seatName(room, i), bot: !!s.bot, host: !s.bot && s.pid === room.hostId, me: !s.bot && s.pid === pid,
      ch: s.bot ? s.ch || null : null, av: s.bot ? s.av || null : room.players[s.pid]?.av || null,
      away: !s.bot && isAuto(room, i, now),
    }),
    spectators: Object.entries(room.players)
      .filter(([id]) => seatOf(room, id) < 0)
      .map(([id, q]) => ({ name: q.name, me: id === pid, host: id === room.hostId })),
    g: room.g && room.status !== 'lobby' ? G(room).view(room, seat, now) : null,
    feed: room.feed.filter(f => now - f.t < 6000),
    av: Object.fromEntries(Object.entries(room.players).map(([id, q]) => [id, q.av])),
    // quem está na conversa de voz (quem sumiu da sala sai da lista)
    voice: room.offline ? [] : Object.entries(room.players)
      .filter(([, q]) => q.voice && now - q.lastSeen <= STALE_MS)
      .map(([id, q]) => ({ pid: id, peer: q.voice.peer, name: q.name, av: q.av, muted: !!q.voice.muted })),
    nextAt: nextAt(room),
    night: nightView(room, pid),
  };
}

// ---------- Placar da noite: soma as partidas da sala, mesmo trocando de jogo ----------
// Solo: bots enchem a mesa como numa sala nova.
export function seedBots(room) {
  const Game = G(room);
  if (Game.info.fullTable) room.seats.forEach((s, i) => { if (!s) room.seats[i] = freeBotName(room); });
  else for (let k = 1; k < Math.min(4, room.seats.length); k++) if (!room.seats[k]) room.seats[k] = freeBotName(room);
}
function seatKey(room, i) {
  const s = room.seats[i];
  if (!s) return 'x';
  if (!s.bot) return 'p:' + s.pid;
  return s.was && room.players[s.was] ? 'p:' + s.was : 'b:' + s.name;
}
function nightOf(room, key, name) {
  const N = (room.night ||= { games: [], people: {} });
  const p = (N.people[key] ||= { name, bot: key.startsWith('b:'), pts: 0, wins: 0, games: 0, seconds: 0, lasts: 0, hits: 0, love: 0, threw: 0, cheers: 0 });
  if (name && !key.startsWith('b:')) p.name = name;
  return p;
}
// Ordem de chegada da partida que acabou e quantos ganharam juntos (jogos em dupla ou em time).
export function podium(room) {
  const g = room.g, seated = room.seats.map((s, i) => (s ? i : -1)).filter(i => i >= 0);
  let order = Array.isArray(g.ranking) ? g.ranking.filter(i => room.seats[i]) : [], nWin = 1;
  if (room.game === 'truco') { order = [g.winner, g.winner + 2, 1 - g.winner, 3 - g.winner]; nWin = 2; }
  else if (room.game === 'domino') nWin = 2;
  else if (room.game === 'cidade') nWin = g.roles.filter(r => cidade.ROLES[r].team === g.winner).length;
  if (!order.length && g.winner != null && room.seats[g.winner]) order = [g.winner];
  for (const i of seated) if (!order.includes(i)) order.push(i);
  return { order, nWin: Math.max(1, Math.min(nWin, order.length)) };
}
function noteEnd(room, now) {
  const g = room.g;
  if (room.status !== 'ended' || !g || g._night) return;
  g._night = true;
  if (g.draw) { // empate: cada um leva 1 ponto
    room.seats.forEach((s, i) => {
      if (!s) return;
      const p = nightOf(room, seatKey(room, i), seatName(room, i).replace(/ 🤖$/, ''));
      if (p.bot) p.ch = s.ch || null;
      p.games++; p.pts += 1;
    });
    room.night.games.unshift({ game: room.game, at: now, win: ['Empate'] });
    room.night.games.length = Math.min(room.night.games.length, 12);
    return;
  }
  const { order, nWin } = podium(room), team = nWin > 1, solo = !team && order.length >= 3;
  order.forEach((i, pos) => {
    const p = nightOf(room, seatKey(room, i), seatName(room, i).replace(/ 🤖$/, ''));
    if (p.bot) p.ch = room.seats[i].ch || null;
    p.games++;
    if (pos < nWin) { p.wins++; p.pts += 3; }
    else if (!team && pos === 1) { p.pts += 2; p.seconds++; }
    else if (!team && pos === 2 && order.length >= 4) p.pts += 1;
    if (solo && pos === order.length - 1) p.lasts++;
  });
  const N = room.night;
  N.games.unshift({ game: room.game, at: now, win: order.slice(0, nWin).map(i => seatName(room, i)) });
  N.games.length = Math.min(N.games.length, 12);
}
function nightView(room, pid) {
  const N = room.night;
  if (!N) return null;
  const list = Object.entries(N.people).map(([k, p]) => {
    const q = k.startsWith('p:') ? room.players[k.slice(2)] : null;
    return { ...p, naps: q?.naps || 0, me: k === 'p:' + pid, av: q?.av ?? null, here: !!q || p.bot };
  });
  list.sort((a, b) => b.pts - a.pts || b.wins - a.wins || a.name.localeCompare(b.name));
  const awards = [];
  const top = (f, min) => list.reduce((b, p) => (f(p) >= min && (!b || f(p) > f(b)) ? p : b), null);
  let x;
  if (N.games.length && list[0]?.pts > 0) awards.push({ e: '👑', t: 'Lenda da noite', who: list[0].name, d: `${list[0].pts} pontos · ${list[0].wins} ${list[0].wins === 1 ? 'vitória' : 'vitórias'}` });
  if ((x = top(p => p.lasts, 1))) awards.push({ e: '🦆', t: 'Pato da noite', who: x.name, d: `ficou em último ${x.lasts}×` });
  if ((x = top(p => p.seconds, 2))) awards.push({ e: '🥈', t: 'Bateu na trave', who: x.name, d: `${x.seconds}× em segundo` });
  if ((x = top(p => p.hits, 2))) awards.push({ e: '🍅', t: 'Saco de pancada', who: x.name, d: `levou ${x.hits} arremessos` });
  if ((x = top(p => p.love, 1))) awards.push({ e: '🌹', t: 'Xodó da mesa', who: x.name, d: `ganhou ${x.love} ${x.love === 1 ? 'carinho' : 'carinhos'}` });
  if ((x = top(p => p.threw, 3))) awards.push({ e: '🎯', t: 'Braço de ouro', who: x.name, d: `atirou ${x.threw} coisas` });
  if ((x = top(p => p.cheers, 3))) awards.push({ e: '📣', t: 'Torcida organizada', who: x.name, d: `${x.cheers} reações` });
  if ((x = top(p => p.naps, 1))) awards.push({ e: '😴', t: 'Soneca de ouro', who: x.name, d: `cochilou ${x.naps}× na vez` });
  return {
    games: N.games.slice(0, 8),
    people: list.filter(p => p.games || p.pts).slice(0, 16).map(({ name, bot, ch, av, pts, wins, games, me, here }) => ({ name, bot, ch: ch || null, av, pts, wins, games, me, here })),
    awards,
  };
}
