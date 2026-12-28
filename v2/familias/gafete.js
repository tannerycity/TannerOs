/* Gafete como pase (09/12/2026, h117). Mich: "que puedan mostrar su permiso
   para entrar y no pagar... que se pueda descargar... sus placas, el coche...
   un QR... que sea igual el UX como tu pase de un abono".

   Sin DOM: qué estado enseñar y el dibujo del pase para descargarlo. El
   estado sigue la misma regla que la verificación pública (h117): autorizado
   o entregado y pagado (o de cortesía) = vigente. */
import { ligaDeGafete } from '../gafete/verifica.js';

export const ESTADO_PASE = {
  vigente: { t: 'Vigente', d: 'Enséñalo en la entrada: no pagas estacionamiento.', tono: 'vigente' },
  por_pagar: { t: 'Por pagar', d: 'En cuanto se cubra el pago, el pase queda activo.', tono: 'pendiente' },
  en_revision: { t: 'En revisión', d: 'El club está revisando tu solicitud.', tono: 'pendiente' },
  vencido: { t: 'No vigente', d: 'Venció o se canceló. Puedes solicitar uno nuevo.', tono: 'vencido' },
};

export function estadoDelPase(p, hoy = new Date()) {
  const vence = String(p?.expires_on || '');
  const hoyK = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  if (['revoked', 'lost', 'rejected', 'expired'].includes(p?.status) || (vence && vence < hoyK)) return 'vencido';
  if (p?.status === 'requested') return 'en_revision';
  if (['approved', 'issued'].includes(p?.status)) return (p.is_courtesy || Number(p.balance || 0) <= 0.004) ? 'vigente' : 'por_pagar';
  return 'en_revision';
}

export const ligaDelPase = (p, origen) => (p?.verify_token ? ligaDeGafete(origen, p.verify_token) : '');

/* El QR como SVG (cuadritos), para que se vea nítido en cualquier pantalla. */
export function qrSvg(qrcode, texto, { margen = 2, nivel = 'M' } = {}) {
  const q = qrcode(0, nivel); q.addData(texto); q.make();
  const n = q.getModuleCount(), t = n + margen * 2;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + margen} ${r + margen}h1v1h-1z`;
  return `<svg viewBox="0 0 ${t} ${t}" shape-rendering="crispEdges" role="img" aria-label="Código QR del gafete"><rect width="${t}" height="${t}" fill="#fff"/><path d="${d}" fill="currentColor"/></svg>`;
}

/* El pase como imagen (1080x1600) para guardarlo en el celular. */
export async function dibujaPase(p, { club = '', qrcode, origen = '' } = {}) {
  const W = 1080, H = 1600, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const oro = '#c6ac5c', noche = '#07191e', navy = '#0b2a33';
  const fondo = g.createLinearGradient(0, 0, 0, H); fondo.addColorStop(0, navy); fondo.addColorStop(1, noche);
  g.beginPath(); g.roundRect(0, 0, W, H, 60); g.clip();
  g.fillStyle = fondo; g.fillRect(0, 0, W, H);
  g.fillStyle = oro; g.fillRect(0, 0, W, 14);
  g.textAlign = 'left'; g.fillStyle = oro; g.font = '800 34px "Barlow Condensed","Arial Narrow",sans-serif';
  g.fillText('GAFETE DE ESTACIONAMIENTO', 80, 120);
  g.fillStyle = '#fff'; g.font = '800 64px "Barlow Condensed","Arial Narrow",sans-serif';
  g.fillText(String(club || 'Club').toUpperCase(), 80, 196);
  g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '700 40px Inter,sans-serif';
  g.fillText(`Temporada ${p.season || ''}`, W - 80, 120);
  // Placas como placa de verdad.
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(140, 270, W - 280, 200, 28); g.fill();
  g.strokeStyle = noche; g.lineWidth = 10; g.beginPath(); g.roundRect(155, 285, W - 310, 170, 20); g.stroke();
  g.fillStyle = noche; g.textAlign = 'center'; g.font = '900 120px Inter,sans-serif';
  g.fillText(String(p.plate || 'SIN PLACAS').toUpperCase(), W / 2, 412);
  g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '600 44px Inter,sans-serif';
  g.fillText([p.vehicle, p.player].filter(Boolean).join(' · ') || ' ', W / 2, 548);
  const liga = ligaDelPase(p, origen);
  if (liga && qrcode) {
    const q = qrcode(0, 'M'); q.addData(liga); q.make();
    const n = q.getModuleCount(), qs = 560, m = 36, cel = (qs - m * 2) / n, x0 = (W - qs) / 2, y0 = 620;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x0, y0, qs, qs, 36); g.fill();
    g.fillStyle = noche;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect(x0 + m + c * cel, y0 + m + r * cel, Math.ceil(cel), Math.ceil(cel));
    g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '500 34px Inter,sans-serif';
    g.fillText('En la entrada escanean este código', W / 2, y0 + qs + 64);
  }
  const fila = (et, val, x) => { g.textAlign = 'left'; g.fillStyle = oro; g.font = '800 30px "Barlow Condensed","Arial Narrow",sans-serif'; g.fillText(et.toUpperCase(), x, 1420); g.fillStyle = '#fff'; g.font = '800 52px Inter,sans-serif'; g.fillText(String(val || '—'), x, 1484); };
  fila('Folio', p.folio, 80);
  fila('Vence', p.expires_on ? new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${p.expires_on}T12:00:00`)).replace('.', '') : '', 460);
  return await new Promise(ok => cv.toBlob(ok, 'image/png'));
}
