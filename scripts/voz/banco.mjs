/* BANCO INSTITUCIONAL DE LA VOZ TANNER (29/12/2026). Fuente única de las
 * preguntas: es la referencia del banco que ya está en la base (migración h204_voz_tanner_banco).
 *
 * El código (CORE-01, C-03…) es PERMANENTE: con él se compara un semestre con
 * otro. Si una pregunta cambia de significado, es otra pregunta con otro código.
 *
 * nivel: core = las 30 esenciales · extra = Smart Questions (máx. 8 en la ruta
 * principal, por prioridad) · insight = profundización voluntaria.
 * na: opciones que no son una opinión; no entran al denominador.
 * solas: opciones que no se combinan con otras en selección múltiple.
 * si: condición. { todas:[{q,en:[…]}] } o { alguna:[…] }; "no_en" es lo contrario
 * y también se cumple si no hubo respuesta. Sólo mira preguntas anteriores. */
const op = (...l) => l.map(x => { const i = x.indexOf('='); return { v: x.slice(0, i), t: x.slice(i + 1) }; });
const NS = 'no_se=No sé', NA = 'na=No aplica', PNR = 'pnr=Prefiero no responder';
const CALIDAD = ['1=Muy mala', '2=Mala', '3=Regular', '4=Buena', '5=Excelente'];
const SATIS = ['1=Muy insatisfecho', '2=Insatisfecho', '3=Neutral', '4=Satisfecho', '5=Muy satisfecho'];
const FREC = ['siempre=Siempre', 'casi_siempre=Casi siempre', 'a_veces=A veces', 'casi_nunca=Casi nunca', 'nunca=Nunca'];
const PRECIO = ['muy_barato=Muy barato', 'barato=Barato', 'justo=Justo', 'caro=Caro', 'muy_caro=Muy caro'];
const SEGURO = ['def_si=Definitivamente sí', 'prob_si=Probablemente sí', 'no_seguro=No estoy seguro', 'prob_no=Probablemente no', 'def_no=Definitivamente no'];
const HORAS = ['16:00=4:00 p. m.', '16:30=4:30 p. m.', '17:00=5:00 p. m.', '17:30=5:30 p. m.', '18:00=6:00 p. m.'];
const ACUERDO5 = (a, b) => [`1=1 · ${a}`, '2=2', '3=3', '4=4', `5=5 · ${b}`];

export const BLOQUES = [
  { k: 'A', t: 'Nuestra familia' }, { k: 'B', t: 'Mi Tanner' }, { k: 'C', t: 'Calidad deportiva' },
  { k: 'D', t: 'Nuestra casa y tu inversión' }, { k: 'E', t: 'Ubicación y horarios' },
  { k: 'F', t: 'Comunicación, atención y cercanía' }, { k: 'G', t: 'Protección' }, { k: 'H', t: 'Tu experiencia general' },
  { k: 'S', t: 'Para ti' },
  { k: 'X-ADQ', t: 'Cómo nos elegiste' }, { k: 'X-TAN', t: 'La evolución de tu Tanner' }, { k: 'X-COM', t: 'Competencias' },
  { k: 'X-INS', t: 'Instalaciones' }, { k: 'X-PRE', t: 'Precios y uniformes' }, { k: 'X-UBI', t: 'Ubicación y horarios' },
  { k: 'X-ATE', t: 'Comunicación y atención' }, { k: 'X-MKT', t: 'Imagen y redes' }, { k: 'X-CUL', t: 'Cultura y comunidad' },
  { k: 'X-APP', t: 'TannerOS' }, { k: 'X-BEC', t: 'Beneficios y becas' }, { k: 'X-CRE', t: 'Expectativas y crecimiento' }
];

const una = (codigo, bloque, texto, opciones, x = {}) => ({ codigo, bloque, texto, tipo: 'una', opciones: op(...opciones), ...x });
const varias = (codigo, bloque, texto, opciones, x = {}) => ({ codigo, bloque, texto, tipo: 'varias', opciones: op(...opciones), ...x });
const core = q => ({ nivel: 'core', ...q });
const extra = (prioridad, si, q) => ({ nivel: 'extra', prioridad, ...(si ? { si } : {}), ...q });
const mas = (q, si) => ({ nivel: 'insight', ...(si ? { si } : {}), ...q });
const cuando = (q, ...en) => ({ todas: [{ q, en }] });
const COMPITE = ['ocasional', 'regular', 'alto'];
const contacto = 'na=No he tenido contacto';

const TODAS = [
  // ---------- Tanner Core: 30 ----------
  core({ codigo: 'CORE-01', bloque: 'A', tipo: 'categoria', texto: '¿En qué categoría participa tu Tanner?', opciones: [], nota: 'Si tienes más de un hijo en el club, elige a uno y contesta pensando en él o ella. No te pedimos su nombre.' }),
  core({ codigo: 'CORE-02', bloque: 'A', tipo: 'colonia', texto: '¿En qué colonia vives?', opciones: op('no_encontrada=No encuentro mi colonia', PNR), na: ['no_encontrada', 'pnr'], nota: 'Sólo la colonia. No pedimos calle ni número.' }),
  core(una('CORE-03', 'A', '¿Cómo conociste Tannery City?', ['instagram=Instagram', 'facebook=Facebook', 'tiktok=TikTok', 'google=Google', 'recomendacion=Recomendación de familiares o amigos', 'escuela=Recomendación escolar', 'instalaciones=Conocí las instalaciones', 'evento=Evento deportivo', 'otro=Otro'], { nota: 'Elige el principal.' })),
  core(una('CORE-04', 'B', '¿Tu Tanner se emociona cuando sabe que tiene entrenamiento?', FREC)),
  core(una('CORE-05', 'B', '¿Cómo suele regresar tu Tanner después de entrenar?', ['5=Muy feliz', '4=Contento', '3=Neutral', '2=Desanimado', '1=Muy desanimado', NS], { na: ['no_se'] })),
  core(una('CORE-06', 'B', '¿Qué cambios has observado en tu Tanner durante esta temporada?', ['5=Ha mejorado mucho', '4=Ha mejorado un poco', '3=Sigue igual', '2=Ha empeorado un poco', '1=Ha empeorado mucho', 'no_se=No tengo información suficiente'], { na: ['no_se'] })),
  core(una('CORE-07', 'B', '¿Tu Tanner ha hecho amigos dentro del club?', ['buenas=Ha formado buenas amistades', 'algunos=Tiene algunos amigos', 'integrando=Todavía está integrándose', 'le_cuesta=Le cuesta integrarse', NS], { na: ['no_se'] })),
  core(una('CORE-08', 'C', '¿Cómo calificas la calidad de nuestros entrenamientos?', CALIDAD)),
  core(una('CORE-09', 'C', '¿Cómo calificas el desempeño del entrenador principal de tu Tanner?', [...CALIDAD, 'no_se=No tengo información suficiente'], { na: ['no_se'] })),
  core(una('CORE-10', 'C', '¿Qué tanta confianza tienes en el personal que trabaja con tu Tanner?', ['1=Ninguna', '2=Poca', '3=Moderada', '4=Mucha', '5=Total'])),
  core(una('CORE-11', 'C', '¿Consideras que tu Tanner recibe un trato respetuoso dentro del club?', [...FREC, NS], { na: ['no_se'], alerta: ['casi_nunca', 'nunca'] })),
  core(una('CORE-12', 'C', '¿Consideras que tu Tanner se siente seguro durante sus entrenamientos?', [...FREC, NS], { na: ['no_se'], alerta: ['a_veces', 'casi_nunca', 'nunca'] })),
  core(una('CORE-13', 'C', '¿Qué experiencia deportiva buscas para tu Tanner?', ['entrenar=Únicamente entrenar', 'ocasional=Entrenar y competir ocasionalmente', 'regular=Entrenar y competir regularmente', 'alto=Buscar una formación orientada al alto rendimiento', 'no_seguro=Todavía no estoy seguro'], { nota: 'Es lo que tú prefieres, no una evaluación de tu Tanner.' })),
  core(una('CORE-14', 'D', '¿Cómo calificas las condiciones de la cancha donde entrena tu Tanner?', CALIDAD)),
  core(una('CORE-15', 'D', '¿Cómo calificas la limpieza de nuestras instalaciones?', CALIDAD)),
  core(una('CORE-16', 'D', '¿Cómo consideras el precio de nuestra mensualidad?', [...PRECIO, PNR], { na: ['pnr'] })),
  core(una('CORE-17', 'D', '¿Cómo calificas la relación entre lo que pagas y lo que recibes?', CALIDAD)),
  core(una('CORE-18', 'E', '¿Qué tan satisfecho estás con el horario actual de entrenamiento de tu categoría?', SATIS)),
  core(una('CORE-19', 'E', '¿Con qué frecuencia comienzan los entrenamientos a la hora establecida?', FREC)),
  core(varias('CORE-20', 'E', '¿En qué horarios podrías asistir regularmente?', [...HORAS, 'ninguno=Ninguno de estos horarios'], { solas: ['ninguno'] })),
  core(una('CORE-21', 'E', 'Si Tannery City trasladara sus entrenamientos a la zona de Panorama, ¿continuarías con nosotros?', SEGURO, { nota: 'Es una alternativa en evaluación. No hay ningún cambio de sede confirmado.' })),
  core(una('CORE-22', 'F', '¿Qué tan clara te parece la información que compartimos?', ['1=Muy confusa', '2=Confusa', '3=Regular', '4=Clara', '5=Muy clara'])),
  core(una('CORE-23', 'F', '¿Cómo calificas la atención que recibes de Tannery City?', CALIDAD)),
  core(una('CORE-24', 'F', '¿Sientes que Tannery City escucha tus opiniones y necesidades?', [...FREC].reverse())),
  core(una('CORE-25', 'F', '¿Qué tan cercano sientes a Tannery City contigo y tu familia?', ['1=Muy distante', '2=Distante', '3=Neutral', '4=Cercano', '5=Muy cercano'])),
  core(una('CORE-26', 'F', '¿En qué medida sientes que tú y tu familia forman parte de Tannery City?', ['1=Nada', '2=Poco', '3=Moderadamente', '4=Mucho', '5=Totalmente'])),
  core(una('CORE-27', 'G', '¿Tu Tanner cuenta actualmente con seguro de gastos médicos o algún servicio de cobertura médica?', ['privado=Seguro privado', 'publico=IMSS o ISSSTE', 'ambos=Ambos', 'otra=Otra cobertura médica', 'ninguna=Ninguna cobertura', NS, PNR], { na: ['no_se', 'pnr'] })),
  core(una('CORE-28', 'H', '¿Qué tan satisfecho estás con tu experiencia general en Tannery City?', SATIS)),
  core(una('CORE-29', 'H', '¿Planeas continuar con nosotros la siguiente temporada?', SEGURO)),
  core({ codigo: 'CORE-30', bloque: 'H', tipo: 'nps', texto: '¿Qué tan probable es que recomiendes Tannery City a un amigo o familiar?', opciones: Array.from({ length: 11 }, (_, i) => ({ v: String(i), t: String(i) })), extremos: ['Nada probable', 'Totalmente probable'] }),

  // ---------- Tanner Smart Questions (máx. 8 en la ruta principal) ----------
  extra(10, cuando('CORE-29', 'no_seguro', 'prob_no', 'def_no'), varias('L-03', 'X-CRE', '¿Qué factores podrían dificultar tu continuidad?', ['mensualidad=Mensualidad', 'economia=Situación económica', 'ubicacion=Ubicación', 'horarios=Horarios', 'entrenadores=Entrenadores', 'motivacion=Motivación del Tanner', 'oportunidades=Oportunidades deportivas', 'otras_act=Otras actividades', 'residencia=Cambio de residencia', 'academia=Otra academia', 'otro=Otro'])),
  extra(20, cuando('CORE-21', 'no_seguro', 'prob_no', 'def_no'), una('F-04', 'X-UBI', '¿Cuál sería el principal factor para aceptar o rechazar un cambio de sede?', ['cercania=Cercanía', 'distancia=Distancia', 'trafico=Tráfico', 'escuela=Escuela', 'trabajo=Trabajo', 'instalaciones=Instalaciones', 'otro=Otro'])),
  extra(30, null, una('G-03', 'X-ATE', '¿Has comunicado alguna duda, problema o inconformidad durante esta temporada?', ['si=Sí', 'no=No'])),
  extra(31, cuando('G-03', 'si'), una('G-04', 'X-ATE', '¿Tu solicitud fue resuelta?', ['completa=Completamente', 'parcial=Parcialmente', 'no=No fue resuelta', 'proceso=Continúa en proceso'])),
  extra(32, cuando('G-03', 'si'), una('G-05', 'X-ATE', '¿Qué tan fácil fue gestionar tu solicitud?', ['5=Muy fácil', '4=Fácil', '3=Neutral', '2=Difícil', '1=Muy difícil'])),
  extra(40, cuando('CORE-13', ...COMPITE), una('C-01', 'X-COM', '¿Participarías en dos copas adicionales por semestre, con un costo de $500 a $1,000 por jugador en cada copa?', ['ambas=En ambas', 'una=Sólo en una', 'depende=Depende de las fechas y condiciones', 'ninguna=En ninguna'], { nota: 'No incluye transporte, hospedaje ni alimentos. Tu respuesta no es un compromiso de pago.' })),
  extra(41, cuando('CORE-13', ...COMPITE), una('C-02', 'X-COM', '¿Cuánto estarías dispuesto a invertir por jugador en una copa especial en junio de 2027?', ['m500=Menos de $500', '500=$500 a $999', '1000=$1,000 a $1,499', '1500=$1,500 a $1,999', '2000=$2,000 o más', 'no=No participaría'], { nota: 'No incluye transporte, hospedaje ni alimentos. Tu respuesta no es un compromiso de pago.' })),
  extra(42, cuando('CORE-13', ...COMPITE), una('C-03', 'X-COM', '¿Estarías dispuesto a viajar fuera de León para participar en competencias?', ['si=Sí', 'depende=Depende del costo y destino', 'no=No'])),
  extra(43, { todas: [{ q: 'CORE-13', en: COMPITE }, { q: 'C-03', en: ['si', 'depende'] }] }, varias('C-04', 'X-COM', '¿Qué destinos considerarías?', ['guanajuato=Guanajuato', 'bajio=Bajío', 'nacional=Nacional', 'internacional=Internacional'])),
  extra(44, { todas: [{ q: 'CORE-13', en: COMPITE }, { q: 'C-03', en: ['si', 'depende'] }] }, una('C-05', 'X-COM', '¿Con cuánta anticipación necesitas conocer los costos de una competencia?', ['1=Un mes', '2=Dos meses', '3=Tres meses', '6=Seis meses'])),

  // ---------- Tanner Insights (voluntario) ----------
  mas(una('A-01', 'X-ADQ', '¿Cuánto tiempo llevas en Tannery City?', ['m3=Menos de 3 meses', '3a6=3 a 6 meses', '6a12=6 a 12 meses', 'm12=Más de un año'])),
  mas(una('A-02', 'X-ADQ', '¿Cuál fue el principal motivo por el que nos elegiste?', ['precio=Precio', 'ubicacion=Ubicación', 'metodologia=Metodología', 'entrenadores=Entrenadores', 'instalaciones=Instalaciones', 'recomendacion=Recomendación', 'identidad=Identidad', 'otro=Otro'])),
  mas(varias('A-03', 'X-ADQ', '¿Qué consideras que nos diferencia de otras academias?', ['metodologia=Metodología', 'entrenadores=Entrenadores', 'instalaciones=Instalaciones', 'comunidad=Comunidad', 'imagen=Imagen', 'precio=Precio', 'tecnologia=Tecnología', 'valores=Valores', 'oportunidades=Oportunidades deportivas', 'ninguna=Ninguna diferencia', 'na=No conozco otras academias'], { solas: ['ninguna', 'na'], na: ['na'] })),

  mas(varias('B-01', 'X-TAN', '¿En qué aspectos has observado mejoras?', ['habilidades=Habilidades futbolísticas', 'fisico=Condición física', 'confianza=Confianza', 'concentracion=Concentración', 'disciplina=Disciplina', 'respeto=Respeto', 'equipo=Trabajo en equipo', 'frustracion=Manejo de frustración', 'amor=Amor por el fútbol', 'ninguno=Ninguno'], { solas: ['ninguno'] })),
  mas(una('B-02', 'X-TAN', '¿Tu Tanner habla de Tannery City fuera de los entrenamientos?', ['frecuente=Frecuentemente', 'a_veces=A veces', 'rara_vez=Rara vez', 'nunca=Nunca'])),
  mas(una('B-03', 'X-TAN', '¿Consideras que tu Tanner recibe suficiente atención individual durante los entrenamientos?', ACUERDO5('Nada suficiente', 'Totalmente suficiente'))),
  mas(varias('B-04', 'X-TAN', '¿En qué aspectos podrían mejorar nuestros entrenadores?', ['puntualidad=Puntualidad', 'preparacion=Preparación', 'ensenanza=Enseñanza', 'comunicacion=Comunicación', 'individual=Atención individual', 'trato=Trato', 'profesionalismo=Profesionalismo', 'ninguno=Ninguno'], { solas: ['ninguno'] })),

  mas(una('D-01', 'X-INS', '¿Cómo calificas los baños?', [...CALIDAD, NA], { na: ['na'] })),
  mas(una('D-02', 'X-INS', '¿Cómo calificas la seguridad de las instalaciones?', [...CALIDAD, NA], { na: ['na'] })),
  mas(una('D-03', 'X-INS', '¿Cómo calificas la comodidad de las familias?', [...CALIDAD, NA], { na: ['na'] })),
  mas(una('D-04', 'X-INS', '¿Cómo calificas la calidad del estacionamiento?', [...CALIDAD, 'na=No lo uso'], { na: ['na'] })),

  mas(una('E-01', 'X-PRE', '¿Cómo consideras el precio de los uniformes?', [...PRECIO, 'na=No he comprado'], { na: ['na'] })),
  mas(una('E-04', 'X-PRE', '¿Cómo calificas la calidad de nuestros uniformes?', CALIDAD), { todas: [{ q: 'E-01', no_en: ['na'] }] }),
  mas(una('E-05', 'X-PRE', '¿Cómo calificas los tiempos de entrega de nuestros uniformes?', CALIDAD), { todas: [{ q: 'E-01', no_en: ['na'] }] }),
  mas(una('E-02', 'X-PRE', '¿Cómo consideras el precio del estacionamiento?', [...PRECIO, 'na=No lo uso'], { na: ['na'] }), { todas: [{ q: 'D-04', no_en: ['na'] }] }),
  mas(una('E-03', 'X-PRE', '¿Cómo consideras el precio de los arbitrajes?', [...PRECIO, NA], { na: ['na'] }), { todas: [{ q: 'CORE-13', no_en: ['entrenar'] }] }),
  mas(una('E-06', 'X-PRE', '¿Cómo preferirías pagar los arbitrajes?', ['partido=Por partido', 'mensual=Mensualmente', 'torneo=Anticipado por torneo', 'igual=Sin preferencia']), { todas: [{ q: 'CORE-13', no_en: ['entrenar'] }, { q: 'E-03', no_en: ['na'] }] }),

  mas(una('F-01', 'X-UBI', '¿Con qué frecuencia terminan los entrenamientos a la hora establecida?', FREC)),
  mas(una('F-02', 'X-UBI', '¿Cuál sería tu horario ideal de inicio?', [...HORAS, 'igual=Sin preferencia'])),
  mas(una('F-03', 'X-UBI', '¿Qué tan importante es nuestra ubicación actual para ti?', ACUERDO5('Nada importante', 'Muy importante'))),
  mas(una('F-05', 'X-UBI', '¿Cuánto tiempo tardas normalmente en llegar a los entrenamientos?', ['m10=Menos de 10 minutos', '10a20=10 a 20 minutos', '21a30=21 a 30 minutos', '31a45=31 a 45 minutos', 'm45=Más de 45 minutos'])),
  mas(varias('F-06', 'X-UBI', '¿Qué días tienes disponibles para entrenar?', ['lun=Lunes', 'mar=Martes', 'mie=Miércoles', 'jue=Jueves', 'vie=Viernes', 'sab=Sábado'])),

  mas(una('G-01', 'X-ATE', '¿Cómo consideras la extensión de nuestros mensajes de WhatsApp?', ['muy_largos=Muy largos', 'largos=Algo largos', 'adecuados=Adecuados', 'cortos=Algo cortos', 'muy_cortos=Muy cortos'])),
  mas(una('G-02', 'X-ATE', '¿Recibes información con suficiente anticipación?', FREC)),
  mas(una('G-06', 'X-ATE', '¿Cómo calificas la atención de Presidencia y Dirección?', [...CALIDAD, contacto], { na: ['na'] })),
  mas(una('G-07', 'X-ATE', '¿Cómo calificas la atención de Administración y atención a familias?', [...CALIDAD, contacto], { na: ['na'] })),
  mas(una('G-08', 'X-ATE', '¿Cómo calificas la atención de los entrenadores?', [...CALIDAD, contacto], { na: ['na'] })),
  mas(una('G-09', 'X-ATE', '¿Cómo calificas la atención del personal de instalaciones?', [...CALIDAD, contacto], { na: ['na'] })),

  mas(una('H-01', 'X-MKT', '¿Cómo calificas nuestra imagen, diseño y marketing?', [...CALIDAD, 'na=No lo conozco'], { na: ['na'] })),
  mas(varias('H-02', 'X-MKT', '¿En qué redes sociales sigues a Tannery City?', ['instagram=Instagram', 'facebook=Facebook', 'tiktok=TikTok', 'youtube=YouTube', 'ninguna=Ninguna'], { solas: ['ninguna'] })),
  mas(varias('H-03', 'X-MKT', '¿Qué contenido te gustaría ver más?', ['entrenamientos=Entrenamientos', 'partidos=Partidos', 'cumpleanos=Cumpleaños', 'jugadores=Historias de jugadores', 'tano=Tano', 'historia=Historia del club', 'uniformes=Uniformes', 'eventos=Eventos', 'educativo=Contenido educativo'])),

  mas(una('I-01', 'X-CUL', '¿Cómo calificas el ambiente entre padres?', CALIDAD)),
  mas(una('I-02', 'X-CUL', '¿Cómo calificas los eventos mensuales?', [...CALIDAD, NA], { na: ['na'] })),
  mas(una('I-03', 'X-CUL', '¿Cómo calificas las felicitaciones de cumpleaños?', [...CALIDAD, NA], { na: ['na'] })),
  ...[['I-04', 'la historia del club'], ['I-05', 'el significado del nombre Tannery City'], ['I-06', 'nuestra misión'], ['I-07', 'la Trifuerza Deportiva'], ['I-08', 'a Tano el Tanner']]
    .map(([c, t]) => mas(una(c, 'X-CUL', `¿Conoces ${t}?`, ['si=Lo conozco', 'parcial=Lo conozco parcialmente', 'no=No lo conozco']))),
  mas(una('I-09', 'X-CUL', '¿Has formado amistades con otras familias?', ['fuera=Convivimos fuera del club', 'buena=Tenemos buena relación', 'algunas=Conozco algunas familias', 'todavia=Todavía no', 'deportiva=Prefiero una relación deportiva'])),
  mas(varias('I-10', 'X-CUL', '¿Qué eventos te gustaría que organizáramos?', ['papas=Partidos de papás', 'convivencias=Convivencias familiares', 'visitas=Visitas a clubes profesionales', 'estadio=Asistencia a partidos', 'clinicas=Clínicas deportivas', 'campamentos=Campamentos', 'culturales=Actividades culturales', 'tano=Eventos de Tano'])),

  mas(una('J-01', 'X-APP', '¿Utilizas TannerOS?', ['frecuente=Frecuentemente', 'ocasional=Ocasionalmente', 'conozco=Lo conozco, pero no lo utilizo', 'no=No lo conozco'], { nota: 'Es la plataforma del club: el Portal de Familias, tus pagos y tu credencial.' })),
  mas(una('J-02', 'X-APP', '¿Qué tan fácil te resulta utilizar TannerOS?', ACUERDO5('Muy difícil', 'Muy fácil')), cuando('J-01', 'frecuente', 'ocasional')),
  mas(varias('J-03', 'X-APP', '¿Qué información o funcionalidades te gustaría encontrar?', ['pagos=Pagos', 'evaluaciones=Evaluaciones', 'estadisticas=Estadísticas', 'asistencia=Asistencia', 'agenda=Agenda', 'fotos=Fotos y videos', 'live=Tanner Live', 'becas=Becas', 'beneficios=Beneficios', 'tienda=Tienda', 'juegos=Videojuegos', 'comunicacion=Comunicación'])),

  mas(una('K-01', 'X-BEC', '¿Has utilizado algún beneficio de nuestros patrocinadores?', ['si=Sí', 'no=No', 'no_conocia=No conocía los beneficios'])),
  mas(varias('K-02', 'X-BEC', '¿Qué beneficios te gustaría recibir?', ['salud=Salud', 'fisio=Fisioterapia', 'nutricion=Nutrición', 'educacion=Educación', 'restaurantes=Restaurantes', 'entretenimiento=Entretenimiento', 'deportivos=Artículos deportivos'])),
  mas(una('K-03', 'X-BEC', '¿Cuál es tu situación respecto a las becas?', ['renovar=Tengo beca y quiero renovarla', 'no_renovar=Tengo beca y no quiero renovarla', 'solicitar=No tengo y quiero solicitarla', 'no_interesa=No tengo y no me interesa', PNR], { na: ['pnr'], nota: 'No es una solicitud de beca y no afecta la que ya tengas.' })),
  mas(una('K-04', 'X-BEC', '¿Qué tipo de beca te interesaría solicitar?', ['academica=Académica', 'deportiva=Deportiva', 'lealtad=Lealtad Tanner', 'familiar=Apoyo familiar', 'otra=Otra'], { nota: 'No es una solicitud de beca y no afecta la que ya tengas.' }), cuando('K-03', 'renovar', 'solicitar')),

  mas(una('L-01', 'X-CRE', '¿Tannery City ha cumplido tus expectativas?', ['1=Muy por debajo', '2=Por debajo', '3=Conforme', '4=Por encima', '5=Muy por encima'])),
  mas(una('L-02', 'X-CRE', '¿Cómo calificas el crecimiento y evolución del club durante esta temporada?', CALIDAD))
];
/* Las 15 voluntarias de Apertura 2026 (migración h206). Las otras 35 siguen en el
 * banco con nivel "banco" (No se usa) y se reactivan desde la edición. */
export const VOLUNTARIAS = ['A-02', 'B-03', 'B-04', 'D-01', 'D-04', 'E-01', 'E-04', 'E-05', 'F-05', 'G-02', 'I-10', 'J-01', 'K-01', 'K-03', 'L-01'];
export const PREGUNTAS = TODAS.map(q => q.nivel === 'insight' && !VOLUNTARIAS.includes(q.codigo) ? { ...q, nivel: 'banco' } : q);
/* Con las 50 voluntarias encendidas: para probar todas las condiciones. */
export const BANCO_COMPLETO = { maxExtras: 8, bloques: BLOQUES, preguntas: TODAS };
export const CUESTIONARIO = { maxExtras: 8, bloques: BLOQUES, preguntas: PREGUNTAS };
