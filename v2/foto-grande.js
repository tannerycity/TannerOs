/* La foto en grande, en toda la app (24/12/2026). Pedido: "que cada que le des
   clic a una foto se vea en grande... lo que quieren a veces los profes".

   Quien pinta una foto le pone fotoAttrs({ path, bucket, nombre }) a su marco.
   Al tocarla se ve la miniatura de inmediato y encima llega la original, que
   sólo se firma cuando alguien la pide (contrato de egress). Va en captura:
   en una lista, tocar la foto la abre y tocar el resto del renglón sigue
   haciendo lo suyo. */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fotoAttrs = ({ path = '', bucket = 'tanneros-private', nombre = '', cambiar = '' } = {}) =>
  ` data-foto-grande="${esc(path)}" data-foto-bucket="${esc(bucket || 'tanneros-private')}" data-foto-nombre="${esc(nombre)}"${cambiar ? ` data-foto-cambiar="${esc(cambiar)}"` : ''}`;

const CSS = `[data-foto-grande]:has(img){cursor:zoom-in}
#fotoGrande{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;align-content:center;gap:14px;padding:max(72px,env(safe-area-inset-top)) 16px max(24px,env(safe-area-inset-bottom));background:rgba(6,20,24,.94);cursor:zoom-out}
#fotoGrande img{display:block;width:min(92vw,620px);max-height:70vh;max-height:70dvh;border-radius:22px;object-fit:contain}
#fotoGrande p{margin:0;color:#fff;font-size:18px;font-weight:700;text-align:center;overflow-wrap:anywhere}
#fotoGrande button{min-height:44px;border:0;border-radius:999px;background:oklab(from rgba(255,255,255,.18) max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:#fff;font:inherit;font-weight:700;cursor:pointer}
#fotoGrande .fg-x{position:absolute;top:max(16px,env(safe-area-inset-top));right:16px;width:44px;font-size:22px}
#fotoGrande .fg-cambiar{padding:0 22px}
#fotoGrande button:focus-visible{outline:3px solid oklab(from #fff calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);outline-offset:2px}`;

let cierra = null;
export function abreFotoGrande({ src, path, bucket, nombre, cambiar, firma, regresa }) {
  cierra?.();
  if (!document.getElementById('fotoGrandeCss')) { const s = document.createElement('style'); s.id = 'fotoGrandeCss'; s.textContent = CSS; document.head.append(s); }
  const quien = nombre || 'la persona', caja = document.createElement('div'), antes = document.body.style.overflow;
  caja.id = 'fotoGrande'; caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-modal', 'true'); caja.setAttribute('aria-label', `Foto de ${quien}`);
  caja.innerHTML = `<button type="button" class="fg-x" aria-label="Cerrar foto">×</button><img src="${esc(src)}" alt="Foto de ${esc(quien)}">${nombre ? `<p>${esc(nombre)}</p>` : ''}${cambiar ? '<button type="button" class="fg-cambiar">Cambiar foto</button>' : ''}`;
  // Escape cierra sólo la foto, no la ventana que está abajo.
  const tecla = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cierra?.(); return; }
    if (e.key !== 'Tab') return;
    e.preventDefault(); e.stopImmediatePropagation();
    const b = [...caja.querySelectorAll('button')]; b[(b.indexOf(document.activeElement) + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus();
  };
  const esta = cierra = () => { window.removeEventListener('keydown', tecla, true); caja.remove(); document.body.style.overflow = antes; if (cierra === esta) cierra = null; if (regresa?.isConnected) regresa.focus?.({ preventScroll: true }); };
  caja.addEventListener('click', e => { e.stopPropagation(); const c = e.target.closest('.fg-cambiar'); esta(); if (c) document.querySelector(cambiar)?.click(); });
  window.addEventListener('keydown', tecla, true);
  document.body.append(caja); document.body.style.overflow = 'hidden';
  caja.querySelector('.fg-x').focus({ preventScroll: true });
  if (path && firma) firma(bucket, path).then(url => {
    if (!url || url === src || !caja.isConnected) return;
    const g = new Image(); g.onload = () => { const i = caja.querySelector('img'); if (i) i.src = url; }; g.src = url;
  }).catch(() => { /* se queda la miniatura */ });
}

// Firmar vive en photo-cache; se pide hasta que alguien toca una foto.
async function firmaDeLaApp(bucket, path) {
  const [{ supabase }, { getSignedPhotoUrl }] = await Promise.all([import('/v2/shell.js'), import('/v2/photo-cache.js')]);
  return getSignedPhotoUrl(supabase, bucket, path);
}
export function fotosEnGrande() {
  if (window.__fotosEnGrande) return; window.__fotosEnGrande = true;
  document.addEventListener('click', e => {
    const m = e.target.closest?.('[data-foto-grande]'), img = m && (m.matches('img') ? m : m.querySelector('img'));
    if (!img?.src) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const d = m.dataset;
    abreFotoGrande({ src: img.src, path: d.fotoGrande, bucket: d.fotoBucket, nombre: d.fotoNombre, cambiar: d.fotoCambiar, firma: firmaDeLaApp, regresa: m.closest('button,a,[tabindex]') || document.activeElement });
  }, true);
}
