/* LA TIENDA TANNER: EL LINK QUE SE PEGA EN WHATSAPP.
 *
 * Quien abre esto no tiene cuenta ni sesión: le llegó un link. Es la vitrina
 * del club frente a alguien que muchas veces ni lo conoce.
 *
 * COMO ES (Presidencia, 09/10/2026: "entrar y ver literal una tienda en línea")
 *
 *   #/            La tienda (PLP): categorías arriba —Kits, Jerseys, Shorts,
 *                 Pants, Chamarras, Calcetas y las que el club dé de alta—
 *                 y tarjetas grandes con foto y precio.
 *   #/c/<clave>   Una sola categoría.
 *   #/p/<id>      La ficha de una pieza (PDP): foto grande, tallas en botones
 *                 (Niño / Adulto), nombre y número si es jersey, cantidad y
 *                 "Agregar al pedido" fijo abajo.
 *   #/k/<id>      La ficha de un kit: Niño o Adulto, lo que incluye con la
 *                 talla de cada pieza, nombre y número.
 *   #/pedido      Confirmar: los renglones, los datos y el consentimiento.
 *
 * Todo lo que se agrega va a UN carrito y sale en UN folio
 * (v2_public_cart_order, d3). Las reglas de cada línea —talla obligatoria, kit
 * completo, número de 1 a 3 dígitos— son las de /v2/tienda.js, las mismas del
 * portal de familias y del mostrador.
 *
 * LAS FOTOS
 *
 * Viven en el bucket privado. Desde e3, las de productos activos del
 * catálogo (y sólo ésas) se pueden firmar sin sesión. Las tarjetas piden la
 * miniatura y la ficha la foto completa, por el caché compartido
 * (/v2/photo-cache.js): una familia que vuelve no las baja otra vez. Un
 * producto sin foto sale con el escudo del club, no con un recuadro gris.
 */
import { SUPABASE_LLAVE, SUPABASE_URL } from '../v2/config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { llaveDeLiga, propagaClub } from '/v2/club-publico.js';
import { instalaVocabulario } from '/v2/vocabulario.js';
import { aplicaMarcaPublica } from '/v2/marca-publica.js';
import { AsYouType, getCountries, getCountryCallingCode, parsePhoneNumberFromString }
  from '/vendor/libphonenumber-js.mjs';
import { conPais, cuantosFaltan } from '/v2/telefono.js';
import { textoHasta, recargoDe, recargoPersDe, extraEstampadoKit, jerseysDeKit, llevaEstampado, llevaManga as tieneManga, precioDeProducto, precioDeEtiqueta, precioNinoDe, sugerenciasDeKit, textoSugerencia, quitaUnaPieza, preparaLinea, preparaKit, tiersDeKit, ranurasDeKit, ranuraElegida, nombreCorto, precioDeKit, aceptaPersonalizacion, llevaManga,
         tallasDe, tallaUnica, agregaAlCarrito, quitaDelCarrito, totalDelCarrito, piezasDelCarrito,
         admiteVariasTallas, preparaLineasPorTalla, cambiaCantidadDeTalla, ahorroDeKit }
  from '/v2/tienda.js';
import { esc, dinero as money, normalizaOfertaPublica } from '/v2/vitrina.js';
import { getSignedPhotoUrls } from '/v2/photo-cache.js';
import { mockupJersey, coloresDePlayera } from '/v2/jersey-mockup.js';
import { datosDePago, mensajeComprobante, ligaWhatsApp } from '/v2/pedido-mensajes.js';
import { rastreoHtml, avanceDePedido, piezaTexto, PASOS_PEDIDO } from '/v2/rastreo-tano.js';
import { lineasDeRecibo, reciboDe, guardaRecibo, buscaRecibo, leeRecibos, llaveRecibos, fechaCorta, textoParaMi, dibujaRecibo, primerNombre } from '/pedido/recibo.js';
import { tablasPara, CONSEJO_TALLA, MEDIDAS_CONFIRMADAS } from '/v2/guia-tallas.js';
import { bannersParaTienda, destinoDe, CADA_MS } from '/pedido/banners.js';
import { columnasDelMenu, destacadoDelMenu } from '/pedido/megamenu.js';
import { vacios, hayFiltros, opcionesDeFiltros, aplicaFiltros, chipsDe, quitaFiltro, ajustaRango } from '/pedido/filtros.js';
import { rutaDeLiga, ligaDe } from '/pedido/ligas.js';
import { mideTienda } from '/v2/toques-publicos.js';
import { iniciaMedicion, mide as mideAnuncios, hayIds, cambiaConsentimiento, aqui as medibleAqui } from '/v2/medicion.js';
import { serializaCarrito, restauraCarrito, cambiaCantidadEnCarrito, cambiaCantidad, alternaGuardado, guardadosVivos } from '/pedido/carrito.js';
import { textoLoUsan } from '/v2/prueba-social.js';
import { normalizaCodigo, codigoValido, descuentoDeCodigo, textoAplicado, ligaDeCompra } from '/v2/codigos.js';
import { seccionesDeTienda, fotosPorFirmar, fotosDeKit, precioDeTarjeta, gruposDeTallas, etiquetaDe, categoriaDe, sugerenciasAntesDePagar, relacionadosDe }
  from '/pedido/catalogo.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE);
// De qué club es esta tienda: ?club=<slug>; sin él, Tannery (v2/club-publico.js).
const CLUB_KEY = llaveDeLiga();
// Dos conteos: el de anuncios (con permiso) y el propio, anónimo (h177).
const toques = mideTienda(), mide = (evento, datos) => { mideAnuncios(evento, datos); toques(evento, datos); };
let clubNombre = '';
/* Un solo nombre (11/11/2026): "Tienda oficial <club>" en el título, el
   encabezado, el recibo y la tienda interna. */
const nombreTienda = () => clubNombre ? `Tienda oficial ${clubNombre}` : 'Tienda oficial';
/* Compra con tu cuenta (11/11/2026). Si la familia ya entró a su portal en
   este teléfono, la tienda la reconoce: su Tanner, su categoría, su número y
   sus datos de contacto ya van cargados. Sólo lee lo suyo (v2_portal_home);
   sin sesión, o si la cuenta no es de familia, la tienda sigue como siempre. */
let familia = null, miTanner = 0;
async function cargaFamilia() {
  try {
    const { data } = await supabase.auth.getSession(); if (!data?.session) return;
    const h = await rpc('v2_portal_home');
    const players = (h?.players || []).map(p => ({ nombre: [p.first_name, p.last_name].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(),
      primer: String(p.first_name || '').trim().split(/\s+/)[0] || '', categoria: String(p.category || '').trim(), numero: String(p.jersey_number || '').trim() })).filter(p => p.nombre);
    if (!players.length) return;
    familia = { tutor: { name: String(h?.guardian?.name || '').trim(), phone: String(h?.guardian?.phone || '').replace(/\D/g, '').slice(-10), email: String(h?.guardian?.email || '').trim() }, players };
  } catch { familia = null; }
}
function holaFamiliaHtml() {
  if (!familia) return '';
  const quien = familia.tutor.name.split(/\s+/)[0], nombres = familia.players.map(p => p.primer).join(' y ');
  return `<div class="st-hola"><img src="/brand/crest-navy.png" alt="" width="34" height="34"><span><strong>Hola${quien ? `, ${esc(quien)}` : ''}</strong><small>Compras para ${esc(nombres)}: tus datos ya van cargados.</small></span></div>`;
}
function persMiosHtml() {
  if (!familia) return '';
  const con = familia.players.filter(p => p.primer);
  if (!con.length) return '';
  return `<div class="st-pers-mios">${con.map(p => `<button type="button" data-usa-pers data-n="${esc(p.primer.toUpperCase())}" data-num="${esc(p.numero)}">Usar ${esc(p.primer.toUpperCase())}${p.numero ? ` #${esc(p.numero)}` : ''}</button>`).join('')}</div>`;
}
function prellenaFamilia() {
  if (!familia || !$('orderForm')) return;
  const t = familia.tutor;
  if (t.name && !$('customerName').value) $('customerName').value = t.name;
  if (t.phone && !$('customerPhone').value) $('customerPhone').value = t.phone;
  if (t.email && !$('customerEmail').value) $('customerEmail').value = t.email;
  const box = $('stMisTanners'); if (!box) return;
  const pon = i => {
    miTanner = i; const p = familia.players[i]; if (!p) return;
    $('tannerNombre').value = p.nombre; $('tannerCategoria').value = p.categoria;
    box.querySelectorAll('[data-mi-tanner]').forEach(b => { const on = Number(b.dataset.miTanner) === i; b.classList.toggle('activa', on); b.setAttribute('aria-checked', String(on)); });
  };
  box.onclick = e => { const b = e.target.closest('[data-mi-tanner]'); if (b) pon(Number(b.dataset.miTanner)); };
  if (paraQuien === 'tanner') pon(Math.min(miTanner, familia.players.length - 1));
}
const PRIVACY_NOTICE_VERSION = '2026-08-19-v1';
const $ = id => document.getElementById(id);
const regions = new Intl.DisplayNames(['es-MX', 'es'], { type: 'region' });

let catalogo = { products: [], bundles: [] };
let vitrina = { banners: [], franja: null }; // Banners y franja (h49)
let secciones = [];
let phoneCountry = 'MX';
// Lo que se lleva elegido en cada ficha: si se va y regresa, sigue ahí.
const eligiendo = {};      // productId -> {talla, cantidad, nombre, numero, motivo}
const eligiendoKit = {};   // kitId -> {tier, tallas:{}, nombre, numero, manga, motivo, falta, reemplaza}
let carrito = {};
/* Código de la tienda (26/10/2026, h46). Llega escrito o en la liga del
   embajador (?codigo=CURTIBROTHER) y se aplica al pagar. */
let codigo = null;          // lo que respondió v2_public_check_code (ok o con motivo)
let codigoEscrito = (() => {
  const enLiga = normalizaCodigo(new URLSearchParams(location.search).get('codigo'));
  try {
    if (enLiga) sessionStorage.setItem('tiendaCodigo', enLiga);
    return enLiga || sessionStorage.getItem('tiendaCodigo') || '';
  } catch { return enLiga; }
})();
// Cómo pagar, el WhatsApp del club y el tiempo de entrega. Si no carga, la
// tienda funciona igual: sólo faltan esos textos.
let pagoInfo = null;
/* Para qué Tanner es (29/10/2026). Presidencia: "¿cómo lo enlazamos al niño
   para saber si ya compró sus uniformes... si no, le voy a andar cobrando
   doble?". Obligatorio, con la salida "No es para un Tanner" (abuelos,
   aficionados). Se escribe con nombre y apellido, aunque sea nuevo o no tenga
   cuenta: el club lo liga con eso (h52). */
let paraQuien = 'tanner';
// Colores del club para la vista previa de la playera; si no llegan, los de siempre.
let coloresClub = {};
// Fotos ya firmadas en esta visita: ruta -> url.
const fotos = new Map();

async function rpc(n, p = {}) { const { data, error } = await supabase.rpc(n, p); if (error) throw error; return data; }
const acceptedAt = () => new Date().toISOString();

/* ---------- Teléfono ---------- */
function countryName(c) { try { return regions.of(c) || c } catch { return c } }
function countries() {
  return getCountries().map(code => ({ code, name: countryName(code), dial: `+${getCountryCallingCode(code)}` }))
    .sort((a, b) => {
      const pr = ['MX', 'US', 'AR'], aa = pr.indexOf(a.code), bb = pr.indexOf(b.code);
      if (aa >= 0 || bb >= 0) { if (aa < 0) return 1; if (bb < 0) return -1; return aa - bb; }
      return a.name.localeCompare(b.name, 'es-MX');
    });
}
function phoneMarkup() {
  return `<div class="phone-widget span-2"><div class="phone-label">Teléfono (WhatsApp) *</div>
    <div class="phone-control"><button id="countryBtn" class="country-trigger" type="button"></button>
    <input id="customerPhone" inputmode="tel" autocomplete="tel" required maxlength="28"></div>
    <div id="countryPicker" class="country-picker hidden"><div class="country-search-wrap">
    <input id="countrySearch" type="search" placeholder="Busca tu país" autocomplete="off"></div>
    <div id="countryList" class="country-list"></div></div>
    <div id="phoneHint" class="phone-hint"></div></div>`;
}
function renderCountryButton() {
  // Aquí salía "MX MX +52": una función flag() devolvía el código en mayúsculas
  // en lugar de una bandera, y al lado ya iba el código otra vez. Se queda el
  // código una sola vez, que es lo que de verdad identifica al país.
  $('countryBtn').innerHTML = `<b>${phoneCountry}</b><span>+${getCountryCallingCode(phoneCountry)}</span>`
    + `<i class="tos-icon tos-icon-chevron" aria-hidden="true"></i>`;
  $('customerPhone').placeholder = phoneCountry === 'MX' ? '477 123 4567' : 'Número local';
  $('phoneHint').textContent = `${countryName(phoneCountry)} · +${getCountryCallingCode(phoneCountry)}`;
  $('phoneHint').className = 'phone-hint';
}
function renderCountries(q = '') {
  const s = q.trim().toLocaleLowerCase('es-MX'), box = $('countryList');
  box.innerHTML = '';
  countries().filter(c => !s || `${c.name} ${c.code} ${c.dial}`.toLocaleLowerCase('es-MX').includes(s))
    .forEach(c => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'country-option';
      b.innerHTML = `<b>${esc(c.code)}</b><span class="country-name">${esc(c.name)}</span><span>${esc(c.dial)}</span>`;
      b.onclick = () => { phoneCountry = c.code; $('countryPicker').classList.add('hidden'); renderCountryButton(); };
      box.appendChild(b);
    });
}
function wirePhone() {
  renderCountryButton(); renderCountries();
  $('countryBtn').onclick = e => { e.stopPropagation(); $('countryPicker').classList.toggle('hidden'); $('countrySearch').value = ''; renderCountries(); };
  $('countrySearch').oninput = e => renderCountries(e.target.value);
  $('countryPicker').onclick = e => e.stopPropagation();
  let digitos = $('customerPhone').value.replace(/\D/g, '').length;
  $('customerPhone').oninput = e => {
    const r = conPais(e.target.value, phoneCountry, digitos, { AsYouType, parsePhoneNumberFromString });
    e.target.value = r.valor; digitos = r.valor.replace(/\D/g, '').length;
    if (r.pais !== phoneCountry) { phoneCountry = r.pais; renderCountryButton(); }
  };
  document.addEventListener('click', () => $('countryPicker')?.classList.add('hidden'));
}
function validatePhone(throwOnError = true) {
  const raw = $('customerPhone').value.trim(), parsed = parsePhoneNumberFromString(raw, phoneCountry), hint = $('phoneHint');
  if (!parsed?.isValid()) {
    hint.textContent = cuantosFaltan(raw, phoneCountry) || `Número inválido para ${countryName(phoneCountry)}.`;
    hint.className = 'phone-hint bad';
    if (throwOnError) throw new Error('Escribe un teléfono válido.');
    return null;
  }
  hint.textContent = parsed.formatInternational(); hint.className = 'phone-hint';
  return parsed.number;
}

/* ---------- Fotos ----------
 * La imagen se pinta encima del escudo del club: mientras carga (o si no hay
 * foto) se ve el escudo, nunca un hueco. */
function medio(ruta, bucket, alt, clase = '') {
  return `<div class="st-media${clase ? ` ${clase}` : ''}${ruta ? '' : ' vacia'}">`
    + (ruta ? imagen(ruta, bucket, alt) : '') + '</div>';
}
function imagen(ruta, bucket, alt) {
  const url = fotos.get(ruta);
  return `<img data-ruta="${esc(ruta)}" data-bucket="${esc(bucket || 'tanneros-private')}" alt="${esc(alt || '')}" decoding="async"${url ? ` src="${esc(url)}" class="lista"` : ''}>`;
}
function medioProducto(p, completa = false) {
  const ruta = completa ? (p.photoPath || p.photoThumbPath) : (p.photoThumbPath || p.photoPath);
  return medio(ruta, p.photoBucket, p.name);
}
/* Varias fotos (14/10/2026): en la ficha se deslizan como en el App Store,
   con puntitos abajo. Con una sola foto se ve igual que siempre. */
function fotoMini(p) { return medio(p.photoThumbPath || p.photoPath, p.photoBucket, p.name, 'st-ag-foto'); }
function fotosDeProducto(p) {
  const l = Array.isArray(p.photos) ? p.photos.filter(f => f && f.path) : [];
  return l.length ? l : (p.photoPath || p.photoThumbPath ? [{ path: p.photoPath || p.photoThumbPath, thumbPath: p.photoThumbPath }] : []);
}
function galeria(p, actual = 0) {
  const l = fotosDeProducto(p);
  if (l.length < 2) return medioProducto(p, true);
  return `<div class="st-galeria" aria-roledescription="carrusel" aria-label="Fotos de ${esc(p.name)}">
    <div class="st-galeria-pista">${l.map((f, i) => `<div class="st-galeria-foto" aria-label="Foto ${i + 1} de ${l.length}">${medio(f.path, p.photoBucket, `${p.name}, foto ${i + 1}`)}</div>`).join('')}</div>
    <div class="st-puntos">${l.map((_, i) => `<button type="button" data-foto-i="${i}" aria-label="Ver foto ${i + 1}"${i === actual ? ' aria-current="true"' : ''}></button>`).join('')}</div></div>`;
}
// La ficha se repinta entera en cada toque: la galería recuerda en qué foto iba.
function cableaGaleria(e) {
  const g = $('content').querySelector('.st-galeria'); if (!g) return;
  const pista = g.querySelector('.st-galeria-pista'), puntos = [...g.querySelectorAll('[data-foto-i]')];
  const marca = i => puntos.forEach((b, k) => k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
  pista.scrollLeft = (e.foto || 0) * pista.clientWidth;
  pista.addEventListener('scroll', () => { const i = Math.round(pista.scrollLeft / Math.max(1, pista.clientWidth)); if (i !== e.foto) { e.foto = i; marca(i); } }, { passive: true });
  puntos.forEach((b, i) => b.addEventListener('click', ev => { ev.stopPropagation(); pista.scrollTo({ left: i * pista.clientWidth, behavior: 'smooth' }); }));
}
function medioKit(k, clase = '') {
  const f = fotosDeKit(k);
  if (!f.length) return medio(null, null, k.name, `kit ${clase}`.trim());
  return `<div class="st-media kit n${f.length} ${clase}">${f.map(x => imagen(x.ruta, x.bucket, x.nombre)).join('')}</div>`;
}
async function firmaFotos(raiz) {
  const pendientes = {};
  raiz.querySelectorAll('img[data-ruta]:not([src])').forEach(i => (pendientes[i.dataset.bucket] ||= new Set()).add(i.dataset.ruta));
  for (const [bucket, rutas] of Object.entries(pendientes)) {
    try {
      const mapa = await getSignedPhotoUrls(supabase, bucket, [...rutas]);
      for (const [r, u] of Object.entries(mapa || {})) fotos.set(r, u);
    } catch { /* sin foto se queda el escudo */ }
  }
  raiz.querySelectorAll('img[data-ruta]:not([src])').forEach(i => {
    const u = fotos.get(i.dataset.ruta);
    if (!u) { i.remove(); return; }
    i.addEventListener('load', () => i.classList.add('lista'), { once: true });
    i.addEventListener('error', () => i.remove(), { once: true });
    i.src = u;
  });
}

/* ---------- Carrito en la cabecera y abajo ---------- */
// El carrito y los guardados viven en el teléfono (27/10/2026): recargar o
// volver mañana no los borra. Si el navegador no deja guardar, la tienda
// funciona igual, sólo no recuerda.
const LLAVE_CARRITO = `tiendaCarrito:${CLUB_KEY}`, LLAVE_GUARDADOS = `tiendaGuardados:${CLUB_KEY}`;
const lee = k => { try { return localStorage.getItem(k); } catch { return null; } };
const escribe = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin memoria */ } };
let guardados = (() => { try { return JSON.parse(lee(LLAVE_GUARDADOS) || '[]'); } catch { return []; } })();
let piezasAntes = 0;
function actualizaCarrito() {
  const n = piezasDelCarrito(carrito), badge = $('stCarritoN');
  escribe(LLAVE_CARRITO, serializaCarrito(carrito));
  badge.hidden = !n; badge.textContent = String(n);
  // La bolsita brinca cuando entra algo: se ve a dónde se fue.
  if (n > piezasAntes) { $('stCarrito').classList.remove('brinca'); void $('stCarrito').offsetWidth; $('stCarrito').classList.add('brinca'); }
  piezasAntes = n;
  if ($('stMini')) pintaMini();
  $('stCarrito').setAttribute('aria-label', n ? `Tu pedido, ${n} ${n === 1 ? 'artículo' : 'artículos'}` : 'Tu pedido');
}
function pintaBarra(visible) {
  document.getElementById('carritoBar')?.remove();
  const n = piezasDelCarrito(carrito);
  if (!visible || !n) return;
  const bar = document.createElement('div');
  bar.id = 'carritoBar'; bar.className = 'carrito-bar';
  bar.innerHTML = `<span><strong>${money.format(totalDelCarrito(carrito))}</strong>`
    + `<small>${n} ${n === 1 ? 'artículo' : 'artículos'} en tu pedido</small></span>`
    + `<button type="button" id="verCarrito">Ver pedido</button>`;
  document.body.appendChild(bar);
  bar.querySelector('#verCarrito').addEventListener('click', () => abreMini());
}
let avisoTimer = 0;
/* "Va en tu pedido" (26/10/2026). Presidencia: "no me gusta como se ve
   cuando metes cosas al carrito". En vez de una barra negra encima de la
   foto, una tarjeta como en las tiendas grandes: qué se agregó (foto,
   detalle y precio) y los dos caminos claros: seguir o ver el pedido. Abajo
   en el celular, arriba a la derecha en compu. */
function agregado({ foto = '', titulo, detalle = '', precio = null, otro = false }) {
  if (irAPagar) { irAPagar = false; location.hash = '#/pedido'; return; }
  const el = $('stAviso');
  const n = piezasDelCarrito(carrito), total = totalDelCarrito(carrito);
  el.innerHTML = `<div class="st-ag" role="dialog" aria-label="Va en tu pedido">
    <div class="st-ag-cab"><span class="st-ag-ok" aria-hidden="true"><span class="tos-icon tos-icon-check"></span></span><b>Va en tu pedido</b>
      <button type="button" class="st-ag-x" data-ag-cierra aria-label="Cerrar">&times;</button></div>
    <div class="st-ag-item">${foto}<div class="st-ag-txt"><strong>${esc(titulo)}</strong>${detalle ? `<span>${esc(detalle)}</span>` : ''}</div>${precio != null ? `<b class="st-ag-precio">${money.format(precio)}</b>` : ''}</div>
    <div class="st-ag-acc">${otro ? '<button type="button" class="st-ag-sec" data-otro>Agregar otro</button>' : '<button type="button" class="st-ag-sec" data-ag-cierra>Seguir comprando</button>'}
      <a class="st-ag-ver" href="#/pedido">Ver pedido <small>${n} ${n === 1 ? 'artículo' : 'artículos'} · ${money.format(total)}</small></a></div></div>`;
  el.classList.add('tarjeta');
  el.hidden = false; el.classList.remove('sale'); void el.offsetWidth; el.classList.add('entra');
  firmaFotos(el);
  programaCierre(7000);
}
function programaCierre(ms) {
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => {
    const el = $('stAviso');
    if (el.matches(':hover') || el.contains(document.activeElement)) { programaCierre(2500); return; }
    el.classList.remove('entra'); el.classList.add('sale'); setTimeout(() => { el.hidden = true; }, 250);
  }, ms);
}
function aviso(texto, conAccion = false) {
  const el = $('stAviso');
  el.innerHTML = `<span>${esc(texto)}</span>${conAccion ? '<a href="#/pedido">Ver pedido</a>' : ''}`;
  el.classList.remove('tarjeta');
  el.hidden = false; el.classList.remove('sale'); void el.offsetWidth; el.classList.add('entra');
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { el.classList.remove('entra'); el.classList.add('sale'); setTimeout(() => { el.hidden = true; }, 250); }, 3200);
}

/* ---------- Lo que se dice en cada ficha ---------- */
function infoDeCompra() {
  const metodos = (pagoInfo?.methods || []).map(m => String(m).toLocaleLowerCase('es-MX'));
  const pago = metodos.length > 1 ? `${metodos.slice(0, -1).join(', ')} o ${metodos.at(-1)}` : (metodos[0] || 'transferencia');
  return `<ul class="st-info">
    ${pagoInfo?.delivery ? `<li><b>Entrega</b><span>En ${esc(pagoInfo.delivery)}. Se produce sobre pedido.</span></li>` : ''}
    <li><b>Pago</b><span>Por ${esc(pago)}. Al confirmar ves la CLABE y tu referencia para transferir.</span></li>
    <li><b>Confirmación</b><span>Te escribimos por WhatsApp para revisar tallas y entrega.</span></li></ul>`;
}
/* La ficha ordenada (27/10/2026). Presidencia, viendo la de adidas: "mira
   como viene acomodado, se ve chido". Arriba sólo lo que decide la compra
   (foto, precio, talla, nombre); lo demás en renglones que se abren:
   Descripción, Detalles, Tallas y medidas, Entrega y pago y Cuidados. Todo
   está, pero no estorba. */
const CUIDADOS_PRENDA = ['Lávala al revés, con agua fría.', 'Sin cloro ni suavizante: dañan la tela y el estampado.', 'No la planches sobre el nombre, el número ni el escudo.', 'Sécala a la sombra; nada de secadora.'];
const CUIDADOS_GORRA = ['Límpiala con un trapo húmedo y jabón neutro.', 'No la metas a la lavadora ni a la secadora.', 'Sécala al aire, con su forma, lejos del sol directo.'];
function renglon(titulo, cuerpo, abierto = false) {
  return cuerpo ? `<details class="st-renglon"${abierto ? ' open' : ''}><summary>${esc(titulo)}</summary><div class="st-renglon-cuerpo">${cuerpo}</div></details>` : '';
}
function tablasDeTallas(tallas) {
  const t = tablasPara(tallas);
  if (!t.hay) return '';
  const tabla = (titulo, filas, conEdad) => filas.length ? `<p class="st-renglon-sub">${titulo}</p><table class="st-guia-tabla"><thead><tr><th>Talla</th>${conEdad ? '<th>Edad</th>' : ''}<th>Pecho</th><th>Largo</th></tr></thead>
    <tbody>${filas.map(f => `<tr><td><b>${esc(f.talla)}</b></td>${conEdad ? `<td>${esc(f.edad)}</td>` : ''}<td>${f.pecho} cm</td><td>${f.largo} cm</td></tr>`).join('')}</tbody></table>` : '';
  return `<p>Con la prenda extendida: <b>pecho</b> de axila a axila y <b>largo</b> del hombro a la orilla.</p>${tabla('Niño', t.nino, true)}${tabla('Adulto', t.adulto, false)}
    <p class="st-guia-tip">${esc(CONSEJO_TALLA)}</p>${MEDIDAS_CONFIRMADAS ? '' : '<p class="st-guia-nota">Medidas aproximadas. Si tienes duda, escríbenos.</p>'}`;
}
const listaDe = items => `<ul class="st-renglon-lista">${items.map(x => `<li>${x}</li>`).join('')}</ul>`;
function renglonesDeFicha(item, { kit = false } = {}) {
  const cat = kit ? 'kit' : categoriaDe(item);
  const tallas = kit ? tallasDelKit(item) : tallasDe(item);
  const unica = !kit && tallaUnica(item);
  const lleva = kit || aceptaPersonalizacion(item);
  const detalles = [
    kit ? `${ranurasDeKit(item).length} piezas: ${ranurasDeKit(item).map(r => esc(r.nombre)).join(', ')}.` : null,
    unica ? `Talla única (${esc(unica)}): le queda a todos.` : tallas.length ? `Tallas: ${esc(tallas.join(', '))}.` : null,
    lleva ? `Lleva tu nombre y número en la espalda${recargoPersDe(item) ? ` (+${money.format(recargoPersDe(item))})` : ''}.` : null,
    (kit || llevaManga(item)) ? `Manga corta o larga${recargoDe(item) ? ` (larga +${money.format(recargoDe(item))})` : ''}.` : null,
    'Se produce sobre pedido, con el escudo oficial del club.',
    lleva ? 'Lo estampado es personal: no tiene cambio.' : null,
  ].filter(Boolean);
  const cuidados = cat === 'gorras' ? CUIDADOS_GORRA : ['accesorios', 'mascaras', 'calcomanias'].includes(cat) ? null : CUIDADOS_PRENDA;
  return `<section class="st-renglones" aria-label="Más sobre el producto">
    ${renglon('Descripción', item.description ? `<p>${esc(item.description)}</p>` : '', true)}
    ${renglon('Detalles', listaDe(detalles))}
    ${renglon('Tallas y medidas', tablasDeTallas(tallas))}
    ${renglon('Entrega y pago', infoDeCompra())}
    ${renglon('Cuidados', cuidados ? listaDe(cuidados.map(esc)) : '')}
  </section>`;
}
/* La vista previa del kit (14/10/2026): "si le pones manga larga, ver la manga
   larga de cada uno de los jerseys y del color que es". Una playera por jersey
   elegido, con su diseño y su manga; sin jersey elegido, la genérica. */
function mockupsDeKit(k, e) {
  const jerseys = ranurasDeKit(k).map(r0 => ranuraElegida(r0, e.elegidos))
    .filter(r => (!r.pool || r.elegido) && tieneManga(r.producto || { name: r.nombre }));
  if (!jerseys.length) return vistaPrevia(e, k.name);
  return `<div class="st-mockup-varios n${Math.min(jerseys.length, 4)}">${jerseys.map(r => {
    const nombre = r.producto?.name || r.nombre, manga = (e.mangas || {})[r.id] || e.manga || 'corta';
    return `<div class="st-mockup-uno">${mockupJersey({ nombre: e.nombre, numero: e.numero, mangaLarga: manga === 'larga',
      colores: coloresDePlayera({ nombreProducto: nombre, primario: coloresClub.primary, acento: coloresClub.accent }) })}
      <span>${esc(nombreCorto(nombre))}<small>Manga ${esc(manga)}</small></span></div>`;
  }).join('')}</div>`;
}
function contenidoMockup(e, fig) {
  const k = fig?.dataset.kit && (catalogo.bundles || []).find(x => String(x.id) === fig.dataset.kit);
  return k ? mockupsDeKit(k, e) : vistaPrevia(e, fig?.dataset.producto || '');
}
function repintaMockup(e) {
  const fig = $('stMockup'), cuerpo = fig?.querySelector('.st-mockup-cuerpo');
  if (cuerpo) cuerpo.innerHTML = contenidoMockup(e, fig);
}
function vistaPrevia(e, nombreProducto) {
  return mockupJersey({ nombre: e.nombre, numero: e.numero, mangaLarga: e.manga === 'larga',
    colores: coloresDePlayera({ nombreProducto, primario: coloresClub.primary, acento: coloresClub.accent }) });
}
/* "Larga +$50": el cargo de manga larga se dice en el botón (14/10/2026). */
const etiquetaManga = (m, r) => m === 'larga' ? `Larga${r > 0 ? ` <small>+${money.format(r)}</small>` : ''}` : 'Corta';
function botonesManga(e, r, attr = 'data-manga', valor = e.manga) {
  return `<div class="st-tallas st-manga">${['corta', 'larga'].map(m => `<button type="button" class="st-talla${(valor || 'corta') === m ? ' activa' : ''}" ${attr}="${m}" aria-pressed="${(valor || 'corta') === m}">${etiquetaManga(m, r)}</button>`).join('')}</div>`;
}
/* "Opcional · +$100" (26/10/2026, h45): el cargo de nombre y número se dice
   antes de escribirlo; en un kit, por cada jersey que lo lleva. */
function textoCargoPers(rp, jerseys = 1) {
  if (!(rp > 0)) return 'Opcional';
  return jerseys > 1 ? `Opcional · +${money.format(rp)} por jersey (${jerseys})` : `Opcional · +${money.format(rp)}`;
}
function bloquePersonaliza(e, nombreProducto = '', r = 0, conManga = true, kit = null, rp = 0) {
  const jerseys = kit ? jerseysDeKit(kit, e.elegidos) : 1;
  return `<section class="st-bloque"><div class="st-bloque-cab"><h2>Personalízalo</h2><span class="st-pers-cargo">${esc(textoCargoPers(rp, jerseys))}</span></div>
    <figure class="st-mockup${kit ? ' kit' : ''}" id="stMockup" data-producto="${esc(nombreProducto)}"${kit ? ` data-kit="${esc(kit.id)}"` : ''}><div class="st-mockup-cuerpo">${kit ? mockupsDeKit(kit, e) : vistaPrevia(e, nombreProducto)}</div>
      <figcaption>${kit ? 'Así se verá la espalda de cada jersey' : 'Así se verá la espalda'}</figcaption></figure>
    <div class="st-perso">
      <label><span>Nombre en la espalda</span><input data-campo="nombre" maxlength="20" autocomplete="off" autocapitalize="characters" value="${esc(e.nombre || '')}" placeholder="LEO"></label>
      <label class="num"><span>Número <small>opcional</small></span><input data-campo="numero" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="${esc(e.numero || '')}" placeholder="10" aria-describedby="stSinNumero"></label>
    </div><p class="st-nota" id="stSinNumero">¿No lleva número (para papá o mamá)? Déjalo vacío.</p>${persMiosHtml()}
    ${conManga ? `<p class="st-manga-tit">Manga</p>${botonesManga(e, r)}` : ''}
    <p class="st-nota">Lo estampado es personal: no tiene cambio.</p></section>`;
}
// Jersey con "Lleva nombre y número" apagado: sólo la manga.
function bloqueManga(e, r = 0) {
  return `<section class="st-bloque"><div class="st-bloque-cab"><h2>Manga</h2></div>${botonesManga(e, r)}</section>`;
}
/* Comprar ahora (11/11/2026): quien compra una sola cosa se va directo a
   pagar, sin pasar por "Va en tu pedido". */
let irAPagar = false;
/* La barra de comprar (25/11/2026). En el celular lleva arriba la miniatura,
   el nombre y el precio: quien baja a leer la descripción no pierde de vista
   qué está comprando ni cuánto cuesta. En el botón, el monto se esconde en el
   celular (ya está a la izquierda) y se queda en compu. */
function textoBoton(texto) {
  const [a, ...b] = String(texto).split(' · ');
  return `${esc(a)}${b.length ? `<span class="st-cta-monto"> · ${esc(b.join(' · '))}</span>` : ''}`;
}
function barraAgregar(texto, motivo, prod = null) {
  return `<div class="st-agregar${prod ? ' con-prod' : ''}">${prod ? `<div class="st-agregar-prod">${prod.foto}
      <span class="st-agregar-txt"><small>${esc(prod.nombre)}</small><b id="stBarraPrecio">${prod.desde ? '<small>Desde</small> ' : ''}${money.format(prod.precio)}</b></span></div>` : ''}
    <p class="st-motivo" role="alert">${esc(motivo || '')}</p>
    <div class="st-agregar-acc"><button type="button" id="stAgregar" class="st-cta">${textoBoton(texto)}</button>
    <button type="button" id="stComprarYa" class="st-cta st-cta-ya">Comprar ahora</button></div></div>`;
}
function botonesTalla(tallas, elegida, atributo) {
  return gruposDeTallas(tallas).map(g => `${g.etiqueta ? `<p class="st-grupo">${g.etiqueta}</p>` : ''}<div class="st-tallas">`
    + g.tallas.map(t => `<button type="button" class="st-talla${elegida === t ? ' activa' : ''}" ${atributo}="${esc(t)}" aria-pressed="${elegida === t}">${esc(t)}</button>`).join('')
    + '</div>').join('');
}

/* Varias tallas a la vez (18/10/2026): cada talla tocada queda marcada con su
   cantidad, y abajo una fila por talla con − y +. */
function botonesTallaVarias(tallas, cantidades) {
  return gruposDeTallas(tallas).map(g => `${g.etiqueta ? `<p class="st-grupo">${g.etiqueta}</p>` : ''}<div class="st-tallas">`
    + g.tallas.map(t => { const n = Number(cantidades[t]) || 0;
      return `<button type="button" class="st-talla${n ? ' activa' : ''}" data-talla="${esc(t)}" aria-pressed="${n > 0}">${esc(t)}${n > 1 ? `<small class="st-talla-n">×${n}</small>` : ''}</button>`; }).join('')
    + '</div>').join('');
}
function filasDeVarias(p, cantidades, manga) {
  const elegidas = tallasDe(p).filter(t => Number(cantidades[t]) > 0);
  if (!elegidas.length) return '';
  const extra = manga === 'larga' && llevaManga(p) ? recargoDe(p) : 0;
  return `<ul class="st-varias">${elegidas.map(t => `<li data-varia="${esc(t)}"><span><b>Talla ${esc(t)}</b><small>${money.format(precioDeProducto(p, t) + extra)} c/u</small></span>
    <div class="st-cantidad mini"><button type="button" data-varia-cant="-1" aria-label="Una menos de talla ${esc(t)}">&minus;</button><output>${cantidades[t]}</output>
    <button type="button" data-varia-cant="1" aria-label="Una más de talla ${esc(t)}">+</button></div></li>`).join('')}</ul>`;
}

/* ---------- Guardados (27/10/2026) ----------
   "¿Tenemos algún wishlist?": el corazón de cada producto lo guarda para
   después, en el mismo teléfono; se ven en la bolsita, pestaña Guardados. */
const ICONO_CORAZON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>';
function corazon(id, nombre) {
  const on = guardados.includes(id);
  return `<button type="button" class="st-fav" data-fav="${esc(id)}" aria-pressed="${on}" aria-label="${on ? 'Quitar de guardados' : 'Guardar para después'}: ${esc(nombre)}">${ICONO_CORAZON}</button>`;
}
/* Compartir (28/10/2026): la liga fácil de la pieza (/tienda/<nombre>). En
   el celular abre el menú de compartir del teléfono; en compu la copia. */
const ICONO_COMPARTIR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5"/></svg>';
function compartir(id, nombre) {
  return `<button type="button" class="st-fav st-compartir" data-compartir="${esc(id)}" aria-label="Compartir: ${esc(nombre)}">${ICONO_COMPARTIR}</button>`;
}
function ligaDeId(id) {
  const [t, i] = String(id).split(':');
  const item = ((t === 'k' ? catalogo.bundles : catalogo.products) || []).find(x => String(x.id) === i);
  if (!item) return null;
  const club = new URLSearchParams(location.search).get('club') || '';
  return { item, url: ligaDe({ tipo: t === 'k' ? 'kit' : 'producto', item }, { origen: location.origin, club }) };
}
async function comparte(id) {
  const l = ligaDeId(id); if (!l) return;
  const texto = `${l.item.name} · Tienda ${clubNombre || 'Tannery City'}`;
  try {
    if (navigator.share) { await navigator.share({ title: texto, url: l.url }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(l.url); aviso('Liga copiada: pégala donde quieras'); }
  catch { window.prompt('Copia la liga', l.url); }
}

function alternaFav(id) {
  guardados = alternaGuardado(guardados, id);
  escribe(LLAVE_GUARDADOS, JSON.stringify(guardados));
  const on = guardados.includes(id);
  document.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach(b => {
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', (on ? 'Quitar de guardados' : 'Guardar para después') + b.getAttribute('aria-label').replace(/^[^:]*/, ''));
    if (on) { b.classList.remove('late'); void b.offsetWidth; b.classList.add('late'); }
  });
  if ($('stMini')) pintaMini();
  aviso(on ? 'Guardado para después: lo ves en la bolsita' : 'Quitado de guardados');
  if (on) { const [t, i] = id.split(':'), x = ((t === 'k' ? catalogo.bundles : catalogo.products) || []).find(y => String(y.id) === i);
    if (x) mide('guardar', { valor: Number(x.price ?? x.price_adult ?? 0), items: [{ id, nombre: x.name, precio: Number(x.price ?? x.price_adult ?? 0) }] }); }
}

/* ---------- La bolsita (27/10/2026) ----------
   "Cuando se agrega el producto al carrito ya no puedo volver a verlo": la
   bolsita de arriba abre el pedido ahí mismo, sin salir de donde estás. Se
   cambia la cantidad, se quita, se ve el total y se va a pagar. Abajo en el
   celular, a la derecha en compu. */
let miniTab = 'pedido';
function fotoDeLinea(l) {
  if (l.kind === 'bundle') { const k = (catalogo.bundles || []).find(x => String(x.id) === String(l.bundleId)); return k ? medioKit(k, 'st-mini-foto') : medio(null, null, l.nombreProducto, 'st-mini-foto'); }
  const p = (catalogo.products || []).find(x => String(x.id) === String(l.productId));
  return medio(p?.photoThumbPath || p?.photoPath, p?.photoBucket, l.nombreProducto, 'st-mini-foto');
}
function detalleDeLinea(l) {
  return [l.kind === 'bundle' ? l.tier : (l.talla ? `Talla ${l.talla}` : null), l.manga === 'larga' ? 'Manga larga' : null,
    [l.personalizationName, l.numero ? `#${l.numero}` : null].filter(Boolean).join(' ') || null].filter(Boolean).join(' · ');
}
function pintaMini() {
  const capa = $('stMini'); if (!capa) return;
  const lineas = Object.entries(carrito), n = piezasDelCarrito(carrito), g = guardadosVivos(guardados, catalogo);
  const cuerpo = miniTab === 'guardados'
    ? (g.length ? `<ul class="st-mini-lista">${g.map(({ tipo, item }) => `<li class="st-mini-linea">
        <a href="#/${tipo}/${esc(item.id)}" data-mini-ir>${tipo === 'k' ? medioKit(item, 'st-mini-foto') : medio(item.photoThumbPath || item.photoPath, item.photoBucket, item.name, 'st-mini-foto')}</a>
        <div class="st-mini-txt"><a href="#/${tipo}/${esc(item.id)}" data-mini-ir><strong>${esc(item.name)}</strong></a>
          <span>${tipo === 'k' ? (pr => `${pr.desde ? 'Desde ' : ''}${money.format(pr.monto)}`)(precioDeTarjeta(item)) : (et => `${et.desde ? 'Desde ' : ''}${money.format(et.monto)}`)(precioDeEtiqueta(item))}</span>
          <div class="st-mini-acc"><a class="st-mini-elegir" href="#/${tipo}/${esc(item.id)}" data-mini-ir>Elegir y agregar</a><button type="button" class="st-mini-quita" data-fav="${esc(`${tipo}:${item.id}`)}">Quitar</button></div></div></li>`).join('')}</ul>`
      : '<div class="st-mini-vacio"><b>Nada guardado todavía</b><span>Toca el corazón de un producto para guardarlo y comprarlo después.</span></div>')
    : (lineas.length ? `<ul class="st-mini-lista">${lineas.map(([k, l]) => `<li class="st-mini-linea" data-mini-linea="${esc(k)}">${fotoDeLinea(l)}
        <div class="st-mini-txt"><strong>${esc(l.nombreProducto)}</strong>${detalleDeLinea(l) ? `<span>${esc(detalleDeLinea(l))}</span>` : ''}
          <div class="st-mini-acc">${cambiaCantidad(l) ? `<div class="st-cantidad mini"><button type="button" data-mini-cant="-1" aria-label="Uno menos">&minus;</button><output>${l.cantidad}</output><button type="button" data-mini-cant="1" aria-label="Uno más">+</button></div>` : ''}
          <button type="button" class="st-mini-quita" data-mini-quita>Quitar</button></div></div>
        <b class="st-mini-precio">${money.format(Number(l.total || 0))}</b></li>`).join('')}</ul>`
      : `<div class="st-mini-vacio"><b>Tu pedido está vacío</b><span>Agrega algo de la tienda${g.length ? ' o revisa tus guardados' : ''}.</span></div>`);
  capa.querySelector('.st-mini-cuerpo').innerHTML = cuerpo;
  capa.querySelector('[data-mini-tab="pedido"]').innerHTML = `Pedido${n ? ` <i>${n}</i>` : ''}`;
  capa.querySelector('[data-mini-tab="guardados"]').innerHTML = `Guardados${g.length ? ` <i>${g.length}</i>` : ''}`;
  capa.querySelectorAll('[data-mini-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.miniTab === miniTab)));
  const pie = capa.querySelector('.st-mini-pie');
  pie.hidden = miniTab !== 'pedido' || !lineas.length;
  pie.querySelector('.st-mini-total b').textContent = money.format(totalDelCarrito(carrito));
  pie.querySelector('[data-mini-pagar]').textContent = `Ir a pagar · ${money.format(totalDelCarrito(carrito))}`;
  firmaFotos(capa);
}
function abreMini(tab = 'pedido') {
  miniTab = tab;
  cierraAviso();
  if (!$('stMini')) {
    const capa = document.createElement('div');
    capa.id = 'stMini'; capa.className = 'st-mini-capa';
    capa.innerHTML = `<aside class="st-mini" role="dialog" aria-modal="true" aria-labelledby="stMiniTit">
      <header class="st-mini-cab"><h2 id="stMiniTit">Tu pedido</h2><button type="button" class="st-guia-cerrar" data-mini-cierra aria-label="Cerrar">&times;</button></header>
      <div class="st-mini-tabs" role="tablist"><button type="button" role="tab" data-mini-tab="pedido"></button><button type="button" role="tab" data-mini-tab="guardados"></button></div>
      <div class="st-mini-cuerpo"></div>
      <footer class="st-mini-pie"><div class="st-mini-total"><span>Total</span><b></b></div>
        <a class="st-cta st-mini-pagar" href="#/pedido" data-mini-pagar></a>
        <button type="button" class="st-mini-seguir" data-mini-cierra>Seguir comprando</button></footer></aside>`;
    document.body.appendChild(capa);
    document.body.classList.add('st-sin-scroll');
    capa.addEventListener('click', ev => {
      if (ev.target === capa || ev.target.closest('[data-mini-cierra]')) { cierraMini(); return; }
      if (ev.target.closest('[data-mini-ir], [data-mini-pagar]')) { cierraMini(); return; }
      const t = ev.target.closest('[data-mini-tab]'); if (t) { miniTab = t.dataset.miniTab; pintaMini(); return; }
      const f = ev.target.closest('[data-fav]'); if (f) { alternaFav(f.dataset.fav); return; }
      const linea = ev.target.closest('[data-mini-linea]')?.dataset.miniLinea; if (!linea) return;
      const c = ev.target.closest('[data-mini-cant]');
      if (c) carrito = cambiaCantidadEnCarrito(carrito, linea, Number(c.dataset.miniCant));
      else if (ev.target.closest('[data-mini-quita]')) carrito = quitaDelCarrito(carrito, linea);
      else return;
      actualizaCarrito(); trasCambioDeCarrito();
    });
    document.addEventListener('keydown', escMini);
    requestAnimationFrame(() => capa.classList.add('abierta'));
  }
  pintaMini();
  $('stMini').querySelector('[data-mini-cierra]')?.focus();
}
function escMini(ev) { if (ev.key === 'Escape') cierraMini(); }
function cierraMini() {
  const capa = $('stMini'); if (!capa) return;
  document.removeEventListener('keydown', escMini);
  document.body.classList.remove('st-sin-scroll');
  capa.remove();
}
// Si se cambió el carrito desde la bolsita estando en el pedido o en la tienda.
function trasCambioDeCarrito() {
  if (location.hash.startsWith('#/pedido')) {
    if (!piezasDelCarrito(carrito)) { cierraMini(); location.hash = '#/'; return; }
    refrescaResumen();
    if ($('stExtras')) { $('stExtras').innerHTML = extrasAntesDePagar(); firmaFotos($('stExtras')); }
    if (codigo) aplicaCodigo(codigo.code || codigoEscrito, { silencio: true });
  } else if (document.querySelector('.st-seccion')) pintaBarra(true);
}

// Lo que se le dice a Meta y Google de cada línea (sólo si la persona aceptó).
const itemDeLinea = l => ({ id: l.kind === 'bundle' ? `k:${l.bundleId}` : `p:${l.productId}`, nombre: l.nombreProducto, precio: Number(l.precioUnitario || 0), cantidad: Number(l.cantidad || 1) });
const itemsDelCarrito = () => Object.values(carrito).map(itemDeLinea);

/* Prueba social (21/12/2026, h137): "Lo más pedido" lo pone Catálogo a mano y
   "Ya lo usan +100 Tanners" llega ya redondeado de la base (nada debajo de 10). */
const FLAMITA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 3.5-1.6 5.2-1.6 8 0 1.3.8 2.3 2 2.3 1.5 0 2.2-1.4 1.9-3.3 2.6 1.7 4.2 4.4 4.2 7.2A6.5 6.5 0 0 1 12 22.5 6.5 6.5 0 0 1 5.5 16c0-4.8 5-7.6 6.5-14Z"/></svg>';
const tagMasPedido = item => item?.masPedido ? '<span class="st-mas-pedido">Lo más pedido</span>' : '';
function pruebaSocial(p) {
  const usan = textoLoUsan(Number(p?.loUsan) || 0);
  if (!p?.masPedido && !usan) return '';
  return `<p class="st-social">${tagMasPedido(p)}${usan ? `<span class="st-lo-usan">${FLAMITA}${esc(usan)}</span>` : ''}</p>`;
}

/* ---------- La tienda (PLP) ---------- */
function tarjeta({ tipo, item }) {
  if (tipo === 'kit') {
    const pr = precioDeTarjeta(item), n = ranurasDeKit(item).length;
    return `<a class="st-card kit" href="#/k/${esc(item.id)}" data-kit="${esc(item.id)}">${corazon(`k:${item.id}`, item.name)}${medioKit(item)}
      <div class="st-card-txt"><span class="st-tag">Uniforme completo</span><strong>${esc(item.name)}</strong>
      <span class="st-precio">${pr.desde ? '<small>Desde</small> ' : ''}${money.format(pr.monto)}</span>${item.ofertaHasta ? `<span class="st-oferta">Oferta · ${esc(textoHasta(item.ofertaHasta))}</span>` : ''}
      ${(a => a ? `<span class="st-ahorro">Ahorras hasta ${money.format(a)}</span>` : '')(ahorroDeKit(item, catalogo.products))}
      <span class="st-sub">${n} ${n === 1 ? 'pieza' : 'piezas'}</span><span class="st-card-agrega" aria-hidden="true">Armar kit</span></div></a>`;
  }
  return `<a class="st-card" href="#/p/${esc(item.id)}" data-prod="${esc(item.id)}">${corazon(`p:${item.id}`, item.name)}${medioProducto(item)}
    <div class="st-card-txt">${item.masPedido ? tagMasPedido(item) : aceptaPersonalizacion(item) ? '<span class="st-tag">Personalizable</span>' : ''}
    <strong>${esc(item.name)}</strong><span class="st-precio">${item.precioAntes ? `<s>${money.format(item.precioAntes)}</s> ` : ''}${(et => `${et.desde ? '<small>Desde</small> ' : ''}${money.format(et.monto)}`)(precioDeEtiqueta(item))}</span>${item.ofertaHasta ? `<span class="st-oferta">${esc(textoHasta(item.ofertaHasta))}</span>` : ''}
    <button type="button" class="st-card-agrega" data-agrega-rapido="${esc(item.id)}" aria-label="Agregar ${esc(item.name)} al pedido">Agregar</button></div></a>`;
}
/* Plazo para recoger (22/10/2026). Presidencia: "tienen un mes para pasar
   por su uniforme; si no, ya no nos hacemos responsables". Se acepta al
   comprar y se recuerda al avisar que llegó. */
const DIAS_PARA_RECOGER = 30;
/* Así funciona (22/10/2026): el papá sabe desde el principio qué sigue, sin
   preguntar por WhatsApp. Son los pasos reales de la Tienda del club. */
const PASOS_TIENDA = `<ol class="st-pasos" aria-label="Así funciona">
  <li><b>1</b><span><strong>Pide y paga</strong><small>Aquí mismo, con nombre y número</small></span></li>
  <li><b>2</b><span><strong>Lo revisamos</strong><small>Tallas, nombre y número</small></span></li>
  <li><b>3</b><span><strong>Se hace</strong><small>Sale al proveedor los viernes</small></span></li>
  <li><b>4</b><span><strong>Te avisamos</strong><small>Tienes ${DIAS_PARA_RECOGER} días para recogerlo</small></span></li></ol>`;
/* ---------- Banners (28/10/2026, h49) ----------
   "Como las páginas de adidas, Puma, Nike": arriba de la tienda pasan solos
   cada 5 segundos; se pueden deslizar con el dedo y se detienen mientras
   alguien los toca. La foto de celular es la principal; en compu, si hay foto
   de compu, a lo ancho, y si no, la de celular a un lado con el texto. El
   texto va encima en letra real, no pegado en la imagen. */
let carruselTimer = 0;
/* La fecha de corte (11/11/2026): el pedido sale al proveedor los viernes.
   Se dice a qué viernes entra lo que se pide hoy (hora del centro de México). */
function corteHtml() {
  const hoy = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Mexico_City' }));
  const faltan = (5 - hoy.getDay() + 7) % 7, v = new Date(hoy); v.setDate(hoy.getDate() + faltan);
  const dia = faltan === 0 ? 'hoy viernes' : faltan === 1 ? 'mañana viernes' : `el viernes ${new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(v).replace('.', '')}`;
  // Portada que vende (24/12/2026): el corte y la entrega en una sola línea.
  // Sólo al final, al hacer el pedido, y sin foquito (24/12/2026): "no me
  // gustan los foquitos de estilo sistema... ponlo hasta el final".
  return `<p class="st-corte">Pide antes de <b>${dia}</b>${pagoInfo?.delivery ? ` y recíbelo en ${esc(pagoInfo.delivery)}` : ' y entra en el siguiente envío'}.</p>`;
}
/* Portada de campaña (11/11/2026): la imagen de portada y el lema que el club
   subió en su marca (Ajustes › Marca) visten la portada de la tienda. Sin
   imagen, queda la banda del color del club. */
let marca = null;
// La URL pública de un archivo de marca (bucket tanneros-branding), sin cargar
// todo branding.js: la tienda no debe detenerse si ese módulo cambia.
const urlDeMarca = ruta => ruta ? `${SUPABASE_URL}/storage/v1/object/public/tanneros-branding/${String(ruta).split('/').map(encodeURIComponent).join('/')}` : null;
function pintaPortada() {
  const h = document.querySelector('.st-hero.portada'); if (!h || !marca) return;
  const foto = urlDeMarca(marca?.assets?.splash);
  if (foto) { h.style.setProperty('--st-splash', `url("${foto}")`); h.classList.add('con-foto'); }
  const lema = h.querySelector('[data-lema]'), t = String(marca?.tagline || '').trim();
  if (lema && t) { lema.textContent = t; lema.hidden = false; }
}
/* "Lo más pedido" (24/12/2026): lo que Catálogo marcó, en una fila que se
   desliza, antes del catálogo completo. Sin marcados, no sale. */
function masPedidoHtml() {
  const lista = (catalogo.products || []).filter(p => p.masPedido);
  if (!lista.length) return '';
  return `<section class="st-mas-pedidos" aria-labelledby="stMasPedidoTit">
    <div class="st-seccion-cab"><h2 id="stMasPedidoTit">Lo más pedido</h2></div>
    <div class="st-rail">${lista.map(item => tarjeta({ tipo: 'producto', item })).join('')}</div></section>`;
}
function franjaHtml() {
  const f = vitrina.franja; if (!f?.title) return '';
  return `<a class="st-franja" href="${esc(destinoDe(f, catalogo))}">${esc(f.title)}${f.ctaLabel ? ` <b>${esc(f.ctaLabel)} ›</b>` : ''}</a>`;
}
function carruselHtml() {
  const lista = bannersParaTienda(vitrina.banners, catalogo).filter(b => fotos.get(b.imagePath));
  if (!lista.length) return '';
  return `<section class="st-banners" aria-roledescription="carrusel" aria-label="Lo nuevo de la tienda">
    <div class="st-bn-pista" id="stBnPista">${lista.map((b, i) => {
      const compu = b.imageDesktopPath ? fotos.get(b.imageDesktopPath) : '';
      return `<a class="st-bn${compu ? '' : ' sin-compu'}" href="${esc(b.href)}" aria-roledescription="diapositiva" aria-label="${i + 1} de ${lista.length}: ${esc(b.title)}">
        <picture>${compu ? `<source media="(min-width: 760px)" srcset="${esc(compu)}">` : ''}<img src="${esc(fotos.get(b.imagePath))}" alt="" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async"></picture>
        <div class="st-bn-txt"><h2>${esc(b.title)}</h2>${b.subtitle ? `<p>${esc(b.subtitle)}</p>` : ''}<span class="st-bn-cta">${esc(b.ctaLabel || 'Comprar')}</span></div></a>`;
    }).join('')}</div>
    ${lista.length > 1 ? `<div class="st-bn-puntos">${lista.map((b, i) => `<button type="button" data-bn-ir="${i}" aria-label="Ver ${i + 1} de ${lista.length}"${i ? '' : ' aria-current="true"'}></button>`).join('')}</div>` : ''}
  </section>`;
}
function armaCarrusel() {
  clearInterval(carruselTimer);
  const pista = $('stBnPista'); if (!pista || pista.children.length < 2) return;
  const total = pista.children.length, puntos = [...document.querySelectorAll('[data-bn-ir]')];
  let quieto = 0;
  const actual = () => Math.round(pista.scrollLeft / Math.max(1, pista.clientWidth));
  const marca = () => { const i = actual(); puntos.forEach((p, j) => (j === i ? p.setAttribute('aria-current', 'true') : p.removeAttribute('aria-current'))); };
  const ir = i => pista.scrollTo({ left: i * pista.clientWidth, behavior: 'smooth' });
  pista.addEventListener('scroll', () => requestAnimationFrame(marca), { passive: true });
  puntos.forEach(p => p.addEventListener('click', () => { quieto = Date.now(); ir(Number(p.dataset.bnIr)); }));
  // Mientras alguien lo toca o lo mira con el mouse encima, no se mueve solo.
  ['pointerdown', 'touchstart', 'wheel', 'focusin'].forEach(ev => pista.addEventListener(ev, () => { quieto = Date.now(); }, { passive: true }));
  pista.addEventListener('mouseenter', () => { quieto = Infinity; });
  pista.addEventListener('mouseleave', () => { quieto = Date.now(); });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  carruselTimer = setInterval(() => {
    if (!pista.isConnected) { clearInterval(carruselTimer); return; }
    if (document.hidden || Date.now() - quieto < 8000) return;
    ir((actual() + 1) % total);
  }, CADA_MS);
}

/* ---------- Mega menú (25/11/2026) ----------
   "Comprar" en la cabecera: tres columnas de ligas con icono y una línea, y
   a la derecha una tarjeta destacada con foto. En compu abre al pasar el
   mouse (con una pausa corta para que no parpadee al cruzar); en el celular
   y con teclado, al tocar. Esc, tocar fuera o elegir una liga lo cierran. */
const ICONOS_MENU = {
  kit: '<path d="M8 3 4 6l2 4 2-1v11h8V9l2 1 2-4-4-3h-2a2 2 0 0 1-4 0Z"/><path d="M10 14h4"/>',
  jersey: '<path d="M8 3 4 6l2 4 2-1v11h8V9l2 1 2-4-4-3h-2a2 2 0 0 1-4 0Z"/>',
  shorts: '<path d="M5 4h14l1 15h-6l-2-8-2 8H4L5 4Z"/><path d="M5 7h14"/>',
  calceta: '<path d="M9 3h6v9l3 4a3 3 0 0 1-2.5 5H10a4 4 0 0 1-4-4v-1l3-4V3Z"/><path d="M9 6h6"/>',
  chamarra: '<path d="M9 3h6l5 4-2 4-2-1v11H8V10l-2 1-2-4 5-4Z"/><path d="M12 6v15M9 3l3 3 3-3"/>',
  pants: '<path d="M7 3h10l1 18h-4l-2-12-2 12H6L7 3Z"/>',
  playera: '<path d="M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0Z"/>',
  gorra: '<path d="M4 15a8 8 0 0 1 16 0Z"/><path d="M12 7V6M20 15h2"/>',
  mochila: '<rect x="5" y="7" width="14" height="14" rx="3"/><path d="M9 7V5a3 3 0 0 1 6 0v2M9 13h6"/>',
  mascara: '<path d="M3 8c3-2 15-2 18 0 0 6-3 10-9 10S3 14 3 8Z"/><path d="M8 11h2M14 11h2"/>',
  estrella: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>'
};
const iconoMenu = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONOS_MENU[n] || ICONOS_MENU.estrella}</svg>`;
function pintaMegaMenu() {
  const nav = $('stNav'), panel = $('stMega');
  const columnas = columnasDelMenu(secciones);
  if (!columnas.length) { nav.hidden = true; return; }
  const d = destacadoDelMenu({ banners: vitrina.banners, catalogo });
  panel.innerHTML = `<div class="st-mega-in${d ? '' : ' sin-destacado'}">
    <div class="st-mega-cols">${columnas.map(c => `<section class="st-mega-col" aria-labelledby="stMegaT-${esc(c.clave)}">
      <h2 id="stMegaT-${esc(c.clave)}">${esc(c.titulo)}</h2>
      <ul>${c.ligas.map(l => `<li><a href="${esc(l.href)}" data-mega-cat="${esc(l.clave)}">
        <span class="st-mega-ico">${iconoMenu(l.icono)}</span>
        <span class="st-mega-txt"><strong>${esc(l.etiqueta)}</strong><small>${esc(l.descripcion)}</small></span></a></li>`).join('')}</ul>
    </section>`).join('')}</div>
    ${d ? `<a class="st-mega-dest" href="${esc(d.href)}">
      <div class="st-mega-foto">${fotos.get(d.foto.ruta) ? `<img src="${esc(fotos.get(d.foto.ruta))}" alt="" class="lista" decoding="async">` : imagen(d.foto.ruta, d.foto.bucket, '')}</div>
      <div class="st-mega-dest-txt"><span class="st-mega-eyebrow">Destacado</span><strong>${esc(d.titulo)}</strong>${d.texto ? `<small>${esc(d.texto)}</small>` : ''}<span class="st-mega-cta">${esc(d.cta)} ›</span></div></a>` : ''}
    <a class="st-mega-todo" href="#/">Ver toda la tienda ›</a>
  </div>`;
  nav.hidden = false;
  firmaFotos(panel);
  marcaMegaMenu();
}
// La liga de la categoría en la que va, marcada.
function marcaMegaMenu() {
  const [a, b] = location.hash.replace(/^#\/?/, '').split('/');
  const actual = a === 'c' ? decodeURIComponent(b || '') : '';
  document.querySelectorAll('[data-mega-cat]').forEach(l => (l.dataset.megaCat === actual ? l.setAttribute('aria-current', 'page') : l.removeAttribute('aria-current')));
}
function cableaMegaMenu() {
  const nav = $('stNav'), btn = $('stNavBtn'), panel = $('stMega');
  const conMouse = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 860px)');
  let abreT = 0, cierraT = 0;
  const abierto = () => btn.getAttribute('aria-expanded') === 'true';
  const abre = () => { clearTimeout(cierraT); if (abierto()) return; panel.hidden = false; btn.setAttribute('aria-expanded', 'true'); requestAnimationFrame(() => nav.classList.add('abierto')); };
  const cierra = (foco = false) => {
    clearTimeout(abreT); if (!abierto()) return;
    btn.setAttribute('aria-expanded', 'false'); nav.classList.remove('abierto');
    setTimeout(() => { if (!abierto()) panel.hidden = true; }, 180);
    if (foco) btn.focus();
  };
  btn.addEventListener('click', () => (abierto() ? cierra() : abre()));
  nav.addEventListener('mouseenter', () => { if (!conMouse.matches) return; clearTimeout(cierraT); abreT = setTimeout(abre, 90); });
  nav.addEventListener('mouseleave', () => { if (!conMouse.matches) return; clearTimeout(abreT); cierraT = setTimeout(() => cierra(), 220); });
  panel.addEventListener('click', e => { if (e.target.closest('a')) cierra(); });
  nav.addEventListener('focusout', e => { if (!nav.contains(e.relatedTarget)) cierra(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && abierto()) cierra(nav.contains(document.activeElement)); });
  document.addEventListener('pointerdown', e => { if (abierto() && !nav.contains(e.target)) cierra(); });
  window.addEventListener('hashchange', () => { cierra(); marcaMegaMenu(); });
}

/* Migas (25/11/2026): Inicio / Categoría / Pieza arriba del título. La
   página actual va en negritas y sin liga; los separadores, en gris. */
function migas(pasos) {
  return `<nav class="st-migas" aria-label="Ruta"><ol>${pasos.map((m, i) => i === pasos.length - 1
    ? `<li><span aria-current="page">${esc(m.texto)}</span></li>`
    : `<li><a href="${esc(m.href)}">${esc(m.texto)}</a><span class="st-migas-sep" aria-hidden="true">/</span></li>`).join('')}</ol></nav>`;
}

/* ---------- Sellos de confianza (25/11/2026) ----------
   Debajo de la compra, tres promesas que el club sí cumple: cómo se paga,
   dónde se recoge y cuánto tiempo hay. (No "devoluciones": lo estampado es
   personal y no tiene cambio; no "envío gratis": se recoge en el club.) */
const ICONOS_SELLO = {
  candado: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2.5"/>',
  club: '<path d="M4 10 12 4l8 6"/><path d="M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
  reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'
};
function sellosHtml() {
  const metodos = (pagoInfo?.methods || []).map(m => String(m).toLocaleLowerCase('es-MX'));
  const pago = metodos.length ? (metodos.length > 1 ? `${metodos.slice(0, -1).join(', ')} o ${metodos.at(-1)}` : metodos[0]) : 'tarjeta o transferencia';
  const sellos = [
    ['candado', 'Pago seguro', `Con ${pago}`],
    ['club', 'Sin costo de envío', 'Lo recoges en el club con tu QR'],
    ['reloj', `${DIAS_PARA_RECOGER} días para recoger`, 'Te avisamos por WhatsApp cuando llegue']
  ];
  return `<ul class="st-sellos" aria-label="Compra segura">${sellos.map(([i, t, d]) => `<li>
    <span class="st-sello-ico"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONOS_SELLO[i]}</svg></span>
    <span><strong>${esc(t)}</strong><small>${esc(d)}</small></span></li>`).join('')}</ul>`;
}

/* ---------- También te puede gustar (25/11/2026) ---------- */
function relacionadosHtml(x) {
  const l = relacionadosDe(x, catalogo);
  if (!l.length) return '';
  return `<section class="st-relacionados" aria-labelledby="stRelT">
    <div class="st-seccion-cab"><h2 id="stRelT">También te puede gustar</h2></div>
    <div class="st-rel-pista">${l.map(tarjeta).join('')}</div></section>`;
}

/* ---------- Filtros (25/11/2026) ----------
   Talla, color y precio a un lado de las tarjetas (en compu) o en una hoja
   que sube desde abajo (en el celular). Lo elegido sale arriba en chips que
   se quitan con un toque. Cambiar de categoría empieza sin filtros. */
let filtros = vacios(), vista = { clave: null, secciones: [] }, opFiltros = null;
const ACCESO = {
  precio: it => it.tipo === 'kit' ? precioDeTarjeta(it.item).monto : precioDeEtiqueta(it.item).monto,
  tallas: it => it.tipo === 'kit' ? tallasDelKit(it.item) : tallasDe(it.item)
};
const dineroCorto = n => money.format(n).replace(/\.00$/, '');
function seccionesFiltradas() {
  return vista.secciones.map(s => ({ ...s, items: aplicaFiltros(s.items, filtros, ACCESO) })).filter(s => s.items.length);
}
function pintaFiltros() {
  const aside = $('stFiltros'); if (!aside) return;
  const op = opFiltros, abiertos = new Set([...aside.querySelectorAll('details')].filter(d => !d.open).map(d => `-${d.dataset.grupo}`));
  const grupo = (clave, titulo, n, cuerpo) => `<details class="st-fgrupo" data-grupo="${clave}"${abiertos.has(`-${clave}`) ? '' : ' open'}>
    <summary><span>${titulo}</span>${n ? `<b>${n}</b>` : ''}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><div class="st-fgrupo-in">${cuerpo}</div></details>`;
  const min = filtros.min ?? op.min, max = filtros.max ?? op.max;
  aside.innerHTML = `<div class="st-filtros-cab"><h2>Filtros</h2><button type="button" class="st-filtros-x" data-filtros-cierra aria-label="Cerrar filtros">&times;</button></div>
    ${op.tallas.length ? grupo('talla', 'Talla', filtros.tallas.length, op.tallas.map(g => `${g.etiqueta ? `<p class="st-fsub">${esc(g.etiqueta)}</p>` : ''}<div class="st-ftallas">${g.tallas.map(t => `<label class="st-ftalla"><input type="checkbox" data-f-talla="${esc(t)}"${filtros.tallas.includes(t) ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>`).join('')) : ''}
    ${op.colores.length ? grupo('color', 'Color', filtros.colores.length, `<div class="st-swatches">${op.colores.map(c => `<label class="st-swatch"><input type="checkbox" data-f-color="${esc(c.clave)}"${filtros.colores.includes(c.clave) ? ' checked' : ''}><span class="st-swatch-c" style="--c:${esc(c.hex)}"></span><small>${esc(c.etiqueta)}</small></label>`).join('')}</div>`) : ''}
    ${op.max > op.min ? grupo('precio', 'Precio', filtros.min != null || filtros.max != null ? 1 : 0, `<output class="st-rango-txt" id="stRangoTxt">${dineroCorto(min)} – ${dineroCorto(max)}</output>
      <div class="st-rango" id="stRango"><div class="st-rango-lleno"></div>
        <input type="range" id="stRangoMin" min="${op.min}" max="${op.max}" step="${op.paso}" value="${min}" aria-label="Precio mínimo">
        <input type="range" id="stRangoMax" min="${op.min}" max="${op.max}" step="${op.paso}" value="${max}" aria-label="Precio máximo"></div>
      <div class="st-rango-lim"><span>${dineroCorto(op.min)}</span><span>${dineroCorto(op.max)}</span></div>`) : ''}
    <div class="st-filtros-pie"><button type="button" class="st-filtros-limpia" data-f-limpia>Limpiar</button><button type="button" class="st-cta" data-filtros-cierra id="stFiltrosVer"></button></div>`;
  pintaRango();
}
function pintaRango() {
  const a = $('stRangoMin'), b = $('stRangoMax'), r = $('stRango'); if (!a || !r) return;
  const lo = Number(a.min), hi = Number(a.max), pct = v => ((v - lo) / Math.max(1, hi - lo)) * 100;
  r.style.setProperty('--de', `${pct(Math.min(a.value, b.value))}%`);
  r.style.setProperty('--a', `${pct(Math.max(a.value, b.value))}%`);
  $('stRangoTxt').textContent = `${dineroCorto(Math.min(a.value, b.value))} – ${dineroCorto(Math.max(a.value, b.value))}`;
}
function pintaResultados() {
  const caja = $('stSecciones'); if (!caja) return;
  const lista = seccionesFiltradas(), total = lista.reduce((n, s) => n + s.items.length, 0);
  const chips = chipsDe(filtros, { dinero: dineroCorto }), activa = vista.clave;
  const barra = $('stFiltrosBarra');
  if (barra) barra.innerHTML = `<div class="st-fbarra-fila">
      <button type="button" class="st-filtros-btn" data-filtros-abre aria-controls="stFiltros"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>Filtros${chips.length ? ` <b>${chips.length}</b>` : ''}</button>
      <span class="st-fconteo" aria-live="polite">${total} ${total === 1 ? 'resultado' : 'resultados'}</span></div>
    ${chips.length ? `<ul class="st-chips" aria-label="Filtros activos">${chips.map(c => `<li><button type="button" class="st-chip" data-chip-tipo="${c.tipo}" data-chip-valor="${esc(c.valor)}" aria-label="Quitar ${esc(c.texto)}">${esc(c.texto)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button></li>`).join('')}
      <li><button type="button" class="st-chip-limpia" data-f-limpia>Limpiar todo</button></li></ul>` : ''}`;
  const ver = $('stFiltrosVer'); if (ver) ver.textContent = `Ver ${total} ${total === 1 ? 'resultado' : 'resultados'}`;
  /* En el inicio cada categoría es una fila que se desliza (máximo 6) con
     "Ver todo": una vitrina, no el inventario (24/12/2026). La cuadrícula
     completa vive en cada categoría. */
  const inicio = !activa, conCab = !activa || lista.length > 1;
  caja.innerHTML = lista.length ? lista.map(s => `<section class="st-seccion" data-seccion="${esc(s.clave)}">
      ${conCab ? `<div class="st-seccion-cab"><h2>${esc(s.etiqueta)}</h2>${(inicio || s.items.length > 4) && !hayFiltros(filtros) && s.clave !== activa ? `<a href="#/c/${esc(s.clave)}">Ver todo ›</a>` : ''}</div>` : ''}
      ${inicio ? `<div class="st-rail${s.clave === 'kits' ? ' kits' : ''}">${s.items.slice(0, 6).map(tarjeta).join('')}</div>`
        : `<div class="st-grid${s.clave === 'kits' && !hayFiltros(filtros) ? ' kits' : ''}">${s.items.map(tarjeta).join('')}</div>`}</section>`).join('')
    : `<div class="st-sin-res"><strong>Nada con esos filtros</strong><p>Prueba con otra talla, otro color o un rango de precio más amplio.</p><button type="button" class="st-cta" data-f-limpia>Quitar filtros</button></div>`;
  firmaFotos(caja);
}
function abreFiltros(si) {
  const a = $('stFiltros'); if (!a) return;
  a.classList.toggle('abierta', si); document.body.classList.toggle('st-sin-scroll', si);
  if (si) a.querySelector('.st-filtros-x')?.focus(); else document.querySelector('[data-filtros-abre]')?.focus({ preventScroll: true });
}
function cableaFiltros() {
  const c = $('content');
  let cuadro = 0;
  c.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.fTalla != null) filtros = { ...filtros, tallas: t.checked ? [...filtros.tallas, t.dataset.fTalla] : filtros.tallas.filter(x => x !== t.dataset.fTalla) };
    else if (t.dataset.fColor != null) filtros = { ...filtros, colores: t.checked ? [...filtros.colores, t.dataset.fColor] : filtros.colores.filter(x => x !== t.dataset.fColor) };
    else return;
    pintaResultados(); cuentaGrupos();
  });
  c.addEventListener('input', e => {
    if (e.target.id !== 'stRangoMin' && e.target.id !== 'stRangoMax') return;
    pintaRango();
    cancelAnimationFrame(cuadro);
    cuadro = requestAnimationFrame(() => { filtros = ajustaRango(filtros, $('stRangoMin').value, $('stRangoMax').value, opFiltros); pintaResultados(); cuentaGrupos(); });
  });
  c.addEventListener('click', e => {
    const chip = e.target.closest('[data-chip-tipo]');
    if (chip) { filtros = quitaFiltro(filtros, { tipo: chip.dataset.chipTipo, valor: chip.dataset.chipValor }); pintaFiltros(); pintaResultados(); return; }
    if (e.target.closest('[data-f-limpia]')) { filtros = vacios(); pintaFiltros(); pintaResultados(); return; }
    if (e.target.closest('[data-filtros-abre]')) { abreFiltros(true); return; }
    if (e.target.closest('[data-filtros-cierra]') || e.target.id === 'stFiltros') abreFiltros(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('stFiltros')?.classList.contains('abierta')) abreFiltros(false); });
}
// El numerito de cada grupo, sin repintar el panel (no se pierde el foco).
function cuentaGrupos() {
  const n = { talla: filtros.tallas.length, color: filtros.colores.length, precio: filtros.min != null || filtros.max != null ? 1 : 0 };
  document.querySelectorAll('#stFiltros details[data-grupo]').forEach(d => {
    const s = d.querySelector('summary'); let b = s.querySelector('b');
    if (!n[d.dataset.grupo]) { b?.remove(); return; }
    if (!b) { b = document.createElement('b'); s.querySelector('span').after(b); }
    b.textContent = n[d.dataset.grupo];
  });
}

/* ---------- Marquee (25/11/2026) ----------
   Una franja que no se acaba: "Tienda Tanner" y el escudo, a velocidad
   constante (la misma en celular y en compu: se calcula por pixeles por
   segundo, no por duración fija). Se detiene con el mouse encima y, para
   quien pidió menos movimiento, se queda quieta. */
const MARQUEE_PX_SEG = 70;
function marqueeHtml() {
  const uno = Array.from({ length: 6 }, (_, i) => `<span class="st-mq-txt${i % 2 ? ' hueco' : ''}">Tienda Tanner</span><img class="st-mq-sep" src="/brand/crest-gold.png" alt="" width="56" height="56">`).join('');
  return `<section class="st-marquee" aria-label="Tienda Tanner"><div class="st-mq-pista"><div class="st-mq-grupo">${uno}</div><div class="st-mq-grupo" aria-hidden="true">${uno}</div></div></section>`;
}
function armaMarquee() {
  const g = document.querySelector('.st-mq-grupo'); if (!g) return;
  const fija = () => g.parentElement.style.setProperty('--mq-dur', `${Math.max(8, g.getBoundingClientRect().width / MARQUEE_PX_SEG)}s`);
  fija();
  g.querySelectorAll('img').forEach(i => i.complete || i.addEventListener('load', fija, { once: true }));
  document.fonts?.ready.then(fija);
}

/* Dos puertas (24/12/2026): la tienda tiene dos clientes. El papá Tanner
   busca el uniforme (kit, talla, nombre y número) y la afición busca orgullo
   (gorra, oversized, jersey de colección). Cada puerta abre sus categorías;
   el jersey va en las dos. Una puerta sin nada que vender no sale. */
const PUERTAS = [
  { clave: 'uniforme', titulo: 'Uniforme oficial', sub: 'Kits, jerseys y shorts con su nombre y número', cats: ['kits', 'jersey', 'shorts', 'pants', 'socks'] },
  { clave: 'aficion', titulo: 'Para la afición', sub: 'Gorras, oversized, chamarras y más', cats: ['casual', 'gorras', 'outerwear', 'jersey', 'accesorios', 'mascaras', 'calcomanias'] }
];
const seccionesDePuerta = pu => pu.cats.map(c => secciones.find(s => s.clave === c)).filter(s => s?.items.length);
// La foto de la puerta: la primera pieza de sus categorías que sí tiene foto.
function fotoDePuerta(pu) {
  for (const s of seccionesDePuerta(pu)) for (const { tipo, item } of s.items) {
    // Una sola foto (no el collage del kit): se lee mejor como fondo.
    if (tipo !== 'kit' && (item.photoThumbPath || item.photoPath)) return medio(item.photoThumbPath || item.photoPath, item.photoBucket, '', 'st-puerta-foto');
  }
  return '';
}
function puertasHtml() {
  const hay = PUERTAS.filter(pu => seccionesDePuerta(pu).length);
  if (hay.length < 2) return '';
  return `<nav class="st-puertas" aria-label="¿Qué buscas?">${hay.map(pu => `<a class="st-puerta" href="#/c/${pu.clave}" data-puerta="${pu.clave}">
    ${fotoDePuerta(pu)}<span class="st-puerta-txt"><strong>${esc(pu.titulo)}</strong><small>${esc(pu.sub)}</small><b>Ver todo ›</b></span></a>`).join('')}</nav>`;
}

function renderTienda(clave = '') {
  const puerta = PUERTAS.find(pu => pu.clave === clave && seccionesDePuerta(pu).length);
  const activa = puerta || secciones.some(s => s.clave === clave) ? clave : '';
  const visibles = puerta ? seccionesDePuerta(puerta) : activa ? secciones.filter(s => s.clave === activa) : secciones;
  const tituloActiva = puerta ? puerta.titulo : etiquetaDe(activa);
  document.title = activa ? `${tituloActiva} · ${nombreTienda()}` : nombreTienda();
  if (!secciones.length) {
    $('content').innerHTML = `<div class="empty-state"><h2>La tienda está vacía</h2>
      <p class="muted">Todavía no hay nada publicado. Escríbenos y te decimos qué sigue.</p></div>`;
    return;
  }
  /* Dos caminos (09/10/2026): la familia con cuenta entra y ya trae sus datos
     y su Tanner; quien no tiene cuenta compra aquí mismo. */
  /* Portada que vende (24/12/2026). Presidencia: "la gente se pierde mucho
     en el hero... que entre directo a comprar, al inicio las promociones,
     pero viene mucho texto". En el inicio: categorías, la promo, una línea
     de entrega y luego lo que se vende ("Lo más pedido" y el catálogo). Al
     final, sólo la firma: "Tienda Tanner · Productos oficiales · Una vez
     Tanner, siempre Tanner" (sin los cuatro pasos: "eso no vende"). */
  const chip = codigoEscrito ? `<p class="st-codigo-chip">Código <b>${esc(codigoEscrito)}</b> listo: se aplica al pagar.</p>` : '';
  const cats = `<nav class="st-cats" aria-label="Categorías">
      <a href="#/"${activa ? '' : ' class="activa" aria-current="page"'}>Todo</a>
      ${secciones.map(s => `<a href="#/c/${esc(s.clave)}" data-cat="${esc(s.clave)}"${s.clave === activa ? ' class="activa" aria-current="page"' : ''}>${esc(s.etiqueta)}</a>`).join('')}
    </nav>`;
  // En el inicio no hay filtros (nadie filtra en la entrada): sólo en cada categoría.
  const catalogoHtml = activa ? `<div class="st-catalogo">
      <aside class="st-filtros" id="stFiltros" aria-label="Filtros"></aside>
      <div class="st-resultados"><div class="st-fbarra" id="stFiltrosBarra"></div><div id="stSecciones"></div></div>
    </div>` : '<div class="st-catalogo inicio"><div id="stSecciones"></div></div>';
  const yaFamilia = familia ? '' : `<a class="ya-familia" href="/familias/?tab=tienda">
      <span><strong>¿Ya eres familia Tanner?</strong><small>Entra y tus datos y tu Tanner ya van cargados.</small></span><b>Entrar</b></a>`;
  $('content').innerHTML = activa
    ? `${franjaHtml()}
    <section class="st-hero">
      ${migas([{ texto: 'Inicio', href: '#/' }, { texto: tituloActiva }])}
      <p class="st-eyebrow">${esc(clubNombre)}</p>
      <h1>${esc(tituloActiva)}</h1>${puerta ? `<p>${esc(puerta.sub)}</p>` : ''}
      ${chip}
    </section>
    ${cats}${catalogoHtml}${yaFamilia}`
    : `${franjaHtml()}${holaFamiliaHtml()}
    <h1 class="sr-only">Tienda oficial ${esc(clubNombre)}</h1>
    ${cats}
    ${carruselHtml()}
    ${chip}
    ${puertasHtml()}
    ${masPedidoHtml()}
    ${catalogoHtml}
    <section class="st-hero portada st-asi">
      <img class="st-asi-escudo" src="/brand/crest-gold.png" alt="" width="56" height="56">
      <h2>Tienda Tanner</h2>
      <p class="st-asi-sub">Productos oficiales de ${esc(clubNombre)}</p>
      <p class="st-asi-lema">Una vez Tanner, siempre Tanner.</p>
      <a class="st-asi-rastrea" href="#/rastrear">¿Ya pediste? Rastrea tu pedido ›</a>
    </section>
    ${marqueeHtml()}
    ${yaFamilia}`;
  if (vista.clave !== activa) filtros = vacios();
  vista = { clave: activa, secciones: visibles };
  opFiltros = opcionesDeFiltros(visibles.flatMap(s => s.items), ACCESO);
  pintaFiltros();
  pintaResultados();
  pintaBarra(true);
  firmaFotos($('content'));
  pintaPortada();
  armaMarquee();
}

/* ---------- La ficha de una pieza (PDP) ---------- */
function renderProducto(id) {
  const p = (catalogo.products || []).find(x => String(x.id) === String(id));
  if (!p) { location.replace('#/'); return; }
  const e = (eligiendo[p.id] ||= { cantidad: 1 });
  const cat = categoriaDe(p), unica = tallaUnica(p), tallas = tallasDe(p);
  const varias = admiteVariasTallas(p), cants = e.cantidades || {};
  const multi = varias ? preparaLineasPorTalla(p, { cantidades: cants, manga: e.manga }) : null;
  document.title = `${p.name} · ${nombreTienda()}`;
  $('content').innerHTML = `
    ${migas([{ texto: 'Inicio', href: '#/' }, { texto: etiquetaDe(cat), href: `#/c/${encodeURIComponent(cat)}` }, { texto: p.name }])}
    <article class="st-pdp" data-ficha="${esc(p.id)}">
      ${galeria(p, e.foto || 0)}
      <div class="st-pdp-info">
        <p class="st-eyebrow">${esc(etiquetaDe(cat))}</p>
        <div class="st-pdp-tit"><h1>${esc(p.name)}</h1>${compartir(`p:${p.id}`, p.name)}${corazon(`p:${p.id}`, p.name)}</div>
        <p class="st-pdp-precio">${p.precioAntes ? `<s>${money.format(p.precioAntes)}</s> ` : ''}${(et => `${et.desde ? '<small>Desde</small> ' : ''}${money.format(et.monto)}`)(precioDeEtiqueta(p, e.talla || unica))}</p>
        ${pruebaSocial(p)}
        <p class="st-extras" id="stExtrasPieza"${notaExtrasPieza(p, e) ? '' : ' hidden'}>${notaExtrasPieza(p, e)}</p>
        ${precioNinoDe(p) && !(e.talla || unica) ? `<p class="st-precios-nino">Niño (6 a 16) ${money.format(precioDeProducto(p, '10'))} · Adulto ${money.format(Number(p.price || 0))}</p>` : ''}
        ${p.ofertaHasta ? `<p class="st-oferta grande">${esc(p.ofertaNombre || 'Oferta')} · ${esc(textoHasta(p.ofertaHasta))}</p>` : ''}
        <section class="st-bloque${e.falta === 'talla' ? ' falta' : ''}" id="stBloqueTalla">
          ${varias ? `<div class="st-bloque-cab"><h2>Tallas</h2><span>Elige una o varias${botonGuia(tallas)}</span></div>
          ${botonesTallaVarias(tallas, cants)}${filasDeVarias(p, cants, e.manga)}` : `<div class="st-bloque-cab"><h2>Talla</h2><span>${esc(e.talla || unica || '')}${unica ? '' : botonGuia(tallas)}</span></div>
          ${unica ? `<p class="st-unica">Talla ${esc(unica)}: le queda a todos.</p>` : botonesTalla(tallas, e.talla, 'data-talla')}`}
        </section>
        ${aceptaPersonalizacion(p) ? bloquePersonaliza(e, p.name, recargoDe(p), true, null, recargoPersDe(p)) : llevaManga(p) ? bloqueManga(e, recargoDe(p)) : ''}
        ${varias ? '' : `<section class="st-bloque"><div class="st-bloque-cab"><h2>Cantidad</h2></div>
          <div class="st-cantidad"><button type="button" data-cantidad="-1" aria-label="Uno menos">&minus;</button>
          <output>${e.cantidad}</output><button type="button" data-cantidad="1" aria-label="Uno más">+</button></div></section>`}
        ${sellosHtml()}
        ${renglonesDeFicha(p)}
      </div>
    </article>
    ${relacionadosHtml({ tipo: 'producto', item: p })}
    ${barraAgregar(varias
      ? (multi.ok ? `Agregar ${multi.piezas} ${multi.piezas === 1 ? 'pieza' : 'piezas'} · ${money.format(multi.total)}` : 'Agregar al pedido')
      : textoAgregarProducto(p, e), e.motivo, {
      foto: medio(p.photoThumbPath || p.photoPath, p.photoBucket, '', 'st-barra-foto'), nombre: p.name,
      ...(varias ? (multi.ok ? { precio: multi.total } : (et => ({ precio: et.monto, desde: et.desde }))(precioDeEtiqueta(p))) : { precio: precioAgregarProducto(p, e) })
    })}`;
  pintaBarra(false);
  cableaGaleria(e);
  firmaFotos($('content'));
}

// El precio de la barra con manga y nombre y número; se repinta al escribir.
function precioAgregarProducto(p, e) {
  const extraManga = e.manga === 'larga' && llevaManga(p) ? recargoDe(p) : 0;
  const extraPers = aceptaPersonalizacion(p) && llevaEstampado(e) ? recargoPersDe(p) : 0;
  return (precioDeProducto(p, e.talla || tallaUnica(p)) + extraManga + extraPers) * e.cantidad;
}
function textoAgregarProducto(p, e) {
  return `Agregar al pedido · ${money.format(precioAgregarProducto(p, e))}`;
}

/* ---------- La ficha de un kit ---------- */
// Cuántos jerseys del kit van de manga larga (para el precio que se ve).
function largasDeKit(k, e) {
  return ranurasDeKit(k).map(r0 => ranuraElegida(r0, e.elegidos))
    .filter(r => tieneManga(r.producto || { name: r.nombre }) && ((e.mangas || {})[r.id] || e.manga) === 'larga').length;
}
function precioDeFichaKit(k, e) {
  return precioDeKit(k, e.tier) + largasDeKit(k, e) * recargoDe(k) + extraEstampadoKit(k, e);
}
/* Lo que se suma al precio (29/10/2026). Presidencia: "me salen dos precios".
   El precio grande del kit ya traía el nombre y número (+$100 por jersey) y
   el botón de "Niño" decía otro: ahora, como en la ficha de una pieza, arriba
   va el precio del kit y aquí se dice qué se suma y el total, que es lo mismo
   que dice el botón. */
function notaExtrasKit(k, e) {
  if (!e?.tier) return '';
  const pers = extraEstampadoKit(k, e), largas = largasDeKit(k, e), manga = largas * recargoDe(k);
  const partes = [pers ? `nombre y número +${money.format(pers)}` : '', manga ? `${largas} manga larga +${money.format(manga)}` : ''].filter(Boolean);
  return partes.length ? `${esc(partes.join(' · '))} · <b>total ${money.format(precioDeFichaKit(k, e))}</b>` : '';
}
function notaExtrasPieza(p, e) {
  const extraManga = e.manga === 'larga' && llevaManga(p) ? recargoDe(p) : 0;
  const extraPers = aceptaPersonalizacion(p) && llevaEstampado(e) ? recargoPersDe(p) : 0;
  const partes = [extraPers ? `nombre y número +${money.format(extraPers)}` : '', extraManga ? `manga larga +${money.format(extraManga)}` : ''].filter(Boolean);
  return partes.length ? esc(partes.join(' · ')) : '';
}
function textoAgregarKit(k, e) {
  return `Agregar al pedido${e.tier ? ` · ${money.format(precioDeFichaKit(k, e))}` : ''}`;
}
function renderKit(id) {
  const k = (catalogo.bundles || []).find(x => String(x.id) === String(id));
  if (!k) { location.replace('#/'); return; }
  const e = (eligiendoKit[k.id] ||= { tallas: {} });
  const tiers = tiersDeKit(k);
  if (!e.tier && tiers.length === 1) e.tier = tiers[0];
  const pr = precioDeTarjeta(k);
  document.title = `${k.name} · ${nombreTienda()}`;
  const ranuras = ranurasDeKit(k);
  $('content').innerHTML = `
    ${migas([{ texto: 'Inicio', href: '#/' }, { texto: 'Kits', href: '#/c/kits' }, { texto: k.name }])}
    <article class="st-pdp" data-ficha="${esc(k.id)}">
      ${medioKit(k, 'grande')}
      <div class="st-pdp-info">
        ${e.reemplaza ? '<p class="st-convierte">Convirtiendo en kit: revisa las tallas y agrega. Los jerseys sueltos se quitan del pedido.</p>' : ''}
        <p class="st-eyebrow">Uniforme completo · ${ranuras.length} piezas</p>
        <div class="st-pdp-tit"><h1>${esc(k.name)}</h1>${compartir(`k:${k.id}`, k.name)}${corazon(`k:${k.id}`, k.name)}</div>
        <p class="st-pdp-precio" id="stPrecioKit">${e.tier ? money.format(precioDeKit(k, e.tier)) : `${pr.desde ? '<small>Desde</small> ' : ''}${money.format(pr.monto)}`}</p>
        ${(a => a ? `<p class="st-ahorro grande">Ahorras hasta ${money.format(a)} vs. comprar las piezas por separado</p>` : '')(ahorroDeKit(k, catalogo.products))}
        <p class="st-extras" id="stExtrasKit"${notaExtrasKit(k, e) ? '' : ' hidden'}>${notaExtrasKit(k, e)}</p>
        ${tiers.length > 1 ? `<section class="st-bloque${e.falta === 'tier' ? ' falta' : ''}" id="stBloqueTier"><div class="st-bloque-cab"><h2>¿Para quién es?</h2></div>
          <div class="st-segmento" role="radiogroup" aria-label="Para quién es">${tiers.map(t => `<button type="button" role="radio" aria-checked="${e.tier === t}" data-tier="${esc(t)}"${e.tier === t ? ' class="activa"' : ''}>
            <strong>${esc(t)}</strong><small>${money.format(precioDeKit(k, t))}</small></button>`).join('')}</div></section>` : ''}
        ${bloqueTallaKit(k, e)}
        <section class="st-bloque"><div class="st-bloque-cab"><h2>Incluye</h2><span>${e.tallaKit ? `Todo talla ${esc(e.tallaKit)} · cambia la que quieras` : 'Elige la talla de cada pieza'}${tallasDelKit(k, e.tier).length > 1 ? botonGuia(tallasDelKit(k, e.tier)) : ''}</span></div>
          <ul class="st-incluye">${ranuras.map(r0 => {
            // Pieza a elegir (Kit Dúo, 14/10/2026): primero cuál, luego su talla.
            const r = ranuraElegida(r0, e.elegidos);
            if (r0.pool && !r.elegido) return `<li class="st-pieza elige${e.falta === r0.id ? ' falta' : ''}" data-ranura="${esc(r0.id)}">
              <div class="st-pieza-cab">${medio(null, null, r0.nombre, 'mini')}<strong>${esc(r0.nombre)}</strong><span>Elige cuál</span></div>
              <div class="st-tallas fila st-opciones">${(r0.opciones || []).map(o => `<button type="button" class="st-talla" data-pieza-elige="${esc(String(o.id ?? o.product_id))}">${esc(nombreCorto(o.name))}</button>`).join('')}</div></li>`;
            const elegida = r.unica || e.tallas[r.id] || '';
            // Con su talla ya puesta, la pieza se pliega: una línea y "Cambiar".
            const plegada = elegida && !r.unica && !(e.abiertas || {})[r.id];
            return `<li class="st-pieza${e.falta === r.id ? ' falta' : ''}${plegada ? ' plegada' : ''}" data-ranura="${esc(r.id)}">
              <div class="st-pieza-cab">${medio(r.producto?.photoThumbPath, r.producto?.photoBucket, r.nombre, 'mini')}
                <strong>${r0.pool ? `${esc(nombreCorto(r.elegido.name))} <button type="button" class="st-cambia" data-pieza-cambia="1">Cambiar</button>` : esc(r.nombre)}</strong><span class="${elegida ? 'ok' : ''}">${elegida ? `Talla ${esc(elegida)}` : 'Elige talla'}</span>${plegada ? '<button type="button" class="st-cambia st-cambia-talla" data-pieza-abre="1">Cambiar</button>' : ''}</div>
              ${r.unica || !r.tallas.length || plegada ? '' : `<div class="st-tallas fila">${tallasDePieza(r.tallas, e.tier).map(t =>
                `<button type="button" class="st-talla${elegida === t ? ' activa' : ''}" data-pieza-talla="${esc(t)}" aria-pressed="${elegida === t}">${esc(t)}</button>`).join('')}</div>`}
              ${tieneManga(r.producto || { name: r.nombre }) ? `<div class="st-pieza-manga">${botonesManga(e, recargoDe(k), 'data-pieza-manga', (e.mangas || {})[r.id] || e.manga)}</div>` : ''}
            </li>`; }).join('')}</ul></section>
        ${bloquePersonaliza(e, k.name, recargoDe(k), false, k, recargoPersDe(k))}
        ${sellosHtml()}
        ${renglonesDeFicha(k, { kit: true })}
      </div>
    </article>
    ${relacionadosHtml({ tipo: 'kit', item: k })}
    ${barraAgregar(textoAgregarKit(k, e), e.motivo, {
      foto: (f => medio(f?.ruta, f?.bucket, '', 'st-barra-foto'))(fotosDeKit(k)[0]), nombre: k.name,
      ...(e.tier ? { precio: precioDeFichaKit(k, e) } : { precio: pr.monto, desde: pr.desde })
    })}`;
  pintaBarra(false);
  firmaFotos($('content'));
}

/* Guía de tallas (25/10/2026): "¿Qué talla es?" junto a las tallas abre las
   medidas de niño y/o adulto que tenga la prenda. */
function botonGuia(tallas) {
  return tablasPara(tallas).hay ? ' <button type="button" class="st-guia-btn" data-guia>¿Qué talla es?</button>' : '';
}
function abreGuia(tallas) {
  const t = tablasPara(tallas);
  if (!t.hay) return;
  const tabla = (titulo, filas, conEdad) => filas.length ? `<h3>${titulo}</h3><table class="st-guia-tabla"><thead><tr><th>Talla</th>${conEdad ? '<th>Edad aprox.</th>' : ''}<th>Pecho</th><th>Largo</th></tr></thead>
    <tbody>${filas.map(f => `<tr><td><b>${esc(f.talla)}</b></td>${conEdad ? `<td>${esc(f.edad)}</td>` : ''}<td>${f.pecho} cm</td><td>${f.largo} cm</td></tr>`).join('')}</tbody></table>` : '';
  document.getElementById('stGuia')?.remove();
  const capa = document.createElement('div');
  capa.id = 'stGuia'; capa.className = 'st-guia-capa';
  capa.innerHTML = `<div class="st-guia" role="dialog" aria-modal="true" aria-labelledby="stGuiaTit">
    <div class="st-guia-cab"><h2 id="stGuiaTit">¿Qué talla es?</h2><button type="button" class="st-guia-cerrar" data-guia-cerrar aria-label="Cerrar">&times;</button></div>
    <p class="st-guia-como"><b>Cómo medir:</b> con la prenda extendida, <b>pecho</b> de axila a axila y <b>largo</b> del hombro a la orilla.</p>
    ${tabla('Niño', t.nino, true)}${tabla('Adulto', t.adulto, false)}
    <p class="st-guia-tip">${esc(CONSEJO_TALLA)}</p>
    ${MEDIDAS_CONFIRMADAS ? '' : '<p class="st-guia-nota">Medidas aproximadas. Si tienes duda, escríbenos y te ayudamos.</p>'}
    <button type="button" class="st-cta" data-guia-cerrar>Entendido</button></div>`;
  document.body.appendChild(capa);
  const cierra = () => { capa.remove(); document.removeEventListener('keydown', esc_); };
  const esc_ = ev => { if (ev.key === 'Escape') cierra(); };
  capa.addEventListener('click', ev => { if (ev.target === capa || ev.target.closest('[data-guia-cerrar]')) cierra(); });
  document.addEventListener('keydown', esc_);
  capa.querySelector('.st-guia-cerrar').focus();
}
/* Una talla para todo el kit (25/10/2026): casi todas las familias piden la
   misma talla en todas las piezas. Se elige una vez y se pone en cada pieza
   que la tenga; luego se cambia la que haga falta. */
function tallasDelKit(k, tier) {
  const todas = new Set();
  ranurasDeKit(k).forEach(r0 => (r0.tallas || []).forEach(t => todas.add(t)));
  (ranurasDeKit(k).flatMap(r0 => r0.opciones || [])).forEach(o => tallasDe(o).forEach(t => todas.add(t)));
  const g = gruposDeTallas([...todas]);
  const tipo = tier === 'Adulto' ? 'Adulto' : tier ? 'Niño' : null;
  return (tipo && g.some(x => x.etiqueta === tipo) ? g.filter(x => x.etiqueta === tipo) : g).flatMap(x => x.tallas);
}
function bloqueTallaKit(k, e) {
  const conTalla = ranurasDeKit(k).filter(r0 => { const r = ranuraElegida(r0, e.elegidos); return !r.unica && (r.tallas?.length || r0.pool); });
  const tallas = tallasDelKit(k, e.tier);
  if (conTalla.length < 2 || tallas.length < 2) return '';
  return `<section class="st-bloque st-talla-kit"><div class="st-bloque-cab"><h2>Talla para todo el kit</h2><span>Un toque y listo</span></div>
    <div class="st-tallas">${tallas.map(t => `<button type="button" class="st-talla${e.tallaKit === t ? ' activa' : ''}" data-kit-talla="${esc(t)}" aria-pressed="${e.tallaKit === t}">${esc(t)}</button>`).join('')}</div></section>`;
}
function ponTallaKit(k, e, talla) {
  e.tallaKit = talla;
  const tallas = { ...(e.tallas || {}) };
  ranurasDeKit(k).forEach(r0 => {
    const r = ranuraElegida(r0, e.elegidos);
    if (!r.unica && (r.tallas || []).includes(talla)) tallas[r.id] = talla;
  });
  e.tallas = tallas; e.abiertas = {};
  if (e.falta && tallas[e.falta]) { e.falta = null; e.motivo = null; }
}

/* Las tallas de una pieza del kit: primero las del tipo elegido (un kit de
   niño casi siempre lleva tallas de niño), luego las demás. */
function tallasDePieza(tallas, tier) {
  const g = gruposDeTallas(tallas);
  const primero = tier === 'Adulto' ? 'Adulto' : 'Niño';
  return [...g.filter(x => x.etiqueta === primero), ...g.filter(x => x.etiqueta !== primero)].flatMap(x => x.tallas);
}

/* Repinta la misma ficha sin brincar arriba. */
function repinta(fn, id) { const y = window.scrollY; fn(id); window.scrollTo(0, y); }

/* Un solo manejador para todo: las fichas se repintan enteras en cada toque. */
function cablea() {
  const raiz = $('content');
  raiz.addEventListener('click', ev => {
    const ficha = raiz.querySelector('[data-ficha]')?.dataset.ficha;
    const esKit = !!(ficha && (catalogo.bundles || []).some(k => String(k.id) === ficha));
    const t = ev.target;
    if (t.closest('[data-guia]')) {
      if (esKit) { const k = (catalogo.bundles || []).find(x => String(x.id) === ficha); abreGuia(tallasDelKit(k, eligiendoKit[ficha]?.tier)); }
      else abreGuia(tallasDe((catalogo.products || []).find(x => String(x.id) === ficha)));
      return;
    }
    const tk = t.closest('[data-kit-talla]');
    if (tk && ficha) { const k = (catalogo.bundles || []).find(x => String(x.id) === ficha); ponTallaKit(k, eligiendoKit[ficha], tk.dataset.kitTalla); repinta(renderKit, ficha); return; }
    const abre = t.closest('[data-pieza-abre]');
    if (abre && ficha) { const e = eligiendoKit[ficha], r = abre.closest('[data-ranura]').dataset.ranura; e.abiertas = { ...(e.abiertas || {}), [r]: true }; repinta(renderKit, ficha); return; }
    const talla = t.closest('[data-talla]');
    if (talla && ficha) {
      const e = eligiendo[ficha], p = (catalogo.products || []).find(x => String(x.id) === ficha);
      if (admiteVariasTallas(p)) e.cantidades = cambiaCantidadDeTalla(e.cantidades, talla.dataset.talla);
      else e.talla = talla.dataset.talla;
      e.motivo = null; e.falta = null; e.recien = null; repinta(renderProducto, ficha); return;
    }
    const varia = t.closest('[data-varia-cant]');
    if (varia && ficha) {
      const e = eligiendo[ficha];
      e.cantidades = cambiaCantidadDeTalla(e.cantidades, varia.closest('[data-varia]').dataset.varia, Number(varia.dataset.variaCant));
      repinta(renderProducto, ficha); return;
    }
    if (t.closest('[data-otro]') && ficha) {
      const e = esKit ? eligiendoKit[ficha] : eligiendo[ficha];
      e.recien = null;
      repinta(esKit ? renderKit : renderProducto, ficha);
      (esKit ? document.querySelector('[data-ranura]') : $('stBloqueTalla'))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const cant = t.closest('[data-cantidad]');
    if (cant && ficha) { const e = eligiendo[ficha]; e.cantidad = Math.max(1, Math.min(20, (e.cantidad || 1) + Number(cant.dataset.cantidad))); repinta(renderProducto, ficha); return; }
    const manga = t.closest('[data-manga]');
    if (manga && ficha) {
      const e = esKit ? eligiendoKit[ficha] : eligiendo[ficha];
      e.manga = manga.dataset.manga;
      repinta(esKit ? renderKit : renderProducto, ficha); return;
    }
    const tier = t.closest('[data-tier]');
    if (tier && ficha) {
      const e = eligiendoKit[ficha]; e.tier = tier.dataset.tier; e.motivo = null; e.falta = null;
      // Cambiar de niño a adulto deja de tener sentido la talla de todo el kit.
      const k = (catalogo.bundles || []).find(x => String(x.id) === ficha);
      if (e.tallaKit && !tallasDelKit(k, e.tier).includes(e.tallaKit)) { e.tallaKit = null; e.tallas = {}; e.abiertas = {}; }
      repinta(renderKit, ficha); return;
    }
    const pm = t.closest('[data-pieza-manga]');
    if (pm && ficha) {
      const e = eligiendoKit[ficha], r = pm.closest('[data-ranura]').dataset.ranura;
      e.mangas = { ...(e.mangas || {}), [r]: pm.dataset.piezaManga };
      repinta(renderKit, ficha); return;
    }
    const elige = t.closest('[data-pieza-elige]'), cambia = t.closest('[data-pieza-cambia]');
    if ((elige || cambia) && ficha) {
      const e = eligiendoKit[ficha], r = (elige || cambia).closest('[data-ranura]').dataset.ranura;
      const elegidos = { ...(e.elegidos || {}) };
      if (elige) elegidos[r] = elige.dataset.piezaElige; else delete elegidos[r];
      const kit = (catalogo.bundles || []).find(x => String(x.id) === ficha);
      const nueva = ranuraElegida(ranurasDeKit(kit).find(x => x.id === r), elegidos);
      const tallas = { ...(e.tallas || {}) };
      if (tallas[r] && !(nueva.tallas || []).includes(tallas[r])) delete tallas[r];
      if (elige && e.tallaKit && (nueva.tallas || []).includes(e.tallaKit)) tallas[r] = e.tallaKit;
      Object.assign(e, { elegidos, tallas });
      if (e.falta === r) { e.falta = null; e.motivo = null; }
      repinta(renderKit, ficha); return;
    }
    const pieza = t.closest('[data-pieza-talla]');
    if (pieza && ficha) {
      const e = eligiendoKit[ficha], r = pieza.closest('[data-ranura]').dataset.ranura;
      e.tallas = { ...e.tallas, [r]: pieza.dataset.piezaTalla };
      e.abiertas = { ...(e.abiertas || {}), [r]: false };
      if (e.falta === r) { e.falta = null; e.motivo = null; }
      repinta(renderKit, ficha); return;
    }
    if (t.closest('#stAgregar') && ficha) { esKit ? agregaKit(ficha) : agregaProducto(ficha); return; }
    if (t.closest('#stComprarYa') && ficha) { irAPagar = true; esKit ? agregaKit(ficha) : agregaProducto(ficha); setTimeout(() => { irAPagar = false; }, 0); return; }
  });
  // Lo que se escribe se guarda al vuelo: si se toca Agregar sin salir del
  // campo, el nombre ya está.
  // "Usar LEO #24": llena nombre y número del Tanner de la cuenta.
  raiz.addEventListener('click', ev => {
    const u = ev.target.closest('[data-usa-pers]'); if (!u) return;
    const blq = u.closest('.st-bloque');
    [['nombre', u.dataset.n], ['numero', u.dataset.num]].forEach(([c, v]) => { const i = blq?.querySelector(`[data-campo="${c}"]`); if (i && v) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); } });
  });
  raiz.addEventListener('input', ev => {
    const campo = ev.target.dataset?.campo, ficha = raiz.querySelector('[data-ficha]')?.dataset.ficha;
    if (!campo || !ficha) return;
    // El número son dígitos (13/11/2026): alguien escribió "no a" porque la
    // playera era para un papá. Si no lleva número, se deja vacío.
    if (campo === 'numero') ev.target.value = ev.target.value.replace(/\D/g, '').slice(0, 3);
    const e = eligiendo[ficha] || eligiendoKit[ficha];
    if (e) e[campo] = ev.target.value;
    // La playera se redibuja con cada letra.
    if (e && (campo === 'nombre' || campo === 'numero')) { repintaMockup(e); repintaPrecio(ficha); }
  });
}

// Con cargo de nombre y número el precio cambia al escribir: sólo el texto,
// sin repintar la ficha (se perdería el foco del campo).
function repintaPrecio(ficha) {
  const p = (catalogo.products || []).find(x => String(x.id) === String(ficha));
  const k = p ? null : (catalogo.bundles || []).find(x => String(x.id) === String(ficha));
  const boton = $('stAgregar');
  const enBarra = $('stBarraPrecio');
  if (p && boton && !admiteVariasTallas(p)) { boton.innerHTML = textoBoton(textoAgregarProducto(p, eligiendo[ficha])); if (enBarra) enBarra.textContent = money.format(precioAgregarProducto(p, eligiendo[ficha])); }
  const notaP = p && $('stExtrasPieza');
  if (notaP) { notaP.innerHTML = notaExtrasPieza(p, eligiendo[ficha]); notaP.hidden = !notaP.innerHTML; }
  if (k && boton) {
    const e = eligiendoKit[ficha];
    boton.innerHTML = textoBoton(textoAgregarKit(k, e));
    if (enBarra && e.tier) enBarra.textContent = money.format(precioDeFichaKit(k, e));
    const nota = $('stExtrasKit');
    if (nota) { nota.innerHTML = notaExtrasKit(k, e); nota.hidden = !nota.innerHTML; }
  }
}

function falla(e, r, render, id) {
  e.motivo = r.motivo; e.falta = r.falta || null;
  repinta(render, id);
  const objetivo = e.falta === 'talla' ? $('stBloqueTalla') : e.falta === 'tier' ? $('stBloqueTier')
    : e.falta ? document.querySelector(`[data-ranura="${CSS.escape(e.falta)}"]`) : null;
  objetivo?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function agregaProducto(id) {
  const p = (catalogo.products || []).find(x => String(x.id) === String(id));
  if (!p) return;
  const e = eligiendo[id];
  if (admiteVariasTallas(p)) {
    const m = preparaLineasPorTalla(p, { cantidades: e.cantidades, manga: e.manga });
    if (!m.ok) { falla(e, m, renderProducto, id); return; }
    for (const l of m.lineas) carrito = agregaAlCarrito(carrito, l);
    const texto = `${m.piezas} ${m.piezas === 1 ? 'pieza' : 'piezas'} · ${m.lineas.map(l => `${l.cantidad > 1 ? `${l.cantidad} ` : ''}${l.talla}`).join(', ')}`;
    eligiendo[id] = { cantidad: 1, recien: texto };
    actualizaCarrito();
    repinta(renderProducto, id);
    agregado({ foto: fotoMini(p), titulo: p.name, detalle: texto, precio: m.total });
    mide('agregar', { valor: m.total, items: m.lineas.map(itemDeLinea) });
    return;
  }
  const r = preparaLinea(p, { talla: e.talla, cantidad: e.cantidad || 1, nombre: e.nombre, numero: e.numero, manga: e.manga });
  if (!r.ok) { falla(e, r, renderProducto, id); return; }
  carrito = agregaAlCarrito(carrito, r.linea);
  const l = r.linea, quien = [l.personalizationName, l.numero].filter(Boolean).join(' ');
  eligiendo[id] = { cantidad: 1, recien: [quien, l.talla && `talla ${l.talla}`, l.manga === 'larga' && 'manga larga', l.cantidad > 1 && `${l.cantidad} piezas`].filter(Boolean).join(' · ') || p.name };
  actualizaCarrito();
  repinta(renderProducto, id);
  // "Agregar otro" sólo donde tiene sentido: lo que lleva nombre (el del hermano).
  agregado({ foto: fotoMini(p), titulo: p.name, detalle: eligiendo[id].recien === p.name ? '' : eligiendo[id].recien, precio: l.total, otro: aceptaPersonalizacion(p) });
  mide('agregar', { valor: l.total, items: [itemDeLinea(l)] });
}
function agregaKit(id) {
  const k = (catalogo.bundles || []).find(x => String(x.id) === String(id));
  if (!k) return;
  const e = eligiendoKit[id];
  const r = preparaKit(k, { tier: e.tier, tallas: e.tallas || {}, elegidos: e.elegidos || {}, mangas: e.mangas || {}, nombre: e.nombre, numero: e.numero, manga: e.manga });
  if (!r.ok) { falla(e, r, renderKit, id); return; }
  // Convertir: el jersey suelto deja el carrito y se vuelve al pedido.
  const reemplaza = (Array.isArray(e.reemplaza) ? e.reemplaza : e.reemplaza ? [e.reemplaza] : []).filter(k => carrito[k]);
  for (const k of reemplaza) carrito = quitaUnaPieza(carrito, k);
  carrito = agregaAlCarrito(carrito, r.linea);
  eligiendoKit[id] = { tallas: {}, tier: e.tier,
    recien: [k.name, [r.linea.personalizationName, r.linea.numero].filter(Boolean).join(' '), r.linea.tier.toLocaleLowerCase('es-MX')].filter(Boolean).join(' · ') };
  actualizaCarrito();
  if (reemplaza.length) { location.hash = '#/pedido'; setTimeout(() => aviso(`Listo: ahora es ${k.name}`, true), 60); return; }
  repinta(renderKit, id);
  const quien = [r.linea.personalizationName, r.linea.numero].filter(Boolean).join(' ');
  agregado({ foto: medioKit(k, 'st-ag-foto'), titulo: k.name, detalle: [r.linea.tier, quien].filter(Boolean).join(' · '), precio: r.linea.total, otro: true });
  mide('agregar', { valor: r.linea.total, items: [itemDeLinea(r.linea)] });
}

/* ---------- Confirmar ----------
 * Aquí sí se piden los datos, y sólo aquí: ya hay algo que comprar. */

/* El renglón del resumen (27/10/2026). Presidencia, con el carrito de Nike:
   foto, qué es, cuántos y cuánto. Con una pieza, el menos se vuelve bote de
   basura (quitar es el mismo gesto); lo personalizado no cambia de cantidad,
   sólo se quita. El corazón lo guarda para después. */
const ICONO_BOTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.8h6V7M6.5 7l1 12.2h9L17.5 7M10 10.5v5.5M14 10.5v5.5"/></svg>';
function renglonDelPedido(llave, l) {
  const eligio = l.kind === 'bundle' && l.conEleccion
    ? (l.piezas || []).map(x => `${nombreCorto(x.nombre)}${x.talla ? ` ${x.talla}` : ''}${x.manga === 'larga' ? ' manga larga' : ''}`).join(', ') : null;
  const detalle = [eligio, detalleDeLinea(l)].filter(Boolean).join(' · ');
  const fav = l.kind === 'bundle' ? `k:${l.bundleId}` : `p:${l.productId}`;
  const cambia = cambiaCantidad(l), uno = Number(l.cantidad || 1) <= 1;
  const quita = `<button type="button" class="st-co-bote" data-quita="${esc(llave)}" aria-label="Quitar ${esc(l.nombreProducto)}">${ICONO_BOTE}</button>`;
  const cantidad = cambia
    ? `<div class="st-cantidad mini st-co-cant">${uno ? quita : '<button type="button" data-co-cant="-1" aria-label="Uno menos">&minus;</button>'}<output>${l.cantidad}</output><button type="button" data-co-cant="1" aria-label="Uno más">+</button></div>`
    : quita;
  return `<div class="fam-mov st-co-linea" data-co-linea="${esc(llave)}">${fotoDeLinea(l)}
    <div class="st-co-linea-txt"><strong>${esc(l.nombreProducto)}</strong>${detalle ? `<span>${esc(detalle)}</span>` : ''}
      <div class="st-co-linea-acc">${cantidad}${corazon(fav, l.nombreProducto)}</div></div>
    <b class="st-co-linea-precio">${money.format(Number(l.total || 0))}</b></div>`;
}
function resumen() {
  const lineas = Object.entries(carrito);
  const sub = totalDelCarrito(carrito), desc = codigo?.ok ? descuentoDeCodigo(codigo, carrito, sub) : 0;
  const regalo = codigo?.ok && codigo.kind === 'regalo'
    ? `<div class="carrito-regalo"><span>${esc(codigo.giftName || 'Regalo')} <small>de regalo · código ${esc(codigo.code)}</small></span><strong>$0</strong></div>` : '';
  const n = piezasDelCarrito(carrito);
  const cuentas = `<div class="st-co-cuentas"><div class="carrito-sub"><span>Subtotal · ${n} ${n === 1 ? 'pieza' : 'piezas'}</span><span>${money.format(sub)}</span></div>
    ${desc > 0 ? `<div class="carrito-desc"><span>Código ${esc(codigo.code)}</span><span>−${money.format(desc)}</span></div>` : ''}
    <div class="carrito-sub st-co-entrega"><span>Entrega <small>recoges en el club</small></span><span>Gratis</span></div></div>`;
  return `<section class="carrito-lista">${lineas.map(([k, l]) => renglonDelPedido(k, l)).join('')}${regalo}
    ${cuentas}<div class="carrito-total"><span>Total</span><strong>${money.format(Math.max(0, sub - desc))}</strong></div></section>${sugiereKits()}`;
}
/* "¿Tienes un código?": se escribe, se valida con el servidor y dice qué hace
   (o por qué no). Si cambia el carrito se vuelve a validar: la compra mínima
   puede dejar de cumplirse. */
function cajaCodigo() {
  const ok = codigo?.ok;
  const desc = ok ? descuentoDeCodigo(codigo, carrito) : 0;
  return `<section class="st-codigo${ok ? ' aplicado' : ''}" aria-label="Código">
    ${ok ? `<p class="st-codigo-ok"><b>${esc(codigo.code)}</b><span>${esc(textoAplicado(codigo, desc, n => money.format(n)))}</span></p>
      <button type="button" class="st-codigo-quita" data-codigo-quita>Quitar</button>`
    : `<label class="st-codigo-campo"><span>¿Tienes un código?</span>
        <span class="st-codigo-fila"><input id="stCodigo" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" value="${esc(codigoEscrito)}" placeholder="CÓDIGO">
        <button type="button" data-codigo-aplica>Aplicar</button></span></label>
      ${codigo && !codigo.ok ? `<p class="st-codigo-mal" role="alert">${esc(codigo.motivo || 'Ese código no se puede usar.')}</p>` : ''}`}
  </section>`;
}
async function aplicaCodigo(texto, { silencio = false } = {}) {
  const code = normalizaCodigo(texto);
  codigoEscrito = code;
  try { code ? sessionStorage.setItem('tiendaCodigo', code) : sessionStorage.removeItem('tiendaCodigo'); } catch {}
  if (!code) { codigo = null; return pintaCodigo(); }
  if (!codigoValido(code)) { codigo = { ok: false, motivo: 'Ese código no existe. Revisa cómo se escribe.' }; return pintaCodigo(); }
  try {
    codigo = await rpc('v2_public_check_code', { club_key: CLUB_KEY, code, subtotal: totalDelCarrito(carrito) });
  } catch (err) {
    codigo = silencio ? null : { ok: false, motivo: /too many/i.test(err?.message || '') ? 'Demasiados intentos. Espera un rato.' : 'No se pudo revisar el código.' };
  }
  pintaCodigo();
}
function pintaCodigo() {
  if ($('stCodigoCaja')) $('stCodigoCaja').innerHTML = cajaCodigo();
  refrescaResumen();
}
// Lo que se va a pagar, ya con el código.
function totalAPagar() {
  const sub = totalDelCarrito(carrito);
  return Math.max(0, sub - (codigo?.ok ? descuentoDeCodigo(codigo, carrito, sub) : 0));
}
/* Pagar al confirmar (11/11/2026): si el club cobra en línea, se elige cómo
   pagar ANTES de confirmar; con tarjeta u OXXO se abre Mercado Pago en el
   mismo toque, sin pasar por el recibo. */
let comoPaga = 'linea';
const pagaEnLineaAlConfirmar = () => !!pagoInfo?.online && comoPaga === 'linea';
function textoConfirmar() { return `${pagaEnLineaAlConfirmar() ? 'Confirmar y pagar' : 'Confirmar pedido'} · ${money.format(totalAPagar())}`; }
function comoPagaHtml() {
  if (!pagoInfo?.online) return '';
  return `<fieldset class="st-co-card st-como-paga"><legend class="st-co-tit">¿Cómo pagas?</legend>
    <div class="st-como-paga-opc" role="radiogroup" aria-label="Cómo pagas">${[['linea', 'Tarjeta u OXXO', 'Con Mercado Pago, ahora mismo'], ['despues', 'Transferencia o en taquilla', 'Te damos la CLABE y tu referencia']].map(([k, t, d]) => `<button type="button" role="radio" data-como-paga="${k}" aria-checked="${comoPaga === k}" class="${comoPaga === k ? 'activa' : ''}"><b>${t}</b><small>${d}</small></button>`).join('')}</div></fieldset>`;
}
function refrescaResumen() {
  if ($('resumenCarrito')) { $('resumenCarrito').innerHTML = resumen(); firmaFotos($('resumenCarrito')); }
  const b = $('submitOrder'); if (b && !b.disabled) b.textContent = textoConfirmar();
}
/* ¿Lo conviertes en kit? Un jersey suelto que también viene en un kit lo
   dice: qué más incluye y cuánto más cuesta. Convertir abre el kit ya lleno. */
function sugiereKits() {
  const s = sugerenciasDeKit(carrito, catalogo.bundles || []);
  if (!s.length) return '';
  return `<section class="st-sugiere" aria-label="Conviértelo en kit">${s.map(x => `<article class="st-sugiere-kit${x.diferencia < 0 ? ' ahorro' : ''}">
      <div><strong>${x.linea.personalizationName ? `${esc(x.linea.personalizationName)}${x.linea.numero ? ` #${esc(x.linea.numero)}` : ''}` : 'Arma el kit'}</strong>
      <span>${esc(textoSugerencia(x, n => money.format(n)))}</span></div>
      <button type="button" class="st-sugiere-btn" data-convierte="${esc(x.llave)}" data-kit-id="${esc(x.kit.id)}">Convertir en kit</button></article>`).join('')}</section>`;
}
function convierteEnKit(llave, kitId) {
  const x = sugerenciasDeKit(carrito, catalogo.bundles || []).find(v => v.llave === llave && String(v.kit.id) === String(kitId));
  if (!x) return;
  eligiendoKit[x.kit.id] = { ...x.opciones, tallas: { ...x.opciones.tallas }, reemplaza: x.llaves };
  location.hash = `#/k/${encodeURIComponent(x.kit.id)}`;
}

/* ¿Le agregas algo más? Justo antes de los datos: ya decidió comprar.
   Carrusel (26/10/2026). Presidencia: "se ve distinto porque se ve lo de
   escoge talla... yo haría un carrusel que se viera más chido". Todas las
   tarjetas son iguales: foto, nombre, precio y UN botón. Lo de talla única
   entra de un toque; lo que tiene tallas abre un panel con las tallas como
   botones grandes; lo que lleva nombre va a su ficha. */
function extrasAntesDePagar() {
  const l = sugerenciasAntesDePagar(catalogo.products || [], carrito, { max: 8 });
  if (!l.length) return '';
  return `<section class="st-extra" aria-label="Agrega algo más"><div class="st-extra-cab"><div><h2>¿Le agregas algo más?</h2><span>Va en el mismo pedido</span></div>
    ${l.length > 2 ? '<div class="st-extra-flechas"><button type="button" data-extra-mueve="-1" aria-label="Ver anteriores">&lsaquo;</button><button type="button" data-extra-mueve="1" aria-label="Ver siguientes">&rsaquo;</button></div>' : ''}</div>
    <div class="st-extra-fila">${l.map(p => {
      // Un solo camino para todo (27/10/2026): "si queremos agregar el de
      // la cabra te manda a escoger la talla, y en los jerseys no... haz que
      // sean iguales". Lo que pide algo (talla, nombre) abre el mismo panel.
      const pide = (!tallaUnica(p) && tallasDe(p).length > 0) || aceptaPersonalizacion(p);
      const boton = `<button type="button" class="st-extra-btn" data-extra-agrega>${pide ? 'Elegir talla' : 'Agregar'}</button>`;
      return `<article class="st-extra-card" data-extra="${esc(p.id)}">${medioProducto(p)}
        <div class="st-extra-txt"><strong>${esc(p.name)}</strong><span class="st-precio">${(et => `${et.desde ? '<small>Desde</small> ' : ''}${money.format(et.monto)}`)(precioDeEtiqueta(p))}</span>${boton}</div></article>`;
    }).join('')}</div></section>`;
}
/* Agregar desde el listado (22/12/2026). Presidencia: "no hay botón para
   agregar al pedido desde este menú". Con talla única y sin nombre, entra
   directo; si hay que elegir talla (o lleva nombre y número), sale el mismo
   panel rápido de "Agrega algo más", sin salir del listado. */
function agregaDesdeTarjeta(id) {
  const p = (catalogo.products || []).find(x => String(x.id) === String(id));
  if (!p) return;
  if ((!tallaUnica(p) && tallasDe(p).length) || aceptaPersonalizacion(p)) { abreTallaRapida(p, sumaDesdeTarjeta); return; }
  sumaDesdeTarjeta(p, {});
}
function sumaDesdeTarjeta(p, opciones) {
  const r = preparaLinea(p, { ...opciones, cantidad: 1 });
  if (!r.ok) return r;
  carrito = agregaAlCarrito(carrito, r.linea);
  actualizaCarrito();
  if (document.querySelector('.st-seccion')) pintaBarra(true);
  const l = r.linea, quien = [l.personalizationName, l.numero].filter(Boolean).join(' ');
  agregado({ foto: fotoMini(p), titulo: p.name, detalle: [quien, l.talla && !tallaUnica(p) && `talla ${l.talla}`, l.manga === 'larga' && 'manga larga'].filter(Boolean).join(' · '), precio: l.total });
  mide('agregar', { valor: l.total, items: [itemDeLinea(l)] });
  return r;
}
function agregaExtra(card) {
  const p = (catalogo.products || []).find(x => String(x.id) === card.dataset.extra);
  if (!p) return;
  if ((!tallaUnica(p) && tallasDe(p).length) || aceptaPersonalizacion(p)) { abreTallaRapida(p); return; }
  sumaExtra(p, {});
}
function sumaExtra(p, opciones) {
  const r = preparaLinea(p, { ...opciones, cantidad: 1 });
  if (!r.ok) return r;
  carrito = agregaAlCarrito(carrito, r.linea);
  actualizaCarrito();
  mide('agregar', { valor: r.linea.total, items: [itemDeLinea(r.linea)] });
  refrescaResumen();
  $('stExtras').innerHTML = extrasAntesDePagar();
  firmaFotos($('stExtras'));
  if (codigo) aplicaCodigo(codigo.code || codigoEscrito, { silencio: true });
  aviso(`Agregado · ${p.name}${r.linea.talla && !tallaUnica(p) ? ` talla ${r.linea.talla}` : ''}`);
  return r;
}
/* El panel del carrusel: la talla en botones grandes y, si la prenda lo
   lleva, nombre, número y manga, con el precio que cambia al elegir. Lo
   mismo para una playera que para un jersey: un solo camino. */
function abreTallaRapida(p, alAgregar = sumaExtra) {
  document.getElementById('stTallaRapida')?.remove();
  const tallas = tallasDe(p), unica = tallaUnica(p), pers = aceptaPersonalizacion(p), manga = llevaManga(p);
  const e = { talla: unica || null, nombre: '', numero: '', manga: 'corta' };
  const capa = document.createElement('div');
  capa.id = 'stTallaRapida'; capa.className = 'st-guia-capa';
  const precio = () => precioDeProducto(p, e.talla || unica) + (manga && e.manga === 'larga' ? recargoDe(p) : 0)
    + (pers && llevaEstampado(e) ? recargoPersDe(p) : 0);
  const pinta = () => {
    capa.innerHTML = `<div class="st-guia st-talla-rapida" role="dialog" aria-modal="true" aria-labelledby="stTallaTit">
      <div class="st-guia-cab"><h2 id="stTallaTit">${pers ? 'Arma tu jersey' : 'Elige la talla'}</h2><button type="button" class="st-guia-cerrar" data-tr-cerrar aria-label="Cerrar">&times;</button></div>
      <div class="st-tr-prod">${medioProducto(p)}<div><strong>${esc(p.name)}</strong><span>${precioNinoDe(p) ? `Niño ${money.format(precioDeProducto(p, '10'))} · Adulto ${money.format(Number(p.price || 0))}` : money.format(Number(p.price || 0))}</span></div></div>
      ${unica ? '' : `<div class="st-tr-tit"><b>Talla</b>${tablasPara(tallas).hay ? '<button type="button" class="st-guia-btn" data-tr-guia>¿Qué talla es?</button>' : ''}</div>
      ${botonesTalla(tallas, e.talla, 'data-talla-rapida')}`}
      ${pers ? `<div class="st-tr-tit"><b>Nombre y número</b><span>${esc(recargoPersDe(p) ? `Opcional · +${money.format(recargoPersDe(p))}` : 'Opcional')}</span></div>
        <div class="st-perso"><label><span>Nombre en la espalda</span><input data-tr-campo="nombre" maxlength="20" autocomplete="off" autocapitalize="characters" value="${esc(e.nombre)}" placeholder="LEO"></label>
        <label class="num"><span>Número <small>opcional</small></span><input data-tr-campo="numero" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="${esc(e.numero)}" placeholder="10"></label></div>` : ''}
      ${manga ? `<div class="st-tr-tit"><b>Manga</b></div>${botonesManga(e, recargoDe(p), 'data-tr-manga')}` : ''}
      <p class="st-motivo" role="alert">${esc(e.motivo || '')}</p>
      <button type="button" class="st-cta" data-tr-agrega>${e.talla || unica ? `Agregar · ${money.format(precio())}` : 'Elige la talla'}</button></div>`;
    firmaFotos(capa);
  };
  const precioEnBoton = () => { const b = capa.querySelector('[data-tr-agrega]'); if (b && (e.talla || unica)) b.textContent = `Agregar · ${money.format(precio())}`; };
  pinta();
  document.body.appendChild(capa);
  const cierra = () => { capa.remove(); document.removeEventListener('keydown', esc_); };
  const esc_ = ev => { if (ev.key === 'Escape') cierra(); };
  capa.addEventListener('click', ev => {
    if (ev.target === capa || ev.target.closest('[data-tr-cerrar]')) { cierra(); return; }
    if (ev.target.closest('[data-tr-guia]')) { abreGuia(tallas); return; }
    const t = ev.target.closest('[data-talla-rapida]');
    if (t) { e.talla = t.dataset.tallaRapida; e.motivo = ''; pinta(); return; }
    const m = ev.target.closest('[data-tr-manga]');
    if (m) { e.manga = m.dataset.trManga; pinta(); return; }
    if (ev.target.closest('[data-tr-agrega]')) {
      if (!e.talla && !unica) { e.motivo = 'Elige la talla.'; pinta(); return; }
      const r = alAgregar(p, { talla: e.talla, nombre: e.nombre, numero: e.numero, manga: e.manga });
      if (r && !r.ok) { e.motivo = r.motivo; pinta(); return; }
      cierra();
    }
  });
  capa.addEventListener('input', ev => {
    const c = ev.target.dataset?.trCampo; if (!c) return;
    if (c === 'numero') ev.target.value = ev.target.value.replace(/\D/g, '').slice(0, 3);
    e[c] = ev.target.value; precioEnBoton();
  });
  document.addEventListener('keydown', esc_);
  capa.querySelector('[data-talla-rapida], [data-tr-agrega]')?.focus();
}
function cableaExtras() {
  $('stExtras').addEventListener('click', e => {
    const b = e.target.closest('[data-extra-agrega]'); if (b) { agregaExtra(b.closest('[data-extra]')); return; }
    const m = e.target.closest('[data-extra-mueve]');
    if (m) { const fila = $('stExtras').querySelector('.st-extra-fila'); fila?.scrollBy({ left: Number(m.dataset.extraMueve) * fila.clientWidth * 0.8, behavior: 'smooth' }); }
  });
}

function renderCheckout() {
  if (!piezasDelCarrito(carrito)) { location.replace('#/'); return; }
  pintaBarra(false);
  document.title = `Tu pedido · ${nombreTienda()}`;
  /* El pedido (27/10/2026). Presidencia: "estos checkbox están horribles...
     rediséñalo como un experto en UX". En compu, dos columnas: a la
     izquierda lo que se llena (algo más, tus datos, aceptar) y a la derecha
     el resumen fijo con el código y el total. En el celular, una sola
     columna: el resumen arriba y la letra chica hasta abajo. El botón dice
     el total, para que nadie confirme a ciegas. */
  $('content').innerHTML = `<a class="st-volver" href="#/" id="volver">‹ Seguir comprando</a>
    <h1 class="st-titulo">Tu pedido</h1>
    <div class="st-co">
      <aside class="st-co-lado">
        <section class="st-co-card st-co-resumen" aria-label="Resumen"><h2 class="st-co-tit">Resumen</h2>
          <div id="resumenCarrito">${resumen()}</div>
          <div id="stCodigoCaja">${cajaCodigo()}</div></section>
        <div class="st-co-info">${infoDeCompra()}</div>
      </aside>
      <div class="st-co-main">
        <div id="stExtras">${extrasAntesDePagar()}</div>
        <form id="orderForm" class="st-form st-co-form" novalidate>
          <section class="st-co-card" id="stTannerCard"><h2 class="st-co-tit">¿Para qué Tanner es?<small>Así lo ligamos a su cuenta y nunca se cobra doble.</small></h2>
            <div class="st-segmento st-para" role="radiogroup" aria-label="Para quién es el pedido">
              ${[['tanner', 'Para un Tanner'], ['no_tanner', 'No es para un Tanner']].map(([k, t]) => `<button type="button" role="radio" data-para="${k}" aria-checked="${paraQuien === k}" class="${paraQuien === k ? 'activa' : ''}"><strong>${t}</strong></button>`).join('')}
            </div>
            <div id="stTannerCampos" class="st-co-campos${paraQuien === 'tanner' ? '' : ' hidden'}">
              ${familia ? `<div class="st-mis-tanners" id="stMisTanners" role="radiogroup" aria-label="Tu Tanner">${familia.players.map((p, i) => `<button type="button" role="radio" data-mi-tanner="${i}" aria-checked="false"><b>${esc(p.nombre)}</b><small>${esc([p.categoria, p.numero && `#${p.numero}`].filter(Boolean).join(' · ') || 'Tanner')}</small></button>`).join('')}</div>` : ''}
              ${familia ? '' : `<a class="st-entra-familia" href="/familias/?volver=${encodeURIComponent(location.pathname + location.search)}"><b>¿Ya tienes cuenta de familia?</b><span>Entra y tu Tanner aparece solo, con su categoría y número.</span></a>`}
              <label class="st-campo"><span>Nombre y apellido del Tanner</span><input id="tannerNombre" maxlength="120" autocomplete="off" autocapitalize="words" placeholder="Ej. Leo Ávila"></label>
              <label class="st-campo"><span>Categoría <em>opcional</em></span><input id="tannerCategoria" maxlength="20" autocomplete="off" placeholder="Ej. T10"></label>
              <small class="st-tanner-ayuda">¿Es nuevo o todavía no tiene cuenta? Escríbelo igual, nosotros lo ligamos. Si es para hermanos, sepáralos con coma.</small>
            </div>
          </section>
          <section class="st-co-card"><h2 class="st-co-tit">Tus datos<small>Te avisamos por WhatsApp cuando esté listo.</small></h2>
            <div class="st-co-campos">
              <label class="st-campo"><span>Nombre de quien recibe</span><input id="customerName" minlength="2" maxlength="120" required autocomplete="name" placeholder="Nombre y apellido"></label>
              ${phoneMarkup()}
              <label class="st-campo"><span>Correo <em>opcional</em></span><input id="customerEmail" type="email" autocomplete="email" maxlength="254" placeholder="tu@correo.com"></label>
              <details class="st-co-nota"><summary>Agregar un comentario</summary>
                <textarea id="orderNotes" rows="2" maxlength="500" placeholder="Algo que debamos saber (opcional)"></textarea></details>
            </div></section>
          ${comoPagaHtml()}
          <fieldset class="st-co-card st-acepto"><legend class="st-co-tit">Antes de confirmar</legend>
            <!-- Una sola casilla (11/11/2026): antes eran dos obligatorias. -->
            <label class="st-check"><input id="orderDataConsent" type="checkbox" required>
              <span>Acepto el <a href="/aviso-de-privacidad/" target="_blank" rel="noopener">aviso de privacidad</a> (${esc(clubNombre || 'el club')} usa mis datos sólo para mi pedido, el pago y la entrega) y que tengo <b>${DIAS_PARA_RECOGER} días</b> para recoger mi pedido desde que me avisen que llegó.</span></label>
            <small class="st-acepto-version">Aviso de privacidad ${PRIVACY_NOTICE_VERSION}</small>
          </fieldset>
          <div id="formMessage" class="message hidden"></div>
          <button id="submitOrder" class="st-cta st-co-confirmar" type="submit">${textoConfirmar()}</button>
          <p class="st-co-seguro" id="stCoSeguro">${pagaEnLineaAlConfirmar() ? 'Al confirmar se abre Mercado Pago para pagar.' : 'Al confirmar ves la CLABE y tu referencia para pagar.'}</p>${corteHtml()}
        </form>
      </div>
    </div>`;
  wirePhone();
  prellenaFamilia();
  document.querySelector('.st-como-paga')?.addEventListener('click', e => {
    const b = e.target.closest('[data-como-paga]'); if (!b) return;
    comoPaga = b.dataset.comoPaga;
    document.querySelectorAll('[data-como-paga]').forEach(x => { const on = x === b; x.classList.toggle('activa', on); x.setAttribute('aria-checked', String(on)); });
    refrescaResumen();
    if ($('stCoSeguro')) $('stCoSeguro').textContent = pagaEnLineaAlConfirmar() ? 'Al confirmar se abre Mercado Pago para pagar.' : 'Al confirmar ves la CLABE y tu referencia para pagar.';
  });
  $('stTannerCard').onclick = e => {
    const b = e.target.closest('[data-para]'); if (!b) return;
    paraQuien = b.dataset.para;
    $('stTannerCard').querySelectorAll('[data-para]').forEach(x => { const on = x === b; x.classList.toggle('activa', on); x.setAttribute('aria-checked', String(on)); });
    $('stTannerCampos').classList.toggle('hidden', paraQuien !== 'tanner');
    if (paraQuien === 'tanner') { if (familia) prellenaFamilia(); else $('tannerNombre').focus(); }
  };
  // Quitar un renglón no borra lo que ya se escribió en el formulario.
  $('resumenCarrito').onclick = e => {
    const cv = e.target.closest('[data-convierte]');
    if (cv) { convierteEnKit(cv.dataset.convierte, cv.dataset.kitId); return; }
    const f = e.target.closest('[data-fav]'); if (f) { alternaFav(f.dataset.fav); return; }
    const q = e.target.closest('[data-quita]'), c = e.target.closest('[data-co-cant]');
    if (q) carrito = quitaDelCarrito(carrito, q.dataset.quita);
    else if (c) carrito = cambiaCantidadEnCarrito(carrito, c.closest('[data-co-linea]').dataset.coLinea, Number(c.dataset.coCant));
    else return;
    actualizaCarrito();
    trasCambioDeCarrito();
  };
  $('orderForm').addEventListener('submit', submit);
  $('stCodigoCaja').addEventListener('click', e => {
    if (e.target.closest('[data-codigo-aplica]')) aplicaCodigo($('stCodigo')?.value);
    if (e.target.closest('[data-codigo-quita]')) { codigo = null; aplicaCodigo(''); }
  });
  $('stCodigoCaja').addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.id === 'stCodigo') { e.preventDefault(); aplicaCodigo(e.target.value); }
  });
  // Llegó con la liga del embajador: el código ya va puesto.
  if (codigoEscrito && !codigo) aplicaCodigo(codigoEscrito, { silencio: true });
  else if (codigo) aplicaCodigo(codigo.code || codigoEscrito, { silencio: true });
  cableaExtras();
  firmaFotos($('stExtras'));
  firmaFotos($('resumenCarrito'));
}

/* ---------- Rutas ---------- */
let rutaPrevia = '';
function ruta() {
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b] = h.split('/');
  const cambia = h !== rutaPrevia; rutaPrevia = h;
  if (a === 'embajador' && b) renderEmbajador(decodeURIComponent(b));
  else if (a === 'confirma' && b) renderConfirma(decodeURIComponent(b));
  else if (a === 'p' && b) renderProducto(decodeURIComponent(b));
  else if (a === 'k' && b) renderKit(decodeURIComponent(b));
  else if (a === 'pedido') renderCheckout();
  else if (a === 'mis-pedidos') renderMisPedidos();
  else if (a === 'rastreo' && b) renderRastreo(decodeURIComponent(b));
  else if (a === 'rastrear') renderRastrear();
  else if (a === 'recibo' && b) renderRecibo(decodeURIComponent(b));
  else renderTienda(a === 'c' ? decodeURIComponent(b || '') : '');
  armaCarrusel();
  if (cambia) {
    window.scrollTo(0, 0); cierraAviso(); cierraMini();
    // Ver producto e iniciar el pedido: una vez por visita a la página.
    const p = a === 'p' && (catalogo.products || []).find(x => String(x.id) === decodeURIComponent(b || ''));
    const k = a === 'k' && (catalogo.bundles || []).find(x => String(x.id) === decodeURIComponent(b || ''));
    if (p) mide('ver', { valor: Number(p.price || 0), items: [{ id: `p:${p.id}`, nombre: p.name, precio: Number(p.price || 0) }] });
    if (k) mide('ver', { valor: Number(k.price_adult || 0), items: [{ id: `k:${k.id}`, nombre: k.name, precio: Number(k.price_adult || 0) }] });
    if (a === 'pedido' && piezasDelCarrito(carrito)) mide('pagar', { valor: totalAPagar(), items: itemsDelCarrito() });
  }
}
function cierraAviso() { clearTimeout(avisoTimer); const el = $('stAviso'); el.classList.remove('entra'); el.hidden = true; }

function setMessage(t = '', type = 'error') {
  const e = $('formMessage'); if (!e) return;
  e.textContent = t; e.dataset.type = type; e.classList.toggle('hidden', !t);
  if (t) e.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function submit(e) {
  e.preventDefault();
  setMessage();
  // Lo que falta se dice y se señala ahí mismo, en orden de arriba abajo.
  document.querySelectorAll('.st-falta').forEach(x => x.classList.remove('st-falta'));
  const falta = (el, t) => { el?.closest('.st-campo, .st-check, .phone-widget')?.classList.add('st-falta'); el?.focus?.({ preventScroll: true }); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return setMessage(t); };
  const tannerNombre = ($('tannerNombre')?.value || '').trim().replace(/\s+/g, ' ');
  if (paraQuien === 'tanner' && !/\S{2,}\s+\S{2,}/.test(tannerNombre)) return falta($('tannerNombre'), 'Escribe nombre y apellido del Tanner (o elige "No es para un Tanner").');
  if ($('customerName').value.trim().length < 2) return falta($('customerName'), 'Escribe el nombre de quien recibe.');
  if (!$('orderDataConsent').checked) return falta($('orderDataConsent'), `Acepta el aviso de privacidad y los ${DIAS_PARA_RECOGER} días para recoger para confirmar tu pedido.`);
  const btn = $('submitOrder');
  let phone;
  try { phone = validatePhone(true); } catch (err) { return falta($('customerPhone'), err.message); }
  btn.disabled = true; btn.textContent = 'Guardando…';
  const consent = { dataAccepted: true, privacyNoticeVersion: PRIVACY_NOTICE_VERSION, acceptedAt: acceptedAt(), source: 'public-web', pickupDays: DIAS_PARA_RECOGER, pickupAccepted: true };
  const comun = {
    club_key: CLUB_KEY,
    customer_name: $('customerName').value.trim(),
    customer_phone: phone,
    customer_email: $('customerEmail').value.trim() || null,
    notes: $('orderNotes').value.trim() || null,
    consent
  };
  // El mismo formato de línea que el portal de familias (portal_place_order).
  const items = Object.values(carrito).map(l => l.kind === 'bundle'
    ? { kind: 'bundle', bundleId: l.bundleId, tier: l.tier,
        personalizationName: l.personalizationName || null, number: l.numero || null, sleeve: l.manga || null,
        pieces: (l.piezas || []).map(pz => ({ productId: pz.productId, talla: pz.talla || null, ...(pz.manga ? { sleeve: pz.manga } : {}) })) }
    : { kind: 'product', productId: l.productId, quantity: l.cantidad || 1, talla: l.talla || null,
        personalizationName: l.personalizationName || null, number: l.numero || null, sleeve: l.manga || null });
  // El código viaja como una línea más; el servidor lo vuelve a validar.
  if (codigo?.ok) items.push({ kind: 'code', code: codigo.code });
  try {
    const tanner = paraQuien === 'tanner'
      ? { tipo: 'tanner', nombre: tannerNombre, categoria: ($('tannerCategoria')?.value || '').trim() || null }
      : { tipo: 'no_tanner' };
    let result;
    try { result = await rpc('v2_public_cart_order', { ...comun, items, tanner }); }
    catch (err) {
      // Sin h52 la base no conoce "tanner": el nombre va en la nota y se liga a mano.
      if (!/PGRST202|schema cache|Could not find the function/i.test(`${err?.code || ''} ${err?.message || ''}`)) throw err;
      const para = tanner.tipo === 'tanner' ? `Para el Tanner: ${tanner.nombre}${tanner.categoria ? ` (${tanner.categoria})` : ''}` : 'No es para un Tanner';
      result = await rpc('v2_public_cart_order', { ...comun, notes: [para, comun.notes].filter(Boolean).join(' · '), items });
    }
    mide('compra', { valor: Number(result?.total || 0), folio: result?.folio, items: itemsDelCarrito() });
    const lineas = lineasDeRecibo(carrito);
    carrito = {};
    codigo = null; codigoEscrito = '';
    try { sessionStorage.removeItem('tiendaCodigo'); } catch {}
    actualizaCarrito();
    renderListo(result, comun.customer_name, lineas);
    if (pagaEnLineaAlConfirmar() && result?.id && result?.folio && Number(result?.total || 0) > 0) pagaEnLinea({ id: result.id, folio: result.folio });
  } catch (err) {
    setMessage(err.message || 'No se pudo enviar el pedido.');
    btn.disabled = false; btn.textContent = textoConfirmar();
  }
}

/* ---------- Pedido recibido ----------
 * Antes terminaba en "te contactamos por WhatsApp para el pago": la familia
 * se quedaba esperando sin saber a qué cuenta pagar. Ahora sale cómo pagar,
 * con el folio como referencia, y un botón que le manda el comprobante al
 * club por WhatsApp. */
/* ---------- La liga del embajador (26/10/2026, h46) ----------
 * "Que vea sus ventas y que gane algo": cuántas compras con su código, cuánto
 * va y su premio, sin nombres de clientes. Y el botón para compartirlo. */
/* QR de entrega (11/11/2026): lleva a /pedidos/?pedido=<folio>. Quien
   entrega lo escanea con la cámara del teléfono y se abre el pedido en
   TannerOS (con su sesión del club). Para la familia es sólo un código. */
async function pintaQrEntrega() {
  const box = $('stQrEntrega'); if (!box) return;
  try {
    const { default: qrcode } = await import('/vendor/qrcode.mjs');
    const q = qrcode(0, 'M'); q.addData(`${location.origin}/pedidos/?pedido=${encodeURIComponent(box.dataset.folio)}`); q.make();
    box.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  } catch { box.closest('.st-qr')?.remove(); }
}
/* La familia confirma en un toque (11/11/2026, h87). La liga llega en el
   WhatsApp del club: ve lo que pidió y toca "Sí, todo está bien" o dice qué
   cambiar. Sin datos personales: folio, primer nombre y las piezas. */
async function renderConfirma(token, recien = null) {
  pintaBarra(false);
  document.title = `Confirma tu pedido · ${nombreTienda()}`;
  if (!recien) $('content').innerHTML = '<p class="muted st-emb-cargando">Cargando tu pedido…</p>';
  let d = recien;
  if (!d) { try { d = await rpc('v2_public_order_to_confirm', { token }); } catch { d = null; } }
  if (!d) {
    $('content').innerHTML = `<div class="empty-state"><h2>Esta liga ya no sirve</h2>
      <p class="muted">Escríbele al club por WhatsApp y te ayudamos.</p><a class="st-cta" href="#/">Ir a la tienda</a></div>`;
    return;
  }
  const lineas = (d.items || []).map(i => `<li><strong>${Number(i.cantidad || 1) > 1 ? `${Number(i.cantidad)} × ` : ''}${esc(i.descripcion || '')}</strong>
    <span>${esc([i.talla && `Talla ${i.talla}`, i.manga === 'larga' ? 'Manga larga' : i.manga === 'corta' ? 'Manga corta' : '', i.nombre && `Nombre ${String(i.nombre).toUpperCase()}`, i.numero && `#${i.numero}`].filter(Boolean).join(' · '))}</span></li>`).join('');
  const estado = d.estado === 'confirmado'
    ? `<div class="st-conf-ok"><span class="tos-icon tos-icon-check" aria-hidden="true"></span><div><strong>¡Listo, quedó confirmado!</strong><small>Gracias${d.cliente ? `, ${esc(d.cliente)}` : ''}. Te avisamos por WhatsApp cuando llegue.</small></div></div>`
    : d.estado === 'cambio'
      ? `<div class="st-conf-cambio"><strong>Recibimos tu cambio</strong><small>«${esc(d.cambio || '')}» · El club lo revisa y te escribe.</small></div>`
      : d.estado === 'cerrado'
        ? `<div class="st-conf-cambio"><strong>Este pedido ya se mandó al proveedor</strong><small>Para cualquier cambio, escríbele al club.</small></div>` : '';
  const acciones = d.estado === 'pendiente' || d.estado === 'cambio' ? `
    <button type="button" class="st-cta" data-conf="ok">Sí, todo está bien</button>
    <button type="button" class="st-cta st-cta-ya" data-conf-abre>${d.estado === 'cambio' ? 'Cambiar otra cosa' : 'Necesito cambiar algo'}</button>
    <div class="st-conf-nota hidden" id="stConfNota"><label class="st-campo"><span>¿Qué quieres cambiar?</span>
      <textarea id="stConfTexto" rows="3" maxlength="500" placeholder="Ej. La talla del jersey es 12, no 10"></textarea></label>
      <button type="button" class="st-cta" data-conf="cambio">Mandar el cambio</button></div>
    <p class="st-motivo" id="stConfMsg" role="alert"></p>` : '';
  $('content').innerHTML = `<section class="st-conf">
    <p class="st-eyebrow">${esc(d.club || clubNombre || 'Tienda oficial')}</p>
    <h1 class="st-titulo">${d.estado === 'pendiente' ? `${d.cliente ? `${esc(d.cliente)}, ¿` : '¿'}está bien tu pedido?` : `Pedido ${esc(d.folio || '')}`}</h1>
    <p class="muted">Folio ${esc(d.folio || '')}${d.total != null ? ` · ${money.format(Number(d.total))}` : ''}. Revisa tallas, nombre y número: lo estampado no tiene cambio.</p>
    ${estado}
    <ul class="st-conf-lista">${lineas}</ul>
    ${acciones}</section>`;
  $('content').onclick = async e => {
    if (e.target.closest('[data-conf-abre]')) { $('stConfNota').classList.remove('hidden'); $('stConfTexto').focus(); return; }
    const b = e.target.closest('[data-conf]'); if (!b) return;
    const decision = b.dataset.conf, nota = decision === 'cambio' ? $('stConfTexto').value.trim() : null;
    if (decision === 'cambio' && (!nota || nota.length < 3)) { $('stConfMsg').textContent = 'Escribe qué quieres cambiar.'; return; }
    b.disabled = true;
    try { const r = await rpc('v2_public_confirm_order', { token, decision, nota }); renderConfirma(token, r); }
    catch (err) { b.disabled = false; $('stConfMsg').textContent = err?.message || 'No se pudo guardar. Intenta otra vez.'; }
  };
}
async function renderEmbajador(token) {
  pintaBarra(false);
  document.title = `Mis ventas · ${nombreTienda()}`;
  $('content').innerHTML = '<p class="muted st-emb-cargando">Cargando tus ventas…</p>';
  let d;
  try { d = await rpc('v2_public_code_stats', { token }); }
  catch {
    $('content').innerHTML = `<div class="empty-state"><h2>Esta liga ya no existe</h2>
      <p class="muted">Pídele al club tu liga nueva.</p><a class="st-cta" href="#/">Ir a la tienda</a></div>`;
    return;
  }
  const st = d.stats || {}, conPremio = Number(d.rewardPct || 0) > 0;
  const compra = ligaDeCompra(location.origin, d.code, new URLSearchParams(location.search).get('club') || '');
  const texto = `Usa mi código ${d.code} en la tienda de ${d.club || 'el club'}: ${d.label}. ${compra}`;
  const tile = (t, v, sub = '', clase = '') => `<div class="st-emb-tile ${clase}"><span>${esc(t)}</span><b>${esc(v)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  $('content').innerHTML = `<section class="st-emb">
    <p class="st-eyebrow">${esc(d.club || '')} · Embajador</p>
    <h1>${d.ambassador ? `Hola, ${esc(d.ambassador)}` : 'Tus ventas'}</h1>
    <div class="st-emb-codigo"><b>${esc(d.code)}</b><span>${esc(d.label)}</span>
      <em class="${d.active ? 'ok' : 'mal'}">${d.active ? 'Activo' : 'Ya no está activo'}${d.active && d.endsOn ? ` · ${esc(textoHasta(d.endsOn))}` : ''}</em></div>
    <div class="st-emb-tiles">
      ${tile('Compras pagadas', String(st.paidOrders || 0), money.format(Number(st.sold || 0)))}
      ${tile('Esperando pago', money.format(Number(st.pendingSales || 0)), 'Cuentan cuando se paguen')}
      ${conPremio ? tile('Tu premio', money.format(Number(st.rewardEarned || 0)), `${Number(d.rewardPct)}% de lo pagado${d.rewardKind === 'credito' ? ', en crédito' : ''}`, 'clave') : ''}
      ${conPremio ? tile('Te debemos', money.format(Number(st.rewardOwed || 0)), `Ya te pagamos ${money.format(Number(st.rewardPaid || 0))}`) : ''}
    </div>
    <div class="st-emb-acciones">
      <a class="st-cta" href="https://wa.me/?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener">Compartir mi código</a>
      <button type="button" class="st-emb-copia" data-copiar="${esc(compra)}">Copiar mi liga</button>
    </div>
    <h2 class="st-emb-tit">Últimas compras</h2>
    ${(d.recent || []).length ? `<ul class="st-emb-lista">${d.recent.map(x => `<li><span>${esc(new Date(`${x.date}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }))}</span>
      <b>${money.format(Number(x.total || 0))}</b><em class="${x.paid ? 'ok' : ''}">${x.paid ? 'Pagada' : 'Por pagar'}</em>${conPremio && x.paid ? `<small>+${money.format(Number(x.reward || 0))}</small>` : ''}</li>`).join('')}</ul>`
      : '<p class="muted">Todavía nadie compra con tu código. Compártelo.</p>'}
  </section>`;
  $('content').querySelector('[data-copiar]')?.addEventListener('click', async e => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(b.dataset.copiar); b.textContent = 'Copiada'; }
    catch { b.textContent = compra; }
  });
}

/* ---------- Pago en línea (28/10/2026, h50) ----------
   "Que me paguen directamente y quede pagado": si el club cobra en línea, el
   pedido recibido trae "Pagar ahora" (Mercado Pago: tarjeta, OXXO, saldo).
   Al pagar, Mercado Pago avisa al servidor y el pedido queda pagado solo; la
   transferencia sigue abajo para quien la prefiera. El último pedido se
   recuerda en el teléfono para poder reintentar si el pago no pasó. */
const LLAVE_ULTIMO = `tiendaUltimoPedido:${CLUB_KEY}`;
// Mercado Pago (Orders API) pide el correo de quien paga. Si el pedido no lo
// trae, se pide aquí mismo, junto al botón, y se recuerda en el teléfono (h113).
const LLAVE_CORREO_PAGO = 'tanneros.correoPago';
async function pagaEnLinea(pedido) {
  const btn = $('pagarEnLinea'), msg = $('pagoLineaMsg'), campo = $('pagoCorreo');
  let email = (campo?.value || '').trim();
  if (!email) { try { email = localStorage.getItem(LLAVE_CORREO_PAGO) || ''; } catch { email = ''; } }
  if (campo && !campo.value.trim() && !email) { campo.focus(); if (msg) { msg.textContent = 'Escribe tu correo para seguir.'; msg.hidden = false; } return; }
  if (btn) { btn.disabled = true; btn.textContent = 'Abriendo Mercado Pago…'; }
  if (msg) msg.hidden = true;
  try {
    const body = { action: 'crear', orderId: pedido.id, folio: pedido.folio, origen: location.origin };
    if (email) body.email = email;
    const { data, error } = await supabase.functions.invoke('pago-en-linea', { body });
    if (error) { let r = {}; try { r = (await error.context.json()) || {}; } catch {} const e = new Error(r.error || 'No se pudo abrir el pago.'); e.falta = r.falta; throw e; }
    if (!data?.url) throw new Error(data?.error || 'No se pudo abrir el pago.');
    if (email) { try { localStorage.setItem(LLAVE_CORREO_PAGO, email); } catch {} }
    location.assign(data.url);
  } catch (err) {
    if (err.falta === 'correo' && btn) {
      if (!$('pagoCorreo')) btn.insertAdjacentHTML('beforebegin', `<label class="st-campo pago-correo"><span>¿A qué correo te mandamos el comprobante?</span><input id="pagoCorreo" type="email" inputmode="email" autocomplete="email" maxlength="128" placeholder="tucorreo@gmail.com"></label>`);
      const c = $('pagoCorreo'); if (c && email && !c.value) c.value = email;
      if (msg) { msg.textContent = err.message; msg.hidden = false; }
      btn.disabled = false; btn.textContent = 'Seguir a Mercado Pago';
      c?.focus();
      return;
    }
    if (msg) { msg.textContent = `${err.message || 'No se pudo abrir el pago.'} También puedes pagar por transferencia.`; msg.hidden = false; }
    if (btn) { btn.disabled = false; btn.textContent = 'Intentar otra vez'; }
  }
}
// De regreso de Mercado Pago: ?pago=<folio>&estado=ok|pendiente|fallo
// h115: la URL no decide. Se enseña "Confirmando…" y el estado lo dice el
// servidor (pago-verificado.js) con el id del intento y el folio como clave.
async function renderVueltaDePago(folio, _estadoDeLaUrl, intento) {
  pintaBarra(false);
  $('content').innerHTML = `<div class="success pago-confirmando"><div class="success-mark"><span class="pago-spinner" aria-hidden="true"></span></div>
    <h2>Confirmando tu pago…</h2><p>Un momento: lo estamos revisando con Mercado Pago.</p></div>`;
  const { verificaPago } = await import('/v2/pago-verificado.js');
  const estado = await verificaPago((n, o) => supabase.functions.invoke(n, o), { attemptId: intento, clave: folio });
  let ultimo = null;
  try { ultimo = JSON.parse(lee(LLAVE_ULTIMO) || 'null'); } catch { ultimo = null; }
  const mismo = ultimo?.folio === folio ? ultimo : null;
  const t = estado === 'ok' ? { h: '¡Pago recibido!', p: `Tu pedido <b>${esc(folio)}</b> quedó pagado. Te avisamos por WhatsApp cuando esté listo para recoger.`, ok: true }
    : estado === 'revision' ? { h: 'Recibimos tu pago', p: `El club lo está confirmando. Tu pedido <b>${esc(folio)}</b> sigue apartado; no tienes que hacer nada más.`, ok: true }
    : estado === 'pendiente' ? { h: 'Tu pago está en proceso', p: `Si elegiste OXXO, paga tu ficha antes de que venza. En cuanto se acredite, el pedido <b>${esc(folio)}</b> queda pagado solo.`, ok: true }
    : estado === 'devuelto' ? { h: 'Este pago se devolvió', p: `Mercado Pago regresó el dinero a tu tarjeta. Tu pedido <b>${esc(folio)}</b> sigue pendiente de pago.`, ok: false }
    : { h: 'El pago no se completó', p: `No se hizo ningún cargo. Tu pedido <b>${esc(folio)}</b> sigue apartado: intenta otra vez o paga por transferencia.`, ok: false };
  $('content').innerHTML = `<div class="success${t.ok ? '' : ' pago-fallo'}"><div class="success-mark"><span class="tos-icon tos-icon-${t.ok ? 'check' : 'close'}" aria-hidden="true"></span></div>
      <h2>${t.h}</h2><p>${t.p}</p></div>
    ${!t.ok && mismo ? `<section class="pago-card pago-linea"><button type="button" class="primary pago-linea-btn" id="pagarEnLinea">Intentar otra vez · ${money.format(Number(mismo.total || 0))}</button>
      <p class="pago-linea-msg" id="pagoLineaMsg" role="alert" hidden></p></section>` : ''}
    <a class="st-sigue-portal" href="/familias/">Síguelo paso a paso en tu portal de familia</a>
    <a class="st-volver" href="#/">‹ Seguir comprando</a>`;
  $('pagarEnLinea')?.addEventListener('click', () => pagaEnLinea(mismo));
  document.title = `${t.h} · ${nombreTienda()}`;
  window.scrollTo(0, 0);
}

/* ---------- El recibo Tanner (29/10/2026) ----------
 * Presidencia: "que tengas la opción de descargar la imagen del pedido o que
 * haya alguna forma de que puedan volver a entrar... que se sienta Tanner".
 * El recibo se guarda en el teléfono (Mis pedidos, arriba a la derecha), se
 * baja como imagen con la marca del club o se lo manda uno mismo por
 * WhatsApp. Sin teléfono ni correo en lo guardado. */
const LLAVE_RECIBOS = llaveRecibos(CLUB_KEY);
const misRecibos = () => leeRecibos(lee(LLAVE_RECIBOS));
function pintaMisPedidos() { const n = misRecibos().length, b = $('stMisPedidos'); if (b) b.hidden = !n; }
const ligaDelRecibo = folio => `${location.origin}${location.pathname}${location.search}#/recibo/${encodeURIComponent(folio)}`;
// La liga de rastreo (h144): abre el pedido desde cualquier celular, sin cuenta.
const ligaDeRastreo = id => `${location.origin}${location.pathname}${location.search}#/rastreo/${encodeURIComponent(id)}`;

function renderListo(result, nombre, lineas = []) {
  const folio = result?.folio || '';
  if (result?.id && folio) escribe(LLAVE_ULTIMO, JSON.stringify({ id: result.id, folio, total: Number(result?.total || 0) }));
  const recibo = reciboDe(result, { nombre, lineas });
  if (folio) { escribe(LLAVE_RECIBOS, JSON.stringify(guardaRecibo(misRecibos(), recibo))); pintaMisPedidos(); }
  pintaRecibo(recibo, true);
}
function renderRecibo(folio) {
  pintaBarra(false);
  const r = buscaRecibo(misRecibos(), folio);
  if (!r) {
    $('content').innerHTML = `<div class="empty-state"><h2>Ese pedido no está en este celular</h2>
      <p class="muted">Los recibos se guardan en el teléfono donde se hizo el pedido. Si tienes cuenta, míralo en tu portal de familia o escríbenos con tu folio.</p>
      <a class="st-cta" href="/familias/">Ir a mi portal</a><a class="st-volver" href="#/">‹ Ir a la tienda</a></div>`;
    return;
  }
  pintaRecibo(r, false);
}
/* ---------- Rastreo del aficionado (h144, 24/12/2026) ----------
   Presidencia: "si alguien entra, que es un aficionado y no tiene portal...
   ¿cómo le daría su seguimiento?... espero que de todo el mundo compren
   playeras". La misma escena del portal (Tano manejando el camión del club)
   con la liga de su pedido, y ahí mismo paga lo que falte. */
async function renderRastreo(id) {
  pintaBarra(false);
  document.title = `Rastrea tu pedido · ${nombreTienda()}`;
  $('content').innerHTML = '<section class="st-rastreo"><p class="muted">Buscando tu pedido…</p></section>';
  let o;
  try { o = await rpc('v2_public_order_track', { order_id: id }); }
  catch (e) {
    $('content').innerHTML = `<section class="st-rastreo"><p class="st-eyebrow">Rastrea tu pedido</p><h1 class="st-titulo">No lo encontramos</h1>
      <p class="muted">La liga no es válida o el pedido ya no está. Búscalo con tu folio y tu celular.</p>
      <a class="st-cta" href="#/rastrear">Buscar mi pedido</a></section>`;
    return;
  }
  const a = avanceDePedido(o), entregado = a.paso === PASOS_PEDIDO.length - 1;
  const falta = Math.max(0, Number(o.falta ?? (Number(o.total || 0) - Number(o.paid || 0))));
  const pago = datosDePago(pagoInfo, o.folio);
  const enLinea = !!(pagoInfo?.online && falta > 0 && !a.cancelado);
  const wa = ligaWhatsApp(pagoInfo?.whatsapp, mensajeComprobante({ folio: o.folio, total: falta || o.total, nombre: o.nombre }));
  const filas = pago.filas.map(([k, v]) => `<div class="pago-fila"><span>${esc(k)}</span><b>${esc(v)}</b>${/clabe|referencia/i.test(k) ? `<button type="button" class="pago-copiar" data-copiar="${esc(String(v).replace(/\s/g, ''))}">Copiar</button>` : ''}</div>`).join('');
  const fecha = entregado && o.deliveredAt ? `Entregado el ${fechaCorta(o.deliveredAt)}` : `Pedido el ${fechaCorta(o.createdAt)}`;
  const pagar = falta > 0 && !a.cancelado ? `<div class="st-rastreo-pago">
      ${enLinea ? `<button type="button" class="primary pago-linea-btn" id="pagarEnLinea">Pagar ${money.format(falta)}</button>
        <small class="st-rastreo-nota">Tarjeta de crédito o débito u OXXO · Mercado Pago. Al pagar, queda pagado solo.</small>
        <p class="pago-linea-msg" id="pagoLineaMsg" role="alert" hidden></p>` : ''}
      <details class="st-rastreo-otras"${enLinea ? '' : ' open'}><summary>${enLinea ? 'Otras formas de pago' : 'Cómo pagar'}</summary>
        ${filas ? `<p class="muted">Transferencia SPEI. Pon tu folio como referencia:</p><div class="pago-filas">${filas}</div>` : ''}
        <p class="muted">${esc(pago.otros || 'También puedes pagar en efectivo o con tarjeta en la Taquilla del club.')}</p>
        ${wa ? `<a class="st-rastreo-wa" href="${esc(wa)}" target="_blank" rel="noopener">Mandar comprobante por WhatsApp</a>` : ''}
      </details></div>` : '';
  const liga = ligaDeRastreo(o.id);
  $('content').innerHTML = `<section class="st-rastreo">
    <p class="st-eyebrow">Rastrea tu pedido</p>
    ${rastreoHtml(o, { etiqueta: [o.folio, o.nombre].filter(Boolean).join(' · '), cuerpo: `
      ${a.detalle && !entregado ? `<p class="fam-track-txt">${esc(a.detalle)}</p>` : ''}
      ${(o.items || []).length ? `<ul class="fam-track-piezas">${o.items.map(i => `<li>${esc(piezaTexto(i))}</li>`).join('')}</ul>` : ''}
      <p class="fam-track-pie"><span>${esc(fecha)}</span><b>${money.format(Number(o.total || 0))}</b></p>
      ${pagar}` })}
    <div class="st-rastreo-liga">
      <p><strong>Guarda esta liga</strong> y ábrela cuando quieras: aquí ves en qué paso va tu pedido.</p>
      <div class="st-rastreo-botones">
        <button type="button" class="st-recibo-btn" data-copiar="${esc(liga)}">Copiar liga</button>
        <a class="st-recibo-btn" href="https://wa.me/?text=${encodeURIComponent(`Mi pedido ${o.folio} en la tienda de ${clubNombre || 'mi club'}. Rastréalo aquí: ${liga}`)}" target="_blank" rel="noopener">Mandármela por WhatsApp</a>
      </div>
    </div>
    <a class="st-sigue-portal" href="/familias/">¿Tienes cuenta en el club? Ve todos tus pedidos en tu portal de familia</a>
    <a class="st-volver" href="#/">‹ Seguir comprando</a>
  </section>`;
  $('pagarEnLinea')?.addEventListener('click', () => pagaEnLinea({ id: o.id, folio: o.folio }));
  $('content').querySelectorAll('[data-copiar]').forEach(btn => btn.addEventListener('click', async e => {
    const b = e.currentTarget, antes = b.textContent;
    try { await navigator.clipboard.writeText(b.dataset.copiar); b.textContent = 'Copiado'; }
    catch { b.textContent = 'Mantén presionado para copiar'; }
    setTimeout(() => { b.textContent = antes; }, 2200);
  }));
  window.scrollTo(0, 0);
}
/* Buscar el pedido sin la liga: folio + los últimos 4 dígitos del celular. */
function renderRastrear() {
  pintaBarra(false);
  document.title = `Rastrear mi pedido · ${nombreTienda()}`;
  $('content').innerHTML = `<section class="st-rastreo st-rastrear">
    <img class="st-rastrear-tano" src="/brand/tano/tano-cabeza.webp" alt="" width="88" height="88">
    <p class="st-eyebrow">Tienda oficial</p><h1 class="st-titulo">Rastrear mi pedido</h1>
    <p class="muted">Con el folio de tu recibo (por ejemplo PED-2026-00012) y los últimos 4 dígitos del celular con que pediste.</p>
    <form id="stRastrearForm" class="st-rastrear-form" novalidate>
      <label class="st-campo"><span>Folio</span><input id="stRastrearFolio" autocomplete="off" autocapitalize="characters" maxlength="30" placeholder="PED-2026-00012" required></label>
      <label class="st-campo"><span>Últimos 4 dígitos de tu celular</span><input id="stRastrearTel" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="1234" required></label>
      <p class="pago-linea-msg" id="stRastrearMsg" role="alert" hidden></p>
      <button type="submit" class="primary" id="stRastrearBtn">Ver mi pedido</button>
    </form>
    <a class="st-volver" href="#/">‹ Seguir comprando</a></section>`;
  $('stRastrearForm').addEventListener('submit', async e => {
    e.preventDefault();
    const folio = $('stRastrearFolio').value.trim(), tel = $('stRastrearTel').value.replace(/\D/g, '');
    const msg = $('stRastrearMsg'), btn = $('stRastrearBtn');
    if (!folio || tel.length !== 4) { msg.textContent = 'Escribe tu folio y los últimos 4 dígitos de tu celular.'; msg.hidden = false; return; }
    btn.disabled = true; btn.textContent = 'Buscando…'; msg.hidden = true;
    try {
      const id = await rpc('v2_public_order_find', { club_key: CLUB_KEY, folio, ultimos4: tel });
      if (!id) throw new Error('No encontramos un pedido con ese folio y ese celular. Revisa tu recibo.');
      location.hash = `#/rastreo/${encodeURIComponent(id)}`;
    } catch (err) {
      msg.textContent = /Too many/i.test(err?.message || '') ? 'Demasiados intentos. Espera un rato o escríbenos por WhatsApp.' : (err?.message || 'No se pudo buscar.');
      msg.hidden = false; btn.disabled = false; btn.textContent = 'Ver mi pedido';
    }
  });
  window.scrollTo(0, 0);
}

function renderMisPedidos() {
  pintaBarra(false);
  const lista = misRecibos();
  document.title = `Mis pedidos · ${nombreTienda()}`;
  $('content').innerHTML = `<section class="st-mis">
    <p class="st-eyebrow">Tienda oficial</p><h1 class="st-titulo">Mis pedidos</h1>
    <p class="muted">Los que hiciste desde este celular. Toca uno para ver tu recibo, cómo pagar y guardarlo como imagen.</p>
    ${lista.length ? `<ul class="st-mis-lista">${lista.map(r => `<li><a href="#/recibo/${esc(encodeURIComponent(r.folio))}">
      <span class="st-mis-folio">${esc(r.folio)}</span><span class="st-mis-dato">${esc(fechaCorta(r.fecha))} · ${(r.lineas || []).reduce((a, l) => a + Number(l.cantidad || 1), 0) || ''} ${(r.lineas || []).length ? 'piezas' : ''}</span>
      <b>${money.format(Number(r.total || 0))}</b></a></li>`).join('')}</ul>`
      : '<p class="muted">Todavía no hay pedidos guardados en este celular.</p>'}
    <a class="st-tano-sigue" href="#/rastrear"><img src="/brand/tano/tano-cabeza.webp" alt="" width="52" height="52"><span><strong>Rastrear un pedido</strong><small>Con tu folio y los últimos 4 dígitos de tu celular, desde cualquier celular.</small></span><b aria-hidden="true">›</b></a>
    <a class="st-sigue-portal" href="/familias/">¿Tienes cuenta? Sigue tus pedidos paso a paso en tu portal de familia</a>
    <a class="st-volver" href="#/">‹ Seguir comprando</a></section>`;
  window.scrollTo(0, 0);
}

function pintaRecibo(recibo, nuevo) {
  const { folio, total } = recibo;
  const enLinea = !!(pagoInfo?.online && recibo.id && folio && total > 0);
  const pago = datosDePago(pagoInfo, folio);
  const wa = ligaWhatsApp(pagoInfo?.whatsapp, mensajeComprobante({ folio, total, nombre: recibo.nombre }));
  const filas = pago.filas.map(([k, v]) => `<div class="pago-fila"><span>${esc(k)}</span>`
    + `<strong${k === 'CLABE' ? ' class="pago-clabe"' : ''}>${esc(v)}</strong>`
    + `${k === 'CLABE' || k === 'Referencia' ? `<button type="button" class="pago-copiar" data-copiar="${esc(v)}">Copiar</button>` : ''}</div>`).join('');
  const lineas = recibo.lineas || [];
  $('content').innerHTML = `<section class="st-recibo">
    <div class="success st-recibo-hero">
      <img class="st-recibo-escudo" src="/brand/crest-gold.png" alt="" width="64" height="64">
      <p class="st-recibo-eyebrow">Tienda oficial</p>
      <h2>Pedido recibido</h2>
      <p class="st-recibo-gracias">${recibo.nombre ? `Gracias por vestir los colores, ${esc(primerNombre(recibo))}.` : 'Gracias por vestir los colores.'}</p>
      ${folio ? `<div class="st-boleto"><span>Folio</span><div class="folio">${esc(folio)}</div><small>${esc(fechaCorta(recibo.fecha))}</small></div>` : ''}
      <p class="st-recibo-total"><strong>Total:</strong> ${money.format(total)}</p>
      ${Number(recibo.descuento || 0) > 0 ? `<p class="muted">Ya con ${money.format(Number(recibo.descuento))} de descuento por tu código.</p>` : ''}
    </div>
    ${folio ? `<div class="st-recibo-guarda">
      <button type="button" class="st-recibo-btn" data-recibo-imagen><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M5 19h14"/></svg>Guardar imagen</button>
      <button type="button" class="st-recibo-btn" data-recibo-whats><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/></svg>Mandármelo por WhatsApp</button>
      <p class="st-recibo-nota">${nuevo ? 'También quedó guardado en este celular: ábrelo cuando quieras desde <b>Mis pedidos</b>, arriba a la derecha.' : 'Guardado en este celular, en Mis pedidos.'}</p>
    </div>` : ''}
    ${recibo.id ? `<a class="st-tano-sigue" href="#/rastreo/${esc(encodeURIComponent(recibo.id))}"><img src="/brand/tano/tano-cabeza.webp" alt="" width="52" height="52"><span><strong>Sigue tu pedido con Tano</strong><small>Ve en qué paso va, desde cualquier celular. Guarda la liga.</small></span><b aria-hidden="true">›</b></a>` : ''}
    ${enLinea ? `<section class="pago-card pago-linea" aria-label="Pagar ahora">
      <h3>Paga ahora y queda confirmado</h3>
      <p class="muted">Tarjeta de crédito o débito, OXXO o tu cuenta de Mercado Pago. Al pagar, tu pedido queda pagado solo: no tienes que mandar comprobante.</p>
      <button type="button" class="primary pago-linea-btn" id="pagarEnLinea">Pagar ${money.format(total)}</button>
      <p class="pago-linea-msg" id="pagoLineaMsg" role="alert" hidden></p>
    </section>` : ''}
    ${filas ? `<section class="pago-card" aria-label="Cómo pagar">
      <h3>${enLinea ? 'O por transferencia' : 'Cómo pagar'}</h3>
      <p class="muted">Transferencia SPEI. Pon tu folio como referencia o concepto:</p>
      <div class="pago-filas">${filas}</div>
      ${pago.otros ? `<p class="muted pago-otros">${esc(pago.otros)}</p>` : ''}
    </section>` : ''}
    ${wa ? `<a class="primary pago-wa" href="${esc(wa)}" target="_blank" rel="noopener">Enviar comprobante por WhatsApp</a>
      <p class="muted pago-nota">Al pagar, adjunta la foto o captura del comprobante en el chat.</p>`
      : '<p class="muted pago-nota">Te contactamos por WhatsApp para confirmar tu pedido.</p>'}
    ${lineas.length ? `<section class="st-recibo-lineas" aria-label="Lo que pediste"><h3>Lo que pediste</h3>
      <ul>${lineas.map(l => `<li><span><strong>${l.cantidad > 1 ? `${l.cantidad} × ` : ''}${esc(l.nombre)}</strong>${l.detalle ? `<small>${esc(l.detalle)}</small>` : ''}</span><b>${money.format(l.importe)}</b></li>`).join('')}</ul></section>` : ''}
    ${folio ? `<section class="st-qr" aria-label="Código para recoger"><div class="st-qr-img" id="stQrEntrega" data-folio="${esc(folio)}"></div>
      <div><h3>Para recoger</h3><p class="muted">Enseña este código en la tienda del club: lo escanean y te entregan en segundos.</p></div></section>` : ''}
    <section class="st-sigue" aria-label="Así sigue tu pedido">
      <h3>Así sigue tu pedido</h3>
      ${PASOS_TIENDA}
      <p class="st-sigue-plazo">Importante: tienes <b>${DIAS_PARA_RECOGER} días</b> para recoger tu pedido desde que te avisemos que llegó. Después de ese plazo el club ya no se hace responsable de la prenda.</p>
      <a class="st-sigue-portal" href="/familias/">Síguelo paso a paso en tu portal de familia</a>
    </section>
    <footer class="st-lema"><span>Curtimos campeones del mundo</span><b>#WeAreTanners</b></footer>
  </section>`;
  $('pagarEnLinea')?.addEventListener('click', () => pagaEnLinea({ id: recibo.id, folio }));
  pintaQrEntrega();
  $('content').querySelectorAll('[data-copiar]').forEach(btn => btn.addEventListener('click', async e => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(b.dataset.copiar); b.textContent = 'Copiado'; }
    catch { b.textContent = 'Mantén presionado para copiar'; }
  }));
  $('content').querySelector('[data-recibo-imagen]')?.addEventListener('click', e => guardaImagenRecibo(recibo, pago, e.currentTarget));
  $('content').querySelector('[data-recibo-whats]')?.addEventListener('click', () => {
    const texto = textoParaMi({ recibo, pago, liga: recibo.id ? ligaDeRastreo(recibo.id) : ligaDelRecibo(folio), club: clubNombre || 'Tannery City' });
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  });
  document.title = `${nuevo ? 'Pedido recibido' : `Pedido ${folio}`} · ${nombreTienda()}`;
  window.scrollTo(0, 0);
}
/* La imagen del recibo: en el teléfono se comparte (Guardar imagen / Fotos);
   en la compu, se descarga. */
async function guardaImagenRecibo(recibo, pago, btn) {
  const antes = btn.innerHTML; btn.disabled = true; btn.textContent = 'Armando tu recibo…';
  try {
    const blob = await dibujaRecibo(recibo, { pago, club: clubNombre || 'Tannery City F.C.' });
    if (!blob) throw new Error('sin imagen');
    const archivo = new File([blob], `pedido-${String(recibo.folio).toLowerCase()}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo], title: `Pedido ${recibo.folio}` }); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = archivo.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch { alert('No se pudo armar la imagen. Toma una captura de esta pantalla.'); }
  finally { btn.disabled = false; btn.innerHTML = antes; }
}

/* ---------- Arranque ---------- */
// La tarjeta "Va en tu pedido": cerrar, o armar otro (el del hermano).
$('stAviso').addEventListener('click', e => {
  const cierra = () => { clearTimeout(avisoTimer); cierraAviso(); };
  if (e.target.closest('[data-ag-cierra]')) { cierra(); return; }
  if (e.target.closest('[data-otro]')) {
    cierra();
    const esKit = !!document.querySelector('[data-ficha]') && location.hash.startsWith('#/k/');
    (esKit ? document.querySelector('[data-ranura], #stBloqueTier') : $('stBloqueTalla'))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
});
$('stCarrito').addEventListener('click', () => abreMini(piezasDelCarrito(carrito) || !guardados.length ? 'pedido' : 'guardados'));
document.addEventListener('click', e => {
  const c = e.target.closest('[data-compartir]');
  if (!c) return;
  e.preventDefault(); e.stopPropagation(); comparte(c.dataset.compartir);
}, true);
// "Agregar" también vive dentro de la tarjeta: agrega sin abrir la ficha.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-agrega-rapido]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation(); agregaDesdeTarjeta(b.dataset.agregaRapido);
}, true);
// El corazón vive dentro de la tarjeta (que es un enlace): guarda sin abrir la ficha.
document.addEventListener('click', e => {
  const f = e.target.closest('[data-fav]');
  if (!f || f.closest('#stMini')) return;
  e.preventDefault(); e.stopPropagation(); alternaFav(f.dataset.fav);
}, true);
cablea();
// Pixeles de Meta y Google: sólo con permiso, y sólo si Marketing puso los ids.
iniciaMedicion();
if (hayIds() && medibleAqui()) {
  const pie = document.querySelector('.st-pie');
  if (pie) { const a = document.createElement('a'); a.href = '#'; a.textContent = 'Cookies'; a.addEventListener('click', e => { e.preventDefault(); cambiaConsentimiento(); }); pie.append(' · ', a); }
}
try {
  // El catálogo manda; cómo pagar es un extra que no detiene la tienda.
  const familiaLista = cargaFamilia();
  const [oferta, pago, club, banners] = await Promise.allSettled([
    rpc('v2_public_offerings', { club_key: CLUB_KEY }),
    rpc('v2_public_payment_info', { club_key: CLUB_KEY }),
    rpc('v2_public_context', { club_key: CLUB_KEY }),
    rpc('v2_public_store_banners', { club_key: CLUB_KEY })
  ]);
  if (oferta.status !== 'fulfilled') throw oferta.reason;
  if (club.status === 'fulfilled') clubNombre = String(club.value?.brand || club.value?.organizationName || '').trim();
  if (club.status === 'fulfilled') aplicaMarcaPublica(club.value) || instalaVocabulario(club.value?.playerNoun);
  // Los colores sólo visten la vista previa: si fallan, la tienda sigue.
  if (club.status === 'fulfilled' && club.value?.organizationId) {
    rpc('v2_public_branding_by_org', { organization_id: club.value.organizationId })
      .then(b => {
        coloresClub = b?.colors || {};
        marca = b || null; pintaPortada();
        const ficha = document.querySelector('[data-ficha]')?.dataset.ficha;
        repintaMockup(eligiendo[ficha] || eligiendoKit[ficha] || {});
      }).catch(() => {});
  }
  document.querySelectorAll('[data-club-nombre]').forEach(el => { el.textContent = clubNombre; });
  pintaMisPedidos();
  // Las ligas propias (Centro Tanner, privacidad, familias) se llevan el club.
  new MutationObserver(() => propagaClub()).observe(document.body, { childList: true, subtree: true });
  propagaClub();
  pagoInfo = pago.status === 'fulfilled' ? pago.value : null;
  catalogo = normalizaOfertaPublica(oferta.value);
  secciones = seccionesDeTienda(catalogo);
  // Los banners no detienen la tienda: si fallan, la tienda abre sin ellos.
  if (banners.status === 'fulfilled' && banners.value) {
    vitrina = { banners: Array.isArray(banners.value.banners) ? banners.value.banners : [], franja: banners.value.franja || null };
    const rutas = vitrina.banners.flatMap(b => [b.imagePath, b.imageDesktopPath]).filter(r => r && !fotos.has(r));
    if (rutas.length) {
      try { for (const [r, u] of Object.entries(await getSignedPhotoUrls(supabase, 'tanneros-private', rutas) || {})) fotos.set(r, u); }
      catch { /* sin foto, ese banner no sale */ }
    }
  }
  // El mega menú, ya con los banners firmados para su tarjeta destacada.
  try { pintaMegaMenu(); cableaMegaMenu(); } catch { /* sin menú, quedan las pestañas */ }
  cableaFiltros();
  // El carrito de la visita anterior, con lo que la tienda todavía vende.
  // La familia con sesión, sin detener la tienda más de 2.5 s.
  await Promise.race([familiaLista, new Promise(r => setTimeout(r, 2500))]);
  carrito = restauraCarrito(lee(LLAVE_CARRITO), catalogo);
  piezasAntes = piezasDelCarrito(carrito);
  actualizaCarrito();
  $('loading').classList.add('hidden');
  $('content').classList.remove('hidden');
  // Liga fácil (/tienda/gorras, /tienda/kit-temporada): se traduce a la ruta
  // de siempre y la barra queda en /tienda/ con lo demás (club, utm) igual.
  if (/^\/tienda\/[^/]+\/?$/.test(location.pathname) && !location.hash.replace(/^#\/?/, '')) {
    history.replaceState(null, '', `/tienda/${location.search}${rutaDeLiga(location.pathname, catalogo) || '#/'}`);
  }
  // Regreso de Mercado Pago: se enseña cómo quedó y se limpia la barra.
  const vuelta = new URLSearchParams(location.search);
  if (vuelta.get('pago')) {
    const folio = vuelta.get('pago'), estado = vuelta.get('estado') || vuelta.get('collection_status') || '', intento = vuelta.get('i') || '';
    ['pago', 'estado', 'i', 'collection_id', 'collection_status', 'payment_id', 'status', 'external_reference', 'payment_type', 'merchant_order_id', 'preference_id', 'site_id', 'processing_mode', 'merchant_account_id']
      .forEach(k => vuelta.delete(k));
    history.replaceState(null, '', `/tienda/${vuelta.toString() ? `?${vuelta}` : ''}#/pagado`);
    window.addEventListener('hashchange', ruta);
    renderVueltaDePago(folio, estado, intento);
  } else {
    window.addEventListener('hashchange', ruta);
    ruta();
  }
} catch (err) {
  $('loading').classList.add('hidden');
  $('content').classList.remove('hidden');
  $('content').innerHTML = `<div class="empty-state"><h2>No pudimos cargar la tienda</h2>
    <p class="muted">${esc(err?.message || 'Intenta nuevamente.')}</p></div>`;
}
