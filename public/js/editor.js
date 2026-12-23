// Editor de personagem: monta o boneco peça por peça, com prévia ao vivo.
// openEditor(look) → Promise<look | null> (null = cancelou).
import { toon } from './toons.js';
import { PARTS, cleanLook, randomLook, fitOf } from '../lib/cast.js';
import { esc } from './ui.js';

const TABS = [['pele', 'Pele'], ['cabelo', 'Cabelo'], ['chapeu', 'Chapéu'], ['rosto', 'Rosto'], ['roupa', 'Roupa'], ['provador', 'Provador']];
// peças do provador: título e ícone de cada opção
const FIT_UI = [['top', 'Em cima', 'topc'], ['jacket', 'Por cima', 'jacketc'], ['bottom', 'Embaixo', 'bottomc'], ['shoes', 'Nos pés', 'shoesc']];
const FIT_ICON = { tee: '👕', shirt: '👔', tank: '🎽', hoodie: '🧶', '': '🚫', jacket: '🧥', blazer: '🤵', pants: '👖', shorts: '🩳', skirt: '👗', sneakers: '👟', shoes: '👞', boots: '🥾' };
const FACES = ['laugh', 'smug', 'shock', 'shout', 'love', 'sad', 'none'];
const EYE_KEYS = PARTS.eyes.map(e => e[0]).filter(Boolean);

let dlg = null;
function ensure() {
  if (dlg) return dlg;
  dlg = document.createElement('dialog');
  dlg.className = 'dialog look-ed';
  dlg.innerHTML = `<div class="le-head"><h2>Monte seu personagem</h2><button class="le-x" data-close aria-label="Fechar">✕</button></div>
    <div class="le-top"><button class="le-prev" id="lePrev" aria-label="Testar expressões"></button>
      <div class="le-side"><button class="btn line small" id="leRand">🎲 Sortear</button><button class="btn line small" id="leFace">😄 Testar caras</button></div></div>
    <div class="le-tabs" role="tablist">${TABS.map(([id, n], k) => `<button role="tab" data-tab="${id}" aria-selected="${k === 0}">${n}</button>`).join('')}</div>
    <div class="le-stage" id="leStage" hidden></div>
    <div class="le-body" id="leBody"></div>
    <div class="row center le-foot"><button class="btn line" data-close>Cancelar</button><button class="btn gold" id="leSave">Salvar personagem</button></div>`;
  document.body.append(dlg);
  return dlg;
}

const sw = (k, v, cur) => `<button class="le-sw${cur === v ? ' on' : ''}" data-k="${k}" data-v="${v}" style="--c:${v}" aria-label="${v}"></button>`;
const chip = (attrs, label, on, look) => `<button class="le-chip${on ? ' on' : ''}" ${attrs}>${look ? `<span class="mini">${toon(look)}</span>` : ''}<span>${esc(label)}</span></button>`;

export function openEditor(start) {
  const d = ensure();
  let L = cleanLook(start) || randomLook();
  let acc = L.tie || L.scarf || L.stripe || L.band || PARTS.colors[0];
  let tab = 'pele', face = 'none', faceK = 0;
  let stage = null, stageP = null; // palco 3D, aberto só na aba do provador
  const q = id => d.querySelector('#' + id);

  function body() {
    if (tab === 'pele') return `<h3>Cor da pele</h3><div class="le-row">${PARTS.skins.map(c => sw('skin', c, L.skin)).join('')}</div>`;
    if (tab === 'cabelo') return `<h3>Estilo</h3><div class="le-grid">${PARTS.hairs.map(([id, n]) => chip(`data-hair="${id}"`, n, L.hair === id, { ...L, hair: id, hat: '' })).join('')}</div>
      <h3>Cor do cabelo</h3><div class="le-row">${PARTS.hairColors.map(c => sw('hc', c, L.hc)).join('')}</div>`;
    if (tab === 'chapeu') return `<h3>Na cabeça</h3><div class="le-grid">${PARTS.hats.map(([id, n]) => chip(`data-hat="${id}"`, n, (L.hat || '') === id, { ...L, hat: id })).join('')}</div>
      <h3>Cor do chapéu</h3><div class="le-row">${PARTS.colors.map(c => sw('hatc', c, L.hatc || '#e63946')).join('')}</div>`;
    if (tab === 'provador') {
      const F = fitOf(L);
      return FIT_UI.map(([k, title, ck]) => `<h3>${title}</h3><div class="le-grid fit">${PARTS.fit[k].map(([id, n]) => chip(`data-fit="${k}" data-fv="${id}"`, `${FIT_ICON[id] || ''} ${n}`, F[k] === id, null)).join('')}</div>`
        + (k === 'jacket' && !F.jacket ? '' : `<div class="le-row">${PARTS.cloth.map(c => sw('fit:' + ck, c, F[ck])).join('')}</div>`)).join('');
    }
    if (tab === 'rosto') return `<h3>Nos olhos</h3><div class="le-grid">${PARTS.eyes.map(([id, n]) => chip(`data-eye="${id}"`, n, id ? !!L[id] : !EYE_KEYS.some(k => L[k]), null)).join('')}</div>
      <h3>Detalhes</h3><div class="le-grid">${PARTS.face.map(([id, n]) => chip(`data-flag="${id}"`, n, !!L[id], null)).join('')}</div>`;
    return `<h3>Cor da roupa</h3><div class="le-row">${PARTS.colors.map(c => sw('shirt', c, L.shirt)).join('')}</div>
      <h3>Acessórios</h3><div class="le-grid">${PARTS.outfit.map(([id, n, col]) => chip(`data-out="${id}" data-col="${col ? 1 : ''}"`, n, !!L[id], null)).join('')}</div>
      <h3>Cor dos acessórios</h3><div class="le-row">${PARTS.colors.map(c => sw('acc', c, acc)).join('')}</div>`;
  }
  function show3d() {
    const el = q('leStage'), on = tab === 'provador';
    el.hidden = !on; d.querySelector('.le-top').hidden = on;
    if (on && !stageP) {
      el.innerHTML = '<p class="le-wait">Montando o boneco…</p>';
      stageP = import('./provador.js').then(m => m.openStage(el)).then(s => { stage = s; s.set(L); return s; })
        .catch(e => { el.innerHTML = `<p class="le-wait">${esc(e.message || 'Não deu para mostrar o 3D neste aparelho.')}</p>`; });
    } else if (on) stage?.set(L);
    else closeStage();
  }
  function closeStage() {
    if (!stageP) return;
    const p = stageP; stageP = null; stage = null;
    p.then(s => s?.close());
  }
  function render() {
    q('lePrev').innerHTML = toon(L, face);
    show3d();
    d.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
    q('leBody').innerHTML = body();
  }

  return new Promise(done => {
    const onClick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.close != null) { finish(null); return; }
      if (b.id === 'leSave') { finish(cleanLook(L)); return; }
      if (b.id === 'leRand') { L = randomLook(); acc = L.tie || L.scarf || L.stripe || L.band || acc; face = 'laugh'; }
      else if (b.id === 'leFace' || b.id === 'lePrev') { face = FACES[faceK++ % FACES.length]; }
      else if (b.dataset.tab) tab = b.dataset.tab;
      else if (b.dataset.k) {
        const k = b.dataset.k, v = b.dataset.v;
        if (k.startsWith('fit:')) { L.fit = { ...fitOf(L), [k.slice(4)]: v }; }
        else if (k === 'acc') { acc = v; for (const [id, , col] of PARTS.outfit) if (col && L[id]) L[id] = v; }
        else L[k] = v;
      } else if (b.dataset.fit) { L.fit = { ...fitOf(L), [b.dataset.fit]: b.dataset.fv }; }
      else if (b.dataset.hair != null) { L.hair = b.dataset.hair; }
      else if (b.dataset.hat != null) { L.hat = b.dataset.hat; if (L.hat && !L.hatc) L.hatc = '#e63946'; }
      else if (b.dataset.eye != null) { EYE_KEYS.forEach(k => delete L[k]); if (b.dataset.eye) L[b.dataset.eye] = 1; }
      else if (b.dataset.flag) { const k = b.dataset.flag; if (L[k]) delete L[k]; else L[k] = 1; }
      else if (b.dataset.out) { const k = b.dataset.out; if (L[k]) delete L[k]; else L[k] = b.dataset.col ? acc : 1; }
      else return;
      render();
    };
    const onCancel = e => { e.preventDefault(); finish(null); };
    function finish(v) {
      d.removeEventListener('click', onClick); d.removeEventListener('cancel', onCancel);
      closeStage(); q('leStage').hidden = true; d.querySelector('.le-top').hidden = false;
      d.close(); done(v);
    }
    d.addEventListener('click', onClick);
    d.addEventListener('cancel', onCancel);
    render();
    d.showModal();
  });
}
