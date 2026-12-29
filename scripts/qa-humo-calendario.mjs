/* CALENDARIO: TOCAR UN DÍA PARA AGREGAR, Y LA CARA DEL CUMPLEAÑERO A LA VISTA.
 *
 * Pedido (19/10/2026, con captura de iPhone):
 *   · "Fíjate cómo se tapa todo el morrillo": en la tarjeta del cumpleaños el
 *     nombre iba ENCIMA de la foto y le tapaba la cara. Ahora la foto va arriba
 *     y el texto debajo, sin encimarse.
 *   · "Si hay que agregar algo al calendario, que se pueda uno meter": tocar un
 *     día enseña su agenda y un botón "+ Agregar el 19 oct" que abre el
 *     formulario con esa fecha ya puesta.
 * Levanta la pantalla REAL con un Supabase falso, a 390px.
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
await new Promise(r => srv.listen(4771, r));

const hoy = new Date(); const Y = hoy.getFullYear(), M = hoy.getMonth();
const iso = (d, h = 18) => new Date(Y, M, d, h, 0).toISOString();
const pad = v => String(v).padStart(2, '0');
const DIA_VACIO = hoy.getDate() === 22 ? 23 : 22;   // un día sin nada, siempre de este mes
const ITEMS = [
  { source:'birthday', sourceId:'p1', startsAt: iso(11, 12), allDay:true, title:'Cumpleaños', detail:'Cumple 4' },
  { source:'match', sourceId:'m1', startsAt: iso(13, 17), title:'Mini Baby Tanner · vs MLK', detail:'Copa' },
  { source:'session', sourceId:'s1', startsAt: iso(13, 18), title:'Entrenamiento T10', location:'Cancha 1' }
];
const PLAYERS = [{ id:'p1', first_name:'Luis Alberto', last_name:'Reyes Hernandez', category:'Baby Tanner', birth_date:`2022-${pad(M + 1)}-11`, photo_thumb_path:'org/p1-thumb.webp', photo_bucket:'tanneros-private' }];

const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ n, ok, d });

async function abre(escribe = true, planMes = null) {
  const pg = await nav.newPage({ viewport: { width: 390, height: 844 }, colorScheme: process.env.QA_ESQUEMA || 'light' });
  pg.on('pageerror', e => errores.push('pageerror: ' + e.message));
  await pg.addInitScript(({ ITEMS, PLAYERS, escribe, planMes }) => {
    window.__rpc = [];
    const R = { v2_my_context: [escribe ? { organization_id:'o1', organization_name:'Tannery City FC', role:'Presidencia', is_owner:true } : { organization_id:'o1', organization_name:'Tannery City FC', role:'Formadores', is_owner:false }],
      v2_my_modules: [{ module_code:'calendar', enabled:true, can_read:true, can_write:escribe }],
      v2_players: PLAYERS, v2_calendar: ITEMS, v2_upsert_club_event_notify: { ok:true },
      v2_match_board: { canWrite:true, categories:[{ name:'T10', mine:true }, { name:'T12', mine:false }], opponents:['Leones'] }, v2_save_match_sheet: 'm-nuevo',
      v2_calendar_training_status: [{ sessionId:'s1', challenge:'Balón', plan:'none', closed:false }],
      v2_calendar_retos: [{ weekStart:'2026-12-07', categoryId:'c6', category:'T6', code:'1v1', name:'1V1', baby:false, behavior:'Que se atrevan a encarar', ciclo:1, semana:3 },
        { weekStart:'2026-12-07', categoryId:'cb', category:'Baby', code:'movimiento', name:'Movimiento', baby:true, behavior:'', ciclo:1, semana:3 },
        { weekStart:'2026-12-14', categoryId:'c6', category:'T6', code:'jugar_juntos', name:'Jugar juntos', baby:false, behavior:'', ciclo:1, semana:4 }] };
    window.__fake = { auth: { getSession: async () => ({ data:{ session:{ user:{ id:'u1' } } } }), onAuthStateChange(){ return { data:{ subscription:{ unsubscribe(){} } } }; } },
      rpc: async (n, p) => {
        window.__rpc.push({ n, p });
        if (planMes && n === 'v2_month_plan') return { data: { ...planMes, month: p.month, status: window.__publicado ? 'published' : 'draft' }, error: null };
        if (planMes && n === 'v2_publish_month_plan') { window.__publicado = true; return { data: {}, error: null }; }
        return { data: R[n] ?? null, error: null };
      } };
  }, { ITEMS, PLAYERS, escribe, planMes });
  await pg.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function createClient(){ return window.__fake; }' }));
  await pg.route('**/v2/photo-cache.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export async function getSignedPhotoUrls(_s,_b,paths){ const m={}; for(const p of paths) m[p]="/icon-512.png"; return m; }' }));
  await pg.route('**/v2/branding-auto.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'' }));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.goto('http://127.0.0.1:4771/v2/calendario/', { waitUntil:'domcontentloaded' });
  await pg.waitForSelector('#view:not(.hidden)', { timeout: 8000 });
  await pg.waitForTimeout(300);
  return pg;
}

{
  const pg = await abre();
  // Rediseño iOS (30/11/2026): al abrir ya está elegido HOY con su agenda abajo.
  const hoyKey = `${Y}-${pad(M + 1)}-${pad(hoy.getDate())}`;
  revisa('[ios] al abrir, hoy ya está elegido', await pg.getAttribute(`.day[data-day="${hoyKey}"]`, 'aria-pressed') === 'true');
  revisa('[ios] el título del día dice Hoy', /^Hoy/.test(await pg.textContent('#agendaTitle')), await pg.textContent('#agendaTitle'));
  revisa('[ios] agregar está a un toque desde que abre', await pg.isVisible('#addOnDay') && await pg.isVisible('#addEventButton'));
  // Dos vistas como la agenda pública (30/11/2026): abre en Calendario.
  revisa('[vistas] abre en Calendario: se ve el mes y no la Lista', (await pg.getAttribute('#view', 'data-vista')) === 'cal' && await pg.isVisible('#monthGrid') && !(await pg.isVisible('#listaMes')));
  revisa('[vistas] el día trae sus chips: hora de entrenamiento y Partido', await pg.evaluate(() => { const d = document.querySelector('.day[data-day$="-13"]'); return !!d && /18:00/.test(d.textContent) && /Partido/.test(d.textContent); }));
  await pg.click('.ic-vistas [data-vista="lista"]');
  await pg.waitForTimeout(200);
  const lista = await pg.evaluate(() => ({ dias: document.querySelectorAll('#listaMes .tcal-tdia').length, mes: document.getElementById('monthGrid').offsetParent !== null, cumple: !!document.querySelector('#listaMes .source-birthday') }));
  revisa('[vistas] Lista: una tarjeta por día, con cumpleaños, y el mes se esconde', lista.dias >= 28 && !lista.mes && lista.cumple, JSON.stringify(lista));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png', '-lista.png') });
  // Tanner Calendar (28/12/2026): el mismo que el público, con Semana y filtros.
  await pg.click('.ic-vistas [data-vista="semana"]'); await pg.waitForTimeout(150);
  const sem = await pg.evaluate(() => ({ tira: document.querySelectorAll('#semanaMes .tcal-semtira > *').length, tarjetas: document.querySelectorAll('#semanaMes .tcal-tdia').length, mes: document.getElementById('monthGrid').offsetParent !== null, filtros: !!document.querySelector('#tcalFiltros .tcal-tipos') }));
  revisa('[semana] tira de 7 días, tarjetas del día y el mes se esconde', sem.tira === 7 && sem.tarjetas >= 1 && !sem.mes && sem.filtros, JSON.stringify(sem));
  revisa('[filtros] el staff ve Cumpleaños entre los tipos', await pg.isVisible('#tcalFiltros [data-tipo="cumple"]'));
  await pg.click('.ic-vistas [data-vista="cal"]');
  await pg.waitForTimeout(150);
  await pg.click('#tcalFiltros [data-tipo="partido"]'); await pg.waitForTimeout(100);
  revisa('[filtros] apagar Partidos lo quita del 13 y se puede volver a prender', !/Partido/.test(await pg.textContent('.day[data-day$="-13"]')));
  await pg.click('#tcalFiltros [data-tipo="partido"]'); await pg.waitForTimeout(100);
  revisa('[ios] sin filtros ni panel de cumpleaños que estorben', !(await pg.$('[data-filter]')) && !(await pg.$('#birthdayLead')));

  // El día del cumpleaños: la foto al lado del nombre, sin taparle la cara.
  await pg.click(`.day:not(.blank) >> text="11"`);
  await pg.waitForTimeout(200);
  const tarjeta = await pg.evaluate(() => {
    const c = document.querySelector('.rail-card.source-birthday.has-photo'); if (!c) return null;
    const foto = c.querySelector('.rail-foto').getBoundingClientRect(), nombre = c.querySelector('.rail-pie strong').getBoundingClientRect();
    const tapa = !(nombre.left >= foto.right - 1 || nombre.top >= foto.bottom - 1);
    return { tapa, nombre: c.querySelector('.rail-pie strong').textContent };
  });
  revisa('[cumple] la foto y el nombre no se enciman: la cara a la vista', tarjeta && !tarjeta.tapa && /Luis Alberto/.test(tarjeta.nombre), JSON.stringify(tarjeta));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png', '-mes.png'), fullPage: true });

  // Un día con cosas: su agenda en lista y el botón con esa fecha.
  await pg.click(`.day:not(.blank) >> text="13"`);
  await pg.waitForTimeout(200);
  revisa('[día] el título dice el día elegido', /13/.test(await pg.textContent('#agendaTitle')), await pg.textContent('#agendaTitle'));
  const cab = await pg.evaluate(() => { const t = document.getElementById('agendaTitle').getBoundingClientRect(), b = document.getElementById('addOnDay').getBoundingClientRect(); return { x: Math.round(t.left), mismaFila: Math.abs((t.top + t.bottom) / 2 - (b.top + b.bottom) / 2) < 24 }; });
  revisa('[día] el título a la izquierda y "+ Agregar" en la misma fila', cab.x < 50 && cab.mismaFila, JSON.stringify(cab));
  revisa('[día] su agenda: el partido y el entrenamiento, en lista', (await pg.$$('#agendaRail.dia .rail-card')).length === 2);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png', '-dia.png'), fullPage: true });
  revisa('[día] botón "+ Agregar el 13 …"', /\+ Agregar el 13/.test(await pg.textContent('#addOnDay')) && await pg.isVisible('#addOnDay'), await pg.textContent('#addOnDay'));
  const plan = await pg.evaluate(() => { const r = document.querySelector('#agendaRail .source-session'); return r ? { reto: r.querySelector('.ic-reto')?.textContent, estado: r.querySelector('.ic-estado')?.textContent, liga: r.getAttribute('href') } : null; });
  revisa('[supervisión] Dirección/Presidencia ven el Reto y si el profe ya planeó', plan && plan.reto === 'Reto: Balón' && plan.estado === 'Sin plan del profe' && plan.liga === '/formacion/', JSON.stringify(plan));
  revisa('[un toque] tocar el partido abre su hoja en Partidos', (await pg.getAttribute('#agendaRail a.source-match', 'href')) === '/partidos/?partido=m1');

  // Partido desde aquí mismo: + → Partido → categoría, rival, tipo → guardar.
  await pg.click('#addOnDay');
  await pg.waitForSelector('#addModal:not(.hidden) [data-op]', { timeout: 3000 }).catch(() => {});
  revisa('[agregar] el + pregunta: partido, entrenamiento o evento', (await pg.$$('#addModal [data-op]')).length === 3);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png', '-agregar.png') });
  await pg.click('#addModal [data-op="partido"]');
  await pg.waitForSelector('#agRival', { timeout: 3000 }).catch(() => {});
  await pg.fill('#agRival', 'Pumas');
  await pg.click('#agGuardar');
  await pg.waitForTimeout(400);
  const hojaP = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_save_match_sheet').map(x => x.p.sheet)[0]);
  revisa('[agregar] el partido se guarda en el día elegido, con su categoría', hojaP && hojaP.date === `${Y}-${pad(M + 1)}-13` && hojaP.category === 'T10' && hojaP.opponent === 'Pumas', JSON.stringify(hojaP));
  revisa('[agregar] avisa sin ventana extra', await pg.isVisible('#toast'));

  // Un día vacío: dice que no hay nada y deja agregar con la fecha puesta.
  await pg.click(`.day:not(.blank) >> text="${DIA_VACIO}"`);
  await pg.waitForTimeout(200);
  revisa('[día vacío] invita a agregar', /Toca "\+ Agregar"/.test(await pg.textContent('#empty')) && await pg.isVisible('#empty'));
  await pg.click('#addOnDay');
  await pg.waitForSelector('#addModal:not(.hidden) [data-op="evento"]', { timeout: 3000 }).catch(() => {});
  await pg.click('#addModal [data-op="evento"]');
  await pg.waitForSelector('#eventModal:not(.hidden)', { timeout: 3000 }).catch(() => {});
  const fecha = await pg.inputValue('#eventDate');
  revisa('[agregar] abre el formulario con la fecha de ese día, 6 pm', fecha === `${Y}-${pad(M + 1)}-${pad(DIA_VACIO)}T18:00`, fecha);
  revisa('[agregar] lo esencial a la vista y lo demás en "Más opciones"', await pg.isVisible('#eventTitle') && !(await pg.isVisible('#eventNotes')));
  await pg.fill('#eventTitle', 'Junta de papás');
  await pg.click('#saveEvent');
  await pg.waitForTimeout(400);
  const guardado = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_upsert_club_event_notify').map(x => x.p)[0]);
  revisa('[agregar] se guarda en esa fecha', guardado && guardado.title === 'Junta de papás' && new Date(guardado.starts_at).getDate() === new Date(`${fecha}`).getDate(), JSON.stringify(guardado));
  revisa('[todo] nada se sale a 390px', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA, fullPage: true });

  // Deslizar el mes a la izquierda pasa al siguiente.
  const antes = await pg.textContent('#monthName');
  await pg.evaluate(() => { const g = document.getElementById('monthGrid'), t = (x) => new Touch({ identifier: 1, target: g, clientX: x, clientY: 300 });
    g.dispatchEvent(new TouchEvent('touchstart', { touches: [t(300)], changedTouches: [t(300)], bubbles: true }));
    g.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(120)], bubbles: true })); });
  await pg.waitForTimeout(400);
  revisa('[ios] deslizar a la izquierda pasa al mes siguiente', (await pg.textContent('#monthName')) !== antes, `${antes} → ${await pg.textContent('#monthName')}`);
  await pg.close();
}
{
  const pg = await abre(false);
  await pg.click(`.day:not(.blank) >> text="13"`); await pg.waitForTimeout(200);
  revisa('[permiso] quien sólo lee no ve "+ Agregar"', await pg.isHidden('#addOnDay') && await pg.isHidden('#addEventButton'));
  revisa('[permiso] un formador no ve el estado de los planes', !(await pg.$('.ic-plan')) && !(await pg.evaluate(() => window.__rpc.some(x => x.n === 'v2_calendar_training_status'))));
  await pg.close();
}

// Retos (h118): qué entrena cada categoría, semana por semana, con filtro.
{
  const pg = await abre(false);
  revisa('[retos] el calendario interno pide los Retos del mes', await pg.evaluate(() => window.__rpc.some(x => x.n === 'v2_calendar_retos')));
  await pg.click('.ic-vistas [data-vista="retos"]'); await pg.waitForTimeout(150);
  const t = (await pg.textContent('#retosMes')).replace(/\s+/g, ' ');
  revisa('[retos] por semana: T6 1V1 con lo que buscamos y su semana del ciclo; Baby con su mundo', await pg.isVisible('#retosMes') && await pg.isHidden('#monthGrid') && /Reto: 1V1/.test(t) && /Buscamos: Que se atrevan a encarar/.test(t) && /Semana 3 de 12/.test(t) && /Mundo: Movimiento/.test(t), t);
  revisa('[retos] dos semanas, cada una con su tarjeta', (await pg.$$('.ic-retos-semana')).length === 2);
  await pg.click('[data-reto-cat="cb"]'); await pg.waitForTimeout(100);
  revisa('[retos] el filtro deja sólo la categoría elegida', (await pg.$$('.ic-reto-fila')).length === 1 && /Movimiento/.test(await pg.textContent('#retosMes')));
  if (process.env.QA_FOTO) { await pg.click('[data-reto-cat=""]'); await pg.screenshot({ path: process.env.QA_FOTO + '-cal-retos.png' }); }
  await pg.close();
}

// Publicar el mes (21/12/2026): "no hay un botón de publicar... que sea bien
// fácil de encontrar". Barra dorada fija abajo para quien planea; si hay
// partido y entrenamiento el mismo día, los quita en el mismo toque.
{
  const mm = `${Y}-${pad(M + 1)}`;
  const planMes = { canPlan: true, deadline: `${Y}-${pad(M + 1)}-28`, categories: [{ id: 'c10', name: 'T10' }],
    sessions: [{ categoryId: 'c10', date: `${mm}-12`, start: '17:00', end: '18:30', slotId: 'sl1', origin: 'horario' },
               { categoryId: 'c10', date: `${mm}-14`, start: '17:00', end: '18:30', slotId: 'sl1', origin: 'horario' }],
    exceptions: [], matches: [{ date: `${mm}-12`, category: 'T10', opponent: 'Leones' }], events: [] };
  const pg = await abre(true, planMes);
  await pg.waitForSelector('#publicaBar:not(.hidden)', { timeout: 4000 }).catch(() => {});
  const txt = ((await pg.textContent('#publicaBar').catch(() => '')) || '').replace(/\s+/g, ' ');
  const mesNom = new Date(Y, M, 1).toLocaleDateString('es-MX', { month: 'long' });
  revisa('[publicar] quien planea ve la barra "Publicar <mes>" sin buscarla', await pg.isVisible('#publicaBar') && new RegExp(`Publicar ${mesNom}`, 'i').test(txt) && /Borrador/.test(txt), txt);
  await pg.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await pg.waitForTimeout(150);
  const caja = await pg.evaluate(() => { const r = document.querySelector('#publicaBar').getBoundingClientRect(); return { abajo: r.bottom <= innerHeight && r.top > innerHeight / 2, ancho: r.width }; });
  revisa('[publicar] sigue a la vista aunque bajes hasta el final', caja.abajo && caja.ancho > 200, JSON.stringify(caja));
  // 28/12/2026 (PC): la barra flotante tapaba la agenda del día y no se podía editar.
  const tapa = await pg.evaluate(() => { const b = document.querySelector('#publicaBar').getBoundingClientRect(); return [...document.querySelectorAll('.ic-day button, .ic-more button')].filter(x => x.offsetParent).some(x => { const r = x.getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom && r.right > b.left && r.left < b.right; }); });
  revisa('[publicar] al final no tapa la agenda del día ni sus botones', !tapa);
  revisa('[publicar] nada se sale a 390px', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (process.env.QA_FOTO) await pg.screenshot({ path: process.env.QA_FOTO + '-cal-publicar-barra.png' });
  await pg.click('#publicaBar');
  await pg.waitForSelector('#publicaHoja', { timeout: 3000 }).catch(() => {});
  const hoja = ((await pg.textContent('#publicaHoja').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[publicar] la hoja dice qué se publica y avisa del día con partido y entrenamiento', /2 entrenamientos/.test(hoja) && /1 partido/.test(hoja) && /partido y entrenamiento/.test(hoja) && /12 · T10 17:00/.test(hoja) && /Quitar ese entrenamiento y publicar/.test(hoja) && /Publicar así/.test(hoja), hoja);
  if (process.env.QA_FOTO) await pg.screenshot({ path: process.env.QA_FOTO + '-cal-publicar-hoja.png' });
  await pg.click('[data-pub="quitar"]');
  await pg.waitForFunction(() => window.__rpc.some(x => x.n === 'v2_publish_month_plan'), null, { timeout: 3000 }).catch(() => {});
  const llamadas = await pg.evaluate(() => window.__rpc.filter(x => /v2_add_schedule_exception|v2_publish_month_plan/.test(x.n)).map(x => x.n === 'v2_publish_month_plan' ? `publica:${x.p.month}` : `quita:${x.p.exception.date}:${x.p.exception.categoryId}:${x.p.exception.slotId}:${x.p.exception.kind}`).join(','));
  revisa('[publicar] un toque: quita el entrenamiento del día del partido y publica el mes', llamadas === `quita:${mm}-12:c10:sl1:cancelacion,publica:${mm}-01`, llamadas);
  await pg.waitForSelector('#publicaBar.hidden', { timeout: 3000 }).catch(() => {});
  revisa('[publicar] ya publicado: la barra se va y avisa', await pg.isHidden('#publicaBar') && /publicado/.test(await pg.textContent('#toast')) && !(await pg.$('#publicaHoja')));
  await pg.close();
  const f = await abre(false, planMes);
  await f.waitForTimeout(300);
  revisa('[publicar] un formador no ve la barra ni pide el plan', await f.isHidden('#publicaBar') && !(await f.evaluate(() => window.__rpc.some(x => x.n === 'v2_month_plan'))));
  await f.close();
}

// Entrenamientos cancelados (28/12/2026): "el 24 y el 31 ya los quitamos y
// siguen saliendo a las 17:00". Ya no salen como hora; el día dice "Sin
// entrenamiento". Y desde el día, quien planea abre el Plan del mes ahí mismo.
{
  const mm = `${Y}-${pad(M + 1)}`;
  ITEMS.push(
    { source:'session', sourceId:'c1', startsAt: iso(26, 17), title:'Entrenamiento', detail:'T12', status:'cancelled' },
    { source:'session', sourceId:'c2', startsAt: iso(27, 17), title:'Entrenamiento', detail:'T10', status:'cancelled' },
    { source:'session', sourceId:'c3', startsAt: iso(27, 17), title:'Entrenamiento', detail:'T10', status:'scheduled' });
  const planMes = { canPlan: true, deadline: `${mm}-28`, categories: [{ id: 'c10', name: 'T10' }], sessions: [{ categoryId: 'c10', date: `${mm}-26`, start: '17:00', end: '18:30', slotId: 'sl1', origin: 'horario' }], exceptions: [], matches: [], events: [] };
  const pg = await abre(true, planMes);
  await pg.waitForTimeout(300);
  const celdas = await pg.evaluate(() => { const t = (k) => document.querySelector(`.day[data-day$="-${k}"]`)?.textContent || ''; return { d26: t('26'), d27: t('27') }; });
  revisa('[cancelado] el día cancelado dice "Sin entreno" y no la hora', /Sin ent/.test(celdas.d26) && !/17:00/.test(celdas.d26), JSON.stringify(celdas));
  revisa('[cancelado] si se volvió a programar, sale una sola vez la hora y sin aviso', /17:00/.test(celdas.d27) && !/Sin ent/.test(celdas.d27), JSON.stringify(celdas));
  await pg.click('.day[data-day$="-26"]'); await pg.waitForTimeout(150);
  const rail = ((await pg.textContent('#agendaRail')) || '').replace(/\s+/g, ' ');
  revisa('[cancelado] en el día: "Sin entrenamiento · T12 · cancelado"', /Sin entrenamiento/.test(rail) && /T12 · cancelado/.test(rail), rail);
  if (process.env.QA_FOTO) await pg.screenshot({ path: process.env.QA_FOTO + '-cal-cancelado.png', fullPage: true });
  await pg.click(`.day[data-day$="-${pad(hoy.getDate())}"]`); await pg.waitForTimeout(150);
  {
    revisa('[editar día] quien planea ve "Cambiar este día" o "Quitar o cambiar" en hoy', await pg.isVisible('#editDay'));
  revisa('[editar día] en un día que ya pasó no sale', hoy.getDate() === 1 || await pg.evaluate(async () => { document.querySelector('.day[data-day$="-01"]')?.click(); await new Promise(r => setTimeout(r, 100)); const oculto = document.getElementById('editDay').classList.contains('hidden'); document.querySelector('.day.today, .day[aria-current]')?.click(); return oculto; }));
  await pg.click(`.day[data-day$="-${pad(hoy.getDate())}"]`); await pg.waitForTimeout(100);
    await pg.click('#editDay');
    await pg.waitForSelector('#plDia h3', { timeout: 3000 }).catch(() => {});
    const pedido = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_month_plan').map(x => x.p.month).pop());
    if (process.env.QA_FOTO) await pg.screenshot({ path: process.env.QA_FOTO + '-cal-editar-dia.png' });
    const diaPlan = ((await pg.textContent('#plDia h3').catch(() => '')) || '');
    revisa('[editar día] abre el Plan del mes en ese mes y con el día escogido', pedido === `${mm}-01` && new RegExp(`\\b${hoy.getDate()}\\b`).test(diaPlan), `${pedido} · ${diaPlan}`);
  }
  await pg.close();
  const f = await abre(false, planMes);
  await f.waitForTimeout(300);
  await f.click(`.day[data-day$="-${pad(hoy.getDate())}"]`); await f.waitForTimeout(100);
  revisa('[editar día] un formador no ve el botón', await f.isHidden('#editDay'));
  await f.close();
  ITEMS.splice(-3);
}

// Cancelar desde el calendario (28/12/2026): "todavía es un pedo darle click
// para cancelar… que se pueda hacer desde ahí, y se cancele en todos lados".
{
  const d = hoy.getDate(), k = `${Y}-${pad(M + 1)}-${pad(d)}`;
  ITEMS.push(
    { source:'session', sourceId:'k1', startsAt: iso(d, 17), title:'Entrenamiento', detail:'T6', status:'scheduled', categoryId:'c6', slotId:'s6', plannedDate:k, exceptionId:null },
    { source:'session', sourceId:'k2', startsAt: iso(d, 18), title:'Entrenamiento', detail:'T10', status:'scheduled', categoryId:'c10', slotId:'s10', plannedDate:k, exceptionId:null },
    { source:'session', sourceId:'k3', startsAt: iso(d, 17), title:'Entrenamiento', detail:'T12', status:'cancelled', categoryId:'c12', slotId:'s12', plannedDate:k, exceptionId:'e12', reason:'Lluvia' },
    { source:'session', sourceId:'k4', startsAt: iso(d, 16), title:'Entrenamiento', detail:'T6', status:'cancelled', categoryId:'c6', slotId:'s6viejo', plannedDate:k, exceptionId:null });
  const pg = await abre(true);
  await pg.waitForTimeout(300);
  await pg.click(`.day[data-day="${k}"]`); await pg.waitForTimeout(150);
  const botones = await pg.$$eval('#agendaRail [data-cancelar]', (b) => b.map((x) => x.dataset.cancelar));
  revisa('[cancelar] cada entreno del día trae su botón Cancelar', botones.join(',') === 'k1,k2', botones.join(','));
  revisa('[cancelar] "Cancelar los 2 entrenos del día"', await pg.isVisible('#cancelDay') && /los 2/.test(await pg.textContent('#cancelDay')));
  const sin = ((await pg.textContent('#agendaRail .source-sin_entreno').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[cancelar] lo cancelado dice el motivo y la categoría; la copia vieja de un horario no cuenta', /Lluvia/.test(sin) && /T12/.test(sin) && !/T6/.test(sin), sin);
  revisa('[cancelar] lo cancelado se puede regresar', await pg.isVisible('#agendaRail [data-regresar="e12"]'));
  if (process.env.QA_FOTO) await pg.screenshot({ path: process.env.QA_FOTO + '-cal-cancelar.png', fullPage: true });
  // 29/12/2026: "que saliera como un pop-up… y que le piques sí, y ya… no que te
  // tengas que ir hasta abajo". Un cuadrito pegado al botón, motivo de un toque.
  await pg.click('#agendaRail [data-cancelar="k1"]');
  await pg.waitForSelector('#icPop.abierto', { timeout: 3000 }).catch(() => {});
  await pg.waitForTimeout(250);
  const caja = await pg.$eval('#agendaRail [data-cancelar="k1"]', (b) => { const r = b.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
  if (process.env.QA_FOTO) await pg.screenshot({ path: process.env.QA_FOTO + '-cal-cancelar-motivo.png' });
  const pop = await pg.evaluate(() => { const e = document.getElementById('icPop'); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, w: r.width, vw: innerWidth, t: e.querySelector('.ic-pop-t')?.textContent || '', elegido: e.querySelector('[data-motivo][aria-pressed="true"]')?.dataset.motivo || '' }; });
  revisa('[cancelar] sale un cuadrito junto al botón, no abajo de la página', !!pop && (Math.abs(pop.top - caja.bottom) < 40 || Math.abs(pop.bottom - caja.top) < 40) && pop.w <= pop.vw - 20, JSON.stringify({ pop, caja }));
  revisa('[cancelar] pregunta nombrando la categoría y la hora', !!pop && /T6/.test(pop.t) && /17:00/.test(pop.t), pop?.t);
  revisa('[cancelar] ya trae un motivo elegido: es tocar "Sí" y listo', !!pop?.elegido, pop?.elegido);
  await pg.click('#icPop [data-motivo="Cancha ocupada"]'); await pg.click('#icPop .ic-pop-si'); await pg.waitForTimeout(300);
  const alta = await pg.evaluate(() => window.__rpc.filter((x) => x.n === 'v2_add_schedule_exception').map((x) => x.p.exception).pop());
  revisa('[cancelar] guarda la misma cancelación del Plan del mes (día, categoría, horario y motivo)', !!alta && alta.date === k && alta.kind === 'cancelacion' && alta.categoryId === 'c6' && alta.slotId === 's6' && alta.reason === 'Cancha ocupada', JSON.stringify(alta));
  await pg.click(`.day[data-day="${k}"]`).catch(() => {}); await pg.waitForTimeout(150);
  await pg.click('#agendaRail [data-cancelar="k2"]'); await pg.waitForSelector('#icPop.abierto', { timeout: 3000 }).catch(() => {});
  await pg.click('#icPop .ic-pop-no'); await pg.waitForTimeout(250);
  const altas = await pg.evaluate(() => window.__rpc.filter((x) => x.n === 'v2_add_schedule_exception').length);
  revisa('[cancelar] "No" cierra el cuadrito sin cancelar nada', altas === 1 && !(await pg.$('#icPop')), String(altas));
  await pg.click('#agendaRail [data-regresar="e12"]');
  await pg.waitForSelector('#icPop.abierto', { timeout: 3000 }).catch(() => {});
  await pg.click('#icPop .ic-pop-si'); await pg.waitForTimeout(300);
  const baja = await pg.evaluate(() => window.__rpc.filter((x) => x.n === 'v2_void_schedule_exception').map((x) => x.p.exception_id).pop());
  revisa('[cancelar] Regresar quita esa cancelación', baja === 'e12', String(baja));
  await pg.close();
  const f = await abre(false);
  await f.waitForTimeout(300);
  await f.click(`.day[data-day="${k}"]`); await f.waitForTimeout(100);
  revisa('[cancelar] un formador no ve Cancelar ni Regresar', (await f.$$('#agendaRail [data-cancelar], #agendaRail [data-regresar], #cancelDay:not(.hidden)')).length === 0);
  await f.close();
  ITEMS.splice(-4);
}

await nav.close(); srv.close();
let mal = 0; for (const r of revisiones) if (!r.ok) { mal++; console.error(` - ${r.n}${r.d ? ' :: ' + r.d : ''}`); }
if (errores.length) { console.error('ERRORES:'); errores.forEach(e => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Calendario humo FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Calendario humo OK · ${revisiones.length} revisiones: estilo iOS, todo desde el +, hoy elegido al abrir, la cara del cumpleañero a la vista y tocar un día para agregar`);
