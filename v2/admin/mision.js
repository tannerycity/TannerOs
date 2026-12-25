// Misiones: configurar el club como en un videojuego.
//
// Pedido (24/12/2026): "que todo sea así, mientras más fácil se lo pongas a la
// gente, más fácil para mí". Cada pantalla de la Oficina del club se vuelve
// una misión con dos caras:
//
//   · Recorrido: un paso a la vez, botones grandes Atrás / Siguiente y al
//     final "Terminar misión" (+100 puntos y festejo).
//   · Tablero: cuando ya está configurada, cada paso es una ficha grande con
//     su resumen; se toca, se cambia ese paso y se guarda.
//
// La misión no reescribe la pantalla: toma los campos que ya existen (con su
// lógica y validaciones) y los muestra de uno en uno. "Ver todo junto" (o
// ?todo=1) deja la pantalla clásica para quien la prefiere.
import { PUNTOS_POR_RETO, arranque, cuantosListos, seguro } from '/v2/admin/juego.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PALOMITA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

// La liga lleva la ruta completa: con <base href="/"> un "?todo=1" suelto
// mandaba al inicio.
const ligaTodoJunto = () => { const u = new URL(location.href); u.searchParams.set('todo', '1'); return u.pathname + u.search + u.hash; };
export const modoTodoJunto = (url = location.href) => new URL(url).searchParams.get('todo') === '1';

/**
 * montaMision({ raiz, original, titulo, icono, pasos, guardar, volver })
 *   raiz      dónde se pinta la misión (se inserta al principio)
 *   original  el contenido clásico; se esconde en modo misión
 *   pasos     [{ id, titulo, ayuda, icono, nodos: () => [Element], listo: () => bool,
 *                resumen: () => string, valida: () => string|null }]
 *   guardar   async () => true | string (mensaje de error)
 *   volver    a dónde lleva "Volver a la Oficina"
 */
// iconoDe: la pantalla pasa su shellIcon (así la misión no carga el shell
// en páginas que no lo usan, como Centro Tanner).
export function montaMision({ raiz, original, titulo, icono = 'star', pasos, guardar, volver = '/admin/', alCambiarPaso, iconoDe = () => '' }) {
  const shellIcon = n => { try { return iconoDe(n) || ''; } catch (_) { return ''; } };
  if (modoTodoJunto()) {
    const aviso = document.createElement('a');
    aviso.className = 'mision-volver-modo'; aviso.href = location.pathname + location.hash;
    aviso.textContent = 'Volver al modo misión';
    raiz.prepend(aviso);
    return null;
  }
  const caja = document.createElement('section');
  caja.className = 'mision'; caja.setAttribute('aria-live', 'polite');
  raiz.prepend(caja);
  original?.classList.add('mision-oculto');
  // Los campos que se muestran en un paso vuelven aquí al cambiar de paso:
  // así siguen en la página y la lógica de la pantalla los encuentra por id.
  const deposito = document.createElement('div');
  deposito.className = 'mision-deposito'; deposito.hidden = true;
  caja.after(deposito);
  const guarda = () => { const slot = caja.querySelector('.mision-campos'); if (slot) while (slot.firstChild) deposito.appendChild(slot.firstChild); };
  const estado = { ...arranque(pasos), error: '', guardando: false, hecha: false };

  const pinta = () => {
    guarda();
    const total = pasos.length, listos = cuantosListos(pasos);
    if (estado.hecha) return pintaHecha();
    const enPaso = estado.vista !== 'tablero';
    const p = pasos[estado.paso];
    const puntos = pasos.map((x, i) => `<i data-estado="${seguro(() => x.listo?.(), false) ? 'hecho' : i === estado.paso && enPaso ? 'siguiente' : 'pendiente'}"></i>`).join('');
    caja.innerHTML = `<header class="mision-cab">
        <span class="juego-nivel-ico" aria-hidden="true">${shellIcon(icono)}</span>
        <span class="mision-cab-txt"><small>MISIÓN</small><strong>${esc(titulo)}</strong></span>
        <span class="mision-cuenta"><strong>${listos}/${total}</strong><small>LISTOS</small></span>
        <div class="juego-barra mision-barra" role="img" aria-label="${listos} de ${total} pasos listos">${puntos}</div>
      </header>
      ${enPaso ? `<div class="mision-paso" data-paso="${esc(p.id)}">
          <small class="mision-n">${estado.vista === 'recorrido' ? `PASO ${estado.paso + 1} DE ${total}` : 'EDITAR'}</small>
          <h2>${esc(p.titulo)}</h2>${p.ayuda ? `<p class="mision-ayuda">${esc(p.ayuda)}</p>` : ''}
          <div class="mision-campos"></div>
          ${estado.error ? `<div class="mision-error" role="alert">${esc(estado.error)}</div>` : ''}
        </div>
        <nav class="mision-nav">${botonesPaso()}</nav>`
      : `<div class="mision-tablero">${pasos.map((x, i) => {
          const ok = seguro(() => x.listo?.(), false);
          return `<button type="button" class="mision-ficha${ok ? ' ok' : ' falta'}" data-editar="${i}">
            <span class="mision-ficha-estado" aria-hidden="true">${ok ? PALOMITA : '<b>!</b>'}</span>
            <span class="oficina-ficha-ico" aria-hidden="true">${shellIcon(x.icono || icono)}</span>
            <strong>${esc(x.titulo)}</strong><small>${esc(seguro(() => x.resumen?.(), '') || (ok ? 'Listo' : 'Falta'))}</small></button>`;
        }).join('')}</div>
        ${estado.aviso ? `<div class="mision-ok" role="status">${esc(estado.aviso)}</div>` : ''}
        <nav class="mision-nav mision-nav-tablero"><button type="button" class="mision-sec" data-accion="recorrido">Hacer la misión desde el principio</button></nav>`}
      <a class="mision-todo" href="${esc(ligaTodoJunto())}">Ver todo junto</a>`;
    if (enPaso) {
      const slot = caja.querySelector('.mision-campos');
      for (const n of seguro(() => p.nodos(), []) || []) if (n) slot.appendChild(n);
      alCambiarPaso?.(p);
      setTimeout(() => slot.querySelector('input:not([type=hidden]):not([type=color]),textarea,select')?.focus({ preventScroll: true }), 30);
    }
  };
  const botonesPaso = () => {
    if (estado.vista === 'paso') return `<button type="button" class="mision-sec" data-accion="tablero">Cancelar</button>
      <button type="button" class="juego-boton juego-boton-solo" data-accion="guardar"${estado.guardando ? ' disabled' : ''}>${estado.guardando ? 'Guardando…' : 'Guardar'}</button>`;
    const ultimo = estado.paso === pasos.length - 1;
    return `${estado.paso > 0 ? '<button type="button" class="mision-sec" data-accion="atras">Atrás</button>' : `<a class="mision-sec" href="${esc(volver)}">Salir</a>`}
      <button type="button" class="juego-boton juego-boton-solo" data-accion="${ultimo ? 'terminar' : 'siguiente'}"${estado.guardando ? ' disabled' : ''}>${estado.guardando ? 'Guardando…' : ultimo ? 'Terminar misión' : 'Siguiente'}</button>`;
  };
  const pintaHecha = () => {
    guarda();
    caja.innerHTML = `<div class="mision-hecha">
        <span class="juego-festejo-ico" aria-hidden="true">${shellIcon('trophy')}</span>
        <small>MISIÓN CUMPLIDA · +${PUNTOS_POR_RETO} PUNTOS</small>
        <h2>¡${esc(titulo)} listo!</h2>
        <p>Quedó guardado. Puedes regresar cuando quieras a cambiar algo.</p>
        <a class="juego-boton juego-boton-solo" href="${esc(volver)}">Volver a la Oficina</a>
        <button type="button" class="mision-sec" data-accion="tablero">Ver lo que quedó</button>
      </div>`;
    caja.querySelector('.juego-boton')?.focus();
  };
  const valida = () => seguro(() => pasos[estado.paso].valida?.() || null, null);
  const corre = async final => {
    const err = valida();
    if (err) { estado.error = err; pinta(); return; }
    estado.guardando = true; estado.error = ''; pinta();
    const r = await Promise.resolve(seguro(() => guardar(), 'No se pudo guardar.')).catch(e => e?.message || 'No se pudo guardar.');
    estado.guardando = false;
    if (r !== true) { estado.error = typeof r === 'string' ? r : 'No se pudo guardar.'; pinta(); return; }
    if (final) estado.hecha = true; else { estado.vista = 'tablero'; estado.aviso = `${pasos[estado.paso].titulo}: guardado.`; }
    pinta();
  };
  caja.addEventListener('click', e => {
    const b = e.target.closest('[data-accion],[data-editar]'); if (!b || estado.guardando) return;
    if (b.dataset.editar != null) { estado.vista = 'paso'; estado.paso = Number(b.dataset.editar); estado.error = ''; estado.aviso = ''; pinta(); return; }
    const a = b.dataset.accion;
    if (a === 'siguiente') { const err = valida(); if (err) { estado.error = err; pinta(); return; } estado.error = ''; estado.paso++; pinta(); }
    else if (a === 'atras') { estado.error = ''; estado.paso--; pinta(); }
    else if (a === 'terminar') corre(true);
    else if (a === 'guardar') corre(false);
    else if (a === 'tablero') { estado.vista = 'tablero'; estado.hecha = false; estado.error = ''; pinta(); }
    else if (a === 'recorrido') { estado.vista = 'recorrido'; estado.paso = 0; estado.aviso = ''; pinta(); }
  });
  // Enter en un campo de texto avanza (como en un juego: siempre hacia adelante).
  caja.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'BUTTON' || e.target.tagName === 'A') return;
    if (!e.target.closest('.mision-campos')) return;
    e.preventDefault(); caja.querySelector('.mision-nav .juego-boton')?.click();
  });
  pinta();
  return { repinta: pinta, estado };
}
