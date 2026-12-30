import {supabase,rpc,money,$,PUSH_PUBLIC_KEY,urlBase64ToUint8Array} from '/v2/shell.js';
import { INSTALACION } from '/v2/config-supabase.js';
/* Sólo de Tannery (30/12/2026). Presidencia: "el de familias también tiene
   muchas cosas de Tannery que ni modo que las ofrezcamos". En Mi Club FC no
   salen: Parking y Tarjeta de beneficios (Credencial), Escuela de Papás y ADN,
   Valor de la semana, Jugador 12, la metodología de "Lo que aprende", las
   becas de Tannery ni el Premio por puntualidad. */
const DE_LA_CASA=INSTALACION!=='plataforma';
if(!DE_LA_CASA)document.querySelectorAll('.fam-nav [data-sub="credencial"],.fam-nav [data-sub="guia"]').forEach(b=>b.remove());
import { controlDeTema } from '/v2/tema.js';
import { rastreoHtml } from '/v2/rastreo-tano.js';
import { pendientesDe, proximoEvento, cuandoEs, saludo, avisosSinLeer, PASOS_PEDIDO, avanceDePedido, piezaTexto, separaPedidos, fechaDePedido, misionesDe, temporadaDe, LEER_CON_TANNER, versionParaNino } from '/v2/familias/inicio.js';
import { instalaDelClub } from '/v2/vocabulario.js';
import { aplicaMarcaPublica } from '/v2/marca-publica.js';
import { aplicaColoresDeMarca } from '/v2/branding.js';
import { filasImagenHtml, cableaPermisos, imagenPendiente } from '/v2/familias/permisos-imagen.js';
import { formaDe, rachaDe, suFuerte, tonoAsistencia, arcoDe, acentoDe } from '/v2/familias/metricas.js';
import { proximaVentana, textoVentana } from '/v2/live/live.js';
import { ESTADO_PASE, estadoDelPase, ligaDelPase, qrSvg, dibujaPase } from '/v2/familias/gafete.js';
import { VERTIENTES, puntosDe, comparar, nivelDe, radarSvg, tieneVertientes } from '/v2/familias/valoracion.js';
import { VALORES_TANNER, valorDeLaSemana, TRIFUERZA, ADN_JUEGO, INDICE_IDENTIDAD, INDICE_REGLAS, HISTORIA, icono } from '/v2/familias/adn.js';
import { TANNER_DIMENSIONS, guidanceForCategory } from '/v2/evaluation-guidance.js';
import { CENTRO, PROTOCOLO_PARTIDO, PASOS_BECA, AMONESTACIONES, CONDUCTA_TANNER, CAUSA_AVISO, nombreDeBeca, tiempoEnClub, resultadoProtocolo } from '/v2/familias/guia.js';
import { parcheHtml, numerosDeCampeon } from '/v2/parches/parches.js';
import { llaveDeLiga, conClub } from '/v2/club-publico.js';
import {apartaLugar} from '/v2/tano-lugar.js';
import {cuidaTelefonos,telefonosListos} from '/v2/telefono.js';
import { pintaPreventas } from '/v2/familias/preventas.js';
import { abreFicha, fichasInicioHtml, fichaTramiteHtml, faltanDe } from '/v2/familias/ficha.js';
import { entrenosInicioHtml, abreAvisarFalta } from '/v2/familias/avisos.js';
import { estadoUniforme, kitDelTanner, tallasConocidas, gruposDeTalla, conTallaDeTipo, conJersey, linea as lineaUniforme, carritoParaTienda, tipoDePieza } from '/v2/familias/uniforme.js';
import { correoDeEntrada, tokenDeLiga, primeraPalabra, conEspacios } from '/v2/invitaciones/invitaciones.js';
import {getSignedPhotoUrl, getSignedPhotoUrls, clearPhotoCache} from '/v2/photo-cache.js';
// El mismo criterio que usa el staff, para que un papa y Presidencia nunca
// vean dos porcentajes distintos del mismo Tanner.
import {etiquetaDeEstado, estadoDeAsistencia} from '/v2/asistencia/estadisticas.js';
import {conOferta, kitConOferta, sugerenciasDeKit, textoSugerencia, quitaUnaPieza, preparaLinea, agregaAlCarrito, quitaDelCarrito, totalDelCarrito,
        piezasDelCarrito, acomodaVitrina, tallasDe, tallaUnica,
        aceptaPersonalizacion, preparaKit, ranurasDeKit, tiersDeKit,
        precioDeKit, llaveDeCarrito, ESCALA_NINOS, ESCALA_ADULTOS, armaRecompra, mesesDesde, conOpcionesDeKit, ranuraElegida, conRecargo,
        admiteVariasTallas, preparaLineasPorTalla, cambiaCantidadDeTalla, nombreCorto, TIER_NINO} from '/v2/tienda.js';
/* El dibujo de la tienda ya no vive aqui: lo comparten esta pantalla y el link
   publico de compra. Ver el encabezado de /v2/vitrina.js. */
import {inicialesDe, filaDeTalla, tarjetaProducto as dibujaProducto,
        tarjetaKit as dibujaKit, lineaDelCarrito} from '/v2/vitrina.js';

// Los colores del club de la familia (h126). Primero los de la última visita,
// para que no parpadee el azul de Tannery en otro club; luego los de la base.
const LLAVE_MARCA='tos.familias.marca';
try{aplicaColoresDeMarca(JSON.parse(localStorage.getItem(LLAVE_MARCA)||'null'));}catch{}
function marcaDelClub(){
  rpc('v2_portal_marca').then(c=>{const ok=aplicaColoresDeMarca(c);try{localStorage.setItem(LLAVE_MARCA,JSON.stringify(ok));}catch{}}).catch(()=>{});
}


// Portal de familias. No usa el shell del staff a propósito: un tutor no tiene
// módulos que navegar, y mezclar ambas superficies es como se filtran datos.
// Todo lo que se muestra viene de los RPC v2_portal_*, que resuelven al tutor
// por auth.uid() y nunca confían en un id que mande esta página.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CHARGE_LABEL={monthly_fee:'Mensualidad',late_fee:'Recargo',academy_fee:'Academia',registration:'Inscripción',uniform:'Uniforme',
  parking_pass:'Gafete',other:'Otro cargo'};
const chargeLabel=t=>CHARGE_LABEL[t]||'Cargo';
// De qué fue cada pago. El portal mostraba todos los cargos pero sólo los
// pagos de mensualidad: quien pagaba un uniforme veía el cargo y no su abono.
const PAY_LABEL={billing:'Mensualidad',commerce:'Tienda',registration:'Inscripción',program:'Academia',other:'Otro concepto'};
const payLabel=t=>PAY_LABEL[t]||'';
// "cash" no le dice nada a un papá (02/12/2026).
const METODO_PAGO={cash:'Efectivo',transfer:'Transferencia',card:'Tarjeta'};
// Estado del pedido en español. Lo que guarda la tienda viene en inglés y un
// papá no tiene por qué leer "delivered" en su estado de cuenta.
const ORDER_LABEL={draft:'Por confirmar',pending:'Apartado',confirmed:'Confirmado',
  in_production:'En producción',ready:'Listo para recoger',delivered:'Entregado',
  cancelled:'Cancelado',paid:'Pagado'};
const orderLabel=t=>ORDER_LABEL[t]||'';
// ?tab=tienda abre directo en la Tienda: es a donde manda el link público de
// compra a la familia que ya tiene cuenta ("Ya soy familia Tanner").
// Fase 2 (18/10/2026): Inicio es la primera pantalla; Calendario y Gafete
// viven juntos en "Club". Las ligas viejas (?tab=calendario|gafete) siguen.
const TAB_PEDIDA=new URLSearchParams(location.search).get('tab');
// Vuelta de Mercado Pago (h112): /familias/?pago=cuenta|pedido&estado=ok|pendiente|fallo
// h115: ?estado= sólo dice que viene de regreso; lo que se enseña lo confirma
// el servidor con el id del intento (?i=), no la URL.
const VUELTA_PAGO=(()=>{const q=new URLSearchParams(location.search),e=q.get('estado');
  return q.get('pago')&&['ok','pendiente','fallo'].includes(e)?e:'';})();
/* Liga directa a un pendiente (08/12/2026): el aviso al celular abre
   /familias/?ir=pagar|firmar|fotos|docs|avisos y el portal cae justo en esa
   tarjeta de Inicio, lista para resolverse con un toque. */
const VUELTA_INTENTO=new URLSearchParams(location.search).get('i')||'';
const IR_A=(()=>{const v=new URLSearchParams(location.search).get('ir');return ['pagar','firmar','fotos','docs','avisos'].includes(v)?v:'';})();
const TAB_INICIAL=IR_A?'inicio':VUELTA_PAGO?'cuenta':['inicio','cuenta','progreso','tienda','club'].includes(TAB_PEDIDA)?TAB_PEDIDA:['calendario','credencial','gafete','guia','adn'].includes(TAB_PEDIDA)?'club':'inicio';
const state={home:null,playerId:'',tab:TAB_INICIAL,clubSub:DE_LA_CASA&&['credencial','gafete','guia','adn'].includes(TAB_PEDIDA)?TAB_PEDIDA:'calendario',expediente:{},cuentaSub:'pagos',avisos:null,statements:{},acuerdos:{},puntualidad:{},parches:{},enLinea:{},familia:undefined,semanas:{},progress:{},paperwork:{},scholarships:{},tannerPorTanner:{},calendar:null,catalog:null,cart:{},parking:null,ultimoPedido:{},uniformes:{},uniOp:{},recompra:null,fichas:{},entrenos:{}};

const YA_ENTRO='tos:familias-ya-entro';
function show(id){
  if(id==='loginView')apartaLugar(document.querySelector('#loginView .fam-auth-card'));
  ['loginView','passwordView','inviteView','appView'].forEach(v=>$(v)?.classList.toggle('hidden',v!==id));
  // Tano acompaña la entrada. Es un extra: si no carga, todo sigue igual.
  if(id==='loginView')import('/v2/tano-login.js').then(m=>m.montaTano('familias')).catch(()=>{});
}
function msg(id,text='',type='error'){
  const box=$(id);if(!box)return;
  box.textContent=text;box.dataset.type=type;box.classList.toggle('hidden',!text);
}
function friendly(error){
  const raw=String(error?.message||error||'Ocurrió un error.');
  if(/invalid login credentials/i.test(raw))return 'Teléfono, correo o contraseña incorrectos. Si no la recuerdas, toca "¿Olvidaste tu contraseña?".';
  if(/portal access required/i.test(raw))return 'Tu cuenta todavía no está ligada a un Tanner. Avísale al club.';
  if(/not authorized/i.test(raw))return 'No tienes acceso a esa información.';
  if(/failed to fetch|network/i.test(raw))return 'No pudimos conectar. Revisa tu señal e intenta de nuevo.';
  return raw;
}
function fmtDate(v){
  if(!v)return '';
  const d=new Date(`${String(v).slice(0,10)}T12:00:00`);
  return Number.isNaN(d.getTime())?String(v):new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric'}).format(d);
}
function initials(p){
  return [p.first_name,p.last_name].filter(Boolean).map(s=>String(s).trim()[0]||'').join('').toUpperCase().slice(0,2)||'T';
}
function ageOf(value){
  if(!value)return null;
  const born=new Date(`${String(value).slice(0,10)}T12:00:00`);
  if(Number.isNaN(born.getTime()))return null;
  const today=new Date();let years=today.getFullYear()-born.getFullYear();
  if(today.getMonth()<born.getMonth()||(today.getMonth()===born.getMonth()&&today.getDate()<born.getDate()))years--;
  return Math.max(0,years);
}
const currentPlayer=()=>(state.home?.players||[]).find(p=>String(p.id)===String(state.playerId))||null;

// Contrato de egress (docs/MEDIA_EGRESS_ARCHITECTURE.md): un avatar sólo consume
// miniatura y nunca cae a la foto original. Sin miniatura van las iniciales.
// La firma pasa por el caché compartido para que el navegador reutilice bytes.
async function signPhoto(p){
  const path=p.photo_thumb_path;
  if(!path)return '';
  try{return await getSignedPhotoUrl(supabase,p.photo_bucket||'tanneros-private',path)||'';}
  catch(e){return '';}
}

/* ---------- Acceso ---------- */
/* Se entra con el teléfono (las cuentas nuevas, 18/10/2026), con el usuario
   que dio el club o con el correo. Ver correoDeEntrada en /v2/invitaciones. */
const loginEmail=correoDeEntrada;

/* Con qué correo vive la cuenta: el servidor lo dice sólo si la contraseña
   es correcta (v2_public_family_login, h17). Así entra con su teléfono o con
   su correo aunque la cuenta se haya creado con otro dato. Si no lo resuelve
   (contraseña mala, sin red, usuario viejo), se intenta como antes. */
async function correoDeLaCuenta(dato,password){
  try{
    const {data,error}=await supabase.rpc('v2_public_family_login',{identificador:dato,contrasena:password});
    if(!error&&data?.login)return data.login;
  }catch(_){}
  return loginEmail(dato);
}

async function handleLogin(event){
  event.preventDefault();msg('loginMessage');
  const password=$('password').value;
  const btn=$('loginSubmit');btn.disabled=true;btn.textContent='Entrando…';
  try{
    const email=await correoDeLaCuenta($('email').value,password);
    const {error}=await supabase.auth.signInWithPassword({email,password});
    if(error)throw error;
    try{localStorage.setItem(YA_ENTRO,'1');}catch(_){/* modo privado */}
    // Si llegó desde la tienda ("Entra y tu Tanner aparece solo"), regresa a
    // ella ya con su cuenta. Sólo a la tienda de este mismo sitio.
    const volver=new URLSearchParams(location.search).get('volver')||'';
    if(/^\/(tienda|pedido)(\/|\?|$)/.test(volver)&&!/\/\/|\\/.test(volver)){location.replace(volver);return;}
    await boot();
  }catch(error){msg('loginMessage',friendly(error));}
  finally{btn.disabled=false;btn.textContent='Entrar';}
}

async function handlePassword(event){
  event.preventDefault();msg('passwordMessage');
  const a=$('newPassword').value,b=$('confirmPassword').value;
  if(a.length<8){msg('passwordMessage','Usa al menos 8 caracteres.');return;}
  if(a!==b){msg('passwordMessage','Las contraseñas no coinciden.');return;}
  const btn=$('passwordSubmit');btn.disabled=true;btn.textContent='Guardando…';
  // Sólo se lee si de verdad se le pidió: un campo oculto con valor viejo no
  // debe acabar guardándose como su correo.
  const pideCorreo=!$('contactEmailField')?.classList.contains('hidden');
  const correo=pideCorreo?($('contactEmail')?.value.trim()||''):'';
  if(correo&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)){msg('passwordMessage','Revisa tu correo, parece incompleto.');btn.disabled=false;btn.textContent='Guardar y entrar';return;}
  try{
    const {error}=await supabase.auth.updateUser({password:a});
    if(error)throw error;
    // El correo es opcional: si falla, no se le cierra la puerta a la familia
    // por un dato de contacto.
    if(correo){
      try{await supabase.functions.invoke('staff-access',{body:{action:'save_my_contact_email',email:correo}});}
      catch(e){console.warn('correo de contacto',e);}
    }
    const {data,error:fnError}=await supabase.functions.invoke('staff-access',{body:{action:'complete_password_change'}});
    if(fnError)throw fnError;
    if(data?.error)throw new Error(data.error);
    await supabase.auth.refreshSession();
    await boot();
  }catch(error){msg('passwordMessage',friendly(error));btn.disabled=false;btn.textContent='Guardar y entrar';}
}

/* ---------- Cuenta ---------- */
// Botones de WhatsApp al club. El numero vive en Administracion > Configuracion
// del club y llega en v2_portal_home; si el club no lo capturo, el boton no se
// pinta en lugar de abrir una conversacion vacia.
function waHref(texto){
  const num=String(state.home?.organization?.whatsapp||'').replace(/\D/g,'');
  if(num.length<11)return '';
  return `https://wa.me/${num}?text=${encodeURIComponent(texto)}`;
}
const WA_ICON='<svg viewBox="0 0 24 24" fill="currentColor" width="17" height="17" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2Zm5.4 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-1.6-.1a13 13 0 0 1-1.5-.6c-2.6-1.1-4.3-3.8-4.5-4-.1-.2-1-1.4-1-2.7s.6-1.9.9-2.2c.3-.3.6-.4.8-.4h.5c.2 0 .4 0 .5.4l.8 1.9c.1.2.1.4 0 .5l-.4.5c-.1.2-.2.3-.1.5.2.3.8 1.4 1.8 2.2 1.3 1 2.3 1.3 2.6 1.5.3.1.4.1.6-.1l.6-.7c.2-.3.4-.2.6-.1l1.7.8c.2.1.4.2.4.3.1.2.1.8-.1 1.4Z"/></svg>';
function waBoton(texto,etiqueta){
  const href=waHref(texto);
  if(!href)return '';
  return `<a class="fam-wa" href="${esc(href)}" target="_blank" rel="noopener">${WA_ICON}${esc(etiqueta)}</a>`;
}
// El motor de cobranza escribe conceptos como "Monthly fee 2026-08" o
// "Mensualidad 2026-09": para esos manda la etiqueta bonita. Un concepto que no
// sigue ese molde lo escribió una persona y dice más que cualquier etiqueta.
const conceptoPropio=m=>{
  const c=String(m.concept||'').trim();
  if(!c||m.kind!=='charge')return '';
  return /^(monthly fee|mensualidad|recargo|academia|academy)\b/i.test(c)?'':c;
};
const nombreDe=p=>[p?.first_name,p?.last_name].filter(Boolean).join(' ')||'mi Tanner';

/* Sello del expediente (P0 09/12/2026): ya no hay rangos por trámites. Sólo
   cuando el expediente está completo sale un sello discreto "Expediente al día". */
function insigniaDe(p,chica){
  if(!p||!state.paperwork[p.id]||!state.statements[p.id])return '';
  const t=temporadaDe([p],state.statements,state.paperwork);
  if(!t.completo)return '';
  return `<span class="fam-insignia${chica?' chica':''}" data-listo="1" title="${t.hechos} de ${t.total} trámites"><i aria-hidden="true"></i>Expediente al día</span>`;
}
function playerProfileBlock(p){
  const name=[p.first_name,p.last_name].filter(Boolean).join(' ')||'Tanner';
  const age=ageOf(p.birth_date);
  const position=[p.position,p.dominant_foot&&`Pie ${p.dominant_foot}`].filter(Boolean).join(' · ');
  const faltantes=[
    !p.birth_date&&'fecha de nacimiento',
    !p.joined_at&&'desde cuándo está en el club'
  ].filter(Boolean);
  const href=faltantes.length?waHref(`Hola, soy familia de ${name}. Les paso lo que falta en su expediente: ${faltantes.join(', ')}.`):'';
  // Rediseño 12/2026: la ficha es una credencial del club. El número manda,
  // y lo que falta del expediente es una liga discreta, no un botón gigante.
  return `<section class="fam-player-profile" data-acento="${acentoDeJugador(p)}">
    <span class="fam-profile-dorsal" aria-hidden="true">${esc(p.jersey_number||'')}</span>
    ${p.photo_thumb_path?`<button type="button" class="fam-profile-photo" data-profile-photo="${esc(p.id)}" data-ver-foto="${esc(p.id)}" aria-label="Ver la foto de ${esc(name)} en grande">${p._photo?`<img src="${esc(p._photo)}" alt="Foto de ${esc(name)}">`:esc(initials(p))}</button>`
      :`<span class="fam-profile-photo" data-profile-photo="${esc(p.id)}">${esc(initials(p))}</span>`}
    <span class="fam-profile-main"><small>Mi Carrera Tanner</small><strong>${esc(name)}</strong><span>${esc([p.category,position].filter(Boolean).join(' · ')||'Tanner')}</span>${insigniaDe(p)}</span>
    <span class="fam-profile-facts">
      <span><small>Nacimiento</small><b>${p.birth_date?`${fmtDate(p.birth_date)}${age!==null?` · ${age} años`:''}`:'—'}</b></span>
      <span><small>Número</small><b>${p.jersey_number?`#${esc(p.jersey_number)}`:'Por asignar'}</b></span>
      <span><small>En el club</small><b>${p.joined_at?`Desde ${fmtDate(p.joined_at)}`:'—'}</b></span>
    </span>
    ${href?`<a class="fam-profile-falta" href="${esc(href)}" target="_blank" rel="noopener">${WA_ICON}<span>Falta ${esc(faltantes.join(' y '))}</span><b>Completar</b></a>`:''}
  </section>`;
}
/* Cómo pagar (19/10/2026). Los pagos siguen por WhatsApp (Presidencia): el
   portal dice a dónde transferir y arma el mensaje para mandar el comprobante. */
const clabeConEspacios=c=>String(c||'').replace(/(\d{4})(?=\d)/g,'$1 ');
function mensajeDeComprobante(p,saldo){
  const tutor=String(state.home?.guardian?.name||'').trim().split(/\s+/)[0];
  const hijo=[String(p?.first_name||'').trim().split(/\s+/)[0],p?.category&&`(${p.category})`].filter(Boolean).join(' ');
  return `Hola, soy ${tutor||'de la familia'}${hijo?`, de la familia de ${hijo}`:''}. Te mando el comprobante de mi pago${saldo>0?` por ${money.format(saldo)}`:''}.`;
}
/* Pagar con tarjeta (h112, 01/12/2026). Todo lo que debe la familia se paga
   en Mercado Pago: el saldo de cargos (mensualidad, inscripción, arbitrajes,
   recargos...) y cada pedido de la tienda que tenga algo por pagar. La comisión
   la absorbe el club: la familia paga exactamente lo que debe. Si el club no
   cobra en línea, este bloque no se pinta y queda la transferencia. */
function enLineaBlock(info){
  if(!info?.enabled)return '';
  const cuenta=Number(info.cuenta||0),pedidos=(info.pedidos||[]).filter(x=>Number(x.falta)>0.004);
  const cargos=(info.cargos||[]).filter(c=>Number(c.amount)>0.004);
  if(cuenta<=0.004&&!pedidos.length)return '';
  // h113 (08/12/2026): "pagar eso, pagar el otro o todo junto". El botón grande
  // del saldo paga todo; aquí se elige concepto por concepto.
  // Una sola cosa a la vista (10/12/2026): el botón grande del saldo. Pagar
  // una parte queda plegado aquí, para quien lo necesite.
  const elegir=cuenta>0.004&&cargos.length>1?`<details class="fam-pago-mas fam-pago-parte"><summary>Pagar sólo una parte</summary><div class="fam-elige" role="group" aria-label="Elige qué pagar">
      <p class="fam-elige-t">Elige qué conceptos pagar:</p>
      ${cargos.map(c=>`<label class="fam-elige-c"><input type="checkbox" data-cargo="${esc(c.chargeId)}" data-monto="${Number(c.amount)}" checked><span>${esc(c.label)}</span><b>${money.format(Number(c.amount))}</b></label>`).join('')}
      <button type="button" class="fam-btn fam-btn-tarjeta" data-pagar-linea="" data-elegidos>Pagar todo · ${money.format(cuenta)}</button>
    </div></details>`:'';
  const boton=(texto,folio)=>`<button type="button" class="fam-btn fam-btn-tarjeta" data-pagar-linea="${esc(folio||'')}">${texto}</button>`;
  return `<div class="fam-pago-linea">
    ${elegir}
    ${pedidos.map(x=>boton(`Pagar pedido ${esc(x.folio)} · ${money.format(Number(x.falta))}`,x.folio)).join('')}
    <small class="fam-hint">Tarjeta de crédito o débito u OXXO.</small>
  </div>`;
}
// El botón grande (h113): en el saldo, directo a Mercado Pago con todo lo que debe.
function botonPagar(info){
  const cuenta=Number(info?.cuenta||0);
  if(!info?.enabled||cuenta<=0.004)return '';
  return `<button type="button" class="fam-btn-pagar" data-pagar-linea="">Pagar ${money.format(cuenta)}</button>
    <small class="fam-pagar-nota">Tarjeta de crédito o débito u OXXO · Mercado Pago</small>`;
}
function comoPagarBlock(p,saldo,info){
  const org=state.home?.organization||{},t=org.transfer||{};
  const linea=enLineaBlock(info);
  const wa=org.whatsapp?`https://wa.me/${org.whatsapp}?text=${encodeURIComponent(mensajeDeComprobante(p,saldo))}`:'';
  const datos=t.clabe?`<div class="fam-pago-datos">
      ${t.bank?`<div><small>Banco</small><b>${esc(t.bank)}</b></div>`:''}
      <div class="fam-pago-clabe"><span><small>CLABE</small><b>${esc(clabeConEspacios(t.clabe))}</b></span><button type="button" class="fam-copiar" data-copiar-clabe="${esc(t.clabe)}">Copiar</button></div>
      ${t.holder?`<div><small>A nombre de</small><b>${esc(t.holder)}</b></div>`:''}
    </div>`:'<p class="fam-pago-txt">Escríbenos y te decimos cómo pagar.</p>';
  // Con Mercado Pago la transferencia queda plegada: el botón grande del saldo
  // es LA forma de pagar. Sin Mercado Pago, la transferencia es la forma y va abierta.
  return `<section class="fam-card fam-pago" id="famComoPagar"><div class="fam-card-head"><h2>${linea?'Otras formas de pagar':'Cómo pagar'}</h2></div>
    ${linea}
    <details class="fam-pago-mas fam-pago-trans"${linea?'':' open'}><summary>Por transferencia</summary>
    <ol class="fam-pago-pasos"><li>${t.clabe?'Transfiere a esta cuenta':'Pregúntanos los datos'}</li><li>Mándanos tu comprobante por WhatsApp</li></ol>
    ${datos}
    ${wa?`<a class="fam-btn fam-btn-wa" href="${esc(wa)}" target="_blank" rel="noopener">Mandar mi comprobante por WhatsApp</a>`:''}
    <small class="fam-hint">El club lo registra y tu saldo se actualiza aquí.</small></details></section>`;
}
function cableaComoPagar(p,root=document){
  // Mercado Pago (Orders API) pide el correo de quien paga. Las familias entran
  // con su teléfono, así que se pregunta la primera vez y se recuerda aquí.
  const CORREO_PAGO='tanneros.correoPago';
  const correoGuardado=()=>{try{return localStorage.getItem(CORREO_PAGO)||'';}catch(_){return '';}};
  const abrePago=async(pid,folio,email,chargeIds)=>{
    const body={action:'portal',playerId:pid,folio:folio||null,origen:location.origin};
    if(chargeIds?.length)body.chargeIds=chargeIds;
    if(email)body.email=email;
    const {data,error}=await supabase.functions.invoke('pago-en-linea',{body});
    if(error){let r={};try{r=await error.context?.json()||{};}catch(_){}
      const e=new Error(r.error||error.message);e.falta=r.falta;throw e;}
    if(!data?.url)throw new Error(data?.error||'No se pudo abrir el pago.');
    return data.url;
  };
  // Elegir conceptos: el botón dice cuánto y si es todo.
  const casillas=[...root.querySelectorAll('[data-cargo]')];
  const elegidos=()=>casillas.filter(c=>c.checked);
  const botonElegidos=root.querySelector('[data-elegidos]');
  const linea=(p&&state.enLinea[p.id])||{};
  casillas.forEach(c=>c.addEventListener('change',()=>{
    const sel=elegidos(),todo=sel.length===casillas.length;
    const monto=todo?Number(linea.cuenta||0):sel.reduce((t,x)=>t+Number(x.dataset.monto||0),0);
    botonElegidos.disabled=!sel.length;
    botonElegidos.textContent=!sel.length?'Elige al menos uno':todo?`Pagar todo · ${money.format(monto)}`
      :`Pagar ${sel.length===1?'1 concepto':`${sel.length} conceptos`} · ${money.format(monto)}`;
  }));
  root.querySelectorAll('[data-pagar-linea]').forEach(b=>b.addEventListener('click',async()=>{
    const texto=b.textContent;
    // Sin casillas, o con todas marcadas, es "todo" (y descuenta el saldo a favor).
    const sel='elegidos' in b.dataset?elegidos():[];
    if('elegidos' in b.dataset&&!sel.length)return;
    const chargeIds='familia' in b.dataset?(familiaConSaldo()?.cargos||[]).map(c=>c.chargeId)
      :sel.length&&sel.length<casillas.length?sel.map(c=>c.dataset.cargo):null;
    root.querySelectorAll('[data-pagar-linea]').forEach(x=>{x.disabled=true;});
    b.textContent='Abriendo Mercado Pago…';
    try{
      let email=correoGuardado(),url=null;
      for(let intento=0;intento<3&&!url;intento++){
        try{url=await abrePago(b.dataset.player||p?.id,b.dataset.pagarLinea,email,chargeIds);}
        catch(error){
          if(error.falta!=='correo')throw error;
          email=await tosPrompt({kicker:'PAGO',title:'¿A qué correo te mandamos el comprobante?',
            message:error.message,placeholder:'tucorreo@gmail.com',value:email||'',maxlength:128,
            required:true,requiredText:'Escribe tu correo',confirmText:'Seguir a Mercado Pago'});
          if(!email){root.querySelectorAll('[data-pagar-linea]').forEach(x=>{x.disabled=false;});b.textContent=texto;return;}
          email=email.trim();
        }
      }
      if(!url)throw new Error('No se pudo abrir el pago.');
      if(email){try{localStorage.setItem(CORREO_PAGO,email);}catch(_){}}
      location.href=url;
    }catch(error){
      root.querySelectorAll('[data-pagar-linea]').forEach(x=>{x.disabled=false;});b.textContent=texto;
      await tosAlert({kicker:'PAGO',title:'No se pudo abrir el pago',message:friendly(error)});
    }
  }));
  root.querySelectorAll('[data-copiar-clabe]').forEach(b=>b.addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText(b.dataset.copiarClabe);b.textContent='¡Copiada!';}
    catch(_){b.textContent='Mantén presionado para copiar';}
    setTimeout(()=>{b.textContent='Copiar';},2200);
  }));
}

/* Cobro por familia (h128, 15/12/2026, Mich: "que no se divida el cobro"):
   los hermanos Tanner pagan juntos. Un total, desglosado por concepto y mes
   (con los nombres), y un solo botón que paga todo en un movimiento. */
async function cargaFamilia(){
  if(state.familia!==undefined)return state.familia;
  const p=(state.home?.players||[])[0];
  if(!p||(state.home?.players||[]).length<2){state.familia=null;return null;}
  try{state.familia=await rpc('v2_portal_family_online_payment',{player_id:p.id})||null;}
  catch(_){state.familia=null;}
  return state.familia;
}
// Sólo cuando deben 2 o más hijos: si debe uno, se ve como siempre.
function familiaConSaldo(){
  const f=state.familia;
  if(!f?.cargos?.length)return null;
  const hijos=new Set(f.cargos.map(c=>String(c.playerId)));
  if(hijos.size<2)return null;
  // h134: el total que se paga ya trae descontado el saldo a favor de cada
  // hijo (lo calcula el servidor, el mismo que va a Mercado Pago).
  const bruto=f.cargos.reduce((a,c)=>a+Number(c.amount||0),0);
  const pagar=f.total!=null?Number(f.total):bruto;
  return {...f,credito:Math.max(0,Math.round((bruto-pagar)*100)/100),pagar:Math.round(pagar*100)/100};
}
const listaNombres=n=>n.length<2?(n[0]||''):`${n.slice(0,-1).join(', ')} y ${n[n.length-1]}`;
function desgloseFamilia(cargos){
  const grupos=new Map();
  cargos.forEach(c=>{
    const k=c.label||'Otro';
    const g=grupos.get(k)||{label:k,monto:0,nombres:[]};
    g.monto+=Number(c.amount||0);
    const n=String(c.playerName||'').split(/\s+/)[0];
    if(n&&!g.nombres.includes(n))g.nombres.push(n);
    grupos.set(k,g);
  });
  return [...grupos.values()];
}
function familiaBlock(f){
  const filas=desgloseFamilia(f.cargos).map(g=>`<li><span>${esc(g.label)}<small>${esc(listaNombres(g.nombres))}</small></span><b>${money.format(g.monto)}</b></li>`).join('')
    +(f.credito>0.004?`<li class="fam-familia-favor"><span>Saldo a favor<small>ya descontado</small></span><b>−${money.format(f.credito)}</b></li>`:'');
  const nombres=listaNombres((f.hijos||[]).map(h=>String(h.nombre||'').split(/\s+/)[0]));
  const boton=f.enabled?`<button type="button" class="fam-btn-pagar" data-pagar-linea="" data-familia>Pagar ${money.format(f.pagar)}</button>
    <small class="fam-pagar-nota">Un solo pago por ${esc(nombres)} · Tarjeta de crédito o débito u OXXO</small>`:'';
  return `<section class="fam-balance fam-familia" id="famSaldo" data-state="due"><div class="fam-balance-top"><span>Saldo de la familia</span></div>
    <strong>${money.format(f.pagar)}</strong><small>${esc(nombres)} pagan juntos</small>
    <ul class="fam-familia-lista">${filas}</ul>${boton}</section>`;
}

function balanceBlock(st,info){
  const s=st.summary||{};
  const saldo=Number(s.balance||0),aFavor=Number(s.credit_available||0);
  const estado=saldo>0?'due':aFavor>0?'credit':'clear';
  const titulo=saldo>0?'Tu saldo pendiente':aFavor>0?'Tienes saldo a favor':'Estás al corriente';
  const cifra=money.format(saldo>0?saldo:aFavor);
  const sub=saldo>0
    ? (s.oldest_due?`Lo más antiguo desde el ${fmtDate(s.oldest_due)}`:info?.enabled?'Toca Pagar y se registra solo':'Abajo te decimos cómo pagar')
    : aFavor>0?'Se aplicará automáticamente a tu próximo cargo':'No tienes nada pendiente. ¡Gracias!';
  const partes=(s.by_type||[]).map(t=>
    `<div class="fam-chip-val"><span>${esc(chargeLabel(t.type))}</span><b>${money.format(Number(t.pending||0))}</b></div>`).join('');
  const pagar=saldo>0?botonPagar(info):'';
  const cta=saldo>0&&!pagar?'<a class="fam-balance-cta" href="#famComoPagar" data-ir-pagar>Cómo pagar</a>':'';
  return `<section class="fam-balance" id="famSaldo" data-state="${estado}"><div class="fam-balance-top"><span>${titulo}</span>${cta}</div><strong>${cifra}</strong><small>${esc(sub)}</small>${partes?`<div class="fam-split">${partes}</div>`:''}${pagar}</section>`;
}

function monthsBlock(st){
  const hoy=new Date().toISOString().slice(0,10),meses=new Map();
  (st.ledger||[]).filter(m=>m.kind==='charge'&&m.period).forEach(m=>{
    const k=String(m.period).slice(0,7);
    const acc=meses.get(k)||{key:k,cargado:0,saldo:0,vence:''};
    acc.cargado+=Number(m.amount||0);acc.saldo+=Number(m.charge_balance||0);
    if(m.date&&String(m.date)>acc.vence)acc.vence=String(m.date).slice(0,10);
    meses.set(k,acc);
  });
  const filas=[...meses.values()].sort((a,b)=>b.key.localeCompare(a.key));
  if(!filas.length)return '';
  const nombre=k=>{const d=new Date(`${k}-01T12:00:00`);
    return Number.isNaN(d.getTime())?k:new Intl.DateTimeFormat('es-MX',{month:'short'}).format(d).replace('.','');};
  const anio=String(new Date().getFullYear());
  const cards=filas.map(f=>{
    const debe=f.saldo>0.004,vencido=debe&&f.vence&&f.vence<hoy;
    const estado=!debe?'pagado':vencido?'vencido':'pendiente';
    return `<div class="fam-mes" data-state="${estado}"><span class="fam-mes-nom">${esc(nombre(f.key))}</span><b>${money.format(debe?f.saldo:f.cargado)}</b><span class="fam-mes-pie">${!debe?'Pagado':vencido?'Vencido':'Por vencer'}</span>${f.key.slice(0,4)!==anio?`<small>${esc(f.key.slice(0,4))}</small>`:''}</div>`;
  }).join('');
  const pend=filas.filter(f=>f.saldo>0.004).length;
  return `<section class="fam-card"><div class="fam-card-head"><h2>Por mes</h2><span>${pend?`debes ${pend} mes${pend===1?'':'es'}`:'todo pagado'}</span></div><div class="fam-meses">${cards}</div></section>`;
}

function ledgerBlock(st){
  const rows=(st.ledger||[]).filter(m=>m.kind!=='payment'||m.status==='posted');
  if(!rows.length)return '';
  const html=rows.map(m=>{
    const pago=m.kind==='payment',monto=Number(m.amount||0);
    // El pedido de la tienda suma como cargo: es algo que la familia debe o pagó.
    const titulo=pago
      ? `Pago recibido${payLabel(m.subtype)?` · ${payLabel(m.subtype)}`:''}`
      : m.kind==='order'
        ? `Pedido de la tienda${m.folio?` · ${m.folio}`:''}`
        // Un ajuste trae un concepto escrito por una persona ("Mensualidades
        // atrasadas anteriores a julio"). Eso explica mejor que "Otro cargo · jun".
        : conceptoPropio(m)||`${chargeLabel(m.subtype)}${m.period?` · ${fmtDate(m.period).replace(/^\d+ /,'')}`:''}`;
    const detalle=pago
      ? `${fmtDate(m.date)}${m.method?` · ${esc(METODO_PAGO[m.method]||m.method)}`:''}`
      : m.kind==='order'
        ? `${fmtDate(m.date)}${orderLabel(m.status)?` · ${orderLabel(m.status)}`:''}`
        : `${fmtDate(m.date)}${Number(m.charge_balance||0)>0?` · faltan ${money.format(Number(m.charge_balance))}`:' · liquidado'}`;
    // Recibo en el portal (02/12/2026, opción D): cada pago trae su recibo en
    // PDF, el mismo que da Taquilla. Lo ve sólo la familia, con su sesión.
    const recibo=pago&&m.id?`<button type="button" class="fam-recibo" data-recibo-pago="${esc(m.id)}">Ver recibo</button>`:'';
    return `<div class="fam-mov" data-kind="${pago?'payment':'charge'}"><span><strong>${esc(titulo)}</strong><span>${detalle}</span>${recibo}</span><b>${pago?'−':'+'}${money.format(Math.abs(monto))}</b></div>`;
  }).join('');
  // El saldo de arriba es el de mensualidades; aquí abajo va todo el dinero que
  // se movió. Sin esta línea un pago de tienda se lee como saldo a favor.
  // Y si el club hizo corte, se dice desde cuándo: la cuenta no empieza en cero
  // porque sí, empieza donde el club la abrió.
  const desde=st.summary?.since
    ? ` Tu cuenta en la app arranca el ${fmtDate(st.summary.since)}.`:'';
  return `<section class="fam-card"><div class="fam-card-head"><h2>Movimientos</h2><span>${rows.length}</span></div><p class="fam-muted" style="margin:0 0 4px;font-size:12px">Todo lo que se te ha cobrado y todo lo que has pagado, del concepto que sea.${esc(desde)}</p>${html}</section>`;
}

const DOC_LABEL={birth_certificate:'Acta de nacimiento',curp:'CURP',studies:'Constancia de estudios'};
function docsBlock(st){
  const docs=st.documents||[];
  if(!docs.length)return '';
  const LABEL=DOC_LABEL;
  const faltan=docs.filter(d=>!d.received);
  if(!faltan.length)return '';
  const nombres=faltan.map(d=>LABEL[d.type]||String(d.type).replace(/_/g,' '));
  const rows=nombres.map(n=>`<div class="fam-mov"><span><strong>${esc(n)}</strong></span></div>`).join('');
  const boton=waBoton(
    `Hola, soy familia de ${nombreDe(currentPlayer())}. Les mando ${nombres.join(' y ')}.`,
    nombres.length===1?'Mandar este documento al club':'Mandar estos documentos al club');
  return `<section class="fam-card" id="famDocs"><div class="fam-card-head"><h2>Documentos por entregar</h2><span>faltan ${faltan.length} de ${docs.length}</span></div>${rows}${boton}</section>`;
}

/* ---------- Papeles del club ---------- */
// El reglamento y el uso de imagen se firmaban en papel o no se firmaban. Aquí
// la familia lee el texto completo y acepta; queda la fecha y la versión.
/* El permiso de imagen no es un "leí y acepto": es una pregunta con dos
   respuestas válidas, y las dos hay que guardarlas.

   Si sólo hubiera botón de aceptar, a la familia que no quiere se le seguiría
   preguntando para siempre y el club nunca sabría si es un "no" o un "todavía
   no le preguntamos". Medido el 23 de septiembre: 55 de 63 Tanners están en esa
   segunda casilla, y 43 de ellos ya tienen foto cargada.

   Por eso sale en su propia tarjeta, arriba, con las dos respuestas a la misma
   altura: ninguna está empujada. Decir que no no afecta la inscripción y eso
   se dice con todas sus letras. */
function imagenBlock(pw,p){
  if(!pw?.image_consent&&!pw?.image_permissions)return '';
  const nombre=primerNombre(p)||'tu Tanner';
  const faltan=imagenPendiente(pw).length;
  return `<section class="fam-card fam-imagen ${faltan?'pendiente':''}" id="famFotos">
    <div class="fam-card-head"><h2>Fotos y video de ${esc(nombre)}</h2><span>${faltan?'falta tu respuesta':'Mis permisos'}</span></div>
    <p class="fam-imagen-nota">Tú decides dónde puede aparecer. Decir que no <b>no cambia en nada</b> su lugar en el club.</p>
    ${filasImagenHtml(pw,nombre)}
  </section>`;
}

function consentsBlock(pw){
  // uso_de_imagen sale de esta lista: tiene su propia tarjeta con dos
  // respuestas. Dejarlo aquí además sería preguntar lo mismo dos veces, y por
  // el camino viejo sólo se podría contestar que sí.
  const docs=(pw?.consents||[]).filter(d=>d.code!=='uso_de_imagen');
  if(!docs.length)return '';
  const filas=docs.map(d=>{
    const firmado=!!d.accepted_at&&!d.outdated;
    const pie=firmado
      ? `Firmado el ${fmtDate(d.accepted_at)}`
      : d.outdated
        ? 'El club actualizó este documento. Vuelve a leerlo y fírmalo.'
        : (d.required?'Obligatorio para el club':'Opcional, tú decides');
    return `<details class="fam-doc"${firmado?'':' open'}>
      <summary><span><strong>${esc(d.title)}</strong><span>${esc(pie)}</span></span>
        <i class="fam-doc-mark" data-ok="${firmado?'1':'0'}" aria-hidden="true"></i></summary>
      <p class="fam-doc-body">${esc(d.body)}</p>
      ${firmado?'':`<button class="fam-btn fam-doc-sign" type="button" data-consent="${esc(d.code)}">${LEER_CON_TANNER.has(d.code)?'Acepto como tutor':'Leí y acepto'}</button>`}
    </details>`;
  }).join('');
  // Un documento que el club cambió después de firmarlo también avisa, aunque
  // sea opcional: la familia firmó otro texto.
  const faltan=docs.filter(d=>d.required&&!d.accepted_at).length;
  const cambiados=docs.filter(d=>d.outdated).length;
  const nota=faltan?`falta${faltan===1?'':'n'} ${faltan} por firmar`
    :cambiados?`${cambiados} se actualiz${cambiados===1?'ó':'aron'}`
    :'todo en orden';
  return `<section class="fam-card" id="famPapeles"><div class="fam-card-head"><h2>Papeles del club</h2><span>${nota}</span></div>${filas}</section>`;
}

/* Tu acceso: con qué entra la familia (teléfono o correo) y cuánto dura la
   sesión. El correo es opcional; con él también entra (h17). */
function accesoBlock(){
  const g=state.home?.guardian||{};
  const tel=String(g.phone||'').replace(/\D/g,'').slice(-10);
  const correo=String(g.email||'').trim();
  const formas=[tel.length===10?`tu teléfono <strong>${esc(conEspacios(tel))}</strong>`:'',correo?`tu correo <strong>${esc(correo)}</strong>`:''].filter(Boolean).join(' o ');
  return `<section class="fam-card" id="famAcceso"><div class="fam-card-head"><h2>Tu acceso</h2><span>${correo?'teléfono y correo':'agrega tu correo'}</span></div>
    <p class="fam-acceso-txt">${formas?`Entras con ${formas}, y tu contraseña.`:'Entras con el usuario que te dio el club.'}</p>
    <form id="famCorreoForm" class="fam-acceso-form">
      <label for="famCorreo">${correo?'Cambiar mi correo':'Mi correo (opcional)'}</label>
      <span class="fam-acceso-fila"><input id="famCorreo" type="email" autocomplete="email" placeholder="tu@correo.com" value="${esc(correo)}"><button type="submit" class="fam-btn fam-btn-sm" id="famCorreoGuardar">Guardar</button></span>
      <small class="fam-hint">Con él también puedes entrar, y ahí te llegan recibos.</small>
      <div id="famCorreoMsg" class="fam-message hidden"></div>
    </form>
    <p class="fam-acceso-nota">Tu sesión se queda abierta en este celular hasta que toques <b>Salir</b>.</p></section>`;
}

function cableaAcceso(){
  $('famCorreoForm')?.addEventListener('submit',async e=>{
    e.preventDefault();msg('famCorreoMsg');
    const correo=$('famCorreo').value.trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)){msg('famCorreoMsg','Revisa tu correo, parece incompleto.');return;}
    const btn=$('famCorreoGuardar');btn.disabled=true;btn.textContent='Guardando…';
    try{
      const r=await rpc('v2_save_my_contact_email',{email:correo});
      if(state.home?.guardian)state.home.guardian.email=r?.email||correo;
      await renderCuenta();
      msg('famCorreoMsg','Listo. Ya puedes entrar también con tu correo.','success');
    }catch(error){msg('famCorreoMsg',friendly(error));btn.disabled=false;btn.textContent='Guardar';}
  });
}

// Las 7 modalidades de Becas Tannery City (app.scholarship_applications,
// mismos códigos que /v2/becas/) — 02/12/2026, Mich: "en todas las becas, la
// deportiva, la académica, pues todo, puedan tener el botón... pueden
// solicitar en todas". Deportiva y Tanner eran solo por nominación del club;
// ahora la familia también puede, escribiendo quién se acercó a nominar.
const BECA_PROGRAMAS=[
  {slug:'ingreso',titulo:'Apoyo de Ingreso',pista:'Eres nuevo y no puedes pagar completo'},
  {slug:'apoyo_familiar',titulo:'Beca de Apoyo Familiar',pista:'Ya estás en el club y tienes problemas económicos'},
  {slug:'academica',titulo:'Beca Académica',pista:'Tienes promedio de 9.0 o más'},
  {slug:'deportiva',titulo:'Beca Deportiva',pista:'Destacas por tu rendimiento o potencial · por nominación'},
  {slug:'tanner',titulo:'Beca Tanner',pista:'Representas los valores Tanner · por nominación'},
  {slug:'lealtad',titulo:'Beca Lealtad Tanner',pista:'Llevas 18 meses o más en el club'},
  {slug:'curtibrother',titulo:'Curtibrother',pista:'Conoces una empresa o persona que podría ayudar'}
];
const BECA_NOMINACION=new Set(['deportiva','tanner']);
// Convocatorias de becas, fase 3 (22/12/2026): estas 4 modalidades sólo son
// "ordinarias" mientras haya una convocatoria abierta; Apoyo de Ingreso y las
// nominaciones quedan siempre disponibles (así lo pidió el encargo original).
const BECA_DE_VENTANA=new Set(['apoyo_familiar','academica','lealtad','curtibrother']);
const BECA_ABIERTOS=new Set(['borrador','pendiente_pago','pago_recibido','enviada','en_revision_administrativa','info_pendiente','en_evaluacion','comite','presidencia']);
const BECA_ESTADO_TXT={pendiente_pago:'Pendiente de pago',pago_recibido:'Pago recibido',enviada:'Enviada, en espera',
  en_revision_administrativa:'En revisión',info_pendiente:'El club te pidió más información',en_evaluacion:'En evaluación',
  comite:'En comité',presidencia:'Con Presidencia',aprobada:'Aprobada',no_aprobada:'No aprobada',retirada:'Retirada'};

// La beca: o se ve la que ya tiene activa, o se eligen las modalidades. Solo
// puede haber UNA solicitud abierta a la vez (lo exige la base de datos):
// mientras una esté en curso, las otras 6 se ven bloqueadas, no ocultas.
// Convocatorias de becas, fase 2 (22/12/2026): el estado de la convocatoria
// vigente, puramente informativo — todavía no bloquea ninguna solicitud
// (eso espera a que Administración pueda publicar una convocatoria real).
const CAMPANA_TITULO={proxima:'Próxima convocatoria de becas',abierta:'Convocatoria de becas abierta',en_revision:'Convocatoria cerrada',cerrada:'Convocatoria cerrada'};
function campanaBlock(){
  const c=state.scholarshipCampaign;
  if(!c)return '';
  const nombre=`${c.season==='clausura'?'Clausura':'Apertura'} ${c.year}`;
  const abre=fmtDate(c.applicationOpenAt),cierra=fmtDate(c.applicationCloseAt);
  let texto;
  if(c.status==='proxima')texto=`Del ${abre} al ${cierra}. Prepara tu solicitud y revisa qué apoyos podrían aplicar para tu Tanner.`;
  else if(c.status==='abierta'){
    const dias=Math.max(0,Math.ceil((new Date(c.applicationCloseAt+'T23:59:59')-new Date())/86400000));
    texto=`Puedes enviar tu solicitud hasta el ${cierra}.`+(dias>0?` ${dias} día${dias===1?'':'s'} restante${dias===1?'':'s'}.`:'');
  }else texto='Las solicitudes de esta temporada se encuentran en revisión.';
  return `<div class="fam-campana" data-estado="${esc(c.status)}">
    ${c.status==='abierta'?'<span class="fam-campana-badge">BECAS ABIERTAS</span>':''}
    <strong>${esc(CAMPANA_TITULO[c.status]||'Convocatoria de becas')}</strong><span class="fam-campana-temporada">${esc(nombre)}</span>
    <p>${esc(texto)}</p>
  </div>`;
}
// Auditoría 23/12/2026 (puntos 10 y 16): la convocatoria también se ve en
// Inicio, sin buscarla. Una sola línea y un botón; sólo próxima o abierta.
function becasInicioBlock(){
  const c=state.scholarshipCampaign;
  if(!c||!['proxima','abierta'].includes(c.status))return '';
  const nombre=`${c.season==='clausura'?'Clausura':'Apertura'} ${c.year}`;
  const abierta=c.status==='abierta';
  const linea=abierta?`Puedes solicitar hasta el ${fmtDate(c.applicationCloseAt)}`:`Del ${fmtDate(c.applicationOpenAt)} al ${fmtDate(c.applicationCloseAt)}`;
  return `<button type="button" class="fam-card fam-atajo fam-becas-inicio" data-ir-becas data-estado="${esc(c.status)}">
    <span class="fam-nav-ico" data-i="star" aria-hidden="true"></span>
    <span>${abierta?'<em class="fam-campana-badge">BECAS ABIERTAS</em>':'<em class="fam-campana-badge proxima">PRÓXIMA CONVOCATORIA</em>'}<strong>Becas ${esc(nombre)}</strong><small>${esc(linea)}</small></span><i aria-hidden="true">›</i></button>`;
}
function historialBecasBlock(apps){
  const terminadas=(apps||[]).filter(a=>a.status==='aprobada'||a.status==='no_aprobada'||a.status==='retirada');
  if(!terminadas.length)return '';
  const filas=terminadas.map(a=>{
    const nombre=BECA_PROGRAMAS.find(m=>m.slug===a.modality)?.titulo||a.modality;
    const estado=a.status==='aprobada'?'Aprobada':a.status==='no_aprobada'?'No aprobada':'Retirada';
    const vigencia=a.status==='aprobada'
      ?(a.decidedEndsOn?`${fmtDate(a.decidedStartsOn)} – ${fmtDate(a.decidedEndsOn)}`:a.decidedStartsOn?`Desde ${fmtDate(a.decidedStartsOn)}`:'')
      :'';
    const porcentaje=a.decidedPercentage!=null?`${Number(a.decidedPercentage)}%`:'';
    return `<div class="fam-historial-fila"><div><strong>${esc(nombre)}</strong><small>${esc(fmtDate(a.createdAt))}</small></div>
      <div class="fam-historial-datos">${porcentaje?`<span>${esc(porcentaje)}</span>`:''}${vigencia?`<span>${esc(vigencia)}</span>`:''}<span class="fam-historial-estado" data-ok="${a.status==='aprobada'?'1':'0'}">${esc(estado)}</span></div></div>`;
  }).join('');
  return `<details class="fam-doc fam-historial"><summary><span><strong>Mis becas y apoyos</strong><span>Historial</span></span><i class="fam-doc-mark" aria-hidden="true"></i></summary>${filas}</details>`;
}
function benefitBlock(pw,apps,p){
  const completa=p?becaBlock(p):'';
  if(completa)return campanaBlock()+completa;
  const b=pw?.benefit;
  if(b?.has){
    const cuanto=b.percentage?`${Number(b.percentage)}% de descuento`
      :b.amount?`${money.format(Number(b.amount))} de apoyo`:'Apoyo activo';
    return `${campanaBlock()}<section class="fam-card" id="famBecas"><div class="fam-card-head"><h2>Tu beca</h2><span>activa</span></div>
      <div class="fam-mov"><span><strong>${esc(cuanto)}</strong><span>${
        b.since?`Desde ${fmtDate(b.since)}`:''}${b.until?` · hasta ${fmtDate(b.until)}`:''}</span></span></div>${historialBecasBlock(apps)}</section>`;
  }
  const lista=apps||[];
  const porModalidad=new Map();
  for(const a of lista){if(!porModalidad.has(a.modality))porModalidad.set(a.modality,a);}
  const abierta=lista.find(a=>BECA_ABIERTOS.has(a.status));
  const filas=BECA_PROGRAMAS.map(m=>{
    const a=porModalidad.get(m.slug);
    const estaAbierta=a&&BECA_ABIERTOS.has(a.status);
    const aprobada=a&&a.status==='aprobada';
    const rechazada=a&&(a.status==='no_aprobada'||a.status==='retirada');
    const bloqueada=!!abierta&&!estaAbierta;
    const sub=estaAbierta?(BECA_ESTADO_TXT[a.status]||'En revisión')
      :aprobada?'Aprobada — revisa tu beca activa arriba'
      :rechazada?'No procedió · puedes volver a pedirla'
      :bloqueada?'Primero se resuelve tu otra solicitud'
      :m.pista;
    let cuerpo;
    if(estaAbierta){
      const cuota=a.feeRequired?`<p class="fam-doc-body">Cuota de evaluación: <b>${esc(money.format(Number(a.feeAmount||200)))}</b>${
        a.feeStatus==='pending'?' · el club te dice cómo pagarla':a.feeStatus==='paid'?' · ya pagada':a.feeStatus==='waived'?' · exentada':''}</p>`:'';
      const nom=a.nominationDetail?`<p class="fam-doc-body"><b>Quién te nominó:</b> ${esc(a.nominationDetail)}</p>`:'';
      const info=a.status==='info_pendiente'&&a.infoRequestedNote?`<p class="fam-doc-body"><b>Qué te pidieron:</b> ${esc(a.infoRequestedNote)}</p>`:'';
      cuerpo=`<p class="fam-doc-body">Mandaste tu solicitud el ${esc(fmtDate(a.createdAt))}. El club te va a contestar.</p>${cuota}${nom}${info}`;
    }else if(bloqueada){
      cuerpo=`<p class="fam-doc-body">Ya tienes una solicitud de <b>${esc(BECA_PROGRAMAS.find(x=>x.slug===abierta.modality)?.titulo||'otra beca')}</b> en curso. Cuando se resuelva, puedes pedir esta.</p>`;
    }else{
      const previa=rechazada
        ?`<p class="fam-muted" style="margin:0 0 10px;font-size:12.5px">Tu solicitud anterior no procedió${a.decisionNote?`: ${esc(a.decisionNote)}`:'.'}</p>`:'';
      const cuotaAviso=['apoyo_familiar','academica','lealtad'].includes(m.slug)
        ?`<div class="fam-beca-cuota"><strong>Cuota de evaluación: $200</strong><p>Corresponde sólo al proceso administrativo y de evaluación. El pago no garantiza la aprobación ni un porcentaje específico.</p>
            <label class="fam-beca-acepto"><input type="checkbox" id="benefitFee-${m.slug}"> Entiendo que el pago no garantiza la aprobación de una beca.</label></div>`:'';
      const extraordinaria=BECA_DE_VENTANA.has(m.slug)&&state.scholarshipCampaign?.status!=='abierta'
        ?'<p class="fam-muted" style="margin:0 0 10px;font-size:12.5px">Hoy no hay convocatoria de becas abierta — tu solicitud se procesará como <b>extraordinaria</b>.</p>':'';
      const nominacion=BECA_NOMINACION.has(m.slug)
        ?`<label class="fam-sr" for="benefitNom-${m.slug}">Quién te nominó</label>
          <textarea id="benefitNom-${m.slug}" class="fam-textarea" rows="2" maxlength="500" placeholder="¿Quién del área deportiva se acercó contigo para nominarte, y cuándo?"></textarea>`:'';
      cuerpo=`${previa}${cuotaAviso}${extraordinaria}
        <label class="fam-sr" for="benefitReason-${m.slug}">Por qué solicitas ${esc(m.titulo)}</label>
        <textarea id="benefitReason-${m.slug}" class="fam-textarea" rows="4" maxlength="2000" placeholder="Cuéntanos por qué la necesitas. Entre más claro, mejor puede ayudarte el club."></textarea>
        ${nominacion}
        <div id="benefitMessage-${m.slug}" class="fam-message hidden"></div>
        <button class="fam-btn benefit-send" type="button" data-programa="${esc(m.slug)}">${extraordinaria?'Enviar solicitud extraordinaria':'Enviar solicitud'}</button>`;
    }
    return `<details class="fam-doc" data-modalidad="${esc(m.slug)}">
      <summary><span><strong>${esc(m.titulo)}</strong><span>${esc(sub)}</span></span>
        <i class="fam-doc-mark" data-ok="${aprobada?'1':'0'}" aria-hidden="true"></i></summary>
      ${cuerpo}
    </details>`;
  }).join('');
  const pasos=PASOS_BECA.map((x,i)=>`<li><b>${i+1}</b><span><strong>${esc(x.titulo)}</strong>${esc(x.texto)}</span></li>`).join('');
  return `${campanaBlock()}<section class="fam-card" id="famBecas"><div class="fam-card-head"><h2>Pide tu beca</h2><span>7 modalidades</span></div>
    <details class="fam-pago-mas fam-beca-como"><summary>Cómo funciona</summary><ol class="fam-guia-pasos">${pasos}</ol>${leerEnCentro('becas')}</details>
    <p class="fam-beca-diez">Los apoyos pueden comenzar desde el 10%. El club determina el porcentaje, la duración y las condiciones después de analizar cada caso.</p>
    <button type="button" class="fam-wizard-cta" id="famBecaWizardBtn">¿Qué beca podría aplicar para mí?</button>
    <p class="fam-beca-elige">Elige la modalidad y manda tu solicitud:</p>${filas}${historialBecasBlock(lista)}</section>`;
}

async function renderCuenta(){
  const p=currentPlayer();
  if(!p){$('famBody').innerHTML='<div class="fam-empty">Tu cuenta todavía no tiene un Tanner ligado. Avísale al club.</div>';return;}
  if(!state.statements[p.id]){
    $('famBody').innerHTML='<div class="fam-empty">Cargando tu estado de cuenta…</div>';
    try{state.statements[p.id]=await rpc('v2_portal_statement',{player_id:p.id});}
    catch(error){$('famBody').innerHTML=`<div class="fam-empty">${esc(friendly(error))}</div>`;return;}
  }
  // El papeleo no bloquea el saldo: si falla, la cuenta se ve igual.
  if(!state.paperwork[p.id]){
    try{state.paperwork[p.id]=await rpc('v2_portal_paperwork',{player_id:p.id});}
    catch(error){console.warn('papeleo',error);state.paperwork[p.id]={};}
  }
  // El acuerdo de pago (si lo hay) tampoco bloquea la cuenta.
  if(!(p.id in state.acuerdos)){
    try{state.acuerdos[p.id]=await rpc('v2_portal_agreement',{player_id:p.id});}
    catch(error){console.warn('acuerdo',error);state.acuerdos[p.id]=null;}
  }
  // Premio por puntualidad (h64/h67): tampoco bloquea la cuenta.
  if(!(p.id in state.puntualidad)){
    try{state.puntualidad[p.id]=await rpc('v2_portal_punctuality',{player_id:p.id});}
    catch(error){console.warn('puntualidad',error);state.puntualidad[p.id]=null;}
  }
  // Pagar con tarjeta (h112): tampoco bloquea; si falla queda la transferencia.
  if(!(p.id in state.enLinea)){
    try{state.enLinea[p.id]=await rpc('v2_portal_online_payment',{player_id:p.id});}
    catch(error){console.warn('pago en línea',error);state.enLinea[p.id]=null;}
  }
  // Becas Tannery City (02/12/2026): el sistema real con las 7 modalidades,
  // cuota y revisión — reemplaza el botón genérico viejo. Una sola llamada
  // trae las solicitudes de todos los hijos del tutor; se filtra por éste.
  if(!(p.id in state.scholarships)){
    try{
      const todas=await rpc('v2_portal_scholarship_my_applications')||[];
      state.scholarships[p.id]=todas.filter(a=>a.playerId===p.id);
    }catch(error){console.warn('becas',error);state.scholarships[p.id]=[];}
  }
  if(state.scholarshipCampaign===undefined){
    try{state.scholarshipCampaign=(await rpc('v2_portal_scholarship_campaign'))?.campaign||null;}
    catch(error){console.warn('convocatoria',error);state.scholarshipCampaign=null;}
  }
  // "Ganaste una beca" (23/12/2026): si hay una beca aprobada sin compromiso
  // de Embajador Tanner aceptado, se revela sola al abrir la cuenta.
  if(!becaPremio){
    const pendiente=(state.scholarships[p.id]||[]).find(a=>a.status==='aprobada'&&a.resultingBenefitId&&!a.ambassadorAcceptedAt);
    if(pendiente)abreBecaPremio(pendiente,p);
  }
  if(!(p.id in state.expediente)){
    try{state.expediente[p.id]=await rpc('v2_portal_expediente',{player_id:p.id})||null;}catch(_){state.expediente[p.id]=null;}
  }
  // Tanner por Tanner (22/12/2026): sólo tiene sentido pedirlo si ya hay beca activa.
  if(state.expediente[p.id]?.beca && !(p.id in state.tannerPorTanner)){
    try{state.tannerPorTanner[p.id]=await rpc('v2_portal_scholarship_tanner_status',{player_id:p.id});}
    catch(_){state.tannerPorTanner[p.id]=null;}
  }
  // Ficha del Tanner (h180): tampoco bloquea la cuenta.
  if(!(p.id in state.fichas)){
    try{state.fichas[p.id]=await rpc('v2_portal_ficha',{player_id:p.id});}catch(_){state.fichas[p.id]=null;}
  }
  await cargaFamilia();
  const fam=familiaConSaldo();
  const st=state.statements[p.id],pw=state.paperwork[p.id],linea=state.enLinea[p.id];
  const saldo=Number(st.summary?.balance||0);
  // Rediseño 12/2026: Cuenta eran 14 tarjetas en una sola tira. Ahora son
  // tres vistas: lo que debes y cómo pagarlo, lo que se ha movido, y los
  // trámites. Cada pestaña dice si tiene algo pendiente.
  const sub=!DE_LA_CASA&&state.cuentaSub==='becas'?'pagos':(state.cuentaSub||'pagos');
  const pedidosPorPagar=(linea?.pedidos||[]).length>0;
  const tramitesPend=pendientesDe([p],{[p.id]:st},{[p.id]:pw}).filter(x=>x.tipo!=='pago').length+(faltanDe(state.fichas[p.id]).length?1:0);
  const movs=(st.ledger||[]).filter(m=>m.kind!=='payment'||m.status==='posted').length;
  const seg=`<div class="fam-seg ${DE_LA_CASA?'fam-seg-4':'fam-seg-3'}" role="tablist" aria-label="Cuenta">
    <button type="button" role="tab" data-cuenta="pagos" aria-selected="${sub==='pagos'}">Pagos${saldo>0.004?'<i class="fam-seg-dot" aria-label="con saldo"></i>':''}</button>
    ${DE_LA_CASA?`<button type="button" role="tab" data-cuenta="becas" aria-selected="${sub==='becas'}">Beca</button>`:''}
    <button type="button" role="tab" data-cuenta="tramites" aria-selected="${sub==='tramites'}">Trámites${tramitesPend?`<em class="alerta">${tramitesPend}</em>`:''}</button>
    <button type="button" role="tab" data-cuenta="movimientos" aria-selected="${sub==='movimientos'}">Movimientos${movs?`<em>${movs}</em>`:''}</button></div>`;
  let cuerpo='';
  if(sub==='movimientos')cuerpo=ledgerBlock(st)||'<div class="fam-empty">Todavía no hay movimientos en tu cuenta.</div>';
  else if(sub==='becas')cuerpo=benefitBlock(pw,state.scholarships[p.id],p);
  else if(sub==='tramites')cuerpo=`${fichaTramiteHtml(p,state.fichas[p.id])}${lanzaMisionBlock(p)}${docsBlock(st)}${imagenBlock(pw,p)}${consentsBlock(pw)}${accesoBlock()}<section class="fam-card" id="famApariencia"><div class="fam-card-head"><h2>Apariencia</h2><span>claro, oscuro o como tu celular</span></div><div data-tema-aqui></div></section>`;
  else cuerpo=`${fam?familiaBlock(fam):balanceBlock(st,linea)}${acuerdoBlock(state.acuerdos[p.id])}${saldo>0.004||pedidosPorPagar?comoPagarBlock(p,saldo,linea):''}${monthsBlock(st)}${DE_LA_CASA?puntualidadBlock(state.puntualidad[p.id]):''}`;
  $('famBody').innerHTML=seg+cuerpo;
  $('famBody').querySelector('[data-jugar-tanner]')?.addEventListener('click',()=>abreMisiones(misionesDe([p],{[p.id]:st},{[p.id]:pw})));
  $('famBody').querySelectorAll('[data-cuenta]').forEach(b=>b.addEventListener('click',()=>{state.cuentaSub=b.dataset.cuenta;paint();}));
  $('famBody').querySelector('[data-ir-pagar]')?.addEventListener('click',e=>{e.preventDefault();document.getElementById('famComoPagar')?.scrollIntoView({behavior:'smooth',block:'start'});});
  {const t=document.querySelector('#famApariencia [data-tema-aqui]');if(t&&!t.firstChild){const c=controlDeTema();c.classList.add('tos-tema-claro');t.appendChild(c);}}
  cableaTramites(p);cableaAcceso();cableaComoPagar(p);cableaAcuerdo(p);cableaTannerPorTanner(p);cableaFicha($('famBody'));
}

/* El acuerdo de pago que pactó el club. La familia lo ve con sus fechas y
   toca "Enterado": queda registrado una vez, con la fecha, y el club lo ve en
   su seguimiento (pedido de Presidencia, 21/10/2026). */
const fechaCorta=iso=>new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'long'}).format(new Date(`${String(iso).slice(0,10)}T12:00:00`));
function acuerdoBlock(a){
  if(!a||!['active','broken','fulfilled'].includes(a.state))return '';
  const titulo={active:'Tu acuerdo de pago',broken:'Tu acuerdo tiene un pago vencido',fulfilled:'¡Cumpliste tu acuerdo!'}[a.state];
  const pct=Number(a.total)>0?Math.min(100,Math.round(Number(a.paid)/Number(a.total)*100)):0;
  const sub=a.state==='fulfilled'?'Gracias por ponerte al corriente.'
    :a.state==='broken'?`El pago de ${money.format(Number(a.next?.amount||0))} del ${fechaCorta(a.next?.due)} quedó pendiente. Al no cumplir el acuerdo vuelve a aplicar el recargo.`
    :`Tu próximo pago: ${money.format(Number(a.next?.amount||0))} el ${fechaCorta(a.next?.due)}. Mientras cumplas, no se cobra recargo.`;
  const pagos=(a.installments||[]).map(i=>`<li data-state="${esc(a.state==='fulfilled'?'paid':i.state)}"><span>${esc(fechaCorta(i.due))}</span><b>${money.format(Number(i.amount))}</b><small>${a.state==='fulfilled'||i.state==='paid'?'Pagado':i.state==='late'?'Vencido':'Pendiente'}</small></li>`).join('');
  const visto=a.acknowledgedAt
    ?`<p class="fam-acuerdo-visto">Lo viste el ${esc(fechaCorta(a.acknowledgedAt))}.</p>`
    :a.state==='fulfilled'?'':`<button type="button" class="fam-btn" id="acuerdoEnterado" data-acuerdo="${esc(a.id)}">Enterado</button><div id="acuerdoMensaje" class="fam-message hidden"></div>`;
  return `<section class="fam-card fam-acuerdo" data-state="${esc(a.state)}"><div class="fam-card-head"><h2>${esc(titulo)}</h2><span>${money.format(Number(a.paid))} de ${money.format(Number(a.total))}</span></div>
    <div class="fam-barra"><i style="width:${pct}%"></i></div><p class="fam-acuerdo-sub">${esc(sub)}</p><ol class="fam-pagos">${pagos}</ol>
    ${a.note?`<p class="fam-muted fam-acuerdo-nota">${esc(a.note)}</p>`:''}${visto}</section>`;
}
/* Premio por puntualidad (08/11/2026, Centro Tanner TC-146). La familia ve
   cómo va: mes por mes (pagado completo a más tardar el día 5) y qué premio
   lleva. Desde 2027; antes sólo se anuncia. */
const MESES_CORTOS=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov'];
// Sus parches: sólo si tiene. Sin conteos ni "le faltan": cuenta su historia.
function parchesBlock(lista,p){
  if(!Array.isArray(lista)||!lista.length)return '';
  if(!document.querySelector('link[href^="/v2/parches/parches.css"]'))document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/v2/parches/parches.css?v=20261229o">');
  const f=d=>new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric'}).format(new Date(`${String(d).slice(0,10)}T12:00:00`)).replace('.','');
  const code=x=>/campe/i.test(x.name||'')?'campeones':'iniciacion';
  const nums=numerosDeCampeon(lista.map(x=>Object.assign(x,{code:code(x)})));
  return `<section class="fam-card par-seccion-portal"><div class="fam-card-head"><h2>Sus parches</h2><span>lo que ha vivido en el club</span></div>
    <div class="par-fila">${lista.map(x=>`<div class="par-item">${parcheHtml(code(x),{titulo:x.name,numero:nums.get(x)})}<b>${code(x)==='campeones'?'Campeón':'Iniciación'}</b><small>${esc([x.reason||(x.variant==='baby'?'Baby':x.variant==='tanner'?'Tanner':''),f(x.awardedOn)].filter(Boolean).join(' · '))}</small></div>`).join('')}</div></section>`;
}
function puntualidadBlock(z){
  if(!z?.december)return '';
  const d=z.december,k=z.kit||{};
  if(d.state==='no_vigente')return `<section class="fam-card fam-punt"><div class="fam-card-head"><h2>Premio por puntualidad</h2><span>Desde enero</span></div>
    <p class="fam-acuerdo-sub">Paga la mensualidad completa a más tardar el día 5. De enero a noviembre a tiempo: <b>50% en diciembre</b>. De enero a mayo: <b>20% en el kit de agosto</b>.</p>
    <a class="fam-punt-liga" href="/centro-tanner/">Ver las reglas en Centro Tanner</a></section>`;
  const meses=(z.months||[]).map(m=>`<li data-state="${esc(m.state)}" title="${esc({a_tiempo:'A tiempo',tarde:'Tarde',pendiente:'Por venir',sin_cargo:'Sin cargo'}[m.state]||'')}"><span>${MESES_CORTOS[m.month-1]||''}</span></li>`).join('');
  const dic={ganado:'¡Ganaste 50% en diciembre! Se aplica solo.',en_curso:`Vas ${d.onTime} de 11 a tiempo: sigue así y diciembre te sale a mitad de precio.`,perdido:'Este año ya no alcanza para el 50% de diciembre: un mes se pagó tarde. El próximo año vuelves a empezar.',beca_completa:'Con beca completa este premio no aplica.'}[d.state]||'';
  const kit={ganado:'Ganaste 20% en el kit de agosto.',en_curso:`Kit de agosto: vas ${k.onTime} de 5 a tiempo para el 20%.`,perdido:'El 20% del kit ya no alcanza este año.'}[k.state]||'';
  // Su código (h74): llega el 1 de junio, vale hasta el 31 de agosto y es de un uso.
  const kc=z.kitCode,fc=f=>f?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'long'}).format(new Date(`${String(f).slice(0,10)}T12:00:00`)):'';
  const codigo=k.state!=='ganado'?'':!kc?'<p class="fam-punt-codigo">Tu código para el kit llega el 1 de junio y vale hasta el 31 de agosto.</p>'
    :kc.used?`<p class="fam-punt-codigo">Ya usaste tu código ${esc(kc.code)}${kc.orderFolio?` en el pedido ${esc(kc.orderFolio)}`:''}.</p>`
    :kc.expired?`<p class="fam-punt-codigo">Tu código ${esc(kc.code)} venció el ${esc(fc(kc.endsOn))}.</p>`
    :`<div class="fam-punt-codigo is-vivo"><span>Tu código para el kit</span><b>${esc(kc.code)}</b><small>20% · un solo uso · vale hasta el ${esc(fc(kc.endsOn))}. Úsalo en la Tienda o díctalo en el club.</small></div>`;
  const pct=Math.round(100*Number(d.onTime||0)/11);
  return `<section class="fam-card fam-punt" data-state="${esc(d.state)}"><div class="fam-card-head"><h2>Premio por puntualidad</h2><span>${Number(d.onTime||0)} de 11</span></div>
    <div class="fam-barra"><i style="width:${pct}%"></i></div>
    <ol class="fam-punt-meses">${meses}</ol>
    <p class="fam-acuerdo-sub">${esc(dic)}${kit?` ${esc(kit)}`:''}</p>${codigo}
    <a class="fam-punt-liga" href="/centro-tanner/">Ver las reglas en Centro Tanner</a></section>`;
}
function cableaAcuerdo(p){
  const b=$('acuerdoEnterado');if(!b)return;
  b.addEventListener('click',async()=>{
    b.disabled=true;
    try{
      const r=await rpc('v2_portal_acknowledge_agreement',{agreement_id:b.dataset.acuerdo});
      state.acuerdos[p.id]={...state.acuerdos[p.id],acknowledgedAt:r?.acknowledgedAt||new Date().toISOString()};
      renderCuenta();
    }catch(error){
      b.disabled=false;const m=$('acuerdoMensaje');if(m){m.textContent=friendly(error);m.classList.remove('hidden');}
    }
  });
}

function cableaTramites(p){
  $('famBody').querySelectorAll('[data-consent]').forEach(btn=>btn.addEventListener('click',async()=>{
    btn.disabled=true;btn.textContent='Firmando…';
    try{
      await rpc('v2_portal_accept_consent',{player_id:p.id,code:btn.dataset.consent});
      delete state.paperwork[p.id];
      await renderCuenta();
    }catch(error){
      await tosAlert({kicker:'PAPELES',title:'No se pudo firmar',message:friendly(error)});
      btn.disabled=false;btn.textContent=LEER_CON_TANNER.has(btn.dataset.consent)?'Acepto como tutor':'Leí y acepto';
    }
  }));
  const famFotos=$('famBody').querySelector('#famFotos');
  if(famFotos)cableaPermisos(famFotos,state.paperwork[p.id]||{},async decisiones=>{
    try{
      await rpc('v2_portal_decide_image_permissions',{player_id:p.id,decisiones});
      delete state.paperwork[p.id];
      await renderCuenta();
      avisoBreve('Listo: guardamos tus decisiones');
    }catch(error){
      await tosAlert({kicker:'FOTOS',title:'No se pudo guardar',message:friendly(error)});
      throw error;
    }
  });

  $('famBody').querySelectorAll('.benefit-send').forEach(enviar=>enviar.addEventListener('click',async()=>{
    const slug=enviar.dataset.programa;
    const motivo=$(`benefitReason-${slug}`)?.value.trim()||'';
    const msgId=`benefitMessage-${slug}`;
    if(motivo.length<20){msg(msgId,'Cuéntanos un poco más: al menos 20 caracteres.');return;}
    let nominacion=null;
    if(BECA_NOMINACION.has(slug)){
      nominacion=$(`benefitNom-${slug}`)?.value.trim()||'';
      if(nominacion.length<10){msg(msgId,'Cuéntanos quién te nominó y cuándo: al menos 10 caracteres.');return;}
    }
    const acepto=$(`benefitFee-${slug}`);
    if(acepto&&!acepto.checked){msg(msgId,'Marca la casilla: el pago de la cuota no garantiza la aprobación.');acepto.focus();return;}
    enviar.disabled=true;enviar.textContent='Enviando…';
    try{
      await rpc('v2_portal_scholarship_apply',{player_id:p.id,modality:slug,reason:motivo,nomination_detail:nominacion});
      delete state.scholarships[p.id];
      await renderCuenta();
    }catch(error){
      msg(msgId,friendly(error));
      enviar.disabled=false;enviar.textContent='Enviar solicitud';
    }
  }));
  $('famBecaWizardBtn')?.addEventListener('click',()=>abreBecaWizard());
}

/* ---------- Calendario ---------- */
async function renderCalendario(){
  // 09/12/2026, Mich: "no me gusta como se ve como lista... debería verse
  // como el calendario del link". Mismo formato que /calendario del staff:
  // el mes en cuadrícula y abajo la agenda del día que toques. Los
  // cumpleaños se prenden o apagan con un interruptor (se recuerda).
  const hoy=new Date();
  if(!state.calMes)state.calMes={y:hoy.getFullYear(),m:hoy.getMonth()};
  const {y,m}=state.calMes,llave=`${y}-${pad2(m+1)}`;
  state.calMeses=state.calMeses||{};
  if(!state.calMeses[llave]){
    $('famBody').innerHTML='<div class="fam-empty">Cargando calendario…</div>';
    try{state.calMeses[llave]=await rpc('v2_portal_calendar',{from_at:new Date(y,m,1).toISOString(),to_at:new Date(y,m+1,1).toISOString()})||[];}
    catch(error){$('famBody').innerHTML=`<div class="fam-empty">${esc(friendly(error))}</div>`;return;}
    if(state.tab!=='club'||state.clubSub!=='calendario')return;
  }
  const conCumples=localStorage.getItem('tc-familias-cumples')!=='no';
  const filas=(state.calMeses[llave]||[]).filter(e=>conCumples||e.kind!=='birthday').sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at));
  const porDia={};filas.forEach(e=>{(porDia[diaLocal(e.starts_at)]=porDia[diaLocal(e.starts_at)]||[]).push(e);});
  const hoyK=diaLocal(hoy);
  // Abre en hoy; si hoy no hay nada, en el siguiente día con algo del mes.
  if(!state.calDia||!state.calDia.startsWith(llave)){const dias=Object.keys(porDia).sort();state.calDia=hoyK.startsWith(llave)?(porDia[hoyK]?hoyK:(dias.find(k=>k>hoyK)||hoyK)):(dias[0]||`${llave}-01`);}
  const primero=new Date(y,m,1),dias=new Date(y,m+1,0).getDate(),hueco=(primero.getDay()+6)%7;
  const hhmm=d=>new Intl.DateTimeFormat('es-MX',{hour:'numeric',minute:'2-digit'}).format(new Date(d)).replace(/\s?([ap])\.?\s?m\.?/i,'$1');
  let celdas=['L','M','M','J','V','S','D'].map(x=>`<span class="fam-cal-sem" aria-hidden="true">${x}</span>`).join('')+'<span class="fam-cal-dia blank" aria-hidden="true"></span>'.repeat(hueco);
  for(let n=1;n<=dias;n++){
    const k=`${llave}-${pad2(n)}`,del=porDia[k]||[],ses=del.filter(e=>e.kind==='session'),cum=del.filter(e=>e.kind==='birthday');
    // 30/12/2026: eventos del club y días sin entreno también se ven en el mes.
    const evs=del.filter(e=>e.kind==='event'),sin=del.some(e=>e.kind==='no_training');
    const horas=[...new Set(ses.map(e=>hhmm(e.starts_at)))];
    const chips=(sin?'<i class="fam-cal-chip sin">Sin entreno</i>':horas.slice(0,1).map(h=>`<i class="fam-cal-chip">${esc(h)}</i>`).join('')+(horas.length>1?`<i class="fam-cal-chip mas">+${horas.length-1}</i>`:''))
      +(evs.length?'<i class="fam-cal-estrella" aria-hidden="true"></i>':'')
      +(cum.length?`<i class="fam-cal-pastel${cum.some(c=>c.mine)?' mio':''}" aria-hidden="true"></i>`:'');
    celdas+=`<button type="button" class="fam-cal-dia${k===hoyK?' hoy':''}${k===state.calDia?' sel':''}${((hueco+n-1)%7)>=5?' finde':''}${del.length?'':' vacio'}" data-dia="${k}" aria-pressed="${k===state.calDia}" aria-label="${n}${del.length?`, ${del.length} ${del.length===1?'actividad':'actividades'}`:''}"><b>${n}</b><span class="fam-cal-chips">${chips}</span></button>`;
  }
  const delDia=porDia[state.calDia]||[];
  const fecha=new Date(`${state.calDia}T12:00:00`);
  const titulo=state.calDia===hoyK?`Hoy · ${fecha.toLocaleDateString('es-MX',{day:'numeric',month:'long'})}`:fecha.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long'});
  const tarjeta=e=>{
    if(e.kind==='birthday')return `<article class="fam-cal-ev cumple${e.mine?' mio':''}"><span class="fam-cal-barra"></span><span class="fam-cal-main"><strong>${esc(e.title||'Cumpleaños')}</strong><small>${esc([e.category,e.mine&&'De su equipo'].filter(Boolean).join(' · ')||'Cumpleaños Tanner')}</small></span><span class="fam-cal-hora"><i class="fam-cal-pastel grande" aria-hidden="true"></i></span></article>`;
    if(e.kind==='no_training')return `<article class="fam-cal-ev sin"><span class="fam-cal-barra"></span><span class="fam-cal-main"><strong>No hay entrenamiento</strong><small>${esc([e.title,e.category||'Todo el club'].filter(Boolean).join(' · '))}</small></span><span class="fam-cal-hora">Todo el día</span></article>`;
    if(e.kind==='event'){
      const fin=e.endsOn&&e.endsOn!==state.calDia?`Hasta el ${new Date(`${e.endsOn}T12:00:00`).toLocaleDateString('es-MX',{day:'numeric',month:'long'})}`:'';
      const sube=[e.location,e.category||'Todo el club',fin].filter(Boolean).join(' · ');
      return `<article class="fam-cal-ev club"><span class="fam-cal-barra"></span><span class="fam-cal-main"><strong>${esc(e.title)}</strong><small>${esc(sube)}</small>${e.description?`<em class="fam-cal-desc">${esc(e.description)}</em>`:''}</span><span class="fam-cal-hora">${esc(e.timeTbd?'Horario por confirmar':e.allDay?'Todo el día':hhmm(e.starts_at))}</span></article>`;
    }
    const sub=[e.location,e.category].filter(Boolean).join(' · ');
    return `<article class="fam-cal-ev"><span class="fam-cal-barra"></span><span class="fam-cal-main"><strong>${esc(e.title||'Entrenamiento')}</strong><small>${esc(sub)}</small>${e.challenge?`<em class="fam-reto">Reto de la semana: ${esc(e.challenge)}</em>`:''}</span><span class="fam-cal-hora">${esc(hhmm(e.starts_at))}</span></article>`;
  };
  const nombreMes=primero.toLocaleDateString('es-MX',{month:'long'});
  $('famBody').innerHTML=`<section class="fam-card fam-cal">
      <div class="fam-cal-cab"><button type="button" class="fam-cal-flecha" data-mes="-1" aria-label="Mes anterior">‹</button>
        <h2><span>${esc(nombreMes.charAt(0).toUpperCase()+nombreMes.slice(1))}</span> ${y}</h2>
        <button type="button" class="fam-cal-flecha" data-mes="1" aria-label="Mes siguiente">›</button></div>
      <div class="fam-cal-grid">${celdas}</div>
      <label class="fam-cal-filtro"><input type="checkbox" data-cumples ${conCumples?'checked':''}><span class="fam-cal-switch" aria-hidden="true"></span><span>Cumpleaños Tanner</span></label>
    </section>
    <section class="fam-card fam-cal-agenda"><div class="fam-card-head"><h2>${esc(titulo.charAt(0).toUpperCase()+titulo.slice(1))}</h2>${state.calDia!==hoyK&&hoyK.startsWith(llave)?'<button type="button" class="fam-link" data-cal-hoy>Volver a hoy</button>':''}</div>
      ${delDia.length?delDia.map(tarjeta).join(''):'<p class="fam-muted" style="margin:0;font-size:13px">Nada este día.</p>'}</section>`;
  const body=$('famBody');
  body.querySelectorAll('[data-dia]').forEach(b=>b.addEventListener('click',()=>{state.calDia=b.dataset.dia;renderClub();}));
  body.querySelectorAll('[data-mes]').forEach(b=>b.addEventListener('click',()=>{const d=new Date(y,m+Number(b.dataset.mes),1);state.calMes={y:d.getFullYear(),m:d.getMonth()};state.calDia='';renderClub();}));
  body.querySelector('[data-cal-hoy]')?.addEventListener('click',()=>{state.calDia=hoyK;renderClub();});
  body.querySelector('[data-cumples]')?.addEventListener('change',e=>{try{localStorage.setItem('tc-familias-cumples',e.target.checked?'si':'no');}catch{}renderClub();});
}
const pad2=n=>String(n).padStart(2,'0');
const diaLocal=v=>{const d=new Date(v);return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;};

/* ---------- Progreso ---------- */
// Las etiquetas del profe vienen en clave; aquí se traducen. "goalkeeper" es un
// objeto anidado con las áreas de portero y se aplana al mismo nivel.
const SCORE_LABEL={tecnica:'Técnica',valores:'Valores',intensidad:'Intensidad',
  mentalidad:'Mentalidad',inteligencia:'Inteligencia',
  manos:'Manos',pies:'Pies',aereo:'Juego aéreo',mando:'Mando',colocacion:'Colocación'};
function aplanaScores(scores){
  const out=[];
  Object.entries(scores||{}).forEach(([k,v])=>{
    if(v&&typeof v==='object'){
      Object.entries(v).forEach(([k2,v2])=>{if(Number(v2)>0)out.push([SCORE_LABEL[k2]||k2,Number(v2)]);});
    }else if(Number(v)>0)out.push([SCORE_LABEL[k]||k,Number(v)]);
  });
  return out;
}
/* Valoración tipo futbolista (09/12/2026): radar de las 5 vertientes del
   Perfil Tanner, la anterior en gris debajo, y por vertiente si subió, bajó
   o se mantuvo. Escalas normalizadas a 1-5 en valoracion.js. */
const FLECHA={sube:'<path d="M12 5l7 8h-4.5v6h-5v-6H5z"/>',baja:'<path d="M12 19l-7-8h4.5V5h5v6H19z"/>',igual:'<path d="M4 10h16v4H4z"/>'};
const TEXTO_TENDENCIA={sube:'Subió',baja:'Bajó',igual:'Igual'};
function evaluacionBlock(ev,ant,i=0,temporadas){
  const anterior=ant?.ev||null;
  const momento=momentoDe(ev.date,temporadas);
  const meta=[momento,ev.by&&`Por ${ev.by}`,ev.date&&fmtDate(ev.date)].filter(Boolean).join(' · ');
  const objetivo=(etiqueta,texto)=>texto?`<div class="fam-goal"><small>${etiqueta}</small><p>${esc(texto)}</p></div>`:'';
  const portero=Object.entries(ev.scores?.goalkeeper||{}).filter(([,v])=>Number(v)>0)
    .map(([k,v])=>`<span>${esc(SCORE_LABEL[k]||k)} <b>${Number(v)}</b></span>`).join('');
  const pie=`${portero?`<div class="fam-val-portero"><small>Portero</small>${portero}</div>`:''}${objetivo('OBJETIVO DEPORTIVO',ev.sports_objective)}${objetivo('OBJETIVO FORMATIVO',ev.formative_objective)}${objetivo('NOTAS DEL PROFE',ev.notes)}`;
  if(!tieneVertientes(ev))return `<section class="fam-card"><div class="fam-card-head"><h2>Valoración</h2><span>${esc(meta)}</span></div>
    <p class="fam-muted" style="margin:0 0 8px;font-size:12.5px">Sin calificaciones capturadas.</p>${pie}</section>`;
  const p=puntosDe(ev),cmp=comparar(ev,anterior);
  const filas=VERTIENTES.map(v=>{
    const x=p[v.key],c=cmp[v.key];
    const chip=c?`<span class="fam-val-tend" data-t="${c.tendencia}"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">${FLECHA[c.tendencia]}</svg>${TEXTO_TENDENCIA[c.tendencia]}${c.tendencia==='igual'?'':` ${c.delta>0?'+':''}${String(c.delta).replace('.',',')}`}</span>`:'';
    return `<li data-vertiente="${v.key}"><span class="fam-val-nom"><strong>${esc(v.nombre)}</strong><small>${esc(nivelDe(x))}</small></span>
      <span class="fam-val-barra"><i style="width:${x==null?0:x*20}%"></i></span><b>${x==null?'—':String(x).replace('.',',')}</b>${chip}</li>`;}).join('');
  const resumen=anterior?(()=>{const t=Object.values(cmp).filter(Boolean);const s=t.filter(x=>x.tendencia==='sube').length,b=t.filter(x=>x.tendencia==='baja').length;
    return `<p class="fam-val-resumen">${ant.inicial?'Contra su evaluación inicial':'Contra su valoración'} del ${esc(fmtDate(anterior.date))}: <b>${s} ${s===1?'subió':'subieron'}</b>${b?`, ${b} ${b===1?'bajó':'bajaron'}`:''}.</p>`;})():'';
  return `<section class="fam-card fam-valoracion${i?' anterior':''}"><div class="fam-card-head"><h2>${i?'Valoración anterior':'Su valoración'}</h2><span>${esc(meta)}</span></div>
    <div class="fam-val-radar">${radarSvg(ev,anterior)}
      ${anterior?`<p class="fam-val-leyenda"><span class="ahora"></span>Esta <span class="antes"></span>${ant.inicial?"La inicial":"La anterior"}</p>`:''}</div>
    ${resumen}<ul class="fam-val-lista">${filas}</ul>
    <p class="fam-val-escala">Escala del Perfil Tanner: 3 es <b>En nivel</b>, donde debe estar para su categoría. No se compara con sus compañeros.</p>${pie}</section>`;
}
/* "Esta semana aprendemos" (B, 09/11/2026): el Reto (o mundo Baby) que
   Dirección Deportiva publicó para su categoría esta semana, la pregunta del
   Reto y lo que buscamos ver en la cancha. Sin semana publicada, no sale. */
function cargaSemana(p){
  if(p.id in state.semanas)return null;
  return rpc('v2_portal_week',{player_id:p.id}).then(r=>{state.semanas[p.id]=r||null;}).catch(()=>{state.semanas[p.id]=null;});
}
/* h122 (13/12/2026) "Cómo nos fue" y "Lo que viene": el resultado de la
   semana pasada (lo que contestó el profe al cerrar, por mayoría; su nota no
   sale) y las siguientes semanas YA publicadas. Nada en borrador. */
const COMO_NOS_FUE={si:['¡Lo logramos!','si'],a_veces:['Vamos avanzando','a-veces'],todavia_no:['Todavía no','todavia']};
function diaCorto(v){const d=new Date(`${String(v||'').slice(0,10)}T12:00:00`);
  return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short'}).format(d).replace('.','');}
function semanaExtras(w){
  const l=w?.lastWeek,r=l&&COMO_NOS_FUE[l.result];
  const fue=r&&l.name?`<div class="fam-semana-fue ${r[1]}"><small>La semana pasada · ${esc(l.name)}</small><strong>${r[0]}</strong>${l.result==='todavia_no'?`<span>${l.repeats?'Lo repasamos esta semana.':'Lo seguimos practicando.'}</span>`:''}</div>`:'';
  const prox=(Array.isArray(w?.next)?w.next:[]).filter(x=>x?.name);
  const viene=prox.length?`<div class="fam-semana-viene"><small>Lo que viene</small><ul>${prox.map(x=>`<li><span>${esc(diaCorto(x.weekStart))}</span><b>${esc(x.name)}</b></li>`).join('')}</ul></div>`:'';
  return fue+viene;
}
/* Temporadas (h153, 23/12/2026): una línea, sin ruido. "Clausura 2027 ·
   semana 3 de 24", "Arranca el 4 ene", "Semanas de Copa". */
const MES_CORTO=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const diaMes=v=>{const d=new Date(`${String(v).slice(0,10)}T12:00:00`);return `${d.getDate()} ${MES_CORTO[d.getMonth()]}`;};
function temporadaLinea(t){
  if(!t?.name)return '';
  const copa=t.copa?.name?`${t.copa.name} · ${diaMes(t.copa.startsOn)}`:`${t.cierre} · desde el ${diaMes(t.cierreDesde)}`;
  const txt=t.fase==='proxima'?`Arranca el ${diaMes(t.startsOn)}`:t.fase==='cierre'?(t.cierre==='Festival Baby'?'Semanas del Festival Baby':'Semanas de Copa')
    :t.fase==='pausa'?'Semana de pausa':t.semana?`Semana ${t.semana} de ${t.semanas}`:'';
  return `<p class="fam-temp-linea"><b>${esc(t.name)}</b>${txt?` · ${esc(txt)}`:''}${t.fase!=='cierre'?`<span>${esc(copa)}</span>`:''}</p>`;
}
/* Cada valoración dice si fue la inicial o la final de su temporada (h146). */
function momentoDe(fecha,lista){
  const f=String(fecha||'').slice(0,10);
  const t=(lista||[]).find(x=>f>=x.startsOn&&f<=x.endsOn);
  if(!t)return '';
  const dia=(base,n)=>{const d=new Date(`${base}T12:00:00`);d.setDate(d.getDate()+n);return d.toISOString().slice(0,10);};
  // Final: las 2 últimas semanas. Inicial: semanas 4–5 (con margen hasta la 8 si se atrasó). Las de en medio no llevan etiqueta.
  if(f>=dia(t.endsOn,-13))return `Evaluación final · ${t.name}`;
  return f<dia(t.startsOn,56)?`Evaluación inicial · ${t.name}`:'';
}
/* Evolución de la temporada (h157, 23/12/2026): la evaluación final se
   compara contra la inicial de esa misma temporada, no contra la anterior
   que haya. Así la familia ve cuánto avanzó su Tanner en el semestre. */
function anteriorPara(ev,resto,temporadas){
  const f=String(ev.date||'').slice(0,10),t=(temporadas||[]).find(x=>f>=x.startsOn&&f<=x.endsOn);
  if(t&&/final/.test(momentoDe(ev.date,temporadas))){
    const ini=resto.filter(x=>tieneVertientes(x)&&String(x.date||'').slice(0,10)>=t.startsOn&&/inicial/.test(momentoDe(x.date,temporadas))).at(-1);
    if(ini)return {ev:ini,inicial:true};
  }
  const a=resto.find(tieneVertientes);
  return a?{ev:a,inicial:false}:null;
}
function semanaBlock(w,p,conNombre){
  const nombre=String(p?.first_name||'').trim().split(/\s+/)[0];
  const extras=semanaExtras(w),tl=temporadaLinea(w?.season);
  const sub=esc([conNombre&&nombre,w?.category].filter(Boolean).join(' · '));
  // h90 · D (12/11/2026): sin Reto publicado, la familia ve el objetivo que
  // escribió el Formador en su sesión, para que la semana no salga vacía.
  if(!w?.primary?.name){
    const obj=String(w?.objective||'').trim();
    if(!obj)return extras||tl?`<section class="fam-card fam-semana"><div class="fam-card-head"><h2>Formación</h2><span>${sub}</span></div>${tl}${extras}</section>`:'';
    return `<section class="fam-card fam-semana"><div class="fam-card-head"><h2>Esta semana trabajamos</h2><span>${sub}</span></div>${tl}
    <div class="fam-semana-reto"><small>OBJETIVO DE LA SEMANA</small><strong>${esc(obj)}</strong></div>
    <p class="fam-muted fam-semana-casa">En casa: pregúntale cómo le fue con esto.</p>${extras}</section>`;
  }
  const frase=w.baby?(w.primary.phrase||w.primary.question):(w.primary.question||w.primary.phrase);
  return `<section class="fam-card fam-semana"><div class="fam-card-head"><h2>Esta semana aprendemos</h2><span>${sub}</span></div>${tl}
    <div class="fam-semana-reto"><small>${w.baby?'MUNDO':'RETO'}</small><strong>${esc(w.primary.name)}</strong>${frase?`<p>“${esc(frase)}”</p>`:''}</div>
    ${String(w.behavior||'').trim()?`<p class="fam-semana-busca"><b>Buscamos:</b> ${esc(w.behavior)}</p>`:''}
    <p class="fam-muted fam-semana-casa">En casa: pregúntale cómo le fue con esto.</p>${extras}</section>`;
}
async function renderProgreso(){
  const p=currentPlayer();
  if(!p){$('famBody').innerHTML='<div class="fam-empty">Tu cuenta todavía no tiene un Tanner ligado. Avísale al club.</div>';return;}
  const paraInsignia=Promise.all([
    state.statements[p.id]?null:rpc('v2_portal_statement',{player_id:p.id}).then(r=>{state.statements[p.id]=r;}).catch(()=>{}),
    state.paperwork[p.id]?null:rpc('v2_portal_paperwork',{player_id:p.id}).then(r=>{state.paperwork[p.id]=r||{};}).catch(()=>{}),
    (p.id in state.expediente)?null:rpc('v2_portal_expediente',{player_id:p.id}).then(r=>{state.expediente[p.id]=r||null;}).catch(()=>{state.expediente[p.id]=null;})]);
  if(!state.progress[p.id]){
    $('famBody').innerHTML='<div class="fam-empty">Cargando cómo va tu Tanner…</div>';
    try{[state.progress[p.id]]=await Promise.all([rpc('v2_portal_progress',{player_id:p.id}),paraInsignia]);}
    catch(error){$('famBody').innerHTML=`<div class="fam-empty">${esc(friendly(error))}</div>`;return;}
  }else await paraInsignia;
  const d=state.progress[p.id]||{},a=d.attendance||{},nombre=nombreDe(p);
  const pct=a.percent==null?null:Number(a.percent);
  const hero=`${playerProfileBlock(p)}${tableroBlock(p)}${tiempoBlock(p)}${DE_LA_CASA?aprendeBlock(p):''}`;
  // Antes decia solo "Asistió" o "Faltó": un retardo salia como falta y una
  // justificada tambien, sin decir que estaba justificada. El estado real de
  // la base tiene cuatro valores y la familia merece verlos.
  const recientes=(d.recent||[]).map(r=>{
    const et=etiquetaDeEstado(r.status);
    const tono=et.nivel==='ok'?'var(--fam-ok)':(et.nivel==='bajo'?'var(--fam-danger)':'var(--fam-warn, #8a6410)');
    return `<div class="fam-mov"><span><strong>${esc(r.title||'Entrenamiento')}</strong><span>${esc(fmtDate(r.date))}</span></span><b style="color:${tono}">${esc(et.texto)}</b></div>`;
  }).join('');
  const listaAsistencia=recientes
    ? `<section class="fam-card"><div class="fam-card-head"><h2>Últimos entrenamientos</h2><span>${(d.recent||[]).length}</span></div>${recientes}</section>`
    : `<section class="fam-card"><div class="fam-card-head"><h2>Últimos entrenamientos</h2></div><p class="fam-muted" style="margin:0;font-size:12.5px">Todavía no hay listas tomadas para tu Tanner.</p></section>`;
  const evs=d.evaluations||[];
  const valoraciones=()=>{const temporadas=state.semanas[p.id]?.season?.list||[];return evs.length?evs.map((ev,i)=>evaluacionBlock(ev,anteriorPara(ev,evs.slice(i+1),temporadas),i,temporadas)).join('')
    : `<section class="fam-card"><div class="fam-card-head"><h2>Valoración</h2></div><p class="fam-muted" style="margin:0;font-size:12.5px">Sus profes todavía no capturan una valoración. Aquí la vas a ver en cuanto la hagan.</p></section>`;;};
  // La lista de entrenamientos ya vive en "Asistencia del mes" (con meses
  // para atrás); repetirla abajo enseñaba otro porcentaje y confundía.
  // Parches (h78): la historia de su hijo en el club vive con su ficha. No bloquea.
  await Promise.all([cargaSemana(p),(p.id in state.parches)?null:
    rpc('v2_portal_patches',{player_id:p.id}).then(r=>{state.parches[p.id]=r||[];}).catch(e=>{console.warn('parches',e);state.parches[p.id]=[];})]);
  if(currentPlayer()?.id!==p.id)return;
  $('famBody').innerHTML=hero+semanaBlock(state.semanas[p.id],p,false)+parchesBlock(state.parches[p.id],p)+'<div id="famStaff"></div>'+tarjetaDelMes(p)+valoraciones()+(recientes?'':listaAsistencia);
  cableaAdn($('famBody'));
  $('famBody').querySelector('[data-ver-foto]')?.addEventListener('click',()=>verFoto(p));
  cargarMesDeAsistencia(p);
  pintaStaffDelHijo(p);
  // La foto llega firmada aparte, igual que en Cuenta.
  if(!p._photo&&p.photo_thumb_path){
    const url=await signPhoto(p);
    if(url){p._photo=url;const box=document.querySelector(`[data-profile-photo="${CSS.escape(String(p.id))}"]`);
      if(box)box.innerHTML=`<img src="${esc(url)}" alt="Foto de ${esc(nombre)}">`;}
  }
}

/* Foto en grande (09/12/2026). Mich: "deberían de salir la foto... y si le
   das click que se haga más grande". El avatar usa la miniatura (contrato de
   egress); la original sólo se firma cuando la familia la pide. Si el club
   cambia la foto por la oficial, aquí sale la nueva sin hacer nada. */
async function verFoto(p){
  const nombre=[p.first_name,p.last_name].filter(Boolean).join(' ')||'Tanner';
  document.getElementById('famFoto')?.remove();
  const box=document.createElement('div');
  box.id='famFoto';box.className='modal-backdrop fam-foto-fondo';
  box.innerHTML=`<div class="fam-foto-ventana" role="dialog" aria-modal="true" aria-label="Foto de ${esc(nombre)}">
    <div class="ventana-cabeza fam-foto-cabeza"><span><strong>${esc(nombre)}</strong><small>${esc([p.category,p.jersey_number&&`#${p.jersey_number}`].filter(Boolean).join(' · '))}</small></span>
      <button type="button" class="ventana-cerrar fam-mision-x" aria-label="Cerrar">✕</button></div>
    <div class="fam-foto-marco">${p._photo?`<img src="${esc(p._photo)}" alt="Foto de ${esc(nombre)}">`:''}</div></div>`;
  document.body.appendChild(box);document.body.classList.add('fam-sin-scroll');
  const cierra=()=>{box.remove();document.body.classList.remove('fam-sin-scroll');};
  box.addEventListener('click',e=>{if(e.target===box)cierra();});
  box.addEventListener('keydown',e=>{if(e.key==='Escape')cierra();});
  box.querySelector('.ventana-cerrar').addEventListener('click',cierra);
  box.querySelector('.ventana-cerrar').focus();
  if(!p.photo_path)return;
  try{
    const url=await getSignedPhotoUrl(supabase,p.photo_bucket||'tanneros-private',p.photo_path);
    const marco=box.querySelector('.fam-foto-marco');
    if(url&&marco){const img=new Image();img.alt=`Foto de ${nombre}`;img.onload=()=>{marco.replaceChildren(img);};img.src=url;}
  }catch(e){/* se queda la miniatura */}
}
/* El puesto se dice por su área, no por el título que capturó el sistema:
   "Operaciones" en Dirección deportiva confundía a las familias. */
const PUESTOS={formador:'Formador',academia:'Formador',direccion:'Dirección deportiva',coordinacion:'Coordinación'};
function puestoDe(s){return PUESTOS[s.level]||s.title||'Staff';}

/* Sus profes (13/10/2026, "que los papás vean cuál es su entrenador"): los
   formadores de su categoría y Dirección deportiva, con foto, nombre y puesto.
   Sin teléfono: así lo decidió Presidencia. */
async function pintaStaffDelHijo(p){
  const box=document.getElementById('famStaff');if(!box)return;
  if(!state.staff){try{state.staff=await rpc('v2_portal_staff')||[];}catch(e){state.staff=[];}}
  const cat=String(p.category||'').trim().toLowerCase();
  const suyos=(state.staff||[]).filter(s=>s.level==='direccion'||(s.categories||[]).some(c=>String(c).trim().toLowerCase()===cat))
    .sort((a,b)=>(a.level==='formador'?0:1)-(b.level==='formador'?0:1));
  if(!suyos.length||document.getElementById('famStaff')!==box)return;
  const persona=s=>`<div class="fam-staff-p"><span class="fam-staff-cara" data-staff-foto="${esc(s.photoThumbPath||'')}">${esc(String(s.fullName||'').split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase())}</span><span><strong>${esc(s.fullName)}</strong><small>${esc(puestoDe(s))}</small></span></div>`;
  const grupos=[['Formadores',suyos.filter(s=>s.level!=='direccion')],['Dirección deportiva',suyos.filter(s=>s.level==='direccion')]].filter(g=>g[1].length);
  box.innerHTML=`<section class="fam-card fam-profes"><div class="fam-card-head"><h2>Sus profes</h2><span>${esc(p.category||'')}</span></div>
    ${grupos.map(([t,l])=>`<p class="fam-staff-grupo">${t}</p><div class="fam-staff">${l.map(persona).join('')}</div>`).join('')}
    <div class="fam-organigrama"><span class="fam-organigrama-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="5" rx="1.5"/><rect x="3" y="16" width="6" height="5" rx="1.5"/><rect x="15" y="16" width="6" height="5" rx="1.5"/><path d="M12 8v4M6 16v-2h12v2"/></svg></span>
      <span><strong>Organigrama del club</strong><small>Quién es quién en el club, de Presidencia a cada categoría.</small></span><em>Próximamente</em></div></section>`;
  const rutas=suyos.map(s=>s.photoThumbPath).filter(Boolean);
  if(!rutas.length)return;
  try{const urls=await getSignedPhotoUrls(supabase,'tanneros-private',rutas)||{};
    box.querySelectorAll('[data-staff-foto]').forEach(el=>{const u=urls[el.dataset.staffFoto];if(u)el.innerHTML=`<img src="${esc(u)}" alt="">`;});}catch(e){/* se quedan las iniciales */}
}

/* ---------- Tienda ----------

   10/12/2026 (h120): todo pedido termina en la tienda oficial (/tienda). Aquí
   quedan la tarjeta "El uniforme de <Tanner>" (ya llena, un toque a la
   tienda), la vitrina y "Comprar otra vez". Ya no hay carrito ni "Apartar"
   dentro del portal: eran dos tiendas para lo mismo. Las reglas de cada
   línea siguen en /v2/tienda.js, las mismas que usa la tienda. */
// La vitrina es una colección: sólo miniaturas, firmadas por el caché compartido
// (docs/MEDIA_EGRESS_ARCHITECTURE.md). Un producto sin miniatura se queda con
// su recuadro en vez de arrastrar el original.
async function pintaFotos(rows){
  const porBucket={};
  rows.forEach(p=>{
    const path=p.photo_thumb_path;
    if(!path)return;
    const b=p.photo_bucket||'tanneros-private';
    (porBucket[b]=porBucket[b]||[]).push({id:p.id,path,name:p.name});
  });
  for(const b of Object.keys(porBucket)){
    try{
      const mapa=await getSignedPhotoUrls(supabase,b,porBucket[b].map(x=>x.path));
      porBucket[b].forEach(x=>{
        const url=mapa[x.path];if(!url)return;
        const box=document.querySelector(`[data-shot="${CSS.escape(String(x.id))}"]`);
        if(box)box.innerHTML=`<img src="${esc(url)}" alt="${esc(x.name||'Producto')}" loading="lazy">`;
        // La vitrina de arriba usa las mismas fotos: no se firma nada dos veces.
        const vit=document.querySelector(`[data-vit="${CSS.escape(String(x.id))}"]`);
        if(vit){vit.style.backgroundImage=`url("${url.replace(/"/g,'%22')}")`;vit.classList.add('con-foto');}
      });
    }catch(e){console.warn('fotos de la tienda',e);}
  }
}

async function renderTienda(){
  if(!state.catalog){
    $('famBody').innerHTML='<div class="fam-empty">Cargando tienda…</div>';
    try{state.catalog=await rpc('v2_portal_catalog');}
    catch(error){$('famBody').innerHTML=`<div class="fam-empty">${esc(friendly(error))}</div>`;return;}
  }
  /* El catalogo llega en dos formas.
   *
   * La de siempre era un arreglo pelon de productos. La nueva es
   * {products, bundles}, porque los kits viven en otra tabla y hasta hoy no
   * llegaban al portal. Se aceptan LAS DOS para que a quien tenga la pagina
   * abierta en el momento del despliegue no se le rompa la tienda. */
  const datos=state.catalog;
  // Ofertas (g5): el precio de oferta como precio, y el de antes para tacharlo.
  const conR=conRecargo({products:(Array.isArray(datos)?datos:(datos?.products||[])).map(conOferta),bundles:Array.isArray(datos)?[]:(datos?.bundles||[])},datos?.recargoMangaLarga,datos?.recargoPersonalizacion);
  const productos=conR.products;
  const kits=conR.bundles.map(k=>conOpcionesDeKit(kitConOferta(k),productos));
  state.kitsVisibles=kits;
  const rows=acomodaVitrina(productos);
  // Comprar otra vez (13/10/2026): el último pedido de este Tanner.
  const jugador=currentPlayer();
  if(jugador&&!(jugador.id in state.ultimoPedido)){
    try{state.ultimoPedido[jugador.id]=await rpc('v2_portal_last_order',{player_id:jugador.id});}catch(e){state.ultimoPedido[jugador.id]=null;}
  }
  const ultimo=jugador?state.ultimoPedido[jugador.id]:null;
  const otraVez=armaRecompra(ultimo,productos,kits);
  const bloqueOtraVez=(ultimo&&otraVez.lineas.length)
    ? (()=>{const piezas=otraVez.lineas.reduce((n,l)=>n+(l.kind==='bundle'?1:Number(l.cantidad||1)),0);
        const total=totalDelCarrito(otraVez.lineas.reduce((c,l)=>agregaAlCarrito(c,l),{}));
        const meses=mesesDesde(ultimo.createdAt);
        const quePide=otraVez.lineas.slice(0,3).map(l=>[l.nombreProducto,l.talla||(l.piezas||[]).map(x=>x.talla).filter(Boolean)[0]].filter(Boolean).join(' · ')).join(', ');
        return `<section class="fam-card fam-otravez"><div class="fam-card-head"><h2>Comprar otra vez</h2><span>${piezas} pieza${piezas===1?'':'s'}</span></div>`
          +`<p class="fam-otravez-que">${esc(quePide)}${otraVez.lineas.length>3?'…':''}</p>`
          +(meses>=6?`<p class="fam-otravez-aviso">Tu último pedido fue hace ${meses} meses: revisa que la talla le siga quedando.</p>`:'')
          +(otraVez.faltan.length?`<p class="fam-otravez-aviso">${esc(otraVez.faltan.join(' · '))}</p>`:'')
          +`<button type="button" class="fam-otravez-btn" data-otravez>Pedir lo mismo · ${money.format(total)}</button></section>`;})()
    : '';
  if(!rows.length&&!kits.length){$('famBody').innerHTML='<div class="fam-empty">Todavía no hay productos publicados.</div>';return;}
  /* Una sola tienda (09/12/2026). Presidencia: "que se vean fotos de la
     tienda… abajo se ve, pero como que está repetido". Arriba, una vitrina con
     las fotos reales y UN botón a la tienda oficial (/tienda), que ya reconoce
     a la familia y trae sus datos cargados. Abajo, apartar rápido sin salir. */
  const tiendaExt=String(state.home?.organization?.storeUrl||'');
  const ligaTienda=/^https:\/\//i.test(tiendaExt)?tiendaExt:'/tienda';
  const conFoto=rows.filter(p=>p.photo_thumb_path).slice(0,8);
  const vitrina=`<section class="fam-vitrina"><div class="fam-vit-txt"><span class="fam-vit-sello">Tienda oficial</span><h2>Viste los colores</h2><p>Jerseys, kits y entrenamiento. Con tu cuenta, tus datos ya van cargados.</p></div>`
    +(conFoto.length?`<div class="fam-vit-tira">${conFoto.map(p=>`<a class="fam-vit-foto" data-vit="${esc(p.id)}" href="${esc(ligaTienda==='/tienda'?`/tienda#/p/${encodeURIComponent(p.id)}`:ligaTienda)}"><span>${esc(p.name||'Producto')}</span></a>`).join('')}</div>`:'')
    +`<a class="fam-store" data-tienda-oficial href="${esc(ligaTienda)}">Entrar a la tienda oficial</a></section>`;
  /* El uniforme del Tanner (h120, 10/12/2026). Mich: "un formulario chido
     no larguísimo que se pueda prellenar con los datos del Tanner ... la idea
     es que todo pedido se termine en la tienda". Ya no se aparta desde aquí:
     la tarjeta arma el kit con lo que sabemos (nombre, número, Niño/Adulto,
     tallas del último pedido o las que la familia eligió) y lo deja en el
     carrito de la tienda oficial, en "Confirmar pedido". El semáforo dice si
     ya tiene sus 2 uniformes: quien ya los tiene no recibe ninguna alerta.
     Reglas sin DOM en /v2/familias/uniforme.js. */
  const uni=jugador?await uniformeDe(jugador):null;
  const kitUni=kitDelUniforme(kits);
  const op=jugador&&kitUni?opcionesUniforme(jugador,kitUni,ultimo,productos):null;
  const aTienda=ligaTienda==='/tienda';
  await cargaMisPedidos(state.home?.players||[]);
  if(state.tab!=='tienda')return;
  $('famBody').innerHTML=`${misPedidosBlock(state.home?.players||[],{completo:true})}${tarjetaUniforme(jugador,uni,kitUni,op,ultimo,ligaTienda)}<div id="famPreventasTienda" class="fam-pv-caja"></div>${vitrina}${bloqueOtraVez}`;
  pintaPreventas($('famPreventasTienda'),depsPreventa());
  pintaFotos(rows);
  const cuerpo=$('famBody');
  if($('famMisPedidos'))cableaComoPagar((state.home?.players||[])[0],$('famMisPedidos'));
  const repinta=()=>renderTienda();
  if(jugador&&kitUni&&op){
    const id=jugador.id;
    cuerpo.querySelectorAll('[data-uni-tier]').forEach(b=>b.addEventListener('click',()=>{state.uniOp[id]={...op,tier:b.dataset.uniTier,motivo:null};repinta();}));
    cuerpo.querySelectorAll('[data-uni-jersey]').forEach(caja=>caja.addEventListener('click',e=>{
      const b=e.target.closest('[data-pid]');if(!b)return;
      state.uniOp[id]={...conJersey(kitUni,op,caja.dataset.uniJersey,b.dataset.pid),abiertos:op.abiertos,motivo:null};repinta();
    }));
    cuerpo.querySelectorAll('[data-uni-talla]').forEach(caja=>caja.addEventListener('click',e=>{
      const b=e.target.closest('[data-t]');if(!b)return;
      const tipo=caja.dataset.uniTalla;
      guardaTalla(id,tipo,b.dataset.t);
      state.uniOp[id]={...conTallaDeTipo(kitUni,op,tipo,b.dataset.t),abiertos:(op.abiertos||[]).filter(x=>x!==tipo),motivo:null};repinta();
    }));
    cuerpo.querySelectorAll('[data-uni-cambia]').forEach(b=>b.addEventListener('click',()=>{
      state.uniOp[id]={...op,abiertos:[...new Set([...(op.abiertos||[]),b.dataset.uniCambia])]};repinta();
    }));
    cuerpo.querySelector('[data-uni-nombre]')?.addEventListener('input',e=>{state.uniOp[id]={...(state.uniOp[id]||op),nombre:e.target.value};});
    cuerpo.querySelector('[data-uni-numero]')?.addEventListener('input',e=>{state.uniOp[id]={...(state.uniOp[id]||op),numero:e.target.value};});
    cuerpo.querySelector('[data-uni-ir]')?.addEventListener('click',()=>{
      const o=state.uniOp[id]||op, r=lineaUniforme(kitUni,o);
      if(!r.ok){state.uniOp[id]={...o,motivo:r.motivo};repinta();return;}
      if(!aTienda){location.href=ligaTienda;return;}
      alaTienda([r.linea]);
    });
  }
  // Comprar otra vez: lo mismo, directo al carrito de la tienda oficial.
  cuerpo.querySelector('[data-otravez]')?.addEventListener('click',()=>{
    if(!aTienda){location.href=ligaTienda;return;}
    alaTienda(otraVez.lineas);
  });
}

/* ---------- El uniforme del Tanner (h120) ---------- */
async function uniformeDe(p){
  if(!(p.id in state.uniformes)){
    try{state.uniformes[p.id]=await rpc('v2_portal_uniforme',{player_id:p.id});}catch(e){state.uniformes[p.id]=null;}
  }
  return state.uniformes[p.id];
}
/* "El uniforme" es el kit con más jerseys (el Kit Dúo trae 2). */
function kitDelUniforme(kits=[]){
  const jerseys=k=>ranurasDeKit(k).filter(r=>tipoDePieza(r.pool?(r.base||r.nombre):(r.producto?.name||r.nombre))==='Jersey').length;
  return kits.filter(k=>jerseys(k)>0).sort((a,b)=>jerseys(b)-jerseys(a))[0]||null;
}
const LLAVE_TALLAS=id=>`famTallas:${id}`;
function tallasGuardadas(id){try{return JSON.parse(localStorage.getItem(LLAVE_TALLAS(id))||'{}')||{};}catch{return {};}}
function guardaTalla(id,tipo,talla){try{localStorage.setItem(LLAVE_TALLAS(id),JSON.stringify({...tallasGuardadas(id),[tipo]:talla}));}catch{/* sin memoria */}}
function opcionesUniforme(p,kit,ultimo,productos){
  if(!state.uniOp[p.id]||state.uniOp[p.id].kitId!==kit.id){
    const conocidas=tallasConocidas(ultimo,productos,tallasGuardadas(p.id));
    state.uniOp[p.id]={...kitDelTanner(kit,{player:p,conocidas}),kitId:kit.id,conocidas,abiertos:[]};
  }
  return state.uniOp[p.id];
}
/* Preventas (22/12/2026, h151): tarjeta arriba del Inicio y de la Tienda.
   El producto se pide en la tienda de siempre; el cobro queda como cargo en
   la cuenta y se paga desde ahí. Si la base aún no tiene preventas, no sale. */
function depsPreventa(){
  return {rpc,aviso:avisoBreve,alaTienda,
    alCambiar:()=>{state.statements={};state.enLinea={};},
    irACuenta:pid=>irA('cuenta',null,pid),
    productos:async()=>{
      if(!state.catalog)state.catalog=await rpc('v2_portal_catalog');
      const d=state.catalog;
      return conRecargo({products:(Array.isArray(d)?d:(d?.products||[])).map(conOferta),bundles:[]},d?.recargoMangaLarga,d?.recargoPersonalizacion).products;
    }};
}
function alaTienda(lineas){
  const llave=`tiendaCarrito:${llaveDeLiga('')}`;
  try{localStorage.setItem(llave,carritoParaTienda(localStorage.getItem(llave),lineas));}catch(e){/* la tienda abre igual */}
  location.href='/tienda#/pedido';
}
function tarjetaUniforme(p,uni,kit,op,ultimo,ligaTienda){
  if(!p)return '';
  const nombre=String(p.first_name||'').trim().split(/\s+/)[0]||'tu Tanner';
  const e=estadoUniforme(uni||{},nombre);
  if(!e.pide)return '';
  const cab=`<div class="fam-card-head"><h2>${esc(e.titulo)}</h2></div><p class="fam-uni-txt">${esc(e.detalle)}</p>`;
  if(!kit||!op)return `<section class="fam-card fam-uni">${cab}<a class="fam-btn" href="${esc(ligaTienda)}">Ver uniformes en la tienda</a></section>`;
  const r=lineaUniforme(kit,op);
  const precio=r.ok?r.linea.total:precioDeKit(kit,op.tier||TIER_NINO);
  const tiers=tiersDeKit(kit);
  const bTier=tiers.length>1?`<div class="fam-uni-paso"><b>${esc(kit.name||'Kit')}</b><div class="fam-uni-ops">${tiers.map(t=>`<button type="button" class="fam-talla${op.tier===t?' activa':''}" data-uni-tier="${esc(t)}">${esc(t)} ${money.format(precioDeKit(kit,t))}</button>`).join('')}</div></div>`:'';
  const bJerseys=ranurasDeKit(kit).filter(x=>x.pool).map(x=>`<div class="fam-uni-paso"><b>${esc(x.nombre)}</b><div class="fam-uni-ops" data-uni-jersey="${esc(x.id)}">${(x.opciones||[]).map(o=>{const pid=String(o.id??o.product_id);return `<button type="button" class="fam-talla${op.elegidos?.[x.id]===pid?' activa':''}" data-pid="${esc(pid)}">${esc(nombreCorto(o.name))}</button>`;}).join('')}</div></div>`).join('');
  const meses=ultimo?.createdAt?mesesDesde(ultimo.createdAt):0;
  const bTallas=gruposDeTalla(kit,op.elegidos).map(g=>{
    const t=op.tallas?.[g.ranuras[0]], abierta=!t||(op.abiertos||[]).includes(g.tipo);
    if(!abierta)return `<div class="fam-uni-paso fam-uni-lista"><b>Talla de ${esc(g.tipo.toLowerCase())}</b><span class="fam-uni-dato">${esc(t)}${op.conocidas?.[g.tipo]===t&&meses>=6?` <small>¿Le sigue quedando? Fue hace ${meses} meses</small>`:''}</span><button type="button" class="fam-uni-cambia" data-uni-cambia="${esc(g.tipo)}">Cambiar</button></div>`;
    return `<div class="fam-uni-paso"><b>Talla de ${esc(g.tipo.toLowerCase())}${t?'':' <small>· elígela una vez y la recordamos</small>'}</b><div class="fam-uni-ops" data-uni-talla="${esc(g.tipo)}">${g.tallas.map(x=>`<button type="button" class="fam-talla${t===x?' activa':''}" data-t="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>`;
  }).join('');
  const bEspalda=`<div class="fam-uni-paso"><b>Espalda</b><div class="fam-uni-espalda"><input data-uni-nombre maxlength="14" value="${esc(op.nombre||'')}" placeholder="Nombre" aria-label="Nombre en la espalda"><input data-uni-numero inputmode="numeric" maxlength="3" value="${esc(op.numero||'')}" placeholder="#" aria-label="Número"></div></div>`;
  return `<section class="fam-card fam-uni">${cab}${bTier}${bJerseys}${bTallas}${bEspalda}`
    +(op.motivo?`<p class="fam-uni-motivo" role="alert">${esc(op.motivo)}</p>`:'')
    +`<button type="button" class="fam-btn" data-uni-ir>Continuar en la tienda${precio>0?` · ${money.format(precio)}`:''} →</button>`
    +`<p class="fam-uni-pie">En la tienda revisas y eliges si pagas ahora o lo apartas. Todavía no se cobra nada.</p></section>`;
}

/* ---------- Gafete de estacionamiento ---------- */
async function renderGafete(){
  // 09/12/2026, Mich: "que puedan mostrar su permiso para entrar y no pagar...
  // descargar... placas, el coche... un QR... igual que tu pase de un abono".
  if(!state.parking){
    $('famBody').innerHTML='<div class="fam-empty">Cargando…</div>';
    try{state.parking=await rpc('v2_portal_parking');}
    catch(error){$('famBody').innerHTML=`<div class="fam-empty">${esc(friendly(error))}</div>`;return;}
  }
  const {price,season,passes=[]}=state.parking;
  const club=state.home?.organization?.name||'';
  const orden={vigente:0,por_pagar:1,en_revision:2,vencido:3};
  const lista=[...passes].sort((a,b)=>orden[estadoDelPase(a)]-orden[estadoDelPase(b)]);
  const activos=lista.filter(p=>estadoDelPase(p)!=='vencido');
  const viejos=lista.filter(p=>estadoDelPase(p)==='vencido');
  // h133 (16/12/2026), Mich: «que sea bien fácil para el papá avisar "cambié
  // de coche o de placa"… y que se tengan que esperar 2 horas, para que no nos
  // hackeen». Mientras tanto sigue valiendo la placa de arriba.
  const horaDe=iso=>{const d=new Date(iso),hoy=new Date();
    const h=new Intl.DateTimeFormat('es-MX',{hour:'numeric',minute:'2-digit',timeZone:'America/Mexico_City'}).format(d);
    return d.toDateString()===hoy.toDateString()?`hoy a las ${h}`:`el ${new Intl.DateTimeFormat('es-MX',{weekday:'long',timeZone:'America/Mexico_City'}).format(d)} a las ${h}`;};
  const cambio=p=>p.pending_at?`<div class="fam-pase-cambio" role="status"><span><b>Placa nueva ${esc(String(p.pending_plate||'').toUpperCase())}</b>Se activa ${esc(horaDe(p.pending_at).replace(/\.$/,''))}. Mientras, sigue valiendo la de arriba.</span><button type="button" class="fam-link" data-cambio-cancelar="${esc(p.id)}">Cancelar cambio</button></div>`:'';
  const editarAuto=p=>{
    if(!['requested','approved','issued'].includes(p.status)||p.blocked||p.pending_at||estadoDelPase(p)==='vencido')return '';
    const espera=p.status!=='requested';
    return `<details class="fam-pase-editar"><summary><span aria-hidden="true">⇄</span>Cambié de auto o de placa</summary>
      <form class="fam-pase-editar-form" data-cambio="${esc(p.id)}" autocomplete="off">
        <label>Placas nuevas<input name="plate" maxlength="15" placeholder="ABC-123-X" autocapitalize="characters" required value="${esc(p.plate||'')}"></label>
        <label>Marca<input name="vehicle" maxlength="60" placeholder="Ej. Mazda" autocapitalize="words" required value="${esc(p.vehicle||'')}"></label>
        ${espera?'<p class="fam-pase-regla"><b>Por seguridad, la placa nueva se activa 2 horas después de guardarla.</b> Mientras, sigue valiendo la anterior. Puedes cambiarla una vez por semana.</p>':'<p class="fam-pase-regla">Tu gafete está en revisión: el cambio se guarda al momento.</p>'}
        <button class="fam-btn" type="submit">Guardar cambio</button>
        <div class="fam-message hidden" data-cambio-msg></div>
      </form></details>`;
  };
  const pase=p=>{
    const e=estadoDelPase(p),st=ESTADO_PASE[e];
    const saldo=Number(p.balance||0);
    // El QR y la descarga sólo cuando ya sirve para entrar: uno sin pagar en
    // la entrada sólo genera discusiones.
    const listo=e==='vigente'&&p.verify_token;
    const qr=listo?`<div class="fam-pase-qr" data-qr="${esc(p.id)}"><span class="fam-pase-qr-cargando">QR</span></div>`:'';
    const pagar=e==='por_pagar'?`<div class="fam-pase-aviso"><span>Por pagar <b>${money.format(saldo)}</b></span><button type="button" class="fam-link" data-pase-pagar>Pagar</button></div>`:'';
    return `<article class="fam-pase" data-estado="${e}" data-pase="${esc(p.id)}">
      <header class="fam-pase-cab"><span><small>Gafete de estacionamiento</small><strong>${esc(club)}</strong></span><span class="fam-pase-temp">${esc(String(p.season||''))}</span></header>
      <div class="fam-pase-placa">${esc(String(p.plate||'Sin placas').toUpperCase())}</div>
      <p class="fam-pase-auto">${esc([p.vehicle,p.player].filter(Boolean).join(' · '))}</p>
      <div class="fam-pase-estado" data-tono="${st.tono}"><b>${esc(st.t)}</b><span>${esc(st.d)}</span></div>
      ${pagar}${cambio(p)}${qr}
      <dl class="fam-pase-datos"><div><dt>Folio</dt><dd>${esc(p.folio||'—')}</dd></div><div><dt>Vence</dt><dd>${p.expires_on?esc(fmtDate(p.expires_on)):'—'}</dd></div><div><dt>Tipo</dt><dd>${p.is_courtesy?'Cortesía':'Temporada'}</dd></div></dl>
      ${listo?`<div class="fam-pase-acciones"><button type="button" class="fam-btn fam-btn-icono" data-pase-bajar="${esc(p.id)}">Guardar pase<span class="fam-btn-icono-orbe" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg></span></button>
        <a class="fam-btn fam-btn-claro" href="${esc(ligaDelPase(p,location.origin))}" target="_blank" rel="noopener">Ver verificación</a></div>`:''}
      ${editarAuto(p)}
    </article>`;
  };
  const form=`<details class="fam-card fam-pase-pedir"${passes.length?'':' open'} id="famPedirGafete"><summary><span class="fam-pase-mas" aria-hidden="true">+</span><span><strong>${passes.length?'Solicitar otro gafete':'Solicitar un gafete'}</strong><small>${money.format(Number(price||0))} por coche extra, al año · el primero va incluido en tu inscripción</small></span></summary>
    <form id="gafeteForm" class="fam-pass-form"><label>Para<select id="gafetePlayer"></select></label><label>Placas<input id="gafetePlate" maxlength="15" placeholder="ABC-123-X" autocapitalize="characters" required></label><label>Marca<input id="gafeteVehicle" maxlength="60" placeholder="Ej. Mazda" autocapitalize="words" required></label><p class="fam-muted" style="margin:0;font-size:12.5px">Si es el primero, no se cobra: va incluido en tu inscripción y el club lo confirma. Un coche extra se carga a tu estado de cuenta. En cuanto el club lo autorice y esté pagado, aquí aparece tu pase con QR.</p><button id="gafeteSubmit" class="fam-btn" type="submit">Solicitar gafete</button><div id="gafeteMessage" class="fam-message hidden"></div></form></details>`;
  $('famBody').innerHTML=`${activos.length?`<div class="fam-pases">${activos.map(pase).join('')}</div>`:`<section class="fam-card fam-pase-vacio"><h2>Tu pase de estacionamiento</h2><p>Con el gafete no pagas estacionamiento en toda la temporada. Lo enseñas desde tu celular.</p></section>`}
    ${form}
    ${viejos.length?`<details class="fam-card fam-pase-viejos"><summary>Gafetes anteriores (${viejos.length})</summary>${viejos.map(p=>`<p><b>${esc(p.plate||'Sin placas')}</b> · ${esc(String(p.season))} · ${esc(ESTADO_PASE.vencido.t)}${p.close_reason?` · ${esc(p.close_reason)}`:''}</p>`).join('')}</details>`:''}`;
  ponSegCredencial();
  const sel=$('gafetePlayer');
  (state.home?.players||[]).forEach(p=>{const o=document.createElement('option');o.value=p.id;o.textContent=[p.first_name,p.last_name].filter(Boolean).join(' ');sel.appendChild(o);});
  if(state.playerId)sel.value=state.playerId;
  $('famBody').querySelectorAll('[data-pase-pagar]').forEach(b=>b.addEventListener('click',()=>irA('cuenta','famSaldo')));
  $('famBody').querySelectorAll('form[data-cambio]').forEach(form=>form.addEventListener('submit',async e=>{
    e.preventDefault();
    const btn=form.querySelector('button[type="submit"]'),box=form.querySelector('[data-cambio-msg]');
    const decir=(t,tipo='error')=>{box.textContent=t;box.dataset.type=tipo;box.classList.toggle('hidden',!t);};
    decir('');btn.disabled=true;btn.textContent='Guardando…';
    try{
      const r=await rpc('v2_portal_cambiar_placa',{pass_id:form.dataset.cambio,plate:form.elements.plate.value,vehicle:form.elements.vehicle.value||null});
      state.parking=null;await renderGafete();
      if(r&&r.aplicado===false&&r.pending_at)await tosAlert({kicker:'GAFETE',title:'Listo, cambio guardado',message:`Tu placa nueva se activa ${horaDe(r.pending_at).replace(/\.$/,'')}. Mientras, sigue valiendo la anterior.`});
    }catch(error){decir(friendly(error));btn.disabled=false;btn.textContent='Guardar cambio';}
  }));
  $('famBody').querySelectorAll('[data-cambio-cancelar]').forEach(b=>b.addEventListener('click',async()=>{
    b.disabled=true;
    try{await rpc('v2_portal_cancelar_cambio_placa',{pass_id:b.dataset.cambioCancelar});state.parking=null;await renderGafete();}
    catch(error){b.disabled=false;await tosAlert({kicker:'GAFETE',title:'No se pudo cancelar',message:friendly(error)});}
  }));
  if(activos.some(p=>estadoDelPase(p)==='vigente'&&p.verify_token)){
    try{const {default:qrcode}=await import('/vendor/qrcode.mjs');
      $('famBody').querySelectorAll('[data-qr]').forEach(box=>{const p=passes.find(x=>String(x.id)===box.dataset.qr);if(p)box.innerHTML=qrSvg(qrcode,ligaDelPase(p,location.origin));});
      $('famBody').querySelectorAll('[data-pase-bajar]').forEach(b=>b.addEventListener('click',async()=>{
        const p=passes.find(x=>String(x.id)===b.dataset.paseBajar);if(!p)return;
        b.disabled=true;
        try{const blob=await dibujaPase(p,{club,qrcode,origen:location.origin});
          const nombre=`gafete-${String(p.plate||p.folio||'tanner').replace(/[^A-Za-z0-9-]/g,'')}.png`;
          const archivo=new File([blob],nombre,{type:'image/png'});
          if(navigator.canShare?.({files:[archivo]}))await navigator.share({files:[archivo],title:'Gafete de estacionamiento'});
          else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=nombre;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}
        }catch(e){if(e?.name!=='AbortError')console.warn('gafete',e);}
        b.disabled=false;
      }));
    }catch(e){$('famBody').querySelectorAll('[data-qr]').forEach(b=>b.remove());}
  }
  $('gafeteForm').addEventListener('submit',async e=>{
    e.preventDefault();msg('gafeteMessage');
    const btn=$('gafeteSubmit');btn.disabled=true;btn.textContent='Enviando…';
    try{
      await rpc('v2_portal_request_parking',{player_id:sel.value,plate:$('gafetePlate').value,vehicle:$('gafeteVehicle').value||null});
      state.parking=null;state.statements={};
      await renderGafete();
      msg('gafeteMessage','Listo, el club revisa tu solicitud.','success');
    }catch(error){
      msg('gafeteMessage',friendly(error));
      btn.disabled=false;btn.textContent=`Solicitar por ${money.format(Number(price||0))}`;
    }
  });
}

/* ---------- Marco ---------- */
async function renderTabs(){
  const players=state.home?.players||[];
  const box=$('playerTabs');
  box.classList.toggle('hidden',players.length<2||['inicio','club'].includes(state.tab));
  if(players.length<2){box.innerHTML='';return;}
  box.innerHTML=players.map((p,i)=>{
    const debe=Number(p.balance||0)>0;
    return `<button class="fam-tab" data-acento="${acentoDe(i)}" role="tab" type="button" data-player="${esc(p.id)}" aria-selected="${String(p.id)===String(state.playerId)}"><span class="fam-tab-face">${p._photo?`<img src="${esc(p._photo)}" alt="">`:esc(initials(p))}</span>${esc(p.first_name||'Tanner')}${debe?'<span class="fam-tab-dot" aria-label="con saldo"></span>':''}</button>`;
  }).join('');
  box.querySelectorAll('[data-player]').forEach(b=>b.addEventListener('click',()=>{
    state.playerId=b.dataset.player;renderTabs();paint();
  }));
}
/* Atrás en toda la app (15/12/2026, Mich: "el botón de atrás es
   importante"). Cada cambio de pantalla queda en el historial del navegador:
   el botón Atrás de arriba, el gesto del celular y el botón del navegador
   regresan a la pantalla anterior, no fuera del portal. */
const pantalla=()=>({tab:state.tab,clubSub:state.clubSub,cuentaSub:state.cuentaSub});
const llavePantalla=x=>`${x.tab}|${x.tab==='club'?x.clubSub:x.tab==='cuenta'?x.cuentaSub:''}`;
let pilaAtras=0,regresando=false,ultimaPantalla='';
function marcaPantalla(){
  const k=llavePantalla(pantalla());
  if(!ultimaPantalla){history.replaceState({fam:pantalla()},'');}
  else if(k!==ultimaPantalla&&!regresando){history.pushState({fam:pantalla()},'');pilaAtras++;}
  ultimaPantalla=k;regresando=false;
  $('famAtras')?.classList.toggle('hidden',state.tab==='inicio'&&!pilaAtras);
}
window.addEventListener('popstate',e=>{
  const x=e.state?.fam;if(!x)return;
  pilaAtras=Math.max(0,pilaAtras-1);regresando=true;
  Object.assign(state,x);window.scrollTo(0,0);paint();
});
$('famAtras')?.addEventListener('click',()=>{
  if(pilaAtras>0)history.back();else{state.tab='inicio';window.scrollTo(0,0);paint();}
});
// Escuela de Papás y ADN Tanner son una sola sección abajo.
const subDeBarra=s=>s==='adn'?'guia':s==='gafete'?'credencial':s;
function paint(){
  const tabs=$('playerTabs');if(tabs)tabs.classList.toggle('hidden',(state.home?.players||[]).length<2||['inicio','club'].includes(state.tab));
  document.querySelectorAll('.fam-nav-item').forEach(b=>
    b.setAttribute('aria-current',b.dataset.tab===state.tab&&(!b.dataset.sub||b.dataset.sub===subDeBarra(state.clubSub))?'page':'false'));
  marcaPantalla();
  document.getElementById('famCart')?.remove();
  if(state.tab==='inicio')return renderInicio();
  if(state.tab==='club')return renderClub();
  if(state.tab==='progreso')return renderProgreso();
  if(state.tab==='tienda')return renderTienda();
  return renderCuenta();
}
// Ir a una pestaña y, si se pide, a una sección de ella (los pendientes de Inicio).
async function irA(tab,ancla,playerId){
  if(playerId&&playerId!==state.playerId){state.playerId=playerId;renderTabs();}
  if(tab==='cuenta')state.cuentaSub=ancla==='famBecas'?'becas':['famPapeles','famFotos','famDocs','famAcceso','famFicha'].includes(ancla)?'tramites':'pagos';
  state.tab=tab;window.scrollTo(0,0);await paint();
  if(ancla){const el=document.getElementById(ancla);if(el){el.scrollIntoView({behavior:'smooth',block:'start'});el.classList.add('fam-resalta');setTimeout(()=>el.classList.remove('fam-resalta'),1800);}}
}

/* ---------- Completa la ficha de tu Tanner (h180, 27/12/2026) ----------
   Un aviso por hijo en Inicio y su lugar fijo en Cuenta › Trámites. La
   ventana (ficha.js) pregunta sólo lo que falta y guarda cada respuesta. */
function cargaFichas(players){
  return Promise.all(players.map(p=>p.id in state.fichas&&state.fichas[p.id]?null
    :rpc('v2_portal_ficha',{player_id:p.id}).then(r=>{state.fichas[p.id]=r||null;}).catch(()=>{state.fichas[p.id]=null;})));
}
function cableaFicha(caja){
  caja?.querySelectorAll('[data-ficha-abrir]').forEach(b=>b.addEventListener('click',()=>abrirFicha(b.dataset.fichaAbrir)));
}
async function abrirFicha(playerId){
  const players=state.home?.players||[];
  await cargaFichas(players);
  const p=players.find(x=>String(x.id)===String(playerId));
  if(!p||!state.fichas[p.id])return avisoBreve('No pudimos abrir la ficha. Revisa tu señal e inténtalo otra vez.');
  const nombres=Object.fromEntries(players.map(x=>[x.id,x.first_name]));
  abreFicha({player:p,fichas:state.fichas,nombres,rpc,
    siguiente:id=>{const o=players.find(x=>String(x.id)!==String(id)&&faltanDe(state.fichas[x.id]).length);return o?{id:o.id,nombre:o.first_name}:null;},
    alCerrar:(cambio,otro)=>{
      if(otro)return abrirFicha(otro);
      if(cambio){if(state.tab==='inicio')renderInicio();else if(state.tab==='cuenta')renderCuenta();}
    }});
}

/* ---------- Avisar falta (h199, 28/12/2026) ----------
   Tano pregunta en Inicio por los próximos entrenamientos; si el niño no
   va, el papá avisa el motivo hasta 2 horas antes y su profe lo ve al pasar
   lista. La regla (quién, hasta cuándo, si justifica) vive en la base. */
function cargaEntrenos(players){
  return Promise.all(players.map(p=>rpc('v2_portal_proximos_entrenamientos',{player_id:p.id})
    .then(r=>{state.entrenos[p.id]=Array.isArray(r)?r:[];}).catch(()=>{state.entrenos[p.id]=[];})));
}
function cableaEntrenos(caja){
  caja?.querySelectorAll('[data-aviso-abrir]').forEach(b=>b.addEventListener('click',()=>{
    const p=(state.home?.players||[]).find(x=>String(x.id)===String(b.dataset.avisoAbrir));
    const s=(state.entrenos[p?.id]||[]).find(x=>String(x.sessionId)===String(b.dataset.sesion));
    if(!p||!s)return;
    abreAvisarFalta({player:p,sesion:s,rpc,alCerrar:cambio=>{
      if(Array.isArray(cambio))state.entrenos[p.id]=cambio;
      if(cambio){const c=document.querySelector('[data-parte="entrenos"]');if(c){c.innerHTML=entrenosInicioHtml(state.home?.players||[],state.entrenos);cableaEntrenos(c);}}
    }});
  }));
}

/* ---------- Inicio (fase 2, 18/10/2026) ----------
   "Tiene que ser bien fácil hacer todo." Lo primero: qué tiene que hacer la
   familia (pagar, firmar, la foto, documentos), los avisos del club, lo
   próximo y sus hijos. Cada pendiente lleva directo a donde se resuelve. */
async function cargaAvisos(){
  try{state.avisos=await rpc('v2_portal_avisos')||[];}catch(e){state.avisos=state.avisos||[];}
  pintaGloboAvisos();
  return state.avisos;
}
function pintaGloboAvisos(){
  const n=avisosSinLeer(state.avisos),b=document.querySelector('.fam-nav-item[data-tab="inicio"] .fam-nav-globo');
  if(b){b.textContent=String(n);b.classList.toggle('hidden',!n);}
}
/* Mi pedido (22/10/2026): cada pedido de sus hijos con el paso en que va. */
/* Mis pedidos (24/12/2026, h142). Presidencia: "que en su portal vea este es
   tu pedido... el seguimiento... cuando le pongamos entregado, ya le aparezca
   ahí que se le entregó... y tenga un historial de mis pedidos". Salen todos
   los de la familia: los de sus Tanners, los suyos y los que pidió en la
   tienda con su celular. Si el servidor todavía no trae h142, se arma con lo
   de antes (por Tanner) para que nada se rompa durante el despliegue. */
async function cargaMisPedidos(players,conLinea=true){
  if(Array.isArray(state.misPedidos))return;
  const p0=players[0];
  // En Inicio el cobro en línea ya se está pidiendo aparte (conLinea=false).
  const linea=conLinea&&p0&&!(p0.id in (state.enLinea||{}))?rpc('v2_portal_online_payment',{player_id:p0.id}).then(r=>{state.enLinea[p0.id]=r;}).catch(()=>{state.enLinea[p0.id]=null;}):null;
  try{const [r]=await Promise.all([rpc('v2_portal_my_orders'),linea]);state.misPedidos=Array.isArray(r)?r:[];}
  catch(e){
    const listas=await Promise.all(players.map(p=>rpc('v2_portal_orders',{player_id:p.id}).then(r=>(Array.isArray(r)?r:[]).map(o=>({...o,playerId:p.id,playerName:String(p.first_name||'').split(/\s+/)[0]}))).catch(()=>[])));
    state.misPedidos=listas.flat().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
  }
}
/* El rastreo con Tano: la escena vive en /v2/rastreo-tano.js (la comparte
   la tienda para el aficionado sin cuenta). */
/* Pagar desde el rastreo (24/12/2026, h143): donde el papá ve "Falta pagar"
   junto al camión, ahí mismo paga. Mercado Pago (tarjeta, OXXO, meses) si el
   club cobra en línea; si no, o si prefiere, transferencia y efectivo. */
const cobraEnLinea=()=>Object.values(state.enLinea||{}).some(x=>x?.enabled);
function pagoDelRastreo(o,players){
  const falta=Math.max(0,Number(o.total||0)-Number(o.paid||0));
  const pid=o.playerId||players[0]?.id||'';
  const org=state.home?.organization||{},t=org.transfer||{};
  const enLinea=cobraEnLinea()&&falta>0&&pid;
  const wa=org.whatsapp?`https://wa.me/${org.whatsapp}?text=${encodeURIComponent(`Hola, te mando el comprobante de mi pedido ${o.folio||''}${falta>0?` por ${money.format(falta)}`:''}.`)}`:'';
  const otras=`<div class="fam-track-otras-in">
      ${t.clabe?`<div class="fam-track-forma"><strong>Transferencia</strong>
        <div class="fam-pago-clabe"><span><small>CLABE${t.bank?` · ${esc(t.bank)}`:''}</small><b>${esc(clabeConEspacios(t.clabe))}</b></span><button type="button" class="fam-copiar" data-copiar-clabe="${esc(t.clabe)}">Copiar</button></div>
        <small>Pon tu folio <b>${esc(o.folio||'')}</b> como referencia${t.holder?` · A nombre de ${esc(t.holder)}`:''}.</small>
        ${wa?`<a class="fam-link" href="${esc(wa)}" target="_blank" rel="noopener">Mandar comprobante por WhatsApp</a>`:''}</div>`:''}
      <div class="fam-track-forma"><strong>Efectivo o tarjeta en Taquilla</strong><small>Pasa a la Taquilla del club con tu folio <b>${esc(o.folio||'')}</b>.</small></div>
    </div>`;
  return `<div class="fam-track-pago">
    ${enLinea?`<button type="button" class="fam-btn-pagar fam-track-pagar" data-pagar-linea="${esc(o.folio||'')}" data-player="${esc(pid)}">Pagar ${money.format(falta)}</button>
      <small class="fam-pagar-nota">Tarjeta de crédito o débito u OXXO · Mercado Pago</small>`:''}
    <details class="fam-track-otras"${enLinea?'':' open'}><summary>${enLinea?'Otras formas de pago':'Cómo pagar'}</summary>${otras}</details></div>`;
}
function pedidoCard(o,players){
  const a=avanceDePedido(o),entregado=a.paso===PASOS_PEDIDO.length-1;
  const fecha=entregado&&o.deliveredAt?`Entregado el ${fechaDePedido(o.deliveredAt)}`:`Pedido el ${fechaDePedido(o.createdAt)}`;
  const piezas=o.items||[];
  return rastreoHtml(o,{etiqueta:[o.folio,o.playerName].filter(Boolean).join(' · '),cuerpo:`
      ${a.detalle&&!entregado?`<p class="fam-track-txt">${esc(a.detalle)}</p>`:''}
      ${piezas.length?`<ul class="fam-track-piezas">${piezas.map(i=>`<li>${esc(piezaTexto(i))}</li>`).join('')}</ul>`:''}
      <p class="fam-track-pie"><span>${esc(fecha)}</span>${Number(o.total)>0?`<b>${money.format(Number(o.total))}</b>`:''}</p>
      ${a.pagar?pagoDelRastreo(o,players):''}`});
}
function historialHtml(historial){
  return `<details class="fam-hist"><summary><span>Historial</span><small>${historial.length} ${historial.length===1?'pedido entregado':'pedidos entregados'}</small></summary>
    <ul class="fam-hist-lista">${historial.map(o=>`<li><details><summary><span><strong>${esc(o.folio||'Pedido')}</strong><small>Entregado${o.deliveredAt?` el ${esc(fechaDePedido(o.deliveredAt))}`:''}${o.playerName?` · ${esc(o.playerName)}`:''}</small></span>${Number(o.total)>0?`<b>${money.format(Number(o.total))}</b>`:''}</summary>
      <ul class="fam-pedido-piezas">${(o.items||[]).map(i=>`<li>${esc(piezaTexto(i))}</li>`).join('')}</ul></details></li>`).join('')}</ul></details>`;
}
// En Inicio: sólo lo que va en curso, con liga al historial. En Tienda: todo.
function misPedidosBlock(players,{completo=false}={}){
  const {enCurso,historial}=separaPedidos(state.misPedidos||[]);
  if(!enCurso.length&&!(completo&&historial.length))return '';
  const cab=`<div class="fam-card-head"><h2>${completo?'Mis pedidos':enCurso.length===1?'Tu pedido':'Tus pedidos'}</h2>${!completo&&historial.length?'<button type="button" class="fam-link" data-ver-historial>Ver historial</button>':enCurso.length?`<span>${enCurso.length} en curso</span>`:''}</div>`;
  return `<section class="fam-card fam-pedidos" id="famMisPedidos">${cab}${enCurso.map(o=>pedidoCard(o,players)).join('')}${completo&&!enCurso.length?'<p class="fam-muted fam-sin">Nada en camino. Aquí verás tu próximo pedido paso a paso.</p>':''}${completo&&historial.length?historialHtml(historial):''}</section>`;
}
/* Inicio por partes (26/12/2026). Antes esperaba 10 consultas y hasta entonces
   pintaba: una lenta dejaba a la familia viendo barras grises. Ahora cada parte
   sale en cuanto llega LO SUYO. Dos cuidados:
     · "Todo al día" nunca sale antes de saber saldos, papeles y cobro.
     · Al volver a pintar (firmó un papel) no se borra lo que ya veía. */
let vueltaInicio=0;
async function renderInicio(){
  const players=state.home?.players||[],body=$('famBody'),vuelta=++vueltaInicio;
  const sigue=()=>vuelta===vueltaInicio&&state.tab==='inicio';
  const desde=new Date(),hasta=new Date();hasta.setDate(hasta.getDate()+60);
  const porHijo=(ya,nombre,llega,falla)=>Promise.all(players.map(p=>ya(p)?null:rpc(nombre,{player_id:p.id}).then(r=>llega(p,r)).catch(()=>falla?.(p))));
  const pide={
    avisos:state.avisos?null:cargaAvisos(),
    calendario:state.calendar?null:rpc('v2_portal_calendar',{from_at:desde.toISOString(),to_at:hasta.toISOString()}).then(r=>{state.calendar=r||[];}).catch(()=>{state.calendar=[];}),
    cuentas:porHijo(p=>state.statements[p.id],'v2_portal_statement',(p,r)=>{state.statements[p.id]=r;}),
    papeles:porHijo(p=>state.paperwork[p.id],'v2_portal_paperwork',(p,r)=>{state.paperwork[p.id]=r||{};},p=>{state.paperwork[p.id]={};}),
    pedidos:cargaMisPedidos(players,false),
    semana:Promise.all(players.map(cargaSemana)),
    progreso:porHijo(p=>p.id in state.progress,'v2_portal_progress',(p,r)=>{state.progress[p.id]=r||{};}),
    // Pagar con tarjeta (h112): si falla, queda la transferencia.
    enLinea:porHijo(p=>p.id in state.enLinea,'v2_portal_online_payment',(p,r)=>{state.enLinea[p.id]=r;},p=>{state.enLinea[p.id]=null;}),
    familia:cargaFamilia(),
    datosFicha:cargaFichas(players),
    entrenos:cargaEntrenos(players),
    // La Voz Tanner (29/12/2026): sólo dice si toca participar, nunca qué se contestó.
    voz:rpc('v2_portal_voz').then(r=>{state.voz=r||null;}).catch(()=>{state.voz=null;}),
    becas:state.scholarshipCampaign!==undefined?null:rpc('v2_portal_scholarship_campaign').then(r=>{state.scholarshipCampaign=r?.campaign||null;}).catch(()=>{state.scholarshipCampaign=null;})
  };
  const todas=Promise.all(Object.values(pide));
  if(state.inicioListo){await todas;if(!sigue())return;}
  const tutor=String(state.home?.guardian?.name||'').trim().split(/\s+/)[0];
  const hueso=(...altos)=>`<div class="fam-esqueleto" role="status" aria-label="Cargando">${altos.map(x=>`<i class="${x}"></i>`).join('')}</div>`;
  const parte=(id,espera='')=>`<div class="fam-parte" data-parte="${id}">${espera}</div>`;
  body.innerHTML=`
    <section class="fam-inicio-hero">
      <h1>${esc(saludo())}${tutor?`, ${esc(tutor)}`:''}</h1>
    </section>
    ${parte('entrenos')}
    ${parte('fichaTanner')}
    ${parte('fichas',hueso(...players.map(()=>'alto')))}
    <div id="famPreventas" class="fam-pv-caja"></div>
    ${parte('tramites')}
    ${DE_LA_CASA?parte('becas'):''}
    ${parte('pendientes',hueso('',''))}
    ${parte('pedidos')}
    <div id="famLive"></div>
    ${parte('proximo')}
    <button type="button" class="fam-card fam-atajo" data-ir-tienda><span class="fam-nav-ico" data-i="bag" aria-hidden="true"></span><span><strong>Tienda Tanner</strong><small>Uniformes, jerseys y más</small></span><i aria-hidden="true">›</i></button>
    ${!DE_LA_CASA||j12Hecho()?'':j12Block(true)}
    ${DE_LA_CASA?valorSemanaBlock():''}
    ${parte('voz')}
    ${parte('avisos',hueso(''))}
    <div id="famPush"></div>
`;
  cableaAdn(body);
  body.querySelector('[data-ir-tienda]')?.addEventListener('click',()=>irA('tienda'));
  body.querySelector('[data-j12]')?.addEventListener('click',abreProtocolo);
  pintaPush();pintaLive();
  // Lo de abajo espera lo suyo y se pinta en su lugar.
  const cuando=async(id,fuentes,html,cablea)=>{
    await Promise.all(fuentes.map(f=>pide[f]));if(!sigue())return;
    const caja=body.querySelector(`[data-parte="${id}"]`);if(!caja)return;
    caja.innerHTML=html();cablea?.(caja);
  };
  const partes=[
    cuando('entrenos',['entrenos'],()=>entrenosInicioHtml(players,state.entrenos),cableaEntrenos),
    cuando('fichaTanner',['datosFicha'],()=>fichasInicioHtml(players,state.fichas),cableaFicha),
    cuando('fichas',['progreso','papeles','semana','calendario'],
      ()=>`<section class="fam-fichas${players.length>1?' varias':''}" aria-label="${players.length>1?'Tus Tanners':'Tu Tanner'}">${players.map(fichaBlock).join('')}</section>`,
      caja=>caja.querySelectorAll('[data-hijo],[data-ficha]').forEach(b=>b.addEventListener('click',()=>irA('progreso',null,b.dataset.hijo||b.dataset.ficha)))),
    cuando('tramites',['cuentas','papeles'],
      ()=>misionesDe(players,state.statements,state.paperwork).length?temporadaBlock(players):'',
      caja=>caja.querySelector('[data-jugar]')?.addEventListener('click',()=>abreMisiones(misionesDe(players,state.statements,state.paperwork)))),
    cuando('becas',['becas'],becasInicioBlock,caja=>caja.querySelector('[data-ir-becas]')?.addEventListener('click',()=>irA('cuenta','famBecas',players[0]?.id))),
    cuando('pendientes',['cuentas','papeles','familia','enLinea'],()=>pendientesCard(players),caja=>{
      const pend=pendientesDe(players,state.statements,state.paperwork,undefined,n=>money.format(n));
      caja.querySelectorAll('[data-pend]').forEach(b=>b.addEventListener('click',()=>{const x=pend[Number(b.dataset.pend)];irA(x.tab,x.ancla,x.player);}));
      cableaComoPagar(undefined,caja);cableaPendientesEnUnToque(caja);
    }),
    cuando('pedidos',['pedidos','enLinea'],()=>misPedidosBlock(players),caja=>{
      caja.querySelectorAll('[data-pagar-pedido]').forEach(b=>b.addEventListener('click',()=>irA('cuenta',null,b.dataset.pagarPedido)));
      if($('famMisPedidos'))cableaComoPagar(players[0],$('famMisPedidos'));
      caja.querySelector('[data-ver-historial]')?.addEventListener('click',()=>irA('tienda','famMisPedidos'));
    }),
    cuando('proximo',['calendario'],()=>proximoCard(),caja=>caja.querySelector('[data-ir-club]')?.addEventListener('click',()=>{state.clubSub='calendario';irA('club');})),
    cuando('voz',['voz'],vozCard),
    cuando('avisos',['avisos'],avisosCard,caja=>{
      caja.querySelector('[data-ver-avisos]')?.addEventListener('click',()=>{state.verTodosAvisos=true;renderInicio();});
      // Vistos: el globo se apaga, pero en esta pantalla siguen marcados como nuevos.
      const avisos=state.avisos||[];
      if(avisosSinLeer(avisos))rpc('v2_portal_avisos_vistos').then(()=>{state.avisos=avisos.map(a=>({...a,unread:false}));pintaGloboAvisos();}).catch(()=>{});
    })
  ];
  await Promise.all(partes);await todas;
  if(!sigue())return;
  state.inicioListo=true;
  pintaPreventas($('famPreventas'),depsPreventa());
  // Al final: baja a su sección cuando ya nada se va a mover.
  llegaDeUnAviso(body);
}
/* La Voz Tanner: la liga va en su propia pantalla, sin sesión, y lleva sólo el pase. */
function vozCard(){
  const v=state.voz;if(!v)return '';
  const toca=v.abierta&&!v.participo,l=v.resumen||[];
  return `${toca?`<a class="fam-card fam-atajo" href="${esc(conClub(`/voz/?e=${encodeURIComponent(v.slug)}${v.token?`#i=${encodeURIComponent(v.token)}`:''}`))}" target="_blank" rel="noopener noreferrer"><span class="fam-nav-ico" data-i="star" aria-hidden="true"></span><span><strong>La Voz Tanner</strong><small>Danos tu opinión: anónima y en 5 minutos</small></span><i aria-hidden="true">›</i></a>`:''}
    ${l.length?`<section class="fam-card"><div class="fam-card-head"><h2>Ustedes hablaron</h2><span>La Voz Tanner</span></div>${l.map(p=>`<article class="fam-aviso-item"><header><strong>${esc(p.escuchamos)}</strong></header>${p.haremos?`<p>${esc(p.haremos)}</p>`:''}</article>`).join('')}</section>`:''}`;
}
function pendientesCard(players){
  const pend=pendientesDe(players,state.statements,state.paperwork,undefined,n=>money.format(n));
  const ICO={pago:'wallet',firma:'pen',fotos:'camera',docs:'doc'};
  // El pago de varios hijos es una sola tarjeta: se cuenta una vez.
  /* Un lugar para cada cosa (10/12/2026): los trámites se hacen en
     "Completar ahora" y Pendientes sólo dice cuánto pagar. Sin repetir. */
  const nTramites=misionesDe(players,state.statements,state.paperwork).length;
  const pendVer=nTramites?pend.filter(x=>x.tipo==='pago'):pend;
  const nPend=pendVer.filter(x=>x.tipo!=='pago').length+(pendVer.some(x=>x.tipo==='pago')?1:0);
  const pendHtml=pendVer.length
    ? pendientesEnUnToque(pendVer,players,ICO)
    : '<div class="fam-alldia"><span aria-hidden="true"></span><div><strong>Todo al día</strong><small>Nada pendiente. ¡Gracias!</small></div></div>';
  const pendCard=(pendVer.length||!nTramites)?`<section class="fam-card fam-pendientes"><div class="fam-card-head"><h2>Pendientes</h2><span>${nPend?`${nPend} por hacer`:'al día'}</span></div>${pendHtml}</section>`:'';
  return pendCard;
}
function proximoCard(){
  const prox=proximoEvento(state.calendar);
  return `${prox?`<section class="fam-card fam-prox"><div class="fam-card-head"><h2>Lo próximo</h2><button type="button" class="fam-link" data-ir-club>Ver calendario</button></div>
      <div class="fam-prox-ev"><span class="fam-prox-cuando">${esc(cuandoEs(prox.starts_at))}</span><strong>${esc(prox.title||'Entrenamiento')}</strong><small>${esc([prox.location,prox.category].filter(Boolean).join(' · '))}</small></div></section>`:''}`;
}
function avisosCard(){
  const avisos=state.avisos||[];
  const avisosHtml=avisos.length
    ? avisos.slice(0,state.verTodosAvisos?30:3).map(a=>`<article class="fam-aviso-item${a.unread?' nuevo':''}"><header><strong>${esc(a.title)}</strong>${a.unread?'<span class="fam-nuevo">Nuevo</span>':''}</header>${a.body?`<p>${esc(a.body)}</p>`:''}<small>${esc([a.categoria&&`Para ${a.categoria}`,a.author,a.publishedAt&&new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(new Date(a.publishedAt)).replace('.','')].filter(Boolean).join(' · '))}</small></article>`).join('')
      +(avisos.length>3&&!state.verTodosAvisos?`<button type="button" class="fam-link fam-ver-todos" data-ver-avisos>Ver los ${avisos.length} avisos</button>`:'')
    : '<p class="fam-muted fam-sin">Sin avisos por ahora.</p>';
  return `<section class="fam-card fam-avisos" id="famAvisos"><div class="fam-card-head"><h2>Avisos del club</h2><span>${avisosSinLeer(avisos)?`${avisosSinLeer(avisos)} nuevo${avisosSinLeer(avisos)===1?'':'s'}`:''}</span></div>${avisosHtml}</section>`;
}

/* ---------- Todo en un toque (08/12/2026) ----------
   "Que sea súper simple, los menos clicks posibles." Cada pendiente se
   resuelve en Inicio, sin cambiar de pestaña:
     · Pago: un solo saldo por familia, con Copiar CLABE y Mandar comprobante.
     · Fotos: Sí / No ahí mismo, con el mismo peso (decir que no es válido).
     · Firmas: el texto se despliega en su lugar y se firma con un toque.
     · Documentos: el WhatsApp ya escrito con lo que falta.
   "Detalle" sigue llevando a Cuenta para quien quiera ver todo. */
const primerNombre=p=>String(p?.first_name||'').trim().split(/\s+/)[0]||'tu Tanner';
function pendientesEnUnToque(pend,players,ICO){
  const porId=new Map(players.map(p=>[String(p.id),p]));
  const fila=(x,i,extra='')=>`<div class="fam-pend-fila"><span class="fam-pend-ico" data-i="${ICO[x.tipo]}" aria-hidden="true"></span><span class="fam-pend-txt"><strong>${esc(x.titulo)}</strong>${x.monto?`<b>${money.format(x.monto)}</b>`:''}${extra||(x.detalle?`<small>${esc(x.detalle)}</small>`:'')}</span>${i==null?'':`<button type="button" class="fam-pend-cta" data-pend="${i}">Detalle</button>`}</div>`;
  const out=[],despues=[];
  // Un solo pago por familia: el papá transfiere una vez, no una por hijo.
  const pagos=pend.filter(x=>x.tipo==='pago');
  if(pagos.length){
    const hijos=pagos.map(x=>porId.get(String(x.player))).filter(Boolean);
    // Hermanos: se desglosa por concepto ("Mensualidad dic · Agustín y María"),
    // nunca "uno paga tanto y otro tanto", y el total ya trae el saldo a favor (h134).
    const fam=pagos.length>1?familiaConSaldo():null;
    const total=fam?fam.pagar:pagos.reduce((a,x)=>a+Number(x.monto||0),0);
    const cabeza=pagos.length===1?pagos[0]:{tipo:'pago',titulo:'Saldo de la familia',monto:total};
    const desglose=fam?`<small>${desgloseFamilia(fam.cargos).map(g=>`${esc(g.label)} ${money.format(g.monto)}`).join(' · ')}${fam.credito>0.004?` · Saldo a favor −${money.format(fam.credito)}`:''}</small>`
      :pagos.length>1?`<small>${esc(listaNombres(hijos.map(primerNombre)))} pagan juntos</small>`:'';
    // Un lugar para pagar (10/12/2026, Mich: "un lugar solamente para tener
    // el botón de pagar"): aquí sólo se avisa cuánto es y un botón lleva a
    // Cuenta › Pagos, donde están todas las formas de pagar.
    const quien=hijos[0]?.id||pagos[0].player;
    out.push(`<article class="fam-pend fam-pend-pago" data-tipo="pago">${fila(cabeza,null,desglose)}
      <div class="fam-pend-acciones"><button type="button" class="fam-accion fam-accion-main" data-ir-pagar="${esc(quien)}">Pagar ${money.format(total)}</button></div></article>`);
  }
  pend.forEach((x,i)=>{
    if(x.tipo==='pago')return;
    const pid=esc(x.player);
    if(x.tipo==='fotos'){
      out.push(`<article class="fam-pend" data-tipo="fotos">${fila(x,null,'<small>4 preguntas de sí o no · 15 segundos</small>')}
        <div class="fam-pend-acciones"><button type="button" class="fam-accion fam-accion-main" data-inicio-imagen data-player="${pid}">Responder</button></div></article>`);
    }else if(x.tipo==='firma'){
      const todos=((state.paperwork[x.player]||{}).consents||[]).filter(d=>d.code!=='uso_de_imagen'&&d.required&&(!d.accepted_at||d.outdated));
      const docs=todos.filter(d=>!LEER_CON_TANNER.has(d.code)),juntos=todos.filter(d=>LEER_CON_TANNER.has(d.code));
      const leer=docs.map(d=>`<details class="fam-pend-doc"><summary>Leer ${esc(d.title)}</summary><p class="fam-doc-body">${esc(d.body)}</p></details>`).join('');
      if(docs.length)out.push(`<article class="fam-pend" data-tipo="firma">${fila(x,null)}${leer}
        <div class="fam-pend-acciones"><button type="button" class="fam-accion fam-accion-main" data-inicio-firma="${esc(docs.map(d=>d.code).join(','))}" data-player="${pid}">${docs.length>1?`Leí y acepto los ${docs.length}`:'Leí y acepto'}</button></div></article>`);
      // Tarea para leer con el niño: siempre al final de los pendientes.
      const p=porId.get(String(x.player)),nino=esc(primerNombre(p)||'tu Tanner');
      juntos.forEach(d=>{const corto=versionParaNino(d.body);despues.push(`<article class="fam-pend" data-tipo="leer-juntos">
        <div class="fam-pend-fila"><span class="fam-pend-ico" data-i="${ICO.firma}" aria-hidden="true"></span><span class="fam-pend-txt"><strong>Léanlo juntos: ${esc(d.title)}</strong><small>Platíquenlo; la aceptación es tuya, como tutor.</small></span></div>
        ${corto?`<blockquote class="fam-pend-nino">«${esc(corto)}»</blockquote>`:''}<details class="fam-pend-doc"><summary>Ver el código completo</summary><p class="fam-doc-body">${esc(d.body)}</p></details>
        <div class="fam-pend-acciones"><button type="button" class="fam-accion fam-accion-main" data-inicio-firma="${esc(d.code)}" data-player="${pid}">Acepto como tutor</button></div></article>`);});
    }else if(x.tipo==='docs'){
      const p=porId.get(String(x.player));
      const nombres=((state.statements[x.player]||{}).documents||[]).filter(d=>!d.received).map(d=>DOC_LABEL[d.type]||String(d.type).replace(/_/g,' '));
      const href=waHref(`Hola, soy familia de ${nombreDe(p)}. Les mando ${nombres.join(' y ')}.`);
      out.push(`<article class="fam-pend" data-tipo="docs">${fila(x,i,nombres.length?`<small>${esc(nombres.join(' · '))}</small>`:'')}
        ${href?`<div class="fam-pend-acciones"><a class="fam-accion fam-accion-main" href="${esc(href)}" target="_blank" rel="noopener">${WA_ICON}Mandar por WhatsApp</a></div>`:''}</article>`);
    }else{
      out.push(`<article class="fam-pend" data-tipo="${esc(x.tipo)}">${fila(x,i)}</article>`);
    }
  });
  return [...out,...despues].join('');
}
function avisoBreve(texto){
  document.getElementById('famToast')?.remove();
  const el=document.createElement('div');el.id='famToast';el.className='fam-toast';el.setAttribute('role','status');el.textContent=texto;
  document.body.appendChild(el);setTimeout(()=>el.remove(),2600);
}
function cableaPendientesEnUnToque(body){
  body.querySelectorAll('[data-ir-pagar]').forEach(b=>b.addEventListener('click',()=>irA('cuenta','famSaldo',b.dataset.irPagar)));
  const listo=async(pid,texto)=>{delete state.paperwork[pid];avisoBreve(texto);if(state.tab==='inicio')await renderInicio();};
  body.querySelectorAll('[data-inicio-imagen]').forEach(btn=>btn.addEventListener('click',()=>irA('cuenta','famFotos',btn.dataset.player)));
  body.querySelectorAll('[data-inicio-firma]').forEach(btn=>btn.addEventListener('click',async()=>{
    const pid=btn.dataset.player,codigos=btn.dataset.inicioFirma.split(',').filter(Boolean),antes=btn.textContent;
    btn.disabled=true;btn.textContent='Firmando…';
    try{for(const code of codigos)await rpc('v2_portal_accept_consent',{player_id:pid,code});await listo(pid,'Firmado. ¡Gracias!');}
    catch(error){btn.disabled=false;btn.textContent=antes;await tosAlert({kicker:'PAPELES',title:'No se pudo firmar',message:friendly(error)});}
  }));
}

let irPendiente=IR_A;
function llegaDeUnAviso(body){
  const ir=irPendiente;
  if(!ir)return;
  const tipo={pagar:'pago',firmar:'firma',fotos:'fotos',docs:'docs'}[ir];
  const tanner=new URLSearchParams(location.search).get('tanner')||'';
  irPendiente='';
  history.replaceState(null,'',location.pathname);
  const el=!tipo?body.querySelector('#famAvisos')
    :body.querySelector(`.fam-pend[data-tipo="${tipo}"]:has([data-player="${CSS.escape(tanner)}"])`)||body.querySelector(`.fam-pend[data-tipo="${tipo}"]`);
  // Si ya se resolvió (pagó por otro lado), Inicio lo dice con "Todo al día".
  const destino=el||(tipo&&tipo!=='pago'&&body.querySelector('.fam-temporada'))||body.querySelector('.fam-pendientes');
  if(!destino)return;
  requestAnimationFrame(()=>{destino.scrollIntoView({behavior:'smooth',block:'center'});
    destino.classList.add('fam-resalta');setTimeout(()=>destino.classList.remove('fam-resalta'),1800);});
}

/* ---------- Expediente de temporada (08/12/2026, P0 09/12/2026) ----------
   Arriba en Inicio: cuántos trámites faltan y UN botón para hacerlos de
   corrido, una pantalla por paso. Sin puntos ni rangos: los papeles son
   serios. El pago no entra aquí: va en Pendientes y en Cuenta. */
function temporadaBlock(players){
  const t=temporadaDe(players,state.statements,state.paperwork);
  const misiones=misionesDe(players,state.statements,state.paperwork);
  const n=misiones.length;
  return `<section class="fam-temporada"${t.completo?' data-listo="1"':''}>
    <div class="fam-temp-top"><span class="fam-temp-escudo" aria-hidden="true"></span>
      <div><small>Expediente de temporada</small><strong>${t.completo?'Expediente al día':`${t.hechos} de ${t.total} trámites listos`}</strong></div></div>
    <div class="fam-temp-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${t.pct}" aria-label="Avance del expediente"><i style="width:${t.pct}%"></i></div>
    ${n?`<button type="button" class="fam-temp-jugar" data-jugar><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg> Completar ahora · ${n===1?'1 paso':`${n} pasos`}</button>`
      :'<p class="fam-temp-listo">Todo firmado y entregado. Gracias por hacerlo a tiempo.</p>'}
  </section>`;
}
function lanzaMisionBlock(p){
  const n=misionesDe([p],state.statements,state.paperwork).length;
  if(!n)return '';
  return `<button type="button" class="fam-temp-jugar fam-temp-jugar-cuenta" data-jugar-tanner><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg> Completar ahora · ${n===1?'1 paso':`${n} pasos`}</button>`;
}


/* ===== Rediseño 08/12/2026: fichas por hijo, métricas y Tanner LIVE =====
   Mich: "salen juntas las estadísticas de los hermanos... debería verse
   distinto... métricas deportivas cool... que se sientan como un club de
   primera división, pero que sepa que es de niños". Cada hijo tiene su color
   (oro, teal, crema) en las pestañas, su ficha y su tablero. */
const acentoDeJugador=p=>acentoDe(Math.max(0,(state.home?.players||[]).findIndex(x=>String(x.id)===String(p?.id))));
function anillo(pct,tono,grande){
  const {total,lleno}=arcoDe(pct);
  return `<svg class="fam-anillo${grande?' grande':''}" viewBox="0 0 100 100" data-tono="${tono}" aria-hidden="true"><circle cx="50" cy="50" r="42" class="fondo"/><circle cx="50" cy="50" r="42" class="lleno" stroke-dasharray="${lleno} ${total}" transform="rotate(-90 50 50)"/></svg>`;
}
const FORMA_TXT={si:'Vino',tarde:'Llegó tarde',just:'Falta justificada',no:'Falta'};
function formaHtml(forma){
  if(!forma.length)return '<span class="fam-forma-vacia">Sin listas todavía</span>';
  return `<span class="fam-forma" role="img" aria-label="Últimos ${forma.length} entrenamientos: ${forma.map(f=>FORMA_TXT[f]).join(', ')}">${forma.map(f=>`<i data-f="${f}"></i>`).join('')}</span>`;
}
/* Ficha del hijo en Inicio: quién es, cómo va y su reto de la semana. */
function fichaBlock(p){
  const d=state.progress[p.id]||{},a=d.attendance||{};
  const pct=a.percent==null?null:Number(a.percent);
  const conBeca=!!state.paperwork[p.id]?.benefit?.has;
  const racha=rachaDe(d.recent),forma=formaDe(d.recent,8);
  const w=state.semanas[p.id];const reto=w?.primary?.name||w?.objective;
  const nombre=String(p.first_name||'').trim().split(/\s+/)[0]||'Tanner';
  /* Ficha sin huecos (13/12/2026): en vez de "0% Expediente" (ya lo dice
     "Completar ahora") va su próximo entreno. Si es nuevo y aún no hay listas,
     no se ven ceros: se ve su primer entreno. */
  const prox=proximoEvento((state.calendar||[]).filter(e=>!e.category||!p.category||e.category===p.category));
  const [cuandoDia,cuandoHora]=prox?cuandoEs(prox.starts_at).split(' · '):['',''];
  const nuevo=pct==null&&!racha&&!forma.length;
  const proxStat=`<span class="fam-ficha-stat fam-ficha-prox"><b class="txt">${prox?esc(cuandoDia):'—'}</b>${prox?`<em>${esc(cuandoHora)}</em>`:''}<small>Próximo entreno</small></span>`;
  const stats=nuevo
    ?`<span class="fam-ficha-stats fam-ficha-nuevo"><span class="fam-ficha-stat fam-ficha-bienv"><small>Bienvenido a la familia Tanner</small><b class="txt">${prox?`Su primer entreno: ${esc(cuandoDia)}`:'Pronto, su primer entreno'}</b>${prox?`<em>${esc([cuandoHora,prox.location].filter(Boolean).join(' · '))}</em>`:''}</span></span>`
    :`<span class="fam-ficha-stats">
      <span class="fam-ficha-stat"><span class="fam-ficha-anillo">${anillo(pct,tonoAsistencia(pct,conBeca))}<b>${pct==null?'—':`${pct}%`}</b></span><small>Asistencia</small></span>
      <span class="fam-ficha-stat"><b class="num">${racha}</b><small>${racha===1?'Entreno seguido':'Entrenos seguidos'}</small></span>
      ${proxStat}
    </span>
    <span class="fam-ficha-forma"><small>Forma</small>${formaHtml(forma)}</span>`;
  return `<button type="button" class="fam-ficha" data-acento="${acentoDeJugador(p)}" data-ficha="${esc(p.id)}">
    <span class="fam-ficha-dorsal" aria-hidden="true">${esc(p.jersey_number||'')}</span>
    <span class="fam-ficha-top"><span class="fam-ficha-cara" data-profile-photo="${esc(p.id)}">${p._photo?`<img src="${esc(p._photo)}" alt="">`:esc(initials(p))}</span>
      <span class="fam-ficha-nombre"><strong>${esc(nombre)}</strong><small>${esc([p.category,p.jersey_number&&`#${p.jersey_number}`].filter(Boolean).join(' · '))}</small>${insigniaDe(p,true)}</span>
      <span class="fam-ficha-ir" aria-hidden="true">›</span></span>
    ${stats}
    ${reto?`<span class="fam-ficha-reto"><small>${w.primary?(w.baby?'Mundo':'Reto'):'Objetivo'} de la semana</small><strong>${esc(reto)}</strong></span>`:''}
  </button>`;
}
/* Tablero de Mi Tanner: la temporada en números, como la ficha de un profesional. */
function tableroBlock(p){
  const d=state.progress[p.id]||{},a=d.attendance||{};
  const pct=a.percent==null?null:Number(a.percent);
  const conBeca=!!state.expediente[p.id]?.beca||!!state.paperwork[p.id]?.benefit?.has;
  const tono=tonoAsistencia(pct,conBeca);
  const racha=rachaDe(d.recent),forma=formaDe(d.recent,10),fuerte=suFuerte(d.evaluations);
  const meta=conBeca?90:80;
  return `<section class="fam-tablero" data-acento="${acentoDeJugador(p)}">
    <div class="fam-tablero-cab"><small>En toda la temporada</small></div>
    <div class="fam-tablero-main">
      <div class="fam-tablero-anillo">${anillo(pct,tono,true)}<span><b>${pct==null?'—':`${pct}%`}</b><small>Asistencia</small></span></div>
      <div class="fam-tablero-datos">
        <span><b>${racha}</b><small>${racha===1?'entreno seguido':'entrenos seguidos'}</small></span>
        <span><b>${Number(a.present||0)}</b><small>entrenamientos</small></span>
        <span><b>${Number(a.absent||0)}</b><small>faltas</small></span>
      </div>
    </div>
    <p class="fam-tablero-meta" data-tono="${tono}">${pct==null?'Cuando el profe tome lista, aquí aparece su asistencia.':pct>=meta?`Arriba de la meta del club (${meta}%). ¡Así se entrena!`:`La meta del club es ${meta}%: cada entrenamiento cuenta.`}</p>
    <div class="fam-tablero-forma"><small>Forma · últimos ${forma.length||10}</small>${formaHtml(forma)}</div>
    ${fuerte?`<div class="fam-tablero-fuerte"><small>Su fuerte según su profe</small><strong>${esc(fuerte.nombre)}</strong><b>${fuerte.valor}<i>/5</i></b><em>${esc(fuerte.nivel)}</em></div>`:''}
  </section>`;
}
/* Tanner LIVE como transmisión: EN VIVO cuando hay señal en su horario, o
   cuándo es la próxima. */
function liveBlock(r){
  const cams=r?.camaras||[];
  const ventanas=cams.map(c=>({c,v:proximaVentana(c.horario,new Date(),'America/Mexico_City')})).filter(x=>x.v);
  const enVivo=!r?.pausado&&cams.some(c=>c.motivo==='ok'&&c.estado==='online'&&ventanas.find(x=>x.c===c&&x.v.ahora));
  const prox=ventanas.sort((x,y)=>x.v.orden-y.v.orden)[0];
  const cuando=enVivo?'Transmitiendo ahora':prox?textoVentana(prox.v):'El club te avisa cuando haya transmisión';
  return `<section class="fam-live${enVivo?' en-vivo':''}">
    <div class="fam-live-cab"><span class="fam-live-marca">Tanner <b>LIVE</b></span>${enVivo?'<span class="fam-live-chip"><i></i>EN VIVO</span>':`<span class="fam-live-chip apagado">${cams.length===1?'1 cámara':`${cams.length} cámaras`}</span>`}</div>
    <div class="fam-live-pantalla" aria-hidden="true"><span class="fam-live-play"><svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M7 4.5v15l12.5-7.5z"/></svg></span></div>
    <div class="fam-live-pie"><span><strong>${enVivo?'Mira el entrenamiento en vivo':'Próxima transmisión'}</strong><small>${esc(cuando)}</small></span>
      <a class="fam-live-btn" href="/familias/live/">${enVivo?'Ver ahora':'Abrir'}</a></div>
    <p class="fam-live-nota"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>Privado para familias · sin audio · sin grabación</p>
  </section>`;
}

/* ===== Guía Tanner (08/12/2026) =====
   La conducta Tanner, cómo pedir una beca y qué pasa si hay una falta, con
   el texto oficial de Centro Tanner a un toque. Y "Entrena al Jugador 12":
   el protocolo de partido como juego de situaciones. */
const J12_LLAVE='tc-familias-j12';
function j12Hecho(){try{return JSON.parse(localStorage.getItem(J12_LLAVE)||'null');}catch{return null;}}
const leerEnCentro=slug=>`<a class="fam-guia-leer" href="${esc(CENTRO(slug))}" target="_blank" rel="noopener">Leer en Centro Tanner</a>`;
function j12Block(chico){
  const hecho=j12Hecho();
  const t=PROTOCOLO_PARTIDO.length;
  return `<section class="fam-j12${chico?' chico':''}">
    <div class="fam-j12-top"><span class="fam-j12-num" aria-hidden="true">12</span>
      <div><small>Protocolo de partido</small><strong>Entrena al Jugador 12</strong>
      <p>${hecho?`Tu marca: ${hecho.aciertos} de ${hecho.total} · ${esc(hecho.titulo)}`:`${t} situaciones reales de partido. ¿Sabes qué hacer? Toma 2 minutos.`}</p></div></div>
    <button type="button" class="fam-temp-jugar" data-j12><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg> ${hecho?'Volver a jugar':'Jugar'}</button>
  </section>`;
}
function renderGuia(){
  const conducta=CONDUCTA_TANNER.map(c=>`<li><span>${esc(c.texto)}</span><a href="${esc(CENTRO(c.politica))}" target="_blank" rel="noopener" aria-label="Leer la regla en Centro Tanner">›</a></li>`).join('');
  const faltas=AMONESTACIONES.map(a=>`<li><b>${esc(a.n)}</b><span>${esc(a.texto)}</span></li>`).join('');
  $('famBody').innerHTML=`${j12Block()}
    <section class="fam-card fam-guia"><div class="fam-card-head"><h2>Conducta Tanner</h2><span>para familias</span></div>
      <p class="fam-guia-intro">El jugador 12 también se entrena. Esto es lo que esperamos de cada familia en la cancha y en los grupos.</p>
      <ul class="fam-guia-reglas">${conducta}</ul></section>
    <section class="fam-card fam-guia"><div class="fam-card-head"><h2>Si hay una falta</h2><span>amonestaciones</span></div>
      <p class="fam-guia-intro">El club te lo comunica directamente. Así avanza:</p>
      <ol class="fam-guia-pasos fam-guia-faltas">${faltas}</ol>
      <p class="fam-guia-nota">Una falta grave puede saltarse estos pasos. Una sanción al papá no sanciona al hijo, y una sanción al jugador no sanciona al papá, salvo por seguridad.</p>
      ${leerEnCentro('sistema-de-amonestaciones')}</section>
    <a class="fam-guia-todo" href="/centro-tanner/" target="_blank" rel="noopener">Todo el reglamento en Centro Tanner</a>`;
  $('famBody').querySelector('[data-j12]')?.addEventListener('click',abreProtocolo);
}
let j12=null;
function cierraProtocolo(){
  $('famMision')?.remove();document.body.classList.remove('fam-sin-scroll');j12=null;
  if(state.tab==='club')renderClub(); else if(state.tab==='inicio')renderInicio();
}
function abreProtocolo(){
  j12={i:0,aciertos:0};
  ventanaMision(cierraProtocolo);
  pintaProtocolo();
}
function pintaProtocolo(){
  const card=$('famMision')?.querySelector('.fam-mision');if(!card||!j12)return;
  const n=PROTOCOLO_PARTIDO.length;
  const cabeza=(izq,der)=>`<div class="ventana-cabeza fam-mision-cabeza"><span class="fam-mision-num">${izq}</span><span class="fam-mision-pts">${der}</span>
      <button type="button" class="ventana-cerrar fam-mision-x" data-j="cerrar" aria-label="Salir del juego">✕</button></div>`;
  if(j12.i>=n){
    const r=resultadoProtocolo(j12.aciertos,n);
    try{localStorage.setItem(J12_LLAVE,JSON.stringify({aciertos:r.aciertos,total:r.total,titulo:r.titulo}));}catch{}
    card.innerHTML=`${cabeza('Jugador 12',`${r.aciertos} de ${r.total}`)}
      <div class="fam-victoria" role="status">
        ${r.perfecto?`<div class="fam-confeti" aria-hidden="true">${Array.from({length:24},(_,k)=>`<i style="--x:${(k*37)%100}%;--d:${(k%8)*0.07}s;--r:${(k*47)%360}deg;--c:${['var(--tc-gold)','#fff','var(--tc-gold-2)','var(--fam-teal)'][k%4]}"></i>`).join('')}</div>`:''}
        <span class="fam-j12-num grande" aria-hidden="true">12</span>
        <p class="fam-mision-kicker">${r.perfecto?'¡Protocolo perfecto!':'Protocolo completado'}</p>
        <h2 id="famMisionT">${esc(r.titulo)}</h2>
        <small class="fam-victoria-nota">${r.perfecto?'Sabes exactamente qué hacer en un partido. Gracias por alentar como Tanner.':'Repasa las que fallaste cuando quieras: el jugador 12 también se entrena.'}</small>
        <button type="button" class="fam-mision-btn" data-j="cerrar">Listo</button>
      </div>`;
    card.querySelectorAll('[data-j="cerrar"]').forEach(b=>b.addEventListener('click',cierraProtocolo));
    card.querySelector('[data-j="cerrar"]')?.focus();
    return;
  }
  const q=PROTOCOLO_PARTIDO[j12.i];
  const puntos=PROTOCOLO_PARTIDO.map((_,k)=>`<li class="${k<j12.i?'hecha':k===j12.i?'actual':''}"></li>`).join('');
  card.innerHTML=`${cabeza(`Situación ${j12.i+1} de ${n}`,`${j12.aciertos} ${j12.aciertos===1?'acierto':'aciertos'}`)}
    <div class="fam-mision-barra"><i style="width:${Math.round(j12.i*100/n)}%"></i></div>
    <ol class="fam-mision-puntos" aria-hidden="true">${puntos}</ol>
    <div class="fam-mision-cuerpo" data-tipo="j12">
      <p class="fam-mision-kicker">En el partido…</p>
      <h2 id="famMisionT" class="fam-j12-sit">${esc(q.situacion)}</h2>
      <p class="fam-mision-p">¿Qué haces?</p>
      <div class="fam-j12-opciones">${q.opciones.map((o,k)=>`<button type="button" class="fam-j12-op" data-op="${k}">${esc(o)}</button>`).join('')}</div>
      <div class="fam-j12-porque" hidden></div>
    </div>`;
  card.querySelector('[data-j="cerrar"]').addEventListener('click',cierraProtocolo);
  card.querySelectorAll('[data-op]').forEach(b=>b.addEventListener('click',()=>{
    const k=Number(b.dataset.op),bien=k===q.correcta;
    if(bien)j12.aciertos++;
    card.querySelectorAll('[data-op]').forEach(x=>{x.disabled=true;const kk=Number(x.dataset.op);
      if(kk===q.correcta)x.classList.add('bien');else if(kk===k)x.classList.add('mal');});
    const caja=card.querySelector('.fam-j12-porque');
    caja.hidden=false;caja.dataset.bien=bien?'1':'0';
    caja.innerHTML=`<strong>${bien?'¡Eso es Tanner!':'Casi. La respuesta Tanner:'}</strong><p>${esc(q.porque)}</p>
      <a href="${esc(CENTRO(q.politica))}" target="_blank" rel="noopener">Leer la regla en Centro Tanner</a>
      <button type="button" class="fam-mision-btn" data-j="sigue">${j12.i+1<n?'Siguiente situación':'Ver mi resultado'}</button>`;
    card.querySelector('.fam-mision-pts').textContent=`${j12.aciertos} ${j12.aciertos===1?'acierto':'aciertos'}`;
    const sig=caja.querySelector('[data-j="sigue"]');
    sig.addEventListener('click',()=>{j12.i++;pintaProtocolo();});
    sig.focus();
  }));
  card.querySelector('[data-op]')?.focus();
}

/* ===== ADN Tanner (08/12/2026) =====
   Mich: "mis valores como Tanner, lo que aprendo... botones chidos con
   imágenes... como un índice... súper interactivo". Contenido oficial en
   adn.js. Sin puntos ni marcadores: los valores no se ganan, se viven. */
function valorSemanaBlock(){
  const v=valorDeLaSemana(),i=VALORES_TANNER.indexOf(v);
  return `<button type="button" class="fam-adn-mini" data-valor="${i}" data-v="${v.id}">
    <span class="fam-adn-mini-ico">${icono(v.id,26)}</span>
    <span class="fam-adn-mini-txt"><small>Valor Tanner de la semana</small><strong>${esc(v.nombre)}</strong><em>«${esc(v.frase)}»</em></span>
    <span class="fam-adn-mini-ir" aria-hidden="true">›</span></button>`;
}
function aprendeBlock(p){
  const g=guidanceForCategory(p.category);
  const dims=TANNER_DIMENSIONS.map(d=>`<li><span class="fam-aprende-ico">${icono(d.key,20)}</span><span><b>${esc(d.name)}</b><small>${esc(d.claim)}</small></span></li>`).join('');
  return `<section class="fam-card fam-aprende"><div class="fam-card-head"><h2>Lo que aprende ${esc(primerNombre(p))}</h2><span>${esc(g.stage)}</span></div>
    <p class="fam-aprende-etapa">${esc(g.text)}</p>
    <ul class="fam-aprende-dims">${dims}</ul>
    <button type="button" class="fam-adn-ir" data-ir-adn><span class="fam-adn-ir-ico">${icono('valores',22)}</span><span><strong>Sus valores Tanner</strong><small>El Once Ideal, lo que aprende y todo el club</small></span><i aria-hidden="true">›</i></button></section>`;
}
function cableaAdn(raiz){
  raiz?.querySelectorAll('[data-valor]').forEach(b=>b.addEventListener('click',()=>abreValor(Number(b.dataset.valor))));
  raiz?.querySelectorAll('[data-ir-adn]').forEach(b=>b.addEventListener('click',()=>{state.clubSub='adn';irA('club');}));
}
const TRIFUERZA_SVG=`<svg class="fam-adn-tri" viewBox="0 0 220 120" role="img" aria-label="Trifuerza Tanner: Mente, Cuerpo y Espíritu">
  <path d="M110 18 L186 100 L34 100 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 5" opacity=".45"/>
  <circle cx="110" cy="18" r="9"/><circle cx="34" cy="100" r="9"/><circle cx="186" cy="100" r="9"/>
  <text x="128" y="23">Mente</text><text x="34" y="119" text-anchor="middle">Cuerpo</text><text x="186" y="119" text-anchor="middle">Espíritu</text></svg>`;
function renderAdn(){
  const semana=valorDeLaSemana();
  const valores=VALORES_TANNER.map((v,i)=>`<button type="button" class="fam-adn-valor${v===semana?' semana':''}" data-valor="${i}" data-v="${v.id}" role="listitem">
      ${v===semana?'<span class="fam-adn-tag">Esta semana</span>':''}
      <span class="fam-adn-valor-ico">${icono(v.id,30)}</span>
      <span class="fam-adn-valor-n">${v.n}</span>
      <strong>${esc(v.nombre)}</strong><small>«${esc(v.frase)}»</small></button>`).join('');
  const dims=TANNER_DIMENSIONS.map(d=>{
    const t=TRIFUERZA.find(x=>x.dims.includes(d.key));
    return `<details class="fam-adn-dim" data-dim="${d.key}"><summary><span class="fam-adn-dim-ico">${icono(d.key,22)}</span><span class="fam-adn-dim-txt"><strong>${esc(d.name)}</strong><small>«${esc(d.claim)}»</small></span><em>${esc(t?.nombre||'')}</em></summary>
      <div class="fam-adn-dim-mas"><p>Lo que su profe observa</p><ul>${d.observations.map(o=>`<li>${esc(o)}</li>`).join('')}</ul>${d.warning?`<p class="fam-adn-ojo">${esc(d.warning)}</p>`:''}</div></details>`;
  }).join('');
  const etapas=(state.home?.players||[]).filter(p=>p.category).map(p=>{const g=guidanceForCategory(p.category);
    return `<li><b>${esc(primerNombre(p))} · ${esc(g.stage)}</b><span>${esc(g.text)}</span></li>`;}).join('');
  const juego=ADN_JUEGO.map(a=>`<li><strong>${esc(a.nombre)}</strong><small>${esc(a.para)}</small><span>${esc(a.texto)}</span></li>`).join('');
  const ident=INDICE_IDENTIDAD.map(x=>`<a class="fam-adn-tile${x.foto?' foto':''}" data-tile="${x.id}" href="${esc(x.href)}" target="_blank" rel="noopener"${x.foto?` style="--foto:url('${esc(x.foto)}')"`:''}>
      <span class="fam-adn-tile-ico">${icono(x.icono,26)}</span><strong>${esc(x.titulo)}</strong><small>${esc(x.sub)}</small></a>`).join('');
  const reglas=INDICE_REGLAS.map(x=>`<a class="fam-adn-regla" data-regla="${x.id}" href="${esc(x.href)}" target="_blank" rel="noopener">${icono(x.icono,22)}<span>${esc(x.titulo)}</span></a>`).join('');
  $('famBody').innerHTML=`
    <section class="fam-adn-hero"><small>ADN Tanner</small><h1>11 nos definen.<br><span>El 12 nos une.</span></h1>
      <p>Lo que vive tu Tanner dentro y fuera de la cancha. Toca cada valor y platíquenlo en casa.</p>
      <div class="fam-adn-mision"><b>Misión</b><span>Formamos futbolistas y personas capaces de alcanzar grandes sueños.</span></div></section>
    <section class="fam-adn-bloque" id="famAdnValores"><div class="fam-adn-titulo"><h2>Mis valores Tanner</h2><span>Once Ideal</span></div>
      <div class="fam-adn-valores" role="list">${valores}</div></section>
    <section class="fam-adn-bloque" id="famAdnAprendo"><div class="fam-adn-titulo"><h2>Lo que aprendo</h2><span>Perfil Tanner</span></div>
      <div class="fam-adn-trifuerza">${TRIFUERZA_SVG}<p>Así crece un Tanner: mente, cuerpo y espíritu. Toca cada parte para ver qué observa su profe.</p></div>
      <div class="fam-adn-dims">${dims}</div>
      ${etapas?`<ul class="fam-adn-etapas">${etapas}</ul>`:''}
      <p class="fam-adn-sub">Nuestro ADN de juego · Fútbol Curtido</p>
      <ul class="fam-adn-juego">${juego}</ul></section>
    <section class="fam-adn-bloque" id="famAdnIndice"><div class="fam-adn-titulo"><h2>Explora el club</h2><span>Centro Tanner</span></div>
      <div class="fam-adn-tiles">${ident}</div>
      <p class="fam-adn-sub">Reglas y trámites</p>
      <div class="fam-adn-reglas">${reglas}</div></section>
    <p class="fam-adn-pie">Una vez Tanner, siempre Tanner.</p>`;
  cableaAdn($('famBody'));
}
let valorAbierto=-1;
function cierraValor(){$('famMision')?.remove();document.body.classList.remove('fam-sin-scroll');valorAbierto=-1;}
function abreValor(i){
  const nueva=!$('famMision');
  valorAbierto=i;
  const box=ventanaMision(cierraValor);
  if(nueva){
    box.addEventListener('click',e=>{if(e.target===box)cierraValor();});
    box.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){valorAbierto--;pintaValor('ant');}else if(e.key==='ArrowRight'){valorAbierto++;pintaValor('sig');}});
    const card=box.querySelector('.fam-mision');let x0=null;
    card.addEventListener('touchstart',e=>{x0=e.touches[0].clientX;},{passive:true});
    card.addEventListener('touchend',e=>{if(x0==null)return;const dx=e.changedTouches[0].clientX-x0;x0=null;
      if(Math.abs(dx)>50){valorAbierto+=dx<0?1:-1;pintaValor(dx<0?'sig':'ant');}},{passive:true});
  }
  pintaValor();
}
function pintaValor(foco){
  const card=$('famMision')?.querySelector('.fam-mision');if(!card||valorAbierto<-99)return;
  const n=VALORES_TANNER.length,i=((valorAbierto%n)+n)%n;valorAbierto=i;
  const v=VALORES_TANNER[i];
  card.classList.add('fam-valor-hoja');card.dataset.v=v.id;
  const enAdn=state.tab==='club'&&state.clubSub==='adn';
  card.innerHTML=`<div class="ventana-cabeza fam-mision-cabeza"><span class="fam-mision-num">Once Ideal · ${v.n}</span><span class="fam-mision-pts">${i+1} de ${n}</span>
      <button type="button" class="ventana-cerrar fam-mision-x" data-vh="cerrar" aria-label="Cerrar">✕</button></div>
    <div class="fam-valor-cuerpo" aria-live="polite">
      <span class="fam-valor-ico">${icono(v.id,44)}</span>
      <h2 id="famMisionT">${esc(v.nombre)}</h2>
      <p class="fam-valor-frase">«${esc(v.frase)}»</p>
      <div class="fam-valor-caja"><small>Así se ve en la cancha</small><p>${esc(v.cancha)}</p></div>
      <div class="fam-valor-caja"><small>Lo que forma</small><p>${esc(v.forma)}</p></div>
      <div class="fam-valor-caja pregunta"><small>Pregúntale hoy</small><p>${esc(v.pregunta)}</p></div>
    </div>
    <div class="fam-valor-nav"><button type="button" data-vh="ant" aria-label="Valor anterior">‹</button>
      <ol aria-hidden="true">${VALORES_TANNER.map((_,k)=>`<li class="${k===i?'actual':''}"></li>`).join('')}</ol>
      <button type="button" data-vh="sig" aria-label="Valor siguiente">›</button></div>
    ${enAdn?'':'<button type="button" class="fam-mision-btn" data-vh="adn">Ver todo el ADN Tanner</button>'}
    <a class="fam-valor-leer" href="${esc(HISTORIA('valores'))}" target="_blank" rel="noopener">Leer el Once Ideal en Centro Tanner</a>`;
  card.querySelector('[data-vh="cerrar"]').addEventListener('click',cierraValor);
  card.querySelector('[data-vh="ant"]').addEventListener('click',()=>{valorAbierto--;pintaValor('ant');});
  card.querySelector('[data-vh="sig"]').addEventListener('click',()=>{valorAbierto++;pintaValor('sig');});
  card.querySelector('[data-vh="adn"]')?.addEventListener('click',()=>{cierraValor();state.clubSub='adn';irA('club');});
  card.querySelector(`[data-vh="${foco||'cerrar'}"]`)?.focus();
}
/* ===== Mi Tanner: tiempo en el club (08/12/2026) =====
   La beca vive sólo en Cuenta › Beca (10/12/2026): aquí ya no se repite. */
function tiempoBlock(p){
  const t=tiempoEnClub(p.joined_at||state.expediente[p.id]?.joined_at);
  if(!t)return '';
  return `<section class="fam-tiempo"><div class="fam-tiempo-cifra"><b>${t.meses}</b><span>${t.meses===1?'mes':'meses'}<br>en el club</span></div>
    <p>${esc(t.texto)} siendo Tanner · desde ${esc(fmtDate(p.joined_at||state.expediente[p.id]?.joined_at))}</p></section>`;
}
// 22/12/2026, Mich: "todo lo que tienen que cumplir por tener su beca...
// Tanner por Tanner". Obligatorio para Apoyo de Ingreso, Apoyo Familiar y
// Curtibrother; voluntario (pero cuenta a tu favor) para las otras 4 — TC-141.
const TPT_OBLIGATORIO=new Set(['ingreso','apoyo_familiar','curtibrother']);
function tptBarra(etiqueta,hecho,meta){
  const pct=meta>0?Math.min(100,Math.round(100*hecho/meta)):0;
  return `<div class="fam-tpt-barra"><div class="fam-tpt-barra-head"><span>${esc(etiqueta)}</span><b>${hecho}/${meta}</b></div>
    <div class="fam-tpt-progreso"><i style="width:${pct}%"></i></div></div>`;
}
function tptBlock(p,modality){
  const t=state.tannerPorTanner[p.id];
  if(!t)return '';
  const obligatorio=TPT_OBLIGATORIO.has(modality);
  return `<div class="fam-tpt" id="famTpt">
    <div class="fam-tpt-head"><strong>Tanner por Tanner</strong><span class="fam-tpt-tag" data-tag="${obligatorio?'ob':'vo'}">${obligatorio?'Obligatorio':'Voluntario'}</span></div>
    <p class="fam-tpt-texto">${obligatorio?'Para conservar tu beca, cada temporada necesitas:':'No es obligatorio para tu beca, pero suma a tu favor en tu próxima revisión:'}${t.season?` <b>${esc(t.season)}</b>`:''}</p>
    <div class="fam-tpt-barras">${tptBarra('Niños referidos',t.referrals,t.referralsTarget)}${tptBarra('Contactos comerciales',t.commercialContacts,t.commercialContactsTarget)}</div>
    <div class="fam-tpt-botones">
      <button type="button" class="fam-btn fam-btn-claro" data-tpt="referral">+ Referí a un niño o niña</button>
      <button type="button" class="fam-btn fam-btn-claro" data-tpt="commercial_contact">+ Registré un contacto</button>
    </div>
    <form class="fam-tpt-form hidden" id="famTptForm-referral" data-kind="referral">
      <label class="fam-sr" for="tptChildName">Nombre del niño o niña</label>
      <input id="tptChildName" placeholder="Nombre del niño o niña que presentaste" maxlength="120" required>
      <label class="fam-sr" for="tptChildNotes">Notas</label>
      <textarea id="tptChildNotes" rows="2" maxlength="500" placeholder="¿Cuándo vino, a qué clase, con quién habló?"></textarea>
      <button type="submit" class="fam-btn">Guardar</button>
    </form>
    <form class="fam-tpt-form hidden" id="famTptForm-commercial_contact" data-kind="commercial_contact">
      <label class="fam-sr" for="tptContactName">Nombre del contacto</label>
      <input id="tptContactName" placeholder="Nombre del contacto" maxlength="120" required>
      <label class="fam-sr" for="tptContactPhone">Teléfono</label>
      <input id="tptContactPhone" data-tel type="tel" inputmode="tel" placeholder="Teléfono (opcional)" maxlength="24">
      <label class="fam-sr" for="tptContactCompany">Empresa</label>
      <input id="tptContactCompany" placeholder="Empresa (si aplica)" maxlength="120">
      <label class="fam-sr" for="tptContactRelationship">Relación</label>
      <input id="tptContactRelationship" placeholder="¿Quién es para ti? (patrón, conocido, familiar…)" maxlength="120">
      <label class="fam-sr" for="tptContactNotes">Notas</label>
      <textarea id="tptContactNotes" rows="2" maxlength="500" placeholder="Autorización o cómo lo contactamos"></textarea>
      <button type="submit" class="fam-btn">Guardar</button>
    </form>
    <div id="famTptMsg" class="fam-message hidden"></div>
  </div>`;
}
function becaBlock(p){
  const e=state.expediente[p.id];
  if(!e)return '';
  const b=e.beca;
  if(!b)return '';
  const mes=b.monthly??e.monthly;
  const grande=mes!=null?money.format(Number(mes)):b.percentage?`${Number(b.percentage)}%`:b.amount?money.format(Number(b.amount)):'Activa';
  const avisos=b.warnings||[],max=Number(b.max_warnings||3);
  const puntos=Array.from({length:max},(_,k)=>`<i class="${k<avisos.length?'lleno':''}"></i>`).join('');
  const lista=avisos.length?`<ul class="fam-beca-avisos">${avisos.map(a=>`<li><span>${esc(CAUSA_AVISO[a.cause]||'Aviso')}</span><small>${esc(fmtDate(String(a.at).slice(0,10)))}</small></li>`).join('')}</ul>`:'';
  return `<section class="fam-card fam-beca" id="famBecas"><div class="fam-card-head"><h2>Su beca</h2><span>activa</span></div>
    <div class="fam-beca-mes"><small>Pagas</small><b>${esc(grande)}</b>${mes!=null?'<small>al mes</small>':''}</div>
    <p class="fam-beca-de">${esc(nombreDeBeca(b))}${b.until?` · hasta ${esc(fmtDate(b.until))}`:''}</p>
    <div class="fam-beca-semaforo" data-n="${avisos.length}"><span class="fam-beca-puntos" aria-hidden="true">${puntos}</span>
      <span><strong>${avisos.length?`${avisos.length} de ${max} avisos`:'Sin avisos'}</strong><small>${avisos.length?`Con ${max} se revisa.`:'Asistencia y conducta la cuidan.'}</small></span></div>
    ${lista}${tptBlock(p,b.modality)}${leerEnCentro('becas')}</section>`;
}
function cableaTannerPorTanner(p){
  const box=$('famTpt');
  if(!box)return;
  box.querySelectorAll('[data-tpt]').forEach(btn=>btn.addEventListener('click',()=>{
    const kind=btn.dataset.tpt;
    const destino=box.querySelector(`.fam-tpt-form[data-kind="${kind}"]`);
    const yaAbierto=destino&&!destino.classList.contains('hidden');
    box.querySelectorAll('.fam-tpt-form').forEach(f=>f.classList.add('hidden'));
    if(!yaAbierto)destino?.classList.remove('hidden');
  }));
  box.querySelectorAll('.fam-tpt-form').forEach(form=>form.addEventListener('submit',async e=>{
    e.preventDefault();
    const kind=form.dataset.kind;
    const boton=form.querySelector('button[type="submit"]');
    let details={};
    if(kind==='referral'){
      const childName=$('tptChildName').value.trim();
      if(childName.length<2){msg('famTptMsg','Escribe el nombre del niño o niña.');return;}
      details={childName,notes:$('tptChildNotes').value.trim()};
    }else{
      const contactName=$('tptContactName').value.trim();
      if(contactName.length<2){msg('famTptMsg','Escribe el nombre del contacto.');return;}
      if(!telefonosListos(form))return;
      details={contactName,contactPhone:$('tptContactPhone').value.trim(),contactCompany:$('tptContactCompany').value.trim(),
        contactRelationship:$('tptContactRelationship').value.trim(),notes:$('tptContactNotes').value.trim()};
    }
    boton.disabled=true;boton.textContent='Guardando…';
    try{
      await rpc('v2_portal_scholarship_log_tanner',{player_id:p.id,kind,details});
      delete state.tannerPorTanner[p.id];
      await renderCuenta();
      avisoBreve('Listo: quedó registrado');
    }catch(error){
      msg('famTptMsg',friendly(error));
      boton.disabled=false;boton.textContent='Guardar';
    }
  }));
}

let mision=null;
function abreMisiones(lista){
  if(!lista?.length)return;
  const players=state.home?.players||[];
  mision={lista,i:0,hechos:0,tocados:new Set(),antes:temporadaDe(players,state.statements,state.paperwork)};
  pintaMision();
}
async function cierraMisiones(){
  $('famMision')?.remove();document.body.classList.remove('fam-sin-scroll');
  const tocados=mision?[...mision.tocados]:[];mision=null;
  tocados.forEach(id=>{delete state.paperwork[id];});
  if(state.tab==='cuenta')await renderCuenta(); else if(state.tab==='inicio')await renderInicio();
}
function ventanaMision(cerrar=cierraMisiones){
  let box=$('famMision');
  if(box)return box;
  box=document.createElement('div');box.id='famMision';box.className='modal-backdrop fam-mision-fondo';
  box.innerHTML='<div class="fam-mision" role="dialog" aria-modal="true" aria-labelledby="famMisionT" style="--v-pad:18px"></div>';
  document.body.appendChild(box);document.body.classList.add('fam-sin-scroll');
  box.addEventListener('keydown',e=>{if(e.key==='Escape')cerrar();});
  return box;
}
function siguienteMision(){mision.i++;setTimeout(pintaMision,380);}
function pintaMision(){
  if(!mision)return;
  const box=ventanaMision(),card=box.firstElementChild,m=mision.lista[mision.i];
  if(!m)return pintaVictoria();
  const n=mision.lista.length,pct=Math.round(mision.i*100/n);
  const cabeza=`<div class="ventana-cabeza fam-mision-cabeza">
      <span class="fam-mision-num">Paso ${mision.i+1} de ${n}</span>
      <button type="button" class="ventana-cerrar fam-mision-x" data-m="cerrar" aria-label="Salir">✕</button>
    </div>
    <div class="fam-mision-barra"><i style="width:${pct}%"></i></div>
    <ol class="fam-mision-puntos" aria-hidden="true">${mision.lista.map((_,k)=>`<li class="${k<mision.i?'hecha':k===mision.i?'actual':''}"></li>`).join('')}</ol>`;
  const quien=m.nombre?` · ${esc(m.nombre)}`:'';
  let cuerpo='';
  if(m.tipo==='firma'&&m.conTanner){
    const nino=esc(m.nombre||'tu Tanner');
    cuerpo=`<p class="fam-mision-kicker">Léanlo juntos · ${nino} · 1 minuto</p>
      <h2 id="famMisionT">${esc(m.titulo)}</h2>
      ${m.paraNino?`<blockquote class="fam-mision-nino"><small>Léanlo juntos en voz alta</small>«${esc(m.paraNino)}»</blockquote>
      <details class="fam-mision-completo"><summary>Ver el código completo</summary><div class="fam-mision-texto" tabindex="0">${esc(m.texto)}</div></details>`
      :`<div class="fam-mision-texto" tabindex="0">${esc(m.texto)}</div>`}
      <p class="fam-mision-p fam-mision-chico">Leerlo con ${nino} es una invitación para platicarlo, no una firma. ${nino} no firma: la aceptación es tuya, como tutor.</p>
      <div class="fam-mision-acciones">
        <button type="button" class="fam-mision-btn" data-m="firmar"><span>Acepto como tutor</span></button>
        <button type="button" class="fam-mision-btn2" data-m="saltar">Primero lo leo con ${nino}</button>
      </div>`;
  }else if(m.tipo==='firma'){
    cuerpo=`<p class="fam-mision-kicker">${m.opcional?'Opcional':'Papeles del club'}${quien}</p>
      <h2 id="famMisionT">${esc(m.titulo)}</h2>
      ${m.actualizado?'<p class="fam-mision-nota">El club actualizó este documento: léelo y vuelve a aceptarlo.</p>':''}
      <div class="fam-mision-texto" tabindex="0">${esc(m.texto)}</div>
      <div class="fam-mision-acciones">
        <button type="button" class="fam-mision-btn" data-m="firmar"><span>✓ Leí y acepto</span></button>
        ${m.opcional?'<button type="button" class="fam-mision-btn2" data-m="saltar">Ahora no</button>':''}
      </div>`;
  }else if(m.tipo==='fotos'){
    const pw=state.paperwork[m.player]||{};
    cuerpo=`<p class="fam-mision-kicker">Fotos y video${quien}</p>
      <h2 id="famMisionT">¿Dónde puede aparecer ${esc(m.nombre||'')}?</h2>
      <p class="fam-mision-p">Decir que no <b>no cambia en nada</b> su lugar en el club. Lo puedes cambiar cuando quieras en Mis permisos.</p>
      ${filasImagenHtml(pw,m.nombre,'Guardar y seguir')}`;
  }else if(m.tipo==='docs'){
    const p=(state.home?.players||[]).find(x=>String(x.id)===String(m.player));
    const nombres=m.docs.map(d=>DOC_LABEL[d]||String(d).replace(/_/g,' '));
    const href=waHref(`Hola, soy familia de ${nombreDe(p)}. Les mando ${nombres.join(' y ')}.`);
    cuerpo=`<p class="fam-mision-kicker">Documentos${quien}</p>
      <h2 id="famMisionT">Manda ${nombres.length===1?'este documento':'estos documentos'}</h2>
      <ul class="fam-mision-lista">${nombres.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>
      <p class="fam-mision-p">Una foto clara por WhatsApp basta. El club lo marca como recibido.</p>
      <div class="fam-mision-acciones">
        ${href?`<a class="fam-mision-btn" href="${esc(href)}" target="_blank" rel="noopener" data-m="docs-wa"><span>${WA_ICON} Mandar por WhatsApp</span></a>`:''}
        <button type="button" class="fam-mision-btn2" data-m="saltar">Siguiente</button>
      </div>`;
  }
  card.innerHTML=cabeza+`<div class="fam-mision-cuerpo" data-tipo="${esc(m.tipo)}">${cuerpo}</div>`;
  card.querySelector('[data-m="cerrar"]').addEventListener('click',cierraMisiones);
  card.querySelectorAll('[data-m="saltar"]').forEach(b=>b.addEventListener('click',siguienteMision));
  card.querySelector('[data-m="docs-wa"]')?.addEventListener('click',()=>{setTimeout(siguienteMision,600);});
  const accion=(sel,fn)=>card.querySelector(sel)?.addEventListener('click',async e=>{
    const b=e.currentTarget;card.querySelectorAll('button').forEach(x=>{x.disabled=true;});
    try{await fn();mision.tocados.add(m.player);mision.hechos++;b.classList.add('ganada');siguienteMision();}
    catch(error){card.querySelectorAll('button').forEach(x=>{x.disabled=false;});
      await tosAlert({kicker:'EXPEDIENTE',title:'No se pudo guardar',message:friendly(error)});}
  });
  accion('[data-m="firmar"]',()=>rpc('v2_portal_accept_consent',{player_id:m.player,code:m.code}));
  if(m.tipo==='fotos')cableaPermisos(card,state.paperwork[m.player]||{},async decisiones=>{
    try{await rpc('v2_portal_decide_image_permissions',{player_id:m.player,decisiones});
      mision.tocados.add(m.player);mision.hechos++;siguienteMision();}
    catch(error){await tosAlert({kicker:'EXPEDIENTE',title:'No se pudo guardar',message:friendly(error)});throw error;}
  });
  card.scrollTop=0;
  (card.querySelector('.fam-mision-btn')||card.querySelector('h2'))?.focus?.({preventScroll:true});
}
async function pintaVictoria(){
  const box=ventanaMision(),card=box.firstElementChild;
  const players=state.home?.players||[];
  // Lo que cambió se vuelve a pedir: el rango nuevo es el de verdad, no uno supuesto.
  await Promise.all([...mision.tocados].map(id=>rpc('v2_portal_paperwork',{player_id:id}).then(r=>{state.paperwork[id]=r||{};}).catch(()=>{})));
  if(!mision)return;
  const t=temporadaDe(players,state.statements,state.paperwork);
  card.innerHTML=`<div class="ventana-cabeza fam-mision-cabeza"><span class="fam-mision-num">Expediente de temporada</span>
      <button type="button" class="ventana-cerrar fam-mision-x" data-m="cerrar" aria-label="Cerrar">✕</button></div>
    <div class="fam-victoria" role="status">
      <span class="fam-victoria-escudo" aria-hidden="true"></span>
      <p class="fam-mision-kicker">${mision.hechos?'Guardado':'Expediente'}</p>
      <h2 id="famMisionT">${t.completo?'Expediente al día':mision.hechos?'Avanzaste tu expediente':'Aquí sigues cuando quieras'}</h2>
      <div class="fam-temp-barra fam-victoria-barra"><i style="width:${mision.antes.pct}%" data-a="${t.pct}"></i></div>
      <small class="fam-temp-pie">${t.hechos} de ${t.total} trámites listos</small>
      <button type="button" class="fam-mision-btn" data-m="cerrar"><span>Volver al inicio</span></button>
    </div>`;
  card.querySelectorAll('[data-m="cerrar"]').forEach(b=>b.addEventListener('click',cierraMisiones));
  requestAnimationFrame(()=>requestAnimationFrame(()=>{const i=card.querySelector('[data-a]');if(i)i.style.width=`${i.dataset.a}%`;}));
}

/* Ventana genérica estilo "misión" para becas (23/12/2026): mismo cascarón
   visual que ventanaMision, con su propio id para no chocar con ella. */
function ventanaFam(id,cerrar){
  let box=$(id);
  if(box)return box;
  box=document.createElement('div');box.id=id;box.className='modal-backdrop fam-mision-fondo';
  box.innerHTML='<div class="fam-mision" role="dialog" aria-modal="true" style="--v-pad:18px"></div>';
  document.body.appendChild(box);document.body.classList.add('fam-sin-scroll');
  box.addEventListener('keydown',e=>{if(e.key==='Escape')cerrar();});
  return box;
}

/* "Ganaste una beca" + compromiso de Embajador Tanner (23/12/2026). Mich:
   "si entra la animación, ganas una beca estilo premio más el compromiso de
   embajador... se vería increíble." Se revela sola al abrir la cuenta si
   hay una beca aprobada sin el compromiso aceptado; si no aceptan, vuelve a
   aparecer la próxima vez — no se bloquea nada mientras tanto. */
let becaPremio=null;
function cierraBecaPremio(){$('famBecaPremio')?.remove();document.body.classList.remove('fam-sin-scroll');becaPremio=null;}
function abreBecaPremio(app,p){becaPremio={app,p,paso:0};pintaBecaPremio();}
function pintaBecaPremio(){
  if(!becaPremio)return;
  const box=ventanaFam('famBecaPremio',cierraBecaPremio),card=box.firstElementChild;
  const {app,p,paso}=becaPremio;
  const titulo=BECA_PROGRAMAS.find(m=>m.slug===app.modality)?.titulo||'tu beca';
  const nombre=nombreDe(p)||'tu Tanner';
  const club=state.home?.organization?.name||'el club';
  const cabeza=`<div class="ventana-cabeza fam-mision-cabeza"><span class="fam-mision-num">Paso ${paso+1} de 2</span>
      ${paso===0?'<button type="button" class="ventana-cerrar fam-mision-x" data-bp="cerrar" aria-label="Cerrar">✕</button>':''}</div>
    <div class="fam-mision-barra"><i style="width:${paso===0?50:100}%"></i></div>`;
  let cuerpo;
  if(paso===0){
    cuerpo=`<div class="fam-victoria" role="status">
      <div class="fam-confeti" aria-hidden="true">${Array.from({length:24},(_,k)=>`<i style="--x:${(k*37)%100}%;--d:${(k%8)*0.07}s;--r:${(k*47)%360}deg;--c:${['var(--tc-gold)','#fff','var(--tc-gold-2)','var(--fam-teal)'][k%4]}"></i>`).join('')}</div>
      <p class="fam-mision-kicker">${esc(club)}</p>
      <h2>¡Ganaste una beca!</h2>
      <p class="fam-mision-p">${esc(nombre)} obtuvo su <b>${esc(titulo)}</b>.</p>
      ${app.decidedPercentage!=null?`<div class="fam-mision-monto">${Number(app.decidedPercentage)}%<small style="font-size:16px;display:block;color:rgba(255,255,255,.7)">de descuento</small></div>`:''}
      ${app.decidedStartsOn?`<p class="fam-mision-p">Vigente desde ${esc(fmtDate(app.decidedStartsOn))}${app.decidedEndsOn?` hasta ${esc(fmtDate(app.decidedEndsOn))}`:''}.</p>`:''}
      <button type="button" class="fam-mision-btn fam-mision-oro" data-bp="siguiente" style="width:100%;margin-top:6px"><span>Siguiente</span></button>
    </div>`;
  }else{
    cuerpo=`<p class="fam-mision-kicker">Compromiso</p>
      <h2>Te conviertes en Embajador Tanner</h2>
      <ul class="fam-mision-lista">
        <li>Asiste a los entrenamientos que acordaste</li>
        <li>Sigue con Tanner por Tanner cada temporada</li>
        <li>Representa los valores Tanner dentro y fuera de la cancha</li>
      </ul>
      <p class="fam-mision-nota">Si no se cumple, ${esc(club)} puede revisar la beca.</p>
      <div class="fam-mision-acciones"><button type="button" class="fam-mision-btn fam-mision-oro" data-bp="aceptar"><span>Acepto ser Embajador Tanner</span></button></div>`;
  }
  card.innerHTML=cabeza+`<div class="fam-mision-cuerpo">${cuerpo}</div>`;
  card.querySelector('[data-bp="cerrar"]')?.addEventListener('click',cierraBecaPremio);
  card.querySelector('[data-bp="siguiente"]')?.addEventListener('click',()=>{becaPremio.paso=1;pintaBecaPremio();});
  card.querySelector('[data-bp="aceptar"]')?.addEventListener('click',async e=>{
    const b=e.currentTarget;card.querySelectorAll('button').forEach(x=>{x.disabled=true;});
    try{
      await rpc('v2_portal_scholarship_accept_ambassador',{benefit_id:app.resultingBenefitId});
      b.classList.add('ganada');
      const lista=state.scholarships[p.id];const i=lista?.findIndex(a=>a.id===app.id);
      if(i>-1)lista[i]={...lista[i],ambassadorAcceptedAt:new Date().toISOString()};
      setTimeout(cierraBecaPremio,500);
    }catch(error){card.querySelectorAll('button').forEach(x=>{x.disabled=false;});
      await tosAlert({kicker:'BECA',title:'No se pudo guardar',message:friendly(error)});}
  });
  card.scrollTop=0;
}

/* Wizard "¿Qué beca podría aplicar para mí?" (23/12/2026): las mismas
   preguntas que el wizard público de Centro Tanner, una por pantalla, pero
   adentro del portal — al terminar, abre y resalta la modalidad en la
   lista en vez de mandar a otra página (Mich: "más interactiva... y que
   queden las dos" — se queda también el de Centro Tanner). */
const WZ_PREGUNTAS={
  ingreso:{q:'¿Tu Tanner acaba de ingresar?',opts:[{t:'Sí',to:'ingresoApoyo'},{t:'No',to:'antiguedad'}]},
  ingresoApoyo:{q:'¿Necesitas apoyo económico para poder comenzar?',opts:[{t:'Sí',to:{resultado:'ingreso'}},{t:'No',to:{info:true}}]},
  antiguedad:{q:'¿Lleva al menos 3 meses en el club?',opts:[{t:'No',to:{corto:true}},{t:'Sí',to:'motivo'}]},
  motivo:{q:'¿El motivo principal es económico?',opts:[{t:'Sí',to:{resultado:'apoyo_familiar'}},{t:'No',to:'promedio'}]},
  promedio:{q:'¿Tiene promedio escolar mínimo de 9.0?',opts:[{t:'Sí',to:{resultado:'academica',nota:'Si además representa de forma extraordinaria los valores Tanner, podría ser nominado para Beca Tanner.'}},{t:'No',to:'lealtad'}]},
  lealtad:{q:'¿Lleva 18 meses continuos en el club?',opts:[{t:'Sí',to:{resultado:'lealtad'}},{t:'No',to:{nominacion:true}}]}
};
let wz=null;
function cierraBecaWizard(){$('famBecaWizard')?.remove();document.body.classList.remove('fam-sin-scroll');wz=null;}
function abreBecaWizard(){wz={stack:[]};pintaBecaWizard();}
function wzGo(to){wz.stack.push(to);pintaBecaWizard();}
function wzBack(){wz.stack.pop();pintaBecaWizard();}
function pintaBecaWizard(){
  if(!wz)return;
  const box=ventanaFam('famBecaWizard',cierraBecaWizard),card=box.firstElementChild;
  const paso=wz.stack[wz.stack.length-1];
  const cabeza=`<div class="ventana-cabeza fam-mision-cabeza"><span class="fam-mision-num">Ayúdame a elegir</span>
      <button type="button" class="ventana-cerrar fam-mision-x" data-wz="cerrar" aria-label="Cerrar">✕</button></div>`;
  if(!paso){
    card.innerHTML=cabeza+`<div class="fam-mision-cuerpo">
      <h2>¿Cuál frase se parece más a tu situación?</h2>
      <div class="fam-wizard-opts">${BECA_PROGRAMAS.map((m,i)=>`<button type="button" class="fam-wizard-opt" data-wz-pick="${i}">${esc(m.pista)}</button>`).join('')}
        <button type="button" class="fam-wizard-opt fam-wizard-opt-muted" data-wz-nose>No sé cuál aplica para mí</button></div></div>`;
    card.querySelector('[data-wz="cerrar"]').addEventListener('click',cierraBecaWizard);
    card.querySelectorAll('[data-wz-pick]').forEach(b=>b.addEventListener('click',()=>{
      const m=BECA_PROGRAMAS[Number(b.dataset.wzPick)];
      if(m.slug==='deportiva'||m.slug==='tanner')return pintaBecaWizardResultado({nominacion:true});
      if(m.slug==='curtibrother')return pintaBecaWizardResultado({resultado:'curtibrother'});
      pintaBecaWizardResultado({resultado:m.slug});
    }));
    card.querySelector('[data-wz-nose]').addEventListener('click',()=>wzGo('ingreso'));
    return;
  }
  const node=WZ_PREGUNTAS[paso];
  if(!node)return pintaBecaWizardResultado(paso);
  card.innerHTML=cabeza+`<div class="fam-mision-cuerpo">
    <h2>${esc(node.q)}</h2>
    <div class="fam-wizard-opts">${node.opts.map((o,i)=>`<button type="button" class="fam-wizard-opt" data-wz-opt="${i}">${esc(o.t)}</button>`).join('')}</div>
    ${wz.stack.length>1?'<button type="button" class="fam-mision-btn2 fam-wizard-atras" data-wz="atras">← Regresar</button>':''}
    </div>`;
  card.querySelector('[data-wz="cerrar"]').addEventListener('click',cierraBecaWizard);
  card.querySelectorAll('[data-wz-opt]').forEach(b=>b.addEventListener('click',()=>{
    const dest=node.opts[Number(b.dataset.wzOpt)].to;
    if(typeof dest==='string')return wzGo(dest);
    pintaBecaWizardResultado(dest);
  }));
  card.querySelector('[data-wz="atras"]')?.addEventListener('click',wzBack);
}
function pintaBecaWizardResultado(dest){
  const box=ventanaFam('famBecaWizard',cierraBecaWizard),card=box.firstElementChild;
  const cabeza=`<div class="ventana-cabeza fam-mision-cabeza"><span class="fam-mision-num">Ayúdame a elegir</span>
      <button type="button" class="ventana-cerrar fam-mision-x" data-wz="cerrar" aria-label="Cerrar">✕</button></div>`;
  let cuerpo,slugFinal=null;
  if(dest?.info){
    cuerpo=`<h2>Buenas noticias</h2><p class="fam-mision-p">Si no necesitas apoyo económico para comenzar, no hay ningún paso adicional por ahora.</p>
      <div class="fam-mision-acciones"><button type="button" class="fam-mision-btn" data-wz="cerrar"><span>Entendido</span></button></div>`;
  }else if(dest?.corto){
    slugFinal='ingreso';
    cuerpo=`<h2>Por su antigüedad, esto podría aplicar</h2>
      <p class="fam-mision-p">Apoyo de Ingreso.</p>
      <div class="fam-mision-acciones"><button type="button" class="fam-mision-btn fam-mision-oro" data-wz="ver"><span>Ver esta modalidad</span></button></div>`;
  }else if(dest?.nominacion){
    cuerpo=`<h2>Es por nominación interna</h2><p class="fam-mision-p">Beca Deportiva y Beca Tanner las otorga el club por nominación del entrenador, Dirección Deportiva o Presidencia — no se solicitan.</p>
      <div class="fam-mision-acciones"><button type="button" class="fam-mision-btn" data-wz="cerrar"><span>Entendido</span></button></div>`;
  }else{
    slugFinal=dest?.resultado||dest;
    const m=BECA_PROGRAMAS.find(x=>x.slug===slugFinal);
    cuerpo=`<h2>Esta opción podría aplicar</h2>
      <p class="fam-mision-p"><b>${esc(m?.titulo||'')}</b></p>
      ${dest?.nota?`<p class="fam-mision-nota">${esc(dest.nota)}</p>`:''}
      <p class="fam-mision-p fam-mision-chico">La aprobación final depende de la evaluación de ${esc(state.home?.organization?.name||'el club')}.</p>
      <div class="fam-mision-acciones"><button type="button" class="fam-mision-btn fam-mision-oro" data-wz="ver"><span>Ver esta modalidad</span></button></div>`;
  }
  card.innerHTML=cabeza+`<div class="fam-mision-cuerpo">${cuerpo}</div>`;
  card.querySelector('[data-wz="cerrar"]').addEventListener('click',cierraBecaWizard);
  card.querySelector('[data-wz="ver"]')?.addEventListener('click',()=>{cierraBecaWizard();llevaAModalidad(slugFinal);});
}
function llevaAModalidad(slug){
  const det=document.querySelector(`#famBecas details[data-modalidad="${CSS.escape(slug)}"]`);
  if(!det)return;
  det.open=true;
  det.scrollIntoView({behavior:'smooth',block:'center'});
  det.classList.add('fam-doc-resalta');
  setTimeout(()=>det.classList.remove('fam-doc-resalta'),1800);
}

/* Tanner LIVE (23/11/2026): la tarjeta sale sólo si el servidor dice que este
   tutor tiene cámaras. Si la base aún no tiene Tanner LIVE (h101) o el club no
   lo usa, no sale nada y el inicio sigue igual. */
async function pintaLive(){
  const caja=$('famLive');if(!caja)return;
  let r=null;try{r=await rpc('v2_live_mis_camaras',{});}catch(_){return;}
  const n=(r?.camaras||[]).length;if(!n||!$('famLive'))return;
  $('famLive').innerHTML=liveBlock(r);
}

/* Avisos en el celular: se pide permiso sólo cuando la familia toca el botón.
   En iPhone sólo funcionan con la app agregada a la pantalla de inicio. */
async function suscripcionActual(){
  if(!('serviceWorker' in navigator)||!('PushManager' in window))return null;
  const reg=await navigator.serviceWorker.getRegistration('/');
  return reg?await reg.pushManager.getSubscription():null;
}
async function pintaPush(){
  const box=$('famPush');if(!box)return;
  const soporta='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);
  const instalada=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  if(!soporta&&!(ios&&!instalada)){box.innerHTML='';return;}
  if(soporta&&Notification.permission==='denied'){box.innerHTML='';return;}
  let ya=null;try{ya=await suscripcionActual();}catch(_){}
  if(ya){box.innerHTML='';return;}
  if(ios&&!instalada){
    box.innerHTML='<div class="fam-push"><span class="fam-push-ico" aria-hidden="true"></span><div><strong>Recibe los avisos en tu celular</strong><small>En iPhone, primero agrega la app a tu inicio: toca Compartir y luego "Agregar a inicio". Ábrela desde ahí y activa los avisos.</small></div></div>';
    return;
  }
  box.innerHTML='<div class="fam-push"><span class="fam-push-ico" aria-hidden="true"></span><div><strong>Avisos en tu celular</strong><small>Pagos, entrenamientos y partidos.</small></div><button type="button" data-push>Activar</button></div>';
  box.querySelector('[data-push]').addEventListener('click',async e=>{
    const btn=e.currentTarget;btn.disabled=true;btn.textContent='Activando…';
    try{
      const reg=await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const permiso=await Notification.requestPermission();
      if(permiso!=='granted'){box.innerHTML='';return;}
      const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(PUSH_PUBLIC_KEY)});
      const j=sub.toJSON();
      await rpc('v2_portal_save_push_subscription',{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth,p_user_agent:navigator.userAgent});
      box.innerHTML='<div class="fam-push listo"><span class="fam-push-ico" aria-hidden="true"></span><div><strong>Listo, avisos activados</strong><small>Te llegarán aunque no tengas el portal abierto.</small></div></div>';
    }catch(err){console.warn('avisos',err);btn.disabled=false;btn.textContent='Activar';}
  });
}

/* ---------- Credencial (28/12/2026) ----------
   Presidencia: "que diga credencial, le piquen y ahí venga el código QR". Abajo
   ya había 6 botones: aquí viven los dos códigos que se enseñan, el de los
   beneficios (h193) y el del estacionamiento. Sin beneficios queda sólo Parking. */
async function cargaTarjeta(otra=false){
  if(state.tarjeta!==undefined&&!otra)return;
  try{
    const t=await rpc('v2_portal_tarjeta');
    const r=t?.token?await rpc('v2_public_tarjeta',{token:t.token}):null;
    state.tarjeta=r?.estado==='vigente'?r:null;state.tarjetaFalla=false;
  }catch(e){console.warn('tarjeta',e);state.tarjetaFalla=!state.tarjeta;}
}
function ponSegCredencial(){
  if(!state.tarjeta&&!state.tarjetaFalla)return;
  const enParking=state.clubSub==='gafete';
  $('famBody').insertAdjacentHTML('afterbegin',`<div class="fam-seg" role="tablist" aria-label="Credencial">
    <button type="button" role="tab" data-cred="credencial" aria-selected="${!enParking}">Beneficios</button>
    <button type="button" role="tab" data-cred="gafete" aria-selected="${enParking}">Parking</button></div>`);
  $('famBody').querySelectorAll('[data-cred]').forEach(b=>b.addEventListener('click',()=>{state.clubSub=b.dataset.cred;window.scrollTo(0,0);paint();}));
}
async function renderCredencial(){
  const aqui=()=>state.tab==='club'&&state.clubSub==='credencial';
  const pinta=async()=>{
    const {paseHtml}=await import('/tarjeta/pase.js');const {default:qrcode}=await import('/vendor/qrcode.mjs');
    if(!aqui())return;
    $('famBody').innerHTML=`<div class="tf fam-credencial">${paseHtml(state.tarjeta,qrcode)}</div>`;ponSegCredencial();
  };
  const falla=()=>{
    $('famBody').innerHTML='<div class="fam-empty"><p>No se pudo abrir tu credencial. Revisa tu internet.</p><button type="button" class="fam-btn" data-cred-otra>Intentar otra vez</button></div>';ponSegCredencial();
    $('famBody').querySelector('[data-cred-otra]').addEventListener('click',()=>{state.tarjeta=undefined;renderCredencial();});
  };
  try{
    // La que ya tenía sale al instante; lo usado se pone al día por detrás.
    const antes=state.tarjeta?JSON.stringify(state.tarjeta):'';
    if(antes)await pinta(); else $('famBody').innerHTML='<div class="fam-empty">Abriendo tu credencial…</div>';
    await cargaTarjeta(true);if(!aqui())return;
    if(state.tarjeta){if(JSON.stringify(state.tarjeta)!==antes)await pinta();}
    else if(state.tarjetaFalla)falla();
    else await renderGafete();
  }catch(e){console.warn('credencial',e);if(aqui()&&!$('famBody').querySelector('.tf-pase'))falla();}
}
// Al volver de enseñarla en el negocio, sale lo que ya se registró.
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state.tab==='club'&&state.clubSub==='credencial'&&state.tarjeta)renderCredencial();});

/* ---------- Club: calendario y estacionamiento ---------- */
async function renderClub(){
  if(!DE_LA_CASA&&['credencial','gafete','guia','adn'].includes(state.clubSub))state.clubSub='calendario';
  if(state.clubSub==='credencial')await renderCredencial(); else if(state.clubSub==='gafete'){await cargaTarjeta();if(state.clubSub==='gafete')await renderGafete();} else if(state.clubSub==='guia')renderGuia(); else if(state.clubSub==='adn')renderAdn(); else await renderCalendario();
  if(state.tab!=='club')return;
  // Calendario y Credencial ya están abajo; Escuela junta la guía y el ADN.
  if(!['guia','adn'].includes(state.clubSub))return;
  $('famBody').insertAdjacentHTML('afterbegin',`<h1 class="fam-escuela-tit">Escuela de Papás Tanner</h1><div class="fam-seg" role="tablist" aria-label="Escuela de Papás Tanner">
    <button type="button" role="tab" data-club="guia" aria-selected="${state.clubSub==='guia'}">Guía para papás</button>
    <button type="button" role="tab" data-club="adn" aria-selected="${state.clubSub==='adn'}">ADN Tanner</button></div>`);
  $('famBody').querySelectorAll('[data-club]').forEach(b=>b.addEventListener('click',()=>{state.clubSub=b.dataset.club;window.scrollTo(0,0);paint();}));
}

/* Sólo se cierra la sesión cuando el servidor dice que esta cuenta no es de
   una familia; un error de red o de tiempo no es motivo para sacarla. */
function esDeAcceso(error){
  const raw=String(error?.message||error||'');
  return /portal access required|not authorized|jwt|permission denied/i.test(raw);
}
function sinConexion(error){
  console.warn('portal sin conexión',error);
  show('appView');
  $('famBody').innerHTML=`<div class="fam-empty"><b>No pudimos conectar con el club.</b><p>Tu sesión sigue abierta. Revisa tu internet y vuelve a intentar.</p><button type="button" class="fam-btn" id="famReintentar">Reintentar</button></div>`;
  $('famReintentar')?.addEventListener('click',()=>location.reload());
}

// El aviso de Mercado Pago llega aparte y puede tardar unos segundos: se dice
// así, sin prometer que el saldo ya cambió.
async function avisaVueltaDePago(){
  if(!VUELTA_PAGO)return;
  history.replaceState(null,'',location.pathname);
  const {verificaPago}=await import('/v2/pago-verificado.js');
  const real=await verificaPago((n,o)=>supabase.functions.invoke(n,o),{attemptId:VUELTA_INTENTO});
  const m={
    ok:{title:'¡Pago recibido!',message:'Quedó registrado en tu estado de cuenta. No necesitas mandar comprobante.'},
    revision:{title:'Recibimos tu pago',message:'El club lo está confirmando. No tienes que hacer nada más.'},
    pendiente:{title:'Pago en proceso',message:'En cuanto Mercado Pago lo acredite se registra solo. Si pagaste en OXXO, paga tu ficha antes de que venza.'},
    fallo:{title:'El pago no se completó',message:'No se hizo ningún cargo. Puedes intentar con otra tarjeta o pagar por transferencia.'},
    devuelto:{title:'Este pago se devolvió',message:'Mercado Pago regresó el dinero a tu tarjeta.'},
  }[real]||{title:'Pago en proceso',message:'En cuanto Mercado Pago lo acredite se registra solo.'};
  await tosAlert({kicker:'PAGO',...m});
  // El saldo ya cambió: se vuelve a pedir y se repinta.
  if(real==='ok'||real==='revision'){state.statements={};state.enLinea={};state.familia=undefined;paint();}
}

async function boot(){
  if(TOKEN){await muestraInvitacion();return;}
  const {data:{session}}=await supabase.auth.getSession();
  if(!session){show('loginView');return;}
  // Su casa se pide a la vez que se confirma quién es: antes iban en fila.
  const casa=rpc('v2_portal_home');casa.catch(()=>{});
  const {data:{user}}=await supabase.auth.getUser();
  if(user?.app_metadata?.must_change_password){
    // Sólo se le pide a quien entró con usuario: quien entró con su correo ya lo dio.
    $('contactEmailField')?.classList.toggle('hidden',user?.app_metadata?.login_type!=='username');
    show('passwordView');return;
  }
  marcaDelClub();
  try{state.home=await casa;instalaDelClub(state.home?.organization);}
  catch(error){
    // Sin señal o el servidor tardó: la sesión sigue buena. Antes se cerraba
    // aquí y la familia sentía que "se le salía"; ahora se reintenta.
    if(!esDeAcceso(error)){sinConexion(error);return;}
    // Una cuenta de staff que abre el portal por error no debe quedarse en blanco.
    show('loginView');msg('loginMessage',friendly(error));
    await clearPhotoCache();
    await supabase.auth.signOut().catch(()=>{});
    return;
  }
  // Portal de familias como módulo (h213): si el club no lo tiene, un aviso amable.
  if(await rpc('v2_portal_family_portal_enabled').catch(()=>true)===false){
    const n=state.home?.organization?.name||'Tu club',wa=state.home?.organization?.whatsapp;
    show('appView');document.querySelector('.fam-nav')?.classList.add('hidden');
    $('famBody').innerHTML=`<section class="fam-card fam-sin-portal"><h2>El portal de familias de ${esc(n)} todavía no está activo</h2><p>Tu registro ya quedó. Para pagos, horarios y avisos, el club te atiende directo.</p>${wa?`<a class="fam-btn" href="https://wa.me/${esc(String(wa).length===10?'52'+wa:wa)}" target="_blank" rel="noopener">Escribir al club</a>`:''}</section>`;
    return;
  }
  show('appView');
  ofreceInstalar();
  if(state.tab!=='inicio')cargaAvisos();
  const org=state.home?.organization?.name;
  if(org)$('orgName').textContent=org;
  // El escudo del club en la barra: la casa se reconoce antes de leer.
  // Sólo Tannery tiene escudo; otro club (la demo) lleva su inicial, aunque
  // cargaClub() haya puesto antes el de la liga por omisión (29/12/2026: el
  // escudo de Tannery salía gigante encima de Halcones FC).
  document.querySelectorAll('.fam-top [data-escudo]').forEach(el=>{
    if(/tannery/i.test(org||'')){el.innerHTML='<img src="/brand/crest-gold.png" alt="">';el.classList.add('con-escudo');}
    else{el.textContent=(String(org||'').trim()[0]||'C').toUpperCase();el.classList.remove('con-escudo');}
  });
  const players=state.home?.players||[];
  if(!state.playerId&&players.length)state.playerId=players[0].id;
  renderTabs();paint();
  avisaVueltaDePago();
  // Las fotos entran después: el saldo es a lo que la familia vino.
  const conFoto=players.filter(p=>p.photo_thumb_path);
  if(conFoto.length){
    await Promise.all(conFoto.map(async p=>{p._photo=await signPhoto(p);}));
    renderTabs();
    const player=currentPlayer(),face=player&&document.querySelector(`[data-profile-photo="${CSS.escape(String(player.id))}"]`);
    if(face&&player._photo)face.innerHTML=`<img src="${esc(player._photo)}" alt="Foto de ${esc([player.first_name,player.last_name].filter(Boolean).join(' '))}">`;
  }
}

/* ---------- Entrar sin que nadie dicte contraseñas (18/10/2026) ----------
   El club manda por WhatsApp una liga personal (/familias/#i=<token>): la
   familia ve de quién es tutora, elige su contraseña y entra. Su usuario es su
   teléfono. La misma liga sirve para recuperar la contraseña. */
const TOKEN=tokenDeLiga(location.hash);
let clubPublico=null;
async function cargaClub(){
  if(clubPublico)return clubPublico;
  try{clubPublico=await rpc('v2_public_context',{club_key:llaveDeLiga()})||{};}catch(e){clubPublico={};}
  // Antes de entrar: el nombre y la palabra del club de la liga, no "familia Tanner".
  aplicaMarcaPublica(clubPublico);
  const nombre=clubPublico.organizationName||clubPublico.brand||'';
  document.querySelectorAll('[data-club]').forEach(el=>{if(nombre)el.textContent=nombre;});
  if(clubPublico.slug==='tannery-city-fc')document.querySelectorAll('[data-escudo]').forEach(el=>{if(!el.closest('.fam-top'))el.innerHTML='<img src="/brand/crest-gold.png" alt="">';});
  return clubPublico;
}
const waClub=texto=>{const n=String(clubPublico?.whatsappNumber||'').replace(/\D/g,'');return n.length>=11?`https://wa.me/${n}?text=${encodeURIComponent(texto)}`:'';};
function pintaAyudaAcceso(){
  const tel=String($('email')?.value||'').trim(),telNuevo=String($('telNuevo')?.value||'').trim()||tel;
  const pedir=waClub(`Hola, soy familia del club y es mi primera vez. ¿Me mandan mi liga para entrar al portal de familias?${telNuevo?` Mi celular es ${telNuevo}.`:''}`);
  const olvide=waClub(`Hola, olvidé mi contraseña del portal de familias.${tel?` Mi teléfono es ${tel}.`:''} ¿Me mandan una liga nueva?`);
  const a=$('pideLiga');if(a){a.href=pedir||'#';a.classList.toggle('hidden',!pedir);}
  $('sinWa')?.classList.toggle('hidden',Boolean(pedir));
  const b=$('ayudaWa');if(b){b.href=olvide||'#';b.classList.toggle('hidden',!olvide);}
}
async function muestraInvitacion(){
  show('inviteView');
  const card=$('inviteCard');
  await cargaClub();
  let inv=null;
  try{inv=await rpc('v2_public_family_invite',{token:TOKEN});}catch(e){inv={valid:false,reason:'error'};}
  const escudo=clubPublico?.slug==='tannery-city-fc'?'<img src="/brand/crest-gold.png" alt="">':'<span class="fam-mark">T</span>';
  if(!inv?.valid){
    const usada=inv?.reason==='used';
    const pedir=waClub('Hola, mi liga del portal de familias ya no funciona. ¿Me mandan una nueva?');
    card.innerHTML=`<div class="fam-auth-escudo">${escudo}</div>
      <h1>${usada?'Esta liga ya se usó':'Esta liga ya no funciona'}</h1>
      <p class="fam-muted">${usada?'Si ya creaste tu contraseña, entra con tu teléfono y tu contraseña.':'Las ligas sirven una sola vez y duran 14 días. Pídele al club una nueva.'}</p>
      <button type="button" class="fam-btn" data-ir-entrar>Ir a entrar</button>
      ${pedir?`<a class="fam-wa" href="${esc(pedir)}" target="_blank" rel="noopener">Pedir una liga nueva</a>`:''}`;
    card.querySelector('[data-ir-entrar]').addEventListener('click',()=>{history.replaceState(null,'',location.pathname+location.search);location.reload();});
    return;
  }
  const nueva=inv.purpose!=='reset';
  const hijos=(inv.hijos||[]).map(h=>`<li><b>${esc(primeraPalabra(h.primerNombre))}</b><span>${esc(h.categoria||'')}</span></li>`).join('');
  card.innerHTML=`<div class="fam-auth-escudo">${escudo}</div>
    <p class="fam-auth-club">${esc(inv.club||'')}</p>
    <h1>Hola, ${esc(primeraPalabra(inv.primerNombre)||'familia')}</h1>
    <p class="fam-muted">${nueva?'Ya tienes tu lugar en el portal de familias.':'Elige una contraseña nueva para tu portal.'}</p>
    ${hijos?`<ul class="fam-inv-hijos">${hijos}</ul>`:''}
    <div class="fam-inv-usuario"><small>Tu usuario</small><b>${esc(conEspacios(inv.usuario||''))}</b><span>${/^\d{10}$/.test(inv.usuario||'')?'Es tu teléfono: con él entras siempre.':'Con él entras siempre.'}</span></div>
    <form id="inviteForm">
      <div class="fam-campo"><label for="invPass">${nueva?'Crea tu contraseña':'Contraseña nueva'}</label><span class="fam-pass"><input id="invPass" type="password" minlength="8" autocomplete="new-password" required><button type="button" class="fam-ver" data-ver="invPass" aria-label="Ver contraseña">Ver</button></span><small class="fam-hint">Al menos 8 caracteres.</small></div>
      <label>Escríbela otra vez<input id="invPass2" type="password" minlength="8" autocomplete="new-password" required></label>
      <div class="fam-campo"><label for="invCorreo">Tu correo <span class="fam-opcional">(opcional)</span></label><input id="invCorreo" type="email" autocomplete="email" placeholder="tu@correo.com"><small class="fam-hint">Para entrar también con él y recibir tus recibos.</small></div>
      <input type="text" name="username" autocomplete="username" value="${esc(inv.usuario||'')}" hidden>
      <button id="invSubmit" class="fam-btn" type="submit">${nueva?'Crear contraseña y entrar':'Guardar y entrar'}</button>
      <div id="invMessage" class="fam-message hidden"></div>
    </form>`;
  $('inviteForm').addEventListener('submit',async e=>{
    e.preventDefault();msg('invMessage');
    const a=$('invPass').value,b=$('invPass2').value;
    if(a.length<8){msg('invMessage','Usa al menos 8 caracteres.');return;}
    if(a!==b){msg('invMessage','Las contraseñas no coinciden.');return;}
    const correo=($('invCorreo')?.value||'').trim().toLowerCase();
    if(correo&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)){msg('invMessage','Revisa tu correo, parece incompleto. Si no tienes, déjalo vacío.');return;}
    const btn=$('invSubmit');btn.disabled=true;btn.textContent='Preparando tu portal…';
    try{
      const {data,error}=await supabase.functions.invoke('family-access',{body:{action:'claim',token:TOKEN,password:a}});
      if(error){let m='';try{m=(await error.context.json())?.error;}catch(_){}throw new Error(m||'No se pudo completar. Intenta de nuevo.');}
      if(!data?.ok)throw new Error(data?.error||'No se pudo completar. Intenta de nuevo.');
      await supabase.auth.signOut({scope:'local'}).catch(()=>{});
      const {error:loginError}=await supabase.auth.signInWithPassword({email:data.login,password:a});
      if(loginError)throw loginError;
      // El correo es opcional: si no se guarda, la familia entra igual.
      if(correo){try{await rpc('v2_save_my_contact_email',{email:correo});}catch(e){console.warn('correo de contacto',e);}}
      history.replaceState(null,'',location.pathname+location.search);
      location.reload();
    }catch(error){msg('invMessage',friendly(error));btn.disabled=false;btn.textContent=nueva?'Crear contraseña y entrar':'Guardar y entrar';}
  });
}

/* Instalar como app: en Android sale el botón del sistema; en iPhone se
   explica (Compartir > Agregar a inicio). Se puede cerrar y no vuelve. */
let avisoInstalar=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();avisoInstalar=e;ofreceInstalar();});
function ofreceInstalar(){
  const box=$('famInstalar');if(!box||$('appView').classList.contains('hidden'))return;
  const instalada=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  let cerrado=false;try{cerrado=localStorage.getItem('fam-instalar-cerrado')==='1';}catch(_){}
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent)&&!/crios|fxios/i.test(navigator.userAgent);
  if(instalada||cerrado||(!avisoInstalar&&!ios)){box.classList.add('hidden');return;}
  box.innerHTML=`<div class="fam-instalar-in"><span class="fam-instalar-ico" aria-hidden="true"></span>
    <span><b>Tenla a un toque</b><small>${avisoInstalar?'Instálala en tu celular como una app.':'Toca Compartir y luego "Agregar a inicio".'}</small></span>
    ${avisoInstalar?'<button type="button" data-instalar>Instalar</button>':''}
    <button type="button" class="fam-instalar-x" data-instalar-no aria-label="Cerrar">&times;</button></div>`;
  box.classList.remove('hidden');
  box.querySelector('[data-instalar]')?.addEventListener('click',async()=>{try{await avisoInstalar.prompt();await avisoInstalar.userChoice;}catch(_){}avisoInstalar=null;box.classList.add('hidden');});
  box.querySelector('[data-instalar-no]').addEventListener('click',()=>{try{localStorage.setItem('fam-instalar-cerrado','1');}catch(_){}box.classList.add('hidden');});
}

/* El recibo de un pago, armado aquí con los datos del estado de cuenta. Mismo
   folio que el que se vuelve a sacar en Taquilla (P- y el inicio del pago). */
async function verReciboPago(id,btn){
  const p=currentPlayer(),st=p&&state.statements[p.id];
  const m=(st?.ledger||[]).find(x=>String(x.id)===String(id)&&x.kind==='payment');if(!m)return;
  const ventana=window.open('','_blank');
  const antes=btn.textContent;btn.disabled=true;btn.textContent='Preparando…';
  try{
    const {datosDeRecibo,reciboPdf,nombreDelRecibo,marcaDelClub}=await import('/v2/cobro/recibo-pdf.js?v=20261113a');
    const marca=await marcaDelClub(),monto=Math.abs(Number(m.amount||0));
    const fecha=m.date?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric'}).format(new Date(`${String(m.date).slice(0,10)}T12:00:00`)):'';
    // h111 (03/12/2026): "el folio sí debería de ser el mismo". El recibo lo
    // arma el servidor: si el pago salió de un cobro de Taquilla, con SU folio
    // (C-0071) y todo el cobro, igual que el del día. Si la función todavía no
    // está, se arma aquí como antes.
    let r=null;try{r=await rpc('v2_portal_receipt',{payment_id:m.id});}catch(err){console.warn('recibo del servidor',err);}
    const fechaDe=d=>d?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric'}).format(new Date(`${String(d).slice(0,10)}T12:00:00`)):'';
    const datos=r?.folio
      ?datosDeRecibo({club:marca.nombre,folio:r.folio,fecha:fechaDe(r.fecha),tanners:r.tanners||[nombreDe(p)],lineas:r.lineas||[],metodos:r.metodos||[],total:r.total,referencia:r.referencia||''})
      :datosDeRecibo({club:marca.nombre,folio:`P-${String(m.id).replace(/-/g,'').slice(0,6).toUpperCase()}`,fecha,tanners:[nombreDe(p)],
        lineas:[{label:conceptoPropio(m)||'Pago recibido',amount:monto}],metodos:[{method:m.method,amount:monto}],total:monto,referencia:m.reference||''});
    const doc=await reciboPdf(datos,{marca}),url=URL.createObjectURL(doc.output('blob'));
    setTimeout(()=>URL.revokeObjectURL(url),120000);
    if(ventana)ventana.location.href=url;
    else{const a=document.createElement('a');a.href=url;a.download=nombreDelRecibo(datos);document.body.appendChild(a);a.click();a.remove();}
  }catch(err){console.warn('recibo',err);try{ventana?.close();}catch{/* ya no está */}btn.textContent='No se pudo, intenta de nuevo';setTimeout(()=>{btn.textContent=antes;},2500);return;}
  finally{btn.disabled=false;}
  btn.textContent=antes;
}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-recibo-pago]');if(b){e.preventDefault();verReciboPago(b.dataset.reciboPago,b);}});
document.addEventListener('click',e=>{
  const v=e.target.closest('[data-ver]');if(!v)return;
  const i=document.getElementById(v.dataset.ver);if(!i)return;
  const ver=i.type==='password';i.type=ver?'text':'password';v.textContent=ver?'Ocultar':'Ver';
});
$('olvide')?.addEventListener('click',()=>{pintaAyudaAcceso();$('ayudaAcceso').classList.toggle('hidden');});
$('email')?.addEventListener('change',pintaAyudaAcceso);
cargaClub().then(pintaAyudaAcceso);

$('loginForm')?.addEventListener('submit',handleLogin);
/* Primera vez primero (24/12/2026). Presidencia: "mucha gente es nueva... todos
   son nuevos... lo pones como si fuera un sistema... déjalo más fácil". La
   pantalla abre en "Es mi primera vez" (3 pasos y WhatsApp); quien ya entró
   una vez en este celular llega directo a "Ya tengo contraseña". */
function ponModo(m){
  const nuevo=m!=='entrar';
  $('modoNuevo')?.classList.toggle('hidden',!nuevo);$('modoEntrar')?.classList.toggle('hidden',nuevo);
  document.querySelectorAll('.fam-modo [data-modo]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.modo===(nuevo?'nuevo':'entrar'))));
  if($('authTitulo'))$('authTitulo').textContent=nuevo?'Bienvenida, familia Tanner':'Entra a tu portal';
  if($('authSub'))$('authSub').textContent=nuevo?'Aquí ves los pagos, la asistencia y cómo va tu Tanner, la tienda y los avisos del club.':'Con el celular que diste al inscribir y tu contraseña.';
  if(!nuevo)setTimeout(()=>$('email')?.focus(),0);
}
document.querySelectorAll('#loginView [data-modo]').forEach(b=>b.addEventListener('click',()=>ponModo(b.dataset.modo)));
cuidaTelefonos();
$('telNuevo')?.addEventListener('input',pintaAyudaAcceso);
// Un número a medias no se manda: el club no tendría a quién contestarle.
$('pideLiga')?.addEventListener('click',e=>{if(!telefonosListos($('telNuevo')))e.preventDefault();});
{let ya=false;try{ya=localStorage.getItem(YA_ENTRO)==='1';}catch(_){ya=false;}ponModo(ya?'entrar':'nuevo');}
$('passwordForm')?.addEventListener('submit',handlePassword);
$('signOut')?.addEventListener('click',async()=>{await clearPhotoCache();await supabase.auth.signOut();location.reload();});
document.querySelectorAll('.fam-nav-item').forEach(b=>b.addEventListener('click',()=>{
  state.tab=b.dataset.tab;if(b.dataset.sub)state.clubSub=b.dataset.sub;window.scrollTo(0,0);paint();
}));
await boot();


/* ---------- Asistencia del mes ----------
   v2_portal_progress ya daba un acumulado de por vida. Esto es la ventana del
   mes, que es lo que un papá pregunta de verdad: "¿cómo va este mes?".
   El RPC resuelve al tutor por auth.uid(); esta página nunca manda un id que
   no sea de sus propios hijos, y aunque lo mandara el backend lo rechaza. */
let mesAsistencia=0; // 0 = este mes, 1 = el pasado, 2 = el anterior

function tarjetaDelMes(p){
  return `<section class="fam-card" id="famMesCard">
    <div class="fam-card-head"><h2>Asistencia del mes</h2>
      <span id="famMesNav" class="fam-mes-nav">
        <button type="button" data-mes="prev" aria-label="Mes anterior">‹</button>
        <b id="famMesLabel">…</b>
        <button type="button" data-mes="next" aria-label="Mes siguiente">›</button>
      </span></div>
    <div id="famMesBody"><p class="fam-muted" style="margin:0;font-size:12.5px">Cargando…</p></div>
  </section>`;
}

function etiquetaMes(desfase){
  const d=new Date();
  d.setDate(1);
  d.setMonth(d.getMonth()-desfase);
  const t=new Intl.DateTimeFormat('es-MX',{month:'long',year:'numeric'}).format(d);
  return t.charAt(0).toUpperCase()+t.slice(1);
}

function rangoDelMes(desfase){
  const hoy=new Date();
  const ini=new Date(hoy.getFullYear(),hoy.getMonth()-desfase,1);
  const fin=new Date(hoy.getFullYear(),hoy.getMonth()-desfase+1,0);
  const iso=f=>`${f.getFullYear()}-${String(f.getMonth()+1).padStart(2,'0')}-${String(f.getDate()).padStart(2,'0')}`;
  return {desde:iso(ini),hasta:iso(fin)};
}

async function cargarMesDeAsistencia(p){
  const label=$('famMesLabel'),body=$('famMesBody');
  if(!label||!body)return;
  label.textContent=etiquetaMes(mesAsistencia);
  $('famMesNav')?.querySelectorAll('[data-mes]').forEach(b=>{
    b.onclick=()=>{
      const siguiente=b.dataset.mes==='prev'?mesAsistencia+1:mesAsistencia-1;
      // Hasta 11 meses atrás y nunca al futuro.
      if(siguiente<0||siguiente>11)return;
      mesAsistencia=siguiente;
      cargarMesDeAsistencia(p);
    };
  });
  const r=rangoDelMes(mesAsistencia);
  body.innerHTML='<p class="fam-muted" style="margin:0;font-size:12.5px">Cargando…</p>';
  let d;
  try{ d=await rpc('v2_portal_attendance',{player_id:p.id,from_date:r.desde,to_date:r.hasta}); }
  catch(error){ body.innerHTML=`<p class="fam-muted" style="margin:0;font-size:12.5px">${esc(friendly(error))}</p>`; return; }

  const meta=Number(d?.goal||80);
  const est=estadoDeAsistencia(d?.pct,meta);
  const conRegistro=Number(d?.recorded||0);

  if(!conRegistro){
    body.innerHTML=`<p class="fam-muted" style="margin:0;font-size:12.5px">Todavía no hay listas tomadas en ${esc(etiquetaMes(mesAsistencia).toLowerCase())}.</p>`;
    return;
  }

  // El aviso de asistencia baja va en tono de apoyo, no de regaño: el club
  // quiere que el Tanner vuelva, no que la familia se sienta señalada.
  const aviso=d?.belowGoal
    ? `<div class="fam-aviso"><b>Va por debajo del ${meta}% que buscamos.</b>
       Si algo está complicando que venga a entrenar, escríbenos: casi siempre se puede acomodar.</div>`
    : '';

  const justificadas=Number(d?.excused||0);
  const retardos=Number(d?.late||0);

  const historial=(d?.history||[]).map(h=>{
    const et=etiquetaDeEstado(h.status);
    const tono=et.nivel==='ok'?'var(--fam-ok)':(et.nivel==='bajo'?'var(--fam-danger)':'var(--fam-warn, #8a6410)');
    return `<div class="fam-mov"><span><strong>${esc(fmtDate(h.date))}</strong><span>${esc(h.title||'Entrenamiento')}</span></span><b style="color:${tono}">${esc(et.texto)}</b></div>`;
  }).join('');

  body.innerHTML=`
    <div class="fam-stats" style="width:100%">
      <div class="fam-stat" data-tone="${est.nivel==='ok'?'ok':(est.nivel==='bajo'?'bad':'warn')}">
        <b>${d?.pct==null?'—':`${d.pct}%`}</b><span>ASISTENCIA</span></div>
      <div class="fam-stat"><b>${Number(d?.attended||0)}</b><span>ASISTIÓ</span></div>
      <div class="fam-stat"><b>${Number(d?.absences||0)}</b><span>FALTAS</span></div>
    </div>
    <p class="fam-muted" style="margin:10px 0 0;font-size:12px">
      ${esc(est.etiqueta)} · objetivo ${meta}% · sobre ${conRegistro} entrenamiento${conRegistro===1?'':'s'} con lista tomada${justificadas?` · ${justificadas} falta${justificadas===1?'':'s'} justificada${justificadas===1?'':'s'}`:''}${retardos?` · ${retardos} retardo${retardos===1?'':'s'}`:''}
    </p>
    ${aviso}
    ${historial?`<div style="margin-top:12px">${historial}</div>`:''}`;
}
