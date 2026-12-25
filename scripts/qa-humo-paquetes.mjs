/* Paquetes y porteros (h62, 04/11/2026).
 *
 * Presidencia: "un área de porteros... clic y ver todos los que son
 * porteros"; "en enero vamos a tener 6 paquetes... cambiarles costos de
 * todo"; "que las becas ya no sean informativas, que se descuenten solas".
 *
 * Levanta /v2/paquetes/ REAL con un Supabase falso y revisa:
 *   1. Porteros: los de Alexis y los que no están en la academia, con su
 *      paquete y su saldo; cada uno abre su estado de cuenta.
 *   2. Precios: los 6 paquetes por grupo, el precio de hoy y el que viene;
 *      Presidencia pone un precio desde enero (manda paquete, precio y mes).
 *   3. Asignar: los que quedan igual van solos; los que cambiarían de monto
 *      sólo si se marcan; los bloqueados no se mandan; pide motivo.
 *   4. Quien no es Presidencia no ve "Asignar" ni puede tocar precios.
 *   5. (h142) El tarifario: mínimo con beca, hermanos, inscripción y reglas.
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
const BASE = `http://127.0.0.1:${srv.address().port}`;

const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ nombre:n, ok, detalle:d });
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });

const PAQ = (canEdit) => ({ canEdit, packages:[
  { code:'tanner_4', name:'Tanner 4 días', audience:'tanner', days:4, goalkeeperDays:0, trainsWithCategory:true, price:800, nextPrice:800, upcoming:[{ fee:900, from:'2027-01-01' }], players:30, tariffScholarshipMin:800 },
  { code:'tanner_2', name:'Tanner 2 días', audience:'tanner', days:2, goalkeeperDays:0, trainsWithCategory:true, price:null, nextPrice:null, upcoming:[{ fee:850, from:'2027-01-01' }], players:0 },
  { code:'baby_3', name:'Baby 3 días', audience:'baby', days:3, goalkeeperDays:0, trainsWithCategory:true, price:550, nextPrice:550, upcoming:[], players:20 },
  { code:'baby_2', name:'Baby 2 días', audience:'baby', days:2, goalkeeperDays:0, trainsWithCategory:true, price:null, nextPrice:null, upcoming:[], players:0 },
  { code:'porteros_4', name:'Porteros 4 días', audience:'porteros', days:4, goalkeeperDays:2, trainsWithCategory:true, price:800, nextPrice:800, upcoming:[], players:2 },
  { code:'porteros_2', name:'Porteros 2 días', audience:'porteros', days:2, goalkeeperDays:2, trainsWithCategory:false, price:500, nextPrice:500, upcoming:[], players:1, public:false } ],
  // h142: el tarifario del club, la fuente única de precios.
  tariff:{ name:'Tarifario 2027', month:'2027-01-01', enrollment:{ individual:1000, hermanos:1600 },
    families:[{ code:'tanner_baby', name:'Tanner + Baby Tanner', members:['baby_3','tanner_4'], fee:1500, individual:1800 },
              { code:'hermanos_tanner_4', name:'Hermanos Tanner 4 días', members:['tanner_4','tanner_4'], fee:1900, individual:2200 }],
    rules:[{ texto:'Los precios con beca son apoyos especiales autorizados por Presidencia.', publica:false },
           { texto:'Los paquetes familiares aplican para hermanos del mismo núcleo familiar.', publica:true }] } });
const PORTEROS = [
  { id:'g1', name:'Iker Morales', category:'T12', package:'porteros_4', packageName:'Porteros 4 días', fee:800, inAcademy:true, academyFee:0, balance:0 },
  { id:'g2', name:'Maxi Aguirre', category:'T10', package:'porteros_2', packageName:'Porteros 2 días', fee:500, inAcademy:true, academyFee:0, balance:500 },
  { id:'g3', name:'Pepe Sin Academia', category:'T10', package:null, packageName:null, fee:800, inAcademy:false, academyFee:null, balance:0 } ];
const PROPUESTA = [
  { playerId:'a1', name:'Ana Igual', category:'T10', current:500, package:'tanner_4', packageName:'Tanner 4 días', price:800, discount:300, fee:500, alreadySet:false, blocked:null },
  { playerId:'a2', name:'Beto Igual', category:'T6', current:550, package:'baby_3', packageName:'Baby 3 días', price:550, discount:0, fee:550, alreadySet:false, blocked:null },
  { playerId:'a3', name:'Caro Sube', category:'T6', current:400, package:'baby_3', packageName:'Baby 3 días', price:550, discount:0, fee:550, alreadySet:false, blocked:null },
  { playerId:'a4', name:'Dani Baja', category:'T12', current:1300, package:'porteros_4', packageName:'Porteros 4 días', price:800, discount:0, fee:800, alreadySet:false, blocked:null },
  { playerId:'a5', name:'Eli Revision', category:'T10', current:0, package:'tanner_4', packageName:'Tanner 4 días', price:800, discount:0, fee:800, alreadySet:false, blocked:'Cobro en revisión' },
  { playerId:'a6', name:'Fer Ya', category:'T10', current:800, package:'tanner_4', packageName:'Tanner 4 días', price:800, discount:0, fee:800, alreadySet:true, blocked:null } ];

async function abre(ruta, { pres = true, academia = false } = {}) {
  const p = await nav.newPage({ viewport:{ width:390, height:844 } });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  await p.addInitScript(({ pres, paq, porteros, propuesta, academia }) => {
    window.__llamadas = [];
    const m = ['cobranza','contabilidad','taquilla','jugadores'].map(c => ({ module_code:c, enabled:true, can_read:true, can_write:true }));
    const R = { v2_my_context:[{ user_id:'u1', display_name:'Mich', organization_id:'o1', organization_name:'Tannery City FC', role:pres ? 'Presidencia' : 'Contabilidad', is_owner:pres }],
                v2_my_navigation:m, v2_goalkeepers:porteros, v2_club_packages:paq, v2_package_proposal:propuesta,
                v2_apply_package_proposal:{ applied:3 }, v2_set_package_price:paq, v2_save_tariff:paq,
                v2_academies: academia ? [{ id:'a-gk', name:'Academia de porteros', academy_type:'goalkeeper', status:'active', schedule:{ days:'Martes', time:'5:00 a 6:00 pm' } }] : [],
                v2_enroll_academy:'e-nuevo' };
    window.__fakeSupabase = {
      auth:{ getSession:async()=>({data:{session:{user:{id:'u1'}}}}), getUser:async()=>({data:{user:{id:'u1'}}}), onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}) },
      rpc:async(n, params)=>{ window.__llamadas.push({ n, params }); return { data:R[n] ?? null, error:null }; },
      channel:()=>({ on(){return this;}, subscribe(){return this;} }), removeChannel(){}
    };
  }, { pres, paq:PAQ(pres), porteros:PORTEROS, propuesta:PROPUESTA, academia });
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.goto(BASE + ruta, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('.pq-tabs', { timeout:8000 });
  await p.waitForFunction(() => !document.querySelector('.pq-cuerpo .tos-empty') || !/Cargando|Armando/.test(document.querySelector('.pq-cuerpo .tos-empty').textContent), null, { timeout:8000 });
  return p;
}
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(l => l.n === n), n);
const texto = (p, s) => p.textContent(s).then(t => t.replace(/\s+/g, ' '));

/* 1. Porteros */
{
  const p = await abre('/v2/paquetes/?ver=porteros');
  if (process.env.SHOTS) await p.screenshot({ path:`${process.env.SHOTS}/paquetes-porteros.png`, fullPage:true });
  const t = await texto(p, '.pq-cuerpo');
  revisa('[porteros] resumen: 3 porteros, 2 con Alexis, 1 debe', /3\s*porteros/.test(t) && /2\s*con Alexis/.test(t) && /1\s*debe\b/.test(t), t.slice(0, 200));
  revisa('[porteros] con Alexis: su paquete y su saldo', /Iker Morales/.test(t) && /Porteros 4 días/.test(t) && /Maxi Aguirre/.test(t) && /Debe \$500\.00/.test(t), t);
  revisa('[porteros] los que no entrenan con Alexis, aparte', /Sin Alexis · 1/.test(t) && /Pepe Sin Academia/.test(t) && /No está con Alexis/.test(t), t);
  revisa('[porteros] cada uno abre su estado de cuenta', await p.getAttribute('a.tan-fila[href*="g3"]', 'href') === '/tanner/?id=g3');
  revisa('[porteros] sin scroll horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.close();
}
/* 1b. Porteros: "portero + T10", inscribir con Alexis en un toque (13/11/2026) */
{
  const p = await abre('/v2/paquetes/?ver=porteros', { academia:true });
  const t = await texto(p, '.pq-cuerpo');
  revisa('[porteros] dice cuándo entrena Alexis y lleva a su lista, sin hablar de academia', /Martes 5:00 a 6:00 pm · Horario y lista de Alexis/.test(t) && !/Academia de porteros/.test(t), t.slice(0, 260));
  revisa('[porteros] el que no está con Alexis trae "Inscribir con Alexis"; los que ya están, no', (await p.$$('[data-inscribe]')).length === 1 && await p.isVisible('[data-inscribe="g3"]'));
  revisa('[porteros] el botón mide lo que un dedo', await p.$eval('[data-inscribe="g3"]', b => b.getBoundingClientRect().height >= 44));
  await p.click('[data-inscribe="g3"]');
  await p.waitForSelector('.tosdlg-backdrop', { timeout:3000 }).catch(() => {});
  revisa('[porteros] pregunta antes, y avisa que sigue en su categoría', await p.isVisible('.tosdlg-backdrop') && /Pepe Sin Academia/.test(await p.textContent('.tosdlg-title')) && /Sigue en su categoría/.test(await p.textContent('.tosdlg-backdrop')));
  await p.click('.tosdlg-ok'); await p.waitForTimeout(400);
  const [e] = await llamadas(p, 'v2_enroll_academy');
  revisa('[porteros] lo inscribe en la Academia de porteros, sin tocar su categoría', e?.params?.academy_id === 'a-gk' && e?.params?.player_id === 'g3' && e?.params?.organization_id === 'o1', JSON.stringify(e?.params));
  revisa('sin errores de página (porteros)', !errores.length, errores.join(' | '));
  await p.close();
}
/* 2. Precios */
{
  const p = await abre('/v2/paquetes/?ver=precios');
  if (process.env.SHOTS) await p.screenshot({ path:`${process.env.SHOTS}/paquetes-precios.png`, fullPage:true });
  const grupos = await p.$$eval('.tan-grupo-tit', h => h.map(x => x.textContent));
  revisa('[precios] por grupo: Tanners, Baby, Porteros, hermanos, inscripción y reglas', grupos.join('|') === 'Tanners|Baby Tanner y T6|Porteros|Paquetes de hermanos · 2|Inscripción|Reglas', grupos.join('|'));
  revisa('[tarifario] arriba dice cuál es, desde cuándo y lleva a /costos', /Tarifario 2027/.test(await texto(p, '.pq-tarifario')) && /enero de 2027/.test(await texto(p, '.pq-tarifario')) && await p.getAttribute('.pq-tarifario a', 'href') === '/costos/');
  const t = await texto(p, '.pq-cuerpo');
  const v4 = await texto(p, '[data-precio="tanner_4"] .tan-fila-valor');
  revisa('[precios] el precio que viene en grande y el de hoy chico', /\$900\.00\/mes/.test(await texto(p, '[data-precio="tanner_4"] .pq-prox b')) && /desde enero · hoy \$800\.00/.test(await texto(p, '[data-precio="tanner_4"] .pq-prox small')) && /30 Tanners/.test(t), v4);
  revisa('[precios] paquete nuevo con precio de enero ya no dice "Sin precio"', /\$850\.00\/mes/.test(await texto(p, '[data-precio="tanner_2"] .tan-fila-valor')) && /paquete nuevo/.test(await texto(p, '[data-precio="tanner_2"] .tan-fila-valor')));
  revisa('[precios] sólo dice "Sin precio" el que de verdad no tiene', (t.match(/Sin precio/g) || []).length === 1 && /Sin precio/.test(await texto(p, '[data-precio="baby_2"] .tan-fila-valor')));
  revisa('[precios] sin cambio programado sigue el precio de hoy', /^\$550\.00\/mes$/.test((await texto(p, '[data-precio="baby_3"] .tan-fila-valor')).trim()));
  revisa('[aviso] arriba: entran solos el 1 de enero y no hay que hacer nada', /entran solos el 1 de enero de 2027/.test(await texto(p, '.pq-aviso')) && /No tienes que hacer nada/.test(await texto(p, '.pq-aviso')));
  revisa('[precios] porteros 2 días: no entrena con su categoría', /2 días con Alexis \(no entrena con su categoría\)/.test(t));
  revisa('[tarifario] el mínimo con beca se ve aquí (uso interno)', /Con beca, mínimo \$800\.00/.test(t) && /No sale en \/costos/.test(t));
  revisa('[tarifario] hermanos: qué llevan, cuánto sin paquete y su precio', /Tanner \+ Baby Tanner/.test(t) && /Baby 3 días \+ Tanner 4 días/.test(t) && /Sin paquete: \$1,800\.00/.test(t) && /\$1,500\.00\/mes/.test(t) && /2 × Tanner 4 días/.test(t), t);
  revisa('[tarifario] inscripción individual y de dos hermanos', /Individual\s*\$1,000\.00/.test(t) && /Dos hermanos\s*\$1,600\.00/.test(t));
  revisa('[tarifario] reglas: las internas lo dicen', /Uso interno/.test(t) && /La ven las familias/.test(t));
  // Misión "Tu tarifario" (24/12/2026): marcador, un botón grande al que falta y fichas grandes.
  revisa('[misión] marcador: 6 de 7 con precio (6 paquetes + inscripción)', /6\/7/.test(await texto(p, '.pq-mision .juego-puntos')) && (await p.$$('.pq-mision .juego-barra i')).length === 7, await texto(p, '.pq-mision'));
  revisa('[misión] el botón grande lleva al único sin precio', (await p.getAttribute('.pq-mision .juego-boton', 'data-precio')) === 'baby_2' && /Ponle precio a Baby 2 días/.test(await texto(p, '.pq-mision .juego-boton')));
  const altos = await p.$$eval('.pq-fichas .tan-fila', fs => fs.map(f => Math.round(f.getBoundingClientRect().height)));
  revisa('[misión] los paquetes son fichas grandes (≥140px) y la que falta se marca', altos.length === 6 && altos.every(h => h >= 140) && await p.$eval('[data-precio="baby_2"].tan-fila', e => getComputedStyle(e).borderTopColor !== getComputedStyle(document.querySelector('[data-precio="baby_3"].tan-fila')).borderTopColor), JSON.stringify(altos));
  revisa('[misión] nada se sale a 390px', !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  await p.click('.pq-mision .juego-boton');
  await p.waitForSelector('#presSheet:not(.hidden)');
  revisa('[misión] el botón grande abre la hoja de ese paquete', /Baby 2 días/.test(await texto(p, '#presBody')));
  await p.click('#presBody [data-cerrar]');
  await p.click('[data-precio="tanner_4"]');
  await p.waitForSelector('#presSheet:not(.hidden)');
  revisa('[precio] propone enero', /enero/.test(await p.$eval('#pqDesde', s => s.selectedOptions[0].textContent)));
  await p.click('#pqForm .pres-primary');
  revisa('[precio] sin precio no se manda', (await llamadas(p, 'v2_set_package_price')).length === 0 && await p.isVisible('.pres-error'));
  await p.fill('#pqPrecio', '900');
  await p.click('#pqForm .pres-primary');
  await p.waitForSelector('#presSheet.hidden', { state:'attached', timeout:4000 });
  const sp = (await llamadas(p, 'v2_set_package_price'))[0]?.params || {};
  revisa('[precio] manda paquete, precio, mes y el mínimo con beca', sp.package_code === 'tanner_4' && sp.monthly_fee === 900 && /^\d{4}-01-01$/.test(sp.effective_from) && sp.scholarship_min_fee === 800, JSON.stringify(sp));
  revisa('[precio] avisa', /Tanner 4 días: \$900\.00 desde enero/.test(await p.textContent('#presToast')));
  // Beca más cara que el precio: no se manda.
  await p.click('[data-precio="tanner_4"]'); await p.waitForSelector('#presSheet:not(.hidden)');
  await p.fill('#pqPrecio', '700'); await p.fill('#pqBeca', '800'); await p.click('#pqForm .pres-primary');
  revisa('[precio] la beca no puede pasar del precio público', (await llamadas(p, 'v2_set_package_price')).length === 1 && /precio con beca/i.test(await p.textContent('.pres-error')));
  await p.click('#presBody [data-cerrar]');
  // Paquete de hermanos
  await p.click('[data-familia="tanner_baby"]'); await p.waitForSelector('#pqfPrecio');
  revisa('[hermanos] la hoja dice cuánto pagarían sin paquete', /\$1,800\.00/.test(await p.textContent('#presBody')));
  await p.fill('#pqfPrecio', '1450'); await p.click('#pqtForm .pres-primary');
  await p.waitForSelector('#presSheet.hidden', { state:'attached', timeout:4000 });
  const st = (await llamadas(p, 'v2_save_tariff'))[0]?.params?.tariff || {};
  revisa('[hermanos] guarda la lista completa con el precio nuevo y los demás igual', st.familias?.length === 2 && st.familias[0].fee === 1450 && st.familias[0].members.join() === 'baby_3,tanner_4' && st.familias[1].fee === 1900, JSON.stringify(st));
  // Inscripción
  await p.click('[data-inscripcion]'); await p.waitForSelector('#pqiInd');
  // En un teléfono lento se toca el segundo campo antes de que la hoja termine
  // de abrir: el foco de arranque no debe robárselo (en CI escribía 11001700).
  await p.focus('#pqiHer'); await p.waitForTimeout(150);
  revisa('[inscripción] abrir la hoja no le roba el foco al campo que ya tocaste', await p.evaluate(() => document.activeElement?.id) === 'pqiHer');
  await p.fill('#pqiInd', ''); await p.click('#pqtForm .pres-primary');
  revisa('[inscripción] sin individual no se manda', (await llamadas(p, 'v2_save_tariff')).length === 1 && await p.isVisible('#presBody .pres-error'));
  await p.fill('#pqiInd', '1100'); await p.fill('#pqiHer', '1700'); await p.click('#pqtForm .pres-primary');
  await p.waitForSelector('#presSheet.hidden', { state:'attached', timeout:4000 });
  const si = (await llamadas(p, 'v2_save_tariff'))[1]?.params?.tariff || {};
  revisa('[inscripción] manda individual y dos hermanos', si.inscripcion?.individual === 1100 && si.inscripcion?.hermanos === 1700 && !si.familias, JSON.stringify(si));
  await p.close();
}
/* 3. Asignar */
{
  const p = await abre('/v2/paquetes/?ver=asignar');
  await p.waitForSelector('#pqAplicar', { timeout:6000 });
  if (process.env.SHOTS) await p.screenshot({ path:`${process.env.SHOTS}/paquetes-asignar.png`, fullPage:true });
  const t = await texto(p, '.pq-cuerpo');
  revisa('[asignar] quedan igual: 2; cambiarían: 2; no se pueden: 1; ya tienen: 1', /Quedan igual · 2/.test(t) && /Cambiaría lo que pagan · 2/.test(t) && /No se pueden todavía · 1/.test(t) && /1 ya tienen paquete/.test(t), t.slice(0, 400));
  revisa('[asignar] enseña hoy y después', /\$1,300\.00 \$800\.00/.test(t) && /\$400\.00 \$550\.00/.test(t), t);
  revisa('[asignar] el botón cuenta sólo los que quedan igual', /a 2 Tanners/.test(await p.textContent('#pqAplicar')));
  await p.check('[data-elige="a4"]');
  revisa('[asignar] marcar uno lo suma', /a 3 Tanners/.test(await p.textContent('#pqAplicar')));
  await p.click('#pqAplicar');
  revisa('[asignar] sin motivo no se manda', (await llamadas(p, 'v2_apply_package_proposal')).length === 0 && await p.isVisible('#pqError'));
  await p.fill('#pqMotivo', 'Paquetes 2026');
  await p.click('#pqAplicar');
  await p.waitForFunction(() => window.__llamadas.some(l => l.n === 'v2_apply_package_proposal'), null, { timeout:4000 });
  const ap = (await llamadas(p, 'v2_apply_package_proposal'))[0]?.params || {};
  const ids = (ap.items || []).map(x => `${x.playerId}:${x.package}`).sort().join();
  revisa('[asignar] manda los iguales y el marcado; no el que sube ni el bloqueado ni el que ya tiene', ids === 'a1:tanner_4,a2:baby_3,a4:porteros_4' && ap.reason === 'Paquetes 2026', ids);
  revisa('[asignar] sin scroll horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.close();
}
/* 4. Sin Presidencia */
{
  const p = await abre('/v2/paquetes/?ver=asignar', { pres:false });
  const tabs = await p.$$eval('[data-vista]', b => b.map(x => x.dataset.vista));
  revisa('[no pres] sin pestaña "Asignar"', tabs.join() === 'porteros,precios', tabs.join());
  await p.click('[data-vista="precios"]');
  revisa('[no pres] los precios no se pueden tocar', !(await p.$('[data-precio]')) && !(await p.$('[data-familia]')) && !(await p.$('[data-inscripcion]')));
  revisa('[no pres] nunca pide la propuesta', (await llamadas(p, 'v2_package_proposal')).length === 0);
  await p.close();
}

await nav.close(); srv.close();
let mal = 0;
for (const r of revisiones) if (!r.ok) { mal++; console.error(` - ${r.nombre}${r.detalle ? ' :: ' + r.detalle : ''}`); }
if (errores.length) { console.error('ERRORES DEL NAVEGADOR:'); errores.forEach(e => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Paquetes humo FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Paquetes humo OK · ${revisiones.length} revisiones: porteros, precios desde enero y asignar paquetes`);
