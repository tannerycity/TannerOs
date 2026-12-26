/* PATROCINIOS EN DOS MINUTOS (23/10/2026) en Chromium.
 *
 * Presidencia: "que Zul en dos minutos pueda ver todo". Se monta Patrocinios
 * con un Supabase falso (marcas parecidas a las reales) y se revisa:
 *   1. El marcador: marcas con nosotros, valor, falta cobrar y les debemos.
 *   2. "Hoy toca" pone arriba lo atrasado y lo que falta cobrar, y cada
 *      aviso lleva a donde se resuelve.
 *   3. El tablero: una tarjeta por marca con "Nos dan" y "Les damos".
 *   4. En la ficha se palomea lo entregado sin cambiar de pestaña.
 *   5. "Marcas" junta etapas y búsqueda; sólo salen etapas con marcas.
 *   6. En el celular no se sale la página.
 *   7. El reporte para la marca se arma y se comparte.
 *   8. Palomear ofrece la foto; "Lo que sigue" trae acciones a un toque.
 *   9. Acuerdos: el vigente arriba, borradores plegados; editor compacto.
 *  10-14. Meta en efectivo, seguimiento de entregables, venta aparte, descartar
 *      borrador, activos con filtros, propuesta sin precios internos y audiencia.
 *  18-22. (25/10/2026, "súper ultra mega sencillo") Vender abre primero: catálogo
 *      por categorías y carrito; cotizar con tope de 10%; enviar la cotización en
 *      PDF; editar pagos, métricas y seguimiento; archivar y recuperar marcas;
 *      liberar un lugar del uniforme.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/patrocinadores/') p = '/v2/patrocinadores/index.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const it = (id, ag, direction, type, description, fulfilled, estimatedValue = null) => ({ id, agreementId: ag, direction, type, description, fulfilled, estimatedValue });
const DATOS = {
  sponsors: [
    { id:'s-trapo', name:'Don Trapo', stage:'active', status:'active', relationshipType:'sponsorship', phone:'+524772408403', contactName:'Luis Escobedo', nextAction:'Cobro de la segunda parte', nextActionAt:'2020-08-11T18:00:00Z', ownerName:'Zul', logoPath:null },
    { id:'s-tremor', name:'Tremor', stage:'active', status:'active', relationshipType:'sponsorship', ownerName:'Zul' },
    { id:'s-dis', name:'Disonante', stage:'paused', status:'negotiation', relationshipType:'sponsorship', contactName:'Felipe Serdio' },
    { id:'s-cafe', name:'Café Central', stage:'talking', status:'negotiation', relationshipType:'exchange' },
  ],
  agreements: [
    { id:'a-trapo', sponsorId:'s-trapo', status:'active', monetaryValue:15000, startsOn:'2026-06-22', endsOn:'2099-12-31' },
    { id:'a-trapo2', sponsorId:'s-trapo', status:'draft', monetaryValue:15000 },
    { id:'a-trapo3', sponsorId:'s-trapo', status:'draft', monetaryValue:null },
    { id:'a-tremor', sponsorId:'s-tremor', status:'draft', monetaryValue:null },
    { id:'a-dis', sponsorId:'s-dis', status:'draft', monetaryValue:40000 },
  ],
  agreementItems: [
    it('i1','a-trapo2','receive','money','$15,000 pesos',false,15000),
    it('i2','a-trapo2','give','banner','Lona premium 3x2',true),
    it('i3','a-trapo2','give','activation','Activación en la Gran Final',false),
    it('i4','a-tremor','receive','product','40 jerseys',true),
    it('i5','a-tremor','receive','product','Sesión de fotos',false),
    it('i6','a-tremor','give','jersey','Presencia en jerseys',false),
    { ...it('i7','a-tremor','give','social','Publicaciones en redes',false), quantity:20, deliveredQuantity:7, frequency:'anual', externalRef:'OBL-006' },
    { ...it('i8','a-tremor','give','other','Paquete audiovisual $8,000',false), auditStatus:'venta_aparte', externalRef:'OBL-014' },
    { ...it('i9','a-trapo','give','jersey','Logo en pecho del uniforme oficial',true), assetId:'u1' },
  ],
  payments: [{ id:'p1', agreementId:'a-trapo', amount:7500, paidOn: new Date().toISOString().slice(0, 7) + '-02' }],
  assets: [
    { id:'as1', name:'Reel Instagram', category:'content', entity:'TC', channel:'Instagram', unit:'reel', family:'Contenido', validation:'CONFIGURABLE', price:2500, priceStatus:'aprobado', availability:'available', description:'Video vertical con marca', internalNotes:'NOTA SECRETA DEL CONTRATO' },
    { id:'as2', name:'Frente Españita 1', category:'park', entity:'TCP', channel:'Presencial', unit:'espacio', family:'Espacio físico', validation:'PENDIENTE', price:null, priceStatus:'por_cotizar', availability:'available', description:'Espacio físico' },
    { id:'u1', name:'Logo en pecho', category:'uniforms', entity:'TC', channel:'Jersey oficial', unit:'temporada', family:'Uniforme', externalRef:'TC-JER-PECHO', price:20000, priceStatus:'propuesta', availability:'occupied', description:'Logo' },
    { id:'u2', name:'Logo en manga derecha', category:'uniforms', entity:'TC', channel:'Jersey oficial', unit:'temporada', family:'Uniforme', externalRef:'TC-JER-MANGA-DER', price:7500, priceStatus:'propuesta', availability:'available', description:'Logo' },
    { id:'u3', name:'Logo en short izquierdo', category:'uniforms', entity:'TC', channel:'Short oficial', unit:'temporada', family:'Uniforme', externalRef:'TC-JER-SHORT-IZQ', price:5000, priceStatus:'propuesta', availability:'available', description:'Logo' },
    { id:'as3', name:'Paquete Tanner Local', category:'other', entity:'AMBOS', channel:'Multicanal', unit:'por mes', family:'Paquete', validation:'PROPUESTO', price:3000, priceStatus:'propuesta', availability:'available', description:'Paquete físico + digital' },
  ],
  socialMetrics: [
    { id:'m1', entity:'TC', channel:'Instagram', metric:'reproducciones', value:146981, unit:'conteo', window:'90 días', periodStart:null, periodEnd:'2026-10-21', source:'Pantallas', validation:'CONFIRMADO', notes:'Reproducciones, no personas únicas' },
    { id:'m2', entity:'TCP', channel:'Facebook', metric:'visualizaciones', value:49800, unit:'aprox. conteo', window:'28 días', periodStart:'2026-09-26', periodEnd:'2026-10-23', source:'Meta Business Suite', validation:'APROXIMADO', notes:null },
  ],
  socialAccounts: [{ id:'c1', entity:'TC', platform:'TikTok', baseline:'Sin métricas reportadas', pending:'No inventar perfil' }],
  cashGoalMonthly: 30000,
  movements: [{ id:'mv1', sponsorId:'s-tremor', type:'call', result:'Llamé para la sesión de fotos', occurredAt:'2026-10-20T18:00:00Z' }], itemEvidence: [],
  archivedSponsors: [{ id:'s-vieja', name:'Marca Vieja', archivedAt:'2026-09-01T12:00:00Z' }],
  isPresidency: false,
};
const QUOTES = [{ id:'q1', folio:'COT-2026-001', sponsorId:'s-tremor', sponsorName:'Tremor', status:'draft', approvalStatus:'none', subtotal:11800, discountAmount:0, discountPct:0, total:11800,
  validUntil:'2099-12-31', createdByName:'Zul', items:[{ assetId:'as1', description:'Reel Instagram', unitPrice:2500, quantity:1, unit:'reel' },
  { assetId:'u2', description:'Logo en manga derecha', unitPrice:7500, quantity:1, unit:'temporada' }, { assetId:'as2', description:'Frente Españita 1', unitPrice:1800, quantity:1, unit:'espacio' }] },
  { id:'q9', folio:'COT-2026-009', sponsorId:'s-dis', sponsorName:'Disonante', status:'sent', approvalStatus:'none', subtotal:5000, discountAmount:0, discountPct:0, total:5000,
    sentAt:'2020-01-01T12:00:00Z', validUntil:'2099-12-31', items:[{ assetId:'as1', description:'Reel Instagram', unitPrice:2500, quantity:2, unit:'reel' }] }];
const FAKE = `
  window.__rpc=[];const D=${JSON.stringify(DATOS)};
  export function createClient(){return{auth:{getSession:async()=>({data:{session:{user:{id:'u-zul'}}}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    storage:{from:()=>({createSignedUrls:async(ps)=>({data:ps.map(p=>({path:p,signedUrl:'/logo-prueba.png',error:null})),error:null}),createSignedUrl:async(p)=>({data:{signedUrl:'/logo-prueba.png'},error:null}),
      upload:async(p)=>{window.__subidas=(window.__subidas||[]).concat(p);return{data:{path:p},error:null};},remove:async()=>({data:[],error:null})})},
    rpc:async(n,p={})=>{window.__rpc.push({n,p:JSON.parse(JSON.stringify(p))});const ok=d=>({data:d,error:null});
      const Q=window.__q||(window.__q=${JSON.stringify(QUOTES)});
      if(n==='v2_sponsor_quotes')return ok({discountCapPct:10,isPresidency:false,quotes:Q});
      if(n==='v2_save_sponsor_quote'){const sub=p.items.reduce((a,i)=>a+i.unitPrice*i.quantity,0);const d=p.discount_type==='pct'?sub*p.discount_value/100:(p.discount_value||0);const pct=Math.round(d/sub*10000)/100;
        const q={id:'q'+(Q.length+1),folio:'COT-2026-00'+(Q.length+1),sponsorId:p.sponsor_id,sponsorName:p.prospect_name||'Marca',prospectName:p.prospect_name,status:'draft',approvalStatus:pct>10?'pending':'none',subtotal:sub,discountType:p.discount_type,discountValue:p.discount_value,discountAmount:d,discountPct:pct,total:sub-d,items:p.items};Q.unshift(q);return ok(q);}
      if(n==='v2_set_sponsor_quote_status'){const q=Q.find(x=>x.id===p.quote_id);q.status=p.status;return ok(q);}
      if(n==='v2_my_context')return ok([{organization_id:'o1',organization_name:'Tannery City FC',role:'Operaciones'}]);
      if(n==='v2_my_modules')return ok([{module_code:'sponsors',enabled:true,can_read:true,can_write:true}]);
      if(n==='v2_sponsor_admin')return ok(window.__extraPagos?{...D,payments:D.payments.concat(window.__extraPagos)}:D);
      if(n==='v2_bi_serie')return window.__serie?ok(window.__serie):{data:null,error:{message:'Not authorized'}};
      if(n==='v2_upsert_sponsor_admin')return ok(p.sponsor_id||'s-nueva');
      if(n==='v2_set_sponsor_logo')return ok({id:p.sponsor_id,logoPath:p.logo_path,logoBucket:'tanneros-private'});
      if(n==='v2_set_sponsor_item_fulfillment'){const i=D.agreementItems.find(x=>x.id===p.item_id);if(i)i.fulfilled=p.fulfilled;return ok(true);}
      if(n==='v2_sponsor_funded_players'||n==='v2_club_people'||n==='v2_billing_players')return ok([]);
      return ok(null);}}}`;
// jsPDF de mentira: guarda lo que se escribe para revisar el reporte.
const JSPDF = `export class jsPDF{constructor(){window.__pdf=[];this.internal={pageSize:{getWidth:()=>612,getHeight:()=>792},getNumberOfPages:()=>1};}
  text(t){window.__pdf.push([].concat(t).join(' '));}getTextWidth(t){return String(t).length*6;}splitTextToSize(t){return [String(t)];}
  output(){return new Blob(['%PDF'],{type:'application/pdf'});}save(n){window.__guardado=n;}}
  for(const m of ['addPage','addImage','setFont','setFontSize','setTextColor','setFillColor','setDrawColor','setLineWidth','rect','roundedRect','circle','line','setPage'])jsPDF.prototype[m]=function(){};`;
// Un PNG de 2x1 de verdad, para que el navegador lo pueda leer y reescalar.
const LOGO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwHwQZGBgAJPYE/BVNiDwAAAAASUVORK5CYII=', 'base64');
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });
let fallos = 0, corridas = 0;
const revisa = (n, ok, d) => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d ? `\n   ${d}` : ''}`); } };
async function abre(ancho, extraPagos = null) {
  const pg = await nav.newPage({ viewport:{ width:ancho, height:900 } });
  if (extraPagos) await pg.addInitScript(x => { window.__extraPagos = x; }, extraPagos);
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127)/, r => r.abort());
  await pg.route('**/v2/supabase-client.js', r => r.fulfill({ contentType:'text/javascript', body:FAKE }));
  await pg.route('**/logo-prueba.png', r => r.fulfill({ contentType:'image/png', body:LOGO }));
  await pg.route('**/v2/branding-auto.js', r => r.fulfill({ contentType:'text/javascript', body:'' }));
  await pg.route(/\/vendor\/jspdf\.mjs/, r => r.fulfill({ contentType:'text/javascript', body:JSPDF }));
  await pg.goto(`${BASE}/patrocinadores/`, { waitUntil:'networkidle' });
  await pg.waitForSelector('#view:not(.hidden)', { timeout:8000 });
  return { pg, errs };
}
const txt = async (pg, sel) => (await pg.textContent(sel)).replace(/\s+/g, ' ').trim();

{
  const { pg, errs } = await abre(1280);
  revisa('18. abre en Vender: el catálogo, no la administración', await pg.isVisible('#assetsView') && await pg.isHidden('#summaryView') && /Vender/.test(await txt(pg, '.module-nav .active')), await txt(pg, '.module-nav .active'));
  const filtros = await pg.$$eval('#assetFilters [data-filtro]', xs => xs.map(x => x.dataset.filtro));
  revisa('18. cinco categorías: uniforme, complejo, redes, eventos y paquetes', JSON.stringify(filtros) === '["all","uniforms","park","digital","sports","other"]', JSON.stringify(filtros));
  revisa('18. contenido se cuenta en Redes y contenido', /Redes y contenido 1/.test(await txt(pg, '#assetFilters')), await txt(pg, '#assetFilters'));
  revisa('18. cada tarjeta con su precio y su botón de agregar', /\$2,500 por reel/.test(await txt(pg, '#assetList')) && /\$3,000\/mes · propuesta/.test(await txt(pg, '#assetList')) && (await pg.$$('#assetList [data-carrito]')).length === 5, await txt(pg, '#assetList'));
  revisa('18. sin foto, la tarjeta invita a subirla', (await pg.$$('#assetList .pt-prod-sinfoto')).length === 6 && /\+ Foto/.test(await txt(pg, '#assetList .pt-prod-sinfoto')));
  revisa('18. lo ocupado no se puede agregar', await pg.isDisabled('#assetList [data-asset-id="u1"] .pt-agregar'));
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/patrocinios-vender.png`, fullPage:true });
  await pg.click('.module-nav [data-view="summary"]');
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/patrocinios-hoy.png`, fullPage:true });
  revisa('1. efectivo del mes contra la meta de $30,000', await txt(pg, '#ptEfectivo') === '$7,500' && /meta \$30,000 · faltan \$22,500/.test(await txt(pg, '#ptEfectivoSub')), await txt(pg, '#ptEfectivoSub'));
  revisa('1. la especie va aparte y no cuenta para la meta', await txt(pg, '#ptEspecie') === '1 de 2' && /no cuenta para la meta/.test(await txt(pg, '#ptEspecieSub')), await txt(pg, '#ptEspecie'));
  revisa('1. marcas con nosotros: 2 (la pausada y la de plática no)', /2 con nosotros/.test(await txt(pg, '#ptMarcasSub')), await txt(pg, '#ptMarcasSub'));
  revisa('1. falta cobrar lo que no se ha pagado', await txt(pg, '#ptPorCobrar') === '$7,500', await txt(pg, '#ptPorCobrar'));
  revisa('1. les debemos 3 compromisos (la venta aparte no cuenta)', await txt(pg, '#ptDebemos') === '3', await txt(pg, '#ptDebemos'));
  revisa('2. muestra 6 y deja ver todos', (await pg.$$('#nextList .pt-aviso')).length === 6 && /Ver los 8/.test(await txt(pg, '#ptVerTodo')), await txt(pg, '#ptVerTodo'));
  await pg.click('#ptVerTodo');
  const avisos = await pg.$$eval('#nextList .pt-aviso', xs => xs.map(x => x.className.match(/nivel-\w+/)[0] + '|' + x.textContent.replace(/\s+/g, ' ')));
  revisa('2. lo atrasado y lo por cobrar salen arriba', /nivel-alta/.test(avisos[0]) && /nivel-alta/.test(avisos[1]) && avisos.slice(0, 2).some(a => /atrasado desde el 11 ago/.test(a)) && avisos.slice(0, 2).some(a => /Falta cobrar \$7,500/.test(a)), JSON.stringify(avisos));
  revisa('23. la cotización enviada sin respuesta sale en Hoy toca', avisos.some(a => /COT-2026-009 enviada hace \d+ días sin respuesta/.test(a)), JSON.stringify(avisos));
  revisa('2. avisa del borrador y de la marca sin siguiente paso', avisos.some(a => /Tremor.*Borrador/.test(a)) && avisos.some(a => /Café Central.*siguiente paso/.test(a)), JSON.stringify(avisos));
  revisa('2. lo atrasado trae WhatsApp', (await pg.$$('#nextList .pt-aviso.nivel-alta .next-wa-btn')).length >= 1);
  const cartas = await pg.$$eval('#ptTablero .pt-marca', xs => xs.map(x => x.querySelector('strong').textContent));
  revisa('3. el tablero pone primero las marcas con nosotros', cartas[0] === 'Don Trapo' && cartas[1] === 'Tremor' && cartas.length === 4, JSON.stringify(cartas));
  const tremor = await txt(pg, '#ptTablero .pt-marca[data-sponsor-id="s-tremor"]');
  revisa('3. la tarjeta dice cuánto nos dan y cuánto les damos', /Nos dan\s*1 de 2/.test(tremor) && /Les damos\s*0 de 2/.test(tremor) && /Intercambio en especie/.test(tremor), tremor);
  // Aviso de cobrar abre la ficha en el acuerdo con sus pagos.
  await pg.click('#nextList .pt-aviso-main:has-text("Falta cobrar")');
  await pg.waitForTimeout(200);
  revisa('2. "Registrar pago" abre los pagos de esa marca', await pg.isVisible('#paymentsModal') && await pg.isVisible('#brandDrawer'));
  await pg.click('#paymentList .edit-payment-button');
  revisa('21. editar un pago llena el formulario', await pg.inputValue('#paymentAmount') === '7500' && /Guardar cambios/.test(await txt(pg, '#savePayment')));
  await pg.fill('#paymentAmount', '8000');
  await pg.click('#savePayment');
  await pg.waitForTimeout(300);
  const ep = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_update_sponsor_payment').pop()?.p);
  revisa('21. y guarda la corrección del mismo pago', ep?.payment_id === 'p1' && ep?.amount === 8000, JSON.stringify(ep));
  await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  // Palomear desde la ficha.
  await pg.click('#ptTablero .pt-marca[data-sponsor-id="s-tremor"]');
  await pg.waitForSelector('#brandDrawer:not(.hidden)');
  revisa('4. la ficha abre con lo que sigue y lo que nos dan / les damos', await pg.isVisible('#brandExchangeSummary .fulfillment-toggle') && /Lo que sigue/.test(await txt(pg, '#brandSummaryBody')));
  await pg.check('#brandExchangeSummary .fulfillment-toggle[data-item-id="i6"]');
  await pg.waitForFunction(() => /Le subes una foto/.test(document.body.innerText), null, { timeout:4000 }).catch(() => {});
  revisa('8. al entregar algo a la marca, ofrece subir la foto', /Le subes una foto/.test(await pg.evaluate(() => document.body.innerText)));
  await pg.click('.tosdlg-cancel');
  await pg.waitForTimeout(150);
  revisa('8. y el renglón queda con su botón "+ Foto"', (await pg.$$('#brandExchangeSummary [data-foto-item="i6"]')).length === 1);
  const r = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_set_sponsor_item_fulfillment').pop()?.p);
  revisa('4. palomear manda el cumplimiento', r?.item_id === 'i6' && r?.fulfilled === true, JSON.stringify(r));
  revisa('4. y el marcador baja a 2 compromisos', await txt(pg, '#ptDebemos') === '2', await txt(pg, '#ptDebemos'));
  const damos = await txt(pg, '#brandExchangeSummary');
  revisa('10. la venta aparte no está en "Les damos" y se aclara abajo', !/Paquete audiovisual \$8,000Pendiente/.test(damos) && /Fuera del patrocinio \(venta aparte\): Paquete audiovisual/.test(damos), damos);
  revisa('10. el entregable dice cuánto va: 7 de 20', /7 de 20 · anual/.test(damos), damos);
  await pg.click('#brandExchangeSummary [data-track-item="i7"]');
  await pg.waitForSelector('#trackModal:not(.hidden)', { timeout:3000 });
  await pg.waitForFunction(() => document.getElementById('trackItemId').value === 'i7');
  // Se espera a que el modal termine de abrir (foco incluido) antes de escribir.
  await pg.waitForTimeout(250);
  await pg.fill('#trackDelivered', '8');
  await pg.fill('#trackUrl', 'https://instagram.com/p/abc');
  await pg.waitForFunction(() => document.getElementById('trackUrl').value === 'https://instagram.com/p/abc', null, { timeout:2000 }).catch(() => {});
  const antes = await pg.evaluate(() => [document.getElementById('trackUrl').value, document.getElementById('trackDelivered').value]);
  await pg.click('#saveTrack');
  await pg.waitForTimeout(300);
  const tr = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_set_sponsor_item_tracking').pop()?.p);
  revisa('10. el seguimiento guarda entregado y link', tr?.item_id === 'i7' && tr?.delivered_quantity === 8 && tr?.evidence_url === 'https://instagram.com/p/abc', JSON.stringify(tr) + ' antes=' + JSON.stringify(antes));
  revisa('8. "Lo que sigue" trae acciones a un toque', await pg.isVisible('#brandSummaryBody [data-rapida="avance"]'));
  await pg.click('#brandSummaryBody [data-rapida="avance"]');
  revisa('8. "Definir qué sigue" abre el registro de avance', await pg.isVisible('#movementModal'));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  await pg.click('[data-drawer-view="brand-followup"]');
  await pg.click('#movementList [data-mov-anula="mv1"]');
  await pg.waitForSelector('.tosdlg', { timeout:3000 });
  await pg.click('.tosdlg-btn:not(.tosdlg-cancel)');
  await pg.waitForTimeout(250);
  const mv = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_update_sponsor_movement').pop()?.p);
  revisa('21. un seguimiento capturado por error se anula', mv?.movement_id === 'mv1' && mv?.voided === true, JSON.stringify(mv));
  await pg.click('[data-drawer-view="brand-summary"]');
  // Reporte para la marca (24/10/2026): se arma y ofrece compartir.
  await pg.click('#sponsorReportButton');
  await pg.waitForFunction(() => /Reporte listo/.test(document.body.innerText), null, { timeout:6000 }).catch(() => {});
  const pdf = await pg.evaluate(() => (window.__pdf || []).join(' | '));
  revisa('7. el reporte trae la marca y lo entregado', /Tremor/.test(pdf) && /Entregado/.test(pdf) && /Presencia en jerseys/.test(pdf), pdf.slice(0, 300));
  revisa('7. y nunca dice Pendiente', !/Pendiente/.test(pdf), pdf);
  revisa('7. pide un toque para compartir', /Reporte listo/.test(await pg.evaluate(() => document.body.innerText)));
  await pg.evaluate(() => { navigator.canShare = undefined; });
  await pg.click('.tosdlg-btn:not(.tosdlg-cancel)');
  await pg.waitForTimeout(200);
  revisa('7. sin compartir nativo, lo descarga con su nombre', await pg.evaluate(() => window.__guardado) === 'Reporte-Tremor-' + new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) + '.pdf', await pg.evaluate(() => window.__guardado));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  await pg.click('#ptTablero .pt-marca[data-sponsor-id="s-trapo"]');
  await pg.click('[data-drawer-view="brand-agreement"]');
  revisa('9. acuerdos: el vigente y los borradores plegados', (await pg.$$('#brandAgreementList .agreement-card')).length === 1 && /Ver 2 acuerdos más/.test(await txt(pg, '#brandAgreementList')), await txt(pg, '#brandAgreementList'));
  await pg.click('.pt-mas-acuerdos');
  revisa('9. y se despliegan al tocar', (await pg.$$('#brandAgreementList .agreement-card')).length === 3);
  await pg.click('#brandAgreementList [data-descartar="a-trapo2"]');
  await pg.waitForSelector('.tosdlg', { timeout:3000 });
  await pg.click('.tosdlg-btn:not(.tosdlg-cancel)');
  await pg.waitForTimeout(300);
  const ds = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_save_sponsor_agreement').pop()?.p);
  revisa('11. descartar el borrador lo cancela sin perder sus elementos', ds?.agreement_id === 'a-trapo2' && ds?.status === 'cancelled' && ds?.given_items?.map(i => i.id).join() === 'i2,i3' && ds?.received_items?.[0]?.id === 'i1', JSON.stringify(ds));
  await pg.click('.edit-agreement-button >> nth=0');
  revisa('9. cada elemento del acuerdo es compacto: qué es, arriba', (await pg.$$('#agreementModal .item-editor-head .item-description')).length >= 1 && (await pg.$$('#agreementModal .pt-item-mas')).length >= 1);
  await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  await pg.click('.module-nav [data-view="assets"]');
  await pg.click('#priceListButton');
  revisa('15. lista de precios: todos los activos en una tabla', (await pg.$$('#priceList [data-precio-id]')).length === 6 && await pg.isHidden('#assetList'));
  await pg.fill('#priceList [data-precio-id="as2"] [data-campo="price"]', '2000');
  await pg.selectOption('#priceList [data-precio-id="as2"] [data-campo="status"]', 'aprobado');
  await pg.click('#priceList [data-precio-id="as2"] [data-guardar-precio]');
  await pg.waitForTimeout(300);
  const pr = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_upsert_sponsor_asset_admin').pop()?.p);
  revisa('15. guardar cambia precio y estado sin tocar lo demás', pr?.asset_id === 'as2' && pr?.price === 2000 && pr?.price_status === 'aprobado' && pr?.entity === 'TCP' && pr?.unit === 'espacio', JSON.stringify(pr));
  await pg.click('#priceListButton');
  // Carrito y cotización.
  await pg.click('#assetList [data-carrito="as1"]');
  await pg.click('#assetList [data-carrito="as3"]');
  revisa('19. el carrito suma lo agregado', await pg.isVisible('#cartBar') && /2 espacios/.test(await txt(pg, '#cartCount')) && /\$5,500/.test(await txt(pg, '#cartTotal')), await txt(pg, '#cartBar'));
  revisa('19. la tarjeta agregada se marca', /Agregado/.test(await txt(pg, '#assetList [data-asset-id="as1"] .pt-agregar')));
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/patrocinios-carrito.png` });
  await pg.click('#cartQuote');
  await pg.waitForSelector('#quoteModal:not(.hidden)', { timeout:3000 });
  await pg.selectOption('#quoteSponsor', '__nueva');
  await pg.fill('#quoteProspect', 'Ferretería del Centro');
  await pg.fill('#quoteLines [data-linea="0"] [data-campo="quantity"]', '4');
  revisa('19. cambiar la cantidad recalcula', /Total \$13,000/.test(await txt(pg, '#quoteTotals')), await txt(pg, '#quoteTotals'));
  revisa('19. Zul no cambia el precio del catálogo', (await pg.$$('#quoteLines [data-campo="unitPrice"]')).length === 0);
  await pg.fill('#quoteDiscount', '15');
  revisa('19. arriba del 10% avisa que autoriza Presidencia', await pg.isVisible('#quoteWarn') && /Presidencia tiene que autorizarla/.test(await txt(pg, '#quoteWarn')) && /Total \$11,050/.test(await txt(pg, '#quoteTotals')), await txt(pg, '#quoteWarn'));
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/patrocinios-cotizar.png` });
  await pg.click('#saveQuote');
  await pg.waitForFunction(() => /falta autorización/.test(document.body.innerText), null, { timeout:4000 }).catch(() => {});
  const sq = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_save_sponsor_quote').pop()?.p);
  revisa('19. guarda marca nueva, renglones y descuento', sq?.sponsor_id === null && sq?.prospect_name === 'Ferretería del Centro' && sq?.discount_type === 'pct' && sq?.discount_value === 15
    && sq?.items?.length === 2 && sq.items[0].quantity === 4 && sq.items[0].assetId === 'as1', JSON.stringify(sq));
  revisa('19. y avisa que falta la autorización', /falta autorización/.test(await pg.evaluate(() => document.body.innerText)));
  await pg.click('.tosdlg-btn'); await pg.waitForTimeout(150);
  revisa('20. queda en Cotizaciones como Por autorizar, sin enviar', await pg.isVisible('#quotesView') && /Por autorizar/.test(await txt(pg, '#quoteList .pt-cot:first-child')) && !(await pg.$('#quoteList .pt-cot:first-child [data-cot-accion="enviar"]')), await txt(pg, '#quoteList'));
  revisa('20. el badge cuenta lo que espera a Presidencia', await txt(pg, '#quotesBadge') === '1');
  revisa('19. el carrito se vacía al guardar', await pg.isHidden('#cartBar'));
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/patrocinios-cotizaciones.png`, fullPage:true });
  await pg.click('#quoteList [data-cot="q1"] [data-cot-accion="enviar"]');
  await pg.waitForFunction(() => /PDF listo/.test(document.body.innerText), null, { timeout:6000 }).catch(() => {});
  const cpdf = await pg.evaluate(() => (window.__pdf || []).join(' | '));
  revisa('20. el PDF lleva folio, cada precio cotizado y la inversión', /Cotización COT-2026-001/.test(cpdf) && /Tu inversión/.test(cpdf) && /\$7,500 por temporada/.test(cpdf) && /Total/.test(cpdf) && /\$11,800/.test(cpdf), cpdf.slice(0, 500));
  revisa('13. nunca salen las notas internas', !/NOTA SECRETA/.test(cpdf));
  revisa('13. la audiencia va con su periodo y fuente, sin sumar', /Reproducciones/.test(cpdf) && /aprox\. 49,800/.test(cpdf) && /Meta Business Suite/.test(cpdf), cpdf);
  await pg.evaluate(() => { navigator.canShare = undefined; });
  await pg.click('.tosdlg-btn:not(.tosdlg-cancel)');
  await pg.waitForTimeout(300);
  const st = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_set_sponsor_quote_status').pop()?.p);
  revisa('20. al compartir queda Enviada', st?.quote_id === 'q1' && st?.status === 'sent' && /^Cotizacion-COT-2026-001-Tremor/.test(await pg.evaluate(() => window.__guardado) || ''), JSON.stringify(st) + ' ' + await pg.evaluate(() => window.__guardado));
  await pg.click('.module-nav [data-view="assets"]');
  await pg.click('#assetFilters [data-filtro="uniforms"]');
  const resumen = await txt(pg, '#uniformSummary');
  revisa('16. uniforme: vendido y disponible por temporada', /\$20,000 vendido/.test(resumen) && /\$12,500 disponible/.test(resumen) && /precios en propuesta/.test(resumen), resumen);
  revisa('16. cada lugar en su vista (el short va con el frente), con la marca que lo tiene', (await pg.$$('#uniformMap .pt-lugar')).length === 3 && /Don Trapo/.test(await txt(pg, '#uniformMap .frente')) && (await pg.$$('#uniformMap .pt-uni-pieza')).length === 2 && /\$5,000/.test(await txt(pg, '#uniformMap .frente')), await txt(pg, '#uniformMap'));
  await pg.click('#uniformMap [data-lugar="u2"]');
  await pg.waitForSelector('#spotModal:not(.hidden)', { timeout:3000 });
  revisa('16. un lugar libre dice Disponible', /Disponible/.test(await txt(pg, '#spotBody')));
  await pg.selectOption('#spotSponsor', 's-tremor');
  await pg.click('#spotAssign');
  await pg.waitForTimeout(400);
  const asg = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_save_sponsor_agreement').pop()?.p);
  const nuevoU = asg?.given_items?.find(i => i.assetId === 'u2');
  revisa('16. asignar entra en Les damos de su acuerdo sin perder lo demás', asg?.agreement_id === 'a-tremor' && nuevoU && !nuevoU.id && asg.given_items.filter(i => i.id).map(i => i.id).join() === 'i6,i7,i8', JSON.stringify(asg));
  const occ = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_upsert_sponsor_asset_admin').pop()?.p);
  revisa('16. y el lugar queda ocupado', occ?.asset_id === 'u2' && occ?.availability === 'occupied', JSON.stringify(occ));
  await pg.click('.close-workspace-modal').catch(() => {}); await pg.keyboard.press('Escape');
  await pg.click('#uniformMap [data-lugar="u1"]');
  await pg.waitForSelector('#spotModal:not(.hidden)', { timeout:3000 });
  revisa('17. el lugar ocupado ofrece subir el logo de la marca', /Subir logo de Don Trapo/.test(await txt(pg, '#spotBody')));
  await pg.setInputFiles('[data-logo-sube="s-trapo"]', { name:'logo.png', mimeType:'image/png', buffer:LOGO });
  await pg.waitForFunction(() => window.__rpc.some(x => x.n === 'v2_set_sponsor_logo'), null, { timeout:5000 }).catch(() => {});
  const lg = await pg.evaluate(() => ({ p: window.__rpc.filter(x => x.n === 'v2_set_sponsor_logo').pop()?.p, up: window.__subidas || [] }));
  revisa('17. el logo se sube a la carpeta de la marca y se guarda', lg.p?.sponsor_id === 's-trapo' && /^organizations\/o1\/sponsors\/logos\/s-trapo\/logo-\d+\.(webp|png)$/.test(lg.p?.logo_path || '') && lg.up.includes(lg.p?.logo_path), JSON.stringify(lg));
  await pg.waitForSelector('#uniformMap .pt-lugar.con-logo img[src]', { timeout:3000 }).catch(() => {});
  revisa('17. en la playera se ve el logo, no el nombre', !!(await pg.$('#uniformMap [data-lugar="u1"].con-logo img[src]')), await pg.innerHTML('#uniformMap .frente').catch(() => ''));
  revisa('22. el lugar ocupado se puede liberar', await pg.isVisible('#spotFree'));
  await pg.click('#spotFree');
  await pg.waitForSelector('.tosdlg', { timeout:3000 });
  await pg.click('.tosdlg-btn:not(.tosdlg-cancel)');
  await pg.waitForTimeout(400);
  const lib = await pg.evaluate(() => ({ a: window.__rpc.filter(x => x.n === 'v2_save_sponsor_agreement').pop()?.p, u: window.__rpc.filter(x => x.n === 'v2_upsert_sponsor_asset_admin').pop()?.p }));
  revisa('22. liberar quita el lugar del acuerdo y lo deja disponible', lib.a?.agreement_id === 'a-trapo' && !lib.a.given_items.some(i => i.assetId === 'u1') && lib.u?.asset_id === 'u1' && lib.u?.availability === 'available', JSON.stringify(lib));
  await pg.click('#audienceButton');
  const aud = await txt(pg, '#audienceList');
  revisa('14. audiencia por entidad y red con validación', /Tannery City FC/.test(aud) && /Instagram/.test(aud) && /CONFIRMADO/.test(aud) && /APROXIMADO/.test(aud) && /Sin datos todavía/.test(aud), aud);
  await pg.click('#audienceList [data-metrica="m1"]');
  revisa('21. corregir un dato abre con sus valores y no deja cambiar la red', await pg.inputValue('#metricValue') === '146981' && await pg.isDisabled('#metricChannel') && await pg.isVisible('#voidMetric'));
  await pg.fill('#metricValue', '150000');
  await pg.click('#saveMetric');
  await pg.waitForTimeout(300);
  const um = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_update_social_metric').pop()?.p);
  revisa('21. y se guarda sobre el mismo dato', um?.metric_id === 'm1' && um?.value === 150000 && um?.voided === false, JSON.stringify(um));
  await pg.click('.module-nav [data-view="summary"]');
  revisa('5. Marcas junta lo de hoy y la lista completa', await pg.isVisible('#summaryView') && await pg.isVisible('#routeView'));
  revisa('22. las archivadas se pueden recuperar', await pg.isVisible('#archivedBox') && /Marca Vieja/.test(await txt(pg, '#archivedList')));
  await pg.click('#archivedBox summary');
  await pg.click('#archivedList [data-recupera="s-vieja"]');
  await pg.waitForTimeout(250);
  const rc = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_set_sponsor_archived').pop()?.p);
  revisa('22. recuperar la regresa', rc?.sponsor_id === 's-vieja' && rc?.archived === false, JSON.stringify(rc));
  await pg.click('#ptTablero .pt-marca[data-sponsor-id="s-cafe"]');
  await pg.waitForSelector('#brandDrawer:not(.hidden)');
  revisa('22. la ficha ofrece archivar; quitar del todo sólo Presidencia', await pg.isVisible('#brandSummaryBody [data-marca-archiva]') && !(await pg.$('#brandSummaryBody [data-marca-quita]')));
  await pg.click('#brandSummaryBody [data-marca-archiva]');
  await pg.waitForSelector('.tosdlg', { timeout:3000 });
  await pg.click('.tosdlg-btn:not(.tosdlg-cancel)');
  await pg.waitForTimeout(250);
  const ar = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_set_sponsor_archived').pop()?.p);
  revisa('22. archivar una marca', ar?.sponsor_id === 's-cafe' && ar?.archived === true, JSON.stringify(ar));
  const etapas = await pg.$$eval('#stageRail [data-stage]', xs => xs.map(x => x.dataset.stage));
  revisa('5. sólo las etapas con marcas', JSON.stringify(etapas) === '["all","talking","active","paused"]', JSON.stringify(etapas));
  await pg.fill('#brandSearch', 'felipe');
  revisa('5. la búsqueda filtra por contacto', (await pg.$$eval('#routeList .brand-card', xs => xs.map(x => x.dataset.sponsorId))).join() === 's-dis');
  revisa('sin errores en escritorio', errs.length === 0, errs.join(' | '));
  await pg.close();
}
{
  const { pg, errs } = await abre(390);
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/patrocinios-hoy-cel.png`, fullPage:true });
  const ancho = await pg.evaluate(() => document.documentElement.scrollWidth);
  revisa('6. en el celular no se sale la página', ancho <= 390, String(ancho));
  await pg.click('#assetList [data-carrito="as1"]');
  const barra = await pg.evaluate(() => { const r = document.getElementById('cartBar').getBoundingClientRect(); return { l: r.left, r: r.right, w: document.documentElement.scrollWidth }; });
  revisa('19. en el celular el carrito cabe en la pantalla', barra.l >= 0 && barra.r <= 390 && barra.w <= 390, JSON.stringify(barra));
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/patrocinios-vender-cel.png`, fullPage:true });
  revisa('sin errores en celular', errs.length === 0, errs.join(' | '));
}
/* "Ya están registrados los pagos completos de Don Trapo y aún dice que debe" (08/12/2026). */
{
  const { pg, errs } = await abre(1280, [{ id:'p2', agreementId:'a-trapo', amount:7500, paidOn:'2026-10-25' }]);
  const tarjeta = (await pg.textContent('#routeList .brand-card[data-sponsor-id="s-trapo"]').catch(() => '')).replace(/\s+/g, ' ');
  revisa('23. con los $15,000 pagados, la tarjeta dice "Pagado completo" y no "Atrasado"', /Pagado completo/.test(tarjeta) && !/Atrasado|atrasado/.test(tarjeta), tarjeta);
  revisa('sin errores con el pago completo', errs.length === 0, errs.join(' | '));
  await pg.close();
}
// Audiencia (24/12/2026): los seguidores salen de la lectura diaria y ?vista=audiencia la abre.
{
  const pg = await nav.newPage({ viewport:{ width:390, height:900 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
  const hoy = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10);
  await pg.addInitScript(d => { window.__serie = { filas:[{ fuente:'instagram', negocio:'tcp', metrica:'seguidores', dia:d, valor:358 }] }; }, hoy);
  await pg.route(/^https?:\/\/(?!127)/, r => r.abort());
  await pg.route('**/v2/supabase-client.js', r => r.fulfill({ contentType:'text/javascript', body:FAKE }));
  await pg.route('**/v2/branding-auto.js', r => r.fulfill({ contentType:'text/javascript', body:'' }));
  await pg.goto(`${BASE}/patrocinadores/?vista=audiencia`, { waitUntil:'networkidle' });
  await pg.waitForSelector('#audienceView:not(.hidden)', { timeout:8000 }).catch(() => {});
  const dato = await pg.$$eval('#audienceList li', xs => xs.map(x => x.innerText.replace(/\s+/g, ' ')).find(t => /Lectura diaria/.test(t)) || '');
  revisa('Audiencia: seguidores de la lectura diaria, sin botón de Editar', /Seguidores 358/.test(dato) && !/Editar/.test(dato), dato);
  revisa('Audiencia: sin errores', !errs.length, errs.join(' | '));
  await pg.close();
}
{ // h174: el logo y la liga para Home se ponen en la ficha de la marca, esté o no en el uniforme.
  const { pg, errs } = await abre(390);
  await pg.click('#newSponsorButton'); await pg.waitForTimeout(150);
  await pg.fill('#sponsorName', 'Marca Nueva'); await pg.fill('#sponsorWeb', 'javascript:alert(1)'); await pg.click('#saveSponsor'); await pg.waitForTimeout(150);
  revisa('23. una liga mala no se guarda y lo dice', /Escribe la página/.test(await txt(pg, '#sponsorMessage')) && !(await pg.evaluate(() => window.__rpc.some(x => x.n === 'v2_upsert_sponsor_admin'))));
  await pg.fill('#sponsorWeb', '@marca.nueva'); await pg.setInputFiles('#sponsorLogo', { name: 'l.png', mimeType: 'image/png', buffer: LOGO });
  if (process.env.SHOTS) await pg.locator('#sponsorModal').screenshot({ path: `${process.env.SHOTS}/marca-ficha.png` });
  await pg.click('#saveSponsor'); await pg.waitForTimeout(500);
  const r = await pg.evaluate(() => window.__rpc.filter(x => /v2_set_sponsor_(web|logo)/.test(x.n)).map(x => [x.n, x.p.sponsor_id, x.p.website || x.p.logo_path]));
  revisa('23. guarda liga y logo de la marca nueva', r.length === 2 && r[0][2] === 'https://www.instagram.com/marca.nueva' && r[1][1] === 's-nueva' && /sponsors\/logos\/s-nueva\/logo-\d+\.(webp|png)$/.test(r[1][2]), JSON.stringify(r));
  revisa('23. la ficha cabe en el celular y sin errores', !errs.length && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), errs.join()); await pg.close();
}
await nav.close(); srv.close();
if (fallos) { console.error(`Patrocinios Hoy humo: ${fallos} de ${corridas} fallaron`); process.exit(1); }
console.log(`Patrocinios humo OK · ${corridas} revisiones: Vender con carrito, cotizar con tope, Marcas, editar y archivar`);
