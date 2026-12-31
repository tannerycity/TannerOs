/* Pagina publica de precios de Mi Club FC.
 *
 * 31/12/2026, Presidencia: "hagamos precios fijos... que esté en los de
 * precios y que sea fácil... que sea un poco más vendible la página".
 * Los precios salen de v2/precios-mcfc.js, la misma fuente que usan el panel
 * y el cobro (migración h216). Página estática: no pide nada al servidor.
 */
import { PLANES, EXTRAS_EN_VENTA, SEDE_EXTRA, precioDeLista } from '/v2/precios-mcfc.js';

const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pesos = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(Number(n || 0));
const WA = '524772464659';
const wa = texto => `https://wa.me/${WA}?text=${encodeURIComponent(texto)}`;

$('planes').innerHTML = PLANES.map(p => {
  const rango = p.max == null ? `${p.min} jugadores o más` : p.min === 0 ? `Hasta ${p.max} jugadores` : `${p.min} a ${p.max} jugadores`;
  const precio = p.cotizar ? '<b class="mc-precio">A tu medida</b><small>Te cotizamos por WhatsApp</small>'
    : p.mensual === 0 ? '<b class="mc-precio">Gratis</b><small>Sin tarjeta</small>'
    : `<b class="mc-precio">${pesos(p.mensual)}</b><small>al mes + IVA</small>`;
  return `<article class="mc-plan${p.destacado ? ' mc-plan-top' : ''}${p.mensual === 0 ? ' mc-plan-semilla' : ''}">
    ${p.destacado ? '<span class="mc-cinta">El más elegido</span>' : ''}
    <h3>${esc(p.nombre)}</h3><p class="mc-rango">${esc(rango)}</p>${precio}
    <ul>${p.incluye.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
    <a class="mc-ver" href="/demo/?paquete=${encodeURIComponent(p.codigo)}">Ver cómo se ve</a>
  </article>`;
}).join('');

$('extras').innerHTML = EXTRAS_EN_VENTA.map(e => `<article class="mc-extra${e.destacado ? ' mc-extra-top' : ''}">
  <div><h3>${esc(e.nombre)}</h3><p>${esc(e.descripcion || '')}</p></div>
  <b>+${pesos(e.mensual)}<small>/mes</small></b></article>`).join('');
$('precioSede').textContent = pesos(SEDE_EXTRA);

// Calculadora: el mismo cálculo que el panel (precioDeLista).
const conPrecio = PLANES.filter(p => !p.cotizar);
$('cPlan').innerHTML = conPrecio.map(p => `<option value="${esc(p.codigo)}"${p.destacado ? ' selected' : ''}>${esc(p.nombre)} · ${p.mensual ? pesos(p.mensual) : 'Gratis'}</option>`).join('');
$('cExtras').innerHTML = EXTRAS_EN_VENTA.map(e => `<label class="mc-chk"><input type="checkbox" value="${esc(e.codigo)}"><span>${esc(e.nombre)}</span><small>+${pesos(e.mensual)}</small></label>`).join('');
function calcula() {
  const plan = conPrecio.find(p => p.codigo === $('cPlan').value) || conPrecio[0];
  const sedes = Math.max(0, Math.min(20, Number($('cSedes').value || 0)));
  const extras = [...document.querySelectorAll('#cExtras input:checked')].map(i => i.value);
  const total = precioDeLista({ planMensual: plan.mensual, sedesExtra: sedes, extras });
  $('cTotal').textContent = pesos(total);
  const detalle = [plan.nombre, sedes ? `${sedes} sede(s) extra` : '', ...extras.map(c => EXTRAS_EN_VENTA.find(e => e.codigo === c)?.nombre)].filter(Boolean).join(', ');
  $('cPedir').href = wa(`Hola, quiero Mi Club FC: ${detalle}. Total ${pesos(total)} al mes.`);
}
document.querySelector('.mc-calc').addEventListener('input', calcula);
calcula();
