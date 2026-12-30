// Pasar lista en tres toques (rediseño futbolero, 09/10/2026).
//
// Presidencia: "prefiero que ya estén todos marcados y que solo toquen a los
// que faltan; eso es lo que ha funcionado". Y: "el coach debe ver primero su
// categoría; si no tiene asignada, que vea todo por igual".
//
// Abre /v2/asistencia/ REAL con un Supabase falso y revisa:
//   · inicio: mis categorías primero; sin asignar, todas por igual;
//   · un toque en la categoría abre la lista de hoy o la crea;
//   · una lista nunca guardada llega con todos presentes, sin guardar nada;
//   · un toque = falta, otro toque = presente; tarde y justificada por "···"
//     o toque largo; reportar baja vive en esa hoja, no en cada fila;
//   · Guardar manda lo que se ve, y la lista guardada no pierde las caras;
//   · una lista ya guardada NO se vuelve a marcar sola;
//   · salir sin guardar pregunta; sólo lectura no deja marcar.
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
await new Promise(r => srv.listen(4801, r));

const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ nombre: n, ok, detalle: d });
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });

async function abre({ liga = '', mias = true, escribe = true, guardada = false, porteros = false, formacion = false, ayer = false, sinHoy = false, faltan = null, avisos = false, suspende = false, demo = false } = {}) {
  const p = await nav.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error') errores.push(`console: ${m.text()}`); });
  await p.addInitScript(({ mias, escribe, guardada, porteros, formacion, ayer, sinHoy, faltan, avisos, suspende, demo }) => {
    const hoy = new Date(); hoy.setHours(18, 0, 0, 0);
    const nombres = ['Damián López Luna', 'Dario Montalvo Díaz', 'Iker Ramírez', 'Mateo Hernández'];
    let roster = nombres.map((n, i) => ({ player_id: 'p' + i, code: 'Tanner0' + (10 + i), player_name: n,
      status: guardada && i < 2 ? (i ? 'absent' : 'present') : null }));
    const sesiones = sinHoy ? [] : [{ id: 's1', category_id: 'c2', title: 'Entrenamiento', category_name: 'T10', starts_at: hoy.toISOString(), roster_count: 4, present_count: guardada ? 1 : 0, status: 'scheduled' }];
    // Listas de hoy (26/12/2026): una de ayer que se quedó sin pasar.
    if (ayer) { const d = new Date(hoy); d.setDate(d.getDate() - 1); sesiones.push({ id: 's0', category_id: 'c1', title: 'Entrenamiento', category_name: 'Mini Baby Tanner', starts_at: d.toISOString(), roster_count: 4, present_count: 0, status: 'scheduled' }); }
    window.__llamadas = [];
    const hoyIso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    const R = {
      // Fase D (30/12/2026): Mini Baby no entrena hoy.
      v2_training_impacts: () => suspende ? [{ date: hoyIso, categoryIds: ['c1'], level: 'suspended', title: 'Asueto de prueba', source: 'sin_entreno' }] : [],
      v2_my_context: () => [{ organization_id: 'o1', organization_slug: demo ? 'demo-halcones' : 'tannery-city-fc', organization_name: 'Tannery City FC', role: 'Formadores', display_name: 'Pepe Profe', is_owner: false }],
      v2_my_modules: () => [{ module_code: 'attendance', enabled: true, can_read: true, can_write: escribe }, ...(formacion ? [{ module_code: 'formacion', enabled: true, can_read: true, can_write: true }] : [])],
      v2_my_today: () => ({ sessions: [{ sessionId: 's1', category: 'T10', startsAt: hoy.toISOString(), closure: null, week: { primary: 'uno_v_uno', behavior: 'Que se atrevan a encarar' }, plan: { status: 'ready', challenge: 'uno_v_uno', items: [{ block: 'calentar', taskId: 'tx' }, { block: 'tarea', taskId: 't1' }] } }] }),
      v2_formation_catalog: () => ({ concepts: [{ kind: 'reto', code: 'uno_v_uno', name: '1V1' }], tasks: [{ id: 't1', name: 'Dos Salidas' }] }),
      v2_close_session: () => ({ ok: true }),
      v2_cancel_attendance_session: () => true,
      v2_attendance_categories: () => [
        { category_id: 'c1', code: 'MBT', name: 'Mini Baby Tanner', active_players: 4, mine: mias },
        { category_id: 'c2', code: 'T10', name: 'T10', active_players: 4, mine: mias },
        { category_id: 'c3', code: 'T12', name: 'T12', active_players: 4, mine: false }],
      v2_attendance_sessions: () => sesiones,
      v2_create_attendance_session: prm => { sesiones.unshift({ id: 's-nueva', category_id: prm.category_id, title: 'Entrenamiento', category_name: 'Mini Baby Tanner', starts_at: prm.starts_at, roster_count: 4, present_count: 0 }); return 's-nueva'; },
      v2_attendance_roster: () => roster.map(x => ({ ...x })),
      v2_attendance_roster_thumbs: () => roster.map(x => ({ playerId: x.player_id, thumb: `t/${x.player_id}-thumb.webp`, bucket: 'tanneros-private' })),
      // Porteros (h93): Damián entrena hoy con la academia; Iker es portero pero hoy no le toca.
      v2_attendance_roster_goalkeepers: () => porteros ? [
        { playerId: 'p0', academy: 'Academia de porteros', days: 'Martes', time: '5:00 a 6:00 pm', today: true },
        { playerId: 'p2', academy: 'Academia de porteros', days: 'Martes', time: '5:00 a 6:00 pm', today: false }] : [],
      v2_save_attendance: prm => { const ses = sesiones.find(x => x.id === prm.session_id); if (ses) { ses.present_count = prm.records.filter(r => ['present', 'late'].includes(r.status)).length; ses.status = 'completed'; }
        const m = new Map(prm.records.map(r => [r.player_id, r.status])); roster = roster.map(x => ({ ...x, status: m.get(x.player_id) || x.status })); return prm.records.length; },
      v2_lista_faltan: () => { if (faltan === 'truena') throw new Error('boom'); return faltan || []; }, v2_crecer_tanner: () => true,
      v2_request_player_withdrawal: () => true,
      // Avisar falta (h199): Dario avisó que está enfermo; Iker, "otro".
      v2_attendance_avisos: () => avisos ? [
        { playerId: 'p1', motivo: 'enfermedad', nota: 'Fiebre', justifica: true },
        { playerId: 'p2', motivo: 'otro', nota: null, justifica: false }] : []
    };
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'profe' } } } }), getUser: async () => ({ data: { user: { id: 'profe' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (n, prm) => { window.__llamadas.push({ n, prm }); return { data: R[n] ? R[n](prm) : null, error: null }; },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { mias, escribe, guardada, porteros, formacion, ayer, sinHoy, faltan, avisos, suspende, demo });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: [
    'export async function getSignedPhotoUrls(_s,b,paths){ const m={}; for(const x of paths) m[x]="/icon-512.png?"+encodeURIComponent(x); return m; }',
    'export async function getSignedPhotoUrl(){ return null; }', 'export async function getRawSignedPhotoUrl(){ return null; }',
    'export function clearPhotoCache(){}', 'export function forgetPhoto(){}'].join('\n') }));
  await p.goto('http://127.0.0.1:4801/v2/asistencia/' + liga, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#attendanceView:not(.hidden)', { timeout: 8000 });
  await p.waitForSelector('#categoryCards .as-equipo', { timeout: 6000 });
  return p;
}
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(x => x.n === n), n);
const estados = p => p.$$eval('#rosterList .as-estado', e => e.map(x => x.textContent.trim()));
const marcador = p => p.evaluate(() => ['mPresentes', 'mFaltas', 'mTarde', 'mSin'].map(id => document.getElementById(id).textContent).join('/'));
async function abreLista(p, cat) {
  await p.click(`#categoryCards .as-equipo[data-category="${cat}"]`);
  await p.waitForSelector('#rosterList .roster-row', { timeout: 6000 });
  await p.waitForTimeout(300);
}

// --- Fase D: día sin entreno ---
{
  const p = await abre({ suspende: true });
  await p.waitForFunction(() => /Sin entreno/.test(document.querySelector('#categoryCards .as-equipo[data-category="c1"]')?.textContent || ''), null, { timeout: 6000 }).catch(() => {});
  revisa('[fase D] la categoría sin entreno lo dice en su botón', /Sin entreno/.test(await p.textContent('#categoryCards .as-equipo[data-category="c1"]')));
  revisa('[fase D] las demás siguen igual', /Lista abierta/.test(await p.textContent('#categoryCards .as-equipo[data-category="c2"]')));
  await p.click('#categoryCards .as-equipo[data-category="c1"]');
  await p.waitForTimeout(300);
  revisa('[fase D] al tocarla explica por qué y no crea una lista', /no hay entrenamiento \(Asueto de prueba\)/.test(await p.textContent('#sessionMessage')) && (await llamadas(p, 'v2_create_attendance_session')).length === 0, await p.textContent('#sessionMessage'));
  await p.close();
}

// --- Inicio: mis categorías primero ---
{
  const p = await abre();
  const mias = await p.$$eval('#categoryCards .as-equipo', e => e.map(x => x.dataset.category));
  revisa('[inicio] mis categorías arriba, la ajena no', JSON.stringify(mias) === '["c1","c2"]', JSON.stringify(mias));
  revisa('[inicio] la ajena queda en "Cubrir otra categoría"', await p.isVisible('#coverBlock') && (await p.$$eval('#coverCards .as-equipo', e => e.length)) === 1);
  revisa('[inicio] se titula "Mis categorías"', (await p.textContent('#catsTitulo')).trim() === 'Mis categorías');
  const t10 = (await p.textContent('#categoryCards .as-equipo[data-category="c2"]')).replace(/\s+/g, ' ');
  revisa('[inicio] la categoría con lista de hoy lo dice', /Lista abierta/.test(t10), t10);
  revisa('[inicio] no hay scroll horizontal', !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));

  // Un toque abre la lista que ya existe: no crea otra.
  await abreLista(p, 'c2');
  revisa('[toque] la lista de hoy se abre sin crear otra sesión', (await llamadas(p, 'v2_create_attendance_session')).length === 0);
  const est = await estados(p);
  revisa('[todos presentes] una lista nunca guardada llega con todos presentes', est.length === 4 && est.every(x => x === 'Presente'), JSON.stringify(est));
  revisa('[todos presentes] pero nada se guarda sólo por abrirla', (await llamadas(p, 'v2_save_attendance')).length === 0);
  revisa('[marcador] 4 presentes, 0 faltas', (await marcador(p)) === '4/0/0/0', await marcador(p));
  revisa('[guardar] el botón dice cuántos vienen', /Guardar lista · 4 de 4/.test(await p.textContent('#saveAttendance')), await p.textContent('#saveAttendance'));
  revisa('[limpio] ya no hay bandera de baja en cada fila', (await p.$$('#rosterList .roster-flag')).length === 0);
  revisa('[limpio] ya no hay cuatro botones por niño', (await p.$$('#rosterList [data-s]')).length === 0);
  revisa('[caras] salen las fotos', (await p.$$('#rosterList .roster-avatar img')).length === 4);

  // Un toque: falta. Otro: presente otra vez.
  const toques = await p.$$('#rosterList .as-toque');
  await toques[1].click(); await p.waitForTimeout(80);
  revisa('[toque] tocar a un Tanner lo marca como falta', (await estados(p))[1] === 'Falta', JSON.stringify(await estados(p)));
  revisa('[marcador] sube a 1 falta', (await marcador(p)) === '3/1/0/0', await marcador(p));
  await toques[1].click(); await p.waitForTimeout(80);
  revisa('[toque] otro toque lo regresa a presente', (await estados(p))[1] === 'Presente');
  await toques[1].click(); await p.waitForTimeout(80);

  // "···": tarde.
  await p.click('#rosterList .roster-row:nth-child(3) .as-mas');
  await p.waitForSelector('#statusSheet:not(.hidden)');
  revisa('[opciones] la hoja marca el estado actual', await p.$eval('#statusSheet [data-s="present"]', b => b.classList.contains('active')));
  await p.click('#statusSheet [data-s="late"]');
  await p.waitForTimeout(80);
  revisa('[opciones] "Llegó tarde" queda marcado', (await estados(p))[2] === 'Tarde' && await p.isHidden('#statusSheet'), JSON.stringify(await estados(p)));
  revisa('[marcador] tarde cuenta como presente y aparte', (await marcador(p)) === '3/1/1/0', await marcador(p));

  // Toque largo: abre la hoja, no alterna.
  const caja = await (await p.$('#rosterList .roster-row:nth-child(4) .as-toque')).boundingBox();
  await p.mouse.move(caja.x + caja.width / 2, caja.y + 30);
  await p.mouse.down(); await p.waitForTimeout(650); await p.mouse.up();
  await p.waitForTimeout(120);
  revisa('[toque largo] abre las opciones', await p.isVisible('#statusSheet'));
  revisa('[toque largo] y no cambia al Tanner', (await estados(p))[3] === 'Presente', JSON.stringify(await estados(p)));
  await p.click('#statusSheet [data-s="excused"]');
  await p.waitForTimeout(80);

  // Reportar baja vive en la hoja.
  await p.click('#rosterList .roster-row:nth-child(1) .as-mas');
  await p.click('#statusBaja');
  revisa('[baja] "Reportar baja" abre el reporte para Presidencia', await p.isVisible('#bajaModal') && /Damián/.test(await p.textContent('#bajaTitle')));
  await p.click('#bajaCancel');

  // Salir sin guardar pregunta.
  let pregunto = '';
  p.once('dialog', d => { pregunto = d.message(); d.dismiss(); });
  await p.click('#closeRoster'); await p.waitForTimeout(120);
  revisa('[salir] sin guardar, pregunta antes de cerrar', /sin guardar/.test(pregunto) && await p.isVisible('#rosterDrawer'), pregunto);

  // Guardar manda exactamente lo que se ve.
  await p.click('#saveAttendance');
  await p.waitForFunction(() => document.getElementById('saveAttendance').textContent === 'Listo', null, { timeout: 4000 });
  const [g] = await llamadas(p, 'v2_save_attendance');
  const mandado = (g?.prm?.records || []).map(r => `${r.player_id}:${r.status}${r.punctuality ? ':' + r.punctuality : ''}`).join(',');
  revisa('[guardar] manda presente, falta, tarde y justificada tal cual', mandado === 'p0:present,p1:absent,p2:late:late,p3:excused', mandado);
  revisa('[guardar] confirma con números', /4 asistencias guardadas: 2 presentes de 4/.test(await p.textContent('#rosterMessage')), await p.textContent('#rosterMessage'));
  revisa('[guardar] la lista guardada no pierde las caras', (await p.$$('#rosterList .roster-avatar img')).length === 4);
  if (await p.isVisible('#faltanSheet')) await p.click('#faltanCerrar');
  await p.click('#saveAttendance'); await p.waitForTimeout(150);
  revisa('[listo] "Listo" cierra sin preguntar', await p.isHidden('#rosterDrawer'));
  await p.screenshot({ path: path.join(RAIZ, 'docs/evidencias/asistencia-inicio.png'), fullPage: true });
  await p.close();
}

// --- Categoría sin lista de hoy: un toque la crea y la abre ---
{
  const p = await abre();
  await abreLista(p, 'c1');
  const [c] = await llamadas(p, 'v2_create_attendance_session');
  revisa('[crear] un toque crea la lista de esa categoría', c?.prm?.category_id === 'c1', JSON.stringify(c?.prm || null));
  revisa('[crear] y la abre con todos presentes', (await estados(p)).every(x => x === 'Presente'));
  await p.screenshot({ path: path.join(RAIZ, 'docs/evidencias/asistencia-lista.png') });
  await p.close();
}

// --- Lista ya guardada: no se vuelve a marcar sola ---
{
  const p = await abre({ guardada: true });
  await abreLista(p, 'c2');
  const est = await estados(p);
  revisa('[guardada] respeta lo guardado y deja sin marcar a los nuevos', JSON.stringify(est) === '["Presente","Falta","Sin marcar","Sin marcar"]', JSON.stringify(est));
  revisa('[guardada] el marcador muestra los sin marcar', (await marcador(p)) === '1/1/0/2' && await p.isVisible('.as-gol.is-sin'), await marcador(p));
  revisa('[guardada] pide marcar a los que faltan', /Faltan 2 por marcar/.test(await p.textContent('#progressLabel')));
  await p.close();
}

// --- Profe sin categoría asignada: ve todas por igual ---
{
  const p = await abre({ mias: false });
  const todas = await p.$$eval('#categoryCards .as-equipo', e => e.map(x => x.dataset.category));
  revisa('[sin asignar] ve todas las categorías juntas', JSON.stringify(todas) === '["c1","c2","c3"]', JSON.stringify(todas));
  revisa('[sin asignar] sin bloque de cubrir y con título "Categorías"', await p.isHidden('#coverBlock') && (await p.textContent('#catsTitulo')).trim() === 'Categorías');
  await p.close();
}

// --- Sólo lectura ---
{
  const p = await abre({ escribe: false });
  await abreLista(p, 'c2');
  revisa('[lectura] no se marca a nadie solo', (await estados(p)).every(x => x === 'Sin marcar'), JSON.stringify(await estados(p)));
  revisa('[lectura] sin "···", sin "Todos presentes" y sin Guardar', (await p.$$('#rosterList .as-mas')).length === 0 && await p.isHidden('#allPresent') && await p.isHidden('#saveAttendance'));
  revisa('[lectura] las estampas no se pueden tocar', await p.$eval('#rosterList .as-toque', b => b.disabled));
  await p.close();
}

// --- Porteros: "portero + T10" (13/11/2026) ---
{
  const p = await abre({ porteros: true });
  await abreLista(p, 'c2');
  const est = await estados(p);
  revisa('[porteros] el portero al que hoy le toca con la academia llega "Con porteros", no presente ni falta', est[0] === 'Con porteros' && est[1] === 'Presente' && est[2] === 'Presente', JSON.stringify(est));
  const chips = await p.$$eval('#rosterList .as-portero', e => e.map(x => x.textContent.trim()));
  revisa('[porteros] la tarjeta lo dice: "Hoy con porteros" y "Portero" el día que no le toca', JSON.stringify(chips) === '["Hoy con porteros","Portero"]', JSON.stringify(chips));
  const toque = (await p.$$('#rosterList .as-toque'))[0];
  await toque.click(); await p.waitForTimeout(150);
  revisa('[porteros] si sí vino a su categoría, un toque lo pone Presente', (await estados(p))[0] === 'Presente');
  await toque.click(); await p.waitForTimeout(150);
  revisa('[porteros] otro toque, Falta', (await estados(p))[0] === 'Falta');
  await toque.click(); await p.waitForTimeout(150);
  revisa('[porteros] y otro, de regreso a Con porteros', (await estados(p))[0] === 'Con porteros');
  await p.click('#saveAttendance'); await p.waitForTimeout(400);
  const [g] = await llamadas(p, 'v2_save_attendance');
  const d = g?.prm?.records?.find(r => r.player_id === 'p0'), otro = g?.prm?.records?.find(r => r.player_id === 'p2');
  revisa('[porteros] se guarda justificada con la nota "Con porteros", y al otro portero nada raro', d?.status === 'excused' && d?.notes === 'Con porteros' && otro?.status === 'present' && otro?.notes === null, JSON.stringify(g?.prm?.records));
  revisa('[porteros] tras guardar sigue diciendo Con porteros', (await estados(p))[0] === 'Con porteros');
  await p.close();
}

// --- Avisar falta (h199): lo que avisó el papá llega marcado ---
{
  const p = await abre({ avisos: true });
  await abreLista(p, 'c2');
  const est = await estados(p);
  revisa('[avisos] enfermo llega Justificada y "otro" llega Falta', est[0] === 'Presente' && est[1] === 'Justificada' && est[2] === 'Falta' && est[3] === 'Presente', JSON.stringify(est));
  const chips = await p.$$eval('#rosterList .as-aviso', e => e.map(x => x.textContent.trim()));
  revisa('[avisos] la tarjeta dice qué avisó el papá', JSON.stringify(chips) === '["Avisó: enfermo","Avisó: otro"]', JSON.stringify(chips));
  revisa('[avisos] arriba dice cuántos avisaron', /2 avisaron falta en la app/.test(await p.textContent('#rosterMeta')), await p.textContent('#rosterMeta'));
  revisa('[avisos] el marcador cuenta las faltas avisadas', (await marcador(p)) === '2/2/0/0', await marcador(p));
  await p.click('#saveAttendance'); await p.waitForTimeout(400);
  const [g] = await llamadas(p, 'v2_save_attendance');
  const d = g?.prm?.records?.find(r => r.player_id === 'p1'), o = g?.prm?.records?.find(r => r.player_id === 'p2');
  revisa('[avisos] se guarda con el motivo en la nota', d?.status === 'excused' && d?.notes === 'Avisó en la app: enfermo · Fiebre' && o?.status === 'absent' && o?.notes === 'Avisó en la app: otro', JSON.stringify(g?.prm?.records));
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/a7-lista-profe-390.png' });
  await p.close();
}

// --- Hoy entrenas (h120): qué se entrena y "¿Apareció?" en un toque ---
{
  const p = await abre({ formacion: true });
  await abreLista(p, 'c2');
  await p.waitForSelector('#rosterHoy .he-card', { timeout: 4000 });
  const t = (await p.textContent('#rosterHoy')).replace(/\s+/g, ' ');
  revisa('[hoy entrenas] la lista dice el Reto, lo que buscamos y la jugada', /Reto: 1V1/.test(t) && /Buscamos: Que se atrevan a encarar/.test(t) && /Tu jugada: Dos Salidas/.test(t), t);
  await p.click('#rosterHoy [data-he-cierre="a_veces"]');
  await p.waitForFunction(() => document.querySelector('#rosterHoy [data-he-cierre="a_veces"]')?.classList.contains('activa'), null, { timeout: 4000 });
  const [c] = await llamadas(p, 'v2_close_session');
  revisa('[hoy entrenas] "¿Apareció?" se guarda en un toque', c?.prm?.session_id === 's1' && c?.prm?.closure === 'a_veces', JSON.stringify(c?.prm || null));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-asistencia-hoy.png' });
  await p.close();
}
// Pasar lista desde Inicio (29/12/2026): la liga abre la lista sola.
{
  const p = await abre({ formacion: true, liga: '?sesion=s1' });
  await p.waitForSelector('#rosterTitle', { state: 'visible', timeout: 5000 }).catch(() => {});
  await p.waitForFunction(() => /T10/.test(document.getElementById('rosterTitle')?.textContent || ''), null, { timeout: 5000 }).catch(() => {});
  revisa('[liga] desde Inicio la lista de hoy se abre sola, sin buscar la categoría', /T10/.test(await p.textContent('#rosterTitle').catch(() => '')) && !(await p.$eval('#rosterDrawer', d => d.classList.contains('hidden'))));
  revisa('[liga] la dirección queda limpia (sin ?sesion=)', !/sesion=/.test(await p.evaluate(() => location.search)));
  await p.close();
}
// ¿No se entrenó? (h196): con motivo, y la sesión deja de pedir lista.
{
  const p = await abre({ formacion: true });
  await abreLista(p, 'c2');
  await p.waitForSelector('#rosterHoy [data-he-no]', { timeout: 4000 });
  await p.click('#rosterHoy [data-he-no]');
  await p.waitForSelector('#rosterHoy [data-he-mot]');
  revisa('[no se entrenó] pide el motivo con cuatro opciones', (await p.$$('#rosterHoy [data-he-mot]')).length === 4);
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-no-se-entreno.png' });
  await p.click('#rosterHoy [data-he-no-cancela]');
  revisa('[no se entrenó] "Sí se entrenó" lo deja como estaba, sin guardar nada', !!(await p.$('#rosterHoy [data-he-no]')) && !(await llamadas(p, 'v2_cancel_attendance_session')).length);
  await p.click('#rosterHoy [data-he-no]');
  await p.click('#rosterHoy [data-he-mot="Lluvia o cancha"]');
  await p.waitForFunction(() => /No se entrenó/.test(document.getElementById('rosterHoy')?.textContent || ''), null, { timeout: 4000 });
  const [c] = await llamadas(p, 'v2_cancel_attendance_session');
  revisa('[no se entrenó] se guarda la sesión con su motivo', c?.prm?.session_id === 's1' && c?.prm?.reason === 'Lluvia o cancha', JSON.stringify(c?.prm || null));
  revisa('[no se entrenó] la lista ya no pide guardarse', /Listo/.test(await p.textContent('#saveAttendance').catch(() => '')));
  await p.close();
}
{
  const p = await abre({ formacion: true });
  await abreLista(p, 'c2');
  await p.waitForSelector('#rosterHoy [data-he-cierre="si"]', { timeout: 4000 });
  await p.click('#rosterHoy [data-he-cierre="si"]');
  await p.waitForFunction(() => document.querySelector('#rosterHoy [data-he-cierre="si"]')?.classList.contains('activa'), null, { timeout: 4000 });
  revisa('[no se entrenó] si ya cerró la sesión, ya no ofrece "No se entrenó"', !(await p.$('#rosterHoy [data-he-no]')));
  await p.close();
}
{
  const p = await abre();
  await abreLista(p, 'c2');
  await p.waitForTimeout(200);
  revisa('[hoy entrenas] sin acceso a Formación no sale nada', !(await p.$('#rosterHoy .he-card')));
  await p.close();
}

// --- Listas de hoy (26/12/2026): la misión del día ---
{
  const p = await abre();
  await p.waitForSelector('#asMision:not(.hidden)', { timeout: 4000 });
  const t = (await p.textContent('#asMision')).replace(/\s+/g, ' ');
  revisa('[misión] arriba dice cuántas listas van', /LISTAS DE HOY/.test(t) && /0 de 1 lista/.test(t) && /1\s*FALTA/.test(t), t);
  revisa('[misión] el botón grande dice cuál sigue', /PASA LISTA/.test(t) && /T10 ·/.test(t), t);
  const alto = await p.$eval('#asMision [data-mision-sigue]', b => b.getBoundingClientRect().height);
  revisa('[misión] el botón es grande (≥ 64 px)', alto >= 64, String(alto));
  revisa('[misión] una rayita por lista, la que sigue parpadea', (await p.$$eval('#asMision .juego-barra i', e => e.map(x => x.dataset.estado || '').join())) === 'siguiente');
  const antes = await p.evaluate(() => document.querySelector('#asMision').getBoundingClientRect().top < document.querySelector('#categoryCards').getBoundingClientRect().top);
  revisa('[misión] va arriba de las categorías', antes);
  revisa('[misión] sin scroll horizontal', !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-asistencia-mision.png' });
  await p.click('#asMision [data-mision-sigue]');
  await p.waitForSelector('#rosterList .roster-row', { timeout: 6000 });
  revisa('[misión] el botón abre esa lista, sin crear otra', (await p.textContent('#rosterTitle')).trim() === 'T10' && (await llamadas(p, 'v2_create_attendance_session')).length === 0);
  await p.waitForTimeout(250);
  await p.click('#saveAttendance');
  await p.waitForFunction(() => document.querySelector('#asMision')?.dataset.estado === 'completo', null, { timeout: 5000 });
  await p.click('#faltanCerrar'); await p.click('#closeRoster');
  await p.waitForTimeout(150);
  const h = (await p.textContent('#asMision')).replace(/\s+/g, ' ');
  revisa('[misión] al guardar: "Listas del día completas"', /Listas del día completas/.test(h) && /1 lista pasada/.test(h), h);
  revisa('[misión] completa: ya no hay botón', !(await p.$('#asMision [data-mision-sigue]')));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-asistencia-completa.png' });
  await p.close();
}
{
  const p = await abre({ ayer: true });
  await p.waitForSelector('#asMision:not(.hidden)', { timeout: 4000 });
  const t = (await p.textContent('#asMision')).replace(/\s+/g, ' ');
  revisa('[misión] primero la de hoy; la de ayer como aviso', /PASA LISTA/.test(t) && /T10/.test(t) && /1 lista de días pasados sin pasar/.test(t), t);
  await p.click('#asMision [data-mision-atras]');
  await p.waitForSelector('#rosterList .roster-row', { timeout: 6000 });
  revisa('[misión] el aviso abre la lista de ayer', (await p.textContent('#rosterTitle')).trim() === 'Mini Baby Tanner');
  await p.close();
}
{
  const p = await abre({ ayer: true, guardada: true });
  await p.waitForSelector('#asMision:not(.hidden)', { timeout: 4000 });
  const t = (await p.textContent('#asMision')).replace(/\s+/g, ' ');
  revisa('[misión] hoy ya quedó: el botón va a la de ayer', /TE QUEDÓ PENDIENTE/.test(t) && /Mini Baby Tanner/.test(t) && /Las de hoy ya quedaron/.test(t), t);
  await p.close();
}
{
  const p = await abre({ sinHoy: true });
  await p.waitForTimeout(300);
  revisa('[misión] sin listas hoy ni pendientes: no aparece', await p.isHidden('#asMision'));
  await p.close();
}
{
  const p = await abre({ escribe: false });
  await p.waitForTimeout(300);
  revisa('[misión] sólo lectura: no aparece', await p.isHidden('#asMision'));
  await p.close();
}

// --- Demo de venta (30/12/2026): el club demo es de solo lectura, pero el
// Formador sí pasa lista; no se crea ni se guarda nada en el servidor. ---
{
  const p = await abre({ demo: true, escribe: false, sinHoy: true, ayer: true });
  await abreLista(p, 'c1');
  const filas = await p.$$eval('#rosterList .roster-row', r => r.length);
  revisa('[demo] tocar la categoría abre la lista con sus jugadores', filas === 4, String(filas));
  revisa('[demo] la lista llega toda presente para sólo tocar faltas', await p.isVisible('#saveAttendance'));
  await p.click('#rosterList .roster-row'); await p.click('#saveAttendance'); await p.waitForTimeout(300);
  const ll = await p.evaluate(() => window.__llamadas.map(x => x.n));
  revisa('[demo] no crea ni guarda nada en el servidor', !ll.includes('v2_create_attendance_session') && !ll.includes('v2_save_attendance'), ll.join(','));
  const m = await p.textContent('#rosterMessage');
  revisa('[demo] al guardar dice cuántos vinieron y que en la demo no se guarda', /3 presentes de 4/.test(m) && /Es la demo/.test(m), m);
  await p.close();
}
{
  const p = await abre({ escribe: false, sinHoy: true, ayer: true });
  await p.click('#categoryCards .as-equipo[data-category="c1"]'); await p.waitForTimeout(300);
  revisa('[demo] un club real de solo lectura sigue sin poder crear lista', /Todavía no hay lista/.test(await p.textContent('#sessionMessage')) && await p.isHidden('#rosterDrawer'));
  await p.close();
}

// --- Escribirle a la familia de quien lleva 2 faltas (27/12/2026) ---
{
  const p = await abre({ faltan: [{ id: 'p1', name: 'Dario Montalvo', firstName: 'Dario', missed: 2, guardian: { name: 'Elena Díaz', phone: '4771234567' } }, { id: 'p2', name: 'Iker Ramírez', firstName: 'Iker', missed: 3, guardian: { name: '', phone: '4771234568' } }] });
  await p.evaluate(() => { window.__wa = []; window.open = u => { window.__wa.push(u); return null; }; });
  await abreLista(p, 'c2'); await p.click('#saveAttendance'); await p.waitForSelector('#faltanSheet:not(.hidden)', { timeout: 4000 });
  if (process.env.SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.SHOTS}/lista-faltan.png` }); }
  await p.click('#faltanLista [data-i="0"] [data-escribe]');
  const wa = decodeURIComponent((await p.evaluate(() => window.__wa))[0] || '');
  revisa('[familia] al guardar abre WhatsApp a la mamá, de parte del profe', wa.startsWith('https://wa.me/524771234567?text=Hola Elena, soy Pepe, profe, de Tannery City FC.') && /Extrañamos a Dario/.test(wa), wa);
  revisa('[familia] abrir no cuenta como enviado', (await llamadas(p, 'v2_crecer_tanner')).length === 0);
  await p.click('#faltanLista [data-si]'); await p.waitForTimeout(100);
  const c = (await llamadas(p, 'v2_crecer_tanner'))[0]?.prm;
  revisa('[familia] "Sí, lo envié" lo anota con su lista', c?.player_id === 'p1' && c?.session_id === 's1' && /Listo, ya le escribiste/.test(await p.textContent('#faltanLista')), JSON.stringify(c));
  revisa('[familia] botones de 44 y sin salirse', !(await p.$$eval('#faltanSheet button', b => b.filter(x => x.getBoundingClientRect().height < 44).length)) && !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  await p.click('#faltanCerrar'); revisa('[familia] "Ahora no" regresa a la lista guardada', await p.isHidden('#faltanSheet') && await p.isVisible('#rosterDrawer') && await p.isHidden('#statusBackdrop'));
  await p.close();
}
// --- El Tercer Tiempo (29/12/2026): todo lo que sigue, en una tarjeta ---
{
  const faltan = [{ id: 'p1', name: 'Dario Montalvo', firstName: 'Dario', missed: 2, guardian: { name: 'Elena Díaz', phone: '4771234567' } }, { id: 'p2', name: 'Iker Ramírez', firstName: 'Iker', missed: 3, guardian: { name: 'Rosa Vega', phone: '4771234568' } }];
  const p = await abre({ faltan, formacion: true }), txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  const foto = async n => { if (process.env.QA_FOTO) { await p.waitForTimeout(450); await p.screenshot({ path: `${process.env.QA_FOTO}-${n}.png` }); } };
  await p.evaluate(() => { window.__wa = []; window.open = u => { window.__wa.push(u); return null; }; });
  await abreLista(p, 'c2'); await p.waitForSelector('#rosterHoy .he-card');
  revisa('[tercer] antes de guardar no estorba', await p.isHidden('#faltanSheet') && await p.isHidden('#tercerSeguir'));
  await p.click('#saveAttendance'); await p.waitForSelector('#faltanSheet:not(.hidden)', { timeout: 4000 });
  revisa('[tercer] junta faltas, niño nuevo y cierre', await txt('#faltanTitulo') === 'Tercer Tiempo' && await txt('#tercerFaltan') === 'Ya acabó el partido, profe. Te faltan 4.' && /Llegó un niño nuevo.*Apareció lo que buscábamos/.test(await txt('#faltanLista')), await txt('#faltanSheet'));
  await foto('tercer-1');
  await p.click('[data-i="1"] [data-escribe]');
  const wa = decodeURIComponent((await p.evaluate(() => window.__wa)).at(-1) || '');
  revisa('[tercer] desde la tercera falta el mensaje pregunta qué pasó', /Hola Rosa, soy Pepe, profe/.test(wa) && /Ya van 3 entrenamientos sin Iker/.test(wa) && /¿Pasó algo\?/.test(wa), wa);
  await p.click('[data-si]'); await p.waitForTimeout(80);
  await p.click('#faltanCerrar');
  revisa('[tercer] "Después" deja un botón con lo que falta', await p.isHidden('#faltanSheet') && await txt('#tercerSeguir') === 'Tercer Tiempo · te faltan 3', await txt('#tercerSeguir'));
  await foto('tercer-despues');
  await p.click('#tercerSeguir'); await p.click('[data-i="0"] [data-escribe]'); await p.click('[data-i="0"] [data-si]'); await p.waitForTimeout(80);
  await p.click('[data-nadie]'); await foto('tercer-2');
  await p.click('[data-cierre="si"]'); await p.waitForTimeout(120);
  const c = (await llamadas(p, 'v2_close_session'))[0]?.prm;
  revisa('[tercer] el cierre guarda en su sesión y arriba también se ve', c?.session_id === 's1' && c?.closure === 'si' && await p.$eval('#rosterHoy [data-he-cierre="si"]', b => b.getAttribute('aria-pressed') === 'true'), JSON.stringify(c));
  revisa('[tercer] completo: lo celebra y ya no pide nada', /Tercer Tiempo completo/.test(await txt('#faltanTitulo')) && await txt('#faltanCerrar') === 'Terminar' && await p.isHidden('#tercerSeguir') && await p.$$eval('#tercerBarra i', x => x.length === 4 && x.every(i => i.className === 'lleno')));
  await foto('tercer-3');
  revisa('[tercer] 44 px y sin salirse', !(await p.$$eval('#faltanSheet button', b => b.filter(x => x.getBoundingClientRect().height < 44).length)) && !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  await p.click('#faltanCerrar'); await p.close();
}
{
  const p = await abre(); await abreLista(p, 'c2'); await p.click('#saveAttendance'); await p.waitForSelector('#faltanSheet:not(.hidden)');
  revisa('[tercer] sin faltas ni Formación sólo pregunta por el niño nuevo', (await p.$$eval('#faltanLista .as-falta', x => x.length)) === 1 && /asistencias guardadas/.test(await p.textContent('#rosterMessage')));
  await p.route(u => u.pathname === '/nuevo/', r => r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(path.join(RAIZ, 'v2/nuevo/index.html'), 'utf8') }));
  await Promise.all([p.waitForURL('**/nuevo/?sesion=s1', { waitUntil: 'commit' }), p.click('[data-apunta]')]); await p.waitForSelector('body[data-listo] #nnForma', { timeout: 5000 });
  revisa('[tercer] Apuntarlo lleva al registro con su lista', p.url().endsWith('/nuevo/?sesion=s1'), p.url());
  await p.close();
}
{
  const p = await abre({ guardada: true, liga: '?sesion=s1&tercer=1' }); await p.waitForSelector('#faltanSheet:not(.hidden)');
  revisa('[tercer] de regreso abre la misma tarjeta y limpia la liga', /Te falta 1/.test(await p.textContent('#tercerFaltan')) && !/tercer|sesion/.test(p.url()), p.url());
  await p.close();
}
{
  const p = await abre({ guardada: true }); await abreLista(p, 'c2');
  revisa('[tercer] una lista ya guardada lo recuerda sin abrirse sola', await p.isHidden('#faltanSheet') && await p.isVisible('#tercerSeguir')); await p.close();
}
{
  const p = await abre({ escribe: false, guardada: true }); await abreLista(p, 'c2');
  revisa('[tercer] sólo lectura: no aparece', await p.isHidden('#faltanSheet') && await p.isHidden('#tercerSeguir')); await p.close();
}
{
  const p = await abre({ faltan: 'truena' }); await abreLista(p, 'c2'); await p.click('#saveAttendance'); await p.waitForSelector('#faltanSheet:not(.hidden)');
  revisa('[tercer] si fallan las faltas, la lista igual queda guardada', /asistencias guardadas/.test(await p.textContent('#rosterMessage'))); await p.close();
}

await nav.close(); srv.close();
let mal = 0;
for (const r of revisiones) if (!r.ok) { mal++; console.error(` - ${r.nombre}${r.detalle ? ' :: ' + r.detalle : ''}`); }
if (errores.length) { console.error('ERRORES DEL NAVEGADOR:'); errores.forEach(e => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Lista de asistencia humo FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Lista de asistencia humo OK · ${revisiones.length} revisiones: todos presentes, toque, opciones, guardar, mis categorías, sólo lectura y listas de hoy`);
