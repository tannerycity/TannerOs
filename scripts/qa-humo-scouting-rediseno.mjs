/* Scouting: el radar y la carta del jugador (21/12/2026, h139).
 *
 * Presidencia: "los jugadores que están en scouting dice visorías, lo cual es
 * incorrecto... parece sistema, no un programa de scouting deportivo" (mockup
 * aprobado). Lo que se protege, en el navegador a 390px:
 *   1. Ninguna pantalla de Scouting dice "visoría".
 *   2. El radar: la semana (por atender, prioritarios, a prueba, se enfrían),
 *      pestañas Por atender / Prioritarios / Todos, y en cada renglón lo que
 *      sigue ("N días sin verlo", "Hoy · …", "Prueba · fecha").
 *   3. La carta: POSICIÓN · AÑO, nombre, calificación, quién lo vio, atributos.
 *   4. ¿Qué sigue? con botones: verlo otra vez en 1 semana guarda abierto, con
 *      fecha y nota en la bitácora; Pasar a Fichajes crea el prospecto y cierra;
 *      Descartar cierra sin fecha. La nota escrita se guarda.
 *   5. WhatsApp al papá con su número; sin permiso de escribir no hay botones.
 *   Hermética: nada sale de 127.0.0.1.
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
const errores = []; let n = 0;
const revisa = (c, m) => { n++; if (!c) errores.push(m); };
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
const CAPTURAS = process.env.CAPTURAS || '';

async function abre({ escribe = true } = {}) {
  const p = await nav.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  await p.addInitScript(({ escribe }) => {
    window.__rpc = [];
    const dia = 864e5, hace = d => new Date(Date.now() - d * dia).toISOString(), en = d => new Date(Date.now() + d * dia).toISOString();
    const hoy = new Date(); hoy.setHours(18, 0, 0, 0);
    const reps = [
      { id: 'r1', observed_name: 'Walter Paolo Olivares Flores', status: 'open', observed_at: hace(137), interest_level: 'medio', technical_score: 7, physical_score: 6, tactical_score: 7, mental_score: 8, player_position: 'Delantero', category: '2014', birth_date: '2014-03-02', observed_location: 'Liga municipal', star_quality: 'Velocidad, Regate', verdict: 'Volver a observar', contact_phone: '4771234567', guardian_name: 'Rosa Flores', detected_by_name: 'Ana', notes: 'Rápido al espacio' },
      { id: 'r2', observed_name: 'Iker Sandoval', status: 'open', observed_at: hace(3), interest_level: 'alto', technical_score: 8, physical_score: 8, tactical_score: 7, mental_score: 9, player_position: 'Medio', category: '2013', next_action_at: hoy.toISOString(), verdict: 'Volver a observar' },
      { id: 'r3', observed_name: 'Joshua Hidrogo', status: 'open', observed_at: hace(20), interest_level: 'alto', technical_score: 6, physical_score: 7, tactical_score: 6, mental_score: 7, player_position: 'Defensa', category: '2015', next_action_at: en(9), verdict: 'Invitar a prueba' },
      { id: 'r4', observed_name: 'Emiliano Ríos', status: 'closed', observed_at: hace(40), technical_score: 5, physical_score: 5, tactical_score: 5, mental_score: 6, player_position: 'Lateral', category: '2014', verdict: 'No continuar' }];
    let notas = [{ id: 'n1', kind: 'seguimiento', body: 'Siguiente paso: verlo otra vez', at: hace(130), by: 'Ana' }];
    const R = {
      v2_my_context: () => [{ user_id: 'u1', display_name: 'Mich', organization_id: 'o1', organization_name: 'Tannery City FC', role: 'Presidencia', is_owner: true }],
      v2_my_navigation: () => ['scouting', 'inicio'].map(c => ({ module_code: c, enabled: true, can_read: true, can_write: escribe })),
      v2_my_modules: () => [{ module_code: 'scouting', enabled: true, can_read: true, can_write: escribe }],
      v2_scouting_reports: () => reps.map(x => ({ ...x })), v2_scouting_photos: () => [],
      v2_scouting_report_detail: p => ({ ...reps.find(x => x.id === p.report_id) }),
      v2_scouting_notes: () => notas,
      v2_scouting_add_note: p => { notas = [{ id: 'n' + Math.random(), kind: p.kind, body: p.body, at: new Date().toISOString(), by: 'Mich' }, ...notas]; return { id: 'x' }; },
      v2_scouting_to_fichajes: () => ({ prospectId: 'pr1', created: true }),
      v2_update_scouting_report: p => { const r = reps.find(x => x.id === p.report_id); Object.assign(r, { status: p.status, interest_level: p.interest_level, next_action_at: p.next_action_at, verdict: p.verdict }); return null; }
    };
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (nm, prm) => { window.__rpc.push({ n: nm, p: JSON.parse(JSON.stringify(prm || {})) }); return { data: R[nm] ? R[nm](prm) : null, error: null }; },
      from: () => ({ select() { return this; }, eq() { return this; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }),
      storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }), createSignedUrl: async () => ({ data: null, error: null }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { escribe });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.goto(BASE + '/v2/scouting/');
  await p.waitForSelector('.sc2-fila', { timeout: 8000 });
  return p;
}
const rpcs = p => p.evaluate(() => window.__rpc);
const sinDesborde = async (p, m) => { const r = await p.evaluate(() => { const w = innerWidth; const malos = [...document.querySelectorAll('body *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.right > w + 1 && getComputedStyle(e).position !== 'fixed'; }).slice(0, 4).map(e => (e.id || e.className || e.tagName) + ':' + Math.round(e.getBoundingClientRect().right)); return { ok: document.documentElement.scrollWidth <= w + 1, malos }; }); revisa(r.ok, `${m}: se sale de la pantalla a 390px (${r.malos.join(', ')})`); };
const sinVisoria = async (p, m) => revisa(!/visor[ií]a/i.test(await p.evaluate(() => document.body.innerText)), `${m}: todavía dice "visoría"`);
const foto = async (p, nombre, completa = true) => { if (CAPTURAS) await p.screenshot({ path: `${CAPTURAS}/${nombre}.png`, fullPage: completa }); };

// 1-2. El radar.
{
  const p = await abre();
  const semana = await p.textContent('#scSemana');
  revisa(/2\s*por atender hoy/.test(semana) && /2\s*prioritarios/.test(semana) && /1\s*a prueba/.test(semana), `radar: la semana no cuenta bien (${semana})`);
  revisa(/1 se está enfriando/.test(semana), 'radar: no avisa del que se enfría');
  const filas = await p.$$eval('#scoutList .sc2-fila', f => f.map(x => x.textContent.replace(/\s+/g, ' ')));
  revisa(filas.length === 3 && /Walter/.test(filas[0]) && /137 días sin verlo/.test(filas[0]), `radar: el que se enfría no va primero (${filas[0]})`);
  revisa(/Iker/.test(filas[1]) && /Hoy · Verlo otra vez/.test(filas[1]), 'radar: el de hoy no dice "Hoy · Verlo otra vez"');
  revisa(/Joshua/.test(filas[2]) && /Prueba ·/.test(filas[2]), 'radar: el de prueba no va en "Después" con su fecha');
  revisa((await p.textContent('#scoutList')).includes('después'), 'radar: no separa "Después"');
  await sinVisoria(p, 'radar'); await sinDesborde(p, 'radar');
  await foto(p, '1-radar');
  await p.click('[data-tab="todos"]');
  revisa((await p.$$('#scoutList .sc2-fila')).length === 4 && /Descartado/.test(await p.textContent('#scoutList')), 'Todos: no salen los cuatro con el descartado');
  await p.click('[data-tab="prioritarios"]');
  revisa((await p.$$('#scoutList .sc2-fila')).length === 2, 'Prioritarios: no son los dos de interés alto');
  await p.click('[data-tab="atender"]');
  await p.selectOption('#posFilter', 'Delantero');
  revisa((await p.$$('#scoutList .sc2-fila')).length === 1, 'el filtro de posición no filtra');
  await p.selectOption('#posFilter', '');

  // 3. La carta.
  await p.click('.sc2-fila[data-report-id="r1"]');
  await p.waitForSelector('#detailSection:not(.hidden) .sc2-carta');
  await p.waitForFunction(() => document.querySelectorAll('#scBitacora li').length >= 2);
  const carta = (await p.textContent('#detailSection')).replace(/\s+/g, ' ');
  revisa(/DELANTERO · 2014/.test(carta) && /Walter Paolo/.test(carta) && /7\.0/.test(carta) && /DESTACA/.test(carta), `carta: falta posición, nombre o calificación (${carta.slice(0, 160)})`);
  revisa(/Lo vio Ana/.test(carta) && /137 días sin verlo/.test(carta), 'carta: no dice quién lo vio o cuánto lleva sin verlo');
  revisa((await p.$$('.sc2-attr')).length === 4 && /Velocidad/.test(await p.textContent('#scChips')), 'carta: faltan atributos o diferenciadores');
  revisa(await p.isHidden('.drawer-head'), 'carta: sigue el encabezado viejo encima');
  const wa = decodeURIComponent(await p.getAttribute('#scWhats', 'href') || '');
  revisa(wa.startsWith('https://wa.me/524771234567') && wa.includes('Rosa') && wa.includes('Walter'), `carta: el WhatsApp no lleva el número y los nombres (${wa})`);
  revisa(/Rápido al espacio/.test(await p.textContent('#scBitacora')) && /verlo otra vez/.test(await p.textContent('#scBitacora')), 'bitácora: no junta la nota vieja y la de seguimiento');
  const ficha = (await p.textContent('.sc2-ficha-datos')).replace(/\s+/g, ' ');
  revisa((await p.$$('.sc2-dato')).length === 6 && /Delantero/.test(ficha) && /Liga municipal|Detectado en scouting/.test(ficha), `ficha: no salen los datos como carta (${ficha.slice(0, 160)})`);
  revisa(!/Siguiente paso Sin fecha|Papá, mamá o tutor Walter|Dónde lo vieron/.test(ficha) && !(await p.$('details.sc2-datos')), 'ficha: sigue la lista de sistema');
  revisa(await p.isHidden('#scFamilia') && await p.isVisible('.sc2-ficha-datos #scWhats'), 'ficha: con teléfono, el papá debe salir una sola vez, en el WhatsApp');
  await sinVisoria(p, 'carta'); await sinDesborde(p, 'carta');
  await p.waitForTimeout(600); await foto(p, '2-carta', false); await p.evaluate(() => document.querySelector('#followupSection').scrollIntoView()); await p.waitForTimeout(300); await foto(p, '3-sigue', false); await p.evaluate(() => document.querySelector('.sc2-ficha-datos').scrollIntoView({block:'end'})); await p.waitForTimeout(300); await foto(p, '4-ficha', false);

  // 4. ¿Qué sigue?: verlo otra vez en 1 semana.
  await p.click('[data-sc-paso="ver"]');
  await p.click('[data-sc-cuando="7"]');
  revisa(/Guardar · verlo el/.test(await p.textContent('#saveFollowup')), 'el botón no dice cuándo lo van a ver');
  await p.click('#saveFollowup');
  await p.waitForFunction(() => window.__rpc.some(r => r.n === 'v2_scouting_add_note' && r.p.kind === 'seguimiento'));
  let r = await rpcs(p);
  const up = r.find(x => x.n === 'v2_update_scouting_report')?.p || {};
  const dias = Math.round((new Date(up.next_action_at) - Date.now()) / 864e5);
  revisa(up.status === 'open' && up.verdict === 'Volver a observar' && dias >= 6 && dias <= 7 && up.notes === 'Rápido al espacio', `verlo otra vez: no guardó abierto, en una semana y sin borrar la nota (${JSON.stringify(up)})`);
  revisa(/verlo otra vez ·/.test(r.find(x => x.n === 'v2_scouting_add_note')?.p.body || ''), 'verlo otra vez: no dejó nota en la bitácora');

  // Nota escrita a mano.
  await p.waitForSelector('#detailSection:not(.hidden)');
  await p.click('#scNotaAbre');
  await p.fill('#scNotaTexto', 'Lo vimos otra vez, buen regate');
  await p.click('#scNotaGuarda');
  await p.waitForFunction(() => document.querySelector('#scBitacora')?.textContent.includes('buen regate'));
  revisa((await rpcs(p)).some(x => x.n === 'v2_scouting_add_note' && x.p.kind === 'nota' && x.p.body === 'Lo vimos otra vez, buen regate'), 'la nota escrita no se guardó');

  // Pasar a Fichajes.
  await p.click('[data-sc-paso="fichajes"]');
  revisa(await p.isHidden('#scCuandoCaja') && (await p.textContent('#saveFollowup')) === 'Pasar a Fichajes', 'Pasar a Fichajes: sigue pidiendo fecha');
  await p.click('#saveFollowup');
  await p.waitForFunction(() => window.__rpc.filter(r => r.n === 'v2_update_scouting_report').length >= 2);
  r = await rpcs(p);
  const i = r.findIndex(x => x.n === 'v2_scouting_to_fichajes'), up2 = r.filter(x => x.n === 'v2_update_scouting_report')[1]?.p || {};
  revisa(i >= 0 && up2.status === 'closed' && up2.verdict === 'Pasó a Fichajes' && up2.next_action_at === null, `Pasar a Fichajes: no creó el prospecto o no cerró (${JSON.stringify(up2)})`);
  await p.click('#backRadar');
  await p.click('[data-tab="todos"]');
  revisa(/En Fichajes/.test(await p.textContent('.sc2-fila[data-report-id="r1"]')), 'radar: el que pasó a Fichajes no lo dice');

  // Descartar.
  await p.click('.sc2-fila[data-report-id="r3"]');
  await p.waitForSelector('#detailSection:not(.hidden) .sc2-carta');
  await p.click('[data-sc-paso="descartar"]');
  await p.click('#saveFollowup');
  await p.waitForFunction(() => window.__rpc.filter(r => r.n === 'v2_update_scouting_report').length >= 3);
  const up3 = (await rpcs(p)).filter(x => x.n === 'v2_update_scouting_report')[2]?.p || {};
  revisa(up3.status === 'closed' && up3.verdict === 'No continuar' && up3.next_action_at === null, 'Descartar: no cerró sin fecha');
  await p.close();
}

// 5. Sólo ver.
{
  const p = await abre({ escribe: false });
  revisa(await p.isHidden('#newScout'), 'sólo ver: aparece "Observar"');
  await p.click('.sc2-fila[data-report-id="r1"]');
  await p.waitForSelector('#detailSection:not(.hidden) .sc2-carta');
  revisa(await p.isHidden('#saveFollowup') && await p.isDisabled('[data-sc-paso="ver"]') && await p.isHidden('#scNotaAbre'), 'sólo ver: puede decidir o escribir notas');
  await p.close();
}

await nav.close(); srv.close();
if (errores.length) { console.error(`Scouting rediseño FALLÓ (${errores.length} de ${n}):\n- ${errores.join('\n- ')}`); process.exit(1); }
console.log(`Scouting rediseño OK · ${n} revisiones: sin "visoría", la semana, pestañas, la carta, qué sigue con botones, Fichajes, descartar, bitácora y WhatsApp`);
