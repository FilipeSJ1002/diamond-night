// Mudança de endereço: mesa-verde-wine.vercel.app → diamond-night.vercel.app.
// O navegador guarda o personagem, o apelido e as preferências separados por endereço. Por isso o endereço
// antigo empacota o que tem salvo no próprio link, e o novo desempacota antes de o resto do app ler qualquer coisa.
// Este módulo precisa ser o PRIMEIRO import do app.js.
export const NEW_HOST = 'diamond-night.vercel.app';
const OLD_HOSTS = ['mesa-verde-wine.vercel.app'];
const TAG = '#mudou=';
const MAX = 60000; // links muito grandes falham em alguns navegadores

const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)));

export function pack(storage) {
  const all = [];
  for (let i = 0; i < storage.length; i++) { const k = storage.key(i); all.push([k, storage.getItem(k)]); }
  all.sort((a, b) => a[1].length - b[1].length); // se não couber tudo, leva primeiro o que é pequeno (personagem, apelido, opções)
  const out = {};
  for (const [k, v] of all) { out[k] = v; if (b64(JSON.stringify(out)).length > MAX) { delete out[k]; break; } }
  return Object.keys(out).length ? b64(JSON.stringify(out)) : '';
}
export function unpack(code, storage) {
  const data = JSON.parse(unb64(code));
  let n = 0;
  for (const [k, v] of Object.entries(data)) if (typeof v === 'string' && storage.getItem(k) === null) { storage.setItem(k, v); n++; }
  return n;
}

export let moving = false;
try {
  if (OLD_HOSTS.includes(location.hostname)) {
    moving = true;
    let data = ''; try { data = pack(localStorage); } catch { /* sem acesso ao armazenamento */ }
    location.replace(`https://${NEW_HOST}${location.pathname}${location.search}${data ? TAG + data : ''}`);
  } else if (location.hash.startsWith(TAG)) {
    try { unpack(location.hash.slice(TAG.length), localStorage); } catch { /* link estragado: segue sem os dados */ }
    history.replaceState(null, '', location.pathname + location.search);
  }
} catch { /* ambiente sem location (testes) */ }
