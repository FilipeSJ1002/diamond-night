// Animações do boneco 3D (doll3d.js): parado respirando + gestos curtos que entram e saem suaves.
// const a = animator(doll); a.play('dance'); a.tick(tSegundos, dt) a cada quadro.
// Gestos: wave, cheer, dance, clap, sad, shock, laugh, think, hop.

export const MOVES = {
  wave: { dur: 2.4, name: 'Acenar', icon: '👋' },
  cheer: { dur: 2.2, name: 'Comemorar', icon: '🎉' },
  dance: { dur: 4.2, name: 'Dançar', icon: '💃' },
  clap: { dur: 2.2, name: 'Aplaudir', icon: '👏' },
  laugh: { dur: 2.4, name: 'Rir', icon: '😂' },
  shock: { dur: 1.8, name: 'Susto', icon: '😱' },
  sad: { dur: 3.0, name: 'Triste', icon: '😢' },
  think: { dur: 2.8, name: 'Pensar', icon: '🤔' },
  hop: { dur: 0.6, name: 'Pulinho', icon: '⬆️' },
};
// gestos que dá para escolher na tela (o pulinho é só reação)
export const EMOTES = ['wave', 'cheer', 'dance', 'clap', 'laugh', 'shock', 'sad', 'think'];

// frase rápida → gesto do boneco de quem mandou
const BY_PHRASE = {
  'Boa!': 'clap', 'Bem jogado!': 'clap', 'Que jogada!': 'clap', 'Mandou bem!': 'clap', 'Boa partida!': 'clap', '👏': 'clap',
  'Kkkkk': 'laugh', 'Tá com medo?': 'laugh', 'Chora!': 'laugh', '😂': 'laugh',
  'Sorte, hein?': 'think', 'Calma aí!': 'think', 'Que nada!': 'think', '🤔': 'think', '👀': 'think',
  'Ih, rapaz…': 'sad', 'Quase!': 'sad', 'Nãooo!': 'sad', 'Foi mal!': 'sad', '😴': 'sad',
  'Eita!': 'shock', 'Uau!': 'shock', '😱': 'shock', '😡': 'shock',
  'Oi, gente!': 'wave', 'Já volto': 'wave', '👋': 'wave',
  'Valeu!': 'cheer', 'Bora!': 'cheer', 'Mais uma?': 'cheer', '🍀': 'cheer',
  'Tranquilo!': 'dance', '🔥': 'dance', '🦆': 'dance', '😎': 'dance', 'Vai logo!': 'clap',
};
export const moveForPhrase = text => BY_PHRASE[text] || 'hop';

const ease = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const S = Math.sin;

export function animator(doll) {
  const P = doll.userData.parts, rest = doll.userData.rest;
  const seed = Math.random() * 6;
  let cur = null, t0 = 0, loops = 1, now = 0;
  const reset = () => { for (const [o, r] of rest) { o.position.copy(r.p); o.rotation.copy(r.r); o.scale.copy(r.s); } P.mouthO.visible = false; P.mouth.visible = true; };
  const eyes = (sy, sx = 1) => { for (const e of P.eyes) { const r = rest.get(e).s; e.scale.set(r.x * sx, r.y * sy, r.z); } for (const e of P.shines) e.visible = sy > 0.5; };
  const brows = dy => { for (const b of P.brows) b.position.y = rest.get(b).p.y + dy; };
  return {
    play(name, n = 1) { if (MOVES[name]) { cur = name; t0 = now; loops = n; } },
    get playing() { return cur; },
    tick(t) {
      now = t;
      reset();
      const ph = t + seed;
      // parado: respira, balança e olha em volta
      doll.position.y = 0; doll.rotation.set(0, 0, 0);
      P.upper.rotation.z = S(ph * 1.3) * 0.02; P.upper.scale.y = 1 + S(ph * 2.1) * 0.008;
      P.head.rotation.z += S(ph * 0.9) * 0.06; P.head.rotation.y += S(ph * 0.6) * 0.15;
      P.left.rotation.z = -0.05 - S(ph * 1.3) * 0.03; P.right.rotation.z = 0.05 + S(ph * 1.3) * 0.03;
      // piscar de vez em quando
      if ((ph * 0.37) % 1 < 0.025) eyes(0.15);
      if (!cur) return;
      const M = MOVES[cur], el = t - t0, total = M.dur * loops;
      if (el >= total) { cur = null; return; }
      const k = (el % M.dur) / M.dur, x = el; // k: 0..1 dentro do gesto; x: segundos desde o começo
      const w = ease(Math.min(el, total - el) / 0.3); // entra e sai suave
      const L = P.left.rotation, R = P.right.rotation, U = P.upper.rotation, H = P.head.rotation;
      const mix = (o, k2, v) => { o[k2] = o[k2] * (1 - w) + v * w; };
      switch (cur) {
        case 'hop':
          doll.position.y = S(k * Math.PI) * 0.5;
          break;
        case 'wave':
          mix(R, 'z', 2.5 + S(x * 14) * 0.35);
          mix(H, 'z', 0.12);
          break;
        case 'cheer': {
          const pump = S(x * 9) * 0.25;
          mix(L, 'z', -2.0 - pump); mix(R, 'z', 2.0 + pump);
          doll.position.y = Math.abs(S(x * 4.5)) * 0.45 * w;
          mix(H, 'x', -0.2); eyes(1 - 0.75 * w); brows(0.05 * w);
          break;
        }
        case 'dance': {
          const b = x * 2 * Math.PI * 1.1; // ~1,1 batida por segundo
          doll.position.y = Math.abs(S(b)) * 0.16 * w;
          doll.rotation.y = S(b * 0.5) * 0.45 * w;
          mix(U, 'z', S(b) * 0.16); mix(H, 'z', -S(b) * 0.18);
          mix(L, 'z', -0.5 - (1 + S(b)) * 0.95); mix(R, 'z', 0.5 + (1 - S(b)) * 0.95);
          mix(L, 'x', -0.4); mix(R, 'x', -0.4);
          eyes(1 - 0.7 * w);
          break;
        }
        case 'clap': {
          const c = (S(x * 16) + 1) / 2; // 0 = palmas juntas
          mix(L, 'x', -1.25); mix(R, 'x', -1.25);
          mix(L, 'z', 0.18 + c * 0.4); mix(R, 'z', -0.18 - c * 0.4);
          mix(H, 'x', -0.08); eyes(1 - 0.6 * w);
          break;
        }
        case 'laugh': {
          const sh = S(x * 22) * 0.06;
          mix(U, 'x', -0.12 + sh); mix(H, 'x', -0.25 + sh);
          mix(L, 'x', -0.7); mix(R, 'x', -0.7); mix(L, 'z', 0.55); mix(R, 'z', -0.55);
          doll.position.y = Math.abs(S(x * 11)) * 0.06 * w;
          eyes(1 - 0.8 * w); brows(0.06 * w);
          break;
        }
        case 'shock': {
          const jump = el < 0.45 ? S(el / 0.45 * Math.PI) * 0.4 : 0;
          doll.position.y = jump;
          mix(L, 'z', -1.4); mix(R, 'z', 1.4); mix(L, 'x', -0.5); mix(R, 'x', -0.5);
          mix(U, 'x', -0.12); mix(H, 'x', -0.18);
          eyes(1 + 0.4 * w, 1 + 0.25 * w); brows(0.1 * w);
          if (w > 0.4) { P.mouth.visible = false; P.mouthO.visible = true; }
          break;
        }
        case 'sad':
          mix(U, 'x', 0.2); mix(H, 'x', 0.28); mix(H, 'y', S(x * 1.5) * 0.25);
          mix(L, 'x', -0.15); mix(R, 'x', -0.15); mix(L, 'z', 0.08); mix(R, 'z', -0.08);
          P.upper.scale.y *= 1 - 0.04 * w;
          eyes(1 - 0.35 * w); brows(-0.04 * w);
          if (w > 0.4) P.mouth.rotation.z = 0, P.mouth.position.y -= 0.12; // boca virada para baixo
          break;
        case 'think':
          mix(R, 'x', -1.9); mix(R, 'z', -0.55);
          mix(L, 'x', -0.6); mix(L, 'z', 0.5);
          mix(H, 'z', 0.18); mix(H, 'x', -0.1); mix(H, 'y', S(x * 0.8) * 0.2);
          brows(0.05 * w);
          break;
      }
    },
  };
}
