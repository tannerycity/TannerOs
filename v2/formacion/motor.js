/* Motor de recomendación de la Metodología Tannery (MVP, determinista).
 *
 * Mismas entradas, misma salida: sin azar y sin IA. Devuelve como máximo 3
 * tareas por bloque; el Formador decide.
 *
 *   · Bloques: 60 min = Calentar, Tarea, Jugar; 90 min = Calentar, Tarea 1,
 *     Tarea 2 (escalón alto) y Jugar. Se juega todos los días.
 *   · Candidatas: tareas oficiales del banco correcto (Baby usa el Banco Baby
 *     y sus mundos, nunca los 9 Retos) y de la etapa de la categoría.
 *   · Puntos: Reto principal de la semana +3; secundario o relacionado +2;
 *     nivel que toca en la escalera de esa sesión +1; usada en las últimas
 *     semanas −1 por vez. Empate: la menos usada y luego el orden del banco.
 */

export const NIVELES = ['sin_rival', 'con_rival', 'con_decision', 'en_juego'];
export const etiquetaDe = (t, recurso) => (t.resources || []).find(r => r.code === recurso && (r.status ?? 'aprobada') === 'aprobada') || null;

export function bloquesDeSesion(minutos, esBaby = false) {
  if (esBaby) return [
    { key: 'llegada', nombre: 'Llegada activa' },
    { key: 'tarea', nombre: 'Tarea principal', principal: true },
    { key: 'jugar', nombre: 'Partiditos', juego: true }
  ];
  return Number(minutos) >= 75
    ? [{ key: 'calentar', nombre: 'Calentar' },
       { key: 'tarea1', nombre: 'Tarea 1', principal: true, escalon: 0 },
       { key: 'tarea2', nombre: 'Tarea 2', principal: true, escalon: 1 },
       { key: 'jugar', nombre: 'Jugar', juego: true }]
    : [{ key: 'calentar', nombre: 'Calentar' },
       { key: 'tarea', nombre: 'Tarea', principal: true, escalon: 0 },
       { key: 'jugar', nombre: 'Jugar', juego: true }];
}

// Qué nivel de la escalera toca: las primeras sesiones de la semana empiezan
// abajo (sin rival / con rival) y las últimas suben (con decisión / en juego).
export function nivelObjetivo(indiceSesion = 0, totalSesiones = 1, escalon = 0) {
  const total = Math.max(1, totalSesiones);
  const base = total === 1 ? 1 : Math.round((Math.min(indiceSesion, total - 1) / (total - 1)) * 2);
  return NIVELES[Math.min(3, base + escalon)];
}

export function recomienda({ tareas = [], etapa, esBaby = false, reto, secundario = null, bloque = {},
  indiceSesion = 0, totalSesiones = 1, usos = {}, limite = 3, recurso = null } = {}) {
  const banco = esBaby ? 'baby' : 'tanner';
  const candidatas = tareas.filter(t => t.bank === banco && (t.status ?? 'oficial') === 'oficial'
    && (!etapa || !(t.stages || []).length || (t.stages || []).includes(etapa)));
  const nivel = esBaby ? null : nivelObjetivo(indiceSesion, totalSesiones, bloque.escalon || 0);
  const puntos = t => {
    let p = 0;
    if (reto && t.primary === reto) p += 3;
    else if ((secundario && t.primary === secundario) || (reto && (t.related || []).includes(reto))) p += 2;
    if (nivel && t.level === nivel) p += 1;
    // PROP-FC-002 · Recursos (09/11/2026): sólo cuentan etiquetas APROBADAS por
    // Dirección (el catálogo no manda las sugeridas al Formador). Principal +2,
    // complementaria +1. El Reto sigue mandando: el recurso no trae tareas de
    // otro Reto, sólo ordena las del objetivo.
    const tag = recurso ? etiquetaDe(t, recurso) : null;
    if (tag) p += tag.relevance === 'principal' ? 2 : 1;
    p -= Number(usos[t.id] || 0);
    return p;
  };
  return candidatas
    .map(t => ({ t, p: puntos(t), u: Number(usos[t.id] || 0) }))
    .filter(x => !reto || x.t.primary === reto || x.t.primary === secundario || (x.t.related || []).includes(reto))
    .sort((a, b) => b.p - a.p || a.u - b.u || String(a.t.code).localeCompare(String(b.t.code)))
    .slice(0, limite)
    .map(x => x.t);
}

// Una sesión cuenta como LISTA con Reto u objetivo y al menos una tarea.
// (La misma regla la aplica el servidor; aquí sólo es para avisar antes.)
export function faltaParaLista({ reto, objetivo, items = [] } = {}) {
  const f = [];
  if (!reto && !String(objetivo || '').trim()) f.push('el Reto u objetivo');
  if (!items.some(i => i.taskId || String(i.text || '').trim())) f.push('al menos una tarea');
  return f;
}

// "3 sesiones · 2 listas · 1 pendiente"
export function resumenSemana(sesiones = []) {
  const total = sesiones.length, listas = sesiones.filter(s => s.plan?.status === 'ready').length;
  return { total, listas, pendientes: total - listas, completa: total > 0 && listas === total };
}

/* La Semana Tanner en 5 pasos (13/10/2026): qué paso sigue y cuánto falta.
   borr = cambios sin publicar por categoría. */
export function pasosDeSemana(cats = [], borr = {}) {
  const w = c => borr[c.categoryId] || c.week || null;
  const n = cats.length;
  const conReto = cats.filter(c => w(c)?.primary).length;
  const conConducta = cats.filter(c => String(w(c)?.behavior || '').trim()).length;
  const sinPublicar = cats.filter(c => w(c)?.primary && (borr[c.categoryId] || c.week?.status !== 'published')).length;
  const publicadas = cats.filter(c => c.week?.status === 'published' && !borr[c.categoryId]).length;
  const pasos = [
    { n: 1, titulo: 'Elige la semana', detalle: 'Con las flechas de arriba', hecho: true },
    { n: 2, titulo: 'Ponle Reto a cada categoría', detalle: `${conReto} de ${n}`, hecho: n > 0 && conReto === n },
    { n: 3, titulo: 'Di qué quieres ver en la cancha', detalle: `${conConducta} de ${n}`, hecho: n > 0 && conConducta === n },
    { n: 4, titulo: 'Revisa tu semana', detalle: sinPublicar ? `${sinPublicar} por revisar` : 'Todo revisado', hecho: n > 0 && conReto === n && !sinPublicar },
    { n: 5, titulo: 'Publica', detalle: publicadas === n && n ? 'Tus Formadores ya la ven' : `${publicadas} de ${n} publicadas`, hecho: n > 0 && publicadas === n }
  ];
  const actual = pasos.find(p => !p.hecho)?.n || 6;
  return { pasos, actual, n, conReto, sinPublicar, publicadas };
}


/* ---- Álbum de jugadas (13/10/2026) ----
   El Banco como un videojuego: cada Reto es un MUNDO con su color, la escalera
   es el NIVEL (1 Sin rival → 4 En juego) y cada tarea es una CARTA con su
   misión y su grito para los niños. */
// Paleta oficial de identificación (12/11/2026): un color por Reto y por mundo
// Baby. Solo distingue Retos; la navegación y los fondos siguen con la marca.
export const MUNDOS = {
  balon: '#00A8E8', '1v1': '#FF8A00', jugar_juntos: '#18A86B', cancha: '#7952C7', ventaja: '#E64980',
  avanzar: '#007A99', gol: '#F5C518', defender: '#374EA2', reaccionar: '#D95435'
};
export const MUNDOS_BABY = { movimiento: '#00A8E8', balon: '#FF8A00', juego: '#18A86B', convivencia: '#7952C7' };
export const colorDeMundo = (code, bank) => (bank === 'baby' ? MUNDOS_BABY[code] : MUNDOS[code]) || MUNDOS_BABY[code] || MUNDOS[code] || '#8e8e93';
/* El texto que se lee sobre un color: blanco u oscuro, el que contraste más
   (WCAG). El amarillo de Gol y los colores claros llevan texto oscuro. */
const TINTA_OSCURA = '#1A1A1A';
const luz = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, k) => a + v * [.2126, .7152, .0722][k], 0); };
export const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
export const tintaSobre = hex => /^#[0-9a-f]{6}$/i.test(hex || '') && contraste(hex, TINTA_OSCURA) > contraste(hex, '#FFFFFF') ? TINTA_OSCURA : '#FFFFFF';
/* El fondo donde va texto (banda de la carta, portada del mundo). Si el color
   del Reto no da un contraste holgado (5:1; el mínimo para texto es 4.5:1) ni
   con blanco ni con oscuro, se oscurece poco a poco hasta que el blanco lo dé.
   El color puro se queda para el ícono y los acentos (ahí basta 3:1). */
export const CONTRASTE_TEXTO = 5;
const oscurece = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('').toUpperCase();
export function fondoDeTexto(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return hex;
  if (contraste(hex, tintaSobre(hex)) >= CONTRASTE_TEXTO) return hex;
  for (let k = .04; k <= .6; k += .04) { const c = oscurece(hex, k); if (contraste(c, '#FFFFFF') >= CONTRASTE_TEXTO) return c; }
  return hex;
}
export const estiloMundo = (code, bank) => { const c = colorDeMundo(code, bank), f = fondoDeTexto(c); return `--mundo:${c};--mundo-icono:${tintaSobre(c)};--mundo-fondo:${f};--mundo-tinta:${tintaSobre(f)}`; };
export const NIVEL_NUM = { sin_rival: 1, con_rival: 2, con_decision: 3, en_juego: 4 };
export function filtraAlbum(tareas = [], { banco = 'tanner', mundo = '', nivel = 0, busca = '' } = {}) {
  const q = String(busca || '').trim().toLocaleLowerCase('es-MX').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const sinAcento = v => String(v || '').toLocaleLowerCase('es-MX').normalize('NFD').replace(/[̀-ͯ]/g, '');
  return tareas.filter(t => t.bank === banco
    && (!mundo || t.primary === mundo)
    && (!nivel || NIVEL_NUM[t.level] === Number(nivel))
    && (!q || sinAcento(`${t.name} ${t.buscamos} ${t.juega} ${(t.dile || []).join(' ')}`).includes(q)))
    .sort((a, b) => String(a.primary).localeCompare(String(b.primary)) || (NIVEL_NUM[a.level] || 0) - (NIVEL_NUM[b.level] || 0) || String(a.code).localeCompare(String(b.code)));
}

/* Los pasos del Formador: mismo lenguaje que la Semana Tanner de Dirección. */
const BLOQUES_BASE = ['calentar', 'llegada', 'jugar'];
export function pasosDelFormador(sesiones = []) {
  const n = sesiones.length;
  const conReto = sesiones.filter(s => s.week?.primary || s.plan?.challenge || s.plan?.objective).length;
  const conJugada = sesiones.filter(s => (s.plan?.items || []).some(i => !BLOQUES_BASE.includes(i.block) && (i.taskId || String(i.text || '').trim()))).length;
  const listas = sesiones.filter(s => s.plan?.status === 'ready').length;
  const pasos = [
    { n: 1, titulo: 'Mira el Reto de la semana', detalle: conReto === n ? 'Ya lo tienes' : `${conReto} de ${n}`, hecho: n > 0 && conReto === n },
    { n: 2, titulo: 'Elige tus jugadas', detalle: `${conJugada} de ${n} sesiones`, hecho: n > 0 && conJugada === n },
    { n: 3, titulo: 'Confirma cada sesión', detalle: `${listas} de ${n} listas`, hecho: n > 0 && listas === n },
    { n: 4, titulo: 'Dala en cancha', detalle: 'Modo Cancha, el día', hecho: false, info: true },
    { n: 5, titulo: 'Cierra: ¿apareció?', detalle: 'Un toque al terminar', hecho: false, info: true }
  ];
  const actual = pasos.find(p => !p.hecho && !p.info)?.n || 4;
  return { pasos, actual, n, listas };
}

/* ---- PROP-FC-002 · decisión 2 (09/11/2026) ----
   Tres tareas apropiadas CON su "por qué", y "Ver más" que respeta el
   objetivo de Dirección: primero el Reto de la semana, luego el secundario y
   los relacionados, al final los demás. Determinista: mismas entradas, misma
   salida. Si no hay 3 válidas se muestran las que hay y se dice por qué;
   nunca se inventa una tarea. Jugadores y duración filtran sólo cuando la
   ficha los trae (las fichas v1.0 no los traen: no se suponen). */
const NOMBRE_NIVEL_FC = { sin_rival: 'Sin rival', con_rival: 'Con rival', con_decision: 'Con decisión', en_juego: 'En juego' };
const cabe = (t, jugadores, minutos) =>
  (!jugadores || ((t.playersMin == null || jugadores >= t.playersMin) && (t.playersMax == null || jugadores <= t.playersMax)))
  && (!minutos || t.minutes == null || t.minutes <= minutos);

export function recomiendaConPorque(opts = {}) {
  const { tareas = [], etapa, esBaby = false, reto, secundario = null, bloque = {}, indiceSesion = 0,
    totalSesiones = 1, usos = {}, limite = 3, jugadores = null, minutos = null, nombre = c => c, nombreRecurso = c => c } = opts;
  const banco = esBaby ? 'baby' : 'tanner';
  const deEtapa = tareas.filter(t => t.bank === banco && (t.status ?? 'oficial') === 'oficial'
    && (!etapa || !(t.stages || []).length || (t.stages || []).includes(etapa)));
  const delObjetivo = deEtapa.filter(t => !reto || t.primary === reto || t.primary === secundario || (t.related || []).includes(reto));
  const caben = delObjetivo.filter(t => cabe(t, jugadores, minutos));
  const elegidas = recomienda({ ...opts, tareas: caben, limite });
  const nivel = esBaby ? null : nivelObjetivo(indiceSesion, totalSesiones, bloque.escalon || 0);
  const opciones = elegidas.map(t => {
    const porque = [];
    if (reto && t.primary === reto) porque.push(`${esBaby ? 'Mundo' : 'Reto'} de la semana: ${nombre(reto)}`);
    else if (secundario && t.primary === secundario) porque.push(`Reto secundario: ${nombre(secundario)}`);
    else if (reto && (t.related || []).includes(reto)) porque.push(`También trabaja ${nombre(reto)}`);
    const tag = opts.recurso ? etiquetaDe(t, opts.recurso) : null;
    if (tag) porque.push(`Recurso ${tag.relevance === 'principal' ? 'principal' : 'complementario'}: ${nombreRecurso(opts.recurso)}`);
    if (nivel && t.level === nivel) porque.push(`Toca ${NOMBRE_NIVEL_FC[nivel]} en esta sesión`);
    else if (t.level) porque.push(`Nivel ${NOMBRE_NIVEL_FC[t.level]}`);
    const u = Number(usos[t.id] || 0);
    porque.push(u ? `Ya la usaste ${u} ${u === 1 ? 'vez' : 'veces'} esta semana` : 'No la has usado esta semana');
    return { tarea: t, porque };
  });
  let aviso = '';
  if (opciones.length < limite) {
    const quien = reto ? `del ${esBaby ? 'Mundo' : 'Reto'} ${nombre(reto)}` : 'del banco';
    aviso = !deEtapa.length ? 'No hay tareas oficiales para esta etapa.'
      : caben.length < delObjetivo.length ? `Solo ${opciones.length} ${quien} caben con ${jugadores} jugadores o ${minutos} minutos.`
      : `El banco tiene ${opciones.length} ${opciones.length === 1 ? 'tarea' : 'tareas'} ${quien} para esta etapa.`;
    aviso += ' Usa Ver más o escribe la tuya.';
  }
  if (opts.recurso && opciones.length && !opciones.some(o => etiquetaDe(o.tarea, opts.recurso)))
    aviso = `${aviso ? aviso + ' ' : ''}Ninguna tiene aún el recurso ${nombreRecurso(opts.recurso)} aprobado por Dirección.`;
  return { opciones, aviso };
}

// "Ver más": todas las de la etapa, agrupadas por cercanía al objetivo.
export function verMas({ tareas = [], etapa, esBaby = false, reto = null, secundario = null, excluir = [], nombre = c => c } = {}) {
  const banco = esBaby ? 'baby' : 'tanner', fuera = new Set(excluir);
  const lista = tareas.filter(t => t.bank === banco && (t.status ?? 'oficial') === 'oficial' && !fuera.has(t.id)
    && (!etapa || !(t.stages || []).length || (t.stages || []).includes(etapa)))
    .sort((a, b) => (NIVEL_NUM[a.level] || 0) - (NIVEL_NUM[b.level] || 0) || String(a.code).localeCompare(String(b.code)));
  if (!reto) return lista.length ? [{ titulo: 'Todas', tareas: lista }] : [];
  const g = [
    { titulo: `Del ${esBaby ? 'Mundo' : 'Reto'} ${nombre(reto)}`, tareas: lista.filter(t => t.primary === reto) },
    { titulo: secundario ? `Secundario y relacionadas` : 'Relacionadas', tareas: lista.filter(t => t.primary !== reto && (t.primary === secundario || (t.related || []).includes(reto))) },
    { titulo: 'Otros', tareas: lista.filter(t => t.primary !== reto && t.primary !== secundario && !(t.related || []).includes(reto)) }
  ];
  return g.filter(x => x.tareas.length);
}

/* ---- PROP-FC-002 · decisión 1: Calendario ----
   La misma lista de sesiones que las Tarjetas, puesta por día (lunes a
   domingo). No es otra planeación: se pinta de los mismos datos. */
// La fecha es la LOCAL del club (una sesión a las 19:00 en León es otro día en UTC).
export const fechaLocal = (iso, tz = 'America/Mexico_City') => iso ? new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)) : '';
export function semanaEnDias(weekStart, sesiones = [], tz = 'America/Mexico_City') {
  const fechaDe = s => fechaLocal(s.startsAt, tz);
  const base = new Date(`${weekStart}T12:00:00Z`);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(base.getTime() + i * 86400000).toISOString().slice(0, 10);
    return { fecha: d, sesiones: sesiones.filter(s => fechaDe(s) === d).sort((a, b) => String(a.startsAt).localeCompare(String(b.startsAt))) };
  });
}

/* El Reto que sigue (h90, 12/11/2026). Mismo criterio que el piloto automático
   del servidor: el siguiente en el orden del catálogo; después del último,
   vuelve al primero; sin historia, el primero. `codes` ya viene en orden. */
export function siguienteReto(codes = [], ultimo = null) {
  if (!codes.length) return null;
  const i = codes.indexOf(ultimo);
  return codes[(i + 1) % codes.length];
}
/* Plan del mes: para una categoría, sus 4 semanas. Lo que ya existe se respeta
   (publicado o borrador); lo vacío se propone siguiendo la secuencia desde la
   semana anterior. semanas = [{weekStart, primary, status}] en orden. */
export function planDelMes(codes = [], semanas = []) {
  let previo = null;
  return semanas.map(w => {
    const tiene = w.primary && codes.includes(w.primary);
    const primary = tiene ? w.primary : siguienteReto(codes, previo);
    previo = primary;
    return { weekStart: w.weekStart, primary, publicada: tiene && w.status === 'published', propuesta: !tiene };
  });
}

/* ---- h117 · Formación en dos toques (09/12/2026) ----
   "Que en 2 clics la gente sepa cómo hacerlo." La app PROPONE y la persona
   CONFIRMA. Dos funciones puras, deterministas como todo el motor:
     · propuestaDeCategoria: el Reto que sigue (siguienteReto) con su conducta
       sugerida, para la categoría que aún no tiene Semana.
     · armaSemana: cada sesión sin confirmar del Formador con sus jugadas
       recomendadas (la opción 1 de recomienda, bloque por bloque). Lo que el
       Formador ya eligió se respeta. Es la misma propuesta que deja el piloto
       automático del servidor si nadie confirma a tiempo. */
export function propuestaDeCategoria({ codes = [], previo = null, conducta = () => '' } = {}) {
  const primary = siguienteReto(codes, previo);
  return primary ? { primary, secondary: '', behavior: conducta(primary) || '', propuesta: true } : null;
}

const BASE_BLOQUE = (b, esBaby) => b.juego ? (esBaby ? 'Partiditos 1v1, 2v2 o 3v3' : 'Juego libre') : (esBaby ? 'Llegada activa con balón' : 'Calentamiento con balón');
export function armaSemana({ sesiones = [], tareas = [] } = {}) {
  const orden = [...sesiones].sort((a, b) => String(a.startsAt).localeCompare(String(b.startsAt)));
  // Lo ya puesto en la semana baja en la recomendación (como "usos").
  const usos = {};
  orden.forEach(s => (s.plan?.items || []).forEach(i => { if (i.taskId) usos[i.taskId] = (usos[i.taskId] || 0) + 1; }));
  const out = {};
  for (const s of orden) {
    if (s.plan?.status === 'ready') continue;
    const esBaby = String(s.stage || '').startsWith('baby');
    const minutos = (new Date(s.endsAt) - new Date(s.startsAt)) / 60000;
    const bloques = bloquesDeSesion(minutos, esBaby);
    const deCat = orden.filter(x => x.categoryId === s.categoryId);
    const indice = deCat.findIndex(x => x.sessionId === s.sessionId), total = deCat.length;
    const reto = s.week?.primary || s.plan?.challenge || '';
    const objetivo = s.plan?.objective || '';
    const previos = s.plan?.items || [];
    const items = bloques.map((b, i) => {
      const p = previos.find(x => x.block === b.key) || null;
      if (p && (p.taskId || String(p.text || '').trim())) return { block: b.key, taskId: p.taskId || '', text: p.taskId ? '' : p.text, difficulty: p.difficulty || 'base', space: p.space || 'completo', principal: !!b.principal, propuesta: false };
      if (!b.principal) return { block: b.key, taskId: '', text: BASE_BLOQUE(b, esBaby), difficulty: 'base', space: 'completo', principal: false, propuesta: true };
      const t = (reto || objetivo) ? recomienda({ tareas, etapa: s.stage, esBaby, reto, secundario: s.week?.secondary, bloque: b, indiceSesion: indice, totalSesiones: total, usos, limite: 1 })[0] : null;
      if (t) usos[t.id] = (usos[t.id] || 0) + 1;
      return { block: b.key, taskId: t?.id || '', text: '', difficulty: 'base', space: 'completo', principal: true, propuesta: !!t };
    });
    const principales = items.filter(x => x.principal && (x.taskId || x.text));
    const falta = faltaParaLista({ reto, objetivo, items: principales });
    out[s.sessionId] = { reto, objetivo, items, falta, lista: !falta.length };
  }
  return out;
}

/* El tiempo que queda, dicho como en un juego: "Faltan 2 días", "Faltan 5 h",
   "¡Faltan 40 min!" o "Ya pasó". urgente = menos de 24 h. */
export function cuentaRegresiva(limiteIso, ahora = Date.now()) {
  const ms = new Date(limiteIso) - ahora;
  if (!(ms > 0)) return { texto: 'Ya pasó el límite', urgente: true, vencido: true };
  const h = ms / 3600000;
  if (h >= 48) return { texto: `Faltan ${Math.floor(h / 24)} días`, urgente: false, vencido: false };
  if (h >= 24) return { texto: 'Falta 1 día', urgente: false, vencido: false };
  if (h >= 1) return { texto: `¡Faltan ${Math.floor(h)} h!`, urgente: true, vencido: false };
  return { texto: `¡Faltan ${Math.max(1, Math.floor(ms / 60000))} min!`, urgente: true, vencido: false };
}

/* ---- h118 · El ciclo de 12 semanas (09/12/2026) ----
   Presidencia: "los nueve Retos en 12 semanas; no repetir más de 2 semanas
   seguidas el mismo Reto, y 3 veces máximo en las 12". Para Baby, igual con
   sus 4 mundos (3 veces cada uno llena las 12).
   El ciclo cuenta SEMANAS CON RETO de la categoría, no semanas de calendario:
   las vacaciones no se comen el ciclo. Semanas 1–12 con Reto son el ciclo 1,
   13–24 el ciclo 2, etc. El servidor tiene la misma regla
   (private.formation_reto_motivo) y no deja guardar lo que la rompe.
   semanas = [{ weekStart, primary }] de la categoría (sin la semana que se
   revisa, o con ella: se ignora). */
export const CICLO = { semanas: 12, maxVeces: 3, maxSeguidas: 2 };
export function cicloDe(semanas = [], weekStart) {
  const otras = semanas.filter(w => w?.primary && w.weekStart !== weekStart).sort((a, b) => String(a.weekStart).localeCompare(String(b.weekStart)));
  const pos = otras.filter(w => w.weekStart < weekStart).length;
  const lista = [...otras.slice(0, pos), { weekStart, primary: null, yo: true }, ...otras.slice(pos)];
  const k = Math.floor(pos / CICLO.semanas);
  const bloque = lista.slice(k * CICLO.semanas, (k + 1) * CICLO.semanas);
  return { pos, numero: k + 1, semana: pos - k * CICLO.semanas + 1, miembros: bloque.filter(w => !w.yo), lista };
}
// '' si se puede; si no, por qué no (en palabras de cancha).
export function revisaReto(codes = [], semanas = [], weekStart, code) {
  if (!code || codes.length < 2) return '';
  const { pos, miembros, lista } = cicloDe(semanas, weekStart);
  // Con menos Retos activos, el tope sube lo justo para llenar las 12 (nunca se traba).
  const maxV = Math.max(CICLO.maxVeces, Math.ceil(CICLO.semanas / codes.length));
  const veces = miembros.filter(w => w.primary === code).length;
  if (veces >= maxV) return `Ya va ${veces} veces en este ciclo de ${CICLO.semanas} semanas`;
  let seguidas = 1;
  for (let i = pos - 1; i >= 0 && lista[i].primary === code; i--) seguidas++;
  for (let i = pos + 1; i < lista.length && lista[i].primary === code; i++) seguidas++;
  if (seguidas > CICLO.maxSeguidas) return `Serían ${seguidas} semanas seguidas (máximo ${CICLO.maxSeguidas})`;
  const vistos = new Set([...miembros.map(w => w.primary), code]);
  const faltan = codes.filter(c => !vistos.has(c)).length, quedan = CICLO.semanas - miembros.length - 1;
  if (faltan > quedan) return `Faltan ${faltan} por ver y sólo quedan ${quedan} semanas del ciclo`;
  return '';
}
/* El Reto que sigue, cumpliendo el ciclo. Con repetir (la mayoría cerró
   "Todavía no" la semana pasada) se propone el mismo, si el ciclo lo deja.
   Si no, el siguiente en orden que todavía no se vio en el ciclo; si ya se
   vieron todos, el siguiente que la regla permita. */
export function sugiereReto(codes = [], semanas = [], weekStart, { repetir = false } = {}) {
  if (!codes.length) return null;
  const { miembros, lista, pos } = cicloDe(semanas, weekStart);
  const previo = pos > 0 ? lista[pos - 1].primary : null;
  if (repetir && previo && codes.includes(previo) && !revisaReto(codes, semanas, weekStart, previo)) return previo;
  const i = codes.indexOf(previo);
  const orden = codes.map((_, k) => codes[(i + 1 + k) % codes.length]);
  const vistos = new Set(miembros.map(w => w.primary));
  return orden.find(c => !vistos.has(c) && !revisaReto(codes, semanas, weekStart, c))
    || orden.find(c => !revisaReto(codes, semanas, weekStart, c)) || null;
}
