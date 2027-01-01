import { recortaAlPaquete } from '/v2/paquete-demo.js';
import {supabase,rpc,money,$,renderShell,moduleAccess,setShellSearchItems,setShellHealth,shellIcon,detenPulso,esDeLaCasa} from '/v2/shell.js';
import { instalaDelClub } from '/v2/vocabulario.js';
import { pintaMarca, pintaMarcaGuardada } from '/v2/branding.js';
import { nombreDelClub } from '/v2/club.js';
import { fechaNacimiento } from '/v2/fecha-nacimiento.js';
import { avisosDeIdeas, claveVistas } from '/v2/ideas/ideas.js';
import { getSignedPhotoUrls, clearPhotoCache} from '/v2/photo-cache.js';
import {credencialACorreo,mensajeDeCredencialRechazada,esTelefono} from '/v2/login-credencial.js';
import {iniciarUsoStaff,apagaAlSalir} from '/v2/analitica-uso.js';
import {entraDirecto,puertasConSesion,puertasSinSesion,quienEs} from '/v2/entrada-sesion.js';
import {pintaEntreno} from '/v2/entrada-entreno.js';
import {pintaMiSemana,pintaEquipo,pintaActivarAvisos} from '/v2/mi-semana.js';
import {pintaHoyEntrenas} from '/v2/hoy-entrenas.js';
import {pintaVienen} from '/v2/vienen.js';
import {tarjetaProfes,tarjetaPide,abrePendientes} from '/v2/pendientes-profes.js';
import {pintaCadena} from '/v2/cadena.js?v=20261214j';
import {pintaPretemporada} from '/v2/pretemporada-inicio.js';
import {pintaRadiografia} from '/v2/radiografia.js?v=20261226a';

const views=['authView','pendingView','forcePasswordView','appView'];
const state={players:[],prospects:[],calendar:[],orders:[],executive:null,actionCenter:null,rx:null};
let authMode='signin';
let ctx=null;
let navigation=[];
let bootPromise=null;
let loadGeneration=0;

const roleProfiles={
  Presidencia:{subtitle:'Control del club · una sola operación, datos vivos',focus:'Inteligencia del club'},
  Operaciones:{subtitle:'La operación de hoy, en un solo lugar',focus:'Operación del día'},
  'Dirección deportiva':{subtitle:'Que cada Tanner se forme bien, en todas las categorías',focus:'Pulso deportivo'},
  Formadores:{subtitle:'Entrenamientos, jugadores y seguimiento',focus:'Pulso deportivo'},
  Academia:{subtitle:'Academias, asistencia y calendario',focus:'Academia hoy'},
  Contabilidad:{subtitle:'Cobranza, pagos y caja del club',focus:'Pulso financiero'},
  Taquilla:{subtitle:'Cobros, pedidos y atención a familias',focus:'Caja y atención'},
  Marketing:{subtitle:'Marcas, acuerdos y activaciones',focus:'Ruta de marcas'},
  Scouting:{subtitle:'El próximo Tanner está ahí afuera',focus:'Talento en el radar'},
  Tanner:{subtitle:'Tu club, tu agenda y tu camino Tanner',focus:'Tu semana'}
};

const moduleLinks=[
  {codes:['taquilla','cobranza'],label:'Cobrar',href:'/taquilla/?action=cobrar',write:true,primary:true},
  {codes:['jugadores'],label:'Jugadores',href:'/jugadores/'},
  {codes:['asistencia'],label:'Asistencia',href:'/asistencia/'},
  {codes:['finanzas','cobranza','contabilidad'],label:'Métricas',href:'/metricas/'},
  {codes:['taquilla'],label:'Taquilla',href:'/taquilla/'},
  {codes:['prospectos'],label:'Fichajes',href:'/prospectos/'},
  {codes:['scouting'],label:'Scouting',href:'/scouting/'},
  {codes:['tienda'],label:'Tienda',href:'/pedidos/'},
  {codes:['tienda'],label:'Catálogo',href:'/catalogo/'},
  {codes:['cursosVerano'],label:'Programas',href:'/operacion/programas/'},
  {codes:['calendario'],label:'Calendario',href:'/calendario/'},
  {codes:['callups','convocatoria'],label:'Partidos',href:'/partidos/'},
  {codes:['formacion','formacion_direccion'],label:'Formación',href:'/formacion/'},
  {codes:['utileria'],label:'Utilería',href:'/utileria/'},
  {codes:['patrocinadores'],label:'Marketing',href:'/marketing/'},
  {codes:['contabilidad'],label:'Contabilidad',href:'/contabilidad/'},
  {codes:['usuarios'],label:'Usuarios',href:'/usuarios/'},
  {codes:['admin'],label:'Administración',href:'/admin/'},
  {codes:['qa'],label:'QA',href:'/qa/'}
];

/* Accesos rápidos por rol (19/11/2026, carga cognitiva fase 1): cuatro, no
   nueve, y en el orden de lo que ese rol hace más. Cobrar no se repite cuando
   ya está el botón grande de Caja rápida. Sin rol en la lista: los primeros
   cuatro que pueda abrir. */
const ACCESOS_POR_ROL={
  Presidencia:['Jugadores','Taquilla','Tienda','Fichajes'],
  Operaciones:['Taquilla','Tienda','Jugadores','Utilería'],
  Formadores:['Asistencia','Jugadores','Partidos','Formación'],
  'Dirección deportiva':['Formación','Asistencia','Partidos','Jugadores'],
  Contabilidad:['Finanzas','Taquilla','Contabilidad'],
  Scouting:['Scouting','Fichajes','Calendario'],
  Marketing:['Marketing','Calendario']
};
const MAX_ACCESOS=4;
// "Hoy te toca": cinco a la vista; el resto con "Ver los N".
const PENDIENTES_A_LA_VISTA=5;
const actionModules={
  billing:['cobranza','finanzas','contabilidad'],players:['jugadores'],prospects:['prospectos'],
  sponsors:['patrocinadores'],commerce:['tienda'],equipment:['utileria'],admin:['admin']
};
const priorityLabels={critical:'Urgente',attention:'Atención',info:'Seguimiento'};
const safePriorities=new Set(['critical','attention','info']);

function showView(id){views.forEach(v=>$(v)?.classList.toggle('hidden',v!==id));}
function setMessage(text='',type='error'){
  const box=$('authMessage');if(!box)return;
  box.textContent=text;box.dataset.type=type;box.classList.toggle('hidden',!text);
}
function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function friendlyError(error){
  const raw=String(error?.message||error||'Ocurrió un error.');
  if(/invalid login credentials/i.test(raw))return 'Usuario, correo o contraseña incorrectos.';
  if(/email not confirmed/i.test(raw))return 'Confirma tu correo antes de entrar.';
  if(/user already registered/i.test(raw))return 'Ese correo ya tiene una cuenta. Usa “Entrar”.';
  if(/rate limit/i.test(raw))return 'Demasiados intentos. Intenta de nuevo en unos minutos.';
  if(/not authorized|permission denied/i.test(raw))return 'Tu usuario no tiene permiso para esta sección.';
  if(/failed to fetch|network/i.test(raw))return 'No pudimos conectar con TannerOS. Revisa tu señal e intenta de nuevo.';
  return raw;
}
function can(code,write=false){return moduleAccess(navigation,code,write);}
function canAny(codes,write=false){return codes.some(code=>can(code,write));}
function firstName(){return String(ctx?.display_name||'Tanner').trim().split(/\s+/)[0];}
function isoDaysFromNow(days){const d=new Date();d.setDate(d.getDate()+days);return d.toISOString();}

async function rpcSafe(name,params,fallback,timeoutMs=7500){
  let timer;
  try{
    return await Promise.race([
      rpc(name,params),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(`${name} timeout`)),timeoutMs);})
    ]);
  }catch(error){console.warn('TannerOS home RPC',name,error);return fallback;}
  finally{if(timer)clearTimeout(timer);}
}

function switchAuthMode(mode){
  authMode=mode;const signup=mode==='signup';
  $('signInTab')?.classList.toggle('active',!signup);
  $('signUpTab')?.classList.toggle('active',signup);
  $('nameField')?.classList.toggle('hidden',!signup);
  if($('authSubmit'))$('authSubmit').textContent=signup?'Crear cuenta':'Entrar';
  const credential=$('email');if(credential){credential.type=signup?'email':'text';credential.inputMode='email';credential.autocomplete=signup?'email':'username';credential.placeholder=signup?'tu@correo.com':'Ej. brandon';}
  if($('credentialLabel'))$('credentialLabel').textContent=signup?'Correo de la invitación':'Usuario, teléfono o correo';
  $('password')?.setAttribute('autocomplete',signup?'new-password':'current-password');
  setMessage();$('resendConfirmation')?.classList.add('hidden');
}

/* Mostrar / ocultar la contraseña en la entrada. En el celular, con los
   dedos, un error de dedo en la contraseña es lo que más frena entrar. */
document.addEventListener('click',e=>{
  const b=e.target.closest?.('.tc-ver');if(!b)return;
  const input=document.getElementById(b.dataset.ver);if(!input)return;
  const ver=input.type==='password';
  input.type=ver?'text':'password';
  b.textContent=ver?'Ocultar':'Mostrar';
  b.setAttribute('aria-label',ver?'Ocultar contraseña':'Mostrar contraseña');
  input.focus();
});
function installAuthExtras(){
  const form=$('authForm');if(!form||document.getElementById('forgotPassword'))return;
  const button=document.createElement('button');
  button.id='forgotPassword';button.type='button';button.className='auth-link-button';button.textContent='Olvidé mi contraseña';
  form.after(button);
  button.addEventListener('click',async()=>{
    const credential=$('email')?.value.trim();
    if(!credential){setMessage(document.documentElement.dataset.plataforma==='1'?'Escribe primero tu correo.':'Escribe primero tu usuario o correo.');$('email')?.focus();return;}
    if(!credential.includes('@')){setMessage(document.documentElement.dataset.plataforma==='1'?'Escribe tu correo. Si entras con usuario o teléfono, pide al administrador de tu club una contraseña temporal nueva.':'Pide a Presidencia una contraseña temporal nueva para tu usuario.');return;}
    button.disabled=true;
    try{
      const {error}=await supabase.auth.resetPasswordForEmail(credential.toLowerCase(),{redirectTo:`${location.origin}/?recovery=1`});
      if(error)throw error;setMessage('Te enviamos un correo para cambiar tu contraseña.','success');
    }catch(error){setMessage(friendlyError(error));}
    finally{button.disabled=false;}
  });
}

async function handleAuthSubmit(event){
  event.preventDefault();setMessage();
  const emailInput=$('email'),passwordInput=$('password'),displayName=$('displayName')?.value.trim();
  const credential=emailInput?.value.trim(),password=passwordInput?.value||'';let email=credencialACorreo(credential);
  if(!credential){setMessage(authMode==='signup'?'Escribe el correo de la invitación.':'Escribe tu usuario, teléfono o correo.');emailInput?.focus();return;}
  if(authMode==='signup'&&!credential.includes('@')){setMessage('Para aceptar una invitación escribe el correo completo.');emailInput?.focus();return;}
  if(password.length<8){setMessage('La contraseña debe tener al menos 8 caracteres.');passwordInput?.focus();return;}
  const btn=$('authSubmit');btn.disabled=true;btn.textContent=authMode==='signup'?'Creando cuenta…':'Entrando…';
  try{
    if(authMode==='signup'){
      const {data,error}=await supabase.auth.signUp({
        email,password,
        options:{data:{display_name:displayName||email.split('@')[0]},emailRedirectTo:`${location.origin}/`}
      });
      if(error)throw error;
      if(!data.session){setMessage('Cuenta creada. Revisa tu correo y confirma el acceso.','success');$('resendConfirmation')?.classList.remove('hidden');return;}
    }else{
      // Con el teléfono (h109): el servidor da el correo de la cuenta sólo si la
      // contraseña es correcta; si no, se intenta como usuario y sale el mensaje
      // de siempre, sin decir si ese número tiene cuenta.
      if(esTelefono(credential)){try{const {data}=await supabase.rpc('v2_public_staff_login',{identificador:credential,contrasena:password});if(data?.login)email=data.login;}catch(_){}}
      const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;
    }
    await loadAuthenticatedApp();
  }catch(error){
    // Un rechazo de credenciales sobre un usuario a secas casi nunca es la
    // contrasena: es que esa cuenta usa un correo real y lo que viajo fue
    // usuario@staff.tanneros.invalid. Decir "contrasena incorrecta" manda a la
    // persona a resetear algo que nunca estuvo mal.
    const esCredencialRechazada=/invalid login credentials/i.test(String(error?.message||error||''));
    const message=esCredencialRechazada?mensajeDeCredencialRechazada(credential):friendlyError(error);
    setMessage(message);
    if(/confirma tu correo/i.test(message))$('resendConfirmation')?.classList.remove('hidden');
  }finally{btn.disabled=false;btn.textContent=authMode==='signup'?'Crear cuenta':'Entrar';}
}

async function resendConfirmation(){
  const email=$('email')?.value.trim();if(!email||!email.includes('@')){setMessage('Escribe primero el correo completo de la invitación.');return;}
  const btn=$('resendConfirmation');btn.disabled=true;
  try{
    const {error}=await supabase.auth.resend({type:'signup',email,options:{emailRedirectTo:`${location.origin}/`}});
    if(error)throw error;setMessage(`Listo. Enviamos un nuevo correo a ${email}.`,'success');
  }catch(error){setMessage(friendlyError(error));}
  finally{btn.disabled=false;}
}

async function renderRecovery(){
  const card=document.querySelector('.auth-card');if(!card)return;
  showView('authView');
  card.innerHTML=`<div class="preview-pill">Recuperar acceso</div><h2>Nueva contraseña</h2><p class="muted">Elige una contraseña nueva para volver ${document.documentElement.dataset.plataforma==='1'?'a tu club':'al vestidor'}.</p><form id="recoveryForm"><label>Nueva contraseña<input id="newPassword" type="password" minlength="8" autocomplete="new-password" required></label><label>Confirmar contraseña<input id="confirmPassword" type="password" minlength="8" autocomplete="new-password" required></label><button id="savePassword" class="primary" type="submit">Guardar contraseña</button></form><div id="authMessage" class="message hidden"></div>`;
  $('recoveryForm')?.addEventListener('submit',async event=>{
    event.preventDefault();const a=$('newPassword').value,b=$('confirmPassword').value;
    if(a.length<8){setMessage('La contraseña debe tener al menos 8 caracteres.');return;}
    if(a!==b){setMessage('Las contraseñas no coinciden.');return;}
    const btn=$('savePassword');btn.disabled=true;
    try{
      const {data:{session}}=await supabase.auth.getSession();if(!session)throw new Error('El enlace de recuperación venció. Solicita uno nuevo.');
      const {error}=await supabase.auth.updateUser({password:a});if(error)throw error;
      setMessage('Contraseña actualizada. Entrando…','success');setTimeout(()=>location.replace('/'),700);
    }catch(error){setMessage(friendlyError(error));btn.disabled=false;}
  });
}

async function handleForcedPassword(event){
  event.preventDefault();const password=$('forceNewPassword')?.value||'',confirmPassword=$('forceConfirmPassword')?.value||'',message=$('forcePasswordMessage'),button=$('forcePasswordSubmit');
  const show=(text,type='error')=>{message.textContent=text;message.dataset.type=type;message.classList.toggle('hidden',!text);};
  show();if(password.length<10){show('Usa al menos 10 caracteres.');return;}if(password!==confirmPassword){show('Las contraseñas no coinciden.');return;}
  button.disabled=true;button.textContent='Guardando…';
  try{
    const {error:updateError}=await supabase.auth.updateUser({password});if(updateError)throw updateError;
    const {data,error}=await supabase.functions.invoke('staff-access',{body:{action:'complete_password_change'}});if(error)throw error;if(data?.error)throw new Error(data.error);
    await supabase.auth.refreshSession();$('forcePasswordForm').reset();show('Contraseña actualizada. Entrando…','success');ctx=null;setTimeout(()=>loadAuthenticatedApp().catch(console.error),350);
  }catch(error){show(friendlyError(error));button.disabled=false;button.textContent='Guardar y entrar';}
}

function wireAuth(){
  if(document.documentElement.dataset.tosAuthWired==='1')return;
  document.documentElement.dataset.tosAuthWired='1';
  $('signInTab')?.addEventListener('click',()=>switchAuthMode('signin'));
  $('signUpTab')?.addEventListener('click',()=>switchAuthMode('signup'));
  $('authForm')?.addEventListener('submit',handleAuthSubmit);
  $('resendConfirmation')?.addEventListener('click',resendConfirmation);
  $('refreshAccess')?.addEventListener('click',()=>loadAuthenticatedApp());
  $('pendingSignOut')?.addEventListener('click',async()=>{await clearPhotoCache();await supabase.auth.signOut();location.href='/';});
  $('forcePasswordForm')?.addEventListener('submit',handleForcedPassword);
  installAuthExtras();
}

async function retireLegacyCaches(){
  try{
    if(!('serviceWorker' in navigator))return;
    const currentSwUrl=new URL('/sw.js',location.origin).href;
    const registrations=await navigator.serviceWorker.getRegistrations();
    // Solo tira service workers de otro script (prototipos viejos). El cache
    // de la versión vigente lo poda sw.js mismo en su evento 'activate' — si
    // lo borráramos aquí también, se pierde justo después de escribirse en
    // cada carga y el fallback offline nunca llega a tener nada que servir.
    await Promise.all(registrations
      .filter(r=>(r.active||r.installing||r.waiting)?.scriptURL!==currentSwUrl)
      .map(r=>r.unregister()));
    await navigator.serviceWorker.register('/sw.js').catch(()=>{});
  }catch(error){console.warn('Legacy cache cleanup',error);}
}

function resetHomeState(){
  state.players=[];state.prospects=[];state.calendar=[];state.orders=[];state.executive=null;state.actionCenter=null;state.rx=null;state.deportivo=null;
}

function renderImmediateHome(){
  const profile=roleProfiles[ctx?.role]||roleProfiles.Presidencia;
  $('welcomeTitle').textContent=`Bienvenido al vestidor, ${firstName()}`;
  $('welcomeSubtitle').textContent=profile.subtitle;
  renderQuickActions();
  $('homeKpis').innerHTML='<article class="tos-kpi"><span>Conexión</span><strong>Lista</strong><small>Cargando indicadores del club…</small></article>';
  $('attentionList').innerHTML='<article class="tos-alert good"><span class="tos-alert-tag">TannerOS</span><b>Operación disponible</b><small>Los indicadores se actualizan en segundo plano sin bloquear tu trabajo.</small></article>';
  $('agendaList').innerHTML='<div class="tos-empty">Cargando agenda…</div>';
  // Si antes entró un profesor en esta misma pestaña, el panel quedó con su
  // nombre. Se devuelve al del club.
  const tituloAgenda=$('agendaList')?.closest('.tos-panel')?.querySelector('h2');
  if(tituloAgenda)tituloAgenda.textContent='Hoy y esta semana';
  $('roleFocusBody').innerHTML='<div class="tos-empty">Preparando inteligencia del club…</div>';
  setShellHealth({state:'ok',label:'Conectando datos'});
}

// Inicio del profesor de academia. Mismo patrón que el de Taquilla: en lugar de
// enseñarle el tablero del club con casi todo apagado, se le arma su pantalla.
// Nada de dinero: v2_coach_home no devuelve un solo campo financiero.
async function renderAcademiaHome(){
  const hora=new Date().getHours();
  $('welcomeTitle').textContent=`${hora<12?'Buenos días':hora<19?'Buenas tardes':'Buenas noches'}, ${firstName()}`;
  $('welcomeSubtitle').textContent='Tu grupo y el entrenamiento de hoy.';
  ['attentionPanel','roleFocusPanel','cashPanel'].forEach(id=>$(id)?.classList.add('hidden'));
  $('homeKpis').innerHTML='';
  $('quickActions').innerHTML='<a class="tos-quick-action primary" href="/mi-academia/?lista=hoy">Pasar lista</a>';
  $('agendaList').innerHTML='<div class="tos-empty">Cargando tu grupo…</div>';

  // El panel de agenda cambia de nombre: aquí no va la semana del club, va lo
  // suyo — el próximo entrenamiento y los cumpleaños de sus jugadores.
  const tituloAgenda=$('agendaList')?.closest('.tos-panel')?.querySelector('h2');
  if(tituloAgenda)tituloAgenda.textContent='Lo que viene en tu grupo';

  let d=null;
  try{d=await rpc('v2_coach_home',{organization_id:ctx.organization_id});}
  catch(error){
    $('agendaList').innerHTML='<div class="tos-empty">No pudimos cargar tu grupo en este momento.</div>';
    setShellHealth({state:'attention',label:'Datos parciales'});return;
  }
  if(!d?.academy){
    $('agendaList').innerHTML='<div class="tos-empty">Todavía no tienes un grupo asignado. Pídele a Presidencia que te asigne uno.</div>';
    setShellHealth({state:'ok',label:'Sin grupo asignado'});return;
  }

  const fecha=new Intl.DateTimeFormat('es-MX',{weekday:'long',day:'numeric',month:'long'});
  const reloj=new Intl.DateTimeFormat('es-MX',{hour:'numeric',minute:'2-digit'});
  const dia=new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short'});
  const mayus=t=>t?t[0].toUpperCase()+t.slice(1):'';
  // Mismo lenguaje que en su pantalla: "Hoy", "Mañana", y ya después la fecha.
  const cuando=v=>{const h=new Date();h.setHours(0,0,0,0);const x=new Date(v);x.setHours(0,0,0,0);
    const dif=Math.round((x-h)/86400000);
    return dif===0?'Hoy':dif===1?'Mañana':mayus(fecha.format(new Date(v)));};
  const jugadores=(d.players||[]).length;
  const prox=d.nextSession;

  $('welcomeSubtitle').textContent=`${d.academy.type==='goalkeeper'?'Porteros':d.academy.name} · ${jugadores} en tu grupo`;
  $('homeKpis').innerHTML=
    `<article class="tos-kpi"><span>Jugadores</span><strong>${jugadores}</strong><small>En tu grupo</small></article>`+
    `<article class="tos-kpi${d.pendingEvaluations>0?' attention':''}"><span>Por evaluar</span><strong>${d.pendingEvaluations||0}</strong><small>De tu grupo</small></article>`+
    `<article class="tos-kpi"><span>Cumpleaños</span><strong>${(d.birthdays||[]).length}</strong><small>Próximos 30 días</small></article>`;

  // La acción que el profe repite todos los días va primero y en grande.
  const acciones=[];
  acciones.push('<a class="tos-quick-action primary" href="/mi-academia/?lista=hoy">Pasar lista de hoy</a>');
  acciones.push('<a class="tos-quick-action" href="/nuevo/">Llegó un niño nuevo</a>');
  acciones.push('<a class="tos-quick-action" href="/mi-academia/">Mis jugadores</a>');
  acciones.push('<a class="tos-quick-action" href="/mi-academia/">Evaluaciones</a>');
  $('quickActions').innerHTML=acciones.join('');

  // Mismo renglón que usa el resto de TannerOS (.tos-list-row), no uno inventado.
  const agenda=[];
  if(prox)agenda.push(`<a class="tos-list-row" href="/mi-academia/"><div>`+
    `<strong>${escHome(cuando(prox.startsAt))} · entrenamiento</strong>`+
    `<span>${escHome(reloj.format(new Date(prox.startsAt)))}${prox.location?` · ${escHome(prox.location)}`:''}</span>`+
    `</div><b>›</b></a>`);
  (d.birthdays||[]).slice(0,3).forEach(b=>agenda.push(
    `<div class="tos-list-row"><div><strong>${escHome(b.name)} cumple ${escHome(String(b.turns))}</strong>`+
    `<span>${escHome(dia.format(new Date(`${b.day}T12:00:00`)))}</span></div><b class="tos-cumple" title="Cumpleaños"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21h16"/><path d="M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7"/><path d="M5 16c2 1.5 4 1.5 7 0s5-1.5 7 0"/><path d="M12 12V8"/><path d="M12 5.5c.8-.8.8-1.7 0-2.5-.8.8-.8 1.7 0 2.5Z"/></svg></b></div>`));
  $('agendaList').innerHTML=agenda.join('')||'<div class="tos-empty">Nada pendiente por ahora.</div>';

  setShellHealth(d.pendingEvaluations>0
    ? {state:'attention',label:`${d.pendingEvaluations} por evaluar`}
    : {state:'ok',label:'Al día'});
}
const escHome=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function renderTaquillaHome(){
  $('welcomeTitle').textContent=`Bienvenido al vestidor, ${firstName()}`;
  $('welcomeSubtitle').textContent='Cobra, paga y revisa pedidos y calendario.';
  $('attentionPanel')?.classList.add('hidden');
  $('roleFocusPanel')?.classList.add('hidden');
  $('agendaList')?.closest('.tos-panel')?.classList.add('hidden');
  $('cashPanel')?.classList.remove('hidden');
  $('cashActions').innerHTML=`${can('taquilla',true)?'<a class="tos-action-big collect" href="/taquilla/?action=cobrar">COBRAR</a><a class="tos-action-big pay" href="/taquilla/?action=pagar">PAGAR</a>':''}`;
  const links=[];
  if(can('tienda'))links.push('<a class="tos-quick-action primary" href="/pedidos/">Tienda</a>');
  if(can('calendario'))links.push('<a class="tos-quick-action primary" href="/calendario/">Calendario</a>');
  if(can('cursosVerano'))links.push('<a class="tos-quick-action" href="/operacion/programas/">Programas vigentes</a>');
  $('quickActions').innerHTML=links.join('')||'<div class="tos-empty">Sin accesos disponibles para tu rol.</div>';
  setShellHealth({state:'ok',label:'Listo para cobrar'});
  // Un solo número operativo: efectivo del día para entregar al cierre. Nada de saldos, nada de historial.
  const kpis=$('homeKpis');
  if(kpis&&can('taquilla')){
    kpis.style.gridTemplateColumns='minmax(0,320px)';
    kpis.classList.remove('hidden');
    kpis.innerHTML=kpi('Efectivo de hoy','Calculando…','Para entregar al cierre de caja');
    try{
      const snap=await rpcSafe('v2_cashier_snapshot',{organization_id:ctx.organization_id},null);
      const net=Number(snap?.cashTodayNet||0);
      kpis.innerHTML=kpi('Efectivo de hoy',money.format(net),'Para entregar al cierre de caja · solo efectivo',net>0?'good':'');
    }catch(error){kpis.innerHTML=kpi('Efectivo de hoy','—','No se pudo calcular. Abre Taquilla para ver el detalle.');}
  }else if(kpis){
    kpis.innerHTML='';kpis.classList.add('hidden');
  }
}

async function loadAuthenticatedApp(){
  if(bootPromise)return bootPromise;
  bootPromise=(async()=>{
    const {data:{user}}=await supabase.auth.getUser();
    if(!user){ctx=null;navigation=[];showView('authView');document.body.classList.remove('tos-body');installAuthExtras();return;}
    if(user.app_metadata?.must_change_password){showView('forcePasswordView');document.body.classList.remove('tos-body');return;}
    const rows=await rpc('v2_my_context');
    if(!rows?.length){
      // Creó su cuenta en /crear/ y confirmó su correo: termina de crear su club.
      if(user.user_metadata?.pendingClub?.slug){location.replace('/crear/?listo=1');return;}
      $('pendingText').textContent=`La cuenta ${user.email||'actual'} ya existe. Falta vincularla a un club.`;
      showView('pendingView');document.body.classList.remove('tos-body');return;
    }
    ctx=rows[0];navigation=recortaAlPaquete(ctx,await rpc('v2_my_navigation',{organization_id:ctx.organization_id}));resetHomeState();
    // Inicio no pasa por branding-auto: aquí se instala cómo le dice el club a sus jugadores.
    rpc('v2_branding',{organization_id:ctx.organization_id}).then(b=>{instalaDelClub(b);pintaMarca(b);}).catch(()=>{});
    showView('appView');document.body.classList.add('tos-body');
    renderShell({ctx,navigation,active:'inicio',title:'Inicio'});
    pintaMarcaGuardada();
    iniciarUsoStaff({role:ctx.role,isOwner:ctx.is_owner,modulo:'inicio',organizationId:ctx.organization_id,rpc});
    renderCumpleStrip().catch(error=>console.warn('cumpleaños',error));
    // Mi semana y el tablero del equipo (h65, 08/11/2026). Si no aplica, no sale.
    pintaPretemporada({rpc,ctx}).catch(()=>{});if(esDeLaCasa(ctx))pintaCadena({rpc,ctx});pintaHoyEntrenas({rpc,ctx,puede:can('formacion')&&!can('formacion_direccion',true)}).catch(()=>{});pintaVienen({supabase,rpc,ctx,puedeFichajes:can('prospectos')}).catch(()=>{});pintaMiSemana({rpc,ctx});pintaEquipo({rpc,ctx});pintaActivarAvisos();
    if(ctx.role==='Taquilla'){renderTaquillaHome().catch(error=>console.error('Taquilla home',error));}
    else if(ctx.role==='Academia'){renderAcademiaHome().catch(error=>console.error('Academia home',error));}
    else{
      renderImmediateHome();
      const generation=++loadGeneration;
      loadHomeData(generation).catch(error=>{console.error('TannerOS home data',error);setShellHealth({state:'attention',label:'Datos parciales'});});
    }
  })().finally(()=>{bootPromise=null;});
  return bootPromise;
}

/* Cada panel se pinta con lo suyo (26/12/2026). Antes los tres esperaban a la
   consulta más lenta de todas: si una tardaba 4 s, el Inicio entero tardaba 4 s.
   Ahora cada quien espera sólo sus fuentes. "Hoy te toca" sí espera a todas las
   que cuentan pendientes, para no decir "Todo en orden" antes de tiempo. */
async function loadHomeData(generation){
  const org=ctx.organization_id,now=new Date().toISOString(),week=isoDaysFromNow(7),fuentes={};
  const vigente=()=>generation===loadGeneration;
  const pide=(nombre,params,vacio,guarda)=>fuentes[nombre]=rpcSafe(nombre,params,vacio).then(v=>{if(vigente())guarda(v);});
  // Un panel que falla no se lleva a los demás.
  const cuando=(nombres,pinta)=>Promise.allSettled(nombres.map(n=>fuentes[n])).then(()=>{if(vigente())try{pinta();}catch(error){console.error('Inicio',error);}});
  pide('v2_executive_insights',{organization_id:org},null,v=>state.executive=v&&typeof v==='object'?v:null);
  pide('v2_action_center',{organization_id:org},{items:[],summary:{}},v=>state.actionCenter=v&&typeof v==='object'?v:{items:[],summary:{}});
  if(can('jugadores'))pide('v2_players',{organization_id:org,status_filter:'active'},[],v=>state.players=Array.isArray(v)?v:[]);
  // Radiografía del club (h105): asistencia por semana, altas y bajas, staff y fichajes.
  if(can('jugadores'))pide('v2_schools',{organization_id:org},null,v=>state.escuelas=Array.isArray(v)?v:null);
  if(can('jugadores'))pide('v2_club_radiografia',{organization_id:org},null,v=>state.rx=v&&typeof v==='object'?v:null);
  if(can('calendario'))pide('v2_calendar',{organization_id:org,from_at:now,to_at:week},[],v=>state.calendar=Array.isArray(v)?v:[]);
  // Cambios por revisar (22/10/2026): lo que se corrigió con motivo (h32) le
  // aparece a Presidencia aquí, para no tener que ir a buscar la bitácora.
  state.cambios=0;
  if(ctx.is_owner||ctx.role==='Presidencia')pide('v2_change_log',{organization_id:org,pending_only:true},null,v=>state.cambios=Number(v?.pending||0));
  // Reporte del mes a las marcas (25/10/2026): del 1 al 7, a quien lleva
  // Patrocinios, con cuántas marcas activas hay. El reporte con fotos ayuda a renovar.
  state.reporteMarcas=0;
  if(can('patrocinadores',true)&&new Date().getDate()<=7)pide('v2_sponsors',{organization_id:org},[],v=>state.reporteMarcas=(Array.isArray(v)?v:[]).filter(x=>(x.stage||x.status)==='active').length);
  // Descuentos por autorizar (h44): cotizaciones de Patrocinios arriba del
  // tope (10%) esperan a Presidencia; sin su sí no se pueden enviar.
  state.descuentos=0;
  if((ctx.is_owner||ctx.role==='Presidencia')&&can('patrocinadores'))pide('v2_sponsor_quotes',{organization_id:org},null,v=>state.descuentos=(Array.isArray(v?.quotes)?v.quotes:[]).filter(q=>q.approvalStatus==='pending'&&q.status!=='accepted').length);
  // Ideas a mi cargo (25/10/2026): las vencidas, las que vencen en 3 días y
  // las que alguien más me asignó y no he abierto en el tablero.
  // Pendientes de tus profes (h124, 14/12/2026): Presidencia y quien dirige Formación.
  state.deportivo=null;
  if(ctx.is_owner||ctx.role==='Presidencia'||can('formacion_direccion',true))pide('v2_sports_pending',{organization_id:org},null,v=>state.deportivo=v&&typeof v==='object'?v:null);
  state.ideas=null;
  if(ctx.role!=='Tanner')pide('v2_ideas',{organization_id:org},null,v=>{
    if(!v?.me)return;let vistas=[];try{vistas=JSON.parse(localStorage.getItem(claveVistas(v.me))||'[]');}catch{vistas=[];}
    const d=new Date(),hoy=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    state.ideas=avisosDeIdeas(v.ideas,v.me,hoy,vistas);});
  const numeros=cuando(['v2_players','v2_executive_insights','v2_club_radiografia','v2_schools'],()=>{renderRadiografia();renderKpis();renderRoleFocus();renderSearch();});
  const agenda=cuando(['v2_calendar'],renderAgenda);
  let hoyListo=false;
  const hoy=cuando(['v2_action_center','v2_change_log','v2_sponsors','v2_sponsor_quotes','v2_sports_pending','v2_ideas'],()=>{renderAttention();hoyListo=true;});
  // El anillo de Cobranza sale del resumen: si llegó después, se repinta, salvo
  // que ya hayan abierto "Ver los otros" (no se les cierra bajo el dedo).
  const anillo=cuando(['v2_executive_insights'],()=>{
    if(hoyListo&&state.executive?.billing&&!$('attentionList').dataset.abierta)renderAttention();
  });
  // Lo pesado que no se ve al abrir va al final: Fichajes alimenta el buscador;
  // Pedidos sólo hace falta si el resumen no trajo con qué llenar el foco.
  await Promise.allSettled([fuentes.v2_players,agenda]);
  if(!vigente())return;
  if(can('prospectos')||can('scouting'))pide('v2_prospects',{organization_id:org,status_filter:null},[],v=>state.prospects=Array.isArray(v)?v:[]);
  const buscador=cuando(['v2_prospects'],renderSearch);
  await numeros;
  if(!vigente())return;
  const sinCifras=state.executive?.attendance?.rate30d==null&&!state.executive?.acquisition;
  if(sinCifras&&state.executive?.commerce?.orders30d==null&&can('tienda'))pide('v2_orders',{organization_id:org,status_filter:null},[],v=>state.orders=Array.isArray(v)?v:[]);
  if(sinCifras)await cuando(['v2_prospects','v2_orders'],renderRoleFocus);
  await Promise.allSettled([hoy,anillo,buscador]);
}

function kpi(label,value,sub='',className='',progress=null){
  const meter=progress==null?'':`<div class="tos-kpi-meter"><i style="--v:${Math.max(0,Math.min(100,Number(progress)||0))}%"></i></div>`;
  return `<article class="tos-kpi ${className}"><span>${esc(label)}</span><strong>${esc(value)}</strong>${sub?`<small>${esc(sub)}</small>`:''}${meter}</article>`;
}
// Porcentaje sin precisión falsa: 73.0 se muestra "73%", 45.8 sí "45.8%".
// Antes convivían "21%", "73.0%" y "45.8%" en la misma fila.
function pct(value){return `${Number(value||0).toFixed(1).replace(/\.0$/,'')}%`;}
function mini(label,value,sub=''){
  return `<div class="tos-mini-stat"><strong>${esc(value)}</strong><span>${esc(label)}</span>${sub?`<small>${esc(sub)}</small>`:''}</div>`;
}

function renderKpis(){
  const cards=[],executive=state.executive||{},billing=executive.billing,acquisition=executive.acquisition,attendance=executive.attendance,commerce=executive.commerce;
  if(executive.players||can('jugadores')){const alta=Number(executive.players?.joined30d||0);cards.push(kpi('Plantilla',executive.players?.active??state.players.length,alta>0?`Activos · +${alta} este mes`:'Tanners activos'));}
  if(attendance?.rate30d!=null){const r=Number(attendance.rate30d);cards.push(kpi('Asistencia 30 días',pct(r),`${attendance.attended30d||0}/${attendance.records30d||0} registros`,r>=85?'good':'',r));}
  if(acquisition)cards.push(kpi('Fichajes concretados',pct(acquisition.conversionRate),`${acquisition.converted||0}/${acquisition.total||0} convertidos`,'',Number(acquisition.conversionRate||0)));
  $('homeKpis').classList.toggle('hidden',conRadiografia());
  $('homeKpis').innerHTML=(cards.length?cards.slice(0,4):[kpi('TannerOS','Listo','Usa los accesos para trabajar')]).join('');
}

function accesosDelRol(){
  const cobraGrande=can('taquilla',true)||can('cobranza',true);
  const puede=moduleLinks.filter(item=>canAny(item.codes,item.write===true)&&!(cobraGrande&&item.label==='Cobrar'));
  const orden=ACCESOS_POR_ROL[ctx?.is_owner?'Presidencia':ctx?.role];
  const elegidos=orden?orden.map(l=>puede.find(x=>x.label===l)).filter(Boolean):[];
  // Si al rol le faltan permisos de su lista, se completa con lo que sí abre.
  for(const x of [...puede].sort((a,b)=>(b.primary?1:0)-(a.primary?1:0)))if(elegidos.length<MAX_ACCESOS&&!elegidos.includes(x))elegidos.push(x);
  return elegidos.slice(0,MAX_ACCESOS);
}
/* Tu vestidor (14/12/2026). Presidencia: "esos 3 botones como de acceso
   rápido... eso es un sistema muy de software... que se vean chidos". Cada
   rol ve tarjetas grandes con icono, color y para qué sirven; Presidencia no
   ve accesos ni caja rápida: su Inicio es el club, no atajos. */
const ICONOS_VESTIDOR={
  lista:'<path d="M9 4h6v3H9zM7 5.5H5V21h14V5.5h-2"/><path d="m9 13 2 2 4-4"/>',
  pizarra:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M7 9l3 3 4-4 3 3"/>',
  banco:'<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="19" cy="18" r="2"/>',
  balon:'<circle cx="12" cy="12" r="9"/><path d="m12 7 3 2-1 4h-4l-1-4 3-2Z"/>',
  gente:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.7-3.4 3.3-5.5 6.5-5.5s5.8 2.1 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.9.8 3.1 2.6 3.5 5.2"/>',
  radar:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12 18 6"/>',
  estrella:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>',
  calendario:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  caja:'<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4V7ZM4 7l11-3v3M16 13h1"/>',
  bolsa:'<path d="M5 8h14l-1 12H6L5 8ZM9 8V6a3 3 0 0 1 6 0v2"/>',
  flecha:'<path d="M5 12h14M13 6l6 6-6 6"/>'
};
const VESTIDOR_POR_ROL={
  Formadores:[
    {label:'Pasar lista',sub:'Tu entrenamiento de hoy',href:'/asistencia/',codes:['asistencia'],icono:'lista',tono:'oro'},
    {label:'Mis entrenamientos',sub:'Tu semana y tu sesión',href:'/formacion/',codes:['formacion'],icono:'pizarra',tono:'petroleo'},
    {label:'Banco de tareas',sub:'Jugadas listas para usar',href:'/formacion/?tab=banco',codes:['formacion'],icono:'banco',tono:'teal'},
    {label:'Partidos',sub:'Registra resultados y goles',href:'/partidos/',codes:['callups','convocatoria'],icono:'balon',tono:'claro'},
    {label:'Jugadores',sub:'Las fichas de tus Tanners',href:'/jugadores/',codes:['jugadores'],icono:'gente',tono:'claro'}],
  'Dirección deportiva':[
    {label:'Planear la semana',sub:'Retos y planes de cada categoría',href:'/formacion/',codes:['formacion_direccion'],icono:'pizarra',tono:'oro'},
    {label:'Banco de tareas',sub:'Las jugadas del club',href:'/formacion/?tab=banco',codes:['formacion'],icono:'banco',tono:'petroleo'},
    {label:'Asistencia',sub:'Listas de todos los profes',href:'/asistencia/',codes:['asistencia'],icono:'lista',tono:'teal'},
    {label:'Partidos',sub:'Resultados y convocatorias',href:'/partidos/',codes:['callups','convocatoria'],icono:'balon',tono:'claro'}],
  Scouting:[
    {label:'Abrir visoría',sub:'Programa la próxima prueba',href:'/visorias/',codes:['scouting'],icono:'estrella',tono:'oro'},
    {label:'Scouting',sub:'Evalúa a los que vienen',href:'/scouting/',codes:['scouting'],icono:'radar',tono:'petroleo'},
    {label:'Fichajes',sub:'Los registrados y su seguimiento',href:'/prospectos/',codes:['prospectos'],icono:'gente',tono:'teal'},
    {label:'Calendario',sub:'Próximos llamados',href:'/calendario/',codes:['calendario'],icono:'calendario',tono:'claro'}]
};
const ICONO_POR_ACCESO={Asistencia:'lista',Jugadores:'gente',Partidos:'balon',Formación:'pizarra',Taquilla:'caja',Cobrar:'caja',Métricas:'radar',Tienda:'bolsa',Catálogo:'bolsa',Fichajes:'gente',Scouting:'radar',Calendario:'calendario',Contabilidad:'caja',Marketing:'estrella',Utilería:'bolsa',Academias:'gente',Programas:'estrella'};
const TONOS_VESTIDOR=['oro','petroleo','teal','claro'];
const esPresidencia=()=>Boolean(ctx?.is_owner||ctx?.role==='Presidencia');
function tarjetasDelVestidor(){
  const propias=VESTIDOR_POR_ROL[ctx?.role];
  if(propias)return propias.filter(t=>canAny(t.codes)).slice(0,MAX_ACCESOS);
  return accesosDelRol().map((item,i)=>({label:item.label,sub:'',href:item.href,icono:ICONO_POR_ACCESO[item.label]||'flecha',tono:TONOS_VESTIDOR[Math.min(i,3)]}));
}
function renderQuickActions(){
  const grid=$('accesosGrid');
  if(esPresidencia()){grid?.classList.add('hidden');return;}
  grid?.classList.remove('hidden');
  const visible=tarjetasDelVestidor();
  $('quickActions').classList.add('vt-grid');
  $('quickActions').innerHTML=visible.map((t,i)=>`<a class="vt vt-${esc(t.tono)}" href="${esc(t.href)}" style="--i:${i}"><span class="vt-ic" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONOS_VESTIDOR[t.icono]||ICONOS_VESTIDOR.flecha}</svg></span><span class="vt-txt"><b class="vt-nombre">${esc(t.label)}</b>${t.sub?`<small>${esc(t.sub)}</small>`:''}</span></a>`).join('')||'<div class="tos-empty">No hay acciones disponibles para tu rol.</div>';
  const cashVisible=can('taquilla',true)||can('cobranza',true)||can('contabilidad',true);
  $('cashPanel').classList.toggle('hidden',!cashVisible);
  $('cashActions').innerHTML=`${(can('taquilla',true)||can('cobranza',true))?'<a class="tos-action-big collect" href="/taquilla/?action=cobrar">COBRAR</a>':''}${can('contabilidad',true)?'<a class="tos-action-big pay" href="/taquilla/?action=pagar">PAGAR</a>':''}`;
}

function actionAllowed(item){
  if(item?.code==='legacy_cutover')return false;
  const codes=actionModules[item?.module]||[];return !codes.length||codes.some(code=>can(code));
}
function actionHref(item){
  const href=String(item?.href||'').trim();
  if(href==='#profes')return href;
  if(href.startsWith('/')&&!href.startsWith('//'))return href;
  const fallbacks={billing_overdue:'/dinero/#cobrar',billing_review:'/dinero/#cobrar',players_review:'/jugadores/',prospects_overdue:'/prospectos/',prospects_unplanned:'/prospectos/',orders_ready:'/pedidos/',orders_payment_pending:'/pedidos/',sponsors_renewal_overdue:'/patrocinadores/',sponsors_renewal_soon:'/patrocinadores/',sponsors_followup_overdue:'/patrocinadores/',equipment_low:'/utileria/'};
  return fallbacks[item?.code]||'/';
}
function renderAttention(){
  // Lo de cobranza ya vive en Métricas > Cobranza (29/11/2026): aquí sólo lo que no es dinero.
  const todos=(Array.isArray(state.actionCenter?.items)?state.actionCenter.items:[]).filter(actionAllowed);
  const deDinero=todos.filter(x=>/^billing/.test(String(x?.code||''))).length;
  const items=todos.filter(x=>!/^billing/.test(String(x?.code||'')));
  const ideas=state.ideas,cuales=l=>l.slice(0,2).map(i=>i.title).join(', ')+(l.length>2?'…':'');
  if(ideas?.pronto.length)items.unshift({code:'ideas_soon',priority:'info',title:ideas.pronto.length===1?'Una idea tuya vence pronto':'Ideas tuyas que vencen pronto',count:ideas.pronto.length,detail:cuales(ideas.pronto),href:'/ideas/?mias=1'});
  if(ideas?.nuevas.length)items.unshift({code:'ideas_new',priority:'attention',title:ideas.nuevas.length===1?'Te asignaron una idea':'Te asignaron ideas',count:ideas.nuevas.length,detail:cuales(ideas.nuevas),href:'/ideas/?mias=1'});
  if(ideas?.vencidas.length)items.unshift({code:'ideas_overdue',priority:'attention',title:ideas.vencidas.length===1?'Una idea tuya ya venció':'Ideas tuyas vencidas',count:ideas.vencidas.length,detail:cuales(ideas.vencidas),href:'/ideas/?mias=1'});
  if(state.descuentos>0)items.unshift({code:'quotes_approval',priority:'attention',title:state.descuentos===1?'Autoriza un descuento':`Autoriza ${state.descuentos} descuentos`,count:state.descuentos,detail:'Cotizaciones de patrocinio arriba del tope: sin tu sí no se pueden enviar',href:'/patrocinadores/?vista=cotizaciones'});
  if(state.reporteMarcas>0)items.unshift({code:'sponsor_report',priority:'attention',title:'Manda el reporte del mes a tus marcas',count:state.reporteMarcas,detail:'Abre cada marca y toca "Reporte para la marca": lo entregado, con fotos',href:'/patrocinadores/'});
  if(state.cambios>0)items.unshift({code:'changes_review',priority:'attention',title:state.cambios===1?'Un cambio por revisar':'Cambios por revisar',count:state.cambios,detail:'Correcciones en pedidos y cobros, con su motivo',href:'/cambios/'});
  // Lo deportivo va primero y con tarjeta propia (14/12/2026): caras de los
  // profes con su semáforo. Lo demás, en la lista de abajo.
  const profes=tarjetaProfes(state.deportivo);
  pintaCuenta(items.length+(tarjetaPide(state.deportivo)?1:0));
  if(!items.length){
    $('attentionList').classList.add('hoy');
    $('attentionList').innerHTML=profes+'<article class="tos-alert good hoy-vacio"><span class="hoy-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-10"/></svg></span><div><b>Todo en orden</b><small>No hay pendientes visibles para tus módulos.</small></div></article>';
    if(profes)$('attentionList').querySelector('.hoy-vacio b').textContent='Lo demás, en orden';
    setShellHealth({state:'ok',label:'Todo en orden'});return;
  }
  // Lo urgente primero, luego lo que pide atención y al final el seguimiento.
  const peso={critical:0,attention:1,info:2};
  items.sort((a,b)=>(peso[a.priority]??2)-(peso[b.priority]??2));
  /* 30/11/2026, Presidencia: "se ve culero eso de cobranza está en Métricas y
     esos botones así... mejóralos con gráficas y estilo Apple". Arriba una
     barra con cuántos son urgentes, de atención y de seguimiento; abajo una
     lista agrupada estilo iOS (icono por área, número a la derecha) y la
     cobranza como tarjeta con su anillo. */
  const fila=item=>{
    const priority=safePriorities.has(item.priority)?item.priority:'info';
    const n=Number(item.count||0);
    return `<a class="tos-action-alert ${priority}" href="${esc(actionHref(item))}"><span class="hoy-ic area-${areaPendiente(item.code)}" aria-hidden="true">${iconoPendiente(item.code)}</span><div><b>${esc(item.title||'Pendiente')}</b>${item.detail?`<small>${esc(item.detail)}</small>`:''}</div><span class="hoy-der">${n>1?`<strong>${n}</strong>`:''}<span class="sr-only">${priorityLabels[priority]}</span><svg class="hoy-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></span></a>`;
  };
  const cuenta={critical:0,attention:0,info:0};items.forEach(x=>{cuenta[safePriorities.has(x.priority)?x.priority:'info']++;});
  const resto=items.length-PENDIENTES_A_LA_VISTA;
  // Cobranza: ya no es una liga suelta; es una tarjeta con el % cobrado.
  let cobranza='';
  if(deDinero&&can('metricas')){
    const b=state.executive?.billing||{},rate=b.collection_rate!=null?Math.round(Number(b.collection_rate)):null;
    const avisos=todos.filter(x=>/^billing/.test(String(x?.code||''))),vencidos=avisos.reduce((t,x)=>t+Number(x.count||0),0);
    cobranza=`<a class="hoy-cobranza rx-a-metricas" href="/dinero/#cobrar">${rate==null?`<span class="hoy-ic area-dinero hoy-cob-ic" aria-hidden="true">${iconoPendiente('billing')}</span>`:`<span class="hoy-anillo" style="--p:${rate}"><b>${rate}%</b></span>`}<span class="hoy-cob-txt"><small>Cobranza</small><b>${rate==null?'Revisa la cobranza':rate+'% al corriente'}</b><em>${vencidos>0?`${vencidos} ${vencidos===1?'pendiente de cobro':'pendientes de cobro'} · `:''}Ver en Métricas</em></span><svg class="hoy-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a>`;
  }
  const lista=$('attentionList');
  lista.classList.add('hoy');
  lista.innerHTML=profes+`<div class="hoy-grupo">${items.slice(0,PENDIENTES_A_LA_VISTA).map(fila).join('')}`
    +(resto>0?`<button type="button" class="tos-ver-todos hoy-mas" data-ver-pendientes><span>Ver ${resto===1?'1 más':`los otros ${resto}`}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>`:'')+'</div>'+cobranza;
  delete lista.dataset.abierta;
  lista.querySelector('[data-ver-pendientes]')?.addEventListener('click',e=>{lista.dataset.abierta='1';e.currentTarget.outerHTML=items.slice(PENDIENTES_A_LA_VISTA).map(fila).join('');});
  requestAnimationFrame(()=>requestAnimationFrame(()=>lista.classList.add('hoy-entra')));
  const critical=cuenta.critical,attention=cuenta.attention;
  setShellHealth(critical?{state:'danger',label:`${critical} urgente${critical===1?'':'s'}`}:attention?{state:'attention',label:`${attention} por atender`}:{state:'ok',label:'Todo en orden'});
}
// El número de "Hoy te toca" va en un globito junto al título (14/12/2026):
// antes era un bloque con barra de un solo color que repetía la lista.
function pintaCuenta(n){
  const h=document.querySelector('#attentionPanel h2');if(!h)return;
  let c=h.querySelector('.hoy-cuenta');
  if(!n){c?.remove();return;}
  if(!c){c=document.createElement('span');c.className='hoy-cuenta';h.appendChild(c);}
  c.textContent=String(n);c.setAttribute('aria-label',`${n} ${n===1?'pendiente':'pendientes'}`);
}
// Un color por área: deporte, dinero, ideas, gente, pedidos.
function areaPendiente(code){
  const c=String(code||'');
  return /^(sports|players|equipment)/.test(c)?'deporte':/^(quotes|sponsor|billing)/.test(c)?'dinero':/^ideas/.test(c)?'ideas':/^prospects/.test(c)?'gente':/^orders/.test(c)?'pedidos':'general';
}
// Un icono por área, para reconocer el pendiente sin leer.
function iconoPendiente(code){
  const c=String(code||'');
  const d=/^ideas/.test(c)?'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3Z"/>'
    :/^changes/.test(c)?'<path d="M4 7h13l-3-3M20 17H7l3 3"/>'
    :/^prospects/.test(c)?'<circle cx="10" cy="8" r="4"/><path d="M3 20c.8-3.5 3.6-6 7-6s6.2 2.5 7 6M19 8v6M16 11h6"/>'
    :/^sponsors_renewal/.test(c)?'<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'
    :/^(sponsor|quotes)/.test(c)?'<path d="M3 7h18v12H3zM8 7V5h8v2M3 12h18"/>'
    :/^orders/.test(c)?'<path d="M5 8h14l-1 12H6L5 8ZM9 8V6a3 3 0 0 1 6 0v2"/>'
    :/^players/.test(c)?'<circle cx="12" cy="12" r="9"/><path d="m12 7 3 2-1 4h-4l-1-4 3-2Z"/>'
    :/^sports/.test(c)?'<path d="M9 3h6v3H9zM7 4.5H5V21h14V4.5h-2"/><path d="m9 13 2 2 4-4"/>'
    :/^billing/.test(c)?'<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4V7ZM4 7l11-3v3M16 13h1"/>'
    :/^equipment/.test(c)?'<path d="M4 8l8-4 8 4v8l-8 4-8-4V8ZM4 8l8 4 8-4M12 12v8"/>'
    :'<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2ZM10 21h4"/>';
  return `<svg viewBox="0 0 24 24">${d}</svg>`;
}

// La fila "Tus profes" abre su hoja en lugar de navegar.
document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[href="#profes"],.pp-hero [data-profe]');if(!a||!state.deportivo)return;
  e.preventDefault();abrePendientes({rpc,org:ctx?.organization_id,data:state.deportivo,alCambiar:()=>{},enProfe:a.dataset.profe??null});
});

function fmtDateTime(value){
  if(!value)return 'Sin fecha';const date=new Date(value);if(Number.isNaN(date.getTime()))return String(value);
  // "Hoy, 5:00 p.m." y "Mañana, ...": lo de hoy se reconoce sin leer la fecha.
  const dia=new Date(date);dia.setHours(0,0,0,0);const hoy=new Date();hoy.setHours(0,0,0,0);
  const dif=Math.round((dia-hoy)/86400000);
  if(dif===0||dif===1)return `${dif===0?'Hoy':'Mañana'}, ${new Intl.DateTimeFormat('es-MX',{hour:'numeric',minute:'2-digit'}).format(date)}`;
  return new Intl.DateTimeFormat('es-MX',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(date);
}
function renderAgenda(){
  const rows=[...state.calendar].sort((a,b)=>new Date(a.startsAt||a.starts_at)-new Date(b.startsAt||b.starts_at)).slice(0,6);
  $('calendarLink').classList.toggle('hidden',!can('calendario'));
  const tituloAgenda=$('agendaList')?.closest('.tos-panel')?.querySelector('h2');
  if(tituloAgenda&&ctx?.role==='Scouting')tituloAgenda.textContent='Próximos llamados';
  const esHoy=v=>{const d=new Date(v);return !Number.isNaN(d.getTime())&&d.toDateString()===new Date().toDateString();};
  $('agendaList').innerHTML=rows.length?rows.map(item=>`<a class="tos-list-row${esHoy(item.startsAt||item.starts_at)?' hoy':''}" href="/calendario/"><div><strong>${esc(item.title||'Actividad')}</strong><span>${esc(fmtDateTime(item.startsAt||item.starts_at))}${item.location?` · ${esc(item.location)}`:''}</span></div><b>›</b></a>`).join(''):'<div class="tos-empty">Sin eventos en los próximos 7 días.</div>';
}

function usefulSourceRows(){
  const rows=state.executive?.acquisition?.bySource||[];
  return rows.filter(row=>Number(row.total||0)>=3&&!/^(desconocido|sin atribuci[oó]n|otro)$/i.test(String(row.label||'').trim()));
}
function renderRoleFocus(){
  const profile=roleProfiles[ctx?.role]||roleProfiles.Presidencia,executive=state.executive||{};
  $('roleFocusTitle').textContent=profile.focus;
  const billing=executive.billing,acquisition=executive.acquisition,attendance=executive.attendance,commerce=executive.commerce,sponsors=executive.sponsors;
  const stats=[];
  if(attendance?.rate30d!=null)stats.push(mini('Asistencia',pct(attendance.rate30d),'últimos 30 días'));
  if(acquisition)stats.push(mini('Conversión',pct(acquisition.conversionRate),'fichajes'));
  if(!stats.length)stats.push(mini('Jugadores',executive.players?.active??state.players.length),mini('En fichaje',acquisition?.active??state.prospects.length),mini('Pedidos',commerce?.orders30d??state.orders.length));

  // Cada hallazgo es una fila propia: la cifra al frente para poder escanearla
  // y un destino al módulo donde se actúa. Antes se concatenaban con join(' ')
  // en un solo párrafo, así que había que leerlo completo para encontrar el dato.
  const insights=[];
  const plural=(n,one,many)=>Number(n)===1?one:many;
  if(false&&billing?.current_period_receivable>0)insights.push({icon:'wallet',tone:'danger',module:'cobranza',href:'/dinero/#cobrar',value:money.format(Number(billing.current_period_receivable)),label:`Pendiente del periodo · ${billing.pending_players||0} ${plural(billing.pending_players,'Tanner','Tanners')} con saldo activo`});
  if(acquisition?.unplanned>0)insights.push({icon:'target',tone:'attention',module:'prospectos',href:'/prospectos/',value:String(acquisition.unplanned),label:`${plural(acquisition.unplanned,'Prospecto nuevo','Prospectos nuevos')} sin próxima acción agendada`});
  if(acquisition?.topSource?.count>0)insights.push({icon:'spark',tone:'',module:'prospectos',href:'/prospectos/',value:String(acquisition.topSource.count),label:`${acquisition.topSource.label} es la fuente con más registros`});
  const best=usefulSourceRows().sort((a,b)=>Number(b.conversionRate||0)-Number(a.conversionRate||0))[0];
  if(best)insights.push({icon:'chart',tone:'good',module:'prospectos',href:'/prospectos/',value:pct(best.conversionRate),label:`${best.label} es la fuente que mejor convierte (${best.converted||0}/${best.total||0})`});
  if(attendance?.rate30d!=null)insights.push({icon:'check',tone:Number(attendance.rate30d)>=85?'good':'attention',module:'asistencia',href:'/asistencia/',value:pct(attendance.rate30d),label:'Asistencia registrada en los últimos 30 días'});
  if(commerce?.pendingPayment>0)insights.push({icon:'bag',tone:'attention',module:'tienda',href:'/pedidos/',value:String(commerce.pendingPayment),label:`${plural(commerce.pendingPayment,'Pedido','Pedidos')} con pago pendiente`});
  if(sponsors?.followupsOverdue>0)insights.push({icon:'briefcase',tone:'attention',module:'patrocinadores',href:'/patrocinadores/',value:String(sponsors.followupsOverdue),label:`${plural(sponsors.followupsOverdue,'Seguimiento comercial vencido','Seguimientos comerciales vencidos')} de patrocinio`});

  const rows=insights.slice(0,5).map(item=>{
    const body=`<span class="tos-insight-icon" aria-hidden="true">${shellIcon(item.icon)}</span><span class="tos-insight-body"><strong>${esc(item.value)}</strong><span>${esc(item.label)}</span></span>`;
    // Sólo enlaza si el rol puede abrir ese módulo; si no, se queda informativo.
    return item.module&&can(item.module)
      ? `<a class="tos-insight" data-tone="${esc(item.tone)}" href="${esc(item.href)}">${body}<span class="tos-insight-go" aria-hidden="true">${shellIcon('chevronRight')}</span></a>`
      : `<div class="tos-insight" data-tone="${esc(item.tone)}">${body}</div>`;
  }).join('');
  $('roleFocusBody').innerHTML=`<div class="tos-mini-stats">${stats.slice(0,3).join('')}</div>${rows?`<div class="tos-insight-list">${rows}</div>`:'<div class="tos-empty">Sin alertas relevantes en los datos cargados.</div>'}`;
  const href=billing?.current_period_receivable>0?'/dinero/#cobrar':acquisition?.unplanned>0?'/prospectos/':commerce?.pendingPayment>0?'/pedidos/':'';
  $('roleFocusLink').classList.toggle('hidden',!href);if(href)$('roleFocusLink').href=href;
}


// Firma las fotos en un solo lote por bucket y usa la variante thumb: es el
// mismo patrón de Jugadores, para no bajar la foto completa por cada avatar.
async function signBirthdayPhotos(list){
  try{
    const byBucket={};
    list.forEach(p=>{const path=p.photo_thumb_path;if(path){const b=p.photo_bucket||'tanneros-private';(byBucket[b]=byBucket[b]||[]).push(path);}});
    for(const bucket of Object.keys(byBucket)){
      const map=await getSignedPhotoUrls(supabase,bucket,byBucket[bucket]);
      list.forEach(p=>{const path=p.photo_thumb_path;if(path&&(p.photo_bucket||'tanneros-private')===bucket&&map[path])p._photoUrl=map[path];});
    }
  }catch(e){/* sin foto se queda el monograma */}
}

/* ===== Cumpleaños arriba, para todo el club =====
   Una sola sección, justo debajo del saludo, que ve cualquiera del staff
   (Taquilla incluida): hoy y los próximos 30 días, jugadores y staff, con la
   cara de cada quien. Antes había dos (esta franja de 7 días sin fotos y un
   carrusel con fotos hasta abajo, sólo de jugadores); Presidencia pidió una
   sola (08/10/2026). Si nadie cumple, no ocupa lugar. A quien no ha dicho su
   cumpleaños se le pregunta una vez; "Ahora no" lo calla 60 días. */
const CUMPLE_ICONO='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21h16"/><path d="M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7"/><path d="M5 16c2 1.5 4 1.5 7 0s5-1.5 7 0"/><path d="M12 12V8"/><path d="M12 5.5c.8-.8.8-1.7 0-2.5-.8.8-.8 1.7 0 2.5Z"/></svg>';
const cumpleLlave=()=>`tos:cumple-ahora-no:${ctx?.user_id||'yo'}`;
function cumplePreguntaCallada(){
  try{const t=Number(localStorage.getItem(cumpleLlave())||0);return t>0&&Date.now()-t<60*86400000;}catch{return false;}
}
async function renderCumpleStrip(){
  const box=$('cumpleStrip');if(!box||!ctx)return;
  const generacion=ctx;
  let d=null;
  try{d=await rpc('v2_birthdays',{organization_id:ctx.organization_id,days:30});}catch(e){box.classList.add('hidden');return;}
  if(generacion!==ctx)return;
  const gente=Array.isArray(d?.people)?d.people:[];
  const hoy=String(d?.today||'');
  const deHoy=gente.filter(p=>p.day===hoy),proximos=gente.filter(p=>p.day!==hoy);
  const soyYo=p=>p.kind==='staff'&&String(p.id)===String(ctx.user_id);
  const preguntar=!d?.myBirthDate&&!cumplePreguntaCallada();
  if(!gente.length&&!preguntar){box.classList.add('hidden');box.innerHTML='';return;}
  const dia=new Intl.DateTimeFormat('es-MX',{weekday:'long',day:'numeric'});
  const mayus=t=>t?t[0].toUpperCase()+t.slice(1):'';
  const iniciales=n=>String(n||'').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase();
  // "Mañana", el día de la semana dentro de los próximos 7 y "En N días" después.
  const hoyFecha=new Date(`${hoy}T12:00:00`);
  const cuandoDe=p=>{
    const dias=Math.round((new Date(`${p.day}T12:00:00`)-hoyFecha)/86400000);
    return dias<=0?'':dias===1?'Mañana':dias<=7?mayus(dia.format(new Date(`${p.day}T12:00:00`))):`En ${dias} días`;
  };
  const ficha=p=>{
    const cuando=p.day===hoy?'':cuandoDe(p);
    const sub=p.kind==='player'?`${esc(p.detail)}${p.turns?` · cumple ${esc(String(p.turns))}`:''}`:esc(p.detail);
    const cara=p._foto?`<img src="${esc(p._foto)}" alt="" loading="lazy">`:esc(iniciales(p.name));
    const corto=String(p.firstName||p.name||'').trim().split(/\s+/)[0]||p.name;
    const cuerpo=`<span class="tcs-face" aria-hidden="true">${cara}</span><span class="tcs-txt"><strong title="${esc(p.name)}">${esc(corto)}</strong><em>${cuando?esc(cuando):'Hoy'}</em><small>${sub}</small></span>`;
    return p.kind==='player'&&can('jugadores')
      ?`<a class="tcs-chip" data-hoy="${cuando?'0':'1'}" href="/tanner/?id=${encodeURIComponent(p.id)}">${cuerpo}</a>`
      :`<span class="tcs-chip" data-hoy="${cuando?'0':'1'}">${cuerpo}</span>`;
  };
  const yoHoy=deHoy.some(soyYo);
  const otrosHoy=deHoy.filter(p=>!soyYo(p));
  let html='';
  if(yoHoy)html+=`<div class="tcs-mine"><span class="tcs-ico">${CUMPLE_ICONO}</span><div><strong>Feliz cumpleaños, ${esc(firstName())}.</strong><small>Todo ${esc(nombreDelClub(ctx))} te felicita hoy.</small></div></div>`;
  if(otrosHoy.length||proximos.length){
    const titulo=otrosHoy.length
      ?(otrosHoy.length===1?'Hoy es su cumpleaños':`Hoy hay ${otrosHoy.length} cumpleaños`)
      :'Cumpleaños';
    const nota=otrosHoy.length?'No olvides felicitarlos.':`Próximos 30 días · ${proximos.length}`;
    html+=`<div class="tcs-head"><span class="tcs-ico">${CUMPLE_ICONO}</span><strong>${esc(titulo)}</strong><small>${esc(nota)}</small><a class="tcs-todos" href="/cumpleanos/">Ver todos</a></div>`;
    html+=`<div class="tcs-rail">${otrosHoy.map(ficha).join('')}${proximos.map(ficha).join('')}</div>`;
  }
  if(preguntar){
    const max=new Date().toISOString().slice(0,10);
    html+=`<form class="tcs-ask" id="cumpleAsk"><label for="cumpleMio"><strong>¿Cuándo es tu cumpleaños?</strong><small>Para que el club te felicite. Sólo se muestra el día, no tu edad.</small></label><div class="tcs-ask-row"><input id="cumpleMio" type="date" min="1920-01-01" max="${max}" required><button type="submit" class="tcs-save">Guardar</button><button type="button" class="tcs-later" id="cumpleLuego">Ahora no</button></div><p class="tcs-msg hidden" id="cumpleMsg" role="status"></p></form>`;
  }
  box.innerHTML=html;box.classList.remove('hidden');fechaNacimiento($('cumpleMio'));
  box.dataset.hoy=otrosHoy.length||yoHoy?'1':'0';
  // Las caras entran después, en un solo lote y sólo miniaturas (egress): la
  // sección no espera a las fotos. Si no se pueden firmar, quedan iniciales.
  const conFoto=gente.filter(p=>p.photoThumbPath);
  if(conFoto.length){
    const lote=conFoto.map(p=>({p,photo_thumb_path:p.photoThumbPath,photo_bucket:p.photoBucket}));
    signBirthdayPhotos(lote).then(()=>{
      if(generacion!==ctx)return;
      lote.forEach(x=>{if(x._photoUrl)x.p._foto=x._photoUrl;});
      const rail=box.querySelector('.tcs-rail');
      if(rail)rail.innerHTML=otrosHoy.map(ficha).join('')+proximos.map(ficha).join('');
    });
  }
  $('cumpleLuego')?.addEventListener('click',()=>{try{localStorage.setItem(cumpleLlave(),String(Date.now()));}catch{}$('cumpleAsk')?.remove();if(!gente.length)box.classList.add('hidden');});
  $('cumpleAsk')?.addEventListener('submit',async e=>{
    e.preventDefault();const v=$('cumpleMio').value;if(!v)return;
    const btn=e.currentTarget.querySelector('.tcs-save');btn.disabled=true;
    try{await rpc('v2_set_my_birthday',{organization_id:ctx.organization_id,birth_date:v});renderCumpleStrip();}
    catch(err){const m=$('cumpleMsg');m.textContent='No se pudo guardar. Revisa la fecha e intenta de nuevo.';m.classList.remove('hidden');btn.disabled=false;}
  });
}

function renderSearch(){
  const items=[];
  state.players.forEach(player=>items.push({label:[player.first_name,player.last_name].filter(Boolean).join(' '),meta:`Jugador · ${player.category||'Sin categoría'}`,href:'/jugadores/'}));
  state.prospects.forEach(prospect=>items.push({label:[prospect.first_name,prospect.last_name].filter(Boolean).join(' '),meta:`Prospecto · ${prospect.phone||prospect.category_interest||''}`,href:'/prospectos/'}));
  setShellSearchItems(items);
}
/* Radiografía del club (29/11/2026). Presidencia: "el inicio ya no queda...
   ya no sirve esto... cambia esa parte con gráficas que no tengan que ver con
   dinero... una radiografía de tu club". Va arriba; el dinero vive en Métricas. */
function renderRadiografia(){
  const el=$('radiografia');if(!el)return;
  if(!can('jugadores')||!state.players.length){el.classList.add('hidden');return;}
  const d=new Date(),hoy=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  pintaRadiografia(el,{players:state.players,executive:state.executive,rx:state.rx,hoyIso:hoy,nombreClub:nombreDelClub?.(ctx)||ctx?.organization_name,escuelas:state.escuelas,ve:{fichajes:can('prospectos')},guardaEscuela:can('jugadores',true)&&can('jugadores_familia',true)?async(escritos,name)=>{const r=await rpc('v2_save_school',{organization_id:ctx.organization_id,written:escritos,name});state.escuelas=await rpc('v2_schools',{organization_id:ctx.organization_id});const van=new Set(escritos);state.players.forEach(p=>{if(van.has(p.school))p.school=r.name;});renderRadiografia();return r;}:null});
}
const conRadiografia=()=>!$('radiografia')?.classList.contains('hidden');

const recovery=new URLSearchParams(location.search).get('recovery')==='1'||/type=recovery/i.test(location.hash);
/* Nada del arranque espera para siempre (04/11/2026).
   Presidencia: "cerré la ventana y la volví a abrir y no deja entrar, se queda
   trabado". En el iPhone, al reabrir, el registro del service worker o leer la
   sesión guardada a veces no contesta; antes la app los esperaba ANTES de
   conectar los botones, así que "Staff" no hacía nada. Ahora el service worker
   va por su lado y la sesión tiene 6 s: si no contesta, se ven las puertas y
   se entra con contraseña como siempre. */
const aTiempo=(promesa,ms)=>Promise.race([Promise.resolve(promesa).catch(e=>{console.warn('arranque',e);return null;}),new Promise(r=>setTimeout(()=>r(null),ms))]);
retireLegacyCaches();
if(recovery){await renderRecovery();}
else{
  wireAuth();
  const session=(await aTiempo(supabase.auth.getSession(),6000))?.data?.session||null;
  /* Con sesión: de fuera se ven las puertas y "Staff" entra con un toque;
     de dentro de la app (o la app instalada, o ?vestidor) entra directo.
     v2/entrada-sesion.js (04/11/2026). */
  const alVestidor=async()=>{if(!new URLSearchParams(location.search).has('vestidor'))history.replaceState(null,'',`${location.pathname}?vestidor`);try{await loadAuthenticatedApp();}catch(error){console.error(error);showView('authView');setMessage(friendlyError(error));}};
  if(session&&entraDirecto())await alVestidor();
  else if(session){
    showView('authView');
    const quien=quienEs(session),puertas={...quien,entrar:alVestidor,salir:()=>supabase.auth.signOut()};
    puertasConSesion(puertas);
    // Al papá, el entrenamiento de las categorías de sus hijos (h174). Si falla, se queda el del club.
    if(quien.tipo==='familia')rpc('v2_portal_entreno').then(e=>{if(!ctx)pintaEntreno(e,{familia:true});}).catch(()=>{});
    // Un papá que además trabaja en el club: si tiene acceso de staff, ve las puertas del staff.
    if(quien.tipo==='familia')rpc('v2_my_context').then(rows=>{if(rows?.length&&!ctx&&$('abreStaff')?.closest('[data-sesion="familia"]'))puertasConSesion({...puertas,tipo:'staff'});}).catch(()=>{});
  }
  else{showView('authView');puertasSinSesion();}
  supabase.auth.onAuthStateChange(event=>{
    if(event==='SIGNED_OUT'){
      apagaAlSalir();
      detenPulso(); // sin sesión no se pregunta por la campana
      ctx=null;navigation=[];loadGeneration++;resetHomeState();showView('authView');document.body.classList.remove('tos-body');puertasSinSesion();pintaEntreno(null,{familia:true});
    }else if(event==='SIGNED_IN'&&!ctx&&$('authView')?.classList.contains('ver-staff')){
      // Sólo si estaba en el login. Supabase repite SIGNED_IN al volver a la pestaña: en Home metía solo al vestidor (26/12/2026).
      setTimeout(()=>loadAuthenticatedApp().catch(console.error),0);}
  });
}
