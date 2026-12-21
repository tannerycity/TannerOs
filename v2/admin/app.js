import {createClient} from '/v2/supabase-client.js';
import {textoDelPlan,textoDelCobro} from '/v2/admin/plan.js';

const supabase=createClient(
  'https://pacnegivzgxpanphrnwp.supabase.co',
  'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',
  {auth:{persistSession:true,autoRefreshToken:true}}
);
const $=id=>document.getElementById(id);

const settings=[
  {module:'admin',name:'Datos del club',detail:'Nombre, región, moneda y plan.',href:'/admin/club/',symbol:'TC'},
  // Sólo para clubes con plan de venta (h141): Tannery tiene plan interno y
  // veía "Plan de Mi Club FC".
  {module:'admin',name:'Mi plan',detail:'Tu plan, complementos, pagos, facturas y descarga de tus datos.',href:'/admin/suscripcion/',symbol:'MP',soloConPlan:true},
  {module:'admin',name:'Puertas disponibles',detail:'Revisa qué áreas están activas en TannerOS.',href:'/modulos/',symbol:'MO'},
  {module:'admin',name:'Huella de movimientos',detail:'Consulta quién hizo cada cambio y cuándo.',href:'/admin/auditoria/',symbol:'HI'},
  {module:'admin',name:'Miniaturas de fotos',detail:'Genera las miniaturas que faltan para que las listas muestren cada rostro.',href:'/admin/fotos/',symbol:'FT'},
  {module:'qa',name:'Estado de TannerOS',detail:'Pruebas y salud técnica del club.',href:'/qa/',symbol:'OK'}
];

// Dar de alta clubes esta por encima de cualquier club, asi que este renglon
// solo aparece para quien administra la plataforma. Mientras la migracion de
// supabase/propuestas/F1_alta_de_un_club.sql no este aplicada, la RPC no
// existe y el renglon simplemente no sale.
const plataforma={module:'admin',name:'Portal de la plataforma',detail:'Da de alta clubes, revisa sus planes y cambia el nombre del producto.',href:'/admin/clubes/',symbol:'PF'};
async function soyDePlataforma(){
  try{return Boolean(await rpc('v2_am_i_platform_admin'));}catch(_){return false;}
}

function show(id){['loadingView','deniedView','view'].forEach(view=>$(view)?.classList.toggle('hidden',view!==id));}
function safe(value){return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
async function rpc(name,params={}){const {data,error}=await supabase.rpc(name,params);if(error)throw error;return data;}

function renderSettings(allowed,conPlataforma=false,conPlan=false){
  const list=$('settingsList');list.innerHTML='';
  const filas=settings.filter(item=>(item.module==='admin'||allowed.has(item.module))&&(!item.soloConPlan||conPlan));
  if(conPlataforma)filas.push(plataforma);
  filas.forEach(item=>{
    const link=document.createElement('a');link.href=item.href;link.className='settings-row';
    link.innerHTML=`<span class="settings-symbol" aria-hidden="true">${safe(item.symbol)}</span><span class="settings-copy"><strong>${safe(item.name)}</strong><small>${safe(item.detail)}</small></span><span class="settings-arrow" aria-hidden="true"></span>`;
    list.appendChild(link);
  });
}

function renderReadiness(data){
  const percent=Math.max(0,Math.min(100,Number(data?.percent||0))),checks=Array.isArray(data?.checks)?data.checks:[];
  $('readinessPercent').textContent=`${percent}%`;
  $('setupProgress').textContent=`${Number(data?.ready||0)} de ${Number(data?.total||0)} pasos listos.`;
  const order={blocker:0,warning:1,ready:2};
  const pending=[...checks].sort((a,b)=>(order[a.status]??3)-(order[b.status]??3)).find(check=>check.status!=='ready');
  const panel=$('nextPanel'),action=$('nextAction');
  if(!pending){
    panel.dataset.state='ready';$('nextTitle').textContent='El club está listo para jugar';
    $('nextDetail').textContent='No hay configuraciones urgentes. Puedes entrar al vestidor con tranquilidad.';
    action.classList.add('hidden');return;
  }
  panel.dataset.state=pending.status==='blocker'?'needed':'attention';
  $('nextTitle').textContent=pending.label||'Hay algo por preparar';
  $('nextDetail').textContent=pending.detail||'Completa este punto para dejar el club listo.';
  action.href=pending.href||'/admin/onboarding/';action.textContent=pending.cta||(pending.status==='blocker'?'Completar ahora':'Revisar ahora');action.classList.remove('hidden');
}

function renderReadinessFallback(){
  $('readinessPercent').textContent='—';$('setupProgress').textContent='Entra a Primeros pasos para revisar el avance.';
  $('nextPanel').dataset.state='attention';$('nextTitle').textContent='Revisa la preparación del club';
  $('nextDetail').textContent='Tu checklist conserva todos los puntos necesarios para operar.';
  $('nextAction').href='/admin/onboarding/';$('nextAction').textContent='Ver preparación';$('nextAction').classList.remove('hidden');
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
  const ctx=contexts[0],modules=await rpc('v2_my_navigation',{organization_id:ctx.organization_id}),admin=modules.find(module=>module.module_code==='admin');
  if(!admin?.enabled||!admin?.can_read){$('deniedText').textContent='Tu llave no abre el Club House.';show('deniedView');return;}
  $('orgName').textContent=ctx.organization_name||'';$('roleBadge').textContent=ctx.is_owner?'Presidencia':(ctx.role||'Integrante');
  const allowed=new Set(modules.filter(module=>module.enabled&&module.can_read).map(module=>module.module_code));
  let plan=null;try{plan=await rpc('v2_my_plan',{organization_id:ctx.organization_id});}catch(_){}
  renderSettings(allowed,await soyDePlataforma(),Boolean(plan?.forSale));$('usersDoor').classList.toggle('hidden',!allowed.has('usuarios'));
  try{renderReadiness(await rpc('v2_onboarding_readiness',{organization_id:ctx.organization_id}));}catch{renderReadinessFallback();}
  try{renderPlan(plan);}catch(_){}
  try{renderCobro(await rpc('v2_my_club_invoice',{organization_id:ctx.organization_id}));}catch(_){}
  show('view');
}

boot().catch(error=>{$('deniedText').textContent=error.message||'No pudimos abrir el Club House.';show('deniedView');});
