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

/* Con la sesión abierta y en las puertas: "Staff" pasa a "Entrar al vestidor"
   (un toque, sin contraseña) y abajo sale "¿No eres tú? Cerrar sesión".
   entrar() y salir() los pone la app. */
export function puertasConSesion({ doc = globalThis.document, nombre = '', entrar, salir } = {}) {
  const boton = doc?.getElementById('abreStaff');
  if (!boton || boton.dataset.conSesion === '1') return;
  boton.dataset.conSesion = '1';
  const b = boton.querySelector('.tc-puerta-txt b'), s = boton.querySelector('.tc-puerta-txt small');
  if (b) b.textContent = 'Entrar al vestidor';
  if (s) s.textContent = nombre ? `Sesión abierta: ${nombre}. Un toque y entras` : 'Tu sesión sigue abierta. Un toque y entras';
  boton.setAttribute('aria-label', 'Entrar al vestidor con tu sesión abierta');
  // El candado se abre: ya estás adentro (25/11/2026).
  const arco = boton.querySelector('.tc-icono-staff svg path');
  if (arco) arco.setAttribute('d', 'M8.5 10.5V8a3.5 3.5 0 0 1 6.9-.9');
  // En captura: antes de que las puertas abran el formulario de contraseña. Una sola vez.
  acciones.entrar = entrar; acciones.salir = salir;
  if (!doc.__tcSesion) {
    doc.__tcSesion = true;
    doc.addEventListener('click', e => {
      const t = e.target.closest?.('#abreStaff');
      if (!t || t.dataset.conSesion !== '1') return;
      e.preventDefault(); e.stopPropagation();
      t.disabled = true;
      Promise.resolve(acciones.entrar?.()).finally(() => { t.disabled = false; });
    }, true);
  }
  const nota = doc.createElement('p');
  nota.className = 'tc-sesion-nota';
  nota.innerHTML = '¿No eres tú? <button type="button" class="tc-sesion-salir">Cerrar sesión</button>';
  boton.insertAdjacentElement('afterend', nota);
  nota.querySelector('button').addEventListener('click', () => acciones.salir?.());
}
const acciones = { entrar: null, salir: null };

/* Al cerrar sesión, la puerta vuelve a ser "Staff" (login). */
export function puertasSinSesion(doc = globalThis.document) {
  const boton = doc?.getElementById('abreStaff');
  if (!boton || boton.dataset.conSesion !== '1') return;
  boton.dataset.conSesion = '0';
  const b = boton.querySelector('.tc-puerta-txt b'), s = boton.querySelector('.tc-puerta-txt small');
  if (b) b.textContent = 'Staff';
  if (s) s.textContent = 'Acceso del equipo del club';
  boton.removeAttribute('aria-label');
  doc.querySelector('.tc-sesion-nota')?.remove();
}
