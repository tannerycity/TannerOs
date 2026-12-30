import { SITIO } from '../config-supabase.js';
/* Credencial Tanner en PDF (01/12/2026, h110).
 *
 * Presidencia: "credenciales digitales de todos los jugadores... más vergas...
 * con todos sus datos para poder descargar en PDF y enseñar con código QR".
 *
 * Dos formatos:
 *   · individual: tamaño credencial (CR80, como una INE, 54 x 85.6 mm, vertical),
 *     dos páginas: frente y reverso. Para imprenta o impresora de PVC.
 *   · hoja: carta horizontal, 4 Tanners por hoja; cada uno con frente y reverso
 *     lado a lado, para imprimir en casa, recortar, doblar y enmicar.
 *
 * Frente: a sangre con el color del club; escudo, foto grande, nombre,
 * dorsal enorme en dorado, categoría, posición y folio.
 * Reverso: blanco, QR que abre la verificación pública (/credencial/#código), tipo de
 * sangre y alergias si se tienen, y "válida mientras el Tanner esté activo".
 *
 * La foto impresa sirve para identificarlo (finalidad necesaria del aviso de
 * privacidad); la verificación EN LÍNEA sólo la enseña con permiso de imagen.
 * Colores y escudo salen del branding del club: aquí no hay nombres fijos.
 * Lo puro (datosDeCredencial, ligaDeVerificacion, nombreDelPdf) se prueba con
 * node; el dibujo recibe jsPDF y el generador de QR por parámetro. */

const limpio = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
const rgb = (hex, def) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim()); if (!m) return def; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const MM = 72 / 25.4;
export const CR80 = { w: 54 * MM, h: 85.6 * MM };

export const ligaDeVerificacion = (token, host = SITIO) => `${host}/credencial/#${encodeURIComponent(String(token || ''))}`;

const PIES = { right: 'Derecho', left: 'Izquierdo', both: 'Ambos', derecho: 'Derecho', izquierdo: 'Izquierdo', ambos: 'Ambos' };
const SANGRE = /^(A|B|AB|O)[+-]$/i;

export function datosDeCredencial(p = {}) {
  if (p && p.__credencial) return p; // ya viene armada: no se vuelve a pasar
  const nombre = limpio(p.firstName ?? p.first_name), apellido = limpio(p.lastName ?? p.last_name);
  const sangre = limpio(p.bloodType ?? p.blood_type).toUpperCase();
  const alergias = limpio(p.allergies);
  return {
    nombre: nombre || 'Tanner',
    apellido,
    categoria: limpio(p.category) || null,
    dorsal: limpio(p.jerseyNumber ?? p.jersey_number) || null,
    posicion: limpio(p.position ?? p.player_position) || null,
    pie: PIES[limpio(p.dominantFoot ?? p.dominant_foot).toLowerCase()] || null,
    folio: limpio(p.code) || null,
    sangre: SANGRE.test(sangre) ? sangre : null,
    // "Ninguna" y vacío no se imprimen: el reverso no grita lo que no hay.
    alergias: alergias && !/^(ninguna|no|n\/a|na|-|sin alergias)$/i.test(alergias) ? alergias : null,
    token: limpio(p.token) || null,
    foto: p.foto || null, // dataURL JPEG cuadrada, o nada
    __credencial: true,
  };
}

export function nombreDelPdf(lista, formato) {
  const slug = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  if (formato === 'individual' && lista.length === 1) return `Credencial-${slug(lista[0].folio || lista[0].nombre) || 'Tanner'}.pdf`;
  const cats = [...new Set(lista.map((d) => d.categoria).filter(Boolean))];
  return `Credenciales-${slug(cats.length === 1 ? cats[0] : 'Tanners') || 'Tanners'}.pdf`;
}

function colores(marca = {}) {
  return { marca: rgb(marca.primario, [1, 42, 58]), teal: rgb(marca.secundario, [8, 125, 142]), oro: rgb(marca.acento, [198, 172, 92]),
    tinta: [16, 37, 43], gris: [95, 112, 118], claro: [238, 242, 241], marfil: [245, 243, 235], blanco: [255, 255, 255] };
}

function cabe(doc, texto, ancho, tope, piso = 6) { let t = tope; doc.setFontSize(t); while (t > piso && doc.getTextWidth(texto) > ancho) { t -= 0.5; doc.setFontSize(t); } return t; }

/* Rediseño (01/12/2026, Presidencia: "el UX UI de las credenciales está
   ogetazo"). Frente a sangre con el color del club, como el dorso de un
   jersey: foto grande, nombre fuerte y el dorsal enorme en dorado. Sin foto,
   el escudo de marca de agua y las iniciales en dorado (no una caja beige). */
const mezcla = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
function conOpacidad(doc, o, fn) {
  if (!doc.GState || !doc.setGState) { if (o >= 0.5) fn(); return; }
  doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: o })); try { fn(); } finally { doc.restoreGraphicsState(); }
}

function frente(doc, d, x, y, C, marca, club) {
  const W = CR80.w, H = CR80.h, M = 9;
  doc.setFillColor(...C.marca); doc.roundedRect(x, y, W, H, 9, 9, 'F');
  // Encabezado: escudo + "CREDENCIAL TANNER" + club.
  let tx = x + M;
  if (marca.escudo) { try { doc.addImage(marca.escudo, 'PNG', x + M, y + 8, 20, 20, undefined, 'FAST'); tx = x + M + 25; } catch { /* sin escudo */ } }
  doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.oro); doc.setFontSize(4.6);
  doc.text('CREDENCIAL TANNER', tx, y + 15.5, { charSpace: 0.7 });
  doc.setTextColor(...C.blanco); cabe(doc, club, W - (tx - x) - M, 8, 5.5); doc.text(club, tx, y + 25);
  // Foto grande, con filo dorado.
  const fx = x + M, fy = y + 36, fw = W - 2 * M, fh = 126;
  doc.setFillColor(...C.oro); doc.roundedRect(fx - 1.2, fy - 1.2, fw + 2.4, fh + 2.4, 10, 10, 'F');
  doc.setFillColor(...mezcla(C.marca, C.blanco, 0.1)); doc.roundedRect(fx, fy, fw, fh, 9, 9, 'F');
  if (d.foto) {
    // La foto es cuadrada: se centra y se recorta con el marco redondeado.
    try {
      doc.saveGraphicsState(); doc.roundedRect(fx, fy, fw, fh, 9, 9, null); doc.clip(); doc.discardPath();
      const lado = Math.max(fw, fh); doc.addImage(d.foto, 'JPEG', fx + (fw - lado) / 2, fy + (fh - lado) / 2, lado, lado, undefined, 'FAST');
      doc.restoreGraphicsState();
    } catch { try { doc.restoreGraphicsState(); } catch { /* nada */ } d.foto = null; }
  }
  if (!d.foto) {
    if (marca.escudo) conOpacidad(doc, 0.12, () => { try { doc.addImage(marca.escudo, 'PNG', fx + fw / 2 - 40, fy + fh / 2 - 40, 80, 80, undefined, 'FAST'); } catch { /* nada */ } });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(34); doc.setTextColor(...C.oro);
    doc.text(((d.nombre[0] || '') + (d.apellido[0] || '')).toUpperCase() || 'T', fx + fw / 2, fy + fh / 2 + 12, { align: 'center' });
  }
  // Nombre: el nombre fuerte, el apellido debajo.
  let ny = fy + fh + 17;
  doc.setTextColor(...C.blanco); doc.setFont('helvetica', 'bold'); cabe(doc, d.nombre, W - 2 * M - 44, 13, 7); doc.text(d.nombre, x + M, ny);
  if (d.apellido) { doc.setFont('helvetica', 'normal'); doc.setTextColor(...mezcla(C.marca, C.blanco, 0.72)); cabe(doc, d.apellido, W - 2 * M - 44, 7.5, 5.5); doc.text(d.apellido, x + M, ny + 9.5); }
  // Dorsal enorme a la derecha, como en la espalda del jersey.
  doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.oro);
  const num = d.dorsal || '—'; cabe(doc, num, 42, 30, 14); doc.text(num, x + W - M, ny + 9, { align: 'right' });
  // Categoría (pastilla dorada) y posición.
  const py = y + H - 33;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(6.5);
  const cat = (d.categoria || 'Sin categoría').toUpperCase(), cw = Math.min(doc.getTextWidth(cat) + 16, W - 2 * M);
  doc.setFillColor(...C.oro); doc.roundedRect(x + M, py, cw, 12, 6, 6, 'F');
  doc.setTextColor(...C.marca); doc.text(cat, x + M + 7.5, py + 8.3, { charSpace: 0.3 });
  const pie = [d.posicion, d.pie ? `Pie ${d.pie.toLowerCase()}` : null].filter(Boolean).join(' · ');
  if (pie) { doc.setFont('helvetica', 'normal'); doc.setTextColor(...mezcla(C.marca, C.blanco, 0.72)); cabe(doc, pie, W - 2 * M - cw - 6, 5.8, 4.5); doc.text(pie, x + W - M, py + 8.3, { align: 'right' }); }
  // Folio, discreto, abajo.
  if (d.folio) { doc.setFont('helvetica', 'bold'); doc.setFontSize(4.6); doc.setTextColor(...mezcla(C.marca, C.blanco, 0.5)); doc.text(`FOLIO ${d.folio.toUpperCase()}`, x + M, y + H - 9, { charSpace: 0.6 }); }
}

function dibujaQR(doc, qrcode, texto, x, y, lado, color) {
  const qr = qrcode(0, 'M'); qr.addData(texto); qr.make();
  const n = qr.getModuleCount(), m = lado / n;
  doc.setFillColor(...color);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) doc.rect(x + c * m, y + r * m, m + 0.05, m + 0.05, 'F');
}

/* Reverso blanco y limpio: el QR es el protagonista. */
function reverso(doc, d, x, y, C, club, qrcode) {
  const W = CR80.w, H = CR80.h, M = 9;
  doc.setFillColor(...C.blanco); doc.roundedRect(x, y, W, H, 9, 9, 'F');
  doc.setDrawColor(...C.claro); doc.setLineWidth(0.6); doc.roundedRect(x + 0.3, y + 0.3, W - 0.6, H - 0.6, 9, 9, 'S');
  // Franja de marca arriba con el club.
  doc.setFillColor(...C.marca); doc.roundedRect(x, y, W, 24, 9, 9, 'F'); doc.rect(x, y + 12, W, 12, 'F');
  doc.setFillColor(...C.oro); doc.rect(x, y + 24, W, 1.4, 'F');
  doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.blanco); cabe(doc, club, W - 2 * M, 7, 5); doc.text(club, x + W / 2, y + 15.5, { align: 'center' });
  // QR grande.
  const lado = 112, qx = x + (W - lado) / 2, qy = y + 36;
  if (d.token && qrcode) dibujaQR(doc, qrcode, ligaDeVerificacion(d.token), qx, qy, lado, C.tinta);
  let ty = qy + lado + 14;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...C.tinta); doc.text('Escanea para verificar', x + W / 2, ty, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(5.2); doc.setTextColor(...C.gris); doc.text('Con la cámara del celular, sin app.', x + W / 2, ty + 8, { align: 'center' });
  ty += 20;
  // Lo médico, sólo si se tiene: es lo que se busca cuando un niño se siente mal.
  if (d.sangre || d.alergias) {
    doc.setFillColor(253, 236, 234); const alto = d.alergias ? 26 : 16; doc.roundedRect(x + M, ty - 9, W - 2 * M, alto, 5, 5, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(4.5); doc.setTextColor(163, 41, 32); doc.text('EN CASO DE EMERGENCIA', x + M + 5, ty - 2, { charSpace: 0.4 });
    doc.setFontSize(6.5); doc.setTextColor(...C.tinta);
    if (d.sangre) doc.text(`Sangre ${d.sangre}`, x + W - M - 5, ty - 1.5, { align: 'right' });
    if (d.alergias) { doc.setFont('helvetica', 'normal'); doc.setFontSize(5.5); const t = doc.splitTextToSize(`Alergias: ${d.alergias}`, W - 2 * M - 10).slice(0, 2); doc.text(t, x + M + 5, ty + 7); }
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(4.6); doc.setTextColor(...C.gris);
  doc.text(doc.splitTextToSize(`Válida mientras el Tanner esté activo en ${club}. Si la encuentras, entrégala al club.`, W - 2 * M), x + W / 2, y + H - 14, { align: 'center' });
}

/* lista: [{...datos del Tanner, token, foto}] · formato: 'individual' | 'hoja'
   marca: { nombre, primario, secundario, acento, escudo } (marcaDelClub de recibo-pdf.js) */
export async function credencialesPdf(lista, { formato = 'hoja', marca = {}, jsPDF = null, qrcode = null } = {}) {
  const Doc = jsPDF || (await import('/vendor/jspdf.mjs')).jsPDF;
  const qr = qrcode || (await import('/vendor/qrcode.mjs')).default;
  const datos = (lista || []).map((p) => datosDeCredencial(p));
  if (!datos.length) throw new Error('No hay Tanners para la credencial.');
  const C = colores(marca), club = limpio(marca.nombre) || 'Club';
  if (formato === 'individual') {
    const doc = new Doc({ unit: 'pt', format: [CR80.w, CR80.h], orientation: 'portrait' });
    datos.forEach((d, i) => {
      if (i) doc.addPage([CR80.w, CR80.h], 'portrait');
      frente(doc, d, 0, 0, C, marca, club);
      doc.addPage([CR80.w, CR80.h], 'portrait');
      reverso(doc, d, 0, 0, C, club, qr);
    });
    return { doc, nombre: nombreDelPdf(datos, formato), paginas: doc.getNumberOfPages() };
  }
  // Hoja carta horizontal: 2 x 2 Tanners, frente y reverso lado a lado, con
  // marcas de doblez punteadas.
  const doc = new Doc({ unit: 'pt', format: 'letter', orientation: 'landscape' });
  const PW = 792, PH = 612, par = CR80.w * 2, gx = (PW - 2 * par) / 3, gy = (PH - 2 * CR80.h) / 3;
  datos.forEach((d, i) => {
    const k = i % 4; if (i && !k) doc.addPage('letter', 'landscape');
    const x = gx + (k % 2) * (par + gx), y = gy + Math.floor(k / 2) * (CR80.h + gy);
    // Marcas de corte en las esquinas (como en imprenta) y una de doblez al centro.
    doc.setDrawColor(170, 182, 180); doc.setLineWidth(0.4);
    for (const [cx, sx] of [[x, -1], [x + par, 1]]) for (const [cy, sy] of [[y, -1], [y + CR80.h, 1]]) { doc.line(cx + sx * 3, cy, cx + sx * 11, cy); doc.line(cx, cy + sy * 3, cx, cy + sy * 11); }
    doc.setLineDashPattern([1.5, 1.5], 0); doc.line(x + CR80.w, y - 11, x + CR80.w, y - 3); doc.line(x + CR80.w, y + CR80.h + 3, x + CR80.w, y + CR80.h + 11); doc.setLineDashPattern([], 0);
    frente(doc, d, x, y, C, marca, club);
    reverso(doc, d, x + CR80.w, y, C, club, qr);
  });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor(...C.gris);
  return { doc, nombre: nombreDelPdf(datos, formato), paginas: doc.getNumberOfPages() };
}

/* Una foto firmada a JPEG cuadrado (recortada al centro) para el PDF. */
export async function fotoParaPdf(url, lado = 360) {
  if (!url) return null;
  try {
    const blob = await (await fetch(url, { cache: 'force-cache' })).blob();
    const bmp = await createImageBitmap(blob);
    const s = Math.min(bmp.width, bmp.height), c = document.createElement('canvas');
    c.width = c.height = lado;
    c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, lado, lado);
    return c.toDataURL('image/jpeg', 0.86);
  } catch { return null; }
}
