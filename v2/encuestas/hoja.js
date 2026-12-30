/* La hoja que sube desde abajo, la misma en Encuestas y en La Voz Tanner. */
import { esc } from '/v2/metricas/graficas.js';
export function hojaDe(hoja) {
  hoja.addEventListener('click', e => { if (e.target === hoja || e.target.closest('[data-cierra]')) hoja.close(); });
  return (titulo, html) => { hoja.innerHTML = `<header><h2 id="vzHojaT">${esc(titulo)}</h2><button type="button" data-cierra aria-label="Cerrar">×</button></header><div id="vzHojaC">${html}</div>`; if (!hoja.open) hoja.showModal(); hoja.scrollTop = 0; return document.getElementById('vzHojaC'); };
}
