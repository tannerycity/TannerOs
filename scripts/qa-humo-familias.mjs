// El portal de Familias: la asistencia del mes del propio hijo.
//
// Dos cosas que este humo protege:
//   1. Que un retardo o una justificada NO se le muestren al papá como
//      "Faltó". Antes la lista sólo distinguía present de todo lo demás.
//   2. Que el porcentaje del mes salga sobre los entrenamientos con lista
//      tomada, y que se diga cuántos son.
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
await new Promise(r => server.listen(4601, r));

const errores = [];
const navegador = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
const pagina = await navegador.newPage({ viewport: { width: 390, height: 844 } });
pagina.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
pagina.on('console', m => { if (m.type() === 'error') errores.push(`console: ${m.text()}`); });

await pagina.route('**/v2/shell.js', route => route.fulfill({
  status: 200, contentType: 'text/javascript',
  body: `
    const HOME = { organization:{name:'Tannery City FC'},
      players:[{id:'p1',first_name:'Gianluca',last_name:'Enríquez',category:'T10',balance:0,photo_thumb_path:null}] };
    const PROGRESS = { attendance:{present:12,absent:3,total:15,percent:80},
      recent:[{date:'2026-09-20',status:'late',title:'Entrenamiento'},
              {date:'2026-09-18',status:'excused',title:'Entrenamiento'},
              {date:'2026-09-16',status:'present',title:'Entrenamiento'}],
      evaluations:[] };
    const MES = { from:'2026-09-01', to:'2026-09-30', goal:90,
      attended:6, absences:4, excused:2, late:1, recorded:10, pct:60.0, belowGoal:true,
      history:[{date:'2026-09-20',startsAt:'2026-09-20T18:00:00Z',title:'Entrenamiento',status:'late'},
               {date:'2026-09-18',startsAt:'2026-09-18T18:00:00Z',title:'Entrenamiento',status:'excused'},
               {date:'2026-09-16',startsAt:'2026-09-16T18:00:00Z',title:'Entrenamiento',status:'absent'},
               {date:'2026-09-14',startsAt:'2026-09-14T18:00:00Z',title:'Entrenamiento',status:'present'}] };
    const MES_VACIO = { goal:90, attended:0, absences:0, excused:0, late:0, recorded:0, pct:null, belowGoal:false, history:[] };
    window.__mesPedidos = [];
    // Pagar con tarjeta (h112): ?enlinea=1 es un club que ya cobra con Mercado Pago.
    const EN_LINEA = new URLSearchParams(location.search).get('enlinea') === '1';
    const STATEMENT = { summary:{ balance:EN_LINEA?1800:0, credit_available:0, since:'2026-08-01',
        by_type:EN_LINEA?[{type:'monthly_fee',pending:1200},{type:'other',pending:600}]:[] },
      charges:[], payments:[], orders:[],
      ledger:[{id:'9f3c2a10-1111-2222-3333-444455556666',date:'2026-09-10',kind:'payment',subtype:'cash',concept:null,amount:800,status:'posted',method:'cash',reference:null}] };
    // El caso real: 55 de 63 familias nunca fueron preguntadas por las fotos.
    let PAPERWORK = { documents:[], consents:[
        { code:'reglamento', title:'Reglamento del club', body:'Texto del reglamento.',
          version:1, required:true, accepted_at:null, outdated:false },
        { code:'uso_de_imagen', title:'Uso de fotos y video',
          body:'El club usa fotos de los entrenamientos en sus redes.',
          version:1, required:false, accepted_at:null, outdated:false }
      ],
      image_consent:{ status:'sin_preguntar', authorized:false, decided_at:null, notice_version:null } };
    // portal_catalog devuelve un ARRAY (jsonb_agg), no un objeto con
    // .products. El stub decía lo segundo y nadie lo notó porque la tienda
    // no se probaba.
    const TALLAS = ['6','8','10','12','14','16','XS','S','M','L','XL','XXL'];
    const CATALOGO = [
      { id:'prod-jersey', name:'Jersey "Wet Blue" - Home Edition', category:'jersey',
        price:699, sizes:TALLAS, photo_thumb_path:null, photo_bucket:null, description:null },
      { id:'prod-short', name:'Short', category:'shorts',
        price:350, sizes:TALLAS, photo_thumb_path:null, photo_bucket:null, description:null },
      { id:'prod-calcetas', name:'Par de calcetas', category:'socks',
        price:200, sizes:['Universal'], photo_thumb_path:null, photo_bucket:null, description:null },
      { id:'prod-kit', name:'Kit Tanner Completo', category:'kit',
        price:1500, sizes:TALLAS, photo_thumb_path:null, photo_bucket:null, description:null }
    ];
    const RESP = { v2_portal_home: HOME, v2_portal_progress: PROGRESS,
      v2_portal_statement: STATEMENT,
      v2_portal_calendar: [], v2_portal_catalog: CATALOGO, v2_portal_parking: { passes:[] },
      // Mi pedido (22/10/2026): ya llegó a la tienda.
      v2_portal_orders: [{ id:'o1', folio:'PED-2026-00008', total:1299, paid:1299, stage:'para_entregar', items:[
        { description:'Jersey Lechuguilla', quantity:1, talla:'10', nombre:'JULIÁN', numero:'17', manga:'corta' }] }],
      // Comprar otra vez (13/10/2026): un jersey que sigue y una pieza que ya no.
      v2_portal_last_order: { folio:'FAM-QA-0', createdAt:'2026-01-10T12:00:00Z', items:[
        { productId:'prod-jersey', quantity:1, talla:'12', nombre:'MATI', numero:'9', manga:'larga' },
        { productId:'prod-ya-no', quantity:1, talla:'M' }] },
      // Sus profes (13/10/2026): la de su categoría, Dirección, y una de otra categoría que no debe salir.
      v2_portal_staff: [
        { id:'s1', fullName:'Ana Ruiz', title:'Formadora T10', level:'formador', photoThumbPath:null, categories:['T10'] },
        { id:'s2', fullName:'Brandon Andrade', title:'Director deportivo', level:'direccion', photoThumbPath:null, categories:[] },
        { id:'s3', fullName:'Otro Profe', title:'Formador T6', level:'formador', photoThumbPath:null, categories:['T6'] }] };
    export const supabase = {
      functions:{ invoke:async(name,{body}={})=>{
        // h115: la vuelta pregunta el estado real al servidor.
        if(body.action==='estado') return {data:{estado:sessionStorage.getItem('qa.estado')||'ok'},error:null};
        const l=JSON.parse(sessionStorage.getItem('__invoca')||'[]'); l.push({name,body}); sessionStorage.setItem('__invoca',JSON.stringify(l));
        // Orders API: sin correo real, la función contesta 400 {falta:'correo'}.
        if(!body.email) return {data:null,error:{message:'Edge Function returned a non-2xx status code',
          context:{json:async()=>({error:'Mercado Pago pide un correo para mandarte tu comprobante.',falta:'correo'})}}};
        return {data:{url:'/v2/familias/?pago=cuenta&i=11111111-1111-4111-8111-111111111111&estado=ok',amount:1800},error:null}; } },
      auth:{ getSession:async()=>({data:{session:{user:{id:'u1'}}}}),
             getUser:async()=>({data:{user:{app_metadata:{}}}}),
             signOut:async()=>({}) } };
    export const money = new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
    export const $ = id => document.getElementById(id);
    window.__decisiones = [];
    window.__pedidos = [];
    export async function rpc(name, params={}){
      if(name==='v2_portal_attendance'){
        window.__mesPedidos.push(params);
        return params.from_date.startsWith('2026-09') ? MES : MES_VACIO;
      }
      if(name==='v2_portal_paperwork') return PAPERWORK;
      if(name==='v2_portal_online_payment') return EN_LINEA
        ? { enabled:true, cuenta:1800, pedidos:[{ folio:'PED-2026-00009', falta:450 }],
            cargos:[{ chargeId:'c0000000-0000-4000-8000-000000000001', label:'Mensualidad oct', category:'Mensualidad', amount:600 },
                    { chargeId:'c0000000-0000-4000-8000-000000000002', label:'Mensualidad nov', category:'Mensualidad', amount:600 },
                    { chargeId:'c0000000-0000-4000-8000-000000000003', label:'Inscripción', category:'Inscripción', amount:600 }] } : { enabled:false };
      // h111: el recibo con el folio del cobro, armado en el servidor.
      if(name==='v2_portal_receipt'){ (window.__recibos=window.__recibos||[]).push(params); return { folio:'C-0071', fecha:'2026-09-10', tanners:['Gianluca Enríquez'],
        lineas:[{label:'Mensualidad sep', amount:800}], metodos:[{method:'cash', amount:800}], total:800, referencia:null }; }
      // Esta semana aprendemos (h81, 09/11/2026).
      // h90 · D: sin Reto publicado, llega el objetivo del Formador.
      // h122 (13/12/2026): sin Reto de hoy pero con semanas publicadas y resultado de la pasada.
      if(name==='v2_portal_week' && new URLSearchParams(location.search).get('semana')==='viene') return { category:'T10', baby:false, weekStart:'2026-09-21', primary:null, behavior:null, objective:null,
        next:[{ weekStart:'2026-09-28', code:'jugar_juntos', name:'Jugar juntos' }], lastWeek:{ weekStart:'2026-09-14', code:'balon', name:'Balón', result:'si', repeats:false } };
      if(name==='v2_portal_week' && new URLSearchParams(location.search).get('semana')==='objetivo') return { category:'T10', baby:false, weekStart:'2026-09-21', primary:null, behavior:null, objective:'Que pasen y se muevan' };
      if(name==='v2_portal_week') return { category:'T10', baby:false, weekStart:'2026-09-21',
        primary:{ code:'1v1', name:'Ganar el 1 contra 1', question:'¿Cómo supero a mi rival?', phrase:null }, behavior:'Que se atrevan a encarar',
        // h122: lo que viene (sólo publicado) y cómo nos fue (la nota del profe nunca llega).
        next:[{ weekStart:'2026-09-28', code:'jugar_juntos', name:'Jugar juntos' }, { weekStart:'2026-10-05', code:'r4', name:'Defender juntos' }],
        lastWeek:{ weekStart:'2026-09-14', code:'1v1', name:'Ganar el 1 contra 1', result:'todavia_no', repeats:true } };
      // Acuerdo de pago (21/10/2026): la familia lo ve y toca "Enterado".
      if(name==='v2_portal_agreement') return { id:'ac1', state:'active', total:1600, paid:600, note:'Paga en quincenas',
        acknowledgedAt: window.__enterado || null,
        installments:[{ seq:1, due:'2026-10-26', amount:600, state:'paid' }, { seq:2, due:'2026-11-10', amount:1000, state:'pending' }],
        next:{ seq:2, due:'2026-11-10', amount:1000 } };
      // Premio por puntualidad (08/11/2026): la familia ve cómo va.
      if(name==='v2_portal_patches') return [{ name:'Parche de Iniciación Tanner', variant:'tanner', reason:null, awardedOn:'2026-11-07' }, { name:'Parche de Campeones', variant:null, reason:'Copa León 2026', awardedOn:'2026-11-08' }];
      if(name==='v2_portal_punctuality') return { year:2027, months:[1,2,3,4,5,6,7,8,9,10,11].map(m => ({ month:m, state: m===3 ? 'tarde' : m<=7 ? 'a_tiempo' : 'pendiente' })),
        kit:{ state:'ganado', onTime:5, of:5, percent:20 }, december:{ state:'perdido', onTime:6, of:11, percent:50 },
        kitCode:{ code:'PUNTUAL27RTYE', startsOn:'2027-06-01', endsOn:'2027-08-31', used:false, expired:false, orderFolio:null } };
      if(name==='v2_portal_acknowledge_agreement'){ window.__enterado = '2026-10-21T18:00:00Z'; window.__enterados = (window.__enterados||0) + 1;
        return { ok:true, acknowledgedAt: window.__enterado }; }
      if(name==='v2_portal_decide_image_consent'){
        window.__decisiones.push(params);
        PAPERWORK = { ...PAPERWORK, image_consent:{
          status: params.authorize ? 'autoriza' : 'no_autoriza',
          authorized: !!params.authorize,
          decided_at: params.authorize ? '2026-09-23T12:00:00Z' : null,
          notice_version: 'uso_de_imagen v1' } };
        return { ok:true };
      }
      if(name==='v2_portal_place_order'){
        window.__pedidos.push(params);
        return { folio:'PED-QA-001', total:0 };
      }
      return RESP[name] ?? null;
    }
    export const PUSH_PUBLIC_KEY = 'x';
    export function urlBase64ToUint8Array(){ return new Uint8Array(); }
    export const shellIcon = () => '';
    export const navItems = [];
    export function navigationMap(){ return new Map(); }
    export function moduleAccess(){ return false; }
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

// El reloj se fija en septiembre 2026 para que "este mes" sea determinista.
await pagina.addInitScript(() => {
  const Real = Date;
  const FIJO = new Real(2026, 8, 23, 12, 0, 0);
  class D extends Real {
    constructor(...a) { if (!a.length) { super(FIJO.getTime()); } else { super(...a); } }
    static now() { return FIJO.getTime(); }
  }
  window.Date = D;
});

await pagina.goto('http://127.0.0.1:4601/v2/familias/', { waitUntil: 'networkidle' });
await pagina.waitForSelector('#appView:not(.hidden)', { timeout: 8000 });

const revisiones = [];
const revisa = (nombre, ok, detalle = '') => revisiones.push({ nombre, ok, detalle });

// Ir a Progreso
await pagina.click('.fam-nav-item[data-tab="progreso"]');
await pagina.waitForSelector('#famMesCard', { timeout: 6000 });
await pagina.waitForFunction(() => !/Cargando/.test(document.getElementById('famMesBody')?.textContent || 'Cargando'), { timeout: 6000 });

await pagina.waitForSelector('#famStaff .fam-staff-p', { timeout: 4000 }).catch(() => {});
const profes = await pagina.$$eval('#famStaff .fam-staff-p strong', e => e.map(x => x.textContent));
revisa('"Sus profes": su formadora y Dirección, no la de otra categoría', JSON.stringify(profes) === '["Ana Ruiz","Brandon Andrade"]', JSON.stringify(profes));
revisa('"Sus profes" sin teléfono', !/\d{10}/.test(await pagina.textContent('#famStaff').catch(() => '')));
const mes = (await pagina.textContent('#famMesCard')).replace(/\s+/g, ' ');
revisa('la tarjeta dice de qué mes habla', /Septiembre de 2026/.test(mes), mes.slice(0, 90));
revisa('muestra el porcentaje del mes', /60%/.test(mes), mes.slice(0, 160));
revisa('dice sobre cuántos entrenamientos con lista', /sobre 10 entrenamientos con lista tomada/.test(mes), mes.slice(0, 260));
revisa('identifica las justificadas', /2 faltas justificadas/.test(mes), mes.slice(0, 260));
revisa('cuenta los retardos aparte', /1 retardo/.test(mes), mes.slice(0, 260));
revisa('usa la meta del becado (90%), no la ordinaria', /objetivo 90%/.test(mes), mes.slice(0, 260));
revisa('avisa la asistencia baja en tono de apoyo', /escríbenos/.test(mes), mes.slice(0, 400));

// El bug que esto cierra: un retardo no es una falta.
revisa('un retardo se ve como "Llegó tarde", no como "Faltó"', /Llegó tarde/.test(mes), mes.slice(0, 400));
revisa('una justificada se ve identificada como tal', /Falta justificada/.test(mes), mes.slice(0, 400));

const recientes = (await pagina.textContent('#famBody')).replace(/\s+/g, ' ');
const semanaTxt = (await pagina.textContent('.fam-semana').catch(() => '')).replace(/\s+/g, ' ');
if (process.env.SHOTS) await (await pagina.$('.fam-semana')).screenshot({ path: `${process.env.SHOTS}/familias-semana.png` });
revisa('[semana] "Esta semana aprendemos" con el Reto, su pregunta y lo que buscamos', /Esta semana aprendemos/.test(semanaTxt) && /RETO/.test(semanaTxt) && /Ganar el 1 contra 1/.test(semanaTxt) && /¿Cómo supero a mi rival\?/.test(semanaTxt) && /Buscamos: Que se atrevan a encarar/.test(semanaTxt), semanaTxt.slice(0, 200));
revisa('[semana] "Cómo nos fue": la semana pasada salió Todavía no y se repasa', /La semana pasada · Ganar el 1 contra 1/.test(semanaTxt) && /Todavía no/.test(semanaTxt) && /Lo repasamos esta semana/.test(semanaTxt), semanaTxt.slice(0, 400));
revisa('[semana] "Lo que viene" con las semanas publicadas en orden', /Lo que viene/.test(semanaTxt) && /28 sept?\s*Jugar juntos/i.test(semanaTxt) && /5 oct\s*Defender juntos/i.test(semanaTxt) && semanaTxt.indexOf('Jugar juntos') < semanaTxt.indexOf('Defender juntos'), semanaTxt.slice(0, 500));
// Auditoría 19/10/2026: dos porcentajes distintos en la misma pantalla confundían.
revisa('el resumen de arriba dice que es de toda la temporada (y sólo él)', (recientes.match(/En toda la temporada/g) || []).length === 1 && !/En toda la temporada/.test(mes));
revisa('la lista de entrenamientos no se repite abajo', !/Últimos entrenamientos/.test(recientes));
const flecha = await pagina.$eval('#famMesNav [data-mes="prev"]', b => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); });
revisa('las flechas del mes se pueden tocar con el dedo (44px)', flecha >= 44, String(flecha));
revisa('la lista de últimos entrenamientos ya no llama "Faltó" a un retardo',
  !/Entrenamiento 20 de sep[^|]*Faltó/.test(recientes) && /Llegó tarde/.test(recientes), recientes.slice(0, 200));

// Navegación de meses
await pagina.click('#famMesNav [data-mes="prev"]');
await pagina.waitForFunction(() => /Agosto/.test(document.getElementById('famMesLabel')?.textContent || ''), { timeout: 6000 });
const pedidos = await pagina.evaluate(() => window.__mesPedidos);
revisa('al cambiar de mes se pide el rango correcto',
  pedidos.some(p => p.from_date === '2026-08-01' && p.to_date === '2026-08-31'),
  JSON.stringify(pedidos).slice(0, 200));
const agosto = (await pagina.textContent('#famMesBody')).replace(/\s+/g, ' ');
revisa('un mes sin listas lo dice, no pinta un cero', /Todavía no hay listas tomadas/.test(agosto), agosto.slice(0, 140));

// No se puede ir al futuro
await pagina.click('#famMesNav [data-mes="next"]');
await pagina.waitForTimeout(200);
await pagina.click('#famMesNav [data-mes="next"]');
await pagina.waitForTimeout(200);
const etiqueta = await pagina.textContent('#famMesLabel');
revisa('no deja avanzar al futuro', /Septiembre de 2026/.test(etiqueta), etiqueta);

// Privacidad: sólo se piden ids de los propios hijos
const idsPedidos = await pagina.evaluate(() => [...new Set(window.__mesPedidos.map(p => p.player_id))]);
revisa('sólo pide la asistencia de su propio Tanner',
  idsPedidos.length === 1 && idsPedidos[0] === 'p1', JSON.stringify(idsPedidos));

/* ¿Podemos publicar sus fotos?
   Es la tarjeta que convierte 55 pendientes en 55 respuestas. Lo que se vigila
   aquí es que el "no" sea una respuesta de primera clase: mismo peso que el
   "sí", guardada igual, y que la familia pueda cambiar de opinión después. */
await pagina.click('.fam-nav-item[data-tab="cuenta"]');
// Rediseño 08/12/2026: Cuenta abre en "Pagos"; movimientos y trámites viven en su pestaña.
await pagina.waitForSelector('.fam-acuerdo', { timeout: 6000 });
revisa('[cuenta] abre en Pagos con cuatro pestañas (Pagos, Beca, Trámites, Movimientos)', await pagina.getAttribute('[data-cuenta="pagos"]', 'aria-selected') === 'true' && JSON.stringify(await pagina.$$eval('[data-cuenta]', b => b.map(x => x.dataset.cuenta))) === '["pagos","becas","tramites","movimientos"]');

/* Acuerdo de pago (21/10/2026): "que lo puedan ver y haya registro". */
const acuerdo = (await pagina.textContent('.fam-acuerdo')).replace(/\s+/g, ' ');
revisa('[acuerdo] la familia ve su acuerdo con lo que lleva', /Tu acuerdo de pago/.test(acuerdo) && /\$600\.00 de \$1,600\.00/.test(acuerdo), acuerdo.slice(0, 160));
revisa('[acuerdo] dice el próximo pago y que no hay recargo si cumple', /10 de noviembre/.test(acuerdo) && /no se cobra recargo/.test(acuerdo), acuerdo.slice(0, 260));
revisa('[acuerdo] cada pago con su estado', JSON.stringify(await pagina.$$eval('.fam-pagos li', els => els.map(e => e.dataset.state))) === JSON.stringify(['paid','pending']));
await pagina.click('#acuerdoEnterado');
await pagina.waitForSelector('.fam-acuerdo-visto', { timeout: 4000 });
revisa('[acuerdo] "Enterado" queda registrado y lo dice', await pagina.evaluate(() => window.__enterados) === 1 && /Lo viste el 21 de octubre/.test(await pagina.textContent('.fam-acuerdo-visto')));
/* Recibo en el portal (02/12/2026, opción D): cada pago trae "Ver recibo" y
   abre el PDF del club, armado con los datos de su estado de cuenta. */
await pagina.click('[data-cuenta="movimientos"]');
await pagina.waitForSelector('.fam-mov[data-kind="payment"]', { timeout: 4000 });
revisa('[recibo] cada pago recibido trae "Ver recibo"', (await pagina.$$eval('.fam-mov[data-kind="payment"] .fam-recibo', b => b.map(x => x.textContent.trim()))).join('|') === 'Ver recibo');
await pagina.evaluate(() => { window.__abierto = ''; window.open = () => ({ location: { set href(v) { window.__abierto = v; } }, close() {} }); });
await pagina.click('.fam-recibo[data-recibo-pago]');
await pagina.waitForFunction(() => /^blob:/.test(window.__abierto || ''), null, { timeout: 8000 }).catch(() => {});
const pdfPortal = await pagina.evaluate(async () => { try { const b = await (await fetch(window.__abierto)).blob(); return { tipo: b.type, n: b.size, ini: (await b.slice(0, 5).text()) }; } catch (e) { return { error: String(e) }; } });
revisa('[recibo] abre un PDF de verdad', pdfPortal.ini === '%PDF-' && pdfPortal.n > 2000, JSON.stringify(pdfPortal));
revisa('[recibo] lo pide al servidor con el id del pago (mismo folio que Taquilla)', JSON.stringify(await pagina.evaluate(() => window.__recibos)) === JSON.stringify([{ payment_id:'9f3c2a10-1111-2222-3333-444455556666' }]));
await pagina.click('[data-cuenta="pagos"]');
await pagina.waitForSelector('.fam-punt', { timeout: 4000 });
const punt = (await pagina.textContent('.fam-punt')).replace(/\s+/g, ' ');
revisa('[puntualidad] la familia ve sus meses y el premio', /Premio por puntualidad/.test(punt) && /6 de 11/.test(punt) && (await pagina.$$('.fam-punt-meses li')).length === 11 && await pagina.getAttribute('.fam-punt-meses li:nth-child(3)', 'data-state') === 'tarde', punt.slice(0, 160));
revisa('[puntualidad] dice por qué ya no alcanza y lleva a las reglas', /un mes se pagó tarde/.test(punt) && await pagina.getAttribute('.fam-punt-liga', 'href') === '/centro-tanner/');
revisa('[puntualidad] la familia ve SU código del kit, con vigencia y un uso', /Tu código para el kit/.test(punt) && /PUNTUAL27RTYE/.test(punt) && /un solo uso/.test(punt) && /31 de agosto/.test(punt), punt.slice(0, 300));
// Los parches viven ahora en Mi Tanner, junto a su ficha.
await pagina.click('.fam-nav-item[data-tab="progreso"]');
await pagina.waitForSelector('.par-seccion-portal', { timeout: 6000 });
const parc = (await pagina.textContent('.par-seccion-portal').catch(() => '')).replace(/\s+/g, ' ');
revisa('[parches] la familia ve los parches de su hijo, con fecha y de qué fue', /Sus parches/.test(parc) && /Iniciación/.test(parc) && /Campeón/.test(parc) && /Copa León 2026/.test(parc) && /8 nov 2026/.test(parc), parc.slice(0, 200));
revisa('[parches] sin quién lo registró ni conteos', !/Brandon|registr|faltan|de \d/i.test(parc), parc.slice(0, 200));
revisa('[parches] el de Campeón con su arte', /campeon-azul-sin-numero\.png/.test(await pagina.getAttribute('.par-seccion-portal .par-item:nth-child(2) img', 'src').catch(() => '') || '') && (await pagina.textContent('.par-seccion-portal .par-num').catch(() => '')) === '1');
await pagina.click('.fam-nav-item[data-tab="cuenta"]');
await pagina.waitForSelector('.fam-acuerdo', { timeout: 6000 });
if (process.env.SHOTS) { await pagina.$eval('.fam-punt', e => e.scrollIntoView({ block:'center' })); await pagina.screenshot({ path:`${process.env.SHOTS}/familias-puntualidad.png` }); }
revisa('[acuerdo] ya no vuelve a pedir "Enterado"', !(await pagina.$('#acuerdoEnterado')));
await pagina.click('[data-cuenta="tramites"]');
await pagina.waitForSelector('.fam-imagen', { timeout: 4000 });
const tarjeta = (await pagina.textContent('.fam-imagen')).replace(/\s+/g, ' ');
revisa('se le pregunta por las fotos, no se asume', /¿Podemos publicar sus fotos\?/.test(tarjeta), tarjeta.slice(0, 160));
revisa('dice que decir que no no afecta la inscripción',
  /no afecta su inscripción/.test(tarjeta), tarjeta.slice(0, 300));
revisa('las dos respuestas están a la misma altura',
  (await pagina.$$('.fam-imagen-botones .fam-btn')).length === 2);
revisa('la pregunta NO se repite abajo como documento',
  !/Uso de fotos y video/.test(await pagina.textContent('#famBody')));

await pagina.click('[data-imagen="no"]');
await pagina.waitForFunction(() => /no autorizado/.test(document.querySelector('.fam-imagen')?.textContent || ''), { timeout: 6000 });
const dijoNo = await pagina.evaluate(() => window.__decisiones);
revisa('el "no" se manda al servidor, no se queda en la pantalla',
  dijoNo.length === 1 && dijoNo[0].authorize === false && dijoNo[0].player_id === 'p1',
  JSON.stringify(dijoNo));
const trasNo = (await pagina.textContent('.fam-imagen')).replace(/\s+/g, ' ');
revisa('después de decir que no, ya no se le vuelve a preguntar',
  !/¿Podemos publicar sus fotos\?/.test(trasNo) && /No aparece en las redes/.test(trasNo), trasNo.slice(0, 220));
revisa('pero puede cambiar de opinión', await pagina.isVisible('[data-imagen="si"]'));

await pagina.click('[data-imagen="si"]');
await pagina.waitForFunction(() => /autorizado/.test(document.querySelector('.fam-imagen')?.textContent || ''), { timeout: 6000 });
const trasSi = (await pagina.textContent('.fam-imagen')).replace(/\s+/g, ' ');
revisa('cambiar a sí queda registrado con su fecha',
  /Sí puede aparecer/.test(trasSi) && /Desde el/.test(trasSi), trasSi.slice(0, 220));

/* ===== LA TIENDA, Y EL JERSEY TALLA 6 QUE NADIE PIDIÓ =====

   La talla se ofrecía en un <select>, y un <select> nace con su primera
   opción puesta. Mientras el catálogo no tuvo tallas no se notó. El día que
   se capturaron las doce, un papá de un Tanner de catorce que tocara
   "Agregar" sin abrir el selector pedía un jersey talla 6 — y el pedido se
   veía normal, con su talla y todo, hasta que llegaba la caja. */
await pagina.click('[data-tab="tienda"]');
await pagina.waitForSelector('.fam-prod', { timeout: 6000 });

// El kit primero: un club vende el uniforme, no las piezas.
const vitrina = await pagina.$$eval('.fam-prod strong', n => n.map(x => x.textContent.trim()));
revisa('el kit encabeza la vitrina', /Kit Tanner/.test(vitrina[0] || ''), vitrina.join(' | '));

// Ya no hay <select> que preseleccione nada.
revisa('la talla ya no es un desplegable que elige solo',
  (await pagina.$$('.fam-prod select')).length === 0);
// Los botones existen, pero PLEGADOS: se cuentan al abrir, mas abajo.
revisa('la tarjeta dice cuántas tallas hay sin enseñarlas todas',
  /12 disponibles/.test(await pagina.textContent('[data-abre="prod-jersey"]')),
  await pagina.textContent('[data-abre="prod-jersey"]'));
revisa('y ninguna viene marcada de entrada',
  (await pagina.$$('.fam-talla.activa')).length === 0);

// EL CASO: agregar sin elegir talla no manda nada.
await pagina.click('[data-add="prod-jersey"]');
await pagina.waitForTimeout(250);
revisa('sin elegir talla no se agrega nada al carrito',
  (await pagina.$$('#famCart')).length === 0);
// El aviso va en LA tarjeta que se tocó, no en la primera de la lista ni en
// una alerta: quien compra tiene que verlo donde puso el dedo.
const tarjetaJersey = await pagina.$eval('[data-add="prod-jersey"]', b => b.closest('.fam-prod').textContent);
revisa('y la tarjeta que se tocó dice qué falta, sin tapar la pantalla',
  /Elige la talla/.test(tarjetaJersey), tarjetaJersey);
revisa('el aviso NO se riega a las demás tarjetas',
  (await pagina.$$('.fam-aviso')).length === 1);

// Una talla única no cobra un toque que no informa.
revisa('las calcetas Universal no piden elegir talla',
  (await pagina.$$('[data-tallas="prod-calcetas"]')).length === 0);
revisa('y lo dicen en vez de callarlo',
  /Talla Universal/.test(await pagina.textContent('.fam-prods')));

/* ===== LAS TALLAS YA NO SE DESPLIEGAN TODAS =====

   Ocho productos con doce tallas cada uno median 5,650px de alto: scroll
   eterno para una tienda de ocho cosas. Ahora la tarjeta dice una linea y las
   tallas aparecen SOLO en la que se toco, en una fila que se desliza y
   separada por quien es —un papa que busca la 10 de su hijo no tiene por que
   leerla entre puras tallas de adulto—. */
revisa('las tallas NO se despliegan solas: la tarjeta empieza plegada',
  (await pagina.$$('[data-tallas="prod-jersey"]')).length === 0);
revisa('y en su lugar hay una línea que invita a elegir',
  await pagina.isVisible('[data-abre="prod-jersey"]'));

await pagina.click('[data-abre="prod-jersey"]');
await pagina.waitForTimeout(200);
revisa('al abrirla salen las doce, ahora sí',
  (await pagina.$$('[data-tallas="prod-jersey"] .fam-talla')).length === 12);
revisa('al tocarla se abren, y separadas por niño y adulto',
  (await pagina.$$eval('[data-tallas="prod-jersey"] .fam-grupo > span',
    n => n.map(x => x.textContent.trim()).join(','))) === 'Niño,Adulto',
  await pagina.$$eval('[data-tallas="prod-jersey"] .fam-grupo > span', n => n.map(x=>x.textContent).join(',')));
// Una fila que se desliza, no un bloque que se parte en seis renglones.
revisa('cada grupo es una sola fila, no un bloque que se parte',
  await pagina.$eval('[data-tallas="prod-jersey"] .fam-fila',
    n => getComputedStyle(n).overflowX === 'auto'));
// Solo un panel abierto a la vez: dos vuelven a llenar la pantalla de botones.
revisa('abrir una no abre las demás',
  (await pagina.$$('[data-tallas]')).length === 1);

// Con talla elegida sí entra, y aparecen nombre y número.
await pagina.click('[data-tallas="prod-jersey"] [data-talla="14"]');
await pagina.waitForTimeout(200);
// Al elegir se cierra: la talla ya se ve en la línea, y dejarlo abierto
// obliga a un toque más para seguir.
revisa('al elegir, el panel se cierra solo',
  (await pagina.$$('[data-tallas="prod-jersey"]')).length === 0);
revisa('y la línea ya dice cuál se eligió',
  /Talla 14/.test(await pagina.textContent('[data-abre="prod-jersey"]')),
  await pagina.textContent('[data-abre="prod-jersey"]'));
// La marca vive en la linea plegada, no en un chip suelto.
revisa('la talla elegida se marca',
  /Talla 14/.test(await pagina.textContent('[data-abre="prod-jersey"]')));
revisa('el nombre y el número aparecen hasta que hay talla',
  await pagina.isVisible('[data-pnombre="prod-jersey"]'));
await pagina.fill('[data-pnombre="prod-jersey"]', 'Matías');
await pagina.fill('[data-pnumero="prod-jersey"]', '11');
await pagina.click('[data-add="prod-jersey"]');
await pagina.waitForSelector('#famCart', { timeout: 6000 });
const carrito = (await pagina.textContent('#famBody')).replace(/\s+/g, ' ');
revisa('el renglón dice talla, manga, nombre y número',
  /14 · Manga corta · Matías · #11/.test(carrito), carrito.slice(0, 400));
revisa('la barra del carrito dice para quién es el pedido',
  /para /.test(await pagina.textContent('#famCart')), await pagina.textContent('#famCart'));

// Un número que no es número se dice, no se estampa mal.
await pagina.click('[data-abre="prod-kit"]');
await pagina.waitForTimeout(150);
await pagina.click('[data-tallas="prod-kit"] [data-talla="12"]');
await pagina.waitForTimeout(150);
await pagina.fill('[data-pnumero="prod-kit"]', 'abc');
await pagina.click('[data-add="prod-kit"]');
await pagina.waitForTimeout(250);
revisa('un dorsal inválido no se agrega, y lo explica',
  /1 a 3 d/.test(await pagina.textContent('.fam-prods')),
  (await pagina.textContent('.fam-prods')).slice(0, 300));

// Y lo que se manda al servidor lleva la talla que la familia eligió.
await pagina.click('#famCheckout');
// Plazo para recoger (22/10/2026): antes de apartar se avisa y se acepta.
await pagina.waitForSelector('.tosdlg-ok', { timeout: 4000 }).catch(() => {});
revisa('antes de apartar avisa los 30 días para recoger', /30 días para recoger/.test(await pagina.textContent('.tosdlg-msg').catch(() => '')));
await pagina.click('.tosdlg-ok');
await pagina.waitForTimeout(600);
const pedidosTienda = await pagina.evaluate(() => window.__pedidos);
revisa('se manda un solo pedido', pedidosTienda.length === 1, JSON.stringify(pedidosTienda));
revisa('con la talla que la familia eligió, no con la primera de la lista',
  pedidosTienda[0]?.items?.[0]?.talla === '14', JSON.stringify(pedidosTienda[0]?.items));
// La llave vieja también, por si el despliegue de la base va detrás.
revisa('y con la llave vieja de talla, para no romper a quien va atrás',
  pedidosTienda[0]?.items?.[0]?.size === '14');
/* EL NOMBRE ESTAMPADO VIAJA EN EL PEDIDO, NO EN LAS NOTAS.
 *
 * Esta revisión exigía lo contrario —que el nombre fuera texto libre en
 * 'notes'— y con eso estaba consagrando un defecto: la hoja de producción lee
 * 'nombrePers' y 'numero' de cada renglón, así que una familia pedía el jersey
 * con el nombre de su hijo, el club lo cobraba, y el maquilador recibía una
 * hoja sin nombre. */
const linea = pedidosTienda[0]?.items?.[0] || {};
revisa('el nombre estampado viaja en el pedido, donde la hoja lo lee',
  linea.personalizationName === 'Matías', JSON.stringify(linea));
revisa('y el dorsal también', linea.number === '11', JSON.stringify(linea));
revisa('ya no se cuela como texto libre en las notas',
  !/Matías/.test(pedidosTienda[0]?.notes || ''), String(pedidosTienda[0]?.notes));
// El mismo formato de línea que usa el mostrador: un solo formato de pedido
// para todo el club, no dos.
revisa('la línea dice de qué tipo es, como las del mostrador',
  linea.kind === 'product', JSON.stringify(linea));
revisa('el carrito queda vacío tras apartar', (await pagina.$$('#famCart')).length === 0);

const desborde = await pagina.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
revisa('no hay scroll horizontal en iPhone', !desborde);

// De vuelta a Progreso: la captura de evidencia es la del mes de asistencia.
await pagina.click('.fam-nav-item[data-tab="progreso"]');
await pagina.waitForSelector('#famMesLabel', { timeout: 6000 });

// La captura se toma en septiembre, que es el mes con datos.
await pagina.waitForFunction(() => /Septiembre/.test(document.getElementById('famMesLabel')?.textContent || ''), { timeout: 4000 });
await pagina.waitForFunction(() => /60%/.test(document.getElementById('famMesBody')?.textContent || ''), { timeout: 4000 });
await pagina.screenshot({ path: path.join(RAIZ, 'docs/evidencias/familias-asistencia-mes.png'), fullPage: false });

// El link público manda a la familia con cuenta a /familias/?tab=tienda
// ("¿Ya eres familia Tanner? Entrar"): tiene que abrir en la Tienda.
await pagina.goto('http://127.0.0.1:4601/v2/familias/?tab=tienda', { waitUntil: 'networkidle' });
await pagina.waitForSelector('#appView:not(.hidden)', { timeout: 8000 });
revisa('?tab=tienda abre el portal en la Tienda',
  await pagina.getAttribute('.fam-nav-item[data-tab="tienda"]', 'aria-current') === 'page');
// Una sola tienda (09/12/2026): arriba la vitrina y UNA puerta a la tienda
// oficial; ya no está la tarjeta "Tienda del club" repetida.
await pagina.waitForSelector('.fam-vitrina', { timeout: 6000 });
revisa('la Tienda abre con la vitrina y una sola puerta a la tienda oficial',
  await pagina.getAttribute('.fam-vitrina [data-tienda-oficial]', 'href') === '/tienda'
  && await pagina.locator('[data-tienda-oficial]').count() === 1
  && !/Tienda del club/.test(await pagina.textContent('#famBody')));
// Comprar otra vez: la tarjeta con lo de la vez pasada, el aviso de talla y
// lo que ya no se vende; un toque lo deja en el carrito con nombre y manga.
await pagina.waitForSelector('[data-otravez]', { timeout: 6000 });
const otraVez = await pagina.textContent('.fam-otravez');
revisa('"Comprar otra vez" enseña lo de la vez pasada con su precio de hoy', /Jersey/.test(otraVez) && /12/.test(otraVez) && /699/.test(otraVez), otraVez);
revisa('avisa que la talla merece revisarse a los 8 meses', /hace 8 meses/.test(otraVez), otraVez);
revisa('y dice lo que ya no está en la tienda', /ya no está en la tienda/.test(otraVez), otraVez);
await pagina.click('[data-otravez]');
await pagina.waitForSelector('#famCart', { timeout: 4000 });
const carritoOtraVez = await pagina.textContent('#famBody');
revisa('un toque y queda en el carrito, con nombre y manga', /MATI/.test(carritoOtraVez) && /larga/i.test(carritoOtraVez), carritoOtraVez.slice(0, 300));
revisa('con el carrito lleno la tarjeta se quita', (await pagina.$$('[data-otravez]')).length === 0);

// Varias tallas a la vez (18/10/2026): "una chica y una grande" del short.
await pagina.click('[data-abre="prod-short"]');
await pagina.waitForTimeout(150);
revisa('una pieza sin estampado dice "Elige tallas · una o varias"', /Elige tallas/.test(await pagina.textContent('[data-abre="prod-short"]')));
await pagina.click('[data-tallas="prod-short"] [data-talla="S"]');
await pagina.waitForTimeout(100);
await pagina.click('[data-tallas="prod-short"] [data-talla="L"]');
await pagina.waitForTimeout(100);
revisa('el panel se queda abierto y marca las dos', (await pagina.$$('[data-tallas="prod-short"] .fam-talla.activa')).length === 2);
await pagina.click('[data-vcant="prod-short::L::1"]');
await pagina.waitForTimeout(100);
revisa('cada talla con su cantidad y el botón suma todo', /Agregar 3 piezas · \$1,050(?!\.\d)/.test(await pagina.textContent('[data-add="prod-short"]')), await pagina.textContent('[data-add="prod-short"]'));
// Clic directo: Playwright espera "estable" un botón que no se mueve (medido 3 veces igual).
await pagina.$eval('[data-add="prod-short"]', b => b.click());
await pagina.waitForTimeout(200);
revisa('se agrega de un toque y la tarjeta lo dice', /3 piezas \(S, 2 L\)/.test(await pagina.textContent('.fam-recien')), await pagina.textContent('.fam-recien').catch(() => ''));
revisa('y el carrito trae el short en dos tallas', /Short/.test(await pagina.textContent('#famBody')));
await pagina.goto('http://127.0.0.1:4601/v2/familias/?tab=inventada', { waitUntil: 'networkidle' });
await pagina.waitForSelector('#appView:not(.hidden)', { timeout: 8000 });
// Desde la fase 2 (18/10/2026) el portal abre en Inicio.
revisa('un ?tab= desconocido abre en Inicio',
  await pagina.getAttribute('.fam-nav-item[data-tab="inicio"]', 'aria-current') === 'page');
await pagina.waitForSelector('.fam-pedido', { timeout: 5000 }).catch(() => {});
const miPedido = (await pagina.textContent('.fam-pedido').catch(() => '')).replace(/\s+/g, ' ');
revisa('Inicio dice en qué paso va el pedido', /¡Ya llegó! Pasa por él/.test(miPedido) && /PED-2026-00008/.test(miPedido) && /JULIÁN · #17/.test(miPedido), miPedido);
revisa('y marca el paso actual', await pagina.textContent('.fam-pasos [aria-current="step"] em').catch(() => '') === 'Listo');
if (process.env.SHOTS) await (await pagina.$('.fam-pedidos')).screenshot({ path: `${process.env.SHOTS}/mi-pedido.png` });
await pagina.goto('http://127.0.0.1:4601/v2/familias/?tab=gafete', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.fam-seg', { timeout: 8000 }).catch(() => {});
revisa('la liga vieja ?tab=gafete abre Club en Estacionamiento',
  await pagina.getAttribute('.fam-nav-item[data-tab="club"]', 'aria-current') === 'page'
  && await pagina.getAttribute('[data-club="gafete"]', 'aria-selected') === 'true');

// h90 · D (12/11/2026): sin Reto publicado, la familia ve el objetivo del Formador.
await pagina.goto('http://127.0.0.1:4601/v2/familias/?tab=progreso&semana=objetivo', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.fam-semana', { timeout: 6000 }).catch(() => {});
const objTxt = (await pagina.textContent('.fam-semana').catch(() => '')).replace(/\s+/g, ' ');
revisa('[semana] sin Reto publicado sale el objetivo que escribió el Formador', /Esta semana trabajamos/.test(objTxt) && /OBJETIVO DE LA SEMANA/.test(objTxt) && /Que pasen y se muevan/.test(objTxt) && !/RETO/.test(objTxt.replace('OBJETIVO','')), objTxt.slice(0, 300));

// h122: sin Reto de esta semana, la tarjeta igual dice cómo nos fue y lo que viene.
await pagina.goto('http://127.0.0.1:4601/v2/familias/?tab=progreso&semana=viene', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.fam-semana', { timeout: 6000 }).catch(() => {});
const vieneTxt = (await pagina.textContent('.fam-semana').catch(() => '')).replace(/\s+/g, ' ');
if (process.env.SHOTS) await (await pagina.$('.fam-semana')).screenshot({ path: `${process.env.SHOTS}/familias-semana-viene.png` });
revisa('[semana] sin Reto de hoy sale sólo Cómo nos fue y Lo que viene', /Formación/.test(vieneTxt) && /¡Lo logramos!/.test(vieneTxt) && /La semana pasada · Balón/.test(vieneTxt) && /Lo que viene/.test(vieneTxt) && /Jugar juntos/.test(vieneTxt) && !/Esta semana/.test(vieneTxt) && !/RETO/.test(vieneTxt), vieneTxt.slice(0, 300));

/* Pagar con tarjeta (h112, 01/12/2026): "todo lo que se pueda pagar por ahí". */
await pagina.goto('http://127.0.0.1:4601/v2/familias/?tab=cuenta', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.fam-imagen', { timeout: 6000 }).catch(() => {});
revisa('[tarjeta] un club sin Mercado Pago no enseña el botón', !(await pagina.$('[data-pagar-linea]')));
await pagina.goto('http://127.0.0.1:4601/v2/familias/?tab=cuenta&enlinea=1', { waitUntil: 'networkidle' });
await pagina.waitForSelector('[data-pagar-linea]', { timeout: 6000 }).catch(() => {});
const botones = await pagina.$$eval('[data-pagar-linea]', els => els.map(e => [e.textContent.replace(/\s+/g, ' ').trim(), e.dataset.pagarLinea]));
revisa('[tarjeta] botón grande de PAGAR en el saldo: todo, sin recargo', botones[0]?.[0] === 'Pagar $1,800.00' && botones[0]?.[1] === '' && !!(await pagina.$('#famSaldo .fam-btn-pagar')), JSON.stringify(botones));
revisa('[tarjeta] o elige concepto por concepto (todos marcados)', await pagina.$$eval('[data-cargo]', els => els.length === 3 && els.every(e => e.checked)) && botones[1]?.[0] === 'Pagar todo · $1,800.00', JSON.stringify(botones));
revisa('[tarjeta] y cada pedido con lo que le falta', botones[2]?.[0] === 'Pagar pedido PED-2026-00009 · $450.00' && botones[2]?.[1] === 'PED-2026-00009', JSON.stringify(botones));
const grande = await pagina.$eval('.fam-btn-pagar', e => e.getBoundingClientRect().height);
revisa('[tarjeta] el botón de PAGAR es grandote (≥56px)', grande >= 56, String(grande));
const pagoTxt = (await pagina.textContent('#famComoPagar')).replace(/\s+/g, ' ');
revisa('[un lugar] la transferencia sigue como opción, plegada', /Por transferencia/.test(pagoTxt) && /Mandar mi comprobante|Pregúntanos/.test(pagoTxt) && !(await pagina.isVisible('#famComoPagar .fam-pago-trans [data-copiar-clabe]').catch(() => false)), pagoTxt.slice(0, 300));
const visiblesPagar = [];
for (const b of await pagina.$$('[data-pagar-linea=""]')) if (await b.isVisible()) visiblesPagar.push((await b.textContent()).trim());
revisa('[un lugar] a la vista sólo UN botón de pagar el saldo', visiblesPagar.length === 1, JSON.stringify(visiblesPagar));
const alto = await pagina.$eval('[data-pagar-linea]', e => e.getBoundingClientRect().height);
revisa('[tarjeta] el botón se toca con el dedo (44px)', alto >= 44, String(alto));
if (process.env.SHOTS) { await pagina.evaluate(() => scrollTo(0, 0)); await pagina.screenshot({ path: `${process.env.SHOTS}/cuenta-pagos.png`, fullPage: true }); await (await pagina.$('#famComoPagar')).screenshot({ path: `${process.env.SHOTS}/pagar-con-tarjeta.png` }); await (await pagina.$('#famSaldo')).screenshot({ path: `${process.env.SHOTS}/boton-pagar.png` }); }
await pagina.click('[data-pagar-linea=""]');
await pagina.waitForSelector('.tosdlg-field', { timeout: 6000 }).catch(() => {});
const pideCorreo = (await pagina.textContent('body')).replace(/\s+/g, ' ');
revisa('[tarjeta] sin correo real, se lo pide a la familia antes de ir a Mercado Pago', /¿A qué correo te mandamos el comprobante\?/.test(pideCorreo), pideCorreo.slice(0, 200));
await pagina.fill('.tosdlg-field', 'mama.tanner@gmail.com');
await Promise.all([pagina.waitForURL(/estado=ok|\/familias\/$/, { timeout: 8000 }).catch(() => {}), pagina.click('.tosdlg-ok')]);
await pagina.waitForSelector('.tos-dialog, [role="dialog"], dialog', { timeout: 6000 }).catch(() => {});
const invoca = await pagina.evaluate(() => JSON.parse(sessionStorage.getItem('__invoca') || '[]')).then(l => l.filter(x => x.body?.action !== 'estado'));
revisa('[tarjeta] pide el pago del Tanner correcto a la función, con su sesión', invoca.length === 2 && invoca[0].name === 'pago-en-linea' && invoca[0].body.action === 'portal' && invoca[0].body.playerId === 'p1' && invoca[0].body.folio === null, JSON.stringify(invoca));
revisa('[tarjeta] y reintenta con el correo que escribió', invoca[1]?.body.email === 'mama.tanner@gmail.com', JSON.stringify(invoca[1]));
revisa('[tarjeta] el correo se recuerda para la próxima', await pagina.evaluate(() => localStorage.getItem('tanneros.correoPago')) === 'mama.tanner@gmail.com');
const vuelta = (await pagina.textContent('body')).replace(/\s+/g, ' ');
revisa('[tarjeta] al volver de Mercado Pago dice que se registra solo', /¡Pago recibido!/.test(vuelta) && /No necesitas mandar comprobante/.test(vuelta), vuelta.slice(0, 200));
revisa('[tarjeta] y limpia la liga para que no se repita al recargar', !/estado=ok/.test(pagina.url()), pagina.url());
// h115: un papá escribe ?estado=ok a mano; el servidor dice que no hay pago.
await pagina.evaluate(() => sessionStorage.setItem('qa.estado', 'pendiente'));
await pagina.goto('http://127.0.0.1:4601/v2/familias/?pago=cuenta&i=11111111-1111-4111-8111-111111111111&estado=ok', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.tosdlg-ok', { timeout: 12000 }).catch(() => {});
const falsa = await pagina.evaluate(() => (document.querySelector('.tosdlg-ok')?.closest('dialog,[role=dialog],.tosdlg,.tos-dialog')?.textContent || '').replace(/\s+/g, ' '));
revisa('[blindaje] ?estado=ok falso NO dice "¡Pago recibido!"', !/¡Pago recibido!/.test(falsa) && /Pago en proceso/.test(falsa), falsa.slice(0, 200));
await pagina.evaluate(() => sessionStorage.removeItem('qa.estado'));
await pagina.click('.tosdlg-ok').catch(() => {});
// h113: pagar sólo una parte. Se desmarca un concepto y viajan los otros dos.
await pagina.goto('http://127.0.0.1:4601/v2/familias/?tab=cuenta&enlinea=1', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.fam-pago-parte summary', { timeout: 6000 }).catch(() => {});
await pagina.click('.fam-pago-parte summary');
await pagina.evaluate(() => sessionStorage.removeItem('__invoca'));
await pagina.click('[data-cargo="c0000000-0000-4000-8000-000000000003"]');
const txtParte = (await pagina.textContent('[data-elegidos]')).trim();
revisa('[tarjeta] al desmarcar uno, el botón dice cuántos y cuánto', txtParte === 'Pagar 2 conceptos · $1,200.00', txtParte);
await Promise.all([pagina.waitForURL(/estado=ok|\/familias\/$/, { timeout: 8000 }).catch(() => {}), pagina.click('[data-elegidos]')]);
const invocaParte = await pagina.evaluate(() => JSON.parse(sessionStorage.getItem('__invoca') || '[]'));
revisa('[tarjeta] y manda sólo esos conceptos, con el correo recordado', invocaParte.length === 1 && JSON.stringify(invocaParte[0].body.chargeIds) === JSON.stringify(['c0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002']) && invocaParte[0].body.email === 'mama.tanner@gmail.com', JSON.stringify(invocaParte));

/* Un lugar para pagar (10/12/2026): en Inicio el pago es un renglón con UN
   botón "Pagar" que lleva a Cuenta › Pagos; ahí están todas las formas. */
await pagina.goto('http://127.0.0.1:4601/v2/familias/?enlinea=1', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.fam-pend[data-tipo="pago"]', { timeout: 6000 }).catch(() => {});
const pagoInicio = await pagina.$$eval('.fam-pend[data-tipo="pago"] button, .fam-pend[data-tipo="pago"] a', els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
revisa('[un lugar] Inicio: un solo botón "Pagar $1,800.00", sin CLABE ni comprobante', JSON.stringify(pagoInicio) === '["Pagar $1,800.00"]', JSON.stringify(pagoInicio));
await pagina.click('.fam-pend[data-tipo="pago"] [data-ir-pagar]');
await pagina.waitForSelector('#famSaldo .fam-btn-pagar', { timeout: 6000 }).catch(() => {});
revisa('[un lugar] el botón de Inicio lleva a Cuenta › Pagos, al botón grande', await pagina.getAttribute('.fam-nav-item[data-tab="cuenta"]', 'aria-current') === 'page' && await pagina.getAttribute('[data-cuenta="pagos"]', 'aria-selected') === 'true' && await pagina.isVisible('#famSaldo .fam-btn-pagar'));

/* Liga directa (08/12/2026): el aviso al celular abre ?ir=fotos y cae en esa tarjeta. */
await pagina.goto('http://127.0.0.1:4601/v2/familias/?ir=fotos&tanner=p1', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.fam-temporada.fam-resalta, .fam-pend[data-tipo="fotos"].fam-resalta', { timeout: 6000 }).catch(() => {});
revisa('[liga directa] ?ir=fotos abre Inicio y resalta "Completar ahora"', await pagina.getAttribute('.fam-nav-item[data-tab="inicio"]', 'aria-current') === 'page' && !!(await pagina.$('.fam-temporada.fam-resalta, .fam-pend[data-tipo="fotos"].fam-resalta')));
revisa('[liga directa] y limpia la liga para que no se repita', !/ir=/.test(pagina.url()), pagina.url());

await navegador.close();
server.close();

let mal = 0;
for (const r of revisiones) { if (!r.ok) { mal++; console.error(` - ${r.nombre}${r.detalle ? ' :: ' + r.detalle : ''}`); } }
if (errores.length) { console.error('ERRORES DEL NAVEGADOR:'); errores.forEach(e => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Humo Familias FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Humo Familias OK · ${revisiones.length} revisiones en Chromium a 390px, 0 errores de consola`);
