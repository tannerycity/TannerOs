import {bootstrapProtectedShell,rpc,money,$,moduleAccess,setShellHealth} from '/v2/shell.js';
import { nombreDelClub } from '/v2/club.js';
import { reparte, vistaMuestra } from '/v2/estacionamiento/muestra.js';

// Estacionamiento como app de caseta. Pedido del club (05/10/2026): que
// cualquiera de administración, sin saber de tecnología, dé un gafete en tres
// toques; primero se paga y luego se entrega, y sin costo sólo con motivo.
//
// Tres pestañas: Caseta (buscar una placa y dar gafetes), Pendientes (lo que
// pidieron las familias desde el portal) y Padrón (la lista completa, filtros,
// impresión y bitácora). El alta, el cobro y la entrega van en un solo
// movimiento del servidor (v2_parking_express): si algo falla no queda nada a
// medias, y el pago se aplica a ESTE gafete, no al adeudo más viejo.
const boot=await bootstrapProtectedShell({active:'estacionamiento',title:'Estacionamiento'});
if(!boot)throw new Error('No access');
const {ctx,navigation}=boot;
const puedeEscribir=moduleAccess(navigation,'estacionamiento',true)||moduleAccess(navigation,'contabilidad',true)||moduleAccess(navigation,'cobranza',true);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TABS=['caseta','pendientes','muestra','padron'];
// El aviso de «viene alguien nuevo» abre directo su pestaña.
const tabInicial=()=>{if(new URLSearchParams(location.search).get('ver')==='muestra')return 'muestra';try{const t=localStorage.getItem('tos.park.tab');return TABS.includes(t)?t:'caseta';}catch(e){return 'caseta';}};
const state={data:null,muestra:null,tab:tabInicial(),filtro:'vigentes',busca:'',caseta:'',tanners:null,hoja:null};
const TIPO={tanner:'Tanner Pass',vip:'VIP'};
const PORTADOR={familia:'Familia',coach:'Profe',scout:'Visor',staff:'Staff',
  sponsor:'Patrocinador',vendor:'Proveedor',other:'Otro'};
const METODO={cash:'Efectivo',transfer:'Transferencia',card:'Tarjeta'};
const MOTIVOS=['Patrocinio','Staff del club','Profe','Proveedor'];
// Pedido de Mich (15/12/2026): muchas familias ya pagaron el gafete dentro de
// su inscripción. Es un "sin costo" con un motivo fijo, así que en el servidor
// viaja como cortesía (deja motivo, nombre y bitácora) y no se cobra dos veces.
// El texto exacto del motivo es lo que lo distingue en el padrón: no cambiarlo.
const INSCRIPCION='Incluido en su inscripción';
const esInscripcion=p=>!!p?.is_courtesy&&p?.courtesy_reason===INSCRIPCION;

const ESTADO={requested:'Solicitado',approved:'Autorizado',issued:'Entregado',
  rejected:'Rechazado',revoked:'Cancelado',lost:'Perdido',expired:'Vencido'};
const EVENTO={requested:'Solicitado',approved:'Autorizado',courtesy:'Autorizado como cortesía',
  paid:'Pagado',issued:'Gafete entregado',rejected:'Solicitud rechazada',revoked:'Gafete cancelado',
  lost:'Reportado perdido',expired:'Vencido por temporada',bloqueado:'Bloqueado',desbloqueado:'Se quitó el bloqueo',
  editado:'Placa o auto editados',auto_editado:'Auto actualizado',placa_cambiada:'Placa cambiada',
  cambio_de_placa_pedido:'Pidió cambio de placa',cambio_de_placa_cancelado:'Cambio de placa cancelado'};
const ACTOR={familia:'desde el portal',staff:'por el club',sistema:'automático'};

const nombreDe=p=>p?.player||p?.holder||PORTADOR[p?.holder_kind]||'Sin nombre';
const normPlaca=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const precio=t=>Number(((state.data||{}).prices||{})[t||'tanner']??(state.data||{}).price??0);
const pases=()=>(state.data?.passes||[]);
const llave=()=>`park-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;
const quienCobra=()=>($('sidebarName')?.textContent||'').trim()||null;

function fmtFecha(v){
  if(!v)return '';
  const d=new Date(v);
  return Number.isNaN(d.getTime())?String(v)
    :new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(d);
}
const esHoy=v=>{if(!v)return false;const d=new Date(v),h=new Date();return d.toDateString()===h.toDateString();};

// Hoja para el de la caseta: se imprime lo mismo que estás viendo en el
// Padrón, agrupado por tipo de pase y ordenado por placa.
function hojaImpresa(lista,etiqueta,season){
  const hoy=new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date());
  const grupos=Object.keys(TIPO).map(t=>[t,lista.filter(p=>(p.pass_type||'tanner')===t)
    .sort((a,b)=>String(a.plate||'').localeCompare(String(b.plate||''),'es'))]).filter(([,f])=>f.length);
  const bloques=grupos.map(([t,f])=>`<h2>${esc(TIPO[t])} <small>${f.length} ${f.length===1?'gafete':'gafetes'}</small></h2><table class="park-print-table"><thead><tr><th>Placas</th><th>Vehículo</th><th>Portador</th><th>Folio</th><th>Estado</th></tr></thead><tbody>${
    f.map(p=>`<tr><td class="pp-plate">${esc(p.plate||'—')}</td><td>${esc(p.vehicle||'—')}</td><td>${esc(nombreDe(p))}${p.category?`<small> · ${esc(p.category)}</small>`:''}${p.guardian?`<br><small>tutor: ${esc(p.guardian)}</small>`:''}</td><td>${esc(p.folio||'—')}</td><td>${esc(ESTADO[p.status]||p.status||'')}${esInscripcion(p)?' · inscripción':p.is_courtesy?' · cortesía':''}</td></tr>`).join('')
  }</tbody></table>`).join('');
  return `<header class="park-print-head"><div><strong>${esc(nombreDelClub(ctx))} · Gafetes de estacionamiento</strong><small>${esc(etiqueta)}${season?` · temporada ${esc(String(season))}`:''}</small></div><div class="park-print-meta"><small>${esc(hoy)}</small><small>${lista.length} ${lista.length===1?'gafete':'gafetes'} en la lista</small></div></header>${
    bloques||'<p class="park-print-empty">No hay gafetes en esta lista.</p>'
  }<footer class="park-print-foot">El gafete es personal e intransferible: solo entra el vehículo con estas placas. Si las placas no coinciden con la lista, no se autoriza el acceso.</footer>`;
}

async function load(){
  try{state.data=await rpc('v2_parking_passes',{organization_id:ctx.organization_id,status_filter:null});}
  catch(error){
    $('parkBody').innerHTML=`<div class="tos-empty">${esc(String(error?.message||error))}</div>`;
    return;
  }
  // Aparte: si falla, los gafetes siguen funcionando.
  state.muestra=await rpc('v2_parking_trials',{organization_id:ctx.organization_id}).then(r=>Array.isArray(r)?r:[]).catch(()=>null);
  render();
}

/* ---------- Piezas ---------- */
// La placa se dibuja como placa (15/12/2026): franja arriba con el tipo de
// pase (azul Tanner Pass, oro VIP), número grande y dos tornillos.
const placa=(v,grande=false,tipo='tanner')=>`<span class="pk-plate${grande?' big':''}" data-t="${tipo==='vip'?'vip':'tanner'}"><i>${tipo==='vip'?'VIP':'TANNER PASS'}</i><b>${esc(v||'SIN PLACAS')}</b></span>`;
const vigente=p=>['issued','approved'].includes(p.status)&&!p.blocked_at;
// Caseta v2 (h132): el club bloqueó el gafete (multa, veto). Aunque esté pagado
// no entra: en la caseta sale en rojo con el motivo.
const bloqueado=p=>!!p?.blocked_at&&['requested','approved','issued'].includes(p.status);
// h133: la familia pidió cambiar de placa; se activa a las pending_at (2 h).
const pendiente=p=>!!p?.pending_at&&new Date(p.pending_at)>new Date();
const horaCorta=iso=>`a las ${new Intl.DateTimeFormat('es-MX',{hour:'numeric',minute:'2-digit',timeZone:'America/Mexico_City'}).format(new Date(iso))}`;

/* El veredicto de la caseta (auditoría 19/10/2026). Antes la placa salía como
   una tarjeta más y "vigente" incluía los autorizados SIN entregar: quien no
   había pagado se veía igual que quien sí. Ahora, si la placa coincide
   completa, la respuesta va arriba y en grande: puede pasar, todavía no, o no. */
const TERMINAL=['rejected','revoked','lost','expired'];
function veredicto(nq,lista){
  if(nq.length<5)return '';
  const exactos=lista.filter(p=>normPlaca(p.plate)===nq);
  if(!exactos.length)return '';
  const p=exactos.find(x=>x.status==='issued')||exactos.find(x=>['requested','approved'].includes(x.status))||exactos[0];
  const quien=[nombreDe(p),p.folio].filter(Boolean).map(esc).join(' · ');
  if(bloqueado(p))return `<div class="pk-verdict no" role="status"><span class="pk-verdict-ico" aria-hidden="true">✕</span><div><strong>No autorizar · bloqueado</strong><small>${quien}${p.blocked_reason?` · ${esc(p.blocked_reason)}`:''}</small></div></div>`;
  if(p.status==='issued')return `<div class="pk-verdict ok" role="status"><span class="pk-verdict-ico" aria-hidden="true">✓</span><div><strong>Puede pasar</strong><small>${quien}${esInscripcion(p)?' · incluido en inscripción':p.is_courtesy?' · sin costo':''}</small></div></div>`;
  if(!TERMINAL.includes(p.status))return `<div class="pk-verdict wait" role="status"><span class="pk-verdict-ico" aria-hidden="true">!</span><div><strong>Todavía no tiene gafete</strong><small>${quien} · falta cobrar y entregar</small></div></div>`;
  return `<div class="pk-verdict no" role="status"><span class="pk-verdict-ico" aria-hidden="true">✕</span><div><strong>No autorizar</strong><small>${quien} · gafete ${esc((ESTADO[p.status]||p.status).toLowerCase())}</small></div></div>`;
}
// Cómo se pagó, en una palabra: lo primero que pregunta el de la caseta.
function comoPago(p){
  if(esInscripcion(p))return ['insc','Inscripción'];
  if(p.is_courtesy)return ['free',`Cortesía${p.courtesy_reason?` · ${p.courtesy_reason}`:''}`];
  if(p.status==='issued')return ['paid','Pagado'];
  return null;
}
function tarjeta(p,{accion=true}={}){
  const saldo=Number(p.balance||0);
  const tono=bloqueado(p)?'off':p.status==='issued'?'ok':['requested','approved'].includes(p.status)?'wait':'off';
  const etiqueta=bloqueado(p)?'Bloqueado':p.status==='issued'?'Puede entrar'
    :p.status==='requested'?(p.is_courtesy?'Falta entregar':'Falta pagar')
    :p.status==='approved'?(saldo>0?`Debe ${money.format(saldo)}`:'Falta entregar')
    :`No entra · ${(ESTADO[p.status]||p.status).toLowerCase()}`;
  const pago=comoPago(p);
  const sub=[pendiente(p)&&`Cambia a ${p.pending_plate} ${horaCorta(p.pending_at)}`,bloqueado(p)&&p.blocked_reason,p.holder_kind!=='familia'&&PORTADOR[p.holder_kind],p.vehicle,p.category,p.folio].filter(Boolean).map(esc).join(' · ');
  const boton=accion&&puedeEscribir&&!bloqueado(p)&&['requested','approved'].includes(p.status)
    ?`<button class="pk-go" type="button" data-cobrar="${esc(p.id)}">${p.is_courtesy||(p.status==='approved'&&saldo<=0)?'Entregar':`Cobrar ${esc(money.format(p.status==='approved'?saldo:precio(p.pass_type)))}`}</button>`:'';
  return `<article class="pk-card" data-tone="${tono}"><button class="pk-card-main" type="button" data-detail="${esc(p.id)}" aria-label="Ver ficha de ${esc(p.plate||'este auto')}">${placa(p.plate,false,p.pass_type)}<span class="pk-who"><strong>${esc(nombreDe(p))}</strong><small>${pago?`<span class="pk-tag" data-k="${pago[0]}">${esc(pago[1])}</span>`:''}${sub||esc(TIPO[p.pass_type]||'')}</small></span><span class="pk-pill" data-tone="${tono}">${esc(etiqueta)}</span><span class="pk-chev" aria-hidden="true">›</span></button>${boton}</article>`;
}

/* ---------- Pestañas ---------- */
function vistaCaseta(){
  const q=state.caseta.trim(),nq=normPlaca(q),lq=q.toLowerCase();
  const pend=pases().filter(p=>['requested','approved'].includes(p.status));
  const hoy=pases().filter(p=>p.status==='issued'&&esHoy(p.issued_at));
  let resultados='';
  if(q){
    const hits=pases().filter(p=>(nq.length>=2&&normPlaca(p.plate).includes(nq))
      ||[nombreDe(p),p.guardian,p.folio].filter(Boolean).some(v=>String(v).toLowerCase().includes(lq)))
      .sort((a,b)=>Number(vigente(b))-Number(vigente(a)));
    resultados=hits.length?`${veredicto(nq,hits)}<div class="pk-list">${hits.slice(0,8).map(p=>tarjeta(p)).join('')}</div>`
      :`<div class="pk-nohit"><span class="pk-x" aria-hidden="true">✕</span><div><strong>${nq.length>=5?`${esc(q.toUpperCase())} no tiene gafete`:'Sin resultados'}</strong><small>${nq.length>=5?'Ese vehículo no está en el padrón de esta temporada.':'Prueba con la placa o el nombre.'}</small></div>${puedeEscribir?`<button class="pk-go" type="button" data-nuevo-placa="${esc(q.toUpperCase())}">Darle gafete</button>`:''}</div>`;
  }
  return `<section class="pk-caseta"><div class="pk-col"><label class="pk-search"><span class="tos-icon tos-icon-search" aria-hidden="true"></span><input id="pkBusca" type="search" inputmode="search" autocomplete="off" autocapitalize="characters" placeholder="Placa o nombre" value="${esc(state.caseta)}" aria-label="Buscar placa o nombre"></label>${resultados}${puedeEscribir?`<button id="pkNuevo" class="pk-primary" type="button"><span aria-hidden="true">＋</span> Nuevo gafete</button>`:''}<p class="pk-hoy">Hoy: <b>${hoy.length}</b> ${hoy.length===1?'gafete entregado':'gafetes entregados'} · Temporada ${esc(String(state.data?.season||''))}</p></div><div class="pk-col">${pend.length?`<div class="pk-section-head"><h2>Pendientes</h2><button class="pk-link" type="button" data-tab="pendientes">Ver todos</button></div><div class="pk-list">${pend.slice(0,4).map(p=>tarjeta(p)).join('')}</div>`:`<div class="pk-calm"><span aria-hidden="true">✓</span><strong>Nada pendiente</strong><small>Cuando una familia pida gafete desde el portal, aparece aquí.</small></div>`}</div></section>`;
}

function vistaPendientes(){
  const req=pases().filter(p=>p.status==='requested'),apr=pases().filter(p=>p.status==='approved');
  const bloque=(t,sub,l)=>l.length?`<div class="pk-section-head"><h2>${t}</h2><small>${sub}</small></div><div class="pk-list">${l.map(p=>`${tarjeta(p)}${p.status==='requested'&&puedeEscribir?`<div class="pk-under"><button class="pk-link danger" type="button" data-reject="${esc(p.id)}">Rechazar solicitud</button></div>`:''}`).join('')}</div>`:'';
  const cuerpo=bloque('Pidieron desde el portal','Cobra y entrega en un toque',req)+bloque('Autorizados sin entregar','De antes del cambio: cobra lo que falte y entrega',apr);
  return cuerpo||`<div class="pk-calm"><span aria-hidden="true">✓</span><strong>Todo al día</strong><small>No hay gafetes por cobrar ni por entregar.</small></div>`;
}

function filtrados(){
  const q=state.busca.trim().toLowerCase(),nq=normPlaca(state.busca);
  const vivos=['requested','approved','issued'];
  return pases().filter(p=>{
    const ok=state.filtro==='todos'?true
      :state.filtro==='vigentes'?vivos.includes(p.status)
      :state.filtro==='cancelados'?['rejected','revoked','lost','expired'].includes(p.status)||bloqueado(p)
      :state.filtro==='pendientes'?['requested','approved'].includes(p.status)&&!bloqueado(p)
      :state.filtro==='por_cobrar'?Number(p.balance||0)>0
      :state.filtro==='inscripcion'?esInscripcion(p)
      :state.filtro==='cortesias'?p.is_courtesy&&!esInscripcion(p)
      :p.status===state.filtro&&!bloqueado(p);
    if(!ok)return false;
    if(!q)return true;
    return (nq.length>=2&&normPlaca(p.plate).includes(nq))||[nombreDe(p),p.guardian,p.folio,p.vehicle].filter(Boolean).some(v=>String(v).toLowerCase().includes(q));
  });
}
const ETIQUETA={vigentes:'Activos',issued:'Pueden entrar',pendientes:'Falta pagar o entregar',por_cobrar:'Por cobrar',inscripcion:'Con inscripción',cortesias:'Sin costo',cancelados:'Sin acceso',todos:'Todos'};
// El Padrón responde UNA pregunta: ¿quién puede entrar? (15/12/2026). Tres
// tarjetas de semáforo que también filtran, la lista agrupada por color y la
// lista lista para mandarla a la caseta por WhatsApp o imprimirla.
const GRUPOS=[
  ['issued','Pueden entrar','ok','Tienen su gafete'],
  ['pendientes','Falta pagar','wait',''],
  ['cancelados','Sin acceso','off','Bloqueados, cancelados o vencidos']];
const grupoDe=p=>bloqueado(p)?'cancelados':p.status==='issued'?'issued':['requested','approved'].includes(p.status)?'pendientes':'cancelados';
const porPlaca=(a,b)=>String(a.plate||'').localeCompare(String(b.plate||''),'es');
const ICONO={ok:'✓',wait:'!',off:'✕'};
function debeDe(p){
  if(p.is_courtesy)return 0;
  return p.status==='approved'?Number(p.balance||0):p.status==='requested'?precio(p.pass_type):0;
}
function vistaPadron(){
  const todos=pases(),n=k=>todos.filter(p=>grupoDe(p)===k).length;
  const pend=todos.filter(p=>grupoDe(p)==='pendientes');
  const debe=pend.reduce((t,p)=>t+debeDe(p),0);
  const tarjetas=GRUPOS.map(([k,t,tono,sub])=>{
    const detalle=k==='pendientes'?(pend.length?(debe>0?`${money.format(debe)} por cobrar`:'Sólo falta entregar'):'Nadie pendiente'):sub;
    return `<button class="pk-st" type="button" data-f="${k}" data-tone="${tono}" aria-pressed="${state.filtro===k}"><span class="pk-st-ico" aria-hidden="true">${ICONO[tono]}</span><span class="pk-st-txt"><b>${n(k)}</b><strong>${t}</strong><small>${esc(detalle)}</small></span></button>`;}).join('');
  // Filtros como control segmentado de iOS: una barra, una píldora que se
  // desliza a la opción elegida y el conteo en cada una. En teléfono se
  // desliza con el dedo en vez de partirse en dos renglones.
  const conteo={vigentes:todos.filter(p=>['requested','approved','issued'].includes(p.status)).length,todos:todos.length,
    inscripcion:todos.filter(esInscripcion).length,cortesias:todos.filter(p=>p.is_courtesy&&!esInscripcion(p)).length};
  const extras=[['vigentes','Activos'],['todos','Todos'],['inscripcion','Con inscripción'],['cortesias','Sin costo']]
    .map(([k,l])=>`<button class="pk-fil" type="button" role="tab" data-f="${k}" aria-selected="${state.filtro===k}" aria-pressed="${state.filtro===k}">${l}<i>${conteo[k]}</i></button>`).join('');
  const lista=filtrados().sort(porPlaca);
  const agrupar=['vigentes','todos'].includes(state.filtro);
  const bloques=agrupar
    ?GRUPOS.map(([k,t,tono])=>{const f=lista.filter(p=>grupoDe(p)===k);
      return f.length?`<div class="pk-group" data-tone="${tono}"><span aria-hidden="true">${ICONO[tono]}</span><h3>${t}</h3><small>${f.length}</small></div><div class="pk-list">${f.map(p=>tarjeta(p)).join('')}</div>`:'';}).join('')
    :lista.length?`<div class="pk-list">${lista.map(p=>tarjeta(p)).join('')}</div>`:'';
  const vacio=state.busca.trim()
    ?`<div class="pk-calm"><span aria-hidden="true">?</span><strong>No encontré "${esc(state.busca.trim())}"</strong><small>Si la placa no está aquí, ese auto no tiene gafete.</small></div>`
    :`<div class="pk-calm"><span aria-hidden="true">✓</span><strong>Nada en esta lista</strong><small>Toca otra tarjeta de arriba para ver más.</small></div>`;
  return `<div class="pk-padron-head"><div><h2>¿Quién puede entrar?</h2><small>Temporada ${esc(String(state.data?.season||''))} · ${n('issued')} ${n('issued')===1?'auto con gafete':'autos con gafete'}</small></div><div class="pk-padron-actions"><button id="pkCompartir" class="pk-go" type="button">Link de la caseta</button><button id="parkPrintBtn" class="pk-ghost" type="button">Imprimir</button></div></div>
<div class="pk-sts" role="group" aria-label="Filtrar por estado">${tarjetas}</div>
<label class="pk-search"><span class="tos-icon tos-icon-search" aria-hidden="true"></span><input id="pkPadronBusca" type="search" autocomplete="off" autocapitalize="characters" placeholder="Busca la placa o el nombre" value="${esc(state.busca)}" aria-label="Buscar en el padrón"></label>
<div class="pk-filtros-wrap"><div class="pk-filtros" role="tablist" aria-label="Ver"><span class="pk-thumb" aria-hidden="true"></span>${extras}</div></div>
${bloques||vacio}`;
}

// La lista para el de la caseta: sólo placas, vehículo y folio (sin nombres
// de los niños), primero quién entra y luego quién todavía tiene que pagar.
function textoCaseta(){
  const fecha=new Intl.DateTimeFormat('es-MX',{weekday:'long',day:'numeric',month:'long'}).format(new Date());
  const linea=p=>`${p.plate||'—'}${p.vehicle?` · ${p.vehicle}`:''}${p.folio?` · ${p.folio}`:''}`;
  const ok=pases().filter(p=>p.status==='issued'&&!bloqueado(p)).sort(porPlaca);
  const pend=pases().filter(p=>['requested','approved'].includes(p.status)&&!bloqueado(p)).sort(porPlaca);
  const bloq=pases().filter(bloqueado).sort(porPlaca);
  return [`*${nombreDelClub(ctx)} · Estacionamiento*`,`Lista de acceso del ${fecha}`,'',
    `*PUEDEN ENTRAR (${ok.length})*`,...(ok.length?ok.map(linea):['Nadie todavía']),
    ...(pend.length?['',`*TODAVÍA NO (${pend.length})* · primero pagan en la oficina`,...pend.map(linea)]:[]),
    ...(bloq.length?['',`*NO PUEDEN ENTRAR (${bloq.length})* · bloqueados por el club`,...bloq.map(linea)]:[]),
    '','Si la placa no está en la lista, no tiene gafete.'].join('\n');
}
async function compartirCaseta(){
  const text=textoCaseta();
  if(navigator.share){try{await navigator.share({title:'Lista de estacionamiento',text});return;}catch(e){if(e?.name==='AbortError')return;}}
  try{await navigator.clipboard?.writeText(text);}catch(e){/* sin permiso de portapapeles */}
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`,'_blank','noopener');
}

// Link de la caseta (16/12/2026, h131). Un link sin cuenta para el de la
// entrada: escribe la placa y ve verde, amarillo o rojo, siempre al día. Aquí
// se crea, se manda por WhatsApp, se cambia (el anterior deja de servir al
// instante) o se apaga. La lista de texto queda como respaldo sin internet.
const ligaCaseta=t=>`${location.origin}/caseta/#${t}`;
function mensajeCaseta(t,nombre){
  return [`*Caseta de estacionamiento · ${nombreDelClub(ctx)}*`,'',
    `${nombre?`${nombre}, este`:'Este'} es tu link para revisar quién puede entrar:`,ligaCaseta(t),'',
    '1. Ábrelo en tu celular (guárdalo en tu pantalla de inicio).',
    '2. Toca «Escanear QR del gafete» y apunta al QR del papá (o escribe la placa o el folio).',
    '   No te olvides de revisar las placas: si no son las placas, cobra.',
    '3. Verde: puede entrar. Amarillo: que pase a la oficina. Rojo: cobra la entrada normal.','',
    'Es sólo para la caseta: no lo compartas.'].join('\n');
}
async function abrirCaseta(){
  state.hoja=null;
  $('pkSheet').classList.remove('hidden');$('pkSheetBackdrop').classList.remove('hidden');
  document.body.classList.add('pk-locked');
  pintaCaseta({cargando:true});
  try{pintaCaseta({datos:await rpc('v2_caseta_links',{organization_id:ctx.organization_id})});}
  catch(error){pintaCaseta({error:amable(error)});}
}
// Caseta v2 (h132): un link por persona. Se apaga uno sin tumbar a los demás
// y abajo se ve quién revisó cada auto.
const RESULTADO={puede_entrar:['ok','Entra'],falta_pagar:['wait','Falta pagar'],sin_gafete:['off','Sin gafete'],bloqueado:['off','Bloqueado'],qr_no_valido:['off','QR no válido'],
  muestra_entra:['ok','Semana muestra'],muestra_ya_entro:['off','Muestra: ya entró hoy'],muestra_otro_dia:['off','Muestra: no le toca'],muestra_terminada:['off','Muestra terminada']};
function haceRato(iso){
  if(!iso)return '';
  const min=Math.round((Date.now()-new Date(iso).getTime())/60000);
  if(min<1)return 'hace un momento';if(min<60)return `hace ${min} min`;
  return new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'America/Mexico_City'}).format(new Date(iso)).replace('.','');
}
function pintaCaseta({cargando=false,datos=null,error='',aviso=''}){
  const box=$('pkSheetBody');
  const links=datos?.links||[],consultas=datos?.consultas||[];
  const cabeza=`<header class="pk-sheet-head"><h2>Link de la caseta</h2><button id="pkCerrar" class="pk-close" type="button" aria-label="Cerrar">✕</button></header>`;
  const como=`<ol class="pk-cs-pasos"><li><b>1</b><span>Cada persona de la caseta tiene su link</span></li><li><b>2</b><span>Escribe la placa o el folio, o escanea el QR</span></li><li><b>3</b><span><i data-t="ok"></i><i data-t="wait"></i><i data-t="off"></i> Ve si entra, al momento</span></li></ol>`;
  let cuerpo='';
  if(cargando)cuerpo='<p class="pk-hint">Cargando…</p>';
  else{
    const personas=links.map(l=>{
      const n=Number(l.consultas_hoy||0);
      const ult=l.ultima_consulta?` · última ${haceRato(l.ultima_consulta)}`:'';
      return `<article class="pk-cs-persona" data-link="${esc(l.id)}"><div class="pk-cs-quien"><span class="pk-cs-ini" aria-hidden="true">${esc(String(l.nombre||'C').trim().charAt(0).toUpperCase())}</span><div><strong>${esc(l.nombre)}</strong><small>${n} ${n===1?'revisión':'revisiones'} hoy${esc(ult)}</small></div></div>
<div class="pk-cs-acciones"><button class="pk-cs-wa" type="button" data-wa="${esc(l.id)}">WhatsApp</button><button class="pk-cs-mini" type="button" data-copiar="${esc(l.id)}">${aviso===`copiado:${l.id}`?'¡Copiado!':'Copiar'}</button><a class="pk-cs-mini" href="${esc(ligaCaseta(l.token))}" target="_blank" rel="noopener">Probar</a></div>
${puedeEscribir?`<div class="pk-cs-peligro"><button class="pk-link" type="button" data-renovar="${esc(l.id)}">Cambiar su link</button><button class="pk-link danger" type="button" data-quitar="${esc(l.id)}">Quitar</button></div>`:''}</article>`;}).join('');
    const vacio=links.length?'':`<p class="pk-cs-intro">El de la caseta no necesita usuario: abre su link, escribe la placa y ve un color. Siempre al día, sin nombres ni pagos.</p>`;
    const alta=puedeEscribir?(links.length>=10?'<small class="pk-hint">Ya hay 10 personas. Quita una para agregar otra.</small>':
      `<form id="pkCsAlta" class="pk-cs-alta" autocomplete="off"><label for="pkCsNombre">${links.length?'Agregar otra persona':'¿Quién está en la caseta?'}</label><div><input id="pkCsNombre" type="text" maxlength="40" placeholder="Ej. Don Juan, turno mañana" enterkeyhint="done"><button id="pkCsCrear" class="pk-primary" type="submit">Crear su link</button></div></form>`)
      :'<p class="pk-hint">Pide a Administración que cree los links.</p>';
    const bitacora=consultas.length?`<section class="pk-cs-bitacora"><h3>Revisado hace poco</h3><ol>${consultas.slice(0,8).map(c=>{const r=RESULTADO[c.resultado]||['off',c.resultado];
      return `<li><i data-t="${r[0]}"></i><b>${esc(c.placa)}</b><span>${esc(r[1])} · ${esc(c.quien)}</span><small>${esc(haceRato(c.at))}</small></li>`;}).join('')}</ol></section>`:'';
    cuerpo=`${vacio}${links.length?`<div class="pk-cs-lista">${personas}</div>`:''}${alta}${bitacora}`;
  }
  const respaldo=`<div class="pk-cs-respaldo"><span>¿Sin internet en la caseta?</span><button id="pkListaTexto" class="pk-link" type="button">Mandar la lista de texto</button></div>`;
  box.innerHTML=`${cabeza}${como}${error?`<div class="pk-error" role="alert">${esc(error)}</div>`:''}${cuerpo}${respaldo}`;
  $('pkCerrar').addEventListener('click',cerrarHoja);
  $('pkListaTexto').addEventListener('click',compartirCaseta);
  const deId=id=>links.find(l=>l.id===id);
  const trabaja=async(nombre,args,msg)=>{
    if(msg&&!(await window.tosConfirm({kicker:'CASETA',title:msg.title,message:msg.message,confirmText:msg.ok,danger:true})))return;
    pintaCaseta({cargando:true});
    try{pintaCaseta({datos:await rpc(nombre,{organization_id:ctx.organization_id,...args})});}
    catch(error){pintaCaseta({datos,error:amable(error)});}
  };
  $('pkCsAlta')?.addEventListener('submit',e=>{e.preventDefault();
    const nombre=$('pkCsNombre').value.trim();
    if(!nombre){$('pkCsNombre').focus();return;}
    trabaja('v2_caseta_link_crear',{nombre});});
  box.querySelectorAll('[data-wa]').forEach(b=>b.addEventListener('click',()=>{const l=deId(b.dataset.wa);
    window.open(`https://wa.me/?text=${encodeURIComponent(mensajeCaseta(l.token,l.nombre))}`,'_blank','noopener');}));
  box.querySelectorAll('[data-copiar]').forEach(b=>b.addEventListener('click',async()=>{const l=deId(b.dataset.copiar);
    try{await navigator.clipboard.writeText(ligaCaseta(l.token));pintaCaseta({datos,aviso:`copiado:${l.id}`});}catch(e){window.prompt('Copia el link:',ligaCaseta(l.token));}}));
  box.querySelectorAll('[data-renovar]').forEach(b=>b.addEventListener('click',()=>{const l=deId(b.dataset.renovar);
    trabaja('v2_caseta_link_renovar',{link_id:l.id},{title:`¿Cambiar el link de ${l.nombre}?`,message:'Su link actual deja de servir al instante. Los demás siguen igual. Tendrás que mandarle el nuevo.',ok:'Cambiar link'});}));
  box.querySelectorAll('[data-quitar]').forEach(b=>b.addEventListener('click',()=>{const l=deId(b.dataset.quitar);
    trabaja('v2_caseta_link_quitar',{link_id:l.id},{title:`¿Quitar a ${l.nombre}?`,message:'Su link deja de servir al instante. Los demás siguen igual.',ok:'Quitar'});}));
}

// La píldora sale de donde estaba y se desliza a la opción nueva; la barra
// conserva su scroll y, si la opción quedó fuera, la trae a la vista.
function moverPildora(body){
  const fil=body.querySelector('.pk-filtros');if(!fil)return;
  const th=fil.querySelector('.pk-thumb'),sel=fil.querySelector('[aria-selected="true"]');
  fil.scrollLeft=state.filScroll||0;
  const bordes=()=>{const sobra=fil.scrollWidth-fil.clientWidth;
    fil.parentElement.classList.toggle('izq',fil.scrollLeft>4);
    fil.parentElement.classList.toggle('der',sobra>4&&fil.scrollLeft<sobra-4);};
  fil.addEventListener('scroll',()=>{state.filScroll=fil.scrollLeft;bordes();},{passive:true});
  if(!sel){th.classList.remove('on');state.pildora=null;bordes();return;}
  const a=state.pildora,b={x:sel.offsetLeft,w:sel.offsetWidth};
  th.classList.add('quieto');
  th.style.width=`${(a||b).w}px`;th.style.transform=`translateX(${(a||b).x}px)`;th.classList.add('on');
  th.getBoundingClientRect();
  th.classList.remove('quieto');
  th.style.width=`${b.w}px`;th.style.transform=`translateX(${b.x}px)`;
  state.pildora=b;
  const ini=b.x-12,fin=b.x+b.w+12;
  if(ini<fil.scrollLeft)fil.scrollTo({left:ini,behavior:'smooth'});
  else if(fin>fil.scrollLeft+fil.clientWidth)fil.scrollTo({left:fin-fil.clientWidth,behavior:'smooth'});
  bordes();
}

function render(){
  const s=state.data?.summary||{},pend=Number(s.requested||0)+Number(s.approved||0);
  const muHoy=reparte(state.muestra||[]).hoy.filter(t=>!t.entro).length;
  const tabs=[['caseta','Caseta'],['pendientes',`Pendientes${pend?` <i>${pend}</i>`:''}`],['muestra',`Muestra${muHoy?` <i>${muHoy}</i>`:''}`],['padron','Padrón']]
    .map(([k,l])=>`<button type="button" role="tab" data-tab="${k}" aria-selected="${state.tab===k}">${l}</button>`).join('');
  const cuerpo=state.tab==='pendientes'?vistaPendientes():state.tab==='muestra'?vistaMuestra(state.muestra):state.tab==='padron'?vistaPadron():vistaCaseta();
  $('parkBody').innerHTML=`<div class="pk-app"><nav class="pk-tabs" role="tablist" aria-label="Secciones de estacionamiento">${tabs}</nav><div class="pk-view">${cuerpo}</div></div>`;

  $('parkPrint').innerHTML=hojaImpresa(filtrados(),state.busca?`${ETIQUETA[state.filtro]||'Gafetes'} · filtro "${state.busca}"`:(ETIQUETA[state.filtro]||'Gafetes'),state.data?.season);
  const body=$('parkBody');
  body.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{
    state.tab=b.dataset.tab;try{localStorage.setItem('tos.park.tab',state.tab);}catch(e){/* modo privado */}render();}));
  // Tocar la tarjeta que ya está elegida regresa a la lista de activos.
  body.querySelectorAll('[data-f]').forEach(b=>b.addEventListener('click',()=>{
    state.filtro=state.filtro===b.dataset.f&&b.classList.contains('pk-st')?'vigentes':b.dataset.f;render();}));
  $('pkCompartir')?.addEventListener('click',abrirCaseta);
  moverPildora(body);
  body.querySelectorAll('[data-detail]').forEach(b=>b.addEventListener('click',()=>verHistorial(b.dataset.detail)));
  body.querySelectorAll('[data-cobrar]').forEach(b=>b.addEventListener('click',()=>abrirHoja({pase:pases().find(p=>p.id===b.dataset.cobrar)})));
  body.querySelectorAll('[data-reject]').forEach(b=>b.addEventListener('click',()=>cerrar(b.dataset.reject,'rejected','Motivo del rechazo:')));
  body.querySelector('[data-nuevo-placa]')?.addEventListener('click',e=>abrirHoja({placa:e.currentTarget.dataset.nuevoPlaca}));
  $('pkNuevo')?.addEventListener('click',()=>abrirHoja({}));
  $('parkPrintBtn')?.addEventListener('click',()=>window.print());
  const vivo=(id,clave)=>{const el=$(id);if(!el)return;el.addEventListener('input',e=>{state[clave]=e.target.value;render();
    const n=$(id);if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length);}});};
  vivo('pkBusca','caseta');vivo('pkPadronBusca','busca');

  setShellHealth(pend>0?{state:'attention',label:`${pend} por entregar`}:{state:'ok',label:'Sin pendientes'});
}

/* ---------- La hoja: alta + cobro + entrega ---------- */
async function cargarTanners(){
  if(state.tanners)return state.tanners;
  try{state.tanners=(await rpc('v2_players',{organization_id:ctx.organization_id,status_filter:'active'})||[])
    .map(p=>({id:p.id,nombre:[p.first_name,p.last_name].filter(Boolean).join(' '),cat:p.category||''}));}
  catch(e){state.tanners=[];}
  return state.tanners;
}

function abrirHoja({pase=null,placa:placaInicial=''}){
  state.hoja={pase,quien:pase?'existente':'tanner',tanner:null,busca:'',kind:'coach',nombre:'',tel:'',
    placa:placaInicial,vehiculo:'',tipo:pase?.pass_type||'tanner',
    pago:esInscripcion(pase)?'inscripcion':pase?.is_courtesy?'free':'cash',motivo:esInscripcion(pase)?'':pase?.courtesy_reason||'',ref:'',llave:llave(),enviando:false,error:'',listo:null};
  $('pkSheet').classList.remove('hidden');$('pkSheetBackdrop').classList.remove('hidden');
  document.body.classList.add('pk-locked');
  pintarHoja();
  if(!pase)cargarTanners().then(()=>{if(state.hoja&&!state.hoja.listo)pintarHoja();});
  setTimeout(()=>$(pase?'pkPay':'pkTannerBusca')?.focus?.(),60);
}
function cerrarHoja(){
  state.hoja=null;$('pkSheet').classList.add('hidden');$('pkSheetBackdrop').classList.add('hidden');
  document.body.classList.remove('pk-locked');
}

const seg=(name,opciones,actual)=>`<div class="pk-seg" role="radiogroup">${opciones.map(([k,l])=>`<button type="button" role="radio" data-${name}="${k}" aria-checked="${actual===k}">${l}</button>`).join('')}</div>`;

// "Ya lo pagó en su inscripción" sólo aplica a la familia de un Tanner y a un
// gafete que todavía no tiene cargo (si ya lo autorizaron con cargo, el saldo
// se ajusta en Cobranza, no aquí).
function esFamilia(h){
  if(h.pase)return !!h.pase.player_id&&h.pase.status==='requested';
  return h.quien==='tanner';
}
function cuanto(h){
  if(h.pago==='free'||h.pago==='inscripcion')return 0;
  if(h.pase&&h.pase.status==='approved')return Number(h.pase.balance||0);
  return precio(h.tipo);
}
function faltante(h){
  if(!h.pase){
    if(h.quien==='tanner'&&!h.tanner)return 'Elige al Tanner';
    if(h.quien==='otro'&&!h.nombre.trim())return 'Escribe el nombre';
    if(normPlaca(h.placa).length<5)return 'Escribe las placas';
    if(!h.vehiculo.trim())return 'Escribe la marca';
  }
  if(h.pago==='free'&&!h.motivo.trim())return 'Elige el motivo';
  return '';
}

function pintarHoja(){
  const h=state.hoja;if(!h)return;
  const box=$('pkSheetBody');
  if(h.listo){
    const r=h.listo;
    box.innerHTML=`<div class="pk-done"><span class="pk-check" aria-hidden="true">✓</span><small>${r.inscripcion?'Incluido en su inscripción · $0':r.courtesy?'Gafete sin costo':`Cobrado ${esc(money.format(Number(r.paid||0)))}${r.method?` · ${esc(METODO[r.method]||r.method)}`:''}`}</small><h2>Entrega el gafete</h2><div class="pk-folio">${esc(r.folio||'—')}</div><p>a <b>${esc(r.nombre)}</b> · ${placa(r.placa,false,h.tipo)}</p><button id="pkListo" class="pk-primary" type="button">Listo, ya lo entregué</button></div>`;
    $('pkListo').addEventListener('click',cerrarHoja);
    $('pkListo').focus();
    return;
  }
  const monto=cuanto(h),falta=faltante(h);
  let quien='';
  if(h.pase){
    quien=`<div class="pk-who-fixed">${placa(h.pase.plate,true,h.pase.pass_type)}<div><strong>${esc(nombreDe(h.pase))}</strong><small>${esc([h.pase.category,h.pase.guardian&&`Tutor: ${h.pase.guardian}`,h.pase.status==='requested'?'Lo pidió desde el portal':null].filter(Boolean).join(' · '))}</small></div></div>`;
  }else{
    const lq=h.busca.trim().toLowerCase();
    const lista=(state.tanners||[]).filter(t=>!lq||t.nombre.toLowerCase().includes(lq)||t.cat.toLowerCase().includes(lq)).slice(0,6);
    const elegido=h.tanner?`<div class="pk-picked"><span><strong>${esc(h.tanner.nombre)}</strong><small>${esc(h.tanner.cat)}</small></span><button type="button" class="pk-link" id="pkCambiar">Cambiar</button></div>`
      :`<label class="pk-field"><span>¿Quién?</span><input id="pkTannerBusca" type="search" autocomplete="off" placeholder="Escribe el nombre del Tanner" value="${esc(h.busca)}"></label><div class="pk-results">${state.tanners?lista.map(t=>`<button type="button" data-tanner="${esc(t.id)}"><strong>${esc(t.nombre)}</strong><small>${esc(t.cat)}</small></button>`).join('')||'<p class="pk-hint">No encontré a nadie con ese nombre.</p>':'<p class="pk-hint">Cargando Tanners…</p>'}</div>`;
    const otro=`<div class="pk-chips tight">${Object.entries(PORTADOR).filter(([k])=>k!=='familia').map(([k,l])=>`<button class="pk-chip" type="button" data-kind="${k}" aria-pressed="${h.kind===k}">${l}</button>`).join('')}</div><label class="pk-field"><span>Nombre</span><input id="pkNombre" maxlength="80" autocomplete="off" placeholder="Carlos Méndez" value="${esc(h.nombre)}"></label>`;
    quien=`${seg('quien',[['tanner','Familia de un Tanner'],['otro','Otra persona']],h.quien)}${h.quien==='tanner'?elegido:otro}<div class="pk-row2"><label class="pk-field"><span>Placas</span><input id="pkPlaca" class="pk-plate-input" maxlength="15" autocomplete="off" autocapitalize="characters" placeholder="ABC-123-X" value="${esc(h.placa)}"></label><label class="pk-field"><span>Marca</span><input id="pkVehiculo" maxlength="60" autocomplete="off" placeholder="Ej. Nissan" value="${esc(h.vehiculo)}"></label></div>`;
  }
  const tipo=h.pase&&h.pase.status!=='requested'?'':`<div class="pk-field"><span>Tipo de pase</span>${seg('tipo',[['tanner',`Tanner Pass · ${money.format(precio('tanner'))}`],['vip',`VIP · ${money.format(precio('vip'))}`]],h.tipo)}</div>`;
  const yaPagado=h.pase&&h.pase.status==='approved'&&(h.pase.is_courtesy||Number(h.pase.balance||0)<=0);
  if(h.pago==='inscripcion'&&!esFamilia(h))h.pago='cash';
  const insc=h.pago==='inscripcion';
  const lista=precio(h.pase?.pass_type&&h.pase.status!=='requested'?h.pase.pass_type:h.tipo);
  const switchInsc=!yaPagado&&esFamilia(h)?`<button id="pkInsc" class="pk-insc" type="button" role="switch" aria-checked="${insc}"><span class="pk-insc-ico" aria-hidden="true">${insc?'✓':'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/></svg>'}</span><span class="pk-insc-txt"><strong>Ya lo pagó en su inscripción</strong><small>${insc?'El gafete va incluido: no se cobra nada.':'Actívalo si el gafete venía en su paquete.'}</small></span><span class="pk-switch" aria-hidden="true"></span></button>`:'';
  const recibo=`<div class="pk-receipt" role="status"><div><span>Gafete ${esc(TIPO[h.tipo]||'')}</span><s>${esc(money.format(lista))}</s></div><div><span>${INSCRIPCION}</span><b>${esc(money.format(0))}</b></div></div>`;
  const pago=yaPagado?`<p class="pk-paid">${esInscripcion(h.pase)?INSCRIPCION:h.pase.is_courtesy?'Autorizado sin costo':'Ya está pagado'}: sólo falta entregarlo.</p>`
    :insc?`${switchInsc}${recibo}`
    :`${switchInsc}<div class="pk-field"><span>¿Cómo pagó?</span>${seg('pago',[['cash','Efectivo'],['transfer','Transferencia'],['card','Tarjeta'],['free','Sin costo']],h.pago)}</div>${
      h.pago==='transfer'||h.pago==='card'?`<label class="pk-field"><span>Referencia <i>(opcional)</i></span><input id="pkRef" maxlength="60" autocomplete="off" value="${esc(h.ref)}"></label>`:''}${
      h.pago==='free'?`<div class="pk-field"><span>¿Por qué sin costo?</span><div class="pk-chips tight">${MOTIVOS.map(m=>`<button class="pk-chip" type="button" data-motivo="${esc(m)}" aria-pressed="${h.motivo===m}">${esc(m)}</button>`).join('')}</div><input id="pkMotivo" maxlength="120" autocomplete="off" placeholder="O escribe el motivo" value="${esc(MOTIVOS.includes(h.motivo)?'':h.motivo)}"><small class="pk-hint">Queda registrado con tu nombre.</small></div>`:''}`;
  const texto=insc?'Entregar sin costo':yaPagado||h.pago==='free'?'Entregar gafete':`Cobrar ${money.format(monto)} y entregar`;
  box.innerHTML=`<header class="pk-sheet-head"><h2>${h.pase?'Cobrar y entregar':'Nuevo gafete'}</h2><button id="pkCerrar" class="pk-close" type="button" aria-label="Cerrar">✕</button></header>${quien}${tipo}${pago}${h.error?`<div class="pk-error" role="alert">${esc(h.error)}</div>`:''}<button id="pkPay" class="pk-primary${insc&&!falta?' ok':''}" type="button"${falta||h.enviando?' disabled':''}>${h.enviando?'Un momento…':esc(falta||texto)}</button>`;

  $('pkCerrar').addEventListener('click',cerrarHoja);
  const re=(fn)=>e=>{fn(e);h.error='';pintarHoja();};
  box.querySelectorAll('[data-quien]').forEach(b=>b.addEventListener('click',re(()=>{h.quien=b.dataset.quien;})));
  box.querySelectorAll('[data-tipo]').forEach(b=>b.addEventListener('click',re(()=>{h.tipo=b.dataset.tipo;})));
  $('pkInsc')?.addEventListener('click',re(()=>{h.pago=h.pago==='inscripcion'?'cash':'inscripcion';}));
  box.querySelectorAll('[data-pago]').forEach(b=>b.addEventListener('click',re(()=>{h.pago=b.dataset.pago;})));
  box.querySelectorAll('[data-kind]').forEach(b=>b.addEventListener('click',re(()=>{h.kind=b.dataset.kind;})));
  box.querySelectorAll('[data-motivo]').forEach(b=>b.addEventListener('click',re(()=>{h.motivo=b.dataset.motivo;})));
  box.querySelectorAll('[data-tanner]').forEach(b=>b.addEventListener('click',()=>{
    h.tanner=state.tanners.find(t=>t.id===b.dataset.tanner)||null;pintarHoja();
    if(!h.placa)$('pkPlaca')?.focus();}));
  $('pkCambiar')?.addEventListener('click',()=>{h.tanner=null;pintarHoja();$('pkTannerBusca')?.focus();});
  // Lo que se escribe no repinta toda la hoja (perdería el teclado), sólo el botón.
  const campo=(id,clave)=>$(id)?.addEventListener('input',e=>{h[clave]=e.target.value;
    if(clave==='busca'){pintarHoja();const n=$(id);if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length);}return;}
    const f=faltante(h),b=$('pkPay');if(b&&!h.enviando){b.disabled=!!f;b.textContent=f||texto;b.classList.toggle('ok',insc&&!f);}});
  campo('pkTannerBusca','busca');campo('pkNombre','nombre');campo('pkPlaca','placa');campo('pkVehiculo','vehiculo');campo('pkRef','ref');
  $('pkMotivo')?.addEventListener('input',e=>{h.motivo=e.target.value;box.querySelectorAll('[data-motivo]').forEach(c=>c.setAttribute('aria-pressed','false'));
    const f=faltante(h),b=$('pkPay');if(b&&!h.enviando){b.disabled=!!f;b.textContent=f||texto;b.classList.toggle('ok',insc&&!f);}});
  $('pkPay').addEventListener('click',()=>enviar(yaPagado));
}

async function enviar(yaPagado){
  const h=state.hoja;if(!h||h.enviando||faltante(h))return;
  h.enviando=true;h.error='';pintarHoja();
  const p=h.pase,insc=h.pago==='inscripcion',gratis=h.pago==='free'||insc;
  try{
    let r;
    if(yaPagado){
      r=await rpc('v2_issue_parking',{organization_id:ctx.organization_id,pass_id:p.id,folio:null});
      r={...r,courtesy:p.is_courtesy,paid:0};
    }else{
      r=await rpc('v2_parking_express',{organization_id:ctx.organization_id,pass_id:p?.id||null,
        holder_kind:p?null:(h.quien==='tanner'?'familia':h.kind),player_id:p?null:(h.quien==='tanner'?h.tanner.id:null),
        holder_name:p||h.quien==='tanner'?null:h.nombre.trim(),holder_phone:null,
        plate:p?null:h.placa.trim().toUpperCase(),vehicle:p?null:(h.vehiculo.trim()||null),
        pass_type:h.tipo,courtesy:gratis,courtesy_reason:insc?INSCRIPCION:gratis?h.motivo.trim():null,
        method:gratis?null:h.pago,reference:h.ref.trim()||null,collected_by_name:quienCobra(),idempotency_key:h.llave});
    }
    h.listo={...r,inscripcion:insc||(yaPagado&&esInscripcion(p)),nombre:p?nombreDe(p):(h.quien==='tanner'?h.tanner.nombre:h.nombre.trim()),placa:p?p.plate:h.placa.trim().toUpperCase()};
    h.enviando=false;state.caseta='';pintarHoja();
    load();
  }catch(error){
    h.enviando=false;h.error=amable(error);pintarHoja();
  }
}
function amable(error){
  const raw=String(error?.message||error);
  if(/Could not find the function|schema cache/i.test(raw))return 'La actualización todavía no llega a producción. No se cobró nada.';
  if(/Not authorized/i.test(raw))return 'Tu usuario no tiene permiso para esto. No se cobró nada.';
  if(/Failed to fetch|NetworkError|network/i.test(raw))return 'Sin conexión. Revisa el internet y vuelve a tocar el botón: no se cobra dos veces.';
  return raw;
}

/* ---------- Detalle, rechazo y cierre (sin cambios de fondo) ---------- */
const portadorDe=id=>nombreDe(pases().find(p=>p.id===id))||'este gafete';

// Cerrar nunca cancela el cargo: condonar es una decisión aparte, y pasa por
// Contabilidad con su propia autorización.
async function cerrar(id,estado,pregunta){
  const motivo=await tosPrompt({kicker:'ESTACIONAMIENTO',title:pregunta,
    message:`Gafete de ${portadorDe(id)}.`,
    hint:'Queda registrado con tu nombre y la fecha.',
    required:true,requiredText:'Escribe el motivo.',maxlength:200,
    confirmText:'Confirmar',danger:estado!=='lost'});
  if(motivo===null)return;
  try{
    const r=await rpc('v2_close_parking',{organization_id:ctx.organization_id,pass_id:id,new_status:estado,reason:motivo});
    cerrarDrawer();await load();
    if(r?.charge_pendiente)await tosAlert({kicker:'ESTACIONAMIENTO',title:'Listo, pero ojo con el cargo',
      message:'El cargo del gafete sigue en su estado de cuenta. Si lo vas a condonar, hazlo en Contabilidad › Ajustes.'});
  }catch(error){await tosAlert({kicker:'ESTACIONAMIENTO',title:'No se pudo cerrar',message:String(error?.message||error)});}
}

function cerrarDrawer(){
  $('parkDrawer').classList.add('hidden');$('parkBackdrop').classList.add('hidden');
}
async function verHistorial(id){
  $('parkDrawerBody').innerHTML='<div class="tos-empty">Cargando…</div>';
  $('parkDrawer').classList.remove('hidden');$('parkBackdrop').classList.remove('hidden');
  let d;
  try{d=await rpc('v2_parking_pass_detail',{organization_id:ctx.organization_id,pass_id:id});}
  catch(error){$('parkDrawerBody').innerHTML=`<div class="tos-empty">${esc(String(error?.message||error))}</div>`;return;}
  if(!d){$('parkDrawerBody').innerHTML='<div class="tos-empty">No encontramos este gafete. Recarga la página.</div>';return;}
  $('parkDrawerTitle').textContent='Ficha del auto';
  const saldo=Number(d.balance||0),nombre=nombreDe(d);
  const datos=[['Portador',nombre],['Tutor',d.guardian],['Vehículo',d.vehicle],['Tipo',TIPO[d.pass_type]],['Folio',d.folio],
    ['Temporada',d.season],['Vence',d.expires_on],['Estado',ESTADO[d.status]||d.status],
    ['Cobro',esInscripcion(d)?INSCRIPCION:d.is_courtesy?`Sin costo${d.courtesy_reason?` · ${d.courtesy_reason}`:''}`:saldo>0?`${money.format(saldo)} pendiente`:'Cubierto'],['Motivo',d.close_reason]]
    .filter(([,v])=>v!=null&&v!=='')
    .map(([k,v])=>`<div class="park-fact"><span>${esc(k)}</span><strong>${esc(String(v))}</strong></div>`).join('');
  const eventos=(d.events||[]).map(e=>{
    const quien=[ACTOR[e.actor_kind]||e.actor_kind,e.actor].filter(Boolean).join(' · ');
    const cambio=e.payload?.nueva?` · ${e.payload.antes?`${e.payload.antes} → `:''}${e.payload.nueva}`:'';
    return `<div class="park-ev"><span class="park-ev-dot"></span><span><strong>${esc(EVENTO[e.event]||e.event)}${esc(cambio)}</strong><span>${esc(fmtFecha(e.at))} · ${esc(quien)}${e.note?` · ${esc(e.note)}`:''}</span></span></div>`;
  }).join('');
  const terminal=['rejected','revoked','lost','expired'].includes(d.status);
  const bloq=bloqueado(d);
  const vivo=['requested','approved','issued'].includes(d.status);
  const cambioPend=pendiente(d)?`<div class="pk-cambio" role="status"><div><strong>La familia cambió a ${esc(d.pending_plate)}</strong><small>Se activa sola ${esc(horaCorta(d.pending_at))}${d.pending_vehicle?` · ${esc(d.pending_vehicle)}`:''}. Mientras, sigue valiendo ${esc(d.plate||'la anterior')}.</small></div>${puedeEscribir?`<div class="pk-row2"><button class="pk-primary ok" type="button" data-cambio-ya="${esc(id)}">Aplicar ya</button><button class="pk-ghost" type="button" data-cambio-no="${esc(id)}">Cancelar cambio</button></div>`:''}</div>`:'';
  const editar=puedeEscribir&&vivo?`<form class="pk-editar" data-editar="${esc(id)}" autocomplete="off"><h3>Placa y auto</h3><div class="pk-editar-campos"><label><span>Placas</span><input name="plate" maxlength="15" required autocapitalize="characters" value="${esc(d.plate||'')}"></label><label><span>Marca</span><input name="vehicle" maxlength="60" placeholder="Ej. Mazda" value="${esc(d.vehicle||'')}"></label></div><button class="pk-primary" type="submit" disabled>Guardar</button><small class="pk-hint" data-editar-msg>El cambio del club aplica al momento y queda en el historial.</small></form>`:'';
  const accion=puedeEscribir&&!bloq&&['requested','approved'].includes(d.status)?`<button class="pk-primary" type="button" data-drawer-cobrar="${esc(id)}">${d.status==='approved'&&(d.is_courtesy||saldo<=0)?'Entregar gafete':'Cobrar y entregar'}</button>`:'';
  const cierres=puedeEscribir&&d.status==='issued'?`<div class="pk-drawer-more"><button class="pk-ghost" type="button" data-lost="${esc(id)}">Se perdió</button><button class="pk-ghost danger" type="button" data-revoke="${esc(id)}">Cancelar gafete</button></div>`:'';
  const bloqueo=puedeEscribir&&['requested','approved','issued'].includes(d.status)
    ?(bloq?`<button class="pk-ghost pk-desbloq" type="button" data-desbloq="${esc(id)}">Quitar bloqueo</button>`
      :`<button class="pk-ghost danger pk-bloq" type="button" data-bloq="${esc(id)}">Bloquear (multa o veto)</button>`):'';
  const eliminar=ctx.role==='Presidencia'&&terminal?`<button class="park-delete" type="button" data-delete-pass="${esc(id)}">Eliminar registro definitivamente</button>`:'';
  const pago=comoPago(d);
  const veredictoFicha=bloq
    ?['no','✕','Bloqueado: no puede entrar',[d.blocked_reason,d.blocked_by&&`por ${d.blocked_by}`].filter(Boolean).join(' · ')]
    :d.status==='issued'
    ?['ok','✓','Puede entrar',[pago?.[1],d.expires_on&&`vence ${d.expires_on}`].filter(Boolean).join(' · ')]
    :['requested','approved'].includes(d.status)
      ?['wait','!',d.is_courtesy||(d.status==='approved'&&saldo<=0)?'Falta entregar el gafete':`Falta pagar ${money.format(d.status==='approved'?saldo:precio(d.pass_type))}`,'Todavía no puede entrar']
      :['no','✕','No puede entrar',`Gafete ${(ESTADO[d.status]||d.status).toLowerCase()}`];
  const fichaTanner=d.player_id?`<a class="pk-ghost pk-ficha-link" href="/tanner/?id=${encodeURIComponent(d.player_id)}">Ver ficha del Tanner <span aria-hidden="true">›</span></a>`:'';
  $('parkDrawerBody').innerHTML=`<section class="pk-ficha">${placa(d.plate,true,d.pass_type)}<div class="pk-ficha-who"><strong>${esc(nombre)}</strong><small>${esc([d.category,d.guardian&&`Tutor: ${d.guardian}`,d.vehicle].filter(Boolean).join(' · ')||PORTADOR[d.holder_kind]||'')}</small></div><div class="pk-verdict ${veredictoFicha[0]}" role="status"><span class="pk-verdict-ico" aria-hidden="true">${veredictoFicha[1]}</span><div><strong>${esc(veredictoFicha[2])}</strong><small>${esc(veredictoFicha[3]||'')}</small></div></div>${fichaTanner}</section>${cambioPend}${accion}${editar}${bloqueo}<section class="park-detail-section"><h3>Datos del gafete</h3><div class="park-facts">${datos}</div></section><section class="park-detail-section"><h3>Historial</h3><div class="park-log">${eventos||'<div class="tos-empty">Sin movimientos.</div>'}</div></section>${cierres}${eliminar}`;
  const b=$('parkDrawerBody');
  b.querySelector('[data-drawer-cobrar]')?.addEventListener('click',()=>{const p=pases().find(x=>x.id===id);cerrarDrawer();if(p)abrirHoja({pase:p});});
  b.querySelector('[data-lost]')?.addEventListener('click',()=>cerrar(id,'lost','¿Qué reportó la familia?'));
  b.querySelector('[data-revoke]')?.addEventListener('click',()=>cerrar(id,'revoked','Motivo de la cancelación:'));
  b.querySelector('[data-delete-pass]')?.addEventListener('click',()=>eliminarRegistro(id,d));
  b.querySelector('[data-bloq]')?.addEventListener('click',()=>bloquear(id,d));
  b.querySelector('[data-cambio-ya]')?.addEventListener('click',()=>cambioPendiente(id,true));
  b.querySelector('[data-cambio-no]')?.addEventListener('click',()=>cambioPendiente(id,false));
  const fe=b.querySelector('form[data-editar]');
  if(fe){
    const btn=fe.querySelector('button'),nota=fe.querySelector('[data-editar-msg]');
    const cambio=()=>{btn.disabled=normPlaca(fe.elements.plate.value)===normPlaca(d.plate)&&fe.elements.vehicle.value.trim()===String(d.vehicle||'').trim();};
    fe.elements.plate.addEventListener('input',()=>{fe.elements.plate.value=fe.elements.plate.value.toUpperCase();cambio();});
    fe.elements.vehicle.addEventListener('input',cambio);
    fe.addEventListener('submit',async e=>{e.preventDefault();btn.disabled=true;btn.textContent='Guardando…';
      try{await rpc('v2_parking_editar',{organization_id:ctx.organization_id,pass_id:id,plate:fe.elements.plate.value,vehicle:fe.elements.vehicle.value||null});
        await load();await verHistorial(id);
        const n=$('parkDrawerBody').querySelector('[data-editar-msg]');if(n){n.textContent='Guardado. La caseta ya lo ve así.';n.classList.add('ok');}}
      catch(error){btn.textContent='Guardar';btn.disabled=false;nota.textContent=amable(error);nota.classList.add('mal');}});
  }
  b.querySelector('[data-desbloq]')?.addEventListener('click',()=>desbloquear(id,d));
}

async function cambioPendiente(id,aplicar){
  try{await rpc('v2_parking_cambio_pendiente',{organization_id:ctx.organization_id,pass_id:id,aplicar});await load();verHistorial(id);}
  catch(error){await tosAlert({kicker:'ESTACIONAMIENTO',title:'No se pudo',message:amable(error)});}
}
async function bloquear(id,d){
  const motivo=await tosPrompt({kicker:'ESTACIONAMIENTO',title:'¿Por qué se bloquea?',
    message:`${d.plate||'Este auto'} · ${nombreDe(d)}. En la caseta saldrá en rojo con este motivo, aunque el gafete esté pagado.`,
    hint:'Ej. «Multa por doble fila» o «Veto por agresión». Queda registrado con tu nombre.',
    required:true,requiredText:'Escribe el motivo.',maxlength:120,confirmText:'Bloquear',danger:true});
  if(motivo===null)return;
  try{await rpc('v2_parking_bloquear',{organization_id:ctx.organization_id,pass_id:id,motivo});await load();verHistorial(id);}
  catch(error){await tosAlert({kicker:'ESTACIONAMIENTO',title:'No se pudo bloquear',message:amable(error)});}
}
async function desbloquear(id,d){
  const ok=await tosConfirm({kicker:'ESTACIONAMIENTO',title:'¿Quitar el bloqueo?',
    message:`${d.plate||'Este auto'} vuelve a entrar si su gafete está pagado.`,confirmText:'Quitar bloqueo'});
  if(!ok)return;
  try{await rpc('v2_parking_desbloquear',{organization_id:ctx.organization_id,pass_id:id});await load();verHistorial(id);}
  catch(error){await tosAlert({kicker:'ESTACIONAMIENTO',title:'No se pudo quitar el bloqueo',message:amable(error)});}
}

async function eliminarRegistro(id,pass){
  const ok=await tosConfirm({kicker:'SOLO PRESIDENCIA',title:'¿Eliminar este registro?',message:`${nombreDe(pass)} · ${pass.plate||'sin placas'}. Se eliminará también su historial. Esta acción no se puede deshacer.`,confirmText:'Eliminar definitivamente',danger:true});
  if(!ok)return;
  try{await rpc('v2_delete_parking_pass',{organization_id:ctx.organization_id,pass_id:id});cerrarDrawer();await load();await tosAlert({kicker:'ESTACIONAMIENTO',title:'Registro eliminado',message:'El gafete y su historial ya no aparecen en el padrón.'});}
  catch(error){const raw=String(error?.message||error),message=/Could not find the function|schema cache/i.test(raw)?'La actualización segura de base de datos todavía no llegó a producción. No se eliminó nada; el equipo técnico debe desplegar la migración pendiente.':/related records/i.test(raw)?'Este gafete tiene movimientos relacionados que deben conservarse. Cancela o ajusta primero esos movimientos.':raw;await tosAlert({kicker:'ESTACIONAMIENTO',title:'No se pudo eliminar',message});}
}

$('parkClose').addEventListener('click',cerrarDrawer);
$('parkBackdrop').addEventListener('click',cerrarDrawer);
$('pkSheetBackdrop').addEventListener('click',()=>{if(!state.hoja?.enviando)cerrarHoja();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&state.hoja&&!state.hoja.enviando)cerrarHoja();});
await load();
// ?nuevo=1 (botón de acciones rápidas): abre directo la hoja de gafete nuevo.
if(new URLSearchParams(location.search).get('nuevo')==='1'&&$('pkNuevo')){
  history.replaceState(null,'',location.pathname);abrirHoja({});
}
