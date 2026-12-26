/* INICIO DEL STAFF · CADA PANEL SALE CON LO SUYO.
 *
 * Presidencia (26/12/2026): "que sea más rápido". El Inicio esperaba a la
 * consulta más lenta de todas antes de pintar cualquier panel: si una tardaba
 * 4 s, todo tardaba 4 s. Aquí se levanta el Inicio REAL con un Supabase falso,
 * se detiene una consulta a la vez y se revisa que las demás no la esperen:
 *   · Fichajes o el resumen detenidos no frenan agenda ni pendientes;
 *   · "Hoy te toca" nunca dice "Todo en orden" con una fuente pendiente;
 *   · el anillo de Cobranza llega después sin cerrar "Ver los otros";
 *   · Fichajes se pide al final y llega al buscador; Pedidos, sólo si hace falta;
 *   · una consulta que falla no deja la pantalla a medias.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, r));
const URL_ = `http://localhost:${srv.address().port}/`;

const MODS = ['jugadores','prospectos','calendario','tienda','ideas','patrocinadores','taquilla','cobranza','metricas','formacion','formacion_direccion','asistencia']
  .map((c, i) => ({ module_code:c, module_name:c, enabled:true, can_read:true, can_write:true, sort_order:i }));
const pend = (n) => ({ code:'orders_ready', priority:'attention', module:'commerce', title:'PendienteQA ' + n, detail:'x', count:1, href:'/pedidos/' });
const BASE = {
  v2_my_context:[{ user_id:'u1', display_name:'Mich', organization_id:'00000000-0000-4000-8000-00000000000a', organization_name:'QA', role:'Presidencia', is_owner:true }],
  v2_my_navigation:MODS, v2_my_modules:MODS,
  v2_players:[{ id:'p1', first_name:'Adan', last_name:'Ibarra', status:'active', category:'Sub-12', sex:'M', birth_date:'2014-03-04' }],
  v2_prospects:[{ id:'r1', first_name:'Prospecto', last_name:'Quintana' }], v2_orders:[{ id:'o1' }, { id:'o2' }],
  v2_calendar:[{ id:'c', title:'EntrenoQA', startsAt:new Date(Date.now() + 864e5).toISOString() }],
  v2_executive_insights:{ players:{ active:1 }, attendance:{ rate30d:80, attended30d:8, records30d:10 }, acquisition:{ conversionRate:20, total:10, converted:2, bySource:[] }, billing:{ collection_rate:73 } },
  v2_action_center:{ items:[...Array.from({ length:8 }, (_, i) => pend(i)), { code:'billing_overdue', priority:'critical', module:'billing', title:'Cobranza vencida', count:2, href:'/finanzas/' }], summary:{} },
  v2_club_radiografia:{ staff:9, altasBajas:[], asistenciaSemanas:[] }, v2_schools:[], v2_change_log:{ pending:0 }
};

const revisiones = []; const revisa = (n, ok, d = '') => revisiones.push([n, !!ok, d]);
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });
const SESION = JSON.stringify({ access_token:'eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjQxMDI0NDQ4MDAsInN1YiI6IngifQ.x', refresh_token:'x', token_type:'bearer', expires_in:9e6, expires_at:4102444800, user:{ id:'u1', app_metadata:{}, user_metadata:{} } });

async function abre({ detiene = null, falla = [], datos = {} } = {}) {
  const c = await nav.newContext({ viewport:{ width:390, height:844 }, serviceWorkers:'block' });
  await c.addInitScript((s) => { localStorage.setItem('sb-pacnegivzgxpanphrnwp-auth-token', s); sessionStorage.setItem('tc-demo-entra', '1'); }, SESION);
  const p = await c.newPage(); const pedidas = [], errores = []; let suelta; const puerta = new Promise(r => { suelta = r; });
  p.on('pageerror', e => errores.push(e.message));
  await c.route(/^https?:\/\/(?!localhost)/, async (r) => {
    const u = r.request().url(), fn = (u.match(/rpc\/(\w+)/) || [])[1];
    const H = { 'access-control-allow-origin':'*', 'access-control-allow-headers':'*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status:200, headers:H });
    if (!fn) return /auth\/v1\/user/.test(u) ? r.fulfill({ headers:H, json:{ id:'u1', app_metadata:{}, user_metadata:{} } }) : r.abort();
    pedidas.push(fn);
    if (fn === detiene) await puerta;
    if (falla.includes(fn)) return r.fulfill({ status:500, headers:H, json:{ message:'falla QA' } }).catch(() => {});
    return r.fulfill({ headers:H, json:({ ...BASE, ...datos })[fn] ?? null }).catch(() => {});
  });
  await p.goto(URL_);
  const sale = (f, a) => p.waitForFunction(f, a, { timeout:5000 }).then(() => true, () => false);
  return { p, pedidas, errores, suelta,
    agenda: () => sale(() => /EntrenoQA/.test(document.getElementById('agendaList')?.textContent)),
    hoy: () => sale(() => /PendienteQA/.test(document.getElementById('attentionList')?.textContent)),
    radio: () => sale(() => { const e = document.getElementById('radiografia'); return e && !e.classList.contains('hidden') && e.children.length > 0; }),
    texto: (id) => p.evaluate((i) => document.getElementById(i)?.textContent || '', id),
    sale, cierra: () => c.close() };
}

{ // Fichajes detenido: no frena a nadie y se pide al final.
  const v = await abre({ detiene:'v2_prospects' });
  revisa('Fichajes detenido: salen radiografía, agenda y pendientes', await v.radio() && await v.agenda() && await v.hoy());
  revisa('Fichajes se pide después de Jugadores y Calendario', await v.sale(() => true) && v.pedidas.indexOf('v2_prospects') > Math.max(v.pedidas.indexOf('v2_players'), v.pedidas.indexOf('v2_calendar')), v.pedidas.join());
  revisa('Pedidos no se pide si el resumen trae cifras', !v.pedidas.includes('v2_orders'));
  revisa('El buscador ya trae jugadores', await v.sale(() => window.__tosSearchExtras?.some(x => /Adan/.test(x.label))));
  v.suelta(); revisa('Al llegar, Fichajes entra al buscador', await v.sale(() => window.__tosSearchExtras?.some(x => /Quintana/.test(x.label))));
  revisa('Sin errores de página', !v.errores.length, v.errores.join()); await v.cierra();
}
{ // Resumen detenido: agenda y pendientes salen; el anillo llega después.
  const v = await abre({ detiene:'v2_executive_insights' });
  revisa('Resumen detenido: salen agenda y pendientes', await v.agenda() && await v.hoy());
  revisa('La radiografía espera al resumen (no mezcla números)', await v.p.evaluate(() => document.getElementById('radiografia').classList.contains('hidden')));
  v.suelta(); revisa('El anillo de Cobranza llega con su 73%', await v.sale(() => /73%/.test(document.querySelector('.hoy-anillo')?.textContent)));
  revisa('Y sale la radiografía', await v.radio()); await v.cierra();
}
{ // Si ya abrieron "Ver los otros", no se cierra bajo el dedo.
  const v = await abre({ detiene:'v2_executive_insights' }); await v.hoy();
  await v.p.click('[data-ver-pendientes]'); v.suelta(); await v.radio();
  revisa('"Ver los otros" sigue abierto al llegar el resumen', await v.p.locator('#attentionList .tos-action-alert').count() === 8 && !await v.p.locator('[data-ver-pendientes]').count()); await v.cierra();
}
for (const f of ['v2_action_center', 'v2_sports_pending', 'v2_ideas', 'v2_change_log']) { // Nunca "Todo en orden" antes de tiempo.
  const v = await abre({ detiene:f, datos:{ v2_action_center:{ items:[], summary:{} } } });
  const otros = await v.agenda() && await v.radio();
  revisa(`${f} detenido: lo demás sale y no dice "Todo en orden"`, otros && !/en orden/i.test(await v.texto('attentionList')));
  v.suelta(); revisa(`${f} llega: ahora sí "Todo en orden"`, await v.sale(() => /Todo en orden/.test(document.getElementById('attentionList').textContent))); await v.cierra();
}
{ // Resumen caído: Pedidos y Fichajes llenan el foco, como antes.
  const v = await abre({ falla:['v2_executive_insights', 'v2_club_radiografia'] });
  revisa('Sin resumen: salen los tres paneles', await v.radio() && await v.agenda() && await v.hoy());
  revisa('Sin resumen: el foco usa Fichajes (1) y Pedidos (2)', await v.sale(() => { const m = [...document.querySelectorAll('#roleFocusBody .tos-mini-stat strong')].map(x => x.textContent).join(); return m === '1,1,2'; }), await v.texto('roleFocusBody'));
  revisa('Sin errores de página con la falla', !v.errores.length, v.errores.join()); await v.cierra();
}
await nav.close(); srv.close();
const mal = revisiones.filter(r => !r[1]);
if (mal.length) { mal.forEach(m => console.error('✗', m[0], m[2] || '')); process.exit(1); }
console.log(`Inicio por partes OK · ${revisiones.length} revisiones: una consulta lenta ya no detiene a las demás`);
