/* SIN SEÑAL, EL INICIO NO SALE "EN CRUDO" (19/11/2026).
 *
 * Presidencia mandó captura del inicio con letras con serif, el logo con
 * signo de interrogación e íconos gigantes. Con señal mala, sw.js servía el
 * HTML guardado del inicio, pero sus estilos, fuentes e imágenes no estaban
 * guardados y también dependían de la red.
 *
 * Esta prueba construye el sitio (dist/), lo sirve en 127.0.0.1, abre el
 * inicio con el service worker real, corta la red y recarga:
 *   1. El inicio sale con sus estilos (fondo azul de la entrada, sin serif).
 *   2. El escudo y el wordmark cargan (no el signo de interrogación).
 *   3. Los archivos con huella se guardaron en su propia caché.
 *   4. Con red, nada cambia: el HTML sigue viniendo de la red.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { execFileSync } from 'node:child_process';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
execFileSync(process.execPath, [path.join(RAIZ, 'scripts/construir.mjs')], { stdio: 'ignore' });
const DIST = path.join(RAIZ, 'dist');
const T = { '.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json' };
let pedidosHtml = 0, apagado = false, lentoMs = 0;
const srv = http.createServer((q, r) => {
  // "Sin señal": el servidor no contesta (setOffline de Chromium no corta las
  // peticiones del service worker, así que se apaga la red de verdad).
  if (apagado) { q.socket.destroy(); return; }
  if (q.url === '/?registro=1') { r.writeHead(307, { location: '/registro/' }); r.end(); return; } // como vercel.json
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DIST, p);
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  if (p.endsWith('.html')) pedidosHtml++;
  const manda = () => { r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); };
  // "Señal lenta" (26/12/2026): el HTML tarda más que la paciencia del service worker.
  if (lentoMs && p.endsWith('.html')) setTimeout(manda, lentoMs); else manda();
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

let fallos = 0, corridas = 0;
const revisa = (n, ok, d) => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d !== undefined ? `\n   ${typeof d === 'string' ? d : JSON.stringify(d)}` : ''}`); } };

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
// Nada sale de 127.0.0.1 (Supabase y analítica no se alcanzan, a propósito).
await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
const pg = await ctx.newPage();

const estado = () => pg.evaluate(() => {
  const h = document.querySelector('.tc-titular'), esc = document.querySelector('.tc-escudo'), wm = document.querySelector('.tc-wordmark');
  const ent = document.querySelector('.tc-entrada');
  return {
    fuente: h ? getComputedStyle(h).fontFamily : '',
    fondo: ent ? getComputedStyle(ent).backgroundImage : '',
    escudo: esc ? esc.complete && esc.naturalWidth > 0 : false,
    wordmark: wm ? wm.complete && wm.naturalWidth > 0 : false,
    icono: (() => { const s = document.querySelector('.tc-icono svg'); return s ? Math.round(s.getBoundingClientRect().width) : 0; })()
  };
});

await pg.goto(`${BASE}/`, { waitUntil: 'load' });
// Espera a que el service worker tome la página y guarde los archivos.
await pg.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
if (!(await pg.evaluate(() => !!navigator.serviceWorker.controller))) { await pg.reload({ waitUntil: 'load' }); await pg.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {}); }
revisa('el service worker controla el inicio', await pg.evaluate(() => !!navigator.serviceWorker.controller));
// Una recarga con el service worker al mando: así guarda el inicio y sus archivos.
await pg.reload({ waitUntil: 'load' });
await pg.waitForFunction(async () => { const c = await caches.open('tanneros-archivos-v1'); const k = await c.keys(); return k.some(r => r.url.includes('entrada.css')) && k.some(r => r.url.includes('crest-gold.png')); }, null, { timeout: 15000 }).catch(() => {});
const guardados = await pg.evaluate(async () => (await (await caches.open('tanneros-archivos-v1')).keys()).map(r => new URL(r.url).pathname));
revisa('3. se guardaron los estilos, fuentes e imágenes del inicio', ['/v2/entrada.css', '/v2/styles.css', '/brand/crest-gold.png', '/brand/wordmark-gold-400.webp'].every(u => guardados.includes(u)), guardados.slice(0, 20));
const conRed = await estado();
revisa('con red: el inicio sale con su estilo', !/serif/i.test(conRed.fuente.replace(/sans-serif/gi, '')) && /gradient/.test(conRed.fondo), conRed);

/* ---------- Sin señal ---------- */
const htmlAntes = pedidosHtml;
apagado = true;
await pg.reload({ waitUntil: 'load' }).catch(() => {});
await pg.waitForTimeout(600);
const sinRed = await estado();
revisa('1. sin señal, el inicio sale con sus estilos (fondo azul, sin serif)', /gradient/.test(sinRed.fondo) && !/serif/i.test(sinRed.fuente.replace(/sans-serif/gi, '')), sinRed);
revisa('2. sin señal, el escudo y el wordmark cargan', sinRed.escudo && sinRed.wordmark, sinRed);
revisa('1. los íconos de las puertas miden lo de siempre (no gigantes)', sinRed.icono > 0 && sinRed.icono <= 32, sinRed.icono);
revisa('sin señal, el HTML viene del guardado (no llegó al servidor)', pedidosHtml === htmlAntes, { antes: htmlAntes, despues: pedidosHtml });

/* ---------- Con red otra vez ---------- */
apagado = false;
await pg.reload({ waitUntil: 'load' });
revisa('4. con red, el HTML vuelve a venir del servidor', pedidosHtml > htmlAntes);

/* ---------- Con inicio guardado no se espera a la señal mala (26/12/2026) ----------
   Antes: hasta 8 s de pantalla vacía. Y las ligas que redirigen siguen llegando. */
lentoMs = 4000;
const tGuardado = Date.now();
await pg.goto(`${BASE}/`, { waitUntil: 'commit', timeout: 20000 }).catch(() => {});
await pg.waitForSelector('.tc-puerta.principal', { timeout: 10000 }).catch(() => {});
const msGuardado = Date.now() - tGuardado;
revisa('4b. señal lenta con inicio guardado: sale en ~1 s, no a los 8', msGuardado >= 900 && msGuardado < 3000, msGuardado);
lentoMs = 0;
await pg.waitForTimeout(3500); // termina la descarga de atrás
await pg.goto(`${BASE}/?registro=1`, { waitUntil: 'load', timeout: 20000 }).catch(() => {});
revisa('4c. /?registro=1 lleva a inscribirse, no al inicio guardado', new URL(pg.url()).pathname === '/registro/', pg.url());
await pg.goto(`${BASE}/`, { waitUntil: 'load' });

/* ---------- Pantalla sin señal (26/12/2026) ----------
   Presidencia: "no quiero que salga el foquito verde... dice conectado...
   hazlo como una animación con un baloncito". Y con 4G lento la app se
   rendía a los 8 s aunque el internet sí funcionaba. */
const SHELL = 'tanneros-shell-final-20260821';
const pantalla = () => pg.evaluate(() => ({
  modo: document.body?.dataset.modo || '',
  texto: (document.body?.innerText || '').replace(/\s+/g, ' '),
  escudo: (() => { const i = document.querySelector('.escudo img'); return !!i && i.complete && i.naturalWidth > 0 && i.src.startsWith('data:image/png'); })(),
  boton: (() => { const b = document.getElementById('b'); return b && getComputedStyle(b).display !== 'none' ? Math.round(b.getBoundingClientRect().height) : 0; })(),
  balon: !!document.querySelector('.balon svg'),
  scroll: document.documentElement.scrollWidth > innerWidth + 1,
  verde: [...document.querySelectorAll('*')].some(e => /rgb\(30, 107, 60\)|rgb\(143, 227, 168\)/.test(getComputedStyle(e).backgroundColor))
}));
const enLaApp = () => pg.waitForSelector('.tc-entrada', { timeout: 20000 }).then(() => true, () => false);

// A. Sin internet y sin inicio guardado.
await pg.evaluate(n => caches.delete(n), SHELL);
apagado = true;
await pg.goto(`${BASE}/`, { waitUntil: 'load', timeout: 20000 }).catch(() => {});
await pg.waitForFunction(() => document.body?.dataset.modo === 'sin', null, { timeout: 8000 }).catch(() => {});
const sin = await pantalla();
revisa('5. sin internet: "Se nos fue la señal", sin el "No se pudo abrir" de antes', sin.modo === 'sin' && /FUERA DE LUGAR/.test(sin.texto) && /Se nos fue la señal/.test(sin.texto) && !/No se pudo abrir/i.test(sin.texto), sin.texto);
revisa('5. con el escudo del club (del guardado) y el balón', sin.escudo && sin.balon, sin);
revisa('5. botón grande "Reintentar ahora" (≥ 64 px)', sin.boton >= 64 && /Reintentar ahora/.test(sin.texto), sin.boton);
revisa('5. avisa cuándo vuelve a buscar señal', /Buscamos señal otra vez en \d s|Buscando señal/.test(sin.texto), sin.texto);
revisa('5. sin foquito verde ni "Conectado" (REGLAS_UI §2)', !sin.verde && !/Conectado|en vivo/i.test(sin.texto), sin.texto);
revisa('5. a 390 px no hay scroll horizontal', !sin.scroll);
if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/sin-senal.png` });
apagado = false;
await pg.waitForFunction(() => document.body?.dataset.modo === 'gol', null, { timeout: 9000 }).catch(() => {});
const gol = await pantalla();
revisa('6. vuelve la señal: el balón entra a la portería, sin "Conectado"', gol.modo === 'gol' && /Golazo, ya hay señal/.test(gol.texto) && !/Conectado/i.test(gol.texto) && !gol.verde, gol.texto);
if (process.env.SHOTS) { await pg.waitForTimeout(1000); await pg.screenshot({ path: `${process.env.SHOTS}/sin-senal-gol.png` }); }
revisa('6. y entra sola a TannerOS', await enLaApp());

// B. Señal lenta (más de 8 s) y sin inicio guardado: antes se rendía.
await pg.evaluate(n => caches.delete(n), SHELL);
lentoMs = 11000;
const t0 = Date.now();
await pg.goto(`${BASE}/`, { waitUntil: 'commit', timeout: 30000 }).catch(() => {});
await pg.waitForFunction(() => document.body?.dataset.modo === 'lenta', null, { timeout: 15000 }).catch(() => {});
const lenta = await pantalla();
revisa('7. señal lenta: "La señal viene lenta", no "sin conexión"', lenta.modo === 'lenta' && /CALENTANDO EN LA BANCA/.test(lenta.texto) && /La señal viene lenta/.test(lenta.texto) && !/No hay conexión/i.test(lenta.texto), lenta.texto);
revisa('7. cuenta los segundos y no pide reintentar (sigue sola)', /Llevamos \d+ s · seguimos/.test(lenta.texto) && lenta.boton === 0, lenta.texto);
revisa('7. sin foquito verde', !lenta.verde);
if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/senal-lenta.png` });
await pg.waitForFunction(() => document.body?.dataset.modo === 'gol', null, { timeout: 15000 }).catch(() => {});
revisa('8. la descarga siguió por detrás: al llegar, golazo', (await pantalla()).modo === 'gol');
const tGol = Date.now();
const entro = await enLaApp();
revisa('8. y entra sola sin volver a esperar a la red lenta', entro && Date.now() - tGol < 6000, { entro, ms: Date.now() - tGol, total: Date.now() - t0 });
lentoMs = 0;

await browser.close(); srv.close();
console.log(fallos ? `Sin señal FAILED · ${fallos} de ${corridas}` : `Sin señal OK · ${corridas} revisiones: el inicio guardado trae sus estilos, fuentes e imágenes; con red, todo viene del servidor; sin señal y señal lenta con balón, escudo y entrada sola`);
process.exit(fallos ? 1 : 0);
