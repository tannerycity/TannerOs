// Vista rápida de un Tanner desde la lista: quién es, cómo le hablo y a dónde
// voy. Todo lo demás —ver, editar, baja, evaluar— vive en /tanner/, que es la
// única pantalla del jugador (23/12/2026: "que no se repitan flujos").
import { estadoDeImagen } from '/v2/permiso-de-imagen.js';
import { nombreDelClub } from '/v2/club.js';
import { fotoAttrs } from '/v2/foto-grande.js';

export const pantallaDelTanner = (id, { evaluar = false } = {}) => `/tanner/?id=${encodeURIComponent(id)}${evaluar ? '&evaluar=1#deportivo' : ''}`;

export function montaTarjeta({ esc, ctx, nombre, puedeEvaluar, leFalta }) {
  let regresa = null;
  document.body.insertAdjacentHTML('beforeend', '<div id="tarjetaTanner" class="num-modal hidden" role="dialog" aria-modal="true" aria-labelledby="tarjetaNombre"><div class="num-card tj-card"></div></div>');
  const fondo = document.getElementById('tarjetaTanner'), caja = fondo.firstElementChild;
  const cierra = () => { if (fondo.classList.contains('hidden')) return; fondo.classList.add('hidden'); document.body.style.overflow = ''; document.querySelector(regresa)?.focus({ preventScroll: true }); };
  fondo.addEventListener('click', e => { if (e.target === fondo || e.target.closest('[data-tj-cerrar]')) cierra(); });
  document.addEventListener('keydown', e => {
    if (fondo.classList.contains('hidden')) return;
    if (e.key === 'Escape') cierra();
    // El teclado no se sale de la tarjeta mientras está abierta.
    if (e.key === 'Tab') { const f = [...caja.querySelectorAll('a,button')], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus(); } }
  });

  return function abre(p) {
    const n = nombre(p) || 'Sin nombre', activo = (p.status_value || p.status) === 'active', img = estadoDeImagen(p);
    let tel = String(p.guardian_phone || '').replace(/\D/g, ''); if (tel.length === 10) tel = `52${tel}`;
    const avisos = [activo ? '' : 'De baja', img.publicable ? '' : img.corto, ...(leFalta(p) || [])].filter((x, i, l) => x && l.indexOf(x) === i);
    const texto = encodeURIComponent(`Hola, le escribimos de ${nombreDelClub(ctx())} sobre ${p.first_name || 'su Tanner'}.`);
    regresa = `[data-player-id="${CSS.escape(p.id)}"]`;
    caja.innerHTML = `<button type="button" class="num-x tj-x" data-tj-cerrar aria-label="Cerrar">×</button>
      ${p._photoUrl ? `<button type="button" class="tj-foto" aria-label="Ver en grande la foto de ${esc(n)}"${fotoAttrs({ path: p.photo_path, bucket: p.photo_bucket, nombre: n })}><img src="${esc(p._photoUrl)}" alt=""></button>`
        : `<div class="tj-foto"><b aria-hidden="true">${esc(n.split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase())}</b></div>`}
      <h3 id="tarjetaNombre">${esc(n)}</h3>
      <p class="tj-datos">${[p.category || 'Sin categoría', p.jersey_number ? `#${p.jersey_number}` : 'Sin número', p.player_position].filter(Boolean).map(esc).join(' · ')}</p>
      ${avisos.length ? `<ul class="tj-avisos">${avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
      <a class="primary tj-ver" href="${pantallaDelTanner(p.id)}">Ver todo y editar</a>
      <div class="tj-acciones">${activo && puedeEvaluar() ? `<a class="secondary" href="${pantallaDelTanner(p.id, { evaluar: true })}">Evaluar</a>` : ''}${tel ? `<a class="secondary" href="https://wa.me/${tel}?text=${texto}" target="_blank" rel="noopener">WhatsApp</a><a class="secondary" href="tel:+${tel}">Llamar</a>` : ''}</div>`;
    fondo.classList.remove('hidden'); document.body.style.overflow = 'hidden';
    caja.querySelector('.tj-ver').focus({ preventScroll: true });
  };
}
