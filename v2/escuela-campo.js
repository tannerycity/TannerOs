/* ELIGE SU ESCUELA (26/12/2026). Se usa en el registro, en visorias y en la
 * ficha del Tanner. Al tocar el campo salen las escuelas que el club ya tiene;
 * si no está, se escribe y se guarda así (el club la revisa después). El campo
 * sigue siendo un <input>: sin catálogo o si falla, funciona como siempre. */
import { leeEscuela, llano } from '/v2/escuelas.js';
export const NO_VA = 'Todavía no va a la escuela';

export function montaEscuela(input, promesa) {
  if (!input || input.dataset.escuela) return;
  input.dataset.escuela = '1'; input.autocomplete = 'off'; input.setAttribute('autocapitalize', 'words');
  if (!document.querySelector('link[data-escuela]')) document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="/v2/escuela-campo.css" data-escuela>');
  const id = `${input.id || input.name || 'escuela'}Lista`, caja = document.createElement('div');
  caja.className = 'esc-lista'; caja.id = id; caja.hidden = true; caja.setAttribute('role', 'listbox'); caja.setAttribute('aria-label', 'Escuelas');
  // Vive dentro de la etiqueta: por eso el toque se detiene en la lista (abajo).
  const hueco = document.createElement('div'); hueco.className = 'esc-campo'; input.before(hueco); hueco.append(input, caja);
  for (const [k, v] of [['role', 'combobox'], ['aria-autocomplete', 'list'], ['aria-expanded', 'false'], ['aria-controls', id]]) input.setAttribute(k, v);
  if (!input.placeholder || /nombre de la escuela/i.test(input.placeholder)) input.placeholder = 'Escríbela o elígela';
  let nombres = [], activa = -1;
  Promise.resolve(promesa).then(l => { nombres = (Array.isArray(l) ? l : []).map(x => x.name || x).filter(Boolean); if (document.activeElement === input) pinta(); }).catch(() => {});

  const opciones = () => {
    const q = llano(input.value), exacta = nombres.some(n => llano(n) === q);
    const va = nombres.filter(n => exacta || !q || q.split(' ').every(p => llano(n).includes(p)));
    return [...(q.length > 1 && !exacta && input.value.trim() !== NO_VA ? [{ v: input.value.trim().replace(/\s+/g, ' '), nueva: true }] : []).slice(0, 1), ...va.map(v => ({ v })), { v: NO_VA, no: true }]
      .sort((a, b) => (a.nueva && va.length ? 1 : 0) - (b.nueva && va.length ? 1 : 0));
  };
  function pinta() {
    const o = opciones(); activa = -1; input.removeAttribute('aria-activedescendant');
    caja.replaceChildren(...o.map((x, i) => {
      const b = document.createElement('div'); b.className = `esc-op${x.nueva ? ' nueva' : ''}${x.no ? ' no' : ''}`; b.id = `${id}${i}`; b.setAttribute('role', 'option'); b.dataset.v = x.v; b.setAttribute('aria-selected', String(input.value === x.v));
      if (x.nueva) { const s = document.createElement('small'); s.textContent = 'No está en la lista. Usar:'; b.append(s); }
      b.append(x.v); return b;
    }));
    caja.hidden = false; caja.scrollTop = 0; input.setAttribute('aria-expanded', 'true');
  }
  const cierra = () => { caja.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const pone = v => { input.value = v; for (const t of ['input', 'change']) input.dispatchEvent(new Event(t, { bubbles: true })); };
  const elige = v => { pone(v); cierra(); };
  input.addEventListener('focus', pinta); input.addEventListener('click', () => { if (caja.hidden) pinta(); });
  input.addEventListener('input', e => { if (e.isTrusted) pinta(); });
  // El dedo no le quita el foco al campo antes de elegir.
  caja.addEventListener('mousedown', e => e.preventDefault());
  caja.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); const b = e.target.closest('.esc-op'); if (b) elige(b.dataset.v); });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !caja.hidden) { e.stopPropagation(); return cierra(); }
    const ops = [...caja.children];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (caja.hidden) return pinta();
      activa = (activa + (e.key === 'ArrowDown' ? 1 : -1) + ops.length) % ops.length; ops.forEach((x, i) => x.classList.toggle('viendo', i === activa)); ops[activa].scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', ops[activa].id);
    } else if (e.key === 'Enter' && !caja.hidden && activa >= 0) { e.preventDefault(); elige(ops[activa].dataset.v); }
  });
  // Al tocar "Seguir" con la lista abierta, cerrarla de golpe movía el botón y
  // el toque caía en otro lado: se espera a que termine el toque.
  let apretado = false;
  document.addEventListener('pointerdown', () => { apretado = true; }, true);
  for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { apretado = false; }, true);
  const cierraLuego = () => setTimeout(() => { if (document.activeElement === input) return; if (apretado) cierraLuego(); else cierra(); }, 80);
  // "lux" escrito a mano queda como "Instituto Lux", si sólo hay una posible.
  input.addEventListener('blur', () => {
    cierraLuego(); const e = leeEscuela(input.value); if (e.clase !== 'escuela') return;
    const iguales = nombres.filter(n => { const x = leeEscuela(n); return x.base === e.base && (!e.tipo || !x.tipo || x.tipo === e.tipo); });
    if (iguales.length === 1 && iguales[0] !== input.value) pone(iguales[0]);
  });
}
