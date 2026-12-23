/* PAQUETE FAMILIAR: UN PRECIO PARA LOS HERMANOS Y UN COBRO POR FAMILIA.
 *
 * Presidencia (23/12/2026): "a mí se me hace más fácil que paguen por
 * familia... que le pongamos cuánto paga cada niño y así ya nosotros
 * decidimos". Adan y Emilio Ibarra Acevedo: $1,100 entre los dos, mitad y mitad.
 *
 * Levanta /tanner/ REAL con un Supabase falso y revisa:
 *   · si tiene hermanos y no hay familia, se sugiere armarla;
 *   · el flujo paso a paso (Quiénes → Precio → Reparto → Confirmar): opciones
 *     de 64 px o más, el reparto arranca con "el mayor completo", "Partes
 *     iguales" reparte al centavo, no deja seguir si no suma el total, "Atrás"
 *     no pierde nada y nada se guarda hasta "Sí, guardar la familia";
 *   · un paquete del tarifario ya avanza y propone el reparto;
 *   · con familia: la tarjeta dice cuánto pagan juntos y cuánto deben, cobra a
 *     la familia en un solo cobro, y "Cambiar reparto" abre en el reparto;
 *   · deshacer la familia dice a cuánto regresa cada niño;
 *   · quien no ajusta ve la tarjeta pero no la cambia;
 *   · en el teléfono nada se sale de la pantalla y no hay errores.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const PUERTO = srv.address().port;

const ESTADO = (canAdjust) => ({
  canAdjust,
  player: { id:'adan', first_name:'Adan Alonso', last_name:'Ibarra Acevedo', status:'active', category:'T12', guardians:[] },
  summary: { balance: 1800, paid_total: 3200, credit_available: 0, credit_held: 0, by_type:[] },
  ledger: [
    { id:'c-dic', date:'2026-12-05', kind:'charge', subtype:'monthly_fee', amount:800, charge_balance:800, period:'2026-12-01', running_balance:1800 },
    { id:'c-nov', date:'2026-11-05', kind:'charge', subtype:'monthly_fee', amount:800, charge_balance:800, period:'2026-11-01', running_balance:1000 }
  ],
  other_payments: [], documents: [], orders: [], academies: []
});
const CANDIDATOS = [
  { id:'adan', name:'Adan Alonso Ibarra Acevedo', category:'T12', birthDate:'2016-03-05', fee:800, hasBilling:true, otherFamily:null, previousFee:null },
  { id:'emi', name:'Emilio Samuel Ibarra Acevedo', category:'T6', birthDate:'2020-01-10', fee:400, hasBilling:true, otherFamily:null, previousFee:null }
];
const PAQUETES = [
  { id:'pk-bb', code:'hermanos_baby', name:'Hermanos Baby Tanner', fee:1200 },
  { id:'pk-tb', code:'tanner_baby', name:'Tanner + Baby Tanner', fee:1500 },
  { id:'pk-t4', code:'hermanos_tanner_4', name:'Hermanos Tanner 4 días', fee:1900 }
];
const CON_FAMILIA = {
  id:'fam1', name:'Familia Ibarra Acevedo', packageId:null, packageName:null, total:1100,
  members:[
    { id:'emi', name:'Emilio Samuel Ibarra Acevedo', category:'T6', birthDate:'2020-01-10', share:550, previousFee:400, balance:1000 },
    { id:'adan', name:'Adan Alonso Ibarra Acevedo', category:'T12', birthDate:'2016-03-05', share:550, previousFee:800, balance:1800 }
  ]
};
const FAMILIA = ({ canEdit = true, family = null, solo = false } = {}) => ({
  canEdit, family,
  candidates: solo ? CANDIDATOS.slice(0, 1) : family ? CANDIDATOS.map(c => ({ ...c, fee:550, previousFee:c.id === 'adan' ? 800 : 400 })) : CANDIDATOS,
  packages: PAQUETES
});

const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ nombre:n, ok:!!ok, detalle:d });
const foto = async (p, n) => { if (process.env.FOTOS) await p.screenshot({ path:`${process.env.FOTOS}/${n}.png` }); };
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });

async function abre({ canAdjust = true, familia = FAMILIA(), ancho = 390 } = {}) {
  const p = await nav.newPage({ viewport:{ width:ancho, height:844 } });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  await p.addInitScript(({ estado, familia }) => {
    window.__llamadas = [];
    const m = ['cobranza','contabilidad','taquilla','jugadores','finanzas'].map(c => ({ module_code:c, enabled:true, can_read:true, can_write:true }));
    const R = { v2_my_context:[{ user_id:'u1', display_name:'Mich', organization_id:'o1', organization_name:'Tannery City FC', role:'Presidencia', is_owner:true }],
      v2_my_navigation:m, v2_player_account_statement:estado, v2_player_change_history:[], v2_family_group:familia,
      v2_player_family:[{ id:'emi', name:'Emilio Samuel Ibarra Acevedo', birthDate:'2020-01-10', balance:1000 }],
      v2_player_collection:{ canCollect:true, canOrders:false, prices:null, orders:[], tickets:{}, charges:[
        { id:'c-nov', type:'monthly_fee', period:'2026-11-01', label:'Mensualidad nov', balance:800, sponsor:false },
        { id:'c-dic', type:'monthly_fee', period:'2026-12-01', label:'Mensualidad dic', balance:800, sponsor:false }] },
      v2_save_family_group:{ ok:true, familyId:'fam1', total:1100, count:2 },
      v2_dissolve_family_group:{ ok:true, count:2 } };
    window.__fakeSupabase = {
      auth:{ getSession:async()=>({data:{session:{user:{id:'u1'}}}}), getUser:async()=>({data:{user:{id:'u1'}}}), onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}) },
      rpc:async(n, params)=>{ window.__llamadas.push({ n, params }); return { data:R[n] ?? null, error:null }; },
      from:()=>({ select(){return this;}, eq(){return this;}, order(){return this;}, limit(){return Promise.resolve({data:[],error:null});}, then(r){return Promise.resolve({data:[],error:null}).then(r);} }),
      channel:()=>({ on(){return this;}, subscribe(){return this;} }), removeChannel(){}
    };
  }, { estado:ESTADO(canAdjust), familia });
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status:200, contentType:'text/javascript',
    body:'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.goto(`http://127.0.0.1:${PUERTO}/v2/tanner/?id=adan`, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('.tan-meses [data-mes]', { timeout:8000 });
  return p;
}
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(l => l.n === n), n);
const texto = async (p, sel) => ((await p.textContent(sel)) || '').replace(/\s+/g, ' ');
const sheet = '#presSheet:not(.hidden)';
const paso = p => p.$eval('.flujo-pasos [aria-current="step"]', e => `${e.firstElementChild.textContent} ${e.lastChild.textContent}`.trim()).catch(() => '');
const pregunta = p => p.$eval('#presBody .fam-pregunta', e => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
const desborda = p => p.evaluate(() => { const s = document.querySelector('#presSheet'); return (s && !s.classList.contains('hidden') && s.scrollWidth > s.clientWidth + 1) || document.documentElement.scrollWidth > innerWidth + 1; });
const partes = p => p.$$eval('#presBody [data-fam-parte]', e => Object.fromEntries(e.map(x => [x.dataset.famParte, x.value])));
const escribe = async (p, sel, v) => { await p.fill(sel, ''); await p.type(sel, String(v)); };

/* ---------- Sin familia: se sugiere y se arma con precio especial ---------- */
{
  const p = await abre();
  const t = await texto(p, '.fam-sugiere');
  revisa('[sugiere] tiene hermano sin familia: "¿Paga junto con Emilio?"', /¿Paga junto con Emilio\?/.test(t), t);
  revisa('[sugiere] la tarjeta va arriba de los meses', await p.evaluate(() => { const a = document.querySelector('.fam-sugiere'), b = document.querySelector('.tan-meses'); return !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)); }));
  await foto(p, 'familia-sugiere');
  await p.click('.fam-sugiere [data-familia]');
  await p.waitForSelector(`${sheet} [data-fam-quien]`, { timeout:5000 });
  revisa('[paso 1] empieza en "Quiénes" con los dos hermanos marcados', await paso(p) === '1 Quiénes' && (await p.$$eval('#presBody [data-fam-quien][aria-checked="true"]', e => e.length)) === 2);
  revisa('[paso 1] número grande y la pregunta "¿Quiénes pagan juntos?"', /^1\s*Paso 1 de 4\s*¿Quiénes pagan juntos\?/.test(await pregunta(p)), await pregunta(p));
  { const c = await p.$$eval('#presBody [data-fam-quien]', e => e.map(x => x.querySelector('.fam-cara').textContent + x.querySelector('.fam-palomita').textContent)); revisa('[paso 1] cada niño con su inicial y su palomita', JSON.stringify(c) === '["AI✓","EI✓"]', JSON.stringify(c)); }
  revisa('[paso 1] dice cuánto pagan hoy por separado', /Hoy pagan \$1,200\.00 al mes por separado/.test(await texto(p, '#presBody')));
  revisa('[paso 1] cada opción mide 64 px o más', (await p.$$eval('#presBody .flujo-opcion', e => e.map(x => x.getBoundingClientRect().height))).every(h => h >= 64));
  revisa('[paso 1] dice cuánto paga hoy cada uno', JSON.stringify(await p.$$eval('#presBody .fam-nino-precio b', e => e.map(x => x.textContent))) === '["$800.00","$400.00"]');
  await foto(p, 'familia-paso1');
  // Quitar a Emilio deja uno solo: no se puede seguir.
  await p.click('#presBody [data-fam-quien="emi"]');
  revisa('[paso 1] con un solo Tanner el botón no deja seguir', await p.$eval('#presBody .flujo-sigue', b => b.disabled && /al menos dos/.test(b.textContent)));
  await p.click('#presBody [data-fam-quien="emi"]');
  await p.click('#presBody .flujo-sigue');
  revisa('[paso 2] "¿Cuánto pagan al mes entre todos?" y por separado $1,200', await paso(p) === '2 Precio' && /¿Cuánto pagan al mes entre todos\?/.test(await pregunta(p)) && /Por separado pagan \$1,200\.00/.test(await texto(p, '#presBody')));
  revisa('[paso 2] cada paquete dice si ahorran o pagan más', JSON.stringify(await p.$$eval('#presBody [data-fam-paq] .fam-chip', e => e.map(x => x.textContent))) === '["Igual que por separado","$300.00 más que por separado","$700.00 más que por separado"]', JSON.stringify(await p.$$eval('#presBody [data-fam-paq] .fam-chip', e => e.map(x => x.textContent))));
  revisa('[paso 2] los 3 paquetes del tarifario y "Precio especial"', (await p.$$eval('#presBody [data-fam-paq]', e => e.map(x => x.dataset.famPaq))).join(',') === 'pk-bb,pk-tb,pk-t4,especial');
  await p.click('#presBody [data-fam-paq="especial"]');
  await p.waitForSelector('#famTotal', { timeout:3000 });
  await foto(p, 'familia-paso2');
  await p.click('#presBody .flujo-sigue');
  revisa('[paso 2] sin total no avanza y lo dice', await paso(p) === '2 Precio' && /cuánto paga la familia/.test(await texto(p, '#presBody .pres-error')));
  await escribe(p, '#famTotal', 1100);
  await p.click('#presBody .flujo-sigue');
  revisa('[paso 3] "Reparto" arranca con el mayor completo: Adan $800, Emilio $300', await paso(p) === '3 Reparto' && JSON.stringify(await partes(p)) === '{"adan":"800","emi":"300"}', JSON.stringify(await partes(p)));
  revisa('[paso 3] la suma cuadra y se pone en verde', /✓ Suman \$1,100\.00/.test(await texto(p, '#famSuma')) && await p.$eval('#famSuma', e => e.hasAttribute('data-ok')));
  revisa('[paso 3] la barra: Adan 72.73 %, Emilio 27.27 %', JSON.stringify(await p.$$eval('#presBody [data-fam-seg]', e => e.map(x => x.style.width))) === '["72.73%","27.27%"]', JSON.stringify(await p.$$eval('#presBody [data-fam-seg]', e => e.map(x => x.style.width))));
  revisa('[paso 3] con dos hermanos el atajo dice "Mitad y mitad"', /Mitad y mitad/.test(await texto(p, '.fam-atajos')));
  await p.click('#presBody [data-fam-rep="igual"]');
  revisa('[paso 3] "Partes iguales": $550 y $550', JSON.stringify(await partes(p)) === '{"adan":"550","emi":"550"}');
  await escribe(p, '#presBody [data-fam-parte="emi"]', '549.99');
  revisa('[paso 3] al escribir, la suma avisa que falta un centavo y deja de estar en verde', /Faltan \$0\.01/.test(await texto(p, '#famSuma')) && !(await p.$eval('#famSuma', e => e.hasAttribute('data-ok'))), await texto(p, '#famSuma'));
  { const w = await p.$eval('[data-fam-seg="emi"]', e => e.style.width), f = await p.evaluate(() => document.activeElement?.dataset?.famParte); revisa('[paso 3] al escribir, la barra se mueve sin perder el cursor', w === '50%' && f === 'emi', w + ' ' + f); }
  await p.click('#presBody .flujo-sigue');
  revisa('[paso 3] no deja seguir si no suma el total', await paso(p) === '3 Reparto' && /Faltan \$0\.01/.test(await texto(p, '#presBody .pres-error')));
  await escribe(p, '#presBody [data-fam-parte="emi"]', '550');
  revisa('[paso 3] al corregir, el aviso se va', !(await p.$('#presBody .pres-error')));
  await foto(p, 'familia-reparto');
  await p.click('#presBody .flujo-sigue');
  const r = await texto(p, '#presBody');
  revisa('[paso 4] "¿Todo bien?": $1,100 al mes y el antes tachado de cada uno', await paso(p) === '4 Confirmar' && /¿Todo bien\?/.test(await pregunta(p)) && /La familia paga\s*\$1,100\.00\s*al mes/.test(r)
    && JSON.stringify(await p.$$eval('#presBody .fam-antes-ahora', e => e.map(x => x.querySelector('s').textContent + '>' + x.querySelector('b').textContent))) === '["$800.00>$550.00","$400.00>$550.00"]', r);
  revisa('[paso 4] dice cuánto se ahorran, desde cuándo y qué cambia', /Se ahorran \$100\.00 al mes/.test(r) && /próxima mensualidad/.test(r) && /un solo folio/.test(r) && /un solo recargo/.test(r));
  revisa('[paso 4] el nombre viene sugerido', await p.inputValue('#famNombre') === 'Familia Ibarra Acevedo');
  revisa('[paso 4] nada se guardó todavía', !(await llamadas(p, 'v2_save_family_group')).length);
  await foto(p, 'familia-confirmar');
  await p.click('#presBody .flujo-atras');
  revisa('[atrás] regresa al reparto sin perder lo escrito', await paso(p) === '3 Reparto' && JSON.stringify(await partes(p)) === '{"adan":"550","emi":"550"}');
  await p.click('#presBody .flujo-sigue');
  revisa('[nombre] con 2 letras no guarda', await (async () => { await escribe(p, '#famNombre', 'Ib'); await p.click('#presBody button[type="submit"]'); return /Ponle nombre/.test(await texto(p, '#presBody .pres-error')) && !(await llamadas(p, 'v2_save_family_group')).length; })());
  await escribe(p, '#famNombre', 'Familia Ibarra Acevedo');
  await p.click('#presBody button[type="submit"]');
  await p.waitForFunction(() => window.__llamadas.some(l => l.n === 'v2_save_family_group'), null, { timeout:5000 });
  const g = (await llamadas(p, 'v2_save_family_group'))[0]?.params;
  revisa('[guardar] manda a los dos con $550 cada uno, sin paquete', g && g.family_id === null && g.package_id === null && g.name === 'Familia Ibarra Acevedo'
    && JSON.stringify(g.members) === '[{"playerId":"adan","share":550},{"playerId":"emi","share":550}]', JSON.stringify(g));
  await p.waitForSelector(`${sheet} .fam-listo`, { timeout:5000 });
  const l = await texto(p, '#presBody');
  revisa('[listo] pantalla de "¡Listo!" con el nombre y $1,100 al mes', /¡Listo! Familia Ibarra Acevedo/.test(l) && /Pagan \$1,100\.00 al mes/.test(l), l);
  revisa('[listo] la ficha se recargó detrás', (await llamadas(p, 'v2_family_group')).length >= 2);
  await foto(p, 'familia-listo');
  await p.click('#presBody [data-fam-listo]');
  revisa('[listo] "Ver la familia" cierra la hoja', await p.isHidden('#presSheet'));
  revisa('[teléfono] nada se sale de la pantalla', !(await desborda(p)));
  await p.close();
}

/* ---------- Un paquete del tarifario ya avanza ---------- */
{
  const p = await abre();
  await p.click('.fam-sugiere [data-familia]');
  await p.waitForSelector(`${sheet} [data-fam-quien]`, { timeout:5000 });
  await p.click('#presBody .flujo-sigue');
  await p.click('#presBody [data-fam-paq="pk-t4"]');
  revisa('[paquete] tocar "Hermanos Tanner 4 días" ya pasa al reparto', await paso(p) === '3 Reparto' && /\$1,900\.00/.test(await texto(p, '#presBody')));
  revisa('[paquete] lo que sobra lo paga el mayor: Adan $1,500, Emilio $400', JSON.stringify(await partes(p)) === '{"adan":"1500","emi":"400"}', JSON.stringify(await partes(p)));
  await p.click('#presBody .flujo-sigue');
  await p.click('#presBody button[type="submit"]');
  await p.waitForFunction(() => window.__llamadas.some(l => l.n === 'v2_save_family_group'), null, { timeout:5000 });
  revisa('[paquete] se guarda con el paquete elegido', (await llamadas(p, 'v2_save_family_group'))[0]?.params?.package_id === 'pk-t4');
  await p.close();
}

/* ---------- Desde Ajustar ---------- */
{
  const p = await abre({ ancho:1280 });
  await p.click('[data-ajustes]');
  await p.waitForSelector(`${sheet} [data-familia]`, { timeout:5000 });
  revisa('[ajustar] trae "Paquete familiar"', /Paquete familiar/.test(await texto(p, `${sheet} [data-familia]`)));
  await p.click(`${sheet} [data-familia]`);
  await p.waitForSelector(`${sheet} [data-fam-quien]`, { timeout:5000 });
  revisa('[ajustar] abre el flujo en "Quiénes"', await paso(p) === '1 Quiénes');
  await foto(p, 'familia-escritorio');
  await p.close();
}

/* ---------- Con familia: la tarjeta, cobrar y cambiar ---------- */
{
  const p = await abre({ familia:FAMILIA({ family:CON_FAMILIA }) });
  const t = await texto(p, '.fam-card');
  revisa('[tarjeta] el nombre y "Pagan juntos $1,100.00 al mes"', /Familia Ibarra Acevedo/.test(t) && /Pagan juntos\s*\$1,100\.00\s*al mes/.test(t), t);
  revisa('[tarjeta] "La familia debe $2,800.00" (Adan $1,800 + Emilio $1,000)', /La familia debe\s*\$2,800\.00/.test(t));
  revisa('[tarjeta] el mayor va primero y cada uno con su parte y lo que debe', JSON.stringify(await p.$$eval('.fam-lista li', e => e.map(x => x.querySelector('.fam-quien').firstElementChild.textContent.split(' ')[0] + ' ' + x.querySelector('.fam-debe').textContent))) === '["Adan debe $1,800.00","Emilio debe $1,000.00"]');
  revisa('[tarjeta] el hermano es liga a su ficha; él mismo no', !!(await p.$('.fam-lista a[href="/tanner/?id=emi"]')) && !(await p.$('.fam-lista a[href="/tanner/?id=adan"]')));
  revisa('[tarjeta] ya no sale la sugerencia', !(await p.$('.fam-sugiere')));
  revisa('[teléfono] la tarjeta no se sale', !(await desborda(p)));
  await p.$eval('.fam-card', e => e.scrollIntoView({ block:'start' }));
  await foto(p, 'familia-tarjeta');
  await p.click('.fam-card [data-cobrar]');
  await p.waitForSelector('#cobroSheet:not(.hidden)', { timeout:5000 });
  revisa('[cobrar] "Cobrar a la familia" abre el cobro', true);
  await p.waitForFunction(() => window.__llamadas.some(l => l.n === 'v2_player_family'), null, { timeout:5000 });
  revisa('[cobrar] el cobro busca a los hermanos para juntarlos', (await llamadas(p, 'v2_player_family')).length > 0);
  await p.close();
}
{
  const p = await abre({ familia:FAMILIA({ family:CON_FAMILIA }) });
  await p.click('.fam-card [data-familia]');
  await p.waitForSelector(`${sheet} [data-fam-parte]`, { timeout:5000 });
  revisa('[cambiar] "Cambiar reparto" abre directo en el reparto con lo de hoy', await paso(p) === '3 Reparto' && JSON.stringify(await partes(p)) === '{"adan":"550","emi":"550"}');
  revisa('[cambiar] "Pagaba" muestra lo de antes de la familia', /Pagaba \$800\.00/.test(await texto(p, '#presBody')));
  await escribe(p, '#presBody [data-fam-parte="adan"]', '600');
  await escribe(p, '#presBody [data-fam-parte="emi"]', '500');
  await p.click('#presBody .flujo-sigue');
  await p.click('#presBody button[type="submit"]');
  await p.waitForFunction(() => window.__llamadas.some(l => l.n === 'v2_save_family_group'), null, { timeout:5000 });
  const g = (await llamadas(p, 'v2_save_family_group'))[0]?.params;
  revisa('[cambiar] guarda sobre la misma familia con el nuevo reparto', g?.family_id === 'fam1' && JSON.stringify(g.members) === '[{"playerId":"adan","share":600},{"playerId":"emi","share":500}]', JSON.stringify(g));
  await p.close();
}
{
  const p = await abre({ familia:FAMILIA({ family:CON_FAMILIA }) });
  await p.click('.fam-card [data-familia]');
  await p.waitForSelector(`${sheet} [data-fam-parte]`, { timeout:5000 });
  await p.click('#presBody .flujo-sigue');
  await p.click('#presBody [data-fam-deshacer]');
  const t = await texto(p, '#presBody');
  revisa('[deshacer] dice a cuánto regresa cada uno: Adan $800, Emilio $400', /Adan Alonso Ibarra Acevedo\s*\$800\.00 al mes/.test(t) && /Emilio Samuel Ibarra Acevedo\s*\$400\.00 al mes/.test(t), t);
  await p.click('#presBody [data-fam-no-deshacer]');
  revisa('[deshacer] "No, regresar" vuelve a confirmar sin deshacer', await paso(p) === '4 Confirmar' && !(await llamadas(p, 'v2_dissolve_family_group')).length);
  await p.click('#presBody [data-fam-deshacer]');
  await foto(p, 'familia-deshacer');
  await p.click('#presBody button[type="submit"]');
  await p.waitForFunction(() => window.__llamadas.some(l => l.n === 'v2_dissolve_family_group'), null, { timeout:5000 });
  revisa('[deshacer] "Sí, deshacer" manda v2_dissolve_family_group', (await llamadas(p, 'v2_dissolve_family_group'))[0]?.params?.family_id === 'fam1');
  await p.waitForSelector(`${sheet} .fam-listo`, { timeout:5000 });
  revisa('[deshacer] confirma "se deshizo la familia"', /se deshizo la familia/.test(await texto(p, '#presBody')));
  await p.close();
}

/* ---------- Quien no ajusta y quien no tiene hermanos ---------- */
{
  const p = await abre({ canAdjust:false, familia:FAMILIA({ canEdit:false, family:CON_FAMILIA }) });
  revisa('[sin ajustar] ve la tarjeta y "Cobrar a la familia", pero no "Cambiar reparto"', !!(await p.$('.fam-card [data-cobrar]')) && !(await p.$('.fam-card [data-familia]')));
  await p.close();
}
{
  const p = await abre({ canAdjust:false, familia:FAMILIA({ canEdit:false }) });
  revisa('[sin ajustar] sin familia no se le sugiere armarla', !(await p.$('.fam-sugiere')));
  await p.close();
}
{
  const p = await abre({ familia:FAMILIA({ solo:true }) });
  revisa('[sin hermanos] no sale la sugerencia', !(await p.$('.fam-sugiere')));
  await p.click('[data-ajustes]');
  await p.waitForSelector(`${sheet} [data-familia]`, { timeout:5000 });
  await p.click(`${sheet} [data-familia]`);
  await p.waitForSelector(`${sheet} .pres-nota`, { timeout:5000 });
  revisa('[sin hermanos] explica cómo juntarlos (mismo tutor)', /mismo papá, mamá o tutor/.test(await texto(p, '#presBody')));
  await p.close();
}

await nav.close(); srv.close();
const malas = revisiones.filter(r => !r.ok);
for (const r of revisiones) console.log(`${r.ok ? '✓' : '✗'} ${r.nombre}${r.ok ? '' : `  → ${r.detalle}`}`);
for (const e of errores) console.log(`✗ ${e}`);
console.log(`\nPaquete familiar: ${revisiones.length - malas.length}/${revisiones.length} revisiones${errores.length ? `, ${errores.length} errores de página` : ''}`);
if (malas.length || errores.length) process.exit(1);
