import { recortaAlPaquete } from '/v2/paquete-demo.js';
import { SUPABASE_LLAVE, SUPABASE_URL } from '../config-supabase.js';
import {createClient} from '/v2/supabase-client.js';
import {textoDelPlan,textoDelCobro} from '/v2/admin/plan.js';
import {shellIcon} from '/v2/shell.js';
import {brandingAssetUrl} from '/v2/branding.js';
import {marcadorDe,textoSubir} from '/v2/admin/juego.js';

const supabase=createClient(
  SUPABASE_URL,
  SUPABASE_LLAVE,
  {auth:{persistSession:true,autoRefreshToken:true}}
);
const $=id=>document.getElementById(id);

/* h141 · Oficina del club (fase 2, 21/12/2026). Presidencia: "parece un
   programa; quiero que parezca la administración de un club". Lo que antes
   eran un checklist permanente, tres tarjetas y siete renglones con siglas
   ahora son cuatro vestidores con lenguaje de club y lo técnico se guarda en
   el Cuarto de máquinas. Cada renglón con un paso de Primeros pasos (check)
   enseña su estado vivo a la derecha. */
const VESTIDORES=[
  {clave:'identidad',titulo:'Identidad',sub:'Así se ve el club',filas:[
    {name:'Escudo y colores',detail:'Escudo, colores y nombre de la app.',corto:'Cómo se ve el club',href:'/admin/branding/',icon:'shield',check:'escudo'},
    {name:'Datos del club',detail:'Nombre, WhatsApp y liga de la tienda.',corto:'Nombre y WhatsApp',href:'/admin/club/#club',icon:'settings'}]},
  {clave:'taquilla',titulo:'Taquilla',sub:'Así se cobra',filas:[
    {name:'Tarifario',detail:'Precios, becas, hermanos e inscripción: lo que cobra el club y lo que ven las familias.',corto:'Precios y becas',href:'/paquetes/?ver=precios',icon:'ledger',modulo:'taquilla',tarifario:'si'},
    {name:'Datos de pago',detail:'Banco, CLABE y formas de pago.',corto:'Banco y CLABE',href:'/admin/club/#cobro',icon:'cashier',check:'cobro'},
    {name:'Cuotas por categoría',detail:'La mensualidad que se le cobra a cada categoría.',corto:'Mensualidad',href:'/taquilla/?ver=montos',icon:'wallet',check:'cuotas',modulo:'taquilla',tarifario:'no'}]},
  {clave:'vestidor',titulo:'Vestidor',sub:'Quién entra y a qué',filas:[
    {name:'Staff y permisos',detail:'Llaves para profes, taquilla y dirección.',corto:'Llaves del equipo',href:'/usuarios/',icon:'userCog',check:'equipo',modulo:'usuarios'},
    {name:'Familias en el portal',detail:'Los papás ven a su Tanner, sus pagos y avisos.',corto:'Acceso de los papás',href:'/invitaciones/',icon:'users',modulo:'usuarios'}]},
  {clave:'reglamento',titulo:'Reglamento',sub:'Las reglas del club',filas:[
    {name:'Aviso y documentos',detail:'Lo que aceptan las familias al registrarse.',corto:'Lo que firman',href:'/admin/centro-tanner/',icon:'book',check:'aviso'},
    {name:'Indicaciones',detail:'Uniforme, calzado y cómo llegar al primer entrenamiento.',corto:'Primer día',href:'/admin/club/#indicaciones',icon:'list'}]}
];
const CUARTO=[
  {name:'Puertas disponibles',detail:'Qué áreas están activas en TannerOS.',href:'/modulos/',icon:'box'},
  {name:'Huella de movimientos',detail:'Quién hizo cada cambio y cuándo.',href:'/admin/auditoria/',icon:'list'},
  {name:'Miniaturas de fotos',detail:'Genera las que faltan para que las listas muestren cada rostro.',href:'/admin/fotos/',icon:'user'},
  {name:'Cambios de TannerOS',detail:'Qué se ha mejorado y cuándo.',href:'/cambios/',icon:'spark',soloDueno:true},
  {name:'Estado de TannerOS',detail:'Pruebas y salud técnica del club.',href:'/qa/',icon:'bug',modulo:'qa',soloDueno:true}
];

// Dar de alta clubes esta por encima de cualquier club, asi que este renglon
// solo aparece para quien administra la plataforma. Mientras la migracion de
// supabase/propuestas/F1_alta_de_un_club.sql no este aplicada, la RPC no
// existe y el renglon simplemente no sale.
const plataforma={name:'Portal de la plataforma',detail:'Da de alta clubes, revisa sus planes y cambia el nombre del producto.',href:'/admin/clubes/',icon:'briefcase'};
async function soyDePlataforma(){
  try{return Boolean(await rpc('v2_am_i_platform_admin'));}catch(_){return false;}
}

function show(id){['loadingView','deniedView','view'].forEach(view=>$(view)?.classList.toggle('hidden',view!==id));}
function safe(value){return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
async function rpc(name,params={}){const {data,error}=await supabase.rpc(name,params);if(error)throw error;return data;}

// El estado vivo de una ficha: palomita si ya quedó, "!" si falta.
function estadoDe(check){
  if(!check)return '';
  if(check.status==='ready')return `<span class="oficina-estado ok" title="Listo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span class="sr">Listo</span></span>`;
  return `<span class="oficina-estado ${check.status==='blocker'?'falta':'pendiente'}"><b aria-hidden="true">!</b><span class="sr">${check.status==='blocker'?'Falta':'Pendiente'}</span></span>`;
}
// Renglón de lista: lo usa el Cuarto de máquinas (lo técnico, sin juego).
function fila(item,check){
  const detalle=check&&check.detail?check.detail:item.detail;
  return `<a class="oficina-fila" href="${safe(item.href)}"><span class="oficina-ico" aria-hidden="true">${shellIcon(item.icon)}</span>`
    +`<span class="oficina-txt"><strong>${safe(item.name)}</strong><small>${safe(detalle)}</small></span><span aria-hidden="true"></span><span class="settings-arrow" aria-hidden="true"></span></a>`;
}
// Ficha grande, como el menú de un videojuego: ícono, nombre y su estado.
function ficha(item,check){
  const tono=!check?'':check.status==='ready'?' ok':' falta';
  return `<a class="oficina-ficha${tono}" href="${safe(item.href)}">${estadoDe(check)}<span class="oficina-ficha-ico" aria-hidden="true">${shellIcon(item.icon)}</span>`
    +`<strong>${safe(item.name)}</strong><small>${safe(item.corto||item.detail)}</small></a>`;
}

function renderVestidores({puede,checks,conPlan}){
  const porCodigo=new Map((checks||[]).map(c=>[c.code,c]));
  /* h143: con tarifario (paquetes), la cuota sale de ahí: "Cuotas por
     categoría" ya no es otra fuente de precios y el estado va en Tarifario.
     Sin paquetes, Tarifario abre los precios para familias de Datos del club. */
  const conTarifario=porCodigo.get('cuotas')?.mode==='tarifario';
  const grupos=VESTIDORES.map(g=>{
    const filas=g.filas.filter(puede).filter(f=>f.tarifario!=='no'||!conTarifario)
      .map(f=>f.tarifario!=='si'?f:conTarifario?{...f,check:'cuotas'}:{...f,href:'/admin/club/#costos',detail:'Lo que ven los papás en la calculadora de costos.',corto:'Lo que ven los papás',soloPresidencia:true}).filter(puede);
    if(g.clave==='identidad'&&conPlan)filas.push({name:'Tu plan',detail:'Plan, complementos, pagos, facturas y descarga de tus datos.',corto:'Pagos y facturas',href:'/admin/suscripcion/',icon:'ledger'});
    if(!filas.length)return '';
    return `<section class="oficina-grupo" aria-labelledby="g-${g.clave}"><div class="oficina-grupo-cab"><h2 id="g-${g.clave}">${safe(g.titulo)}</h2><span>${safe(g.sub)}</span></div>`
      +`<div class="oficina-fichas">${filas.map(f=>ficha(f,f.check?porCodigo.get(f.check):null)).join('')}</div></section>`;
  }).join('');
  $('vestidores').innerHTML=grupos;
}

function renderCuarto({puede,conPlataforma}){
  const filas=CUARTO.filter(puede);if(conPlataforma)filas.push(plataforma);
  $('cuartoLista').innerHTML=filas.map(f=>fila(f)).join('');
  $('cuarto').querySelector('[data-icono]').innerHTML=shellIcon('bug');
  $('cuarto').classList.toggle('hidden',!filas.length);
}

// Encabezado: escudo, nombre y cuántos son. Si falta preparar algo, un
// indicador discreto que lleva a Primeros pasos.
function renderCabecera(ctx,branding,data){
  $('clubTitulo').textContent=ctx.organization_name||'Tu club';
  const escudo=brandingAssetUrl(branding?.assets?.mark)||brandingAssetUrl(branding?.assets?.logo);
  const box=$('clubEscudo');
  if(escudo){box.innerHTML='';const img=document.createElement('img');img.src=escudo;img.alt='';box.appendChild(img);box.classList.add('con-imagen');}
  else box.textContent=(ctx.organization_name||'T').trim().charAt(0).toUpperCase();
  const s=data?.summary||{},n=v=>Number(v||0);
  const sustantivo=branding?.playerNoun?.plural||'jugadores';
  const datos=[];
  if(data?.summary)datos.push(`${n(s.players)} ${n(s.players)===1?(branding?.playerNoun?.singular||'jugador'):sustantivo}`,`${n(s.members)} en el staff`);
  datos.push(ctx.is_owner?'Presidencia':(ctx.role||'Integrante'));
  $('clubDatos').textContent=datos.join(' · ');
}

// El marcador: nivel, puntos, una barra por reto y un solo botón grande
// con el siguiente reto. Campeón: trofeo y la barra completa en oro.
function renderMarcador(data){
  const m=marcadorDe(data?.checks);
  if(!m.total)return;
  $('nivelIco').innerHTML=shellIcon(m.campeon?'trophy':'ball');
  $('nivelNum').textContent=`NIVEL ${m.nivel}`;$('nivelNombre').textContent=m.nombre;
  $('nivelPuntos').textContent=m.puntos.toLocaleString('es-MX');
  const barra=$('nivelBarra');
  barra.innerHTML=m.retos.map(r=>`<i data-estado="${r.estado}"></i>`).join('');
  barra.setAttribute('aria-label',`${m.hechos} de ${m.total} retos completados`);
  $('nivelLema').textContent=m.campeon?`${m.lema} ${m.hechos} de ${m.total} retos completados.`:`${m.hechos} de ${m.total} retos · ${textoSubir(m)}.`;
  const boton=$('retoBoton');
  if(m.siguiente){
    boton.href=m.siguiente.href||'/admin/onboarding/';
    boton.querySelector('.juego-boton-ico').innerHTML=shellIcon('play');
    $('retoNombre').textContent=m.siguiente.label;boton.classList.remove('hidden');
    $('retosVer').textContent='Ver todos los retos';
  }else $('retosVer').textContent='Ver tu camino de campeón';
  const cab=document.querySelector('.oficina-cab');cab.dataset.campeon=m.campeon?'si':'no';
  $('marcador').classList.remove('hidden');
}

// Tu plan: sólo para clubes con plan de venta (Tannery tiene uno interno).
function renderPlan(p){
  if(!p||!p.forSale)return;
  const t=textoDelPlan(p);
  $('planName').textContent=p.plan||'Plan';$('planPrice').textContent=t.precio;$('planUso').textContent=t.texto;
  $('planBar').style.width=`${t.barra}%`;$('planCard').dataset.tono=t.tono;
  $('planDocs').textContent=t.docs;$('planDocs').classList.toggle('hidden',!t.docs);
  $('planCard').classList.remove('hidden');
}

// La mensualidad del mes con TannerOS: cuánto, para cuándo y a dónde pagar.
function renderCobro(c){
  const t=textoDelCobro(c);if(!t)return;
  $('planCobro').dataset.tono=t.tono;$('planCobroTitulo').textContent=t.titulo;$('planCobroDetalle').textContent=t.detalle;
  $('planCobroPagar').textContent=t.pagarA;$('planCobroPagar').classList.toggle('hidden',!t.pagarA);
  $('planCobro').classList.remove('hidden');
}

async function boot(){
  const {data:{session}}=await supabase.auth.getSession();if(!session){location.href='/';return;}
  const contexts=await rpc('v2_my_context');
  if(!contexts?.length){$('deniedText').textContent='Tu llave todavía no pertenece a un club.';show('deniedView');return;}
  const ctx=contexts[0],modules=recortaAlPaquete(ctx,await rpc('v2_my_navigation',{organization_id:ctx.organization_id})),admin=modules.find(module=>module.module_code==='admin');
  if(!admin?.enabled||!admin?.can_read){$('deniedText').textContent='Tu llave no abre la Oficina del club.';show('deniedView');return;}
  $('orgName').textContent=ctx.organization_name||'';$('roleBadge').textContent=ctx.is_owner?'Presidencia':(ctx.role||'Integrante');
  const allowed=new Set(modules.filter(module=>module.enabled&&module.can_read).map(module=>module.module_code));
  const esPresidencia=ctx.role==='Presidencia';
  const puede=f=>(!f.modulo||allowed.has(f.modulo))&&(!f.soloPresidencia||esPresidencia)&&(!f.soloDueno||ctx.is_owner);
  const [readiness,plan,branding,conPlataforma]=await Promise.all([
    rpc('v2_onboarding_readiness',{organization_id:ctx.organization_id}).catch(()=>null),
    rpc('v2_my_plan',{organization_id:ctx.organization_id}).catch(()=>null),
    rpc('v2_branding',{organization_id:ctx.organization_id}).catch(()=>null),
    soyDePlataforma()]);
  renderCabecera(ctx,branding,readiness);
  renderMarcador(readiness);
  renderVestidores({puede,checks:readiness?.checks,conPlan:Boolean(plan?.forSale)});
  renderCuarto({puede,conPlataforma});
  try{renderPlan(plan);}catch(_){}
  // Mejorar plan (h217): el dueño arma su plan, paga y Mi Club FC lo confirma.
  if(plan?.forSale&&(ctx.is_owner||esPresidencia)){const b=$('planMejorar');b.classList.remove('hidden');
    import('/v2/admin/mejorar-plan.js').then(m=>m.instalaMejorarPlan({supabase,ctx,boton:b,abrir:new URLSearchParams(location.search).get('plan')==='1'})).catch(()=>b.classList.add('hidden'));}
  try{renderCobro(await rpc('v2_my_club_invoice',{organization_id:ctx.organization_id}));}catch(_){}
  show('view');
}

boot().catch(error=>{$('deniedText').textContent=error.message||'No pudimos abrir la Oficina del club.';show('deniedView');});
