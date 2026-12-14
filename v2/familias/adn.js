/* ADN Tanner para familias (08/12/2026). Mich: "que haya algo así como mis
   valores como Tanner, lo que aprendo... botones chidos con imágenes... como
   un índice de todo eso... que sea súper interactivo".

   El contenido es el oficial de Centro Tanner (Nuestra historia > Nuestro
   Once Ideal y Nuestro ADN de juego) y del Perfil Tanner con el que evalúan
   los profes (v2/evaluation-guidance.js). Si cambia allá, se cambia aquí.
   Lo único nuevo es "Pregúntale hoy": una pregunta para platicar con su hijo,
   no una regla. Aquí no hay puntos: los valores no se ganan, se viven. */

export const HISTORIA = slug => `/centro-tanner/historia${slug ? `/${slug}` : ''}`;

/* Los 8 valores del Once Ideal (02 a 09). La 01 (Misión) y la 11 (Visión)
   son del club, no del jugador: se cuentan arriba como contexto. */
export const VALORES_TANNER = [
  { n: '02', id: 'amor', nombre: 'Amor por el fútbol', frase: 'Juego porque me encanta.',
    cancha: 'Perdimos, pero quiero seguir jugando y aprendiendo.',
    forma: 'Disfrute, pasión y motivación por el juego.',
    pregunta: '¿Qué fue lo que más disfrutaste hoy en el entrenamiento?' },
  { n: '03', id: 'capitan', nombre: 'Capitán', frase: 'Doy el ejemplo.',
    cancha: 'Ayudo a recoger los conos aunque nadie me lo pida.',
    forma: 'Liderazgo, disciplina, responsabilidad y humildad.',
    pregunta: '¿Hiciste hoy algo bueno sin que nadie te lo pidiera?' },
  { n: '04', id: 'palabra', nombre: 'De palabra', frase: 'Digo la verdad y cumplo.',
    cancha: 'Reconozco que fui el último en tocar el balón.',
    forma: 'Honestidad, compromiso y juego limpio.',
    pregunta: '¿Hubo una jugada en la que decir la verdad te costó trabajo?' },
  { n: '05', id: 'curtibrother', nombre: 'Curtibrother', frase: 'Cuento contigo y tú conmigo.',
    cancha: 'Acompaño a mi amigo después de fallar un penal.',
    forma: 'Amistad, lealtad, servicio y gratitud.',
    pregunta: '¿A qué compañero ayudaste hoy, o quién te ayudó a ti?' },
  { n: '06', id: 'tribunero', nombre: 'Tribunero', frase: 'Juego con alegría y me atrevo a emocionar.',
    cancha: 'Intento una jugada creativa sin faltar al respeto.',
    forma: 'Juego expresivo, valiente y disfrutable.',
    pregunta: '¿Qué jugada te atreviste a intentar hoy?' },
  { n: '07', id: 'energia', nombre: 'Energía', frase: 'Encuentro las ganas de empezar.',
    cancha: 'Aunque hoy me cueste arrancar, participo a mi ritmo.',
    forma: 'Iniciativa, entusiasmo y hábitos de acción.',
    pregunta: '¿Qué te ayuda a tener ganas cuando estás cansado?' },
  { n: '08', id: 'aura', nombre: 'Aura', frase: 'Doy ese extra que hace la diferencia.',
    cancha: 'Cuando el equipo se desanima, lo aliento.',
    forma: 'Confianza, resiliencia e influencia positiva.',
    pregunta: '¿Qué le dirías a un compañero que se desanimó?' },
  { n: '09', id: 'libre', nombre: 'Libre', frase: 'Me atrevo a pensar y crear.',
    cancha: 'Pruebo un pase distinto y aprendo si no me sale.',
    forma: 'Autonomía, imaginación y toma de decisiones.',
    pregunta: '¿Probaste algo nuevo hoy, aunque no te saliera?' }
];

/* Un valor por semana, igual para toda la familia y todos los hermanos: así
   es tema de plática en la mesa. Semana ISO para que cambie en lunes. */
export function semanaIso(fecha = new Date()) {
  const d = new Date(Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()));
  const dia = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dia);
  const inicio = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - inicio) / 86400000 + 1) / 7);
}
export function valorDeLaSemana(fecha = new Date()) {
  return VALORES_TANNER[semanaIso(fecha) % VALORES_TANNER.length];
}

/* Perfil Tanner: lo que aprende. Mismas claves que la evaluación del profe
   (tecnica, inteligencia, intensidad, mentalidad, valores) para no inventar
   un segundo vocabulario. La frase va en primera persona, como la dice el niño. */
export const TRIFUERZA = [
  { id: 'mente', nombre: 'Mente', dims: ['inteligencia', 'mentalidad'] },
  { id: 'cuerpo', nombre: 'Cuerpo', dims: ['tecnica', 'intensidad'] },
  { id: 'espiritu', nombre: 'Espíritu', dims: ['valores'] }
];
export const ADN_JUEGO = [
  { nombre: 'Energía', para: 'para competir', texto: 'Con intensidad, sin bajar los brazos.' },
  { nombre: 'Inteligencia', para: 'para decidir', texto: 'Jugando pensando, no solo corriendo.' },
  { nombre: 'Libertad', para: 'para resolver', texto: 'Con autonomía y creatividad dentro del sistema.' }
];

/* Índice: botones grandes hacia Centro Tanner. Primero quiénes somos, luego
   las reglas y trámites. Las rutas son las que ya existen en Centro Tanner. */
export const INDICE_IDENTIDAD = [
  { id: 'historia', titulo: 'Nuestra historia', sub: 'Desde 1850', href: HISTORIA('raices'), icono: 'libro' },
  { id: 'once', titulo: 'Nuestro Once Ideal', sub: '11 nos definen, el 12 nos une', href: HISTORIA('valores'), icono: 'once' },
  { id: 'escudo', titulo: 'Nuestro escudo', sub: 'Cada parte cuenta algo', href: HISTORIA('escudo'), icono: 'escudo' },
  { id: 'adn', titulo: 'ADN de juego', sub: 'Fútbol Curtido', href: HISTORIA('adn'), icono: 'balon' },
  { id: 'tano', titulo: 'Tano', sub: 'Nuestra mascota', href: HISTORIA('tano'), icono: 'guante' },
  { id: 'familias', titulo: 'Escuela de familias', sub: 'Cómo acompañar a tu hijo', href: '/centro-tanner/familias', icono: 'familia', foto: '/centro-tanner/img/escuela-familias/00-portada-roles.jpg' }
];
export const INDICE_REGLAS = [
  { id: 'becas', titulo: 'Becas', href: '/centro-tanner/becas', icono: 'medalla' },
  { id: 'conducta', titulo: 'Conducta', href: '/centro-tanner/tema/conducta', icono: 'silbato' },
  { id: 'pagos', titulo: 'Pagos', href: '/centro-tanner/tema/mensualidades', icono: 'tarjeta' },
  { id: 'entrenamientos', titulo: 'Entrenamientos', href: '/centro-tanner/tema/entrenamientos', icono: 'cono' },
  { id: 'partidos', titulo: 'Partidos', href: '/centro-tanner/tema/partidos', icono: 'porteria' },
  { id: 'uniformes', titulo: 'Uniformes', href: '/centro-tanner/tema/uniformes', icono: 'playera' },
  { id: 'seguridad', titulo: 'Seguridad y salud', href: '/centro-tanner/tema/seguridad', icono: 'cruz' },
  { id: 'privacidad', titulo: 'Privacidad', href: '/centro-tanner/tema/privacidad', icono: 'candado' }
];

/* Íconos de trazo (viewBox 24). Sin emoji: el diseño del club los prohíbe. */
export const ICONOS = {
  amor: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  capitan: '<rect x="3" y="7" width="18" height="10" rx="3"/><path d="M14.5 10.2a2.6 2.6 0 1 0 0 3.6"/>',
  palabra: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8.5 10.5l2.2 2.2 4.8-4.7"/>',
  curtibrother: '<circle cx="8" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M2.5 20c.6-3.4 2.8-5.5 5.5-5.5s4.9 2.1 5.5 5.5"/><path d="M14 14.6c.8-.4 1.6-.6 2.5-.6 2.4 0 4.3 1.9 5 5"/>',
  tribunero: '<path d="M3 10v4l3 .5V9.5z"/><path d="M6 9.5L17 5v14L6 14.5"/><path d="M8 15l1 4.5h2.5L10.8 15.6"/><path d="M20 9.5v5"/>',
  energia: '<path d="M13 2L5 13.5h6L10 22l8-11.5h-6z"/>',
  aura: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  libre: '<path d="M21 3L3 10.5l7 2.5 2.5 7z"/><path d="M10 13l11-10"/>',
  tecnica: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5l4.2 3-1.6 5h-5.2l-1.6-5z"/>',
  inteligencia: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  intensidad: '<circle cx="14.5" cy="4.5" r="2"/><path d="M5 21l4-6 3 2 1-5 3.5 3H21"/><path d="M8 10l3.5-3.5 2.5 1.5"/>',
  mentalidad: '<path d="M12 3l8 3v6c0 4.6-3.4 8-8 9-4.6-1-8-4.4-8-9V6z"/><path d="M8.5 12.2l2.4 2.3 4.6-4.8"/>',
  valores: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  libro: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
  once: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M9 8v8M13 8v8M9 8l-1.5 1.2M13 8l-1.5 1.2"/>',
  escudo: '<path d="M12 2.5l8 3.2v6c0 4.8-3.4 8.3-8 9.8-4.6-1.5-8-5-8-9.8v-6z"/><path d="M8 8h8M12 8v8"/>',
  balon: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5l4.2 3-1.6 5h-5.2l-1.6-5z"/>',
  guante: '<path d="M7 21v-4l-2.5-4.5a1.6 1.6 0 0 1 2.7-1.7L9 13V5a1.5 1.5 0 0 1 3 0v6-7.5a1.5 1.5 0 0 1 3 0V11 5a1.5 1.5 0 0 1 3 0v9c0 3.5-2 7-6 7z"/>',
  familia: '<circle cx="7" cy="6" r="2.5"/><circle cx="17" cy="6" r="2.5"/><circle cx="12" cy="12" r="2"/><path d="M3 20v-4.5A3.5 3.5 0 0 1 6.5 12h1M21 20v-4.5a3.5 3.5 0 0 0-3.5-3.5h-1M9 20v-2.5a3 3 0 0 1 6 0V20"/>',
  medalla: '<circle cx="12" cy="15" r="6"/><path d="M8.5 10.2L6 2h4l2 5 2-5h4l-2.5 8.2"/><path d="M12 12.5v5"/>',
  silbato: '<path d="M3 13a5 5 0 1 0 10 0V10h8V6H8a5 5 0 0 0-5 7z"/><circle cx="8" cy="13" r="1.5"/>',
  tarjeta: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 9.5h19M6 15h4"/>',
  cono: '<path d="M10 3h4l5 16H5z"/><path d="M8 11h8M3 21h18"/>',
  porteria: '<path d="M3 19V6h18v13"/><path d="M3 10h18M3 14h18M8 6v13M13 6v13M18 6v13"/>',
  playera: '<path d="M8 3l-5 3 2 4 2.5-1V21h9V9l2.5 1 2-4-5-3c0 1.7-1.8 3-4 3s-4-1.3-4-3z"/>',
  cruz: '<path d="M12 3l8 3v6c0 4.6-3.4 8-8 9-4.6-1-8-4.4-8-9V6z"/><path d="M12 8.5v7M8.5 12h7"/>',
  candado: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.8" r="1.4"/>'
};
export function icono(nombre, tam = 24) {
  const p = ICONOS[nombre];
  if (!p) return '';
  return `<svg viewBox="0 0 24 24" width="${tam}" height="${tam}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
