// Formación (/formacion/) en Chromium con Supabase falso.
//
// Metodología Tannery v1.1, Fase 1 (12/10/2026). Revisa:
//   · Formador: "3 sesiones · 1 lista · 2 pendientes", TERMINAR PLANEACIÓN
//     abre la primera pendiente, el Reto que publicó Dirección, 3 tareas
//     recomendadas del Reto, no deja "lista" sin tarea y guarda con ready;
//     no ve la pestaña de Dirección;
//   · Dirección: Semana Tanner por categoría; Baby elige entre los 4 mundos
//     (nunca los 9 Retos); publica las categorías elegidas;
//   · Álbum: cartas por mundo y nivel, modos, video próximamente y agregar a la sesión;
//   · nada se sale a 390px.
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

const lee = f => JSON.parse(fs.readFileSync(path.join(RAIZ, 'supabase/semillas/formacion', f), 'utf8'));
const cat = lee('catalogo-v1.1.json').conceptos;
const CATALOGO = {
  concepts: cat.map(c => ({ kind: c.kind, code: c.code, name: c.name, question: c.question || null, phrase: c.phrase || null, attrs: c.attrs || {} })),
  tasks: [
    ...lee('banco-tanner-v1.0.json').tareas.map(t => ({ id: 't' + t.codigo, bank: 'tanner', code: t.codigo, name: t.nombre, primary: t.reto, level: t.nivel, related: [], stages: ['t6', 't8', 't10', 't12'],
      buscamos: t.buscamos, montaje: t.montaje, juega: t.juega, dile: t.dile, observa: t.observa, easier: t.mas_facil, harder: t.mas_dificil, space: t.espacio, videoGuide: t.video, status: 'oficial' })),
    ...lee('banco-baby-v1.0.json').tareas.map(t => ({ id: 'b' + t.codigo, bank: 'baby', code: t.codigo, name: t.nombre, primary: t.mundo, level: null, related: [], stages: ['baby_3_4', 'baby_5_6'],
      buscamos: t.buscamos, montaje: t.montaje, juega: t.juega, dile: t.dile, observa: t.observa, easier: t.mas_facil, harder: t.mas_dificil, adapta: t.adapta, videoGuide: t.video, status: 'oficial' }))
  ]
};
// Recursos del Futbolista (h76): de la semilla real.
const REC = lee('recursos-v0.1.json');
CATALOGO.concepts.push(
  ...REC.familias.map((f, i) => ({ kind: 'familia_recurso', code: f.code, name: f.name, question: null, phrase: f.precaucion, attrs: { retos: f.retos } })),
  ...REC.familias.flatMap(f => f.recursos.filter(([c]) => !CATALOGO.concepts.some(x => x.kind === 'recurso' && x.code === c)).map(([c, n]) => ({ kind: 'recurso', code: c, name: n, question: null, phrase: null, attrs: { familia: f.code } }))));
for (const t of CATALOGO.tasks) t.resources = t.id === 't10' ? [{ code: 'conduccion', relevance: 'principal', status: 'sugerida' }]
  : t.id === 't12' ? [{ code: 'conduccion', relevance: 'principal', status: 'aprobada' }] : [];
const SEMANA = '2026-12-07';
const ses = (id, cat, catId, stage, ini, fin, plan = null, week = { primary: '1v1', secondary: null, behavior: 'Que se atrevan a encarar' }) =>
  ({ sessionId: id, categoryId: catId, category: cat, stage, startsAt: ini, endsAt: fin, status: 'scheduled', origin: 'horario', plan, week });
const MIA = { weekStart: SEMANA, deadline: '2026-12-07T04:00:00Z', settings: { tz: 'America/Mexico_City' }, sessions: [
  ses('s1', 'T6', 'c6', 't6', '2026-12-07T23:00:00Z', '2026-12-08T00:00:00Z', { status: 'ready', challenge: '1v1', items: [{ block: 'tarea', taskId: 't05' }] }),
  ses('s2', 'T6', 'c6', 't6', '2026-12-09T23:00:00Z', '2026-12-10T00:00:00Z'),
  ses('s3', 'T10', 'c10', 't10', '2026-12-08T23:00:00Z', '2026-12-09T00:30:00Z', null, null)
] };
const HOY = { today: '2026-12-07', sessions: [ { sessionId: 'h1', categoryId: 'c6', category: 'T6', stage: 't6', startsAt: '2026-12-07T23:00:00Z', endsAt: '2026-12-08T00:00:00Z', status: 'scheduled', closure: null,
  week: { primary: '1v1', behavior: 'Que se atrevan a encarar' },
  plan: { status: 'ready', challenge: '1v1', items: [{ block: 'calentar', text: 'Calentamiento con balón' }, { block: 'tarea', taskId: 't06', difficulty: 'base' }, { block: 'jugar', text: 'Juego libre' }] } } ] };
const DIR = { weekStart: SEMANA, publishBy: '2026-12-05T04:00:00Z', deadline: '2026-12-07T04:00:00Z', categories: [
  { categoryId: 'cb', category: 'Baby Tanner', stage: 'baby_3_4', usesChallenges: false, coachId: 'u2', week: null, sessions: 2, ready: 0 },
  { categoryId: 'c6', category: 'T6', stage: 't6', usesChallenges: true, coachId: 'u2', week: null, sessions: 2, ready: 1 },
  { categoryId: 'c10', category: 'T10', stage: 't10', usesChallenges: true, coachId: null, week: { primary: 'gol', status: 'published', behavior: 'hola', lastBy: 'Mich', updatedAt: '2026-12-01T18:00:00Z' }, sessions: 3, ready: 0 },
  { categoryId: 'c12', category: 'T12', stage: 't12', usesChallenges: true, coachId: 'u3', week: null, sessions: 3, ready: 3 }
] };

const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ nombre: n, ok, detalle: d });
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });

async function abre({ direccion, vacio = false, pasada = false, presidencia = false, url = '', ciclo = null, seccion = false, board = null }) {
  const p = await nav.newPage({ viewport: { width: +process.env.QA_ANCHO || 390, height: +process.env.QA_ALTO || 844 } });
  // Reloj fijo: las sesiones de prueba tienen fechas fijas (s2 el 09/12 a las 5 pm).
  await p.clock.setFixedTime(new Date('2026-12-09T18:00:00Z'));
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errores.push(`console: ${m.text()}`); });
  await p.addInitScript(({ direccion, vacio, pasada, presidencia, CATALOGO, MIA, DIR, HOY, ciclo, seccion, board }) => {
    window.__llamadas = [];
    const mia = JSON.parse(JSON.stringify(MIA)), hoy = JSON.parse(JSON.stringify(HOY));
    if (vacio) { mia.sessions = []; mia.settings = { ...mia.settings, inicio: '2026-12-14' }; hoy.sessions = []; }
    if (pasada) mia.sessions.unshift({ sessionId: 'p1', categoryId: 'c6', category: 'T6', stage: 't6', startsAt: '2026-11-03T00:00:00Z', endsAt: '2026-11-03T01:00:00Z',
      status: 'completed', origin: 'horario', plan: { status: 'ready', challenge: '1v1', items: [{ block: 'tarea', taskId: 't05' }] }, week: { primary: '1v1', behavior: 'Que se atrevan a encarar' } });
    const cat = JSON.parse(JSON.stringify(CATALOGO));
    // Lo que el servidor manda (h76): el Formador sólo recibe etiquetas aprobadas.
    if (!direccion) for (const t of cat.tasks) t.resources = (t.resources || []).filter(r => r.status === 'aprobada');
    const obs = [];
    const mods = ['inicio', 'formacion', ...(direccion ? ['formacion_direccion'] : []), ...(seccion ? ['centro_tanner', 'academias'] : [])];
    const R = {
      v2_my_context: () => [{ user_id: 'u2', display_name: 'Max', organization_id: 'o1', organization_name: 'Tannery City FC', organization_slug: 'tannery-city-fc', role: presidencia ? 'Presidencia' : direccion ? 'Operaciones' : 'Formadores', is_owner: false }],
      v2_my_navigation: () => mods.map(c => ({ module_code: c, enabled: true, can_read: true, can_write: true })),
      v2_formation_catalog: () => cat,
      // Cultura y Convivencia (h81).
      v2_convivencia: () => ({ canFollow: direccion || presidencia, isPresidency: presidencia,
        myCode: { code: 'codigo_formador', version: 1, title: 'Código del Formador Tanner', body: 'Puede alzar la voz para ser escuchado; no para intimidar.', acceptedAt: window.__codigoOk || null },
        categories: [{ id: 'c6', name: 'T6', stage: 't6', lastExplained: null, families: direccion || presidencia ? { total: 15, accepted: 4 } : null },
          { id: 'cb', name: 'Baby Tanner', stage: 'baby_3_4', lastExplained: '2026-11-01', families: direccion || presidencia ? { total: 20, accepted: 20 } : null }],
        staff: direccion || presidencia ? [{ userId: 'u2', name: 'Max', role: 'Formadores', acceptedAt: null }, { userId: 'u3', name: 'Brandon', role: 'Operaciones', acceptedAt: '2026-11-09T18:00:00Z' }] : null,
        incidents: direccion || presidencia ? [{ id: 'i1', occurredOn: '2026-11-08', level: 'grave', status: 'abierto', escalatedTo: 'presidencia', category: 'T6', involvesStaff: false, players: [],
          whatHappened: 'Empujó a un compañero al piso.', protectiveAction: 'Los separé.', resolution: null, reportedBy: 'Max', mine: false, createdAt: '2026-11-08T23:00:00Z', entries: [] }] : [] }),
      v2_accept_staff_code: prm => { window.__codigoOk = '2026-11-09T20:00:00Z'; return { code: prm.code, version: 1 }; },
      v2_record_code_explanation: () => ({ id: 'e1', already: false }),
      v2_report_incident: prm => ({ id: 'i2', escalatedTo: ['grave', 'urgente'].includes(prm.incident.level) ? 'presidencia' : 'direccion' }),
      v2_incident_entry: prm => ({ id: prm.incident_id, kind: prm.kind }),
      v2_bonus_month: prm => ({ month: prm.month || '2026-11-01', people: [
        { userId: 'u2', name: 'Max', weeks: 4, met: 3, pendingReview: 0, pct: 75, review: null },
        { userId: 'u3', name: 'Lalo', weeks: 4, met: 4, pendingReview: 0, pct: 100, review: { decision: 'aprobado', note: null, at: '2026-11-02T18:00:00Z', by: 'Mich' } }] }),
      v2_decide_bonus: prm => ({ userId: prm.user_id, month: prm.month, decision: prm.decision, compliance: 75 }),
      v2_patch_roster: prm => ({ categories: [{ id: 'c12', name: 'T12', stage: 't12' }, { id: 'cb', name: 'Baby Tanner', stage: 'baby_3_4' }],
        players: prm.category_id === 'c12' ? [{ id: 'j1', name: 'Ana Ruiz', patches: [] }, { id: 'j2', name: 'Beto Sol', patches: [] },
          { id: 'j3', name: 'Ceci Paz', patches: [{ code: 'campeones', reason: 'Copa León 2026' }] }] : [] }),
      v2_award_patch: prm => ({ id: 'aw-' + prm.player_id, already: false }),
      v2_mark_patch_delivered: prm => ({ id: prm.award_id, delivered: true }),
      v2_set_task_resource: prm => { const t = cat.tasks.find(x => x.id === prm.task_id); t.resources = t.resources.filter(r => r.code !== prm.resource_code);
        if (prm.status !== 'descartada') t.resources.push({ code: prm.resource_code, relevance: prm.relevance, status: prm.status }); return { status: prm.status }; },
      v2_session_review: prm => ({ sessionId: prm.session_id, observations: obs.filter(o => o.session === prm.session_id) }),
      v2_add_session_observation: prm => { obs.push({ session: prm.session_id, id: 'o' + obs.length, checklist: prm.checklist, note: prm.note, at: '2026-11-03T02:00:00Z', by: 'Brandon' }); return { id: 'o' }; },
      v2_my_planning: () => mia,
      v2_training_impacts: () => [{ date: '2026-12-08', categoryIds: ['c10'], level: 'modified', title: 'Copa de prueba', note: null, source: 'evento' }, ...(direccion ? [{ date: '2026-12-12', categoryIds: [], level: 'suspended', title: 'Posada de prueba', note: null, source: 'sin_entreno' }] : [])],
      // Quitada (h144): después de quitar, el servidor la manda en 'removed'.
      v2_direction_week: () => window.__quitada ? { ...DIR, categories: DIR.categories.map(c => c.categoryId === window.__quitada.category_id ? { ...c, week: null, removed: { at: '2026-12-09T17:59:00Z', by: 'Mich', reason: window.__quitada.reason, primary: c.week?.primary } } : c) } : DIR,
      ...(ciclo ? { v2_reto_cycle: () => ciclo } : {}),
      v2_save_training_weeks: () => 2,
      v2_remove_training_week: prm => { window.__quitada = prm; return { id: 'w10', removed: true }; },
      v2_training_week_history: () => [
        { at: '2026-12-01T18:00:00Z', action: 'editada', by: 'Mich', before: { primary: 'gol', behavior: 'hola' }, after: { primary: 'gol', behavior: 'Que tiren a portería' } },
        { at: '2026-11-30T18:00:00Z', action: 'publicada', by: 'Brandon', before: null, after: { primary: 'gol', behavior: 'hola' } }],
      v2_my_today: () => hoy,
      // Temporada (h145).
      ...(board ? { v2_season_board: () => window.__basePub ? { ...board, canPlan: direccion, control: { ...board.control, semanas: { hechas: 48, total: 48 } } } : { ...board, canPlan: direccion },
        v2_publish_season_base: () => { window.__basePub = true; return { weeks: 46, categories: 2 }; },
        v2_week_change_reason: () => ({ id: 'w' }), v2_save_season: () => ({ id: 'sa' }),
        // h157: propuestas de Reto (el profe propone, Dirección aprueba).
        v2_week_proposals: () => direccion ? { myCategories: [], proposals: window.__propOk ? [] : [{ categoryId: 'c10', weekStart: '2027-02-08', code: 'gol', reason: 'Ya lo dominan', by: 'Sergio', mine: false }] }
          : { myCategories: ['cb'], proposals: [] },
        v2_propose_week_change: () => ({ id: 'wp' }),
        v2_resolve_week_proposal: prm => { window.__propOk = true; return { id: 'wp', approved: prm.approved }; },
        // h155: indicadores de la temporada.
        v2_season_insights: prm => ({ season: { id: prm.season_id, name: 'Clausura 2027' },
          funciono: { sesiones: 16, retos: [{ code: '1v1', baby: false, n: 8, si: 6, aVeces: 0, todaviaNo: 2 }, { code: 'cancha', baby: false, n: 8, si: 2, aVeces: 3, todaviaNo: 3 }] },
          cambios: { semanas: 48, cambiadas: 3, motivos: [{ motivo: 'Nos metieron muchos goles', n: 2 }, { motivo: 'Ya lo dominan', n: 1 }],
            categorias: [{ name: 'T10', n: 3 }], conCambio: { n: 4, si: 3 }, conBase: { n: 12, si: 6 } },
          evolucion: { inicial: 10, final: 8, vertientes: [{ key: 'tecnica', n: 8, delta: 0.6, sube: 5, baja: 0 }, { key: 'mentalidad', n: 8, delta: -0.4, sube: 1, baja: 2 }] } }) } : {}),
      // h196: Mis jugadores (capitán, subcapitán, nota rápida) y ¿se entrenó?
      v2_my_players: () => ({ season: { id: 'sc', name: 'Clausura 2027' }, categories: (window.__mj ||= [
        { id: 'c10', name: 'T10', players: [{ id: 'j1', firstName: 'Damián', lastName: 'López', jersey: 7, role: 'capitan', notes: 1, lastNote: { body: 'Encaró sin miedo', at: '2026-12-20T18:00:00Z' } },
          { id: 'j2', firstName: 'Dario', lastName: 'Montalvo', jersey: 9, role: null, notes: 0, lastNote: null },
          { id: 'j3', firstName: 'Iker', lastName: 'Ramírez', jersey: null, role: null, notes: 0, lastNote: null }] },
        ...(direccion ? [{ id: 'c12', name: 'T12', players: [] }] : [])]) }),
      v2_set_captain: prm => ({ categoryId: prm.category_id, role: prm.role, playerId: prm.player_id }),
      v2_player_notes: prm => prm.player_id === 'j1' ? [{ id: 'n1', body: 'Encaró sin miedo', at: '2026-12-20T18:00:00Z', by: 'Braulio', mine: true }] : [],
      v2_add_player_note: () => ({ id: 'n2' }), v2_void_player_note: () => true,
      v2_season_sessions: prm => ({ season: { id: prm.season_id, name: 'Clausura 2027' }, total: 20, impartidas: 16, noSeEntreno: 2, sinRegistro: 2, motivos: [{ motivo: 'Lluvia o cancha', n: 2 }] }),
      v2_close_session: prm => { const s = hoy.sessions.find(x => x.sessionId === prm.session_id); s.closure = prm.closure; s.closureNote = prm.note; s.status = 'completed'; return { closure: prm.closure }; },
      v2_save_session_plan: prm => { const s = mia.sessions.find(x => x.sessionId === prm.session_id); s.plan = { status: prm.plan.ready ? 'ready' : 'draft', challenge: prm.plan.challenge, items: prm.plan.items }; return { status: s.plan.status }; }
    };
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u2' } } } }), getUser: async () => ({ data: { user: { id: 'u2' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (n, prm) => { window.__llamadas.push({ n, prm: JSON.parse(JSON.stringify(prm || {})) }); return { data: R[n] ? R[n](prm) : null, error: null }; },
      from: () => ({ select() { return this; }, eq() { return this; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }),
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { direccion, vacio, pasada, presidencia, CATALOGO, MIA, DIR, HOY, ciclo, seccion, board });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export function clearPhotoCache(){}' }));
  await p.goto(BASE + '/v2/formacion/' + url, { waitUntil: 'domcontentloaded' });
  return p;
}
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(x => x.n === n), n);
const cabe = async (p, donde) => revisa(`[${donde}] nada se sale a 390px`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), String(await p.evaluate(() => document.documentElement.scrollWidth)));

{ // Formador
  const p = await abre({ direccion: false });
  await p.waitForSelector('.fm-game h1', { timeout: 6000 });
  const tabs = await p.$$eval('#fmTabs button', b => b.map(x => x.textContent));
  revisa('[formador] cuatro lugares y nada más: Mi semana, Jugadores, Jugadas, Más', JSON.stringify(tabs) === '["Mi semana","Jugadores","Jugadas","Más"]', JSON.stringify(tabs));
  revisa('[formador] la semana ya viene armada', (await p.textContent('.fm-game h1')) === 'Tu semana ya viene armada' && (await p.textContent('.fm-game-marcador')) === '1/3', await p.textContent('.fm-game h1'));
  revisa('[formador] dice la semana', /7–13 dic/.test(await p.textContent('.fm-game-top > span')), await p.textContent('.fm-game-top > span'));
  revisa('[formador] ya no hay lista de 5 pasos que parece botón', !(await p.$('.fm-pasos')));
  revisa('[formador] un solo botón principal: Confirmar mi semana (1); la de T10 espera el Reto', (await p.textContent('#fmConfirmarTodo')).trim() === 'Confirmar mi semana (1)' && /Dirección aún no publica el Reto/.test(await p.textContent('.fm-lista')), await p.textContent('#fmConfirmarTodo'));
  revisa('[fase D] el evento del club avisa sólo en la sesión de esa categoría y ese día', (await p.$$('.fm-impacto.mod')).length === 1 && /Copa de prueba/.test(await p.textContent('.fm-impacto.mod')) && /Puede cambiar tu sesión/.test(await p.textContent('.fm-impacto.mod')));
  revisa('[formador] la sesión pendiente ya trae su jugada del Reto', /1V1/.test(await p.textContent('.fm-lista')) && !!(await p.$('[data-jugada="s2"]')));
  revisa('[formador] barra de avance: una lista, una armada, una esperando', JSON.stringify(await p.$$eval('.fm-xp i', i => i.map(x => x.className))) === '["ok","lista","gris"]', JSON.stringify(await p.$$eval('.fm-xp i', i => i.map(x => x.className))));
  await cabe(p, 'formador');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-formador.png' });
  // h119: ayuda (?) arriba y Modo guiado: una pregunta, una lista, avanzar solo.
  revisa('[ayuda] el héroe ofrece "¿Primera vez?" con el Modo guiado', !!(await p.$('.fm-game [data-guiado]')));
  await p.click('#fmAyudaBtn');
  await p.waitForSelector('.fm-faq');
  const faq = await p.$$eval('.fm-faq summary', s => s.map(x => x.textContent));
  revisa('[ayuda] "¿Quieres que te ayude?" y Cómo se hace en pasos', /Quieres que te ayude/.test(await p.textContent('.fm-guia-cta')) && faq[0] === '¿Cómo dejo lista mi semana?' && faq.length === 9 && ['¿Cómo paso lista?', '¿Y si ese día no se entrenó?', '¿Cómo anoto algo de un niño?', '¿Cómo nombro capitán?'].every(q => faq.includes(q)), JSON.stringify(faq));
  await p.click('.fm-faq details >> nth=0');
  revisa('[ayuda] cada pregunta trae 3 pasos numerados', (await p.$$eval('.fm-faq details[open] li', l => l.length)) === 3);
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-ayuda.png' });
  await p.click('#fmHoja [data-guiado]');
  await p.waitForSelector('.fm-guia-ops');
  revisa('[guiado] paso 1 de 1: la jugada de la sesión pendiente, la recomendada primero', (await p.textContent('.fm-guia-top span')) === 'PASO 1 DE 1' && /T6/.test(await p.textContent('.fm-guia-eti')) && /Recomendada/.test(await p.textContent('.fm-guia-op >> nth=0')), await p.textContent('.fm-guia-eti'));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-guiado.png' });
  await p.click('.fm-guia-op >> nth=0');
  await p.waitForSelector('.fm-guia-fin');
  revisa('[guiado] al final: ¡Nivel completado! y un solo botón Confirmar mi semana', /Nivel completado/.test(await p.textContent('.fm-guia-fin h3')) && /Confirmar mi semana/.test(await p.textContent('.fm-guia-fin [data-fin]')));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-guiado-fin.png' });
  await p.click('#fmHoja [data-atras]');
  revisa('[guiado] Atrás regresa a la pregunta', !!(await p.$('.fm-guia-ops')));
  await p.click('#fmHoja [data-cerrar]');
  await p.click('.fm-ses3-cab[data-ses="s2"]');
  await p.waitForSelector('#fmHoja:not(.hidden) .fm-reto-card');
  revisa('[sesión] la cabeza de la tarjeta abre la sesión completa', /T6/.test(await p.textContent('#fmHojaTitulo')) && /mié/i.test(await p.textContent('#fmHojaTitulo')), await p.textContent('#fmHojaTitulo'));
  revisa('[sesión] trae el Reto que publicó Dirección y la conducta', /1V1/.test(await p.textContent('.fm-reto-card')) && /Que se atrevan a encarar/.test(await p.textContent('.fm-reto-card')));
  // La "i" del Reto: cerrada no estorba; con un toque dice qué enseñar, decir, corregir y observar.
  revisa('[sesión] el Reto se reconoce: ícono, nombre y su color; la pregunta de siempre, sin subtítulo de más', /¿Puedo ganar mi duelo\?/.test(await p.textContent('.fm-reto-card')) && !/Supera al rival/.test(await p.textContent('.fm-reto-cabeza')) && await p.$eval('.fm-reto-cabeza', d => !!d.querySelector('.fm-mico svg') && /1V1/.test(d.innerText) && getComputedStyle(d.querySelector('.fm-mico')).backgroundColor === 'rgb(255, 138, 0)'));
  revisa('[sesión] la "i" del Reto viene cerrada', await p.$eval('.fm-reto-card .fm-tip', d => !d.open && /Cómo se trabaja/.test(d.querySelector('summary').textContent)));
  await p.click('.fm-reto-card .fm-tip > summary');
  const tip = await p.$eval('.fm-reto-card .fm-tip', d => d.open ? d.innerText : '');
  revisa('[sesión] un toque: qué le digo, error más común, cómo lo ayudo y cómo sé que aprendió', /QUÉ LE DIGO\s+¡Atrévete! Mira al rival, engáñalo y pasa\./.test(tip) && /ERROR MÁS COMÚN\s+Corre directo contra el rival/.test(tip) && /CÓMO LO AYUDO\s+Acércate con control/.test(tip) && /CÓMO SÉ QUE APRENDIÓ\s+Supera al rival y continúa jugando\./.test(tip), tip);
  revisa('[sesión] ejercicios: los tres del Banco, por su nombre', (await p.$$eval('.fm-reto-card .fm-tip-chips b', b => b.map(x => x.textContent))).join('|') === 'Engaña y Sal|Cruza la Línea|Dos Salidas');
  revisa('[sesión] el detalle "Cómo encarar" va aparte y cerrado, y la guía cierra con el lema', /Primero lo entiende el niño/.test(tip) && await p.$eval('.fm-tip-mas', d => !d.open && /Cómo encarar/.test(d.querySelector('summary').textContent)));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-tip.png', fullPage: false });
  await p.click('.fm-tip-mas > summary');
  revisa('[sesión] el detalle abre: Mira, Acércate, Engaña, Arranca', (await p.$$eval('.fm-tip-mas dt', d => d.map(x => x.textContent))).join() === 'Mira,Acércate,Engaña,Arranca');
  const colores = [await p.$eval('.fm-reto-cabeza .fm-mico', d => getComputedStyle(d).color), await p.$eval('.fm-tip-fila', d => getComputedStyle(d).borderLeftColor)];
  revisa('[sesión] sobre el naranja de 1V1 el ícono va oscuro (se lee), y la guía lleva su color', colores.join() === 'rgb(26, 26, 26),rgb(255, 138, 0)', colores.join());
  revisa('[sesión] el nombre del Reto no se repite dentro de la guía', !(await p.$('.fm-tip-cabeza')));
  await p.click('.fm-tip-mas > summary');
  await p.click('.fm-reto-card .fm-tip > summary');
  const recos = await p.$$eval('.fm-bloque[data-i="1"] [data-elige]', b => b.map(x => x.dataset.task));
  revisa('[sesión] 3 recomendadas, todas del Reto 1V1', recos.length === 3 && recos.every(t => ['t05', 't06', 't07', 't08'].includes(t)), JSON.stringify(recos));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-sesion.png' });
  revisa('[sesión] la ya usada esta semana no va primero', recos[0] !== 't05', JSON.stringify(recos));
  revisa('[sesión] el juego ya viene ("se juega todos los días")', /Juego libre/.test(await p.textContent('.fm-bloque[data-i="2"]')));
  revisa('[sesión] calentar viene puesto y no compite con la tarea', /Calentamiento con balón/.test(await p.textContent('.fm-bloque[data-i="0"]')) && (await p.$$('.fm-bloque[data-i="0"] [data-elige]')).length === 0);
  await p.click('#fmConfirmar');
  revisa('[sesión] sin tarea no se confirma, y dice qué falta', /falta al menos una tarea/.test(await p.textContent('#fmFalta')) && (await llamadas(p, 'v2_save_session_plan')).length === 0, await p.textContent('#fmFalta'));
  await p.click(`.fm-bloque[data-i="1"] [data-elige="1"][data-task="${recos[0]}"]`);
  await p.click('.fm-bloque[data-i="1"] [data-dif="1"][data-v="facil"]');
  await p.click('#fmConfirmar');
  await p.waitForSelector('#fmHoja', { state: 'hidden' });
  const g = (await llamadas(p, 'v2_save_session_plan'))[0]?.prm;
  revisa('[sesión] se guarda lista, con su tarea y dificultad', g?.session_id === 's2' && g.plan.ready === true && g.plan.challenge === '1v1'
    && g.plan.items.some(i => i.block === 'tarea' && i.taskId === recos[0] && i.difficulty === 'facil'), JSON.stringify(g));
  await p.waitForFunction(() => (document.querySelector('.fm-game-marcador')?.textContent || '') === '2/3');
  revisa('[formador] el marcador se actualiza: 2/3', true);
  // T10 sin Semana publicada: escribe su objetivo.
  await p.click('.fm-ses3-cab[data-ses="s3"]');
  await p.waitForSelector('#fmObjetivo');
  revisa('[sesión] sin Reto publicado pide objetivo', /aún no publica/.test(await p.textContent('.fm-reto-card')));
  revisa('[sesión] 90 min: dos tareas y juego', (await p.$$('.fm-bloque')).length === 4);
  await cabe(p, 'hoja de sesión');
  await p.click('#fmHoja [data-cerrar]');
  // HOY · Modo Cancha · Cierre
  const hoyTxt = await p.textContent('[data-hoy="h1"]');
  revisa('[hoy] en 10 segundos: categoría, Reto, qué buscamos y la frase', /HOY · T6/.test(hoyTxt) && /RETO: 1V1/.test(hoyTxt) && /Hoy buscamos: Que se atrevan a encarar/.test(hoyTxt) && /“Gánale a tu rival.”/.test(hoyTxt), hoyTxt);
  await p.click('[data-hoy="h1"]');
  await p.waitForSelector('#fmHoja.fm-cancha .fm-cancha-paso');
  revisa('[cancha] empieza en el calentamiento, con la lista a la mano', /Calentamiento con balón/.test(await p.textContent('.fm-cancha-paso h3')) && (await p.getAttribute('#fmHojaPie a', 'href')) === '/asistencia/');
  await p.click('#fmSiguiente');
  revisa('[cancha] la tarea: nombre, DILE y 2–3 observables', (await p.textContent('.fm-cancha-paso h3')) === 'Cruza la Línea' && /Gánale a tu rival/.test(await p.textContent('.fm-dile'))
    && (await p.$$('.fm-observa li')).length >= 2 && (await p.$$('.fm-observa li')).length <= 3, await p.textContent('.fm-cancha-paso'));
  revisa('[cancha] hay reloj', /^\d+:\d\d$/.test(await p.textContent('#fmReloj')));
  await cabe(p, 'modo cancha');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-cancha.png' });
  await p.click('#fmSiguiente'); await p.click('#fmSiguiente');
  await p.waitForSelector('.fm-cierre');
  revisa('[cierre] pregunta por lo que buscábamos', /¿Apareció lo que buscábamos\?/.test(await p.textContent('.fm-cierre')) && /Que se atrevan a encarar/.test(await p.textContent('.fm-cierre b')));
  revisa('[cierre] tres respuestas: Sí, A veces, Todavía no', JSON.stringify(await p.$$eval('[data-cierre]', b => b.map(x => x.textContent))) === '["Sí","A veces","Todavía no"]');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-cierre.png' });
  await p.fill('#fmNota', 'Les costó mirar antes');
  await p.click('[data-cierre="a_veces"]');
  await p.waitForSelector('#fmHoja', { state: 'hidden' });
  const cierre = (await llamadas(p, 'v2_close_session'))[0]?.prm;
  revisa('[cierre] un toque y se guarda, con su nota', cierre?.session_id === 'h1' && cierre.closure === 'a_veces' && cierre.note === 'Les costó mirar antes', JSON.stringify(cierre));
  await p.waitForFunction(() => /Cerrada · A veces/.test(document.querySelector('[data-hoy="h1"]')?.textContent || ''));
  revisa('[hoy] queda "Cerrada · A veces"', true);
  await p.close();
}

{ // h117 · Dos toques (09/12/2026): cambiar una jugada y confirmar la semana completa.
  const p = await abre({ direccion: false });
  await p.waitForSelector('[data-jugada="s2"]', { timeout: 6000 });
  const antes = await p.textContent('[data-jugada="s2"] b');
  await p.click('[data-jugada="s2"]');
  await p.waitForSelector('#fmHoja:not(.hidden) [data-elige-j]');
  const ops = await p.$$eval('[data-elige-j]', b => b.map(x => [x.dataset.eligeJ, x.querySelector('b').textContent, x.querySelector('.fm-porque').textContent]));
  revisa('[2 toques] la jugada abre sus 3 recomendadas del Reto, con su porqué', ops.length === 3 && ops.every(o => /Reto de la semana: 1V1/.test(o[2])) && ops.some(o => o[1] === antes), JSON.stringify(ops));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-jugada.png' });
  const otra = ops.find(o => o[1] !== antes);
  await p.click(`[data-elige-j="${otra[0]}"]`);
  await p.waitForSelector('#fmHoja', { state: 'hidden' });
  revisa('[2 toques] un toque en otra y queda en la tarjeta', (await p.textContent('[data-jugada="s2"] b')) === otra[1], await p.textContent('[data-jugada="s2"] b'));
  revisa('[2 toques] cambiar no guarda nada todavía', (await llamadas(p, 'v2_save_session_plan')).length === 0);
  await p.click('#fmConfirmarTodo');
  await p.waitForSelector('.fm-festejo h2');
  const g = await llamadas(p, 'v2_save_session_plan');
  revisa('[1 toque] Confirmar guarda lista la sesión armada, con la jugada elegida, y no toca la que espera Reto', g.length === 1 && g[0].prm.session_id === 's2' && g[0].prm.plan.ready === true && g[0].prm.plan.challenge === '1v1'
    && g[0].prm.plan.items.map(i => i.block).join() === 'calentar,tarea,jugar' && g[0].prm.plan.items[1].taskId === otra[0], JSON.stringify(g.map(x => x.prm)));
  revisa('[festejo] "¡Semana lista, profe!" como en un juego', (await p.textContent('.fm-festejo h2')) === '¡Semana lista, profe!');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-festejo.png' });
  await p.click('.fm-festejo');
  revisa('[festejo] un toque lo cierra', !(await p.$('.fm-festejo')));
  await cabe(p, 'dos toques');
  await p.close();
}
{ // PROP-FC-002 (09/11/2026): Tarjetas o Calendario, y el porqué de cada tarea.
  const p = await abre({ direccion: false });
  await p.waitForSelector('.fm-game h1', { timeout: 6000 });
  revisa('[fc-002] abre en Tarjetas', (await p.getAttribute('[data-vista="tarjetas"]', 'aria-selected')) === 'true' && (await p.$$('.fm-lista .fm-ses3')).length === 3);
  await p.click('[data-vista="calendario"]');
  await p.waitForSelector('.fm-cal');
  const dias = await p.$$eval('.fm-cal-dia', d => d.map(x => [x.querySelector('.fm-cal-fecha').textContent.trim(), [...x.querySelectorAll('[data-ses]')].map(b => b.dataset.ses).join()]));
  revisa('[fc-002] calendario: 7 días, cada sesión en su día local', dias.length === 7 && dias[0][1] === 's1' && dias[1][1] === 's3' && dias[2][1] === 's2' && dias.slice(3).every(d => !d[1]), JSON.stringify(dias));
  revisa('[fc-002] calendario y tarjetas: las mismas 3 sesiones', (await p.$$('.fm-cal [data-ses]')).length === 3);
  revisa('[fc-002] el estado se ve igual en las dos vistas', /Lista/.test(await p.textContent('.fm-cal [data-ses="s1"]')) && /Pendiente/.test(await p.textContent('.fm-cal [data-ses="s2"]')));
  await cabe(p, 'calendario');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-calendario.png' });
  revisa('[fc-002] recuerda la vista al volver', await p.evaluate(() => localStorage.getItem('tos:fm:vista')) === 'calendario');
  await p.click('.fm-cal [data-ses="s2"]');
  await p.waitForSelector('#fmHoja:not(.hidden) .fm-bloque[data-i="1"] .fm-porque');
  const porque = await p.$$eval('.fm-bloque[data-i="1"] [data-elige] .fm-porque', x => x.map(e => e.textContent));
  revisa('[fc-002] desde el calendario abre la misma sesión, con 3 tareas y su porqué', porque.length === 3 && porque.every(t => /Reto de la semana: 1V1/.test(t)), JSON.stringify(porque));
  revisa('[fc-002] el porqué dice si ya se usó esta semana', porque.some(t => /Ya la usaste 1 vez esta semana/.test(t)) || porque.every(t => /No la has usado/.test(t)), JSON.stringify(porque));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-porque.png' });
  const mostradas = await p.$$eval('.fm-bloque[data-i="1"] [data-elige]', b => b.map(x => x.dataset.task));
  await p.click('.fm-bloque[data-i="1"] [data-mas="1"]');
  const grupos = await p.$$eval('.fm-bloque[data-i="1"] .fm-recos-grupo', g => g.map(x => x.textContent));
  const resto = await p.$$eval('.fm-bloque[data-i="1"] [data-elige]', b => b.map(x => x.dataset.task));
  revisa('[fc-002] Ver más: primero el Reto de la semana, luego los demás', grupos[0] === 'Del Reto 1V1' && grupos.at(-1) === 'Otros', JSON.stringify(grupos));
  revisa('[fc-002] Ver más no repite las 3 ya mostradas y deja sustituir', resto.length === 33 && !resto.some(t => mostradas.includes(t)) && resto[0] === ['t05', 't06', 't07', 't08'].find(t => !mostradas.includes(t)), JSON.stringify(resto.slice(0, 3)));
  await p.click(`.fm-bloque[data-i="1"] [data-elige][data-task="${resto.at(-1)}"]`);
  revisa('[fc-002] el profe puede elegir una de otro Reto', /Partido sin Pausa|Protege la Casa|Gana Terreno/.test(await p.textContent('.fm-bloque[data-i="1"] .fm-elegida')), await p.textContent('.fm-bloque[data-i="1"] .fm-elegida'));
  await cabe(p, 'ver más');
  await p.close();
}

{ // Recursos del Futbolista y Observación de Dirección (PROP-FC-002, h76/h77, 09/11/2026)
  const p = await abre({ direccion: true, pasada: true });
  await p.waitForSelector('#fmTabs', { timeout: 6000 });
  await p.click('[data-tab="banco"]');
  await p.click('[data-carta="t10"]');
  await p.waitForSelector('#fmRecursos');
  revisa('[recursos] Dirección ve la sugerida con Aprobar y Descartar', /Conducción/.test(await p.textContent('#fmRecursos')) && /sugerido/.test(await p.textContent('#fmRecursos'))
    && !!(await p.$('#fmRecursos [data-rec-accion="aprobada"]')) && !!(await p.$('#fmRecursos [data-rec-accion="descartada"]')), await p.textContent('#fmRecursos'));
  await p.click('#fmRecursos [data-rec-accion="aprobada"]');
  await p.waitForFunction(() => !/sugerido/.test(document.querySelector('#fmRecursos')?.textContent || ''));
  const ap = (await llamadas(p, 'v2_set_task_resource'))[0]?.prm;
  revisa('[recursos] Aprobar manda la etiqueta como aprobada', ap?.task_id === 't10' && ap.resource_code === 'conduccion' && ap.relevance === 'principal' && ap.status === 'aprobada', JSON.stringify(ap));
  await p.click('#fmRecursos [data-rec-agregar]');
  const grupos = await p.$$eval('#fmRecursos > .fm-recos-grupo', g => g.map(x => x.textContent));
  revisa('[recursos] al agregar, primero las familias que el mapa liga al Reto (Jugar juntos)', grupos.join('|') === 'Pase y recepción|Ubicación y apoyo|Reinicios', JSON.stringify(grupos));
  revisa('[recursos] no ofrece otra vez el que ya tiene', !(await p.$('#fmRecursos [data-rec-elige="conduccion"]')));
  await p.click('#fmRecursos [data-rec-elige="pared"]');
  await p.click('#fmRecursos [data-rec-accion="aprobada"][data-rel="complementaria"]');
  await p.waitForFunction(() => /Pared/.test(document.querySelector('#fmRecursos')?.textContent || ''));
  const ag = (await llamadas(p, 'v2_set_task_resource'))[1]?.prm;
  revisa('[recursos] agrega Pared como complementario', ag?.resource_code === 'pared' && ag.relevance === 'complementaria' && ag.status === 'aprobada', JSON.stringify(ag));
  await cabe(p, 'recursos');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-recursos.png' });
  await p.click('#fmHoja [data-cerrar]');
  await p.click('[data-banco="baby"]');
  await p.click('[data-carta="bB01"]');
  revisa('[recursos] las tareas Baby no llevan recursos (sus 4 mundos)', !(await p.$('#fmRecursos')));
  await p.click('#fmHoja [data-cerrar]');
  // Observación: sólo en una sesión que ya pasó.
  await p.click('[data-tab="sesiones"]');
  await p.click('[data-vista="tarjetas"]').catch(() => {});
  await p.click('.fm-ses3-cab[data-ses="p1"]');
  await p.waitForSelector('#fmObservar');
  await p.click('#fmObservar');
  await p.waitForSelector('.fm-obs-fila');
  revisa('[observar] los 5 puntos con Sí / A veces / Todavía no', JSON.stringify(await p.$$eval('.fm-obs-fila > b', b => b.map(x => x.textContent))) === '["Aprendizaje","Participación","Seguridad","Adaptación","Convivencia"]'
    && (await p.$$('.fm-obs-ops button')).length === 15);
  await p.click('#fmObsGuardar');
  revisa('[observar] vacía no se guarda', /Marca al menos un punto/.test(await p.textContent('#fmObsFalta')) && !(await llamadas(p, 'v2_add_session_observation')).length);
  await p.click('[data-obs="aprendizaje"][data-v="a_veces"]');
  await p.click('[data-obs="seguridad"][data-v="si"]');
  await p.fill('#fmObsNota', 'Faltó acelerar después del engaño');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-observar.png' });
  await p.click('#fmObsGuardar');
  await p.waitForSelector('#fmHoja', { state: 'hidden' });
  const ob = (await llamadas(p, 'v2_add_session_observation'))[0]?.prm;
  revisa('[observar] guarda los puntos marcados y la nota, sin calificar niños', ob?.session_id === 'p1' && JSON.stringify(ob.checklist) === '{"aprendizaje":"a_veces","seguridad":"si"}' && ob.note === 'Faltó acelerar después del engaño', JSON.stringify(ob));
  revisa('[observar] una sesión que no ha pasado no ofrece Observar', await (async () => { await p.click('.fm-ses3-cab[data-ses="s2"]'); await p.waitForSelector('#fmHoja:not(.hidden)'); const no = !(await p.$('#fmObservar')); await p.click('#fmHoja [data-cerrar]'); return no; })());
  await p.close();
}
{ // El Formador: sólo recursos aprobados, y lee la observación de Dirección en su sesión.
  const p = await abre({ direccion: false, pasada: true });
  await p.waitForSelector('.fm-game h1', { timeout: 6000 });
  await p.click('[data-tab="banco"]');
  await p.click('[data-carta="t10"]');
  revisa('[formador] no ve recursos sugeridos ni botones de Dirección', !(await p.$('#fmRecursos')) || !/Conducción/.test(await p.textContent('#fmRecursos')));
  await p.click('#fmHoja [data-cerrar]');
  await p.click('[data-carta="t12"]');
  revisa('[formador] ve el aprobado, sin poder decidir', /Conducción/.test(await p.textContent('#fmRecursos')) && /Principal/.test(await p.textContent('#fmRecursos')) && !(await p.$('#fmRecursos [data-rec-accion]')) && !(await p.$('[data-rec-agregar]')));
  await p.click('#fmHoja [data-cerrar]');
  await p.evaluate(() => window.__fakeSupabase.rpc('v2_add_session_observation', { session_id: 'p1', checklist: { convivencia: 'todavia_no' }, note: 'Hubo burlas al portero' }));
  await p.click('[data-tab="sesiones"]');
  await p.click('.fm-ses3-cab[data-ses="p1"]');
  await p.waitForSelector('.fm-obs-leida', { timeout: 4000 }).catch(() => {});
  revisa('[formador] lee la observación de Dirección en su sesión', /Convivencia: Todavía no/.test(await p.textContent('#fmHojaCuerpo')) && /Hubo burlas al portero/.test(await p.textContent('#fmHojaCuerpo')) && /Brandon/.test(await p.textContent('#fmHojaCuerpo')), (await p.textContent('#fmHojaCuerpo')).slice(0, 200));
  revisa('[formador] no puede observar (eso es de Dirección)', !(await p.$('#fmObservar')));
  await p.close();
}

{ // Parches (h78/h80, 09/11/2026): "Campeones, para toda la categoría y desmarcamos quién no".
  const p = await abre({ direccion: true });
  await p.waitForSelector('#fmTabs [data-tab="mas"]', { timeout: 6000 });
  await p.click('#fmTabs [data-tab="mas"]');
  revisa('[más] Dirección: Convivencia, Parches y Práctica en Más (sin Bono)', !!(await p.$('#fmVista [data-tab="convivencia"]')) && !!(await p.$('[data-parches]')) && !!(await p.$('#fmVista [data-practica]')) && !(await p.$('#fmVista [data-tab="bono"]')));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-mas.png' });
  await p.click('[data-parches]');
  await p.waitForSelector('#parHoja #parCat');
  revisa('[parches] dos parches: Campeón (con su arte) e Iniciación', (await p.$$('#parHoja [data-par-code]')).length === 2 && /campeon-azul-sin-numero\.png/.test(await p.getAttribute('#parHoja [data-par-code="campeones"] img', 'src') || ''));
  await p.click('.par-campo .tos-op[data-op="c12"]');
  await p.waitForSelector('#parHoja [data-par-j="j1"]');
  revisa('[parches] toda la categoría sale marcada', await p.isChecked('[data-par-j="j1"]') && await p.isChecked('[data-par-j="j2"]'));
  await p.fill('#parMotivo', 'Copa León 2026');
  await p.click('[data-par-j="j2"]');
  await p.click('#parGuardar');
  await p.waitForSelector('#parHoja .par-hecho', { timeout: 5000 });
  const aw = await llamadas(p, 'v2_award_patch');
  revisa('[parches] registra sólo a los marcados y no repite a quien ya lo tiene', aw.length === 1 && aw[0].prm.player_id === 'j1' && aw[0].prm.code === 'campeones' && aw[0].prm.award.reason === 'Copa León 2026' && aw[0].prm.award.categoryId === 'c12', JSON.stringify(aw.map(x => x.prm)));
  revisa('[parches] dice cuántos y deja la lista Por entregar', /1 parche registrado/.test(await p.textContent('#parHoja .par-hecho')) && !!(await p.$('[data-par-entrega="aw-j1"]')));
  revisa('[parches] dice qué número lleva el parche de cada quien (su primer título: 1)', /Parche con el 1/.test(await p.textContent('#parHoja .par-jug')) && (await p.textContent('#parHoja .par-jug .par-num')) === '1');
  await p.click('[data-par-entrega="aw-j1"]');
  await p.waitForTimeout(200);
  revisa('[parches] palomear lo marca entregado', (await llamadas(p, 'v2_mark_patch_delivered')).some(x => x.prm.award_id === 'aw-j1'));
  await cabe(p, 'parches');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-parches.png' });
  await p.click('#parHoja .par-primario');
  revisa('[parches] Listo cierra la hoja', !(await p.$('#parHoja')));
  // Iniciación: Baby o Tanner; la categoría Baby arranca en Baby.
  await p.click('[data-parches]');
  await p.waitForSelector('#parHoja #parCat');
  await p.click('#parHoja [data-par-code="iniciacion"]');
  await p.click('.par-campo .tos-op[data-op="c12"]');
  await p.waitForSelector('#parHoja [data-par-var]');
  revisa('[parches] Iniciación pide versión Baby o Tanner (T12 arranca en Tanner) y no pide motivo', (await p.getAttribute('[data-par-var="tanner"]', 'aria-checked')) === 'true' && !(await p.$('#parMotivo')));
  await p.close();
}
{ // El Formador no ve el botón de parches.
  const p = await abre({ direccion: false });
  await p.waitForSelector('.fm-game h1', { timeout: 6000 });
  await p.click('#fmTabs [data-tab="mas"]');
  await p.waitForSelector('.fm-mas-grid');
  revisa('[parches] el Formador no registra parches', !(await p.$('[data-parches]')));
  await p.close();
}

{ // Convivencia (h81, 09/11/2026): Formador acepta su código, explica en 60 seg y reporta.
  const p = await abre({ direccion: false });
  await p.waitForSelector('.fm-game h1', { timeout: 6000 });
  await p.click('#fmTabs [data-tab="mas"]');
  await p.click('#fmVista [data-tab="convivencia"]');
  await p.waitForSelector('.cv-hero');
  revisa('[convivencia] el lema y "Reportar algo"', /Respetamos\. Competimos\. Nos cuidamos\./.test(await p.textContent('.cv-hero h1')) && !!(await p.$('[data-cv-reportar]')));
  revisa('[convivencia] el Formador no ve casos ajenos ni el staff', !(await p.$('[data-cv-staff]')) && /Mis reportes/.test(await p.textContent('#fmVista')) && !/Familias:/.test(await p.textContent('#fmVista')));
  await p.click('[data-cv-codigo]');
  await p.waitForSelector('#cvAcepto');
  await p.click('#cvAcepto');
  await p.waitForSelector('.cv-ok-linea', { timeout: 4000 });
  revisa('[convivencia] acepta su código y queda la constancia', (await llamadas(p, 'v2_accept_staff_code')).some(x => x.prm.code === 'codigo_formador') && /Aceptaste el Código/.test(await p.textContent('.cv-ok-linea')));
  revisa('[convivencia] dice qué categoría aún no se explica', /Aún no se explica/.test(await p.textContent('.cv-cats')));
  await p.click('[data-cv-explicar="c6"]');
  await p.waitForSelector('.cv-60');
  revisa('[convivencia] el texto oficial de 60 segundos', /Compitamos fuerte, pero cuidándonos/.test(await p.textContent('.cv-60')));
  await p.click('#cvExplicado');
  await p.waitForTimeout(200);
  revisa('[convivencia] "Ya se los expliqué" registra la categoría', (await llamadas(p, 'v2_record_code_explanation')).some(x => x.prm.category_id === 'c6'));
  await p.click('[data-cv-reportar]');
  await p.waitForSelector('#cvEnviar');
  revisa('[reporte] no deja enviar sin nivel', await p.isDisabled('#cvEnviar'));
  await p.click('[data-cv-nivel="urgente"]');
  revisa('[reporte] urgente muestra qué hacer primero y va a Presidencia', await p.isVisible('#cvUrgente') && /Presidencia/.test(await p.textContent('#cvEnviar')));
  await p.click('[data-cv-nivel="menor"]');
  revisa('[reporte] menor va a Dirección Deportiva', !(await p.isVisible('#cvUrgente')) && /Dirección Deportiva/.test(await p.textContent('#cvEnviar')));
  await p.click('.cv-campo .tos-op[data-op="c6"]');
  revisa('[app] el interruptor del reporte tiene su forma', await p.$eval('#cvStaff', x => x.offsetWidth === 52 && x.offsetHeight === 32));
  await p.fill('#cvQue', 'Se burló de un compañero que falló el pase.');
  await p.fill('#cvAccion', 'Detuve el juego y hablé con él.');
  await cabe(p, 'reporte');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-reporte.png' });
  await p.click('#cvEnviar');
  await p.waitForTimeout(300);
  const rep = await llamadas(p, 'v2_report_incident');
  revisa('[reporte] manda hechos, acción, nivel y categoría', rep.length === 1 && rep[0].prm.incident.level === 'menor' && rep[0].prm.incident.categoryId === 'c6' && /burló/.test(rep[0].prm.incident.whatHappened) && !(await p.$('#cvHoja')), JSON.stringify(rep.map(x => x.prm)));
  await cabe(p, 'convivencia');
  await p.close();
}
{ // Dirección: casos, familias y staff; un caso grave lo resuelve Presidencia.
  const p = await abre({ direccion: true, url: '?tab=convivencia' });
  await p.waitForSelector('.cv-hero', { timeout: 6000 });
  revisa('[convivencia] ?tab=convivencia abre directo (el aviso push), dentro de Más', (await p.getAttribute('#fmTabs [data-tab="mas"]', 'aria-selected')) === 'true');
  revisa('[convivencia] Dirección ve familias firmadas y el staff', /Familias: 4\/15 firmaron/.test(await p.textContent('.cv-cats')) && /1\/2 aceptaron/.test(await p.textContent('[data-cv-staff]')));
  await p.click('[data-cv-caso="i1"]');
  await p.waitForSelector('#cvHoja .cv-dl');
  const tipos = await p.$$eval('#cvHoja [data-cv-tipo]', b => b.map(x => x.dataset.cvTipo));
  revisa('[caso] Dirección da seguimiento pero no resuelve un grave', JSON.stringify(tipos) === '["seguimiento","aviso_familia"]' && /lo resuelve Presidencia/.test(await p.textContent('#cvHoja')), JSON.stringify(tipos));
  await p.click('[data-cv-tipo="aviso_familia"]');
  await p.fill('#cvNota', 'Llamé a la mamá el domingo.');
  await p.click('#cvGuardaNota');
  await p.waitForTimeout(200);
  revisa('[caso] guarda el aviso a la familia', (await llamadas(p, 'v2_incident_entry')).some(x => x.prm.kind === 'aviso_familia' && x.prm.incident_id === 'i1'));
  await p.click('#fmTabs [data-tab="mas"]');
  await p.waitForSelector('.fm-mas-grid');
  revisa('[bono] Dirección no ve el Bono', !(await p.$('[data-tab="bono"]')));
  await p.close();
}
{ // Presidencia: resuelve el grave y decide el Bono Tanner OS del mes.
  const p = await abre({ direccion: true, presidencia: true, url: '?tab=bono' });
  await p.waitForSelector('.cv-bonos', { timeout: 6000 });
  revisa('[bono] por Formador: % y semanas a tiempo', /75%/.test(await p.textContent('[data-cv-persona="u2"]')) && /3\/4 semanas a tiempo/.test(await p.textContent('[data-cv-persona="u2"]')));
  revisa('[bono] lo ya decidido dice quién y cuándo', /Aprobado · Mich/.test(await p.textContent('[data-cv-persona="u3"]')));
  await p.click('[data-cv-persona="u2"] [data-cv-dec="no_aprobado"]');
  await p.waitForSelector('#cvDecide');
  await p.fill('#cvNotaBono', 'Una semana tarde sin aviso');
  await p.click('#cvDecide');
  await p.waitForTimeout(300);
  const dec = await llamadas(p, 'v2_decide_bonus');
  revisa('[bono] Presidencia decide a mano con nota', dec.length === 1 && dec[0].prm.decision === 'no_aprobado' && dec[0].prm.user_id === 'u2' && dec[0].prm.month === '2026-11-01' && /tarde/.test(dec[0].prm.note), JSON.stringify(dec.map(x => x.prm)));
  await cabe(p, 'bono');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-bono.png' });
  await p.click('#fmTabs [data-tab="mas"]');
  revisa('[bono] Presidencia ve el Bono en Más', !!(await p.$('#fmVista [data-tab="bono"]')));
  await p.click('#fmVista [data-tab="convivencia"]');
  await p.waitForSelector('[data-cv-caso="i1"]');
  await p.click('[data-cv-caso="i1"]');
  await p.waitForSelector('#cvHoja .cv-dl');
  revisa('[caso] Presidencia sí puede resolver el grave', !!(await p.$('#cvHoja [data-cv-tipo="resolucion"]')));
  await p.close();
}

{ // Dirección (h117): la Semana Tanner ya viene armada; 1 toque publica, 2 toques cambian.
  const p = await abre({ direccion: true });
  await p.waitForSelector('.fm-cat3', { timeout: 6000 });
  revisa('[dirección] abre en Planear; pestañas: Planear, Sesiones, Jugadas, Más', (await p.textContent('#fmTabs .activa')) === 'Planear'
    && JSON.stringify(await p.$$eval('#fmTabs button', b => b.map(x => x.textContent))) === '["Planear","Sesiones","Jugadas","Más"]');
  revisa('[dirección] ya no hay lista de 5 pasos ni hoja de Revisar', !(await p.$('.fm-pasos')) && !(await p.$('#fmRevisar')));
  revisa('[propuesta] el título dice cuántos Retos están listos', (await p.textContent('.fm-game h1')) === '3 Retos listos para publicar', await p.textContent('.fm-game h1'));
  const card = async id => (await p.textContent(`[data-catcard="${id}"]`)).replace(/\s+/g, ' ');
  revisa('[propuesta] Baby trae su mundo que sigue con su conducta, marcado Sugerida', /Sugerida/.test(await card('cb')) && /Movimiento/.test(await card('cb')) && /Queremos ver: Que corran, frenen y cambien de dirección jugando/.test(await card('cb')), await card('cb'));
  revisa('[propuesta] T6 trae el primer Reto con su conducta', /Balón/.test(await card('c6')) && /Que lleven, paren y pasen la pelota con control/.test(await card('c6')), await card('c6'));
  revisa('[propuesta] lo publicado se respeta', /Publicada/.test(await card('c10')) && /Gol/.test(await card('c10')));
  revisa('[juego] barra de avance por categoría y reloj del límite', JSON.stringify(await p.$$eval('.fm-xp i', i => i.map(x => x.className))) === '["lista","lista","ok","lista"]' && !!(await p.$('.fm-game .fm-reloj-chip')));
  revisa('[juego] un solo botón principal: Publicar semana (3)', (await p.textContent('#fmPublicarTodo')).trim() === 'Publicar semana (3)', await p.textContent('#fmPublicarTodo'));
  const pies = await p.$$eval('.fm-cat3-pie', s => s.map(x => x.textContent));
  revisa('[dirección] cada categoría dice cómo va su Formador', /1\/2 sesiones listas/.test(pies[1]) && /Sin Formador asignado/.test(pies[2]) && /3\/3/.test(pies[3]), JSON.stringify(pies));
  revisa('[trazabilidad] la tarjeta dice quién la tocó al último', /Último cambio: Mich/.test(pies[2]), pies[2]);
  const club = ((await p.textContent('.fm-club').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[fase D] Dirección ve lo que pasa en el club esa semana', /Esta semana en el club/.test(club) && /Copa de prueba/.test(club) && /T10/.test(club) && /Posada de prueba/.test(club) && /Todo el club/.test(club) && /No hay entrenamiento/.test(club), club);
  revisa('[fase D] cada categoría dice qué días le tocan', /Evento: mar 8 (de )?dic/i.test(await card('c10')) && /Sin entreno: sáb 12 (de )?dic/i.test(await card('c10')) && /Sin entreno: sáb 12 (de )?dic/i.test(await card('c6')) && !/Evento:/.test(await card('c6')), await card('c10') + ' | ' + await card('c6'));
  await cabe(p, 'dirección');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-direccion.png', fullPage: true });
  await p.click('.fm-game [data-guiado]');
  await p.waitForSelector('.fm-guia-ops');
  revisa('[guiado dirección] paso 1 de 4: Baby, con su mundo sugerido primero', (await p.textContent('.fm-guia-top span')) === 'PASO 1 DE 4' && /Baby/.test(await p.textContent('.fm-guia-cab')) && /Movimiento/.test(await p.textContent('.fm-guia-op >> nth=0')) && /Sugerido/.test(await p.textContent('.fm-guia-op >> nth=0')));
  for (let k = 0; k < 4; k++) { await p.click('.fm-guia-op >> nth=0'); }
  await p.waitForSelector('.fm-guia-fin');
  revisa('[guiado dirección] termina en Publicar semana (3) sin haber guardado nada', /Publicar semana \(3\)/.test(await p.textContent('.fm-guia-fin [data-fin]')) && (await p.textContent('#fmPublicarTodo')).trim() === 'Publicar semana (3)');
  await p.click('#fmHoja [data-cerrar]');
  // Baby: sus 4 mundos y su guía.
  await p.click('[data-catcard="cb"]');
  await p.waitForSelector('.fm-grid-retos');
  const babyOps = await p.$$eval('[data-reto]', b => b.map(x => x.dataset.reto));
  revisa('[dirección] Baby elige entre los 4 mundos, nunca los 9 Retos', JSON.stringify(babyOps) === '["movimiento","balon","juego","convivencia"]', JSON.stringify(babyOps));
  revisa('[dirección] cada mundo se reconoce: ícono, color y su frase de siempre', await p.$$eval('.fm-grid-retos [data-reto]', b => b.every(x => x.querySelector('.fm-mico svg') && x.querySelector('small').textContent.length > 5)));
  revisa('[hoja] el mundo propuesto viene marcado', (await p.getAttribute('[data-reto="movimiento"]', 'aria-checked')) === 'true');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-mundos-baby.png' });
  await p.click('#fmHojaCuerpo .fm-tip > summary');
  const tipBaby = await p.$eval('#fmHojaCuerpo .fm-tip', d => d.innerText);
  revisa('[dirección] Baby tiene su guía: qué buscamos, tres pasos y cómo sé que aprendió', /QUÉ BUSCAMOS\s+Aprendo a correr, frenar, saltar/.test(tipBaby) && /Corro\s*→\s*Freno\s*→\s*Cambio de camino/.test(tipBaby) && /CÓMO SÉ QUE APRENDIÓ/.test(tipBaby), tipBaby.slice(0, 300));
  revisa('[dirección] la guía Baby no habla de errores ni de los 9 Retos', !/ERROR MÁS COMÚN|EJERCICIOS QUE PUEDO USAR|CÓMO LO AYUDO/.test(tipBaby));
  revisa('[dirección] Baby no tiene secundario', (await p.$('#fmSec')) === null);
  // 2 toques: tocar la categoría y tocar otro mundo. La conducta cambia sola.
  await p.click('[data-reto="balon"]');
  await p.waitForSelector('#fmHoja', { state: 'hidden' });
  revisa('[2 toques] otro mundo y queda, con su conducta sugerida', /Balón/.test(await card('cb')) && /Que lleven su pelota cerca/.test(await card('cb')) && /Sin publicar/.test(await card('cb')), await card('cb'));
  // T6: 1V1 de dos toques y luego un secundario.
  await p.click('[data-catcard="c6"]');
  await p.waitForSelector('.fm-grid-retos');
  revisa('[dirección] T6 elige entre los 9 Retos', (await p.$$('[data-reto]')).length === 9);
  await p.click('[data-reto="1v1"]');
  await p.waitForSelector('#fmHoja', { state: 'hidden' });
  revisa('[2 toques] 1V1 llega con "Que se atrevan a encarar"', /Que se atrevan a encarar/.test(await card('c6')), await card('c6'));
  await p.click('[data-catcard="c6"]');
  await p.waitForSelector('#fmConducta');
  await p.click('#fmHojaCuerpo details.fm-mas > summary >> nth=0');
  const secs = await p.$$eval('#fmSec option', o => o.map(x => x.value));
  revisa('[dirección] el secundario no ofrece el mismo Reto', !secs.includes('1v1') && secs.length === 9, JSON.stringify(secs));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-secundario.png' });
  await p.click('#fmHojaCuerpo .tos-op[data-op="avanzar"]'); await p.click('#fmGuardaReto');
  // Editar la publicada: ve el historial y la corrige.
  await p.click('[data-catcard="c10"]');
  await p.waitForSelector('#fmHistoria li', { state: 'attached' });
  const hist = await p.$eval('#fmHistoria', d => d.textContent);
  revisa('[trazabilidad] el historial dice quién, qué hizo y el antes', /Mich/.test(hist) && /la cambió/.test(hist) && /Antes: Gol · “hola”/.test(hist) && /Brandon/.test(hist) && /la publicó/.test(hist), hist);
  await p.fill('#fmConducta', 'Que tiren a portería'); await p.click('#fmGuardaReto');
  revisa('[editar] la corregida dice "Cambio sin publicar"', /Cambio sin publicar/.test(await card('c10')));
  // 1 toque: publicar todo.
  revisa('[publicar] el botón cuenta lo que se publica', (await p.textContent('#fmPublicarTodo')).trim() === 'Publicar semana (4)', await p.textContent('#fmPublicarTodo'));
  await p.click('#fmPublicarTodo');
  await p.waitForSelector('.fm-festejo h2');
  const pub = (await llamadas(p, 'v2_save_training_weeks'))[0].prm;
  const por = Object.fromEntries(pub.weeks.map(w => [w.categoryId, w]));
  revisa('[publicar] un toque publica lo propuesto, lo cambiado y lo corregido', pub.publish === true && por.cb?.primary === 'balon' && /Que lleven su pelota cerca/.test(por.cb?.behavior)
    && por.c6?.primary === '1v1' && por.c6?.secondary === 'avanzar' && por.c6?.behavior === 'Que se atrevan a encarar' && por.c10?.behavior === 'Que tiren a portería'
    && por.c12?.primary === 'balon' && /Que lleven, paren/.test(por.c12?.behavior) && pub.weeks.every(w => w.weekStart === '2026-12-07'), JSON.stringify(pub));
  revisa('[festejo] "¡Semana publicada!"', (await p.textContent('.fm-festejo h2')) === '¡Semana publicada!');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-publicada.png' });
  await p.click('.fm-festejo');
  // Plan del mes: el mismo lugar, otra vista.
  {
    const antes = (await llamadas(p, 'v2_save_training_weeks')).length;
    await p.click('[data-modo-plan="mes"]');
    await p.waitForSelector('.fm-mes-cat .fm-mes-sem');
    if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-plan-mes.png', fullPage: true });
    const mes = await p.evaluate(() => ({ cats: document.querySelectorAll('.fm-mes-cat').length, sel: document.querySelectorAll('.fm-mes-cat .fm-mes-sem').length,
      libres: document.querySelectorAll('.fm-mes-cat .fm-mes-sem:not([disabled])').length, boton: document.getElementById('fmPublicarMes')?.textContent.trim(),
      ancho: document.documentElement.scrollWidth <= window.innerWidth + 1 }));
    const clubMes = ((await p.textContent('.fm-club').catch(() => '')) || '').replace(/\s+/g, ' ');
    revisa('[fase D] el Plan del mes también dice qué pasa en el club', /En estas 4 semanas en el club/.test(clubMes) && /Posada de prueba/.test(clubMes) && !!(await p.$('.fm-mes-cat .fm-cat3-imp')), clubMes);
    revisa('[mes] cada categoría con sus 4 semanas, sin salir de Planear', mes.cats === 4 && mes.sel === 16, JSON.stringify(mes));
    revisa('[mes] el botón dice cuántas semanas publica y cabe en 390px', new RegExp(`Publicar ${mes.libres} semanas`).test(mes.boton || '') && mes.libres > 0 && mes.ancho, JSON.stringify(mes));
    await p.click('.fm-mes-sem[data-mes-cat="c6"]:not([disabled]) >> nth=0');
    await p.waitForSelector('[data-mes-reto="gol"]');
    if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-mes-reto.png' });
    await p.click('[data-mes-reto="gol"]');
    revisa('[mes] tocar una semana abre los Retos y uno queda con un toque', /Gol/.test(await p.textContent('.fm-mes-cat [data-mes-cat="c6"]:not([disabled]) >> nth=0')));
    await p.click('#fmPublicarMes');
    await p.waitForFunction(n => window.__llamadas.filter(x => x.n === 'v2_save_training_weeks').length > n, antes);
    const pm = (await llamadas(p, 'v2_save_training_weeks')).at(-1).prm;
    revisa('[mes] publica todas las semanas abiertas, cada una con su lunes, su Reto y su conducta', pm.publish === true && pm.weeks.length === mes.libres && pm.weeks.some(w => w.primary === 'gol' && /remate/.test(w.behavior))
      && new Set(pm.weeks.map(w => w.weekStart)).size === 4 && pm.weeks.every(w => w.primary && w.behavior && new Date(w.weekStart + 'T12:00:00Z').getUTCDay() === 1), JSON.stringify(pm).slice(0, 400));
    await p.waitForSelector('.fm-festejo h2');
    revisa('[festejo] "¡Mes publicado!"', (await p.textContent('.fm-festejo h2')) === '¡Mes publicado!');
    await p.click('.fm-festejo');
    await p.click('[data-modo-plan="semana"]');
  }
  // Quitar con confirmación: dentro de la hoja, no en la tarjeta.
  await p.click('[data-catcard="c10"]');
  await p.waitForSelector('#fmConducta');
  await p.click('#fmHojaCuerpo details.fm-mas >> nth=-1 >> summary');
  await p.click('[data-quitar="c10"]');
  await p.waitForSelector('.fm-motivo');
  const motivoTxt = (await p.textContent('.fm-motivo')).replace(/\s+/g, ' ');
  revisa('[quitar] pregunta el motivo con un toque y avisa que queda en el historial', /¿Por qué quitas el Reto de T10\?/.test(motivoTxt) && /historial/.test(motivoTxt) && /Vacaciones/.test(motivoTxt) && /Me equivoqué de Reto/.test(motivoTxt) && /Otro/.test(motivoTxt), motivoTxt);
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-quitar-motivo.png' });
  await p.click('[data-motivo="Vacaciones"]');
  await p.waitForFunction(() => window.__llamadas.some(x => x.n === 'v2_remove_training_week'));
  const q = (await llamadas(p, 'v2_remove_training_week'))[0].prm;
  revisa('[quitar] quita el Reto de esa categoría y esa semana, con su motivo', q.category_id === 'c10' && q.week_start === '2026-12-07' && q.reason === 'Vacaciones', JSON.stringify(q));
  await p.waitForSelector('.fm-cat3-quitada[data-catcard="c10"]', { timeout: 4000 }).catch(() => {});
  const quit = ((await p.textContent('.fm-cat3-quitada[data-catcard="c10"]').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[quitada] la tarjeta dice Quitada, quién, cuándo y por qué; no la vuelve a sugerir', /Quitada/.test(quit) && /Lo quitó Mich/.test(quit) && /Motivo: Vacaciones/.test(quit) && /Volver a ponerlo \(Gol\)/.test(quit) && !/Sugerida/.test(quit), quit);
  const conQuitada = (await p.textContent('#fmPublicarTodo').catch(() => '')).trim();
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-quitada.png' });
  await p.click('[data-volver="c10"]');
  await p.waitForSelector('.fm-cat3[data-catcard="c10"]:not(.fm-cat3-quitada)', { timeout: 3000 }).catch(() => {});
  const vuelta = ((await p.textContent('[data-catcard="c10"]').catch(() => '')) || '').replace(/\s+/g, ' ');
  const n = t => Number((String(t).match(/\((\d+)\)/) || [])[1] || 0);
  revisa('[quitada] "Volver a ponerlo" la regresa como Sugerida y ya cuenta para publicar', /Sugerida/.test(vuelta) && /Gol/.test(vuelta) && n((await p.textContent('#fmPublicarTodo')).trim()) === n(conQuitada) + 1, `${conQuitada} → ${vuelta}`);
  // Álbum de jugadas (13/10/2026): cartas por mundo y nivel.
  await p.click('[data-tab="banco"]');
  await p.waitForSelector('.fm-carta');
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-album.png' });
  revisa('[álbum] 36 cartas Tanner', (await p.$$('.fm-carta')).length === 36 && /36 jugadas · 9 mundos/.test(await p.textContent('.fm-album-hero h1')));
  await p.click('[data-banco="baby"]');
  revisa('[álbum] 24 cartas Baby con sus 4 mundos', (await p.$$('.fm-carta')).length === 24 && (await p.$$('[data-mundo]')).length === 5);
  await p.click('[data-banco="tanner"]');
  await p.click('[data-mundo="1v1"]');
  const nombres = await p.$$eval('.fm-carta b', h => h.map(x => x.textContent));
  revisa('[álbum] filtrar por mundo, de nivel 1 a 4', nombres.length === 4 && nombres.includes('Engaña y Sal') && nombres.includes('Duelos que dan Gol'), JSON.stringify(nombres));
  revisa('[álbum] cada mundo trae su ícono', await p.$$eval('.fm-mundos [data-mundo]:not([data-mundo=""])', bs => bs.length > 0 && bs.every(b => b.querySelector('.fm-mico svg'))));
  revisa('[álbum] cada carta lleva el ícono de su mundo', await p.$$eval('.fm-carta', c => c.every(x => x.querySelector('.fm-carta-banda .fm-mico svg path, .fm-carta-banda .fm-mico svg circle'))));
  revisa('[álbum] el mundo elegido se pinta arriba con su ícono', await p.isVisible('.fm-album-hero.con-mundo > .fm-mico'));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-mundo.png' });
  // Contraste medido en la pantalla real, mundo por mundo (texto 4.5:1, ícono 3:1).
  const medidas = [];
  for (const m of await p.$$eval('.fm-mundos [data-mundo]:not([data-mundo=""])', b => b.map(x => x.dataset.mundo))) {
    await p.click(`[data-mundo="${m}"]`);
    medidas.push({ m, ...(await p.evaluate(() => {
      const rgb = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      const luz = c => c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, k) => a + v * [.2126, .7152, .0722][k], 0);
      const cr = (a, b) => { const [x, y] = [luz(rgb(a)), luz(rgb(b))].sort((p, q) => q - p); return +((x + .05) / (y + .05)).toFixed(2); };
      const cs = s => getComputedStyle(document.querySelector(s));
      const banda = cs('.fm-carta-banda'), hero = cs('.fm-album-hero.con-mundo'), boton = cs('.fm-mundos button.activa'), mico = cs('.fm-mundos button.activa .fm-mico');
      return { banda: cr(banda.color, banda.backgroundColor), portada: cr(hero.color, hero.backgroundColor), botonActivo: cr(boton.color, boton.backgroundColor), icono: cr(mico.color, mico.backgroundColor) };
    })) });
  }
  revisa('[contraste] en pantalla, los 9 Retos: texto de banda, portada y botón activo 4.5:1 o más; ícono 3:1 o más', medidas.length === 9 && medidas.every(x => x.banda >= 4.5 && x.portada >= 4.5 && x.botonActivo >= 4.5 && x.icono >= 3), JSON.stringify(medidas));
  if (process.env.QA_CONTRASTE) console.log('CONTRASTE ' + JSON.stringify(medidas));
  await p.click('[data-mundo="1v1"]');
  const niveles = await p.$$eval('.fm-carta', c => c.map(x => x.querySelectorAll('.fm-nivel i.on').length));
  revisa('[álbum] cada carta dice su nivel con barras, ordenadas', JSON.stringify(niveles) === '[1,2,3,4]', JSON.stringify(niveles));
  await p.click('[data-nivel="2"]');
  revisa('[álbum] filtrar por nivel', (await p.$$('.fm-carta')).length === 1);
  await p.click('[data-nivel="0"]'); await p.click('[data-mundo=""]');
  await p.fill('#fmBusca', 'duelo');
  revisa('[álbum] buscar sin acentos ni mayúsculas, sin perder el teclado', (await p.$$('.fm-carta')).length >= 1 && await p.evaluate(() => document.activeElement?.id === 'fmBusca'));
  await p.fill('#fmBusca', '');
  await p.click('[data-mundo="balon"]');
  await p.click('.fm-carta >> nth=0');
  await p.waitForSelector('.fm-carta-grande');
  const carta = await p.textContent('.fm-carta-grande');
  revisa('[carta] misión, grito para los niños y cómo se juega', /Misión/.test(carta) && /Grito para los niños/.test(carta) && /Cómo se juega/.test(carta), carta.slice(0, 200));
  await p.click('[data-modo="facil"]');
  revisa('[carta] Modo fácil se despliega', await p.isVisible('[data-ver-modo="facil"]'));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-carta.png' });
  revisa('[carta] sin botones que no llevan a nada (video y foto, hasta que existan)', !(await p.$('[data-media]')) && !/Próximamente/.test(await p.textContent('#fmHoja')));
  await p.click('#fmAgregar');
  await p.waitForSelector('[data-va]');
  await p.click('[data-va="s2"]');
  await p.waitForSelector('.fm-bloque');
  const elegida = await p.textContent('.fm-bloque[data-i="1"] .fm-elegida').catch(() => '');
  revisa('[carta] "Agregar a mi sesión" la pone en la tarea libre', /Balón Vivo/.test(elegida), elegida);
  await p.click('[data-cerrar]');
  await cabe(p, 'banco');
  await p.close();
}

{ // Práctica guiada (13/10/2026): un ejemplo para aprender a planear, sin guardar nada.
  const p = await abre({ direccion: false, vacio: true });
  await p.waitForSelector('.fm-practica-card', { timeout: 6000 });
  const card = await p.textContent('.fm-practica-card');
  revisa('[práctica] sin sesiones dice cuándo arranca y ofrece practicar', /Formación arranca el 14 de diciembre/.test(card) && /Practicar cómo se planea/.test(card), card.slice(0, 160));
  const acciones = await p.evaluate(() => (window.tosAccionesDePantalla || []).map(a => a.label));
  revisa('[botón +] Formación trae sus propias acciones', acciones.includes('Practicar cómo se planea') && acciones.includes('Álbum de jugadas'), JSON.stringify(acciones));
  await p.click('[data-practica]');
  await p.waitForSelector('.fm-pr-reto');
  revisa('[práctica] paso 1: el Reto de la semana', /PASO 1 DE 5/.test(await p.textContent('#fmHojaCuerpo')) && /1V1/i.test(await p.textContent('.fm-pr-reto')));
  revisa('[práctica] no dice "demo"', !/demo/i.test(await p.textContent('#fmHoja')));
  await p.click('[data-pr-sig]');
  revisa('[práctica] paso 2: las 3 partes y cuál eliges tú', (await p.$$('.fm-pr-partes > div')).length === 3 && /Esto eliges tú/.test(await p.textContent('.fm-pr-partes')));
  await p.click('[data-pr-sig]');
  revisa('[práctica] paso 3: 3 jugadas recomendadas', (await p.$$('[data-pr-tarea]')).length === 3);
  revisa('[práctica] no avanza sin elegir', await p.isDisabled('[data-pr-sig]'));
  await p.click('[data-pr-tarea] >> nth=0');
  const elegida = await p.textContent('[data-pr-tarea].activa b');
  await p.click('[data-pr-sig]');
  revisa('[práctica] paso 4: ajusta la jugada elegida', (await p.textContent('.fm-pregunta')) === elegida);
  await p.click('[data-pr-dif="facil"]');
  revisa('[práctica] dificultad con los nombres de PROP-FC-002: Más fácil, Base, Más difícil', (await p.$$eval('.fm-juego .fm-jbtn b', bs => bs.map(b => b.textContent).join('|'))) === 'Más fácil|Base|Más difícil');
  revisa('[práctica] el espacio es una canchita que se ve', (await p.$$('.fm-espacio .fm-ebtn svg')).length === 2);
  revisa('[práctica] el elegido queda marcado', await p.getAttribute('[data-pr-dif="facil"]', 'aria-checked') === 'true');
  revisa('[práctica] Más fácil explica qué cambia', /Más fácil:/.test(await p.textContent('.fm-modo')));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-juego.png' });
  await p.click('[data-pr-sig]');
  revisa('[práctica] paso 5: el resumen con su jugada', (await p.textContent('.fm-pr-resumen')).includes(elegida) && /Más fácil/.test(await p.textContent('.fm-pr-resumen')));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-practica.png' });
  await p.click('[data-pr-sig]');
  revisa('[práctica] termina con "¡Así se planea!"', /Así se planea/.test(await p.textContent('.fm-pr-fin')));
  const guardo = (await p.evaluate(() => window.__llamadas.filter(x => /save|close|publish|remove/.test(x.n)).length));
  revisa('[práctica] no guardó nada', guardo === 0, String(guardo));
  await p.click('#fmHojaPie [data-cerrar]');
  await cabe(p, 'práctica');
  await p.close();
}
{ // Con sesiones: sin avisos de más (h117); la práctica vive en Más.
  const p = await abre({ direccion: false });
  await p.waitForSelector('.fm-game h1', { timeout: 6000 });
  revisa('[práctica] con sesiones no estorba un aviso arriba', (await p.$('.fm-practica-banner')) === null);
  const acc = await p.evaluate(() => (window.tosAccionesDePantalla || []).map(a => a.label));
  revisa('[botón +] con pendientes, lo primero es planear su sesión', acc[0] === 'Planear mi sesión', JSON.stringify(acc));
  await p.close();
}

// h118 · Ciclo de 12 semanas: la sugerencia y las opciones respetan la regla.
{
  const w = n => { const d = new Date('2026-12-07T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 7 * n); return d.toISOString().slice(0, 10); };
  const hist = arr => arr.map((p, i) => ({ weekStart: w(arr.length - i), primary: p, status: 'published' }));
  const ciclo = { weekStart: '2026-12-07', categories: [
    { categoryId: 'cb', repetir: true, weeks: hist(['movimiento']) },
    { categoryId: 'c6', repetir: true, weeks: hist(['1v1', '1v1']) },
    { categoryId: 'c10', repetir: false, weeks: [] },
    { categoryId: 'c12', repetir: false, weeks: hist(['balon', '1v1', 'balon', 'jugar_juntos', 'balon']) }] };
  const p = await abre({ direccion: true, ciclo });
  await p.waitForSelector('.fm-cat3', { timeout: 6000 });
  const card = async id => (await p.textContent(`[data-catcard="${id}"]`)).replace(/\s+/g, ' ');
  revisa('[ciclo] Baby: la semana pasada salió «Todavía no» y se repite el mundo', /Movimiento/.test(await card('cb')) && /Se repite/.test(await card('cb')), await card('cb'));
  revisa('[ciclo] T6: 1V1 ya fue 2 semanas seguidas, sugiere el siguiente (Jugar juntos)', /Jugar juntos/.test(await card('c6')) && !/Se repite/.test(await card('c6')) && /Ciclo 1 · semana 3 de 12/.test(await card('c6')), await card('c6'));
  revisa('[ciclo] T12: sugiere el siguiente que no ha visto (Cancha)', /Cancha/i.test(await card('c12')) && /semana 6 de 12/.test(await card('c12')), await card('c12'));
  await p.click('[data-catcard="c12"]');
  await p.waitForSelector('.fm-grid-retos');
  const bal = await p.$eval('[data-reto="balon"]', b => ({ dis: b.disabled, t: b.textContent }));
  revisa('[ciclo] Balón bloqueado en T12: ya va 3 veces en el ciclo', bal.dis && /Ya va 3 veces/.test(bal.t), JSON.stringify(bal));
  revisa('[ciclo] la hoja dice en qué semana del ciclo va y la regla', /Ciclo 1 · semana 6 de 12\. Máximo 2 semanas seguidas y 3 veces por ciclo/.test(await p.textContent('.fm-ciclo-nota')));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-ciclo.png' });
  await p.click('#fmHoja [data-cerrar]');
  await p.click('[data-catcard="c6"]');
  await p.waitForSelector('.fm-grid-retos');
  const uno = await p.$eval('[data-reto="1v1"]', b => ({ dis: b.disabled, t: b.textContent }));
  revisa('[ciclo] 1V1 bloqueado en T6: serían 3 semanas seguidas', uno.dis && /Serían 3 semanas seguidas/.test(uno.t), JSON.stringify(uno));
  await p.click('#fmHoja [data-cerrar]');
  await p.click('.fm-game [data-guiado]');
  await p.waitForSelector('.fm-guia-ops');
  await p.click('.fm-guia-op >> nth=0');
  await p.waitForSelector('.fm-guia-ops');
  const ops = await p.$$eval('.fm-guia-op b', b => b.map(x => x.textContent));
  revisa('[ciclo] el Modo guiado sólo ofrece Retos que el ciclo permite', !ops.includes('1V1') && ops[0] === 'Jugar juntos', JSON.stringify(ops));
  const cab = ((await p.textContent('.fm-guia-cab').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[guiado] la categoría sale grande arriba, con su semana y cuántas van', /T6/.test(cab) && /Semana del/.test(cab) && /Categoría 2 de 4/.test(cab)
    && await p.$eval('.fm-guia-cab b', b => parseFloat(getComputedStyle(b).fontSize) >= 20).catch(() => false), cab);
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-guiado-cab.png' });
  await p.close();
}

revisa('sin errores de consola', errores.length === 0, errores.join('\n   '));
// Temporada (h145): Apertura y Clausura, la base, el tablero y el Centro de Control.
{
  const BOARD = { today: '2026-12-09',
    seasons: [{ id: 'sa', name: 'Clausura 2027', tipo: 'clausura', startsOn: '2027-01-04', endsOn: '2027-07-04' }, { id: 'sc', name: 'Apertura 2027', tipo: 'apertura', startsOn: '2027-07-05', endsOn: '2028-01-02' }],
    season: { id: 'sa', name: 'Clausura 2027', tipo: 'clausura', startsOn: '2027-01-04', endsOn: '2027-07-04', pausas: [], entreno: 24,
      base: { reto: ['gol','balon','1v1','jugar_juntos','gol','cancha','avanzar','1v1','defender','ventaja','reaccionar','gol','defender','reaccionar','jugar_juntos','avanzar','defender','cancha','balon','ventaja','1v1','gol','reaccionar','gol'],
              mundo_baby: ['movimiento','balon','juego','convivencia','movimiento','balon','convivencia','juego','movimiento','balon','convivencia','juego','juego','convivencia','balon','movimiento','convivencia','juego','balon','movimiento','convivencia','movimiento','balon','juego'] } },
    copas: [{ name: 'Copa Verano', startsOn: '2027-06-26' }],
    categories: [
      { categoryId: 'cb', name: 'Baby Tanner', stage: 'baby_3_4', usesChallenges: false, weeks: [] },
      { categoryId: 'c10', name: 'T10', stage: 't10', usesChallenges: true, weeks: [
        { weekStart: '2027-01-04', primary: 'gol', status: 'published', base: 'gol' },
        { weekStart: '2027-01-11', primary: '1v1', status: 'published', base: 'balon', reason: 'Ya lo dominan' }] }],
    control: { semanas: { hechas: 2, total: 48 }, retos: { vistos: 0, total: 9, mundosVistos: 0, mundosTotal: 4 }, sesiones: { conLista: 0, total: 0 },
      evaluaciones: { inicial: { desde: '2027-01-25', hasta: '2027-02-07' }, final: { desde: '2027-06-21', hasta: '2027-07-04' }, hechas: 0, tanners: 67 } } };
  const p = await abre({ direccion: true, url: '?tab=temporada', board: BOARD });
  await p.waitForSelector('[data-tp-fechas]'); await p.click('[data-tp-fechas]'); await p.waitForSelector('[data-tp-fechas-ok]');
  revisa('[app] "Guardar fechas" es un botón del club, no el gris del navegador', await p.$eval('[data-tp-fechas-ok]', b => getComputedStyle(b).borderStyle !== 'outset' && parseFloat(getComputedStyle(b).borderRadius) >= 12));
  await p.click('#fmHoja [data-cerrar]');
  await p.waitForSelector('.tp-tablero', { timeout: 6000 }).catch(() => {});
  const hero = ((await p.textContent('.tp-hero').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[temporada] enero–junio es el Clausura 2027: nombre, fechas y cuándo arranca, sin texto de más', /Clausura 2027/.test(hero) && /4 ene/.test(hero) && /Arranca el lunes/.test(hero) && !/Enamorar|Fechas y pausas/.test(hero), hero);
  await p.click('[data-tp-ayuda]');
  await p.waitForSelector('.tp-ayuda');
  const ay = (await p.textContent('#fmHojaCuerpo')).replace(/\s+/g, ' ');
  revisa('[temporada] el botón ? explica las vueltas, la copa, la base, las pausas y los colores', /Vuelta 1 · Enamorar/.test(ay) && /Vuelta 2 · Competir/.test(ay) && /Copa Verano/.test(ay) && /siempre con su motivo/.test(ay) && /se recorre/.test(ay) && /Cambió la base/.test(ay), ay);
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-temporada-ayuda.png' });
  await p.click('#fmHoja [data-cerrar]');
  revisa('[temporada] fechas y pausas es un botón de ícono', !!(await p.$('button.tp-ico[data-tp-fechas][aria-label="Fechas y pausas"]')));
  revisa('[temporada] Planear tiene Semana · Mes · Temporada', (await p.$$eval('[data-modo-plan]', b => b.map(x => x.textContent))).join('|') === 'Semana|Mes|Temporada'
    && await p.$eval('[data-modo-plan="temporada"]', b => b.classList.contains('activa')).catch(() => false));
  const kpis = await p.$$eval('.tp-kpi', k => k.map(x => x.textContent.replace(/\s+/g, ' ')));
  revisa('[temporada] Centro de Control con 4 tarjetas', kpis.length === 4 && /2\/48/.test(kpis[0]) && /0\/9/.test(kpis[1]) && /Inicial: 25 ene/.test(kpis[3]), JSON.stringify(kpis));
  await p.waitForSelector('.tp-ind-card', { timeout: 4000 }).catch(() => {});
  const ind = await p.$$eval('.tp-ind-card', k => k.map(x => x.textContent.replace(/\s+/g, ' ')));
  revisa('[se entrenó] Indicadores dice cuántas sesiones se impartieron', /¿Se entrenó\?/.test(ind[3]) && /16 de 20 sesiones impartidas · 80%/.test(ind[3]), JSON.stringify(ind[3]));
  revisa('[se entrenó] separa "no se entrenó" de "sin lista" y dice el motivo', /No se entrenó 2/.test(ind[3]) && /Sin lista 2/.test(ind[3]) && /Lluvia o cancha 2/.test(ind[3]));
  revisa('[indicadores] ¿Qué les funcionó? por Reto con su %', ind.length === 4 && /1V1.*75%.*8 sesiones/.test(ind[0]) && /25%/.test(ind[0]), JSON.stringify(ind[0]));
  revisa('[indicadores] cambios a la base: cuántos, por qué y si sirvió', /3 de 48 semanas/.test(ind[1]) && /Nos metieron muchos goles 2/.test(ind[1]) && /funcionó 75% · con la base 50%.*cambiar sí ayudó/.test(ind[1]), JSON.stringify(ind[1]));
  revisa('[indicadores] ¿Mejoraron? promedio del equipo por vertiente, sin nombres de niños', /Técnica.*\+0,6.*5 subieron/.test(ind[2]) && /Mentalidad.*-0,4/.test(ind[2]) && !/Gianluca|Mateo/.test(ind[2]), JSON.stringify(ind[2]));
  const filas = await p.$$eval('.tp-fila:not(.tp-cabeza)', f => f.map(x => x.querySelectorAll('.tp-c').length));
  revisa('[temporada] el tablero trae cada categoría con sus 26 semanas', filas.length === 2 && filas.every(n => n === 26), JSON.stringify(filas));
  const c11 = await p.$eval('[data-tp-cat="c10"][data-tp-w="2027-01-11"]', b => ({ c: b.className, a: b.getAttribute('aria-label') }));
  revisa('[temporada] la semana que cambió la base se marca', /cambio/.test(c11.c) && /cambió la base/.test(c11.a), JSON.stringify(c11));
  const proy = await p.$eval('[data-tp-cat="c10"][data-tp-w="2027-01-18"]', b => ({ c: b.className, a: b.getAttribute('aria-label') }));
  revisa('[temporada] lo que falta sale como base sin publicar, en su lugar (semana 3: 1V1)', /base/.test(proy.c) && /1V1/.test(proy.a), JSON.stringify(proy));
  const cierre = await p.$$eval('[data-tp-cat="cb"].cierre', b => b.map(x => x.getAttribute('aria-label')));
  revisa('[temporada] Baby cierra con Festival Baby (2 semanas)', cierre.length === 2 && cierre.every(a => /Festival Baby/.test(a)), JSON.stringify(cierre));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-temporada.png', fullPage: true });
  revisa('[temporada] nada se sale a 390px', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await p.click('[data-tp-publicar]');
  await p.waitForFunction(() => window.__llamadas.some(x => x.n === 'v2_publish_season_base'));
  const pb = (await llamadas(p, 'v2_publish_season_base'))[0].prm;
  await p.waitForFunction(() => !document.querySelector('[data-tp-publicar]'), null, { timeout: 4000 }).catch(() => {});
  revisa('[temporada] un toque publica la base de toda la temporada', pb.season_id === 'sa' && !(await p.$('[data-tp-publicar]')), JSON.stringify(pb));
  await p.click('[data-tp-cat="c10"][data-tp-w="2027-02-01"]');
  await p.waitForSelector('.tp-ops');
  await p.click('[data-tp-reto="defender"]');
  await p.waitForSelector('.tp-motivo:not([hidden])');
  const mot = (await p.textContent('.tp-motivo')).replace(/\s+/g, ' ');
  revisa('[temporada] cambiar el Reto de la base pregunta ¿por qué cambias?', /POR QUÉ CAMBIAS/i.test(mot) && /Nos metieron muchos goles/.test(mot), mot);
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-temporada-motivo.png' });
  await p.click('[data-tp-motivo="Nos metieron muchos goles"]');
  await p.waitForFunction(() => window.__llamadas.some(x => x.n === 'v2_week_change_reason'));
  const sv = (await llamadas(p, 'v2_save_training_weeks')).at(-1).prm, rz = (await llamadas(p, 'v2_week_change_reason'))[0].prm;
  revisa('[temporada] guarda el Reto nuevo publicado y su motivo', sv.publish === true && sv.weeks[0].primary === 'defender' && sv.weeks[0].weekStart === '2027-02-01' && sv.weeks[0].categoryId === 'c10'
    && rz.reason === 'Nos metieron muchos goles' && rz.week_start === '2027-02-01', JSON.stringify({ sv, rz }));
  // h157: la propuesta del profe se ve arriba y se aprueba con un toque.
  await p.waitForSelector('[data-tp-props]', { timeout: 4000 }).catch(() => {});
  const bp = ((await p.textContent('[data-tp-props]').catch(() => '')) || '').trim();
  const celdaProp = await p.$eval('[data-tp-cat="c10"][data-tp-w="2027-02-08"]', b => ({ c: b.className, a: b.getAttribute('aria-label') })).catch(() => ({}));
  revisa('[propuestas] Dirección ve "1 propuesta de tus profes" y la celda marcada', /1 propuesta de tus profes/.test(bp) && /propuesta/.test(celdaProp.c || '') && /propuesta de Sergio: Gol/.test(celdaProp.a || ''), JSON.stringify({ bp, celdaProp }));
  await p.click('[data-tp-props]');
  await p.waitForSelector('.tp-prop');
  const ph = (await p.textContent('.tp-prop')).replace(/\s+/g, ' ');
  revisa('[propuestas] la hoja dice quién propone, qué Reto y por qué', /PROPUESTA DE SERGIO/.test(ph) && /Cambiar a Gol/.test(ph) && /Motivo: Ya lo dominan/.test(ph) && !!(await p.$('[data-tp-aprobar]')), ph);
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-temporada-propuesta.png' });
  await p.click('[data-tp-aprobar]');
  await p.waitForFunction(() => window.__llamadas.some(x => x.n === 'v2_resolve_week_proposal'));
  const sv2 = (await llamadas(p, 'v2_save_training_weeks')).at(-1).prm, rz2 = (await llamadas(p, 'v2_week_change_reason')).at(-1).prm, rs = (await llamadas(p, 'v2_resolve_week_proposal'))[0].prm;
  revisa('[propuestas] aprobar cambia el Reto con el motivo del profe y cierra la propuesta', sv2.weeks[0].primary === 'gol' && sv2.weeks[0].weekStart === '2027-02-08'
    && rz2.reason === 'Ya lo dominan' && rs.approved === true && rs.category_id === 'c10', JSON.stringify({ sv2, rz2, rs }));
  await p.close();
  // Formador: lo ve igual, sin editar.
  const f = await abre({ direccion: false, url: '?tab=temporada', board: BOARD });
  await f.waitForSelector('.tp-tablero', { timeout: 6000 }).catch(() => {});
  revisa('[temporada] el Formador ve la temporada, sin publicar ni fechas, con su botón ?', !!(await f.$('.tp-tablero')) && !(await f.$('[data-tp-publicar]')) && !(await f.$('[data-tp-fechas]')) && !(await f.$('[data-modo-plan]')) && !!(await f.$('[data-tp-ayuda]')));
  await f.click('[data-tp-cat="c10"][data-tp-w="2027-01-11"]');
  await f.waitForSelector('.tp-hoja-cab');
  const fh = ((await f.textContent('#fmHojaCuerpo')) || '').replace(/\s+/g, ' ');
  revisa('[temporada] el Formador ve qué se entrena, por qué cambió y que lo decide Dirección', /1V1/.test(fh) && /La base decía Balón/.test(fh) && /Ya lo dominan/.test(fh) && /Lo decide Dirección/.test(fh) && !(await f.$('.tp-ops')), fh);
  await f.click('#fmHoja [data-cerrar]');
  // h157: en SU categoría (Baby) el profe propone otro Mundo con motivo.
  await f.click('[data-tp-cat="cb"][data-tp-w="2027-02-01"]');
  await f.waitForSelector('.tp-ops', { timeout: 3000 }).catch(() => {});
  const fp = ((await f.textContent('#fmHojaCuerpo')) || '').replace(/\s+/g, ' ');
  revisa('[propuestas] el profe de la categoría ve "Proponer otro Mundo"', /PROPONER OTRO MUNDO/.test(fp) && /Dirección Deportiva lo aprueba/.test(fp), fp.slice(0, 300));
  await f.click('[data-tp-reto]:not(.activa)');
  await f.waitForSelector('.tp-motivo:not([hidden])');
  await f.click('[data-tp-motivo="No les salió la semana pasada"]');
  await f.waitForFunction(() => window.__llamadas.some(x => x.n === 'v2_propose_week_change'));
  const pp = (await llamadas(f, 'v2_propose_week_change'))[0].prm;
  revisa('[propuestas] el profe propone (no cambia) con su motivo', pp.category_id === 'cb' && pp.week_start === '2027-02-01' && pp.reason === 'No les salió la semana pasada'
    && !(await llamadas(f, 'v2_save_training_weeks')).some(x => x.prm?.weeks?.[0]?.weekStart === '2027-02-01'), JSON.stringify(pp));
  await f.click('[data-tab="mas"]');
  await f.waitForSelector('.fm-mas-grid');
  revisa('[temporada] el Formador la encuentra en Más', /Temporada/.test(await f.textContent('.fm-mas-grid')));
  await f.close();
}
// Mis jugadores (h196, 28/12/2026): "estos son tus jugadores registrados, así
// como asignar a tu capitán y a tu subcapitán" y una nota rápida por niño.
{
  const plano = t => String(t || '').replace(/\s+/g, ' ');
  const f = await abre({ direccion: false });
  await f.waitForSelector('#fmTabs', { timeout: 6000 }).catch(() => {});
  revisa('[mis jugadores] el Formador lo tiene en la barra de abajo: Mi semana · Jugadores · Jugadas · Más',
    (await f.$$eval('#fmTabs [data-tab]', b => b.map(x => x.textContent.trim()).join('|'))) === 'Mi semana|Jugadores|Jugadas|Más');
  await f.click('#fmTabs [data-tab="jugadores"]');
  await f.waitForSelector('.fm-mj-lista');
  revisa('[mis jugadores] la pestaña Jugadores queda marcada, no Más', await f.$eval('#fmTabs [data-tab="jugadores"]', b => b.classList.contains('activa')) && !(await f.$eval('#fmTabs [data-tab="mas"]', b => b.classList.contains('activa'))));
  const txt = plano(await f.textContent('#fmVista'));
  revisa('[mis jugadores] su categoría, cuántos y la temporada', /T10 · 3 jugadores · Clausura 2027/.test(txt), txt.slice(0, 200));
  revisa('[mis jugadores] arriba quién es capitán y que falta el subcapitán', /Capitán\s*Damián López/.test(txt) && /Subcapitán\s*Elegir/.test(txt));
  revisa('[mis jugadores] el capitán lleva su C y la última nota se lee', (await f.$$('.fm-mj-lista .fm-mj-chip.capitan')).length === 1 && /Encaró sin miedo/.test(txt));
  revisa('[mis jugadores] un Formador con una categoría no ve pestañas de categorías', !(await f.$('.fm-mj-cats')));
  if (process.env.QA_FOTO) await f.screenshot({ path: process.env.QA_FOTO + '-jugadores.png' });
  await f.click('[data-mj-elige="subcapitan"]');
  await f.waitForSelector('[data-mj-pick="j2"]');
  if (process.env.QA_FOTO) await f.screenshot({ path: process.env.QA_FOTO + '-elige-cargo.png' });
  revisa('[mis jugadores] la tarjeta del subcapitán abre la lista y dice quién ya es capitán', /Damián López\s*· Capitán/.test(plano(await f.textContent('#fmHoja'))));
  await f.click('[data-mj-pick="j2"]');
  await f.waitForFunction(() => window.__llamadas.some(x => x.n === 'v2_set_captain'));
  const sc = (await llamadas(f, 'v2_set_captain'))[0].prm;
  revisa('[mis jugadores] subcapitán en dos toques: su tarjeta y el niño', sc.category_id === 'c10' && sc.role === 'subcapitan' && sc.player_id === 'j2', JSON.stringify(sc));
  await f.waitForSelector('#fmHoja.hidden', { state: 'attached' });
  revisa('[mis jugadores] la tarjeta de arriba ya dice quién es el subcapitán', /Subcapitán\s*Dario Montalvo/.test(plano(await f.textContent('.fm-mj-cargos'))));
  await f.click('[data-mj="j2"]');
  await f.waitForSelector('[data-mj-frase]');
  await f.waitForFunction(() => window.__llamadas.some(x => x.n === 'v2_player_notes'));
  if (process.env.QA_FOTO) { await f.waitForSelector('#fmAviso.hidden', { state: 'attached' }); await f.screenshot({ path: process.env.QA_FOTO + '-jugador-hoja.png' }); }
  revisa('[mis jugadores] la hoja dice que la familia no ve la nota', /La familia no/.test(await f.textContent('#fmHoja')));
  revisa('[mis jugadores] en su hoja ya dice que es subcapitán', /Es subcapitán/.test(await f.textContent('#fmHoja')));
  await f.click('[data-mj-frase="Ayudó a un compañero"]');
  await f.waitForFunction(() => window.__llamadas.some(x => x.n === 'v2_add_player_note'));
  const fr = (await llamadas(f, 'v2_add_player_note'))[0].prm;
  revisa('[mis jugadores] una nota en UN toque con frase lista', fr.player_id === 'j2' && fr.body === 'Ayudó a un compañero', JSON.stringify(fr));
  await f.waitForSelector('#fmHoja.hidden', { state: 'attached' });
  await f.click('[data-mj="j3"]');
  await f.waitForSelector('#fmMjNota');
  revisa('[mis jugadores] sin texto no sale "Guardar nota": nada vacío se guarda', !(await f.isVisible('[data-mj-guarda]')));
  await f.fill('#fmMjNota', 'Le cuesta perfilarse');
  await f.click('[data-mj-guarda]');
  await f.waitForFunction(() => window.__llamadas.filter(x => x.n === 'v2_add_player_note').length > 1);
  const nt = (await llamadas(f, 'v2_add_player_note'))[1].prm;
  revisa('[mis jugadores] la nota rápida se guarda para ese niño', nt.player_id === 'j3' && nt.body === 'Le cuesta perfilarse');
  await f.waitForSelector('#fmHoja.hidden', { state: 'attached' });
  revisa('[mis jugadores] la lista ya muestra la nota nueva', /Le cuesta perfilarse/.test(await f.textContent('.fm-mj-lista')));
  await f.close();
  const d = await abre({ direccion: true });
  await d.waitForSelector('#fmTabs', { timeout: 6000 }).catch(() => {});
  await d.click('[data-tab="mas"]');
  await d.waitForSelector('.fm-mas-grid [data-tab="jugadores"]');
  await d.click('.fm-mas-grid [data-tab="jugadores"]');
  await d.waitForSelector('.fm-mj-cats');
  revisa('[mis jugadores] Dirección cambia de categoría con pestañas', (await d.$$('.fm-mj-cats button')).length === 2);
  await d.click('[data-mj-cat="c12"]');
  revisa('[mis jugadores] una categoría sin inscritos lo dice', /Aún no hay jugadores/.test(await d.textContent('.fm-mj-lista')));
  await d.close();
}
// App, no sistema (29/12/2026): "este tipo de cosas hace que parezca sistema...
// haz los botones". En cada pantalla: nada subrayado, ningún <select> a la
// vista y el aviso arriba, donde no tapa botones.
for (const direccion of [true, false]) {
  const p = await abre({ direccion }), quien = direccion ? 'Dirección' : 'Formador';
  await p.waitForSelector('#fmTabs [data-tab]', { timeout: 6000 });
  const feos = () => p.evaluate(() => {
    const v = e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
    const raiz = [...document.querySelectorAll('.fm-page *, #fmHoja *')].filter(v);
    return raiz.filter(e => getComputedStyle(e).textDecorationLine.includes('underline') || e.tagName === 'SELECT'
      || (e.tagName === 'SUMMARY' && getComputedStyle(e).display === 'list-item')).map(e => `${e.tagName}.${e.className}: ${e.textContent.trim().slice(0, 40)}`);
  });
  const malos = [];
  for (const t of await p.$$eval('#fmTabs [data-tab]', b => b.map(x => x.dataset.tab))) { await p.click(`#fmTabs [data-tab="${t}"]`); await p.waitForTimeout(250); malos.push(...await feos()); }
  for (const t of await p.$$eval('.fm-mas-grid [data-tab]', b => b.map(x => x.dataset.tab))) {
    await p.click('#fmTabs [data-tab="mas"]'); await p.click(`.fm-mas-grid [data-tab="${t}"]`); await p.waitForTimeout(250); malos.push(...await feos());
  }
  const chicos = await p.evaluate(() => [...document.querySelectorAll('.fm-page button, .fm-page a, .fm-page summary')].map(e => [e.getBoundingClientRect(), e.textContent.trim().slice(0, 30)]).filter(([r]) => r.width > 2 && (r.height < 43.5 || r.width < 43.5)).map(x => x[1]));
  revisa(`[app] ${quien}: todo lo que se toca mide 44 px o más`, !chicos.length, JSON.stringify(chicos));
  revisa(`[app] ${quien}: nada subrayado ni listas del navegador en sus pantallas`, !malos.length, JSON.stringify(malos.slice(0, 5)));
  const av = await p.evaluate(() => { const a = document.getElementById('fmAviso'); a.textContent = 'Dario es subcapitán de T10'; a.classList.remove('hidden'); a.style.animation = 'none'; const r = a.getBoundingClientRect(), c = getComputedStyle(a); a.classList.add('hidden'); return { abajo: r.bottom, alto: r.height, toca: c.pointerEvents }; });
  revisa(`[app] ${quien}: el aviso sale arriba, en un renglón, y no bloquea toques`, av.abajo < 90 && av.alto < 60 && av.toca === 'none', JSON.stringify(av));
  await p.close();
}
// Sin la barra de sección arriba (22/12/2026): Formación ya trae su menú
// abajo. Centro Tanner sale en "Más"; Academias ya no (24/12/2026): a quien
// administra le estorba, los porteros se ven en Jugadores y Paquetes.
{
  const p = await abre({ direccion: true, seccion: true });
  await p.waitForSelector('.fm-cat3', { timeout: 6000 }).catch(() => {});
  await p.waitForTimeout(300);
  revisa('[sección] en Formación no sale la barra de arriba que se cortaba', !(await p.$('#tosSeccion')));
  await p.click('[data-tab="mas"]');
  await p.waitForSelector('.fm-mas-tit', { timeout: 3000 }).catch(() => {});
  const mas = ((await p.textContent('#fmVista').catch(() => '')) || '').replace(/\s+/g, ' ');
  revisa('[sección] Centro Tanner vive en "Más" y Academias ya no sale', /También en Formación/.test(mas) && /Centro Tanner/.test(mas) && !/Academias/.test(mas) && !(await p.$('a.fm-tile[href*="academias"]')), mas.slice(-300));
  if (process.env.QA_FOTO) await p.screenshot({ path: process.env.QA_FOTO + '-mas-seccion.png' });
  await p.close();
}
await nav.close(); srv.close();
const fallas = revisiones.filter(r => !r.ok);
for (const f of fallas) console.error(` - ${f.nombre}${f.detalle ? `\n   ${f.detalle}` : ''}`);
console.log(fallas.length ? `Formación humo FAILED · ${fallas.length} de ${revisiones.length}`
  : `Formación humo OK · ${revisiones.length} revisiones: próxima semana del Formador, Semana Tanner de Dirección, Baby con sus mundos y el Banco`);
process.exit(fallas.length ? 1 : 0);
