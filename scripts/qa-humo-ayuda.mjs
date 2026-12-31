/* QA · CENTRO DE AYUDA (/ayuda/): primeros pasos, por puesto, por módulo y
 * buscador. Público, sin sesión, se ve bien en un celular. */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { PRIMEROS_PASOS, POR_PUESTO, POR_MODULO } from '../v2/ayuda/manuales.js';
const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const TIPOS = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(RAIZ, u);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type':TIPOS[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(r => srv.listen(0, r)); const BASE = `http://localhost:${srv.address().port}`;
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH, args:['--no-sandbox'] });
const revisiones = []; const revisa = (n, ok, d = '') => revisiones.push([n, !!ok, d]); const errores = [];
const p = await (await nav.newContext({ viewport:{ width:390, height:844 } })).newPage();
p.on('pageerror', e => errores.push(e.message));
await p.goto(BASE + '/ayuda/'); await p.waitForSelector('.ay-card');
revisa('Abre en Empieza, uno por tarjeta', (await p.$$('.ay-card')).length === PRIMEROS_PASOS.length);
revisa('Los pasos van numerados', (await p.textContent('.ay-card .ay-num')) === '1');
revisa('No dice Tannery', !/tannery/i.test(await p.textContent('body')));
await p.click('[data-tab="puestos"]');
revisa('Por puesto: una tarjeta por puesto', (await p.$$('.ay-card')).length === POR_PUESTO.length);
revisa('La pestaña queda marcada', await p.getAttribute('[data-tab="puestos"]', 'aria-selected') === 'true' && p.url().includes('ver=puestos'));
await p.click('[data-tab="modulos"]');
revisa('Por módulo: una tarjeta por módulo', (await p.$$('.ay-card')).length === Object.keys(POR_MODULO).length);
await p.fill('#ayBuscar', 'pasar lista');
const t = await p.textContent('#ayCuerpo');
revisa('El buscador encuentra Asistencia y al Formador', /Asistencia/.test(t) && /Formador/.test(t), t.slice(0, 80));
await p.fill('#ayBuscar', 'IMPORTAR');
revisa('Buscar sin importar mayúsculas', /Sube a tus jugadores/.test(await p.textContent('#ayCuerpo')));
revisa('Buscar sin acentos: "categoria" encuentra "categoría"', await p.fill('#ayBuscar', 'categoria').then(() => p.textContent('#ayCuerpo')).then(x => /categoría/.test(x)));
await p.fill('#ayBuscar', 'zzzz');
revisa('Sin resultados lo dice', /No encontramos/.test(await p.textContent('#ayCuerpo')));
revisa('Cabe en un celular sin scroll de lado', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await p.goto('about:blank'); await p.goto(BASE + '/ayuda/?ver=modulos#cobranza'); await p.waitForSelector('#cobranza');
revisa('Liga directa a un módulo', await p.isVisible('#cobranza'));
if (process.env.SHOTS) { await p.goto(BASE + '/ayuda/'); await p.waitForSelector('.ay-card'); await p.screenshot({ path:`${process.env.SHOTS}/ayuda.png` }); }
revisa('Sin errores de página', !errores.length, errores.join(' | '));
await nav.close(); srv.close();
const malas = revisiones.filter(r => !r[1]);
for (const [n, ok, d] of revisiones) if (!ok) console.log('FALLA', n, d);
if (malas.length) { console.log(`Ayuda humo FALLÓ · ${malas.length} de ${revisiones.length}`); process.exit(1); }
console.log(`Ayuda humo OK · ${revisiones.length} revisiones: primeros pasos, por puesto, por módulo, buscador y celular`);
