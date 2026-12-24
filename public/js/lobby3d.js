// Sala de espera 3D: os bonecos de quem está sentado na mesa, lado a lado num palco, cada um com a sua roupa.
// Quem chega acena; quem manda frase rápida ganha um balão; tocar num boneco faz ele pular e acenar.
// const st = await openLobby3d(el); st.update(seats, lookOf); st.say(seat, text); st.close();
import { loadThree, hasWebGL } from './three.js';
import { buildDoll, disposeDoll } from './doll3d.js';

const SPACING = 1.7, WAVE = 2.4, HOP = 0.6;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export async function openLobby3d(el) {
  if (!hasWebGL()) return null;
  const T = await loadThree();
  const canvas = document.createElement('canvas');
  const tags = document.createElement('div'); tags.className = 'ls-tags';
  el.replaceChildren(canvas, tags);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.setClearColor(0x000000, 0);
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight(0xfff4ea, 0x2a2340, 0.62));
  const key = new T.DirectionalLight(0xfff0dd, 0.95); key.position.set(-4, 7, 8); scene.add(key);
  const fill = new T.DirectionalLight(0xb9d4ff, 0.4); fill.position.set(5, 2, 6); scene.add(fill);
  const rim = new T.DirectionalLight(0xffffff, 0.75); rim.position.set(2, 4, -7); scene.add(rim);
  const col = h => new T.Color(h).convertSRGBToLinear();
  const pedM = new T.MeshStandardMaterial({ color: col('#2a2466'), roughness: 0.5 });
  const ringM = new T.MeshStandardMaterial({ color: col('#f0cd72'), metalness: 0.8, roughness: 0.3 });
  const meM = new T.MeshStandardMaterial({ color: col('#7fdcf7'), emissive: col('#2b8fd0'), emissiveIntensity: 0.6, metalness: 0.4, roughness: 0.3 });
  const pedG = new T.CylinderGeometry(0.7, 0.76, 0.14, 40), ringG = new T.TorusGeometry(0.73, 0.025, 8, 48);
  const camera = new T.PerspectiveCamera(26, 1, 0.1, 100);

  const slots = new Map(); // lugar da mesa → { g, doll, tag, ... }
  let order = [], alive = true, raf = 0, last = performance.now(), W = 1, H = 1, first = true;

  // fila única enquanto cada boneco tiver uns 52px de largura; senão, duas fileiras desencontradas (a de trás num degrau)
  function layout() {
    const n = order.length;
    const two = n > 4 && W / (n * SPACING + 0.4) * SPACING < 52, front = two ? Math.ceil(n / 2) : n, back = n - front;
    order.forEach((seat, i) => {
      const s = slots.get(seat), r = i >= front ? 1 : 0, k = r ? i - front : i, m = r ? back : front;
      const shift = two && m === front ? (r ? 0.25 : -0.25) * SPACING : 0;
      const x = (k - (m - 1) / 2) * SPACING + shift;
      s.g.position.set(x, r ? 0.9 : 0, r ? -1.5 : 0);
      s.g.rotation.y = -x * 0.05;
      s.back = !!r;
    });
    const wide = Math.max(front, 2.2) * SPACING + 0.4, tall = two ? 6.9 : 4.9;
    const t = Math.tan(camera.fov * Math.PI / 360), aspect = W / H;
    const dist = Math.max(tall / 2 / t, wide / 2 / (t * aspect)) + 1;
    camera.position.set(0, (two ? 3.2 : 2.4) + dist * 0.06, dist);
    camera.lookAt(0, two ? 2.85 : 2.05, two ? -0.6 : 0);
    camera.updateProjectionMatrix();
    // nome do tamanho do espaço de cada boneco
    const px = SPACING / (2 * t * dist) * H;
    tags.style.setProperty('--slot', Math.max(54, Math.min(150, px * 1.05)).toFixed(0) + 'px');
    place();
  }
  const v = new T.Vector3();
  const screen = (s, y) => { v.set(0, y, 0); s.g.localToWorld(v); v.project(camera); return [((v.x + 1) / 2 * W).toFixed(1), ((1 - v.y) / 2 * H).toFixed(1)]; };
  function place() {
    for (const s of slots.values()) {
      // fileira de trás: nome em cima da cabeça, para não tapar quem está na frente
      const [x, y] = screen(s, s.back ? 4.3 : -0.05), [hx, hy] = screen(s, 4.3);
      s.tag.style.transform = `translate(${x}px,${y}px) translate(-50%,${s.back ? '-100%' : '0'})`;
      s.say.style.transform = `translate(${hx}px,${hy}px) translate(-50%,${s.back ? 'calc(-100% - 30px)' : '-100%'})`;
    }
  }
  function size() {
    W = el.clientWidth || 300; H = el.clientHeight || 220;
    renderer.setSize(W, H, false); camera.aspect = W / H; layout();
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null;
  ro?.observe(el);

  function makeSlot() {
    const g = new T.Group(); scene.add(g);
    const ped = new T.Mesh(pedG, pedM); ped.position.y = -0.07; g.add(ped);
    const ring = new T.Mesh(ringG, ringM); ring.rotation.x = Math.PI / 2; g.add(ring);
    const tag = document.createElement('div'); tag.className = 'ls-name';
    const say = document.createElement('div'); say.className = 'ls-say';
    tags.append(tag, say);
    return { g, ring, tag, say, doll: null, key: '', wave: 0, hop: 0, phase: Math.random() * 6, sayUntil: 0 };
  }
  function dropSlot(s) { if (s.doll) disposeDoll(s.doll); scene.remove(s.g); s.tag.remove(); s.say.remove(); }

  function anim(s, t, dt) {
    s.wave = Math.max(0, s.wave - dt); s.hop = Math.max(0, s.hop - dt);
    if (s.sayUntil && t > s.sayUntil) { s.sayUntil = 0; s.say.classList.remove('on'); }
    const d = s.doll; if (!d) return;
    const P = d.userData.parts, ph = t / 1000 + s.phase;
    d.position.y = s.hop > 0 ? Math.sin((1 - s.hop / HOP) * Math.PI) * 0.5 : 0;
    d.rotation.z = Math.sin(ph * 1.3) * 0.02;
    P.head.rotation.z = Math.sin(ph * 0.9) * 0.06; P.head.rotation.y = Math.sin(ph * 0.6) * 0.15;
    P.left.rotation.z = -0.05 - Math.sin(ph * 1.3) * 0.03;
    // acenar: o braço direito sobe, balança e desce
    const w = s.wave > 0 ? Math.min(1, Math.min(s.wave, WAVE - s.wave) / 0.3) : 0;
    P.right.rotation.z = w * (2.5 + Math.sin(ph * 14) * 0.35) + 0.05 + Math.sin(ph * 1.3) * 0.03;
  }
  function frame(t) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden || !el.offsetParent) return; // sala escondida: não gasta bateria
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    for (const s of slots.values()) anim(s, t, dt);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  // tocar num boneco: ele pula e acena
  const ray = new T.Raycaster(), ptr = new T.Vector2();
  canvas.addEventListener('pointerdown', e => {
    const r = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects([...slots.values()].map(s => s.g), true)[0];
    if (!hit) return;
    for (const s of slots.values()) {
      let o = hit.object; while (o && o !== s.g) o = o.parent;
      if (o) { s.hop = HOP; s.wave = WAVE; break; }
    }
  });

  return {
    // seats: lista da mesa (null = vago); lookOf(seat) → visual do personagem
    update(seats, lookOf) {
      if (!alive) return;
      const now = seats.map((st, i) => (st ? i : -1)).filter(i => i >= 0);
      for (const [i, s] of slots) if (!now.includes(i)) { dropSlot(s); slots.delete(i); }
      for (const i of now) {
        const st = seats[i];
        let s = slots.get(i), fresh = !s;
        if (!s) { s = makeSlot(); slots.set(i, s); }
        const look = lookOf(st), k = st.name + '|' + JSON.stringify(look);
        s.ring.material = st.me ? meM : ringM;
        const label = `<b>${esc(st.name)}</b>${st.me ? '<i>você</i>' : st.bot ? '<i>bot</i>' : st.host ? '<i>anfitrião</i>' : ''}`;
        if (s.tag.innerHTML !== label) s.tag.innerHTML = label;
        s.tag.classList.toggle('me', !!st.me);
        s.tag.classList.toggle('away', !!st.away);
        if (k === s.key) continue;
        const sameName = s.key.split('|')[0] === st.name;
        s.key = k;
        if (s.doll) { s.g.remove(s.doll); disposeDoll(s.doll); }
        s.doll = buildDoll(T, look); s.g.add(s.doll);
        // chegou alguém (pula e acena) ou trocou de roupa (acena)
        if (!first) { s.wave = WAVE; if (fresh || !sameName) s.hop = HOP; }
      }
      first = false;
      order = now;
      layout();
    },
    say(seat, text) {
      const s = slots.get(seat); if (!s) return;
      s.say.textContent = text;
      s.say.classList.remove('on'); void s.say.offsetWidth; s.say.classList.add('on');
      s.sayUntil = performance.now() + 3200; s.hop = HOP;
    },
    close() {
      alive = false; cancelAnimationFrame(raf); ro?.disconnect();
      for (const s of slots.values()) dropSlot(s);
      slots.clear();
      renderer.dispose(); renderer.forceContextLoss?.();
      el.replaceChildren();
    },
  };
}
