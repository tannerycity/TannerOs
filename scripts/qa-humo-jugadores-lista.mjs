/* JUGADORES: LISTA ESTILO CONTACTOS Y DESLIZAR PARA COBRAR (19/11/2026).
 *
 * Presidencia: "dale con A más B".
 *   A · Cada Tanner es un renglón: foto chiquita, nombre, número y posición, y
 *       un punto rojo si le falta algo, con qué es en la línea de abajo. Las
 *       tarjetas con foto siguen a un toque ("Tarjetas") y se recuerda.
 *   B · Deslizar un renglón a la izquierda enseña WhatsApp sin abrir
 *       la ficha. El teléfono del tutor se pide hasta tocar WhatsApp.
 *
 * Levanta /v2/jugadores/ REAL con un Supabase falso y revisa, como
 * Presidencia y como profe:
 *   1. La lista es la vista por defecto, con renglones de 44 px o más.
 *   2. Punto rojo y motivo sólo para quien tiene avisos; el profe no los ve.
 *   3. "Tarjetas" vuelve a las tarjetas con foto y se recuerda al recargar.
 *   4. Deslizar enseña WhatsApp; soltar a medias no. Separación total
 *      (19/11/2026): en Jugadores no se cobra ni se ve dinero (vive en Taquilla).
 *   5. Después de deslizar, el toque no abre la ficha; un toque normal sí.
 *   6. WhatsApp abre el chat del tutor con el mensaje del club.
 *   7. Nadie ve Cobrar en Jugadores.
 *
 * TÉCNICAS (ISTQB, nivel Foundation):
 *   · Tabla de decisión (quién ve qué). Condiciones: ve dinero (billing o
 *     accounting) × ve expediente (jugadores_estado).
 *       R1 Presidencia  sí/sí  → motivo por expediente; sin dinero ni Cobrar.
 *       R2 Taquilla     sí/no  → sin motivos (aunque la lista traiga saldo), sin Cobrar.
 *       R3 Profe        no/no  → sin motivos, sin Cobrar; WhatsApp sí.
 *   · Valores frontera del deslizar: el umbral es la mitad del ancho de las
 *     acciones. Se prueba umbral − 12 px (no abre) y umbral + 12 px (abre).
 *   · Transición de estados del renglón: cerrado → abierto (deslizar) →
 *     cerrado (tocar fuera); abierto A + deslizar B → A cerrado, B abierto.
 *   · Partición de equivalencia de la posición: portero, defensa, lateral,
 *     medio, extremo, delantero y una clase inválida (texto libre) → placa.
 *   · Adivinación de errores: sin dorsal ("–"), tutor sin teléfono
 *     ("Sin teléfono"), saldo en la lista que no debe enseñarse.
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

const MODS = {
  Presidencia:{ my:[['players',true],['billing',true],['accounting',true],['jugadores_familia',true],['jugadores_estado',true]],
                nav:[['jugadores',true],['cobranza',true],['contabilidad',true],['taquilla',true]] },
  Formadores:{ my:[['players',true]], nav:[['jugadores',true],['asistencia',true]] },
  Taquilla:{ my:[['players',false],['billing',true]], nav:[['jugadores',true],['taquilla',true]] }
};
// R2 + h96: la lista ya trae saldo y teléfono. Posiciones para la partición.
const JUG_H96 = [
  { id:'t1', first_name:'Leo', last_name:'Ríos', status:'active', status_value:'active', category:'T10', jersey_number:'1', player_position:'Portero', docs_missing:2, data_consent:false, image_consent_status:'sin_preguntar', balance_due:1600, guardian_phone:'4775550001' },
  { id:'t2', first_name:'Sara', last_name:'Paz', status:'active', status_value:'active', category:'T10', jersey_number:'3', player_position:'Defensa central', docs_missing:0, data_consent:true, image_consent_status:'autoriza', balance_due:0.01 },
  { id:'t3', first_name:'Hugo', last_name:'Sol', status:'active', status_value:'active', category:'T10', jersey_number:'2', player_position:'Lateral derecho', docs_missing:0, data_consent:true, image_consent_status:'autoriza', balance_due:0 },
  { id:'t4', first_name:'Iván', last_name:'Mar', status:'active', status_value:'active', category:'T10', jersey_number:'8', player_position:'Medio', docs_missing:0, data_consent:true, image_consent_status:'autoriza', balance_due:null },
  { id:'t5', first_name:'Eva', last_name:'Luz', status:'active', status_value:'active', category:'T10', jersey_number:'11', player_position:'Extremo', docs_missing:0, data_consent:true, image_consent_status:'autoriza' },
  { id:'t6', first_name:'Noé', last_name:'Gil', status:'active', status_value:'active', category:'T10', jersey_number:'', player_position:'Libero', docs_missing:0, data_consent:true, image_consent_status:'autoriza' }
];
const JUGADORES = [
  { id:'p1', first_name:'Marcelo', last_name:'Pedroza Ortiz', status:'active', status_value:'active', category:'T10', jersey_number:'7', player_position:'Portero', docs_missing:1, data_consent:true, image_consent:false, image_consent_status:'no_autoriza' },
  { id:'p2', first_name:'Ana', last_name:'Luna', status:'active', status_value:'active', category:'T10', jersey_number:'10', player_position:'Delantera', photo_path:'a/p2.jpg', photo_thumb_path:'a/p2-thumb.jpg', photo_bucket:'tanneros-private', docs_missing:0, data_consent:true, image_consent:true, image_consent_status:'autoriza' },
  { id:'p3', first_name:'Iker', last_name:'Flores', status:'active', status_value:'active', category:'T12', jersey_number:'4', docs_missing:0, data_consent:true, image_consent:true, image_consent_status:'autoriza', needs_review:true }
];

let fallos = 0, corridas = 0;
const revisa = (n, ok, d) => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d !== undefined ? `\n   ${typeof d === 'string' ? d : JSON.stringify(d)}` : ''}`); } };
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
const errores = [];

async function abre(rol, ctx, jug = JUGADORES, ruta = '/v2/jugadores/') {
  const p = await ctx.newPage();
  p.on('pageerror', e => errores.push(`[${rol}] ${e.message}`));
  await p.addInitScript(({ rol, m, JUG }) => {
    window.__llamadas = [];
    const mk = l => l.map(([c, w]) => ({ module_code: c, enabled: true, can_read: true, can_write: w }));
    const R = {
      v2_my_context: [{ user_id: 'u1', display_name: 'Mich', organization_id: 'o1', organization_name: 'Tannery City FC', role: rol, is_owner: rol === 'Presidencia' }],
      v2_my_modules: mk(m.my), v2_my_navigation: mk(m.nav), v2_can_set_joined_at: false,
      v2_players: JUG, v2_categories: [], v2_withdrawal_requests: [], v2_benefit_requests: [],
      v2_player_profile: { player: { id: 'p2', firstName: 'Ana', lastName: 'Luna', status: 'active', category: 'T10' },
        guardians: [{ firstName: 'Laura', lastName: 'Luna', name: 'Laura Luna', phone: '4771112233', isPrimary: true }] }
    };
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (n, params) => { window.__llamadas.push({ n, params }); return { data: R[n] ?? null, error: null }; },
      storage: { from: () => ({ createSignedUrl: async () => ({ data: null }), createSignedUrls: async () => ({ data: [] }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { rol, m: MODS[rol], JUG: jug });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('https://wa.me/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>wa</p>' }));
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: 'const px=c=>"data:image/svg+xml,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"><rect width="60" height="90" fill="${c}"/></svg>`);export async function getSignedPhotoUrls(s,b,r){return Object.fromEntries((r||[]).map(x=>[x,px("teal")]));}export async function getSignedPhotoUrl(s,b,r){return /thumb/.test(r)?px("teal"):px("navy");}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  await p.goto(`${BASE}${ruta}`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#playerList .jcard', { timeout: 8000 });
  await p.waitForTimeout(300);
  return p;
}
async function desliza(p, id, cuanto) {
  const b = await p.$(`.jrow[data-player-id="${id}"]`);
  await b.evaluate(el => el.scrollIntoView({ block: 'center' })); await p.waitForTimeout(150);
  const r = await b.boundingBox();
  const y = r.y + r.height / 2, x = r.x + r.width - 30;
  await p.mouse.move(x, y); await p.mouse.down();
  for (let i = 1; i <= 8; i++) await p.mouse.move(x - (cuanto * i / 8), y);
  await p.mouse.up(); await p.waitForTimeout(300);
}
const abierto = (p, id) => p.$eval(`.jrow[data-player-id="${id}"]`, b => b.parentElement.classList.contains('abierto'));

/* ---------- Presidencia ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await abre('Presidencia', ctx);
  const filas = await p.$$eval('#playerList .jrow', bs => bs.map(b => ({ id: b.dataset.playerId, txt: b.innerText.replace(/\s+/g, ' ').trim(), alto: b.getBoundingClientRect().height, punto: !!b.querySelector('.jrow-txt small.falta') })));
  revisa('1. la lista es la vista por defecto: un renglón por Tanner', filas.length === 3 && await p.isVisible('#vistaJugadores [data-vista-jug="lista"][aria-pressed="true"]'), filas);
  revisa('1. cada renglón mide lo que un dedo', filas.every(f => f.alto >= 44), filas.map(f => f.alto));
  const m = filas.find(f => f.id === 'p1'), a = filas.find(f => f.id === 'p2'), i = filas.find(f => f.id === 'p3');
  revisa('A. dorsal, nombre y posición en placa (como el FIFA)', /^7\b/.test(m?.txt) && /MARCELO PEDROZA ORTIZ/i.test(m?.txt) && /\bPOR\b/.test(m?.txt) && /\bDEL\b/.test(a?.txt || ''), { m, a });
  revisa('2. el motivo para quien le falta algo del expediente', m?.punto && /Falta 1 documento/.test(m?.txt), m);
  revisa('separación: el cobro sin configurar no sale en Jugadores (es de Taquilla)', i && !i.punto && !/Cobro sin configurar/.test(i.txt), i);
  revisa('2. sin punto para quien está completa', a && !a.punto, a);

  // B · Deslizar
  const umbral = await p.$eval('.jrow[data-player-id="p2"]', b => b.parentElement.querySelector('.jrow-acciones').getBoundingClientRect().width / 2);
  await desliza(p, 'p2', umbral - 12);
  revisa('frontera: umbral − 12 px no abre', !(await abierto(p, 'p2')), umbral);
  await desliza(p, 'p2', umbral + 12);
  revisa('frontera: umbral + 12 px abre', await abierto(p, 'p2'), umbral);
  await p.click('.cat-head h3');
  await desliza(p, 'p2', 40);
  revisa('4. soltar a medias no deja abierto', !(await abierto(p, 'p2')));
  await desliza(p, 'p2', 220);
  revisa('4. deslizar a la izquierda enseña WhatsApp', await abierto(p, 'p2') && await p.isVisible('.jrow-wrap.abierto .jrow-acc.wa'));
  revisa('7. separación: Presidencia tampoco ve Cobrar en Jugadores', !(await p.$('.jrow-acc.cobrar')));
  revisa('5. después de deslizar, la ficha no se abrió', !(await p.evaluate(() => document.getElementById('profilePanel')?.classList.contains('open'))));
  await desliza(p, 'p1', 220);
  revisa('4. abrir otro renglón cierra el anterior', await abierto(p, 'p1') && !(await abierto(p, 'p2')));
  await p.click('.cat-head h3');
  revisa('4. tocar fuera cierra el renglón abierto', !(await abierto(p, 'p1')));

  // 6 · WhatsApp
  await desliza(p, 'p2', 220);
  await Promise.all([p.waitForURL(/wa\.me/, { timeout: 5000 }).catch(() => {}), p.click('.jrow-wrap.abierto .jrow-acc.wa')]);
  const url = decodeURIComponent(p.url());
  revisa('6. WhatsApp abre el chat del tutor con el mensaje del club', /^https:\/\/wa\.me\/524771112233\?text=Hola Laura, le escribimos de Tannery City FC sobre Ana\./.test(url), url);

  // 5 · Toque normal abre la ficha; 3 · Tarjetas
  await p.goto(`${BASE}/v2/jugadores/`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#playerList .jrow', { timeout: 8000 });
  await p.click('.jrow[data-player-id="p2"]');
  revisa('5. un toque normal abre su vista rápida, que lleva a su pantalla', await p.getAttribute('#tarjetaTanner .tj-ver', 'href').catch(() => null) === '/tanner/?id=p2');
  // h164 · La foto de la vista rápida se ve en grande, con la original.
  await p.click('#tarjetaTanner .tj-foto');
  const enGrande = await p.waitForFunction(() => /navy/.test(document.querySelector('#fotoGrande img')?.src || ''), null, { timeout: 5000 }).then(() => true, () => false);
  await p.keyboard.press('Escape');
  revisa('5b. tocar la foto la abre en grande y Escape regresa a la vista rápida', enGrande && !(await p.$('#fotoGrande')) && !!(await p.$('#tarjetaTanner .tj-ver')));
  await p.goto(`${BASE}/v2/jugadores/`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#playerList .jrow', { timeout: 8000 });
  await p.click('[data-vista-jug="tarjetas"]');
  revisa('3. "Tarjetas" vuelve a las tarjetas con foto', (await p.$$('#playerList .jrow')).length === 0 && (await p.$$('#playerList .jcard')).length === 3);
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('#playerList .jcard', { timeout: 8000 });
  // La categoría más larga del club, completa y sin que el número la tape.
  const tapadas = await p.$$eval('#playerList .jcard', cs => { cs[0].querySelector('.jcard-cat').textContent = 'Mini Baby Tanner'; return cs.filter(c => { const n = c.querySelector('.jcard-num').getBoundingClientRect(), k = c.querySelector('.jcard-cat'), r = k.getBoundingClientRect(), q = c.getBoundingClientRect(); return !(r.top >= n.bottom || r.left >= n.right || r.right <= n.left) || r.right > q.right || k.scrollWidth > k.clientWidth + 1; }).length; });
  revisa('3. en la tarjeta se lee la categoría completa, sin que la tape el número', tapadas === 0, tapadas);
  revisa('3. y se recuerda al volver', (await p.$$('#playerList .jrow')).length === 0 && await p.isVisible('[data-vista-jug="tarjetas"][aria-pressed="true"]'));
  await p.click('[data-vista-jug="lista"]');
  revisa('3. "Lista" regresa a los renglones', (await p.$$('#playerList .jrow')).length === 3);
  revisa('sin scroll horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await ctx.close();
}

/* ---------- Profe ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await abre('Formadores', ctx);
  revisa('2. el profe no ve puntos de expediente', (await p.$$('#playerList .jrow-txt small.falta')).length === 0 && (await p.$$('#playerList .jrow')).length === 3);
  await desliza(p, 'p2', 220);
  revisa('7. el profe desliza y ve WhatsApp, sin Cobrar', await abierto(p, 'p2') && !(await p.$('.jrow-wrap.abierto .jrow-acc.cobrar')) && await p.isVisible('.jrow-wrap.abierto .jrow-acc.wa'));
  await ctx.close();
}

/* ---------- R2 Taquilla (la lista trae saldo y teléfono) ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await abre('Taquilla', ctx, JUG_H96);
  const f = await p.$$eval('#playerList .jrow', bs => Object.fromEntries(bs.map(b => [b.dataset.playerId, { txt: b.innerText.replace(/\s+/g, ' ').trim(), punto: !!b.querySelector('.jrow-txt small.falta'), pos: b.querySelector('.jrow-pos')?.textContent || '', num: b.querySelector('.jrow-num')?.textContent || '', motivo: b.querySelector('.jrow-txt small')?.textContent || '' }])));
  revisa('R2 + separación: aunque la lista traiga saldo, Jugadores no enseña dinero', Object.values(f).every(x => !x.punto && !/Debe|\$/.test(x.txt)), f);
  revisa('partición de posición: POR, DEF, LAT, MED, EXT y texto libre (LIB)', f.t1?.pos === 'POR' && f.t2?.pos === 'DEF' && f.t3?.pos === 'LAT' && f.t4?.pos === 'MED' && f.t5?.pos === 'EXT' && f.t6?.pos === 'LIB', Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.pos])));
  { // Un renglón aparte, para no mover los conteos de los demás casos.
    const q = await abre('Taquilla', ctx, [{ ...JUG_H96[3], id:'m1', player_position:'Medio defensivo' }, { ...JUG_H96[1], id:'m2', player_position:'Defensa central' }]);
    const pl = await q.$$eval('#playerList .jrow', bs => Object.fromEntries(bs.map(b => [b.dataset.playerId, b.querySelector('.jrow-pos')?.textContent])));
    revisa('"Medio defensivo" dice MED y "Defensa central" sigue en DEF', pl.m1 === 'MED' && pl.m2 === 'DEF', pl); await q.close();
  }
  // 24/12/2026: Mediocampista es posición buena; "Medio" cuenta ahí y no en "Etiqueta vieja".
  const filtros = await p.$$eval('#filtrosRapidos .fr-pos button', bs => bs.map(b => b.getAttribute('aria-label')));
  revisa('filtro de posición: cuatro, y "Medio" cuenta en Medios', filtros.length === 4 && filtros.includes('Medios, 1'), filtros);
  revisa('error típico: sin dorsal sale "–", no un hueco', f.t6?.num === '–', f.t6);
  await desliza(p, 't1', 220);
  revisa('R2: Taquilla desliza y ve WhatsApp, sin Cobrar', await p.isVisible('.jrow-wrap.abierto .jrow-acc.wa') && !(await p.$('.jrow-acc.cobrar')));
  await Promise.all([p.waitForURL(/wa\.me/, { timeout: 5000 }).catch(() => {}), p.click('.jrow-wrap.abierto .jrow-acc.wa')]);
  revisa('h96: con el teléfono en la lista, WhatsApp abre sin pedir la ficha', /wa\.me\/524775550001/.test(p.url()) && !(await p.evaluate(() => (window.__llamadas || []).some(l => l.n === 'v2_player_profile')).catch(() => true)), p.url());
  await ctx.close();
}
/* ---------- Error típico: tutor sin teléfono ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await abre('Formadores', ctx);
  await p.evaluate(() => { const r = window.__fakeSupabase.rpc; window.__fakeSupabase.rpc = async (n, params) => n === 'v2_player_profile' ? { data: { player: { firstName: 'Ana' }, guardians: [{ phone: null, isPrimary: true }] }, error: null } : r(n, params); });
  await desliza(p, 'p2', 220);
  await p.click('.jrow-wrap.abierto .jrow-acc.wa');
  await p.waitForTimeout(400);
  revisa('error típico: sin teléfono, el botón lo dice y no abre nada', /Sin teléfono/.test(await p.textContent('.jrow-wrap.abierto .jrow-acc.wa')) && !/wa\.me/.test(p.url()));
  await ctx.close();
}

/* Credencial Tanner (01/12/2026, h110): "Credenciales" en el encabezado de la
   categoría baja un PDF con las de sus Tanners activos (4 por hoja). */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const conBaja = [...JUGADORES, { id: 'p9', first_name: 'Beto', last_name: 'Baja', status: 'withdrawn', status_value: 'withdrawn', category: 'T10', jersey_number: '9', docs_missing: 0 }];
  const p = await abre('Presidencia', ctx, conBaja);
  await p.evaluate(() => { const r = window.__fakeSupabase.rpc; window.__fakeSupabase.rpc = async (n, params) => n === 'v2_credenciales' ? (window.__llamadas.push({ n, params }), { data: { p1: 'AbCdEfGhIjKlMnOpQrSt01', p2: 'AbCdEfGhIjKlMnOpQrSt02' }, error: null }) : r(n, params); });
  // Rediseño (01/12/2026): un "···" por categoría abre una hoja con Credenciales y Números libres.
  revisa('[Credencial] cada categoría trae su "···" y ya no las dos ligas sueltas', !!(await p.$('[data-catmas="T10"]')) && !!(await p.$('[data-catmas="T12"]')) && !(await p.$('.cat-head .cred-link, .cat-head .free-link')));
  await p.click('[data-catmas="T10"]');
  const hoja = await p.evaluate(() => ({ abierta: !document.getElementById('catHoja').hidden, tit: document.getElementById('catHojaTit').textContent, txt: document.getElementById('catHojaBody').innerText.replace(/\s+/g, ' ') }));
  revisa('[Credencial] la hoja dice la categoría y cuántos Tanners lleva', hoja.abierta && hoja.tit === 'T10' && /Credenciales 2 Tanners/.test(hoja.txt) && /Números libres/.test(hoja.txt), JSON.stringify(hoja));
  const [descarga] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.click('#catHoja .cred-link[data-credcat="T10"]')]);
  revisa('[Credencial] al elegir, la hoja se cierra', await p.isHidden('#catHoja'));
  revisa('[Credencial] baja el PDF de la categoría', descarga?.suggestedFilename() === 'Credenciales-T10.pdf', descarga?.suggestedFilename());
  const pedidos = await p.evaluate(() => window.__llamadas.filter((l) => l.n === 'v2_credenciales').map((l) => l.params.players));
  revisa('[Credencial] sólo pide los activos de esa categoría (no el de baja ni los de T12)', JSON.stringify(pedidos) === JSON.stringify([['p1', 'p2']]), pedidos);
  revisa('[Credencial] no abre "Números libres"', !(await p.isVisible('#freeNumsModal').catch(() => false)));
  await p.click('[data-catmas="T10"]'); await p.click('#catHoja .free-link');
  const tablero = await p.evaluate(() => ({ abierto: !document.getElementById('numPicker').classList.contains('hidden'), tit: document.getElementById('numPickerTitle').textContent, ocupados: [...document.querySelectorAll('#numGrid .num-cell.taken')].map((c) => c.firstChild.textContent).join(',') }));
  revisa('[Números libres] desde el "···": dice cuántos quedan; el #9 de Beto (baja) queda libre', tablero.abierto && tablero.tit === '28 números libres' && tablero.ocupados === '7,10' && await p.isHidden('#catHoja'), JSON.stringify(tablero));
  await p.click('#numPicker [data-close-num]');
  await p.click('[data-catmas="T12"]'); await p.keyboard.press('Escape');
  revisa('[Credencial] Escape cierra la hoja de la categoría', await p.isHidden('#catHoja'));
  await ctx.close();
}

/* Filtros estilo Apple (26/12/2026): lo de diario en dos renglones que no se
   mueven, lo demás en una hoja, y el conteo siempre igual a la lista. */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.CAPTURAS ? 2 : 1 });
  const J = [];
  const mete = (n, cat, pos, x = {}) => { for (let i = 0; i < n; i++) J.push({ id: `f${J.length}`, code: `T${J.length}`, first_name: 'Niño', last_name: cat === 'Baby Tanner' ? 'Alejandro Montemayor Villalobos' : `Prueba ${J.length}`, status: 'active', status_value: 'active', category: cat, player_position: pos, jersey_number: String(J.length + 1), sex: 'M', birth_date: '2017-05-05', data_consent: true, has_guardian_email: true, photo_path: 'x', docs_missing: 0, ...x }); };
  mete(2, 'Baby Tanner', 'Defensa'); mete(1, 'Baby Tanner', 'Portero', { sex: 'F' }); mete(2, 'T6', 'Mediocampista'); mete(3, 'T10', 'Portero', { docs_missing: 2 });
  mete(1, 'T10', 'Medio defensivo'); mete(1, 'T10', 'Medio ofensivo', { benefit_active: true, benefit_type: 'scholarship_full' }); mete(2, 'T12', 'Delantero'); mete(1, 'T8', 'Defensa', { status: 'withdrawn', status_value: 'withdrawn' });
  const p = await abre('Presidencia', ctx, J);
  const ve = () => p.$$eval('#playerList [data-player-id]', b => b.length), dice = async () => Number((await p.textContent('.fsum-count')).match(/\d+/)[0]);
  const lab = s => p.$$eval(`#filtrosRapidos ${s} button`, b => b.map(x => x.getAttribute('aria-label')).join('|'));
  const foto = async n => { if (process.env.CAPTURAS) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.CAPTURAS}/${n}.png` }); } };
  revisa('[Filtros] categorías y posiciones a la vista, con su número', (await lab('.fr-cats')) === 'Todas las categorías, 12|Baby Tanner, 3|T6, 2|T10, 5|T12, 2' && (await lab('.fr-pos')) === 'Porteros, 4|Defensas, 2|Medios, 4|Delanteros, 2', [await lab('.fr-cats'), await lab('.fr-pos')]);
  const alto = await p.$eval('#filterBar', e => e.getBoundingClientRect().height);
  revisa('[Filtros] ocupan menos de 200 px y nada se desborda', alto < 200 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), alto);
  revisa('[Filtros] todo botón mide 44 px o más', await p.$$eval('.fr-busca button, #filterBar button', b => b.every(x => { const r = x.getBoundingClientRect(); return r.height >= 44 && r.width >= 44; })));
  revisa('[Filtros] ningún texto sale cortado', await p.$$eval('#filtrosRapidos span', s => s.every(x => x.scrollWidth <= x.parentElement.clientWidth)));
  await p.evaluate(() => document.querySelector('.plantilla-header').scrollIntoView()); await p.evaluate(() => scrollBy(0, -130)); await foto('j1-filtros');
  const hueco = () => p.evaluate(() => document.querySelector('#playerList').getBoundingClientRect().top - document.querySelector('#filterBar').getBoundingClientRect().top);
  revisa('[Plantilla] ningún nombre se corta, ni el más largo', await p.$$eval('#playerList .jcard-name', n => n.every(x => x.scrollWidth <= x.clientWidth && x.scrollHeight <= x.clientHeight + 2)));
  revisa('[Plantilla] cada renglón dice posición y edad una sola vez', await p.$$eval('#playerList .jrow', r => r.every(x => x.querySelectorAll('.jrow-pos').length === 1 && /9 años/.test(x.textContent) && !/Defensa|Portero|Medio/.test(x.innerText))));
  revisa('[Plantilla] T6 va antes que T10', (await p.$$eval('.cat-head h3', h => h.map(x => x.textContent.split(' ·')[0]).join())) === 'Baby Tanner,T6,T10,T12');
  revisa('[Plantilla] en celular hay un solo buscador', await p.isHidden('#search') && await p.isVisible('#shellSearch'));
  await p.evaluate(() => document.querySelectorAll('.cat-section')[2].scrollIntoView()); await p.waitForTimeout(150); await foto('k2-bajando');
  revisa('[Plantilla] la categoría se queda pegada bajo la barra al bajar', await p.evaluate(() => { const b = document.querySelector('.tos-topbar').getBoundingClientRect().bottom; return [...document.querySelectorAll('.cat-head')].some(h => Math.abs(h.getBoundingClientRect().top - b) < 2); }));
  await p.evaluate(() => scrollTo(0, 0)); await foto('k1-arriba');
  const antes = await hueco();
  await p.click('[data-filtro="cat:T10"]'); await p.click('[data-filtro="pos:Medio"]');
  revisa('[Filtros] T10 + Medios junta los tres tipos de medio', await ve() === 2 && await dice() === 2, await ve());
  revisa('[Filtros] al filtrar no brinca la pantalla', Math.abs(await hueco() - antes) < 2, [antes, await hueco()]);
  await foto('j2-elegido');
  await p.click('[data-filtro="pos:Medio"]'); revisa('[Filtros] tocar otra vez lo quita', await ve() === 5);
  await p.click('[data-quitar="todo"]:visible'); revisa('[Filtros] Limpiar regresa a todos', await ve() === 12 && !(await p.$('#filterSummary .fsum-clear')));
  await p.click('#abreFiltros'); await foto('j3-hoja');
  revisa('[Filtros] la hoja abre con cinco entradas y sin repetir posiciones', (await p.$$('#facetTabs .facet-tab')).length === 5 && !/Cancha|Sin posición/.test(await p.innerText('#filtrosHoja')), await p.innerText('#filtrosHoja'));
  revisa('[Filtros] dice cuántos tienen papeles pendientes', /3 con algo pendiente/.test(await p.textContent('[data-facet="expediente"]')));
  await p.click('[data-facet="expediente"]'); await p.click('[data-filtro="stat:nodocs"]'); await foto('j4-papeles');
  revisa('[Filtros] el botón dice cuántos verás', (await p.textContent('#fhVer')) === 'Ver 3 Tanners' && await p.isVisible('#fhLimpia'), await p.textContent('#fhVer'));
  revisa('[Filtros] en la hoja no salen opciones en cero ni botones chicos', await p.$$eval('#filtrosHoja button', b => b.filter(x => x.offsetParent).every(x => x.getBoundingClientRect().height >= 44 && !x.disabled)));
  await p.click('#fhAtras'); revisa('[Filtros] ‹ regresa sin perder lo elegido', await p.isVisible('[data-facet="imagen"]') && (await p.textContent('#fhVer')) === 'Ver 3 Tanners');
  await p.click('#fhVer'); revisa('[Filtros] afuera queda marcado qué hay puesto', await p.isHidden('#filtrosHoja') && (await p.textContent('#filtrosN')) === '1' && /Sin documentos/.test(await p.textContent('#filterSummary')) && await ve() === 3);
  await p.setViewportSize({ width: 1280, height: 844 });
  await p.fill('#search', 'Prueba 5'); revisa('[Filtros] el conteo sigue a la búsqueda', await ve() === 1 && await dice() === 1, [await ve(), await dice()]);
  await p.fill('#search', ''); await p.setViewportSize({ width: 390, height: 844 }); await p.click('.fsum-pill[data-quitar="stat"]'); revisa('[Filtros] la × quita sólo eso', await ve() === 12);
  await p.click('#abreFiltros'); await p.click('[data-filtro="stat:withdrawn"]'); await p.keyboard.press('Escape');
  revisa('[Filtros] Bajas con sus propias categorías; Escape cierra', await ve() === 1 && await p.isHidden('#filtrosHoja') && await p.isVisible('#search') && !(await p.$('.fr-cats')), await lab('.fr-pos'));
  await p.click('#abreFiltros'); await p.click('[data-filtro="stat:active"]'); await p.click('[data-facet="perfil"]'); await p.click('[data-demo="sex:F"]'); await foto('j5-edad');
  revisa('[Filtros] Niñas deja a la única', (await p.textContent('#fhVer')) === 'Ver 1 Tanner');
  await p.mouse.click(195, 20); revisa('[Filtros] tocar afuera cierra la hoja', await p.isHidden('#filtrosHoja') && await ve() === 1);
  await p.evaluate(() => document.querySelector('[data-quitar="demo"]').click());
  for (const w of [320, 375, 1280]) { await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(120);
    revisa(`[Filtros] a ${w} px no se corta ni se desborda`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.fr-pos span')].every(s => s.scrollWidth <= s.clientWidth)));
    revisa(`[Plantilla] a ${w} px el título de categoría no tapa a su primer Tanner`, await p.evaluate(() => { scrollTo(0, 0); const s = document.querySelector('.cat-section'); return s.querySelector('.cat-head').getBoundingClientRect().bottom <= s.querySelector('.jrow').getBoundingClientRect().top + 1; }));
    if (w !== 375) await foto(`j6-${w}`); }
  await ctx.close();
}

/* h141 (21/12/2026): Primeros pasos manda a /jugadores/?ver=cobro cuando hay
   Tanners con el cobro sin configurar (fichajes sin cuota). Debe abrir directo
   en Expediente › "Cobro por revisar", sólo con ellos. */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await abre('Presidencia', ctx, JUGADORES, '/v2/jugadores/?ver=cobro');
  await p.waitForTimeout(300);
  const ids = await p.$$eval('#playerList [data-player-id]', bs => bs.map(b => b.dataset.playerId));
  const chip = await p.$eval('[data-filtro="stat:review"]', b => b.classList.contains('on')).catch(() => false);
  revisa('[h141] ?ver=cobro abre en "Cobro por revisar" y sólo con quien lo tiene', chip && ids.length === 1 && ids[0] === 'p3', { chip, ids });
  revisa('[h141] la faceta activa es Expediente', await p.$eval('.facet-tab.on', b => b.dataset.facet).catch(() => '') === 'expediente');
  await ctx.close();
}

revisa('sin errores de página', !errores.length, errores.join(' | '));
await browser.close(); srv.close();
console.log(fallos ? `Jugadores lista FAILED · ${fallos} de ${corridas}` : `Jugadores lista OK · ${corridas} revisiones: tabla de decisión por rol, frontera del deslizar, separación del dinero, estados del renglón, posiciones y errores típicos`);
process.exit(fallos ? 1 : 0);
