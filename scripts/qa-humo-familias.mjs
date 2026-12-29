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
const pagina = await navegador.newPage({ viewport: { width: 390, height: 844 }, colorScheme: process.env.QA_ESQUEMA || 'light' });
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
      // h157: con ?val=temporada, la final del Clausura se compara contra su inicial (no contra la de en medio).
      evaluations: new URLSearchParams(location.search).get('val')==='temporada' ? [
        {date:'2027-06-25',by:'Sergio',scores:{tecnica:4,inteligencia:4,intensidad:3,mentalidad:4,valores:5}},
        {date:'2027-04-10',by:'Sergio',scores:{tecnica:4,inteligencia:4,intensidad:4,mentalidad:4,valores:5}},
        {date:'2027-01-28',by:'Sergio',scores:{tecnica:2,inteligencia:3,intensidad:3,mentalidad:3,valores:4}}] : [] };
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
      image_consent:{ status:'sin_preguntar', authorized:false, decided_at:null, notice_version:null },
      image_permissions:{ usos:['club','redes','publicidad','patrocinadores'].map(uso => ({ uso, decision:null, decided_at:null })),
        pendientes:['club','redes','publicidad','patrocinadores'] } };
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
        price:1500, sizes:TALLAS, photo_thumb_path:null, photo_bucket:null, description:null },
      { id:'prod-black', name:'Jersey "Black Edition"', category:'jersey',
        price:699, sizes:TALLAS, photo_thumb_path:null, photo_bucket:null, description:null }
    ];
    // El uniforme del Tanner (h120): un Kit Dúo como el de producción.
    const KIT_DUO = { id:'kit-duo', name:'Kit Dúo', price_adult:1500, price_kid:1299, pieces:[
      { pool:['prod-jersey','prod-black'], poolName:'Jersey a elegir', qty:2 },
      { product_id:'prod-short', name:'Short', qty:1, sizes:TALLAS }] };
    // h126: la familia ve la marca de SU club (aquí, uno que no es Tannery).
    const RESP = { v2_portal_home: HOME, v2_portal_marca: { primary:'#23395B', secondary:'#3B8E7A', accent:'#E0B23A', background:'#FFFFFF' }, v2_portal_progress: PROGRESS,
      v2_portal_statement: STATEMENT,
      v2_portal_calendar: [], v2_portal_catalog: { products: CATALOGO, bundles: [KIT_DUO] },
      // Tiene 1 jersey en camino: le falta 1 para sus 2.
      v2_portal_uniforme: { meta:2, entregados:0, enCamino:1, porPagar:0 }, v2_portal_parking: { passes:[] },
      // Mi pedido (22/10/2026): ya llegó a la tienda.
      v2_portal_orders: [{ id:'o1', folio:'PED-2026-00008', total:1299, paid:1299, stage:'para_entregar', items:[
        { description:'Jersey Lechuguilla', quantity:1, talla:'10', nombre:'JULIÁN', numero:'17', manga:'corta' }] }],
      // Mis pedidos (24/12/2026, h142): el de arriba en camino, uno recién
      // entregado (sale en Inicio como "Entregado") y uno viejo (sólo historial).
      v2_portal_my_orders: [
        // h143: uno que pidió en la tienda con su celular, sin Tanner, por pagar.
        { id:'o4', folio:'PED-2026-00012', createdAt:new Date(Date.now() - 864e5).toISOString(), total:550, paid:0, stage:'por_cobrar', items:[
          { description:'The Tanner Cap', quantity:1, talla:'Universal' }] },
        { id:'o1', folio:'PED-2026-00008', createdAt:new Date(Date.now() - 20 * 864e5).toISOString(), total:1299, paid:1299, stage:'para_entregar', playerName:'Mateo', items:[
          { description:'Jersey Lechuguilla', quantity:1, talla:'10', nombre:'JULIÁN', numero:'17', manga:'corta' }] },
        { id:'o2', folio:'PED-2026-00005', createdAt:new Date(Date.now() - 40 * 864e5).toISOString(), deliveredAt:new Date(Date.now() - 2 * 864e5).toISOString(), total:550, paid:550, stage:'entregado', items:[
          { description:'The Tanner Cap', quantity:1, talla:'Universal' }] },
        { id:'o3', folio:'PED-2026-00001', createdAt:new Date(Date.now() - 120 * 864e5).toISOString(), deliveredAt:new Date(Date.now() - 90 * 864e5).toISOString(), total:2350, paid:2350, stage:'entregado', playerName:'Mateo', items:[
          { description:'Kit Tanner - Completo', quantity:1 }] }],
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
        lastWeek:{ weekStart:'2026-09-14', code:'1v1', name:'Ganar el 1 contra 1', result:'todavia_no', repeats:true },
        // h153: la temporada, en una línea.
        season:{ name:'Clausura 2027', fase:'vuelta1', semana:3, semanas:24, startsOn:'2027-01-04', endsOn:'2027-07-04', cierreDesde:'2027-06-21', cierre:'Copa', copa:null,
          list:[{ name:'Clausura 2027', startsOn:'2027-01-04', endsOn:'2027-07-04' }] } };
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
      if(name==='v2_portal_decide_image_permissions'){
        window.__decisiones.push(params);
        const usos = PAPERWORK.image_permissions.usos.map(u => u.uso in params.decisiones
          ? { uso:u.uso, decision: params.decisiones[u.uso] ? 'si' : 'no', decided_at:'2026-12-14T12:00:00Z' } : u);
        PAPERWORK = { ...PAPERWORK, image_permissions:{ usos, pendientes: usos.filter(u => !u.decision).map(u => u.uso) } };
        return { ok:true };
      }
      // h133: «Cambié de auto o de placa» con la regla de 2 horas.
      if(name==='v2_portal_parking') return { price:500, season:2026, passes:[{ id:'pp1', folio:'TC001', status:'issued', season:2026,
        plate:'GTO-123-A', vehicle:'CR-V gris', player:'Matías Campos', expires_on:'2099-12-31', balance:0, is_courtesy:false,
        verify_token:'GafeteDePruebaQA_0123', ...(window.__cambio||{}) }] };
      if(name==='v2_portal_cambiar_placa'){ (window.__cambios=window.__cambios||[]).push(params);
        const at = new Date(Date.now() + 2*3600*1000).toISOString();
        window.__cambio = { pending_plate:String(params.plate).toUpperCase(), pending_vehicle:params.vehicle, pending_at:at };
        return { aplicado:false, pending_plate:window.__cambio.pending_plate, pending_at:at }; }
      if(name==='v2_portal_cancelar_cambio_placa'){ window.__cambio = null; (window.__cancelados=window.__cancelados||[]).push(params); return null; }
      // Auditoría de becas (23/12/2026): ?becas=abierta es una convocatoria abierta.
      if(name==='v2_portal_scholarship_campaign') return new URLSearchParams(location.search).get('becas')==='abierta'
        ? { campaign:{ code:'clausura-2027', season:'clausura', year:2027, kind:'extraordinaria', status:'abierta',
            applicationOpenAt:'2027-01-04', applicationCloseAt:'2027-01-13', resolutionDueAt:'2027-01-20', extraordinaryRequestsEnabled:true } }
        : { campaign:null };
      if(name==='v2_portal_scholarship_my_applications') return [];
      if(name==='v2_portal_scholarship_apply'){ (window.__becas=window.__becas||[]).push(params); return { id:'s1', status:'pendiente_pago' }; }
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
revisa('[temporada] la familia ve en qué temporada y semana va, y cuándo es la Copa (h153)', /Clausura 2027 · Semana 3 de 24/.test(semanaTxt) && /Copa · desde el 21 jun/.test(semanaTxt), semanaTxt.slice(0, 260));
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
revisa('[permisos] se pregunta por uso, no se asume: 4 filas y ninguna marcada',
  /Fotos y video de \S+/.test(tarjeta) && (await pagina.$$('.fam-imagen .fam-perm-fila')).length === 4
  && (await pagina.$$('.fam-imagen .fam-perm-op[aria-pressed="true"]')).length === 0, tarjeta.slice(0, 200));
revisa('[permisos] dice que decir que no no cambia su lugar en el club', /no cambia en nada/.test(tarjeta));
revisa('[permisos] los 4 usos acordados, con transmisiones dentro de redes',
  /Dentro del club/.test(tarjeta) && /Redes, partidos en vivo y página/.test(tarjeta) && /Publicidad del club/.test(tarjeta) && /Patrocinadores del club/.test(tarjeta));
revisa('[permisos] sin "Aceptar todo" y Sí/No del mismo tamaño',
  !/aceptar todo/i.test(tarjeta) && await pagina.$$eval('.fam-imagen .fam-perm-fila:first-child .fam-perm-op', b => b[0].offsetWidth === b[1].offsetWidth));
revisa('[permisos] no se puede guardar a medias', await pagina.isDisabled('.fam-imagen [data-perm-guardar]'));
revisa('[permisos] el texto completo queda plegado', !(await pagina.isVisible('.fam-imagen .fam-perm-legal .fam-doc-body')));
revisa('la pregunta NO se repite abajo como documento',
  !/Uso de fotos y video/.test(await pagina.textContent('#famBody')));
revisa('[permisos] cabe a 390px', await pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
if (process.env.SHOTS) { await pagina.$eval('.fam-imagen', e => e.scrollIntoView({ block:'start' })); await pagina.screenshot({ path:`${process.env.SHOTS}/familias-permisos-imagen.png` }); }

for (const [uso, val] of [['club','si'],['redes','si'],['publicidad','no'],['patrocinadores','no']])
  await pagina.click(`.fam-imagen .fam-perm-op[data-uso="${uso}"][data-val="${val}"]`);
await pagina.click('.fam-imagen [data-perm-guardar]');
await pagina.waitForFunction(() => /Mis permisos/.test(document.querySelector('.fam-imagen .fam-card-head')?.textContent || ''), { timeout: 6000 });
const dijo = await pagina.evaluate(() => window.__decisiones);
revisa('[permisos] cada uso se manda al servidor por separado',
  dijo.length === 1 && dijo[0].player_id === 'p1' && JSON.stringify(dijo[0].decisiones) === JSON.stringify({ club:true, redes:true, publicidad:false, patrocinadores:false }),
  JSON.stringify(dijo));
revisa('[permisos] ya contestado: queda como "Mis permisos" con lo elegido marcado',
  (await pagina.$$('.fam-imagen .fam-perm-op[aria-pressed="true"]')).length === 4 && await pagina.isDisabled('.fam-imagen [data-perm-guardar]'));
await pagina.click('.fam-imagen .fam-perm-op[data-uso="redes"][data-val="no"]');
await pagina.click('.fam-imagen [data-perm-guardar]');
await pagina.waitForFunction(() => window.__decisiones.length === 2, { timeout: 6000 });
revisa('[permisos] cambiar de opinión manda sólo lo que cambió',
  JSON.stringify(await pagina.evaluate(() => window.__decisiones[1].decisiones)) === JSON.stringify({ redes:false }));

// La tienda oficial no vive en este servidor de prueba: sólo se revisa que se llegue a ella.
await pagina.route(/\/tienda(\?.*)?$/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Tienda oficial</title>' }));
/* ===== EL UNIFORME DEL TANNER (h120, 10/12/2026) =====

   "Apartar rápido" se fue: todo pedido termina en la tienda oficial. En su
   lugar, una tarjeta ya llena con lo que sabemos del Tanner (Niño/Adulto,
   los 2 jerseys, las tallas de su último pedido, nombre y número) y un
   semáforo de 2 jerseys. Lo que no sabemos se pregunta UNA vez. */
await pagina.evaluate(() => localStorage.setItem('tiendaCarrito:1850TC1850', JSON.stringify({ v:1, at:Date.now(), lineas:{ 'ya|estaba':{ kind:'product', productId:'prod-calcetas', cantidad:1, precioUnitario:200, total:200 } } })));
// Reacomodo 15/12/2026: la Tienda dejó la barra; queda a un toque en Inicio.
await pagina.click('.fam-nav-item[data-tab="inicio"]');
await pagina.waitForSelector('[data-ir-tienda]', { timeout: 6000 });
await pagina.click('[data-ir-tienda]');
await pagina.waitForSelector('.fam-uni', { timeout: 6000 });
const uniTxt = (await pagina.textContent('.fam-uni')).replace(/\s+/g, ' ');
// Mis pedidos (h142) va arriba de todo; luego, el uniforme.
revisa('[uniforme] la tarjeta del uniforme va primero (después de Mis pedidos)', await pagina.$eval('#famBody', b => { const x = b.firstElementChild; return x?.classList.contains('fam-uni') || (x?.id === 'famMisPedidos' && x.nextElementSibling?.classList.contains('fam-uni')); }));
revisa('[uniforme] sin uniforme: "Arma el uniforme de Gianluca"', /Arma el uniforme de Gianluca/.test(uniTxt), uniTxt.slice(0, 200));
revisa('[uniforme] sí/no, sin semáforo ni conteo de playeras', !(await pagina.$('.fam-uni-meta')) && !(await pagina.$('.fam-uni[data-color]')));
revisa('[uniforme] ya no hay "Apartar rápido" ni carrito dentro del portal',
  !/Apartar rápido/.test(await pagina.textContent('#famBody')) && !(await pagina.$('#famCheckout')) && !(await pagina.$('.fam-prod')));
revisa('[uniforme] T10 sin fecha: Niño ya marcado', await pagina.$eval('[data-uni-tier="Niño"]', b => b.classList.contains('activa')));
const jerseys = await pagina.$$eval('[data-uni-jersey] .activa', n => n.map(x => x.dataset.pid));
revisa('[uniforme] los 2 jerseys a elegir ya vienen elegidos, distintos', jerseys.length === 2 && jerseys[0] !== jerseys[1], JSON.stringify(jerseys));
const lista = (await pagina.textContent('.fam-uni-lista')).replace(/\s+/g, ' ');
revisa('[uniforme] la talla del jersey sale de su último pedido (12), sin preguntar', /Talla de jersey/.test(lista) && /12/.test(lista), lista);
revisa('[uniforme] y como fue hace meses, pregunta si le sigue quedando', /¿Le sigue quedando\?/.test(lista), lista);
revisa('[uniforme] la del short no se sabe: se pregunta', !!(await pagina.$('[data-uni-talla="Short"]')));
revisa('[uniforme] la espalda trae su nombre', await pagina.inputValue('[data-uni-nombre]') === 'Gianluca');
// Sin la talla del short no se va a la tienda: dice qué falta, en la tarjeta.
await pagina.click('[data-uni-ir]');
await pagina.waitForSelector('.fam-uni-motivo', { timeout: 3000 }).catch(() => {});
revisa('[uniforme] sin talla de short no pasa, y lo dice en la tarjeta', /talla de Short/i.test(await pagina.textContent('.fam-uni-motivo').catch(() => '')) && /familias/.test(pagina.url()));
await pagina.click('[data-uni-talla="Short"] [data-t="12"]');
await pagina.waitForTimeout(150);
revisa('[uniforme] al elegirla se pliega y queda recordada en el teléfono',
  !(await pagina.$('[data-uni-talla="Short"]')) && JSON.parse(await pagina.evaluate(() => localStorage.getItem('famTallas:p1')) || '{}').Short === '12');
await pagina.click('[data-uni-cambia="Jersey"]');
await pagina.click('[data-uni-talla="Jersey"] [data-t="14"]');
await pagina.fill('[data-uni-numero]', '17');
const boton = (await pagina.textContent('[data-uni-ir]')).replace(/\s+/g, ' ');
revisa('[uniforme] un botón: Continuar en la tienda con el precio de Niño', /Continuar en la tienda · \$1,299/.test(boton), boton);
if (process.env.SHOTS) await (await pagina.$('.fam-uni')).screenshot({ path: `${process.env.SHOTS}/uniforme-del-tanner.png` });
await Promise.all([pagina.waitForURL(/\/tienda#\/pedido$/, { timeout: 6000 }).catch(() => {}), pagina.click('[data-uni-ir]')]);
revisa('[uniforme] termina en la tienda oficial, en Confirmar pedido', /\/tienda#\/pedido$/.test(pagina.url()), pagina.url());
const enTienda = JSON.parse(await pagina.evaluate(() => localStorage.getItem('tiendaCarrito:1850TC1850')) || '{}');
const kitEnTienda = Object.values(enTienda.lineas || {}).find(l => l.kind === 'bundle');
revisa('[uniforme] el kit llega al carrito de la tienda, ya lleno',
  kitEnTienda?.bundleId === 'kit-duo' && kitEnTienda.tier === 'Niño' && !!kitEnTienda.personalizationName && kitEnTienda.numero === '17'
  && kitEnTienda.piezas.map(x => x.talla).join(',') === '14,14,12', JSON.stringify(kitEnTienda));
revisa('[uniforme] y no se pierde lo que la familia ya tenía en la tienda', !!enTienda.lineas?.['ya|estaba'], Object.keys(enTienda.lineas || {}).join(' | '));
await pagina.goto('http://127.0.0.1:4601/v2/familias/?tab=tienda', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.fam-uni', { timeout: 8000 });
revisa('[uniforme] al volver, recuerda la talla del short que eligió', !(await pagina.$('[data-uni-talla="Short"]')));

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
  !!(await pagina.waitForSelector('.fam-vitrina', { timeout: 6000 }).catch(() => null)));
// Una sola tienda (09/12/2026): arriba la vitrina y UNA puerta a la tienda
// oficial; ya no está la tarjeta "Tienda del club" repetida.
await pagina.waitForSelector('.fam-vitrina', { timeout: 6000 });
revisa('la Tienda abre con la vitrina y una sola puerta a la tienda oficial',
  await pagina.getAttribute('.fam-vitrina [data-tienda-oficial]', 'href') === '/tienda'
  && await pagina.locator('[data-tienda-oficial]').count() === 1
  && !/Tienda del club/.test(await pagina.textContent('#famBody')));
// Comprar otra vez: la tarjeta con lo de la vez pasada, el aviso de talla y
// lo que ya no se vende; un toque lo deja en el carrito de la TIENDA OFICIAL.
await pagina.waitForSelector('[data-otravez]', { timeout: 6000 });
const otraVez = await pagina.textContent('.fam-otravez');
revisa('"Comprar otra vez" enseña lo de la vez pasada con su precio de hoy', /Jersey/.test(otraVez) && /12/.test(otraVez) && /699/.test(otraVez), otraVez);
revisa('avisa que la talla merece revisarse a los 8 meses', /hace \d+ meses/.test(otraVez), otraVez);
revisa('y dice lo que ya no está en la tienda', /ya no está en la tienda/.test(otraVez), otraVez);
await pagina.evaluate(() => localStorage.setItem('tiendaCarrito:1850TC1850', ''));
await Promise.all([pagina.waitForURL(/\/tienda#\/pedido$/, { timeout: 6000 }).catch(() => {}), pagina.click('[data-otravez]')]);
const otraEnTienda = Object.values(JSON.parse(await pagina.evaluate(() => localStorage.getItem('tiendaCarrito:1850TC1850')) || '{}').lineas || {});
revisa('un toque y queda en el carrito de la tienda, con nombre y manga', /\/tienda#\/pedido$/.test(pagina.url()) && otraEnTienda.some(l => l.personalizationName === 'MATI' && l.manga === 'larga'), JSON.stringify(otraEnTienda).slice(0, 300));
await pagina.goto('http://127.0.0.1:4601/v2/familias/?tab=inventada', { waitUntil: 'networkidle' });
await pagina.waitForSelector('#appView:not(.hidden)', { timeout: 8000 });
// Desde la fase 2 (18/10/2026) el portal abre en Inicio.
revisa('un ?tab= desconocido abre en Inicio',
  await pagina.getAttribute('.fam-nav-item[data-tab="inicio"]', 'aria-current') === 'page');
await pagina.waitForSelector('.fam-track', { timeout: 5000 }).catch(() => {});
const miPedido = (await pagina.$$eval('.fam-track', ts => ts.find(t => /00008/.test(t.textContent))?.textContent || '').catch(() => '')).replace(/\s+/g, ' ');
revisa('Inicio dice en qué paso va el pedido', /¡Ya llegó! Pasa por él/.test(miPedido) && /PED-2026-00008/.test(miPedido) && /JULIÁN · #17/.test(miPedido), miPedido);
revisa('y marca el paso actual', await pagina.$$eval('.fam-track', ts => ts.find(t => /00008/.test(t.textContent))?.querySelector('.fam-track-pasos [aria-current="step"] em')?.textContent).catch(() => '') === 'Listo');
if (process.env.SHOTS) await (await pagina.$('.fam-pedidos')).screenshot({ path: `${process.env.SHOTS}/mi-pedido.png` });
// Mis pedidos (24/12/2026, h142): en Inicio lo que va en curso y lo recién
// entregado; el pedido viejo sólo en el historial de la Tienda.
const enInicio = (await pagina.$$eval('.fam-pedidos .fam-track', a => a.map(x => x.textContent.replace(/\s+/g, ' '))));
revisa('[mis pedidos] Inicio: el por pagar, el que llegó y el recién entregado', enInicio.length === 3 && /PED-2026-00012/.test(enInicio[0]) && /PED-2026-00008/.test(enInicio[1]) && /Entregado/.test(enInicio[2]) && /PED-2026-00005/.test(enInicio[2]), JSON.stringify(enInicio));
// h143: se paga ahí mismo, aunque el pedido no tenga Tanner.
const pago = await pagina.$eval('.fam-pedidos .fam-track', t => ({ boton: t.querySelector('[data-pagar-linea]')?.textContent.trim(), folio: t.querySelector('[data-pagar-linea]')?.dataset.pagarLinea, player: t.querySelector('[data-pagar-linea]')?.dataset.player, otras: t.querySelector('.fam-track-otras')?.textContent.replace(/\s+/g, ' ') }));
revisa('[pagar] club sin cobro en línea: sin botón de Mercado Pago, "Cómo pagar" abierto con efectivo en Taquilla', !pago.boton && /Cómo pagar/.test(pago.otras || '') && /Taquilla/.test(pago.otras || '') && /PED-2026-00012/.test(pago.otras || ''), JSON.stringify(pago));
// El rastreo con Tano: en la tienda del club, el camión estacionado con Tano al volante; entregado, Tano se baja a abrazar.
revisa('[tano] el que llegó: camión estacionado con Tano al volante', await pagina.$$eval('.fam-pedidos .fam-track', ts => ts[1]).then(() => true) && await pagina.$$eval('.fam-pedidos .fam-track', ([, t]) => t.dataset.estado === 'llego' && !!t.querySelector('.fam-camion image[href*="tano-cabeza"]') && t.querySelector('.fam-track-pasos li.actual em')?.textContent === 'Listo'));
revisa('[tano] el entregado: Tano se baja y los 5 pasos hechos', await pagina.$$eval('.fam-pedidos .fam-track', ts => { const t = ts[2]; return t?.dataset.estado === 'entregado' && !t.querySelector('.fam-camion') && !!t.querySelector('.fam-track-fiesta img[src*="tano-abrazo"]') && t.querySelectorAll('.fam-track-pasos li.hecho').length === 5; }));
revisa('[mis pedidos] Inicio no trae el pedido viejo y ofrece el historial', !enInicio.some(t => /00001/.test(t)) && !!(await pagina.$('[data-ver-historial]')));
await pagina.click('[data-ver-historial]');
await pagina.waitForSelector('.fam-hist', { timeout: 5000 }).catch(() => {});
const hist = (await pagina.textContent('.fam-hist').catch(() => '')).replace(/\s+/g, ' ');
revisa('[mis pedidos] Tienda: historial con los dos entregados, lo más nuevo primero', /2 pedidos entregados/.test(hist) && hist.indexOf('00005') > -1 && hist.indexOf('00005') < hist.indexOf('00001') && /\$2,350/.test(hist), hist.slice(0, 220));
await pagina.click('.fam-hist > summary');
if (process.env.SHOTS) await (await pagina.$('#famMisPedidos')).screenshot({ path: `${process.env.SHOTS}/mis-pedidos-historial.png` });
await pagina.click('.fam-nav-item[data-tab="inicio"]');
await pagina.waitForSelector('.fam-track', { timeout: 5000 }).catch(() => {});
await pagina.goto('http://127.0.0.1:4601/v2/familias/?tab=gafete', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.fam-nav-item[data-sub="credencial"][aria-current="page"]', { timeout: 8000 }).catch(() => {});
revisa('la liga vieja ?tab=gafete abre Parking, marcado en la barra',
  await pagina.getAttribute('.fam-nav-item[data-sub="credencial"]', 'aria-current') === 'page');

// h133 (16/12/2026): el papá avisa «cambié de auto o de placa» en 2 toques; la
// placa nueva se activa 2 horas después y mientras sigue valiendo la anterior.
await pagina.waitForSelector('.fam-pase-editar summary', { timeout: 6000 }).catch(() => {});
revisa('[placa] el gafete ofrece "Cambié de auto o de placa"', /Cambié de auto o de placa/.test(await pagina.textContent('.fam-pase-editar summary').catch(() => '')));
await pagina.click('.fam-pase-editar summary');
const regla = (await pagina.textContent('.fam-pase-regla').catch(() => '')).replace(/\s+/g, ' ');
revisa('[placa] avisa la regla: se activa 2 horas después, una vez por semana', /se activa 2 horas después/.test(regla) && /sigue valiendo la anterior/.test(regla) && /una vez por semana/.test(regla), regla);
await pagina.evaluate(() => { window.__avisos = []; window.tosAlert = async (o) => { window.__avisos.push(o); }; });
await pagina.fill('.fam-pase-editar-form input[name="plate"]', 'nue-777-z');
await pagina.fill('.fam-pase-editar-form input[name="vehicle"]', 'Jetta blanco');
await pagina.click('.fam-pase-editar-form button[type="submit"]');
await pagina.waitForSelector('.fam-pase-cambio', { timeout: 5000 }).catch(() => {});
const pedido = await pagina.evaluate(() => window.__cambios || []);
revisa('[placa] manda el gafete, la placa y el auto', pedido.length === 1 && pedido[0].pass_id === 'pp1' && /nue-777-z/i.test(pedido[0].plate) && pedido[0].vehicle === 'Jetta blanco', JSON.stringify(pedido));
const pend = (await pagina.textContent('.fam-pase-cambio').catch(() => '')).replace(/\s+/g, ' ');
revisa('[placa] el gafete dice "Placa nueva … se activa hoy a las …" y que sigue la anterior', /Placa nueva NUE-777-Z/.test(pend) && /Se activa (hoy|el)/.test(pend) && /sigue valiendo/.test(pend), pend);
revisa('[placa] la placa grande sigue siendo la anterior', /GTO-123-A/.test(await pagina.textContent('.fam-pase-placa')));
revisa('[placa] mientras hay cambio pendiente no ofrece otro', !(await pagina.$('.fam-pase-editar')));
await pagina.waitForFunction(() => (window.__avisos || []).length > 0, null, { timeout: 5000 }).catch(() => {});
revisa('[placa] confirma con la hora en que se activa', /se activa/.test((await pagina.evaluate(() => window.__avisos[0]?.message)) || ''));
if (process.env.SHOTS) await (await pagina.$('.fam-pase')).screenshot({ path: `${process.env.SHOTS}/gafete-cambio.png` });
await pagina.click('[data-cambio-cancelar]');
await pagina.waitForSelector('.fam-pase-editar', { timeout: 5000 }).catch(() => {});
revisa('[placa] "Cancelar cambio" lo quita y vuelve a ofrecer el cambio', !(await pagina.$('.fam-pase-cambio')) && !!(await pagina.$('.fam-pase-editar')));

// h90 · D (12/11/2026): sin Reto publicado, la familia ve el objetivo del Formador.
await pagina.goto('http://127.0.0.1:4601/v2/familias/?tab=progreso&val=temporada', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.fam-val-resumen', { timeout: 6000 }).catch(() => {});
const valTxt = ((await pagina.textContent('.fam-valoracion').catch(() => '')) || '').replace(/\s+/g, ' ');
revisa('[evolución] la evaluación final se compara contra la inicial de su temporada', /Evaluación final · Clausura 2027/.test(valTxt) && /Contra su evaluación inicial del 28 ene 2027: 4 subieron/.test(valTxt) && /La inicial/.test(valTxt), valTxt.slice(0, 400));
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
// h143: con Mercado Pago, el pedido por pagar se paga desde el rastreo de Tano.
await pagina.waitForSelector('.fam-track [data-pagar-linea]', { timeout: 6000 }).catch(() => {});
const pagoTano = await pagina.$eval('.fam-pedidos .fam-track', t => ({ boton: t.querySelector('[data-pagar-linea]')?.textContent.trim(), folio: t.querySelector('[data-pagar-linea]')?.dataset.pagarLinea, player: t.querySelector('[data-pagar-linea]')?.dataset.player, otras: t.querySelector('.fam-track-otras')?.textContent.replace(/\s+/g, ' '), abierto: t.querySelector('.fam-track-otras')?.open })).catch(() => ({}));
revisa('[pagar] con Mercado Pago: "Pagar $550" en el rastreo, con su folio y un Tanner de la familia', /Pagar \$550/.test(pagoTano.boton || '') && pagoTano.folio === 'PED-2026-00012' && !!pagoTano.player, JSON.stringify(pagoTano));
revisa('[pagar] y "Otras formas de pago" plegado, con efectivo en Taquilla', pagoTano.abierto === false && /Otras formas de pago/.test(pagoTano.otras || '') && /Taquilla/.test(pagoTano.otras || ''), JSON.stringify(pagoTano));
await pagina.click('.fam-pend[data-tipo="pago"] [data-ir-pagar]');
await pagina.waitForSelector('#famSaldo .fam-btn-pagar', { timeout: 6000 }).catch(() => {});
revisa('[un lugar] el botón de Inicio lleva a Cuenta › Pagos, al botón grande', await pagina.getAttribute('.fam-nav-item[data-tab="cuenta"]', 'aria-current') === 'page' && await pagina.getAttribute('[data-cuenta="pagos"]', 'aria-selected') === 'true' && await pagina.isVisible('#famSaldo .fam-btn-pagar'));

/* Liga directa (08/12/2026): el aviso al celular abre ?ir=fotos y cae en esa tarjeta. */
await pagina.goto('http://127.0.0.1:4601/v2/familias/?ir=fotos&tanner=p1', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.fam-temporada.fam-resalta, .fam-pend[data-tipo="fotos"].fam-resalta', { timeout: 6000 }).catch(() => {});
revisa('[liga directa] ?ir=fotos abre Inicio y resalta "Completar ahora"', await pagina.getAttribute('.fam-nav-item[data-tab="inicio"]', 'aria-current') === 'page' && !!(await pagina.$('.fam-temporada.fam-resalta, .fam-pend[data-tipo="fotos"].fam-resalta')));
revisa('[liga directa] y limpia la liga para que no se repita', !/ir=/.test(pagina.url()), pagina.url());

/* Auditoría de becas (23/12/2026): la convocatoria abierta se ve en Inicio,
   dice "desde el 10%" y la cuota pide la casilla antes de enviar. */
await pagina.goto('http://127.0.0.1:4601/v2/familias/?becas=abierta', { waitUntil: 'networkidle' });
await pagina.waitForSelector('.fam-becas-inicio', { timeout: 6000 }).catch(() => {});
const becaIni = ((await pagina.textContent('.fam-becas-inicio').catch(() => '')) || '').replace(/\s+/g, ' ');
revisa('[becas] Inicio muestra "BECAS ABIERTAS" con la temporada y el cierre', /BECAS ABIERTAS/.test(becaIni) && /Clausura 2027/.test(becaIni) && /13 ene/i.test(becaIni), becaIni);
await pagina.click('.fam-becas-inicio');
await pagina.waitForSelector('.fam-beca-diez', { timeout: 6000 }).catch(() => {});
revisa('[becas] un toque lleva a Beca y dice que el apoyo empieza desde el 10%', /desde el 10%/.test((await pagina.textContent('.fam-beca-diez').catch(() => '')) || ''));
await pagina.evaluate(() => { document.querySelectorAll('#famBecas details.fam-doc').forEach(d => { if (d.querySelector('#benefitFee-academica')) d.open = true; }); });
await pagina.fill('#benefitReason-academica', 'Mi Tanner tiene promedio de 9.5 y queremos aplicar a la beca.');
await pagina.click('.benefit-send[data-programa="academica"]');
await pagina.waitForTimeout(300);
const sinCasilla = ((await pagina.textContent('#benefitMessage-academica').catch(() => '')) || '');
revisa('[becas] sin la casilla "no garantiza" no se envía', /no garantiza/.test(sinCasilla) && !(await pagina.evaluate(() => (window.__becas || []).length)), sinCasilla);
await pagina.check('#benefitFee-academica');
await pagina.click('.benefit-send[data-programa="academica"]');
await pagina.waitForFunction(() => (window.__becas || []).length === 1, null, { timeout: 4000 }).catch(() => {});
revisa('[becas] con la casilla se envía la solicitud', await pagina.evaluate(() => (window.__becas || []).length) === 1);
await pagina.goto('http://127.0.0.1:4601/v2/familias/', { waitUntil: 'networkidle' });
revisa('[becas] sin convocatoria, Inicio no muestra la tarjeta', !(await pagina.$('.fam-becas-inicio')));

// h126 · Una sola fuente de diseño: el portal toma los 4 colores de marca del club.
const marca = await pagina.evaluate(() => {
  const r = getComputedStyle(document.documentElement), v = n => r.getPropertyValue(n).trim().toLowerCase();
  return { primario: v('--tos-marca-primario'), tcNavy: v('--tc-navy'), oro: v('--tc-gold'), famDeep: v('--fam-deep'),
    fondo: (() => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = getComputedStyle(document.body).backgroundColor; x.fillRect(0, 0, 1, 1); const [r1, g1, b1] = x.getImageData(0, 0, 1, 1).data; return `rgb(${r1}, ${g1}, ${b1})`; })(), guardada: localStorage.getItem('tos.familias.marca') };
});
revisa('[marca] el portal usa el primario del club de la familia', marca.primario === '#23395b' && marca.tcNavy === '#23395b' && marca.famDeep === '#23395b', JSON.stringify(marca));
revisa('[marca] y su oro', marca.oro === '#e0b23a', JSON.stringify(marca));
revisa('[marca] y su fondo', marca.fondo === (process.env.QA_ESQUEMA === 'dark' ? marca.fondo : 'rgb(255, 255, 255)'), marca.fondo);
revisa('[marca] se guarda para la siguiente visita (sin parpadeo de otro club)', /23395B/i.test(marca.guardada || ''), marca.guardada);

await navegador.close();
server.close();

let mal = 0;
for (const r of revisiones) { if (!r.ok) { mal++; console.error(` - ${r.nombre}${r.detalle ? ' :: ' + r.detalle : ''}`); } }
if (errores.length) { console.error('ERRORES DEL NAVEGADOR:'); errores.forEach(e => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Humo Familias FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Humo Familias OK · ${revisiones.length} revisiones en Chromium a 390px, 0 errores de consola`);

// Completa la ficha de tu Tanner (h180): su propio humo, en el mismo job.
await import('./humo-ficha.mjs');
await import('./humo-avisos.mjs');
