import { SUPABASE_LLAVE, SUPABASE_URL } from './v2/config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { llaveDeLiga, LLAVE_POR_OMISION, propagaClub } from '/v2/club-publico.js';
import { instalaVocabulario } from '/v2/vocabulario.js';
import { aplicaMarcaPublica } from '/v2/marca-publica.js';
import { AsYouType, getCountries, getCountryCallingCode, parsePhoneNumberFromString } from '/vendor/libphonenumber-js.mjs';
import { renderWelcomeCard } from '/welcome-card.js';
import { bloqueDias, montaDias } from '/registro/primera-clase.js';
import { mensajeFicha, imagenFicha } from '/registro/ficha-whatsapp.js';
import { bloquePase, montaPase, placaVale, pintaPase } from '/registro/pase-muestra.js';
import { revisaFoto } from '/registro/revisa-foto.js';
import { bloqueDeIndicaciones } from '/v2/indicaciones.js';
import { mideRegistro } from '/v2/toques-publicos.js';
import { montaEscuela } from '/v2/escuela-campo.js';
import { fechaNacimiento } from '/v2/fecha-nacimiento.js';
import { conPais, cuantosFaltan } from '/v2/telefono.js';
import { edadEnAnios, categoriaParaEdad } from '/v2/categoria-edad.js';
import { puedeCompartirse, motivoSinCompartir } from '/credencial.js';
import { encodeVariant, FULL_MAX_BYTES, THUMB_MAX_SIDE, THUMB_MAX_BYTES, UPLOAD_CACHE_CONTROL} from '/v2/image-encode.js';

/* Este formulario es PÚBLICO y siempre entra como visitante anónimo.
 *
 * Vive en el mismo dominio que TannerOS, así que el cliente por defecto leía
 * la sesión guardada en ese navegador. El 01/10/2026 alguien de Marketing con
 * sesión abierta llenó el registro de Damián desde su celular: el registro
 * pasó, pero la foto la subió COMO ELLA, y el candado del bucket sólo deja
 * subir fotos de registro a visitantes anónimos (o a quien escribe en
 * Prospectos). "new row violates row-level security policy" y el Tanner nació
 * sin foto.
 *
 * Sin sesión persistida, cualquiera que llene el formulario —papá, staff o
 * Presidencia— sube la foto por el mismo camino que ya funciona. Es el mismo
 * patrón que v2/qa usa para su anonClient. */
const supabase=createClient(SUPABASE_URL,SUPABASE_LLAVE,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
// De qué club es esta liga: ?club=<slug>; sin él, Tannery (ver v2/club-publico.js).
const CLUB_KEY=llaveDeLiga();
const ES_TANNERY=CLUB_KEY===LLAVE_POR_OMISION||CLUB_KEY==='tannery-city-fc';
// El nombre del club se conoce al cargar el contexto público.
let clubNombre='';
// El nombre completo ("Tannery City FC"), para la bienvenida.
let clubOficial='';
const CLUB=()=>clubNombre||'el club';
const PHOTO_BUCKET='tanneros-prospect-photos';
const PRIVACY_NOTICE_VERSION='2026-08-19-v1';
const $=id=>document.getElementById(id);
const money=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
const path=location.pathname.replace(/\/+$/,'')||'/';
const regionNames=new Intl.DisplayNames(['es-MX','es'],{type:'region'});
const phoneStates=new Map();
let publicContext=null;
let selectedPhotoFile=null;
let photoPreviewUrl=null;
let pendingProspectId=null;
let pendingProspectFolio=null;
let pendingPreparedPhoto=null;
let pendingUploadedPath=null;
// Se lleva aparte de la grande: si la miniatura falla, el registro sigue.
let pendingUploadedThumb=null;
/* "Registrar a otro hijo" (19/11/2026, carga cognitiva fase 3). Los hermanos
   comparten papá, teléfono, correo y casi siempre escuela y cómo nos conocieron:
   el segundo registro llega con eso ya escrito y sólo se llena lo del niño.
   Vive sólo en memoria de esta pestaña (nada en el teléfono) y los permisos de
   privacidad e imagen se vuelven a aceptar por cada niño. */
let familiaAnterior=null;

const registrationCampaigns={
  '/registro/porteros':{code:'captacion_porteros_2026',registrationType:'goalkeeper',pageTitle:'Captación de Porteros',eyebrow:'CAPTACIÓN',heading:'Buscamos porteros',intro:'Llena los datos de tu hijo/a y el club te contactará para agendar su proceso de captación.'},
  '/registro/jugadores':{code:'captacion_jugadores_2026',registrationType:'player',pageTitle:'Captación de Jugadores',eyebrow:'CAPTACIÓN',heading:'Buscamos jugadores',intro:'Llena los datos de tu hijo/a y el club te contactará para agendar su proceso de captación.'},
  '/registro/scouting':{code:'scouting_externo_2026',registrationType:'general',pageTitle:'Registro de Talento',eyebrow:'SCOUTING',heading:'Registra un talento',intro:'Registra los datos del jugador para que el equipo de Scouting pueda dar seguimiento a su perfil y proceso de visoría.'}
};

const countryPriority=['MX','US','AR'];
const phonePlaceholders={MX:'477 123 4567',US:'210 555 1234',CA:'416 555 1234',AR:'11 2345 6789',ES:'612 345 678'};
// Las categorías del club de la liga, no las de Tannery escritas a mano.
// T8 se ofrece en Tannery aunque hoy no tenga grupo (Presidencia, 23/12/2026):
// "que sepan que hay T8". La sugerencia por edad sigue siendo la del grupo real.
function categoriasQueSeOfrecen(){
  const cats=[...(publicContext?.categories||[])];
  if(!ES_TANNERY||cats.includes('T8'))return cats;
  const i=cats.indexOf('T10');cats.splice(i<0?cats.length:i,0,'T8');return cats;
}
function opcionesDeCategoria(){return categoriasQueSeOfrecen().map(c=>`<option>${escapePublic(c)}</option>`).join('');}
function setTitle(t){$('pageTitle').textContent=t;document.title=clubNombre?`${t} · ${clubNombre}`:t;}
function show(html){$('loading').classList.add('hidden');$('content').classList.remove('hidden');$('content').innerHTML=html;}
function escapePublic(v){return String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));}
function publicDate(v){if(!v)return '';const d=new Date(`${String(v).slice(0,10)}T12:00:00`);return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'long',year:'numeric'}).format(d);}
function msg(text,type='error'){const el=$('formMessage');if(!el)return;el.textContent=text;el.dataset.type=type;el.classList.toggle('hidden',!text);if(text)el.scrollIntoView({behavior:'smooth',block:'center'});}
function fieldLabel(el){const phoneWidget=el.closest?.('.phone-widget');if(phoneWidget)return phoneWidget.querySelector('.phone-label')?.textContent.replace(/\*/g,'').trim()||'Teléfono';const label=el.closest?.('label');if(label){const clone=label.cloneNode(true);clone.querySelectorAll('input,select,textarea,small,button').forEach(n=>n.remove());const text=clone.textContent.replace(/\*/g,'').trim();if(text)return text;}return el.getAttribute('aria-label')||el.placeholder||el.id||'este campo';}
function markInvalid(el){if(!el)return;el.classList.add('field-invalid');const clear=()=>el.classList.remove('field-invalid');el.addEventListener('input',clear,{once:true});el.addEventListener('change',clear,{once:true});}
function collectMissingRequired(form){const missing=[];let first=null;form.querySelectorAll('[required]').forEach(el=>{if(el.disabled||el.closest('.hidden'))return;const invalid=el.type==='checkbox'?!el.checked:!el.checkValidity();if(invalid){const falta=fieldLabel(el);if(!missing.includes(falta))missing.push(falta);markInvalid(el);if(!first)first=el;}});return {missing,first};}
function focusMissing(el){if(!el)return;el.scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>el.focus?.(),280);}
function missingMessage(missing){return missing.length===1?`Falta completar: ${missing[0]}.`:`Faltan estos datos: ${missing.join(', ')}.`;}
async function rpc(name,params={}){const {data,error}=await supabase.rpc(name,params);if(error)throw error;return data;}
const escuelas=()=>rpc('v2_public_schools',{club_key:CLUB_KEY}).catch(()=>[]);
async function getPublicContext(){if(publicContext)return publicContext;publicContext=await rpc('v2_public_context',{club_key:CLUB_KEY});return publicContext;}
function acceptedAt(){return new Date().toISOString();}
function todayInput(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function countryCode(code){return String(code||"").toUpperCase();}
function shortDateUpper(d=new Date()){const months=['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;}
function countryName(code){try{return regionNames.of(code)||code}catch{return code}}
function countryRows(){return getCountries().map(code=>({code,name:countryName(code),dial:`+${getCountryCallingCode(code)}`})).sort((a,b)=>{const pa=countryPriority.indexOf(a.code),pb=countryPriority.indexOf(b.code);if(pa!==-1||pb!==-1){if(pa===-1)return 1;if(pb===-1)return -1;return pa-pb;}return a.name.localeCompare(b.name,'es-MX');});}

function phoneField(id,label,{required=true,defaultCountry='MX'}={}){
  return `<div class="phone-widget" data-phone-widget="${id}"><div class="phone-label">${label}${required?' *':''}</div><div class="phone-control"><button id="${id}CountryBtn" class="country-trigger" type="button" aria-haspopup="listbox" aria-expanded="false"></button><input id="${id}" inputmode="tel" autocomplete="tel" ${required?'required':''} maxlength="28" aria-describedby="${id}Hint"></div><div id="${id}Picker" class="country-picker hidden"><div class="country-search-wrap"><input id="${id}CountrySearch" class="country-search" type="search" placeholder="Buscar país o lada…" autocomplete="off"></div><div id="${id}CountryList" class="country-list" role="listbox"></div></div><small id="${id}Hint" class="phone-hint"></small></div>`;
}
function renderCountryList(id,query=''){
  const state=phoneStates.get(id);if(!state)return;
  const q=query.trim().toLocaleLowerCase('es-MX');
  const rows=countryRows().filter(c=>!q||`${c.name} ${c.code} ${c.dial}`.toLocaleLowerCase('es-MX').includes(q));
  const box=$(`${id}CountryList`);if(!box)return;
  box.innerHTML='';
  rows.forEach(c=>{const b=document.createElement('button');b.type='button';b.className='country-option';b.dataset.country=c.code;b.setAttribute('role','option');b.innerHTML=`<span class="country-flag">${countryCode(c.code)}</span><span class="country-name">${c.name}</span><strong>${c.dial}</strong>`;b.addEventListener('click',()=>selectCountry(id,c.code));box.appendChild(b);});
  if(!rows.length)box.innerHTML='<div class="country-empty">No encontramos ese país.</div>';
}
function refreshCountryTrigger(id){const state=phoneStates.get(id);if(!state)return;const btn=$(`${id}CountryBtn`);if(!btn)return;btn.innerHTML=`<b>${countryCode(state.country)}</b><span>+${getCountryCallingCode(state.country)}</span><i aria-hidden="true">⌄</i>`;$(`${id}`).placeholder=phonePlaceholders[state.country]||'Número local';const hint=$(`${id}Hint`);if(hint&&!$(`${id}`).value){hint.textContent='';hint.classList.remove('good','bad');}}
function selectCountry(id,country){const state=phoneStates.get(id);if(!state)return;state.country=country;const input=$(id);input.value='';closeCountryPicker(id);refreshCountryTrigger(id);input.focus();}
function openCountryPicker(id){document.querySelectorAll('.country-picker:not(.hidden)').forEach(el=>{if(el.id!==`${id}Picker`)el.classList.add('hidden')});const picker=$(`${id}Picker`),btn=$(`${id}CountryBtn`);picker.classList.remove('hidden');btn.setAttribute('aria-expanded','true');$(`${id}CountrySearch`).value='';renderCountryList(id);setTimeout(()=>$(`${id}CountrySearch`)?.focus(),30);}
function closeCountryPicker(id){$(`${id}Picker`)?.classList.add('hidden');$(`${id}CountryBtn`)?.setAttribute('aria-expanded','false');}
function formatNationalPhone(id){const state=phoneStates.get(id),input=$(id);if(!state||!input)return;const r=conPais(input.value,state.country,state.digitos||0,{AsYouType,parsePhoneNumberFromString});input.value=r.valor;state.digitos=r.valor.replace(/\D/g,'').length;if(r.pais!==state.country){state.country=r.pais;refreshCountryTrigger(id);}const hint=$(`${id}Hint`);hint.classList.remove('bad','good');hint.textContent='';}
function validatePhoneField(id,{silent=false}={}){const state=phoneStates.get(id),input=$(id);if(!state||!input)return null;const raw=input.value.trim();const hint=$(`${id}Hint`);if(!raw){if(!silent){hint.textContent='Escribe el número de WhatsApp.';hint.className='phone-hint bad';}return null;}const parsed=parsePhoneNumberFromString(raw,state.country);if(!parsed?.isValid()){if(!silent){hint.textContent=cuantosFaltan(raw,state.country)||`Número inválido para ${countryName(state.country)}.`;hint.className='phone-hint bad';}return null;}if(!silent){hint.textContent=parsed.formatInternational();hint.className='phone-hint good';}return parsed.number;}
function requirePhone(id){const value=validatePhoneField(id);if(!value)throw new Error(`Escribe un teléfono válido en ${countryName(phoneStates.get(id)?.country||'MX')}.`);return value;}
function wirePhoneField(id,defaultCountry='MX'){phoneStates.delete(id);phoneStates.set(id,{country:defaultCountry});const input=$(id),btn=$(`${id}CountryBtn`),search=$(`${id}CountrySearch`);refreshCountryTrigger(id);btn.addEventListener('click',e=>{e.stopPropagation();$(`${id}Picker`).classList.contains('hidden')?openCountryPicker(id):closeCountryPicker(id)});search.addEventListener('input',()=>renderCountryList(id,search.value));input.addEventListener('input',()=>formatNationalPhone(id));input.addEventListener('blur',()=>validatePhoneField(id));$(`${id}Picker`).addEventListener('click',e=>e.stopPropagation());}
document.addEventListener('click',()=>phoneStates.forEach((_,id)=>closeCountryPicker(id)));

function privacyBlock(prefix,{imageConsent=false}={}){
  return `<div class="privacy-box span-2"><div class="privacy-head"><span class="privacy-title">Aviso de privacidad</span><a class="privacy-link" href="/aviso-de-privacidad" target="_blank" rel="noopener">Leerlo completo</a></div><p class="privacy-summary">Usamos los datos del menor y del tutor para su inscripción, control deportivo y administrativo. La fotografía sirve para identificarlo. Publicar su imagen es opcional y puedes negarte sin afectar su inscripción.</p><label class="check consent-line"><input id="${prefix}DataConsent" type="checkbox" required><span>Autorizo el tratamiento de los datos del menor para el control interno del club. <b>*</b></span></label>${imageConsent?`<label class="check consent-line"><input id="${prefix}ImageConsent" type="checkbox"><span>Autorizo el uso de su imagen en redes, página web y publicidad del club, y que su foto aparezca al verificar su Credencial Tanner con el código QR. <small>(Opcional)</small></span></label>`:''}<div class="privacy-version">Aviso de privacidad ${PRIVACY_NOTICE_VERSION}</div></div>`;
}
/* Ejemplo de foto (23/12/2026). Presidencia: "luego mandan fotos bien mal
   tomadas". Es un dibujo y no la foto de un niño real: esta página es pública
   y la usan todos los clubes. */
function dibujoFoto(tipo){
  const nino=`<path d="M12 100c1-18 13-26 38-26s37 8 38 26z" fill="#173d4c"/><path d="M41 74l9 10 9-10z" fill="#e2b48f"/><path d="M42 62h16v13q-8 7-16 0z" fill="#d9a67f"/><circle cx="29.5" cy="46" r="4.5" fill="#e2b48f"/><circle cx="70.5" cy="46" r="4.5" fill="#e2b48f"/><path d="M30 40c0-14 8-21 20-21s20 7 20 21v7c0 13-9 22-20 22s-20-9-20-22z" fill="#edc19c"/><path d="M28 42c-2-18 8-28 23-28 14 0 23 10 21 28-3-3-5-7-6-11-9 3-22 3-31-1-2 4-4 9-7 12z" fill="#33241c"/><circle cx="42" cy="46" r="2.3" fill="#33241c"/><circle cx="58" cy="46" r="2.3" fill="#33241c"/><path d="M42 56q8 7 16 0" fill="none" stroke="#33241c" stroke-width="2.2" stroke-linecap="round"/>`;
  const fondo='<rect width="100" height="100" fill="#dcebe5"/>';
  const dentro={
    bien:fondo+nino,
    lejos:`${fondo}<rect y="72" width="100" height="28" fill="#b9d3c4"/><g transform="translate(38 54) scale(.24)">${nino}</g>`,
    tapada:`${fondo}${nino}<path d="M27 34c0-15 9-23 23-23s23 8 23 23z" fill="#b95248"/><path d="M24 33h52q5 0 5 5H24z" fill="#97423a"/><rect x="33" y="41" width="15" height="10" rx="4" fill="#1b2529"/><rect x="52" y="41" width="15" height="10" rx="4" fill="#1b2529"/><path d="M47 44h6" stroke="#1b2529" stroke-width="2"/>`,
    oscura:`${fondo}${nino}<rect width="100" height="100" fill="#07191e" opacity=".78"/>`
  }[tipo];
  return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">${dentro}</svg>`;
}
// Tano el Tanner es de Tannery City: los demás clubes ven el dibujo. Son
// recortes de su arte oficial, sin redibujarlo ni cambiarle colores.
const TANO={bien:'/brand/tano/foto-ejemplo.webp',lejos:'/brand/tano/foto-lejos.webp',cortada:'/brand/tano/foto-cortada.webp',oscura:'/brand/tano/foto-oscura.webp'};
function ejemploFoto(){
  const tano=!publicContext?.slug||publicContext.slug==='tannery-city-fc';
  const pinta=tipo=>tano?`<img src="${TANO[tipo]}" alt="" decoding="async">`:dibujoFoto(tipo);
  const evita=[['lejos','Muy lejos'],tano?['cortada','Cortada']:['tapada','Gorra o lentes'],['oscura','Oscura']];
  return {
    bien:pinta('bien'),pie:tano?'Así, como Tano':'Ejemplo: así',
    nota:tano?'Sin gorra ni lentes: la máscara sólo la usa Tano el Tanner.':'',
    evita:evita.map(([tipo,texto])=>`<li>${pinta(tipo)}<span>${texto}</span></li>`).join('')
  };
}
function photoField(){const ej=ejemploFoto();return `<div class="photo-field span-2"><div class="field-title">Foto del jugador <b>*</b></div><div class="photo-row"><div class="photo-pair"><figure><div id="photoPreview" class="photo-preview"><span class="tos-icon tos-icon-user" aria-hidden="true"></span></div><figcaption>Tu foto</figcaption></figure><figure class="photo-example"><div class="photo-preview has-photo">${ej.bien}</div><figcaption>${ej.pie}</figcaption></figure></div><div class="photo-actions"><p class="photo-tip"><b>Que salga como en su credencial de futbolista:</b> de frente, de los hombros para arriba, con buena luz y sin nadie más en la foto. ${ej.nota}</p><ul class="photo-avoid" aria-label="Evita estas fotos">${ej.evita}</ul><input id="photoCamera" class="hidden" type="file" accept="image/*" capture="environment"><input id="photoUpload" class="hidden" type="file" accept="image/*"><p id="photoAviso" class="photo-aviso hidden" role="status"></p><div class="photo-buttons"><button id="takePhoto" class="secondary" type="button">Tomar foto</button><button id="uploadPhoto" class="secondary" type="button">Subir foto</button><button id="removePhoto" class="ghost" type="button" disabled>Quitar</button></div><small>Obligatoria. Nos permite reconocer a tu hijo/a el primer día. Se guarda solo en el club.</small></div></div></div>`;}
function wirePhotoField(){const camera=$('photoCamera'),upload=$('photoUpload');$('takePhoto').addEventListener('click',()=>camera.click());$('uploadPhoto').addEventListener('click',()=>upload.click());camera.addEventListener('change',()=>selectPhoto(camera.files?.[0]));upload.addEventListener('change',()=>selectPhoto(upload.files?.[0]));$('removePhoto').addEventListener('click',()=>selectPhoto(null));}
function selectPhoto(file){selectedPhotoFile=file||null;pendingPreparedPhoto=null;pendingUploadedPath=null;pendingUploadedThumb=null;const aviso=$('photoAviso');aviso.classList.add('hidden');const preview=$('photoPreview');if(photoPreviewUrl){URL.revokeObjectURL(photoPreviewUrl);photoPreviewUrl=null;}if(!file){preview.innerHTML='<span class="tos-icon tos-icon-user" aria-hidden="true"></span>';preview.classList.remove('has-photo');$('removePhoto').disabled=true;return;}if(!String(file.type||'').startsWith('image/')){msg('Selecciona una imagen válida.');selectedPhotoFile=null;return;}photoPreviewUrl=URL.createObjectURL(file);preview.innerHTML=`<img src="${photoPreviewUrl}" alt="Foto seleccionada">`;preview.classList.add('has-photo');$('removePhoto').disabled=false;msg('');revisaFoto(file).then(t=>{if(!t||selectedPhotoFile!==file)return;aviso.innerHTML=`<b>${t}</b> Si no, no pasa nada: así la usamos y puedes seguir.`;aviso.classList.remove('hidden');});}
function loadImage(file){return new Promise((resolve,reject)=>{const u=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(u);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(u);reject(new Error('No pudimos leer esa foto. Prueba con otra imagen.'))};img.src=u;});}
// El registro público es de donde vienen los PNG de 3 MB: lo usan las mamás
// desde su teléfono. La codificación pasa por el helper compartido, que mira el
// tipo que toBlob devolvió de verdad en vez de asumir que WebP salió bien.
// Devuelve la variante grande con un `thumb` colgado, NO un objeto nuevo: el
// alta de programas usa prepared.blob/.ext/.mime y no tiene por qué enterarse.
//
// Sin la miniatura, el Tanner nacía con iniciales y así se quedaba. Medido el
// 23 de septiembre: 42 de 49 fotos del padrón no tenían miniatura, y 25 de
// ésas eran de los últimos 60 días. La fuga era este camino.
//
// Sale del MISMO decode que la grande: no cuesta otra lectura del archivo.
async function preparePhoto(file){
  if(!file)throw new Error('La foto del jugador es obligatoria.');
  const img=await loadImage(file);
  const full=await encodeVariant(img,1000,.78,FULL_MAX_BYTES);
  let thumb=null;
  // Si el teléfono de la mamá no la puede generar, el registro NO se cae: se
  // sube sin miniatura, igual que antes, y /admin/fotos/ la hace después.
  try{ thumb=await encodeVariant(img,THUMB_MAX_SIDE,.75,THUMB_MAX_BYTES); }catch(e){ thumb=null; }
  return {...full, thumb};
}

/* Del registro salen DOS documentos, y hay que entregarlos como dos.
 *
 *   CREDENCIAL  la guarda la familia y la ve el club. Trae edad, categoria,
 *               pie, escuela y un QR que abre al Tanner en TannerOS.
 *
 *   PARA REDES  la comparte la familia. Va sin folio, sin escuela y sin fecha
 *               exacta, y SOLO existe si autorizaron el uso de la imagen.
 *
 * Antes era una sola, con el folio puesto y formato de historia de Instagram:
 * mal comprobante y mal post a la vez. Y si la familia no dio permiso, la de
 * redes no se genera y se dice por que, en vez de desaparecer sin explicacion.
 */
/* La ficha por WhatsApp (23/12/2026). Presidencia: "nomás sea picarle". Abre
   el chat del club con los datos ya escritos; la familia sólo toca enviar.
   Una liga de WhatsApp no puede adjuntar imágenes ni enviar sola: la
   foto va como vista previa (registro/ficha-whatsapp.js). */
function queAgendamos(d){
  if(/visor/i.test(d.purpose||''))return 'visoría';
  return ES_TANNERY&&d.registrationType!=='general'?'semana muestra':'primera visita';
}
function ligaDeFicha(d){
  const numero=String(publicContext?.whatsappNumber||'').replace(/\D/g,'');
  return numero.length<11?'':`https://wa.me/${numero}?text=${encodeURIComponent(mensajeFicha(d,clubOficial||CLUB()))}`;
}
/* La foto y el día viajan como vista previa de una liga: WhatsApp no deja adjuntar.
   Sólo Tannery y sólo con permiso de imagen. Si algo falla o tarda, la ficha
   sale igual, sin la imagen. */
async function subeFicha(d){
  if(!ES_TANNERY||!d.imageConsent||!d.prospectId)return '';
  const blob=await imagenFicha(d),{organizationId}=await getPublicContext();
  const {error}=await supabase.storage.from(PHOTO_BUCKET).upload(`organizations/${organizationId}/prospects/${d.prospectId}/ficha.jpg`,blob,{contentType:'image/jpeg',upsert:false});
  if(error)throw error;
  const codigo=await rpc('v2_public_ficha_liga',{club_key:CLUB_KEY,prospect_id:d.prospectId});
  return /^[0-9a-f]{64}$/.test(codigo||'')?`${location.origin}/ficha/${codigo}`:'';
}
async function showRegistrationSuccess(cardData){
  const ficha=ligaDeFicha(cardData);
  pintaPortada(null,{listo:true});window.scrollTo({top:0});
  const nombre=escapePublic(cardData.firstName||'tu jugador');
  const comparte=puedeCompartirse(cardData);
  show(`<div class="success"><div class="success-mark"><span class="tos-icon tos-icon-check" aria-hidden="true"></span></div><h2>${ficha?'Falta un toque':'Ya quedó tu registro'}</h2><p>Tu registro y tu foto ya quedaron guardados. ${ficha?`Mándanos tu ficha por WhatsApp y agendamos tu ${queAgendamos(cardData)}.`:`Administración de ${escapePublic(CLUB())} se pondrá en contacto contigo.`}</p>
    ${ficha?`<a id="enviarFicha" class="primary enviar-ficha" href="${escapePublic(ficha)}" target="_blank" rel="noopener">Enviar mi ficha por WhatsApp</a><p class="wc-hint enviar-ficha-nota">Se abre el chat del club con tus datos ya escritos. Sólo toca enviar.</p>`:''}
    ${cardData.pase?'<section id="pasePase" class="rg-pase-final hidden" aria-label="Pase de estacionamiento"></section>':''}
    ${familiaAnterior?'<button type="button" id="otroHijo" class="secondary otro-hijo">Registrar a otro hijo</button><p class="wc-hint otro-hijo-nota">Tus datos ya van escritos: sólo llenas los de tu otro hijo.</p>':''}
    ${bloqueDeIndicaciones(publicContext?.registrationNotes)}
    <div class="wc-wrap">
      <p id="wcStatus" class="wc-status">Generando tu credencial…</p>
      <div id="wcPreview" class="wc-preview hidden"><img id="wcImage" alt="Credencial Tanner de ${nombre}"></div>
      <div id="wcActions" class="wc-actions hidden"><a id="wcDownload" class="primary" type="button">Descargar credencial</a></div>
      <p class="wc-hint">Guárdala: trae el código que abre el expediente de ${nombre} en el sistema del club.</p>
    </div>
    <div id="wcSocialWrap" class="wc-wrap hidden">
      <p class="wc-status" id="wcSocialTitle">Y esta es para presumir</p>
      <div id="wcSocialPreview" class="wc-preview hidden"><img id="wcSocialImage" alt="Tarjeta para compartir de ${nombre}"></div>
      <div id="wcSocialActions" class="wc-actions hidden"><button id="wcShare" class="primary" type="button">Compartir</button><a id="wcSocialDownload" class="secondary" type="button">Descargar</a></div>
      <p class="wc-hint" id="wcSocialHint">Sin folio ni datos de contacto: es para subir como historia.</p>
    </div></div>`);

  let toco=false;$('enviarFicha')?.addEventListener('click',e=>{if(e.currentTarget.getAttribute('aria-disabled')==='true'){e.preventDefault();return;}if(toco)return;toco=true;rpc('v2_public_ficha_whatsapp',{club_key:CLUB_KEY,prospect_id:cardData.prospectId}).catch(()=>{});});
  pintaPase($('pasePase'),cardData.pase).catch(()=>{});
  $('otroHijo')?.addEventListener('click',registrarOtroHijo);
  const archivo=(sufijo)=>`tannery-city-${sufijo}-${(cardData.firstName||'tanner').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')||'tanner'}.png`;

  // El botón espera a que la imagen esté lista, máximo 8 segundos.
  const boton=$('enviarFicha'),conImagen=boton&&ES_TANNERY&&cardData.imageConsent;
  const suelta=url=>{if(!boton||boton.getAttribute('aria-disabled')!=='true')return;if(url)boton.href=ligaDeFicha({...cardData,fichaUrl:url});boton.removeAttribute('aria-disabled');boton.textContent='Enviar mi ficha por WhatsApp';};
  if(conImagen){boton.setAttribute('aria-disabled','true');boton.textContent='Preparando tu ficha…';setTimeout(suelta,8000);}
  try{
    const {blob}=await renderWelcomeCard(cardData);
    if(conImagen)subeFicha(cardData).then(suelta,()=>suelta());
    const url=URL.createObjectURL(blob);
    $('wcImage').src=url;
    $('wcDownload').href=url;
    $('wcDownload').setAttribute('download',archivo('credencial'));
    $('wcPreview').classList.remove('hidden');
    $('wcActions').classList.remove('hidden');
    $('wcStatus').classList.add('hidden');
  }catch(err){
    suelta();
    const status=$('wcStatus');
    if(status)status.textContent='No pudimos generar la credencial, pero tu registro ya quedó guardado.';
  }

  $('wcSocialWrap').classList.remove('hidden');
  if(!comparte){
    // Sin permiso no se genera y se dice por que. Desaparecer sin explicacion
    // deja a la familia pensando que algo fallo.
    $('wcSocialTitle').textContent=motivoSinCompartir(cardData)||'';
    $('wcSocialHint').textContent='Puedes autorizarlo después desde tu cuenta de familia o pidiéndolo en el club.';
    return;
  }
  try{
    const {blob}=await renderWelcomeCard({...cardData,modo:'redes'});
    const url=URL.createObjectURL(blob);
    $('wcSocialImage').src=url;
    $('wcSocialDownload').href=url;
    $('wcSocialDownload').setAttribute('download',archivo('nuevo-tanner'));
    $('wcSocialPreview').classList.remove('hidden');
    $('wcSocialActions').classList.remove('hidden');
    $('wcShare').addEventListener('click',async()=>{
      const nombreArchivo=archivo('nuevo-tanner');
      try{
        const file=new File([blob],nombreArchivo,{type:'image/png'});
        if(navigator.canShare&&navigator.canShare({files:[file]})){
          await navigator.share({files:[file],title:CLUB(),text:`¡Nuevo Tanner en camino!${ES_TANNERY?' #WeAreTanners':''}`});
          return;
        }
      }catch(err){if(err?.name==='AbortError')return;}
      let waBase='https://wa.me/?text=';
      try{const ctx=await getPublicContext();if(ctx?.whatsappNumber)waBase=`https://wa.me/${ctx.whatsappNumber}?text=`;}catch{}
      window.open(`${waBase}${encodeURIComponent(`¡Nuevo Tanner en camino!${ES_TANNERY?' #WeAreTanners':''}`)}`,'_blank','noopener');
    });
  }catch(err){
    $('wcSocialTitle').textContent='No pudimos generar la tarjeta para compartir.';
  }
}

/* Categoría sugerida por la edad (19/11/2026, fase 3). Con la fecha de
   nacimiento, el registro elige la categoría según las edades del club
   (h94: categoryAges). Si la familia ya eligió otra a mano, no se le cambia.
   Sin edades del club, o si la edad no cae en ninguna, no se sugiere nada. */
function wireCategoriaSugerida(){
  const fecha=$('birthDate'),sel=$('category');if(!fecha||!sel)return;
  const nota=document.createElement('small');nota.id='categoriaSugerida';nota.className='categoria-sugerida hidden';nota.setAttribute('aria-live','polite');
  sel.insertAdjacentElement('afterend',nota);
  let sugerida='';
  sel.addEventListener('change',()=>{if(sel.value!==sugerida){sugerida='';nota.classList.add('hidden');}});
  const sugiere=()=>{
    const edad=edadEnAnios(fecha.value),cat=categoriaParaEdad(edad,publicContext?.categoryAges);
    // Sólo se toca si está vacía o si la puso esta misma sugerencia.
    // Si la fecha cambió a una edad sin categoría, se quita la sugerencia anterior.
    if(!cat){if(sugerida&&sel.value===sugerida)sel.value='';sugerida='';nota.classList.add('hidden');return;}
    if(sel.value&&sel.value!==sugerida)return;
    if(![...sel.options].some(o=>o.value===cat))return;
    sel.value=cat;sugerida=cat;
    nota.textContent=`Sugerida por su edad (${edad} años). Puedes cambiarla.`;nota.classList.remove('hidden');
  };
  fecha.addEventListener('change',sugiere);fecha.addEventListener('input',sugiere);
}

async function registrarOtroHijo(){
  const f=familiaAnterior;if(!f)return;
  selectedPhotoFile=null;pendingPreparedPhoto=null;pendingProspectId=null;pendingProspectFolio=null;pendingUploadedPath=null;pendingUploadedThumb=null;
  await renderRegistro(f.campaign);
  const pon=(id,v)=>{const el=$(id);if(el&&v!=null&&v!=='')el.value=v;};
  pon('lastName',f.lastName);pon('guardian',f.guardian);pon('email',f.email);pon('school',f.school);pon('source',f.source);
  $('source')?.dispatchEvent(new Event('change'));pon('referralName',f.referral);
  if(f.vehiculo){pon('vehiculo',f.vehiculo.kind);pon('vehiculoMarca',f.vehiculo.brand);pon('vehiculoColor',f.vehiculo.color);pon('placa',f.vehiculo.plate);}
  if(f.phoneCountry&&f.phoneCountry!=='MX')selectCountry('phone',f.phoneCountry);
  pon('phone',f.phone);formatNationalPhone('phone');validatePhoneField('phone',{silent:true});
  const aviso=document.createElement('p');aviso.className='otro-hijo-aviso span-2';aviso.setAttribute('role','status');
  aviso.textContent='Ya escribimos tus datos (papá o mamá, teléfono, correo, escuela, cómo nos conociste y tu vehículo). Revisa que sigan bien y llena los de tu otro hijo.';
  $('regForm')?.prepend(aviso);
  window.scrollTo({top:0,behavior:'smooth'});
  setTimeout(()=>$('firstName')?.focus({preventScroll:true}),300);
}

/* La portada del registro (23/12/2026). Presidencia: "métele más diseño". Tano
   recibe con los brazos abiertos detrás de una valla de cancha. Los demás
   clubes y las campañas usan la misma portada, sin Tano ni semana gratis los
   que no son de Tannery. Estilos en /registro/registro.css. */
function pintaPortada(campaign,{listo=false}={}){
  const h=$('regHero');if(!h)return;
  const club=escapePublic(clubOficial||CLUB());
  const marca=ES_TANNERY?'<img src="/brand/wordmark-gold.png" alt="Tannery City" width="1716" height="732">':`<b>${club}</b>`;
  const ante=listo?'Registro recibido':campaign?`${campaign.eyebrow.toLowerCase().replace(/^./,c=>c.toUpperCase())} ${escapePublic(CLUB())}`:'Estás a un paso de entrar a un club de fútbol';
  const titulo=campaign&&!listo?campaign.heading:ES_TANNERY?'<span>¡Bienvenidos</span> <span>a Tannery City!</span>':`¡Bienvenidos a ${club}!`;
  h.className=`rh${ES_TANNERY?' rh-tannery':''}${listo?' rh-listo':''}${campaign&&!listo?' rh-campana':''}`;
  h.innerHTML=`<div class="rh-caja"><div class="rh-marca">${marca}<span>${escapePublic(campaign?.pageTitle||'Registro Tanner')}</span></div>
    <div class="rh-texto"><p class="rh-ante">${ante}</p><h1>${titulo}</h1>${ES_TANNERY&&!listo?'<p class="rh-lugar">Club de fútbol de la ciudad de León, Guanajuato</p>':''}</div>
    ${ES_TANNERY?'<img class="rh-tano" src="/brand/tano/tano-abrazo.webp" alt="Tano el Tanner con los brazos abiertos" width="1100" height="754">':''}</div>
    ${ES_TANNERY&&!campaign&&!listo?'<p class="rh-valla"><span>Completa tu registro para tener</span> <b>tu semana gratis</b></p>':''}`;
}
function registrationForm(campaign){
  const intro=campaign?.intro||(ES_TANNERY?'Llena los datos de tu hijo o hija. Al terminar nos mandas tu ficha por WhatsApp con un toque y agendamos.':'Aquí amamos el fútbol. Llena estos datos y nos vemos en la cancha.');
  const preset=campaign?.registrationType||'';
  const typeOptions=[
    ['player','Jugador'],
    ['goalkeeper','Portero'],
    // En Tannery sólo se inscriben jugadores y porteros (Presidencia, 23/12/2026).
    ...(ES_TANNERY?[]:[['general','Academia / otra actividad']])
  ].map(([value,label])=>`<option value="${value}" ${preset===value?'selected':''}>${label}</option>`).join('');
  return `<p class="rg-entrada">${intro}</p><form id="regForm" class="form-grid registration-form">${photoField()}<h2 class="rg-seccion span-2">Sus datos</h2><label class="span-2">${ES_TANNERY?'¿Es jugador o portero? *':'¿Qué tipo de registro es? *'}<select id="registrationType" required><option value="">Elige una opción</option>${typeOptions}</select></label><label>Nombre del jugador *<input id="firstName" autocomplete="given-name" minlength="2" maxlength="80" required></label><label>Apellidos *<input id="lastName" autocomplete="family-name" minlength="2" maxlength="100" required></label><label>Fecha de nacimiento *<input id="birthDate" type="date" required></label><label>Sexo *<select id="sex" required><option value="">Elige una opción</option><option value="M">Niño</option><option value="F">Niña</option></select></label><label>Categoría de interés<select id="category"><option value="">Por definir</option>${opcionesDeCategoria()}</select></label><label>¿A qué viene? *<select id="purpose" required><option value="">Elige una opción</option><option>Clase muestra</option><option>Visoría / captación</option><option>Inscripción a la academia</option><option>Información</option></select></label><label>¿Con qué pierna patea? *<select id="dominantFoot" required><option value="">Elige una opción</option><option value="right">Derecha</option><option value="left">Izquierda</option><option value="both">Ambas</option></select></label><label>Escuela del niño/a *<input id="school" minlength="2" maxlength="160" placeholder="Nombre de la escuela" required></label>${bloqueDias}${ES_TANNERY?bloquePase:''}<h2 class="rg-seccion span-2">La familia</h2><label>Nombre del padre/madre/tutor *<input id="guardian" autocomplete="name" minlength="2" maxlength="120" required></label>${phoneField('phone','Teléfono (WhatsApp)')}<label>Correo<input id="email" type="email" autocomplete="email" maxlength="254"></label><label>¿Cómo nos conociste? *<select id="source" required><option value="">Elige una opción</option><option value="Redes sociales">Redes sociales</option><option value="Recomendación">Recomendación</option><option value="Evento">Evento</option><option value="Cancha">Cancha</option><option value="Escuela">Escuela</option><option value="Volante / QR">Volante / QR</option><option value="Otro">Otro</option></select></label><label id="referralWrap" class="hidden">¿Quién te recomendó? *<input id="referralName" maxlength="120" placeholder="Nombre de quien te recomendó"></label><label class="span-2">Mensaje (opcional)<textarea id="publicMessage" rows="4" maxlength="1000" placeholder="Algo que debamos saber"></textarea></label>${privacyBlock('reg',{imageConsent:true})}<div id="formMessage" class="message hidden span-2"></div><button id="regSubmit" class="primary span-2" type="submit">Enviar registro</button></form>`;
}

async function renderRegistro(campaign=null){setTitle(campaign?.pageTitle||'Registro Tanner');await getPublicContext();pintaPortada(campaign);show(registrationForm(campaign));wirePhotoField();wirePhoneField('phone','MX');fechaNacimiento($('birthDate')).max=todayInput();wireCategoriaSugerida();montaEscuela($('school'),escuelas());const clase=ES_TANNERY?montaDias((category,birth_date)=>rpc('v2_public_class_times',{club_key:CLUB_KEY,category,birth_date})):null,pase=ES_TANNERY?montaPase():null;const source=$('source'),refWrap=$('referralWrap'),refInput=$('referralName');const toggleReferral=()=>{const on=source.value==='Recomendación';refWrap.classList.toggle('hidden',!on);refInput.required=on;if(!on)refInput.value='';};source.addEventListener('change',toggleReferral);toggleReferral();const recomienda=familiaAnterior?'':(new URLSearchParams(location.search).get('recomienda')||'').trim().slice(0,120);if(recomienda){source.value='Recomendación';toggleReferral();refInput.value=recomienda;}const toques=familiaAnterior?null:mideRegistro($('regForm'),{hayFoto:()=>Boolean(selectedPhotoFile||pendingPreparedPhoto)});$('regForm').addEventListener('submit',async e=>{e.preventDefault();toques?.intento();msg('');const btn=$('regSubmit');btn.disabled=true;const {missing,first}=collectMissingRequired(e.target);if(!selectedPhotoFile&&!pendingPreparedPhoto){missing.push('Foto del jugador');markInvalid($('photoPreview'));}if(clase?.falta())missing.push('Día de tu primera clase');const vehiculo=pase?.falta()||[];vehiculo.forEach(([t,el])=>{missing.push(t);markInvalid(el);});if(missing.length){msg(missingMessage(missing));focusMissing(first||(clase?.falta()?clase.caja:vehiculo[0]?.[1]||$('photoPreview')));btn.disabled=false;return;}if(pase?.valor()&&!placaVale(pase.valor().plate)){markInvalid(pase.campo);msg('Revisa las placas: escríbelas completas.');focusMissing(pase.campo);btn.disabled=false;return;}try{const phone=requirePhone('phone');const registrationType=$('registrationType').value;if(!registrationType)throw new Error('Indica si es jugador o portero.');if(!pendingPreparedPhoto){btn.textContent='Preparando foto…';pendingPreparedPhoto=await preparePhoto(selectedPhotoFile);}const firstNameVal=$('firstName').value.trim();const lastNameVal=$('lastName').value.trim();const categoryVal=$('category').value||'';if(!pendingProspectId){btn.textContent='Guardando registro…';const regResult=await rpc('v2_public_register_enhanced',{club_key:CLUB_KEY,first_name:firstNameVal,last_name:lastNameVal,birth_date:$('birthDate').value,phone,email:$('email').value.trim()||null,guardian_name:$('guardian').value.trim(),category_interest:categoryVal||null,source_campaign:campaign?.code||'registro_general_2026',source_channel:$('source').value,registration_type:registrationType,purpose:$('purpose').value,dominant_foot:$('dominantFoot').value,school_name:$('school').value.trim(),referral_name:$('referralName').value.trim()||null,public_message:$('publicMessage').value.trim()||null,privacy_notice_version:PRIVACY_NOTICE_VERSION,data_consent:$('regDataConsent').checked,image_consent:$('regImageConsent').checked,sex:$('sex').value||null});pendingProspectId=(regResult&&typeof regResult==='object')?regResult.id:regResult;pendingProspectFolio=(regResult&&typeof regResult==='object')?regResult.folio:null;}if(!pendingUploadedPath){btn.textContent='Subiendo foto…';const ctx=await getPublicContext();pendingUploadedPath=`organizations/${ctx.organizationId}/prospects/${pendingProspectId}/profile.${pendingPreparedPhoto.ext}`;const {error}=await supabase.storage.from(PHOTO_BUCKET).upload(pendingUploadedPath,pendingPreparedPhoto.blob,{contentType:pendingPreparedPhoto.mime,cacheControl: UPLOAD_CACHE_CONTROL,upsert:false});if(error){pendingUploadedPath=null;throw error;}
      // La miniatura va aparte y NUNCA tumba el registro: si falla, el Tanner
      // queda con foto y sin miniatura, que es como quedaban todos antes.
      if(pendingPreparedPhoto.thumb&&!pendingUploadedThumb){const ctx2=await getPublicContext();const ruta=`organizations/${ctx2.organizationId}/prospects/${pendingProspectId}/profile-thumb.${pendingPreparedPhoto.thumb.ext}`;try{const {error:errThumb}=await supabase.storage.from(PHOTO_BUCKET).upload(ruta,pendingPreparedPhoto.thumb.blob,{contentType:pendingPreparedPhoto.thumb.mime,cacheControl: UPLOAD_CACHE_CONTROL,upsert:false});if(!errThumb)pendingUploadedThumb=ruta;}catch(e){}}}btn.textContent='Finalizando…';await rpc('v2_public_attach_prospect_photo',{club_key:CLUB_KEY,prospect_id:pendingProspectId,photo_path:pendingUploadedPath,photo_thumb_path:pendingUploadedThumb});toques?.termino();const cardData={firstName:firstNameVal,lastName:lastNameVal,category:categoryVal,folio:pendingProspectFolio,dateStr:shortDateUpper(),photoUrl:photoPreviewUrl,birthDate:$('birthDate').value||null,dominantFoot:$('dominantFoot').value||null,school:$('school').value.trim()||null,imageConsent:$('regImageConsent').checked===true,registrationType,purpose:$('purpose').value,guardian:$('guardian').value.trim(),phone,prospectId:pendingProspectId,firstClassOn:clase?.valor()||null,firstClassTime:clase?.valor()?clase.hora():null};
      // Si esto falla, el registro ya quedó y el día va escrito en el WhatsApp.
      await rpc('v2_public_ficha',{club_key:CLUB_KEY,prospect_id:pendingProspectId,first_class_on:cardData.firstClassOn}).catch(()=>{});
      // El pase de estacionamiento tampoco tumba el registro.
      if(pase?.valor())cardData.pase=await rpc('v2_public_pase_muestra',{club_key:CLUB_KEY,prospect_id:pendingProspectId,...pase.valor()}).catch(()=>null)||{estado:'error'};pendingProspectId=null;pendingProspectFolio=null;pendingPreparedPhoto=null;pendingUploadedPath=null;pendingUploadedThumb=null;familiaAnterior={campaign,guardian:$('guardian').value.trim(),phone:$('phone').value,phoneCountry:phoneStates.get('phone')?.country||'MX',email:$('email').value.trim(),school:$('school').value.trim(),source:$('source').value,referral:$('referralName').value.trim(),lastName:lastNameVal,vehiculo:pase?.elegido()};await showRegistrationSuccess(cardData);}catch(err){toques?.fallo();const hasPending=Boolean(pendingProspectId);msg(hasPending?`Tus datos ya quedaron guardados. Falta completar la foto: ${err.message||'intenta nuevamente.'}`:(err.message||'No se pudo enviar el registro.'));btn.disabled=false;btn.textContent=hasPending?'Reintentar foto':'Enviar registro';}});}

async function renderPedido(){setTitle('Pedido Tanner');const products=await rpc('v2_public_products',{club_key:CLUB_KEY});const options=(products||[]).map(p=>`<option value="${p.id}">${p.name} · ${money.format(Number(p.price||0))}</option>`).join('');show(`<div class="eyebrow">TIENDA TANNER</div><h2>Levanta tu pedido</h2><p class="muted">Selecciona el producto y deja tus datos. Administración te contactará para confirmar pago, talla y entrega.</p><form id="orderForm" class="form-grid"><label>Nombre del jugador / cliente<input id="customerName" minlength="2" maxlength="120" required></label>${phoneField('customerPhone','Teléfono (WhatsApp)')}<label>Correo<input id="customerEmail" type="email" maxlength="254"></label><label>Producto<select id="product" required><option value="">Selecciona un producto</option>${options}</select></label><label>Cantidad<input id="qty" type="number" min="1" max="99" value="1" required></label><label>Talla / detalle<input id="notes" maxlength="300" placeholder="Ej. talla 10"></label>${privacyBlock('order')}<div id="formMessage" class="message hidden span-2"></div><button class="primary span-2" type="submit">Confirmar pedido</button></form>`);wirePhoneField('customerPhone','MX');$('orderForm').addEventListener('submit',async e=>{e.preventDefault();msg('');const btn=e.submitter;btn.disabled=true;const {missing,first}=collectMissingRequired(e.target);if(missing.length){msg(missingMessage(missing));focusMissing(first);btn.disabled=false;return;}try{const customerPhone=requirePhone('customerPhone');const at=acceptedAt();const result=await rpc('v2_public_order_enhanced',{club_key:CLUB_KEY,customer_name:$('customerName').value.trim(),customer_phone:customerPhone,customer_email:$('customerEmail').value.trim()||null,items:[{product_id:$('product').value,quantity:Number($('qty').value||1)}],notes:$('notes').value.trim()||null,consent:{dataAccepted:$('orderDataConsent').checked,privacyNoticeVersion:PRIVACY_NOTICE_VERSION,acceptedAt:at,source:'public-web'}});show(`<div class="success"><div class="success-mark"><span class="tos-icon tos-icon-check" aria-hidden="true"></span></div><h2>Pedido recibido</h2><p>Tu pedido fue registrado correctamente.</p>${result?.folio?`<div class="folio">${result.folio}</div>`:''}</div>`);}catch(err){msg(err.message||'No se pudo enviar el pedido.');btn.disabled=false;}});}

async function renderProgramas(){
  setTitle('Programas y Eventos');
  const directSlug=new URLSearchParams(location.search).get('program');
  const programs=await rpc('v2_public_programs',{club_key:CLUB_KEY,program_slug:directSlug||null});
  if(!programs?.length){show(`<div class="empty-state"><div class="eyebrow">PROGRAMAS</div><h2>Este registro no está disponible</h2><p class="muted">El evento pudo cerrar su registro o completar el cupo. Escríbenos para más información.</p></div>`);return;}
  if(directSlug&&programs.length===1){show(`<div id="programFormWrap"></div>`);renderProgramForm(programs[0].slug,programs[0]);return;}
  const cards=programs.map(p=>{const price=Number(p.fee)>0?money.format(Number(p.fee)):Number(p.feeWeekly)>0?`${money.format(Number(p.feeWeekly))} por semana`:'Gratuito';const meta=[p.startsOn?publicDate(p.startsOn):null,p.location,p.category].filter(Boolean).join(' · ');return `<article class="program-card public-program-card"><div class="eyebrow">${escapePublic(p.type||'Programa')}</div><h3>${escapePublic(p.name)}</h3>${meta?`<p class="program-public-meta">${escapePublic(meta)}</p>`:''}<p>${escapePublic(p.description||'')}</p><div class="program-public-facts"><strong>${escapePublic(price)}</strong>${p.ageMin!=null||p.ageMax!=null?`<small>Edades: ${p.ageMin??'—'} a ${p.ageMax??'—'} años</small>`:''}</div><button class="primary enroll" data-slug="${escapePublic(p.slug)}">Inscribirme</button></article>`;}).join('');
  show(`<div class="eyebrow">PROGRAMAS Y EVENTOS</div><h2>Inscripciones abiertas</h2><p class="muted">Elige la actividad y registra al participante. Recibirás confirmación de ${escapePublic(CLUB())}.</p><div class="programs">${cards}</div><div id="programFormWrap"></div>`);
  document.querySelectorAll('.enroll').forEach(btn=>btn.addEventListener('click',()=>renderProgramForm(btn.dataset.slug,programs.find(p=>p.slug===btn.dataset.slug))));
}

function renderProgramForm(slug,p){
  const photoRequired=/visor/i.test(p?.type||'');
  const sportsFields=photoRequired?`<div class="form-section span-2"><b>Perfil deportivo</b><span>Información para preparar la evaluación.</span></div><label>Posición principal *<input id="pfPosition" maxlength="80" required placeholder="Portero, defensa, medio, delantero"></label><label>Pierna dominante *<select id="pfDominantFoot" required><option value="">Selecciona</option><option>Derecha</option><option>Izquierda</option><option>Ambas</option></select></label><label>Equipo o academia actual<input id="pfCurrentTeam" maxlength="160"></label><label>Experiencia previa<input id="pfExperience" maxlength="300" placeholder="Clubes, ligas o años jugando"></label>`:`<input id="pfPosition" type="hidden"><input id="pfDominantFoot" type="hidden"><input id="pfCurrentTeam" type="hidden"><input id="pfExperience" type="hidden">`;
  const fee=Number(p?.fee)>0?money.format(Number(p.fee)):Number(p?.feeWeekly)>0?`${money.format(Number(p.feeWeekly))} por semana`:'Actividad gratuita';
  $('programFormWrap').innerHTML=`<div class="subcard program-registration"><div class="program-registration-head"><div><div class="eyebrow">${escapePublic(p?.type||'PROGRAMA')}</div><h2>${escapePublic(p?.name||'Programa')}</h2><p>${escapePublic([p?.startsOn?publicDate(p.startsOn):null,p?.location,p?.category].filter(Boolean).join(' · '))}</p></div><strong>${escapePublic(fee)}</strong></div>${p?.description?`<p class="muted">${escapePublic(p.description)}</p>`:''}<form id="programForm" class="form-grid registration-form">${photoRequired?photoField():''}<div class="form-section span-2"><b>Datos del participante</b><span>Usaremos esta información para identificarlo y organizar el evento.</span></div><label>Nombre *<input id="pfFirst" autocomplete="given-name" minlength="2" maxlength="80" required></label><label>Apellidos *<input id="pfLast" autocomplete="family-name" maxlength="100" required></label><label>Fecha de nacimiento *<input id="pfBirth" type="date" required></label><label>Lugar de residencia *<input id="pfResidence" maxlength="160" placeholder="León, Guanajuato" required></label>${sportsFields}<div class="form-section span-2"><b>Tutor y contacto</b><span>La persona responsable recibirá el seguimiento.</span></div><label>Nombre del padre/madre/tutor *<input id="pfGuardian" autocomplete="name" minlength="2" maxlength="120" required></label>${phoneField('pfPhone','Teléfono (WhatsApp)')}<label>Correo<input id="pfEmail" type="email" maxlength="254"></label><label>¿Cómo se enteraron? *<select id="pfSource" required><option value="">Elige una opción</option><option>Redes sociales</option><option>Recomendación</option><option>Escuela</option><option>Evento</option><option>Volante / QR</option><option>Otro</option></select></label><div class="form-section span-2"><b>Emergencia y salud</b><span>Información esencial para cuidar al participante.</span></div><label>Contacto de emergencia *<input id="pfEmergencyContact" maxlength="120" required></label>${phoneField('pfEmergencyPhone','Teléfono de emergencia')}<label>Relación con el participante *<input id="pfEmergencyRelation" maxlength="80" placeholder="Abuela, tío, vecino" required></label><label class="span-2">Alergias, condición médica o medicamento<textarea id="pfMedicalSummary" rows="3" maxlength="700" placeholder="Escribe “Ninguna” si no aplica" required></textarea></label><div class="privacy-box span-2"><label class="check consent-line"><input id="pfParticipation" type="checkbox" required><span>Autorizo la participación del menor en esta actividad. <b>*</b></span></label><label class="check consent-line"><input id="pfFitness" type="checkbox" required><span>Declaro que está en condiciones para realizar actividad física. <b>*</b></span></label><label class="check consent-line"><input id="pfRules" type="checkbox" required><span>Acepto las indicaciones, horarios y dinámica del evento. <b>*</b></span></label></div>${privacyBlock('program',{imageConsent:true})}<div id="formMessage" class="message hidden span-2"></div><button id="programSubmit" class="primary span-2" type="submit">Enviar inscripción</button></form></div>`;
  selectedPhotoFile=null;pendingPreparedPhoto=null;pendingUploadedPath=null;if(photoRequired)wirePhotoField();wirePhoneField('pfPhone','MX');wirePhoneField('pfEmergencyPhone','MX');fechaNacimiento($('pfBirth')).max=todayInput();$('programFormWrap').scrollIntoView({behavior:'smooth',block:'start'});
  $('programForm').addEventListener('submit',async e=>{
    e.preventDefault();msg('');const btn=$('programSubmit');btn.disabled=true;
    const {missing,first}=collectMissingRequired(e.target);
    if(photoRequired&&!selectedPhotoFile){missing.push('Foto del participante');markInvalid($('photoPreview'));}
    if(missing.length){msg(missingMessage(missing));focusMissing(first||$('photoPreview'));btn.disabled=false;return;}
    try{
      const phone=requirePhone('pfPhone'),emergencyPhone=requirePhone('pfEmergencyPhone');const at=acceptedAt();let prepared=null;if(photoRequired){btn.textContent='Preparando foto…';prepared=await preparePhoto(selectedPhotoFile);}
      btn.textContent='Guardando inscripción…';const result=await rpc('v2_public_program_enroll_enhanced',{club_key:CLUB_KEY,program_slug:slug,first_name:$('pfFirst').value.trim(),last_name:$('pfLast').value.trim(),phone,email:$('pfEmail').value.trim()||null,birth_date:$('pfBirth').value,consent:{dataAccepted:$('programDataConsent').checked,imageAccepted:$('programImageConsent').checked,participationAccepted:$('pfParticipation').checked,fitnessAccepted:$('pfFitness').checked,rulesAccepted:$('pfRules').checked,privacyNoticeVersion:PRIVACY_NOTICE_VERSION,acceptedAt:at,source:'public-web'},metadata:{guardianName:$('pfGuardian').value.trim(),residence:$('pfResidence').value.trim(),position:$('pfPosition').value.trim()||null,dominantFoot:$('pfDominantFoot').value||null,currentTeam:$('pfCurrentTeam').value.trim()||null,experience:$('pfExperience').value.trim()||null,emergencyContact:$('pfEmergencyContact').value.trim(),emergencyPhone,emergencyRelation:$('pfEmergencyRelation').value.trim(),medicalSummary:$('pfMedicalSummary').value.trim(),sourceChannel:$('pfSource').value}});
      if(result?.photoRequired&&prepared){btn.textContent='Subiendo foto…';const context=await getPublicContext();const photoPath=`organizations/${context.organizationId}/programs/${result.programId}/${result.id}/profile.${prepared.ext}`;const {error}=await supabase.storage.from(PHOTO_BUCKET).upload(photoPath,prepared.blob,{contentType:prepared.mime,cacheControl: UPLOAD_CACHE_CONTROL,upsert:false});if(error)throw error;btn.textContent='Finalizando…';await rpc('v2_public_attach_program_photo',{club_key:CLUB_KEY,enrollment_id:result.id,photo_path:photoPath});}
      const wait=result?.status==='waitlisted';show(`<div class="success"><div class="success-mark"><span class="tos-icon tos-icon-check" aria-hidden="true"></span></div><h2>${wait?'Registro en lista de espera':'Inscripción recibida'}</h2><p>${wait?`El cupo está completo. ${escapePublic(CLUB())} te contactará si se libera un lugar.`:`Tus datos quedaron vinculados al evento. ${escapePublic(CLUB())} te contactará por WhatsApp para confirmar los siguientes pasos.`}</p><div class="folio">${escapePublic(result?.program||p?.name||'Tannery City')}</div></div>`);
    }catch(err){msg(err.message||'No se pudo enviar la inscripción.');btn.disabled=false;btn.textContent='Enviar inscripción';}
  });
}

async function renderAcademias(){
  setTitle(`Academias ${CLUB()}`);
  const slug=new URLSearchParams(location.search).get('academia');
  if(!slug){show(`<div class="empty-state"><div class="eyebrow">ACADEMIAS</div><h2>Falta el enlace de la academia</h2><p class="muted">Pide a ${escapePublic(CLUB())} el link directo de la academia a la que te quieres inscribir.</p></div>`);return;}
  let academy;
  try{academy=await rpc('v2_public_academy_info',{club_key:CLUB_KEY,slug});}
  catch{show(`<div class="empty-state"><div class="eyebrow">ACADEMIAS</div><h2>Este registro no está disponible</h2><p class="muted">La academia pudo cerrar su inscripción o el link ya no es válido. Escríbenos para más información.</p></div>`);return;}
  const fee=Number(academy.monthlyFee)>0?`${money.format(Number(academy.monthlyFee))} / mes`:'Cuota por confirmar';
  const meta=[academy.location,academy.availableSpots!=null?`${academy.availableSpots} lugares disponibles`:null].filter(Boolean).join(' · ');
  show(`<div class="subcard program-registration"><div class="program-registration-head"><div><div class="eyebrow">ACADEMIA</div><h2>${escapePublic(academy.name)}</h2>${meta?`<p>${escapePublic(meta)}</p>`:''}</div><strong>${escapePublic(fee)}</strong></div>${academy.description?`<p class="muted">${escapePublic(academy.description)}</p>`:''}<form id="academiaForm" class="form-grid registration-form"><div class="form-section span-2"><b>Datos del jugador</b><span>Usaremos esta información para identificarlo e inscribirlo en la academia.</span></div><label>Nombre *<input id="afFirst" autocomplete="given-name" minlength="2" maxlength="80" required></label><label>Apellidos *<input id="afLast" autocomplete="family-name" minlength="2" maxlength="100" required></label><label>Fecha de nacimiento *<input id="afBirth" type="date" required></label><label>Escuela *<input id="afSchool" minlength="2" maxlength="160" required></label><label>Pierna dominante *<select id="afDominantFoot" required><option value="">Selecciona</option><option value="right">Derecha</option><option value="left">Izquierda</option><option value="both">Ambas</option></select></label><div class="form-section span-2"><b>Tutor y contacto</b><span>La persona responsable recibirá el seguimiento y la información de cobro.</span></div><label>Nombre del padre/madre/tutor *<input id="afGuardian" autocomplete="name" minlength="2" maxlength="120" required></label>${phoneField('afPhone','Teléfono (WhatsApp)')}<label>Correo<input id="afEmail" type="email" maxlength="254"></label><label class="span-2">¿Cómo se enteraron? *<select id="afSource" required><option value="">Elige una opción</option><option>Redes sociales</option><option>Recomendación</option><option>Escuela</option><option>Evento</option><option>Volante / QR</option><option>Otro</option></select></label><label id="afReferralWrap" class="hidden span-2">¿Quién te recomendó? *<input id="afReferralName" maxlength="120"></label>${privacyBlock('afreg',{imageConsent:true})}<div id="formMessage" class="message hidden span-2"></div><button id="afSubmit" class="primary span-2" type="submit">Enviar inscripción</button></form></div>`);
  wirePhoneField('afPhone','MX');fechaNacimiento($('afBirth')).max=todayInput();montaEscuela($('afSchool'),escuelas());
  const source=$('afSource'),refWrap=$('afReferralWrap'),refInput=$('afReferralName');
  const toggleReferral=()=>{const on=source.value==='Recomendación';refWrap.classList.toggle('hidden',!on);refInput.required=on;if(!on)refInput.value='';};
  source.addEventListener('change',toggleReferral);toggleReferral();
  $('academiaForm').addEventListener('submit',async e=>{
    e.preventDefault();msg('');const btn=$('afSubmit');btn.disabled=true;
    const {missing,first}=collectMissingRequired(e.target);
    if(missing.length){msg(missingMessage(missing));focusMissing(first);btn.disabled=false;return;}
    try{
      const phone=requirePhone('afPhone');btn.textContent='Enviando…';
      const result=await rpc('v2_public_register_enhanced',{club_key:CLUB_KEY,first_name:$('afFirst').value.trim(),last_name:$('afLast').value.trim(),birth_date:$('afBirth').value,phone,email:$('afEmail').value.trim()||null,guardian_name:$('afGuardian').value.trim(),category_interest:academy.name,source_campaign:`academia:${slug}`,source_channel:$('afSource').value,registration_type:'general',purpose:'Inscripción a la academia',dominant_foot:$('afDominantFoot').value,school_name:$('afSchool').value.trim(),referral_name:$('afReferralName').value.trim()||null,public_message:null,privacy_notice_version:PRIVACY_NOTICE_VERSION,data_consent:$('afregDataConsent').checked,image_consent:$('afregImageConsent').checked});
      show(`<div class="success"><div class="success-mark"><span class="tos-icon tos-icon-check" aria-hidden="true"></span></div><h2>Inscripción recibida</h2><p>${escapePublic(CLUB())} te contactará por WhatsApp para confirmar tu lugar en <b>${escapePublic(academy.name)}</b> y los detalles de cobro.</p>${result?.folio?`<div class="folio">${escapePublic(result.folio)}</div>`:''}</div>`);
    }catch(err){msg(err.message||'No se pudo enviar la inscripción.');btn.disabled=false;btn.textContent='Enviar inscripción';}
  });
}

// Primero el club: su nombre va en el encabezado y en cada mensaje. Si la liga
// trae un club que no existe, se dice aquí y no se registra a nadie en otro.
async function pintaClub(){
  const ctx=await getPublicContext();
  clubNombre=String(ctx?.brand||ctx?.organizationName||'').trim();
  clubOficial=String(ctx?.organizationName||clubNombre).trim();
  aplicaMarcaPublica(ctx)||instalaVocabulario(ctx?.playerNoun);
  document.querySelectorAll('.brand .eyebrow').forEach(el=>{el.textContent=String(ctx?.organizationName||clubNombre).toUpperCase();});
}
let clubListo=true;
try{await pintaClub();}catch(err){clubListo=false;show(`<div class="empty-state"><h2>No encontramos este club</h2><p class="muted">Revisa la liga que te compartieron o pídela de nuevo al club.</p></div>`);}
// Las ligas propias (Centro Tanner, privacidad) se llevan el club.
new MutationObserver(()=>propagaClub()).observe(document.body,{childList:true,subtree:true});propagaClub();
if(clubListo)try{if(path==='/registro'||registrationCampaigns[path])await renderRegistro(registrationCampaigns[path]||null);else if(path==='/pedido')await renderPedido();else if(path==='/programas')await renderProgramas();else if(path==='/academias')await renderAcademias();else show('<div class="empty-state"><h2>Ruta no disponible</h2></div>');}catch(err){show(`<div class="empty-state"><h2>No pudimos cargar esta página</h2><p class="muted">${err.message||'Intenta nuevamente.'}</p></div>`);}
