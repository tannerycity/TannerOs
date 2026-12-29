/* LA TIENDA TANNER (el link que se pega en WhatsApp), probada como la usa un
 * desconocido en su teléfono.
 *
 * Es la única tienda del club que le habla a alguien sin cuenta y sin sesión.
 * Si aquí algo no se puede tocar, la persona cierra la pestaña y el club nunca
 * se entera.
 *
 * Lo que se protege (rediseño de 09/10/2026: tienda en línea con PLP y PDP):
 *
 *   1. La tienda se ve ANTES de pedir datos: kits primero, categorías arriba,
 *      tarjetas con foto (la miniatura) y el escudo donde no hay foto. Un kit
 *      bloqueado no se ofrece.
 *   2. Las categorías filtran: "Jerseys" sólo enseña jerseys.
 *   3. La ficha de una pieza pide la foto completa, exige talla (lo dice ahí
 *      mismo), acepta nombre, número y cantidad, y agrega al pedido.
 *   4. La ficha de un kit pide para quién es, una talla por UNIDAD (dos shorts
 *      son dos tallas) y señala la pieza que falta.
 *   5. Todo sale en UNA llamada con el formato del portal: el kit con sus
 *      piezas y su nombre/número, la pieza con su cantidad y talla.
 *   6. Sin autorizar el tratamiento de datos no se manda nada.
 *   7. Quitar un renglón no borra lo escrito; el carrito vacío regresa.
 *   8. Nada se sale de la pantalla a 390px: ni la tienda, ni las fichas, ni el
 *      pedido. (La ficha del kit se desbordaba con la fila de tallas.)
 *
 * Se espía la llamada RPC en vez de mirar pixeles: lo que importa no es cómo
 * se ve el botón, es QUÉ se le manda al club cuando se toca.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
            '.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2' };
const FOTO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#2c6fb3"/></svg>';
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.startsWith('/qa-foto/')) { r.writeHead(200, { 'content-type':'image/svg+xml' }); r.end(FOTO); return; }
  // La página de pago de Mercado Pago, de mentira (28/10/2026, h50).
  if (p.startsWith('/qa-mp/')) { r.writeHead(200, { 'content-type':'text/html' }); r.end('<!doctype html><title>MP</title><p>Mercado Pago</p>'); return; }
  // Como vercel.json: la liga fácil /tienda/<nombre> sirve la tienda.
  if (/^\/tienda\/[^/]+\/?$/.test(p)) p = '/pedido/index.html';
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const TALLAS = ['6','8','10','12','14','16','XS','S','M','L','XL','XXL'];
const foto = id => ({ photoPath: `org/products/${id}/foto.webp`, photoThumbPath: `org/products/${id}/foto-thumb.webp`, photoBucket: 'tanneros-private' });
const OFERTA = {
  products: [
    { id:'p-jersey', name:'Jersey "Wet Blue" - Home Edition', price:699, sizes:TALLAS, category:'jersey', ...foto('p-jersey') },
    { id:'p-black', name:'Jersey "Black Edition"', price:799, sizes:TALLAS, category:'jersey', ...foto('p-black'), masPedido:true, loUsan:100,
      photos: [1, 2, 3].map(n => ({ path: `org/products/p-black/foto-${n}.webp`, thumbPath: `org/products/p-black/foto-${n}-thumb.webp` })) },
    { id:'p-hoodie', name:'Hoodie / Chamarra', price:999, sizes:TALLAS, category:'outerwear' },
    { id:'p-short', name:'Short', price:350, sizes:TALLAS, category:'shorts' },
    { id:'p-calceta', name:'Par de calcetas', price:200, sizes:['Universal'], category:'socks' },
    { id:'p-gorra', name:'The Tanner Cap', price:550, sizes:['Universal'], category:'Gorra' }
  ],
  bundles: [
    { id:'k-completo', name:'Kit Tanner - Completo', priceAdult:3500, priceKid:2350, available:true, components:[
      { productId:'p-jersey', name:'Jersey "Wet Blue" - Home Edition', sizes:TALLAS, qty:1, ...foto('p-jersey') },
      { productId:'p-short', name:'Short', sizes:TALLAS, qty:2 },
      { productId:'p-calceta', name:'Par de calcetas', sizes:['Universal'], qty:2 } ] },
    { id:'k-game', name:'Kit Game', priceAdult:1500, priceKid:1299, available:true, components:[
      { productId:'p-jersey', name:'Jersey "Wet Blue" - Home Edition', sizes:TALLAS, qty:1, ...foto('p-jersey') },
      { productId:'p-calceta', name:'Par de calcetas', sizes:['Universal'], qty:1 } ] },
    // Un kit bloqueado, para comprobar que NO se ofrece.
    { id:'k-roto', name:'Kit Roto', priceAdult:999, priceKid:0, available:false, blockedReason:'Incluye una prenda fuera del catálogo V2', components:[] }
  ]
};
const PAGO = { transfer:{ bank:'Banregio / Hey Banco', clabe:'167210000079567650', holder:'Proyecto Leyenda SA de CV' },
  methods:['Transferencia','Efectivo','Tarjeta'], delivery:'3 a 4 semanas', whatsapp:'524792651338', online:'mercadopago' };

const llamadas = [], firmas = [];
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });
const pg = await nav.newPage({ viewport:{ width:390, height:844 } });
const errs = [];
pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
pg.on('console', m => { if (m.type()==='error' && !/favicon/.test(m.text())) errs.push('console: ' + m.text()); });
await pg.exposeFunction('__anota', (n, p) => { llamadas.push({ n, p }); });
await pg.exposeFunction('__firma', ps => { firmas.push(...ps); });
await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
await pg.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:`
  export function createClient(){return{
    auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    functions:{invoke:async(n,o)=>{
      // h115: la vuelta pregunta el estado REAL; aquí lo decide la prueba.
      if(o.body.action==='estado')return{data:{estado:sessionStorage.getItem('qa.estado')||'fallo'},error:null};
      await window.__anota('fn:'+n, JSON.parse(JSON.stringify(o.body)));
      // h113: pedido sin correo real → la función contesta 400 {falta:'correo'}.
      if(!o.body.email&&sessionStorage.getItem('qa.pideCorreo'))return{data:null,error:{message:'non-2xx',context:{json:async()=>({error:'Mercado Pago pide un correo para mandarte tu comprobante.',falta:'correo'})}}};
      return{data:{url:'/qa-mp/checkout'},error:null};}},
    storage:{from:()=>({createSignedUrls:async(ps)=>{await window.__firma(ps);return{data:ps.map(p=>({path:p,signedUrl:'/qa-foto/'+encodeURIComponent(p)})),error:null};}})},
    rpc:async(n,p={})=>{
      await window.__anota(n, JSON.parse(JSON.stringify(p)));
      if(n==='v2_public_offerings')return{data:${JSON.stringify(OFERTA)},error:null};
      if(n==='v2_public_payment_info')return{data:${JSON.stringify(PAGO)},error:null};
      if(n==='v2_public_context')return{data:{organizationId:'org-qa',brand:'Tannery City'},error:null};
      if(n==='v2_public_branding_by_org')return{data:{colors:{primary:'#184159',accent:'#9A9169'}},error:null};
      if(n==='v2_public_cart_order')return{data:{id:'o-qa',folio:'PED-QA-1',total:3500+699*2},error:null};
      return {data:null,error:null};}};}` }));
// Sin salida a internet, el import de esm.sh se cuelga y la página nunca arranca.
await pg.route('**/vendor/libphonenumber-js.mjs*', r => r.fulfill({ status:200, contentType:'text/javascript', body:`
  export function AsYouType(){return{input:v=>v}}
  export function getCountries(){return['MX','US']}
  export function getCountryCallingCode(c){return c==='MX'?'52':'1'}
  export function parsePhoneNumberFromString(v){const d=String(v).replace(/\\D/g,'');
    return{isValid:()=>d.length>=10,formatInternational:()=>'+52 '+d,number:'+52'+d};}` }));

let fallos = 0, corridas = 0;
const revisa = (nombre, ok, detalle) => { corridas++; if (!ok) { fallos++; console.error(` - ${nombre}${detalle ? `\n   ${detalle}` : ''}`); } };
const cabe = async donde => revisa(`${donde}: nada se sale de la pantalla a 390px`,
  await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  String(await pg.evaluate(() => document.documentElement.scrollWidth)));
const badge = () => pg.$eval('#stCarritoN', b => b.hidden ? '0' : b.textContent);

/* ===== 1. La tienda ===== */
await pg.goto(BASE + '/pedido/', { waitUntil:'networkidle' });
await pg.waitForSelector('.st-card', { timeout: 8000 });
const secciones = await pg.$$eval('.st-seccion', s => s.map(x => x.dataset.seccion));
revisa('los kits van primero y luego las categorías en su orden',
  JSON.stringify(secciones) === '["kits","jersey","shorts","outerwear","socks","gorras"]', JSON.stringify(secciones));
const cats = await pg.$$eval('.st-cats a', a => a.map(x => x.textContent.trim()));
revisa('las categorías arriba, en español', JSON.stringify(cats) === '["Todo","Kits","Jerseys","Shorts","Chamarras","Calcetas","Gorras"]', JSON.stringify(cats));
const kits = await pg.$$eval('.st-card.kit strong', s => s.map(x => x.textContent));
revisa('un kit bloqueado NO se ofrece', kits.length === 2 && !kits.includes('Kit Roto'), JSON.stringify(kits));
revisa('el kit anuncia "Desde" su precio de niño', /Desde\s*\$2,350/.test(await pg.innerText('[data-kit="k-completo"]')));
revisa('NO se piden datos antes de elegir', (await pg.$('#customerName')) === null);
await pg.waitForFunction(() => document.querySelector('[data-prod="p-jersey"] img')?.getAttribute('src'), null, { timeout: 4000 }).catch(() => {});
revisa('la tarjeta enseña la foto del producto', !!(await pg.getAttribute('[data-prod="p-jersey"] img', 'src').catch(() => null)));
revisa('las tarjetas piden la miniatura, no la foto completa', firmas.length > 0 && firmas.every(f => /-thumb\.webp$/.test(f)), JSON.stringify(firmas));
revisa('un producto sin foto sale con el escudo, no con un hueco', (await pg.$('[data-prod="p-hoodie"] .st-media.vacia')) !== null);
// Sin foquito ni aviso del viernes en la entrada (24/12/2026): sólo al hacer el pedido.
revisa('la entrada ya no trae el aviso del viernes', !(await pg.$('.st-corte')) && !(await pg.$('.st-corte-punto')));
revisa('ofrece entrar a quien ya es familia', (await pg.getAttribute('.ya-familia', 'href')) === '/familias/?tab=tienda');
await cabe('la tienda');
// Vitrina del inicio (24/12/2026): dos puertas, filas por categoría, sin filtros en la entrada.
revisa('[vitrina] dos puertas: Uniforme oficial y Para la afición', JSON.stringify(await pg.$$eval('.st-puerta', a => a.map(x => x.getAttribute('href')))) === '["#/c/uniforme","#/c/aficion"]');
revisa('[vitrina] en el inicio no hay filtros', !(await pg.$('#stFiltros')) && !(await pg.$('.st-filtros-btn')));
revisa('[vitrina] cada categoría es una fila de máximo 6 con "Ver todo"', (await pg.$$eval('#stSecciones .st-seccion', s => s.every(x => x.querySelector('.st-rail') && x.querySelectorAll('.st-card').length <= 6 && /Ver todo/.test(x.querySelector('.st-seccion-cab a')?.textContent || '')))));
revisa('[vitrina] un kit que no ahorra no presume ahorro', !(await pg.$('[data-kit="k-completo"] .st-ahorro')));
await pg.click('.st-puerta[data-puerta="aficion"]');
await pg.waitForSelector('.st-hero h1', { timeout: 4000 });
const afi = await pg.$$eval('.st-seccion', s => s.map(x => x.dataset.seccion));
revisa('[vitrina] "Para la afición" abre sus categorías, con el jersey y sus filtros', /Para la afición/.test(await pg.textContent('.st-hero h1')) && afi.includes('gorras') && afi.includes('jersey') && !afi.includes('kits') && !!(await pg.$('.st-filtros-btn')), JSON.stringify(afi));
if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/puerta-aficion.png` });
await pg.goto(BASE + '/pedido/#/');
await pg.waitForSelector('.st-puerta', { timeout: 4000 });

/* ===== 2. Una categoría ===== */
await pg.click('.st-cats a[data-cat="jersey"]');
await pg.waitForFunction(() => location.hash === '#/c/jersey');
// El hash cambia antes de que la categoría se pinte: se espera a que la pestaña
// activa ya sea "Jerseys" (se pinta en el mismo golpe que las tarjetas).
await pg.waitForSelector('.st-cats a.activa[data-cat="jersey"]', { timeout: 4000 });
const soloJerseys = await pg.$$eval('.st-card', c => c.map(x => x.dataset.prod || x.dataset.kit));
revisa('"Jerseys" sólo enseña jerseys', JSON.stringify([...soloJerseys].sort()) === '["p-black","p-jersey"]', JSON.stringify(soloJerseys));
revisa('y su pestaña queda marcada', (await pg.getAttribute('.st-cats a[data-cat="jersey"]', 'aria-current')) === 'page');

/* ===== 3. La ficha de una pieza ===== */
firmas.length = 0;
await pg.click('[data-prod="p-jersey"]');
await pg.waitForSelector('.st-pdp', { timeout: 4000 });
await pg.waitForTimeout(200);
revisa('la ficha pide la foto completa', firmas.includes('org/products/p-jersey/foto.webp'), JSON.stringify(firmas));
revisa('las tallas van en Niño y Adulto', JSON.stringify(await pg.$$eval('.st-grupo', g => g.map(x => x.textContent))) === '["Niño","Adulto"]');
await pg.click('#stAgregar');
revisa('sin talla no se agrega, y se dice ahí mismo', /Elige la talla/.test(await pg.innerText('.st-motivo')) && (await badge()) === '0');
revisa('y la sección de talla se marca', (await pg.$('#stBloqueTalla.falta')) !== null);
await pg.click('[data-talla="10"]');
revisa('la talla elegida queda marcada', (await pg.getAttribute('[data-talla="10"]', 'aria-pressed')) === 'true');
const mock = sel => pg.$eval(`#stMockup [data-mockup="${sel}"]`, t => ({ txt: t.textContent, op: t.getAttribute('opacity'), fill: t.getAttribute('fill'), len: t.getAttribute('textLength') }));
revisa('la vista previa sale vacía, con "TU NOMBRE" tenue', (await mock('nombre')).txt === 'TU NOMBRE' && (await mock('nombre')).op === '0.4');
revisa('el Wet Blue sale con su diseño (cuerpo gris perla)', (await pg.getAttribute('#stMockup svg path', 'fill')) === '#E1E7EA', await pg.getAttribute('#stMockup svg path', 'fill'));
await pg.type('[data-campo="nombre"]', 'leo');
revisa('el nombre aparece mientras se escribe, en mayúsculas', (await mock('nombre')).txt === 'LEO' && (await mock('nombre')).op === '1', JSON.stringify(await mock('nombre')));
revisa('y el estampado en azul marino', (await mock('nombre')).fill === '#1F3A52');
await pg.fill('[data-campo="nombre"]', 'MAXIMILIANO JR');
revisa('un nombre largo se ajusta a la espalda', (await mock('nombre')).len === '104');
await pg.fill('[data-campo="nombre"]', 'LEO');
await pg.fill('[data-campo="numero"]', '7');
revisa('el número también', (await mock('numero')).txt === '7');
await pg.click('[data-cantidad="1"]');
if (process.env.QA_FOTO) await pg.locator('.st-bloque', { has: pg.locator('#stMockup') }).screenshot({ path: process.env.QA_FOTO });
revisa('la vista previa sobrevive al repintado', (await mock('nombre')).txt === 'LEO' && (await mock('numero')).txt === '7');
revisa('la cantidad sube y el botón dice el total', /\$1,398/.test(await pg.innerText('#stAgregar')), await pg.innerText('#stAgregar'));
await pg.click('#stAgregar');
revisa('agregado: el carrito de arriba cuenta 2', (await badge()) === '2', await badge());
revisa('y avisa con "Ver pedido"', await pg.isVisible('#stAviso a[href="#/pedido"]'));
// "Va en tu pedido" (26/10/2026): tarjeta con qué se agregó, su precio y el total.
const tarjeta = await pg.innerText('#stAviso');
revisa('[agregado] la tarjeta dice qué, con nombre y talla, y su precio', /Va en tu pedido/.test(tarjeta) && /LEO 7/.test(tarjeta) && /talla 10/.test(tarjeta) && /\$1,398/.test(tarjeta), tarjeta);
revisa('[agregado] y "Ver pedido" dice cuántos artículos y el total', /2 artículos/.test(tarjeta), tarjeta);
await pg.click('#stAviso [data-ag-cierra]').catch(() => {});
await cabe('la ficha de una pieza');

/* ===== 4. La ficha de un kit ===== */
await pg.goto(BASE + '/pedido/#/k/k-completo');
await pg.waitForSelector('.st-incluye', { timeout: 4000 });
const piezas = await pg.$$eval('.st-pieza strong', s => s.map(x => x.textContent));
revisa('el kit pide una talla por UNIDAD: dos shorts son dos', piezas.filter(x => /^Short/.test(x)).length === 2, JSON.stringify(piezas));
revisa('la pieza de talla única no pide nada', (await pg.$$('.st-pieza')).length === 5 && /Talla Universal/.test(await pg.innerText('.st-incluye')));
await pg.click('#stAgregar');
revisa('sin decir para quién es, no se agrega', /adulto o para niño/.test(await pg.innerText('.st-motivo')), await pg.innerText('.st-motivo'));
await pg.click('[data-tier="Adulto"]');
revisa('el precio cambia al de adulto', /\$3,500/.test(await pg.innerText('.st-pdp-precio')));
await pg.click('#stAgregar');
revisa('falta una talla: se marca esa pieza', (await pg.$('.st-pieza.falta')) !== null && /Elige la talla de/.test(await pg.innerText('.st-motivo')));
// Guía de tallas y una talla para todo el kit (25/10/2026).
revisa('[guía] junto a las tallas del kit sale "¿Qué talla es?"', await pg.isVisible('.st-incluye-cab [data-guia], [data-guia]'));
await pg.click('[data-guia] >> nth=0');
await pg.waitForSelector('#stGuia', { timeout: 3000 });
const guia = await pg.innerText('#stGuia');
if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/tienda-guia-tallas.png` });
revisa('[guía] con el kit de adulto enseña la tabla de adulto, cómo medir y el consejo', /Adulto/.test(guia) && /XXL/.test(guia) && /axila a axila/.test(guia) && /no tiene cambio/.test(guia) && !/años/.test(guia), guia.slice(0, 300));
await pg.click('#stGuia [data-guia-cerrar] >> nth=0');
revisa('[guía] se cierra', (await pg.$('#stGuia')) === null);
await pg.click('[data-kit-talla="M"]');
if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/tienda-kit-una-talla.png`, fullPage: true });
const conM = await pg.$$eval('.st-pieza .st-pieza-cab span', s => s.map(x => x.textContent.trim()));
revisa('[kit] una talla para todo: todas las piezas quedan en M y plegadas', conM.filter(t => t === 'Talla M').length === 3 && (await pg.$$('.st-pieza.plegada')).length === 3 && conM.filter(t => t === 'Talla Universal').length === 2 && (await pg.$$('[data-pieza-talla]')).length === 0, JSON.stringify(conM));
await pg.click('.st-pieza.plegada >> nth=0 >> [data-pieza-abre]');
revisa('[kit] "Cambiar" abre sólo esa pieza', (await pg.$$('.st-pieza.plegada')).length === 2 && (await pg.$$('[data-pieza-talla]')).length > 0);
for (let i = 0; i < 5; i++) {
  const b = await pg.$(`.st-pieza:nth-child(${i + 1}) [data-pieza-talla="M"]`);
  if (b) await b.click();
}
await pg.fill('[data-campo="nombre"]', 'MAURICIO');
await pg.fill('[data-campo="numero"]', '10');
revisa('el kit también enseña la vista previa', (await mock('nombre')).txt === 'MAURICIO' && (await mock('numero')).txt === '10');
await cabe('la ficha del kit');
await pg.click('#stAgregar');
revisa('el kit completo se agrega', (await badge()) === '3', await badge());

/* ===== 5. El pedido: un solo envío ===== */
await pg.goto(BASE + '/pedido/#/');
await pg.waitForSelector('#carritoBar', { timeout: 4000 });
revisa('en la tienda, la barra dice el total', /\$4,898/.test(await pg.innerText('#carritoBar')), await pg.innerText('#carritoBar'));
await pg.click('#verCarrito');
// La barra abre la bolsita (27/10/2026); de ahí, "Ir a pagar".
await pg.waitForSelector('#stMini [data-mini-pagar]', { timeout: 3000 });
revisa('[bolsita] la barra abre el pedido ahí mismo, con el total', /Ir a pagar · \$4,898/.test(await pg.innerText('#stMini')));
await pg.click('#stMini [data-mini-pagar]');
await pg.waitForSelector('#orderForm', { timeout: 5000 });
const renglones = await pg.$$eval('#resumenCarrito .fam-mov', e => e.length);
revisa('el pedido trae los dos renglones', renglones === 2, String(renglones));
await cabe('el pedido');
// ¿Le agregas algo más? (25/10/2026)
const extras = await pg.$$eval('#stExtras [data-extra]', e => e.map(x => x.dataset.extra));
revisa('[extra] antes de pagar sugiere lo de la tienda que no va: gorra primero, jersey al final; nada de lo que ya va', JSON.stringify(extras) === '["p-gorra","p-hoodie","p-black"]', JSON.stringify(extras));
// Un solo camino (27/10/2026): el jersey abre el mismo panel que la playera,
// con talla, nombre, número y manga, sin salir del pedido.
await pg.click('#stExtras [data-extra="p-black"] [data-extra-agrega]');
await pg.waitForSelector('#stTallaRapida [data-tr-campo="nombre"]', { timeout: 3000 });
revisa('[extra] el jersey abre el mismo panel, con nombre y número', /Arma tu jersey/.test(await pg.innerText('#stTallaRapida')) && (await pg.$('#stTallaRapida [data-tr-manga="larga"]')) !== null);
await pg.click('#stTallaRapida [data-tr-agrega]');
revisa('[extra] sin talla no agrega y lo dice', /Elige la talla/.test(await pg.innerText('#stTallaRapida .st-motivo')));
await pg.click('#stTallaRapida [data-tr-cerrar]');
if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/tienda-agrega-algo-mas.png`, fullPage: true });
await pg.click('#stExtras [data-extra="p-gorra"] [data-extra-agrega]');
revisa('[extra] un toque y va en el pedido', /The Tanner Cap/.test(await pg.innerText('#resumenCarrito')) && /\$5,448/.test(await pg.innerText('.carrito-total')) && !(await pg.$('#stExtras [data-extra="p-gorra"]')), await pg.innerText('.carrito-total'));
revisa('[extra] todas las tarjetas del carrusel miden lo mismo', await pg.$$eval('#stExtras .st-extra-card', c => new Set(c.map(x => Math.round(x.getBoundingClientRect().height))).size === 1));
revisa('[extra] lo que tiene tallas dice "Elegir talla"', /Elegir talla/.test(await pg.innerText('#stExtras [data-extra="p-hoodie"] [data-extra-agrega]')));
await pg.click('#stExtras [data-extra="p-hoodie"] [data-extra-agrega]');
await pg.waitForSelector('#stTallaRapida [data-talla-rapida="M"]', { timeout: 3000 });
revisa('[extra] abre el panel de tallas y todavía no agrega', !/Hoodie/.test(await pg.innerText('#resumenCarrito')));
await pg.click('#stTallaRapida [data-talla-rapida="M"]');
revisa('[extra] la talla elegida se marca y el botón dice el precio', /Agregar · \$999/.test(await pg.innerText('#stTallaRapida [data-tr-agrega]')));
await pg.click('#stTallaRapida [data-tr-agrega]');
await pg.waitForTimeout(150);
revisa('[extra] con la talla elegida, se agrega', /Hoodie/.test(await pg.innerText('#resumenCarrito')) && /\$6,447/.test(await pg.innerText('.carrito-total')), await pg.innerText('.carrito-total'));
// Para qué Tanner es (29/10/2026, h52): obligatorio, con nombre y apellido.
revisa('[tanner] pregunta para qué Tanner es, antes de tus datos', /¿Para qué Tanner es\?/.test(await pg.textContent('#stTannerCard')) && await pg.isVisible('#tannerNombre'));
// Sin cuenta la tienda nunca enseña nombres de Tanners (son menores): invita a entrar para que el suyo salga solo (13/11/2026).
revisa('[tanner] sin cuenta invita a entrar con la de familia, y regresa a la tienda', await pg.isVisible('.st-entra-familia') && /^\/familias\/\?volver=%2F/.test(await pg.getAttribute('.st-entra-familia', 'href')));
await pg.fill('#customerName', 'Ana Ávila');
await pg.fill('#customerPhone', '4771234567');
await pg.check('#orderDataConsent');
await pg.fill('#tannerNombre', 'Leo');
await pg.click('#submitOrder');
await pg.waitForTimeout(300);
revisa('[tanner] sin nombre y apellido, NO se manda', !llamadas.some(c => c.n === 'v2_public_cart_order') && /nombre y apellido del Tanner/.test(await pg.textContent('#formMessage')));
await pg.click('[data-para="no_tanner"]');
revisa('[tanner] "No es para un Tanner" esconde el nombre', !(await pg.isVisible('#tannerNombre')) && (await pg.getAttribute('[data-para="no_tanner"]', 'aria-checked')) === 'true');
await pg.click('[data-para="tanner"]');
await pg.uncheck('#orderDataConsent');
await pg.fill('#tannerNombre', 'Leo Ávila');
await pg.fill('#tannerCategoria', 'T10');
await pg.click('#submitOrder');
await pg.waitForTimeout(300);
revisa('6. sin autorizar el tratamiento de datos, NO se manda', !llamadas.some(c => c.n === 'v2_public_cart_order'));
await pg.check('#orderDataConsent');
// Una sola casilla (11/11/2026): privacidad y los 30 días para recoger juntos.
revisa('una sola casilla con el aviso y los 30 días para recoger', (await pg.$$('.st-acepto .st-check')).length === 1 && /30 días/.test(await pg.textContent('.st-acepto')));
revisa('dice a qué viernes entra el pedido', /Pide antes de .*viernes/.test(await pg.textContent('#content')));
// Pagar al confirmar (11/11/2026): con pago en línea se elige antes; tarjeta viene marcada.
revisa('[como paga] pregunta cómo pagas, con tarjeta marcada y "Confirmar y pagar"', (await pg.getAttribute('[data-como-paga="linea"]', 'aria-checked')) === 'true' && /^Confirmar y pagar · /.test(await pg.innerText('#submitOrder')));
await pg.click('[data-como-paga="despues"]');
revisa('[como paga] con transferencia el botón dice "Confirmar pedido"', /^Confirmar pedido · /.test(await pg.innerText('#submitOrder')) && /CLABE/.test(await pg.textContent('#stCoSeguro')));
await pg.click('#submitOrder');
await pg.waitForTimeout(600);
const envios = llamadas.filter(c => c.n === 'v2_public_cart_order');
revisa('y el pedido guarda que aceptó el plazo', envios[0]?.p?.consent?.pickupAccepted === true && envios[0]?.p?.consent?.pickupDays === 30, JSON.stringify(envios[0]?.p?.consent));
revisa('todo va en UNA llamada', envios.length === 1, JSON.stringify(llamadas.map(c => c.n)));
revisa('[tanner] el pedido lleva para qué Tanner es', JSON.stringify(envios[0]?.p?.tanner) === JSON.stringify({ tipo:'tanner', nombre:'Leo Ávila', categoria:'T10' }), JSON.stringify(envios[0]?.p?.tanner));
const items = envios[0]?.p?.items || [];
const kit = items.find(x => x.kind === 'bundle'), pieza = items.find(x => x.kind === 'product');
revisa('el kit va con su tipo y sus 5 piezas con talla', kit?.bundleId === 'k-completo' && kit?.tier === 'Adulto'
  && kit?.pieces?.length === 5 && kit.pieces.every(p => p.productId && p.talla), JSON.stringify(kit));
revisa('los dos shorts van como dos piezas', kit?.pieces?.filter(p => p.productId === 'p-short').length === 2);
revisa('con el nombre y número del kit', kit?.personalizationName === 'MAURICIO' && kit?.number === '10', JSON.stringify(kit && [kit.personalizationName, kit.number]));
revisa('la pieza va con cantidad, talla, nombre y número', pieza?.productId === 'p-jersey' && pieza?.quantity === 2
  && pieza?.talla === '10' && pieza?.personalizationName === 'LEO' && pieza?.number === '7', JSON.stringify(pieza));
revisa('con el consentimiento y su versión', envios[0]?.p?.consent?.dataAccepted === true && !!envios[0]?.p?.consent?.privacyNoticeVersion);
const final = await pg.textContent('#content').catch(() => '');
revisa('se confirma con su folio y cómo pagar', /PED-QA-1/.test(final) && /167210000079567650/.test(final));
if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/tienda-pago.png`, fullPage: true });
revisa('el pago no habla de comisiones y se copian CLABE y referencia', !/comisi/i.test(final) && (await pg.$$('#content [data-copiar]')).length === 2, final.slice(0, 400));
revisa('y el carrito queda vacío', (await badge()) === '0');
// Pago en línea (28/10/2026, h50): si el club cobra en línea, primero "Pagar ahora".
revisa('[en línea] arriba sale "Pagar $4,898" y la transferencia queda como otra opción', /Pagar \$4,898/.test(await pg.textContent('#pagarEnLinea').catch(() => '')) && /O por transferencia/.test(final), final.slice(0, 300));
await pg.click('#pagarEnLinea');
await pg.waitForURL(/\/qa-mp\/checkout/, { timeout:4000 }).catch(() => {});
const fn = llamadas.filter(c => c.n === 'fn:pago-en-linea');
revisa('[en línea] abre Mercado Pago con el pedido y su folio', /\/qa-mp\/checkout/.test(pg.url()) && fn[0]?.p?.action === 'crear' && fn[0]?.p?.orderId === 'o-qa' && fn[0]?.p?.folio === 'PED-QA-1', JSON.stringify(fn));
await pg.goto(BASE + '/pedido/?pago=PED-QA-1&estado=fallo&collection_status=rejected&i=11111111-1111-4111-8111-111111111111');
await pg.waitForSelector('.success', { timeout:6000 });
await pg.waitForSelector('#pagarEnLinea', { timeout:12000 }).catch(() => {});
revisa('[en línea] si el pago no pasó, lo dice y deja reintentar con el mismo pedido', /El pago no se completó/.test(await pg.textContent('.success')) && /Intentar otra vez · \$4,898/.test(await pg.textContent('#pagarEnLinea').catch(() => '')));
revisa('[en línea] la barra queda limpia, sin los datos de Mercado Pago', await pg.evaluate(() => !/pago=|collection_status/.test(location.search)), await pg.evaluate(() => location.href));
await pg.click('#pagarEnLinea');
await pg.waitForURL(/\/qa-mp\/checkout/, { timeout:4000 }).catch(() => {});
const fn2 = llamadas.filter(c => c.n === 'fn:pago-en-linea');
revisa('[en línea] el reintento manda el mismo pedido', fn2.length === 2 && fn2[1]?.p?.orderId === 'o-qa' && fn2[1]?.p?.folio === 'PED-QA-1', JSON.stringify(fn2));
// h113: si el pedido no trae correo, se pide junto al botón y se recuerda.
await pg.goto(BASE + '/pedido/?pago=PED-QA-1&estado=fallo&i=11111111-1111-4111-8111-111111111111');
await pg.waitForSelector('#pagarEnLinea', { timeout:6000 });
await pg.evaluate(() => { sessionStorage.setItem('qa.pideCorreo', '1'); localStorage.removeItem('tanneros.correoPago'); });
await pg.click('#pagarEnLinea');
await pg.waitForSelector('#pagoCorreo', { timeout:4000 }).catch(() => {});
revisa('[en línea] sin correo, lo pide junto al botón', !!(await pg.$('#pagoCorreo')) && /Seguir a Mercado Pago/.test(await pg.textContent('#pagarEnLinea')) && /pide un correo/.test(await pg.textContent('#pagoLineaMsg')));
await pg.fill('#pagoCorreo', 'papa.tanner@gmail.com');
await pg.click('#pagarEnLinea');
await pg.waitForURL(/\/qa-mp\/checkout/, { timeout:4000 }).catch(() => {});
const fn3 = llamadas.filter(c => c.n === 'fn:pago-en-linea');
revisa('[en línea] y sigue a Mercado Pago con ese correo (recordado)', /\/qa-mp\/checkout/.test(pg.url()) && fn3[fn3.length - 1]?.p?.email === 'papa.tanner@gmail.com'
  && await pg.evaluate(() => localStorage.getItem('tanneros.correoPago')) === 'papa.tanner@gmail.com', JSON.stringify(fn3.slice(-2)));
await pg.evaluate(() => sessionStorage.removeItem('qa.pideCorreo'));
// h115: alguien escribe ?estado=ok a mano, pero el servidor dice que no se ha pagado.
await pg.evaluate(() => sessionStorage.setItem('qa.estado', 'pendiente'));
await pg.goto(BASE + '/pedido/?pago=PED-QA-1&estado=ok&i=11111111-1111-4111-8111-111111111111');
await pg.waitForFunction(() => /en proceso|Recibido|completó/i.test(document.querySelector('.success h2')?.textContent || ''), null, { timeout:12000 }).catch(() => {});
revisa('[blindaje] ?estado=ok falso NO enseña "¡Pago recibido!"', !/¡Pago recibido!/.test(await pg.textContent('.success')) && /en proceso/.test(await pg.textContent('.success')), await pg.textContent('.success'));
await pg.goto(BASE + '/pedido/?pago=PED-QA-1&estado=ok');
await pg.waitForFunction(() => !/Confirmando/.test(document.querySelector('.success h2')?.textContent || ''), null, { timeout:12000 }).catch(() => {});
revisa('[blindaje] sin id del intento tampoco se cree la URL', !/¡Pago recibido!/.test(await pg.textContent('.success')));
await pg.evaluate(() => sessionStorage.setItem('qa.estado', 'ok'));
await pg.goto(BASE + '/pedido/?pago=PED-QA-1&estado=ok&i=11111111-1111-4111-8111-111111111111');
await pg.waitForFunction(() => !/Confirmando/.test(document.querySelector('.success h2')?.textContent || ''), null, { timeout:12000 }).catch(() => {});
revisa('[en línea] pagado (lo confirma el servidor): "¡Pago recibido!" sin pedir comprobante', /¡Pago recibido!/.test(await pg.textContent('.success')) && !(await pg.$('#pagarEnLinea')));
await pg.evaluate(() => sessionStorage.removeItem('qa.estado'));

/* ===== 7. Quitar renglones ===== */
await pg.goto(BASE + '/pedido/#/p/p-black');
await pg.waitForSelector('[data-talla="M"]');
// Prueba social (21/12/2026, h137): la etiqueta y lo que se ha vendido, sin cifras inventadas.
revisa('[social] la ficha dice "Lo más pedido" y "Ya lo usan +100 Tanners"', /Lo más pedido/i.test(await pg.innerText('.st-social')) && /Ya lo usan \+100 Tanners/.test(await pg.innerText('.st-social')), await pg.innerText('.st-pdp-info'));
if (process.env.SHOTS) { await pg.evaluate(() => scrollTo(0, 0)); await pg.screenshot({ path: `${process.env.SHOTS}/tienda-prueba-social.png` }); }
// Varias fotos (14/10/2026): se deslizan, con puntitos, y no se pierde la que se veía al repintar.
revisa('[galería] con 3 fotos la ficha se desliza con 3 puntitos', (await pg.$$('.st-galeria-foto')).length === 3 && (await pg.$$('.st-puntos button')).length === 3);
await pg.click('.st-puntos button >> nth=2');
await pg.waitForTimeout(700);
revisa('[galería] tocar un puntito lleva a esa foto', (await pg.getAttribute('.st-puntos button >> nth=2', 'aria-current')) === 'true');
// Manga larga (14/10/2026): la vista previa le extiende la manga hasta el puño.
await pg.click('[data-manga="larga"]');
if (process.env.QA_FOTO) await pg.locator('.st-galeria').screenshot({ path: process.env.QA_FOTO.replace(/\.png$/, '-galeria.png') });
revisa('[manga] con manga larga la playera la enseña larga', (await pg.$('#stMockup [data-mockup="manga-larga"]')) !== null);
revisa('[galería] y la galería sigue en la foto 3 tras repintar', (await pg.getAttribute('.st-puntos button >> nth=2', 'aria-current')) === 'true');
await pg.click('[data-manga="corta"]');
revisa('[manga] y corta otra vez', (await pg.$('#stMockup [data-mockup="manga-larga"]')) === null);
await pg.click('[data-talla="M"]'); await pg.click('#stAgregar');
revisa('la Black Edition se ve negra', (await pg.getAttribute('#stMockup svg path', 'fill').catch(() => null)) === '#1F1A19');
await pg.goto(BASE + '/pedido/#/p/p-calceta');
await pg.waitForSelector('#stAgregar');
revisa('[social] una pieza sin ventas ni etiqueta no enseña nada', !(await pg.$('.st-social')));
revisa('lo que no se personaliza no enseña playera', (await pg.$('#stMockup')) === null);
revisa('la pieza de talla única no pide talla', /Talla Universal/.test(await pg.innerText('.st-pdp')));
await pg.click('#stAgregar');
await pg.goto(BASE + '/pedido/#/pedido');
await pg.waitForSelector('#orderForm', { timeout: 5000 });
await pg.fill('#tannerNombre', 'Leo Ávila');
await pg.fill('#customerName', 'Ana Ávila');
await pg.click('#resumenCarrito [data-quita]');
revisa('quitar un renglón deja el otro', (await pg.$$('#resumenCarrito .fam-mov')).length === 1);
revisa('y no borra lo que ya se escribió', (await pg.inputValue('#customerName')) === 'Ana Ávila');
await pg.click('#resumenCarrito [data-quita]');
await pg.waitForTimeout(300);
revisa('con el carrito vacío se regresa a la tienda', (await pg.$('#orderForm')) === null && (await pg.$('.st-card')) !== null);
// Comprar ahora (11/11/2026): agrega y se va directo a pagar, sin el aviso.
await pg.goto(BASE + '/pedido/#/p/p-calceta');
await pg.waitForSelector('#stComprarYa');
await pg.click('#stComprarYa');
await pg.waitForSelector('#orderForm', { timeout: 5000 }).catch(() => {});
revisa('"Comprar ahora" lleva directo a pagar con la pieza', (await pg.evaluate(() => location.hash)) === '#/pedido' && (await pg.$$('#resumenCarrito .fam-mov')).length === 1);

/* ===== Kit Dúo (14/10/2026): "2 jerseys, los que quieras, + short" ===== */
{
  const OFERTA2 = { recargoMangaLarga: 50, products: OFERTA.products.map(p => p.id === 'p-black' ? { ...p, priceKid: 599 } : p), bundles: [{ id:'k-duo', name:'Kit Dúo', priceAdult:1500, priceKid:1299, available:true, components:[
    { productId:'p-short', name:'Short', sizes:TALLAS, qty:1, pool:null },
    { productId:'p-jersey', name:'Jersey "Wet Blue" - Home Edition', sizes:TALLAS, qty:2, pool:['p-jersey','p-black'], poolName:'Jersey a elegir' }] }] };
  const p2 = await nav.newPage({ viewport:{ width:390, height:844 } });
  p2.on('pageerror', e => errs.push('duo: ' + e.message));
  await p2.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p2.route('**/vendor/libphonenumber-js.mjs*', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function AsYouType(){return{input:v=>v}} export function getCountries(){return["MX"]} export function getCountryCallingCode(){return "52"} export function parsePhoneNumberFromString(v){return{isValid:()=>true,formatInternational:()=>v,number:v}}' }));
  await p2.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:`
    export function createClient(){return{
      auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
      storage:{from:()=>({createSignedUrls:async(ps)=>({data:ps.map(p=>({path:p,signedUrl:'/qa-foto/x'})),error:null})})},
      rpc:async(n,p={})=>{
        if(n==='v2_public_offerings')return{data:${JSON.stringify(OFERTA2)},error:null};
        if(n==='v2_public_payment_info')return{data:${JSON.stringify(PAGO)},error:null};
        if(n==='v2_public_context')return{data:{organizationId:'org-qa',brand:'Tannery City'},error:null};
        return {data:null,error:null};}};}` }));
  await p2.goto(BASE + '/pedido/#/k/k-duo');
  await p2.waitForSelector('.st-pieza', { timeout:5000 });
  revisa('[dúo] la ficha pide el short y 2 jerseys a elegir', (await p2.$$('.st-pieza')).length === 3 && (await p2.$$('.st-pieza.elige')).length === 2);
  revisa('[dúo] cada espacio enseña sólo las opciones del kit', JSON.stringify(await p2.$$eval('.st-pieza.elige >> nth=0', x => [...x[0].querySelectorAll('[data-pieza-elige]')].map(b => b.textContent))) === '["Wet Blue","Black"]');
  await p2.click('[data-tier="Niño"]');
  await p2.click('[data-ranura="p-short#0"] [data-pieza-talla="12"]');
  await p2.click('#stAgregar');
  revisa('[dúo] sin elegir el jersey no se agrega y dice qué falta', /Elige jersey a elegir/i.test(await p2.innerText('.st-motivo')), await p2.innerText('.st-motivo'));
  await p2.click('.st-pieza.elige >> nth=0 >> [data-pieza-elige="p-black"]');
  await p2.click('.st-pieza.elige >> nth=0 >> [data-pieza-elige="p-jersey"]');
  revisa('[dúo] elegido el jersey, salen sus tallas', (await p2.$$('[data-ranura="elige1#0"] [data-pieza-talla]')).length === 12 && /Black/.test(await p2.textContent('[data-ranura="elige1#0"] strong')));
  for (const r of ['elige1#0', 'elige1#1']) await p2.click(`[data-ranura="${r}"] [data-pieza-talla="12"]`);
  // Manga por jersey con cargo (14/10/2026).
  revisa('[manga] cada jersey del kit trae su manga, con "+$50" en larga', (await p2.$$('[data-ranura="elige1#0"] [data-pieza-manga]')).length === 2 && /Larga\s*\+\$50/.test(await p2.textContent('[data-ranura="elige1#0"] [data-pieza-manga="larga"]')) && (await p2.$('[data-ranura="p-short#0"] [data-pieza-manga]')) === null);
  await p2.click('[data-ranura="elige1#0"] [data-pieza-manga="larga"]');
  revisa('[manga] el precio del kit sube $50 y lo dice', /\$1,349(?!\.\d)/.test(await p2.textContent('#stAgregar')) && /1 manga larga \+\$50/.test(await p2.textContent('#stExtrasKit')), await p2.textContent('#stAgregar'));
  revisa('[manga] la manga general del kit ya no sale', (await p2.$('.st-manga-tit')) === null);
  // La espalda de cada jersey elegido, con su diseño y su manga (14/10/2026).
  const espaldas = await p2.$$eval('#stMockup .st-mockup-uno', xs => xs.map(x => [x.querySelector('span').firstChild.textContent, !!x.querySelector('[data-mockup="manga-larga"]')]));
  revisa('[vista] una playera por jersey elegido: Black de manga larga y Wet Blue corta', JSON.stringify(espaldas) === '[["Black",true],["Wet Blue",false]]', JSON.stringify(espaldas));
  revisa('[vista] cada una con su diseño (Black negro)', (await p2.getAttribute('#stMockup .st-mockup-uno >> nth=0 >> svg path >> nth=1', 'fill').catch(() => '')) === '#1F1A19' || /#1F1A19/.test(await p2.innerHTML('#stMockup .st-mockup-uno >> nth=0')));
  await p2.fill('[data-campo="nombre"]', 'MICHEL');
  revisa('[vista] el nombre se escribe en las dos', (await p2.$$eval('#stMockup [data-mockup="nombre"]', xs => xs.map(x => x.textContent))).join() === 'MICHEL,MICHEL');
  if (process.env.QA_FOTO) await p2.locator('#stMockup').screenshot({ path: process.env.QA_FOTO.replace(/\.png$/, '-espaldas.png') });
  if (process.env.QA_FOTO) await p2.locator('.st-incluye').screenshot({ path: process.env.QA_FOTO.replace(/\.png$/, '-duo.png') });
  await p2.click('#stAgregar');
  await p2.waitForTimeout(300);
  revisa('[dúo] se agrega al pedido', (await p2.$eval('#stCarritoN', b => b.hidden ? '0' : b.textContent)) === '1');
  await p2.goto(BASE + '/pedido/#/pedido');
  await p2.waitForSelector('#resumenCarrito', { timeout:4000 }).catch(() => {});
  const resumenDuo = (await p2.textContent('#resumenCarrito').catch(() => '')).replace(/\s+/g, ' ');
  revisa('[dúo] con el Black, el Wet Blue y el short, a precio Niño', /Kit Dúo/.test(resumenDuo) && /1,349/.test(resumenDuo) && /Black 12 manga larga/.test(resumenDuo) && /Black/.test(resumenDuo) && /Wet Blue/.test(resumenDuo) && /Short/.test(resumenDuo), resumenDuo);
  // Precio de niño (14/10/2026): el Black cuesta $599 en tallas de niño.
  await p2.goto(BASE + '/pedido/#/c/jersey');
  await p2.waitForSelector('[data-prod="p-black"]', { timeout:4000 });
  revisa('[niño] la tarjeta dice "Desde $599"', /Desde\s*\$599/.test(await p2.textContent('[data-prod="p-black"] .st-precio')), await p2.textContent('[data-prod="p-black"] .st-precio'));
  await p2.goto(BASE + '/pedido/#/p/p-black');
  await p2.waitForSelector('[data-talla="12"]', { timeout:4000 });
  revisa('[niño] la ficha dice los dos precios', /Niño \(6 a 16\) \$599(?!\.\d) · Adulto \$799(?!\.\d)/.test(await p2.textContent('.st-precios-nino')));
  await p2.click('[data-talla="12"]');
  revisa('[niño] talla 12 cobra $599', /\$599(?!\.\d)/.test(await p2.textContent('#stAgregar')) && /\$599/.test(await p2.textContent('.st-pdp-precio')));
  await p2.click('[data-talla="M"]');
  revisa('[niño] talla M cobra $799', /\$799(?!\.\d)/.test(await p2.textContent('#stAgregar')));
  await p2.close();
}

/* ===== Varias tallas a la vez y "Agregar otro" (18/10/2026) =====
   "Se meten a pedir la Japanese y dicen, yo quiero una chica y una grande." */
{
  const p3 = await nav.newPage({ viewport:{ width:390, height:844 } });
  p3.on('pageerror', e => errs.push('varias: ' + e.message));
  await p3.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p3.route('**/vendor/libphonenumber-js.mjs*', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function AsYouType(){return{input:v=>v}} export function getCountries(){return["MX"]} export function getCountryCallingCode(){return "52"} export function parsePhoneNumberFromString(v){return{isValid:()=>true,formatInternational:()=>v,number:v}}' }));
  await p3.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:`
    export function createClient(){return{
      auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
      storage:{from:()=>({createSignedUrls:async(ps)=>({data:ps.map(p=>({path:p,signedUrl:'/qa-foto/x'})),error:null})})},
      rpc:async(n,p={})=>{
        if(n==='v2_public_offerings')return{data:${JSON.stringify(OFERTA)},error:null};
        if(n==='v2_public_payment_info')return{data:${JSON.stringify(PAGO)},error:null};
        if(n==='v2_public_context')return{data:{organizationId:'org-qa',brand:'Tannery City'},error:null};
        return {data:null,error:null};}};}` }));
  const n3 = () => p3.$eval('#stCarritoN', b => b.hidden ? '0' : b.textContent);
  await p3.goto(BASE + '/pedido/#/p/p-short');
  await p3.waitForSelector('[data-talla="S"]', { timeout:5000 });
  revisa('[varias] una pieza sin estampado dice "Elige una o varias" y no pide cantidad aparte', /Elige una o varias/.test(await p3.textContent('#stBloqueTalla')) && (await p3.$('[data-cantidad]')) === null);
  await p3.click('#stAgregar');
  revisa('[varias] sin talla no se agrega', /Elige al menos una talla/.test(await p3.innerText('.st-motivo')) && (await n3()) === '0');
  await p3.click('[data-talla="S"]'); await p3.click('[data-talla="L"]');
  await p3.click('[data-varia="L"] [data-varia-cant="1"]');
  if (process.env.QA_FOTO_VARIAS) await p3.locator('#stBloqueTalla').screenshot({ path: process.env.QA_FOTO_VARIAS });
  revisa('[varias] dos tallas marcadas, una fila por talla', (await p3.$$('.st-varias li')).length === 2 && (await p3.getAttribute('[data-talla="S"]', 'aria-pressed')) === 'true');
  revisa('[varias] la L dice ×2 y el botón suma 3 piezas', /×2/.test(await p3.textContent('[data-talla="L"]')) && /Agregar 3 piezas · \$1,050(?!\.\d)/.test(await p3.innerText('#stAgregar')), await p3.innerText('#stAgregar'));
  await p3.click('[data-talla="S"]');
  revisa('[varias] tocar otra vez una talla la quita', (await p3.$$('.st-varias li')).length === 1 && /Agregar 2 piezas · \$700(?!\.\d)/.test(await p3.innerText('#stAgregar')));
  await p3.click('[data-talla="S"]');
  await p3.click('#stAgregar');
  revisa('[varias] se agregan las 3 piezas de un toque', (await n3()) === '3', await n3());
  revisa('[otro] la tarjeta dice qué se agregó', /3 piezas · S, 2 L/.test(await p3.textContent('#stAviso .st-ag')), await p3.textContent('#stAviso').catch(() => ''));
  revisa('[varias] y las tallas quedan limpias para otra', (await p3.$$('.st-varias li')).length === 0);
  await p3.goto(BASE + '/pedido/#/pedido');
  await p3.waitForSelector('#resumenCarrito', { timeout:4000 }).catch(() => {});
  const res3 = (await p3.textContent('#resumenCarrito').catch(() => '')).replace(/\s+/g, ' ');
  revisa('[varias] el pedido trae un renglón por talla', /Short/.test(res3) && /\$1,050/.test(res3), res3);
  // "Agregar otro" después de un jersey personalizado: el del hermano.
  await p3.goto(BASE + '/pedido/#/p/p-jersey');
  await p3.waitForSelector('[data-talla="10"]', { timeout:4000 });
  revisa('[varias] el jersey personalizable sigue con una talla a la vez', (await p3.$('[data-cantidad]')) !== null && (await p3.$('.st-varias')) === null);
  await p3.click('[data-talla="10"]');
  await p3.fill('[data-campo="nombre"]', 'LEO'); await p3.fill('[data-campo="numero"]', '7');
  await p3.click('#stAgregar');
  revisa('[otro] el jersey agregado se dice con nombre y talla', /LEO 7 · talla 10/.test(await p3.textContent('#stAviso .st-ag')), await p3.textContent('#stAviso').catch(() => ''));
  if (process.env.QA_FOTO_VARIAS) await p3.locator('#stAviso').screenshot({ path: process.env.QA_FOTO_VARIAS.replace(/\.png$/, '-otro.png') });
  await p3.click('#stAviso [data-otro]');
  revisa('[otro] "Agregar otro" cierra la tarjeta y deja la ficha lista para el siguiente', (await p3.isHidden('#stAviso')) && (await p3.inputValue('[data-campo="nombre"]')) === '');
  revisa('[varias] nada se sale a 390px', await p3.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  // Agregar desde el listado (22/12/2026): "no hay botón para agregar al pedido desde este menú".
  await p3.goto(BASE + '/pedido/#/c/socks');
  await p3.waitForSelector('[data-agrega-rapido="p-calceta"]', { timeout:5000 });
  const antes = Number(await n3());
  await p3.click('[data-agrega-rapido="p-calceta"]');
  await p3.waitForTimeout(200);
  revisa('[listado] talla única entra directo, sin abrir la ficha', Number(await n3()) === antes + 1 && /#\/c\/socks/.test(p3.url()) && /Par de calcetas/.test(await p3.textContent('#stAviso')), p3.url());
  await p3.goto(BASE + '/pedido/#/c/shorts');
  await p3.waitForSelector('[data-agrega-rapido="p-short"]', { timeout:5000 });
  if (process.env.SHOTS) await p3.locator('.st-card:has([data-agrega-rapido="p-short"])').screenshot({ path: `${process.env.SHOTS}/tienda-tarjeta-agregar.png` });
  await p3.click('[data-agrega-rapido="p-short"]');
  await p3.waitForSelector('#stTallaRapida', { timeout:3000 });
  revisa('[listado] con tallas sale el panel para elegirla, sin salir del listado', /Elige la talla/.test(await p3.textContent('#stTallaRapida')) && /#\/c\/shorts/.test(p3.url()));
  await p3.click('#stTallaRapida [data-tr-agrega]');
  revisa('[listado] sin talla no se agrega', /Elige la talla/.test(await p3.textContent('#stTallaRapida .st-motivo')) && Number(await n3()) === antes + 1);
  await p3.click('#stTallaRapida [data-talla-rapida="M"]');
  await p3.click('#stTallaRapida [data-tr-agrega]');
  await p3.waitForTimeout(200);
  revisa('[listado] eligiendo talla entra al pedido y se dice cuál', !(await p3.$('#stTallaRapida')) && Number(await n3()) === antes + 2 && /talla M/.test(await p3.textContent('#stAviso')), await p3.textContent('#stAviso'));
  revisa('[listado] la barra del pedido se actualiza', /artículos en tu pedido/.test(await p3.textContent('#carritoBar').catch(() => '')));
  if (process.env.SHOTS) await p3.screenshot({ path: `${process.env.SHOTS}/tienda-agregar-listado.png` });
  await p3.close();
}

/* ===== Banners y franja (28/10/2026, h49): "como adidas, Puma, Nike" ===== */
{
  const BANNERS = { franja: { id:'f1', title:'Nombre y número GRATIS con el código TANNER', ctaLabel:'Ver gorras', targetKind:'categoria', targetValue:'gorras' },
    banners: [
      { id:'b1', title:'Black Edition ya llegó', subtitle:'La que todos quieren.', ctaLabel:'Comprar', targetKind:'producto', targetValue:'p-black', imagePath:'org/banners/b1/movil.webp', imageDesktopPath:null, bucket:'tanneros-private' },
      { id:'b2', title:'Arma tu kit', subtitle:null, ctaLabel:null, targetKind:'producto', targetValue:'p-ya-no-existe', imagePath:'org/banners/b2/movil.webp', imageDesktopPath:'org/banners/b2/compu.webp', bucket:'tanneros-private' },
      { id:'b3', title:'Sin foto', targetKind:'tienda', imagePath:null }] };
  const p4 = await nav.newPage({ viewport:{ width:390, height:844 } });
  p4.on('pageerror', e => errs.push('banners: ' + e.message));
  await p4.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p4.route('**/vendor/libphonenumber-js.mjs*', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function AsYouType(){return{input:v=>v}} export function getCountries(){return["MX"]} export function getCountryCallingCode(){return "52"} export function parsePhoneNumberFromString(){return null}' }));
  await p4.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:`
    export function createClient(){return{
      auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
      storage:{from:()=>({createSignedUrls:async(ps)=>({data:ps.map(p=>({path:p,signedUrl:'/qa-foto/'+encodeURIComponent(p)})),error:null})})},
      rpc:async(n,p={})=>{
        if(n==='v2_public_offerings')return{data:${JSON.stringify(OFERTA)},error:null};
        if(n==='v2_public_payment_info')return{data:${JSON.stringify(PAGO)},error:null};
        if(n==='v2_public_context')return{data:{organizationId:'org-qa',brand:'Tannery City'},error:null};
        if(n==='v2_public_store_banners')return{data:${JSON.stringify(BANNERS)},error:null};
        return {data:null,error:null};}};}` }));
  await p4.goto(BASE + '/pedido/', { waitUntil:'networkidle' });
  await p4.waitForSelector('.st-card', { timeout:8000 });
  revisa('[banners] la franja de aviso sale arriba y lleva a gorras', /Nombre y número GRATIS/.test(await p4.textContent('.st-franja').catch(() => '')) && (await p4.getAttribute('.st-franja', 'href')) === '#/c/gorras');
  const bn = await p4.$$eval('.st-bn', els => els.map(e => e.getAttribute('href')));
  revisa('[banners] salen los dos con foto; el que no tiene foto no', bn.length === 2, JSON.stringify(bn));
  revisa('[banners] el primero abre la Black Edition; el de una pieza que ya no existe, la portada', bn[0] === '#/p/p-black' && bn[1] === '#/', JSON.stringify(bn));
  revisa('[banners] título y botón en letra real, encima de la foto', /Black Edition ya llegó/.test(await p4.textContent('.st-bn .st-bn-txt h2')) && /Comprar/.test(await p4.textContent('.st-bn .st-bn-cta')));
  revisa('[banners] puntos: dos, el primero marcado', (await p4.$$('[data-bn-ir]')).length === 2 && (await p4.getAttribute('[data-bn-ir="0"]', 'aria-current')) === 'true');
  await p4.click('[data-bn-ir="1"]');
  await p4.waitForTimeout(900);
  revisa('[banners] tocar el segundo punto pasa al segundo', (await p4.getAttribute('[data-bn-ir="1"]', 'aria-current')) === 'true' && (await p4.$eval('#stBnPista', e => e.scrollLeft)) > 100);
  const alto = await p4.$eval('.st-bn', e => { const r = e.getBoundingClientRect(); return Math.round(r.height / r.width * 100); });
  // Portada que vende (24/12/2026): en el celular la promo va 4:3 para que se vea el catálogo.
  revisa('[banners] en el celular la foto va 4:3', alto >= 72 && alto <= 78, String(alto));
  revisa('[banners] nada se sale a 390px', await p4.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  if (process.env.QA_FOTO_BANNERS) await p4.screenshot({ path: process.env.QA_FOTO_BANNERS });
  if (process.env.SHOTS) { await p4.evaluate(() => scrollTo(0, 0)); await p4.screenshot({ path: `${process.env.SHOTS}/portada-celular.png` }); await p4.screenshot({ path: `${process.env.SHOTS}/portada-completa.png`, fullPage: true }); }
  await p4.goto(BASE + '/pedido/#/c/jersey');
  await p4.waitForTimeout(400);
  revisa('[banners] en una categoría sale la franja pero no el carrusel', (await p4.$('.st-franja')) !== null && (await p4.$('.st-banners')) === null);
  await p4.setViewportSize({ width:1280, height:800 });
  await p4.goto(BASE + '/pedido/#/');
  await p4.waitForSelector('.st-bn', { timeout:4000 });
  const compu = await p4.$$eval('.st-bn', els => els.map(e => ({ sin: e.classList.contains('sin-compu'), grid: getComputedStyle(e).display, r: Math.round(e.getBoundingClientRect().width / e.getBoundingClientRect().height * 10) })));
  revisa('[banners] en compu: a lo ancho (12:5); sin foto de compu, foto a un lado y texto al otro', compu[0].sin && compu[0].grid === 'grid' && !compu[1].sin && compu[1].r === 24, JSON.stringify(compu));
  if (process.env.QA_FOTO_BANNERS) await p4.screenshot({ path: process.env.QA_FOTO_BANNERS.replace(/\.png$/, '-compu.png') });
  if (process.env.SHOTS) await p4.screenshot({ path: `${process.env.SHOTS}/portada-compu.png` });
  await p4.close();
}
/* ===== Ligas fáciles (28/10/2026): /tienda/<nombre> abre la ficha ===== */
await pg.goto(BASE + '/tienda/the-tanner-cap?utm_source=instagram', { waitUntil:'networkidle' });
await pg.waitForSelector('.st-pdp', { timeout:6000 }).catch(() => {});
revisa('[liga] /tienda/the-tanner-cap abre la ficha de la gorra', /The Tanner Cap/.test(await pg.textContent('.st-pdp h1').catch(() => '')), await pg.evaluate(() => location.href));
revisa('[liga] la barra queda en /tienda/ con su utm', await pg.evaluate(() => location.pathname === '/tienda/' && location.search === '?utm_source=instagram' && location.hash === '#/p/p-gorra'), await pg.evaluate(() => location.href));
await pg.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); navigator.clipboard.writeText = async t => { window.__copiado = t; }; });
await pg.click('.st-pdp [data-compartir]');
revisa('[liga] Compartir copia la liga fácil de la pieza', (await pg.evaluate(() => window.__copiado)) === `${BASE}/tienda/the-tanner-cap`, await pg.evaluate(() => window.__copiado));
await pg.goto(BASE + '/tienda/jerseys', { waitUntil:'networkidle' });
await pg.waitForSelector('.st-card', { timeout:6000 });
revisa('[liga] /tienda/jerseys abre la categoría', await pg.evaluate(() => location.hash === '#/c/jersey'));
await pg.goto(BASE + '/tienda/no-existe', { waitUntil:'networkidle' });
await pg.waitForSelector('.st-card', { timeout:6000 });
revisa('[liga] una liga que no existe abre la portada, sin error', await pg.evaluate(() => location.pathname === '/tienda/' && location.hash === '#/'));

/* ===== Compra con tu cuenta (11/11/2026): la familia con sesión ya trae su
   Tanner, su número y sus datos. ===== */
{
  const p4 = await nav.newPage({ viewport:{ width:390, height:844 } });
  p4.on('pageerror', e => errs.push('familia: ' + e.message));
  await p4.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p4.route('**/vendor/libphonenumber-js.mjs*', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function AsYouType(){return{input:v=>v}} export function getCountries(){return["MX"]} export function getCountryCallingCode(){return "52"} export function parsePhoneNumberFromString(v){const d=String(v).replace(/\\D/g,"");return{isValid:()=>d.length>=10,formatInternational:()=>"+52 "+d,number:"+52"+d};}' }));
  await p4.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:`
    export function createClient(){return{
      auth:{getSession:async()=>({data:{session:{user:{id:'u-ana'}}}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
      functions:{invoke:async(n,o)=>{window.__mp=(window.__mp||[]).concat([o.body]);return{data:{url:'/qa-mp/checkout'},error:null};}},
      storage:{from:()=>({createSignedUrls:async(ps)=>({data:ps.map(p=>({path:p,signedUrl:'/qa-foto/x'})),error:null})})},
      rpc:async(n,p={})=>{
        if(n==='v2_public_offerings')return{data:${JSON.stringify(OFERTA)},error:null};
        if(n==='v2_public_payment_info')return{data:${JSON.stringify(PAGO)},error:null};
        if(n==='v2_public_context')return{data:{organizationId:'org-qa',brand:'Tannery City'},error:null};
        if(n==='v2_public_cart_order')return{data:{id:'o-f',folio:'PED-F-1',total:200},error:null};
        if(n==='v2_public_branding_by_org')return{data:{colors:{primary:'#184159'},tagline:'To our city. To our family.',assets:{splash:'organizations/org-qa/branding/splash.png'}},error:null};
        if(n==='v2_portal_home')return{data:{guardian:{name:'Ana Ávila',phone:'+52 477 123 4567',email:'ana@correo.com'},players:[{id:'t1',first_name:'Leo',last_name:'Ávila',category:'T10',jersey_number:'24'},{id:'t2',first_name:'Mía',last_name:'Ávila',category:'T7',jersey_number:''}]},error:null};
        return {data:null,error:null};}};}` }));
  await p4.goto(BASE + '/pedido/', { waitUntil:'networkidle' });
  await p4.waitForSelector('.st-card', { timeout:6000 });
  revisa('[cuenta] saluda a la familia y dice para quién compra', /Hola, Ana/.test(await p4.textContent('.st-hola').catch(() => '')) && /Leo y Mía/.test(await p4.textContent('.st-hola').catch(() => '')));
  revisa('[cuenta] ya no le pide "Entrar"', !(await p4.$('.ya-familia')));
  // Portada de campaña (11/11/2026): la imagen y el lema de la marca del club.
  await p4.waitForSelector('.st-hero.portada.con-foto', { timeout:3000 }).catch(() => {});
  revisa('[marca] la portada usa la imagen de marca del club', /tanneros-branding\/organizations\/org-qa\/branding\/splash\.png/.test(await p4.evaluate(() => getComputedStyle(document.querySelector('.st-hero.portada')).getPropertyValue('--st-splash'))));
  // Portada que vende (24/12/2026): al final sólo la firma, sin los cuatro pasos.
  revisa('[marca] la firma: "Tienda Tanner", productos oficiales del club y "Una vez Tanner, siempre Tanner"', /Tienda Tanner/i.test(await p4.textContent('.st-asi')) && /Productos oficiales de/.test(await p4.textContent('.st-asi')) && /Una vez Tanner, siempre Tanner/.test(await p4.textContent('.st-asi')) && !(await p4.$('.st-asi .st-pasos')));
  await p4.goto(BASE + '/pedido/#/p/p-jersey');
  await p4.waitForSelector('[data-usa-pers]', { timeout:5000 }).catch(() => {});
  revisa('[cuenta] la personalización ofrece "Usar LEO #24"', /Usar LEO #24/.test(await p4.textContent('.st-pers-mios').catch(() => '')));
  await p4.click('[data-usa-pers]').catch(() => {});
  revisa('[cuenta] un toque llena nombre y número', (await p4.inputValue('[data-campo="nombre"]').catch(() => '')) === 'LEO' && (await p4.inputValue('[data-campo="numero"]').catch(() => '')) === '24');
  await p4.goto(BASE + '/pedido/#/p/p-calceta');
  await p4.waitForSelector('#stComprarYa');
  await p4.click('#stComprarYa');
  await p4.waitForSelector('#orderForm', { timeout:5000 }).catch(() => {});
  revisa('[cuenta] con cuenta ya no invita a entrar', !(await p4.$('.st-entra-familia')));
  revisa('[cuenta] al pagar ya van su Tanner y su categoría', (await p4.inputValue('#tannerNombre').catch(() => '')) === 'Leo Ávila' && (await p4.inputValue('#tannerCategoria').catch(() => '')) === 'T10');
  revisa('[cuenta] y sus datos de contacto', (await p4.inputValue('#customerName')) === 'Ana Ávila' && (await p4.inputValue('#customerPhone')) === '4771234567' && (await p4.inputValue('#customerEmail')) === 'ana@correo.com');
  await p4.click('[data-mi-tanner="1"]');
  revisa('[cuenta] un toque cambia a su otro Tanner', (await p4.inputValue('#tannerNombre')) === 'Mía Ávila' && (await p4.inputValue('#tannerCategoria')) === 'T7');
  // Pagar al confirmar: con tarjeta (la opción marcada) se va directo a Mercado Pago.
  await p4.check('#orderDataConsent');
  await p4.click('#submitOrder');
  await p4.waitForURL(/\/qa-mp\/checkout/, { timeout:5000 }).catch(() => {});
  revisa('[como paga] "Confirmar y pagar" crea el pedido y abre Mercado Pago en el mismo toque', /\/qa-mp\/checkout/.test(p4.url()));
  await p4.close();
}

/* ===== La familia confirma en un toque (11/11/2026, h87) ===== */
{
  const p5 = await nav.newPage({ viewport:{ width:390, height:844 } });
  p5.on('pageerror', e => errs.push('confirma: ' + e.message));
  await p5.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p5.route('**/vendor/libphonenumber-js.mjs*', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function AsYouType(){return{input:v=>v}} export function getCountries(){return["MX"]} export function getCountryCallingCode(){return "52"} export function parsePhoneNumberFromString(v){return{isValid:()=>true,formatInternational:()=>v,number:v};}' }));
  await p5.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:`
    window.__conf=[];
    const base={folio:'PED-2026-00031',cliente:'Ana',club:'Club QA',total:1398,estado:'pendiente',items:[{descripcion:'Jersey Wet Blue',cantidad:1,talla:'10',nombre:'Leo',numero:'24',manga:'larga'}]};
    export function createClient(){return{
      auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
      storage:{from:()=>({createSignedUrls:async(ps)=>({data:ps.map(p=>({path:p,signedUrl:'/qa-foto/x'})),error:null})})},
      rpc:async(n,p={})=>{
        if(n==='v2_public_offerings')return{data:${JSON.stringify(OFERTA)},error:null};
        if(n==='v2_public_payment_info')return{data:${JSON.stringify(PAGO)},error:null};
        if(n==='v2_public_context')return{data:{organizationId:'org-qa',brand:'Tannery City'},error:null};
        if(n==='v2_public_order_to_confirm')return{data:p.token==='t'.repeat(64)?base:null,error:null};
        if(n==='v2_public_confirm_order'){window.__conf.push(p);return{data:p.decision==='ok'?{...base,estado:'confirmado'}:{...base,estado:'cambio',cambio:p.nota},error:null};}
        return {data:null,error:null};}};}` }));
  await p5.goto(BASE + '/pedido/#/confirma/' + 't'.repeat(64), { waitUntil:'networkidle' });
  await p5.waitForSelector('.st-conf', { timeout:6000 }).catch(() => {});
  const txt = (await p5.textContent('.st-conf').catch(() => '')).replace(/\s+/g, ' ');
  revisa('[confirma] la liga enseña el pedido: talla, manga, nombre y número', /Ana, ¿está bien tu pedido\?/.test(txt) && /Talla 10 · Manga larga · Nombre LEO · #24/.test(txt), txt.slice(0, 200));
  revisa('[confirma] sin datos personales de más (sin teléfono ni correo)', !/@|\+52|477/.test(txt));
  await p5.click('[data-conf-abre]');
  await p5.click('[data-conf="cambio"]');
  revisa('[confirma] el cambio pide escribir qué', /Escribe qué quieres cambiar/.test(await p5.textContent('#stConfMsg')) && (await p5.evaluate(() => window.__conf.length)) === 0);
  await p5.fill('#stConfTexto', 'La talla es 12');
  await p5.click('[data-conf="cambio"]'); await p5.waitForTimeout(200);
  revisa('[confirma] manda el cambio y dice que el club lo revisa', /Recibimos tu cambio/.test(await p5.textContent('.st-conf')) && JSON.stringify(await p5.evaluate(() => window.__conf.at(-1))) === JSON.stringify({ token:'t'.repeat(64), decision:'cambio', nota:'La talla es 12' }));
  await p5.click('[data-conf="ok"]'); await p5.waitForTimeout(200);
  revisa('[confirma] "Sí, todo está bien" confirma en un toque', /quedó confirmado/.test(await p5.textContent('.st-conf')) && (await p5.evaluate(() => window.__conf.at(-1).decision)) === 'ok' && !(await p5.$('[data-conf="ok"]')));
  await p5.goto(BASE + '/pedido/#/confirma/otra');
  await p5.waitForTimeout(400);
  revisa('[confirma] una liga que no sirve lo dice', /Esta liga ya no sirve/.test(await p5.textContent('#content')));
  revisa('[confirma] nada se sale a 390px', await p5.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await p5.close();
}

/* ===== Rastreo del aficionado (h144, 24/12/2026): la liga con Tano, sin cuenta ===== */
{
  const p6 = await nav.newPage({ viewport:{ width:390, height:844 } });
  p6.on('pageerror', e => errs.push('rastreo: ' + e.message));
  await p6.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p6.route('**/vendor/libphonenumber-js.mjs*', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function AsYouType(){return{input:v=>v}} export function getCountries(){return["MX"]} export function getCountryCallingCode(){return "52"} export function parsePhoneNumberFromString(v){return{isValid:()=>true,formatInternational:()=>v,number:v};}' }));
  await p6.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:`
    window.__rpc=[];window.__invoca=[];
    const ped={id:'7f1c2b3a-0000-4000-8000-000000000abc',folio:'PED-2026-00040',createdAt:'2026-12-20T18:00:00Z',total:799,paid:0,falta:799,stage:'por_cobrar',nombre:'Ana',items:[{description:'Jersey Pink Cantera',quantity:1,talla:'M',nombre:'ANA',numero:'7'}]};
    const camino={...ped,id:'7f1c2b3a-0000-4000-8000-000000000def',folio:'PED-2026-00041',paid:799,falta:0,stage:'con_proveedor'};
    export function createClient(){return{
      auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
      storage:{from:()=>({createSignedUrls:async(ps)=>({data:ps.map(p=>({path:p,signedUrl:'/qa-foto/x'})),error:null})})},
      functions:{invoke:async(n,o)=>{window.__invoca.push({n,body:o.body});return{data:{url:'/qa-mp/checkout'},error:null};}},
      rpc:async(n,p={})=>{
        window.__rpc.push({n,p});
        if(n==='v2_public_offerings')return{data:${JSON.stringify(OFERTA)},error:null};
        if(n==='v2_public_payment_info')return{data:${JSON.stringify(PAGO)},error:null};
        if(n==='v2_public_context')return{data:{organizationId:'org-qa',brand:'Tannery City'},error:null};
        if(n==='v2_public_order_track'){const o=[ped,camino].find(x=>x.id===p.order_id);return o?{data:o,error:null}:{data:null,error:{message:'Pedido no encontrado'}};}
        if(n==='v2_public_order_find')return{data:p.folio.toUpperCase()==='PED-2026-00041'&&p.ultimos4==='1234'?camino.id:null,error:null};
        return {data:null,error:null};}};}` }));
  await p6.goto(BASE + '/pedido/#/rastreo/7f1c2b3a-0000-4000-8000-000000000abc', { waitUntil:'networkidle' });
  await p6.waitForSelector('.fam-track', { timeout:6000 }).catch(() => {});
  const t1 = (await p6.textContent('.st-rastreo').catch(() => '')).replace(/\s+/g, ' ');
  revisa('[rastreo] la liga abre el pedido con Tano: folio, nombre y "Falta pagar"', /PED-2026-00040 · Ana/.test(t1) && /Falta pagar \$799/.test(t1) && !!(await p6.$('.fam-camion image[href*="tano-cabeza"]')), t1.slice(0, 200));
  revisa('[rastreo] trae las piezas, el total y los 5 pasos', /Jersey Pink Cantera · Talla M · ANA · #7/.test(t1) && (await p6.$$('.fam-track-pasos li')).length === 5);
  revisa('[rastreo] "Pagar $799" con Mercado Pago y otras formas (transferencia y Taquilla) plegadas', /Pagar \$799/.test(await p6.textContent('#pagarEnLinea').catch(() => '')) && /Otras formas de pago/.test(t1) && /Taquilla/.test(t1) && !(await p6.$eval('.st-rastreo-otras', d => d.open)));
  revisa('[rastreo] sin datos personales (ni celular ni correo)', !/@|\+52|\b\d{10}\b/.test(t1));
  revisa('[rastreo] guarda la liga: copiar y mandarla por WhatsApp', /Copiar liga/.test(t1) && /rastreo%2F7f1c2b3a|rastreo\/7f1c2b3a/.test(await p6.getAttribute('.st-rastreo-botones a', 'href')));
  if (process.env.SHOTS) await p6.screenshot({ path: `${process.env.SHOTS}/rastreo-aficionado.png`, fullPage: true });
  await p6.evaluate(() => { window.__invoca = new Proxy(window.__invoca, { get(t, k) { if (k === 'push') return x => { sessionStorage.setItem('qa.invoca', JSON.stringify(x)); return t.push(x); }; return t[k]; } }); });
  await p6.click('#pagarEnLinea'); await p6.waitForURL(/qa-mp\/checkout/, { timeout: 4000 }).catch(() => {});
  const inv = JSON.parse(await p6.evaluate(() => sessionStorage.getItem('qa.invoca')).catch(() => 'null') || 'null');
  revisa('[rastreo] "Pagar" abre Mercado Pago con el id y el folio del pedido', /qa-mp\/checkout/.test(p6.url()) && inv?.body?.action === 'crear' && inv?.body?.orderId === '7f1c2b3a-0000-4000-8000-000000000abc' && inv?.body?.folio === 'PED-2026-00040', JSON.stringify(inv));
  await p6.goto(BASE + '/pedido/#/rastreo/no-existe'); await p6.waitForTimeout(500);
  revisa('[rastreo] una liga que no sirve lo dice y ofrece buscar', /No lo encontramos/.test(await p6.textContent('#content')) && !!(await p6.$('a[href="#/rastrear"]')));
  await p6.goto(BASE + '/pedido/#/rastrear'); await p6.waitForSelector('#stRastrearForm', { timeout:4000 }).catch(() => {});
  await p6.fill('#stRastrearFolio', 'PED-2026-00041'); await p6.fill('#stRastrearTel', '9999'); await p6.click('#stRastrearBtn'); await p6.waitForTimeout(300);
  revisa('[rastrear] folio con otro celular: "No encontramos"', /No encontramos un pedido/.test(await p6.textContent('#stRastrearMsg')));
  if (process.env.SHOTS) await p6.screenshot({ path: `${process.env.SHOTS}/rastrear-form.png` });
  await p6.fill('#stRastrearTel', '1234'); await p6.click('#stRastrearBtn');
  await p6.waitForSelector('.fam-track[data-estado="camino"]', { timeout:4000 }).catch(() => {});
  revisa('[rastrear] folio + 4 dígitos abre su rastreo: Tano en camino', /rastreo\/7f1c2b3a-0000-4000-8000-000000000def/.test(p6.url()) && !!(await p6.$('.fam-track[data-estado="camino"]')) && !(await p6.$('#pagarEnLinea')));
  if (process.env.SHOTS) await p6.screenshot({ path: `${process.env.SHOTS}/rastreo-camino.png` });
  revisa('[rastreo] nada se sale a 390px', await p6.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await p6.close();
}

revisa('sin errores de consola', errs.length === 0, errs.join('\n   '));
await nav.close(); srv.close();
console.log(fallos
  ? `Link público humo FAILED · ${fallos} de ${corridas}`
  : `Link público humo OK · ${corridas} revisiones: tienda con categorías y fotos, fichas de pieza y de kit, un solo folio y nada se sale a 390px`);
process.exit(fallos ? 1 : 0);
