import { recortaAlPaquete } from '/v2/paquete-demo.js';
import {supabase,rpc,renderShell} from '/v2/shell.js?v=20261229o';
import {loadAndApplyBranding,pintaMarcaGuardada} from '/v2/branding.js';
import '/v2/smart-select.js';
import {iniciarUsoStaff} from '/v2/analitica-uso.js';

/* Toda pantalla del menú va aquí: la que falta se cuenta como Inicio en el uso
   (le pasó a Mensajes, Dinero y otras siete hasta el 26/12/2026). Lo vigila
   scripts/qa-analitica-uso.mjs. */
const FINAL_ROUTES=[
  ['/mensajes/','mensajes','Mensajes'],
  ['/dinero/','dinero','Dinero'],
  ['/metricas/','metricas','Métricas'],
  ['/encuestas/','encuestas','Encuestas'],
  ['/preventas/','preventas','Preventas'],
  ['/estacionamiento/','estacionamiento','Estacionamiento'],
  ['/invitaciones/','invitaciones','Familias en el portal'],
  ['/live/','live','Tanner LIVE'],
  ['/admin/centro-tanner/','centro_tanner','Centro Tanner'],
  ['/admin/auditoria/','admin','Auditoría'],
  ['/admin/branding/','admin','Marca y apariencia'],
  ['/admin/club/','admin','Configuración del club'],
  ['/admin/onboarding/','admin','Primeros pasos'],
  ['/formacion/','formacion','Formación'],
  ['/candidatos/','candidatos','Candidatos'],
  ['/staff/','staff','Staff'],
  ['/produccion/','tienda','Producción'],
  ['/jugadores/importar/','jugadores','Importar jugadores'],
  ['/jugadores/','jugadores','Jugadores'],
  ['/asistencia/','asistencia','Asistencia'],
  ['/becas/','becas','Becas'],
  ['/ideas/','ideas','Ideas'],
  ['/marketing/crecer/','crecer','Crecer'],
  ['/marketing/planificacion/','planificacion','Planificación anual'],
  ['/marketing/beneficios/','beneficios','Beneficios'],
  ['/marketing/','marketing','Marketing'],
  ['/cambios/','cambios','Cambios'],
  ['/visorias/','visorias','Visorías'],
  ['/cumpleanos/','cumpleanos','Cumpleaños'],
  ['/partidos/','partidos','Partidos'],
  ['/calendario/','calendario','Calendario'],
  ['/operacion/academias/','academias','Academias'],
  ['/prospectos/','prospectos','Fichajes'],
  ['/scouting/','scouting','Scouting'],
  ['/operacion/programas/','cursosVerano','Programas y eventos'],
  ['/pedidos/','tienda','Tienda'],
  ['/captura/','tienda','Tienda'],
  ['/catalogo/','catalogo','Tienda'],
  ['/taquilla/','taquilla','Taquilla'],
  ['/contabilidad/','contabilidad','Contabilidad'],
  ['/patrocinadores/','patrocinadores','Patrocinadores'],
  ['/utileria/','utileria','Utilería'],
  ['/usuarios/','usuarios','Usuarios'],
  ['/qa/','qa','QA'],
  ['/admin/','admin','Administración'],
  ['/modulos/','inicio','Módulos'],
  ['/club/','club','Club'],
  ['/direccion/','direccion','Dirección'],
  ['/finanzas/','finanzas','Finanzas']
];
function canonicalPath(pathname=location.pathname){
  const path=String(pathname||'/');
  if(path==='/v2'||path==='/v2/')return '/';
  if(path==='/v2/programas'||path.startsWith('/v2/programas/'))return path.replace(/^\/v2\/programas(?=\/|$)/,'/operacion/programas');
  if(path==='/v2/academias'||path.startsWith('/v2/academias/'))return path.replace(/^\/v2\/academias(?=\/|$)/,'/operacion/academias');
  if(path.startsWith('/v2/'))return path.slice(3)||'/';
  return path;
}
function canonicalHref(value){
  // blob: y data: son descargas armadas en la página (plantillas, CSV): su
  // "ruta" no es una ruta del sitio y reescribirla rompe la descarga.
  if(!value||value.startsWith('#')||value.startsWith('mailto:')||value.startsWith('tel:')||value.startsWith('javascript:')||value.startsWith('blob:')||value.startsWith('data:'))return value;
  try{const u=new URL(value,location.origin);if(u.origin!==location.origin)return value;const p=canonicalPath(u.pathname);return `${p}${u.search}${u.hash}`;}catch{return value;}
}
function meta(){const path=canonicalPath(location.pathname),normalized=path==='/'?'/':(path.endsWith('/')?path:`${path}/`),row=FINAL_ROUTES.find(([prefix])=>normalized.startsWith(prefix));return row?{active:row[1],title:row[2]}:{active:'inicio',title:'TannerOS'};}
function ensureCss(href,id){if(document.getElementById(id))return;const link=document.createElement('link');link.id=id;link.rel='stylesheet';link.href=href;document.head.appendChild(link);}
function cleanText(value){
  return String(value??'')
    .replace(/TannerOS\s+(?:v(?:ersion)?\s*)?2(?:\.0)?/gi,'TannerOS')
    .replace(/TANNEROS\s*2\.0/gi,'TANNEROS')
    .replace(/\bCORE\s+V2\b/gi,'GESTIÓN')
    .replace(/\bCONTROL\s+V2\b/gi,'CONTROL')
    .replace(/\bV2(?:\.0)?\b/gi,'')
    .replace(/perfil\s+can[oó]nico/gi,'información completa')
    .replace(/datos?\s+can[oó]nicos?/gi,'información actualizada')
    .replace(/backend\s+can[oó]nico/gi,'información actualizada')
    .replace(/\bcan[oó]nic[oa]s?\b/gi,'principal')
    .replace(/\blegacy\b/gi,'anterior')
    .replace(/\bsaas\b/gi,'TannerOS')
    .replace(/\bledger\b/gi,'movimientos')
    .replace(/\bbackend\b/gi,'servicio')
    .replace(/\bpipeline\b/gi,'seguimiento')
    .replace(/\broster\b/gi,'lista')
    .replace(/\bslug\b/gi,'nombre del enlace')
    .replace(/\blocale\b/gi,'formato regional')
    .replace(/[ \t]{2,}/g,' ');
}
function normalizeNode(root=document){
  const scope=root?.querySelectorAll?root:document;scope.querySelectorAll?.('a[href]').forEach(a=>{const old=a.getAttribute('href'),next=canonicalHref(old);if(next&&next!==old)a.setAttribute('href',next);});
  const base=root?.nodeType===Node.DOCUMENT_NODE?root.documentElement:root;if(base){const walker=document.createTreeWalker(base,NodeFilter.SHOW_TEXT);let node;while((node=walker.nextNode())){if(node.parentElement?.closest('script,style,code,pre'))continue;const next=cleanText(node.nodeValue);if(next!==node.nodeValue)node.nodeValue=next;}}
  document.title=cleanText(document.title);
}
function buildFrame(){
  if(document.querySelector('.tos-layout')||document.getElementById('tosUnifiedSidebar'))return;
  document.body.classList.add('tos-unified-shell','tos-body');
  const aside=document.createElement('aside');aside.id='tosUnifiedSidebar';aside.className='tos-sidebar tos-experience-sidebar';aside.innerHTML='<div class="tos-brand"><div class="tos-brand-mark">T</div><div><strong>TannerOS</strong><small><span id="sidebarName">Usuario</span> · <span id="sidebarRole">Rol</span></small><small class="tos-version" data-brand-name></small></div></div><nav id="sidebarNav" class="tos-nav"></nav><div class="tos-sidebar-bottom"><button id="shellSignOut" class="tos-signout" type="button">Salir del vestidor</button></div>';
  const backdrop=document.createElement('div');backdrop.id='shellNavBackdrop';backdrop.className='tos-nav-backdrop tos-experience-backdrop';
  const header=document.createElement('header');header.id='tosUnifiedTopbar';header.className='tos-topbar tos-experience-topbar';header.innerHTML='<div class="tos-top-left"><button id="shellMenuToggle" class="tos-menu-toggle" type="button" aria-label="Abrir menú"><span class="tos-icon tos-icon-menu" aria-hidden="true"></span></button><span id="shellTitle" class="tos-page-title">TannerOS</span></div><div class="tos-search-wrap"><div class="tos-search-box"><span class="tos-icon tos-icon-search" aria-hidden="true"></span><input id="shellSearch" type="search" placeholder="Buscar en todo TannerOS..." autocomplete="off"><kbd>Ctrl K</kbd></div><div id="shellSearchResults" class="tos-search-results hidden"></div></div><div class="tos-top-right"><span id="shellHealth" class="tos-health" data-state="ok"><i></i><span>Todo en orden</span></span><span id="shellRole" class="tos-role">Rol</span></div>';
  document.body.prepend(header);document.body.prepend(backdrop);document.body.prepend(aside);
  // La barra aquí es fija: el contenido deja arriba lo que la barra MIDE de
  // verdad, no un número fijo. Con 126px fijos, en iPhone (franja de la hora +
  // aire, 19/10/2026) la barra tapaba el inicio de la pantalla: la fecha de
  // Asistencia quedaba escondida.
  const mide=()=>document.documentElement.style.setProperty('--tos-barra',`${Math.ceil(header.getBoundingClientRect().height)}px`);
  mide();
  try{new ResizeObserver(mide).observe(header,{box:'border-box'});}catch(e){addEventListener('resize',mide);}
}
function installObserver(){if(document.documentElement.dataset.tosNormalizeObserver==='1')return;document.documentElement.dataset.tosNormalizeObserver='1';const observer=new MutationObserver(mutations=>mutations.forEach(m=>m.addedNodes.forEach(node=>{if(node.nodeType===Node.ELEMENT_NODE||node.nodeType===Node.TEXT_NODE)normalizeNode(node);})));observer.observe(document.body,{childList:true,subtree:true});}
async function boot(){
  // Estas versiones deben ir en sync con los <link> del HTML: ensureCss sólo
  // checa por id, y los <link> del HTML no lo llevan, así que si aquí queda una
  // versión vieja se inyecta una segunda copia que gana por orden en el head.
  ensureCss('/icons.css?v=20260907a','tosIconsCss');ensureCss('/polish.css?v=20261229o','tosPolishCss');ensureCss('/v2/shell.css?v=20261229o','tosShellCss');ensureCss('/v2/experience.css?v=20261229o','tosExperienceCss');ensureCss('/v2/production.css?v=20261229o','tosProductionCss');
  pintaMarcaGuardada();
  const {data:{session}}=await supabase.auth.getSession();if(!session){location.href='/';return;}
  const rows=await rpc('v2_my_context');if(!rows?.length){location.href='/';return;}
  const ctx=rows[0],navigation=recortaAlPaquete(ctx,await rpc('v2_my_navigation',{organization_id:ctx.organization_id})),nativeShell=Boolean(document.querySelector('.tos-layout')),page=meta();
  if(!nativeShell){buildFrame();renderShell({ctx,navigation,active:page.active,title:page.title});pintaMarcaGuardada();}
  // Analítica de uso (docs/medicion): sólo staff, módulo del menú, con permiso.
  iniciarUsoStaff({role:ctx.role,isOwner:ctx.is_owner,modulo:page.active,organizationId:ctx.organization_id,rpc});
  try{await loadAndApplyBranding(supabase,ctx.organization_id);}catch(error){console.warn('branding',error);}
  normalizeNode(document);installObserver();
  // Jalar para actualizar y selector deslizante en todas las pantallas (25/11/2026).
  import('/v2/gestos.js').then(m=>m.activaGestos(ctx)).catch(()=>{});
}
boot().catch(error=>{console.error('TannerOS shell',error);});
