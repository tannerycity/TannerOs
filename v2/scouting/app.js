import { SUPABASE_LLAVE, SUPABASE_URL } from '../config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { getSignedPhotoUrl, getSignedPhotoUrls } from '/v2/photo-cache.js';
import { fotoAttrs } from '/v2/foto-grande.js';
import { nombreDelClub } from '/v2/club.js';
import { fechaNacimiento } from '/v2/fecha-nacimiento.js';
import { encodeVariant, THUMB_MAX_SIDE, THUMB_MAX_BYTES, FULL_MAX_SIDE, FULL_MAX_BYTES, UPLOAD_CACHE_CONTROL} from '/v2/image-encode.js';
import { cuidaTelefonos, telefonosListos } from '/v2/telefono.js';
cuidaTelefonos();

const supabase=createClient(
  SUPABASE_URL,
  SUPABASE_LLAVE,
  {auth:{persistSession:true,autoRefreshToken:true}}
);

const $=id=>document.getElementById(id);
let tab='atender',sigue={interes:'',paso:'',cuando:'',fecha:''},notas=[];
let ctx=null,reports=[],current=null,canWrite=false,selectedQuality='',pendingPhoto=null,pendingPreviewUrl=null,createProspect=null,editQualities=[];
const linkedProspect=(()=>{const q=new URLSearchParams(location.search),id=q.get('prospect');return id?{id,name:q.get('name')||'',category:q.get('category')||'',type:q.get('type')||''}:null;})();
const DAY=86400000;
const PHOTO_BUCKET='tanneros-private',MAX_PHOTO_BYTES=5*1024*1024;

function show(id){['loadingView','deniedView','view'].forEach(v=>$(v)?.classList.toggle('hidden',v!==id));}
function message(id,text='',type='error'){const el=$(id);if(!el)return;el.textContent=text;el.dataset.type=type;el.classList.toggle('hidden',!text);}
async function rpc(name,params={}){const {data,error}=await supabase.rpc(name,params);if(error)throw error;return data;}
function localInput(date=new Date()){const d=new Date(date);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16);}
function toIsoOrNull(v){return v?new Date(v).toISOString():null;}
function fmtDate(v){if(!v)return '—';return new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short'}).format(new Date(v));}
function fmtBirthDate(v){if(!v)return '—';return new Intl.DateTimeFormat('es-MX',{dateStyle:'long'}).format(new Date(`${v}T12:00:00`));}
function age(birth){if(!birth)return null;const b=new Date(`${birth}T12:00:00`),n=new Date();let a=n.getFullYear()-b.getFullYear();const m=n.getMonth()-b.getMonth();if(m<0||(m===0&&n.getDate()<b.getDate()))a--;return a>=0?a:null;}
function score(v){return v==null||v===''?null:Number(v);}
function safe(v){return String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));}
function highInterest(v){return ['alto','alta','high'].includes(String(v||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase());}
function open(r){return r.status==='open';}
function priority(r){return open(r)&&highInterest(r.interest_level);}
function overdue(r){return open(r)&&r.next_action_at&&new Date(r.next_action_at).getTime()<Date.now();}
function cooling(r){return open(r)&&!r.next_action_at&&r.observed_at&&(Date.now()-new Date(r.observed_at).getTime())>=10*DAY;}
function unplanned(r){return open(r)&&!r.next_action_at;}
function signed(r){return Boolean(r.player_id);}
function daysSince(v){if(!v)return null;return Math.max(0,Math.floor((Date.now()-new Date(v).getTime())/DAY));}
function pipelineMatch(r,value){if(!value)return true;return value==='priority'?priority(r):value==='overdue'?overdue(r):value==='cooling'?cooling(r):value==='unplanned'?unplanned(r):value==='signed'?signed(r):true;}
function pipelineRank(r){if(overdue(r))return 0;if(priority(r))return 1;if(cooling(r))return 2;if(open(r))return 3;if(signed(r))return 4;return 5;}
function initials(name){return String(name||'TC').split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();}
function scoreWord(v){const n=Number(v);return n>=9?'Sobresale':n>=7?'Destaca':n>=5?'Cumple':n>0?'Por desarrollar':'Sin evaluar';}
function loadImage(file){return new Promise((resolve,reject)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('No pudimos leer la foto.'));};img.src=url;});}
async function preparePhoto(file){if(!file||!String(file.type||'').startsWith('image/'))throw new Error('Selecciona una imagen válida.');const img=await loadImage(file);const full=await encodeVariant(img,FULL_MAX_SIDE,.82,FULL_MAX_BYTES),thumb=await encodeVariant(img,THUMB_MAX_SIDE,.75,THUMB_MAX_BYTES);return{full,thumb};}
async function uploadScoutPhoto(reportId,file){
  const prepared=await preparePhoto(file),stamp=Date.now();
  const prefix=`organizations/${ctx.organization_id}/scouting/${reportId}/`;
  const path=`${prefix}profile-${stamp}.${prepared.full.ext}`,thumbPath=`${prefix}profile-${stamp}-thumb.${prepared.thumb.ext}`;
  const previous=reports.find(r=>r.id===reportId),previousPath=previous?.photo_path,previousThumbPath=previous?.photo_thumb_path;
  const [{error:fullErr},{error:thumbErr}]=await Promise.all([
    supabase.storage.from(PHOTO_BUCKET).upload(path,prepared.full.blob,{contentType:prepared.full.mime,cacheControl: UPLOAD_CACHE_CONTROL,upsert:false}),
    supabase.storage.from(PHOTO_BUCKET).upload(thumbPath,prepared.thumb.blob,{contentType:prepared.thumb.mime,cacheControl: UPLOAD_CACHE_CONTROL,upsert:false}),
  ]);
  if(fullErr||thumbErr){await Promise.all([supabase.storage.from(PHOTO_BUCKET).remove([path]).catch(()=>{}),supabase.storage.from(PHOTO_BUCKET).remove([thumbPath]).catch(()=>{})]);throw fullErr||thumbErr;}
  try{
    await rpc('v2_set_scouting_photo',{organization_id:ctx.organization_id,report_id:reportId,photo_path:path,photo_thumb_path:thumbPath});
  }catch(e){
    await Promise.all([supabase.storage.from(PHOTO_BUCKET).remove([path]).catch(()=>{}),supabase.storage.from(PHOTO_BUCKET).remove([thumbPath]).catch(()=>{})]);
    throw e;
  }
  if(previousPath&&previousPath!==path&&previousPath.startsWith(prefix))await supabase.storage.from(PHOTO_BUCKET).remove([previousPath]);
  if(previousThumbPath&&previousThumbPath!==thumbPath&&previousThumbPath.startsWith(prefix))await supabase.storage.from(PHOTO_BUCKET).remove([previousThumbPath]);
  return path;
}
async function loadPhotos(){
  const rows=await rpc('v2_scouting_photos',{organization_id:ctx.organization_id})||[];
  const byId=new Map(rows.map(x=>[x.report_id,x]));
  reports.forEach(r=>{const row=byId.get(r.id);r.photo_path=row?.photo_path||null;r.photo_thumb_path=row?.photo_thumb_path||null;r.photo_url=null;r.photo_thumb_url=null;});
  // Las fotos subidas antes del 28/08/2026 no tienen miniatura: para esas la
  // lista usa la foto completa, si no se quedaban sin cara.
  const miniatura=r=>r.photo_thumb_path||r.photo_path;
  const paths=[...new Set(reports.map(miniatura).filter(Boolean))];
  if(!paths.length)return;
  const map=await getSignedPhotoUrls(supabase,PHOTO_BUCKET,paths);
  reports.forEach(r=>{r.photo_thumb_url=(miniatura(r)&&map[miniatura(r)])||null;});
}
// Repara una sola vez las fotos sin miniatura: con la foto ya firmada se hace
// la miniatura aquí mismo, se sube junto al original y se guarda. Después la
// lista vuelve a pedir sólo miniaturas. Sin permiso de escritura, no se toca.
async function reparaMiniaturas(){
  if(!canWrite)return;
  for(const r of reports.filter(x=>x.photo_path&&!x.photo_thumb_path&&x.photo_thumb_url)){
    try{
      const blob=await fetch(r.photo_thumb_url).then(res=>{if(!res.ok)throw new Error('foto');return res.blob();});
      const img=await loadImage(blob),thumb=await encodeVariant(img,THUMB_MAX_SIDE,.75,THUMB_MAX_BYTES);
      const thumbPath=r.photo_path.replace(/\.[a-z0-9]+$/i,`-thumb.${thumb.ext}`);
      const {error}=await supabase.storage.from(PHOTO_BUCKET).upload(thumbPath,thumb.blob,{contentType:thumb.mime,cacheControl:UPLOAD_CACHE_CONTROL,upsert:false});
      if(error&&!/exists|duplicate/i.test(error.message||''))throw error;
      await rpc('v2_set_scouting_photo',{organization_id:ctx.organization_id,report_id:r.id,photo_path:r.photo_path,photo_thumb_path:thumbPath});
      r.photo_thumb_path=thumbPath;
    }catch(_){/* Se intenta otra vez la próxima que se abra. La lista ya muestra la foto. */}
  }
}
function setPhotoPreview(file){pendingPhoto=file||null;if(pendingPreviewUrl)URL.revokeObjectURL(pendingPreviewUrl);pendingPreviewUrl=file?URL.createObjectURL(file):null;const box=$('scoutPhotoPreview');box.innerHTML=pendingPreviewUrl?`<img src="${safe(pendingPreviewUrl)}" alt="Vista previa del jugador">`:'<span class="tos-icon tos-icon-camera" aria-hidden="true"></span><strong>Agregar foto</strong><small>Cámara o galería</small>';}
async function renderDetailPhoto(r){const box=$('detailPhoto');if(!box)return;if(!r.photo_url&&r.photo_path){try{r.photo_url=await getSignedPhotoUrl(supabase,PHOTO_BUCKET,r.photo_path);}catch{r.photo_url=null;}}box.innerHTML=r.photo_url?`<img src="${safe(r.photo_url)}" alt="Foto de ${safe(r.observed_name||'jugador')}">`:`<span>${safe(initials(r.observed_name))}</span>`;Object.assign(box.dataset,{fotoGrande:r.photo_path||'',fotoBucket:PHOTO_BUCKET,fotoNombre:r.observed_name||''});if(canWrite)box.dataset.fotoCambiar='#changeScoutPhoto';else delete box.dataset.fotoCambiar;$('changeScoutPhoto').disabled=!canWrite&&!r.photo_url;}
function toast(text){const el=$('scoutToast');if(!el)return;el.textContent=text;el.classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('visible'),3200);}

async function boot(){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session){location.href='/';return;}
  const rows=await rpc('v2_my_context');
  if(!rows?.length){$('deniedText').textContent='Tu cuenta no está vinculada a una organización.';show('deniedView');return;}
  ctx=rows[0];
  const modules=await rpc('v2_my_modules',{organization_id:ctx.organization_id});
  const mod=modules.find(m=>m.module_code==='scouting');
  if(!mod?.enabled||!mod?.can_read){$('deniedText').textContent='Tu rol no tiene acceso al módulo de Scouting.';show('deniedView');return;}
  canWrite=Boolean(mod.can_write);
  $('orgName').textContent=ctx.organization_name||'';
  $('roleBadge').textContent=ctx.is_owner?'Propietario':(ctx.role||'Miembro');
  $('newScout').classList.toggle('hidden',!canWrite);
  await load();
  show('view');
  if(linkedProspect&&canWrite)openCreate(linkedProspect);
}

async function load(){
  reports=await rpc('v2_scouting_reports',{organization_id:ctx.organization_id,prospect_id:null});
  reports=Array.isArray(reports)?reports:[];
  await loadPhotos();
  renderKpis();
  renderList();
  reparaMiniaturas();
}

/* ---------- El radar (h139, 21/12/2026) ----------
 * Presidencia: "parece sistema, no un programa de scouting deportivo". Mockup
 * aprobado: lo que toca hoy arriba, pestañas Por atender / Prioritarios /
 * Todos, y cada jugador con su foto, su calificación y lo que sigue. */
const inicioHoy=()=>{const d=new Date();d.setHours(0,0,0,0);return d;};
const finHoy=()=>new Date(inicioHoy().getTime()+DAY);
function atender(r){return open(r)&&!signed(r)&&(!r.next_action_at||new Date(r.next_action_at)<finHoy());}
function despues(r){return open(r)&&!signed(r)&&r.next_action_at&&new Date(r.next_action_at)>=finHoy();}
function aPrueba(r){return open(r)&&/prueba/i.test(r.verdict||'');}
function enFichajes(r){return /fichajes/i.test(r.verdict||'');}
function promedio(r){const v=[r.technical_score,r.physical_score,r.tactical_score,r.mental_score].filter(x=>x!=null&&x!=='').map(Number);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;}
function fechaCorta(v){if(!v)return '';const f=new Date(v);return new Intl.DateTimeFormat('es-MX',{weekday:'short',day:'numeric',month:'short'}).format(f).replace(/\./g,'').replace(',','').toLowerCase();}
function fechaChip(v){if(!v)return '';const f=new Date(v);return `${f.getDate()} ${new Intl.DateTimeFormat('es-MX',{month:'short'}).format(f).replace('.','')}`.toUpperCase();}
function pasoDe(r){const v=String(r.verdict||'');return /prueba/i.test(v)?'prueba':/fichajes/i.test(v)?'fichajes':/no continuar|descart/i.test(v)?'descartar':/observ|ver/i.test(v)?'ver':'';}
const PASO={ver:'Verlo otra vez',prueba:'Prueba',fichajes:'En Fichajes',descartar:'Descartado'};
function etiqueta(r){
  if(signed(r))return['Fichado','oro'];
  if(!open(r))return enFichajes(r)?['En Fichajes','azul']:['Descartado','neutro'];
  const paso=PASO[pasoDe(r)]||r.verdict||'Seguimiento';
  if(!r.next_action_at){const d=daysSince(r.observed_at||r.created_at);return d!=null&&d>=10?[`${d} días sin verlo`,'rojo']:['Sin siguiente paso','neutro'];}
  const n=new Date(r.next_action_at);
  if(n<inicioHoy())return[`Atrasado · ${paso}`,'rojo'];
  if(n<finHoy())return[`Hoy · ${paso}`,'aviso'];
  return[`${paso} · ${fechaCorta(n)}`,aPrueba(r)?'ok':'neutro'];
}
function urgencia(r){if(r.next_action_at&&new Date(r.next_action_at)<inicioHoy())return 0;if(!r.next_action_at)return 1;return 2;}
function renderKpis(){
  const hoy=reports.filter(atender).length,prio=reports.filter(priority).length,prueba=reports.filter(aPrueba).length,frios=reports.filter(cooling).length;
  $('scTabN').textContent=hoy||'';
  $('scSemana').innerHTML=`<i aria-hidden="true"></i><i aria-hidden="true"></i><span class="sc2-chip-oro">ESTA SEMANA</span>
    <div class="sc2-semana-num"><div><b class="oro">${hoy}</b><small>por atender hoy</small></div><div><b>${prio}</b><small>prioritarios</small></div><div><b>${prueba}</b><small>a prueba</small></div></div>
    <div class="sc2-semana-pie">${frios?`<span><b>${frios} ${frios===1?'se está enfriando':'se están enfriando'}</b> · más de 10 días sin siguiente paso</span><button type="button" data-ir-tab="atender">Ver</button>`:'<span><b>Radar al día.</b> Nadie se está enfriando.</span>'}</div>`;
}
function filtered(){
  const pos=$('posFilter').value,q=$('searchScout').value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  return reports.filter(r=>{
    if(pos&&!String(r.player_position||'').toLowerCase().includes(pos.toLowerCase().slice(0,5)))return false;
    if(!q)return true;
    const hay=[r.observed_name,r.player_position,r.category,r.observed_location,r.verdict,r.guardian_name,r.star_quality,String(r.birth_date||'').slice(0,4)].filter(Boolean).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    return hay.includes(q);
  });
}
const masReciente=(a,b)=>new Date(b.observed_at||b.created_at||0)-new Date(a.observed_at||a.created_at||0);
function fila(r){
  const avg=promedio(r),[txt,tono]=etiqueta(r),anio=String(r.birth_date||'').slice(0,4);
  const sub=[r.player_position,r.category||anio,r.observed_location].filter(Boolean).join(' · ')||'Completar datos';
  return `<button type="button" class="sc2-fila" data-report-id="${safe(r.id)}"><span class="scout-avatar sc2-ava"${fotoAttrs({path:r.photo_path,bucket:PHOTO_BUCKET,nombre:r.observed_name})}>${r.photo_thumb_url?`<img src="${safe(r.photo_thumb_url)}" alt="Foto de ${safe(r.observed_name||'jugador')}">`:safe(initials(r.observed_name))}</span>
    <span class="sc2-fila-txt"><b>${safe(r.observed_name||'Sin nombre')}</b><small>${safe(sub)}</small><em class="sc2-et ${tono}">${safe(txt)}</em></span>
    <span class="sc2-cal${avg!=null&&avg>=7?' alta':''}">${avg==null?'—':avg.toFixed(1)}</span></button>`;
}
function renderList(){
  const base=filtered(),list=$('scoutList');
  document.querySelectorAll('#scTabs [data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));
  const grupos=tab==='atender'?[['Por atender','Lo más urgente primero',base.filter(atender).sort((a,b)=>urgencia(a)-urgencia(b)||masReciente(a,b))],['Después','Ya tienen fecha',base.filter(despues).sort((a,b)=>new Date(a.next_action_at)-new Date(b.next_action_at))]]
    :tab==='prioritarios'?[['Prioritarios','Interés alto',base.filter(priority).sort((a,b)=>urgencia(a)-urgencia(b)||masReciente(a,b))]]
    :[['En el radar','Del más reciente al más antiguo',[...base].sort((a,b)=>pipelineRank(a)-pipelineRank(b)||masReciente(a,b))]];
  const html=grupos.filter(([, ,rows])=>rows.length).map(([t,s2,rows])=>`<section class="sc2-grupo-lista"><div class="sc2-grupo-cab"><b>${rows.length} ${safe(t.toLowerCase()==='después'?'después':t.toLowerCase())}</b><span>${safe(s2)}</span></div>${rows.map(fila).join('')}</section>`).join('');
  list.innerHTML=html;
  const vacio=!html;$('empty').classList.toggle('hidden',!vacio);
  $('empty').textContent=reports.length?(tab==='atender'?'Nadie por atender. Radar al día.':'No encontramos talento con esos filtros.'):'Todavía no hay jugadores observados. Toca "Observar" para agregar el primero.';
}

function openCreate(prospect=null){
  current=null;createProspect=prospect&&prospect.id?prospect:null;
  $('drawer').classList.remove('sc2-modo-ficha');$('drawerEyebrow').textContent='NUEVO JUGADOR OBSERVADO';$('drawerName').textContent='Detectar talento';$('drawerMeta').textContent='Nueva observación en cancha';
  $('createSection').classList.remove('hidden');$('detailSection').classList.add('hidden');$('followupSection').classList.add('hidden');
  $('deleteSection')?.classList.add('hidden');
  ['observedName','observedLocation','playerPosition','category','technicalScore','physicalScore','tacticalScore','mentalScore','starQuality','createVerdict','createNotes','birthDate','residence','dominantFoot','heightCm','guardianName','contactPhone'].forEach(id=>$(id).value='');
  selectedQualities=[];document.querySelectorAll('[data-score],[data-quality],[data-decision]').forEach(b=>b.classList.remove('selected'));$('quickDecision').value='follow';$('createVerdict').value='Volver a observar';document.querySelector('[data-decision="follow"]')?.classList.add('selected');
  if(createProspect){$('observedName').value=createProspect.name;$('category').value=createProspect.category;$('playerPosition').value=createProspect.type==='goalkeeper'?'Portero':'';$('drawerName').textContent=createProspect.name||'Evaluar prospecto';$('drawerMeta').textContent='Prospecto vinculado desde Captación';}
  setPhotoPreview(null);
  $('observedAt').value=localInput();message('createMessage');openDrawer();
}

function scoreCards(r){
  const items=[['Técnico',r.technical_score],['Físico',r.physical_score],['Táctico',r.tactical_score],['Mental',r.mental_score]];
  const max=Math.max(...items.map(([,v])=>v==null?-1:Number(v)));
  $('scoreCards').innerHTML=items.map(([label,v])=>{const n=v==null||v===''?null:Number(v);return `<div class="sc2-attr"><span>${label}</span><span class="sc2-attr-barra"><i class="${n!=null&&n===max&&n>=7?'oro':''}" style="width:${n==null?0:Math.max(0,Math.min(100,n*10))}%"></i></span><b>${n==null?'—':(Number.isInteger(n)?n:n.toFixed(1))}</b></div>`;}).join('');
  const chips=String(r.star_quality||'').split(',').map(x=>x.trim()).filter(Boolean);
  $('scChips').innerHTML=chips.map(c=>`<span>${safe(c)}</span>`).join('');
  $('scChips').classList.toggle('hidden',!chips.length);
}

function facts(r){
  const nac=r.birth_date?(()=>{const [y,m,d]=String(r.birth_date).slice(0,10).split('-').map(Number);return y&&m&&d?`${d} ${['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'][m-1]} ${y}`:fmtBirthDate(r.birth_date);})():null;
  const tiles=[['Nació',nac],['Categoría',r.category],['Posición',r.player_position],['Pie hábil',r.dominant_foot],['Estatura',r.height_cm==null?null:`${(Number(r.height_cm)/100).toFixed(2)} m`],['Vive en',r.residence]];
  $('detailFacts').innerHTML=tiles.map(([k,v])=>{const vacio=v==null||String(v).trim()===''||/^por definir$/i.test(String(v).trim());return `<div class="sc2-dato${vacio?' vacio':''}"><b>${safe(vacio?'Por definir':v)}</b><span>${safe(k)}</span></div>`;}).join('');
  const papa=String(r.guardian_name||'').trim(),tel=String(r.contact_phone||'').replace(/\D/g,'');
  $('scFamilia').classList.toggle('hidden',!papa||tel.length>=10);
  if(papa){$('scFamNombre').textContent=papa;$('scFamIni').textContent=papa.split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();$('scFamRol').textContent=r.contact_phone?`Papá, mamá o tutor · ${r.contact_phone}`:'Papá, mamá o tutor · sin teléfono';}
  const origen=r.player_id?['tanner','Ya es jugador del club']:r.prospect_id?['fichajes','Está en Fichajes']:['scout',r.source&&!/^scouting$/i.test(r.source)?`Llegó por ${String(r.source).toLowerCase()}`:'Detectado en scouting'];
  $('scOrigen').innerHTML=`<span class="${origen[0]}">${safe(origen[1])}</span>`;
}

function carta(r){
  const a=age(r.birth_date),avg=promedio(r);
  $('scPosCat').textContent=[r.player_position,r.category||String(r.birth_date||'').slice(0,4)].filter(Boolean).join(' · ').toUpperCase()||'JUGADOR OBSERVADO';
  $('scNombre').textContent=r.observed_name||'Sin nombre';
  const pills=[a==null?null:`${a} años`,r.dominant_foot?`Pie ${String(r.dominant_foot).toLowerCase()}`:null,r.height_cm?`${(Number(r.height_cm)/100).toFixed(2)} m`:null,r.residence].filter(Boolean);
  $('scPills').innerHTML=pills.map(x=>`<span>${safe(x)}</span>`).join('');
  $('scNota').textContent=avg==null?'—':avg.toFixed(1);$('scNotaTxt').textContent=avg==null?'SIN EVALUAR':scoreWord(avg).toUpperCase();
  $('scQuien').innerHTML=[r.detected_by_name?`Lo vio <b>${safe(r.detected_by_name)}</b>`:'Observado',safe(fechaCorta(r.observed_at)),safe(r.observed_location||'')].filter(Boolean).join(' · ');
  let alerta='';
  if(open(r)&&!signed(r)){
    if(!r.next_action_at){const d=daysSince(r.observed_at||r.created_at);if(d!=null&&d>=10)alerta=`<b>${d} días sin verlo.</b> Decide qué sigue.`;}
    else if(new Date(r.next_action_at)<inicioHoy())alerta=`<b>Tocaba ${safe((PASO[pasoDe(r)]||'seguimiento').toLowerCase())} el ${safe(fechaCorta(r.next_action_at))}.</b> Decide qué sigue.`;
  }
  $('scAlerta').innerHTML=alerta;$('scAlerta').classList.toggle('hidden',!alerta);
  const tel=String(r.contact_phone||'').replace(/\D/g,'');
  $('scWhats').classList.toggle('hidden',tel.length<10);
  if(tel.length>=10){
    const papa=String(r.guardian_name||'').trim(),nino=String(r.observed_name||'').split(/\s+/)[0]||'su hijo';
    $('scWhatsNombre').textContent=papa?`Escribirle a ${papa}`:'Escribirle a su papá o mamá';$('scWhatsTel').textContent=r.contact_phone;
    $('scWhats').href=`https://wa.me/${tel.length===10?`52${tel}`:tel}?text=${encodeURIComponent(`Hola${papa?` ${papa.split(/\s+/)[0]}`:''}, te saludamos de ${nombreDelClub(ctx)}. Te escribimos por ${nino}. `)}`;
  }
}

function fechaSigue(){
  if(sigue.cuando==='fecha')return sigue.fecha?new Date(`${sigue.fecha}T10:00`):null;
  const n=Number(sigue.cuando);if(!n)return null;const d=new Date();d.setDate(d.getDate()+n);d.setHours(10,0,0,0);return d;
}
function pintaSigue(){
  document.querySelectorAll('[data-sc-interes]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scInteres===sigue.interes)));
  document.querySelectorAll('[data-sc-paso]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scPaso===sigue.paso)));
  document.querySelectorAll('[data-sc-cuando]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scCuando===sigue.cuando)));
  const conFecha=sigue.paso==='ver'||sigue.paso==='prueba';
  $('scCuandoCaja').classList.toggle('hidden',!conFecha);
  $('scFecha').classList.toggle('hidden',sigue.cuando!=='fecha');$('scFecha').value=sigue.fecha||'';
  const f=fechaSigue(),btn=$('saveFollowup');
  btn.textContent=sigue.paso==='fichajes'?'Pasar a Fichajes':sigue.paso==='descartar'?'Descartar jugador':conFecha&&f?`Guardar · ${sigue.paso==='prueba'?'prueba':'verlo'} el ${fechaCorta(f)}`:'Guardar';
  btn.classList.toggle('rojo',sigue.paso==='descartar');
}
function pintaBitacora(){
  const r=current;if(!r)return;
  const items=[...notas.map(n=>({at:n.at,body:n.body,by:n.by,kind:n.kind}))];
  if(r.notes)items.push({at:r.observed_at||r.created_at,body:r.notes,by:r.detected_by_name,kind:'nota'});
  $('scBitacora').innerHTML=items.length?items.map(n=>`<li class="${n.kind==='seguimiento'?'seg':''}"><b>${safe(fechaChip(n.at))}</b><span>${safe(n.body)}${n.by?` <small>· ${safe(n.by)}</small>`:''}</span></li>`).join(''):'<li class="vacio"><span>Todavía sin notas. Cada vez que alguien lo vea, que deje una.</span></li>';
}
async function cargaNotas(id){
  notas=[];pintaBitacora();
  try{notas=await rpc('v2_scouting_notes',{organization_id:ctx.organization_id,report_id:id})||[];}catch{notas=[];}
  if(current?.id===id)pintaBitacora();
}

async function openReport(id){
  const r=reports.find(x=>x.id===id);if(!r)return;
  try{const detail=await rpc('v2_scouting_report_detail',{organization_id:ctx.organization_id,report_id:id});if(detail&&typeof detail==='object')Object.assign(r,detail);}catch(error){console.warn('No fue posible cargar el detalle completo de Scouting.',error);}
  current=r;
  $('drawer').classList.add('sc2-modo-ficha');
  $('drawerEyebrow').textContent='SCOUTING';$('drawerName').textContent=r.observed_name||'Sin nombre';$('drawerMeta').textContent='';
  $('createSection').classList.add('hidden');$('editSection')?.classList.add('hidden');$('detailSection').classList.remove('hidden');$('followupSection').classList.remove('hidden');
  $('deleteSection')?.classList.toggle('hidden',!canWrite);$('deleteConfirm')?.classList.add('hidden');$('deleteScout')?.classList.remove('hidden');
  scoreCards(r);facts(r);carta(r);
  await renderDetailPhoto(r);
  $('editScout')?.classList.toggle('hidden',!canWrite);
  const interes=String(r.interest_level||'').toLowerCase();
  sigue={interes:['alto','medio','bajo'].includes(interes)?interes:'',paso:open(r)?pasoDe(r):'',cuando:'',fecha:''};
  if(r.next_action_at&&open(r)){sigue.cuando='fecha';const d=new Date(r.next_action_at);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());sigue.fecha=d.toISOString().slice(0,10);}
  document.querySelectorAll('[data-sc-interes],[data-sc-paso],[data-sc-cuando]').forEach(b=>b.disabled=!canWrite);
  $('saveFollowup').classList.toggle('hidden',!canWrite);$('scNotaAbre').classList.toggle('hidden',!canWrite);$('scNotaCaja').classList.add('hidden');
  pintaSigue();cargaNotas(id);
  message('followupMessage');openDrawer();$('drawer').scrollTo?.({top:0});
}

function openDrawer(){$('backdrop').classList.remove('hidden');$('drawer').classList.remove('hidden');$('drawer').setAttribute('aria-hidden','false');}
function closeDrawer(){current=null;$('drawer').classList.remove('sc2-modo-ficha');$('backdrop').classList.add('hidden');$('drawer').classList.add('hidden');$('drawer').setAttribute('aria-hidden','true');$('editSection')?.classList.add('hidden');message('createMessage');message('followupMessage');message('editMessage');}

function setEditScore(inputId,value){
  const input=$(inputId),group=document.querySelector(`[data-edit-score-group="${inputId}"]`),numeric=score(value);
  if(input)input.value=numeric==null?'':String(numeric);
  if(!group)return;
  group.querySelectorAll('[data-edit-score]').forEach(button=>button.classList.toggle('selected',numeric!=null&&Number(button.dataset.editScore)===numeric));
  const reading=group.closest('article')?.querySelector('.score-reading');if(reading)reading.textContent=numeric==null?'Sin evaluar':scoreWord(numeric);
}

function renderEditQualities(value=''){
  editQualities=String(value||'').split(',').map(item=>item.trim()).filter(Boolean).slice(0,3);
  document.querySelectorAll('[data-edit-quality]').forEach(button=>button.classList.toggle('selected',editQualities.includes(button.dataset.editQuality)));
  $('editStarQuality').value=editQualities.join(', ');
}

function openEdit(){
  if(!current||!canWrite)return;
  const r=current;
  $('detailSection').classList.add('hidden');$('followupSection').classList.add('hidden');$('deleteSection')?.classList.add('hidden');$('editSection').classList.remove('hidden');
  $('drawer').classList.remove('sc2-modo-ficha');$('drawerEyebrow').textContent='EDITAR FICHA';$('drawerName').textContent=r.observed_name||'Sin nombre';$('drawerMeta').textContent='Actualiza la ficha completa del jugador';
  $('editObservedName').value=r.observed_name||'';$('editObservedAt').value=r.observed_at?localInput(r.observed_at):'';$('editObservedLocation').value=r.observed_location||'';
  $('editPlayerPosition').value=r.player_position||'';$('editCategory').value=r.category||'';$('editBirthDate').value=r.birth_date||'';$('editResidence').value=r.residence||'';$('editDominantFoot').value=r.dominant_foot||'';$('editHeightCm').value=r.height_cm??'';
  $('editGuardianName').value=r.guardian_name||'';$('editContactPhone').value=r.contact_phone||'';
  setEditScore('editTechnicalScore',r.technical_score);setEditScore('editPhysicalScore',r.physical_score);setEditScore('editTacticalScore',r.tactical_score);setEditScore('editMentalScore',r.mental_score);renderEditQualities(r.star_quality);
  $('editStatus').value=r.status||'open';$('editInterestLevel').value=['alto','medio','bajo'].includes(String(r.interest_level||'').toLowerCase())?String(r.interest_level).toLowerCase():'';
  $('editNextActionAt').value=r.next_action_at?localInput(r.next_action_at):'';$('editVerdict').value=r.verdict||'';$('editNotes').value=r.notes||'';
  message('editMessage');$('drawer').scrollTo({top:0,behavior:'smooth'});
}

function cancelEdit(){
  if(!current)return;
  $('editSection').classList.add('hidden');$('detailSection').classList.remove('hidden');$('followupSection').classList.remove('hidden');$('deleteSection')?.classList.toggle('hidden',!canWrite);
  $('drawer').classList.add('sc2-modo-ficha');
  message('editMessage');$('drawer').scrollTo({top:0,behavior:'smooth'});
}

async function saveScoutEdit(){
  if(!current||!canWrite)return;
  const name=$('editObservedName').value.trim(),observedAt=$('editObservedAt').value,birthDate=$('editBirthDate').value,scores=['editTechnicalScore','editPhysicalScore','editTacticalScore','editMentalScore'].map(id=>score($(id).value)),height=score($('editHeightCm').value);
  if(!name){message('editMessage','Escribe el nombre del jugador.');$('editObservedName').focus();return;}
  if(!observedAt){message('editMessage','Escoge cuándo lo viste.');$('editObservedAt').focus();return;}
  if(birthDate&&new Date(`${birthDate}T12:00:00`)>new Date()){message('editMessage','La fecha de nacimiento no puede estar en el futuro.');$('editBirthDate').focus();return;}
  if(scores.some(value=>value!=null&&(!Number.isFinite(value)||value<0||value>10))){message('editMessage','Las calificaciones deben estar entre 0 y 10.');return;}
  if(height!=null&&(!Number.isFinite(height)||height<0||height>230)){message('editMessage','La estatura debe estar entre 0 y 230 cm.');$('editHeightCm').focus();return;}
  if(!telefonosListos($('editContactPhone')))return;
  const id=current.id,button=$('saveScoutEdit');button.disabled=true;button.textContent='Guardando cambios…';message('editMessage');
  try{
    await rpc('v2_edit_scouting_report',{
      organization_id:ctx.organization_id,report_id:id,observed_name:name,observed_at:toIsoOrNull(observedAt),observed_location:$('editObservedLocation').value.trim()||null,
      player_position:$('editPlayerPosition').value||null,category:$('editCategory').value.trim()||null,technical_score:scores[0],physical_score:scores[1],tactical_score:scores[2],mental_score:scores[3],
      star_quality:$('editStarQuality').value||null,verdict:$('editVerdict').value.trim()||null,notes:$('editNotes').value.trim()||null,status:$('editStatus').value,interest_level:$('editInterestLevel').value||null,next_action_at:toIsoOrNull($('editNextActionAt').value),
      birth_date:birthDate||null,contact_phone:$('editContactPhone').value.trim()||null,guardian_name:$('editGuardianName').value.trim()||null,dominant_foot:$('editDominantFoot').value||null,height_cm:height,residence:$('editResidence').value.trim()||null
    });
    await load();await openReport(id);toast('La ficha de Scouting quedó actualizada.');
  }catch(error){message('editMessage',error.message||'No pudimos guardar los cambios.');}
  finally{button.disabled=false;button.textContent='Guardar todos los cambios';}
}

async function deleteScout(){
  if(!current||!canWrite)return;
  const report=current,button=$('confirmDeleteScout');button.disabled=true;button.textContent='Eliminando…';
  try{
    const result=await rpc('v2_delete_scouting_report',{organization_id:ctx.organization_id,report_id:report.id});
    closeDrawer();await load();
    if(result?.photoPath&&result?.photoBucket===PHOTO_BUCKET)await supabase.storage.from(PHOTO_BUCKET).remove([result.photoPath]);
    toast(`${report.observed_name||'El reporte'} se eliminó del radar.`);
  }catch(e){message('deleteMessage',e.message||'No pudimos eliminar el reporte.');}
  finally{button.disabled=false;button.textContent='Sí, eliminar reporte';}
}

async function saveScout(){
  if(!canWrite)return;
  const name=$('observedName').value.trim();if(!name){message('createMessage','Escribe el nombre del jugador.');return;}
  const scores=['technicalScore','physicalScore','tacticalScore','mentalScore'].map(id=>score($(id).value));
  if(scores.some(v=>v!=null&&(!Number.isFinite(v)||v<0||v>10))){message('createMessage','Los cuatro pilares deben estar entre 0 y 10.');return;}
  if(!telefonosListos($('contactPhone')))return;
  const btn=$('saveScout');btn.disabled=true;message('createMessage');
  try{
    const id=await rpc('v2_create_scouting_report',{
      organization_id:ctx.organization_id,prospect_id:createProspect?.id||null,observed_name:name,observed_at:toIsoOrNull($('observedAt').value),observed_location:$('observedLocation').value.trim()||null,
      player_position:$('playerPosition').value.trim()||null,category:$('category').value.trim()||null,technical_score:scores[0],physical_score:scores[1],tactical_score:scores[2],mental_score:scores[3],
      star_quality:$('starQuality').value.trim()||null,verdict:$('createVerdict').value.trim()||null,notes:$('createNotes').value.trim()||null,birth_date:$('birthDate').value||null,contact_phone:$('contactPhone').value.trim()||null,guardian_name:$('guardianName').value.trim()||null,dominant_foot:$('dominantFoot').value||null,height_cm:$('heightCm').value?Number($('heightCm').value):null
    });
    const decision=$('quickDecision').value,interest=decision==='invite'?'alto':decision==='follow'?'medio':'bajo',next=decision==='reject'?null:new Date(Date.now()+(decision==='invite'?2:7)*DAY).toISOString(),status=decision==='reject'?'closed':'open';
    await rpc('v2_edit_scouting_report',{organization_id:ctx.organization_id,report_id:id,observed_name:name,observed_at:toIsoOrNull($('observedAt').value),observed_location:$('observedLocation').value.trim()||null,player_position:$('playerPosition').value.trim()||null,category:$('category').value.trim()||null,technical_score:scores[0],physical_score:scores[1],tactical_score:scores[2],mental_score:scores[3],star_quality:$('starQuality').value.trim()||null,verdict:$('createVerdict').value.trim()||null,notes:$('createNotes').value.trim()||null,status,interest_level:interest,next_action_at:next,birth_date:$('birthDate').value||null,contact_phone:$('contactPhone').value.trim()||null,guardian_name:$('guardianName').value.trim()||null,dominant_foot:$('dominantFoot').value||null,height_cm:$('heightCm').value?Number($('heightCm').value):null,residence:$('residence').value.trim()||null});
    let photoWarning='';if(pendingPhoto){try{await uploadScoutPhoto(id,pendingPhoto);}catch(e){photoWarning='Talento guardado, pero la foto no pudo subirse. Puedes agregarla desde su ficha.';}}
    await load();closeDrawer();const created=reports.find(r=>r.id===id);if(created){openReport(created.id);if(photoWarning)message('followupMessage',photoWarning);}
  }catch(e){message('createMessage',e.message||'No se pudo guardar el reporte.');}finally{btn.disabled=!canWrite;}
}

async function saveFollowup(){
  if(!current||!canWrite)return;
  const r=current,id=r.id,paso=sigue.paso,f=fechaSigue();
  if(!paso){message('followupMessage','Escoge el siguiente paso.');return;}
  if((paso==='ver'||paso==='prueba')&&!f){message('followupMessage','Escoge cuándo.');return;}
  if(f&&f<inicioHoy()){message('followupMessage','La fecha ya pasó. Escoge hoy o después.');return;}
  const btn=$('saveFollowup');btn.disabled=true;message('followupMessage');
  const interes=sigue.interes||(paso==='prueba'?'alto':String(r.interest_level||'').toLowerCase()||null);
  try{
    if(paso==='fichajes')await rpc('v2_scouting_to_fichajes',{organization_id:ctx.organization_id,report_id:id});
    const verdict={ver:'Volver a observar',prueba:'Invitar a prueba',fichajes:'Pasó a Fichajes',descartar:'No continuar'}[paso];
    await rpc('v2_update_scouting_report',{organization_id:ctx.organization_id,report_id:id,status:paso==='ver'||paso==='prueba'?'open':'closed',interest_level:interes,next_action_at:paso==='ver'||paso==='prueba'?f.toISOString():null,verdict,notes:r.notes||null});
    const texto={ver:'Siguiente paso: verlo otra vez',prueba:'Siguiente paso: invitarlo a prueba',fichajes:'Pasó a Fichajes',descartar:'Se descartó'}[paso]+(f&&(paso==='ver'||paso==='prueba')?` · ${fechaCorta(f)}`:'')+(interes?` · interés ${interes}`:'');
    try{await rpc('v2_scouting_add_note',{organization_id:ctx.organization_id,report_id:id,body:texto,kind:'seguimiento'});}catch{/* la bitácora no detiene lo guardado */}
    await load();
    if(reports.some(x=>x.id===id)){await openReport(id);message('followupMessage',paso==='fichajes'?'Listo: ya está en Fichajes para darle seguimiento con su familia.':'Guardado.','success');}else closeDrawer();
    toast(paso==='fichajes'?`${r.observed_name||'El jugador'} pasó a Fichajes.`:'Siguiente paso guardado.');
  }catch(e){message('followupMessage',e.message||'No se pudo guardar.');}finally{btn.disabled=!canWrite;}
}
async function guardaNota(){
  if(!current||!canWrite)return;
  const t=$('scNotaTexto').value.trim();if(!t){$('scNotaTexto').focus();return;}
  const btn=$('scNotaGuarda');btn.disabled=true;
  try{await rpc('v2_scouting_add_note',{organization_id:ctx.organization_id,report_id:current.id,body:t,kind:'nota'});$('scNotaTexto').value='';$('scNotaCaja').classList.add('hidden');await cargaNotas(current.id);toast('Nota guardada en la bitácora.');}
  catch(e){message('followupMessage',e.message||'No se pudo guardar la nota.');}finally{btn.disabled=false;}
}

function mountPhotoUi(){
  fechaNacimiento($('birthDate'));
  if(!document.querySelector('link[href^="/v2/scouting/photos.css"]')){const link=document.createElement('link');link.rel='stylesheet';link.href='/v2/scouting/photos.css?v=20261229o';document.head.appendChild(link);}
  if(!document.querySelector('link[href^="/v2/scouting/editor.css"]')){const link=document.createElement('link');link.rel='stylesheet';link.href='/v2/scouting/editor.css?v=20261229o';document.head.appendChild(link);}
  const identity=$('observedName')?.closest('.identity-grid');
  if(identity&&!$('residence')){
    const label=document.createElement('label');label.innerHTML='Lugar de residencia<input id="residence" type="text" maxlength="160" autocomplete="address-level2" placeholder="Colonia, ciudad o municipio">';$('birthDate')?.closest('label')?.after(label);
  }
  if(identity&&!$('scoutPhotoPreview')){
    const block=document.createElement('div');block.className='scout-photo-capture';block.innerHTML=`<button id="scoutPhotoPreview" class="scout-photo-preview" type="button"><span class="tos-icon tos-icon-camera" aria-hidden="true"></span><strong>Agregar foto</strong><small>Abrir cámara</small></button><div><strong>Foto del jugador</strong><small>Acércate lo suficiente para reconocerlo después.</small><button id="chooseScoutPhoto" class="secondary mini" type="button">Elegir de galería</button></div><input id="scoutPhotoCamera" type="file" accept="image/*" capture="environment" hidden><input id="scoutPhotoUpload" type="file" accept="image/*" hidden>`;identity.before(block);
  }
  const detail=$('detailSection');
  if(detail&&!$('detailPhoto')){
    const block=document.createElement('div');block.className='detail-photo-wrap';block.innerHTML=`<div id="detailPhoto" class="detail-photo"><span>TC</span></div><div class="detail-photo-actions"><button id="changeScoutPhoto" class="secondary mini" type="button">Cambiar foto</button><button id="editScout" class="primary mini" type="button">Editar datos</button></div><input id="existingScoutPhoto" type="file" accept="image/*" capture="environment" hidden>`;detail.insertBefore(block,detail.querySelector('.eyebrow'));
  }
  if(detail&&!$('editSection')){
    const section=document.createElement('section');section.id='editSection';section.className='drawer-section scouting-editor hidden';section.innerHTML=`
      <div class="editor-head"><div><div class="eyebrow">EDICIÓN COMPLETA</div><h3>Datos del jugador</h3></div><button id="cancelEditScout" class="secondary mini" type="button">Cancelar</button></div>
      <p class="editor-note">La edad se calcula automáticamente con la fecha de nacimiento. Los vínculos con Fichajes o la ficha Tanner permanecen protegidos.</p>
      <div class="form-grid editor-grid">
        <label class="span-2">Nombre del jugador<input id="editObservedName" type="text" maxlength="160" autocomplete="off"></label>
        <label>Fecha de nacimiento<input id="editBirthDate" type="date"></label>
        <label>Lugar de residencia<input id="editResidence" type="text" maxlength="160" autocomplete="address-level2" placeholder="Colonia, ciudad o municipio"></label>
        <label>Posición<input id="editPlayerPosition" type="text" maxlength="80" list="scoutingPositions" placeholder="Ej. Extremo"></label>
        <label>Categoría<input id="editCategory" type="text" maxlength="80" list="scoutingCategories" placeholder="Ej. T10"></label>
        <label>Pie hábil<input id="editDominantFoot" type="text" maxlength="40" list="scoutingFeet" placeholder="Por definir"></label>
        <label>Estatura (cm)<input id="editHeightCm" type="number" min="0" max="230" step="0.1" inputmode="decimal"></label>
        <label>Nombre del tutor<input id="editGuardianName" type="text" maxlength="120"></label>
        <label>Teléfono del tutor<input id="editContactPhone" data-tel type="tel" maxlength="24" inputmode="tel"></label>
        <label>¿Cuándo lo viste?<input id="editObservedAt" type="datetime-local"></label>
        <label>¿Dónde lo viste?<input id="editObservedLocation" type="text" maxlength="160" placeholder="Cancha, torneo o escuela"></label>
      </div>
      <datalist id="scoutingPositions"><option value="Portero"><option value="Lateral"><option value="Defensa central"><option value="Mediocentro"><option value="Extremo"><option value="Delantero"></datalist>
      <datalist id="scoutingCategories"><option value="Baby Tanners"><option value="T6"><option value="T10"><option value="T12"><option value="Juvenil"></datalist>
      <datalist id="scoutingFeet"><option value="Derecho"><option value="Izquierdo"><option value="Ambos"></datalist>
      <div class="editor-block"><div class="editor-block-title"><strong>Los cuatro pilares</strong><small>Toca otra vez una calificación para dejarla pendiente.</small></div><div class="quick-scores edit-scores">
        <article><div><strong>Técnica</strong><small class="score-reading">Sin evaluar</small></div><div class="score-buttons" data-edit-score-group="editTechnicalScore"><button type="button" data-edit-score="2">1</button><button type="button" data-edit-score="4">2</button><button type="button" data-edit-score="6">3</button><button type="button" data-edit-score="8">4</button><button type="button" data-edit-score="10">5</button><input id="editTechnicalScore" type="hidden"></div></article>
        <article><div><strong>Físico</strong><small class="score-reading">Sin evaluar</small></div><div class="score-buttons" data-edit-score-group="editPhysicalScore"><button type="button" data-edit-score="2">1</button><button type="button" data-edit-score="4">2</button><button type="button" data-edit-score="6">3</button><button type="button" data-edit-score="8">4</button><button type="button" data-edit-score="10">5</button><input id="editPhysicalScore" type="hidden"></div></article>
        <article><div><strong>Lectura de juego</strong><small class="score-reading">Sin evaluar</small></div><div class="score-buttons" data-edit-score-group="editTacticalScore"><button type="button" data-edit-score="2">1</button><button type="button" data-edit-score="4">2</button><button type="button" data-edit-score="6">3</button><button type="button" data-edit-score="8">4</button><button type="button" data-edit-score="10">5</button><input id="editTacticalScore" type="hidden"></div></article>
        <article><div><strong>Mentalidad</strong><small class="score-reading">Sin evaluar</small></div><div class="score-buttons" data-edit-score-group="editMentalScore"><button type="button" data-edit-score="2">1</button><button type="button" data-edit-score="4">2</button><button type="button" data-edit-score="6">3</button><button type="button" data-edit-score="8">4</button><button type="button" data-edit-score="10">5</button><input id="editMentalScore" type="hidden"></div></article>
      </div></div>
      <div class="editor-block"><div class="editor-block-title"><strong>¿Qué lo hace diferente?</strong><small>Elige hasta tres cualidades.</small></div><div class="quality-chips edit-quality-chips"><button type="button" data-edit-quality="Técnica">Técnica</button><button type="button" data-edit-quality="Velocidad">Velocidad</button><button type="button" data-edit-quality="Visión">Visión</button><button type="button" data-edit-quality="Físico">Físico</button><button type="button" data-edit-quality="Mentalidad">Mentalidad</button><button type="button" data-edit-quality="Reflejos">Reflejos</button></div><input id="editStarQuality" type="hidden"></div>
      <div class="editor-block"><div class="editor-block-title"><strong>Decisión y seguimiento</strong><small>Deja claro qué debe pasar después.</small></div><div class="form-grid editor-grid">
        <label>Estado<select id="editStatus"><option value="open">En seguimiento</option><option value="closed">Cerrado</option></select></label>
        <label>Interés<select id="editInterestLevel"><option value="">Sin definir</option><option value="alto">Alto</option><option value="medio">Medio</option><option value="bajo">Bajo</option></select></label>
        <label class="span-2">Próxima acción<input id="editNextActionAt" type="datetime-local"></label>
        <label class="span-2">Decisión<input id="editVerdict" type="text" maxlength="160"></label>
        <label class="span-2">Notas<textarea id="editNotes" rows="5" maxlength="2000"></textarea></label>
      </div></div>
      <button id="saveScoutEdit" class="primary full sticky-action" type="button">Guardar todos los cambios</button><div id="editMessage" class="inline-message hidden"></div>`;
    detail.after(section);
  }
  fechaNacimiento($('editBirthDate'));
  const followup=$('followupSection');
  if(followup&&!$('deleteSection')){
    const section=document.createElement('section');section.id='deleteSection';section.className='drawer-section scouting-danger hidden';section.innerHTML=`<button id="deleteScout" class="delete-scout" type="button"><span class="tos-icon tos-icon-trash" aria-hidden="true"></span>Eliminar reporte</button><div id="deleteConfirm" class="delete-confirm hidden"><strong>¿Eliminar este reporte?</strong><p>Se borrarán el registro y su foto. Si ya se convirtió en Tanner, su ficha de jugador no se eliminará.</p><div><button id="cancelDeleteScout" class="secondary" type="button">Cancelar</button><button id="confirmDeleteScout" class="danger-action" type="button">Sí, eliminar reporte</button></div><div id="deleteMessage" class="inline-message hidden"></div></div>`;followup.after(section);
  }
  if(!$('scoutToast')){const notice=document.createElement('div');notice.id='scoutToast';notice.className='scout-toast';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');document.body.appendChild(notice);}
}
mountPhotoUi();

$('deleteScout').addEventListener('click',()=>{$('deleteScout').classList.add('hidden');$('deleteConfirm').classList.remove('hidden');$('deleteConfirm').scrollIntoView({behavior:'smooth',block:'nearest'});message('deleteMessage');});
$('cancelDeleteScout').addEventListener('click',()=>{$('deleteConfirm').classList.add('hidden');$('deleteScout').classList.remove('hidden');message('deleteMessage');});
$('confirmDeleteScout').addEventListener('click',deleteScout);
$('newScout').addEventListener('click',openCreate);
$('posFilter').addEventListener('change',renderList);
$('searchScout').addEventListener('input',renderList);
$('scTabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(!b)return;tab=b.dataset.tab;renderList();});
$('scSemana').addEventListener('click',e=>{const b=e.target.closest('[data-ir-tab]');if(!b)return;tab=b.dataset.irTab;renderList();$('scTabs').scrollIntoView({behavior:'smooth',block:'start'});});
$('scoutList').addEventListener('click',e=>{const b=e.target.closest('[data-report-id]');if(b)openReport(b.dataset.reportId);});
$('followupSection').addEventListener('click',e=>{
  const i=e.target.closest('[data-sc-interes]'),p=e.target.closest('[data-sc-paso]'),c=e.target.closest('[data-sc-cuando]');
  if(i){sigue.interes=sigue.interes===i.dataset.scInteres?'':i.dataset.scInteres;}
  else if(p){sigue.paso=p.dataset.scPaso;if((sigue.paso==='ver'||sigue.paso==='prueba')&&!sigue.cuando)sigue.cuando='7';}
  else if(c){sigue.cuando=c.dataset.scCuando;if(sigue.cuando==='fecha'&&!sigue.fecha){const d=fechaSigue()||new Date(Date.now()+7*DAY);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());sigue.fecha=d.toISOString().slice(0,10);}}
  else return;
  message('followupMessage');pintaSigue();if(c&&sigue.cuando==='fecha')$('scFecha').focus();
});
$('scFecha').addEventListener('change',e=>{sigue.fecha=e.target.value;pintaSigue();});
$('scNotaAbre').addEventListener('click',()=>{$('scNotaCaja').classList.toggle('hidden');if(!$('scNotaCaja').classList.contains('hidden'))$('scNotaTexto').focus();});
$('scNotaGuarda').addEventListener('click',guardaNota);
$('backRadar').addEventListener('click',closeDrawer);
document.querySelectorAll('[data-score]').forEach(button=>button.addEventListener('click',()=>{const group=button.closest('[data-score-group]'),input=$(group.dataset.scoreGroup);input.value=button.dataset.score;group.querySelectorAll('[data-score]').forEach(item=>item.classList.toggle('selected',item===button));const reading=group.closest('article')?.querySelector('.score-reading');if(reading)reading.textContent=scoreWord(button.dataset.score);}));
let selectedQualities=[];
document.querySelectorAll('[data-quality]').forEach(button=>button.addEventListener('click',()=>{const quality=button.dataset.quality,index=selectedQualities.indexOf(quality);if(index>=0)selectedQualities.splice(index,1);else{if(selectedQualities.length>=3)return;selectedQualities.push(quality);}button.classList.toggle('selected',selectedQualities.includes(quality));$('starQuality').value=selectedQualities.join(', ');}));
document.querySelectorAll('[data-decision]').forEach(button=>button.addEventListener('click',()=>{$('quickDecision').value=button.dataset.decision;document.querySelectorAll('[data-decision]').forEach(item=>item.classList.toggle('selected',item===button));$('createVerdict').value=({follow:'Volver a observar',invite:'Invitar a prueba',reject:'No continuar'})[button.dataset.decision];}));
document.querySelectorAll('[data-edit-score]').forEach(button=>button.addEventListener('click',()=>{const group=button.closest('[data-edit-score-group]'),inputId=group.dataset.editScoreGroup,isSelected=button.classList.contains('selected');setEditScore(inputId,isSelected?null:Number(button.dataset.editScore));}));
document.querySelectorAll('[data-edit-quality]').forEach(button=>button.addEventListener('click',()=>{const quality=button.dataset.editQuality,index=editQualities.indexOf(quality);if(index>=0)editQualities.splice(index,1);else{if(editQualities.length>=3){message('editMessage','Puedes elegir hasta tres cualidades.');return;}editQualities.push(quality);}renderEditQualities(editQualities.join(', '));message('editMessage');}));
$('scoutPhotoPreview').addEventListener('click',()=>$('scoutPhotoCamera').click());
$('chooseScoutPhoto').addEventListener('click',()=>$('scoutPhotoUpload').click());
['scoutPhotoCamera','scoutPhotoUpload'].forEach(id=>$(id).addEventListener('change',event=>{const file=event.target.files?.[0];if(file)setPhotoPreview(file);event.target.value='';}));
$('changeScoutPhoto').addEventListener('click',()=>$('existingScoutPhoto').click());
$('existingScoutPhoto').addEventListener('change',async event=>{const file=event.target.files?.[0],id=current?.id;event.target.value='';if(!file||!id)return;const button=$('changeScoutPhoto');button.disabled=true;button.classList.add('subiendo');try{await uploadScoutPhoto(id,file);await load();await openReport(id);toast('Foto actualizada.');}catch(error){message('followupMessage',error.message||'No pudimos guardar la foto.');}finally{button.disabled=false;button.classList.remove('subiendo');}});
$('editScout').addEventListener('click',openEdit);
$('cancelEditScout').addEventListener('click',cancelEdit);
$('saveScoutEdit').addEventListener('click',saveScoutEdit);
$('closeDrawer').addEventListener('click',closeDrawer);
$('backdrop').addEventListener('click',closeDrawer);
$('saveScout').addEventListener('click',saveScout);
$('saveFollowup').addEventListener('click',saveFollowup);
boot().catch(e=>{$('deniedText').textContent=e.message||'No fue posible abrir Scouting.';show('deniedView');});
