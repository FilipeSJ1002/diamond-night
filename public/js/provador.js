// Palco 3D do provador: mostra o boneco de corpo inteiro girando devagar; arrastar gira na mão.
// const st = await openStage(el); st.set(look); st.close();
import { loadThree, hasWebGL } from './three.js';
import { buildDoll, disposeDoll } from './doll3d.js';
import { animator, MOVES, EMOTES } from './dollmoves.js';

export async function openStage(el) {
  if (!hasWebGL()) throw new Error('Seu aparelho não mostra 3D.');
  const T = await loadThree();
  const canvas = document.createElement('canvas');
  // botões para testar os gestos do boneco
  const bar = document.createElement('div'); bar.className = 'st-emotes';
  bar.innerHTML = EMOTES.map(m => `<button type="button" data-move="${m}" title="${MOVES[m].name}" aria-label="${MOVES[m].name}">${MOVES[m].icon}</button>`).join('');
  el.replaceChildren(canvas, bar);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.setClearColor(0x000000, 0);
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight(0xfff4ea, 0x2a2340, 0.6));
  const key = new T.DirectionalLight(0xfff0dd, 1.0); key.position.set(-4, 7, 8); scene.add(key);
  const fill = new T.DirectionalLight(0xb9d4ff, 0.4); fill.position.set(5, 2, 6); scene.add(fill);
  const rim = new T.DirectionalLight(0xffffff, 0.8); rim.position.set(2, 4, -7); scene.add(rim);
  // pedestal dourado
  const ped = new T.Mesh(new T.CylinderGeometry(1.25, 1.35, 0.16, 48), new T.MeshStandardMaterial({ color: new T.Color('#2a2466').convertSRGBToLinear(), roughness: 0.5 }));
  ped.position.y = -0.08; scene.add(ped);
  const ring = new T.Mesh(new T.TorusGeometry(1.3, 0.035, 10, 64), new T.MeshStandardMaterial({ color: new T.Color('#f0cd72').convertSRGBToLinear(), metalness: 0.8, roughness: 0.3 }));
  ring.rotation.x = Math.PI / 2; scene.add(ring);
  const camera = new T.PerspectiveCamera(28, 1, 0.1, 100);
  camera.position.set(0, 2.4, 11.6); camera.lookAt(0, 2.0, 0);

  const turn = new T.Group(); scene.add(turn);
  let doll = null, anim = null, angle = 0.4, spin = 0.35, drag = null, raf = 0, alive = true, lastT = performance.now(), idleAt = 0;

  function size() {
    const w = el.clientWidth || 200, h = el.clientHeight || 260;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null;
  ro?.observe(el); size();

  function frame(t) {
    if (!alive) return;
    const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
    if (!drag && t > idleAt) angle += spin * dt;
    turn.rotation.y = angle;
    anim?.tick(t / 1000);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  const down = e => { drag = { x: e.clientX, a: angle }; canvas.setPointerCapture?.(e.pointerId); };
  const move = e => { if (drag) angle = drag.a + (e.clientX - drag.x) * 0.012; };
  const up = () => { if (drag) { drag = null; idleAt = performance.now() + 2500; } };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.style.touchAction = 'none';
  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-move]'); if (!b) return;
    e.stopPropagation();
    anim?.play(b.dataset.move);
    // vira o boneco de frente para ver o gesto
    angle = Math.round(angle / (Math.PI * 2)) * Math.PI * 2; idleAt = performance.now() + MOVES[b.dataset.move].dur * 1000 + 800;
  });

  return {
    set(look) {
      if (!alive) return;
      if (doll) { turn.remove(doll); disposeDoll(doll); }
      doll = buildDoll(T, look); turn.add(doll); anim = animator(doll);
    },
    close() {
      alive = false; cancelAnimationFrame(raf); ro?.disconnect();
      if (doll) disposeDoll(doll);
      renderer.dispose(); renderer.forceContextLoss?.();
      el.replaceChildren();
    },
  };
}
