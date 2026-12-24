import {bootstrapProtectedShell,rpc,$,setShellHealth} from '/v2/shell.js';
import {ligaPublica} from '/v2/club-publico.js';
import {nombreDelClub} from '/v2/club.js';
import {shellIcon} from '/v2/shell.js';
import {marcadorDe,textoSubir,tocaCelebrar,yaCelebrado,PUNTOS_POR_RETO} from '/v2/admin/juego.js';
const boot=await bootstrapProtectedShell({active:'admin',title:'Primeros pasos'});if(!boot)throw new Error('No access');const {ctx}=boot,org=ctx.organization_id;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Pretemporada (24/12/2026): los pasos son retos en un camino, como el mapa
// de niveles de un videojuego. Lo hecho queda en oro, el siguiente es el único
// botón grande y al final está el trofeo. Ver /v2/admin/juego.js.
const svg=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const PALOMITA=svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
function render(data){
  const m=marcadorDe(data?.checks);
  $('heroIco').innerHTML=shellIcon(m.campeon?'trophy':'ball');
  $('heroNivel').textContent=`${m.nombre.toUpperCase()} · NIVEL ${m.nivel}`;
  $('heroTitulo').textContent=m.campeon?'¡Tu club es campeón!':'Deja listo tu club';
  $('heroPasos').textContent=m.campeon?'Completaste todos los retos: familias, cobros y entrenamientos funcionando.':`Completa ${m.total} retos y tu club queda operando: familias, cobros y entrenamientos.`;
  $('readinessPuntos').textContent=m.puntos.toLocaleString('es-MX');
  $('heroBarra').innerHTML=m.retos.map(r=>`<i data-estado="${r.estado}"></i>`).join('');
  $('heroBarra').setAttribute('aria-label',`${m.hechos} de ${m.total} retos completados`);
  $('readinessText').textContent=m.campeon?`${m.hechos} de ${m.total} retos · ${m.puntos} puntos`:`${m.hechos} de ${m.total} retos · ${textoSubir(m)}`;
  // Un reto sin liga (o con liga a esta misma pantalla) no es un botón: antes
  // "Corte de sistema anterior" te mandaba aquí mismo (h141).
  const aquiMismo=h=>!h||h==='#'||new URL(h,location.href).pathname.replace(/^\/v2/,'')===location.pathname.replace(/^\/v2/,'');
  const retos=m.retos.map(r=>{const liga=!aquiMismo(r.href);
    const nodo=r.estado==='hecho'?PALOMITA:`<b>${r.numero}</b>`;
    const accion=!liga?'':r.estado==='siguiente'
      ?`<a class="juego-boton" href="${esc(r.href)}"><span class="juego-boton-ico" aria-hidden="true">${shellIcon('play')}</span><span><small>JUGAR ESTE RETO</small><strong>${esc(r.cta||'Empezar')}</strong></span></a>`
      :r.estado==='hecho'?`<a class="juego-reto-ver" href="${esc(r.href)}">Ver</a>`
      :`<a class="juego-reto-ir" href="${esc(r.href)}">${esc(r.cta||'Abrir')}</a>`;
    return `<li class="juego-reto" data-estado="${r.estado}" data-code="${esc(r.code)}"><span class="juego-nodo" aria-hidden="true">${nodo}</span>
      <div class="juego-reto-caja"><small>${r.estado==='hecho'?`RETO ${r.numero} · +${PUNTOS_POR_RETO} PUNTOS`:r.estado==='siguiente'?`RETO ${r.numero} · SIGUIENTE`:`RETO ${r.numero}`}</small>
      <strong>${esc(r.label)}</strong><p>${esc(r.detail||'')}</p>${accion}</div></li>`;}).join('');
  const meta=`<li class="juego-reto juego-meta" data-estado="${m.campeon?'hecho':'bloqueado'}"><span class="juego-nodo" aria-hidden="true">${shellIcon(m.campeon?'trophy':'lock')}</span>
    <div class="juego-reto-caja"><small>${m.campeon?'NIVEL 4 · DESBLOQUEADO':'META'}</small><strong>${m.campeon?'Campeón':'Trofeo de campeón'}</strong><p>${m.campeon?'Tu club ya está listo para jugar.':'Completa todos los retos para ganarlo.'}</p></div></li>`;
  $('checkList').innerHTML=retos+meta;
  setShellHealth({state:m.campeon?'ok':'attention',label:m.campeon?'Club listo':`${m.hechos}/${m.total} retos`});
  if(tocaCelebrar(m,org,window.localStorage))festeja();
}
// Festejo una sola vez por club: trofeo, confeti y un botón grande.
function festeja(){
  yaCelebrado(org,window.localStorage);
  $('festejoIco').innerHTML=shellIcon('trophy');
  const colores=['var(--tos-oro)','var(--tos-ok)','var(--tos-acento,var(--tos-oro))','white'];
  $('confeti').innerHTML=Array.from({length:36},(_,i)=>`<i style="left:${(i*37)%100}%;background:${colores[i%4]};animation-delay:${(i%9)*.12}s;--giro:${(i%2?1:-1)*(180+i*17)}deg"></i>`).join('');
  $('festejo').classList.remove('hidden');$('festejoCerrar').focus();
  const cerrar=()=>$('festejo').classList.add('hidden');
  $('festejoCerrar').addEventListener('click',cerrar,{once:true});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')cerrar();},{once:true});
}
render(await rpc('v2_onboarding_readiness',{organization_id:org}));

// La liga de registro del club, para el grupo de WhatsApp de las familias.
const liga=ligaPublica('/registro/',ctx);
$('ligaTexto').textContent=liga;
$('ligaWa').href=`https://wa.me/?text=${encodeURIComponent(`Registra a tu hijo en ${nombreDelClub(ctx)}: ${liga}`)}`;
$('ligaCopiar').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(liga);$('ligaCopiar').textContent='Copiada';}catch{$('ligaCopiar').textContent='Cópiala de arriba';}setTimeout(()=>{$('ligaCopiar').textContent='Copiar liga';},2000);});
$('ligaCard').classList.remove('hidden');
