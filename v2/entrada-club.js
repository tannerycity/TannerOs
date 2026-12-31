/* La pantalla de entrada se pinta con el club de la liga.
   El dueño de un club nuevo recibe /?club=<slug>&alta=1 en su bienvenida: ve
   el nombre de SU club, no el escudo de Tannery, y la pestaña "Tengo
   invitación" ya abierta. Sin ?club= la entrada sigue igual (Tannery).
   El nombre sale de v2_public_context, que cualquiera puede leer: es el mismo
   dato que muestra el registro público del club. */
import { SUPABASE_LLAVE, SUPABASE_URL } from './config-supabase.js';
import { clubDeLaLiga, propagaClub } from '/v2/club-publico.js';
import { PLATAFORMA, esDominioPlataforma } from '/v2/plataforma.js';
import { aplicaMarcaPublica } from '/v2/marca-publica.js';

const q = sel => document.querySelector(sel);

export function textosDeEntrada(nombre) {
  return {
    bajada: `Bienvenido a ${nombre}. ¿A dónde vas hoy?`,
    pie: `${PLATAFORMA.nombre} · el sistema de ${nombre}`,
    titulo: `${PLATAFORMA.nombre} · ${nombre}`
  };
}

async function pinta() {
  const club = clubDeLaLiga();
  const params = new URLSearchParams(location.search);
  // La app engancha sus pestañas después de cargar; se reintenta hasta que
  // "Tengo invitación" quede abierta.
  if (params.get('alta') === '1') {
    let intentos = 0;
    const abre = () => {
      const tab = q('#signUpTab');
      if (tab && !tab.classList.contains('active')) tab.click();
      if ((!tab || !tab.classList.contains('active')) && ++intentos < 40) setTimeout(abre, 100);
    };
    abre();
  }
  // Las salidas para familias llevan el club: su tienda, no la de Tannery.
  propagaClub(document.querySelector('.tc-familias') || undefined);
  // En el dominio de Mi Club FC y sin ?club=: la entrada de la plataforma, no
  // la de Tannery (22/11/2026). Sólo staff (cada club entra con su cuenta) y la
  // demo; las puertas de familias necesitan saber el club.
  if (!club && esDominioPlataforma()) return entradaDePlataforma();
  if (!club || club === 'tannery-city-fc') return;
  // /costos tiene los precios de Tannery: en la entrada de otro club no va.
  q('.tc-familias [data-familia="costos"]')?.remove();
  // El WhatsApp de la página es el de Tannery: el de este club llega con sus datos.
  const wa = q('.tc-whatsapp');
  if (wa) wa.hidden = true;
  let ctx = null;
  try {
    // Sólo aquí hace falta Supabase: en la entrada de Tannery no se baja.
    const { createClient } = await import('/v2/supabase-client.js');
    const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE);
    const { data, error } = await supabase.rpc('v2_public_context', { club_key: club });
    if (error) throw error;
    ctx = data;
  } catch { return; }
  const nombre = String(ctx?.brand || ctx?.organizationName || '').trim();
  if (!nombre) return;
  const numero = String(ctx?.whatsappNumber || '').replace(/\D/g, '');
  if (wa && numero) { wa.dataset.numero = numero; wa.href = `https://wa.me/${numero}`; wa.hidden = false; }
  const t = textosDeEntrada(nombre);
  document.querySelectorAll('.brand-mark').forEach(m => { m.textContent = nombre.charAt(0).toLocaleUpperCase('es-MX'); });
  // Fuera el escudo y la firma de Tannery; el nombre del club en su lugar.
  q('.tc-escudo')?.remove();
  q('.tc-hashtag')?.remove();
  // Las redes de la portada son las de Tannery (29/12/2026).
  q('.tc-social')?.remove();
  const firma = q('.tc-wordmark');
  if (firma) {
    const h = document.createElement('p');
    h.className = 'tc-club-nombre';
    h.textContent = nombre;
    firma.replaceWith(h);
  }
  // "Tanner" es de Tannery: las puertas de otro club hablan de su club.
  const portal = q('.tc-puertas:not([data-sesion="familia"]) [data-familia="portal"] b');
  if (portal) portal.textContent = 'Ya soy del club';
  if (q('.tc-trabaja b')) q('.tc-trabaja b').textContent = 'Trabaja con nosotros';
  if (q('.tc-atajo[data-familia="centro"] small')) q('.tc-atajo[data-familia="centro"] small').textContent = 'Del club';
  if (q('.tc-titular')) q('.tc-titular').textContent = 'Bienvenido.';
  if (q('.tc-bajada')) q('.tc-bajada').textContent = t.bajada;
  if (q('.tc-pie')) q('.tc-pie').textContent = t.pie;
  // Lo demás que diga "Tanner" o traiga el escudo: con el nombre del club.
  // Al final: la firma ya es el nombre del club (.tc-club-nombre).
  aplicaMarcaPublica(ctx);
  document.title = t.titulo;
  document.documentElement.dataset.club = club;
}

/* La portada de Mi Club FC (31/12/2026). Presidencia: "nuestra pantalla de
   inicio tiene que quedar más verga... bienvenidos a Mi Club FC... iniciar
   sesión, ve la demo... busca tu contraseña. Todo eso es lo que hace falta".
   Tres puertas (Iniciar sesión, Ver la demo, Planes y precios) y, a la vista,
   "¿Olvidaste tu contraseña?", que abre la tarjeta ya en modo recuperar. */
const WA_VENTAS = '524772464659';
const ICONO = {
  entrar: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="9.5" rx="2.2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>',
  demo: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  crear: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  precios: '<svg viewBox="0 0 24 24"><path d="M4 12.5 11.5 5H19v7.5L11.5 20z"/><circle cx="15.5" cy="8.5" r="1.3"/></svg>'
};
const puerta = (clase, href, icono, titulo, sub, dato) => {
  const a = document.createElement('a');
  a.className = `tc-puerta ${clase}`.trim(); a.href = href; a.dataset.puerta = dato;
  a.innerHTML = `<span class="tc-icono" aria-hidden="true">${icono}</span><span class="tc-puerta-txt"><b>${titulo}</b><small>${sub}</small></span><span class="tc-chevron" aria-hidden="true">›</span>`;
  return a;
};

// La tarjeta del login con las palabras de Mi Club FC (no "vestidor" ni "Presidencia").
const TEXTOS_LOGIN = { pill: 'Tu club', h2: 'Inicia sesión.', p: 'Para el dueño, los coordinadores y el staff de tu club. ¿Primera vez? Toca «Tengo invitación».' };
const TEXTOS_RECUPERAR = { pill: 'Recuperar acceso', h2: 'Recupera tu contraseña.', p: 'Escribe el correo con el que entras. Te mandamos un enlace para crear una contraseña nueva.' };
function textosDeTarjeta(t) {
  const card = q('.auth-card'); if (!card) return;
  if (card.querySelector('.preview-pill')) card.querySelector('.preview-pill').textContent = t.pill;
  if (card.querySelector('h2')) card.querySelector('h2').textContent = t.h2;
  if (card.querySelector('p.muted')) card.querySelector('p.muted').textContent = t.p;
}
export function modoRecuperar(si) {
  const card = q('.auth-card'); if (!card || !q('#authForm')) return;
  if (si && q('#signInTab') && !q('#signInTab').classList.contains('active')) q('#signInTab').click();
  card.classList.toggle('modo-recuperar', si);
  textosDeTarjeta(si ? TEXTOS_RECUPERAR : TEXTOS_LOGIN);
  const etiqueta = q('#credentialLabel'), correo = q('#email');
  if (etiqueta) etiqueta.textContent = si ? 'Tu correo' : 'Usuario, teléfono o correo';
  if (correo) { correo.placeholder = si ? 'tu@correo.com' : 'Tu correo, usuario o teléfono'; if (si) correo.focus({ preventScroll: true }); }
  if (!q('#volverLogin')) {
    const v = document.createElement('button');
    v.type = 'button'; v.id = 'volverLogin'; v.className = 'auth-link-button tc-volver-login'; v.textContent = '‹ Ya me acordé, iniciar sesión';
    v.addEventListener('click', () => modoRecuperar(false));
    card.appendChild(v);
  }
  // El botón lo pone la app al conectar; se le cambia el texto cuando llegue.
  let n = 0;
  const texto = () => { const b = q('#forgotPassword'); if (b) b.textContent = card.classList.contains('modo-recuperar') ? 'Mándame el enlace' : '¿Olvidaste tu contraseña?'; else if (++n < 100) setTimeout(texto, 100); };
  texto();
}

function entradaDePlataforma() {
  ['.tc-escudo', '.tc-hashtag', '.tc-trabaja', '.tc-social'].forEach(s => q(s)?.remove());
  document.querySelectorAll('.tc-familias [data-familia]').forEach(a => a.remove());
  const firma = q('.tc-wordmark');
  if (firma) { const h = document.createElement('p'); h.className = 'tc-club-nombre'; h.textContent = PLATAFORMA.nombre; firma.replaceWith(h); }
  if (q('.tc-titular')) q('.tc-titular').innerHTML = `Bienvenido a<br>${PLATAFORMA.nombre}.`;
  if (q('.tc-bajada')) q('.tc-bajada').textContent = 'La app para llevar tu club de fútbol desde el celular: cobranza, jugadores, asistencia y familias.';
  const nav = q('.tc-familias');
  q('.tc-atajos')?.remove();
  q('.tc-apoyo')?.remove();
  const staff = q('#abreStaff');
  if (nav && staff && !nav.dataset.sesion) {
    // "Iniciar sesión" es la puerta grande: es a lo que viene casi todos los días.
    staff.className = 'tc-puerta principal';
    staff.querySelector('.tc-puerta-txt').innerHTML = '<b>Iniciar sesión</b><small>Dueños, coordinadores y staff</small>';
    nav.prepend(staff);
  }
  if (nav && !nav.querySelector('[data-puerta="demo"]')) staff ? staff.after(puerta('', '/demo/', ICONO.demo, 'Ver la demo', 'Entra sin registrarte y pruébala', 'demo')) : nav.prepend(puerta('', '/demo/', ICONO.demo, 'Ver la demo', 'Entra sin registrarte y pruébala', 'demo'));
  // Registro (31/12/2026): "regístrate y utiliza Mi Club FC".
  if (nav && !nav.querySelector('[data-puerta="crear"]')) nav.querySelector('[data-puerta="demo"]')?.before(puerta('oro', '/crear/', ICONO.crear, 'Crea tu club gratis', 'Sin tarjeta · listo en 3 minutos', 'crear'));
  if (nav && !nav.querySelector('[data-puerta="precios"]')) nav.querySelector('[data-puerta="demo"]')?.after(puerta('', '/precios/', ICONO.precios, 'Planes y precios', 'Desde $0 · precios fijos, sin contrato', 'precios'));
  if (nav && !q('#olvideEntrada')) {
    const fila = document.createElement('div'); fila.className = 'tc-plataforma-ligas';
    fila.innerHTML = `<button type="button" id="olvideEntrada" class="tc-liga">¿Olvidaste tu contraseña?</button>`
      + `<a class="tc-liga" href="https://wa.me/${WA_VENTAS}?text=${encodeURIComponent('Hola, quiero Mi Club FC para mi club')}" target="_blank" rel="noopener">¿Quieres Mi Club FC para tu club?</a>`;
    nav.appendChild(fila);
    q('#olvideEntrada').addEventListener('click', () => { staff?.click(); modoRecuperar(true); });
  }
  if (q('.tc-pie')) q('.tc-pie').textContent = `${PLATAFORMA.nombre} · software para clubes y academias de fútbol`;
  textosDeTarjeta(TEXTOS_LOGIN);
  if (q('#email')) q('#email').placeholder = 'Tu correo, usuario o teléfono';
  q('#abreStaff')?.addEventListener('click', () => { if (!q('.auth-card.modo-recuperar')) textosDeTarjeta(TEXTOS_LOGIN); });
  aplicaMarcaPublica({ brand: PLATAFORMA.nombre });
  // La "T" de Tannery en Acceso pendiente y Crea tu contraseña (30/12/2026).
  document.querySelectorAll('.brand-mark').forEach(m => { m.textContent = PLATAFORMA.nombre.charAt(0); });
  document.title = `${PLATAFORMA.nombre} · La app de tu club de fútbol`;
  document.documentElement.dataset.plataforma = '1';
  // Liga directa: app.miclubfc.mx/#recuperar abre "Recupera tu contraseña".
  if (location.hash === '#recuperar') modoRecuperar(true);
}

pinta();
