/* Rastreo del pedido con Tano (24/12/2026).
 *
 * Presidencia: "como cuando te entrega Mercado Libre, que se va viendo el
 * camioncito... Tano el Tanner manejando rumbo a dejarte tu pedido... que los
 * papás digan: no mames, está increíble". Y luego: "si alguien entra, que es
 * un aficionado y no tiene portal... ¿cómo le daría su seguimiento?".
 *
 * Una sola escena para los dos: el portal de familias (Mis pedidos) y la
 * tienda (la liga de rastreo del aficionado, h144). La carretera, el camión
 * del club con Tano al volante y la Tienda Tanner al final. El camión avanza
 * con cada paso; al llegar se estaciona; entregado, Tano se baja a abrazarte.
 * Los estilos viven en /v2/rastreo-tano.css.
 *
 * Funciones puras (texto HTML): scripts/qa-mis-pedidos-portal.mjs las prueba.
 */

export const PASOS_PEDIDO = ['Recibido', 'Confirmado', 'Con el proveedor', 'Listo', 'Entregado'];

const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2 });

/* En qué paso va, con las etapas de la Tienda (private.order_stage). */
export function avanceDePedido(p = {}) {
  const falta = Math.max(0, Number(p.total || 0) - Number(p.paid || 0));
  switch (p.stage) {
    case 'por_validar': return { paso: 0, titulo: 'Lo estamos revisando', detalle: 'Confirmamos tallas, nombre y número. Si falta algo te escribimos.' };
    case 'por_cobrar': return { paso: 1, titulo: falta > 0 ? `Falta pagar ${pesos.format(falta)}` : 'Falta tu pago', detalle: 'En cuanto quede pagado entra al siguiente envío al proveedor (los viernes).', pagar: true };
    case 'para_proveedor': return { paso: 1, titulo: 'Listo para producción', detalle: 'Sale con el proveedor el próximo viernes.' };
    case 'con_proveedor': return { paso: 2, titulo: 'En producción', detalle: 'El proveedor ya lo está haciendo. Te avisamos cuando llegue.' };
    case 'para_entregar': return { paso: 3, titulo: '¡Ya llegó! Pasa por él', detalle: 'Está en la tienda del club. Tienes 30 días para recogerlo; después el club ya no se hace responsable de la prenda.' };
    case 'entregado': return { paso: 4, titulo: 'Entregado', detalle: 'Que lo disfrute en la cancha.' };
    case 'cancelado': return { paso: 0, titulo: 'Pedido cancelado', detalle: 'Este pedido se canceló. Si tienes dudas, escríbenos por WhatsApp.', cancelado: true };
    default: return { paso: 0, titulo: 'Recibido', detalle: '' };
  }
}

export function piezaTexto(i = {}) {
  const extra = [i.talla ? `Talla ${i.talla}` : null, i.manga === 'larga' ? 'manga larga' : null, i.nombre, i.numero ? `#${i.numero}` : null].filter(Boolean).join(' · ');
  return `${Number(i.quantity || 1) > 1 ? `${i.quantity} × ` : ''}${i.description || 'Pieza'}${extra ? ` · ${extra}` : ''}`;
}

/* Lo que dice Tano en cada paso. */
export function vozDeTano(o = {}, a = avanceDePedido(o)) {
  if (a.cancelado) return 'Tano se quedó en el club: este pedido ya no sale.';
  if (o.stage === 'por_cobrar') return 'Tano ya tiene tu pedido en el camión: arranca en cuanto quede pagado.';
  return ['Tano está revisando tallas, nombre y número.', 'Tano ya cargó tu pedido y sale el viernes con el proveedor.',
    'Tano va en camino con el proveedor por tu pedido.', '¡Tano ya llegó al club con tu pedido! Pasa por él.',
    '¡Entregado! Tano te manda un abrazo.'][a.paso] || '';
}

/* Dónde va el camión en la carretera (0 = salida, 1 = la Tienda Tanner). */
export const AVANCE_CAMION = [0.04, 0.26, 0.5, 1, 1];

/* El estado de la escena: qué se mueve y de qué color va. */
export function estadoDeEscena(o = {}, a = avanceDePedido(o)) {
  if (a.cancelado) return 'cancelado';
  if (a.paso === PASOS_PEDIDO.length - 1) return 'entregado';
  if (a.paso === 3) return 'llego';
  if (a.pagar) return 'pago';
  return a.paso === 0 ? 'revision' : 'camino';
}

const ICONO_PASO = [
  '<path d="M4 7h16v12H4z"/><path d="M4 7l8 6 8-6"/>',
  '<path d="M5 12l4 4 10-10"/>',
  '<path d="M3 20V10l5 3V10l5 3V6h8v14z"/><path d="M7 17h2M12 17h2M17 17h1"/>',
  '<path d="M4 10l2-5h12l2 5"/><path d="M5 10v9h14v-9"/><path d="M10 19v-5h4v5"/>',
  '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'
];

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* El camión del club: caja marino con el escudo, cabina dorada y Tano al volante. */
export function camionTano() {
  return `<svg class="fam-camion" viewBox="0 0 150 80" aria-hidden="true">
    <g class="fam-camion-humo"><circle cx="6" cy="62" r="4.4"/><circle cx="13" cy="56" r="3.2"/><circle cx="3" cy="52" r="2.6"/></g>
    <g class="fam-camion-cuerpo">
      <rect x="14" y="14" width="78" height="46" rx="8" class="caja"/>
      <rect x="14" y="46" width="78" height="5" class="franja"/>
      <image href="/brand/crest-gold.png" x="39" y="17" width="28" height="28"/>
      <path d="M95 24h22c4 0 6.6 1.6 8.6 4.6L139 46v14H95z" class="cabina"/>
      <path d="M99 28h17c2 0 3.6.9 4.7 2.6L129 44H99z" class="vidrio"/>
      <image href="/brand/tano/tano-cabeza.webp" x="98" y="16" width="29" height="29" class="chofer"/>
      <rect x="134" y="50" width="6" height="5" rx="1.4" class="faro"/>
    </g>
    <g class="fam-rueda" style="transform-origin:38px 62px"><circle cx="38" cy="62" r="10" class="llanta"/><circle cx="38" cy="62" r="3.8" class="rin"/><path d="M38 53v18M29 62h18" class="radio"/></g>
    <g class="fam-rueda" style="transform-origin:120px 62px"><circle cx="120" cy="62" r="10" class="llanta"/><circle cx="120" cy="62" r="3.8" class="rin"/><path d="M120 53v18M111 62h18" class="radio"/></g>
  </svg>`;
}

/* La tarjeta completa: escena, pasos y, abajo, lo que cada pantalla quiera
   poner (`cuerpo`: piezas, total, pagar...). `etiqueta` va en la pastilla
   de arriba (folio y nombre). */
export function rastreoHtml(o = {}, { etiqueta = '', cuerpo = '' } = {}) {
  const a = avanceDePedido(o), estado = estadoDeEscena(o, a), entregado = estado === 'entregado';
  return `<article class="fam-track" data-estado="${estado}" data-paso="${a.paso}">
    <div class="fam-track-escena" style="--a:${a.cancelado ? 0 : AVANCE_CAMION[a.paso] ?? 0}">
      <div class="fam-track-top">
        ${etiqueta ? `<span class="fam-track-folio">${esc(etiqueta)}</span>` : ''}
        <h3>${esc(a.titulo)}</h3>
        <p>${esc(vozDeTano(o, a))}</p>
      </div>
      <div class="fam-track-mundo" aria-hidden="true">
        <span class="fam-track-nube n1"></span><span class="fam-track-nube n2"></span>
        <div class="fam-track-meta"><span class="fam-track-toldo"></span><img src="/brand/crest-gold.png" alt="" width="26" height="26"><small>Tienda Tanner</small></div>
        <div class="fam-track-camino"><i></i></div>
        ${entregado
          ? `<div class="fam-track-fiesta"><img src="/brand/tano/tano-abrazo-chico.webp" alt="" width="132" height="90">${'<i></i>'.repeat(14)}</div>`
          : `<div class="fam-track-camion">${camionTano()}</div>`}
      </div>
    </div>
    ${a.cancelado ? '' : `<ol class="fam-track-pasos" aria-label="Avance del pedido">${PASOS_PEDIDO.map((t, i) => {
      const c = i < a.paso || entregado ? 'hecho' : i === a.paso ? 'actual' : '';
      return `<li class="${c}"${i === a.paso ? ' aria-current="step"' : ''}><span><svg viewBox="0 0 24 24" aria-hidden="true">${ICONO_PASO[i]}</svg></span><em>${esc(t)}</em></li>`;
    }).join('')}</ol>`}
    <div class="fam-track-cuerpo">${cuerpo}</div></article>`;
}
