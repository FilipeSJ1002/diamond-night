// Gera dist/ para o deploy: JS e CSS minificados, index.html, imagens e arquivos do app instalável (PWA).
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, rm, copyFile, readdir, cp } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
// limpa o build anterior, mas mantém o vínculo com o projeto do Vercel (dist/.vercel)
for (const f of await readdir('dist')) if (f !== '.vercel') await rm(`dist/${f}`, { recursive: true, force: true });
await build({
  entryPoints: { app: 'public/js/app.js', 'truco-engine': 'public/lib/truco.js', 'truco-ui': 'public/js/truco-view.js', 'poker-engine': 'public/lib/poker.js' },
  bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2020', outdir: 'dist', chunkNames: 'c-[hash]', legalComments: 'none',
});
let html = await readFile('public/index.html', 'utf8');
// junta TODAS as folhas de estilo do index, na ordem, num CSS só
const links = [...html.matchAll(/<link rel="stylesheet" href="\/css\/([\w-]+\.css)">\n?/g)];
if (links.length < 2) throw new Error('nenhum CSS encontrado no index.html');
const css = (await Promise.all(links.map(m => readFile(`public/css/${m[1]}`, 'utf8')))).join('\n');
await build({ stdin: { contents: css, loader: 'css' }, minify: true, outfile: 'dist/app.css', logLevel: 'error' });
const v = Date.now().toString(36);
links.forEach((m, k) => { html = html.replace(m[0], k === 0 ? `<link rel="stylesheet" href="/app.css?v=${v}">\n` : ''); });
html = html.replace('<script type="module" src="/js/app.js"></script>', `<script type="module" src="/app.js?v=${v}"></script>`);
if (!html.includes('/app.css?v=') || !html.includes('/app.js?v=') || html.includes('/css/')) throw new Error('index.html não foi reescrito');
await writeFile('dist/index.html', html);
await copyFile('public/favicon.svg', 'dist/favicon.svg');
await copyFile('public/manifest.webmanifest', 'dist/manifest.webmanifest');
// o service worker leva a versão no nome do cache, pra cada deploy limpar o anterior
await writeFile('dist/sw.js', (await readFile('public/sw.js', 'utf8')).replace("'diamondnight-v1'", `'diamondnight-${v}'`));
await cp('public/img', 'dist/img', { recursive: true });
await cp('public/vendor', 'dist/vendor', { recursive: true }); // Three.js (3D) e PeerJS locais
console.log('dist pronto:', links.length, 'CSS juntos');
