// A turma do Diamond Night: personagens dos bots, visuais para humanos e bordões.
// Dados puros: o anfitrião usa para escolher falas; a tela usa para desenhar as caras.

const pick = a => a[Math.random() * a.length | 0];

// look: skin, hair (estilo), hc (cor do cabelo), shirt, e acessórios opcionais.
// voice: índice 0..4 do sintetizador (0 normal, 1 grave, 2 bem grave, 3 agudo, 4 velhinho).
export const CAST = {
  neide: { name: 'Dona Neide', voice: 3, look: { skin: '#f3cfa8', hair: 'bun', hc: '#e4e0da', shirt: '#9b59b6', glasses: 1, pearls: 1 } },
  ze: { name: 'Zé Blefe', voice: 1, look: { skin: '#c98b5a', hair: 'cap', hc: '#2b1a10', cap: '#e63946', shirt: '#1d3557', stache: 1, chain: 1 } },
  ruth: { name: 'Tia Ruth', voice: 3, look: { skin: '#e8b48c', hair: 'curly', hc: '#7a3b1d', shirt: '#2a9d8f', earrings: 1, lipstick: 1 } },
  ademar: { name: 'Seu Ademar', voice: 4, look: { skin: '#f0c39a', hair: 'bald', hc: '#bdb6ad', shirt: '#f4a261', glasses: 1, stache: 1 } },
  bia: { name: 'Bia Fichinha', voice: 3, look: { skin: '#8d5a3b', hair: 'bob', hc: '#ff5fa2', shirt: '#22223b', phones: 1 } },
  lima: { name: 'Doutor Lima', voice: 1, look: { skin: '#f1d2b6', hair: 'slick', hc: '#1b1b1b', shirt: '#f8f9fa', tie: '#c1121f', glasses: 1 } },
  pave: { name: 'Tio do Pavê', voice: 0, look: { skin: '#e0ac7e', hair: 'messy', hc: '#5b3a1e', shirt: '#ffb703', beard: 1, flower: 1 } },
  juju: { name: 'Juju Boleira', voice: 3, look: { skin: '#a86b45', hair: 'puff', hc: '#1b0f0a', shirt: '#ffd60a', band: '#2a9d8f', stripe: '#2a9d8f' } },
  quinzinho: { name: 'Padre Quinzinho', voice: 4, look: { skin: '#f0c39a', hair: 'bald', hc: '#9a9086', shirt: '#1b1b1b', tie: '#f8f9fa', glasses: 1 } },
};

// Visuais que os humanos podem escolher no menu.
export const LOOKS = [
  { id: 'malandro', name: 'Malandro', look: { skin: '#d9a273', hair: 'cap', hc: '#2b1a10', cap: '#3a86ff', shirt: '#ffbe0b', chain: 1 } },
  { id: 'cachos', name: 'Cachinhos', look: { skin: '#a86b45', hair: 'curly', hc: '#1b0f0a', shirt: '#ff006e', earrings: 1 } },
  { id: 'tiozao', name: 'Tiozão', look: { skin: '#f0c39a', hair: 'bald', hc: '#8d7f73', shirt: '#2a9d8f', stache: 1, shades: 1 } },
  { id: 'roqueira', name: 'Roqueira', look: { skin: '#f3cfa8', hair: 'bob', hc: '#7b2cbf', shirt: '#111111', phones: 1 } },
  { id: 'nerd', name: 'Nerd', look: { skin: '#e8b48c', hair: 'messy', hc: '#3d2817', shirt: '#4361ee', glasses: 1, tie: '#ffd60a' } },
  { id: 'boleiro', name: 'Boleiro', look: { skin: '#6f4428', hair: 'puff', hc: '#120a06', shirt: '#38b000', band: '#ffffff', stripe: '#ffd60a' } },
];
export const lookById = id => (LOOKS.find(l => l.id === id) || LOOKS[0]);

// ---- Editor de personagem ----
// Peças que o jogador pode escolher. Tudo que chega de outro jogador passa por cleanLook():
// só cores #rrggbb, estilos conhecidos e liga/desliga — nada de texto livre vai parar no SVG.
export const PARTS = {
  skins: ['#ffe0c4', '#f3cfa8', '#e8b48c', '#d9a273', '#c98b5a', '#a86b45', '#8d5a3b', '#6f4428', '#4a2c1a', '#9be564', '#8ecae6', '#cdb4db'],
  hairs: [['bald', 'Careca'], ['buzz', 'Raspado'], ['slick', 'Lambido'], ['messy', 'Bagunçado'], ['spiky', 'Espetado'], ['mohawk', 'Moicano'], ['bob', 'Chanel'], ['long', 'Comprido'], ['pony', 'Rabo de cavalo'], ['braids', 'Tranças'], ['curly', 'Cacheado'], ['puff', 'Coque alto'], ['afro', 'Black power'], ['bun', 'Coque de vó']],
  hairColors: ['#1b0f0a', '#3d2817', '#5b3a1e', '#7a3b1d', '#b5651d', '#e9c46a', '#e4e0da', '#8d7f73', '#ff5fa2', '#7b2cbf', '#3a86ff', '#38b000', '#e63946', '#ff9f1c'],
  hats: [['', 'Nenhum'], ['cap', 'Boné'], ['beanie', 'Gorro'], ['straw', 'Chapéu de palha'], ['cowboy', 'Caubói'], ['crown', 'Coroa'], ['party', 'Festa'], ['chef', 'Cozinheiro'], ['halo', 'Auréola'], ['horns', 'Chifrinhos']],
  colors: ['#e63946', '#ff9f1c', '#ffd60a', '#38b000', '#2a9d8f', '#4cc9f0', '#3a86ff', '#4361ee', '#7b2cbf', '#ff5fa2', '#f8f9fa', '#111111', '#8d5a3b', '#f4a261'],
  eyes: [['', 'Nada'], ['glasses', 'Óculos'], ['shades', 'Óculos escuros'], ['monocle', 'Monóculo'], ['patch', 'Tapa-olho']],
  face: [['stache', 'Bigode'], ['beard', 'Barba'], ['goatee', 'Cavanhaque'], ['freckles', 'Sardas'], ['nose', 'Nariz de palhaço'], ['lipstick', 'Batom'], ['earrings', 'Brincos']],
  outfit: [['tie', 'Gravata', 1], ['scarf', 'Cachecol', 1], ['stripe', 'Listra', 1], ['band', 'Faixa na testa', 1], ['chain', 'Corrente'], ['pearls', 'Colar de pérolas'], ['flower', 'Florido'], ['phones', 'Fone de ouvido']],
};
// Roupas do boneco 3D (provador): peça → opções [id, nome]. Cores livres (cloth = paleta sugerida).
PARTS.fit = {
  top: [['tee', 'Camiseta'], ['shirt', 'Camisa'], ['tank', 'Regata'], ['hoodie', 'Moletom']],
  jacket: [['', 'Sem jaqueta'], ['jacket', 'Jaqueta'], ['blazer', 'Blazer']],
  bottom: [['pants', 'Calça'], ['shorts', 'Bermuda'], ['skirt', 'Saia']],
  shoes: [['sneakers', 'Tênis'], ['shoes', 'Sapato'], ['boots', 'Bota']],
};
PARTS.cloth = ['#f8f9fa', '#111111', '#2b2d42', '#2f3e66', '#3a5a9a', '#6b705c', '#c2b280', '#5c3a21', '#e63946', '#ff9f1c', '#ffd60a', '#38b000', '#2a9d8f', '#4cc9f0', '#4361ee', '#7b2cbf', '#ff5fa2', '#9b59b6'];
const HEX = /^#[0-9a-f]{6}$/i;
// roupa padrão a partir do personagem 2D (a camiseta herda a cor da roupa do avatar)
export function fitOf(look = {}) {
  const f = look.fit || {};
  return {
    top: f.top || (look.tie ? 'shirt' : 'tee'), topc: f.topc || look.shirt || '#4361ee',
    jacket: f.jacket ?? '', jacketc: f.jacketc || '#2b2d42',
    bottom: f.bottom || 'pants', bottomc: f.bottomc || '#2f3e66',
    shoes: f.shoes || 'sneakers', shoesc: f.shoesc || '#f8f9fa',
  };
}
function cleanFit(f) {
  if (!f || typeof f !== 'object') return null;
  const out = {};
  for (const [k, opts] of Object.entries(PARTS.fit)) {
    if (typeof f[k] === 'string' && opts.some(o => o[0] === f[k])) out[k] = f[k];
    if (HEX.test(f[k + 'c'])) out[k + 'c'] = f[k + 'c'];
  }
  return Object.keys(out).length ? out : null;
}
const FLAGS = ['glasses', 'shades', 'monocle', 'patch', 'stache', 'beard', 'goatee', 'freckles', 'nose', 'lipstick', 'earrings', 'chain', 'pearls', 'flower', 'phones'];
const COLOR_KEYS = ['cap', 'hatc', 'tie', 'scarf', 'stripe', 'band'];
const HAIR_IDS = [...PARTS.hairs.map(h => h[0]), 'cap'];
const HAT_IDS = PARTS.hats.map(h => h[0]);
export function cleanLook(o) {
  if (!o || typeof o !== 'object') return null;
  const L = {
    skin: HEX.test(o.skin) ? o.skin : PARTS.skins[2],
    hair: HAIR_IDS.includes(o.hair) ? o.hair : 'messy',
    hc: HEX.test(o.hc) ? o.hc : PARTS.hairColors[1],
    shirt: HEX.test(o.shirt) ? o.shirt : PARTS.colors[6],
  };
  if (HAT_IDS.includes(o.hat) && o.hat) L.hat = o.hat;
  for (const k of COLOR_KEYS) if (HEX.test(o[k])) L[k] = o[k];
  for (const k of FLAGS) if (o[k]) L[k] = 1;
  const fit = cleanFit(o.fit); if (fit) L.fit = fit;
  return L;
}
// av: id de um visual pronto, ou um personagem montado (objeto).
export const cleanAv = av => (av && typeof av === 'object' ? cleanLook(av) : LOOKS.some(l => l.id === av) ? av : LOOKS[0].id);
export function randomLook() {
  const p = a => a[Math.random() * a.length | 0];
  const L = { skin: p(PARTS.skins.slice(0, 9)), hair: p(PARTS.hairs)[0], hc: p(PARTS.hairColors), shirt: p(PARTS.colors) };
  if (Math.random() < 0.45) { L.hat = p(PARTS.hats.slice(1))[0]; L.hatc = p(PARTS.colors); }
  const eye = p(PARTS.eyes)[0]; if (eye && Math.random() < 0.6) L[eye] = 1;
  for (const [k] of PARTS.face) if (Math.random() < 0.18) L[k] = 1;
  for (const [k, , col] of PARTS.outfit) if (Math.random() < 0.16) L[k] = col ? p(PARTS.colors) : 1;
  L.fit = { top: p(PARTS.fit.top)[0], topc: L.shirt, bottom: p(PARTS.fit.bottom)[0], bottomc: p(PARTS.cloth), shoes: p(PARTS.fit.shoes)[0], shoesc: p(PARTS.cloth) };
  if (Math.random() < 0.35) { L.fit.jacket = p(PARTS.fit.jacket.slice(1))[0]; L.fit.jacketc = p(PARTS.cloth); }
  return cleanLook(L);
}

// Bordões por situação. {a} = alvo.
// Falas curtas, do jeito que se fala numa mesa de verdade. O jeitão de cada personagem aparece
// de vez em quando (não toda hora — piada repetida cansa).
const L = {
  hello: {
    _: ['Boa noite, gente!', 'Bora jogar.', 'Opa, cheguei.', 'E aí, pessoal?', 'Vamos nessa.'],
    neide: ['Boa noite, meus amores!'], ze: ['Hoje eu vim pra ganhar.'], pave: ['Boa noite! Trouxe as piadas.'],
    ademar: ['Boa noite, rapaziada.'], bia: ['Bora!'], lima: ['Boa noite a todos.'], ruth: ['Oi, gente!'], juju: ['Bora que bora!'],
  },
  win: {
    _: ['Boa!', 'Isso!', 'Essa foi minha.', 'Aí sim.', 'Vem!'],
    neide: ['Ai, ganhei!', 'A vó ainda joga, viu?'], ze: ['Falei que dava.'], pave: ['Hoje tá bom, hein?'],
    ademar: ['Experiência, meu filho.'], bia: ['Ez.'], lima: ['Como eu calculei.'], ruth: ['Ah, eu mereci essa!'], juju: ['Golaço!'],
  },
  lose: {
    _: ['Ah, não…', 'Putz.', 'Essa doeu.', 'Faz parte.', 'Pô…'],
    neide: ['Ai, minha pressão…'], ze: ['Próxima é minha.'], pave: ['Bom, ninguém é perfeito.'], ademar: ['Ô, meu Deus…'],
    bia: ['Mano…'], lima: ['Era improvável, mas aconteceu.'], ruth: ['Ah, gente, não!'], juju: ['Ah, juiz!'],
  },
  bluff: {
    _: ['Aumento.', 'Vai pagar?', 'Hmm, tô bem.'],
    ze: ['Pode pagar, pode…'], neide: ['A vó tá com coisa boa.'], bia: ['Tá com medo?'],
  },
  allin: {
    _: ['Tudo!', 'Vou com tudo.', 'All-in.'],
    ze: ['Tudo. Vai encarar?'], neide: ['Ai, vou com tudo!'], bia: ['Vai tudo!'],
  },
  bust: {
    _: ['Quebrei.', 'Acabou pra mim.', 'Fui.'],
    neide: ['Vou fazer um cafezinho.'], ze: ['Eu volto.'], ademar: ['Bom, vou assistir.'],
  },
  hit: {
    _: ['Ai!', 'Ei!', 'Pô, sério?', 'Isso dói!'],
    neide: ['Ai, meu cabelo!'], ze: ['Vai ter volta.'], ademar: ['Na minha idade?'], bia: ['Ei!'], juju: ['Falta!'],
  },
  love: { _: ['Ai, que fofo!', 'Obrigado!', 'Ah, valeu!'] },
  oops: {
    _: ['Ops…', 'Ih, essa eu não queria.', 'Ai, não era pra fazer.'],
    neide: ['Ai, desculpa!'],
  },
  bet0: { _: ['Zero.', 'Nenhuma.', 'Essa eu passo.'] },
  betHi: { _: ['Faço todas.', 'Vou buscar todas.', 'Hoje dá.'] },
  forehead: { _: ['Que carta é essa?', 'Tão rindo de quê?', 'Hmm…'] },
  maumau: { _: ['Mau-mau!', 'Mau-mau!', 'Última!'] },
  caught: { _: ['Esqueceu! Compra!', 'Peguei! Compra duas.', 'Não falou mau-mau!'] },
  plus2: { _: ['Compra duas.', 'Toma duas.', 'Mais duas.'] },
  skip: { _: ['Pula!', 'Passou a vez.'] },
  reverse: { _: ['Volta!', 'Inverte.'] },
  wild: { _: ['Curinga.', 'Troca o naipe.'] },
  doubt: {
    _: ['Duvido!', 'Duvido. Mostra.', 'Hmm, duvido.', 'Vira aí!'],
    neide: ['Ai, duvido!'], ze: ['Duvido. Isso é blefe.'], lima: ['Duvido.'], bia: ['Sus. Duvido.'],
  },
  liar: { _: ['Mentiroso!', 'Eu sabia!', 'Pegou!', 'Leva tudo!'] },
  honest: { _: ['Era verdade!', 'Duvidou errado.', 'Pode levar.'] },
  pile: { _: ['Ai, a pilha toda…', 'Putz.', 'Lá vem carta…'], neide: ['Ai, quanta carta!'] },
  // tabuleiro
  check: { _: ['Xeque.', 'Xeque!', 'Olha o rei aí.'] },
  crown: { _: ['Dama!', 'Virou dama.', 'Agora eu tenho dama.'] },
  // dominó
  knock: { _: ['Passo.', 'Toc toc.', 'Não tenho.'], neide: ['Passo, meu filho.'] },
  slam: {
    _: ['Bati!', 'Batida!', 'Bati, conta aí.'],
    ademar: ['Bati!'], neide: ['Bati, gente!'],
  },
  // caxeta
  gift: { _: ['Essa eu quero!', 'Opa, valeu!', 'Vou levar.'], neide: ['Essa a vó aproveita!'] },
  out: { _: ['Tô fora.', 'Acabou pra mim.', 'Fui.'] },
  carroca: { _: ['Carroça!', 'Lá vai a carroça.'] },
  lock: { _: ['Trancou!', 'Fechou o jogo.'] },
  partner: { _: ['Boa, parceiro!', 'Isso!', 'Boa!', 'Tamo junto.'], juju: ['Tabelinha!'] },
  // brinquedos (barril, tubarão, pescaria)
  risk: { _: ['Ai, ai…', 'Vai essa.', 'Seja o que Deus quiser.', 'Tô suando.'], neide: ['Ai, meu coração!'], ze: ['Tô tranquilo. Juro.'] },
  phew: { _: ['Ufa!', 'Passou.', 'Tô vivo.'], ademar: ['Ainda não foi dessa vez.'] },
  popped: { _: ['Ah, não!', 'Logo eu?', 'Que susto!'], ze: ['Isso foi armação.'], neide: ['Quase morri do coração!'] },
  brave: { _: ['Mais um.', 'Vou de novo.', 'Coragem!'] },
  fish: { _: ['Peguei!', 'Esse é meu.', 'Fisgou!'], ademar: ['No meu tempo era maior.'] },
  gold: { _: ['Dourado!', 'Esse vale ouro.'], bia: ['Brilhou!'] },
  // leilão
  bid: { _: ['Dou mais!', 'Cubro.', 'É meu!', 'Mais dez!', 'Tô dentro.'], neide: ['A vó cobre!'], ze: ['Sei o que tem aí dentro…'], lima: ['Ainda está barato.'], bia: ['Bora!'] },
  sold: { _: ['Arrematei!', 'Levei!', 'É meu!'], ademar: ['Negócio fechado.'], neide: ['Ai, comprei!'] },
  treasure: { _: ['Tirei a sorte grande!', 'Olha isso!', 'Valeu cada centavo!'], ze: ['Eu sabia.'], lima: ['Exatamente como previsto.'], neide: ['A vó tá rica!'] },
  junk: { _: ['Só tralha…', 'Paguei caro nisso?', 'Me enganaram!'], ze: ['Foi estratégia.'], ademar: ['No meu tempo isso valia.'], neide: ['Ai, meu dinheiro!'] },
  pass: { _: ['Pode levar.', 'Tá caro.', 'Não vale isso.', 'Passo.'], lima: ['Acima do meu limite.'], ademar: ['Muito caro, meu filho.'] },
};

// Não repete a última fala do mesmo tipo de cada personagem.
const lastSaid = new Map();
export function say(ch, kind, tgtName) {
  const set = L[kind] || L.hello;
  const pool = (set[ch] && Math.random() < 0.35) ? set[ch] : set._;
  const key = `${ch}:${kind}`;
  let line = pick(pool);
  if (pool.length > 1 && line === lastSaid.get(key)) line = pick(pool.filter(x => x !== line));
  lastSaid.set(key, line);
  return line.replace('{a}', tgtName || 'você');
}

// Bot desconhecido no CAST (ex.: humano que saiu e virou bot) usa uma voz neutra.
export const voiceOf = ch => (CAST[ch] ? CAST[ch].voice : 0);
export const lookOf = (seat) => {
  if (seat?.ch && CAST[seat.ch]) return CAST[seat.ch].look;
  const av = seat?.av;
  if (av && typeof av === 'object') return cleanLook(av);
  return av ? lookById(av).look : LOOKS[0].look;
};

export const THROWABLES = [
  { id: 'tomate', e: '🍅', name: 'Tomate' },
  { id: 'chinelo', e: '🩴', name: 'Chinelo' },
  { id: 'ovo', e: '🥚', name: 'Ovo' },
  { id: 'paodequeijo', e: '🧀', name: 'Pão de queijo' },
  { id: 'rosa', e: '🌹', name: 'Rosa' },
  { id: 'beijo', e: '💋', name: 'Beijo' },
];
