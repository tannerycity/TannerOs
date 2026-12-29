/* El pase de la Tarjeta Familia: el mismo dibujo en /tarjeta/ y en el portal de familias. */
import { SUPABASE_URL } from '../v2/config-supabase.js';
import { esTannery } from '/v2/plataforma.js';
import { ligaDeNegocio, apellidoDeFamilia, fechaCorta, quedan, noDisponible } from '/tarjeta/tarjeta.js';
import { colorTipo, dibujo } from '/tarjeta/tipos.js';
import { qrSvg } from '/v2/familias/gafete.js';

const URL_BASE = SUPABASE_URL;
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function escudoDe(marca, claro = false) {
  if (marca?.brand && esTannery(marca)) return claro ? '/brand/crest-navy.png' : '/brand/crest-gold.png';
  const r = marca?.assets?.mark || marca?.assets?.logo;
  return r ? `${URL_BASE}/storage/v1/object/public/tanneros-branding/${String(r).split('/').map(encodeURIComponent).join('/')}` : '';
}
const mapa = (marca, s) => s.direccion ? `<a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(`${marca} ${s.direccion}`)}" target="_blank" rel="noopener"><b>${esc(s.nombre)}</b>${esc(s.direccion)}</a>` : `<b>${esc(s.nombre)}</b>`;
// `r` es lo que contesta v2_public_tarjeta con la tarjeta vigente.
export function paseHtml(r, qrcode) {
  const apellido = apellidoDeFamilia(r.marca), escudo = escudoDe(r.marca), club = r.club || 'Club', img = escudo ? `<img src="${esc(escudo)}" alt="">` : '';
  const b = r.beneficios || [], u = r.usos || [];
  return `<section class="tf-pase" aria-label="Tarjeta Familia ${esc(apellido)}"><div class="tf-top">${img}<strong>${esc(club)}</strong><div><small>Folio</small><b>${esc(r.folio)}</b></div></div>
    <div class="tf-franja">${img}<p>Familia <i>${esc(apellido)}</i></p></div>
    <div class="tf-campos"><div><small>Titular</small><b>${esc(r.nombre)}</b></div><div><small>Estado</small><b>Vigente</b></div></div>
    <div class="tf-qr">${qrSvg(qrcode, ligaDeNegocio(location.origin, r.codigo), { nivel: 'Q' }).replace('Código QR del gafete', 'Código de tu tarjeta')}Enséñalo antes de pagar, con el brillo alto</div></section>
    <section><h2>Tus beneficios</h2>${b.length ? `<ul class="tf-lista">${b.map(x => { const q = quedan(x); return `<li class="tf-ben${noDisponible(x) ? ' usado' : ''}" style="${colorTipo(x.tipo)}"><span class="tf-icono">${dibujo(x.tipo, x.titulo)}</span><div><small>${esc(x.marca)}</small><strong>${esc(x.titulo)}</strong>${x.condiciones ? `<p>${esc(x.condiciones)}</p>` : ''}${x.lugar ? `<p>${esc(x.lugar)}</p>` : ''}${x.sucursales?.length === 1 ? `<p>${mapa(x.marca, x.sucursales[0])}</p>` : ''}${x.hasta ? `<p>Hasta el ${esc(fechaCorta(x.hasta))}</p>` : ''}${q ? `<p class="quedan${noDisponible(x) ? ' agotado' : ''}">${q}</p>` : ''}</div>${x.sucursales?.length > 1 && !noDisponible(x) ? `<details class="tf-lugares"><summary>Ver sus ${x.sucursales.length} sucursales</summary><ul>${x.sucursales.map(s => `<li>${mapa(x.marca, s)}</li>`).join('')}</ul></details>` : ''}</li>`; }).join('')}</ul>` : '<p class="tf-caja" style="margin-top:12px">Pronto habrá beneficios aquí. Guarda esta liga.</p>'}</section>
    ${u.length ? `<details><summary>Lo que has usado</summary><ul>${u.map(x => `<li><span>${esc(x.titulo)}<br>${esc(x.marca)}</span><span>${esc(fechaCorta(x.fecha))}</span></li>`).join('')}</ul></details>` : ''}`;
}
