import {bootstrapProtectedShell,rpc,money,$,moduleAccess,setShellHealth,supabase,shellIcon} from '/v2/shell.js';
import { ESTADO_DINERO } from '/v2/estados.js';
import { usaFuncion } from '/v2/analitica-uso.js';
import {getSignedPhotoUrls} from '/v2/photo-cache.js';
import {etiquetaCondicion,condicionDeFila,estadoVigencia,desglose,aCobrarHoy,
        motivoDeFila,etiquetaDeMotivo,
        tiposDeBeneficio,filtra,totales,beneficiosSoloEtiqueta,
        COLUMNAS_REPORTE,filaDeReporte,resumenDeReporte,textoDeFiltros,
        nombreDeArchivo} from '/v2/taquilla/montos.js';
import {estadoDe,validacionDe,accionesPara,requiereMotivo,diferenciaDe,
        filtra as filtraConcilia,lineaDeHistorial,pendientesReales,metodoDe,mesDe,fechaCorta as fechaPago,registradoDe,agrupaPorDia,iniciales}
  from '/v2/taquilla/conciliacion.js';
import {abrirCobro,esCuentaCompartida} from '/v2/cobro/hoja.js';
import {leeMonto,leeMontoOpcional,escribeMonto,parteDe,resta} from '/v2/dinero.js?v=20261113a';
import {preparaCobro,ligaDeCobro} from '/v2/cobranza-whatsapp.js';
import {conLigaDePago} from '/v2/liga-de-pago.js';
import {resumenCobranza,filtraCobranza,textoEstado,misionCobranza,barraCobranza} from '/v2/taquilla/cobranza.js';
import {pegaSelector} from '/v2/beneficiarios.js';
import {ICONOS_RUBRO} from '/v2/rubros.js';
import {faltaQuien,ordenaCategorias,textoBoton,fechaDe,conceptoSugerido,diasAtras,OTRA,INGRESOS_FRECUENTES} from '/v2/taquilla/pagar.js';

const boot=await bootstrapProtectedShell({active:'taquilla',title:'Taquilla'});
if(!boot)throw new Error('No access');
const {ctx,navigation}=boot;
const org=ctx.organization_id;
// A quién se le pagó: Staff y proveedores de la lista (h102).
pegaSelector($('expenseWho'),{rpc,org});
// Corregir pedidos y cobros (h32): Presidencia o quien tenga el permiso personal.
let puedeCorregir=ctx.role==='Presidencia';
rpc('v2_can_correct',{organization_id:ctx.organization_id}).then(v=>{if(!!v!==puedeCorregir){puedeCorregir=!!v;try{renderMovements?.();}catch{}}}).catch(()=>{});
// Íconos de línea para la conciliación (regla del club: sin emojis).
const ICONO_BANCO='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10 12 4l9 6"/><path d="M5 10v8"/><path d="M10 10v8"/><path d="M14 10v8"/><path d="M19 10v8"/><path d="M3 20h18"/></svg>';
const ICONO_EFECTIVO='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4"/><path d="M18 10v4"/></svg>';
const canCashWrite=moduleAccess(navigation,'taquilla',true)||moduleAccess(navigation,'cobranza',true);
const canAccountingWrite=moduleAccess(navigation,'contabilidad',true);
// Pagar ya no depende exclusivamente de Contabilidad: quien opera esta caja (Taquilla RW) también puede pagar.
const canPayWrite=canCashWrite||canAccountingWrite;
// Cobranza es información sensible del club: en Taquilla sólo la ven
// Presidencia y Operaciones (con permiso de Cobranza), y siempre detrás de un
// toque. El módulo 'cobranza' (adeudos al buscar un Tanner para cobrar) sigue
// habilitado para el rol Taquilla como hasta ahora.
const canViewCollections=moduleAccess(navigation,'cobranza',false)&&['Presidencia','Operaciones'].includes(ctx.role);
// Quien sólo atiende la ventanilla (rol Taquilla) cobra y paga; no consulta
// paneles del club.
const soloVentanilla=ctx.role==='Taquilla';
let snapshot=null,billingPlayers=[],collectMode='player',canViewLedger=true,receivables=[],collectionsFilter='all',collectionsExpanded=false;
// El selector "Ver" se arma hasta el final del archivo, cuando ya existen los
// permisos de cada vista. applyLedgerVisibility corre antes de eso durante el
// arranque, así que pregunta por esta bandera en vez de romperse.
let vistasListas=false,vistaActual=null;
const COLLECTIONS_COLLAPSED_LIMIT=12;

const isoToday=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=prefix=>globalThis.crypto?.randomUUID?`${prefix}:${org}:${crypto.randomUUID()}`:`${prefix}:${org}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
const methodLabel=v=>({cash:'Efectivo',efectivo:'Efectivo',transfer:'Transferencia',transferencia:'Transferencia',card:'Tarjeta',tarjeta:'Tarjeta'}[String(v||'').toLowerCase()]||v||'Otro');
const safe=(p,fallback=null)=>p.catch(e=>{console.warn('cobranza widget',e);return fallback;});

function message(id,text='',type='error'){const el=$(id);if(!el)return;el.textContent=text;el.dataset.type=type;el.classList.toggle('hidden',!text);}
function modal(id,open){$('modalBackdrop').classList.toggle('hidden',!open);$(id).classList.toggle('hidden',!open);document.body.classList.toggle('cashier-modal-open',open);}
// Cierra CUALQUIER modal de esta pantalla. Antes la lista estaba escrita a
// mano, asi que cada modal nuevo nacia sin poder cerrarse: le pasaba al de
// tarifas y al de conciliacion.
function closeModals(){document.querySelectorAll('.cashier-modal').forEach(el=>el.classList.add('hidden'));$('modalBackdrop').classList.add('hidden');document.body.classList.remove('cashier-modal-open');resetCollectForm();resetExpenseForm();}
/* Los montos se escriben con centavos (13/11/2026). Un campo de texto con
   teclado de números: el navegador ya no contesta "Ingresa un valor válido";
   el motivo se dice en español y el campo queda marcado. Al salir del campo se
   acomoda lo escrito ("$1,299.5" queda "1299.50"). */
const CAMPOS_DE_MONTO=['collectAmount','collectExpected','tiendaAmount','generalAmount','expenseAmount','editAmount'];
function montoDe(id,op={},opcional=false){
  const campo=$(id),r=(opcional?leeMontoOpcional:leeMonto)(campo.value,op);
  if(!r.ok){campo.setAttribute('aria-invalid','true');campo.focus();throw new Error(r.error);}
  campo.removeAttribute('aria-invalid');return r.valor;
}
CAMPOS_DE_MONTO.forEach(id=>{const c=$(id);if(!c)return;
  c.addEventListener('input',()=>c.removeAttribute('aria-invalid'));
  c.addEventListener('blur',()=>{const r=leeMonto(c.value);if(r.ok)c.value=escribeMonto(r.valor);});});
function resetCollectForm(){
  collectQue='';
  $('collectForm').reset();
  $('collectPlayer').value='';$('collectPlayerSearch').value='';
  $('collectPorQue')?.classList.add('hidden');
  $('playerFields')?.classList.add('solo-busca');
  $('collectPlayerClear')?.classList.add('hidden');$('collectPlayerResults')?.classList.add('hidden');$('collectPlayerResults').innerHTML='';
  $('collectDate').value=isoToday();
  $('generalPlayer').value='';$('generalPlayerSearch').value='';
  $('generalPlayerClear')?.classList.add('hidden');$('generalPlayerResults')?.classList.add('hidden');$('generalPlayerResults').innerHTML='';
  $('generalDate').value=isoToday();
  $('generalCategoryOtherWrap')?.classList.add('hidden');
  $('generalTiendaAviso')?.classList.add('hidden');
  $('tiendaPlayer').value='';$('tiendaPlayerSearch').value='';$('tiendaOrder').value='';
  $('tiendaPlayerClear')?.classList.add('hidden');$('tiendaPlayerResults')?.classList.add('hidden');
  $('tiendaDate').value=isoToday();$('tiendaCobro').classList.add('hidden');
  if($('gafeteFields')){
    ['gafetePlayer','gafetePlayerSearch','gafetePase','gafeteNombre','gafetePlaca','gafeteVehiculo','gafeteReference'].forEach(id=>{$(id).value='';});
    $('gafeteTipo').value='tanner';gafeteNuevo=false;
    $('gafetePlayerClear')?.classList.add('hidden');$('gafetePlayerResults')?.classList.add('hidden');
    $('gafeteNuevo').classList.add('hidden');$('gafeteCobro').classList.add('hidden');
    $('generalGafeteAviso')?.classList.add('hidden');
  }
  recuerdaQuien();
  flujoIngreso?.reinicia();
  setCollectMode('player');
  message('collectMessage');
}
function resetExpenseForm(){
  $('expenseForm').reset();if($('expenseWho'))$('expenseWho').dataset.libre='';
  $('expenseDate').value=isoToday();
  $('expenseCategoryOtherWrap')?.classList.add('hidden');
  message('expenseMessage');
  flujoPago?.reinicia();
}
/* Pagar y Cobrar, con el mismo diseño (24/12/2026): el monto en grande, las
   categorías y el método como botones, Hoy / Ayer / Otro día, y un botón que
   dice exactamente qué se va a registrar. Los <select> de siempre siguen ahí,
   ocultos: lo que se guarda no cambia. */
const ICONOS_DINERO={
  ...ICONOS_RUBRO,
  'Nómina profesores':'<circle cx="12" cy="7" r="3.5"/><path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7"/>',
  'Profesor de porteros':'<path d="M7 21v-7a2 2 0 0 1 4 0V6a1.5 1.5 0 0 1 3 0v6"/><path d="M14 8a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7"/>',
  'Academia · Academia de porteros':'<path d="M7 21v-7a2 2 0 0 1 4 0V6a1.5 1.5 0 0 1 3 0v6"/><path d="M14 8a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7"/>',
  'Utilería':'<path d="M12 3 6 20h12L12 3z"/><path d="M8.5 13h7"/>',
  'Renta cancha':'<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M12 5v14"/><circle cx="12" cy="12" r="2.5"/>',
  'Renta de cancha':'<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M12 5v14"/><circle cx="12" cy="12" r="2.5"/>',
  'Proveedor':'<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
  'Merchandising':'<path d="M8 4 4 7l2 3 2-1v11h8V9l2 1 2-3-4-3c-.6 1.2-2 2-4 2s-3.4-.8-4-2z"/>',
  'Uniforme':'<path d="M8 4 4 7l2 3 2-1v11h8V9l2 1 2-3-4-3c-.6 1.2-2 2-4 2s-3.4-.8-4-2z"/>',
  'Pedido Tienda':'<path d="M8 4 4 7l2 3 2-1v11h8V9l2 1 2-3-4-3c-.6 1.2-2 2-4 2s-3.4-.8-4-2z"/>',
  'Torneo':'<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>',
  'Arbitraje':'<path d="M4 9h9a4 4 0 1 1-4 4"/><circle cx="9" cy="13" r="1.2"/><path d="M13 9V6h3"/>',
  'Patrocinio':'<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9L12 3z"/>',
  'Curso de Verano':'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
};
const iconoDinero=c=>`<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS_DINERO[c]||'<circle cx="12" cy="12" r="8"/><path d="M12 8v8M8 12h8"/>'}</svg>`;
/* Convierte un <select> de método en tres botones grandes (el select se queda,
   oculto, con el valor). Sirve para Pagar, Otro ingreso, Tienda y Gafete. */
function segmentaMetodo(selId){
  const sel=$(selId);if(!sel||sel.dataset.seg)return null;sel.dataset.seg='1';
  const caja=document.createElement('div');caja.className='pago-seg';caja.setAttribute('role','radiogroup');caja.setAttribute('aria-label','Método');caja.dataset.segDe=selId;caja.id=selId.replace(/Method$/,'Methods');
  caja.innerHTML=[...sel.options].map(o=>`<button type="button" role="radio" data-met="${esc(o.value)}" aria-checked="false">${esc(o.textContent)}</button>`).join('');
  const lugar=sel.closest('label')||sel;lugar.insertAdjacentElement('beforebegin',caja);
  sel.classList.add('pago-oculto');sel.tabIndex=-1;sel.setAttribute('aria-hidden','true');
  if(lugar!==sel)lugar.classList.add('pago-oculto');
  const pinta=()=>caja.querySelectorAll('[data-met]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.met===sel.value)));
  caja.querySelectorAll('[data-met]').forEach(b=>b.addEventListener('click',()=>{sel.value=b.dataset.met;sel.dispatchEvent(new Event('change'));pinta();}));
  sel.addEventListener('change',pinta);pinta();
  return pinta;
}
function flujoMonto({monto,cat,cats,mas,otraWrap,otra,metodo,dias,fecha,concepto,boton,botonTxt,verbo,preferidas,quien}){
  let dia='hoy',auto='',atras=false;
  const sel=$(cat),caja=$(cats);
  // "Otro día": tarjetas de los días anteriores; "Más atrás" abre el calendario.
  const cal=document.createElement('div');cal.className='pago-cal hidden';cal.id=`${fecha}Cal`;cal.setAttribute('role','radiogroup');cal.setAttribute('aria-label','¿Qué día?');
  $(fecha).before(cal);
  function armaCal(){
    cal.innerHTML=diasAtras(isoToday(),12).map(d=>`<button type="button" role="radio" aria-checked="false" data-cal="${d.iso}"><small>${d.semana}</small><b>${d.dia}</b><small>${d.mes}</small></button>`).join('')
      +`<button type="button" class="pago-cal-mas" data-cal="mas" aria-checked="false" role="radio">${shellIcon('calendar')}<small>Más atrás</small></button>`;
  }
  // Si el "para qué" lo puso el sistema, sigue a la fecha (la semana de la nómina).
  function reSugiere(){const con=$(concepto);if(con&&sel?.value&&con.value===auto&&auto){auto=conceptoSugerido(sel.value,$(fecha).value);con.value=auto;}}
  const pintaMetodo=segmentaMetodo(metodo);
  function arma(){
    if(!sel||!caja||caja.dataset.listo)return;caja.dataset.listo='1';
    const {frecuentes,mas:resto}=ordenaCategorias([...sel.options].map(o=>o.value).filter(Boolean),preferidas);
    const tile=(c,extra='')=>`<button type="button" class="pago-cat${extra}" role="radio" aria-checked="false" data-cat="${esc(c)}">${iconoDinero(c)}<span>${esc(c.replace(/^Academia · /,''))}</span></button>`;
    caja.innerHTML=frecuentes.map(c=>tile(c)).join('')+resto.map(c=>tile(c,' pago-cat-mas')).join('')
      +`<button type="button" class="pago-cat pago-cat-mas" role="radio" aria-checked="false" data-cat="${OTRA}">${iconoDinero('')}<span>Otra…</span></button>`;
    caja.querySelectorAll('[data-cat]').forEach(b=>b.addEventListener('click',()=>{
      sel.value=b.dataset.cat;sel.dispatchEvent(new Event('change'));
      $(otraWrap)?.classList.toggle('hidden',b.dataset.cat!==OTRA);
      if(b.dataset.cat===OTRA)setTimeout(()=>$(otra)?.focus(),30);
      const con=$(concepto);
      if(con&&(!con.value.trim()||con.value===auto)){auto=conceptoSugerido(b.dataset.cat,$(fecha).value);con.value=auto;}
      pinta();
    }));
  }
  function pinta(){
    arma();if(!sel||!caja)return;
    const c=sel.value,abierto=$(mas)?.getAttribute('aria-expanded')==='true';
    caja.querySelectorAll('[data-cat]').forEach(b=>{const on=b.dataset.cat===c&&!!c;b.setAttribute('aria-checked',String(on));b.classList.toggle('pago-visible',abierto||on||!b.classList.contains('pago-cat-mas'));});
    pintaMetodo?.();
    document.querySelectorAll(`#${dias} [data-dia]`).forEach(b=>b.setAttribute('aria-checked',String(b.dataset.dia===dia)));
    cal.classList.toggle('hidden',dia!=='otro');
    const f=$(fecha).value,enCal=!!cal.querySelector(`[data-cal="${f}"]`);
    cal.querySelectorAll('[data-cal]').forEach(b=>b.setAttribute('aria-checked',String(dia==='otro'&&(b.dataset.cal==='mas'?(atras||!enCal):b.dataset.cal===f&&!atras))));
    $(fecha).classList.toggle('hidden',!(dia==='otro'&&(atras||!enCal)));
    const r=textoBoton({monto:$(monto).value,categoria:c,otra:$(otra)?.value,concepto:$(concepto).value,verbo,quien:quien?($(quien)?.value??''):null});
    if(botonTxt&&$(botonTxt))$(botonTxt).textContent=r.texto;else $(boton).textContent=r.texto;
    $(boton).classList.toggle('pago-listo',r.listo);
  }
  $(mas)?.addEventListener('click',e=>{const b=e.currentTarget,ab=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',String(ab));b.textContent=ab?'Menos categorías':'Más categorías';pinta();});
  document.querySelectorAll(`#${dias} [data-dia]`).forEach(b=>b.addEventListener('click',()=>{
    dia=b.dataset.dia;atras=false;const f=fechaDe(dia,isoToday());
    if(dia==='otro'){armaCal();const d=diasAtras(isoToday(),1)[0];if(d&&$(fecha).value>=fechaDe('ayer',isoToday()))$(fecha).value=d.iso;}
    else if(f)$(fecha).value=f;
    reSugiere();pinta();
    if(dia==='otro')cal.querySelector('[aria-checked="true"]')?.scrollIntoView?.({block:'nearest',inline:'nearest'});
  }));
  cal.addEventListener('click',e=>{
    const b=e.target.closest('[data-cal]');if(!b)return;
    if(b.dataset.cal==='mas'){atras=true;pinta();const d=$(fecha);d.focus();try{d.showPicker?.();}catch{}return;}
    atras=false;$(fecha).value=b.dataset.cal;reSugiere();pinta();
  });
  $(fecha)?.addEventListener('change',()=>{reSugiere();pinta();});
  [monto,concepto,otra,quien].forEach(id=>id&&$(id)?.addEventListener('input',pinta));
  if(quien)$(quien)?.addEventListener('change',pinta);
  $(monto)?.addEventListener('blur',()=>setTimeout(pinta,0));
  return {pinta,reinicia(){dia='hoy';auto='';atras=false;const m=$(mas);if(m){m.setAttribute('aria-expanded','false');m.textContent='Más categorías';}pinta();}};
}
var flujoPago=flujoMonto({monto:'expenseAmount',cat:'expenseCategory',cats:'expenseCats',mas:'expenseMasCats',otraWrap:'expenseCategoryOtherWrap',otra:'expenseCategoryOther',
  metodo:'expenseMethod',dias:'expenseDias',fecha:'expenseDate',concepto:'expenseConcept',boton:'saveExpense',botonTxt:'expenseBotonTxt',verbo:'Pagar',quien:'expenseWho'});
var flujoIngreso=flujoMonto({monto:'generalAmount',cat:'generalCategory',cats:'generalCats',mas:'generalMasCats',otraWrap:'generalCategoryOtherWrap',otra:'generalCategoryOther',
  metodo:'generalMethod',dias:'generalDias',fecha:'generalDate',concepto:'generalConcept',boton:'saveCollect',verbo:'Cobrar',preferidas:INGRESOS_FRECUENTES});
// Tienda y Gafete: el método también como botones.
segmentaMetodo('tiendaMethod');segmentaMetodo('gafeteMethod');

function uniqueCategories(type){
  const rows=(snapshot?.movements||[]).filter(m=>m.type===type&&m.category&&m.status==='posted');
  return [...new Set(rows.map(m=>m.category))].sort((a,b)=>a.localeCompare(b,'es-MX'));
}
function renderCategoryLists(){
  if($('incomeCategories'))$('incomeCategories').innerHTML=uniqueCategories('income').map(v=>`<option value="${esc(v)}"></option>`).join('');if($('expenseCategories'))$('expenseCategories').innerHTML=uniqueCategories('expense').map(v=>`<option value="${esc(v)}"></option>`).join('');
}
// Quién del club hizo el movimiento.
//
// Se guarda en el propio dispositivo y se vuelve a proponer la siguiente vez.
// Eso es lo que hace que preguntarlo no estorbe: en el iPad de la banca, quien
// cobra escribe su nombre una vez en la tarde y ya no lo teclea más.
//
// localStorage y no sessionStorage a propósito: aquí sólo vive el nombre de
// quien usa el aparato, no datos de familias, y el chiste es justo que
// sobreviva a cerrar la pestaña.
const RECUERDA_QUIEN='tos:taquilla:quien';
// Con cuenta personal, quién cobró o quién pagó es el usuario: no se escribe
// (antes se tecleaba y salían "Michel", "Michel Enriquez" o hasta "Pago en
// Transferencia"). Sólo una cuenta compartida (iPad, Presidencia) lo pregunta.
const cuentaPersonal=!esCuentaCompartida(ctx)&&Boolean((ctx.display_name||'').trim());
if(cuentaPersonal)['collectCollectedBy','expensePaidBy','tiendaCollectedBy','gafeteCollectedBy'].forEach(id=>$(id)?.closest('label')?.classList.add('hidden'));
function quienDelClub(id){
  if(cuentaPersonal)return ctx.display_name.trim();
  const v=($(id)?.value||'').trim();
  if(v){try{localStorage.setItem(RECUERDA_QUIEN,v);}catch(e){/* modo privado */}}
  return v||null;
}
function recuerdaQuien(){
  let guardado='';
  try{guardado=localStorage.getItem(RECUERDA_QUIEN)||'';}catch(e){/* modo privado */}
  if(!guardado)return;
  ['collectCollectedBy','expensePaidBy','tiendaCollectedBy'].forEach(id=>{const el=$(id);if(el&&!el.value)el.value=guardado;});
}
// Sugerencias: los nombres que ya se usaron, sacados de los movimientos que la
// pantalla ya cargó. No cuesta una consulta extra.
function llenaSugerencias(){
  const lista=$('staffSugerencias');if(!lista)return;
  const vistos=[...new Set((snapshot?.movements||[])
    .filter(m=>m.registeredBy&&!m.registeredByIsAccount)
    .map(m=>m.registeredBy))].sort();
  lista.innerHTML=vistos.map(n=>`<option value="${esc(n)}"></option>`).join('');
}
/* ---------- Caja rediseñada (26/12/2026) ----------
   Arriba: lo que entró por Efectivo, Transferencia y Tarjeta. Tocar uno filtra
   los movimientos. Abajo: buscador en TODO el historial (v2_cashier_search);
   si la base todavía no lo tiene, busca en los 60 que ya trajo la pantalla. */
const METODOS_CAJA=[['Efectivo','efectivo'],['Transferencia','transferencia'],['Tarjeta','tarjeta']];
const SVG_M=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICO_METODO={efectivo:SVG_M('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v.01M18 14.5v.01"/>'),
  transferencia:SVG_M('<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20h18"/>'),
  tarjeta:SVG_M('<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>')};
const movFiltro={q:'',tipo:'',metodo:''};let movBusqueda=null,movBuscaSeq=0,movBuscaTimer=null,movSinServidor=false;
function renderMethods(){
  const rows=snapshot?.methods||[];
  const por=Object.fromEntries(rows.map(r=>[methodLabel(r.method),r]));
  const box=$('cajaMetodos');if(!box)return;
  const total=rows.reduce((a,r)=>a+Number(r.income||0),0)||1;
  box.innerHTML=METODOS_CAJA.map(([nom,clave])=>{
    const r=por[nom]||{},inc=Number(r.income||0),n=Number(r.incomeCount??0);
    const pct=Math.round(inc/total*100);
    const on=movFiltro.metodo===nom;
    return `<button type="button" class="caja-metodo" data-metodo="${clave}" data-nombre="${nom}" aria-pressed="${on}">
      <span class="caja-metodo-ico" aria-hidden="true">${ICO_METODO[clave]}</span>
      <b>${nom}</b><strong>${money.format(inc)}</strong>
      <small>${!inc?'Sin cobros':r.incomeCount!=null?`${n} cobro${n===1?'':'s'} · ${pct}%`:`${pct}% del día`}</small>
      <i style="--pct:${inc?Math.max(pct,4):0}%" aria-hidden="true"></i></button>`;
  }).join('');
  // Otros métodos (raros) no se esconden: van en una línea.
  const otros=rows.filter(r=>!METODOS_CAJA.some(([n])=>n===methodLabel(r.method)));
  if(otros.length)box.insertAdjacentHTML('beforeend',`<p class="caja-otros">${otros.map(r=>`${esc(methodLabel(r.method))} ${money.format(Number(r.income||0))}`).join(' · ')}</p>`);
}
const DIA_CAJA=d=>{
  const iso=String(d||'').slice(0,10);if(!iso)return 'Sin fecha';
  const hoy=isoToday(),ayer=new Date(`${hoy}T12:00:00`);ayer.setDate(ayer.getDate()-1);
  if(iso===hoy)return 'Hoy';if(iso===ayer.toISOString().slice(0,10))return 'Ayer';
  return new Intl.DateTimeFormat('es-MX',{weekday:'short',day:'numeric',month:'short',year:iso.slice(0,4)===hoy.slice(0,4)?undefined:'numeric'}).format(new Date(`${iso}T12:00:00`));
};
const normCaja=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function filtraLocal(lista){
  const tokens=normCaja(movFiltro.q).split(/\s+/).filter(t=>t.length>=3);
  return lista.filter(m=>(!movFiltro.tipo||m.type===movFiltro.tipo)
    &&(!movFiltro.metodo||methodLabel(m.method)===movFiltro.metodo)
    &&tokens.every(t=>normCaja([m.playerName,m.who,m.concept,m.category,m.registeredBy,m.reference].join(' ')).includes(t)));
}
const hayFiltro=()=>Boolean(movFiltro.q.trim()||movFiltro.tipo||movFiltro.metodo);
function movimientosVisibles(){
  const status='all'; // Un solo listado: lo anulado y reembolsado sale en gris con su etiqueta.
  const base=hayFiltro()&&movBusqueda&&!movSinServidor?movBusqueda.movements:filtraLocal(snapshot?.movements||[]);
  return (base||[]).filter(m=>status==='all'||m.status===status);
}
function buscaMovimientos(){
  clearTimeout(movBuscaTimer);
  if(!hayFiltro()){movBusqueda=null;renderMovements();return;}
  renderMovements();
  if(movSinServidor)return;
  movBuscaTimer=setTimeout(async()=>{
    const seq=++movBuscaSeq;
    try{
      const r=await rpc('v2_cashier_search',{organization_id:org,query:movFiltro.q.trim()||null,
        method:movFiltro.metodo?movFiltro.metodo.toLowerCase():null,movement_type:movFiltro.tipo||null,
        status:'all',until:$('businessDate').value||isoToday(),max_rows:150});
      if(seq!==movBuscaSeq)return;movBusqueda=r;renderMovements();
    }catch(e){
      if(/v2_cashier_search|PGRST202|could not find|does not exist/i.test(String(e?.message||e?.code||e))){movSinServidor=true;renderMovements();}
      else{const box=$('movementsMessage');box.textContent='No pude buscar. Intenta otra vez.';box.classList.remove('hidden');}
    }
  },movFiltro.q?280:0);
}
function botonesMovimiento(m){
  const income=m.type==='income',vtan=income&&m.playerId,vk=vtan?'refund':(income?'void-income':'void-expense'),vlabel=vtan?'Reembolsar':'Borrar';
  const corrige=m.status==='posted'&&(ctx.role==='Presidencia'||(income&&puedeCorregir));
  const ebtn=corrige?'<button class="edit-move" data-edit="'+esc(m.id)+'">Editar</button>':'';
  const vbtn=corrige?('<button class="void-income'+(vtan?' is-refund':'')+'" data-void="'+esc(m.id)+'" data-kind="'+vk+'" data-amt="'+Number(m.amount||0)+'" data-method="'+esc(m.method||'')+'" data-sum="'+esc((income?'Cobro':'Pago')+' · '+(m.category||'—')+' · '+money.format(Number(m.amount||0)))+'">'+vlabel+'</button>'):'';
  return ebtn+vbtn;
}
function registroMovimiento(m){
  const income=m.type==='income',importado=/^legacy/i.test(String(m.source||''));
  // Un nombre TECLEADO no prueba nada: va con la pregunta que lo contesta con el dato duro.
  const lupa=!importado&&m.status!=='void'?`<button type="button" class="movement-audit" data-audit="${esc(m.id)}" title="¿Desde qué cuenta se registró?">¿quién lo registró?</button>`:'';
  return m.registeredBy
    ?(m.registeredByIsAccount?`<span class="movement-registro is-cuenta">Desde ${esc(m.registeredBy)} · sin nombre</span>${lupa}`
      :`<span class="movement-registro">${income?'Cobró':'Pagó'}: ${esc(m.registeredBy)} <small>(escrito)</small></span>${lupa}`)
    :(importado?'<span class="movement-registro is-legacy">Del sistema anterior</span>':lupa);
}
const ESTADO_MOV={posted:'Publicado',void:'Anulado',refunded:'Reembolsado'};
function renderMovements(){
  const rows=movimientosVisibles(),body=$('movementRows');
  $('movementsEmpty').textContent=hayFiltro()?'Nada coincide con tu búsqueda.':'Sin movimientos.';
  $('movementsEmpty').classList.toggle('hidden',rows.length>0);
  $('movementsMessage').classList.add('hidden');
  // Resumen de la búsqueda: cuántos y cuánto entró/salió.
  const res=$('movResumen');
  if(hayFiltro()){
    const total=movBusqueda&&!movSinServidor?Number(movBusqueda.total||0):rows.length;
    const ent=movBusqueda&&!movSinServidor?Number(movBusqueda.incomeTotal||0):rows.filter(m=>m.type==='income'&&m.status==='posted').reduce((a,m)=>a+Number(m.amount||0),0);
    const sal=movBusqueda&&!movSinServidor?Number(movBusqueda.expenseTotal||0):rows.filter(m=>m.type==='expense'&&m.status==='posted').reduce((a,m)=>a+Number(m.amount||0),0);
    res.innerHTML=`<b>${total} movimiento${total===1?'':'s'}</b>${ent?` · entró <span class="money-in">${money.format(ent)}</span>`:''}${sal?` · salió <span class="money-out">${money.format(sal)}</span>`:''}${movSinServidor?' · <small>buscando en los últimos 60</small>':''}`;
    res.classList.remove('hidden');
  }else res.classList.add('hidden');
  const f=$('movFiltro');
  f.innerHTML=movFiltro.metodo?`<button type="button" data-quita-metodo>${esc(movFiltro.metodo)} <span aria-hidden="true">×</span></button>`:'';
  f.classList.toggle('hidden',!movFiltro.metodo);
  $('movBuscarX')?.classList.toggle('hidden',!movFiltro.q);
  let dia='';
  body.innerHTML=rows.map(m=>{
    const income=m.type==='income',d=String(m.date||'').slice(0,10);
    const cab=d!==dia?`<h3 class="caja-dia-t">${esc(DIA_CAJA(d))}</h3>`:'';dia=d;
    const quien=m.playerName||m.who||'—';
    // Sin repetir: "Mensualidad · Mensualidad ene" queda en "Mensualidad ene".
    const con=String(m.concept||'').trim(),cat=String(m.category||'').trim();
    const que=con&&cat&&normCaja(con).includes(normCaja(cat))?con:[cat,con].filter(Boolean).join(' · ');
    const linea2=[que,methodLabel(m.method)].filter(Boolean).join(' · ');
    const pagador=m.playerName&&m.who&&m.who!=='—'&&m.who!==m.playerName?`Pagó: ${m.who}`:'';
    return `${cab}<article class="mov${m.status!=='posted'?' is-void':''}" data-mov="${esc(m.id)}">
      <button type="button" class="mov-main" data-abre-mov="${esc(m.id)}" aria-label="${esc(`${income?'Cobro':'Pago'} ${quien} ${money.format(Number(m.amount||0))}`)}">
        <span class="mov-ico ${income?'in':'out'}" aria-hidden="true">${income?'↓':'↑'}</span>
        <span class="mov-txt"><strong>${esc(quien)}</strong><small>${esc(linea2)}</small></span>
        <span class="mov-monto ${income?'money-in':'money-out'}">${income?'+':'−'}${money.format(Number(m.amount||0))}${m.status!=='posted'?`<small>${esc(ESTADO_MOV[m.status]||m.status)}</small>`:''}</span>
      </button>
      <div class="mov-mas hidden">
        <div class="movement-who">${pagador?`<span class="movement-payer">${esc(pagador)}</span>`:''}${registroMovimiento(m)}</div>
        <p class="mov-datos"><span>${esc(DIA_CAJA(d))}</span>${m.reference?`<span>Ref. ${esc(m.reference)}</span>`:''}${m.status!=='posted'?`<span class="status-pill ${esc(m.status)}">${esc(ESTADO_MOV[m.status]||m.status)}</span>`:''}</p>
        <div class="mov-acciones">${botonesMovimiento(m)}</div>
      </div></article>`;
  }).join('');
}
// Tocar un movimiento lo abre ahí mismo (como Wallet): quién lo registró y qué se puede hacer.
$('movementRows')?.addEventListener('click',e=>{
  const b=e.target.closest('[data-abre-mov]');if(!b)return;
  const art=b.closest('.mov'),mas=art.querySelector('.mov-mas'),abierto=!mas.classList.contains('hidden');
  mas.classList.toggle('hidden',abierto);art.classList.toggle('abierto',!abierto);b.setAttribute('aria-expanded',String(!abierto));
});
$('cajaMetodos')?.addEventListener('click',e=>{
  const b=e.target.closest('[data-nombre]');if(!b)return;
  movFiltro.metodo=movFiltro.metodo===b.dataset.nombre?'':b.dataset.nombre;
  renderMethods();buscaMovimientos();
  if(movFiltro.metodo)document.querySelector('.caja-movs')?.scrollIntoView({behavior:'smooth',block:'start'});
});
$('movFiltro')?.addEventListener('click',e=>{if(e.target.closest('[data-quita-metodo]')){movFiltro.metodo='';renderMethods();buscaMovimientos();}});
$('movBuscar')?.addEventListener('input',e=>{movFiltro.q=e.target.value;buscaMovimientos();});
$('movBuscarX')?.addEventListener('click',()=>{$('movBuscar').value='';movFiltro.q='';buscaMovimientos();$('movBuscar').focus();});
document.querySelector('.caja-seg')?.addEventListener('click',e=>{
  const b=e.target.closest('[data-tipo]');if(!b)return;movFiltro.tipo=b.dataset.tipo;
  document.querySelectorAll('.caja-seg [data-tipo]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));buscaMovimientos();
});
// Un movimiento puede venir de la búsqueda (no sólo de los 60 del día).
const buscaMovimiento=id=>(snapshot?.movements||[]).find(x=>x.id===id)||(movBusqueda?.movements||[]).find(x=>x.id===id);

/* La caja física: desde cuándo cuenta, guardar conteo, meter o sacar efectivo (h174). */
const AJUSTE={deposit:['Metiste efectivo','+'],withdrawal:['Sacaste al banco','−'],count:['Conteo guardado','=']};
function renderCajaFisica(){
  const c=snapshot?.cash,desde=$('cajaDesde');
  const fecha=d=>new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short'}).format(new Date(`${String(d).slice(0,10)}T12:00:00`));
  if(desde){
    if(c&&c.countDate)desde.textContent=`Desde el conteo del ${fecha(c.countDate)} (${money.format(Number(c.countAmount||0))}). Sólo efectivo.`;
    else if(c&&'expected' in c)desde.textContent='Suma todo el efectivo desde el primer día. Cuenta la caja y guarda el conteo para arrancar limpio.';
    else desde.textContent='Efectivo acumulado hasta este día. Transferencias y tarjeta no entran aquí.';
  }
  $('expectedCash').classList.toggle('negativo',Number(snapshot?.expectedCash||0)<0);
  const aj=snapshot?.cashAdjustments||[],ul=$('cajaAjustes');
  ul.innerHTML=aj.map(a=>`<li><span>${esc(AJUSTE[a.kind]?.[0]||a.kind)}${a.note?` · ${esc(a.note)}`:''}${a.by?` <small>${esc(a.by)}</small>`:''}</span><b>${esc(AJUSTE[a.kind]?.[1]||'')}${money.format(Number(a.amount||0))}</b></li>`).join('');
  ul.classList.toggle('hidden',!aj.length);
  const conServidor=Boolean(c&&'expected' in c);
  ['meterEfectivo','sacarEfectivo'].forEach(id=>$(id)?.classList.toggle('hidden',!conServidor||!canCashWrite));
  $('guardaConteo')?.classList.toggle('hidden',!conServidor||!canCashWrite||$('countedCash').value==='');
}
function cajaMsg(t,tipo='ok'){const m=$('cajaMsg');m.textContent=t;m.dataset.tipo=tipo;m.classList.toggle('hidden',!t);}
async function guardaAjuste(kind,amount,note){
  const r=await rpc('v2_cash_adjust',{organization_id:org,kind,amount,adjustment_date:$('businessDate').value||isoToday(),note:note||null});
  await load();return r;
}
$('guardaConteo')?.addEventListener('click',async()=>{
  const v=Number($('countedCash').value);if(!Number.isFinite(v)||v<0){cajaMsg('Escribe cuánto contaste.','error');return;}
  const b=$('guardaConteo');b.disabled=true;
  try{await guardaAjuste('count',v,null);$('countedCash').value='';renderReconcile();cajaMsg(`Listo: la caja arranca en ${money.format(v)}.`);}
  catch(e){cajaMsg((e&&e.message)||'No se pudo guardar el conteo.','error');}
  finally{b.disabled=false;}
});
document.querySelector('.caja-acciones')?.addEventListener('click',e=>{
  const b=e.target.closest('[data-ajuste]');if(!b)return;abreAjuste(b.dataset.ajuste);
});
function abreAjuste(kind){
  document.getElementById('cajaAjusteHoja')?.remove();
  const meter=kind==='deposit';
  const h=document.createElement('div');h.id='cajaAjusteHoja';h.className='caja-hoja';h.setAttribute('role','dialog');h.setAttribute('aria-modal','true');
  h.innerHTML=`<form class="caja-hoja-card"><h3>${meter?'Meter efectivo a la caja':'Sacar efectivo al banco'}</h3>
    <p>${meter?'Dinero que entra a la caja y no es un cobro: retiro del banco, fondo para cambio, dinero que puso alguien.':'Efectivo que sale de la caja y no es un pago: se deposita en el banco o lo guarda Presidencia.'}</p>
    <label>¿Cuánto?<input id="ajMonto" type="number" min="1" step="0.01" inputmode="decimal" placeholder="$0.00"></label>
    <label>¿De dónde o para qué? <small>(opcional)</small><input id="ajNota" type="text" maxlength="300" placeholder="${meter?'Ej. Retiro del banco para pagar la renta':'Ej. Depósito en BBVA'}"></label>
    <p id="ajError" class="caja-msg hidden" data-tipo="error"></p>
    <div class="caja-hoja-btns"><button type="button" class="caja-btn" data-cierra>Cancelar</button><button type="submit" class="caja-btn caja-btn-ok">${meter?'Meter':'Sacar'}</button></div></form>`;
  document.body.appendChild(h);setTimeout(()=>h.querySelector('#ajMonto').focus(),30);
  h.addEventListener('click',ev=>{if(ev.target===h||ev.target.closest('[data-cierra]'))h.remove();});
  h.querySelector('form').addEventListener('submit',async ev=>{
    ev.preventDefault();const v=Number(h.querySelector('#ajMonto').value);
    const err=h.querySelector('#ajError');if(!(v>0)){err.textContent='Escribe cuánto.';err.classList.remove('hidden');return;}
    const btn=h.querySelector('[type=submit]');btn.disabled=true;
    try{await guardaAjuste(kind,v,h.querySelector('#ajNota').value.trim());h.remove();cajaMsg(`${meter?'Metiste':'Sacaste'} ${money.format(v)}.`);}
    catch(e2){err.textContent=(e2&&e2.message)||'No se pudo guardar.';err.classList.remove('hidden');btn.disabled=false;}
  });
}
function applyLedgerVisibility(){
  // La caja del día (KPIs, efectivo esperado, métodos y movimientos) ya no se
  // apaga panel por panel: vive dentro de #vistaCaja y la enciende el selector
  // "Ver", que además sólo la ofrece a quien puede ver el libro. Cuando esto
  // se hacía con un `querySelectorAll` de `.cashier-panel` había que ir
  // excluyendo a mano cada panel nuevo —y el día que alguien olvidara una
  // exclusión, el panel se escondía justo para el rol que lo pidió.
  // El día de la caja y el corte son de quien revisa la caja; la ventanilla sólo cobra y paga.
  document.querySelector('.cashier-fecha')?.classList.toggle('hidden',!canViewLedger);$('printClose')?.classList.toggle('hidden',!canViewLedger);
  $('cashTodayCard')?.classList.toggle('hidden',canViewLedger);
  if(vistasListas)mostrarVista(vistaActual);
}

// El concepto que emite el motor viene largo ("Academia Academia de porteros ·
// 2026-09"). En una lista se muestra lo que distingue un cargo de otro. Usado
// por el buscador de Tanners y por Cobranza.
const TIPO_CARGO={monthly_fee:'Mensualidad',monthly_fee_sponsor:'Mensualidad · patrocinio',
  academy_fee:'Academia',academy_day:'Día de academia',late_fee:'Recargo',
  product:'Tienda',equipment:'Uniforme',parking:'Estacionamiento',parking_pass:'Gafete'};
function conceptoCorto(r){
  const base=TIPO_CARGO[r.charge_type]||r.concept||'Cargo';
  const mes=r.billing_period
    ? new Intl.DateTimeFormat('es-MX',{month:'short',year:'2-digit'}).format(new Date(`${String(r.billing_period).slice(0,10)}T12:00:00`))
    : '';
  return mes?`${base} ${mes}`:base;
}

// === Cobranza: estado por jugador (quién debe, quién está al corriente) con
// una acción directa de cobro — reusa el mismo modal de COBRAR (quickCollect),
// no inventa un segundo flujo para registrar pagos. ===
function playerReceivables(playerId){return (receivables||[]).filter(r=>r.player_id===playerId&&Number(r.balance_due||0)>0);}
function fmtLastPayment(d){
  if(!d)return 'Sin pagos registrados';
  return new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric'}).format(new Date(`${String(d).slice(0,10)}T12:00:00`));
}
const DIACRITICS_RE=new RegExp(String.fromCharCode(0x5b)+String.fromCharCode(0x300)+'-'+String.fromCharCode(0x36f)+String.fromCharCode(0x5d),'g');
const normSearch=s=>String(s||'').toLowerCase().normalize('NFD').replace(DIACRITICS_RE,'');
// Tablero de cobranza (h66): una sola llamada con el mes y cada Tanner. Se
// vuelve a pedir después de cobrar (tablero=null).
let tablero=null,clubWa=null,cobVista=(()=>{try{return localStorage.getItem('tanneros:cobranza:vista')||'tarjetas';}catch{return 'tarjetas';}})();
const RECORDADOS=()=>`tanneros:cobranza:recordados:${org}:${new Date().toISOString().slice(0,10)}`;
const recordados=()=>{try{return new Set(JSON.parse(localStorage.getItem(RECORDADOS())||'[]'));}catch{return new Set();}};
function marcaRecordado(id){try{const s=recordados();s.add(id);localStorage.setItem(RECORDADOS(),JSON.stringify([...s]));}catch{}}
async function cargaTablero(){
  if(tablero)return tablero;
  const [t,club]=await Promise.all([safe(rpc('v2_collection_board',{organization_id:org}),null),clubWa?Promise.resolve(clubWa):safe(rpc('v2_club_config',{organization_id:org}),null)]);
  clubWa=club||{};tablero=t;return t;
}
function ligaRecordar(p){
  const c=preparaCobro(p.phone||'',clubWa?.whatsapp||'');
  if(c.estado!=='ok')return null;
  const debe=Number(p.overdue||0)+Number(p.upcoming||0);
  return ligaDeCobro({numero:c.numero,club:clubWa?.name||'',tanner:p.name,monto:money.format(debe),desde:p.oldestDue?fechaCorta(p.oldestDue):''});
}
function pintaResumen(t){
  const box=$('cobResumen');if(!box)return;
  const r=resumenCobranza(t);
  if(!r){box.innerHTML='';return;}
  $('cobMes').textContent=`${r.mes.charAt(0).toUpperCase()}${r.mes.slice(1)}: cómo va y quién debe.`;
  const debenN=(t.players||[]).filter(p=>p.state==='atrasado').length;
  box.innerHTML=`${htmlMision(t,r)}<div class="cob-pct"><div><strong>${r.pct}%</strong><span>cobrado de ${esc(r.mes)}</span></div><span class="cob-barra" role="progressbar" aria-valuenow="${r.pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(100,r.pct)}%"></i></span></div>
    <div class="cob-tiles">
      <div class="cob-tile"><span>Esperado</span><b>${money.format(r.esperado)}</b></div>
      <div class="cob-tile" data-tono="ok"><span>Cobrado</span><b>${money.format(r.cobrado)}</b></div>
      <button type="button" class="cob-tile" data-tono="aviso" data-cob-ir="por_vencer"><span>Por vencer</span><b>${money.format(r.porVencer)}</b></button>
      <button type="button" class="cob-tile" data-tono="mal" data-cob-ir="atrasado"><span>Atrasado</span><b>${money.format(r.atrasado)}</b></button>
    </div>
    ${debenN?`<button type="button" class="cob-recordar-todos" data-cob-recordar-todos>Recordar a los ${debenN} que deben</button>`:''}
    <div id="cobRecordarLista" class="cob-recordar-lista hidden"></div>`;
}
// Cobranza del mes como misión (26/12/2026): cuántas familias deben, a
// cuántas ya se les recordó hoy y un botón grande a la siguiente. El botón es
// la misma liga de Recordar de cada fila (data-cob-recordado), así que deja
// el mismo seguimiento en la ficha del Tanner.
const ICO_COB='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/></svg>';
const ICO_WA='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>';
const ICO_COPA='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/></svg>';
function htmlMision(t,r){
  const m=misionCobranza(t?.players||[],{recordadosHoy:recordados(),tieneWa:p=>!!ligaRecordar(p)});
  const mes=esc(r.mes);
  if(m.estado==='cobrado')return `<section id="cobMision" class="cob-mision" data-estado="cobrado"><div class="cob-mision-hecha"><span class="cob-mision-copa">${ICO_COPA}</span><div><small>COBRANZA DE ${mes.toUpperCase()}</small><strong>Mes cobrado</strong><p>Nadie tiene pagos atrasados. Así se juega.</p></div></div></section>`;
  const barra=`<div class="juego-barra" aria-hidden="true">${barraCobranza(m).map(e=>`<i${e?` data-estado="${e}"`:''}></i>`).join('')}</div>`;
  const cab=`<div class="juego-nivel"><span class="juego-nivel-ico">${ICO_COB}</span><div><small>COBRANZA DE ${mes.toUpperCase()}</small><strong>${m.deben===1?'1 familia debe':`${m.deben} familias deben`}</strong></div><div class="juego-puntos"><strong>${money.format(m.saldo)}</strong><small>ATRASADO</small></div></div>`;
  const hoy=`<p class="juego-lema">Recordatorios de hoy: <b>${m.recordadas} de ${m.deben}</b>${m.sinWa?` · ${m.sinWa} sin WhatsApp`:''}</p>`;
  let accion;
  if(m.estado==='recordar'){
    const p=m.siguiente,liga=ligaRecordar(p);
    accion=`<a class="juego-boton cob-mision-boton" href="${esc(liga)}" target="_blank" rel="noopener" data-cob-recordado="${esc(p.playerId)}" data-liga-pago="${esc(p.playerId)}" data-cob-mision-sigue><span class="juego-boton-ico">${ICO_WA}</span><span><small>RECUÉRDALE A LA SIGUIENTE</small><strong>${esc(p.name)} · ${money.format(Number(p.overdue||0))}</strong></span></a>`;
  }else{
    accion=`<p class="cob-mision-listo">${m.sinWa?`Ya les recordaste a todas las que tienen WhatsApp. ${m.sinWa===1?'A 1 familia hay':`A ${m.sinWa} familias hay`} que llamarle.`:'Ya les recordaste a todas hoy. Mañana puedes volver a recordarles.'}</p><button type="button" class="cob-mision-ver" data-cob-ir="atrasado">Ver quién debe</button>`;
  }
  return `<section id="cobMision" class="cob-mision" data-estado="${m.estado}">${cab}${barra}${hoy}${accion}</section>`;
}
function pintaMision(){
  const box=$('cobMision');if(!box||!tablero)return;
  const r=resumenCobranza(tablero);if(!r)return;
  box.outerHTML=htmlMision(tablero,r);
}
function pintaRecordarTodos(){
  const box=$('cobRecordarLista');if(!box)return;
  const ya=recordados();
  const deben=(tablero?.players||[]).filter(p=>p.state==='atrasado');
  box.innerHTML=`<p class="cob-nota">Un toque abre WhatsApp con el mensaje listo. Lo que ya mandaste hoy queda marcado.</p>`+deben.map(p=>{
    const liga=ligaRecordar(p);
    return `<div class="cob-rec-fila"><span><strong>${esc(p.name)}</strong><small>${esc(textoEstado(p,fechaCorta,money))}</small></span>${liga?`<a class="cob-wa${ya.has(p.playerId)?' hecho':''}" href="${esc(liga)}" target="_blank" rel="noopener" data-cob-recordado="${esc(p.playerId)}" data-liga-pago="${esc(p.playerId)}">${ya.has(p.playerId)?'Enviado':'Recordar'}</a>`:'<small class="cob-sin">Sin WhatsApp</small>'}</div>`;
  }).join('');
}
async function renderCollections(){
  const panel=$('collectionsPanel');if(!panel)return;
  // Quién enseña este panel lo decide el selector "Ver", que ya sólo ofrece
  // Cobranza a quien puede verla. Si aquí también se tocara `hidden`, cada
  // recarga de la lista apagaría la vista que el usuario acaba de elegir.
  if(!canViewCollections)return;
  const t=await cargaTablero();
  pintaResumen(t);
  document.querySelectorAll('[data-cob-vista]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.cobVista===cobVista)));
  const q=normSearch($('collectionsSearch')?.value).trim();
  const rows=filtraCobranza(t?.players||[],{filtro:collectionsFilter,busca:q,norm:normSearch,acuerdos});
  const list=$('collectionsList');if(!list)return;
  list.dataset.vista=cobVista;
  $('collectionsEmpty').classList.toggle('hidden',rows.length>0);
  const visibleRows=collectionsExpanded?rows:rows.slice(0,COLLECTIONS_COLLAPSED_LIMIT);
  const toggle=$('collectionsToggle');
  if(toggle){
    toggle.classList.toggle('hidden',rows.length<=COLLECTIONS_COLLAPSED_LIMIT);
    toggle.textContent=collectionsExpanded?'Ver menos':`Ver todos (${rows.length})`;
  }
  const ya=recordados();
  list.innerHTML=visibleRows.map(p=>{
    const debe=Number(p.overdue||0)+Number(p.upcoming||0);
    const initials=String(p.name||'T').trim().split(/\s+/).map(part=>part[0]||'').join('').toUpperCase().slice(0,2)||'T';
    const photoAttrs=p.photoThumbPath?` data-photo-path="${esc(p.photoThumbPath)}" data-photo-bucket="${esc(p.photoBucket||'tanneros-private')}"`:'';
    const liga=p.state!=='al_dia'?ligaRecordar(p):null;
    const pill=ESTADO_DINERO[p.state]?.texto||'';
    return `<div class="collections-row cob-fila" data-estado="${esc(p.state)}">
      <span class="collections-face"${photoAttrs}><b aria-hidden="true">${esc(initials)}</b></span>
      <a class="collections-info collections-edo" href="/tanner/?id=${encodeURIComponent(p.playerId)}" title="Ver su estado de cuenta"><strong>${esc(p.name)}</strong><span class="collections-concept">${esc(textoEstado(p,fechaCorta,money))}</span></a>
      <div class="collections-status"><span class="cob-pill" data-estado="${esc(p.state)}">${pill}</span>${acuerdoChip(p.playerId)}${debe>0?`<b class="cob-debe">${money.format(debe)}</b>`:''}</div>
      <div class="cob-acciones">${liga?`<a class="cob-wa${ya.has(p.playerId)?' hecho':''}" href="${esc(liga)}" target="_blank" rel="noopener" data-cob-recordado="${esc(p.playerId)}" data-liga-pago="${esc(p.playerId)}">${ya.has(p.playerId)?'Enviado':'Recordar'}</a>`:''}${canCashWrite&&debe>0?`<button type="button" class="collections-collect" data-quick-collect="${esc(p.playerId)}" data-name="${esc(p.name||'')}" data-amount="${Math.round(debe)}">Ya pagó</button>`:''}</div>
    </div>`;
  }).join('');
  signCollectionsPhotos();
}
// Igual que signBirthdayPhotos en el home: primero pintan las iniciales (no
// bloquea la lista) y la foto entra encima cuando llega la URL firmada.
async function signCollectionsPhotos(){
  const faces=[...document.querySelectorAll('#collectionsList .collections-face[data-photo-path]')];
  if(!faces.length)return;
  const byBucket={};
  faces.forEach(el=>{const bucket=el.dataset.photoBucket||'tanneros-private';(byBucket[bucket]=byBucket[bucket]||[]).push(el.dataset.photoPath);});
  for(const bucket of Object.keys(byBucket)){
    try{
      const map=await getSignedPhotoUrls(supabase,bucket,byBucket[bucket]);
      faces.forEach(el=>{if((el.dataset.photoBucket||'tanneros-private')===bucket&&map[el.dataset.photoPath])el.innerHTML=`<img src="${esc(map[el.dataset.photoPath])}" alt="" loading="lazy">`;});
    }catch{/* sin foto se queda el monograma */}
  }
}
function render(){
  canViewLedger=snapshot?.canViewLedger!==false;
  applyLedgerVisibility();
  if(!canViewLedger){
    $('cashTodayNet').textContent=money.format(Number(snapshot?.cashTodayNet||0));
    renderCategoryLists();setShellHealth({state:'ok',label:'Listo para cobrar'});return;
  }
  const _inc=Number(snapshot?.incomeTotal||0),_exp=Number(snapshot?.expenseTotal||0),_net=Number(snapshot?.netTotal||0);
  $('incomeDay').textContent=money.format(_inc);$('incomeDay').className=_inc>0?'sem-ok':'sem-neutral';
  $('expenseDay').textContent=money.format(_exp);$('expenseDay').className='sem-neutral';
  $('netDay').textContent=money.format(_net);$('netDay').className=_net>=0?'sem-ok':(_net>-1000?'sem-warn':'sem-alert');
  $('expectedCash').textContent=money.format(Number(snapshot?.expectedCash||0));renderReconcile();
  renderMethods();renderCajaFisica();if(hayFiltro())buscaMovimientos();else renderMovements();renderCategoryLists();llenaSugerencias();recuerdaQuien();
  const hasMovement=Number(snapshot?.incomeTotal||0)||Number(snapshot?.expenseTotal||0);setShellHealth(hasMovement?{state:'ok',label:'Caja actualizada'}:{state:'ok',label:'Sin movimientos hoy'});
}
function renderReconcile(){
  const exp=Number(snapshot?.expectedCash||0),box=$('reconcileResult');if(!box)return;
  const raw=$('countedCash')?.value;
  $('guardaConteo')?.classList.toggle('hidden',raw===''||raw==null||!(snapshot?.cash&&'expected' in snapshot.cash)||!canCashWrite);
  if(raw===''||raw==null){box.className='reconcile-result hidden';box.textContent='';return;}
  const counted=Number(raw);if(!Number.isFinite(counted)){box.className='reconcile-result hidden';return;}
  const diff=counted-exp,abs=Math.abs(diff);let cls,txt;
  if(abs<1){cls='sem-ok';txt='Caja cuadra exacto.';}
  else if(abs<=50){cls='sem-warn';txt=(diff>0?'Sobran ':'Faltan ')+money.format(abs)+' · diferencia menor.';}
  else{cls='sem-alert';txt=(diff>0?'Sobran ':'Faltan ')+money.format(abs)+' · revisa la caja.';}
  box.className='reconcile-result '+cls;box.textContent=txt;
}
async function load(){
  snapshot=await rpc('v2_cashier_snapshot',{organization_id:org,business_date:$('businessDate').value||isoToday()});
  render();
  cargaPulsoCaja();
}
// La caja del día sin tumbar la pantalla: si no contesta se dice y se reintenta
// a un toque; cobrar, pagar y las demás pestañas siguen sirviendo.
async function cargaCaja(){
  const aviso=$('cutMessage');
  try{await load();if(aviso.dataset.caja){delete aviso.dataset.caja;message('cutMessage');}}
  catch(e){
    console.warn('caja del día',e);
    message('cutMessage','No pudimos traer la caja del día. ');aviso.dataset.caja='1';
    const b=document.createElement('button');b.type='button';b.className='caja-reintenta';b.textContent='Reintentar';
    b.addEventListener('click',()=>{b.disabled=true;cargaCaja();});aviso.append(b);
    setShellHealth({state:'warn',label:'Caja sin actualizar'});
  }
}
// Junto a "¿A quién le cobras?": a quién esperamos hoy (pagos de acuerdo que
// tocan hoy, pronto o vencidos) y mi corte de hoy (lo que cobré y pagué, por
// método; sin fondo de caja, el efectivo a entregar es cobrado − pagado).
async function cargaPulsoCaja(){
  if(!canCashWrite)return;
  const [corte,esperamos]=await Promise.all([
    safe(rpc('v2_my_cash_day',{organization_id:org,business_date:isoToday()}),null),
    safe(rpc('v2_expected_today',{organization_id:org}),[])
  ]);
  pintaEsperamos(Array.isArray(esperamos)?esperamos:[]);
  pintaCorte(corte);
}
function pintaEsperamos(lista){
  const el=$('hoyEsperamos');if(!el)return;
  el.classList.toggle('hidden',!lista.length);
  if(!lista.length){el.innerHTML='';return;}
  const hoy=isoToday();
  const cuando=a=>a.state==='broken'?'vencido':a.due===hoy?'hoy':new Intl.DateTimeFormat('es-MX',{weekday:'short',day:'numeric'}).format(new Date(`${a.due}T12:00:00`)).replace('.','');
  el.innerHTML=`<span class="hoy-titulo">Hoy esperamos</span><div class="hoy-chips">${lista.map(a=>
    `<button type="button" class="hoy-chip" data-state="${esc(a.state)}" data-cobra="${esc(a.playerId)}" data-name="${esc(a.name)}"><b>${esc(String(a.name).split(/\s+/).slice(0,2).join(' '))}</b><span>${money.format(Number(a.amount||0))} · ${esc(cuando(a))}</span></button>`).join('')}</div>`;
}
function pintaCorte(c){
  const el=$('miCorte');if(!el)return;
  const filas=c?.rows||[];
  // Sin cobros no se dice nada: un "no has cobrado" sólo estorba arriba de Cobrar.
  el.classList.toggle('hidden',!filas.length);
  if(!filas.length){el.innerHTML='';return;}
  const porQuien=new Map();
  for(const f of filas){const q=porQuien.get(f.who)||{in:{},out:{}};q[f.kind][f.method]=(q[f.kind][f.method]||0)+Number(f.total||0);porQuien.set(f.who,q);}
  el.innerHTML=`<span class="hoy-titulo">Lo que cobraste hoy</span>${[...porQuien.entries()].map(([quien,q])=>{
    const cobrado=Object.values(q.in).reduce((a,b)=>a+b,0);
    const metodos=Object.entries(q.in).map(([m,v])=>`${methodLabel(m).toLowerCase()} ${money.format(v)}`).join(' · ');
    const entrega=(q.in.cash||0)-(q.out.cash||0);
    return `<div class="mi-corte-fila"><div><b>${esc(quien)}</b><span>Cobró ${money.format(cobrado)}${metodos?` · ${esc(metodos)}`:''}${q.out.cash?` · pagó ${money.format(q.out.cash)} en efectivo`:''}</span></div>${entrega<0?`<strong class="debe-caja" title="Salió más efectivo del que entró">${money.format(-entrega)}<small>salió de más (a reponer)</small></strong>`:`<strong title="Efectivo a entregar">${money.format(entrega)}<small>efectivo a entregar</small></strong>`}</div>`;
  }).join('')}`;
}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-cobra]');if(b)cobraA(b.dataset.cobra,b.dataset.name);});
async function loadPlayers(){
  if(!moduleAccess(navigation,'cobranza',false))return;
  try{billingPlayers=await rpc('v2_billing_players',{organization_id:org});}catch(e){console.warn('billing players',e);billingPlayers=[];}
  // Los acuerdos de pago vigentes (activo o incumplido), uno por Tanner. Si
  // no cargan, la lista se ve igual que antes.
  const lista=await safe(rpc('v2_agreements_overview',{organization_id:org}),[]);
  acuerdos=new Map((Array.isArray(lista)?lista:[]).map(a=>[a.playerId,a]));

}
let acuerdos=new Map();
const fechaCorta=iso=>new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short'}).format(new Date(`${String(iso).slice(0,10)}T12:00:00`)).replace('.','');
function acuerdoChip(playerId){
  const a=acuerdos.get(playerId);if(!a)return '';
  const txt=a.state==='broken'?'Acuerdo incumplido':`Acuerdo · ${a.nextDue?`${fechaCorta(a.nextDue)} ${money.format(Number(a.nextAmount||0))}`:'al día'}`;
  return `<small class="collections-acuerdo" data-state="${esc(a.state)}">${esc(txt)}</small>`;
}
const BILLING_ENGINE_START='2026-09-01';
// Los adeudos abiertos se siguen cargando: el buscador de cobro los muestra
// junto a cada Tanner para no tener que adivinar qué se le cobra. Lo que ya no
// vive aquí es el panel de cartera y morosidad — eso es Dirección, no caja.
async function loadReceivables(){
  const recv=await safe(rpc('v2_open_receivables',{organization_id:org}),[]);
  receivables=Array.isArray(recv)?recv:[];
}
// Un solo camino para cobrarle a un Tanner: su hoja de cobro, con lo que
// debe ya elegido, sus hermanos a un toque y quién cobra tomado del usuario.
// Lo usan "¿A quién le cobras?", COBRAR, Cobranza y los enlaces de otros
// módulos (?action=cobrar&player=…).
function cobraA(playerId,nombre){
  if(!canCashWrite||!playerId)return;
  // Lo que se eligió en "¿Qué vas a cobrar?" (se lee antes de cerrar: cerrar lo limpia).
  const que=QUE_COBRO[collectQue]?collectQue:'todo';
  closeModals();
  // La cara del Tanner (09/11/2026): si la lista de Cobranza ya trae su foto
  // completa se usa; si no, la hoja la pide sola.
  const fila=tablero?.players?.find(x=>x.playerId===playerId);
  const foto=fila?.photoPath?{bucket:fila.photoBucket,path:fila.photoPath,thumbPath:fila.photoThumbPath}:null;
  abrirCobro({club:ctx.organization_name||'',rpc,org,playerId,nombre,preseleccion:que,quien:ctx.display_name||'',compartida:esCuentaCompartida(ctx),foto,
    alTerminar:async()=>{await Promise.all([load(),loadReceivables()]);tablero=null;renderCollections();cargaConcilia(true);}});
}
function quickCollect(playerId,name){cobraA(playerId,name);}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-quick-collect]');if(b)quickCollect(b.dataset.quickCollect,b.dataset.name,b.dataset.amount);});

/* ¿Quién registró este movimiento, de verdad?

   El club reportó un egreso de $600 que decía "Pagó: Michel" y lo había
   capturado la cuenta iPad. El nombre escrito tapaba a la cuenta real porque
   el servidor los mandaba en un solo campo, con el tecleado ganando.

   Son dos hechos distintos y aquí se enseñan como dos:
     DECLARADO  lo que alguien escribió. Se teclea. No prueba nada.
     AUDITADO   la cuenta desde la que se guardó. No se puede teclear. */
document.addEventListener('click',async e=>{
  const b=e.target.closest?.('[data-audit]');if(!b)return;
  const antes=b.textContent;b.disabled=true;b.textContent='…';
  try{
    const a=await rpc('v2_movement_audit',{organization_id:org,movement_id:b.dataset.audit});
    const f=v=>{try{return new Intl.DateTimeFormat('es-MX',{dateStyle:'long',timeStyle:'short'}).format(new Date(v));}catch(err){return String(v||'—');}};
    const cuenta=a?.audited?.account||'—';
    const rol=a?.audited?.role?` · ${a.audited.role}`:'';
    const escrito=a?.declared?.name;
    const difieren=a?.declaredDiffersFromAccount;
    const partes=[`<p class="audit-linea"><span>Se guardó desde la cuenta</span><strong>${esc(cuenta)}${esc(rol)}</strong></p>`,
      `<p class="audit-linea"><span>El</span><strong>${esc(f(a?.audited?.at))}</strong></p>`];
    if(escrito)partes.push(`<p class="audit-linea"><span>${esc(a.declared.label||'Quién')} (texto escrito a mano)</span><strong>${esc(escrito)}</strong></p>`);
    if(a?.declared?.counterparty)partes.push(`<p class="audit-linea"><span>${a.kind==='expense'?'Proveedor':'Pagador'} (texto)</span><strong>${esc(a.declared.counterparty)}</strong></p>`);
    if(a?.audited?.reconciledByAccount)partes.push(`<p class="audit-linea"><span>Conciliado por</span><strong>${esc(a.audited.reconciledByAccount)}</strong></p>`);
    if(a?.audited?.voidedByAccount)partes.push(`<p class="audit-linea"><span>Anulado desde</span><strong>${esc(a.audited.voidedByAccount)}</strong></p>`);
    const alerta=difieren
      ? `<p class="audit-alerta"><b>El nombre escrito no es la cuenta que lo guardó.</b> Alguien en <b>${esc(cuenta)}</b> escribió “${esc(escrito)}”. Si eso no cuadra, pregúntale a quien usa esa cuenta.</p>`
      : '';
    // Una cuenta que no es de una persona no contesta "quién": lo dice en vez
    // de dejar que el nombre de la cuenta se lea como un nombre propio.
    const compartida=`<p class="audit-nota">Si varias personas entran con la misma cuenta, esto dice el dispositivo, no la persona. Una cuenta por persona es lo único que lo resuelve.</p>`;
    $('auditBody').innerHTML=partes.join('')+alerta+compartida;
    modal('auditModal',true);
  }catch(err){
    message('movementsMessage',friendlyMontos(err));
  }finally{ b.disabled=false;b.textContent=antes; }
});
// COBRAR (21/10/2026): primero "¿Qué vas a cobrar?" —buscar al Tanner o una
// tarjeta (Tienda, Estacionamiento, Otro ingreso)— y al entrar a una, "‹"
// regresa. El patrocinador es una liga discreta: casi nunca pasa.
const TITULO_COBRO={player:'Lo paga un patrocinador',tienda:'Tienda',gafete:'Estacionamiento',general:'Otro ingreso'};
/* Lo de todos los días, a un toque (13/11/2026). Presidencia: "que sea más
   accesible registrar una inscripción, mensualidad o reinscripción... botones
   fáciles de usar, tipo iOS, y si hay otro, que diga otro". Primero se elige
   QUÉ; luego de quién. "Otro" guarda lo demás: todo lo que debe un Tanner,
   Tienda, Estacionamiento, otro ingreso y patrocinador. */
const QUE_COBRO={mensualidad:['Mensualidad','¿De quién es la mensualidad?'],inscripcion:['Inscripción','¿A quién inscribes?'],reinscripcion:['Reinscripción','¿Quién se reinscribe?']};
let collectQue='';
function setCollectQue(que){collectQue=que||'';setCollectMode('player');if(collectQue)setTimeout(()=>$('collectPlayerSearch')?.focus(),60);}
function setCollectMode(mode){
  if(mode==='tienda'&&!canTienda)mode='player';
  if(mode==='gafete'&&!canGafete)mode='player';
  collectMode=mode;document.querySelectorAll('.cashier-tabs button').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));
  const enInicio=mode==='player'&&!$('collectSponsorMode')?.checked;
  const enRaiz=enInicio&&!collectQue,unoSolo=enInicio&&!!QUE_COBRO[collectQue];
  $('collectModal')?.classList.toggle('en-inicio',enInicio);
  $('collectModal')?.classList.toggle('en-raiz',enRaiz);
  $('collectModal')?.classList.toggle('uno-solo',unoSolo);
  $('collectVolver')?.classList.toggle('hidden',enRaiz);
  if($('collectTitle'))$('collectTitle').textContent=enRaiz?'¿Qué vas a cobrar?':unoSolo?QUE_COBRO[collectQue][0]:enInicio?'Otro cobro':TITULO_COBRO[mode];
  const eti=document.querySelector('#collectPlayerBox .tsearch-label');
  if(eti)eti.innerHTML=unoSolo?esc(QUE_COBRO[collectQue][1]):'Un Tanner <small>uniforme, hermanos y todo lo que debe</small>';
  $('playerFields').classList.toggle('hidden',mode!=='player');$('generalFields').classList.toggle('hidden',mode!=='general');
  $('tiendaFields').classList.toggle('hidden',mode!=='tienda');
  $('gafeteFields')?.classList.toggle('hidden',mode!=='gafete');
  $('saveCollect').textContent=mode==='player'?'Registrar cobro':mode==='tienda'?'Cobrar pedido':mode==='gafete'?textoGafete():'Registrar ingreso';
  // Otro ingreso: el botón dice qué falta o exactamente qué se cobra.
  $('saveCollect').classList.toggle('pago-boton',mode==='general');
  if(mode==='general')flujoIngreso?.pinta();else $('saveCollect').classList.remove('pago-listo');
  $('saveCollect').classList.toggle('hidden',(mode==='player'&&!$('collectSponsorMode')?.checked)||(mode==='tienda'&&!$('tiendaOrder').value)||(mode==='gafete'&&!gafeteListo()));
  $('cashierHelp').textContent=mode==='tienda'
    ?'El cobro queda ligado al pedido: se ve en Pedidos, en el estado de cuenta de la familia y en la caja del día.'
    :mode==='gafete'?'Se cobra, se le da folio y queda entregado en un solo paso. Si no tiene costo (patrocinio, staff), dalo desde Estacionamiento.'
    :canTienda?'¿Es un uniforme o algo de la tienda? Usa la pestaña Tienda / uniformes.':'';
  if(mode==='tienda')cargaPedidos();
  if(mode==='gafete')cargaGafetes();
  message('collectMessage');
}

/* ===== Tienda / uniformes =====

   Los uniformes se mandan a hacer y se aceptan anticipos. Taquilla los
   cobraba como "Otro ingreso · Uniforme" (medido el 02/10/2026: 9 cobros,
   $10,318, ninguno ligado a un pedido), así que el pedido nunca se enteraba
   del anticipo, la hoja de producción no veía la talla y nadie sabía cuánto
   faltaba. Aquí se busca al Tanner, se ve lo que pidió y lo que debe, y el
   cobro se liga al pedido. Si todavía no pidió nada, "Nuevo pedido" abre el
   mostrador y regresa aquí para cobrar el anticipo. */
const canTienda=moduleAccess(navigation,'tienda',true);
if(!canTienda)document.querySelector('.cobrar-que [data-que="tienda"]')?.remove();
let pedidos=[],pedidosCargados=false,jugadoresTienda=null;
/* El buscador de Taquilla usa v2_billing_players, que pide permiso de
   Cobranza. Quien cobra sin ver Cobranza (Operaciones: desde i2 ya puede
   cobrar mensualidades con permiso de Taquilla) se quedaba con el buscador
   vacío. Para encontrar al Tanner basta el padrón de Jugadores; lo que no se
   enseña sin Cobranza es su adeudo. Sirve al cobro de mensualidad y a la
   tienda. */
const fuenteTienda=()=>(billingPlayers&&billingPlayers.length)?billingPlayers:(jugadoresTienda||[]);
async function cargaJugadoresTienda(){
  if(jugadoresTienda||(billingPlayers&&billingPlayers.length)||!moduleAccess(navigation,'jugadores',false))return;
  try{
    const filas=await rpc('v2_players',{organization_id:org,status_filter:null})||[];
    jugadoresTienda=filas.filter(p=>(p.status_value||p.status)==='active')
      .map(p=>({player_id:p.id,player_name:`${p.first_name||''} ${p.last_name||''}`.replace(/\s+/g,' ').trim()}));
  }catch(e){jugadoresTienda=[];}
}
async function cargaPedidos(forzar=false){
  if(!canTienda)return;
  cargaJugadoresTienda();
  if(pedidosCargados&&!forzar){pintaPedidos();return;}
  try{ pedidos=await rpc('v2_orders_to_collect',{organization_id:org})||[]; pedidosCargados=true; }
  catch(e){ $('tiendaPedidos').innerHTML=`<p class="tienda-vacio">No se pudieron cargar los pedidos: ${esc(e.message||'')}</p>`; return; }
  pintaPedidos();
}
function piezaCorta(i){
  const extra=[i.talla&&`T. ${i.talla}`,(i.nombre||i.numero)&&`${i.nombre?String(i.nombre).toUpperCase():''}${i.numero?` #${i.numero}`:''}`.trim()].filter(Boolean).join(' · ');
  return `${i.quantity>1?`${i.quantity}× `:''}${i.kit?`${i.kit}: `:''}${i.description}${extra?` (${extra})`:''}`;
}
function pintaPedidos(){
  const caja=$('tiendaPedidos'),jugador=$('tiendaPlayer').value,elegido=$('tiendaOrder').value;
  const lista=jugador?pedidos.filter(o=>String(o.playerId)===String(jugador)):pedidos;
  const nombre=$('tiendaPlayerSearch').value.trim();
  const nuevo=$('tiendaNuevo');
  nuevo.href=`/v2/captura/?desde=taquilla${jugador?`&tanner=${encodeURIComponent(jugador)}`:''}`;
  nuevo.textContent=jugador?`＋ Nuevo pedido para ${nombre.split(/\s+/)[0]||'este Tanner'}`:'＋ Nuevo pedido';
  if(!lista.length){
    caja.innerHTML=`<p class="tienda-vacio">${jugador?`${esc(nombre)} no tiene pedidos con saldo pendiente.`:'No hay pedidos con saldo pendiente.'}</p>`;
    return;
  }
  caja.innerHTML=`<span class="tienda-titulo">${jugador?'Sus pedidos con saldo':`Pedidos con saldo · ${lista.length}`}</span>`+lista.map(o=>{
    const quien=o.playerName||o.customerName||'Sin nombre';
    const piezas=(o.items||[]).slice(0,4).map(i=>`<li>${esc(piezaCorta(i))}</li>`).join('')+((o.items||[]).length>4?`<li class="mas">+${o.items.length-4} pieza(s) más</li>`:'');
    return `<button type="button" class="tienda-pedido${String(o.id)===String(elegido)?' on':''}" data-pedido="${esc(o.id)}">
      <div class="tp-top"><b>${esc(o.folio||'Pedido')}</b><span>${esc(quien)}${o.category?` · ${esc(o.category)}`:''}</span></div>
      <ul>${piezas}</ul>
      <div class="tp-dinero"><span>Total ${money.format(Number(o.total||0))}</span><span>Pagado ${money.format(Number(o.paid||0))}</span><strong>Falta ${money.format(Number(o.balance||0))}</strong></div>
    </button>`;}).join('');
}
function eligePedido(id){
  const o=pedidos.find(x=>String(x.id)===String(id));if(!o)return;
  $('tiendaOrder').value=o.id;
  $('tiendaAmount').value=escribeMonto(o.balance);
  $('tiendaCobro').classList.remove('hidden');
  $('saveCollect').classList.remove('hidden');
  pintaPedidos();
  $('tiendaAmount').focus();
}
$('tiendaPedidos')?.addEventListener('click',e=>{const b=e.target.closest('[data-pedido]');if(b)eligePedido(b.dataset.pedido);});
document.querySelectorAll('.tienda-atajos [data-parte]').forEach(b=>b.addEventListener('click',()=>{
  const o=pedidos.find(x=>String(x.id)===String($('tiendaOrder').value));if(!o)return;
  $('tiendaAmount').value=escribeMonto(parteDe(o.balance,b.dataset.parte));$('tiendaAmount').dispatchEvent(new Event('input'));
}));
// Otro ingreso: si eligen Pedido Tienda (31/12/2026: Uniforme y Tienda se juntaron), se avisa que hay un camino que sí guarda el pedido.
$('generalCategory')?.addEventListener('change',e=>$('generalTiendaAviso')?.classList.toggle('hidden',!canTienda||!/^(uniforme|tienda|pedido tienda)$/i.test(e.target.value)));
$('irATienda')?.addEventListener('click',()=>{
  const id=$('generalPlayer').value,nombre=$('generalPlayerSearch').value;
  setCollectMode('tienda');
  if(id){$('tiendaPlayer').value=id;$('tiendaPlayerSearch').value=nombre;$('tiendaPlayerClear')?.classList.remove('hidden');pintaPedidos();}
});
$('tabTienda')?.classList.toggle('hidden',!canTienda);
/* ===== Estacionamiento =====

   Pedido de Presidencia (05/10/2026): "en taquilla se pueda cobrar todo".
   El gafete se cobra aquí igual que en Estacionamiento: con el mismo
   movimiento único (v2_parking_express), así que se cobra lo que debe ESE
   gafete (no la mensualidad más vieja), se le da folio y queda entregado.
   Antes, cobrarlo aquí como "Otro ingreso" metía el dinero a caja pero el
   gafete seguía "por cobrar" y nadie lo entregaba. Sin costo (patrocinio,
   staff) se queda en Estacionamiento: aquí sólo se cobra. */
const canGafete=moduleAccess(navigation,'estacionamiento',true);
let gafetes=null,gafetePrecios={tanner:0,vip:0},gafeteNuevo=false;
const gafeteSaldo=p=>p.status==='approved'?Number(p.balance||0):Number(gafetePrecios[p.pass_type||'tanner']||0);
const gafeteNombreDe=p=>p.player||p.holder||'Sin nombre';
async function cargaGafetes(forzar=false){
  if(!canGafete)return;
  cargaJugadoresTienda();
  if(gafetes&&!forzar){pintaGafetes();return;}
  try{
    const d=await rpc('v2_parking_passes',{organization_id:org,status_filter:null})||{};
    gafetePrecios=d.prices||{tanner:d.price||0,vip:d.price||0};
    // Sólo lo que tiene algo que cobrar: solicitudes con costo y autorizados que deben.
    gafetes=(d.passes||[]).filter(p=>(p.status==='requested'&&!p.is_courtesy)||(p.status==='approved'&&Number(p.balance||0)>0));
  }catch(e){$('gafetePendientes').innerHTML=`<p class="tienda-vacio">No se pudieron cargar los gafetes: ${esc(e.message||'')}</p>`;return;}
  pintaGafetes();
}
function pintaGafetes(){
  const caja=$('gafetePendientes');if(!caja)return;
  const jugador=$('gafetePlayer').value,nombre=$('gafetePlayerSearch').value.trim(),elegido=$('gafetePase').value;
  const lista=(gafetes||[]).filter(p=>!jugador||String(p.player_id)===String(jugador));
  const nuevoTxt=jugador?`＋ Gafete nuevo para ${esc(nombre.split(/\s+/)[0]||'este Tanner')}`:'＋ Gafete nuevo';
  const filas=lista.map(p=>`<button type="button" class="tienda-pedido gafete-item${String(p.id)===String(elegido)?' on':''}" data-gafete="${esc(p.id)}">
      <div class="tp-top"><b class="gafete-placa">${esc(p.plate||'Sin placas')}</b><span>${esc(gafeteNombreDe(p))}${p.category?` · ${esc(p.category)}`:''}</span></div>
      <div class="tp-dinero"><span>${p.status==='requested'?'Lo pidió desde el portal':'Autorizado, sin entregar'}</span><strong>Cobrar ${money.format(gafeteSaldo(p))}</strong></div>
    </button>`).join('');
  caja.innerHTML=(lista.length?`<span class="tienda-titulo">${jugador?'Sus gafetes por cobrar':`Gafetes por cobrar · ${lista.length}`}</span>${filas}`
    :`<p class="tienda-vacio">${jugador?`${esc(nombre)} no tiene gafetes por cobrar.`:'No hay gafetes por cobrar.'}</p>`)
    +`<button type="button" class="tienda-nuevo-btn gafete-nuevo-btn${gafeteNuevo?' on':''}" id="gafeteNuevoBtn">${nuevoTxt}</button>`;
}
function gafeteListo(){
  if($('gafetePase')?.value)return true;
  if(!gafeteNuevo)return false;
  if(!$('gafetePlayer').value&&!$('gafeteNombre').value.trim())return false;
  return String($('gafetePlaca').value||'').replace(/[^A-Za-z0-9]/g,'').length>=5&&Boolean($('gafeteVehiculo').value.trim());
}
function montoGafete(){
  const id=$('gafetePase')?.value;
  if(id){const p=(gafetes||[]).find(x=>String(x.id)===String(id));return p?gafeteSaldo(p):0;}
  return Number(gafetePrecios[$('gafeteTipo')?.value||'tanner']||0);
}
function textoGafete(){return gafeteListo()?`Cobrar ${money.format(montoGafete())} y entregar`:'Cobrar gafete';}
function refrescaGafete(){
  const listo=gafeteListo();
  $('gafeteCobro').classList.toggle('hidden',!($('gafetePase').value||gafeteNuevo));
  $('gafeteMonto').innerHTML=`Se cobra <b>${money.format(montoGafete())}</b> y el gafete queda entregado con su folio.`;
  $('saveCollect').textContent=textoGafete();
  $('saveCollect').classList.toggle('hidden',!listo);
}
function eligeGafete(id){
  $('gafetePase').value=id;gafeteNuevo=false;
  $('gafeteNuevo').classList.add('hidden');
  pintaGafetes();refrescaGafete();
}
function abreGafeteNuevo(){
  $('gafetePase').value='';gafeteNuevo=true;
  $('gafeteNuevo').classList.remove('hidden');
  $('gafeteNombreWrap').classList.toggle('hidden',!!$('gafetePlayer').value);
  pintaGafetes();refrescaGafete();
  ($('gafetePlayer').value?$('gafetePlaca'):$('gafeteNombre')).focus();
}
$('gafetePendientes')?.addEventListener('click',e=>{
  if(e.target.closest('#gafeteNuevoBtn')){abreGafeteNuevo();return;}
  const b=e.target.closest('[data-gafete]');if(b)eligeGafete(b.dataset.gafete);
});
['gafetePlaca','gafeteNombre','gafeteVehiculo'].forEach(id=>$(id)?.addEventListener('input',refrescaGafete));
$('gafeteTipo')?.addEventListener('change',refrescaGafete);
$('tabGafete')?.classList.toggle('hidden',!canGafete);
// Otro ingreso · Estacionamiento: el dinero entraría a caja pero el gafete no se enteraría.
$('generalCategory')?.addEventListener('change',e=>$('generalGafeteAviso')?.classList.toggle('hidden',!canGafete||!/^estacionamiento$/i.test(e.target.value)));
$('irAGafete')?.addEventListener('click',()=>{
  const id=$('generalPlayer').value,nombre=$('generalPlayerSearch').value;
  setCollectMode('gafete');
  if(id){$('gafetePlayer').value=id;$('gafetePlayerSearch').value=nombre;$('gafetePlayerClear')?.classList.remove('hidden');pintaGafetes();}
});

/* Deshacer en lugar de "¿Seguro?" (19/11/2026, Presidencia). Cobrar, registrar
   un ingreso o un pago ya no pregunta "DOBLE CHECK · ¿Es correcto?": se
   registra de una vez y abajo sale "Cobro registrado · Deshacer". La base
   (h95, v2_undo_recent) sólo deja deshacer a quien lo registró y dentro de 2
   minutos; el aviso se va a los 100 segundos para no ofrecer lo que ya no se
   puede. No se borra nada: queda anulado con motivo y en la bitácora. Los
   cobros de pedido y de gafete siguen con su confirmación: tocan el pedido y
   el gafete entregado. */
const SEGUNDOS_DESHACER=100;
/* Presidencia (25/11/2026): "se queda siempre el pago registrado... no lo
   podemos quitar". Ahora el aviso:
   - se cierra con la X o deslizándolo hacia abajo;
   - a los 8 segundos se encoge a un botoncito "Deshacer 1:32" en la esquina
     para no tapar la pantalla;
   - cuenta con la hora real: si la app se fue a segundo plano, al volver ya
     no ofrece deshacer lo que la base ya no deja (2 minutos).
   Cerrarlo no anula nada; después se borra desde Movimientos. */
const SEGUNDOS_GRANDE=8;
let avisoDeshacerTimer=null,avisoDeshacerTic=null;
const mmss=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
function cierraAvisoDeshacer(){const el=$('avisoDeshacer');clearTimeout(avisoDeshacerTimer);clearInterval(avisoDeshacerTic);if(el){el.hidden=true;el.classList.remove('compacto');el.style.transform='';}}
function ofreceDeshacer(m){
  let el=$('avisoDeshacer');
  if(!el){
    el=document.createElement('div');el.id='avisoDeshacer';el.className='aviso-deshacer';el.setAttribute('role','status');el.setAttribute('aria-live','polite');document.body.appendChild(el);
    // Deslizar hacia abajo lo quita.
    let y0=null;
    el.addEventListener('touchstart',e=>{y0=e.touches[0].clientY;el.style.transition='none';},{passive:true});
    el.addEventListener('touchmove',e=>{if(y0==null)return;const dy=Math.max(0,e.touches[0].clientY-y0);el.style.transform=`translate(var(--ad-x),${dy}px)`;},{passive:true});
    el.addEventListener('touchend',e=>{if(y0==null)return;const dy=(e.changedTouches[0]?.clientY||y0)-y0;y0=null;el.style.transition='';el.style.transform='';if(dy>40)cierraAvisoDeshacer();});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)el.__tic?.();});
  }
  clearTimeout(avisoDeshacerTimer);clearInterval(avisoDeshacerTic);
  el.classList.remove('compacto');
  el.innerHTML=`<span class="aviso-deshacer-txt"></span><button type="button" class="aviso-deshacer-btn">Deshacer <small></small></button><button type="button" class="aviso-deshacer-x" aria-label="Cerrar aviso">×</button><i class="aviso-deshacer-barra" aria-hidden="true"></i>`;
  el.querySelector('.aviso-deshacer-txt').textContent=m.texto;
  el.hidden=false;
  const btn=el.querySelector('.aviso-deshacer-btn'),reloj=btn.querySelector('small'),barra=el.querySelector('.aviso-deshacer-barra');
  const hasta=Date.now()+SEGUNDOS_DESHACER*1000,grandeHasta=Date.now()+SEGUNDOS_GRANDE*1000;
  const tic=()=>{
    if(!btn.isConnected)return;
    const falta=Math.ceil((hasta-Date.now())/1000);
    if(falta<=0)return cierraAvisoDeshacer();
    reloj.textContent=mmss(falta);
    barra.style.transform=`scaleX(${Math.max(0,falta/SEGUNDOS_DESHACER)})`;
    if(Date.now()>=grandeHasta)el.classList.add('compacto');
  };
  el.__tic=tic;tic();avisoDeshacerTic=setInterval(tic,1000);
  el.querySelector('.aviso-deshacer-x').addEventListener('click',cierraAvisoDeshacer);
  btn.addEventListener('click',async()=>{
    clearInterval(avisoDeshacerTic);el.classList.remove('compacto');
    btn.disabled=true;btn.textContent='Deshaciendo…';
    try{
      await rpc('v2_undo_recent',{organization_id:org,kind:m.kind,movement_id:m.id});
      el.querySelector('.aviso-deshacer-txt').textContent='Listo, se deshizo. Queda anotado en el historial.';
      btn.remove();barra.remove();
      await Promise.all([load(),loadReceivables()]);tablero=null;renderCollections();cargaConcilia(true);
    }catch(e){
      el.querySelector('.aviso-deshacer-txt').textContent=String(e?.message||e||'No se pudo deshacer.');
      btn.remove();barra.remove();
    }
    clearTimeout(avisoDeshacerTimer);avisoDeshacerTimer=setTimeout(cierraAvisoDeshacer,4000);
  });
}
async function confirmDoubleCheck(o){
  if(!window.tosConfirm)return true;
  return window.tosConfirm({kicker:'DOBLE CHECK',title:o.title,message:o.message,confirmText:o.confirmText||'Sí, confirmar',cancelText:'Revisar'});
}
async function postCollect(){
  const btn=$('saveCollect');btn.disabled=true;message('collectMessage');
  let deshacer=null;
  try{
    if(collectMode==='player'){
      const player=$('collectPlayer').value,playerName=$('collectPlayerSearch').value.trim(),amount=montoDe('collectAmount'),date=$('collectDate').value;
      if(!player||!Number.isFinite(amount)||amount<=0||!date)throw new Error('Completa Tanner, monto y fecha.');
      if($('collectPayerType').value==='sponsor'&&!$('collectPayerName').value.trim())throw new Error('Indica el patrocinador.');
      // El monto esperado es lo que permite el indicador de diferencias. Va
      // opcional: obligarlo frenaria a quien esta cobrando con el papa enfrente.
      const esperadoCrudo=$('collectExpected')?.value.trim()||'';
      const esperado=esperadoCrudo===''?null:montoDe('collectExpected',{},true);
      if(esperado!==null&&(!Number.isFinite(esperado)||esperado<0))throw new Error('El monto esperado no puede ser negativo.');
      const idPago=await rpc('v2_post_payment',{organization_id:org,player_id:player,amount,payment_date:date,method:$('collectMethod').value,reference:$('collectReference').value.trim()||null,concept:'Mensualidad',payer_type:$('collectPayerType').value,payer_name:$('collectPayerName').value.trim()||null,collected_by_name:quienDelClub('collectCollectedBy'),idempotency_key:key('cashier-payment'),expected_amount:esperado,observations:$('collectObservations')?.value.trim()||null});
      usaFuncion('cobro_registrado');
      if(idPago)deshacer={kind:'payment',id:idPago,texto:`Cobro registrado · ${money.format(amount)}${playerName?` · ${playerName}`:''}`};
      // Presidencia puede registrar y aprobar en un paso. Se hace como dos
      // llamadas a proposito: asi el historial guarda el paso por pendiente y
      // queda escrito quien aprobo, en vez de que el pago aparezca aprobado
      // sin que nadie lo haya revisado.
      if(idPago&&$('collectApprove')?.checked){
        try{ await rpc('v2_reconcile_payment',{organization_id:org,payment_id:idPago,action:'approve',reason:'Aprobado por Presidencia al registrarlo',reference:null}); }
        catch(err){ message('collectMessage','El cobro quedó registrado, pero no se pudo aprobar: '+String(err?.message||err)); }
      }
    }else if(collectMode==='tienda'){
      const o=pedidos.find(x=>String(x.id)===String($('tiendaOrder').value));
      if(!o)throw new Error('Elige el pedido que se va a cobrar.');
      const amount=montoDe('tiendaAmount',{max:Number(o.balance||0),quienTope:'Al pedido sólo le faltan'}),date=$('tiendaDate').value;
      if(!Number.isFinite(amount)||amount<=0||!date)throw new Error('Completa monto y fecha.');
      if(amount>Number(o.balance||0)+0.005)throw new Error(`Al pedido sólo le faltan ${money.format(Number(o.balance||0))}.`);
      const quien=o.playerName||o.customerName||'este cliente';
      const resto=resta(o.balance,amount);
      const okDbl=await confirmDoubleCheck({title:'Confirma el cobro del pedido',message:`Vas a cobrar ${money.format(amount)} del pedido ${o.folio} de ${quien} · ${methodLabel($('tiendaMethod').value)}. ${resto>0.005?`Quedará a deber ${money.format(resto)}.`:'Con esto queda pagado.'} ¿Es correcto?`,confirmText:'Sí, cobrar'});
      if(!okDbl){btn.disabled=false;return;}
      await rpc('v2_post_order_payment_at_cashier',{organization_id:org,order_id:o.id,amount,payment_date:date,method:$('tiendaMethod').value,
        reference:$('tiendaReference').value.trim()||null,payer_type:o.playerId?'guardian':'other',payer_name:o.playerId?null:(o.customerName||null),
        collected_by_name:quienDelClub('tiendaCollectedBy'),idempotency_key:key('cashier-order')});
      pedidosCargados=false;
    }else if(collectMode==='gafete'){
      if(!gafeteListo())throw new Error('Elige el gafete o completa nombre, placas y marca.');
      const id=$('gafetePase').value,p=id?(gafetes||[]).find(x=>String(x.id)===String(id)):null;
      const player=$('gafetePlayer').value||null,nombreNuevo=$('gafeteNombre').value.trim();
      const quien=p?gafeteNombreDe(p):(player?$('gafetePlayerSearch').value.trim():nombreNuevo);
      const placa=p?p.plate:$('gafetePlaca').value.trim().toUpperCase();
      const amount=montoGafete();
      const okDbl=await confirmDoubleCheck({title:'Confirma el gafete',message:`Vas a cobrar ${money.format(amount)} del gafete de ${quien} (${placa}) · ${methodLabel($('gafeteMethod').value)}, y queda entregado. ¿Es correcto?`,confirmText:'Sí, cobrar y entregar'});
      if(!okDbl){btn.disabled=false;return;}
      const r=await rpc('v2_parking_express',{organization_id:org,pass_id:p?p.id:null,
        holder_kind:p?null:(player?'familia':'other'),player_id:p?null:player,
        holder_name:p||player?null:nombreNuevo,holder_phone:null,
        plate:p?null:placa,vehicle:p?null:($('gafeteVehiculo').value.trim()||null),
        pass_type:p?null:$('gafeteTipo').value,courtesy:false,courtesy_reason:null,
        method:$('gafeteMethod').value,reference:$('gafeteReference').value.trim()||null,
        collected_by_name:quienDelClub('gafeteCollectedBy'),idempotency_key:key('cashier-parking')});
      gafetes=null;
      closeModals();await Promise.all([load(),loadReceivables()]);tablero=null;renderCollections();cargaConcilia(true);
      if(window.tosAlert)await window.tosAlert({kicker:'ESTACIONAMIENTO',title:`Entrega el gafete ${r?.folio||''}`.trim(),
        message:`Cobrado ${money.format(Number(r?.paid||amount))}. Dale a ${quien} el gafete ${r?.folio||''} para ${placa}.`});
      return;
    }else{
      const amount=montoDe('generalAmount'),date=$('generalDate').value,category=(($('generalCategory').value==='__otra__')?($('generalCategoryOther')?.value||''):$('generalCategory').value).trim(),concept=$('generalConcept').value.trim();
      if(!Number.isFinite(amount)||amount<=0||!date||!category||!concept)throw new Error('Completa monto, fecha, categoría y concepto.');
      const idIngreso=await rpc('v2_post_general_income',{organization_id:org,amount,payment_date:date,method:$('generalMethod').value,category,concept,payer_name:$('generalPayer').value.trim()||null,reference:$('generalReference').value.trim()||null,idempotency_key:key('cashier-income'),player_id:$('generalPlayer').value||null});
      if(idIngreso)deshacer={kind:'payment',id:idIngreso,texto:`Ingreso registrado · ${money.format(amount)} · ${concept}`};
    }
    closeModals();await Promise.all([load(),loadReceivables()]);tablero=null;renderCollections();
    cargaConcilia(true);
    if(deshacer)ofreceDeshacer(deshacer);
  }catch(e){message('collectMessage',e.message||'No se pudo registrar.');}finally{btn.disabled=false;}
}
async function postExpense(){
  const btn=$('saveExpense');btn.disabled=true;message('expenseMessage');
  try{
    const amount=montoDe('expenseAmount'),date=$('expenseDate').value,category=(($('expenseCategory').value==='__otra__')?($('expenseCategoryOther')?.value||''):$('expenseCategory').value).trim(),concept=$('expenseConcept').value.trim(),who=$('expenseWho').value.trim();
    if(!Number.isFinite(amount)||amount<=0||!date||!category||!concept)throw new Error('Completa monto, fecha, categoría y concepto.');
    if(faltaQuien(category,who))throw new Error('Escribe a quién le pagaste: la nómina va con el nombre del profe.');
    const idGasto=await rpc('v2_post_expense',{organization_id:org,amount,expense_date:date,category,method:$('expenseMethod').value,reference:null,concept,metadata:who?{who}: {},supplier_name:who||null,paid_by_name:quienDelClub('expensePaidBy'),idempotency_key:key('cashier-expense')});
    closeModals();await load();
    if(idGasto)ofreceDeshacer({kind:'expense',id:idGasto,texto:`Pago registrado · ${money.format(amount)} · ${who||concept}`});
  }catch(e){message('expenseMessage',e.message||'No se pudo registrar el egreso.');}finally{btn.disabled=false;}
}

/* ----- Corte de caja en PDF -----

   Este botón decía "PDF" y hacía window.print(). En una laptop se veía bien,
   porque styles.css trae un @media print decente. En el teléfono no hacía
   NADA: en una PWA de iOS, window.print() es un no-op silencioso. Y Taquilla
   se opera desde el teléfono y desde el iPad de la banca, no desde una
   laptop, así que el botón llevaba roto justo donde se usa.

   Ahora genera el PDF de verdad, con el mismo jsPDF que ya usan los otros
   reportes: funciona igual en teléfono y en escritorio, y el botón cumple lo
   que promete.

   Lo que lleva el papel, y por qué:
     · Los movimientos ANULADOS aparecen, marcados. Un corte que esconde lo
       que se canceló no sirve para revisar nada.
     · Cada movimiento dice quién lo registró, y si eso vino de una cuenta
       compartida lo dice así en vez de fingir un nombre.
     · Si alguien capturó el efectivo contado, va la diferencia. Es el dato
       por el que se firma un corte.
     · Los renglones de firma se imprimen siempre: el papel se entrega. */
const COLUMNAS_CORTE=[
  {clave:'tipo',     titulo:'Tipo',      ancho:44},
  {clave:'categoria',titulo:'Categoría', ancho:80},
  {clave:'concepto', titulo:'Concepto',  ancho:116},
  {clave:'quien',    titulo:'Quién',     ancho:132},
  {clave:'metodo',   titulo:'Método',    ancho:58},
  {clave:'monto',    titulo:'Monto',     ancho:62, derecha:true},
  {clave:'estado',   titulo:'Estado',    ancho:56}
];
const ESTADO_CORTE={posted:'Publicado',void:'Anulado',refunded:'Reembolsado'};
// Quién registró el movimiento, con la misma honestidad que la pantalla: una
// cuenta compartida no es una persona, y un nombre tecleado no es una prueba.
function registroDeCorte(m){
  if(/^legacy/i.test(String(m.source||'')))return 'Del sistema anterior';
  if(!m.registeredBy)return '';
  return m.registeredByIsAccount
    ? `Desde ${m.registeredBy} · sin nombre`
    : `${m.type==='income'?'Cobró':'Pagó'}: ${m.registeredBy} (escrito)`;
}
async function exportaCortePdf(){
  if(!canViewLedger)return;
  const btn=$('printClose');
  // Sólo cambia el texto: el renglón también trae su ícono y su flecha.
  const txt=btn.querySelector('.otro-txt')||btn,antes=txt.textContent;
  btn.disabled=true;txt.textContent='Generando…';
  message('cutMessage');
  try{
    const fecha=$('businessDate').value||isoToday();
    const movs=snapshot?.movements||[];
    const {jsPDF}=await import('/vendor/jspdf.mjs');
    const doc=new jsPDF({unit:'pt',format:'letter'});
    const ancho=doc.internal.pageSize.getWidth();
    const alto=doc.internal.pageSize.getHeight();
    const margen=32;
    let y=margen;

    const pesos=v=>money.format(Number(v||0));
    const hoy=new Intl.DateTimeFormat('es-MX',{dateStyle:'long',timeStyle:'short'}).format(new Date());

    function filaCabecera(){
      doc.setFillColor(238,242,241);doc.rect(margen,y-9,ancho-margen*2,16,'F');
      doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(60,80,86);
      let x=margen+4;
      for(const c of COLUMNAS_CORTE){
        doc.text(c.titulo,c.derecha?x+c.ancho-8:x,y+2,{align:c.derecha?'right':'left'});
        x+=c.ancho;
      }
      y+=18;doc.setTextColor(7,25,30);
    }
    function espacio(n){ if(y+n>alto-margen-26){doc.addPage();y=margen;filaCabecera();} }

    doc.setFont('helvetica','bold');doc.setFontSize(15);doc.setTextColor(7,25,30);
    doc.text('Corte de caja',margen,y);y+=17;
    doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(100,118,123);
    doc.text(`${ctx.organization_name||''} · día de operación ${fecha}`,margen,y);y+=12;
    doc.text(`Generado el ${hoy}`,margen,y);y+=18;

    // Resumen. Es lo que alguien mira primero cuando le entregan el papel.
    doc.setTextColor(7,25,30);doc.setFont('helvetica','bold');doc.setFontSize(9.5);
    doc.text('Resumen del día',margen,y);y+=14;
    doc.setFont('helvetica','normal');doc.setFontSize(9);
    const resumen=[
      ['Ingresos',pesos(snapshot?.incomeTotal)],
      ['Egresos',pesos(snapshot?.expenseTotal)],
      ['Neto',pesos(snapshot?.netTotal)],
      ['Efectivo esperado en caja',pesos(snapshot?.expectedCash)]
    ];
    const contado=$('countedCash')?.value;
    if(contado!==''&&contado!=null&&Number.isFinite(Number(contado))){
      const dif=Number(contado)-Number(snapshot?.expectedCash||0);
      resumen.push(['Efectivo contado',pesos(contado)]);
      resumen.push([Math.abs(dif)<1?'Diferencia':(dif>0?'Sobrante':'Faltante'),pesos(Math.abs(dif))]);
    }
    for(const [etiqueta,valor] of resumen){
      espacio(14);
      doc.text(etiqueta,margen,y);
      doc.text(valor,margen+250,y,{align:'right'});
      y+=13;
    }
    y+=8;

    const metodos=snapshot?.methods||[];
    if(metodos.length){
      espacio(30);
      doc.setFont('helvetica','bold');doc.setFontSize(9.5);doc.text('Por método de pago',margen,y);y+=14;
      doc.setFont('helvetica','normal');doc.setFontSize(9);
      for(const r of metodos){
        espacio(14);
        doc.text(methodLabel(r.method),margen,y);
        doc.text(`${pesos(r.income)}  /  ${pesos(r.expense)}  =  ${pesos(r.net)}`,margen+250,y,{align:'right'});
        y+=13;
      }
      doc.setFontSize(7.5);doc.setTextColor(140,155,158);
      doc.text('entró / salió = neto',margen+250,y,{align:'right'});y+=14;
      doc.setTextColor(7,25,30);
    }

    espacio(40);
    doc.setFont('helvetica','bold');doc.setFontSize(9.5);
    doc.text(`Movimientos del día · ${movs.length}`,margen,y);y+=16;
    if(!movs.length){
      doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(120,130,135);
      doc.text('Sin movimientos registrados en esta fecha.',margen,y);y+=16;
      doc.setTextColor(7,25,30);
    }else{
      filaCabecera();
      doc.setFont('helvetica','normal');doc.setFontSize(8.5);
      let rayado=false;
      for(const m of movs){
        const registro=registroDeCorte(m);
        const anulado=m.status&&m.status!=='posted';
        const alto2=registro?24:15;
        espacio(alto2);
        if(rayado){doc.setFillColor(249,251,250);doc.rect(margen,y-9,ancho-margen*2,alto2-1,'F');}
        rayado=!rayado;
        // Un movimiento anulado se lee distinto sin depender del color: en una
        // impresión en blanco y negro el gris no se nota.
        if(anulado)doc.setTextColor(150,60,55); else doc.setTextColor(7,25,30);
        const fila={
          tipo:m.type==='income'?'Cobro':'Pago',
          categoria:m.category||'—',
          concepto:m.concept||'—',
          quien:m.playerName||m.who||'—',
          metodo:methodLabel(m.method),
          monto:`${m.type==='income'?'+':'−'} ${pesos(m.amount)}`,
          estado:ESTADO_CORTE[m.status]||m.status||'—'
        };
        let x=margen+4;
        for(const c of COLUMNAS_CORTE){
          const txt=doc.splitTextToSize(String(fila[c.clave]??'—'),c.ancho-8)[0]||'';
          doc.text(txt,c.derecha?x+c.ancho-8:x,y,{align:c.derecha?'right':'left'});
          x+=c.ancho;
        }
        y+=13;
        if(registro){
          doc.setFontSize(7.5);doc.setTextColor(125,140,144);
          doc.text(doc.splitTextToSize(registro,ancho-margen*2-8)[0]||'',margen+4+COLUMNAS_CORTE[0].ancho,y);
          doc.setFontSize(8.5);y+=11;
        }
      }
      doc.setTextColor(7,25,30);
    }

    // El papel se firma: por eso los renglones van siempre, haya o no
    // movimientos. Un corte en cero también se entrega.
    espacio(70);
    y+=14;
    doc.setDrawColor(220,229,227);doc.line(margen,y,ancho-margen,y);y+=28;
    doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(120,130,135);
    const medio=(ancho-margen*2)/2;
    doc.line(margen,y,margen+medio-20,y);
    doc.line(margen+medio+20,y,ancho-margen,y);
    y+=12;
    doc.text('Entrega (nombre y firma)',margen,y);
    doc.text('Recibe (nombre y firma)',margen+medio+20,y);

    const paginas=doc.internal.getNumberOfPages();
    for(let i=1;i<=paginas;i++){
      doc.setPage(i);doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(140,155,158);
      doc.text(`Página ${i} de ${paginas} · TannerOS`,ancho-margen,alto-18,{align:'right'});
    }
    doc.save(`corte-de-caja-${fecha}.pdf`);
    message('cutMessage',`Corte generado con ${movs.length} movimiento${movs.length===1?'':'s'}.`,'success');
  }catch(e){
    // El botón nunca vuelve a quedarse mudo: si jsPDF no carga (sin red, por
    // ejemplo) el papel no sale, pero la pantalla lo dice.
    message('cutMessage',`No pudimos generar el corte: ${String(e?.message||e)}`);
  }finally{ btn.disabled=false;txt.textContent=antes; }
}

$('businessDate').value=isoToday();$('collectDate').value=isoToday();$('generalDate').value=isoToday();$('expenseDate').value=isoToday();
$('businessDate').addEventListener('change',cargaCaja);
$('openCollect').disabled=!canCashWrite;$('openCollect').addEventListener('click',()=>{if(canCashWrite){resetCollectForm();modal('collectModal',true);cargaJugadoresTienda();}});
if(!canPayWrite){$('openExpense').classList.add('disabled');$('openExpense').setAttribute('aria-disabled','true');$('paySubtitle').textContent='Sin permiso para pagar';}
$('openExpense').addEventListener('click',()=>{if(canPayWrite){resetExpenseForm();modal('expenseModal',true);}});
$('modalBackdrop').addEventListener('click',closeModals);document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',closeModals));
// Los modales nuevos usan .close-modal, que en esta pantalla no estaba
// conectado a nada: la cruz no cerraba.
document.querySelectorAll('.close-modal').forEach(b=>b.addEventListener('click',closeModals));
document.querySelectorAll('.cashier-tabs button').forEach(b=>b.addEventListener('click',()=>setCollectMode(b.dataset.mode)));

$('collectForm').addEventListener('submit',e=>{e.preventDefault();postCollect();});$('expenseForm').addEventListener('submit',e=>{e.preventDefault();postExpense();});
$('printClose').addEventListener('click',exportaCortePdf);$('countedCash')?.addEventListener('input',renderReconcile);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModals();});
const _params=new URLSearchParams(location.search);const action=_params.get('action');
if(action==='cobrar'&&canCashWrite&&_params.get('player'))setTimeout(()=>cobraA(_params.get('player'),decodeURIComponent(_params.get('name')||'')),150);
else if(action==='cobrar'&&canCashWrite)setTimeout(()=>{resetCollectForm();modal('collectModal',true);cargaJugadoresTienda();try{const pid=_params.get('player'),amt=_params.get('amount'),pnm=_params.get('name');if(pid){if(typeof setCollectMode==='function')setCollectMode('player');const hp=$('collectPlayer');if(hp)hp.value=pid;const sp=$('collectPlayerSearch');if(sp&&pnm)sp.value=decodeURIComponent(pnm);const cc=$('collectPlayerClear');if(cc)cc.classList.remove('hidden');}if(amt&&$('collectAmount'))$('collectAmount').value=amt;}catch(e){}},150);
if(action==='pagar'&&canPayWrite)setTimeout(()=>{modal('expenseModal',true);},150);
let collectionsSearchTimer=null;
$('collectionsSearch')?.addEventListener('input',()=>{
  $('collectionsSearchClear')?.classList.toggle('hidden',!$('collectionsSearch').value);
  collectionsExpanded=false;
  clearTimeout(collectionsSearchTimer);collectionsSearchTimer=setTimeout(renderCollections,120);
});
$('collectionsSearchClear')?.addEventListener('click',()=>{$('collectionsSearch').value='';$('collectionsSearchClear').classList.add('hidden');collectionsExpanded=false;renderCollections();});
document.querySelectorAll('.collections-filters button').forEach(b=>b.addEventListener('click',()=>{
  collectionsFilter=b.dataset.collectionsFilter;collectionsExpanded=false;
  document.querySelectorAll('.collections-filters button').forEach(x=>x.classList.toggle('active',x===b));
  renderCollections();
}));
$('collectionsToggle')?.addEventListener('click',()=>{collectionsExpanded=!collectionsExpanded;renderCollections();});
document.addEventListener('click',e=>{
  const v=e.target.closest?.('[data-cob-vista]');
  if(v){cobVista=v.dataset.cobVista;try{localStorage.setItem('tanneros:cobranza:vista',cobVista);}catch{}renderCollections();return;}
  const ir=e.target.closest?.('[data-cob-ir]');
  if(ir){collectionsFilter=ir.dataset.cobIr;collectionsExpanded=false;document.querySelectorAll('.collections-filters button').forEach(x=>x.classList.toggle('active',x.dataset.collectionsFilter===collectionsFilter));renderCollections();$('collectionsList')?.scrollIntoView({block:'start',behavior:'smooth'});return;}
  if(e.target.closest?.('[data-cob-recordar-todos]')){const box=$('cobRecordarLista');if(box){const abrir=box.classList.contains('hidden');box.classList.toggle('hidden',!abrir);if(abrir)pintaRecordarTodos();}return;}
  const rec=e.target.closest?.('[data-cob-recordado]');
  if(rec){
    // El recordatorio queda en el seguimiento del Tanner (una vez al día): así
    // cuenta en la barra de quien cobra (h70) y se ve en su ficha.
    const id=rec.dataset.cobRecordado;
    if(!recordados().has(id))rpc('v2_add_collection_note',{organization_id:org,player_id:id,kind:'whatsapp',body:'WhatsApp: Recordatorio de pago'}).catch(e=>console.warn('seguimiento',e));
    marcaRecordado(id);
    if(rec.hasAttribute('data-cob-mision-sigue')){
      // La misión avanza a la siguiente familia; la fila de abajo también queda en Enviado.
      setTimeout(()=>{pintaMision();document.querySelectorAll(`.cob-wa[data-cob-recordado="${CSS.escape(id)}"]`).forEach(a=>{a.textContent='Enviado';a.classList.add('hecho');});},50);
    }else setTimeout(()=>{rec.textContent='Enviado';rec.classList.add('hecho');pintaMision();},50);
  }
});

conLigaDePago(rpc);
/* Nada de esto detiene la pantalla (26/12/2026: "si quiero entrar a distintas
   pantallas, se traba"). Antes se esperaba a las cuatro consultas para dibujar
   las pestañas: una lenta las escondía y una caída las dejaba sin salir nunca.
   Cada dato entra solo cuando llega. */
loadPlayers().catch(()=>{}).then(()=>{if(tablero)renderCollections();});
cargaCaja();
loadReceivables().catch(()=>{});
renderCollections().catch(()=>{});


// === Corregir movimiento (VAR · solo Presidencia): Borrar o Reembolsar ===
let pendingVoid=null;
function openVoid(o){
  pendingVoid=o;const refund=o.kind==='refund';
  $('voidKicker').textContent=refund?'COBRO DE TANNER':(o.kind==='void-income'?'COBRO':'PAGO');
  $('voidTitle').textContent=refund?'Reembolsar cobro':'Borrar movimiento';
  $('voidSummary').textContent=o.sum||'';
  const hint=$('voidHint');if(hint){hint.textContent=refund?'Devuelve el dinero y regresa el saldo del Tanner. Su cuenta no se descuadra.':'';hint.classList.toggle('hidden',!refund);}
  const cta=$('voidConfirm');cta.textContent=refund?'Reembolsar':'Sí, borrar';cta.classList.toggle('refund-mode',refund);
  $('voidReason').value='';$('voidMessage').classList.add('hidden');
  $('voidModal').classList.remove('hidden');$('modalBackdrop').classList.remove('hidden');
  setTimeout(()=>$('voidReason').focus(),60);
}
function closeVoid(){pendingVoid=null;$('voidModal').classList.add('hidden');$('modalBackdrop').classList.add('hidden');}
async function confirmVoid(){
  if(!pendingVoid)return;
  const reason=($('voidReason').value||'').trim(),msg=$('voidMessage');
  if(!reason){msg.textContent='Escribe el motivo (queda en el VAR).';msg.classList.remove('hidden');return;}
  const btn=$('voidConfirm');btn.disabled=true;
  try{
    if(pendingVoid.kind==='refund'){await rpc('v2_correct_tanner_payment',{organization_id:org,payment_id:pendingVoid.id,reason});}
    else if(pendingVoid.kind==='void-income'){await rpc('v2_void_income',{organization_id:org,payment_id:pendingVoid.id,reason});}
    else{await rpc('v2_void_expense',{organization_id:org,expense_id:pendingVoid.id,reason});}
    closeVoid();await Promise.all([load(),loadReceivables()]);tablero=null;renderCollections();
  }catch(e){msg.textContent=(e&&e.message)||'No se pudo completar.';msg.classList.remove('hidden');}
  finally{btn.disabled=false;}
}
document.addEventListener('click',e=>{const b=e.target.closest?.('.void-income');if(b&&b.dataset.void){openVoid({id:b.dataset.void,kind:b.dataset.kind,amount:Number(b.dataset.amt||0),method:b.dataset.method||'',sum:b.dataset.sum});}if(e.target.closest?.('[data-close-void]'))closeVoid();});
$('voidConfirm')?.addEventListener('click',confirmVoid);
$('generalCategory')?.addEventListener('change',e=>$('generalCategoryOtherWrap')?.classList.toggle('hidden',e.target.value!=='__otra__'));
$('expenseCategory')?.addEventListener('change',e=>$('expenseCategoryOtherWrap')?.classList.toggle('hidden',e.target.value!=='__otra__'));


// === Buscador inteligente de Tanners (por cualquier nombre, sin acentos) ===
function tannerSearchInit(boxId,searchId,hiddenId,resultsId,clearId,onSelect,fuente){
  const lista=()=>(typeof fuente==='function'?fuente():billingPlayers)||[];
  const inp=$(searchId),hid=$(hiddenId),res=$(resultsId),clr=$(clearId);
  if(!inp||!hid||!res)return;
  const DIACRITICS=new RegExp(String.fromCharCode(0x5b)+String.fromCharCode(0x300)+'-'+String.fromCharCode(0x36f)+String.fromCharCode(0x5d),'g');
  const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(DIACRITICS,'');
  function render(q){
    const nq=norm(q).trim();
    if(!nq){res.classList.add('hidden');res.innerHTML='';return;}
    const toks=nq.split(/\s+/);
    const matches=lista().filter(p=>{const n=norm(p.player_name);return toks.every(t=>n.includes(t));}).slice(0,25);
    // Los conceptos abiertos de cada Tanner, para no tener que adivinar qué se le cobra.
    const pend={};
    (receivables||[]).forEach(r=>{if(r.player_id)(pend[r.player_id]=pend[r.player_id]||[]).push(r);});
    const detalle=p=>{
      const filas=(pend[p.player_id]||[]).slice(0,3);
      if(!filas.length)return '<small class="tsearch-none">Sin adeudo</small>';
      return `<small class="tsearch-conc">${filas.map(r=>
        `${esc(conceptoCorto(r))} · ${money.format(Number(r.balance_due||0))}`).join(' — ')}${
        (pend[p.player_id]||[]).length>3?' — …':''}</small>`;
    };
    res.innerHTML=matches.length?matches.map(p=>
      `<button type="button" class="tsearch-opt" data-id="${p.player_id}"><span>${esc(p.player_name)}</span>${detalle(p)}</button>`
    ).join(''):'<div class="tsearch-empty">Sin coincidencias</div>';
    res.classList.remove('hidden');
  }
  inp.addEventListener('input',()=>{hid.value='';if(clr)clr.classList.toggle('hidden',!inp.value);render(inp.value);});
  inp.addEventListener('focus',()=>{if(inp.value)render(inp.value);});
  res.addEventListener('click',e=>{const b=e.target.closest('.tsearch-opt');if(!b)return;hid.value=b.dataset.id;inp.value=(b.querySelector('span')?.textContent||b.textContent).trim();res.classList.add('hidden');if(clr)clr.classList.remove('hidden');if(typeof onSelect==='function'){const pl=lista().find(x=>String(x.player_id)===String(b.dataset.id));onSelect(pl);}});
  if(clr)clr.addEventListener('click',()=>{hid.value='';inp.value='';res.classList.add('hidden');clr.classList.add('hidden');inp.focus();});
  document.addEventListener('click',e=>{if(!e.target.closest('#'+boxId))res.classList.add('hidden');});
}
tannerSearchInit('generalPlayerBox','generalPlayerSearch','generalPlayer','generalPlayerResults','generalPlayerClear');
tannerSearchInit('tiendaPlayerBox','tiendaPlayerSearch','tiendaPlayer','tiendaPlayerResults','tiendaPlayerClear',()=>{
  $('tiendaOrder').value='';$('tiendaCobro').classList.add('hidden');$('saveCollect').classList.add('hidden');
  pintaPedidos();
  // Si sólo tiene un pedido con saldo, ya está elegido: un toque menos con la familia enfrente.
  const suyos=pedidos.filter(o=>String(o.playerId)===String($('tiendaPlayer').value));
  if(suyos.length===1)eligePedido(suyos[0].id);
},fuenteTienda);
tannerSearchInit('gafetePlayerBox','gafetePlayerSearch','gafetePlayer','gafetePlayerResults','gafetePlayerClear',()=>{
  $('gafetePase').value='';
  const suyos=(gafetes||[]).filter(p=>String(p.player_id)===String($('gafetePlayer').value));
  // Si ya pidió su gafete, queda elegido; si no, se abre el alta: un toque menos.
  if(suyos.length===1)eligeGafete(suyos[0].id);else if(!suyos.length)abreGafeteNuevo();else{gafeteNuevo=false;$('gafeteNuevo').classList.add('hidden');pintaGafetes();refrescaGafete();}
},fuenteTienda);
$('gafetePlayerClear')?.addEventListener('click',()=>{$('gafetePase').value='';gafeteNuevo=false;$('gafeteNuevo').classList.add('hidden');pintaGafetes();refrescaGafete();});
$('tiendaPlayerClear')?.addEventListener('click',()=>{$('tiendaOrder').value='';$('tiendaCobro').classList.add('hidden');$('saveCollect').classList.add('hidden');pintaPedidos();});
$('tiendaPlayerSearch')?.addEventListener('input',()=>{if(!$('tiendaPlayerSearch').value){$('tiendaOrder').value='';pintaPedidos();}});
/* De regreso del mostrador: /taquilla/?cobrar=tienda&tanner=…&pedido=…
   Se abre el cobro con ese pedido elegido para cobrar el anticipo ahí mismo. */
(async()=>{
  const q=new URLSearchParams(location.search);
  if(q.get('cobrar')!=='tienda'||!canTienda||!canCashWrite)return;
  resetCollectForm();modal('collectModal',true);setCollectMode('tienda');
  await cargaPedidos(true);
  const t=q.get('tanner'),pd=q.get('pedido');
  await cargaJugadoresTienda();
  if(t){const pl=fuenteTienda().find(x=>String(x.player_id)===String(t));$('tiendaPlayer').value=t;$('tiendaPlayerSearch').value=pl?.player_name||'';$('tiendaPlayerClear')?.classList.remove('hidden');}
  pintaPedidos();
  if(pd)eligePedido(pd);
  history.replaceState(null,'',location.pathname);
})();
// Si el Tanner ya tiene recargo generado (después del día 5, TC-004), se
// prellena la suma de todo lo pendiente — no solo la mensualidad — para que
// Taquilla no tenga que hacer la cuenta a mano ni se le olvide el recargo.
tannerSearchInit('collectPlayerBox','collectPlayerSearch','collectPlayer','collectPlayerResults','collectPlayerClear',(pl)=>{
  pintaPorQueEsteMonto(pl);
  // Salvo un patrocinador, elegir al Tanner abre su hoja de cobro.
  if(pl&&!$('collectSponsorMode')?.checked){cobraA(pl.player_id,pl.player_name);return;}
  if(!pl||$('collectAmount').value)return;
  const pendiente=(receivables||[]).filter(r=>r.player_id===pl.player_id).reduce((sum,r)=>sum+Number(r.balance_due||0),0);
  const sugerido=pendiente>0?pendiente:Number(pl.base_monthly_fee||0);
  $('collectAmount').value=escribeMonto(sugerido);
},fuenteTienda);

// Patrocinador: el único caso que sigue con el formulario de siempre.
$('collectSponsorMode')?.addEventListener('change',e=>{
  const on=e.target.checked;
  $('playerFields').classList.toggle('solo-busca',!on);
  $('saveCollect').classList.toggle('hidden',!on);
  if(on)$('collectPayerType').value='sponsor';
  setCollectMode('player');
});
$('collectSponsorLink')?.addEventListener('click',()=>{const c=$('collectSponsorMode');c.checked=true;c.dispatchEvent(new Event('change'));$('collectPlayerSearch')?.focus();});
$('collectVolver')?.addEventListener('click',()=>{const c=$('collectSponsorMode');
  // Desde "¿de quién?" u "Otro cobro" se regresa a los cuatro botones; desde Tienda y lo demás, a "Otro cobro".
  if(collectMode==='player'&&!c.checked){setCollectQue('');return;}
  if(c.checked){c.checked=false;c.dispatchEvent(new Event('change'));}setCollectMode('player');$('collectPlayerSearch')?.focus();});
document.querySelector('.cobrar-que')?.addEventListener('click',e=>{const b=e.target.closest('[data-que]');if(!b)return;
  // Tienda (31/12/2026): el segundo cobro más común, a un toque.
  if(b.dataset.que==='tienda'){collectQue='tienda';setCollectMode('tienda');return;}
  setCollectQue(b.dataset.que);});
// "¿A quién le cobras?": lo primero de la pantalla.
$('cobroRapido')?.classList.toggle('hidden',!canCashWrite);
if(canCashWrite)cargaJugadoresTienda();
tannerSearchInit('rapidoBox','rapidoSearch','rapidoPlayer','rapidoResults','rapidoClear',pl=>{
  if(!pl)return;
  $('rapidoSearch').value='';$('rapidoPlayer').value='';$('rapidoClear')?.classList.add('hidden');
  cobraA(pl.player_id,pl.player_name);
},fuenteTienda);

/* Por qué ese monto, dentro del cobro.
   Antes había que abrir "CUÁNTO COBRAR", buscar al Tanner otra vez y regresar.
   Ahora la respuesta aparece sola al elegirlo. Si el padrón todavía no está
   cargado, la línea no se inventa nada: se queda callada. */
function pintaPorQueEsteMonto(pl){
  const caja=$('collectPorQue');if(!caja)return;
  const fila=pl&&(montosData?.rows||[]).find(r=>String(r.playerId)===String(pl.player_id));
  if(!fila){ caja.classList.add('hidden'); caja.textContent=''; return; }
  const m=motivoDeFila(fila);
  const mensual=Number(fila.chargedFee||0);
  const partes=[`Mensualidad ${money.format(mensual)}`,etiquetaDeMotivo(fila)];
  if(fila.collectionNote)partes.push(fila.collectionNote);
  caja.className=`collect-porque wide nivel-${m.nivel}`;
  caja.innerHTML=`<i aria-hidden="true">${esc(m.icono)}</i> ${esc(partes.join(' · '))}`;
  caja.classList.remove('hidden');
}


// === Editar movimiento (solo Presidencia) ===
function avisoTaquilla(t){
  let el=document.getElementById('taqToast');
  if(!el){document.body.insertAdjacentHTML('beforeend','<div id="taqToast" class="pres-toast" role="status"></div>');el=document.getElementById('taqToast');}
  el.textContent=t;el.classList.add('visible');clearTimeout(avisoTaquilla.t);avisoTaquilla.t=setTimeout(()=>el.classList.remove('visible'),4500);
}
const _METHOD_VAL={'Efectivo':'cash','Transferencia':'transfer','Tarjeta':'card','Otro':'other'};
let pendingEdit=null;
function openEditMove(m){
  if(!m)return;pendingEdit=m;const income=m.type==='income';
  $('editKicker').textContent=income?'COBRO':'PAGO';
  $('editAmount').value=escribeMonto(m.amount);
  $('editDate').value=m.date||isoToday();
  $('editMethod').value=_METHOD_VAL[m.method]||'other';
  $('editCategory').value=m.category&&m.category!=='—'?m.category:'';
  $('editConcept').value=m.concept&&m.concept!=='—'?m.concept:'';
  $('editWho').value=(m.who&&m.who!=='—')?m.who:'';
  $('editPlayerBox').classList.toggle('hidden',!income);
  if(income){$('editPlayer').value=m.playerId||'';$('editPlayerSearch').value=m.playerId?(m.playerName||''):'';$('editPlayerClear').classList.toggle('hidden',!m.playerId);}
  $('editReason').value='';
  $('editMessage').classList.add('hidden');
  $('editModal').classList.remove('hidden');$('modalBackdrop').classList.remove('hidden');
}
function closeEditMove(){pendingEdit=null;$('editModal').classList.add('hidden');$('modalBackdrop').classList.add('hidden');}
async function saveEditMove(){
  if(!pendingEdit)return;const m=pendingEdit,income=m.type==='income',msg=$('editMessage');
  const leido=leeMonto($('editAmount').value);
  if(!leido.ok){msg.textContent=leido.error;msg.classList.remove('hidden');$('editAmount').setAttribute('aria-invalid','true');$('editAmount').focus();return;}
  const amount=leido.valor;
  const motivo=$('editReason').value.trim();
  if(income&&motivo.length<3){msg.textContent='Escribe el motivo del cambio (queda en la bitácora).';msg.classList.remove('hidden');$('editReason').focus();return;}
  const btn=$('editSave');btn.disabled=true;
  try{
    if(income){
      await rpc('v2_update_payment',{organization_id:org,payment_id:m.id,amount,method:$('editMethod').value,category:$('editCategory').value.trim(),concept:$('editConcept').value.trim(),payer_name:$('editWho').value.trim()||null,payment_date:$('editDate').value||null,reference:m.reference||null,player_id:$('editPlayer').value||null,reason:motivo});
    }else{
      await rpc('v2_update_expense',{organization_id:org,expense_id:m.id,amount,method:$('editMethod').value,category:$('editCategory').value.trim(),concept:$('editConcept').value.trim(),supplier_name:$('editWho').value.trim()||null,expense_date:$('editDate').value||null,reference:m.reference||null});
    }
    // Con la fecha corregida, si el mes quedó pagado a tiempo, el recargo se
    // quita solo (h63), igual que al editar desde la ficha del Tanner.
    let quitado=0;
    if(income&&m.playerId){try{const q=await rpc('v2_waive_on_time_late_fees',{organization_id:org,player_id:m.playerId});quitado=Number(q?.amount||0);}catch{/* sin permiso: el pago ya quedó */}}
    closeEditMove();tablero=null;await Promise.all([load(),loadReceivables()]);renderCollections();
    if(quitado>0)avisoTaquilla(`Pago corregido. Se quitó el recargo de ${money.format(quitado)}: con esa fecha pagó a tiempo.`);
  }catch(e){msg.textContent=(e&&e.message)||'No se pudo guardar.';msg.classList.remove('hidden');}
  finally{btn.disabled=false;}
}
document.addEventListener('click',e=>{
  const b=e.target.closest?.('.edit-move');
  if(b&&b.dataset.edit){openEditMove(buscaMovimiento(b.dataset.edit));return;}
  if(e.target.closest?.('[data-close-edit]'))closeEditMove();
});
$('editSave')?.addEventListener('click',saveEditMove);
tannerSearchInit('editPlayerBox','editPlayerSearch','editPlayer','editPlayerResults','editPlayerClear');


/* ===== Montos de cobro =====
   Quien está en la ventanilla con el papá enfrente necesita una sola cosa:
   cuánto le cobro. El criterio de lectura vive en montos.js, que sí se puede
   probar sin navegador; aquí sólo se pinta y se filtra. */

const canViewMontos=moduleAccess(navigation,'taquilla',false)
  ||moduleAccess(navigation,'cobranza',false)
  ||moduleAccess(navigation,'contabilidad',false);
// Sólo Presidencia y Contabilidad exportan el reporte y fijan las tarifas.
const canExportMontos=ctx.role==='Presidencia'||moduleAccess(navigation,'contabilidad',false);
const canSetTarifas=ctx.role==='Presidencia';

let montosData=null,montosFiltro='all',montosQuery='',tarifas=[];

const mesActual=()=>new Date().toISOString().slice(0,7);
const periodoDeMes=m=>`${m||mesActual()}-01`;

// Sólo prepara el panel. Quién lo enseña y quién lo esconde es el selector
// "Ver": si esta función también tocara `hidden`, habría dos dueños de la
// misma decisión y tarde o temprano se contradicen.
function preparaMontos(){
  if(!$('montosPeriod').value)$('montosPeriod').value=mesActual();
  $('montosTarifas').classList.toggle('hidden',!canSetTarifas);
  $('montosPdf').classList.toggle('hidden',!canExportMontos);
  // El padrón ya se trae al arrancar (lo necesita COBRAR para decir por qué es
  // ese monto). Abrir la vista no vuelve a pedirlo si es del mismo periodo.
  if(montosData&&String(montosData.billingPeriod)===periodoDeMes($('montosPeriod').value)){
    llenaSelectoresMontos();pintaMontos();
  }else{
    cargaMontos();
  }
}

async function cargaMontos(){
  message('montosMessage');
  $('montosList').innerHTML='<p class="cashier-help">Calculando…</p>';
  try{
    montosData=await rpc('v2_collection_amounts',{organization_id:org,billing_period:periodoDeMes($('montosPeriod').value)});
  }catch(e){
    $('montosList').innerHTML='';
    message('montosMessage',friendlyMontos(e));
    return;
  }
  llenaSelectoresMontos();
  pintaMontos();
}

function friendlyMontos(e){
  const t=String(e?.message||e||'');
  if(/Not authorized/i.test(t))return 'Tu rol no tiene acceso a los montos de cobro.';
  return t||'No pudimos cargar los montos.';
}

function llenaSelectoresMontos(){
  const filas=montosData?.rows||[];
  const cat=$('montosCategory'),tipo=$('montosType');
  const catSel=cat.value,tipoSel=tipo.value;
  const cats=new Map();
  filas.forEach(f=>{if(f.categoryId&&!cats.has(f.categoryId))cats.set(f.categoryId,f.categoryName||'Categoría');});
  cat.innerHTML='<option value="">Todas las categorías</option>'+
    [...cats].sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'es'))
      .map(([id,n])=>`<option value="${esc(id)}">${esc(n)}</option>`).join('');
  cat.value=catSel;
  tipo.innerHTML='<option value="">Todos los beneficios</option>'+
    tiposDeBeneficio(filas).map(t=>`<option value="${esc(t.valor)}">${esc(t.etiqueta)}</option>`).join('');
  tipo.value=tipoSel;
}

function filtrosActuales(){
  return {
    texto:montosQuery,
    categoria:$('montosCategory')?.value||'',
    tipo:$('montosType')?.value||'',
    soloConBeneficio:montosFiltro==='benefit',
    soloConSaldo:montosFiltro==='debt',
    soloPorVencer:montosFiltro==='expiring',
    soloSinMotivo:montosFiltro==='sinmotivo'
  };
}

function pintaMontos(){
  const todas=montosData?.rows||[];
  const filas=filtra(todas,filtrosActuales());
  const t=totales(filas);
  const resumen=montosData?.summary||{};

  $('montosSub').textContent=`Periodo ${montosData?.billingPeriod||'—'} · la fuente es la misma que ya cobra el club.`;

  $('montosKpis').innerHTML=`
    <article><span>Tanners</span><strong>${t.tanners}</strong><small>de ${todas.length} en el padrón</small></article>
    <article><span>Por cobrar del mes</span><strong>${money.format(t.aCobrar)}</strong><small>mensualidad y recargos abiertos</small></article>
    <article><span>Adeudo total</span><strong>${money.format(t.adeudo)}</strong><small>incluye meses anteriores</small></article>
    <article><span>De dónde sale</span><strong>${t.enPlan}</strong><small>en plan · ${t.conBeneficio} con beca · ${t.porAcuerdo} por acuerdo</small></article>`;

  // Los dos avisos de la pantalla, en orden de qué tan mal está la cosa.
  //
  // El primero es el que el club no tenía: cuántos Tanners pagan una cantidad
  // que nadie explicó. Antes eran invisibles porque el sistema los presentaba
  // como becados. Mientras este número no sea cero, el padrón no cuadra.
  const sinTarifa=Number(resumen.categoriesWithoutFee||0);
  const sinMotivo=Number(resumen.withoutReason||0);
  const aviso=$('montosAviso');
  const trozos=[];
  if(sinMotivo){
    trozos.push(`<b>${sinMotivo} Tanner${sinMotivo===1?'':'s'} paga${sinMotivo===1?'':'n'} distinto a su categoría y nadie registró por qué.</b>
      No ${sinMotivo===1?'es una beca':'son becas'}: el sistema ya no ${sinMotivo===1?'lo':'los'} cuenta como tal.
      Si varios pagan lo mismo, es un plan del club y se arregla de un toque en
      Tarifas y planes. Si es cosa de una familia, se escribe en su tarjeta.
      ${canSetTarifas?'<button type="button" id="avisoSinMotivo">Ver sólo esos</button>':''}`);
  }
  if(sinTarifa){
    trozos.push(`<b>${sinTarifa} categoría${sinTarifa===1?'':'s'} sin mensualidad ordinaria capturada.</b>
      Mientras falte, se muestra el monto final a cobrar pero no el desglose
      «ordinario − beneficio». El club nunca guardó ese número: el descuento venía
      metido a mano dentro de la cuota de cada Tanner.
      ${canSetTarifas?'<button type="button" id="avisoTarifas">Capturar tarifas</button>':''}`);
  }
  if(trozos.length){
    aviso.classList.remove('hidden');
    aviso.innerHTML=trozos.map(x=>`<p>${x}</p>`).join('');
    $('avisoTarifas')?.addEventListener('click',abreTarifas);
    $('avisoSinMotivo')?.addEventListener('click',()=>{
      montosFiltro='sinmotivo';
      $('montosChips')?.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x.dataset.montosFilter==='sinmotivo'));
      pintaMontos();
    });
  }else{
    aviso.classList.add('hidden');aviso.innerHTML='';
  }

  $('montosList').innerHTML=filas.map(tarjetaMonto).join('');
  $('montosEmpty').classList.toggle('hidden',filas.length>0);
  $('montosList').querySelectorAll('[data-acuerdo]').forEach(b=>
    b.addEventListener('click',()=>pideAcuerdo(b.dataset.acuerdo)));
}

function tarjetaMonto(f){
  const d=desglose(f);
  const v=estadoVigencia(f);
  const cobrar=aCobrarHoy(f);
  const soloEtiqueta=beneficiosSoloEtiqueta(f);

  const lineaDesglose=d.completo
    ? `<div class="monto-desglose${d.inconsistente?' rara':''}">
         <b>${money.format(d.ordinaria)}</b> ordinaria −
         <b>${money.format(d.beneficio)}</b> beneficio =
         <b>${money.format(d.final)}</b> mensualidad
         ${d.inconsistente?'<br>Paga más que la tarifa de su categoría. Revisar el dato.':''}
       </div>`
    : `<div class="monto-desglose parcial">Mensualidad: <b>${money.format(d.final)}</b>. ${esc(d.motivo)}</div>`;

  const nota=f.collectionNote?`<div class="monto-nota">${esc(f.collectionNote)}</div>`:'';
  const etiquetas=soloEtiqueta.length
    ? `<div class="monto-nota">${soloEtiqueta.length===1?'Este beneficio está':'Estos beneficios están'} registrado${soloEtiqueta.length===1?'':'s'} como etiqueta: no descuenta${soloEtiqueta.length===1?'':'n'} nada por su cuenta. El monto de arriba ya es el que se cobra.</div>`
    : '';
  const saldo=Number(f.outstanding||0);

  return `<article class="monto-card">
    <div class="monto-top">
      <span class="monto-quien"><strong>${esc(f.name||'Tanner')}</strong>
        <small>${esc(f.categoryName||'Sin categoría')}${f.family?` · ${esc(f.family)}`:''}</small></span>
      <span class="monto-cobrar${cobrar?'':' cero'}"><b>${money.format(cobrar)}</b><span>A cobrar</span></span>
    </div>
    <div class="monto-cond">
      <span class="cond-chip nivel-${esc(motivoDeFila(f).nivel)}"><i aria-hidden="true">${esc(motivoDeFila(f).icono)}</i>${esc(etiquetaDeMotivo(f))}</span>
      <span class="vig vig-${v.nivel}"><i aria-hidden="true">${esc(v.icono)}</i>${esc(v.texto)}</span>
    </div>
    ${lineaDesglose}
    ${etiquetas}
    ${nota}
    ${arreglarMotivo(f)}
    <div class="monto-saldo${saldo>0?'':' limpio'}">${saldo>0?`Adeudo total ${money.format(saldo)}`:'Sin adeudo'}</div>
  </article>`;
}

/* El hueco no sólo se enseña: se puede cerrar desde donde se ve.

   Hay dos maneras de que un Tanner pague distinto, y el club usa las dos: un
   plan del club (varios pagan lo mismo, se arregla en Tarifas y planes de un
   solo golpe) o un acuerdo con esa familia (uno solo, se escribe aquí). Sin
   este botón, los casos de una sola familia no tendrían dónde caer y el padrón
   nunca llegaría a cero. */
function arreglarMotivo(f){
  if(!canSetTarifas)return '';
  if(motivoDeFila(f).clave!=='sin_motivo')return '';
  return `<div class="monto-arreglo" id="arreglo-${esc(f.playerId)}">
    <button type="button" data-acuerdo="${esc(f.playerId)}">Registrar lo acordado con la familia</button>
  </div>`;
}

function pideAcuerdo(playerId){
  const caja=$(`arreglo-${playerId}`);if(!caja)return;
  caja.classList.add('editando');
  caja.innerHTML=`<input type="text" id="acuerdo-${esc(playerId)}" maxlength="80" placeholder="¿Qué se acordó? Ej. paga la abuela, viene sólo martes">
    <button type="button" data-guardaacuerdo="${esc(playerId)}">Guardar</button>`;
  const input=caja.querySelector('input');
  input?.focus();
  input?.addEventListener('keydown',e=>{ if(e.key==='Enter'){e.preventDefault();caja.querySelector('[data-guardaacuerdo]')?.click();} });
  caja.querySelector('[data-guardaacuerdo]').addEventListener('click',b=>guardaAcuerdo(playerId,b.currentTarget));
}

async function guardaAcuerdo(playerId,btn){
  message('montosMessage');
  const nota=String($(`acuerdo-${playerId}`)?.value||'').trim();
  if(!nota){ message('montosMessage','Escribe qué se acordó: sin eso vuelve a quedar sin motivo.'); return; }
  btn.disabled=true;const antes=btn.textContent;btn.textContent='…';
  try{
    // Sin monto: se registra POR QUÉ paga lo que ya paga. Cambiarle la cuota
    // desde aquí sería otra decisión y merece su propia pantalla.
    await rpc('v2_set_player_fee_note',{organization_id:org,player_id:playerId,note:nota});
    await cargaMontos();
    message('montosMessage','Guardado. Ese Tanner ya dice por qué paga lo que paga.','success');
  }catch(e){ message('montosMessage',friendlyMontos(e)); btn.disabled=false; btn.textContent=antes; }
}

/* ----- Tarifas y planes por categoría (Presidencia) -----

   Una categoría no tiene un precio: tiene una lista de precios. Baby Tanner
   cobra 550 a quien viene toda la semana y 400 a quien viene un día, y las dos
   cifras son del club. Lo que no puede pasar es que la segunda viva sólo en la
   cabeza de quien cobra: ahí es donde se descuadra.

   Por eso, abajo de cada categoría, salen los montos que ya se están cobrando
   y que no corresponden a ningún plan ni a ninguna beca. Ponerles nombre los
   convierte en plan y liga de un toque a todos los que ya lo pagan. No les
   cambia un peso: les pone de dónde sale el peso que ya pagaban. */

let planesPorCategoria=[];

async function abreTarifas(){
  if(!canSetTarifas)return;
  modal('tarifasModal',true);
  message('tarifasMessage');
  $('tarifasList').innerHTML='<p class="cashier-help">Cargando…</p>';
  try{
    const [t,p]=await Promise.all([
      rpc('v2_category_fees',{organization_id:org}),
      rpc('v2_category_plans',{organization_id:org})
    ]);
    tarifas=t||[]; planesPorCategoria=p||[];
  }
  catch(e){ $('tarifasList').innerHTML=''; message('tarifasMessage',friendlyMontos(e)); return; }
  pintaTarifas();
}

function planesDe(categoryId){
  return planesPorCategoria.find(x=>String(x.categoryId)===String(categoryId))
      ||{plans:[],unnamedAmounts:[]};
}

function pintaTarifas(){
  $('tarifasList').innerHTML=tarifas.map(c=>{
    const sug=c.suggested==null?null:Number(c.suggested);
    const pc=planesDe(c.categoryId);
    const planes=(pc.plans||[]).map(p=>
      `<span class="plan-chip">${esc(p.name||'Plan')} · ${money.format(Number(p.monthlyFee||0))} · ${Number(p.players||0)}</span>`).join('');
    const sueltos=(pc.unnamedAmounts||[]).map(u=>{
      const n=Number(u.players||0);
      return `<div class="plan-suelto" id="suelto-${esc(c.categoryId)}-${Number(u.monthlyFee)}">
        <span><b>${money.format(Number(u.monthlyFee||0))}</b> · ${n} Tanner${n===1?'':'s'} sin plan ni beca</span>
        <button type="button" class="sug" data-nombrar="${esc(c.categoryId)}" data-monto="${Number(u.monthlyFee)}">Nombrar como plan</button>
      </div>`;
    }).join('');
    return `<div class="tarifa-row">
      <div><strong>${esc(c.name||c.code||'Categoría')}</strong>
        <small>${Number(c.activePlayers||0)} activos · ${Number(c.feeSpread||0)} cuota${Number(c.feeSpread||0)===1?'':'s'} distinta${Number(c.feeSpread||0)===1?'':'s'} hoy</small>
        ${sug!=null&&Number(c.monthlyFee||0)!==sug?`<button type="button" class="sug" data-sug="${esc(c.categoryId)}" data-valor="${sug}">Usar la más común: ${money.format(sug)}</button>`:''}
      </div>
      <div><input type="number" min="0" step="10" id="tarifa-${esc(c.categoryId)}" value="${c.monthlyFee==null?'':Number(c.monthlyFee)}" placeholder="—">
        <button type="button" data-guardar="${esc(c.categoryId)}">Guardar</button></div>
      ${planes||sueltos?`<div class="plan-zona">${planes?`<div class="plan-chips">${planes}</div>`:''}${sueltos}</div>`:''}
    </div>`;
  }).join('');
  $('tarifasList').querySelectorAll('[data-sug]').forEach(b=>b.addEventListener('click',()=>{
    const input=$(`tarifa-${b.dataset.sug}`); if(input)input.value=b.dataset.valor;
  }));
  $('tarifasList').querySelectorAll('[data-guardar]').forEach(b=>b.addEventListener('click',()=>guardaTarifa(b.dataset.guardar,b)));
  $('tarifasList').querySelectorAll('[data-nombrar]').forEach(b=>b.addEventListener('click',()=>
    pideNombreDePlan(b.dataset.nombrar,Number(b.dataset.monto))));
}

// El nombre se pide en el mismo renglón, no en otro modal encima del modal.
function pideNombreDePlan(categoryId,monto){
  const caja=$(`suelto-${categoryId}-${monto}`);if(!caja)return;
  caja.classList.add('editando');
  caja.innerHTML=`<span><b>${money.format(monto)}</b> · ¿cómo le dice el club?</span>
    <input type="text" id="plannombre-${esc(categoryId)}-${monto}" maxlength="40" placeholder="Ej. Un día, Fin de semana, Medio tiempo">
    <button type="button" data-crear="${esc(categoryId)}" data-monto="${monto}">Crear plan</button>`;
  caja.querySelector('[data-crear]').addEventListener('click',b=>creaPlan(categoryId,monto,b.currentTarget));
  const input=caja.querySelector('input');
  input?.focus();
  input?.addEventListener('keydown',e=>{ if(e.key==='Enter'){e.preventDefault();caja.querySelector('[data-crear]')?.click();} });
}

async function creaPlan(categoryId,monto,btn){
  message('tarifasMessage');
  const nombre=String($(`plannombre-${categoryId}-${monto}`)?.value||'').trim();
  if(!nombre){ message('tarifasMessage','El plan necesita un nombre para que sirva de algo.'); return; }
  btn.disabled=true;const antes=btn.textContent;btn.textContent='…';
  try{
    const r=await rpc('v2_create_category_plan',{organization_id:org,category_id:categoryId,
      name:nombre,monthly_fee:monto,assign_matching:true});
    const n=Number(r?.assigned||0);
    const [t,p]=await Promise.all([
      rpc('v2_category_fees',{organization_id:org}),
      rpc('v2_category_plans',{organization_id:org})
    ]);
    tarifas=t||[]; planesPorCategoria=p||[];
    pintaTarifas();
    message('tarifasMessage',
      `Listo: "${nombre}" queda como plan del club. ${n} Tanner${n===1?'':'es'} ${n===1?'quedó ligado':'quedaron ligados'} y ya no ${n===1?'aparece':'aparecen'} como beca. No se les cambió el monto.`,
      'success');
    cargaMontos();
  }catch(e){ message('tarifasMessage',friendlyMontos(e)); btn.disabled=false; btn.textContent=antes; }
}

async function guardaTarifa(categoryId,btn){
  message('tarifasMessage');
  const input=$(`tarifa-${categoryId}`);
  const crudo=String(input?.value??'').trim();
  const valor=crudo===''?null:Number(crudo);
  if(valor!==null&&(!Number.isFinite(valor)||valor<0)){
    message('tarifasMessage','La mensualidad no puede ser negativa.');return;
  }
  btn.disabled=true;const antes=btn.textContent;btn.textContent='…';
  try{
    await rpc('v2_set_category_fee',{organization_id:org,category_id:categoryId,monthly_fee:valor});
    tarifas=await rpc('v2_category_fees',{organization_id:org})||[];
    pintaTarifas();
    message('tarifasMessage','Tarifa guardada. No cambia lo que el sistema cobra: sólo el desglose.','success');
    if(!$('montosPanel').classList.contains('hidden'))cargaMontos();
  }catch(e){ message('tarifasMessage',friendlyMontos(e)); }
  finally{ btn.disabled=false;btn.textContent=antes; }
}

$('closeMontos')?.addEventListener('click',()=>mostrarVista(null,true));
$('montosTarifas')?.addEventListener('click',abreTarifas);
$('montosPeriod')?.addEventListener('change',cargaMontos);
$('montosCategory')?.addEventListener('change',pintaMontos);
$('montosType')?.addEventListener('change',pintaMontos);
$('montosSearch')?.addEventListener('input',e=>{
  montosQuery=e.target.value;
  $('montosSearchClear')?.classList.toggle('hidden',!montosQuery);
  pintaMontos();
});
$('montosSearchClear')?.addEventListener('click',()=>{
  $('montosSearch').value='';montosQuery='';
  $('montosSearchClear').classList.add('hidden');pintaMontos();
});
$('montosChips')?.querySelectorAll('[data-montos-filter]').forEach(b=>b.addEventListener('click',()=>{
  montosFiltro=b.dataset.montosFilter;
  $('montosChips').querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));
  pintaMontos();
}));

/* ----- Reporte de montos de cobro en PDF -----
   Sale de las MISMAS filas que se están viendo, ya filtradas. Si el papel
   dijera otra cosa que la pantalla, alguien iba a cobrar de más. */
async function exportaMontosPdf(){
  if(!canExportMontos)return;
  const btn=$('montosPdf');
  const antes=btn.textContent;
  btn.disabled=true;btn.textContent='Generando…';
  message('montosMessage');
  try{
    const f=filtrosActuales();
    const filas=filtra(montosData?.rows||[],f);
    if(!filas.length){message('montosMessage','No hay Tanners que coincidan con esos filtros.');return;}

    const catalogo={
      categorias:Object.fromEntries([...$('montosCategory').options].map(o=>[o.value,o.textContent])),
      tipos:Object.fromEntries([...$('montosType').options].map(o=>[o.value,o.textContent]))
    };
    const {jsPDF}=await import('/vendor/jspdf.mjs');
    const doc=new jsPDF({unit:'pt',format:'letter',orientation:'landscape'});
    const ancho=doc.internal.pageSize.getWidth();
    const alto=doc.internal.pageSize.getHeight();
    const margen=32;
    let y=margen;

    const pesos=v=>money.format(Number(v||0));
    const hoy=new Intl.DateTimeFormat('es-MX',{dateStyle:'long',timeStyle:'short'}).format(new Date());

    function cabecera(){
      doc.setFont('helvetica','bold');doc.setFontSize(15);doc.setTextColor(7,25,30);
      doc.text('Reporte de montos de cobro',margen,y);y+=17;
      doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(100,118,123);
      doc.text(`${ctx.organization_name||''} · generado el ${hoy}`,margen,y);y+=12;
      doc.text(textoDeFiltros({...f,periodo:$('montosPeriod').value},catalogo),margen,y,{maxWidth:ancho-margen*2});y+=12;
      // Marca de uso interno: este papel trae montos de becas del club.
      doc.setTextColor(163,41,32);
      doc.text('DOCUMENTO DE CONSULTA INTERNA · no compartir fuera del club',margen,y);y+=14;
      doc.setTextColor(7,25,30);
      filaCabecera();
    }
    function filaCabecera(){
      doc.setFillColor(238,242,241);doc.rect(margen,y-9,ancho-margen*2,16,'F');
      doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(60,80,86);
      let x=margen+4;
      for(const c of COLUMNAS_REPORTE){
        doc.text(c.titulo,c.derecha?x+c.ancho-8:x,y+2,{align:c.derecha?'right':'left'});
        x+=c.ancho;
      }
      y+=18;doc.setTextColor(7,25,30);
    }
    function espacio(n){ if(y+n>alto-margen-26){doc.addPage();y=margen;filaCabecera();} }

    cabecera();
    doc.setFont('helvetica','normal');doc.setFontSize(8.5);
    let rayado=false;
    for(const fila of filas){
      espacio(15);
      const r=filaDeReporte(fila,pesos);
      if(rayado){doc.setFillColor(249,251,250);doc.rect(margen,y-9,ancho-margen*2,14,'F');}
      rayado=!rayado;
      let x=margen+4;
      for(const c of COLUMNAS_REPORTE){
        const txt=doc.splitTextToSize(String(r[c.clave]??'—'),c.ancho-8)[0]||'';
        doc.text(txt,c.derecha?x+c.ancho-8:x,y,{align:c.derecha?'right':'left'});
        x+=c.ancho;
      }
      y+=14;
    }

    const res=resumenDeReporte(filas,pesos);
    espacio(48);
    y+=6;
    doc.setDrawColor(220,229,227);doc.line(margen,y,ancho-margen,y);y+=15;
    doc.setFont('helvetica','bold');doc.setFontSize(9.5);
    doc.text(`${res.tanners} Tanners · Por cobrar ${res.aCobrar} · Adeudo total ${res.adeudo} · Con beneficio ${res.conBeneficio}`,margen,y);
    if(res.sinTarifa){
      y+=13;doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(122,90,18);
      doc.text(`${res.sinTarifa} Tanner${res.sinTarifa===1?'':'s'} sin mensualidad ordinaria capturada en su categoría: su columna "Ordinaria" sale en blanco.`,margen,y);
    }

    const paginas=doc.internal.getNumberOfPages();
    for(let i=1;i<=paginas;i++){
      doc.setPage(i);doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(140,155,158);
      doc.text(`Página ${i} de ${paginas} · TannerOS`,ancho-margen,alto-18,{align:'right'});
    }
    doc.save(nombreDeArchivo($('montosPeriod').value));
    message('montosMessage',`Reporte generado con ${filas.length} Tanners.`,'success');
  }catch(e){
    message('montosMessage',`No pudimos generar el PDF: ${String(e?.message||e)}`);
  }finally{ btn.disabled=false;btn.textContent=antes; }
}
$('montosPdf')?.addEventListener('click',exportaMontosPdf);

/* ===== Validación y conciliación de pagos =====
   Camino A: el pago sigue aplicando a la deuda al registrarse. Esto es la
   validación que va encima, con su historial. Sólo Presidencia aprueba. */
let conciliaData=null,conciliaFiltro='pending',conciliaQuery='',conciliaAccion=null;
const CONCILIA_TANTO=40;
let conciliaTope=CONCILIA_TANTO,conciliaPausa=null;

const canSeeConcilia=moduleAccess(navigation,'taquilla',false)
  ||moduleAccess(navigation,'cobranza',false)
  ||moduleAccess(navigation,'contabilidad',false);

function estadoChip(e){
  return `<span class="est est-${e.nivel}"><i aria-hidden="true">${esc(e.icono)}</i>${esc(e.etiqueta)}</span>`;
}

/* De qué es cada pago (13/11/2026). Presidencia: "que se especifique de qué
   es cada pago". La tarjeta decía "Abono pedido PED-…" o "Cobro general"; ahora
   lista lo que se pagó: los cargos que liquidó (mensualidad, recargo,
   inscripción) y las prendas del pedido. Sale de v2_payment_details (h92); si
   todavía no existe, la tarjeta se queda como antes. */
const detallePago=new Map();
async function cargaDetallesDePago(){
  const faltan=(conciliaData?.rows||[]).map(x=>x.paymentId).filter(id=>id&&!detallePago.has(id));
  if(!faltan.length)return false;
  try{
    const r=await rpc('v2_payment_details',{organization_id:org,payment_ids:faltan.slice(0,300)})||{};
    faltan.forEach(id=>detallePago.set(id,Array.isArray(r[id])?r[id]:[]));
    return true;
  }catch{return false;}
}
function detalleHtml(x){
  const d=detallePago.get(x.paymentId)||[];
  if(!d.length)return '';
  const muestra=d.slice(0,4),resto=d.length-muestra.length;
  return `<ul class="cc-que" aria-label="Qué se pagó">${muestra.map(t=>`<li>${esc(t)}</li>`).join('')}${resto>0?`<li class="cc-que-mas">y ${resto} más</li>`:''}</ul>`;
}
async function cargaConcilia(silencioso){
  if(!canSeeConcilia)return;
  if(!silencioso)message('conciliaMessage');
  try{
    conciliaData=await rpc('v2_payments_to_reconcile',{organization_id:org,status_filter:null,from_date:null,to_date:null});
  }catch(e){
    if(!silencioso)message('conciliaMessage',friendlyMontos(e));
    return;
  }
  pintaBarraConcilia();
  if(!$('conciliaPanel').classList.contains('hidden'))pintaConcilia();
  if(await cargaDetallesDePago()&&!$('conciliaPanel').classList.contains('hidden'))pintaConcilia();
}

// El contador de pendientes ya no vive en una barra propia: viaja como globo
// en la pestaña "Por conciliar". Presidencia y Contabilidad siempre la tienen;
// Taquilla sólo cuando hay una aclaración que responder, porque si no es ruido
// en la pantalla de quien únicamente cobra.
function pintaBarraConcilia(){
  if(vistasListas){pintaVerTabs();abreLaPedida();}
}

/* Por conciliar, en tarjetas (05/11/2026).
   Presidencia: "los pagos se me hace chido, pero siento que está muy
   redundante... estilo Apple, pocos botones... ahí está, en ese botón checo
   esto". Antes: título + explicación + Volver + 4 cuadros + 7 filtros, que
   decían lo mismo dos veces. Ahora: 4 tarjetas que son el número y el filtro
   a la vez (Por revisar, Aclarar, Diferencias, Historial); cada cobro en 3
   renglones con el detalle a un toque; un botón grande y "···" para lo demás;
   y "Aprobar los que cuadran" para no aprobar 30 uno por uno. */
const HISTORIAL=new Set(['approved','rejected','legacy','']);
const enHistorial=()=>HISTORIAL.has(conciliaFiltro);
// Un cobro "cuadra" si tiene monto esperado y entró exactamente eso.
const cuadra=x=>x.status==='pending'&&!x.legacyApproved&&x.expectedAmount!=null&&!diferenciaDe(x).hay;

function pintaConcilia(){
  const todas=conciliaData?.rows||[];
  const r=conciliaData?.summary||{};
  const canApprove=Boolean(conciliaData?.canApprove);

  // Una sola línea, y sólo para quien no aprueba: a Presidencia no hay que
  // explicarle su propia pantalla.
  const sub=$('conciliaSub');
  if(sub){
    sub.textContent=canApprove?'':(conciliaData?.seesEverything
      ?'Consulta. La aprobación final es de Presidencia.'
      :'Tus cobros registrados. La aprobación final es de Presidencia.');
    sub.classList.toggle('hidden',!sub.textContent);
  }

  const heredados=Number(r.legacyApproved||0);
  const tarjeta=(filtro,titulo,n,detalle,tono)=>{
    const activa=filtro==='historial'?enHistorial():conciliaFiltro===filtro;
    return `<button type="button" role="tab" aria-selected="${activa}" class="cc-tab${activa?' activa':''}" data-tono="${tono}" data-concilia-filter="${filtro}"${Number(n)>0?' data-hay="1"':''}><span>${esc(titulo)}</span><strong>${Number(n||0)}</strong><small>${esc(detalle)}</small></button>`;
  };
  $('conciliaKpis').innerHTML=
    tarjeta('pending','Por revisar',r.pending,money.format(Number(r.pendingAmount||0)),'revisar')
    +tarjeta('clarification','Aclarar',r.clarification,'esperan respuesta','aclarar')
    +tarjeta('diff','Diferencias',r.withDifference,`${money.format(Number(r.differenceTotal||0))} en total`,'dif')
    +tarjeta('historial','Historial',r.approvedToday,`aprobados hoy${heredados?` · ${heredados} sin revisar`:''}`,'hist');

  // Sub-filtros sólo dentro de Historial.
  const chips=$('conciliaChips');
  if(chips){
    chips.classList.toggle('hidden',!enHistorial());
    chips.querySelectorAll('[data-concilia-filter]').forEach(b=>{
      b.classList.toggle('active',b.dataset.conciliaFilter===conciliaFiltro);
      if(b.dataset.conciliaFilter==='legacy')b.textContent=heredados?`Sistema anterior · ${heredados}`:'Sistema anterior';
    });
  }

  const f=conciliaFiltro==='diff'
    ? {texto:conciliaQuery,soloConDiferencia:true}
    : {texto:conciliaQuery,estado:conciliaFiltro||undefined};
  const filas=filtraConcilia(todas,f);

  // Aprobar en bloque: sólo lo que cuadra exacto contra lo esperado.
  const bloque=$('conciliaBloque');
  const listos=canApprove&&conciliaFiltro==='pending'?filas.filter(cuadra):[];
  if(bloque){
    bloque.innerHTML=listos.length>=2
      ?`<button type="button" data-bloque>Aprobar los ${listos.length} que cuadran · ${montoConcilia(listos.reduce((t,x)=>t+Number(x.amount||0),0))}</button><small>Entró exactamente lo esperado. Los demás, uno por uno.</small>`:'';
    bloque.classList.toggle('hidden',listos.length<2);
  }

  // Por día de pago, lo más nuevo arriba: "Hoy · 2 cobros · $1,200".
  // Se dibujan de 40 en 40: con los cientos de pagos del historial, cada letra
  // del buscador congelaba el teléfono más de un segundo. Los totales del día y
  // "Aprobar los que cuadran" siguen contando todos.
  let quedan=conciliaTope;
  $('conciliaList').innerHTML=agrupaPorDia(filas,hoyMexico()).map(g=>{
    if(quedan<=0)return '';
    const ver=g.filas.slice(0,quedan);quedan-=ver.length;
    return `<h3 class="cc-dia"><span>${esc(g.dia)}</span><small>${g.filas.length} ${g.filas.length===1?'cobro':'cobros'} · ${montoConcilia(g.total)}</small></h3>`
    +ver.map(x=>tarjetaConcilia(x,canApprove)).join('');}).join('')
    +(filas.length>conciliaTope?`<button type="button" class="cc-ver-mas" data-concilia-mas>Ver más · faltan ${filas.length-conciliaTope}</button>`:'');
  $('conciliaList').querySelector('[data-concilia-mas]')?.addEventListener('click',()=>{conciliaTope+=CONCILIA_TANTO;pintaConcilia();});
  /* "No hay pagos en este estado" con todo en cero se lee como una pantalla
     rota. Si no hay pendientes pero sí hay pagos del sistema anterior, eso es
     lo que hay que decir, y hacia dónde mandar a quien está mirando. */
  const vacio=$('conciliaEmpty');
  if(conciliaFiltro==='pending'&&!filas.length&&heredados){
    vacio.innerHTML=`<strong>Ningún cobro nuevo espera revisión.</strong>`
      +`<span>Quedan ${heredados} pagos del sistema anterior que nadie ha revisado, por ${money.format(Number(r.legacyApprovedAmount||0))}.</span>`
      +`<button type="button" data-concilia-filter="legacy">Revisarlos</button>`;
  }else if(!filas.length&&!todas.length){
    vacio.innerHTML='<strong>Todavía no hay cobros registrados.</strong>'
      +'<span>En cuanto Taquilla registre uno, aparece aquí para que lo valides.</span>';
  }else if(conciliaFiltro==='pending'&&!filas.length){
    vacio.innerHTML='<strong>Todo revisado.</strong><span>No hay cobros nuevos por aprobar.</span>';
  }else{
    vacio.textContent='No hay pagos aquí.';
  }
  vacio.classList.toggle('hidden',filas.length>0);
  $('conciliaList').querySelectorAll('[data-accion]').forEach(b=>
    b.addEventListener('click',()=>abreAccion(b.dataset.pago,b.dataset.accion)));
  $('conciliaList').querySelectorAll('[data-mas]').forEach(b=>
    b.addEventListener('click',()=>hojaAccionesConcilia(b.dataset.mas,canApprove)));
  $('conciliaList').querySelectorAll('.cc-detalle').forEach(d=>
    d.addEventListener('toggle',()=>{const t=d.querySelector('.cc-ver');if(t)t.textContent=d.open?'Ocultar detalle':'Ver detalle';}));
}

/* La tarjeta del cobro (05/11/2026): tres renglones.
     1. Quién y cuánto, con el método en español.
     2. Qué se cobró (el mes sólo si es una mensualidad: un pedido no tiene mes).
     3. Quién pagó, quién cobró y cuándo se registró.
   Lo que se coteja con calma (referencia, esperado, comprobante, contra qué se
   valida, historial) va en "Ver detalle". Abajo, un botón grande con lo que
   casi siempre se hace y "···" con lo demás. */
const ICONO_METODO={transfer:ICONO_BANCO,cash:ICONO_EFECTIVO,
  card:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/></svg>',
  otro:ICONO_EFECTIVO};
const montoConcilia=n=>{const v=Number(n||0);return Number.isInteger(v)?'$'+v.toLocaleString('es-MX'):money.format(v);};
function tarjetaConcilia(x,canApprove){
  const e=estadoDe(x);
  const val=validacionDe(x);
  const dif=diferenciaDe(x);
  const met=metodoDe(x.method);
  const esMio=Boolean(x.registeredByUserId)&&x.registeredByUserId===ctx.user_id;
  const acciones=accionesPara(x,{canApprove,esMio});
  const quien=x.playerName||x.family||'Cobro general';

  const quienCobro=x.registeredBy
    ? (x.registeredByIsAccount
       ? `Desde ${esc(x.registeredBy)} · sin nombre`
       : esc(x.registeredBy))
    : '<em class="cc-falta">No se registró</em>';
  const pagoQuien=x.family&&x.playerName?esc(x.family):(x.family?'El mismo':'<em class="cc-falta">Sin nombre</em>');
  const esPedido=/pedido/i.test(String(x.concept||''));
  const que=[x.concept||'Cobro',esPedido?'':mesDe(x.period)].filter(Boolean).join(' · ');

  const hist=(x.history||[]).map(h=>
    `<li>${esc(lineaDeHistorial(h))}<small class="h-motivo">${esc(registradoDe(h.at)||h.at||'')}${h.reason?` · ${esc(h.reason)}`:''}</small></li>`).join('');
  const casilla=(icono,titulo,valor,clase='')=>`<div class="cc-dato${clase?` ${clase}`:''}"><dt><i aria-hidden="true">${icono}</i>${titulo}</dt><dd>${valor}</dd></div>`;
  const principal=acciones.find(a=>a.clave==='approve'||a.clave==='resubmit');
  const otras=acciones.filter(a=>a!==principal);
  const editable=puedeEditarCobro(x,canApprove);
  const boton=a=>`<button type="button" data-tono="${a.tono}" data-pago="${esc(x.paymentId)}" data-accion="${a.clave}">${esc(a.etiqueta)}</button>`;
  // El estado sólo se dice cuando no es el normal de la lista ("pendiente").
  const chip=x.status!=='pending'||x.legacyApproved?estadoChip(e):'';

  return `<article class="concilia-card cc" data-estado="${esc(x.status||'')}" data-legacy="${x.legacyApproved?'1':'0'}">
    <div class="concilia-top cc-cab">
      <span class="cc-avatar" aria-hidden="true">${esc(iniciales(quien))}</span>
      <span class="concilia-quien"><strong>${esc(quien)}</strong>
        <small>${esc(que)}</small></span>
      <span class="concilia-monto"><b>${montoConcilia(x.amount)}</b><span class="cc-metodo" data-k="${met.k}"><i aria-hidden="true">${ICONO_METODO[met.k]||ICONO_EFECTIVO}</i>${esc(met.t)}</span></span>
    </div>
    ${detalleHtml(x)}
    <p class="cc-linea">Pagó <b>${pagoQuien}</b> · cobró <b>${quienCobro}</b> · ${esc(registradoDe(x.createdAt)||fechaPago(x.date)||'')}</p>
    ${chip?`<div class="concilia-chips">${chip}</div>`:''}
    ${dif.hay?`<div class="concilia-dif" data-nivel="${dif.nivel}">${esc(dif.texto)} ${money.format(Math.abs(dif.monto))}</div>`:''}
    ${x.observations?`<div class="concilia-obs">${esc(x.observations)}</div>`:''}
    ${x.reconciliationNote?`<div class="concilia-obs">Nota de Presidencia: ${esc(x.reconciliationNote)}</div>`:''}
    <details class="cc-detalle"><summary><span class="cc-ver">Ver detalle</span><i aria-hidden="true"></i></summary>
      <p class="cc-pista" title="${esc(val.pista||'')}"><i aria-hidden="true">${x.validationKind==='banco'?ICONO_BANCO:ICONO_EFECTIVO}</i>${esc(val.etiqueta)}${val.pista?` · ${esc(val.pista)}`:''}</p>
      <dl class="concilia-datos cc-datos">
        ${casilla(ICONO_CC.familia,'Pagó',pagoQuien)}
        ${casilla(ICONO_CC.cobro,'Cobró',quienCobro)}
        ${casilla(ICONO_CC.dia,'Día del pago',esc(fechaPago(x.date)||x.date||'—'))}
        ${casilla(ICONO_CC.hora,'Se registró',esc(registradoDe(x.createdAt)||'—'))}
        ${x.reference?casilla(ICONO_CC.ref,'Referencia',`<b>${esc(x.reference)}</b>`,'ancho'):''}
        ${x.expectedAmount!=null?casilla(ICONO_CC.ref,'Esperado',montoConcilia(x.expectedAmount)):''}
        ${x.receiptPath?casilla(ICONO_CC.ref,'Comprobante','Adjunto'):''}
        ${x.reconciledBy?casilla(ICONO_CC.ok,'Revisó',`${esc(x.reconciledBy)}${x.reconciledAt?` · ${esc(registradoDe(x.reconciledAt))}`:''}`,'ancho'):''}
        ${x.reconciliationReference?casilla(ICONO_CC.ref,'Evidencia',esc(x.reconciliationReference),'ancho'):''}
      </dl>
      ${hist?`<p class="cc-hist-tit">Historial (${(x.history||[]).length})</p><ol class="cc-hist">${hist}</ol>`:''}
    </details>
    ${acciones.length||editable?`<div class="concilia-acciones cc-acciones">${principal?boton(principal):''}${otras.length||editable?`<button type="button" class="cc-mas" data-mas="${esc(x.paymentId)}" aria-haspopup="dialog" aria-label="Más acciones">···</button>`:''}</div>`:''}
  </article>`;
}
/* "···" y Editar cobro (10/11/2026). Presidencia: "Zul tiene permisos de
   presidencia y no le permite editar esto... ese botón de ver menos se ve
   ojete... estilo Apple, menos botones". El "···" ya no despliega dos botones
   gigantes de color dentro de la tarjeta: abre una hoja de acciones como en
   iPhone (Editar cobro, Solicitar aclaración, Rechazar en rojo, Cancelar).
   Editar cambia método, día del pago y referencia con v2_edit_payment (lo
   permite Presidencia o Contabilidad con escritura; queda en el registro con
   el motivo). */
const puedeEditarCobro=(x,canApprove)=>canApprove&&!!x?.paymentId&&x.status!=='rejected';
function hojaCC(html){
  document.getElementById('ccHoja')?.remove();
  document.body.insertAdjacentHTML('beforeend',`<div id="ccHoja" class="cc-capa" role="dialog" aria-modal="true">${html}</div>`);
  const h=document.getElementById('ccHoja');
  h.addEventListener('click',e=>{if(e.target===h||e.target.closest('[data-cc-cerrar]'))h.remove();});
  return h;
}
function hojaAccionesConcilia(paymentId,canApprove){
  const x=(conciliaData?.rows||[]).find(r=>r.paymentId===paymentId);if(!x)return;
  const acciones=accionesPara(x,{canApprove,esMio:Boolean(x.registeredByUserId)&&x.registeredByUserId===ctx.user_id})
    .filter(a=>a.clave!=='approve'&&a.clave!=='resubmit');
  const quien=x.playerName||x.family||'Cobro general';
  const filas=[{clave:'recibo-enviar',etiqueta:'Enviar recibo por WhatsApp',sub:'Al número de la familia'},{clave:'recibo-ver',etiqueta:'Ver recibo'},{clave:'recibo-descargar',etiqueta:'Descargar recibo'},
    ...(puedeEditarCobro(x,canApprove)?[{clave:'editar',etiqueta:'Editar cobro',sub:'Método, día del pago o referencia'}]:[]),
    ...acciones.map(a=>({clave:a.clave,etiqueta:a.etiqueta,rojo:a.clave==='reject'}))];
  const h=hojaCC(`<div class="cc-acc-sheet"><div class="cc-acc-grupo"><p class="cc-acc-tit">${esc(quien)} · ${montoConcilia(x.amount)}</p>
    ${filas.map(f=>`<button type="button" class="cc-acc-op${f.rojo?' rojo':''}" data-cc-op="${f.clave}"><span>${esc(f.etiqueta)}</span>${f.sub?`<small>${esc(f.sub)}</small>`:''}</button>`).join('')}</div>
    <button type="button" class="cc-acc-cancelar" data-cc-cerrar>Cancelar</button></div>`);
  h.querySelectorAll('[data-cc-op]').forEach(b=>b.addEventListener('click',()=>{
    h.remove();
    if(b.dataset.ccOp.startsWith('recibo-'))reciboDePago(x,b.dataset.ccOp.slice(7));
    else if(b.dataset.ccOp==='editar')hojaEditarCobro(x);else abreAccion(x.paymentId,b.dataset.ccOp);
  }));
}
/* El recibo de un pago anterior (13/11/2026). Presidencia pidió "ver recibo,
   descargar recibo, enviar recibo por WhatsApp... que se quede el registro".
   Al cobrar ya sale; esto lo vuelve a sacar desde cualquier tarjeta de pago,
   por si la familia lo pide después. Lleva el concepto, lo que se pagó (si ya
   está h92) y el monto; nada de notas internas. */
async function reciboDePago(x,que){
  const puedeAdjuntar=(()=>{try{return !!navigator.canShare&&navigator.canShare({files:[new File(['%PDF'],'r.pdf',{type:'application/pdf'})]});}catch{return false;}})();
  // "Enviar" siempre abre la ventana en el mismo toque: si la familia tiene
  // teléfono, ahí va su chat (h111); si no, se cierra y se comparte el PDF.
  const ventana=que==='ver'||que==='enviar'?window.open('','_blank'):null;
  try{
    const {datosDeRecibo,reciboPdf,nombreDelRecibo,marcaDelClub}=await import('/v2/cobro/recibo-pdf.js?v=20261113a');
    // h111 (03/12/2026): "el folio sí debería de ser el mismo" y "el recibo de un
    // pago anterior sigue sin número". El servidor da el folio del cobro (C-0071,
    // el mismo del día) y el teléfono del tutor que paga. Sin la función, como antes.
    let srv=null;try{srv=await rpc('v2_payment_receipt',{organization_id:org,payment_id:x.paymentId});}catch(e){console.warn('recibo del servidor',e);}
    const marca=await marcaDelClub();
    const det=detallePago.get(x.paymentId)||[];
    const fecha=x.date?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric'}).format(new Date(`${String(x.date).slice(0,10)}T12:00:00`)):'';
    const fechaSrv=srv?.fecha?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric'}).format(new Date(`${String(srv.fecha).slice(0,10)}T12:00:00`)):fecha;
    const datos=srv?.folio?datosDeRecibo({club:ctx.organization_name||marca.nombre,folio:srv.folio,fecha:fechaSrv,tanners:srv.tanners||[x.playerName||x.family||'Cobro general'],
      lineas:srv.lineas||[],metodos:srv.metodos||[],total:srv.total,cobro:x.registeredByIsAccount?'':(srv.cobro||''),referencia:srv.referencia||''}):datosDeRecibo({club:ctx.organization_name||marca.nombre,folio:`P-${String(x.paymentId||'').replace(/-/g,'').slice(0,6).toUpperCase()}`,fecha,
      tanners:[x.playerName||x.family||'Cobro general'],lineas:[{label:`${x.concept||'Pago'}${det.length?`: ${det.join(', ')}`:''}`,amount:x.amount}],
      metodos:[{method:metodoDe(x.method).k,amount:x.amount}],total:x.amount,cobro:x.registeredByIsAccount?'':(x.registeredBy||''),referencia:x.reference||''});
    const doc=await reciboPdf(datos,{marca}),nombre=nombreDelRecibo(datos);
    const texto=`Hola${srv?.tutor?` ${String(srv.tutor).split(/\s+/)[0]}`:''}, este es el recibo de ${datos.tanners.join(' y ')}: ${montoConcilia(datos.total)}${datos.fecha?` del ${datos.fecha}`:''}, folio ${datos.folio}. ¡Gracias!`;
    // Al número registrado: el chat de la familia con el mensaje y la liga a su portal, donde está el PDF.
    if(que==='enviar'&&srv?.telefono){
      const tel=String(srv.telefono).replace(/\D/g,''),lada=tel.length===10?`52${tel}`:tel;
      const liga=`https://wa.me/${lada}?text=${encodeURIComponent(`${texto}\n\nTu recibo en PDF está en tu portal, en Movimientos: ${location.origin}/familias`)}`;
      if(ventana)ventana.location.href=liga;else window.open(liga,'_blank');
      message('conciliaMessage','Se abrió el chat de la familia con el mensaje listo: sólo dale Enviar.','success');return;
    }
    if(que==='enviar'&&puedeAdjuntar){try{ventana?.close();}catch{}}
    if(que==='ver'){const url=URL.createObjectURL(doc.output('blob'));setTimeout(()=>URL.revokeObjectURL(url),120000);if(ventana)ventana.location.href=url;else{const {descargaPdf}=await import('/v2/produccion/pdf.js');descargaPdf(doc,nombre);}return;}
    if(que==='descargar'){const {descargaPdf}=await import('/v2/produccion/pdf.js');descargaPdf(doc,nombre);message('conciliaMessage','Recibo descargado.','success');return;}
    if(puedeAdjuntar){try{await navigator.share({files:[new File([doc.output('blob')],nombre,{type:'application/pdf'})],title:nombre,text:texto});}catch(e){if(e?.name!=='AbortError')message('conciliaMessage','No se pudo compartir. Usa Descargar recibo.');}return;}
    const {descargaPdf}=await import('/v2/produccion/pdf.js');descargaPdf(doc,nombre);
    if(ventana)ventana.location.href=`https://wa.me/?text=${encodeURIComponent(texto)}`;
    message('conciliaMessage','El recibo se descargó: adjúntalo en el chat de WhatsApp.','success');
  }catch(e){console.warn('recibo',e);try{ventana?.close();}catch{}message('conciliaMessage','No se pudo armar el recibo. Intenta de nuevo.');}
}
function hojaEditarCobro(x){
  const met0=metodoDe(x.method).k;let met=['cash','transfer','card'].includes(met0)?met0:'cash';
  const fecha0=String(x.date||'').slice(0,10),ref0=x.reference||'';
  const hoy=hoyMexico(),min=new Date(Date.parse(hoy+'T12:00:00Z')-180*864e5).toISOString().slice(0,10);
  const quien=x.playerName||x.family||'Cobro general';
  const h=hojaCC(`<form class="cc-edit-sheet" novalidate>
    <header class="cc-edit-head"><button type="button" class="cc-edit-txt" data-cc-cerrar>Cancelar</button><h2>Editar cobro</h2><button type="submit" class="cc-edit-txt fuerte" id="ccEditGuardar">Guardar</button></header>
    <p class="cc-edit-quien">${esc(quien)} · <b>${montoConcilia(x.amount)}</b></p>
    <p class="cc-edit-eti">Cómo pagó</p>
    <div class="cc-seg" role="radiogroup" aria-label="Cómo pagó">${[['cash','Efectivo'],['transfer','Transferencia'],['card','Tarjeta']].map(([k,t])=>`<button type="button" role="radio" data-cc-met="${k}" aria-checked="${k===met}">${t}</button>`).join('')}</div>
    <div class="cc-edit-lista">
      <label class="cc-edit-fila"><span>Día del pago</span><input type="date" id="ccEditFecha" value="${esc(fecha0)}" max="${hoy}" min="${min}"></label>
      <label class="cc-edit-fila"><span>Referencia</span><input type="text" id="ccEditRef" value="${esc(ref0)}" maxlength="80" placeholder="Opcional" autocomplete="off"></label>
    </div>
    <p class="cc-edit-eti">Por qué se cambia</p>
    <textarea id="ccEditMotivo" class="cc-edit-motivo" rows="2" maxlength="300" placeholder="Ej. Fue transferencia, no efectivo. Queda en el registro."></textarea>
    <p class="cc-edit-error hidden" id="ccEditError" role="alert"></p>
  </form>`);
  h.querySelector('.cc-seg').addEventListener('click',e=>{const b=e.target.closest('[data-cc-met]');if(!b)return;met=b.dataset.ccMet;
    h.querySelectorAll('[data-cc-met]').forEach(z=>z.setAttribute('aria-checked',String(z===b)));});
  const err=t=>{const el=h.querySelector('#ccEditError');el.textContent=t;el.classList.toggle('hidden',!t);};
  h.querySelector('form').addEventListener('input',()=>err(''));
  h.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const fecha=h.querySelector('#ccEditFecha').value,ref=h.querySelector('#ccEditRef').value.trim(),motivo=h.querySelector('#ccEditMotivo').value.trim();
    if(fecha===fecha0&&met===met0&&ref===ref0)return err('No cambiaste nada.');
    if(motivo.length<5){h.querySelector('#ccEditMotivo').focus();return err('Escribe por qué se cambia (al menos 5 letras).');}
    const btn=h.querySelector('#ccEditGuardar');btn.disabled=true;err('');
    try{
      const r=await rpc('v2_edit_payment',{organization_id:org,payment_id:x.paymentId,payment_date:fecha||null,method:met,reference:ref,reason:motivo});
      h.remove();
      avisoTaquilla(Number(r?.lateFeesAmount)>0?`Cobro editado. Se quitó el recargo de ${money.format(Number(r.lateFeesAmount))}: pagó a tiempo.`:'Cobro editado.');
      await cargaConcilia(true);
    }catch(ex){btn.disabled=false;err(friendlyMontos(ex));}
  });
}
const svgCC=d=>`<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONO_CC={
  familia:svgCC('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.9-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.8 14.2c2.3.2 4 1.8 4.7 4.8"/>'),
  cobro:svgCC('<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6"/>'),
  dia:svgCC('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  hora:svgCC('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  ref:svgCC('<path d="M5 4h10l4 4v12H5z"/><path d="M9 12h6M9 16h6"/>'),
  ok:svgCC('<path d="M5 12.5l4.5 4.5L19 7.5"/>')
};
// Hoy en hora de México, para los encabezados "Hoy" y "Ayer".
const hoyMexico=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City'}).format(new Date());

const TITULO_ACCION={
  approve:{titulo:'Aprobar el cobro',boton:'Aprobar',motivo:'Comentario (opcional)',placeholder:'Contra qué lo verificaste'},
  reject:{titulo:'Rechazar el cobro',boton:'Rechazar',motivo:'Motivo del rechazo',placeholder:'Por qué no es válido'},
  clarify:{titulo:'Solicitar aclaración',boton:'Solicitar',motivo:'Qué hace falta',placeholder:'Qué necesitas que corrijan o adjunten'},
  resubmit:{titulo:'Responder la aclaración',boton:'Enviar',motivo:'Tu respuesta',placeholder:'Qué corregiste o qué adjuntaste'},
  bloque:{titulo:'Aprobar los que cuadran',boton:'Aprobar todos',motivo:'Comentario (opcional)',placeholder:'Ej. Cuadra con el corte de caja del día'}
};

function abreAccion(paymentId,accion,lote){
  if(accion==='bloque'){
    const t=TITULO_ACCION.bloque,total=lote.reduce((s,x)=>s+Number(x.amount||0),0);
    conciliaAccion={accion,ids:lote.map(x=>x.paymentId)};
    $('conciliaModalTitle').textContent=`${t.titulo} · ${lote.length}`;
    $('conciliaConfirm').textContent=t.boton;
    $('conciliaConfirm').className='cashier-submit collect';
    $('conciliaReasonLabel').textContent=t.motivo;
    $('conciliaReason').placeholder=t.placeholder;
    $('conciliaReason').value='';$('conciliaRef').value='';
    $('conciliaRefWrap').classList.add('hidden');
    $('conciliaModalWhat').innerHTML=`<b>${lote.length} cobros · ${money.format(total)}</b><br>`
      +lote.slice(0,6).map(x=>`${esc(x.playerName||x.family||'Cobro general')} · ${money.format(Number(x.amount||0))}`).join('<br>')
      +(lote.length>6?`<br>y ${lote.length-6} más`:'')
      +'<br>En todos entró exactamente lo esperado. Cada uno queda en su historial.';
    message('conciliaModalMessage');
    modal('conciliaModal',true);
    return;
  }
  const fila=(conciliaData?.rows||[]).find(x=>String(x.paymentId)===String(paymentId));
  if(!fila)return;
  conciliaAccion={paymentId,accion};
  const t=TITULO_ACCION[accion]||TITULO_ACCION.approve;
  $('conciliaModalTitle').textContent=t.titulo;
  $('conciliaConfirm').textContent=t.boton;
  $('conciliaConfirm').className=`cashier-submit ${accion==='reject'?'expense':'collect'}`;
  $('conciliaReasonLabel').textContent=t.motivo;
  $('conciliaReason').placeholder=t.placeholder;
  $('conciliaReason').value='';
  $('conciliaRef').value='';
  // La referencia de conciliación sólo tiene sentido al aprobar.
  $('conciliaRefWrap').classList.toggle('hidden',accion!=='approve');
  const val=validacionDe(fila);
  $('conciliaModalWhat').innerHTML=
    `<b>${esc(fila.playerName||fila.family||'Cobro general')}</b> · ${money.format(Number(fila.amount||0))} · ${esc(fila.method||'')}<br>`
    +`${esc(val.etiqueta)}${val.pista?` · ${esc(val.pista)}`:''}`
    +(accion==='reject'?'<br><b>Al rechazar, la deuda de ese periodo vuelve a aparecer.</b>':'');
  message('conciliaModalMessage');
  modal('conciliaModal',true);
  setTimeout(()=>$('conciliaReason').focus(),40);
}

async function confirmaAccion(){
  if(!conciliaAccion)return;
  const {paymentId,accion}=conciliaAccion;
  const motivo=$('conciliaReason').value.trim();
  if(accion==='bloque'){
    const btn=$('conciliaConfirm');btn.disabled=true;const antes=btn.textContent;
    let ok=0;const fallos=[];
    for(const id of conciliaAccion.ids){
      btn.textContent=`${ok+fallos.length+1} de ${conciliaAccion.ids.length}…`;
      try{
        await rpc('v2_reconcile_payment',{organization_id:org,payment_id:id,action:'approve',
          reason:motivo||'Aprobado en bloque: entró exactamente lo esperado',reference:null});
        ok++;
      }catch(e){fallos.push(friendlyMontos(e));}
    }
    btn.disabled=false;btn.textContent=antes;
    await cargaConcilia();
    if(fallos.length){
      message('conciliaModalMessage',`Se aprobaron ${ok}. ${fallos.length} no se pudieron: ${fallos[0]}`);
      conciliaAccion=null;return;
    }
    modal('conciliaModal',false);conciliaAccion=null;
    message('conciliaMessage',`Listo: ${ok} cobros aprobados. Cada uno quedó en su historial.`,'success');
    return;
  }
  if(requiereMotivo(accion)&&motivo.length<4){
    message('conciliaModalMessage','Escribe el motivo para que quede en el historial.');return;
  }
  const btn=$('conciliaConfirm');btn.disabled=true;const antes=btn.textContent;btn.textContent='…';
  try{
    if(accion==='resubmit'){
      await rpc('v2_resubmit_payment',{organization_id:org,payment_id:paymentId,note:motivo});
    }else{
      await rpc('v2_reconcile_payment',{organization_id:org,payment_id:paymentId,action:accion,
        reason:motivo||null,reference:$('conciliaRef').value.trim()||null});
    }
    modal('conciliaModal',false);
    conciliaAccion=null;
    await cargaConcilia();
    // Un rechazo devuelve la deuda: la cobranza y el corte cambian.
    if(accion==='reject')await Promise.all([load(),loadReceivables()]).catch(()=>{});
    message('conciliaMessage','Listo. Quedó en el historial del pago.','success');
  }catch(e){
    message('conciliaModalMessage',friendlyMontos(e));
  }finally{ btn.disabled=false;btn.textContent=antes; }
}

$('collectApproveWrap')?.classList.toggle('hidden',ctx.role!=='Presidencia');
$('conciliaConfirm')?.addEventListener('click',confirmaAccion);
$('conciliaSearch')?.addEventListener('input',e=>{
  conciliaQuery=e.target.value;conciliaTope=CONCILIA_TANTO;
  $('conciliaSearchClear')?.classList.toggle('hidden',!conciliaQuery);
  clearTimeout(conciliaPausa);conciliaPausa=setTimeout(pintaConcilia,120);
});
$('conciliaSearchClear')?.addEventListener('click',()=>{
  clearTimeout(conciliaPausa);$('conciliaSearch').value='';conciliaQuery='';conciliaTope=CONCILIA_TANTO;
  $('conciliaSearchClear').classList.add('hidden');pintaConcilia();
});
function eligeFiltroConcilia(valor){
  // "Historial" abre en lo que más se consulta: lo aprobado.
  conciliaTope=CONCILIA_TANTO;
  conciliaFiltro=valor==='historial'?(enHistorial()?conciliaFiltro:'approved'):valor;
  pintaConcilia();
}
$('conciliaChips')?.querySelectorAll('[data-concilia-filter]').forEach(b=>
  b.addEventListener('click',()=>eligeFiltroConcilia(b.dataset.conciliaFilter)));
$('conciliaKpis')?.addEventListener('click',e=>{
  const b=e.target.closest('[data-concilia-filter]');
  if(b)eligeFiltroConcilia(b.dataset.conciliaFilter);
});
$('conciliaBloque')?.addEventListener('click',e=>{
  if(!e.target.closest('[data-bloque]'))return;
  const listos=filtraConcilia(conciliaData?.rows||[],{texto:conciliaQuery,estado:'pending'}).filter(cuadra);
  if(listos.length)abreAccion(null,'bloque',listos);
});
/* El botón "Revisarlos" del estado vacío se dibuja cada vez que se repinta, así
   que se escucha en el contenedor y no en el botón: colgarle un listener a algo
   que se vuelve a crear es colgárselo a un nodo que ya no existe. */
$('conciliaEmpty')?.addEventListener('click',e=>{
  const b=e.target.closest('[data-concilia-filter]');
  if(b)eligeFiltroConcilia(b.dataset.conciliaFilter);
});

// Se carga al abrir la pantalla para poder mostrar el badge sin que nadie
// tenga que entrar a buscarlo.
if(canSeeConcilia)cargaConcilia(true);

/* ===== Ver: una sola cosa en pantalla a la vez =====

   Esta pantalla tenía cinco puertas: COBRAR, PAGAR, CUÁNTO COBRAR, la barra de
   conciliación y el panel de Cobranza, todas encendidas al mismo tiempo. Era
   el trabajo de dos personas distintas apilado en la misma vista: quien cobra
   en la ventanilla y quien revisa después lo cobrado.

   Quedan dos acciones —entra dinero, sale dinero— y este selector para lo que
   se consulta. Nada se movió de módulo ni de archivo: los paneles son los
   mismos, sólo dejaron de estar todos abiertos a la vez. */

/* Taquilla simplificada (26/12/2026): cuatro pestañas con nombre de gente.
   "Hoy" es la caja; "Revisar" junta Conciliar y los pagos En línea (antes eran
   dos pestañas para lo mismo: pagos que alguien tiene que revisar). */
const enLineaVisible=()=>!soloVentanilla&&Boolean(enLineaData)&&(Boolean(enLineaData.enabled)||(enLineaData.items||[]).length>0);
const conciliaVisible=()=>canSeeConcilia&&(Boolean(conciliaData?.seesEverything)||pendientesDeConcilia()>0);
const VISTAS=[
  { clave:'caja',     etiqueta:'Hoy',           panel:'vistaCaja',        puede:()=>canViewLedger },
  { clave:'cobranza', etiqueta:'Quién debe',    panel:'collectionsPanel', puede:()=>canViewCollections },
  { clave:'concilia', etiqueta:'Revisar',       panel:'conciliaPanel',    puede:()=>conciliaVisible()||enLineaVisible() },
  { clave:'montos',   etiqueta:'Cuotas',        panel:'montosPanel',      puede:()=>canViewMontos }
];

function pendientesDeConcilia(){
  try{ return pendientesReales(conciliaData?.summary||{}); }catch(e){ return 0; }
}
function vistasDisponibles(){
  // Ventanilla sólo ve "Por conciliar", y sólo cuando tiene una aclaración que
  // responder: es trabajo suyo, no consulta.
  return VISTAS.filter(v=>!soloVentanilla||v.clave==='concilia').filter(v=>{ try{ return Boolean(v.puede()); }catch(e){ return false; } });
}

let vistaPedida=null;
function abreLaPedida(){
  if(!vistaPedida||vistaActual||!vistasDisponibles().some(v=>v.clave===vistaPedida))return;
  const v=vistaPedida;vistaPedida=null;mostrarVista(v);
}
function mostrarVista(clave,desplazar){
  const lista=vistasDisponibles();
  // Nada se abre solo: la pantalla arranca en COBRAR / PAGAR y cada panel se
  // consulta con un toque. Tocar el panel abierto lo vuelve a cerrar.
  const elegida=lista.find(v=>v.clave===clave)||null;
  vistaActual=elegida?elegida.clave:null;
  // Se recorren TODAS las vistas, no sólo las disponibles: una vista que deja
  // de estar permitida tiene que apagarse, no quedarse encendida de la vez
  // pasada.
  for(const v of VISTAS)$(v.panel)?.classList.toggle('hidden',v.clave!==vistaActual);
  // Revisar: arriba lo que hay que conciliar y abajo los pagos en línea.
  if(vistaActual==='concilia'){$('conciliaPanel')?.classList.toggle('hidden',!conciliaVisible());$('enLineaPanel')?.classList.toggle('hidden',!enLineaVisible());}
  else $('enLineaPanel')?.classList.add('hidden');
  pintaVerTabs();
  if(vistaActual==='montos')preparaMontos();
  if(vistaActual==='concilia'){ if(!conciliaData)cargaConcilia(); else pintaConcilia(); if(enLineaVisible()){ pintaEnLinea(); revisaEnLinea(true); } }
  if(desplazar&&elegida)$(elegida.panel)?.scrollIntoView({behavior:'smooth',block:'start'});
}

/* Mosaicos de las vistas (19/11/2026, Presidencia: "lo de cobranza, montos,
   caja, conciliar... si lo puedes mejorar"). Como el Centro de control del
   iPhone: ícono arriba, nombre abajo y el número rojo en la esquina. */
const ICONO_VISTA={
  cobranza:'<path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M21 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
  montos:'<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  caja:'<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  concilia:'<path d="M20 6 9 17l-5-5"/>',
  enlinea:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M6 15h4"/>'
};
function pintaVerTabs(){
  const nav=$('verTabs');if(!nav)return;
  const lista=vistasDisponibles();
  if(!lista.some(v=>v.clave===vistaActual))vistaActual=null;
  // Sin vistas no hay selector. Con una sola sigue haciendo falta: es el toque
  // para abrirla.
  nav.classList.toggle('hidden',lista.length<1);
  nav.innerHTML=lista.map(v=>{
    const pend=v.clave==='concilia'?pendientesDeConcilia()+(enLineaVisible()?Number(enLineaData?.resumen?.atencion||0):0):0;
    const activa=v.clave===vistaActual;
    return `<button type="button" role="tab" aria-selected="${activa}" class="${activa?'active':''}" data-vista="${esc(v.clave)}"${pend?` aria-label="${esc(v.etiqueta)}: ${pend} pendientes"`:''}><span class="ver-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONO_VISTA[v.clave]||''}</svg>${pend?`<span class="ver-badge">${pend}</span>`:''}</span><span class="ver-txt">${esc(v.etiqueta)}</span></button>`;
  }).join('');
  nav.querySelectorAll('[data-vista]').forEach(b=>b.addEventListener('click',()=>{
    const clave=b.dataset.vista;vistaPedida=null;
    mostrarVista(clave===vistaActual?null:clave,clave!==vistaActual);
  }));
}

// El padrón se trae al arrancar, no al abrir la vista: COBRAR lo necesita para
// decir de dónde sale el monto en cuanto se elige al Tanner, y esperar a una
// consulta en ese momento sería justo el segundo en que la ventanilla tiene al
// papá enfrente.
if(canViewMontos)cargaMontos();

/* ===== En línea (h114, 08/12/2026) =====
   Mich: "¿y si el pago no fue reflejado... hay una forma de revertir?". Aquí
   se ve cada pago con Mercado Pago y lo que necesita. Al abrir la vista se
   revisan solas las orders abiertas (un aviso que no llegó se registra igual);
   las devoluciones completas y contracargos se deshacen solos en la base. Lo
   que queda en rojo es lo que hay que hacer a mano. */
let enLineaData=null,revisandoEnLinea=false;
const ESTADO_EN_LINEA={creado:['No terminó de pagar','void'],pendiente:['En proceso','pending'],aprobado:['Pagado','posted'],
  rechazado:['Rechazado','void'],cancelado:['Cancelado','void'],reembolsado:['Devuelto','refunded'],reembolso_parcial:['Devolución parcial','pending']};
async function cargaEnLinea(){
  try{enLineaData=await rpc('v2_online_payments',{organization_id:org,max_rows:120});}
  catch(e){enLineaData=null;}
  if(vistasListas){pintaVerTabs();abreLaPedida();}
  if(vistaActual==='concilia')mostrarVista('concilia');
}
function pintaEnLinea(){
  const d=enLineaData||{},r=d.resumen||{},items=d.items||[];
  $('enLineaKpis').innerHTML=`<article><span>Cobrado este mes</span><strong>${money.format(Number(r.aprobadoMes||0))}</strong><small>${Number(r.pagosMes||0)} pagos</small></article>
    <article class="${Number(r.atencion)?'is-alert':''}"><span>Por atender</span><strong>${Number(r.atencion||0)}</strong><small>${Number(r.atencion)?'Revisa los marcados en rojo':'Todo en orden'}</small></article>`;
  $('enLineaSub').textContent=d.enabled===false?'El pago en línea está apagado: las familias no ven el botón.':'Las devoluciones completas de Mercado Pago se deshacen solas. Lo marcado en rojo se corrige a mano.';
  $('enLineaEmpty').classList.toggle('hidden',items.length>0);
  $('enLineaList').innerHTML=items.map(x=>{
    const [txt,cls]=ESTADO_EN_LINEA[x.status]||[x.status,'void'];
    const cuando=x.createdAt?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(new Date(x.createdAt)):'';
    const que=x.conceptos||(x.kind==='pedido'?'Pedido':'Saldo de la cuenta');
    return `<article class="enl-item${x.atencion?' is-alert':''}" data-enl="${esc(x.id)}">
      <div class="enl-main"><strong>${esc(x.tanner||'—')}</strong><span>${esc(que)}</span>
        <small>${esc(cuando)}${x.metodo?` · ${esc(x.metodo)}`:''}${x.orden?` · ${esc(x.orden)}`:''}${x.pagos>1?` · ${x.pagos} pagos`:''}</small>
        ${x.atencion?`<p class="enl-atencion">${esc(x.atencion)}</p>`:''}</div>
      <div class="enl-side"><b>${money.format(Number(x.amount||0))}</b><span class="status-pill ${cls}">${esc(txt)}</span>
        ${x.porRevisar||/revisa con Mercado Pago/i.test(x.atencion||'')?`<button type="button" class="enl-uno" data-revisar-uno="${esc(x.id)}">Revisar</button>`:''}</div>
    </article>`;}).join('');
  $('enLineaList').querySelectorAll('[data-revisar-uno]').forEach(b=>b.addEventListener('click',()=>revisaEnLinea(false,b.dataset.revisarUno,b)));
}
// Consulta Mercado Pago (función pago-en-linea, acción "revisar") y recarga.
async function revisaEnLinea(callado,attemptId,boton){
  if(revisandoEnLinea)return;
  if(callado&&!Number(enLineaData?.resumen?.porRevisar||0))return;
  revisandoEnLinea=true;
  const btn=boton||$('enLineaRevisar'),texto=btn?.textContent,msg=$('enLineaMessage');
  if(btn){btn.disabled=true;btn.textContent='Revisando…';}
  try{
    const body={action:'revisar',organizationId:org};if(attemptId)body.attemptId=attemptId;
    const {data,error}=await supabase.functions.invoke('pago-en-linea',{body});
    if(error){let m='';try{m=(await error.context?.json())?.error;}catch(_){}throw new Error(m||error.message);}
    await cargaEnLinea();
    if(!callado){
      const n=Number(data?.registrados||0),t=Number(data?.revisados||0);
      msg.textContent=!t?'No hay pagos abiertos por revisar.':n===1?'Se registró 1 pago que no había llegado.':n?`Se registraron ${n} pagos que no habían llegado.`:`Se revisaron ${t} en Mercado Pago: nada nuevo por registrar.`;
      msg.dataset.type='success';msg.classList.remove('hidden');
    }
  }catch(e){if(!callado){msg.textContent=(e&&e.message)||'No se pudo revisar.';delete msg.dataset.type;msg.classList.remove('hidden');}}
  finally{revisandoEnLinea=false;if(btn){btn.disabled=false;btn.textContent=texto;}}
}
$('enLineaRevisar')?.addEventListener('click',()=>revisaEnLinea(false));
cargaEnLinea();

vistasListas=true;
// ?ver=montos entra directo a esa vista. Sirve para que otros módulos enlacen
// al padrón sin obligar a nadie a buscarlo, y para las pruebas de humo.
// "Revisar" sólo existe cuando llegan sus pagos: si se pidió desde un enlace, se
// recuerda y se abre al llegar (antes /taquilla/?ver=concilia no abría nada).
vistaPedida=_params.get('ver');
abreLaPedida();
if(!vistaActual)mostrarVista(null);

// Jalar para actualizar (v2/jalar.js): vuelve a pedir los datos sin recargar.
window.tosAlActualizar=()=>cargaCaja();
