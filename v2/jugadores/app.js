import { createClient } from '/v2/supabase-client.js';
import { nombreDelClub } from '/v2/club.js';
import { conecta as conectaBusquedaReciente } from '/v2/busquedas-recientes.js';
import { elegirDorsal, tableroDorsales } from '/v2/dorsal.js';
import { montaUniformes } from '/v2/jugadores/uniformes.js';
import { montaSinNumero } from '/v2/jugadores/sin-numero.js';
import { getSignedPhotoUrl, getSignedPhotoUrls } from '/v2/photo-cache.js';
import { TANNER_SCALE, TANNER_DIMENSIONS, EVALUATION_ONBOARDING, guidanceForCategory } from '/v2/evaluation-guidance.js';
import { estadoDeImagen, puedePublicarse, cuentaDeImagen, noPublicables,
         COLUMNAS_NO_PUBLICABLES, filaDeNoPublicable, nombreDeArchivoNoPublicables } from '/v2/permiso-de-imagen.js';
import { relacion, telefonoBonito } from '/v2/contacto.js';
import { abrirCobro, esCuentaCompartida } from '/v2/cobro/hoja.js';
const supabase=createClient('https://pacnegivzgxpanphrnwp.supabase.co','sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',{auth:{persistSession:true,autoRefreshToken:true}});
const $=id=>document.getElementById(id);let sinNum=null,uniformes=null,ctx=null,players=[],categories=[],current=null,canWrite=false,puedeEvaluar=false,canFamily=false,canStatus=false,canMoney=false,puedeMoverIngreso=false,sportsSeq=0;
const FAMILY_FIELDS=['firstName','lastName','birthDate','sex','school','bloodType','allergies','address','emergencyName','emergencyPhone','guardianName','guardianPhone','guardianEmail','guardianRelationship','canPickup','receivesBilling','notes'];
function applyFamilyLock(){FAMILY_FIELDS.forEach(id=>{const el=$(id);if(el)el.disabled=!canFamily;});}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function show(id){['loadingView','deniedView','view'].forEach(v=>$(v)?.classList.toggle('hidden',v!==id));}let msgTimer=0;function msg(t='',type='error'){const e=$('profileMessage');clearTimeout(msgTimer);e.textContent=t;e.dataset.type=type;e.classList.toggle('hidden',!t);
// Los avisos de éxito se van solos (01/12/2026): se quedaban pegados al botón y tapaban el formulario.
if(t&&type==='success')msgTimer=setTimeout(()=>{if(e.textContent===t)e.classList.add('hidden');},6000);}async function rpc(n,p={}){const {data,error}=await supabase.rpc(n,p);if(error)throw error;return data;}
function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}function nameOf(p){return [p.first_name,p.last_name].filter(Boolean).join(' ').trim();}
function setText(id,value){const node=$(id);if(node)node.textContent=value??'—';}
function positionCode(value){const label=String(value||'').toLocaleLowerCase('es-MX');if(/porter/.test(label))return'POR';if(/defen|central|lateral/.test(label))return'DEF';if(/medio|volante|contenci/.test(label))return'MED';if(/delanter|extremo|punta/.test(label))return'DEL';return value?String(value).slice(0,3).toUpperCase():'POS';}
function renderCardIdentity(p){const fullName=[p.firstName,p.lastName].filter(Boolean).join(' ').trim()||'Tanner',foot={right:'Derecha',left:'Izquierda',both:'Ambas',Derecha:'Derecha',Izquierda:'Izquierda',Ambas:'Ambas'}[p.dominantFoot]||p.dominantFoot||'Por definir',status=p.status==='active'?'ACTIVO':'BAJA';setText('cardName',fullName);setText('cardCode',p.code||'Sin código');setText('cardPosition',positionCode(p.position));setText('cardCategory',p.category||'Sin categoría');setText('cardJersey',p.jerseyNumber||'—');setText('cardFoot',`Pierna ${foot}`);setText('cardStatus',status);setText('quickPosition',p.position||'Por definir');setText('quickFoot',foot);setText('quickCategory',p.category||'Sin categoría');setText('quickJersey',p.jerseyNumber||'—');const card=$('tannerCard');if(card){card.dataset.status=p.status||'active';card.setAttribute('aria-label',`Carta deportiva de ${fullName}`);}}
function friendly(e){const s=String(e?.message||e||'Ocurrió un error.');if(/failed to fetch|networkerror|load failed|network request failed/i.test(s))return 'Se cortó la conexión con el servidor. No se guardó ningún cambio: revisa tu internet y vuelve a intentar.';if(/ux_players_active_category_jersey|duplicate key/i.test(s))return 'Ese dorsal ya está ocupado por otro Tanner activo en la categoría seleccionada.';const map={'Not authorized':'No tienes permiso para editar expedientes.','Player not found':'No encontramos ese Tanner.','Valid birth date required':'La fecha de nacimiento no es válida.','Invalid dominant foot':'Selecciona una pierna válida.','Invalid phone number':'Revisa el formato del teléfono.','Mexico phone must have exactly 10 digits':'Para México usa exactamente 10 dígitos.','Guardian phone required':'Captura un teléfono válido para el tutor.','Invalid guardian email':'El correo del tutor no es válido.','Effective date cannot precede current enrollment start':'La fecha del cambio no puede ser anterior al inicio de la categoría actual.','Only withdrawn players can be reactivated':'Este Tanner ya está activo.','Only withdrawn or inactive players can be reactivated':'Este Tanner ya está activo.','Only active players can be withdrawn':'Este Tanner ya está de baja.','Reactivation date required':'Indica la fecha de alta.','Withdrawal date required':'Indica la fecha de baja.','Withdrawal reason required':'Escribe el motivo de la baja.',
  'Financial configuration requires Presidencia or Contabilidad':'Solo Presidencia o Contabilidad pueden configurar patrocinios.',
  'Monthly total must be zero or greater':'La mensualidad debe ser cero o más.',
  'Funding mode must be fixed_amount or percentage':'Indica el monto fijo o el porcentaje que cubre el patrocinador.',
  'Sponsor value must be zero or greater':'Lo que cubre el patrocinador debe ser cero o más.',
  'Sponsor amount cannot exceed monthly total':'Lo que cubre el patrocinador no puede ser más que la mensualidad.',
  'Sponsor percentage cannot exceed 100':'El porcentaje no puede pasar de 100.',
  'Funding source required':'Escribe quién es el patrocinador.',
  'Benefit end cannot precede start':'La fecha de fin no puede ser antes de la de inicio.',
  'Sponsor benefit not found':'No encontramos ese patrocinio.'};return map[s]||s;}
function renderStatusAction(p){const btn=$('toggleStatusBtn'),alt=$('withdrawInactiveBtn');if(!btn)return;if(!canStatus){btn.classList.add('hidden');alt?.classList.add('hidden');return;}btn.classList.remove('hidden');if(p.status!=='active'){btn.textContent='Dar de alta';btn.dataset.action='reactivate';btn.classList.remove('danger-mini');}else{btn.textContent='Dar de baja';btn.dataset.action='withdraw';btn.classList.add('danger-mini');}alt?.classList.toggle('hidden',p.status!=='inactive');}
async function boot(){const {data:{session}}=await supabase.auth.getSession();if(!session){location.href='/v2';return;}const rows=await rpc('v2_my_context');if(!rows?.length){$('deniedText').textContent='Tu cuenta no está vinculada a un club.';show('deniedView');return;}ctx=rows[0];const mods=await rpc('v2_my_modules',{organization_id:ctx.organization_id}),mod=mods.find(m=>m.module_code==='players');if(!mod?.enabled||!mod?.can_read){$('deniedText').textContent='Tu rol no tiene acceso a Jugadores.';show('deniedView');return;}canWrite=!!mod.can_write;
  // Evaluar (11/11/2026): el servidor deja evaluar a quien escribe Jugadores O
  // pasa lista (o1). La pantalla sólo miraba Jugadores, así que un Formador
  // —que lo tiene en lectura— veía "te faltan 12" y no tenía botón para evaluar.
  puedeEvaluar=canWrite||!!mods.find(m=>m.module_code==='attendance')?.can_write;
  // Jugadores no pasa por bootstrapProtectedShell (arranca solo), así que el
  // sistema global de recientes de shell.js no llega aquí — se conecta directo.
  conectaBusquedaReciente($('search'),{org:ctx.organization_id,usuario:ctx.user_id});
  const familyMod=mods.find(m=>m.module_code==='jugadores_familia');canFamily=!!(familyMod?.enabled&&familyMod?.can_write);
  const statusMod=mods.find(m=>m.module_code==='jugadores_estado');canStatus=!!(statusMod?.enabled&&statusMod?.can_write);
  /* Quién puede mover la fecha de ingreso. Se le PREGUNTA a la base en vez de
     deducirlo del nombre del rol: el día que el club cree un rol nuevo con ese
     permiso, la pantalla se entera sola. Si la llamada falla se asume que NO —
     un candado que se abre cuando algo sale mal no es un candado. */
  try{ puedeMoverIngreso=Boolean(await rpc('v2_can_set_joined_at',{organization_id:ctx.organization_id})); }
  catch(e){ puedeMoverIngreso=false; }
  // El estado de cuenta trae saldos, cargos y pagos de la familia. Desde n2
  // el RPC sólo deja pasar a Cobranza o Contabilidad (antes bastaba Jugadores
  // y un profe podía leerlo por la API). Aquí se usa la misma regla, para que
  // la sección de Pagos y el enlace sólo salgan a quien el RPC sí contesta.
  // OJO: v2_my_modules contesta con los códigos internos en inglés
  // (billing = Cobranza, accounting = Contabilidad). Antes aquí se buscaba
  // 'taquilla'/'contabilidad', que esta lista no trae, y el botón "Estado de
  // cuenta" no le salía a nadie.
  const cobrMod=mods.find(m=>m.module_code==='billing'),contaMod=mods.find(m=>m.module_code==='accounting');
  canMoney=!!(cobrMod?.enabled&&cobrMod?.can_read)||!!(contaMod?.enabled&&contaMod?.can_read);
  applyFamilyLock();acotarFechaNacimiento();
  $('orgName').textContent=ctx.organization_name||'';$('roleBadge').textContent=ctx.is_owner?'Propietario':ctx.role;$('saveProfile').disabled=!canWrite;$('categoryDate').value=today();[players,categories]=await Promise.all([rpc('v2_players',{organization_id:ctx.organization_id,status_filter:null}),rpc('v2_player_categories',{organization_id:ctx.organization_id})]);players=players||[];categories=categories||[];renderFiltros();renderCategories();renderList();sinNum=montaSinNumero({contenedor:$('sinNumero'),rpc,organizationId:ctx.organization_id,jugadores:()=>players,puedeEscribir:canWrite,alTerminar:()=>loadPlayers()});uniformes=montaUniformes({contenedor:$('uniformes'),rpc,organizationId:ctx.organization_id,jugadores:()=>players,puedeEscribir:canWrite,club:ctx.organization_name||'el club'});signPlayerPhotos(players).then(()=>renderList());
  // Importar la lista de Excel: quien puede dar de alta jugadores.
  $('importRoster')?.classList.toggle('hidden',!canWrite);
  const canExport=ctx.is_owner||ctx.role==='Presidencia';const exportBtn=$('exportRoster');if(exportBtn){exportBtn.classList.toggle('hidden',!canExport);exportBtn.addEventListener('click',exportRosterCsv);}
  loadBajasPendientes();
  loadCobertura();
  show('view');
  // ?ver=evaluacion (acción rápida "Evaluar Tanners"): abre en los que faltan.
  if(new URLSearchParams(location.search).get('ver')==='evaluacion'){facet='evaluacion';fStat='porevaluar';renderFiltros();}
  // ?ver=cobro (Primeros pasos, h141): abre directo en "Cobro por revisar".
  if(new URLSearchParams(location.search).get('ver')==='cobro'){facet='expediente';fStat='review';renderFiltros();renderList();}
  const requested=new URLSearchParams(location.search).get('player');if(requested&&players.some(p=>p.id===requested))await openProfile(requested);}
function renderCategories(){const s=$('categoryId');s.innerHTML='<option value="">Sin categoría</option>';categories.forEach(c=>{const o=document.createElement('option');o.value=c.id;o.textContent=c.name;s.appendChild(o);});}
async function loadPlayers(){players=await rpc('v2_players',{organization_id:ctx.organization_id,status_filter:null})||[];renderFiltros();renderList();sinNum?.refresca();uniformes?.refresca();signPlayerPhotos(players).then(()=>renderList());}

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
  if(!staleActivos.length){box.classList.add('hidden');box.innerHTML='';return;}
  const n=staleActivos.length;
  box.innerHTML=`<div class="bajas-head"><span class="eyebrow">SIN ASISTIR 2 MESES O MÁS</span>`+
    `<strong>${n} Tanner${n>1?'s':''} activo${n>1?'s':''} sin venir, y nadie lo reportó</strong>`+
    `<small>Siguen activos y cobrándose. Nómina según el reglamento (TC-001): a los 2 meses sin asistir, sin acuerdo, se puede considerar baja.</small></div>`+
    `<div class="bajas-list">${staleActivos.map(r=>`<article class="bajas-row"><div><strong>${esc(r.name||'Tanner')}</strong>`+
      `<small>${esc([r.code,r.categoryName].filter(Boolean).join(' · '))}</small>`+
      `<em>${r.lastSeen?`Última vez hace ${esc(r.daysSince)} días`:`Nunca registró asistencia · ${esc(r.daysSince)} días de inscrito`}</em></div>`+
      `<div class="bajas-actions"><button type="button" class="primary mini" data-baja-ver="${esc(r.playerId)}">Revisar expediente</button>`+
      `<button type="button" class="secondary mini" data-stale-reportar="${esc(r.playerId)}" data-stale-dias="${esc(r.daysSince)}">Reportar como posible baja</button></div></article>`).join('')}</div>`;
  box.classList.remove('hidden');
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
  if(!bajasPend.length){box.classList.add('hidden');box.innerHTML='';return;}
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
  box.classList.remove('hidden');
}
function fechaCorta(v){if(!v)return '';try{return new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short'}).format(new Date(v));}catch{return '';}}
async function descartarBaja(id){
  try{await rpc('v2_dismiss_withdrawal_request',{organization_id:ctx.organization_id,request_id:id,note:null});
    bajasPend=bajasPend.filter(r=>r.request_id!==id);renderBajasPendientes();
    msg('Reporte descartado. El Tanner se queda en la plantilla.','success');
  }catch(err){msg(friendly(err));}
}
document.addEventListener('click',e=>{
  const ver=e.target.closest?.('[data-baja-ver]');
  if(ver){openProfile(ver.dataset.bajaVer);document.getElementById('profilePanel')?.scrollIntoView({behavior:'smooth',block:'start'});return;}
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
// El catálogo real son cinco. Lo que traía el legacy ("Mediocampista", "Volante",
// "Extremo") no se reparte a mano: se junta en "Etiqueta vieja" para que se vea
// cuánto falta por depurar en lugar de esconderlo en una posición inventada.
const POS_CANON=['Portero','Defensa','Medio defensivo','Medio ofensivo','Delantero'];
const POS_SIN='Por definir';
function grupoPos(p){
  const v=String(p.player_position||'').trim();
  if(!v||v===POS_SIN)return 'none';
  if(POS_CANON.includes(v))return v;
  return 'legacy';
}
function pasaPos(p){return !fPos||grupoPos(p)===fPos;}
// === Cotas y listas del expediente ===
// El input nativo de fecha acepta años de hasta seis dígitos (19/08/999999).
// min y max lo acotan a un rango humano y el navegador bloquea el guardado.
function acotarFechaNacimiento(){
  const el=$('birthDate');if(!el)return;
  const hoy=new Date(),iso=d=>d.toISOString().slice(0,10);
  el.max=iso(hoy);
  el.min=iso(new Date(hoy.getFullYear()-100,hoy.getMonth(),hoy.getDate()));
  el.addEventListener('input',pistaEdad);
}
function pistaEdad(){
  const el=$('birthDate'),hint=$('birthHint');if(!el||!hint)return;
  const v=el.value;
  if(!v){hint.textContent='';hint.dataset.tone='';return;}
  const a=ageOf(v);
  if(a==null||a<0||a>100){hint.textContent='Esa fecha no puede ser: revisa el año.';hint.dataset.tone='bad';return;}
  hint.textContent=`${a} año${a===1?'':'s'}`;hint.dataset.tone='';
}
// Un <select> descarta en silencio un valor que no esté entre sus opciones.
// Los expedientes viejos traen posiciones que no están en la lista estándar.
function setSelectValue(id,value){
  const el=$(id);if(!el)return;
  const v=value==null?'':String(value);
  if(v&&![...el.options].some(o=>o.value===v)){
    const o=document.createElement('option');o.value=v;o.textContent=v+' (capturado antes)';el.appendChild(o);
  }
  el.value=v;
}
// === Posición: carrusel en vez de lista ===
// Las cinco que usa el club. Un valor viejo que no esté aquí (24 Tanners quedaron
// como "Mediocampista") NO se descarta: se muestra como chip aparte, marcado, para
// que se vea que hay que actualizarlo en vez de perderlo al guardar.
const POSICIONES=['Portero','Defensa','Medio defensivo','Medio ofensivo','Delantero'];
function setPosicion(value){
  const rail=$('positionRail'),input=$('position');if(!rail||!input)return;
  const v=(value==null?'':String(value)).trim();
  input.value=v;
  const opciones=POSICIONES.slice();
  const heredada=v&&!opciones.includes(v)?v:'';
  rail.innerHTML=[['','Por definir',false],...opciones.map(o=>[o,o,false]),...(heredada?[[heredada,heredada,true]]:[])]
    .map(([val,label,vieja])=>`<button type="button" class="pos-chip${val===v?' on':''}${vieja?' legacy':''}" `+
      `role="radio" aria-checked="${val===v}" data-pos="${esc(val)}"${canWrite?'':' disabled'}>`+
      `${esc(label)}${vieja?'<small>capturado antes</small>':''}</button>`).join('');
  // El carrusel desborda: si el elegido queda fuera de vista, al abrir la ficha
  // parecería que no hay ninguno seleccionado. Pasa siempre con el heredado, que va al final.
  const sel=rail.querySelector('.pos-chip.on');
  if(sel){
    const c=sel.getBoundingClientRect(),r=rail.getBoundingClientRect();
    if(c.left<r.left||c.right>r.right)rail.scrollLeft+=c.left-r.left-12;
  }
}
document.addEventListener('click',e=>{
  const chip=e.target.closest?.('#positionRail .pos-chip');
  if(chip&&!chip.disabled){setPosicion(chip.dataset.pos);}
});
/* Las dos fechas de ingreso: a TannerOS y al club.
 *
 * Ingreso a TannerOS: desde cuándo el club lo tiene en el sistema. Quien llegó
 * por el link de registro trae el día de su formulario; los migrados, el día
 * en que se capturaron en el sistema anterior.
 * Ingreso al club: desde cuándo es Tanner. Los migrados no la traen; la pone
 * Presidencia.
 *
 * Quien no es Presidencia las ve, pero no las mueve: el candado de verdad vive
 * en la base; esto solo evita que alguien teclee algo que le van a ignorar.
 * Debajo va quién las ha cambiado y cuándo. */
const ORIGEN_INGRESO={link:'Llegó por el link de registro',migracion:'Viene de la migración del sistema anterior',alta:'Dado de alta directo en TannerOS'};
const CAMPO_INGRESO={joinedAt:'ingreso al club',registeredAt:'ingreso a TannerOS'};
function fechaDia(v){if(!v)return '—';const [y,m,d]=String(v).slice(0,10).split('-');return `${d}/${m}/${y}`;}
function pintaIngreso(p){
  const pares=[['registeredAt','registeredHint',p.registeredAt],['joinedAt','joinedHint',p.joinedAt]];
  for(const [id,hint,valor] of pares){
    const campo=$(id),pista=$(hint);
    if(!campo)continue;
    campo.value=valor||'';
    campo.max=today();
    // No se puede haber ingresado antes de nacer.
    if(p.birthDate)campo.min=p.birthDate; else campo.removeAttribute('min');
    campo.disabled=!puedeMoverIngreso;
    if(!pista)continue;
    pista.textContent=!puedeMoverIngreso
      ? 'Sólo Presidencia puede cambiarla.'
      : valor ? '' : (id==='joinedAt'?'Sin capturar. Su familia ve "Por registrar".':'Sin capturar.');
  }
  const rastro=$('admissionTrail');
  if(!rastro)return;
  const hist=p.admissionHistory||[];
  const origen=ORIGEN_INGRESO[p.admissionOrigin];
  const lineas=hist.map(h=>{const cuando=new Date(h.at);const f=isNaN(cuando)?'':cuando.toLocaleString('es-MX',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});return `<li><b>${esc(h.by)}</b> cambió ${CAMPO_INGRESO[h.field]||'la fecha'} de ${fechaDia(h.from)} a ${fechaDia(h.to)} <small>${esc(f)}</small></li>`;}).join('');
  /* Trayectoria: un reingreso NO mueve la fecha de ingreso al club —es la
     primera vez que llegó y da su antigüedad—; cada baja y reingreso se
     agrega aquí con fecha, motivo y quién. */
  const idas=p.membershipHistory||[];
  const reingresos=idas.filter(m=>m.kind==='reingreso').length;
  const pasos=[
    ...(p.joinedAt?[`<li><b>Ingresó al club</b> ${fechaDia(p.joinedAt)}</li>`]:[]),
    ...idas.map(m=>`<li><b>${m.kind==='baja'?'Baja':'Reingreso'}</b> ${fechaDia(m.date)}${m.reason?` · ${esc(m.reason)}`:''} <small>por ${esc(m.by)}</small></li>`)
  ].join('');
  const trayectoria=idas.length
    ? `<span class="admission-origin">Trayectoria en el club${reingresos?` · ${reingresos} reingreso${reingresos===1?'':'s'}`:''}</span><ol class="admission-stints">${pasos}</ol>`
    : '';
  rastro.innerHTML=(origen?`<span class="admission-origin">${esc(origen)}</span>`:'')+(lineas?`<ul>${lineas}</ul>`:'<small>Sin cambios registrados en las fechas.</small>')+trayectoria;
  rastro.classList.toggle('hidden',!origen&&!lineas&&!idas.length);
  // Quien la va a mover debe saber que es la PRIMERA llegada.
  const pistaClub=$('joinedHint');
  if(pistaClub&&puedeMoverIngreso&&p.joinedAt&&reingresos)pistaClub.textContent='La primera vez que llegó. Los reingresos no la cambian.';
}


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
function pintaVistaToggle(){
  let t=$('vistaJugadores');
  if(!t){const lista=$('playerList');if(!lista)return;t=document.createElement('div');t.id='vistaJugadores';t.className='vista-jug';t.setAttribute('role','group');t.setAttribute('aria-label','Cómo ver la plantilla');lista.parentElement.insertBefore(t,lista);}
  const l=vistaLista();
  t.innerHTML=`<button type="button" data-vista-jug="lista" aria-pressed="${l}">Lista</button><button type="button" data-vista-jug="tarjetas" aria-pressed="${!l}">Tarjetas</button>`;
}
function renderList(){const q=$('search').value.trim().toLocaleLowerCase('es-MX');const rows=players.filter(p=>{const stOk=pasaFiltro(p);if(!stOk)return false;if(fCat&&p.category!==fCat)return false;if(q&&!`${p.code||''} ${nameOf(p)} ${p.category||''} ${p.player_position||''} ${p.jersey_number||''}`.toLocaleLowerCase('es-MX').includes(q))return false;return true;});pintaVistaToggle();const box=$('playerList');box.innerHTML='';$('empty').classList.toggle('hidden',rows.length>0);const NOTAS={review:{t:'Esto no es documentación faltante.',d:'Son Tanners cuyo <b>cobro</b> quedó sin configurar.'},nodocs:{t:'Expediente incompleto de verdad.',d:'Les falta al menos un documento del checklist: acta, CURP o constancia de estudios.'},beca:{t:'Tanners con beca o apoyo activo.',d:'Alguien más cubre parte o toda su cuota. Revisa que el patrocinio esté configurado.'},nocorreo:{t:'Sin correo de tutor.',d:'Sin correo no se les puede dar acceso al portal de familias ni mandarles su estado de cuenta.'},nofoto:{t:'Sin foto en el expediente.',d:'La foto se usa en la credencial y para pasar lista más rápido.'}};const nota=NOTAS[fStat];if(nota&&rows.length){const motivos=fStat==='review'?[...new Set(rows.map(p=>p.review_reason).filter(Boolean))]:[];const fuentes=fStat==='beca'?[...new Set(rows.map(p=>p.benefit_source).filter(Boolean))]:[];const extra=motivos.length?motivos:fuentes;const el=document.createElement('div');el.className='review-note';el.innerHTML=`<strong>${nota.t}</strong><span>${nota.d}${extra.length?' '+(fStat==='beca'?'Fuentes:':'Motivo'+(extra.length>1?'s':'')+':'):''}</span>`+(extra.length?`<ul>${extra.map(m=>`<li>${esc(m)}</li>`).join('')}</ul>`:'');box.appendChild(el);}const ORDER=['Baby Tanner','Mini Baby Tanner','T8','T10','T12'];const groups={};rows.forEach(p=>{const k=p.category||'Sin categoría';(groups[k]=groups[k]||[]).push(p);});let cats=Object.keys(groups).sort((a,b)=>{const ia=ORDER.indexOf(a),ib=ORDER.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib)||a.localeCompare(b);});cats.forEach(cat=>{const list=groups[cat].slice().sort((a,b)=>((parseInt(a.jersey_number,10)||999)-(parseInt(b.jersey_number,10)||999))||nameOf(a).localeCompare(nameOf(b)));const sec=document.createElement('section');sec.className='cat-section';const head=document.createElement('div');head.className='cat-head';head.innerHTML=`<h3>${esc(cat)} · ${list.length}</h3><button type="button" class="cat-mas" data-catmas="${esc(cat)}" aria-haspopup="dialog" aria-label="Acciones de ${esc(cat)}"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>`;const grid=document.createElement('div');grid.className=vistaLista()?'jgrid jlista':'jgrid';list.forEach(p=>{const full=nameOf(p)||'Sin nombre',initials=full.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();const b=document.createElement('button');b.type='button';b.dataset.playerId=p.id;b.className=`jcard${p._photoUrl?' has-photo':''}${current?.player?.id===p.id?' selected':''}`;const review=p.needs_review;if(review&&p.review_reason)b.title=p.review_reason;if(vistaLista()){const av=avisosDe(p);b.classList.add('jrow');b.innerHTML=`<span class="jrow-num">${esc(p.jersey_number||'–')}</span><span class="jrow-foto">${p._photoUrl?`<img class="jcard-photo" loading="lazy" decoding="async" alt="" src="${esc(p._photoUrl)}">`:`<span class="jcard-initials">${esc(initials)}</span>`}</span><span class="jrow-txt"><span class="jcard-name">${esc(full)}</span><small${av.length?` class="falta"`:''}>${av.length?`${esc(av[0])}${av.length>1?` +${av.length-1}`:''}`:esc(p.player_position||'Por definir')}</small></span>${p.player_position?`<span class="jrow-pos" title="${esc(p.player_position)}">${esc(posCorta(p.player_position))}</span>`:''}${marcaDePublicidad(p)}<svg class="jrow-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;b.onclick=e=>{if(Date.now()-deslizado<350){e.preventDefault();return;}openProfile(p.id);};grid.appendChild(envuelveDeslizable(b,p));return;}b.innerHTML=`${p._photoUrl?`<img class="jcard-photo" loading="lazy" decoding="async" alt="" src="${esc(p._photoUrl)}">`:''}<span class="jcard-cat">${esc(cat)}</span><span class="jcard-num">#${esc(p.jersey_number||'—')}</span>${marcaDePublicidad(p)}${p._photoUrl?'':`<span class="jcard-initials">${esc(initials)}</span>`}<span class="jcard-name">${esc(full)}</span>`;b.onclick=()=>openProfile(p.id);grid.appendChild(b);});sec.appendChild(head);sec.appendChild(grid);box.appendChild(sec);});}
let photoRenderSeq=0;
function legacyPhotoSource(value){const raw=String(value||'').trim();if(/^data:image\//i.test(raw)||/^https?:\/\//i.test(raw))return raw;return null;}
function drawPhoto(box,src,alt){box.innerHTML='';const img=document.createElement('img');img.src=src;img.alt=alt;img.decoding='async';box.appendChild(img);}
async function renderPhoto(p){const seq=++photoRenderSeq,box=$('photoBox'),alt=`Foto de ${p.firstName||'Tanner'}`;box.innerHTML='<span>Sin foto</span>';if(p.photoPath){try{const bucket=p.photoBucket||'tanneros-private';const url=await getSignedPhotoUrl(supabase,bucket,p.photoPath);if(!url)throw new Error('Foto no disponible');if(seq===photoRenderSeq)drawPhoto(box,url,alt);return;}catch{if(seq!==photoRenderSeq)return;}}const legacy=legacyPhotoSource(p.legacyPhotoData);if(legacy){drawPhoto(box,legacy,alt);return;}if(p.legacyPhotoData){box.innerHTML='<span class="previous-photo-note">Foto anterior<small>Vuelve a subirla</small></span>';}else if(p.photoPath){box.innerHTML='<span>Foto protegida</span>';}}
function fill(p,g,enrollment){$('firstName').value=p.firstName||'';$('lastName').value=p.lastName||'';$('birthDate').value=p.birthDate||'';pistaEdad();pintaIngreso(p);setPosicion(p.position);const foot={Derecha:'right',Izquierda:'left',Ambas:'both'}[p.dominantFoot]||p.dominantFoot||'';$('dominantFoot').value=foot;$('sex').value=p.sex||'';$('jerseyNumber').value=p.jerseyNumber||'';$('school').value=p.school||'';setSelectValue('bloodType',p.bloodType);$('allergies').value=p.allergies||'';$('address').value=p.address||'';$('emergencyName').value=p.emergencyContactName||'';$('emergencyPhone').value=p.emergencyContactPhone||'';$('notes').value=p.notes||'';$('categoryId').value=enrollment?.categoryId||'';$('categoryDate').value=today();$('categoryNotes').value='';$('guardianName').value=[g?.firstName,g?.lastName].filter(Boolean).join(' ').trim();$('guardianPhone').value=g?.phone||'';$('guardianEmail').value=g?.email||'';$('guardianRelationship').value=relacion(g?.relationship||g?.relationshipDefault||'');$('canPickup').checked=g?.canPickup??true;$('receivesBilling').checked=g?.receivesBilling??true;}
function renderOtherGuardians(rows,primary){const box=$('otherGuardians'),others=(rows||[]).filter(g=>g.id!==primary?.id);box.innerHTML=others.length?`<strong>Otros contactos vinculados</strong>${others.map(g=>`<span>${esc([g.firstName,g.lastName].filter(Boolean).join(' '))} · ${esc(telefonoBonito(g.phone)||'Sin teléfono')} · ${esc(relacion(g.relationship)||'Contacto')}</span>`).join('')}`:'';}
// La versión del aviso que se está firmando hoy. Tiene que ser la misma que
// muestra el formulario público (public-form.js), o el expediente diría que el
// tutor aceptó un texto distinto del que leyó.
const AVISO_VIGENTE='2026-08-19-v1';
const money=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0});
const fechaConAnio=v=>{if(!v)return'';try{return new Intl.DateTimeFormat('es-MX',{dateStyle:'medium'}).format(new Date(v));}catch{return'';}};

// Los Tanners del legacy firmaron en papel: sin esto se quedarían marcados como
// pendientes para siempre. El botón registra lo que ya existe, no lo inventa,
// por eso pide con qué evidencia y lo manda a la bitácora.
/* El estado de cuenta ya existía en /tanner/ desde hace tiempo, con los
   movimientos, el saldo y el mes a mes. El hueco no era construirlo: era que
   sólo se llegaba desde la lista de cobranza del hub, y quien pregunta "¿qué ha
   pagado este niño?" está parado en su expediente.

   El permiso lo impone el RPC (billing, players o accounting). El enlace se
   esconde para quien no lo tiene: un botón que siempre falla es peor que no
   tenerlo. */
function renderEstadoDeCuenta(p){
  const a=$('verEstadoCuenta');if(!a)return;
  const puede=canMoney;
  a.classList.toggle('hidden',!puede||!p?.id);
  if(puede&&p?.id)a.href=`/tanner/?id=${encodeURIComponent(p.id)}`;
}

/* ===== Pagos dentro de la ficha =====
   "¿Qué ha pagado este niño?" se pregunta con el papá enfrente. La respuesta
   va aquí, a la vista: lo que debe, lo que ha pagado, saldo a favor y sus
   últimos pagos. El historial completo sigue en el estado de cuenta. Sale del
   mismo v2_player_account_statement que Taquilla, así que cuadra igual. */
let pagosSeq=0;
const METODO={cash:'Efectivo',transfer:'Transferencia',card:'Tarjeta',deposit:'Depósito',other:'Otro'};
const fechaPago=d=>d?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric'}).format(new Date(`${String(d).slice(0,10)}T12:00:00`)):'—';
const pesos=v=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(Number(v||0));
async function loadPagos(id){
  const box=$('pagosSnapshot');if(!box)return;
  const seq=++pagosSeq;
  // Separación total (19/11/2026): el estado de cuenta vive en Taquilla
  // (/tanner/?id=). La ficha ya no lo pide ni lo pinta.
  box.classList.add('hidden');box.innerHTML='';return;
  box.classList.remove('hidden');
  box.innerHTML='<div class="pagos-head"><div><div class="eyebrow">PAGOS</div><h3>Lo que ha pagado</h3></div></div><div class="mini-empty">Cargando pagos…</div>';
  let d=null;
  try{d=await rpc('v2_player_account_statement',{organization_id:ctx.organization_id,player_id:id});}
  catch(e){if(seq!==pagosSeq)return;box.innerHTML='<div class="pagos-head"><div><div class="eyebrow">PAGOS</div><h3>Lo que ha pagado</h3></div></div><div class="mini-empty">No pudimos cargar los pagos. Intenta de nuevo.</div>';return;}
  if(seq!==pagosSeq)return;
  // La ficha (ficha.js) arma con esto el resumen de adeudo y pedidos de arriba.
  (window.__tannerAvisos=window.__tannerAvisos||{})['tanner-cuenta']={playerId:id,data:d};document.dispatchEvent(new CustomEvent('tanner-cuenta',{detail:{playerId:id,data:d}}));
  const s=d?.summary||{};
  const pagos=[
    ...(d?.ledger||[]).filter(m=>m.kind==='payment').map(m=>({fecha:m.date,concepto:m.concept||'Pago',monto:Math.abs(Number(m.amount||0)),metodo:m.method})),
    ...(d?.other_payments||[]).map(m=>({fecha:m.date,concepto:m.concept||'Otro pago',monto:Number(m.amount||0),metodo:m.method}))
  ].sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
  const debe=Number(s.balance||0),favor=Number(s.credit_available||0);
  // Sin pastilla de estado (19/11/2026, ficha estilo Apple): en la pantalla
  // Pagos el renglón de la cuenta, justo arriba, ya dice "Atrasado · debe 2
  // meses" con los meses uno por uno. Aquí decía "Por vencer" para el mismo
  // adeudo porque sólo veía la fecha del resumen: una cosa, un lugar.
  const filas=pagos.slice(0,5).map(p=>`<div class="pagos-fila"><span><strong>${esc(p.concepto)}</strong><small>${esc(fechaPago(p.fecha))}${p.metodo?` · ${esc(METODO[p.metodo]||p.metodo)}`:''}</small></span><b>${esc(pesos(p.monto))}</b></div>`).join('');
  box.innerHTML=`<div class="pagos-head"><div><div class="eyebrow">PAGOS</div><h3>Lo que ha pagado</h3></div></div>`+
    `<div class="pagos-kpis"><article><span>Ha pagado</span><strong>${esc(pesos(s.paid_total))}</strong></article><article><span>Debe</span><strong class="${debe>0?'debe':''}">${esc(pesos(debe))}</strong></article><article><span>Saldo a favor</span><strong>${esc(pesos(favor))}</strong></article></div>`+
    (filas?`<div class="pagos-lista">${filas}</div>`:'<div class="mini-empty">Todavía no tiene pagos registrados.</div>')+
    `<a class="secondary mini nav-link pagos-todo" href="/tanner/?id=${encodeURIComponent(id)}">Ver historial completo${pagos.length>5?` (${pagos.length} pagos)`:''}</a>`;
}

function renderPrivacy(p){
  const box=$('privacyBadges');if(!box)return;
  const badge=(ok,siOk,siNo,fecha)=>`<span class="profile-badge ${ok?'ok':'pend'}">${esc(ok?siOk:siNo)}${ok&&fecha?` · ${esc(fechaConAnio(fecha))}`:''}</span>`;
  // La insignia de imagen NO usa `badge`: con dos estados no alcanza. "Dijo que
  // no" y "nunca se le preguntó" se veían idénticas y son trabajos opuestos.
  const img=estadoDeImagen(p);
  const badgeImagen=`<span class="profile-badge img-${esc(img.clave)}" title="${esc(img.queHacer||'')}">`+
    `<i aria-hidden="true">${esc(img.icono)}</i> ${esc(img.etiqueta)}`+
    `${img.clave==='autoriza'&&p.imageConsentAt?` · ${esc(fechaConAnio(p.imageConsentAt))}`:''}</span>`;
  box.innerHTML=
    badge(p.dataConsent,'Datos autorizados','Consentimiento pendiente',p.dataConsentAt)+
    badgeImagen+
    (p.privacyNoticeVersion?`<span class="profile-badge">Aviso ${esc(p.privacyNoticeVersion)}</span>`:'')+
    (canWrite?`<button type="button" class="profile-badge badge-action" id="consentToggle">${p.dataConsent&&p.imageConsent?'Editar permisos':'Registrar permisos'}</button>`:'')+
    `<div id="consentBox" class="consent-box hidden">
      <label class="check"><input type="checkbox" id="cData"${p.dataConsent?' checked':''}> Autoriza el tratamiento de sus datos</label>
      <label class="check"><input type="checkbox" id="cImage"${p.imageConsent?' checked':''}> Autoriza el uso de su imagen en redes y publicidad, y su foto en la verificación de la Credencial Tanner</label>
      <label class="consent-ev">¿Con qué evidencia?<input id="cEvidence" maxlength="160" placeholder="Carta firmada en oficina, WhatsApp del tutor…"></label>
      <small class="consent-note">Queda registrado con tu nombre, la fecha y el aviso ${esc(AVISO_VIGENTE)}. Solo hace falta al autorizar.</small>
      <div class="consent-actions"><button type="button" class="primary mini" id="cSave">Guardar</button><button type="button" class="secondary mini" id="cCancel">Cancelar</button></div>
      <div id="cMsg" class="inline-message hidden"></div>
    </div>`;
  $('consentToggle')?.addEventListener('click',()=>$('consentBox').classList.toggle('hidden'));
  $('cCancel')?.addEventListener('click',()=>$('consentBox').classList.add('hidden'));
  $('cSave')?.addEventListener('click',()=>guardarConsentimiento(p.id));
}
// === Beca y apoyos ===
// Hoy la beca vive escondida en la cuota base: el registro es solo una etiqueta y
// nadie puede responder de cuánto es ni por qué. Esto la saca a la superficie.
const TIPO_BECA={scholarship_full:'Beca total',scholarship_partial:'Beca parcial',
  sponsor_funded:'La paga un patrocinador',sibling_discount:'Descuento por hermanos'};
const TIPOS_EDITABLES=['scholarship_full','scholarship_partial','sibling_discount','sponsor_funded'];
// La nota que dejó la importación no es un motivo: la escribió el script, no una persona.
const esNotaDelLegacy=n=>!n||/^Imported as legacy context/.test(n);
let benefits=[];

// Configurar un patrocinio (sponsor_funded) necesita la mensualidad vigente del
// Tanner (v2_configure_sponsor_funding la usa para fijar cuánto paga cada
// quién). Se pide una sola vez por sesión y se guarda en caché.
let billingFeeCache={};
async function fetchMonthlyFee(playerId){
  if(billingFeeCache[playerId]!=null)return billingFeeCache[playerId];
  try{
    const rows=await rpc('v2_billing_players',{organization_id:ctx.organization_id})||[];
    rows.forEach(p=>{billingFeeCache[p.player_id]=Number(p.base_monthly_fee||0);});
  }catch(e){/* silencioso: se deja en 0 y la persona lo ajusta a mano */}
  return billingFeeCache[playerId]??0;
}

// Solicitudes de beca que mandó la familia desde el portal. Si nadie las ve,
// pedirlas no sirve de nada: aparecen aquí, junto a las becas, que es donde
// Presidencia ya trabaja el tema.
// Mismas 7 modalidades que ve la familia en el Portal (02/12/2026) — para
// que Presidencia vea el nombre, no solo el motivo libre.
const BECA_NOMBRES={'apoyo-de-ingreso':'Apoyo de Ingreso','beca-de-apoyo-familiar':'Beca de Apoyo Familiar',
  'beca-academica':'Beca Académica','beca-deportiva':'Beca Deportiva','beca-tanner':'Beca Tanner',
  'beca-lealtad-tanner':'Beca Lealtad Tanner','curtibrother':'Curtibrother'};
const nombreBeca=slug=>BECA_NOMBRES[slug]||'Beca (solicitud anterior sin modalidad)';
let benefitRequests=[];
async function loadBenefitRequests(playerId){
  const box=$('benefitRequests');
  if(!box)return;
  // El cuerpo técnico no ve dinero: si la RPC dice que no, la caja queda vacía.
  try{benefitRequests=await rpc('v2_benefit_requests',{organization_id:ctx.organization_id,player_id:playerId})||[];}
  catch(e){benefitRequests=[];box.innerHTML='';return;}
  renderBenefitRequests(playerId);
}
function renderBenefitRequests(playerId){
  const box=$('benefitRequests');
  if(!box)return;
  if(!benefitRequests.length){box.innerHTML='';return;}
  // 02/12/2026: ahora puede haber varias solicitudes a la vez (una por
  // modalidad), así que se muestran todas, no solo la pendiente + la última.
  box.innerHTML=benefitRequests.map(r=>{
    const pendiente=r.status==='pending';
    const estado=pendiente?'Pidió':r.status==='approved'?'Aprobada':'No aprobada';
    return `<div class="ben-req" data-state="${esc(r.status)}">
      <div class="ben-req-head"><strong>${esc(estado)} ${esc(nombreBeca(r.programSlug))}</strong><span>${
        esc(fechaCorta(pendiente?r.requestedAt:r.resolvedAt))}${r.guardian?` · ${esc(r.guardian)}`:''}${
        !pendiente&&r.resolvedBy?` · ${esc(r.resolvedBy)}`:''}</span></div>
      <p>${esc(r.reason)}</p>
      ${r.nominationDetail?`<p class="ben-req-nom"><b>Quién la nominó:</b> ${esc(r.nominationDetail)}</p>`:''}
      ${!pendiente&&r.note?`<p>${esc(r.note)}</p>`:''}
      ${pendiente?(canStatus?`<div class="ben-req-actions">
        <input class="ben-req-note" data-note="${esc(r.id)}" maxlength="300" placeholder="Nota para el expediente (opcional)">
        <button type="button" class="secondary mini" data-approve="${esc(r.id)}">Aprobar</button>
        <button type="button" class="secondary mini danger-mini" data-reject="${esc(r.id)}">No aprobar</button>
      </div>`:'<p class="ben-gap">Presidencia la resuelve.</p>'):''}
    </div>`;
  }).join('');
  box.querySelectorAll('[data-approve],[data-reject]').forEach(btn=>btn.addEventListener('click',async()=>{
    const id=btn.dataset.approve||btn.dataset.reject;
    const status=btn.dataset.approve?'approved':'rejected';
    const nota=box.querySelector(`[data-note="${CSS.escape(id)}"]`)?.value.trim()||null;
    box.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{
      await rpc('v2_resolve_benefit_request',{organization_id:ctx.organization_id,request_id:id,status,note:nota});
      await loadBenefitRequests(playerId);
    }catch(e){
      box.querySelectorAll('button').forEach(b=>b.disabled=false);
      const aviso=$('benefitMessage');
      if(aviso){aviso.textContent=friendly(e);aviso.dataset.type='error';aviso.classList.remove('hidden');}
    }
  }));
}

async function loadBenefits(playerId){
  const box=$('benefitsList');
  $('addBenefit')?.classList.toggle('hidden',!canStatus);
  loadBenefitRequests(playerId);
  try{benefits=await rpc('v2_player_benefits',{organization_id:ctx.organization_id,player_id:playerId})||[];}
  catch(e){box.innerHTML=`<div class="mini-empty">${esc(friendly(e))}</div>`;return;}
  renderBenefits(playerId);
  (window.__tannerAvisos=window.__tannerAvisos||{})['tanner-benefits']={playerId,benefits};document.dispatchEvent(new CustomEvent('tanner-benefits',{detail:{playerId,benefits}}));
}
function montoBeca(b){
  if(b.fixedAmount!=null)return money.format(Number(b.fixedAmount));
  if(b.percentage!=null)return `${Number(b.percentage)}%`;
  return null;
}
function renderBenefits(playerId){
  const box=$('benefitsList');
  const vivos=benefits.filter(b=>b.active);
  if(!vivos.length){
    box.innerHTML='<div class="mini-empty">Este Tanner no tiene beca ni apoyo registrado.</div>';
    return;
  }
  box.innerHTML=vivos.map(b=>{
    const monto=montoBeca(b);
    const avisos=[
      b.blocksBilling?'<span class="ben-warn">Falta configurar cuánto cubre el patrocinador: mientras siga así no se le genera su mensualidad. Dale Editar.</span>':'',
      !monto?'<span class="ben-gap">Falta anotar de cuánto es el apoyo.</span>':'',
      esNotaDelLegacy(b.notes)?'<span class="ben-gap">Falta el motivo: lo que dice hoy lo escribió la importación.</span>':''
    ].filter(Boolean).join('');
    const datos=[
      monto&&`<span><b>${esc(monto)}</b> de apoyo</span>`,
      b.sponsorName||b.fundingSource?`<span>Lo cubre ${esc(b.sponsorName||b.fundingSource)}</span>`:'',
      b.startsOn?`<span>Desde ${esc(fechaConAnio(b.startsOn))}</span>`:'',
      b.endsOn?`<span>Hasta ${esc(fechaConAnio(b.endsOn))}</span>`:'',
      b.legacyLabel?`<span class="ben-legacy">Venía como “${esc(b.legacyLabel)}”</span>`:''
    ].filter(Boolean).join('');
    const acciones=canStatus
      ? `<span class="ben-actions"><button type="button" class="secondary mini" data-benedit="${esc(b.id)}">Editar</button>`+
        `<button type="button" class="secondary mini" data-benend="${esc(b.id)}">${b.type==='sponsor_funded'?'Terminar patrocinio':'Terminar'}</button></span>`
      : '';
    return `<article class="ben-row"><div class="ben-head"><strong>${esc(TIPO_BECA[b.type]||b.type)}</strong>${acciones}</div>`+
      (datos?`<div class="ben-facts">${datos}</div>`:'')+
      (esNotaDelLegacy(b.notes)?'':`<p class="ben-note">${esc(b.notes)}</p>`)+
      (avisos?`<div class="ben-avisos">${avisos}</div>`:'')+
      `</article>`;
  }).join('');
  box.querySelectorAll('[data-benedit]').forEach(b=>b.addEventListener('click',()=>formBeca(playerId,b.dataset.benedit)));
  box.querySelectorAll('[data-benend]').forEach(b=>b.addEventListener('click',()=>terminarBeca(playerId,b.dataset.benend)));
}
// El patrocinio (sponsor_funded) usa otra función en el servidor
// (v2_configure_sponsor_funding, la misma que ya usaba Contabilidad) porque
// además de guardar el apoyo, fija la mensualidad del Tanner. Por eso pide un
// campo extra ("Mensualidad") que los otros tipos no necesitan.
function formBeca(playerId,benefitId){
  const b=benefits.find(x=>x.id===benefitId)||{};
  const esPatrocinio=t=>t==='sponsor_funded';
  const box=$('benefitsList');
  const opciones=TIPOS_EDITABLES.map(t=>`<option value="${t}"${b.type===t?' selected':''}>${esc(TIPO_BECA[t])}</option>`).join('');
  const nota=esNotaDelLegacy(b.notes)?'':b.notes;
  const modoInicial=b.percentage!=null?'percentage':'fixed';
  box.insertAdjacentHTML('afterbegin',`<form class="ben-form" id="benForm">
    <label>Tipo de apoyo<select id="benType">${opciones}</select></label>
    <label id="benMonthlyTotalWrap" class="hidden"><span id="benMonthlyTotalLabel">Mensualidad de este Tanner</span><input id="benMonthlyTotal" type="number" min="0" step="1" inputmode="numeric" value=""></label>
    <label class="span-2 ben-mode-row"><span id="benModeLabel">Cómo se calcula</span>
      <span class="ben-mode-toggle">
        <label class="ben-mode-opt"><input type="radio" name="benMode" value="fixed" id="benModeFixed"${modoInicial==='fixed'?' checked':''}> Monto fijo</label>
        <label class="ben-mode-opt"><input type="radio" name="benMode" value="percentage" id="benModePct"${modoInicial==='percentage'?' checked':''}> Porcentaje</label>
      </span>
    </label>
    <label><span id="benValueLabel">Monto mensual</span><input id="benValue" type="number" min="1" step="1" inputmode="numeric" value="${(b.fixedAmount??b.percentage)??''}" required></label>
    <label id="benSourceWrap">¿Quién lo cubre? <span class="tos-user-note" id="benSourceOpt">(opcional)</span><input id="benSource" maxlength="120" value="${esc(b.fundingSource||b.sponsorName||'')}" placeholder="El club, un padrino…"></label>
    <label>Desde<input id="benStart" type="date" value="${esc(b.startsOn||'')}"></label>
    <label>Hasta <span class="tos-user-note">(opcional)</span><input id="benEnd" type="date" value="${esc(b.endsOn||'')}"></label>
    <label class="span-2">Motivo<input id="benNotes" maxlength="300" value="${esc(nota||'')}" placeholder="Por qué se le da y hasta cuándo se revisa" required></label>
    <small class="ben-hint span-2" id="benHintText">Esto documenta el apoyo. No cambia lo que se le cobra: la cuota se ajusta en Contabilidad.</small>
    <div id="benFormError" class="cashier-message hidden span-2"></div>
    <div class="ben-form-actions span-2"><button type="submit" class="primary mini">Guardar apoyo</button>
      <button type="button" class="secondary mini" id="benCancel">Cancelar</button></div>
  </form>`);
  function modoActual(){return $('benModePct').checked?'percentage':'fixed';}
  function pintarModo(tipo){
    const patrocinio=esPatrocinio(tipo),pct=modoActual()==='percentage';
    $('benMonthlyTotalWrap').classList.toggle('hidden',!patrocinio);
    $('benValueLabel').textContent=pct
      ? (patrocinio?'% que cubre el patrocinador':'Porcentaje')
      : (patrocinio?'Monto fijo mensual que cubre el patrocinador':'Monto fijo mensual');
    $('benValue').max=pct?'100':'';
    $('benSourceOpt').textContent=patrocinio?'(requerido)':'(opcional)';
    $('benHintText').textContent=patrocinio
      ? 'Esto sí ajusta lo que se le cobra: fija la mensualidad y separa cuánto paga el patrocinador y cuánto la familia.'
      : 'Esto documenta el apoyo. No cambia lo que se le cobra: la cuota se ajusta con un ajuste en Contabilidad.';
  }
  pintarModo(b.type||'scholarship_full');
  if(esPatrocinio(b.type)){
    fetchMonthlyFee(playerId).then(fee=>{if(!$('benMonthlyTotal').value)$('benMonthlyTotal').value=fee;});
  }
  $('benType').addEventListener('change',async e=>{
    pintarModo(e.target.value);
    if(esPatrocinio(e.target.value)&&!$('benMonthlyTotal').value){
      $('benMonthlyTotal').value=await fetchMonthlyFee(playerId);
    }
  });
  document.querySelectorAll('input[name="benMode"]').forEach(r=>r.addEventListener('change',()=>pintarModo($('benType').value)));
  $('benCancel').addEventListener('click',()=>renderBenefits(playerId));
  $('benForm').addEventListener('submit',async e=>{
    e.preventDefault();
    const box2=$('benefitMessage');box2.classList.add('hidden');
    const err=$('benFormError');err.classList.add('hidden');
    const tipo=$('benType').value,esFijo=modoActual()==='fixed';
    const valor=$('benValue').value?Math.round(Number($('benValue').value)):null;
    if(esPatrocinio(tipo)&&(valor==null||valor<=0)){
      err.textContent='Escribe cuánto cubre el patrocinador (monto o %) antes de guardar.';err.classList.remove('hidden');return;
    }
    if(esPatrocinio(tipo)&&!$('benSource').value.trim()){
      err.textContent='Escribe quién es el patrocinador.';err.classList.remove('hidden');return;
    }
    if(esPatrocinio(tipo)&&!$('benMonthlyTotal').value){
      err.textContent='Escribe la mensualidad de este Tanner.';err.classList.remove('hidden');return;
    }
    const btn=e.target.querySelector('[type="submit"]');btn.disabled=true;
    try{
      if(esPatrocinio(tipo)){
        await rpc('v2_configure_sponsor_funding',{organization_id:ctx.organization_id,player_id:playerId,
          benefit_id:esPatrocinio(b.type)?benefitId||null:null,
          funding_source_name:$('benSource').value.trim(),
          monthly_total:Math.round(Number($('benMonthlyTotal').value||0)),
          funding_mode:esFijo?'fixed_amount':'percentage',
          sponsor_value:valor,
          starts_on:$('benStart').value||null,ends_on:$('benEnd').value||null,
          notes:$('benNotes').value.trim()||null});
        delete billingFeeCache[playerId];
        benefits=await rpc('v2_player_benefits',{organization_id:ctx.organization_id,player_id:playerId})||[];
      }else{
        benefits=await rpc('v2_save_player_benefit',{organization_id:ctx.organization_id,player_id:playerId,
          benefit_id:benefitId||null,benefit_type:tipo,
          fixed_amount:esFijo?valor:null,
          percentage:esFijo?null:valor,
          funding_source:$('benSource').value.trim()||null,
          starts_on:$('benStart').value||null,ends_on:$('benEnd').value||null,
          notes:$('benNotes').value.trim()})||[];
      }
      renderBenefits(playerId);
      await loadPlayers();
      msg('Apoyo registrado. Quedó en la bitácora con tu nombre y la fecha.','success');
    }catch(err2){
      box2.textContent=friendly(err2);box2.dataset.type='error';box2.classList.remove('hidden');
      btn.disabled=false;
    }
  });
}
// Un patrocinio (sponsor_funded) se termina con su propia función: el
// servidor lo rechaza en v2_end_player_benefit. Desde ese momento la familia
// paga la mensualidad completa, y así se le avisa a quien lo termina.
async function terminarBeca(playerId,benefitId){
  const ben=benefits.find(b=>b.id===benefitId);
  const patrocinio=ben?.type==='sponsor_funded';
  const quien=ben?.sponsorName||ben?.fundingSource;
  const motivo=await tosPrompt(patrocinio
    ? {kicker:'PATROCINIO',title:'¿Por qué termina el patrocinio?',
       message:`Desde hoy la familia paga la mensualidad completa${quien?`: ${quien} deja de cubrirla`:''}. El histórico se conserva con fecha y motivo.`,
       placeholder:'Se acabó el convenio, el Tanner se dio de baja…',
       required:true,requiredText:'Escribe por qué termina.',maxlength:200,
       confirmText:'Terminar patrocinio',danger:true}
    : {kicker:'BECAS',title:'¿Por qué termina el apoyo?',
       message:'El histórico se conserva: queda con fecha y motivo.',
       placeholder:'Cambió la situación de la familia, se acabó el patrocinio…',
       required:true,requiredText:'Escribe por qué termina.',maxlength:200,
       confirmText:'Terminar apoyo',danger:true});
  if(motivo===null)return;
  try{
    benefits=await rpc(patrocinio?'v2_end_sponsor_funding':'v2_end_player_benefit',{organization_id:ctx.organization_id,player_id:playerId,
      benefit_id:benefitId,reason:motivo})||[];
    renderBenefits(playerId);
    await loadPlayers();
    msg(patrocinio?'Patrocinio terminado. La familia paga la mensualidad completa.':'Apoyo terminado. El histórico se conserva.','success');
  }catch(err){msg(friendly(err));}
}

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

async function guardarConsentimiento(playerId){
  const btn=$('cSave'),box=$('cMsg');
  box.classList.add('hidden');btn.disabled=true;
  try{
    await rpc('v2_set_player_consent',{organization_id:ctx.organization_id,player_id:playerId,
      data_consent:$('cData').checked,image_consent:$('cImage').checked,
      notice_version:AVISO_VIGENTE,evidence:$('cEvidence').value.trim()||null});
    await loadPlayers();
    await openProfile(playerId);
    msg('Permisos registrados. Quedó en la bitácora con tu nombre y la fecha.','success');
  }catch(err){
    box.textContent=friendly(err);box.dataset.type='error';box.classList.remove('hidden');
    btn.disabled=false;
  }
}
function num(v){if(v==null||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;}
function setCardScore(id,value){const n=num(value);setText(id,n==null?'—':String(n));}
function setCardSports(scores={}){setCardScore('cardTechnique',scores.tecnica);setCardScore('cardGame',scores.inteligencia);setCardScore('cardBody',scores.intensidad);setCardScore('cardMentality',scores.mentalidad);setCardScore('cardValues',scores.valores);}
function setMetric(scoreId,barId,value,max=5,previous=null){const n=num(value),prev=num(previous),ratio=n==null?0:Math.max(0,Math.min(max,n))/max,label=n==null?'Sin evidencia':ratio<=.2?'En formación':ratio<=.4?'Tomando ritmo':ratio<=.6?'En nivel':ratio<=.8?'Sobresale':'Alto nivel',trend=n==null||prev==null?'':n>prev?' ↑':n<prev?' ↓':' →',score=$(scoreId),row=score.closest('.metric-row');score.textContent=n==null?'Sin evidencia':`${n}/${max} · ${label}${trend}`;row.dataset.level=n==null?'empty':ratio<=.4?'support':ratio<=.6?'expected':ratio<=.8?'solid':'standout';$(`${barId}`)?.style.setProperty('width',`${ratio*100}%`);}
function radarPoint(value,angle,max=5){const n=Math.max(0,Math.min(max,num(value)??0))/max,r=105*n,cx=150,cy=135,a=(angle-90)*Math.PI/180;return [cx+r*Math.cos(a),cy+r*Math.sin(a)];}
function setRadar(scores,max=5,previousScores=null){document.querySelectorAll('#sportsRadar line').forEach(line=>{line.setAttribute('x1','150');line.setAttribute('y1','135');});const angles=[0,72,144,216,288],keys=['tecnica','inteligencia','intensidad','mentalidad','valores'],points=keys.map((key,i)=>radarPoint(scores?.[key],angles[i],max)),previousPoints=keys.map((key,i)=>radarPoint(previousScores?.[key],angles[i],max));$('sportsRadarPolygon').setAttribute('points',points.map(p=>p.map(x=>x.toFixed(1)).join(',')).join(' '));$('sportsRadarPrevious').setAttribute('points',previousPoints.map(p=>p.map(x=>x.toFixed(1)).join(',')).join(' '));$('sportsRadarPrevious').classList.toggle('hidden',!previousScores);points.forEach((p,i)=>{const dot=$(`radarPoint${i+1}`);dot.setAttribute('cx',p[0].toFixed(1));dot.setAttribute('cy',p[1].toFixed(1));});}
function evaluationMeta(e){const line=String(e?.notes||'').split('\n')[0],match=line.match(/^\[TC_1\.0\]\s+(\{.*\})$/);if(!match)return null;try{return JSON.parse(match[1]);}catch{return null;}}
function isTcEvaluation(e){const meta=evaluationMeta(e);if(meta?.methodology_version==='TC_1.0')return true;const values=['tecnica','inteligencia','intensidad','mentalidad','valores'].map(k=>num(e?.scores?.[k])).filter(v=>v!=null);return values.length>0&&values.every(v=>v>=1&&v<=5);}
function formatEvalDate(value){if(!value)return'Sin fecha';try{return new Intl.DateTimeFormat('es-MX',{dateStyle:'medium'}).format(new Date(`${value}T12:00:00`));}catch{return value;}}
function renderGoalkeeper(scores){const box=$('goalkeeperMetrics'),g=scores?.goalkeeper||{},items=[['Manos',g.manos],['Colocación',g.colocacion],['Aéreo',g.aereo],['Pies',g.pies],['Mando',g.mando]].filter(([,v])=>num(v)!=null);box.classList.toggle('hidden',!items.length);box.innerHTML=items.length?`<div class="eyebrow">PORTERO</div><div>${items.map(([k,v])=>`<span><b>${esc(k)}</b> ${num(v)}/10</span>`).join('')}</div>`:'';}
function renderSports(data){const summary=data?.summary||{},methodologyEvaluations=(data?.evaluations||[]).filter(isTcEvaluation),latest=methodologyEvaluations[0]||null,s=latest?.scores||{},hasEval=!!latest,hasMatches=Number(summary.played||0)>0;$('sportsLoading').classList.add('hidden');$('sportsEmpty').classList.toggle('hidden',hasEval||hasMatches);$('sportsContent').classList.toggle('hidden',!hasEval&&!hasMatches);$('sportsPlayed').textContent=Number(summary.played||0);$('sportsMinutes').textContent=Number(summary.minutes||0);$('sportsGoals').textContent=Number(summary.goals||0);$('sportsAssists').textContent=Number(summary.assists||0);if(!hasEval){setCardSports({});$('evaluationDate').textContent='Sin evaluación';$('profileStage').textContent=current?.player?.category||'Etapa actual';$('profileMethod').textContent='Sin evaluación';setRadar({});['Technique','Game','Body','Mentality','Values'].forEach(k=>{$(`score${k}`).textContent='—';$(`bar${k}`).style.width='0%';});$('goalkeeperMetrics').classList.add('hidden');$('evaluationObjectives').classList.add('hidden');return;}const meta=evaluationMeta(latest),scaleMax=5,previous=methodologyEvaluations[1],previousMeta=evaluationMeta(previous),sameStage=!!previous&&(!meta?.category||!previousMeta?.category||meta.category===previousMeta.category),previousScores=sameStage?previous.scores:null;setCardSports(s);$('evaluationDate').textContent=`Evaluación ${formatEvalDate(latest.date||latest.evaluatedOn||latest.evaluated_on)}`;pintaPublicar(latest,data);$('profileStage').textContent=meta?.category||current?.player?.category||'Etapa actual';$('profileMethod').textContent='TC 1.0 · escala 1–5';setMetric('scoreTechnique','barTechnique',s.tecnica,scaleMax,previousScores?.tecnica);setMetric('scoreGame','barGame',s.inteligencia,scaleMax,previousScores?.inteligencia);setMetric('scoreBody','barBody',s.intensidad,scaleMax,previousScores?.intensidad);setMetric('scoreMentality','barMentality',s.mentalidad,scaleMax,previousScores?.mentalidad);setMetric('scoreValues','barValues',s.valores,scaleMax,previousScores?.valores);setRadar(s,scaleMax,previousScores);renderGoalkeeper(s);const newStage=meta?.category&&previousMeta?.category&&meta.category!==previousMeta.category;const goals=[meta?.strength?`<div><span>Fortaleza</span><strong>${esc(meta.strength)}</strong></div>`:'',meta?.priority?`<div><span>Prioridad actual</span><strong>${esc(meta.priority)}</strong></div>`:'',meta?.superpower?`<div><span>Superpoder</span><strong>${esc(meta.superpower)}</strong></div>`:'',newStage?`<div><span>Evolución</span><strong>Inicio de nueva etapa · ${esc(meta.category)}</strong></div>`:'',latest.sportsObjective&&!meta?`<div><span>Objetivo deportivo</span><strong>${esc(latest.sportsObjective)}</strong></div>`:'',latest.formativeObjective?`<div><span>Objetivo formativo</span><strong>${esc(latest.formativeObjective)}</strong></div>`:''].filter(Boolean).join('');$('evaluationObjectives').classList.toggle('hidden',!goals);$('evaluationObjectives').innerHTML=goals;}
const PROFILE_METHOD='TC_1.0';
const PROFILE_DIMENSIONS=TANNER_DIMENSIONS.map(d=>[d.key,d.name,d.claim,d]);
const PROFILE_OPTIONS=['Técnica','Juego','Cuerpo','Mentalidad','Espíritu','Velocidad','Regate','Golpeo','Definición','Pase','Visión','Juego aéreo','1v1','Defensa','Liderazgo','Otro'];
const PROFILE_POWERS=['Aún no identificado','Velocidad','Regate','Golpeo','Definición','Pase','Visión','Juego aéreo','1v1','Defensa','Liderazgo','Otro'];
const evaluationDraftKey=id=>`tanneros:evaluacion:${PROFILE_METHOD}:${ctx.organization_id}:${id}`;
function profileOptionList(items,placeholder=false){return `${placeholder?'<option value="">Selecciona</option>':''}${items.map(x=>`<option>${esc(x)}</option>`).join('')}`;}
const PROFILE_SCALE_LABELS={1:TANNER_SCALE[1].label,2:TANNER_SCALE[2].label,3:TANNER_SCALE[3].label,4:TANNER_SCALE[4].label,5:TANNER_SCALE[5].label,'':TANNER_SCALE.none.label};
function evaluationScale(key){return Object.entries(PROFILE_SCALE_LABELS).map(([value,label])=>`<label class="profile-eval-score${value===''?' no-evidence':''}" title="${label}"><input type="radio" name="profile-${key}" data-profile-score="${key}" value="${value}"><b>${value||'?'}</b><small>${label}</small></label>`).join('');}
const evaluationCoachKey=()=>`tanneros:coaching:${PROFILE_METHOD}:${ctx?.organization_id}:${ctx?.user_id||ctx?.role||'staff'}`;
function evaluationCoachSeen(value){try{if(value)localStorage.setItem(evaluationCoachKey(),'seen');return localStorage.getItem(evaluationCoachKey())==='seen';}catch{return true;}}
function closeEvaluationSheet(){document.querySelector('.evaluation-sheet-backdrop')?.remove();}
function evaluationSheet(title,content,actions=''){
  closeEvaluationSheet();const backdrop=document.createElement('div');backdrop.className='evaluation-sheet-backdrop';backdrop.innerHTML=`<section class="evaluation-sheet" role="dialog" aria-modal="true" aria-labelledby="evaluationSheetTitle"><div class="evaluation-sheet-handle"></div><header><div><span>PERFIL TANNER</span><h3 id="evaluationSheetTitle">${esc(title)}</h3></div><button type="button" data-close-sheet aria-label="Cerrar">×</button></header><div class="evaluation-sheet-content">${content}</div>${actions?`<footer>${actions}</footer>`:''}</section>`;document.body.appendChild(backdrop);backdrop.addEventListener('click',e=>{if(e.target===backdrop||e.target.closest('[data-close-sheet]'))closeEvaluationSheet();});return backdrop;
}
function openEvaluationCoach(firstUse=false,step=0){
  if(!firstUse){evaluationSheet('Cómo evaluar',`<ol class="coach-rules"><li>Evalúa según su etapa, no contra sus compañeros.</li><li><b>3 significa “En nivel”:</b> está exactamente donde debe estar.</li><li>Piensa en entrenamientos y partidos de varias semanas.</li><li>Si no tienes evidencia, no inventes.</li></ol><p class="coach-mantra"><strong>Evalúa tendencia, no una jugada.</strong><br>La pantalla te recordará qué significa cada decisión.</p>`,`<button class="primary" type="button" data-close-sheet>Entendido</button>`);return;}
  const card=EVALUATION_ONBOARDING[step],last=step===EVALUATION_ONBOARDING.length-1,scale=card.scale?`<div class="coach-scale">${[1,2,3,4,5].map(n=>`<span class="${n===3?'expected':''}"><b>${n}</b><small>${TANNER_SCALE[n].label}</small></span>`).join('')}</div>`:'',evidence=card.evidence?`<div class="coach-evidence"><b>Sin evidencia</b><span>Si todavía no tienes suficiente información, úsalo. Es mejor no calificar que inventar.</span></div>`:'';
  const sheet=evaluationSheet(card.title,`<div class="coach-step">${scale}<p>${card.body}</p>${evidence}</div><div class="coach-dots">${EVALUATION_ONBOARDING.map((_,i)=>`<i class="${i===step?'on':''}"></i>`).join('')}</div>`,`<button class="secondary" type="button" data-skip-coach>Omitir</button><button class="primary" type="button" data-next-coach>${last?'Empezar evaluación':'Siguiente'}</button>`);sheet.querySelector('[data-skip-coach]').addEventListener('click',()=>{evaluationCoachSeen(true);closeEvaluationSheet();});sheet.querySelector('[data-next-coach]').addEventListener('click',()=>{if(last){evaluationCoachSeen(true);closeEvaluationSheet();}else openEvaluationCoach(true,step+1);});
}
function openDimensionGuidance(key){const dimension=TANNER_DIMENSIONS.find(item=>item.key===key),template=$(`profile-guidance-${key}`);if(!dimension||!template)return;evaluationSheet(`¿Qué observo en ${dimension.name}?`,template.innerHTML,`<button class="primary" type="button" data-close-sheet>Volver a evaluar</button>`);}
function openInlineEvaluation(){
  if(!puedeEvaluar||!current?.player)return;
  // La fecha se escoge, no se escribe, y tampoco se fuerza a hoy: un profe
  // captura el lunes lo que observó el sábado. El periodo ya no se teclea —
  // sale de esta fecha en el servidor— porque dos módulos escribiendo
  // "septiembre de 2026" y "2026-T3" daban dos etiquetas para lo mismo y
  // ninguna comparable.
  const p=current.player,box=$('inlineEvaluation');
  box.innerHTML=`<div class="profile-eval-head"><div><div class="eyebrow">METODOLOGÍA TANNERY CITY · ${PROFILE_METHOD}</div><h3 id="inlineEvaluationTitle">Evaluar a ${esc([p.firstName,p.lastName].filter(Boolean).join(' '))}</h3><p>${esc(p.category||'Sin categoría')} · Se guarda automáticamente</p><label class="profile-eval-fecha">¿Qué día lo observaste?<input id="profileEvalDate" type="date" max="${esc(today())}" value="${esc(today())}"></label><button id="profileEvalHelp" class="profile-help-link" type="button">ⓘ ¿Cómo evaluar?</button></div><button id="closeInlineEvaluation" class="secondary mini" type="button">Cerrar</button></div><form id="inlineEvaluationForm"><div class="profile-eval-workspace"><aside class="profile-eval-live"><div><span>ASÍ VA SU PERFIL</span><strong id="profileEvalProgressText" aria-live="polite">0 de 5 dimensiones</strong></div><svg class="profile-eval-radar" viewBox="0 0 300 280" role="img" aria-label="Pentagrama de las cinco dimensiones"><polygon class="grid outer" points="150,30 250,103 212,220 88,220 50,103"></polygon><polygon class="grid" points="150,80 202,118 182,180 118,180 98,118"></polygon><line x1="150" y1="135" x2="150" y2="30"></line><line x1="150" y1="135" x2="250" y2="103"></line><line x1="150" y1="135" x2="212" y2="220"></line><line x1="150" y1="135" x2="88" y2="220"></line><line x1="150" y1="135" x2="50" y2="103"></line><polygon id="profileEvalRadarPolygon" class="shape" points="150,135 150,135 150,135 150,135 150,135"></polygon><text x="150" y="16" text-anchor="middle">Técnica</text><text x="286" y="100" text-anchor="end">Juego</text><text x="239" y="258" text-anchor="middle">Cuerpo</text><text x="61" y="258" text-anchor="middle">Mentalidad</text><text x="14" y="100">Espíritu</text></svg><div class="profile-eval-progress"><i><b id="profileEvalProgressBar"></b></i></div><p>1 en formación · 3 en nivel · 5 alto nivel · <b>?</b> sin evidencia</p></aside><div class="profile-eval-controls">${PROFILE_DIMENSIONS.map(([key,name,claim,guide])=>{const category=guidanceForCategory(p.category);return `<fieldset class="profile-eval-dimension"><legend><span><strong>${name}</strong><small>${claim}</small></span><output id="profile-eval-selection-${key}">Elige una opción</output></legend><button class="profile-observe-button" type="button" data-guidance="${key}">ⓘ ¿Qué observo?</button><div class="profile-eval-scale">${evaluationScale(key)}</div><p id="profile-eval-feedback-${key}" class="profile-eval-feedback hidden"></p><template id="profile-guidance-${key}"><div class="guidance-content"><ul>${guide.observations.map(item=>`<li>${item}</li>`).join('')}</ul>${guide.warning?`<p class="guidance-warning">${guide.warning}</p>`:''}<strong>${guide.question}</strong><aside><span>Para ${category.stage}</span><p>${category.text}</p></aside></div></template></fieldset>`;}).join('')}</div></div><section class="profile-eval-finish"><div><span>PASO FINAL</span><strong>Define hacia dónde acompañarlo</strong></div><div class="profile-eval-decisions"><label>Fortaleza principal<small>¿Qué está haciendo especialmente bien?</small><select id="profileStrength" required>${profileOptionList(PROFILE_OPTIONS,true)}</select></label><label>Prioridad de desarrollo<small>¿Qué queremos ayudarle a mejorar?</small><select id="profilePriority" required>${profileOptionList(PROFILE_OPTIONS,true)}</select></label><label>Superpoder<small>Talento diferencial; no es calificación.</small><select id="profilePower">${profileOptionList(PROFILE_POWERS)}</select></label><label id="profilePowerOtherWrap" class="hidden">¿Cuál?<input id="profilePowerOther" maxlength="60"></label></div></section><details class="profile-eval-optional"><summary>Agregar objetivos o nota <small>Opcional</small></summary><label>Próximo objetivo deportivo<input id="profileSportsObjective" maxlength="160"></label><label>Próximo objetivo formativo<input id="profileFormativeObjective" maxlength="160"></label><label>Nota interna<textarea id="profileEvalNotes" rows="3" maxlength="500"></textarea></label></details><div id="profileEvalSummary" class="profile-eval-summary" aria-live="polite"></div><div id="profileEvalMessage" class="inline-message hidden"></div><small id="profileEvalDraftStatus" class="profile-eval-draft">Los cambios se guardan en este dispositivo.</small><div class="profile-eval-save"><button id="profileSaveDraft" class="secondary" type="button">Guardar borrador</button><button class="primary" type="submit">Guardar y siguiente</button></div></form>`;
  box.classList.remove('hidden');$('openEvaluation').classList.add('hidden');restoreInlineEvaluation();box.scrollIntoView({behavior:'smooth',block:'start'});
  $('inlineEvaluationForm').addEventListener('input',()=>{saveInlineDraft();updateInlineEvaluationProgress();});$('profileEvalHelp').addEventListener('click',()=>openEvaluationCoach(false));box.querySelectorAll('[data-guidance]').forEach(button=>button.addEventListener('click',()=>openDimensionGuidance(button.dataset.guidance)));if(!evaluationCoachSeen())openEvaluationCoach(true);$('inlineEvaluationForm').addEventListener('submit',saveInlineEvaluation);$('profileSaveDraft').addEventListener('click',saveInlineDraft);$('profilePower').addEventListener('change',e=>$('profilePowerOtherWrap').classList.toggle('hidden',e.target.value!=='Otro'));$('closeInlineEvaluation').addEventListener('click',closeInlineEvaluation);updateInlineEvaluationProgress();
}
function closeInlineEvaluation(){$('inlineEvaluation').classList.add('hidden');$('inlineEvaluation').innerHTML='';$('openEvaluation').classList.toggle('hidden',!puedeEvaluar);}
function updateInlineEvaluationProgress(){
  const total=PROFILE_DIMENSIONS.length,scores={},category=guidanceForCategory(current?.player?.category);
  document.querySelectorAll('[data-profile-score]:checked').forEach(i=>scores[i.dataset.profileScore]=i.value);
  const done=Object.keys(scores).length;$('profileEvalProgressText').textContent=done===total?'Perfil completo':`${done} de ${total} dimensiones`;$('profileEvalProgressBar').style.width=`${done/total*100}%`;
  PROFILE_DIMENSIONS.forEach(([key,name])=>{const output=$(`profile-eval-selection-${key}`),feedback=$(`profile-eval-feedback-${key}`),value=scores[key],scale=value===''?TANNER_SCALE.none:TANNER_SCALE[value];output.textContent=value===undefined?'Elige una opción':`${value||'?'} · ${scale.label}`;output.classList.toggle('selected',value!==undefined);feedback.classList.toggle('hidden',value===undefined);if(value!==undefined)feedback.innerHTML=`<strong>${value==='3'?`✓ Está donde debe estar en ${esc(category.stage)}.`:esc(scale.label)}</strong><span>${esc(scale.detail)}</span>`;});
  const angles=[0,72,144,216,288],points=PROFILE_DIMENSIONS.map(([key],i)=>radarPoint(scores[key],angles[i],5));$('profileEvalRadarPolygon').setAttribute('points',points.map(p=>p.map(x=>x.toFixed(1)).join(',')).join(' '));
  const data=inlineEvaluationData(),summary=$('profileEvalSummary'),rows=PROFILE_DIMENSIONS.map(([key,name])=>{const value=scores[key];return `<li><span>${name}</span><b>${value===undefined?'Pendiente':`${value||'?'} · ${PROFILE_SCALE_LABELS[value]}`}</b></li>`;}).join('');summary.innerHTML=`<header><span>RESUMEN</span><strong>Perfil Tanner</strong></header><ul>${rows}</ul><div><span>Fortaleza <b>${esc(data.strength||'Pendiente')}</b></span><span>Prioridad <b>${esc(data.priority||'Pendiente')}</b></span><span>Superpoder <b>${esc(data.power==='Otro'?(data.powerOther||'Otro'):data.power)}</b></span></div>`;
}
function inlineEvaluationData(){const scores={};document.querySelectorAll('[data-profile-score]:checked').forEach(i=>scores[i.dataset.profileScore]=i.value);return{scores,strength:$('profileStrength').value,priority:$('profilePriority').value,power:$('profilePower').value,powerOther:$('profilePowerOther').value,sportsObjective:$('profileSportsObjective').value,formativeObjective:$('profileFormativeObjective').value,notes:$('profileEvalNotes').value};}
function saveInlineDraft(){if(!current?.player)return;try{localStorage.setItem(evaluationDraftKey(current.player.id),JSON.stringify(inlineEvaluationData()));$('profileEvalDraftStatus').textContent='Borrador guardado en este dispositivo.';}catch{$('profileEvalDraftStatus').textContent='No se pudo guardar el borrador local.';}}
function restoreInlineEvaluation(){let d=null;try{d=JSON.parse(localStorage.getItem(evaluationDraftKey(current.player.id))||'null');}catch{}if(!d)return;Object.entries(d.scores||{}).forEach(([key,value])=>document.querySelector(`[data-profile-score="${key}"][value="${CSS.escape(String(value))}"]`)?.click());$('profileStrength').value=d.strength||'';$('profilePriority').value=d.priority||'';$('profilePower').value=d.power||'Aún no identificado';$('profilePowerOther').value=d.powerOther||'';$('profileSportsObjective').value=d.sportsObjective||'';$('profileFormativeObjective').value=d.formativeObjective||'';$('profileEvalNotes').value=d.notes||'';$('profilePowerOtherWrap').classList.toggle('hidden',d.power!=='Otro');$('profileEvalDraftStatus').textContent='Continuaste tu borrador.';}
function nextTanner(playerId,category){const roster=players.filter(p=>p.status_value==='active'&&p.category===category);const index=roster.findIndex(p=>p.id===playerId);return index>=0&&roster.length>1?roster[(index+1)%roster.length]:null;}
/* Publicar a la familia (h118, 09/12/2026): la familia sólo ve una valoración
   cuando Dirección la publica. El botón vive junto a la fecha de la última. */
function pintaPublicar(ev,data){
  let box=$('evalPublish');
  if(!box){box=document.createElement('div');box.id='evalPublish';box.className='eval-publish';$('evaluationDate').insertAdjacentElement('afterend',box);}
  if(!ev?.id||!('publishedAt' in ev)){box.innerHTML='';return;}
  const visible=!!ev.publishedAt;
  box.innerHTML=`<span class="eval-publish-estado${visible?' visible':''}">${visible?'La familia ya la ve':'La familia aún no la ve'}</span>`
    +(data?.canPublish?`<button type="button" class="secondary mini" data-publicar="${visible?'0':'1'}">${visible?'Retirar del portal':'Publicar a la familia'}</button>`:'');
  box.querySelector('[data-publicar]')?.addEventListener('click',async e=>{
    const b=e.currentTarget;b.disabled=true;
    try{await rpc('v2_publish_player_evaluation',{organization_id:ctx.organization_id,evaluation_id:ev.id,publish:b.dataset.publicar==='1'});await loadSports(current.player.id);}
    catch(error){b.disabled=false;box.insertAdjacentHTML('beforeend',`<small class="eval-publish-error">${esc(error?.message||'No se pudo guardar')}</small>`);}
  });
}
async function saveInlineEvaluation(e){e.preventDefault();const evaluatedPlayer=current.player,next=nextTanner(evaluatedPlayer.id,evaluatedPlayer.category),d=inlineEvaluationData(),box=$('profileEvalMessage'),scores={};for(const [key] of PROFILE_DIMENSIONS){if(!Object.prototype.hasOwnProperty.call(d.scores,key)){box.textContent='Elige un nivel o “Sin evidencia” en cada dimensión.';box.classList.remove('hidden');return;}if(d.scores[key]!=='')scores[key]=Number(d.scores[key]);}if(!d.strength||!d.priority){box.textContent='Selecciona la fortaleza y la prioridad.';box.classList.remove('hidden');return;}if(d.power==='Otro'&&!d.powerOther.trim()){box.textContent='Escribe cuál es el superpoder.';box.classList.remove('hidden');return;}const fechaEval=$('profileEvalDate')?.value||today();if(fechaEval>today()){box.textContent='No se puede evaluar con una fecha futura.';box.classList.remove('hidden');return;}const btn=e.submitter,meta={methodology_version:PROFILE_METHOD,category:current.player.category||null,strength:d.strength,priority:d.priority,superpower:d.power==='Otro'?d.powerOther.trim():d.power};btn.disabled=true;try{await rpc('v2_upsert_player_evaluation',{organization_id:ctx.organization_id,evaluation_id:null,player_id:current.player.id,period:null,evaluated_on:fechaEval,scores,sports_objective:d.sportsObjective.trim()||meta.priority,formative_objective:d.formativeObjective.trim()||null,notes:`[${PROFILE_METHOD}] ${JSON.stringify(meta)}${d.notes.trim()?`\n${d.notes.trim()}`:''}`});localStorage.removeItem(evaluationDraftKey(current.player.id));await loadSports(evaluatedPlayer.id);
// El contador se refresca al guardar: ver bajar el número es lo que sostiene
// la racha de evaluar uno tras otro.
loadCobertura();
closeInlineEvaluation();if(next){await openProfile(next.id);openInlineEvaluation();const notice=$('profileEvalMessage');notice.textContent=`Evaluación guardada · Sigue ${nameOf(next)}`;notice.dataset.type='success';notice.classList.remove('hidden');}else msg('Evaluación guardada. Perfil Tanner actualizado.','success');}catch(error){box.textContent=friendly(error);box.classList.remove('hidden');btn.disabled=false;}}

async function loadSports(playerId){const seq=++sportsSeq;setCardSports({},null);$('sportsLoading').textContent='Cargando lectura deportiva…';$('sportsLoading').classList.remove('hidden');$('sportsEmpty').classList.add('hidden');$('sportsContent').classList.add('hidden');try{const data=await rpc('v2_player_sports',{organization_id:ctx.organization_id,player_id:playerId});if(seq!==sportsSeq)return;renderSports(data);(window.__tannerAvisos=window.__tannerAvisos||{})['tanner-sports']={playerId,data};document.dispatchEvent(new CustomEvent('tanner-sports',{detail:{playerId,data}}));}catch(e){if(seq!==sportsSeq)return;$('sportsLoading').textContent='No pudimos cargar el perfil deportivo en este momento.';}}
async function openProfile(id){msg();$('profileForm')?.classList.remove('con-cambios');current=await rpc('v2_player_profile',{organization_id:ctx.organization_id,player_id:id});const p=current.player,g=(current.guardians||[]).find(x=>x.isPrimary)||(current.guardians||[])[0]||null;$('profileEmpty').classList.add('hidden');$('profileView').classList.remove('hidden');$('profilePanel').classList.add('open');$('profileName').textContent=[p.firstName,p.lastName].filter(Boolean).join(' ');$('profileMeta').textContent=`${p.code||'Sin código'} · ${p.status==='active'?'Activo':'Baja'}${p.category?` · ${p.category}`:''}`;fill(p,g,current.activeEnrollment);renderCardIdentity(p);renderStatusAction(p);renderOtherGuardians(current.guardians,g);renderPrivacy(p);renderEstadoDeCuenta(p);loadPagos(id);renderPhoto(p);renderList();closeInlineEvaluation();$('openEvaluation').classList.toggle('hidden',!puedeEvaluar);loadSports(id);loadBenefits(id);{const detail={playerId:id,player:p,guardians:current.guardians||[],organizationId:ctx.organization_id,canWrite,canMoney};window.__tannerAbierto=detail;document.dispatchEvent(new CustomEvent('tanner-profile-opened',{detail}));}}
/* Subir de categoría con número ocupado (Presidencia, 08/10/2026, opción A).
   Antes el guardado tronaba con "duplicate key" y el niño no se podía subir
   (caso real: Hugo Beltrán, Baby #14, a T10 donde el #14 es de Oscar). Ahora,
   si cambió la categoría y su número ya lo trae alguien allá, se abre la hoja
   de números con el aviso y se elige el nuevo antes de guardar. Si su número
   está libre allá, se lo lleva sin preguntar. Cerrar la hoja cancela el
   guardado: nada se guarda a medias. */
async function numeroLibreAlSubir(p){
  const nueva=(categories.find(c=>c.id===$('categoryId').value)||{}).name||'';
  const num=($('jerseyNumber').value||'').trim().replace(/^0+/,'');
  if(!nueva||!num||nueva===(p.category||''))return true;
  const {taken}=await tableroDorsales({rpc,organizationId:ctx.organization_id,category:nueva});
  const dueno=taken.find(t=>String(t.number)===num&&t.playerId!==p.id);
  if(!dueno)return true;
  const nombre=(p.firstName||'').split(/\s+/)[0];
  const n=await elegirDorsal({rpc,organizationId:ctx.organization_id,category:nueva,nombre,
    motivo:`El #${num} ya es de ${dueno.name} en ${nueva}. Elige el nuevo número de ${nombre||'este Tanner'} para guardar el cambio de categoría.`});
  if(!n){msg(`No se guardó: elige el nuevo número de ${nombre||'este Tanner'} en ${nueva}.`);return false;}
  $('jerseyNumber').value=n;
  return true;
}
async function save(e){e.preventDefault();if(!current||!canWrite)return;msg();const btn=$('saveProfile');btn.disabled=true;try{const p=current.player;if(!(await numeroLibreAlSubir(p)))return;current=await rpc('v2_save_player_profile',{organization_id:ctx.organization_id,player_id:p.id,first_name:$('firstName').value.trim(),last_name:$('lastName').value.trim(),birth_date:$('birthDate').value,player_position:$('position').value.trim()||null,dominant_foot:$('dominantFoot').value||null,sex:$('sex').value||null,jersey_number:$('jerseyNumber').value.trim()||null,school:$('school').value.trim()||null,blood_type:$('bloodType').value.trim()||null,allergies:$('allergies').value.trim()||null,address:$('address').value.trim()||null,emergency_contact_name:$('emergencyName').value.trim()||null,emergency_contact_phone:$('emergencyPhone').value.trim()||null,notes:$('notes').value.trim()||null,guardian_name:$('guardianName').value.trim()||null,guardian_phone:$('guardianPhone').value.trim()||null,guardian_email:$('guardianEmail').value.trim()||null,guardian_relationship:relacion($('guardianRelationship').value)||null,can_pickup:$('canPickup').checked,receives_billing:$('receivesBilling').checked,category_id:$('categoryId').value||null,category_effective_date:$('categoryDate').value||today(),category_notes:$('categoryNotes').value.trim()||null,
      // Sólo se manda si quien guarda puede moverla. La base la ignoraría de
      // todos modos, pero mandar un dato que se va a tirar es pedirle a la
      // pantalla que mienta sobre lo que hizo.
      joined_at:puedeMoverIngreso?($('joinedAt').value||null):null,registered_at:puedeMoverIngreso?($('registeredAt').value||null):null});await loadPlayers();await openProfile(p.id);msg('Expediente guardado. Los teléfonos nuevos quedaron normalizados y la categoría conserva historial.','success');}catch(err){msg(friendly(err));}finally{btn.disabled=!canWrite;}}
document.querySelector('[data-close-sch]')?.addEventListener('click',()=>$('scholarshipModal').classList.add('hidden'));
$('scholarshipModal')?.addEventListener('click',e=>{if(e.target.id==='scholarshipModal')$('scholarshipModal').classList.add('hidden');});
$('schExport')?.addEventListener('click',exportarBecasCsv);
$('addBenefit')?.addEventListener('click',()=>{if(current?.player?.id)formBeca(current.player.id,null);});
$('statusFilter').addEventListener('change',loadPlayers);$('search').addEventListener('input',renderList);$('profileForm').addEventListener('submit',save);
/* "Guardar expediente" sólo flota cuando hay cambios sin guardar (01/12/2026).
   Presidencia: "se queda pegado mientras bajamos, no se desplaza el botón". */
['input','change'].forEach(ev=>$('profileForm').addEventListener(ev,e=>{if(e.target?.type!=='file')$('profileForm').classList.add('con-cambios');}));boot().catch(e=>{$('deniedText').textContent=friendly(e);show('deniedView');});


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


// === Filtros por facetas ===
// Antes eran ocho tarjetas, los chips de categoría y el panel de demografía, todo
// al mismo tiempo: veinte botones compitiendo. Ahora se elige primero POR QUÉ estás
// mirando la plantilla y solo se despliegan los cortes de esa faceta.
let fCat='';
let facet='plantilla';
// Categorías 2026-27 (12/10/2026). Mini Baby y T8 al final: sólo las traen jugadores inactivos.
const CAT_ORDEN=['Baby Tanner','T6','T10','T12','Mini Baby Tanner','T8'];
const FACETAS=[
  {key:'plantilla', label:'Plantilla'},
  {key:'expediente',label:'Expediente', gate:true},
  {key:'cancha',    label:'Cancha'},
  // Sin `gate`: es la única faceta que el profe también ve. Si el contador de
  // evaluaciones viviera detrás del permiso de Presidencia, la persona que
  // tiene que evaluar nunca se enteraría de que le falta.
  {key:'evaluacion',label:'Evaluación'},
  {key:'becas',     label:'Becas',      gate:true},
  // Sin `gate`: quien arma las redes del club necesita saber a quién puede
  // subir, y eso no expone ni dinero ni teléfonos.
  {key:'imagen',    label:'Fotos y permisos'},
  {key:'perfil',    label:'Perfil'}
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
  if(facet==='evaluacion')renderFacetBody();
}

// El conteo de cada corte se calcula SIN ese corte aplicado: si no, al tocar
// "Porteros" todas las demás posiciones se irían a cero y se perdería la referencia.
function chip(activo,dato,label,n,extra=''){
  return `<button type="button" class="fchip${activo?' on':''}${extra}" data-filtro="${esc(dato)}"${n?'':' disabled'}>`+
    `<span>${esc(label)}</span><b>${n}</b></button>`;
}
function renderFacetTabs(){
  const box=$('facetTabs');if(!box)return;
  box.innerHTML=FACETAS.filter(f=>!f.gate||canStatus)
    .map(f=>`<button type="button" role="tab" class="facet-tab${facet===f.key?' on':''}" `+
      `aria-selected="${facet===f.key}" data-facet="${f.key}">${esc(f.label)}</button>`).join('');
}
function renderFacetBody(){
  const box=$('facetBody');if(!box)return;
  const todos=players||[];
  const activos=todos.filter(p=>p.status_value==='active');
  let html='';

  if(facet==='plantilla'){
    // Categorías: el corte se cuenta sobre el resto de filtros, sin la categoría misma.
    const scope=todos.filter(p=>pasaEstado(p)&&pasaDemo(p)&&pasaPos(p));
    const counts={};scope.forEach(p=>{const k=p.category||'Sin categoría';counts[k]=(counts[k]||0)+1;});
    const present=Object.keys(counts).sort((a,b)=>{const ia=CAT_ORDEN.indexOf(a),ib=CAT_ORDEN.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib)||a.localeCompare(b);});
    if(fCat&&!present.includes(fCat))fCat='';
    html=chip(fStat==='active',   'stat:active',   'Activos',activos.length)+
         chip(fStat==='withdrawn','stat:withdrawn','Bajas',  todos.length-activos.length)+
         `<span class="fchip-sep"></span>`+
         chip(!fCat,'cat:','Todas las categorías',scope.length)+
         present.map(c=>chip(fCat===c,'cat:'+c,c,counts[c])).join('');
  }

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
      chip(fStat==='puedesalir','stat:puedesalir','✓ Puede salir',img.autoriza,' ok')+
      chip(fStat==='noautoriza','stat:noautoriza','⦸ No autoriza fotos',img.no_autoriza,' danger')+
      chip(fStat==='sinfirma','stat:sinfirma','! Sin permiso de fotos',img.sin_preguntar,' warn')+
      `<span class="fchip-sep"></span>`+
      `<button type="button" class="fchip fchip-link" data-filtro="pdf:nopublicables">`+
        `<span>No publicables · PDF</span><b>${img.noPublicables}</b></button>`;
  }

  if(facet==='cancha'){
    const scope=todos.filter(p=>pasaEstado(p)&&pasaDemo(p)&&(!fCat||p.category===fCat));
    const n=g=>scope.filter(p=>grupoPos(p)===g).length;
    html=chip(!fPos,'pos:','Todas',scope.length)+
         POS_CANON.map(v=>chip(fPos===v,'pos:'+v,v,n(v))).join('')+
         `<span class="fchip-sep"></span>`+
         chip(fPos==='none','pos:none','Por definir',n('none'))+
         chip(fPos==='legacy','pos:legacy','Etiqueta vieja',n('legacy'));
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
          return `<button type="button" class="fchip fchip-eval${fCat===c.categoryName?' on':''}${resp.length?'':' danger'}" data-filtro="evalcat:${esc(c.categoryName)}">`+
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
}
function renderFilterSummary(){
  const box=$('filterSummary');if(!box)return;
  const total=(players||[]).filter(p=>p.status_value==='active').length;
  const visibles=(players||[]).filter(p=>pasaFiltro(p)&&(!fCat||p.category===fCat)).length;
  const activos=[];
  if(fStat!=='active'){
    const f=FILTROS.find(x=>x.key===fStat);
    const b=fStat.startsWith('beca:')&&BECAS.find(x=>'beca:'+x.key===fStat);
    activos.push({tipo:'stat',label:fStat==='withdrawn'?'Bajas':fStat==='review'?'Cobro por revisar'
      :fStat==='beca'?'Con apoyo':fStat==='puedesalir'?'Puede salir en fotos':b?b.label:f?f.label:fStat});
  }
  if(fCat)activos.push({tipo:'cat',label:fCat});
  if(fPos)activos.push({tipo:'pos',label:fPos==='none'?'Posición por definir':fPos==='legacy'?'Etiqueta vieja':fPos});
  if(fDemo)activos.push({tipo:'demo',label:fDemo==='sex:M'?'Niños':fDemo==='sex:F'?'Niñas'
    :fDemo==='sex:none'?'Sexo sin dato':'Edad '+fDemo.slice(4).replace('-','–')});
  if(!activos.length){box.innerHTML=`<span class="fsum-plain">${total} Tanner${total===1?'':'s'} en la plantilla</span>`;return;}
  box.innerHTML=`<span class="fsum-count">Viendo <b>${visibles}</b> de ${total}</span>`+
    activos.map(a=>`<button type="button" class="fsum-pill" data-quitar="${a.tipo}">${esc(a.label)} <i>×</i></button>`).join('')+
    `<button type="button" class="fsum-clear" data-quitar="todo">Limpiar todo</button>`;
}
function renderFiltros(){renderFacetTabs();renderFacetBody();renderFilterSummary();}
document.addEventListener('click',e=>{
  const tab=e.target.closest?.('.facet-tab');
  if(tab){facet=tab.dataset.facet;renderFiltros();return;}
  const fc=e.target.closest?.('#facetBody .fchip');
  if(fc&&!fc.disabled){
    const [tipo,...resto]=fc.dataset.filtro.split(':');
    const val=resto.join(':');
    if(tipo==='ir'){abrirPadronBecas();return;}
    if(tipo==='pdf'){exportaNoPublicables(fc);return;}
    // Un toque en la categoría deja en pantalla justo a quien le falta: el
    // profe abre el primero, evalúa, y el flujo ya lo lleva al siguiente.
    if(tipo==='evalcat'){
      fCat=(val===fCat)?'':val; fStat='porevaluar';
      renderFiltros();renderList();return;
    }
    if(tipo==='cat')fCat=val;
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


// === Popup elegir dorsal (libres/ocupados por categoría) ===
function closeNumPicker(){$('numPicker').classList.add('hidden');}
document.addEventListener('click',e=>{
  // Mismo selector que Fichar y Levantar pedido (08/10/2026): 1 al 99 desde el
  // servidor, no sólo del 1 al 30 con la lista que tenga cargada la pantalla.
  if(e.target.closest?.('#pickJersey')){
    const cat=(categories.find(c=>c.id===$('categoryId').value)||{}).name||(current&&current.player&&current.player.category)||'';
    elegirDorsal({rpc,organizationId:ctx.organization_id,category:cat,nombre:current?.player?.firstName?.split(/\s+/)[0]||'',actual:($('jerseyNumber').value||'').trim()})
      .then(n=>{if(n)$('jerseyNumber').value=n;});
    return;
  }
  if(e.target.closest?.('[data-close-num]')||e.target.id==='numPicker'){closeNumPicker();return;}
  const cell=e.target.closest?.('.num-cell.free[data-num]');
  if(cell){$('jerseyNumber').value=cell.dataset.num;closeNumPicker();}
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


// === Ficha como modal (lista full-width) ===
function closeProfile(){$('profilePanel')?.classList.remove('open');}
$('profileClose')?.addEventListener('click',closeProfile);
$('openEvaluation')?.addEventListener('click',openInlineEvaluation);
$('profilePanel')?.addEventListener('click',e=>{if(e.target.id==='profilePanel')closeProfile();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeProfile();});


// === Dar de baja / Dar de alta ===
// Reactivar revisa adeudo antes de dejar pasar (TC-001/TC-005: "liquidar
// adeudo + nueva inscripción, salvo acuerdo de Presidencia"). Si debe algo,
// solo Presidencia puede reactivar y tiene que explicar por qué.
// Pausa Tanner (01/12/2026): "si se quieren suspender, que se pueda
// suspender" — hasta 2 meses, $0, autoriza Dirección Deportiva o
// Presidencia (private.command_pause_player ya lo exige del lado del
// servidor; aquí solo se calcula la fecha para que se vea antes de confirmar).
function fechaMasDosMeses(iso){
  if(!iso)return '';
  const d=new Date(`${iso}T12:00:00`);if(Number.isNaN(d.getTime()))return '';
  d.setMonth(d.getMonth()+2);
  return new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'long',year:'numeric'}).format(d);
}
function actualizaFechaPausa(){
  const el=$('statusPausaFecha');if(!el)return;
  const f=fechaMasDosMeses($('statusDate')?.value);
  el.textContent=f?`Regresa antes del ${f} para no pagar inscripción.`:'';
}
$('statusDate')?.addEventListener('input',actualizaFechaPausa);
let reactivaInfo=null;
async function openStatusModal(forceMode){
  const p=current?.player;if(!p||!canWrite)return;
  const willWithdraw=forceMode?forceMode==='withdraw':p.status==='active';
  const fullName=[p.firstName,p.lastName].filter(Boolean).join(' ').trim()||'este Tanner';
  $('statusModalEyebrow').textContent=willWithdraw?'BAJA':'ALTA';
  $('statusModalTitle').textContent=willWithdraw?`Dar de baja a ${fullName}`:`Dar de alta a ${fullName}`;
  $('statusDate').value=today();
  $('statusReason').value='';
  $('statusReasonWrap').classList.toggle('hidden',!willWithdraw);
  $('statusPausaWrap').classList.toggle('hidden',!willWithdraw);
  $('statusPausa').checked=false;
  actualizaFechaPausa();
  $('statusOverrideReason').value='';
  $('statusOverrideWrap').classList.add('hidden');
  $('statusReactivaInfo').classList.add('hidden');$('statusReactivaInfo').innerHTML='';
  $('statusModalMessage').classList.add('hidden');
  const btn=$('statusModalConfirm');
  btn.textContent=willWithdraw?'Confirmar baja':'Confirmar alta';
  btn.dataset.mode=willWithdraw?'withdraw':'reactivate';
  btn.disabled=false;
  $('statusModal').classList.remove('hidden');
  reactivaInfo=null;
  if(!willWithdraw){
    const box=$('statusReactivaInfo');
    box.classList.remove('hidden');box.textContent='Revisando adeudo…';
    try{
      reactivaInfo=await rpc('v2_player_reactivation_info',{organization_id:ctx.organization_id,player_id:p.id});
      pintaReactivaInfo(p.id);
    }catch{box.textContent='No pudimos revisar el adeudo. Puedes seguir, pero verifícalo tú mismo.';}
  }
}
function pintaReactivaInfo(playerId){
  const box=$('statusReactivaInfo');if(!box)return;
  const deuda=Number(reactivaInfo?.balanceDue||0);
  const enPausa=!!reactivaInfo?.isPauseActive;
  box.classList.toggle('con-adeudo',deuda>0);
  box.classList.toggle('en-pausa',deuda<=0&&enPausa);
  if(deuda<=0&&enPausa){
    const f=reactivaInfo?.pauseUntil?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'long',year:'numeric'}).format(new Date(`${reactivaInfo.pauseUntil}T12:00:00`)):'';
    box.innerHTML=`<strong>Viene de una Pausa Tanner vigente${f?` (hasta el ${esc(f)})`:''}.</strong><span>No se cobra inscripción.</span>`;
    $('statusOverrideWrap').classList.add('hidden');
  }else if(deuda<=0){
    box.innerHTML='<strong>Sin adeudo pendiente.</strong><span>Cobra la inscripción vigente si no se ha pagado ya.</span>'+
      `<button type="button" class="reactiva-accion" data-cobrar-ahora="${esc(playerId)}" data-que="inscripcion">Cobrar inscripción ahora</button>`;
    $('statusOverrideWrap').classList.add('hidden');
  }else{
    const puede=!!reactivaInfo?.isPresidency;
    box.innerHTML=`<strong>Debe ${esc(money.format(deuda))}.</strong>`+
      (puede?'<span>Como Presidencia puedes reactivar de todos modos, explicando por qué abajo.</span>'
            :'<span>Solo Presidencia puede reactivar con adeudo pendiente. Pide que lo autorice o cóbralo primero.</span>')+
      `<button type="button" class="reactiva-accion" data-cobrar-ahora="${esc(playerId)}">Cobrar ahora</button>`;
    $('statusOverrideWrap').classList.toggle('hidden',!puede);
  }
}
function closeStatusModal(){$('statusModal')?.classList.add('hidden');}
async function confirmStatusChange(){
  const p=current?.player;if(!p)return;
  const btn=$('statusModalConfirm'),errBox=$('statusModalMessage'),mode=btn.dataset.mode,date=$('statusDate').value||today();
  errBox.classList.add('hidden');
  if(mode==='withdraw'){
    const reason=$('statusReason').value.trim();
    if(!reason){errBox.textContent='Escribe el motivo de la baja.';errBox.classList.remove('hidden');return;}
    const esPausa=!!$('statusPausa')?.checked;
    btn.disabled=true;btn.textContent='Guardando…';
    try{
      await rpc(esPausa?'v2_pause_player':'v2_withdraw_player',{organization_id:ctx.organization_id,player_id:p.id,withdrawn_at:date,reason});
      closeStatusModal();await loadPlayers();await loadBajasPendientes();await openProfile(p.id);
      msg(esPausa?`Pausa Tanner registrada. Regresa antes del ${fechaMasDosMeses(date)} para no pagar inscripción.`:'Tanner dado de baja correctamente.','success');
    }catch(err){errBox.textContent=friendly(err);errBox.classList.remove('hidden');}
    finally{btn.disabled=false;btn.textContent='Confirmar baja';}
  }else{
    const overrideReason=$('statusOverrideReason').value.trim();
    btn.disabled=true;btn.textContent='Guardando…';
    try{
      await rpc('v2_reactivate_player',{organization_id:ctx.organization_id,player_id:p.id,reactivated_at:date,override_reason:overrideReason||null});
      closeStatusModal();await loadPlayers();await openProfile(p.id);
      msg('Tanner dado de alta. Revisa su categoría y cuota en el expediente para completar el alta.','success');
    }catch(err){errBox.textContent=friendly(err);errBox.classList.remove('hidden');}
    finally{btn.disabled=false;btn.textContent='Confirmar alta';}
  }
}
$('statusReactivaInfo')?.addEventListener('click',e=>{
  const t=e.target.closest('[data-cobrar-ahora]');if(!t)return;
  const p=current?.player;if(!p)return;
  const preseleccion=t.dataset.que==='inscripcion'?'inscripcion':`reg:${p.id}`;
  closeStatusModal();
  abrirCobro({club:ctx.organization_name||'',rpc,org:ctx.organization_id,playerId:p.id,nombre:[p.firstName,p.lastName].filter(Boolean).join(' '),
    nacimiento:p.birthDate,preseleccion,quien:ctx.display_name||'',compartida:esCuentaCompartida(ctx),
    foto:{bucket:p.photoBucket,path:p.photoPath,thumbPath:p.photoThumbPath}});
});
document.addEventListener('click',e=>{
  if(e.target.closest?.('#toggleStatusBtn')){openStatusModal();return;}
  if(e.target.closest?.('#withdrawInactiveBtn')){openStatusModal('withdraw');return;}
  if(e.target.closest?.('[data-close-status]')||e.target.id==='statusModal'){closeStatusModal();return;}
  if(e.target.closest?.('#statusModalConfirm')){confirmStatusChange();return;}
});

/* ---------- La credencial del Tanner ----------
 *
 * La que sirve toda la temporada: la que alguien mira en la puerta, en la
 * banca, o el dia que un niño se siente mal y hay que saber su tipo de sangre.
 * Es otro documento que la del registro —esa es un comprobante de bienvenida
 * para un prospecto que todavia no es Tanner— y por eso trae lo que la otra no
 * puede: dorsal, posicion y lo medico.
 *
 * El dibujante es el mismo (welcome-card.js) y las reglas de que lleva cada
 * una viven en credencial.js. Se cargan con import() dinamico porque son 52 KB
 * de QR que solo hacen falta si alguien toca el boton: quien entra a Jugadores
 * a revisar un pago no los descarga nunca.
 */
$('credencialTanner')?.addEventListener('click',()=>{
  if(!current?.player)return;
  const p=current.player;
  // La foto ya está firmada en la pantalla: se reusa (docs/MEDIA_EGRESS_ARCHITECTURE.md).
  const foto=document.querySelector('#profilePhoto img')?.src||p._photoUrl||null;
  descargaCredenciales([{...p,_photoUrl:foto}],'individual',$('credencialTanner'));
});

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

