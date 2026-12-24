/* CUENTA DEL TANNER: PESTAÑAS, DISEÑO Y "HACER CORTE" (22/12/2026).
 *
 * Presidencia: "le pico en Resumen y me saca". Arriba del jugador salían las
 * pestañas de Inicio. Y pidió hacer cortes con los papás: "sí debes esto",
 * perdonar o corregir lo que no se registró bien.
 *
 * Diseño de casos (ISTQB):
 *   · transición de estados: pestañas, liga con #, recargar y teclado;
 *   · tabla de decisión: debe / mal registrado / perdonar, con y sin permiso;
 *   · valores límite: motivo de 4 y 5 letras, centavos, abono parcial;
 *   · predicción de errores: red caída a la mitad, respuesta perdida, doble clic;
 *   · no funcionales: tamaño de dedo, contraste AA y sin scroll horizontal.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(4796, r));

const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ n, ok: !!ok, d: typeof d === 'string' ? d : JSON.stringify(d) });
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });

const TODO = ['cobranza','contabilidad','taquilla','jugadores','finanzas','dinero','direccion','club'];
const cargo = (id, subtype, concept, period, saldo, allocated = 0) => ({ id, date:period, kind:'charge', subtype, concept, amount:saldo + allocated, charge_balance:saldo, allocated, period, running_balance:saldo });
const LEDGER = [cargo('c-nov','monthly_fee','Mensualidad','2026-11-01',500.10,299.90), cargo('c-tor','other','Torneo','2026-10-01',350.25), cargo('c-oct','monthly_fee','Mensualidad','2026-10-01',800), cargo('c-sep','monthly_fee','Mensualidad','2026-09-01',0,800)];

async function abre({ ancho = 390, canAdjust = true, mods = TODO, ruta = '/v2/tanner/?id=p1', ledger = LEDGER, foto = 0, cierre = 0 } = {}) {
  const p = await nav.newPage({ viewport:{ width:ancho, height:844 } });
  p.on('pageerror', e => errores.push(e.message));
  await p.addInitScript(({ canAdjust, mods, ledger, foto, cierre }) => {
    const saldo = Math.round(ledger.reduce((t, c) => t + (c.charge_balance || 0), 0) * 100) / 100;
    window.__llamadas = []; window.__falla = {}; window.__foto = foto;
    window.open = u => { window.__abierto = u; return null; };
    const R = {
      v2_my_context:[{ user_id:'u1', display_name:'Mich', organization_id:'o1', organization_name:'Tannery City FC', role:'Presidencia', is_owner:false }],
      v2_my_navigation:mods.map(c => ({ module_code:c, enabled:true, can_read:true, can_write:true })),
      v2_player_account_statement:{ canAdjust, player:{ id:'p1', first_name:'Iñaki', last_name:'Carpio', status:'active', category:'T12', jersey_number:5, base_monthly_fee:800, photo_path:foto ? 'a.jpg' : null, guardians:[{ name:'Laura', phone:'4771234567', primary:true }] },
        summary:{ closed_credit:cierre, closed_on:'2026-08-01', balance:saldo, credit_available:0, by_type:[] }, ledger, documents:[{ type:'curp', received:false }], orders:[], academies:[] },
      // ¿De qué es cada pago? (24/12/2026): el pago p-de cubre recargo, mensualidad y deja saldo a favor.
      v2_player_payment_details:[{ id:'p-de', date:'2026-12-01', amount:800, inAccount:true, concept:'Abono', covers:[
        { type:'late_fee', amount:100, period:'2026-10-01', concept:'Recargo · Mensualidad 2026-10' },
        { type:'monthly_fee', amount:500, period:'2026-12-01', concept:'Mensualidad 2026-12' }] }],
      v2_player_collection:{ canCollect:true, canAgree:canAdjust, canNote:true, today:'2026-12-22', charges:[], orders:[], notes:[] }
    };
    window.__fakeSupabase = {
      auth:{ getSession:async()=>({data:{session:{user:{id:'u1'}}}}), getUser:async()=>({data:{user:{id:'u1'}}}), onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}) },
      rpc:async(n, params) => {
        window.__llamadas.push({ n, params });
        if (n === 'v2_presidency_adjust_charge') { await new Promise(r => setTimeout(r, 40)); const f = window.__falla[params.charge_id]?.shift(); if (f) return { data:null, error:{ message:f } }; return { data:{ ok:true }, error:null }; }
        return { data:R[n] ?? null, error:null };
      },
      channel:()=>({ on(){return this;}, subscribe(){return this;} }), removeChannel(){}
    };
  }, { canAdjust, mods, ledger, foto, cierre });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status:200, contentType:'text/javascript',
    body:'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){await new Promise(r=>setTimeout(r,window.__foto||0));return window.__foto?"/icon-192.png":null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  // jsPDF: un doble que graba el texto.
  await p.route('**/vendor/jspdf.mjs*', r => r.fulfill({ status:200, contentType:'text/javascript', body:`
    export class jsPDF { constructor(){ this.t=[]; this.internal={ pageSize:{ getWidth:()=>612, getHeight:()=>792 } }; }
      setFont(){} setFontSize(){} setTextColor(){} setFillColor(){} rect(){} roundedRect(){} addPage(){}
      splitTextToSize(x){ return [String(x)]; } text(x){ this.t.push(Array.isArray(x)?x.join(' '):String(x)); }
      output(){ window.__pdf={ textos:this.t }; return new Blob(['%PDF'],{type:'application/pdf'}); }
      save(n){ window.__pdf={ nombre:n, textos:this.t }; } }` }));
  await p.goto(`http://127.0.0.1:4796${ruta}`, { waitUntil:'domcontentloaded' });
  if (ruta.includes('/tanner/')) await p.waitForSelector('.tan-balance', { timeout:8000 });
  return p;
}
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(l => l.n === n).map(l => l.params), n);
const texto = async (p, s) => ((await p.textContent(s)) || '').replace(/\s+/g, ' ');
const panel = p => p.$$eval('.tan-panel', e => e.filter(x => !x.hidden).map(x => x.id).join());
const op = (p, c, d) => p.click(`[data-cargo="${c}"][data-corte-op="${d}"]`);
const listo = p => p.waitForSelector('.corte-fin', { timeout:5000 }).then(() => true, () => false);

async function pestanas() {
  const p = await abre({ ancho:1280 });
  revisa('[pestañas] ya no salen las de Inicio (Resumen sacaba del jugador)', !(await p.$('#tosSeccion')));
  revisa('[pestañas] son las del Tanner', (await p.$$eval('.tan-tabs button', b => b.map(x => x.firstChild.textContent).join('|'))) === 'Cuenta|Movimientos|Perfil|Deportivo');
  revisa('[menú] marca Jugadores, no Inicio', (await p.$$eval('#sidebarNav .active', a => a.map(x => x.dataset.module).join())) === 'jugadores');
  for (const k of ['movimientos','perfil','cuenta']) {
    await p.click(`[data-tan-tab="${k}"]`);
    const u = new URL(p.url());
    revisa(`[pestañas] "${k}" abre su panel y no sale del jugador`, await panel(p) === `tanPanel-${k}` && u.pathname === '/v2/tanner/' && u.searchParams.get('id') === 'p1' && u.hash === (k === 'cuenta' ? '' : `#${k}`), p.url());
  }
  revisa('[pestañas] el saldo y sus botones se quedan arriba en todas', await p.isVisible('.tan-balance [data-cobrar]'));
  await p.focus('#tanTab-cuenta'); await p.keyboard.press('ArrowRight');
  revisa('[teclado] flecha derecha pasa a Movimientos', await panel(p) === 'tanPanel-movimientos' && await p.evaluate(() => document.activeElement.id) === 'tanTab-movimientos');
  await p.keyboard.press('End');
  revisa('[teclado] Fin va a la última', await panel(p) === 'tanPanel-deportivo');
  await p.reload(); await p.waitForSelector('.tan-balance');
  revisa('[pestañas] al recargar regresa a la misma', await panel(p) === 'tanPanel-deportivo');
  await p.click('[data-tan-tab="movimientos"]');
  revisa('[movimientos] un cargo suelto dice su concepto', /Torneo · oct 2026/.test(await texto(p, '#tanMovs')) && !/Otro cargo/.test(await texto(p, '#tanMovs')));
  await p.close();
  const x = await abre({ ruta:'/v2/tanner/?id=p1#cualquiera' });
  revisa('[pestañas] una liga con # desconocido abre Cuenta', await panel(x) === 'tanPanel-cuenta'); await x.close();
  const v = await abre({ ruta:'/v2/tanner/?id=p1#paquete' });
  revisa('[pestañas] una liga vieja a #paquete abre Perfil', await panel(v) === 'tanPanel-perfil');
revisa('[cabecera] nada manda a otra ficha', !(await v.$('.tan-head a, a[href*="jugadores/?player"]'))); await v.close();
  const c = await abre({ ancho:1280, mods:['contabilidad','taquilla'] });
  revisa('[menú] sin Jugadores marca Dinero o Taquilla, sin pestaña Deportivo', /^(dinero|taquilla)$/.test(await c.$eval('#sidebarNav .active', a => a.dataset.module)) && !(await c.$('#tanTab-deportivo'))); await c.close();
  const q = await abre({ ancho:1280, ruta:'/v2/paquetes/index.html' }); await q.waitForSelector('#sidebarNav .active');
  revisa('[paquetes] tampoco trae las pestañas de Inicio', !(await q.$('#tosSeccion'))); await q.close();
}

async function diseno() {
  for (const ancho of [360, 390, 820, 1440]) {
    const p = await abre({ ancho });
    const r = await p.evaluate(() => {
      const lum = c => { const [a, b, d] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * a + .7152 * b + .0722 * d; };
      const cv = document.createElement('canvas').getContext('2d', { willReadFrequently:true });
      const rgb = s => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
      const fondo = e => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3] === 255) return c; } return [255, 255, 255]; };
      const els = [...document.querySelectorAll('.tan-btn,.tan-rapida strong,.tan-pill,.tan-mov strong,.tan-tabs button,.tan-balance-top>*:not(div)')].filter(e => e.offsetParent);
      const bajos = els.map(e => { const a = lum(rgb(getComputedStyle(e).color).slice(0, 3)), b = lum(fondo(e).slice(0, 3)); return [e.textContent.trim(), (Math.max(a, b) + .05) / (Math.min(a, b) + .05)]; }).filter(x => x[1] < 4.5);
      const chicos = [...document.querySelectorAll('.tan-btn,.tan-accion,.tan-tabs button')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.textContent);
      const cortados = [...document.querySelectorAll('.tan-btn,.tan-accion,.tan-tabs button')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent);
      return { bajos, chicos, cortados, ancho:document.documentElement.scrollWidth - innerWidth };
    });
    revisa(`[${ancho}] sin scroll horizontal`, r.ancho <= 0, r.ancho);
    revisa(`[${ancho}] botones de 44 px o más y sin texto cortado`, !r.chicos.length && !r.cortados.length, r);
    revisa(`[${ancho}] contraste AA (4.5:1)`, !r.bajos.length, r.bajos);
    revisa(`[${ancho}] el botón flotante no tapa nada`, !(await p.$('#tosFab')));
    await p.close();
  }
  const f = await abre({ foto:500 });
  await f.evaluate(() => { document.querySelector('.tan-balance [data-corte]').__mismo = true; });
  await f.waitForSelector('.tan-face img', { timeout:4000 });
  revisa('[foto] al llegar no repinta los botones (se perdía el clic)', await f.$eval('.tan-balance [data-corte]', b => b.__mismo === true)); await f.close();
}

async function corteFeliz() {
  const p = await abre();
  await p.click('[data-corte]');
  revisa('[corte] trae sólo lo que debe, del más antiguo al más nuevo', (await p.$$eval('.corte-que span', s => s.map(x => x.firstChild.textContent).join('|'))) === 'Mensualidad · oct 2026|Torneo · oct 2026|Mensualidad · nov 2026', await texto(p, '.corte-lista'));
  revisa('[corte] arranca en "Sí lo debe": nada se perdona por accidente', (await p.$$('[data-corte-op="debe"][aria-pressed="true"]')).length === 3 && /Confirmar que debe \$1,650\.35/.test(await texto(p, '#corteBody .pres-primary')));
  revisa('[corte] dice lo que ya abonó', /ya abonó \$299\.90/.test(await texto(p, '.corte-lista')));
  await op(p, 'c-tor', 'correction'); await op(p, 'c-nov', 'waiver');
  const s = await texto(p, '.corte-suma');
  revisa('[corte] suma bien con centavos', /corrige\$350\.25/.test(s.replace(/ /g, '')) && /perdona\$500\.10/.test(s.replace(/ /g, '')) && /debiendo\$800\.00/.test(s.replace(/ /g, '')), s);
  await p.click('#corteBody .pres-primary');
  revisa('[límite] sin motivo no se manda', !(await llamadas(p, 'v2_presidency_adjust_charge')).length && /motivo/.test(await texto(p, '#corteBody .pres-error')));
  await p.fill('#corteMotivo', 'abcd'); await p.click('#corteBody .pres-primary');
  revisa('[límite] motivo de 4 letras: no', !(await llamadas(p, 'v2_presidency_adjust_charge')).length);
  await p.click('[data-corte-motivo="No se registró bien"]');
  revisa('[corte] el motivo rápido se escribe solo', await p.inputValue('#corteMotivo') === 'No se registró bien');
  await p.fill('#corteMotivo', 'abcde');
  await p.$eval('#corteBody form', f => { f.requestSubmit(); f.requestSubmit(); });
  revisa('[corte] termina', await listo(p));
  const a = await llamadas(p, 'v2_presidency_adjust_charge');
  revisa('[corte] doble clic no duplica; manda tipo, saldo exacto y motivo (5 letras: sí)', a.length === 2 && a[0].charge_id === 'c-tor' && a[0].adjustment_type === 'correction' && a[0].amount === 350.25 && a[1].charge_id === 'c-nov' && a[1].adjustment_type === 'waiver' && a[1].amount === 500.10 && a.every(x => x.reason === 'abcde'), a);
  revisa('[corte] cada cargo con su llave', a[0]?.idempotency_key !== a[1]?.idempotency_key && a[0]?.idempotency_key.length >= 8);
  revisa('[corte] queda constancia en el seguimiento', /queda debiendo \$800\.00 \(se quitaron \$850\.35\)/.test((await llamadas(p, 'v2_add_collection_note'))[0]?.body || ''));
  revisa('[corte] vuelve a pedir la cuenta', (await llamadas(p, 'v2_player_account_statement')).length === 2);
  await p.click('[data-corte-wa]');
  const wa = decodeURIComponent(await p.evaluate(() => window.__abierto || ''));
  revisa('[whatsapp] a la familia: lo que queda, sin motivos internos', wa.startsWith('https://wa.me/524771234567') && /Queda pendiente \$800\.00/.test(wa) && /Mensualidad · oct 2026: \$800\.00/.test(wa) && !/abcde|Torneo|perdon/i.test(wa), wa);
  await p.click('.corte-cerrar');
  revisa('[corte] Listo lo cierra y la página vuelve a moverse', await p.isHidden('#corteSheet') && await p.evaluate(() => document.body.style.overflow === ''));
  await p.close();
}

async function corteFallas() {
  // La red se cae en el segundo cargo; el primero ya quedó.
  const p = await abre();
  await p.evaluate(() => { window.__falla = { 'c-tor':['Failed to fetch'] }; });
  await p.click('[data-corte]'); await op(p, 'c-oct', 'waiver'); await op(p, 'c-tor', 'waiver');
  await p.click('[data-corte-motivo="Acuerdo con la familia"]'); await p.click('#corteBody .pres-primary');
  await p.waitForSelector('#corteBody .pres-error');
  revisa('[red] dice cuántos sí se quitaron y cuál falló', /Se quitaron 1 de 2\. Torneo/.test(await texto(p, '#corteBody .pres-error')), await texto(p, '#corteBody .pres-error'));
  revisa('[red] el que ya se quitó ya no se puede cambiar', !(await p.$('[data-cargo="c-oct"]')));
  await p.click('#corteBody .pres-primary'); revisa('[red] al reintentar termina', await listo(p));
  const a = await llamadas(p, 'v2_presidency_adjust_charge');
  revisa('[red] el reintento no repite el primero y usa la misma llave', a.map(x => x.charge_id).join() === 'c-oct,c-tor,c-tor' && a[1].idempotency_key === a[2].idempotency_key, a);
  await p.close();
  // Entró, pero la respuesta se perdió: al reintentar la base dice que ya no debe.
  const q = await abre();
  await q.evaluate(() => { window.__falla = { 'c-oct':['Failed to fetch','Charge has no outstanding balance'] }; });
  await q.click('[data-corte]'); await op(q, 'c-oct', 'waiver'); await q.click('[data-corte-motivo]'); await q.click('#corteBody .pres-primary');
  await q.waitForSelector('#corteBody .pres-error'); await q.click('#corteBody .pres-primary');
  revisa('[red] respuesta perdida: el reintento lo da por hecho', await listo(q)); await q.close();
  // Alguien lo cobró mientras tanto: no se finge que se perdonó.
  const z = await abre();
  await z.evaluate(() => { window.__falla = { 'c-oct':['Charge has no outstanding balance'] }; });
  await z.click('[data-corte]'); await op(z, 'c-oct', 'waiver'); await z.click('[data-corte-motivo]'); await z.click('#corteBody .pres-primary');
  await z.waitForSelector('#corteBody .pres-error');
  revisa('[choque] si otro ya lo cobró, lo dice', /ya no tiene saldo/.test(await texto(z, '#corteBody .pres-error')) && !(await z.$('.corte-fin'))); await z.close();
}

async function corteReglas() {
  const p = await abre();
  await p.click('[data-corte]'); await p.click('#corteBody .pres-primary');
  revisa('[decisión] todo "sí lo debe": no se ajusta nada y se confirma', await listo(p) && !(await llamadas(p, 'v2_presidency_adjust_charge')).length && /\$1,650\.35/.test(await texto(p, '.corte-fin')));
  await p.keyboard.press('Escape'); revisa('[teclado] Escape cierra', await p.isHidden('#corteSheet'));
  await p.click('[data-corte]'); await p.click('[data-corte-cobrar]');
  revisa('[decisión] "sí pagó, falta registrarlo" lleva al cobro, no a una corrección', await p.waitForSelector('#cobroBody', { timeout:4000 }).then(() => true, () => false) && await p.isHidden('#corteSheet'));
  await p.close();
  const t = await abre();
  await t.click('[data-corte]'); for (const c of ['c-oct','c-tor','c-nov']) await op(t, c, 'waiver');
  await t.click('[data-corte-motivo]'); await t.click('#corteBody .pres-primary'); await listo(t);
  revisa('[decisión] todo perdonado: queda en cero', await t.getAttribute('.corte-fin strong', 'data-cero') === 'true' && (await llamadas(t, 'v2_presidency_adjust_charge')).length === 3); await t.close();
  const n = await abre({ canAdjust:false });
  revisa('[permiso] quien no ajusta saldos no ve "Hacer corte"', !(await n.$('[data-corte]'))); await n.close();
  const s = await abre({ ledger:[LEDGER[3], { ...cargo('c-ago','monthly_fee','Mensualidad','2026-08-01',0), status:'waived' }] });
  const filas = await s.$$eval('#tanMovs .tan-mov', e => e.map(x => x.textContent));
  revisa('[historial] lo perdonado no se lee como pagado', /liquidado/.test(filas[0]) && /ya no se cobra/.test(filas[1]) && !/liquidado/.test(filas[1]), filas);
  const pies = await s.$$eval('.tan-mes-pie', e => e.map(x => x.textContent).join('|'));
  revisa('[por mes] el mes perdonado dice "No se cobra", el pagado "Pagado"', pies === 'Pagado|No se cobra', pies);
  revisa('[permiso] sin adeudo tampoco sale', !(await s.$('[data-corte]')) && /Sin adeudo/.test(await texto(s, '.tan-balance'))); await s.close();
}

async function ajustar() {
  const p = await abre();
  revisa('[cuenta] cuatro botones: uno grande y tres chicos', (await p.$$eval('.tan-balance :is(button,a)', e => e.map(x => x.textContent.trim()).join('|'))).replace(/Cobrar \$[\d,.]+/, 'Cobrar') === 'Cobrar|Corte|Enviar|Ajustar');
  await p.click('[data-ajustes]');
  revisa('[ajustar] sin saldo a favor no ofrece usarlo', (await p.$$eval('.tan-ajustes strong', e => e.map(x => x.textContent).join('|'))) === 'Cambiar un cargo|Condonar varios|Agregar un cargo|Pagar en partes');
  await p.waitForFunction(() => document.activeElement?.matches('.tan-ajustes .tan-accion'), null, { timeout:2000 });
  await p.keyboard.press('Escape');
  revisa('[ajustar] Escape cierra y el foco regresa al botón', await p.isHidden('#presSheet') && await p.evaluate(() => document.activeElement.matches('[data-ajustes]')));
  await p.click('[data-ajustes]'); await p.click('.tan-ajustes [data-pres="ajustar"]');
  revisa('[ajustar] "Cambiar un cargo" abre su formulario en la misma hoja', await p.isVisible('#presSheet #presCargo'));
  // Lo que cachó GitHub (22/12/2026): el enfoque automático llegaba tarde y se
  // llevaba el cursor a otro campo mientras ya se escribía.
  const cursor = (abrir, campo) => p.evaluate(async ([abrir, campo]) => {
    abrir.forEach(s => document.querySelector(s).click()); document.querySelector(campo).focus();
    await new Promise(r => setTimeout(r, 200)); return document.activeElement === document.querySelector(campo);
  }, [abrir, campo]);
  await p.keyboard.press('Escape');
  revisa('[cursor] al abrir no le quita el campo a quien ya escribe', await cursor(['[data-ajustes]', '.tan-ajustes [data-pres="cargo"]'], '#presMotivo'));
  await p.keyboard.press('Escape');
  revisa('[cursor] tampoco en el acuerdo de pago', await cursor(['[data-ajustes]', '.tan-ajustes [data-acuerdo]'], '#cbBody [data-campo="nota"]'));
  await p.keyboard.press('Escape'); await p.click('[data-ajustes]'); await p.click('.tan-ajustes [data-acuerdo]');
  await p.waitForSelector('#cbSheet:not(.hidden)', { timeout:4000 });
  revisa('[ajustar] "Pagar en partes" abre el acuerdo, una sola hoja y la página sigue fija', await p.isHidden('#presSheet') && await p.evaluate(() => document.body.style.overflow) === 'hidden');
  await p.close();
  const n = await abre({ canAdjust:false });
  revisa('[ajustar] quien no ajusta no ve el botón', !(await n.$('[data-ajustes]')) && !(await n.$('[data-pres]')));
  await n.click('[data-tan-tab="movimientos"]'); await n.click('#tanMovs [data-mov]');
  revisa('[detalle] quien no ajusta ve el movimiento, sin cómo cambiarlo', await n.isVisible('#presSheet .mov-cifra') && !(await n.$('#presSheet [data-pres]'))); await n.close();
}

async function detalle() {
  const pago = { id:'p-1', date:'2026-10-05', kind:'payment', amount:-500, method:'cash', status:'posted', running_balance:0 };
  const p = await abre({ ledger:[pago, cargo('c-1','monthly_fee','Mensualidad','2026-10-01',0)] });
  await p.click('[data-tan-tab="movimientos"]'); await p.click('[data-mov="p-1"]');
  await p.waitForFunction(() => !/Buscando/.test(document.querySelector('#movQuien')?.textContent || 'Buscando'), null, { timeout:4000 });
  revisa('[detalle] el pago enseña monto, método y pregunta quién lo cobró', /\$500\.00/.test(await texto(p, '.mov-cifra')) && /Efectivo/.test(await texto(p, '.mov-cifra')) && (await llamadas(p, 'v2_movement_audit'))[0]?.movement_id === 'p-1', await texto(p, '#presSheet'));
  await p.click('#presSheet [data-arreglar]'); await p.click('#presSheet [data-arreglar-que="fecha"]'); await p.waitForSelector('#presSheet #presFecha'); await p.keyboard.press('Escape');
  revisa('[detalle] al cerrar, el foco regresa al movimiento', await p.evaluate(() => document.activeElement.dataset.mov) === 'p-1');
  await p.click('[data-mov="c-1"]');
  revisa('[detalle] un cargo no pregunta quién cobró', !(await p.$('#movQuien')) && await p.isVisible('#presSheet [data-pres="ajustar"]')); await p.close();
  const q = await abre({ mods:['cobranza'], ledger:[pago] });
  await q.click('[data-tan-tab="movimientos"]'); await q.click('[data-mov="p-1"]');
  revisa('[detalle] sin permiso de caja no se pregunta quién cobró', !(await q.$('#movQuien')) && !(await llamadas(q, 'v2_movement_audit')).length); await q.close();
}

async function deQueEs() {
  const pago = { id:'p-de', date:'2026-12-01', kind:'payment', amount:-800, method:'cash', status:'posted', running_balance:-200 };
  const viejo = { id:'p-viejo', date:'2026-11-01', kind:'payment', amount:-500, method:'cash', status:'posted', running_balance:0 };
  const cargoDe = (id, subtype, period, saldo, pagado) => ({ id, kind:'charge', subtype, period, date:period, amount:saldo + pagado, charge_balance:saldo, allocated:pagado, status:saldo ? 'pending' : 'paid', running_balance:0 });
  const p = await abre({ ledger:[pago, viejo, cargoDe('c-ins','registration',null,1000,0), cargoDe('c-dic','monthly_fee','2026-12-01',0,500), cargoDe('c-rec','late_fee','2026-10-01',0,100)] });
  await p.click('[data-tan-tab="movimientos"]');
  const fila = await texto(p, '[data-mov="p-de"]');
  revisa('[de qué es] el renglón dice de qué es el pago, lo más grande primero', /Pago · Mensualidad dic \+ 2 más/.test(fila), fila);
  revisa('[de qué es] un pago sin detalle sigue como "Pago recibido"', /Pago recibido/.test(await texto(p, '[data-mov="p-viejo"]')));
  await p.click('[data-mov="p-de"]'); await p.waitForSelector('#presSheet .pago-de');
  const l = await p.$$eval('#presSheet .pago-de li', e => e.map(x => [x.dataset.tono, x.textContent.replace(/\s+/g, ' ').trim()]));
  revisa('[de qué es] la hoja lo desglosa: recargo oct, mensualidad dic y $200 a favor, sin botones adentro',
    JSON.stringify(l) === JSON.stringify([['recargo','Recargo oct$100.00'],['mes','Mensualidad dic$500.00'],['favor','Saldo a favor$200.00']]) && !(await p.$('#presSheet .pago-de button')), JSON.stringify(l));
  revisa('[de qué es] el desglose suma el pago', /\$800\.00/.test(await texto(p, '.mov-cifra')));
  revisa('[arreglar] un solo botón grande para corregir', (await p.$$('#presSheet [data-arreglar]')).length === 1 && !(await p.$('#presSheet [data-pres]')) && (await p.$eval('#presSheet [data-arreglar]', e => e.getBoundingClientRect().height)) >= 60);
  if (process.env.FOTOS) await p.screenshot({ path:`${process.env.FOTOS}/pago-de-que-es.png` });
  // 1 ¿Qué está mal?
  await p.click('#presSheet [data-arreglar]'); await p.waitForSelector('#presSheet [data-arreglar-que]');
  const ops = await p.$$eval('#presSheet [data-arreglar-que]', e => e.map(x => x.dataset.arreglarQue));
  revisa('[arreglar] paso 1: tres respuestas grandes, la de eliminar al final', JSON.stringify(ops) === '["otra","fecha","eliminar"]' && /¿Qué está mal\?/.test(await texto(p, '#presSheet'))
    && (await p.$$eval('#presSheet [data-arreglar-que]', e => Math.min(...e.map(x => x.getBoundingClientRect().height)))) >= 64, JSON.stringify(ops));
  revisa('[arreglar] nada se guardó todavía', !(await llamadas(p, 'v2_move_payment')).length && !(await llamadas(p, 'v2_correct_tanner_payment')).length);
  if (process.env.FOTOS) await p.screenshot({ path:`${process.env.FOTOS}/pago-arreglar-1.png` });
  // 2 ¿Qué parte? (cubrió recargo y mensualidad)
  await p.click('#presSheet [data-arreglar-que="otra"]'); await p.waitForSelector('#presSheet [data-arreglar-linea]');
  revisa('[arreglar] paso 2: ¿qué parte está mal?, con lo que cubrió', JSON.stringify(await p.$$eval('#presSheet [data-arreglar-linea]', e => e.map(x => x.dataset.arreglarLinea))) === '["c-rec","c-dic"]');
  if (process.env.FOTOS) await p.screenshot({ path:`${process.env.FOTOS}/pago-arreglar-2.png` });
  await p.click('#presSheet .flujo-atras'); await p.waitForSelector('#presSheet [data-arreglar-que]');
  revisa('[arreglar] "Atrás" regresa a la primera pregunta', /¿Qué está mal\?/.test(await texto(p, '#presSheet')));
  await p.click('#presSheet [data-arreglar-que="otra"]'); await p.click('#presSheet [data-arreglar-linea="c-dic"]'); await p.waitForSelector('#presSheet .flujo-destino');
  revisa('[arreglar] y sigue en Mover pago con esa parte: a dónde va', /Mover pago/.test(await texto(p, '#presTitle')) && /Mensualidad dic/.test(await texto(p, '#presSheet')) && /\$500\.00/.test(await texto(p, '#presSheet')), await texto(p, '#presSheet'));
  await p.click('#presSheet [data-arreglar]'); await p.waitForSelector('#presSheet [data-arreglar-que]');
  revisa('[arreglar] desde Mover pago, "Atrás" regresa a ¿Qué está mal?', /¿Qué está mal\?/.test(await texto(p, '#presSheet')));
  await p.click('#presSheet [data-arreglar-que="otra"]'); await p.click('#presSheet [data-arreglar-linea="c-dic"]'); await p.waitForSelector('#presSheet .flujo-destino');
  revisa('[arreglar] los destinos son lo que sí debe', JSON.stringify(await p.$$eval('#presSheet .flujo-destino', e => e.map(x => x.dataset.hacia))) === '["c-ins"]');
  await p.keyboard.press('Escape');
  // Este pago no existió: por qué → confirmar en rojo.
  await p.click('[data-mov="p-de"]'); await p.click('#presSheet [data-arreglar]'); await p.click('#presSheet [data-arreglar-que="eliminar"]');
  await p.waitForSelector('#presSheet [data-motivo-chip]');
  revisa('[eliminar] paso 1: ¿por qué se elimina?, con respuestas de un toque', /¿Por qué se elimina\?/.test(await texto(p, '#presSheet')) && (await p.$$('#presSheet [data-motivo-chip]')).length === 4);
  await p.click('#presSheet [data-arreglar]'); await p.waitForSelector('#presSheet [data-arreglar-que]');
  revisa('[eliminar] "Atrás" en el primer paso regresa a ¿Qué está mal?', /¿Qué está mal\?/.test(await texto(p, '#presSheet')));
  await p.click('#presSheet [data-arreglar-que="eliminar"]'); await p.waitForSelector('#presSheet [data-motivo-chip]');
  await p.click('#presSheet [data-motivo-chip="Se registró dos veces"]'); await p.waitForSelector('#presSheet .flujo-resumen-eliminar');
  revisa('[eliminar] paso 2: confirma en rojo, con el monto y que no se borra del historial', /Sí, eliminar \$800\.00/.test(await texto(p, '#presForm')) && /No se borra del historial/.test(await texto(p, '#presSheet'))
    && await p.$eval('#presForm .flujo-peligro', e => getComputedStyle(e).backgroundColor) !== 'rgba(0, 0, 0, 0)');
  if (process.env.FOTOS) await p.screenshot({ path:`${process.env.FOTOS}/pago-eliminar.png` });
  const pedidas = (await llamadas(p, 'v2_player_payment_details')).length;
  await p.click('#presForm .flujo-peligro'); await p.waitForSelector('#presSheet.hidden', { state:'attached', timeout:5000 }).catch(() => {});
  const el = (await llamadas(p, 'v2_correct_tanner_payment'))[0] || {};
  revisa('[eliminar] manda el pago y el motivo elegido', el.payment_id === 'p-de' && el.reason === 'Se registró dos veces', JSON.stringify(el));
  revisa('[de qué es] se pide una sola vez al abrir la ficha (y otra al guardar, para refrescar)', pedidas === 1 && (await llamadas(p, 'v2_player_payment_details')).length === 2);
  await p.close();
  const q = await abre({ mods:['jugadores'], ledger:[pago] }).catch(() => null);
  if (q) { revisa('[de qué es] sin permiso de dinero no se pide', !(await llamadas(q, 'v2_player_payment_details')).length); await q.close(); }
}

async function corteContable() {
  // Como en la base: el pago de julio dejó $500 a favor que el club cerró.
  const pago = { id:'p-jul', date:'2026-07-05', kind:'payment', amount:-500, status:'posted', running_balance:-500 };
  const ledger = [{ ...cargo('c-sep','monthly_fee','Mensualidad','2026-09-01',500), running_balance:300 }, { ...cargo('c-ago','monthly_fee','Mensualidad','2026-08-01',300), running_balance:-200 }, pago];
  const p = await abre({ ledger, cierre:500 });
  await p.click('[data-tan-tab="movimientos"]');
  const f = await p.$$eval('#tanMovs .tan-mov', e => e.map(x => x.querySelector('strong').textContent + '|' + x.querySelector('.tan-mov-nums').textContent.trim()));
  revisa('[cierre] el último saldo del historial es lo que debe', /saldo \$800\.00/.test(f[0]) && /\$800\.00/.test(await texto(p, '.tan-balance')), f);
  revisa('[cierre] sale como renglón, el 1 de agosto y antes del cargo de ese día', f.length === 4 && /^Corte contable\|\+\$500\.00al corriente/.test(f[2]) && /saldo \$300\.00/.test(f[1]) && /\$500\.00 a favor/.test(f[3]), f);
  revisa('[cierre] no cuenta como movimiento ni se puede editar', /3 en total/.test(await texto(p, '#tanMovs')) && !(await p.$('[data-kind="closing"] button')));
  await p.evaluate(() => { Object.defineProperty(navigator, 'canShare', { value:undefined, configurable:true }); });
  await p.click('.tan-rapida:nth-of-type(2)'); await p.click('[data-enviar-edo]'); await p.waitForFunction(() => window.__pdf, null, { timeout:6000 });
  const t = (await p.evaluate(() => window.__pdf.textos)).join(' | ');
  revisa('[pdf] la familia ve el corte contable y el saldo final correcto', /Corte contable/.test(t) && /Mensualidad sep 2026 \| \$500\.00 \|[ |]*\$800\.00/.test(t), t.slice(-420)); await p.close();
}

async function metricas() {
  // Los números reales del 22/12/2026: 24 Tanners es sólo diciembre, no los $30,688.
  const p = await abre();
  const arma = c => p.evaluate(async c => {
    document.body.insertAdjacentHTML('beforeend', '<div id="cobKpis"></div><ul id="metDecidirLista"></ul>');
    const antes = window.__fakeSupabase.rpc; window.__fakeSupabase.rpc = async () => ({ data:c, error:null });
    const m = await import('/v2/metricas/cobranza.js'); await m.montaCobranza({ org:'o1' }); window.__fakeSupabase.rpc = antes;
    const r = document.getElementById('cobKpis').textContent + ' || ' + document.getElementById('metDecidirLista').textContent;
    document.getElementById('cobKpis').remove(); document.getElementById('metDecidirLista').remove(); return r;
  }, c);
  const base = { collection_rate:46, covered:29, collection_population:63, pending_players:24, current_period_receivable:12800, total_receivable:30688, residual_receivable:17888, residual_players:25 };
  const t = await arma({ ...base, receivable_players:34, open_active:42838, open_active_players:40, open_inactive:18000, open_inactive_players:19 });
  revisa('[métricas] por cobrar: todo lo de los activos, con sus Tanners, y las bajas aparte', /Por cobrar\$42,83840 Tanners activos · mensualidades \$30,688\. Aparte, \$18,000 de bajas/.test(t), t);
  revisa('[métricas] cada monto con sus Tanners: mes 24, anteriores 25', /\$12,80024 Tanners/.test(t) && /Meses anteriores\$17,88825 Tanners/.test(t) && !/\$30,688 por cobrar/.test(t), t);
  revisa('[métricas] con la respuesta vieja de la base no truena', /\$30,688/.test(await arma(base))); await p.close();
}

await Promise.all([ajustar(), detalle(), deQueEs(), corteContable(), metricas(), pestanas(), diseno(), corteFeliz(), corteFallas(), corteReglas()]);
await nav.close(); srv.close();
const mal = revisiones.filter(r => !r.ok);
mal.forEach(r => console.error(` - ${r.n}${r.d ? ' :: ' + r.d : ''}`)); errores.forEach(e => console.error('   pageerror: ' + e));
if (mal.length || errores.length) { console.error(`Cuenta del Tanner humo FAILED · ${mal.length} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Cuenta del Tanner humo OK · ${revisiones.length} revisiones: pestañas, diseño y Hacer corte`);
