/* PRECIOS FIJOS DE MI CLUB FC (31/12/2026). Una sola fuente.
 *
 * Presidencia: "hagamos precios fijos... ya esos costos que ya definimos ya
 * hay que dejarlos". Regla: los planes terminan en 99 y los extras van en
 * cientos cerrados, así que cualquier suma termina en 99 ($699 → $1,099).
 *
 * Lo leen la página de precios, el panel y, a través de la migración h216
 * (platform_settings 'extraPrices'), el cobro del día 1.
 * scripts/barreras/precios-una-fuente.mjs falla si este archivo y la
 * migración no dicen lo mismo, o si un extra deja de ser cientos cerrados.
 */

// Pesos al mes, antes de IVA. maxJugadores null = sin límite (cotización).
export const PLANES = [
  { codigo: 'semilla', nombre: 'Semilla 20', mensual: 0, min: 0, max: 20,
    incluye: ['Jugadores y altas', 'Asistencia en 3 toques', 'Cobranza automática y Taquilla', 'Calendario', 'Captación con tu link de registro'] },
  { codigo: 'formativo', nombre: 'Formativo', mensual: 299, min: 21, max: 50,
    incluye: ['Todo Semilla', 'Contabilidad y pago a proveedores', 'Convocatorias y partidos', 'Encuestas a familias'] },
  { codigo: 'ascenso', nombre: 'Ascenso', mensual: 599, min: 51, max: 100, destacado: true,
    incluye: ['Todo Formativo', 'Academias (porteros, técnica)', 'Utilería'] },
  { codigo: 'primera', nombre: 'Primera', mensual: 999, min: 101, max: 250,
    incluye: ['Todo Ascenso', 'Atención prioritaria'] },
  { codigo: 'elite', nombre: 'Élite', mensual: null, min: 251, max: null, cotizar: true,
    incluye: ['Más de 250 jugadores', 'Tienda, patrocinadores, scouting y eventos', 'Configuración a la medida'] }
];

// Por cada sede (sucursal) además de la principal.
export const SEDE_EXTRA = 300;

// Extras por módulo. "con" = viene incluido al contratar ese otro extra.
export const EXTRAS = {
  portal_familias: { nombre: 'Portal de familias', mensual: 400, descripcion: 'La app de los papás: pagan, avisan faltas y reciben tus avisos. Adiós a perseguir por WhatsApp.', destacado: true },
  tienda: { nombre: 'Tienda', mensual: 300, descripcion: 'Uniformes y artículos con tallas, pedidos de las familias y cuánto te deja cada pieza.' },
  catalogo: { nombre: 'Catálogo', mensual: 0, con: 'tienda' },
  commerce_finance: { nombre: 'Rentabilidad de Tienda', mensual: 0, con: 'tienda' },
  contabilidad: { nombre: 'Contabilidad y finanzas', mensual: 300, descripcion: 'Gastos, proveedores y el estado del club, sin Excel.' },
  finanzas: { nombre: 'Finanzas', mensual: 0, con: 'contabilidad' },
  pago_proveedor: { nombre: 'Pagar al proveedor', mensual: 0, con: 'contabilidad' },
  academias: { nombre: 'Academias', mensual: 200, descripcion: 'Clases aparte (porteros, técnica) con cupo y cobro propio.' },
  cursosVerano: { nombre: 'Programas y eventos', mensual: 200, descripcion: 'Cursos de verano, torneos y eventos con inscripción y pago.' },
  scouting: { nombre: 'Scouting', mensual: 200, descripcion: 'Jugadores que te interesan, con notas y seguimiento.' },
  callups: { nombre: 'Convocatoria y partidos', mensual: 100, descripcion: 'Quién va al partido, con aviso a cada familia, y resultados.' },
  convocatoria: { nombre: 'Partidos', mensual: 0, con: 'callups' },
  patrocinadores: { nombre: 'Patrocinadores', mensual: 100, descripcion: 'Tus patrocinadores, lo que dan y lo que les entregas.' },
  encuestas: { nombre: 'Encuestas', mensual: 100, descripcion: 'Pregunta a tus familias y recibe respuestas ordenadas.' },
  utileria: { nombre: 'Utilería', mensual: 100, descripcion: 'Balones, conos y material: qué hay y quién lo tiene.' }
};

// Lo que se enseña en la página: sólo lo que se cobra por separado.
export const EXTRAS_EN_VENTA = Object.entries(EXTRAS).filter(([, e]) => e.mensual > 0).map(([codigo, e]) => ({ codigo, ...e }));

// El precio de lista de un club: plan + sedes extra + extras. Lo mismo que
// calcula el servidor en private.club_monthly_price (h216).
export function precioDeLista({ planMensual = 0, sedesExtra = 0, extras = [] }) {
  return Number(planMensual || 0) + Number(sedesExtra || 0) * SEDE_EXTRA
    + extras.reduce((t, c) => t + Number(EXTRAS[c]?.mensual || 0), 0);
}
