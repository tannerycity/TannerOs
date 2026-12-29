import { createClient } from '/v2/supabase-client.js';
import { usaFuncion } from '/v2/analitica-uso.js';
import { mensajeConfirmacion, ligaWhatsApp } from '/v2/pedido-mensajes.js';
import { abreVentas } from '/v2/pedidos/ventas.js';
import { abrirCobro, esCuentaCompartida } from '/v2/cobro/hoja.js';
import { hojaPdf, nombreDelPdf, compartePdf, descargaPdf, cargaFotos } from '/v2/produccion/pdf.js';
import { getSignedPhotoUrls } from '/v2/photo-cache.js';
import { abreEntrega, muestraRecibo } from '/v2/pedidos/entrega.js';
import { nombreDelClub } from '/v2/club.js';
import { semaforoDelCorte } from '/v2/pedidos/semaforo.js';
import { hojaProveedor, resumenDelCorte } from '/v2/produccion/hoja.js';
import { abreRecepcion } from '/v2/pedidos/recibir.js';
import { pasosDelCorte, rachaDeCortes, barraDelCorte } from '/v2/pedidos/corte.js';
import { abreBodega, leeBodega, stockDe, porPedir, sumaPiezas, renglonesDeBodega, planDeBodega, porProveedor, hojaDeProveedor, nombreConProveedor } from '/v2/pedidos/bodega.js';
const supabase=createClient('https://pacnegivzgxpanphrnwp.supabase.co','sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',{auth:{persistSession:true,autoRefreshToken:true}});
const $=id=>document.getElementById(id);let ctx=null,orders=[],envios=[],garantias=[],canPagar=false,current=null,canWrite=false,canManage=false,canCorrect=false,canViewFinance=true,metricsRun=0;const details=new Map();
/* Pedidos que llegaron por el link o el portal y nadie ha confirmado todavía
   (a3_pedidos_por_revisar). clubCfg trae el nombre del club y cómo pagar, para
   el mensaje de WhatsApp. */
let porRevisar=new Set(),clubCfg=null,parciales={};
/* El pedido por etapas (22/10/2026, h34). Presidencia: "compran + llega a
   TannerOS + validamos la info y el número + los viernes se envían al
   proveedor + nos los entrega + se entregan al cliente". Cada pestaña es una
   etapa y arriba de la lista va lo que se hace en ella: mandar el corte del
   viernes con su PDF para WhatsApp, recibirlo, entregar. */
let etapas={};
const ETAPAS=[{k:'por_validar',t:'Por validar'},{k:'por_cobrar',t:'Por cobrar'},{k:'para_proveedor',t:'Por pedir'},{k:'con_proveedor',t:'Con el proveedor'},{k:'para_entregar',t:'Para entregar'},{k:'entregado',t:'Entregados'}];
// Si la base no contestó la etapa, se calcula con lo que ya hay.
function etapaDe(o){const e=etapas[o.id]?.stage;if(e)return e;
  if(!vigente(o))return 'cerrado';if(o.status==='delivered')return 'entregado';if(o.status==='ready')return 'para_entregar';if(o.status==='in_production')return 'con_proveedor';
  if(porAtender(o))return 'por_validar';if(saldoDe(o)>0.005||!['paid','partial_payment'].includes(o.status))return 'por_cobrar';return 'para_proveedor';}
/* Cobro único: quien cobra en Taquilla cobra el pedido con la misma hoja. */
let cobraConHoja=false,otroPagador=false;
/* El tablero (a5): por pedido, de qué niño es, qué piezas lleva con talla,
   manga, nombre y número, y si el número ya se confirmó. Es lo que se ve en la
   lista sin abrir nada. */
let tablero={};const money=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:2});const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DIACRITICS_RE=new RegExp(String.fromCharCode(91)+String.fromCharCode(0x300)+'-'+String.fromCharCode(0x36f)+String.fromCharCode(93),'g');
const labels={draft:'Borrador',pending_payment:'Pendiente pago',partial_payment:'Pago parcial',paid:'Pagado',in_production:'En producción',ready:'Listo',delivered:'Entregado',cancelled:'Cancelado',refunded:'Reembolsado'};
const payerLabels={guardian:'Familia / tutor',sponsor:'Patrocinador',player:'Jugador',organization:'Club',other:'Otro'};
async function confirmAction(o={}){
  if(!window.tosConfirm)return confirm(o.message||'¿Confirmar?');
  return window.tosConfirm({kicker:o.kicker||'CONFIRMAR',title:o.title||'¿Confirmar?',message:o.message||'',confirmText:o.confirmText||'Sí, confirmar',cancelText:o.cancelText||'Cancelar',danger:!!o.danger});
}
/* Recorrido del pedido estilo e-commerce (Amazon/Mercado Libre): 4 hitos fijos.
   "Pedido" cubre captura+cobro (se marca "hecho" en cuanto ya se pagó por completo).
   cancelled/refunded rompen el recorrido y muestran una nota en su lugar. */
const TRACK_STEPS=['Pedido','Pagado','Producción','Listo'];
const TRACK_CURRENT={draft:1,pending_payment:1,partial_payment:1,paid:2,in_production:2,ready:3,delivered:4};
/* paidFull: con anticipo (plan de pago < 100%) un pedido puede llegar a producción sin
   estar 100% pagado. En ese caso el paso "Pagado" NO se marca como hecho (sería engañoso);
   se muestra como "en curso" igual que producción, para no esconder que falta cobrar. */
/* Dónde va (29/12/2026): los mismos 5 pasos de la lista, como juego.
   Presidencia: "paso 1, paso 2, paso 3, paso 4, paso 5... como en Apple". */
const DONDE=[{k:'por_validar',t:'Revisar'},{k:'por_cobrar',t:'Cobrar'},{k:'para_proveedor',t:'Pedir'},{k:'con_proveedor',t:'Recibir'},{k:'para_entregar',t:'Entregar'}];
function textoDonde(k,d){
  const debe=Number(current?.balance||0),b=etapas[d.id]?.batch;
  switch(k){
    case 'por_validar':{
      if(!porConfirmarCon(d))return ['Falta un dato','Complétalo y pasa solo al siguiente paso.'];
      if(etapas[d.id]?.cambio?.nota)return ['La familia pidió un cambio','Corrige la pieza y confírmalo.'];
      return preguntado(d.id)?['Esperando a la familia','Cuando te conteste, toca "Ya confirmó".']:['Revisar con la familia','Confirma talla, nombre y número antes de pedirlo.'];}
    case 'por_cobrar':return ['Falta cobrar',debe>0.005?`Debe ${money.format(debe)}. Al pagar pasa solo a Pedir.`:'Registra el pago para pedirlo.'];
    case 'para_proveedor':if(enBodega?.id===d.id&&enBodega.alcanza)return ['Ya está en bodega',enBodega.seEstampa?'No hay que pedirlo: sácalo, estámpalo y entrégalo.':'No hay que pedirlo: sácalo y entrégalo.'];return ['Listo para pedir','Va en el siguiente pedido al proveedor (los viernes).'];
    case 'con_proveedor':if(porEstampar.has(d.id))return ['Falta estampar','Salió de bodega. Ponle el nombre y número y pasa a Entregar.'];return ['Con el proveedor',b?`Se mandó el ${fechaCorta(b.submittedOn||b.submitted_on)}${b.folio?` · folio ${b.folio}`:''}.`:'Ya se pidió. Cuando llegue, pasa a Entregar.'];
    case 'para_entregar':return ['Ya llegó: a entregar',debe>0.005?`Cobra ${money.format(debe)} y entrégalo.`:'Avisa a la familia y entrégalo.'];
    case 'entregado':return ['Entregado',d.delivered_at?`Se entregó el ${fechaCorta(d.delivered_at)}.`:'Ya lo tiene la familia.'];
    default:return ['—',''];
  }
}
function renderTracker(status){
  const wrap=$('orderTracker');if(!wrap)return;const d=current?.order;
  if(status==='cancelled'||status==='refunded'){
    wrap.innerHTML=`<div class="order-tracker-alert ${esc(status)}">${status==='cancelled'?'Este pedido fue cancelado.':'Este pedido fue reembolsado.'}</div>`;
    return;
  }
  const o=orders.find(x=>x.id===d?.id)||d,k=o?etapaDe(o):'por_validar';
  const i=k==='entregado'?5:Math.max(0,DONDE.findIndex(x=>x.k===k));
  const [tit,sub]=textoDonde(k,d||{});
  wrap.innerHTML=`<div class="od-paso${i===5?' fin':''}"><small>${i===5?'Pedido completo':`Paso ${i+1} de 5`}</small><h2>${esc(tit)}</h2>${sub?`<p>${esc(sub)}</p>`:''}</div>
    <ol class="od-pasos" aria-label="Pasos del pedido">${DONDE.map((x,n)=>`<li class="${n<i?'hecho':n===i?'actual':''}"${n===i?' aria-current="step"':''}><i aria-hidden="true">${n<i?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>':n+1}</i><span>${esc(x.t)}</span></li>`).join('')}</ol>`;
}
/* Placeholder visual por producto: hoy no existe columna de imagen en app.products
   ni una tabla de mockups de personalización, así que usamos un ícono por categoría
   (detectada por palabras clave en la descripción, igual que la validación de readiness).
   Cuando exista una foto real (ej. products.image_url o una vista previa del jersey
   personalizado), esta función es el único lugar a cambiar: basta con regresar
   `<img src="${esc(url)}" alt="">` en vez del ícono — el resto del layout no cambia. */
const ICONS={
  jersey:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 4 4 7l2 3 2-1v10h8V9l2 1 2-3-4-3-2 2h-2L8 4Z"/></svg>',
  shorts:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 4h14l1 7-2 9h-4l-1-7-1 7H8l-2-9 1-7Z"/></svg>',
  socks:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 3h6v9l4 5v2a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-1.6L11 15H9V3Z"/></svg>',
  kit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 8h7v7H4V8Zm9 0h7v7h-7V8Z"/></svg>',
  jacket:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 3 6 5 4 20h4l1-6 1 6h4l1-6 1 6h4L18 5l-3-2-3 2-3-2Z"/></svg>',
  default:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7l8-4 8 4v10l-8 4-8-4V7Z"/><path d="M4 7l8 4 8-4M12 11v10"/></svg>'
};
function itemThumb(i){const d=(i.description||'').toLowerCase();if(/jersey|playera|uniforme/.test(d))return ICONS.jersey;if(/short|pant/.test(d))return ICONS.shorts;if(/calcet|media|sock/.test(d))return ICONS.socks;if(/conjunto|kit|combo/.test(d))return ICONS.kit;if(/chamarra|sudadera|jacket|outerwear/.test(d))return ICONS.jacket;return ICONS.default;}
/* Mismo criterio que private.order_readiness en el backend: talla siempre requerida;
   nombre y número solo si la descripción suena a jersey/uniforme/playera. */
/* Transiciones reales que valida el backend (private.command_update_order_status).
   OJO: pending_payment/partial_payment también admiten saltar a "paid" manualmente,
   pero eso casi nunca hace falta porque un cobro que cubre el saldo ya lo hace solo —
   por eso no se ofrece como botón, para no confundir a quien está cobrando. */
function primaryNextStep(status,readyOk){const map={partial_payment:readyOk?{to:'in_production',label:'Enviar a producción'}:null,paid:{to:'in_production',label:'Enviar a producción'},in_production:{to:'ready',label:'Marcar listo'},ready:{to:'delivered',label:'Marcar entregado'}};return map[status]||null;}
function secondarySkip(status,readyOk){if(status==='paid')return{to:'ready',label:'Marcar listo (sin pasar por producción)'};if(status==='partial_payment'&&readyOk)return{to:'ready',label:'Marcar listo (sin pasar por producción)'};return null;}
function dangerAction(status){if(['draft','pending_payment'].includes(status))return{to:'cancelled',label:'Cancelar pedido'};if(['partial_payment','paid','in_production','ready','delivered'].includes(status))return{to:'refunded',label:'Reembolsar pedido'};return null;}
function waLink(phone){const d=String(phone||'').replace(/\D/g,'');return d?`https://wa.me/${d}`:null;}
const WA_ICON='<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2Zm5.4 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-1.6-.1a13 13 0 0 1-1.5-.6c-2.6-1.1-4.3-3.8-4.5-4-.1-.2-1-1.4-1-2.7s.6-1.9.9-2.2c.3-.3.6-.4.8-.4h.5c.2 0 .4 0 .5.4l.8 1.9c.1.2.1.4 0 .5l-.4.5c-.1.2-.2.3-.1.5.2.3.8 1.4 1.8 2.2 1.3 1 2.3 1.3 2.6 1.5.3.1.4.1.6-.1l.6-.7c.2-.3.4-.2.6-.1l1.7.8c.2.1.4.2.4.3.1.2.1.8-.1 1.4Z"/></svg>';
function show(id){['loadingView','deniedView','view'].forEach(v=>$(v)?.classList.toggle('hidden',v!==id));}
function msg(t='',type='error'){const e=$('statusMessage');e.textContent=t;e.dataset.type=type;e.classList.toggle('hidden',!t);}function payMsg(t='',type='error'){const e=$('paymentMessage');e.textContent=t;e.dataset.type=type;e.classList.toggle('hidden',!t);}
async function rpc(n,p={}){const {data,error}=await supabase.rpc(n,p);if(error)throw error;return data;}function fmt(v){return v?new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short'}).format(new Date(v)):'—';}function fmtDate(v){return v?new Intl.DateTimeFormat('es-MX',{dateStyle:'medium'}).format(new Date(`${v}T12:00:00`)):'—';}
function readinessText(r){const miss=Array.isArray(r?.missing)?r.missing:[];return r?.ok?'Listo para producción':miss.length?miss.join(' · '):'Pendiente de validar';}
function vigente(o){return !['cancelled','refunded'].includes(o.status);}
/* Las tres puertas de Tienda, según lo que el rol puede hacer.

   Levantar un pedido escribe; Catálogo y Producción también. Quien sólo lee
   la Tienda ve las tarjetas apagadas con el motivo, en vez de toparse con un
   "Sin acceso" después de haber dado el clic. */
// Ventas de la semana (13/10/2026): sólo Presidencia (la base también lo exige).
function veVentas(){return !!ctx&&(ctx.role==='Presidencia'||!!ctx.is_owner);}
/* La bodega cargada una vez por refresco: la tarjeta de la portada y el corte la usan. */
let bodega=[],paraBodega=[],porEstampar=new Map();
const pedidoDeBodega=(prov,items)=>({batch:{id:null,folio:'BODEGA',supplierName:prov,submittedOn:new Date().toISOString(),notes:'Todo liso, sin nombre ni número.'},items:renglonesDeBodega(items)});
async function pdfsDeBodega(pedidos){
  const out=[];for(const o of pedidos||[]){const sheet=pedidoDeBodega(o.proveedor,o.items),fotos=await cargaFotos(supabase,sheet).catch(()=>({}));
    out.push({proveedor:o.proveedor,piezas:sumaPiezas(o.items),doc:await hojaPdf({sheet,orgName:ctx.organization_name,fotos}),nombre:nombreConProveedor('Pedido-bodega.pdf',o.proveedor,true)});}
  return out;
}
function verBodega(pedir=false,llega=null){abreBodega({rpc,organizationId:ctx.organization_id,canManage,principal:proveedor()||'Tremor',pedir,llega,pdfsDeBodega,comparte:compartePdf,descarga:descargaPdf,alCerrar:()=>cargaBodega().then(()=>{pintaAtajos();pintaEtapa();})});}
async function cargaBodega(){
  const [l,e,c]=await Promise.all([leeBodega(rpc,ctx.organization_id).catch(()=>[]),rpc('v2_to_stamp',{organization_id:ctx.organization_id}).catch(()=>[]),rpc('v2_stock_orders',{organization_id:ctx.organization_id}).catch(()=>[])]);
  bodega=l;paraBodega=Array.isArray(c)?c:[];porEstampar=new Map((Array.isArray(e)?e:[]).map(x=>[x.orderId,x]));
}
function verVentas(){abreVentas({rpc,organizationId:ctx.organization_id,money,alAbrirPedido:id=>{const o=orders.find(x=>x.id===id);if(o)openOrder(o);}});}
function aplicaAccesos(){
  const apaga=(el,motivo)=>{if(!el)return;el.classList.add('is-off');el.removeAttribute('href');el.title=motivo;el.setAttribute('aria-disabled','true');const sm=el.querySelector('small');if(sm)sm.textContent=motivo;};
  if(!canWrite)apaga($('newOrderAction'),'Tu rol no puede levantar pedidos');
}
/* Contabilidad sin Tienda (29/10/2026): la pantalla de Producción se fue y
   lo que Contabilidad hacía ahí (ver el dinero de cada envío y pagarle al
   proveedor) vive aquí. Sin pedidos ni familias: sólo los envíos. */
let soloDinero=false;
async function bootSoloDinero(conta){
  soloDinero=true;canPagar=!!conta.can_write;
  $('orgName').textContent=ctx.organization_name;$('roleBadge').textContent=ctx.is_owner?'Propietario':ctx.role;
  document.querySelectorAll('.tienda-tabs,#tVista,#tSeg,.t-busca,#orderList,#empty,#storeActions').forEach(el=>el.classList.add('hidden'));
  envios=await rpc('v2_production_batches',{organization_id:ctx.organization_id}).catch(()=>[])||[];
  $('tResumen').textContent=`${envios.length} ${envios.length===1?'envío':'envíos'} al proveedor`;
  const box=$('tEtapa');const vivos=envios.filter(e=>e.status!=='cancelled');
  box.innerHTML=vivos.length?ahora('azul','·','Envíos al proveedor','Toca «Dinero» para ver lo que falta pagar y registrar el pago.',vivos.map(e=>filaEnvio(e,false)).join('')).replace('Paso · de 5','Contabilidad'):nadaPorHacer('Sin envíos','Cuando la Tienda mande algo al proveedor, aparece aquí.');
  box.classList.remove('hidden');show('view');
}
async function boot(){const {data:{session}}=await supabase.auth.getSession();if(!session){location.href='/v2';return;}const rows=await rpc('v2_my_context');if(!rows?.length){$('deniedText').textContent='Sin organización.';show('deniedView');return;}ctx=rows[0];const mods=await rpc('v2_my_modules',{organization_id:ctx.organization_id});const mod=mods.find(m=>m.module_code==='commerce');if(!mod?.enabled||!mod?.can_read){const conta=mods.find(m=>m.module_code==='accounting');if(conta?.enabled&&conta?.can_read){await bootSoloDinero(conta);return;}$('deniedText').textContent='Tu rol no tiene acceso a Tienda/Pedidos.';show('deniedView');return;}canWrite=!!mod.can_write;cobraConHoja=mods.some(m=>['taquilla','billing'].includes(m.module_code)&&m.enabled&&m.can_write);canManage=canWrite&&ctx.role!=='Taquilla';canCorrect=ctx.role==='Presidencia'||!!ctx.is_owner;const contab=mods.find(m=>m.module_code==='accounting');canPagar=!!(contab?.enabled&&contab?.can_write);rpc('v2_can_pay_supplier',{organization_id:ctx.organization_id}).then(v=>{if(v&&!canPagar){canPagar=true;pintaEtapa();}}).catch(()=>{});rpc('v2_can_correct',{organization_id:ctx.organization_id}).then(v=>{canCorrect=!!v;muestraZona();}).catch(()=>{});const financeMod=mods.find(m=>m.module_code==='commerce_finance');canViewFinance=false;/* Costo y utilidad viven SÓLO en Catálogo › Costos (13/10/2026). */void financeMod;document.querySelector('.business-cockpit')?.classList.toggle('hidden',!canViewFinance);$('financeSection')?.classList.toggle('hidden',!canViewFinance);$('statusSection')?.classList.toggle('hidden',!canManage);aplicaAccesos();$('orgName').textContent=ctx.organization_name;$('roleBadge').textContent=ctx.is_owner?'Propietario':ctx.role;clubCfg=await rpc('v2_club_config',{organization_id:ctx.organization_id}).catch(()=>null);await load();show('view');abrePedidoDeLiga();
  // El botón + de abajo: lo de la Tienda primero (13/10/2026).
  /* El + corto (11/11/2026): lo de cada paso ya está arriba, en Pendientes. */
  window.tosAccionesDePantalla=[canWrite?{label:'Nuevo pedido',sub:'Levantarlo en el mostrador',icon:'bag',href:'/captura/'}:null,canManage?{label:'PDF para el proveedor',sub:'Descargarlo o mandarlo por WhatsApp',icon:'list',run:pdfProveedor}:null,veVentas()?{label:'Ventas de la semana',sub:'Vendido, cobrado y lo que más sale',icon:'chart',run:verVentas}:null].filter(Boolean);
  window.dispatchEvent(new Event('tos:acciones'));}
/* El aviso de "Pedido nuevo" (campana y push) trae ?pedido=<id>: se abre directo. */
/* El encabezado de Tienda con la imagen de marca del club (11/11/2026): la
   misma portada que ven las familias. */
import('/v2/branding.js').then(({brandingAssetUrl})=>{const pinta=b=>{const u=brandingAssetUrl(b?.assets?.splash),h=document.querySelector('.t-hero');if(u&&h){h.style.setProperty('--t-splash',`url("${u}")`);h.classList.add('con-foto');}};if(window.__tosBranding)pinta(window.__tosBranding);window.addEventListener('tanneros:branding',e=>pinta(e.detail));}).catch(()=>{});
function abrePedidoDeLiga(){const id=new URLSearchParams(location.search).get('pedido');/* El QR del recibo trae el folio (11/11/2026). */const o=id&&orders.find(x=>x.id===id||x.folio===id);if(o)openOrder(o);}
async function load(){const [lista,revisar,tab,pipe,env,gar]=await Promise.all([rpc('v2_orders',{organization_id:ctx.organization_id,status_filter:null}),rpc('v2_orders_to_review',{organization_id:ctx.organization_id}).catch(()=>[]),rpc('v2_orders_board',{organization_id:ctx.organization_id}).catch(()=>({})),rpc('v2_orders_pipeline',{organization_id:ctx.organization_id}).catch(()=>({})),rpc('v2_production_batches',{organization_id:ctx.organization_id}).catch(()=>[]),rpc('v2_warranties',{organization_id:ctx.organization_id,status_filter:null}).catch(()=>[])]);orders=lista||[];envios=Array.isArray(env)?env:[];garantias=Array.isArray(gar)?gar:[];etapas=(pipe&&typeof pipe==='object')?pipe:{};tablero=(tab&&typeof tab==='object')?tab:{};porRevisar=new Set(Array.isArray(revisar)?revisar:[]);parciales=await rpc('v2_pending_deliveries',{organization_id:ctx.organization_id}).catch(()=>({}))||{};await cargaBodega();if(!vistaLista){vistaLista=true;vista=vistaInicial();}eligeEtapaInicial();render();renderKpis();renderReviewBanner();loadBusinessMetrics();}
/* Los filtros de arriba (segmentos tipo iOS). Cada uno trae su cuenta: los
   números que antes vivían en tarjetas aparte ahora dicen a dónde ir. */
// "Por cobrar" es Quién me debe: una tarjeta por familia con su WhatsApp.
const SEGMENTOS=[...ETAPAS.map(e=>e.k==='por_cobrar'?{f:'__cobrar',t:e.t}:{f:'@'+e.k,t:e.t}),{f:'',t:'Todos'}];
function porAtender(o){return vigente(o)&&(porRevisar.has(o.id)||numeroPorConfirmar(o));}
function cuentaDe(f){const v=orders.filter(vigente);if(f.startsWith('@'))return v.filter(o=>etapaDe(o)===f.slice(1)).length;if(f==='__atender')return v.filter(porAtender).length;if(f==='__cobrar')return v.filter(o=>saldoDe(o)>0.005).length;if(!f)return v.length;return v.filter(o=>o.status===f).length;}
/* Tienda fácil (29/10/2026). Presidencia: "Zul no sabe qué es el corte ni
   los lotes". Y luego: "menos clics, que cualquiera lo entienda... estilo
   Apple, toda la complejidad detrás, los botones por delante... como un
   diagrama". El flujo es un diagrama de cinco pasos con verbo (lo que tú
   haces), unidos por una línea; abajo, una tarjeta con UN botón grande para
   el paso que toca. Sin "corte" ni "lote": el nombre del proveedor (el último
   que se usó) y palabras de todos los días. */
const proveedor=()=>{try{return localStorage.getItem('tos-proveedor')||'';}catch{return '';}};
const piezasDe=lista=>lista.reduce((n,o)=>n+Number(o.item_count||0),0);
const garEn=st=>garantias.filter(g=>g.status===st);
const EXTRA={'@para_proveedor':'opened','@con_proveedor':'in_replacement','@para_entregar':'ready'};
const cuentaPaso=f=>cuentaDe(f)+(EXTRA[f]?garEn(EXTRA[f]).length:0);
const PASOS=[{f:'@por_validar',t:'Revisar'},{f:'__cobrar',t:'Cobrar'},{f:'@para_proveedor',t:'Por pedir'},{f:'@con_proveedor',t:'Recibir'},{f:'@para_entregar',t:'Entregar'}];
/* Todos en una lista (01/11/2026). Pedido de la tienda: "quiero ver todos
   los pedidos en un solo lugar... está padre la división para saber cuál es
   el lugar de cada uno, pero también en una sola lista para que no se me vaya
   ninguno". Dos vistas a un toque: Todos (una lista agrupada por paso, cada
   pedido dice dónde va y si ya se tardó) y Por paso (la de siempre). Se
   recuerda la última que usaste; la primera vez abre en Todos para quien
   sea (Zul lleva la tienda y así lo pidió). Cancelados y reembolsados no estorban: van en su
   propio filtro. */
const VISTA_KEY='tos-pedidos-vista';
let vista='pasos',vistaLista=false,todosF='vivos';
function vistaInicial(){const q=new URLSearchParams(location.search);if(q.get('paso')||q.get('pedido'))return 'pasos';let g='';try{g=localStorage.getItem(VISTA_KEY)||'';}catch{}if(g==='todos'||g==='pasos')return g;return 'todos';}
function ponVista(v,guarda=true){vista=v==='todos'?'todos':'pasos';if(guarda){try{localStorage.setItem(VISTA_KEY,vista);}catch{}}}
// max: días en el paso a partir de los cuales el pedido se marca atrasado.
const GRUPOS=[{k:'por_validar',t:'Revisar',c:'naranja'},{k:'por_cobrar',t:'Cobrar',c:'rojo',max:7},{k:'para_proveedor',t:'Por pedir',c:'verde'},{k:'con_proveedor',t:'Recibir',c:'azul',max:14},{k:'para_entregar',t:'Entregar',c:'oro',max:3},{k:'entregado',t:'Entregados',c:'gris'}];
const PASO_DE={por_validar:'@por_validar',por_cobrar:'__cobrar',para_proveedor:'@para_proveedor',con_proveedor:'@con_proveedor',para_entregar:'@para_entregar',entregado:'@entregado'};
const FILTROS_TODOS=[['vivos','Vivos'],['entregados','Entregados'],['cancelados','Cancelados']];
const grupoDe=o=>vigente(o)?etapaDe(o):'cerrado';
function enTodos(o,f){const k=grupoDe(o);if(f==='cancelados')return k==='cerrado';if(f==='entregados')return k==='entregado';return k!=='cerrado'&&k!=='entregado';}
const cuentaTodos=f=>orders.filter(o=>enTodos(o,f)).length;
/* Desde cuándo está en su paso: con el proveedor desde que se mandó; por
   entregar desde que llegó; lo demás desde que se levantó. Sin fecha segura
   no se marca atraso (mejor callar que asustar de más). */
function desdeDe(o,k){const b=etapas[o.id]?.batch;if(k==='con_proveedor')return b?.submittedOn||null;if(k==='para_entregar'){const e=b?.id?envios.find(x=>x.id===b.id):null;return e?.received_at||null;}return o.created_at||null;}
function diasDesde(v){if(!v)return null;const t=new Date(String(v).length<=10?`${v}T12:00:00`:v).getTime();return Number.isFinite(t)?Math.max(0,Math.floor((Date.now()-t)/864e5)):null;}
function atrasoDe(o,k){const g=GRUPOS.find(x=>x.k===k);if(!g?.max||!vigente(o))return null;const d=diasDesde(desdeDe(o,k));return d!=null&&d>g.max?d:null;}
const RELOJ='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
// Dónde va: la etiqueta del paso y cinco puntos (los hechos, el actual).
function dondeVa(o,k){const i=GRUPOS.findIndex(g=>g.k===k),g=GRUPOS[i];
  if(!g)return `<div class="t-donde"><span class="t-etq gris">${o.status==='refunded'?'Reembolsado':'Cancelado'}</span></div>`;
  const fin=k==='entregado',puntos=PASOS.map((p,j)=>`<i class="${fin||j<i?'hecho':j===i?'aqui':''}"></i>`).join(''),d=atrasoDe(o,k);
  return `<div class="t-donde"><span class="t-etq ${g.c}">${fin?'Entregado':g.t}</span><span class="t-puntos" role="img" aria-label="${fin?'Entregado':`Paso ${i+1} de 5`}">${puntos}</span>${d!=null?`<span class="t-tarde" title="Lleva ${d} días en este paso">${RELOJ}Atrasado · ${d} días</span>`:''}</div>`;}
function renderTodos(){const box=$('tEtapa');if(box){box.innerHTML='';box.classList.add('hidden');}
  const q=busqueda(),rows=orders.filter(o=>enTodos(o,todosF)&&coincide(o,q)),list=$('orderList');list.innerHTML='';
  $('empty').textContent=q?'Ningún pedido coincide con la búsqueda.':todosF==='cancelados'?'No hay pedidos cancelados.':todosF==='entregados'?'Aún no hay pedidos entregados.':'No hay pedidos vivos.';
  $('empty').classList.toggle('hidden',rows.length>0);
  const grupos=todosF==='cancelados'?[{k:'cerrado',t:'Cancelados y reembolsados',c:'gris'}]:todosF==='entregados'?GRUPOS.filter(g=>g.k==='entregado'):GRUPOS.filter(g=>g.k!=='entregado');
  // Si la base contesta una etapa que no conocemos, el pedido no se pierde: va al final.
  const conocidos=new Set(grupos.map(g=>g.k)),otros=rows.filter(o=>!conocidos.has(grupoDe(o)));
  const fecha=(o,k)=>{const v=desdeDe(o,k)||o.created_at;const t=v?new Date(String(v).length<=10?`${v}T12:00:00`:v).getTime():0;return Number.isFinite(t)?t:0;};
  [...grupos,...(otros.length?[{k:'__otros',t:'Otros',c:'gris'}]:[])].forEach(g=>{
    const de=g.k==='__otros'?otros:rows.filter(o=>grupoDe(o)===g.k);if(!de.length)return;
    // Lo más viejo arriba (lo que más urge); entregados y cancelados, lo más reciente arriba.
    const reciente=g.k==='entregado'||g.k==='cerrado';
    de.sort((a,b)=>reciente?(new Date(b.delivered_at||b.created_at)-new Date(a.delivered_at||a.created_at)):(fecha(a,g.k)-fecha(b,g.k)));
    const tarde=de.filter(o=>atrasoDe(o,g.k)!=null).length,caja=document.createElement('section');
    caja.className='t-grupo-caja';caja.dataset.grupo=g.k;caja.setAttribute('aria-label',`${g.t}: ${de.length}`);
    caja.innerHTML=`<header class="t-grupo ${g.c}"><h3>${esc(g.t)} <i>${de.length}</i></h3>${tarde?`<span class="t-tarde">${RELOJ}${tarde} ${tarde===1?'atrasado':'atrasados'}</span>`:''}${PASO_DE[g.k]&&g.k!=='entregado'?`<button type="button" class="t-link-mini" data-ir-paso="${PASO_DE[g.k]}">Ir al paso</button>`:''}</header>`;
    de.forEach(o=>caja.append(filaPedido(o,g.k==='__otros'?'':dondeVa(o,g.k))));list.append(caja);});
  cargaSugerencias(rows);}
/* ¿Qué toca hoy? (11/11/2026). Antes había tres controles que hacían lo
   mismo (Todos/Por paso, Vivos/Entregados/Cancelados y el diagrama de
   pasos) más las tarjetas de Pendientes. Ahora es uno solo: cinco tarjetas,
   una por paso, con cuántos hay. Tocar una enseña ese paso; tocarla otra vez
   (o "Todos los pedidos") regresa a todo lo que está en curso. Entregados y
   cancelados van como historial, abajo. */
const AYUDA_PASO={'@por_validar':'Confirmar con la familia','__cobrar':'Falta que paguen','@para_proveedor':'Mandar al proveedor','@con_proveedor':'Ya los pidió el club','@para_entregar':'Avisar y entregar'};
function renderReviewBanner(){const seg=$('tSeg');if(!seg)return;const actual=vista==='pasos'?$('statusFilter').value:null;seg.className='t-hoy';
  const tv=$('tVista');if(tv){tv.innerHTML='';tv.classList.add('hidden');}
  $('statusFilter').classList.add('hidden');
  seg.setAttribute('role','group');seg.setAttribute('aria-label','Qué toca hoy');
  const enPaso=vista==='pasos'&&!!actual,enHist=vista==='todos'&&todosF!=='vivos';
  const titulo=enPaso||enHist?`<button type="button" class="t-volver" data-todos-f="vivos">‹ Todos los pedidos</button>`:'<h2>¿Qué toca hoy?</h2>';
  seg.innerHTML=`<div class="t-hoy-cab">${titulo}<span>${cuentaTodos('vivos')} en curso</span></div>`
    +`<ol class="t-pasos">${PASOS.map(p=>{const n=cuentaPaso(p.f),on=actual===p.f;return `<li><button type="button" data-f="${p.f}" aria-pressed="${on}" class="t-paso${on?' activo':''}${n?' con':''}"><i>${n}</i><b>${p.t}</b><small>${n?AYUDA_PASO[p.f]:'Al día'}</small></button></li>`;}).join('')}</ol>`
    +`<div class="t-hist"><span>Historial</span>${FILTROS_TODOS.filter(([f])=>f!=='vivos').map(([f,t])=>`<button type="button" data-todos-f="${f}" aria-pressed="${vista==='todos'&&todosF===f}" class="${vista==='todos'&&todosF===f?'activo':''}">${t} <i>${cuentaTodos(f)}</i></button>`).join('')}${actual==='@entregado'?'<button type="button" class="activo" data-f="@entregado">Entregados</button>':''}</div>`;
  const sub=$('tResumen');if(sub){const v=orders.filter(vigente).length;sub.textContent=`${v} ${v===1?'pedido en curso':'pedidos en curso'}${PASOS.every(p=>!cuentaPaso(p.f))?' · todo al día':''}`;}
  pintaAtajos();}
/* Tarjetas arriba de Pedidos (11/11/2026). Presidencia: "no se ve lo del PDF
   porque está muy grande lo que hay en el +... debería haber otro botón...
   botones tipo tarjeta". Lo que más se usa, a la vista: el PDF del
   proveedor, lo que falta revisar, lo que ya se puede pedir y levantar un
   pedido nuevo. */
function pintaAtajos(){
  const box=$('tAtajos');if(!box)return;
  /* Ventas (11/11/2026). Presidencia: "el botón de Ventas no sé para qué es".
     Ahora es una tarjeta que lo dice: cuánto vendimos esta semana. */
  const ICO_VENTAS='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19V5M4 19h16M8 15l3-3 3 2 5-6"/></svg>';
  const ventas=veVentas()?`<button type="button" class="t-atajo-pdf t-atajo-ventas" data-atajo="ventas" id="ventasAction"><span class="t-atajo-ico">${ICO_VENTAS}</span><span class="t-atajo-txt"><b>¿Cuánto vendimos esta semana?</b><small>Vendido, cobrado y lo que más sale</small></span><span class="t-atajo-cta">Ver</span></button>`:'';
  /* Bodega (24/12/2026): contar lo que hay y quién hace cada producto. */
  const ICO_BOD='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l9-5 9 5v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M8 20v-6h8v6M8 14h8"/></svg>';
  const pocas=porPedir(bodega),nPedir=canManage?sumaPiezas(pocas):0;
  const tBodega=`<button type="button" class="t-atajo-pdf t-atajo-bodega${nPedir?' urge':''}" data-atajo="bodega"${nPedir?' data-pedir-bodega':''}><span class="t-atajo-ico">${ICO_BOD}</span><span class="t-atajo-txt"><b>Bodega</b><small>${nPedir?`${pocas.length===1?'1 talla se está acabando':`${pocas.length} tallas se están acabando`}`:'Lo que hay por talla y quién hace cada producto'}</small></span><span class="t-atajo-cta">${nPedir?`Pedir ${nPedir}`:'Abrir'}</span></button>`;
  if(!canManage){box.innerHTML=ventas+tBodega;box.classList.remove('hidden');return;}
  const ped=cuentaDe('@para_proveedor');
  const ultimo=envios.filter(e=>e.batch_type==='orders'&&e.status!=='cancelled').sort((a,b)=>String(b.submitted_on||b.created_at||'').localeCompare(String(a.submitted_on||a.created_at||'')))[0];
  const ICO_PDF='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 11v6M9.5 14.5 12 17l2.5-2.5"/></svg>';
  box.classList.remove('hidden');
  /* Recordatorio del corte (11/11/2026): jueves y viernes la tarjeta lo dice. */
  const dia=new Date(new Date().toLocaleString('en-US',{timeZone:'America/Mexico_City'})).getDay();
  const corte=ped&&(dia===4||dia===5)?`<em class="t-corte-hoy">${dia===5?'Hoy es el corte':'Mañana es el corte'}</em>`:'';
  box.innerHTML=`<button type="button" class="t-atajo-pdf" data-atajo="pdf"><span class="t-atajo-ico">${ICO_PDF}</span><span class="t-atajo-txt"><b>PDF para el proveedor${corte}</b><small>${esc(ped?`${ped} ${ped===1?'pedido listo':'pedidos listos'} · tabla por diseño`:ultimo?`Último corte ${ultimo.folio||''}`.trim():'Cuando haya pedidos por pedir')}</small></span><span class="t-atajo-cta">Descargar</span></button>${ventas}${tBodega}`;
}
$('tAtajos')?.addEventListener('click',e=>{
  if(e.target.closest('[data-atajo="ventas"]')){verVentas();return;}
  if(e.target.closest('[data-atajo="bodega"]')){verBodega(!!e.target.closest('[data-pedir-bodega]'));return;}
  const pdf=e.target.closest('[data-atajo="pdf"]');if(!pdf)return;
  pdf.disabled=true;Promise.resolve(pdfProveedor()).finally(()=>{pdf.disabled=false;});
});

const busqueda=()=>$('orderSearch').value.trim().normalize('NFD').replace(DIACRITICS_RE,'').toLowerCase();
function coincide(o,q){return !q||`${o.folio||''} ${o.customer_name||''} ${o.customer_phone||''} ${o.customer_email||''} ${tablero[o.id]?.playerName||''} ${tablero[o.id]?.attendedName||''} ${(tablero[o.id]?.items||[]).map(i=>i.nombre||'').join(' ')}`.normalize('NFD').replace(DIACRITICS_RE,'').toLowerCase().includes(q);}
function filteredOrders(){const status=$('statusFilter').value,q=busqueda();const pasa=o=>{if(status.startsWith('@'))return etapaDe(o)===status.slice(1);if(status==='__review')return porRevisar.has(o.id);if(status==='__numero')return numeroPorConfirmar(o)&&vigente(o);if(status==='__atender')return porAtender(o);if(status==='__cobrar')return vigente(o)&&saldoDe(o)>0.005;return !status||o.status===status;};return orders.filter(o=>pasa(o)&&coincide(o,q));}
function renderKpis(){const rows=orders.filter(vigente);const pon=(id,n)=>{const e=$(id);if(e)e.textContent=n;};pon('kpiOrders',rows.length);pon('kpiPending',rows.filter(o=>['pending_payment','partial_payment'].includes(o.status)).length);pon('kpiProduction',rows.filter(o=>o.status==='in_production').length);pon('kpiReady',rows.filter(o=>o.status==='ready').length);}
const esJersey=d=>/jersey|playera|uniforme/i.test(d||'');
const itemsDe=o=>tablero[o.id]?.items||[];
const iniciales=n=>String(n||'').split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?';
/* Cómo llegó el pedido y quién del club lo atendió, en palabras. */
const ORIGEN={public_form:'Compró en línea',portal_familias:'Compró desde su portal',internal_capture:'Se levantó en el club',legacy_import:'Del sistema anterior'};
function quienAtendio(t){const como=ORIGEN[t?.source]||'';const quien=t?.attendedName;if(t?.source==='internal_capture')return quien?`Lo levantó ${quien}`:como;return [como,quien?`atendió ${quien}`:null].filter(Boolean).join(' · ');}
/* Los números que pidió el pedido, sin repetir. */
function numerosDe(o){return [...new Set((tablero[o.id]?.items||[]).map(i=>String(i.numero||'').trim()).filter(Boolean))];}
function numeroPorConfirmar(o){return numerosDe(o).length>0&&!tablero[o.id]?.numberConfirmed;}
/* Una pieza en una línea: "Jersey · T8 · LEO #10" y la manga como etiqueta. */
function lineaDePieza(i){const partes=[i.talla?`Talla ${i.talla}`:null,[i.nombre,i.numero?`#${i.numero}`:null].filter(Boolean).join(' ')||null].filter(Boolean);const manga=i.manga?`<em class="t-manga ${i.manga==='larga'?'larga':''}">Manga ${esc(i.manga)}</em>`:esJersey(i.description)?'<em class="t-manga falta">Manga sin definir</em>':'';return `<li><span><b>${Number(i.quantity||1)>1?`${Number(i.quantity)}× `:''}${esc(i.description||'Pieza')}</b>${partes.length?` · ${esc(partes.join(' · '))}`:''}</span>${manga}${i.obs?`<small class="t-obs">${esc(i.obs)}</small>`:''}</li>`;}
function barraNumero(o){
  const nums=numerosDe(o);if(!nums.length||!vigente(o))return '';
  const conf=tablero[o.id]?.numberConfirmed,txt=nums.map(n=>`#${n}`).join(', ');
  if(conf)return `<div class="order-num ok"><span>Número ${esc(txt)} confirmado</span>${canWrite?`<button type="button" class="t-link" data-num-deshacer="${esc(o.id)}">Deshacer</button>`:''}</div>`;
  return `<div class="order-num pendiente"><span>Número ${esc(txt)} por confirmar</span>${canWrite?`<button type="button" class="t-pill-btn" data-num-confirma="${esc(o.id)}">Confirmar número</button>`:''}</div>`;
}
/* Confirmado con la familia (h59, 03/11/2026). Zul: "que se le pueda poner
   que ya está confirmado por las personas en el grupo o en persona... y pueda
   ver si ya está confirmado o no para hacer mi pedido". Confirmar es una sola
   acción: confirma talla, nombre, número y manga, y da el pedido por
   revisado. Confirmado pasa a Por pedir, pagado o no (Presidencia,
   02/11/2026); no se entrega hasta que pague. Si después se cambia una pieza,
   hay que volver a confirmar. Mientras la base no conteste "confirmado", todo
   sigue como antes (número por confirmar). */
const ABIERTOS=['draft','pending_payment','partial_payment','paid'];
const COMO={grupo:'por WhatsApp',persona:'en persona',familia:'por la familia'};
/* La familia confirma en un toque (11/11/2026, h87): el mensaje para
   confirmar lleva la liga única del pedido. Se pide al abrir la hoja o el
   pedido para que el WhatsApp salga en el mismo toque (el teléfono no deja
   abrir ventanas después de esperar a la base). Sin h87, el mensaje va sin
   liga, como antes. */
const ligasConf={};
function pideLigaConf(id){if(!canWrite||!id||id in ligasConf)return;ligasConf[id]=null;rpc('v2_order_confirm_link',{organization_id:ctx.organization_id,order_id:id}).then(r=>{if(r?.token)ligasConf[id]=`${location.origin}/tienda/#/confirma/${r.token}`;}).catch(()=>{});}
const conLigaConf=(texto,id)=>`${ligasConf[id]?`${texto}\n\nConfírmalo aquí con un toque (o dinos qué cambiar):\n${ligasConf[id]}`:texto}\n\nSigue tu pedido aquí: ${ligaRastreo(id)}`;
const hayConfirmacion=()=>Object.values(etapas).some(e=>e&&typeof e==='object'&&'confirmado' in e);
const confDe=o=>etapas[o.id]?.confirmado||null;
const diaConf=v=>{const t=v?new Date(v):null;return t&&Number.isFinite(t.getTime())?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short'}).format(t):'';};
function barraConfirma(o){
  if(!hayConfirmacion())return barraNumero(o);
  if(!vigente(o)||!ABIERTOS.includes(o.status))return '';
  const c=confDe(o);
  const cambio=etapas[o.id]?.cambio;
  if(cambio?.nota)return `<div class="order-num pendiente cambio"><span>La familia pidió un cambio: «${esc(String(cambio.nota).slice(0,120))}»</span>${canWrite?`<button type="button" class="t-pill-btn" data-confirma-pedido="${esc(o.id)}">Ya quedó</button>`:''}</div>`;
  if(c?.vigente)return `<div class="order-num ok"><span>Confirmado ${esc(COMO[c.via]||'')}${c.at?` · ${esc(diaConf(c.at))}`:''}</span>${canWrite?`<button type="button" class="t-link" data-desconfirma="${esc(o.id)}">Quitar</button>`:''}</div>`;
  return `<div class="order-num pendiente"><span>${c?'Cambió el pedido: confírmalo otra vez':'Falta confirmar con la familia'}</span>${canWrite?`<button type="button" class="t-pill-btn" data-confirma-pedido="${esc(o.id)}">Confirmar</button>`:''}</div>`;
}
let antesDeConf='';
function cierraConfirmar(){if(!$('confHoja'))return;$('confHoja').remove();$('confFondo')?.remove();document.body.style.overflow=antesDeConf;}
function abreConfirmar(o){pideLigaConf(o.id);
  cierraConfirmar();
  const t=tablero[o.id]||{},items=t.items||[],quien=t.playerName||o.customer_name||'Sin nombre',debe=saldoDe(o);
  antesDeConf=document.body.style.overflow;
  document.body.insertAdjacentHTML('beforeend',`<div id="confFondo" class="pres-backdrop conf-fondo"></div><section id="confHoja" class="pres-sheet envio-hoja conf-hoja" role="dialog" aria-modal="true" aria-labelledby="confTitulo">
    <div class="pres-head"><div><h2 id="confTitulo">¿Ya lo confirmó la familia?</h2><p>${esc(quien)}${o.folio?` · ${esc(o.folio)}`:''}</p></div><button type="button" class="pres-close" data-conf-cierra aria-label="Cerrar">×</button></div>
    <p class="conf-ayuda">Revisa con ellos talla, nombre, número y manga: así se le pide al proveedor.</p>
    ${o.customer_phone?`<button type="button" class="envio-btn conf-wa" data-conf-wa>Mandar mensaje para confirmar</button>`:'<p class="conf-ayuda">Sin teléfono de la familia: confírmalo en persona.</p>'}
    ${items.length?`<ul class="order-items conf-piezas">${items.map(lineaDePieza).join('')}</ul>`:''}
    <p class="conf-pago">${debe>0.005?`<span class="t-pago debe">Debe ${money.format(debe)}</span> Se puede pedir; se entrega hasta que pague.`:'<span class="t-pago ok">Pagado</span>'}</p>
    <div class="conf-como"><button type="button" class="envio-btn" data-conf-via="grupo">Sí, por WhatsApp</button><button type="button" class="envio-btn" data-conf-via="persona">Sí, en persona</button></div>
    <div class="pres-error hidden" role="alert" id="confError"></div>
    <button type="button" class="envio-link" data-conf-cierra>Todavía no</button></section>`);
  document.body.style.overflow='hidden';
  $('confFondo').addEventListener('click',cierraConfirmar);
  $('confHoja').addEventListener('keydown',e=>{if(e.key==='Escape')cierraConfirmar();});
  $('confHoja').addEventListener('click',async e=>{
    if(e.target.closest('[data-conf-cierra]')){cierraConfirmar();return;}
    /* El mensaje ya armado (11/11/2026). Presidencia: "cuando le ponga a
       confirmar con la familia, ya tenga el mensaje predeterminado con sus
       datos del pedido". Piezas, talla, nombre, número, manga, total y cómo
       pagar; abre WhatsApp con la familia. No confirma solo: eso lo dice la
       familia y se marca con "Sí, por WhatsApp" o "Sí, en persona". */
    if(e.target.closest('[data-conf-wa]')){
      const piezas=items.map(i=>({description:i.description,quantity:i.quantity,attributes:{talla:i.talla,nombrePers:i.nombre,numero:i.numero,manga:i.manga}}));
      const texto=conLigaConf(mensajeConfirmacion({order:o,items:piezas,info:clubCfg?.paymentInstructions,club:clubCfg?.name||ctx.organization_name||'el club',yo:ctx.display_name}),o.id);
      const url=ligaWhatsApp(o.customer_phone,texto);if(url)window.open(url,'_blank','noopener');
      return;
    }
    const b=e.target.closest('[data-conf-via]');if(!b)return;
    const botones=[...$('confHoja').querySelectorAll('[data-conf-via]')];botones.forEach(x=>x.disabled=true);
    try{
      await rpc('v2_confirm_order',{organization_id:ctx.organization_id,order_id:o.id,via:b.dataset.confVia});
      anotaPreg(o.id,false);cierraConfirmar();
      if(current?.order?.id===o.id)await refreshCurrent(o.id);else await load();
      msg(`Confirmado ${COMO[b.dataset.confVia]}: ${quien} ya está en Por pedir.`,'success');
    }catch(err){botones.forEach(x=>x.disabled=false);const box=$('confError');if(box){box.textContent=err.message||'No se pudo confirmar.';box.classList.remove('hidden');}}
  });
  $('confHoja').querySelector('[data-conf-via]')?.focus();
}
async function quitaConfirmacion(o,btn){
  const ok=await confirmAction({kicker:'CONFIRMACIÓN',title:'¿Quitar la confirmación?',message:'El pedido regresa a Revisar y no se pide hasta confirmarlo otra vez.',confirmText:'Sí, quitar',danger:true});
  if(!ok)return;btn.disabled=true;
  try{await rpc('v2_confirm_order',{organization_id:ctx.organization_id,order_id:o.id,via:null});
    if(current?.order?.id===o.id)await refreshCurrent(o.id);else await load();msg('Se quitó la confirmación.','success');}
  catch(e){btn.disabled=false;msg(e.message||'No se pudo quitar la confirmación.');}
}
// Antes que el clic de la fila (que abre el pedido): por eso en captura.
document.addEventListener('click',e=>{
  const c=e.target.closest?.('[data-confirma-pedido],[data-desconfirma]');if(!c)return;
  e.preventDefault();e.stopPropagation();
  const id=c.dataset.confirmaPedido||c.dataset.desconfirma,o=orders.find(x=>x.id===id);if(!o)return;
  if(c.dataset.confirmaPedido)abreConfirmar(o);else{cierraMas(false);quitaConfirmacion(o,c);}
},true);
/* El PDF antes de mandar (borrador): lo mismo que recibirá el proveedor,
   para revisarlo con calma. No crea el envío ni mueve ningún pedido. */
async function verBorrador(btn){
  const lista=orders.filter(o=>vigente(o)&&etapaDe(o)==='para_proveedor');if(!lista.length)return;
  btn=btn||{disabled:false,textContent:''};
  const txt=btn.textContent;btn.disabled=true;btn.textContent='Armando el PDF…';
  try{
    const sheet=await rpc('v2_orders_sheet',{organization_id:ctx.organization_id,order_ids:lista.map(o=>o.id)});
    const prov=($('heroProv')?.value||proveedor()).trim();if(sheet?.batch)sheet.batch.supplierName=prov||null;
    const fotos=await cargaFotos(supabase,sheet).catch(()=>({}));
    const grupos=porProveedor(sheet?.items||[],prov||'Tremor'),varios=grupos.length>1;if(!grupos.length)grupos.push({proveedor:prov,items:sheet?.items||[],piezas:0});
    for(const [i,g] of grupos.entries()){
      const doc=await hojaPdf({sheet:hojaDeProveedor(sheet,g),orgName:ctx.organization_name,fotos});
      await hojaDelPdf({doc,nombre:nombreConProveedor(`Pedido-proveedor-${new Date().toISOString().slice(0,10)}.pdf`,g.proveedor,varios),texto:`Pedido al proveedor · ${g.proveedor} · ${ctx.organization_name||''}`,kicker:'PDF PARA EL PROVEEDOR',title:varios?`PDF de ${g.proveedor} (${i+1} de ${grupos.length})`:'El PDF está listo',message:`${varios?`${g.piezas} ${g.piezas===1?'pieza':'piezas'} de ${g.proveedor}`:`${lista.length} ${lista.length===1?'pedido':'pedidos'} · ${piezasDe(lista)} ${piezasDe(lista)===1?'pieza':'piezas'}`}. Todavía no se manda nada: cuando esté bien, toca «Mandar».`});
    }
  }catch(e){await window.tosAlert({kicker:'PDF',title:'No se pudo armar el PDF',message:e.message||String(e)});}
  finally{btn.disabled=false;btn.textContent=txt;}
}
function render(){if(vista==='todos'){renderTodos();return;}pintaEtapa();const rows=filteredOrders(),list=$('orderList');list.innerHTML='';$('empty').textContent='No hay pedidos aquí.';if($('statusFilter').value==='__cobrar'){renderDeudores(rows);return;}$('empty').classList.toggle('hidden',rows.length>0);rows.forEach(o=>list.append(filaPedido(o)));cargaSugerencias(rows);}
function filaPedido(o,donde=''){const d=details.get(o.id),balance=d?Number(d.balance||0):null,t=tablero[o.id]||{},items=t.items||[],quien=t.playerName||o.customer_name||'Sin nombre',b=document.createElement('article');b.dataset.orderId=o.id;b.className='order-row'+(vigente(o)?'':' apagado');b.tabIndex=0;b.setAttribute('role','button');b.setAttribute('aria-label',`Abrir pedido ${o.folio||''} de ${quien}`);
    const atendio=quienAtendio(t);
    const saldo=Math.max(0,Number(o.total||0)-Number(o.paid_amount||0));b.innerHTML=`<span class="t-avatar" aria-hidden="true">${esc(iniciales(quien))}</span><div class="order-main">${donde}<div class="order-who"><strong>${esc(quien)}</strong>${t.playerName&&(t.playerCategory||t.playerJersey)?`<span>${esc([t.playerCategory,t.playerJersey?`dorsal #${t.playerJersey}`:null].filter(Boolean).join(' · '))}</span>`:''}</div><span class="order-pidio">${t.playerName?`Pidió ${esc(o.customer_name||'—')}`:esc(o.folio||'')}${atendio?` · ${esc(atendio)}`:''}</span>${items.length?`<ul class="order-items">${items.slice(0,4).map(lineaDePieza).join('')}${items.length>4?`<li class="mas">+${items.length-4} ${items.length-4===1?'pieza':'piezas'} más</li>`:''}</ul>`:`<small>${Number(o.item_count||0)} ${Number(o.item_count||0)===1?'pieza':'piezas'}</small>`}${t.notes?`<p class="t-nota"><b>Nota</b>${esc(t.notes)}</p>`:''}<span class="t-meta">${t.playerName?`${esc(o.folio||'')} · `:''}${fmt(o.created_at)}${saldo>0.005&&vigente(o)?` · saldo ${money.format(saldo)}`:''}</span></div><div class="order-right">${porRevisar.has(o.id)?'<span class="order-review-tag">Por revisar</span>':''}<b>${money.format(Number(o.total||0))}</b>${vigente(o)&&o.status!=='delivered'?(saldo>0.005?`<span class="t-pago debe">Debe ${money.format(saldo)}</span>`:'<span class="t-pago ok">Pagado</span>'):''}${vigente(o)&&['pending_payment','partial_payment','paid'].includes(o.status)?'':`<span class="order-status ${esc(o.status)}">${labels[o.status]||esc(o.status)}</span>`}</div>${barraConfirma(o)}${cajaDeTanner(o)}${accionesDeFila(o,t)}`;
    b.addEventListener('input',ev=>{const q=ev.target.closest('[data-liga-q]');if(!q)return;clearTimeout(ligaReloj);const caja=b.querySelector(`[data-liga-res]`);ligaReloj=setTimeout(()=>caja&&buscaParaLigar(o.id,q.value,caja),250);});
    b.addEventListener('click',ev=>{if(ev.target.closest('.t-liga button')){ev.stopPropagation();accionDeLiga(o,ev);return;}if(ev.target.closest('.t-liga-busca')){ev.stopPropagation();return;}if(ev.target.closest('[data-avisa]')){ev.stopPropagation();return;}const en=ev.target.closest('[data-entregado]');if(en){ev.stopPropagation();entregaDeFila(o,en);return;}if(ev.target.closest('[data-recibo]')){ev.stopPropagation();verRecibo(o);return;}const c=ev.target.closest('[data-num-confirma],[data-num-deshacer]');if(c){ev.stopPropagation();confirmaNumero(o,!!c.dataset.numConfirma,c);return;}openOrder(o);});
    b.addEventListener('keydown',ev=>{if(ev.target.closest?.('[data-liga-q]')){ev.stopPropagation();return;}if((ev.key==='Enter'||ev.key===' ')&&ev.target===b){ev.preventDefault();openOrder(o);}});
    return b;}
/* Quién me debe (13/10/2026, "y después saber quién me debe"): una tarjeta
   por persona con lo que debe, de cuántos pedidos y desde cuándo; WhatsApp
   con el recordatorio ya escrito y Cobrar, que abre el pedido más viejo. */
const saldoDe=o=>Math.max(0,Number(o.total||0)-Number(o.paid_amount||0));
function renderDeudores(rows){
  const list=$('orderList'),grupos=new Map();
  rows.filter(o=>saldoDe(o)>0.005).forEach(o=>{
    const t=tablero[o.id]||{},llave=t.playerName?`j:${t.playerName}`:o.customer_phone?`t:${String(o.customer_phone).replace(/\D/g,'')}`:`n:${o.customer_name}`;
    const g=grupos.get(llave)||{nombre:t.playerName||o.customer_name||'Sin nombre',pidio:t.playerName?o.customer_name:null,tel:o.customer_phone,pedidos:[],debe:0};
    g.pedidos.push(o);g.debe+=saldoDe(o);if(!g.tel&&o.customer_phone)g.tel=o.customer_phone;grupos.set(llave,g);
  });
  const lista=[...grupos.values()].sort((a,b)=>b.debe-a.debe);
  const total=lista.reduce((n,g)=>n+g.debe,0),pedidos=lista.reduce((n,g)=>n+g.pedidos.length,0);
  $('empty').classList.toggle('hidden',lista.length>0);
  if(!lista.length){$('empty').textContent='Nadie te debe. Todo cobrado.';return;}
  const pago=clubCfg?.paymentInstructions?.transfer||{},club=clubCfg?.name||ctx.organization_name||'el club';
  const dias=o=>Math.max(0,Math.round((Date.now()-new Date(o.created_at).getTime())/864e5));
  list.innerHTML=`<div class="deuda-total"><span>Te deben</span><strong>${money.format(total)}</strong><small>${lista.length} ${lista.length===1?'persona':'personas'} · ${pedidos} ${pedidos===1?'pedido':'pedidos'}</small></div>`
    +lista.map((g,k)=>{
      const viejo=g.pedidos.reduce((a,o)=>new Date(o.created_at)<new Date(a.created_at)?o:a),d=dias(viejo);
      const folios=g.pedidos.map(o=>o.folio).join(', ');
      const texto=`Hola${g.pidio?` ${String(g.pidio).split(' ')[0]}`:''}, te escribimos de ${club}. Tienes pendiente ${money.format(g.debe)} del pedido ${folios}${g.pidio?` de ${g.nombre}`:''}.`
        +(pago.clabe?` Puedes transferir a ${pago.bank||'la cuenta del club'}, CLABE ${pago.clabe}${pago.holder?`, a nombre de ${pago.holder}`:''}, con el folio como referencia.`:'')+' También en Taquilla. ¡Gracias!';
      const wa=ligaWhatsApp(g.tel,texto);
      return `<article class="deudor"><span class="t-avatar" aria-hidden="true">${esc(iniciales(g.nombre))}</span><div class="deudor-main"><strong>${esc(g.nombre)}</strong><span>${g.pidio?`Pidió ${esc(g.pidio)} · `:''}${g.pedidos.length} ${g.pedidos.length===1?'pedido':'pedidos'} · ${d===0?'hoy':d===1?'desde ayer':`hace ${d} días`}</span></div><b class="deudor-monto${d>=14?' tarde':''}">${money.format(g.debe)}</b>
        <div class="deudor-acc">${wa?`<a class="deudor-wa" href="${esc(wa)}" target="_blank" rel="noopener">${WA_ICON} Recordar</a>`:'<span class="muted">Sin teléfono</span>'}<button type="button" class="deudor-cobrar" data-deudor="${k}">Cobrar</button></div></article>`;
    }).join('');
  list.querySelectorAll('[data-deudor]').forEach(b=>b.addEventListener('click',()=>{const g=lista[Number(b.dataset.deudor)];const o=g.pedidos.reduce((a,x)=>new Date(x.created_at)<new Date(a.created_at)?x:a);openOrder(o).then(()=>$('paymentSection')?.scrollIntoView({behavior:'smooth',block:'start'}));}));
}
/* Confirmar el número desde la lista, sin abrir el pedido: un toque. */
async function confirmaNumero(o,confirmar,btn){
  btn.disabled=true;
  try{
    await rpc('v2_confirm_order_number',{organization_id:ctx.organization_id,order_id:o.id,confirmed:confirmar});
    const t=tablero[o.id]||(tablero[o.id]={items:[]});
    t.numberConfirmed=confirmar?{numeros:numerosDe(o),at:new Date().toISOString()}:null;
    render();renderReviewBanner();if(current?.order?.id===o.id)await refreshCurrent(o.id);msg(confirmar?`Número confirmado en ${o.folio||'el pedido'}.`:'Se quitó la confirmación del número.','success');
  }catch(e){btn.disabled=false;msg(e.message||'No se pudo confirmar el número.');}
}
/* El resumen arriba del detalle: de quién es, quién lo pidió y quién lo
   atendió, la nota, y cada jersey con su manga para corregirla en un toque. */
let staffDelClub=null;
async function pintaResumen(){
  const box=$('orderResumen');if(!box||!current)return;
  const d=current.order,t=tablero[d.id]||{},items=t.items?.length?t.items:(current.items||[]).map(i=>{const a=i.attributes||{};return {id:i.id,description:i.description,quantity:i.quantity,talla:a.talla||a.size,manga:a.manga,nombre:a.nombrePers||a.personalizationName,numero:a.numero||a.number,obs:a.obs};}),editable=canWrite&&['draft','pending_payment','partial_payment','paid'].includes(d.status);
  const quien=t.playerName||d.customer_name||'Sin nombre';
  if(canWrite&&!staffDelClub){try{staffDelClub=await rpc('v2_order_staff',{organization_id:ctx.organization_id})||[];}catch{staffDelClub=[];}}
  const opciones=(staffDelClub||[]).map(s=>`<option value="${esc(s.userId)}" ${s.userId===t.attendedBy?'selected':''}>${esc(s.name)}</option>`).join('');
  // Un kit se compró a un precio: va su nombre con el total y abajo sus piezas, sin precio suelto.
  const datoDe=id=>(current.items||[]).find(x=>x.id===id),claves=items.map(i=>{const x=datoDe(i.id);return x?kitKey(x):null;});
  const orden=items.map((i,n)=>({i,k:claves[n],n:claves[n]?claves.indexOf(claves[n]):n})).sort((a,b)=>a.n-b.n);
  const importe=x=>Number(x?.quantity||0)*Number(x?.unitPrice||0);
  const piezas=orden.map(({i,k},pos)=>{const jersey=esJersey(i.description);const m=i.manga;
    const puedeEditar=editable&&canManage;
    // La manga se cambia al tocar la pieza; quien no administra conserva su control.
    const control=!jersey?'':editable&&!canManage?`<div class="t-seg mini" role="group" aria-label="Manga">${['corta','larga'].map(v=>`<button type="button" data-manga-item="${esc(i.id)}" data-m="${v}" class="${m===v?'activo':''}" aria-pressed="${m===v}">${v==='larga'?'Larga':'Corta'}</button>`).join('')}</div>`:'';
    const sinManga=jersey&&!m?'<em class="t-manga falta">Manga sin definir</em>':'';
    const di=datoDe(i.id),precio=k?0:importe(di),cant=Math.max(1,Number(i.quantity)||1);
    const cab=`<span class="t-pieza-foto" data-foto-item="${esc(i.id)}" aria-hidden="true">${itemThumb(i)}</span><div><b>${cant>1?`${cant} × `:''}${esc(i.description||'Pieza')}</b><span>${esc([i.talla?`Talla ${i.talla}`:null,m?`Manga ${m}`:null,i.nombre,i.numero?`#${i.numero}`:(jersey&&i.nombre?'Sin número':null)].filter(Boolean).join(' · ')||'Sin variante')}</span>${sinManga}${i.obs?`<small class="t-obs">${esc(i.obs)}</small>`:''}</div>`;
    const kit=k&&orden[pos-1]?.k!==k?`<li class="od-kit"><b>${esc(kitLabel(di))}</b><b class="od-precio">${money.format((current.items||[]).filter(x=>kitKey(x)===k).reduce((n,x)=>n+importe(x),0))}</b></li>`:'';
    if(puedeEditar&&piezaAbierta===i.id)return `${kit}<li class="t-pieza-edita" data-pieza="${esc(i.id)}">${cab}${formaPieza(i,jersey)}</li>`;
    return `${kit}<li data-pieza="${esc(i.id)}"${puedeEditar?` class="od-toca" data-edita-pieza="${esc(i.id)}" role="button" tabindex="0" aria-label="Cambiar ${esc(i.description||'pieza')}"`:''}>${cab}${precio>0?`<b class="od-precio">${money.format(precio)}</b>`:''}${control}${puedeEditar?'<span class="od-chev" aria-hidden="true">›</span>':''}</li>`;}).join('');
  const qh=$('orderQuien');if(qh)qh.innerHTML=`<span class="t-avatar grande" aria-hidden="true">${esc(iniciales(quien))}</span><div><h2>${esc(quien)}</h2><span>${[t.playerCategory,money.format(Number(d.total||0))].filter(Boolean).map(esc).join(' · ')}</span></div>`;
  const datos=$('orderDatos');if(datos)datos.innerHTML=`<dl class="t-res-datos od-filas"><div><dt>Cómo llegó</dt><dd>${esc(ORIGEN[t.source]||'—')}</dd></div><div><dt>Atendió</dt><dd>${canWrite?`<select id="tAtendio" aria-label="Quién del club atendió"><option value="">${t.attendedName&&!t.attendedManual?`${esc(t.attendedName)} (automático)`:'Nadie todavía'}</option>${opciones}</select>`:esc(t.attendedName||'—')}</dd></div></dl>`;
  const nP=items.reduce((n,i)=>n+Math.max(1,Number(i.quantity)||1),0);
  box.innerHTML=`<h3 class="od-tit">Lo que pidió<small>${nP} ${nP===1?'pieza':'piezas'}</small></h3>
    ${t.notes?`<p class="t-nota"><b>Nota del pedido</b>${esc(t.notes)}</p>`:''}
    ${piezas?`<ul class="t-res-piezas">${piezas}</ul>`:''}
    ${['draft','pending_payment','partial_payment','paid'].includes(d.status)?'':barraConfirma(d)}`;
  if(canWrite){const sel=$('tAtendio');if(sel&&t.attendedManual)sel.value=t.attendedBy||'';}
  pintaFotosDePiezas(box,d.id);
}
/* La foto de cada prenda en el pedido (02/11/2026). Zul: "que tenga las
   imágenes de lo que pidieron para que esté más visible". La foto es la del
   catálogo (la misma que ve la familia al comprar); la pieza se liga por su
   producto y, si se capturó suelta, por el nombre. Sin foto queda el ícono. */
let fotosCatalogo=null;
async function catalogoConFotos(){
  if(fotosCatalogo)return fotosCatalogo;
  const porId=new Map(),porNombre=new Map();
  try{const d=await rpc('v2_catalog',{organization_id:ctx.organization_id});
    (d?.products||[]).forEach(p=>{const path=p.photoThumbPath||p.photoPath;if(!path)return;const f={bucket:p.photoBucket||'tanneros-private',path,nombre:p.name||''};porId.set(String(p.id),f);if(p.name)porNombre.set(normaNombre(p.name),f);});
  }catch{/* sin catálogo: se quedan los íconos */}
  fotosCatalogo={porId,porNombre};return fotosCatalogo;
}
const normaNombre=v=>String(v||'').normalize('NFD').replace(DIACRITICS_RE,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function fotoDePieza(cat,item,detalle){
  const pid=detalle?.productId;if(pid&&cat.porId.has(String(pid)))return cat.porId.get(String(pid));
  const n=normaNombre(item.description);if(!n)return null;if(cat.porNombre.has(n))return cat.porNombre.get(n);
  // "Jersey Black Edition · paquete" empieza con el nombre del producto: gana el nombre más largo.
  let mejor=null;for(const [k,f] of cat.porNombre)if(k&&n.startsWith(k)&&(!mejor||k.length>mejor.k.length))mejor={k,f};
  return mejor?.f||null;
}
async function pintaFotosDePiezas(box,orderId){
  const cajas=[...box.querySelectorAll('[data-foto-item]')];if(!cajas.length)return;
  const cat=await catalogoConFotos();if(current?.order?.id!==orderId)return;
  const items=tablero[orderId]?.items||[],detalle=new Map((current?.items||[]).map(i=>[String(i.id),i]));
  const porBucket=new Map();
  cajas.forEach(el=>{const it=items.find(i=>String(i.id)===el.dataset.fotoItem);const f=it&&fotoDePieza(cat,it,detalle.get(String(it.id)));if(!f)return;el.dataset.path=f.path;el.dataset.bucket=f.bucket;const l=porBucket.get(f.bucket)||[];l.push(f.path);porBucket.set(f.bucket,l);});
  for(const [bucket,paths] of porBucket){
    let urls={};try{urls=await getSignedPhotoUrls(supabase,bucket,paths);}catch{continue;}
    if(current?.order?.id!==orderId)return;
    cajas.filter(el=>el.dataset.bucket===bucket&&urls[el.dataset.path]).forEach(el=>{const img=new Image();img.alt='';img.decoding='async';img.onload=()=>{el.textContent='';el.append(img);el.classList.add('con-foto');};img.src=urls[el.dataset.path];});
  }
}
/* Pedido con pagos (22/10/2026): ya no se cambia de un toque. "Que deba
   ponerse en editar y que diga por qué se cambió": se edita con motivo y
   queda en la bitácora de Presidencia (v2_edit_order_item). */
/* La primera vez abre en la etapa que pide algo: validar, mandar al
   proveedor, recibir o entregar. Si nada pide, en Todos. */
let etapaElegida=false;
function eligeEtapaInicial(){
  if(etapaElegida||new URLSearchParams(location.search).get('pedido'))return;etapaElegida=true;
  const paso={revisar:'@por_validar',cobrar:'__cobrar',mandar:'@para_proveedor',recibir:'@con_proveedor',entregar:'@para_entregar'}[new URLSearchParams(location.search).get('paso')];
  if(paso){$('statusFilter').value=paso;return;}
  const k=['@por_validar','@para_proveedor','@para_entregar','@con_proveedor'].find(k=>cuentaPaso(k)>0);
  if(k)$('statusFilter').value=k;
}
const fechaCorta=v=>v?new Intl.DateTimeFormat('es-MX',{weekday:'short',day:'numeric',month:'short'}).format(new Date(String(v).length<=10?`${v}T12:00:00`:v)).replace('.',''):'';
// Lo que se hace en cada etapa, arriba de la lista.
const PALOMITA='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
let editaProv=false,verHistorial=false;
/* Un envío al proveedor: a quién, cuándo, cuántos. "Ya llegó" si va en
   camino; PDF si son pedidos; "Dinero" sólo para quien paga al proveedor
   (Presidencia, Contabilidad y a quien se le dé el permiso). */
function filaEnvio(e,activo){
  const pedidos=e.batch_type==='orders';
  const cuantos=pedidos?`${Number(e.order_count||0)} ${Number(e.order_count)===1?'pedido':'pedidos'}`:`${Number(e.warranty_count||0)} ${Number(e.warranty_count)===1?'garantía':'garantías'}`;
  // Llegó incompleto (fase 3): sigue en Recibir hasta que llegue lo que faltó.
  const incompleto=e.status==='submitted'&&!!e.received_at;
  const cuando=incompleto?`Llegó incompleto el ${fechaCorta(e.received_at)} · falta algo`:e.status==='submitted'?`Enviado el ${fechaCorta(e.submitted_on)}${activo?'':' · en camino'}`:`Llegó el ${fechaCorta(e.received_at||e.submitted_on)}`;
  const acc=[activo&&canManage?`<button type="button" class="t-grande azul" data-llego="${esc(e.id)}">${incompleto?'Llegó lo que faltaba':'Ya llegó'}</button>`:'',
    pedidos?`<button type="button" class="t-link-mini" data-pdf="${esc(e.id)}">Ver PDF</button>`:'',
    canPagar&&pedidos?`<button type="button" class="t-link-mini" data-dinero="${esc(e.id)}">Dinero</button>`:''].filter(Boolean).join('');
  return `<div class="t-envio${activo?'':' viejo'}${incompleto?' incompleto':''}"><div><b>${esc(e.supplier_name||'Proveedor')}${pedidos?'':' · reposición'}</b><span>${esc(cuando)} · ${cuantos} · folio ${esc(e.folio||'')}</span></div>${acc?`<div class="t-envio-acc">${acc}</div>`:''}</div>`;
}
const ahora=(tono,paso,titulo,sub,resto='')=>`<div class="t-ahora ${tono}"><small>Paso ${paso} de 5</small><h2>${titulo}</h2>${sub?`<p>${sub}</p>`:''}${resto}</div>`;
const nadaPorHacer=(titulo,sub)=>`<div class="t-ahora vacio"><span class="t-ahora-ok">${PALOMITA}</span><h2>${titulo}</h2><p>${sub}</p></div>`;
function pintaEtapa(){
  const box=$('tEtapa');if(!box)return;const f=$('statusFilter').value,k=f==='__cobrar'?'cobrar':f.startsWith('@')?f.slice(1):'';
  const lista=orders.filter(o=>vigente(o)&&etapaDe(o)===k);let html='';
  if(k==='por_validar'){const sinT=lista.filter(sinTanner).length;html=lista.length?ahora('naranja',1,`${lista.length} por revisar`,`${sinT?`${sinT} sin Tanner: toca de quién es en cada pedido. `:''}${hayConfirmacion()?'Confirma con la familia (en el grupo o en persona) talla, nombre y número. Ya confirmado pasa a Por pedir, aunque deba.':'Confirma con la familia talla, nombre y número. Ya revisado y pagado, pasa solo a Por pedir.'}`,'<button type="button" class="t-grande" data-revisa>Revisar ahora</button>'):nadaPorHacer('Nada por revisar','Los pedidos nuevos aparecen aquí.');}
  else if(k==='cobrar'){const debe=orders.filter(o=>vigente(o)&&saldoDe(o)>0.005),total=debe.reduce((n,o)=>n+saldoDe(o),0);
    html=debe.length?ahora('rojo',2,`Faltan ${money.format(total)}`,`${debe.length} ${debe.length===1?'pedido sin pagar completo':'pedidos sin pagar completo'}. Mándales recordatorio por WhatsApp. ${hayConfirmacion()?'Lo confirmado se pide aunque deban; no se entrega hasta que paguen.':'Al pagar, pasan solos a Por pedir.'}`):nadaPorHacer('Nadie debe','Todo está pagado.');}
  else if(k==='para_proveedor'){const gar=garEn('opened');
    const conf=hayConfirmacion(),porConfirmar=conf?orders.filter(o=>vigente(o)&&ABIERTOS.includes(o.status)&&etapaDe(o)==='por_validar').length:0;
    const aviso=porConfirmar?`<button type="button" class="t-falta-conf" data-ir-paso="@por_validar">${porConfirmar===1?'Falta 1':`Faltan ${porConfirmar}`} por confirmar con la familia</button>`:'';
    if(!lista.length&&!gar.length)html=conf?nadaPorHacer('Nada por pedir','Cuando confirmes un pedido con la familia, aparece aquí, pagado o no.').replace(/<\/div>$/,`${aviso}</div>`):nadaPorHacer('Nada por mandar','Cuando un pedido esté revisado y pagado, aparece aquí.');
    else{const prov=proveedor(),nombres=lista.map(o=>tablero[o.id]?.playerName||o.customer_name||'Sin nombre');
      // El semáforo (24/12/2026): en rojo, el que trae algo que el taller no puede hacer.
      const sem=semaforoDelCorte(lista,itemsDe),faltaDe=new Map(sem.conFaltas.map(x=>[x.pedido.id,x.faltas]));
      const orden=[...lista.keys()].sort((a,b)=>(faltaDe.has(lista[b].id)?1:0)-(faltaDe.has(lista[a].id)?1:0));
      const chips=nombres.length?`${lista.length?`<p class="t-semaforo${sem.todoListo?' ok':''}">${sem.todoListo?`<b>Todo listo</b> · ${lista.length} ${lista.length===1?'pedido completo':'pedidos completos'}`:`<b>${sem.conFaltas.length} con faltantes</b> · ${sem.listos.length} ${sem.listos.length===1?'listo':'listos'}`}</p>`:''}<ul class="t-chips">${orden.slice(0,8).map(k=>{const n=nombres[k],o=lista[k],f=faltaDe.get(o.id);
        return f?`<li class="falta"><button type="button" data-abre-falta="${esc(o.id)}" title="${esc(f.join(' · '))}">${esc(n)} · ${esc(f[0].replace(/^Falta /,'falta '))}</button></li>`:conf&&saldoDe(o)>0.005?`<li class="debe" title="Debe ${esc(money.format(saldoDe(o)))}">${esc(n)} · debe</li>`:`<li>${esc(n)}</li>`;}).join('')}${nombres.length>8?`<li class="mas">+${nombres.length-8}</li>`:''}</ul>`:'';
      const repos=gar.length?`<div class="t-garantias"><b>${gar.length===1?'Va 1 reposición por garantía':`Van ${gar.length} reposiciones por garantía`}</b>${gar.map(g=>`<span>${esc(g.folio)} · ${esc(g.reason||'')}</span>`).join('')}</div>`:'';
      const campo=(!prov||editaProv)?`<label class="t-prov-campo"><span>¿A quién se lo mandas?</span><input id="heroProv" maxlength="80" value="${esc(prov)}" placeholder="Ej. Tremor" autocomplete="off" enterkeyhint="send"></label>`:`<p class="t-prov">Proveedor: <b>${esc(prov)}</b> <button type="button" class="t-link-mini" data-cambia-prov>Cambiar</button></p>`;
      const boton=canManage?`<button type="button" class="t-grande verde" data-mandar>${prov&&!editaProv?`Mandar a ${esc(prov)}`:'Mandar al proveedor'}</button><p class="t-ahora-pie">${lista.length?'Se arma el PDF y lo mandas por WhatsApp.':'Queda registrado con el proveedor.'}</p>`:'<p class="t-ahora-pie">Sólo quien administra la Tienda puede mandarlo.</p>';
      const titulo=lista.length?`${lista.length} ${conf||!sem.todoListo?(lista.length===1?'pedido por pedir':'pedidos por pedir'):(lista.length===1?'pedido listo':'pedidos listos')} · ${piezasDe(lista)} ${piezasDe(lista)===1?'pieza':'piezas'}`:`${gar.length} ${gar.length===1?'reposición':'reposiciones'} por garantía`;
      const deben=lista.filter(o=>saldoDe(o)>0.005),pagados=lista.length-deben.length;
      const sub=!lista.length?'Piezas que salieron mal y se vuelven a hacer.':conf?`Todos confirmados con la familia · ${pagados} ${pagados===1?'pagado':'pagados'}${deben.length?` · ${deben.length} ${deben.length===1?'debe':'deben'} ${money.format(deben.reduce((n,o)=>n+saldoDe(o),0))}`:''}`:'Todos pagados y revisados.';
      const borrador=conf&&lista.length?'<button type="button" class="envio-sec t-borrador" data-borrador>Ver el PDF para el proveedor</button>':'';
      html=ahora('verde',3,titulo,sub,chips+aviso+repos+(canManage?campo:'')+borrador+boton);}
  }else if(k==='con_proveedor'){
    // Con la lista de envíos (h-producción) se ve cada envío; si no llegó, se arma con los pedidos.
    let filas='',enCamino=envios.filter(e=>e.status==='submitted');
    if(!envios.length&&lista.length){const m=new Map();lista.forEach(o=>{const b=etapas[o.id]?.batch;if(b?.id&&!m.has(b.id))m.set(b.id,{id:b.id,folio:b.folio,supplier_name:b.supplierName,submitted_on:b.submittedOn,batch_type:'orders',order_count:lista.filter(x=>etapas[x.id]?.batch?.id===b.id).length,status:'submitted'});});enCamino=[...m.values()];}
    filas=enCamino.map(e=>filaEnvio(e,true)).join('');
    // Salió de bodega y falta ponerle nombre y número.
    const estampan=lista.filter(o=>porEstampar.has(o.id));
    filas=estampan.map(o=>{const x=porEstampar.get(o.id).piezas||[];return `<div class="t-envio estampa"><div><b>Falta estampar · ${esc(tablero[o.id]?.playerName||o.customer_name||'Pedido')}</b><span>${esc(x.map(i=>[i.nombre,i.numero?`#${i.numero}`:''].filter(Boolean).join(' ')).filter(Boolean).join(' · '))}</span></div><div class="t-envio-acc"><button type="button" class="t-grande oro" data-abre-falta="${esc(o.id)}">Ver qué lleva</button></div></div>`;}).join('')+filas
      +paraBodega.map(o=>{const n=o.items.reduce((t,i)=>t+i.quantity-i.received,0);return `<div class="t-envio"><div><b>Para bodega · ${esc(o.proveedor)}</b><span>${n} ${n===1?'pieza':'piezas'} en camino</span></div>${canManage?`<div class="t-envio-acc"><button type="button" class="t-grande azul" data-llego-bodega="${esc(o.id)}">Ya llegó</button></div>`:''}</div>`;}).join('');
    const hayMas=estampan.length||paraBodega.length,sueltos=lista.filter(o=>!etapas[o.id]?.batch&&!porEstampar.has(o.id));
    if(sueltos.length)filas+=`<div class="t-envio"><div><b>Sin envío</b><span>${sueltos.length} marcado${sueltos.length===1?'':'s'} a mano. Si fue por error, ábrelo y toca "Regresar un paso".</span></div></div>`;
    const viejos=envios.filter(e=>e.status!=='submitted'&&e.status!=='cancelled');
    const historial=viejos.length?`<button type="button" class="t-historial-btn" data-historial aria-expanded="${verHistorial}">${verHistorial?'Ocultar':'Ver'} envíos anteriores <i>${viejos.length}</i></button>${verHistorial?`<div class="t-historial">${viejos.slice(0,15).map(e=>filaEnvio(e,false)).join('')}</div>`:''}`:'';
    if(!enCamino.length&&!sueltos.length&&!hayMas)html=nadaPorHacer('Nada en camino','Lo que mandes al proveedor aparece aquí hasta que llegue.').replace(/<\/div>$/,`${historial}</div>`);
    else{const uno=enCamino.length===1&&!sueltos.length&&!hayMas?enCamino[0]:null,soloEstampa=!enCamino.length&&!sueltos.length&&!paraBodega.length;
      html=soloEstampa?ahora('azul',4,`${estampan.length} por estampar`,'Ya salieron de bodega. Al quedar listos pasan a Entregar.',filas+historial):ahora('azul',4,uno?.supplier_name?`¿Ya llegó lo de ${esc(uno.supplier_name)}?`:'¿Ya llegó?','Cuando llegue al club, tócalo. Luego avisas a cada familia.',filas+historial);}
  }else if(k==='para_entregar'){const gar=garEn('ready');
    const filasG=gar.map(g=>{const o=orders.find(x=>x.id===g.order_id);return `<div class="t-envio"><div><b>Garantía ${esc(g.folio)}${o?` · ${esc(tablero[o.id]?.playerName||o.customer_name||'')}`:''}</b><span>${esc(g.reason||'')} · ${Number(g.item_count||0)} pieza${Number(g.item_count)===1?'':'s'}</span></div>${canManage?`<div class="t-envio-acc"><button type="button" class="t-grande oro" data-garantia-entrega="${esc(g.id)}">Entregada</button></div>`:''}</div>`;}).join('');
    const n=lista.length+gar.length;
    const porAvisar=lista.filter(o=>o.customer_phone).length;
    html=n?ahora('oro',5,gar.length?`${n} por entregar`:`${n} ${n===1?'pedido':'pedidos'} en el club`,`${lista.length?'Avisa a cada familia y márcalo entregado cuando se lo lleve. Al entregar, escanea el código de su recibo.':''}${gar.length?`${lista.length?' ':''}Las garantías se entregan aquí.`:''}`,(porAvisar&&canWrite?`<button type="button" class="t-grande" data-avisa-todas>Avisar a las ${porAvisar} ${porAvisar===1?'familia':'familias'}</button>`:'')+filasG):nadaPorHacer('Nada por entregar','Lo que llegue del proveedor aparece aquí.');}
  // La barra del corte y la racha (fase 3), en Por pedir, Recibir y Entregar.
  if(html&&canManage&&['para_proveedor','con_proveedor','para_entregar'].includes(k)){
    const porPedir=orders.filter(o=>vigente(o)&&etapaDe(o)==='para_proveedor');
    const pc=pasosDelCorte({envios,porPedir:porPedir.length,conFaltas:semaforoDelCorte(porPedir,itemsDe).conFaltas.length,
      pendientesDe:id=>orders.filter(o=>vigente(o)&&['con_proveedor','para_entregar'].includes(etapaDe(o))&&etapas[o.id]?.batch?.id===id).length});
    if(pc.corte||porPedir.length)html=barraDelCorte(pc,rachaDeCortes(envios))+html;
  }
  box.innerHTML=html;box.classList.toggle('hidden',!html);
  const inp=$('heroProv');if(inp)inp.addEventListener('input',()=>{const b=box.querySelector('[data-mandar]');if(b)b.textContent=inp.value.trim()?`Mandar a ${inp.value.trim()}`:'Mandar al proveedor';});
}
/* Mandar (29/10/2026, ronda 2): un toque. La lista de abajo y los nombres de
   la tarjeta ya dicen qué va; al tocar "Mandar a Tremor" se arma el envío y el
   PDF, y sube una hoja con dos botones grandes: WhatsApp y Descargar. */
let envio=null;
function cierraEnvio(){envio=null;$('envioHoja')?.remove();$('envioFondo')?.remove();document.body.style.overflow='';}
function pintaEnvio(){
  const h=$('envioHoja');if(!h||!envio)return;
  const cierra='<button type="button" class="pres-close" data-envio-cierra aria-label="Cerrar">×</button>';
  if(envio.revisa){h.innerHTML=revisionFinal();return;}
  if(envio.enviando){h.innerHTML=`<div class="envio-listo"><span class="envio-gira" aria-hidden="true"></span><h2>Mandando a ${esc(envio.prov)}…</h2><p>${envio.lista.length?`Armando el PDF con ${envio.lista.length} ${envio.lista.length===1?'pedido':'pedidos'}.`:envio.repone?'Armando el PDF de bodega.':envio.deBodega.length?'Sacando de bodega.':'Registrando la reposición.'}</p></div>`;return;}
  if(envio.listo){const b=envio.listo,ng=envio.gar.length,repo=ng?`${ng===1?'1 reposición':`${ng} reposiciones`} por garantía`:'';
    const nBod=sumaPiezas((envio.paraBodega||[]).flatMap(o=>o.items)),nb=(envio.bodegaHechos||[]).length,nEst=(envio.bodegaHechos||[]).filter(x=>envio.estampar?.has(x)).length,pdfs=envio.pdfs||[],varios=pdfs.length>1;
    const titulo=pdfs.length?(varios?`Listo, va con ${pdfs.length} proveedores`:`Listo, va con ${esc(pdfs[0]?.proveedor||envio.prov)}`):nb?'Listo, salió de bodega':`Listo, va con ${esc(envio.prov)}`;
    const bod=nb?`${nb===1?'1 pedido':`${nb} pedidos`} de bodega: ${nEst===nb?`falta estampar${nb===1?'lo':'los'}`:nEst?`${nEst} por estampar, lo demás en «Para entregar»`:`ya ${nb===1?'está':'están'} en «Para entregar»`}`:'';
    const noBod=(envio.bodegaNo||[]).length?`<div class="pres-error" role="alert">No alcanzó la bodega para ${envio.bodegaNo.map(x=>esc(x.nombre)).join(', ')}: entra${envio.bodegaNo.length===1?'':'n'} al siguiente corte.</div>`:'';
    const botones=!pdfs.length?'':varios?`<div class="envio-provs">${pdfs.map((x,i)=>`<div class="envio-prov"><span><b>${esc(x.proveedor)}</b><small>${x.piezas} ${x.piezas===1?'pieza':'piezas'}</small></span><button type="button" class="envio-prov-wa" data-envio-wa="${i}">WhatsApp</button><button type="button" class="envio-prov-pdf" data-envio-pdf="${i}" aria-label="Descargar PDF de ${esc(x.proveedor)}">PDF</button></div>`).join('')}</div>`
      :`<button type="button" class="pres-primary envio-btn" data-envio-wa="0">Mandar PDF por WhatsApp</button>
      <button type="button" class="envio-sec" data-envio-pdf="0">Descargar PDF</button>`;
    h.innerHTML=`<div class="envio-tope">${cierra}</div><div class="envio-listo"><div class="envio-palomita">${PALOMITA}</div><h2>${titulo}</h2>
        <p>${pdfs.length?`${envio.lista.length?`${envio.lista.length===1?'1 pedido':`${envio.lista.length} pedidos`} · `:''}${pdfs.reduce((t,x)=>t+(x.piezas||0),0)||piezasDe(envio.lista)} piezas${nBod&&envio.lista.length?` (${nBod} para bodega)`:nBod?' para bodega':''}${b.folio?` · folio <b>${esc(b.folio)}</b>`:''}`:''}${pdfs.length&&bod?'<br>':''}${bod}${(pdfs.length||bod)&&repo?'<br>':''}${repo?`Y ${repo}`:''}</p></div>
      ${noBod}${botones}
      ${envio.error?`<div class="pres-error" role="alert">${esc(envio.error)}</div>`:''}
      <button type="button" class="envio-link" data-envio-cierra>Listo</button>`;
    return;}
  h.innerHTML=`<div class="envio-tope">${cierra}</div><div class="envio-listo"><h2>No se pudo mandar</h2></div><div class="pres-error" role="alert">${esc(envio.error||'Intenta otra vez.')}</div>
    <button type="button" class="pres-primary envio-btn" data-envio-manda>Intentar otra vez</button>
    <button type="button" class="envio-link" data-envio-cierra>Cerrar</button>`;
}
function mandarAlProveedor(){
  const lista=orders.filter(o=>vigente(o)&&etapaDe(o)==='para_proveedor'),gar=garEn('opened');if(!lista.length&&!gar.length)return;
  const inp=$('heroProv'),prov=(inp?inp.value:proveedor()).trim();
  if(!prov){inp?.classList.add('falta');inp?.focus();return;}
  try{localStorage.setItem('tos-proveedor',prov);}catch{}editaProv=false;
  // Revisión final (24/12/2026): antes de crear el envío, el semáforo y las
  // cantidades por talla. Lo que trae faltantes se queda para el siguiente corte.
  const sem=semaforoDelCorte(lista,itemsDe);
  envio={lista:sem.listos.map(x=>x.pedido),deBodega:[],grupos:[],pdfs:[],todos:lista,faltan:sem.conFaltas,gar,prov,revisa:lista.length>0,revisado:false,resumen:null,enviando:false,error:'',listo:null,doc:null,nombre:''};
  document.body.insertAdjacentHTML('beforeend','<div id="envioFondo" class="pres-backdrop"></div><section id="envioHoja" class="pres-sheet envio-hoja" role="dialog" aria-modal="true" aria-label="Mandar al proveedor"></section>');
  document.body.style.overflow='hidden';
  $('envioFondo').addEventListener('click',()=>{if(!envio?.enviando)cierraEnvio();});
  $('envioHoja').addEventListener('click',async e=>{
    if(!envio)return;
    if(e.target.closest('[data-envio-cierra]')){if(!envio.enviando)cierraEnvio();return;}
    if(e.target.closest('[data-envio-manda]'))return mandaEnvio();
    const fa=e.target.closest('[data-abre-falta]');if(fa){const o=orders.find(x=>x.id===fa.dataset.abreFalta);cierraEnvio();if(o)openOrder(o);return;}
    if(e.target.closest('[data-envio-confirma]')){if(!envio.revisado||!hayQueMandar())return;envio.revisa=false;return mandaEnvio();}
    // Compartir necesita un toque fresco: por eso es un botón aquí, no después de esperar.
    const wa=e.target.closest('[data-envio-wa]');if(wa){const x=envio.pdfs?.[Number(wa.dataset.envioWa)||0]||{doc:envio.doc,nombre:envio.nombre};try{const como=await compartePdf(x.doc,x.nombre,`Pedido ${envio.listo?.folio||''}${x.proveedor?` · ${x.proveedor}`:''} · ${ctx.organization_name||''}`);if(como==='descargado'){envio.error='En la compu se descarga: adjúntalo en WhatsApp Web o Business.';pintaEnvio();}}catch(err){envio.error=err.message||'No se pudo compartir.';pintaEnvio();}return;}
    const pd=e.target.closest('[data-envio-pdf]');if(pd){const x=envio.pdfs?.[Number(pd.dataset.envioPdf)||0]||{doc:envio.doc,nombre:envio.nombre};if(x.doc)descargaPdf(x.doc,x.nombre);return;}
  });
  $('envioHoja').addEventListener('change',e=>{if(e.target.id==='envioRepone'&&envio){envio.repone=e.target.checked;envio.revisado=false;sumaElCorte();pintaEnvio();$('envioRepone')?.focus();return;}if(e.target.id==='envioRevisado'&&envio){envio.revisado=e.target.checked;const b=$('envioHoja').querySelector('[data-envio-confirma]');if(b)b.disabled=!envio.revisado||!hayQueMandar();}});
  if(envio.revisa){pintaEnvio();cuentaElCorte();}else mandaEnvio();
}
/* Lo que se produce: los pedidos y, si se deja prendido, lo de bodega. */
function sumaElCorte(){
  const todo=[...(envio.items||[]),...(envio.repone?renglonesDeBodega(envio.faltaBodega):[])];
  envio.grupos=porProveedor(todo,envio.prov).map(g=>({proveedor:g.proveedor,piezas:resumenDelCorte(hojaProveedor(g.items)).piezas||g.piezas}));
  envio.resumen=resumenDelCorte(hojaProveedor(todo));
}
/* Las cantidades del corte, como las verá el proveedor en la primera página. */
async function cuentaElCorte(){
  if(!envio?.lista.length){if(envio)envio.resumen={filas:[],piezas:0};pintaEnvio();return;}
  try{
    const [sheet,productos]=await Promise.all([rpc('v2_orders_sheet',{organization_id:ctx.organization_id,order_ids:envio.lista.map(o=>o.id)}),leeBodega(rpc,ctx.organization_id).catch(()=>[])]);if(!envio)return;
    // Bodega (fase 2): lo que ya hay se entrega sin producir; el resto va al proveedor.
    const items=sheet?.items||[],plan=planDeBodega(envio.lista.map(o=>o.id),items,stockDe(productos)),sale=new Set(plan.deBodega);
    envio.deBodega=envio.lista.filter(o=>sale.has(o.id));envio.lista=envio.lista.filter(o=>!sale.has(o.id));envio.estampar=new Set(plan.porEstampar);
    // Reponer (29/12/2026): lo que queda en 1 o menos después de estos pedidos.
    envio.items=items.filter(it=>!sale.has(it.orderId));envio.faltaBodega=porPedir(productos,plan.queda);envio.repone=envio.faltaBodega.length>0;
    sumaElCorte();}
  catch{if(envio)envio.resumen={filas:[],piezas:piezasDe(envio.lista),sinDetalle:true};}
  if(envio?.revisa)pintaEnvio();
}
const tablaDelCorte=r=>!r?'<p class="rev-cargando">Contando piezas por talla…</p>':r.sinDetalle?`<p class="rev-cargando">${r.piezas} piezas. No se pudo armar el detalle por talla; revísalo en el PDF.</p>`:
    `<div class="rev-tabla">${r.filas.map(f=>`<div class="rev-fila"><b>${esc(f.prenda)}</b><span>${f.tallas.length?f.tallas.map(t=>`<i>${esc(t.talla)}: ${t.cantidad}</i>`).join(''):'<em>Una por uniforme</em>'}</span><strong>${f.total}</strong></div>`).join('')}
      <div class="rev-fila rev-total"><b>Total</b><span></span><strong>${r.piezas}</strong></div></div>`;
const hayQueMandar=()=>!!(envio&&(envio.lista.length||envio.gar.length||envio.deBodega.length||envio.repone));
function revisionFinal(){
  const e=envio,r=e.resumen,nR=e.repone?sumaPiezas(e.faltaBodega):0,nProd=e.lista.length||nR,nL=e.lista.length,nF=e.faltan.length;
  const cierra='<button type="button" class="pres-close" data-envio-cierra aria-label="Cerrar">×</button>';
  const faltas=nF?`<div class="rev-faltas"><p class="rev-faltas-tit"><b>${nF} ${nF===1?'pedido no va':'pedidos no van'}</b> en este corte: les falta algo. Arréglalo y entra al siguiente.</p>
    <ul>${e.faltan.map(({pedido:o,faltas:f})=>`<li><span><b>${esc(tablero[o.id]?.playerName||o.customer_name||o.folio||'Pedido')}</b><small>${esc(f.join(' · '))}</small></span><button type="button" class="t-link-mini" data-abre-falta="${esc(o.id)}">Arreglar</button></li>`).join('')}</ul></div>`:'';
  const tabla=nProd?tablaDelCorte(r):'';
  const nB=e.deBodega.length,listo=nL||nB||e.gar.length||nR,piezas=r&&!r.sinDetalle?r.piezas:piezasDe(e.lista);
  const deBodega=nB?`<div class="rev-bodega"><p class="rev-bodega-tit"><b>${nB} ${nB===1?'pedido ya está':'pedidos ya están'} en bodega</b>: no ${nB===1?'se manda':'se mandan'} a producir.${e.estampar?.size?` <b>${e.estampar.size===nB?(nB===1?'Hay que estamparlo':'Hay que estamparlos'):`${e.estampar.size} ${e.estampar.size===1?'se estampa':'se estampan'}`}</b> en el club.`:''}</p>
    <ul>${e.deBodega.map(o=>`<li><b>${esc(tablero[o.id]?.playerName||o.customer_name||o.folio||'Pedido')}</b><small>${esc(o.folio||'')} · ${piezasDe([o])} ${piezasDe([o])===1?'pieza':'piezas'}</small></li>`).join('')}</ul></div>`:'';
  const nTot=sumaPiezas(e.faltaBodega),repone=nTot?`<label class="rev-repone"><input type="checkbox" id="envioRepone"${e.repone?' checked':''}><span><b>Pedir también ${nTot} ${nTot===1?'pieza':'piezas'} para bodega</b><small>${esc(e.faltaBodega.map(x=>`${x.cantidad} ${x.productName} ${x.talla}${x.manga?` ${x.manga}`:''}`).join(' · '))}</small></span></label>`:'';
  const varios=e.grupos.length>1;
  const provs=varios?`<div class="rev-provs"><p class="rev-provs-tit">Va con <b>${e.grupos.length} proveedores</b>: sale un PDF para cada uno.</p>${e.grupos.map(g=>`<span><b>${esc(g.proveedor)}</b>${g.piezas} ${g.piezas===1?'pieza':'piezas'}</span>`).join('')}</div>`:'';
  const textoBoton=!listo?'Arregla los faltantes para mandar':!nL&&nR?`${nB?'Sacar de bodega y pedir':'Pedir'} ${piezas} ${piezas===1?'pieza':'piezas'}${varios?` a ${e.grupos.length} proveedores`:` a ${e.grupos[0]?.proveedor||e.prov}`}`:!nL&&!e.gar.length?`Sacar ${nB===1?'el pedido':`los ${nB} pedidos`} de bodega`:!nL&&nB?`Entregar de bodega y mandar ${e.gar.length===1?'la reposición':'las reposiciones'}`:!nL?`Mandar ${e.gar.length===1?'la reposición':'las reposiciones'} a ${e.prov}`:varios?`Mandar a ${e.grupos.length} proveedores · ${piezas} piezas`:nF&&!nR?`Mandar ${nL===1?'el listo':`los ${nL} listos`} a ${e.grupos[0]?.proveedor||e.prov}`:`Mandar a ${e.grupos[0]?.proveedor||e.prov} · ${piezas} piezas`;
  return `<div class="envio-tope">${cierra}</div>
    <div class="rev-cabeza"><small>Corte del viernes</small><h2>Revisión final</h2><p>${nL?`${nL} ${nL===1?'pedido':'pedidos'} a producir`:nR?(nB?`${nB} ${nB===1?'sale':'salen'} de bodega y se repone lo que falta`:'Sólo se pide para bodega'):nB?'Todo sale de bodega':'Ningún pedido completo todavía'}${e.gar.length?` · ${e.gar.length} ${e.gar.length===1?'reposición':'reposiciones'} por garantía`:''}</p></div>
    ${faltas}${deBodega}${repone}${nProd&&r?'<p class="rev-sub">A producir</p>':''}${tabla}${provs}
    ${listo?`<label class="rev-check"><input type="checkbox" id="envioRevisado"${e.revisado?' checked':''}><span>Revisé las cantidades: <b>todo cuadra</b></span></label>`:''}
    <button type="button" class="pres-primary envio-btn" data-envio-confirma${!listo||!e.revisado?' disabled':''}>${esc(textoBoton)}</button>
    <p class="rev-nota">El PDF para el proveedor no lleva precios, costos ni quién pagó.</p>`;
}
async function mandaEnvio(){
  if(!envio||envio.enviando)return;
  envio.enviando=true;envio.error='';pintaEnvio();
  try{
    // Si ya se creó el envío y falló el PDF, no se crea otro.
    // Las garantías van en su propio envío de reposición; no llevan PDF.
    if(envio.gar.length&&!envio.repoId){const r=await rpc('v2_create_warranty_replacement_batch',{organization_id:ctx.organization_id,warranty_ids:envio.gar.map(g=>g.id),supplier_name:envio.prov,notes:null});envio.repoId=r?.id||r?.batchId||r?.batch_id||r||true;}
    // De bodega primero: descuenta y pasa a "Para entregar". Si uno ya no
    // alcanza (alguien lo tomó), se queda para producir en el siguiente corte.
    envio.bodegaHechos=envio.bodegaHechos||[];envio.bodegaNo=envio.bodegaNo||[];
    for(const o of envio.deBodega){if(envio.bodegaHechos.includes(o.id)||envio.bodegaNo.some(x=>x.id===o.id))continue;try{await rpc('v2_fulfill_order_from_stock',{organization_id:ctx.organization_id,order_id:o.id});envio.bodegaHechos.push(o.id);}catch(err){envio.bodegaNo.push({id:o.id,nombre:tablero[o.id]?.playerName||o.customer_name||o.folio,motivo:err.message||String(err)});}}
    if(!envio.lista.length&&!envio.repone){envio.listo={id:null,folio:''};envio.enviando=false;$('statusFilter').value=envio.bodegaHechos.some(x=>!envio.estampar?.has(x))?'@para_entregar':'@con_proveedor';await load();pintaEnvio();return;}
    if(envio.lista.length&&!envio.batchId){const r=await rpc('v2_create_production_batch',{organization_id:ctx.organization_id,order_ids:envio.lista.map(o=>o.id),supplier_name:envio.grupos.length>1?envio.grupos.map(g=>g.proveedor).join(' + '):(envio.grupos[0]?.proveedor||envio.prov),notes:null});envio.batchId=r?.id||r?.batchId||r?.batch_id||r;usaFuncion('pedido_enviado_proveedor');}
    // Lo de bodega se guarda aparte (con su llave: reintentar no lo repite) y va en el mismo PDF.
    if(envio.repone&&!envio.paraBodega){envio.llaveBodega||=crypto.randomUUID();envio.paraBodega=await rpc('v2_create_stock_orders',{organization_id:ctx.organization_id,request_id:envio.llaveBodega,supplier:envio.prov,items:envio.faltaBodega.map(x=>({productId:x.productId,talla:x.talla,manga:x.manga,cantidad:x.cantidad}))})||[];}
    const hojaBase=envio.batchId?await rpc('v2_production_batch_sheet',{organization_id:ctx.organization_id,batch_id:envio.batchId}):pedidoDeBodega(envio.prov,[]);
    const sheet={...hojaBase,items:[...(hojaBase?.items||[]),...(envio.paraBodega||[]).flatMap(o=>renglonesDeBodega(o.items.map(i=>({...i,proveedor:o.proveedor}))))]};
    const fotos=await cargaFotos(supabase,sheet).catch(()=>({}));
    // Un PDF por proveedor (fase 2): cada quien ve sólo lo suyo.
    const grupos=porProveedor(sheet?.items||[],envio.prov),varios=grupos.length>1;if(!grupos.length)grupos.push({proveedor:envio.prov,items:sheet?.items||[],piezas:0});
    envio.pdfs=[];for(const g of grupos){const h=hojaDeProveedor(sheet,g);envio.pdfs.push({proveedor:g.proveedor,piezas:resumenDelCorte(hojaProveedor(g.items)).piezas||g.piezas,doc:await hojaPdf({sheet:h,orgName:ctx.organization_name,fotos}),nombre:nombreConProveedor(nombreDelPdf(sheet),g.proveedor,varios)});}
    envio.doc=envio.pdfs[0]?.doc||null;envio.nombre=envio.pdfs[0]?.nombre||nombreDelPdf(sheet);
    envio.listo={id:envio.batchId||null,folio:envio.batchId?sheet?.batch?.folio||'':''};envio.enviando=false;
    $('statusFilter').value='@con_proveedor';await load();pintaEnvio();
  }catch(e){if(!envio)return;envio.enviando=false;envio.error=e.message||String(e);if(envio.batchId||envio.repoId)await load().catch(()=>{});pintaEnvio();}
}
/* "PDF para el proveedor" en el botón + (11/11/2026). Presidencia: "en los
   pedidos no encuentro el PDF... hacerlo más fácil". Si hay pedidos por
   pedir, arma ese PDF (borrador, no manda nada); si no, el del último corte
   que se mandó. */
async function pdfProveedor(){
  if(orders.some(o=>vigente(o)&&etapaDe(o)==='para_proveedor'))return verBorrador(null);
  const ultimo=envios.filter(e=>e.batch_type==='orders'&&e.status!=='cancelled').sort((a,b)=>String(b.submitted_on||b.created_at||'').localeCompare(String(a.submitted_on||a.created_at||'')))[0];
  if(ultimo)return compartirCorte(ultimo.id,false);
  await window.tosAlert({kicker:'PDF',title:'Todavía no hay nada por pedir',message:'Cuando confirmes un pedido con la familia, pasa a «Por pedir» y aquí sale su PDF.'});
}
/* Hoja del PDF: Descargar (principal) o Compartir. Cada uno es un toque
   directo del usuario, así el teléfono deja descargar o compartir. */
function hojaDelPdf({doc,nombre,texto,kicker,title,message}){
  return new Promise(fin=>{
    const capa=document.createElement('div');capa.className='t-pdf-capa';capa.setAttribute('role','dialog');capa.setAttribute('aria-modal','true');capa.setAttribute('aria-label',title);
    const puedeCompartir=(()=>{try{return !!(navigator.canShare&&navigator.canShare({files:[new File([new Blob()],nombre,{type:'application/pdf'})]}));}catch{return false;}})();
    capa.innerHTML=`<div class="t-pdf-hoja"><small class="t-pdf-kicker">${esc(kicker)}</small><h2>${esc(title)}</h2><p>${esc(message)}</p><p class="t-pdf-nombre">${esc(nombre)}</p>
      <button type="button" class="t-pdf-btn principal" data-pdfh="bajar">Descargar PDF</button>
      ${puedeCompartir?'<button type="button" class="t-pdf-btn" data-pdfh="compartir">Compartir por WhatsApp</button>':''}
      <p class="t-pdf-aviso" data-pdf-aviso hidden></p>
      <button type="button" class="t-pdf-btn liga" data-pdfh="cerrar">Cerrar</button></div>`;
    const cierra=()=>{capa.remove();document.removeEventListener('keydown',tecla);fin();};
    const tecla=e=>{if(e.key==='Escape')cierra();};
    const aviso=t=>{const a=capa.querySelector('[data-pdf-aviso]');a.textContent=t;a.hidden=false;};
    capa.addEventListener('click',async e=>{
      if(e.target===capa)return cierra();
      const k=e.target.closest("[data-pdfh]")?.dataset.pdfh;if(!k)return;
      if(k==='cerrar')return cierra();
      if(k==='bajar'){try{descargaPdf(doc,nombre);aviso('Listo: quedó en Descargas (en iPhone, en la app Archivos).');}catch(err){aviso(err.message||'No se pudo descargar.');}return;}
      if(k==='compartir'){const como=await compartePdf(doc,nombre,texto).catch(err=>{aviso(err.message||'No se pudo compartir.');return null;});if(como==='compartido')cierra();}
    });
    document.addEventListener('keydown',tecla);
    document.body.appendChild(capa);capa.querySelector('[data-pdfh="bajar"]').focus();
  });
}
async function compartirCorte(batchId,recien){
  try{
    const sheet=await rpc('v2_production_batch_sheet',{organization_id:ctx.organization_id,batch_id:batchId});
    const fotos=await cargaFotos(supabase,sheet).catch(()=>({}));
    // Un PDF por proveedor (fase 2): si son varios, uno tras otro.
    const grupos=porProveedor(sheet?.items||[],String(sheet?.batch?.supplierName||proveedor()||'').split(' + ')[0]),varios=grupos.length>1;
    for(const [i,g] of (grupos.length?grupos:[{proveedor:sheet?.batch?.supplierName||'',items:sheet?.items||[]}]).entries()){
      const doc=await hojaPdf({sheet:hojaDeProveedor(sheet,g),orgName:ctx.organization_name,fotos});
      const nombre=nombreConProveedor(nombreDelPdf(sheet),g.proveedor,varios),texto=`Hoja de producción ${sheet?.batch?.folio||''}${g.proveedor?` · ${g.proveedor}`:''} · ${ctx.organization_name||''}`;
      const cual=varios?` · ${g.proveedor} (${i+1} de ${grupos.length})`:'';
      // Compartir necesita un toque fresco (el teléfono no deja compartir
      // después de esperar a la base y al PDF): por eso se pregunta aquí.
      await hojaDelPdf({doc,nombre,texto,kicker:recien?'CORTE LISTO':'PDF DEL CORTE',title:recien?`Corte ${sheet?.batch?.folio||''} enviado${cual}`:`Corte ${sheet?.batch?.folio||''}${cual}`,message:recien?'Ya está en «Con el proveedor». Descárgalo o mándalo por WhatsApp.':'El PDF está listo para el proveedor.'});
    }
  }catch(e){await window.tosAlert({kicker:'PDF',title:'No se pudo armar el PDF',message:e.message||String(e)});}
}
/* Avisar a todas (11/11/2026): cuando llega el corte, una lista con cada
   familia y su botón de WhatsApp ya escrito. Un toque por familia (WhatsApp
   no deja mandar a varios a la vez) y se marca "Avisado" para no repetir. */
const AVISADOS_KEY='tos-pedidos-avisados';
const avisados=()=>{try{return new Set(JSON.parse(localStorage.getItem(AVISADOS_KEY)||'[]'));}catch{return new Set();}};
function marcaAvisado(id){try{const s=avisados();s.add(id);localStorage.setItem(AVISADOS_KEY,JSON.stringify([...s].slice(-500)));}catch{}}
function avisaATodas(batchId=null){
  const lista=orders.filter(o=>vigente(o)&&etapaDe(o)==='para_entregar'&&o.customer_phone&&(!batchId||etapas[o.id]?.batch?.id===batchId));
  if(!lista.length)return;
  const ya=avisados();
  const capa=document.createElement('div');capa.className='t-pdf-capa';capa.setAttribute('role','dialog');capa.setAttribute('aria-modal','true');capa.setAttribute('aria-label','Avisar a las familias');
  const filas=lista.map(o=>`<li class="t-aviso-fila${ya.has(o.id)?' hecho':''}"><span><b>${esc(tablero[o.id]?.playerName||o.customer_name||'Familia')}</b><small>${esc(o.folio||'')}${tablero[o.id]?.playerName&&o.customer_name?` · ${esc(o.customer_name)}`:''}</small></span><a class="t-aviso-wa" href="${esc(ligaAviso(o))}" target="_blank" rel="noopener" data-avisado="${esc(o.id)}">${ya.has(o.id)?'Avisado':'Avisar'}</a></li>`).join('');
  capa.innerHTML=`<div class="t-pdf-hoja"><small class="t-pdf-kicker">YA LLEGÓ</small><h2>Avisa a las familias</h2><p>Un toque por familia: se abre WhatsApp con el mensaje listo. Tienen 30 días para recoger.</p><ul class="t-aviso-lista">${filas}</ul><button type="button" class="t-pdf-btn liga" data-pdfh="cerrar">Listo</button></div>`;
  const cierra=()=>capa.remove();
  capa.addEventListener('click',e=>{if(e.target===capa||e.target.closest('[data-pdfh="cerrar"]'))return cierra();const a=e.target.closest('[data-avisado]');if(a){marcaAvisado(a.dataset.avisado);a.textContent='Avisado';a.closest('li')?.classList.add('hecho');}});
  document.body.appendChild(capa);
}
/* Ya llegó (25/12/2026, fase 3): se revisa contra lo pedido, talla por
   talla. Lo completo pasa a Entregar; lo que faltó se queda en Recibir. Las
   reposiciones de garantía se reciben como siempre, de un toque. */
async function yaLlego(batchId,btn){
  const e=envios.find(x=>x.id===batchId);
  if(e&&e.batch_type!=='orders'){
    const ok=await window.tosConfirm({kicker:'LLEGÓ LA REPOSICIÓN',title:'¿Ya llegó a la tienda?',message:'Las garantías pasan a "Para entregar".',confirmText:'Sí, ya llegó'});
    if(!ok)return;btn.disabled=true;
    try{await rpc('v2_receive_production_batch',{organization_id:ctx.organization_id,batch_id:batchId});ponVista('pasos',false);$('statusFilter').value='@para_entregar';await load();renderReviewBanner();}
    catch(err){btn.disabled=false;await window.tosAlert({kicker:'LLEGÓ LA REPOSICIÓN',title:'No se pudo marcar',message:err.message||String(err)});}
    return;}
  const r=await abreRecepcion({rpc,organizationId:ctx.organization_id,batchId,folio:e?.folio||'',proveedor:e?.supplier_name||'',incompleto:!!(e?.status==='submitted'&&e?.received_at)});
  if(!r)return;
  ponVista('pasos',false);$('statusFilter').value=r.listos?'@para_entregar':'@con_proveedor';await load();renderReviewBanner();
  if(r.avisar)avisaATodas(batchId);
}
$('tEtapa')?.addEventListener('click',e=>{
  if(e.target.closest('[data-avisa-todas]')){avisaATodas();return;}
  const m=e.target.closest('[data-mandar]');if(m){mandarAlProveedor();return;}
  const fa=e.target.closest('[data-abre-falta]');if(fa){const o=orders.find(x=>x.id===fa.dataset.abreFalta);if(o)openOrder(o);return;}
  if(e.target.closest('[data-cambia-prov]')){editaProv=true;pintaEtapa();$('heroProv')?.select();return;}
  if(e.target.closest('[data-revisa]')){const o=filteredOrders()[0];if(o)openOrder(o);return;}
  const ir=e.target.closest('[data-ir-paso]');if(ir){ponVista('pasos',false);$('statusFilter').value=ir.dataset.irPaso;render();renderReviewBanner();return;}
  const bo=e.target.closest('[data-borrador]');if(bo){verBorrador(bo);return;}
  if(e.target.closest('[data-historial]')){verHistorial=!verHistorial;pintaEtapa();return;}
  const d=e.target.closest('[data-dinero]');if(d){abreDinero(d.dataset.dinero);return;}
  const g=e.target.closest('[data-garantia-entrega]');if(g){entregaGarantia(g.dataset.garantiaEntrega,g);return;}
  const p=e.target.closest('[data-pdf]');if(p){p.disabled=true;compartirCorte(p.dataset.pdf,false).finally(()=>{p.disabled=false;});return;}
  const lb=e.target.closest('[data-llego-bodega]');if(lb){verBodega(false,lb.dataset.llegoBodega);return;}
  const l=e.target.closest('[data-llego]');if(l)yaLlego(l.dataset.llego,l);
});
$('tEtapa')?.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='heroProv'){e.preventDefault();mandarAlProveedor();}});
/* El dinero de un envío (29/10/2026): lo que vivía en Producción › Finanzas.
   Venta, ya cobrado, costo, pagado al proveedor y lo que falta, en grande; y
   "Pagar a Tremor" con un botón. Sólo quien paga al proveedor lo ve. */
let dinero=null;
function cierraDinero(){dinero=null;$('dineroHoja')?.remove();$('dineroFondo')?.remove();document.body.style.overflow='';}
async function abreDinero(batchId){
  if(!canPagar)return;
  dinero={batchId,f:null,metodo:'Transferencia',error:'',pagando:false,ok:''};
  document.body.insertAdjacentHTML('beforeend','<div id="dineroFondo" class="pres-backdrop"></div><section id="dineroHoja" class="pres-sheet envio-hoja" role="dialog" aria-modal="true" aria-label="Dinero del envío"><div class="envio-listo"><span class="envio-gira" aria-hidden="true"></span><p>Sacando las cuentas…</p></div></section>');
  document.body.style.overflow='hidden';
  $('dineroFondo').addEventListener('click',()=>{if(!dinero?.pagando)cierraDinero();});
  $('dineroHoja').addEventListener('click',e=>{
    if(!dinero)return;
    if(e.target.closest('[data-dinero-cierra]')){if(!dinero.pagando)cierraDinero();return;}
    const m=e.target.closest('[data-metodo]');if(m){dinero.metodo=m.dataset.metodo;$('dineroHoja').querySelectorAll('[data-metodo]').forEach(b=>b.setAttribute('aria-pressed',String(b===m)));return;}
    if(e.target.closest('[data-paga]'))pagaProveedor();
  });
  try{dinero.f=await rpc('v2_production_batch_finance',{organization_id:ctx.organization_id,batch_id:batchId});}catch(e){if(dinero)dinero.error=e.message||'No se pudieron sacar las cuentas.';}
  pintaDinero();
}
function pintaDinero(){
  const h=$('dineroHoja');if(!h||!dinero)return;const f=dinero.f,cierra='<button type="button" class="pres-close" data-dinero-cierra aria-label="Cerrar">×</button>';
  if(!f){h.innerHTML=`<div class="envio-tope">${cierra}</div><div class="pres-error" role="alert">${esc(dinero.error)}</div>`;return;}
  const b=f.batch||{},prov=b.supplier_name||'el proveedor',porPagar=Math.max(0,Number(f.supplierPayable||0)),m=v=>money.format(Number(v||0));
  const pagos=(f.supplierPayments||[]).map(p=>`<li><b>${m(p.amount)}</b><span>${esc(fechaCorta(p.date))} · ${esc(p.method||'')}${p.reference?` · ${esc(p.reference)}`:''}</span></li>`).join('');
  h.innerHTML=`<header class="pres-head"><div><h2>Dinero del envío</h2><p>${esc(prov)} · folio ${esc(b.folio||'')}</p></div>${cierra}</header>
    <div class="dinero-grande${porPagar>0.005?'':' pagado'}"><span>${porPagar>0.005?`Falta pagar a ${esc(prov)}`:`Ya se le pagó todo a ${esc(prov)}`}</span><strong>${m(porPagar>0.005?porPagar:f.supplierPaid)}</strong></div>
    <dl class="dinero-datos"><div><dt>Venta</dt><dd>${m(b.sales_total)}</dd></div><div><dt>Ya cobrado</dt><dd>${m(f.customerCollected)}</dd></div><div><dt>Costo</dt><dd>${m(b.cost_total)}</dd></div><div><dt>Utilidad esperada</dt><dd>${m(f.grossProfitExpected)}</dd></div></dl>
    ${pagos?`<p class="ap-sec">Pagos a ${esc(prov)}</p><ul class="dinero-pagos">${pagos}</ul>`:''}
    ${porPagar>0.005?`<label class="t-prov-campo"><span>¿Cuánto le pagas?</span><input id="dineroMonto" inputmode="decimal" value="${porPagar.toFixed(2)}" autocomplete="off"></label>
    <div class="dinero-metodos" role="group" aria-label="Cómo le pagas">${['Transferencia','Efectivo'].map(x=>`<button type="button" data-metodo="${x}" aria-pressed="${dinero.metodo===x}">${x}</button>`).join('')}</div>
    <button type="button" class="t-grande verde" data-paga${dinero.pagando?' disabled':''}>${dinero.pagando?'Registrando…':`Pagar a ${esc(prov)}`}</button>`:''}
    ${dinero.error?`<div class="pres-error" role="alert">${esc(dinero.error)}</div>`:''}${dinero.ok?`<p class="dinero-ok">${esc(dinero.ok)}</p>`:''}
    <p class="envio-nota">Queda en Contabilidad como gasto del envío.</p>`;
}
async function pagaProveedor(){
  if(!dinero?.f||dinero.pagando)return;const porPagar=Number(dinero.f.supplierPayable||0),prov=dinero.f.batch?.supplier_name||'el proveedor';
  const monto=Number(String($('dineroMonto')?.value||'').replace(/[$,\s]/g,''));
  if(!Number.isFinite(monto)||monto<=0){dinero.error='Escribe cuánto le pagas.';pintaDinero();return;}
  if(monto>porPagar+0.005){dinero.error=`No puede ser más de ${money.format(porPagar)}.`;pintaDinero();return;}
  const ok=await window.tosConfirm({kicker:'PAGAR AL PROVEEDOR',title:`¿Pagar ${money.format(monto)} a ${prov}?`,message:`Por ${dinero.metodo.toLowerCase()}. Queda en Contabilidad con tu nombre.`,confirmText:'Sí, pagar'});
  if(!ok||!dinero)return;dinero.pagando=true;dinero.error='';dinero.ok='';pintaDinero();
  try{
    await rpc('v2_post_batch_supplier_payment',{organization_id:ctx.organization_id,batch_id:dinero.batchId,amount:monto,expense_date:new Date().toISOString().slice(0,10),method:dinero.metodo,reference:null,notes:null,idempotency_key:`supplier-${globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2)}`});
    dinero.f=await rpc('v2_production_batch_finance',{organization_id:ctx.organization_id,batch_id:dinero.batchId});dinero.ok=`Listo: ${money.format(monto)} pagados a ${prov}.`;
  }catch(e){dinero.error=e.message||'No se pudo registrar el pago.';}
  if(dinero){dinero.pagando=false;pintaDinero();}
}
async function entregaGarantia(id,btn){
  const g=garantias.find(x=>x.id===id);
  const ok=await window.tosConfirm({kicker:'GARANTÍA',title:`¿Ya se entregó la garantía ${g?.folio||''}?`,message:'Queda registrada como entregada.',confirmText:'Sí, entregada'});
  if(!ok)return;btn.disabled=true;
  try{await rpc('v2_deliver_warranty',{organization_id:ctx.organization_id,warranty_id:id,notes:null});await load();}
  catch(e){btn.disabled=false;await window.tosAlert({kicker:'GARANTÍA',title:'No se pudo entregar',message:e.message||String(e)});}
}
/* De qué Tanner es (29/10/2026, h52). Presidencia: "¿cómo lo enlazamos al
   niño... si no, le voy a andar cobrando doble?" y "una recomendación para
   ligarlo". Cada pedido sin niño lo dice en la lista, con lo que escribió la
   familia y las sugerencias (mismo teléfono, mismo nombre): un toque y queda
   ligado. Si no es de un Tanner (abuelo, aficionado), se marca. */
const sugerencias=new Map();
/* Buscar al Tanner ahí mismo (13/11/2026). Presidencia: "cuando busca el
   Tanner no lo encuentra y es difícil ligarle sus datos... que no tengan que
   andar navegando en pantallas". "Buscar otro" abría el pedido completo; ahora
   abre un buscador dentro de la misma tarjeta y un toque lo liga. */
const ligaBuscando=new Set();let ligaReloj=null,ligaSeq=0;
async function buscaParaLigar(orderId,q,caja){
  const seq=++ligaSeq;
  if(String(q||'').trim().length<2){caja.innerHTML='<span class="t-liga-cargando">Escribe al menos 2 letras.</span>';return;}
  caja.innerHTML='<span class="t-liga-cargando">Buscando…</span>';
  let r=null;try{r=await rpc('v2_order_player',{organization_id:ctx.organization_id,order_id:orderId,query:String(q).trim()});}catch{r=null;}
  if(seq!==ligaSeq)return;
  const l=Array.isArray(r?.suggestions)?r.suggestions:[];
  caja.innerHTML=l.length?l.slice(0,6).map(x=>`<button type="button" class="t-liga-chip" data-liga="${esc(x.id)}"><b>${esc(x.name)}${x.category?` · ${esc(x.category)}`:''}</b>${x.reason?`<span>${esc(x.reason)}</span>`:''}</button>`).join(''):'<span class="t-liga-cargando">No encontramos a nadie con ese nombre. Si es nuevo, regístralo primero en Jugadores.</span>';
}
const sinTanner=o=>{if(!vigente(o)||['delivered'].includes(o.status))return false;const e=etapas[o.id]||{};if(e.tanner?.tipo==='no_tanner')return false;return e.linked===undefined?!tablero[o.id]?.playerName:!e.linked;};
const escritoPor=o=>{const t=etapas[o.id]?.tanner;if(t?.nombre)return `${t.nombre}${t.categoria?` · ${t.categoria}`:''}`;const m=/Para el Tanner: ([^·]+)/.exec(o.notes||tablero[o.id]?.notes||'');return m?m[1].trim():'';};
function cajaDeTanner(o){
  if(!sinTanner(o))return '';const esc2=escritoPor(o),sug=sugerencias.get(o.id);
  const chips=sug===undefined?'<span class="t-liga-cargando">Buscando a quién se parece…</span>':sug.length?sug.slice(0,1).map(x=>`<button type="button" class="t-liga-chip" data-liga="${esc(x.id)}"${canWrite?'':' disabled'}><b>${esc(x.name)}${x.category?` · ${esc(x.category)}`:''}</b><span>${esc(x.reason||'')}</span></button>`).join(''):'<span class="t-liga-cargando">Sin parecidos. Búscalo a mano.</span>';
  return `<div class="t-liga"><div class="t-liga-cab"><b>¿De qué Tanner es?</b>${esc2?`<span>La familia escribió: <q>${esc(esc2)}</q></span>`:'<span>Lígalo para que salga en su cuenta y no se cobre doble.</span>'}</div>
    <div class="t-liga-sug">${chips}</div>
    ${canWrite&&ligaBuscando.has(o.id)?`<div class="t-liga-busca"><input type="search" data-liga-q="${esc(o.id)}" placeholder="Nombre o apellido del Tanner" aria-label="Buscar al Tanner" autocomplete="off" enterkeyhint="search"><div class="t-liga-res" data-liga-res="${esc(o.id)}" aria-live="polite"></div></div>`:''}
    ${canWrite?`<div class="t-liga-acc"><button type="button" class="t-link-mini" data-liga-otro>${ligaBuscando.has(o.id)?'Cerrar búsqueda':'Buscar otro'}</button><button type="button" class="t-link-mini gris" data-no-tanner>No es para un Tanner</button></div>`:''}</div>`;
}
async function cargaSugerencias(rows){
  const faltan=rows.filter(o=>sinTanner(o)&&!sugerencias.has(o.id)).slice(0,12);if(!faltan.length)return;
  await Promise.all(faltan.map(async o=>{try{const r=await rpc('v2_order_player',{organization_id:ctx.organization_id,order_id:o.id});sugerencias.set(o.id,Array.isArray(r?.suggestions)?r.suggestions:[]);}catch{sugerencias.set(o.id,[]);}}));
  faltan.forEach(o=>{const caja=document.querySelector(`.order-row[data-order-id="${CSS.escape(o.id)}"] .t-liga`);if(caja)caja.outerHTML=cajaDeTanner(o);});
}
async function accionDeLiga(o,ev){
  if(!canWrite)return;
  const chip=ev.target.closest('[data-liga]');
  if(chip){chip.disabled=true;try{await rpc('v2_link_order_player',{organization_id:ctx.organization_id,order_id:o.id,player_id:chip.dataset.liga});sugerencias.delete(o.id);ligaBuscando.delete(o.id);await load();}catch(e){chip.disabled=false;await window.tosAlert({kicker:'LIGAR',title:'No se pudo ligar',message:e.message||String(e)});}return;}
  if(ev.target.closest('[data-liga-otro]')){
    if(ligaBuscando.has(o.id))ligaBuscando.delete(o.id);else ligaBuscando.add(o.id);
    const caja=ev.target.closest('.t-liga');if(caja)caja.outerHTML=cajaDeTanner(o);
    document.querySelector(`[data-liga-q="${CSS.escape(o.id)}"]`)?.focus();return;}
  const nt=ev.target.closest('[data-no-tanner]');
  if(nt){const ok=await window.tosConfirm({kicker:'NO ES TANNER',title:'¿No es para un Tanner?',message:'Por ejemplo un abuelo o un aficionado. Queda registrado con tu nombre.',confirmText:'Sí, no es Tanner'});if(!ok)return;nt.disabled=true;
    try{await rpc('v2_order_not_tanner',{organization_id:ctx.organization_id,order_id:o.id,value:true});await load();}
    catch(e){nt.disabled=false;await window.tosAlert({kicker:'NO ES TANNER',title:'No se pudo marcar',message:/PGRST202|schema cache|Could not find/i.test(`${e?.code||''} ${e?.message||''}`)?'Falta activar esta opción en la base (h52).':(e.message||String(e))});}}
}
/* En "Entregar", cada pedido trae sus dos botones a la vista: avisar por
   WhatsApp y Entregado. Sin abrir el pedido (29/10/2026). */
function ligaAviso(d){const quien=tablero[d.id]?.playerName||'tu pedido';
  const texto=`Hola, ya llegó el pedido ${d.folio} de ${quien} a la tienda de ${clubCfg?.name||ctx.organization_name||'el club'}. Puedes pasar por él cuando gustes. Recuerda que tienes 30 días para recogerlo; después el club ya no se hace responsable de la prenda.\n\nSigue tu pedido con Tano: ${ligaRastreo(d.id)}`;
  return `${waLink(d.customer_phone)}?text=${encodeURIComponent(texto)}`;}
/* La liga de rastreo del pedido (h144): la familia o el aficionado ve en qué
   paso va, con Tano, desde cualquier celular y sin cuenta. */
const ligaRastreo=id=>`${location.origin}/tienda/#/rastreo/${encodeURIComponent(id)}`;
function accionesDeFila(o){
  if(vigente(o)&&o.status==='delivered')return '<div class="t-fila-acc"><button type="button" class="t-fila-btn" data-recibo>Recibo de entrega</button></div>';
  if(!vigente(o)||etapaDe(o)!=='para_entregar')return '';
  const wa=canWrite&&waLink(o.customer_phone),ent=canManage,par=parciales[o.id];if(!wa&&!ent&&!par)return '';
  // Entrega por partes (h104): ya se llevó una parte; lo demás sigue pendiente.
  return `<div class="t-fila-acc">${par?`<span class="t-parcial">Se llevó ${Number(par.delivered)} de ${Number(par.total)}</span>`:''}${wa?`<a class="t-fila-btn wa" data-avisa href="${esc(ligaAviso(o))}" target="_blank" rel="noopener">Avisar por WhatsApp</a>`:''}${ent?`<button type="button" class="t-fila-btn" data-entregado>${par?'Entregar lo que falta':'Entregado'}</button>`:''}${par?'<button type="button" class="t-fila-btn" data-recibo>Recibos</button>':''}</div>`;}
/* Entrega con recibo (26/11/2026, h104): pedido por pedido, con el papá
   enfrente. Revisan las piezas, quién recoge, firma y acepta; sale el recibo
   con la marca del club para descargar o mandar por WhatsApp. */
const faltaFuncion=e=>/PGRST202|schema cache|Could not find the function/i.test(`${e?.code||''} ${e?.message||''}`);
const nombreClub=()=>clubCfg?.name||nombreDelClub(ctx);
function reciboLocal(det,t,extra={}){const d=det.order||{};
  return {receiptFolio:`E-${d.folio||''}`,orderId:d.id,folio:d.folio,customerName:d.customer_name,customerPhone:d.customer_phone,playerName:t.playerName||null,playerCategory:t.playerCategory||null,
    items:det.items||[],pending:[],total:Number(d.total||0),paid:Math.max(0,Number(d.total||0)-Math.max(0,Number(det.balance||0))),deliveredAt:d.delivered_at||new Date().toISOString(),...extra};}
/* Las piezas con lo que ya se llevó y sus recibos (h104). Sin h104, todo pendiente y sin recibos. */
async function entregasDe(o,det){
  try{const r=await rpc('v2_order_deliveries',{organization_id:ctx.organization_id,order_id:o.id});return {items:r?.items||[],recibos:r?.deliveries||[],h104:true};}
  catch(e){if(!faltaFuncion(e))throw e;return {items:(det?.items||[]).map(i=>({...i,itemId:i.id,delivered:0,pending:Number(i.quantity||1)})),recibos:[],h104:false};}
}
const marcaEnviado=rec=>rec?.id?rpc('v2_mark_delivery_sent',{organization_id:ctx.organization_id,delivery_id:rec.id}).catch(()=>{}):null;
async function entregaConRecibo(o,btn){
  if(btn)btn.disabled=true;
  try{
    const det=await rpc('v2_order_detail',{organization_id:ctx.organization_id,order_id:o.id});details.set(o.id,det);
    const debe=Number(det.balance||0);
    if(debe>0.005){await window.tosAlert({kicker:'ENTREGAR',title:`Primero se cobra: debe ${money.format(debe)}`,message:'No se entrega sin pagar. Registra el cobro y vuelve a intentar.'});return;}
    const t=tablero[o.id]||{},ent=await entregasDe(o,det);
    const rec=await abreEntrega({order:det.order,items:ent.items,playerName:t.playerName||'',guarda:async datos=>{
      if(ent.h104)return await rpc('v2_deliver_order',{organization_id:ctx.organization_id,order_id:o.id,received_by:datos.receivedBy,relation:datos.relation,accepted:true,items:datos.items,notes:null});
      // Sin h104 en la base: sólo completo, como antes; el recibo sale igual.
      if(!datos.completo)throw new Error('Para entregar por partes falta activar h104 en la base. Por ahora entrega todo junto.');
      await rpc('v2_update_order_status',{organization_id:ctx.organization_id,order_id:o.id,new_status:'delivered'});
      return reciboLocal(det,t,{receivedBy:datos.receivedBy,relation:datos.relation,deliveredByName:ctx.display_name||null,deliveredAt:new Date().toISOString(),_sinGuardar:true});
    }});
    if(!rec)return;
    usaFuncion(totalPendiente(rec)?'pedido_entregado_parcial':'pedido_entregado_con_recibo');
    if(current?.order?.id===o.id)await refreshCurrent(o.id);else await load();
    await muestraRecibo(rec,{club:nombreClub(),alMandar:marcaEnviado});
  }catch(e){await window.tosAlert({kicker:'ENTREGAR',title:'No se pudo entregar',message:e.message||String(e)});}
  finally{if(btn)btn.disabled=false;}
}
const totalPendiente=rec=>(rec?.pending||[]).reduce((n,p)=>n+Number(p.quantity||0),0);
const entregaDeFila=(o,btn)=>entregaConRecibo(o,btn);
/* Los recibos de un pedido (si se entregó por partes, uno por entrega). */
async function verRecibo(o){
  try{
    const det=await rpc('v2_order_detail',{organization_id:ctx.organization_id,order_id:o.id});
    const ent=await entregasDe(o,det);
    const recs=ent.recibos.length?ent.recibos:[reciboLocal(det,tablero[o.id]||{},{receivedBy:'Sin registro',relation:null})];
    await muestraRecibo(recs,{club:nombreClub(),alMandar:marcaEnviado});
  }catch(e){await window.tosAlert({kicker:'RECIBO',title:'No se pudo abrir el recibo',message:e.message||String(e)});}
}
/* Lo que sigue con este pedido, a la vista (22/10/2026). "Regresar un paso"
   pide el motivo y queda en la bitácora: es lo que faltó cuando se marcó
   Listo para sacar el PDF del proveedor. */
function pintaPaso(){
  const box=$('pasoAcciones');if(!box||!current)return;const d=current.order,b=etapas[d.id]?.batch;
  const atras=canManage&&(d.status==='delivered'||d.status==='ready'||(d.status==='in_production'&&!(b&&b.status==='submitted')));
  const wa=d.status==='ready'&&canWrite&&waLink(d.customer_phone);
  const entrega=d.status==='ready'&&canManage;
  const prov=canWrite&&['paid','partial_payment','in_production'].includes(d.status);
  const recibo=d.status==='delivered'||!!parciales[d.id];
  const mas=$('masPaso');if(mas)mas.innerHTML=`${prov?`<button type="button" class="od-acc" data-paso="proveedor">${accionHtml('wa','wa','Mandar por WhatsApp al proveedor','Solo este pedido, sin esperar al viernes')}</button>`:''}${confDe(d)?.vigente&&canWrite&&ABIERTOS.includes(d.status)?`<button type="button" class="od-acc" data-desconfirma="${esc(d.id)}">${accionHtml('atras','gris','Quitar la confirmación',`Confirmado ${COMO[confDe(d).via]||''}: regresa a Revisar`)}</button>`:''}${atras?`<button type="button" class="od-acc" data-paso="atras">${accionHtml('atras','gris','Regresar un paso','Te pide el motivo y queda en la bitácora')}</button>`:''}`;
  const debe=Number(current.balance||0),cobra=canWrite&&['pending_payment','partial_payment'].includes(d.status)&&debe>0.005&&!porConfirmarCon(d);
  const estampa=canManage&&porEstampar.get(d.id),saca=canManage&&etapaDe(orders.find(x=>x.id===d.id)||d)==='para_proveedor'&&enBodega?.id===d.id&&enBodega.alcanza;
  const listaEstampa=estampa?`<ul class="od-estampa">${(estampa.piezas||[]).map(x=>`<li><b>${esc(x.nombre||'Sin nombre')}</b><strong>${x.numero?`#${esc(x.numero)}`:'Sin número'}</strong><small>${Number(x.cantidad)>1?`${Number(x.cantidad)} × `:''}${esc(x.productName)} · ${esc(x.talla)}${x.manga?` · manga ${esc(x.manga)}`:''}</small></li>`).join('')}</ul>`:'';
  box.innerHTML=`${listaEstampa}${estampa?'<button type="button" class="t-btn" data-paso="estampado">Ya está estampado</button>':''}${saca?`<button type="button" class="t-btn" data-paso="bodega">${enBodega.seEstampa?'Sacar de bodega':'Entregar de bodega'}</button>`:''}${cobra&&!saca?`<button type="button" class="t-btn" data-paso="cobrar">Cobrar ${money.format(debe)}</button>`:''}${wa?'<button type="button" class="t-btn wa" data-paso="avisar">Avisar que ya llegó</button>':''}${entrega?`<button type="button" class="t-btn" data-paso="entregar">${parciales[d.id]?'Entregar lo que falta':'Entregar'}</button>`:''}${recibo?`<button type="button" class="t-btn" data-paso="recibo">${parciales[d.id]&&d.status!=='delivered'?'Recibos':'Recibo de entrega'}</button>`:''}`;
  box.classList.toggle('hidden',!box.innerHTML);
}
/* ¿Hay en bodega todo lo de este pedido? Lo dice la base al abrirlo. */
let enBodega=null;
async function miraBodega(d){
  if(!canManage||etapaDe(orders.find(x=>x.id===d.id)||d)!=='para_proveedor')return;
  let r=null;try{r=await rpc('v2_order_stock',{organization_id:ctx.organization_id,order_id:d.id});}catch{}
  if(!r||current?.order?.id!==d.id)return;enBodega={id:d.id,...r};
  renderTracker(current.order.status);pintaPaso();renderStateActions(current.order);
}
async function accionPaso(k,btn){
  const d=current?.order;if(!d)return;
  if(k==='bodega'||k==='estampado'){
    btn.disabled=true;
    try{const r=await rpc(k==='bodega'?'v2_fulfill_order_from_stock':'v2_mark_order_stamped',{organization_id:ctx.organization_id,order_id:d.id});await refreshCurrent(d.id);
      msg(k==='estampado'?'Listo: ya se puede entregar.':r?.porEstampar?'Salió de bodega. Falta estamparlo.':'Salió de bodega. Ya se puede entregar.','success');}
    catch(e){btn.disabled=false;msg(e.message||'No se pudo guardar.');if(k==='bodega')miraBodega(d);}
    return;
  }
  if(k==='avisar'){
    window.open(ligaAviso(d),'_blank','noopener');return;
  }
  if(k==='entregar'){const o=orders.find(x=>x.id===d.id)||d;await entregaConRecibo(o,btn);return;}
  if(k==='recibo'){const o=orders.find(x=>x.id===d.id)||d;await verRecibo(o);return;}
  if(k==='proveedor'){await waProveedor();return;}
  if(k==='cobrar'){cobrar();return;}
  if(k==='atras'){
    const motivo=await window.tosPrompt({kicker:'REGRESAR UN PASO',title:`Regresar ${d.folio}`,message:'Queda en la bitácora con tu nombre.',placeholder:'¿Por qué? Ej. lo marcamos listo por error',required:true,requiredText:'Escribe el motivo.',confirmText:'Regresar',maxlength:200});
    if(!motivo)return;btn.disabled=true;
    try{const r=await rpc('v2_order_step_back',{organization_id:ctx.organization_id,order_id:d.id,reason:motivo});await refreshCurrent(d.id);msg(`Regresó a "${labels[r?.to]||r?.to||'el paso anterior'}".`,'success');}
    catch(e){btn.disabled=false;msg(e.message||'No se pudo regresar.');}
  }
}
$('pasoAcciones')?.addEventListener('click',e=>{const b=e.target.closest('[data-paso]');if(b)accionPaso(b.dataset.paso,b);});
/* Más opciones: una hoja desde abajo, como en iPhone (30/12/2026). */
function abreMas(){$('masFondo').classList.remove('hidden');$('masDetalles').classList.remove('hidden');$('masCierra').focus();}
function cierraMas(foco=true){const m=$('masDetalles');if(!m||m.classList.contains('hidden'))return;m.classList.add('hidden');$('masFondo').classList.add('hidden');if(foco)$('masBtn')?.focus();}
$('masBtn')?.addEventListener('click',abreMas);$('masCierra')?.addEventListener('click',()=>cierraMas());$('masFondo')?.addEventListener('click',()=>cierraMas());
$('masDetalles')?.addEventListener('keydown',e=>{if(e.key==='Escape')cierraMas();});
$('masDetalles')?.addEventListener('click',e=>{if(e.target.closest('[data-paso],.status-btn,#noPagado'))cierraMas(false);});
$('masAcciones')?.addEventListener('click',e=>{const b=e.target.closest('[data-paso]');if(b)accionPaso(b.dataset.paso,b);});
/* WhatsApp al proveedor (25/10/2026): el pedido escrito tal cual va a la
   prenda. Nunca sale con el número sin confirmar. El teléfono del proveedor se
   recuerda en este equipo. */
function textoProveedor(){
  const d=current.order,club=clubCfg?.name||ctx.organization_name||'el club';
  const lineas=(current.items||[]).map(i=>{const a=i.attributes||{},talla=a.talla||a.size||'',nom=a.nombrePers||a.personalizationName||'',num=a.numero||a.number||'',q=Number(i.quantity||1);
    return '- '+[`${q>1?`${q} x `:''}${i.description||'Pieza'}`,talla?`Talla ${talla}`:null,a.manga==='larga'?'MANGA LARGA':a.manga==='corta'?'Manga corta':null,
      num||nom?`Espalda: ${nom?nom.toUpperCase():'SIN NOMBRE'}${num?` #${num}`:''}`:null,a.obs?`Nota: ${a.obs}`:null].filter(Boolean).join(' | ');});
  return `Pedido ${d.folio} · ${club}\n\n${lineas.join('\n')}\n\nEn la espalda va exactamente lo que dice aquí. Gracias.`;
}
const telProveedor=()=>{try{return localStorage.getItem('tos-proveedor-tel')||'';}catch{return '';}};
async function cambiaTelProveedor(){
  const v=await window.tosPrompt({kicker:'PROVEEDOR',title:'WhatsApp del proveedor',message:'Se guarda en este equipo para la próxima.',placeholder:'10 dígitos',value:telProveedor().replace(/^52/,''),required:true,requiredText:'Escribe el número.',confirmText:'Guardar',maxlength:16});
  if(!v)return '';let t=String(v).replace(/\D/g,'');if(t.length===10)t='52'+t;
  try{localStorage.setItem('tos-proveedor-tel',t);}catch{}pintaTelProveedor();return t;
}
async function waProveedor(){
  const falta=current?.readiness?.missing||[];
  if(falta.includes('número sin confirmar')){await window.tosAlert({kicker:'PROVEEDOR',title:'Confirma el número primero',message:'Este pedido trae un número que el club no ha confirmado con la familia. Confírmalo y luego lo mandas.'});return;}
  const tel=telProveedor()||await cambiaTelProveedor();if(!tel)return;
  window.open(`https://wa.me/${tel}?text=${encodeURIComponent(textoProveedor())}`,'_blank','noopener');
}
function pintaTelProveedor(){const b=$('telProveedor');if(!b)return;const t=telProveedor();b.innerHTML=accionHtml('tel','gris','WhatsApp del proveedor',t?`${t.replace(/^52/,'')} · Cambiar`:'Guárdalo una vez en este equipo');}
/* "No está pagado" (25/10/2026): si se marcó un cobro que no llegó, se
   revierten sus cobros con el motivo, y queda en la bitácora. */
function pintaNoPagado(){
  const b=$('noPagado');if(!b)return;const pagos=(current?.payments||[]).filter(p=>p.status==='posted');
  // Cancelado o reembolsado ya no tiene cobro que corregir (h47).
  const st=current?.order?.status;
  b.classList.toggle('hidden',!(canCorrect&&pagos.length&&!['cancelled','refunded','draft'].includes(st)));
}
async function noPagado(){
  const pagos=(current?.payments||[]).filter(p=>p.status==='posted');if(!pagos.length)return;
  const total=pagos.reduce((n,p)=>n+Number(p.amount||0),0);
  /* En producción, listo o entregado (27/10/2026, h47): el uniforme ya se
     mandó a hacer, así que el pedido se queda en su etapa y sólo queda con
     saldo por cobrar. Antes aquí salía un error y no había cómo decirlo. */
  const st=current?.order?.status,avanzado=['in_production','ready','delivered'].includes(st);
  const queda=avanzado?`El pedido se queda en "${labels[st]||st}" (ya se mandó a hacer) y queda con ${money.format(total)} por cobrar.`:'El pedido vuelve a "por cobrar".';
  const motivo=await window.tosPrompt({kicker:'COBRO',title:'¿No está pagado?',message:`Se quitan ${pagos.length===1?'el cobro':`los ${pagos.length} cobros`} por ${money.format(total)}. ${queda} Queda en la bitácora con tu nombre.`,placeholder:'¿Qué pasó? Ej. la transferencia no llegó',required:true,requiredText:'Escribe el motivo.',confirmText:'Sí, no está pagado',danger:true,maxlength:200});
  if(!motivo)return;const b=$('noPagado');b.disabled=true;
  try{for(const p of pagos)await rpc('v2_correct_order_payment',{organization_id:ctx.organization_id,payment_id:p.id,reason:motivo});
    await refreshCurrent(current.order.id);payMsg(avanzado?`Listo: quedan ${money.format(total)} por cobrar y el pedido sigue en su etapa.`:'Listo: el pedido quedó sin pago. El saldo ya se actualizó.','success');}
  catch(e){payMsg(e.message||'No se pudo quitar el pago.');b.disabled=false;}
}
function muestraZona(){const z=$('dangerZone');if(z)z.style.display=canCorrect?'':'none';}
const tienePagos=()=>!!current&&Number(current.order?.total||0)-Number(current.balance||0)>0.004;
async function editaConMotivo(itemId,cambios,titulo){
  const motivo=await window.tosPrompt({kicker:'PEDIDO PAGADO',title:titulo,message:'Este pedido ya tiene pagos. El cambio queda en la bitácora con tu nombre.',placeholder:'¿Por qué se cambia? Ej. la mamá pidió manga larga',required:true,requiredText:'Escribe el motivo.',confirmText:'Guardar cambio',maxlength:200});
  if(!motivo)return false;
  const di=(current.items||[]).find(x=>x.id===itemId),a=di?.attributes||{};
  const base={size:a.talla||a.size||null,manga:a.manga||null,personalization_name:a.nombrePers||a.personalizationName||null,number:a.numero||a.number||null,notes:a.obs||null};
  await rpc('v2_edit_order_item',{organization_id:ctx.organization_id,order_item_id:itemId,...base,...cambios,reason:motivo});
  return true;
}
/* Editar la prenda ahí mismo (13/11/2026). Presidencia: "no deja editar los
   datos desde aquí, quiero editar la talla... que no tengas que navegar
   tanto". Antes la talla, el nombre y el número sólo se cambiaban hasta abajo
   de la hoja, en "Editar pieza". Ahora cada prenda del resumen trae "Editar"
   y se abre su tarjeta: talla, nombre, número (o "Sin número", para la playera
   de un papá) y nota. Usa los mismos guardados de siempre. */
let piezaAbierta=null;
function formaPieza(i,jersey){
  const sinNum=!String(i.numero||'').trim()&&!!String(i.nombre||'').trim();
  return `<form class="t-pieza-forma" data-forma-pieza="${esc(i.id)}" novalidate>
    <label><span>Talla</span><input name="talla" value="${esc(i.talla||'')}" maxlength="40" autocomplete="off" placeholder="Ej. 16, S, M"></label>
    ${jersey?`<fieldset class="od-manga"><legend>Manga</legend>${['corta','larga'].map(v=>`<label><input type="radio" name="manga" value="${v}"${i.manga===v?' checked':''}><span>${v==='larga'?'Larga':'Corta'}</span></label>`).join('')}</fieldset>`:''}
    <label><span>Nombre en la espalda</span><input name="nombre" value="${esc(i.nombre||'')}" maxlength="80" autocomplete="off" autocapitalize="characters" placeholder="Si lleva"></label>
    <div class="t-pieza-num"><label><span>Número</span><input name="numero" value="${esc(i.numero||'')}" maxlength="3" inputmode="numeric" autocomplete="off" placeholder="10"${sinNum?' disabled':''}></label>
      <label class="t-pieza-sin"><input type="checkbox" name="sinNumero"${sinNum?' checked':''}> <span>Sin número</span></label></div>
    <label class="ancho"><span>Nota para el proveedor</span><input name="nota" value="${esc(i.obs||'')}" maxlength="200" autocomplete="off" placeholder="Opcional"></label>
    <p class="t-pieza-msg" role="alert"></p>
    <div class="t-pieza-botones"><button type="button" class="secondary" data-cancela-pieza>Cancelar</button><button type="submit" class="primary">Guardar</button></div></form>`;
}
async function guardaPieza(forma){
  const id=forma.dataset.formaPieza,d=new FormData(forma),out=forma.querySelector('.t-pieza-msg'),btn=forma.querySelector('[type=submit]');
  const sin=forma.elements.sinNumero.checked,numero=sin?'':String(forma.elements.numero.value||'').trim();
  if(numero&&!/^\d{1,3}$/.test(numero)){out.textContent='El número va con 1 a 3 dígitos. Si no lleva, marca "Sin número".';forma.elements.numero.focus();return;}
  const cambios={size:String(d.get('talla')||'').trim()||null,personalization_name:String(d.get('nombre')||'').trim()||null,number:numero||null,notes:String(d.get('nota')||'').trim()||null};
  const manga=d.get('manga')||null,antes=(tablero[current.order.id]?.items||[]).find(x=>x.id===id)?.manga||(current.items||[]).find(x=>x.id===id)?.attributes?.manga||null,otraManga=!!manga&&manga!==antes;
  out.textContent='';btn.disabled=true;
  try{
    if(tienePagos()){if(!(await editaConMotivo(id,otraManga?{...cambios,manga}:cambios,'Guardar cambio de la prenda'))){btn.disabled=false;return;}}
    else{await rpc('v2_update_order_item_fulfillment',{organization_id:ctx.organization_id,order_item_id:id,...cambios});
      if(otraManga)await rpc('v2_set_order_item_sleeve',{organization_id:ctx.organization_id,order_item_id:id,manga});}
    piezaAbierta=null;await refreshCurrent(current.order.id);msg('Prenda actualizada.','success');
  }catch(e){out.textContent=e.message||'No se pudo guardar la prenda.';btn.disabled=false;}
}
async function cambiaManga(itemId,manga,btn){
  if(tienePagos()){
    try{if(await editaConMotivo(itemId,{manga},`Cambiar a manga ${manga}`)){await refreshCurrent(current.order.id);msg(`Manga ${manga} guardada con su motivo.`,'success');}}
    catch(e){msg(e.message||'No se pudo guardar la manga.');}
    return;
  }
  btn.disabled=true;
  try{await rpc('v2_set_order_item_sleeve',{organization_id:ctx.organization_id,order_item_id:itemId,manga});
    const t=tablero[current.order.id];const it=(t?.items||[]).find(x=>x.id===itemId);if(it)it.manga=manga;
    const di=(current.items||[]).find(x=>x.id===itemId);if(di)di.attributes={...(di.attributes||{}),manga};
    pintaResumen();render();msg(`Manga ${manga} guardada.`,'success');}
  catch(e){btn.disabled=false;msg(e.message||'No se pudo guardar la manga.');}
}
async function cambiaAtendio(userId){
  try{await rpc('v2_set_order_attendant',{organization_id:ctx.organization_id,order_id:current.order.id,user_id:userId||null});
    const t=tablero[current.order.id]||(tablero[current.order.id]={items:[]});const s=(staffDelClub||[]).find(x=>x.userId===userId);
    t.attendedManual=!!userId;if(userId){t.attendedBy=userId;t.attendedName=s?.name||t.attendedName;}
    render();msg(userId?`Quedó: lo atendió ${s?.name||'esa persona'}.`:'Se quitó quién lo atendió.','success');}
  catch(e){msg(e.message||'No se pudo guardar quién lo atendió.');}
}
async function fetchDetail(order){try{const d=await rpc('v2_order_detail',{organization_id:ctx.organization_id,order_id:order.id});details.set(order.id,d);return d;}catch{return null;}}
async function loadBusinessMetrics(){if(!canViewFinance)return;const run=++metricsRun,rows=orders.filter(vigente);$('metricsStatus').textContent='Calculando…';for(let i=0;i<rows.length;i+=8){const batch=rows.slice(i,i+8).filter(o=>!details.has(o.id));if(batch.length)await Promise.all(batch.map(fetchDetail));if(run!==metricsRun)return;}if(run!==metricsRun)return;renderBusinessMetrics(rows);render();}
function renderBusinessMetrics(rows){if(!canViewFinance||!$('bizSales'))return;let sales=0,collected=0,receivable=0,cost=0,knownSales=0,profit=0,complete=0,resolved=0;rows.forEach(o=>{sales+=Number(o.total||0);const d=details.get(o.id);if(!d)return;resolved++;collected+=Number(d.paidAmount||0);receivable+=Math.max(0,Number(d.balance||0));if(d.costComplete){complete++;cost+=Number(d.costTotal||0);knownSales+=Number(d.order?.total??o.total??0);profit+=Number(d.grossProfitExpected||0);}});$('bizSales').textContent=money.format(sales);$('bizCollected').textContent=money.format(collected);$('bizReceivable').textContent=money.format(receivable);$('bizCost').textContent=complete?money.format(cost):'Pendiente';$('bizProfit').textContent=complete?money.format(profit):'Pendiente';$('bizProfit').dataset.state=profit<0?'negative':'normal';$('bizMargin').textContent=complete&&knownSales>0?`${(profit/knownSales*100).toFixed(0)}%`:'—';$('costCoverage').textContent=`${complete}/${rows.length} pedido(s) con costo completo`;const incomplete=rows.length-complete,failed=rows.length-resolved;$('metricsStatus').textContent=failed?'Lectura parcial':incomplete?`${incomplete} sin costo completo`:'Costos completos';$('metricsStatus').dataset.state=failed?'attention':incomplete?'attention':'ok';}
function renderProfitability(){if(!canViewFinance)return;const cost=current?.costComplete?Number(current.costTotal||0):null,profit=current?.costComplete?Number(current.grossProfitExpected||0):null;$('orderCost').textContent=cost==null?'Pendiente':money.format(cost);$('orderProfit').textContent=profit==null?'Pendiente':money.format(profit);$('orderProfit').dataset.state=profit!=null&&profit<0?'negative':'normal';}
function renderPayments(d){
  const paid=Number(current?.paidAmount||0),balance=Number(current?.balance||0);
  $('orderPaid').textContent=money.format(paid);$('orderBalance').textContent=money.format(balance);
  // Una línea (29/12/2026): pagado completo no necesita tres números.
  const total=Number(d.total||0);$('odNumeros')?.classList.toggle('hidden',balance<=0.005);
  const linea=$('odPagoLinea');if(linea)linea.innerHTML=balance<=0.005&&total>0?`<b class="od-ok">Pagado</b> ${money.format(total-balance)}`:'Ver pagos';
  $('togglePaymentHistory').classList.toggle('hidden',balance>0.005&&!(current?.payments||[]).length);
  const hist=$('paymentList');hist.innerHTML='';
  const rows=current?.payments||[];
  $('paymentEmpty').classList.toggle('hidden',rows.length>0);
  rows.forEach(p=>{
    const who=[payerLabels[p.payerType]||p.payerType,p.payerName].filter(Boolean).join(' · ');
    const canFix=canCorrect&&p.status==='posted';
    const statusLabel=p.status==='posted'?'Cobrado':p.status==='refunded'?'Corregido':esc(p.status);
    const row=document.createElement('article');row.className='payment-row';
    row.innerHTML=`<div class="payment-row-main"><div><strong>${money.format(Number(p.amount||0))}</strong><span>${fmtDate(p.paymentDate)} · ${esc(p.method||'otro')}${p.reference?` · ${esc(p.reference)}`:''}</span><small>${esc(who||'Pagador no especificado')}</small></div><div class="payment-row-side"><span class="payment-status ${esc(p.status)}">${statusLabel}</span>${canFix?'<button class="link-toggle correct-payment" type="button">Corregir</button>':''}</div></div>${canFix?'<div class="correct-form hidden"><textarea class="correct-reason" maxlength="200" placeholder="¿Por qué se corrige este cobro? (obligatorio, queda en la bitácora)"></textarea><div class="correct-actions"><button class="secondary mini cancel-correct" type="button">Cancelar</button><button class="danger mini confirm-correct" type="button">Confirmar corrección</button></div></div>':''}`;
    if(canFix){
      row.querySelector('.correct-payment').addEventListener('click',()=>row.querySelector('.correct-form').classList.toggle('hidden'));
      row.querySelector('.cancel-correct').addEventListener('click',()=>row.querySelector('.correct-form').classList.add('hidden'));
      row.querySelector('.confirm-correct').addEventListener('click',()=>correctPayment(p.id,row));
    }
    hist.appendChild(row);
  });
  const open=['pending_payment','partial_payment','in_production','ready'].includes(d.status)&&balance>0;const canPay=open&&canWrite;
  current.canPay=canPay;pintaCobro();pintaNoPagado();$('paymentClosedNote').classList.toggle('hidden',canPay);
  if(canPay){$('paymentAmount').value=balance.toFixed(2);$('paymentAmount').max=balance.toFixed(2);$('paymentDate').value=new Date().toISOString().slice(0,10);$('paymentPayerType').value='guardian';$('paymentPayer').value=d.customer_name||'';}
  payMsg();
}
/* El pedido de un niño se cobra con la hoja de Taquilla; sin niño ligado, o si lo
   paga un patrocinador, con el formulario de siempre. */
/* Un solo "Cobrar" a la vista (30/12/2026): el del paso, o el de la tarjeta si
   el paso pide otra cosa. El formulario sale hasta que se toca. */
let cobroAbierto=false;
function pintaCobro(){
  const c=current;if(!c)return;const nino=c.linked,hoja=c.canPay&&cobraConHoja&&!!nino&&!otroPagador;
  const enPaso=!!$('pasoAcciones')?.querySelector('[data-paso="cobrar"]'),forma=c.canPay&&!hoja&&cobroAbierto;
  $('paymentForm').classList.toggle('hidden',!forma);
  $('cobroUnico').classList.toggle('hidden',!c.canPay||forma||(enPaso&&!hoja));
  $('cobrarPedido').classList.toggle('hidden',enPaso);$('otroPagador').classList.toggle('hidden',!hoja);
  $('cobrarPedido').textContent=`Cobrar ${money.format(Number(c.balance||0))}`;
}
function cobrar(){
  const c=current;if(!c?.canPay)return;
  if(cobraConHoja&&c.linked&&!otroPagador){cobrarConHoja();return;}
  cobroAbierto=true;pintaCobro();$('paymentForm').scrollIntoView({behavior:'smooth',block:'center'});$('paymentAmount').focus({preventScroll:true});
}
function cobrarConHoja(){
  const c=current;if(!c?.linked)return;const id=c.order.id;
  abrirCobro({club:ctx.organization_name||'',rpc,org:ctx.organization_id,playerId:c.linked.id,nombre:c.linked.name,telefono:c.order.customer_phone||'',
    preseleccion:`o:${id}`,quien:ctx.display_name||'',compartida:esCuentaCompartida(ctx),alTerminar:()=>refreshCurrent(id)});
}
async function correctPayment(paymentId,row){
  const reason=row.querySelector('.correct-reason').value.trim();
  if(reason.length<3){payMsg('Escribe el motivo de la corrección (mínimo 3 caracteres).');return;}
  const ok=await confirmAction({kicker:'CORREGIR COBRO',title:'¿Corregir este cobro?',message:`Se revierte el monto y el saldo del pedido se recalcula. Motivo: "${reason}".`,confirmText:'Sí, corregir',danger:true});
  if(!ok)return;
  const btn=row.querySelector('.confirm-correct');btn.disabled=true;
  try{
    await rpc('v2_correct_order_payment',{organization_id:ctx.organization_id,payment_id:paymentId,reason});
    await refreshCurrent(current.order.id);
    payMsg('Cobro corregido. El saldo del pedido ya se actualizó.','success');
  }catch(e){payMsg(e.message||'No se pudo corregir el cobro.');btn.disabled=false;}
}
/* Los datos que faltan, una sola vez (30/12/2026). Confirmar y cobrar ya los
   dice el paso con su botón: aquí sólo va lo que hay que completar. */
const FALTA_TXT={'falta talla':'Falta la talla: toca la pieza','falta número':'Falta el número: toca la pieza','sin piezas':'No tiene piezas','De qué Tanner es':'Falta decir para qué niño es: abajo, en Familia'};
const NO_ES_DATO=/pago|anticipo|saldo|confirmar|pidió un cambio/i;
function renderReadiness(){
  const box=$('readinessBox'),d=current?.order;if(!box||!d)return;
  const abierto=ABIERTOS.includes(d.status);
  const falta=abierto?[...new Set([...(current?.readiness?.missing||[]),...(etapas[d.id]?.missing||[])])].filter(f=>!NO_ES_DATO.test(f)):[];
  box.classList.toggle('hidden',!falta.length);
  $('readinessText').innerHTML=falta.map(f=>`<span>${esc(FALTA_TXT[f]||f)}</span>`).join('');
}
/* Plan de pago por pedido: por defecto exige 100% antes de producción; Presidencia/Comercio
   puede bajarlo (ej. 50% anticipo) mientras el pedido no haya entrado a producción todavía.
   El saldo restante siempre se puede seguir cobrando en COBRANZA, y "Marcar entregado" exige
   el pago completo sin importar el plan (el plan solo adelanta cuándo empieza la producción). */
function renderPaymentPlan(d){
  const box=$('paymentPlanBox');if(!box)return;
  if(!canManage){box.classList.add('hidden');box.innerHTML='';return;}
  const pct=Number(current?.readiness?.effectivePaymentRequirementPercent||100);
  const editable=['draft','pending_payment','partial_payment','paid'].includes(d.status);
  // Sólo cuando importa: si ya se pagó todo, el plan no dice nada (29/12/2026).
  if(!editable||Number(current?.balance||0)<=0.005){box.classList.add('hidden');box.innerHTML='';return;}
  box.classList.remove('hidden');
  box.innerHTML=`<div class="payment-plan-row"><span>${pct<100?`Plan de pago: anticipo ${pct.toFixed(0)}% para producción, resto a la entrega`:'Plan de pago: pago completo antes de producción'}</span>${editable?'<button id="editPaymentPlan" class="link-toggle" type="button">Editar</button>':''}</div><div id="paymentPlanForm" class="payment-plan-form hidden"></div>`;
  if(editable)$('editPaymentPlan').addEventListener('click',togglePaymentPlanForm);
}
function togglePaymentPlanForm(){
  const wrap=$('paymentPlanForm');if(!wrap)return;
  if(!wrap.classList.contains('hidden')){wrap.classList.add('hidden');wrap.innerHTML='';return;}
  const cur=Number(current?.readiness?.effectivePaymentRequirementPercent||100);
  wrap.innerHTML=`<label><span>Anticipo requerido para producción</span><select id="planPercent"><option value="100">100% (pago completo)</option><option value="50">50% (mitad ahora, mitad a la entrega)</option><option value="custom">Otro porcentaje…</option></select></label><input id="planPercentCustom" type="number" min="1" max="100" step="1" class="hidden" placeholder="% requerido"><button id="savePaymentPlan" class="primary mini" type="button">Guardar plan de pago</button><div id="paymentPlanMessage" class="inline-message hidden"></div>`;
  wrap.classList.remove('hidden');
  const sel=$('planPercent'),custom=$('planPercentCustom');
  sel.value=cur===100?'100':cur===50?'50':'custom';
  custom.classList.toggle('hidden',sel.value!=='custom');
  if(sel.value==='custom')custom.value=cur;
  sel.addEventListener('change',()=>custom.classList.toggle('hidden',sel.value!=='custom'));
  $('savePaymentPlan').addEventListener('click',savePaymentPlan);
}
async function savePaymentPlan(){
  const sel=$('planPercent').value;
  const pct=sel==='custom'?Number($('planPercentCustom').value):Number(sel);
  const pm=$('paymentPlanMessage');const setPm=(t,type='error')=>{if(!pm)return;pm.textContent=t;pm.dataset.type=type;pm.classList.toggle('hidden',!t);};
  if(!Number.isFinite(pct)||pct<=0||pct>100){setPm('Captura un porcentaje entre 1 y 100.');return;}
  const ok=await confirmAction({kicker:'PLAN DE PAGO',title:'¿Actualizar plan de pago?',message:pct>=100?`${current.order.folio} volverá a requerir el pago completo antes de producción.`:`${current.order.folio} podrá enviarse a producción con ${pct}% pagado. El resto se cobra antes de entregar.`,confirmText:'Sí, guardar'});
  if(!ok)return;
  const btn=$('savePaymentPlan');btn.disabled=true;
  try{await rpc('v2_set_order_payment_plan',{organization_id:ctx.organization_id,order_id:current.order.id,required_percent:pct>=100?null:pct});await refreshCurrent(current.order.id);}
  catch(e){setPm(e.message||'No se pudo actualizar el plan de pago.');btn.disabled=false;}
}
/* Acciones estilo Apple (29/12/2026): icono de color, qué hace y qué pasa después.
   Presidencia: "que sean como botones, gamification... estilo Apple". */
const ICON_ACC={
  fabrica:'<path d="M3 20V10l5 3V10l5 3V6l8 4v10z"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  caja:'<path d="M3 7l9-4 9 4-9 4-9-4zm0 0v10l9 4 9-4V7M12 11v10"/>',
  wa:'<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19.3z"/>',
  atras:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  dinero:'<path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  basura:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  tel:'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>'
};
function accionHtml(icono,tono,titulo,sub){return `<i class="od-acc-ico ${tono}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICON_ACC[icono]||''}</svg></i><span class="od-acc-txt"><b>${esc(titulo)}</b>${sub?`<small>${esc(sub)}</small>`:''}</span><span class="od-acc-chev" aria-hidden="true">›</span>`;}
const ACC_ESTADO={
  in_production:['fabrica','oro','Mandar a producir ya','Sin esperar el pedido del viernes'],
  ready:['check','verde','Ya llegó del proveedor','Pasa a Entregar'],
  skip:['caja','verde','Ya lo tenemos','Pasa a Entregar. No está contado en Bodega: no descuenta nada'],
  cancelled:['x','rojo','Cancelar pedido','Te pide confirmar'],
  refunded:['dinero','rojo','Reembolsar pedido','Te pide confirmar']
};
function renderStateActions(d){
  const wrap=$('statusActions');if(!wrap)return;wrap.innerHTML='';
  // Lo que no es el siguiente paso va en Más opciones (29/12/2026): un botón grande arriba.
  const mas=$('masEstado');if(mas)mas.innerHTML='';if($('masPeligro'))$('masPeligro').innerHTML='';
  if(!canManage)return;
  const readyOk=!!current?.readiness?.ok,balance=Number(current?.balance||0);
  const primary=primaryNextStep(d.status,readyOk),skip=secondarySkip(d.status,readyOk),danger=dangerAction(d.status);
  const heldByBalance=!!primary&&primary.to==='delivered'&&balance>0.005;
  if(heldByBalance){
    const p=document.createElement('p');p.className='muted state-help';p.textContent=`Falta cobrar ${money.format(balance)} antes de poder entregar. Registra el cobro en COBRANZA.`;wrap.appendChild(p);
  }else if(primary&&primary.to==='delivered'&&$('pasoAcciones')?.querySelector('[data-paso="entregar"]')){
    // Entregar ya está arriba como el botón del paso: no se repite.
  }else if(primary&&!(primary.to==='ready'&&porEstampar.has(d.id))){
    // Mandar uno por uno a producción va en Más opciones: lo normal es el pedido del viernes.
    const arriba=primary.to==='delivered';
    const b=document.createElement('button');b.type='button';b.className=arriba?'t-btn status-btn':'od-acc status-btn';
    if(arriba)b.textContent=parciales[d.id]?'Entregar lo que falta':'Entregar';else{const a=ACC_ESTADO[primary.to];b.innerHTML=a?accionHtml(...a):accionHtml('check','azul',primary.label,'');}b.addEventListener('click',()=>primary.to==='delivered'?entregaConRecibo(orders.find(x=>x.id===d.id)||d,b):changeStatus(primary.to,primary.label,false));(arriba||!mas?wrap:mas).appendChild(b);
  }
  if(!heldByBalance&&skip&&!(enBodega?.id===d.id&&enBodega.alcanza)){const b=document.createElement('button');b.type='button';b.className='od-acc status-btn';b.innerHTML=accionHtml(...ACC_ESTADO.skip);b.addEventListener('click',()=>changeStatus(skip.to,skip.label,false));(mas||wrap).appendChild(b);}
  if(d.status==='partial_payment'&&!primary){
    const p=document.createElement('p');p.className='muted state-help';p.textContent=`Aún no se puede enviar a producción: ${readinessText(current.readiness)}.`;wrap.appendChild(p);
  }
  if(danger){const b=document.createElement('button');b.type='button';b.className='od-acc peligro status-btn';b.innerHTML=accionHtml(...(ACC_ESTADO[danger.to]||['x','rojo',danger.label,'']));b.addEventListener('click',()=>changeStatus(danger.to,danger.label,true));($('masPeligro')||mas||wrap).appendChild(b);}
  // Sin movimientos no se enseña nada: el paso ya lo dice el tracker.
  $('statusSection')?.classList.toggle('hidden',!wrap.children.length);
}
async function changeStatus(newStatus,label,danger){
  if(!current||!canManage)return;
  const ok=await confirmAction({kicker:'CAMBIAR ESTADO',title:label,message:`El pedido ${current.order.folio} pasará a "${labels[newStatus]||newStatus}". ¿Confirmas?`,confirmText:'Sí, confirmar',danger:!!danger});
  if(!ok)return;
  msg();
  try{await rpc('v2_update_order_status',{organization_id:ctx.organization_id,order_id:current.order.id,new_status:newStatus});await refreshCurrent(current.order.id);msg('Estado actualizado.','success');}
  catch(e){msg(e.message||'No se pudo actualizar el estado.');}
}
const WARRANTY_LABELS={opened:'Abierta',in_repair:'En reparación / reposición',ready:'Lista para entregar',delivered:'Entregada'};
async function renderWarranty(d){
  const section=$('warrantySection');if(!section)return;
  if(!canManage){section.classList.add('hidden');return;}
  let list=[];try{list=await rpc('v2_warranties',{organization_id:ctx.organization_id})||[];}catch{list=[];}
  if(!current||current.order.id!==d.id)return; // el usuario ya cambió de pedido mientras cargaba
  const mine=list.filter(w=>w.order_id===d.id);
  const canOpen=d.status==='delivered';
  let warrantyExpired=false,warrantyDaysLeft=null;
  if(canOpen&&d.delivered_at){
    const msLeft=new Date(d.delivered_at).getTime()+5*24*60*60*1000-Date.now();
    warrantyExpired=msLeft<=0;
    warrantyDaysLeft=Math.max(0,Math.ceil(msLeft/(24*60*60*1000)));
  }
  const canOpenNow=canOpen&&!warrantyExpired;
  if(!canOpen&&!mine.length){section.classList.add('hidden');return;}
  section.classList.remove('hidden');
  const body=$('warrantyBody');
  let html='';
  if(mine.length)html+=`<div class="warranty-list">${mine.map(w=>`<div class="warranty-row"><div><strong>${esc(w.folio)}</strong><span>${esc(w.reason)}</span></div><div class="warranty-row-side"><span class="payment-status">${WARRANTY_LABELS[w.status]||esc(w.status)}</span>${w.status==='ready'?`<button class="secondary mini deliver-warranty" data-id="${esc(w.id)}" type="button">Marcar entregada</button>`:''}</div></div>`).join('')}</div>`;
  if(canOpenNow){
    html+='<button id="openWarrantyBtn" class="secondary" type="button">Abrir garantía de una pieza</button><div id="warrantyForm" class="hidden"></div>';
    if(warrantyDaysLeft!==null)html+=`<p class="muted state-help">Quedan ${warrantyDaysLeft} día(s) para abrir garantía sobre este pedido.</p>`;
  }else if(canOpen&&warrantyExpired){
    html+='<p class="muted state-help">La ventana de garantía (5 días desde la entrega) ya venció para este pedido.</p>';
  }
  body.innerHTML=html;
  body.querySelectorAll('.deliver-warranty').forEach(b=>b.addEventListener('click',()=>deliverWarranty(b.dataset.id)));
  if(canOpenNow)$('openWarrantyBtn')?.addEventListener('click',toggleWarrantyForm);
}
function toggleWarrantyForm(){
  const wrap=$('warrantyForm');if(!wrap)return;
  if(!wrap.classList.contains('hidden')){wrap.classList.add('hidden');wrap.innerHTML='';return;}
  const items=current?.items||[];
  wrap.innerHTML=`<div class="warranty-items">${items.map(i=>`<label class="warranty-item-pick"><input type="checkbox" value="${esc(i.id)}"> ${esc(i.description)}</label>`).join('')}</div><textarea id="warrantyReason" maxlength="200" placeholder="¿Qué falló? (obligatorio)"></textarea><button id="submitWarranty" class="primary" type="button">Registrar garantía</button><div id="warrantyMessage" class="inline-message hidden"></div>`;
  wrap.classList.remove('hidden');
  $('submitWarranty').addEventListener('click',submitWarranty);
}
async function submitWarranty(){
  const reason=$('warrantyReason').value.trim();
  const picked=[...document.querySelectorAll('.warranty-item-pick input:checked')].map(i=>({order_item_id:i.value}));
  const wm=$('warrantyMessage');const setWm=(t,type='error')=>{if(!wm)return;wm.textContent=t;wm.dataset.type=type;wm.classList.toggle('hidden',!t);};
  if(reason.length<3){setWm('Escribe qué falló.');return;}
  if(!picked.length){setWm('Selecciona al menos una pieza.');return;}
  const ok=await confirmAction({kicker:'GARANTÍA',title:'Abrir garantía',message:`Se abrirá una garantía para ${picked.length} ${picked.length===1?'pieza':'piezas'} de ${current.order.folio}.`,confirmText:'Sí, abrir'});
  if(!ok)return;
  const btn=$('submitWarranty');btn.disabled=true;
  try{await rpc('v2_open_warranty',{organization_id:ctx.organization_id,order_id:current.order.id,reason,items:picked});await refreshCurrent(current.order.id);}
  catch(e){setWm(e.message||'No se pudo abrir la garantía.');btn.disabled=false;}
}
async function deliverWarranty(id){
  const ok=await confirmAction({kicker:'GARANTÍA',title:'Marcar entregada',message:'¿Confirmas que ya se entregó la pieza de reposición al Tanner?',confirmText:'Sí, entregada'});
  if(!ok)return;
  try{await rpc('v2_deliver_warranty',{organization_id:ctx.organization_id,warranty_id:id});await refreshCurrent(current.order.id);}
  catch(e){msg(e.message||'No se pudo marcar como entregada.');}
}
/* Agrupación de kits/paquetes: cuando un pedido viene de un kit (app.product_bundles), el
   backend reparte el precio del kit entre varias filas de order_items (una por prenda) para
   que producción y finanzas tengan costo/talla por pieza. Mostrar esas filas sueltas con su
   precio "derivado" confunde — el cliente compró UN kit a UN precio, no N prendas sueltas.
   Detectamos el grupo por 'kitInstanceId' (pedidos migrados del sistema anterior) o 'bundleId'
   (pedidos nuevos desde la tienda pública); el nombre visible sale de 'esPaquete' o 'bundleName'.
   Las piezas se siguen editando una por una (cada una puede tener su propia talla). */
function kitKey(i){const a=i.attributes||{};return a.bundleId||a.kitInstanceId||null;}
function kitLabel(i){const a=i.attributes||{};return a.bundleName||a.esPaquete||'Kit';}
function collapseDrawerSections(){['paymentHistoryWrap'].forEach(id=>$(id)?.classList.add('hidden'));cierraMas(false);['togglePaymentHistory'].forEach(id=>{const b=$(id);if(!b)return;b.setAttribute('aria-expanded','false');b.classList.remove('open');});}
/* Premio por puntualidad: 20% en el kit con SU código (h74, TC-146).
   Presidencia: "un código en la tienda, con vigencia y trazabilidad;
   automático del 1 de junio al 31 de agosto; si no, se pierde". El pedido del
   Tanner dice si tiene código y lo aplica con un toque (v2_apply_order_code,
   el mismo camino que la tienda en línea: valida vigencia y que sea un uso). */
const corta=f=>f?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short'}).format(new Date(`${String(f).slice(0,10)}T12:00:00`)).replace('.',''):'';
async function pintaPremioKit(d){
  const box=$('orderPremio');if(!box)return;box.classList.add('hidden');box.innerHTML='';
  if(!d?.player_id)return;
  let z=null;const anio=new Date(d.created_at||Date.now()).getFullYear();
  try{z=await rpc('v2_punctuality_status',{organization_id:ctx.organization_id,player_id:d.player_id,year:anio});}catch{return;}
  if(current?.order?.id!==d.id||z?.kit?.state!=='ganado')return;
  const k=z.kitCode,abierto=['draft','pending_payment','partial_payment'].includes(d.status)&&!(Number(d.discount||0)>0);
  let txt='',boton='';
  if(!k)txt=`<strong>Ganó 20% por puntualidad</strong><small>Su código llega el 1 de junio y vale hasta el 31 de agosto.</small>`;
  else if(k.used)txt=`<strong>Premio por puntualidad usado</strong><small>Su código ${esc(k.code)} se usó en ${esc(k.orderFolio||'otro pedido')}.</small>`;
  else if(k.expired)txt=`<strong>Su código de puntualidad venció</strong><small>${esc(k.code)} valía hasta el ${esc(corta(k.endsOn))}.</small>`;
  else{
    txt=`<strong>Tiene su código de puntualidad: ${esc(k.code)}</strong><small>20% en el kit · vale del ${esc(corta(k.startsOn))} al ${esc(corta(k.endsOn))} · un solo uso.</small>`;
    if(abierto)boton=`<button type="button" data-premio-kit="${esc(k.code)}">Aplicar código</button>`;
  }
  box.innerHTML=`<span>${txt}</span>${boton}`;box.classList.remove('hidden');
  box.querySelector('[data-premio-kit]')?.addEventListener('click',async e=>{
    const b=e.currentTarget;b.disabled=true;b.textContent='Un momento…';
    try{await rpc('v2_apply_order_code',{organization_id:ctx.organization_id,order_id:d.id,code:k.code});await openOrder({id:d.id});}
    catch(err){b.disabled=false;b.textContent='Aplicar código';box.insertAdjacentHTML('beforeend',`<small class="order-premio-error">${esc(String(err?.message||'No se pudo aplicar.'))}</small>`);}
  });
}
async function openOrder(o){if(o&&ABIERTOS.includes(o.status))pideLigaConf(o.id);
  current=await rpc('v2_order_detail',{organization_id:ctx.organization_id,order_id:o.id});details.set(o.id,current);otroPagador=false;cobroAbierto=false;
  const d=current.order;
  $('orderFolio').textContent=d.folio;
  $('orderMeta').textContent=fmt(d.created_at);
  $('orderTotal').textContent=money.format(Number(d.total||0));
  // Código de la tienda (h46): con cuál se pidió y cuánto descontó.
  const conCodigo=Number(d.discount||0)>0||d.store_code_id;
  $('orderCodigo')?.classList.toggle('hidden',!conCodigo);
  if(conCodigo&&$('orderCodigo'))$('orderCodigo').textContent=`${d.discount_reason||'Descuento'}${Number(d.discount||0)>0?` · −${money.format(Number(d.discount))} (antes ${money.format(Number(d.subtotal||0))})`:' · con regalo'}`;
  $('orderStatusLabel').className='order-status hidden '+esc(d.status);$('orderStatusLabel').textContent=labels[d.status]||d.status;
  if(enBodega?.id!==d.id)enBodega=null;renderTracker(d.status);pintaPaso();miraBodega(d);
  $('customerName').textContent=d.customer_name||'Sin nombre';
  const wa=waLink(d.customer_phone);
  $('customerContact').textContent=[d.customer_phone,d.customer_email].filter(Boolean).join(' · ')||'Sin contacto';
  $('customerWa').innerHTML=(wa?`<a class="whatsapp-btn" href="${esc(wa)}" target="_blank" rel="noopener">${WA_ICON}WhatsApp</a>`:'');
  renderReview(d);
  pintaResumen();
  pintaJugadorDelPedido(d);
  pintaPremioKit(d);
  renderProfitability();renderPaymentPlan(d);renderPayments(d);renderReadiness();renderStateActions(d);renderWarranty(d);
  renderBusinessMetrics(orders.filter(vigente));render();msg();collapseDrawerSections();
  $('backdrop').classList.remove('hidden');$('drawer').classList.remove('hidden');
}
/* ¿De qué niño es? (Presidencia, 11/10/2026: "que pidan sin cuenta y ya
   después nosotros se lo apuntamos a su hijo"). Sugiere por el teléfono del
   tutor, el nombre del jersey y el apellido; se liga en un toque. */
let jugadorBusca=0;
let jugadorAbierto=null;
async function pintaJugadorDelPedido(d,q=''){
  const box=$('orderPlayer');if(!box)return;const id=d.id,turno=++jugadorBusca;
  if(!q)box.innerHTML='<p class="muted op-cargando">Buscando de quién es…</p>';
  let r;try{r=await rpc('v2_order_player',{organization_id:ctx.organization_id,order_id:id,query:q||null});}catch{r=null;}
  if(!r){box.innerHTML='';return;}
  if(turno!==jugadorBusca||current?.order?.id!==id)return;
  if(!q){current.linked=r.linked||null;pintaCobro();}
  const puede=r.canWrite&&canWrite;
  const opcion=s=>`<li><span><b>${esc(s.name)}</b><small>${esc([s.category,s.reason].filter(Boolean).join(' · '))}</small></span>${puede?`<button type="button" class="secondary mini" data-liga="${esc(s.id)}">Ligar</button>`:''}</li>`;
  if(r.linked&&!q){
    box.innerHTML=`<div class="op-ligado"><span>Para <b>${esc(r.linked.name)}</b>${r.linked.category?` · ${esc(r.linked.category)}`:''}</span>${puede?'<button type="button" class="op-link" data-cambia>Cambiar</button>':''}</div><div class="op-cambio hidden"></div>`;
    box.querySelector('[data-cambia]')?.addEventListener('click',()=>{const c=box.querySelector('.op-cambio');c.classList.remove('hidden');c.innerHTML=buscador();cablea(box,d);});
    return;
  }
  /* Una pregunta en un renglón (30/12/2026); lo demás sale con "Otro". */
  const sug=r.suggestions||[],noEs=etapas[id]?.tanner?.tipo==='no_tanner';
  if(q)jugadorAbierto=id;
  const abierto=jugadorAbierto===id,uno=!q&&!noEs?sug[0]:null,resto=uno?sug.slice(1):sug;
  box.innerHTML=`<div class="op-pregunta"><span>${noEs?'No es para un Tanner':uno?`¿Es para <b>${esc(uno.name)}</b>?<small>${esc([uno.category,uno.reason].filter(Boolean).join(' · '))}</small>`:'¿Para qué niño es?'}</span>${puede?`${uno?`<button type="button" class="si" data-liga="${esc(uno.id)}">Sí</button>`:''}<button type="button" data-otro aria-expanded="${abierto}">${uno?'Otro':noEs?'Cambiar':'Buscar'}</button>`:''}</div>
    ${puede?`<div class="op-mas${abierto?'':' hidden'}">${buscador(q)}${resto.length?`<ul class="op-sugerencias">${resto.map(opcion).join('')}</ul>`:q?'<p class="muted">No encontramos a nadie con ese nombre.</p>':''}${noEs?'':'<button type="button" class="op-link" data-no-tanner>No es para un Tanner</button>'}</div>`:''}`;
  cablea(box,d);
  if(q){const inp=box.querySelector('.op-buscar');inp?.focus();inp?.setSelectionRange?.(q.length,q.length);}
  function buscador(v=''){return `<input class="op-buscar" type="search" placeholder="Buscar al niño por nombre" value="${esc(v)}" autocomplete="off">`;}
}
function cablea(box,d){
  const inp=box.querySelector('.op-buscar');let t=0;
  inp?.addEventListener('input',()=>{clearTimeout(t);t=setTimeout(()=>pintaJugadorDelPedido(d,inp.value.trim()),250);});
  box.onclick=async e=>{
    const o=e.target.closest('[data-otro]');if(o){const m=box.querySelector('.op-mas'),ver=m.classList.toggle('hidden');jugadorAbierto=ver?null:d.id;o.setAttribute('aria-expanded',String(!ver));if(!ver)m.querySelector('.op-buscar')?.focus();return;}
    const nt=e.target.closest('[data-no-tanner]');
    if(nt){const ok=await window.tosConfirm({kicker:'NO ES TANNER',title:'¿No es para un Tanner?',message:'Por ejemplo un abuelo o un aficionado. Queda registrado con tu nombre.',confirmText:'Sí, no es Tanner'});if(!ok)return;nt.disabled=true;
      try{await rpc('v2_order_not_tanner',{organization_id:ctx.organization_id,order_id:d.id,value:true});jugadorAbierto=null;await refreshCurrent(d.id);msg('Quedó: no es para un Tanner.','success');}catch(err){nt.disabled=false;msg(err.message||'No se pudo marcar.');}return;}
    const b=e.target.closest('[data-liga]');if(!b)return;b.disabled=true;
    try{await rpc('v2_link_order_player',{organization_id:ctx.organization_id,order_id:d.id,player_id:b.dataset.liga});jugadorAbierto=null;await refreshCurrent(d.id);msg('Pedido ligado al niño.','success');}
    catch(err){b.disabled=false;msg(err.message||'No se pudo ligar.');}};
}
function reviewMsg(t='',type='error'){const e=$('reviewMessage');if(!e)return;e.textContent=t;e.dataset.type=type;e.classList.toggle('hidden',!t);}
/* Un botón a la vez (30/12/2026): primero preguntar, luego "Ya confirmó".
   Mandar el mensaje ya no cuenta como revisado: eso lo dice la familia. Que ya
   se preguntó se recuerda en este equipo. */
const PREG='tos-pedidos-preguntados';
const leePreg=()=>{try{return JSON.parse(localStorage.getItem(PREG)||'{}')||{};}catch{return {};}};
const preguntado=id=>leePreg()[id]||null;
function anotaPreg(id,si){const m=leePreg();if(si)m[id]=new Date().toISOString();else delete m[id];
  const ult=Object.entries(m).sort((a,b)=>String(b[1]).localeCompare(String(a[1]))).slice(0,200);
  try{localStorage.setItem(PREG,JSON.stringify(Object.fromEntries(ult)));}catch{}}
function porConfirmarCon(d){
  if(!ABIERTOS.includes(d.status))return false;if(porRevisar.has(d.id))return true;
  if(hayConfirmacion())return !confDe(d)?.vigente||!!etapas[d.id]?.cambio?.nota;
  return (current?.readiness?.missing||[]).includes('número sin confirmar');
}
function renderReview(d){
  const sec=$('reviewSection');if(!sec)return;const ver=porConfirmarCon(d);sec.classList.toggle('hidden',!ver);reviewMsg();
  const nota=$('reviewCambio'),cambio=etapas[d.id]?.cambio?.nota;nota.classList.toggle('hidden',!cambio);nota.textContent=cambio?`«${cambio}»`:'';
  if(!ver)return;
  const tel=!!ligaWhatsApp(d.customer_phone),ya=!!preguntado(d.id)||!!cambio||!tel;
  const b=$('confirmWhatsApp'),l=$('markReviewed');
  b.dataset.hace=ya?'confirma':'pregunta';b.textContent=cambio?'Ya quedó el cambio':ya?'Ya confirmó':'Preguntar por WhatsApp';
  l.dataset.hace=ya?'pregunta':'confirma';l.textContent=ya?'Volver a preguntar':'Ya me confirmó';
  l.classList.toggle('hidden',ya&&!tel);b.disabled=l.disabled=!canWrite;
  if(!canWrite)reviewMsg('Tu rol puede ver la Tienda pero no confirmar pedidos.');
  else if(!tel)reviewMsg('Este pedido no trae teléfono: confírmalo en persona.');
  revisaNumeros(d);
}
/* D (Presidencia, 09/10/2026): el número que pidió la familia se revisa antes
   de confirmar. El servidor busca al Tanner (por el pedido o por el teléfono
   del tutor) y dice si el número es suyo, es de otro niño de su categoría o
   está libre; si está libre y el Tanner no tiene, se le asigna en un toque. */
const NIVEL_NUM={ok:'ok',atencion:'atencion',mal:'mal'};
let numerosSeq=0;
async function revisaNumeros(d){
  const ul=$('reviewNumeros');if(!ul)return;const seq=++numerosSeq;
  ul.classList.add('hidden');ul.innerHTML='';
  let r=null;try{r=await rpc('v2_order_number_check',{organization_id:ctx.organization_id,order_id:d.id});}catch{return;}
  if(seq!==numerosSeq||current?.order?.id!==d.id)return;
  const avisos=Array.isArray(r?.avisos)?r.avisos:[];if(!avisos.length)return;
  const tanner=id=>(r.tanners||[]).find(t=>t.id===id);
  ul.innerHTML=avisos.map(a=>{const t=tanner(a.playerId);const asignar=a.asignable&&canWrite&&t&&!t.jersey;
    return `<li class="review-num ${NIVEL_NUM[a.nivel]||'atencion'}"><span>${esc(a.texto)}</span>${asignar?`<button type="button" class="secondary mini" data-asigna="${esc(a.playerId)}" data-num="${esc(a.numero)}">Asignar #${esc(a.numero)} a ${esc(t.firstName||'')}</button>`:''}</li>`;}).join('');
  ul.classList.remove('hidden');
  ul.querySelectorAll('[data-asigna]').forEach(b=>b.addEventListener('click',async()=>{b.disabled=true;
    try{await rpc('v2_assign_jersey',{organization_id:ctx.organization_id,player_id:b.dataset.asigna,number:b.dataset.num});revisaNumeros(d);}
    catch(e){b.disabled=false;reviewMsg(e.message||'No se pudo asignar el número.');}}));
}
/* "Ya confirmó" confirma talla, nombre, número y manga, y lo da por revisado.
   Si se le preguntó por WhatsApp queda así de un toque; si no, se pregunta cómo. */
async function yaConfirmo(btn){
  if(!current||!canWrite)return;const d=current.order,id=d.id;
  if(hayConfirmacion()){
    if(!preguntado(id)){abreConfirmar(orders.find(o=>o.id===id)||d);return;}
    btn.disabled=true;
    try{await rpc('v2_confirm_order',{organization_id:ctx.organization_id,order_id:id,via:'grupo'});anotaPreg(id,false);await refreshCurrent(id);msg('Confirmado por WhatsApp.','success');}
    catch(e){btn.disabled=false;reviewMsg(e.message||'No se pudo confirmar.');}
    return;
  }
  btn.disabled=true;
  try{
    if((current.readiness?.missing||[]).includes('número sin confirmar'))await rpc('v2_confirm_order_number',{organization_id:ctx.organization_id,order_id:id,confirmed:true});
    if(porRevisar.has(id)){await rpc('v2_mark_order_reviewed',{organization_id:ctx.organization_id,order_id:id});porRevisar.delete(id);}
    anotaPreg(id,false);await refreshCurrent(id);msg('Pedido confirmado.','success');
  }catch(e){btn.disabled=false;reviewMsg(e.message||'No se pudo confirmar.');}
}
const haceRevision=e=>{const b=e.currentTarget;if(b.dataset.hace==='confirma')yaConfirmo(b);else preguntaWhatsApp();};
/* La ventana de WhatsApp se abre en el mismo toque (si no, el navegador del
   teléfono la bloquea). */
function preguntaWhatsApp(){if(!current||!canWrite)return;const d=current.order;const texto=conLigaConf(mensajeConfirmacion({order:d,items:current.items||[],info:clubCfg?.paymentInstructions,club:clubCfg?.name||ctx.organization_name||'el club',yo:ctx.display_name}),d.id);const url=ligaWhatsApp(d.customer_phone,texto);if(!url)return;window.open(url,'_blank','noopener');anotaPreg(d.id,true);renderTracker(d.status);renderReview(d);}
function close(){cierraMas(false);current=null;piezaAbierta=null;$('backdrop').classList.add('hidden');$('drawer').classList.add('hidden');msg();payMsg();}async function refreshCurrent(orderId){details.delete(orderId);await load();const o=orders.find(x=>x.id===orderId);if(o)await openOrder(o);else close();}
async function postPayment(){if(!current||!canWrite)return;const d=current.order,amount=Number($('paymentAmount').value||0),balance=Number(current.balance||0),payerType=$('paymentPayerType').value,payerName=$('paymentPayer').value.trim();if(!Number.isFinite(amount)||amount<=0){payMsg('Captura un monto mayor a cero.');return;}if(amount>balance+0.005){payMsg(`El pago excede el saldo de ${money.format(balance)}.`);return;}if(payerType==='sponsor'&&!payerName){payMsg('Indica el nombre del patrocinador.');return;}const btn=$('savePayment');btn.disabled=true;payMsg();try{await rpc('v2_post_order_payment_attributed',{organization_id:ctx.organization_id,order_id:d.id,amount,payment_date:$('paymentDate').value||new Date().toISOString().slice(0,10),method:$('paymentMethod').value||'other',reference:$('paymentReference').value.trim()||null,payer_type:payerType,payer_name:payerName||d.customer_name||null,idempotency_key:`order-${d.id}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`});await refreshCurrent(d.id);payMsg('Pago registrado con pagador y estado actualizado.','success');}catch(e){payMsg(e.message||'No se pudo registrar el pago.');}finally{btn.disabled=!canWrite;}}
function setupToggle(btnId,wrapId){const btn=$(btnId),wrap=$(wrapId);if(!btn||!wrap)return;btn.addEventListener('click',()=>{const nowHidden=wrap.classList.toggle('hidden');btn.setAttribute('aria-expanded',String(!nowHidden));btn.classList.toggle('open',!nowHidden);});}
setupToggle('togglePaymentHistory','paymentHistoryWrap');
$('paymentPayerType').addEventListener('change',()=>{if($('paymentPayerType').value==='guardian'&&current)$('paymentPayer').value=current.order.customer_name||'';});$('statusFilter').addEventListener('change',()=>{ponVista('pasos');render();renderReviewBanner();});$('tVista')?.addEventListener('click',e=>{const b=e.target.closest('[data-vista]');if(!b||b.dataset.vista===vista)return;ponVista(b.dataset.vista);render();renderReviewBanner();});$('orderList')?.addEventListener('click',e=>{const b=e.target.closest('[data-ir-paso]');if(!b)return;ponVista('pasos');$('statusFilter').value=b.dataset.irPaso;render();renderReviewBanner();$('tSeg')?.scrollIntoView({behavior:'smooth',block:'start'});});$('tSeg')?.addEventListener('click',e=>{const tf=e.target.closest('[data-todos-f]');if(tf){todosF=tf.dataset.todosF;ponVista('todos');render();renderReviewBanner();return;}const b=e.target.closest('[data-f]');if(!b)return;if(vista==='pasos'&&$('statusFilter').value===b.dataset.f){todosF='vivos';ponVista('todos');}else{ponVista('pasos');$('statusFilter').value=b.dataset.f;}render();renderReviewBanner();});$('orderResumen')?.addEventListener('submit',e=>{const f=e.target.closest('[data-forma-pieza]');if(f){e.preventDefault();guardaPieza(f);}});
$('orderResumen')?.addEventListener('change',e=>{if(e.target.name==='sinNumero'){const n=e.target.form.elements.numero;n.disabled=e.target.checked;if(e.target.checked)n.value='';else n.focus();}});
$('orderResumen')?.addEventListener('input',e=>{if(e.target.name==='numero')e.target.value=e.target.value.replace(/\D/g,'').slice(0,3);});
$('orderResumen')?.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('[data-edita-pieza]')){e.preventDefault();e.target.click();}});
$('orderResumen')?.addEventListener('click',e=>{const ed=!e.target.closest('[data-manga-item],[data-num-confirma],[data-num-deshacer],[data-confirma-pedido],.t-pieza-forma')&&e.target.closest('[data-edita-pieza]');if(ed){piezaAbierta=ed.dataset.editaPieza;pintaResumen().then(()=>$('orderResumen').querySelector('.t-pieza-forma input')?.focus());return;}
  if(e.target.closest('[data-cancela-pieza]')){piezaAbierta=null;pintaResumen();return;}
  const m=e.target.closest('[data-manga-item]');if(m){cambiaManga(m.dataset.mangaItem,m.dataset.m,m);return;}const c=e.target.closest('[data-num-confirma],[data-num-deshacer]');if(c&&current){const o=orders.find(x=>x.id===current.order.id);if(o)confirmaNumero(o,!!c.dataset.numConfirma,c);}});$('orderDatos')?.addEventListener('change',e=>{if(e.target.id==='tAtendio')cambiaAtendio(e.target.value);});$('orderSearch').addEventListener('input',render);$('closeDrawer').addEventListener('click',close);$('backdrop').addEventListener('click',close);$('savePayment').addEventListener('click',postPayment);$('noPagado')?.addEventListener('click',noPagado);$('telProveedor')?.addEventListener('click',cambiaTelProveedor);pintaTelProveedor();$('cobrarPedido').addEventListener('click',cobrar);$('otroPagador').addEventListener('click',()=>{otroPagador=true;cobrar();});$('confirmWhatsApp')?.addEventListener('click',haceRevision);$('markReviewed')?.addEventListener('click',haceRevision);$('statusFilter').addEventListener('change',renderReviewBanner);boot().catch(e=>{$('deniedText').textContent=e.message;show('deniedView');});
// === Eliminar pedido — solo Presidencia (agregado) ===
(function(){
  function inject(){
    var drawer=$('masDetalles')||$('drawer'); if(!drawer||$('dangerZone'))return;
    var sec=document.createElement('section');
    sec.id='dangerZone'; sec.style.display='none';
    sec.className='od-grupo'; sec.innerHTML='<button id="deleteOrder" type="button" class="od-acc peligro">'+accionHtml('basura','rojo','Eliminar pedido','Si tiene pagos, primero cancélalo o reembólsalo')+'</button>'
      +'<div id="deleteMessage" class="inline-message hidden" style="margin-top:8px"></div>';
    drawer.appendChild(sec);
    $('deleteOrder').addEventListener('click', async function(){
      if(!current) return;
      var motivo = await window.tosPrompt({kicker:'CORRECCIONES',title:'Eliminar pedido',message:'Esto quita el pedido de la lista y queda en la bitácora con tu nombre.',placeholder:'¿Por qué se elimina?',required:true,requiredText:'Escribe el motivo.',confirmText:'Sí, eliminar',danger:true,maxlength:200});
      if(!motivo) return;
      var b=$('deleteOrder'); b.disabled=true;
      try{
        await rpc('v2_delete_order',{organization_id:ctx.organization_id, order_id:current.order.id, reason:motivo});
        close(); await load();
      }catch(e){
        var m=$('deleteMessage'); m.textContent=(e&&e.message)||'No se pudo eliminar el pedido'; m.classList.remove('hidden');
      }finally{ b.disabled=false; }
    });
  }
  var t=setInterval(function(){
    if(typeof ctx!=='undefined' && ctx){
      inject();
      muestraZona();
      clearInterval(t);
    }
  },300);
})();
 
