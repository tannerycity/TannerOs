import {bootstrapProtectedShell,rpc,$,moduleAccess,setShellHealth,shellIcon} from '/v2/shell.js';
import {indicacionesDeTexto,problemaConIndicaciones} from '/v2/indicaciones.js';
import {montaMision,modoTodoJunto} from '/v2/admin/mision.js';
const boot=await bootstrapProtectedShell({active:'admin',title:'Datos del club'});if(!boot)throw new Error('No access');
const {ctx,navigation}=boot,org=ctx.organization_id,canWrite=moduleAccess(navigation,'admin',true);let current=null;
if(ctx.role!=='Presidencia')document.getElementById('costos')?.remove();
muestraSeccion();
function msg(text='',type='error'){const el=$('orgMessage');el.textContent=text;el.dataset.type=type;el.classList.toggle('hidden',!text);}
// h141: el plan salía con sus claves técnicas ("internal", "active").
const ESTADO_PLAN={active:'Activo',trialing:'En prueba',past_due:'Pago atrasado',canceled:'Cancelado',cancelled:'Cancelado',paused:'En pausa',incomplete:'Por completar'};
const esInterno=plan=>plan?.provider==='internal'||/^internal/.test(String(plan?.code||''));
function planDetalle(plan){return esInterno(plan)?'Sin cobro mensual.':'';}
function populate(data){current=data;$('orgNameInput').value=data.name||'';$('legalNameInput').value=data.legalName||'';$('timezoneInput').value=data.timezone||'America/Mexico_City';$('localeInput').value=data.locale||'es-MX';$('currencyInput').value=data.currency||'MXN';$('regionResumen').textContent=`${String(data.timezone||'America/Mexico_City').split('/').pop().replace(/_/g,' ')} · ${data.currency||'MXN'}`;$('orgSlug').textContent=data.slug||'—';$('planName').textContent=esInterno(data.plan)?'Plan interno del club':(data.plan?.name||'Sin plan');$('planMeta').textContent=planDetalle(data.plan);$('planMeta').classList.toggle('hidden',!planDetalle(data.plan));$('planStatus').textContent=ESTADO_PLAN[data.plan?.status]||(data.plan?.status?'Por revisar':'Sin plan activo');$('saveOrg').disabled=!canWrite;if(!canWrite){$('saveOrg').textContent='Solo lectura';[...$('orgForm').elements].forEach(el=>{if(el.id!=='saveOrg')el.disabled=true;});}setShellHealth({state:data.plan?.status==='active'?'ok':'attention',label:data.plan?.status==='active'?'Plan activo':'Revisar suscripción'});}
async function load(){populate(await rpc('v2_organization_settings',{organization_id:org}));}
async function guardaOrg(){if(!canWrite)return 'Solo lectura.';try{const currency=$('currencyInput').value.trim().toUpperCase();const locale=$('localeInput').value.trim(),timezone=$('timezoneInput').value.trim(),name=$('orgNameInput').value.trim();if(name.length<2)throw new Error('Captura el nombre del club.');if(!/^[A-Z]{3}$/.test(currency))throw new Error('Escribe la moneda con tres letras, por ejemplo MXN.');if(!/^[a-z]{2}(-[A-Z]{2})?$/.test(locale))throw new Error('Usa un formato regional como es-MX.');if(!timezone)throw new Error('Captura una zona horaria válida.');await rpc('v2_update_organization_settings',{organization_id:org,name,legal_name:$('legalNameInput').value.trim()||null,timezone,locale,currency});await load();return true;}catch(err){return err.message||'No se pudo guardar.';}}
$('orgForm').addEventListener('submit',async e=>{e.preventDefault();if(!canWrite)return;const btn=$('saveOrg');btn.disabled=true;msg();const r=await guardaOrg();btn.disabled=!canWrite;if(r===true)msg('Configuración guardada con trazabilidad.','success');else msg(r);});await load();
// Contacto y llaves. Va por v2_club_config y no por v2_organization_settings
// porque estos dos datos los tiene que poder leer tambien quien no administra:
// la edge function que arma las contrasenas y el portal de familias.
function clubMsg(text='',type='error'){const el=$('clubMessage');el.textContent=text;el.dataset.type=type;el.classList.toggle('hidden',!text);}
function muestraEjemplo(){const p=($('prefixInput').value.trim().toUpperCase().replace(/[^A-Z0-9]/g,'')||'TC').slice(0,6);$('prefixSample').textContent=`${p}\u2026${p}00`;}
async function cargaClub(){
  const cfg=await rpc('v2_club_config',{organization_id:org});
  $('whatsappInput').value=cfg?.whatsapp||'';
  $('prefixInput').value=cfg?.passwordPrefix||'';
  $('storeUrlInput').value=cfg?.storeUrl||'';
  muestraEjemplo();
  $('saveClub').disabled=!canWrite;
  if(!canWrite){$('saveClub').textContent='Solo lectura';[...$('clubForm').elements].forEach(el=>{if(el.id!=='saveClub')el.disabled=true;});}
}
$('prefixInput').addEventListener('input',muestraEjemplo);
async function guardaClub(){
  if(!canWrite)return 'Solo lectura.';
  try{
    const whatsapp=$('whatsappInput').value.replace(/\D/g,'');
    const prefijo=$('prefixInput').value.trim().toUpperCase();
    // wa.me exige lada de pais: un numero de 10 digitos abre una conversacion
    // vacia y la familia cree que aviso al club.
    if(whatsapp&&whatsapp.length===10)throw new Error('Falta la lada de país. Para México escribe 52 y luego los 10 dígitos.');
    if(whatsapp&&(whatsapp.length<11||whatsapp.length>15))throw new Error('El WhatsApp necesita entre 11 y 15 números, con lada de país.');
    if(prefijo&&!/^[A-Z0-9]{2,6}$/.test(prefijo))throw new Error('El prefijo va de 2 a 6 letras o números, por ejemplo TC.');
    const tienda=$('storeUrlInput').value.trim();
    if(tienda&&!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(tienda))throw new Error('La liga de la tienda debe empezar con https:// y traer un dominio válido.');
    await rpc('v2_update_club_config',{organization_id:org,whatsapp:whatsapp||null,password_prefix:prefijo||null,store_url:tienda||null});
    await cargaClub();
    return true;
  }catch(err){return err.message||'No se pudo guardar.';}
}
$('clubForm').addEventListener('submit',async e=>{
  e.preventDefault();if(!canWrite)return;
  const btn=$('saveClub');btn.disabled=true;clubMsg();
  const r=await guardaClub();btn.disabled=!canWrite;
  if(r===true)clubMsg('Contacto y llaves guardados.','success');else clubMsg(r);
});
await cargaClub();

// Datos para que te paguen: banco, CLABE y titular. Los usan los mensajes de
// cobro y la tienda (paymentInstructions). La CLABE se valida aquí (dígito
// verificador) y otra vez en el servidor.
export function clabeValida(v){const d=String(v||'').replace(/\D/g,'');if(d.length!==18)return false;const w=[3,7,1];let s=0;for(let i=0;i<17;i++)s+=(Number(d[i])*w[i%3])%10;return (10-(s%10))%10===Number(d[17]);}
function payMsg(text='',type='error'){const el=$('payMessage');el.textContent=text;el.dataset.type=type;el.classList.toggle('hidden',!text);}
async function cargaPago(){
  const cfg=await rpc('v2_club_config',{organization_id:org});const pi=cfg?.paymentInstructions||{};
  $('payBank').value=pi.transfer?.bank||'';$('payClabe').value=pi.transfer?.clabe||'';$('payHolder').value=pi.transfer?.holder||'';
  const metodos=new Set(pi.methods||[]);document.querySelectorAll('.pay-metodos input').forEach(c=>{c.checked=metodos.has(c.value);});
  if(!canWrite){[...$('payForm').elements].forEach(el=>{el.disabled=true;});$('savePay').textContent='Solo lectura';}
}
async function guardaPago(){
  if(!canWrite)return 'Solo lectura.';
  const clabe=$('payClabe').value.replace(/\D/g,''),bank=$('payBank').value.trim(),holder=$('payHolder').value.trim();
  const methods=[...document.querySelectorAll('.pay-metodos input:checked')].map(c=>c.value);
  if(clabe&&!clabeValida(clabe))return 'Esa CLABE no es válida: revisa los 18 dígitos.';
  if(clabe&&(!bank||!holder))return 'Con la CLABE van el banco y el titular de la cuenta.';
  try{await rpc('v2_update_payment_info',{organization_id:org,info:{bank,clabe,holder,methods}});await cargaPago();return true;}
  catch(err){return err.message||'No se pudo guardar.';}
}
$('payForm').addEventListener('submit',async e=>{
  e.preventDefault();if(!canWrite)return;payMsg();
  const btn=$('savePay');btn.disabled=true;
  const r=await guardaPago();btn.disabled=!canWrite;
  if(r===true)payMsg('Datos de pago guardados.','success');else payMsg(r);
});
await cargaPago();

// Indicaciones al registrarse (s4): lo que la familia lee al terminar su
// registro (uniforme, calzado…). Una por renglón; el servidor guarda hasta 6.
function notesMsg(text='',type='error'){const el=$('notesMessage');el.textContent=text;el.dataset.type=type;el.classList.toggle('hidden',!text);}
async function cargaIndicaciones(){
  const notas=await rpc('v2_registration_notes',{organization_id:org});
  $('notesInput').value=(Array.isArray(notas)?notas:[]).join('\n');
  if(!canWrite){$('notesInput').disabled=true;$('saveNotes').disabled=true;$('saveNotes').textContent='Solo lectura';}
}
async function guardaIndicaciones(){
  if(!canWrite)return 'Solo lectura.';
  const notas=indicacionesDeTexto($('notesInput').value),problema=problemaConIndicaciones(notas);
  if(problema)return problema;
  try{await rpc('v2_update_registration_notes',{organization_id:org,notes:notas});await cargaIndicaciones();return true;}
  catch(err){return err.message||'No se pudo guardar.';}
}
$('notesForm').addEventListener('submit',async e=>{
  e.preventDefault();if(!canWrite)return;notesMsg();
  const btn=$('saveNotes');btn.disabled=true;
  const r=await guardaIndicaciones();btn.disabled=!canWrite;
  if(r===true)notesMsg('Indicaciones guardadas. Ya salen al terminar el registro.','success');else notesMsg(r);
});
try{await cargaIndicaciones();}catch(_){}

// Costos (h22-h23, 20/10/2026): editor estilo Apple en su propio módulo.
// Sólo Presidencia ve y edita los costos (h24); la base también lo exige.
// Los demás ni ven la sección: la calculadora pública /costos sigue para todos.
if(ctx.role!=='Presidencia'){$('costos')?.remove();}
else{
  // h142: con tarifario, los precios viven en Paquetes (una sola fuente) y aquí sólo se avisa.
  const tarifario=await rpc('v2_club_packages',{organization_id:org}).then(r=>r?.tariff).catch(()=>null);
  if(tarifario){$('costos').innerHTML=`<div class="tos-panel-head"><div><h2>Precios</h2><p class="org-muted">Tus precios se editan en <b>Paquetes</b> (${String(tarifario.name||'Tarifario').replace(/[&<>"']/g,'')}). Lo que guardes ahí es lo que se cobra y lo que ven las familias en <a href="/costos/" target="_blank" rel="noopener">/costos</a>.</p></div></div><a class="primary org-ir-tarifario" id="irTarifario" href="/paquetes/?ver=precios">Ir a Paquetes</a>`;}
  else{try{const {montaCostos}=await import('/v2/admin/club/costos.js');await montaCostos({rpc,org,canWrite,$})();}
  catch(_){const el=$('costosMessage');el.textContent='No se pudieron cargar los costos. Recarga la página.';el.classList.remove('hidden');}}
}
// h141 · Una parte a la vez (21/12/2026). Antes eran cinco formularios
// apilados con cinco botones de Guardar. Ahora las pestañas de arriba enseñan
// sólo la parte que se eligió; la liga (#cobro, #costos…) abre directo ahí.
function muestraSeccion(){
  const tabs=[...document.querySelectorAll('#orgTabs [data-tab]')].filter(t=>document.getElementById(t.dataset.tab));
  document.querySelectorAll('#orgTabs [data-tab]').forEach(t=>{if(!document.getElementById(t.dataset.tab))t.remove();});
  const pedida=location.hash.slice(1),actual=tabs.some(t=>t.dataset.tab===pedida)?pedida:'club';
  document.querySelectorAll('[data-seccion]').forEach(el=>{el.hidden=el.dataset.seccion!==actual;});
  tabs.forEach(t=>{if(t.dataset.tab===actual)t.setAttribute('aria-current','page');else t.removeAttribute('aria-current');});
  document.querySelector('.org-grid')?.setAttribute('data-actual',actual);
}
window.addEventListener('hashchange',()=>{muestraSeccion();window.scrollTo({top:0});});
muestraSeccion();

// Misiones (24/12/2026): cada parte de Datos del club se configura como en un
// videojuego, un paso a la vez. La Oficina abre la parte con su liga
// (#club, #cobro, #indicaciones). "Ver todo junto" deja las pestañas de antes.
function misionDeDatos(){
  if(!canWrite||modoTodoJunto())return;
  const seccion=location.hash.slice(1)||'club';
  const lab=id=>$(id)?.closest('label');
  const digitos=v=>String(v||'').replace(/\D/g,'');
  const MISIONES={
    club:{titulo:'Datos del club',icono:'settings',guardar:async()=>{const r=await guardaOrg();return r===true?guardaClub():r;},pasos:[
      {id:'nombre',titulo:'¿Cómo se llama tu club?',ayuda:'El nombre legal es opcional: solo si facturas con otro nombre.',icono:'shield',
       nodos:()=>[lab('orgNameInput'),lab('legalNameInput')],
       listo:()=>$('orgNameInput').value.trim().length>=2,resumen:()=>$('orgNameInput').value.trim(),
       valida:()=>$('orgNameInput').value.trim().length<2?'Escribe el nombre del club.':null},
      {id:'whatsapp',titulo:'El WhatsApp del club',ayuda:'Es el número que abren las familias desde el portal. Con lada de país: 52 y los 10 dígitos.',icono:'chat',
       nodos:()=>[lab('whatsappInput')],
       listo:()=>digitos($('whatsappInput').value).length>=11,resumen:()=>digitos($('whatsappInput').value)||'Falta',
       valida:()=>{const w=digitos($('whatsappInput').value);if(w.length===10)return 'Falta la lada de país. Para México escribe 52 y luego los 10 dígitos.';if(w&&(w.length<11||w.length>15))return 'El WhatsApp necesita entre 11 y 15 números, con lada de país.';return null;}},
      {id:'llaves',titulo:'Las contraseñas de las familias',ayuda:'Con 2 a 6 letras, por ejemplo las iniciales del club.',icono:'lock',
       nodos:()=>[lab('prefixInput')],
       listo:()=>!!$('prefixInput').value.trim(),resumen:()=>$('prefixInput').value.trim().toUpperCase()||'Falta',
       valida:()=>{const p=$('prefixInput').value.trim().toUpperCase();return p&&!/^[A-Z0-9]{2,6}$/.test(p)?'El prefijo va de 2 a 6 letras o números, por ejemplo TC.':null;}},
      {id:'tienda',titulo:'¿Tienes tienda en línea?',ayuda:'Opcional. Si no tienes, déjalo vacío y termina la misión.',icono:'bag',
       nodos:()=>[lab('storeUrlInput')],
       listo:()=>true,resumen:()=>$('storeUrlInput').value.trim().replace(/^https:\/\//,'')||'Sin tienda',
       valida:()=>{const t=$('storeUrlInput').value.trim();return t&&!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(t)?'La liga de la tienda debe empezar con https:// y traer un dominio válido.':null;}},
    ]},
    cobro:{titulo:'Datos de pago',icono:'wallet',guardar:()=>guardaPago(),pasos:[
      {id:'metodos',titulo:'¿Cómo te pagan las familias?',ayuda:'Marca todas las que aceptas.',icono:'wallet',
       nodos:()=>[document.querySelector('.pay-metodos')],
       listo:()=>!!document.querySelector('.pay-metodos input:checked'),
       resumen:()=>[...document.querySelectorAll('.pay-metodos input:checked')].map(c=>c.value).join(' · ')||'Falta',
       valida:()=>document.querySelector('.pay-metodos input:checked')?null:'Marca al menos una forma de pago.'},
      {id:'banco',titulo:'¿A qué cuenta te depositan?',ayuda:'El banco y el nombre como aparece en tu estado de cuenta.',icono:'shield',
       nodos:()=>[lab('payBank'),lab('payHolder')],
       listo:()=>!!$('payBank').value.trim()&&!!$('payHolder').value.trim(),resumen:()=>$('payBank').value.trim()||'Falta',
       valida:()=>{const t=document.querySelector('.pay-metodos input[value="Transferencia"]')?.checked;return t&&(!$('payBank').value.trim()||!$('payHolder').value.trim())?'Para recibir transferencias faltan el banco y el titular.':null;}},
      {id:'clabe',titulo:'Tu CLABE',ayuda:'Son 18 dígitos. La revisamos antes de guardarla para que no te depositen a otra cuenta.',icono:'lock',
       nodos:()=>[lab('payClabe')],
       listo:()=>clabeValida($('payClabe').value),resumen:()=>{const c=digitos($('payClabe').value);return c?`Termina en ${c.slice(-4)}`:'Falta';},
       valida:()=>{const c=digitos($('payClabe').value),t=document.querySelector('.pay-metodos input[value="Transferencia"]')?.checked;if(c&&!clabeValida(c))return 'Esa CLABE no es válida: revisa los 18 dígitos.';if(t&&!c)return 'Para recibir transferencias falta la CLABE.';return null;}},
    ]},
    indicaciones:{titulo:'Indicaciones',icono:'list',guardar:()=>guardaIndicaciones(),pasos:[
      {id:'indicaciones',titulo:'¿Qué deben saber el primer día?',ayuda:'Una indicación por renglón, hasta 6. La familia las lee al terminar su registro.',icono:'list',
       nodos:()=>[lab('notesInput')],
       listo:()=>!!$('notesInput').value.trim(),resumen:()=>{const n=indicacionesDeTexto($('notesInput').value).length;return n?`${n} indicaci${n===1?'ón':'ones'}`:'Falta';},
       valida:()=>problemaConIndicaciones(indicacionesDeTexto($('notesInput').value))||null},
    ]},
  };
  const m=MISIONES[seccion];if(!m)return;
  const grid=document.querySelector('.org-grid');
  const caja=montaMision({iconoDe:shellIcon,raiz:grid.parentElement,original:grid,titulo:m.titulo,icono:m.icono,pasos:m.pasos,guardar:m.guardar});
  if(!caja)return;
  document.querySelector('.org-settings>.tos-welcome')?.classList.add('mision-oculto');
  $('orgTabs')?.classList.add('mision-oculto');
  // Cambiar de parte con la liga recarga la misión correcta.
  window.addEventListener('hashchange',()=>location.reload(),{once:true});
}
misionDeDatos();
