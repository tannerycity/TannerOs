/* El Tercer Tiempo (29/12/2026). Presidencia: "ya acabó el partido, profe;
   ahora te faltan 2". Al guardar la lista de hoy, una sola tarjeta junta lo
   que sigue: escribirle a quien lleva 2 faltas o más, decir si llegó alguien
   nuevo y si apareció lo que buscábamos. "Nadie nuevo" sólo se recuerda en
   este celular, para no preguntarlo dos veces por la misma lista. */
import { bonito } from '/v2/marketing/crecer/crecer.js?v=20261229b';
import { CIERRE } from '/v2/hoy-entrenas.js?v=20261229a';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const llave = id => `tercerTiempo:${id}`;
export function leeNuevo(id) { try { return localStorage.getItem(llave(id)) || ''; } catch { return ''; } }
export function anotaNuevo(id, v) { try { localStorage.setItem(llave(id), v); } catch { /* sin memoria: vuelve a preguntar */ } }

export const faltanDe = l => l.filter(x => !x.listo).length;
export const textoFaltan = n => n === 1 ? 'Te falta 1' : `Te faltan ${n}`;

const PALOMA = '<b class="tt-ok" aria-hidden="true">✓</b>';
function fila(x, i) {
  if (x.tipo === 'falta') return `<div class="as-falta" data-i="${i}">${x.listo ? PALOMA : ''}<strong>${esc(x.name)}</strong><span>${x.missed} faltas seguidas</span>${
    x.listo ? '<em>Listo, ya le escribiste</em>'
      : x.abierto ? '<div><button type="button" class="as-falta-btn" data-si>Sí, lo envié</button><button type="button" class="secondary" data-no>Todavía no</button></div>'
        : `<button type="button" class="as-falta-btn" data-escribe>${esc(x.guardian?.name ? `Escribirle a ${bonito(x.guardian.name)}` : 'Escribirle a su familia')}</button>`}</div>`;
  if (x.tipo === 'nuevo') return `<div class="as-falta" data-i="${i}">${x.listo ? PALOMA : ''}<strong>¿Llegó un niño nuevo?</strong>${
    x.listo ? `<em>${{ si: 'Listo, ya está apuntado', familia: 'Listo, lo llena su familia' }[x.valor] || 'Listo, nadie nuevo'}</em>`
      : '<div><button type="button" class="as-falta-btn" data-apunta>Apuntarlo</button><button type="button" class="secondary" data-nadie>Nadie nuevo</button></div>'}</div>`;
  return `<div class="as-falta" data-i="${i}">${x.listo ? PALOMA : ''}<strong>¿Apareció lo que buscábamos?</strong>${x.busca ? `<span>${esc(x.busca)}</span>` : ''}${
    x.listo ? `<em>${esc(CIERRE[x.valor] || 'Guardado')}</em>`
      : `<div class="tt-tres">${Object.entries(CIERRE).map(([k, l]) => `<button type="button" class="secondary" data-cierre="${k}">${l}</button>`).join('')}</div>`}</div>`;
}
export const filas = l => l.map(fila).join('');
export const barra = l => l.map(x => `<i class="${x.listo ? 'lleno' : ''}"></i>`).join('');
