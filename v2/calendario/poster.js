/* Póster del mes (29/11/2026, fase 2 del Tanner Calendar).
   "Que el PDF que mandemos esté bien verga, como el calendario mensual de un
   equipo de primera división." Uno general del club, sin patrocinadores.

   Dos partes:
   - posterData(): de los renglones de v2_calendar a lo que va en el póster.
     Pura (sin DOM) para probarla en node: scripts/qa-calendario-poster.mjs.
   - drawPoster()/posterBlob()/posterPdf(): lo dibujan en un <canvas>.

   Lo que NUNCA sale en el póster: cumpleaños (son datos de menores), lo
   interno (reuniones, "otro") y lo cancelado. */

const WD = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
const WD_ORDER = [1, 2, 3, 4, 5, 6, 0];
const MONTHS = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
const MONTHS_SHORT = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const KIND_CHIP = { tournament: 'TORNEO', preseason: 'PRETEMPORADA', event: 'EVENTO', anniversary: 'ANIVERSARIO', summer_camp: 'CURSO DE VERANO', activation: 'ACTIVACIÓN', launch: 'LANZAMIENTO', jersey_sale: 'VENTA DE JERSEYS', uniform_sale: 'UNIFORMES', registration: 'INSCRIPCIONES', reenrollment: 'REINSCRIPCIÓN', payment_deadline: 'PAGO', administrative: 'AVISO' };

const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

function familyOf(x) {
  if (x.family) return x.family;
  return ({ session: 'sport', match: 'sport', program: 'community', birthday: 'birthday', rule: 'admin' })[x.source] || 'community';
}

// Un partido se pinta según lo que diga su torneo/fase: final, semifinal, amistoso…
function matchChip(x) {
  const t = `${x.title || ''} ${x.detail || ''}`.toLowerCase();
  if (/semi/.test(t)) return { chip: 'SEMIFINAL', tone: 'gold' };
  if (/\bfinal\b/.test(t)) return { chip: 'FINAL', tone: 'final' };
  if (/cuartos/.test(t)) return { chip: 'CUARTOS', tone: 'gold' };
  if (/amistos/.test(t)) return { chip: 'AMISTOSO', tone: 'light' };
  if (/torneo|copa/.test(t)) return { chip: 'TORNEO', tone: 'teal' };
  return { chip: 'PARTIDO', tone: 'gold' };
}

/* items: renglones de v2_calendar. year/month: el mes del póster (month 1-12).
   Devuelve { title, year, rows, training, keyDates, hidden } */
export function posterData(items, { year, month }) {
  const inMonth = (d) => d.getFullYear() === year && d.getMonth() === month - 1;
  const list = (Array.isArray(items) ? items : [])
    .map((x) => ({ ...x, _d: new Date(x.startsAt) }))
    .filter((x) => !Number.isNaN(x._d.getTime()) && inMonth(x._d))
    .filter((x) => x.status !== 'cancelled')
    .filter((x) => { const f = familyOf(x); return f !== 'birthday' && f !== 'internal'; })
    .sort((a, b) => a._d - b._d);

  // Entrenamientos: no se listan uno por uno; se resumen en días y hora.
  const sessions = list.filter((x) => x.source === 'session');
  let training = null;
  if (sessions.length) {
    const days = new Set(sessions.map((s) => s._d.getDay()));
    const times = {};
    sessions.forEach((s) => { const t = hhmm(s._d); times[t] = (times[t] || 0) + 1; });
    const topTime = Object.entries(times).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    const places = {};
    sessions.forEach((s) => { if (s.location) places[s.location] = (places[s.location] || 0) + 1; });
    const topPlace = Object.entries(places).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    training = {
      days: WD_ORDER.filter((d) => days.has(d)).map((d) => WD[d]).join(' · '),
      time: topTime,
      place: topPlace,
      count: sessions.length,
    };
  }

  // Fechas importantes: pagos, inscripciones, reinscripción (familia "admin").
  const keyDates = list.filter((x) => familyOf(x) === 'admin').map((x) => ({
    label: x.title || KIND_CHIP[x.kind] || 'Aviso',
    date: `${WD[x._d.getDay()]} ${x._d.getDate()} ${MONTHS_SHORT[x._d.getMonth()]}`,
  }));

  const rows = list.filter((x) => x.source !== 'session' && familyOf(x) !== 'admin').map((x) => {
    const base = { day: pad(x._d.getDate()), wd: WD[x._d.getDay()] };
    if (x.source === 'match') {
      const m = matchChip(x);
      return { ...base, ...m, title: String(x.title || 'Partido').toUpperCase(), sub: String(x.detail || '').toUpperCase(), time: '', place: String(x.location || '').toUpperCase() };
    }
    const tone = familyOf(x) === 'store' ? 'teal' : familyOf(x) === 'sport' ? 'gold' : 'light';
    return {
      ...base,
      chip: KIND_CHIP[x.kind] || (x.source === 'program' ? 'PROGRAMA' : 'EVENTO'),
      tone,
      title: String(x.title || 'Evento').toUpperCase(),
      sub: x.source === 'program' ? String(x.detail || '').toUpperCase() : '',
      time: x.allDay ? '' : hhmm(x._d),
      place: String(x.location || '').toUpperCase(),
    };
  });

  return { title: MONTHS[month - 1], year, rows, training, keyDates };
}

/* ===== Dibujo (solo navegador) ===== */

const FORMATS = { post: { w: 1080, h: 1350 }, story: { w: 1080, h: 1920 } };
export function posterSize(format) { return FORMATS[format] || FORMATS.post; }

let fontsReady = null;
function loadFonts() {
  if (fontsReady) return fontsReady;
  const faces = [
    ['TCPosterDisplay', '/fonts/anton-latin.woff2', '400'],
    ['TCPosterCond', '/fonts/barlow-condensed-600.woff2', '600'],
    ['TCPosterCond', '/fonts/barlow-condensed-800.woff2', '800'],
  ];
  fontsReady = Promise.all(faces.map(([family, url, weight]) => {
    const f = new FontFace(family, `url(${url})`, { weight });
    return f.load().then((loaded) => { document.fonts.add(loaded); }).catch(() => {});
  }));
  return fontsReady;
}

function loadImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function fit(g, text, maxW) {
  if (g.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && g.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function sizeToFit(g, text, family, start, maxW, min = 60) {
  let size = start;
  for (; size > min; size -= 4) { g.font = `${size}px ${family}`; if (g.measureText(text).width <= maxW) break; }
  return size;
}

/* data: posterData(). brand: { name, primary, accent, crestUrl }.
   Devuelve el canvas dibujado. */
export async function drawPoster(canvas, data, brand, format = 'post') {
  await loadFonts();
  const { w, h } = posterSize(format);
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  const ink = brand.primary || '#07191e', gold = brand.accent || '#b8a464';
  const paper = '#f4f1e6', soft = 'rgba(244,241,230,.62)', row = 'rgba(255,255,255,.055)', rowDate = 'rgba(255,255,255,.09)';
  const D = 'TCPosterDisplay, Impact, sans-serif', C = 'TCPosterCond, "Arial Narrow", sans-serif';
  const M = 72, story = format === 'story';

  g.fillStyle = ink; g.fillRect(0, 0, w, h);
  const crest = await loadImage(brand.crestUrl);
  if (crest) { g.save(); g.globalAlpha = 0.06; const s = 760; g.drawImage(crest, w - s + 160, story ? 260 : 120, s, s); g.restore(); }
  g.fillStyle = gold; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14);

  // Encabezado: escudo + nombre del club
  let y = story ? 110 : 56;
  if (crest) g.drawImage(crest, M, y, 84, 84);
  else { g.fillStyle = gold; g.beginPath(); g.arc(M + 42, y + 42, 42, 0, Math.PI * 2); g.fill(); g.fillStyle = ink; g.font = `44px ${D}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((brand.name || 'C').charAt(0).toUpperCase(), M + 42, y + 44); g.textAlign = 'left'; }
  g.textBaseline = 'alphabetic';
  g.fillStyle = paper; g.font = `800 30px ${C}`; g.fillText(fit(g, String(brand.name || '').toUpperCase(), w - M * 2 - 110), M + 104, y + 38);
  g.fillStyle = gold; g.font = `600 20px ${C}`; g.fillText('CALENDARIO DEL MES', M + 104, y + 70);

  // Mes gigante + año
  y += story ? 150 : 124;
  const big = sizeToFit(g, data.title, D, story ? 250 : 200, w - M * 2);
  g.fillStyle = paper; g.font = `${big}px ${D}`; g.fillText(data.title, M - 4, y + big * 0.86);
  y += big * 0.86 + 66;
  g.fillStyle = gold; g.font = `64px ${D}`; g.fillText(String(data.year), M, y);
  const yw = g.measureText(String(data.year)).width;
  g.fillStyle = soft; g.font = `600 24px ${C}`; g.fillText('PARTIDOS · ENTRENAMIENTOS · EVENTOS', M + yw + 24, y - 6);

  // Espacio para las cajas de abajo y el pie
  const boxes = (data.training ? 1 : 0) + (data.keyDates.length ? 1 : 0);
  const footerH = 70, boxH = boxes ? 150 : 0;
  const listTop = y + 40, listBottom = h - 14 - footerH - (boxes ? boxH + 28 : 0);
  const rowH = story ? 96 : 86, gap = story ? 12 : 10;
  const rowsIn = (space) => Math.max(0, Math.floor((space + gap) / (rowH + gap)));
  // Si no caben todos, se guarda una línea chica para el "+N más".
  let fitRows = rowsIn(listBottom - listTop);
  if (data.rows.length > fitRows) fitRows = rowsIn(listBottom - listTop - 40);
  const shown = data.rows.slice(0, fitRows);
  const extra = data.rows.length - shown.length;

  let ry = listTop;
  if (!data.rows.length) {
    g.fillStyle = row; g.fillRect(M, ry, w - M * 2, rowH);
    g.fillStyle = soft; g.font = `800 30px ${C}`; g.fillText('CALENDARIO EN PREPARACIÓN', M + 28, ry + 60);
    ry += rowH + gap;
  }
  for (const r of shown) {
    const final = r.tone === 'final';
    g.fillStyle = final ? gold : row; g.fillRect(M, ry, w - M * 2, rowH);
    g.fillStyle = final ? ink : rowDate; g.fillRect(M, ry, 110, rowH);
    g.textAlign = 'center';
    g.fillStyle = final ? gold : paper; g.font = `48px ${D}`; g.fillText(r.day, M + 55, ry + rowH / 2 + 8);
    g.font = `800 18px ${C}`; g.fillText(r.wd, M + 55, ry + rowH - 14);
    g.textAlign = 'left';
    const tx = M + 138, rightW = 210, textW = w - M * 2 - 138 - rightW - 16;
    // chip
    g.font = `800 16px ${C}`;
    const chipW = g.measureText(r.chip).width + 20;
    const chipBg = final ? ink : r.tone === 'teal' ? (brand.secondary || '#056c7f') : r.tone === 'light' ? '#e8e2cf' : gold;
    const chipInk = final ? gold : r.tone === 'teal' ? paper : ink;
    g.fillStyle = chipBg; g.fillRect(tx, ry + 16, chipW, 24);
    g.fillStyle = chipInk; g.fillText(r.chip, tx + 10, ry + 34);
    if (r.sub && r.sub !== r.chip) { g.fillStyle = final ? ink : soft; g.font = `600 18px ${C}`; g.fillText(fit(g, r.sub, textW - chipW - 14), tx + chipW + 14, ry + 34); }
    g.fillStyle = final ? ink : paper; g.font = `800 34px ${C}`; g.fillText(fit(g, r.title, textW), tx, ry + rowH - 18);
    g.textAlign = 'right';
    const rx = w - M - 24;
    if (r.time) { g.font = `36px ${D}`; g.fillText(r.time, rx, ry + (r.place ? rowH / 2 + 4 : rowH / 2 + 14)); }
    if (r.place) { g.fillStyle = final ? ink : soft; g.font = `600 17px ${C}`; g.fillText(fit(g, r.place, rightW), rx, ry + (r.time ? rowH - 16 : rowH / 2 + 8)); }
    g.textAlign = 'left';
    ry += rowH + gap;
  }
  if (extra > 0) {
    g.fillStyle = soft; g.font = `800 22px ${C}`;
    g.fillText(`+${extra} ${extra === 1 ? 'ACTIVIDAD MÁS' : 'ACTIVIDADES MÁS'} EN LA APP DEL CLUB`, M, ry + 22);
  }

  // Cajas: entrenamientos y fechas importantes
  if (boxes) {
    const by = h - 14 - footerH - boxH;
    const bw = boxes === 2 ? (w - M * 2 - 12) / 2 : w - M * 2;
    let bx = M;
    const box = (kicker, line, sub) => {
      g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 2; g.strokeRect(bx + 1, by + 1, bw - 2, boxH - 2);
      g.fillStyle = gold; g.font = `800 18px ${C}`; g.fillText(kicker, bx + 24, by + 38);
      g.fillStyle = paper; g.font = `800 30px ${C}`; g.fillText(fit(g, line, bw - 48), bx + 24, by + 80);
      g.fillStyle = soft; g.font = `600 18px ${C}`;
      (Array.isArray(sub) ? sub : [sub]).filter(Boolean).slice(0, 2).forEach((s, i) => g.fillText(fit(g, s, bw - 48), bx + 24, by + 110 + i * 24));
      bx += bw + 12;
    };
    if (data.training) box('ENTRENAMIENTOS', `${data.training.days}  ${data.training.time}`, data.training.place);
    if (data.keyDates.length) {
      // Una línea por fecha, todas iguales: etiqueta a la izquierda, fecha en dorado.
      g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 2; g.strokeRect(bx + 1, by + 1, bw - 2, boxH - 2);
      g.fillStyle = gold; g.font = `800 18px ${C}`; g.fillText('FECHAS IMPORTANTES', bx + 24, by + 38);
      data.keyDates.slice(0, 3).forEach((k, i) => {
        const ly = by + 74 + i * 30;
        g.font = `800 22px ${C}`; g.textAlign = 'right'; g.fillStyle = gold; g.fillText(k.date, bx + bw - 24, ly);
        const dw = g.measureText(k.date).width;
        g.textAlign = 'left'; g.fillStyle = paper; g.fillText(fit(g, k.label.toUpperCase(), bw - 48 - dw - 14), bx + 24, ly);
      });
    }
  }

  // Pie
  g.fillStyle = 'rgba(244,241,230,.5)'; g.font = `600 16px ${C}`;
  g.fillText('HORARIOS SUJETOS A CAMBIO', M, h - 14 - 28);
  g.textAlign = 'right'; g.fillStyle = gold; g.font = `800 22px ${C}`;
  g.fillText(String(brand.name || '').toUpperCase(), w - M, h - 14 - 26);
  g.textAlign = 'left';
  return canvas;
}

export function posterBlob(canvas, type = 'image/png', quality = 0.95) {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo generar la imagen.'))), type, quality));
}

// PDF del mismo tamaño que el póster (sin márgenes), listo para mandar.
export async function posterPdf(canvas) {
  const { jsPDF } = await import('/vendor/jspdf.mjs');
  const wPt = canvas.width * 0.75, hPt = canvas.height * 0.75;
  const doc = new jsPDF({ unit: 'pt', format: [wPt, hPt], orientation: wPt > hPt ? 'landscape' : 'portrait' });
  doc.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, wPt, hPt);
  return doc.output('blob');
}
