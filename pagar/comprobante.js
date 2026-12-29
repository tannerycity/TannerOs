/* "Descargar comprobante" (13/12/2026). Mich, tras el primer pago real: "ese
 * botón de compartir no va... más bien un botón con buen UX que diga
 * descargar comprobante, y que lo baje en PDF o como imagen PNG".
 *
 * El comprobante se dibuja en el teléfono (canvas), con la marca del club:
 * navy con el escudo dorado, el monto, el recibo con folio, fecha, conceptos,
 * total y la operación de Mercado Pago. Sale como PNG (para Fotos o WhatsApp)
 * o como PDF de una hoja (para Archivos o para imprimir). Sin librerías: el
 * PDF es una sola imagen JPEG dentro de un PDF mínimo hecho a mano.
 */

import { lemaDelClub } from '../v2/vocabulario.js';
const W = 1080;
const C = { navy: '#0b2a33', hondo: '#0e3038', oro: '#c6ac5c', oroClaro: '#e2c977', oroOsc: '#8a7536', crema: '#f6f2e8', papel: '#fbf9f3', linea: '#e4dfd1', gris: '#5f7276', petroleo: '#087d8e' };
const FUENTE = '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const dinero = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const fechaLarga = (iso) => iso ? new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)) : '';

const cargaImagen = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
function espaciado(g, texto, x, y, sep, alinea = 'center') {
  const letras = [...texto], ancho = letras.reduce((a, l) => a + g.measureText(l).width, 0) + sep * (letras.length - 1);
  let cx = alinea === 'center' ? x - ancho / 2 : x;
  g.textAlign = 'left';
  for (const l of letras) { g.fillText(l, cx, y); cx += g.measureText(l).width + sep; }
}
function corta(g, texto, max) {
  if (g.measureText(texto).width <= max) return texto;
  let t = texto; while (t.length > 1 && g.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

export const nombreDeArchivo = (r, ext) => `comprobante-${String(r?.folio || 'pago').toLowerCase().replace(/[^a-z0-9-]+/g, '-')}.${ext}`;

export async function dibujaComprobante(r) {
  const conceptos = r?.conceptos || [];
  // Alto justo: encabezado + recibo + nota + pie.
  const H = 560 + 60 + (250 + conceptos.length * 92) + 150 + 170;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = C.crema; g.fillRect(0, 0, W, H);

  // Arriba: navy con el escudo dorado y el monto.
  const alto = 560;
  const fondo = g.createRadialGradient(W / 2, 0, 40, W / 2, 0, 900); fondo.addColorStop(0, '#14363e'); fondo.addColorStop(.7, C.hondo);
  g.fillStyle = fondo; g.fillRect(0, 0, W, alto);
  g.fillStyle = C.oro; g.fillRect(0, alto - 6, W, 6);
  const escudo = await cargaImagen('/brand/crest-gold.png');
  if (escudo) { const h = 120, w = escudo.width * h / escudo.height; g.drawImage(escudo, W / 2 - w / 2, 60, w, h); }
  g.fillStyle = C.oroClaro; g.font = `800 24px ${FUENTE}`; espaciado(g, String(r?.club || 'Tannery City FC').toUpperCase(), W / 2, 236, 6);
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `800 64px ${FUENTE}`; g.fillText('¡Pago recibido!', W / 2, 322);
  g.fillStyle = C.oroClaro; g.font = `800 104px ${FUENTE}`; g.fillText(dinero.format(Number(r?.total || 0)), W / 2, 440);
  g.fillStyle = '#c9d4d6'; g.font = `400 30px ${FUENTE}`;
  g.fillText(`${r?.tanner ? `Cuenta de ${r.tanner} · ` : ''}quedó registrado`, W / 2, 500);

  // El recibo.
  const bx = 70, bw = W - 140;
  let y = alto + 60;
  const bh = 250 + conceptos.length * 92;
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(bx, y, bw, bh, 28); g.fill();
  g.strokeStyle = C.linea; g.lineWidth = 2; g.stroke();
  g.fillStyle = C.gris; g.font = `800 24px ${FUENTE}`; espaciado(g, `RECIBO ${r?.folio || ''}`.trim(), bx + 44, y + 64, 4, 'left');
  g.textAlign = 'right'; g.font = `400 26px ${FUENTE}`; g.fillText(fechaLarga(r?.fecha), bx + bw - 44, y + 64);
  y += 96;
  for (const k of conceptos) {
    y += 58; g.fillStyle = C.navy; g.textAlign = 'left'; g.font = `400 34px ${FUENTE}`;
    g.fillText(corta(g, String(k.label || ''), 600), bx + 44, y);
    g.textAlign = 'right'; g.font = `700 34px ${FUENTE}`; g.fillText(dinero.format(Number(k.amount || 0)), bx + bw - 44, y);
    y += 34; g.strokeStyle = C.linea; g.lineWidth = 2; g.beginPath(); g.moveTo(bx + 44, y); g.lineTo(bx + bw - 44, y); g.stroke();
  }
  y += 4; g.strokeStyle = C.navy; g.lineWidth = 4; g.beginPath(); g.moveTo(bx + 44, y); g.lineTo(bx + bw - 44, y); g.stroke();
  y += 66; g.textAlign = 'left'; g.fillStyle = C.gris; g.font = `600 30px ${FUENTE}`; g.fillText('Pagado con tarjeta', bx + 44, y);
  g.textAlign = 'right'; g.fillStyle = C.navy; g.font = `800 48px ${FUENTE}`; g.fillText(dinero.format(Number(r?.total || 0)), bx + bw - 44, y + 4);
  if (r?.operacion) { y += 58; g.textAlign = 'center'; g.fillStyle = C.gris; g.font = `400 24px ${FUENTE}`; g.fillText(corta(g, `Mercado Pago · Operación ${r.operacion}`, bw - 80), W / 2, y); }

  // La nota y el pie con el lema.
  y = alto + 60 + bh + 80;
  g.textAlign = 'center'; g.fillStyle = C.gris; g.font = `400 28px ${FUENTE}`;
  g.fillText('Este comprobante es válido: el pago ya está registrado en el club.', W / 2, y);
  const pie = H - 170;
  g.fillStyle = C.hondo; g.fillRect(0, pie, W, 170);
  g.fillStyle = C.oroClaro; g.font = `800 46px ${FUENTE}`; g.textAlign = 'center'; g.fillText(lemaDelClub().hashtag, W / 2, pie + 82);
  g.fillStyle = '#9fb1b4'; g.font = `400 22px ${FUENTE}`; g.fillText('El club nunca te pide datos de tu tarjeta por WhatsApp ni por correo.', W / 2, pie + 128);
  return c;
}

const aBlob = (c, tipo, calidad) => new Promise((ok) => c.toBlob(ok, tipo, calidad));
export const comoPng = (c) => aBlob(c, 'image/png');

// PDF de una hoja con la imagen (JPEG) a lo ancho de una carta.
export async function comoPdf(c) {
  const jpg = new Uint8Array(await (await aBlob(c, 'image/jpeg', 0.92)).arrayBuffer());
  const pw = 612, ph = Math.round(612 * c.height / c.width);
  const enc = new TextEncoder(), partes = [], offs = [];
  let largo = 0;
  const pon = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; partes.push(b); largo += b.length; };
  const obj = (n, cuerpo) => { offs[n] = largo; pon(`${n} 0 obj\n`); cuerpo(); pon('\nendobj\n'); };
  const dibujo = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
  pon('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, () => pon('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => pon('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => pon(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
  obj(4, () => { pon(`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); pon(jpg); pon('\nendstream'); });
  obj(5, () => pon(`<< /Length ${dibujo.length} >>\nstream\n${dibujo}\nendstream`));
  const xref = largo;
  pon(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(offs[n]).padStart(10, '0')} 00000 n \n`).join('')}`);
  pon(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(partes, { type: 'application/pdf' });
}

export function descarga(blob, nombre) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nombre; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}
