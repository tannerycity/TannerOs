/* Tablero de la plantilla (23/12/2026).
 *
 * Presidencia: "los datos del uniforme, el número y los que no van... que
 * fueran como cards y se viera en los niños que faltan su cara... es como un
 * record para tenerlo en cuenta y mejorar". Antes eran franjas de colores
 * apiladas que empujaban la plantilla hacia abajo. Ahora es una fila de
 * tarjetas del mismo tamaño, tipo widget: el número grande, una barra de
 * avance y las caras de quienes faltan. Al tocar una se resuelve ahí mismo
 * (cada módulo abre su hoja). Cuando una llega al 100% se hace chica, con su
 * palomita: se ganó.
 *
 * Sólo arma el HTML; cada módulo (uniformes, números, inasistencia, posición)
 * decide qué pinta y qué hace al tocarla.
 */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nombreDe = p => [p?.first_name, p?.last_name].filter(Boolean).join(' ').trim() || p?.name || 'Tanner';
const inicialesDe = p => nombreDe(p).split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase();

/* Hasta `max` caras encimadas y "+N" con el resto. */
export function caras(jugadores = [], max = 4) {
  const vis = jugadores.slice(0, max), resto = jugadores.length - vis.length;
  return `<span class="tb-caras" aria-hidden="true">${vis.map(p => `<span class="tb-cara">${p?._photoUrl ? `<img src="${esc(p._photoUrl)}" alt="" loading="lazy">` : esc(inicialesDe(p))}</span>`).join('')}${resto > 0 ? `<span class="tb-cara tb-mas">+${resto}</span>` : ''}</span>`;
}

/* La tarjeta. tono: 'rojo' (urgente), 'oro' (pendiente), 'verde' (completa). */
export function tarjeta({ id, clases = '', eyebrow, grande, sub = '', pct = null, tono = 'oro', accion = 'Ver', jugadores = [], completa = false, etiqueta = '' }) {
  const barra = pct == null ? '' : `<span class="tb-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></span>`;
  if (completa) {
    return `<button type="button" id="${esc(id)}" class="tb-card tb-completa ${clases}" aria-label="${esc(etiqueta || `${eyebrow}: ${grande}`)}">`
      + `<span class="tb-palomita" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-10"/></svg></span>`
      + `<span class="tb-txt"><small>${esc(eyebrow)}</small><strong>${esc(grande)}</strong></span></button>`;
  }
  return `<button type="button" id="${esc(id)}" class="tb-card tb-${esc(tono)} ${clases}"${etiqueta ? ` aria-label="${esc(etiqueta)}"` : ''}>`
    + `<span class="tb-eyebrow">${esc(eyebrow)}</span>`
    + `<strong class="tb-grande">${esc(grande)}</strong>`
    + (sub ? `<small class="tb-sub">${esc(sub)}</small>` : '')
    + barra
    + `<span class="tb-pie">${caras(jugadores)}<b class="tb-accion">${esc(accion)} <span aria-hidden="true">›</span></b></span></button>`;
}

let listos = false;
export function estilosTablero() {
  if (listos || typeof document === 'undefined') return; listos = true;
  const s = document.createElement('style');
  s.textContent = `
.tb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;margin:0 0 16px}
.tb-grid>[hidden]{display:none!important}
.tb-grid>div{display:contents}
.tb-card{display:flex;flex-direction:column;align-items:stretch;gap:6px;min-height:150px;padding:14px;border-radius:18px;border:1px solid oklab(from #e4ebe9 calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);background:oklab(from #fff max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:oklab(from #0b2a33 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);font:inherit;text-align:left;cursor:pointer;transition:transform .14s ease,box-shadow .14s ease;margin:0!important;width:auto!important}
.tb-card:hover{box-shadow:0 10px 24px rgba(7,25,30,.08)}
.tb-card:active{transform:scale(.98)}
.tb-eyebrow{font-size:11px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:oklab(from #5f7076 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)}
.tb-grande{font-family:'Barlow Condensed',Inter,sans-serif;font-size:26px;font-weight:800;line-height:1.05;letter-spacing:.01em}
.tb-sub{font-size:12.5px;font-weight:600;color:oklab(from #5f7076 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);line-height:1.3}
.tb-barra{display:block;height:7px;border-radius:999px;background:oklab(from #eef2f1 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);overflow:hidden;margin-top:2px}
.tb-barra i{display:block;height:100%;border-radius:999px;background:#c6ac5c}
.tb-pie{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto;padding-top:6px}
.tb-caras{display:flex;align-items:center;padding-left:6px}
.tb-cara{width:30px;height:30px;margin-left:-6px;border-radius:50%;border:2px solid oklab(from #fff calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);background:oklab(from #e3f1f3 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:oklab(from #0b3d4a calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);display:grid;place-items:center;font-size:11px;font-weight:800;overflow:hidden}
.tb-cara img{width:100%;height:100%;object-fit:cover}
.tb-mas{background:oklab(from #eef2f1 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:oklab(from #5f7076 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)}
.tb-accion{font-size:13px;font-weight:800;color:oklab(from #087d8e calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);white-space:nowrap}
.tb-rojo{border-color:oklab(from #f3c9c2 calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);background:oklab(from #fdf3f1 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b)}
.tb-rojo .tb-eyebrow,.tb-rojo .tb-grande{color:oklab(from #b23a21 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)}
.tb-rojo .tb-accion{color:oklab(from #b23a21 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)}
.tb-oro .tb-grande{color:oklab(from #0b2a33 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)}
.tb-completa{min-height:0;flex-direction:row;align-items:center;gap:10px;padding:10px 14px;background:oklab(from #f7f9f8 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b)}
.tb-completa .tb-txt{display:flex;flex-direction:column;gap:1px}
.tb-completa small{font-size:11px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:oklab(from #5f7076 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)}
.tb-completa strong{font-size:14px;color:oklab(from #246746 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)}
.tb-palomita{width:28px;height:28px;flex:none;border-radius:50%;background:#246746;color:#fff;display:grid;place-items:center}
.tb-palomita svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
.tb-grid .tb-card{padding:14px;margin:0;border-radius:18px;gap:6px;display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;text-align:left;background:oklab(from #fff max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);border:1px solid oklab(from #e4ebe9 calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);color:oklab(from #0b2a33 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);font-weight:400;font-size:inherit;line-height:normal}
.tb-grid .tb-card .tb-accion{background:none;color:oklab(from #087d8e calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);padding:0;border-radius:0;font-size:13px;font-weight:800}
.tb-grid .tb-card .tb-sub{display:block;margin:0;font-weight:600;color:oklab(from #5f7076 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);font-size:12.5px}
.tb-grid .tb-card span{background:none}
.tb-grid .tb-card .tb-barra{background:oklab(from #eef2f1 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b)}.tb-grid .tb-card .tb-cara{background:oklab(from #e3f1f3 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b)}.tb-grid .tb-card .tb-cara.tb-mas{background:oklab(from #eef2f1 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b)}
.tb-grid .tb-rojo{background:oklab(from #fdf3f1 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);border-color:oklab(from #f3c9c2 calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b)}
.tb-grid .tb-rojo .tb-accion{color:oklab(from #b23a21 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)}
.tb-grid .tb-completa{flex-direction:row;align-items:center;background:oklab(from #f7f9f8 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b)}
.tb-grid .tb-completa .tb-palomita{background:#246746}
.bajas-panel.plegado{display:none}
.fchip-salto{flex-basis:100%;width:100%;height:0}
@media (max-width:640px){
  .tb-grid{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:10px;margin:0 0 14px;padding:2px 0 6px;scrollbar-width:none}
  .tb-grid::-webkit-scrollbar{display:none}
  .tb-grid .tb-card{flex:0 0 66%;min-height:0;scroll-snap-align:start}
  .tb-grid .tb-card .tb-sub{display:none}
  .tb-grid .tb-completa{flex:0 0 auto}
}
/* Lo pendiente primero; lo que ya se ganó, chico y al final (26/12/2026). */
.tb-grid{align-items:start}.tb-grid .tb-completa{order:2;min-height:0}`;
  document.head.appendChild(s);
}
