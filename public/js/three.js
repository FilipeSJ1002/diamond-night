// Carrega o Three.js (r128, MIT) só quando um jogo 3D abre. Vem da pasta do app (funciona offline
// depois da primeira vez); se falhar, tenta a CDN. r128 ainda roda em aparelho antigo (WebGL 1).
const SRC = ['/vendor/three.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'];
let p = null;
function script(src) {
  return new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = ok; s.onerror = () => { s.remove(); bad(); };
    document.head.append(s);
  });
}
export function loadThree() {
  if (window.THREE) return Promise.resolve(window.THREE);
  return p ||= (async () => {
    for (const src of SRC) { try { await script(src); if (window.THREE) return window.THREE; } catch { /* tenta a próxima */ } }
    p = null;
    throw new Error('Não deu para carregar o 3D. Verifique a internet.');
  })();
}
// O aparelho consegue desenhar 3D?
// (a resposta fica guardada e o contexto de teste é liberado: navegador só aguenta uns 16 abertos)
let gl3 = null;
export function hasWebGL() {
  if (gl3 !== null) return gl3;
  try {
    const c = document.createElement('canvas'), g = c.getContext('webgl') || c.getContext('experimental-webgl');
    gl3 = !!g; g?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { gl3 = false; }
  return gl3;
}
