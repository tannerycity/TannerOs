/* QA · PÁGINA DE PRECIOS (/precios/): precios fijos de v2/precios-mcfc.js,
 * extras, sedes y la calculadora que arma el mensaje de WhatsApp. */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { PLANES, EXTRAS_EN_VENTA } from '../v2/precios-mcfc.js';
const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const TIPOS = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(RAIZ, u);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type':TIPOS[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(r => srv.listen(0, r)); const BASE = `http://localhost:${srv.address().port}`;
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH, args:['--no-sandbox'] });
const revisiones = []; const revisa = (n, ok, d = '') => revisiones.push([n, !!ok, d]); const errores = [];
const p = await (await nav.newContext({ viewport:{ width:390, height:844 } })).newPage();
p.on('pageerror', e => errores.push(e.message));
await p.goto(BASE + '/precios/'); await p.waitForSelector('.mc-plan');
revisa('Un plan por tarjeta', (await p.$$('.mc-plan')).length === PLANES.length);
revisa('Ascenso sale como el más elegido', /El más elegido/.test(await p.textContent('.mc-plan-top')) && /Ascenso/.test(await p.textContent('.mc-plan-top')));
revisa('Precios fijos de los planes', /\$299/.test(await p.textContent('#planes')) && /\$599/.test(await p.textContent('#planes')) && /\$999/.test(await p.textContent('#planes')));
revisa('Un extra por tarjeta, con precio fijo', (await p.$$('.mc-extra')).length === EXTRAS_EN_VENTA.length && /Portal de familias[\s\S]*\+\$400/.test(await p.textContent('#extras')));
revisa('El portal de familias va destacado', /Portal de familias/.test(await p.textContent('.mc-extra-top')));
revisa('La sede extra dice su precio', /\$300/.test(await p.textContent('.mc-sedes')));
revisa('No dice Tannery', !/tannery/i.test(await p.textContent('body')));
revisa('La calculadora empieza en Ascenso', (await p.textContent('#cTotal')) === '$599');
await p.fill('#cSedes', '1'); await p.check('#cExtras input[value="portal_familias"]');
revisa('Ascenso + 1 sede + Portal = $1,299, termina en 99', (await p.textContent('#cTotal')) === '$1,299', await p.textContent('#cTotal'));
const liga = decodeURIComponent(await p.getAttribute('#cPedir', 'href'));
revisa('"Lo quiero así" manda su armado por WhatsApp', liga.startsWith('https://wa.me/524772464659?text=') && /Ascenso, 1 sede\(s\) extra, Portal de familias\. Total \$1,299 al mes\./.test(liga), liga);
revisa('Cabe en un celular sin scroll de lado', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
if (process.env.SHOTS) await p.screenshot({ path:`${process.env.SHOTS}/precios.png`, fullPage:true });
revisa('Sin errores de página', !errores.length, errores.join(' | '));
await nav.close(); srv.close();
const malas = revisiones.filter(r => !r[1]);
for (const [n, ok, d] of revisiones) if (!ok) console.log('FALLA', n, d);
if (malas.length) { console.log(`Precios humo FALLÓ · ${malas.length} de ${revisiones.length}`); process.exit(1); }
console.log(`Precios humo OK · ${revisiones.length} revisiones: planes, extras, sedes, calculadora y WhatsApp`);
