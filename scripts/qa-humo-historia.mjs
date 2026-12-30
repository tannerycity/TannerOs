// Nuestra historia (30/12/2026) en Chromium, con Supabase falso: el recorrido
// completo a 390 y 1440, las ligas por capítulo, el Once Ideal, Tano, la lista
// de capítulos, salir sin dejar rastro, otro club y movimiento reducido.
// QA_CAPTURA=carpeta guarda pantallas.
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname), FOTOS = process.env.QA_CAPTURA;
const CSP = JSON.parse(fs.readFileSync(path.join(RAIZ, 'vercel.json'), 'utf8')).headers.flatMap(h => h.headers).find(h => h.key === 'Content-Security-Policy').value.replace('; upgrade-insecure-requests', '');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (/^\/centro-tanner(\/|$)/.test(p) && !path.extname(p)) p = '/centro-tanner/index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'content-security-policy': CSP });
  r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`, malas = [];
let casos = 0;
const revisa = (n, ok, d = '') => { casos++; if (!ok) malas.push(`${n} ${d}`); };
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'), args: ['--no-sandbox'] });
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });

async function abre(ruta, { ancho = 390, alto = 844, slug = 'tannery-city-fc', quieto = false } = {}) {
  const c = await nav.newContext({ viewport: { width: ancho, height: alto }, reducedMotion: quieto ? 'reduce' : 'no-preference' });
  const p = await c.newPage(); p.setDefaultTimeout(8000);
  p.errores = [];
  p.on('pageerror', e => p.errores.push(e.message));
  p.on('console', m => { if (/Content Security/.test(m.text())) p.errores.push(m.text()); });
  p.on('response', r => { if (r.status() === 404) p.errores.push(`404 ${r.url()}`); });
  await p.route('**/*.supabase.co/**', r => r.fulfill({ json: r.request().url().includes('v2_public_context') ? { slug, brand: slug === 'tannery-city-fc' ? 'Tannery City' : 'Mi Club FC' } : r.request().url().includes('_search') ? [] : {} }));
  await p.goto(BASE + ruta);
  return p;
}
const CAPS = ['raices', 'origen', 'valores', 'escudo', 'adn', 'canchas', 'tano', 'lema'];

const recorre = async ([ancho, alto]) => {
  const p = await abre('/centro-tanner/historia', { ancho, alto }), k = `[${ancho}]`;
  await p.waitForSelector('.nh'); await p.waitForTimeout(1500);
  revisa(`${k} ocho capítulos`, (await p.$$('.nh-cap')).length === 8);
  revisa(`${k} sin desbordar`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  revisa(`${k} el hilo espera a pasar la portada`, !(await p.isVisible('#nhRueda')));
  let n = 0;
  const foto = async nombre => { if (FOTOS) await p.screenshot({ path: path.join(FOTOS, `${ancho}-${String(n++).padStart(2, '0')}-${nombre}.png`) }); };
  await foto('portada');
  const fin = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let y = alto * .8; y < fin + alto * .8; y += alto * .8) {
    await p.evaluate(v => scrollTo(0, v), Math.min(y, fin));
    await p.waitForTimeout(FOTOS ? 750 : 60); await foto('paso');
  }
  await p.waitForTimeout(400);
  revisa(`${k} fotos cargadas`, await p.evaluate(() => [...document.querySelectorAll('.nh img')].every(i => i.complete && i.naturalWidth)));
  revisa(`${k} nada quedó apagado`, (await p.$$('[data-prende]:not(.nh-prendido)')).length === 0);
  await p.locator('[data-once="4"]').click();
  revisa(`${k} Once: la ficha cambia`, /Curtibrother[\s\S]*fallar un penal/i.test(await p.textContent('#nhFicha')) && await p.getAttribute('[data-once="4"]', 'aria-pressed') === 'true');
  const antes = await p.textContent('#nhGlobo');
  await p.locator('#nhTano').click();
  revisa(`${k} Tano dice otra cosa`, await p.textContent('#nhGlobo') !== antes);
  await p.click('#nhRueda');
  revisa(`${k} lista de capítulos`, await p.isVisible('#nhLista')); await foto('lista');
  await p.keyboard.press('Escape');
  revisa(`${k} Escape la cierra`, !(await p.isVisible('#nhLista')));
  await p.click('#nhRueda'); await p.click('[data-ir="escudo"]'); await p.waitForTimeout(1500);
  revisa(`${k} la lista lleva al capítulo`, await p.evaluate(() => Math.abs(document.getElementById('nh-escudo').getBoundingClientRect().top) < 4));
  revisa(`${k} sin errores`, !p.errores.length, p.errores.join(' | '));
  await p.context().close();
};
await Promise.all([[390, 844], [1440, 900]].map(recorre));
await Promise.all(CAPS.map(async s => {
  const p = await abre(`/centro-tanner/historia/${s}`);
  await p.waitForSelector('.nh'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
  const y = await p.evaluate(x => document.getElementById(`nh-${x}`).getBoundingClientRect().top, s);
  revisa(`liga /${s}`, Math.abs(y) < 4, y);
  await p.context().close();
}));
{
  const p = await abre('/centro-tanner/');
  await p.waitForSelector('.hs-puerta'); await p.waitForTimeout(400);
  if (FOTOS) await p.screenshot({ path: path.join(FOTOS, 'inicio.png') });
  await p.click('.hs-puerta'); await p.waitForSelector('.nh');
  await p.goBack(); await p.waitForSelector('.hs-puerta');
  revisa('salir quita el modo recorrido', !(await p.evaluate(() => document.documentElement.classList.contains('nh-abierta'))) && await p.isVisible('#ctSearchInput'));
  await p.fill('#ctSearchInput', 'escudo'); await p.waitForTimeout(900);
  revisa('el buscador la encuentra', /Nuestro escudo/.test(await p.textContent('#ctSearchResults')));
  revisa('inicio sin errores', !p.errores.length, p.errores.join(' | '));
  await p.context().close();
}
{
  const p = await abre('/centro-tanner/historia/tano?club=mi-club', { slug: 'mi-club' });
  await p.waitForSelector('.ct-empty');
  revisa('otro club no ve la historia de Tannery', !(await p.$('.nh')));
  await p.context().close();
}
{
  const p = await abre('/centro-tanner/historia', { quieto: true });
  await p.waitForSelector('.nh');
  revisa('movimiento reducido: todo a la vista', !(await p.$('.nh-mueve')) && await p.evaluate(() => getComputedStyle(document.querySelector('.nh-paises strong')).opacity) === '1');
  await p.context().close();
}
await nav.close(); srv.close();
if (malas.length) { console.error(`Nuestra historia: ${malas.length} de ${casos} fallaron\n- ${malas.join('\n- ')}`); process.exit(1); }
console.log(`Nuestra historia QA OK · ${casos} casos`);
