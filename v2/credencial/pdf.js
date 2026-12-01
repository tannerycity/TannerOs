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
 * Frente: escudo y club, foto, nombre, categoría, dorsal, posición y folio.
 * Reverso: QR que abre la verificación pública (/credencial/#código), tipo de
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

export const ligaDeVerificacion = (token, host = 'https://app.tannerycity.com') => `${host}/credencial/#${encodeURIComponent(String(token || ''))}`;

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

function frente(doc, d, x, y, C, marca, club) {
  const W = CR80.w, H = CR80.h, M = 9;
  doc.setFillColor(...C.blanco); doc.roundedRect(x, y, W, H, 9, 9, 'F');
  // Banda superior con el color del club.
  doc.setFillColor(...C.marca); doc.roundedRect(x, y, W, 58, 9, 9, 'F'); doc.rect(x, y + 9, W, 49, 'F');
  doc.setFillColor(...C.oro); doc.rect(x, y + 58, W, 2, 'F');
  let tx = x + M;
  if (marca.escudo) { try { doc.addImage(marca.escudo, 'PNG', x + M, y + 10, 26, 26, undefined, 'FAST'); tx = x + M + 31; } catch { /* sin escudo */ } }
  doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.oro); cabe(doc, 'CREDENCIAL TANNER', W - (tx - x) - M, 5.5); doc.text('CREDENCIAL TANNER', tx, y + 19, { charSpace: 0.6 });
  doc.setTextColor(...C.blanco); cabe(doc, club, W - (tx - x) - M, 9, 6); doc.text(club, tx, y + 31);
  // Foto (cuadrada con borde dorado) o iniciales.
  const fl = 84, fx = x + (W - fl) / 2, fy = y + 68;
  doc.setFillColor(...C.oro); doc.roundedRect(fx - 2, fy - 2, fl + 4, fl + 4, 10, 10, 'F');
  if (d.foto) { try { doc.addImage(d.foto, 'JPEG', fx, fy, fl, fl, undefined, 'FAST'); } catch { d.foto = null; } }
  if (!d.foto) { doc.setFillColor(...C.claro); doc.roundedRect(fx, fy, fl, fl, 8, 8, 'F'); doc.setTextColor(...C.marca); doc.setFontSize(24);
    doc.text(((d.nombre[0] || '') + (d.apellido[0] || '')).toUpperCase() || 'T', x + W / 2, fy + fl / 2 + 8, { align: 'center' }); }
  // Nombre.
  let ny = fy + fl + 15;
  doc.setTextColor(...C.tinta); doc.setFont('helvetica', 'bold'); cabe(doc, d.nombre, W - 2 * M, 12, 7); doc.text(d.nombre, x + W / 2, ny, { align: 'center' });
  if (d.apellido) { ny += 10; doc.setFont('helvetica', 'normal'); cabe(doc, d.apellido, W - 2 * M, 8.5, 6); doc.text(d.apellido, x + W / 2, ny, { align: 'center' }); }
  // Categoría y dorsal.
  const by = y + H - 48;
  doc.setFillColor(...C.marfil); doc.roundedRect(x + M, by, W - 2 * M, 26, 6, 6, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(4.5); doc.setTextColor(...C.gris);
  doc.text('CATEGORÍA', x + M + 6, by + 8, { charSpace: 0.4 }); doc.text('DORSAL', x + W - M - 6, by + 8, { align: 'right', charSpace: 0.4 });
  doc.setTextColor(...C.marca); cabe(doc, d.categoria || '—', 70, 10, 6); doc.text(d.categoria || '—', x + M + 6, by + 20);
  doc.setFontSize(14); doc.text(d.dorsal ? `#${d.dorsal}` : '—', x + W - M - 6, by + 21, { align: 'right' });
  // Posición y folio.
  doc.setFont('helvetica', 'normal'); doc.setFontSize(5.5); doc.setTextColor(...C.gris);
  const pie = [d.posicion, d.pie ? `Pie ${d.pie.toLowerCase()}` : null].filter(Boolean).join(' · ');
  if (pie) { cabe(doc, pie, W - 2 * M, 5.5, 4.5); doc.text(pie, x + W / 2, y + H - 14, { align: 'center' }); }
  if (d.folio) { doc.setFont('helvetica', 'bold'); doc.setFontSize(5); doc.setTextColor(...C.teal); doc.text(`FOLIO ${d.folio.toUpperCase()}`, x + W / 2, y + H - 6.5, { align: 'center', charSpace: 0.5 }); }
}

function dibujaQR(doc, qrcode, texto, x, y, lado, color) {
  const qr = qrcode(0, 'M'); qr.addData(texto); qr.make();
  const n = qr.getModuleCount(), m = lado / n;
  doc.setFillColor(...color);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) doc.rect(x + c * m, y + r * m, m + 0.05, m + 0.05, 'F');
}

function reverso(doc, d, x, y, C, club, qrcode) {
  const W = CR80.w, H = CR80.h, M = 9;
  doc.setFillColor(...C.blanco); doc.roundedRect(x, y, W, H, 9, 9, 'F');
  doc.setFillColor(...C.oro); doc.roundedRect(x + W / 2 - 14, y + 6, 28, 2.4, 1.2, 1.2, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(5); doc.setTextColor(...C.teal);
  doc.text('ESCANEA PARA VERIFICAR', x + W / 2, y + 16, { align: 'center', charSpace: 0.6 });
  const lado = 96, qx = x + (W - lado) / 2, qy = y + 22;
  doc.setFillColor(...C.blanco); doc.roundedRect(qx - 5, qy - 5, lado + 10, lado + 10, 6, 6, 'F');
  doc.setDrawColor(...C.claro); doc.setLineWidth(0.8); doc.roundedRect(qx - 5, qy - 5, lado + 10, lado + 10, 6, 6, 'S');
  if (d.token && qrcode) dibujaQR(doc, qrcode, ligaDeVerificacion(d.token), qx, qy, lado, C.tinta);
  let ty = qy + lado + 16;
  // Lo médico, sólo si se tiene: es lo que se busca cuando un niño se siente mal.
  if (d.sangre || d.alergias) {
    doc.setFillColor(253, 236, 234); const alto = d.alergias ? 26 : 16; doc.roundedRect(x + M, ty - 9, W - 2 * M, alto, 5, 5, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(4.5); doc.setTextColor(163, 41, 32); doc.text('EN CASO DE EMERGENCIA', x + M + 5, ty - 2, { charSpace: 0.4 });
    doc.setFontSize(6.5); doc.setTextColor(...C.tinta);
    if (d.sangre) doc.text(`Sangre ${d.sangre}`, x + W - M - 5, ty - 1.5, { align: 'right' });
    if (d.alergias) { doc.setFont('helvetica', 'normal'); doc.setFontSize(5.5); const t = doc.splitTextToSize(`Alergias: ${d.alergias}`, W - 2 * M - 10).slice(0, 2); doc.text(t, x + M + 5, ty + 7); }
    ty += alto + 2;
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(5); doc.setTextColor(...C.gris);
  doc.text(doc.splitTextToSize(`Válida mientras el Tanner esté activo en ${club}. Si la encuentras, entrégala al club.`, W - 2 * M), x + W / 2, y + H - 18, { align: 'center' });
  doc.setFillColor(...C.oro); doc.rect(x + W / 2 - 10, y + H - 7, 20, 1.2, 'F');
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
    doc.setDrawColor(200, 210, 208); doc.setLineWidth(0.4); doc.setLineDashPattern([2, 2], 0);
    doc.rect(x - 0.5, y - 0.5, par + 1, CR80.h + 1, 'S'); doc.line(x + CR80.w, y - 6, x + CR80.w, y + CR80.h + 6);
    doc.setLineDashPattern([], 0);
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
