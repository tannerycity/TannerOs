/* CREDENCIAL TANNER · LA PÁGINA QUE ABRE EL QR (01/12/2026, h110).
 *
 * Levanta /v2/credencial/ REAL con la función `credencial` falsa y revisa:
 *   · activo con permiso de imagen: foto, nombre, categoría, dorsal, folio;
 *   · activo sin permiso: iniciales, sin foto;
 *   · de baja: "Credencial no vigente" sin nombre ni foto;
 *   · código mal escrito: "no válida" sin preguntar al servidor;
 *   · la hora de verificación corre (una captura vieja no sirve);
 *   · nombres con HTML se enseñan como texto; cabe a 390 px.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(4817, r));
const revisiones = [], errores = [];
const revisa = (nombre, ok, detalle = '') => revisiones.push({ nombre, ok, detalle });
const navegador = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });

const FOTO = 'https://fotos.example/firmada.png';
async function abre(hash, respuesta) {
  const p = await navegador.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
  await p.addInitScript((resp) => {
    window.__llamadas = [];
    window.__fake = { functions: { invoke: async (nombre, { body }) => { window.__llamadas.push({ nombre, body }); return { data: resp, error: null }; } } };
  }, respuesta);
  await p.route('**/v2/supabase-client.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fake; }' }));
  // La regla más reciente gana: primero se bloquea todo lo de fuera y después se deja pasar la foto.
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await p.route(FOTO, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(path.join(RAIZ, 'icon-180.png')) }));
  await p.goto(`http://127.0.0.1:4817/v2/credencial/${hash}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !document.getElementById('crCard').classList.contains('cr-cargando'), null, { timeout: 5000 });
  return p;
}
const TOKEN = '#AbCdEfGhIjKlMnOpQrStUv';
const txt = (p) => p.evaluate(() => document.getElementById('crCard').innerText.replace(/\s+/g, ' '));

let p = await abre(TOKEN, { estado: 'activo', club: 'Tannery City FC', nombre: 'Santiago <img src=x onerror="window.__xss=1">', categoria: 'T10', dorsal: '10', folio: 'Tanner077', foto: FOTO, verificado: new Date().toISOString() });
let t = await txt(p);
revisa('activo: "Tanner activo", club, categoría, dorsal y folio', /Tanner activo/.test(t) && /Tannery City FC/.test(t) && /T10/.test(t) && /10/.test(t) && /Tanner077/.test(t), t);
revisa('le manda al servidor sólo el código', JSON.stringify(await p.evaluate(() => window.__llamadas)) === JSON.stringify([{ nombre: 'credencial', body: { token: 'AbCdEfGhIjKlMnOpQrStUv' } }]));
revisa('con permiso de imagen sale la foto', await p.$eval('img.cr-foto', (i) => i.getAttribute('src')) === FOTO);
revisa('el nombre con HTML se enseña como texto', /Santiago <img/.test(t) && !(await p.evaluate(() => window.__xss)));
const h1 = await p.textContent('#crReloj'); await p.waitForTimeout(1300); const h2 = await p.textContent('#crReloj');
revisa('la hora de verificación corre en vivo', h1 !== h2, h1 + ' / ' + h2);
if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/credencial-verifica.png`, fullPage: true });
revisa('cabe a 390 px sin scroll de lado', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  revisa('nada se sale de la tarjeta (nombre largo, folio)', await p.evaluate(() => { const c = document.getElementById('crCard').getBoundingClientRect(); return [...document.querySelectorAll('#crCard *')].every((e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= c.left - 0.5 && r.right <= c.right + 0.5); }); }));
  revisa('la foto sí se carga', await p.$eval('img.cr-foto', (i) => i.complete && i.naturalWidth > 0));
await p.close();

p = await abre(TOKEN, { estado: 'activo', club: 'Tannery City FC', nombre: 'Valentina Ruiz', categoria: 'T8' });
revisa('sin permiso de imagen: iniciales, sin foto', !(await p.$('img.cr-foto')) && (await p.textContent('.cr-sin-foto')).trim() === 'VR');
await p.close();

p = await abre(TOKEN, { estado: 'no_vigente', club: 'Tannery City FC' });
t = await txt(p);
revisa('de baja: "no vigente", sin nombre, foto ni datos', /Credencial no vigente/.test(t) && !(await p.$('.cr-foto')) && !(await p.$('.cr-datos')), t);
await p.close();

p = await abre('#<script>', { estado: 'activo', nombre: 'No debería salir' });
t = await txt(p);
revisa('código mal escrito: "no válida" sin preguntar al servidor', /Credencial no válida/.test(t) && (await p.evaluate(() => window.__llamadas.length)) === 0, t);
await p.close();

await navegador.close(); srv.close();
const malas = revisiones.filter((x) => !x.ok);
for (const m of malas) console.error(` - ${m.nombre} :: ${m.detalle}`);
for (const e of errores) console.error(' ! ' + e);
if (malas.length || errores.length) { console.error(`Credencial verificación FAILED · ${malas.length} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Credencial verificación OK · ${revisiones.length} revisiones: activo con y sin foto, de baja sin nombre, código inválido y hora en vivo`);
