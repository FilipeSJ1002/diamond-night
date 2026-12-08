// Fumaça dos jogos de tabuleiro/festa no navegador: entra contra bots, joga um pouco e tira foto.
// Uso: GAMES=ludo,naval OUT=/pasta node test/e2e-games.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5173';
const OUT = process.env.OUT || '/tmp';
const GAMES = (process.env.GAMES || 'ludo').split(',');
const SECS = +(process.env.SECS || 30);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];
const PLAY = {
  async leilao(P) {
    if (Math.random() < 0.15) { const l = await P.$('.le-lupa:not([disabled])'); if (l) { await l.click(); return; } }
    const b = await P.$$('.le-bid:not([disabled])'); if (b.length && Math.random() < 0.4) await b[Math.random() * Math.min(2, b.length) | 0].click();
  },
  async ludo(P) { const d = await P.$('.ld-dice.ready'); if (d) await d.click({ force: true }); const p = await P.$('.ld-pawn.can'); if (p) await p.click({ force: true }); },
  async naval(P) {
    const r = await P.$('#nvReady:not([disabled])'); if (r) await r.click();
    const all = await P.$$('.nv-eb.tgt .cell:not(.shot)');
    if (all.length) await all[Math.random() * all.length | 0].click();
  },
  async cidade(P) {
    const b = await P.$$('.cd-pick button:not([disabled])'); if (b.length) await b[Math.random() * b.length | 0].click();
    const n = await P.$('#cdNext'); if (n) await n.click();
  },
  async misterio(P) {
    const s = await P.$('.ms-show button'); if (s) { await s.click(); return; }
    const b = await P.$('#msGo:not([disabled])'); if (b) await b.click();
    const e = await P.$('#msEnd:not([disabled])'); if (e) await e.click();
  },
  async magnata(P) {
    const sq = await P.$('.mg-sq.can-build'); if (sq && Math.random() < 0.5) { await sq.click({ force: true }); return; }
    for (const sel of ['[data-a="roll"]', '[data-a="buy"]', '[data-a="bail"]', '[data-a="end"]']) { const b = await P.$('.mg-act ' + sel + ':not([disabled])'); if (b) { await b.click(); break; } }
  },
};
const browser = await chromium.launch();
for (const game of GAMES) {
  for (const [tag, vp, extra] of [['desk', { width: 1280, height: 900 }, {}], ['mob', { width: 390, height: 844 }, { isMobile: true, hasTouch: true }]]) {
    const ctx = await browser.newContext({ viewport: vp, ...extra });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const P = await ctx.newPage();
    P.on('pageerror', e => errors.push(`[${game}/${tag}] ${e.message}`));
    P.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_FAILED/.test(m.text())) errors.push(`[${game}/${tag}] console: ${m.text()}`); });
    try {
      await P.goto(BASE + '/?debug', { waitUntil: 'domcontentloaded' });
      await P.fill('#nick', 'Ana');
      await P.click(`.game-tile[data-game="${game}"]`);
      await P.click('#solo');
      await P.waitForSelector('#lobby:not([hidden])');
      if (tag === 'desk') await P.screenshot({ path: `${OUT}/g-${game}-lobby.png` });
      await P.click('#startBtn');
      await P.waitForSelector('#game:not([hidden])');
      const t0 = Date.now(); let shots = 0;
      while (Date.now() - t0 < SECS * 1000) {
        await PLAY[game](P).catch(() => {});
        await sleep(400);
        if (shots === 0 && Date.now() - t0 > SECS * 200) { await P.screenshot({ path: `${OUT}/g-${game}-${tag}-1.png` }); shots++; }
      }
      await P.screenshot({ path: `${OUT}/g-${game}-${tag}-2.png` });
    } catch (e) { errors.push(`[${game}/${tag}] exceção: ${e.message}`); }
    await ctx.close();
  }
}
await browser.close();
console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'sem erros');
process.exit(errors.length ? 1 : 0);
