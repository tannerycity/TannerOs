/* "HOY HAY" EN DINERO: efectivo y banco, cada uno desde su conteo.
 *
 * Presidencia (30/12/2026): "que cuadre lo que tenemos ahorita, el dinero en
 * la cuenta y en efectivo... cierre de año 2026". Revisa con un Supabase
 * falso: los dos números y su suma, la explicación al tocar cada uno, el
 * conteo del banco (con montos que no valen) y que sin permiso no se cuenta.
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
await new Promise(r => srv.listen(4783, r));

const ESTADO = { player:{ id:'p1' }, summary:{}, ledger:[], other_payments:[] };
const MODS = {
  Presidencia: [['contabilidad',true],['finanzas',true],['accounting',true],['billing',true]],
  Lectura:     [['contabilidad',false],['finanzas',false],['accounting',false]]
};
const POS = rol => ({ date:'2026-12-30', canCount: rol === 'Presidencia',
  cash:{ expected:3500, countDate:'2026-12-30', countAmount:3500, cashIn:0, cashOut:0, deposits:0, withdrawals:0 },
  bank:{ expected:50800, countDate:'2026-12-30', countAmount:50000, countNote:'Cierre de año 2026', bankIn:1500, bankOut:700, fromCash:0 } });
const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ nombre:n, ok, detalle:d });
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });

async function abre(rol, ruta, pos = r => POS(r), dia = '2026-12-31T12:00:00') {
  const p = await nav.newPage({ viewport:{ width:390, height:844 } });
  await p.clock.setFixedTime(new Date(dia));
  p.on('pageerror', e => errores.push(`[${rol} ${ruta}] pageerror: ${e.message}`));
  await p.addInitScript(({ rol, mods, ESTADO, POS }) => {
    window.__llamadas = []; window.__pos = POS;
    const m = mods.map(([c,w]) => ({ module_code:c, enabled:true, can_read:true, can_write:w }));
    const R = {
      v2_my_context:[{ user_id:'u1', display_name:'Mich', organization_id:'o1', organization_name:'Tannery City FC', role:rol, is_owner:rol==='Presidencia' }],
      v2_my_modules:m, v2_my_navigation:m,
      v2_players:[{ id:'p1', first_name:'Adan', last_name:'Ibarra', status:'active', category:'Sub-12' }],
      v2_player_profile:{ player:{ id:'p1', firstName:'Adan', lastName:'Ibarra', status:'active', category:'Sub-12' }, guardians:[] },
      v2_player_account_statement:ESTADO,
      v2_billing_players:[{ player_id:'p1', player_name:'Adán Ibarra', last_payment_date:'2026-10-05' },{ player_id:'p2', player_name:'Ana Sofía', last_payment_date:null }],
      v2_open_receivables:[], v2_search_index:[], v2_club_config:null, v2_collection_snapshot:null,
      v2_money_position:window.__pos,
      v2_inscripciones: window.__insc ?? { anio:2027, tanners:[
        { id:'p1', nombre:'Adán Ibarra', categoria:'Sub-12', cargo:800, pagado:800, debe:0, estado:'pagado', via:'cargo' },
        { id:'p2', nombre:'Ana Sofía', categoria:'Sub-12', cargo:800, pagado:0, debe:800, estado:'falta', via:'cargo' },
        { id:'p3', nombre:'Beto Ruiz', categoria:'Sub-10', cargo:800, pagado:500, debe:300, estado:'parcial', via:'cargo' },
        { id:'p4', nombre:'Caro Paz', categoria:'Sub-10', cargo:1000, pagado:1000, debe:0, estado:'pagado', via:'al_entrar' } ] }
    };
    window.__fakeSupabase = {
      auth:{ getSession:async()=>({data:{session:{user:{id:'u1'}}}}), getUser:async()=>({data:{user:{id:'u1',app_metadata:{}}}}), onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}) },
      rpc:async(n,params)=>{ window.__llamadas.push({ n, params });
        if (n==='v2_bank_count') { window.__pos = { ...window.__pos, bank:{ expected:params.amount, countDate:'2026-12-30', countAmount:params.amount, bankIn:0, bankOut:0, fromCash:0 } }; R.v2_money_position = window.__pos; return { data:{ expected:params.amount }, error:null }; }
        return { data:R[n] ?? null, error:null }; },
      storage:{ from:()=>({ createSignedUrl:async()=>({data:null}), createSignedUrls:async()=>({data:[]}) }) },
      channel:()=>({ on(){return this;}, subscribe(){return this;} }), removeChannel(){}
    };
  }, { rol, mods:MODS[rol], ESTADO, POS:pos(rol) });
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status:200, contentType:'text/javascript',
    body:'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.goto(`http://127.0.0.1:4783${ruta}`, { waitUntil:'domcontentloaded' });
  return p;
}

const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(x => x.n === n).map(x => x.params), n);
const txt = (p, s) => p.$eval(s, e => e.textContent.replace(/\s+/g, ' ').trim());
{
  const p = await abre('Presidencia', '/v2/dinero/index.html');
  await p.waitForSelector('#dnHoy:not([hidden])', { timeout:8000 });
  revisa('[hoy] dice cuánto hay en total, efectivo y banco', (await txt(p, '#dnHoyTotal')) === '$54,300' && (await txt(p, '#dnHoyEf')) === '$3,500' && (await txt(p, '#dnHoyBa')) === '$50,800');
  revisa('[hoy] va arriba de todo, antes del marcador del mes', await p.evaluate(() => document.querySelector('#dnHoy').compareDocumentPosition(document.querySelector('.dn-marcador')) & Node.DOCUMENT_POSITION_FOLLOWING));
  await p.click('[data-bolsa="banco"]');
  const ex = await txt(p, '#dnHoyExplica');
  revisa('[hoy] tocar el banco explica desde qué conteo y qué se movió', /Contaste \$50,000\.00 el 30 dic; desde entonces entró \$1,500\.00, salió \$700\.00\. Hoy debe haber \$50,800\.00/.test(ex), ex);
  await p.click('[data-bolsa="banco"]');
  revisa('[hoy] tocarlo otra vez lo cierra', await p.isHidden('#dnHoyExplica'));
  const alto = await p.$$eval('.dn-bolsa, #dnContarBanco', e => e.map(x => Math.round(x.getBoundingClientRect().height)));
  revisa('[hoy] botones que se tocan fácil (44 px o más)', alto.every(h => h >= 44), JSON.stringify(alto));
  if (process.env.FOTOS) await p.screenshot({ path:`${process.env.FOTOS}/dinero-hoy.png` });
  revisa('[cuadrar] el botón es discreto y dice cuándo se cuadró', /Cuadrar con el banco ?Cuadrado el 30 dic/.test(await txt(p, '#dnContarBanco')) && await p.$eval('#dnContarBanco', b => b.dataset.pendiente) === 'false', await txt(p, '#dnContarBanco'));
  await p.click('#dnContarBanco');
  revisa('[contar] abre el campo y esconde el botón', await p.isVisible('#dnContarMonto') && await p.isHidden('#dnContarBanco'));
  revisa('[cuadrar] el campo ya trae lo que espera el sistema', await p.inputValue('#dnContarMonto') === '50,800' && /El sistema espera \$50,800\.00/.test(await txt(p, '#dnContarSistema')), await p.inputValue('#dnContarMonto'));
  revisa('[cuadrar] si es igual, el botón dice «Sí cuadra»', (await txt(p, '#dnContarSi')) === 'Sí cuadra');
  await p.fill('#dnContarMonto', '50,500');
  revisa('[cuadrar] si cambia el número, el botón dice que va a revisar', (await txt(p, '#dnContarSi')) === 'Revisar con el sistema');
  await p.click('#dnContarSi');
  revisa('[cuadrar] $300 menos: lo dice claro y ofrece la comisión', /El banco tiene \$300\.00 menos que el sistema/.test(await txt(p, '#dnContarDifFrase')) && (await txt(p, '#dnDifComision')) === 'Registrar comisión de $300.00' && !(await llamadas(p, 'v2_bank_count')).length, await txt(p, '#dnContarDifFrase'));
  await p.fill('#dnContarMonto', '50,800');
  revisa('[cuadrar] si corriges el número, se quita el aviso', await p.isHidden('#dnContarDif') && (await txt(p, '#dnContarSi')) === 'Sí cuadra');
  for (const [v, re] of [['', /Escribe el monto/], ['0', /mayor a cero/], ['-5', /negativo/], ['100000000.01', /no puede pasar/], ['12.345', /dos decimales/]]) {
    await p.fill('#dnContarMonto', v); await p.click('#dnContarSi');
    revisa(`[contar] "${v}" no se guarda y dice por qué`, re.test(await txt(p, '#dnContarError')) && !(await llamadas(p, 'v2_bank_count')).length, await txt(p, '#dnContarError'));
  }
  await p.fill('#dnContarMonto', '$90,000.50'); await p.click('#dnContarSi');
  revisa('[cuadrar] dinero de más: dice que falta registrar un cobro, sin comisión', /\$39,200\.50 más que el sistema: falta registrar un cobro/.test(await txt(p, '#dnContarDifFrase')) && await p.isHidden('#dnDifComision'), await txt(p, '#dnContarDifFrase'));
  await p.click('#dnDifAsi');
  await p.waitForSelector('#dnContar[hidden]', { state:'attached' });
  const c = await llamadas(p, 'v2_bank_count');
  revisa('[contar] guarda una sola vez, con el monto bien leído', c.length === 1 && c[0].amount === 90000.5 && c[0].organization_id === 'o1' && !(await llamadas(p, 'v2_post_expense')).length, JSON.stringify(c));
  revisa('[contar] el número se actualiza solo', (await txt(p, '#dnHoyBa')) === '$90,000.50' && (await txt(p, '#dnHoyTotal')) === '$93,500.50', await txt(p, '#dnHoyBa'));
  if (process.env.FOTOS) { await p.click('#dnContarBanco'); await p.fill('#dnContarMonto', '50000'); await p.screenshot({ path:`${process.env.FOTOS}/dinero-contar.png` }); }
  revisa('[hoy] nada se sale de la pantalla', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.close();
}
{
  // Sí cuadra: un toque, sin comisión.
  const p = await abre('Presidencia', '/v2/dinero/index.html');
  await p.waitForSelector('#dnHoy:not([hidden])', { timeout:8000 });
  await p.click('#dnContarBanco'); await p.click('#dnContarSi');
  await p.waitForSelector('#dnContar[hidden]', { state:'attached' });
  const c = await llamadas(p, 'v2_bank_count');
  revisa('[sí cuadra] un toque guarda el conteo con lo que esperaba el sistema', c.length === 1 && c[0].amount === 50800 && !(await llamadas(p, 'v2_post_expense')).length, JSON.stringify(c));
  await p.close();
}
{
  // Comisión: se registra el gasto en Administración y el banco queda en lo real.
  const p = await abre('Presidencia', '/v2/dinero/index.html');
  await p.waitForSelector('#dnHoy:not([hidden])', { timeout:8000 });
  await p.click('#dnContarBanco'); await p.fill('#dnContarMonto', '50,500'); await p.click('#dnContarSi');
  if (process.env.FOTOS) await p.screenshot({ path:`${process.env.FOTOS}/dinero-cuadre-comision.png` });
  await p.click('#dnDifComision');
  await p.waitForSelector('#dnContar[hidden]', { state:'attached' });
  const g = await llamadas(p, 'v2_post_expense'), c = await llamadas(p, 'v2_bank_count');
  revisa('[comisión] registra $300 en Administración, a Comisiones bancarias, por banco', g.length === 1 && g[0].amount === 300 && g[0].category === 'Administración' && g[0].supplier_name === 'Comisiones bancarias' && g[0].method === 'transfer' && g[0].expense_date === '2026-12-31', JSON.stringify(g));
  revisa('[comisión] y el banco queda en lo que dice el banco', c.length === 1 && c[0].amount === 50500 && (await txt(p, '#dnHoyBa')) === '$50,500', JSON.stringify(c));
  await p.close();
}
for (const [dia, cuenta, esperado] of [['2027-01-01T09:00:00', '2026-12-31', 'Toca cuadrar diciembre 2026'], ['2027-01-01T09:00:00', '2027-01-01', 'Cuadrado el 1 ene'], ['2026-12-01T09:00:00', '2026-11-30', 'Toca cuadrar noviembre']]) {
  const p = await abre('Presidencia', '/v2/dinero/index.html', r => ({ ...POS(r), bank:{ ...POS(r).bank, countDate:cuenta } }), dia);
  await p.waitForSelector('#dnHoy:not([hidden])', { timeout:8000 });
  const t = await txt(p, '#dnContarBanco'), pen = await p.$eval('#dnContarBanco', b => b.dataset.pendiente);
  revisa(`[cada mes] ${dia.slice(0, 10)} con conteo del ${cuenta}: «${esperado}»`, t.endsWith(esperado) && pen === String(esperado.startsWith('Toca')), t + ' · ' + pen);
  if (process.env.FOTOS && esperado.startsWith('Toca cuadrar dic')) await p.screenshot({ path:`${process.env.FOTOS}/dinero-cuadre-mes.png` });
  await p.close();
}
{
  const p = await abre('Lectura', '/v2/dinero/index.html');
  await p.waitForSelector('#dnHoy:not([hidden])', { timeout:8000 });
  revisa('[sólo lectura] ve los números pero no puede contar', (await txt(p, '#dnHoyBa')) === '$50,800' && await p.isHidden('#dnContarBanco'));
  await p.close();
}
{
  const p = await abre('Presidencia', '/v2/dinero/index.html', r => ({ ...POS(r), cash:{ expected:-120.5, cashIn:1000, cashOut:1120.5 } }));
  await p.waitForSelector('#dnHoy:not([hidden])', { timeout:8000 });
  await p.click('[data-bolsa="efectivo"]');
  revisa('[hoy] efectivo negativo sale en rojo y dice que no puede ser', await p.$eval('[data-bolsa="efectivo"]', b => b.dataset.alerta) === 'true' && /no puede ser/.test(await txt(p, '#dnHoyExplica')));
  await p.close();
}

/* Pestañas (31/12/2026): "es una pantalla infinita... que lo separaras". */
{
  const p = await abre('Presidencia', '/v2/dinero/index.html');
  await p.waitForSelector('#dnHoy:not([hidden])', { timeout:8000 });
  const nombres = await p.$$eval('#dnTabs [data-tab] span', s => s.map(x => x.textContent));
  revisa('[pestañas] arriba: Hoy, Nos deben, Inscritos y Análisis', JSON.stringify(nombres) === '["Hoy","Nos deben","Inscritos","Análisis"]', JSON.stringify(nombres));
  revisa('[pestañas] abre en Hoy: se ve el efectivo y no la lista de quién debe', await p.isVisible('#dnHoy') && await p.isHidden('#cobrar') && await p.isHidden('#dnInsc'));
  const altos = await p.$$eval('#dnTabs [data-tab]', b => b.map(x => Math.round(x.getBoundingClientRect().height)));
  revisa('[pestañas] se tocan fácil con el dedo (44 px o más) y caben en el celular', altos.every(h => h >= 44) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), JSON.stringify(altos));
  if (process.env.FOTOS) await p.waitForTimeout(900), await p.screenshot({ path: `${process.env.FOTOS}/dinero-hoy.png` });
  const anchos = await p.$$eval('#dnTabs [data-tab]', (b) => b.map((x) => Math.round(x.getBoundingClientRect().width)));
  revisa('[pestañas] cuatro casillas iguales', Math.max(...anchos) - Math.min(...anchos) <= 1, JSON.stringify(anchos));
  revisa('[pestañas] ningún nombre se corta ni toca la orilla', await p.$$eval('#dnTabs [data-tab] span', (s) => s.every((x) => x.scrollWidth <= x.clientWidth)));
  revisa('[pestañas] no flotan: se quedan arriba de la página al bajar', await p.$eval('#dnTabs', (n) => getComputedStyle(n).position) === 'static');
  await p.click('#dnTabs [data-tab="deben"]');
  await p.waitForTimeout(300);
  if (process.env.FOTOS) await p.waitForTimeout(900), await p.screenshot({ path: `${process.env.FOTOS}/dinero-deben.png` });
  revisa('[pestañas] Nos deben enseña sólo quién debe y deja la liga ?ver=deben', await p.isVisible('#cobrar') && await p.isHidden('#dnHoy') && new URL(p.url()).searchParams.get('ver') === 'deben');
  revisa('[pestañas] la pestaña dice cuánto nos deben', /\$/.test(await txt(p, '#dnTabDeben')), await txt(p, '#dnTabDeben'));
  await p.click('#dnTabs [data-tab="analisis"]');
  if (process.env.FOTOS) await p.waitForTimeout(900), await p.screenshot({ path: `${process.env.FOTOS}/dinero-analisis.png` });
  revisa('[pestañas] Análisis trae Resumen, Ingresos, Gastos y Deuda', JSON.stringify(await p.$$eval('#dnSubtabs [data-sub]', b => b.map(x => x.textContent.trim()))) === '["Resumen","Ingresos","Gastos","Deuda"]' && await p.isHidden('#cobrar'));
  await p.click('#dnTabs [data-tab="hoy"]');
  revisa('[pestañas] Hoy regresa y quita ?ver', await p.isVisible('#dnHoy') && !new URL(p.url()).searchParams.get('ver'));
  await p.close();
}
{
  const p = await abre('Presidencia', '/v2/dinero/index.html#cobrar');
  await p.waitForSelector('#cobrar', { state:'visible', timeout:8000 });
  revisa('[pestañas] la liga vieja #cobrar abre Nos deben', await p.getAttribute('#dnTabs [data-tab="deben"]', 'aria-selected') === 'true');
  await p.close();
}
{
  const p = await abre('Presidencia', '/v2/dinero/index.html?ver=insc');
  await p.waitForSelector('#dnInsc:not([hidden])', { timeout:8000 });
  revisa('[pestañas] ?ver=insc abre directo Inscripciones con su %', await p.isVisible('#dnInsc') && await p.isHidden('#dnHoy') && /50% pagó/.test(await txt(p, '#dnTabInsc')), await txt(p, '#dnTabInsc'));
  revisa('[inscripciones] va después de quién nos debe y dice cuántos pagaron', await p.evaluate(() => document.querySelector('#cobrar').compareDocumentPosition(document.querySelector('#dnInsc')) & Node.DOCUMENT_POSITION_FOLLOWING)
    && (await txt(p, '#dnInscAnio')) === '2027' && (await txt(p, '#dnInscPagados')) === '2' && (await txt(p, '#dnInscDe')) === 'de 4 ya pagaron' && (await txt(p, '#dnInscPct')) === '50%');
  revisa('[inscripciones] cada categoría pinta su avance (50% = media barra)', await p.$eval('#dnInscCats i', i => { const w = parseFloat(getComputedStyle(i, '::before').width), t = i.getBoundingClientRect().width; return t > 0 && Math.abs(w / t - 0.5) < 0.05; }));
  if (process.env.FOTO_INSC) { await p.evaluate(() => scrollTo(0, document.querySelector('#dnInsc').getBoundingClientRect().top + scrollY - 70)); await p.waitForTimeout(900); await p.screenshot({ path: process.env.FOTO_INSC }); }
  revisa('[inscripciones] cuánto entró y cuánto falta', /Entró \$2,300 · falta \$1,100 · 1 ya abonó/.test(await txt(p, '#dnInscF')), await txt(p, '#dnInscF'));
  revisa('[inscripciones] lista de quién falta, de la deuda más grande a la más chica, con Cobrar', JSON.stringify(await p.$$eval('#dnInscLista .dn-insc-fila b', b => b.map(x => x.textContent))) === '["Ana Sofía","Beto Ruiz"]'
    && (await p.getAttribute('#dnInscLista .dn-insc-fila a', 'href')).includes('action=cobrar&player=p2&amount=800'));
  await p.click('#dnInscCats [data-cat="Sub-10"]');
  revisa('[inscripciones] tocar una categoría filtra la lista', JSON.stringify(await p.$$eval('#dnInscLista .dn-insc-fila b', b => b.map(x => x.textContent))) === '["Beto Ruiz"]');
  await p.click('#dnInscChips [data-ver="pagaron"]');
  revisa('[inscripciones] «Ya pagaron» muestra quién pagó al entrar', /Pagó al entrar/.test(await txt(p, '#dnInscLista')) && /Caro Paz/.test(await txt(p, '#dnInscLista')));
  await p.click('#dnInscBarra [data-ver="faltan"]');
  revisa('[inscripciones] la barra también filtra', /Beto Ruiz/.test(await txt(p, '#dnInscLista')) && !/Caro Paz/.test(await txt(p, '#dnInscLista')));
  await p.close();
}

await nav.close(); srv.close();
let mal = 0;
for (const r of revisiones) if (!r.ok) { mal++; console.error(` - ${r.nombre}${r.detalle ? ' :: ' + r.detalle : ''}`); }
if (errores.length) { console.error('ERRORES DEL NAVEGADOR:'); errores.forEach(e => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Dinero hoy hay humo FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Dinero hoy hay humo OK · ${revisiones.length} revisiones: efectivo, banco y contar el banco`);
