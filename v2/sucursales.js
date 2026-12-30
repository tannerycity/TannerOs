/* Cambiar de sucursal (30/12/2026).

   Un cliente: "Tenemos dos sedes. Me gustaría llevarlas de manera
   independiente". Cada sucursal es un club en el sistema (sus jugadores, su
   cobranza, su staff, sus familias). Quien pertenece a más de uno (el dueño, un
   coordinador) ve arriba del menú "Cambiar de sucursal".

   Cómo funciona: v2_my_context da un renglón por club y todas las pantallas
   usan el primero. La elección se guarda en ESTE teléfono (no en la cuenta:
   la demo comparte cuenta entre visitantes) y ordenaContextos la pone primero
   en cada respuesta (v2/permisos-guardados.js). Elegir otra borra lo guardado
   de permisos y abre el inicio de esa sucursal.

   No es seguridad: cada consulta la sigue autorizando la base con la
   membresía real. Elegir un club al que no perteneces no hace nada. */

import { PASE_DEMO } from './entrada-sesion.js';

const PREFIJO = 'tc-sucursal:';
const llave = uid => `${PREFIJO}${uid}`;

export function sucursalElegida(uid, store = globalThis.localStorage) {
  try { return uid ? store?.getItem(llave(uid)) || '' : ''; } catch { return ''; }
}

// Pone primero el club elegido en este teléfono; si ya no pertenece a él, se
// queda el orden de la base (el más antiguo primero).
export function ordenaContextos(filas, uid, store) {
  if (!Array.isArray(filas) || filas.length < 2) return filas;
  const elegida = sucursalElegida(uid, store);
  const i = elegida ? filas.findIndex(f => f?.organization_id === elegida) : -1;
  if (i <= 0) return filas;
  return [filas[i], ...filas.slice(0, i), ...filas.slice(i + 1)];
}

// "Halcones FC · Sur (demo)" → "Sur"; si no tiene apellido, el nombre entero.
export function nombreCorto(nombre, todos = []) {
  const limpio = s => String(s || '').replace(/\s*\(demo\)\s*$/i, '').trim();
  const n = limpio(nombre);
  const partes = n.split(/\s+·\s+/);
  if (partes.length > 1) return partes.slice(1).join(' · ');
  // La principal no lleva apellido: si las otras sí, es la "Principal".
  return todos.some(t => limpio(t).startsWith(`${n} · `)) ? 'Principal' : n;
}

export function clubesDistintos(filas) {
  const vistos = new Set();
  return (filas || []).filter(f => f?.organization_id && !vistos.has(f.organization_id) && vistos.add(f.organization_id));
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function eligeSucursal(orgId, uid, { store = globalThis.localStorage, ir = '/?vestidor' } = {}) {
  try { store.setItem(llave(uid), orgId); } catch { /* sin almacenamiento: se queda la principal */ }
  // Lo guardado de "quién soy" es del club anterior.
  try { for (const k of Object.keys(sessionStorage)) if (k.startsWith('tc-permisos:')) sessionStorage.removeItem(k); } catch { /* nada */ }
  // Cambiar de sucursal es un toque explícito dentro del vestidor: entra directo
  // al de la otra, no a las puertas de inicio. Es el mismo pase de un solo uso
  // de la demo (v2/entrada-sesion.js): vive en esta pestaña, nunca en una liga.
  try { sessionStorage.setItem(PASE_DEMO, '1'); } catch { /* sin almacenamiento: verá "Entrar al vestidor" */ }
  if (ir) globalThis.location.href = ir;
}

/* Pinta el selector arriba del menú si la persona tiene más de un club. */
export async function pintaSucursales(rpc, ctx, doc = globalThis.document) {
  const nav = doc?.getElementById('sidebarNav');
  if (!nav || !ctx?.organization_id) return false;
  const filas = clubesDistintos(await rpc('v2_my_context'));
  doc.getElementById('tosSucursal')?.remove();
  if (filas.length < 2) return false;
  const nombres = filas.map(f => f.organization_name);
  const actual = filas.find(f => f.organization_id === ctx.organization_id) || filas[0];
  const caja = doc.createElement('div');
  caja.id = 'tosSucursal';
  caja.className = 'tos-sucursal';
  caja.innerHTML = `<button type="button" class="tos-sucursal-boton" aria-expanded="false" aria-controls="tosSucursalLista">
      <small>Sucursal</small><b>${esc(nombreCorto(actual.organization_name, nombres))}</b><span class="tos-icon tos-icon-chevron" aria-hidden="true"></span></button>
    <div class="tos-sucursal-lista" id="tosSucursalLista" role="menu" hidden>
      <p class="tos-sucursal-titulo">Cambiar de sucursal</p>
      ${filas.map(f => `<button type="button" role="menuitemradio" aria-checked="${f.organization_id === actual.organization_id}" data-sucursal="${esc(f.organization_id)}">
        <span class="tos-icon ${f.organization_id === actual.organization_id ? 'tos-icon-check' : ''}" aria-hidden="true"></span><b>${esc(nombreCorto(f.organization_name, nombres))}</b><small>${esc(String(f.organization_name).replace(/\s*\(demo\)\s*$/i, ''))}</small></button>`).join('')}
    </div>`;
  nav.before(caja);
  const boton = caja.querySelector('.tos-sucursal-boton'), lista = caja.querySelector('.tos-sucursal-lista');
  boton.addEventListener('click', () => { const abre = lista.hidden; lista.hidden = !abre; boton.setAttribute('aria-expanded', String(abre)); });
  lista.addEventListener('click', e => {
    const b = e.target.closest('[data-sucursal]');
    if (!b) return;
    if (b.dataset.sucursal === actual.organization_id) { lista.hidden = true; boton.setAttribute('aria-expanded', 'false'); return; }
    eligeSucursal(b.dataset.sucursal, ctx.user_id);
  });
  return true;
}
