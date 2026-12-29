import { SUPABASE_LLAVE, SUPABASE_URL } from '../config-supabase.js';
import {createClient} from '/v2/supabase-client.js';
import { nombreDelClub } from '/v2/club.js';
import { fechaNacimiento } from '/v2/fecha-nacimiento.js';
import { revisaCumple, hoyLocal, CUMPLE_MIN } from '/v2/usuarios/cumple.js';

const supabase=createClient(
  SUPABASE_URL,
  SUPABASE_LLAVE,
  {auth:{persistSession:true,autoRefreshToken:true}}
);
const $=id=>document.getElementById(id);

let ctx=null;
let canWrite=false;
let members=[];
let invites=[];
let guardians=[];
let currentPerson=null;
let categoryCatalog=[];      // categorías vivas del club
let categoriesByUser={};     // userId -> [categoryId]
let memberFilter='active';
let wizard={kind:null,role:null,method:'username',familyMethod:'username',persona:null,categorias:new Set()};
let lastCredentialText='';

const roleLabels={
  president:'Presidencia',operations:'Operación',sports_director:'Dirección deportiva',coach:'Formador',academy:'Academia',
  cashier:'Taquilla',accounting:'Contabilidad',commercial:'Marketing',scouting:'Scouting',player:'Familia'
};
const profileDescriptions={
  guardian:'Acompaña únicamente a sus Tanners: ficha, estado de cuenta, pagos, calendario, tienda y gafete.',
  president:'Abre todo el club y la administración de sus llaves.',
  operations:'Mantiene en movimiento jugadores, programas, tienda y utilería.',
  sports_director:'Dirige lo deportivo de todo el club: Semana Tanner, banco de tareas, planes y listas de cada profe. Sin dinero.',
  coach:'Dirige jugadores, asistencia, convocatorias, calendario y trabajo deportivo.',
  academy:'Acompaña academias, asistencia y calendario.',
  cashier:'Recibe cobros y acompaña pedidos, programas y calendario.',
  accounting:'Cuida cobranza, pagos y contabilidad del club.',
  commercial:'Impulsa patrocinios, tienda, rentabilidad y calendario.',
  scouting:'Observa talento y consulta calendario, sin información administrativa.'
};
const profileHighlights={
  guardian:['Sus Tanners','Historial de pagos','Calendario'],
  president:['Todo TannerOS','Usuarios y permisos','Administración'],
  operations:['Jugadores','Operación diaria','Tienda y utilería'],
  sports_director:['Todas las categorías','Formación y profes','Partidos'],
  coach:['Jugadores','Asistencia','Convocatorias'],
  academy:['Academias','Asistencia','Calendario'],
  cashier:['Cobros','Pedidos','Calendario'],
  accounting:['Cobranza','Pagos','Contabilidad'],
  commercial:['Patrocinios','Tienda','Calendario'],
  scouting:['Scouting','Evaluaciones','Calendario']
};
const moduleLabels={
  inicio:'Inicio',club:'Club',direccion:'Dirección',finanzas:'Finanzas',jugadores:'Jugadores',
  asistencia:'Asistencia',callups:'Convocatoria',calendario:'Calendario',academias:'Academias',
  scouting:'Scouting',prospectos:'Fichajes',cursosVerano:'Programas y Eventos',taquilla:'Taquilla',
  cobranza:'Cobranza',contabilidad:'Contabilidad',patrocinadores:'Patrocinios',tienda:'Tienda',
  utileria:'Utilería',usuarios:'Usuarios',qa:'QA',admin:'Administración',estacionamiento:'Estacionamiento',
  catalogo:'Catálogo',commerce_finance:'Rentabilidad de Tienda',
  formacion:'Formación',formacion_direccion:'Dirección Deportiva',encuestas:'Encuestas',metricas:'Métricas',ideas:'Ideas'
};
// 'commerce_finance' (Rentabilidad de Tienda) estaba escondida aquí, y por eso
// nadie podía quitársela a una persona: enseña márgenes y costos de la tienda.
const hiddenModules=new Set(['convocatoria','sync']);

function show(id){['loadingView','deniedView','view'].forEach(view=>$(view)?.classList.toggle('hidden',view!==id));}
function message(id,text='',type='error'){
  const box=$(id);if(!box)return;
  box.textContent=text;box.dataset.type=type;box.classList.toggle('hidden',!text);
}
function safe(value){return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
function normalize(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function initials(value){return String(value||'TC').trim().split(/\s+/).slice(0,2).map(part=>part[0]||'').join('').toUpperCase()||'TC';}
function usernameFromEmail(email){const match=String(email||'').match(/^(.+)@staff\.tanneros\.invalid$/i);return match?.[1]||'';}
function roleName(code){return roleLabels[code]||'Integrante';}
function memberName(member){return member?.displayName||member?.email||'Integrante';}
function guardianName(guardian){return guardian?.name||guardian?.email||guardian?.phone||'Tutor';}
function friendly(error){
  const raw=String(error?.message||error||'No pudimos completar esta acción.');
  const translations={
    'Not authorized':'No tienes permiso para administrar usuarios.',
    'Valid email required':'Escribe un correo válido.',
    'Invalid role':'Ese perfil no está disponible.',
    'Owner membership is protected':'La cuenta propietaria está protegida.',
    'Owner account is protected':'La cuenta propietaria está protegida.',
    'Pending invitation not found':'La invitación ya no está pendiente.',
    'Membership not found':'No encontramos esa llave.',
    'Guardian not found':'No encontramos a ese tutor.',
    'Valid guardian required':'Selecciona un tutor válido.',
    'Guardian has no linked players':'Ese tutor todavía no está ligado a un Tanner.',
    'Guardian already has portal access':'Esta familia ya tiene acceso.',
    'Este tutor ya tiene acceso':'Esta familia ya tiene acceso.',
    'Este tutor no tiene acceso todavía':'Esta familia todavía no tiene acceso.',
    'Ese correo ya tiene una cuenta':'Ese correo ya tiene una cuenta. Usa otro correo o recupera su acceso.',
    'Username must use 3-32 letters, numbers, dots, dashes or underscores':'El usuario debe tener de 3 a 32 caracteres: letras, números, punto, guion o guion bajo.',
    'Valid display name required':'Escribe el nombre completo.',
    'Username already exists':'Ese usuario ya existe. Elige otro.',
    'Only username accounts can be renamed':'Esta llave entra con correo: su usuario es su correo y se cambia desde su cuenta.',
    'Invalid action':'Cambiar el usuario todavía no está activado. Avísale a soporte.',
    'Password resets for email accounts use email recovery':'Las cuentas con correo recuperan su contraseña desde la pantalla de entrada.',
    'Email already registered':'Ese correo ya tiene una cuenta. Puede recuperar su acceso desde la pantalla de entrada.',
    'Email rate limit exceeded':'Se alcanzó temporalmente el límite de correos. Intenta de nuevo en unos minutos.',
    'rate limit exceeded':'Se alcanzó temporalmente el límite de correos. Intenta de nuevo en unos minutos.'
  };
  // Se compara sin acentos: el backend y esta tabla se escriben por separado y
  // un acento de diferencia dejaba el mensaje crudo en pantalla.
  const plano=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(translations[raw])return translations[raw];
  const clave=Object.keys(translations).find(k=>plano(k)===plano(raw));
  return clave?translations[clave]:raw;
}
async function rpc(name,params={}){const {data,error}=await supabase.rpc(name,params);if(error)throw error;return data;}
async function invokeStaff(body,funcion='staff-access'){
  const {data,error}=await supabase.functions.invoke(funcion,{body:{organization_id:ctx.organization_id,...body}});
  if(error){
    let detail='';
    try{detail=(await error.context?.clone?.().json())?.error||'';}catch{}
    throw new Error(detail||error.message);
  }
  if(data?.error)throw new Error(data.error);
  return data;
}

async function boot(){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session){location.href='/';return;}
  const contexts=await rpc('v2_my_context');
  if(!contexts?.length){$('deniedText').textContent='Tu cuenta no está vinculada a ningún club.';show('deniedView');return;}
  ctx=contexts[0];
  const modules=await rpc('v2_my_modules',{organization_id:ctx.organization_id});
  const access=modules.find(module=>module.module_code==='users');
  if(!access?.enabled||!access?.can_read){$('deniedText').textContent='Tu llave no abre Usuarios.';show('deniedView');return;}
  canWrite=Boolean(access.can_write);
  $('orgName').textContent=ctx.organization_name||'';
  $('roleBadge').textContent=ctx.is_owner?'Presidencia':(ctx.role||'Integrante');
  $('openCreateUser').disabled=!canWrite;
  await load();show('view');
  /* El "+" de Usuarios (11/11/2026). Presidencia: "cuando le pongas el botón de
     más, ahí le pongas agregar un nuevo usuario". Antes dependía de que el
     botón de alta se viera en pantalla; al bajar en la lista ya no salía.
     Ahora la pantalla publica sus acciones: primero agregar usuario. */
  if(canWrite){
    window.tosAccionesDePantalla=[
      {label:'Agregar nuevo usuario',sub:'Staff: su llave y su rol',icon:'userPlus',run:()=>openWizard()},
      {label:'Invitar a las familias que faltan',sub:'Por WhatsApp, una por una',icon:'chat',href:'/invitaciones/?accion=invitar-familias'},
      {label:'Mandar liga de contraseña',sub:'Para una familia que la olvidó',icon:'chat',href:'/invitaciones/?accion=liga-contrasena'}
    ];
    window.dispatchEvent(new Event('tos:acciones'));
  }
}

async function load(reopen=false){
  const [userData,guardianData,catData]=await Promise.all([
    rpc('v2_users_admin',{organization_id:ctx.organization_id}),
    rpc('v2_guardian_access',{organization_id:ctx.organization_id}),
    // Si falla, el resto del módulo sigue vivo: la sección de categorías
    // simplemente no se muestra.
    rpc('v2_category_staff',{organization_id:ctx.organization_id}).catch(()=>null),
    // Fichas de Staff que aún no tienen llave (h86): se eligen al entregarla.
    rpc('v2_staff_without_account',{organization_id:ctx.organization_id}).catch(()=>[])
  ]).then(r=>{fichasSinLlave=Array.isArray(r[3])?r[3]:[];return r;});
  members=Array.isArray(userData?.members)?userData.members:[];
  invites=Array.isArray(userData?.invitations)?userData.invitations:[];
  guardians=Array.isArray(guardianData)?guardianData:[];
  categoryCatalog=Array.isArray(catData?.categories)?catData.categories:[];
  categoriesByUser=catData?.byUser&&typeof catData.byUser==='object'?catData.byUser:{};
  render();
  if(reopen&&currentPerson){
    if(currentPerson.kind==='staff')currentPerson.data=members.find(member=>member.membershipId===currentPerson.data.membershipId)||null;
    else currentPerson.data=guardians.find(guardian=>String(guardian.guardian_id)===String(currentPerson.data.guardian_id))||null;
    if(currentPerson.data)renderPersonDrawer();else closePerson();
  }
}

function pendingInvites(){return invites.filter(invite=>invite.status==='pending'&&new Date(invite.expiresAt)>new Date());}
function personRows(){
  return [
    ...members.map(data=>({kind:'staff',id:data.membershipId,active:Boolean(data.active),name:memberName(data),data})),
    ...guardians.map(data=>({kind:'guardian',id:data.guardian_id,active:Boolean(data.has_access),name:guardianName(data),data}))
  ];
}
function render(){
  const activeStaff=members.filter(member=>member.active).length;
  const activeFamilies=guardians.filter(guardian=>guardian.has_access).length;
  $('kpiActive').textContent=activeStaff+activeFamilies;
  $('kpiFamilies').textContent=activeFamilies;
  $('kpiPending').textContent=pendingInvites().length;
  $('kpiNeedsAttention').textContent=guardians.filter(guardian=>!guardian.has_access).length;
  renderPeople();renderInvites();
}

function personMatchesFilter(person){
  if(memberFilter==='active')return person.active;
  if(memberFilter==='inactive')return !person.active;
  if(memberFilter==='family')return person.kind==='guardian'||person.data.roleCode==='player';
  if(memberFilter==='team')return person.kind==='staff'&&person.data.roleCode!=='player'&&person.active;
  // Quién tiene permisos que su rol no trae. Pedido por el club: que "todos lo vean".
  if(memberFilter==='custom')return person.kind==='staff'&&customCount(person.data)>0;
  return true;
}
function personSearchText(person){
  if(person.kind==='guardian')return normalize([person.name,person.data.email,person.data.phone,(person.data.players||[]).join(' ')].join(' '));
  return normalize([person.name,person.data.email,usernameFromEmail(person.data.email),roleName(person.data.roleCode)].join(' '));
}
function renderPeople(){
  const query=normalize($('userSearch').value.trim());
  const rows=personRows().filter(person=>personMatchesFilter(person)&&(!query||personSearchText(person).includes(query))).sort((a,b)=>Number(b.data.isOwner)-Number(a.data.isOwner)||Number(b.active)-Number(a.active)||a.name.localeCompare(b.name,'es-MX'));
  const list=$('memberList');list.innerHTML='';$('memberEmpty').classList.toggle('hidden',rows.length>0);
  rows.forEach(person=>{
    const family=person.kind==='guardian'||person.data.roleCode==='player';
    const username=person.kind==='staff'?usernameFromEmail(person.data.email):'';
    const contact=person.kind==='guardian'?(person.data.email||person.data.phone||'Sin contacto'):(username?`@${username}`:(person.data.email||'Sin correo visible'));
    const detail=person.kind==='guardian'?((person.data.players||[]).join(' · ')||'Sin Tanner ligado'):`${roleName(person.data.roleCode)} · ${person.active?'Llave activa':'Llave pausada'}`;
    const card=document.createElement('article');card.className=`member-card ${person.active?'':'inactive'}`;
    card.innerHTML=`
      <div class="member-avatar ${family?'family':''}">${safe(initials(person.name))}</div>
      <div class="member-info">
        <div class="member-title-line"><strong>${safe(person.name)}</strong>${person.data.isOwner?'<span class="member-chip owner">Protegida</span>':''}${person.kind==='staff'&&customCount(person.data)?`<span class="member-chip custom" title="Tiene permisos que su rol no trae">⚑ ${customCount(person.data)} ajuste${customCount(person.data)===1?'':'s'} especial${customCount(person.data)===1?'':'es'}</span>`:''}${person.kind==='guardian'&&!person.active?'<span class="member-chip attention">Sin llave</span>':''}</div>
        <span>${safe(contact)}</span><small>${safe(detail)}</small>
      </div>
      <button class="member-open" type="button" data-kind="${person.kind}" data-person-id="${safe(person.id)}" aria-label="Abrir a ${safe(person.name)}"><span aria-hidden="true"></span></button>`;
    list.appendChild(card);
  });
  list.querySelectorAll('[data-person-id]').forEach(button=>button.addEventListener('click',()=>openPerson(button.dataset.kind,button.dataset.personId)));
}

function renderInvites(){
  const rows=pendingInvites();$('invitationPanel').classList.toggle('hidden',!rows.length);
  const list=$('inviteList');list.innerHTML='';$('inviteEmpty').classList.toggle('hidden',rows.length>0);
  rows.forEach(invite=>{
    const expires=new Date(invite.expiresAt).toLocaleDateString('es-MX',{day:'numeric',month:'short'});
    const card=document.createElement('article');card.className='invite-card';
    card.innerHTML=`<div><strong>${safe(invite.email)}</strong><span>${safe(roleName(invite.roleCode))} · disponible hasta ${safe(expires)}</span></div>${canWrite?`<div class="invite-actions"><button class="secondary mini resend-invite" type="button" data-email="${safe(invite.email)}" data-role="${safe(invite.roleCode)}">Reenviar</button><button class="secondary mini revoke-invite" type="button" data-id="${safe(invite.id)}">Revocar</button></div>`:''}`;
    list.appendChild(card);
  });
  list.querySelectorAll('.resend-invite').forEach(button=>button.addEventListener('click',()=>resendInvite(button.dataset.email,button.dataset.role)));
  list.querySelectorAll('.revoke-invite').forEach(button=>button.addEventListener('click',()=>revokeInvite(button.dataset.id)));
}

function setFilter(filter){
  memberFilter=filter;
  document.querySelectorAll('.filter-chip').forEach(button=>button.classList.toggle('active',button.dataset.filter===filter));
  renderPeople();
}
/* ===================== Entregar una llave =====================
   Una sola pantalla. El principio: cada dato que el sistema puede decidir, lo
   decide, y se muestra ya resuelto en un plegable en vez de preguntarse.
   Antes eran tres pasos y, para un entrenador, una segunda vuelta por la ficha
   para asignarle categorías: se creaba gente a medias.

   El buscador es uno solo a propósito. Buscar antes de crear es la regla que
   evita expedientes duplicados: si la persona ya existe en el club aparece; si
   no, ese mismo texto se vuelve el nombre del nuevo registro. */
// Misión "Arma tu equipo" (24/12/2026): cada rol es una ficha grande con su
// ícono de línea (sin emojis), como elegir jugador en un videojuego.
const SVG=d=>`<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const ICONO_ROL={
  coach:SVG('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5l3.5 2.5-1.3 4h-4.4l-1.3-4z'),
  sports_director:SVG('M4 20V9l8-5 8 5v11M9 20v-6h6v6'),
  operations:SVG('M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3'),
  cashier:SVG('M3 7h18v12H3zM3 11h18M7 15h3'),
  academy:SVG('M3 9l9-5 9 5-9 5zM7 11v5c3 2 7 2 10 0v-5'),
  scouting:SVG('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4'),
  accounting:SVG('M6 3h12v18H6zM9 7h6M9 11h6M9 15h3'),
  commercial:SVG('M4 15l4-4 3 3 6-6M14 8h4v4'),
  president:SVG('M5 17l-1-9 5 4 3-6 3 6 5-4-1 9zM5 20h14'),
};
const ROLES_VISIBLES=['coach','sports_director','operations','cashier','academy','scouting','accounting','commercial','president'];

function openWizard(guardianId=''){
  wizard={step:1,kind:null,role:null,method:'username',familyMethod:'username',
          persona:null,categorias:new Set()};
  lastCredentialText='';
  $('accessForm').reset();$('accessForm').classList.remove('hidden');
  $('credentialResult').classList.add('hidden');
  $('whoSearch').value='';$('whoResults').innerHTML='';
  $('whoSearch').closest('.key-search').classList.remove('hidden');
  $('whoHint').classList.remove('hidden');
  $('whoPicked').classList.add('hidden');$('whoPicked').innerHTML='';
  $('roleBlock').classList.add('hidden');$('coachBlock').classList.add('hidden');
  $('keyDetails').classList.add('hidden');$('keyDetails').open=false;
  $('accessPreview').innerHTML='';
  message('wizardMessage');message('createMessage');
  pintaRoles();sincroniza();
  $('wizardBackdrop').classList.remove('hidden');$('wizardModal').classList.remove('hidden');
  document.body.style.overflow='hidden';
  if(guardianId){
    const g=guardians.find(x=>String(x.guardian_id)===String(guardianId));
    if(g){eligePersona({tipo:'tutor',id:g.guardian_id,nombre:guardianName(g),
      detalle:(g.players||[]).join(' · ')||'Sin Tanner ligado',dato:g});return;}
  }
  setTimeout(()=>$('whoSearch').focus(),60);
}
function closeWizard(){
  $('wizardBackdrop').classList.add('hidden');$('wizardModal').classList.add('hidden');
  document.body.style.overflow='';
}

/* ---------- Buscador único ---------- */
// Se listan también los que YA tienen llave, en gris: saber que alguien ya
// existe evita crearlo dos veces, que es el error caro de un padrón.
/* Staff y llave conectados (11/11/2026). Presidencia: "no es lo mismo staff
   que entregar la llave". Al buscar a quién entregarle la llave salen también
   las fichas de Staff que aún no tienen cuenta ("Checo Martínez · Formador ·
   en Staff, sin llave"). Al elegirla, la llave nueva queda conectada a esa
   ficha: una sola persona en el organigrama, el Portal y los permisos. */
let fichasSinLlave=[];
const NIVEL_A_ROL={formador:'coach',coordinacion:'coach',direccion:'sports_director',operacion:'operations',presidencia:'president',
  academia:'academy',scouting:'scouting',marketing:'commercial',contabilidad:'accounting',taquilla:'cashier'};
/* Sin depender del orden (11/11/2026). Presidencia: que no importe si primero
   se da de alta en Staff o primero se le entrega la llave. Alguien nuevo con
   una llave de staff también queda en Staff (organigrama) con su puesto. */
const NIVEL_DE_ANTES={academia:'coordinacion',scouting:'coordinacion',taquilla:'operacion',contabilidad:'operacion',marketing:'operacion'};
const ROL_A_FICHA={coach:['formador','Formador'],sports_director:['direccion','Dirección deportiva'],president:['presidencia','Presidencia'],academy:['academia','Academia'],
  scouting:['scouting','Scouting'],operations:['operacion','Operación'],cashier:['taquilla','Taquilla'],
  accounting:['contabilidad','Contabilidad'],commercial:['marketing','Marketing']};
function buscaPersonas(q){
  const t=normalize(q);if(t.length<2)return [];
  const out=[];
  fichasSinLlave.forEach(f=>{
    if(normalize(`${f.fullName} ${f.title||''}`).includes(t))out.push({
      tipo:'ficha',id:f.id,nombre:f.fullName,
      detalle:`${f.title||'Staff'} · en Staff, sin llave`,ocupado:false,dato:f});
  });
  guardians.forEach(g=>{
    const texto=normalize([guardianName(g),(g.players||[]).join(' '),g.email,g.phone].join(' '));
    if(texto.includes(t))out.push({
      tipo:'tutor',id:g.guardian_id,nombre:guardianName(g),
      detalle:(g.players||[]).join(' · ')||'Sin Tanner ligado',
      ocupado:Boolean(g.has_access),motivo:'Ya tiene llave',dato:g});
  });
  members.forEach(m=>{
    if(m.roleCode==='player')return;
    if(normalize(memberName(m)).includes(t))out.push({
      tipo:'staff',id:m.membershipId,nombre:memberName(m),
      detalle:`${roleName(m.roleCode)} · ${m.active?'Llave activa':'Llave pausada'}`,
      ocupado:true,motivo:'Ya está en el club',dato:m});
  });
  return out.sort((a,b)=>Number(a.ocupado)-Number(b.ocupado)||a.nombre.localeCompare(b.nombre,'es-MX')).slice(0,6);
}
function pintaResultados(){
  const q=$('whoSearch').value.trim(),box=$('whoResults');
  if(q.length<2){box.innerHTML='';return;}
  const filas=buscaPersonas(q);
  const nuevo=q.length>=3&&!filas.some(f=>!f.ocupado&&normalize(f.nombre)===normalize(q))
    ? `<button type="button" class="key-result is-new" data-nuevo="1">
         <span class="key-result-face">+</span>
         <span class="key-result-body"><strong>Crear a “${safe(q)}”</strong><small>Alguien nuevo en el club</small></span>
       </button>` : '';
  box.innerHTML=filas.map(f=>
    `<button type="button" class="key-result${f.ocupado?' is-busy':''}" data-pick="${safe(f.tipo)}:${safe(f.id)}" ${f.ocupado?'disabled':''}>
       <span class="key-result-face">${safe(initials(f.nombre))}</span>
       <span class="key-result-body"><strong>${safe(f.nombre)}</strong><small>${safe(f.detalle)}</small></span>
       ${f.ocupado?`<span class="key-result-tag">${safe(f.motivo)}</span>`:'<span class="key-result-go">›</span>'}
     </button>`).join('')+nuevo;
  box.querySelectorAll('[data-pick]').forEach(b=>b.addEventListener('click',()=>{
    const [tipo,id]=b.dataset.pick.split(':');
    const f=buscaPersonas($('whoSearch').value.trim()).find(x=>x.tipo===tipo&&String(x.id)===id);
    if(f)eligePersona(f);
  }));
  box.querySelector('[data-nuevo]')?.addEventListener('click',()=>
    eligePersona({tipo:'nuevo',id:'',nombre:q,dato:null}));
}
function eligePersona(f){
  // Otra persona: su propio usuario sugerido.
  if(wizard.persona?.nombre!==f.nombre){wizard.usuarioTocado=false;$('accessUsername').value='';}
  wizard.persona=f;
  // Un tutor sólo puede ser Familia: su llave es la del portal, no la del staff.
  wizard.kind=f.tipo==='tutor'?'guardian':'staff';
  wizard.role=f.tipo==='tutor'?null:(wizard.role&&ROLES_VISIBLES.includes(wizard.role)?wizard.role:null);
  // Una ficha de Staff ya dice qué hace: se propone su rol (se puede cambiar).
  if(f.tipo==='ficha'&&!wizard.role)wizard.role=NIVEL_A_ROL[f.dato?.level]||null;
  wizard.categorias=new Set();
  $('whoResults').innerHTML='';$('whoSearch').value='';
  // Ya no hay nada que buscar: el campo y su ayuda estorban.
  $('whoSearch').closest('.key-search').classList.add('hidden');
  $('whoHint').classList.add('hidden');
  $('whoPicked').classList.remove('hidden');
  $('whoPicked').innerHTML=
    `<span class="key-result-face">${safe(initials(f.nombre))}</span>
     <span class="key-result-body"><strong>${safe(f.nombre)}</strong><small>${safe(f.tipo==='tutor'?(f.detalle||'Familia Tanner'):f.tipo==='ficha'?'Su llave quedará conectada a su ficha de Staff':'Nueva persona: también queda en Staff')}</small></span>
     <button type="button" id="whoClear" class="key-clear" aria-label="Elegir a otra persona">✕</button>`;
  $('whoClear').addEventListener('click',()=>{
    wizard.persona=null;wizard.kind=null;wizard.role=null;wizard.categorias=new Set();
    $('whoPicked').classList.add('hidden');$('whoPicked').innerHTML='';
    $('whoSearch').closest('.key-search').classList.remove('hidden');
    $('whoHint').classList.remove('hidden');
    sincroniza();$('whoSearch').focus();
  });
  sincroniza();
  if(wizard.kind==='staff'&&!wizard.role)$('roleChips').querySelector('button')?.focus();
}

/* ---------- Rol y categorías ---------- */
function pintaRoles(){
  $('roleChips').innerHTML=ROLES_VISIBLES.map(code=>
    `<button type="button" class="key-chip key-rol" data-rol="${code}"><span class="key-rol-ico" aria-hidden="true">${ICONO_ROL[code]||ICONO_ROL.coach}</span>${safe(roleName(code))}</button>`).join('');
  $('roleChips').querySelectorAll('[data-rol]').forEach(b=>b.addEventListener('click',()=>{
    wizard.role=b.dataset.rol;wizard.categorias=new Set();sincroniza();
  }));
}
function pintaCategorias(){
  const box=$('coachChips');
  box.innerHTML=categoryCatalog.map(c=>
    `<button type="button" class="key-chip${wizard.categorias.has(String(c.id))?' on':''}" data-cat="${safe(c.id)}">
       ${safe(c.name)}<small>${Number(c.players||0)}</small></button>`).join('');
  box.querySelectorAll('[data-cat]').forEach(b=>b.addEventListener('click',()=>{
    const id=b.dataset.cat;
    wizard.categorias.has(id)?wizard.categorias.delete(id):wizard.categorias.add(id);
    sincroniza();
  }));
  const n=wizard.categorias.size;
  $('coachHint').textContent=n
    ? `Verá el expediente de ${n===1?'esa categoría':`esas ${n} categorías`}. Nada de dinero.`
    : 'Sin categorías no verá a ningún Tanner. Puedes asignarlas después desde su ficha.';
  $('coachHint').dataset.tone=n?'':'warn';
}

/* ---------- Cómo entra: ya resuelto, no preguntado ---------- */
function sincroniza(){
  const p=wizard.persona;
  $('roleBlock').classList.toggle('hidden',!p||wizard.kind!=='staff');
  $('roleChips').querySelectorAll('[data-rol]').forEach(b=>
    b.classList.toggle('on',b.dataset.rol===wizard.role));

  const esEntrenador=wizard.kind==='staff'&&wizard.role==='coach'&&categoryCatalog.length>0;
  $('coachBlock').classList.toggle('hidden',!esEntrenador);
  if(esEntrenador)pintaCategorias();

  const listo=Boolean(p)&&(wizard.kind==='guardian'||Boolean(wizard.role));
  $('keyDetails').classList.toggle('hidden',!listo);
  if(listo)resuelveLlave();
  $('createAccess').disabled=!listo||!canWrite;
  renderAccessPreview();
}
// La regla: si la persona trae correo, ese es el mejor camino porque recupera su
// contraseña sola. Si no, usuario con contraseña temporal.
function resuelveLlave(){
  const p=wizard.persona,correo=p?.dato?.email||'';
  if(wizard.kind==='guardian'){
    setFamilyMethod(correo?'email':'username');
    if(correo)$('accessEmail').value=correo;
    else if(!$('accessUsername').value&&!wizard.usuarioTocado)$('accessUsername').value=usuarioCorto(p.nombre);
  }else{
    if(!$('accessUsername').value&&!wizard.usuarioTocado)$('accessUsername').value=usuarioCorto(p.nombre);
    setMethod(wizard.method);
  }
  const usa=(wizard.kind==='guardian'?wizard.familyMethod:wizard.method)==='email';
  $('keySummary').textContent=usa
    ?(($('accessEmail').value.trim()||'con su correo'))
    :`usuario ${$('accessUsername').value.trim()||'—'}`;
}
function setFamilyMethod(method){
  wizard.familyMethod=method;aplicaMetodo(method);
}
function setMethod(method){
  wizard.method=method;aplicaMetodo(method);
}
function aplicaMetodo(method){
  $('methodUsername')?.classList.toggle('active',method==='username');
  $('methodEmail')?.classList.toggle('active',method==='email');
  $('usernameField')?.classList.toggle('hidden',method!=='username');
  $('emailField')?.classList.toggle('hidden',method!=='email');
  const invita=wizard.kind==='staff'&&method==='email';
  $('methodEmail')?.querySelector('strong')?.replaceChildren(
    document.createTextNode(wizard.kind==='guardian'?'Con su correo':'Invitación al club'));
  $('methodEmail')?.querySelector('small')?.replaceChildren(
    document.createTextNode(wizard.kind==='guardian'?'Recupera su contraseña sola':'La recibe por correo'));
  if($('keySummary'))$('keySummary').textContent=method==='email'
    ?(($('accessEmail').value.trim()||'con su correo'))
    :`usuario ${$('accessUsername').value.trim()||'—'}`;
  void invita;
}
function currentProfile(){return wizard.kind==='guardian'?'guardian':wizard.role;}
function renderAccessPreview(){
  const profile=currentProfile();
  const box=$('accessPreview');if(!box)return;
  if(!profile){box.innerHTML='';return;}
  box.innerHTML=`<div class="preview-title">Esto podrá hacer en el club</div><p>${safe(profileDescriptions[profile]||'')}</p>`;
}
function usuarioCorto(name){
  const partes=normalize(name).trim().split(/\s+/).filter(Boolean);
  if(partes.length<2)return suggestedUsername(name);
  const apellido=partes.length>2?partes[partes.length-2]:partes[1];
  return suggestedUsername(`${partes[0]} ${apellido}`);
}
function suggestedUsername(name){return normalize(name).trim().replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'').slice(0,32);}
function validEmail(input){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(input?.value||'').trim());}

function validaLlave(){
  message('wizardMessage');
  if(!wizard.persona){message('wizardMessage','Elige o escribe a quién le entregas la llave.');$('whoSearch').focus();return false;}
  if(wizard.kind==='staff'&&!wizard.role){message('wizardMessage','Elige qué hace en el club.');return false;}
  const metodo=wizard.kind==='guardian'?wizard.familyMethod:wizard.method;
  if(metodo==='email'){
    if(!validEmail($('accessEmail'))){
      message('wizardMessage','Revisa el correo, o cámbialo a usuario si no tiene.');
      $('keyDetails').open=true;$('accessEmail').focus();return false;
    }
    return true;
  }
  const usuario=$('accessUsername').value.trim();
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/.test(usuario)){
    message('wizardMessage','El usuario necesita al menos 3 caracteres y no puede llevar espacios.');
    $('keyDetails').open=true;$('accessUsername').focus();return false;
  }
  return true;
}

async function createAccess(event){
  event.preventDefault();
  if(!canWrite||!validaLlave())return;
  message('createMessage');
  const button=$('createAccess');button.disabled=true;button.textContent='Preparando llave…';
  try{
    let result,portal='staff';
    const p=wizard.persona,displayName=p.nombre;
    if(wizard.kind==='guardian'){
      portal='family';
      result=wizard.familyMethod==='username'
        ?await invokeStaff({action:'create_guardian_username_access',guardian_id:p.id,username:$('accessUsername').value.trim()})
        :await invokeStaff({action:'create_guardian_access',guardian_id:p.id,email:$('accessEmail').value.trim()});
    }else{
      result=wizard.method==='username'
        ?await invokeStaff({action:'create_username_user',display_name:displayName,username:$('accessUsername').value.trim(),role_code:wizard.role})
        :await invokeStaff({action:'send_email_invite',display_name:displayName,email:$('accessEmail').value.trim(),role_code:wizard.role});
      // Las categorías van en el mismo acto: un entrenador sin categorías no ve
      // a nadie, y dejarlo para una segunda vuelta es como se crea gente a medias.
      // La llave nueva queda conectada a su ficha de Staff (h86).
      if(p.tipo==='ficha'&&result?.user_id){
        try{await rpc('v2_link_staff_account',{organization_id:ctx.organization_id,staff_id:p.id,user_id:result.user_id});}
        catch(error){console.warn('conectar con Staff',error);message('createMessage','La llave se creó, pero no se pudo conectar con su ficha de Staff: '+friendly(error));}
      }
      // Alguien nuevo: se le hace su ficha de Staff ya conectada a la llave.
      if(p.tipo==='nuevo'&&result?.user_id&&ROL_A_FICHA[wizard.role]){
        const [level,title]=ROL_A_FICHA[wizard.role];
        const ficha=nivel=>rpc('v2_save_staff_member',{organization_id:ctx.organization_id,member:{userId:result.user_id,fullName:displayName,title,level:nivel,
          showToFamilies:wizard.role==='coach',...(wizard.method==='email'?{email:$('accessEmail').value.trim()}:{})}});
        // Si la base todavía no conoce el área nueva (h91 sin correr), la ficha
        // entra con el nivel de antes: nadie se queda sin ficha por eso.
        try{await ficha(level).catch(error=>{const antes=NIVEL_DE_ANTES[level];if(antes&&/staff_members_level_check|violates check/i.test(String(error?.message||error)))return ficha(antes);throw error;});}
        catch(error){console.warn('ficha de Staff',error);message('createMessage','La llave se creó, pero no se pudo agregar a Staff: '+friendly(error)+'. Agrégalo desde Staff.');}
      }
      if(wizard.role==='coach'&&wizard.categorias.size&&result?.user_id){
        try{
          await rpc('v2_set_category_staff',{organization_id:ctx.organization_id,
            user_id:result.user_id,category_ids:[...wizard.categorias]});
        }catch(error){console.warn('categorías del entrenador',error);}
      }
    }
    await load();showCredentialResult(result,displayName,portal);
  }catch(error){message('createMessage',friendly(error));}
  finally{button.disabled=!canWrite;button.textContent='Entregar llave';}
}

function showCredentialResult(result,displayName,portal='staff'){
  $('accessForm').classList.add('hidden');$('credentialResult').classList.remove('hidden');
  if(result.temporary_password){
    const porUsuario=Boolean(result.username);
    const login=porUsuario?result.username:(result.email||'Correo'),loginLabel=porUsuario?'Usuario':'Correo',url=portal==='family'?'https://app.tannerycity.com/familias/':'https://app.tannerycity.com/';
    $('credentialTitle').textContent=`${displayName} ya tiene su llave`;
    $('credentialHelp').textContent='Entrégale estos datos ahora. La contraseña temporal sólo se muestra una vez.';
    $('credentialRows').innerHTML=`<div class="credential-row"><span>${loginLabel}</span><strong>${safe(login)}</strong></div><div class="credential-row"><span>Contraseña temporal</span><code>${safe(result.temporary_password)}</code></div>`;
    $('copyCredential').classList.remove('hidden');
    lastCredentialText=`Bienvenido a ${nombreDelClub(ctx)}\nTu llave está lista.\n\n${loginLabel}: ${login}\nContraseña temporal: ${result.temporary_password}\nEntrar: ${url}\n\nAl entrar crearás tu propia contraseña.`;
  }else if(result.invitation_link){
    $('credentialTitle').textContent=`${displayName} está por entrar al club`;$('credentialHelp').textContent='Comparte esta invitación de forma privada.';
    $('credentialRows').innerHTML=`<div class="credential-row"><span>Correo</span><strong>${safe(result.email)}</strong></div><div class="credential-row"><span>Enlace privado</span><code>${safe(result.invitation_link)}</code></div>`;
    $('copyCredential').classList.remove('hidden');lastCredentialText=`Bienvenido a ${nombreDelClub(ctx)}\nCrea tu llave de TannerOS aquí:\n${result.invitation_link}`;
  }else{
    $('credentialTitle').textContent=`Invitamos a ${displayName} al club`;$('credentialHelp').textContent=`La llave va en camino a ${result.email}. Puede revisar también Spam o No deseado.`;
    $('credentialRows').innerHTML=`<div class="credential-row"><span>Correo enviado</span><strong>${safe(result.email)}</strong></div>`;
    $('copyCredential').classList.add('hidden');lastCredentialText='';
  }
}
async function copyCredential(){
  if(!lastCredentialText)return;
  try{await navigator.clipboard.writeText(lastCredentialText);}catch{
    const area=document.createElement('textarea');area.value=lastCredentialText;area.style.position='fixed';area.style.opacity='0';document.body.appendChild(area);area.select();document.execCommand('copy');area.remove();
  }
  const button=$('copyCredential'),original=button.textContent;button.textContent='Llave copiada';setTimeout(()=>button.textContent=original,1500);
}

function roleOptions(current){
  return Object.entries(roleLabels).filter(([value])=>value!=='player'||current==='player').map(([value,label])=>`<option value="${safe(value)}" ${value===current?'selected':''}>${safe(label)}</option>`).join('');
}
function customCount(member){return (member.modules||[]).filter(module=>module.customized&&!hiddenModules.has(module.moduleCode)).length;}
function openPerson(kind,id){
  const data=kind==='staff'?members.find(member=>String(member.membershipId)===String(id)):guardians.find(guardian=>String(guardian.guardian_id)===String(id));
  if(!data)return;currentPerson={kind,data};renderPersonDrawer();
  $('memberBackdrop').classList.remove('hidden');$('memberDrawer').classList.remove('hidden');$('memberDrawer').setAttribute('aria-hidden','false');document.body.style.overflow='hidden';
}
function closePerson(){currentPerson=null;$('memberBackdrop').classList.add('hidden');$('memberDrawer').classList.add('hidden');$('memberDrawer').setAttribute('aria-hidden','true');document.body.style.overflow='';message('profileMessage');message('accessMessage');}
function renderPersonDrawer(){
  if(!currentPerson)return;
  const guardian=currentPerson.kind==='guardian',data=currentPerson.data,name=guardian?guardianName(data):memberName(data),username=guardian?'':usernameFromEmail(data.email),active=guardian?Boolean(data.has_access):Boolean(data.active);
  $('memberName').textContent=name;$('memberAvatar').textContent=initials(name);$('memberAvatar').classList.toggle('family',guardian||data.roleCode==='player');
  $('memberMeta').textContent=guardian?`${data.email||data.phone||'Sin contacto'} · ${active?'Portal familiar activo':'Sin llave'}`:`${username?`@${username}`:(data.email||'Sin correo visible')} · ${active?'Llave activa':'Llave pausada'}`;
  $('ownerProtection').classList.toggle('hidden',guardian||!data.isOwner);
  $('memberProfileFields').classList.toggle('hidden',guardian);$('guardianProfileFields').classList.toggle('hidden',!guardian);$('memberAccessDetails').classList.toggle('hidden',guardian);
  if(guardian){
    $('guardianPlayers').textContent=(data.players||[]).join(' · ')||'Sin Tanner ligado';$('guardianContact').textContent=data.email||data.phone||'Sin correo';
  }else{
    $('memberBirth').value=data.birthDate||'';$('memberBirth').min=CUMPLE_MIN;$('memberBirth').max=hoyLocal();$('memberBirth').disabled=!canWrite;
    $('memberRole').innerHTML=roleOptions(data.roleCode);$('memberRole').disabled=data.isOwner||!canWrite;$('saveMemberProfile').disabled=data.isOwner||!canWrite;
    $('resetAllModules').disabled=data.isOwner||!canWrite||!customCount(data);renderModuleAccess();
    // Con ajustes especiales la sección se abre sola y dice cuáles: cerrada,
    // un permiso que su rol no trae pasaba desapercibido para quien revisa.
    const ajustes=(data.modules||[]).filter(m=>m.customized&&!hiddenModules.has(m.moduleCode)&&moduleLabels[m.moduleCode]);
    $('memberAccessDetails').open=ajustes.length>0;
    $('accessSummary').textContent=ajustes.length
      ?`⚑ ${ajustes.length} ajuste${ajustes.length===1?'':'s'} especial${ajustes.length===1?'':'es'}: ${ajustes.map(m=>moduleLabels[m.moduleCode]).join(', ')}`
      :'Sólo si necesita abrir algo diferente a su función.';
  }
  renderCategoryPicker();
  $('resetMemberPassword').classList.toggle('hidden',!active||(guardian?false:(!username||data.isOwner)));$('resetMemberPassword').disabled=!canWrite;
  $('renameMemberUser')?.classList.toggle('hidden',guardian||!active||!username||data.isOwner||!canWrite);
  $('toggleMember').classList.toggle('hidden',!guardian&&data.isOwner);$('toggleMember').disabled=!canWrite;
  $('toggleMember').textContent=guardian?(active?'Retirar llave':'Entregar llave'):(active?'Pausar llave':'Reactivar llave');
  $('memberSecurityHelp').textContent=guardian?'Puedes renovar su contraseña o retirar la llave sin afectar la ficha del Tanner.':username?'Puedes entregar una nueva contraseña o pausar esta llave.':'Las cuentas con correo recuperan su contraseña desde la entrada al vestidor.';
}
// Las categorías del profe. Sólo se ofrece para quien entrena: a Presidencia y
// Operaciones no se les asigna nada porque ven el club completo, y ofrecerles
// la sección haría pensar que el candado también les aplica.
function renderCategoryPicker(){
  const box=$('memberCategories');if(!box)return;
  const data=currentPerson?.data;
  const aplica=currentPerson?.kind==='staff'&&data?.roleCode==='coach'&&categoryCatalog.length>0;
  box.classList.toggle('hidden',!aplica);
  if(!aplica)return;
  const mias=new Set((categoriesByUser[data.userId]||[]).map(String));
  $('categoryPicker').innerHTML=categoryCatalog.map(c=>
    `<label class="category-option"><input type="checkbox" value="${safe(c.id)}" ${mias.has(String(c.id))?'checked':''} ${canWrite?'':'disabled'}>`+
    `<span><strong>${safe(c.name)}</strong><small>${Number(c.players||0)} Tanner${Number(c.players||0)===1?'':'s'}</small></span></label>`).join('');
  $('saveCategories').disabled=!canWrite;
  message('categoryMessage');
}
async function saveCategories(){
  const data=currentPerson?.data;if(!data)return;
  const ids=[...document.querySelectorAll('#categoryPicker input:checked')].map(i=>i.value);
  const button=$('saveCategories');button.disabled=true;
  try{
    await rpc('v2_set_category_staff',{organization_id:ctx.organization_id,user_id:data.userId,category_ids:ids});
    categoriesByUser[data.userId]=ids;
    message('categoryMessage', ids.length
      ? `Listo. Verá ${ids.length===1?'esa categoría':`esas ${ids.length} categorías`}.`
      : 'Sin categorías asignadas: por ahora no verá el expediente de ningún Tanner.','success');
  }catch(error){message('categoryMessage',friendly(error));}
  finally{button.disabled=!canWrite;}
}

function moduleSort(a,b){return Number(a.sortOrder||999)-Number(b.sortOrder||999)||String(a.moduleName).localeCompare(String(b.moduleName),'es-MX');}
/* Un ajuste especial dice quién lo dio, cuándo, y qué daba el rol. Sin eso
   "Ajuste especial" era un misterio: nadie sabía si fue a propósito. */
const NIVEL={none:'No abre',read:'Puede consultar',write:'Puede operar'};
function ajusteDe(module,member){
  const delRol=module.baseCanWrite?'write':module.baseCanRead?'read':'none';
  const cuando=module.overrideAt?new Date(module.overrideAt).toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric'}):'';
  return `⚑ Ajuste especial${module.overrideBy?` · por ${module.overrideBy}`:''}${cuando?` · ${cuando}`:''} · ${roleName(member.roleCode)} daba: ${NIVEL[delRol]}`;
}
function levelOf(module){return module.effectiveCanWrite?'write':module.effectiveCanRead?'read':'none';}
function baseLevelOf(module){return module.baseCanWrite?'write':module.baseCanRead?'read':'none';}
function renderModuleAccess(){
  if(currentPerson?.kind!=='staff')return;
  const member=currentPerson.data,list=$('moduleAccessList');list.innerHTML='';
  (member.modules||[]).filter(module=>!hiddenModules.has(module.moduleCode)&&moduleLabels[module.moduleCode]).sort(moduleSort).forEach(module=>{
    const disabled=member.isOwner||!canWrite||!module.enabled,current=levelOf(module),source=!module.enabled?'No disponible':module.customized?ajusteDe(module,member):`Incluido en ${roleName(member.roleCode)}`;
    const row=document.createElement('article');row.className=`module-access-row ${module.customized?'customized':''} ${!module.enabled?'plan-disabled':''}`;
    row.innerHTML=`<div class="module-access-name"><strong>${safe(moduleLabels[module.moduleCode])}</strong><small>${safe(source)}</small></div><select class="module-level" data-code="${safe(module.moduleCode)}" ${disabled?'disabled':''}><option value="none" ${current==='none'?'selected':''}>No abre</option><option value="read" ${current==='read'?'selected':''}>Puede consultar</option><option value="write" ${current==='write'?'selected':''}>Puede operar</option></select>`;
    list.appendChild(row);
  });
  list.querySelectorAll('.module-level').forEach(select=>select.addEventListener('change',()=>setModuleLevel(select.dataset.code,select.value)));
}
function moduleByCode(code){return currentPerson?.kind==='staff'?(currentPerson.data.modules||[]).find(module=>module.moduleCode===code):null;}
function setDrawerBusy(busy){$('moduleAccessList').classList.toggle('busy',busy);$('resetAllModules').disabled=busy||currentPerson?.data?.isOwner||!canWrite||!customCount(currentPerson?.data||{});}
async function setModuleLevel(code,level){
  if(currentPerson?.kind!=='staff'||currentPerson.data.isOwner)return;
  const member=currentPerson.data,module=moduleByCode(code),read=level!=='none',write=level==='write',useRole=module&&level===baseLevelOf(module);
  setDrawerBusy(true);message('accessMessage');
  try{await rpc('v2_set_membership_module_access',{organization_id:ctx.organization_id,membership_id:member.membershipId,module_code:code,can_read:useRole?null:read,can_write:useRole?null:write});await load(true);message('accessMessage',`${moduleLabels[code]} actualizado.`,'success');}
  catch(error){message('accessMessage',friendly(error));await load(true);}finally{setDrawerBusy(false);}
}
async function saveMemberProfile(){
  if(currentPerson?.kind!=='staff'||currentPerson.data.isOwner)return;
  const member=currentPerson.data,roleCode=$('memberRole').value,button=$('saveMemberProfile');button.disabled=true;message('profileMessage');
  try{await rpc('v2_update_membership',{organization_id:ctx.organization_id,membership_id:member.membershipId,role_code:roleCode,active:member.active});await load(true);message('profileMessage','Su lugar quedó guardado y la llave ya abre lo necesario.','success');}
  catch(error){message('profileMessage',friendly(error));await load(true);}finally{button.disabled=!canWrite||currentPerson?.data?.isOwner;}
}
// El cumpleaños se guarda solo al elegir la fecha: no depende del rol, y al
// dueño (cuyo rol está protegido) también se le puede capturar.
// Se revisa antes de mandar: mientras el año va a medias (0001, 0019, 0199)
// no se guarda ni se regaña, y una respuesta vieja no pisa a la nueva.
let cumpleTurno=0;
async function saveMemberBirthday(ev){
  if(currentPerson?.kind!=='staff')return;
  const member=currentPerson.data,campo=$('memberBirth'),r=revisaCumple(campo.value,hoyLocal());
  if(r.estado==='escribiendo'){
    if(ev?.type==='blur')message('profileMessage','Termina de escribir el año con sus 4 cifras.');else message('profileMessage');
    return;
  }
  if(!('fecha' in r)){message('profileMessage',r.mensaje);return;}
  const value=r.fecha;
  if((member.birthDate||null)===value)return;
  const turno=++cumpleTurno;message('profileMessage');
  try{await rpc('v2_set_member_birthday',{organization_id:ctx.organization_id,user_id:member.userId,birth_date:value});
    member.birthDate=value;if(turno!==cumpleTurno)return;
    message('profileMessage',value?'Cumpleaños guardado. Saldrá en Inicio cuando se acerque.':'Cumpleaños borrado.','success');}
  catch(error){if(turno!==cumpleTurno)return;message('profileMessage',friendly(error));}
}
async function resetAllModules(){
  if(currentPerson?.kind!=='staff'||currentPerson.data.isOwner)return;
  const member=currentPerson.data,customized=(member.modules||[]).filter(module=>module.customized&&!hiddenModules.has(module.moduleCode));if(!customized.length)return;
  const ok=await tosConfirm({kicker:'LLAVES',title:'¿Volver al acceso recomendado?',
    message:`${memberName(member)} tiene ${customized.length} permiso${customized.length===1?'':'s'} a la medida. Se le devolverán los de ${roleName(member.roleCode)}.`,
    confirmText:'Sí, restaurar'});
  if(!ok)return;
  setDrawerBusy(true);message('accessMessage');
  try{for(const module of customized)await rpc('v2_set_membership_module_access',{organization_id:ctx.organization_id,membership_id:member.membershipId,module_code:module.moduleCode,can_read:null,can_write:null});await load(true);message('accessMessage','La llave volvió a las puertas recomendadas para su función.','success');}
  catch(error){message('accessMessage',friendly(error));await load(true);}finally{setDrawerBusy(false);}
}
async function togglePersonAccess(){
  if(!currentPerson)return;
  if(currentPerson.kind==='guardian'){
    const guardian=currentPerson.data;
    if(!guardian.has_access){const id=guardian.guardian_id;closePerson();openWizard(id);return;}
    const ok=await tosConfirm({kicker:'PORTAL DE FAMILIAS',title:'¿Quitar el acceso del portal?',
      message:`${guardianName(guardian)} dejará de entrar. La ficha y los pagos del Tanner se conservan.`,
      confirmText:'Sí, quitar acceso',danger:true});
    if(!ok)return;
    try{await invokeStaff({action:'revoke_guardian_access',guardian_id:guardian.guardian_id});await load();closePerson();}
    catch(error){message('profileMessage',friendly(error));}
    return;
  }
  const member=currentPerson.data;if(member.isOwner)return;
  const next=!member.active,verb=next?'reactivar':'desactivar';
  const ok=await tosConfirm({kicker:'LLAVES',title:`¿${verb[0].toUpperCase()+verb.slice(1)} esta llave?`,
    message:next?`${memberName(member)} podrá volver a entrar a TannerOS.`:`${memberName(member)} dejará de entrar a TannerOS. Su historial se conserva.`,
    confirmText:next?'Sí, reactivar':'Sí, desactivar',danger:!next});
  if(!ok)return;
  try{await rpc('v2_update_membership',{organization_id:ctx.organization_id,membership_id:member.membershipId,role_code:member.roleCode,active:next});await load();closePerson();}
  catch(error){message('profileMessage',friendly(error));}
}
/* Cambiar el @usuario (13/11/2026). Sólo cambia con qué nombre entra: su
   contraseña, su rol y sus permisos se quedan igual. */
async function renamePersonUser(){
  if(!currentPerson||currentPerson.kind!=='staff')return;
  const data=currentPerson.data,name=memberName(data),actual=usernameFromEmail(data.email);
  const nuevo=await tosPrompt({kicker:'LLAVES',title:'Cambiar su usuario',message:`${name} entra hoy como @${actual}. Su contraseña no cambia.`,
    value:actual,placeholder:'nombre.apellido',required:true,requiredText:'Escribe el usuario nuevo.',confirmText:'Cambiar usuario',maxlength:32});
  if(nuevo===null||nuevo===undefined||nuevo===false)return;
  const usuario=String(nuevo).trim().replace(/^@/,'');
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/.test(usuario)){message('profileMessage','El usuario necesita de 3 a 32 caracteres: letras, números, punto, guion o guion bajo, sin espacios.');return;}
  if(usuario.toLowerCase()===actual.toLowerCase()){message('profileMessage','Es el mismo usuario que ya tiene.','success');return;}
  try{
    const r=await invokeStaff({action:'rename_username',user_id:data.userId,username:usuario},'staff-usuario');
    await load();message('profileMessage',`Listo: ahora entra como @${r.username}. Avísale; su contraseña es la misma.`,'success');
  }catch(error){message('profileMessage',friendly(error));}
}
async function resetPersonPassword(){
  if(!currentPerson)return;
  const guardian=currentPerson.kind==='guardian',data=currentPerson.data,name=guardian?guardianName(data):memberName(data);
  const ok=await tosConfirm({kicker:'LLAVES',title:'¿Nueva contraseña temporal?',
    message:`Para ${name}. La anterior dejará de funcionar de inmediato.`,
    confirmText:'Sí, generarla',danger:true});
  if(!ok)return;
  try{
    const result=await invokeStaff(guardian?{action:'reset_guardian_password',guardian_id:data.guardian_id}:{action:'reset_username_password',user_id:data.userId});
    closePerson();openWizard();showCredentialResult(result,name,guardian?'family':'staff');
  }catch(error){message('profileMessage',friendly(error));}
}
async function resendInvite(email,roleCode){
  try{const result=await invokeStaff({action:'send_email_invite',email,role_code:roleCode});await load();if(result.email_sent)await tosAlert({kicker:'LLAVES',title:'Invitación enviada',message:`Le llegó a ${email}.`});else if(result.invitation_link){lastCredentialText=`Bienvenido a ${nombreDelClub(ctx)}\nCrea tu llave de TannerOS aquí:\n${result.invitation_link}`;await copyCredential();alert('El enlace privado quedó copiado.');}}
  catch(error){await tosAlert({kicker:'LLAVES',title:'No se pudo reenviar',message:friendly(error)});}
}
async function revokeInvite(id){
  const ok=await tosConfirm({kicker:'LLAVES',title:'¿Revocar esta invitación?',
    message:'El enlace dejará de servir. Puedes volver a invitar después.',
    confirmText:'Sí, revocar',danger:true});
  if(!ok)return;
  try{await rpc('v2_revoke_invitation',{organization_id:ctx.organization_id,invitation_id:id});await load();}
  catch(error){await tosAlert({kicker:'LLAVES',title:'No se pudo revocar',message:friendly(error)});}}

$('openCreateUser').addEventListener('click',()=>openWizard());$('closeWizard').addEventListener('click',closeWizard);$('wizardBackdrop').addEventListener('click',closeWizard);$('finishWizard').addEventListener('click',closeWizard);$('copyCredential').addEventListener('click',copyCredential);
// El método de entrada es uno solo: el bloque de familia y el de staff se
// fundieron, así que el mismo par de botones sirve para los dos.
document.querySelectorAll('[data-method]').forEach(button=>button.addEventListener('click',()=>{
  wizard.kind==='guardian'?setFamilyMethod(button.dataset.method):setMethod(button.dataset.method);
  resuelveLlave();
}));
$('whoSearch').addEventListener('input',pintaResultados);
// Enter elige el primero, como cualquier buscador. Sin esto hay que soltar el
// teclado para dar un clic, que es justo lo que se siente lento.
$('whoSearch').addEventListener('keydown',e=>{
  if(e.key!=='Enter')return;
  e.preventDefault();
  ($('whoResults').querySelector('.key-result:not([disabled])'))?.click();
});
/* El usuario sugerido se pone una vez (11/11/2026). Presidencia: "cuando borro
   todo el nombre se vuelve a poner". Al escribir ya no se vuelve a sugerir:
   lo que la persona teclea (o borra) manda. */
$('accessUsername').addEventListener('input',()=>{wizard.usuarioTocado=true;resuelveLlave();});
$('accessEmail').addEventListener('input',resuelveLlave);
$('accessForm').addEventListener('submit',createAccess);
$('userSearch').addEventListener('input',renderPeople);document.querySelectorAll('.filter-chip').forEach(button=>button.addEventListener('click',()=>setFilter(button.dataset.filter)));$('refresh').addEventListener('click',()=>load());
$('closeMember').addEventListener('click',closePerson);$('memberBackdrop').addEventListener('click',closePerson);$('saveMemberProfile').addEventListener('click',saveMemberProfile);fechaNacimiento($('memberBirth')).addEventListener('change',saveMemberBirthday);$('memberBirth').addEventListener('blur',saveMemberBirthday);$('resetAllModules').addEventListener('click',resetAllModules);$('saveCategories').addEventListener('click',saveCategories);$('toggleMember').addEventListener('click',togglePersonAccess);$('resetMemberPassword').addEventListener('click',resetPersonPassword);$('renameMemberUser')?.addEventListener('click',renamePersonUser);
document.addEventListener('keydown',event=>{if(event.key==='Escape'){if(!$('memberDrawer').classList.contains('hidden'))closePerson();else if(!$('wizardModal').classList.contains('hidden'))closeWizard();}});

boot().catch(error=>{$('deniedText').textContent=friendly(error);show('deniedView');});
