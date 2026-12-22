/* PREVENTAS (22/12/2026, h151) en Chromium.
 * Presidencia: "un botón para decir: todos tienen que hacer la preventa, que
 * les salga en su portal, ellos digan 'yo quiero' y desde ahí lo paguen"; "la
 * inscripción, un torneo o arbitrajes por adelantado".
 *   1. El club ve sus preventas como tarjetas con el número grande.
 *   2. Tocar una abre su marcador: cobrado, por cobrar, lo que deja, por
 *      talla (se toca) y por categoría; cerrada, el pedido al proveedor.
 *   3. Lanzar: producto o cobro, con precio anticipado; los errores se dicen
 *      antes de mandar y se manda sólo lo de su tipo.
 *   4. Portal: la tarjeta sale arriba. Producto: la talla NUNCA viene puesta
 *      y sin talla no avanza; con talla va a la tienda con su línea. Cobro:
 *      «Me apunto» pide confirmar, crea el cargo y luego dice «Pagar».
 *   5. En el celular nada se sale de la pantalla.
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

const hoy = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
const mas = (n) => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

const GORRA = { id: 'g1', kind: 'product', title: 'Gorra Tanner 2027', productId: 'pr1', productName: 'Gorra Tanner', productPrice: 350,
  productSizes: ['Niño', 'Adulto'], productPersonalizable: true, opensOn: mas(-3), closesOn: mas(6), deliveryOn: mas(30), minUnits: 50, categories: [], status: 'open',
  stats: { units: 38, paidUnits: 37, players: 31, total: 13300, collected: 12950, cost: 5700, named: 9, bySize: { 'Niño': 14, 'Adulto': 24 },
    eligible: 84, eligibleByCategory: { 'Sub-8': 20, 'Sub-10': 30, 'Sub-12': 34 }, byCategory: { 'Sub-8': 15, 'Sub-10': 12, 'Sub-12': 4 } } };
const INSC = { id: 'i1', kind: 'charge', title: 'Inscripción 2027', chargeType: 'registration', amount: 1800, earlyAmount: 1500, earlyUntil: mas(10),
  opensOn: mas(-1), closesOn: mas(30), categories: ['Sub-10'], status: 'open',
  stats: { units: 4, paidUnits: 1, players: 4, total: 6000, collected: 1500, cost: 0, eligible: 30, eligibleByCategory: { 'Sub-10': 30 }, byCategory: { 'Sub-10': 4 } } };
const PARCHE = { ...GORRA, id: 'p0', title: 'Parche campeón', status: 'closed', closesOn: mas(-2), minUnits: null,
  stats: { ...GORRA.stats, units: 52, bySize: { 'Niño': 20, 'Adulto': 32 }, named: 12 } };
const STAFF = { presales: [GORRA, INSC, PARCHE], products: [{ id: 'pr1', name: 'Gorra Tanner', price: 350 }, { id: 'pr2', name: 'Parche', price: 80 }],
  categories: ['Sub-8', 'Sub-10', 'Sub-12'], canProduct: true, canCharge: true };

const FAKE = `
  window.__rpc=[];
  export function createClient(){return{auth:{getSession:async()=>({data:{session:{user:{id:'u1'}}}}),getUser:async()=>({data:{user:{id:'u1'}}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    from:()=>({select(){return this},eq(){return this},order(){return this},limit(){return this},then(r){return Promise.resolve({data:[],error:null}).then(r)}}),storage:{from:()=>({})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){},
    rpc:async(n,p={})=>{window.__rpc.push({n,p:JSON.parse(JSON.stringify(p))});const ok=d=>({data:d,error:null});
      if(n==='v2_my_context')return ok([{organization_id:'o1',organization_name:'Tannery City FC',role:'Presidencia'}]);
      if(n==='v2_my_navigation')return ok(['inicio','tienda','catalogo','contabilidad'].map(c=>({module_code:c,enabled:true,can_read:true,can_write:true})));
      if(n==='v2_presales')return ok(${JSON.stringify(STAFF)});
      if(n==='v2_upsert_presale')return ok({id:'nuevo'});
      if(n==='v2_close_presale')return ok({ok:true});
      return ok(null);}}}`;

const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
let fallos = 0, corridas = 0;
const revisa = (n, ok, d) => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d ? `\n   ${d}` : ''}`); } };
const txt = async (pg, sel) => (await pg.textContent(sel)).replace(/\s+/g, ' ').trim();
const sinDesborde = (pg, ancho) => pg.evaluate((a) => document.documentElement.scrollWidth <= a, ancho);
async function nueva(ancho) {
  const pg = await nav.newPage({ viewport: { width: ancho, height: 900 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127)/, (r) => r.abort());
  await pg.route('**/v2/supabase-client.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  await pg.route('**/v2/branding-auto.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  return { pg, errs };
}

for (const ancho of [1280, 390]) {
  const n = ancho === 390 ? ' (celular)' : '';
  /* ---------- Pantalla del club ---------- */
  const { pg, errs } = await nueva(ancho);
  await pg.goto(BASE + '/v2/preventas/index.html', { waitUntil: 'networkidle' });
  await pg.waitForSelector('.pv-card', { timeout: 8000 });
  const cards = await pg.$$eval('.pv-card', (c) => c.map((x) => x.innerText.replace(/\s+/g, ' ')));
  revisa('1. tarjetas: en curso primero y cerradas aparte' + n, cards.length === 3 && /Gorra Tanner 2027/i.test(cards[0]) && /Parche campeón/i.test(cards[2]) && /Cerradas/.test(await txt(pg, '#pvLista')), JSON.stringify(cards));
  revisa('1. el número grande y la meta' + n, /38 piezas apartadas/.test(cards[0]) && /Faltan 12 para 50/.test(cards[0]) && /Cierra en 6 días/i.test(cards[0]), cards[0]);
  revisa('1. un cobro cuenta Tanners apuntados' + n, /4 Tanners apuntados/.test(cards[1]) && /4 de 30 Tanners/.test(cards[1]), cards[1]);
  revisa('1. sin indicadores tipo sistema' + n, !(await pg.$('.health,.tos-health')));
  revisa('1. Lanzar preventa a la vista' + n, await pg.isVisible('#pvNueva'));

  await pg.click('.pv-card[data-id="g1"]');
  await pg.waitForSelector('.pv-marcador');
  const m = await txt(pg, '.pv-detalle');
  revisa('2. marcador: piezas, mínimo y lo que falta' + n, /38 piezas apartadas/.test(m) && /Faltan 12/.test(m), m.slice(0, 300));
  revisa('2. cobrado, por cobrar y lo que deja (cuadra)' + n, /Cobrado\s*\$12,950/.test(m) && /Por cobrar\s*\$350/.test(m) && /Deja al club\s*\$7,600/.test(m), m);
  revisa('2. quién no ha entrado, con las categorías rezagadas' + n, /53 Tanners todavía no piden/.test(m) && /Sub-12 y Sub-10/.test(m), m);
  const tallas = await pg.$$eval('.pv-talla small', (t) => t.map((x) => x.textContent));
  revisa('2. por talla en orden' + n, JSON.stringify(tallas) === '["Adulto","Niño"]' || JSON.stringify(tallas) === '["Niño","Adulto"]', JSON.stringify(tallas));
  await pg.click('.pv-talla[data-talla="Adulto"]');
  revisa('2. tocar una talla dice cuántas y su %' + n, /24 de talla Adulto: el 63%/.test(await txt(pg, '.pv-detalle')) && await pg.$eval('.pv-talla[data-talla="Adulto"]', (b) => b.getAttribute('aria-pressed')) === 'true');
  revisa('2. el marcador no se sale' + n, await sinDesborde(pg, ancho));
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/preventa-curso${n ? '-cel' : ''}.png`, fullPage: true });
  await pg.click('#pvVolver');
  await pg.click('.pv-card[data-id="p0"]');
  await pg.waitForSelector('.pv-cierre');
  const c = await txt(pg, '.pv-cierre');
  revisa('2. cerrada: el pedido al proveedor por talla y el total' + n, /20\s*Niño/.test(c) && /32\s*Adulto/.test(c) && /52\s*Total/.test(c) && /12 llevan nombre/.test(c), c);
  revisa('2. cerrada ya no se puede cerrar ni extender' + n, !(await pg.$('#pvCerrar')) && !(await pg.$('#pvExtender')));
  await pg.click('#pvVolver');

  // Lanzar un cobro con precio anticipado mal puesto: se dice antes de mandar.
  await pg.click('#pvNueva');
  await pg.waitForSelector('#pvHoja[open]');
  await pg.click('.pv-tipo[data-kind="charge"]');
  await pg.selectOption('[name=chargeType]', 'other');
  await pg.fill('[name=title]', 'Torneo de Navidad');
  await pg.fill('[name=amount]', '600');
  await pg.fill('[name=earlyAmount]', '600');
  await pg.fill('[name=earlyUntil]', mas(5));
  await pg.click('.pv-form-pie .pv-btn-oro');
  revisa('3. el anticipado igual al normal no pasa' + n, /tiene que ser menor/.test(await txt(pg, '.pv-errores')) && !(await pg.evaluate(() => window.__rpc.some((x) => x.n === 'v2_upsert_presale'))));
  await pg.fill('[name=earlyAmount]', '500');
  await pg.locator('[name=earlyAmount]').dispatchEvent('change');
  revisa('3. dice cuánto se ahorra quien se apunta hoy' + n, /se ahorra \$100/.test(await txt(pg, '#pvForm')));
  revisa('3. la vista de la familia se arma sola' + n, /Torneo de Navidad/.test(await txt(pg, '.pv-vista')) && /\$500/.test(await txt(pg, '.pv-vista')) && /anticipado hasta el .* después \$600/.test(await txt(pg, '.pv-vista')) && /Me apunto/.test(await txt(pg, '.pv-vista')));
  await pg.click('.pv-catb[data-cat="Sub-10"]');
  revisa('3. al corregir, el error viejo se va' + n, await pg.$eval('#pvErrores', (e) => e.hidden));
  revisa('3. la hoja no se sale' + n, await sinDesborde(pg, ancho));
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/preventa-lanzar${n ? '-cel' : ''}.png` });
  await pg.click('.pv-form-pie .pv-btn-oro');
  await pg.waitForFunction(() => window.__rpc.some((x) => x.n === 'v2_upsert_presale'));
  const up = await pg.evaluate(() => window.__rpc.filter((x) => x.n === 'v2_upsert_presale').pop().p);
  revisa('3. manda el cobro con su tipo, precios y categoría' + n, up.presale_id === null && up.data.kind === 'charge' && up.data.chargeType === 'other' && up.data.amount === 600 && up.data.earlyAmount === 500
    && up.data.earlyUntil === mas(5) && JSON.stringify(up.data.categories) === '["Sub-10"]' && up.data.productId === undefined, JSON.stringify(up));
  revisa('sin errores en la pantalla del club' + n, errs.length === 0, errs.join(' | '));
  await pg.close();

  /* ---------- Portal de familias ---------- */
  const f = await nueva(ancho);
  const portal = [
    { ...GORRA, count: 31, players: [{ playerId: 'a', name: 'Ana López', category: 'Sub-8' }, { playerId: 'b', name: 'Beto López', category: 'Sub-10' }] },
    { ...INSC, priceToday: 1500, count: 4, players: [{ playerId: 'b', name: 'Beto López', category: 'Sub-10', signed: false }] }
  ];
  await f.pg.route('**/__portal.html', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/v2/familias/styles.css"><body class="fam-body" style="margin:0;padding:12px"><div id="caja" class="fam-pv-caja"></div>
    <script src="/v2/tos-dialog.js"></script>
    <script type="module">
      window.__rpc=[];window.__lista=${JSON.stringify(portal)};
      const rpc=async(n,p={})=>{window.__rpc.push({n,p});
        if(n==='v2_portal_presales')return JSON.parse(JSON.stringify(window.__lista));
        if(n==='v2_portal_presale_signup'){const x=window.__lista[1].players[0];x.signed=true;x.paid=false;x.amount=1500;return {chargeId:'c1',amount:1500};}
        return null;};
      const {pintaPreventas}=await import('/v2/familias/preventas.js');
      const deps={rpc,aviso:t=>{window.__aviso=t;},alaTienda:l=>{window.__tienda=l;},irACuenta:pid=>{window.__cuenta=pid;},
        productos:async()=>[{id:'pr1',name:'Gorra Tanner',price:350,sizes:['Niño','Adulto'],personalizable:true,active:true}]};
      await pintaPreventas(document.getElementById('caja'),deps);window.__listo=1;
    </script>` }));
  await f.pg.goto(BASE + '/__portal.html');
  await f.pg.waitForFunction(() => window.__listo === 1);
  const tarjetas = await f.pg.$$eval('.fam-pv', (t) => t.map((x) => x.innerText.replace(/\s+/g, ' ')));
  revisa('4. sale una tarjeta por preventa abierta' + n, tarjetas.length === 2 && /Gorra Tanner 2027/i.test(tarjetas[0]) && /31 Tanners ya la apartaron/.test(tarjetas[0]) && /Cierra en 6 días/i.test(tarjetas[0]), JSON.stringify(tarjetas));
  revisa('4. el cobro dice el precio anticipado y cuánto se ahorra' + n, /\$1,500/.test(tarjetas[1]) && /Precio anticipado hasta el .* · después \$1,800/.test(tarjetas[1]) && /Te ahorras \$300/.test(tarjetas[1]), tarjetas[1]);
  if (process.env.SHOTS) await f.pg.screenshot({ path: `${process.env.SHOTS}/preventa-portal${n ? '-cel' : ''}.png`, fullPage: true });
  await f.pg.click('[data-pv-abre="g1"]');
  await f.pg.click('[data-pv-quien="a"]');
  revisa('4. la talla NO viene puesta' + n, await f.pg.$eval('[data-pv-talla="a"]', (s) => s.value) === '');
  await f.pg.click('[data-pv-tienda]');
  await f.pg.waitForSelector('.fam-pv-error');
  revisa('4. sin talla no avanza y dice de quién' + n, /Ana: Elige la talla/.test(await txt(f.pg, '.fam-pv-error')) && !(await f.pg.evaluate(() => window.__tienda)));
  await f.pg.selectOption('[data-pv-talla="a"]', 'Niño');
  await f.pg.fill('[data-pv-nombre="a"]', 'ANA');
  await f.pg.click('[data-pv-tienda]');
  await f.pg.waitForFunction(() => window.__tienda);
  const l = await f.pg.evaluate(() => window.__tienda);
  revisa('4. con talla va a la tienda con su línea' + n, l.length === 1 && l[0].productId === 'pr1' && l[0].talla === 'Niño' && l[0].personalizationName === 'ANA' && l[0].cantidad === 1, JSON.stringify(l));
  revisa('4. el formulario no se sale' + n, await sinDesborde(f.pg, ancho));
  await f.pg.click('[data-pv-apuntar="i1"]');
  await f.pg.waitForSelector('.tosdlg-ok');
  revisa('4. «Me apunto» pide confirmar con el precio de hoy' + n, /Se agrega \$1,500 a la cuenta de Beto y lo pagas/.test(await txt(f.pg, 'body')));
  await f.pg.click('.tosdlg-ok');
  await f.pg.waitForSelector('[data-pv-pagar="i1"]');
  const sp = await f.pg.evaluate(() => window.__rpc.find((x) => x.n === 'v2_portal_presale_signup')?.p);
  revisa('4. crea el cargo de ese Tanner' + n, sp?.presale_id === 'i1' && sp?.player_id === 'b', JSON.stringify(sp));
  revisa('4. y ahora dice Pagar con el monto' + n, /Pagar \$1,500/.test(await txt(f.pg, '[data-pv-pagar="i1"]')));
  await f.pg.click('[data-pv-pagar="i1"]');
  revisa('4. Pagar lleva a su cuenta' + n, await f.pg.evaluate(() => window.__cuenta) === 'b');
  revisa('sin errores en el portal' + n, f.errs.length === 0, f.errs.join(' | '));
  await f.pg.close();
}

// El portal la pinta en el Inicio y en la Tienda.
const app = fs.readFileSync('v2/familias/app.js', 'utf8');
revisa('el Inicio tiene su caja de preventas', /id="famPreventas"/.test(app) && /pintaPreventas\(\$\('famPreventas'\)/.test(app));
revisa('la Tienda también', /id=\\?"famPreventasTienda\\?"/.test(app) && /pintaPreventas\(\$\('famPreventasTienda'\)/.test(app));

await nav.close(); srv.close();
if (fallos) { console.error(`Preventas: ${fallos} de ${corridas} fallaron`); process.exit(1); }
console.log(`Preventas en navegador OK · ${corridas} revisiones (club, portal, celular)`);
