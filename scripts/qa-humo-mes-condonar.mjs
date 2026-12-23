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
 *   · "Condonar $100" en rojo abre Condonar con sólo ese cargo marcado;
 *     "Condonar todo el mes" marca los del mes; "Sólo recargos" marca recargos;
 *   · sin motivo no deja; un motivo de un toque sí; manda v2_waive_charges con
 *     sus cargos, el motivo y una llave; al terminar regresa al mes;
 *   · "¿Era de otro mes?" mueve el pago: no deja pasar más de lo que cubre, y
 *     con la casilla también condona lo que quedó del cargo de origen;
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

  /* ---------- Mover el pago de la academia a la mensualidad de octubre ---------- */
  await p.click('#presBody .mes-cargo:nth-of-type(2) [data-mover]');
  await p.waitForSelector(`${sheet} #presHacia`, { timeout:5000 });
  revisa('[mover] dice qué cubre hoy', /Hoy cubre Academia · sep\s*\$500\.00/.test(await texto(p, '#presBody')), await texto(p, '#presBody'));
  await p.selectOption('#presHacia', 'c-oct');
  revisa('[mover] propone lo más que se puede: $500', await p.inputValue('#presMonto') === '500');
  await p.fill('#presMonto', '500.01');
  await p.click('[data-motivo-chip="Se aplicó a la academia y era la mensualidad"]');
  await p.click('#presForm [type="submit"]');
  revisa('[mover] no deja pasar más de lo que cubre (500.01)', /sólo cubre/.test(await texto(p, '.pres-error')), await texto(p, '#presBody'));
  revisa('[mover] no llamó al servidor con un monto inválido', (await llamadas(p, 'v2_move_payment')).length === 0);
  await p.fill('#presMonto', '500');
  await p.check('#presCondDesde');
  await foto(p, 'mover');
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

/* ---------- Condonar uno, todo el mes y sólo recargos ---------- */
{
  const p = await abre();
  await p.click('.tan-mes[data-mes="2026-10"]');
  await p.waitForSelector(`${sheet} [data-condonar-uno]`, { timeout:5000 });
  await p.click('#presBody .mes-cargo:nth-of-type(3) [data-condonar-uno]');
  await p.waitForSelector(`${sheet} .cond-lista`, { timeout:5000 });
  const marcados = () => p.$$eval('#presBody [data-cond]', e => e.filter(x => x.checked).map(x => x.dataset.cond));
  revisa('[uno] sólo el recargo viene marcado', JSON.stringify(await marcados()) === '["c-rec"]', JSON.stringify(await marcados()));
  revisa('[uno] el botón rojo dice cuánto: "Condonar $100.00"', (await texto(p, '#presForm [type="submit"]')) === 'Condonar $100.00');
  revisa('[uno] dice cuánto queda debiendo: $1,000', /Queda debiendo \$1,000\.00/.test(await texto(p, '#presBody')));
  await p.click('#presForm [type="submit"]');
  revisa('[uno] sin motivo no deja', /motivo/.test(await texto(p, '.pres-error')) && (await llamadas(p, 'v2_waive_charges')).length === 0);
  await p.click('[data-motivo-chip="Recargo por error: pagó a tiempo"]');
  revisa('[uno] el motivo de un toque se escribe solo', await p.inputValue('#presMotivo') === 'Recargo por error: pagó a tiempo');
  await foto(p, 'condonar-uno');
  await p.click('#presForm [type="submit"]');
  await p.waitForFunction(() => window.__llamadas.some(l => l.n === 'v2_waive_charges'), null, { timeout:5000 });
  const w = (await llamadas(p, 'v2_waive_charges'))[0].params;
  revisa('[uno] manda el cargo, el motivo y una llave', JSON.stringify(w.charge_ids) === '["c-rec"]' && w.reason === 'Recargo por error: pagó a tiempo' && String(w.idempotency_key).length >= 8 && w.player_id === 'p1', JSON.stringify(w));
  await p.waitForFunction(() => window.__llamadas.filter(l => l.n === 'v2_player_month_detail').length >= 2, null, { timeout:5000 });
  revisa('[uno] regresa a octubre ya corregido', (await llamadas(p, 'v2_player_month_detail')).at(-1).params.period === '2026-10-01');

  // Todo el mes: marca los 3 que debe.
  await p.waitForSelector(`${sheet} [data-condonar-mes]`, { timeout:5000 });
  await p.click('#presBody [data-condonar-mes]');
  await p.waitForSelector(`${sheet} .cond-lista`, { timeout:5000 });
  revisa('[todo el mes] marca los 3 cargos de octubre', JSON.stringify((await marcados()).sort()) === '["c-aca","c-oct","c-rec"]');
  // Sólo recargos y Ninguno.
  await p.click('[data-sel="recargos"]');
  revisa('[rápidos] "Sólo recargos" deja sólo el recargo', JSON.stringify(await marcados()) === '["c-rec"]');
  await p.click('[data-sel="nada"]');
  revisa('[rápidos] "Ninguno" no deja condonar', JSON.stringify(await marcados()) === '[]' && await p.isDisabled('#presForm [type="submit"]'));
  await p.click('[data-cond="c-aca"]');
  revisa('[casilla] marcar uno a mano suma $500', (await texto(p, '#presForm [type="submit"]')) === 'Condonar $500.00');
  revisa('[teléfono] la lista no se sale', !(await desborda(p)));
  await foto(p, 'condonar-varios');
  await p.close();
}

/* ---------- Desde Ajustar: "Condonar varios" ---------- */
{
  const p = await abre({ ancho:1280 });
  await p.click('[data-ajustes]');
  await p.waitForSelector(`${sheet} [data-pres="condonar"]`, { timeout:5000 });
  await p.click(`${sheet} [data-pres="condonar"]`);
  await p.waitForSelector(`${sheet} .cond-lista`, { timeout:5000 });
  revisa('[ajustar] "Condonar varios" abre con todo lo que debe marcado', (await p.$$eval('#presBody [data-cond]:checked', e => e.length)) === 3);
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
