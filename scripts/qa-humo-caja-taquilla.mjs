/* TAQUILLA › CAJA REDISEÑADA (26/12/2026).
 *
 * Pedido: "pondría cuáles fueron los pagos por efectivo y por transferencia…
 * en los últimos movimientos que haya un buscador: pongo DT Alexis o DT Brandon
 * y que me salgan los pagos de ese güey… que esté bien fácil de checar".
 *
 * Levanta /v2/taquilla/ REAL con un Supabase falso y revisa:
 *   · arriba: lo que entró en Efectivo, Transferencia y Tarjeta con cuántos
 *     cobros; tocar uno filtra la lista y se quita con la ×;
 *   · el buscador pregunta al servidor (todo el historial) y enseña cuántos y
 *     cuánto entró/salió; "DT Alexis" manda las palabras tal cual;
 *   · sin la función nueva en la base, busca en los 60 que ya trajo;
 *   · movimientos por día en dos renglones; al tocar uno se abre con quién lo
 *     registró, Editar y Reembolsar;
 *   · la caja dice desde qué conteo cuenta; guardar conteo, meter y sacar
 *     efectivo llaman a v2_cash_adjust; sin la base nueva esos botones no salen.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const PUERTO = srv.address().port;

const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const HOY = iso(new Date()), AYER = iso(new Date(Date.now() - 864e5)), ANTES = iso(new Date(Date.now() - 3 * 864e5));
const mv = (id, date, type, who, amount, method, category, concept, extra = {}) =>
  ({ id, date, type, who, playerName: type === 'income' ? who : null, amount, method, category, concept, status:'posted', source:'tanneros_v2', registeredBy:'Zul', registeredByIsAccount:false, playerId: type === 'income' ? 'p-' + id : null, ...extra });
const MOVS = [
  mv('m1', HOY, 'income', 'Santiago Ríos Medina', 1100, 'Efectivo', 'Mensualidad', 'Mensualidad ene'),
  mv('m2', HOY, 'income', 'Valentina Cruz Ortega', 850, 'Transferencia', 'Mensualidad', 'Mensualidad ene', { reference:'SPEI 4471' }),
  mv('m3', HOY, 'expense', 'Alexis (DT porteros)', 500, 'Efectivo', 'Profesor de porteros', 'Semana 52'),
  mv('m4', HOY, 'income', 'Mateo Herrera Luna', 750, 'Tarjeta', 'Mensualidad', 'Mensualidad ene'),
  mv('m5', HOY, 'income', 'Emiliano Vargas Soto', 1100, 'Transferencia', 'Mensualidad', 'Mensualidad ene'),
  mv('m6', AYER, 'income', 'Regina Paredes Gil', 650, 'Efectivo', 'Mensualidad', 'Mensualidad dic · Recargo dic'),
  mv('m7', AYER, 'expense', 'Brandon (DT T12)', 1200, 'Transferencia', 'Nómina profesores', 'Quincena dic 2'),
  mv('m8', ANTES, 'income', 'Diego Salas Ponce', 900, 'Efectivo', 'Mensualidad', 'Mensualidad dic · Recargo dic', { status:'refunded' }),
];
const VIEJOS = [ // Sólo los encuentra la búsqueda del servidor (hace meses).
  mv('v1', '2026-10-17', 'expense', 'Alexis (DT porteros)', 500, 'Efectivo', 'Profesor de porteros', 'Semana 42'),
  mv('v2', '2026-09-12', 'expense', 'Alexis (DT porteros)', 500, 'Efectivo', 'Profesor de porteros', 'Semana 37'),
];
const SNAP = (conCaja = true) => ({ businessDate:HOY, incomeTotal:3800, expenseTotal:500, netTotal:3300, expectedCash:2350, cashTodayNet:600,
  methods:[{ method:'Efectivo', income:1100, expense:500, net:600, incomeCount:1, expenseCount:1 },
           { method:'Transferencia', income:1950, expense:0, net:1950, incomeCount:2, expenseCount:0 },
           { method:'Tarjeta', income:750, expense:0, net:750, incomeCount:1, expenseCount:0 }],
  movements:MOVS, canViewLedger:true,
  ...(conCaja ? { cash:{ expected:2350, countDate:AYER, countAmount:1750, cashIn:1100, cashOut:500, deposits:0, withdrawals:0 },
                  cashAdjustments:[{ id:'a1', kind:'deposit', amount:0.01, note:null, by:'Mich' }].slice(0, 0) } : {}) });

const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ nombre:n, ok, detalle:d });
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium', args:['--no-sandbox'] });

async function abre({ conCaja = true, conBusqueda = true, ancho = 390 } = {}) {
  const p = await nav.newPage({ viewport:{ width:ancho, height:844 }, deviceScaleFactor: process.env.SHOTS ? 3 : 1 });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  await p.addInitScript(({ snap, viejos, conBusqueda }) => {
    window.__llamadas = [];
    const m = ['cobranza','contabilidad','taquilla','jugadores'].map(c => ({ module_code:c, enabled:true, can_read:true, can_write:true }));
    const R = { v2_my_context:[{ user_id:'u1', display_name:'Mich', organization_id:'o1', organization_name:'Tannery City FC', role:'Presidencia', is_owner:true }],
      v2_my_navigation:m, v2_cashier_snapshot:snap, v2_open_receivables:[], v2_orders_to_collect:[], v2_payments_to_reconcile:[],
      v2_club_config:{ name:'Tannery City', whatsapp:'524792651338' }, v2_billing_players:[], v2_can_correct:true };
    const norm = s => String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    window.__fakeSupabase = {
      auth:{ getSession:async()=>({data:{session:{user:{id:'u1'}}}}), getUser:async()=>({data:{user:{id:'u1'}}}), onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}), refreshSession:async()=>({data:{},error:null}) },
      rpc:async(n, params)=>{
        window.__llamadas.push({ n, params });
        if (n === 'v2_cashier_search') {
          if (!conBusqueda) return { data:null, error:{ code:'PGRST202', message:'Could not find the function public.v2_cashier_search' } };
          const tok = norm(params.query||'').split(/\s+/).filter(t => t.length >= 3);
          const met = params.method ? params.method[0].toUpperCase() + params.method.slice(1) : null;
          const rows = [...snap.movements, ...viejos].filter(x => (!params.movement_type || x.type === params.movement_type)
            && (!met || x.method === met) && (params.status === 'all' || x.status === params.status)
            && tok.every(t => norm([x.playerName,x.who,x.concept,x.category,x.registeredBy,x.reference].join(' ')).includes(t)));
          const suma = t => rows.filter(x => x.type === t && x.status === 'posted').reduce((a, x) => a + x.amount, 0);
          return { data:{ total:rows.length, incomeTotal:suma('income'), expenseTotal:suma('expense'), movements:rows }, error:null };
        }
        if (n === 'v2_cash_adjust') return { data:{ id:'aj1', expected:1000 }, error:null };
        return { data:R[n] ?? null, error:null };
      },
      channel:()=>({ on(){return this;}, subscribe(){return this;} }), removeChannel(){}
    };
  }, { snap:SNAP(conCaja), viejos:VIEJOS, conBusqueda });
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status:200, contentType:'text/javascript',
    body:'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.goto(`http://127.0.0.1:${PUERTO}/v2/taquilla/`, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#verTabs [data-vista="caja"]', { timeout:8000 });
  await p.click('#verTabs [data-vista="caja"]');
  await p.waitForSelector('#cajaMetodos .caja-metodo', { timeout:8000 });
  return p;
}
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(l => l.n === n).map(l => l.params), n);
const texto = async (p, sel) => ((await p.textContent(sel)) || '').replace(/\s+/g, ' ').trim();
const nombres = p => p.$$eval('#movementRows .mov-txt strong', e => e.map(x => x.textContent));
const ve = (p, sel) => p.evaluate(sel => { const e = document.querySelector(sel); scrollTo(0, e.getBoundingClientRect().top + scrollY - 150); }, sel);
const shot = async (p, n, full = true) => { if (process.env.SHOTS) await p.screenshot({ path:`${process.env.SHOTS}/${n}.png`, fullPage:full }); };

/* 1. Arriba, por método */
{
  const p = await abre();
  await ve(p, '#vistaCaja'); await p.waitForTimeout(250); await shot(p, 'caja-1-arriba', false);
  const tiles = await p.$$eval('#cajaMetodos .caja-metodo', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  revisa('[métodos] Efectivo, Transferencia y Tarjeta, en ese orden', tiles.length === 3 && /^Efectivo/.test(tiles[0]) && /Transferencia/.test(tiles[1]) && /Tarjeta/.test(tiles[2]), JSON.stringify(tiles));
  revisa('[métodos] cada uno dice cuánto y cuántos cobros', /\$1,100\.00 1 cobro · 29%/.test(tiles[0]) && /\$1,950\.00 2 cobros · 51%/.test(tiles[1]) && /\$750\.00 1 cobro/.test(tiles[2]), JSON.stringify(tiles));
  revisa('[día] entró, salió y neto', await texto(p, '#incomeDay') === '$3,800.00' && await texto(p, '#expenseDay') === '$500.00' && await texto(p, '#netDay') === '$3,300.00');
  await p.click('#cajaMetodos [data-nombre="Transferencia"]');
  await p.waitForFunction(() => document.querySelectorAll('#movementRows .mov').length === 3, null, { timeout:4000 }).catch(() => {});
  revisa('[métodos] tocar Transferencia filtra la lista', JSON.stringify(await nombres(p)) === JSON.stringify(['Valentina Cruz Ortega','Emiliano Vargas Soto','Brandon (DT T12)']), JSON.stringify(await nombres(p)));
  revisa('[métodos] la tarjeta queda marcada y sale el filtro para quitarlo', await p.getAttribute('[data-nombre="Transferencia"]', 'aria-pressed') === 'true' && /Transferencia ×/.test(await texto(p, '#movFiltro')));
  // La lista se filtra al instante con lo que ya está en pantalla; la consulta sale
  // un momento después: hay que esperarla (en CI a veces se miraba antes).
  await p.waitForFunction(() => window.__llamadas.some(l => l.n === 'v2_cashier_search'), null, { timeout:4000 }).catch(() => {});
  const s = (await llamadas(p, 'v2_cashier_search')).at(-1);
  revisa('[métodos] pregunta al servidor sólo transferencias', s?.method === 'transferencia' && s?.query === null, JSON.stringify(s));
  await p.click('[data-quita-metodo]');
  await p.waitForFunction(() => document.querySelectorAll('#movementRows .mov').length === 8, null, { timeout:4000 }).catch(() => {});
  revisa('[métodos] la × quita el filtro', (await nombres(p)).length === 8 && await p.isHidden('#movFiltro'));
  await p.close();
}

/* 1b. Pantalla simplificada */
{
  const p = await abre();
  const tabs = await p.$$eval('#verTabs [data-vista]', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  revisa('[pestañas] Hoy primero, con nombres de gente', tabs[0] === 'Hoy' && tabs.includes('Quién debe') && tabs.includes('Cuotas') && !tabs.some(t => /Montos|Conciliar|En línea|Cobranza|Caja/.test(t)), JSON.stringify(tabs));
  revisa('[portada] sin título repetido: "Taquilla" sólo en la barra', (await p.$$('main h1')).length === 0);
  revisa('[portada] el día y el corte viven dentro de Hoy', await p.$eval('#businessDate', e => !!e.closest('#vistaCaja')) && await p.$eval('#printClose', e => !!e.closest('#vistaCaja')));
  revisa('[portada] sin "no has cobrado nada": el corte vacío no se enseña', await p.isHidden('#miCorte'));
  revisa('[cobrar] cotizar a una familia nueva vive dentro de Cobrar', await p.$eval('.cotizar-link', e => !!e.closest('#collectModal') && e.getAttribute('href') === '/costos/?para=familia'));
  if (process.env.SHOTS) {
    await p.click('#verTabs [data-vista="caja"]'); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(250); await shot(p, 'taq-0-portada', false);
    await p.click('#openCollect'); await p.waitForTimeout(400); await shot(p, 'taq-5-cobrar', false);
  }
  await p.close();
}

/* 2. Buscador en todo el historial */
{
  const p = await abre();
  await p.fill('#movBuscar', 'DT Alexis');
  await p.waitForFunction(() => document.querySelectorAll('#movementRows .mov').length === 3, null, { timeout:4000 }).catch(() => {});
  await ve(p, '.caja-movs'); await p.waitForTimeout(150); await shot(p, 'caja-2-buscar', false);
  const s = (await llamadas(p, 'v2_cashier_search')).at(-1);
  revisa('[buscar] manda lo escrito, el estado y hasta qué día', s?.query === 'DT Alexis' && s?.status === 'all' && s?.until === HOY && s?.max_rows === 150, JSON.stringify(s));
  revisa('[buscar] "DT Alexis" trae también los de hace meses', (await nombres(p)).every(n => /Alexis/.test(n)) && (await nombres(p)).length === 3, JSON.stringify(await nombres(p)));
  revisa('[buscar] dice cuántos y cuánto salió', /3 movimientos · salió \$1,500\.00/.test(await texto(p, '#movResumen')), await texto(p, '#movResumen'));
  revisa('[buscar] agrupa por día', (await p.$$eval('.caja-dia-t', e => e.map(x => x.textContent))).length === 3);
  await p.click('.caja-seg [data-tipo="income"]');
  await p.waitForFunction(() => !document.querySelector('#movementRows .mov') && /Nada coincide/.test(document.querySelector('#movementsEmpty')?.textContent || ''), null, { timeout:4000 }).catch(() => {});
  revisa('[buscar] Cobros + "Alexis" no trae nada y lo dice', (await nombres(p)).length === 0 && /Nada coincide/.test(await texto(p, '#movementsEmpty')));
  await p.click('#movBuscarX');
  await p.click('.caja-seg [data-tipo=""]');
  await p.waitForTimeout(300);
  revisa('[buscar] la × borra y vuelve a la lista del día', (await nombres(p)).length === 8 && await p.isHidden('#movResumen'));
  await p.close();
}

/* 3. Sin la función nueva en la base: busca en lo que ya hay */
{
  const p = await abre({ conCaja:false, conBusqueda:false });
  await p.fill('#movBuscar', 'brandon');
  await p.waitForFunction(() => /últimos 60/.test(document.getElementById('movResumen')?.textContent || ''), null, { timeout:4000 }).catch(() => {});
  revisa('[sin base nueva] busca en los últimos 60 y lo avisa', JSON.stringify(await nombres(p)) === JSON.stringify(['Brandon (DT T12)']) && /últimos 60/.test(await texto(p, '#movResumen')), await texto(p, '#movResumen'));
  revisa('[sin base nueva] no salen Meter/Sacar efectivo', await p.isHidden('#meterEfectivo') && await p.isHidden('#sacarEfectivo'));
  await p.fill('#countedCash', '100');
  revisa('[sin base nueva] tampoco "Guardar conteo"', await p.isHidden('#guardaConteo'));
  await p.close();
}

/* 4. Dos renglones y se abre al tocar */
{
  const p = await abre();
  const r = await texto(p, '[data-mov="m2"] .mov-main');
  revisa('[movimiento] nombre, concepto y método en dos renglones', /Valentina Cruz Ortega/.test(r) && /Mensualidad ene · Transferencia/.test(r) && /\+\$850\.00/.test(r), r);
  revisa('[movimiento] cerrado no enseña los botones', await p.isHidden('[data-mov="m2"] .edit-move'));
  await p.click('[data-abre-mov="m2"]');
  await ve(p, '.caja-movs'); await p.waitForTimeout(150); await shot(p, 'caja-3-detalle', false);
  revisa('[movimiento] al tocarlo: quién cobró, referencia, Editar y Reembolsar', await p.isVisible('[data-mov="m2"] .edit-move') && await p.isVisible('[data-mov="m2"] .void-income.is-refund') && /Cobró: Zul \(escrito\)/.test(await texto(p, '[data-mov="m2"] .mov-mas')) && /Ref\. SPEI 4471/.test(await texto(p, '[data-mov="m2"] .mov-mas')));
  revisa('[movimiento] ya no hay selector de Estado', (await p.$('#movementStatus')) === null);
  revisa('[movimiento] el reembolsado sale en la misma lista, en gris y lo dice', /Reembolsado/.test(await texto(p, '[data-mov="m8"] .mov-monto')) && await p.$eval('[data-mov="m8"]', e => e.classList.contains('is-void')));
  revisa('[movimiento] los pagos van en rojo con menos', /−\$500\.00/.test(await texto(p, '[data-mov="m3"] .mov-monto')) && await p.$eval('[data-mov="m3"] .mov-monto', e => e.classList.contains('money-out')));
  await p.close();
}

/* 5. La caja física */
{
  const p = await abre();
  revisa('[caja] dice desde qué conteo cuenta', /Desde el conteo del .* \(\$1,750\.00\)/.test(await texto(p, '#cajaDesde')) && await texto(p, '#expectedCash') === '$2,350.00', await texto(p, '#cajaDesde'));
  revisa('[caja] "Guardar conteo" sale sólo al escribir lo contado', await p.isHidden('#guardaConteo'));
  await p.fill('#countedCash', '2300');
  revisa('[caja] al escribir: faltan $50 y sale "Guardar conteo"', /Faltan \$50\.00/.test(await texto(p, '#reconcileResult')) && await p.isVisible('#guardaConteo'));
  await p.click('#guardaConteo');
  await p.waitForFunction(() => /arranca en/.test(document.getElementById('cajaMsg')?.textContent || ''), null, { timeout:4000 }).catch(() => {});
  const c = (await llamadas(p, 'v2_cash_adjust')).at(-1);
  revisa('[caja] guardar conteo manda count con lo contado y el día', c?.kind === 'count' && c?.amount === 2300 && c?.adjustment_date === HOY, JSON.stringify(c));
  revisa('[caja] avisa que la caja arranca de ahí', /arranca en \$2,300\.00/.test(await texto(p, '#cajaMsg')));
  await p.click('#meterEfectivo');
  await p.waitForSelector('#cajaAjusteHoja');
  await p.waitForTimeout(150); await shot(p, 'caja-4-meter', false);
  await p.click('#cajaAjusteHoja [type=submit]');
  revisa('[meter] sin monto no se manda', (await llamadas(p, 'v2_cash_adjust')).length === 1 && /Escribe cuánto/.test(await texto(p, '#ajError')));
  await p.fill('#ajMonto', '3000'); await p.fill('#ajNota', 'Retiro del banco para la renta');
  await p.click('#cajaAjusteHoja [type=submit]');
  await p.waitForSelector('#cajaAjusteHoja', { state:'detached', timeout:4000 }).catch(() => {});
  const d = (await llamadas(p, 'v2_cash_adjust')).at(-1);
  revisa('[meter] manda deposit con monto y nota', d?.kind === 'deposit' && d?.amount === 3000 && d?.note === 'Retiro del banco para la renta', JSON.stringify(d));
  await p.click('#sacarEfectivo');
  await p.fill('#ajMonto', '1500');
  await p.click('#cajaAjusteHoja [type=submit]');
  await p.waitForSelector('#cajaAjusteHoja', { state:'detached', timeout:4000 }).catch(() => {});
  revisa('[sacar] manda withdrawal', (await llamadas(p, 'v2_cash_adjust')).at(-1)?.kind === 'withdrawal');
  revisa('[celular] no se sale de la pantalla', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await p.close();
}

await nav.close(); srv.close();
revisa('sin errores de página', !errores.length, errores.join(' | '));
const malas = revisiones.filter(r => !r.ok);
for (const r of malas) console.log(` - ${r.nombre} :: ${r.detalle}`);
if (malas.length) { console.log(`Caja Taquilla humo FAILED · ${malas.length} de ${revisiones.length}`); process.exit(1); }
console.log(`Caja Taquilla humo OK · ${revisiones.length} revisiones: por método, buscador en todo el historial, movimientos en dos renglones, conteo y meter/sacar efectivo`);
