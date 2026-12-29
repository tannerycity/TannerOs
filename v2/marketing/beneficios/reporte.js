/* REPORTE MENSUAL PARA EL DUEÑO DE LA MARCA (28/12/2026).
 *
 * Presidencia: "descargar el reporte mensual... un reporte de marketing que le
 * sirva para tener más clientes". Sale de los usos de la Tarjeta Familia y lleva
 * sólo totales: ni nombres, ni folios, ni teléfonos de las familias.
 *   1. Los números del mes, contra el mes anterior.
 *   2. Por sucursal, y qué día y a qué hora llegan.
 *   3. Cuántas familias faltan, qué hacer con eso y qué medir de su lado.
 * Nada se estima: si hay pocos datos, esa parte no sale. datosDelMes() no dibuja
 * (se prueba con node); mensualPdf() arma el PDF con jsPDF.
 */
const C = { marca: [11, 61, 74], oro: [198, 172, 92], tinta: [11, 20, 24], gris: [92, 105, 110], suave: [244, 246, 245], linea: [223, 229, 228], blanco: [255, 255, 255], claro: [220, 232, 234] };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const HORAS = ['Mañana', 'Tarde', 'Noche'];
const POCOS = 10; // Con menos usos, un día o una hora "fuerte" es casualidad.
const enMx = v => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date(v)).map(x => [x.type, x.value])); return { mes: `${p.year}-${p.month}`, hora: Number(p.hour), dia: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) }; };
export const nombreDeMes = m => { const [a, n] = m.split('-').map(Number); return `${MESES[n - 1]} de ${a}`; };
const anterior = m => { const [a, n] = m.split('-').map(Number); return n === 1 ? `${a - 1}-12` : `${a}-${String(n - 1).padStart(2, '0')}`; };
const son = (n, u, m) => `${n} ${n === 1 ? u : m}`;
const deMarca = (d, id) => d.uses.filter(u => u.sponsorId === id && !u.voidedAt).map(u => ({ ...u, ...enMx(u.at) }));
export const mesesConUsos = (d, id) => [...new Set(deMarca(d, id).map(u => u.mes))].sort().reverse();

export function datosDelMes({ d, marca, mes, hoy, enApp = [] }) {
  const todos = deMarca(d, marca.id), l = todos.filter(u => u.mes === mes), previo = todos.filter(u => u.mes === anterior(mes));
  // Mamá y papá del mismo jugador son una familia.
  const casa = new Map(d.cards.map(c => [c.id, [...(c.family || [c.id])].sort()[0]])), familias = x => new Set(x.map(u => casa.get(u.cardId) || u.cardId)).size;
  const cuenta = (x, f) => { const m = new Map(); x.forEach(u => { const k = f(u); if (k) m.set(k, (m.get(k) || 0) + 1); }); return m; };
  const nombre = u => (marca.branches || []).find(b => b.id === u.branchId)?.name || u.branch || '';
  const porSuc = cuenta(l, nombre), nuevosSuc = cuenta(l.filter(u => u.isNew), nombre), sucs = [...new Set([...(marca.branches || []).map(b => b.name), ...porSuc.keys()])];
  const vigentes = d.cards.filter(c => c.valid), casas = new Set(vigentes.map(c => casa.get(c.id))), yaFueron = new Set(todos.map(u => casa.get(u.cardId)));
  const app = enApp.find(m => m.mes === mes), nuevos = l.filter(u => u.isNew === true).length, sinMarcar = l.filter(u => u.isNew === null || u.isNew === undefined).length;
  const r = { marca: marca.name, contacto: (n => n && n === n.toUpperCase() ? n[0] + n.slice(1).toLowerCase() : n)(String(marca.contact || '').trim().split(/\s+/)[0] || ''), mes: nombreDeMes(mes), corte: hoy.slice(0, 7) === mes ? `Corte al ${Number(hoy.slice(8, 10))} de ${nombreDeMes(mes)}` : 'Mes completo',
    usos: l.length, familias: familias(l), nuevos, yaVenian: l.filter(u => u.isNew === false).length, sinMarcar,
    antes: previo.length ? { mes: nombreDeMes(anterior(mes)), usos: previo.length, familias: familias(previo), nuevos: previo.filter(u => u.isNew).length } : null,
    sucursales: sucs.map(n => ({ nombre: n, usos: porSuc.get(n) || 0, nuevos: nuevosSuc.get(n) || 0 })).sort((a, b) => b.usos - a.usos), sinSucursal: l.filter(u => !nombre(u)).length,
    dias: DIAS.map((n, i) => ({ nombre: n, usos: l.filter(u => u.dia === i).length })), horas: HORAS.map((n, i) => ({ nombre: n, usos: l.filter(u => (u.hora < 12 ? 0 : u.hora < 18 ? 1 : 2) === i).length })),
    gente: [...cuenta(l, u => u.attendedBy)].map(([n, usos]) => ({ nombre: n, usos })).sort((a, b) => b.usos - a.usos).slice(0, 6),
    beneficios: [...cuenta(l, u => u.benefit)].map(([n, usos]) => ({ nombre: n, usos })).sort((a, b) => b.usos - a.usos),
    alcance: casas.size, faltan: [...casas].filter(c => !yaFueron.has(c)).length, vistas: Number(app?.vistas) || 0, toques: Number(app?.toques) || 0 };
  const con = r.sucursales.filter(s => s.usos), sin = r.sucursales.filter(s => !s.usos), mejor = a => a.reduce((x, y) => y.usos > x.usos ? y : x), solo = a => a.filter(x => x.usos === mejor(a).usos).length === 1;
  r.ideas = [
    r.nuevos && { t: `Haz que ${r.nuevos === 1 ? 'tu cliente nuevo regrese' : `tus ${r.nuevos} clientes nuevos regresen`}`, p: 'Ya te conocen. Antes de que se vayan, déjales agendada su siguiente visita o dales una promoción con fecha límite.' },
    r.faltan && { t: `${r.faltan === 1 ? 'Falta 1 familia' : `Faltan ${r.faltan} familias`} por conocerte`, p: 'Todavía no usan tu beneficio. Dinos qué días tienes más espacio y las invitamos a ir esos días.' },
    con.length && sin.length && { t: `${son(sin.length, 'sucursal', 'sucursales')} sin visitas este mes`, p: `${con[0].nombre} es la que más recibió. Dinos cuál quieres llenar y la recomendamos a las familias.` },
    r.usos >= POCOS && solo(r.dias) && { t: `El ${mejor(r.dias).nombre.toLowerCase()} es tu día fuerte`, p: `Llegaron ${mejor(r.dias).usos} de ${r.usos}. Ten ese día a alguien listo para ofrecer tu siguiente servicio.` },
    r.sinMarcar && { t: 'Marquen siempre si es cliente nuevo', p: `En ${son(r.sinMarcar, 'visita no se marcó', 'visitas no se marcó')}. Es un toque al terminar, y así sabes cuántos clientes ganaste.` },
  ].filter(Boolean).slice(0, 4);
  return r;
}
export const nombreDelMensual = (marca, mes) => `Reporte-${String(marca || 'marca').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}-${mes}.pdf`;

export async function mensualPdf({ r, club, sello = null, jsPDF = null }) {
  const Doc = jsPDF || (await import('/vendor/jspdf.mjs')).jsPDF, doc = new Doc({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 44, A = W - 2 * M; let y = 0;
  const letra = (t, c, negra = false) => { doc.setFont('helvetica', negra ? 'bold' : 'normal'); doc.setFontSize(t); doc.setTextColor(...c); };
  const corta = (t, ancho) => { let s = String(t); if (doc.getTextWidth(s) <= ancho) return s; while (s.length > 1 && doc.getTextWidth(`${s}...`) > ancho) s = s.slice(0, -1); return `${s.trim()}...`; };
  const cabe = alto => { if (y + alto > H - 48) { doc.addPage(); y = 56; } };
  const titulo = (t, sub, alto = 60) => { cabe(alto + 44); letra(17, C.tinta, true); doc.text(t, M, y); if (sub) { letra(10.5, C.gris); doc.text(doc.splitTextToSize(sub, A)[0], M, y + 17); } y += sub ? 38 : 24; };
  const caja = (x, yy, w, h, c = C.suave) => { doc.setFillColor(...c); doc.roundedRect(x, yy, w, h, 12, 12, 'F'); };

  /* Portada corta: se entiende sin pasar de aquí */
  doc.setFillColor(...C.marca); doc.rect(0, 0, W, 188, 'F'); doc.setFillColor(...C.oro); doc.rect(0, 188, W, 5, 'F');
  if (sello?.data) { try { const k = Math.min(74 / sello.w, 74 / sello.h); doc.addImage(sello.data, 'PNG', W - M - sello.w * k, 40, sello.w * k, sello.h * k); } catch { /* sin escudo */ } }
  letra(11, C.oro, true); doc.text(String(club || ''), M, 52);
  let t = 36; letra(t, C.blanco, true); while (t > 20 && doc.getTextWidth(r.marca) > A - 96) letra(t -= 2, C.blanco, true);
  doc.text(corta(r.marca, A - 96), M, 98);
  letra(15, C.blanco); doc.text(`Reporte de ${r.mes}`, M, 128); letra(11, C.claro); doc.text(r.corte, M, 150);

  y = 216; const cw = (A - 24) / 3, contra = (n, k) => { if (!r.antes) return ''; const x = n - r.antes[k]; return x ? `${x > 0 ? '+' : '-'}${Math.abs(x)} contra ${r.antes.mes.split(' ')[0]}` : `Igual que ${r.antes.mes.split(' ')[0]}`; };
  [[r.nuevos, r.nuevos === 1 ? 'cliente nuevo' : 'clientes nuevos', contra(r.nuevos, 'nuevos')], [r.familias, r.familias === 1 ? 'familia te visitó' : 'familias te visitaron', contra(r.familias, 'familias')], [r.usos, r.usos === 1 ? 'beneficio entregado' : 'beneficios entregados', contra(r.usos, 'usos')]].forEach(([n, l, c], i) => {
    const x = M + i * (cw + 12); caja(x, y, cw, 96, i ? C.suave : C.oro); letra(36, C.tinta, true); doc.text(String(n), x + 16, y + 42); letra(11.5, C.tinta, true); doc.text(l, x + 16, y + 62); if (c) { letra(10, i ? C.gris : C.tinta); doc.text(c, x + 16, y + 80); }
  });
  y += 126;
  const marcadas = r.nuevos + r.yaVenian; letra(12, C.tinta);
  const frase = `${r.contacto ? `${r.contacto}, ` : ''}${marcadas >= POCOS ? `${r.contacto ? 'de' : 'De'} cada 10 visitas, ${Math.round(r.nuevos / marcadas * 10)} fueron de personas que no te conocían.` : r.nuevos ? `${r.contacto ? 'este' : 'Este'} mes ${r.nuevos === 1 ? 'llegó una persona que no te conocía' : `llegaron ${r.nuevos} personas que no te conocían`}.` : `${r.contacto ? 'estas' : 'Estas'} son las familias que te visitaron con la tarjeta del club.`}`;
  doc.text(doc.splitTextToSize(frase, A), M, y); y += 34;

  const barras = (l, total) => { const max = Math.max(1, ...l.map(x => x.usos)), izq = 150, ancho = A - izq - 122;
    l.forEach(x => { cabe(24); letra(11, C.tinta, x.usos > 0); doc.text(corta(x.nombre, izq - 12), M, y + 10); doc.setFillColor(...C.linea); doc.rect(M + izq, y + 13, ancho, .6, 'F'); if (x.usos) { doc.setFillColor(...C.marca); doc.roundedRect(M + izq, y, Math.max(6, ancho * x.usos / max), 13, 3, 3, 'F'); }
      letra(10.5, x.usos ? C.tinta : C.gris); doc.text(total ? total(x) : String(x.usos), W - M, y + 10, { align: 'right' }); y += 23; }); y += 20; };
  if (r.sucursales.length) {
    titulo('Por sucursal', r.sinSucursal ? `En ${son(r.sinSucursal, 'visita', 'visitas')} no se anotó la sucursal.` : 'Dónde te visitaron las familias');
    const con = r.sucursales.filter(x => x.usos), sin = r.sucursales.filter(x => !x.usos).map(x => x.nombre);
    if (con.length) barras(con, x => `${son(x.usos, 'visita', 'visitas')}${x.nuevos ? `, ${son(x.nuevos, 'nuevo', 'nuevos')}` : ''}`);
    if (sin.length && con.length) { y -= 8; letra(10.5, C.gris); const l = doc.splitTextToSize(`Todavía sin visitas este mes: ${sin.join(', ')}.`, A); cabe(l.length * 14); doc.text(l, M, y); y += l.length * 14 + 22; }
  }
  if (r.beneficios.length > 1) { titulo('Qué usaron más'); barras(r.beneficios); }
  if (r.usos >= POCOS) {
    titulo('Cuándo llegan', 'Úsalo para organizar a tu equipo y tus promociones', 130); const max = Math.max(...r.dias.map(x => x.usos)), w = A / 7;
    r.dias.forEach((x, i) => { const h = 84 * x.usos / max, cx = M + i * w + w / 2; if (h) { doc.setFillColor(...C.marca); doc.roundedRect(cx - 20, y + 98 - h, 40, h, 4, 4, 'F'); } letra(11, x.usos ? C.tinta : C.gris, true); doc.text(String(x.usos), cx, y + 92 - h, { align: 'center' }); letra(10, C.gris); doc.text(x.nombre, cx, y + 114, { align: 'center' }); });
    doc.setFillColor(...C.linea); doc.rect(M, y + 98, A, .8, 'F'); y += 134; letra(11, C.tinta); doc.text(r.horas.map((x, i) => `${x.nombre} (${['antes de 12', '12 a 6', 'después de 6'][i]}): ${x.usos}`).join('   ·   '), M, y); y += 38;
  }
  if (r.gente.length) { titulo('Quién los atendió', 'Para reconocer a tu equipo'); barras(r.gente); }

  titulo('Tu alcance en el club', '', 70); const k = [[r.alcance, r.alcance === 1 ? 'familia puede usarlo' : 'familias pueden usarlo'], [r.faltan, r.faltan === 1 ? 'todavía no va' : 'todavía no van'], ...(r.vistas ? [[r.vistas, 'veces se vio tu logo']] : [])], kw = (A - 12 * (k.length - 1)) / k.length;
  k.forEach(([n, l], i) => { const x = M + i * (kw + 12); caja(x, y, kw, 66); letra(24, C.tinta, true); doc.text(n.toLocaleString('es-MX'), x + 16, y + 32); letra(10.5, C.gris); doc.text(l, x + 16, y + 50); }); y += 94;

  if (r.ideas.length) {
    titulo('Para tener más clientes', 'Lo que haríamos el próximo mes');
    r.ideas.forEach((x, i) => { letra(11, C.gris); const l = doc.splitTextToSize(x.p, A - 44); const h = 30 + l.length * 14; cabe(h); doc.setFillColor(...C.oro); doc.circle(M + 12, y + 4, 12, 'F'); letra(12, C.tinta, true); doc.text(String(i + 1), M + 12, y + 8, { align: 'center' }); letra(12.5, C.tinta, true); doc.text(corta(x.t, A - 44), M + 36, y + 8); letra(11, C.gris); doc.text(l, M + 36, y + 24); y += h + 2; }); y += 8;
  }
  /* Lo que sólo él sabe: con esto se mide cuánto le dejó. */
  if (r.nuevos) {
    cabe(132); caja(M, y, A, 112); letra(14, C.tinta, true); doc.text('Ayúdanos a medir cuánto te dejó', M + 18, y + 26); letra(11, C.gris); doc.text(`Llena esto con tus datos y lo sumamos al siguiente reporte.`, M + 18, y + 43);
    (r.nuevos === 1 ? ['¿Regresó tu cliente nuevo?', '¿Cuánto compró en total?'] : [`De tus ${r.nuevos} clientes nuevos, ¿cuántos regresaron?`, '¿Cuánto compraron en total?']).forEach((q, i) => { const yy = y + 70 + i * 24; letra(11.5, C.tinta); doc.text(q, M + 18, yy); doc.setFillColor(...C.gris); doc.rect(W - M - 158, yy + 2, 140, .8, 'F'); }); y += 126;
  }
  cabe(58); caja(M, y, A, 58, C.marca); letra(14, C.blanco, true); doc.text(corta(`Gracias por apoyar a nuestras familias, ${r.marca}.`, A - 40), M + 20, y + 35);

  const n = doc.internal.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); letra(8.5, C.gris); doc.text('Datos de la Tarjeta Familia, registrados por tu equipo al escanear. Sin datos personales de las familias.', M, H - 22); doc.text(`${i} de ${n}`, W - M, H - 22, { align: 'right' }); }
  return doc;
}
