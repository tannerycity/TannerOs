// Generador de la tarjeta de bienvenida "Nuevo Tanner" (Concepto B).
// Dibuja un PNG de 1080x1920 (formato historia de Instagram) en un <canvas>
// a partir de los datos del registro recién guardado, para compartir por WhatsApp / redes.

import { renglonesDeCredencial, renglonesDeTanner, avisoMedico, datosParaRedes, puedeCompartirse, ligaDeBusqueda, ligaDeTanner } from '/credencial.js';
import { lemaDelClub } from './v2/vocabulario.js';

const W = 1080, H = 1920;

const FONT_FACES = [
  ['Barlow Condensed', '600', '/fonts/barlow-condensed-600.woff2'],
  ['Barlow Condensed', '700', '/fonts/barlow-condensed-700.woff2'],
  ['Barlow Condensed', '800', '/fonts/barlow-condensed-800.woff2'],
  ['Inter', '400', '/fonts/inter-400.woff2'],
  ['Inter', '600', '/fonts/inter-600.woff2'],
  ['Inter', '800', '/fonts/inter-800.woff2'],
];

const COLORS = {
  cream: '#f6f2e8',
  navy: '#0d2229',
  gold: '#c8ae62',
  goldLight: '#e9d19c',
  goldDark: '#a9895a',
  line: '#ddd2ab',
  label: '#8a7a4d',
  muted: '#5c6a63',
  fine: '#9a8f6f',
};

let fontsReadyPromise = null;
function ensureFonts() {
  if (fontsReadyPromise) return fontsReadyPromise;
  fontsReadyPromise = Promise.all(
    FONT_FACES.map(([family, weight, url]) => {
      const face = new FontFace(family, `url(${url})`, { weight });
      return face
        .load()
        .then((loaded) => { document.fonts.add(loaded); return loaded; })
        .catch(() => null);
    })
  ).then(() => (document.fonts.ready ? document.fonts.ready : null));
  return fontsReadyPromise;
}

/* El QR que abre al Tanner en TannerOS.
 *
 * Es el "identificarlo en chinga": se escanea y sale su expediente, sin
 * buscar y sin teclear un nombre que se escribe de tres formas.
 *
 * La libreria se trae con import() dinamico y no arriba del archivo: son 52 KB
 * que solo hacen falta cuando de verdad se va a dibujar una credencial. Quien
 * abre el formulario y no lo termina no los descarga nunca.
 *
 * No se escribio a mano a proposito: ver vendor/LEEME.md. Un QR que parece QR
 * y no escanea es peor que ninguno, porque el de la porteria confia en el. */
async function drawQR(ctx, texto, x, y, lado) {
  const { default: qrcode } = await import('/vendor/qrcode.mjs');
  // Tipo 0 = que la libreria elija la version mas chica que quepa.
  // Correccion 'M': aguanta ~15% de daño, que es lo que pide una credencial
  // que va a andar en una mochila.
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  const n = qr.getModuleCount();
  // La zona de silencio no es decoracion: sin ella muchos lectores no
  // enganchan el codigo. Son cuatro modulos por lado, y van DENTRO del cuadro
  // que nos dieron, no fuera.
  const quiet = 4, paso = lado / (n + quiet * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, lado, lado);
  ctx.fillStyle = COLORS.navy;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c)) continue;
      // Math.ceil en el tamaño: a estas escalas un redondeo hacia abajo deja
      // rayas blancas entre modulos y el lector lee basura.
      ctx.fillRect(x + (c + quiet) * paso, y + (r + quiet) * paso,
                   Math.ceil(paso), Math.ceil(paso));
    }
  }
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, lado - 1, lado - 1);
}

function loadImageEl(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCover(ctx, img, x, y, w, h) {
  const ir = img.width / img.height, br = w / h;
  let sx, sy, sw, sh;
  if (ir > br) { sh = img.height; sw = sh * br; sx = (img.width - sw) / 2; sy = 0; }
  else { sw = img.width; sh = sw / br; sx = 0; sy = (img.height - sh) / 2; }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapLines(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && cur) { lines.push(cur); cur = w; }
    else cur = test;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

function measureSpaced(ctx, text, font, spacing) {
  ctx.font = font;
  let w = 0;
  for (const ch of text) w += ctx.measureText(ch).width + spacing;
  if (text.length) w -= spacing;
  return w;
}

function drawSpaced(ctx, text, x, y, font, spacing, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const total = measureSpaced(ctx, text, font, spacing);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
  return total;
}

function drawCenteredWrapped(ctx, text, cx, y, maxWidth, font, lineHeight, color) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const lines = wrapLines(ctx, text, maxWidth);
  lines.forEach((ln, i) => ctx.fillText(ln, cx, y + i * lineHeight));
  ctx.textAlign = 'left';
  return y + (lines.length - 1) * lineHeight;
}

function drawSilhouette(ctx, cx, cy, size) {
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = COLORS.navy;
  const r = size * 0.2;
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.12, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.42, cy + size * 0.46);
  ctx.quadraticCurveTo(cx - size * 0.42, cy + size * 0.02, cx, cy + size * 0.02);
  ctx.quadraticCurveTo(cx + size * 0.42, cy + size * 0.02, cx + size * 0.42, cy + size * 0.46);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCornerTicks(ctx, x, y, w, h, len, thick, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = thick;
  const segs = [
    [[x, y + len], [x, y], [x + len, y]],
    [[x + w - len, y], [x + w, y], [x + w, y + len]],
    [[x, y + h - len], [x, y + h], [x + len, y + h]],
    [[x + w - len, y + h], [x + w, y + h], [x + w, y + h - len]],
  ];
  segs.forEach((seg) => {
    ctx.beginPath();
    ctx.moveTo(seg[0][0], seg[0][1]);
    ctx.lineTo(seg[1][0], seg[1][1]);
    ctx.lineTo(seg[2][0], seg[2][1]);
    ctx.stroke();
  });
}

function drawInfoRow(ctx, { label, value, x, width, y, valueSize = 44, uppercaseValue = false }) {
  const labelFont = '800 15px Inter';
  drawSpaced(ctx, label.toUpperCase(), x, y + 15, labelFont, 4, COLORS.label, 'left');
  const valFont = `700 ${valueSize}px "Barlow Condensed"`;
  ctx.font = valFont;
  const text = uppercaseValue ? String(value || '').toUpperCase() : String(value || '');
  const lines = wrapLines(ctx, text, width);
  const vy = y + 25 + valueSize * 0.75;
  const lineHeight = valueSize * 1.05;
  ctx.fillStyle = COLORS.navy;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  lines.forEach((ln, i) => ctx.fillText(ln, x, vy + i * lineHeight));
  const valueBottom = vy + (lines.length - 1) * lineHeight + 8;
  const rowBottom = valueBottom + 16;
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, rowBottom);
  ctx.lineTo(x + width, rowBottom);
  ctx.stroke();
  return rowBottom + 16;
}

async function safeLoad(src) {
  try { return await loadImageEl(src); } catch { return null; }
}

/**
 * Genera la tarjeta de bienvenida como PNG (1080x1920, formato historia).
 * @returns {Promise<{canvas:HTMLCanvasElement, blob:Blob}>}
 */
/* Dibuja la credencial, o su version para redes.
 *
 * Son dos documentos con trabajos opuestos y por eso uno solo no puede
 * servirles a los dos: la credencial la ve el club y quiere DATOS —edad,
 * categoria, pie, escuela, folio— y la de redes la comparte la familia y
 * quiere lo MINIMO, porque una historia de Instagram la ve cualquiera y aqui
 * hablamos de menores. Que lleva cada una lo decide credencial.js.
 *
 * modo: 'credencial' (por defecto) | 'redes' */
export async function renderWelcomeCard(datos = {}) {
  const { firstName, lastName, category, folio, dateStr, photoUrl } = datos;
  /* Tres documentos, tres trabajos:
   *   credencial  comprobante de registro. Quien lo recibe es un PROSPECTO.
   *   tanner      la de temporada. La que se mira en la puerta y el dia que
   *               un niño se siente mal: trae dorsal, posicion y lo medico.
   *   redes       la que comparte la familia. Lo minimo, y con candado. */
  const modo = ['redes', 'tanner', 'visoria'].includes(datos.modo) ? datos.modo : 'credencial';
  /* visoria (29/10/2026): el pase de la visoría. Presidencia: "un formato
     similar al de cuando se inscriben a Tannery City... su nombre en gigante,
     su categoría, años y fecha de nacimiento... que lo tengan que imprimir
     para saber quién es". Es la credencial con su QR (abre al prospecto en
     TannerOS en la puerta) y los renglones que manda la visoría. */
  const esVisoria = modo === 'visoria';
  // El candado vive aqui tambien, no solo en la pantalla: si alguien llama a
  // esta funcion en modo redes sin permiso, no se dibuja nada.
  if (modo === 'redes' && !puedeCompartirse(datos)) {
    throw new Error('Esta familia todavía no autoriza el uso de la imagen del Tanner.');
  }
  const paraRedes = modo === 'redes' ? datosParaRedes(datos) : null;
  /* Lo que de verdad se dibujo.
   *
   * Se devuelve porque es lo unico que se puede comprobar sin adivinar
   * coordenadas: el diseño se acomoda segun cuantos datos traiga el Tanner, y
   * una prueba que mira un rectangulo fijo de pixeles empieza a mentir en
   * cuanto alguien mueve un renglon. Esto dice QUE se puso, no DONDE. */
  const dibujado = { modo, franja: 0, qr: null, letraChica: false, sello: false, foto: null, medico: null, bienvenida: false, qrY: null };
  const filasExtra = modo === 'credencial' ? renglonesDeCredencial(datos)
    : modo === 'tanner' ? renglonesDeTanner(datos)
    : esVisoria ? (datos.filas || []).filter(f => f && f.etiqueta && f.valor).slice(0, 6) : [];
  const medico = modo === 'tanner' ? avisoMedico(datos) : null;
  await ensureFonts();

  const [photoImg, crestGold, wordmarkGold, crestNavy] = await Promise.all([
    photoUrl ? safeLoad(photoUrl) : Promise.resolve(null),
    safeLoad('/brand/crest-gold.png'),
    safeLoad('/brand/wordmark-gold.png'),
    safeLoad('/brand/crest-navy.png'),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // fondo
  ctx.fillStyle = COLORS.cream;
  ctx.fillRect(0, 0, W, H);

  // textura fina tipo papel seguridad
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.strokeStyle = COLORS.navy;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let ox = -H; ox < W + H; ox += 26) { ctx.moveTo(ox, 0); ctx.lineTo(ox + H, H); }
  ctx.stroke();
  ctx.restore();

  // header
  const headerGrad = ctx.createLinearGradient(0, 0, W * 0.3, 300);
  headerGrad.addColorStop(0, '#0f2b32');
  headerGrad.addColorStop(1, '#07191e');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, W, 300);
  const barGrad = ctx.createLinearGradient(0, 0, W, 0);
  barGrad.addColorStop(0, COLORS.goldDark);
  barGrad.addColorStop(0.4, COLORS.goldLight);
  barGrad.addColorStop(0.6, COLORS.gold);
  barGrad.addColorStop(1, COLORS.goldDark);
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 294, W, 6);

  if (crestGold) {
    const crestH = 78, crestW = crestH * (crestGold.width / crestGold.height);
    ctx.drawImage(crestGold, W / 2 - crestW / 2, 66, crestW, crestH);
  }
  if (wordmarkGold) {
    const wmH = 56, wmW = wmH * (wordmarkGold.width / wordmarkGold.height);
    ctx.drawImage(wordmarkGold, W / 2 - wmW / 2, 66 + 78 + 14, wmW, wmH);
  }
  ctx.fillStyle = COLORS.gold;
  ctx.fillRect(W / 2 - 70, 246, 140, 2);

  // badge de estatus
  const badgeText = modo === 'redes' ? `NUEVO TANNER ${new Date().getFullYear()}`
    : modo === 'tanner' ? `TANNER · TEMPORADA ${new Date().getFullYear()}`
    : esVisoria ? `PASE DE VISORÍA ${new Date().getFullYear()}`
    : `CREDENCIAL DE INGRESO ${new Date().getFullYear()}`;
  const badgeFont = '800 16px Inter';
  const badgeSpacing = 4;
  const badgeTextW = measureSpaced(ctx, badgeText, badgeFont, badgeSpacing);
  const padX = 30, pillH = 44, pillW = badgeTextW + padX * 2;
  const pillX = W / 2 - pillW / 2, pillY = 272;
  roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = COLORS.navy;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = COLORS.gold;
  ctx.stroke();
  drawSpaced(ctx, badgeText, W / 2, pillY + pillH / 2 + 6, badgeFont, badgeSpacing, COLORS.goldLight, 'center');

  /* La foto.
   *
   * En la credencial es una foto de identificacion: chica, a la izquierda, con
   * los datos al lado. Es la forma de una credencial porque ahi la foto sirve
   * para COMPARAR una cara con un nombre.
   *
   * En redes manda la foto y punto. Nadie comparte un formulario: se comparte
   * la cara del hijo. Asi que ocupa todo el ancho y el texto va debajo, que es
   * como se ve un post de club en cualquier lado. */
  const esRedes = modo === 'redes';
  const pbX = esRedes ? 90 : 90;
  const pbY = esRedes ? 356 : 380;
  const pbW = esRedes ? W - 180 : 290;
  const pbH = esRedes ? 900 : 360;
  dibujado.foto = { x: pbX, y: pbY, w: pbW, h: pbH };
  const pbGrad = ctx.createLinearGradient(pbX, pbY, pbX + pbW, pbY + pbH);
  pbGrad.addColorStop(0, '#e3dac0');
  pbGrad.addColorStop(1, '#efe9d8');
  ctx.fillStyle = pbGrad;
  ctx.fillRect(pbX, pbY, pbW, pbH);
  if (photoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(pbX + 2, pbY + 2, pbW - 4, pbH - 4);
    ctx.clip();
    drawCover(ctx, photoImg, pbX, pbY, pbW, pbH);
    ctx.restore();
  } else {
    drawSilhouette(ctx, pbX + pbW / 2, pbY + pbH / 2, 170);
  }
  ctx.strokeStyle = COLORS.navy;
  ctx.lineWidth = 2;
  ctx.strokeRect(pbX + 1, pbY + 1, pbW - 2, pbH - 2);
  drawCornerTicks(ctx, pbX - 2, pbY - 2, pbW + 4, pbH + 4, 20, 4, COLORS.gold);

  const infoX = 424, infoWidth = W - 90 - infoX;
  let cursorY = pbY + 6;
  if (esRedes) {
    // Nombre grande debajo de la foto, y una sola linea con lo que se presume.
    const nombre = `${firstName || ''} ${lastName || ''}`.trim().toUpperCase();
    cursorY = drawCenteredWrapped(ctx, nombre, W / 2, pbY + pbH + 100, 900,
      '800 76px "Barlow Condensed"', 82, COLORS.navy);
    const linea = [paraRedes?.categoria, paraRedes?.edad].filter(Boolean).join('  ·  ');
    if (linea) {
      drawSpaced(ctx, linea.toUpperCase(), W / 2, cursorY + 52, '800 26px Inter', 4, COLORS.goldDark, 'center');
      cursorY += 52;
    }
  } else {
    cursorY = drawInfoRow(ctx, { label: 'Nombre', value: `${firstName} ${lastName}`.trim(), x: infoX, width: infoWidth, y: cursorY, valueSize: esVisoria ? 64 : 50, uppercaseValue: true });
    cursorY = drawInfoRow(ctx, { label: 'Categoría', value: category || 'Por definir', x: infoX, width: infoWidth, y: cursorY, valueSize: 44 });
  }
  // El folio es un numero interno: en una historia de Instagram no le dice
  // nada a nadie de fuera, y la fecha exacta ubica a un menor sin necesidad.
  if (esVisoria) {
    cursorY = drawInfoRow(ctx, { label: 'Folio', value: String(folio || ''), x: infoX, width: infoWidth, y: cursorY, valueSize: 40 });
  } else if (modo === 'credencial') {
    cursorY = drawInfoRow(ctx, { label: 'Folio · Fecha', value: `${folio || ''} · ${dateStr || ''}`, x: infoX, width: infoWidth, y: cursorY, valueSize: 36 });
  } else if (modo === 'tanner' && datos.code) {
    // Su codigo, no un folio: 'Tanner010' es como lo conoce el club.
    cursorY = drawInfoRow(ctx, { label: 'Código', value: String(datos.code), x: infoX, width: infoWidth, y: cursorY, valueSize: 40 });
  }

  const idRowBottom = Math.max(pbY + pbH, cursorY);

  /* La franja de identidad.
   *
   * Aqui habia 350px en blanco, casi un quinto de la tarjeta. Y al mismo
   * tiempo la ficha no decia la edad del Tanner, aunque la fecha de nacimiento
   * esta capturada en el 100% de ellos.
   *
   * Es lo que hace que alguien lo identifique rapido: edad y categoria de un
   * vistazo, y el resto de lo que se sepa. Solo salen los renglones que tienen
   * algo que decir —una raya ocupa el mismo lugar que un dato y no sirve—, asi
   * que un recien registrado sale con dos casillas y no con seis vacias.
   *
   * En modo redes no se dibuja: ahi el trabajo es presumir, no identificar. */
  let cursorTrasFranja = idRowBottom;
  if (filasExtra.length) {
    const fx = 90, fw = W - 180, celdaW = fw / Math.min(3, filasExtra.length);
    const renglones = Math.ceil(filasExtra.length / 3);
    const celdaH = 104, fy = idRowBottom + 46, fh = celdaH * renglones;

    ctx.fillStyle = '#efe9d8';
    ctx.fillRect(fx, fy, fw, fh);
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(fx + 0.5, fy + 0.5, fw - 1, fh - 1);
    // Filo dorado a la izquierda, el mismo gesto del sello y del encabezado.
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(fx, fy, 4, fh);

    filasExtra.forEach((fila, i) => {
      const col = i % 3, ren = Math.floor(i / 3);
      const cx = fx + col * celdaW, cy = fy + ren * celdaH;
      if (col > 0) {
        ctx.strokeStyle = COLORS.line;
        ctx.beginPath(); ctx.moveTo(cx, cy + 18); ctx.lineTo(cx, cy + celdaH - 18); ctx.stroke();
      }
      drawSpaced(ctx, fila.etiqueta.toUpperCase(), cx + 26, cy + 38, '800 15px Inter', 2.5, COLORS.label, 'left');
      ctx.font = '700 38px "Barlow Condensed"';
      ctx.fillStyle = COLORS.navy;
      ctx.textAlign = 'left';
      ctx.fillText(fila.valor, cx + 26, cy + 78);
    });
    cursorTrasFranja = fy + fh;
    dibujado.franja = filasExtra.length;
  }

  /* El aviso medico.
   *
   * No es una casilla mas. Quien abre esta credencial porque un niño se puso
   * mal no puede andar buscando el dato entre la escuela y el pie dominante:
   * tiene que saltarle a la cara.
   *
   * Solo se dibuja si hay algo capturado. Inventar un "sin alergias conocidas"
   * donde nadie pregunto es peor que no decir nada: da una tranquilidad que el
   * club no tiene con que respaldar. */
  if (medico) {
    const ax = 90, aw = W - 180, ah = 96, ay = cursorTrasFranja + 22;
    ctx.fillStyle = '#f7eeee';
    ctx.fillRect(ax, ay, aw, ah);
    ctx.fillStyle = '#943c35';
    ctx.fillRect(ax, ay, 6, ah);
    drawSpaced(ctx, medico.etiqueta, ax + 26, ay + 36, '800 15px Inter', 2.5, '#943c35', 'left');
    ctx.font = '700 34px "Barlow Condensed"';
    ctx.fillStyle = '#6d2a24';
    ctx.textAlign = 'left';
    ctx.fillText(medico.valor, ax + 26, ay + 74);
    dibujado.medico = medico.valor;
    cursorTrasFranja = ay + ah;
  }

  /* El bloque de bienvenida.
   *
   * En la de temporada NO va. Primero porque repetiria el lema que ya esta en
   * el pie —se vio al renderizarla: "CURTIMOS CAMPEONES DEL MUNDO" salia dos
   * veces en la misma cara—, y segundo porque esta credencial no da la
   * bienvenida a nadie: ese Tanner lleva meses en el club. Lo que ahi cabe es
   * aire, y el QR sube a ocuparlo. */
  let cursorTrasBienvenida = cursorTrasFranja;
  if (modo !== 'tanner') {
    const welcomeTop = cursorTrasFranja + 70;
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(90, welcomeTop);
    ctx.lineTo(W - 90, welcomeTop);
    ctx.stroke();
    const lastBaseline = drawCenteredWrapped(ctx, esVisoria ? '¡NOS VEMOS EN LA VISORÍA!' : '¡BIENVENIDO A LA FAMILIA TANNER!', W / 2, welcomeTop + 36 + 54, 900, '800 60px "Barlow Condensed"', 66, COLORS.navy);
    ctx.font = '600 19px Inter';
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = 'center';
    if (esVisoria) {
      ctx.font = '800 21px Inter';
      ctx.fillStyle = COLORS.navy;
      ctx.fillText('PROHIBIDOS LOS TACHONES · multitacos o tenis deportivos', W / 2, lastBaseline + 76);
      ctx.font = '600 19px Inter';
      ctx.fillStyle = COLORS.muted;
    }
    ctx.fillText(esVisoria ? 'Muestra este pase en la entrada. Llega 15 minutos antes.'
      : modo === 'redes'
      ? 'Ya es uno de los nuestros.'
      : 'Tu registro quedó autenticado en Tannery City F.C.', W / 2, lastBaseline + 40);
    ctx.textAlign = 'left';
    cursorTrasBienvenida = lastBaseline + (esVisoria ? 76 : 40);
    dibujado.bienvenida = true;
  }

  /* La letra chica.
   *
   * "DOCUMENTO GENERADO AUTOMATICAMENTE POR TANNEROS" es lo que necesita un
   * comprobante, y es exactamente lo que sobra en una historia de Instagram:
   * ahi nadie esta validando un tramite, estan presumiendo a su hijo.
   *
   * En redes se deja el hueco a proposito. Ese espacio no esta vacio: es donde
   * la mama escribe su texto encima, y donde caen los stickers. Una tarjeta
   * llena de orilla a orilla obliga a taparle algo. */
  if (modo === 'credencial' || esVisoria) {
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(W / 2 - 32, 1330, 64, 2);
    drawSpaced(ctx, 'DOCUMENTO GENERADO AUTOMÁTICAMENTE POR TANNEROS', W / 2, 1330 + 38, '600 16px Inter', 0.5, COLORS.fine, 'center');
    drawSpaced(ctx, esVisoria ? 'VÁLIDO COMO PASE DE VISORÍA EN TANNERY CITY F.C.' : 'VÁLIDO COMO COMPROBANTE DE REGISTRO EN TANNERY CITY F.C.', W / 2, 1330 + 66, '600 16px Inter', 0.5, COLORS.fine, 'center');
    dibujado.letraChica = true;
  }

  /* El QR, en el hueco que quedaba.
   *
   * Va abajo a la izquierda, frente al sello, para que la mitad baja de la
   * credencial tenga las dos marcas de autenticidad: la que se ve y la que se
   * escanea. Y con su renglon de instrucciones, porque un QR sin decir a donde
   * lleva no lo escanea nadie.
   *
   * En redes no va: ahi el codigo llevaria a un extraño al expediente de un
   * menor, y ademas nadie escanea una historia de Instagram. */
  const liga = (modo === 'credencial' || esVisoria) ? ligaDeBusqueda(folio)
    : modo === 'tanner' ? ligaDeTanner(datos.code) : null;
  if (liga) {
    // En la de temporada el QR sube: ocupa el aire que dejo la bienvenida, y
    // asi queda arriba del doblez si alguien la imprime a media hoja.
    const qx = 96, qy = modo === 'tanner' ? cursorTrasBienvenida + 90 : 1470, qLado = 230;
    await drawQR(ctx, liga, qx, qy, qLado);
    dibujado.qr = liga;
    dibujado.qrY = qy;
    drawSpaced(ctx, 'ESCANEA PARA ABRIRLO', qx, qy + qLado + 34, '800 15px Inter', 2, COLORS.label, 'left');
    ctx.font = '600 17px Inter';
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = 'left';
    ctx.fillText('en TannerOS', qx, qy + qLado + 60);
  }

  // El sello es lenguaje de tramite —sirve en un comprobante, sobra en una
  // historia de Instagram—, asi que en redes no se dibuja.
  if (!esRedes) {
  ctx.save();
  ctx.translate(895, 1595);
  ctx.rotate((-9 * Math.PI) / 180);
  ctx.beginPath();
  ctx.arc(0, 0, 95, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.cream;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.navy;
  ctx.stroke();
  ctx.beginPath();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = COLORS.goldDark;
  ctx.lineWidth = 1.5;
  ctx.arc(0, 0, 85, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (crestNavy) {
    const ch = 46, cw = ch * (crestNavy.width / crestNavy.height);
    ctx.drawImage(crestNavy, -cw / 2, -44, cw, ch);
  }
  drawSpaced(ctx, 'AUTENTICADO', 0, 22, '800 13px Inter', 2, COLORS.navy, 'center');
  drawSpaced(ctx, 'TCFC', 0, 40, '800 13px Inter', 2, COLORS.navy, 'center');
  ctx.restore();
  dibujado.sello = true;
  }

  // footer
  ctx.fillStyle = COLORS.navy;
  ctx.fillRect(0, 1780, W, 140);
  drawSpaced(ctx, lemaDelClub().lema, W / 2, 1838, '600 18px Inter', 3, COLORS.gold, 'center');
  drawSpaced(ctx, lemaDelClub().HASHTAG, W / 2, 1876, '800 26px "Barlow Condensed"', 2, '#ffffff', 'center');

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 0.95));
  return { canvas, blob, dibujado };
}
