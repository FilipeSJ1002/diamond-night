// Trilha de fundo gerada na hora com Web Audio — nenhum arquivo de música, funciona offline e em qualquer sistema.
// Três climas: bossa de boteco (cartas), forró pé de serra (tabuleiro e festa) e suspense (Cidade Dorme e Mistério).
// Começa desligada; o botão 🎵 liga e a escolha fica salva no aparelho.
const KEY = 'cp-musica';
let on = false;
try { on = localStorage.getItem(KEY) === '1'; } catch { /* sem armazenamento */ }

const hz = m => 440 * 2 ** ((m - 69) / 12);
const STYLES = {
  bossa: {
    bpm: 92,
    // acordes (voicing) + baixo, um por compasso: Dm7 G7 Cmaj7 A7 · Em7 A7 Dm7 G7
    bars: [[[53, 57, 60, 64], 50], [[53, 59, 64, 67], 43], [[52, 59, 62, 67], 48], [[55, 58, 61, 64], 45],
      [[55, 59, 62, 64], 52], [[55, 58, 61, 64], 45], [[53, 57, 60, 64], 50], [[53, 59, 64, 67], 43]],
    scale: [60, 62, 64, 67, 69, 72, 74, 76, 79],
  },
  forro: {
    bpm: 118,
    // G G7 C D7 (mixolídio de sanfona)
    bars: [[[55, 59, 62], 43], [[53, 59, 62, 65], 43], [[52, 55, 60], 48], [[54, 57, 60, 62], 50]],
    scale: [67, 69, 71, 72, 74, 76, 77, 79],
  },
  noite: {
    bpm: 70,
    // Am F Dm E7
    bars: [[[57, 60, 64], 45], [[57, 60, 65], 41], [[57, 62, 65], 50], [[56, 59, 62, 64], 52]],
    scale: [69, 72, 74, 76, 79, 81],
  },
};
const STYLE_OF = { poker: 'bossa', truco: 'bossa', palpite: 'bossa', maumau: 'bossa', duvido: 'bossa', caxeta: 'bossa', domino: 'bossa', magnata: 'forro', ludo: 'forro', naval: 'forro', rabisco: 'forro', stop: 'forro', cidade: 'noite', misterio: 'noite', palito: 'calado', xadrez: 'noite', damas: 'bossa', go: 'noite', velha: 'forro', forca: 'bossa', basquete: 'forro', penaltis: 'forro', sinuca: 'bossa', barril: 'forro', tubarao: 'forro', pescaria: 'forro', leilao: 'bossa' }; // o Palito Fúria tem trilha própria

let AC = null, out = null, noise = null, timer = null, step = 0, nextT = 0, style = 'bossa', lastMel = 64;
function ctx() {
  if (AC) return AC;
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  const comp = AC.createDynamicsCompressor();
  out = AC.createGain(); out.gain.value = 0.55;
  out.connect(comp).connect(AC.destination);
  noise = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return AC;
}

function env(g, t, a, hold, rel, v) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + a);
  g.gain.setValueAtTime(v, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
}
function tone(t, f, { type = 'sine', a = 0.01, hold = 0, rel = 0.3, v = 0.05, lp = 0, vib = 0, detune = 0 } = {}) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.value = f; o.detune.value = detune;
  let n = o;
  if (lp) { const fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); n = fl; }
  if (vib) { const l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = 5.2; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + a + hold + rel + 0.05); }
  env(g, t, a, hold, rel, v);
  n.connect(g).connect(out);
  o.start(t); o.stop(t + a + hold + rel + 0.05);
}
function hiss(t, { dur = 0.04, v = 0.03, hp = 6000, bp = 0, q = 1 } = {}) {
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noise; f.type = bp ? 'bandpass' : 'highpass'; f.frequency.value = bp || hp; f.Q.value = q;
  env(g, t, 0.002, 0, dur, v);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}
function kick(t, v = 0.22, f0 = 110) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
  env(g, t, 0.004, 0, 0.18, v);
  o.connect(g).connect(out); o.start(t); o.stop(t + 0.25);
}
// melodia: anda pela escala perto da nota anterior, preferindo notas do acorde
function melody(S, chord) {
  const near = S.scale.filter(m => Math.abs(m - lastMel) <= 5);
  const pool = near.length ? near : S.scale;
  const inChord = pool.filter(m => chord.some(c => (c - m) % 12 === 0));
  const src = inChord.length && Math.random() < 0.6 ? inChord : pool;
  const pick = src[Math.random() * src.length | 0];
  lastMel = pick;
  return pick;
}

function play(t, k) {
  const S = STYLES[style], sp = 60 / S.bpm / 4; // duração de uma semicolcheia
  const bar = Math.floor(k / 16) % S.bars.length, s = k % 16, [chord, root] = S.bars[bar];
  if (style === 'bossa') {
    if ([0, 3, 6, 10, 13].includes(s)) chord.forEach(m => { tone(t, hz(m), { type: 'sine', rel: sp * 2.6, v: 0.028 }); tone(t, hz(m + 12), { type: 'triangle', rel: sp * 1.4, v: 0.006 }); });
    if (s === 0 || s === 8) tone(t, hz(root - 12), { type: 'triangle', hold: sp * 2, rel: sp * 2, v: 0.12, lp: 600 });
    if (s === 6 || s === 14) tone(t, hz(root - 12 + 7), { type: 'triangle', hold: sp, rel: sp * 2, v: 0.09, lp: 600 });
    hiss(t, { v: s % 4 === 2 ? 0.022 : 0.011, dur: 0.035 });
    if ([0, 3, 6, 10, 12].includes(s) && bar % 2 === 0 || [2, 4, 8, 11].includes(s) && bar % 2 === 1) hiss(t, { bp: 1800, q: 6, v: 0.05, dur: 0.03 });
    if (s === 0 || s === 8) kick(t, 0.12, 90);
    if (s % 2 === 0 && Math.random() < 0.28) tone(t, hz(melody(S, chord)), { a: 0.04, hold: sp, rel: sp * 3, v: 0.03, vib: 3 });
  } else if (style === 'forro') {
    if ([2, 6, 10, 14].includes(s)) chord.forEach(m => { tone(t, hz(m), { type: 'sawtooth', rel: sp * 0.9, v: 0.012, lp: 1500 }); tone(t, hz(m), { type: 'sawtooth', rel: sp * 0.9, v: 0.009, lp: 1500, detune: 9 }); });
    if ([0, 3, 8, 11].includes(s)) { kick(t, s % 8 === 0 ? 0.2 : 0.13, 100); tone(t, hz(root - 12 + (s % 8 === 3 ? 7 : 0)), { type: 'triangle', hold: sp, rel: sp * 1.5, v: 0.11, lp: 700 }); }
    if (s === 4 || s === 12) hiss(t, { bp: 2500, q: 2, v: 0.05, dur: 0.05 });
    // triângulo: fechado e aberto nos contratempos
    tone(t, 4200, { rel: s % 4 === 2 ? 0.16 : 0.03, v: s % 4 === 2 ? 0.012 : 0.006 }); tone(t, 5350, { rel: s % 4 === 2 ? 0.14 : 0.025, v: 0.004 });
    if (s % 2 === 0 && Math.random() < 0.32) tone(t, hz(melody(S, chord)), { type: 'square', a: 0.01, hold: sp * 0.6, rel: sp, v: 0.012, lp: 2200 });
  } else {
    if (s === 0) chord.forEach(m => tone(t, hz(m), { type: 'triangle', a: sp * 4, hold: sp * 8, rel: sp * 4, v: 0.02, lp: 1200 }));
    if (s === 0 || s === 8) tone(t, hz(root - 12), { type: 'sine', a: 0.05, hold: sp * 5, rel: sp * 3, v: 0.12 });
    if (s % 4 === 0) hiss(t, { bp: 3200, q: 8, v: 0.02, dur: 0.02 }); // tique-taque
    if (s % 2 === 0 && Math.random() < 0.18) tone(t, hz(melody(S, chord) + 12), { a: 0.005, rel: 1.4, v: 0.022 });
  }
}

let level = 0.55;
function pump() {
  if (!AC) return;
  // com o chat de voz ligado a música fica baixinha pra não atrapalhar a conversa
  const want = document.body.classList.contains('has-voice') ? 0.22 : 0.55;
  if (want !== level) { level = want; out.gain.setTargetAtTime(level, AC.currentTime, 0.4); }
  const ahead = AC.currentTime + 0.25;
  if (nextT < AC.currentTime) nextT = AC.currentTime + 0.05;
  if (style === 'calado') { nextT = ahead; return; }
  while (nextT < ahead) {
    play(nextT, step);
    step++;
    nextT += 60 / STYLES[style].bpm / 4;
  }
}
function start() {
  if (!ctx()) return;
  if (AC.state === 'suspended') AC.resume().catch(() => {});
  out.gain.cancelScheduledValues(AC.currentTime);
  out.gain.setTargetAtTime(level, AC.currentTime, 0.3);
  if (!timer) { nextT = AC.currentTime + 0.1; timer = setInterval(pump, 90); }
}
function stop() {
  if (!AC) return;
  out.gain.setTargetAtTime(0.0001, AC.currentTime, 0.15);
  clearInterval(timer); timer = null;
}

export const music = {
  get on() { return on; },
  toggle() {
    on = !on;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* sem armazenamento */ }
    if (on) start(); else stop();
    return on;
  },
  // troca o clima conforme o jogo (menu e lobby ficam na bossa)
  setGame(game) {
    const st = STYLE_OF[game] || 'bossa';
    if (st === style) return;
    style = st; step = 0; lastMel = STYLES[st] ? STYLES[st].scale[2] : 64;
  },
};
// navegadores só deixam tocar som depois de um toque: se estava ligada, começa no primeiro toque
const kick0 = () => { if (on) start(); removeEventListener('pointerdown', kick0); removeEventListener('keydown', kick0); };
addEventListener('pointerdown', kick0); addEventListener('keydown', kick0);
document.addEventListener('visibilitychange', () => {
  if (!AC) return;
  if (document.hidden) AC.suspend().catch(() => {});
  else if (on) AC.resume().catch(() => {});
});
