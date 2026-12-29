/* INICIO · CUMPLEAÑOS PARA TODOS Y BOTÓN DE ACCIONES RÁPIDAS.
 *
 * Pedido (05/10/2026): "que todos sepan al inicio si hay cumpleaños de
 * alguien", incluido el staff, y "un botón de acción flotante para cosas
 * rápidas" que cambie según el rol.
 *
 * Esta prueba levanta Inicio REAL (index.html + app.js + shell.js) con un
 * Supabase falso y revisa, por rol:
 *   · la franja sale bajo el saludo con los de hoy primero y los de la semana
 *     después; el de staff no enseña edad; el jugador enlaza a su ficha sólo
 *     si quien mira puede ver Jugadores;
 *   · a quien no ha dado su cumpleaños se le pregunta, se guarda con
 *     v2_set_my_birthday y "Ahora no" lo calla;
 *   · si nadie cumple y ya dio su fecha, la franja no ocupa lugar;
 *   · el botón flotante trae las acciones de su rol y sólo las que su
 *     permiso abre; se abre, se cierra con Escape y con el fondo;
 *   · nombres con HTML se enseñan como texto;
 *   · Inicio "Hoy" (19/11/2026, carga cognitiva): "Hoy te toca" va primero,
 *     lo urgente arriba y cinco a la vista con "Ver los otros N"; cuatro
 *     accesos por rol sin repetir Cobrar; la agenda marca lo de hoy; los
 *     números del club al final.
 */
import { chromium } from 'playwright-core';
import { casosVienen } from './casos-vienen.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
            '.svg':'image/svg+xml','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(4751, r));

const HOY = '2026-10-05';
const GENTE = [
  { kind:'player', id:'p1', firstName:'Adan', name:'Adan Ibarra', detail:'Sub-12', day:HOY, turns:11, photoThumbPath:'org/players/p1/profile-thumb.webp', photoBucket:'tanneros-private' },
  { kind:'staff', id:'u-zul', firstName:'Zul', name:'Zul', detail:'Operaciones', day:HOY, turns:null },
  { kind:'player', id:'p2', firstName:'Ana', name:'Ana <img src=x onerror="window.__xss=1">', detail:'Femenil', day:'2026-10-08', turns:9 }
];
const nav = (mods) => mods.map(([c, w]) => ({ module_code:c, enabled:true, can_read:true, can_write:w }));
const ROLES = {
  Presidencia: { yo:'u-mich', nav: nav([['jugadores',true],['prospectos',true],['taquilla',true],['cobranza',true],['contabilidad',true],['tienda',true],['estacionamiento',true],['patrocinadores',true],['ideas',true]]),
                 espera:['Registrar jugador','Fichajes','Cobrar','Pagar','Tienda','Gafete de estacionamiento','Cotizar','Nueva idea'] },
  Taquilla:    { yo:'u-ipad', nav: nav([['taquilla',true],['cobranza',true]]),
                 espera:['Cobrar','Pagar','Cotizar'] },
  Formadores:  { yo:'u-profe', nav: nav([['asistencia',true],['convocatoria',false],['jugadores',false]]),
                 espera:['Pasar asistencia','Llegó un niño nuevo','Partido','Evaluar Tanners','Mensaje','Cotizar'] },
  'Dirección deportiva': { yo:'u-dir', nav: nav([['asistencia',true],['convocatoria',true],['jugadores',true],['formacion',true],['formacion_direccion',true],['scouting',true]]), espera:[] },
  Scouting:    { yo:'u-scout', nav: nav([['scouting',true],['calendario',false]]), espera:[] }
};

const revisiones = []; const errores = [];
function revisa(nombre, ok, detalle = '') { revisiones.push({ nombre, ok, detalle }); }
const navegador = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });

async function abre(rol, { gente = GENTE, miFecha = null, ancho = 390, extra = {}, navMas = [], hash = '' } = {}) {
  const cfg = { ...ROLES[rol], nav: [...ROLES[rol].nav, ...nav(navMas)] };
  const pagina = await navegador.newPage({ viewport: { width: ancho, height: 844 } });
  pagina.on('pageerror', e => errores.push(`[${rol}] pageerror: ${e.message}`));
  pagina.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errores.push(`[${rol}] console: ${m.text()}`); });
  await pagina.addInitScript(({ rol, cfg, gente, miFecha, HOY, extra }) => {
    // Como en la vida real: Supabase deja la sesión guardada en el teléfono.
    localStorage.setItem('sb-pacnegivzgxpanphrnwp-auth-token', JSON.stringify({ user: { id: cfg.yo } }));
    window.__llamadas = [];
    const R = {
      v2_my_context: [{ user_id: cfg.yo, display_name: rol === 'Presidencia' ? 'Mich' : 'Zul', organization_id:'o1', organization_name:'Tannery City FC', role: rol, is_owner: rol === 'Presidencia' }],
      v2_my_navigation: cfg.nav,
      v2_birthdays: { today: HOY, myBirthDate: miFecha, people: gente },
      v2_set_my_birthday: { ok: true },
      v2_sponsor_quotes: { quotes: [{ id: 'q1', approvalStatus: 'pending', status: 'draft' }, { id: 'q2', approvalStatus: 'pending', status: 'accepted' }] },
      // Ideas (25/10/2026): una mía vencida y una que otro me asignó.
      v2_ideas: { me: cfg.yo, ideas: [
        { id: 'i-v', title: 'Video del torneo', status: 'todo', ownerId: cfg.yo, createdBy: cfg.yo, dueDate: '2000-01-01' },
        { id: 'i-n', title: 'Lona de Kine VFX', status: 'idea', ownerId: cfg.yo, createdBy: 'otro' },
        { id: 'i-o', title: 'De otra persona', status: 'todo', ownerId: 'otro', createdBy: cfg.yo, dueDate: '2000-01-01' }] }
    };
    Object.assign(R, extra);
    // Un evento de hoy (al mediodía) y otro en tres días, con la fecha real del navegador.
    if (extra.__agenda) { const d = new Date(); d.setHours(12, 0, 0, 0); const l = new Date(d); l.setDate(l.getDate() + 3);
      R.v2_calendar = [{ title: 'Partido amistoso', startsAt: l.toISOString() }, { title: 'Entrenamiento T10', startsAt: d.toISOString(), location: 'Cancha 1' }]; }
    window.__fakeSupabase = {
      auth: {
        getSession: async () => ({ data: { session: { user: { id: cfg.yo } } } }),
        getUser: async () => ({ data: { user: { id: cfg.yo, app_metadata: {} } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe(){} } } })
      },
      rpc: async (name, params) => {
        window.__llamadas.push({ name, params });
        if (name === 'v2_set_my_birthday') { R.v2_birthdays = { ...R.v2_birthdays, myBirthDate: params.birth_date }; }
        if (name === 'v2_save_school') { if (window.__fallaEscuela) return { data: null, error: { message: 'x' } }; R.v2_schools = [...R.v2_schools, { name: params.name, keys: [] }]; return { data: { name: params.name, players: 1 }, error: null }; }
        return { data: R[name] ?? null, error: null };
      },
      channel: () => ({ on(){ return this; }, subscribe(){ return this; } }), removeChannel(){}
    };
  }, { rol, cfg, gente, miFecha, HOY, extra });
  await pagina.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript',
    body:'export function createClient(){ return window.__fakeSupabase; }' }));
  await pagina.route('**/v2/photo-cache.js', r => r.fulfill({ status:200, contentType:'text/javascript',
    body:['export async function getSignedPhotoUrls(_s,b,paths){ window.__firmadas=(window.__firmadas||[]).concat(paths); const m={}; for(const x of paths) m[x]="/icon-512.png"; return m; }','export async function getSignedPhotoUrl(){ return null; }',
          'export async function getRawSignedPhotoUrl(){ return null; }','export async function clearPhotoCache(){}','export function forgetPhoto(){}'].join('\n') }));
  await pagina.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pagina.goto('http://127.0.0.1:4751/?vestidor' + hash, { waitUntil: 'domcontentloaded' });
  // Desde el 08/12/2026 la entrada nunca abre el vestidor sola (ni con ?vestidor):
  // con sesión, hay que tocar "Entrar al vestidor", como lo hace el staff.
  await (await pagina.waitForSelector('#abreStaff[data-con-sesion="1"]', { timeout: 8000 })).click();
  await pagina.waitForSelector('#appView:not(.hidden)', { timeout: 8000 });
  await pagina.waitForFunction(() => window.__llamadas.some(l => l.name === 'v2_birthdays'), null, { timeout: 6000 });
  await pagina.waitForTimeout(250);
  return pagina;
}

/* ---------- Presidencia en el teléfono ---------- */
{
  const p = await abre('Presidencia');
  await p.waitForFunction(() => /Ideas tuyas|Una idea tuya/.test(document.querySelector('#attentionList')?.textContent || ''), null, { timeout: 4000 }).catch(() => {});
  const pend = (await p.textContent('#attentionList').catch(() => '')) || '';
  revisa('[Ideas] avisa la idea vencida y la que me asignaron', /Una idea tuya ya venció/.test(pend) && /Video del torneo/.test(pend) && /Te asignaron una idea/.test(pend) && /Lona de Kine VFX/.test(pend) && !/De otra persona/.test(pend), pend.slice(0, 300));
  revisa('[Patrocinios] Presidencia ve los descuentos por autorizar', /Autoriza un descuento/.test(pend) && !!(await p.$('#attentionList a[href="/patrocinadores/?vista=cotizaciones"]')), pend.slice(0, 300));
  revisa('[Ideas] llevan a mis ideas', await p.$$eval('#attentionList a[href="/ideas/?mias=1"]', xs => xs.length) === 2);
  revisa('[Presidencia] la franja sale', await p.isVisible('#cumpleStrip'));
  const orden = await p.evaluate(() => {
    const w = document.querySelector('.tos-welcome'), s = document.getElementById('cumpleStrip');
    return w && s && (w.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING) && w.nextElementSibling === s;
  });
  revisa('[Presidencia] va justo debajo del saludo', Boolean(orden));
  const titulo = (await p.textContent('#cumpleStrip .tcs-head strong')).trim();
  revisa('[Presidencia] dice cuántos cumplen hoy', titulo === 'Hoy hay 2 cumpleaños', titulo);
  revisa('[Presidencia] el filo dorado de "hoy" se enciende', await p.getAttribute('#cumpleStrip', 'data-hoy') === '1');
  const chips = await p.$$eval('#cumpleStrip .tcs-chip', els => els.map(e => ({ tag:e.tagName, hoy:e.dataset.hoy, txt:e.textContent.replace(/\s+/g,' ').trim(), href:e.getAttribute('href') })));
  revisa('[Presidencia] hoy primero, la semana después', chips.length === 3 && chips[0].hoy === '1' && chips[1].hoy === '1' && chips[2].hoy === '0', JSON.stringify(chips));
  revisa('[Presidencia] el jugador dice cuántos cumple', /Sub-12 · cumple 11/.test(chips[0]?.txt || ''), chips[0]?.txt);
  revisa('[Presidencia] el jugador enlaza a su ficha', chips[0]?.href === '/tanner/?id=p1', chips[0]?.href);
  revisa('[Presidencia] el staff no enseña edad', /Operaciones/.test(chips[1]?.txt || '') && !/cumple/.test(chips[1]?.txt || ''), chips[1]?.txt);
  revisa('[Presidencia] el staff no es enlace', chips[1]?.tag === 'SPAN');
  revisa('[Presidencia] el de la semana dice el día', /Jueves 8/i.test(chips[2]?.txt || ''), chips[2]?.txt);
  const tituloAna = await p.$eval('#cumpleStrip .tcs-chip:nth-child(3) strong', e => e.getAttribute('title')).catch(() => '');
  revisa('[Presidencia] un nombre con HTML se enseña como texto', /<img src=x/.test(tituloAna) && !(await p.$('#cumpleStrip img[src="x"]')) && !(await p.evaluate(() => window.__xss)), tituloAna);
  // Unificación (08/10/2026): una sola sección de cumpleaños, con caras.
  revisa('[unificado] ya no existe el carrusel de abajo', (await p.$$('#birthdayPanel')).length === 0);
  revisa('[unificado] pide los próximos 30 días', await p.evaluate(() => window.__llamadas.find(l => l.name === 'v2_birthdays')?.params?.days === 30));
  await p.waitForSelector('#cumpleStrip .tcs-chip img', { timeout:3000 }).catch(() => {});
  revisa('[unificado] el jugador con foto sale con su cara', (await p.$$('#cumpleStrip .tcs-chip img')).length === 1);
  revisa('[unificado] sólo se firma la miniatura (egress)', JSON.stringify(await p.evaluate(() => window.__firmadas)) === '["org/players/p1/profile-thumb.webp"]');
  revisa('[unificado] la tarjeta dice "Hoy" a quien cumple hoy', /Hoy/.test(chips[0]?.txt || ''), chips[0]?.txt);

  // Le falta su fecha: se le pregunta y se guarda.
  revisa('[Presidencia] se le pregunta su cumpleaños', await p.isVisible('#cumpleAsk'));
  await p.fill('#cumpleMio', '1990-03-14');
  await p.click('#cumpleAsk .tcs-save');
  await p.waitForFunction(() => window.__llamadas.some(l => l.name === 'v2_set_my_birthday'), null, { timeout: 4000 });
  const guardo = await p.evaluate(() => window.__llamadas.find(l => l.name === 'v2_set_my_birthday').params);
  revisa('[Presidencia] guarda su fecha', guardo.birth_date === '1990-03-14' && guardo.organization_id === 'o1', JSON.stringify(guardo));
  await p.waitForSelector('#cumpleAsk', { state: 'detached', timeout: 4000 });
  revisa('[Presidencia] ya no se le vuelve a preguntar', (await p.$$('#cumpleAsk')).length === 0);

  // Botón flotante.
  revisa('[Presidencia] hay botón de acciones rápidas', await p.isVisible('#tosFab'));
  revisa('[Presidencia] el menú arranca cerrado', await p.isHidden('#tosFabMenu'));
  await p.click('#tosFab');
  await p.waitForTimeout(260);
  revisa('[Presidencia] el botón abre el menú', await p.isVisible('#tosFabMenu'));
  revisa('[Presidencia] aria-expanded dice que está abierto', await p.getAttribute('#tosFab', 'aria-expanded') === 'true');
  const acciones = await p.$$eval('#tosFabMenu .tos-fab-item strong', els => els.map(e => e.textContent.trim()));
  revisa('[Presidencia] trae sus 8 acciones en orden (Nueva idea, 24/12/2026)', JSON.stringify(acciones) === JSON.stringify(ROLES.Presidencia.espera), JSON.stringify(acciones));
  const hrefs = await p.$$eval('#tosFabMenu .tos-fab-item', els => els.map(e => e.getAttribute('href')));
  revisa('[Presidencia] cobrar y pagar van a Taquilla con la acción abierta', hrefs.includes('/taquilla/?action=cobrar') && hrefs.includes('/taquilla/?action=pagar'));
  revisa('[Presidencia] gafete abre la hoja de nuevo gafete', hrefs.includes('/estacionamiento/?nuevo=1'));
  revisa('[Presidencia] registrar jugador va al formulario de ingreso', hrefs.includes('/registro/jugadores/'));
  const enPantalla = await p.evaluate(() => { const r = document.getElementById('tosFabMenu').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; });
  revisa('[Presidencia] en el teléfono el menú cabe en la pantalla', enPantalla);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(260);
  revisa('[Presidencia] Escape lo cierra', await p.isHidden('#tosFabMenu'));
  await p.click('#tosFab'); await p.waitForTimeout(260);
  await p.mouse.click(30, 60); await p.waitForTimeout(260);
  revisa('[Presidencia] tocar el fondo lo cierra', await p.isHidden('#tosFabMenu'));
  // Lo de esta pantalla primero (13/10/2026): una pantalla publica sus
  // acciones y salen arriba; las generales siguen debajo.
  await p.evaluate(() => { window.__corrio = 0; window.tosAccionesDePantalla = [{ label:'Nuevo producto', sub:'Foto, nombre y precio', run:() => { window.__corrio++; } }, { label:'Nuevo kit', href:'/catalogo/?nuevo=kit' }]; window.dispatchEvent(new Event('tos:acciones')); });
  await p.click('#tosFab'); await p.waitForTimeout(260);
  const titulos = await p.$$eval('#tosFabMenu .tos-fab-title', e => e.map(x => x.textContent.trim()));
  const todas = await p.$$eval('#tosFabMenu .tos-fab-item strong', e => e.map(x => x.textContent.trim()));
  revisa('[Presidencia] el botón + trae primero lo de esta pantalla y luego las generales',
    JSON.stringify(titulos) === '["En esta pantalla","Generales"]' && todas[0] === 'Nuevo producto' && todas[1] === 'Nuevo kit' && todas.length === 2 + ROLES.Presidencia.espera.length, JSON.stringify([titulos, todas]));
  await p.click('#tosFabMenu .tos-fab-item.aqui');
  await p.waitForTimeout(200);
  revisa('[Presidencia] tocar una acción de la pantalla la corre ahí mismo y cierra el menú', await p.evaluate(() => window.__corrio) === 1 && await p.isHidden('#tosFabMenu'));
  const scroll = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  revisa('[Presidencia] sin scroll horizontal', scroll);
  await p.close();
}

/* ---------- Inicio "Hoy" (19/11/2026) ---------- */
{
  const centro = { items: [
    { code: 'equipment_low', module: 'equipment', priority: 'info', title: 'Utilería baja', count: 2 },
    { code: 'orders_ready', module: 'commerce', priority: 'attention', title: 'Pedidos listos para entregar', count: 4 },
    { code: 'billing_overdue', module: 'billing', priority: 'critical', title: 'Mensualidades vencidas', count: 7 },
    { code: 'players_review', module: 'players', priority: 'info', title: 'Fichas por completar', count: 3 },
    { code: 'prospects_overdue', module: 'prospects', priority: 'attention', title: 'Prospectos sin seguimiento', count: 2 },
    { code: 'orders_payment_pending', module: 'commerce', priority: 'info', title: 'Pedidos con pago pendiente', count: 1 }], summary: {} };
  // Radiografía (29/11/2026): jugadores con cumpleaños lejos de hoy para no mover la franja.
  const lejos = (anios) => { const d = new Date(Date.now() + 170 * 864e5); return `${d.getFullYear() - anios}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d.getDate(), 28)).padStart(2, '0')}`; };
  const jugadores = [
    { id: 'j1', first_name: 'Uno', last_name: 'A', status: 'active', sex: 'M', birth_date: lejos(10), category: 'T10', player_position: 'Portero', school: 'Colegio Sol', docs_missing: 0, image_consent: true, has_guardian_email: true },
    { id: 'j2', first_name: 'Dos', last_name: 'B', status: 'active', sex: 'F', birth_date: lejos(6), category: 'T6', player_position: 'Medio', school: 'sol', docs_missing: 1, image_consent: false, has_guardian_email: true },
    { id: 'j3', first_name: 'Tres', last_name: 'C', status: 'active', sex: 'M', birth_date: lejos(9), category: 'T10', player_position: 'Defensa', school: 'Instituto Luna', docs_missing: 0, image_consent: true, has_guardian_email: false }];
  const rx = { staff: 14, fichajes: { enProceso: 45, nuevos30d: 14, convertidos30d: 8 },
    altasBajas: [{ mes: '2026-06', altas: 0, bajas: 0, sinEmpezar: 0 }, { mes: '2026-07', altas: 0, bajas: 0, sinEmpezar: 60 }, { mes: '2026-08', altas: 0, bajas: 0, sinEmpezar: 0 }, { mes: '2026-09', altas: 0, bajas: 0, sinEmpezar: 0 }, { mes: '2026-10', altas: 9, bajas: 5, sinEmpezar: 0 }, { mes: '2026-11', altas: 3, bajas: 4, sinEmpezar: 0 }],
    asistenciaMeses: [{ mes: '2026-09', presentes: 126, total: 192 }, { mes: '2026-10', presentes: 123, total: 158 }, { mes: '2026-11', presentes: 169, total: 271 }],
    asistenciaSemanas: [{ semana: '2026-11-16', presentes: 0, total: 0 }, { semana: '2026-11-23', presentes: 40, total: 72 }],
    asistenciaCategoria: [{ categoria: 'T10', presentes: 78, total: 127 }],
    // h112: por categoría y periodo.
    asistenciaCategoriaSemanas: [{ semana: '2026-11-23', categoria: 'T10', presentes: 30, total: 50 }, { semana: '2026-11-23', categoria: 'T6', presentes: 10, total: 22 }],
    asistenciaCategoriaMeses: [{ mes: '2026-09', categoria: 'T10', presentes: 60, total: 100 }, { mes: '2026-09', categoria: 'T6', presentes: 20, total: 40 },
      { mes: '2026-10', categoria: 'T10', presentes: 70, total: 100 }, { mes: '2026-11', categoria: 'T10', presentes: 100, total: 150 }, { mes: '2026-11', categoria: 'T6', presentes: 30, total: 60 }] };
  const p = await abre('Presidencia', { extra: { v2_action_center: centro, __agenda: true, v2_players: jugadores, v2_club_radiografia: rx, v2_schools: [{ name: 'Colegio Sol', keys: ['colegiosol', 'sol'] }] }, navMas: [['calendario', true], ['utileria', true], ['metricas', true], ['jugadores', true], ['jugadores_familia', true]] });
  await p.waitForFunction(() => document.querySelectorAll('#attentionList .tos-action-alert').length >= 5, null, { timeout: 5000 }).catch(() => {});
  const orden = await p.evaluate(() => {
    const secciones = [...document.querySelectorAll('.tos-content > section')];
    const pos = sel => { const e = document.querySelector(sel); return e ? secciones.indexOf(e.closest('.tos-content > section')) : -1; };
    return { hoy: pos('#attentionPanel'), accesos: pos('#quickActions'), semana: pos('#miSemana'), agenda: pos('#agendaList'), numeros: pos('#homeKpis') };
  });
  // 14/12/2026: "que sea como un videojuego": Mi semana (la barra y la racha) va arriba, antes de "Hoy te toca".
  revisa('[Hoy] Mi semana arriba; luego "Hoy te toca", el vestidor, la agenda y los números', orden.semana >= 0 && orden.semana < orden.hoy && orden.hoy < orden.accesos && orden.accesos < orden.agenda && orden.agenda < orden.numeros, JSON.stringify(orden));
  revisa('[Hoy] el panel se llama "Hoy te toca"', (await p.$eval('#attentionPanel h2', h => h.firstChild.textContent)).trim() === 'Hoy te toca');
  const filas = await p.$$eval('#attentionList .tos-action-alert', xs => xs.map(x => ({ t: x.querySelector('b')?.textContent || '', c: x.className })));
  revisa('[Hoy] cinco a la vista, no siete', filas.length === 5, String(filas.length));
  // 29/11/2026: la cobranza ya no va en "Hoy te toca". 18/12/2026: vive en Dinero.
  revisa('[Hoy] la cobranza ya no sale aquí y queda la liga a Dinero', !/Mensualidades vencidas/.test(await p.textContent('#attentionList')) && await p.$eval('#attentionList .rx-a-metricas', (a) => a.getAttribute('href')) === '/dinero/#cobrar');
  // 30/11/2026: "se ve culero eso de cobranza está en Métricas y esos botones... estilo Apple".
  const hoyTxt = (await p.textContent('#attentionList')).replace(/\s+/g, ' ');
  // 14/12/2026: "no me gusta mucho esta pantalla". El número va en un globito junto al título; sin barra.
  revisa('[Hoy] cuántos son va en un globito junto al título, sin bloque de resumen', /^\d+$/.test((await p.textContent('#attentionPanel h2 .hoy-cuenta').catch(() => '')).trim()) && !(await p.$('#attentionList .hoy-resumen')), hoyTxt.slice(0, 160));
  revisa('[Hoy] el título se lee completo (hasta dos renglones), sin cortarse', await p.$$eval('#attentionList .hoy-grupo .tos-action-alert b', xs => xs.every(b => b.scrollHeight <= b.clientHeight + 1 && b.offsetHeight < 48)));
  revisa('[Hoy] el número de la derecha sólo cuando es más de uno', await p.$$eval('#attentionList .hoy-der strong', xs => xs.every(x => Number(x.textContent) > 1)));
  revisa('[Hoy] la cobranza es tarjeta (anillo con %, o su icono si aún no hay dato), no una liga suelta', !/Lo de cobranza está en Métricas/.test(hoyTxt) && !!(await p.$('#attentionList .hoy-cobranza .hoy-cob-ic')) && !(await p.$('#attentionList .hoy-cobranza .hoy-anillo')) && !/—/.test(await p.textContent('#attentionList .hoy-cobranza')) && /Ver en Métricas/.test(await p.textContent('#attentionList .hoy-cobranza')));
  revisa('[Hoy] los pendientes van en una sola lista con icono por área', (await p.$$('#attentionList .hoy-grupo > .tos-action-alert')).length === 5 && (await p.$$('#attentionList .hoy-grupo .hoy-ic svg')).length === 5);
  revisa('[Hoy] ya no salen las etiquetas "ATENCIÓN" a la vista', await p.$$eval('#attentionList .tos-alert-tag', (x) => x.filter((e) => e.offsetParent).length) === 0);
  revisa('[Hoy] ningún texto se sale de su fila', await p.$$eval('#attentionList .tos-action-alert, #attentionList .hoy-cobranza', (xs) => xs.every((x) => x.scrollWidth <= x.clientWidth + 1)));
  revisa('[Hoy] lo que pide atención va primero', /attention/.test(filas[0]?.c || ''), JSON.stringify(filas[0]));
  const ultimoAtencion = filas.map(f => /attention/.test(f.c)).lastIndexOf(true), primerInfo = filas.findIndex(f => /\binfo\b/.test(f.c));
  revisa('[Hoy] el seguimiento va después de lo que pide atención', primerInfo === -1 || primerInfo > ultimoAtencion, JSON.stringify(filas.map(f => f.c)));
  const boton = ((await p.textContent('[data-ver-pendientes]').catch(() => '')) || '').trim();
  if (process.env.SHOTS) await p.waitForTimeout(1300), await (await p.$('#attentionPanel')).screenshot({ path: `${process.env.SHOTS}/hoy-cel.png` });
  revisa('[Hoy] "Ver los otros 3"', boton === 'Ver los otros 3', boton);
  revisa('[Hoy] el botón mide lo que un dedo', await p.$eval('[data-ver-pendientes]', b => b.getBoundingClientRect().height >= 44).catch(() => false));
  await p.click('[data-ver-pendientes]');
  revisa('[Hoy] tocarlo enseña los 8', (await p.$$('#attentionList .tos-action-alert')).length === 8 && !(await p.$('[data-ver-pendientes]')));
  // Radiografía del club: "imagínate que viene un club y dice: a ver, yo necesito ver tu acá".
  await p.waitForSelector('#radiografia:not(.hidden) .rx-hero', { timeout: 4000 }).catch(() => {});
  const rxTxt = (await p.textContent('#radiografia').catch(() => '')).replace(/\s+/g, ' ');
  revisa('[Radiografía] sale arriba, antes de "Hoy te toca"', await p.evaluate(() => { const a = document.getElementById('radiografia'), b = document.getElementById('attentionPanel'); return !!a && !a.classList.contains('hidden') && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); }));
  revisa('[Radiografía] Tanners, niños y niñas, porteros y staff', /Tanners activos\s*3/.test(rxTxt) && /2 niños · 67%/.test(rxTxt) && /1 niña · 33%/.test(rxTxt) && /1\s*portero/.test(rxTxt) && /14\s*en el staff/.test(rxTxt), rxTxt.slice(0, 300));
  revisa('[Radiografía] categorías de la más chica a la más grande', JSON.stringify(await p.$$eval('#radiografia .rx-barras:not(.pct) .rx-fila b', (b) => b.map((x) => x.textContent))) === '["T6","T10"]');
  await p.click('#radiografia .rx-fila[data-rx-dice^="T10"]');
  revisa('[Radiografía] tocar una barra dice su número', /T10: 2 Tanners · 2 niños y 0 niñas/.test(await p.textContent('#radiografia .rx-card:nth-child(2) .rx-dice')));
  revisa('[Radiografía] la semana sin lista no se pinta como 0%', await p.$eval('#radiografia .rx-col.vacia', (b) => /no se pasó lista/.test(b.dataset.rxDice)).catch(() => false));
  revisa('[Radiografía] altas y bajas, fichajes, expedientes y escuelas', /Este mes · Nov 26\s*\+3 altas\s*−4 bajas\s*−1 neto/.test(rxTxt) && /Mes pasado \(Oct 26\): \+9 altas · −5 bajas/.test(rxTxt) && /45\s*en proceso/.test(rxTxt) && /67%\s*documentos completos/.test(rxTxt) && /Colegio Sol2/.test(rxTxt), rxTxt.slice(300, 900));
  revisa('[Radiografía] sin dinero', !/\$\s?\d/.test(rxTxt));
  // 30/11/2026 (h107): "sobre todo altas, ¿por qué se ve tanto?" y "por mes, trimestre o anual".
  revisa('[Radiografía] los registros que nunca empezaron se dicen aparte', /Sólo cuenta a quien de verdad empezó/.test(rxTxt) && /60 registros que nunca empezaron/.test(await p.$eval('[data-rx-tarjeta="altas"] .rx-ab-mes:first-of-type', (b) => b.dataset.rxDice)), rxTxt.slice(500, 1100));
  const etiquetasAB = () => p.$$eval('[data-rx-tarjeta="altas"] .rx-ab-mes small', (x) => x.map((e) => e.textContent).join(','));
  revisa('[Radiografía] altas por mes: desde el primer mes con datos', await etiquetasAB() === 'J,A,S,O,N', await etiquetasAB());
  await p.click('[data-rx-periodo="altas:trimestre"]');
  revisa('[Radiografía] altas por trimestre', await etiquetasAB() === 'T3,T4' && /Este trimestre · T4 2026\s*\+12 altas\s*−9 bajas\s*\+3 neto/.test((await p.textContent('[data-rx-tarjeta="altas"]')).replace(/\s+/g, ' ')) && /Trimestre pasado \(T3 2026\): 0 altas · 0 bajas/.test(await p.textContent('[data-rx-tarjeta="altas"]')) && await p.$eval('[data-rx-periodo="altas:trimestre"]', (b) => b.getAttribute('aria-pressed')) === 'true', await etiquetasAB());
  await p.click('[data-rx-tarjeta="altas"] .rx-ab-mes:last-of-type');
  revisa('[Radiografía] tocar un trimestre dice su número y el selector sigue marcado', /T4 2026: 12 altas y 9 bajas/.test(await p.textContent('[data-rx-tarjeta="altas"] .rx-dice')) && await p.$eval('[data-rx-periodo="altas:trimestre"]', (b) => b.getAttribute('aria-pressed')) === 'true');
  await p.click('[data-rx-periodo="altas:anio"]');
  revisa('[Radiografía] altas por año: el año en curso y sin "año pasado" si no hay', await etiquetasAB() === '2026' && /Este año · 2026/.test(await p.textContent('[data-rx-tarjeta="altas"]')) && !(await p.$('[data-rx-tarjeta="altas"] .rx-ab-antes')));
  // "Le cambio de mes, trimestre y año y me sale lo mismo": cada vista da otro número.
  const totalDe = async (u) => { await p.click(`[data-rx-periodo="altas:${u}"]`); return (await p.textContent('[data-rx-tarjeta="altas"] .rx-ab-resumen')).replace(/\s+/g, ' ').trim(); };
  const tm = await totalDe('mes'), tt = await totalDe('trimestre');
  revisa('[Radiografía] mes y trimestre no dan lo mismo', tm !== tt, tm + ' | ' + tt);
  const colsAs = () => p.$$eval('[data-rx-tarjeta="asistencia"] .rx-col small', (x) => x.map((e) => e.textContent).join(','));
  revisa('[Radiografía] asistencia: por semana de entrada', (await colsAs()).split(',').length === 2);
  // 09/12/2026: "la asistencia no se cambia ni por trimestre ni nada". El círculo y
  // las categorías siguen el periodo elegido, no siempre "últimos 30 días".
  const vistaAs = async () => ({ anillo: (await p.textContent('[data-rx-tarjeta="asistencia"] .rx-anillo-box')).replace(/\s+/g, ' ').trim(),
    cats: await p.$$eval('[data-rx-tarjeta="asistencia"] .rx-barras .rx-fila', (xs) => xs.map((x) => x.textContent.replace(/\s+/g, ''))).then((x) => x.join(',')) });
  const vSem = await vistaAs();
  revisa('[Asistencia] Semana: el círculo es de esta semana y las categorías también', /56% ?esta semana/.test(vSem.anillo) && vSem.cats === 'T1060%,T645%', JSON.stringify(vSem));
  await p.click('[data-rx-periodo="asistencia:mes"]');
  revisa('[Radiografía] asistencia por mes', await colsAs() === 'S,O,N', await colsAs());
  const vMes = await vistaAs();
  revisa('[Asistencia] Mes: 62% este mes, categorías de noviembre', /62% ?este mes/.test(vMes.anillo) && vMes.cats === 'T1067%,T650%', JSON.stringify(vMes));
  revisa('[Asistencia] Mes: lo compara con el mes anterior', /−16 puntos vs oct 26 \(78%\)/.test(await p.textContent('[data-rx-tarjeta="asistencia"] .rx-ab-antes')), await p.textContent('[data-rx-tarjeta="asistencia"] .rx-ab-antes'));
  await p.click('[data-rx-periodo="asistencia:trimestre"]');
  const vTri = await vistaAs();
  revisa('[Asistencia] Trimestre: otro número y otras categorías', /68% ?este trimestre/.test(vTri.anillo) && vTri.cats === 'T1068%,T650%' && vTri.anillo !== vMes.anillo, JSON.stringify(vTri));
  revisa('[Asistencia] Trimestre: compara con "T3 2026" en mayúscula', /\+2 puntos vs T3 2026 \(66%\)/.test(await p.textContent('[data-rx-tarjeta="asistencia"] .rx-ab-antes')), await p.textContent('[data-rx-tarjeta="asistencia"] .rx-ab-antes'));
  await p.click('[data-rx-periodo="asistencia:mes"]');
  await p.click('[data-rx-tarjeta="asistencia"] .rx-col:last-of-type');
  revisa('[Radiografía] tocar un mes de asistencia dice su %', /Nov 26: 62% · 169 de 271/.test(await p.textContent('[data-rx-tarjeta="asistencia"] .rx-dice')));
  revisa('[Radiografía] el selector cabe en su tarjeta', await p.$$eval('#radiografia .rx-seg', (xs) => xs.every((x) => x.getBoundingClientRect().right <= x.closest('.rx-card').getBoundingClientRect().right + 0.5)));
  const esc = await p.$('[data-rx-tarjeta="escuelas"]'), escTxt = async () => (await esc.textContent()).replace(/\s+/g, ' ');
  revisa('[Escuelas] "Sol" y "Colegio Sol" son una, con su barra', /2 ?escuelas ?3 Tanners/.test(await escTxt()) && (await esc.$$('.rx-esc-fila')).length === 1 && /Ver 1 escuela más/.test(await escTxt()), await escTxt());
  await p.click('.rx-esc-fila'); revisa('[Escuelas] tocarla dice su número', /Colegio Sol: 2 Tanners · 67% de los que tienen escuela/.test(await escTxt()));
  await p.click('.rx-esc-mas:has(.rx-esc-nueva) summary'); await p.fill('.rx-esc-nueva input', 'Instituto Luna Nueva');
  await p.evaluate(() => { window.__fallaEscuela = true; }); await p.click('.rx-esc-nueva button'); await p.waitForFunction(() => /No se guardó/.test(document.querySelector('.rx-esc-nueva [role=alert]')?.textContent || ''), null, { timeout: 3000 }).catch(() => {});
  revisa('[Escuelas] si falla lo dice y no pierde lo escrito', await p.inputValue('.rx-esc-nueva input') === 'Instituto Luna Nueva' && await p.isEnabled('.rx-esc-nueva button'));
  await p.evaluate(() => { window.__fallaEscuela = false; }); await p.click('.rx-esc-nueva button'); await p.waitForFunction(() => !document.querySelector('.rx-esc-nueva'), null, { timeout: 3000 }).catch(() => {});
  const mando = await p.evaluate(() => window.__llamadas.filter(l => l.name === 'v2_save_school').at(-1)?.params);
  revisa('[Escuelas] corregirla la cambia en todos y sale de la revisión', JSON.stringify(mando?.written) === '["Instituto Luna"]' && mando.name === 'Instituto Luna Nueva' && /Instituto Luna Nueva/.test(await p.textContent('[data-rx-tarjeta="escuelas"]')) && !(await p.$('.rx-esc-nueva')), JSON.stringify(mando));
  if (process.env.SHOTS) await p.waitForTimeout(1300), await (await p.$('#radiografia')).screenshot({ path: `${process.env.SHOTS}/radiografia-cel.png` });
  revisa('[Radiografía] los números de abajo no se repiten', await p.$eval('#homeKpis', (e) => e.classList.contains('hidden')));
  // 14/12/2026, Presidencia: "eso del cobro rápido, acceso rápido... para mi inicio de presidencia, pues no va".
  revisa('[Hoy] Presidencia: sin accesos rápidos ni caja rápida', await p.isHidden('#accesosGrid') && await p.isHidden('#quickActions') && await p.isHidden('#cashActions'));
  await p.waitForSelector('#agendaList .tos-list-row', { timeout: 4000 }).catch(() => {});
  const agenda = await p.$$eval('#agendaList .tos-list-row', xs => xs.map(x => ({ t: x.textContent, hoy: x.classList.contains('hoy') })));
  revisa('[Hoy] la agenda pone primero lo de hoy y lo dice', !!agenda[0]?.hoy && /Entrenamiento T10/.test(agenda[0].t) && /Hoy, /.test(agenda[0].t) && !!agenda[1] && !agenda[1].hoy, JSON.stringify(agenda));
  const tituloAgenda = await p.evaluate(() => document.getElementById('agendaList')?.closest('article')?.querySelector('h2')?.textContent.trim());
  revisa('[Hoy] la agenda se llama "Hoy y esta semana"', tituloAgenda === 'Hoy y esta semana', tituloAgenda);
  revisa('[Hoy] sin scroll horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await p.close();
}
{
  const p = await abre('Formadores', { gente: [], miFecha: '1988-06-02' });
  await p.waitForSelector('#quickActions a', { timeout: 4000 }).catch(() => {});
  const accesos = await p.$$eval('#quickActions a .vt-nombre', xs => xs.map(x => x.textContent.trim()));
  // Su permiso abre asistencia, convocatoria y jugadores (sin Formación): no salen tarjetas que no puede abrir.
  revisa('[Vestidor] Formador: Pasar lista primero y sólo lo que su permiso abre', JSON.stringify(accesos) === '["Pasar lista","Partidos","Jugadores"]', JSON.stringify(accesos));
  revisa('[Vestidor] el título es "Tu vestidor" y cada tarjeta dice para qué sirve', (await p.$eval('#quickActions', e => e.closest('article').querySelector('h2').textContent.trim())) === 'Tu vestidor' && await p.$$eval('#quickActions a', xs => xs.every(x => x.querySelector('.vt-ic svg') && x.querySelector('small')?.textContent.trim())));
  revisa('[Vestidor] Partidos lleva a registrar resultados', await p.$eval('#quickActions a[href="/partidos/"] small', x => /resultados/i.test(x.textContent)));
  revisa('[Vestidor] dos tarjetas por renglón en el cel', await p.$eval('#quickActions', e => getComputedStyle(e).gridTemplateColumns.split(' ').length === 2));
  await p.close();
}
{
  // 14/12/2026: rol nuevo "Dirección deportiva" y el vestidor de Scouting.
  const d = await abre('Dirección deportiva', { gente: [], miFecha: '1988-06-02' });
  await d.waitForSelector('#quickActions a', { timeout: 4000 }).catch(() => {});
  const dir = await d.$$eval('#quickActions a', xs => xs.map(x => [x.querySelector('.vt-nombre').textContent.trim(), x.getAttribute('href')]));
  revisa('[Vestidor] Dirección deportiva: planear, banco de tareas, asistencia y partidos', JSON.stringify(dir.map(x => x[0])) === '["Planear la semana","Banco de tareas","Asistencia","Partidos"]', JSON.stringify(dir));
  revisa('[Vestidor] el banco de tareas abre la pestaña de jugadas de Formación', dir.some(x => x[1] === '/formacion/?tab=banco'));
  revisa('[Vestidor] Dirección deportiva no ve caja rápida', await d.isHidden('#cashPanel'));
  await d.close();
  const sc = await abre('Scouting', { gente: [], miFecha: '1988-06-02' });
  await sc.waitForSelector('#quickActions a', { timeout: 4000 }).catch(() => {});
  const sco = await sc.$$eval('#quickActions a .vt-nombre', xs => xs.map(x => x.textContent.trim()));
  revisa('[Vestidor] Scouting: Abrir visoría primero; sin Fichajes si su permiso no lo abre', JSON.stringify(sco) === '["Abrir visoría","Scouting","Calendario"]', JSON.stringify(sco));
  await sc.waitForFunction(() => /Próximos llamados/.test(document.getElementById('agendaList')?.closest('article')?.querySelector('h2')?.textContent || ''), null, { timeout: 4000 }).catch(() => {});
  revisa('[Scouting] la agenda se llama "Próximos llamados"', (await sc.evaluate(() => document.getElementById('agendaList')?.closest('article')?.querySelector('h2')?.textContent.trim())) === 'Próximos llamados');
  await sc.close();
}
{
  // 30/11/2026, "ya le estoy pasando a todos los profes... que no vean nada de
  // los módulos que no queramos, ni dinero": el profe ve "Tus Tanners".
  const lejos = (anios) => { const d = new Date(Date.now() + 170 * 864e5); return `${d.getFullYear() - anios}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d.getDate(), 28)).padStart(2, '0')}`; };
  const mios = [
    { id: 'm1', first_name: 'Uno', last_name: 'A', status: 'active', sex: 'M', birth_date: lejos(10), category: 'T10', school: 'Colegio Sol', docs_missing: 0, image_consent: true, has_guardian_email: true },
    { id: 'm2', first_name: 'Dos', last_name: 'B', status: 'active', sex: 'F', birth_date: lejos(9), category: 'T10', school: 'Colegio Sol', docs_missing: 0, image_consent: true, has_guardian_email: true }];
  const rx = { staff: 14, fichajes: { enProceso: 45, nuevos30d: 14, convertidos30d: 8 },
    altasBajas: [{ mes: '2026-11', altas: 3, bajas: 4, sinEmpezar: 0 }],
    asistenciaCategoria: [{ categoria: 'T10', presentes: 30, total: 40 }, { categoria: 'T6', presentes: 10, total: 20 }] };
  const p = await abre('Formadores', { gente: [], miFecha: '1988-06-02', extra: { v2_players: mios, v2_club_radiografia: rx, v2_executive_insights: { players: { active: 72 }, attendance: { rate30d: 62 } } } });
  await p.waitForSelector('#radiografia:not(.hidden) .rx-hero', { timeout: 4000 }).catch(() => {});
  const t = (await p.textContent('#radiografia').catch(() => '')).replace(/\s+/g, ' ');
  revisa('[Profe] ve las escuelas pero no las corrige', /De qué escuelas vienen/.test(t) && !(await p.$('.rx-esc-nueva')));
  revisa('[Profe] la radiografía es de sus Tanners, no "del club"', /Radiografía de tus Tanners/.test(t) && /Tus Tanners\s*2/.test(t), t.slice(0, 200));
  revisa('[Profe] sin altas y bajas, staff, asistencia del club ni Fichajes', !/Altas y bajas/.test(t) && !/en el staff/.test(t) && !/Fichajes/.test(t) && !/asistencia 30 días/.test(t) && !(await p.$('#radiografia a[href="/prospectos/"]')), t);
  revisa('[Profe] sólo la asistencia de su categoría', /Asistencia de tu categoría/.test(t) && /T10/.test(t) && !/T6/.test(t), t);
  // Sólo lo que se ve: el texto escondido (paneles de otros roles) no cuenta.
  const todo = (await p.evaluate(() => document.getElementById('appView').innerText)).replace(/\s+/g, ' ');
  revisa('[Profe] nada de dinero en su Inicio', !/\$\s?\d/.test(todo) && !/Cobranza|Lo de cobranza|Caja rápida/.test(todo) && !(await p.$('#attentionList .hoy-cobranza')), todo.match(/.{40}(\$\s?\d|Cobranza|Caja rápida).{40}/)?.[0] || '');
  // La puerta pública de la tienda (para familias, antes de entrar) no cuenta: sólo lo visible ya dentro.
  const menu = await p.$$eval('a[href]', (xs) => xs.filter((a) => a.offsetParent || a.getClientRects().length).map((a) => a.getAttribute('href')));
  revisa('[Profe] el menú no lleva a módulos de dinero', !menu.some((h) => /^\/(taquilla|metricas|contabilidad|finanzas|tienda|patrocinadores|pedidos|cobranza)\//.test(h)), JSON.stringify(menu.filter((h) => /taquilla|metricas|contabilidad|finanzas|tienda|patrocinadores|pedidos/.test(h))));
  await p.close();
}

/* ---------- Taquilla: ve cumpleaños, botón sólo con lo suyo ---------- */
{
  const p = await abre('Taquilla', { miFecha: '1995-01-01' });
  revisa('[Taquilla] también ve la franja de cumpleaños', await p.isVisible('#cumpleStrip'));
  const chips = await p.$$eval('#cumpleStrip .tcs-chip', els => els.map(e => e.tagName));
  revisa('[Taquilla] sin permiso de Jugadores, nadie es enlace', chips.length === 3 && chips.every(t => t === 'SPAN'), JSON.stringify(chips));
  revisa('[Taquilla] con su fecha dada no se le pregunta', (await p.$$('#cumpleAsk')).length === 0);
  await p.click('#tosFab'); await p.waitForTimeout(260);
  const acciones = await p.$$eval('#tosFabMenu .tos-fab-item strong', els => els.map(e => e.textContent.trim()));
  revisa('[Taquilla] sin permiso de Tienda ni Estacionamiento, sólo cobrar y pagar', JSON.stringify(acciones) === JSON.stringify(ROLES.Taquilla.espera), JSON.stringify(acciones));
  await p.close();
}

/* ---------- Profe: nadie cumple, ya dio su fecha ---------- */
{
  const p = await abre('Formadores', { gente: [], miFecha: '1988-06-02', ancho: 1180 });
  revisa('[Formadores] si nadie cumple, la franja no ocupa lugar', await p.isHidden('#cumpleStrip'));
  await p.click('#tosFab'); await p.waitForTimeout(260);
  const acciones = await p.$$eval('#tosFabMenu .tos-fab-item strong', els => els.map(e => e.textContent.trim()));
  revisa('[Formadores] asistencia, convocatoria y mensaje', JSON.stringify(acciones) === JSON.stringify(ROLES.Formadores.espera), JSON.stringify(acciones));
  const pos = await p.evaluate(() => { const m = document.getElementById('tosFabMenu').getBoundingClientRect(), b = document.getElementById('tosFab').getBoundingClientRect(); return { flota: m.width < 400, encima: m.bottom <= b.top + 1 }; });
  revisa('[Formadores] en iPad/compu el menú flota sobre el botón', pos.flota && pos.encima, JSON.stringify(pos));
  await p.screenshot({ path: path.join(RAIZ, 'docs/evidencias/inicio-boton-rapido.png') });
  await p.close();
}

/* ---------- "Ahora no" calla la pregunta ---------- */
{
  const p = await abre('Taquilla', { gente: [] });
  revisa('[Ahora no] sin cumpleaños pero sin fecha, sólo sale la pregunta', await p.isVisible('#cumpleAsk') && (await p.$$('#cumpleStrip .tcs-chip')).length === 0);
  await p.click('#cumpleLuego'); await p.waitForTimeout(100);
  revisa('[Ahora no] la franja se va', await p.isHidden('#cumpleStrip'));
  await p.reload({ waitUntil: 'domcontentloaded' });
  await (await p.waitForSelector('#abreStaff[data-con-sesion="1"]', { timeout: 8000 })).click(); // al recargar vuelven las puertas
  await p.waitForSelector('#appView:not(.hidden)', { timeout: 8000 });
  await p.waitForFunction(() => window.__llamadas.some(l => l.name === 'v2_birthdays'), null, { timeout: 6000 });
  await p.waitForTimeout(250);
  revisa('[Ahora no] al recargar ya no pregunta', await p.isHidden('#cumpleStrip'));
  await p.close();
}

// Hoy entrenas (h120): el profe abre la app y ve qué entrena hoy.
{
  const hoyIso = new Date().toISOString();
  const p = await abre('Formadores', { gente: [], miFecha: '1988-06-02', navMas: [['formacion', true]], extra: {
    v2_my_today: { sessions: [{ sessionId: 's1', category: 'T6', startsAt: hoyIso, week: { primary: 'uno_v_uno', behavior: 'Que se atrevan a encarar' }, plan: { status: 'ready', challenge: 'uno_v_uno', items: [{ block: 'tarea', taskId: 't1' }] } }] },
    v2_formation_catalog: { concepts: [{ kind: 'reto', code: 'uno_v_uno', name: '1V1' }], tasks: [{ id: 't1', name: 'Dos Salidas' }] } } });
  await p.waitForSelector('#hoyEntrenas .he-card', { timeout: 5000 }).catch(() => {});
  const t = ((await p.textContent('#hoyEntrenas').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[hoy entrenas] el Inicio del profe dice Reto, lo que buscamos y su jugada', /HOY ENTRENAS · T6/.test(t) && /Reto: 1V1/.test(t) && /Tu jugada: Dos Salidas/.test(t) && /Ver mi sesión/.test(t), t);
  revisa('[hoy entrenas] "Pasar lista" en la tarjeta abre la lista de esa sesión', (await p.getAttribute('#hoyEntrenas .he-lista', 'href').catch(() => '')) === '/asistencia/?sesion=s1' && /Pasar lista/.test(t));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-inicio-hoy.png' });
  await p.close();
  const q = await abre('Formadores', { gente: [], miFecha: '1988-06-02' });
  await q.waitForTimeout(400);
  revisa('[hoy entrenas] sin Formación, el Inicio no la pinta ni la pide', !(await q.$('#hoyEntrenas')) && !(await q.evaluate(() => window.__llamadas.some(x => x.name === 'v2_my_today'))));
  await q.close();
}
// Pendientes de tus profes (h124, 14/12/2026): Presidencia y quien dirige Formación.
{
  const deportivo = { today: '2026-12-14', semana: { weekStart: '2026-12-21', faltan: 'T6, T10' },
    hoy: [{ category: 'T6', startsAt: '2026-12-14T23:00:00Z', estado: 'lista' }, { category: 'T10', startsAt: '2026-12-15T00:30:00Z', estado: 'pendiente' }, { category: 'T12', startsAt: '2026-12-15T01:00:00Z', estado: 'por_empezar' }],
    profes: [
    { userId: 'u-braulio', name: 'Braulio Martínez', phone: '477 123 4567', categories: ['T10'], listas: 2, listaDias: [{ date: '2026-12-09', category: 'T10' }, { date: '2026-12-10', category: 'T10' }], funciono: 1, valoraciones: 28, tanners: 28, recordado: {} },
    { userId: 'u-mafer', name: 'Mafer <b>Terrones</b>', phone: null, categories: ['Baby Tanner'], listas: 0, listaDias: [], funciono: 0, valoraciones: 3, tanners: 20, recordado: {} },
    { userId: 'u-christian', name: 'Christian Villalobos', phone: '4771112233', categories: ['T6'], listas: 0, listaDias: [], funciono: 0, valoraciones: 0, tanners: 14, racha: 3, recordado: {} }] };
  const p = await abre('Presidencia', { gente: [], extra: { v2_sports_pending: deportivo, v2_remind_coach: { sent: true } } });
  p.on('popup', w => w.close().catch(() => {}));
  await p.waitForFunction(() => /Tus profes/.test(document.querySelector('#attentionList')?.textContent || ''), null, { timeout: 4000 }).catch(() => {});
  const pend = ((await p.textContent('#attentionList').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[profes] Presidencia ve arriba la tarjeta "Tus profes" con lo que falta', /Tus profes\s*2 de 3 con pendientes/.test(pend) && /Semana Tanner sin publicar: T6, T10/.test(pend) && /2 listas sin pasar/.test(pend) && /1 sin «¿les funcionó\?»/.test(pend) && /31 valoraciones/.test(pend) && /Ver y recordarles/.test(pend), pend.slice(0, 400));
  const caras = await p.$$eval('#attentionList .pp-cara', xs => xs.map(x => `${x.textContent.trim().replace(/\s+/g, ' ')}:${x.className.split(' ').pop()}`).join(','));
  revisa('[profes] las caras de los profes con su semáforo y su globito (el color nunca va solo)', caras === 'BM3Braulio:rojo,M<VMafer:amarillo,CVChristian3 sem:verde', caras);
  revisa('[profes] quien va al día lleva palomita y su racha', !!(await p.$('.pp-cara.verde .pp-globo.ok svg')) && /3 sem/.test(await p.textContent('.pp-cara.verde .pp-racha')));
  const hoyTxt2 = ((await p.textContent('#attentionList .pp-hoy').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[profes] la franja de hoy dice qué categorías entrenan y si ya tienen lista', /Hoy/.test(hoyTxt2) && /T6 5:00\s?p\.?\s?m\.? · lista/i.test(hoyTxt2) && /T10 6:30\s?p\.?\s?m\.? · sin lista/i.test(hoyTxt2) && /T12 7:00\s?p\.?\s?m\.?$/i.test(hoyTxt2.trim()), hoyTxt2);
  revisa('[profes] al cierre del trimestre las valoraciones cuentan y dicen la fecha', /31 valoraciones · cierre 31 dic/.test(pend), pend.slice(0, 400));
  revisa('[profes] la tarjeta va antes de la lista', await p.evaluate(() => { const h = document.querySelector('#attentionList .pp-hero'); return !!h && h === document.querySelector('#attentionList').firstElementChild; }));
  revisa('[profes] el globito cuenta la tarjeta y la lista', (await p.textContent('#attentionPanel .hoy-cuenta')).trim() === String(await p.$$eval('#attentionList .hoy-grupo .tos-action-alert', x => x.length) + 1));
  if (process.env.QA_FOTO) await (await p.$('#attentionList')).screenshot({ path: process.env.QA_FOTO + '-fila-profes.png' });
  await p.click('#attentionList .pp-hero-btn');
  await p.waitForSelector('.pp-hoja.abierta', { timeout: 3000 }).catch(() => {});
  const hoja = ((await p.textContent('.pp-hoja').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[profes] la hoja abre con el semáforo por profe', /Tus profes/.test(hoja) && /Braulio Martínez/.test(hoja) && /2 sin pasar · mié 9, jue 10/.test(hoja) && /1 sin contestar/.test(hoja) && /28 de 28 pendientes/.test(hoja), hoja.slice(0, 500));
  if (process.env.QA_FOTO) { await p.waitForTimeout(350); await p.screenshot({ path: process.env.QA_FOTO + '-hoja-profes.png' }); }
  revisa('[profes] arriba avisa la Semana Tanner sin publicar y lleva a Formación', /Falta publicar la Semana Tanner/.test(hoja) && !!(await p.$('.pp-semana[href="/formacion/"]')));
  revisa('[profes] el nombre del profe no se interpreta como HTML', !(await p.$('.pp-profe b b')) && /Mafer <b>Terrones<\/b>/.test(hoja));
  revisa('[profes] quien va al día sale al final y sin botón', /Todo al día/.test(hoja) && await p.$$eval('.pp-profe', xs => xs.at(-1)?.classList.contains('al-dia')));
  const wa = await p.getAttribute('.pp-profe[data-i="0"] [data-recordar]', 'href');
  const txt = decodeURIComponent(String(wa || '').split('text=')[1] || '');
  revisa('[profes] Recordarle abre WhatsApp con lada y el mensaje ya escrito', /^https:\/\/wa\.me\/524771234567\?text=/.test(wa || '') && /Hola Braulio, te falta pasar las listas de mié 9, jue 10, contestar "¿les funcionó\?" al pasar lista y las valoraciones \(28 Tanners pendientes\)/.test(txt) && /\/asistencia\//.test(txt), (wa || '').slice(0, 300));
  await p.click('.pp-profe[data-i="0"] [data-recordar]');
  await p.waitForFunction(() => window.__llamadas.filter(l => l.name === 'v2_remind_coach').length >= 3, null, { timeout: 3000 }).catch(() => {});
  const avisos = await p.evaluate(() => window.__llamadas.filter(l => l.name === 'v2_remind_coach').map(l => `${l.params.coach_id}:${l.params.kind}`).sort().join(','));
  revisa('[profes] y le manda a su campana un aviso por cada cosa que le falta', avisos === 'u-braulio:funciono,u-braulio:lista,u-braulio:valoraciones', avisos);
  await p.waitForFunction(() => /le llegó a su campana/.test(document.querySelector('[data-nota="0"]')?.textContent || ''), null, { timeout: 3000 }).catch(() => {});
  revisa('[profes] confirma que le llegó y cambia el botón', /Listo: le llegó a su campana y se abrió WhatsApp/.test(await p.textContent('[data-nota="0"]')) && /Escribirle otra vez/.test(await p.textContent('.pp-profe[data-i="0"] [data-recordar]')));
  const sinTel = await p.$('.pp-profe[data-i="1"] button[data-recordar]');
  revisa('[profes] sin teléfono, Recordarle sólo avisa en la campana', !!sinTel);
  if (sinTel) { await sinTel.click(); await p.waitForFunction(() => window.__llamadas.some(l => l.name === 'v2_remind_coach' && l.params.coach_id === 'u-mafer'), null, { timeout: 3000 }).catch(() => {}); }
  revisa('[profes] ... y avisa sólo lo que le falta (valoraciones)', await p.evaluate(() => window.__llamadas.filter(l => l.params?.coach_id === 'u-mafer').map(l => l.params.kind).join(',')) === 'valoraciones');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-pendientes-profes.png' });
  await p.click('.pp-x');
  revisa('[profes] la hoja se cierra con la ×', !(await p.$('.pp-hoja')));
  await p.click('#attentionList .pp-cara.amarillo');
  await p.waitForSelector('.pp-profe.foco', { timeout: 3000 }).catch(() => {});
  revisa('[profes] tocar una cara abre la hoja en ese profe', /Mafer/.test(await p.textContent('.pp-profe.foco').catch(() => '')));
  await p.click('.pp-x');
  await p.close();
  // Un profe no lo ve ni lo pide; quien dirige Formación sí.
  const q = await abre('Formadores', { gente: [], miFecha: '1988-06-02', extra: { v2_sports_pending: deportivo } });
  await q.waitForTimeout(400);
  revisa('[profes] un Formador no lo ve ni lo pide', !(await q.evaluate(() => window.__llamadas.some(x => x.name === 'v2_sports_pending'))) && !(await q.$('.pp-hero')));
  await q.close();
  const b = await abre('Formadores', { gente: [], miFecha: '1988-06-02', navMas: [['formacion', true], ['formacion_direccion', true]], extra: { v2_sports_pending: deportivo } });
  await b.waitForFunction(() => /Tus profes/.test(document.querySelector('#attentionList')?.textContent || ''), null, { timeout: 4000 }).catch(() => {});
  revisa('[profes] quien dirige Formación (Brandon) sí lo ve', /2 de 3 con pendientes/.test(await b.textContent('#attentionList').catch(() => '')));
  await b.click('#attentionList .pp-hero-btn');
  await b.waitForSelector('[data-recordar-todos]', { timeout: 3000 }).catch(() => {});
  revisa('[profes] "Recordar a todos" cuando son dos o más', /Recordar a todos \(2\)/.test(await b.textContent('[data-recordar-todos]').catch(() => '')));
  await b.click('[data-recordar-todos]').catch(() => {});
  await b.waitForFunction(() => /les llegó/.test(document.querySelector('[data-recordar-todos]')?.textContent || ''), null, { timeout: 3000 }).catch(() => {});
  const lote = await b.evaluate(() => window.__llamadas.filter(l => l.name === 'v2_remind_coach').map(l => `${l.params.coach_id}:${l.params.kind}`).sort().join(','));
  revisa('[profes] ... y avisa a la campana de cada uno sólo lo que le falta', lote === 'u-braulio:funciono,u-braulio:lista,u-braulio:valoraciones,u-mafer:valoraciones' && /les llegó a su campana a 2/.test(await b.textContent('[data-recordar-todos]')), lote);
  await b.close();
  // A mitad del trimestre las valoraciones no pintan la cara (alert fatigue).
  const m = await abre('Presidencia', { gente: [], extra: { v2_sports_pending: { ...deportivo, today: '2026-11-02', semana: null } } });
  await m.waitForSelector('.pp-hero', { timeout: 4000 }).catch(() => {});
  const carasM = await m.$$eval('#attentionList .pp-cara', xs => xs.map(x => x.className.split(' ').pop()).join(','));
  revisa('[profes] a mitad del trimestre las valoraciones no pintan la cara', carasM === 'rojo,verde,verde' && /1 de 3 con pendientes/.test(await m.textContent('.pp-hero')) && !/valoraciones/.test(await m.textContent('.pp-chips')), carasM);
  await m.click('#attentionList .pp-hero-btn');
  await m.waitForSelector('.pp-hoja', { timeout: 3000 }).catch(() => {});
  revisa('[profes] ... pero en la hoja se siguen viendo, en gris y con la fecha de cierre', /3 de 20 pendientes · cierre 31 dic/.test(await m.textContent('.pp-profe[data-i="1"]')) && !!(await m.$('.pp-profe[data-i="1"] .pp-fila.neutro')));
  await m.close();
  // Todo al día: la tarjeta celebra y no cuenta como pendiente.
  const z = await abre('Presidencia', { gente: [], extra: { v2_sports_pending: { profes: [deportivo.profes[2]], semana: null } } });
  await z.waitForSelector('.pp-hero', { timeout: 4000 }).catch(() => {});
  revisa('[profes] con todo al día la tarjeta dice "Todos al día" y no suma al globito', /Todos al día/.test(await z.textContent('.pp-hero').catch(() => '')) && /Ver a tus profes/.test(await z.textContent('.pp-hero-btn')) && !(await z.$('.pp-chips')) && !/Tus profes:/.test(await z.textContent('#attentionList').catch(() => '')));
  await z.close();
}
// Por categoría (h135, 18/12/2026): entrenador y auxiliar son un equipo; si
// cualquiera pasó la lista, la categoría está al día y dice quién la pasó.
{
  const eq = { today: '2026-12-18', semana: null, hoy: [], profes: [],
    equipos: [
      { categoryId: 'c-t12', name: 'T12', listas: 1, funciono: 0, valoraciones: 10, tanners: 10, racha: 0,
        senales: [{ code: 'lote', n: 3, by: 'Checo Martínez' }, { code: 'siempre_si', n: 5, by: 'Luis Felipe Becerra' }],
        staff: [{ userId: 'u-checo', name: 'Checo Martínez', phone: '4775550001', recordado: {} }, { userId: 'u-luis', name: 'Luis Felipe Becerra', phone: '4775550002', recordado: {} }],
        sesiones: [{ date: '2026-12-15', lista: true, by: 'Luis Felipe Becerra', reto: true, closure: 'si', closureBy: 'Luis Felipe Becerra' },
                   { date: '2026-12-16', lista: true, by: 'Brandon Ruiz', reto: false, closure: null },
                   { date: '2026-12-17', lista: false, by: null, reto: false, closure: null }] },
      { categoryId: 'c-baby', name: 'Baby Tanner', listas: 0, funciono: 0, valoraciones: 0, tanners: 20, racha: 4,
        staff: [{ userId: 'u-mafer', name: 'Mafer Terrones', phone: null, recordado: {} }],
        sesiones: [{ date: '2026-12-16', lista: true, by: 'Mafer Terrones', reto: false, closure: null }] }] };
  const p = await abre('Presidencia', { gente: [], extra: { v2_sports_pending: eq, v2_remind_coach: { sent: true } } });
  p.on('popup', w => w.close().catch(() => {}));
  await p.waitForSelector('.pp-hero', { timeout: 4000 }).catch(() => {});
  const hero = ((await p.textContent('.pp-hero').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[equipo] la tarjeta cuenta categorías, no personas', /1 de 2 categorías con pendientes/.test(hero) && /1 lista sin pasar/.test(hero), hero);
  const caras = await p.$$eval('.pp-cara', xs => xs.map(x => `${x.textContent.trim().replace(/\s+/g, ' ')}:${x.className.split(' ').pop()}`).join(','));
  revisa('[equipo] cada círculo es una categoría con los nombres de su equipo', caras === 'T121Checo y Luis:rojo,BTMafer4 sem:verde', caras);
  await p.click('.pp-hero-btn');
  await p.waitForSelector('.pp-hoja.abierta', { timeout: 3000 }).catch(() => {});
  const t12 = ((await p.textContent('.pp-equipo[data-i="0"]').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[equipo] la hoja dice quién pasó cada lista, aunque sea el auxiliar o Brandon', /T12/.test(t12) && /Checo y Luis/.test(t12) && /mar 15\s*La pasó Luis Felipe Becerra/.test(t12) && /mié 16\s*La pasó Brandon Ruiz/.test(t12) && /jue 17\s*Sin pasar/.test(t12), t12);
  revisa('[equipo] y quién contestó "¿les funcionó?"', /¿Les funcionó\? ¡Lo logramos! · Luis/.test(t12), t12);
  revisa('[foquito] dice qué se vio para platicarlo, con quién', /Para platicar/.test(t12) && /3 listas de días distintos pasadas de un jalón · Checo/.test(t12) && /Siempre «¡Lo logramos!» \(5 de 5\) · Luis/.test(t12), t12);
  revisa('[foquito] arriba lo cuenta y la categoría sin señales no lo trae', /2 cosas para platicar/.test(hero) && !(await p.$('.pp-equipo[data-i="1"] .pp-foco')), hero);
  revisa('[equipo] la lista no se cuenta dos veces (una fila por entrenamiento, sin "Lista" repetida)', await p.$$eval('.pp-equipo[data-i="0"] .pp-quien li', x => x.length) === 3 && !/Lista \d sin pasar/.test(t12));
  revisa('[equipo] un botón para el equipo y un WhatsApp para cada profe', /Recordar al equipo/.test(t12) && /WhatsApp a Checo/.test(t12) && /WhatsApp a Luis/.test(t12));
  const wa = await p.getAttribute('.pp-equipo[data-i="0"] .pp-wa', 'href');
  const txt = decodeURIComponent(String(wa || '').split('text=')[1] || '');
  revisa('[equipo] el WhatsApp habla del equipo', /^https:\/\/wa\.me\/524775550001/.test(wa || '') && /Hola Checo, en T12 falta pasar la lista de jue 17/.test(txt) && /cualquiera del equipo/.test(txt), txt);
  await p.click('.pp-equipo[data-i="0"] button[data-recordar]');
  await p.waitForFunction(() => window.__llamadas.filter(l => l.name === 'v2_remind_coach').length >= 4, null, { timeout: 3000 }).catch(() => {});
  const avisos = await p.evaluate(() => window.__llamadas.filter(l => l.name === 'v2_remind_coach').map(l => `${l.params.coach_id}:${l.params.kind}`).sort().join(','));
  revisa('[equipo] "Recordar al equipo" avisa a la campana de los dos', avisos === 'u-checo:lista,u-checo:valoraciones,u-luis:lista,u-luis:valoraciones', avisos);
  await p.waitForFunction(() => /les llegó/.test(document.querySelector('[data-nota="0"]')?.textContent || ''), null, { timeout: 3000 }).catch(() => {});
  revisa('[equipo] confirma y no deja repetir', /Listo: les llegó a su campana/.test(await p.textContent('[data-nota="0"]')) && await p.$eval('.pp-equipo[data-i="0"] button[data-recordar]', b => b.disabled && /Ya les recordaste hoy/.test(b.textContent)));
  const baby = ((await p.textContent('.pp-equipo[data-i="1"]').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[equipo] la categoría al día dice quién pasó y lleva su racha', /mié 16\s*La pasó Mafer Terrones/.test(baby) && /4 sem/.test(baby) && /Todo al día/.test(baby), baby);
  if (process.env.QA_FOTO) { await p.waitForTimeout(350); await p.screenshot({ path: process.env.QA_FOTO + '-hoja-equipos.png' }); }
  await p.close();
}
// h146: las valoraciones cuentan por temporada (inicial / final), no por trimestre.
{
  const p = await navegador.newPage();
  await p.goto('http://127.0.0.1:4751/v2/index.html', { waitUntil: 'domcontentloaded' }).catch(() => {});
  const r = await p.evaluate(async () => {
    const m = await import('/v2/pendientes-profes.js');
    const eq = n => ({ categoryId: 'c', name: 'T10', staff: [{ userId: 'u', name: 'Braulio' }], sesiones: [], listas: 0, funciono: 0, valoraciones: n, tanners: 20 });
    const ini = { today: '2027-01-27', evaluacion: { nombre: 'Evaluación inicial', momento: 'inicial', desde: '2027-01-25', hasta: '2027-02-07', abierta: true }, equipos: [eq(5)] };
    const cerrada = { today: '2026-12-22', evaluacion: { nombre: 'Evaluación inicial', momento: 'inicial', desde: '2027-01-25', hasta: '2027-02-07', abierta: false }, equipos: [eq(5)] };
    m.prepara(ini); m.prepara(cerrada);
    return { ini: [m.faltantes(ini.profes[0]), ini.valoraciones], cerr: [m.faltantes(cerrada.profes[0]), cerrada.valoraciones] };
  });
  revisa('[h146] con la inicial abierta, las valoraciones cuentan y dicen "inicial hasta 7 feb"', r.ini[0].includes('valoraciones') && r.ini[1].fin === '7 feb' && r.ini[1].nombre === 'inicial', JSON.stringify(r.ini));
  revisa('[h146] el 22 dic (ventana cerrada) ya no hay cierre del 31 dic: nada pendiente', !r.cerr[0].includes('valoraciones') && r.cerr[1].urgente === false, JSON.stringify(r.cerr));
  await p.close();
}
await casosVienen({ abre, revisa, foto: process.env.QA_FOTO });
await navegador.close(); srv.close();
let mal = 0;
for (const r of revisiones) { if (!r.ok) { mal++; console.error(` - ${r.nombre}${r.detalle ? ' :: ' + r.detalle : ''}`); } }
if (errores.length) { console.error('ERRORES DEL NAVEGADOR:'); errores.forEach(e => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Inicio humo FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Inicio humo OK · ${revisiones.length} revisiones: cumpleaños para todo el club y botón de acciones rápidas por rol`);
