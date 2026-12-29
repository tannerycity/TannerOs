import { SUPABASE_LLAVE, SUPABASE_URL } from '../config-supabase.js';
import {bootstrapProtectedShell,rpc,$,setShellHealth} from '/v2/shell.js';
import { ligaPublica } from '/v2/club-publico.js';
import { getSignedPhotoUrls } from '/v2/photo-cache.js';
import { fotoAttrs } from '/v2/foto-grande.js';
import { estadoDeHoy, bloqueDe, mismoDia } from '/v2/mi-academia/horario.js';
import {createClient} from '/v2/supabase-client.js';

// La pantalla del profesor de academia. Deliberadamente no hay nada de dinero:
// ni cuotas, ni adeudos, ni cobros. La RPC que la alimenta tampoco los devuelve,
// así que no hay forma de que se cuelen por un descuido de la vista.
const supabase=createClient(SUPABASE_URL,SUPABASE_LLAVE,{auth:{persistSession:true,autoRefreshToken:true}});
const boot=await bootstrapProtectedShell({active:'academias',title:'Mi grupo'});
if(!boot)throw new Error('No access');
const {ctx}=boot;

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state={data:null,vista:'inicio',academyId:null,jugador:null,lista:null,marcas:{},aviso:''};
const esPorteros=()=>state.data?.academy?.type==='goalkeeper';
// "Porteros" y no "academia" (24/12/2026): así le dicen todos en el club.
const grupo=()=>esPorteros()?'Porteros':state.data?.academy?.name||'Mi grupo';

const fFecha=new Intl.DateTimeFormat('es-MX',{weekday:'long',day:'numeric',month:'long'});
const fHora=new Intl.DateTimeFormat('es-MX',{hour:'numeric',minute:'2-digit'});
const fCorta=new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short'});
// El profe no piensa en "jueves 10 de septiembre", piensa en "hoy" o "mañana".
const cuando=v=>{try{
  const h=new Date();h.setHours(0,0,0,0);const x=new Date(v);x.setHours(0,0,0,0);
  const dif=Math.round((x-h)/86400000);
  return dif===0?'Hoy':dif===1?'Mañana':mayus(fFecha.format(new Date(v)));
}catch{return'';}};
const hora=v=>{try{return fHora.format(new Date(v));}catch{return'';}};
const corta=v=>{try{return fCorta.format(new Date(String(v).length<=10?`${v}T12:00:00`:v));}catch{return'';}};
const mayus=s=>s?s[0].toUpperCase()+s.slice(1):'';
function edad(f){if(!f)return null;const b=new Date(`${f}T00:00:00`);if(isNaN(b))return null;
  const h=new Date();let a=h.getFullYear()-b.getFullYear();const m=h.getMonth()-b.getMonth();
  if(m<0||(m===0&&h.getDate()<b.getDate()))a--;return a;}
function saludo(){const h=new Date().getHours();return h<12?'Buenos días':h<19?'Buenas tardes':'Buenas noches';}
const iniciales=n=>String(n||'?').split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();
const METODOLOGIA='TC_1.0';
const ESCALA=[['1','En formación'],['2','Tomando ritmo'],['3','En nivel'],['4','Sobresale'],['5','Alto nivel'],['','Sin evidencia']];
const DIMENSIONES=[
  {key:'tecnica',name:'Técnica',claim:'Tengo herramientas',observe:'control, conducción, pase, golpeo y recursos técnicos'},
  {key:'inteligencia',name:'Juego',claim:'Entiendo y resuelvo',observe:'percepción, decisiones, ubicación, compañeros y uso del espacio'},
  {key:'intensidad',name:'Cuerpo',claim:'Puedo ejecutar',observe:'coordinación, movilidad, equilibrio, agilidad y control corporal'},
  {key:'mentalidad',name:'Mentalidad',claim:'No desaparezco',observe:'reacción al error, concentración, resiliencia, valentía y autonomía'},
  {key:'valores',name:'Espíritu',claim:'Represento algo más grande que yo',observe:'respeto, compañerismo, humildad, responsabilidad y pertenencia'}
];
const BABY_DIMENSIONES=[
  {key:'movimiento',name:'Movimiento',claim:'Descubro mi cuerpo',observe:'coordinación, equilibrio, desplazamientos y confianza'},
  {key:'balon',name:'Balón',claim:'Me relaciono con el balón',observe:'curiosidad, contacto, conducción y disfrute'},
  {key:'juego',name:'Juego',claim:'Exploro jugando',observe:'participación, atención y soluciones sencillas'},
  {key:'convivencia',name:'Convivencia',claim:'Juego con los demás',observe:'turnos, respeto, cooperación y pertenencia'}
];
const BABY_ESCALA=[['1','Descubriendo'],['2','En desarrollo'],['3','Avanza con seguridad'],['','Sin evidencia']];
const OPCIONES=['Técnica','Juego','Cuerpo','Mentalidad','Espíritu','Velocidad','Regate','Golpeo','Definición','Pase','Visión','Juego aéreo','1v1','Defensa','Liderazgo','Otro'];
const SUPERPODER=['Aún no identificado','Velocidad','Regate','Golpeo','Definición','Pase','Visión','Juego aéreo','1v1','Defensa','Liderazgo','Otro'];
const periodoActual=()=>new Intl.DateTimeFormat('es-MX',{month:'long',year:'numeric'}).format(new Date()).replace(/^./,x=>x.toUpperCase());
const esBaby=p=>/baby/i.test(p?.category||'');
const pendiente=p=>!p.lastEvaluationOn||(Date.now()-new Date(p.lastEvaluationOn).getTime())>80*86400000;
const EXPECTATIVAS={T8:{inteligencia:'empieza a levantar la cabeza, reconoce espacios, ayuda a compañeros y encuentra soluciones sencillas'},T10:{inteligencia:'identifica ventajas, se ofrece antes de recibir y decide con menor dependencia del profesor'},T12:{inteligencia:'interpreta cambios del juego, ocupa espacios con intención y conecta decisiones con el plan del equipo'}};
const contextoCategoria=(p,dim)=>EXPECTATIVAS[String(p.category||'').toUpperCase()]?.[dim.key]||`${dim.observe}; observa lo esperable para ${p.category||'su etapa'}`;
const draftKey=p=>`tanneros:evaluacion:${METODOLOGIA}:${state.academyId}:${p.id}`;
function leerBorrador(p){try{return JSON.parse(localStorage.getItem(draftKey(p))||'null')||{};}catch{return{};}}
function guardarBorradorLocal(p,form){const values={scores:{},period:form.evPeriod.value,fortaleza:form.evStrength.value,otraFortaleza:form.evStrengthOther.value,prioridad:form.evPriority.value,otraPrioridad:form.evPriorityOther.value,superpoder:form.evPower.value,otroPoder:form.evPowerOther.value,objetivo:form.evObj.value,nota:form.evNota.value};form.querySelectorAll('[data-eje]:checked').forEach(i=>{values.scores[i.dataset.eje]=i.value===''?null:Number(i.value);});const status=$('evDraftStatus');try{localStorage.setItem(draftKey(p),JSON.stringify(values));if(status)status.textContent='Borrador guardado en este dispositivo';}catch{if(status)status.textContent='No se pudo guardar el borrador local';}}
function opcionesSelect(items,value=''){return items.map(x=>`<option${x===value?' selected':''}>${esc(x)}</option>`).join('');}

// En listas sólo se firman miniaturas; si faltan, se muestran iniciales.
async function firmarFotos(lista){
  try{
    const porBucket={};
    (lista||[]).forEach(p=>{if(!p.photoThumbPath&&/-?thumb/.test(p.photoPath||''))p.photoThumbPath=p.photoPath;if(p.photoThumbPath){const b=p.photoBucket||'tanneros-private';(porBucket[b]=porBucket[b]||[]).push(p.photoThumbPath);}});
    for(const b of Object.keys(porBucket)){
      const mapa=await getSignedPhotoUrls(supabase,b,porBucket[b]);
      (lista||[]).forEach(p=>{if(p.photoThumbPath&&(p.photoBucket||'tanneros-private')===b&&mapa[p.photoThumbPath])p._foto=mapa[p.photoThumbPath];});
    }
  }catch(e){}
}

function avatar(p,clase='ca-avatar'){
  return p._foto?`<span class="${clase}"${fotoAttrs({path:String(p.photoPath||'').replace(/-thumb(?=\.\w+$)/,''),bucket:p.photoBucket,nombre:p.name})}><img src="${esc(p._foto)}" alt="" loading="lazy" decoding="async"></span>`
                :`<span class="${clase}">${esc(iniciales(p.name))}</span>`;
}

async function cargar(academyId=null){
  try{state.data=await rpc('v2_coach_home',{organization_id:ctx.organization_id,academy_id:academyId});}
  catch(error){
    $('coachBody').innerHTML=`<div class="tos-empty">${esc(String(error?.message||error))}</div>`;
    return;
  }
  state.academyId=state.data?.academy?.id||null;
  await firmarFotos(state.data?.players||[]);
  render();
}

// === Inicio ===
const check='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const tache='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
const dibujo={
  gente:'<path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
  dias:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  estrella:'<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>'};
const icono=n=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dibujo[n]}</svg>`;

function vistaInicio(){
  const d=state.data,a=d.academy,n=d.players.length,h=estadoDeHoy({horario:d.schedule,sesiones:d.sessions});
  const nombre=(ctx.display_name||'').split(' ')[0]||'profe';
  const cambia=d.academies.length>1
    ? `<div class="ca-switch">${d.academies.map(x=>`<button type="button" class="ca-switch-b${x.id===a.id?' on':''}" data-academia="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>`
    : '';
  const ini=h.sesion?new Date(h.sesion.startsAt):bloqueDe(d.schedule,new Date()).inicio;
  const caras=`<div class="ca-caras" aria-hidden="true">${d.players.slice(0,6).map(p=>`<span>${p._foto?`<img src="${esc(p._foto)}" alt="">`:esc(iniciales(p.name))}</span>`).join('')}${n>6?`<span class="ca-caras-mas">+${n-6}</span>`:''}</div>`;
  const total=n;
  const hero=h.hecha
    ? `<section class="ca-hoy ca-hoy-lista"><span class="ca-hoy-sello">${check}</span><span class="ca-hoy-ceja">Lista de hoy guardada</span>
        <strong>Vinieron ${h.sesion.present} de ${total}</strong>
        ${h.sigue?`<p>Siguiente: ${esc(cuando(h.sigue).toLowerCase())}, ${esc(hora(h.sigue))}</p>`:''}
        <button class="ca-cta ca-cta-full ca-cta-suave" type="button" data-hoy="1">Corregir la lista</button></section>`
    : h.toca
    ? `<section class="ca-hoy"><span class="ca-hoy-ceja">Hoy entrenan</span><strong>${esc(hora(ini))}</strong>
        <p>${n} ${esPorteros()?(n===1?'portero':'porteros'):(n===1?'jugador':'jugadores')}${(h.sesion?.location||a.location)?` · ${esc(h.sesion?.location||a.location)}`:''}</p>${caras}
        <button class="ca-cta ca-cta-full" type="button" data-hoy="1"${n?'':' disabled'}>Pasar lista</button></section>`
    : `<section class="ca-hoy ca-hoy-descanso"><span class="ca-hoy-ceja">${h.sigue?'Siguiente entrenamiento':'Hoy no hay entrenamiento'}</span>
        <strong>${h.sigue?esc(cuando(h.sigue)):'Sin horario'}</strong>${h.sigue?`<p>${esc(hora(h.sigue))}${a.location?` · ${esc(a.location)}`:''}</p>`:''}${caras}
        <button class="ca-cta ca-cta-full ca-cta-suave" type="button" data-hoy="1"${n?'':' disabled'}>Hoy sí entrenamos: pasar lista</button></section>`;
  const cumples=d.birthdays.length
    ? `<section class="ca-card"><h2>Cumpleaños</h2>${d.birthdays.map(b=>
        `<div class="ca-line"><span>${esc(b.name)}</span><b>${esc(corta(b.day))} · ${esc(String(b.turns))} años</b></div>`).join('')}</section>`
    : '';
  const anuncios=d.announcements.length
    ? `<section class="ca-card"><h2>Anuncios</h2>${d.announcements.slice(0,4).map(an=>
        `<div class="ca-anuncio"><strong>${esc(an.title)}</strong>${an.body?`<span>${esc(an.body)}</span>`:''}</div>`).join('')}</section>`
    : '';
  const fila=(ir,ico,tit,sub)=>`<button type="button" data-ir="${ir}"><i>${icono(ico)}</i><span><b>${tit}</b><small>${sub}</small></span><em aria-hidden="true">›</em></button>`;
  const falta=d.players.filter(pendiente).length;
  return `<header class="ca-hero"><h1>${esc(saludo())}, ${esc(nombre)}</h1>${cambia}</header>
    ${state.aviso?`<p class="ca-aviso" role="status">${esc(state.aviso)}</p>`:''}
    ${hero}
    <nav class="ca-menu" aria-label="${esc(grupo())}">
      ${fila('jugadores','gente',esPorteros()?'Mis porteros':'Mis jugadores',`${n} en el grupo`)}
      ${fila('calendario','dias','Listas anteriores','Revisa, corrige o pasa la de otro día')}
      ${fila('evaluaciones','estrella','Evaluaciones',falta?`Te faltan ${falta}`:'Al día')}
    </nav>
    <a class="ca-nuevo" href="/nuevo/${esPorteros()?'?portero=1':''}"><b>Llegó un niño nuevo</b><span aria-hidden="true">+</span></a>
    ${esPorteros()?'':'<button type="button" class="ca-link" data-compartir="1">Compartir link de inscripción</button>'}
    ${cumples}${anuncios}`;
}

// === Mis jugadores ===
function tarjetaJugador(p){
  const e=edad(p.birthDate),asis=p.sessionsTotal>0?`${Math.round(p.sessionsAttended/p.sessionsTotal*100)}% asistencia`:'sin sesiones aún';
  const ev=pendiente(p)?(p.lastEvaluationOn?'Evaluación trimestral pendiente':'Sin evaluar'):`Evaluado ${corta(p.lastEvaluationOn)}`;
  return `<article class="ca-jug${pendiente(p)?' is-pending':''}"><button type="button" class="ca-jug-main" data-jugador="${esc(p.id)}">
    ${avatar(p)}<span class="ca-jug-info"><strong>${esc(p.name)}</strong><span>${[p.category,e!=null?`${e} años`:null,p.position&&p.position!=='Por definir'?p.position:null].filter(Boolean).map(esc).join(' · ')}</span><small>${esc(asis)} · ${esc(ev)}</small></span></button>
    <button type="button" class="ca-eval-fast" data-evaluar="${esc(p.id)}">Evaluar</button></article>`;
}
function vistaJugadores(){
  const d=state.data;
  return `${cabecera(esPorteros()?'Mis porteros':'Mis jugadores',`${d.players.length} en el grupo`)}
    <div class="ca-lista">${d.players.map(tarjetaJugador).join('')||'<div class="tos-empty">Todavía no hay jugadores inscritos.</div>'}</div>`;
}
function vistaEvaluaciones(){
  const d=state.data,sin=d.players.filter(pendiente),con=d.players.filter(p=>!pendiente(p)),total=d.players.length;
  return `${cabecera(`Evaluaciones ${periodoActual()}`,`${con.length} / ${total} completadas`)}
    <div class="ca-eval-progress"><i style="width:${total?Math.round(con.length/total*100):0}%"></i></div>
    ${sin.length?`<h2 class="ca-sub">Pendientes</h2><div class="ca-lista">${sin.map(tarjetaJugador).join('')}</div>`:'<div class="tos-empty">Evaluaciones trimestrales al día.</div>'}
    ${con.length?`<h2 class="ca-sub">Terminadas</h2><div class="ca-lista">${con.map(tarjetaJugador).join('')}</div>`:''}`;
}
// === Perfil deportivo ===
// Solo lo que sirve para entrenarlo: nada de cuotas, adeudos ni datos de la familia.
function formularioEvaluacion(p){
  const baby=esBaby(p),dims=baby?BABY_DIMENSIONES:DIMENSIONES,scale=baby?BABY_ESCALA:ESCALA,d=leerBorrador(p);
  return `<form id="evalForm" class="ca-eval" data-player="${esc(p.id)}">
    <label class="ca-eval-txt">Periodo<input id="evPeriod" value="${esc(d.period||periodoActual())}" maxlength="40"></label>
    ${dims.map(dim=>`<fieldset class="ca-dimension"><legend><strong>${esc(dim.name)}</strong><span>${esc(dim.claim)}</span></legend>
      <div class="ca-scale">${scale.map(([v,l])=>`<label class="ca-score${v===''?' no-evidence':''}"><input type="radio" name="score-${esc(dim.key)}" data-eje="${esc(dim.key)}" value="${v}"${Object.prototype.hasOwnProperty.call(d.scores||{},dim.key)&&String(d.scores[dim.key]??'')===v?' checked':''}><b>${v||'—'}</b><small>${esc(l)}</small></label>`).join('')}</div>
      <details class="ca-observe"><summary>ⓘ ¿Qué observar en ${esc(p.category||'su categoría')}?</summary><p>${esc(contextoCategoria(p,dim))}. No lo compares contra otros Tanners.</p></details></fieldset>`).join('')}
    <div class="ca-decisions"><label>Fortaleza principal<small>¿Qué está haciendo especialmente bien?</small><select id="evStrength"><option value="">Selecciona</option>${opcionesSelect(OPCIONES,d.fortaleza)}</select><input id="evStrengthOther" class="${d.fortaleza==='Otro'?'':'hidden'}" maxlength="60" value="${esc(d.otraFortaleza||'')}" placeholder="Escribe la fortaleza"></label>
    <label>Prioridad de desarrollo<small>¿Qué queremos ayudarle a mejorar?</small><select id="evPriority"><option value="">Selecciona</option>${opcionesSelect(OPCIONES,d.prioridad)}</select><input id="evPriorityOther" class="${d.prioridad==='Otro'?'':'hidden'}" maxlength="60" value="${esc(d.otraPrioridad||'')}" placeholder="Escribe la prioridad"></label>
    <label>Superpoder<small>No es una calificación. Puede no estar identificado.</small><select id="evPower">${opcionesSelect(SUPERPODER,d.superpoder||'Aún no identificado')}</select></label>
    <label id="powerOtherWrap" class="${d.superpoder==='Otro'?'':'hidden'}">¿Cuál?<input id="evPowerOther" maxlength="60" value="${esc(d.otroPoder||'')}" placeholder="Talento diferencial"></label></div>
    <details class="ca-optional"><summary>Objetivos y nota opcional</summary><label class="ca-eval-txt">Próximo objetivo deportivo<input id="evObj" maxlength="160" value="${esc(d.objetivo||'')}" placeholder="Una frase corta"></label><label class="ca-eval-txt">Nota interna del profesor<input id="evNota" maxlength="300" value="${esc(d.nota||'')}" placeholder="Opcional"></label></details>
    <div id="evMsg" class="inline-message hidden"></div><small id="evDraftStatus" class="ca-draft">Los cambios se guardan en este dispositivo</small>
    <div class="ca-save-row"><button class="ca-mini" id="saveDraft" type="button">Guardar borrador</button><button class="ca-cta" name="action" value="next" type="submit">Guardar y siguiente</button></div>
  </form>`;
}

function vistaJugador(){
  const p=state.data.players.find(x=>x.id===state.jugador);
  if(!p)return vistaJugadores();
  const e=edad(p.birthDate);
  const pie={right:'Derecha',left:'Izquierda',both:'Ambas'}[p.dominantFoot]||'Por definir';
  const dato=(k,v)=>`<article><span>${esc(k)}</span><strong>${esc(v??'—')}</strong></article>`;
  return `${cabecera(p.name,grupo())}
    <div class="ca-perfil">${avatar(p,'ca-avatar ca-avatar-xl')}
      <div class="ca-perfil-datos">
        ${dato('Categoría',p.category)}${dato('Edad',e!=null?`${e} años`:null)}
        ${dato('Posición',p.position)}${dato('Pierna',pie)}
        ${dato('Dorsal',p.jersey?`#${p.jersey}`:null)}
        ${dato('Asistencia',p.sessionsTotal>0?`${p.sessionsAttended} de ${p.sessionsTotal}`:'Sin sesiones')}
      </div>
    </div>
    <section class="ca-card ca-method"><div class="ca-method-head"><div><span>METODOLOGÍA TANNERY CITY · ${METODOLOGIA}</span><h2>Perfil Tanner</h2></div><small>2–3 min</small></div>
      <p class="ca-hint">${p.lastEvaluationOn?`Última evaluación: ${esc(corta(p.lastEvaluationOn))}.`:'Primera evaluación de esta etapa.'}</p>
      ${formularioEvaluacion(p)}
    </section>`;
}

// === Pasar lista ===
// Todos llegan en "Vino": un toque cambia a "Faltó" y otro lo regresa. Tarde y
// Justificado, que casi no se usan, viven en los tres puntos.
const MARCA={present:'Vino',late:'Tarde',excused:'Justificado',absent:'Faltó'};
function filaLista(p){
  const v=state.marcas[p.id]||'',abierta=state.lista.abierta===p.id;
  return `<li class="ls-fila" data-estado="${v||'sin'}"><div class="ls-linea">
      <button type="button" class="ls-toque" data-toca="${esc(p.id)}" aria-label="${esc(p.name)}: ${v?MARCA[v]:'sin marcar'}. Toca para cambiar">
        <span class="ls-cara">${p._foto?`<img src="${esc(p._foto)}" alt="" decoding="async">`:esc(iniciales(p.name))}</span>
        <span class="ls-nombre"><strong>${esc(p.name)}</strong>${p.category?`<small>${esc(p.category)}</small>`:''}</span>
        <span class="ls-estado">${v==='absent'?tache:v?check:''}<b>${v?MARCA[v]:'Sin marcar'}</b></span></button>
      <button type="button" class="ls-mas" data-mas="${esc(p.id)}" aria-expanded="${abierta}" aria-label="Más opciones de ${esc(p.name)}">⋯</button></div>
    ${abierta?`<div class="ls-otras">${['late','excused'].map(k=>`<button type="button" data-pon="${esc(p.id)}" data-valor="${k}"${v===k?' aria-pressed="true"':''}>${k==='late'?'Llegó tarde':'Falta justificada'}</button>`).join('')}</div>`:''}</li>`;
}
function resumenLista(){
  const v=(state.roster||[]).map(p=>state.marcas[p.id]),c=k=>v.filter(x=>x===k).length;
  const vino=c('present')+c('late'),no=c('absent')+c('excused'),sin=v.filter(x=>!x).length;
  return `<b>${vino}</b> ${vino===1?'vino':'vinieron'} · <b>${no}</b> ${no===1?'faltó':'faltaron'}${sin?` · <b>${sin}</b> sin marcar`:''}`;
}
function vistaAsistencia(){
  const l=state.lista,r=state.roster||[];
  return `${cabecera(mismoDia(l.inicio,new Date())?'Lista de hoy':cuando(l.inicio),`${grupo()} · ${hora(l.inicio)}`)}
    ${r.length?`<p class="ls-guia">Toca sólo a quien <b>faltó</b>.</p><ul class="ls-lista">${r.map(filaLista).join('')}</ul>
      <div class="ls-pie"><p id="lsResumen" role="status">${resumenLista()}</p><div id="asisMsg" class="inline-message hidden" role="alert"></div>
      <button class="ca-cta ca-cta-full" type="button" id="guardarAsis">Guardar lista</button></div>`
      :'<div class="tos-empty">Todavía no hay nadie en este grupo.</div>'}`;
}

// === Listas anteriores ===
function vistaCalendario(){
  const d=state.data,hoy=new Date(),p=x=>String(x).padStart(2,'0');
  const iso=f=>`${f.getFullYear()}-${p(f.getMonth()+1)}-${p(f.getDate())}`;
  const vivas=d.sessions.filter(s=>s.status!=='cancelled');
  const prox=vivas.filter(s=>new Date(s.startsAt)>hoy&&!mismoDia(s.startsAt,hoy)).sort((a,b)=>new Date(a.startsAt)-new Date(b.startsAt));
  const pasadas=vivas.filter(s=>!prox.includes(s));
  const fila=(s,abre)=>`<div class="ca-ses"><div><strong>${esc(cuando(s.startsAt))}</strong>
      <span>${esc(hora(s.startsAt))}${s.taken?` · ${s.present===1?'vino 1':`vinieron ${s.present}`}`:''}</span></div>
      ${abre?`<button type="button" class="ca-mini" data-lista="${esc(s.id)}">${s.taken?'Corregir':'Pasar lista'}</button>`:''}</div>`;
  return `${cabecera('Listas anteriores',grupo())}
    <form class="ca-card ca-otrodia" id="otroDia"><label>¿Te faltó pasar lista un día?<input type="date" id="otroDiaFecha" max="${iso(hoy)}" value="${iso(hoy)}" required></label>
      <button class="ca-mini" type="submit">Abrir lista</button></form>
    ${prox.length?`<h2 class="ca-sub">Próximos</h2><div class="ca-lista">${prox.map(s=>fila(s,false)).join('')}</div>`:''}
    <h2 class="ca-sub">Anteriores</h2><div class="ca-lista">${pasadas.map(s=>fila(s,true)).join('')||'<div class="tos-empty">Aquí van a quedar tus listas.</div>'}</div>`;
}

function cabecera(titulo,sub=''){
  return `<div class="ca-head"><button type="button" class="ca-back" data-ir="inicio" aria-label="Volver">‹</button>
    <div><h1>${esc(titulo)}</h1>${sub?`<p>${esc(sub)}</p>`:''}</div></div>`;
}

function render(){
  const d=state.data;
  if(!d||!d.academy){
    $('coachBody').innerHTML='<div class="tos-empty">Todavía no tienes un grupo asignado. Pídele a Presidencia que te asigne uno.</div>';
    return;
  }
  const vistas={inicio:vistaInicio,jugadores:vistaJugadores,jugador:vistaJugador,
    evaluaciones:vistaEvaluaciones,asistencia:vistaAsistencia,calendario:vistaCalendario};
  $('coachBody').innerHTML=`<div class="ca-wrap">${(vistas[state.vista]||vistaInicio)()}</div>`;
  enganchar();
  setShellHealth(d.pendingEvaluations>0
    ? {state:'attention',label:`${d.pendingEvaluations} por evaluar`}
    : {state:'ok',label:'Al día'});
}

function enganchar(){
  const b=$('coachBody');
  b.querySelectorAll('[data-ir]').forEach(x=>x.addEventListener('click',()=>{state.vista=x.dataset.ir;state.aviso='';render();window.scrollTo({top:0});}));
  b.querySelectorAll('[data-academia]').forEach(x=>x.addEventListener('click',()=>cargar(x.dataset.academia)));
  b.querySelectorAll('[data-jugador]').forEach(x=>x.addEventListener('click',()=>{state.jugador=x.dataset.jugador;state.vista='jugador';render();window.scrollTo({top:0});}));
  b.querySelectorAll('[data-evaluar]').forEach(x=>x.addEventListener('click',()=>{state.jugador=x.dataset.evaluar;state.vista='jugador';render();window.scrollTo({top:0});}));
  b.querySelectorAll('[data-lista]').forEach(x=>x.addEventListener('click',()=>abrirLista(x.dataset.lista)));
  b.querySelectorAll('[data-hoy]').forEach(x=>x.addEventListener('click',()=>abrirDia(new Date(),x)));
  $('otroDia')?.addEventListener('submit',e=>{e.preventDefault();const v=$('otroDiaFecha').value;if(v)abrirDia(new Date(`${v}T12:00:00`),e.submitter);});
  b.querySelectorAll('[data-compartir]').forEach(x=>x.addEventListener('click',compartir));
  b.querySelectorAll('[data-toca]').forEach(x=>x.addEventListener('click',()=>{const id=x.dataset.toca,v=state.marcas[id];
    ponMarca(id,v==='present'||v==='late'?'absent':'present');}));
  b.querySelectorAll('[data-mas]').forEach(x=>x.addEventListener('click',()=>{const id=x.dataset.mas,l=state.lista;l.abierta=l.abierta===id?null:id;repinta(id,'data-mas');}));
  b.querySelectorAll('[data-pon]').forEach(x=>x.addEventListener('click',()=>ponMarca(x.dataset.pon,x.dataset.valor)));
  $('guardarAsis')?.addEventListener('click',guardarAsistencia);
  const evalForm=$('evalForm');evalForm?.addEventListener('submit',guardarEvaluacion);evalForm?.addEventListener('input',()=>guardarBorradorLocal(state.data.players.find(p=>p.id===state.jugador),evalForm));$('saveDraft')?.addEventListener('click',()=>guardarBorradorLocal(state.data.players.find(p=>p.id===state.jugador),evalForm));$('evPower')?.addEventListener('change',e=>$('powerOtherWrap')?.classList.toggle('hidden',e.target.value!=='Otro'));$('evStrength')?.addEventListener('change',e=>$('evStrengthOther')?.classList.toggle('hidden',e.target.value!=='Otro'));$('evPriority')?.addEventListener('change',e=>$('evPriorityOther')?.classList.toggle('hidden',e.target.value!=='Otro'));
}

// Se repinta sin mover la pantalla ni perder el foco.
function repinta(id,attr='data-toca'){const y=window.scrollY;render();window.scrollTo({top:y});$('coachBody').querySelector(`[${attr}="${CSS.escape(id)}"]`)?.focus({preventScroll:true});}
function ponMarca(id,v){state.marcas[id]=v;state.lista.abierta=null;repinta(id);}

// Abre la lista de un día. Si ese día no tiene entrenamiento NO se crea aquí:
// se crea al guardar, para no dejar entrenamientos vacíos si se arrepiente.
async function abrirDia(dia,boton){
  if(boton)boton.disabled=true;
  const s=sesionDe(dia);
  if(s){await abrirLista(s.id);if(boton)boton.disabled=false;return;}
  state.lista={id:null,...bloqueDe(state.data.schedule,dia),abierta:null};
  state.roster=state.data.players;state.marcas=Object.fromEntries(state.roster.map(p=>[p.id,'present']));
  state.vista='asistencia';state.aviso='';render();window.scrollTo({top:0});
}
function sesionDe(dia){const x=(state.data.sessions||[]).filter(s=>s.status!=='cancelled'&&mismoDia(s.startsAt,dia));return x.find(s=>!s.taken)||x[0]||null;}

async function abrirLista(sessionId){
  const s=state.data.sessions.find(x=>x.id===sessionId);
  try{
    const filas=await rpc('v2_attendance_roster',{organization_id:ctx.organization_id,session_id:sessionId})||[];
    // La foto y la categoría ya vinieron con el grupo; la lista sólo trae nombres.
    const de=new Map(state.data.players.map(p=>[p.id,p]));
    state.roster=filas.map(r=>({...(de.get(r.player_id)||{}),id:r.player_id,name:r.player_name}));
    state.marcas={};
    // Ya guardada: se respeta tal cual. Sin guardar: todos en "Vino".
    filas.forEach(r=>{const v=r.status||(s?.taken?null:'present');if(v)state.marcas[r.player_id]=v;});
  }catch(e){await tosAlert({kicker:'ASISTENCIA',title:'No se pudo abrir la lista',message:'Revisa tu señal e inténtalo otra vez.'});return;}
  state.lista={id:sessionId,inicio:new Date(s.startsAt),fin:s.endsAt?new Date(s.endsAt):null,abierta:null};
  state.vista='asistencia';state.aviso='';render();window.scrollTo({top:0});
}

async function guardarAsistencia(){
  const btn=$('guardarAsis'),caja=$('asisMsg'),l=state.lista;
  const registros=(state.roster||[]).filter(p=>state.marcas[p.id]).map(p=>({player_id:p.id,status:state.marcas[p.id]}));
  btn.disabled=true;btn.textContent='Guardando…';caja.classList.add('hidden');
  try{
    if(!l.id){
      // ¿El otro profe ya la abrió, o el intento anterior sí llegó? Se usa ésa.
      state.data.sessions=(await rpc('v2_coach_home',{organization_id:ctx.organization_id,academy_id:state.academyId}))?.sessions||[];
      const ya=sesionDe(l.inicio);
      if(ya?.taken){caja.textContent='Alguien más ya guardó la lista de este día. Ábrela desde Listas anteriores para corregirla.';caja.dataset.type='error';caja.classList.remove('hidden');btn.disabled=false;btn.textContent='Guardar lista';return;}
      l.id=ya?.id||await rpc('v2_create_academy_session',{organization_id:ctx.organization_id,academy_id:state.academyId,
        starts_at:l.inicio.toISOString(),ends_at:l.fin.toISOString(),title:null,location:state.data.academy.location||null,session_type:'training'});
    }
    await rpc('v2_save_attendance',{organization_id:ctx.organization_id,session_id:l.id,records:registros});
  }catch(e){
    caja.textContent=/not in session roster/i.test(e?.message||'')?'El grupo cambió mientras pasabas lista. Regresa y ábrela otra vez.':'No se guardó. Revisa tu señal y toca Guardar otra vez; tus marcas siguen aquí.';
    caja.dataset.type='error';caja.classList.remove('hidden');btn.disabled=false;btn.textContent='Guardar lista';return;
  }
  state.vista='inicio';state.aviso=mismoDia(l.inicio,new Date())?'':`Guardada la lista: ${cuando(l.inicio).toLowerCase()}.`;
  await cargar(state.academyId);window.scrollTo({top:0});
}

async function guardarEvaluacion(e){
  e.preventDefault();const form=e.target,p=state.data.players.find(x=>x.id===state.jugador),btn=e.submitter||form.querySelector('[type="submit"]'),caja=$('evMsg'),scores={};
  form.querySelectorAll('[data-eje]:checked').forEach(i=>{if(i.value!=='')scores[i.dataset.eje]=Number(i.value);});
  const expected=(esBaby(p)?BABY_DIMENSIONES:DIMENSIONES).map(x=>x.key);
  if(expected.some(k=>!form.querySelector(`[data-eje="${k}"]:checked`))){caja.textContent='Elige un nivel o “Sin evidencia” en cada dimensión.';caja.dataset.type='error';caja.classList.remove('hidden');return;}
  if(!$('evStrength').value||!$('evPriority').value){caja.textContent='Selecciona la fortaleza y la prioridad.';caja.dataset.type='error';caja.classList.remove('hidden');return;}
  if($('evPower').value==='Otro'&&!$('evPowerOther').value.trim()){caja.textContent='Escribe cuál es el superpoder.';caja.dataset.type='error';caja.classList.remove('hidden');return;}
  const meta={methodology_version:METODOLOGIA,category:p.category||null,period:$('evPeriod').value.trim(),strength:$('evStrength').value==='Otro'?$('evStrengthOther').value.trim():$('evStrength').value,priority:$('evPriority').value==='Otro'?$('evPriorityOther').value.trim():$('evPriority').value,superpower:$('evPower').value==='Otro'?$('evPowerOther').value.trim():$('evPower').value,baby:esBaby(p)};
  btn.disabled=true;caja.classList.add('hidden');
  try{await rpc('v2_save_academy_evaluation',{organization_id:ctx.organization_id,academy_id:state.academyId,player_id:state.jugador,scores,sports_objective:$('evObj').value.trim()||meta.priority,notes:`[${METODOLOGIA}] ${JSON.stringify(meta)}${$('evNota').value.trim()?`\n${$('evNota').value.trim()}`:''}`});localStorage.removeItem(draftKey(p));await cargar(state.academyId);const next=state.data.players.find(x=>x.id!==p.id&&pendiente(x));if(next){state.jugador=next.id;state.vista='jugador';render();window.scrollTo({top:0});}else{state.vista='evaluaciones';render();}await tosAlert({kicker:'PERFIL TANNER',title:'Evaluación guardada',message:next?`Sigue ${next.name}.`:'Evaluaciones trimestrales al día.'});}
  catch(err){caja.textContent=String(err?.message||err);caja.dataset.type='error';caja.classList.remove('hidden');btn.disabled=false;}
}

async function compartir(){
  const url=ligaPublica('/academias/',ctx,{academia:state.data.academy.slug});
  try{
    if(navigator.share){await navigator.share({title:state.data.academy.name,url});return;}
    await navigator.clipboard.writeText(url);
    await tosAlert({kicker:'INSCRIPCIÓN',title:'Link copiado',message:'Ya lo puedes pegar en WhatsApp.'});
  }catch{
    await tosPrompt({kicker:'INSCRIPCIÓN',title:'Copia el link',value:url,maxlength:300,confirmText:'Listo'});
  }
}

await cargar();
// Desde el Inicio: directo a la lista de hoy.
if(new URLSearchParams(location.search).get('lista')==='hoy'&&state.data?.players?.length)await abrirDia(new Date());
const jugadorSolicitado=new URLSearchParams(location.search).get('player');
if(jugadorSolicitado&&state.data?.players?.some(p=>String(p.id)===jugadorSolicitado)){state.jugador=jugadorSolicitado;state.vista='jugador';render();}
