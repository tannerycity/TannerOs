import { createClient } from '/v2/supabase-client.js';
import { porMedio, porRecomendador, recomendoA } from '/v2/prospectos/origen.js';
import { nombreDelClub } from '/v2/club.js';
import { esTannery } from '/v2/plataforma.js';
import { getSignedPhotoUrls, getSignedPhotoUrl, getRawSignedPhotoUrl, forgetPhoto } from '/v2/photo-cache.js';
import { fotoAttrs } from '/v2/foto-grande.js';
import { elegirDorsal, tableroDorsales, libresDe } from '/v2/dorsal.js';
import { fechaNacimiento } from '/v2/fecha-nacimiento.js';
import { encodeVariant, THUMB_MAX_SIDE, THUMB_MAX_BYTES, UPLOAD_CACHE_CONTROL } from '/v2/image-encode.js';

const supabase=createClient(
  'https://pacnegivzgxpanphrnwp.supabase.co',
  'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',
  {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}
);

const PHOTO_BUCKET='tanneros-prospect-photos';
const fotoDe=p=>fotoAttrs({path:p.photo_path,bucket:PHOTO_BUCKET,nombre:nameOf(p)});
const $=id=>document.getElementById(id);
let ctx=null,prospects=[],filtered=[],current=null,moduleRows=[],categories=[],activeView='pipeline',viewMode='list';
const KANBAN_STAGES=[
  {key:'new',label:'Nuevo'},
  {key:'contacted',label:'Contactado'},
  {key:'trial_scheduled',label:'Prueba agendada'},
  {key:'trial_completed',label:'Prueba realizada'},
  {key:'converted',label:'Fichado'},
  {key:'not_continuing',label:'No continúa'}
];

const statusLabel={
  new:'Nuevo',contacted:'Contactado',trial_scheduled:'Prueba agendada',
  trial_completed:'Prueba realizada',converted:'Fichado',
  not_continuing:'No continúa',archived:'Archivado'
};
const footLabel={right:'Derecha',left:'Izquierda',both:'Ambas'};
const typeLabel={player:'Jugador',goalkeeper:'Portero',program:'Programa',event:'Evento',general:'General'};
const terminalStatuses=new Set(['converted','not_continuing','archived']);

function show(id){['loadingView','deniedView','prospectsView'].forEach(v=>$(v)?.classList.toggle('hidden',v!==id));}
function msg(id,text='',type='error'){const el=$(id);if(!el)return;el.textContent=text;el.dataset.type=type;el.classList.toggle('hidden',!text);}
function toast(text){const el=$('prospectToast');if(!el)return;el.textContent=text;el.classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('visible'),3200);}
async function rpc(name,params={}){const {data,error}=await supabase.rpc(name,params);if(error)throw error;return data;}
// Orden de la lista: por defecto los últimos que se registraron arriba
// (Presidencia, 11/10/2026). "Por atender" es el orden de antes: olvidados,
// sin contactar, vencidos y próximos.
let orden=(()=>{try{return localStorage.getItem('fichajesOrden')==='atender'?'atender':'recientes';}catch{return 'recientes';}})();
// Filtro que viene de tocar una barra de "¿Cómo nos conocieron?".
let origenFiltro=null,origenVista='persona',origenTodos=false;
// Visoría (04/11/2026): viven en la misma tabla que los fichajes de la
// academia, pero Presidencia no quiere que se vean mezclados ni se
// confundan. Pestaña aparte, nunca combinada por default.
let origenTab=(()=>{if(new URLSearchParams(location.search).get('origen')==='visoria')return 'visoria';try{return localStorage.getItem('fichajesOrigenTab')==='visoria'?'visoria':'academia';}catch{return 'academia';}})();
// Visoría terminada (h98, 21/11/2026). Presidencia: "que tenga esa base de
// datos para decir, ah, ahora le quiero escribir a esta persona". Qué dijo el
// visor, si llegó, si ya es Tanner (mismo nombre y fecha de nacimiento) y si
// pidió que le avisen de la próxima; y filtros de un toque.
let seguimiento={},filtroVisoria='todos';
const FILTROS_VISORIA=[['todos','Todos'],['invitar','Invitar a prueba'],['observar','Volver a observar'],['nollego','No llegaron'],['tanner','Ya son Tanners'],['proxima','Para la próxima']];
function segDe(p){return seguimiento[p.id]||{};}
function cumpleFiltroVisoria(p){
  if(origenTab!=='visoria'||filtroVisoria==='todos')return true;
  const s=segDe(p),v=String(s.verdict||'');
  if(filtroVisoria==='invitar')return /invitar/i.test(v);
  if(filtroVisoria==='observar')return /observar/i.test(v);
  if(filtroVisoria==='nollego')return !s.arrived&&!s.next;
  if(filtroVisoria==='tanner')return !!s.tanner;
  if(filtroVisoria==='proxima')return !!s.next;
  return true;
}
function pintaFiltrosVisoria(){
  const box=$('visoriaFiltros');if(!box)return;
  box.classList.toggle('hidden',origenTab!=='visoria');
  if(origenTab!=='visoria')return;
  const base=prospects.filter(esVisoria),cuenta=k=>{const prev=filtroVisoria;filtroVisoria=k;const n=base.filter(cumpleFiltroVisoria).length;filtroVisoria=prev;return n;};
  box.innerHTML=FILTROS_VISORIA.map(([k,t])=>`<button type="button" data-filtro-visoria="${k}" aria-pressed="${filtroVisoria===k}">${t}<i>${cuenta(k)}</i></button>`).join('');
}
function esVisoria(p){return /visor/i.test(p.purpose||'');}
function prospectsEnTab(){return prospects.filter(p=>origenTab==='visoria'?esVisoria(p):!esVisoria(p));}
function setOrigenTab(tab){
  origenTab=tab==='visoria'?'visoria':'academia';
  try{localStorage.setItem('fichajesOrigenTab',origenTab);}catch{/* sin almacenamiento: no pasa nada */}
  document.querySelectorAll('.origen-modo-tab').forEach(b=>{const on=b.dataset.origenTab===origenTab;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));});
  origenFiltro=null;filtroVisoria='todos';setActiveView('pipeline');applyFilters();
}
function updateOrigenTabCounts(){
  $('tabCountAcademia').textContent=prospects.filter(p=>!esVisoria(p)).length;
  $('tabCountVisoria').textContent=prospects.filter(esVisoria).length;
}
function haceCuanto(v){
  if(!v)return '';const min=Math.max(0,Math.round((Date.now()-new Date(v).getTime())/60000));
  if(min<60)return min<=1?'hace un momento':`hace ${min} min`;
  const h=Math.round(min/60);if(h<24)return `hace ${h} h`;
  const d=Math.round(h/24);if(d===1)return 'ayer';if(d<7)return `hace ${d} días`;
  return '';
}
function fmtDate(v){if(!v)return '—';return new Intl.DateTimeFormat('es-MX',{dateStyle:'medium'}).format(new Date(v));}
function fmtDateTime(v){if(!v)return '—';return new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short'}).format(new Date(v));}
function localDateTimeValue(v){const d=v?new Date(v):new Date();const z=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;}
function todayLocal(){const d=new Date(),z=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`;}
function nameOf(p){return [p.first_name,p.last_name].filter(Boolean).join(' ').trim();}
function ageOf(p){if(!p.birth_date)return null;const birth=new Date(`${p.birth_date}T12:00:00`),now=new Date();let age=now.getFullYear()-birth.getFullYear();const month=now.getMonth()-birth.getMonth();if(month<0||(month===0&&now.getDate()<birth.getDate()))age--;return age>=0?age:null;}
function initials(p){return nameOf(p).split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'TC';}
function active(p){return !terminalStatuses.has(p.status);}
function overdue(p){return active(p)&&p.next_action_at&&new Date(p.next_action_at).getTime()<Date.now();}
function upcoming(p){if(!active(p)||!p.next_action_at)return false;const t=new Date(p.next_action_at).getTime(),now=Date.now();return t>=now&&t<=now+48*60*60*1000;}
function needsContact(p){return p.status==='new';}
// Olvidados (07/10/2026): abiertos, más de 7 días sin seguimiento y sin un
// siguiente paso agendado. Lo calcula el servidor (v2_stale_prospects) con el
// último seguimiento real; aquí sólo se pinta.
let olvidados=new Map();
function forgotten(p){return active(p)&&olvidados.has(p.id);}
// Mensajes de seguimiento (07/10/2026): cadencia de 3 por WhatsApp. El
// servidor lleva la cuenta (v2_prospect_messages); aquí se arma el texto.
let mensajesEnviados=new Map();
function sent(p){return mensajesEnviados.get(p.id)||0;}
function nombrePropio(v){return String(v||'').trim().split(/\s+/)[0].toLocaleLowerCase('es-MX').replace(/^\p{L}/u,c=>c.toLocaleUpperCase('es-MX'));}
function mensajeSeguimiento(p,paso){
  const tutor=nombrePropio(p.guardian_name),nino=nombrePropio(p.first_name)||'tu hijo',yo=nombrePropio(ctx?.display_name);
  const ella=p.sex==='F',lo=ella?'la':'lo',inv=ella?'invitada':'invitado';
  const hola=`Hola${tutor?` ${tutor}`:''}, ${yo?`soy ${yo} de ${nombreDelClub(ctx)}`:`te escribimos de ${nombreDelClub(ctx)}`}.`;
  const cat=p.category_interest?` en ${p.category_interest}`:'';
  const inscripcion=/inscrip/i.test(p.purpose||'');
  const muestra=/muestra/i.test(p.purpose||'');
  const pregunta=`¿Qué día de esta semana te queda mejor para traer${lo}?`;
  if(paso===1&&inscripcion)return `${hola} Vimos que quieres inscribir a ${nino}${cat}, ¡qué gusto!\n\nPara dejar${lo} listo sólo falta que venga a conocer a su profe y a su equipo.\n\n${pregunta}`;
  if(paso===1&&muestra)return `${hola} Hace unos días registraste a ${nino} para su clase muestra${cat} y queremos saber cómo le fue.\n\nSi ya vino: ¿qué le pareció? Nos encantaría escucharte.\nSi no pudo venir, no pasa nada: queda ${inv} a su clase muestra sin costo para que conozca la cancha, a los profes y a la gran familia Tanner.\n\n${pregunta}`;
  if(paso===1)return `${hola} Registraste a ${nino} con nosotros y queremos invitar${lo} a una clase muestra sin costo para que viva lo que es ser Tanner: formación, disciplina y una gran familia.\n\n${pregunta}`;
  if(paso===2)return `${hola} Te escribo rápido por si se te pasó mi mensaje: el lugar de ${nino}${inscripcion?cat:' para su clase muestra sin costo'} sigue apartado.\n\n¿Qué día te queda mejor para traer${lo}, esta semana o la próxima?`;
  return `${hola} No queremos ser insistentes: sabemos que la agenda con niños es complicada.\n\nTe dejamos la puerta abierta para cuando ${nino} quiera venir a conocernos; su clase muestra sin costo sigue en pie. Sólo responde este mensaje y le apartamos su lugar.\n\nUn abrazo de la familia Tanner.`;
}
async function enviarSeguimiento(p){
  const paso=sent(p)+1,wa=waUrl(p.phone);
  if(paso>3||!wa)return;
  window.open(`${wa}?text=${encodeURIComponent(mensajeSeguimiento(p,paso))}`,'_blank','noopener');
  const ok=await window.tosConfirm({kicker:'FICHAJES',title:'¿Lo enviaste?',
    message:paso<3?'Si dices que sí, queda como Contactado y TannerOS te recuerda el siguiente mensaje en 3 días.':'Es el último mensaje: si no contesta, márcalo como "No continúa".',
    confirmText:'Sí, lo envié',cancelText:'Todavía no'});
  if(!ok)return;
  try{
    await rpc('v2_log_prospect_message',{organization_id:ctx.organization_id,prospect_id:p.id,step:paso});
    await loadProspects();
    current=prospects.find(x=>x.id===p.id)||current;
    if(current){openProspect(current);}
    msg('followupMessage',`Mensaje ${paso} de 3 registrado.`,'success');
  }catch(e){msg('followupMessage',friendly(e));}
}
function forgottenLabel(p){const d=olvidados.get(p.id);return `Olvidado · ${d} día${d===1?'':'s'}`;}
function campaignName(code){
  if(!code)return 'General';
  if(/-proxima$/.test(code))return 'Quiere la próxima visoría';
  if(/-espera$/.test(code))return 'Lista de espera de visoría';
  if(/-baja$/.test(code))return 'Baja de visoría';
  if(/^visoria-/.test(code))return code.replaceAll('-',' ').replace(/(^|\s)(\p{L})/gu,(m,sep,ch)=>sep+ch.toUpperCase()).replace('Visoria','Visoría');
  const known={captacion_porteros_2026:'Captación Porteros 2026',captacion_jugadores_2026:'Captación Jugadores 2026',registro_general_2026:'Registro general 2026'};
  // \p{L} en vez de \w: con /\b\w/ la ó no cuenta como letra, abría un falso
  // límite de palabra y "recomendación" salía como "RecomendacióN".
  return known[code]||String(code).replaceAll('_',' ').replace(/(^|\s)(\p{L})/gu,(m,sep,ch)=>sep+ch.toUpperCase());
}
function sourceName(source){return source||'Sin origen';}
function waUrl(phone){const digits=String(phone||'').replace(/\D/g,'');return digits.length>=8?`https://wa.me/${digits}`:null;}
function friendly(e){const s=String(e?.message||e||'Ocurrió un error.');if(/possible duplicate player/i.test(s))return 'Ya existe un Tanner activo con el mismo nombre y fecha de nacimiento. Revisa antes de convertir.';if(/ux_players_active_category_jersey|duplicate key/i.test(s))return 'Ese número de camiseta ya está ocupado en la categoría seleccionada.';if(/only presidency can delete/i.test(s))return 'Sólo Presidencia puede eliminar prospectos.';if(/not authorized/i.test(s))return 'Tu rol no tiene permiso para realizar esta acción.';return s;}

async function boot(){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session){location.href='/';return;}
  const rows=await rpc('v2_my_context');
  if(!rows?.length){$('deniedText').textContent='Tu cuenta no está vinculada a un club.';show('deniedView');return;}
  ctx=rows[0];
  moduleRows=await rpc('v2_my_modules',{organization_id:ctx.organization_id});
  const prospectsMod=moduleRows.find(m=>m.module_code==='prospects');
  const scoutingMod=moduleRows.find(m=>m.module_code==='scouting');
  const playersMod=moduleRows.find(m=>m.module_code==='players');
  if(!(prospectsMod?.enabled&&prospectsMod?.can_read)&&!(scoutingMod?.enabled&&scoutingMod?.can_read)){
    $('deniedText').textContent='Tu rol no tiene acceso a Fichajes ni Scouting.';show('deniedView');return;
  }
  ctx.canProspectsWrite=Boolean(prospectsMod?.enabled&&prospectsMod?.can_write);
  ctx.canScoutingRead=Boolean(scoutingMod?.enabled&&scoutingMod?.can_read);
  ctx.canScoutingWrite=Boolean(scoutingMod?.enabled&&scoutingMod?.can_write);
  ctx.canPlayersWrite=Boolean(playersMod?.enabled&&playersMod?.can_write);
  $('orgName').textContent=ctx.organization_name||'';
  $('roleBadge').textContent=ctx.is_owner?'Propietario':ctx.role;
  await Promise.all([loadProspects(),loadCategories()]);
  show('prospectsView');
}

async function loadCategories(){
  try{categories=await rpc('v2_player_categories',{organization_id:ctx.organization_id})||[];}catch{categories=[];}
  renderConvertCategories();
}
function renderConvertCategories(){const sel=$('convertCategory');if(!sel)return;const currentValue=sel.value;sel.innerHTML='<option value="">Por definir</option>';for(const c of categories){const o=document.createElement('option');o.value=c.id;o.textContent=c.name;sel.appendChild(o);}if(currentValue&&categories.some(c=>c.id===currentValue))sel.value=currentValue;}

async function loadProspects(){
  const [lista,viejos,enviados]=await Promise.all([
    rpc('v2_prospects',{organization_id:ctx.organization_id,status_filter:null}),
    rpc('v2_stale_prospects',{organization_id:ctx.organization_id}).catch(()=>[]),
    rpc('v2_prospect_messages',{organization_id:ctx.organization_id}).catch(()=>[]),
    rpc('v2_visoria_followup',{organization_id:ctx.organization_id}).then(r=>{seguimiento=r&&typeof r==='object'?r:{};}).catch(()=>{seguimiento={};}),
    rpc('v2_prospect_fichas',{organization_id:ctx.organization_id}).then(r=>{fichas=new Map((Array.isArray(r)?r:[]).map(o=>[o.id,o]));}).catch(()=>{fichas=new Map();}),
    cargaNumeros(),
    rpc('v2_prospect_signings',{organization_id:ctx.organization_id}).then(r=>{fichajesFecha=new Map((Array.isArray(r)?r:[]).map(o=>[o.id,o]));}).catch(()=>{fichajesFecha=new Map();})
  ]);
  prospects=Array.isArray(lista)?lista:[];
  olvidados=new Map((Array.isArray(viejos)?viejos:[]).map(o=>[o.id,o.days]));
  mensajesEnviados=new Map((Array.isArray(enviados)?enviados:[]).map(o=>[o.id,o.sent]));
  // La lista sólo consume MINIATURAS (~8 kB): la foto completa se firma al
  // abrir la ficha. Antes la lista no pintaba ninguna y el club veía puras
  // iniciales "hasta que entraba".
  prospects.forEach(p=>p.photo_url=null);
  populateFilterOptions();
  updateOrigenTabCounts();
  applyFilters();
  pintaMiniaturas().then(curaMiniaturasFaltantes);
}

async function pintaMiniaturas(){
  const paths=[...new Set(prospects.map(p=>p.photo_thumb_path).filter(Boolean))];
  if(!paths.length)return;
  try{
    const urls=await getSignedPhotoUrls(supabase,PHOTO_BUCKET,paths);
    prospects.forEach(p=>{p.photo_url=p.photo_thumb_path?(urls[p.photo_thumb_path]||null):null;});
    applyFilters();
  }catch(_){/* sin miniaturas la lista sigue con iniciales, como antes */}
}

/* Los prospectos que tienen foto pero NO miniatura.

   El formulario público nunca pudo subir la miniatura: el candado anónimo la
   rechazaba (arreglado en la migración d2). Medido el 01/10/2026: 22 de 23.
   Aquí se genera UNA vez, desde la foto completa, por quien puede escribir en
   Prospectos; queda guardada y de ahí en adelante la lista sólo baja ~8 kB.

   Va de uno en uno y en segundo plano: no detiene la pantalla, y si una foto
   falla se salta y se reintenta la próxima vez que alguien abra Captación. */
let curando=false;
async function curaMiniaturasFaltantes(){
  if(curando||!ctx?.canProspectsWrite)return;
  const faltan=prospects.filter(p=>p.photo_path&&!p.photo_thumb_path);
  if(!faltan.length)return;
  curando=true;
  try{
    for(const p of faltan){
      try{
        const firmada=await getRawSignedPhotoUrl(supabase,PHOTO_BUCKET,p.photo_path);
        if(!firmada)continue;
        const r=await fetch(firmada);if(!r.ok)continue;
        const blob=await r.blob();
        const local=URL.createObjectURL(blob);
        let thumb;
        try{
          const img=await new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=ko;i.src=local;});
          thumb=await encodeVariant(img,THUMB_MAX_SIDE,.75,THUMB_MAX_BYTES);
        }finally{URL.revokeObjectURL(local);forgetPhoto(PHOTO_BUCKET,p.photo_path);}
        const ruta=`organizations/${ctx.organization_id}/prospects/${p.id}/profile-thumb-${Date.now()}.${thumb.ext}`;
        const {error}=await supabase.storage.from(PHOTO_BUCKET).upload(ruta,thumb.blob,{contentType:thumb.mime,cacheControl:UPLOAD_CACHE_CONTROL,upsert:false});
        if(error)continue;
        await rpc('v2_set_prospect_photo_thumb',{organization_id:ctx.organization_id,prospect_id:p.id,thumb_path:ruta});
        p.photo_thumb_path=ruta;
        p.photo_url=await getSignedPhotoUrl(supabase,PHOTO_BUCKET,ruta);
        applyFilters();
      }catch(_){/* se reintenta la próxima vez */}
    }
  }finally{curando=false;}
}

function populateFilterOptions(){
  const campaign=$('campaignFilter'),source=$('sourceFilter');
  const keepCampaign=campaign.value,keepSource=source.value;
  const campaigns=[...new Set(prospects.map(p=>p.source_campaign).filter(Boolean))].sort((a,b)=>campaignName(a).localeCompare(campaignName(b),'es-MX'));
  const sources=[...new Set(prospects.map(p=>p.source_channel||p.source).filter(Boolean))].sort((a,b)=>sourceName(a).localeCompare(sourceName(b),'es-MX'));
  campaign.innerHTML='<option value="">Todas</option>';
  for(const c of campaigns){const o=document.createElement('option');o.value=c;o.textContent=campaignName(c);campaign.appendChild(o);}
  source.innerHTML='<option value="">Todos</option>';
  for(const s of sources){const o=document.createElement('option');o.value=s;o.textContent=sourceName(s);source.appendChild(o);}
  if(campaigns.includes(keepCampaign))campaign.value=keepCampaign;
  if(sources.includes(keepSource))source.value=keepSource;
}

function baseScoped(){
  const type=$('typeFilter').value,campaign=$('campaignFilter').value,source=$('sourceFilter').value;
  return prospectsEnTab().filter(p=>(!type||p.registration_type===type)&&(!campaign||p.source_campaign===campaign)&&(!source||(p.source_channel||p.source)===source)&&cumpleOrigen(p)&&cumpleFiltroVisoria(p));
}
function cumpleOrigen(p){
  if(!origenFiltro)return true;
  if(origenFiltro.tipo==='persona')return recomendoA(p,origenFiltro.grupo);
  const k=String(p.source_channel||p.source||'').trim();
  return origenFiltro.grupo.valor?k.toLowerCase()===origenFiltro.grupo.valor.toLowerCase():!k;
}
function setActiveView(view){
  activeView=view;
  document.querySelectorAll('.pipeline-tab').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
}
function viewFiltered(){
  const rows=baseScoped();
  if(activeView==='pipeline')return rows.filter(p=>!terminalStatuses.has(p.status));
  if(activeView==='converted')return rows.filter(p=>p.status==='converted');
  if(activeView==='lost')return rows.filter(p=>p.status==='not_continuing');
  return rows;
}
function updateTabCounts(){
  const rows=baseScoped();
  const pipeline=rows.filter(p=>!terminalStatuses.has(p.status)).length,converted=rows.filter(p=>p.status==='converted').length,lost=rows.filter(p=>p.status==='not_continuing').length;
  $('tabCountPipeline').textContent=pipeline;
  $('tabCountConverted').textContent=converted;
  $('tabCountLost').textContent=lost;
  $('tabCountAll').textContent=rows.length;
}

function setViewMode(mode){
  viewMode=mode;
  $('viewList').classList.toggle('active',mode==='list');
  $('viewKanban').classList.toggle('active',mode==='kanban');
  $('prospectList').classList.toggle('hidden',mode!=='list');
  $('kanbanBoard').classList.toggle('hidden',mode!=='kanban');
  $('pipelineTabs').classList.toggle('hidden',mode==='kanban');
  document.querySelector('.campaign-overview')?.classList.toggle('hidden',mode==='kanban');
  applyFilters();
  if(mode==='kanban')$('resultCount').textContent=`${kanbanRows().length} en el tablero`;
}
function kanbanRows(){
  const q=$('searchProspect').value.trim().toLocaleLowerCase('es-MX');
  return baseScoped().filter(p=>{
    if(!q)return true;
    const hay=[nameOf(p),p.phone,p.email,p.guardian_name,p.category_interest,p.school_name,p.source_campaign,p.source_channel,p.purpose,p.referral_name]
      .filter(Boolean).join(' ').toLocaleLowerCase('es-MX');
    return hay.includes(q);
  });
}
function buildKanbanCard(p){
  const card=document.createElement('div');
  card.className=`kanban-card st-${p.status} ${overdue(p)||forgotten(p)?'overdue':''}`;
  card.dataset.id=p.id;
  const photoHtml=p.photo_url?`<img src="${p.photo_url}" alt="">`:`<span>${initials(p)}</span>`;
  const flag=forgotten(p)?`<span class="lead-badge danger">${safeHtml(forgottenLabel(p))}</span>`:needsContact(p)?'<span class="lead-badge alert">Sin contactar</span>':overdue(p)?'<span class="lead-badge danger">Vencido</span>':'<span></span>';
  card.innerHTML=`<div class="kanban-card-top"><span class="kanban-avatar"${fotoDe(p)}>${photoHtml}</span><div class="kanban-card-name"><strong>${safeHtml(nameOf(p)||'Sin nombre')}</strong><small>${safeHtml(p.category_interest||'Categoría por definir')}</small></div></div><div class="kanban-card-meta">${flag}<small>${p.next_action_at?fmtDateTime(p.next_action_at):fmtDate(p.created_at)}</small></div>`;
  card.addEventListener('click',()=>{if(card.dataset.dragged==='1'){card.dataset.dragged='0';return;}openProspect(p);});
  if(ctx.canProspectsWrite){
    const moveBtn=document.createElement('button');moveBtn.type='button';moveBtn.className='kanban-move-btn';moveBtn.textContent='⇄';moveBtn.setAttribute('aria-label',`Mover a ${nameOf(p)||'prospecto'} de etapa`);
    moveBtn.addEventListener('click',(e)=>{
      e.stopPropagation();
      closeAllKanbanMenus();
      const menu=document.createElement('div');menu.className='kanban-move-menu';
      KANBAN_STAGES.filter(st=>st.key!==p.status).forEach(st=>{
        const item=document.createElement('button');item.type='button';item.textContent=st.label;
        item.addEventListener('click',(ev)=>{ev.stopPropagation();menu.remove();moveProspectToStage(p,st.key);});
        menu.appendChild(item);
      });
      card.appendChild(menu);
      const closer=(ev)=>{if(!menu.contains(ev.target)){menu.remove();document.removeEventListener('pointerdown',closer,true);}};
      setTimeout(()=>document.addEventListener('pointerdown',closer,true),0);
    });
    card.querySelector('.kanban-card-top')?.appendChild(moveBtn);
    attachKanbanDrag(card,p);
  }
  return card;
}
function closeAllKanbanMenus(){document.querySelectorAll('.kanban-move-menu').forEach(m=>m.remove());}
function moveProspectToStage(p,newStage){
  if(newStage===p.status)return;
  if(newStage==='converted'){
    openProspect(p);
    if(!$('conversionSection').classList.contains('hidden'))fpPaso('inscribir');
  }else if(newStage==='not_continuing'){
    openProspect(p).then(()=>{$('prospectStatus').value='not_continuing';toggleLossReasonField();setTimeout(()=>$('lossReasonField')?.scrollIntoView({behavior:'smooth',block:'center'}),150);});
  }else{
    p.status=newStage;
    saveKanbanStatus(p,newStage);
  }
}
function renderKanban(){
  const board=$('kanbanBoard');if(!board)return;board.innerHTML='';
  const rows=kanbanRows();
  for(const stage of KANBAN_STAGES){
    const col=document.createElement('div');col.className='kanban-col';col.dataset.stage=stage.key;
    const stageRows=rows.filter(p=>p.status===stage.key);
    const head=document.createElement('div');head.className='kanban-col-head';head.innerHTML=`<strong>${stage.label}</strong><span class="kanban-col-count">${stageRows.length}</span>`;
    const body=document.createElement('div');body.className='kanban-col-body';body.dataset.stage=stage.key;
    for(const p of stageRows)body.appendChild(buildKanbanCard(p));
    col.append(head,body);board.appendChild(col);
  }
}
async function saveKanbanStatus(p,newStatus){
  try{
    await rpc('v2_update_prospect_followup',{organization_id:ctx.organization_id,prospect_id:p.id,status:newStatus,next_action_at:p.next_action_at||null,notes:p.notes||null,loss_reason:null});
    toast(`${nameOf(p)||'Prospecto'} → ${statusLabel[newStatus]||newStatus}`);
  }catch(e){toast(friendly(e));}
  finally{await loadProspects();}
}
function attachKanbanDrag(card,p){
  if(!ctx.canProspectsWrite)return;
  card.classList.add('draggable');
  let dragging=false,grabX=0,grabY=0,placeholder=null,originBody=null,startX=0,startY=0;
  function onMove(ev){
    const dx=ev.clientX-startX,dy=ev.clientY-startY;
    if(!dragging&&Math.hypot(dx,dy)>8){
      dragging=true;
      const rect=card.getBoundingClientRect();
      grabX=startX-rect.left;grabY=startY-rect.top;
      placeholder=document.createElement('div');placeholder.className='kanban-placeholder';placeholder.style.height=`${rect.height}px`;
      originBody=card.parentElement;
      originBody.insertBefore(placeholder,card);
      card.classList.add('dragging');
      card.style.width=`${rect.width}px`;
      card.style.position='fixed';card.style.zIndex='9995';
    }
    if(dragging){
      card.style.left=`${ev.clientX-grabX}px`;card.style.top=`${ev.clientY-grabY}px`;
      document.querySelectorAll('.kanban-col-body.drag-over').forEach(el=>el.classList.remove('drag-over'));
      const under=document.elementFromPoint(ev.clientX,ev.clientY);
      const col=under?.closest('.kanban-col-body');
      if(col)col.classList.add('drag-over');
    }
  }
  function onUp(ev){
    card.removeEventListener('pointermove',onMove);
    card.removeEventListener('pointerup',onUp);
    card.removeEventListener('pointercancel',onUp);
    if(!dragging)return;
    document.querySelectorAll('.kanban-col-body.drag-over').forEach(el=>el.classList.remove('drag-over'));
    card.classList.remove('dragging');
    card.style.position='';card.style.left='';card.style.top='';card.style.width='';card.style.zIndex='';
    card.dataset.dragged='1';
    const under=document.elementFromPoint(ev.clientX,ev.clientY);
    const col=under?.closest('.kanban-col-body');
    placeholder?.remove();
    if(col&&col.dataset.stage&&col.dataset.stage!==p.status){
      const newStage=col.dataset.stage;
      (newStage==='converted'||newStage==='not_continuing'?originBody:col).appendChild(card);
      moveProspectToStage(p,newStage);
    }else{
      originBody.appendChild(card);
    }
    setTimeout(()=>{card.dataset.dragged='0';},250);
  }
  card.addEventListener('pointerdown',(ev)=>{
    if(ev.pointerType==='mouse'&&ev.button!==0)return;
    startX=ev.clientX;startY=ev.clientY;dragging=false;
    try{card.setPointerCapture(ev.pointerId);}catch{}
    card.addEventListener('pointermove',onMove);
    card.addEventListener('pointerup',onUp);
    card.addEventListener('pointercancel',onUp);
  });
}

function renderKpis(){
  const scoped=baseScoped();
  const total=scoped.length;
  const newCount=scoped.filter(needsContact).length;
  const trial=scoped.filter(p=>['trial_scheduled','trial_completed'].includes(p.status)).length;
  const converted=scoped.filter(p=>p.status==='converted').length;
  const overdueCount=scoped.filter(overdue).length;
  $('kpiCaptured').textContent=total;
  $('kpiNew').textContent=newCount;
  $('kpiTrial').textContent=trial;
  $('kpiConverted').textContent=converted;
  $('kpiConversion').textContent=total?`${Math.round((converted/total)*100)}%`:'0%';
  $('kpiOverdue').textContent=overdueCount;
  $('kpiForgotten').textContent=scoped.filter(forgotten).length;

  const stages={
    new:scoped.filter(p=>p.status==='new').length,
    contacted:scoped.filter(p=>p.status==='contacted').length,
    trial:scoped.filter(p=>['trial_scheduled','trial_completed'].includes(p.status)).length,
    converted
  };
  $('funnelNew').textContent=stages.new;
  $('funnelContacted').textContent=stages.contacted;
  $('funnelTrial').textContent=stages.trial;
  $('funnelConverted').textContent=stages.converted;
  renderSourceBreakdown(scoped);
  renderAttentionSummary(scoped);
}

function renderSourceBreakdown(rows){
  const box=$('sourceBreakdown');box.innerHTML='';
  const counts=new Map();
  for(const p of rows){const key=sourceName(p.source_channel||p.source);counts.set(key,(counts.get(key)||0)+1);}
  const ranked=[...counts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6);
  if(!ranked.length){const empty=document.createElement('span');empty.className='muted tiny';empty.textContent='Sin datos de origen.';box.appendChild(empty);return;}
  for(const [label,count] of ranked){
    const chip=document.createElement('button');chip.type='button';chip.className='source-chip';
    const name=document.createElement('span');name.textContent=label;
    const total=document.createElement('strong');total.textContent=String(count);
    chip.append(name,total);
    chip.addEventListener('click',()=>{const source=$('sourceFilter');const option=[...source.options].find(o=>o.value===label);if(option){source.value=label;applyFilters();}});
    box.appendChild(chip);
  }
}

function renderAttentionSummary(rows){
  const box=$('attentionSummary');box.innerHTML='';
  const items=[
    ['Olvidados +7 días',rows.filter(forgotten).length,'forgotten'],
    ['Sin contactar',rows.filter(needsContact).length,'needs_contact'],
    ['Seguimiento vencido',rows.filter(overdue).length,'overdue'],
    ['Próximas 48 h',rows.filter(upcoming).length,'upcoming']
  ];
  for(const [label,count,value] of items){const b=document.createElement('button');b.type='button';b.className=`attention-chip ${count?'hot':''}`;b.innerHTML=`<span>${label}</span><strong>${count}</strong>`;b.addEventListener('click',()=>{setActiveView('pipeline');$('urgencyFilter').value=value;applyFilters();});box.appendChild(b);}
}

// ¿Cómo nos conocieron? Barras horizontales de mayor a menor, un solo color,
// con el número escrito al lado. Tocar una barra filtra la lista.
function renderOrigen(){
  const box=$('origenBarras');if(!box)return;
  document.querySelectorAll('.origen-tabs button').forEach(b=>{const on=b.dataset.origen===origenVista;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));});
  const base=prospectsEnTab();
  const grupos=origenVista==='persona'?porRecomendador(base):porMedio(base);
  const recom=origenVista==='persona'?grupos.filter(g=>!g.sinNombre).reduce((n,g)=>n+g.total,0):0;
  $('origenTotal').textContent=origenVista==='persona'?`${recom} con nombre de quien recomendó`:`${base.length} registros`;
  const visibles=origenTodos?grupos:grupos.slice(0,6);
  const max=Math.max(1,...grupos.map(g=>g.total));
  box.innerHTML=visibles.length?visibles.map((g,i)=>{
    const activo=origenFiltro&&origenFiltro.tipo===origenVista&&origenFiltro.grupo.clave===g.clave&&Boolean(origenFiltro.grupo.sinNombre)===Boolean(g.sinNombre);
    return `<button type="button" role="listitem" class="origen-fila${activo?' activa':''}${g.sinNombre?' sin-nombre':''}" data-i="${i}" title="${safeHtml(g.nombre)}: ${g.total} registro${g.total===1?'':'s'}, ${g.fichados} fichado${g.fichados===1?'':'s'}">
      <span class="origen-nombre">${safeHtml(g.nombre)}</span>
      <span class="origen-pista"><i style="width:${Math.max(3,Math.round(g.total/max*100))}%"></i></span>
      <span class="origen-num"><b>${g.total}</b>${g.fichados?`<small>${g.fichados} fichado${g.fichados===1?'':'s'}</small>`:''}</span></button>`;
  }).join(''):'<p class="muted tiny">Todavía no hay registros con recomendación.</p>';
  box.querySelectorAll('.origen-fila').forEach(b=>b.addEventListener('click',()=>{
    const g=visibles[Number(b.dataset.i)];
    const mismo=origenFiltro&&origenFiltro.tipo===origenVista&&origenFiltro.grupo.clave===g.clave&&Boolean(origenFiltro.grupo.sinNombre)===Boolean(g.sinNombre);
    origenFiltro=mismo?null:{tipo:origenVista,grupo:g};
    if(origenFiltro)setActiveView('all');
    applyFilters();
    if(origenFiltro)$('prospectList')?.scrollIntoView({behavior:'smooth',block:'start'});
  }));
  $('origenMas').classList.toggle('hidden',grupos.length<=6);
  $('origenMas').textContent=origenTodos?'Ver menos':`Ver todos (${grupos.length})`;
}
function pintaFiltroOrigen(){
  document.querySelectorAll('#ordenLista button').forEach(b=>b.classList.toggle('active',b.dataset.orden===orden));
  let chip=$('origenChip');
  if(!origenFiltro){chip?.remove();return;}
  if(!chip){chip=document.createElement('button');chip.type='button';chip.id='origenChip';chip.className='origen-chip';$('prospectList').before(chip);chip.addEventListener('click',()=>{origenFiltro=null;applyFilters();});}
  chip.innerHTML=`${origenFiltro.tipo==='persona'?(origenFiltro.grupo.sinNombre?'Recomendación sin nombre':'Recomendó: '+safeHtml(origenFiltro.grupo.nombre)):'Medio: '+safeHtml(origenFiltro.grupo.nombre)} <span aria-hidden="true">×</span><span class="sr-only">Quitar filtro</span>`;
}

const EMPTY_MESSAGES={pipeline:'Sin pendientes: no hay prospectos activos con estos filtros.',converted:'Aún no hay convertidos con estos filtros.',lost:'Nadie marcado como "No continúa" con estos filtros.',all:'No hay prospectos con estos filtros.'};
function applyFilters(){pintaFiltrosVisoria();
  const status=$('statusFilter').value,q=$('searchProspect').value.trim().toLocaleLowerCase('es-MX'),urgency=$('urgencyFilter').value;
  filtered=viewFiltered().filter(p=>{
    if(status==='trial'){if(!['trial_scheduled','trial_completed'].includes(p.status))return false;}
    else if(status&&p.status!==status)return false;
    if(urgency==='forgotten'&&!forgotten(p))return false;
    if(urgency==='needs_contact'&&!needsContact(p))return false;
    if(urgency==='overdue'&&!overdue(p))return false;
    if(urgency==='upcoming'&&!upcoming(p))return false;
    if(!q)return true;
    const hay=[nameOf(p),p.phone,p.email,p.guardian_name,p.category_interest,p.school_name,p.source_campaign,p.source_channel,p.purpose,p.referral_name]
      .filter(Boolean).join(' ').toLocaleLowerCase('es-MX');
    return hay.includes(q);
  });
  filtered.sort((a,b)=>{
    if(orden==='recientes')return new Date(b.created_at||0)-new Date(a.created_at||0);
    const score=p=>forgotten(p)?-1:needsContact(p)?0:overdue(p)?1:upcoming(p)?2:3;
    const s=score(a)-score(b);if(s)return s;
    const an=a.next_action_at?new Date(a.next_action_at).getTime():Infinity;
    const bn=b.next_action_at?new Date(b.next_action_at).getTime():Infinity;
    if(an!==bn)return an-bn;
    return new Date(b.created_at||0)-new Date(a.created_at||0);
  });
  renderKpis();renderList();updateTabCounts();renderOrigen();pintaFiltroOrigen();
  if(viewMode==='list'){
    $('resultCount').textContent=`${filtered.length} resultado${filtered.length===1?'':'s'}`;
    $('prospectEmpty').textContent=EMPTY_MESSAGES[activeView]||EMPTY_MESSAGES.all;
  }
  if(viewMode==='kanban')renderKanban();
  updateFilterButton();
  renderFx();
}

function updateFilterButton(){
  const ids=['statusFilter','typeFilter','campaignFilter','sourceFilter','urgencyFilter'];
  ids.forEach(id=>{const el=$(id);if(el)el.classList.toggle('has-value',!!el.value);});
  document.querySelectorAll('.pill-group').forEach(group=>{const sel=$(group.dataset.for);if(!sel)return;group.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.value===sel.value));});
  const button=$('toggleProspectFilters');if(!button)return;
  const count=ids.filter(id=>$(id).value).length;
  button.querySelector('span').textContent=count?`Filtros · ${count}`:'Filtros';
  button.classList.toggle('active',count>0);
}

function makeBadge(text,cls='neutral'){const span=document.createElement('span');span.className=`lead-badge ${cls}`;span.textContent=text;return span;}
function renderList(){
  const list=$('prospectList');list.innerHTML='';$('prospectEmpty').classList.toggle('hidden',viewMode!=='list'||filtered.length>0);
  for(const p of filtered){
    const card=document.createElement('article');card.className=`prospect-row st-${p.status} ${overdue(p)||forgotten(p)?'overdue':''} ${needsContact(p)?'new-lead':''}`;
    const clickArea=document.createElement('button');clickArea.type='button';clickArea.className='prospect-open';
    const photo=document.createElement('span');photo.className=`prospect-card-photo ${p.photo_url?'has-photo':''}`;if(p.photo_url){const image=document.createElement('img');image.src=p.photo_url;image.alt=`Foto de ${nameOf(p)}`;photo.appendChild(image);Object.assign(photo.dataset,{fotoGrande:p.photo_path||'',fotoBucket:PHOTO_BUCKET,fotoNombre:nameOf(p)});}else{const mark=document.createElement('span'),missing=document.createElement('small');mark.textContent=initials(p);missing.textContent=p.photo_path?'':'Sin foto';photo.append(mark,missing);}
    const main=document.createElement('div');main.className='prospect-main';
    const strong=document.createElement('strong');strong.textContent=nameOf(p)||'Sin nombre';
    const sporting=document.createElement('div');sporting.className='prospect-sporting';
    const category=document.createElement('b');category.textContent=p.category_interest||'Categoría por definir';
    const age=ageOf(p),profile=document.createElement('span');profile.textContent=[typeLabel[p.registration_type]||'Prospecto',age!=null?`${age} años`:null,footLabel[p.dominant_foot]].filter(Boolean).join(' · ');
    sporting.append(category,profile);
    const contact=document.createElement('small');contact.textContent=[p.guardian_name,p.phone||p.email].filter(Boolean).join(' · ')||'Contacto pendiente';
    const badges=document.createElement('div');badges.className='lead-badges';
    badges.append(makeBadge(campaignName(p.source_campaign),'campaign'));
    if(esVisoria(p)){const s=segDe(p);
      if(s.tanner)badges.append(makeBadge(`Ya es Tanner${s.tanner.category?` · ${s.tanner.category}`:''}`,'tanner'));
      if(s.verdict)badges.append(makeBadge(s.verdict,/invitar/i.test(s.verdict)?'verdict-si':'source'));
      if(s.next)badges.append(makeBadge('Quiere la próxima','campaign'));
      else if(!s.arrived)badges.append(makeBadge('No llegó','warning'));}
    if(p.source_channel||p.source)badges.append(makeBadge(sourceName(p.source_channel||p.source),'source'));
    if(active(p)&&sent(p))badges.append(makeBadge(sent(p)>=3?'3 mensajes sin respuesta':`Mensaje ${sent(p)} de 3`,sent(p)>=3?'danger':'source'));
    if(forgotten(p))badges.append(makeBadge(forgottenLabel(p),'danger'));
    else if(needsContact(p))badges.append(makeBadge('Sin contactar','alert'));
    else if(overdue(p))badges.append(makeBadge('Seguimiento vencido','danger'));
    else if(upcoming(p))badges.append(makeBadge('Próxima acción','warning'));
    main.append(strong,sporting,contact,badges);
    const meta=document.createElement('div');meta.className='prospect-meta';
    const pipe=document.createElement('span');pipe.className=`pipeline ${p.status}`;pipe.textContent=statusLabel[p.status]||p.status;
    const small=document.createElement('small');const reg=haceCuanto(p.created_at);small.textContent=[reg?`Se registró ${reg}`:`Alta: ${fmtDate(p.created_at)}`,p.next_action_at?`Siguiente: ${fmtDateTime(p.next_action_at)}`:''].filter(Boolean).join(' · ');if(reg&&Date.now()-new Date(p.created_at).getTime()<86400000)small.classList.add('registro-hoy');
    meta.append(pipe,small);
    clickArea.append(photo,main,meta);clickArea.addEventListener('click',()=>openProspect(p));
    const actions=document.createElement('div');actions.className='lead-actions';
    const wa=waUrl(p.phone);
    if(wa){const a=document.createElement('a');a.className='whatsapp-action';a.href=wa;a.target='_blank';a.rel='noopener noreferrer';a.textContent='WhatsApp';a.setAttribute('aria-label',`Abrir WhatsApp de ${nameOf(p)}`);actions.appendChild(a);}
    if(ctx.canPlayersWrite&&ctx.canProspectsWrite&&p.status==='trial_completed'){const convert=document.createElement('button');convert.type='button';convert.className='convert-card-action';convert.textContent='Inscribir';convert.addEventListener('click',()=>{openProspect(p);fpPaso('inscribir');});actions.appendChild(convert);}
    const detail=document.createElement('button');detail.type='button';detail.className='secondary mini';detail.textContent='Ver ficha';detail.addEventListener('click',()=>openProspect(p));actions.appendChild(detail);
    card.append(clickArea,actions);list.appendChild(card);
  }
}

function addDetail(container,label,value){const item=document.createElement('div');item.className='detail-item';const l=document.createElement('span');l.textContent=label;const v=document.createElement('strong');v.textContent=value||'—';item.append(l,v);container.appendChild(item);}
async function renderProspectPhoto(p){const box=$('prospectPhotoBox');box.innerHTML='';Object.assign(box.dataset,{fotoGrande:p.photo_path||'',fotoBucket:PHOTO_BUCKET,fotoNombre:nameOf(p)});
  // Primero la miniatura (15 KB) para que se vea al instante; luego la grande.
  const pinta=u=>{if(current!==p||!u)return;let img=box.querySelector('img');if(!img){box.innerHTML='';img=document.createElement('img');img.alt=`Foto de ${nameOf(p)}`;box.appendChild(img);}img.src=u;};
  if(p.photo_path){const mark=document.createElement('strong'),label=document.createElement('small');mark.textContent=initials(p);label.textContent='Cargando foto…';box.append(mark,label);
    if(p.photo_thumb_path){try{pinta(await getSignedPhotoUrl(supabase,PHOTO_BUCKET,p.photo_thumb_path));}catch(_){/* sigue con la grande */}}}
  let url=null;if(p.photo_path){try{url=await getSignedPhotoUrl(supabase,PHOTO_BUCKET,p.photo_path);}catch(_){url=null;}}
  if(current!==p)return;
  if(url){pinta(url);return;}if(box.querySelector('img'))return;box.innerHTML='';if(!url){const mark=document.createElement('strong'),label=document.createElement('small');mark.textContent=initials(p);label.textContent='Sin fotografía';box.append(mark,label);return;}const img=document.createElement('img');img.src=url;img.alt=`Foto de ${nameOf(p)}`;box.appendChild(img);}
function renderProspectDetails(p){
  const box=$('prospectDetails');box.innerHTML='';
  const age=ageOf(p);addDetail(box,'Categoría',p.category_interest);addDetail(box,'Edad',age==null?null:`${age} años`);
  addDetail(box,'Perfil',typeLabel[p.registration_type]||'Registro');addDetail(box,'¿A qué viene?',p.purpose);
  addDetail(box,'Pierna',footLabel[p.dominant_foot]||p.dominant_foot);addDetail(box,'Escuela',p.school_name);
  addDetail(box,'Tutor',p.guardian_name);addDetail(box,'WhatsApp',p.phone);addDetail(box,'Correo',p.email);
  addDetail(box,'Campaña',campaignName(p.source_campaign));addDetail(box,'Se registró',fmtDate(p.created_at));
  const fi=fichas.get(p.id);if(fi){if(fi.firstClassOn)addDetail(box,'Pidió su primera clase',fxDiaLargo(new Date(`${fi.firstClassOn}T12:00:00`)));addDetail(box,'Ficha por WhatsApp',fi.whatsappAt?'Tocó enviarla':'No la ha enviado');}
  addDetail(box,'Origen',p.source_channel||p.source);if(p.referral_name)addDetail(box,'Recomendó',p.referral_name);if(p.public_message)addDetail(box,'Mensaje',p.public_message);
  if(p.status==='not_continuing'&&p.loss_reason)addDetail(box,'Motivo',p.loss_reason);
  if(p.assigned_user_name)addDetail(box,'Responsable',p.assigned_user_name);
  const badges=$('consentBadges');badges.innerHTML='';
  const data=document.createElement('span');data.className=`consent-badge ${p.data_consent?'ok':'warn'}`;data.textContent=p.data_consent?'Datos autorizados':'Consentimiento pendiente';
  const image=document.createElement('span');image.className=`consent-badge ${p.image_consent?'ok':'neutral'}`;image.textContent=p.image_consent?'Imagen autorizada':'Imagen solo control interno';
  const version=document.createElement('span');version.className='consent-badge neutral';version.textContent=p.privacy_notice_version?`Aviso ${p.privacy_notice_version}`:'Registro anterior';
  badges.append(data,image,version);
}
// h140d · En la ficha, el mismo botón único de la lista: sin "mensaje 1 de 3" ni etapas.
function renderDrawerActions(p){const wrap=$('drawerQuickActions');wrap.innerHTML='';const wa=waUrl(p.phone);if(wa){const a=document.createElement('a');a.className='whatsapp-action drawer-wa drawer-contactar';a.href=`${wa}${wa.includes('?')?'&':'?'}text=${encodeURIComponent(fxMensaje(p))}`;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Contactar por WhatsApp';wrap.appendChild(a);}}
const KNOWN_LOSS_REASONS=['Precio / costo','Distancia / ubicación','Se fue a otro club','Horarios no le acomodan','No contestó / se enfrió'];
function toggleLossReasonField(){
  const show=$('prospectStatus').value==='not_continuing';
  $('lossReasonField')?.classList.toggle('hidden',!show);
  $('fpFecha').classList.toggle('hidden',$('prospectStatus').value!=='trial_scheduled');
  $('saveFollowup').classList.toggle('hidden',!show&&$('prospectStatus').value!=='trial_scheduled'&&$('fpNota').classList.contains('hidden'));
  fpPintaEtapas();
}
function setLossReasonValue(reason){
  const sel=$('lossReasonSelect'),custom=$('lossReasonCustom');if(!sel||!custom)return;
  if(reason&&KNOWN_LOSS_REASONS.includes(reason)){sel.value=reason;custom.classList.add('hidden');custom.value='';}
  else if(reason){sel.value='custom';custom.classList.remove('hidden');custom.value=reason;}
  else{sel.value='';custom.classList.add('hidden');custom.value='';}
}
function currentLossReasonValue(){
  const sel=$('lossReasonSelect'),custom=$('lossReasonCustom');if(!sel)return null;
  if(sel.value==='custom')return custom.value.trim()||null;
  return sel.value||null;
}
/* La ficha en tres pasos (24/12/2026). Presidencia: "parece un sistema... ahí
   es cuando ya inscribimos al niño: ¿el de dos o el de cuatro? ¿es portero o
   no? Terminar de definir sus datos, y ya es un Tanner". Un solo cajón:
     ver       → quién es, cómo va y su familia
     inscribir → sólo lo que falta decidir
     listo     → ya es Tanner y qué sigue */
// Un camino, no un estatus: cada paso se marca con un toque.
const FP_ETAPAS=[['new','Se registró'],['contacted','Ya hablamos'],['trial_scheduled','Clase agendada'],['trial_completed','Ya vino']];
const POSICIONES=['Portero','Defensa','Mediocampista','Medio defensivo','Medio ofensivo','Delantero'];
let portero=null,pierna='',catAMano=false;
const primerNombre=p=>fxNombre(p).split(/\s+/)[0];
function fpPaso(paso){$('prospectDrawer').dataset.paso=paso;$('prospectDrawer').scrollTop=0;
  $('prospectName').textContent=current?(paso==='inscribir'?`Inscribir a ${primerNombre(current)}`:fxNombre(current)):'';$('prospectName').focus({preventScroll:true});}
function fpPintaEtapas(){const v=$('prospectStatus').value,va=FP_ETAPAS.findIndex(([k])=>k===v),puede=!!ctx?.canProspectsWrite;
  $('fpEtapas').innerHTML=FP_ETAPAS.map(([k,l],i)=>`<button type="button" data-etapa="${k}" aria-pressed="${k===v}" class="${i<=va?'hecho':''}"${puede?'':' disabled'}><i aria-hidden="true">${i<=va?'✓':i+1}</i>${l}</button>`).join('');
  $('fpNoSigue').setAttribute('aria-pressed',String(v==='not_continuing'));$('fpNoSigue').classList.toggle('hidden',!puede);
  const cita=$('nextAction').value?new Date($('nextAction').value):null;
  $('fpSigue').textContent={new:'Sigue: escríbele a su familia.',contacted:'Sigue: agenda su clase.',trial_scheduled:cita?`Viene el ${fxDiaLargo(cita)}.`:'Falta ponerle día a su clase.',trial_completed:'Ya vino a entrenar. Sólo falta inscribirlo.',not_continuing:'No continúa.'}[v]||'';}
/* Lo que falta para inscribirlo, dicho antes de que lo descubra a medias. */
function fpPendientes(p){
  const faltan=[!p.birth_date&&'cuándo nació',!p.dominant_foot&&'su pierna'].filter(Boolean),c=categories.find(x=>x.id===$('convertCategory').value);
  const filas=[['Sus datos',faltan.length?`Falta ${faltan.join(' y ')}`:'Completos',!faltan.length],['Su categoría',c?`${c.name}, ${$('fpCatPor').textContent}`:'Falta elegirla',!!c]];
  filas.push(fichaje?.packages?.length?['Su paquete',portero===null?'Falta si es jugador o portero y cuántos días viene':`Falta cuántos días viene${portero?' · es portero':''}`,false]:['Su cuota','Se pone al inscribirlo',false]);
  const n=filas.filter(f=>!f[2]).length;
  $('fpListaT').textContent=n===1?'Le falta 1 cosa para ser Tanner':`Le faltan ${n} cosas para ser Tanner`;
  $('fpPend').innerHTML=filas.map(([a,b,ok])=>`<button type="button" class="${ok?'ok':'falta'}" data-pend><i aria-hidden="true">${ok?'✓':'!'}</i><span><b>${esc(a)}</b><small>${esc(b)}</small></span><em aria-hidden="true">›</em></button>`).join('');
}
function fpEligeEtapa(k){
  const sel=$('prospectStatus');if(sel.value===k)return;
  sel.value=k;msg('followupMessage');
  // La cita ya pasó: que no se quede como pendiente vencido.
  if(k==='trial_completed'&&$('nextAction').value&&new Date($('nextAction').value)<new Date())$('nextAction').value='';
  toggleLossReasonField();
  if(k==='trial_scheduled')$('nextAction').focus();else if(k==='not_continuing')$('lossReasonSelect').focus();else saveFollowup();
}
function fpFamilia(p){
  const wa=waUrl(p.phone),l=[[p.guardian_name||'Sin nombre',p.phone||'Sin teléfono',wa]];
  if(p.purpose)l.push(['Viene a',p.purpose]);
  const f=fichas.get(p.id)?.firstClassOn;if(f)l.push(['Pidió venir',fxDiaLargo(new Date(`${f}T12:00:00`))]);
  l.push(p.referral_name?['Lo recomendó',p.referral_name]:['Nos conoció por',sourceName(p.source_channel||p.source)]);
  $('fpFamilia').innerHTML=l.map(([a,b],i)=>`<p${i?'':' class="fp-tutor"'}><span>${esc(a)}</span><b>${esc(b)}</b></p>`).join('');
}
function categoriaPorEdad(nace){const a=ageOf({birth_date:nace});return a==null?null:categories.find(c=>c.min_age!=null&&c.max_age!=null&&a>=c.min_age&&a<=c.max_age)||null;}
function fpCategoria(p){
  // La que pidió la familia puede ya no existir (T8): entonces manda su edad.
  const pedida=categories.find(c=>String(c.name||'').toLocaleLowerCase('es-MX')===String(p.category_interest||'').toLocaleLowerCase('es-MX')),c=pedida||categoriaPorEdad(p.birth_date||$('fpNace').value);
  $('convertCategory').value=c?.id||'';$('fpCatPor').textContent=pedida?'la de su registro':c?'por su edad':'elígela';
}
function fpPosiciones(){const sel=$('convertPosition'),v=sel.value,q=!$('fpPorteroBox').classList.contains('hidden');
  sel.innerHTML='<option value="">Por definir</option>'+POSICIONES.filter(x=>!q||x!=='Portero').map(x=>`<option>${x}</option>`).join('');sel.value=v;if(sel.selectedIndex<0)sel.value='';
  $('fpPosCampo').classList.toggle('hidden',q&&portero===true);
  document.querySelectorAll('#fpPortero [data-portero]').forEach(b=>b.setAttribute('aria-checked',String(portero===(b.dataset.portero==='si'))));}
const posicionElegida=()=>!$('fpPorteroBox').classList.contains('hidden')&&portero===true?'Portero':$('convertPosition').value||null;
function fpPintaPierna(){$('fpPierna').innerHTML=Object.entries(footLabel).map(([k,l])=>`<button type="button" role="radio" data-pierna="${k}" aria-checked="${k===pierna}">${l}</button>`).join('');}
function fpFaltan(p){const nace=!p.birth_date,pie=!p.dominant_foot;$('fpFalta').classList.toggle('hidden',!nace&&!pie);$('fpNaceCampo').classList.toggle('hidden',!nace);$('fpPiernaCampo').classList.toggle('hidden',!pie);
  $('fpFalta').querySelector('h3').textContent=nace&&pie?'Le faltan dos datos':'Le falta un dato';}
// Sin fecha de nacimiento la base no lo deja entrar: se pide aquí y se guarda.
async function fpCompleta(){const p=current,n=!p.birth_date?$('fpNace').value:'',f=!p.dominant_foot?pierna:'';if(!n&&!f)return;
  await rpc('v2_complete_prospect',{organization_id:ctx.organization_id,prospect_id:p.id,birth_date:n||null,dominant_foot:f||null});if(n)p.birth_date=n;if(f)p.dominant_foot=f;}
function fpFaltaNacer(){if(current.birth_date||$('fpNace').value)return false;msg('convertMessage','Falta cuándo nació: sin eso no se puede inscribir.');$('fpFalta').scrollIntoView({block:'start'});return true;}
function fpBoton(){const k=fichaje?.packages?.length?paquetesDeCategoria().find(x=>x.code===paqElegido):null,b=$('convertBeca').checked&&$('convertBecaFee').value!==''?Number($('convertBecaFee').value):null;
  $('convertProspect').textContent=k&&k.price!=null?`Inscribir · ${pesosMx(b??k.price)} al mes`:'Inscribir';
  // Palomita en lo contestado y, junto al botón, lo que todavía falta.
  const con=!!fichaje?.packages?.length,nace=!!(current?.birth_date||$('fpNace').value),pie=!!(current?.dominant_foot||pierna),q=!$('fpPorteroBox').classList.contains('hidden');
  const marca=(id,ok)=>$(id).classList.toggle('listo',!!ok);
  marca('fpFalta',nace&&pie);marca('fpCatBox',$('convertCategory').value);marca('fpPorteroBox',portero!==null);marca('convertPaqBox',k);marca('fpNumBox',$('convertJersey').value);
  const f=[!nace&&'cuándo nació',con&&!$('convertCategory').value&&'su categoría',q&&portero===null&&'si es jugador o portero',con&&!k&&'cuántos días viene'].filter(Boolean);
  $('fpTeFalta').textContent=f.length?`Falta: ${f.join(', ')}`:$('convertJersey').value?'Todo listo para inscribirlo':'Escoge su número, o ponlo después';$('fpTeFalta').classList.toggle('ok',!f.length);
  // La barra de arriba se llena con cada respuesta; al completarse, el botón se enciende.
  const c=fpTarjetas(),n=c.filter(x=>x.classList.contains('listo')).length,barra=$('fpNivel');barra.setAttribute('aria-valuemax',c.length);barra.setAttribute('aria-valuenow',n);barra.innerHTML=c.map((_,i)=>`<i class="${i<n?'lleno':''}"></i>`).join('');
  $('convertProspect').classList.toggle('prendido',con&&!f.length);fpCamiseta();}
const fpTarjetas=()=>['fpFalta','fpCatBox','fpPorteroBox','convertPaqBox','fpNumBox'].map($).filter(x=>!x.classList.contains('hidden'));
function fpCamiseta(){const n=$('convertJersey').value.trim();$('fpNumTxt').textContent=!n?'Toca el que más le guste. Éstos están libres.':tablero?.canReserved?`¡El ${n} es suyo!`:`¡Va el ${n}! Falta aprobación del club.`;$('fpCamisaNum').textContent=n||'?';$('fpCamisaNom').textContent=current?primerNombre(current).slice(0,11).toLocaleUpperCase('es-MX'):'';}
// Contestas y te lleva a lo que sigue: nadie tiene que buscar.
function fpAvanza(desde){navigator.vibrate?.(12);const c=fpTarjetas(),sig=c.find(x=>!x.classList.contains('listo'))||$('fpNumBox');
  if(sig.id!==desde)sig.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:sig.id==='fpNumBox'?'start':'center'});}
function fpFiesta(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;navigator.vibrate?.([20,60,40]);const h=$('fpListo').querySelector('.fp-heroe');
  h.insertAdjacentHTML('beforeend',`<div class="fp-confeti" aria-hidden="true">${Array.from({length:28},(_,i)=>`<i style="left:${(i*37)%100}%;animation-delay:${(i%7)*.09}s;--g:${(i%2?1:-1)*(200+i*23)}deg"></i>`).join('')}</div>`);setTimeout(()=>h.querySelector('.fp-confeti')?.remove(),3200);}
function fpListo(p,id,detalle){
  const ficha=`/tanner/?id=${encodeURIComponent(id)}`,nino=primerNombre(p),tutor=nombrePropio(p.guardian_name),wa=waUrl(p.phone);
  const hola=`Hola${tutor?` ${tutor}`:''}, ¡bienvenidos a ${nombreDelClub(ctx)}! ${nino} ya quedó inscrito. Cualquier duda, aquí estamos.`;
  $('fpListo').innerHTML=`<div class="fp-heroe">${esTannery({name:ctx.organization_name})?'<img class="fp-escudo" src="/brand/crest-gold.png" alt="">':''}<span class="fp-foto">${p.photo_url?`<img src="${esc(p.photo_url)}" alt="">`:esc(initials(p))}</span><h2 tabindex="-1">${esc(nino)} ya es Tanner</h2><p>${esc(detalle)}</p></div>
    <section class="fp-tarjeta"><h3>¿Qué sigue?</h3><div class="fp-sigue"><a href="${ficha}">Ver su cuenta y cobrar<i aria-hidden="true">›</i></a>${wa?`<a href="${esc(`${wa}${wa.includes('?')?'&':'?'}text=${encodeURIComponent(hola)}`)}" target="_blank" rel="noopener noreferrer">Dar la bienvenida por WhatsApp<i aria-hidden="true">›</i></a>`:''}</div></section>
    <footer class="fp-pie"><button type="button" class="fp-claro" data-fp-otro>Regresar a Fichajes</button><a class="fp-oro" href="${ficha}">Ver su ficha</a></footer>`;
  fpPaso('listo');fpFiesta();$('fpListo').querySelector('h2').focus({preventScroll:true});
}
function prepareConversion(p){
  const allowed=ctx.canPlayersWrite&&ctx.canProspectsWrite&&p.status!=='converted';
  $('conversionSection').classList.toggle('hidden',!allowed);$('irInscribir').classList.toggle('hidden',!allowed);$('irInscribir').textContent=`Inscribir a ${primerNombre(p)}`;
  msg('convertMessage');$('fpLista').classList.toggle('hidden',!allowed);if(!allowed)return;
  $('fpNace').max=todayLocal();$('fpNace').value='';pierna='';catAMano=false;fpPintaPierna();fpFaltan(p);
  renderConvertCategories();fpCategoria(p);
  $('convertFee').value='';$('convertDate').value=todayLocal();$('convertJersey').value='';tablero=null;$('convertPosition').value='';
  portero=p.registration_type==='goalkeeper'?true:p.registration_type==='player'?false:null;
  pintaSugeridosNumero();paqElegido='';$('convertBeca').checked=false;$('convertBecaFee').value='';$('convertBecaReason').value='';fpPendientes(p);preparaPaquetes().then(()=>{if(current===p)fpPendientes(p);});
}
/* Número al fichar (08/10/2026): debajo del campo salen los libres de la
   categoría elegida, a un toque; "Elegir" abre la cancha completa. Antes era
   un campo de texto y había que ir a Jugadores a ver cuáles estaban libres. */
function categoriaParaFichar(){const sel=$('convertCategory');return sel&&sel.value?(sel.options[sel.selectedIndex]?.textContent||''):'';}
let sugeridosSeq=0;
/* El número se escoge como en un videojuego: salen TODOS los libres, se toca
   uno y ya trae su camiseta. El 7 y el 10 (premio) no salen; Presidencia los
   destapa. Lo que elige otra persona queda por aprobar (24/12/2026). */
let tablero=null,verPremio=false;
async function pintaSugeridosNumero(){
  const box=$('convertJerseySug');if(!box)return;
  const cat=categoriaParaFichar(),seq=++sugeridosSeq,campo=$('convertJersey');
  tablero=null;verPremio=false;fpCamiseta();
  if(!cat){box.innerHTML='<p class="fp-nota">Elige su categoría para ver los números libres.</p>';return;}
  box.innerHTML='<p class="fp-nota">Buscando libres…</p>';
  try{const t=await tableroDorsales({rpc,organizationId:ctx.organization_id,category:cat});if(seq!==sugeridosSeq)return;tablero={cat,...t};
    // Al cambiar de categoría conserva el que escogió, si allá también está libre.
    if(t.taken.some(x=>String(x.number)===campo.value))campo.value='';pintaNumeros();fpBoton();}
  catch(_){if(seq===sugeridosSeq)box.innerHTML='<p class="fp-nota">No se pudieron revisar los números. Se lo pones después en su ficha.</p>';}
}
function pintaNumeros(){
  const t=tablero;if(!t)return;const v=$('convertJersey').value,b=(n,x='')=>`<button type="button" class="${x}" data-num="${esc(n)}" aria-pressed="${n===v}">${esc(n)}</button>`;
  const duenos=new Set(t.taken.map(x=>String(x.number))),premio=t.canReserved?t.reserved.filter(n=>!duenos.has(n)):[];if(premio.includes(v))verPremio=true;
  $('convertJerseySug').innerHTML=libresDe(t.taken,99).map(n=>b(n)).join('')+(premio.length?verPremio?premio.map(n=>b(n,'premio')).join(''):'<button type="button" class="ver-premio" data-premio>Dar un número premio</button>':'');
  fpCamiseta();
}
function fpEligeNumero(e){
  if(e.target.closest('[data-premio]')){verPremio=true;pintaNumeros();$('convertJerseySug').querySelector('.premio')?.focus();return;}
  const x=e.target.closest('[data-num]');if(!x)return;const campo=$('convertJersey');campo.value=campo.value===x.dataset.num?'':x.dataset.num;
  $('convertJerseySug').querySelectorAll('[data-num]').forEach(y=>y.setAttribute('aria-pressed',String(y.dataset.num===campo.value)));fpBoton();
  if(!campo.value)return;navigator.vibrate?.(18);const c=$('fpNumBox').querySelector('.fp-camisa');c.classList.remove('salta');void c.offsetWidth;c.classList.add('salta');
  $('fpNumBox').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
}
/* Presidencia aprueba aquí mismo los números que escogieron al inscribir. */
async function cargaNumeros(){
  const box=$('fxNumeros');let l=[];try{l=await rpc('v2_jersey_pending',{organization_id:ctx.organization_id});}catch(_){l=[];}
  l=Array.isArray(l)?l:[];box.classList.toggle('hidden',!l.length);
  box.innerHTML=l.length?`<h2>${l.length===1?'1 número por aprobar':`${l.length} números por aprobar`}</h2>${l.map(x=>`<article data-num-de="${esc(x.playerId)}" data-cat="${esc(x.category||'')}" data-nom="${esc(x.name)}"><b>${esc(x.number)}</b><span>${esc(x.name)}<small>${esc(x.category||'')}</small></span><button type="button" data-num-cambia>Cambiar</button><button type="button" class="si" data-num-aprueba>Aprobar</button></article>`).join('')}<p class="inline-message hidden" id="fxNumMsg" role="alert"></p>`:'';
}
async function resuelveNumero(e){
  const b=e.target.closest('button'),a=b?.closest('[data-num-de]');if(!a)return;msg('fxNumMsg');const id=a.dataset.numDe;
  try{
    if(b.hasAttribute('data-num-aprueba')){b.disabled=true;await rpc('v2_approve_jersey',{organization_id:ctx.organization_id,player_id:id,number:a.querySelector('b').textContent});}
    else{const n=await elegirDorsal({rpc,organizationId:ctx.organization_id,category:a.dataset.cat,nombre:a.dataset.nom.split(/\s+/)[0]});if(!n)return;b.disabled=true;await rpc('v2_assign_jersey',{organization_id:ctx.organization_id,player_id:id,number:n});}
    await cargaNumeros();
  }catch(err){b.disabled=false;msg('fxNumMsg',friendly(err));}
}
// Semana muestra (TC-016): solo 1 vez por jugador. Se detecta en el cliente
// porque la lista completa de prospectos ya está cargada — mismo teléfono,
// "Clase muestra" antes, sin necesidad de ir al servidor.
function semanaMuestraPrevia(p){
  if(!/muestra/i.test(p.purpose||''))return null;
  const tel=String(p.phone||'').replace(/\D/g,'');if(!tel)return null;
  const prev=prospects.filter(x=>x.id!==p.id&&/muestra/i.test(x.purpose||'')&&String(x.phone||'').replace(/\D/g,'')===tel&&new Date(x.created_at)<new Date(p.created_at));
  if(!prev.length)return null;
  prev.sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
  return prev[0];
}
function renderMuestraAviso(p){
  const box=$('muestraAviso');if(!box)return;
  const previo=semanaMuestraPrevia(p);
  if(!previo){box.classList.add('hidden');box.innerHTML='';return;}
  box.innerHTML=`<strong>Ya usó su semana muestra antes</strong><span>${esc(nameOf(previo)||'Mismo teléfono')} · ${esc(fmtDate(previo.created_at))}. Según el reglamento (TC-016) solo se usa una vez por jugador.</span>`;
  box.classList.remove('hidden');
}
async function openProspect(p){
  current=p;{const a=ageOf(p);$('prospectMeta').textContent=[a==null?'':`${a} ${a===1?'año':'años'}`,p.registration_type==='goalkeeper'?'Portero':'',p.dominant_foot==='both'?'Las dos piernas':footLabel[p.dominant_foot]||''].filter(Boolean).join(' · ')||'Sin datos todavía';}
  $('fpCat').textContent=(categories.find(c=>c.name===p.category_interest)||categoriaPorEdad(p.birth_date))?.name||'';$('fpEscudo').classList.toggle('hidden',!esTannery({name:ctx.organization_name}));$('fpTodo').open=false;$('fpNota').classList.toggle('hidden',!p.notes);$('fpNotaBtn').classList.toggle('hidden',!!p.notes||!ctx.canProspectsWrite);
  renderMuestraAviso(p);
  $('prospectStatus').value=p.status||'new';$('nextAction').value=p.next_action_at?localDateTimeValue(p.next_action_at):'';$('prospectNotes').value=p.notes||'';
  setLossReasonValue(p.loss_reason||null);toggleLossReasonField();
  $('saveFollowup').disabled=!ctx.canProspectsWrite;msg('followupMessage');renderProspectDetails(p);renderDrawerActions(p);fpFamilia(p);prepareConversion(p);
  $('fpSeguimiento').classList.toggle('hidden',p.status==='converted');
  {const id=fichajesFecha.get(p.id)?.playerId;$('fpVerFicha').classList.toggle('hidden',!id);if(id)$('fpVerFicha').href=`/tanner/?id=${encodeURIComponent(id)}`;}
  const scoutingLink=$('openProspectScouting');if(scoutingLink){const params=new URLSearchParams({prospect:p.id,name:nameOf(p),category:p.category_interest||'',type:p.registration_type||''});scoutingLink.href=`/scouting/?${params}`;scoutingLink.classList.toggle('hidden',!ctx.canScoutingWrite);}
  $('deleteProspectSection')?.classList.toggle('hidden',!ctx.is_owner);$('deleteProspectConfirm')?.classList.add('hidden');$('deleteProspect')?.classList.remove('hidden');msg('deleteProspectMessage');
  // "Le das click a los fichajes y algunos no abren" (08/12/2026): la ficha
  // esperaba a bajar la foto COMPLETA (hasta 3.4 MB) y el historial de scouting
  // antes de abrirse; con la red lenta parecía que no pasaba nada, y si algo
  // fallaba no se abría nunca. Ahora se abre al instante y eso llega después.
  $('prospectBackdrop').classList.remove('hidden');$('prospectDrawer').classList.remove('hidden');$('prospectDrawer').setAttribute('aria-hidden','false');fpPaso('ver');
  await Promise.allSettled([renderProspectPhoto(p),loadScoutingHistory(p)]);
}
function closeProspect(){current=null;$('prospectBackdrop').classList.add('hidden');$('prospectDrawer').classList.add('hidden');$('prospectDrawer').setAttribute('aria-hidden','true');}

/* Reporte de conversión: se calcula en el navegador sobre los prospectos ya cargados
   (todas las etapas, sin filtro de fecha por ahora) — no hace falta un RPC nuevo porque
   v2_prospects ya trae status, loss_reason y assigned_user_name. */
function groupConversionStats(list,keyFn){
  const map=new Map();
  for(const p of list){
    const key=keyFn(p)||'Sin especificar';
    if(!map.has(key))map.set(key,{key,total:0,converted:0,lost:0,active:0});
    const g=map.get(key);g.total++;
    if(p.status==='converted')g.converted++;
    else if(p.status==='not_continuing')g.lost++;
    else g.active++;
  }
  return [...map.values()].map(g=>({...g,rate:g.total?Math.round((g.converted/g.total)*100):0})).sort((a,b)=>b.total-a.total);
}
function lossReasonStats(list){
  const lost=list.filter(p=>p.status==='not_continuing'),total=lost.length,map=new Map();
  for(const p of lost){const key=p.loss_reason||'Sin especificar';map.set(key,(map.get(key)||0)+1);}
  return [...map.entries()].map(([reason,count])=>({reason,count,pct:total?Math.round((count/total)*100):0})).sort((a,b)=>b.count-a.count);
}
function renderConversionTable(boxId,rows){
  const box=$(boxId);if(!box)return;
  box.innerHTML=rows.length?rows.map(r=>`<tr><td>${safeHtml(r.key)}</td><td>${r.total}</td><td>${r.converted}</td><td>${r.lost}</td><td>${r.rate}%</td></tr>`).join(''):'<tr><td colspan="5" class="mini-empty">Sin datos.</td></tr>';
}
function safeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function openReport(){
  const summary=$('reportSummary');
  const total=prospects.length,converted=prospects.filter(p=>p.status==='converted').length,lost=prospects.filter(p=>p.status==='not_continuing').length,active=total-converted-lost;
  const rate=total?Math.round((converted/total)*100):0;
  summary.innerHTML=`<article class="kpi-card"><span>Total</span><strong>${total}</strong></article><article class="kpi-card success"><span>Fichados</span><strong>${converted}</strong></article><article class="kpi-card danger"><span>No continúa</span><strong>${lost}</strong></article><article class="kpi-card"><span>En proceso</span><strong>${active}</strong></article><article class="kpi-card attention"><span>Tasa de conversión</span><strong>${rate}%</strong></article>`;
  renderConversionTable('reportByChannel',groupConversionStats(prospects,p=>sourceName(p.source_channel||p.source)));
  renderConversionTable('reportByCampaign',groupConversionStats(prospects,p=>campaignName(p.source_campaign)));
  renderConversionTable('reportByScout',groupConversionStats(prospects,p=>p.assigned_user_name||'Sin asignar'));
  const reasons=lossReasonStats(prospects),reasonsBox=$('reportLossReasons');
  reasonsBox.innerHTML=reasons.length?`<table><thead><tr><th>Motivo</th><th>Prospectos</th><th>% de "no continúa"</th></tr></thead><tbody>${reasons.map(r=>`<tr><td>${safeHtml(r.reason)}</td><td>${r.count}</td><td>${r.pct}%</td></tr>`).join('')}</tbody></table>`:'<p class="mini-empty">Aún no hay prospectos marcados como "No continúa".</p>';
  $('reportBackdrop').classList.remove('hidden');$('reportDrawer').classList.remove('hidden');$('reportDrawer').setAttribute('aria-hidden','false');
}
function closeReport(){$('reportBackdrop').classList.add('hidden');$('reportDrawer').classList.add('hidden');$('reportDrawer').setAttribute('aria-hidden','true');}

async function deleteProspect(){
  if(!current||!ctx.is_owner)return;
  const prospect=current,button=$('confirmDeleteProspect');button.disabled=true;button.textContent='Eliminando…';msg('deleteProspectMessage');
  try{
    const result=await rpc('v2_delete_prospect',{organization_id:ctx.organization_id,prospect_id:prospect.id});
    closeProspect();await loadProspects();
    if(result?.photoPath&&result?.photoBucket===PHOTO_BUCKET)await supabase.storage.from(PHOTO_BUCKET).remove([result.photoPath]);
    toast(`${nameOf(prospect)||'El prospecto'} se eliminó de Fichajes.`);
  }catch(e){msg('deleteProspectMessage',friendly(e));}
  finally{button.disabled=false;button.textContent='Sí, eliminar prospecto';}
}

async function saveFollowup(){
  if(!current||!ctx.canProspectsWrite)return;msg('followupMessage');
  const status=$('prospectStatus').value,lossReason=currentLossReasonValue();
  if(status==='not_continuing'&&!lossReason){msg('followupMessage','Selecciona el motivo por el que no continúa.');return;}
  const btn=$('saveFollowup');btn.disabled=true;
  try{const id=current.id;await rpc('v2_update_prospect_followup',{organization_id:ctx.organization_id,prospect_id:id,status,next_action_at:$('nextAction').value?new Date($('nextAction').value).toISOString():null,notes:$('prospectNotes').value.trim()||null,loss_reason:status==='not_continuing'?lossReason:null});msg('followupMessage','Guardado.','success');await loadProspects();if(current?.id!==id)return;current=prospects.find(p=>p.id===id)||current;renderDrawerActions(current);renderProspectDetails(current);toggleLossReasonField();if(status!=='not_continuing'&&status!=='trial_scheduled'&&!$('prospectNotes').value.trim())$('saveFollowup').classList.add('hidden');}catch(e){if(current)$('prospectStatus').value=current.status;toggleLossReasonField();msg('followupMessage',friendly(e));}finally{btn.disabled=!ctx.canProspectsWrite;}
}
/* Fichaje con paquete (h143, 21/12/2026). Presidencia: "fichaje con paquete".
   Con el Tarifario 2027 como fuente única, un Tanner nace con su paquete
   (categoría + días) y la cuota sale del tarifario: ya no se escribe a mano
   ni queda "por configurar". La beca la autoriza Presidencia y nunca baja del
   mínimo del tarifario. Clubes sin paquetes siguen con la cuota escrita. */
let fichaje=null,paqElegido='';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pesosMx=v=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0}).format(Number(v)||0);
async function preparaPaquetes(){
  if(fichaje===null){try{fichaje=await rpc('v2_fichaje_paquetes',{organization_id:ctx.organization_id,joined_at:$('convertDate').value||todayLocal()});}catch(_){fichaje={packages:[]};}
    // Si el mes que sigue cambia el precio, se dice antes de inscribir.
    const d=new Date(`${$('convertDate').value||todayLocal()}T12:00:00`),m=new Date(d.getFullYear(),d.getMonth()+1,1);
    if(fichaje?.packages?.length){try{const s=await rpc('v2_fichaje_paquetes',{organization_id:ctx.organization_id,joined_at:`${m.getFullYear()}-${String(m.getMonth()+1).padStart(2,'0')}-01`});fichaje.sigue={mes:new Intl.DateTimeFormat('es-MX',{month:'long'}).format(m),precios:new Map((s?.packages||[]).map(k=>[k.code,k.price]))};}catch(_){/* sin aviso */}}}
  pintaPaquetes();
}
function paquetesDeCategoria(){
  const cat=(fichaje?.categories||[]).find(c=>c.id===$('convertCategory').value);
  if(!cat)return [];
  const hay=(fichaje.packages||[]).some(k=>k.audience==='porteros');
  return (fichaje.packages||[]).filter(k=>!hay?k.audience===cat.group:portero===null?false:portero?k.audience==='porteros':k.audience===cat.group);
}
function pintaPaquetes(){
  const con=!!fichaje?.packages?.length;
  $('convertPaqBox').classList.toggle('hidden',!con);$('convertFeeLabel').classList.toggle('hidden',con);
  $('fpPorteroBox').classList.toggle('hidden',!(fichaje?.packages||[]).some(k=>k.audience==='porteros'));fpPosiciones();fpBoton();
  if(!con)return;
  const ops=paquetesDeCategoria();
  if(!ops.some(k=>k.code===paqElegido))paqElegido='';
  // Con categoría y puesto ya decididos basta "2 días"; si se repiten, el nombre completo.
  const dias=ops.every(k=>k.days)&&new Set(ops.map(k=>k.days)).size===ops.length;
  $('convertPaqs').innerHTML=ops.length?ops.map(k=>`<button type="button" role="radio" class="conv-paq-op" aria-checked="${k.code===paqElegido}" aria-label="${esc(k.name)}, ${k.price==null?'sin precio':`${pesosMx(k.price)} al mes`}" data-paq="${esc(k.code)}"><b>${dias?`<em>${k.days}</em> días`:esc(k.name)}</b><span>${k.price==null?'Sin precio':`${pesosMx(k.price)} al mes`}</span></button>`).join('')
    :`<p class="fp-nota">${!$('convertCategory').value?'Elige primero su categoría.':portero===null?'Dime primero si es jugador o portero.':'No hay paquetes para esta categoría. Agrégalos en Paquetes.'}</p>`;
  const k=ops.find(x=>x.code===paqElegido);
  const luego=k?fichaje.sigue?.precios.get(k.code):null;
  $('convertPaqTxt').innerHTML=k?`${luego!=null&&Number(luego)!==Number(k.price)?`<b>Desde ${esc(fichaje.sigue.mes)} paga ${pesosMx(luego)} al mes.</b> `:''}El primer mes se cobra proporcional.`:'';fpBoton();
  $('convertBecaSwitch').classList.toggle('hidden',!(fichaje.canScholarship&&k));
  $('convertBecaBox').classList.toggle('hidden',!(fichaje.canScholarship&&k&&$('convertBeca').checked));
  if(k)$('convertBecaFee').placeholder=k.scholarshipMin!=null?`Mínimo ${k.scholarshipMin}`:'Cuota con beca';
}
async function convertProspect(){
  if(fichaje?.packages?.length)return convertConPaquete();if(!current||!ctx.canPlayersWrite||!ctx.canProspectsWrite)return;msg('convertMessage');if(fpFaltaNacer())return;const btn=$('convertProspect');const feeRaw=$('convertFee').value;const fee=feeRaw===''?null:Number(feeRaw);if(fee!==null&&(!Number.isFinite(fee)||fee<0)){msg('convertMessage','La cuota debe ser 0 o mayor.');return;}if(!(await window.tosConfirm({kicker:'FICHAJES',title:`¿Inscribir a ${primerNombre(current)}?`,message:`${fxNombre(current)} pasa a ser Tanner con su foto y los datos de su registro.`,confirmText:'Sí, inscribir',cancelText:'Cancelar'})))return;btn.disabled=true;btn.textContent='Inscribiendo…';try{await fpCompleta();const id=await rpc('v2_convert_prospect_to_player',{organization_id:ctx.organization_id,prospect_id:current.id,category_id:$('convertCategory').value||null,monthly_fee:fee,joined_at:$('convertDate').value||todayLocal(),jersey_number:$('convertJersey').value.trim()||null,player_position:posicionElegida()});fpListo(current,id,[categoriaParaFichar(),fee!=null?`${pesosMx(fee)} al mes`:'Cuota por definir'].filter(Boolean).join(' · '));loadProspects().catch(()=>{});}catch(e){msg('convertMessage',friendly(e));}finally{btn.disabled=false;fpBoton();}}
async function convertConPaquete(){
  if(!current||!ctx.canPlayersWrite||!ctx.canProspectsWrite)return;msg('convertMessage');
  const k=paquetesDeCategoria().find(x=>x.code===paqElegido);
  if(fpFaltaNacer())return;
  if(!$('convertCategory').value){msg('convertMessage','Elige la categoría: de ella depende su paquete.');return;}
  if(portero===null&&!$('fpPorteroBox').classList.contains('hidden')){msg('convertMessage','Dime si es jugador o portero.');return;}
  if(!k){msg('convertMessage','Elige cuántos días viene: de ahí sale su cuota.');return;}
  if(k.price==null){msg('convertMessage',`${k.name} todavía no tiene precio. Ponle precio en Paquetes.`);return;}
  let beca=null,motivo=null;
  if(fichaje.canScholarship&&$('convertBeca').checked){
    beca=$('convertBecaFee').value===''?NaN:Number($('convertBecaFee').value);motivo=$('convertBecaReason').value.trim();
    if(!Number.isFinite(beca)||beca<0){msg('convertMessage','Escribe la cuota con beca.');return;}
    if(k.scholarshipMin!=null&&beca<Number(k.scholarshipMin)){msg('convertMessage',`Con beca, lo mínimo del tarifario es ${pesosMx(k.scholarshipMin)}.`);return;}
    if(beca>Number(k.price)){msg('convertMessage',`Con beca no puede pagar más que ${pesosMx(k.price)}.`);return;}
    if(motivo.length<5){msg('convertMessage','Escribe por qué tiene beca.');return;}
  }
  const cuota=beca??k.price;
  if(!(await window.tosConfirm({kicker:'FICHAJES',title:`¿Inscribir a ${primerNombre(current)}?`,message:`${fxNombre(current)} entra a ${categoriaParaFichar()} con ${k.name}: ${pesosMx(cuota)} al mes${beca!=null?' con beca':''}.`,confirmText:'Sí, inscribir',cancelText:'Cancelar'})))return;
  const btn=$('convertProspect');btn.disabled=true;btn.textContent='Inscribiendo…';const quien=current,num=$('convertJersey').value.trim(),cat=categoriaParaFichar();
  try{await fpCompleta();const id=await rpc('v2_convert_prospect_with_package',{organization_id:ctx.organization_id,prospect_id:current.id,category_id:$('convertCategory').value,package_code:k.code,joined_at:$('convertDate').value||todayLocal(),jersey_number:$('convertJersey').value.trim()||null,player_position:posicionElegida(),scholarship_fee:beca,scholarship_reason:motivo});
    fpListo(quien,id,[cat,num?`Número ${num}${tablero?.canReserved?'':' (falta aprobación del club)'}`:'',k.name,`${pesosMx(cuota)} al mes`].filter(Boolean).join(' · '));loadProspects().catch(()=>{});}
  catch(e){msg('convertMessage',friendly(e));}finally{btn.disabled=false;fpBoton();}
}
async function loadScoutingHistory(p=current){const box=$('scoutingHistory');box.innerHTML='';if(!ctx.canScoutingRead){box.innerHTML='<div class="empty">Sin acceso a Scouting.</div>';return;}if(!p)return;box.innerHTML='<div class="empty">Cargando evaluaciones…</div>';let rows;try{rows=await rpc('v2_scouting_reports',{organization_id:ctx.organization_id,prospect_id:p.id});}catch(_){if(current===p)box.innerHTML='<div class="empty">No se pudieron cargar las evaluaciones. Cierra y vuelve a abrir la ficha.</div>';return;}if(current!==p)return;box.innerHTML='';if(!rows?.length){box.innerHTML='<div class="empty">Aún no tiene evaluaciones deportivas.</div>';return;}for(const r of rows){const values=[r.technical_score,r.physical_score,r.tactical_score,r.mental_score].filter(v=>v!=null).map(Number);const avg=values.length?values.reduce((a,b)=>a+b,0)/values.length:0;const card=document.createElement('article');card.className='scout-card';const left=document.createElement('div'),right=document.createElement('div');const when=document.createElement('strong');when.textContent=fmtDateTime(r.observed_at);const where=document.createElement('span');where.textContent=`${r.observed_location||'Sin lugar'} · ${r.player_position||'Sin posición'}`;left.append(when,where);const score=document.createElement('b');score.textContent=avg?avg.toFixed(1):'—';const verdict=document.createElement('span');verdict.textContent=r.verdict||'Sin veredicto';right.append(score,verdict);card.append(left,right);box.appendChild(card);}}

function mountCaptureUx(){
  const link=document.createElement('link');link.rel='stylesheet';link.href='/v2/prospectos/ux.css?v=20260905e';document.head.appendChild(link);
  const filters=document.querySelector('.campaign-filters'),head=document.querySelector('.campaign-panel-head');
  if(filters&&head&&!$('prospectSearchBar')){
    const toolbar=document.createElement('div');toolbar.className='prospect-tools';toolbar.innerHTML='<label id="prospectSearchBar" class="prospect-search-bar"><span class="tos-icon tos-icon-search" aria-hidden="true"></span></label><button id="toggleProspectFilters" class="prospect-filter-toggle" type="button"><span>Filtros</span><i class="tos-icon tos-icon-chevron" aria-hidden="true"></i></button>';
    toolbar.querySelector('label').appendChild($('searchProspect'));head.after(toolbar);toolbar.after(filters);
    $('toggleProspectFilters').addEventListener('click',()=>{filters.classList.toggle('open');$('toggleProspectFilters').classList.toggle('open',filters.classList.contains('open'));});
  }
  const drawer=$('prospectDrawer');
  if(drawer&&!$('deleteProspectSection')){
    const section=document.createElement('section');section.id='deleteProspectSection';section.className='drawer-section prospect-danger hidden';section.innerHTML='<button id="deleteProspect" class="delete-prospect" type="button"><span class="tos-icon tos-icon-trash" aria-hidden="true"></span>Eliminar prospecto</button><div id="deleteProspectConfirm" class="delete-prospect-confirm hidden"><strong>¿Eliminar este prospecto?</strong><p>Se borrarán el registro de Fichajes y su fotografía. Si ya se convirtió en Tanner, su ficha de jugador permanecerá.</p><div><button id="cancelDeleteProspect" class="secondary" type="button">Cancelar</button><button id="confirmDeleteProspect" class="danger-action" type="button">Sí, eliminar prospecto</button></div><div id="deleteProspectMessage" class="inline-message hidden"></div></div>';$('fpTodo').appendChild(section);
  }
  if(!$('prospectToast')){const notice=document.createElement('div');notice.id='prospectToast';notice.className='prospect-toast';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');document.body.appendChild(notice);}
  updateFilterButton();
}

mountCaptureUx();

$('deleteProspect').addEventListener('click',()=>{$('deleteProspect').classList.add('hidden');$('deleteProspectConfirm').classList.remove('hidden');$('deleteProspectConfirm').scrollIntoView({behavior:'smooth',block:'nearest'});msg('deleteProspectMessage');});$('cancelDeleteProspect').addEventListener('click',()=>{$('deleteProspectConfirm').classList.add('hidden');$('deleteProspect').classList.remove('hidden');msg('deleteProspectMessage');});$('confirmDeleteProspect').addEventListener('click',deleteProspect);
for(const id of ['typeFilter','campaignFilter','sourceFilter'])$(id).addEventListener('change',applyFilters);
$('statusFilter').addEventListener('change',()=>{
  const v=$('statusFilter').value;
  if(v==='converted')setActiveView('converted');
  else if(v==='not_continuing')setActiveView('lost');
  else if(v&&activeView!=='all')setActiveView('pipeline');
  applyFilters();
});
$('urgencyFilter').addEventListener('change',()=>{if($('urgencyFilter').value)setActiveView('pipeline');applyFilters();});
document.querySelectorAll('.pill-group button').forEach(b=>{
  b.addEventListener('click',()=>{
    const group=b.closest('.pill-group'),sel=group&&$(group.dataset.for);
    if(!sel)return;
    sel.value=b.dataset.value;
    if(sel.id==='urgencyFilter'&&b.dataset.value)setActiveView('pipeline');
    applyFilters();
  });
});
$('searchProspect').addEventListener('input',applyFilters);
document.querySelectorAll('#ordenLista button').forEach(b=>b.addEventListener('click',()=>{orden=b.dataset.orden;try{localStorage.setItem('fichajesOrden',orden);}catch{}applyFilters();}));
document.querySelectorAll('.origen-tabs button').forEach(b=>b.addEventListener('click',()=>{origenVista=b.dataset.origen;origenTodos=false;renderOrigen();}));
$('origenMas').addEventListener('click',()=>{origenTodos=!origenTodos;renderOrigen();});
$('clearFilters').addEventListener('click',()=>{origenFiltro=null;for(const id of ['statusFilter','typeFilter','campaignFilter','sourceFilter','urgencyFilter'])$(id).value='';$('searchProspect').value='';setActiveView('pipeline');applyFilters();});
document.querySelectorAll('.pipeline-tab').forEach(btn=>btn.addEventListener('click',()=>{setActiveView(btn.dataset.view);applyFilters();}));
document.querySelectorAll('.origen-modo-tab').forEach(btn=>{
  btn.classList.toggle('active',btn.dataset.origenTab===origenTab);
  btn.setAttribute('aria-selected',String(btn.dataset.origenTab===origenTab));
  btn.addEventListener('click',()=>setOrigenTab(btn.dataset.origenTab));
});
$('visoriaFiltros')?.addEventListener('click',e=>{const b=e.target.closest('[data-filtro-visoria]');if(!b)return;filtroVisoria=b.dataset.filtroVisoria;applyFilters();});
$('viewList').addEventListener('click',()=>setViewMode('list'));
$('viewKanban').addEventListener('click',()=>setViewMode('kanban'));
document.querySelectorAll('.funnel-stage').forEach(btn=>btn.addEventListener('click',()=>{
  const stage=btn.dataset.stage;
  if(stage==='converted'){setActiveView('converted');$('statusFilter').value='';}
  else{setActiveView('pipeline');$('statusFilter').value=stage;}
  applyFilters();
}));
document.querySelectorAll('.kpi-card').forEach(btn=>btn.addEventListener('click',()=>{
  const kind=btn.dataset.kpi;$('statusFilter').value='';$('urgencyFilter').value='';
  if(kind==='forgotten'){setActiveView('pipeline');$('urgencyFilter').value='forgotten';}
  else if(kind==='needs_contact'){setActiveView('pipeline');$('urgencyFilter').value='needs_contact';}
  else if(kind==='overdue'){setActiveView('pipeline');$('urgencyFilter').value='overdue';}
  else if(kind==='trial'){setActiveView('all');$('statusFilter').value='trial';}
  else if(kind==='converted'){setActiveView('converted');}
  else{setActiveView('all');}
  applyFilters();
}));
$('refreshProspects').addEventListener('click',loadProspects);
$('closeProspect').addEventListener('click',closeProspect);$('prospectBackdrop').addEventListener('click',closeProspect);
$('convertJerseySug').addEventListener('click',fpEligeNumero);$('fxNumeros').addEventListener('click',resuelveNumero);$('convertCategory')?.addEventListener('change',()=>{catAMano=true;$('fpCatPor').textContent='';pintaSugeridosNumero();pintaPaquetes();});$('convertPaqs')?.addEventListener('click',e=>{const b=e.target.closest('[data-paq]');if(!b)return;paqElegido=b.dataset.paq;msg('convertMessage');pintaPaquetes();fpAvanza('convertPaqBox');});$('convertBeca')?.addEventListener('change',pintaPaquetes);$('convertBecaFee').addEventListener('input',fpBoton);$('convertDate')?.addEventListener('change',async()=>{if(!fichaje?.packages?.length)return;fichaje=null;await preparaPaquetes();});$('saveFollowup').addEventListener('click',saveFollowup);$('convertProspect').addEventListener('click',convertProspect);
$('openReport').addEventListener('click',openReport);$('closeReport').addEventListener('click',closeReport);$('reportBackdrop').addEventListener('click',closeReport);
$('fpEtapas').addEventListener('click',e=>{const b=e.target.closest('[data-etapa]');if(b)fpEligeEtapa(b.dataset.etapa);});
$('fpNoSigue').addEventListener('click',()=>fpEligeEtapa('not_continuing'));$('fpPend').addEventListener('click',e=>{if(e.target.closest('[data-pend]'))fpPaso('inscribir');});
$('fpNotaBtn').addEventListener('click',()=>{$('fpNota').classList.remove('hidden');$('fpNotaBtn').classList.add('hidden');toggleLossReasonField();$('prospectNotes').focus();});
$('irInscribir').addEventListener('click',()=>fpPaso('inscribir'));$('fpAtras').addEventListener('click',()=>fpPaso('ver'));
$('fpPortero').addEventListener('click',e=>{const b=e.target.closest('[data-portero]');if(!b)return;portero=b.dataset.portero==='si';msg('convertMessage');pintaPaquetes();fpAvanza('fpPorteroBox');});
$('fpPierna').addEventListener('click',e=>{const b=e.target.closest('[data-pierna]');if(b){pierna=b.dataset.pierna;fpPintaPierna();fpBoton();fpAvanza('fpFalta');}});
fechaNacimiento($('fpNace'));$('fpNace').addEventListener('change',()=>{msg('convertMessage');if(current&&!catAMano){fpCategoria(current);pintaSugeridosNumero();pintaPaquetes();}});
$('fpListo').addEventListener('click',e=>{if(e.target.closest('[data-fp-otro]'))closeProspect();});
$('lossReasonSelect')?.addEventListener('change',()=>{$('lossReasonCustom').classList.toggle('hidden',$('lossReasonSelect').value!=='custom');});
$('signOut').addEventListener('click',async()=>{await supabase.auth.signOut();location.href='/';});

/* h140 · Fichajes como app deportiva (21/12/2026).
   Presidencia: "deberían de venir primero los fichajes... aquí en fichajes
   solamente deberíamos ver toda la lista de espera... y los niños que ya llevan
   mucho tiempo, ya los pasamos como un histórico". Tres pantallas:
     · Fichajes: los nuevos Tanners arriba y la lista de espera (Por llamar,
       En prueba, Todos).
     · Histórico: los activos con 60+ días sin movimiento (lo dice el servidor,
       v2_stale_prospects) y los que no siguieron; Reactivar los regresa.
     · ¿De dónde vienen?: el resumen, el origen y la lista completa con sus
       filtros, tal como estaban (#reporte o #todos en la liga). */
const FX_DIAS_HISTORICO=30;
let fichajesFecha=new Map(),fxHistTab='inactivos',fxModo='inicio';
const fxEsc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const FX_MES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const FX_DIA=['dom','lun','mar','mié','jue','vie','sáb'];
function fxFecha(v,conDia=false){if(!v)return '';const d=new Date(v);return `${conDia?FX_DIA[d.getDay()]+' ':''}${d.getDate()} ${FX_MES[d.getMonth()]}`;}
function fxDias(v){return v?Math.floor((Date.now()-new Date(v).getTime())/864e5):null;}
function fxHace(v){const d=fxDias(v);if(d==null)return '';if(d<=0)return 'hoy';if(d===1)return 'ayer';if(d<7)return `hace ${d} días`;if(d<14)return 'hace 1 semana';if(d<60)return `hace ${Math.floor(d/7)} semanas`;return `hace ${Math.floor(d/30)} meses`;}
// h140c · Nombres capturados en MAYÚSCULAS o minúsculas se muestran bien.
const FX_MINUS=new Set(['de','del','la','las','los','y']);
function fxNombre(p){return (nameOf(p)||'Sin nombre').split(/\s+/).map((w,i)=>{const lo=w.toLocaleLowerCase('es-MX');if(i&&FX_MINUS.has(lo))return lo;return (w===w.toLocaleUpperCase('es-MX')||w===lo)?lo.charAt(0).toLocaleUpperCase('es-MX')+lo.slice(1):w;}).join(' ');}
// Días sin movimiento: el servidor los da desde el día 7; antes, desde que se registró.
// Si no viene del servidor y ya pasó la semana, se movió hace poco (reactivado).
function fxDiasSin(p){if(olvidados.has(p.id))return olvidados.get(p.id);const d=fxDias(p.created_at);return d!=null&&d<7?d:null;}
function fxInactivo(p){return active(p)&&(olvidados.get(p.id)||0)>=FX_DIAS_HISTORICO;}
function fxEspera(p){return active(p)&&!fxInactivo(p);}
function fxPrueba(p){return p.status==='trial_scheduled'||p.status==='trial_completed';}
function fxConFecha(p){return p.next_action_at&&new Date(p.next_action_at)>=new Date(new Date().setHours(0,0,0,0));}
function fxOrigen(p){
  const quien=String(p.referral_name||'').trim();
  if(quien)return `Por ${quien.split(/\s+/)[0]}`;
  if(esVisoria(p)){const m=String(p.source_campaign||'').match(/^visoria-([a-zñ]+)/i);return m?`Visoría ${m[1].slice(0,3).toLowerCase()}`:'Visoría';}
  if(p.source_campaign&&/scouting/i.test(p.source||''))return 'Scouting';
  return sourceName(p.source_channel||p.source)==='Sin origen'?'':sourceName(p.source_channel||p.source);
}
function fxAnio(p){return p.birth_date?String(p.birth_date).slice(0,4):'';}
function fxSub(p,extra){const a=ageOf(p);return [p.category_interest||fxAnio(p),a!=null?`${a} años`:'',fxOrigen(p),extra].filter(Boolean).join(' · ');}
function fxAva(p,cls=''){return `<span class="fx-ava ${cls}"${fotoDe(p)}>${p.photo_url?`<img src="${fxEsc(p.photo_url)}" alt="">`:fxEsc(initials(p))}</span>`;}
// h163 · El día que la familia pidió al registrarse, y si tocó "Enviar mi
// ficha por WhatsApp". Pedir no es confirmar: sigue en la lista por atender.
let fichas=new Map();
// Es una fecha sin hora: a mediodía, para que ninguna zona la mueva de día.
function fxPidio(p){const v=fichas.get(p.id)?.firstClassOn;if(!v)return null;const d=new Date(`${v}T12:00:00`);return d>=new Date(new Date().setHours(0,0,0,0))?d:null;}
function fxSinFicha(p){return fichas.has(p.id)&&!fichas.get(p.id).whatsappAt&&p.status==='new';}
function fxDiaLargo(v){return new Intl.DateTimeFormat('es-MX',{weekday:'long',day:'numeric',month:'long'}).format(v).replace(',','');}
function fxEstado(p){
  if(fxConFecha(p))return [fxPrueba(p)?'ok':'neutro',`${p.status==='trial_scheduled'?'Prueba':'Agendado'} · ${fxFecha(p.next_action_at,true)}`];
  if(p.status==='trial_completed')return ['ok','Ya hizo la prueba'];
  if(fxPidio(p))return ['aviso',`Pidió venir ${fxFecha(fxPidio(p),true)} · confírmale`];
  const d=fxDiasSin(p);
  if(d==null)return ['ok','Reactivado esta semana'];
  if(d<=2)return ['ok',d<=0?'Nuevo · hoy':d===1?'Nuevo · ayer':'Nuevo · hace 2 días'];
  if(d<15)return ['aviso',`Hace ${d} días`];
  return ['malo',`Se enfría · ${d} días`];
}
function fxMensaje(p){
  const tutor=nombrePropio(p.guardian_name),nino=nombrePropio(p.first_name)||'tu hijo';
  if(fxPidio(p)&&!fxConFecha(p))return `Hola${tutor?` ${tutor}`:''}, ¿cómo estás? Te saludamos de ${nombreDelClub(ctx)}. Recibimos el registro de ${nino} y te confirmamos su primera clase el ${fxDiaLargo(fxPidio(p))}. ¿Nos vemos ahí?`;
  return `Hola${tutor?` ${tutor}`:''}, ¿cómo estás? Te saludamos de ${nombreDelClub(ctx)}. Recibimos el registro de ${nino} y nos encantaría que viniera a conocernos. ¿Te comparto los horarios y cómo funciona?`;
}
function fxFila(p){
  const [tono,txt]=fxEstado(p),wa=waUrl(p.phone);
  const fichar=ctx.canPlayersWrite&&ctx.canProspectsWrite&&p.status==='trial_completed';
  const accion=fichar?`<button type="button" class="fx-fichar" data-fx-fichar="${p.id}">Inscribir</button>`
    :wa?`<a class="fx-wa-btn" href="${fxEsc(`${wa}${wa.includes('?')?'&':'?'}text=${encodeURIComponent(fxMensaje(p))}`)}" target="_blank" rel="noopener noreferrer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.4A8.5 8.5 0 1 1 21 11.5Z"/></svg>Contactar por WhatsApp</a>`:'';
  return `<div class="fx-fila con-accion" data-fx-id="${p.id}"><button type="button" class="fx-abre" data-fx-abre="${p.id}">${fxAva(p)}<span class="fx-txt"><b>${fxEsc(fxNombre(p))}</b><small>${fxEsc(fxSub(p,fxSinFicha(p)?'No mandó su ficha':''))}</small><span class="fx-chip ${tono}">${fxEsc(txt)}</span></span></button>${accion}</div>`;
}
function fxBusca(lista,q){q=q.trim().toLocaleLowerCase('es-MX');if(!q)return lista;return lista.filter(p=>[nameOf(p),p.guardian_name,p.phone,p.category_interest,fxAnio(p),p.referral_name].join(' ').toLocaleLowerCase('es-MX').includes(q));}
function fxTarjeta(titulo,nota,filas){return filas.length?`<div class="fx-card"><div class="fx-card-cab"><b>${titulo}</b><span>${nota}</span></div>${filas.map(fxFila).join('')}</div>`:'';}

function fxTanners(){
  const fichados=prospects.filter(p=>p.status==='converted');
  const fecha=p=>fichajesFecha.get(p.id)?.at||null;
  fichados.sort((a,b)=>new Date(fecha(b)||0)-new Date(fecha(a)||0));
  const mes=new Date();mes.setDate(1);mes.setHours(0,0,0,0);
  const esteMes=fichados.filter(p=>fecha(p)&&new Date(fecha(p))>=mes).length;
  const total=prospects.length,pct=total?Math.round(fichados.length*100/total):0;
  const tarjetas=fichados.slice(0,10).map(p=>{const f=fichajesFecha.get(p.id)||{},cat=[f.position,f.category||p.category_interest||fxAnio(p)].filter(Boolean).join(' · '),o=fxOrigen(p);
    return `<button type="button" class="fx-tanner" data-fx-abre="${p.id}">${fxAva(p,'oro')}<b>${fxEsc(fxNombre(p))}</b><small>${fxEsc(cat)}</small>${o?`<span class="fx-chip ${/^Visor/.test(o)?'oro':'claro'}">${fxEsc(o)}</span>`:''}<i>${fxEsc(fxHace(fecha(p))||'')}</i></button>`;}).join('');
  $('fxTanners').innerHTML=`<div class="fx-tanners-cab"><div><span class="fx-eti">NUEVOS TANNERS</span><b class="fx-num">${fichados.length} <span>fichados</span></b></div><small>${esteMes} este mes<br>${pct}% de los registrados</small></div>`
    +(tarjetas?`<div class="fx-carrusel">${tarjetas}</div>`:'<p class="fx-vacio-oscuro">Todavía no hay fichados. El primero va a salir aquí.</p>')
    +(fichados.length?`<button type="button" class="fx-ver" data-fx-ver-fichados>Ver los ${fichados.length}</button>`:'');
}
function fxPintaEspera(){
  const espera=prospects.filter(fxEspera);
  $('fxEsperaN').textContent=`${espera.length} ${espera.length===1?'niño':'niños'}`;
  const atender=espera.filter(p=>!fxConFecha(p)).sort((a,b)=>(fxPidio(a)?0:1)-(fxPidio(b)?0:1)||(fxDiasSin(a)??3)-(fxDiasSin(b)??3)||new Date(b.created_at)-new Date(a.created_at));
  const despues=espera.filter(fxConFecha).sort((a,b)=>new Date(a.next_action_at)-new Date(b.next_action_at));
  const html=(atender.length?`<div class="fx-card">${atender.map(fxFila).join('')}</div>`:'')+fxTarjeta('Ya tienen fecha','',despues);
  $('fxLista').innerHTML=html||'<p class="fx-vacio">No hay nadie esperando.</p>';
}
function fxPintaHistorico(){
  const inactivos=prospects.filter(fxInactivo),noSiguieron=prospects.filter(p=>p.status==='not_continuing');
  $('fxNInactivos').textContent=inactivos.length;$('fxNNoSiguieron').textContent=noSiguieron.length;
  $('fxHistResumen').textContent=[inactivos.length?`${inactivos.length} sin movimiento en ${FX_DIAS_HISTORICO} días`:'',noSiguieron.length?`${noSiguieron.length} no siguieron`:''].filter(Boolean).join(' · ')||'Nadie por ahora';
  document.querySelectorAll('#fxHistTabs [data-fxh]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.fxh===fxHistTab)));
  const lista=fxBusca(fxHistTab==='inactivos'?inactivos:noSiguieron,$('fxHistBusca').value).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  if(!lista.length){$('fxHistLista').innerHTML=`<p class="fx-vacio">${$('fxHistBusca').value.trim()?'Nadie coincide con tu búsqueda.':fxHistTab==='inactivos'?`Nadie lleva más de ${FX_DIAS_HISTORICO} días sin movimiento.`:'Nadie ha quedado como "No continúa".'}</p>`;return;}
  const meses=new Map();
  for(const p of lista){const d=new Date(p.created_at),k=`${d.getFullYear()}-${d.getMonth()}`;if(!meses.has(k))meses.set(k,{t:new Intl.DateTimeFormat('es-MX',{month:'long',year:'numeric'}).format(d).toUpperCase(),l:[]});meses.get(k).l.push(p);}
  const puede=ctx.canProspectsWrite;
  $('fxHistLista').innerHTML=`<div class="fx-card">${[...meses.values()].map(m=>`<div class="fx-mes">${fxEsc(m.t)}</div>${m.l.map(p=>{
    const chip=p.status==='not_continuing'?`No continuó${p.loss_reason?` · ${p.loss_reason}`:''}`:`${olvidados.get(p.id)} días sin movimiento`;
    return `<div class="fx-fila gris"><button type="button" class="fx-abre" data-fx-abre="${p.id}">${fxAva(p,'gris')}<span class="fx-txt"><b>${fxEsc(fxNombre(p))}</b><small>${fxEsc([p.category_interest||fxAnio(p),fxOrigen(p)].filter(Boolean).join(' · '))}</small><span class="fx-chip neutro">${fxEsc(chip)}</span></span></button>${puede?`<button type="button" class="fx-reactivar" data-fx-reactivar="${p.id}">Reactivar</button>`:''}</div>`;}).join('')}`).join('')}</div>`;
}
function renderFx(){
  if(!ctx||!$('fx'))return;
  if(fxModo==='reporte')fxPintaReporte();
  fxTanners();fxPintaEspera();fxPintaHistorico();
}
function fxPonModo(modo,scroll=true){
  fxModo=modo;
  const view=$('prospectsView');
  view.classList.toggle('fx-on',modo!=='todos');view.classList.toggle('fx-reporte',modo==='todos');
  $('fx').classList.toggle('hidden',modo!=='inicio');$('fxHist').classList.toggle('hidden',modo!=='historico');
  $('fxRepCab').classList.toggle('hidden',modo!=='reporte'&&modo!=='todos');$('fxRep').classList.toggle('hidden',modo!=='reporte');
  $('fxRepTitulo').textContent=modo==='todos'?'Todos los registros':'¿De dónde vienen?';
  if(modo==='reporte')fxPintaReporte();
  const hash=modo==='inicio'?'':`#${modo}`;if(location.hash!==hash)history.replaceState(null,'',location.pathname+location.search+hash);
  if(scroll)window.scrollTo(0,0);
}
async function fxReactivar(id,btn){
  const p=prospects.find(x=>x.id===id);if(!p||!ctx.canProspectsWrite)return;
  btn.disabled=true;btn.textContent='…';
  try{
    await rpc('v2_update_prospect_followup',{organization_id:ctx.organization_id,prospect_id:p.id,status:p.status==='not_continuing'?'new':p.status,next_action_at:null,notes:p.notes||null,loss_reason:null});
    toast(`${nameOf(p).split(/\s+/)[0]||'Listo'} regresó a la lista de espera`);
    await loadProspects();
  }catch(e){btn.disabled=false;btn.textContent='Reactivar';toast(friendly(e));}
}
function fxClick(e){
  const reac=e.target.closest('[data-fx-reactivar]');if(reac){fxReactivar(reac.dataset.fxReactivar,reac);return;}
  const fichar=e.target.closest('[data-fx-fichar]');
  if(fichar){const p=prospects.find(x=>x.id===fichar.dataset.fxFichar);if(p){openProspect(p);fpPaso('inscribir');}return;}
  const abre=e.target.closest('[data-fx-abre]');if(abre){const p=prospects.find(x=>x.id===abre.dataset.fxAbre);if(p)openProspect(p);return;}
  if(e.target.closest('[data-fx-ver-fichados]')){fxVengoDeReporte=false;fxPonModo('todos');setActiveView('converted');applyFilters();document.querySelector('.campaign-panel')?.scrollIntoView({block:'start'});}
}
$('fx').addEventListener('click',fxClick);$('fxHist').addEventListener('click',fxClick);
document.querySelectorAll('#fxHistTabs [data-fxh]').forEach(b=>b.addEventListener('click',()=>{fxHistTab=b.dataset.fxh;fxPintaHistorico();}));
$('fxHistBusca').addEventListener('input',fxPintaHistorico);
$('fxIrHistorico').addEventListener('click',()=>fxPonModo('historico'));
$('fxIrReporte').addEventListener('click',()=>{fxPonModo('reporte');setActiveView('pipeline');applyFilters();});
document.querySelectorAll('[data-fx-volver]').forEach(b=>b.addEventListener('click',()=>fxPonModo(fxModo==='todos'&&fxVengoDeReporte?'reporte':'inicio')));
$('fxIrTodos').addEventListener('click',()=>{fxVengoDeReporte=true;fxPonModo('todos');setActiveView('all');applyFilters();});
$('fxRep').addEventListener('click',fxRepClick);

fxPonModo(location.hash==='#reporte'?'reporte':location.hash==='#todos'?'todos':location.hash==='#historico'?'historico':'inicio',false);

/* h140b · "¿De dónde vienen?" como tablero de club (21/12/2026).
   Presidencia: "me encantaría que fuera más visual, como gráficas interactivas...
   somos un club de fútbol". Todo sale de los registros ya cargados; cada
   gráfica se toca: el embudo abre la lista de esa etapa, los meses dicen sus
   números, la dona resalta un medio y el podio abre a quién recomendó cada uno. */
let fxVengoDeReporte=false,fxMes=null,fxMedio=null,fxPersona=null;
const FX_COLORES=['var(--tos-oro)','var(--tos-marca-primario)','var(--tos-ok)','var(--tos-aviso)','var(--tos-noche)','var(--tos-texto-suave)'];
function fxBase(){return prospects;}
const fxPct=(a,b)=>b?Math.round(a*100/b):0;
function fxEmbudo(base){
  const reg=base.length,espera=base.filter(fxEspera).length,hist=base.filter(p=>fxInactivo(p)||p.status==='not_continuing').length,fich=base.filter(p=>p.status==='converted').length;
  const pct=fxPct(fich,reg),r=42,c=2*Math.PI*r;
  const pasos=[['Se registraron',reg,'all',''],['En lista de espera',espera,'espera',''],['Al histórico',hist,'historico',''],['Fichados',fich,'converted','oro']];
  $('fxEmbudo').innerHTML=`<div class="fx-embudo-cab"><div class="fx-anillo" role="img" aria-label="${pct}% de los registrados fichó"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}" class="fondo"/><circle cx="50" cy="50" r="${r}" class="valor" style="stroke-dasharray:${(c*pct/100).toFixed(1)} ${c.toFixed(1)}"/></svg><b>${pct}<small>%</small></b></div><div><span class="fx-eti">LA TEMPORADA</span><p>De cada 10 niños que se registran, <b>${Math.round(pct/10)}</b> terminan siendo Tanners.</p></div></div>`
    +`<div class="fx-pasos">${pasos.map(([t,n,v,cls])=>`<button type="button" class="fx-paso ${cls}" data-fx-etapa="${v}"><span class="fx-paso-bar"><i style="width:${Math.max(4,fxPct(n,reg))}%"></i></span><span class="fx-paso-txt"><b>${n}</b>${t}</span><small>${reg?fxPct(n,reg)+'%':''}</small></button>`).join('')}</div>`;
  // Se mide desde que existe el botón: sólo cuentan los registros con ficha.
  const conFicha=base.filter(p=>fichas.has(p.id)),mando=conFicha.filter(p=>fichas.get(p.id).whatsappAt).length,dia=conFicha.filter(p=>fichas.get(p.id).firstClassOn).length;
  if(conFicha.length)$('fxEmbudo').insertAdjacentHTML('beforeend',`<p id="fxFichas" class="fx-fichas"><b>${mando} de ${conFicha.length}</b> tocaron “Enviar mi ficha por WhatsApp” (${fxPct(mando,conFicha.length)}%) y <b>${dia}</b> pidieron día para su primera clase.</p>`);
}
function fxMesesGraf(base){
  const hoy=new Date(),meses=[];
  for(let k=5;k>=0;k--){const d=new Date(hoy.getFullYear(),hoy.getMonth()-k,1);meses.push({k:`${d.getFullYear()}-${d.getMonth()}`,t:FX_MES[d.getMonth()],largo:new Intl.DateTimeFormat('es-MX',{month:'long',year:'numeric'}).format(d),reg:0,fich:0});}
  const idx=new Map(meses.map((m,i)=>[m.k,i])),key=v=>{const d=new Date(v);return `${d.getFullYear()}-${d.getMonth()}`;};
  for(const p of base){const i=idx.get(key(p.created_at));if(i!=null)meses[i].reg++;const f=fichajesFecha.get(p.id)?.at;if(p.status==='converted'&&f){const j=idx.get(key(f));if(j!=null)meses[j].fich++;}}
  const max=Math.max(1,...meses.map(m=>Math.max(m.reg,m.fich)));
  if(fxMes==null)fxMes=5;
  $('fxMeses').innerHTML=meses.map((m,i)=>`<button type="button" class="fx-mes-col${i===fxMes?' on':''}" data-fx-mes="${i}" aria-label="${m.largo}: ${m.reg} registros, ${m.fich} fichados"><span class="fx-barras"><i class="reg" style="height:${Math.max(m.reg?6:2,Math.round(m.reg/max*100))}%"></i><i class="fich" style="height:${Math.max(m.fich?6:2,Math.round(m.fich/max*100))}%"></i></span><small>${m.t}</small></button>`).join('');
  const m=meses[fxMes];
  $('fxMesDato').innerHTML=`<b>${m.largo[0].toUpperCase()+m.largo.slice(1)}</b> · <span class="reg">${m.reg} ${m.reg===1?'registro':'registros'}</span> · <span class="fich">${m.fich} ${m.fich===1?'fichado':'fichados'}</span>`;
}
function fxRecomienda(base){
  const g=porRecomendador(base).filter(x=>!x.sinNombre);
  $('fxRecTotal').textContent=`${g.reduce((n,x)=>n+x.total,0)} recomendados`;
  if(!g.length){$('fxPodio').innerHTML='<p class="fx-vacio">Todavía nadie aparece como recomendador.</p>';$('fxRanking').innerHTML='';return;}
  const ini=n=>n.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
  const lugar=(x,pos)=>x?`<button type="button" class="fx-podio-lugar p${pos}${fxPersona===x.clave?' on':''}" data-fx-persona="${fxEsc(x.clave)}"><span class="fx-ava ${pos===1?'oro':''}">${fxEsc(ini(x.nombre))}</span><b>${fxEsc(x.nombre.split(/\s+/).slice(0,2).join(' '))}</b><small>${x.total} ${x.total===1?'niño':'niños'}${x.fichados?` · <em>${x.fichados} ${x.fichados===1?'fichado':'fichados'}</em>`:''}</small><span class="fx-escalon">${pos}</span></button>`:'<span></span>';
  $('fxPodio').innerHTML=lugar(g[1],2)+lugar(g[0],1)+lugar(g[2],3);
  const max=g[0].total;
  const resto=g.slice(3,10);
  $('fxRanking').innerHTML=resto.map((x,i)=>`<button type="button" class="fx-rank${fxPersona===x.clave?' on':''}" data-fx-persona="${fxEsc(x.clave)}"><span class="fx-rank-n">${i+4}</span><span class="fx-rank-nom">${fxEsc(x.nombre)}</span><span class="fx-rank-bar"><i style="width:${Math.max(6,fxPct(x.total,max))}%"></i></span><span class="fx-rank-v">${x.total}${x.fichados?`<em>${x.fichados}★</em>`:''}</span></button>`).join('')
    +(g.length>10?`<p class="fx-nota centro">Y ${g.length-10} más</p>`:'');
  const sel=g.find(x=>x.clave===fxPersona);
  if(sel){const ninos=base.filter(p=>recomendoA(p,sel));
    const caja=`<div class="fx-recomendados"><b>Recomendados por ${fxEsc(sel.nombre)}</b><div>${ninos.map(p=>`<button type="button" class="fx-nino${p.status==='converted'?' tanner':''}" data-fx-abre="${p.id}">${fxEsc(fxNombre(p).split(/\s+/).slice(0,2).join(' '))}${p.status==='converted'?' ★':''}</button>`).join('')}</div></div>`;
    $('fxRanking').insertAdjacentHTML(g.indexOf(sel)<3?'afterbegin':'beforeend',caja);}
}
const FX_MEDIOS=[['recomendacion','Recomendación',/recomend/],['redes','Redes sociales',/facebook|instagram|redes|tiktok|youtube/],['club','En el club',/cancha|club|torneo|pase/],['escuela','Escuela',/escuela|colegio/],['whatsapp','WhatsApp',/whats/],['visoria','Visorías',/visor/]];
function fxMedios(base){
  const m=new Map();
  for(const p of base){
    const t=String(p.referral_name?'recomendacion':(p.source_channel||p.source||'')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const g=(esVisoria(p)&&!p.referral_name)?FX_MEDIOS[5]:(FX_MEDIOS.find(([,,re])=>re.test(t))||['otro','Otro']);
    const x=m.get(g[0])||{clave:g[0],nombre:g[1],total:0,fichados:0};x.total++;if(p.status==='converted')x.fichados++;m.set(g[0],x);
  }
  return [...m.values()].sort((a,b)=>(a.clave==='otro')-(b.clave==='otro')||b.total-a.total);
}
function fxDona(base){
  const todos=fxMedios(base),top=todos.slice(0,6),otros=todos.slice(6);
  const grupos=otros.length?[...top,{clave:'__otros',nombre:'Otros',total:otros.reduce((n,x)=>n+x.total,0),fichados:otros.reduce((n,x)=>n+x.fichados,0)}]:top;
  const total=grupos.reduce((n,x)=>n+x.total,0)||1,r=38,c=2*Math.PI*r;let acum=0;
  const sel=grupos.find(x=>x.clave===fxMedio);
  const arcos=grupos.map((x,i)=>{const largo=c*x.total/total,arco=`<circle cx="50" cy="50" r="${r}" class="fx-arco${sel&&sel!==x?' apagado':''}" data-fx-medio="${fxEsc(x.clave)}" style="stroke:${FX_COLORES[i%FX_COLORES.length]};stroke-dasharray:${Math.max(0,largo-1.5).toFixed(2)} ${c.toFixed(2)};stroke-dashoffset:${(-acum).toFixed(2)}"/>`;acum+=largo;return arco;}).join('');
  const centro=sel?`<b>${fxPct(sel.total,total)}%</b><small>${fxEsc(sel.nombre)}</small><small>${fxPct(sel.fichados,sel.total)}% fichan</small>`:`<b>${base.length}</b><small>registros</small>`;
  $('fxDona').innerHTML=`<svg viewBox="0 0 100 100" role="img" aria-label="Registros por medio">${arcos}</svg><div class="fx-dona-centro">${centro}</div>`;
  $('fxDonaLeyenda').innerHTML=grupos.map((x,i)=>`<button type="button" class="fx-ley${sel===x?' on':''}${sel&&sel!==x?' apagado':''}" data-fx-medio="${fxEsc(x.clave)}"><i style="background:${FX_COLORES[i%FX_COLORES.length]}"></i><span>${fxEsc(x.nombre)}</span><b>${x.total}</b></button>`).join('');
}
function fxBarrasLista(caja,filas,conFich){
  const max=Math.max(1,...filas.map(f=>f.total));
  $(caja).innerHTML=filas.map(f=>`<div class="fx-cat"><span class="fx-cat-nom">${fxEsc(f.nombre)}</span><span class="fx-cat-bar"><i style="width:${Math.max(4,fxPct(f.total,max))}%"></i>${conFich&&f.fichados?`<i class="fich" style="width:${Math.max(4,fxPct(f.fichados,max))}%"></i>`:''}</span><span class="fx-cat-v">${f.total}${conFich&&f.fichados?`<em>${f.fichados}★</em>`:''}</span></div>`).join('');
}
function fxPintaReporte(){
  if(!$('fxRep'))return;
  const base=fxBase();
  fxEmbudo(base);fxRecomienda(base);fxDona(base);fxMesesGraf(base);
  const mot=new Map();for(const p of base.filter(x=>x.status==='not_continuing')){const k=p.loss_reason||'Sin motivo';mot.set(k,(mot.get(k)||0)+1);}
  const nMot=[...mot.values()].reduce((a,b)=>a+b,0);
  $('fxMotivosCaja').classList.toggle('hidden',nMot<5);
  fxBarrasLista('fxMotivos',[...mot.entries()].map(([nombre,total])=>({nombre,total})).sort((a,b)=>b.total-a.total),false);
}
function fxRepClick(e){
  const et=e.target.closest('[data-fx-etapa]');
  if(et){const v=et.dataset.fxEtapa;
    if(v==='espera'){fxPonModo('inicio');$('fxLista').scrollIntoView({block:'start'});return;}
    if(v==='historico'){fxPonModo('historico');return;}
    fxVengoDeReporte=true;fxPonModo('todos');
    $('statusFilter').value='';$('urgencyFilter').value='';
    if(v==='converted')setActiveView('converted');else{setActiveView('all');if(v!=='all')$('statusFilter').value=v;}
    applyFilters();return;}
  const mes=e.target.closest('[data-fx-mes]');if(mes){fxMes=Number(mes.dataset.fxMes);fxMesesGraf(fxBase());return;}
  const med=e.target.closest('[data-fx-medio]');if(med){fxMedio=fxMedio===med.dataset.fxMedio?null:med.dataset.fxMedio;fxDona(fxBase());return;}
  const per=e.target.closest('[data-fx-persona]');if(per){fxPersona=fxPersona===per.dataset.fxPersona?null:per.dataset.fxPersona;fxRecomienda(fxBase());return;}
  const abre=e.target.closest('[data-fx-abre]');if(abre){const p=prospects.find(x=>x.id===abre.dataset.fxAbre);if(p)openProspect(p);}
}

boot().catch(e=>{$('deniedText').textContent=friendly(e)||'No pudimos abrir Fichajes.';show('deniedView');});
