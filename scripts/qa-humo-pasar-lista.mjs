/* Pasar lista del profe de porteros (24/12/2026).
 *
 * Presidencia: "que tome lista mi Alexis, que quede sencillo". Antes eran 16
 * toques y escribir la fecha a mano; no había una sola lista guardada.
 * Levanta /mi-academia/ REAL con un Supabase falso y el reloj fijo.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { diasDe, horasDe, estadoDeHoy } from '../v2/mi-academia/horario.js';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.json':'application/json', '.woff2':'font/woff2', '.png':'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  let f = path.join(RAIZ, p); if (p.startsWith('/mi-academia/')) f = path.join(RAIZ, 'v2', p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const rev = [], errores = [];
const revisa = (n, ok, d = '') => rev.push({ n, ok, d });
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });

/* Horario: las formas en que lo escriben y las que no se entienden. */
{
  const H = { days: 'Martes y Jueves', time: '5:00 a 6:00 pm' };
  revisa('[horario] martes y jueves', diasDe(H).join() === '2,4');
  revisa('[horario] acentos y mayúsculas', diasDe({ days: 'MIÉRCOLES, sábado' }).join() === '3,6');
  const h = t => { const x = horasDe({ time: t }); return x && `${x.ini}-${x.fin}`; };
  revisa('[horario] el "pm" del final vale para los dos', h('5:00 a 6:00 pm') === '1020-1080', h('5:00 a 6:00 pm'));
  revisa('[horario] 24 horas, a.m. y cruce de mediodía', h('17:00 - 18:30') === '1020-1110' && h('9 a.m.') === '540-600' && h('11:00 am a 1:00 pm') === '660-780');
  revisa('[horario] sin horario no inventa', h('') === null && diasDe(null).length === 0);
  const mar = new Date('2027-01-05T16:40:00'), mie = new Date('2027-01-06T10:00:00');
  revisa('[hoy] martes toca; miércoles no y sigue el jueves', estadoDeHoy({ horario: H, ahora: mar }).toca && !estadoDeHoy({ horario: H, ahora: mie }).toca && estadoDeHoy({ horario: H, ahora: mie }).sigue.getDay() === 4);
  revisa('[hoy] un entrenamiento cancelado no cuenta', !estadoDeHoy({ horario: H, ahora: mie, sesiones: [{ startsAt: mie, status: 'cancelled' }] }).toca);
}

const N = ['Bruno Ávila', 'Damián Rocha', 'Emiliano Fuentes', 'Gael Ortega', 'Iker Salas', 'Joaquín Peña', 'Leo Cárdenas', 'Marcelo Ríos', 'Mateo Villalobos de la Garza', 'Santiago Luna', 'Tadeo Méndez'];
async function abre({ fecha = '2027-01-05T16:40:00', ruta = '/mi-academia/', sesiones = [], vacio = false, tipo = 'goalkeeper' } = {}) {
  const c = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await c.newPage(); p.setDefaultTimeout(6000);
  p.on('pageerror', e => errores.push(e.message));
  await p.clock.setFixedTime(new Date(fecha));
  await p.addInitScript(({ N, sesiones, vacio, tipo }) => {
    const tono = ['#c98f62', '#e0ad84', '#a86f48', '#d9a077'], pelo = ['#231a16', '#3a251b', '#151515', '#523322'];
    const cara = i => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="hsl(${185 + i * 9} 32% ${70 - i % 3 * 6}%)"/><path d="M10 84c2-20 15-27 30-27s28 7 30 27z" fill="#0b2a31"/><path d="M33 48h14v13c-4 4-10 4-14 0z" fill="${tono[i % 4]}"/><ellipse cx="40" cy="35" rx="16" ry="19" fill="${tono[i % 4]}"/><path d="M22 34c-2-17 8-23 19-23s20 7 17 23c-3-8-8-11-14-11-8 1-18 1-22 11z" fill="${pelo[i % 4]}"/></svg>`);
    const J = vacio ? [] : N.map((name, i) => ({ id: 'j' + i, name, category: ['T10', 'T12', 'T6'][i % 3], position: 'Portero', birthDate: '2016-05-05', dominantFoot: 'right', jersey: String(i + 1), sessionsTotal: 0, sessionsAttended: 0, photoPath: i === 6 ? null : `x/${i}/profile-thumb.jpg`, photoBucket: 'tanneros-private' }));
    const db = window.__db = { ses: sesiones, rec: {}, l: [], falla: null };
    const A = { id: 'a', name: 'Academia de porteros', slug: 'x', type: tipo, location: 'Tannery City Park' };
    const m = [['inicio', 0], ['asistencia', 1], ['academias', 0]].map(([c, w]) => ({ module_code: c, enabled: true, can_read: true, can_write: !!w }));
    const vista = () => db.ses.map(s => { const r = Object.values(db.rec[s.id] || {}); return { ...s, taken: r.length > 0, present: r.filter(x => x === 'present' || x === 'late').length }; }).sort((a, b) => new Date(b.startsAt) - new Date(a.startsAt));
    const R = {
      v2_my_context: () => [{ user_id: 'u', display_name: 'Alexis', organization_id: 'o', organization_name: 'Tannery City FC', role: 'Academia', is_owner: false }],
      v2_my_navigation: () => m,
      v2_coach_home: () => ({ academies: [A], academy: A, players: structuredClone(J), sessions: vista(), nextSession: null, birthdays: [], announcements: [], pendingEvaluations: J.length, isAdmin: false, schedule: { days: 'Martes y Jueves', time: '5:00 a 6:00 pm' } }),
      v2_create_academy_session: x => { const id = 's' + (db.ses.length + 1); db.ses.push({ id, startsAt: x.starts_at, endsAt: x.ends_at, location: x.location, status: 'scheduled' }); return id; },
      v2_attendance_roster: x => J.map(j => ({ player_id: j.id, player_name: j.name, status: db.rec[x.session_id]?.[j.id] || null })),
      v2_save_attendance: x => { db.rec[x.session_id] = Object.fromEntries(x.records.map(r => [r.player_id, r.status])); return x.records.length; }
    };
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }), getUser: async () => ({ data: { user: { id: 'u' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (n, x) => { db.l.push({ n, x }); if (db.falla === n) { db.falla = null; return { data: null, error: { message: 'Failed to fetch' } }; } return { data: R[n] ? R[n](x || {}) : null, error: null }; },
      storage: { from: () => ({ createSignedUrls: async ps => ({ data: ps.map(p => ({ path: p, signedUrl: cara(Number(p.split('/')[1])) })), error: null }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { N, sesiones, vacio, tipo });
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.goto(BASE + ruta, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.ca-hoy,.ls-lista,.tos-empty:not(:has-text("Cargando"))');
  return p;
}
const cuenta = (p, n) => p.evaluate(n => window.__db.l.filter(x => x.n === n).length, n);
const txt = (p, s = '#coachBody') => p.textContent(s).then(t => t.replace(/\s+/g, ' '));
const foto = async (p, n) => { if (process.env.SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } };
const minimo = (p, s) => p.$$eval(s, x => Math.min(...x.map(y => Math.min(y.getBoundingClientRect().height, y.getBoundingClientRect().width))));

async function feliz() {
  const p = await abre(); let t = await txt(p);
  revisa('[inicio] hoy, la hora y cuántos, sin la palabra academia', /Hoy entrenan\s*5:00/.test(t) && /11 porteros/.test(t) && !/academia/i.test(t), t);
  revisa('[inicio] fotos de sus porteros', await p.$$eval('.ca-caras img', x => x.length) === 6);
  await foto(p, '1-inicio');
  await p.click('[data-hoy]'); await p.waitForSelector('.ls-lista');
  revisa('[lista] abre con todos en "Vino" y todavía no crea nada', await p.$$eval('.ls-fila[data-estado="present"]', x => x.length) === 11 && await cuenta(p, 'v2_create_academy_session') === 0);
  revisa('[lista] botones de 44 px o más', await minimo(p, '.ls-toque,.ls-mas,#guardarAsis') >= 44, String(await minimo(p, '.ls-toque,.ls-mas,#guardarAsis')));
  revisa('[lista] no se desborda a lo ancho', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  revisa('[lista] nada tapa el botón Guardar', await p.evaluate(() => { const r = document.querySelector('#guardarAsis').getBoundingClientRect(); return [.1, .5, .95].every(k => document.elementFromPoint(r.left + r.width * k, r.top + r.height / 2)?.id === 'guardarAsis'); }));
  await p.click('[data-toca="j2"]');
  revisa('[lista] un toque: Faltó, y el resumen cuenta', await p.getAttribute('.ls-fila:nth-child(3)', 'data-estado') === 'absent' && /10 vinieron · 1 faltó/.test(await txt(p, '#lsResumen')), await txt(p, '#lsResumen'));
  revisa('[accesible] se lee el nombre, el estado y conserva el foco', /Emiliano Fuentes: Faltó/.test(await p.evaluate(() => document.activeElement.getAttribute('aria-label') || '')));
  await foto(p, '2-lista');
  await p.click('[data-mas="j4"]'); await foto(p, '3-opciones'); await p.click('[data-pon="j4"][data-valor="late"]');
  await p.click('[data-toca="j5"]'); await p.click('[data-toca="j5"]');
  revisa('[lista] tocar dos veces regresa a "Vino"', await p.getAttribute('.ls-fila:nth-child(6)', 'data-estado') === 'present');
  await p.click('#guardarAsis'); await p.waitForSelector('.ca-hoy-lista');
  const db = await p.evaluate(() => window.__db), rec = db.rec.s1;
  revisa('[guardar] los 11, con la falta y el retardo', Object.keys(rec).length === 11 && rec.j2 === 'absent' && rec.j4 === 'late' && rec.j0 === 'present', JSON.stringify(rec));
  const c = db.l.find(x => x.n === 'v2_create_academy_session').x;
  revisa('[guardar] crea el entrenamiento de hoy de 5 a 6, solo', new Date(c.starts_at).getTime() === new Date('2027-01-05T17:00:00').getTime() && new Date(c.ends_at) - new Date(c.starts_at) === 36e5, JSON.stringify(c));
  revisa('[guardar] el inicio lo confirma y dice cuándo sigue', /Lista de hoy guardada Vinieron 10 de 11/.test(await txt(p)) && /Siguiente: jueves/.test(await txt(p)), await txt(p));
  await foto(p, '4-guardada');
  await p.click('[data-hoy]'); await p.waitForSelector('.ls-lista');
  revisa('[corregir] respeta lo guardado y no crea otro entrenamiento', await p.getAttribute('.ls-fila:nth-child(3)', 'data-estado') === 'absent' && await cuenta(p, 'v2_create_academy_session') === 1);
  await p.context().close();
}
async function fallas() {
  const p = await abre({ ruta: '/mi-academia/?lista=hoy' });
  revisa('[atajo] desde Inicio abre directo la lista', Boolean(await p.$('.ls-lista')));
  await p.click('[data-toca="j0"]');
  await p.evaluate(() => { window.__db.falla = 'v2_save_attendance'; });
  await p.click('#guardarAsis'); await p.waitForSelector('#asisMsg:not(.hidden)');
  revisa('[sin señal] lo dice y conserva las marcas', /tus marcas siguen aquí/.test(await txt(p, '#asisMsg')) && await p.getAttribute('.ls-fila:nth-child(1)', 'data-estado') === 'absent');
  await p.click('#guardarAsis'); await p.waitForSelector('.ca-hoy-lista');
  revisa('[sin señal] al reintentar no duplica el entrenamiento', await cuenta(p, 'v2_create_academy_session') === 1);
  await p.context().close();

  const q = await abre(); await q.click('[data-hoy]'); await q.waitForSelector('.ls-lista');
  await q.evaluate(() => { window.__db.ses.push({ id: 'otro', startsAt: new Date('2027-01-05T17:00:00').toISOString(), status: 'completed' }); window.__db.rec.otro = { j0: 'absent' }; });
  await q.click('#guardarAsis'); await q.waitForSelector('#asisMsg:not(.hidden)');
  revisa('[dos profes] no pisa la lista que el otro ya guardó', /ya guardó/.test(await txt(q, '#asisMsg')) && await cuenta(q, 'v2_save_attendance') === 0);
  await q.context().close();
}
async function otros() {
  const p = await abre({ fecha: '2027-01-06T10:00:00' });
  revisa('[descanso] dice cuándo sigue y deja pasar lista', /Siguiente entrenamiento Mañana/.test(await txt(p)) && /Hoy sí entrenamos/.test(await txt(p)), await txt(p));
  await foto(p, '5-descanso');
  await p.click('[data-ir="calendario"]'); await p.fill('#otroDiaFecha', '2027-01-05'); await p.click('#otroDia button'); await p.waitForSelector('.ls-lista');
  await p.click('#guardarAsis'); await p.waitForSelector('.ca-aviso');
  const c = await p.evaluate(() => window.__db.l.find(x => x.n === 'v2_create_academy_session').x.starts_at);
  revisa('[otro día] guarda la que faltó, con su fecha', new Date(c).getTime() === new Date('2027-01-05T17:00:00').getTime(), c);
  await p.context().close();
  const v = await abre({ vacio: true });
  revisa('[vacío] sin niños no deja pasar lista', await v.isDisabled('[data-hoy]')); await v.context().close();
  const g = await abre({ tipo: 'general' });
  revisa('[otro club] un grupo que no es de porteros conserva su nombre', /Mis jugadores/.test(await txt(g)) && !/porteros?\b/.test((await txt(g)).replace('Academia de porteros', ''))); await g.context().close();
}
await Promise.all([feliz(), fallas(), otros()].map(x => x.catch(e => revisa('corre completo', false, e.message))));
revisa('sin errores en la página', !errores.length, errores.join(' | '));
await nav.close(); srv.close();
const mal = rev.filter(x => !x.ok);
if (mal.length) { console.error('Pasar lista FALLA'); mal.forEach(x => console.error(` - ${x.n}: ${x.d}`)); process.exit(1); }
console.log(`Pasar lista OK · ${rev.length} revisiones: horario, lista en un toque, corrección, sin señal, dos profes y otro día`);
