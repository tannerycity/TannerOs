/* CUMPLEAÑOS DEL STAFF EN LA LLAVE (/usuarios/), en Chromium.
 *
 * Pedido (21/12/2026): "cuando pongo los cumpleaños de los profes, primero me
 * dice que no es la fecha y luego ya deja". Se escribe la fecha tecla por
 * tecla como lo hace una persona y se revisan las fronteras (ISTQB).
 * Las reglas puras están en qa-cumple-staff.mjs.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ nombre: n, ok, detalle: d });
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });

async function abre({ escribe }) {
  const p = await nav.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-MX' });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  await p.addInitScript(({ escribe }) => {
    const R = {
      v2_my_context: () => [{ user_id: 'u1', display_name: 'Mich', organization_id: 'o1', organization_name: 'Tannery City FC', organization_slug: 'tannery-city-fc', role: 'Presidencia', is_owner: false }],
      v2_my_modules: () => [{ module_code: 'users', enabled: true, can_read: true, can_write: escribe }],
      v2_my_navigation: () => ['inicio', 'usuarios'].map(c => ({ module_code: c, enabled: true, can_read: true, can_write: escribe })),
      v2_users_admin: () => ({ members: [{ membershipId: 'm1', userId: 'u2', displayName: 'Crespo', username: 'crespo', email: 'crespo@staff.tanneros.invalid', role: 'Contabilidad', roleCode: 'accounting', active: true }], invitations: [] }),
      v2_guardian_access: () => [],
      v2_category_staff: () => ({ categories: [], byUser: {} }),
      v2_staff_without_account: () => [{ id: 'st-checo', fullName: 'Checo Martínez', title: 'Formador', level: 'formador' }],
      v2_link_staff_account: prm => ({ staffId: prm.staff_id, userId: prm.user_id }),
      v2_save_staff_member: () => ({ id: 'st-nuevo' }),
      v2_set_member_birthday: prm => { if (prm.birth_date && (prm.birth_date < '1920-01-01' || prm.birth_date > new Date().toISOString().slice(0, 10))) throw new Error('Fecha de nacimiento fuera de rango'); return null; }
    };
    window.__llamadas = [];
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (n, prm) => { window.__llamadas.push({ n, prm }); try { return { data: R[n] ? R[n](prm) : null, error: null }; } catch (e) { return { data: null, error: { message: e.message } }; } },
      functions: { invoke: async (fn, { body }) => { window.__llamadas.push({ n: fn, prm: body }); return { data: { user_id: 'u-checo', username: body.username, temporary_password: 'Tmp-1234' }, error: null }; } },
      from: () => ({ select() { return this; }, eq() { return this; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }),
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { escribe });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}' }));
  await p.goto(BASE + '/v2/usuarios/', { waitUntil: 'domcontentloaded' });
  return p;
}


const cumples = p => p.evaluate(() => window.__llamadas.filter(l => l.n === 'v2_set_member_birthday').map(l => l.prm.birth_date));
const aviso = p => p.textContent('#profileMessage').then(t => t.trim());
async function abreFicha() {
  const p = await abre({ escribe: true });
  await p.waitForSelector('[data-person-id="m1"]', { timeout: 8000 });
  await p.click('[data-person-id="m1"]');
  await p.waitForSelector('#memberDrawer:not(.hidden)');
  return p;
}
// Escribe la fecha como una persona: día, mes y año, tecla por tecla.
async function teclea(p, dd, mm, aaaa) {
  // El orden de los segmentos (dd/mm o mm/dd) depende del Chromium: se mide en
  // un campo de prueba aparte, para no disparar guardados de más.
  await p.evaluate(() => { const i = document.createElement('input'); i.type = 'date'; i.id = '__orden'; document.getElementById('memberDrawer').prepend(i); });
  await p.click('#__orden', { position: { x: 12, y: 12 } }); await p.keyboard.type('01022000');
  const mesPrimero = await p.inputValue('#__orden') === '2000-01-02';
  await p.evaluate(() => document.getElementById('__orden').remove());
  await p.click('#memberBirth', { position: { x: 12, y: 12 } });
  await p.keyboard.type((mesPrimero ? mm + dd : dd + mm) + aaaa, { delay: 40 });
}

{ // Partición válida: el caso del reporte (02/12/1997) tecla por tecla.
  const p = await abreFicha();
  const avisos = [];
  await p.exposeFunction('__aviso', t => avisos.push(t));
  await p.evaluate(() => new MutationObserver(() => window.__aviso(document.getElementById('profileMessage').textContent.trim())).observe(document.getElementById('profileMessage'), { childList: true, subtree: true, characterData: true }));
  await teclea(p, '02', '12', '1997');
  await p.waitForTimeout(400);
  revisa('[teclear] el campo queda en 1997-12-02', await p.inputValue('#memberBirth') === '1997-12-02', await p.inputValue('#memberBirth'));
  const ll = await cumples(p);
  revisa('[teclear] se manda una sola vez y con el año completo', JSON.stringify(ll) === '["1997-12-02"]', JSON.stringify(ll));
  revisa('[teclear] nunca dice que no es la fecha mientras escribes', !avisos.some(t => /rango|no es una fecha|no existe|todavía no llega|1920/i.test(t)), JSON.stringify(avisos));
  revisa('[teclear] al final dice que se guardó', /Cumpleaños guardado/.test(await aviso(p)));
  // Salir del campo con el año ya completo no lo vuelve a mandar.
  await p.click('#memberDrawer h2, #memberDrawer header', { force: true }).catch(() => {});
  await p.waitForTimeout(200);
  revisa('[teclear] salir del campo no lo manda otra vez ni borra el aviso', (await cumples(p)).length === 1 && /Cumpleaños guardado/.test(await aviso(p)), await aviso(p));
  await p.close();
}
{ // Frontera inferior: 31/12/1919 no se manda; 01/01/1920 sí.
  const p = await abreFicha();
  await teclea(p, '31', '12', '1919'); await p.waitForTimeout(300);
  revisa('[frontera] 31/12/1919 no se manda', (await cumples(p)).length === 0, JSON.stringify(await cumples(p)));
  revisa('[frontera] 31/12/1919 avisa en lenguaje de club', /de 1920 en adelante/.test(await aviso(p)), await aviso(p));
  revisa('[frontera] el campo no se borra solo (puedes corregir el año)', await p.inputValue('#memberBirth') === '1919-12-31', await p.inputValue('#memberBirth'));
  await p.fill('#memberBirth', '1920-01-01'); await p.dispatchEvent('#memberBirth', 'change'); await p.waitForTimeout(300);
  revisa('[frontera] 01/01/1920 se guarda', JSON.stringify(await cumples(p)) === '["1920-01-01"]', JSON.stringify(await cumples(p)));
  await p.close();
}
{ // Frontera superior: hoy se guarda; mañana no.
  const p = await abreFicha();
  const f = d => { const x = new Date(); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  revisa('[frontera] el máximo del campo es hoy en hora local', await p.getAttribute('#memberBirth', 'max') === f(0), await p.getAttribute('#memberBirth', 'max'));
  await p.fill('#memberBirth', f(1)); await p.dispatchEvent('#memberBirth', 'change'); await p.waitForTimeout(300);
  revisa('[frontera] mañana no se manda y avisa', (await cumples(p)).length === 0 && /todavía no llega/.test(await aviso(p)), await aviso(p));
  await p.fill('#memberBirth', f(0)); await p.dispatchEvent('#memberBirth', 'change'); await p.waitForTimeout(300);
  revisa('[frontera] hoy se guarda', JSON.stringify(await cumples(p)) === JSON.stringify([f(0)]), JSON.stringify(await cumples(p)));
  await p.close();
}
{ // Año a medias y salir del campo: pide terminarlo, no manda nada.
  const p = await abreFicha();
  await teclea(p, '02', '12', '19'); await p.waitForTimeout(200);
  revisa('[a medias] con "19" de año no se manda nada', (await cumples(p)).length === 0);
  revisa('[a medias] mientras escribes no hay regaño', (await aviso(p)) === '', await aviso(p));
  await p.evaluate(() => document.getElementById('memberBirth').blur()); await p.waitForTimeout(200);
  revisa('[a medias] al salir pide las 4 cifras del año', /4 cifras/.test(await aviso(p)), await aviso(p));
  await p.close();
}
{ // Borrar el cumpleaños manda null una vez.
  const p = await abreFicha();
  await p.fill('#memberBirth', '1990-05-10'); await p.dispatchEvent('#memberBirth', 'change'); await p.waitForTimeout(200);
  await p.fill('#memberBirth', ''); await p.dispatchEvent('#memberBirth', 'change'); await p.waitForTimeout(300);
  revisa('[borrar] guarda y luego borra (null)', JSON.stringify(await cumples(p)) === '["1990-05-10",null]', JSON.stringify(await cumples(p)));
  revisa('[borrar] dice que se borró', /Cumpleaños borrado/.test(await aviso(p)), await aviso(p));
  await p.close();
}

revisa('sin errores de página', errores.length === 0, errores.join('\n   '));
await nav.close(); srv.close();
const fallas = revisiones.filter(r => !r.ok);
for (const f of fallas) console.error(` - ${f.nombre}${f.detalle ? `\n   ${f.detalle}` : ''}`);
console.log(fallas.length ? `Cumpleaños staff humo FAILED · ${fallas.length} de ${revisiones.length}`
  : `Cumpleaños staff humo OK · ${revisiones.length} revisiones en Chromium: tecla por tecla, fronteras 1919/1920 y hoy/mañana, año a medias y borrar`);
process.exit(fallas.length ? 1 : 0);
