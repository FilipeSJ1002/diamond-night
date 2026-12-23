// Sessões de jogo. Três sabores com a mesma interface:
//  - HostSession offline: a sala vive só nesta aba (jogar contra bots).
//  - HostSession online: esta aba é a mesa; amigos conectam por WebRTC (PeerJS).
//  - GuestSession: conecta na aba do anfitrião e recebe só o que pode ver.
// Interface: onView(view), onStatus(text|null), onClosed(reason), send(op, data) → Promise, close().
import { handle, tick, nextAt, viewFor } from '../lib/rooms.js';
import { STALE_MS } from '../lib/util.js';

export const PREFIX = 'diamondnight-v1-';
export const peerId = code => PREFIX + code.toLowerCase();

export function peerOptions() {
  const p = new URLSearchParams(location.search).get('peer'); // ?peer=localhost:9000 para testes
  if (!p) return { debug: 0 };
  const [host, port] = p.split(':');
  return { host, port: +port || 9000, path: '/', secure: false, debug: 1, config: { iceServers: [] } };
}

// PeerJS 1.5.5 (MIT). Em produção vem de CDN; localmente, da pasta vendor.
const PEER_SRC = ['https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', 'https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js'];
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
let peerLib;
function script(src) {
  return new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = src; s.crossOrigin = 'anonymous';
    s.onload = ok; s.onerror = () => { s.remove(); bad(); };
    document.head.append(s);
  });
}
export function loadPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  return peerLib ||= (async () => {
    for (const src of LOCAL ? ['/vendor/peerjs.min.js', ...PEER_SRC] : PEER_SRC) {
      try { await script(src); if (window.Peer) return window.Peer; } catch { /* tenta o próximo */ }
    }
    peerLib = null;
    throw new Error('Não deu para carregar o módulo de conexão. Verifique a internet.');
  })();
}

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento: segue sem salvar */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* idem */ } },
};
export { store };

export class HostSession {
  constructor({ room, pid, token, online }) {
    Object.assign(this, { room, pid, token, online, code: room.code, isHost: true });
    this.conns = new Set();
    this.lastVer = -1; this.timer = 0; this.saveTimer = 0; this.closed = false;
    this.onView = () => {}; this.onStatus = () => {}; this.onClosed = () => {};
    this.key = online ? 'mv_host' : 'mv_offline';
    this.beat = setInterval(() => this.heartbeat(), 4000);
  }

  // Abre a mesa na rede. Rejeita com {taken:true} se o código já estiver em uso.
  async listen({ retries = 0 } = {}) {
    if (!this.online) return;
    const Peer = await loadPeer();
    for (let attempt = 0; ; attempt++) {
      try { await this._open(Peer); return; }
      catch (e) {
        if (e.taken && attempt < retries) { this.onStatus('Reabrindo a sala…'); await new Promise(r => setTimeout(r, 4000)); continue; }
        throw e;
      }
    }
  }
  _open(Peer) {
    return new Promise((ok, bad) => {
      const peer = new Peer(peerId(this.code), peerOptions());
      let opened = false;
      peer.on('open', () => { opened = true; this.peer = peer; this.onStatus(null); ok(); });
      peer.on('connection', conn => this.accept(conn));
      peer.on('disconnected', () => {
        if (this.closed) return;
        this.onStatus('Sem contato com o servidor de convites — reconectando…');
        setTimeout(() => { if (!this.closed && peer.disconnected && !peer.destroyed) peer.reconnect(); }, 1500);
      });
      peer.on('error', e => {
        if (!opened) {
          peer.destroy();
          const err = new Error(e.type === 'unavailable-id' ? 'Código em uso' : 'Não deu para abrir a sala online. Verifique a internet e tente de novo.');
          err.taken = e.type === 'unavailable-id';
          bad(err);
        } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
          this.onStatus('Conexão instável — tentando de novo…');
        }
      });
    });
  }

  accept(conn) {
    conn.on('open', () => this.conns.add(conn));
    conn.on('data', d => this.receive(conn, d));
    const gone = () => {
      this.conns.delete(conn);
      const p = conn.pid && this.room.players[conn.pid];
      // Dá uns segundos para reconectar antes do bot assumir.
      if (p && ![...this.conns].some(c => c.pid === conn.pid)) p.lastSeen = Math.min(p.lastSeen, Date.now() - STALE_MS + 12000);
      this.schedule();
    };
    conn.on('close', gone);
    conn.on('error', gone);
  }

  receive(conn, d) {
    if (!d || typeof d !== 'object' || !d.msg || this.closed) return;
    const { id, msg } = d;
    const now = Date.now();
    tick(this.room, now);
    try {
      if (msg.op !== 'join' && conn.pid && msg.pid !== conn.pid) throw new Error('Sessão inválida');
      const r = handle(this.room, msg, now);
      conn.pid = r.pid;
      conn.ver = this.room.ver;
      conn.send({ id, ok: true, res: r.res, view: viewFor(this.room, r.pid, now) });
    } catch (e) {
      conn.send({ id, ok: false, error: e.message, status: e.status || 400 });
    }
    this.changed();
  }

  async send(op, data = {}) {
    const now = Date.now();
    tick(this.room, now);
    try { handle(this.room, { op, pid: this.pid, token: this.token, ...data }, now); }
    finally { this.changed(true); }
  }

  heartbeat() {
    if (this.closed) return;
    const me = this.room.players[this.pid];
    // em conversa de voz o anfitrião segue presente mesmo com a aba em segundo plano
    if (me && (document.visibilityState === 'visible' || me.voice)) me.lastSeen = Date.now();
    this.changed();
  }

  changed(force) {
    if (this.closed) return;
    const now = Date.now();
    if (tick(this.room, now) || this.room.ver !== this.lastVer || force) {
      const fresh = this.room.ver !== this.lastVer;
      this.lastVer = this.room.ver;
      if (fresh) {
        for (const c of this.conns) {
          if (!c.pid || !c.open || c.ver === this.room.ver) continue;
          c.ver = this.room.ver;
          try { c.send({ t: 'view', view: viewFor(this.room, c.pid, now) }); } catch { /* conexão caiu; o close cuida */ }
        }
        this.persist();
      }
      this.onView(viewFor(this.room, this.pid, now));
    }
    this.schedule();
  }

  schedule() {
    clearTimeout(this.timer);
    if (this.closed) return;
    const t = nextAt(this.room);
    if (t == null) return;
    this.timer = setTimeout(() => this.changed(), Math.max(15, t - Date.now() + 15));
  }

  persist() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = 0;
      if (!this.closed) store.set(this.key, { code: this.code, pid: this.pid, token: this.token, room: this.room, t: Date.now() });
    }, 400);
  }

  // keep=true guarda a sala neste aparelho (partida offline para continuar depois).
  close(keep = false) {
    if (this.closed) return;
    if (keep) { clearTimeout(this.saveTimer); this.saveTimer = 0; store.set(this.key, { code: this.code, pid: this.pid, token: this.token, room: this.room, t: Date.now() }); }
    this.closed = true;
    clearTimeout(this.timer); clearTimeout(this.saveTimer); clearInterval(this.beat);
    for (const c of this.conns) { try { c.send({ t: 'closed', reason: 'O anfitrião encerrou a sala' }); } catch { /* ignora */ } }
    if (!keep) store.del(this.key);
    setTimeout(() => this.peer?.destroy(), 300);
  }
}

export class GuestSession {
  constructor({ code, name, av, saved }) {
    Object.assign(this, { code, name, av, isHost: false });
    this.pid = saved?.pid; this.token = saved?.token;
    this.pending = new Map(); this.seq = 0; this.closed = false; this.joined = false;
    this.lastVer = -1; this.poke = 0; this.retry = 0; this.failures = 0;
    this.onView = () => {}; this.onStatus = () => {}; this.onClosed = () => {};
  }

  // Resolve quando entrar na sala; rejeita se a sala não existir.
  async connect() {
    const Peer = await loadPeer();
    return new Promise((ok, bad) => {
      this._first = { ok, bad };
      const peer = this.peer = new Peer(peerOptions());
      peer.on('open', () => this.dial());
      peer.on('disconnected', () => { if (!this.closed && !peer.destroyed) setTimeout(() => peer.reconnect(), 1500); });
      peer.on('error', e => {
        if (this.closed) return;
        if (e.type === 'peer-unavailable') {
          // ligação de voz para alguém que já saiu: não tem nada a ver com a sala
          if (!String(e.message || '').endsWith(peerId(this.code))) return;
          if (!this.joined) return this.fail('Sala não encontrada. Confira o código — e se o anfitrião está com a aba aberta.');
          this.onStatus('O anfitrião caiu — esperando ele voltar…');
          this.redial(4000);
        } else if (!this.joined && ['network', 'server-error', 'socket-error', 'browser-incompatible'].includes(e.type)) {
          this.fail('Não deu para conectar. Verifique a internet e tente de novo.');
        } else {
          this.onStatus('Conexão instável — tentando de novo…');
          this.redial(3000);
        }
      });
    });
  }

  fail(msg) {
    const f = this._first; this._first = null;
    this.close(true);
    if (f) f.bad(new Error(msg)); else this.onClosed(msg);
  }

  redial(ms) {
    clearTimeout(this.retry);
    if (this.closed) return;
    this.retry = setTimeout(() => {
      if (this.closed) return;
      if (this.peer.disconnected) { this.peer.reconnect(); this.redial(2500); return; }
      if (++this.failures > 60) return this.fail('Perdemos a conexão com a sala.');
      this.dial();
    }, ms);
  }

  dial() {
    if (this.closed) return;
    try { this.conn?.close(); } catch { /* ignora */ }
    const conn = this.conn = this.peer.connect(peerId(this.code), { reliable: true, serialization: 'json' });
    const dead = setTimeout(() => { if (!conn.open && this.conn === conn) this.redial(500); }, 9000);
    conn.on('open', async () => {
      clearTimeout(dead);
      try {
        const r = await this.call({ op: 'join', name: this.name, av: this.av, pid: this.pid, token: this.token });
        this.pid = r.res.pid; this.token = r.res.token; this.joined = true; this.failures = 0;
        store.set('mv_guest_' + this.code, { pid: this.pid, token: this.token, t: Date.now() });
        this.onStatus(null);
        this.accept(r.view);
        if (this._first) { this._first.ok(); this._first = null; }
        clearInterval(this.beat);
        this.beat = setInterval(() => this.ping(), 5000);
      } catch (e) {
        if (e.status === 401 && this.pid) { this.pid = this.token = null; return this.dial(); } // sessão velha: entra de novo
        this.fail(e.message);
      }
    });
    conn.on('data', d => this.receive(d));
    conn.on('close', () => {
      clearTimeout(dead);
      if (this.closed || this.conn !== conn) return;
      for (const [, p] of this.pending) p.bad(new Error('Conexão perdida'));
      this.pending.clear();
      this.onStatus('Reconectando…');
      this.redial(1500);
    });
  }

  receive(d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'view') return this.accept(d.view);
    if (d.t === 'closed') { store.del('mv_guest_' + this.code); return this.fail(d.reason || 'A sala foi encerrada'); }
    const p = this.pending.get(d.id);
    if (!p) return;
    this.pending.delete(d.id);
    if (d.ok) p.ok(d);
    else { const e = new Error(d.error); e.status = d.status; p.bad(e); if (d.status === 403) this.fail(d.error); }
  }

  accept(view) {
    if (!view || view.ver < this.lastVer) return;
    const same = view.ver === this.lastVer;
    this.lastVer = view.ver;
    // Se o relógio do anfitrião estiver atrasado (aba em segundo plano), cutuca no horário certo.
    clearTimeout(this.poke);
    if (view.nextAt) {
      const wait = view.nextAt - view.now + 400;
      this.poke = setTimeout(() => this.ping(), Math.max(250, Math.min(wait, 60000)));
    }
    if (!same) this.onView(view);
  }

  call(msg) {
    return new Promise((ok, bad) => {
      if (!this.conn?.open) return bad(new Error('Sem conexão com a sala'));
      const id = ++this.seq;
      const timer = setTimeout(() => { this.pending.delete(id); bad(new Error('A mesa demorou para responder')); }, 9000);
      this.pending.set(id, { ok: v => { clearTimeout(timer); ok(v); }, bad: e => { clearTimeout(timer); bad(e); } });
      this.conn.send({ id, msg: { pid: this.pid, token: this.token, ...msg } });
    });
  }

  async ping() {
    if (!this.joined || this.closed || !this.conn?.open) return;
    try { const r = await this.call({ op: 'sync', touch: true }); this.accept(r.view); } catch { /* o close/redial cuida */ }
  }

  async send(op, data = {}) {
    const r = await this.call({ op, ...data });
    this.accept(r.view);
    return r;
  }

  close(silent) {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.retry); clearTimeout(this.poke); clearInterval(this.beat);
    if (!silent && this.joined) { try { this.conn?.send({ id: 0, msg: { op: 'leave', pid: this.pid, token: this.token } }); } catch { /* ignora */ } }
    setTimeout(() => { try { this.peer?.destroy(); } catch { /* ignora */ } }, silent ? 0 : 300);
  }
}
