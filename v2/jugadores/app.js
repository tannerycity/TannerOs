import { SUPABASE_LLAVE, SUPABASE_URL } from '../config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { nombreDelClub } from '/v2/club.js';
import { conecta as conectaBusquedaReciente } from '/v2/busquedas-recientes.js';
import { montaTarjeta, pantallaDelTanner } from '/v2/jugadores/tarjeta.js';
import { montaUniformes } from '/v2/jugadores/uniformes.js';
import { montaSinNumero } from '/v2/jugadores/sin-numero.js';
import { tarjeta, estilosTablero } from '/v2/jugadores/tablero.js';
import { getSignedPhotoUrls } from '/v2/photo-cache.js';
import { estadoDeImagen, puedePublicarse, cuentaDeImagen, noPublicables,
         COLUMNAS_NO_PUBLICABLES, filaDeNoPublicable, nombreDeArchivoNoPublicables } from '/v2/permiso-de-imagen.js';
const supabase=createClient(SUPABASE_URL,SUPABASE_LLAVE,{auth:{persistSession:true,autoRefreshToken:true}});
const $=id=>document.getElementById(id);let sinNum=null,uniformes=null,ctx=null,players=[],canWrite=false,puedeEvaluar=false,canStatus=false;
// ?player= era la ficha vieja: las ligas guardadas llegan a la pantalla única.
const pedido=new URLSearchParams(location.search).get('player');
if(pedido)location.replace(pantallaDelTanner(pedido));
const abreTarjeta=montaTarjeta({esc:v=>esc(v),ctx:()=>ctx,nombre:p=>nameOf(p),puedeEvaluar:()=>puedeEvaluar,leFalta:p=>avisosDe(p)});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function show(id){['loadingView','deniedView','view'].forEach(v=>$(v)?.classList.toggle('hidden',v!==id));}let msgTimer=0;function msg(t='',type='error'){const e=$('listMessage');clearTimeout(msgTimer);e.textContent=t;e.dataset.type=type;e.classList.toggle('hidden',!t);
// Los avisos de éxito se van solos (01/12/2026): se quedaban pegados al botón y tapaban el formulario.
if(t&&type==='success')msgTimer=setTimeout(()=>{if(e.textContent===t)e.classList.add('hidden');},6000);}async function rpc(n,p={}){const {data,error}=await supabase.rpc(n,p);if(error)throw error;return data;}
function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}function nameOf(p){return [p.first_name,p.last_name].filter(Boolean).join(' ').trim();}
function friendly(e){const s=String(e?.message||e||'Ocurrió un error.');if(/failed to fetch|networkerror|load failed|network request failed/i.test(s))return 'Se cortó la conexión con el servidor. No se guardó ningún cambio: revisa tu internet y vuelve a intentar.';if(/ux_players_active_category_jersey|duplicate key/i.test(s))return 'Ese dorsal ya está ocupado por otro Tanner activo en la categoría seleccionada.';const map={'Not authorized':'No tienes permiso para editar expedientes.','Player not found':'No encontramos ese Tanner.','Valid birth date required':'La fecha de nacimiento no es válida.','Invalid dominant foot':'Selecciona una pierna válida.','Invalid phone number':'Revisa el formato del teléfono.','Mexico phone must have exactly 10 digits':'Para México usa exactamente 10 dígitos.','Guardian phone required':'Captura un teléfono válido para el tutor.','Invalid guardian email':'El correo del tutor no es válido.','Effective date cannot precede current enrollment start':'La fecha del cambio no puede ser anterior al inicio de la categoría actual.','Only withdrawn players can be reactivated':'Este Tanner ya está activo.','Only withdrawn or inactive players can be reactivated':'Este Tanner ya está activo.','Only active players can be withdrawn':'Este Tanner ya está de baja.','Reactivation date required':'Indica la fecha de alta.','Withdrawal date required':'Indica la fecha de baja.','Withdrawal reason required':'Escribe el motivo de la baja.'};return map[s]||s;}
async function boot(){const {data:{session}}=await supabase.auth.getSession();if(!session){location.href='/v2';return;}const rows=await rpc('v2_my_context');if(!rows?.length){$('deniedText').textContent='Tu cuenta no está vinculada a un club.';show('deniedView');return;}ctx=rows[0];const mods=await rpc('v2_my_modules',{organization_id:ctx.organization_id}),mod=mods.find(m=>m.module_code==='players');if(!mod?.enabled||!mod?.can_read){$('deniedText').textContent='Tu rol no tiene acceso a Jugadores.';show('deniedView');return;}canWrite=!!mod.can_write;
  // Evaluar (11/11/2026): el servidor deja evaluar a quien escribe Jugadores O
  // pasa lista (o1). La pantalla sólo miraba Jugadores, así que un Formador
  // —que lo tiene en lectura— veía "te faltan 12" y no tenía botón para evaluar.
  puedeEvaluar=canWrite||!!mods.find(m=>m.module_code==='attendance')?.can_write;
  // Jugadores no pasa por bootstrapProtectedShell (arranca solo), así que el
  // sistema global de recientes de shell.js no llega aquí — se conecta directo.
  conectaBusquedaReciente($('search'),{org:ctx.organization_id,usuario:ctx.user_id});
  const statusMod=mods.find(m=>m.module_code==='jugadores_estado');canStatus=!!(statusMod?.enabled&&statusMod?.can_write);
  $('orgName').textContent=ctx.organization_name||'';$('roleBadge').textContent=ctx.is_owner?'Propietario':ctx.role;players=await rpc('v2_players',{organization_id:ctx.organization_id,status_filter:null})||[];renderFiltros();renderList();sinNum=montaSinNumero({contenedor:$('sinNumero'),rpc,organizationId:ctx.organization_id,jugadores:()=>players,puedeEscribir:canWrite,alTerminar:()=>loadPlayers()});uniformes=montaUniformes({contenedor:$('uniformes'),rpc,organizationId:ctx.organization_id,jugadores:()=>players,puedeEscribir:canWrite,club:ctx.organization_name||'el club'});signPlayerPhotos(players).then(()=>{renderList();sinNum?.refresca();uniformes?.refresca();pintaTarjetas();});pintaTarjetas();
  // Importar la lista de Excel: quien puede dar de alta jugadores.
  $('importRoster')?.classList.toggle('hidden',!canWrite);
  const canExport=ctx.is_owner||ctx.role==='Presidencia';const exportBtn=$('exportRoster');if(exportBtn){exportBtn.classList.toggle('hidden',!canExport);exportBtn.addEventListener('click',exportRosterCsv);}
  loadBajasPendientes();
  loadCobertura();
  show('view');
  // ?ver=evaluacion (acción rápida "Evaluar Tanners"): abre en los que faltan.
  if(new URLSearchParams(location.search).get('ver')==='evaluacion'){facet='evaluacion';fStat='porevaluar';renderFiltros();}
  // ?ver=cobro (Primeros pasos, h141): abre directo en "Cobro por revisar".
  if(new URLSearchParams(location.search).get('ver')==='cobro'){facet='expediente';fStat='review';renderFiltros();renderList();}}
async function loadPlayers(){players=await rpc('v2_players',{organization_id:ctx.organization_id,status_filter:null})||[];renderFiltros();renderList();sinNum?.refresca();uniformes?.refresca();signPlayerPhotos(players).then(()=>{renderList();sinNum?.refresca();uniformes?.refresca();pintaTarjetas();});pintaTarjetas();}

// === Bajas reportadas desde la lista de asistencia ===
// El profe que toma lista es quien se entera de que un niño ya no viene, pero no
// tiene permiso de alta y baja. Su reporte aterriza aquí, que es donde sí se ejecuta.
let bajasPend=[];
async function loadBajasPendientes(){
  const box=$('bajasPendientes');if(!box)return;
  if(!canStatus){box.classList.add('hidden');return;}
  try{bajasPend=await rpc('v2_withdrawal_requests',{organization_id:ctx.organization_id})||[];}
  catch{bajasPend=[];}
  renderBajasPendientes();
  loadStaleActivos();
}
// === Posibles bajas por inasistencia (TC-001: "2 meses consecutivos sin
// asistir... podrá considerarse dado de baja") ===
// Antes nadie los detectaba si el profe no se daba cuenta solo. Un clic los
// manda a la misma cola de arriba (v2_request_player_withdrawal) para que
// Administración decida — no se da de baja solo.
let staleActivos=[];
async function loadStaleActivos(){
  const box=$('staleActivos');if(!box)return;
  if(!canStatus){box.classList.add('hidden');return;}
  try{staleActivos=await rpc('v2_stale_active_players',{organization_id:ctx.organization_id,days:60})||[];}
  catch{staleActivos=[];}
  renderStaleActivos();
}
function renderStaleActivos(){
  const box=$('staleActivos');if(!box)return;
  if(!staleActivos.length){box.classList.add('hidden');box.innerHTML='';pintaTarjetas();return;}
  const n=staleActivos.length;
  box.innerHTML=`<div class="bajas-head"><span class="eyebrow">SIN ASISTIR 2 MESES O MÁS</span>`+
    `<strong>${n} Tanner${n>1?'s':''} activo${n>1?'s':''} sin venir, y nadie lo reportó</strong>`+
    `<small>Siguen activos y cobrándose. Nómina según el reglamento (TC-001): a los 2 meses sin asistir, sin acuerdo, se puede considerar baja.</small></div>`+
    `<div class="bajas-list">${staleActivos.map(r=>`<article class="bajas-row"><div><strong>${esc(r.name||'Tanner')}</strong>`+
      `<small>${esc([r.code,r.categoryName].filter(Boolean).join(' · '))}</small>`+
      `<em>${r.lastSeen?`Última vez hace ${esc(r.daysSince)} días`:`Nunca registró asistencia · ${esc(r.daysSince)} días de inscrito`}</em></div>`+
      `<div class="bajas-actions"><button type="button" class="primary mini" data-baja-ver="${esc(r.playerId)}">Revisar expediente</button>`+
      `<button type="button" class="secondary mini" data-stale-reportar="${esc(r.playerId)}" data-stale-dias="${esc(r.daysSince)}">Reportar como posible baja</button></div></article>`).join('')}</div>`;
  box.classList.remove('hidden');pintaTarjetas();
}
async function reportarStale(playerId,dias){
  try{
    await rpc('v2_request_player_withdrawal',{organization_id:ctx.organization_id,player_id:playerId,reason:`Detectado automático: ${dias} días sin asistir.`});
    staleActivos=staleActivos.filter(r=>r.playerId!==playerId);renderStaleActivos();
    await loadBajasPendientesListaSolamente();
    msg('Reportado. Ya aparece en "Reportados desde la lista" para decidir la baja.','success');
  }catch(err){msg(friendly(err));}
}
async function loadBajasPendientesListaSolamente(){
  try{bajasPend=await rpc('v2_withdrawal_requests',{organization_id:ctx.organization_id})||[];}catch{bajasPend=[];}
  renderBajasPendientes();
}
function renderBajasPendientes(){
  const box=$('bajasPendientes');if(!box)return;
  if(!bajasPend.length){box.classList.add('hidden');box.innerHTML='';pintaTarjetas();return;}
  const n=bajasPend.length;
  box.innerHTML=`<div class="bajas-head"><span class="eyebrow">REPORTADOS DESDE LA LISTA</span>`+
    `<strong>${n} Tanner${n>1?'s':''} que quizá ya no viene${n>1?'n':''}</strong>`+
    `<small>Nadie los dio de baja todavía: siguen cobrándose y apareciendo al tomar lista.</small></div>`+
    `<div class="bajas-list">${bajasPend.map(r=>`<article class="bajas-row"><div><strong>${esc(r.player_name||'Tanner')}</strong>`+
      `<small>${esc([r.player_code,r.category_name].filter(Boolean).join(' · '))}</small>`+
      `<em>“${esc(r.reason||'')}”</em>`+
      `<small class="bajas-meta">Reportó ${esc(r.requested_by||'staff')} · ${esc(fechaCorta(r.requested_at))}</small></div>`+
      `<div class="bajas-actions"><button type="button" class="primary mini" data-baja-ver="${esc(r.player_id)}">Revisar expediente</button>`+
      `<button type="button" class="secondary mini" data-baja-descartar="${esc(r.request_id)}">Sí viene</button></div></article>`).join('')}</div>`;
  box.classList.remove('hidden');pintaTarjetas();
}
/* Tablero de la plantilla (23/12/2026): sin venir, reportados y posición como
   tarjetas con las caras de quienes faltan; uniformes y números las pintan
   sus módulos. Las listas largas quedan plegadas debajo y se abren al tocar. */
function pintaTarjetas(){
  estilosTablero();
  const porId=new Map((players||[]).map(p=>[String(p.id),p]));
  const cara=(id,nombre)=>porId.get(String(id))||{name:nombre};
  const ts=$('tarjetaStale');
  if(ts){const n=staleActivos.length;ts.hidden=!n;
    ts.innerHTML=n?tarjeta({id:'verStale',eyebrow:'Sin venir 2 meses o más',grande:`${n} Tanner${n>1?'s':''} sin venir`,sub:'Siguen activos y cobrándose. Nadie lo reportó.',tono:'rojo',accion:'Revisar',jugadores:staleActivos.map(r=>cara(r.playerId,r.name))}):'';}
  const tr=$('tarjetaReportados');
  if(tr){const n=bajasPend.length;tr.hidden=!n;
    tr.innerHTML=n?tarjeta({id:'verReportados',eyebrow:'Reportados desde la lista',grande:`${n} quizá ya no viene${n>1?'n':''}`,sub:'Siguen cobrándose hasta que se decida.',tono:'rojo',accion:'Decidir',jugadores:bajasPend.map(r=>cara(r.player_id,r.player_name))}):'';}
  const tp=$('tarjetaPosicion');
  if(tp){const act=(players||[]).filter(p=>p.status_value==='active'),sin=act.filter(p=>grupoPos(p)==='none'),porteros=act.filter(p=>grupoPos(p)==='Portero').length;
    tp.hidden=!act.length||!canWrite;
    tp.innerHTML=tp.hidden?'':tarjeta({id:'verPosicion',eyebrow:'Posición',grande:sin.length?`${sin.length} sin posición`:'Todos con posición',
      sub:`${porteros} portero${porteros===1?'':'s'} · ${act.length-sin.length} de ${act.length} con posición`,pct:((act.length-sin.length)/act.length)*100,tono:'oro',accion:'Completar',jugadores:sin,completa:!sin.length,
      etiqueta:sin.length?'':`Posición: todos con posición, ${porteros} porteros`});}
}
function abrePlegado(id){const box=$(id);if(!box)return;const abierto=box.classList.toggle('plegado')===false;if(abierto)box.scrollIntoView({behavior:'smooth',block:'start'});}
document.addEventListener('click',e=>{
  if(e.target.closest?.('#verStale')){abrePlegado('staleActivos');return;}
  if(e.target.closest?.('#verReportados')){abrePlegado('bajasPendientes');return;}
  if(e.target.closest?.('#verPosicion')){fPos='none';fStat='active';facet='menu';renderFiltros();renderList();$('playerList')?.scrollIntoView({behavior:'smooth',block:'start'});}
});
function fechaCorta(v){if(!v)return '';try{return new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short'}).format(new Date(v));}catch{return '';}}
async function descartarBaja(id){
  try{await rpc('v2_dismiss_withdrawal_request',{organization_id:ctx.organization_id,request_id:id,note:null});
    bajasPend=bajasPend.filter(r=>r.request_id!==id);renderBajasPendientes();
    msg('Reporte descartado. El Tanner se queda en la plantilla.','success');
  }catch(err){msg(friendly(err));}
}
document.addEventListener('click',e=>{
  const ver=e.target.closest?.('[data-baja-ver]');
  if(ver){location.href=pantallaDelTanner(ver.dataset.bajaVer);return;}
  const quitar=e.target.closest?.('[data-baja-descartar]');
  if(quitar){descartarBaja(quitar.dataset.bajaDescartar);return;}
  const stale=e.target.closest?.('[data-stale-reportar]');
  if(stale){reportarStale(stale.dataset.staleReportar,stale.dataset.staleDias);return;}
});

// === Filtros de expediente (solo Presidencia y Operaciones) ===
// Viven detrás de jugadores_estado: Formadores tiene Jugadores en solo lectura
// y no ese permiso, así que ni los filtros ni los conteos le aparecen.
const FILTROS=[
  {key:'nodocs',  label:'Sin documentos', tono:'danger', test:p=>Number(p.docs_missing||0)>0},
  {key:'beca',    label:'Becados',        tono:'',       test:p=>Boolean(p.benefit_active)},
  {key:'nocorreo',label:'Sin correo',     tono:'danger', test:p=>!p.has_guardian_email},
  {key:'nofoto',  label:'Sin foto',       tono:'',       test:p=>!p.photo_path},
  {key:'noconsent',label:'Consentimiento pendiente',tono:'danger',test:p=>!p.data_consent},
  // El permiso de imagen tenía UN chip para dos situaciones opuestas. Medido el
  // 23 de septiembre: 3 familias dijeron que no y 55 nunca fueron preguntadas.
  // Las dos prohíben publicar, pero al que dijo que no no se le vuelve a
  // preguntar y a los 55 hay que pedirles la firma. Con un solo chip el club no
  // podía ver esa diferencia, y son 55 permisos sobre la mesa.
  {key:'noautoriza',label:'No autoriza fotos', tono:'danger',imagen:true,test:p=>estadoDeImagen(p).clave==='no_autoriza'},
  {key:'sinfirma',  label:'Sin permiso de fotos',  tono:'warn',  imagen:true,test:p=>estadoDeImagen(p).clave==='sin_preguntar'}
];
// Desglose de becas: para dar seguimiento no basta saber que hay 20 becados,
// hay que poder ver de golpe cuántas son totales y cuántas las paga alguien más.
const BECAS=[
  {key:'scholarship_full',   label:'Beca total'},
  {key:'scholarship_partial',label:'Beca parcial'},
  {key:'sponsor_funded',     label:'Paga un patrocinador'},
  {key:'sibling_discount',   label:'Descuento por hermanos'}
];
function pasaEstado(p){
  const activo=p.status_value==='active';
  if(fStat==='active')return activo;
  if(fStat==='withdrawn')return !activo;
  if(fStat==='review')return Boolean(p.needs_review)&&activo;
  if(fStat.startsWith('beca:'))return activo&&p.benefit_active&&p.benefit_type===fStat.slice(5);
  const f=FILTROS.find(x=>x.key===fStat);
  if(fStat==='puedesalir')return activo&&puedePublicarse(p);
  if(fStat==='porevaluar')return activo&&porEvaluar.has(String(p.id));
  if(f)return activo&&f.test(p);
  return true;
}
// Los filtros se combinan: "Sin documentos" + "Portero" + "Niñas" da las porteras sin papeles.
function pasaFiltro(p){return pasaEstado(p)&&pasaDemo(p)&&pasaPos(p);}
let fDemo='';
let fPos='';

// === Posición ===
// "Mediocampista" es posición buena (24/12/2026, Presidencia: "la que tiene
// ahorita"); "Medio" y "Volante" son la misma. Lo demás que traía el legacy
// ("Extremo") no se reparte a mano: se junta en "Etiqueta vieja" para que se vea
// cuánto falta por depurar en lugar de esconderlo en una posición inventada.
const POS_CANON=['Portero','Defensa','Mediocampista','Medio defensivo','Medio ofensivo','Delantero'];
const POS_SIN='Por definir';
function grupoPos(p){
  const v=String(p.player_position||'').trim();
  if(!v||v===POS_SIN)return 'none';
  if(v==='Medio'||v==='Volante')return 'Mediocampista';
  if(POS_CANON.includes(v))return v;
  return 'legacy';
}
// Para filtrar bastan cuatro (26/12/2026): los tres tipos de medio van juntos en
// "Medios". La posición guardada de cada Tanner no cambia.
const filtroPos=p=>{const g=grupoPos(p);return g.startsWith('Medio')?'Medio':g;};
const POS_FILTRO=[['Portero','Porteros'],['Defensa','Defensas'],['Medio','Medios'],['Delantero','Delanteros']];
function pasaPos(p){return !fPos||filtroPos(p)===fPos;}
/* Lista estilo Contactos (19/11/2026, Presidencia: "dale con A más B").
   A · Cada Tanner es un renglón: foto chiquita, nombre, número y posición, y
       un punto rojo si le falta algo (documentos, permisos, cobro sin
       configurar), con qué es en la línea de abajo. Las tarjetas con foto
       siguen a un toque ("Tarjetas"), recordado en este teléfono.
   B · Deslizar un renglón a la izquierda enseña Cobrar y WhatsApp, sin abrir
       la ficha. El teléfono del tutor se pide hasta que se toca WhatsApp. */
const VISTA_KEY='tos:jugadores-vista';
function vistaLista(){try{return localStorage.getItem(VISTA_KEY)!=='tarjetas';}catch{return true;}}
function avisosDe(p){
  // Sólo quien ve los filtros de expediente (jugadores_estado); al profe no le toca.
  const a=[];
  // Separación total: el dinero (lo que debe, cobro sin configurar) se ve en
  // Taquilla. Aquí sólo lo del expediente del futbolista.
  if(!canStatus)return a;
  if(Number(p.docs_missing||0)>0)a.push(`Falta${Number(p.docs_missing)===1?'':'n'} ${p.docs_missing} documento${Number(p.docs_missing)===1?'':'s'}`);
  if(!p.data_consent)a.push('Consentimiento pendiente');
  if(estadoDeImagen(p).clave==='sin_preguntar')a.push('Sin permiso de fotos');
  return a;
}
// Posición en placa, como en el FIFA: POR, DEF, MED, DEL.
function posCorta(pos){
  const t=String(pos||'').toLowerCase();
  if(/porter|arquer/.test(t))return 'POR';
  // Antes que "defens": un "Medio defensivo" es medio, no defensa.
  if(/^medi/.test(t))return 'MED';
  if(/lateral/.test(t))return 'LAT';
  if(/defens|central|zaguer/.test(t))return 'DEF';
  if(/extrem/.test(t))return 'EXT';
  if(/medi|volante|contencion|enganche/.test(t))return 'MED';
  if(/delanter|punta|ariete/.test(t))return 'DEL';
  return String(pos||'').slice(0,3).toUpperCase();
}
let deslizado=0,abierto=null;
function cierraDeslizable(){if(abierto){abierto.style.transform='';abierto.parentElement?.classList.remove('abierto');abierto=null;}}
function envuelveDeslizable(b,p){
  const w=document.createElement('div');w.className='jrow-wrap';
  const acc=[];
  // Separación total (19/11/2026): cobrar vive en Taquilla, no en Jugadores.
  acc.push(`<button type="button" class="jrow-acc wa" data-wa="${esc(p.id)}">WhatsApp</button>`);
  w.innerHTML=`<div class="jrow-acciones">${acc.join('')}</div>`;
  w.appendChild(b);
  const ancho=()=>w.querySelector('.jrow-acciones').getBoundingClientRect().width||150;
  let x0=null,y0=0,dx=0,horizontal=null,base=0;
  b.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;x0=e.clientX;y0=e.clientY;dx=0;horizontal=null;base=abierto===b?-ancho():0;if(abierto&&abierto!==b)cierraDeslizable();});
  b.addEventListener('pointermove',e=>{if(x0===null)return;const mx=e.clientX-x0,my=e.clientY-y0;
    if(horizontal===null&&(Math.abs(mx)>8||Math.abs(my)>8))horizontal=Math.abs(mx)>Math.abs(my);
    if(!horizontal)return;dx=mx;const t=Math.max(-ancho(),Math.min(0,base+dx));b.style.transition='none';b.style.transform=`translateX(${t}px)`;});
  const suelta=()=>{if(x0===null)return;x0=null;b.style.transition='';
    if(horizontal){deslizado=Date.now();const t=base+dx;if(t<-ancho()/2){b.style.transform=`translateX(${-ancho()}px)`;abierto=b;w.classList.add('abierto');}else{b.style.transform='';if(abierto===b)abierto=null;w.classList.remove('abierto');}}};
  b.addEventListener('pointerup',suelta);b.addEventListener('pointercancel',suelta);
  return w;
}
document.addEventListener('click',async e=>{
  const wa=e.target.closest?.('[data-wa]');
  if(wa){e.preventDefault();const id=wa.dataset.wa;wa.disabled=true;wa.textContent='Abriendo…';
    try{
      // h96: con el teléfono en la lista, el chat se abre sin pedir la ficha.
      const enLista=players.find(x=>String(x.id)===String(id));
      const r=enLista?.guardian_phone?{player:{firstName:enLista.first_name},guardians:[{phone:enLista.guardian_phone,isPrimary:true}]}:await rpc('v2_player_profile',{organization_id:ctx.organization_id,player_id:id});
      const g=(r?.guardians||[]).find(x=>x.isPrimary)||(r?.guardians||[])[0];
      let tel=String(g?.phone||'').replace(/\D/g,'');if(tel.length===10)tel='52'+tel;
      if(!tel){wa.textContent='Sin teléfono';setTimeout(()=>{wa.textContent='WhatsApp';wa.disabled=false;},1800);return;}
      const nom=r?.player?.firstName||'su Tanner',tutor=String(g?.firstName||'').split(' ')[0];
      const msg=encodeURIComponent(`Hola${tutor?` ${tutor}`:''}, le escribimos de ${nombreDelClub(ctx)} sobre ${nom}.`);
      window.__ultimoWa=`https://wa.me/${tel}?text=${msg}`;location.href=window.__ultimoWa;
    }catch{wa.textContent='No se pudo';}finally{setTimeout(()=>{wa.disabled=false;if(wa.textContent==='Abriendo…')wa.textContent='WhatsApp';},2500);}
    return;}
  if(abierto&&!e.target.closest?.('.jrow-wrap.abierto'))cierraDeslizable();
  const v=e.target.closest?.('[data-vista-jug]');
  if(v){try{localStorage.setItem(VISTA_KEY,v.dataset.vistaJug);}catch{}pintaVistaToggle();renderList();}
});
const ICO_LISTA='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>';
const ICO_TARJETAS='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.8"/><rect x="13" y="4" width="7" height="7" rx="1.8"/><rect x="4" y="13" width="7" height="7" rx="1.8"/><rect x="13" y="13" width="7" height="7" rx="1.8"/></svg>';
function pintaVistaToggle(){
  const t=$('vistaJugadores');if(!t)return;
  const l=vistaLista();
  t.innerHTML=`<button type="button" data-vista-jug="lista" aria-label="Ver en lista" aria-pressed="${l}">${ICO_LISTA}</button><button type="button" data-vista-jug="tarjetas" aria-label="Ver en tarjetas" aria-pressed="${!l}">${ICO_TARJETAS}</button>`;
}
// La lista y el conteo de arriba salen de la misma regla.
function enLista(p){
  const q=$('search').value.trim().toLocaleLowerCase('es-MX');
  return pasaFiltro(p)&&(!fCat||p.category===fCat)&&(!q||`${p.code||''} ${nameOf(p)} ${p.category||''} ${p.player_position||''} ${p.jersey_number||''}`.toLocaleLowerCase('es-MX').includes(q));
}
function renderList(){const rows=players.filter(enLista);renderFilterSummary();pintaVistaToggle();const box=$('playerList');box.innerHTML='';$('empty').classList.toggle('hidden',rows.length>0);const NOTAS={review:{t:'Esto no es documentación faltante.',d:'Son Tanners cuyo <b>cobro</b> quedó sin configurar.'},nodocs:{t:'Expediente incompleto de verdad.',d:'Les falta al menos un documento del checklist: acta, CURP o constancia de estudios.'},beca:{t:'Tanners con beca o apoyo activo.',d:'Alguien más cubre parte o toda su cuota. Revisa que el patrocinio esté configurado.'},nocorreo:{t:'Sin correo de tutor.',d:'Sin correo no se les puede dar acceso al portal de familias ni mandarles su estado de cuenta.'},nofoto:{t:'Sin foto en el expediente.',d:'La foto se usa en la credencial y para pasar lista más rápido.'}};const nota=NOTAS[fStat];if(nota&&rows.length){const motivos=fStat==='review'?[...new Set(rows.map(p=>p.review_reason).filter(Boolean))]:[];const fuentes=fStat==='beca'?[...new Set(rows.map(p=>p.benefit_source).filter(Boolean))]:[];const extra=motivos.length?motivos:fuentes;const el=document.createElement('div');el.className='review-note';el.innerHTML=`<strong>${nota.t}</strong><span>${nota.d}${extra.length?' '+(fStat==='beca'?'Fuentes:':'Motivo'+(extra.length>1?'s':'')+':'):''}</span>`+(extra.length?`<ul>${extra.map(m=>`<li>${esc(m)}</li>`).join('')}</ul>`:'');box.appendChild(el);}const groups={};rows.forEach(p=>{const k=p.category||'Sin categoría';(groups[k]=groups[k]||[]).push(p);});let cats=Object.keys(groups).sort((a,b)=>{const ia=CAT_ORDEN.indexOf(a),ib=CAT_ORDEN.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib)||a.localeCompare(b);});cats.forEach(cat=>{const list=groups[cat].slice().sort((a,b)=>((parseInt(a.jersey_number,10)||999)-(parseInt(b.jersey_number,10)||999))||nameOf(a).localeCompare(nameOf(b)));const sec=document.createElement('section');sec.className='cat-section';const head=document.createElement('div');head.className='cat-head';head.innerHTML=`<h3>${esc(cat)} · ${list.length}</h3><button type="button" class="cat-mas" data-catmas="${esc(cat)}" aria-haspopup="dialog" aria-label="Acciones de ${esc(cat)}"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>`;const grid=document.createElement('div');grid.className=vistaLista()?'jgrid jlista':'jgrid';list.forEach(p=>{const full=nameOf(p)||'Sin nombre',initials=full.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();const b=document.createElement('button');b.type='button';b.dataset.playerId=p.id;b.className=`jcard${p._photoUrl?' has-photo':''}`;const review=p.needs_review;if(review&&p.review_reason)b.title=p.review_reason;if(vistaLista()){const av=avisosDe(p).filter(x=>x!=='Sin permiso de fotos'),edad=ageOf(p.birth_date);b.classList.add('jrow');b.innerHTML=`<span class="jrow-num">${esc(p.jersey_number||'–')}</span><span class="jrow-foto">${p._photoUrl?`<img class="jcard-photo" loading="lazy" decoding="async" alt="" src="${esc(p._photoUrl)}">`:`<span class="jcard-initials">${esc(initials)}</span>`}${marcaDePublicidad(p)}</span><span class="jrow-txt"><span class="jcard-name">${esc(full)}</span><span class="jrow-meta">${p.player_position?`<span class="jrow-pos" title="${esc(p.player_position)}">${esc(posCorta(p.player_position))}</span>`:'<small>Sin posición</small>'}${edad==null?'':`<small>${edad} año${edad===1?'':'s'}</small>`}${av.length?`<small class="falta">${esc(av[0])}${av.length>1?` +${av.length-1}`:''}</small>`:''}</span></span><svg class="jrow-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;b.onclick=e=>{if(Date.now()-deslizado<350){e.preventDefault();return;}abreTarjeta(p);};grid.appendChild(envuelveDeslizable(b,p));return;}b.innerHTML=`${p._photoUrl?`<img class="jcard-photo" loading="lazy" decoding="async" alt="" src="${esc(p._photoUrl)}">`:''}<span class="jcard-num">#${esc(p.jersey_number||'—')}</span>${marcaDePublicidad(p)}${p._photoUrl?'':`<span class="jcard-initials">${esc(initials)}</span>`}<span class="jcard-pie"><span class="jcard-cat">${esc(cat)}</span><span class="jcard-name">${esc(full)}</span></span>`;b.onclick=()=>abreTarjeta(p);grid.appendChild(b);});sec.appendChild(head);sec.appendChild(grid);box.appendChild(sec);});}
const money=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0});
const fechaConAnio=v=>{if(!v)return'';try{return new Intl.DateTimeFormat('es-MX',{dateStyle:'medium'}).format(new Date(v));}catch{return'';}};
const TIPO_BECA={scholarship_full:'Beca total',scholarship_partial:'Beca parcial',
  sponsor_funded:'La paga un patrocinador',sibling_discount:'Descuento por hermanos'};
// La nota que dejó la importación no es un motivo: la escribió el script, no una persona.
const esNotaDelLegacy=n=>!n||/^Imported as legacy context/.test(n);
// === Padrón de becas ===
async function abrirPadronBecas(){
  $('scholarshipModal').classList.remove('hidden');
  $('schBody').innerHTML='<div class="mini-empty">Cargando padrón…</div>';
  let d;
  try{d=await rpc('v2_scholarships',{organization_id:ctx.organization_id});}
  catch(e){$('schBody').innerHTML=`<div class="mini-empty">${esc(friendly(e))}</div>`;return;}
  schRows=d?.rows||[];
  const s=d?.summary||{};
  const tarjeta=(n,l,alerta)=>`<article class="sch-kpi${alerta&&Number(n)>0?' alerta':''}"><strong>${esc(String(n??0))}</strong><span>${esc(l)}</span></article>`;
  $('schSummary').innerHTML=tarjeta(s.total,'Apoyos vivos')+
    tarjeta(s.sinMonto,'Sin monto anotado',true)+
    tarjeta(s.sinDocumentar,'Sin motivo escrito',true)+
    tarjeta(s.bloqueanCobro,'Frenan su mensualidad',true);
  if(!schRows.length){$('schBody').innerHTML='<div class="mini-empty">No hay apoyos activos.</div>';return;}
  const fila=r=>{
    const monto=r.fixedAmount!=null?money.format(Number(r.fixedAmount))
      :r.percentage!=null?`${Number(r.percentage)}%`:'<i class="sch-falta">falta</i>';
    const motivo=esNotaDelLegacy(r.notes)?'<i class="sch-falta">falta</i>':esc(r.notes);
    return `<tr${r.blocksBilling?' class="sch-alerta"':''}>`+
      `<td><b>${esc(r.player)}</b><small>${esc(r.code||'')}${r.category?' · '+esc(r.category):''}</small></td>`+
      `<td>${esc(TIPO_BECA[r.type]||r.type)}${r.legacyLabel?`<small>“${esc(r.legacyLabel)}”</small>`:''}</td>`+
      `<td>${monto}</td>`+
      `<td>${r.monthlyFee!=null?money.format(Number(r.monthlyFee)):'—'}</td>`+
      `<td>${esc(r.fundingSource||'—')}</td>`+
      `<td>${esc(r.startsOn?fechaConAnio(r.startsOn):'—')}</td>`+
      `<td class="sch-motivo">${motivo}</td></tr>`;
  };
  $('schBody').innerHTML=`<table class="sch-table"><thead><tr><th>Tanner</th><th>Tipo</th><th>Apoyo</th>`+
    `<th>Cuota que paga</th><th>Lo cubre</th><th>Desde</th><th>Motivo</th></tr></thead>`+
    `<tbody>${schRows.map(fila).join('')}</tbody></table>`+
    `<p class="sch-pie">La cuota que paga es la que hoy tiene configurada. El sistema no calcula cuánto absorbe el club porque no hay una tarifa de lista por categoría contra la cual comparar.</p>`;
}
let schRows=[];
function exportarBecasCsv(){
  const header=['Tanner','Código','Categoría','Tipo','Apoyo','Cuota que paga','Lo cubre','Desde','Hasta','Motivo'];
  const rows=schRows.map(r=>[r.player,r.code||'',r.category||'',TIPO_BECA[r.type]||r.type,
    r.fixedAmount!=null?r.fixedAmount:(r.percentage!=null?r.percentage+'%':''),
    r.monthlyFee??'',r.fundingSource||'',r.startsOn||'',r.endsOn||'',
    esNotaDelLegacy(r.notes)?'':r.notes]);
  const cell=v=>{const t=String(v??'');return /[",\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;};
  const csv='\ufeff'+[header,...rows].map(r=>r.map(cell).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
  const a=document.createElement('a');a.href=url;a.download=`${ctx?.organization_slug||"club"}-becas-${today()}.csv`;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}

document.querySelector('[data-close-sch]')?.addEventListener('click',()=>$('scholarshipModal').classList.add('hidden'));
$('scholarshipModal')?.addEventListener('click',e=>{if(e.target.id==='scholarshipModal')$('scholarshipModal').classList.add('hidden');});
$('schExport')?.addEventListener('click',exportarBecasCsv);
$('statusFilter').addEventListener('change',loadPlayers);$('search').addEventListener('input',renderList);
if(!pedido)boot().catch(e=>{$('deniedText').textContent=friendly(e);show('deniedView');});


/* La marca en la tarjeta es la POSITIVA, y es a propósito.

   Hoy 58 de 63 Tanners no se pueden publicar. Ponerle candado a 58 tarjetas no
   avisa nada: es tapiz, y a la semana nadie lo ve. Los que SÍ pueden salir son
   5, y ése es el dato que alguien busca cuando va a armar un post.

   El caso contrario —saber por qué uno no se puede— se contesta en su ficha,
   que sí trae las tres respuestas, y en la lista imprimible con nombres. La
   postura por omisión del club es no publicar; la marca verde es la excepción,
   no el permiso. */
function marcaDePublicidad(p){
  // Las TRES respuestas en la tarjeta, cada una con ícono y palabra además del
  // color: quien arma un post revisa un mosaico de caras y no debe adivinar
  // por qué uno no trae marca. Pedido por el club: "si no tienen firmados los
  // consentimientos, que nos avise".
  const e=estadoDeImagen(p);
  // Sello de tarjeta de jugador, no botón de sistema (13/10/2026): cámara y
  // palabras sobre cristal oscuro; el color sólo en el filo.
  return `<span class="jcard-pub img-${esc(e.clave)}" title="${esc(e.etiqueta)}" role="img" aria-label="${esc(e.etiqueta)}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10H4z"/><circle cx="12" cy="13" r="3.2"/>${e.clave==='autoriza'?'':'<path d="M3 3l18 18"/>'}</svg>${esc(e.corto)}</span>`;
}

/* La lista que se le entrega a quien maneja redes.

   Esa persona no tiene —ni debe tener— acceso a Jugadores: ahí hay becas,
   adeudos y teléfonos de los tutores. Lo que sí necesita es un papel con los
   nombres de a quién NO puede subir. Por eso el PDF lleva exactamente cuatro
   columnas y ninguna más: nombre, categoría, situación y si hay foto cargada.

   Va ordenado como se trabaja: primero los que ya dijeron que no (ésos nunca
   cambian) y luego los que faltan de firmar. */
async function exportaNoPublicables(btn){
  const antes=btn.innerHTML;
  btn.disabled=true;btn.innerHTML='<span>Armando el PDF…</span>';
  try{
    const activos=(players||[]).filter(p=>p.status_value==='active');
    const filas=noPublicables(activos);
    if(!filas.length){msg('Ningún Tanner activo queda fuera: todos autorizan su imagen.','success');return;}

    const {jsPDF}=await import('/vendor/jspdf.mjs');
    const doc=new jsPDF({unit:'pt',format:'letter'});
    const ancho=doc.internal.pageSize.getWidth();
    const alto=doc.internal.pageSize.getHeight();
    const margen=40;
    let y=margen;
    const hoyLargo=new Intl.DateTimeFormat('es-MX',{dateStyle:'long'}).format(new Date());
    const cuenta=cuentaDeImagen(activos);

    function filaCabecera(){
      doc.setFillColor(238,242,241);doc.rect(margen,y-9,ancho-margen*2,16,'F');
      doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(60,80,86);
      let x=margen+4;
      for(const c of COLUMNAS_NO_PUBLICABLES){doc.text(c.titulo,x,y+2);x+=c.ancho;}
      y+=18;doc.setTextColor(7,25,30);
    }
    doc.setFont('helvetica','bold');doc.setFontSize(15);doc.setTextColor(7,25,30);
    doc.text('Tanners que NO pueden salir en publicidad',margen,y);y+=17;
    doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(100,118,123);
    doc.text(`${ctx.organization_name||''} · ${hoyLargo}`,margen,y);y+=12;
    doc.text(`${cuenta.noPublicables} de ${cuenta.total} Tanners activos. Sólo ${cuenta.autoriza} tiene${cuenta.autoriza===1?'':'n'} autorización.`,margen,y);y+=12;
    doc.setTextColor(163,41,32);
    doc.setFont('helvetica','bold');
    doc.text('Antes de publicar una foto, revisa esta lista. Si el nombre está aquí, no se sube.',margen,y);y+=15;
    doc.setFont('helvetica','normal');doc.setTextColor(7,25,30);
    filaCabecera();

    doc.setFontSize(8.5);
    let rayado=false;
    for(const p of filas){
      if(y+15>alto-margen-30){doc.addPage();y=margen;filaCabecera();doc.setFontSize(8.5);}
      const r=filaDeNoPublicable(p);
      if(rayado){doc.setFillColor(249,251,250);doc.rect(margen,y-9,ancho-margen*2,14,'F');}
      rayado=!rayado;
      let x=margen+4;
      for(const c of COLUMNAS_NO_PUBLICABLES){
        doc.setFont('helvetica',c.clave==='name'?'bold':'normal');
        doc.text(doc.splitTextToSize(String(r[c.clave]??'—'),c.ancho-8)[0]||'',x,y);
        x+=c.ancho;
      }
      y+=14;
    }

    if(y+40>alto-margen){doc.addPage();y=margen;}
    y+=8;doc.setDrawColor(220,229,227);doc.line(margen,y,ancho-margen,y);y+=15;
    doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(100,118,123);
    // La diferencia que este papel tiene que dejar clara: una mitad ya no se
    // toca y la otra es trabajo del club.
    doc.text(`${cuenta.no_autoriza} ya dijeron que no: no se les vuelve a preguntar. `+
      `${cuenta.sin_preguntar} nunca fueron preguntados: hasta que firmen, tampoco se publican.`,
      margen,y,{maxWidth:ancho-margen*2});
    doc.save(nombreDeArchivoNoPublicables(today()));
    msg(`Listo: ${filas.length} Tanners en la lista.`,'success');
  }catch(e){
    msg(`No se pudo armar el PDF: ${e?.message||e}`);
  }finally{
    btn.disabled=false;btn.innerHTML=antes;
  }
}

// === Miniaturas en la lista (la foto completa se reserva para la ficha) ===
async function signPlayerPhotos(list){
  try{
    const byBucket={};
    (list||[]).forEach(p=>{const path=p&&p.photo_thumb_path;if(path){const b=p.photo_bucket||'tanneros-private';(byBucket[b]=byBucket[b]||[]).push(path);}});
    for(const b of Object.keys(byBucket)){
      const map=await getSignedPhotoUrls(supabase,b,byBucket[b]);
      (list||[]).forEach(p=>{const path=p&&p.photo_thumb_path;if(path&&(p.photo_bucket||'tanneros-private')===b&&map[path])p._photoUrl=map[path];});
    }
  }catch(e){}
}


// === Filtros (rediseño 26/12/2026) ===
// Presidencia: "cómo mejoramos esos filtros, estilo Apple". Eran 17 botones
// iguales en siete renglones antes del primer Tanner, y "Cancha" repetía las
// posiciones. Lo de diario (categoría y posición) queda a la vista en dos
// renglones que no se mueven; lo demás vive en una hoja con "Filtros".
let fCat='';
let facet='menu';
// Categorías 2026-27 (12/10/2026). Mini Baby y T8 al final: sólo las traen jugadores inactivos.
const CAT_ORDEN=['Baby Tanner','T6','T10','T12','Mini Baby Tanner','T8'];
const FACETAS=[
  {key:'expediente',label:'Papeles pendientes', gate:true},
  // Sin `gate`: quien arma las redes del club necesita saber a quién puede
  // subir, y eso no expone ni dinero ni teléfonos.
  {key:'imagen',    label:'Permiso de fotos'},
  {key:'becas',     label:'Becas y apoyos', gate:true},
  // Sin `gate`: es la que el profe también ve. Si el contador de evaluaciones
  // viviera detrás del permiso de Presidencia, la persona que tiene que evaluar
  // nunca se enteraría de que le falta.
  {key:'evaluacion',label:'Evaluaciones'},
  {key:'perfil',    label:'Edad, niños y niñas'}
];

/* ===== Quién evalúa a quién, y cuántos le faltan =====

   Medido el 23 de septiembre: 8 de 63 Tanners evaluados alguna vez, y las 15
   evaluaciones que existen las firmó la misma persona. El permiso ya se
   desbloqueó (O1), pero un permiso no hace que alguien evalúe: lo que mueve el
   número es ver el cero con el nombre del responsable al lado.

   La ventana es móvil —"cuánto hace que nadie ve a este niño"— y no un
   trimestre fijo del calendario. Con trimestres, un profe que entra en febrero
   llega tarde al primer corte sin haber hecho nada mal. */
let cobertura=null;
// Se arma una vez al cargar, no en cada fila: el filtro corre por cada Tanner
// de la lista y rehacerlo ahí lo volvía cuadrático sin necesidad.
let porEvaluar=new Set();
// Presidencia (11/11/2026): "tenemos que evaluar a los jugadores cada tres meses".
const MESES_EVALUACION=3;
const fechaEval=s=>new Intl.DateTimeFormat('es-MX',{timeZone:'UTC',day:'numeric',month:'short'}).format(new Date(`${s}T12:00:00Z`)).replace('.','');

async function loadCobertura(){
  try{ cobertura=await rpc('v2_evaluation_coverage',{organization_id:ctx.organization_id,months:MESES_EVALUACION}); }
  catch(e){ cobertura=null; porEvaluar=new Set(); return; }
  porEvaluar=new Set();
  for(const c of cobertura?.categories||[]) for(const p of c.pending||[]) porEvaluar.add(String(p.playerId));
  renderFiltros();
}

// El conteo de cada corte se calcula SIN ese corte aplicado: si no, al tocar
// "Porteros" todas las demás posiciones se irían a cero y se perdería la referencia.
function chip(activo,dato,label,n,extra=''){
  return `<button type="button" class="fchip${activo?' on':''}${extra.replace('danger','alerta')}" data-filtro="${esc(dato)}"${n?'':' disabled'}>`+
    `<span>${esc(label)}</span><b>${n}</b></button>`;
}
const n0=n=>`<b>${n}</b>`;
// Categoría y posición: siempre a la vista, siempre en el mismo lugar.
function renderRapidos(){
  const box=$('filtrosRapidos');if(!box)return;
  const todos=players||[],base=todos.filter(p=>pasaEstado(p)&&pasaDemo(p)),cat=p=>p.category||'Sin categoría';
  const cats=[...new Set(todos.filter(p=>(fStat==='withdrawn')!==(p.status_value==='active')).map(cat))]
    .sort((a,b)=>{const ia=CAT_ORDEN.indexOf(a),ib=CAT_ORDEN.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib)||a.localeCompare(b);});
  if(fCat&&!cats.includes(fCat))fCat='';
  const scope=base.filter(pasaPos),opc=(on,dato,label,n,aria)=>`<button type="button" data-filtro="${esc(dato)}" aria-pressed="${on}" aria-label="${esc(aria||label)}, ${n}"${n||on?'':' disabled'}>${n0(n)}<span>${esc(label)}</span></button>`;
  const scopePos=base.filter(p=>!fCat||cat(p)===fCat);
  const x=box.querySelector('.fr-cats')?.scrollLeft||0;
  box.innerHTML=(cats.length>1?`<div class="fr-cats" role="group" aria-label="Categoría">${opc(!fCat,'cat:','Todas',scope.length,'Todas las categorías')}${cats.map(c=>opc(fCat===c,'cat:'+c,c.replace(/ Tanner$/,''),scope.filter(p=>cat(p)===c).length,c)).join('')}</div>`:'')+
    `<div class="fr-pos" role="group" aria-label="Posición">${POS_FILTRO.map(([v,l])=>opc(fPos===v,'pos:'+v,l,scopePos.filter(p=>filtroPos(p)===v).length)).join('')}</div>`;
  const nc=box.querySelector('.fr-cats');if(nc)nc.scrollLeft=x;
}
// Primera vista de la hoja: activos o bajas, y a dónde entrar.
function renderFacetTabs(){
  const box=$('facetTabs');if(!box)return;
  const todos=players||[],act=todos.filter(p=>p.status_value==='active'),bajas=todos.length-act.length;
  const papeles=act.filter(p=>p.needs_review||FILTROS.some(f=>f.key!=='beca'&&!f.imagen&&f.test(p))).length;
  const nota={expediente:papeles?`${papeles} con algo pendiente`:'Todo completo',imagen:(n=>n?`${n} sin permiso`:'Todos respondieron')(cuentaDeImagen(act).sin_preguntar),
    becas:`${act.filter(p=>p.benefit_active).length} con apoyo`,evaluacion:porEvaluar.size?`${porEvaluar.size} por evaluar`:'Nadie pendiente',perfil:''};
  const sin=act.filter(p=>grupoPos(p)==='none').length,vieja=act.filter(p=>grupoPos(p)==='legacy').length;
  const seg=(on,d,l,n)=>`<button type="button" data-filtro="${d}" aria-pressed="${on}"${n||on?'':' disabled'}>${l} ${n0(n)}</button>`;
  box.innerHTML=`<div class="fh-seg" role="group" aria-label="Activos o bajas">${seg(fStat!=='withdrawn','stat:active','Activos',act.length)}${seg(fStat==='withdrawn','stat:withdrawn','Bajas',bajas)}</div>`+
    `<div class="fh-lista">${FACETAS.filter(f=>!f.gate||canStatus).map(f=>`<button type="button" class="facet-tab${facet===f.key?' on':''}" data-facet="${f.key}"><span>${esc(f.label)}</span><small>${esc(nota[f.key])}</small><i aria-hidden="true">›</i></button>`).join('')}</div>`+
    (sin||vieja?`<div class="fh-lista">${sin?chip(fPos==='none','pos:none','Sin posición',sin):''}${vieja?chip(fPos==='legacy','pos:legacy','Posición por corregir',vieja):''}</div>`:'');
}
function renderFacetBody(){
  const box=$('facetBody');if(!box)return;
  const activos=(players||[]).filter(p=>p.status_value==='active');
  let html='';

  if(facet==='expediente'){
    const img=cuentaDeImagen(activos);
    html=chip(fStat==='review','stat:review','Cobro por revisar',activos.filter(p=>p.needs_review).length,' danger')+
      FILTROS.filter(f=>f.key!=='beca'&&!f.imagen)
        .map(f=>chip(fStat===f.key,'stat:'+f.key,f.label,activos.filter(f.test).length,f.tono?' '+f.tono:'')).join('');
  }

  if(facet==='imagen'){
    const img=cuentaDeImagen(activos);
    // El aviso va ARRIBA y con número: 53 de 66 sin firmar no es un detalle,
    // es la mayoría del club sin poder salir en ninguna foto.
    const aviso=img.sin_preguntar
      ?`<button type="button" class="fchip img-aviso" data-filtro="stat:sinfirma"><i aria-hidden="true">!</i>`+
        `<span><b>${img.sin_preguntar} de ${img.total} Tanners no tienen permiso de fotos.</b> `+
        `Sus papás no han firmado: hasta que firmen, no salen en publicaciones. Toca para verlos.</span></button>`
      :`<p class="facet-nota">Todos los Tanners activos ya respondieron sobre su imagen.</p>`;
    html=aviso+
      chip(fStat==='puedesalir','stat:puedesalir','Puede salir',img.autoriza,' ok')+
      chip(fStat==='noautoriza','stat:noautoriza','No autoriza fotos',img.no_autoriza,' danger')+
      chip(fStat==='sinfirma','stat:sinfirma','Sin permiso de fotos',img.sin_preguntar,' warn')+
      `<span class="fchip-sep"></span>`+
      `<button type="button" class="fchip fchip-link" data-filtro="pdf:nopublicables">`+
        `<span>No publicables · PDF</span><b>${img.noPublicables}</b></button>`;
  }

  if(facet==='evaluacion'){
    const cats=cobertura?.categories||[];
    if(!cats.length){
      html=`<p class="facet-nota">Cargando el estado de las evaluaciones…</p>`;
    }else{
      const sinResp=cats.filter(c=>!(c.responsables||[]).length&&Number(c.players||0)>0).length;
      html=chip(fStat==='porevaluar','stat:porevaluar','Por evaluar',
        cats.reduce((s,c)=>s+(c.pending||[]).length,0),' danger')+
        `<span class="fchip-sep"></span>`+
        cats.filter(c=>Number(c.players||0)>0).map(c=>{
          const resp=(c.responsables||[]);
          const alDia=Number(c.upToDate||0),total=Number(c.players||0);
          // El nombre del responsable va en el chip, no en una pantalla de
          // configuración. "T8 · 0 de 6 · sin responsable" es una frase que
          // alguien lee y actúa; un número solo se mira.
          return `<button type="button" class="fchip fchip-eval${fCat===c.categoryName?' on':''}${resp.length?'':' alerta'}" data-filtro="evalcat:${esc(c.categoryName)}">`+
            `<span>${esc(c.categoryName)}</span><b>${alDia} de ${total}</b>`+
            `<small>${resp.length?esc(resp.join(' · ')):'sin responsable'}</small></button>`;
        }).join('');
      const avisos=[];
      if(sinResp)avisos.push(`<b>${sinResp} categoría${sinResp===1?'':'s'} sin responsable.</b> Se asigna en Usuarios; sin responsable, nadie se entera de que le toca.`);
      const w=cobertura?.window;
      // h146: dos evaluaciones por temporada (inicial y final), no cada 3 meses.
      if(w)avisos.push(w.abierta?`<b>${esc(w.nombre)} · ${esc(w.season)}</b>: del ${esc(fechaEval(w.desde))} al ${esc(fechaEval(w.hasta))}${w.atrasada?' (ya pasó la fecha: termina a los que faltan)':''}. Al día = evaluado desde el ${esc(fechaEval(w.cuentaDesde))}.`
        :`<b>${esc(w.nombre)} · ${esc(w.season)}</b>: abre el ${esc(fechaEval(w.desde))}. Mientras, nadie está pendiente.`);
      else avisos.push(`Al día = evaluado en los últimos ${cobertura?.months||MESES_EVALUACION} meses (desde el ${esc(String(cobertura?.cutoff||''))}).`);
      html+=`<p class="facet-nota">${avisos.join(' ')}</p>`;
    }
  }

  if(facet==='becas'){
    const conBeca=activos.filter(p=>p.benefit_active);
    html=chip(fStat==='beca','stat:beca','Todos los apoyos',conBeca.length)+
      BECAS.map(b=>chip(fStat==='beca:'+b.key,'stat:beca:'+b.key,b.label,
        conBeca.filter(p=>p.benefit_type===b.key).length)).join('')+
      `<span class="fchip-sep"></span><button type="button" class="fchip fchip-link" data-filtro="ir:padron"><span>Ver el padrón completo</span></button>`;
  }

  box.classList.toggle('is-perfil',facet==='perfil');
  box.innerHTML=facet==='perfil'?'':html;
  $('demographicsPanel').classList.toggle('hidden',facet!=='perfil');
  if(facet==='perfil')renderDemographics();
  if(facet==='expediente'&&!box.querySelector('.fchip:not(:disabled)'))box.insertAdjacentHTML('beforeend','<p class="facet-nota">Todos los papeles están completos.</p>');
  const menu=facet==='menu';
  $('facetTabs').classList.toggle('hidden',!menu);$('fhAtras').classList.toggle('hidden',menu);
  $('fhTitulo').textContent=menu?'Filtros':FACETAS.find(f=>f.key===facet)?.label||'Filtros';
}
// El nombre de la categoría se queda arriba mientras bajas, como en Contactos.
{const barra=document.querySelector('.tos-topbar');if(barra&&'ResizeObserver' in window)new ResizeObserver(()=>document.documentElement.style.setProperty('--tope',`${barra.offsetHeight}px`)).observe(barra);}
/* La hoja: <dialog> del navegador, con su foco y su Escape. */
const hoja=()=>$('filtrosHoja');
function abreFiltros(){facet='menu';renderFiltros();const h=hoja();if(!h.open)h.showModal();h.querySelector('.fh-cuerpo').scrollTop=0;}
$('abreFiltros').addEventListener('click',abreFiltros);
hoja().addEventListener('click',e=>{if(e.target===hoja()||e.target.closest('[data-cierra-filtros]'))hoja().close();
  if(e.target.closest('#fhAtras')){const de=facet;facet='menu';renderFiltros();$('facetTabs').querySelector(`[data-facet="${de}"]`)?.focus();}});
const tanners=n=>`${n} Tanner${n===1?'':'s'}`;
function renderFilterSummary(){
  const box=$('filterSummary');if(!box)return;
  const n=(players||[]).filter(enLista).length,extra=[];
  // Categoría y posición ya se ven marcadas arriba: aquí sólo lo que no se ve.
  if(fStat!=='active'){
    const f=FILTROS.find(x=>x.key===fStat),b=fStat.startsWith('beca:')&&BECAS.find(x=>'beca:'+x.key===fStat);
    extra.push(['stat',fStat==='withdrawn'?'Bajas':fStat==='review'?'Cobro por revisar':fStat==='beca'?'Con apoyo':fStat==='puedesalir'?'Puede salir en fotos':fStat==='porevaluar'?'Por evaluar':b?b.label:f?f.label:fStat]);
  }
  if(fPos==='none'||fPos==='legacy')extra.push(['pos',fPos==='none'?'Sin posición':'Posición por corregir']);
  if(fDemo)extra.push(['demo',fDemo==='sex:M'?'Niños':fDemo==='sex:F'?'Niñas':fDemo==='sex:none'?'Sexo sin dato':fDemo==='age:none'?'Sin fecha':fDemo==='age:15-99'?'15 años o más':fDemo==='age:0-6'?'6 años o menos':`${fDemo.slice(4).replace('-',' a ')} años`]);
  const hay=extra.length||fCat||fPos;
  box.innerHTML=`<span class="fsum-count" role="status">${tanners(n)}</span>`+
    extra.map(([k,l])=>`<button type="button" class="fsum-pill" data-quitar="${k}" aria-label="Quitar ${esc(l)}">${esc(l)}<i aria-hidden="true">×</i></button>`).join('')+
    // Al profe se le dice a cuántos le falta evaluar sin que tenga que buscarlo.
    (!canStatus&&porEvaluar.size&&fStat!=='porevaluar'?`<button type="button" class="fsum-pill aviso" data-filtro="stat:porevaluar">${porEvaluar.size} por evaluar</button>`:'')+
    (fCat||(fPos&&fPos!=='none'&&fPos!=='legacy')||extra.length>1?'<button type="button" class="fsum-clear" data-quitar="todo">Limpiar</button>':'');
  // El buscador de arriba ya encuentra a los activos; en celular éste sólo sale
  // para las bajas, que aquél no busca.
  $('buscaPlantilla').classList.toggle('hace-falta',fStat==='withdrawn'||!!$('search').value);
  const g=$('filtrosN');g.textContent=extra.length||'';g.classList.toggle('hidden',!extra.length);
  $('abreFiltros').setAttribute('aria-label',extra.length?`Filtros, ${extra.length} puesto${extra.length===1?'':'s'}`:'Filtros');
  $('fhVer').textContent=n?`Ver ${tanners(n)}`:'Nadie con ese filtro';$('fhLimpia').classList.toggle('hidden',!hay);
}
function renderFiltros(){
  // Se vuelve a pintar todo: el foco regresa al mismo botón (teclado y lector de pantalla).
  const a=document.activeElement,k=['filtro','facet','demo'].find(x=>a?.dataset?.[x]!==undefined),v=k&&a.dataset[k],caja=a?.closest?.('#filterBar,#filtrosHoja');
  renderRapidos();renderFacetTabs();renderFacetBody();renderFilterSummary();
  if(k&&caja&&!document.contains(a))[...caja.querySelectorAll(`[data-${k}]`)].find(b=>b.dataset[k]===v)?.focus({preventScroll:true});
}
document.addEventListener('click',e=>{
  const tab=e.target.closest?.('.facet-tab');
  if(tab){facet=tab.dataset.facet;renderFiltros();hoja().querySelector('.fh-cuerpo').scrollTop=0;$('fhAtras').focus();return;}
  const fc=e.target.closest?.('#filterBar [data-filtro],#filtrosHoja [data-filtro]');
  if(fc&&!fc.disabled){
    const [tipo,...resto]=fc.dataset.filtro.split(':');
    const val=resto.join(':');
    if(tipo==='ir'){hoja().close();abrirPadronBecas();return;}
    if(tipo==='pdf'){exportaNoPublicables(fc);return;}
    // Un toque en la categoría deja en pantalla justo a quien le falta: el
    // profe abre el primero, evalúa, y el flujo ya lo lleva al siguiente.
    if(tipo==='evalcat'){
      fCat=(val===fCat)?'':val; fStat='porevaluar';
      renderFiltros();renderList();return;
    }
    if(tipo==='cat')fCat=val===fCat?'':val;
    if(tipo==='pos')fPos=(val&&val===fPos)?'':val;
    if(tipo==='stat')fStat=(val&&val===fStat&&val!=='active')?'active':val;
    renderFiltros();renderList();return;
  }
  const quitar=e.target.closest?.('[data-quitar]');
  if(quitar){
    const k=quitar.dataset.quitar;
    if(k==='stat'||k==='todo')fStat='active';
    if(k==='cat'||k==='todo')fCat='';
    if(k==='pos'||k==='todo')fPos='';
    if(k==='demo'||k==='todo')fDemo='';
    renderFiltros();renderList();return;
  }
  const demo=e.target.closest?.('[data-demo]');
  if(demo){const k=demo.dataset.demo||'';fDemo=(k&&k===fDemo)?'':k;renderFiltros();renderList();return;}
  const cm=e.target.closest?.('[data-catmas]');
  if(cm){abreHojaCategoria(cm.dataset.catmas);return;}
  if(e.target.closest?.('[data-cerrar-cathoja]')||e.target.id==='catHojaFondo'){cierraHojaCategoria();return;}
  const cl=e.target.closest?.('.cred-link');
  if(cl){cierraHojaCategoria();const cat=cl.dataset.credcat;descargaCredenciales(players.filter(p=>(p.category||'Sin categoría')===cat&&pasaFiltro(p)),'hoja',cl);return;}
  const fl=e.target.closest?.('.free-link');
  if(fl){cierraHojaCategoria();openFreeNums(fl.dataset.freecat);return;}
});


// === Números libres y ocupados por categoría (sólo para ver) ===
function closeNumPicker(){$('numPicker').classList.add('hidden');}
document.addEventListener('click',e=>{
  if(e.target.closest?.('[data-close-num]')||e.target.id==='numPicker'){closeNumPicker();return;}
});


// === Stats como filtros (estilo legacy) ===
let fStat='active';
function ageOf(birthDate){if(!birthDate)return null;const b=new Date(birthDate+'T00:00:00');if(isNaN(b))return null;const now=new Date();let age=now.getFullYear()-b.getFullYear();const m=now.getMonth()-b.getMonth();if(m<0||(m===0&&now.getDate()<b.getDate()))age--;return age;}
// === Demografía navegable ===
// Cada dato del panel es un botón: al tocarlo, la lista de abajo se queda solo con
// esos Tanners. Antes eran cifras muertas — se veía "4 niñas" sin poder saber quiénes.
const EDADES=[[0,6,'≤6'],[7,8,'7-8'],[9,10,'9-10'],[11,12,'11-12'],[13,14,'13-14'],[15,99,'15+']];
function bucketDe(p){
  const a=ageOf(p.birth_date);
  if(a==null)return 'none';
  const b=EDADES.find(([lo,hi])=>a>=lo&&a<=hi);
  return b?`${b[0]}-${b[1]}`:'none';
}
function pasaDemo(p){
  if(!fDemo)return true;
  if(fDemo==='sex:M')return p.sex==='M';
  if(fDemo==='sex:F')return p.sex==='F';
  if(fDemo==='sex:none')return p.sex!=='M'&&p.sex!=='F';
  if(fDemo.startsWith('age:'))return bucketDe(p)===fDemo.slice(4);
  return true;
}
function renderDemographics(){
  const box=$('demographicsPanel');if(!box)return;
  // El panel se calcula SIN el filtro demográfico: si no, al tocar "Niñas" las
  // barras se recalcularían a 4 de 4 y se perdería la referencia.
  const scope=(players||[]).filter(p=>pasaEstado(p)&&(!fCat||p.category===fCat));
  if(!scope.length){box.classList.add('hidden');box.innerHTML='';return;}
  box.classList.remove('hidden');
  const ninos=scope.filter(p=>p.sex==='M').length,ninas=scope.filter(p=>p.sex==='F').length,sinDato=scope.length-ninos-ninas;
  const porBucket=EDADES.map(([lo,hi,label])=>({key:`${lo}-${hi}`,label,n:scope.filter(p=>bucketDe(p)===`${lo}-${hi}`).length}));
  const sinFecha=scope.filter(p=>bucketDe(p)==='none').length;
  if(sinFecha)porBucket.push({key:'none',label:'Sin fecha',n:sinFecha});
  const maxBucket=Math.max(1,...porBucket.map(b=>b.n));
  const sexBar=(label,n,color,key)=>{
    const pct=scope.length?Math.round(n/scope.length*100):0;
    return `<button type="button" class="demo-sex-row${fDemo===key?' on':''}" data-demo="${key}"${n?'':' disabled'}>`+
      `<span class="demo-sex-top"><span>${label}</span><b>${n} (${pct}%)</b></span>`+
      `<span class="demo-sex-track"><i style="width:${pct}%;background:${color}"></i></span></button>`;
  };
  const ageBars=porBucket.map(b=>`<button type="button" class="demo-age-col${fDemo==='age:'+b.key?' on':''}" data-demo="age:${b.key}"${b.n?'':' disabled'}>`+
    `<span class="demo-age-bar" style="height:${Math.round(b.n/maxBucket*54)+4}px"></span>`+
    `<small>${esc(b.label)}</small><b>${b.n}</b></button>`).join('');
  const limpiar=fDemo?`<button type="button" class="demo-clear" data-demo="">Quitar filtro ×</button>`:'';
  box.innerHTML=`<div class="demo-head"><strong>Demografía · ${scope.length} Tanner${scope.length===1?'':'s'}</strong>`+
    `<span>${fDemo?'Toca de nuevo para quitar el filtro':'Toca cualquier dato para ver quiénes son'}</span>${limpiar}</div>`+
    `<div class="demo-grid"><div class="demo-sex">${sexBar('Niños',ninos,'#087d8e','sex:M')}${sexBar('Niñas',ninas,'#c8ae62','sex:F')}${sinDato?sexBar('Sin dato',sinDato,'#c7cfcd','sex:none'):''}</div>`+
    `<div class="demo-ages"><span class="demo-ages-label">Por edad</span><div class="demo-age-row">${ageBars}</div></div></div>`;
}

function exportRosterCsv(){
  const rows=(players||[]).map(p=>{
    const age=ageOf(p.birth_date);
    const sexLabel=p.sex==='M'?'Niño':p.sex==='F'?'Niña':'';
    const statusLabel=p.status_value==='active'?'Activo':'Baja';
    return [nameOf(p),sexLabel,p.birth_date||'',age??'',p.category||'',statusLabel,p.jersey_number||'',p.code||''];
  });
  const header=['Nombre completo','Sexo','Fecha de nacimiento','Edad','Categoría','Estatus','Dorsal','Código'];
  const csvCell=v=>{const s=String(v??'');return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
  const csv='﻿'+[header,...rows].map(r=>r.map(csvCell).join(',')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=`${ctx?.organization_slug||"club"}-jugadores-${today()}.csv`;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
/* Acciones de la categoría (01/12/2026). Presidencia: "el UX UI de las
   credenciales y los números libres está ogetazo". Antes eran dos ligas de
   texto que con nombres largos ("BABY TANNER · 20") se partían en dos
   renglones. Ahora un "···" abre una hoja estilo Apple con las dos acciones. */
function abreHojaCategoria(cat){
  let h=$('catHoja');
  if(!h){document.body.insertAdjacentHTML('beforeend','<div id="catHojaFondo" class="ficha-hoja-fondo" hidden></div><section id="catHoja" class="ficha-hoja" role="dialog" aria-modal="true" aria-labelledby="catHojaTit" hidden><span class="ficha-hoja-grab" aria-hidden="true"></span><h3 id="catHojaTit" class="cat-hoja-tit"></h3><div id="catHojaBody" class="fm-grupo"></div><button type="button" class="ficha-mas-cerrar" data-cerrar-cathoja>Cerrar</button></section>');h=$('catHoja');}
  const n=players.filter(p=>(p.category||'Sin categoría')===cat&&pasaFiltro(p)).length;
  $('catHojaTit').textContent=cat;
  $('catHojaBody').innerHTML=`<button type="button" class="ficha-mas-item cred-link" data-credcat="${esc(cat)}" data-fm-ico="credencial"><span class="fm-txt">Credenciales<small>${n} Tanner${n===1?'':'s'} · PDF para imprimir, 4 por hoja</small></span></button><button type="button" class="ficha-mas-item free-link" data-freecat="${esc(cat)}" data-fm-ico="dorsal"><span class="fm-txt">Números libres<small>Qué dorsales quedan del 1 al 30</small></span></button>`;
  h.hidden=false;$('catHojaFondo').hidden=false;h.querySelector('.cred-link')?.focus({preventScroll:true});
}
function cierraHojaCategoria(){const h=$('catHoja');if(h)h.hidden=true;const f=$('catHojaFondo');if(f)f.hidden=true;}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('catHoja')&&!$('catHoja').hidden){cierraHojaCategoria();e.stopImmediatePropagation();}},true);
function openFreeNums(cat){
  const modal=$('numPicker'),grid=$('numGrid');if(!modal||!grid){return;}
  const taken={};
  // Presidencia (01/12/2026): "déjalo libre si se fue o fue dado de baja". Sólo
  // aparta número quien sigue en el club; quien está en pausa lo conserva
  // porque va a regresar.
  const seFue=p=>['withdrawn','inactive'].includes(String(p.status_value||p.status||''));
  (players||[]).forEach(p=>{if(p.category===cat&&!seFue(p)){const n=parseInt(p.jersey_number,10);if(!isNaN(n))taken[n]=nameOf(p);}});
  $('numPickerCat').textContent=(cat||'').toUpperCase();
  const libres=Array.from({length:30},(_,i)=>i+1).filter(n=>!taken[n]).length;
  const t=$('numPickerTitle');if(t)t.textContent=`${libres} número${libres===1?'':'s'} libre${libres===1?'':'s'}`;
  let html='';
  for(let n=1;n<=30;n++){const who=taken[n];if(who){const ini=who.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();html+=`<div class="num-cell taken" title="${esc(who)}" aria-label="${n}, ${esc(who)}">${n}<small>${esc(ini)}</small></div>`;}else{html+=`<div class="num-cell free" aria-label="${n}, libre">${n}</div>`;}}
  grid.innerHTML=html;modal.classList.remove('hidden');
}


/* ---------- Credencial Tanner en PDF (01/12/2026, h110) ----------
 * Presidencia: "credenciales digitales de todos los jugadores... más vergas...
 * para descargar en PDF y enseñar con código QR". El QR abre la verificación
 * pública (/credencial/#código): dice si el Tanner está activo, y la foto
 * sólo con permiso de imagen. Sólo los Tanners activos tienen credencial
 * (vale mientras esté activo). Individual: tamaño credencial, frente y
 * reverso. Categoría: hoja carta con 4 por hoja para recortar y doblar. */
async function descargaCredenciales(lista,formato,btn){
  const activos=(lista||[]).filter(p=>String(p.status_value||p.status||'active').toLowerCase()==='active');
  if(!activos.length){msg('Sólo los Tanners activos tienen credencial.');return;}
  const antes=btn?.textContent;if(btn){btn.disabled=true;btn.textContent='Generando…';}
  try{
    const tokens=await rpc('v2_credenciales',{organization_id:ctx.organization_id,players:activos.map(p=>p.id)});
    const [{credencialesPdf,fotoParaPdf},{marcaDelClub}]=await Promise.all([import('/v2/credencial/pdf.js?v=20261201c'),import('/v2/cobro/recibo-pdf.js?v=20261113a')]);
    const marca=await marcaDelClub();if(!marca.nombre)marca.nombre=nombreDelClub(ctx)||ctx.organization_name||'';
    const datos=await Promise.all(activos.map(async p=>({...p,token:tokens?.[p.id]||null,foto:await fotoParaPdf(p._photoUrl)})));
    const {doc,nombre}=await credencialesPdf(datos,{formato,marca});
    doc.save(nombre);
    msg(formato==='individual'?'Credencial lista. Su QR dice si está activo; la foto sólo sale en línea con permiso de imagen.':`${activos.length} credenciales listas: 4 por hoja, para recortar, doblar y enmicar.`,'success');
  }catch(err){
    msg(`No se pudo armar la credencial: ${err?.message||'intenta otra vez.'}`);
  }finally{if(btn){btn.disabled=false;btn.textContent=antes;}}
}

