import { SITIO } from '../config-supabase.js';
/* Lo de la visoría que no toca la pantalla (29/10/2026): edades, conteos y
 * filtros. Sin DOM: se prueba con node. */
export const LIGA_PUBLICA = `${SITIO}/visoria`;

export function edad(fecha, hoy = new Date()) {
  if (!fecha) return null;
  const n = new Date(`${String(fecha).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(n.getTime())) return null;
  let a = hoy.getFullYear() - n.getFullYear();
  if (hoy < new Date(hoy.getFullYear(), n.getMonth(), n.getDate())) a--;
  return a;
}
export const anioDe = fecha => (fecha ? Number(String(fecha).slice(0, 4)) || null : null);

const normaliza = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/* Todos, los que llegaron o los que faltan; y lo que se escribe en el buscador. */
export function filtra(items = [], { ver = 'todos', busca = '' } = {}) {
  const q = normaliza(busca).trim();
  const pasa = x => ver === 'llegaron' ? !!x.arrivedAt : ver === 'faltan' ? !x.arrivedAt
    : ver === 'sinfirma' ? !x.signed : ver === 'sinevaluar' ? (!!x.arrivedAt && !x.evaluations) : true;
  return items.filter(x => pasa(x)
    && (!q || normaliza([x.firstName, x.lastName, x.folio, x.school, x.category].join(' ')).includes(q)));
}

/* Cuántos por año de nacimiento, de mayor a menor: "2014 · 6". */
export function porAnio(items = []) {
  const m = new Map();
  items.forEach(x => { const a = anioDe(x.birthDate); if (a) m.set(a, (m.get(a) || 0) + 1); });
  return [...m.entries()].sort((a, b) => b[0] - a[0]).map(([anio, n]) => ({ anio, n }));
}

/* De dónde llegaron: Instagram, WhatsApp, Recomendación… */
export function porCanal(items = []) {
  const m = new Map();
  items.forEach(x => { const c = x.channel || 'Sin dato'; m.set(c, (m.get(c) || 0) + 1); });
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([canal, n]) => ({ canal, n }));
}

export const PIERNA = { right: 'Derecha', left: 'Izquierda', both: 'Las dos' };
export const DECISIONES = [
  { k: 'invite', t: 'Invitar a prueba', verdict: 'Invitar a prueba', interest: 'alto' },
  { k: 'follow', t: 'Volver a observar', verdict: 'Volver a observar', interest: 'medio' },
  { k: 'reject', t: 'No por ahora', verdict: 'No continuar', interest: 'bajo' }];

/* Cada visoría con su liga (h137, 21/12/2026): /visoria?c=<slug>. La corta
 * /visoria abre la más reciente que esté abierta. */
export const ligaDe = (c = {}) => (c.slug ? `${LIGA_PUBLICA}?c=${encodeURIComponent(c.slug)}` : LIGA_PUBLICA);

export function textoParaCompartir(c = {}) {
  return `${c.title || 'Visoría'}${c.datesLabel ? ` · ${c.datesLabel}` : ''}. Sin costo y con cupo limitado. Inscribe a tu hijo aquí: ${ligaDe(c)}`;
}

/* Al terminar la visoría, qué sigue con cada niño (h137). */
export const DECIDE = {
  fichar: { t: 'Fichar', largo: 'Ya es Tanner', tono: 'ok' },
  prueba: { t: 'Prueba', largo: 'Invitado a prueba', tono: 'aviso' },
  proxima: { t: 'Próxima', largo: 'Para la próxima visoría', tono: 'neutro' },
  no_continua: { t: 'No sigue', largo: 'No continúa', tono: 'falta' }
};
export function resumenDecisiones(items = []) {
  const r = { total: items.length, decididos: 0, fichar: 0, prueba: 0, proxima: 0, no_continua: 0, sinDecidirLlegaron: 0, sinDecidirFaltaron: 0 };
  items.forEach(x => {
    const k = x.tanner ? 'fichar' : x.decision?.k;
    if (k && r[k] !== undefined) { r[k]++; r.decididos++; }
    else if (x.arrivedAt) r.sinDecidirLlegaron++; else r.sinDecidirFaltaron++;
  });
  return r;
}

/* ---------- Control de acceso (h54) ----------
 * La puerta: sólo pasa AUTORIZADO. El estado lo calcula el servidor; aquí
 * sólo se nombra y se cuenta. */
/* Idioma de club, no de sistema (21/11/2026, Presidencia: "háblame como si
 * fuera un equipo de fútbol... si yo no lo entiendo, imagínate los demás"). */
export const ACCESO = {
  AUTORIZADO: { t: 'Puede jugar', tono: 'ok' },
  PENDIENTE: { t: 'Le falta un paso', tono: 'aviso' },
  REVISION_MEDICA: { t: 'Checar su salud', tono: 'aviso' },
  SIN_CONSENTIMIENTO: { t: 'Falta firma de papás', tono: 'falta' },
  NO_APTO: { t: 'Hoy no juega', tono: 'falta' },
  NO_AUTORIZADO: { t: 'No puede jugar', tono: 'falta' }
};
/* El servidor explica en idioma de sistema; aquí se dice como en la cancha.
 * Lo que no esté en la lista se muestra tal cual. */
const MOTIVOS = {
  'Falta firmar el consentimiento.': 'Sus papás todavía no firman.',
  'Cambió el evento: necesita firmar la versión vigente.': 'Cambiamos datos de la visoría: sus papás tienen que volver a firmar.',
  'Alerta operativa.': 'Lo apartaron: hoy no juega.',
  'Revisión médica: no apto para este evento.': 'Por su salud, hoy no puede jugar.',
  'Revisión médica pendiente.': 'Hay que revisar su ficha de salud antes de jugar.',
  'Revisar facultades de quien firmó.': 'Hay que confirmar que quien firmó sí puede firmar por él.',
  'Falta generar el expediente.': 'Falta guardar su hoja firmada.',
  'Verificar la identidad de quien firmó.': 'Hay que confirmar que firmó su papá o su mamá.',
  'Consentimiento no válido.': 'Esa firma no sirve: que sus papás firmen otra vez.'
};
export const motivo = t => (t ? MOTIVOS[String(t).trim()] || t : '');
export const ORDEN_ACCESO = ['NO_APTO', 'SIN_CONSENTIMIENTO', 'REVISION_MEDICA', 'PENDIENTE', 'NO_AUTORIZADO', 'AUTORIZADO'];
export const estadoDe = x => x?.access?.status || 'SIN_CONSENTIMIENTO';

export function resumenAcceso(items = []) {
  const r = Object.fromEntries(ORDEN_ACCESO.map(k => [k, 0]));
  items.forEach(x => { const k = estadoDe(x); r[k] = (r[k] || 0) + 1; });
  return r;
}
export function ordenaPorAcceso(items = []) {
  return [...items].sort((a, b) => ORDEN_ACCESO.indexOf(estadoDe(a)) - ORDEN_ACCESO.indexOf(estadoDe(b))
    || `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, 'es'));
}

export const PARENTESCO = { madre: 'Mamá', padre: 'Papá', tutor_legal: 'Tutor legal', otro: 'Otro', sin_dato: 'Sin dato' };
export const VERIFICACION = { whatsapp_club: 'Por WhatsApp', presencial_identificacion: 'En persona, con INE' };

/* Lo que Presidencia llena antes de abrir la firma (docs/visorias/01 y 02).
 * Ningún dato legal se inventa: si está vacío, la firma no abre. */
export const CAMPOS_LEGALES = [
  { k: 'organizador_legal', t: 'Organizador jurídico (razón social completa)', ayuda: 'No sólo el nombre comercial.' },
  { k: 'organizador_domicilio', t: 'Domicilio del organizador' },
  { k: 'responsable_conjunto', t: 'Responsable conjunto de los datos', ayuda: 'Si no hay, escribe "No hay responsable conjunto."' },
  { k: 'fecha_horario', t: 'Fecha y horario (inicio y fin)' },
  { k: 'coordinador', t: 'Coordinador responsable y contacto oficial' },
  { k: 'coordinador_emergencias', t: 'Coordinador de emergencias' },
  { k: 'protocolo_emergencia', t: 'Protocolo de emergencia', ayuda: 'Dirección exacta, acceso de ambulancia, 911, hospital de referencia, quién llama y quién acompaña.', largo: true },
  { k: 'privacidad_correo', t: 'Correo de privacidad' },
  { k: 'privacidad_contacto', t: 'Otro medio de contacto' },
  { k: 'arco_medio', t: 'Dónde se piden los derechos ARCO' },
  { k: 'arco_procedimiento', t: 'Procedimiento ARCO (plazos y requisitos)', largo: true },
  { k: 'medios_oficiales', t: 'Medios oficiales donde se publican fotos', ayuda: 'Ej. Instagram @..., Facebook ..., página web.' },
  { k: 'encargados_tecnologicos', t: 'Proveedores tecnológicos que procesan datos', largo: true },
  { k: 'analitica', t: 'Cookies y analítica de la página de visoría', largo: true },
  { k: 'conservacion', t: 'Tabla de conservación aprobada', largo: true },
  { k: 'url_aviso', t: 'Dónde se publican los cambios al aviso' },
  { k: 'grabacion_evaluacion', t: 'Grabación para evaluación (si hay)', ayuda: 'Vacío = no se graba para evaluar.', opcional: true },
  { k: 'evaluador_nombre', t: 'Club evaluador externo (si hay)', ayuda: 'Vacío = no participa ninguno.', opcional: true },
  { k: 'evaluador_contacto', t: 'Contacto del evaluador', opcional: true },
  { k: 'evaluador_datos', t: 'Datos deportivos que recibiría', opcional: true },
  { k: 'evaluador_finalidad', t: 'Para qué los usaría', opcional: true }
];
export const SEGURO = {
  sin_verificar: 'Sin verificar (la firma no abre)',
  sin_seguro_verificado: 'Verificado: el organizador NO da seguro',
  con_seguro_verificado: 'Verificado: SÍ hay seguro (describirlo)'
};
export const APROBACIONES = [
  { k: 'legal', t: 'Legal', ayuda: 'Abogado de Guanajuato revisó consentimiento, aviso, responsable, imagen y transferencias.' },
  { k: 'operativa', t: 'Operativa', ayuda: 'Seguro verificado, cancha inspeccionada, botiquín, personal capacitado, emergencias, entrega y recogida.' },
  { k: 'seguridad', t: 'Seguridad', ayuda: 'Roles revisados, archivos privados, bitácora, conservación y copias.' }
];

/* "campo:organizador_legal" -> "Falta: Organizador jurídico..." */
export function faltante(codigo = '') {
  const [tipo, k] = String(codigo).split(':');
  if (tipo === 'campo') {
    const c = CAMPOS_LEGALES.find(x => x.k === k);
    if (c) return `Falta: ${c.t}`;
    return { sede: 'Falta: la sede', seguro_detalle: 'Falta: describir el seguro', evaluador: 'Falta: datos y finalidad del evaluador' }[k] || `Falta: ${k}`;
  }
  if (tipo === 'seguro') return 'Falta: verificar el estado real del seguro';
  if (tipo === 'aprobacion') return `Falta la aprobación ${({ legal: 'legal', operativa: 'operativa', seguridad: 'de seguridad' })[k] || k}`;
  return codigo;
}

/* ---------- El momento de la visoría (h138, 21/12/2026) ----------
 * Presidencia aprobó el rediseño: la pantalla cambia según el momento, como
 * un partido. Previa (inscripciones), día de visoría, ya pasó sin cerrar, y
 * terminada (qué sigue con cada niño). Todo en hora de la Ciudad de México. */
export const hoyMx = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(d);

export function faseDe(c = {}, items = [], hoy = hoyMx()) {
  if (c.open === false) return 'terminada';
  const d = String(c.startsOn || '').slice(0, 10);
  if (d && d === hoy) return 'dia';
  if (d && d < hoy) return 'pasada';
  if (items.some(x => x.arrivedAt)) return 'dia';
  return 'previa';
}

export function diasPara(fecha, hoy = hoyMx()) {
  const d = String(fecha || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  return Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 864e5);
}

/* "SÁB 10 ENE" para el póster. */
export function fechaPoster(fecha) {
  const d = String(fecha || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '';
  const f = new Date(`${d}T12:00:00Z`), o = { timeZone: 'UTC' };
  const dia = new Intl.DateTimeFormat('es-MX', { ...o, weekday: 'short' }).format(f).replace('.', '').slice(0, 3);
  const mes = new Intl.DateTimeFormat('es-MX', { ...o, month: 'short' }).format(f).replace('.', '').slice(0, 3);
  return `${dia} ${f.getUTCDate()} ${mes}`.toUpperCase();
}

/* El embudo: de inscritos a fichados. resumen = la lista de v2_visoria_cierre. */
export function embudoDe(fase, items = [], resumen = null) {
  const n = items.length, firmaron = items.filter(x => x.signed).length, llegaron = items.filter(x => x.arrivedAt).length;
  const evaluados = items.filter(x => x.evaluations).length;
  const pct = v => (n && typeof v === 'number' ? Math.round(v / n * 100) : 0);
  const paso = (t, v) => ({ t, n: v, pct: pct(v) });
  if (fase === 'previa') return [paso('Inscritos', n), paso('Firmaron', firmaron), { t: 'Llegaron', n: null, pct: 0 }, { t: 'Evaluados', n: null, pct: 0 }];
  if (fase === 'terminada') {
    const fichados = resumen ? resumen.filter(x => x.tanner).length : null;
    return [paso('Inscritos', n), paso('Llegaron', llegaron), paso('Evaluados', evaluados), fichados === null ? { t: 'Fichados', n: null, pct: 0 } : paso('Fichados', fichados)];
  }
  return [paso('Inscritos', n), paso('Firmaron', firmaron), paso('Llegaron', llegaron), paso('Evaluados', evaluados)];
}

/* En qué orden se ve la lista: lo que hay que atender primero. */
export function ordenaPorFase(fase, items = [], resumen = null) {
  const dec = new Map((resumen || []).map(x => [x.id, x]));
  const peso = x => {
    if (fase === 'previa') return x.signed ? 1 : 0;
    if (fase === 'terminada') { const r = dec.get(x.id); return r?.tanner || r?.decision ? 2 : x.arrivedAt ? 0 : 1; }
    return x.arrivedAt ? (x.evaluations ? 2 : 0) : 1;
  };
  return [...items].sort((a, b) => peso(a) - peso(b) || String(a.firstName || '').localeCompare(String(b.firstName || ''), 'es'));
}

/* El histórico: los que no se quedaron, de todas las visorías. */
export const FILTROS_HISTORICO = [
  { k: 'todos', t: 'Todos' }, { k: 'no_continua', t: 'No siguen' }, { k: 'proxima', t: 'Próxima' },
  { k: 'prueba', t: 'Prueba' }, { k: 'sin', t: 'Sin decidir' }];
export function filtraHistorico(items = [], { filtro = 'todos', busca = '', visoria = '' } = {}) {
  const q = normaliza(busca).trim();
  return items.filter(x => (!visoria || x.campaignSlug === visoria) && (filtro === 'todos' ? true : filtro === 'sin' ? !x.decision : x.decision === filtro)
    && (!q || normaliza([x.firstName, x.lastName, x.campaign, x.guardian].join(' ')).includes(q)));
}

/* El mensaje al papá desde el histórico (h138b). Presidencia: "que le pudiera
 * mandar un mensajito al papá, aunque no estuviera activa la visoría". Si hay
 * una abierta, lleva su liga; si no, sólo el saludo y él termina el mensaje. */
export function mensajeHistorico(x = {}, club = '', abierta = null) {
  const hola = `Hola${x.guardian ? ` ${String(x.guardian).split(' ')[0]}` : ''}, te saludamos de ${club}.`;
  if (abierta) return `${hola} Viene una nueva visoría (${abierta.title}) y nos encantaría volver a ver a ${x.firstName}. Aquí se inscribe: ${ligaDe(abierta)}`;
  return `${hola} Te escribimos por ${x.firstName}, que vino a nuestra ${x.campaign || 'visoría'}. `;
}
