/* LOS INDICADORES DE LA VOZ TANNER (29/12/2026). Sin DOM: se prueba en Node.
 * Cada uno dice su fórmula, su denominador y su meta. "No sé", "No aplica" y lo
 * que no se contestó nunca entran al denominador, y con menos de 5 respuestas
 * no hay número (la base ya no lo manda). Las metas son internas, no benchmarks. */
export const MINIMO = 5, CORTA = 20;
const F = ['siempre', 'casi_siempre'], A = ['4', '5'];
const p = (k, t, q, buenas, dim, que, x = {}) => ({ k, t, q, buenas, dim, formula: `% que respondió ${que}`, ...x });
export const KPIS = Object.freeze([
  p('csat', 'Satisfacción general', 'CORE-28', A, 'general', 'satisfecho o muy satisfecho', { ing: 'CSAT', meta: 90 }),
  { k: 'nps', t: 'Recomendación', ing: 'NPS', q: 'CORE-30', dim: 'general', meta: 60, nps: true, formula: '% de promotores (9 y 10) menos % de detractores (0 a 6). Va de −100 a +100' },
  p('continuidad', 'Intención de continuar', 'CORE-29', ['def_si', 'prob_si'], 'general', 'definitivamente sí o probablemente sí. Es intención, no retención real', { ing: 'Tanner Retention Intent', meta: 90 }),
  p('joy', 'Emoción por entrenar', 'CORE-04', F, 'deportivo', 'siempre o casi siempre', { ing: 'Tanner Joy' }),
  p('happiness', 'Regresa feliz', 'CORE-05', A, 'deportivo', 'muy feliz o contento', { ing: 'Tanner Happiness' }),
  p('progress', 'Evolución del Tanner', 'CORE-06', A, 'deportivo', 'que mejoró mucho o un poco', { ing: 'Tanner Progress' }),
  p('entreno', 'Calidad de entrenamientos', 'CORE-08', A, 'deportivo', 'buena o excelente', { ing: 'Training Quality' }),
  p('entrenador', 'Entrenador principal', 'CORE-09', A, 'deportivo', 'buena o excelente', { ing: 'Coaching Satisfaction' }),
  p('confianza', 'Confianza en el personal', 'CORE-10', A, 'deportivo', 'mucha o total', { ing: 'Tanner Trust' }),
  p('respeto', 'Trato respetuoso', 'CORE-11', F, 'deportivo', 'siempre o casi siempre', { ing: 'Respect Indicator' }),
  p('seguridad', 'Se siente seguro', 'CORE-12', F, 'deportivo', 'siempre o casi siempre', { ing: 'Perceived Safety' }),
  p('cancha', 'Cancha', 'CORE-14', A, 'operacion', 'buena o excelente'),
  p('limpieza', 'Limpieza', 'CORE-15', A, 'operacion', 'buena o excelente'),
  p('valor', 'Lo que pagas y recibes', 'CORE-17', A, 'finanzas', 'buena o excelente', { ing: 'Value for Money' }),
  p('horario', 'Horario actual', 'CORE-18', A, 'operacion', 'satisfecho o muy satisfecho', { ing: 'Schedule Satisfaction' }),
  p('puntual', 'Empieza a tiempo', 'CORE-19', F, 'operacion', 'siempre o casi siempre', { ing: 'Schedule Compliance' }),
  p('claridad', 'Información clara', 'CORE-22', A, 'operacion', 'clara o muy clara', { ing: 'Communication Clarity' }),
  p('atencion', 'Atención del club', 'CORE-23', A, 'cercania', 'buena o excelente', { ing: 'Customer Service Satisfaction' }),
  p('escucha', 'El club escucha', 'CORE-24', F, 'cercania', 'siempre o casi siempre', { ing: 'Active Listening' }),
  p('cercania', 'Cercanía', 'CORE-25', A, 'cercania', 'cercano o muy cercano', { ing: 'Club Proximity' }),
  p('pertenencia', 'Sentido de pertenencia', 'CORE-26', A, 'cercania', 'mucho o totalmente', { ing: 'Community Belonging' }),
  p('ces', 'Fácil de gestionar', 'G-05', A, 'extra', 'fácil o muy fácil, entre quienes pidieron atención', { ing: 'CES' }),
  p('resuelto', 'Solicitudes resueltas', 'G-04', ['completa'], 'extra', 'completamente, entre quienes pidieron atención. Las que siguen en proceso se ven aparte', { ing: 'Problem Resolution' }),
  p('digital', 'Uso de TannerOS', 'J-01', ['frecuente', 'ocasional'], 'extra', 'frecuente u ocasionalmente', { ing: 'Digital Adoption' }),
  p('beneficios', 'Usó beneficios', 'K-01', ['si'], 'extra', 'que sí', { ing: 'Sponsor Benefit Adoption' })
]);
export const CONEXION = Object.freeze({ k: 'conexion', t: 'Conexión con el club', ing: 'Tanner Connection Index', meta: 90, de: ['atencion', 'escucha', 'cercania', 'pertenencia'], formula: 'Promedio simple de atención, escucha, cercanía y pertenencia. Los cuatro se enseñan siempre' });
export const kpiDe = k => KPIS.find(x => x.k === k);

export function calcula(def, preguntas = {}) {
  const x = preguntas[def.q], n = Number(x?.n) || 0;
  if (n < MINIMO) return { valor: null, n };
  const s = l => l.reduce((a, v) => a + (Number(x.dist?.[v]) || 0), 0);
  if (!def.nps) return { valor: 100 * s(def.buenas) / n, n, buenas: s(def.buenas), corta: n < CORTA };
  const pro = s(['9', '10']), pas = s(['7', '8']), det = n - pro - pas;
  return { valor: 100 * (pro - det) / n, n, pro, pas, det, corta: n < CORTA };
}
export const todos = preguntas => Object.fromEntries(KPIS.map(d => [d.k, calcula(d, preguntas)]));
export function conexion(k) {
  const l = CONEXION.de.map(x => k[x]); if (l.some(x => x?.valor == null)) return { valor: null, n: 0 };
  return { valor: l.reduce((a, x) => a + x.valor, 0) / l.length, n: Math.min(...l.map(x => x.n)), corta: l.some(x => x.corta) };
}
/* Participación (familias) y finalización (de las que empezaron). */
export function participacion(p = {}, acceso = 'personal') {
  const c = (a, b) => b > 0 ? Math.min(100, 100 * a / b) : null;
  /* Con liga abierta no se sabe qué familia contestó: se cuentan boletas. */
  const van = acceso === 'abierta' ? p.completas || 0 : p.participaron || 0;
  return { van, de: p.elegibles || 0, valor: c(van, p.elegibles || 0), termino: c(p.completas || 0, p.iniciadas || 0), ...duracion(p.duracion) };
}
/* La duración llega en tramos de 30 s: se da el límite de arriba del tramo. */
export function duracion(d = {}) {
  const l = Object.entries(d || {}).map(([s, n]) => [Number(s), Number(n)]).sort((a, b) => a[0] - b[0]), n = l.reduce((a, x) => a + x[1], 0);
  const en = q => { let va = 0; for (const [s, k] of l) { va += k; if (va >= q * n) return s + 30; } return null; };
  return { mediana: n ? en(.5) : null, p90: n ? en(.9) : null, nDuracion: n };
}
export const minutos = s => s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} min`;

const ORDENES = [['1', '2', '3', '4', '5'], ['nunca', 'casi_nunca', 'a_veces', 'casi_siempre', 'siempre'], ['def_no', 'prob_no', 'no_seguro', 'prob_si', 'def_si']];
export const PRECIOS = ['muy_barato', 'barato', 'justo', 'caro', 'muy_caro'];
/* De peor a mejor, si la pregunta es una escala con dirección. */
export function escalaDe(q) { const v = new Set((q?.opciones || []).map(o => o.v)); return ORDENES.find(o => o.every(x => v.has(x))) || null; }
export function reparto(q, r, orden = escalaDe(q)) {
  if (!orden || !r?.n) return null;
  return orden.map(v => ({ v, t: q.opciones.find(o => o.v === v)?.t.replace(/^\d · /, '') || v, n: Number(r.dist?.[v]) || 0, pct: 100 * (Number(r.dist?.[v]) || 0) / r.n }));
}
/* Lo más fuerte y lo que hay que atender, sólo con las esenciales. */
export function lectura(k) {
  const l = KPIS.filter(d => d.dim !== 'extra' && !d.nps && k[d.k]?.valor != null).map(d => ({ ...d, ...k[d.k] })).sort((a, b) => b.valor - a.valor);
  return { fuertes: l.slice(0, 3), atender: l.filter(x => x.valor < 80).slice(-3).reverse(), lista: l };
}
export function csv(cuest, preguntas) {
  const c = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; }, f = [['codigo', 'pregunta', 'opcion', 'respuestas', 'validas', 'porcentaje', 'no_aplica', 'sin_respuesta', 'nota']];
  for (const q of cuest.preguntas) { const r = preguntas[q.codigo]; if (!r) continue;
    if (!r.n) { f.push([q.codigo, q.texto, '', '', '', '', '', '', 'Menos de 5 respuestas']); continue; }
    for (const o of q.opciones) if (!(q.na || []).includes(o.v)) f.push([q.codigo, q.texto, o.t, r.dist?.[o.v] || 0, r.n, (100 * (r.dist?.[o.v] || 0) / r.n).toFixed(1), r.na, r.sin, q.nivel === 'core' ? '' : 'Adicional: no representa a todas las familias']); }
  return f.map(x => x.map(c).join(',')).join('\n');
}

/* Las vistas por área. Cada pregunta del banco vive al menos en una. */
const r = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${p}-${String(a + i).padStart(2, '0')}`);
export const AREAS = Object.freeze([
  { k: 'deportivo', t: 'Deportiva', de: [...r('CORE', 4, 13), ...r('B', 1, 4), 'C-03', 'C-04', 'F-01'] },
  { k: 'operaciones', t: 'Operaciones', de: ['CORE-14', 'CORE-15', 'CORE-18', 'CORE-19', 'CORE-20', 'CORE-22', 'CORE-23', ...r('D', 1, 4), 'E-04', 'E-05', 'F-02', 'F-06', ...r('G', 1, 9), ...r('J', 1, 3)] },
  { k: 'finanzas', t: 'Finanzas', de: ['CORE-16', 'CORE-17', ...r('E', 1, 6), 'C-01', 'C-02', 'C-05', 'K-03', 'K-04'] },
  { k: 'marketing', t: 'Marketing', de: ['CORE-03', ...r('A', 1, 3), ...r('H', 1, 3), ...r('I', 4, 8), 'I-10', 'K-01', 'K-02'] },
  { k: 'presidencia', t: 'Presidencia', de: ['CORE-01', 'CORE-10', 'CORE-21', ...r('CORE', 23, 30), ...r('F', 3, 5), ...r('I', 1, 3), 'I-09', ...r('L', 1, 3)] }
]);
/* Con qué se dibuja: la forma sale de la pregunta, no de la pantalla. */
export function formaDe(q) {
  if (q.tipo === 'nps' || q.tipo === 'colonia') return null;
  const v = q.opciones.filter(o => !(q.na || []).includes(o.v)).map(o => o.v);
  if (PRECIOS.every(x => v.includes(x))) return 'precio';
  if (escalaDe(q)) return 'escala';
  if (q.tipo === 'categoria') return 'mosaico';
  if (['CORE-20', 'F-02', 'F-05', 'F-06', 'C-02', 'C-05', 'A-01', 'L-01'].includes(q.codigo)) return 'columnas';
  return q.tipo === 'varias' || v.length > 5 ? 'barras' : 'dona';
}
/* Lo que se dice contra lo que pasa. Aquí sólo se dice dónde vive el dato real. */
export const REALES = Object.freeze([
  ['continuidad', 'Intención de continuar', 'Retención real', '/metricas/'],
  ['nps', 'Intención de recomendar', 'Referidos registrados', ''],
  ['progress', 'Evolución percibida', 'Evaluaciones deportivas', '/formacion/'],
  ['puntual', 'Puntualidad percibida', 'Registro de horarios', ''],
  ['digital', 'Uso declarado de TannerOS', 'Usuarios activos', '/metricas/'],
  ['atencion', 'Atención percibida', 'Tiempo real de respuesta', '']
]);

/* Clausura es enero a junio; Apertura, julio a diciembre. */
export function siguiente(ultima = '', hoy = new Date()) {
  const m = /(apertura|clausura)\s+(\d{4})/i.exec(ultima || '');
  if (m) return /apertura/i.test(m[1]) ? `Clausura ${+m[2] + 1}` : `Apertura ${m[2]}`;
  return `${hoy.getMonth() < 6 ? 'Clausura' : 'Apertura'} ${hoy.getFullYear()}`;
}

/* Presidencia, 30/12/2026: Clausura 2027 sale completa, con las preguntas que
 * Apertura 2026 dejó guardadas ya como voluntarias. De ahí en adelante, cada
 * edición copia a la anterior tal cual. Devuelve null si no hay nada que sumar. */
export function completa(nombre, cuestionario) {
  const n = nombre === 'Clausura 2027' ? (cuestionario?.preguntas || []).filter(q => q.nivel === 'banco').length : 0;
  return n ? { n, cuestionario: { ...cuestionario, preguntas: cuestionario.preguntas.map(q => q.nivel === 'banco' ? { ...q, nivel: 'insight' } : q) } } : null;
}
