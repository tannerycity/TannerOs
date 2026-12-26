// Validación y conciliación de pagos, en el navegador.
//
// Lo que este humo protege:
//   1. Que sólo Presidencia vea los botones de aprobar / rechazar / aclarar.
//   2. Que a un pago en efectivo no se le llame "conciliación bancaria".
//   3. Que los 322 pagos anteriores no se presenten como revisados.
//   4. Que rechazar avise que la deuda vuelve, y exija motivo.
//   5. Que Taquilla vea la barra sólo cuando tiene algo que responder.
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const TIPOS = { '.html':'text/html', '.js':'text/javascript','.mjs':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.json':'application/json', '.png':'image/png' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
await new Promise(r => server.listen(4605, r));

const revisiones = [];
const revisa = (nombre, ok, detalle = '') => revisiones.push({ nombre, ok, detalle });

async function corre(rol) {
  const errores = [];
  const ESPERADO = /esm\.sh\/@supabase/;
  const navegador = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
  const pagina = await navegador.newPage({ viewport: { width: 390, height: 844 } });
  pagina.on('pageerror', e => errores.push(`[${rol}] pageerror: ${e.message}`));
  pagina.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text(), url = m.location()?.url || '';
    if (ESPERADO.test(t) || ESPERADO.test(url)) return;
    errores.push(`[${rol}] console: ${t} (${url})`);
  });
  pagina.on('requestfailed', r => { if (!ESPERADO.test(r.url())) errores.push(`[${rol}] requestfailed: ${r.url()}`); });

  // Herméticas (08/10/2026): nada sale de 127.0.0.1. Antes pasaban sólo
  // porque esta máquina no alcanzaba el CDN de Supabase; en CI sí lo alcanzaba
  // y el shell real (pedido como /v2/shell.js?v=…) mandaba a "/" sin sesión.
  // Va primero: las reglas de abajo, registradas después, tienen prioridad.
  await pagina.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  // Con o sin ?v=… : branding-auto.js lo importa con versión.
  await pagina.route(/\/v2\/shell\.js(\?.*)?$/, route => route.fulfill({
    status: 200, contentType: 'text/javascript',
    body: `
      const ROL = ${JSON.stringify(rol)};
      const esPres = ROL === 'Presidencia';
      const YO = esPres ? 'u-pres' : 'u-taq';
      const BASE = [
        { paymentId:'x1', date:'2026-09-22', createdAt:'2026-09-22T18:00:00Z', playerId:'p1',
          playerName:'Iker Flores', family:'Familia Flores', concept:'Mensualidad', period:'2026-09',
          amount:450, expectedAmount:500, difference:-50, method:'Transferencia', validationKind:'banco',
          reference:'BBVA-1120', receiptPath:null, observations:'Quedó a deber 50',
          registeredBy:'Ana de Taquilla', registeredByIsAccount:false, registeredByUserId:'u-taq',
          status:'pending', reconciledAt:null, reconciledBy:null, reconciliationNote:null,
          reconciliationReference:null, legacyApproved:false,
          history:[{at:'2026-09-22T18:00:00Z',from:null,to:'pending',reason:null,by:'Ana de Taquilla',selfApproved:false}] },
        { paymentId:'x2', date:'2026-09-21', createdAt:'2026-09-21T17:00:00Z', playerId:'p2',
          playerName:'Leonardo Preciado', family:'Familia Preciado', concept:'Mensualidad', period:'2026-09',
          amount:500, expectedAmount:500, difference:0, method:'Efectivo', validationKind:'corte_de_caja',
          reference:null, receiptPath:null, observations:null,
          registeredBy:'iPad', registeredByIsAccount:true, registeredByUserId:'u-taq',
          status:'clarification', reconciledAt:'2026-09-22T09:00:00Z', reconciledBy:'Michel Enríquez',
          reconciliationNote:'¿Ese efectivo entró al corte del lunes?', reconciliationReference:null,
          legacyApproved:false,
          history:[{at:'2026-09-22T09:00:00Z',from:'pending',to:'clarification',reason:'¿Ese efectivo entró al corte del lunes?',by:'Michel Enríquez',selfApproved:false}] },
        { paymentId:'x3', date:'2026-07-04', createdAt:'2026-07-04T12:00:00Z', playerId:'p3',
          playerName:'Ana Sofía Enríquez', family:'Familia Enríquez', concept:'Mensualidad', period:'2026-07',
          amount:400, expectedAmount:null, difference:null, method:'Efectivo', validationKind:'corte_de_caja',
          reference:null, receiptPath:null, observations:null,
          registeredBy:'Presidencia', registeredByIsAccount:true, registeredByUserId:'u-pres',
          status:'approved', reconciledAt:null, reconciledBy:null, reconciliationNote:null,
          reconciliationReference:null, legacyApproved:true, history:[] },
        // Dos que cuadran exacto: "Aprobar los que cuadran" (05/11/2026).
        { paymentId:'x4', date:'2026-09-20', createdAt:'2026-09-20T16:00:00Z', playerId:'p4',
          playerName:'Mateo Cuadra', family:'Familia Cuadra', concept:'Mensualidad', period:'2026-09',
          amount:800, expectedAmount:800, difference:0, method:'Efectivo', validationKind:'corte_de_caja',
          reference:null, receiptPath:null, observations:null,
          registeredBy:'Zul', registeredByIsAccount:false, registeredByUserId:'u-otro',
          status:'pending', reconciledAt:null, reconciledBy:null, reconciliationNote:null,
          reconciliationReference:null, legacyApproved:false, history:[] },
        { paymentId:'x5', date:'2026-09-20', createdAt:'2026-09-20T16:30:00Z', playerId:'p5',
          playerName:'Lucas Exacto', family:'Familia Exacto', concept:'Abono pedido PED-2026-00011', period:'2026-09',
          amount:800, expectedAmount:800, difference:0, method:'Efectivo', validationKind:'corte_de_caja',
          reference:null, receiptPath:null, observations:null,
          registeredBy:'Zul', registeredByIsAccount:false, registeredByUserId:'u-otro',
          status:'pending', reconciledAt:null, reconciledBy:null, reconciliationNote:null,
          reconciliationReference:null, legacyApproved:false, history:[] }
      ];
      const BANDEJA = {
        canApprove: esPres,
        seesEverything: esPres,
        rows: esPres ? BASE : BASE.filter(r => r.registeredByUserId === YO),
        summary: { pending: esPres?1:1, pendingAmount: 450, clarification: 1, rejected: 0,
                   approvedToday: 0, withDifference: 1, differenceTotal: -50, total: esPres?3:2 }
      };
      window.__rpc = [];
      // h114: pagos en línea. invoke anota lo que se le pide a la función.
      window.__invoca = [];
      export const supabase = { functions:{ invoke:async(name,{body}={})=>{ window.__invoca.push({name,body});
          return { data:{ revisados:1, registrados:1, resultados:[] }, error:null }; } }, auth:{
        getSession:async()=>({data:{session:{user:{id:YO}}}}),
        getUser:async()=>({data:{user:{id:YO,app_metadata:{}}}}),
        signOut:async()=>({}),
        onAuthStateChange(){ return {data:{subscription:{unsubscribe(){}}}}; } } };
      export const money = new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:2});
      export const $ = id => document.getElementById(id);
      export async function rpc(name, params={}){
        // branding-auto.js también importa este shell (como /v2/shell.js?v=…) y
        // sin contexto manda a "/". Pasaba en CI, donde el shell real sí cargaba.
        if(name==='v2_my_context') return [{ user_id:'u1', display_name:'Prueba', organization_id:'o1', organization_name:'Tannery City FC', role:'Presidencia', is_owner:true }];
        if(name==='v2_my_navigation') return [];
        window.__rpc.push({name, params});
        if(name==='v2_payments_to_reconcile') return BANDEJA;
        // De qué es cada pago (h92): el pedido de Lucas trae sus prendas; los demás, nada.
        if(name==='v2_payment_details') return Object.fromEntries((params.payment_ids||[]).map(id => [id, (BANDEJA.rows||[]).find(r => r.paymentId===id)?.playerName==='Lucas Exacto'
          ? ['Kit Dúo: Short (T. 16)', 'Kit Dúo: Jersey "Pink Cantera" (T. 16)', 'Kit Dúo: Jersey "Black Edition" (T. 16)', 'Medias (T. 16)', 'Mochila'] : []]));
        // h111: el recibo con el folio del cobro y el teléfono del tutor que paga.
        if(name==='v2_payment_receipt') return { folio:'C-0071', fecha:'2026-09-22', tanners:['Iker Flores'], lineas:[{label:'Mensualidad sep', amount:800}],
          metodos:[{method:'transfer', amount:800}], total:800, cobro:'Zul', referencia:'BBVA-1120', tutor:'Juan Flores', telefono:'4771234567' };
        if(name==='v2_reconcile_payment') return { status:'approved', allocationsReversed:0, selfApproved:false };
        if(name==='v2_resubmit_payment') return true;
        if(name==='v2_edit_payment') return { ok:true, date:params.payment_date, method:params.method, lateFeesWaived:0, lateFeesAmount:0 };
        if(name==='v2_collection_amounts') return { billingPeriod:'2026-09-01', canSeeBenefitDetail:esPres, rows:[], summary:{categoriesWithoutFee:0} };
        if(name==='v2_category_fees') return [];
        if(name==='v2_movement_audit') return { kind:'expense', date:'2026-09-23', amount:600,
          concept:'5 balones', status:'posted',
          declared:{ label:'Pagó', name:'Michel', counterparty:'Dani amigo Brandon' },
          audited:{ account:'iPad', role:'Taquilla', at:'2026-09-24T02:00:35Z', source:'cashier' },
          declaredDiffersFromAccount:true };
        if(name==='v2_cashier_snapshot') return { businessDate:'2026-09-23', incomeTotal:0, expenseTotal:0,
          netTotal:0, expectedCash:0, cashTodayNet:0, methods:[],
          // El egreso real que destapó esto: dice "Pagó: Michel" y lo capturó
          // la cuenta iPad.
          movements:[{ id:'mv1', type:'expense', date:'2026-09-23', createdAt:'2026-09-24T02:00:35Z',
            category:'Utilería', concept:'5 balones', who:'Dani amigo Brandon', playerName:null,
            method:'Efectivo', amount:600, status:'posted', source:'cashier', reference:null,
            playerId:null, registeredBy:'Michel', registeredByIsAccount:false }],
          canViewLedger: esPres };
        if(name==='v2_online_payments') return { enabled:true, resumen:{ aprobadoMes:1800, pagosMes:2, atencion:1, porRevisar:1 }, items:[
          { id:'op1', createdAt:'2026-12-08T02:42:12Z', kind:'cuenta', status:'aprobado', amount:1200, tanner:'Liam Santos', conceptos:'Mensualidad nov, Mensualidad dic',
            metodo:'visa · accredited', orden:'ORD01ABC', pagos:2, atencion:null, porRevisar:false },
          { id:'op2', createdAt:'2026-12-08T03:00:00Z', kind:'cuenta', status:'reembolso_parcial', amount:600, tanner:'Gabriel García', conceptos:'Mensualidad dic, Recargo dic',
            metodo:'master', orden:'ORD02DEF', pagos:2, atencion:'Mercado Pago devolvió una parte: corrige el pago en Caja', porRevisar:false },
          { id:'op3', createdAt:'2026-12-08T04:00:00Z', kind:'pedido', status:'creado', amount:450, tanner:'Ana Sofía', conceptos:'Pedido PED-2026-00009',
            metodo:null, orden:'ORD03GHI', pagos:0, atencion:null, porRevisar:true }] };
        if(name==='v2_billing_players') return [];
        if(name==='v2_open_receivables') return [];
        return null;
      }
      export function moduleAccess(rows, code, write=false){
        const m = { taquilla:{r:true,w:true}, cobranza:{r:esPres,w:esPres}, contabilidad:{r:false,w:false} };
        const e = m[code]; if(!e) return false; return write ? e.w : e.r;
      }
      export function setShellHealth(){}
      export function navigationMap(){ return new Map(); }
      export function setShellSearchItems(){}
      export function renderShell(){}
      export async function bootstrapProtectedShell(){
        return { ctx:{ user_id:YO, organization_id:'o1', organization_name:'Tannery City FC',
                       role:ROL, is_owner:esPres }, navigation:[] };
      }
      export const shellIcon = () => '';
      export const navItems = [];
    `
  }));
  await pagina.route('**/v2/photo-cache.js', route => route.fulfill({
    status: 200, contentType: 'text/javascript',
    body: ['export async function getSignedPhotoUrls(){ return {}; }',
           'export async function getSignedPhotoUrl(){ return null; }',
           'export async function getRawSignedPhotoUrl(){ return null; }',
           'export function clearPhotoCache(){}',
           'export function forgetPhoto(){}'].join('\n')
  }));

  await pagina.goto('http://127.0.0.1:4605/v2/taquilla/', { waitUntil: 'networkidle' });
  // La barra "Validación y conciliación de pagos" desapareció: era una quinta
  // puerta en una pantalla que ya tenía cuatro. Ahora es una pestaña más del
  // selector "Ver", y el contador de pendientes viaja como globo encima.
  await pagina.waitForSelector('[data-vista="concilia"]', { timeout: 8000, state: 'attached' });
  revisa(`[${rol}] ya no hay una barra aparte para conciliar`,
    (await pagina.$$('#openConcilia')).length === 0);
  // Revisar junta Conciliar y En línea: para quien revisa, el globo suma el pago en línea por atender.
  const globo = rol === 'Taquilla' ? '2' : '3';
  await pagina.waitForFunction(g => (document.querySelector('[data-vista="concilia"] .ver-badge')?.textContent || '').trim() === g, globo, { timeout: 5000 }).catch(() => {});
  revisa(`[${rol}] el globo de Revisar cuenta ${globo} (pendiente + aclaración${rol === 'Taquilla' ? '' : ' + en línea'})`,
    (await pagina.textContent('[data-vista="concilia"] .ver-badge')).trim() === globo);
  revisa(`[${rol}] la pestaña se llama Revisar`, /Revisar/.test(await pagina.textContent('[data-vista="concilia"]')));

  await pagina.click('[data-vista="concilia"]');
  await pagina.waitForSelector('.concilia-card', { timeout: 6000 });

  // Arranca en Pendientes
  revisa(`[${rol}] arranca filtrado en pendientes`, (await pagina.$$('.concilia-card')).length === (rol === 'Presidencia' ? 3 : 1));
  // Tarjetas (05/11/2026): sin título, explicación ni "Volver" repetidos; 4
  // tarjetas que son número y filtro; el detalle plegado; un pedido sin mes.
  revisa(`[${rol}] arriba 4 tarjetas: Por revisar, Aclarar, Diferencias, Historial`,
    (await pagina.$$eval('#conciliaKpis .cc-tab span', s => s.map(x => x.textContent))).join('|') === 'Por revisar|Aclarar|Diferencias|Historial');
  revisa(`[${rol}] ya no repite el título ni el botón Volver`, !(await pagina.$('#closeConcilia')) && !/Pagos por conciliar/.test(await pagina.textContent('#conciliaPanel')));
  revisa(`[${rol}] el detalle va plegado`, !(await pagina.isVisible('.concilia-card .cc-datos')));
  revisa(`[${rol}] los sub-filtros de Historial no estorban fuera de Historial`, !(await pagina.isVisible('#conciliaChips')));

  const kpis = (await pagina.textContent('#conciliaKpis')).replace(/\s+/g, ' ');
  revisa(`[${rol}] muestra el monto pendiente`, /\$450\.00/.test(kpis), kpis.slice(0, 200));
  revisa(`[${rol}] muestra la diferencia contra lo esperado`, /-\$50\.00/.test(kpis), kpis.slice(0, 220));

  const tarjeta = (await pagina.textContent('.concilia-card')).replace(/\s+/g, ' ');
  revisa(`[${rol}] la tarjeta dice el periodo con su mes`, /septiembre 2026/.test(tarjeta), tarjeta.slice(0, 160));
  revisa(`[${rol}] dice quién pagó, el día y a qué hora se registró`, /Pagó/.test(tarjeta) && /Día del pago/.test(tarjeta) && /Se registró/.test(tarjeta) && /(a|p)\.m\./.test(tarjeta), tarjeta.slice(0, 400));
  revisa(`[${rol}] el método va en español`, !/\btransfer\b|\bcash\b/.test(tarjeta), tarjeta.slice(0, 300));
  revisa(`[${rol}] los cobros van agrupados por día`, (await pagina.$$('.cc-dia')).length >= 1);
  revisa(`[${rol}] a una transferencia le llama conciliación bancaria`, /Conciliación bancaria/.test(tarjeta));
  revisa(`[${rol}] señala el faltante`, /Faltaron \$50\.00/.test(tarjeta), tarjeta.slice(0, 300));
  revisa(`[${rol}] no repite el monto en el faltante`, !/Faltaron 50/.test(tarjeta), tarjeta.slice(0, 300));
  revisa(`[${rol}] dice quién cobró`, /Ana de Taquilla/.test(tarjeta));

  // Efectivo: NO conciliación bancaria
  await pagina.click('[data-concilia-filter="clarification"]');
  await pagina.waitForTimeout(150);
  const efectivo = (await pagina.textContent('.concilia-card')).replace(/\s+/g, ' ');
  revisa(`[${rol}] a un pago en efectivo NO le llama conciliación bancaria`,
    /corte de caja/i.test(efectivo) && !/Conciliación bancaria/.test(efectivo), efectivo.slice(0, 260));
  revisa(`[${rol}] una cuenta compartida no se hace pasar por persona`,
    /Desde iPad · sin nombre/.test(efectivo), efectivo.slice(0, 260));

  if (rol === 'Presidencia') {
    // El pago viejo no se presenta como revisado. Desde que existe el filtro
    // "Sin revisar" (legacy), los del sistema anterior viven ahí y ya no se
    // mezclan con los aprobados de verdad.
    await pagina.click('#conciliaKpis [data-concilia-filter="historial"]');
    await pagina.waitForTimeout(100);
    revisa(`[${rol}] Historial abre en Aprobados y enseña sus sub-filtros`, await pagina.isVisible('#conciliaChips') && /active/.test(await pagina.getAttribute('#conciliaChips [data-concilia-filter="approved"]', 'class') || ''));
    await pagina.click('[data-concilia-filter="legacy"]');
    await pagina.waitForTimeout(150);
    const viejo = (await pagina.textContent('.concilia-card')).replace(/\s+/g, ' ');
    revisa(`[${rol}] un pago anterior dice "Del sistema anterior"`, /Del sistema anterior/.test(viejo), viejo.slice(0, 200));
    // Antes un pago del sistema anterior quedaba congelado; ahora Presidencia
    // lo revisa por primera vez, con un botón que lo dice con esas palabras.
    const botonesViejo = await pagina.$$eval('.concilia-card .concilia-acciones button', bs => bs.map(b => b.textContent.trim()));
    revisa(`[${rol}] un pago anterior se revisa por primera vez, no se "re-aprueba"`,
      botonesViejo.includes('Revisar y aprobar') && !botonesViejo.includes('Aprobar'), botonesViejo.join(' | '));

    // Acciones sobre el pendiente
    await pagina.click('[data-concilia-filter="pending"]');
    await pagina.waitForTimeout(150);
    const botones = await pagina.$$eval('.concilia-card .concilia-acciones button', b => b.map(x => x.textContent.trim()));
    // Aclarar y Rechazar viven en la hoja del "···" (10/11/2026); se revisan abajo.
    revisa(`[${rol}] la tarjeta trae Aprobar y "···" (nada de botones gigantes)`,
      botones.includes('Aprobar') && botones.includes('···') && !botones.includes('Rechazar'),
      botones.join(' | '));

    revisa(`[${rol}] un botón grande y "···" para lo demás`, await pagina.isVisible('.concilia-card button[data-accion="approve"]') && !(await pagina.isVisible('.concilia-card button[data-accion="reject"]')));
    const pedido = (await pagina.textContent('.concilia-card:has-text("Lucas Exacto") .concilia-quien small')).trim();
    revisa(`[${rol}] un pedido no dice mes`, pedido === 'Abono pedido PED-2026-00011', pedido);
    await pagina.waitForSelector('.concilia-card:has-text("Lucas Exacto") .cc-que', { timeout: 4000 }).catch(() => {});
    const que = await pagina.$$eval('.concilia-card:has-text("Lucas Exacto") .cc-que li', l => l.map(x => x.textContent.trim()));
    revisa(`[${rol}] el pago dice de qué es: las prendas del pedido, hasta 4 y "y N más"`, que.length === 5 && que[0] === 'Kit Dúo: Short (T. 16)' && que[4] === 'y 1 más', JSON.stringify(que));
    revisa(`[${rol}] un pago sin desglose no pinta una lista vacía`, !(await pagina.$('.concilia-card:has-text("Iker Flores") .cc-que')));

    // Aprobar los que cuadran: sólo los exactos, nunca el que tiene faltante.
    revisa(`[${rol}] ofrece aprobar los 2 que cuadran`, /Aprobar los 2 que cuadran · \$1,600/.test(await pagina.textContent('#conciliaBloque')));
    await pagina.click('#conciliaBloque [data-bloque]');
    await pagina.waitForSelector('#conciliaModal:not(.hidden)', { timeout: 4000 });
    revisa(`[${rol}] la confirmación dice cuántos y cuánto`, /2 cobros · \$1,600\.00/.test(await pagina.textContent('#conciliaModalWhat')));
    const antesBloque = (await pagina.evaluate(() => window.__rpc.length));
    await pagina.click('#conciliaConfirm');
    await pagina.waitForFunction(n => window.__rpc.filter(r => r.name === 'v2_reconcile_payment').length >= 2, antesBloque, { timeout: 5000 });
    const enBloque = await pagina.evaluate(() => window.__rpc.filter(r => r.name === 'v2_reconcile_payment').map(r => `${r.params.payment_id}:${r.params.action}`));
    revisa(`[${rol}] aprueba x4 y x5, no el del faltante`, enBloque.join() === 'x4:approve,x5:approve', enBloque.join());
    await pagina.waitForSelector('#conciliaModal.hidden', { state: 'attached', timeout: 4000 });
    await pagina.evaluate(() => { window.__rpc = window.__rpc.filter(r => r.name !== 'v2_reconcile_payment'); });

    // "···" es una hoja de acciones y trae Editar cobro (10/11/2026).
    await pagina.click('.concilia-card:has-text("Iker Flores") [data-mas]');
    await pagina.waitForSelector('#ccHoja .cc-acc-sheet', { timeout: 4000 });
    const ops = await pagina.$$eval('#ccHoja [data-cc-op]', b => b.map(x => x.dataset.ccOp));
    revisa(`[${rol}] "···" abre hoja: recibo (enviar, ver, descargar), Editar, Aclarar, Rechazar y Cancelar`, JSON.stringify(ops) === '["recibo-enviar","recibo-ver","recibo-descargar","editar","clarify","reject"]' && !!(await pagina.$('#ccHoja .cc-acc-cancelar')) && !(await pagina.$('.concilia-card .cc-mas-menu')), JSON.stringify(ops));
    // El recibo de un pago anterior (13/11/2026): se descarga un PDF de verdad.
    const [bajada] = await Promise.all([pagina.waitForEvent('download', { timeout: 15000 }), pagina.click('#ccHoja [data-cc-op="recibo-descargar"]')]);
    const ruta = await bajada.path(), pdf = ruta ? fs.readFileSync(ruta) : Buffer.alloc(0);
    // h111 (03/12/2026): "el folio sí debería de ser el mismo": el del cobro (C-0071), no uno inventado.
    revisa(`[${rol}] "Descargar recibo" de un pago anterior lleva el folio del cobro`, bajada.suggestedFilename() === 'Recibo-C-0071-Iker-Flores.pdf' && pdf.subarray(0, 5).toString() === '%PDF-', bajada.suggestedFilename());
    // "El recibo de un pago anterior sigue sin número": ahora va al tutor que paga.
    await pagina.evaluate(() => { window.__abierto = ''; window.open = () => ({ location: { set href(v) { window.__abierto = v; } }, close() {} }); });
    await pagina.click('.concilia-card:has-text("Iker Flores") [data-mas]');
    await pagina.waitForSelector('#ccHoja .cc-acc-sheet', { timeout: 4000 });
    await pagina.click('#ccHoja [data-cc-op="recibo-enviar"]');
    await pagina.waitForFunction(() => /wa\.me/.test(window.__abierto || ''), null, { timeout: 8000 }).catch(() => {});
    const waPrev = await pagina.evaluate(() => decodeURIComponent(window.__abierto || ''));
    revisa(`[${rol}] "Enviar recibo" de un pago anterior abre el chat del tutor, con el folio y la liga a su portal`, waPrev.startsWith('https://wa.me/524771234567?text=') && /Hola Juan/.test(waPrev) && /folio C-0071/.test(waPrev) && /\/familias$/.test(waPrev), waPrev.slice(0, 160));
    await pagina.click('.concilia-card:has-text("Iker Flores") [data-mas]');
    await pagina.waitForSelector('#ccHoja .cc-acc-sheet', { timeout: 4000 });
    await pagina.click('#ccHoja [data-cc-op="editar"]');
    await pagina.waitForSelector('#ccHoja .cc-edit-sheet', { timeout: 4000 });
    revisa(`[${rol}] Editar trae el método, el día y la referencia del cobro`, await pagina.getAttribute('#ccHoja [data-cc-met="transfer"]', 'aria-checked') === 'true' && await pagina.inputValue('#ccEditFecha') === '2026-09-22' && await pagina.inputValue('#ccEditRef') === 'BBVA-1120');
    await pagina.click('#ccHoja [data-cc-met="cash"]');
    await pagina.click('#ccEditGuardar');
    revisa(`[${rol}] Editar sin motivo no se manda`, /por qué se cambia/.test(await pagina.textContent('#ccEditError')) && !(await pagina.evaluate(() => window.__rpc.some(r => r.name === 'v2_edit_payment'))));
    await pagina.fill('#ccEditMotivo', 'Fue en efectivo, no transferencia');
    if (process.env.QA_FOTO) await pagina.screenshot({ path: process.env.QA_FOTO + '-editar-cobro.png' });
    await pagina.click('#ccEditGuardar');
    await pagina.waitForSelector('#ccHoja', { state: 'detached', timeout: 4000 });
    const ed = await pagina.evaluate(() => window.__rpc.filter(r => r.name === 'v2_edit_payment').map(r => r.params));
    revisa(`[${rol}] Editar manda método, día, referencia y motivo`, ed.length === 1 && ed[0].payment_id === 'x1' && ed[0].method === 'cash' && ed[0].payment_date === '2026-09-22' && ed[0].reference === 'BBVA-1120' && /efectivo/.test(ed[0].reason), JSON.stringify(ed));
    await pagina.click('.concilia-card:has-text("Iker Flores") .cc-detalle summary');
    const oculta = await pagina.waitForFunction(() => [...document.querySelectorAll('.concilia-card')].find(c => /Iker Flores/.test(c.textContent))?.querySelector('.cc-ver')?.textContent === 'Ocultar detalle', null, { timeout: 2000 }).then(() => true, () => false);
    revisa(`[${rol}] "Ver detalle" se vuelve "Ocultar detalle"`, oculta);

    // Rechazar exige motivo y avisa de la deuda
    await pagina.click('.concilia-card:has-text("Iker Flores") [data-mas]');
    await pagina.click('#ccHoja [data-cc-op="reject"]');
    await pagina.waitForSelector('#conciliaModal:not(.hidden)', { timeout: 4000 });
    const aviso = (await pagina.textContent('#conciliaModalWhat')).replace(/\s+/g, ' ');
    revisa(`[${rol}] al rechazar avisa que la deuda vuelve`, /la deuda de ese periodo vuelve a aparecer/.test(aviso), aviso);
    revisa(`[${rol}] al rechazar no pide referencia de conciliación`,
      await pagina.isHidden('#conciliaRefWrap'));
    await pagina.click('#conciliaConfirm');
    await pagina.waitForTimeout(250);
    const msg = await pagina.textContent('#conciliaModalMessage');
    revisa(`[${rol}] rechazar sin motivo no pasa`, /Escribe el motivo/.test(msg), msg);
    const llamadasRechazo = await pagina.evaluate(() => window.__rpc.filter(r => r.name === 'v2_reconcile_payment'));
    revisa(`[${rol}] no se mandó nada al backend sin motivo`, llamadasRechazo.length === 0, JSON.stringify(llamadasRechazo));

    // Con motivo sí pasa
    await pagina.fill('#conciliaReason', 'El depósito nunca entró al banco');
    await pagina.click('#conciliaConfirm');
    await pagina.waitForTimeout(400);
    const enviado = await pagina.evaluate(() => window.__rpc.filter(r => r.name === 'v2_reconcile_payment'));
    revisa(`[${rol}] con motivo sí manda el rechazo`,
      enviado.length === 1 && enviado[0].params.action === 'reject'
      && /nunca entró al banco/.test(enviado[0].params.reason), JSON.stringify(enviado).slice(0, 250));

    // Aprobar sí pide referencia
    await pagina.click('[data-concilia-filter="pending"]');
    await pagina.waitForTimeout(200);
    await pagina.click('.concilia-card button[data-accion="approve"]');
    await pagina.waitForSelector('#conciliaModal:not(.hidden)', { timeout: 4000 });
    revisa(`[${rol}] al aprobar sí pide la referencia de conciliación`,
      await pagina.isVisible('#conciliaRefWrap'));
    await pagina.click('#conciliaModal .close-modal');
    await pagina.waitForTimeout(200);
    // La cruz tiene que cerrar de verdad: antes .close-modal no estaba
    // conectado a nada en esta pantalla y el modal se quedaba encima.
    revisa(`[${rol}] la cruz cierra el modal`, await pagina.isHidden('#conciliaModal'));
    revisa(`[${rol}] y quita el fondo oscuro`, await pagina.isHidden('#modalBackdrop'));
    // La captura se toma con la bandeja a la vista, sin modal encima.
    await pagina.click('#conciliaKpis [data-concilia-filter="historial"]');
    await pagina.click('[data-concilia-filter=""]');
    await pagina.waitForTimeout(250);

    // La casilla de registrar y aprobar es sólo de Presidencia
    revisa(`[${rol}] ve la casilla de registrar y aprobar`,
      !(await pagina.getAttribute('#collectApproveWrap', 'class')).includes('hidden'));

    await pagina.screenshot({ path: path.join(RAIZ, 'docs/evidencias/taquilla-conciliacion.png'), fullPage: true });
  } else {
    // Taquilla: ni un solo botón de Presidencia
    await pagina.click('[data-concilia-filter="pending"]');
    await pagina.waitForTimeout(150);
    const botones = await pagina.$$eval('.concilia-card .concilia-acciones button', b => b.map(x => x.textContent.trim()));
    revisa(`[${rol}] NO puede aprobar ni rechazar`,
      !botones.includes('Aprobar') && !botones.includes('Rechazar') && !botones.includes('Solicitar aclaración'),
      botones.join(' | '));

    // Pero sí responde su aclaración
    await pagina.click('[data-concilia-filter="clarification"]');
    await pagina.waitForTimeout(150);
    const suyos = await pagina.$$eval('.concilia-card .concilia-acciones button', b => b.map(x => x.textContent.trim()));
    revisa(`[${rol}] sí puede responder su aclaración`, suyos.includes('Responder aclaración'), suyos.join(' | '));

    revisa(`[${rol}] NO ve la casilla de registrar y aprobar`,
      (await pagina.getAttribute('#collectApproveWrap', 'class')).includes('hidden'));

    // Sólo ve sus propios cobros
    await pagina.click('#conciliaKpis [data-concilia-filter="historial"]');
    await pagina.click('[data-concilia-filter=""]');
    await pagina.waitForTimeout(150);
    const nombres = await pagina.$$eval('.concilia-card .concilia-quien strong', e => e.map(x => x.textContent.trim()));
    revisa(`[${rol}] no ve los cobros de otras cuentas`, !nombres.includes('Ana Sofía Enríquez'), nombres.join(' | '));
  }

  /* ¿QUIÉN REGISTRÓ ESTE MOVIMIENTO, DE VERDAD?
     El club reportó un egreso de $600 que decía "Pagó: Michel" y lo había
     capturado la cuenta iPad. El nombre tecleado tapaba a la cuenta real.
     Se vigila que el texto escrito ya no se presente como prueba y que el
     dato duro esté a un toque. */
  if (rol === 'Presidencia') {
    await pagina.click('[data-vista="caja"]');
    await pagina.click('[data-abre-mov="mv1"]');
    await pagina.waitForSelector('[data-audit="mv1"]', { timeout: 6000 });
    const fila = (await pagina.textContent('#movementRows')).replace(/\s+/g, ' ');
    revisa(`[${rol}] el nombre tecleado se marca como escrito, no como prueba`,
      /Pagó: Michel \(escrito\)/.test(fila), fila.slice(0, 220));

    await pagina.click('[data-audit="mv1"]');
    await pagina.waitForSelector('#auditModal:not(.hidden)', { timeout: 6000 });
    const audit = (await pagina.textContent('#auditBody')).replace(/\s+/g, ' ');
    revisa(`[${rol}] dice desde qué cuenta se guardó`, /iPad · Taquilla/.test(audit), audit.slice(0, 260));
    revisa(`[${rol}] separa lo escrito a mano de lo auditado`,
      /texto escrito a mano/.test(audit) && /Michel/.test(audit), audit.slice(0, 320));
    revisa(`[${rol}] avisa cuando el nombre escrito no es la cuenta`,
      /El nombre escrito no es la cuenta que lo guardó/.test(audit), audit.slice(0, 420));
    revisa(`[${rol}] advierte que una cuenta compartida no dice la persona`,
      /Una cuenta por persona/.test(audit), audit.slice(-200));

    await pagina.click('#auditModal .close-modal');
    await pagina.waitForTimeout(200);
    revisa(`[${rol}] la cruz cierra el detalle`, await pagina.isHidden('#auditModal'));
  }

  // h114 · En línea: la pestaña con el número rojo de lo que hay que atender.
  // Ya no es pestaña aparte: vive dentro de Revisar, debajo de lo que hay que conciliar.
  revisa(`[${rol}] ya no hay pestaña "En línea" aparte`, !(await pagina.$('[data-vista="enlinea"]')));
  if (await pagina.isHidden('#conciliaPanel')) await pagina.click('[data-vista="concilia"]');
  await pagina.waitForSelector('#enLineaPanel:not(.hidden)', { timeout: 3000 }).catch(() => {});
  const enlVisible = await pagina.isVisible('#enLineaPanel');
  // Ventanilla sólo ve Conciliar (su trabajo); En línea lo atiende quien revisa.
  if (rol === 'Taquilla') revisa('[Taquilla] Ventanilla no ve En línea', !enlVisible);
  else revisa(`[${rol}] Revisar trae los pagos en línea abajo`, enlVisible);
  if (enlVisible) {
    await pagina.waitForSelector('.enl-item', { timeout: 4000 }).catch(() => {});
    const enl = (await pagina.textContent('#enLineaPanel')).replace(/\s+/g, ' ');
    revisa(`[${rol}] En línea: cobrado del mes, qué se pagó y el estado`, /\$1,800\.00/.test(enl) && /Mensualidad nov, Mensualidad dic/.test(enl) && /Pagado/.test(enl) && /No terminó de pagar/.test(enl), enl.slice(0, 300));
    revisa(`[${rol}] la devolución parcial sale en rojo con qué hacer`, (await pagina.$$('.enl-item.is-alert')).length === 1 && /corrige el pago en Caja/.test(await pagina.textContent('.enl-item.is-alert')));
    await pagina.waitForFunction(() => window.__invoca.length >= 1, null, { timeout: 4000 }).catch(() => {});
    const auto = await pagina.evaluate(() => window.__invoca.slice());
    revisa(`[${rol}] al abrir, revisa sola las orders abiertas con Mercado Pago`, auto[0]?.name === 'pago-en-linea' && auto[0]?.body?.action === 'revisar' && auto[0]?.body?.organizationId === 'o1' && !auto[0]?.body?.attemptId, JSON.stringify(auto));
    await pagina.click('[data-revisar-uno="op3"]');
    await pagina.waitForSelector('#enLineaMessage:not(.hidden)', { timeout: 4000 }).catch(() => {});
    const uno = await pagina.evaluate(() => window.__invoca.at(-1));
    revisa(`[${rol}] "Revisar" de un pago manda sólo ese y dice qué pasó`, uno?.body?.attemptId === 'op3' && /Se registró 1 pago/.test(await pagina.textContent('#enLineaMessage')), JSON.stringify(uno));
    if (process.env.SHOTS && rol === 'Presidencia') await (await pagina.$('#enLineaPanel')).screenshot({ path: `${process.env.SHOTS}/taquilla-en-linea.png` });
  }
  const desborde = await pagina.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  revisa(`[${rol}] no hay scroll horizontal en iPhone`, !desborde);

  await navegador.close();
  return errores;
}

const errores = [...(await corre('Presidencia')), ...(await corre('Taquilla'))];
server.close();

let mal = 0;
for (const r of revisiones) { if (!r.ok) { mal++; console.error(` - ${r.nombre}${r.detalle ? ' :: ' + r.detalle : ''}`); } }
if (errores.length) { console.error('ERRORES DEL NAVEGADOR:'); errores.forEach(e => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Humo Conciliación FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Humo Conciliación OK · ${revisiones.length} revisiones en Chromium a 390px (Presidencia y Taquilla), 0 errores`);
