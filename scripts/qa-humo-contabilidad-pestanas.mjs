/* CONTABILIDAD EN PESTAÑAS (31/12/2026) en Chromium, a 390 px.
 *
 * Presidencia: "en contabilidad... como si fuera un programa... que esté bien
 * acomodada la info... fácil de llegar por medio del celular".
 * Revisa: cuatro pestañas (Gastos, Por resolver, Ajustes, Patrocinios), una
 * cosa a la vez, el formulario de gasto escondido tras un botón grande, las
 * ligas de Dinero (#ajustes, #saldoAFavor) y que nada se salga del celular.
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

const FAKE = `
  window.__rpc=[];
  export function createClient(){return{auth:{getSession:async()=>({data:{session:{user:{id:'u1'}}}}),getUser:async()=>({data:{user:{id:'u1'}}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    from:()=>({select(){return this},eq(){return this},order(){return this},limit(){return this},then(r){return Promise.resolve({data:[],error:null}).then(r)}}),
    rpc:async(n,p={})=>{window.__rpc.push({n,p});const ok=d=>({data:d,error:null});
      if(n==='v2_my_context')return ok([{organization_id:'o1',organization_name:'Club Demo',role:'Presidencia'}]);
      if(n==='v2_my_modules')return ok([{module_code:'accounting',enabled:true,can_read:true,can_write:true}]);
      if(n==='v2_expenses')return ok([{id:'e1',status:'posted',amount:1200,expense_date:'2026-12-20',category:'Utilería',method:'Efectivo',concept:'Balones',supplier_name:'Deportes Uno'}]);
      if(n==='v2_unresolved_credit')return ok(window.__sinCredito?[]:[{player_id:'p1',player_name:'Niño Uno',held_credit:300,situation:'a_favor',concept:'Pago',method:'Efectivo',payment_date:'2026-12-01'}]);
      if(n==='v2_adjustment_authorizations')return ok([]);
      if(n==='v2_expense_payees')return ok({payees:[],staffSinAlta:[]});
      return ok([]);
    }}}`;

const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const revisiones = [], errores = [];
const revisa = (nombre, ok, detalle = '') => revisiones.push({ nombre, ok: !!ok, detalle });
async function abre(ruta, antes = '') {
  const pg = await nav.newPage({ viewport: { width: 390, height: 844 } });
  pg.on('pageerror', (e) => errores.push(e.message));
  if (antes) await pg.addInitScript(antes);
  await pg.route(/^https?:\/\/(?!127)/, (r) => r.abort());
  await pg.route('**/v2/supabase-client.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  await pg.route('**/v2/branding-auto.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await pg.goto(BASE + ruta, { waitUntil: 'networkidle' });
  await pg.waitForSelector('#view:not(.hidden)', { timeout: 8000 });
  return pg;
}
const txt = (pg, s) => pg.textContent(s).then((t) => (t || '').replace(/\s+/g, ' ').trim());

{
  const pg = await abre('/v2/contabilidad/index.html');
  const tabs = await pg.$$eval('#ctTabs [data-ct] span', (s) => s.map((x) => x.textContent));
  revisa('cuatro pestañas: Gastos, Por resolver, Ajustes, Patrocinios', JSON.stringify(tabs) === '["Gastos","Por resolver","Ajustes","Patrocinios"]', JSON.stringify(tabs));
  const altos = await pg.$$eval('#ctTabs [data-ct]', (b) => b.map((x) => Math.round(x.getBoundingClientRect().height)));
  revisa('las pestañas se tocan con el dedo (44 px o más)', altos.every((h) => h >= 44), JSON.stringify(altos));
  revisa('abre en Gastos: se ven los movimientos, no los ajustes ni patrocinios', await pg.isVisible('#expenseList') && await pg.isHidden('#ajustes') && await pg.isHidden('#fundingForm') && await pg.isHidden('#saldoAFavor'));
  revisa('el formulario viejo de gasto ya no sale (se paga en Taquilla)', await pg.isHidden('#expenseForm'));
  revisa('sin la barra tipo programa (logo "T", TANNEROS)', !(await pg.$('.brand-mark:not(.hidden)')) || await pg.isHidden('.brand-mark'));
  revisa('Por resolver dice cuántos hay pendientes', /1 pendiente/.test(await txt(pg, '#ctTabResolver')), await txt(pg, '#ctTabResolver'));
  revisa('Ajustes sin cola dice "al día"', (await txt(pg, '#ctTabAjustes')) === 'al día', await txt(pg, '#ctTabAjustes'));
  revisa('Registrar un gasto lleva a Taquilla › Pagar (un solo lugar para pagar)', await pg.$eval('#ctNuevoGasto', (a) => a.getAttribute('href')) === '/taquilla/?action=pagar');
  const alto = await pg.$eval('#ctNuevoGasto', (a) => a.getBoundingClientRect().height);
  revisa('el botón es grande (56 px o más)', alto >= 56, String(alto));
  revisa('pago de uniformes manda a Envíos al proveedor', await pg.$eval('.ct-acciones a:not(#ctNuevoGasto)', (a) => a.getAttribute('href')) === '/pedidos/?paso=recibir');
  for (const [t, sel, ver] of [['resolver', '#saldoAFavor', 'resolver'], ['ajustes', '#ajustes', 'ajustes'], ['patro', '#fundingForm', 'patro']]) {
    await pg.click(`#ctTabs [data-ct="${t}"]`);
    revisa(`pestaña ${t}: se ve sólo lo suyo y deja la liga ?ver=${ver}`, await pg.isVisible(sel) && await pg.isHidden('#expenseList') && new URL(pg.url()).searchParams.get('ver') === ver);
    revisa(`pestaña ${t}: nada se sale del celular`, await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await pg.click('#ctTabs [data-ct="mov"]');
  revisa('Gastos regresa y quita ?ver', await pg.isVisible('#expenseList') && !new URL(pg.url()).searchParams.get('ver'));
  if (process.env.FOTOS) await pg.screenshot({ path: `${process.env.FOTOS}/contabilidad-gastos.png` });
  await pg.close();
}
for (const [hash, sel, tab] of [['#ajustes', '#ajustes', 'ajustes'], ['#saldoAFavor', '#saldoAFavor', 'resolver']]) {
  const pg = await abre('/v2/contabilidad/index.html' + hash);
  revisa(`la liga de Dinero ${hash} abre su pestaña`, await pg.isVisible(sel) && await pg.getAttribute(`#ctTabs [data-ct="${tab}"]`, 'aria-selected') === 'true');
  await pg.close();
}
{
  const pg = await abre('/v2/contabilidad/index.html', 'window.__sinCredito=1');
  await pg.waitForTimeout(300);
  revisa('sin saldo a favor, Por resolver dice "al día"', (await txt(pg, '#ctTabResolver')) === 'al día', await txt(pg, '#ctTabResolver'));
  await pg.close();
}

await nav.close(); srv.close();
let mal = 0;
for (const r of revisiones) if (!r.ok) { mal++; console.error(` - ${r.nombre}${r.detalle ? ' :: ' + r.detalle : ''}`); }
if (errores.length) { console.error('ERRORES DEL NAVEGADOR:'); errores.forEach((e) => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Contabilidad en pestañas humo FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Contabilidad en pestañas humo OK · ${revisiones.length} revisiones: pestañas, gasto a un toque, ligas de Dinero y celular`);
