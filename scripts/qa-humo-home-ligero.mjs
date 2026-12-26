/* HOME LIGERO (26/12/2026). Mich: "el home tarda en abrir... quiero mejorar la
 * experiencia del papá". A un papá sin sesión no se le baja el vestidor del
 * staff; y quien sí lo necesita lo recibe completo, aunque toque muy rápido. */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

let casos = 0, fallos = 0;
const revisa = (n, ok, d = '') => { casos++; if (!ok) { fallos++; console.error(` - ${n} :: ${typeof d === 'string' ? d : JSON.stringify(d)}`); } };

const papa = { user: { id: 'p', app_metadata: { portal: 'familias' } } }, staff = { user: { id: 's', app_metadata: {} } };

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });

async function abre({ sesion = null, appLenta = 0, appCaida = false, sinSenal = false } = {}) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), pg = await ctx.newPage();
  const pedidos = [], errs = [], op = { appCaida, sinSenal };
  pg.on('request', q => pedidos.push(new URL(q.url()).pathname)); pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(s => {
    if (s) localStorage.setItem('sb-pacnegivzgxpanphrnwp-auth-token', JSON.stringify(s));
    window.__f = { auth: { getSession: async () => ({ data: { session: s } }), getUser: async () => ({ data: { user: s?.user } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithPassword: async c => { window.__intentos = (window.__intentos || 0) + 1; window.__cred = c; return { error: new Error('Invalid login credentials') }; } }, rpc: async () => ({ data: null, error: null }) };
  }, sesion);
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.route('**/v2/supabase-client.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const createClient=()=>window.__f' }));
  await pg.route('**/v2/app.js*', async r => { if (op.appCaida) return r.abort(); if (appLenta) await new Promise(x => setTimeout(x, appLenta)); return r.continue(); });
  await pg.route('**/manifest.webmanifest?senal=*', r => op.sinSenal ? r.abort() : r.fulfill({ body: '{}' }));
  await pg.goto(BASE + '/'); await pg.waitForTimeout(500);
  return { ctx, pg, pedidos, errs, op };
}
const VESTIDOR = ['/v2/app.js', '/v2/shell.js', '/v2/shell.css', '/v2/radiografia.css'];

{ // La regla, sola.
  const { ctx, pg } = await abre();
  const regla = await pg.evaluate(async ({ papa, staff }) => {
    const { cuandoCargaElVestidor: f } = await import('/v2/entrada-arranque.js');
    const c = ([search = '', hash = '', sesion = null, pase = null]) => f({ loc: { search, hash }, sesion, store: { getItem: () => pase } });
    return { nadie: [[], ['?club=leon-norte']].map(c), papa: c(['', '', papa]), staff: c(['', '', staff]),
      ligas: [['', '#staff'], ['?alta=1'], ['?recovery=1'], ['', '#type=recovery'], ['', '', null, '1']].map(c) };
  }, { papa, staff });
  revisa('sin sesión: hasta que toque', regla.nadie.every(x => x === 'al-tocar'), regla);
  revisa('papá con sesión: después de Home; staff: de inmediato', regla.papa === 'luego' && regla.staff === 'ya', regla);
  revisa('las ligas que piden el login: de inmediato', regla.ligas.every(x => x === 'ya'), regla);
  await ctx.close(); }

{ const { ctx, pg, pedidos, errs } = await abre();
  revisa('un papá sin sesión no baja nada del vestidor ni Supabase', ![...VESTIDOR, '/v2/supabase-client.js', '/vendor/supabase-js.mjs'].some(u => pedidos.includes(u)), pedidos);
  revisa('y sus puertas están listas', await pg.isVisible('.tc-puerta.principal') && await pg.isVisible('.tc-puerta.oro') && !errs.length, errs);
  await pg.click('#abreStaff'); await pg.waitForSelector('#forgotPassword', { timeout: 5000 }).catch(() => {});
  revisa('al tocar "Soy del staff" llega completo, con sus estilos', VESTIDOR.every(u => pedidos.includes(u)) && await pg.isVisible('#forgotPassword') && !(await pg.$('link[data-href]')));
  await ctx.close(); }

{ // Más rápido que su señal: escribe y manda antes de que llegue la app.
  const { ctx, pg, errs } = await abre({ appLenta: 1500 });
  await pg.click('#abreStaff'); await pg.fill('#email', 'brandon'); await pg.fill('#password', 'secreto-123'); await pg.press('#password', 'Enter');
  revisa('le dice que está entrando', await pg.textContent('#authSubmit') === 'Entrando…');
  await pg.waitForFunction(() => window.__intentos, null, { timeout: 6000 }).catch(() => {});
  revisa('su intento se manda solo, una vez', await pg.evaluate(() => window.__intentos === 1 && window.__cred.password === 'secreto-123'));
  revisa('la contraseña nunca sale en la dirección', !/secreto|password/.test(pg.url()) && !errs.length, pg.url());
  await ctx.close(); }

{ // Sin señal al tocar: avisa, y al volver la señal el mismo botón lo saca adelante.
  // Unos navegadores reintentan ahí mismo; otros recuerdan el módulo caído y Home se recarga en el login.
  const { ctx, pg, op } = await abre({ appCaida: true, sinSenal: true });
  await pg.click('#abreStaff'); await pg.fill('#email', 'brandon'); await pg.fill('#password', 'secreto-123'); await pg.click('#authSubmit');
  await pg.waitForTimeout(400);
  revisa('sin señal lo dice y deja reintentar', /Revisa tu señal/.test(await pg.textContent('#authMessage')) && await pg.isEnabled('#authSubmit') && !/secreto/.test(pg.url()));
  op.appCaida = op.sinSenal = false; await pg.click('#authSubmit');
  await pg.waitForSelector('#forgotPassword', { timeout: 8000 }).catch(() => {});
  if (!(await pg.evaluate(() => window.__intentos))) { await pg.fill('#password', 'secreto-123'); await pg.click('#authSubmit'); }
  await pg.waitForFunction(() => window.__intentos === 1, null, { timeout: 6000 }).catch(() => {});
  revisa('al volver la señal, entra con su usuario puesto', await pg.evaluate(() => window.__intentos === 1 && /^brandon/.test(window.__cred.email)) && !/secreto/.test(pg.url()));
  await ctx.close(); }

{ // Hay señal pero el módulo quedó caído: se recarga en el login, con su usuario y sin su contraseña.
  const { ctx, pg, op } = await abre({ appCaida: true });
  await pg.click('#abreStaff'); await pg.fill('#email', 'brandon'); await pg.fill('#password', 'secreto-123');
  const recarga = pg.waitForEvent('load', { timeout: 8000 }).then(() => true, () => false);
  await pg.click('#authSubmit'); const recargo = await recarga; op.appCaida = false;
  await pg.waitForSelector('#authForm', { state: 'visible', timeout: 5000 }).catch(() => {});
  revisa('con señal y el módulo caído, recarga en el login', recargo && new URL(pg.url()).hash === '#staff' && await pg.isVisible('#authForm'), pg.url());
  revisa('conserva el usuario, nunca la contraseña', await pg.inputValue('#email') === 'brandon' && await pg.inputValue('#password') === '' && !(await pg.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }))).includes('secreto'));
  await ctx.close(); }

for (const [n, sesion] of [['papá', papa], ['staff', staff]]) {
  const { ctx, pg, pedidos, errs } = await abre({ sesion }); await pg.waitForTimeout(500);
  revisa(`${n} con sesión: la app llega sola`, pedidos.includes('/v2/app.js') && !errs.length, errs);
  revisa(`${n} con sesión: sólo el papá adelanta su portal`, pedidos.includes('/familias/') === (n === 'papá'));
  await ctx.close(); }

await nav.close(); srv.close();
if (fallos) { console.error(`Home ligero FAILED · ${fallos} de ${casos}`); process.exit(1); }
console.log(`Home ligero OK · ${casos} revisiones: el papá no baja el vestidor; el staff lo recibe completo aunque toque antes de tiempo`);
