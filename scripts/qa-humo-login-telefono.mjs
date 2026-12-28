/* ENTRAR CON EL TELÉFONO (30/11/2026, h109).
 *
 * Presidencia: "que puedan entrar con su número si se lo ponemos... para que
 * sea más fácil, y que eso aplique para todos". Checo escribía su teléfono y
 * lo que viajaba al servidor era 4776…@staff.tanneros.invalid, una cuenta que
 * no existe.
 *
 * Levanta la entrada REAL (index.html + app.js) con un Supabase falso y revisa:
 *   · el campo dice "Usuario, teléfono o correo";
 *   · con teléfono y contraseña buena se pide v2_public_staff_login y se entra
 *     con el correo que devuelve (escrito con espacios, paréntesis o +52);
 *   · con teléfono y contraseña mala sale un mensaje de teléfono, sin pedir
 *     correo y sin decir si ese número tiene cuenta;
 *   · con usuario a secas NO se pregunta por teléfono: entra como siempre.
 */
import { chromium } from 'playwright-core';
import { casosTanoLogin } from './casos-tano-login.mjs';
import { casosTelefono } from './casos-telefono.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(4813, r));

const revisiones = [], errores = [];
const revisa = (nombre, ok, detalle = '') => revisiones.push({ nombre, ok, detalle });
const navegador = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });

async function abre() {
  const p = await navegador.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
  await p.addInitScript(() => {
    window.__llamadas = []; window.__entradas = [];
    window.__fakeSupabase = {
      auth: {
        getSession: async () => ({ data: { session: null } }),
        getUser: async () => ({ data: { user: null } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        // Sólo registra con qué correo se intentó; siempre rechaza para quedarse en la entrada.
        signInWithPassword: async ({ email, password }) => { window.__entradas.push({ email, password }); return { data: {}, error: { message: 'Invalid login credentials' } }; },
      },
      rpc: async (name, params) => {
        window.__llamadas.push({ name, params });
        if (name === 'v2_public_staff_login') {
          const tel = String(params.identificador || '').replace(/\D/g, '').slice(-10);
          return { data: { login: tel === '4776314250' && params.contrasena === 'Checo-2026' ? 'checo2097@staff.tanneros.invalid' : null }, error: null };
        }
        return { data: null, error: null };
      },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
    };
  });
  await p.route('**/v2/supabase-client.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await p.goto('http://127.0.0.1:4813/?vestidor', { waitUntil: 'domcontentloaded' });
  // Primero salen las puertas (Familias / Staff): se toca "Staff", como lo haría Checo.
  await p.waitForSelector('#abreStaff', { state: 'visible', timeout: 8000 }).catch(() => {});
  if (await p.isVisible('#abreStaff').catch(() => false)) await p.click('#abreStaff');
  await p.waitForSelector('#email', { state: 'visible', timeout: 8000 });
  return p;
}

async function entra(p, usuario, pass) {
  await p.evaluate(() => { window.__llamadas = []; window.__entradas = []; });
  await p.fill('#email', usuario); await p.fill('#password', pass);
  await p.click('#authSubmit');
  await p.waitForFunction(() => window.__entradas.length > 0, null, { timeout: 4000 }).catch(() => {});
  await p.waitForTimeout(150);
  return p.evaluate(() => ({ llamadas: window.__llamadas.map((l) => l.name), entradas: window.__entradas.map((e) => e.email), msg: document.getElementById('authMessage')?.textContent || '' }));
}

const p = await abre();
revisa('el campo dice "Usuario, teléfono o correo"', (await p.textContent('#credentialLabel')).trim() === 'Usuario, teléfono o correo');

let r = await entra(p, '477 631 4250', 'Checo-2026');
revisa('teléfono + contraseña buena: se pregunta al servidor y se entra con el correo de la cuenta', r.llamadas.includes('v2_public_staff_login') && r.entradas[0] === 'checo2097@staff.tanneros.invalid', JSON.stringify(r));
r = await entra(p, '+52 (477) 631-4250', 'Checo-2026');
revisa('también con +52, paréntesis y guiones', r.entradas[0] === 'checo2097@staff.tanneros.invalid', JSON.stringify(r));

r = await entra(p, '4776314250', 'otra-cosa-mal');
revisa('teléfono + contraseña mala: mensaje de teléfono, sin pedir correo', /No pudimos entrar con ese teléfono/.test(r.msg) && !/correo completo/.test(r.msg), r.msg);
const msgOtro = (await entra(p, '5550000000', 'otra-cosa-mal')).msg;
revisa('el mensaje es el mismo para un teléfono que no tiene cuenta', msgOtro === r.msg, msgOtro + ' | ' + r.msg);

r = await entra(p, 'checo2097', 'Checo-2026');
revisa('con usuario a secas no se pregunta por teléfono y entra como siempre', !r.llamadas.includes('v2_public_staff_login') && r.entradas[0] === 'checo2097@staff.tanneros.invalid', JSON.stringify(r));

await casosTanoLogin({ navegador, base: 'http://127.0.0.1:4813', revisa, errores });
await casosTelefono({ navegador, base: 'http://127.0.0.1:4813', revisa, errores });

await navegador.close(); srv.close();
const malas = revisiones.filter((x) => !x.ok);
for (const m of malas) console.error(` - ${m.nombre} :: ${m.detalle}`);
for (const e of errores) console.error(' ! ' + e);
if (malas.length || errores.length) { console.error(`Login con teléfono FAILED · ${malas.length} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Login con teléfono OK · ${revisiones.length} revisiones: el staff entra con su número, sin delatar qué números tienen cuenta`);
