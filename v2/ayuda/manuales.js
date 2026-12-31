/* Manuales de uso (30/12/2026). Presidencia: "unos manuales siempre
   actualizados... de onboarding, lo primero que debes de hacer. Los módulos
   por aparte... sobre todo por usuario". Sirven igual en Mi Club FC y en
   Tannery: hablan de "tu club", nunca de uno en particular.

   Siempre al día: scripts/barreras/manuales.mjs falla si un módulo que se
   vende (los de los planes, h208, más portal_familias) no tiene su manual
   aquí, o si un manual apunta a una pantalla que no existe. */

// Lo primero: lo que hace el dueño el día uno, en orden.
export const PRIMEROS_PASOS = [
  { t: 'Crea tu cuenta', d: 'Abre el link de bienvenida que te mandamos y crea tu cuenta con ese correo. Entras directo como Presidencia de tu club.' },
  { t: 'Juega tu Pretemporada', d: 'En tu Inicio sale la Pretemporada: son retos cortos, uno por uno. Escudo y colores, aviso de privacidad, cuotas, datos de cobro, tus jugadores y tu equipo. Al terminarlos tu club queda listo.', ir: '/admin/onboarding/' },
  { t: 'Pon tu escudo y tus colores', d: 'Administración → Branding. Sube tu escudo y elige tus colores: la app, el registro y lo que ven las familias se pintan de tu club.', ir: '/admin/branding/' },
  { t: 'Sube a tus jugadores', d: 'Jugadores → Importar. Descarga la plantilla, llénala en Excel y súbela. Antes de guardar te dice cuántos entran y cuáles no, y por qué.', ir: '/jugadores/importar/' },
  { t: 'Comparte tu link de registro', d: 'Tu link es miclubfc.mx/tu-club. Mándalo por WhatsApp: cada familia inscribe a su hijo y te llega completo.' },
  { t: 'Invita a tu staff', d: 'Usuarios → Invitar. Elige su puesto (Dirección, Formador, Taquilla, Contabilidad) y le llega su acceso. Cada quien ve sólo lo suyo.', ir: '/usuarios/' },
  { t: 'Instálala en tu celular', d: 'iPhone: ábrela en Safari → Compartir → Agregar a inicio. Android: ábrela en Chrome → Instalar app. Queda como una app más.' }
];

// Por puesto: lo que hace cada quien en su día.
export const POR_PUESTO = [
  { code: 'presidencia', t: 'Presidencia', d: 'Ves todo el club: dinero, jugadores, equipo y ajustes.', pasos: [
    'Tu Inicio te dice qué falta hoy: cobros, listas sin pasar y pendientes.',
    'Dinero te enseña quién debe, quién pagó y cuánto entró en el mes.',
    'Usuarios: das acceso a tu staff y lo quitas cuando alguien se va.',
    'Administración: escudo, cuotas, datos de cobro y documentos del club.'] },
  { code: 'direccion', t: 'Dirección deportiva', d: 'Categorías, horarios y que cada entrenamiento tenga su lista.', pasos: [
    'Calendario: entrenamientos, partidos y días sin entreno.',
    'Asistencia → Estadísticas: qué categoría y qué niño falta más.',
    'Partidos: convocatoria y resultados.'] },
  { code: 'formador', t: 'Formador', d: 'Pasar lista y ver tu semana, desde el celular.', pasos: [
    'Asistencia: toca tu categoría y se abre la lista de hoy. Todos llegan presentes: toca sólo a los que faltaron y Guardar.',
    'Toque largo en un niño: tarde o justificado.',
    'Si alguien lleva faltas seguidas, la app te ofrece escribirle a su familia.'] },
  { code: 'taquilla', t: 'Taquilla', d: 'Cobrar en ventanilla sin papelitos.', pasos: [
    'Busca al jugador por nombre o el de su papá.',
    'Ves lo que debe; cobras y queda registrado al momento, con su recibo.',
    'Al cerrar el día, el corte te dice cuánto debe haber en caja.'] },
  { code: 'contabilidad', t: 'Contabilidad', d: 'Ingresos, gastos y conciliación.', pasos: [
    'Contabilidad: registra gastos y pagos a proveedores.',
    'Dinero: cuadra lo cobrado contra lo depositado.'] },
  { code: 'familia', t: 'Familia', d: 'La app de los papás (si tu club tiene el Portal de familias).', pasos: [
    'Inicio: próximo entreno, avisos y lo que falta pagar.',
    'Avisar falta: hasta 2 horas antes, desde la app.',
    'Cuenta: sus pagos, recibos y trámites.'] }
];

// Por módulo: qué es y cómo se usa. "ir" debe ser una pantalla real.
export const POR_MODULO = {
  jugadores: { t: 'Jugadores', ir: '/jugadores/', d: 'La ficha de cada niño: datos, tutor, categoría, pagos y asistencia.', pasos: ['Busca por nombre o por el de su papá.', 'Toca un jugador para ver y editar su ficha.', 'Importar: sube tu lista de Excel de una vez.'] },
  jugadores_estado: { t: 'Altas y bajas', ir: '/jugadores/', d: 'Dar de alta a un niño nuevo o de baja a quien se va, sin perder su historia.', pasos: ['En su ficha, Estado → Alta o Baja con el motivo.'] },
  jugadores_familia: { t: 'Datos de familia', ir: '/jugadores/', d: 'Tutores, teléfonos y a quién llamar en una emergencia.', pasos: ['En la ficha del jugador, sección Familia.'] },
  asistencia: { t: 'Asistencia', ir: '/asistencia/', d: 'Pasar lista en tres toques y ver quién falta.', pasos: ['Toca la categoría: se abre la lista de hoy.', 'Todos llegan presentes; toca a los que faltaron.', 'Guardar. En Estadísticas ves el mes.'] },
  calendario: { t: 'Calendario', ir: '/calendario/', d: 'Entrenamientos, partidos y días sin entreno de todo el club.', pasos: ['Toca un día para ver qué hay.', 'Agrega un partido o un día sin entreno y avisa a las categorías.'] },
  cobranza: { t: 'Cobranza', ir: '/dinero/', d: 'Cuotas del mes: quién debe y quién pagó, en automático.', pasos: ['Las cuotas se cargan solas el día de cobro.', 'Ves quién debe y le recuerdas por WhatsApp.', 'Los recargos se aplican solos después del día límite.'] },
  taquilla: { t: 'Taquilla', ir: '/taquilla/', d: 'Cobrar en ventanilla y llevar el corte de caja.', pasos: ['Busca al jugador, cobra y entrega su recibo.', 'Al final del día, haz tu corte.'] },
  correcciones: { t: 'Corregir cobros', ir: '/dinero/', d: 'Arreglar un cobro o un pago mal capturado, con quién y por qué.', pasos: ['En el movimiento, Corregir, y escribe el motivo. Queda registrado.'] },
  prospectos: { t: 'Captación', ir: '/prospectos/', d: 'Los que se registran con tu link y todavía no son jugadores.', pasos: ['Cada registro llega aquí.', 'Agenda su clase muestra y conviértelo en jugador.'] },
  visoria_salud: { t: 'Salud', ir: '/jugadores/', d: 'Datos médicos y de emergencia de cada niño.', pasos: ['En la ficha del jugador, sección Salud.'] },
  direccion: { t: 'Dirección', ir: '/direccion/', d: 'El tablero del club: cómo vamos en jugadores, asistencia y dinero.', pasos: ['Revisa tus números de la semana.'] },
  club: { t: 'Club', ir: '/club/', d: 'Lo que pasa hoy en el club, de un vistazo.', pasos: ['Pendientes del día y accesos rápidos.'] },
  centro_tanner: { t: 'Centro del club', ir: '/admin/centro-tanner/', d: 'Tus documentos oficiales: reglamento, aviso de privacidad y políticas.', pasos: ['Publica tus documentos; las familias los leen desde su app.'] },
  usuarios: { t: 'Usuarios', ir: '/usuarios/', d: 'Quién entra a la app y qué puede ver.', pasos: ['Invitar: nombre, correo o teléfono y su puesto.', 'Quitar acceso cuando alguien se va.'] },
  admin: { t: 'Administración', ir: '/admin/', d: 'Ajustes del club: escudo, cuotas, cobro, documentos y Pretemporada.', pasos: ['Primeros pasos: tu Pretemporada.', 'Branding: escudo y colores.'] },
  contabilidad: { t: 'Contabilidad', ir: '/contabilidad/', d: 'Gastos, ingresos y el estado del club.', pasos: ['Registra cada gasto con su comprobante.', 'Revisa el mes por categoría.'] },
  finanzas: { t: 'Finanzas', ir: '/dinero/', d: 'Lo que entra y lo que sale, en una sola vista.', pasos: ['Dinero → Cobrar y Pagar.'] },
  pago_proveedor: { t: 'Pagar al proveedor', ir: '/contabilidad/', d: 'Pagos a árbitros, canchas, uniformes y proveedores.', pasos: ['Registra el pago y adjunta la factura o el recibo.'] },
  encuestas: { t: 'Encuestas', ir: '/encuestas/', d: 'Pregúntale a tus familias y recibe las respuestas ordenadas.', pasos: ['Crea la encuesta, mándala y ve los resultados.'] },
  callups: { t: 'Convocatoria', ir: '/partidos/', d: 'Quién va al partido, con aviso a cada familia.', pasos: ['En el partido, Convocar y elige a los jugadores.'] },
  convocatoria: { t: 'Partidos', ir: '/partidos/', d: 'Partidos, resultados y quién jugó.', pasos: ['Agrega el partido, convoca y registra el resultado.'] },
  academias: { t: 'Academias', ir: '/operacion/academias/', d: 'Clases aparte (porteros, técnica) con su cupo y su cobro.', pasos: ['Crea la academia, su horario y su precio.', 'Inscribe a los niños.'] },
  utileria: { t: 'Utilería', ir: '/utileria/', d: 'Balones, conos y material: qué hay y quién lo tiene.', pasos: ['Registra el material y préstalo a un formador.'] },
  catalogo: { t: 'Catálogo', ir: '/catalogo/', d: 'Uniformes y artículos que vende tu club, con tallas y precios.', pasos: ['Agrega el artículo, sus tallas y su foto.'] },
  tienda: { t: 'Tienda', ir: '/pedidos/', d: 'Pedidos de uniformes y artículos, de la familia a la entrega.', pasos: ['Cada pedido avanza por pasos hasta entregarlo.'] },
  commerce_finance: { t: 'Rentabilidad de Tienda', ir: '/pedidos/', d: 'Cuánto deja cada artículo que vendes.', pasos: ['Revisa costo, precio y ganancia por pieza.'] },
  patrocinadores: { t: 'Patrocinadores', ir: '/patrocinadores/', d: 'Tus patrocinadores, lo que dan y lo que les entregas.', pasos: ['Registra al patrocinador y su cotización.'] },
  scouting: { t: 'Scouting', ir: '/scouting/', d: 'Jugadores que te interesan de otros equipos, con notas.', pasos: ['Agrega al jugador y tus observaciones.'] },
  cursosVerano: { t: 'Programas y Eventos', ir: '/operacion/programas/', d: 'Cursos de verano, torneos y eventos con inscripción y cobro.', pasos: ['Crea el programa, su cupo y su precio; comparte su link.'] },
  portal_familias: { t: 'Portal de familias', ir: '/familias/', d: 'La app de los papás: pagos, avisos, calendario y la carrera de su hijo.', pasos: ['Las familias entran con su teléfono o correo.', 'Ven y pagan lo que deben, avisan faltas y reciben tus avisos.'] }
};

export const MODULOS_CON_MANUAL = Object.keys(POR_MODULO);
