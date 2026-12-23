// Caras de desenho animado (SVG) para a turma do Diamond Night.
// toon(look, expressão) → string SVG. Expressões: none, laugh, sad, shout, smug, shock, hit, love.
// Estilo: cabeça grande com contorno escuro, olhos com íris e brilho, sombra suave e cabelo com volume.
const DK = '#2a1a10';
const OL = `stroke="${DK}" stroke-width="2.1" stroke-linejoin="round"`;
const st = (w = 2.6, c = DK) => `stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;

// mistura duas cores hex (t=0 → a, t=1 → b)
function mix(a, b, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(/^#[0-9a-f]{6}$/i.test(a) ? a : '#888888'), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const dark = (c, t = 0.22) => mix(c, '#000000', t);
const light = (c, t = 0.3) => mix(c, '#ffffff', t);
const lum = c => { const v = [1, 3, 5].map(i => parseInt((c || '#888888').slice(i, i + 2), 16)); return (v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11) / 255; };

// ---------- olhos ----------
function eyes(e, L) {
  const iris = L.iris || '#5a3620';
  const open = (x, k = 1) => {
    const rx = 5.4 * k, ry = 6.3 * k, ir = k > 1.05 ? 2.6 : 3.7;
    return `<ellipse cx="${x}" cy="47" rx="${rx}" ry="${ry}" fill="#fff" ${OL} stroke-width="1.7"/>`
      + `<circle cx="${x + 0.5}" cy="48" r="${ir}" fill="${iris}"/><circle cx="${x + 0.5}" cy="48" r="${ir * 0.5}" fill="${DK}"/>`
      + `<circle cx="${x + 1.9}" cy="46.2" r="${k > 1.05 ? 1 : 1.35}" fill="#fff"/><circle cx="${x - 0.8}" cy="49.6" r=".6" fill="#fff"/>`;
  };
  const happy = x => `<path d="M${x - 5.2} 49.5q5.2-7 10.4 0" ${st(2.9)}/>`;
  const X = x => `<path d="M${x - 3.8} 43.4l7.6 7.6M${x + 3.8} 43.4l-7.6 7.6" ${st(3)}/>`;
  const heart = x => `<path d="M${x} 53l-6-6a3.6 3.6 0 0 1 6-4.6a3.6 3.6 0 0 1 6 4.6z" fill="#ff3b5c" ${OL} stroke-width="1.5"/><circle cx="${x - 2.6}" cy="44.6" r="1.1" fill="#fff9"/>`;
  const lid = x => `${open(x)}<path d="M${x - 6.2} 40v6.4q6.2-2.2 12.4 0V40z" fill="${L.skin}"/><path d="M${x - 5.6} 46.4q5.6-2 11.2 0" ${st(2.4)}/>`;
  const sad = x => `${open(x, 0.95)}<path d="M${x - 6} 40.5v4.2q6 -3 12 1V40.5z" fill="${L.skin}"/><path d="M${x - 5.4} 44.8q5.4-2.6 10.8 1" ${st(1.9)}/>`;
  const f = { laugh: happy, hit: X, love: heart, smug: lid, sad, shock: x => open(x, 1.12), shout: x => open(x, 1.08) }[e] || (x => open(x));
  let s = f(39) + f(61);
  if (e === 'sad') s += `<path d="M65 54q2.6 5.5 0 7.6q-2.6-2.1 0-7.6z" fill="#7ec8ff" ${OL} stroke-width="1"/>`;
  return `<g class="eyes">${s}</g>`;
}
function brows(e, L) {
  const d = {
    sad: 'M33 39.5q5-3 10-5.2M57 34.3q5 2.2 10 5.2', shout: 'M33 35.6l10 4.4M67 35.6l-10 4.4', shock: 'M33 35q5-4.6 10-2.6M57 32.4q5-2 10 2.6',
    smug: 'M33 38.6q5-1.4 10 0M57 35.6q5-3.6 10-1.2', hit: 'M33 37.6q5 2 10 0M57 37.6q5-2 10 0', love: 'M33 37q5-3.6 10-1.4M57 35.6q5-2.2 10 1.4',
    laugh: 'M33 37q5-4 10-1.6M57 35.4q5-2.4 10 1.6',
  }[e] || 'M33 37.6q5-3.4 10-1.4M57 36.2q5-2 10 1.4';
  const c = lum(L.hc) > 0.72 ? dark(L.hc, 0.42) : lum(L.hc) > 0.45 ? dark(L.hc, 0.35) : mix(L.hc, DK, 0.35);
  return `<path d="${d}" ${st(3.4, c)}/>`;
}
function mouth(e, L) {
  const lip = L.lipstick ? '#d0153a' : DK;
  const tongue = '#ff6b81';
  return {
    laugh: `<path d="M39.5 60q10.5 15 21 0z" fill="#5a1620" ${OL}/><path d="M41 60.6h18v2.4q-9 2-18 0z" fill="#fff"/><path d="M44.5 67.6q5.5-4 11 0q-5.5 3-11 0z" fill="${tongue}"/>${L.lipstick ? `<path d="M39.5 60q10.5 15 21 0" ${st(2, lip)}/>` : ''}`,
    sad: `<path d="M42.5 66.5q7.5-6.5 15 0" ${st(2.6, lip)}/>`,
    shout: `<ellipse cx="50" cy="65" rx="7.4" ry="8.4" fill="#5a1620" ${OL}/><path d="M44.4 60.4h11.2q-.6 2.2-5.6 2.4q-5-.2-5.6-2.4z" fill="#fff"/><ellipse cx="50" cy="69.2" rx="4.4" ry="2.8" fill="${tongue}"/>`,
    smug: `<path d="M42 63q9 3.6 15.4-4" ${st(2.6, lip)}/><path d="M56.2 58.2l2.6 1.6" ${st(2, lip)}/>`,
    shock: `<ellipse cx="50" cy="65.4" rx="4" ry="5" fill="#5a1620" ${OL} stroke-width="1.8"/>`,
    hit: `<path d="M41.5 64.5q2.1-3 4.2 0t4.2 0t4.2 0t4.2 0" ${st(2.3)}/>`,
    love: `<path d="M46.6 62.4q3.4-3.4 3.4 0q0 3-3.2 3q3.2 0 3.2 3q0 3.4-3.4 0" ${st(2.5, L.lipstick ? lip : DK)}/>`,
  }[e] || (L.lipstick
    ? `<path d="M41 60.6q9 9.4 18 0q-9 3.2-18 0z" fill="${lip}" ${OL} stroke-width="1.4"/>`
    : `<path d="M41 60.4q9 9 18 0" ${st(2.6)}/><path d="M42.6 62.3q7.4 4.4 14.8 0" stroke="#ffffff00"/>`);
}

// ---------- cabelo ----------
function hairBack(L) {
  const c = L.hc, d = dark(c, 0.18), o = OL;
  switch (L.hair) {
    case 'bob': return `<path d="M19 48q-2-36 31-36t31 36q1 16-4 24q-6 5-11-1V52H34v19q-5 6-11 1q-5-8-4-24z" fill="${c}" ${o}/>`;
    case 'long': return `<path d="M20 46q-2-34 30-34t30 34l2 44q-8 7-16 0l-2-32H36l-2 32q-8 7-16 0z" fill="${c}" ${o}/><path d="M24 62q0 14-2 24M76 62q0 14 2 24" ${st(1.4, d)}/>`;
    case 'puff': return `<circle cx="50" cy="12" r="14.5" fill="${c}" ${o}/><path d="M42 6q5-4 12-2" ${st(1.6, light(c, 0.25))}/>`;
    case 'bun': return `<circle cx="50" cy="13" r="10" fill="${c}" ${o}/><path d="M44 10q5-4 11-1" ${st(1.4, light(c, 0.3))}/>`;
    case 'curly': return [[24, 34], [29, 22], [39, 14], [50, 11], [61, 14], [71, 22], [76, 34], [22, 47], [78, 47], [23, 59], [77, 59]]
      .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i > 6 ? 7.4 : 9.6}" fill="${c}" ${o}/>`).join('');
    case 'pony': return `<path d="M70 24q24 0 20 30q-2 16-12 24q4-20-6-34z" fill="${c}" ${o}/><path d="M79 34q5 10 1 26" ${st(1.4, d)}/><rect x="68" y="22" width="9" height="7" rx="3" fill="#ff5fa2" ${o} stroke-width="1.6" transform="rotate(20 72 25)"/>`;
    case 'afro': return `<path d="M50 3c10 0 13 3 19 6s11 8 13 15 2 12 1 18-1 11-6 16-11 6-15 4H38c-4 2-10 1-15-4s-5-10-6-16-1-11 1-18 7-12 13-15 9-6 19-6z" fill="${c}" ${o}/><path d="M30 18q4-5 9-7M70 14q5 3 8 9M22 38q0-5 2-9" ${st(1.4, light(c, 0.2))}/>`;
    case 'braids': {
      let s = '';
      for (const x of [25, 75]) for (let i = 0; i < 6; i++) s += `<ellipse cx="${x + (x < 50 ? -1 : 1) * (i % 2)}" cy="${48 + i * 7}" rx="5.2" ry="4.6" fill="${c}" ${o} stroke-width="1.7"/>`;
      return s + `<rect x="20.5" y="88" width="8" height="5" rx="2" fill="#ffd60a" ${o} stroke-width="1.4"/><rect x="71.5" y="88" width="8" height="5" rx="2" fill="#ffd60a" ${o} stroke-width="1.4"/>`;
    }
    default: return '';
  }
}
function hairFront(L) {
  const c = L.hc, o = OL, sh = light(c, lum(c) > 0.6 ? 0.45 : 0.28), d = dark(c, 0.2);
  const shine = p => `<path d="${p}" ${st(1.8, sh)} opacity=".8"/>`;
  // penteado pra trás (base de vários estilos)
  const back = `<path d="M23 47q-3-32 27-32t27 32q-2-13-11-18q-8-4-16-4t-16 4q-9 5-11 18z" fill="${c}" ${o}/>`;
  switch (L.hair) {
    case 'bun': return `${back}${shine('M38 20q6-2 12-2')}<path d="M40 22q10-3 20 0" ${st(1.2, d)}/>`;
    case 'puff': return `${back}${shine('M36 22q7-3 14-3')}`;
    case 'pony': return `<path d="M23 47q-3-32 27-32t27 32q-3-12-12-16q-14 6-30-2q-8 6-12 18z" fill="${c}" ${o}/>${shine('M40 20q8-2 16 0')}`;
    case 'long': case 'braids': return `<path d="M23 48q-3-33 27-33t27 33q-4-15-14-20q-7-3-13-3q-6 0-13 3q-10 5-14 20z" fill="${c}" ${o}/><path d="M50 16v9" ${st(1.4, d)}/>${shine('M36 22q5-3 10-4')}`;
    case 'bob': return `<path d="M23 46q-2-31 27-31t27 31q-1-7-4-11q-7 2-11-1q-6 3-12 0q-6 3-12 1q-4 2-11-1q-3 5-4 12z" fill="${c}" ${o}/>${shine('M36 21q7-3 14-3')}`;
    case 'slick': return `<path d="M22 46q-3-32 28-32t28 32q-3-13-14-19q-14 6-36 4q-4 5-6 15z" fill="${c}" ${o}/><path d="M42 18q12-2 22 4M38 24q10 0 22-1" ${st(1.4, sh)}/>`;
    case 'messy': return `<path d="M22 47l1-18 6 4 1-12 7 6 3-12 6 9 5-11 5 10 6-9 2 12 7-5v12l6-2-2 16q-6-12-16-14q-8 4-12 0q-6 4-12 0q-10 2-14 14z" fill="${c}" ${o}/>`;
    case 'spiky': return `<path d="M22 46l-4-18 9 5-1-15 9 8 3-16 7 12 5-15 5 15 7-12 3 16 9-8-1 15 9-5-4 18q-9-12-28-12t-28 12z" fill="${c}" ${o}/>`;
    case 'mohawk': return `<path d="M24.5 44q-1-25 25.5-25t25.5 25q-6-14-25.5-14t-25.5 14z" fill="${c}" opacity=".45"/><path d="M42 30l-5-24 7 5 2-11 4 9 4-9 2 11 7-5-5 24q-8-3-16 0z" fill="${c}" ${o}/>`;
    case 'buzz': return `<path d="M24.6 44q-1.6-26 25.4-26t25.4 26q-6-12-25.4-12t-25.4 12z" fill="${c}" opacity=".8" ${o} stroke-opacity=".5"/>`;
    case 'curly': return [[30, 30], [38, 25], [47, 23], [56, 24], [64, 26], [71, 31]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="${c}" ${o}/>`).join('')
      + `<path d="M36 22q3-2 6 0M54 21q3-2 6 0" ${st(1.3, sh)}/>`;
    case 'afro': return `<path d="M25 42q1-18 25-18t25 18q-8-9-25-9t-25 9z" fill="${c}"/>`;
    case 'cap': return `<path d="M24 38q-1 10 1 14M76 38q1 10-1 14" ${st(4.6, c)}/>`;
    case 'bald': return `<ellipse cx="41" cy="26" rx="8" ry="3.6" fill="#ffffff55" transform="rotate(-20 41 26)"/><path d="M24.6 50q-2-8 2-14M75.4 50q2-8-2-14" ${st(5, c)}/>`;
    default: return '';
  }
}

// ---------- detalhes ----------
function extras(L, e) {
  let s = '';
  if (L.phones) s += `<path d="M20 50q0-38 30-38t30 38" ${st(4.6, '#2b2d42')}/><rect x="15" y="42" width="11" height="17" rx="5" fill="#ff5fa2" ${OL}/><rect x="74" y="42" width="11" height="17" rx="5" fill="#ff5fa2" ${OL}/>`;
  if (L.band) s += `<path d="M23.6 37q26-11 52.8 0v5.4q-26.4-10.6-52.8 0z" fill="${L.band}" ${OL} stroke-width="1.6"/>`;
  if (L.glasses) s += `<g><circle cx="39" cy="47" r="8.4" fill="#ffffff2a" ${OL} stroke-width="2.3"/><circle cx="61" cy="47" r="8.4" fill="#ffffff2a" ${OL} stroke-width="2.3"/><path d="M47.4 46q2.6-2 5.2 0M30.6 45l-6-2M69.4 45l6-2" ${st(2.2)}/><path d="M34 43q2-2.4 5-2.6M56 43q2-2.4 5-2.6" ${st(1.3, '#fff')} opacity=".7"/></g>`;
  if (L.shades && e !== 'hit' && e !== 'love') s += `<path d="M28 41h44v5q-1 10-10.5 10T51 47h-2q-1 9-10.5 9T28 46z" fill="#16161d" ${OL}/><path d="M32 44.5l5-2.4M55 44.5l5-2.4" ${st(2, '#ffffff77')}/>`;
  if (L.patch) s += `<path d="M24 40l52-10" ${st(1.8)}/><ellipse cx="39" cy="47" rx="8.2" ry="7.6" fill="#16161d" ${OL}/>`;
  if (L.monocle) s += `<circle cx="61" cy="47" r="8.6" fill="#ffffff2a" stroke="#d4a017" stroke-width="2.4"/><path d="M69.4 50q5 12 0 24" stroke="#d4a017" stroke-width="1.3" fill="none"/>`;
  if (L.earrings) s += `<circle cx="23.6" cy="58.6" r="2.9" fill="#ffd60a" ${OL} stroke-width="1.3"/><circle cx="76.4" cy="58.6" r="2.9" fill="#ffd60a" ${OL} stroke-width="1.3"/>`;
  return s;
}
function body(L) {
  const sh = L.shirt, sd = dark(sh, 0.16);
  let s = `<path d="M12 101q2-22 26-24h24q24 2 26 24z" fill="${sh}" ${OL}/><path d="M70 79q14 4 17 21H74z" fill="${sd}" opacity=".55"/>`
    + `<path d="M43 64h14v14q-7 5-14 0z" fill="${L.skin}" ${OL} stroke-width="1.8"/><path d="M43.9 68q6.1 5 12.2 0v-4H43.9z" fill="#00000026"/>`
    + `<path d="M41 77.6l9 7.4 9-7.4" ${st(1.8, sd)}/>`;
  if (L.tie) s += `<path d="M46.8 80l3.2-2.6 3.2 2.6-2 3 3.4 14h-9.2l3.4-14z" fill="${L.tie}" ${OL} stroke-width="1.4"/>`;
  if (L.chain) s += `<path d="M38 79q12 12 24 0" stroke="#ffd60a" stroke-width="2.6" fill="none" stroke-dasharray="2.2 1.4"/><circle cx="50" cy="88" r="3" fill="#ffd60a" ${OL} stroke-width="1.2"/>`;
  if (L.pearls) s += [39, 44.5, 50, 55.5, 61].map((x, i) => `<circle cx="${x}" cy="${80.6 + [0, 2, 2.8, 2, 0][i]}" r="2.3" fill="#fffaf0" stroke="#0004" stroke-width=".6"/>`).join('');
  if (L.flower) s += [[24, 92], [76, 90], [64, 97], [34, 98]].map(([x, y]) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map(a => `<circle cx="${Math.cos(a * Math.PI / 180) * 2.4}" cy="${Math.sin(a * Math.PI / 180) * 2.4}" r="2" fill="#ff5d73"/>`).join('')}<circle r="1.4" fill="#ffd60a"/></g>`).join('');
  if (L.stripe) s += `<path d="M14.4 88h71.2l1 5H13.4z" fill="${L.stripe}"/>`;
  if (L.scarf) s += `<path d="M36 74q14 9 28 0l1 7q-15 10-30 0z" fill="${L.scarf}" ${OL} stroke-width="1.6"/><path d="M55 80l6 16h-9z" fill="${L.scarf}" ${OL} stroke-width="1.6"/>`;
  return s;
}

function hat(L) {
  const c = L.hatc || '#e63946', d = dark(c, 0.2), o = OL;
  switch (L.hat) {
    case 'cap': return `<path d="M23 37q0-26 27-26t27 26z" fill="${c}" ${o}/><path d="M50 36q20-5 38 2q-2 6-14 5q-12-3-24-2z" fill="${d}" ${o}/><path d="M50 11.5v24M36 15q-4 10-4 21M64 15q4 10 4 21" ${st(1.2, d)}/><circle cx="50" cy="11.5" r="2.4" fill="${d}" ${o} stroke-width="1.2"/>`;
    case 'beanie': return `<path d="M22 36q0-28 28-28t28 28z" fill="${c}" ${o}/><rect x="20.5" y="30" width="59" height="11" rx="5.5" fill="${d}" ${o}/><path d="M28 32v7M35 32v7M42 32v7M50 32v7M58 32v7M65 32v7M72 32v7" ${st(1.6, '#0003')}/><circle cx="50" cy="8" r="6.4" fill="#fffdf5" ${o}/>`;
    case 'cowboy': return `<path d="M10 31q40 14 80 0q-2 8-40 10q-38-2-40-10z" fill="${d}" ${o}/><path d="M32 31q-2-22 8-25q5 4 10 1q5 3 10-1q10 3 8 25q-18 4-36 0z" fill="${c}" ${o}/><path d="M32.4 25q17.6 4 35.2 0v4.6q-17.6 4-35.2 0z" fill="#0006"/>`;
    case 'straw': return `<ellipse cx="50" cy="32" rx="38" ry="8" fill="#ecc66a" ${o}/><path d="M34 32q0-20 16-20t16 20z" fill="#ecc66a" ${o}/><path d="M34.3 26q15.7 4.4 31.4 0v5q-15.7 4.4-31.4 0z" fill="${c}"/><path d="M20 30l-6 2M80 30l6 2M27 36l-3 4M73 36l3 4M44 16l2 6M56 16l-2 6" stroke="#a5832e" stroke-width="1.3"/>`;
    case 'crown': return `<path d="M29 32l-3-21 11 9 13-15 13 15 11-9-3 21z" fill="#ffd60a" ${o}/><path d="M29.4 28h41.2" ${st(1.6, '#c99a00')}/><circle cx="50" cy="20" r="3" fill="${c}" ${o} stroke-width="1.2"/><circle cx="37" cy="25" r="2" fill="#4cc9f0" ${o} stroke-width="1"/><circle cx="63" cy="25" r="2" fill="#38b000" ${o} stroke-width="1"/>`;
    case 'party': return `<g transform="rotate(-12 50 26)"><path d="M37 30l13-29 13 29z" fill="${c}" ${o}/><path d="M41 21l17-2.4M45 12l10-1.4" stroke="#fffb" stroke-width="3"/><circle cx="50" cy="1.5" r="4.6" fill="#ffd60a" ${o} stroke-width="1.4"/></g>`;
    case 'chef': return `<path d="M32 31v-9q-10-2-8-12q3-8 12-5q4-9 14-9t14 9q9-3 12 5q2 10-8 12v9z" fill="#fffdf5" ${o}/><rect x="32" y="26" width="36" height="9" rx="2" fill="#fffdf5" ${o}/><path d="M42 12q0 8 2 14M58 12q0 8-2 14" ${st(1.2, '#0002')}/>`;
    case 'halo': return `<ellipse cx="50" cy="8" rx="17" ry="4.8" fill="none" stroke="#ffd60a" stroke-width="4"/><ellipse cx="50" cy="8" rx="17" ry="4.8" fill="none" stroke="#fff6" stroke-width="1.2"/>`;
    case 'horns': return `<path d="M31 28q-10-8-6-22q5 10 12 14zM69 28q10-8 6-22q-5 10-12 14z" fill="${c}" ${o}/>`;
    default: return '';
  }
}
function face(L) {
  const fh = lum(L.hc) > 0.75 ? '#cfc8bf' : L.hc;
  let pre = '', post = '';
  if (L.freckles) pre += [[32, 56], [35.6, 58.6], [33.4, 60.6], [68, 56], [64.4, 58.6], [66.6, 60.6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.1" fill="#9c4f2a99"/>`).join('');
  if (L.beard) pre += `<path d="M23.6 49q-1 30 26.4 31q27.4-1 26.4-31q-3 13-11 16q-6-7-15.4-7t-15.4 7q-8-3-11-16z" fill="${fh}" ${OL}/>`;
  if (L.goatee) post += `<path d="M44.6 69.6q5.4 3 10.8 0q-1 7-5.4 8.6q-4.4-1.6-5.4-8.6z" fill="${fh}" ${OL} stroke-width="1.6"/>`;
  return { pre, post, stache: L.stache ? `<path d="M39 61q4-6 11-2q7-4 11 2q-4 4-11 1q-7 3-11-1z" fill="${fh}" ${OL} stroke-width="1.6"/>` : '' };
}
function nose(L) {
  if (L.nose) return `<circle cx="50" cy="54.4" r="5.6" fill="#e63946" ${OL} stroke-width="1.6"/><circle cx="48.2" cy="52.6" r="1.7" fill="#fff9"/>`;
  return `<path d="M48.4 51.6q-3.4 5 .6 5.8q2.6.4 4-1.2" ${st(2, dark(L.skin, 0.38))}/>`;
}
const STAR = (x, y, r) => `<path transform="translate(${x} ${y}) scale(${r / 10})" d="M0-10l2.9 6 6.6.9-4.8 4.6 1.2 6.6L0 4.9-5.9 8.1l1.2-6.6-4.8-4.6 6.6-.9z" fill="#ffd60a" ${OL} stroke-width="${16 / r}"/>`;

export function toon(look, e = 'none') {
  const L = look || {};
  const skin = L.skin || '#e8b48c', sk = dark(skin, 0.14);
  const F = face(L);
  const hitFx = e === 'hit' ? `<g class="stars">${STAR(19, 20, 6)}${STAR(80, 16, 5)}${STAR(84, 32, 3.6)}</g>` : '';
  const head = `<circle cx="23.6" cy="51" r="5.8" fill="${skin}" ${OL}/><circle cx="76.4" cy="51" r="5.8" fill="${skin}" ${OL}/>`
    + `<path d="M23 51q.6 1 2.6 1.4M77 51q-.6 1-2.6 1.4" ${st(1.4, sk)}/>`
    + `<path d="M50 18.6c16 0 26.6 12 26.6 28.6c0 17-11.6 28.4-26.6 28.4S23.4 64.2 23.4 47.2C23.4 30.6 34 18.6 50 18.6z" fill="${skin}" ${OL}/>`
    + `<path d="M62 22.6q14 9 13.2 27q-1 18-17 24.4q12-11 11.2-27q-.4-15-7.4-24.4z" fill="${sk}" opacity=".55"/>`
    + `<ellipse cx="33.4" cy="58.4" rx="4.8" ry="3" fill="#ff6b81" opacity=".33"/><ellipse cx="66.6" cy="58.4" rx="4.8" ry="3" fill="#ff6b81" opacity=".33"/>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${body(L)}${hairBack(L)}${head}${F.pre}${hairFront(L)}${eyes(e, { ...L, skin })}${brows(e, L)}${nose(L)}${F.post}${mouth(e, L)}${F.stache}${extras(L, e)}${hat(L.hair === 'cap' && !L.hat ? { hat: 'cap', hatc: L.cap || '#e63946' } : L)}${hitFx}</svg>`;
}
