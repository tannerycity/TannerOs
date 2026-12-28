import { createClient } from '/v2/supabase-client.js';
import { nombreDelClub } from '/v2/club.js';
import { getSignedPhotoUrls } from '/v2/photo-cache.js';
import { brandingAssetUrl } from '/v2/branding.js';
import { posterData, drawPoster, posterBlob, posterPdf } from '/v2/calendario/poster.js';
import { montaPlan } from '/v2/calendario/plan.js';
import { montaAgregar } from '/v2/calendario/agregar.js';
import { plazo, nombreMes, mesesParaPlanear, festivosMX, revisionAntesDePublicar } from '/v2/calendario/plan-logica.js';
import {colorDeMundo,tintaSobre} from '/v2/formacion/motor.js?v=20261209d';
const supabase=createClient('https://pacnegivzgxpanphrnwp.supabase.co','sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',{auth:{persistSession:true,autoRefreshToken:true}});
const $=id=>document.getElementById(id);let ctx=null,canWrite=false,puedePlanear=false,abrirPlan=null,abrirAgregar=null,alGuardarEvento=null,calendarItems=[],players=[],playersById={},items=[],selectedDay='',estadoEntrenos={},vista='cal';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=v=>String(v).padStart(2,'0'),dayKey=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const nameOf=p=>[p?.first_name,p?.last_name].filter(Boolean).join(' ')||'Tanner';
const initials=p=>nameOf(p).split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
function show(id){['loadingView','deniedView','view'].forEach(v=>$(v)?.classList.toggle('hidden',v!==id));}
function msg(id,t='',type='error'){const e=$(id);if(!e)return;e.textContent=t;e.dataset.type=type;e.classList.toggle('hidden',!t);}
async function rpc(n,p={}){const {data,error}=await supabase.rpc(n,p);if(error)throw error;return data;}
function monthValue(d=new Date()){return `${d.getFullYear()}-${pad(d.getMonth()+1)}`;}
function monthBounds(){const [y,m]=$('month').value.split('-').map(Number);return {year:y,month:m,from:new Date(y,m-1,1),to:new Date(y,m,1)};}
function localIso(v){return v?new Date(v).toISOString():null;}
function friendly(e){const t=String(e?.message||e||'Error');const map={'Not authorized':'No tienes permiso para usar Calendario.','Event title required':'Escribe el título del evento.','Event date required':'Selecciona fecha y hora.','Invalid event type':'Tipo de evento inválido.','Invalid event status':'Estatus inválido.','Invalid audience':'Selecciona a quién avisar.','Title required':'Escribe el título del evento.'};return map[t]||t;}
function birthdayDate(birth,year){const parts=String(birth||'').slice(0,10).split('-').map(Number);if(parts.length<3)return null;const d=new Date(year,parts[1]-1,parts[2],12);if(d.getMonth()!==parts[1]-1)d.setDate(0);return d;}

// === Fotos protagonistas (mismo patrón que Jugadores: signed URLs por lote, bucket privado) ===
async function signPlayerPhotos(list){
  try{
    // Avatares chicos (agenda/cumpleaños): usar el thumb (v2_players ya lo trae)
    // en vez de la foto completa — antes se pedía siempre photo_path aquí.
    const byBucket={};
    (list||[]).forEach(p=>{const path=p&&p.photo_thumb_path;if(path){const b=p.photo_bucket||'tanneros-private';(byBucket[b]=byBucket[b]||[]).push(path);}});
    for(const b of Object.keys(byBucket)){
      const map=await getSignedPhotoUrls(supabase,b,byBucket[b]);
      (list||[]).forEach(p=>{const path=p&&p.photo_thumb_path;if(path&&(p.photo_bucket||'tanneros-private')===b&&map[path])p._photoUrl=map[path];});
    }
  }catch(e){}
}
function avatarHtml(p,size){const url=p?._photoUrl;if(url)return `<span class="tanner-avatar ${size}" style="background-image:url('${url.replace(/'/g,'%27')}')"></span>`;return `<span class="tanner-avatar ${size} initials">${esc(initials(p))}</span>`;}

async function boot(){
  const {data:{session}}=await supabase.auth.getSession();if(!session){location.href='/';return;}
  const rows=await rpc('v2_my_context');if(!rows?.length){$('deniedText').textContent='Tu cuenta no está vinculada a un club.';show('deniedView');return;}
  ctx=rows[0];
  const mods=await rpc('v2_my_modules',{organization_id:ctx.organization_id});
  const mod=mods.find(m=>m.module_code==='calendar');
  if(!mod?.enabled||!mod?.can_read){$('deniedText').textContent='Tu rol no tiene acceso al calendario.';show('deniedView');return;}
  canWrite=!!mod.can_write;
  // Plan del mes (fase 4): lo planean Dirección deportiva y Presidencia.
  puedePlanear=!!(ctx.is_owner||ctx.role==='Presidencia'||mods.find(m=>m.module_code==='formacion_direccion')?.can_write);
  $('orgName').textContent=ctx.organization_name||'';
  $('roleBadge').textContent=ctx.is_owner?'Presidencia':ctx.role;
  // Agregar (partido, entrenamiento o evento) desde aquí mismo.
  canWrite=canWrite||puedePlanear;
  $('addEventButton').classList.toggle('hidden',!canWrite);
  $('month').value=monthValue();
  players=await rpc('v2_players',{organization_id:ctx.organization_id,status_filter:'active'})||[];
  playersById=Object.fromEntries(players.map(p=>[p.id,p]));
  await signPlayerPhotos(players);
  await load();
  show('view');
  if(new URLSearchParams(location.search).get('action')==='evento'&&canWrite)openEventModal();
  montaPlanDelMes();
  abrirAgregar=montaAgregar({rpc,ctx,abrirEvento:dia=>openEventModal(dia),alGuardar:t=>{load().catch(()=>{});toast(t);}});
  if(new URLSearchParams(location.search).get('action')==='agregar'&&canWrite)abrirAgregar(selectedDay);
}
function toast(t){const e=$('toast');if(!e||!t)return;e.textContent=t;e.classList.remove('hidden');clearTimeout(toast._t);toast._t=setTimeout(()=>e.classList.add('hidden'),3200);}

/* Retos (h118, 09/12/2026): qué entrena cada categoría, semana por semana,
   con su lugar en el ciclo de 12 semanas. Sólo lo publicado y sólo para el
   personal con calendario (v2_calendar_retos); la agenda pública no lo trae.
   Las familias lo ven en su portal ("Esta semana aprendemos"). */
let retosMes=[],retoCat='';
const ymdLocal=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
function renderRetos(){
  const box=$('retosMes');if(!box)return;
  const cats=[...new Map(retosMes.map(r=>[r.categoryId,r.category])).entries()];
  const filas=retosMes.filter(r=>!retoCat||r.categoryId===retoCat);
  const semanas=[...new Set(filas.map(r=>r.weekStart))].sort();
  const rango=ws=>{const a=new Date(`${ws}T12:00:00`),b=new Date(a);b.setDate(b.getDate()+6);const f=d=>d.toLocaleDateString('es-MX',{day:'numeric',month:'short'}).replace('.','');return `${f(a)} – ${f(b)}`;};
  const filtro=cats.length>1?`<div class="ic-retos-filtro" role="group" aria-label="Categoría"><button type="button" data-reto-cat="" aria-pressed="${!retoCat}">Todas</button>${cats.map(([id,n])=>`<button type="button" data-reto-cat="${esc(id)}" aria-pressed="${retoCat===id}">${esc(n)}</button>`).join('')}</div>`:'';
  box.innerHTML=filtro+(semanas.length?semanas.map(ws=>`<article class="ic-retos-semana"><h3>Semana ${esc(rango(ws))}</h3>${filas.filter(r=>r.weekStart===ws).map(r=>`<div class="ic-reto-fila" style="--rc:${colorDeMundo(r.code,r.baby?'baby':'tanner')};--rt:${tintaSobre(colorDeMundo(r.code,r.baby?'baby':'tanner'))}"><span class="ic-reto-cat">${esc(r.category)}</span><span class="ic-reto-txt"><b>${r.baby?'Mundo':'Reto'}: ${esc(r.name)}</b>${r.behavior?`<small>Buscamos: ${esc(r.behavior)}</small>`:''}</span><span class="ic-reto-ciclo">Semana ${r.semana} de 12</span></div>`).join('')}</article>`).join('')
    :'<p class="ic-nada">Todavía no hay Retos publicados este mes. Dirección los publica en Formación.</p>');
  box.querySelectorAll('[data-reto-cat]').forEach(b=>b.addEventListener('click',()=>{retoCat=b.dataset.retoCat;renderRetos();}));
}
async function load(){
  const {from,to}=monthBounds();
  const raw=await rpc('v2_calendar',{organization_id:ctx.organization_id,from_at:from.toISOString(),to_at:to.toISOString()});
  calendarItems=Array.isArray(raw)?raw:[];
  // v2_calendar ya es la única fuente de cumpleaños (misma fuente = cuadra siempre); aquí solo enriquecemos con foto/categoría del Tanner.
  items=calendarItems.map(x=>{
    if(x.source==='birthday'){
      const p=playersById[x.sourceId];
      if(p)return {...x,player:p,title:`Cumpleaños de ${nameOf(p)}`,detail:[p.category||'Tanner',x.detail].filter(Boolean).join(' · ')};
    }
    return x;
  }).sort((a,b)=>new Date(a.startsAt)-new Date(b.startsAt));
  // Reto de la semana y plan del profe (30/11/2026): SOLO Dirección deportiva y
  // Presidencia. El servidor le devuelve vacío a cualquier otro rol; las
  // familias y la agenda pública nunca reciben este dato.
  estadoEntrenos={};
  if(puedePlanear){try{const st=await rpc('v2_calendar_training_status',{organization_id:ctx.organization_id,from_at:from.toISOString(),to_at:to.toISOString()});(st||[]).forEach(x=>{estadoEntrenos[x.sessionId]=x;});}catch(e){}}
  try{const {from:f0,to:t0}=monthBounds(),fin=new Date(t0);fin.setDate(fin.getDate()-1);retosMes=await rpc('v2_calendar_retos',{organization_id:ctx.organization_id,from_date:ymdLocal(f0),to_date:ymdLocal(fin)})||[];}catch(e){retosMes=[];}
  render();
  if(abrirPlan)pintaAvisoPlan();
}

/* Tipos de evento por familia (29/11/2026, fase 1 del Tanner Calendar). La
   familia la manda el servidor (`family`); aquí solo el nombre de cada tipo. */
const KIND_LABEL={tournament:'Torneo',preseason:'Pretemporada',event:'Evento',anniversary:'Aniversario',summer_camp:'Curso de verano',activation:'Activación',registration:'Inscripciones',reenrollment:'Reinscripción',payment_deadline:'Fecha de pago',administrative:'Administrativo',launch:'Lanzamiento',jersey_sale:'Venta de jerseys',uniform_sale:'Uniformes',meeting:'Reunión',other:'Otro'};
const FAMILY_ICON={sport:'tos-icon-trophy',community:'tos-icon-pin',admin:'tos-icon-calendar',store:'tos-icon-target',internal:'tos-icon-pin'};
function familyOf(x){return x.family||({session:'sport',match:'sport',program:'community',birthday:'birthday',rule:'admin'})[x.source]||'community';}
function itemMeta(source,x){
  if((source==='event'||source==='rule')&&x){const fam=familyOf(x);return {label:KIND_LABEL[x.kind]||'Evento',icon:FAMILY_ICON[fam]||'tos-icon-pin'};}
  return ({session:{label:'Entrenamiento',icon:'tos-icon-ball'},match:{label:'Partido',icon:'tos-icon-trophy'},program:{label:'Programa',icon:'tos-icon-target'},event:{label:'Evento',icon:'tos-icon-pin'},birthday:{label:'Cumpleaños',icon:'tos-icon-cake'}})[source]||{label:'Actividad',icon:'tos-icon-calendar'};
}
const isEventLike=x=>x.source==='event'||x.source==='program'||x.source==='rule';
/* REDISEÑO estilo iOS Calendar (30/11/2026): "lo más sencillo posible, los
   menos toques posibles". Al abrir ya está elegido HOY y abajo su agenda; se
   cambia de mes deslizando (o con ‹ ›); tocar un día enseña lo de ese día; el
   + agrega en el día que estás viendo, con la fecha ya puesta. Los cumpleaños
   salen como un punto más y en la lista del día; su pantalla es /cumpleanos. */
const FAM_COLOR={sport:'var(--ic-sport)',community:'var(--ic-community)',admin:'var(--ic-admin)',store:'var(--ic-store)',internal:'var(--ic-internal)',birthday:'var(--ic-birthday)'};
const colorDe=x=>x.source==='match'&&/\bfinal\b/i.test(`${x.title} ${x.detail}`)?'var(--ic-final)':(FAM_COLOR[familyOf(x)]||'var(--ic-community)');
/* Entrenamientos cancelados (28/12/2026). Presidencia: "el 24 y el 31 ya los
   quitamos y siguen saliendo a las 17:00". Ya no salen como entrenamiento: si
   la categoría no tiene otro a esa hora, el día dice "Sin entrenamiento". */
const cancelada=x=>x.source==='session'&&x.status==='cancelled';
function itemsDelDia(key){
  const del=items.filter(x=>dayKey(new Date(x.startsAt))===key),vivos=del.filter(x=>!cancelada(x));
  const gemelo=x=>vivos.some(v=>v.source==='session'&&v.detail===x.detail&&v.startsAt===x.startsAt);
  const cats=[...new Set(del.filter(x=>cancelada(x)&&!gemelo(x)).map(x=>x.detail||'Entrenamiento'))];
  const out=cats.length?[...vivos,{source:'sin_entreno',title:'Sin entrenamiento',detail:cats.join(' · '),allDay:true,startsAt:`${key}T12:00:00`}]:vivos;
  return out.sort((a,b)=>(b.allDay?1:0)-(a.allDay?1:0)||new Date(a.startsAt)-new Date(b.startsAt));
}
function diaPorOmision(){const {year,month}=monthBounds(),hoy=new Date();if(selectedDay&&selectedDay.startsWith(`${year}-${pad(month)}`))return selectedDay;return hoy.getFullYear()===year&&hoy.getMonth()+1===month?dayKey(hoy):`${year}-${pad(month)}-01`;}
/* Mismo calendario que el público (30/11/2026): "que el que tenemos nosotros
   sea similar al público, con sus dos vistas, para no tener dos distintos".
   Calendario (de entrada): el mes con chips por día (horas de entrenamiento,
   Partido/Final, puntos de evento, pago y cumpleaños) y abajo la agenda del día.
   Lista: una tarjeta grande por día. Adentro se queda lo que solo ve el staff:
   el +, el Reto y el plan del profe, cumpleaños y tocar un partido. */
const hhmm=d=>`${pad(d.getHours())}:${pad(d.getMinutes())}`;
const horaDe=x=>x.allDay?'Todo el día':hhmm(new Date(x.startsAt));
function render(){
  const {from}=monthBounds();
  const nombre=from.toLocaleDateString('es-MX',{month:'long'});
  $('monthName').textContent=nombre.charAt(0).toUpperCase()+nombre.slice(1);
  $('monthYear').textContent=String(from.getFullYear());
  selectedDay=diaPorOmision();
  renderMonthGrid();renderRail();renderLista();renderRetos();
}
function chipsDelDia(del){
  const horas=[...new Set(del.filter(x=>x.source==='session').map(x=>hhmm(new Date(x.startsAt))))].sort();
  const partidos=del.filter(x=>x.source==='match');
  const puntos=[...new Set(del.filter(x=>!['session','match','sin_entreno'].includes(x.source)).map(colorDe))].slice(0,3);
  return (del.some(x=>x.source==='sin_entreno')?'<i class="ic-chip sin" title="Sin entrenamiento">Sin ent.</i>':'')+partidos.map(x=>{const fin=/\bfinal\b/i.test(`${x.title} ${x.detail}`);return `<i class="ic-chip par${fin?' final':''}">${fin?'Final':'Partido'}</i>`;}).join('')
    +horas.slice(0,2).map(h=>`<i class="ic-chip ent">${h}</i>`).join('')
    +(horas.length>2?`<i class="ic-chip mas">+${horas.length-2}</i>`:'')
    +(puntos.length?`<span class="day-dots">${puntos.map(c=>`<i style="background:${c}"></i>`).join('')}</span>`:'');
}
function renderMonthGrid(){
  const {year,month}=monthBounds(),first=new Date(year,month-1,1),days=new Date(year,month,0).getDate(),offset=(first.getDay()+6)%7,todayKey=dayKey(new Date()),box=$('monthGrid');
  let html=['L','M','M','J','V','S','D'].map(x=>`<span class="weekday" aria-hidden="true">${x}</span>`).join('');
  for(let i=0;i<offset;i++)html+='<span class="day blank" aria-hidden="true"></span>';
  for(let n=1;n<=days;n++){
    const key=`${year}-${pad(month)}-${pad(n)}`,del=itemsDelDia(key),finde=((offset+n-1)%7)>=5;
    html+=`<button type="button" class="day${key===todayKey?' today':''}${key===selectedDay?' selected':''}${finde?' weekend':''}${del.length?'':' vacio'}" data-day="${key}" aria-pressed="${key===selectedDay}" aria-label="${n} de ${esc(first.toLocaleDateString('es-MX',{month:'long'}))}${del.length?`, ${del.length} ${del.length===1?'actividad':'actividades'}`:''}"><b>${n}</b><span class="ic-chips">${chipsDelDia(del)}</span></button>`;
  }
  box.innerHTML=html;
  box.querySelectorAll('[data-day]').forEach(b=>b.addEventListener('click',()=>{selectedDay=b.dataset.day;renderMonthGrid();renderRail();}));
}
// Un renglón de la agenda (el mismo en la agenda del día y en la Lista).
function filaHtml(x){
  const meta=itemMeta(x.source,x),hora=horaDe(x);
  const fin=!x.allDay&&x.endsAt?hhmm(new Date(x.endsAt)):'';
  if(x.source==='birthday'&&x.player){
    const url=x.player._photoUrl,foto=url?`<span class="rail-foto" style="background-image:url('${url.replace(/'/g,'%27')}')"></span>`:`<span class="rail-foto initials">${esc(initials(x.player))}</span>`;
    return `<a class="rail-card ic-row source-birthday has-photo" href="/tanner/?id=${encodeURIComponent(x.player.id)}" style="--c:${colorDe(x)}">${foto}<span class="rail-pie"><strong>${esc(x.title)}</strong><small>${esc(x.detail||'')}</small></span><span class="ic-time"><span class="tos-icon tos-icon-cake" aria-hidden="true"></span></span></a>`;
  }
  if(x.source==='sin_entreno')return `<article class="rail-card ic-row source-sin_entreno"><span class="ic-bar" aria-hidden="true"></span><span class="ic-main"><strong>Sin entrenamiento</strong><small>${esc(x.detail)} · cancelado</small></span><span class="ic-time">Todo el día</span></article>`;
  const sub=[meta.label,x.location,x.detail].filter(Boolean).join(' · ');
  // Tocar un partido abre su hoja (convocados, quién jugó, goles); tocar un
  // entrenamiento (solo quien supervisa) lleva a Formación.
  const est=x.source==='session'?estadoEntrenos[x.sourceId]:null;
  const liga=x.source==='match'&&x.sourceId?`/partidos/?partido=${encodeURIComponent(x.sourceId)}`:(est?'/formacion/':'');
  const PLAN={ready:['listo','Plan listo'],draft:['borrador','Plan en borrador'],none:['pendiente','Sin plan del profe']};
  const extra=est?`<span class="ic-plan">${est.challenge?`<em class="ic-reto">Reto: ${esc(est.challenge)}</em>`:'<em class="ic-reto sin">Sin Reto publicado</em>'}<em class="ic-estado" data-plan="${esc(PLAN[est.plan]?.[0]||'pendiente')}">${esc(PLAN[est.plan]?.[1]||'Sin plan del profe')}</em></span>`:'';
  const tag=liga?'a':'article';
  return `<${tag} class="rail-card ic-row source-${esc(x.source)} fam-${esc(familyOf(x))}${liga?' ic-link':''}"${liga?` href="${esc(liga)}"`:''} style="--c:${colorDe(x)}"><span class="ic-bar" aria-hidden="true"></span><span class="ic-main"><strong>${esc(x.title||meta.label)}</strong><small>${esc(sub)}</small>${extra}</span><span class="ic-time">${esc(hora)}${fin?`<small>${esc(fin)}</small>`:''}</span>${liga?'<span class="ic-chevron" aria-hidden="true">›</span>':''}</${tag}>`;
}
function renderRail(){
  const key=selectedDay,rows=itemsDelDia(key),box=$('agendaRail'),fecha=new Date(`${key}T12:00:00`),esHoy=key===dayKey(new Date());
  const largo=fecha.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long'});
  $('agendaTitle').textContent=esHoy?`Hoy · ${fecha.toLocaleDateString('es-MX',{day:'numeric',month:'long'})}`:largo.charAt(0).toUpperCase()+largo.slice(1);
  // Quien planea edita el día ahí mismo: quitar entrenamientos (con motivo),
  // cerrar el club o poner un partido. Abre el Plan del mes en ese día.
  const edit=$('editDay');if(edit){edit.classList.toggle('hidden',!puedePlanear||!abrirPlan||key<hoyLocal());edit.textContent=rows.some(x=>x.source==='session')?'Quitar o cambiar entrenamientos':'Cambiar este día';}
  const add=$('addOnDay');add.classList.toggle('hidden',!canWrite);add.textContent=`+ Agregar el ${fecha.toLocaleDateString('es-MX',{day:'numeric',month:'short'}).replace('.','')}`;
  $('empty').classList.toggle('hidden',rows.length>0);
  $('empty').textContent=canWrite?'Nada este día. Toca "+ Agregar" para poner algo.':'Nada este día.';
  box.innerHTML=rows.map(filaHtml).join('');
}
// Lista: una tarjeta grande por día, como la agenda pública.
function renderLista(){
  const box=$('listaMes');if(!box)return;
  const {year,month}=monthBounds(),days=new Date(year,month,0).getDate(),todayKey=dayKey(new Date());
  const fest=Object.fromEntries(festivosMX(year).map(f=>[f.date,f.name]));
  const WD=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
  let html='';
  for(let n=1;n<=days;n++){
    const key=`${year}-${pad(month)}-${pad(n)}`,del=itemsDelDia(key),d=new Date(year,month-1,n),finde=d.getDay()===0||d.getDay()===6;
    html+=`<article class="ic-dia${del.length?'':' vacio'}${key===todayKey?' hoy':''}${finde?' finde':''}" id="lista-${key}"><div class="ic-num"><b>${n}</b><span>${WD[d.getDay()]}</span>${key===todayKey?'<i>Hoy</i>':''}</div><div class="ic-dia-cosas">${del.length?del.map(filaHtml).join(''):`<p class="ic-nada">${esc(fest[key]||'Sin actividad')}</p>`}</div>${canWrite?`<button type="button" class="ic-dia-mas" data-agregar="${key}" aria-label="Agregar el ${n}">+</button>`:''}</article>`;
  }
  box.innerHTML=html;
  box.querySelectorAll('[data-agregar]').forEach(b=>b.addEventListener('click',()=>{selectedDay=b.dataset.agregar;abrirAgregar?abrirAgregar(selectedDay):openEventModal(selectedDay);}));
}
function cambiaVista(v){
  vista=v;$('view').dataset.vista=v;
  document.querySelectorAll('.ic-vistas [data-vista]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.vista===v)));
  if(v==='lista'){const hoyEl=document.getElementById(`lista-${dayKey(new Date())}`);if(hoyEl)hoyEl.scrollIntoView({block:'start'});}
}

function openEventModal(dia=''){$('eventModal').classList.remove('hidden');
  // Desde un día: la fecha ya viene puesta, a las 6 de la tarde (la hora de
  // entrenamiento); sólo falta escribir qué es.
  if(dia&&$('eventDate'))$('eventDate').value=`${dia}T18:00`;toggleAudienceFields();setTimeout(()=>$('eventTitle').focus(),30);}
/* Plan del mes: botón y aviso de arriba. El aviso solo lo ven quienes lo
   planean: "diciembre no está publicado" o "plan de enero · vence el 24". */
function hoyLocal(){const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;}
async function montaPlanDelMes(){
  if(!puedePlanear)return;
  abrirPlan=montaPlan({rpc,ctx,abrirEvento:(dia,cb)=>{alGuardarEvento=cb;openEventModal(dia);},alCambiar:()=>{load().catch(()=>{});pintaAvisoPlan();}});
  $('planButton').classList.remove('hidden');
  $('planButton').addEventListener('click',()=>abrirPlan(`${$('month').value}-01`));
  $('editDay')?.addEventListener('click',()=>abrirPlan(`${selectedDay.slice(0,7)}-01`,selectedDay));
  renderRail();
  $('publicaBar')?.addEventListener('click',abrePublicar);
  pintaAvisoPlan();
}
/* Publicar el mes (21/12/2026). Presidencia: "Brandon hizo toda la planeación
   de enero y no hay un botón de publicar... que sea bien fácil de encontrar".
   El botón vivía dentro de "Plan del mes", al final de la página. Ahora, a
   quien planea, una barra dorada fija abajo (siempre a la vista, aunque bajes)
   dice "Publicar enero". Sale para el mes que estás viendo si no está
   publicado; si no, para el siguiente desde el día 15 (o el actual en sus
   primeros 7 días). Al tocarla, una hoja con el resumen y, si hay días con
   partido y entrenamiento de la misma categoría, quitarlos en el mismo toque. */
let planBarra=null;
const mesCorto=m=>{const t=nombreMes(m).split(' ')[0];return t.charAt(0).toUpperCase()+t.slice(1);};
async function pintaAvisoPlan(){
  const bar=$('publicaBar');if(!bar||!puedePlanear)return;
  $('planBanner')?.classList.add('hidden');
  try{
    const hoy=hoyLocal(),[actual,sig]=mesesParaPlanear(hoy),visto=`${$('month').value}-01`,diaHoy=Number(hoy.slice(8,10));
    const pide=m=>rpc('v2_month_plan',{organization_id:ctx.organization_id,month:m});
    let mes='',plan=null;
    if(visto>=actual){const pv=await pide(visto);if(pv&&pv.status!=='published'&&pv.canPlan!==false){mes=visto;plan=pv;}}
    if(!mes&&diaHoy>=15&&visto!==sig){const ps=await pide(sig);if(ps&&ps.status!=='published'){mes=sig;plan=ps;}}
    if(!mes&&diaHoy<=7&&visto!==actual){const pa=await pide(actual);if(pa&&pa.status!=='published'){mes=actual;plan=pa;}}
    planBarra=mes?{mes,plan}:null;
    document.body.classList.toggle('con-publica',!!mes);
    bar.classList.toggle('hidden',!mes);
    if(!mes)return;
    const pl=plazo(plan,hoy);bar.dataset.estado=pl.estado;
    bar.innerHTML=`<span class="pb-txt"><b>Publicar ${esc(mesCorto(mes))}</b><small>Borrador · ${esc(String(pl.texto).split(' · ')[0])}</small></span><span class="pb-ir" aria-hidden="true">›</span>`;
    bar.setAttribute('aria-label',`Publicar ${nombreMes(mes)}. En borrador. ${pl.texto}`);
  }catch(e){bar.classList.add('hidden');document.body.classList.remove('con-publica');}
}
function abrePublicar(){
  if(!planBarra)return;
  const {mes,plan}=planBarra,rev=revisionAntesDePublicar(plan),nombre=mesCorto(mes);
  const fechaC=d=>new Date(`${d}T12:00:00`).toLocaleDateString('es-MX',{weekday:'short',day:'numeric'}).replace('.','');
  const choques=rev.choques||[];
  const lista=[[rev.entrenamientos,'entrenamiento','entrenamientos'],[rev.partidos,'partido','partidos'],[rev.eventos,'evento','eventos'],[rev.quitados,'quitado','quitados']].filter(([n])=>n).map(([n,a,b])=>`<li><b>${n}</b> ${n===1?a:b}</li>`).join('');
  const fest=rev.festivosConEntreno.length?`<p class="pb-ojo">Festivo con entrenamiento: ${rev.festivosConEntreno.map(f=>`${esc(f.name)} (${f.sesiones})`).join(', ')}. Si no se entrena, quítalo en "Revisar el mes".</p>`:'';
  const cho=choques.length?`<div class="pb-choque"><b>${choques.length===1?'Un día tiene':`${choques.length} entrenamientos caen en día de`} partido y entrenamiento</b><ul>${choques.map(c=>`<li>${esc(fechaC(c.date))} · ${esc(c.categoria)} ${esc(c.start||'')}</li>`).join('')}</ul></div>`:'';
  const box=document.createElement('div');box.className='modal-backdrop pb-hoja';box.id='publicaHoja';
  box.innerHTML=`<div class="modal-card pb-card" role="dialog" aria-modal="true" aria-labelledby="pbTit">
    <div class="eyebrow">PLAN DEL MES</div><h2 id="pbTit">Publicar ${esc(nombreMes(mes))}</h2>
    <p class="pb-sub">Al publicar se crean los entrenamientos del mes y todos lo ven: profes, familias y la agenda pública.</p>
    <ul class="pb-resumen">${lista||'<li>Sin entrenamientos ni partidos todavía</li>'}</ul>
    ${cho}${fest}
    <div class="pb-botones">
      ${choques.length?`<button type="button" class="primary" data-pub="quitar">Quitar ${choques.length===1?'ese entrenamiento':`esos ${choques.length}`} y publicar</button><button type="button" class="secondary" data-pub="asi">Publicar así</button>`:`<button type="button" class="primary" data-pub="asi">Publicar ${esc(nombre)}</button>`}
      <button type="button" class="pb-link" data-pub="revisar">Revisar el mes antes</button>
      <button type="button" class="pb-link" data-pub="cerrar">Cancelar</button>
    </div>
    <p id="pbMsg" class="inline-message hidden"></p>
  </div>`;
  document.body.appendChild(box);
  const cierra=()=>box.remove();
  box.addEventListener('click',async e=>{
    if(e.target===box){cierra();return;}
    const b=e.target.closest('[data-pub]');if(!b)return;
    const k=b.dataset.pub;
    if(k==='cerrar'){cierra();return;}
    if(k==='revisar'){cierra();abrirPlan&&abrirPlan(mes);return;}
    box.querySelectorAll('button').forEach(x=>x.disabled=true);b.textContent='Publicando…';
    try{
      if(k==='quitar')for(const c of choques)await rpc('v2_add_schedule_exception',{organization_id:ctx.organization_id,exception:{date:c.date,kind:'cancelacion',categoryId:c.categoryId,slotId:c.slotId,reason:'Hay partido ese día'}});
      await rpc('v2_publish_month_plan',{organization_id:ctx.organization_id,month:mes});
      cierra();toast(`${nombre} publicado. Ya lo ven profes y familias.`);
      await pintaAvisoPlan();load().catch(()=>{});
    }catch(err){const m=box.querySelector('#pbMsg');m.textContent=/Not authorized/.test(err?.message||'')?'Solo Dirección deportiva o Presidencia pueden publicar.':/Past month/.test(err?.message||'')?'Ese mes ya pasó.':'No se pudo publicar. Intenta de nuevo.';m.dataset.type='error';m.classList.remove('hidden');box.querySelectorAll('button').forEach(x=>x.disabled=false);b.textContent='Intentar de nuevo';}
  });
}

function closeEventModal(){$('eventModal').classList.add('hidden');$('eventForm').reset();msg('eventMessage');toggleAudienceFields();}
function toggleAudienceFields(){const on=$('eventNotify').checked;$('audienceRow').classList.toggle('hidden',!on);const role=$('eventAudienceType').value==='role';$('eventAudienceRole').closest('label').classList.toggle('hidden',!role);}

async function saveEvent(e){
  e.preventDefault();msg('eventMessage');
  const btn=$('saveEvent');btn.disabled=true;
  try{
    const notify=$('eventNotify').checked,audienceType=notify?$('eventAudienceType').value:'club',audienceValue=(notify&&audienceType==='role')?($('eventAudienceRole').value||null):null;
    await rpc('v2_upsert_club_event_notify',{organization_id:ctx.organization_id,event_id:null,title:$('eventTitle').value.trim(),starts_at:localIso($('eventDate').value),event_type:$('eventType').value,location:$('eventLocation').value.trim()||null,status:$('eventStatus').value,rival:$('eventRival').value.trim()||null,jersey:$('eventJersey').value.trim()||null,notes:$('eventNotes').value.trim()||null,notify,audience_type:audienceType,audience_value:audienceValue});
    await load();
    closeEventModal();
    if(alGuardarEvento){const cb=alGuardarEvento;alGuardarEvento=null;cb();}
    if(window.tosAlert)await window.tosAlert({kicker:'CALENDARIO',title:'Evento guardado',message:notify?'Se agregó a la agenda y se avisó al club.':'Se agregó a la agenda del club.'});
  }catch(err){msg('eventMessage',friendly(err));}
  finally{btn.disabled=false;}
}

/* Póster del mes (fase 2): sale de lo mismo que ve el calendario, sin
   cumpleaños ni lo interno (eso lo filtra posterData). */
let posterFormat='post',posterCanvas=null;
function posterBrand(){
  const b=window.__tosBranding||{},c=b.colors||{};
  const name=nombreDelClub(ctx);
  const crest=brandingAssetUrl(b.assets?.mark)||(/tannery/i.test(name)?'/brand/crest-gold.png':null);
  return {name,primary:c.primary||'#07191e',secondary:c.secondary||'#056c7f',accent:c.accent||'#b8a464',crestUrl:crest};
}
function posterFileName(ext){const {year,month}=monthBounds();return `calendario-${year}-${pad(month)}${posterFormat==='story'?'-historia':''}.${ext}`;}
async function renderPoster(){
  msg('posterMessage');$('posterStatus').classList.remove('hidden');$('posterStatus').textContent='Armando el póster…';
  const {year,month}=monthBounds();
  posterCanvas=posterCanvas||document.createElement('canvas');
  await drawPoster(posterCanvas,posterData(calendarItems,{year,month}),posterBrand(),posterFormat);
  $('posterPreview').src=posterCanvas.toDataURL('image/jpeg',.85);
  $('posterStatus').classList.add('hidden');
}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);}
async function openPoster(){
  $('posterModal').classList.remove('hidden');
  const canShare=!!(navigator.canShare&&navigator.canShare({files:[new File([new Blob(['x'],{type:'image/png'})],'x.png',{type:'image/png'})]}));
  $('posterShare').classList.toggle('hidden',!canShare);
  try{await renderPoster();}catch(err){$('posterStatus').classList.add('hidden');msg('posterMessage',friendly(err));}
}
function closePoster(){$('posterModal').classList.add('hidden');}
async function posterAction(kind,btn){
  if(!posterCanvas)return;btn.disabled=true;msg('posterMessage');
  try{
    if(kind==='pdf'){downloadBlob(await posterPdf(posterCanvas),posterFileName('pdf'));}
    else{
      const blob=await posterBlob(posterCanvas);
      if(kind==='share'){
        const file=new File([blob],posterFileName('png'),{type:'image/png'});
        try{await navigator.share({files:[file],title:`Calendario · ${nombreDelClub(ctx)}`});}catch(err){if(err?.name!=='AbortError')throw err;}
      }else downloadBlob(blob,posterFileName('png'));
    }
  }catch(err){msg('posterMessage',friendly(err));}
  finally{btn.disabled=false;}
}

function shiftMonth(delta){const [y,m]=$('month').value.split('-').map(Number);$('month').value=monthValue(new Date(y,m-1+delta,1));selectedDay='';load();}

$('eventForm')?.addEventListener('submit',saveEvent);
$('month')?.addEventListener('change',load);
$('prevMonth')?.addEventListener('click',()=>shiftMonth(-1));
$('nextMonth')?.addEventListener('click',()=>shiftMonth(1));
document.querySelectorAll('.ic-vistas [data-vista]').forEach(b=>b.addEventListener('click',()=>cambiaVista(b.dataset.vista)));
$('todayButton')?.addEventListener('click',()=>{$('month').value=monthValue();selectedDay=dayKey(new Date());load();});
$('addEventButton')?.addEventListener('click',()=>abrirAgregar?abrirAgregar(selectedDay):openEventModal(selectedDay));
$('addOnDay')?.addEventListener('click',()=>abrirAgregar?abrirAgregar(selectedDay):openEventModal(selectedDay));
$('closeEventModal')?.addEventListener('click',closeEventModal);
$('posterButton')?.addEventListener('click',openPoster);
$('closePoster')?.addEventListener('click',closePoster);
$('posterModal')?.addEventListener('click',e=>{if(e.target.id==='posterModal')closePoster();});
$('posterPng')?.addEventListener('click',e=>posterAction('png',e.currentTarget));
$('posterPdfBtn')?.addEventListener('click',e=>posterAction('pdf',e.currentTarget));
$('posterShare')?.addEventListener('click',e=>posterAction('share',e.currentTarget));
document.querySelectorAll('[data-poster-format]').forEach(b=>b.addEventListener('click',()=>{posterFormat=b.dataset.posterFormat;document.querySelectorAll('[data-poster-format]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderPoster().catch(err=>msg('posterMessage',friendly(err)));}));
$('eventModal')?.addEventListener('click',e=>{if(e.target.id==='eventModal')closeEventModal();});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(!$('eventModal').classList.contains('hidden'))closeEventModal();if(!$('posterModal').classList.contains('hidden'))closePoster();});
$('eventNotify')?.addEventListener('change',toggleAudienceFields);
$('eventAudienceType')?.addEventListener('change',toggleAudienceFields);
// Deslizar el mes a los lados para cambiarlo, como en el iPhone.
(()=>{let x0=null,y0=null;const g=$('monthGrid');if(!g)return;g.addEventListener('touchstart',e=>{const t=e.touches[0];x0=t.clientX;y0=t.clientY;},{passive:true});g.addEventListener('touchend',e=>{if(x0===null)return;const t=e.changedTouches[0],dx=t.clientX-x0,dy=t.clientY-y0;x0=null;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)shiftMonth(dx<0?1:-1);},{passive:true});})();

boot().catch(e=>{$('deniedText').textContent=friendly(e);show('deniedView');});
