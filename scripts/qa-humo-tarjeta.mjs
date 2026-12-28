/* TARJETA FAMILIA Y BENEFICIOS (28/12/2026, h186) en Chromium.
 *   1. Marketing > Beneficios: agregar, cambiar, pausar, clave e instrucciones a la marca.
 *   2. Tarjetas: abrir WhatsApp no cuenta como enviada; liga nueva pide confirmar.
 *   3. Usos: filtrar, anular con motivo y descargar; Cambios dice quién y qué.
 *   4. La familia abre su tarjeta: folio, código que se lee, beneficios y lo que le queda.
 *   5. El negocio: vigente sin clave; clave una sola vez; registrar; límite; sin red no miente.
 *   6. Liga cortada, vencida o vieja lo dicen. Nada se sale a 390px. Otro club no ve a Tannery.
 */
import { chromium } from 'playwright-core';
import { jsQR } from '../vendor/jsqr.mjs';
import { usosCsv, cambioEnPalabras, resumen, enPeriodo, quienes } from '../v2/marketing/beneficios/beneficios.js';
import { mensajeFamilia, mensajeMarca, quedan, secretoDeLiga } from '../tarjeta/tarjeta.js';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/marketing/beneficios/') p = '/v2/marketing/beneficios/'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
let corridas = 0, fallos = 0;
const revisa = (t, ok, extra = '') => { corridas++; if (!ok) { fallos++; console.log(`✗ ${t} ${extra}`); } };
const HACE = n => new Date(Date.now() - n * 6e4).toISOString();
const MARCA = { brand: 'Tannery City', organizationName: 'Tannery City FC', playerNoun: { singular: 'Tanner', plural: 'Tanners' }, colors: { primary: '#184159', accent: '#C6AC5C' }, assets: {} };
const ben = (id, sponsorId, title, o = {}) => ({ id, sponsorId, title, conditions: null, place: null, startsOn: '2026-01-01', endsOn: null, monthlyLimit: null, limitPeriod: 'mes', total: null, kind: 'descuento', active: true, live: true, uses: 0, ...o });
const DATOS = { brands: [{ id: 's1', name: 'Balones Prueba', contact: 'LUIS Pérez', phone: '4770001111', pin: '482913', token: 'M'.repeat(24) }, { id: 's2', name: 'Café Prueba', contact: null, phone: null, pin: null }, { id: 's3', name: 'Dental Prueba', contact: 'Ana', phone: '4770002222', pin: '334455' }],
  benefits: [ben('b1', 's1', '10% de descuento', { monthlyLimit: 1, uses: 2, conditions: 'No aplica con promociones' }), ben('b5', 's3', 'Limpieza dental gratis', { kind: 'salud', monthlyLimit: 1, limitPeriod: 'siempre', total: 20, uses: 1 })],
  cards: [{ id: 'c1', name: 'Elena Ríos', phone: '4771110000', folio: 'FAM-0001', token: 'A'.repeat(24), code: 'B'.repeat(20), valid: true, uses: 1, family: ['c1', 'c4'] }, { id: 'c4', name: 'Raúl Ríos', phone: '4771110003', folio: 'FAM-0004', token: 'G'.repeat(24), code: 'H'.repeat(20), valid: true, sentAt: HACE(90), uses: 0, family: ['c4', 'c1'] }, { id: 'c2', name: 'Óscar Paz', phone: '4771110001', folio: 'FAM-0002', token: 'C'.repeat(24), code: 'D'.repeat(20), valid: true, sentAt: HACE(90), uses: 0 }, { id: 'c3', name: 'Ya No', phone: '4771110002', folio: 'FAM-0003', token: 'E'.repeat(24), code: 'F'.repeat(20), valid: false, uses: 0 }],
  uses: [{ id: 'u1', at: HACE(1), sponsorId: 's1', benefitId: 'b1', brand: 'Balones Prueba', benefit: '10% de descuento', folio: 'FAM-0001', name: 'Elena Ríos', cardId: 'c1' }, { id: 'u2', at: HACE(3), sponsorId: 's3', benefitId: 'b5', brand: 'Dental Prueba', benefit: 'Limpieza dental gratis', folio: 'FAM-0004', name: 'Raúl Ríos', cardId: 'c4' }],
  log: [{ at: HACE(5), type: 'card_benefit.updated', actor: 'Zul', data: { brand: 'Balones Prueba', title: '10% de descuento', before: { title: '10% de descuento', monthly_limit: null }, after: { title: '10% de descuento', monthly_limit: 1 } } }] };
const TARJETA = { estado: 'vigente', marca: MARCA, club: 'Tannery City FC', nombre: 'Elena Ríos', folio: 'FAM-0001', codigo: 'B'.repeat(20), beneficios: [{ marca: 'Balones Prueba', titulo: '10% de descuento', condiciones: 'No aplica con promociones', limite: 1, usados: 0, hasta: '2027-06-30', tipo: 'descuento' }, { marca: 'Dental Prueba', titulo: 'Limpieza dental gratis', condiciones: 'Con cita', limite: 1, usados: 0, periodo: 'siempre', tipo: 'salud', quedan: 12 }, { marca: 'Café Prueba', titulo: 'Café gratis en tu primera compra', limite: 1, usados: 1, tipo: 'comida' }], usos: [{ fecha: HACE(9), marca: 'Café Prueba', titulo: 'Café gratis en tu primera compra' }] };
const NEGOCIO = { estado: 'vigente', marca: MARCA, club: 'Tannery City FC', nombre: 'Elena', folio: 'FAM-0001' };
const FAKE = (o = {}) => `
  const D=${JSON.stringify(DATOS)},TJ=${JSON.stringify(o.tarjeta || TARJETA)},N=${JSON.stringify(o.negocio || NEGOCIO)};window.__l=[];let usados=0;
  const ok=data=>({data,error:null});
  const ctx={organization_id:'o1',organization_name:'Tannery City FC',organization_slug:'tc',user_id:'u-zul',display_name:'Zul',role:'Marketing',membership_id:'m1'};
  export function createClient(){return{auth:{getSession:async()=>ok({session:{user:{id:'u-zul'},access_token:'x'}}),getUser:async()=>ok({user:{id:'u-zul'}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>ok(null)},
    channel:()=>({on(){return this},subscribe(){return this},unsubscribe(){}}),removeChannel(){},storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:''}}),createSignedUrl:async()=>ok({signedUrl:''})})},functions:{invoke:async()=>ok({})},
    from:()=>{const q=new Proxy({},{get:(_,k)=>k==='then'?r=>r(ok([])):()=>q});return q},
    rpc:async(n,p)=>{window.__l.push([n,p]);if(window.__sucs){N.sucursales=[{id:'x1',nombre:'Delta',direccion:'Blvd. Delta 109',gente:window.__gente||[]},{id:'x2',nombre:'Medina',direccion:null,gente:[]}];}if(window.__sinRed||${JSON.stringify(o.falla || '')}===n)return{data:null,error:{message:'fetch failed'}};
      if(n==='v2_context'||n==='v2_my_context')return ok([ctx]);
      if(n==='v2_my_navigation')return ok(['inicio','patrocinadores','ideas','metricas'].map(c=>({module_code:c,enabled:true,can_read:true,can_write:true})));
      if(n==='v2_tarjetas')return ok(JSON.parse(JSON.stringify(D)));
      if(n==='v2_tarjeta_beneficio'){const b=D.benefits.find(x=>x.id===p.benefit_id);const v={title:p.title,conditions:p.conditions,place:p.place,endsOn:p.ends_on,monthlyLimit:p.monthly_limit,limitPeriod:p.limit_period,limitPer:p.limit_per,total:p.total_limit,kind:p.kind,active:p.active,live:p.active};if(b)Object.assign(b,v);else{D.benefits.unshift({id:'b9',sponsorId:p.sponsor_id,startsOn:'2026-01-01',uses:0,...v});D.brands.find(x=>x.id===p.sponsor_id).pin||='771204';}return ok('b9');}
      if(n==='v2_upsert_sponsor_admin'){D.brands.push({id:'s9',name:p.name,phone:p.phone,contact:p.contact_name});return ok('s9');}
      if(n==='v2_tarjeta_enviada'){D.cards.find(c=>c.id===p.card_id).sentAt=new Date().toISOString();return ok(null);}
      if(n==='v2_tarjeta_anula'){Object.assign(D.uses.find(u=>u.id===p.use_id),{voidedAt:new Date().toISOString(),voidReason:p.reason,voidedBy:'Zul'});return ok(null);}
      if(n==='v2_tarjeta_registra'){const c=D.cards.find(c=>c.id===p.card_id),b=D.benefits.find(b=>b.id===p.benefit_id);b.uses++;D.uses.unshift({id:'u9',at:new Date().toISOString(),sponsorId:b.sponsorId,benefitId:b.id,cardId:c.id,brand:'x',benefit:b.title,folio:c.folio,name:c.name,by:'Zul'});return ok('ok');}
      if(n==='v2_tarjeta_sucursales'){D.brands.find(b=>b.id===p.sponsor_id).branches=p.branches.map((b,i)=>({id:b.id||'n'+i,name:b.name,address:b.address}));return ok(null);}
      if(n==='v2_tarjeta_clave'){D.brands[0].pin='555555';D.brands[0].token='N'.repeat(24);return ok('555555');}
      if(n==='v2_public_tarjeta')return ok(TJ);
      if(n==='v2_public_tarjeta_negocio'){if(N.estado!=='vigente'||!p.pin)return ok(N);if(p.pin!=='482913'&&p.pin!=='M'.repeat(24))return ok({...N,clave:'mal'});const r={...N,clave:'ok',negocio:'Balones Prueba'};
        if(window.__ninos){const L=window.__ninos;r.beneficios=[{id:'b1',titulo:'Limpieza dental gratis',tipo:'salud',por:'nino',limite:L,usados,periodo:'siempre',quedan:9}];if(p.benefit_id){const k=p.cuantos||1;if(usados+k>L)r.registro='limite';else{usados+=k;Object.assign(r,{registro:'ok',registrado:'Limpieza dental gratis',cuantos:k,uso:'uso-1'});}r.beneficios[0].usados=usados;}return ok(r);}
        if(p.benefit_id==='b1'){if(usados>=1)r.registro='limite';else{usados++;r.registro='ok';r.uso='uso-1';if(p.branch_id){r.sucursal='Delta';r.atendio=p.attended_by;window.__gente=[p.attended_by];}r.registrado='10% de descuento';}}
        r.beneficios=[{id:'b1',titulo:'10% de descuento',limite:1,usados},{id:'b2',titulo:'Inflado gratis',limite:null,usados:0}];if(r.registro==='ok'&&window.__rep)r.repetido=true;if(r.registro==='limite')r.ultimo='2026-12-12T18:00:00Z';if(window.__uno)r.beneficios.length=1;return ok(r);}
      if(n==='v2_public_negocio')return ok(p.token==='M'.repeat(24)?{estado:'ok',marca:N.marca,club:N.club,negocio:'Dental Prueba',sucursales:N.sucursales||[],por_sucursal:N.sucursales?[{nombre:'Delta',usos:2,nuevos:1}]:[],mes:{usos:usados,familias:usados,nuevos:0},beneficios:[{titulo:'Limpieza dental gratis',tipo:'salud',condiciones:'Con cita',total:20,quedan:19,usos:1}],usos:[{fecha:'2026-12-12T18:00:00Z',titulo:'Limpieza dental gratis',nombre:'Elena',folio:'FAM-0001'}]}:{estado:'no_valida'});
      if(n==='v2_public_negocio_uso'){if(p.accion==='deshace')usados--;return ok(true);}
      return ok(null);}}}`;
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const LIGA = 'M'.repeat(24);
async function abre(ruta, espera, { ancho = 390, ...o } = {}) {
  const cx = await nav.newContext({ viewport: { width: ancho, height: 844 }, deviceScaleFactor: Number(process.env.ESCALA) || 1, acceptDownloads: true, serviceWorkers: 'block' }), pg = await cx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE(o) }));
  await pg.addInitScript(({ uno, sinCamara, B }) => { window.__uno = uno; window.__qr = `https://app.tannerycity.com/tarjeta/negocio/#${B}`;
    navigator.mediaDevices.getUserMedia = async () => { if (sinCamara) throw new Error('NotAllowedError'); const { default: qrcode } = await import('/vendor/qrcode.mjs'); const q = qrcode(0, 'M'); q.addData(window.__qr); q.make(); const n = q.getModuleCount(), c = document.createElement('canvas'); c.width = c.height = (n + 8) * 8; const g = c.getContext('2d'); const pinta = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.width); if (!window.__qr) return; g.fillStyle = '#000'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * 8, (y + 4) * 8, 8, 8); }; pinta(); setInterval(pinta, 100); return c.captureStream(10); };
  }, { uno: !!o.uno, sinCamara: !!o.sinCamara, B: 'B'.repeat(20) });
  if (o.sucs) await pg.addInitScript(() => { window.__sucs = true; });
  await pg.addInitScript(() => { window.__wa = []; window.open = u => { window.__wa.push(u); return null; }; });
  await pg.goto(BASE + ruta); await pg.waitForSelector(espera, { timeout: 9000 }).catch(async e => { console.log(errs, (await pg.textContent('body')).slice(0, 300)); throw e; });
  return { pg, errs, cx };
}
const foto = (pg, n, full = true) => process.env.SHOTS ? pg.waitForTimeout(500).then(() => pg.screenshot({ path: `${process.env.SHOTS}/${n}.png`, fullPage: full })) : null;
const cabe = async (pg, t) => { const x = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); revisa(`${t}: no se sale de lado`, x <= 0, x); };
const llam = (pg, n) => pg.evaluate(k => window.__l.filter(x => x[0] === k).map(x => x[1]), n);
const wa = pg => pg.evaluate(() => decodeURIComponent(window.__wa.at(-1) || ''));
const msg = pg => pg.textContent('#bnMsg');

for (const ancho of [390, 1280]) {
  const { pg, errs } = await abre('/marketing/beneficios/', '.bn-carta', { ancho });
  revisa('1. una card por beneficio y sin claves a la vista', (await pg.$$('.bn-carta')).length === 2 && !(await pg.$('.bn-cred')) && /1 de 20 usados/.test(await pg.textContent('#bnLista')));
  revisa('1. resumen', await pg.textContent('#bnResumen') === '2activos2 de 3tarjetas enviadas2usos este mes', await pg.textContent('#bnResumen'));
  await cabe(pg, `beneficios ${ancho}`); await foto(pg, `beneficios-${ancho}`, false);
  await foto(pg, `beneficios-cards-${ancho}`);
  await pg.click('[data-quien="b5"]'); revisa('1. familia que ya lo usó no sale pendiente aunque sea el otro tutor', (await pg.$$eval('.bn-gente strong', a => a.map(x => x.textContent).join())) === 'Óscar Paz'); await cabe(pg, `quién ${ancho}`); await foto(pg, `beneficios-quien-${ancho}`, false);
  await pg.click('[data-avisa="c2"]'); revisa('1. avisarle', /Limpieza dental gratis, con Dental Prueba/.test(await wa(pg)) && (await wa(pg)).includes(`#${'C'.repeat(24)}`), await wa(pg));
  await pg.click('[data-apunta="c2"]'); await pg.waitForSelector('.bn-gente :text("Todos lo usaron.")'); revisa('1. apuntarlo a mano', (await llam(pg, 'v2_tarjeta_registra'))[0].card_id === 'c2' && /2 de 20/.test(await pg.textContent('.bn-cab')));
  await pg.click('[data-lado="usaron"]'); revisa('1. dice quién lo apuntó', /Lo apuntó Zul/.test(await pg.textContent('.bn-gente')) && /Lo registró el negocio/.test(await pg.textContent('.bn-gente'))); await pg.click('[data-cierra]');
  await pg.click('[data-nuevo]'); await pg.click('.bn-pie .cr-btn:last-child');
  revisa('1. sin marca no guarda', /Elige la marca/.test(await pg.textContent('.bn-error')) && !(await llam(pg, 'v2_tarjeta_beneficio')).length);
  await pg.selectOption('[name=sponsor]', 'nueva'); await pg.fill('[name=title]', 'Prueba'); await pg.click('.bn-pie .cr-btn:last-child'); revisa('1. marca nueva pide nombre', /nombre de la marca/.test(await pg.textContent('.bn-error'))); await cabe(pg, `marca nueva ${ancho}`); await foto(pg, `beneficios-marca-nueva-${ancho}`, false);
  await pg.fill('[name=marca]', 'balones prueba'); await pg.click('.bn-pie .cr-btn:last-child'); revisa('1. marca repetida avisa', /ya está en la lista/.test(await pg.textContent('.bn-error')));
  await pg.fill('[name=marca]', 'Heladería'); await pg.fill('[name=tel]', '477'); await pg.click('.bn-pie .cr-btn:last-child'); revisa('1. WhatsApp incompleto avisa', /10 dígitos/.test(await pg.textContent('.bn-error')) && !(await llam(pg, 'v2_upsert_sponsor_admin')).length);
  const ej = () => pg.textContent('.bn-ejemplo'), pon = (n, v) => pg.check(`[name=${n}][value=${v}]`, { force: true });
  revisa('1. el tipo y la frecuencia se sugieren solos', await pg.isChecked('[name=kind][value=descuento]')); await pg.fill('[name=title]', 'Limpieza dental gratis'); revisa('1. dental es Salud, una sola vez', await pg.isChecked('[name=kind][value=salud]') && await pg.isChecked('[name=cada][value=siempre]') && /3 niños recibe 1, no 3, y ya no se repite/.test(await ej()), await ej());
  await pon('por', 'nino'); revisa('1. por niño lo explica', /3 niños recibe 3, y ya no/.test(await ej())); await foto(pg, `beneficios-por-nino-${ancho}`, false); await pon('por', 'libre'); revisa('1. sin límite lo advierte', /mejor pon un límite/.test(await ej()) && !(await pg.isVisible('[data-cada]'))); await pon('por', 'familia');
  revisa('1. Guardar siempre a la vista', await pg.evaluate(() => { const h = document.getElementById('bnHoja'), g = h.querySelector('.bn-pie .cr-btn:last-child').getBoundingClientRect(), t = h.querySelector('.bn-tope').getBoundingClientRect(), y = h.getBoundingClientRect(); return [0, 300, 9999].every(v => { h.scrollTop = v; const a = h.querySelector('.bn-pie .cr-btn:last-child').getBoundingClientRect(), b = h.querySelector('.bn-tope').getBoundingClientRect(); return a.bottom <= y.bottom + 1 && b.top >= y.top - 1 && b.top < y.top + 30; }); }));
  revisa('1. campos parejos y dentro de la hoja', await pg.evaluate(() => { const h = document.getElementById('bnHoja'); h.querySelector('details').open = true; const w = h.getBoundingClientRect(), r = [...h.querySelectorAll('.bn-forma :is(select,input:not([type=radio]),textarea)')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect()).every(x => x.height >= 48 && x.right <= w.right - 10); h.querySelector('details').open = false; return r; }));
  await pg.selectOption('[name=sponsor]', 's2'); await pg.fill('[name=title]', 'Café gratis'); await pg.click('.bn-mas summary'); await pg.fill('[name=ends]', '2020-01-01'); await pg.click('.bn-pie .cr-btn:last-child');
  revisa('1. fecha pasada no guarda', /ya pasó/.test(await pg.textContent('.bn-error'))); await cabe(pg, `hoja ${ancho}`); await foto(pg, `beneficios-hoja-${ancho}`, false);
  await pg.fill('[name=ends]', ''); await pon('cada', 'siempre'); await pg.fill('[name=total]', '0'); await pg.click('.bn-pie .cr-btn:last-child'); revisa('1. total en cero no guarda', /con un número/.test(await pg.textContent('.bn-error'))); await pg.fill('[name=total]', '30'); await pg.check('[name=kind][value=comida]', { force: true }); await pg.click('.bn-pie .cr-btn:last-child'); await pg.waitForSelector('.bn-pase b:text("771204")'); revisa('1. al guardar queda filtrada su marca', (await pg.$$('.bn-carta')).length === 1);
  const g = (await llam(pg, 'v2_tarjeta_beneficio'))[0]; revisa('1. guarda lo escrito', g.sponsor_id === 's2' && g.title === 'Café gratis' && g.monthly_limit === 1 && g.limit_period === 'siempre' && g.limit_per === 'familia' && g.total_limit === 30 && g.kind === 'comida' && g.ends_on === null && g.active === true, JSON.stringify(g));
  await pg.click('#bnLista [data-limpia]'); revisa('1. limpiar regresa todo', (await pg.$$('.bn-carta')).length === 3 && !(await pg.$('#bnLista [data-limpia]')));
  await pg.click('[data-abre-filtros]'); await cabe(pg, `hoja de filtros ${ancho}`); await foto(pg, `beneficios-hoja-filtros-${ancho}`, false);
  await pg.click('.fh [data-f="tipo:salud"]'); revisa('1. la hoja dice cuántos quedan', /Ver 1 beneficio$/.test(await pg.textContent('.fh-ver')) && await pg.evaluate(() => document.activeElement.dataset.f) === 'tipo:salud'); await pg.click('.fh-ver');
  revisa('1. filtro de la hoja se ve', (await pg.$$('.bn-carta')).length === 1 && /Salud/.test(await pg.textContent('.fsum-pill'))); await foto(pg, `beneficios-pastilla-${ancho}`, false); await pg.click('.fsum-pill'); revisa('1. y se quita', (await pg.$$('.bn-carta')).length === 3);
  revisa('1. filtros de 44 px o más', !(await pg.$$eval('.fr button,.fr-linea button,#bnFiltros button', a => a.filter(x => x.getBoundingClientRect().height < 44).length)));
  await pg.click('[data-f="marca:s1"]'); await foto(pg, `beneficios-filtro-${ancho}`); await pg.waitForSelector('.bn-pase-q svg'); revisa('1. credencial con nombre, código y botones grandes', /Escáner del negocio.*Balones Prueba/s.test(await pg.textContent('.bn-pase')) && (await pg.getAttribute('.bn-usa a', 'href')).endsWith(`/tarjeta/negocio/#m=${LIGA}`) && await pg.$$eval('.bn-usa :is(button,a)', a => a.length === 5 && a.every(x => x.getBoundingClientRect().height >= 56)));
  await pg.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__copia = t; } } }); }); await pg.click('[data-copia="s1"]'); await pg.waitForSelector('.bn-usa .lista:has-text("Copiada")'); const qr = await pg.evaluate(async () => { const s = document.querySelector('.bn-pase-q svg'), w = s.getBoundingClientRect().width, i = new Image(), t = s.cloneNode(true); t.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); t.setAttribute('width', 400); t.setAttribute('height', 400); i.src = `data:image/svg+xml,${encodeURIComponent(t.outerHTML.replace('currentColor', 'black'))}`; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 400; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 400, 400); const { jsQR: lee } = await import('/vendor/jsqr.mjs'); return { w, t: lee(g.getImageData(0, 0, 400, 400).data, 400, 400)?.data || '' }; });
  revisa('1. el código se lee, abre el escáner y mide 100 px o más', qr.t.endsWith(`/tarjeta/negocio/#m=${LIGA}`) && qr.w >= 100, JSON.stringify(qr)); revisa('1. copia la liga y se nota', (await pg.evaluate(() => window.__copia)).endsWith(`#m=${LIGA}`)); await cabe(pg, `credencial ${ancho}`);
  await pg.click('#bnLista [data-limpia]'); await pg.click('[data-escaner="s1"]'); await pg.waitForSelector('.bn-cred'); revisa('1. de la card a su escáner', /Balones/.test(await pg.textContent('.bn-cred h2'))); await foto(pg, `beneficios-credencial-${ancho}`);
  await pg.click('[data-instrucciones="s1"]'); const m = await wa(pg); revisa('1. a la marca le llega su escáner, no la clave', /wa\.me\/524770001111/.test(m) && m.includes(`/tarjeta/negocio/#m=${LIGA}`) && /Hola Luis/.test(m) && !/482913|771204/.test(m), m);
  await pg.click('[data-pausa="b1"]'); await pg.waitForSelector('[data-pausa="b1"][aria-checked="false"]'); revisa('1. pausar', (await llam(pg, 'v2_tarjeta_beneficio')).at(-1).active === false && /Apagado/.test(await msg(pg)));
  await pg.click('[data-pausa="b1"]'); await pg.waitForSelector('[data-pausa="b1"][aria-checked="true"]');
  await foto(pg, `beneficios-switch-${ancho}`);
  await pg.click('[data-clave="s1"]'); await pg.click('.tosdlg-ok'); await pg.waitForSelector('.bn-pase b:text("555555")'); revisa('1. clave nueva con confirmación', true);

  await pg.click('[data-vista="tarjetas"]'); revisa('2. sólo las vigentes, primero las que faltan', (await pg.$$eval('[data-card]', a => a.map(x => x.dataset.card).join())) === 'c1,c2,c4'); await cabe(pg, `tarjetas ${ancho}`); await foto(pg, `beneficios-tarjetas-${ancho}`, false);
  await pg.fill('#bnBusca', 'oscar'); revisa('2. busca sin acentos', (await pg.$$('[data-card]')).length === 1); await pg.fill('#bnBusca', ''); await pg.click('[data-f="paso:falta"]'); revisa('2. filtra las que faltan enviar', (await pg.$$('[data-card]')).length === 1); await pg.click('[data-f="paso:falta"]');
  await pg.click('[data-card="c1"] [data-envia]'); const f = await wa(pg);
  revisa('2. WhatsApp con la liga de esa familia', f.includes(`/tarjeta/#${'A'.repeat(24)}`) && /524771110000/.test(f) && /Hola Elena/.test(f), f); revisa('2. abrir no cuenta', !(await llam(pg, 'v2_tarjeta_enviada')).length);
  await pg.click('[data-si]'); await pg.waitForFunction(() => /Anotado/.test(document.getElementById('bnMsg').textContent)); revisa('2. confirmar sí cuenta', (await llam(pg, 'v2_tarjeta_enviada'))[0].card_id === 'c1');
  revisa('2. el club puede verla como la ve la familia', /^\/tarjeta\/\?de=club#.+/.test(await pg.getAttribute('[data-card="c1"] .bn-ver', 'href') || ''));
  await pg.click('[data-card="c1"] [data-renueva]'); await pg.click('.tosdlg-cancel'); revisa('2. cancelar no cambia la liga', !(await llam(pg, 'v2_tarjeta_renueva')).length);

  await pg.click('[data-vista="usos"]'); await cabe(pg, `usos ${ancho}`); await foto(pg, `beneficios-usos-${ancho}`, false);
  const [baja] = await Promise.all([pg.waitForEvent('download'), pg.click('[data-excel]')]); revisa('3. descarga', /^usos-tarjeta-.*\.csv$/.test(baja.suggestedFilename()));
  await pg.click('[data-f="periodo:hoy"]'); revisa('3. filtra por marca', (await pg.$$('.bn-hist li')).length === 1 && /^1 uso/.test(await pg.textContent('.fsum-count'))); await pg.click('[data-anula]'); await pg.fill('.tosdlg-field', 'Se registró por error'); await pg.click('.tosdlg-ok'); await pg.waitForSelector('.anulado');
  revisa('3. anulado se queda con motivo y nombre', /Anulado por Zul: Se registró por error/.test(await pg.textContent('.anulado')) && /2\s*usos este mes/.test(await pg.textContent('#bnResumen')));
  await pg.click('[data-vista="beneficios"]'); revisa('1. un estado sin nada no se puede tocar', await pg.isDisabled('[data-f="estado:apagados"]') && await pg.getAttribute('[data-f="marca:s1"]', 'aria-pressed') === 'true');
  await pg.click('[data-vista="cambios"]'); revisa('3. dice quién y qué cambió', /Cambió el límite de "10% de descuento" de Balones Prueba/.test(await pg.textContent('.bn-hist')) && /Zul/.test(await pg.textContent('.bn-hist')), await pg.textContent('.bn-hist'));
  revisa(`beneficios ${ancho}: sin errores`, !errs.length, errs.join()); await pg.close();
}
{ const { pg } = await abre('/marketing/beneficios/', '.cr-vacio', { falla: 'v2_tarjetas' }); revisa('3. si falla, lo dice', /No se pudo cargar/.test(await pg.textContent('#bnLista'))); await pg.close(); }

{ const { pg, errs } = await abre(`/tarjeta/#${'A'.repeat(24)}`, '.tf-pase'); const t = await pg.textContent('#tf');
  revisa('4. familia: titular, folio, beneficio y lo que queda', /Elena Ríos/.test(t) && /FAM-0001/.test(t) && /Te queda 1 este mes/.test(t) && /Ya lo usaste este mes/.test(t) && /Familia Tanner/.test(t));
  await cabe(pg, 'tarjeta'); await foto(pg, 'tarjeta-familia');
  const q = await pg.evaluate(async () => { const s = document.querySelector('.tf-qr svg').cloneNode(true); s.setAttribute('width', 400); s.setAttribute('height', 400); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.style.color = '#000'; const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(s.outerHTML); await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 400); g.drawImage(i, 0, 0, 400, 400); return [...g.getImageData(0, 0, 400, 400).data]; });
  const leido = jsQR(new Uint8ClampedArray(q), 400, 400)?.data; revisa('4. el código se lee y lleva al negocio, sin el secreto de la familia', leido === `${BASE}/tarjeta/negocio/#${'B'.repeat(20)}`, leido);
  revisa('tarjeta: sin errores', !errs.length, errs.join()); await pg.close(); }
{ const { pg } = await abre(`/tarjeta/#${'A'.repeat(24)}`, '.tf-pase', { tarjeta: { ...TARJETA, club: 'Club Norte', marca: { brand: 'Club Norte', playerNoun: { singular: 'Halcón' }, colors: { primary: '#7a1020' }, assets: {} } } });
  const h = await pg.innerHTML('#tf'); revisa('6. otro club: su nombre y sin escudo de Tannery', /Halcón/.test(h) && !/Tanner|crest/.test(h) && await pg.evaluate(() => getComputedStyle(document.querySelector('.tf-pase')).backgroundColor) === 'rgb(122, 16, 32)'); await pg.close(); }
for (const [r, o, x] of [['/tarjeta/', {}, /Esta liga no abre/], [`/tarjeta/#${'A'.repeat(24)}`, { tarjeta: { estado: 'no_valida' } }, /ya no sirve/], [`/tarjeta/#${'A'.repeat(24)}`, { tarjeta: { estado: 'vencida', marca: MARCA, club: 'Tannery City FC' } }, /no vigente/], ['/tarjeta/negocio/', {}, /incompleto/i], [`/tarjeta/negocio/#${'B'.repeat(20)}`, { negocio: { ...NEGOCIO, estado: 'vencida' } }, /No está vigente/]]) {
  const { pg } = await abre(r, '.tf-estado', o); revisa(`6. ${r} ${x}`, x.test(await pg.textContent('#tf')) && !(await pg.$('.tf-qr'))); await pg.close(); }

{ const { pg, errs, cx } = await abre(`/tarjeta/negocio/#${'B'.repeat(20)}`, '#tfClave');
  revisa('5. vigente antes de pedir la clave', /Tarjeta vigente/.test(await pg.textContent('#tf'))); await cabe(pg, 'negocio'); await foto(pg, 'tarjeta-negocio');
  await pg.fill('#tfClave', '000000'); await pg.click('.tf-btn'); await pg.waitForFunction(() => /no es correcta/.test(document.getElementById('tf').textContent)); revisa('5. clave mala no se guarda', !(await pg.evaluate(() => localStorage.getItem('tos:tarjeta:clave'))));
  await pg.fill('#tfClave', '482913'); await pg.click('.tf-btn'); await pg.waitForSelector('[data-b]'); await foto(pg, 'tarjeta-negocio-lista');
  await pg.evaluate(() => { window.__sinRed = true; }); await pg.click('[data-b="b1"]'); await pg.waitForFunction(() => /No se registró/.test(document.querySelector('.tf-aviso').textContent)); revisa('5. sin red no dice que registró', !/Registrado/.test(await pg.textContent('#tf')));
  await pg.evaluate(() => { window.__sinRed = false; }); await pg.click('[data-b="b1"]'); await pg.waitForSelector('[data-otro]'); revisa('5. registra', /Listo, dale su beneficio/.test(await pg.textContent('#tf')) && (await llam(pg, 'v2_public_tarjeta_negocio')).at(-1).benefit_id === 'b1'); await foto(pg, 'tarjeta-registrado');
  await pg.click('[data-otro]'); revisa('5. al límite el botón se apaga', await pg.isDisabled('[data-b="b1"]') && await pg.isEnabled('[data-b="b2"]'));
  await pg.reload(); await pg.waitForSelector('[data-b]'); revisa('5. la clave se pide una sola vez', !(await pg.$('#tfClave')));
  await pg.click('[data-salir]'); revisa('5. cambiar clave', !!(await pg.$('#tfClave')) && !(await pg.evaluate(() => localStorage.getItem('tos:tarjeta:clave'))));
  revisa('negocio: sin errores', !errs.length, errs.join()); await cx.close(); }

// 7. El escáner del negocio: con un solo beneficio, escanear lo registra.
{ const { pg, errs } = await abre(`/tarjeta/negocio/#m=${LIGA}`, '[data-escanea]', { uno: true }); const t = () => pg.textContent('#tf');
  revisa('7. su página: nombre y beneficio, sin totales ni quién fue', /Dental Prueba/.test(await t()) && /Limpieza dental gratis/.test(await t()) && !/usos|usados|familias|Elena|FAM-/.test(await t()) && !(await pg.$('#tfClave'))); await cabe(pg, 'escáner'); await foto(pg, 'escaner-inicio');
  await pg.click('[data-escanea]'); await pg.waitForSelector('.tf-camara'); await foto(pg, 'escaner-camara', false); await pg.waitForSelector('[data-uso="nuevo"]', { timeout: 9000 });
  const l = await llam(pg, 'v2_public_tarjeta_negocio'); revisa('7. escanear registra solo, con el código leído y su liga', /Listo, dale su beneficio/.test(await t()) && l.at(-1).code === 'B'.repeat(20) && l.at(-1).pin === LIGA && l.at(-1).benefit_id === 'b1' && l.filter(x => x.benefit_id).length === 1); await foto(pg, 'escaner-listo');
  await pg.click('[data-uso="nuevo"]'); await pg.waitForSelector('.tf-nuevo [role=status]'); revisa('7. cliente nuevo', (await llam(pg, 'v2_public_negocio_uso'))[0].accion === 'nuevo');
  await pg.click('[data-escanea]'); await pg.waitForFunction(() => /Ya lo usó/.test(document.getElementById('tf').textContent), null, { timeout: 9000 }); revisa('7. la segunda vez avisa y dice cuándo', /el 12 dic/.test(await t()) && !(await pg.$('[data-uso]')), await t()); await foto(pg, 'escaner-ya-lo-uso');
  await pg.evaluate(() => { window.__qr = ''; }); await pg.click('[data-escanea]'); await pg.waitForSelector('.tf-ayuda:not([hidden])', { timeout: 11000 }); revisa('7. si no lee, dice qué hacer', /brillo/.test(await t())); await cabe(pg, 'ayuda de cámara'); await pg.click('[data-inicio]'); await pg.waitForFunction(() => /Lo que das/.test(document.getElementById('tf').textContent));
  await pg.evaluate(() => { window.__qr = 'https://otra.com/x'; }); await pg.click('[data-escanea]'); await pg.waitForFunction(() => /No es una Tarjeta Familia/.test(document.getElementById('tf').textContent), null, { timeout: 9000 }); await pg.click('[data-inicio]'); await pg.waitForFunction(() => /Lo que das/.test(document.getElementById('tf').textContent));
  revisa('escáner: sin errores', !errs.length, errs.join()); await pg.close(); }
{ const { pg, cx } = await abre(`/tarjeta/negocio/#m=${LIGA}`, '[data-escanea]', { uno: true }); await pg.goto('about:blank'); await pg.goto(`${BASE}/tarjeta/negocio/#${'B'.repeat(20)}`); await pg.waitForSelector('[data-uso]');
  revisa('7. con la cámara normal también, sin clave', /Listo/.test(await pg.textContent('#tf'))); await pg.click('[data-uso="deshace"]'); await pg.waitForFunction(() => /Se deshizo/.test(document.getElementById('tf').textContent));
  await pg.reload(); await pg.waitForFunction(() => /Lo que das/.test(document.getElementById('tf').textContent)); revisa('7. recargar no registra otra vez', !(await llam(pg, 'v2_public_tarjeta_negocio')).length); await cx.close(); }
{ const { pg } = await abre(`/tarjeta/negocio/#m=${LIGA}`, '[data-escanea]', { uno: true }); await pg.evaluate(() => { window.__rep = true; }); await pg.click('[data-escanea]'); await pg.waitForFunction(() => /Ya está registrado/.test(document.getElementById('tf').textContent), null, { timeout: 9000 });
  revisa('7. una captura escaneada enseguida no sale en verde', !(await pg.$('.tf-estado.bien')) && !(await pg.$('[data-uso]'))); await foto(pg, 'escaner-repetido'); await pg.close(); }
{ const { pg, errs } = await abre(`/tarjeta/negocio/#m=${LIGA}`, '[data-escanea]'); await pg.evaluate(() => { window.__ninos = 3; }); await pg.click('[data-escanea]'); await pg.waitForSelector('[data-n="3"]', { timeout: 9000 });
  revisa('7. por niño pregunta cuántos y no registra solo', !(await llam(pg, 'v2_public_tarjeta_negocio')).some(x => x.benefit_id)); await cabe(pg, 'cuántos niños'); await foto(pg, 'escaner-cuantos'); await pg.click('[data-n="2"]'); await pg.waitForSelector('.tf-estado.bien:has-text("dale 2")'); revisa('7. dos hermanos en un escaneo', (await llam(pg, 'v2_public_tarjeta_negocio')).at(-1).cuantos === 2); await foto(pg, 'escaner-dos');
  await pg.click('[data-escanea]'); await pg.waitForSelector('[data-uso="nuevo"]', { timeout: 9000 }); revisa('7. si queda uno, ya no pregunta', (await llam(pg, 'v2_public_tarjeta_negocio')).filter(x => x.benefit_id).length === 2); await pg.click('[data-escanea]'); await pg.waitForFunction(() => /para todos sus niños/.test(document.getElementById('tf').textContent), null, { timeout: 9000 }); revisa('7. por niño: sin errores', !errs.length, errs.join()); await pg.close(); }
// 9. Sucursal y quién atiende (h196)
{ const { pg, errs, cx } = await abre(`/tarjeta/negocio/#m=${LIGA}`, '[data-donde]', { uno: true, sucs: true }); const t = () => pg.textContent('#tf'), regs = async () => (await llam(pg, 'v2_public_tarjeta_negocio')).filter(x => x.benefit_id);
  revisa('9. pide elegir sucursal, sin totales', /Elige tu sucursal/.test(await t()) && !/usos|nuevo/.test(await t())); await foto(pg, 'sucursal-inicio');
  await pg.click('[data-escanea]'); await pg.waitForSelector('[data-suc="x1"]', { timeout: 9000 }); revisa('9. escanear no registra hasta saber dónde', !(await regs()).length); await cabe(pg, 'elige sucursal'); await foto(pg, 'sucursal-elige');
  await pg.click('[data-suc="x1"]'); await pg.waitForSelector('#tfQuien'); revisa('9. ni hasta saber quién', !(await regs()).length && /Sucursal Delta/.test(await t())); await pg.click('.tf-atiende form button'); revisa('9. sin nombre avisa', /Escribe quién/.test(await t()) && !(await regs()).length); await cabe(pg, 'quién atiende'); await foto(pg, 'sucursal-quien');
  await pg.evaluate(() => { window.__sinRed = true; }); await pg.fill('#tfQuien', ' Dra.  Ruiz '); await pg.click('.tf-atiende form button'); await pg.waitForFunction(() => /No se registró/.test(document.getElementById('tf').textContent)); await pg.evaluate(() => { window.__sinRed = false; }); await pg.click('.tf-atiende form button'); await pg.waitForSelector('[data-uso="nuevo"]');
  const p = (await regs()).at(-1); revisa('9. registra sucursal y persona', p.branch_id === 'x1' && p.attended_by === 'Dra. Ruiz' && /Delta, atiende Dra. Ruiz/.test(await t()), JSON.stringify(p)); await foto(pg, 'sucursal-listo');
  await pg.click('[data-uso="deshace"]'); await pg.waitForFunction(() => /Se deshizo/.test(document.getElementById('tf').textContent)); await pg.click('[data-escanea]'); await pg.waitForSelector('[data-quien="Dra. Ruiz"]', { timeout: 9000 }); await foto(pg, 'sucursal-quien-otra'); await pg.click('[data-quien="Dra. Ruiz"]'); await pg.waitForSelector('[data-uso="nuevo"]'); revisa('9. la siguiente vez es un toque', (await regs()).at(-1).attended_by === 'Dra. Ruiz');
  await pg.click('[data-escanea]'); await pg.waitForFunction(() => /Ya lo usó/.test(document.getElementById('tf').textContent), null, { timeout: 9000 }); revisa('9. si ya lo usó no pregunta nada', !(await pg.$('#tfQuien')));
  await pg.click('[data-inicio]'); await pg.waitForFunction(() => /Lo que das/.test(document.getElementById('tf').textContent)); await pg.reload(); await pg.waitForSelector('[data-donde]'); revisa('9. el celular recuerda su sucursal', /Sucursal Delta/.test(await pg.textContent('[data-donde]')) && !errs.length, errs.join()); await cx.close(); }
{ const { pg } = await abre(`/tarjeta/negocio/#m=${LIGA}`, '[data-donde]', { sucs: true }); await pg.evaluate(() => { window.__ninos = 3; localStorage.setItem('tos:tarjeta:sucursal', 'x1'); }); await pg.reload(); await pg.waitForSelector('[data-donde]'); await pg.evaluate(() => { window.__ninos = 3; }); await pg.click('[data-escanea]'); await pg.click('[data-n="2"]', { timeout: 9000 }); await pg.fill('#tfQuien', 'Beto'); await pg.click('.tf-atiende form button'); await pg.waitForSelector('.tf-estado.bien:has-text("dale 2")'); const p = (await llam(pg, 'v2_public_tarjeta_negocio')).at(-1); revisa('9. hermanos, sucursal y persona juntos', p.cuantos === 2 && p.branch_id === 'x1' && p.attended_by === 'Beto'); await pg.close(); }
for (const ancho of [390, 1280]) { const { pg, errs } = await abre('/marketing/beneficios/', '.bn-carta', { ancho }); await pg.click('[data-escaner="s1"]'); await pg.click('[data-sucursales="s1"]'); const guarda = () => pg.click('.bn-pie .cr-btn:last-child');
  await pg.fill('.bn-lugares [data-n]', 'Delta'); await pg.fill('.bn-lugares [data-d]', 'Blvd. Delta 109, León'); await pg.click('[data-otra-suc]'); await pg.fill('.bn-lugares li:last-child [data-n]', 'delta'); await guarda(); revisa('9. repetida avisa', /repetida/.test(await pg.textContent('.bn-error'))); await cabe(pg, `sucursales ${ancho}`); await foto(pg, `sucursales-hoja-${ancho}`, false);
  await pg.fill('.bn-lugares li:last-child [data-n]', 'Medina'); await pg.click('[data-otra-suc]'); await guarda(); await pg.waitForSelector('.bn-sucs:has-text("2 sucursales")'); revisa('9. guarda y no manda la vacía', (await llam(pg, 'v2_tarjeta_sucursales'))[0].branches.length === 2); await foto(pg, `sucursales-credencial-${ancho}`);
  await pg.click('[data-instrucciones="s1"]'); revisa('9. el mensaje a la marca lo explica', /elige tu sucursal/.test(await wa(pg)));
  await pg.click('[data-vista="usos"]'); revisa('9. usos por sucursal', /Sin sucursal/.test(await pg.textContent('#bnLista')) && /1uso1familia0clientes nuevos/.test(await pg.textContent('.bn-tres')), await pg.textContent('.bn-tres')); await cabe(pg, `usos por sucursal ${ancho}`); await foto(pg, `sucursales-usos-${ancho}`, false);
  await pg.click('[data-resumen="s1"]'); revisa('9. resumen para el dueño, sin nombres', /1 beneficio entregado\n• 1 familia\n• 0 clientes nuevos/.test(await wa(pg)) && /524770001111/.test(await wa(pg)) && !/Elena|FAM-/.test(await wa(pg)), await wa(pg));
  await pg.click('[data-f="suc:sin"]'); await pg.click('[data-f="marca:"]').catch(() => {}); revisa('9. sin errores', !errs.length, errs.join()); await pg.close(); }
{ const S = [{ nombre: 'Delta', direccion: 'Blvd. Delta 109, León, Gto.' }, { nombre: 'Medina', direccion: 'Blvd. Francisco Villa 427-A, León, Gto.' }], { pg } = await abre(`/tarjeta/#${'A'.repeat(24)}`, '.tf-pase', { tarjeta: { ...TARJETA, beneficios: [{ ...TARJETA.beneficios[1], sucursales: S }] } }); await pg.click('.tf-lugares summary'); revisa('9. la familia ve dónde ir', /Ver sus 2 sucursales/.test(await pg.textContent('#tf')) && /google\.com\/maps.*Blvd\.%20Delta/.test(await pg.getAttribute('.tf-lugares a', 'href'))); await cabe(pg, 'sucursales de la familia'); await foto(pg, 'sucursales-familia'); await pg.close(); }
// 8. Alguien de Marketing, sola y desde cero: marca nueva + beneficio en un formulario.
{ const { pg, errs } = await abre('/marketing/beneficios/', '.bn-carta'); await pg.click('[data-nuevo]'); await pg.selectOption('[name=sponsor]', 'nueva'); await pg.fill('[name=marca]', 'Heladería'); await pg.fill('[name=contacto]', 'Ana'); await pg.fill('[name=tel]', '477 555 1234'); await pg.fill('[name=title]', 'Helado gratis');
  await pg.click('.bn-pie .cr-btn:last-child'); await pg.waitForFunction(() => !document.getElementById('bnHoja').open); const m = (await llam(pg, 'v2_upsert_sponsor_admin'))[0], g = (await llam(pg, 'v2_tarjeta_beneficio'))[0];
  revisa('8. marca y beneficio de una vez', m.name === 'Heladería' && m.phone === '4775551234' && m.contact_name === 'Ana' && g.sponsor_id === 's9' && /Helado gratis/.test(await pg.textContent('#bnLista')) && !errs.length, errs.join()); await pg.close(); }
{ const { pg } = await abre(`/tarjeta/negocio/#m=${LIGA}`, '[data-escanea]', { sinCamara: true }); await pg.click('[data-escanea]'); await pg.waitForFunction(() => /Sin cámara/.test(document.getElementById('tf').textContent)); revisa('7. sin permiso dice qué hacer', /cámara normal/.test(await pg.textContent('#tf'))); await pg.close(); }
{ const { pg } = await abre(`/tarjeta/negocio/#m=${'Z'.repeat(24)}`, '.tf-estado.mal'); revisa('7. liga cambiada', /ya no sirve/.test(await pg.textContent('#tf')) && !(await pg.evaluate(() => localStorage.getItem('tos:tarjeta:clave')))); await pg.close(); }

revisa('csv: una fórmula no se ejecuta', usosCsv([{ at: HACE(1), brand: '=HYPERLINK("x")', benefit: 'a"b', folio: 'F', name: 'N' }]).includes(`"'=HYPERLINK(""x"")"`));
revisa('palabras: pausar', cambioEnPalabras({ type: 'card_benefit.paused', data: { title: 'X', brand: 'Y' } }) === 'Apagó "X" de Y');
revisa('resumen no cuenta anulados', resumen({ ...DATOS, uses: [{ ...DATOS.uses[0], voidedAt: HACE(0) }] }).usos === 0);
revisa('mensajes sin huecos', !/undefined|null/.test(mensajeFamilia({ nombre: '', liga: 'l' }) + mensajeMarca({ marca: 'M', liga: 'l', beneficios: DATOS.benefits })));
revisa('liga cortada', secretoDeLiga('#%E0%A4%A') === '' && quedan({ limite: null }) === '' && quedan({ limite: 1, periodo: 'siempre', quedan: 0 }) === 'Se agotó' && quedan({ limite: 1, usados: 1, periodo: 'siempre', quedan: 0 }) === 'Ya lo usaste');
const ENE = new Date('2027-01-01T05:30:00Z'), p = (v, k) => enPeriodo(v, k, ENE);
revisa('fechas en hora de México y mes pasado', p('2026-12-31T20:00:00Z', 'hoy') && p('2026-12-01T06:00:00Z', 'mes') && !p('2026-12-01T05:59:00Z', 'mes') && p('2026-12-01T05:59:00Z', 'pasado') && p('2026-10-31T12:00:00Z', 'antes') && enPeriodo('2026-12-15T12:00:00Z', 'pasado', new Date('2027-01-10T12:00:00Z')));
const FAM = { cards: [{ id: 'a', valid: true, kids: 2, family: ['a', 'b'] }, { id: 'b', valid: true, kids: 2, family: ['b', 'a'] }, { id: 'c', valid: true, kids: 1 }], uses: [{ benefitId: 'x', cardId: 'a', at: HACE(1) }, { benefitId: 'x', cardId: 'c', at: HACE(1) }] }, PN = { id: 'x', monthlyLimit: 1, limitPeriod: 'siempre', limitPer: 'nino' }, FN = q => quienes(q, PN).faltan.map(c => c.id).join();
revisa('por niño: falta un hermano, la familia sigue pendiente', FN(FAM) === 'a,b' && FN({ ...FAM, uses: [...FAM.uses, { benefitId: 'x', cardId: 'b', at: HACE(1) }] }) === '' && quienes(FAM, { ...PN, limitPer: 'familia' }).faltan.length === 0);
await nav.close(); srv.close();
console.log(fallos ? `Tarjeta humo FAILED · ${fallos} de ${corridas}` : `Tarjeta humo OK · ${corridas} revisiones: beneficios, envío, usos, historial, familia y negocio`);
process.exit(fallos ? 1 : 0);
