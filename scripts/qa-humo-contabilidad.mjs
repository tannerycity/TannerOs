/* CONTABILIDAD ESTILO APP (31/12/2026) en Chromium, a 390 px.
 *
 * Presidencia: "parece un pinche sistema... imagínate que la ve cualquier
 * persona... todo sencillo, Apple, nada de ajustar, nada de sincronizar... un
 * botón, un pago, una card, y ya". Con un Supabase falso revisa: el mes con
 * flechas y sus rubros, la lista en tarjetas, la hoja de un gasto (Corregir y
 * Cancelar), lo pendiente en tarjetas, perdonar/descontar en 4 pasos (y que
 * se aplique de un toque), patrocinios en 3 pasos, las ligas de Dinero, que
 * no salgan palabras de sistema y que nada se salga del celular.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const GASTOS = [
  { id: 'g1', status: 'posted', amount: 3000, category: 'Renta cancha', concept: 'Renta de diciembre', supplier_name: 'Parque', method: 'Transferencia', expense_date: '2026-12-02' },
  { id: 'g2', status: 'posted', amount: 1200, category: 'Utilería', concept: 'Balones', supplier_name: 'Deportes Uno', method: 'Efectivo', expense_date: '2026-12-20', reference: 'F-12' },
  { id: 'g3', status: 'posted', amount: 450, category: 'Proveedor', concept: 'Garrafones', supplier_name: '', method: 'Efectivo', expense_date: '2026-12-21' },
  { id: 'g4', status: 'void', amount: 900, category: 'Utilería', concept: 'Conos repetidos', method: 'Efectivo', expense_date: '2026-12-22', void_reason: 'Se capturó dos veces' },
];
const MODS = { Presidencia: [['contabilidad', true], ['dinero', true], ['finanzas', true], ['taquilla', true]], Contabilidad: [['contabilidad', true], ['dinero', true], ['finanzas', true]], Lectura: [['contabilidad', false], ['dinero', false]] };

const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const revisiones = [], errores = [];
const revisa = (nombre, ok, detalle = '') => revisiones.push({ nombre, ok: !!ok, detalle });
async function abre(rol, ruta = '/v2/contabilidad/index.html', extra = {}) {
  const p = await nav.newPage({ viewport: { width: 390, height: 844 } });
  await p.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
  p.on('pageerror', (e) => errores.push(`[${rol} ${ruta}] ${e.message}`));
  await p.addInitScript(({ rol, mods, GASTOS, extra }) => {
    window.__llamadas = [];
    const m = mods.map(([c, w]) => ({ module_code: c, enabled: true, can_read: true, can_write: w }));
    const R = {
      v2_my_context: [{ user_id: 'u1', display_name: 'Mich', organization_id: 'o1', organization_name: 'Club Demo', role: rol, is_owner: rol === 'Presidencia' }],
      v2_my_modules: m, v2_my_navigation: m,
      v2_unresolved_credit: extra.sinPendientes ? [] : [{ payment_id: 'pay1', player_id: 'p1', player_name: 'Adán Ibarra', held_credit: 300, situation: 'aplicable', payment_date: '2026-12-01' }],
      v2_adjustment_authorizations: extra.sinPendientes ? [] : [{ id: 'a1', status: 'approved', amount: 650, player_name: 'Beto Ruiz', charge_concept: 'Mensualidad', reason: 'Beca' }, { id: 'a2', status: 'posted', amount: 100 }],
      v2_open_receivables: [
        { charge_id: 'c1', player_id: 'p1', player_name: 'Adán Ibarra', player_status: 'active', concept: 'Mensualidad', billing_period: '2026-11-01', balance_due: 800 },
        { charge_id: 'c2', player_id: 'p1', player_name: 'Adán Ibarra', player_status: 'active', concept: 'Mensualidad', billing_period: '2026-12-01', balance_due: 800 },
        { charge_id: 'c3', player_id: 'p2', player_name: 'Beto Ruiz', player_status: 'inactive', concept: 'Uniforme', balance_due: 900 }],
      v2_billing_players: [
        { player_id: 'p1', player_name: 'Adán Ibarra', base_monthly_fee: 800 },
        { player_id: 'p3', player_name: 'Zoe Luna', base_monthly_fee: 800, sponsor_benefit_id: 'b1', sponsor_source: 'Curtibrother', sponsor_mode: 'fixed_amount', sponsor_value: 500 }],
      v2_expense_payees: { payees: [], staffSinAlta: [] },
      v2_authorize_charge_adjustment: 'auth-nuevo', v2_post_authorized_adjustment: 'adj1', v2_apply_player_credit: 300,
    };
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1', app_metadata: {} } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (n, params) => { window.__llamadas.push({ n, params: JSON.parse(JSON.stringify(params || {})) });
        if (n === 'v2_expenses') return { data: String(params.period).startsWith('2026-12') ? GASTOS : [], error: null };
        return { data: R[n] ?? null, error: null }; },
      from: () => ({ select() { return this; }, eq() { return this; }, order() { return this; }, limit() { return this; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }),
      storage: { from: () => ({ createSignedUrl: async () => ({ data: null }), createSignedUrls: async () => ({ data: [] }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
    };
  }, { rol, mods: MODS[rol], GASTOS, extra });
  await p.route('**/v2/supabase-client.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  await p.route('**/v2/branding-auto.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await p.goto(BASE + ruta, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#ctPage[aria-busy="false"]', { timeout: 10000 });
  return p;
}
const txt = (p, s) => p.textContent(s).then((t) => (t || '').replace(/\s+/g, ' ').trim());
const llamadas = (p, n) => p.evaluate((n) => window.__llamadas.filter((x) => x.n === n).map((x) => x.params), n);
const cabe = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const foto = async (p, n) => { if (process.env.FOTOS) { await p.waitForTimeout(450); await p.screenshot({ path: `${process.env.FOTOS}/${n}.png` }); } };
const SISTEMA = /sincroniz|configurar|autorizaci[oó]n|ajuste de deuda|egreso general|publicado|anular|exenci[oó]n|saldo a favor/i;

/* 1. La pantalla */
{
  const p = await abre('Presidencia');
  revisa('el mes dice cuál es y cuánto gastamos (sin cancelados)', (await txt(p, '#ctMesT')) === 'Diciembre 2026' && (await txt(p, '#ctTotal')) === '$4,650' && /en 3 pagos · 1 cancelado/.test(await txt(p, '#ctTotalF')), (await txt(p, '#ctTotal')) + ' ' + (await txt(p, '#ctTotalF')));
  revisa('no hay mes siguiente al de hoy', await p.isDisabled('#ctMesDespues'));
  const rub = await p.$$eval('#ctRubros .ct-rubro b', (b) => b.map((x) => x.textContent));
  revisa('los rubros de mayor a menor; lo que no es rubro va a Otros', JSON.stringify(rub) === '["Renta cancha","Utilería","Otros"]', JSON.stringify(rub));
  revisa('un solo botón para registrar un gasto: Taquilla › Pagar', await p.getAttribute('#ctRegistrar', 'href') === '/taquilla/?action=pagar' && (await p.$eval('#ctRegistrar', (a) => a.getBoundingClientRect().height)) >= 56);
  revisa('lo pendiente sale en tarjetas con su monto', /\$300.*Un pago sin acomodar/.test(await txt(p, '#ctPend')) && /\$650.*Un descuento espera/.test(await txt(p, '#ctPend')), await txt(p, '#ctPend'));
  const lista = await p.$$eval('#ctLista .ct-gasto b', (b) => b.map((x) => x.textContent));
  revisa('gastos en tarjetas, lo nuevo arriba y el cancelado al final', JSON.stringify(lista) === '["Garrafones","Balones","Renta de diciembre","Conos repetidos"]', JSON.stringify(lista));
  revisa('el cancelado se marca como cancelado', /Cancelado/.test(await txt(p, '#ctLista [data-cancelado="true"]')));
  revisa('Patrocinios dice cuántos hay', /1 Tanner tiene patrocinio/.test(await txt(p, '#ctPatroF')));
  revisa('sin palabras de sistema en la pantalla', !SISTEMA.test(await txt(p, '#ctPage')), (await txt(p, '#ctPage')).match(SISTEMA)?.[0]);
  revisa('nada se sale del celular', await cabe(p));
  const chicos = await p.$$eval('#ctPage button:not([hidden]), #ctPage a', (b) => b.filter((x) => x.getClientRects().length).map((x) => Math.round(x.getBoundingClientRect().height)).filter((h) => h < 44));
  revisa('todo lo que se toca mide 44 px o más', !chicos.length, JSON.stringify(chicos));
  await foto(p, 'contabilidad-inicio');

  // Tocar un rubro filtra; otra vez lo quita.
  await p.click('#ctRubros [data-rubro="Utilería"]');
  revisa('tocar Utilería deja sólo Utilería', JSON.stringify(await p.$$eval('#ctLista .ct-gasto b', (b) => b.map((x) => x.textContent))) === '["Balones","Conos repetidos"]' && /Utilería en diciembre/.test(await txt(p, '#ctListaT')));
  await p.click('#ctQuitaFiltro');
  revisa('Ver todos regresa la lista completa', (await p.$$('#ctLista .ct-gasto')).length === 4);

  // La hoja de un gasto.
  await p.click('#ctLista .ct-gasto:has-text("Balones")');
  await p.waitForSelector('#ctHoja[open]');
  const h = await txt(p, '#ctHoja');
  revisa('la hoja del gasto: cuánto, a quién, cuándo, cómo y folio', /\$1,200/.test(h) && /Deportes Uno/.test(h) && /20 dic/.test(h) && /Efectivo/.test(h) && /F-12/.test(h), h);
  revisa('dos botones claros: Corregir y Cancelar este gasto', await p.isVisible('#ctHoja [data-corregir]') && await p.isVisible('#ctHoja [data-cancelar]'));
  await p.click('#ctHoja [data-corregir]');
  revisa('corregir: rubro y forma de pago en botones, no listas', (await p.$$('#ctHoja [data-grupo="rubro"] button')).length >= 10 && (await p.$$('#ctHoja [data-grupo="metodo"] button')).length === 3 && !(await p.$('#ctHoja select')));
  await p.fill('#eeAmount-g2', '0');
  await p.click('#ctHoja [type="submit"]');
  revisa('monto 0 no se guarda y dice por qué', /mayor a cero/.test(await txt(p, '#ctHoja [data-aviso]')) && !(await llamadas(p, 'v2_update_expense')).length);
  await p.fill('#eeAmount-g2', '1,250');
  await p.click('#ctHoja [data-grupo="metodo"] [data-v="Tarjeta"]');
  await p.click('#ctHoja [type="submit"]');
  await p.waitForFunction(() => !document.getElementById('ctHoja').open);
  const u = (await llamadas(p, 'v2_update_expense'))[0];
  revisa('guardar manda el monto bien leído y lo que eligió, sin perder a quién ni el folio', u && u.amount === 1250 && u.method === 'Tarjeta' && u.category === 'Utilería' && u.supplier_name === 'Deportes Uno' && u.reference === 'F-12', JSON.stringify(u));
  await p.close();
}

/* 2. Cancelar pide el porqué y no borra. */
{
  const p = await abre('Presidencia');
  await p.click('#ctLista .ct-gasto:has-text("Garrafones")');
  await p.click('#ctHoja [data-cancelar]');
  await p.waitForSelector('.tosdlg');
  await p.fill('.tosdlg textarea, .tosdlg input', 'Fue de otro club');
  await p.click('.tosdlg-btn:not(.tosdlg-cancel)');
  await p.waitForTimeout(300);
  const v = (await llamadas(p, 'v2_void_expense'))[0];
  revisa('cancelar manda el motivo (el gasto se queda en el historial)', v?.expense_id === 'g3' && v?.reason === 'Fue de otro club', JSON.stringify(v));
  await p.close();
}

/* 3. Pendientes de un toque. */
{
  const p = await abre('Contabilidad');
  revisa('Contabilidad no ve "Perdonar o descontar" (eso es de Presidencia)', await p.isHidden('#ctDescuentos'));
  await p.click('#ctPend [data-abre="pagos"]');
  await p.click('#ctHoja [data-usar]');
  await p.waitForTimeout(250);
  revisa('pago sin acomodar: un botón lo usa en lo que debe', (await llamadas(p, 'v2_apply_player_credit'))[0]?.player_id === 'p1' && /Listo/.test(await txt(p, '#ctHoja [data-aviso]')));
  await p.click('#ctHoja .dn-hoja-cerrar');
  await p.click('#ctPend [data-abre="descuentos"]');
  await p.click('#ctHoja [data-aplica]');
  await p.waitForTimeout(250);
  revisa('descuento que espera: un toque y ya no se cobra', (await llamadas(p, 'v2_post_authorized_adjustment'))[0]?.authorization_id === 'a1');
  await p.close();
}
{
  const p = await abre('Presidencia', '/v2/contabilidad/index.html', { sinPendientes: true });
  revisa('sin pendientes dice "Todo en orden"', /Todo en orden/.test(await txt(p, '#ctPend')));
  await p.close();
}

/* 4. Perdonar o descontar, 4 pasos. */
{
  const p = await abre('Presidencia');
  await p.click('#ctDescuentos');
  revisa('paso 1 de 4: a quién, con lo que debe, el que más debe primero', /Paso 1 de 4/.test(await txt(p, '#ctHoja')) && /Adán Ibarra.*Debe \$1,600.*Beto Ruiz.*ya no viene/.test(await txt(p, '#ctHoja')), await txt(p, '#ctHoja'));
  await foto(p, 'contabilidad-descontar-1');
  await p.fill('#ctHoja [data-busca]', 'adan');
  revisa('el buscador encuentra sin acentos', (await p.$$('#ctHoja .ct-elige')).length === 1);
  await p.click('#ctHoja .ct-elige');
  revisa('paso 2: sus cargos con su mes', /Paso 2 de 4/.test(await txt(p, '#ctHoja')) && /Mensualidad · nov 2026/.test(await txt(p, '#ctHoja')));
  await p.click('#ctHoja .ct-elige:has-text("dic 2026")');
  revisa('paso 3: Todo o Una parte, en grande', /Paso 3 de 4/.test(await txt(p, '#ctHoja')) && await p.isVisible('#ctHoja [data-todo]') && await p.isVisible('#ctHoja [data-parte]'));
  await p.click('#ctHoja [data-parte]');
  await p.fill('#ctHoja [data-monto]', '800.01');
  await p.click('#ctHoja [data-forma] [type="submit"]');
  revisa('un centavo más de lo que debe no pasa', /entre \$0.01 y \$800/.test(await txt(p, '#ctHoja [data-aviso]')));
  await p.fill('#ctHoja [data-monto]', '400');
  await p.click('#ctHoja [data-forma] [type="submit"]');
  revisa('paso 4: el porqué con botones y el resumen en palabras', /Paso 4 de 4/.test(await txt(p, '#ctHoja')) && /\$400\s*se le descuentan a Adán Ibarra de Mensualidad · dic 2026/.test(await txt(p, '#ctHoja')), await txt(p, '#ctHoja .ct-resumen'));
  await p.click('#ctHoja [type="submit"]');
  revisa('sin motivo no se manda', /motivo/.test(await txt(p, '#ctHoja [data-aviso]')) && !(await llamadas(p, 'v2_authorize_charge_adjustment')).length);
  await p.click('#ctHoja [data-grupo="motivo"] [data-v="Beca"]');
  revisa('al tocar un motivo se quita el aviso rojo', await p.isHidden('#ctHoja [data-aviso]'));
  await foto(p, 'contabilidad-descontar-4');
  await p.click('#ctHoja [type="submit"]');
  await p.waitForSelector('#ctHoja .ct-listo');
  const a = (await llamadas(p, 'v2_authorize_charge_adjustment'))[0], ap = (await llamadas(p, 'v2_post_authorized_adjustment'))[0];
  revisa('una parte = descuento, con el cargo, monto y motivo', a?.charge_id === 'c2' && a?.amount === 400 && a?.adjustment_type === 'discount' && a?.reason === 'Beca' && /^adjustment-auth:o1:/.test(a?.idempotency_key || ''), JSON.stringify(a));
  revisa('y queda aplicado de un toque (sin "autorizar" y luego "aplicar")', ap?.authorization_id === 'auth-nuevo' && /ya no se le cobran \$400/.test(await txt(p, '#ctHoja')));
  await foto(p, 'contabilidad-descontar-listo');
  await p.click('#ctHoja [data-otro]');
  await p.click('#ctHoja .ct-elige:has-text("Beto")');
  revisa('con un solo cargo se salta el paso 2', /Paso 3 de 4/.test(await txt(p, '#ctHoja')));
  await p.click('#ctHoja [data-todo]');
  await p.click('#ctHoja [data-grupo="motivo"] [data-v="Ya no viene"]');
  revisa('todo = perdonar', /Perdonar \$900/.test(await txt(p, '#ctHoja [type="submit"]')));
  await p.click('#ctHoja [type="submit"]');
  await p.waitForSelector('#ctHoja .ct-listo');
  revisa('todo el saldo se manda como exención', (await llamadas(p, 'v2_authorize_charge_adjustment'))[1]?.adjustment_type === 'waiver');
  revisa('la hoja cabe en el celular', await cabe(p));
  await p.close();
}

/* 5. Patrocinios, 3 pasos. */
{
  const p = await abre('Presidencia');
  await p.click('#ctPatro');
  revisa('lista de patrocinados en palabras', /Zoe Luna.*Curtibrother paga \$500 · la familia \$300/.test(await txt(p, '#ctHoja')));
  await p.click('#ctHoja [data-nuevo]');
  await p.click('#ctHoja .ct-elige:has-text("Adán")');
  revisa('paso 2: cuánto paga, con Todo y La mitad', /Paso 2 de 3/.test(await txt(p, '#ctHoja')) && /La mitad · \$400/.test(await txt(p, '#ctHoja')));
  await p.click('#ctHoja [data-grupo="monto"] [data-v="400"]');
  revisa('el reparto se ve al momento', /Patrocinador \$400.*Familia \$400/.test(await txt(p, '#ctHoja [data-reparto]')));
  await p.fill('#ctHoja [data-monto]', '801');
  await p.click('#ctHoja [type="submit"]');
  revisa('más que la mensualidad no pasa', /entre \$0.01 y \$800/.test(await txt(p, '#ctHoja [data-aviso]')));
  await p.fill('#ctHoja [data-monto]', '500');
  await p.click('#ctHoja [type="submit"]');
  await p.click('#ctHoja [data-grupo="quien"] [data-v="Curtibrother"]');
  await foto(p, 'contabilidad-patrocinio');
  await p.click('#ctHoja [type="submit"]');
  await p.waitForTimeout(300);
  const s = (await llamadas(p, 'v2_configure_sponsor_funding'))[0];
  revisa('guarda monto fijo, mensualidad y patrocinador', s?.player_id === 'p1' && s?.sponsor_value === 500 && s?.funding_mode === 'fixed_amount' && s?.monthly_total === 800 && s?.funding_source_name === 'Curtibrother', JSON.stringify(s));
  await p.close();
}

/* 6. Ligas de Dinero y meses. */
{
  const p = await abre('Presidencia', '/v2/contabilidad/index.html#ajustes');
  await p.waitForSelector('#ctHoja[open]');
  revisa('#ajustes (una baja con deuda en Dinero) abre perdonar o descontar', /Paso 1 de 4/.test(await txt(p, '#ctHoja')));
  await p.close();
}
{
  const p = await abre('Presidencia', '/v2/contabilidad/index.html#saldoAFavor');
  await p.waitForSelector('#ctHoja[open]');
  revisa('#saldoAFavor abre los pagos sin acomodar', /Pagos sin acomodar/.test(await txt(p, '#ctHoja')));
  await p.click('#ctHoja .dn-hoja-cerrar');
  await p.click('#ctMesAntes');
  await p.waitForFunction(() => document.getElementById('ctMesT').textContent === 'Noviembre 2026');
  await p.waitForTimeout(200);
  revisa('‹ va a noviembre y pide ese mes', (await llamadas(p, 'v2_expenses')).some((x) => x.period === '2026-11-01') && (await txt(p, '#ctTotal')) === '$0' && /No hubo gastos/.test(await txt(p, '#ctLista')));
  revisa('y ya se puede regresar a diciembre', !(await p.isDisabled('#ctMesDespues')));
  await p.close();
}
{
  const p = await abre('Lectura');
  await p.click('#ctLista .ct-gasto');
  revisa('sólo lectura: la hoja no trae botones de cambio', !(await p.$('#ctHoja [data-cancelar]')) && !(await p.$('#ctHoja [data-corregir]')));
  await p.close();
}

await nav.close(); srv.close();
let mal = 0;
for (const r of revisiones) if (!r.ok) { mal++; console.error(` - ${r.nombre}${r.detalle ? ' :: ' + r.detalle : ''}`); }
if (errores.length) { console.error('ERRORES DEL NAVEGADOR:'); errores.forEach((e) => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Contabilidad humo FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Contabilidad humo OK · ${revisiones.length} revisiones: el mes, tarjetas, corregir y cancelar, pendientes, descontar en 4 pasos, patrocinios, ligas y celular`);
