/* MODO CLARO / OSCURO (29/12/2026).
 *
 * Presidencia: "que toda la aplicación tuviera un modo oscuro y modo claro,
 * sobre todo en el calendario".
 *
 * Tres opciones, guardadas en ESTE dispositivo (no en la cuenta: el iPad de la
 * banca y el celular de cada profe eligen lo suyo):
 *   auto    sigue el modo del celular (de entrada)
 *   claro
 *   oscuro
 * Lo que se aplica queda en <html data-tema="claro|oscuro">; las pantallas que
 * ya tienen versión oscura la toman de ahí (por fases: primero el calendario).
 */
export const LLAVE_TEMA = 'tos:tema';
export const TEMAS = ['auto', 'claro', 'oscuro'];

const consulta = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

export function temaElegido() {
  try { const t = localStorage.getItem(LLAVE_TEMA); return TEMAS.includes(t) ? t : 'auto'; }
  catch (_) { return 'auto'; }
}

export function temaQueToca(elegido = temaElegido(), celularOscuro = Boolean(consulta?.matches)) {
  if (elegido === 'claro' || elegido === 'oscuro') return elegido;
  return celularOscuro ? 'oscuro' : 'claro';
}

export function aplicaTema(elegido = temaElegido()) {
  const raiz = document.documentElement;
  raiz.dataset.tema = temaQueToca(elegido);
  raiz.dataset.temaElegido = elegido;
  document.dispatchEvent(new CustomEvent('tos:tema', { detail: { elegido, tema: raiz.dataset.tema } }));
  return raiz.dataset.tema;
}

export function eligeTema(t) {
  const elegido = TEMAS.includes(t) ? t : 'auto';
  try { if (elegido === 'auto') localStorage.removeItem(LLAVE_TEMA); else localStorage.setItem(LLAVE_TEMA, elegido); } catch (_) { /* modo privado */ }
  return aplicaTema(elegido);
}

/* El control: tres botones como el segmentado de iOS. */
const ICONO = {
  claro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  oscuro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>',
  auto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/></svg>'
};
const NOMBRE = { claro: 'Claro', oscuro: 'Oscuro', auto: 'Auto' };

export function controlDeTema() {
  const caja = document.createElement('div');
  caja.className = 'tos-tema';
  caja.setAttribute('role', 'group');
  caja.setAttribute('aria-label', 'Apariencia');
  const pinta = () => {
    const e = temaElegido();
    caja.innerHTML = ['claro', 'oscuro', 'auto'].map(t =>
      `<button type="button" data-tema-elige="${t}" aria-pressed="${e === t}" aria-label="${NOMBRE[t]}" title="${t === 'auto' ? 'Como el celular' : NOMBRE[t]}">${ICONO[t]}<span>${NOMBRE[t]}</span></button>`).join('');
  };
  pinta();
  caja.addEventListener('click', ev => {
    const b = ev.target.closest('[data-tema-elige]'); if (!b) return;
    eligeTema(b.dataset.temaElige); pinta();
  });
  return caja;
}

if (typeof document !== 'undefined') {
  aplicaTema();
  consulta?.addEventListener?.('change', () => { if (temaElegido() === 'auto') aplicaTema('auto'); });
}
