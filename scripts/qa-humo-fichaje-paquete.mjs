/* Fichaje con paquete (h143, 21/12/2026).
 *
 * Presidencia: "Fichaje con paquete". Con el Tarifario 2027 como fuente
 * única, un Tanner nace con su paquete y la cuota sale del tarifario. En el
 * navegador, a 390px, con un Supabase falso:
 *   1. Con paquetes: ya no se escribe la cuota; se elige el paquete de su
 *      categoría (Tanner o Baby, más porteros) y dice cuánto pagará.
 *   2. Sin paquete no se ficha; cambiar de categoría cambia los paquetes.
 *   3. Beca (sólo Presidencia): nunca abajo del mínimo del tarifario ni arriba
 *      del precio, con motivo; manda paquete, beca y motivo.
 *   4. Quien no es Presidencia no ve "Con beca".
 *   5. Un club sin paquetes sigue con la cuota escrita de antes.
 *   6. La ficha en tres pasos (24/12/2026): lo conoces, lo inscribes, ya es
 *      Tanner. Portero o jugador, categoría por edad si la suya ya no existe,
 *      y los datos que faltan se piden ahí mismo.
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


const PAQS = { canScholarship: true,
  categories: [{ id: 'c12', name: 'T12', group: 'tanner' }, { id: 'c6', name: 'T6', group: 'baby' }],
  packages: [
    { code: 'tanner_4', name: 'Tanner 4 días', audience: 'tanner', days: 4, price: 1100, scholarshipMin: 800 },
    { code: 'tanner_2', name: 'Tanner 2 días', audience: 'tanner', days: 2, price: 850, scholarshipMin: 600 },
    { code: 'baby_3', name: 'Baby 3 días', audience: 'baby', days: 3, price: 700, scholarshipMin: 500 },
    { code: 'porteros_4', name: 'Porteros 4 días', audience: 'porteros', days: 4, price: 1100, scholarshipMin: null }] };

async function abre({ pres = true, paquetes = true, nino = {}, inscribir = true, pend = [] } = {}) {
  const p = await nav.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: CAPTURAS ? 2 : 1 });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  await p.addInitScript(({ pres, paq, nino, pend }) => {
    window.__rpc = []; window.__pend = pend;
    const hace = d => new Date(Date.now() - d * 864e5).toISOString();
    const pros = [{ id: 'p5', first_name: 'Santi', last_name: 'Prueba', registration_type: 'player', guardian_name: 'Mamá Santi', phone: '4770000005',
      status: 'trial_completed', created_at: hace(3), birth_date: '2014-03-01', dominant_foot: 'right', source_channel: 'Instagram', purpose: 'Clase muestra', category_interest: 'T12', ...nino }];
    const R = {
      v2_my_context: () => [{ user_id: 'u1', display_name: 'Mich', organization_id: 'o1', organization_name: 'Tannery City FC', organization_slug: 'tannery-city-fc', role: pres ? 'Presidencia' : 'Operaciones', is_owner: pres }],
      v2_my_navigation: () => ['prospectos', 'inicio'].map(c => ({ module_code: c, enabled: true, can_read: true, can_write: true })),
      v2_my_modules: () => ['prospects', 'players', 'scouting'].map(c => ({ module_code: c, enabled: true, can_read: true, can_write: true })),
      v2_prospects: () => pros.map(x => ({ ...x })),
      v2_stale_prospects: () => [], v2_prospect_messages: () => [], v2_visoria_followup: () => ({}), v2_scouting_reports: () => [],
      v2_prospect_signings: () => [],
      v2_public_class_times: () => { const d = new Date(), k = n => { const x = new Date(d); x.setDate(x.getDate() - (x.getDay() + 6) % 7 + 7 + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }; return { [k(0)]: '17:30', [k(2)]: '17:00', [k(4)]: '17:00' }; },
      v2_player_categories: () => paq.categories.map(c => ({ id: c.id, name: c.name, min_age: c.id === 'c6' ? 5 : 7, max_age: c.id === 'c6' ? 6 : 18 })),
      v2_update_prospect_followup: x => { Object.assign(pros[0], { status: x.status, next_action_at: x.next_action_at, notes: x.notes }); return null; },
      v2_fichaje_paquetes: x => { const q = paquetes(), d = new Date(); const sig = !x.joined_at.startsWith(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); return { ...q, packages: q.packages.map(k => sig && k.code === 'tanner_2' ? { ...k, price: 900 } : k) }; },
      v2_jersey_board: x => ({ category: x.category, taken: [{ number: '3', name: 'Leo Paz' }], suggested: [], reserved: ['7', '10'], canReserved: pres }),
      v2_jersey_pending: () => window.__pend || [], v2_approve_jersey: () => { window.__pend = []; return null; },
      v2_convert_prospect_with_package: () => 'jugador-nuevo-1', v2_convert_prospect_to_player: () => 'jugador-viejo-1'
    };
    function paquetes() { return { ...paq, canScholarship: pres && paq.canScholarship }; }
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({}) },
      rpc: async (nm, prm) => { window.__rpc.push({ n: nm, p: JSON.parse(JSON.stringify(prm || {})) }); return { data: R[nm] ? R[nm](prm) : null, error: null }; },
      from: () => ({ select() { return this; }, eq() { return this; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }),
      storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }), createSignedUrl: async () => ({ data: null, error: null }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { pres, nino, pend, paq: paquetes ? PAQS : { canScholarship: false, categories: PAQS.categories, packages: [] } });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  await p.goto(BASE + '/v2/prospectos/');
  await p.waitForSelector('.fx-fila[data-fx-id="p5"] .fx-abre', { timeout: 8000 });
  await p.click('.fx-fila[data-fx-id="p5"] .fx-abre');
  await p.waitForSelector('#irInscribir', { state: 'visible', timeout: 5000 });
  if (inscribir) await p.click('#irInscribir');
  await p.waitForTimeout(300);
  return p;
}
const llamadas = (p, nm) => p.evaluate(nm => window.__rpc.filter(x => x.n === nm).map(x => x.p), nm);
const texto = (p, s) => p.textContent(s).then(t => t.replace(/\s+/g, ' ').trim());
const ops = p => p.$$eval('#convertPaqs [data-paq]', b => b.map(x => x.dataset.paq));

/* 1-3. Presidencia, con tarifario */
{
  const p = await abre();
  revisa(await p.isVisible('#convertPaqBox') && await p.isHidden('#convertFeeLabel'), 'con paquetes todavía pide escribir la cuota');
  revisa((await p.inputValue('#convertCategory')) === 'c12', 'no trae la categoría que pidió la familia');
  revisa((await ops(p)).join() === 'tanner_4,tanner_2', `paquetes de T12: ${(await ops(p)).join()}`);
  revisa(/2 días\s*\$850 al mes/.test(await texto(p, '#convertPaqs')), 'cada paquete no dice su precio');
  await p.click('#convertProspect');
  revisa(/Elige cuántos días viene/.test(await texto(p, '#convertMessage')) && (await llamadas(p, 'v2_convert_prospect_with_package')).length === 0, 'deja fichar sin paquete');
  await p.click('[data-paq="tanner_2"]');
  revisa((await p.getAttribute('[data-paq="tanner_2"]', 'aria-checked')) === 'true' && /Inscribir · \$850 al mes/.test(await texto(p, '#convertProspect')), 'elegir el paquete no dice la cuota');
  revisa(/Desde \S+ paga \$900 al mes/.test(await texto(p, '#convertPaqTxt')), 'no avisa que el mes que sigue cambia el precio');
  revisa(await p.isVisible('#convertBecaSwitch') && await p.isHidden('#convertBecaBox'), 'Presidencia no ve "Con beca"');
  await p.check('#convertBeca');
  revisa(await p.isVisible('#convertBecaBox') && (await p.getAttribute('#convertBecaFee', 'placeholder')) === 'Mínimo 600', 'la beca no dice el mínimo');
  await p.fill('#convertBecaFee', '500'); await p.fill('#convertBecaReason', 'Apoyo familiar');
  await p.click('#convertProspect');
  revisa(/mínimo del tarifario es \$600/.test(await texto(p, '#convertMessage')), 'deja fichar abajo del mínimo con beca');
  await p.fill('#convertBecaFee', '900'); await p.click('#convertProspect');
  revisa(/no puede pagar más que \$850/.test(await texto(p, '#convertMessage')), 'deja una beca más cara que el precio');
  await p.fill('#convertBecaFee', '600'); await p.fill('#convertBecaReason', 'no'); await p.click('#convertProspect');
  revisa(/por qué tiene beca/.test(await texto(p, '#convertMessage')), 'deja beca sin motivo');
  await p.fill('#convertBecaReason', 'Apoyo familiar autorizado');
  if (CAPTURAS) { await p.evaluate(() => document.getElementById('convertPaqBox').scrollIntoView({ block: 'center' })); await p.waitForTimeout(200); await p.screenshot({ path: `${CAPTURAS}/fichaje-paquete.png` }); }
  await p.click('#convertProspect');
  await p.waitForSelector('.tosdlg-backdrop', { timeout: 3000 }).catch(() => {});
  revisa(/Tanner 2 días: \$600 al mes con beca/.test(await texto(p, '.tosdlg-backdrop')), 'la confirmación no dice paquete y cuota');
  await p.click('.tosdlg-ok'); await p.waitForTimeout(400);
  const [c] = await llamadas(p, 'v2_convert_prospect_with_package');
  revisa(c && c.package_code === 'tanner_2' && c.category_id === 'c12' && c.scholarship_fee === 600 && c.scholarship_reason === 'Apoyo familiar autorizado' && c.prospect_id === 'p5', `manda mal el fichaje: ${JSON.stringify(c)}`);
  revisa((await llamadas(p, 'v2_convert_prospect_to_player')).length === 0, 'usa el fichaje viejo (cuota escrita)');
  revisa(/Santi ya es Tanner/.test(await texto(p, '#fpListo')) && /Tanner 2 días · \$600 al mes/.test(await texto(p, '#fpListo')), 'no avisa con qué paquete quedó');
  revisa((await p.getAttribute('#fpListo .fp-pie a', 'href')) === '/tanner/?id=jugador-nuevo-1', 'no lleva a la ficha del nuevo Tanner');
  await p.close();
}
/* 2. Cambiar de categoría cambia los paquetes */
{
  const p = await abre();
  await p.click('[data-paq="tanner_4"]');
  await p.selectOption('#convertCategory', 'c6');
  revisa((await ops(p)).join() === 'baby_3', `paquetes de T6: ${(await ops(p)).join()}`);
  revisa((await p.$$eval('#convertPaqs [aria-checked="true"]', b => b.length)) === 0, 'se queda elegido un paquete de otra categoría');
  await p.click('[data-paq="baby_3"]'); await p.click('#convertProspect');
  await p.waitForSelector('.tosdlg-backdrop', { timeout: 3000 }).catch(() => {});
  await p.click('.tosdlg-ok'); await p.waitForTimeout(400);
  const [c] = await llamadas(p, 'v2_convert_prospect_with_package');
  revisa(c && c.package_code === 'baby_3' && c.scholarship_fee === null && c.scholarship_reason === null, `sin beca manda mal: ${JSON.stringify(c)}`);
  revisa(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'el fichaje se sale de lado a 390px');
  await p.close();
}
/* 4. Sin Presidencia: sin beca */
{
  const p = await abre({ pres: false });
  await p.click('[data-paq="tanner_4"]');
  revisa(await p.isHidden('#convertBecaSwitch'), 'quien no es Presidencia ve "Con beca"');
  await p.close();
}
/* 5. Club sin paquetes: como antes */
{
  const p = await abre({ paquetes: false });
  revisa(await p.isHidden('#convertPaqBox') && await p.isVisible('#convertFeeLabel'), 'un club sin paquetes ya no puede escribir la cuota');
  await p.fill('#convertFee', '750'); await p.click('#convertProspect');
  await p.waitForSelector('.tosdlg-backdrop', { timeout: 3000 }).catch(() => {});
  await p.click('.tosdlg-ok'); await p.waitForTimeout(400);
  const [c] = await llamadas(p, 'v2_convert_prospect_to_player');
  revisa(c && c.monthly_fee === 750, `sin paquetes no ficha como antes: ${JSON.stringify(c)}`);
  await p.close();
}

/* 6. La ficha en tres pasos */
const T8 = { first_name: 'Bruno', last_name: 'Ávila', guardian_name: 'Laura Medina', registration_type: 'general', category_interest: 'T8', birth_date: `${new Date().getFullYear() - 8}-01-01` };
const foto = async (p, x) => { if (CAPTURAS) { await p.waitForTimeout(300); await p.screenshot({ path: `${CAPTURAS}/${x}.png` }); } };
const alcanza = (p, s) => p.evaluate(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.bottom <= innerHeight && e.contains(x); }, s);
{
  const p = await abre({ inscribir: false, nino: T8 });
  revisa(/8 años/.test(await texto(p, '#prospectMeta')) && (await texto(p, '#fpCat')).trim() === 'T12' && /Laura Medina/.test(await texto(p, '#fpFamilia')) && /Instagram/.test(await texto(p, '#fpFamilia')), 'la portada no dice edad, tutor y de dónde viene');
  revisa(await p.isHidden('#conversionSection') && (await p.$$eval('#prospectDetails dd', d => d.map(x => x.textContent).join())) === '8,T12,Derecha,Falta' && !/—|Scouting|Aviso 20/.test(await texto(p, '.fp-ver')), `su ficha no se lee como ficha: ${await texto(p, '#fpTodo')}`);
  revisa(/Le falta 1 cosa para ser Tanner/.test(await texto(p, '#fpLista')) && /T12, por su edad/.test(await texto(p, '#fpPend')) && /jugador o portero/.test(await texto(p, '#fpPend')), `la portada no dice qué falta: ${await texto(p, '#fpLista')}`);
  revisa(await p.isVisible('.fp-escudo'), 'no sale el escudo del club');
  revisa(await alcanza(p, '#irInscribir'), 'el botón Inscribir no se alcanza sin bajar');
  const g = await p.evaluate(() => { const c = document.querySelector('.fp-cab').getBoundingClientRect(), n = document.querySelector('#prospectName').getBoundingClientRect(), y = [...document.querySelectorAll('#fpEtapas button')].map(b => Math.round(b.getBoundingClientRect().top)); return { cabe: n.top >= c.top && n.bottom <= c.bottom, filas: new Set(y).size, ancho: document.querySelector('#prospectDrawer').scrollWidth <= innerWidth }; });
  revisa(g.cabe && g.filas === 1 && g.ancho, `la estampa se corta, el camino se parte o se desborda: ${JSON.stringify(g)}`);
  if (CAPTURAS) await p.evaluate(async () => { const b = document.querySelector('#prospectPhotoBox'), i = new Image(); i.src = '/brand/tano/foto-ejemplo.webp'; b.replaceChildren(i); await i.decode().catch(() => {}); });
  await foto(p, 'f1-ver');
  await p.click('[data-etapa="contacted"]'); await p.waitForTimeout(200);
  let s = (await llamadas(p, 'v2_update_prospect_followup')).at(-1);
  revisa(s?.status === 'contacted' && (await p.getAttribute('[data-etapa="contacted"]', 'aria-pressed')) === 'true', `un toque no guarda cómo va: ${JSON.stringify(s)}`);
  await p.click('[data-etapa="not_continuing"]');
  revisa(await p.isVisible('#lossReasonSelect') && await p.isVisible('#saveFollowup') && (await llamadas(p, 'v2_update_prospect_followup')).length === 1, 'No continúa guarda sin pedir el motivo');
  await p.click('[data-etapa="trial_scheduled"]');
  await p.waitForTimeout(150);
  const L = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7 + 7); const k = n => { const x = new Date(d); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }; return [k(0), k(2), k(3)]; });
  revisa(await p.isHidden('#lossReasonSelect') && (await p.getAttribute(`#fpCal [data-dia="${L[0]}"]`, 'aria-pressed')) === 'true' && (await p.inputValue('#nextAction')) === `${L[0]}T17:30`, `no trae puesto el siguiente lunes a la hora de su clase: ${await p.inputValue('#nextAction')}`);
  revisa(/¿Qué día viene\?/.test(await texto(p, '#fpSigue')) && /Agendar el lunes/.test(await texto(p, '#saveFollowup')) && (await llamadas(p, 'v2_update_prospect_followup')).length === 1, 'da por hecha una cita que nadie guardó');
  revisa(await p.$$eval('#fpCal button, #fpCal select', b => b.every(x => x.getBoundingClientRect().height >= 44)) && await p.evaluate(() => document.querySelector('#prospectDrawer').scrollWidth <= innerWidth), 'el calendario tiene botones chicos o se desborda');
  await foto(p, 'f1-calendario');
  await p.click(`#fpCal [data-dia="${L[2]}"]`);
  revisa(/ese día no entrena T12/.test(await texto(p, '#fpCal')), 'no avisa que ese día no hay clase');
  await p.click(`#fpCal [data-dia="${L[1]}"]`);
  revisa((await p.inputValue('#nextAction')) === `${L[1]}T17:00` && /Ese día entrena T12/.test(await texto(p, '#fpCal')), 'un toque no cambia el día y su hora');
  await p.selectOption('#fpCal select', '18:00'); await p.click('#saveFollowup'); await p.waitForTimeout(250);
  s = (await llamadas(p, 'v2_update_prospect_followup')).at(-1);
  revisa(s.status === 'trial_scheduled' && s.next_action_at === await p.evaluate(k => new Date(`${k}T18:00`).toISOString(), L[1]), `guarda mal la cita: ${JSON.stringify(s)}`);
  revisa(/Viene el miércoles .*6:00 p\. m\./.test(await texto(p, '#fpSigue')) && await p.isHidden('#fpCal') && await p.isVisible('#fpCambia'), `ya guardada, no la dice: ${await texto(p, '#fpSigue')}`);
  await p.click('#fpCambia');
  revisa((await p.getAttribute(`#fpCal [data-dia="${L[1]}"]`, 'aria-pressed')) === 'true' && (await p.inputValue('#fpCal select')) === '18:00', 'al cambiarla no trae la que ya tenía');
  await p.click('#fpCal [data-mueve="14"]');
  revisa(await p.isEnabled('#fpCal [data-mueve="-14"]') && (await p.inputValue('#nextAction')) === `${L[1]}T18:00`, 'avanzar de semana cambia el día solo');
  await p.evaluate(() => document.querySelector('#fpTodo').scrollIntoView()); await foto(p, 'f1-ficha');
  await p.click('#irInscribir');
  revisa((await p.inputValue('#convertCategory')) === 'c12' && /por su edad/.test(await texto(p, '#fpCatPor')), 'T8 ya no existe y no toma la categoría de su edad');
  revisa((await ops(p)).length === 0 && /jugador o portero/.test(await texto(p, '#convertPaqs')), 'enseña paquetes antes de saber si es portero');
  await p.click('#convertProspect');
  revisa(/jugador o portero/.test(await texto(p, '#convertMessage')), 'no pregunta si es portero');
  revisa(/Falta: si es jugador o portero, cuántos días viene/.test(await texto(p, '#fpTeFalta')), 'junto al botón no dice qué falta');
  await p.click('[data-portero="si"]');
  revisa(await p.isHidden('#convertMessage'), 'el aviso se queda después de contestar');
  revisa((await ops(p)).join() === 'porteros_4' && await p.isHidden('#fpPosCampo'), 'portero no enseña sólo sus paquetes');
  await p.click('[data-portero="no"]'); await p.click('[data-paq="tanner_4"]'); await p.selectOption('#convertPosition', 'Mediocampista');
  revisa((await p.$$eval('#fpPortero button', b => b.map(x => x.textContent.trim()).join())) === 'Jugador,Portero' && /¿Qué es\?/.test(await texto(p, '#fpPorteroBox')), 'sigue preguntando sí o no');
  revisa(/Escoge su número/.test(await texto(p, '#fpTeFalta')), 'no recuerda escoger número');
  await foto(p, 'f2-inscribir');
  await p.click('#convertJerseySug [data-num="8"]');
  revisa(await p.$$eval('#fpNivel i', i => i.length === 4 && i.every(x => x.classList.contains('lleno'))), 'la barra no se llena al contestar todo');
  revisa(await p.$$eval('#fpPortero button, #convertPaqs button', b => b.length === 4 && b.every(x => x.getBoundingClientRect().height >= 110)), 'las fichas para elegir no son grandes');
  const nums = await p.$$eval('#convertJerseySug [data-num]', b => b.map(x => x.dataset.num));
  revisa(nums.length === 98 && nums.slice(-2).join() === '7,10' && !nums.includes('3') && !/premio/i.test(await texto(p, '#fpNumBox')), `números que no debían salir: ${nums.length}`);
  revisa(/¡El 8 es suyo!/.test(await texto(p, '#fpNumTxt')), 'Presidencia no lo da directo');
  revisa((await p.textContent('#fpCamisaNum')) === '8' && (await p.inputValue('#convertJersey')) === '8' && (await p.textContent('#fpCamisaNom')) === 'BRUNO', 'la camiseta no enseña su número y nombre');
  await p.waitForTimeout(600); await foto(p, 'f2b-camiseta');
  revisa(await alcanza(p, '#convertProspect') && /Todo listo/.test(await texto(p, '#fpTeFalta')), 'el botón final no se alcanza o no dice que ya está');
  const chico = await p.$$eval('#conversionSection button', b => b.filter(x => x.offsetParent && x.getBoundingClientRect().height < 44).map(x => x.textContent));
  revisa(!chico.length, `botones de menos de 44 px: ${chico}`);
  await p.click('#fpAtras'); await p.click('#irInscribir');
  revisa((await p.getAttribute('[data-paq="tanner_4"]', 'aria-checked')) === 'true', 'regresar borra lo que ya había elegido');
  await p.click('#convertProspect'); await p.click('.tosdlg-ok'); await p.waitForSelector('.fp-heroe');
  const [c] = await llamadas(p, 'v2_convert_prospect_with_package');
  revisa(c?.player_position === 'Mediocampista' && c.package_code === 'tanner_4' && (await llamadas(p, 'v2_complete_prospect')).length === 0, `inscribe mal: ${JSON.stringify(c)}`);
  if (CAPTURAS) await p.waitForTimeout(500);
  await foto(p, 'f3-listo');
  await p.click('[data-fp-otro]'); revisa(await p.isHidden('#prospectDrawer'), 'no regresa a Fichajes');
  await p.close();
}
{
  const p = await abre({ nino: { ...T8, birth_date: null, dominant_foot: null, registration_type: 'goalkeeper' } });
  revisa(/dos datos/.test(await texto(p, '#fpFalta')) && (await p.getAttribute('[data-portero="si"]', 'aria-checked')) === 'true', 'no pide lo que falta o no trae que es portero');
  await p.click('#convertProspect');
  revisa(/Falta cuándo nació/.test(await texto(p, '#convertMessage')) && (await llamadas(p, 'v2_convert_prospect_with_package')).length === 0, 'inscribe sin fecha de nacimiento');
  await p.selectOption('.fn-anio', String(new Date().getFullYear() - 6)); await p.selectOption('.fn-mes', { index: 1 }); await p.selectOption('.fn-dia', { index: 1 });
  revisa((await p.inputValue('#convertCategory')) === 'c6', `al poner su fecha no elige categoría: ${await p.inputValue('#convertCategory')}`);
  await p.click('[data-pierna="left"]'); await foto(p, 'f4-falta'); await p.click('[data-paq="porteros_4"]'); await p.click('#convertProspect'); await p.click('.tosdlg-ok'); await p.waitForSelector('.fp-heroe');
  const orden = await p.evaluate(() => window.__rpc.map(x => x.n).filter(x => /complete|convert/.test(x)).join());
  const [d] = await llamadas(p, 'v2_complete_prospect'), [c] = await llamadas(p, 'v2_convert_prospect_with_package');
  revisa(orden === 'v2_complete_prospect,v2_convert_prospect_with_package' && d.dominant_foot === 'left' && /-01-01$/.test(d.birth_date) && c.player_position === 'Portero', `datos que faltan: ${orden} ${JSON.stringify(d)}`);
  await p.close();
}

{ // Quien no es Presidencia: no le salen el 7 ni el 10 y queda por aprobar.
  const p = await abre({ pres: false, nino: { ...T8, registration_type: 'player' } });
  await p.click('[data-paq="tanner_4"]'); await p.waitForSelector('#convertJerseySug [data-num]');
  revisa(!(await p.$('#convertJerseySug [data-num="7"], #convertJerseySug [data-num="10"]')), 'enseña el 7 o el 10 a quien no es Presidencia');
  await p.click('#convertJerseySug [data-num="22"]');
  revisa(/Falta aprobación del club/.test(await texto(p, '#fpNumTxt')), 'no avisa que falta aprobación');
  await p.waitForTimeout(400); await foto(p, 'f5-aprobacion');
  await p.click('#convertProspect'); await p.click('.tosdlg-ok'); await p.waitForSelector('.fp-heroe');
  revisa(/Número 22 \(falta aprobación del club\)/.test(await texto(p, '#fpListo')), 'al terminar no dice que falta aprobación');
  await p.close();
}
{ // Presidencia aprueba desde Fichajes.
  const p = await abre({ inscribir: false, pend: [{ playerId: 'j9', name: 'Bruno Ávila', number: '22', category: 'T12' }] });
  await p.click('#closeProspect'); await p.waitForSelector('#fxNumeros article');
  await p.evaluate(() => scrollTo(0, 0)); await foto(p, 'f6-aprobar');
  await p.click('[data-num-aprueba]'); await p.waitForSelector('#fxNumeros', { state: 'hidden' });
  const [a] = await llamadas(p, 'v2_approve_jersey');
  revisa(a?.player_id === 'j9' && a.number === '22', `no aprueba el número: ${JSON.stringify(a)}`);
  await p.close();
}

await nav.close(); srv.close();
if (errores.length) { console.error(errores.map(e => ' - ' + e).join('\n')); console.error(`Fichaje con paquete FAILED · ${errores.length} de ${n}`); process.exit(1); }
console.log(`Fichaje con paquete OK · ${n} revisiones: paquete por categoría, cuota del tarifario, beca con mínimo, club sin paquetes y la ficha en tres pasos`);
