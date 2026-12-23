/* TOCAR UN MES: VER CUÁNDO SE PAGÓ, CONDONAR Y MOVER UN PAGO.
 *
 * Presidencia (23/12/2026): "si le das clic al mes, que puedas ver cuándo se
 * hizo ese pago y que tenga el botón de condonar, un botón rojo". Venía de
 * corregir a mano las cuentas de Iker y Jorge: la academia cobrada aparte y el
 * pago de la mensualidad aplicado a la academia.
 *
 * Levanta /tanner/ REAL con un Supabase falso y revisa:
 *   · cada mes es un botón que abre su detalle: cargado, pagado, debe; cada
 *     pago con su día y método;
 *   · Condonar paso a paso (Qué → Por qué → Confirmar): desde el mes empieza en
 *     "Por qué"; "Atrás" no pierde nada; opciones de 64 px o más; nada se
 *     guarda hasta "Sí, condonar"; manda v2_waive_charges y regresa al mes;
 *   · Mover pago paso a paso (A dónde → Cuánto → Por qué → Confirmar): no deja
 *     pasar más de lo que cubre, y con la casilla condona lo que quedó;
 *   · quien no ajusta no ve Condonar ni Mover (sí ve el detalle y Cobrar);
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

// Jorge, simplificado: septiembre pagado (pero a la academia), octubre debe.
const ESTADO = (canAdjust) => ({
  canAdjust,
  player: { id:'p1', first_name:'Jorge', last_name:'Rodríguez', status:'active', category:'T12', guardians:[] },
  summary: { balance: 1100, paid_total: 500, credit_available: 0, credit_held: 0, by_type:[] },
  ledger: [
    { id:'c-rec', date:'2026-10-06', kind:'charge', subtype:'late_fee', amount:100, charge_balance:100, period:'2026-10-01', running_balance:1100 },
    { id:'c-aca', date:'2026-10-05', kind:'charge', subtype:'academy_fee', amount:500, charge_balance:500, period:'2026-10-01', running_balance:1000 },
    { id:'c-oct', date:'2026-10-05', kind:'charge', subtype:'monthly_fee', amount:800, charge_balance:500, allocated:300, period:'2026-10-01', running_balance:500 },
    { id:'pay-9', date:'2026-09-04', kind:'payment', amount:-800, status:'posted', method:'transfer', running_balance:0 },
    { id:'c-asep', date:'2026-09-05', kind:'charge', subtype:'academy_fee', amount:500, charge_balance:0, allocated:500, period:'2026-09-01', running_balance:800 },
    { id:'c-sep', date:'2026-09-05', kind:'charge', subtype:'monthly_fee', amount:800, charge_balance:0, allocated:300, period:'2026-09-01', running_balance:300 }
  ],
  other_payments: [], documents: [], orders: [], academies: []
});
const DETALLE = {
  '2026-10': [
    { id:'c-oct', type:'monthly_fee', amount:800, balance:500, adjusted:0, adjustments:[], payments:[{ paymentId:'pay-9', date:'2026-09-04', method:'transfer', amount:300, paymentTotal:800 }] },
    { id:'c-aca', type:'academy_fee', amount:500, balance:500, adjusted:0, adjustments:[], payments:[], dueDate:'2026-10-05' },
    { id:'c-rec', type:'late_fee', amount:100, balance:100, adjusted:0, adjustments:[], payments:[], parentId:'c-aca' }
  ],
  '2026-09': [
    { id:'c-sep', type:'monthly_fee', amount:800, balance:0, adjusted:500, adjustments:[{ type:'waiver', amount:500, reason:'Error del sistema anterior' }], payments:[{ paymentId:'pay-9', date:'2026-09-04', method:'transfer', amount:300, paymentTotal:800 }] },
    { id:'c-asep', type:'academy_fee', amount:500, balance:0, adjusted:0, adjustments:[], payments:[{ paymentId:'pay-9', date:'2026-09-04', method:'transfer', amount:500, paymentTotal:800 }] }
  ]
};

const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ nombre:n, ok:!!ok, detalle:d });
const foto = async (p, n) => { if (process.env.FOTOS) await p.screenshot({ path:`${process.env.FOTOS}/${n}.png` }); };
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });

async function abre({ canAdjust = true, canCollect = true, ancho = 390 } = {}) {
  const p = await nav.newPage({ viewport:{ width:ancho, height:844 } });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  await p.addInitScript(({ estado, detalle, canCollect }) => {
    window.__llamadas = [];
    const m = ['cobranza','contabilidad','taquilla','jugadores','finanzas'].map(c => ({ module_code:c, enabled:true, can_read:true, can_write:true }));
    const R = { v2_my_context:[{ user_id:'u1', display_name:'Mich', organization_id:'o1', organization_name:'Tannery City FC', role:'Presidencia', is_owner:true }],
      v2_my_navigation:m, v2_player_account_statement:estado, v2_player_change_history:[], v2_player_family:[],
      v2_player_collection:{ canCollect, canOrders:false, prices:null, orders:[], tickets:{}, charges:[
        { id:'c-oct', type:'monthly_fee', period:'2026-10-01', label:'Mensualidad oct', balance:500, sponsor:false },
        { id:'c-aca', type:'academy_fee', period:'2026-10-01', label:'Academia oct', balance:500, sponsor:false },
        { id:'c-rec', type:'late_fee', period:'2026-10-01', label:'Recargo oct', balance:100, sponsor:false }] },
      v2_waive_charges:{ ok:true, count:1, amount:100 },
      v2_move_payment:{ ok:true, amount:300, fromBalance:500, toBalance:200 } };
    window.__fakeSupabase = {
      auth:{ getSession:async()=>({data:{session:{user:{id:'u1'}}}}), getUser:async()=>({data:{user:{id:'u1'}}}), onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}) },
      rpc:async(n, params)=>{
        window.__llamadas.push({ n, params });
        if (n==='v2_player_month_detail') return { data:{ period:params.period, canAdjust:estado.canAdjust, charges:detalle[String(params.period).slice(0,7)] || [] }, error:null };
        return { data:R[n] ?? null, error:null };
      },
      from:()=>({ select(){return this;}, eq(){return this;}, order(){return this;}, limit(){return Promise.resolve({data:[],error:null});}, then(r){return Promise.resolve({data:[],error:null}).then(r);} }),
      channel:()=>({ on(){return this;}, subscribe(){return this;} }), removeChannel(){}
    };
  }, { estado:ESTADO(canAdjust), detalle:DETALLE, canCollect });
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status:200, contentType:'text/javascript',
    body:'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.goto(`http://127.0.0.1:${PUERTO}/v2/tanner/?id=p1`, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('.tan-meses [data-mes]', { timeout:8000 });
  return p;
}
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(l => l.n === n), n);
const texto = async (p, sel) => ((await p.textContent(sel)) || '').replace(/\s+/g, ' ');
const sheet = '#presSheet:not(.hidden)';
const paso = p => p.$eval('.flujo-pasos [aria-current="step"]', e => `${e.firstElementChild.textContent} ${e.lastChild.textContent}`.trim()).catch(() => '');
const desborda = p => p.evaluate(() => { const s = document.querySelector('#presSheet'); return s.scrollWidth > s.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1; });

/* ---------- Detalle del mes ---------- */
{
  const p = await abre();
  revisa('[meses] los dos meses son botones que abren su detalle', JSON.stringify(await p.$$eval('.tan-meses [data-mes]', e => e.map(x => x.tagName + x.dataset.mes))) === '["BUTTON2026-10","BUTTON2026-09"]');
  await p.click('.tan-mes[data-mes="2026-10"]');
  await p.waitForSelector(`${sheet} .mes-cargo`, { timeout:5000 });
  const t = await texto(p, '#presBody');
  revisa('[octubre] título del mes', /Octubre de 2026/.test(t), t.slice(0, 80));
  revisa('[octubre] cargado $1,400 · pagado $300 · debe $1,100', /Cargado\s*\$1,400\.00/.test(t) && /Pagado\s*\$300\.00/.test(t) && /Debe\s*\$1,100\.00/.test(t), t.slice(0, 200));
  revisa('[octubre] el pago dice cuándo y con qué, y que fue parte de uno mayor', /Pagó \$300\.00\s*4 sep 2026 · Transferencia · de un pago de \$800\.00/.test(t), t);
  revisa('[octubre] el recargo se llama "Recargo de academia"', /Recargo de academia/.test(t));
  revisa('[octubre] la academia dice "Sin pagos todavía · vencía el 5 oct 2026"', /Sin pagos todavía · vencía el 5 oct 2026/.test(t));
  revisa('[octubre] un botón rojo "Condonar" por cada cargo que debe', JSON.stringify(await p.$$eval('#presBody [data-condonar-uno]', e => e.map(x => x.textContent))) === '["Condonar $500.00","Condonar $500.00","Condonar $100.00"]');
  revisa('[octubre] "Condonar todo el mes · $1,100" y "Cobrar $1,100"', /Condonar todo el mes · \$1,100\.00/.test(t) && /Cobrar \$1,100\.00/.test(t));
  revisa('[teléfono] nada se sale de la pantalla', !(await desborda(p)));
  await foto(p, 'mes-octubre');
  revisa('[octubre] lo pidió con el mes correcto', (await llamadas(p, 'v2_player_month_detail')).at(-1)?.params?.period === '2026-10-01');

  // Septiembre: pagado y con una condonación con su motivo.
  await p.click('[data-pres-cerrar]');
  await p.click('.tan-mes[data-mes="2026-09"]');
  await p.waitForSelector(`${sheet} .mes-cargo`, { timeout:5000 });
  const s = await texto(p, '#presBody');
  revisa('[septiembre] se ve lo condonado y su motivo', /Condonación \$500\.00\s*“Error del sistema anterior”/.test(s), s);
  revisa('[septiembre] al corriente: sin Cobrar ni Condonar', /Al corriente/.test(s) && !(await p.$('#presBody [data-cobrar]')) && !(await p.$('#presBody [data-condonar-uno]')));
  revisa('[septiembre] cada pago trae "¿Era de otro mes?"', (await p.$$('#presBody [data-mover]')).length === 2);
  await foto(p, 'mes-septiembre');

  /* ---------- Mover pago, paso a paso: A dónde → Cuánto → Por qué → Confirmar ---------- */
  await p.click('#presBody .mes-cargo:nth-of-type(2) [data-mover]');
  await p.waitForSelector(`${sheet} [data-hacia]`, { timeout:5000 });
  revisa('[mover 1] pregunta a dónde va, en el paso 1 de 4', await paso(p) === '1 A dónde' && /¿A qué cargo va este pago\?\s*Hoy cubre Academia · sep con \$500\.00/.test(await texto(p, '#presBody')), await paso(p));
  revisa('[mover 1] los destinos son botones grandes (64 px o más)', (await p.$$eval('#presBody [data-hacia]', e => e.every(x => x.getBoundingClientRect().height >= 64))));
  await foto(p, 'mover-1');
  await p.click('[data-hacia="c-oct"]');
  await p.waitForSelector(`${sheet} [data-cuanto]`, { timeout:5000 });
  revisa('[mover 2] tocar el destino avanza a "Cuánto" y propone $500', await paso(p) === '2 Cuánto' && /\$500\.00\s*Lo más que se puede/.test(await texto(p, '[data-cuanto="todo"]')) && await p.getAttribute('[data-cuanto="todo"]', 'aria-pressed') === 'true');
  await p.click('[data-cuanto="otro"]');
  await p.fill('#presMonto', '500.01');
  await p.click('#presBody [data-ir="3"]');
  revisa('[mover 2] no deja pasar más de lo que cubre (500.01)', /sólo cubre \$500\.00/.test(await texto(p, '.pres-error')) && await paso(p) === '2 Cuánto', await texto(p, '#presBody'));
  await p.fill('#presMonto', '500');
  await p.click('[data-cond-desde]');
  revisa('[mover 2] la casilla de condonar el origen se marca', await p.getAttribute('[data-cond-desde]', 'aria-checked') === 'true');
  await foto(p, 'mover-2');
  await p.click('#presBody [data-ir="3"]');
  await p.waitForSelector(`${sheet} [data-motivo-chip]`, { timeout:5000 });
  revisa('[mover 3] pregunta el motivo con opciones grandes', await paso(p) === '3 Por qué' && (await p.$$('#presBody [data-motivo-chip]')).length === 3);
  await p.click('[data-motivo-chip="Se aplicó a la academia y era la mensualidad"]');
  await p.waitForSelector(`${sheet} .flujo-resumen`, { timeout:5000 });
  const rm = await texto(p, '.flujo-resumen');
  revisa('[mover 4] el resumen dice cuánto, de dónde, a dónde, condona y por qué', await paso(p) === '4 Confirmar' && /Vas a mover\s*\$500\.00/.test(rm) && /Deja de cubrir\s*Academia · sep/.test(rm) && /Pasa a\s*Mensualidad · oct 2026/.test(rm) && /Y se condona/.test(rm) && /“Se aplicó a la academia y era la mensualidad”/.test(rm), rm);
  revisa('[mover 4] el botón dice "Sí, mover $500.00"', (await texto(p, '#presForm [type="submit"]')) === 'Sí, mover $500.00');
  revisa('[mover] nada se guardó antes de confirmar', (await llamadas(p, 'v2_move_payment')).length === 0);
  await p.click('#presForm [data-ir="3"]');
  revisa('[mover] "Atrás" regresa al motivo sin perderlo', await paso(p) === '3 Por qué' && await p.getAttribute('[data-motivo-chip="Se aplicó a la academia y era la mensualidad"]', 'aria-pressed') === 'true');
  await p.click('[data-motivo-chip="Se aplicó a la academia y era la mensualidad"]');
  await p.waitForSelector(`${sheet} .flujo-resumen`, { timeout:5000 });
  revisa('[teléfono] el resumen no se sale', !(await desborda(p)));
  await foto(p, 'mover-4');
  await p.click('#presForm [type="submit"]');
  await p.waitForFunction(() => window.__llamadas.some(l => l.n === 'v2_waive_charges'), null, { timeout:5000 });
  const mv = (await llamadas(p, 'v2_move_payment'))[0]?.params || {};
  revisa('[mover] manda pago, de dónde, a dónde, monto y motivo', mv.payment_id === 'pay-9' && mv.from_charge_id === 'c-asep' && mv.to_charge_id === 'c-oct' && mv.amount === 500 && /academia/.test(mv.reason), JSON.stringify(mv));
  const cd = (await llamadas(p, 'v2_waive_charges'))[0]?.params || {};
  revisa('[mover] con la casilla, condona lo que quedó de la academia', JSON.stringify(cd.charge_ids) === '["c-asep"]' && /-c$/.test(cd.idempotency_key || ''), JSON.stringify(cd));
  await p.waitForFunction(() => window.__llamadas.filter(l => l.n === 'v2_player_month_detail').length >= 3, null, { timeout:5000 });
  revisa('[mover] al terminar regresa al mes de septiembre', (await llamadas(p, 'v2_player_month_detail')).at(-1)?.params?.period === '2026-09-01');
  revisa('[mover] avisa lo que hizo', /se pasaron \$300\.00.*condonó/.test(await texto(p, '#presToast')), await texto(p, '#presToast'));
  await p.close();
}

/* ---------- Condonar paso a paso: Qué → Por qué → Confirmar ---------- */
{
  const p = await abre();
  await p.click('.tan-mes[data-mes="2026-10"]');
  await p.waitForSelector(`${sheet} [data-condonar-uno]`, { timeout:5000 });
  await p.click('#presBody .mes-cargo:nth-of-type(3) [data-condonar-uno]');
  await p.waitForSelector(`${sheet} [data-motivo-chip]`, { timeout:5000 });
  revisa('[uno] desde el mes ya sabe qué: empieza en "Por qué" (paso 2 de 3)', await paso(p) === '2 Por qué');
  revisa('[uno] los motivos son botones grandes con su explicación', (await p.$$eval('#presBody .flujo-opcion', e => e.every(x => x.getBoundingClientRect().height >= 64))) && /Pagó antes del día límite/.test(await texto(p, '#presBody')));
  await foto(p, 'condonar-2');
  // "Otro motivo": se escribe; con 4 letras no avanza.
  await p.click('[data-motivo-otro]');
  await p.fill('#presMotivo', 'abcd');
  await p.click('#presBody [data-ir="3"]');
  revisa('[otro] con 4 letras no avanza y lo dice', /al menos 5 letras/.test(await texto(p, '.pres-error')) && await paso(p) === '2 Por qué');
  // Atrás: el paso 1 trae marcado sólo el recargo.
  await p.click('#presBody [data-ir="1"]');
  await p.waitForSelector(`${sheet} [data-cond]`, { timeout:5000 });
  const marcados = () => p.$$eval('#presBody [data-cond][aria-checked="true"]', e => e.map(x => x.dataset.cond));
  revisa('[qué] "Atrás" muestra sólo el recargo marcado', await paso(p) === '1 Qué' && JSON.stringify(await marcados()) === '["c-rec"]', JSON.stringify(await marcados()));
  await p.click('[data-sel="nada"]');
  revisa('[qué] "Ninguno" apaga el botón grande', JSON.stringify(await marcados()) === '[]' && await p.isDisabled('#presBody [data-ir="2"]'));
  await p.click('[data-sel="recargos"]');
  revisa('[qué] "Sólo recargos" deja sólo el recargo', JSON.stringify(await marcados()) === '["c-rec"]');
  await p.click('[data-cond="c-aca"]');
  revisa('[qué] tocar la academia la suma: "Siguiente · 2 cargos · $600.00"', (await texto(p, '#presBody [data-ir="2"]')) === 'Siguiente · 2 cargos · $600.00', await texto(p, '#presBody [data-ir="2"]'));
  revisa('[qué] las casillas son botones grandes', (await p.$$eval('#presBody [data-cond]', e => e.every(x => x.getBoundingClientRect().height >= 64))));
  revisa('[teléfono] la lista no se sale', !(await desborda(p)));
  await foto(p, 'condonar-1');
  await p.click('#presBody [data-ir="2"]');
  await p.click('[data-motivo-chip="Recargo por error: pagó a tiempo"]');
  await p.waitForSelector(`${sheet} .flujo-resumen`, { timeout:5000 });
  const r = await texto(p, '.flujo-resumen');
  revisa('[confirmar] resumen: $600, los dos cargos, el motivo y lo que queda', await paso(p) === '3 Confirmar' && /Vas a condonar\s*\$600\.00/.test(r) && /Recargo · oct 2026\s*\$100\.00/.test(r) && /Academia · oct 2026\s*\$500\.00/.test(r) && /“Recargo por error: pagó a tiempo”/.test(r) && /Queda debiendo\s*\$500\.00/.test(r), r);
  revisa('[confirmar] botón rojo grande "Sí, condonar $600.00"', (await texto(p, '#presForm [type="submit"]')) === 'Sí, condonar $600.00' && (await p.$eval('#presForm [type="submit"]', x => x.getBoundingClientRect().height)) >= 56);
  revisa('[confirmar] nada se guardó antes de confirmar', (await llamadas(p, 'v2_waive_charges')).length === 0);
  await foto(p, 'condonar-3');
  await p.click('#presForm [type="submit"]');
  await p.waitForFunction(() => window.__llamadas.some(l => l.n === 'v2_waive_charges'), null, { timeout:5000 });
  const w = (await llamadas(p, 'v2_waive_charges'))[0].params;
  revisa('[confirmar] manda los cargos, el motivo y una llave', JSON.stringify(w.charge_ids) === '["c-rec","c-aca"]' && w.reason === 'Recargo por error: pagó a tiempo' && String(w.idempotency_key).length >= 8 && w.player_id === 'p1', JSON.stringify(w));
  await p.waitForFunction(() => window.__llamadas.filter(l => l.n === 'v2_player_month_detail').length >= 2, null, { timeout:5000 });
  revisa('[confirmar] regresa a octubre ya corregido', (await llamadas(p, 'v2_player_month_detail')).at(-1).params.period === '2026-10-01');

  // Todo el mes: va directo al motivo y, atrás, trae los 3 marcados.
  await p.waitForSelector(`${sheet} [data-condonar-mes]`, { timeout:5000 });
  await p.click('#presBody [data-condonar-mes]');
  await p.waitForSelector(`${sheet} [data-motivo-chip]`, { timeout:5000 });
  await p.click('#presBody [data-ir="1"]');
  revisa('[todo el mes] marca los 3 cargos de octubre', JSON.stringify((await marcados()).sort()) === '["c-aca","c-oct","c-rec"]');
  await p.close();
}

/* ---------- Desde Ajustar: "Condonar varios" ---------- */
{
  const p = await abre({ ancho:1280 });
  await p.click('[data-ajustes]');
  await p.waitForSelector(`${sheet} [data-pres="condonar"]`, { timeout:5000 });
  await p.click(`${sheet} [data-pres="condonar"]`);
  await p.waitForSelector(`${sheet} [data-cond]`, { timeout:5000 });
  revisa('[ajustar] "Condonar varios" empieza en "Qué" con todo lo que debe marcado', await paso(p) === '1 Qué' && (await p.$$eval('#presBody [data-cond][aria-checked="true"]', e => e.length)) === 3);
  await foto(p, 'condonar-escritorio');
  await p.close();
}

/* ---------- Quien no ajusta ---------- */
{
  const p = await abre({ canAdjust:false });
  await p.click('.tan-mes[data-mes="2026-10"]');
  await p.waitForSelector(`${sheet} .mes-cargo`, { timeout:5000 });
  revisa('[sin ajustar] ve el detalle y Cobrar, pero no Condonar ni Mover', !!(await p.$('#presBody [data-cobrar]')) && !(await p.$('#presBody [data-condonar-uno], #presBody [data-condonar-mes], #presBody [data-mover]')));
  // Cobrar cierra el detalle y abre el cobro de ese mes.
  await p.click('#presBody [data-cobrar]');
  await p.waitForSelector('#cobroSheet:not(.hidden)', { timeout:5000 });
  revisa('[sin ajustar] "Cobrar" cierra el detalle y abre el cobro', await p.isHidden('#presSheet'));
  await p.close();
}

await nav.close(); srv.close();
const malas = revisiones.filter(r => !r.ok);
for (const r of revisiones) console.log(`${r.ok ? '✓' : '✗'} ${r.nombre}${r.ok ? '' : `  → ${r.detalle}`}`);
for (const e of errores) console.log(`✗ ${e}`);
console.log(`\nMes y condonar: ${revisiones.length - malas.length}/${revisiones.length} revisiones${errores.length ? `, ${errores.length} errores de página` : ''}`);
if (malas.length || errores.length) process.exit(1);
