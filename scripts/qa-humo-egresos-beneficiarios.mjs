/* A QUIÉN SE LE PAGÓ Y LAS GRÁFICAS (25/11/2026, h102) en Chromium.
 * Presidencia: "que podamos escoger a quién se le está pagando... agregar
 * nuevo y que sea fácil... y así para que las gráficas salgan más chidas".
 *   1. En Taquilla (y Contabilidad), "A quién" abre la lista: Staff y
 *      proveedores; quien está de baja no sale.
 *   2. Escoger lo pone en el campo y el egreso se manda con ese nombre.
 *   3. "Otro" deja escribirlo a mano.
 *   4. "+ Agregar nuevo": del Staff con un toque, o un proveedor nuevo.
 *   5. Gráficas: lo que entró y salió, a quién se le paga más (con filtro),
 *      nómina por mes, proveedores con fechas, adeudos y la lista con
 *      "Dar de baja".
 *   6. En el celular nada se sale de la pantalla.
 *   Desde el 18/12/2026 las gráficas viven en Dinero (/dinero/), con el
 *   marcador, quién nos debe y cómo entra el dinero.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const PAYEES = [
  { id: 'b', name: 'Brandon Andrade', kind: 'staff', active: true, aliases: ['DT Brandon'], total: 25900, lastPaidOn: '2026-11-08' },
  { id: 'm', name: 'Maxi Ponce', kind: 'staff', active: false, aliases: [], total: 3800, lastPaidOn: '2026-09-30' },
  { id: 't', name: 'Tremor', kind: 'proveedor', active: true, aliases: [], total: 40060, lastPaidOn: '2026-09-01' },
  { id: 'c', name: 'Compras por internet', kind: 'proveedor', active: true, aliases: ['Amazon'], total: 3793, lastPaidOn: '2026-11-08' },
];
const ANALITICA = {
  ingresos: 269633, egresos: 175310, adeudo: 43388,
  porBeneficiario: [{ id: 't', name: 'Tremor', kind: 'proveedor', total: 40060, count: 5, last: '2026-09-01' }, { id: 'b', name: 'Brandon Andrade', kind: 'staff', total: 25900, count: 21, last: '2026-11-08' },
    { id: null, name: 'Otros (sin asignar)', kind: 'otro', total: 13657, count: 20, last: '2026-11-08' }],
  nominaPorMes: [{ name: 'Brandon Andrade', mes: '2026-10', total: 1600 }, { name: 'Brandon Andrade', mes: '2026-11', total: 800 }, { name: 'Checo Martínez', mes: '2026-11', total: 700 }],
  proveedores: [{ name: 'Tremor', total: 40060, pagos: [{ fecha: '2026-09-01', monto: 20000, concepto: 'Uniformes T10' }] },
    // Textos largos de verdad (Presidencia, 26/11: "se ve descuadrado... checa que no se vea así en todos los textos").
    { name: 'Publicidad en internet y redes sociales del club', total: 1690, pagos: [{ fecha: '2026-09-08', monto: 890, concepto: 'Pago de publicidad de Facebook - Campaña Septiembre Tanners y porteros 2026' }, { fecha: '2026-08-27', monto: 800, concepto: 'Publicidad en Instagram - Campaña de Tanners Septiembre larga larga' }] }],
  egresosPorCategoria: [{ name: 'Nómina profesores', total: 25900 }, { name: 'Renta cancha', total: 20000 }, { name: 'Torneos, eventos y premios', total: 8800 }, { name: 'Proveedor', total: 4100 }], ingresosPorTipo: [{ name: 'Mensualidad', total: 136563 }, { name: 'Uniformes y tienda', total: 81915 }],
  ingresosPorCategoria: [{ name: 'T10', total: 83357 }], adeudoPorCategoria: [{ name: 'Baby Tanner', total: 13538, cargos: 47 }], adeudoPorTipo: [{ name: 'Mensualidad', total: 34138, cargos: 70 }],
  uniformes: { entro: 81915, pagadoProveedor: 40060 },
};
const FAKE = `
  window.__rpc=[];
  export function createClient(){return{auth:{getSession:async()=>({data:{session:{user:{id:'u1'}}}}),getUser:async()=>({data:{user:{id:'u1'}}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    from:()=>({select(){return this},eq(){return this},order(){return this},limit(){return this},then(r){return Promise.resolve({data:[],error:null}).then(r)}}),storage:{from:()=>({})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){},
    rpc:async(n,p={})=>{window.__rpc.push({n,p:JSON.parse(JSON.stringify(p))});const ok=d=>({data:d,error:null});
      const L=window.__p||(window.__p=${JSON.stringify(PAYEES)});
      if(n==='v2_my_context')return ok([{organization_id:'o1',organization_name:'Tannery City FC',role:'Presidencia'}]);
      if(n==='v2_my_navigation')return ok((window.__nav||['inicio','contabilidad','finanzas','cobranza','metricas']).map(c=>({module_code:c,enabled:true,can_read:true,can_write:true})));
      if(n==='v2_collection_snapshot')return ok({collection_rate:72,covered:36,collection_population:50,current_period_receivable:9800,total_receivable:43388,pending_players:45,residual_receivable:12000,residual_players:9,needs_configuration:0});
      if(n==='v2_bi_serie'||n==='v2_bi_tablero')return {data:null,error:{message:'Not authorized'}};
      if(n==='v2_finance_monthly'){window.__mes=(window.__mes||[]).concat(p);const y=new Date().getFullYear();
        if(String(p.desde||'').startsWith(String(y-1)))return ok([{mes:(y-1)+'-10',ingresos:200000,egresos:150000}]);
        if(window.__sinMes)return {data:null,error:{message:'function v2_finance_monthly does not exist'}};
        return ok([{mes:y+'-10',ingresos:150000,egresos:100000},{mes:y+'-11',ingresos:119633,egresos:75310}]);}
      if(n==='v2_my_modules')return ok([{module_code:'accounting',enabled:true,can_read:true,can_write:true}]);
      if(n==='v2_expense_payees')return ok({payees:L,staffSinAlta:[{id:'s9',name:'Luis Felipe',title:'Formador'}]});
      if(n==='v2_save_expense_payee'){const name=p.name||'Luis Felipe';if(p.payee_id){const x=L.find(y=>y.id===p.payee_id);x.active=p.active;}else L.push({id:'n'+L.length,name,kind:p.kind,active:true,aliases:[],total:0});return ok({id:'n',name,kind:p.kind});}
      if(n==='v2_finance_analytics')return ok(${JSON.stringify(ANALITICA)});
      if(n==='v2_post_expense')return ok('e1');
      if(n==='v2_finance_detail'){window.__det=(window.__det||[]).concat(p);if(p.dimension==='adeudoCategoria')return ok([{jugador:'Niño Uno',categoria:'Baby Tanner',cargos:3,saldo:1850,desde:'2026-09-05',conceptos:['Mensualidad 2026-09']},{jugador:'Niño Dos',categoria:'Baby Tanner',cargos:1,saldo:650,desde:'2026-11-05',conceptos:[]}]);
        if(window.__largo)return ok([{fecha:'2026-10-02',concepto:'Pago de publicidad de Facebook e Instagram - Campaña de porteros y Tanners de septiembre y octubre',categoria:'Publicidad en internet y redes sociales',quien:'Meta Platforms Ireland Limited',metodo:'transfer',monto:1690}]);
        return ok(['2026-10-01','2026-10-08','2026-10-09','2026-10-22','2026-10-29','2026-11-05','2026-11-12','2026-11-19','2026-11-20','2026-11-24'].map((fecha,i)=>({fecha,concepto:'Semana '+(i+1),categoria:'Nómina profesores',quien:'DT Brandon',metodo:'transfer',monto:400})));}
      if(n==='v2_open_receivables')return ok([{player_id:'p1',player_name:'Adán Ibarra',player_status:'active',charge_type:'monthly_fee',billing_period:'2026-09-01',due_date:'2026-09-05',balance_due:1300},
        {player_id:'p1',player_name:'Adán Ibarra',player_status:'active',charge_type:'monthly_fee',billing_period:'2026-10-01',due_date:'2026-10-05',balance_due:650},
        {player_id:'p2',player_name:'Beto Ruiz',player_status:'active',billing_period:'2026-10-01',due_date:'2026-10-05',balance_due:650},
        {player_id:'p5',player_name:'Maximiliano Alejandro de la Santísima Trinidad Hernández Villaseñor',player_status:'active',billing_period:'2026-11-01',due_date:'2026-11-05',balance_due:650},
        {player_id:'p3',player_name:'Ciro Baja',player_status:'inactive',billing_period:'2026-08-01',due_date:'2026-08-05',balance_due:900},
        {player_id:'p4',player_name:'Dani Futuro',player_status:'active',billing_period:'2099-01-01',due_date:'2099-01-05',balance_due:650}]);
      if(n==='v2_search_index')return ok([{id:'p1',phones:'4771234567'}]);
      if(n==='v2_club_config')return ok({whatsapp:'524771112233',name:'Tannery City FC'});
      if(n==='v2_billing_players')return ok([{player_id:'p1',player_name:'Adán Ibarra',last_payment_date:'2026-10-05'},{player_id:'p2',player_name:'Beto Ruiz',last_payment_date:null},{player_id:'p9',player_name:'Zoe Al Corriente',last_payment_date:'2026-12-03'}]);
      if(n==='v2_accounting_overview')return ok({period:String(p.p_period||'').slice(0,7),month:{income:24250,expense:36400,result:-12150},quality:{recurrent:21200,extraordinary:3050},breakEven:{fixedMonthly:17816.67,recurrentMonth:21200,covered:true},
        incomeByCategory:[{category:'Mensualidad',amount:21200,count:5,items:[{method:'Transferencia',amount:13600},{method:'Efectivo',amount:4000},{method:'Tarjeta',amount:2150},{method:'Mercado Pago',amount:1450}]},{category:'Tienda',amount:3050,count:3,items:[{method:'Efectivo',amount:2450},{method:'Tarjeta',amount:600}]}]});
      if(n==='v2_payments_to_reconcile')return ok({rows:[{paymentId:'x1',playerId:'p2',status:'pending',amount:650}],summary:{}});
      if(n==='v2_adjustment_authorizations')return ok([{id:'a1',status:'approved'},{id:'a2',status:'posted'}]);
      if(['v2_expenses','v2_unresolved_credit'].includes(n))return ok([]);
      return ok(null);}}}`;
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
let fallos = 0, corridas = 0;
const revisa = (n, ok, d) => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d ? `\n   ${d}` : ''}`); } };
async function abre(url, ancho) {
  const pg = await nav.newPage({ viewport: { width: ancho, height: 900 } });
  // Los datos de prueba son de oct–dic 2026: el reloj se queda ahí para que
  // "este año" no sea un 2027 vacío cuando la prueba corre después (01/01/2027).
  await pg.clock.setFixedTime(new Date('2026-12-15T12:00:00-06:00'));
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127)/, (r) => r.abort());
  await pg.route('**/v2/supabase-client.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  await pg.route('**/v2/branding-auto.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await pg.goto(BASE + url, { waitUntil: 'networkidle' });
  await pg.waitForSelector(url.includes('dinero') ? '#secDinero:not([hidden])' : '#view:not(.hidden)', { timeout: 8000, state: url.includes('dinero') ? 'attached' : 'visible' });
  if (url.includes('dinero')) {
    // Dinero va en pestañas (31/12/2026): antes de tocar algo, se toca su
    // pestaña (y su sub-pestaña del Análisis), como lo haría una persona.
    const muestra = (sel) => pg.evaluate((s) => {
      const e = document.querySelector(s) || document.querySelector(s.split(' ')[0]); if (!e) return;
      const t = e.closest('[data-pestana]'); if (t) document.querySelector(`#dnTabs [data-tab="${t.dataset.pestana}"]`)?.click();
      const sb = e.closest('article[data-sub]'); if (sb) document.querySelector(`#dnSubtabs [data-sub="${sb.dataset.sub}"]`)?.click();
    }, sel).catch(() => {});
    for (const f of ['click', 'fill', 'waitForSelector']) { const orig = pg[f].bind(pg); pg[f] = async (sel, ...r) => { await muestra(sel); return orig(sel, ...r); }; }
  }
  return { pg, errs };
}
// Taquilla y Contabilidad usan el mismo campo.
const taq = fs.readFileSync('v2/taquilla/app.js', 'utf8'), con = fs.readFileSync('v2/contabilidad/app.js', 'utf8');
revisa('Taquilla pega la lista en "A quién"', /pegaSelector\(\$\('expenseWho'\)/.test(taq));
revisa('Contabilidad la pega al corregir un gasto (registrar es en Taquilla)', /pegaSelector\(document\.getElementById\(`eeWho-/.test(con) && !/v2_post_expense/.test(con));
const txt = async (pg, sel) => (await pg.textContent(sel)).replace(/\s+/g, ' ').trim();

for (const ancho of [1280, 390]) {
  const n = ancho === 390 ? ' (celular)' : '';
  // El campo "A quién" tal como lo pega Taquilla (una página mínima con el
  // mismo módulo y la misma función del servidor, de mentira).
  const pg = await nav.newPage({ viewport: { width: ancho, height: 900 } });
  // Los datos de prueba son de oct–dic 2026: el reloj se queda ahí para que
  // "este año" no sea un 2027 vacío cuando la prueba corre después (01/01/2027).
  await pg.clock.setFixedTime(new Date('2026-12-15T12:00:00-06:00'));
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127)/, (r) => r.abort());
  await pg.route('**/__benef.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:16px;font-family:sans-serif"><div class="hoja-taquilla" style="position:fixed;inset:0;z-index:9991;background:#fff;padding:16px"><form id="f"><label>A quién<input id="who" style="width:100%;box-sizing:border-box"></label><input id="concept"><button id="save">Guardar</button></form></div>' +
    '<script type="module">' + FAKE.replace('export function createClient', 'function createClient') + ';const c=createClient();const rpc=async(n,p)=>{const {data,error}=await c.rpc(n,p);if(error)throw error;return data;};' +
    'const {pegaSelector}=await import("/v2/beneficiarios.js");pegaSelector(document.getElementById("who"),{rpc,org:"o1"});' +
    'document.getElementById("f").addEventListener("submit",e=>{e.preventDefault();window.__enviado=document.getElementById("who").value;});window.__listo=1;</script>' }));
  await pg.goto(BASE + '/__benef.html');
  await pg.waitForFunction(() => window.__listo === 1);
  await pg.click('#who');
  await pg.waitForSelector('.benef-hoja', { timeout: 3000 });
  const hoja = await txt(pg, '.benef-hoja');
  revisa('1. la lista sale encima de la hoja de Taquilla (no detrás)' + n, await pg.evaluate(() => { const r = document.querySelector('.benef-hoja').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + 20); return !!e?.closest('.benef-hoja'); }));
  revisa('1. abre la lista con Staff y Proveedores' + n, /Staff/.test(hoja) && /Proveedores/.test(hoja) && /Brandon Andrade/.test(hoja) && /Tremor/.test(hoja), hoja);
  revisa('1. quien está de baja no sale' + n, !/Maxi Ponce/.test(hoja));
  await pg.fill('.benef-buscar', 'amazon');
  revisa('1. busca por alias' + n, /Compras por internet/.test(await txt(pg, '.benef-cuerpo')) && !/Tremor/.test(await txt(pg, '.benef-cuerpo')));
  await pg.fill('.benef-buscar', '');
  await pg.click('.benef-op[data-pon="Brandon Andrade"]');
  revisa('2. escoger lo pone en el campo' + n, await pg.inputValue('#who') === 'Brandon Andrade' && !(await pg.$('.benef-hoja')) && /Staff/.test(await txt(pg, '.benef-ligado')));
  await pg.click('#save');
  revisa('2. se guarda con ese nombre' + n, await pg.evaluate(() => window.__enviado) === 'Brandon Andrade');
  await pg.click('#who'); await pg.waitForSelector('.benef-hoja');
  await pg.click('[data-otro]');
  await pg.fill('#who', 'Juan');
  revisa('3. Otro deja escribirlo a mano' + n, await pg.inputValue('#who') === 'Juan' && !(await pg.$('.benef-hoja')));
  await pg.click('#concept'); await pg.waitForTimeout(100);
  revisa('3. y dice que es Otro' + n, /Otro/.test(await txt(pg, '.benef-ligado')));
  await pg.evaluate(() => { const i = document.getElementById('who'); i.value = ''; i.dataset.libre = ''; });
  await pg.click('#who'); await pg.waitForSelector('.benef-hoja');
  await pg.click('[data-nuevo]');
  revisa('4. agregar muestra el Staff que falta' + n, /Luis Felipe/.test(await txt(pg, '.benef-nuevo')));
  await pg.click('[data-staff="s9"]'); await pg.waitForTimeout(250);
  const sp = await pg.evaluate(() => window.__rpc.filter((x) => x.n === 'v2_save_expense_payee').pop()?.p);
  revisa('4. del Staff con un toque y queda escogido' + n, sp?.staff_member_id === 's9' && sp?.kind === 'staff' && await pg.inputValue('#who') === 'Luis Felipe', JSON.stringify(sp));
  await pg.evaluate(() => { const i = document.getElementById('who'); i.value = ''; });
  await pg.click('#who'); await pg.waitForSelector('.benef-hoja');
  await pg.click('[data-nuevo]');
  await pg.click('[data-tipo="proveedor"]');
  await pg.fill('.benef-nuevo input', 'Imprenta del Centro');
  await pg.click('[data-guardar]'); await pg.waitForTimeout(250);
  const pp = await pg.evaluate(() => window.__rpc.filter((x) => x.n === 'v2_save_expense_payee').pop()?.p);
  revisa('4. un proveedor nuevo' + n, pp?.name === 'Imprenta del Centro' && pp?.kind === 'proveedor' && await pg.inputValue('#who') === 'Imprenta del Centro', JSON.stringify(pp));
  await pg.click('#who'); await pg.waitForSelector('.benef-hoja');
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/a-quien${ancho === 390 ? '-cel' : ''}.png` });
  revisa('6. la hoja no se sale' + n, await pg.evaluate(() => document.documentElement.scrollWidth) <= ancho);
  await pg.keyboard.press('Escape');
  revisa('la hoja se cierra con Escape' + n, !(await pg.$('.benef-hoja')));
  revisa('sin errores en la hoja' + n, errs.length === 0, errs.join(' | '));
  await pg.close();

  // Gráficas
  const g = await abre('/v2/dinero/index.html', ancho);
  // Mes a mes (h104): "que sea interactivo... como una web de $50,000".
  await g.pg.waitForSelector('#grMesPanel:not([hidden]) .gr-mescol', { timeout: 5000 });
  revisa('F2. mes a mes: una columna por mes con Entró y Salió' + n, (await g.pg.$$('#grMes .gr-mescol')).length === 2 && (await g.pg.$$('#grMes .gr-mescol i.ing')).length === 2 && /Entró/.test(await txt(g.pg, '#grMesPanel .gr-leyenda')));
  const det0 = await txt(g.pg, '#grMesDetalle');
  revisa('F2. arranca en el último mes: cuánto entró, salió y quedó' + n, /Nov/.test(det0) && /\$119,633/.test(det0) && /\$75,310/.test(det0) && /Quedó\s*\$44,323/.test(det0), det0);
  await g.pg.click('#grMes [data-mes$="-10"]');
  const det1 = await txt(g.pg, '#grMesDetalle');
  revisa('F2. tocar otro mes cambia el detalle' + n, /Oct/.test(det1) && /Quedó\s*\$50,000/.test(det1) && await g.pg.$eval('#grMes [data-mes$="-10"]', (b) => b.getAttribute('aria-pressed')) === 'true', det1);
  const mp = await g.pg.evaluate(() => window.__mes);
  revisa('F2. pide el mes a mes del periodo y del mismo tramo del año pasado' + n, mp.length >= 2 && mp.some((x) => /-01-01$/.test(x.desde || '') && x.desde.slice(0, 4) === String(new Date().getFullYear() - 1)), JSON.stringify(mp));
  const dIng = await txt(g.pg, '#dIngresos'), dEg = await txt(g.pg, '#dEgresos');
  revisa('F2. Entró dice cuánto subió contra el año pasado' + n, /\+35%/.test(dIng) && /año pasado/.test(dIng) && await g.pg.$eval('#dIngresos', (e) => e.dataset.tono) === 'bien', dIng);
  revisa('F2. Salió subió: se marca como malo' + n, /\+17%/.test(dEg) && await g.pg.$eval('#dEgresos', (e) => e.dataset.tono) === 'mal', dEg);
  // DINERO (18/12/2026): el marcador, quién nos debe (tarjetas y ficha), las bajas
  // como histórico, cómo entra el dinero; todo en la misma hoja que las gráficas.
  await g.pg.waitForFunction(() => document.getElementById('dnEntro').textContent !== '—', null, { timeout: 5000 });
  const marc = await txt(g.pg, '.dn-marcador');
  revisa('D. marcador: entró vs salió del mes y el resultado' + n, /\$24,250/.test(marc) && /\$36,400/.test(marc) && /Mes en contra −\$12,150/.test(marc), marc.slice(0, 200));
  revisa('D. la línea a superar y la posesión, en palabras' + n, /119\.1%|119%/.test(marc) && /sobran \$3,383\.33/.test(marc) && /87% recurrente/.test(marc), marc);
  await g.pg.click('.dn-barra[data-explica="linea"]');
  revisa('D. tocar una barra explica qué es' + n, /costo fijo del mes/.test(await txt(g.pg, '#dnExplica')) && !(await g.pg.$eval('#dnExplica', (e) => e.hidden)));
  revisa('D. sin indicadores tipo sistema' + n, !(await g.pg.$('.health,.tos-health')));
  revisa('D. Por autorizar con lo que espera decisión' + n, /Por autorizar · 1/.test(await txt(g.pg, '#dnPorAutorizar')) && await g.pg.$eval('#dnPorAutorizar', (a) => a.getAttribute('href')) === '/contabilidad/');
  await g.pg.waitForSelector('#dnTiles .dn-tile', { timeout: 5000 });
  const deben = await txt(g.pg, '.dn-cobrar-head');
  revisa('C. nos deben: sólo activos (sin bajas) y lo dice en palabras' + n, /Nos deben \$3,900/.test(deben) && /4 Tanners/.test(deben) && /Más \$900 de bajas, aparte/.test(deben), deben);
  revisa('C. ritmo del mes y meses anteriores, tal cual de la base' + n, /72%/.test(deben) && /36 de 50/.test(deben) && /\$12,000 de meses anteriores/.test(deben), deben);
  const tiles = await g.pg.$$eval('#dnTiles .dn-tile', (t) => t.map((x) => x.innerText.replace(/\s+/g, ' ')));
  revisa('C. tarjetas: la deuda más grande primero y grande' + n, tiles.length === 4 && /\$1,950/.test(tiles[0]) && /Adán Ibarra/.test(tiles[0]) && await g.pg.$eval('#dnTiles .dn-tile', (b) => b.classList.contains('dn-tile-grande')) && !/Ciro/.test(tiles.join(' ')), JSON.stringify(tiles));
  revisa('C. etapa en cada tarjeta (2 meses, vencido, por vencer)' + n, /2 meses o más/i.test(tiles[0]) && tiles.some((t) => /Por vencer/i.test(t) && /Dani Futuro/.test(t)), JSON.stringify(tiles));
  revisa('C. avisa la transferencia por revisar (no cobrar dos veces)' + n, tiles.some((t) => /Beto Ruiz/.test(t) && /Transferencia por revisar/.test(t)) && /transferencia por revisar/.test(await txt(g.pg, '#dnAviso')));
  await g.pg.click('#dnTiles .dn-tile');
  await g.pg.waitForSelector('#dnHoja[open]', { timeout: 3000 });
  const ficha = await txt(g.pg, '#dnHoja');
  revisa('C. tocar la tarjeta abre su ficha: cuánto debe y de qué' + n, /Adán Ibarra/.test(ficha) && /Debe\s*\$1,950\.00/.test(ficha) && /2 meses/.test(ficha), ficha.slice(0, 200));
  revisa('C. Cobrar lleva a Taquilla con el Tanner y el monto' + n, /action=cobrar&player=p1&amount=1950/.test(await g.pg.$eval('#dnHoja .dn-btn-oro', (a) => a.getAttribute('href'))));
  const wa = await g.pg.$eval('#dnHoja .dn-btn-wa', (a) => a.getAttribute('href'));
  revisa('C. WhatsApp con el mensaje de su etapa y el número completo' + n, /^https:\/\/wa\.me\/524771234567\?text=/.test(wa) && /Ad%C3%A1n/.test(wa), wa);
  revisa('C. y su estado de cuenta' + n, await g.pg.$eval('#dnHoja a[href^="/tanner/"]', (a) => a.getAttribute('href')) === '/tanner/?id=p1');
  await g.pg.click('#dnHoja .dn-hoja-cerrar');
  revisa('C. la ficha se cierra' + n, !(await g.pg.$('#dnHoja[open]')));
  await g.pg.click('#dnChips [data-grupo="bajas"]');
  const bajas = await txt(g.pg, '#dnTiles');
  revisa('C. bajas: histórico de lo que debían al irse' + n, /Ciro Baja/.test(bajas) && /\$900/.test(bajas) && /Se fue debiendo/.test(bajas) && /histórico/.test(await txt(g.pg, '#dnAviso')), bajas);
  await g.pg.click('#dnTiles .dn-tile');
  await g.pg.waitForSelector('#dnHoja[open]');
  revisa('C. una baja se cierra con ajuste de Presidencia, no se cobra' + n, /Se fue debiendo/.test(await txt(g.pg, '#dnHoja')) && await g.pg.$eval('#dnHoja .dn-btn-oro', (a) => a.getAttribute('href')) === '/contabilidad/#ajustes' && !(await g.pg.$('#dnHoja .dn-btn-wa')));
  await g.pg.click('#dnHoja .dn-hoja-cerrar');
  await g.pg.click('#dnChips [data-grupo="todos"]');
  await g.pg.fill('#dnBusca', 'adan');
  revisa('C. el buscador encuentra sin acentos' + n, (await g.pg.$$('#dnTiles .dn-tile')).length === 1 && /Adán/.test(await txt(g.pg, '#dnTiles')));
  await g.pg.fill('#dnBusca', 'zoe');
  revisa('C. y abre el estado de cuenta de quien no debe' + n, /Zoe Al Corriente/.test(await txt(g.pg, '#dnPadron')) && await g.pg.$eval('#dnPadron a', (a) => a.getAttribute('href')) === '/tanner/?id=p9');
  await g.pg.fill('#dnBusca', '');
  const metodos = await txt(g.pg, '.dn-entra');
  revisa('E. cómo entra el dinero: por forma de pago y suma lo del mes' + n, /\$24,250 entraron así/.test(metodos) && /Transferencia\s*\$13,600/.test(metodos) && /Efectivo\s*\$6,450/.test(metodos) && /En línea/.test(metodos) && !/sin forma de pago/.test(metodos), metodos);
  await g.pg.click('.dn-metodo[data-k="efectivo"]');
  revisa('E. tocar un método dice cuánto y cuántos pagos' + n, /Efectivo: \$6,450\.00 en 2 pagos/.test(await txt(g.pg, '#dnEntraF')));
  await g.pg.click('#dnCargoVarios');
  await g.pg.waitForSelector('#presSheet:not(.hidden)', { timeout: 4000 });
  revisa('C. cargo a varios Tanners abre su hoja' + n, /Cargo a varios Tanners/.test(await txt(g.pg, '#presSheet')));
  await g.pg.click('#mCerrar');
  if (process.env.SHOTS) await g.pg.waitForTimeout(800), await g.pg.screenshot({ path: `${process.env.SHOTS}/dinero${ancho === 390 ? '-cel' : ''}.png`, fullPage: true });
  await g.pg.waitForFunction(() => document.getElementById('kIngresos').textContent !== '—', null, { timeout: 5000 });
  await g.pg.waitForTimeout(1100); // las cifras cuentan hacia arriba
  revisa('5. entró, salió, quedó y nos deben' + n, /269,633/.test(await txt(g.pg, '#kIngresos')) && /175,310/.test(await txt(g.pg, '#kEgresos')) && /94,323/.test(await txt(g.pg, '#kQueda')) && /43,388/.test(await txt(g.pg, '#kAdeudo')));
  const benef = await txt(g.pg, '#grBenef');
  revisa('5. a quién se le paga más, con cuántos pagos y el último' + n, /Tremor.*Proveedor · 5 pagos · último 1 sep/.test(benef) && /Brandon Andrade/.test(benef), benef);
  await g.pg.click('#filtroTipo [data-tipo="staff"]');
  revisa('5. filtro Staff' + n, /Brandon/.test(await txt(g.pg, '#grBenef')) && !/Tremor/.test(await txt(g.pg, '#grBenef')));
  revisa('5. nómina por mes con totales' + n, /Oct 26.*Nov 26/.test(await txt(g.pg, '#grNomina thead')) && /\$2,400/.test(await txt(g.pg, '#grNomina tbody')) && /\$3,100/.test(await txt(g.pg, '#grNomina tfoot')), await txt(g.pg, '#grNomina'));
  revisa('5. proveedores con fecha y concepto' + n, /1 sep · Uniformes T10/.test(await txt(g.pg, '#grProv')));
  revisa('5. adeudo por categoría con cargos' + n, /Baby Tanner.*47 cargos/.test(await txt(g.pg, '#grDeuCat')));
  revisa('5. uniformes: queda y % pagado' + n, /Quedan \$41,855/.test(await txt(g.pg, '#grUniformes')) && /49%/.test(await txt(g.pg, '#grUniformes')));
  // Animadas e interactivas.
  await g.pg.waitForTimeout(1200);
  revisa('7. las barras crecen hasta su tamaño' + n, await g.pg.$eval('#grBenef .gr-carril i', (i) => i.style.width) === '100%');
  revisa('7. los periodos son un selector deslizante' + n, await g.pg.$eval('#periodos', (e) => e.classList.contains('tos-seg') && !!e.querySelector('.tos-seg-pastilla')));
  const pas = async () => g.pg.$eval('#periodos .tos-seg-pastilla', (e) => e.style.transform);
  const antes = await pas();
  await g.pg.click('#periodos [data-periodo="mes"]'); await g.pg.waitForTimeout(500);
  revisa('7. la pastilla se mueve al periodo elegido' + n, (await pas()) !== antes, antes + ' -> ' + await pas());
  const per = await g.pg.evaluate(() => window.__rpc.filter((x) => x.n === 'v2_finance_analytics').pop()?.p);
  revisa('7. cambiar de periodo pide ese rango' + n, /-01$/.test(per?.desde || '') && per?.desde?.slice(0, 7) === per?.hasta?.slice(0, 7), JSON.stringify(per));
  await g.pg.click('#periodos [data-periodo="anio"]'); await g.pg.waitForTimeout(400);
  await g.pg.click('#grBenef button.gr-fila[data-clave="b"]');
  await g.pg.waitForSelector('#grBenef .gr-desglose.abierto .gr-det', { timeout: 3000 });
  const det = await txt(g.pg, '#grBenef .gr-desglose');
  revisa('8. picarle a Brandon abre sus pagos con resumen' + n, /10 movimientos · \$4,000 · promedio \$400/.test(det) && /Semana 1/.test(det) && /Transferencia/.test(det), det.slice(0, 200));
  const sem = await txt(g.pg, '#grBenef .gr-semanas');
  revisa('9. staff: semana por semana con la fecha de cada pago' + n, /Semana por semana/.test(sem) && /pagado el jue 1 oct/.test(sem) && /Pagado el jue 1 oct/.test(det), sem.slice(0, 200));
  revisa('9. marca la semana que no se le pagó' + n, /sin pago: 12–18 oct/.test(sem) && (await g.pg.$$('#grBenef .gr-sem-lista li.falta')).length >= 1, sem.slice(0, 300));
  revisa('9. avisa si una semana trae dos pagos' + n, /dos pagos o más: 5–11 oct, 16–22 nov/.test(sem), sem);
  revisa('8. con su mini gráfica por mes' + n, (await g.pg.$$('#grBenef .gr-mes')).length === 2);
  // Tocar un mes: cuánto fue ese mes y sólo sus movimientos (18/12/2026).
  await g.pg.click('#grBenef .gr-meses [data-mes$="-11"]');
  const elegido = await txt(g.pg, '#grBenef .gr-mes-elegido');
  revisa('8. tocar un mes dice cuánto se pagó ese mes' + n, /Nov 2026 · se pagó/.test(elegido) && /\$2,000/.test(elegido) && /5 movimientos/.test(elegido), elegido);
  const visibles = await g.pg.$$eval('#grBenef .gr-det li:not([hidden])', (l) => l.map((x) => x.dataset.mes));
  revisa('8. y deja sólo los movimientos de ese mes' + n, visibles.length === 5 && visibles.every((m) => m === '2026-11'), JSON.stringify(visibles));
  await g.pg.click('#grBenef .gr-meses [data-mes$="-11"]');
  revisa('8. tocarlo otra vez regresa a todos, sin texto de instrucciones' + n, (await g.pg.$$('#grBenef .gr-det li:not([hidden])')).length === 10 && (await txt(g.pg, '#grBenef .gr-mes-elegido')) === '' && await g.pg.isHidden('#grBenef .gr-mes-elegido'));
  await g.pg.click('#grBenef button.gr-fila[data-clave="b"]'); await g.pg.waitForTimeout(350);
  await g.pg.click('#grBenef button.gr-fila[data-clave="b"]');
  await g.pg.waitForSelector('#grBenef .gr-desglose.abierto .gr-det', { timeout: 3000 });
  if (process.env.SHOTS) await g.pg.waitForTimeout(600), await (await g.pg.$('#grBenef')).screenshot({ path: `${process.env.SHOTS}/graficas-desglose${ancho === 390 ? '-cel' : ''}.png` });
  revisa('8. muestra 8 y deja ver todos' + n, (await g.pg.$$('#grBenef .gr-det li:not([hidden])')).length === 8 && /Ver los 10/.test(det));
  await g.pg.click('#grBenef .gr-mas');
  revisa('8. "Ver los 10" abre todos' + n, (await g.pg.$$('#grBenef .gr-det li:not([hidden])')).length === 10);
  const d1 = await g.pg.evaluate(() => window.__det.at(-1));
  revisa('8. pide el desglose del beneficiario en el periodo' + n, d1?.dimension === 'beneficiario' && d1?.clave === 'b' && /-01-01$/.test(d1?.desde || ''), JSON.stringify(d1));
  await g.pg.click('#grBenef button.gr-fila[data-clave="b"]'); await g.pg.waitForTimeout(350);
  revisa('8. picarle otra vez lo cierra' + n, await g.pg.$eval('#grBenef button.gr-fila[data-clave="b"]', (b) => b.getAttribute('aria-expanded')) === 'false' && await g.pg.$eval('#grBenef .gr-desglose', (d) => d.hidden));
  await g.pg.click('#grDeuCat button.gr-fila');
  await g.pg.waitForSelector('#grDeuCat .gr-desglose.abierto .gr-det');
  const dd = await txt(g.pg, '#grDeuCat .gr-desglose'), d2 = await g.pg.evaluate(() => window.__det.at(-1));
  revisa('8. el adeudo por categoría abre quién debe (hoy, sin periodo)' + n, /2 jugadores · \$2,500/.test(dd) && /Niño Uno/.test(dd) && /3 cargos/.test(dd) && d2.desde === null && d2.clave === 'Baby Tanner', dd.slice(0, 160));
  await g.pg.click('#grNomina .gr-celda[data-clave="b|2026-10"]');
  await g.pg.waitForSelector('#grNominaDesglose.abierto .gr-det');
  revisa('8. una celda de la nómina abre ese mes de esa persona' + n, (await g.pg.evaluate(() => window.__det.at(-1).clave)) === 'b|2026-10' && /Brandon Andrade · Oct 26/.test(await txt(g.pg, '#grNominaDesglose')));
  await g.pg.click('#grProv .gr-ver-todo');
  await g.pg.waitForSelector('#grProv .gr-desglose.abierto .gr-det');
  revisa('8. cada proveedor abre todos sus pagos' + n, (await g.pg.evaluate(() => window.__det.at(-1).clave)) === 't');
  await g.pg.click('#grUniformes button.gr-fila[data-clave="Uniformes y tienda"]');
  await g.pg.waitForSelector('#grUniformes .gr-desglose.abierto');
  revisa('8. uniformes: lo que entró abre sus cobros' + n, (await g.pg.evaluate(() => window.__det.at(-1))).dimension === 'ingresoTipo' && !!(await g.pg.$('.gr-anillo')));
  // La lista en tarjetas (26/11/2026): "hazla más interactiva... que no sea una fila larguísima".
  const chips = await g.pg.$$eval('#grListaFiltro button', (bs) => bs.map((b) => b.textContent.replace(/\s+/g, ' ').trim()));
  revisa('L. filtros con cuántos hay en cada uno' + n, JSON.stringify(chips) === '["Todos 3","Staff 1","Proveedores 2","De baja 1"]', JSON.stringify(chips));
  await g.pg.waitForSelector('#grLista .gr-persona');
  const tarjetas = await g.pg.$$eval('#grLista .gr-persona', (t) => t.map((x) => x.innerText.replace(/\s+/g, ' ')));
  revisa('L. tarjetas con iniciales y lo pagado, lo que más se paga primero (sin los de baja)' + n, tarjetas.length === 3 && /^T Tremor/.test(tarjetas[0]) && /\$40,060/.test(tarjetas[0]) && !/Maxi/.test(tarjetas.join(' ')), JSON.stringify(tarjetas));
  await g.pg.click('#grListaFiltro [data-filtro-lista="baja"]');
  revisa('L. "De baja" enseña a quien ya no está' + n, /Maxi Ponce/.test(await txt(g.pg, '#grLista')) && (await g.pg.$$('#grLista .gr-persona')).length === 1);
  await g.pg.click('#grListaFiltro [data-filtro-lista="todos"]');
  await g.pg.fill('#grListaBusca', 'amazon');
  revisa('L. el buscador también encuentra por alias' + n, /Compras por internet/.test(await txt(g.pg, '#grLista')) && (await g.pg.$$('#grLista .gr-persona')).length === 1);
  await g.pg.fill('#grListaBusca', '');
  await g.pg.click('#grLista [data-persona="b"]');
  await g.pg.waitForSelector('#grHoja .gr-det', { timeout: 4000 });
  const hojaP = await txt(g.pg, '#grHoja');
  revisa('L. tocar una tarjeta abre su hoja: total, último pago y sus pagos' + n, /Brandon Andrade/.test(hojaP) && /Pagado en total\s*\$25,900/.test(hojaP) && /Sus pagos/.test(hojaP) && /Semana por semana/.test(hojaP), hojaP.slice(0, 200));
  if (process.env.SHOTS) await g.pg.waitForTimeout(700), await g.pg.screenshot({ path: `${process.env.SHOTS}/lista-hoja${ancho === 390 ? '-cel' : ''}.png` }), await g.pg.click('#grHoja [data-cierra-hoja]'), await g.pg.waitForTimeout(100), await (await g.pg.$('#grLista')).evaluate((e) => e.closest('.panel').scrollIntoView()), await g.pg.waitForTimeout(500), await (await g.pg.$('#grLista')).evaluate(() => 0), await g.pg.screenshot({ path: `${process.env.SHOTS}/lista${ancho === 390 ? '-cel' : ''}.png` });
  if (await g.pg.$('#grHoja')) await g.pg.click('#grHoja [data-cierra-hoja]');
  revisa('L. la hoja se cierra' + n, !(await g.pg.$('#grHoja')));
  await g.pg.click('#grLista [data-persona="t"]');
  await g.pg.waitForSelector('#grHoja [data-baja="t"]', { timeout: 4000 });
  await g.pg.click('#grHoja [data-baja="t"]');
  await g.pg.waitForSelector('.tosdlg', { timeout: 3000 });
  await g.pg.click('.tosdlg-btn:not(.tosdlg-cancel)'); await g.pg.waitForTimeout(300);
  const bj = await g.pg.evaluate(() => window.__rpc.filter((x) => x.n === 'v2_save_expense_payee').pop()?.p);
  revisa('5. dar de baja manda active=false' + n, bj?.payee_id === 't' && bj?.active === false, JSON.stringify(bj));
  if (process.env.SHOTS) await g.pg.waitForTimeout(1500), await g.pg.screenshot({ path: `${process.env.SHOTS}/graficas-dinero${ancho === 390 ? '-cel' : ''}.png`, fullPage: true });
  revisa('6. Gráficas no se sale' + n, await g.pg.evaluate(() => document.documentElement.scrollWidth) <= ancho);
  await g.pg.evaluate(() => { window.__largo = 1; });
  // ¿Cómo invertimos en Tannery City? (31/12/2026): los rubros como tarjetas.
  revisa('7. rubros: el título dice el nombre del club, en positivo' + n, (await g.pg.textContent('#grRubrosPanel h2')).trim() === '¿Cómo invertimos en Tannery City FC?', await g.pg.textContent('#grRubrosPanel h2'));
  await g.pg.waitForSelector('#grRubros .gr-rubro');
  { const rub = await g.pg.$$eval('#grRubros .gr-rubro', (e) => e.map((x) => ({ n: x.querySelector('b').textContent, m: x.querySelector('strong').textContent, p: x.querySelector('.gr-rubro-pct').textContent, h: x.getBoundingClientRect().height })));
    revisa('7. rubros: 4 tarjetas de mayor a menor' + n, rub.map((x) => x.n).join('|') === 'Nómina profesores|Renta cancha|Torneos, eventos y premios|Otros', JSON.stringify(rub));
    revisa('7. rubros: los % suman 100' + n, rub.reduce((s, x) => s + parseInt(x.p, 10), 0) === 100, rub.map((x) => x.p).join());
    revisa('7. rubros: lo que no es rubro sale como Otros' + n, rub[3]?.m.replace(/\D/g, '') === '4100');
    revisa('7. rubros: tarjetas de 88 px o más' + n, rub.every((x) => x.h >= 88), rub.map((x) => Math.round(x.h)).join());
    revisa('7. rubros: el total y lo que más pesa' + n, /58,800/.test(await g.pg.textContent('#grRubrosTotal')) && /Nómina profesores/.test(await g.pg.textContent('#grRubrosTotal')));
    revisa('7. rubros: barra partida con un trozo por rubro' + n, (await g.pg.$$eval('#grRubrosMapa i', (e) => e.length)) === 4);
    revisa('7. rubros: Gráficas ya no repite "Egresos por categoría"' + n, !(await g.pg.$('#grEgCat')));
    await g.pg.click('#grRubros .gr-rubro:nth-child(2)'); await g.pg.waitForSelector('#grRubrosDesglose.abierto .gr-det', { timeout: 4000 });
    const det = await g.pg.evaluate(() => window.__det.filter((x) => x.dimension === 'egresoCategoria').pop());
    revisa('7. rubros: tocar Renta cancha pide sus pagos' + n, det?.clave === 'Renta cancha', JSON.stringify(det));
    revisa('7. rubros: la tarjeta queda marcada' + n, await g.pg.getAttribute('#grRubros .gr-rubro:nth-child(2)', 'aria-expanded') === 'true');
    await g.pg.click('#grRubros .gr-rubro:nth-child(2)'); await g.pg.waitForTimeout(350);
    revisa('7. rubros: otro toque lo cierra' + n, await g.pg.$eval('#grRubrosDesglose', (e) => e.hidden));
    if (process.env.SHOTS) await (await g.pg.$('#grRubrosPanel')).screenshot({ path: `${process.env.SHOTS}/rubros${ancho === 390 ? '-cel' : ''}.png` });
    await g.pg.click('#grRubros .gr-rubro:nth-child(1)'); await g.pg.waitForSelector('#grRubrosDesglose.abierto .gr-det', { timeout: 4000 }); }
  // Ningún texto se sale de su tarjeta (los que se desplazan de lado a propósito no cuentan).
  const salidos = await g.pg.evaluate(() => {
    const raiz = document.querySelector('.dn-page'); const malos = [];
    for (const el of raiz.querySelectorAll('span,b,strong,small,a,button,li,p,h2,h3,h4,td,th')) {
      if (!el.offsetParent || el.closest('.table-wrap,.gr-mesames,.tos-seg,.gr-chips,.dn-chips,[hidden]')) continue;
      const caja = el.parentElement.closest('.panel,.gr-prov article,.gr-kpi,.dn-tile,.dn-metodo,.dn-barra,.dn-mapa-parte'); if (!caja) continue;
      const r = el.getBoundingClientRect(), c = caja.getBoundingClientRect();
      if (r.width && (r.right > c.right + 1 || r.left < c.left - 1)) malos.push((el.className || el.tagName) + ': ' + el.textContent.trim().slice(0, 40));
    }
    return malos;
  });
  revisa('6. ningún texto se sale de su tarjeta' + n, salidos.length === 0, salidos.slice(0, 6).join(' | '));
  revisa('sin errores en Gráficas' + n, g.errs.length === 0, g.errs.join(' | '));
  await g.pg.close();
}
await nav.close(); srv.close();
if (fallos) { console.error(`Egresos y gráficas humo: ${fallos} de ${corridas} fallaron`); process.exit(1); }
console.log(`Egresos y gráficas humo OK · ${corridas} revisiones: escoger, otro, agregar, gráficas, dar de baja y celular`);
