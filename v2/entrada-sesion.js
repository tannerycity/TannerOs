/* La entrada con la sesión abierta (04/11/2026, ajustado 07/12 y 08/12/2026).

   Presidencia: "siempre que estamos en el club, cuando ingresamos y queremos
   tocar en el inicio, nos abre luego la aplicación porque ya tenemos nuestra
   cuenta... hay ocasiones donde no queremos que eso pase... les sugiero que
   entren en modo incógnito, pero no quiero que eso siga pasando".

   07/12: seguía pasando por la excepción de "viene de dentro de la app"
   (referrer del mismo origen) — se quitó, pero Mich reportó que SEGUÍA
   abriendo sola. Causa real: "Agregar a pantalla de inicio" en iOS guarda
   como accesos directos la URL que estaba vigente en ese momento — si se
   guardó estando ya adentro, el ícono queda apuntando a /?vestidor, y esa
   excepción (pensada para una liga que el staff pega a propósito) se
   disparaba en CADA apertura del ícono, siempre, sin ninguna acción nueva
   del usuario.

   08/12: Mich, otra vez — "quiero que siempre se vea el menú al entrar".
   Ya no hay NINGUNA excepción: entraDirecto() siempre es false. Entrar al
   vestidor es siempre, sin excepción, un toque explícito en "Entrar al
   vestidor" — nunca automático, venga de donde venga la liga.
   Sin dependencias: se prueba sola (scripts/qa-humo-entrada-sesion.mjs). */
import { LLAVE_SESION_AUTH } from './config-supabase.js';

export const PASE_DEMO = 'tc-demo-entra';
export function entraDirecto({ store = globalThis.sessionStorage } = {}) {
  /* 08/12: la única excepción es la demo. En /demo/ la persona YA tocó un
     perfil ("Entrar como Presidencia"): ese es su toque explícito. Sin esto
     la demo abría la sesión y la dejaba en las puertas de Tannery City, sin
     entrar nunca al club demo. El pase es de un solo uso y vive en
     sessionStorage (esa pestaña, ese momento): un ícono guardado o una liga
     nunca lo traen. */
  try { if (store?.getItem(PASE_DEMO) === '1') { store.removeItem(PASE_DEMO); return true; } } catch {}
  return false;
}

export function esAppInstalada(win = globalThis) {
  try { return !!(win.matchMedia?.('(display-mode: standalone)').matches || win.navigator?.standalone); } catch { return false; }
}

/* ¿De quién es la sesión? (26/12/2026). Las familias y el staff comparten el
   mismo inicio de sesión. Home no preguntaba de quién era: a un papá con su
   sesión abierta le decía "Entrar al vestidor" y lo mandaba a "Acceso
   pendiente". Las cuentas de familia nacen con portal: 'familias'. */
export function quienEs(session) {
  const u = session?.user;
  const m = u?.user_metadata || {};
  return {
    tipo: u?.app_metadata?.portal === 'familias' ? 'familia' : 'staff',
    nombre: String(m.display_name || m.full_name || m.name || '').trim().split(/\s+/)[0] || ''
  };
}

/* La sesión guardada en este teléfono, sin esperar a la librería: así Home sale
   acomodado desde el principio y ninguna puerta se mueve bajo el dedo. */
export function sesionGuardada(store) {
  try {
    const s = JSON.parse((store || globalThis.localStorage).getItem(LLAVE_SESION_AUTH) || 'null');
    return s?.user ? s : null;
  } catch { return null; }
}

const acciones = { entrar: null, salir: null, espera: false };
let original = null; // cómo venían las puertas en el HTML

function pon(el, clase, titulo, detalle) {
  el.className = clase;
  const b = el.querySelector('b'), s = el.querySelector('small');
  if (b && titulo) b.textContent = titulo;
  if (s && detalle) s.textContent = detalle;
}

/* Home con la sesión abierta:
     staff   → "Entrar al vestidor" hasta arriba (un toque, sin contraseña).
     familia → "Ver a mi Tanner" hasta arriba; inscribir pasa a liga.
   Siempre con "¿No eres tú? Cerrar sesión". Nunca entra solo.
   entrar() y salir() los pone la app. */
export function puertasConSesion({ doc = globalThis.document, tipo = 'staff', nombre = '', entrar = null, salir = null } = {}) {
  const boton = doc?.getElementById('abreStaff'), nav = boton?.closest('.tc-puertas');
  if (!nav) return;
  acciones.entrar = entrar || acciones.entrar; acciones.salir = salir || acciones.salir;
  if (nav.dataset.sesion !== tipo) {
    restaura(doc);
    const portal = nav.querySelector('[data-familia="portal"]'), registro = nav.querySelector('[data-familia="registro"]');
    const pie = nav.querySelector('.tc-enlaces'), arco = boton.querySelector('.tc-icono-staff svg path');
    original = { boton: boton.querySelector('b').textContent, arco: arco?.getAttribute('d'),
      portal: portal && [portal.querySelector('b').textContent, portal.querySelector('small').textContent],
      registro: registro && registro.querySelector('b').textContent };
    nav.dataset.sesion = tipo;
    if (tipo === 'familia') {
      const club = new URLSearchParams(doc.location?.search || '').get('club');
      const deTannery = !club || club === 'tannery-city-fc';
      if (portal) pon(portal, 'tc-puerta principal', deTannery ? 'Ver a mi Tanner' : 'Entrar a mi cuenta', 'Tu sesión sigue abierta');
      const titular = doc.querySelector('.tc-titular');
      if (titular && deTannery) { original.titular = titular.innerHTML; titular.innerHTML = 'Hola,<br>familia Tanner.'; }
      if (registro) { pon(registro, 'tc-enlace', 'Inscribir a otro hijo'); pie.prepend(registro); }
    } else {
      boton.dataset.conSesion = '1';
      pon(boton, 'tc-puerta principal', 'Entrar al vestidor');
      boton.setAttribute('aria-label', 'Entrar al vestidor con tu sesión abierta');
      if (arco) arco.setAttribute('d', 'M8.5 10.5V8a3.5 3.5 0 0 1 6.9-.9'); // el candado se abre
      if (portal) portal.className = 'tc-puerta';
      if (registro) registro.className = 'tc-puerta';
      nav.prepend(boton);
    }
    const nota = doc.createElement('p');
    nota.className = 'tc-sesion-nota';
    nota.innerHTML = '¿No eres tú? <button type="button" class="tc-sesion-salir">Cerrar sesión</button>';
    (tipo === 'familia' ? portal : boton)?.insertAdjacentElement('afterend', nota);
    nota.querySelector('button').addEventListener('click', () => acciones.salir?.());
  }
  if (tipo === 'staff') boton.querySelector('small').textContent = nombre ? `Sesión abierta: ${nombre}` : 'Tu sesión sigue abierta';
  // En captura: antes de que las puertas abran el formulario de contraseña. Una sola vez.
  if (!doc.__tcSesion) {
    doc.__tcSesion = true;
    doc.addEventListener('click', e => {
      const t = e.target.closest?.('#abreStaff');
      if (!t || t.dataset.conSesion !== '1') return;
      e.preventDefault(); e.stopPropagation();
      if (acciones.entrar) entra(t); else acciones.espera = true; // tocó antes de que cargara la app
    }, true);
  }
  if (acciones.espera && acciones.entrar && tipo === 'staff') { acciones.espera = false; entra(boton); }
}
function entra(boton) {
  boton.disabled = true;
  Promise.resolve(acciones.entrar()).finally(() => { boton.disabled = false; });
}

function restaura(doc) {
  const boton = doc?.getElementById('abreStaff'), nav = boton?.closest('.tc-puertas');
  if (!nav?.dataset.sesion || !original) return;
  const portal = nav.querySelector('[data-familia="portal"]'), registro = nav.querySelector('[data-familia="registro"]');
  delete nav.dataset.sesion;
  if (original.titular) doc.querySelector('.tc-titular').innerHTML = original.titular;
  delete boton.dataset.conSesion;
  boton.removeAttribute('aria-label');
  pon(boton, 'tc-enlace', original.boton, 'Acceso del equipo del club');
  if (original.arco) boton.querySelector('.tc-icono-staff svg path')?.setAttribute('d', original.arco);
  nav.querySelector('.tc-enlaces')?.prepend(boton);
  if (portal) { pon(portal, 'tc-puerta principal', ...original.portal); nav.prepend(portal); }
  if (registro) { pon(registro, 'tc-puerta oro', original.registro); portal ? portal.after(registro) : nav.prepend(registro); }
  nav.querySelector('.tc-sesion-nota')?.remove();
}

/* Sin sesión (o la guardada ya no sirvió): Home como viene en el HTML. */
export function puertasSinSesion(doc = globalThis.document) {
  const tocaba = acciones.espera;
  acciones.entrar = acciones.salir = null; acciones.espera = false;
  restaura(doc);
  if (tocaba) doc.getElementById('abreStaff')?.click(); // ya había tocado: se le abre el login
}
