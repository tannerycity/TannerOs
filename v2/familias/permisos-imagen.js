/* Fotos y video por uso (P0-b de Mi Carrera Tanner, 14/12/2026).

   Antes era un solo sí/no. Ahora la familia decide 4 usos por separado
   (docs/mi-carrera-texto-imagen-borrador.md), en UNA pantalla:
     - Ninguna opción viene marcada si falta la respuesta.
     - "Sí" y "No" del mismo tamaño y color. No hay "Aceptar todo".
     - Elegir "No" no muestra ningún mensaje extra.
   La regla vive en la base (private.portal_decide_image_permissions); aquí
   sólo se pinta y se manda lo que la familia eligió. */

export const USOS_IMAGEN = [
  { uso: 'club', titulo: 'Dentro del club', detalle: 'Su credencial, avisos y álbum para familias Tanner' },
  { uso: 'redes', titulo: 'Redes, partidos en vivo y página', detalle: 'Redes del club, transmisiones de partidos y página web' },
  { uso: 'publicidad', titulo: 'Publicidad del club', detalle: 'Anuncios pagados, por ejemplo de inscripciones' },
  { uso: 'patrocinadores', titulo: 'Patrocinadores del club', detalle: 'Campañas de patrocinadores sobre su actividad deportiva' }
];

/* Qué usos faltan por contestar. Si el servidor todavía no manda los 4 usos
   (portal en caché contra una base vieja), se cae a la regla anterior. */
export function imagenPendiente(pw = {}) {
  const ip = pw.image_permissions;
  if (ip && Array.isArray(ip.pendientes)) return ip.pendientes;
  if (pw.image_consent?.status === 'sin_preguntar') return USOS_IMAGEN.map(u => u.uso);
  return [];
}

export function decisionesDe(pw = {}) {
  const out = {};
  for (const u of (pw.image_permissions?.usos || [])) out[u.uso] = u.decision || null;
  if (!pw.image_permissions && pw.image_consent && pw.image_consent.status !== 'sin_preguntar') {
    const si = pw.image_consent.status === 'autoriza';
    for (const u of USOS_IMAGEN) out[u.uso] = si && u.uso !== 'patrocinadores' ? 'si' : (si ? null : 'no');
  }
  return out;
}

export function textoCompletoImagen(nombre) {
  const n = nombre || 'tu Tanner';
  return [
    `Como madre, padre o tutor de ${n}, indico en cuáles de estos usos el club puede utilizar fotografías, video y voz de ${n} tomados en entrenamientos, partidos y eventos del club:`,
    `1. Dentro del club. Su foto en la Credencial Tanner (visible por unos minutos a quien verifica el código QR), en avisos y en álbumes que solo ven las familias y el personal del club.`,
    `2. Redes, transmisiones de partidos y página del club. Publicaciones en las redes sociales y el sitio web del club, y transmisiones en vivo de partidos, sobre su actividad deportiva.`,
    `3. Publicidad del club. Anuncios pagados y material promocional del club, por ejemplo campañas de inscripciones.`,
    `4. Patrocinadores del club. Material de campañas de patrocinadores del club relacionadas con su actividad deportiva.`,
    `El club usará las imágenes solo para los fines que autorice, sin venderlas ni cederlas para otros usos, y no publicará datos de contacto, escuela, domicilio ni información de salud junto con la imagen. Si retiro un permiso, desde ese día el club no publica fotos ni video nuevos de mi hijo o hija para ese fin. Lo que ya se publicó antes, con mi permiso, se queda; si quiero que se baje algo en particular, lo pido al club.`,
    `Negarme a cualquiera de estos usos no afecta la inscripción, entrenamientos, convocatorias, beca ni oportunidades deportivas de ${n}.`,
    `El club conserva este registro y el material con la imagen de ${n} hasta 1 año después de que deje el club; después lo elimina, salvo lo que la ley obligue a guardar.`,
    `Puedo cambiar mis decisiones cuando quiera en este portal (Mis permisos). Este permiso forma parte del Aviso de privacidad del club.`
  ].join('\n\n');
}

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Las 4 filas. `boton` es el texto del botón de guardar. */
export function filasImagenHtml(pw, nombre, boton = 'Guardar mis decisiones') {
  const dec = decisionesDe(pw);
  const filas = USOS_IMAGEN.map(u => {
    const d = dec[u.uso];
    const b = (val, txt) => `<button type="button" class="fam-perm-op" data-uso="${u.uso}" data-val="${val}" aria-pressed="${d === val}">${txt}</button>`;
    return `<div class="fam-perm-fila" role="group" aria-label="${esc(u.titulo)}">
      <div class="fam-perm-txt"><strong>${esc(u.titulo)}</strong><small>${esc(u.detalle)}</small></div>
      <div class="fam-perm-ops">${b('si', 'Sí')}${b('no', 'No')}</div></div>`;
  }).join('');
  return `<div class="fam-perm" data-perm>
    ${filas}
    <p class="fam-perm-nota hidden" data-perm-nota>Lo que ya se publicó se queda. Desde hoy sólo dejamos de publicar fotos y video nuevos en lo que marcaste que No.</p>
    <button type="button" class="fam-btn fam-perm-guardar" data-perm-guardar disabled>${esc(boton)}</button>
    <details class="fam-perm-legal"><summary>Ver el texto completo</summary><p class="fam-doc-body">${esc(textoCompletoImagen(nombre))}</p></details>
  </div>`;
}

/* Cablea un bloque pintado con filasImagenHtml. `guardar(decisiones)` manda
   sólo lo que cambió o faltaba; el botón se activa cuando ya no falta nada y
   hay algo nuevo que guardar. */
export function cableaPermisos(root, pw, guardar) {
  const box = root?.querySelector('[data-perm]');
  if (!box) return;
  const inicial = decisionesDe(pw);
  const actual = { ...inicial };
  const btn = box.querySelector('[data-perm-guardar]');
  const refresca = () => {
    const completo = USOS_IMAGEN.every(u => actual[u.uso]);
    const cambio = USOS_IMAGEN.some(u => actual[u.uso] !== inicial[u.uso]);
    btn.disabled = !(completo && cambio);
  };
  box.querySelectorAll('.fam-perm-op').forEach(op => op.addEventListener('click', () => {
    actual[op.dataset.uso] = op.dataset.val;
    box.querySelectorAll(`.fam-perm-op[data-uso="${op.dataset.uso}"]`).forEach(x => x.setAttribute('aria-pressed', String(x === op)));
    // De Sí a No: se avisa que lo ya publicado no se borra (Presidencia, 15/12/2026).
    const quita = USOS_IMAGEN.some(u => inicial[u.uso] === 'si' && actual[u.uso] === 'no');
    box.querySelector('[data-perm-nota]')?.classList.toggle('hidden', !quita);
    refresca();
  }));
  btn.addEventListener('click', async () => {
    const cambios = {};
    for (const u of USOS_IMAGEN) if (actual[u.uso] !== inicial[u.uso]) cambios[u.uso] = actual[u.uso] === 'si';
    const antes = btn.textContent;
    btn.disabled = true; btn.textContent = 'Guardando…';
    try { await guardar(cambios); }
    catch (e) { btn.textContent = antes; refresca(); throw e; }
  });
  refresca();
}
