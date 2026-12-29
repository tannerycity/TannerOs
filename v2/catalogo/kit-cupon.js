/* KIT DEL CUPÓN PARA EL INFLUENCER (30/11/2026).
 *
 * Presidencia: "cuando se le crea un cupón a un influencer... ese código se
 * puede crear un PDF, descargarlo y mandárselo, ejemplo MICHEL2026, y lo
 * puede publicar en formato historia... un formato chido de marketing".
 *
 * Una historia de Instagram (1080 × 1920) con la marca del club: el
 * descuento en grande, el código en un boleto, las condiciones, de quién es el
 * código y un QR que abre la tienda con el código ya puesto. Se descarga como
 * imagen (para subirla directo a la historia) o como PDF, o se manda por
 * WhatsApp. Respeta las zonas de arriba y abajo que tapa Instagram.
 *
 * Lo puro (textos y nombres de archivo) no toca el DOM: scripts/qa-kit-cupon.mjs.
 */
import { lemaDelClub } from '../vocabulario.js';
export const HISTORIA = { w: 1080, h: 1920 };

const dinero = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: Number(n) % 1 ? 2 : 0 }).format(Number(n) || 0);
const fechaCorta = f => f ? new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${f}T12:00:00Z`)) : '';

/* Lo que dice la historia, en mayúsculas de cartel. */
export function titularDe(c = {}) {
  if (c.kind === 'regalo') return { grande: 'REGALO', chico: c.giftName ? `${c.giftName} gratis en tu compra` : 'Una pieza de regalo en tu compra' };
  if (c.kind === 'personalizacion') return { grande: 'NOMBRE Y NÚMERO GRATIS', chico: 'En tu jersey oficial' };
  const v = Number(c.discountValue || 0);
  if (c.discountType === 'amount') return { grande: `${dinero(v)} DE DESCUENTO`, chico: 'En la tienda oficial del club' };
  return { grande: `${v}% DE DESCUENTO`, chico: 'En la tienda oficial del club' };
}
export function condicionesDe(c = {}) {
  return [
    Number(c.minPurchase || 0) > 0 ? `En compras desde ${dinero(c.minPurchase)}` : '',
    c.endsOn ? `Válido hasta el ${fechaCorta(c.endsOn)}` : '',
    Number(c.maxUsesPerCustomer || 0) === 1 ? 'Una vez por persona' : ''
  ].filter(Boolean).join(' · ');
}
export const nombreArchivo = (c, ext) => `Cupon-${String(c?.code || 'codigo').replace(/[^A-Za-z0-9]/g, '')}.${ext}`;
export const dominioDe = liga => { try { const u = new URL(liga); return `${u.host}${u.pathname.replace(/\/$/, '')}`; } catch { return ''; } };

/* ====================== Lo que sí toca la pantalla ====================== */
const C = { navy: '#07191e', petroleo: '#0e3038', oro: '#c8ae62', oroClaro: '#e9d19c', oroOsc: '#a9895a', crema: '#f6f2e8', papel: '#fffdf8', gris: '#6b7a7e' };
const cargaImagen = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
function espaciado(g, texto, x, y, sp) {
  const letras = [...texto], ancho = letras.reduce((n, l) => n + g.measureText(l).width, 0) + sp * (letras.length - 1);
  let cx = x - ancho / 2; g.textAlign = 'left';
  for (const l of letras) { g.fillText(l, cx, y); cx += g.measureText(l).width + sp; }
}
// El texto más grande que quepa en el ancho, en una o dos líneas.
function cartel(g, texto, x, y, maxW, tam, minTam, peso, familia) {
  const palabras = texto.split(' ');
  for (let t = tam; t >= minTam; t -= 6) {
    g.font = `${peso} ${t}px ${familia}`;
    if (g.measureText(texto).width <= maxW) { g.fillText(texto, x, y + t * .8); return t * 1.02; }
    for (let k = 1; k < palabras.length; k++) {
      const a = palabras.slice(0, k).join(' '), b = palabras.slice(k).join(' ');
      if (g.measureText(a).width <= maxW && g.measureText(b).width <= maxW && t <= tam * .82) {
        g.fillText(a, x, y + t * .8); g.fillText(b, x, y + t * 1.72); return t * 1.94;
      }
    }
  }
  g.font = `${peso} ${minTam}px ${familia}`; g.fillText(texto, x, y + minTam * .8); return minTam;
}

export async function dibujaHistoria(c, { club = 'el club', liga = '' } = {}) {
  try { await Promise.all(['800 120px "Barlow Condensed"', '700 40px "Barlow Condensed"', '400 30px Inter', '600 30px Inter', '800 30px Inter'].map(f => document.fonts.load(f))); } catch { /* fuente del sistema */ }
  const { w: W, h: H } = HISTORIA;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');

  // Fondo: marino con luz arriba y rayas finas de oro.
  const f = g.createRadialGradient(W / 2, 260, 60, W / 2, 700, 1500); f.addColorStop(0, '#18434c'); f.addColorStop(.45, C.petroleo); f.addColorStop(1, C.navy);
  g.fillStyle = f; g.fillRect(0, 0, W, H);
  g.save(); g.globalAlpha = .07; g.strokeStyle = C.oro; g.lineWidth = 2;
  for (let x = -H; x < W; x += 34) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); }
  g.restore();

  // Escudo y kicker (debajo de la barra de Instagram).
  const escudo = await cargaImagen('/brand/crest-gold.png');
  if (escudo) { const h = 130, w = escudo.width * h / escudo.height; g.drawImage(escudo, W / 2 - w / 2, 200, w, h); }
  g.fillStyle = C.oroClaro; g.font = '800 30px Inter'; espaciado(g, `TIENDA OFICIAL · ${String(club).toUpperCase()}`, W / 2, 392, 6);

  // El titular: el descuento en grande.
  const t = titularDe(c);
  g.fillStyle = '#fff'; g.textAlign = 'center';
  const alto = cartel(g, t.grande, W / 2, 440, 940, 160, 90, 800, '"Barlow Condensed", "Arial Narrow", Impact, sans-serif');
  g.fillStyle = 'rgba(255,255,255,.82)'; g.font = '400 40px Inter'; g.textAlign = 'center'; g.fillText(t.chico, W / 2, 440 + alto + 50);

  // El boleto con el código.
  const by = Math.max(800, 440 + alto + 100), bx = 90, bw = W - 180, bh = 420;
  g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 40; g.shadowOffsetY = 18;
  g.fillStyle = C.papel; g.beginPath(); g.roundRect(bx, by, bw, bh, 36); g.fill(); g.restore();
  // Las muescas del boleto, pintadas con el mismo fondo (sin hoyos transparentes).
  g.fillStyle = f; [bx, bx + bw].forEach(cx => { g.beginPath(); g.arc(cx, by + bh * .62, 30, 0, Math.PI * 2); g.fill(); });
  g.setLineDash([14, 12]); g.strokeStyle = C.oro; g.lineWidth = 3; g.beginPath(); g.roundRect(bx + 22, by + 22, bw - 44, bh - 44, 24); g.stroke(); g.setLineDash([]);
  g.fillStyle = C.oroOsc; g.font = '800 28px Inter'; espaciado(g, c.ambassadorName ? `EL CÓDIGO DE ${String(c.ambassadorName).toUpperCase()}` : 'USA EL CÓDIGO', W / 2, by + 92, 6);
  g.fillStyle = C.navy; g.textAlign = 'center';
  cartel(g, String(c.code || ''), W / 2, by + 118, bw - 120, 170, 80, 800, '"Barlow Condensed", "Arial Narrow", Impact, sans-serif');
  const cond = condicionesDe(c);
  // Condiciones: en una línea si caben; si no, en dos, partidas por el "·".
  g.fillStyle = C.gris; g.font = '400 28px Inter'; g.textAlign = 'center';
  if (cond) {
    if (g.measureText(cond).width <= bw - 110) g.fillText(cond, W / 2, by + bh - 62);
    else { const p = cond.split(' · '), k = Math.ceil(p.length / 2); g.fillText(p.slice(0, k).join(' · '), W / 2, by + bh - 82); g.fillText(p.slice(k).join(' · '), W / 2, by + bh - 44); }
  }

  // QR a la tienda con el código puesto.
  const qy = by + bh + 50, qs = 250;
  if (liga) {
    try {
      const { default: qrcode } = await import('/vendor/qrcode.mjs');
      const q = qrcode(0, 'M'); q.addData(liga); q.make();
      const n = q.getModuleCount(), m = 22, cel = (qs - m * 2) / n;
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(W / 2 - qs / 2, qy, qs, qs, 28); g.fill();
      g.fillStyle = C.navy;
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect(W / 2 - qs / 2 + m + k * cel, qy + m + r * cel, Math.ceil(cel), Math.ceil(cel));
      g.fillStyle = '#fff'; g.font = '600 32px Inter'; g.textAlign = 'center'; g.fillText('Escanea y compra con descuento', W / 2, qy + qs + 52);
      g.fillStyle = C.oroClaro; g.font = '400 26px Inter'; g.fillText(`${dominioDe(liga)} · ${lemaDelClub().hashtag}`, W / 2, qy + qs + 94);
    } catch { /* sin QR, la historia sigue sirviendo */ }
  }

  // Abajo queda libre: ahí Instagram pone la barra para responder.
  if (!liga) { g.fillStyle = '#fff'; g.font = '800 54px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.fillText(lemaDelClub().hashtag, W / 2, by + bh + 110); }
  return await new Promise(ok => cv.toBlob(ok, 'image/png'));
}

/* El PDF: una página del tamaño de la historia, con la imagen completa. */
export async function pdfDeHistoria(blob) {
  const { jsPDF } = await import('/vendor/jspdf.mjs');
  // En JPG de alta calidad: el PNG dentro del PDF pesaba 8 MB, mucho para WhatsApp.
  const img = await cargaImagen(URL.createObjectURL(blob));
  const cv = document.createElement('canvas'); cv.width = HISTORIA.w; cv.height = HISTORIA.h;
  cv.getContext('2d').drawImage(img, 0, 0, HISTORIA.w, HISTORIA.h);
  const url = cv.toDataURL('image/jpeg', .9);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'px', format: [HISTORIA.w, HISTORIA.h], hotfixes: ['px_scaling'] });
  doc.addImage(url, 'JPEG', 0, 0, HISTORIA.w, HISTORIA.h);
  return doc.output('blob');
}

function baja(blob, nombre) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* La hoja estilo iOS: vista previa y tres botones. */
export async function abreKit(c, { club = 'el club', liga = '', texto = '' } = {}) {
  const capa = document.createElement('div');
  capa.className = 'kit-capa';
  capa.innerHTML = `<section class="kit-hoja" role="dialog" aria-modal="true" aria-label="Kit para compartir ${esc(c.code)}">
    <header class="kit-barra"><span></span><b>Kit para compartir</b><button type="button" class="kit-texto" data-cierra>Listo</button></header>
    <div class="kit-cuerpo"><div class="kit-vista"><span class="kit-cargando">Armando la historia…</span><img alt="Historia de Instagram con el código ${esc(c.code)}" hidden></div>
      <p class="kit-pie">Formato historia de Instagram (1080 × 1920). El QR abre la tienda con <b>${esc(c.code)}</b> ya puesto.</p></div>
    <footer class="kit-acciones">
      <button type="button" class="kit-cta" data-kit="compartir" disabled>Mandar por WhatsApp</button>
      <div class="kit-dos"><button type="button" class="kit-sec" data-kit="png" disabled>Guardar imagen</button><button type="button" class="kit-sec" data-kit="pdf" disabled>Descargar PDF</button></div>
    </footer></section>`;
  document.body.appendChild(capa); document.body.classList.add('kit-sin-scroll');
  requestAnimationFrame(() => capa.classList.add('entra'));
  const cierra = () => { capa.classList.remove('entra'); document.body.classList.remove('kit-sin-scroll'); setTimeout(() => capa.remove(), 260); document.removeEventListener('keydown', tecla); };
  const tecla = e => { if (e.key === 'Escape') cierra(); };
  document.addEventListener('keydown', tecla);
  let png = null, urlVista = '';
  try {
    png = await dibujaHistoria(c, { club, liga });
    urlVista = URL.createObjectURL(png);
    const img = capa.querySelector('img'); img.src = urlVista; img.hidden = false;
    capa.querySelector('.kit-cargando').remove();
    capa.querySelectorAll('[data-kit]').forEach(b => { b.disabled = false; });
  } catch { capa.querySelector('.kit-cargando').textContent = 'No se pudo armar la historia.'; }
  capa.addEventListener('click', async e => {
    if (e.target === capa || e.target.closest('[data-cierra]')) { cierra(); if (urlVista) setTimeout(() => URL.revokeObjectURL(urlVista), 1000); return; }
    const b = e.target.closest('[data-kit]'); if (!b || !png) return;
    if (b.dataset.kit === 'png') baja(png, nombreArchivo(c, 'png'));
    if (b.dataset.kit === 'pdf') { b.disabled = true; try { baja(await pdfDeHistoria(png), nombreArchivo(c, 'pdf')); } finally { b.disabled = false; } }
    if (b.dataset.kit === 'compartir') {
      // En el celular va la imagen directo al chat; en la compu, se guarda y se abre WhatsApp con el mensaje.
      const archivo = new File([png], nombreArchivo(c, 'png'), { type: 'image/png' });
      try { if (navigator.canShare?.({ files: [archivo] })) { await navigator.share({ files: [archivo], text: texto }); return; } }
      catch (err) { if (err?.name === 'AbortError') return; }
      baja(png, nombreArchivo(c, 'png'));
      const tel = String(c.ambassadorPhone || '').replace(/\D/g, '');
      window.open(`https://wa.me/${tel ? (tel.length === 10 ? `52${tel}` : tel) : ''}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
    }
  });
}
