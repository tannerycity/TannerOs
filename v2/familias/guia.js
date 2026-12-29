/* Guía Tanner para familias (08/12/2026). Mich: "que los papás puedan ver el
   comportamiento Tanner... protocolo para partidos: si notas que uno está
   gritando, no lo confrontes, primero ve con tal persona... si quieres
   solicitar una beca, tienes que hacer estos pasos".

   Todo el contenido sale del Reglamento publicado en Centro Tanner
   (app.policies). Cada respuesta cita su política para que la familia pueda
   leer la versión oficial: /centro-tanner/p/<slug>. Si el reglamento cambia,
   se cambia aquí también. */

export const CENTRO = slug => `/centro-tanner/p/${slug}`;

/* "Entrena al Jugador 12": el juego del protocolo de partido. Cada situación
   tiene una respuesta Tanner (la correcta) y otras tentadoras. Equivocarse no
   castiga: explica por qué y sigue. */
export const PROTOCOLO_PARTIDO = [
  {
    id: 'grita-rival',
    situacion: 'Un papá del otro equipo le grita feo a tu hijo desde la banda.',
    opciones: [
      'Le contesto para que sepa que no se vale.',
      'No lo confronto y le aviso al staff del club ahí mismo.',
      'Me lo llevo a mi hijo de la cancha.'
    ],
    correcta: 1,
    porque: 'Las familias no confrontan a rivales ni a sus papás. Avísale al entrenador o al staff del club: ellos lo canalizan.',
    politica: 'arbitros-y-rivales'
  },
  {
    id: 'arbitro',
    situacion: 'El árbitro marcó algo que te pareció injusto.',
    opciones: [
      'Le reclamo al árbitro al terminar el partido.',
      'Le grito desde la grada para que se corrija.',
      'Lo dejo pasar en la cancha; si es importante, lo comento con el staff.'
    ],
    correcta: 2,
    porque: 'Las inconformidades con árbitros se canalizan por el staff del club, nunca directo.',
    politica: 'arbitros-y-rivales'
  },
  {
    id: 'minutos',
    situacion: 'Tu hijo jugó pocos minutos y estás molesto.',
    opciones: [
      'Espero 24 horas y lo platico por el canal oficial.',
      'Busco al entrenador en cuanto termina el partido.',
      'Lo publico en el grupo de papás.'
    ],
    correcta: 0,
    porque: 'Regla de 24 horas: los temas de minutos, titularidad o posición se platican al día siguiente, en calma. Pagar no garantiza minutos.',
    politica: 'regla-de-24-horas'
  },
  {
    id: 'instrucciones',
    situacion: 'Ves que tu hijo debería tirar a gol.',
    opciones: [
      '¡Le grito "tira"! para ayudarlo.',
      'Grito su nombre para animarlo, no sus jugadas.',
      'Le hago señas para que cambie de posición.'
    ],
    correcta: 1,
    porque: 'El entrenador dirige y la familia alienta. Las instrucciones desde fuera confunden al jugador. Grita su nombre, no sus jugadas.',
    politica: 'padres-y-decisiones-tecnicas'
  },
  {
    id: 'pelea-ninos',
    situacion: 'Dos niños se empiezan a empujar.',
    opciones: [
      'Entro a separarlos y regaño al otro niño.',
      'Le aviso de inmediato al entrenador.',
      'Hablo después con el papá del otro niño.'
    ],
    correcta: 1,
    porque: 'Los adultos no resuelven por su cuenta los conflictos entre niños ni disciplinan a un menor ajeno. El entrenador y el Área Deportiva atienden y, si hace falta, citan a las familias.',
    politica: 'conflictos-entre-ninos'
  },
  {
    id: 'banca',
    situacion: 'Quieres estar cerca de tu hijo y pasarte a la banca.',
    opciones: [
      'Me paso un ratito, no pasa nada.',
      'Me quedo en la grada: la banca es para convocados y staff.',
      'Le pido permiso al árbitro.'
    ],
    correcta: 1,
    porque: 'A la banca y a la cancha sólo entran jugadores convocados, entrenadores y staff autorizado.',
    politica: 'banca-y-zonas-restringidas'
  },
  {
    id: 'grave',
    situacion: 'Ves algo grave: una agresión, un golpe fuerte o un niño lastimado.',
    opciones: [
      'Espero 24 horas para comentarlo.',
      'Aviso de inmediato al staff y al WhatsApp oficial del club.',
      'Lo resuelvo yo mismo.'
    ],
    correcta: 1,
    porque: 'La regla de 24 horas NO aplica a seguridad, salud, agresiones o emergencias. Se avisa de inmediato por el WhatsApp oficial para dejar registro.',
    politica: 'reporte-de-incidentes'
  }
];

/* Cómo pedir una beca, paso a paso (Becas Tannery City y su cuota). */
export const PASOS_BECA = [
  { titulo: 'Elige tu modalidad', texto: 'Hay 7: Apoyo de Ingreso, Apoyo Familiar, Académica, Deportiva, Tanner, Lealtad Tanner y Curtibrother. Sólo puede haber una beca activa por jugador: no se suman.', politica: 'becas' },
  { titulo: 'Revisa los requisitos', texto: 'Cada modalidad tiene los suyos. Por ejemplo, Lealtad Tanner pide 18 meses continuos en el club.', politica: 'becas' },
  { titulo: 'Manda tu solicitud aquí', texto: 'Aquí abajo: elige la modalidad y cuenta claro por qué la necesitas.', politica: 'becas' },
  { titulo: 'Cuota de evaluación', texto: 'Académica, Lealtad Tanner y Apoyo Familiar tienen una cuota de $200 que cubre la evaluación. No garantiza la aprobación y no es reembolsable.', politica: 'cuota-de-evaluacion-de-beca' },
  { titulo: 'Espera la respuesta', texto: 'Entre 7 y 10 días hábiles. Pídela antes del día 15 para que aplique desde tu siguiente mensualidad: no es retroactiva.', politica: 'cuota-de-evaluacion-de-beca' },
  { titulo: 'Cuídala', texto: 'Asistencia mínima del 90%, compromiso y respeto al reglamento. Si no puede ir, avisa la falta en el portal hasta 2 horas antes: así es justificada y no le baja. Dura 6 meses y la renovación no es automática.', politica: 'asistencia' }
];

/* Qué pasa si hay una falta (sistema de amonestaciones). */
export const AMONESTACIONES = [
  { n: '1ª', texto: 'Acta administrativa y seguimiento.' },
  { n: '2ª', texto: 'Acta, reunión con Dirección y posible restricción temporal.' },
  { n: '3ª', texto: 'Revisión de permanencia del jugador y/o la familia.' }
];

/* Los básicos de la conducta Tanner para familias, en una línea cada uno. */
export const CONDUCTA_TANNER = [
  { texto: 'Alienta con su nombre, no con sus jugadas: el entrenador dirige.', politica: 'padres-y-decisiones-tecnicas' },
  { texto: 'No confrontes a árbitros, rivales ni a sus familias: avisa al staff.', politica: 'arbitros-y-rivales' },
  { texto: 'Nunca disciplines ni sujetes a un niño ajeno.', politica: 'conducta-de-padres' },
  { texto: '¿No puede ir a entrenar? Avisa la falta en el portal hasta 2 horas antes: sólo así cuenta como justificada.', politica: 'asistencia' },
  { texto: 'Temas de minutos o posición: espera 24 horas.', politica: 'regla-de-24-horas' },
  { texto: 'La cancha y la banca son para jugadores y staff.', politica: 'acceso-a-cancha' },
  { texto: 'En los grupos oficiales, sana convivencia: si algo no va, repórtalo al club.', politica: 'sana-convivencia-en-canales-oficiales' }
];

export const CAUSA_AVISO = {
  falsedad_informacion: 'Información incorrecta',
  ausentismo: 'Asistencia',
  indisciplina_grave: 'Disciplina',
  incumplimiento_reiterado: 'Compromisos sin cumplir',
  baja_club: 'Baja del club',
  otro: 'Otro motivo'
};

export const MODALIDAD_BECA = {
  ingreso: 'Apoyo de Ingreso', apoyo_familiar: 'Beca de Apoyo Familiar', academica: 'Beca Académica',
  deportiva: 'Beca Deportiva', tanner: 'Beca Tanner', lealtad: 'Beca Lealtad Tanner', curtibrother: 'Curtibrother'
};
const TIPO_BENEFICIO = {
  scholarship_full: 'Beca completa', scholarship_partial: 'Beca', sponsor_funded: 'Curtibrother', sibling_discount: 'Beneficio Hermanos Tanners'
};
export function nombreDeBeca(b) {
  if (!b) return '';
  return MODALIDAD_BECA[b.modality] || TIPO_BENEFICIO[b.type] || 'Beca';
}

/* Tiempo en el club desde joined_at (fecha 'AAAA-MM-DD'). Meses completos. */
export const MESES_LEALTAD = 18;
export function tiempoEnClub(desde, hoy = new Date()) {
  if (!desde) return null;
  const [y, m, d] = String(desde).slice(0, 10).split('-').map(Number);
  if (!y || !m) return null;
  let meses = (hoy.getFullYear() - y) * 12 + (hoy.getMonth() + 1 - m);
  if (hoy.getDate() < (d || 1)) meses--;
  meses = Math.max(0, meses);
  const anios = Math.floor(meses / 12), resto = meses % 12;
  const texto = meses < 1 ? 'Recién llegado'
    : [anios ? `${anios} ${anios === 1 ? 'año' : 'años'}` : '', resto ? `${resto} ${resto === 1 ? 'mes' : 'meses'}` : ''].filter(Boolean).join(' y ');
  return { meses, anios, texto, faltanLealtad: Math.max(0, MESES_LEALTAD - meses) };
}

/* Resultado del juego del protocolo: aciertos y título. */
export function resultadoProtocolo(aciertos, total = PROTOCOLO_PARTIDO.length) {
  const pct = total ? aciertos / total : 0;
  const titulo = pct === 1 ? 'Jugador 12 de élite' : pct >= 0.7 ? 'Jugador 12 en forma' : 'Jugador 12 en pretemporada';
  return { aciertos, total, titulo, perfecto: pct === 1 };
}
