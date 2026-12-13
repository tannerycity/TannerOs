/* UNIFORMES EN EL ADMIN (h121, Fase 2 del uniforme del Tanner, 13/12/2026).
 *
 * Mich: "como admin ponerle así de ya tiene sus uniformes, o está en pedido, o
 * no ha pedido". Uniformado = 2 jerseys. Levanta Jugadores REAL con un
 * Supabase falso y revisa:
 *   · el aviso "N de M con sus 2 uniformes" arriba de la lista;
 *   · la hoja: pestañas por grupo, avance por categoría, y en "Les falta"
 *     los atajos "Ya tiene 1/2 de antes" y WhatsApp con la liga al portal;
 *   · marcar "Ya tiene 2 de antes" lo guarda (v2_set_uniforme_antes) y lo pasa
 *     a Uniformados sin recargar; si el servidor falla, lo dice en la fila;
 *   · sin permiso de escritura no hay botones de marcar (pero sí WhatsApp);
 *   · si v2_uniformes no responde, no sale nada (la lista sigue igual).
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
await new Promise(r => srv.listen(4799, r));

const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ nombre: n, ok, detalle: d });
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });

const PLANTEL = [
  { id: 'p1', first_name: 'Ana Sofía', last_name: 'López', status: 'active', status_value: 'active', category: 'T10', jersey_number: '7', guardian_phone: '4771234567' },
  { id: 'p2', first_name: 'Gianluca', last_name: 'Enríquez', status: 'active', status_value: 'active', category: 'T10', jersey_number: '10', guardian_phone: '4777654321' },
  { id: 'p3', first_name: 'Leo', last_name: 'Ruiz', status: 'active', status_value: 'active', category: 'T6', jersey_number: null, guardian_phone: null },
  { id: 'p4', first_name: 'Iker', last_name: 'Mora', status: 'active', status_value: 'active', category: 'T6', jersey_number: '3', guardian_phone: '4770000000' },
  { id: 'p5', first_name: 'Baja', last_name: 'Ya No', status: 'withdrawn', status_value: 'withdrawn', category: 'T6' }
];
const UNIFORMES = [
  { playerId: 'p1', meta: 2, antes: 0, entregados: 2, enCamino: 0, porPagar: 0 },   // uniformada
  { playerId: 'p2', meta: 2, antes: 0, entregados: 1, enCamino: 0, porPagar: 0 },   // le falta 1
  { playerId: 'p3', meta: 2, antes: 0, entregados: 0, enCamino: 0, porPagar: 0 },   // sin nada, sin teléfono
  { playerId: 'p4', meta: 2, antes: 0, entregados: 0, enCamino: 2, porPagar: 0 }    // en camino
];

async function abre(extra = {}) {
  const p = await nav.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  await p.addInitScript(({ PLANTEL, UNIFORMES, extra }) => {
    const mk = l => l.map(([c, w]) => ({ module_code: c, enabled: true, can_read: true, can_write: w }));
    const R = Object.assign({
      v2_my_context: [{ user_id: 'u1', display_name: 'Zul', organization_id: 'o1', organization_name: 'Tannery City FC', role: 'Operaciones', is_owner: false }],
      v2_my_modules: mk([['players', true]]),
      v2_my_navigation: mk([['jugadores', true]]),
      v2_players: PLANTEL, v2_player_categories: [{ id: 'c6', name: 'T6' }, { id: 'c10', name: 'T10' }],
      v2_uniformes: UNIFORMES, v2_withdrawal_requests: [], v2_stale_active_players: []
    }, extra);
    window.__llamadas = [];
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (n, params) => {
        window.__llamadas.push({ n, params });
        if (R.__fallos?.[n]) return { data: null, error: { message: R.__fallos[n] } };
        if (n === 'v2_set_uniforme_antes') return { data: { meta: 2, antes: params.jerseys, entregados: params.jerseys, enCamino: 0, porPagar: 0 }, error: null };
        return { data: R[n] ?? null, error: null };
      },
      storage: { from: () => ({ createSignedUrl: async () => ({ data: null }), createSignedUrls: async () => ({ data: [] }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { PLANTEL, UNIFORMES, extra });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: 'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  await p.goto('http://127.0.0.1:4799/v2/jugadores/', { waitUntil: 'domcontentloaded' });
  return p;
}
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(x => x.n === n).map(x => x.params), n);
const filas = p => p.$$eval('.uni-fila strong', n => n.map(x => x.firstChild.textContent.trim()));

/* ---------- Aviso y hoja ---------- */
{
  const p = await abre();
  await p.waitForSelector('#uniformes .uni-banner', { timeout: 8000 }).catch(() => {});
  const aviso = (await p.textContent('#uniformes').catch(() => '')).replace(/\s+/g, ' ');
  revisa('[aviso] cuenta sólo activos: 1 de 4 con sus 2', /1 de 4 con sus 2 uniformes/.test(aviso), aviso);
  revisa('[aviso] y a cuántos les falta', /A 2 les falta/.test(aviso), aviso);
  await p.click('#abrirUniformes');
  await p.waitForSelector('.uni-hoja', { timeout: 4000 });
  const tabs = await p.$$eval('.uni-tab', n => n.map(x => x.textContent.trim()));
  revisa('[hoja] pestañas por grupo con su cuenta', JSON.stringify(tabs) === JSON.stringify(['Les falta · 2', 'Por pagar · 0', 'En camino · 1', 'Uniformados · 1']), JSON.stringify(tabs));
  const cats = await p.$$eval('.uni-cat', n => n.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  revisa('[hoja] avance por categoría, en el orden del club (T6 antes que T10)', /^T6/.test(cats[0] || '') && /0\/2 uniformados · 1 en camino/.test(cats[0]) && /^T10/.test(cats[1] || '') && /1\/2 uniformados/.test(cats[1]), JSON.stringify(cats));
  revisa('[hoja] abre en "Les falta": Leo y Gianluca', JSON.stringify((await filas(p)).sort()) === JSON.stringify(['Gianluca Enríquez', 'Leo Ruiz']), JSON.stringify(await filas(p)));
  const wa = await p.getAttribute('.uni-fila[data-id="p2"] .uni-acc a', 'href');
  revisa('[whatsapp] al papá de Gianluca, con lada 52', /^https:\/\/wa\.me\/524777654321\?text=/.test(wa || ''), wa);
  const texto = decodeURIComponent((wa || '').split('text=')[1] || '');
  revisa('[whatsapp] el mensaje dice cuánto le falta, su número y la liga a su portal', /a Gianluca le falta 1 uniforme/.test(texto) && /#10/.test(texto) && /\/familias\/\?tab=tienda/.test(texto) && /Tannery City FC/.test(texto), texto);
  revisa('[whatsapp] sin teléfono, no hay botón (Leo)', !(await p.$('.uni-fila[data-id="p3"] .uni-acc a')));
  revisa('[marcar] a Gianluca (ya tiene 1) sólo le ofrece "Ya tiene 2"', JSON.stringify(await p.$$eval('.uni-fila[data-id="p2"] [data-antes]', n => n.map(x => x.textContent))) === JSON.stringify(['Ya tiene 1 de antes', 'Ya tiene 2 de antes']), JSON.stringify(await p.$$eval('.uni-fila[data-id="p2"] [data-antes]', n => n.map(x => x.textContent))));
  await p.click('.uni-fila[data-id="p3"] [data-antes="2"]');
  await p.waitForFunction(() => !document.querySelector('.uni-fila[data-id="p3"]'), null, { timeout: 4000 }).catch(() => {});
  const g = await llamadas(p, 'v2_set_uniforme_antes');
  revisa('[marcar] "Ya tiene 2 de antes" se guarda con su club y su Tanner', g.length === 1 && g[0].organization_id === 'o1' && g[0].player_id === 'p3' && g[0].jerseys === 2, JSON.stringify(g));
  revisa('[marcar] y sale de "Les falta" sin recargar', !(await p.$('.uni-fila[data-id="p3"]')) && /Les falta · 1/.test(await p.textContent('.uni-tabs')));
  revisa('[marcar] el aviso de arriba ya cuenta 2 de 4', /2 de 4 con sus 2 uniformes/.test(await p.textContent('#uniformes')));
  await p.click('[data-grupo="listos"]');
  const listos = await p.textContent('.uni-cuerpo');
  revisa('[uniformados] Leo aparece con "2 de antes" y se puede quitar la marca', /Leo Ruiz/.test(listos) && /2\/2 · 2 de antes/.test(listos) && !!(await p.$('.uni-fila[data-id="p3"] [data-antes="0"]')), listos.replace(/\s+/g, ' ').slice(0, 300));
  revisa('[uniformados] a quien ya tiene sus 2 no se le manda WhatsApp', !(await p.$('.uni-fila[data-id="p1"] .uni-acc a')));
  revisa('[hoja] no se sale a 390px', await p.evaluate(() => document.querySelector('.uni-hoja').scrollWidth <= document.querySelector('.uni-hoja').clientWidth + 1));
  if (process.env.SHOTS) { await p.click('[data-grupo="falta"]'); await p.screenshot({ path: `${process.env.SHOTS}/uniformes-admin.png` }); }
  await p.keyboard.press('Escape');
  revisa('[hoja] Escape la cierra', !(await p.$('.uni-hoja')));
  await p.close();
}

/* ---------- Si el servidor falla al marcar ---------- */
{
  const p = await abre({ __fallos: { v2_set_uniforme_antes: 'Es una demo: puedes ver todo, pero los cambios no se guardan.' } });
  await p.waitForSelector('#abrirUniformes', { timeout: 8000 });
  await p.click('#abrirUniformes');
  await p.click('.uni-fila[data-id="p2"] [data-antes="2"]');
  await p.waitForSelector('.uni-nota.mal', { timeout: 4000 }).catch(() => {});
  revisa('[falla] lo dice en la fila y la deja donde estaba', /Es una demo/.test(await p.textContent('.uni-fila[data-id="p2"]')) && !!(await p.$('.uni-fila[data-id="p2"] [data-antes="2"]:not([disabled])')));
  await p.close();
}

/* ---------- Sólo lectura ---------- */
{
  const mk = l => l.map(([c, w]) => ({ module_code: c, enabled: true, can_read: true, can_write: w }));
  const p = await abre({ v2_my_modules: mk([['players', false]]) });
  await p.waitForSelector('#abrirUniformes', { timeout: 8000 });
  await p.click('#abrirUniformes');
  revisa('[lectura] ve el avance pero no hay botones de marcar', !(await p.$('[data-antes]')) && !!(await p.$('.uni-fila[data-id="p2"] .uni-acc a')));
  await p.close();
}

/* ---------- Sin la función en el servidor ---------- */
{
  const p = await abre({ __fallos: { v2_uniformes: 'function public.v2_uniformes does not exist' } });
  await p.waitForSelector('#playerList', { timeout: 8000 });
  await p.waitForTimeout(400);
  revisa('[sin servidor] no sale el aviso y la lista sigue', await p.$eval('#uniformes', el => el.hidden) && !!(await p.$('#playerList')));
  await p.close();
}

await nav.close(); srv.close();
let mal = 0;
for (const r of revisiones) if (!r.ok) { mal++; console.error(` - ${r.nombre}${r.detalle ? ' :: ' + r.detalle : ''}`); }
if (errores.length) { console.error('ERRORES DEL NAVEGADOR:'); errores.forEach(e => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Uniformes admin humo FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Uniformes admin humo OK · ${revisiones.length} revisiones: aviso, avance por categoría, marcar "de antes", WhatsApp, sólo lectura y sin servidor`);
