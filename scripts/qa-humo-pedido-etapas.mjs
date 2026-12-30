/* El pedido por etapas (22/10/2026).
 *
 * Presidencia: "compran el pedido + nos llega a TannerOS + validamos la info y
 * el número + los viernes todos los pedidos encargados y pagados se envían al
 * proveedor + nos los entrega a la tienda + se entregan al cliente". Y:
 * "requerimos enviarle el PDF al proveedor todos los viernes... compartirlo
 * por WhatsApp Business... tampoco pudimos regresar el pedido".
 * Lo que se protege:
 *   1. El flujo es un diagrama de cinco verbos (Revisar, Cobrar, Mandar,
 *      Recibir, Entregar) con su cuenta; abre en el que pide algo.
 *   2. La tarjeta del paso dice qué va y quiénes, sin "corte" ni "lote".
 *   3. Un toque en "Mandar a Tremor" lo manda; luego WhatsApp o Descargar PDF
 *      (29/10/2026). Sin proveedor no se manda.
 *   4. Recibir dice cuándo se mandó, con "Ya llegó" y el PDF.
 *   5. En Entregar, cada pedido trae Avisar y Entregado sin abrirlo. Entregado
 *      abre la hoja de entrega (h104): piezas (también por partes), quién recoge, aceptación y
 *      recibo para WhatsApp. Dentro, Regresar un paso pide motivo.
 *
 * Hermética: nada sale de 127.0.0.1.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
            '.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  if (p === '/pedidos/index.html') p = '/v2/pedidos/index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const PAGO = { transfer:{ bank:'Banregio / Hey Banco', clabe:'167210000079567650', holder:'Proyecto Leyenda SA de CV' },
  methods:['Transferencia','Efectivo','Tarjeta'], whatsapp:'524792651338' };
const OFERTA = { products:[{ id:'p-jersey', name:'Jersey Home', price:850, sizes:['8','10'], product_type:'jersey' }],
  // Kit Training (13/10/2026): trae el mismo jersey, short y calcetas.
  bundles:[{ id:'k-train', name:'Kit Training', priceAdult:1300, priceKid:1100, available:true, components:[
    { productId:'p-jersey', name:'Jersey Home', sizes:['8','10'], qty:1, category:'jersey' },
    { productId:'p-short', name:'Short', sizes:['8','10'], qty:1, category:'shorts' },
    { productId:'p-calceta', name:'Calcetas', sizes:['Universal'], qty:1, category:'socks' }] }] };
// a5: el tablero que la lista pinta sin abrir el pedido.
const TABLERO = {
  'o-nuevo':{ playerName:'Leo Ávila', playerCategory:'T10', playerJersey:'7', numberConfirmed:null,
    source:'public_form', notes:'Las dos de manga larga', attendedBy:null, attendedName:null, attendedManual:false,
    items:[{ id:'i1', description:'Jersey Home', quantity:1, talla:'10', manga:'larga', nombre:'LEO', numero:'7', kit:null },
           { id:'i2', description:'Jersey Away', quantity:1, talla:'10', manga:null, nombre:'LEO', numero:'7', kit:null },
           { id:'i3', description:'Par de calcetas', quantity:1, talla:'Universal', manga:null, nombre:null, numero:null, kit:null }] },
  'o-viejo':{ playerName:null, source:'internal_capture', attendedBy:'u-zul', attendedName:'Zul', attendedManual:false,
    items:[{ id:'i9', description:'Hoodie', quantity:1, talla:'L', manga:null, nombre:null, numero:null, kit:null }] }
};

const PEDIDOS = [
  { id:'o-nuevo', folio:'PED-2026-00031', customer_name:'Ana Sofía Ávila', customer_phone:'+524771234567', customer_email:null,
    subtotal:1450, discount:0, total:1450, status:'paid', source:'public_form', notes:null,
    created_at:'2026-10-08T18:00:00Z', delivered_at:null, paid_amount:1450, item_count:2 },
  { id:'o-viejo', folio:'PED-2026-00020', customer_name:'Abuelo Pérez', customer_phone:'+524779876543', customer_email:null,
    subtotal:699, discount:0, total:699, status:'ready', source:'public_form', notes:null,
    created_at:'2026-10-01T18:00:00Z', delivered_at:null, paid_amount:699, item_count:1 },
  { id:'o-tercero', folio:'PED-2026-00025', customer_name:'Rosa Lima', customer_phone:'+524771112233', customer_email:null,
    subtotal:900, discount:0, total:900, status:'in_production', source:'internal_capture', notes:null,
    created_at:'2026-10-05T18:00:00Z', delivered_at:null, paid_amount:900, item_count:1 }
];
const detalle = id => {
  const o = PEDIDOS.find(x => x.id === id);
  return { order:{ ...o }, balance:o.total - o.paid_amount, payments:[], paymentPlan:null,
    readiness:{ ok:true, missing:[] }, profitability:null,
    items: id === 'o-nuevo'
      ? [{ id:'i1', description:'Jersey "Wet Blue" - Home Edition', quantity:1, unitPrice:1250, attributes:{ talla:'10', manga:'larga', nombrePers:'LEO', numero:'7' } },
         { id:'i2', description:'Par de calcetas', quantity:1, unitPrice:200, attributes:{ talla:'Universal' } }]
      : [{ id:'i3', description:'Hoodie', quantity:1, unitPrice:699, attributes:{ talla:'L' } }] };
};

const SHELL = `
  export const supabase = { auth:{ getSession:async()=>({data:{session:{user:{id:'u1'}}}}),
    getUser:async()=>({data:{user:{id:'u1',app_metadata:{}}}}), signOut:async()=>({}),
    onAuthStateChange(){ return {data:{subscription:{unsubscribe(){}}}}; } } };
  export async function rpc(name){
    if(name==='v2_my_context') return [{ user_id:'u1', display_name:'Zulema García', organization_id:'o1', organization_name:'Tannery City FC', role:'Operaciones', is_owner:false }];
    if(name==='v2_my_navigation') return [];
    return null;
  }
  export function moduleAccess(){ return true; }
  export function setShellHealth(){}
  export function navigationMap(){ return new Map(); }
  export async function bootstrapProtectedShell(){ return { ctx:{ organization_id:'o1', organization_name:'Tannery City FC', role:'Operaciones' }, navigation:[] }; }
  export const shellIcon = () => '';
  export const navItems = [];
  export function setShellSearchItems(){}
  export function renderShell(){}
`;

// El cliente de Supabase falso: contesta lo de las dos pantallas y anota
// cada llamada, que es lo que de verdad se prueba.
const CLIENTE = (pagoFalla, prod = '') => `
  const PROD=${JSON.stringify(prod)};let pagado=0;
  const PEDIDOS=${JSON.stringify(PEDIDOS)};
  const DET=${JSON.stringify(Object.fromEntries(PEDIDOS.map(o => [o.id, detalle(o.id)])))};
  window.__rpc=[]; window.__abiertas=[];
  window.open=(u)=>{window.__abiertas.push(u);return null;};
  let revisados=new Set(),asignados=new Set(),ligado=null;
  const TAB=${JSON.stringify(TABLERO)};window.__TAB=TAB;
  export function createClient(){return{
    auth:{getSession:async()=>({data:{session:{user:{id:'u1'},access_token:'x'}}}),
      onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    rpc:async(n,p={})=>{
      window.__rpc.push({n,p:JSON.parse(JSON.stringify(p))});
      const ok=d=>({data:d,error:null});
      // Producción dentro de la Tienda (29/10/2026): envíos, garantías y dinero.
      if(PROD==='liga'){
        if(n==='v2_orders_pipeline')return ok({'o-nuevo':{stage:'para_proveedor',missing:[],linked:true},'o-viejo':{stage:'para_entregar',missing:[],linked:false,tanner:{tipo:'tanner',nombre:'Leo Ávila',categoria:'T10'}},'o-tercero':{stage:'con_proveedor',missing:[],linked:true}});
        if(n==='v2_order_not_tanner')return ok(null);
      }
      // Bodega y proveedores (24/12/2026, fase 2).
      if(PROD==='bodega'||PROD==='provs'){
        const CAP={itemId:'i-cap',orderId:'o-nuevo',description:'The Tanner Cap — Natural Black',productName:'The Tanner Cap — Natural Black',productId:'cap',categoria:'Gorra',talla:'Universal',quantity:2,proveedor:'Mockap'};
        const IT=PROD==='bodega'?[CAP]:[{orderId:'o-nuevo',description:'Jersey "Black Edition"',productName:'Jersey "Black Edition"',productId:'jer',categoria:'jersey',talla:'M',manga:'corta',quantity:1,nombrePers:'LEO',numero:'7'},
          {orderId:'o-nuevo',description:'The Tanner Oversized Tee — Japanese Cabra Edition',productName:'The Tanner Oversized Tee — Japanese Cabra Edition',productId:'tee',categoria:'Oversized',talla:'M',quantity:2,proveedor:'Estudio Nueve Uno'},{...CAP,quantity:1}];
        const CB=window.__celdas||=[{talla:'Universal',manga:'',hay:PROD==='bodega'?3:1,meta:3,enCamino:0}],JB=window.__jer||=[{talla:'M',manga:'corta',hay:0,meta:0,enCamino:0}];
        if(n==='v2_store_stock')return ok(JSON.parse(JSON.stringify([{id:'cap',name:'The Tanner Cap — Natural Black',category:'Gorra',sizes:['Universal'],mangas:[''],supplier:'Mockap',celdas:CB},{id:'jer',name:'Jersey "Black Edition"',category:'jersey',sizes:['S','M','L'],mangas:['corta','larga'],supplier:null,celdas:JB}])));
        if(n==='v2_count_store_stock'){const L=p.product_id==='cap'?CB:JB;let c=L.find(x=>x.talla===p.talla&&x.manga===p.manga);if(!c)L.push(c={talla:p.talla,manga:p.manga,hay:0,meta:3,enCamino:0});c.hay=Math.max(0,c.hay+p.delta);if(p.meta!=null)c.meta=p.meta;return ok({hay:c.hay,meta:c.meta});}
        if(n==='v2_stock_orders')return ok(window.__camino||[]);
        if(n==='v2_create_stock_orders'){const o=[{id:'so1',proveedor:'Mockap',status:'pedido',pedidoEl:'2026-12-29T12:00:00Z',items:p.items.map((x,i)=>({itemId:'si'+i,productId:x.productId,productName:'The Tanner Cap — Natural Black',categoria:'Gorra',talla:x.talla,manga:x.manga,quantity:x.cantidad,received:0}))}];window.__camino=o;CB[0].enCamino=p.items[0].cantidad;return ok(o);}
        if(n==='v2_receive_stock_order'){const k=p.items[0].llegaron;CB[0].hay+=k;CB[0].enCamino-=k;const it=window.__camino[0].items[0];it.received+=k;const falta=it.quantity-it.received;if(!falta)window.__camino=[];return ok({llegaron:k,faltan:falta});}
        if(n==='v2_order_stock')return ok({alcanza:PROD==='bodega',motivo:null,seEstampa:!!window.__estampa});
        if(n==='v2_to_stamp')return ok(window.__porEst?[{orderId:'o-nuevo',folio:'PED-1',piezas:[{productName:'Jersey "Black Edition"',cantidad:1,talla:'M',manga:'corta',nombre:'LEO',numero:'7'}]}]:[]);
        if(n==='v2_mark_order_stamped'){window.__porEst=false;return ok(null);}
        if(n==='v2_orders_pipeline'&&window.__porEst)return ok({'o-nuevo':{stage:'con_proveedor',missing:[]}});
        if(n==='v2_orders_sheet')return ok({batch:{id:null,folio:'BORRADOR'},items:IT});
        if(n==='v2_production_batch_sheet')return ok({batch:{id:p.batch_id,folio:'C-0003',supplierName:'Tremor + Estudio Nueve Uno + Mockap'},items:IT});
        if(n==='v2_fulfill_order_from_stock'){CB[0].hay-=2;if(window.__estampa)window.__porEst=true;return ok({orderId:p.order_id,piezas:2,porEstampar:!!window.__estampa});}
        if(n==='v2_set_product_supplier')return ok(p.supplier);
        if(n==='v2_create_production_batch')return ok('b2');
      }
      if(PROD&&PROD!=='liga'&&PROD!=='bodega'&&PROD!=='provs'){
        if(n==='v2_my_modules'&&PROD==='conta')return ok([{module_code:'accounting',enabled:true,can_read:true,can_write:true}]);
        if(n==='v2_can_pay_supplier')return ok(PROD==='zul');
        if(n==='v2_production_batches')return ok([
          {id:'b1',folio:'C-0002',batch_type:'orders',status:'submitted',supplier_name:'Tremor',order_count:1,warranty_count:0,submitted_on:'2026-10-17',sales_total:1200,cost_total:500},
          {id:'b0',folio:'C-0001',batch_type:'orders',status:'received',supplier_name:'Tremor',order_count:1,warranty_count:0,submitted_on:'2026-10-10',received_at:'2026-10-14T18:00:00Z',sales_total:699,cost_total:300}]);
        if(n==='v2_warranties')return ok([
          {id:'g1',folio:'G-0001',status:'opened',reason:'Número mal impreso',order_id:'o-viejo',item_count:1},
          {id:'g2',folio:'G-0002',status:'ready',reason:'Talla equivocada',order_id:'o-viejo',item_count:1}]);
        if(n==='v2_production_batch_finance')return ok({batch:{id:p.batch_id,folio:p.batch_id==='b0'?'C-0001':'C-0002',supplier_name:'Tremor',sales_total:699,cost_total:300},
          customerCollected:699,supplierPaid:pagado,supplierPayable:300-pagado,grossProfitExpected:399,orders:[],
          supplierPayments:pagado?[{amount:pagado,date:'2026-10-29',method:'Efectivo'}]:[]});
        if(n==='v2_post_batch_supplier_payment'){pagado+=p.amount;return ok('e1');}
        if(n==='v2_create_warranty_replacement_batch')return ok('b9');
        if(n==='v2_deliver_warranty')return ok(null);
        if(PROD==='conta'&&['v2_orders','v2_orders_board','v2_orders_pipeline','v2_orders_to_review'].includes(n))return {data:null,error:{message:'Not authorized'}};
      }
      if(n==='v2_public_offerings')return ok(${JSON.stringify(OFERTA)});
      if(n==='v2_public_payment_info')return ${pagoFalla ? "({data:null,error:{message:'sin red'}})" : `ok(${JSON.stringify(PAGO)})`};
      if(n==='v2_public_cart_order')return ok({id:'o-web',folio:'PED-2026-00032',total:850,items:1});
      if(n==='v2_my_context')return ok([{user_id:'u1',display_name:'Zulema García',organization_id:'o1',organization_name:'Tannery City FC',role:'Operaciones',is_owner:false}]);
      if(n==='v2_my_modules')return ok([{module_code:'commerce',enabled:true,can_read:true,can_write:true},{module_code:'commerce_finance',enabled:true,can_read:true,can_write:true}]);
      if(n==='v2_club_config')return ok({name:'Tannery City FC',whatsapp:'524792651338',paymentInstructions:${JSON.stringify({ transfer:PAGO.transfer, methods:PAGO.methods })}});
      if(n==='v2_orders')return ok(PEDIDOS);
      if(n==='v2_orders_board')return ok(TAB);
      if(n==='v2_order_staff')return ok([{userId:'u-zul',name:'Zul'},{userId:'u-mich',name:'Mich'}]);
      if(n==='v2_set_order_item_sleeve'){for(const t of Object.values(TAB))for(const i of t.items)if(i.id===p.order_item_id)i.manga=p.manga;return ok({manga:p.manga});}
      if(n==='v2_set_order_attendant'){TAB[p.order_id].attendedBy=p.user_id;TAB[p.order_id].attendedManual=!!p.user_id;return ok({});}
      if(n==='v2_confirm_order_number'){TAB[p.order_id].numberConfirmed=p.confirmed?{numeros:['7']}:null;return ok({ok:true});}
      if(n==='v2_orders_to_review')return ok(['o-nuevo'].filter(x=>!revisados.has(x)));
      if(n==='v2_order_detail')return ok(DET[p.order_id]);
      // Entrega con recibo (h104): regresa el recibo guardado.
      if(n==='v2_order_deliveries'){const it=DET[p.order_id].items.map(x=>({itemId:x.id,description:x.description,quantity:x.quantity,talla:x.attributes?.talla||null,delivered:0,pending:x.quantity}));return ok({items:it,deliveries:[]});}
      if(n==='v2_pending_deliveries')return ok({});
      if(n==='v2_deliver_order'){const o=PEDIDOS.find(x=>x.id===p.order_id);const it=DET[o.id].items;const lleva=(p.items||[]).map(s=>{const x=it.find(y=>y.id===s.item_id);return {itemId:x.id,description:x.description,quantity:s.quantity,talla:x.attributes?.talla||null};});return ok({id:'dl-1',number:1,receiptFolio:'E-'+o.folio,orderId:o.id,folio:o.folio,customerName:o.customer_name,customerPhone:o.customer_phone,playerName:null,receivedBy:p.received_by,relation:p.relation,accepted:true,items:lleva,pending:[],complete:true,total:o.total,paid:o.paid_amount,deliveredByName:'Zul',deliveredAt:'2026-11-26T18:00:00Z'});}
      if(n==='v2_mark_order_reviewed'){revisados.add(p.order_id);return ok({orderId:p.order_id});}
      if(n==='v2_warranties')return ok([]);
      if(n==='v2_order_number_check')return ok(asignados.has('t1')
        ?{tanners:[{id:'t1',firstName:'Leo',category:'T10',jersey:'7'}],avisos:[{itemId:'i1',numero:'7',nivel:'ok',playerId:'t1',texto:'#7 es el número de Leo en el club.'}]}
        :{tanners:[{id:'t1',firstName:'Leo',category:'T10',jersey:null}],avisos:[
          {itemId:'i1',numero:'7',nivel:'ok',playerId:'t1',asignable:true,texto:'El #7 está libre en T10 y Leo aún no tiene número.'},
          {itemId:'i2',numero:'14',nivel:'mal',playerId:'t1',texto:'El #14 ya es de Erick García en T10. Pídele a la familia otro número.'}]});
      if(n==='v2_assign_jersey'){asignados.add(p.player_id);return ok({changed:true});}
      if(n==='v2_order_player'){const L={t1:{id:'t1',name:'Leo Ávila',category:'T10'},t9:{id:'t9',name:'Leonardo Ruiz',category:'T6'}};
        if(p.query)return ok({linked:ligado?L[ligado]:null,canWrite:true,suggestions:[L.t9]});
        return ok({linked:ligado?L[ligado]:null,canWrite:true,suggestions:ligado?[]:[{...L.t1,reason:'mismo teléfono que su tutor · nombre del jersey'}]});}
      if(n==='v2_orders_pipeline')return ok({'o-nuevo':{stage:'para_proveedor',missing:[]},'o-viejo':{stage:'para_entregar',missing:[],batch:{id:'b0',folio:'C-0001',status:'received',submittedOn:'2026-10-10'}},'o-tercero':{stage:'con_proveedor',missing:[],batch:{id:'b1',folio:'C-0002',status:'submitted',submittedOn:'2026-10-17'}}});
      if(n==='v2_create_production_batch')return ok('b2');
      if(n==='v2_production_batch_sheet'&&p.batch_id==='b1')return ok({batch:{id:'b1',folio:'C-0002',submittedOn:'2026-10-17'},items:[
        {itemId:'t1',orderId:'o-tercero',orderFolio:'PED-3',customerName:'Familia Ruiz',productName:'Jersey "Pink Cantera" - Away Edition',talla:'10',quantity:1,nombrePers:'LEO',numero:'9',orderStatus:'in_production'},
        {itemId:'t2',orderId:'o-tercero',orderFolio:'PED-3',customerName:'Familia Ruiz',productName:'Short',talla:'10',quantity:1,orderStatus:'in_production'}]});
      if(n==='v2_production_batch_sheet')return ok({batch:{id:p.batch_id,folio:'C-0003',submittedOn:'2026-10-24'},items:[]});
      if(n==='v2_receive_production_batch_parts'){const f=(p.missing_item_ids||[]).length;return ok({listos:f?0:1,esperan:f?1:0,completo:!f});}
      if(n==='v2_orders_sheet'){const J=(d,t,x)=>({description:d,productName:d,categoria:'jersey',talla:t,quantity:1,manga:'corta',...x});
        return ok({batch:{id:null,folio:'BORRADOR'},items:[J('Jersey "Pink Cantera" - Away Edition','M',{nombrePers:'LEO',numero:'7',kitKey:'k1'}),{description:'Short',productName:'Short',categoria:'shorts',talla:'M',quantity:1,kitKey:'k1'},{description:'Par de calcetas',productName:'Par de calcetas',categoria:'socks',talla:'Universal',quantity:1,kitKey:'k1'},
          J('Jersey "Pink Cantera" - Away Edition','L'),J('Jersey "Lechuguilla Edition"','10',{quantity:2}),J('Jersey "Black Edition"','S',{nombrePers:'ANA',numero:'10'})]});}
      if(n==='v2_receive_production_batch')return ok(null);
      if(n==='v2_order_step_back')return ok({orderId:p.order_id,from:'ready',to:'paid'});
      if(n==='v2_can_correct')return ok(true);
      if(n==='v2_link_order_player'){ligado=p.player_id;return ok(null);}
      return ok(null);}};}`;

const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });
let fallos = 0, corridas = 0;
const revisa = (nombre, ok, detalle) => { corridas++; if (!ok) { fallos++; console.error(` - ${nombre}${detalle ? `\n   ${detalle}` : ''}`); } };

async function abre(ruta, { pagoFalla = false, prod = '' } = {}) {
  const pg = await nav.newPage({ viewport:{ width:Number(process.env.ANCHO || 390), height:844 } });
  // Estas revisiones son de la vista Por paso (Todos es la vista inicial desde 01/11/2026).
  await pg.addInitScript(() => { try { localStorage.setItem('tos-pedidos-vista', 'pasos'); } catch {} });
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.route('**/vendor/libphonenumber-js.mjs*', r => r.fulfill({ status:200, contentType:'text/javascript', body:`
    export function AsYouType(){return{input:v=>v}}
    export function getCountries(){return['MX','US']}
    export function getCountryCallingCode(c){return c==='MX'?'52':'1'}
    export function parsePhoneNumberFromString(v){const d=String(v).replace(/\\D/g,'');
      return{isValid:()=>d.length>=10,formatInternational:()=>'+52 '+d,number:'+52'+d};}` }));
  await pg.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:CLIENTE(pagoFalla, prod) }));
  await pg.route(/\/v2\/shell\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:SHELL }));
  // El PDF real usa jsPDF de internet: aquí sólo se anota qué se compartió.
  await pg.route(/\/v2\/produccion\/pdf\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:`export async function hojaPdf({sheet}){return {folio:sheet.batch.folio};}\nexport function nombreDelPdf(s){return 'hoja-'+s.batch.folio+'.pdf';}\nexport async function compartePdf(doc,nombre){window.__compartido=nombre;return 'compartido';}\nexport function descargaPdf(doc,nombre){window.__descargado=nombre;return 'descargado';}\nexport async function cargaFotos(){return {};}` }));
  await pg.goto(BASE + ruta, { waitUntil:'networkidle' });
  return { pg, errs };
}



const llamadas = (pg, n) => pg.evaluate(x => window.__rpc.filter(r => r.n === x).map(r => r.p), n);
{
  const { pg, errs } = await abre('/v2/pedidos/');
  await pg.waitForSelector('#tSeg button', { timeout:8000 });
  await pg.waitForTimeout(400);
  const pasos = await pg.$$eval('#tSeg .t-paso', bs => bs.map(b => `${b.querySelector('b').textContent}=${b.querySelector('i').textContent}`));
  revisa('1. el flujo es un diagrama de cinco verbos con su cuenta', JSON.stringify(pasos) === JSON.stringify(['Revisar=0','Cobrar=0','Por pedir=1','Recibir=1','Entregar=1']), JSON.stringify(pasos));
  const mas = await pg.$$eval('#tSeg [data-todos-f]', bs => bs.map(b => b.textContent.replace(/\s+/g, ' ').trim()));
  revisa('1. historial aparte y un toque regresa a todos', JSON.stringify(mas) === JSON.stringify(['‹ Todos los pedidos','Entregados 0','Cancelados 0']), JSON.stringify(mas));
  revisa('1. abre en el paso que pide algo', (await pg.inputValue('#statusFilter')) === '@para_proveedor' && await pg.isVisible('#tSeg [data-f="@para_proveedor"].activo'));
  const ahora = (await pg.textContent('#tEtapa')).replace(/\s+/g, ' ');
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/etapas-proveedor.png`, fullPage: true });
  revisa('2. la tarjeta dice el paso, qué va y quiénes', /Paso 3 de 5/.test(ahora) && /1 pedido por pedir · 2 piezas/.test(ahora) && /Leo Ávila/.test(ahora), ahora);
  revisa('2. sin palabras internas (corte, lote)', !/corte|lote/i.test(ahora + await pg.textContent('#tSeg')));
  revisa('2. cada pedido dice si ya pagó', (await pg.textContent('.order-row[data-order-id="o-nuevo"]')).includes('Pagado'));
  await pg.click('[data-mandar]');
  await pg.waitForTimeout(150);
  revisa('3. sin proveedor no se manda y marca el campo', (await llamadas(pg, 'v2_create_production_batch')).length === 0 && await pg.isVisible('#heroProv.falta') && !(await pg.$('#envioHoja')));
  await pg.fill('#heroProv', 'Uniformes León');
  revisa('3. el botón grande dice a quién', (await pg.textContent('[data-mandar]')).trim() === 'Mandar a Uniformes León');
  // El semáforo (24/12/2026): Leo pidió el jersey Away sin manga.
  const chip = (await pg.textContent('#tEtapa')).replace(/\s+/g, ' ');
  revisa('3a. el semáforo marca en rojo lo que falta', /1 con faltantes/.test(chip) && await pg.isVisible('#tEtapa li.falta [data-abre-falta="o-nuevo"]') && /falta la manga del jersey Away/.test(chip), chip);
  await pg.click('[data-mandar]');
  await pg.waitForSelector('#envioHoja .rev-cabeza', { timeout:4000 });
  const rev1 = (await pg.textContent('#envioHoja')).replace(/\s+/g, ' ');
  revisa('3a. Revisión final antes de mandar: no manda nada todavía', /Revisión final/.test(rev1) && (await llamadas(pg, 'v2_create_production_batch')).length === 0, rev1);
  revisa('3a. lo que tiene faltantes no va y dice qué falta', /1 pedido no va/.test(rev1) && /Falta la manga del jersey Away/.test(rev1) && await pg.isDisabled('[data-envio-confirma]') && /Arregla los faltantes para mandar/.test(rev1), rev1);
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/corte-faltantes.png` });
  await pg.click('#envioHoja .pres-close'); await pg.waitForTimeout(150);
  // Se arregla la manga y ya va.
  await pg.evaluate(() => { window.__TAB['o-nuevo'].items[1].manga = 'corta'; });
  await pg.click('[data-mandar]');
  await pg.waitForSelector('#envioHoja .rev-tabla, #envioHoja .rev-cargando', { timeout:4000 });
  await pg.waitForTimeout(300);
  const rev2 = (await pg.textContent('#envioHoja')).replace(/\s+/g, ' ');
  revisa('3b. la revisión cuenta por talla, como la primera página del PDF', /JERSEY "PINK CANTERA" - AWAY EDITION/.test(rev2) && /M: 1/.test(rev2) && /SHORT DE UNIFORME/.test(rev2) && /Total ?7/.test(rev2), rev2);
  revisa('3b. todo listo: sin faltantes y el botón espera la palomita', !/no va/.test(rev2) && await pg.isDisabled('[data-envio-confirma]') && /Revisé las cantidades/.test(rev2), rev2);
  await pg.check('#envioRevisado');
  revisa('3b. con la palomita, "Mandar a Uniformes León"', !(await pg.isDisabled('[data-envio-confirma]')) && /Mandar a Uniformes León/.test(await pg.textContent('[data-envio-confirma]')));
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/corte-revision.png` });
  await pg.click('[data-envio-confirma]');
  await pg.waitForSelector('[data-envio-wa]', { timeout:4000 });
  const c = (await llamadas(pg, 'v2_create_production_batch'))[0];
  revisa('3. un toque manda esos pedidos con su proveedor', JSON.stringify(c?.order_ids) === '["o-nuevo"]' && c?.supplier_name === 'Uniformes León', JSON.stringify(c));
  revisa('3. luego, WhatsApp y Descargar PDF', await pg.isVisible('[data-envio-wa]') && await pg.isVisible('[data-envio-pdf]') && /Listo, va con Uniformes León/.test(await pg.textContent('#envioHoja')));
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/etapas-listo.png` });
  await pg.click('[data-envio-wa]');
  await pg.waitForTimeout(300);
  revisa('3. comparte el PDF', (await pg.evaluate(() => window.__compartido)) === 'hoja-C-0003.pdf');
  await pg.click('.envio-link[data-envio-cierra]');
  await pg.waitForTimeout(200);
  revisa('3. la hoja se cierra y queda en Recibir', !(await pg.$('#envioHoja')) && (await pg.inputValue('#statusFilter')) === '@con_proveedor');
  revisa('3. recuerda al proveedor', await pg.evaluate(() => localStorage.getItem('tos-proveedor')) === 'Uniformes León');
  const enviado = (await pg.textContent('#tEtapa')).replace(/\s+/g, ' ');
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/etapas-recibir.png` });
  revisa('4. Recibir dice cuándo se mandó, con Ya llegó y el PDF', /Paso 4 de 5/.test(enviado) && /¿Ya llegó/.test(enviado) && /folio C-0002/.test(enviado) && await pg.isVisible('[data-pdf="b1"]') && await pg.isVisible('[data-llego="b1"]'), enviado);
  await pg.click('[data-llego="b1"]');
  // Fase 3 (25/12/2026): se revisa talla por talla antes de recibir.
  await pg.waitForSelector('.rec-hoja .rec-grupo', { timeout:4000 });
  let rec = (await pg.textContent('.rec-hoja')).replace(/\s+/g, ' ');
  revisa('4. Ya llegó abre la revisión por prenda y talla, sin recibir todavía', /Revisa lo que llegó/.test(rec) && /JERSEY "PINK CANTERA" - AWAY EDITION ?10/.test(rec) && /SHORT ?10/.test(rec) && /LEO #9/.test(rec) && /Todo llegó · 1 pedido a entregar/.test(rec) && !(await llamadas(pg, 'v2_receive_production_batch_parts')).length, rec);
  await pg.click('[data-pieza="t2"]');
  rec = (await pg.textContent('.rec-hoja')).replace(/\s+/g, ' ');
  revisa('4. tocar una pieza la marca como que no llegó', /0 de 1 · falta 1/.test(rec) && /No llegó · Familia Ruiz/.test(rec) && /Recibir 1 · faltan 1/.test(rec) && /1 pedido espera lo que falta/.test(rec), rec);
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/recibir-falta.png` });
  await pg.click('[data-pieza="t2"]');
  await pg.click('[data-rec="recibir"]');
  await pg.waitForSelector('[data-rec="avisar"]', { timeout:4000 });
  const parts = (await llamadas(pg, 'v2_receive_production_batch_parts'))[0];
  revisa('4. Ya llegó recibe el corte completo', parts?.batch_id === 'b1' && JSON.stringify(parts?.missing_item_ids) === '[]' && /¡Corte completo!/.test(await pg.textContent('.rec-hoja')), JSON.stringify(parts));
  await pg.click('[data-rec="avisar"]');
  await pg.waitForTimeout(300);
  await pg.locator('.t-pdf-capa [data-pdfh="cerrar"]').click({ timeout:1000 }).catch(() => {});
  revisa('4. Ya llegó deja en el paso Entregar', await pg.isVisible('#tSeg [data-f="@para_entregar"].activo'));
  if (!(await pg.isVisible('#tSeg [data-f="@para_entregar"].activo'))) await pg.click('#tSeg [data-f="@para_entregar"]');
  await pg.waitForTimeout(200);
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/etapas-entregar.png`, fullPage: true });
  // Avisar a todas (11/11/2026): una lista con el WhatsApp de cada familia.
  await pg.locator('.t-pdf-capa [data-pdfh="cerrar"]').click({ timeout:1000 }).catch(() => {});
  revisa('5. Entregar trae "Avisar a las familias"', await pg.isVisible('#tEtapa [data-avisa-todas]'));
  await pg.click('#tEtapa [data-avisa-todas]');
  await pg.waitForSelector('.t-aviso-lista', { timeout:3000 }).catch(() => {});
  const avisos = await pg.$$eval('.t-aviso-lista [data-avisado]', as => as.map(a => [a.dataset.avisado, a.getAttribute('href').slice(0, 26)]));
  revisa('5. la lista trae a cada familia con su WhatsApp', avisos.some(([id, h]) => id === 'o-viejo' && h === 'https://wa.me/524779876543'), JSON.stringify(avisos));
  // h144: el aviso lleva la liga de rastreo con Tano.
  const hrefViejo = decodeURIComponent(await pg.getAttribute('.t-aviso-lista [data-avisado="o-viejo"]', 'href'));
  revisa('5. el aviso de "ya llegó" lleva la liga para seguir su pedido con Tano', /Sigue tu pedido con Tano: http:\/\/[^ ]+\/tienda\/#\/rastreo\/o-viejo/.test(hrefViejo), hrefViejo.slice(-120));
  await pg.evaluate(() => { document.querySelectorAll('.t-aviso-lista [data-avisado]').forEach(a => a.removeAttribute('target')); document.querySelector('.t-aviso-lista [data-avisado]')?.addEventListener('click', e => e.preventDefault()); });
  await pg.click('.t-aviso-lista [data-avisado]');
  revisa('5. al tocar Avisar queda "Avisado"', /Avisado/.test(await pg.textContent('.t-aviso-lista li')));
  await pg.click('.t-pdf-capa [data-pdfh="cerrar"]');
  const fila = '.order-row[data-order-id="o-viejo"]';
  revisa('5. en Entregar, cada pedido trae Avisar y Entregado a la vista', await pg.isVisible(`${fila} [data-avisa]`) && await pg.isVisible(`${fila} [data-entregado]`));
  revisa('5. Avisar lleva el WhatsApp de la familia con el mensaje', /^https:\/\/wa\.me\/524779876543\?text=Hola%2C%20ya%20lleg/.test(await pg.getAttribute(`${fila} [data-avisa]`, 'href')));
  // Entrega con recibo (26/11/2026, h104): todo viene palomeado; quién recoge y "revisó y recibe en buen estado".
  // 30/12/2026: dos toques rápidos abren UNA sola hoja.
  await pg.click(`${fila} [data-entregado]`, { clickCount:2 });
  await pg.waitForSelector('.ent-hoja #entConfirma', { timeout:4000 });
  await pg.waitForTimeout(400);
  revisa('5. dos toques en Entregado abren una sola hoja', await pg.evaluate(() => document.querySelectorAll('.ent-capa').length) === 1, String(await pg.evaluate(() => document.querySelectorAll('.ent-capa').length)));
  revisa('5. Entregado no abre el pedido: abre la hoja de entrega', !(await pg.isVisible('#drawer:not(.hidden)')));
  revisa('5. la hoja trae la pieza ya palomeada y a quien compró', /Hoodie/.test(await pg.textContent('.ent-grupo')) && (await pg.getAttribute('.ent-fila[data-pieza="i3"]', 'aria-checked')) === 'true' && (await pg.inputValue('#entQuien')) === 'Abuelo Pérez');
  revisa('5. sin confirmar que lo revisó no deja entregar', await pg.isDisabled('#entConfirma') && /revisó/.test(await pg.textContent('#entFalta')));
  await pg.click('.ent-fila[data-pieza="i3"]');
  revisa('5. si no llegó nada, el botón lo dice', /Elige qué se lleva/.test(await pg.textContent('#entConfirma')) && await pg.isDisabled('#entConfirma'));
  await pg.click('.ent-fila[data-pieza="i3"]');
  await pg.click('.ent-acepta');
  // 30/12/2026: con Mamá o Papá ya se puede entregar sin escribir nombre; con Otro pide el nombre.
  await pg.click('.ent-segmento [data-rel="mama"]');
  revisa('5. Mamá: el nombre queda opcional y ya deja entregar', (await pg.inputValue('#entQuien')) === '' && /opcional/.test(await pg.getAttribute('#entQuien', 'placeholder')) && !(await pg.isDisabled('#entConfirma')), await pg.textContent('#entFalta'));
  await pg.click('.ent-segmento [data-rel="papa"]');
  revisa('5. Papá: igual, ya deja entregar', !(await pg.isDisabled('#entConfirma')));
  await pg.click('.ent-segmento [data-rel="otro"]');
  revisa('5. Otro: pide el nombre de quien lo recoge', await pg.isDisabled('#entConfirma') && /nombre de quien lo recoge/.test(await pg.textContent('#entFalta')));
  await pg.click('.ent-segmento [data-rel="titular"]');
  revisa('5. de vuelta a Quien compró, regresa su nombre', (await pg.inputValue('#entQuien')) === 'Abuelo Pérez');
  revisa('5. listo: "Entregar 1 pieza"', !(await pg.isDisabled('#entConfirma')) && /Entregar 1 pieza/.test(await pg.textContent('#entConfirma')), await pg.textContent('#entConfirma'));
  await pg.click('#entConfirma');
  await pg.waitForSelector('.ent-recibo[src]', { timeout:6000 });
  const st = (await llamadas(pg, 'v2_deliver_order'))[0];
  revisa('5. Entregado desde la lista, con quién recogió, la aceptación y la pieza', st?.order_id === 'o-viejo' && st?.received_by === 'Abuelo Pérez' && st?.relation === 'titular' && st?.accepted === true && JSON.stringify(st?.items) === '[{"item_id":"i3","quantity":1}]', JSON.stringify(st));
  revisa('5. ya no usa el cambio de estado sin recibo', (await llamadas(pg, 'v2_update_order_status')).length === 0);
  revisa('5. sale el recibo con WhatsApp y Guardar imagen', await pg.isVisible('.ent-hoja [data-wa]') && await pg.isVisible('.ent-hoja [data-baja]') && /Entregado/.test(await pg.textContent('#entRecEstado')));
  await pg.evaluate(() => { navigator.canShare = undefined; });
  await pg.click('.ent-hoja [data-wa]');
  await pg.waitForTimeout(300);
  const wa = await pg.evaluate(() => window.__abiertas.find(u => /wa\.me/.test(u)) || '');
  revisa('5. WhatsApp a quien compró con el recibo', /^https:\/\/wa\.me\/524779876543\?text=/.test(wa) && /Recibo%20E-PED-2026-00020/.test(wa), wa.slice(0, 120));
  revisa('5. queda anotado que se mandó', (await llamadas(pg, 'v2_mark_delivery_sent'))[0]?.delivery_id === 'dl-1');
  await pg.click('.ent-hoja [data-cierra]');
  await pg.waitForTimeout(350);
  await pg.click('.order-row[data-order-id="o-viejo"] .order-who');
  await pg.waitForSelector('#pasoAcciones:not(.hidden)', { timeout:4000 }).catch(() => {});
  const acc = await pg.$$eval('#pasoAcciones [data-paso]', bs => bs.map(b => b.dataset.paso));
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/etapas-pedido.png` });
  revisa('5. en la tienda: avisar y entregado arriba', JSON.stringify(acc) === '["avisar","entregar"]', JSON.stringify(acc));
  if (!(await pg.isVisible('#masDetalles'))) await pg.click('#masBtn');
  revisa('5. regresar un paso va en Más opciones', await pg.isVisible('#masAcciones [data-paso="atras"]'));
  await pg.click('#masAcciones [data-paso="atras"]');
  await pg.waitForSelector('.tosdlg-field', { timeout:3000 });
  await pg.click('.tosdlg-ok');
  revisa('5. regresar sin motivo no se hace', (await llamadas(pg, 'v2_order_step_back')).length === 0);
  await pg.fill('.tosdlg-field', 'Lo marcamos listo por error');
  await pg.click('.tosdlg-ok');
  await pg.waitForTimeout(300);
  const sb = (await llamadas(pg, 'v2_order_step_back'))[0];
  revisa('5. regresa con su motivo', sb?.order_id === 'o-viejo' && sb?.reason === 'Lo marcamos listo por error', JSON.stringify(sb));
  revisa('sin errores de página', !errs.length, errs.join(' | '));
  await pg.close();
}

// Producción vive en la Tienda (29/10/2026). Presidencia: "no quiero otra
// pantalla de corte, todo dentro de la administración de tienda". Garantías
// en Mandar y Entregar, envíos anteriores y el dinero de cada envío con
// "Pagar a Tremor" (Presidencia, Contabilidad y Zul por permiso).
{
  const { pg, errs } = await abre('/v2/pedidos/', { prod:'zul' });
  await pg.waitForSelector('#tSeg .t-paso', { timeout:8000 });
  await pg.waitForTimeout(400);
  const pasos = await pg.$$eval('#tSeg .t-paso', bs => bs.map(b => `${b.querySelector('b').textContent}=${b.querySelector('i').textContent}`));
  revisa('6. la garantía abierta cuenta en Mandar y la lista en Entregar', JSON.stringify(pasos) === JSON.stringify(['Revisar=0','Cobrar=0','Por pedir=2','Recibir=1','Entregar=2']), JSON.stringify(pasos));
  const mandar = (await pg.textContent('#tEtapa')).replace(/\s+/g, ' ');
  revisa('6. Mandar dice que va la reposición', /Va 1 reposición por garantía/.test(mandar) && /G-0001 · Número mal impreso/.test(mandar), mandar);
  await pg.fill('#heroProv', 'Tremor');
  await pg.evaluate(() => { window.__TAB['o-nuevo'].items[1].manga = 'corta'; });
  await pg.click('[data-mandar]');
  await pg.waitForSelector('#envioRevisado', { timeout:4000 }).catch(() => {});
  if (await pg.$('#envioRevisado')) { await pg.check('#envioRevisado'); await pg.click('[data-envio-confirma]'); }
  await pg.waitForSelector('[data-envio-wa]', { timeout:4000 });
  const repo = (await llamadas(pg, 'v2_create_warranty_replacement_batch'))[0];
  revisa('6. un toque manda pedidos y reposición', JSON.stringify(repo?.warranty_ids) === '["g1"]' && repo?.supplier_name === 'Tremor' && (await llamadas(pg, 'v2_create_production_batch')).length === 1, JSON.stringify(repo));
  revisa('6. Listo lo dice', /Y 1 reposición por garantía/.test(await pg.textContent('#envioHoja')));
  await pg.click('.envio-link[data-envio-cierra]');
  await pg.waitForTimeout(200);
  const recibir = (await pg.textContent('#tEtapa')).replace(/\s+/g, ' ');
  revisa('7. Recibir enseña el envío con su proveedor', /¿Ya llegó lo de Tremor\?/.test(recibir) && await pg.isVisible('[data-llego="b1"]') && await pg.isVisible('[data-dinero="b1"]'), recibir);
  await pg.click('[data-historial]');
  await pg.waitForTimeout(150);
  revisa('7. envíos anteriores en la misma pantalla', await pg.isVisible('.t-historial [data-dinero="b0"]') && /Llegó el/.test(await pg.textContent('.t-historial')));
  await pg.click('.t-historial [data-dinero="b0"]');
  await pg.waitForSelector('#dineroHoja [data-paga]', { timeout:3000 });
  const hoja = (await pg.textContent('#dineroHoja')).replace(/\s+/g, ' ');
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/etapas-dinero.png` });
  revisa('8. el dinero del envío, en grande', /Falta pagar a Tremor/.test(hoja) && /\$300\.00/.test(hoja) && /Utilidad esperada/.test(hoja), hoja);
  await pg.click('[data-metodo="Efectivo"]');
  await pg.click('[data-paga]');
  await pg.waitForSelector('.tosdlg-ok', { timeout:3000 });
  revisa('8. pagar pide confirmar', /¿Pagar \$300\.00 a Tremor\?/.test(await pg.textContent('.tosdlg')));
  await pg.click('.tosdlg-ok');
  await pg.waitForSelector('.dinero-ok', { timeout:3000 });
  const pago = (await llamadas(pg, 'v2_post_batch_supplier_payment'))[0];
  revisa('8. Pagar a Tremor registra el pago', pago?.batch_id === 'b0' && pago?.amount === 300 && pago?.method === 'Efectivo' && /^supplier-/.test(pago?.idempotency_key || ''), JSON.stringify(pago));
  revisa('8. y dice que ya se le pagó todo', /Ya se le pagó todo a Tremor/.test(await pg.textContent('#dineroHoja')) && !(await pg.$('#dineroHoja [data-paga]')));
  await pg.click('#dineroHoja [data-dinero-cierra]');
  await pg.click('#tSeg [data-f="@para_entregar"]');
  await pg.waitForTimeout(200);
  revisa('9. la garantía lista se entrega en Entregar', /Garantía G-0002/.test(await pg.textContent('#tEtapa')));
  await pg.click('[data-garantia-entrega="g2"]');
  await pg.waitForSelector('.tosdlg-ok', { timeout:3000 });
  await pg.click('.tosdlg-ok');
  await pg.waitForTimeout(300);
  revisa('9. Entregada la registra', (await llamadas(pg, 'v2_deliver_warranty'))[0]?.warranty_id === 'g2');
  revisa('9. ya no hay botón de Producción', !(await pg.$('#productionAction')) && !(await pg.$('a[href*="/produccion/"]')));
  revisa('sin errores de página (producción en la Tienda)', !errs.length, errs.join(' | '));
  await pg.close();
}
{
  const { pg, errs } = await abre('/v2/pedidos/', { prod:'sinpago' });
  await pg.waitForSelector('#tSeg .t-paso', { timeout:8000 });
  await pg.click('#tSeg [data-f="@con_proveedor"]');
  await pg.waitForTimeout(200);
  revisa('10. sin permiso de pagar no aparece Dinero', await pg.isVisible('[data-llego="b1"]') && !(await pg.$('[data-dinero]')));
  revisa('sin errores de página (sin permiso de pagar)', !errs.length, errs.join(' | '));
  await pg.close();
}
{
  const { pg, errs } = await abre('/v2/pedidos/', { prod:'conta' });
  await pg.waitForSelector('#tEtapa [data-dinero]', { timeout:8000 });
  const t = (await pg.textContent('#tEtapa')).replace(/\s+/g, ' ');
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/etapas-contabilidad.png`, fullPage: true });
  revisa('11. Contabilidad ve los envíos y su dinero, sin pedidos', /Envíos al proveedor/.test(t) && (await pg.$$('#tEtapa [data-dinero]')).length === 2 && !(await pg.isVisible('#tSeg')) && !(await pg.$('[data-llego]')), t);
  revisa('11. sin pedir pedidos', (await llamadas(pg, 'v2_orders')).length === 0);
  revisa('sin errores de página (Contabilidad)', !errs.length, errs.join(' | '));
  await pg.close();
}

// De qué Tanner es (29/10/2026, h52): en la lista, con lo que escribió la
// familia y la sugerencia; un toque lo liga.
{
  const { pg, errs } = await abre('/v2/pedidos/', { prod:'liga' });
  await pg.waitForSelector('#tSeg .t-paso', { timeout:8000 });
  await pg.click('#tSeg [data-f="@para_entregar"]');
  await pg.waitForSelector('.order-row[data-order-id="o-viejo"] .t-liga-chip', { timeout:4000 });
  const caja = (await pg.textContent('.order-row[data-order-id="o-viejo"] .t-liga')).replace(/\s+/g, ' ');
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/etapas-liga.png`, fullPage: true });
  revisa('12. el pedido sin niño pregunta de qué Tanner es, con lo que escribió la familia', /¿De qué Tanner es\?/.test(caja) && /La familia escribió: “?Leo Ávila · T10/.test(caja), caja);
  revisa('12. y recomienda al niño con el porqué', /Leo Ávila · T10/.test(await pg.textContent('.t-liga-chip')) && /mismo teléfono/.test(await pg.textContent('.t-liga-chip')));
  revisa('12. el pedido ligado no lo pregunta', !(await pg.$('.order-row[data-order-id="o-nuevo"] .t-liga')));
  await pg.click('.order-row[data-order-id="o-viejo"] .t-liga-chip');
  await pg.waitForTimeout(300);
  const liga = (await llamadas(pg, 'v2_link_order_player')).find(x => x.player_id === 't1');
  revisa('12. un toque lo liga, sin abrir el pedido', liga?.order_id === 'o-viejo' && liga?.player_id === 't1' && !(await pg.isVisible('#drawer:not(.hidden)')), JSON.stringify(liga));
  await pg.click('.order-row[data-order-id="o-viejo"] [data-no-tanner]');
  await pg.waitForSelector('.tosdlg-ok', { timeout:3000 });
  await pg.click('.tosdlg-ok');
  await pg.waitForTimeout(300);
  revisa('12. "No es para un Tanner" queda registrado', (await llamadas(pg, 'v2_order_not_tanner'))[0]?.order_id === 'o-viejo');
  revisa('sin errores de página (ligar)', !errs.length, errs.join(' | '));
  await pg.close();
}

{
  const { pg, errs } = await abre('/v2/pedidos/', { prod:'liga' });
  await pg.waitForSelector('#tSeg .t-paso', { timeout:8000 });
  await pg.click('#tSeg [data-f="@para_entregar"]');
  await pg.waitForSelector('.order-row[data-order-id="o-viejo"] .t-liga-chip', { timeout:4000 });
  // Buscar al Tanner ahí mismo (13/11/2026): "que no tengan que andar navegando en pantallas".
  await pg.click('.order-row[data-order-id="o-viejo"] [data-liga-otro]');
  await pg.waitForSelector('.order-row[data-order-id="o-viejo"] [data-liga-q]', { timeout:3000 }).catch(() => {});
  revisa('12. "Buscar otro" abre un buscador en la misma tarjeta, sin abrir el pedido', await pg.isVisible('.order-row[data-order-id="o-viejo"] [data-liga-q]') && !(await pg.isVisible('#drawer:not(.hidden)')));
  revisa('12. con el cursor ya puesto', await pg.evaluate(() => document.activeElement?.matches?.('[data-liga-q]')));
  await pg.type('.order-row[data-order-id="o-viejo"] [data-liga-q]', 'Leonardo');
  await pg.waitForSelector('.order-row[data-order-id="o-viejo"] [data-liga-res] [data-liga="t9"]', { timeout:3000 }).catch(() => {});
  revisa('12. escribir busca y enseña a quién ligar, y escribir no abre el pedido', await pg.isVisible('[data-liga-res] [data-liga="t9"]') && !(await pg.isVisible('#drawer:not(.hidden)')));
  const busco = (await llamadas(pg, 'v2_order_player')).find(x => x.query);
  revisa('12. la búsqueda manda el nombre escrito para ese pedido', busco?.order_id === 'o-viejo' && busco?.query === 'Leonardo', JSON.stringify(busco));
  await pg.click('[data-liga-res] [data-liga="t9"]');
  await pg.waitForTimeout(300);
  const ligaBusqueda = (await llamadas(pg, 'v2_link_order_player')).find(x => x.player_id === 't9');
  revisa('12. un toque al resultado lo liga, sin abrir el pedido', ligaBusqueda?.order_id === 'o-viejo' && !(await pg.isVisible('#drawer:not(.hidden)')), JSON.stringify(ligaBusqueda));
  revisa('sin errores de página (buscar para ligar)', !errs.length, errs.join(' | '));
  await pg.close();
}

// 13-15. Bodega y proveedores (24/12/2026, corte del viernes fase 2).
async function alCorte(pg) {
  await pg.waitForSelector('[data-mandar]', { timeout:8000 });
  await pg.evaluate(() => { window.__TAB['o-nuevo'].items[1].manga = 'corta'; });
  await pg.fill('#heroProv', 'Tremor');
  await pg.click('[data-mandar]');
  await pg.waitForSelector('#envioHoja .rev-cabeza', { timeout:4000 });
  await pg.waitForFunction(() => !document.querySelector('#envioHoja .rev-cargando'), null, { timeout:4000 }).catch(() => {});
  await pg.waitForTimeout(200);
  return (await pg.textContent('#envioHoja')).replace(/\s+/g, ' ');
}
{
  const { pg, errs } = await abre('/v2/pedidos/', { prod:'bodega' });
  const rev = await alCorte(pg);
  revisa('13. hay 3 gorras en bodega y piden 2: el corte dice que sale de bodega', /1 pedido ya está en bodega/.test(rev), rev);
  revisa('13. queda 1: propone pedir 2 para bodega, ya prendido', /Pedir también 2 piezas para bodega/.test(rev) && await pg.isChecked('#envioRepone') && /Total ?2/.test(rev) && /Sacar de bodega y pedir 2 piezas a Mockap/.test(rev) && /no se manda a producir/.test(rev), rev);
  await pg.uncheck('#envioRepone'); await pg.waitForTimeout(150);
  const sinRep = (await pg.textContent('#envioHoja')).replace(/\s+/g, ' ');
  revisa('13. apagado: sólo saca de bodega', /Todo sale de bodega/.test(sinRep) && /Sacar el pedido de bodega/.test(sinRep), sinRep);
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/corte-bodega.png` });
  await pg.check('#envioRevisado');
  await pg.click('[data-envio-confirma]');
  await pg.waitForSelector('#envioHoja .envio-palomita', { timeout:4000 });
  const f = await llamadas(pg, 'v2_fulfill_order_from_stock');
  revisa('13. entrega de bodega sin crear envío al proveedor', f.length === 1 && f[0].order_id === 'o-nuevo' && (await llamadas(pg, 'v2_create_production_batch')).length === 0 && (await llamadas(pg, 'v2_create_stock_orders')).length === 0, JSON.stringify(f));
  const fin = (await pg.textContent('#envioHoja')).replace(/\s+/g, ' ');
  revisa('13. dice que salió de bodega y ya está en «Para entregar»', /Listo, salió de bodega/.test(fin) && /Para entregar/.test(fin) && (await pg.inputValue('#statusFilter')) === '@para_entregar', fin);
  revisa('sin errores de página (bodega en el corte)', !errs.length, errs.join(' | '));
  await pg.close();
}
{
  const { pg, errs } = await abre('/v2/pedidos/', { prod:'provs' });
  const rev = await alCorte(pg);
  revisa('14. si falta una pieza, todo el pedido va a producir', !/en bodega/.test(rev), rev);
  revisa('14. la revisión dice que va con 3 proveedores y las piezas de cada uno', /Va con 3 proveedores/.test(rev) && /Tremor ?1 pieza/.test(rev) && /Estudio Nueve Uno ?2 piezas/.test(rev) && /Mockap ?3 piezas/.test(rev) && /Mandar a 3 proveedores · 6 piezas/.test(rev) && /Pedir también 2 piezas para bodega/.test(rev), rev);
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/corte-proveedores.png` });
  await pg.check('#envioRevisado');
  await pg.click('[data-envio-confirma]');
  await pg.waitForSelector('#envioHoja .envio-provs', { timeout:4000 });
  const c = (await llamadas(pg, 'v2_create_production_batch'))[0];
  revisa('14. un solo corte con los tres proveedores', c?.supplier_name === 'Tremor + Estudio Nueve Uno + Mockap' && JSON.stringify(c?.order_ids) === '["o-nuevo"]', JSON.stringify(c));
  const provs = await pg.$$eval('#envioHoja .envio-prov b', bs => bs.map(b => b.textContent));
  revisa('14. un PDF por proveedor, el principal primero', JSON.stringify(provs) === JSON.stringify(['Tremor','Estudio Nueve Uno','Mockap']), JSON.stringify(provs));
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/corte-pdfs.png` });
  await pg.click('[data-envio-wa="2"]'); await pg.waitForTimeout(200);
  revisa('14. WhatsApp de Mockap manda su propio PDF', (await pg.evaluate(() => window.__compartido)) === 'hoja-C-0003-mockap.pdf', await pg.evaluate(() => window.__compartido));
  await pg.click('[data-envio-pdf="1"]'); await pg.waitForTimeout(200);
  revisa('14. Descargar el de Estudio Nueve Uno', (await pg.evaluate(() => window.__descargado)) === 'hoja-C-0003-estudio-nueve-uno.pdf', await pg.evaluate(() => window.__descargado));
  revisa('sin errores de página (varios proveedores)', !errs.length, errs.join(' | '));
  await pg.close();
}
{
  const { pg, errs } = await abre('/v2/pedidos/', { prod:'bodega' });
  await pg.waitForSelector('[data-atajo="bodega"]', { timeout:8000 });
  await pg.click('[data-atajo="bodega"]');
  await pg.waitForSelector('#bodegaHoja [data-abre="cap"]', { timeout:4000 });
  const tot = await pg.textContent('#bodTotal');
  revisa('15. Bodega abre con el total de piezas', /3 piezas en bodega/.test(tot) && !(await pg.isVisible('[data-ver-pedir]')), tot);
  await pg.click('[data-abre="cap"]');
  await pg.click('[data-p="cap"][data-delta="1"]'); await pg.waitForTimeout(150);
  const s1 = (await llamadas(pg, 'v2_count_store_stock')).pop();
  revisa('15. + suma una y manda la diferencia', s1?.product_id === 'cap' && s1?.talla === 'Universal' && s1?.manga === '' && s1?.delta === 1 && /4 piezas en bodega/.test(await pg.textContent('#bodTotal')), JSON.stringify(s1));
  await pg.click('[data-p="cap"][data-delta="-1"]'); await pg.waitForTimeout(150);
  revisa('15. − quita una', (await llamadas(pg, 'v2_count_store_stock')).pop()?.delta === -1 && /3 piezas/.test(await pg.textContent('#bodTotal')));
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/bodega.png` });
  await pg.fill('[data-prov="cap"]', 'Mock Cap'); await pg.press('[data-prov="cap"]', 'Tab'); await pg.waitForTimeout(150);
  const pv = (await llamadas(pg, 'v2_set_product_supplier')).pop();
  revisa('15. se elige quién lo hace', pv?.product_id === 'cap' && pv?.supplier === 'Mock Cap', JSON.stringify(pv));
  revisa('sin errores de página (bodega)', !errs.length, errs.join(' | '));
  await pg.close();
}

{
  // 17. Siempre 3: al quedar 1 se pide, llega y se suma sola (30/12/2026).
  const { pg, errs } = await abre('/v2/pedidos/', { prod:'bodega' });
  await pg.waitForSelector('[data-atajo="bodega"]', { timeout:8000 });
  await pg.click('[data-atajo="bodega"]'); await pg.click('#bodegaHoja [data-abre="jer"]');
  revisa('17. jersey: manga corta y larga por separado', (await pg.$$('.bod-manga')).length === 2 && (await pg.$$('.bod-talla')).length === 6);
  await pg.click('#bodegaHoja [data-p="jer"][data-talla="L"][data-manga="larga"][data-delta="1"]'); await pg.waitForTimeout(150);
  revisa('17. contar la larga no toca la corta', (await llamadas(pg, 'v2_count_store_stock')).pop()?.manga === 'larga' && /Pedir 2 piezas/.test(await pg.textContent('[data-ver-pedir]')));
  await pg.click('#bodegaHoja [data-p="jer"][data-talla="L"][data-manga="larga"][data-meta="0"]'); await pg.waitForTimeout(150);
  revisa('17. "Sin reponer" deja de pedirla', !(await pg.isVisible('[data-ver-pedir]')));
  await pg.click('[data-abre="cap"]'); for (let i = 0; i < 2; i++) await pg.click('[data-p="cap"][data-delta="-1"]'); await pg.waitForTimeout(200);
  revisa('17. queda 1 gorra: avisa y propone 2', /Se está acabando 1 talla/.test(await pg.textContent('.bod-alerta')) && /Pedir 2 piezas/.test(await pg.textContent('[data-ver-pedir]')));
  const bajos = await pg.$$eval('#bodegaHoja button', bs => bs.filter(b => b.getClientRects().length && !b.matches('.v-cerrar') && b.getBoundingClientRect().height < 43.5).map(b => b.textContent.trim()));
  revisa('17. botones de 44 px o más', bajos.length === 0, bajos.join('|'));
  await pg.click('#bodegaHoja .v-cerrar'); await pg.waitForTimeout(300);
  revisa('17. la tarjeta de la portada dice Pedir 2', /Pedir 2/.test(await pg.textContent('[data-atajo="bodega"]')), await pg.textContent('[data-atajo="bodega"]'));
  await pg.click('[data-atajo="bodega"]'); await pg.waitForSelector('[data-pide]');
  await pg.click('[data-pide]'); await pg.waitForSelector('[data-pdf-wa="0"]', { timeout:4000 });
  const so = await llamadas(pg, 'v2_create_stock_orders');
  revisa('17. pide 2 gorras, con llave para no repetirse', so.length === 1 && so[0].items.length === 1 && so[0].items[0].cantidad === 2 && /^[0-9a-f-]{36}$/.test(so[0].request_id), JSON.stringify(so));
  await pg.click('[data-pdf-wa="0"]'); await pg.waitForTimeout(150);
  revisa('17. su PDF por WhatsApp', (await pg.evaluate(() => window.__compartido)) === 'Pedido-bodega-mockap.pdf', await pg.evaluate(() => window.__compartido));
  await pg.click('[data-regresa]');
  revisa('17. ya pedido no se vuelve a pedir', !(await pg.isVisible('[data-ver-pedir]')) && /2 piezas/.test(await pg.textContent('#bodegaHoja .t-envio')));
  await pg.click('[data-ver-llega]'); await pg.click('[data-baja="0"]');
  revisa('17. llegó una, falta una', /Sumar 1 · faltan 1/.test(await pg.textContent('[data-recibe]')), await pg.textContent('[data-recibe]'));
  await pg.click('[data-recibe]'); await pg.waitForTimeout(300);
  revisa('17. se suma sola a la bodega', (await llamadas(pg, 'v2_receive_stock_order'))[0]?.items?.[0]?.llegaron === 1 && /1 pieza/.test(await pg.textContent('#bodegaHoja .t-envio')));
  revisa('17. sin errores', !errs.length, errs.join(' | '));
  await pg.close();
}
{
  // 18. En el detalle: sacar de bodega, estampar y entregar.
  const { pg, errs } = await abre('/v2/pedidos/', { prod:'bodega' });
  await pg.waitForSelector('.order-row', { timeout:8000 });
  await pg.evaluate(() => { window.__estampa = true; const f = document.getElementById('statusFilter'); f.value = '@para_proveedor'; f.dispatchEvent(new Event('change')); });
  await pg.click('.order-row[data-order-id="o-nuevo"]');
  await pg.waitForSelector('[data-paso="bodega"]', { timeout:4000 });
  revisa('18. dice que ya está y qué sigue', /Ya está en bodega/.test(await pg.textContent('#orderTracker')) && /Sacar de bodega/.test(await pg.textContent('[data-paso="bodega"]')));
  revisa('18. "Ya lo tenemos" no compite', !/Ya lo tenemos/.test(await pg.textContent('#masDetalles')));
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/detalle-bodega.png` });
  await pg.click('[data-paso="bodega"]');
  await pg.waitForSelector('[data-paso="estampado"]', { timeout:4000 });
  const est = (await pg.textContent('#pasoAcciones')).replace(/\s+/g, ' ');
  const flojos = await pg.evaluate(() => {
    document.documentElement.dataset.tema = 'oscuro';
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently:true });
    const luz = v => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }).reduce((t, x, i) => t + x * [.2126, .7152, .0722][i], 0); };
    const malos = [...document.querySelectorAll('.od-donde .t-btn, #confirmWhatsApp, .od-pasos li.hecho i')].filter(e => e.getClientRects().length).filter(e => { const s = getComputedStyle(e), a = luz(s.color), b = luz(s.backgroundColor); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05) < 4.5; }).map(e => e.textContent.trim() || 'paso');
    delete document.documentElement.dataset.tema; return malos;
  });
  revisa('18. en modo oscuro los botones dorados se leen', flojos.length === 0, flojos.join('|'));
  revisa('18. dice nombre, número y prenda por estampar', /LEO ?#7 ?Jersey "Black Edition" · M · manga corta/.test(est) && /Falta estampar/.test(await pg.textContent('#orderTracker')), est);
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/detalle-estampar.png` });
  await pg.click('[data-paso="estampado"]'); await pg.waitForTimeout(400);
  revisa('18. ya estampado se guarda', (await llamadas(pg, 'v2_mark_order_stamped'))[0]?.order_id === 'o-nuevo');
  revisa('18. sin errores', !errs.length, errs.join(' | '));
  await pg.close();
}
{
  const { pg, errs } = await abre('/v2/pedidos/', { prod:'bodega' });
  await pg.waitForSelector('#tSeg [data-f="@con_proveedor"]', { timeout:8000 });
  await pg.click('#tSeg [data-f="@con_proveedor"]');
  await pg.waitForSelector('[data-llego="b1"]', { timeout:4000 });
  const barra = (await pg.textContent('#tEtapa')).replace(/\s+/g, ' ');
  revisa('16. la barra del corte de la semana sale arriba', /Esta semana · paso \d de 4/.test(barra) && await pg.isVisible('.t-semana-pasos'), barra);
  await pg.click('[data-llego="b1"]');
  await pg.waitForSelector('.rec-hoja [data-pieza="i-cap"]', { timeout:4000 });
  await pg.click('[data-pieza="i-cap"]');
  await pg.click('[data-rec="recibir"]');
  await pg.waitForSelector('.rec-hoja .envio-palomita', { timeout:4000 });
  const parts = (await llamadas(pg, 'v2_receive_production_batch_parts'))[0];
  const fin = (await pg.textContent('.rec-hoja')).replace(/\s+/g, ' ');
  revisa('16. lo que no llegó se manda como faltante y el pedido espera', JSON.stringify(parts?.missing_item_ids) === '["i-cap"]' && /Recibido por partes/.test(fin) && /1 espera lo que faltó/.test(fin) && !(await pg.$('[data-rec="avisar"]')), fin);
  if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/recibir-partes.png` });
  await pg.click('[data-rec="cerrar"]'); await pg.waitForTimeout(300);
  revisa('16. se queda en Recibir', (await pg.inputValue('#statusFilter')) === '@con_proveedor');
  revisa('sin errores de página (recibir por partes)', !errs.length, errs.join(' | '));
  await pg.close();
}

await nav.close(); srv.close();
console.log(fallos ? `Pedido por etapas humo FAILED · ${fallos} de ${corridas}` : `Pedido por etapas humo OK · ${corridas} revisiones: diagrama de cinco pasos, mandar en un toque con PDF, llegó, entregar desde la lista, regresar un paso, garantías, envíos anteriores, Pagar a Tremor y de qué Tanner es`);
process.exit(fallos ? 1 : 0);
