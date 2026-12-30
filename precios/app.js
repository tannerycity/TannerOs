/* Pagina publica de precios de Mi Club FC (23/11/2026).
 *
 * Los precios salen del catalogo PUBLICADO en el servidor
 * (v2_saas_public_catalog). Mientras Presidencia no publique una version
 * aprobada, la funcion devuelve null y la pagina ensena el catalogo oficial v1
 * (v2/saas/demo.js), que son los precios definitivos (30/12/2026).
 * Excepcion deliberada (Presidencia, 23/11/2026: "quiero que este para
 * mostrarla como demo"): /precios/?demo=1 ensena el catalogo v1 con letrero
 * de demostracion.
 */
import { SUPABASE_LLAVE, SUPABASE_URL } from '../v2/config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { pesos, anualDesdeMensual } from '/v2/saas/precios.js';
import { DEMO_CATALOGO, AVISO_DEMO } from '/v2/saas/demo.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE);
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let catalogo = null, ciclo = 'monthly';

function precioDe(mensual) {
  if (ciclo === 'annual') return { monto: anualDesdeMensual(mensual, catalogo.descuentoAnualBp), sufijo: '/año + IVA' };
  return { monto: mensual, sufijo: '/mes + IVA' };
}

// El paquete de la demo con el mismo menú (30/12/2026): SEMILLA_20 → semilla.
const paqueteDeDemo = codigo => String(codigo || '').toLowerCase().replace(/_\d+$/, '');

function pinta() {
  const pct = catalogo.descuentoAnualBp / 100;
  $('ahorro').textContent = `ahorra ${pct.toLocaleString('es-MX')} %`;
  $('notaIva').textContent = `Precios en pesos mexicanos, antes de IVA (${(catalogo.ivaBp / 100).toLocaleString('es-MX')} %). Verás el total con impuestos antes de pagar.`;
  document.querySelectorAll('[data-gracia]').forEach(e => { e.textContent = catalogo.diasGracia; });
  document.querySelectorAll('[data-descuento]').forEach(e => { e.textContent = pct.toLocaleString('es-MX'); });
  document.querySelectorAll('[data-ciclo]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.ciclo === ciclo)));

  $('planes').innerHTML = catalogo.planes.map(p => {
    const rango = p.max == null ? `${p.min} jugadores o más` : p.min === 0 ? `Hasta ${p.max} jugadores activos` : `${p.min} a ${p.max} jugadores activos`;
    let precio;
    if (p.cotizar) precio = '<b class="mc-precio">Cotización</b>';
    else if (p.mensual === 0) precio = '<b class="mc-precio">Gratis</b><small>Sin tarjeta</small>';
    else { const x = precioDe(p.mensual); precio = `<b class="mc-precio">${pesos(x.monto)}</b><small>${x.sufijo}</small>`; }
    return `<article class="mc-plan${p.mensual === 0 ? ' mc-plan-semilla' : ''}">
      <h3>${esc(p.nombre)}</h3><p class="mc-rango">${esc(rango)}</p>${precio}
      <ul>${(p.funciones || []).map(f => `<li>${esc(f)}</li>`).join('')}</ul>
      <a class="mc-ver" href="/demo/?paquete=${encodeURIComponent(paqueteDeDemo(p.codigo))}">Ver cómo se ve</a>
    </article>`;
  }).join('');

  $('complementos').innerHTML = catalogo.complementos.filter(c => c.vendible).map(c => {
    const x = precioDe(c.mensual);
    return `<article class="mc-comp"><div><h3>${esc(c.nombre)}</h3><p>${esc(c.descripcion || '')}</p>
      ${c.costosExternos ? `<small>${esc(c.costosExternos)}</small>` : ''}</div>
      <b>${pesos(x.monto)}<small>${x.sufijo}</small></b></article>`;
  }).join('') || '<p class="mc-nota">Pronto anunciaremos los complementos disponibles.</p>';
}

document.querySelectorAll('[data-ciclo]').forEach(b => b.addEventListener('click', () => { ciclo = b.dataset.ciclo; pinta(); }));

// ?demo=1: el catalogo v1 de demostracion, con letrero. Sin el, solo lo publicado.
const demo = new URLSearchParams(location.search).get('demo') === '1';
if (demo) {
  catalogo = DEMO_CATALOGO;
  const aviso = Object.assign(document.createElement('p'), { className: 'mc-demo', textContent: AVISO_DEMO });
  aviso.setAttribute('role', 'status');
  document.querySelector('.mc-hero').after(aviso);
} else {
  try {
    const { data, error } = await supabase.rpc('v2_saas_public_catalog');
    if (error) throw error;
    catalogo = data;
  } catch { catalogo = null; }
  // Precios definitivos (Presidencia, 30/12/2026: "sí, precios definitivos"):
  // mientras el sistema comercial no publique su versión en el servidor, la
  // página enseña el catálogo oficial v1, sin letrero de demostración. Cuando
  // el servidor publique una versión, manda esa.
  if (!catalogo) catalogo = { ...DEMO_CATALOGO, demo: false };
}
$('cargando').classList.add('hidden');
if (!catalogo) $('pronto').classList.remove('hidden');
else { $('catalogo').classList.remove('hidden'); pinta(); }
