/* PLANIFICACIÓN ANUAL: la pantalla real con un Supabase falso.
 *
 * Pedido (29/12/2026, roadmap institucional): una vista de gestión del MISMO
 * calendario — Arma tu año (arrastrar al día), Año y Prepárate (cuenta regresiva) —,
 * la ficha para editar y publicar, y "Crear planificación del siguiente año".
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
  const pg = await nav.newPage({ viewport: { width: ancho, height: ancho > 800 ? 900 : 844 }, reducedMotion: 'reduce' });
  pg.on('pageerror', e => errores.push('pageerror: ' + e.message));
  await pg.addInitScript(({ PLAN, planea }) => {
    localStorage.clear(); window.__rpc = [];
    const plan = { ...PLAN, canPlan: planea, people: planea ? PLAN.people : [] };
    const R = { v2_my_context: [planea ? { organization_id: 'o1', organization_name: 'Tannery City FC', role: 'Presidencia', is_owner: true } : { organization_id: 'o1', organization_name: 'Tannery City FC', role: 'Formadores', is_owner: false }],
      v2_my_navigation: planea ? [{ module_code: 'ideas', enabled: true, can_read: true, can_write: true }, { module_code: 'calendario', enabled: true, can_read: true, can_write: true }]
        : [{ module_code: 'formacion_direccion', enabled: true, can_read: true, can_write: false }, { module_code: 'calendario', enabled: true, can_read: true, can_write: false }],
      v2_annual_plan: plan, v2_save_planned_event: 'e-nuevo', v2_publish_planned_event: null,
      v2_bulk_planned_events: { created: 1, skipped: [] },
      v2_check_plan_task: { id: 'i1', title: 'Preparar Copa', status: 'done', dueDate: '2027-09-08', checklist: [{ text: 'Actividad y objetivo definidos', done: true }, { text: 'Fecha, horario y ubicación confirmados', done: true }] }, v2_create_next_year_plan: { year: 2028, created: 2, tasks: 13 } };
    window.__fake = { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; } },
      rpc: async (n, p) => { window.__rpc.push({ n, p }); return { data: structuredClone(R[n] ?? null), error: null }; } };
  }, { PLAN, planea });
  await pg.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fake; }' }));
  await pg.route('**/v2/photo-cache.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export async function getSignedPhotoUrls(){ return {}; } export function clearPhotoCache(){}' }));
  await pg.route('**/v2/branding-auto.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.goto('http://127.0.0.1:4781/v2/marketing/planificacion/', { waitUntil: 'domcontentloaded' });
  await pg.waitForSelector('.pa-coach', { timeout: 8000 });
  return pg;
}
const rpcs = (pg, n) => pg.evaluate(n => window.__rpc.filter(x => x.n === n).map(x => x.p), n);
const desborda = pg => pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

{
  const pg = await abre();
  // Arma tu año (Mich, 29/12/2026): "un calendario anual… solo acomódalo, arrástralo".
  revisa('[arma] es la vista de entrada', await pg.getAttribute('[data-vista="armar"]', 'aria-pressed') === 'true');
  revisa('[arma] 12 mini-meses', (await pg.$$('.pa-mini')).length === 12);
  revisa('[pasos] cuenta lo listo', /1\/2/.test(await pg.textContent('.pa-progreso')) && /Evento 2 de 2/.test(await pg.textContent('.pa-coach')));
  revisa('[pasos] paso 1: pregunta el día de la Copa en grande', /Copa La Ciudad/.test(await pg.textContent('.pa-q')) && await pg.textContent('.pa-fecha-grande strong') === '13' && /ahora/.test(await pg.getAttribute('.pa-stepper li:nth-child(1)', 'class')));
  revisa('[pasos] sin ligas subrayadas ni leyenda', !(await pg.$('.pa-link')) && !(await pg.$('.pa-leyenda')));
  revisa('[coach] la Copa late en el calendario', Boolean(await pg.$('[data-dia="2027-10-13"] .pa-ev.siguiente')));
  revisa('[coach] sin botones de más', await pg.isHidden('#paAcciones'));
  revisa('[arma] la Copa está en su día, sin publicar', /Copa/.test(await pg.textContent('[data-dia="2027-10-13"]')) && await pg.$('[data-dia="2027-10-13"] .pa-ev.oc'));
  revisa('[arma] la evaluación publicada y su rango pintado', await pg.$('[data-dia="2027-02-02"] .pa-ev.pub') && await pg.$('[data-dia="2027-02-03"].rango'));
  revisa('[arma] Semana Santa marcada sin entreno', Boolean(await pg.$('[data-dia="2027-03-22"].susp')));
  revisa('[arma] ya no hay "Pegar una lista"', !(await pg.$('#paCarga')) && !(await pg.$('#pcTexto')));
  revisa('[celular] no se sale de la pantalla', !(await desborda(pg)));
  if (process.env.QA_FOTO) await pg.screenshot({ path: `${process.env.QA_FOTO}-arma.png`, fullPage: true });
  // Arrastrar la Copa del 13 al 20 de octubre.
  const arrastra = async (de, a) => {
    await pg.locator(de).scrollIntoViewIfNeeded();
    const o = await pg.locator(de).boundingBox();
    await pg.mouse.move(o.x + o.width / 2, o.y + o.height / 2); await pg.mouse.down();
    await pg.mouse.move(o.x + o.width / 2 + 10, o.y + o.height / 2 + 4, { steps: 3 });
    const b = await pg.locator(a).boundingBox();
    await pg.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await pg.mouse.up();
  };
  await arrastra('.pa-mes-grid [data-ev="e1"]', '[data-dia="2027-10-20"]');
  await pg.waitForFunction(() => window.__rpc.some(x => x.n === 'v2_save_planned_event'));
  const m1 = (await rpcs(pg, 'v2_save_planned_event'))[0]?.event || {};
  revisa('[arrastrar] guarda la nueva fecha y corre la fecha límite igual', m1.id === 'e1' && m1.date === '2027-10-20' && m1.planDeadline === '2027-09-15', JSON.stringify(m1));
  revisa('[arrastrar] no publica solo', !(await rpcs(pg, 'v2_publish_planned_event')).length);
  revisa('[arrastrar] no abre la ficha al soltar', await pg.isHidden('#paEditor'));
  revisa('[arrastrar] aviso flotante con Deshacer', await pg.isVisible('#paToast') && /mié 20 oct/.test(await pg.textContent('#paToast')) && Boolean(await pg.$('#paToast [data-deshacer]')));
  await pg.click('#paToast [data-deshacer]');
  await pg.waitForFunction(() => window.__rpc.filter(x => x.n === 'v2_save_planned_event').length >= 2);
  revisa('[deshacer] regresa la fecha original', (await rpcs(pg, 'v2_save_planned_event'))[1]?.event?.date === '2027-10-13');
  // Un evento de varios días conserva su duración.
  await arrastra('.pa-mes-grid [data-ev="e2"]', '[data-dia="2027-02-09"]');
  await pg.waitForFunction(() => window.__rpc.filter(x => x.n === 'v2_save_planned_event').length >= 3);
  const m2 = (await rpcs(pg, 'v2_save_planned_event'))[2]?.event || {};
  revisa('[arrastrar] el evento de 3 días se mueve completo', m2.date === '2027-02-09' && m2.endDate === '2027-02-11', JSON.stringify(m2));
  // Coach: "Cambiar día" y tocar el día nuevo (sin arrastrar).
  await pg.click('[data-cambia="e1"]');
  revisa('[coach] Cambiar día pide tocar el día', /Toca el día nuevo/.test(await pg.textContent('#paToast')) && Boolean(await pg.$('.pa-anual.eligiendo')));
  await pg.click('[data-dia="2027-10-27"]');
  await pg.waitForFunction(() => window.__rpc.filter(x => x.n === 'v2_save_planned_event').length >= 4);
  revisa('[coach] tocar el día lo mueve ahí', (await rpcs(pg, 'v2_save_planned_event'))[3]?.event?.date === '2027-10-27');
  revisa('[coach] y no abre la ficha', await pg.isHidden('#paEditor'));
  await pg.waitForSelector('#guiaHora');
  revisa('[pasos] después del día pasa al paso 2', /ahora/.test(await pg.getAttribute('.pa-stepper li:nth-child(2)', 'class')));
  await pg.fill('#guiaHora', '18:00'); await pg.fill('#guiaLugar', 'Cancha principal');
  await pg.click('[data-guarda="e1"]');
  await pg.waitForFunction(() => window.__rpc.filter(x => x.n === 'v2_save_planned_event').length >= 5);
  const p2 = (await rpcs(pg, 'v2_save_planned_event'))[4]?.event || {};
  revisa('[pasos] paso 2 guarda hora y lugar', p2.id === 'e1' && p2.time === '18:00' && p2.location === 'Cancha principal', JSON.stringify(p2));
  await pg.waitForSelector('[data-confirma="e1"]');
  revisa('[pasos] paso 3: un botón grande de Publicar', /Publicar/.test(await pg.textContent('[data-confirma="e1"]')));
  await pg.click('[data-confirma="e1"]');
  await pg.waitForFunction(() => window.__rpc.some(x => x.n === 'v2_publish_planned_event'));
  revisa('[coach] Sí, publicar publica', (await rpcs(pg, 'v2_publish_planned_event'))[0]?.event_id === 'e1' && /ya está en el calendario/.test(await pg.textContent('#paToast')));
  // Tocar un día vacío abre la ficha nueva con esa fecha.
  await pg.click('[data-dia="2027-12-15"]');
  await pg.waitForSelector('#paEditor[open]');
  revisa('[día] tocar un día abre una ficha nueva con esa fecha', await pg.inputValue('#peFecha') === '2027-12-15' && await pg.inputValue('#peNombre') === '');
  await pg.fill('#peNombre', 'Posada Tanner');
  await pg.click('#peForm [type=submit]');
  await pg.waitForFunction(() => window.__rpc.filter(x => x.n === 'v2_save_planned_event').length >= 6);
  const nueva = (await rpcs(pg, 'v2_save_planned_event'))[5]?.event || {};
  revisa('[día] la Posada se guarda en su día sin inventar hora', nueva.title === 'Posada Tanner' && nueva.date === '2027-12-15' && !nueva.id && nueva.time === '', JSON.stringify(nueva));
  await pg.click('[data-vista="ano"]');
  if (process.env.QA_FOTO) await pg.screenshot({ path: `${process.env.QA_FOTO}-ano.png`, fullPage: true });
  revisa('[año] pide el plan del año siguiente en diciembre', (await rpcs(pg, 'v2_annual_plan'))[0]?.year === 2027);
  revisa('[año] 12 meses', (await pg.$$('.pa-mes')).length === 12);
  const copa = await pg.textContent('#mes-10');
  revisa('[año] la Copa en octubre, oculta y con "Horario por confirmar"', /Copa La Ciudad/.test(copa) && /Oculto/.test(copa) && /Horario por confirmar/.test(copa) && /Aprobar antes del mié 8 sep/.test(copa), copa);
  revisa('[año] la suspensión de Semana Santa en marzo', /Sin entrenamiento[\s\S]*Semana Santa/.test(await pg.textContent('#mes-3')));
  revisa('[año] la temporada con sus evaluaciones', /Clausura 2027[\s\S]*2–4 feb/.test(await pg.textContent('.pa-temps')));
  revisa('[año] evaluación publicada se ve publicada', /Publicado/.test(await pg.textContent('#mes-2')));

  // Editor: abrir la Copa, moverla a jueves → aviso; guardar.
  await pg.click('[data-evento="e1"]');
  await pg.waitForSelector('#paEditor[open]');
  revisa('[editor] trae la fecha y la fecha límite', await pg.inputValue('#peFecha') === '2027-10-13' && await pg.inputValue('#peLimite') === '2027-09-08');
  revisa('[editor] la hora va vacía (por confirmar)', await pg.inputValue('#peHora') === '');
  revisa('[editor] miércoles no avisa', await pg.isHidden('#peAviso'));
  await pg.fill('#peFecha', '2027-10-14');
  revisa('[regla] jueves avisa por Baby Tanners', /jueves/.test(await pg.textContent('#peAviso')) && await pg.isVisible('#peAviso'));
  revisa('[editor] trae su checklist de preparación', /Preparar Copa[\s\S]*1 de 2/.test(await pg.textContent('#peTareas')));
  await pg.selectOption('#peDueno', 'u2'); await pg.click('#peCats label:has(input[value="c10"]) span');
  if (process.env.QA_FOTO) await pg.screenshot({ path: `${process.env.QA_FOTO}-editor.png` });
  await pg.click('#peForm [type=submit]');
  await pg.waitForFunction(() => window.__rpc.filter(x => x.n === 'v2_save_planned_event').length >= 7);
  const g = (await rpcs(pg, 'v2_save_planned_event')).pop()?.event || {};
  revisa('[guardar] manda la misma actividad, sin inventar hora', g.id === 'e1' && g.date === '2027-10-14' && g.time === '' && g.ownerId === 'u2' && g.categoryIds?.join() === 'c10', JSON.stringify(g));
  revisa('[guardar] vuelve a leer el año (todas las vistas desde la misma fuente)', (await rpcs(pg, 'v2_annual_plan')).length >= 2);

  // Publicar
  await pg.click('[data-evento="e1"]'); await pg.waitForSelector('#paEditor[open]');
  revisa('[publicar] el botón dice publicar', /Publicar para familias/.test(await pg.textContent('#pePublica')));
  await pg.click('#pePublica');
  await pg.waitForFunction(() => window.__rpc.filter(x => x.n === 'v2_publish_planned_event').length >= 2);
  revisa('[publicar] publica esa actividad', (await rpcs(pg, 'v2_publish_planned_event')).pop()?.publish === true);

  // Prepárate: cuenta regresiva, palomear y marcar listo. Fija "hoy" al 1 sep 2027.
  await pg.clock.setFixedTime(new Date('2027-09-01T18:00:00Z'));
  await pg.click('[data-vista="preparate"]');
  revisa('[prepárate] sin pestañas de listas viejas', !(await pg.$('[data-vista="proximos"]')) && !(await pg.$('[data-vista="pendientes"]')));
  const tarjeta = await pg.$('.pa-prep');
  revisa('[prepárate] la Copa con su cuenta regresiva de 42 días', Boolean(tarjeta) && /42/.test(await tarjeta.$eval('.pa-cuenta', (x) => x.textContent)) && /Toca prepararlo/.test(await tarjeta.textContent()));
  revisa('[prepárate] su línea de 60 días con los tres momentos', /Prepara/.test(await tarjeta.textContent()) && /Ciérralo/.test(await tarjeta.textContent()) && /El día/.test(await tarjeta.textContent()));
  revisa('[prepárate] horario sin inventar', /Horario por confirmar/.test(await tarjeta.textContent()));
  revisa('[prepárate] lo que ya pasó no aparece', !/Evaluación inicial Clausura/.test(await pg.textContent('#paCuerpo')));
  revisa('[prepárate] la tarea del mes atrasada sale arriba en rojo', Boolean(await pg.$('.pa-delmes .pa-tarea.tarde')) && /Roadmap enero 2027/.test(await pg.textContent('.pa-delmes')));
  revisa('[prepárate] el checklist abierto, sin mandarte a Pendientes', Boolean(await pg.$('.pa-prep details[open] .pa-check')) && !(await pg.$('#paCuerpo a[href="/ideas/"]')));
  await pg.click('.pa-prep details[open] .pa-check:nth-child(2)');
  await pg.waitForFunction(() => window.__rpc.some(x => x.n === 'v2_check_plan_task'));
  const pal = (await rpcs(pg, 'v2_check_plan_task'))[0];
  revisa('[palomear] guarda ese punto aquí mismo', pal?.idea_id === 'i1' && pal?.item_index === 1 && pal?.done === true, JSON.stringify(pal));
  await pg.waitForSelector('[data-listo="e1"]');
  revisa('[palomear] completo: aparece "Marcar listo" y el anillo lleno', Boolean(await pg.$('.pa-prep .pa-anillo.lleno')));
  await pg.click('[data-listo="e1"]');
  await pg.waitForFunction(() => window.__rpc.filter(x => x.n === 'v2_save_planned_event').some(x => x.p.event?.prepStatus === 'listo'));
  revisa('[listo] marca el evento listo', true);
  revisa('[prepárate] dice cuándo llegan los avisos', /60, 30 y 7 días/.test(await pg.textContent('#paCuerpo')));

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
  await pg.click('[data-dia="2027-12-15"]');
  revisa('[permiso] no puede crear tocando un día', await pg.isHidden('#paEditor'));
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
