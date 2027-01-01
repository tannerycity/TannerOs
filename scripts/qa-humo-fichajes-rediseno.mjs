/* Fichajes como app deportiva (21/12/2026, h140).
 *
 * Presidencia: "deberían de venir primero los fichajes... aquí en fichajes
 * solamente deberíamos ver toda la lista de espera... los niños que ya llevan
 * mucho tiempo, ya los pasamos como un histórico" (mockup aprobado). En el
 * navegador, a 390px:
 *   1. Abre con NUEVOS TANNERS: cuántos, este mes, y las tarjetas del más
 *      reciente al más viejo (fecha de v2_prospect_signings).
 *   2. La lista de espera: Por llamar / En prueba / Todos, con lo que sigue en
 *      cada niño; los de 60+ días sin movimiento NO están (van al Histórico).
 *   3. El resumen, el origen y la lista vieja no se ven en la portada; sí en
 *      "¿De dónde vienen?", con un botón para volver.
 *   4. Histórico: inactivos (60+ días) y "No siguieron"; Reactivar llama a
 *      v2_update_prospect_followup (No continúa → Nuevo, sin motivo).
 *   5. Tocar a un niño abre su ficha; sólo-ver no tiene Reactivar.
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

async function abre({ escribe = true, hash = '', pidio = false } = {}) {
  const p = await nav.newPage({ viewport: { width: 390, height: 844 } });
  // "Este mes" cuenta fichajes de hace días: a mitad de mes, para que el 1.º
  // de mes (01/01/2027) no los mande al mes pasado.
  await p.clock.setFixedTime(new Date('2026-12-15T12:00:00-06:00'));
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  await p.addInitScript(({ escribe, pidio }) => {
    window.__rpc = [];
    const dia = 864e5, hace = d => new Date(Date.now() - d * dia).toISOString(), en = d => new Date(Date.now() + d * dia).toISOString();
    const P = (id, nombre, x) => { const [first_name, ...r] = nombre.split(' '); return { id, first_name, last_name: r.join(' '), registration_type: 'player', guardian_name: 'Mamá ' + first_name, phone: '4770000' + id.replace(/\D/g, '').padStart(3, '0'), ...x }; };
    let pros = [
      P('p1', 'Leonardo García', { status: 'new', created_at: hace(0), birth_date: '2017-02-01', category_interest: 'T9', referral_name: 'Michel Enríquez' }),
      P('p2', 'Emilio Vargas', { status: 'new', created_at: hace(2), category_interest: 'T11', purpose: 'Visoría', source_campaign: 'visoria-noviembre-2026' }),
      P('p3', 'Daniel Pérez', { status: 'contacted', created_at: hace(12), category_interest: 'T10', source_channel: 'Instagram' }),
      P('p4', 'Rodrigo Medina', { status: 'trial_scheduled', created_at: hace(9), next_action_at: en(3), category_interest: 'T12' }),
      P('p5', 'Santi Prueba', { status: 'trial_completed', created_at: hace(15), category_interest: 'T12' }),
      P('p6', 'Jorge Torres', { status: 'new', created_at: hace(71), category_interest: 'T10', referral_name: 'Brandon' }),
      P('p8', 'AUGUSTO HERNANDEZ silva', { status: 'new', created_at: hace(5), category_interest: 'T6', source_channel: 'Facebook' }),
      P('p9', 'Bruno Reyes', { status: 'new', created_at: hace(35), category_interest: 'T8', source_channel: 'Redes sociales' }),
      P('p7', 'Alan Muñoz', { status: 'not_continuing', created_at: hace(80), loss_reason: 'Horarios no le acomodan', category_interest: 'T11' }),
      P('t1', 'Mateo Ruiz', { status: 'converted', created_at: hace(60), purpose: 'Visoría', source_campaign: 'visoria-noviembre-2026' }),
      P('t2', 'Santiago López', { status: 'converted', created_at: hace(90), referral_name: 'Brandon' })
    ];
    const R = {
      v2_my_context: () => [{ user_id: 'u1', display_name: 'Mich', organization_id: 'o1', organization_name: 'Tannery City FC', role: 'Presidencia', is_owner: true }],
      v2_my_navigation: () => ['prospectos', 'inicio'].map(c => ({ module_code: c, enabled: true, can_read: true, can_write: escribe })),
      v2_my_modules: () => ['prospects', 'players', 'scouting'].map(c => ({ module_code: c, enabled: true, can_read: true, can_write: escribe })),
      v2_prospects: () => pros.map(x => ({ ...x })),
      v2_stale_prospects: () => [{ id: 'p6', days: 71 }, { id: 'p9', days: 35 }, { id: 'p3', days: 20 }],
      v2_prospect_fichas: () => [{ id: 'p1', firstClassOn: pidio ? en(2).slice(0, 10) : null, whatsappAt: hace(0) }, { id: 'p2', firstClassOn: null, whatsappAt: null }],
      v2_prospect_messages: () => [{ id: 'p3', sent: 2 }],
      v2_visoria_followup: () => ({}), v2_player_categories: () => [], v2_scouting_reports: () => [],
      v2_prospect_signings: () => [{ id: 't1', at: hace(3), category: 'T11', position: 'Medio' }, { id: 't2', at: hace(40), category: 'T10', position: null }],
      v2_update_prospect_followup: prm => { const x = pros.find(y => y.id === prm.prospect_id); Object.assign(x, { status: prm.status, loss_reason: prm.loss_reason }); return null; }
    };
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({}) },
      rpc: async (nm, prm) => { window.__rpc.push({ n: nm, p: JSON.parse(JSON.stringify(prm || {})) }); return { data: R[nm] ? R[nm](prm) : null, error: null }; },
      from: () => ({ select() { return this; }, eq() { return this; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }),
      storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }), createSignedUrl: async () => ({ data: null, error: null }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { escribe, pidio });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  await p.goto(BASE + '/v2/prospectos/' + hash);
  await p.waitForSelector(hash === '#historico' ? '#fxHistLista .fx-fila' : '#fxTanners .fx-tanner', { timeout: 8000 });
  return p;
}
const rpcs = p => p.evaluate(() => window.__rpc);
const texto = (p, s) => p.$eval(s, e => e.textContent.replace(/\s+/g, ' ').trim());
const sinDesborde = async (p, m) => { const r = await p.evaluate(() => { const w = innerWidth; const malos = [...document.querySelectorAll('body *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.right > w + 1 && getComputedStyle(e).position !== 'fixed' && !e.closest('.fx-carrusel'); }).slice(0, 4).map(e => (e.id || e.className || e.tagName) + ':' + Math.round(e.getBoundingClientRect().right)); return { ok: document.documentElement.scrollWidth <= w + 1, malos }; }); revisa(r.ok, `${m}: se sale de la pantalla a 390px (${r.malos.join(', ')})`); };
const foto = async (p, nombre) => { if (CAPTURAS) await p.screenshot({ path: `${CAPTURAS}/${nombre}.png`, fullPage: true }); };

// 1-3. La portada.
{
  const p = await abre();
  const t = await texto(p, '#fxTanners');
  revisa(/NUEVOS TANNERS/.test(t) && /2 fichados/.test(t) && /1 este mes/.test(t), `tanners: no dice cuántos (${t})`);
  const tarjetas = await p.$$eval('.fx-tanner', x => x.map(e => e.textContent.replace(/\s+/g, ' ')));
  revisa(tarjetas.length === 2 && /Mateo Ruiz/.test(tarjetas[0]) && /Medio · T11/.test(tarjetas[0]) && /Visoría nov/.test(tarjetas[0]) && /hace 3 días/.test(tarjetas[0]), `tanners: el más reciente no va primero con su origen (${tarjetas[0]})`);
  revisa(/Por Brandon/.test(tarjetas[1] || ''), 'tanners: no dice quién lo recomendó');
  for (const s of ['.campaign-kpis', '#origenCard', '.campaign-panel', '#pipelineTabs', '#origenModoTabs'])
    revisa(await p.isHidden(s), `portada: todavía se ve ${s}`);
  revisa(!(await p.$('#fxTabs')) && !(await p.$('#fxBusca')) && !(await p.$('#fxRegistrar')), 'portada: siguen las pestañas, el buscador o el Registrar repetidos');
  const filas = await p.$$eval('#fxLista .fx-fila', x => x.map(e => e.textContent.replace(/\s+/g, ' ')));
  revisa(filas.length === 6, `espera: deberían ser 6 (${filas.length})`);
  revisa(/Leonardo/.test(filas[0]) && /Nuevo · hoy/.test(filas[0]) && /Por Michel/.test(filas[0]), `espera: el de hoy no va primero (${filas[0]})`);
  revisa(/Emilio/.test(filas[1]) && /Nuevo · hace 2 días/.test(filas[1]) && /Visoría nov/.test(filas[1]), `espera: Emilio sin su estado (${filas[1]})`);
  revisa(filas.some(f => /Augusto Hernandez Silva/.test(f) && /Hace 5 días/.test(f)), 'espera: el nombre en MAYÚSCULAS no se arregla o le falta "Hace 5 días"');
  revisa(/Daniel/.test(filas[4]) && /Se enfría · 20 días/.test(filas[4]), `espera: Daniel no sale en rojo (${filas[4]})`);
  revisa(/Rodrigo/.test(filas[5]) && /Prueba · /.test(filas[5]), 'espera: el de prueba agendada no va en "Ya tienen fecha"');
  const tonos = await p.$$eval('#fxLista .fx-chip', x => x.map(e => e.className.replace('fx-chip', '').trim()));
  revisa(tonos[0] === 'ok' && tonos.includes('aviso') && tonos.includes('malo'), `espera: el semáforo no tiene 3 colores (${tonos})`);
  const txt = await texto(p, '#fxLista');
  revisa(!/Jorge/.test(txt) && !/Bruno/.test(txt), 'espera: los de 30+ días deberían estar en el Histórico');
  revisa(!/mensajes? sin respuesta|sin llamar/.test(txt), 'espera: siguen los textos de mensajes o "sin llamar"');
  const wa = await p.$$eval('#fxLista .fx-wa-btn', x => x.map(e => ({ t: e.textContent.trim(), h: decodeURIComponent(e.href) })));
  revisa(wa.length === 5 && wa.every(w => w.t === 'Contactar por WhatsApp'), `espera: falta "Contactar por WhatsApp" (${wa.length})`);
  revisa(/Hola Mamá, ¿cómo estás\? Te saludamos de Tannery City FC\. Recibimos el registro de Leonardo/.test(wa[0]?.h || ''), `WhatsApp: el saludo no va armado (${wa[0]?.h})`);
  const [caja, fab] = await p.evaluate(() => [document.querySelector('#fxLista .fx-wa-btn').getBoundingClientRect().right, document.getElementById('tosFab')?.getBoundingClientRect().left ?? 390 - 76]);
  revisa(caja < fab, `WhatsApp: el botón queda bajo el "+" flotante (termina en ${Math.round(caja)}px, el "+" empieza en ${Math.round(fab)}px)`);
  revisa(await p.$$eval('#fxLista .fx-fichar', x => x.length) === 1, 'falta "Fichar" para el que ya hizo la prueba');
  await sinDesborde(p, 'portada');
  await foto(p, '1-fichajes');

  // 5. Abrir la ficha.
  await p.click('.fx-fila[data-fx-id="p1"] .fx-abre');
  await p.waitForSelector('#prospectDrawer:not(.hidden)');
  revisa((await texto(p, '#prospectName')).includes('Leonardo'), 'tocar al niño no abre su ficha');
  await p.click('#closeProspect');

  // "¿De dónde vienen?" muestra lo de antes y regresa.
  await p.click('#fxIrReporte');
  revisa(await p.isVisible('#fxEmbudo') && await p.isHidden('.campaign-kpis') && await p.isHidden('#origenCard') && await p.isHidden('#fx'), 'reporte: no abre el tablero visual');
  revisa(await p.evaluate(() => location.hash) === '#reporte', 'reporte: la liga no queda en #reporte');
  const emb = await texto(p, '#fxEmbudo');
  revisa(/18%/.test(emb) && /11\s*Se registraron/.test(emb) && /6\s*En lista de espera/.test(emb) && /3\s*Al histórico/.test(emb) && /2\s*Fichados/.test(emb), `reporte: el embudo no cuadra (${emb})`);
  revisa(!(await p.$('#fxRepAlcance')) && !(await p.$('#fxCategorias')) && await p.isHidden('#fxMotivosCaja'), 'reporte: sobra el selector, las categorías o los motivos con 1 caso');
  const orden = await p.$$eval('#fxRep .fx-eti2', x => x.map(e => e.textContent));
  revisa(orden.join('|') === 'QUIÉN RECOMIENDA|POR MEDIO|MES A MES|POR QUÉ NO SIGUEN', `reporte: el orden no es el acordado (${orden})`);
  revisa(await p.$$eval('#fxMeses .fx-mes-col', x => x.length) === 6 && /fichado/.test(await texto(p, '#fxMesDato')), 'reporte: faltan los 6 meses');
  await p.click('#fxMeses [data-fx-mes="0"]');
  revisa(await p.$eval('#fxMeses [data-fx-mes="0"]', e => e.classList.contains('on')), 'reporte: tocar un mes no lo selecciona');
  revisa(/1 de 2/.test(await texto(p, '#fxFichas')) && /50%/.test(await texto(p, '#fxFichas')), 'reporte: no cuenta las fichas por WhatsApp');
  const podio = await texto(p, '#fxPodio');
  revisa(/Brandon/.test(podio) && /2 niños/.test(podio), `reporte: el podio no trae a Brandon (${podio})`);
  await p.click('#fxPodio .fx-podio-lugar.p1');
  const rec = await texto(p, '#fxRanking');
  revisa(/Recomendados por Brandon/.test(rec) && /Jorge Torres/.test(rec) && /Santiago López ★/.test(rec), `reporte: tocar al recomendador no muestra a sus niños (${rec})`);
  revisa(await p.$$eval('#fxDona .fx-arco', x => x.length) >= 2, 'reporte: la dona no tiene arcos');
  await p.click('#fxDonaLeyenda .fx-ley:first-child');
  revisa(/% fichan/.test(await texto(p, '#fxDona')) && await p.$$eval('#fxDona .fx-arco.apagado', x => x.length) >= 1, 'reporte: tocar un medio no lo resalta');
  const ley = await p.$$eval('#fxDonaLeyenda .fx-ley span', x => x.map(e => e.textContent));
  revisa(ley.includes('Redes sociales') && !ley.includes('Facebook') && !ley.includes('Instagram') && ley[ley.length - 1] === 'Otro', `reporte: los medios no se agrupan (${ley})`);
  await sinDesborde(p, 'reporte');
  await foto(p, '3-reporte');
  await p.click('#fxIrTodos');
  revisa(await p.isVisible('.campaign-kpis') && await p.isVisible('.campaign-panel') && await p.isHidden('#fxRep') && (await texto(p, '#fxRepTitulo')) === 'Todos los registros', 'Todos los registros: no muestra la lista completa');
  await p.click('#fxRepCab [data-fx-volver]');
  revisa(await p.isVisible('#fxRep'), 'volver desde Todos: no regresa al tablero');
  await p.click('#fxRepCab [data-fx-volver]');
  revisa(await p.isVisible('#fx') && await p.isHidden('.campaign-kpis'), 'volver: no regresa a la portada');
  await p.click('[data-fx-ver-fichados]');
  revisa(await p.isVisible('.campaign-panel') && /Santiago López/.test(await texto(p, '#prospectList')) && !/Leonardo/.test(await texto(p, '#prospectList')), '"Ver los 2": no lleva a la lista de fichados');
  await p.close();
}

// 4. Histórico.
{
  const p = await abre();
  revisa(/2 sin movimiento en 30 días · 1 no siguieron/.test(await texto(p, '#fxHistResumen')), 'histórico: el resumen del enlace no cuadra');
  await p.click('#fxIrHistorico');
  const h = await texto(p, '#fxHistLista');
  revisa(/Jorge Torres/.test(h) && /Bruno Reyes/.test(h) && /35 días sin movimiento/.test(h) && /71 días sin movimiento/.test(h) && /Por Brandon/.test(h) && !/Alan/.test(h) && !/Daniel/.test(h), `histórico: inactivos mal (${h})`);
  revisa(/^[A-ZÁÉÍÓÚ]+ (DE )?\d{4}/.test(await texto(p, '#fxHistLista .fx-mes')), 'histórico: no agrupa por mes');
  await sinDesborde(p, 'histórico');
  await foto(p, '2-historico');
  await p.click('#fxHistTabs [data-fxh="nosiguieron"]');
  revisa(/Alan Muñoz/.test(await texto(p, '#fxHistLista')) && /No continuó · Horarios/.test(await texto(p, '#fxHistLista')), 'No siguieron: falta el motivo');
  await p.click('[data-fx-reactivar="p7"]');
  await p.waitForFunction(() => window.__rpc.some(r => r.n === 'v2_update_prospect_followup'));
  const up = (await rpcs(p)).find(x => x.n === 'v2_update_prospect_followup').p;
  revisa(up.status === 'new' && up.loss_reason === null && up.next_action_at === null, `Reactivar: no lo regresó como Nuevo (${JSON.stringify(up)})`);
  await p.waitForFunction(() => !document.querySelector('#fxHistLista').textContent.includes('Alan'));
  await p.click('#fxHist [data-fx-volver]');
  revisa(/Alan Muñoz/.test(await texto(p, '#fxLista')) && /Reactivado esta semana/.test(await texto(p, '#fxLista')), 'Reactivar: no regresó a la lista de espera como reactivado');
  await p.close();
}

// h163: el día que pidió la familia.
{
  const p = await abre({ pidio: true });
  const l = await texto(p, '#fxLista');
  revisa(/Leonardo García[^]*?Pidió venir[^]*?confírmale/.test(l) && l.indexOf('Leonardo') < l.indexOf('Emilio'), `primera clase: no sale primero el que pidió día (${l.slice(0, 200)})`);
  await foto(p, '4-primera-clase');
  revisa(/No mandó su ficha/.test(l), 'ficha: no avisa quién no la mandó');
  revisa(/confirmamos su primera clase/.test(decodeURIComponent(await p.getAttribute('[data-fx-id="p1"] .fx-wa-btn', 'href'))), 'primera clase: el mensaje no la confirma');
  await p.close();
}

// Sólo ver y la liga #historico.
{
  const p = await abre({ escribe: false, hash: '#historico' });
  revisa(await p.isVisible('#fxHist') && await p.isHidden('#fx'), '#historico: no abre directo el histórico');
  revisa(!(await p.$('[data-fx-reactivar]')), 'sólo ver: aparece Reactivar');
  await p.close();
}

await nav.close(); srv.close();
if (errores.length) { console.error(`Fichajes rediseño FALLÓ (${errores.length} de ${n}):\n- ${errores.join('\n- ')}`); process.exit(1); }
console.log(`Fichajes rediseño OK · ${n} revisiones: nuevos Tanners primero, lista de espera con semáforo y un botón de WhatsApp, histórico a los 30 días y "¿De dónde vienen?" simplificado`);
