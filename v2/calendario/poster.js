/* Póster del mes (29/11/2026, fase 2 del Tanner Calendar).
   "Que el PDF que mandemos esté bien verga, como el calendario mensual de un
   equipo de primera división." Uno general del club, sin patrocinadores.

   Dos partes:
   - posterData(): de los renglones de v2_calendar a lo que va en el póster.
     Pura (sin DOM) para probarla en node: scripts/qa-calendario-poster.mjs.
   - drawPoster()/posterBlob()/posterPdf(): lo dibujan en un <canvas>.

   Lo que NUNCA sale en el póster: cumpleaños (son datos de menores), lo
   interno (reuniones, "otro") y lo cancelado. */

import { festivosMX } from './plan-logica.js';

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

  /* Todos los días del mes (30/11/2026): "que se vean todos los días, no solo
     los eventos; así es mucho más fácil enviar y que todos se enteren".
     Por día: entrenamientos agrupados por hora (con sus categorías),
     partidos, eventos, fechas de pago y el festivo si no hay actividad. */
  const corta = (n) => { const t = String(n || '').trim().toUpperCase(); return t.includes(' ') && t.length > 7 ? t.split(/\s+/)[0] : t; };
  const fest = Object.fromEntries(festivosMX(year).map((f) => [f.date, f.name]));
  const nDias = new Date(year, month, 0).getDate();
  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const days = [];
  for (let n = 1; n <= nDias; n++) {
    const del = list.filter((x) => x._d.getDate() === n);
    const porHora = {};
    del.filter((x) => x.source === 'session').forEach((x) => {
      const t = hhmm(x._d); (porHora[t] = porHora[t] || new Set()).add(corta(x.detail) || 'ENTRENO');
    });
    const trainings = Object.keys(porHora).sort().map((t) => ({ time: t, cats: [...porHora[t]] }));
    const matches = del.filter((x) => x.source === 'match').map((x) => { const m = matchChip(x); return { chip: m.chip, final: m.tone === 'final', title: String(x.title || 'Partido').toUpperCase().replace(/\s*·\s*VS\s+/, ' VS ') }; });
    const events = del.filter((x) => x.source !== 'session' && x.source !== 'match' && familyOf(x) !== 'admin').map((x) => ({ title: String(x.title || 'Evento').toUpperCase(), store: familyOf(x) === 'store' }));
    const admin = del.filter((x) => familyOf(x) === 'admin').map((x) => ({ title: String(x.title || KIND_CHIP[x.kind] || 'Aviso').toUpperCase() }));
    const key = `${year}-${pad(month)}-${pad(n)}`;
    const vacio = !trainings.length && !matches.length && !events.length && !admin.length;
    days.push({ day: n, dow: (offset + n - 1) % 7, trainings, matches, events, admin, holiday: fest[key] ? fest[key].toUpperCase() : null, empty: vacio });
  }

  return { title: MONTHS[month - 1], year, rows, training, keyDates, days, offset };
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

/* data: posterData(). brand: { name, primary, secondary, accent, crestUrl }.
   El mes completo en cuadrícula, como el calendario de un club grande: cada
   día con lo que hay. Devuelve el canvas dibujado. */
export async function drawPoster(canvas, data, brand, format = 'post') {
  await loadFonts();
  const { w, h } = posterSize(format);
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  const ink = brand.primary || '#07191e', gold = brand.accent || '#b8a464', teal = '#5fc4d6';
  const paper = '#f4f1e6', soft = 'rgba(244,241,230,.66)', dim = 'rgba(244,241,230,.32)', cellBg = 'rgba(255,255,255,.06)', cellWk = 'rgba(255,255,255,.035)';
  const violet = '#b9a6e8', orange = '#f0a36b';
  const D = 'TCPosterDisplay, Impact, sans-serif', C = 'TCPosterCond, "Arial Narrow", sans-serif';
  const M = 56, story = format === 'story';
  const round = (x, y, ww, hh, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + ww, y, x + ww, y + hh, r); g.arcTo(x + ww, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + ww, y, r); g.closePath(); };

  g.fillStyle = ink; g.fillRect(0, 0, w, h);
  const crest = await loadImage(brand.crestUrl);
  if (crest) { g.save(); g.globalAlpha = 0.05; const s = 820; g.drawImage(crest, w - s + 200, story ? 380 : 260, s, s); g.restore(); }
  g.fillStyle = gold; g.fillRect(0, 0, w, 12); g.fillRect(0, h - 12, w, 12);

  // Encabezado: escudo + club, y el mes grande con el año
  let y = story ? 96 : 44;
  if (crest) g.drawImage(crest, M, y, 64, 64);
  else { g.fillStyle = gold; g.beginPath(); g.arc(M + 32, y + 32, 32, 0, Math.PI * 2); g.fill(); g.fillStyle = ink; g.font = `34px ${D}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((brand.name || 'C').charAt(0).toUpperCase(), M + 32, y + 34); g.textAlign = 'left'; }
  g.textBaseline = 'alphabetic';
  g.fillStyle = paper; g.font = `800 26px ${C}`; g.fillText(fit(g, String(brand.name || '').toUpperCase(), w - M * 2 - 90), M + 82, y + 30);
  g.fillStyle = gold; g.font = `600 18px ${C}`; g.fillText('CALENDARIO DEL MES', M + 82, y + 56);
  y += story ? 110 : 84;
  const titulo = `${data.title} ${data.year}`;
  const big = sizeToFit(g, titulo, D, story ? 150 : 120, w - M * 2, 60);
  g.font = `${big}px ${D}`;
  const mw = g.measureText(`${data.title} `).width;
  g.fillStyle = paper; g.fillText(`${data.title} `, M - 2, y + big * 0.86);
  g.fillStyle = gold; g.fillText(String(data.year), M - 2 + mw, y + big * 0.86);
  y += big * 0.86 + (story ? 34 : 24);

  // Pie: leyenda + fechas importantes
  const footerH = 46, boxH = data.keyDates.length ? (story ? 150 : 128) : 64;
  const bottom = h - 12 - footerH - boxH - 16;

  // Cuadrícula
  const gap = 6, cols = 7, cw = (w - M * 2 - gap * (cols - 1)) / cols;
  g.font = `800 17px ${C}`; g.fillStyle = soft; g.textAlign = 'center';
  ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'].forEach((d, k) => g.fillText(d, M + k * (cw + gap) + cw / 2, y + 16));
  g.textAlign = 'left';
  y += 28;
  const semanas = Math.ceil(((data.offset || 0) + (data.days || []).length) / 7) || 5;
  const ch = Math.min(story ? 320 : 200, (bottom - y - gap * (semanas - 1)) / semanas);
  const lh = story ? 27 : 23, fs = story ? 21 : 18;

  for (const d of data.days || []) {
    const idx = (data.offset || 0) + d.day - 1, col = idx % 7, fila = Math.floor(idx / 7);
    const x = M + col * (cw + gap), cy = y + fila * (ch + gap);
    const finde = col >= 5;
    round(x, cy, cw, ch, 12); g.fillStyle = finde ? cellWk : cellBg; g.fill();
    const hayFinal = d.matches.some((m) => m.final);
    if (hayFinal) { g.save(); round(x, cy, cw, ch, 12); g.strokeStyle = gold; g.lineWidth = 3; g.stroke(); g.restore(); }
    // número del día
    g.fillStyle = d.empty ? dim : paper; g.font = `${story ? 32 : 26}px ${D}`; g.fillText(String(d.day), x + 10, cy + (story ? 38 : 32));
    let ly = cy + (story ? 52 : 44); const maxY = cy + ch - 8, ancho = cw - 16;
    const caben = () => ly + lh <= maxY + 2;
    let quedan = 0;
    // partidos: bloque dorado
    for (const m of d.matches) {
      const bh = lh * 2 + 6;
      if (ly + bh > maxY + 2) { quedan++; continue; }
      round(x + 5, ly - 2, cw - 10, bh, 8); g.fillStyle = m.final ? gold : 'rgba(255,255,255,.10)'; g.fill();
      if (!m.final) { g.strokeStyle = gold; g.lineWidth = 2; g.stroke(); }
      g.fillStyle = m.final ? ink : gold; g.font = `800 ${fs - 4}px ${C}`; g.fillText(fit(g, m.chip, ancho - 4), x + 11, ly + lh - 6);
      g.fillStyle = m.final ? ink : paper; g.font = `800 ${fs}px ${C}`; g.fillText(fit(g, m.title, ancho - 4), x + 11, ly + lh * 2 - 4);
      ly += bh + 4;
    }
    // Una línea que, si no cabe, baja a un segundo renglón (y solo entonces se corta).
    const linea = (color, texto, punto, renglones = 1) => {
      if (!caben()) { quedan++; return; }
      g.font = `700 ${fs}px ${C}`;
      const max = ancho - (punto ? 14 : 0), palabras = String(texto).split(/\s+/), lineas = [];
      let actual = '';
      for (const p of palabras) { const prueba = actual ? `${actual} ${p}` : p; if (g.measureText(prueba).width <= max || !actual) actual = prueba; else { lineas.push(actual); actual = p; } }
      if (actual) lineas.push(actual);
      const usar = lineas.slice(0, Math.max(1, Math.min(renglones, Math.floor((maxY + 2 - ly) / lh))));
      if (lineas.length > usar.length) usar[usar.length - 1] = fit(g, `${usar[usar.length - 1]} ${lineas.slice(usar.length).join(' ')}`, max);
      if (punto) { g.fillStyle = punto; g.beginPath(); g.arc(x + 14, ly + lh / 2 - 1, 4, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = color;
      usar.forEach((t, k) => g.fillText(fit(g, t, max), x + (punto ? 22 : 10), ly + lh - 5 + k * (lh - 3)));
      ly += lh + (usar.length - 1) * (lh - 3);
    };
    // Orden: partidos (arriba), eventos, entrenamientos y al final las fechas de
    // pago, que también salen completas en "Fechas importantes".
    for (const e of d.events) linea(e.store ? teal : violet, e.title, e.store ? teal : violet, 2);
    for (const t of d.trainings) linea(paper, `${t.time} ${t.cats.length <= 2 ? t.cats.join(' · ') : `${t.cats.length} CATEG.`}`, teal, 2);
    for (const a of d.admin) linea(orange, a.title, orange, 2);
    if (d.empty && d.holiday) { g.fillStyle = soft; g.font = `italic 700 ${fs}px ${C}`; g.fillText(fit(g, d.holiday, ancho), x + 10, ly + lh - 5); }
    if (quedan) { g.fillStyle = soft; g.font = `700 ${fs - 2}px ${C}`; g.textAlign = 'right'; g.fillText(`+${quedan}`, x + cw - 8, cy + (story ? 34 : 28)); g.textAlign = 'left'; }
  }

  // Leyenda y fechas importantes
  let by = h - 12 - footerH - boxH;
  const leyenda = [['ENTRENAMIENTO', teal], ['PARTIDO', gold], ['EVENTO', violet], ['FECHAS DE PAGO', orange]];
  g.font = `800 16px ${C}`;
  let lx = M;
  for (const [t, c] of leyenda) { g.fillStyle = c; g.beginPath(); g.arc(lx + 6, by + 14, 6, 0, Math.PI * 2); g.fill(); g.fillStyle = soft; g.fillText(t, lx + 18, by + 20); lx += g.measureText(t).width + 46; }
  if (data.keyDates.length) {
    const ky = by + 36, kh = boxH - 40;
    round(M, ky, w - M * 2, kh, 12); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2; g.stroke();
    g.fillStyle = gold; g.font = `800 16px ${C}`; g.fillText('FECHAS IMPORTANTES', M + 18, ky + 26);
    const porCol = Math.ceil(Math.min(data.keyDates.length, 6) / 2), colW = (w - M * 2 - 36) / 2;
    data.keyDates.slice(0, 6).forEach((k, n) => {
      const cx = M + 18 + Math.floor(n / porCol) * colW, ry = ky + 52 + (n % porCol) * (story ? 28 : 24);
      g.fillStyle = paper; g.font = `800 ${story ? 19 : 17}px ${C}`; g.fillText(fit(g, k.label.toUpperCase(), colW - 130), cx, ry);
      g.fillStyle = gold; g.textAlign = 'right'; g.fillText(k.date, cx + colW - 24, ry); g.textAlign = 'left';
    });
  }

  // Pie
  g.fillStyle = 'rgba(244,241,230,.5)'; g.font = `600 15px ${C}`;
  g.fillText('HORARIOS SUJETOS A CAMBIO', M, h - 12 - 18);
  g.textAlign = 'right'; g.fillStyle = gold; g.font = `800 20px ${C}`;
  g.fillText(String(brand.name || '').toUpperCase(), w - M, h - 12 - 16);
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
