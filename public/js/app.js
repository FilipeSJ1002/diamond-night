// Diamond Night — menu, lobby e navegação entre telas.
import './move.js'; // tem que vir primeiro: traz os dados do endereço antigo
import { createRoom, handle, REACTIONS, GAMES } from '../lib/rooms.js';
import { newCode, normCode } from '../lib/util.js';
import { HostSession, GuestSession, store } from './net.js';
import { QUICK, QuickPost } from './quick.js';
import { chatter } from './chatter.js';
import { GROUPS, STICKERS, PHRASES } from '../lib/phrases.js';
import { $, esc, toast, confirmDialog, initials, clock } from './ui.js';
import * as pokerView from './poker-view.js';
import * as trucoView from './truco-view.js';
import * as palpiteView from './palpite-view.js';
import * as maumauView from './maumau-view.js';
import * as caxetaView from './caxeta-view.js';
import * as palitoView from './palito-view.js';
import * as dominoView from './domino-view.js';
import * as duvidoView from './duvido-view.js';
import * as stopView from './stop-view.js';
import * as rabiscoView from './rabisco-view.js';
import * as magnataView from './magnata-view.js';
import * as misterioView from './misterio-view.js';
import * as cidadeView from './cidade-view.js';
import * as navalView from './naval-view.js';
import * as ludoView from './ludo-view.js';
import * as xadrezView from './xadrez-view.js';
import * as velhaView from './velha-view.js';
import * as forcaView from './forca-view.js';
import * as basqueteView from './basquete-view.js';
import * as sinucaView from './sinuca-view.js';
import * as barrilView from './barril-view.js';
import * as tubaraoView from './tubarao-view.js';
import * as pescariaView from './pescaria-view.js';
import * as leilaoView from './leilao-view.js';
import * as penaltisView from './penaltis-view.js';
import * as damasView from './damas-view.js';
import * as goView from './go-view.js';
import { toon } from './toons.js';
import { LOOKS, lookOf, cleanLook } from '../lib/cast.js';
import { openEditor } from './editor.js';
import { hasWebGL } from './three.js';
import { applyCam, toggleCam, camMode, showChat } from './fun.js';
import { createVoice } from './voice.js';
import { nightHtml } from './night.js';
import { music } from './music.js';

const VIEWS = { poker: pokerView, truco: trucoView, palpite: palpiteView, maumau: maumauView, ludo: ludoView, naval: navalView, cidade: cidadeView, misterio: misterioView, magnata: magnataView, rabisco: rabiscoView, stop: stopView, duvido: duvidoView, domino: dominoView, palito: palitoView, caxeta: caxetaView, xadrez: xadrezView, damas: damasView, go: goView, velha: velhaView, forca: forcaView, basquete: basqueteView, penaltis: penaltisView, sinuca: sinucaView, barril: barrilView, tubarao: tubaraoView, pescaria: pescariaView, leilao: leilaoView };
const TITLES = { poker: "Poker · Texas Hold'em", truco: 'Truco Mineiro', palpite: 'Fodinha', maumau: 'Mau-Mau', ludo: 'Ludo', naval: 'Batalha Naval', cidade: 'Cidade Dorme', misterio: 'Mistério do Pão de Queijo', magnata: 'Patópolis', rabisco: 'Rabisco do Pato', stop: 'Stop! (Adedonha)', duvido: 'Duvido', domino: 'Dominó em dupla', palito: 'Palito Fúria', caxeta: 'Caxeta', xadrez: 'Xadrez', damas: 'Damas', go: 'Go', velha: 'Jogo da Velha 3D', forca: 'Forca: Campanha', basquete: 'Arremesso 3D', penaltis: 'Pênaltis 3D', sinuca: 'Sinuca 3D', barril: 'Pula Barril', tubarao: 'Tubarão Dentuço', pescaria: 'Pescaria', leilao: 'Dou-lhe Três!' };
const SHARE_GAME = { poker: 'poker', truco: 'truco', palpite: 'fodinha', maumau: 'mau-mau', ludo: 'ludo', naval: 'batalha naval', cidade: 'cidade dorme', misterio: 'o mistério do pão de queijo', magnata: 'patópolis', rabisco: 'rabisco do pato', stop: 'stop', duvido: 'duvido', domino: 'dominó', palito: 'palito fúria', caxeta: 'caxeta', xadrez: 'xadrez', damas: 'damas', go: 'go', velha: 'jogo da velha 3D', forca: 'a forca', basquete: 'arremesso de basquete 3D', penaltis: 'pênaltis 3D', sinuca: 'sinuca 3D', barril: 'pula barril', tubarao: 'tubarão dentuço', pescaria: 'pescaria', leilao: 'dou-lhe três (leilão)' };

let session = null, view = null, gameUI = null, gameKind = null, wasMyTurn = false;
let selected = store.get('mv_game') || 'poker';
let customLook = cleanLook(store.get('mv_look'));
let avatar = store.get('mv_av') || LOOKS[Math.random() * LOOKS.length | 0].id;
if (avatar === 'custom' && !customLook) avatar = LOOKS[0].id;
// o que vai pra sala: o id de um visual pronto ou o personagem montado
const avPayload = () => (avatar === 'custom' ? customLook : avatar);
const seenFeed = new Set();
const baseTitle = document.title;

// ---------- telas ----------
function show(id) {
  for (const s of ['menu', 'lobby', 'game']) $(s).hidden = s !== id;
  document.body.dataset.screen = id;
  if (id === 'menu') requestAnimationFrame(() => showPicked());
}
const nick = () => $('nick').value.trim();
function needNick() {
  if (nick()) { store.set('mv_nick', nick()); return true; }
  toast('Escolha um apelido primeiro', 'err');
  $('nick').focus();
  return false;
}
function setURL(code) {
  const u = new URL(location.href);
  if (code) u.searchParams.set('sala', code); else u.searchParams.delete('sala');
  history.replaceState(null, '', u);
}
function busy(btn, text) {
  const old = btn.textContent;
  btn.disabled = true; btn.textContent = text;
  return () => { btn.disabled = false; btn.textContent = old; };
}

// ---------- sessões ----------
function attach(s) {
  session = s;
  seenFeed.clear();
  s.onView = onView;
  s.onStatus = netStatus;
  s.onClosed = reason => { toast(reason, 'err'); teardown(); };
}
function teardown(keep, keepQuick) {
  if (!keepQuick) quickStop();
  if (session) session.close(keep);
  session = null; view = null;
  closeStage3d();
  voice.update(null);
  music.setGame(null);
  unmountGame();
  netStatus(null);
  setURL(null);
  document.body.dataset.game = '';
  document.title = baseTitle;
  renderMenu();
  show('menu');
}

async function createOffline(game) {
  const { room, pid, token } = createRoom({ code: 'SOLO', game, name: nick(), av: avPayload(), offline: true });
  if (GAMES[game].info.soloSize) handle(room, { op: 'settings', pid, token, settings: { size: GAMES[game].info.soloSize } });
  if (GAMES[game].info.fullTable) handle(room, { op: 'fillBots', pid, token });
  else for (let k = 1; k < Math.min(4, room.seats.length); k++) handle(room, { op: 'addBot', pid, token, seat: k });
  attach(new HostSession({ room, pid, token, online: false }));
  session.changed(true);
}

async function createOnline(game) {
  const done = busy($('create'), 'Abrindo a sala…');
  try {
    for (let attempt = 0; ; attempt++) {
      const { room, pid, token } = createRoom({ code: newCode(), game, name: nick(), av: avPayload() });
      const s = new HostSession({ room, pid, token, online: true });
      try { await s.listen(); attach(s); break; }
      catch (e) { s.close(); if (!e.taken || attempt > 4) throw e; }
    }
    setURL(session.code);
    session.changed(true);
    return true;
  } catch (e) { toast(e.message, 'err'); return false; }
  finally { done(); }
}

async function resumeHost(saved) {
  delete saved.room.players[saved.pid]?.voice; // a voz não sobrevive ao recarregar
  const s = new HostSession({ room: saved.room, pid: saved.pid, token: saved.token, online: true });
  attach(s);
  s.changed(true);
  netStatus('Reabrindo a sala…');
  try { await s.listen({ retries: 10 }); setURL(s.code); netStatus(null); }
  catch (e) { toast(e.message, 'err'); teardown(); }
}

async function joinOnline(code, quiet) {
  code = normCode(code);
  if (code.length !== 4) { toast('O código tem 4 letras', 'err'); $('code').focus(); return false; }
  const done = busy($('join'), 'Entrando…');
  const s = new GuestSession({ code, name: nick(), av: avPayload(), saved: store.get('mv_guest_' + code) });
  s.onView = v => { if (session === s) onView(v); else first = v; };
  let first = null;
  try {
    await s.connect();
    attach(s);
    store.set('mv_last_guest', { code, t: Date.now() });
    setURL(code);
    if (first) onView(first);
    return true;
  } catch (e) {
    if (!quiet) toast(e.message, 'err');
    s.close(true);
    return false;
  } finally { done(); }
}

// ---------- partida rápida: alguém aleatório online ----------
let quick = null;
const humansSeated = room => room.seats.filter(s => s && !s.bot).length;
function quickText(title, text) {
  if (title != null) $('quickTitle').textContent = title;
  if (text != null) $('quickText').textContent = text;
}
function quickTick() {
  if (!quick) return;
  const s = Math.floor((Date.now() - quick.t0) / 1000);
  $('quickTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('quickBot').hidden = s < 15;
}
function quickStop() {
  if (!quick) return;
  quick.dead = true; quick.post?.close(); clearInterval(quick.clock);
  quick = null; $('quick').hidden = true;
}
// entra numa sala achada; se chegou tarde (sem lugar), sai e devolve false
async function quickJoin(q, code) {
  quickText('Achamos alguém!', 'Entrando na sala…');
  if (!(await joinOnline(code, true))) return false;
  if (q.dead) return true;
  if (view && view.me && view.me.seat < 0) { teardown(false, true); return false; }
  quickStop();
  toast('Adversário encontrado! A partida já vai começar', 'ok');
  return true;
}
async function quickMatch(game) {
  if (quick || session) return;
  const q = quick = { game, t0: Date.now(), dead: false, post: null, promised: 0, room: null };
  q.clock = setInterval(quickTick, 500); quickTick();
  $('quick').hidden = false;
  quickText('Procurando adversário…', `${TITLES[game]} · procurando alguém online jogando agora`);
  const again = () => { if (!q.dead) { quickStop(); quickMatch(game); } };
  q.post = new QuickPost(game, () => {
    if (!q.room) return 'wait'; // pegou o posto e ainda está abrindo a sala
    if (session !== q.room || q.room.room.status !== 'lobby' || humansSeated(q.room.room) >= 2) return null;
    if (Date.now() - q.promised < 8000) return null; // já mandou o código pra alguém que está entrando
    q.promised = Date.now();
    return q.room.code;
  }, async better => {
    // alguém esperava num posto mais baixo: vai pra sala dele
    if (q.dead || (session === q.room && humansSeated(q.room.room) >= 2)) return;
    q.post.close();
    teardown(false, true);
    if (!(await quickJoin(q, better))) again();
  });
  try {
    const r = await q.post.start();
    if (q.dead) return;
    if (r.code) { q.post.close(); if (!(await quickJoin(q, r.code))) again(); return; }
    // ninguém esperando: abre a sala; o posto já está guardado pra quem vier
    if (!(await createOnline(game))) { quickStop(); return; }
    if (q.dead) { teardown(); return; }
    q.room = session;
    quickText('Esperando adversário…', `Ninguém na fila agora, então você é o primeiro: assim que alguém tocar em Partida rápida no ${TITLES[game]}, vocês se enfrentam. Dá pra chamar um amigo também com o código ${session.code}.`);
    q.post.watch();
  } catch (e) {
    if (!q.dead) { toast('Não deu pra procurar adversário agora. Verifique a internet.', 'err'); teardown(); }
  }
}
// o anfitrião que esperava: chegou alguém, começa sozinho
function quickArrived(v) {
  if (!quick || quick.room !== session || !session?.isHost || v.status !== 'lobby') return;
  if (v.seats.filter(s => s && !s.bot).length < 2) return;
  quickStop();
  toast('Adversário encontrado! Valendo…', 'ok');
  sfxReady();
  setTimeout(() => { if (session?.isHost && view?.status === 'lobby') send('start'); }, 1500);
}
const sfxReady = () => { try { navigator.vibrate?.(80); } catch { /* sem vibração */ } };
$('quickCancel').onclick = () => { const had = quick?.room; quickStop(); if (had && session === had) teardown(); };
$('quickBot').onclick = () => { const g = quick?.game || selected; const had = quick?.room; quickStop(); if (had && session === had) teardown(); if (!session) createOffline(g); };

async function send(op, data) {
  if (!session) return false;
  try { await session.send(op, data); return true; }
  catch (e) { toast(e.message || 'Algo deu errado', 'err'); return false; }
}
const ctx = { act: a => send('act', { a }), send };
const voice = createVoice({ getSession: () => session, send });
window.__voice = voice; // usado pelos testes

// ---------- conexão ----------
function netStatus(text) {
  for (const id of ['lobbyNet', 'gameNet']) { $(id).hidden = !text; $(id).textContent = text || ''; }
}

// ---------- atualização de estado ----------
function onView(v) {
  clock.sync(v.now);
  music.setGame(v.game);
  view = v;
  feedToasts(v);
  if (v.status === 'lobby') {
    unmountGame();
    document.body.dataset.game = '';
    renderLobby(v);
    show('lobby');
    notify(false);
    quickArrived(v);
  } else {
    closeStage3d(); // libera a placa de vídeo para o jogo
    mountGame(v.game);
    document.body.dataset.game = v.game;
    renderBar(v);
    const r = gameUI.update(v) || {};
    show('game');
    notify(r.myTurn);
  }
  voice.update(v);
}

// Frase rápida: balão na cara de quem mandou (no lobby, aviso no canto). Resposta de bot respeita o "bots calados".
function chatShow(f) {
  if (!view) return;
  if (f.bot && chatter.level === 'nada') return;
  if (view.status === 'lobby' && stage3d && view.seats[f.seat]) stage3d.say(f.seat, PHRASES[f.i] || '');
  else if (view.status === 'lobby' || !gameUI) toast(`${f.name}: ${PHRASES[f.i] || ''}`);
  else showChat(f);
}
function feedToasts(v) {
  for (const f of v.feed) {
    if (f.kind === 'chat') {
      const key = `chat:${f.t}:${f.seat}:${f.pid || ''}:${f.i}`;
      if (seenFeed.has(key)) continue;
      seenFeed.add(key);
      const wait = clock.toLocal(f.t) - Date.now();
      if (wait < -4000) continue;
      setTimeout(() => chatShow(f), Math.max(30, wait));
      continue;
    }
    if (f.kind !== 'join' && f.kind !== 'leave' && f.kind !== 'game') continue;
    const key = `${f.kind}:${f.name}:${f.t}`;
    if (seenFeed.has(key)) continue;
    seenFeed.add(key);
    if (clock.now() - f.t > 5000) continue;
    if (f.name === v.me.name && f.kind === 'join') continue;
    if (f.kind === 'game') { if (!v.host) toast(`Agora o jogo é ${TITLES[f.game] || f.game}`); continue; }
    toast(f.kind === 'join' ? `${f.name} entrou na sala` : `${f.name} saiu da sala`);
  }
}

function notify(myTurn) {
  if (myTurn && !wasMyTurn) {
    if (document.hidden) document.title = '🔔 Sua vez! · Diamond Night';
    try { navigator.vibrate?.(60); } catch { /* sem vibração */ }
  }
  if (!myTurn) document.title = baseTitle;
  wasMyTurn = !!myTurn;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = baseTitle; });

function mountGame(kind) {
  if (gameUI && gameKind === kind) return;
  unmountGame();
  gameKind = kind;
  gameUI = VIEWS[kind].mount($('stage'), ctx);
}
function unmountGame() {
  if (gameUI) gameUI.destroy();
  gameUI = null; gameKind = null;
  $('stage').innerHTML = '';
}

// ---------- barra do jogo ----------
function renderBar(v) {
  renderNight(v);
  $('gameTitle').textContent = v.offline ? TITLES[v.game] : `${TITLES[v.game]} · ${v.code}`;
  $('toLobby').hidden = !v.host;
  const r = $('reacts');
  if (v.game === 'poker' && v.me.seat >= 0) {
    if (r.dataset.kind !== 'poker') {
      r.innerHTML = REACTIONS.map(e => `<button data-e="${e}" aria-label="Reagir ${e}">${e}</button>`).join('');
      r.dataset.kind = 'poker';
    }
    r.hidden = false;
  } else { r.hidden = true; r.dataset.kind = ''; }
  $('sndBtn').textContent = trucoView.sound.on ? '🔊' : '🔈';
  $('camBtn').setAttribute('aria-pressed', camMode() === '3d');
  $('camBtn').hidden = FLAT.has(v.game); // jogos de papel não têm mesa pra deitar em 3D
  const banner = $('banner');
  if (v.me.afk) {
    banner.className = 'banner';
    banner.innerHTML = 'Você ficou ausente e um bot está jogando por você. <button class="btn gold small" id="backBtn">Voltar ao jogo</button>';
    banner.hidden = false;
  } else if (v.host && !v.offline) {
    banner.className = 'banner info';
    banner.textContent = 'Você é o anfitrião: deixe esta aba aberta enquanto jogam — é ela que dá as cartas.';
    banner.hidden = !!store.get('mv_hide_host_tip');
  } else banner.hidden = true;
}
let lastReact = 0;
$('reacts').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (Date.now() - lastReact < 900) return;
  lastReact = Date.now();
  send('react', { e: b.dataset.e });
});
$('sndBtn').onclick = () => {
  const on = trucoView.sound.toggle();
  $('sndBtn').textContent = on ? '🔊' : '🔈';
  $('sndBtn').setAttribute('aria-label', on ? 'Som ligado' : 'Som desligado');
};
// ---------- frases rápidas ----------
let qp = null;
function closePhrases() { qp?.remove(); qp = null; }
function openPhrases(btn) {
  if (qp) { closePhrases(); return; }
  const lv = chatter.level;
  qp = document.createElement('div');
  qp.className = 'qp';
  qp.setAttribute('role', 'dialog');
  qp.setAttribute('aria-label', 'Frases rápidas');
  qp.innerHTML = `<div class="qp-st">${STICKERS.map(e => `<button data-i="${PHRASES.indexOf(e)}" aria-label="Figurinha ${e}">${e}</button>`).join('')}</div>`
    + GROUPS.map(([g, list]) => `<div class="qp-g"><b>${g}</b><div>${list.map(t => `<button data-i="${PHRASES.indexOf(t)}">${esc(t)}</button>`).join('')}</div></div>`).join('')
    + `<div class="qp-bots"><span>Bots:</span>${[['normal', '🗣️ falam'], ['texto', '💭 só texto'], ['nada', '🤐 calados']].map(([k, t]) => `<button data-lv="${k}" aria-pressed="${k === lv}">${t}</button>`).join('')}</div>`;
  const r = btn.getBoundingClientRect();
  if (innerWidth > 640) { qp.style.top = r.bottom + 8 + 'px'; qp.style.right = Math.max(10, innerWidth - r.right) + 'px'; }
  qp.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.lv) {
      chatter.set(b.dataset.lv);
      qp.querySelectorAll('[data-lv]').forEach(x => x.setAttribute('aria-pressed', x.dataset.lv === chatter.level));
      toast(chatter.label);
      return;
    }
    send('chat', { i: +b.dataset.i });
    closePhrases();
  };
  document.body.append(qp);
  setTimeout(() => addEventListener('pointerdown', outsidePhrases), 0);
}
function outsidePhrases(e) {
  if (!qp) { removeEventListener('pointerdown', outsidePhrases); return; }
  if (qp.contains(e.target) || e.target.closest('[data-phrases]')) return;
  closePhrases(); removeEventListener('pointerdown', outsidePhrases);
}
document.querySelectorAll('[data-phrases]').forEach(b => { b.onclick = () => openPhrases(b); });
addEventListener('keydown', e => { if (e.key === 'Escape') closePhrases(); });
$('camBtn').onclick = () => { const m = toggleCam(); $('camBtn').setAttribute('aria-pressed', m === '3d'); if (view && gameUI) gameUI.update(view); };
$('banner').addEventListener('click', e => {
  if (e.target.id === 'backBtn') send('back');
  else if ($('banner').classList.contains('info')) { store.set('mv_hide_host_tip', 1); $('banner').hidden = true; }
});
$('toLobby').onclick = async () => {
  if (view?.status === 'playing' && !(await confirmDialog({ title: 'Voltar ao lobby?', text: 'A partida atual acaba para todo mundo.', yes: 'Voltar ao lobby', no: 'Continuar jogando' }))) return;
  send('lobby');
};

// ---------- lobby ----------
const OWN_CLOCK = new Set(['rabisco', 'stop', 'palito', 'basquete', 'penaltis', 'pescaria', 'leilao']);
const FLAT = new Set(['rabisco', 'stop', 'palito', 'velha', 'forca', 'basquete', 'penaltis', 'sinuca', 'barril', 'tubarao', 'pescaria', 'leilao']); // a velha já é 3D de verdade
const OPTS = {
  poker: [
    ['chips', 'Fichas iniciais', [[500, '500'], [1000, '1.000'], [2000, '2.000'], [5000, '5.000']]],
    ['bb', 'Blinds', [[10, '5/10'], [20, '10/20'], [50, '25/50'], [100, '50/100']]],
    ['blindUp', 'Blinds dobram', [[0, 'Nunca'], [10, 'A cada 10 mãos'], [6, 'A cada 6 mãos']]],
  ],
  truco: [],
  palpite: [
    ['lives', 'Vidas', [[3, '3'], [5, '5'], [7, '7']]],
    ['maxCards', 'Máximo de cartas', [[3, '3'], [5, '5'], [7, '7']]],
  ],
  ludo: [['mode', 'Cores', [[2, '2 (Vermelho × Azul)'], [4, '4 cores']]]],
  naval: [['lv', 'Dificuldade', [['f', 'Fácil · 8×8'], ['m', 'Médio · 14×14'], ['d', 'Difícil · 20×20']]]],
  cidade: [['size', 'Moradores', [[6, '6'], [8, '8 (2 assassinos)'], [10, '10 (2 assassinos)']]], ['debate', 'Tempo de debate', [[40, '40s'], [60, '1 min'], [120, '2 min']]]],
  misterio: [],
  magnata: [['rounds', 'Rodadas', [[12, '12'], [20, '20'], [0, 'Sem limite']]]],
  rabisco: [['size', 'Jogadores', [[4, '4'], [6, '6'], [8, '8'], [10, '10']]], ['laps', 'Voltas', [[1, '1 (cada um desenha 1 vez)'], [2, '2'], [3, '3']]], ['draw', 'Tempo pra desenhar', [[60, '60s'], [80, '80s'], [120, '2 min']]]],
  stop: [['size', 'Jogadores', [[4, '4'], [6, '6'], [8, '8'], [10, '10']]], ['rounds', 'Rodadas', [[3, '3'], [5, '5'], [8, '8']]], ['mode', 'Categorias', [['classico', 'Clássico (6)'], ['completo', 'Completo (10, com sogra)']]], ['time', 'Tempo pra escrever', [[60, '1 min'], [90, '1min30'], [120, '2 min']]]],
  duvido: [['size', 'Jogadores', [[4, '4'], [6, '6 (dois baralhos)'], [8, '8 (dois baralhos)']]], ['deck', 'Baralho', [['curto', 'Curto: Ás, 8 ao Rei (rápido)'], ['completo', 'Completo: Ás ao Rei']]]],
  domino: [['target', 'Partida até', [[3, '3 pontos'], [6, '6 pontos'], [10, '10 pontos']]]],
  palito: [['size', 'Jogadores', [[2, '2'], [4, '4'], [6, '6'], [8, '8']]], ['tries', 'Tentativas', [[1, '1'], [2, '2 (vale a melhor)'], [3, '3 (vale a melhor)']]]],
  caxeta: [['size', 'Jogadores', [[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']]], ['pts', 'Pontos de cada um', [[3, '3 (rápido)'], [5, '5'], [10, '10 (clássico)']]]],
  xadrez: [['lv', 'Força do bot', [['f', 'Fácil'], ['m', 'Médio'], ['d', 'Difícil']]]],
  penaltis: [['kicks', 'Cobranças', [[5, '5 pra cada'], [3, '3 pra cada']]], ['lv', 'Bot', [['f', 'Fácil'], ['m', 'Médio'], ['d', 'Difícil']]]],
  damas: [['lv', 'Força do bot', [['f', 'Fácil'], ['m', 'Médio'], ['d', 'Difícil']]]],
  sinuca: [['modo', 'Modo', [['8', 'Bola 8 (lisas × listradas)'], ['9', 'Bola 9 (a menor primeiro, a 9 ganha)'], ['vez', 'Bola da vez (pontos, 1 a 10)']]], ['mesa', 'Mesa', [['bar', 'Mesa de bar · caçapa normal'], ['boteco', 'Mesinha do boteco · caçapa larga'], ['clube', 'Mesa grande do clube · caçapa justa'], ['neon', 'Fliperama neon · caçapa normal']]], ['lv', 'Taco do bot', [['f', 'Fácil'], ['m', 'Médio'], ['d', 'Difícil']]]],
  barril: [['size', 'Jogadores', [[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']]], ['lives', 'Vidas', [[1, '1 (rápido)'], [2, '2'], [3, '3']]]],
  tubarao: [['size', 'Jogadores', [[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']]], ['lives', 'Vidas', [[1, '1 (rápido)'], [2, '2'], [3, '3']]], ['lv', 'Esperteza do bot', [['f', 'Fácil'], ['m', 'Médio'], ['d', 'Difícil']]]],
  leilao: [['size', 'Jogadores', [[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']]], ['lots', 'Lotes', [[6, '6 (rapidinho)'], [8, '8'], [10, '10 (longo)']]], ['lv', 'Esperteza do bot', [['f', 'Fácil'], ['m', 'Médio'], ['d', 'Difícil']]]],
  pescaria: [['size', 'Jogadores', [[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']]], ['time', 'Tempo', [[60, '1 minuto'], [90, '1min30'], [120, '2 minutos']]], ['lv', 'Pontaria do bot', [['f', 'Fácil'], ['m', 'Médio'], ['d', 'Difícil']]]],
  basquete: [['dur', 'Tempo', [[45, '45s'], [60, '1 minuto'], [90, '1min30']]], ['lv', 'Mira do bot', [['f', 'Fácil'], ['m', 'Médio'], ['d', 'Difícil']]]],
  forca: [['nivel', 'Dificuldade', [['facil', 'Fácil · 5 ♥, cenário e dica'], ['medio', 'Médio · 3 ♥, ajuda vaga'], ['dificil', 'Difícil · 2 ♥, enigma custa 1 parte']]], ['size', 'Jogadores', [[1, 'Só eu'], [2, '2'], [3, '3'], [4, '4']]], ['fases', 'Fases', [[10, '10 (rápida)'], [25, '25 (campanha inteira)']]]],
  velha: [['wins', 'Série', [[1, 'Rodada única'], [2, 'Quem fizer 2'], [3, 'Quem fizer 3']]], ['lv', 'Força do bot', [['f', 'Fácil'], ['m', 'Médio'], ['d', 'Difícil (não perde)']]]],
  go: [['size', 'Tabuleiro', [[9, '9×9 (rápido)'], [13, '13×13']]], ['lv', 'Força do bot', [['f', 'Fácil'], ['m', 'Médio'], ['d', 'Difícil']]]],
  maumau: [['target', 'Vence quem ganhar', [[1, '1 rodada'], [3, '3 rodadas'], [5, '5 rodadas']]]],
};
const TIMER = ['timer', 'Tempo por jogada', [[20, '20s'], [45, '45s'], [90, '90s'], [0, 'Sem limite']]];
const DUEL = new Set(['xadrez', 'damas', 'go', 'velha']);

function renderLobby(v) {
  const host = v.host;
  $('lobbyTitle').textContent = TITLES[v.game] + (v.offline ? ' · contra bots' : '');
  $('codeCard').hidden = v.offline;
  $('codeBig').innerHTML = [...v.code].map(c => `<span>${c}</span>`).join('');
  $('codeBig').setAttribute('aria-label', 'Código ' + [...v.code].join(' '));
  $('share').textContent = navigator.share ? 'Compartilhar convite' : 'Chamar no WhatsApp';
  $('codeHint').innerHTML = host
    ? 'Mande o código ou o link. Quem entrar senta no próximo lugar livre. <b>Deixe esta aba aberta:</b> o seu navegador é a mesa.'
    : 'Chame mais gente com o código. O anfitrião escolhe as regras e começa a partida.';
  const truco = v.game === 'truco', duo = truco || v.game === 'domino';
  const filled = v.seats.filter(Boolean).length;
  $('seatCount').textContent = `${filled}/${v.seats.length}`;
  $('seatList').innerHTML = v.seats.map((s, i) => {
    const teamTag = duo ? `<span class="tag">${i % 2 ? 'Dupla B' : 'Dupla A'}</span>` : '';
    if (!s) {
      const mine = v.me.seat !== i && !v.offline;
      return `<li class="seat empty"><span class="num">Lugar ${i + 1} · vago ${teamTag}</span><span class="acts">
        ${host ? `<button class="btn line small" data-bot="${i}">+ Bot</button>` : ''}
        ${mine ? `<button class="btn felt small" data-sitl="${i}">Sentar</button>` : ''}</span></li>`;
    }
    const tags = [s.me ? '<span class="tag me">Você</span>' : '', s.host ? '<span class="tag host">Anfitrião</span>' : '',
      s.bot ? '<span class="tag">Bot</span>' : '', s.away && !s.bot ? '<span class="tag away">ausente</span>' : '', teamTag].join('');
    const x = host && !s.me ? `<button class="x" data-rm="${i}" aria-label="${s.bot ? 'Remover bot' : 'Tirar da sala'} ${esc(s.name)}" title="${s.bot ? 'Remover bot' : 'Tirar da sala'}">×</button>` : '';
    return `<li class="seat${s.me ? ' mine' : ''}"><span class="av toonav">${v.game === 'truco' && s.bot ? `<b>${esc(initials(s.name))}</b>` : toon(lookOf(s))}</span>
      <span class="who"><b>${esc(s.name)}</b><span class="tags">${tags}</span></span>${x}</li>`;
  }).join('');
  const w = v.spectators;
  $('watchers').hidden = !w.length;
  $('watchers').textContent = w.length ? `Sem lugar: ${w.map(x => x.name + (x.me ? ' (você)' : '')).join(', ')}` : '';
  $('fillBots').hidden = !host || filled === v.seats.length;
  // regras
  // jogos com relógio próprio não usam o "tempo por jogada"
  const opts = [...OPTS[v.game], ...(v.offline || OWN_CLOCK.has(v.game) ? [] : [TIMER])];
  $('rulesWho').textContent = host ? 'você escolhe' : 'o anfitrião escolhe';
  const intro = truco
    ? `<p class="hint" style="margin:0 0 14px">Dois contra dois, parceiros frente a frente (lugares 1 e 3 contra 2 e 4). Até 15 pontos, manilhas fixas (Zap 4♣ › 7♥ › A♠ › 7♦), mão de 14 e mão de ferro. Tem sinal pro parceiro e muita zoeira.</p>`
    : v.game === 'palpite' ? `<p class="hint" style="margin:0 0 14px">Cada rodada todo mundo diz quantas vazas faz. Errou por 2? Perde 2 vidas. A soma dos palpites nunca pode fechar, alguém sempre se ferra. Na rodada de 1 carta, a sua fica na testa: você vê a de todo mundo, menos a sua.</p>`
    : v.game === 'ludo' ? `<p class="hint" style="margin:0 0 14px">Tire 1 ou 6 pra sair da base, ande com o dado e coma o peão do outro (menos nas casas com estrela). Tirou 6, comeu ou chegou em casa? Joga de novo. Ganha quem levar os 4 peões pra casa.</p>`
    : v.game === 'naval' ? `<p class="hint" style="margin:0 0 14px">Esconda sua frota, ache a do outro e afunde tudo primeiro. Acertou? Atira de novo. Errou? Passa a vez. Arraste os navios pra montar e toque num navio pra girar.</p>`
    : v.game === 'cidade' ? `<p class="hint" style="margin:0 0 14px">A cidade dorme e os papéis são secretos: assassinos matam de noite, o médico salva alguém e o xerife investiga. De dia todo mundo debate e vota em quem sai da cidade. Melhor com os amigos numa chamada de voz — e tem chat na mesa.</p>`
    : v.game === 'misterio' ? `<p class="hint" style="margin:0 0 14px">Alguém comeu o último pão de queijo! Um suspeito, um objeto e um cômodo estão escondidos no envelope. Na sua vez, dê um palpite: o próximo que tiver uma dessas cartas mostra só pra você. Anote no bloquinho e acuse quando tiver certeza — errou, tá fora!</p>`
    : v.game === 'magnata' ? `<p class="hint" style="margin:0 0 14px">Compre imóveis da cidade, cobre aluguel de quem cair neles e construa casinhas quando tiver o grupo inteiro da mesma cor. Cuidado com as Fofocas e com a Lagoa! Ganha quem sobrar ou o mais rico no fim das rodadas.</p>`
    : v.game === 'rabisco' ? `<p class="hint" style="margin:0 0 14px">Na sua vez, escolha uma palavra e desenhe (sem escrever!). Os outros chutam no chat: quem acerta primeiro ganha mais pontos, e quem desenha ganha por cada acerto. Com o tempo aparecem letras de dica. Os bots também desenham… do jeito deles.</p>`
    : v.game === 'stop' ? `<p class="hint" style="margin:0 0 14px">Sai uma letra e todo mundo preenche as categorias com palavras que começam com ela. Terminou tudo? Grite STOP! e os outros têm 3 segundos. Depois a mesa confere: resposta esquisita leva 👎 e, com mais da metade dos votos, não vale. Só você pensou? 10 pontos. Repetiu com alguém? 5.</p>`
    : v.game === 'duvido' ? `<p class="hint" style="margin:0 0 14px">Todas as cartas são distribuídas. Na sua vez, jogue de 1 a 4 cartas viradas dizendo que são do valor da vez (Ás, 2, 3… até o Rei, e volta). Pode mentir! Qualquer um pode gritar DUVIDO: se era mentira, quem jogou leva a pilha toda; se era verdade, quem duvidou leva. Ganha quem ficar sem cartas primeiro.</p>`
    : v.game === 'domino' ? `<p class="hint" style="margin:0 0 14px">Dois contra dois, parceiros frente a frente, 7 peças pra cada e sem monte. Na primeira mão abre quem tem a carroça de sena [6|6]. Não tem peça que encaixa? Passa. Bateu? Simples vale 1, carroça 2, lá e lô 3 e cruzada 4. Trancou? Ganha 1 a dupla com menos pintas na mão (empate: a próxima vale dobrado).</p>`
    : v.game === 'palito' ? `<p class="hint" style="margin:0 0 14px">Briga de bonecos de palito desenhada a nanquim: atravesse a cidade onda por onda, pegue armas, cumpra missões e encare o chefe Lâmina. Todo mundo joga ao mesmo tempo, cada um no seu aparelho, e ganha quem fizer mais pontos (vale a melhor tentativa). Celular: joystick na esquerda e botão de bater na direita. Computador: setas ou WASD e Espaço.</p>`
    : v.game === 'caxeta' ? `<p class="hint" style="margin:0 0 14px">Dois baralhos e 9 cartas pra cada. A vira define o curinga (o valor seguinte). Na sua vez, compre do monte ou pegue a do lixo e descarte uma. Forme trincas (mesmo valor, naipes diferentes) e sequências (mesmo naipe, em ordem; o Ás vale antes do 2 ou depois do Rei), com no máximo um curinga por jogo. Bateu quando todas as cartas formam jogos: quem não bateu perde 1 ponto, ou 2 se a batida for limpa, sem curinga. Zerou, tá fora!</p>`
    : v.game === 'xadrez' ? `<p class="hint" style="margin:0 0 14px">Xadrez de verdade, com roque, en passant, promoção e empates. As cores são sorteadas e trocam na revanche. Toque numa peça para ver os lances (ou arraste) e jogue contra um amigo ou contra o bot. Pode propor empate ou desistir a qualquer hora.</p>`
    : v.game === 'damas' ? `<p class="hint" style="margin:0 0 14px">Damas na regra brasileira: as brancas começam, a pedra anda uma casa pra frente e come pra frente e pra trás. Comer é obrigatório, e tem que comer o maior número de peças possível. Chegou na última fileira? Vira dama, que anda e come de longe. Ganha quem tomar todas as peças ou deixar o outro sem jogada.</p>`
    : v.game === 'penaltis' ? `<p class="hint" style="margin:0 0 14px">Um bate, o outro defende, e os papéis trocam a cada cobrança. Quem bate toca no gol pra mirar e para o medidor de força na faixa verde (força demais isola a bola). Quem defende toca onde vai pular. Ninguém vê a escolha do outro! Cinco pra cada e, se empatar, morte súbita.</p>`
    : v.game === 'barril' ? `<p class="hint" style="margin:0 0 14px">O Capitão Pato está escondido no barril. Na sua vez, enfie uma espada num furo — arraste pra girar o barril e toque no furo. Um furo secreto faz o pato pular lá de dentro: quem fizer ele pular perde uma vida. Quem sobrar por último vence.</p>`
    : v.game === 'leilao' ? `<p class="hint" style="margin:0 0 14px">Leilão de lotes misteriosos: mala perdida, baú da vovó, cofre, contêiner… Cada um começa com R$ 1.000. Todo mundo vê uma coisa pela fresta e cada um espia sozinho mais uma (pode ser diferente da dos outros). Tem 2 lupas pra espiar mais. Dê lances ao vivo: cada lance reinicia o <i>dou-lhe uma, dou-lhe duas…</i> — no três, vendido! Aí o lote abre: pode ter diamante, tralha ou até mico que custa dinheiro. Quem terminar com mais dinheiro ganha.</p>`
    : v.game === 'pescaria' ? `<p class="hint" style="margin:0 0 14px">O laguinho gira e os peixes abrem e fecham a boca. Todo mundo pesca ao mesmo tempo: toque num peixe e o anzol desce — se a boca estiver aberta quando ele chegar, o peixe é seu. Comum vale 1, dourado vale 3 (mas abre a boca bem rapidinho). Errou? Espera a linha voltar. Quem tiver mais pontos quando a buzina tocar ganha.</p>`
    : v.game === 'tubarao' ? `<p class="hint" style="margin:0 0 14px">Aperte os dentes do tubarão: um deles fecha a bocarra e quem apertar perde uma vida. Na sua vez aperte de 1 a 3 dentes. Cada dente a mais que o primeiro vale uma ⭐ de coragem, e uma ⭐ paga uma cutucada: antes de apertar, teste um dente e descubra — só você — se ele morde.</p>`
    : v.game === 'sinuca' ? `<p class="hint" style="margin:0 0 14px">Sinuca numa mesa 3D com física de verdade: a bola desliza e depois rola, o efeito pega na tabela e passa de uma bola pra outra. Arraste na mesa (ou toque onde quer mirar), escolha o efeito na bolinha branca e puxe o taco pra baixo pra dar força; dois dedos dão zoom. <b>Bola 8</b>: mate as suas e depois a 8, cantando a caçapa. <b>Bola 9</b>: bata sempre primeiro na menor; quem matar a 9 ganha. <b>Bola da vez</b>: cada bola vale o seu número e falta dá pontos pro outro.</p>`
    : v.game === 'basquete' ? `<p class="hint" style="margin:0 0 14px">Cada um tem a sua cesta e a sua bola, numa quadra de rua 3D. Arraste a bola pra cima e solte: o tamanho do arraste é a força e a inclinação é a mira. A cada cesta você vai pra um lugar mais longe. Quem fizer mais cestas no tempo ganha; empatou, tem prorrogação de 20 segundos. Três seguidas e a bola pega fogo!</p>`
    : v.game === 'forca' ? `<p class="hint" style="margin:0 0 14px">A forca desenhada a giz, fase após fase, com palavras cada vez maiores. Dá pra jogar sozinho ou em turma: todo mundo divide as vidas e cada um chuta uma letra na sua vez (acerto vale ponto pra quem chutou). 3 letras certas seguidas apagam uma parte do boneco, palavra sem nenhum erro dá +1 vida e quem passa da metade recupera 1 coração (menos no difícil). Enforcou? Perde uma vida e a fase troca de palavra.</p>`
    : v.game === 'velha' ? `<p class="hint" style="margin:0 0 14px">O jogo da velha de sempre, num tabuleiro 3D de chumbo que flutua e inclina quando você passa o dedo ou o mouse. Faça três em linha (reta ou diagonal) antes do outro. É uma série: quem começa troca a cada rodada e leva quem fizer o número de vitórias combinado. O bot no difícil não perde nunca, boa sorte!</p>`
    : v.game === 'go' ? `<p class="hint" style="margin:0 0 14px">O jogo de cercar do Japão. Cada um põe uma pedra por vez num cruzamento; pedra ou grupo sem liberdade (sem cruzamento vazio do lado) é capturado. Quando os dois passarem, conta pedras + território cercado. As pretas começam e as brancas ganham 6,5 de komi.</p>`
    : v.game === 'maumau' ? `<p class="hint" style="margin:0 0 14px">Descarte por naipe ou valor. 8 é curinga, 2 faz o próximo comprar 2 (acumula), Dama pula e Ás inverte. Ficou com 1 carta? Grite MAU-MAU! — se esquecer e alguém pegar, compra 2.</p>`
    : `<p class="hint" style="margin:0 0 14px">De 2 a 6 na mesa. Quem fica sem fichas sai; ganha quem limpar a mesa.</p>`;
  $('rules').innerHTML = intro + opts.map(([k, label, list]) => `<div class="opt"><span>${label}</span><div class="seg" role="group" aria-label="${label}">
    ${list.map(([val, txt]) => `<button data-set="${k}" data-val="${val}" aria-pressed="${String(v.settings[k]) === String(val)}" ${host ? '' : 'disabled'}>${txt}</button>`).join('')}
  </div></div>`).join('');
  // começar
  const need = duo ? v.seats.length : Math.min(2, v.seats.length);
  $('startBtn').hidden = !host;
  $('startBtn').disabled = filled < need;
  $('startBtn').textContent = filled < need ? (duo ? 'Complete os 4 lugares' : 'Precisa de 2 jogadores') : 'Começar partida';
  $('waitMsg').hidden = host;
  // trocar de jogo sem sair da sala (só o anfitrião)
  $('gamePickRow').hidden = !host;
  if (host) $('gamePick').value = v.game;
  renderNight(v);
  renderStage3d(v);
}

// ---------- palco 3D da sala de espera ----------
// Os bonecos de quem está na mesa, com as roupas do provador. Só carrega o 3D se o aparelho aguenta.
let stage3d = null, stage3dP = null, partied = 0;
// voltou de uma partida que acabou agora há pouco: festa no palco
function party(v) {
  const last = v.night?.games[0];
  if (!stage3d || !last || last.at <= partied || clock.toLocal(last.at) < Date.now() - 90000) return;
  partied = last.at;
  const clean = n => String(n || '').replace(/ 🤖$/, '');
  const won = v.seats.map((s, i) => (s && last.win.some(w => clean(w) === clean(s.name)) ? i : -1)).filter(i => i >= 0);
  stage3d.celebrate(won, last.win[0] === 'Empate' && last.win.length === 1);
}
function renderStage3d(v) {
  if (!hasWebGL()) return;
  $('stageCard').hidden = false;
  if (stage3d) { stage3d.update(v.seats, lookOf); party(v); return; }
  if (stage3dP) return;
  const p = stage3dP = import('./lobby3d.js').then(m => m.openLobby3d($('lobbyStage'))).then(st => {
    if (stage3dP !== p) { st?.close(); return; }
    stage3d = st;
    if (!st) { $('stageCard').hidden = true; return; }
    if (view?.status === 'lobby') { st.update(view.seats, lookOf); setTimeout(() => view?.status === 'lobby' && party(view), 400); }
  }).catch(() => { $('stageCard').hidden = true; if (stage3dP === p) stage3dP = null; });
}
function closeStage3d() {
  stage3d?.close(); stage3d = null; stage3dP = null;
  $('stageCard').hidden = true;
}

// ---------- placar da noite ----------
function renderNight(v) {
  const html = nightHtml(v.night, TITLES);
  const n = v.night?.games.length || 0;
  $('nightCard').hidden = !html;
  $('lobbyGrid').classList.toggle('has-night', !!html);
  $('nightCount').textContent = n ? `${n} ${n === 1 ? 'partida' : 'partidas'}` : '';
  if (html && $('nightBody').innerHTML !== html) $('nightBody').innerHTML = html;
  $('nightBtn').hidden = !html;
  if (!$('nightModal').hidden) $('nightModalBody').innerHTML = html || '<p class="hint">Ainda não acabou nenhuma partida.</p>';
}
// música de fundo (botão 🎵 no lobby e na barra do jogo)
function musicButtons() {
  document.querySelectorAll('[data-music]').forEach(b => {
    b.setAttribute('aria-pressed', String(music.on));
    b.setAttribute('aria-label', music.on ? 'Música ligada' : 'Música desligada');
  });
}
document.querySelectorAll('[data-music]').forEach(b => { b.onclick = () => { music.toggle(); musicButtons(); }; });
musicButtons();
$('gamePick').innerHTML = Object.entries(TITLES).map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('');
$('gamePick').addEventListener('change', e => send('game', { game: e.target.value }));
$('nightBtn').onclick = () => { $('nightModal').hidden = false; if (view) renderNight(view); $('nightClose').focus(); };
$('nightClose').onclick = () => { $('nightModal').hidden = true; };
$('nightModal').addEventListener('click', e => { if (e.target.id === 'nightModal') $('nightModal').hidden = true; });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('nightModal').hidden) $('nightModal').hidden = true; });

$('seatList').addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.bot) send('addBot', { seat: +t.dataset.bot });
  else if (t.dataset.sitl) send('sit', { seat: +t.dataset.sitl });
  else if (t.dataset.rm) {
    const s = view.seats[+t.dataset.rm];
    if (s.bot) return send('remove', { seat: +t.dataset.rm });
    confirmDialog({ title: `Tirar ${s.name}?`, text: 'Essa pessoa sai da sala e não consegue voltar com o mesmo convite.', yes: 'Tirar da sala', no: 'Deixar' })
      .then(ok => ok && send('remove', { seat: +t.dataset.rm }));
  }
});
$('rules').addEventListener('click', e => {
  const b = e.target.closest('[data-set]');
  if (b && !b.disabled) send('settings', { settings: { ...view.settings, [b.dataset.set]: isNaN(+b.dataset.val) ? b.dataset.val : +b.dataset.val } });
});
$('fillBots').onclick = () => send('fillBots');
$('startBtn').onclick = () => send('start');
$('copyLink').onclick = async () => {
  const url = `${location.origin}/?sala=${view.code}`;
  try { await navigator.clipboard.writeText(url); toast('Link copiado!'); }
  catch { prompt('Copie o link:', url); }
};
$('share').onclick = async () => {
  const url = `${location.origin}/?sala=${view.code}`;
  const text = `💎 Diamond Night: bora jogar ${SHARE_GAME[view.game]}? Sala ${view.code}`;
  if (navigator.share) { try { await navigator.share({ title: 'Diamond Night', text, url }); } catch { /* cancelado */ } return; }
  open(`https://wa.me/?text=${encodeURIComponent(`${text}: ${url}`)}`, '_blank', 'noopener');
};

// ---------- sair ----------
document.querySelectorAll('[data-leave]').forEach(b => {
  b.onclick = async () => {
    if (!view || !session) return teardown();
    const offline = view.offline;
    const text = offline ? 'A partida fica salva neste aparelho para continuar depois.'
      : session.isHost ? 'Você é o anfitrião: sair encerra a sala para todo mundo.'
      : view.status === 'lobby' ? 'Você libera seu lugar na mesa.' : 'Um bot assume seu lugar até o fim da partida.';
    if (!(await confirmDialog({ title: offline ? 'Sair da partida?' : 'Sair da sala?', text, yes: 'Sair', no: 'Ficar' }))) return;
    if (!offline && !session.isHost) store.del('mv_last_guest');
    teardown(offline);
  };
});

// ---------- menu ----------
function renderAvatars() {
  const mine = avatar === 'custom';
  $('avatars').innerHTML = (customLook ? `<button role="radio" class="custom" aria-checked="${mine}" data-av="custom" title="Seu personagem" aria-label="Seu personagem">${toon(customLook, mine ? 'laugh' : 'none')}</button>` : '')
    + LOOKS.map(l => `<button role="radio" aria-checked="${l.id === avatar}" data-av="${l.id}" title="${l.name}" aria-label="${l.name}">${toon(l.look, l.id === avatar ? 'laugh' : 'none')}</button>`).join('')
    + `<button class="make" data-edit title="Montar meu personagem" aria-label="Montar meu personagem">✏️<small>${customLook ? 'Editar' : 'Criar'}</small></button>`;
}
async function editLook() {
  const base = customLook || (LOOKS.find(l => l.id === avatar) || LOOKS[0]).look;
  const look = await openEditor(base);
  if (!look) return;
  customLook = look; avatar = 'custom';
  store.set('mv_look', look); store.set('mv_av', avatar);
  renderAvatars();
  if (session) send('look', { av: look });
  toast('Personagem salvo! 💎');
}
$('avatars').addEventListener('click', e => {
  if (e.target.closest('[data-edit]')) { editLook(); return; }
  const b = e.target.closest('[data-av]');
  if (!b) return;
  avatar = b.dataset.av; store.set('mv_av', avatar); renderAvatars();
});
$('editLook').addEventListener('click', editLook);
function renderMenu() {
  renderAvatars();
  document.querySelectorAll('.game-tile').forEach(t => t.setAttribute('aria-pressed', t.dataset.game === selected));
  $('pickedName').textContent = document.querySelector(`.game-tile[data-game="${selected}"] .tile-text b`)?.textContent || TITLES[selected] || '';
  $('quickBtn').hidden = !QUICK.has(selected);
  const out = [];
  const off = store.get('mv_offline');
  if (off?.room && off.room.status === 'playing') out.push(`<button class="btn line" data-resume="offline">Continuar ${TITLES[off.room.game] || 'a partida'} contra os bots</button>`);
  const h = store.get('mv_host');
  if (h?.room && Date.now() - h.t < 12 * 3600e3) out.push(`<button class="btn line" data-resume="host">Reabrir sua sala ${esc(h.code)}</button>`);
  const g = store.get('mv_last_guest');
  if (g?.code && Date.now() - g.t < 12 * 3600e3 && g.code !== h?.code) out.push(`<button class="btn line" data-resume="guest">Voltar para a sala ${esc(g.code)}</button>`);
  $('resume').innerHTML = out.join('');
}
document.querySelectorAll('.game-tile').forEach(t => {
  t.onclick = () => { selected = t.dataset.game; store.set('mv_game', selected); renderMenu(); };
});

// a tela do menu fica parada; só a lista de jogos rola. As abas levam direto a cada categoria.
const gamesBox = $('games');
const cats = [...gamesBox.querySelectorAll('.cat')];
const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
$('cats').innerHTML = cats.map((h, i) => `<button type="button" data-cat="${i}">${esc(h.textContent.trim())}</button>`).join('');
$('cats').addEventListener('click', e => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  gamesBox.scrollTo({ top: +b.dataset.cat ? cats[b.dataset.cat].offsetTop - 8 : 0, behavior: smooth() });
});
function markCat() {
  const top = gamesBox.scrollTop + 40;
  const end = gamesBox.scrollTop + gamesBox.clientHeight >= gamesBox.scrollHeight - 4;
  let cur = 0;
  cats.forEach((h, i) => { if (h.offsetTop <= top) cur = i; });
  if (end) cur = cats.length - 1;
  const c = $('cats');
  c.querySelectorAll('button').forEach((b, i) => {
    if (b.getAttribute('aria-current') === String(i === cur)) return;
    b.setAttribute('aria-current', String(i === cur));
    // aba fora da vista (celular): rola a fileira de abas até ela
    if (i === cur && (b.offsetLeft < c.scrollLeft || b.offsetLeft + b.offsetWidth > c.scrollLeft + c.clientWidth)) c.scrollTo({ left: b.offsetLeft - 8, behavior: smooth() });
  });
}
let catRaf = 0;
gamesBox.addEventListener('scroll', () => { if (!catRaf) catRaf = requestAnimationFrame(() => { catRaf = 0; markCat(); }); }, { passive: true });
// mostra o jogo escolhido na lista (ao voltar pro menu ele pode estar lá embaixo)
function showPicked(behavior = 'auto') {
  const t = gamesBox.querySelector('.game-tile[aria-pressed="true"]');
  if (!t || !gamesBox.clientHeight) return;
  const top = t.offsetTop, bottom = top + t.offsetHeight;
  if (top < gamesBox.scrollTop + 8 || bottom > gamesBox.scrollTop + gamesBox.clientHeight - 24) {
    gamesBox.scrollTo({ top: Math.max(0, top - (gamesBox.clientHeight - t.offsetHeight) / 2), behavior });
  }
  markCat();
}
$('picked').onclick = () => showPicked(smooth());
$('create').onclick = () => { if (needNick()) createOnline(selected); };
$('solo').onclick = () => { if (needNick()) createOffline(selected); };
$('quickBtn').onclick = () => { if (needNick()) quickMatch(selected); };
$('joinForm').onsubmit = e => { e.preventDefault(); if (needNick()) joinOnline($('code').value); };
$('code').oninput = () => { $('code').value = normCode($('code').value); };
$('resume').addEventListener('click', e => {
  const b = e.target.closest('[data-resume]');
  if (!b) return;
  const k = b.dataset.resume;
  if (k === 'offline') {
    const s = store.get('mv_offline');
    attach(new HostSession({ room: s.room, pid: s.pid, token: s.token, online: false }));
    session.changed(true);
  } else if (k === 'host') resumeHost(store.get('mv_host'));
  else if (needNick()) joinOnline(store.get('mv_last_guest').code);
});

// ---------- início ----------
if (new URLSearchParams(location.search).has('debug')) window.__mv = () => session; // só para testes
function boot() {
  applyCam();
  $('nick').value = store.get('mv_nick') || '';
  renderMenu();
  const code = normCode(new URLSearchParams(location.search).get('sala'));
  if (code.length === 4) {
    const h = store.get('mv_host');
    if (h?.code === code && h.room) return resumeHost(h);
    $('code').value = code;
    show('menu');
    if (nick()) return joinOnline(code);
    $('invite').hidden = false;
    $('invite').textContent = `Você foi chamado para a sala ${code}. Escolha um apelido e toque em Entrar.`;
    $('nick').focus();
    return;
  }
  show('menu');
}
boot();

// ---- app instalável (PWA): funciona no Android, iPhone, Windows, Mac e Linux ----
if ('serviceWorker' in navigator && !/[?&]nosw\b/.test(location.search)) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('installBtn').hidden = false; });
addEventListener('appinstalled', () => { installEvt = null; $('installBtn').hidden = true; toast('App instalado! Procure o diamante na tela inicial 💎'); });
if (isIOS && !standalone) $('installBtn').hidden = false;
$('installBtn').addEventListener('click', async () => {
  if (installEvt) { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; $('installBtn').hidden = true; }
  else if (isIOS) toast('No iPhone/iPad: toque em Compartilhar ⬆️ e depois em "Adicionar à Tela de Início"');
  else toast('Abra o menu do navegador e escolha "Instalar app" ou "Adicionar à tela inicial"');
});
