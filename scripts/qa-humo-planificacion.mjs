/* PLANIFICACIÓN ANUAL: la pantalla real con un Supabase falso.
 *
 * Pedido (29/12/2026, roadmap institucional): una vista de gestión del MISMO
 * calendario — Año, Próximos y Pendientes —, editar y publicar cada actividad,
 * carga múltiple con vista previa y "Crear planificación del siguiente año".
 * Revisa en celular (390px) y en compu (1440px) y que un formador sólo consulte.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.webp':'image/webp' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(4781, r));

const CHECK = ['Actividad y objetivo definidos', 'Fecha, horario y ubicación confirmados'].map((text, i) => ({ text, done: i === 0 }));
const PLAN = { year: 2027, today: '2026-12-29', canPlan: true, nextYearEvents: 0,
  seasons: [{ id: 's1', name: 'Clausura 2027', startsOn: '2027-01-04', endsOn: '2027-06-30', evaluations: { inicial: { desde: '2027-02-02', hasta: '2027-02-04' }, final: { desde: '2027-06-21', hasta: '2027-06-24' } } }],
  events: [
    { id: 'e1', title: 'Copa La Ciudad de las Tenerías', type: 'anniversary', date: '2027-10-13', time: null, timeTbd: true, allDay: false, visibility: 'staff', prepStatus: 'sin_iniciar', planDeadline: '2027-09-08', impact: 'modified', categoryIds: [], categories: [], recurring: true, seriesKey: 'copa', year: 2027, status: 'scheduled',
      tasks: [{ id: 'i1', title: 'Preparar Copa', status: 'todo', dueDate: '2027-09-08', checklist: CHECK }] },
    { id: 'e2', title: 'Evaluación inicial Clausura', type: 'evaluation', date: '2027-02-02', endDate: '2027-02-04', allDay: true, visibility: 'families', prepStatus: 'aprobado', planDeadline: '2027-01-04', impact: 'modified', categoryIds: [], categories: [], recurring: true, seriesKey: 'eval', year: 2027, status: 'scheduled', tasks: [] }
  ],
  suspensions: [{ id: 'x1', date: '2027-03-22', reason: 'Semana Santa', allClub: true }],
  tasks: [{ id: 'i1', title: 'Preparar Copa', status: 'todo', dueDate: '2027-09-08', checklist: CHECK }, { id: 'i2', title: 'Roadmap enero 2027', status: 'todo', dueDate: '2027-01-31', checklist: [] }],
  categories: [{ id: 'c6', name: 'T6' }, { id: 'c10', name: 'T10' }], people: [{ id: 'u2', name: 'Brandon', role: 'Dirección deportiva' }] };

const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ n, ok, d });

async function abre({ planea = true, ancho = 390 } = {}) {
  const pg = await nav.newPage({ viewport: { width: ancho, height: ancho > 800 ? 900 : 844 } });
  pg.on('pageerror', e => errores.push('pageerror: ' + e.message));
  await pg.addInitScript(({ PLAN, planea }) => {
    localStorage.clear(); window.__rpc = [];
    const plan = { ...PLAN, canPlan: planea, people: planea ? PLAN.people : [] };
    const R = { v2_my_context: [planea ? { organization_id: 'o1', organization_name: 'Tannery City FC', role: 'Presidencia', is_owner: true } : { organization_id: 'o1', organization_name: 'Tannery City FC', role: 'Formadores', is_owner: false }],
      v2_my_navigation: planea ? [{ module_code: 'ideas', enabled: true, can_read: true, can_write: true }, { module_code: 'calendario', enabled: true, can_read: true, can_write: true }]
        : [{ module_code: 'formacion_direccion', enabled: true, can_read: true, can_write: false }, { module_code: 'calendario', enabled: true, can_read: true, can_write: false }],
      v2_annual_plan: plan, v2_save_planned_event: 'e-nuevo', v2_publish_planned_event: null,
      v2_bulk_planned_events: { created: 1, skipped: [] }, v2_create_next_year_plan: { year: 2028, created: 2, tasks: 13 } };
    window.__fake = { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; } },
      rpc: async (n, p) => { window.__rpc.push({ n, p }); return { data: R[n] ?? null, error: null }; } };
  }, { PLAN, planea });
  await pg.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fake; }' }));
  await pg.route('**/v2/photo-cache.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export async function getSignedPhotoUrls(){ return {}; } export function clearPhotoCache(){}' }));
  await pg.route('**/v2/branding-auto.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.goto('http://127.0.0.1:4781/v2/marketing/planificacion/', { waitUntil: 'domcontentloaded' });
  await pg.waitForSelector('.pa-meta', { timeout: 8000 });
  return pg;
}
const rpcs = (pg, n) => pg.evaluate(n => window.__rpc.filter(x => x.n === n).map(x => x.p), n);
const desborda = pg => pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

{
  const pg = await abre();
  // Arma tu año (Mich, 29/12/2026): la vista de entrada; tarjetas con 3 pasos.
  revisa('[arma] es la vista de entrada', await pg.getAttribute('[data-vista="armar"]', 'aria-pressed') === 'true');
  revisa('[arma] cuenta lo publicado', /1 de 2 listos/.test(await pg.textContent('.pa-meta')));
  const copaCard = '[data-armar="e1"]';
  revisa('[arma] la Copa trae su fecha y pasos', await pg.inputValue(`${copaCard} [data-campo="date"]`) === '2027-10-13' && (await pg.$$(`${copaCard} .pa-pasos li`)).length === 3);
  revisa('[arma] lo publicado va en "Ya en el calendario"', /Ya está en el calendario: 2–4 feb/.test(await pg.textContent('[data-armar="e2"]')));
  await pg.fill(`${copaCard} [data-campo="date"]`, '2027-10-14');
  revisa('[arma] avisa del jueves en la tarjeta', /jueves/.test(await pg.textContent(`${copaCard} [data-aviso]`)));
  await pg.fill(`${copaCard} [data-campo="date"]`, '2027-10-13');
  await pg.fill(`${copaCard} [data-campo="time"]`, '18:00');
  await pg.fill(`${copaCard} [data-campo="location"]`, 'Tannery City Park');
  if (process.env.QA_FOTO) await pg.screenshot({ path: `${process.env.QA_FOTO}-arma.png`, fullPage: true });
  await pg.click(`${copaCard} [data-publicar]`);
  await pg.waitForFunction(() => window.__rpc.some(x => x.n === 'v2_publish_planned_event'));
  const g1 = (await rpcs(pg, 'v2_save_planned_event'))[0]?.event || {};
  revisa('[arma] Agendar y publicar guarda hora y lugar y luego publica', g1.id === 'e1' && g1.time === '18:00' && g1.location === 'Tannery City Park'
    && (await rpcs(pg, 'v2_publish_planned_event'))[0]?.publish === true, JSON.stringify(g1));
  await pg.fill('#paNuevoNombre', 'Posada Tanner'); await pg.fill('#paNuevoFecha', '2027-12-15');
  await pg.click('#paNuevoPublicar');
  await pg.waitForFunction(() => window.__rpc.filter(x => x.n === 'v2_publish_planned_event').length >= 2);
  const g2 = (await rpcs(pg, 'v2_save_planned_event'))[1]?.event || {};
  revisa('[arma] un evento nuevo se agenda y publica sin inventar hora', g2.title === 'Posada Tanner' && g2.date === '2027-12-15' && !g2.id && g2.time === ''
    && (await rpcs(pg, 'v2_publish_planned_event'))[1]?.event_id === 'e-nuevo', JSON.stringify(g2));
  await pg.fill('#paNuevoNombre', 'Mal año'); await pg.fill('#paNuevoFecha', '2028-01-10'); await pg.click('#paNuevoPublicar');
  revisa('[arma] no deja agendar fuera del año', /tiene que ser de 2027/.test(await pg.textContent('#paNuevoMsg')));
  revisa('[arma] celular sin desbordar', !(await desborda(pg)));
  await pg.click('[data-vista="ano"]');
  if (process.env.QA_FOTO) await pg.screenshot({ path: `${process.env.QA_FOTO}-ano.png`, fullPage: true });
  revisa('[año] pide el plan del año siguiente en diciembre', (await rpcs(pg, 'v2_annual_plan'))[0]?.year === 2027);
  revisa('[año] 12 meses', (await pg.$$('.pa-mes')).length === 12);
  const copa = await pg.textContent('#mes-10');
  revisa('[año] la Copa en octubre, oculta y con "Horario por confirmar"', /Copa La Ciudad/.test(copa) && /Oculto/.test(copa) && /Horario por confirmar/.test(copa) && /Aprobar antes del mié 8 sep/.test(copa), copa);
  revisa('[año] la suspensión de Semana Santa en marzo', /Sin entrenamiento[\s\S]*Semana Santa/.test(await pg.textContent('#mes-3')));
  revisa('[año] la temporada con sus evaluaciones', /Clausura 2027[\s\S]*2–4 feb/.test(await pg.textContent('.pa-temps')));
  revisa('[año] evaluación publicada se ve publicada', /Publicado/.test(await pg.textContent('#mes-2')));
  revisa('[celular] no se sale de la pantalla', !(await desborda(pg)));

  // Editor: abrir la Copa, moverla a jueves → aviso; guardar.
  await pg.click('[data-evento="e1"]');
  await pg.waitForSelector('#paEditor[open]');
  revisa('[editor] trae la fecha y la fecha límite', await pg.inputValue('#peFecha') === '2027-10-13' && await pg.inputValue('#peLimite') === '2027-09-08');
  revisa('[editor] la hora va vacía (por confirmar)', await pg.inputValue('#peHora') === '');
  revisa('[editor] miércoles no avisa', await pg.isHidden('#peAviso'));
  await pg.fill('#peFecha', '2027-10-14');
  revisa('[regla] jueves avisa por Baby Tanners', /jueves/.test(await pg.textContent('#peAviso')) && await pg.isVisible('#peAviso'));
  revisa('[editor] trae su checklist de preparación', /Preparar Copa[\s\S]*1\/2/.test(await pg.textContent('#peTareas')));
  await pg.selectOption('#peDueno', 'u2'); await pg.click('#peCats label:has(input[value="c10"]) span');
  if (process.env.QA_FOTO) await pg.screenshot({ path: `${process.env.QA_FOTO}-editor.png` });
  await pg.click('#peForm [type=submit]');
  await pg.waitForFunction(() => window.__rpc.filter(x => x.n === 'v2_save_planned_event').length >= 3);
  const g = (await rpcs(pg, 'v2_save_planned_event')).pop()?.event || {};
  revisa('[guardar] manda la misma actividad, sin inventar hora', g.id === 'e1' && g.date === '2027-10-14' && g.time === '' && g.ownerId === 'u2' && g.categoryIds?.join() === 'c10', JSON.stringify(g));
  revisa('[guardar] vuelve a leer el año (todas las vistas desde la misma fuente)', (await rpcs(pg, 'v2_annual_plan')).length >= 2);

  // Publicar
  await pg.click('[data-evento="e1"]'); await pg.waitForSelector('#paEditor[open]');
  revisa('[publicar] el botón dice publicar', /Publicar para familias/.test(await pg.textContent('#pePublica')));
  await pg.click('#pePublica');
  await pg.waitForFunction(() => window.__rpc.filter(x => x.n === 'v2_publish_planned_event').length >= 3);
  revisa('[publicar] publica esa actividad', (await rpcs(pg, 'v2_publish_planned_event')).pop()?.publish === true);

  // Próximos y Pendientes
  await pg.click('[data-vista="proximos"]');
  revisa('[próximos] tres bloques', (await pg.$$('.pa-bloque')).length === 3 && /Preparar · próximos 60 días/.test(await pg.textContent('#paCuerpo')));
  await pg.click('[data-vista="pendientes"]');
  revisa('[pendientes] lista los pendientes del roadmap', /Roadmap enero 2027/.test(await pg.textContent('#paCuerpo')));

  // Carga múltiple
  await pg.click('#paCarga'); await pg.waitForSelector('#paCargaHoja[open]');
  await pg.fill('#pcTexto', '2027-05-05 Kermés\n2027-10-13 Copa La Ciudad de las Tenerías\n31/02/2027 Malo');
  const vista = await pg.textContent('#pcVista');
  revisa('[carga] vista previa: nueva, repetida y error', /Kermés/.test(vista) && /Ya existe/.test(vista) && /no existe/.test(vista), vista);
  revisa('[carga] el botón cuenta sólo las buenas', /Cargar 1 actividad/.test(await pg.textContent('#pcCargar')));
  if (process.env.QA_FOTO) await pg.screenshot({ path: `${process.env.QA_FOTO}-carga.png` });
  await pg.click('#pcCargar');
  await pg.waitForFunction(() => window.__rpc.some(x => x.n === 'v2_bulk_planned_events'));
  const bulk = (await rpcs(pg, 'v2_bulk_planned_events'))[0]?.events || [];
  revisa('[carga] manda sólo la nueva', bulk.length === 1 && bulk[0].title === 'Kermés' && bulk[0].date === '2027-05-05');

  // Año siguiente
  await pg.click('#paSiguiente'); await pg.waitForSelector('#paSigHoja[open]');
  revisa('[2028] explica qué se copia y qué no', /borrador oculto/.test(await pg.textContent('#psCuerpo')) && /No se copian/.test(await pg.textContent('#psCuerpo')));
  await pg.click('#psCrear');
  await pg.waitForFunction(() => window.__rpc.some(x => x.n === 'v2_create_next_year_plan'));
  revisa('[2028] crea desde el año que se ve y abre el nuevo', (await rpcs(pg, 'v2_create_next_year_plan'))[0]?.from_year === 2027
    && (await rpcs(pg, 'v2_annual_plan')).pop()?.year === 2028);
  await pg.close();
}
{
  const pg = await abre({ ancho: 1440 });
  if (process.env.QA_FOTO) await pg.screenshot({ path: `${process.env.QA_FOTO}-compu-arma.png` });
  await pg.click('[data-vista="ano"]');
  if (process.env.QA_FOTO) await pg.screenshot({ path: `${process.env.QA_FOTO}-compu.png` });
  revisa('[compu] meses en columnas y sin desbordar', !(await desborda(pg)) && await pg.evaluate(() => {
    const [a, b] = document.querySelectorAll('.pa-mes'); return a.getBoundingClientRect().top === b.getBoundingClientRect().top; }));
  await pg.close();
}
{
  const pg = await abre({ planea: false });
  revisa('[permiso] dirección deportiva consulta sin botones de planear', await pg.isHidden('#paAcciones'));
  revisa('[permiso] en Arma tu año no puede publicar', await pg.isDisabled('[data-publicar="e1"]') && !(await pg.$('#paNuevoPublicar')));
  await pg.click('[data-vista="ano"]');
  await pg.click('[data-evento="e1"]'); await pg.waitForSelector('#paEditor[open]');
  revisa('[permiso] el editor es sólo lectura', await pg.isDisabled('#peNombre') && await pg.isHidden('#peForm [type=submit]') && await pg.isHidden('#pePublica'));
  await pg.close();
}

await nav.close(); srv.close();
const malas = revisiones.filter(r => !r.ok);
for (const r of revisiones) console.log(`${r.ok ? 'ok ' : 'MAL'} ${r.n}${!r.ok && r.d ? ` — ${String(r.d).slice(0, 200)}` : ''}`);
if (errores.length) console.log(errores.join('\n'));
if (malas.length || errores.length) { console.error(`Planificación (navegador): ${malas.length} de ${revisiones.length} fallaron${errores.length ? `, ${errores.length} errores de página` : ''}`); process.exit(1); }
console.log(`Planificación (navegador) OK · ${revisiones.length} revisiones`);
