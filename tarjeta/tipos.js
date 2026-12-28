/* Tipos de beneficio: un dibujo y un color para reconocerlo sin leer (h187). */
const DIENTE = '<path d="M12 5.500C10.500 4 8.500 3.500 7 4 4.500 5 4 7.500 4.500 10c.4 2 1.300 3 1.600 5 .3 2.500.6 5.500 2 5.500 1.500 0 1.300-5 3.900-5s2.400 5 3.900 5c1.400 0 1.700-3 2-5.500.3-2 1.200-3 1.600-5C20 7.500 19.500 5 17 4c-1.500-.5-3.500 0-5 1.500Z"/>';
export const TIPOS = {
  descuento: { t: 'Descuento', c: 'var(--tos-oro)', i: '<path d="M20 13.500 13.500 20a2 2 0 0 1-2.800 0L4 13.300V4h9.300l6.700 6.700a2 2 0 0 1 0 2.800Z"/><circle cx="8.500" cy="8.500" r="1.200"/>' },
  regalo: { t: 'Regalo', c: 'var(--tos-oro-claro)', i: '<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C9 7 7 6 7 4.500S8.500 2.500 10 3.500 12 7 12 7ZM12 7c3 0 5-1 5-2.500S15.500 2.500 14 3.500 12 7 12 7Z"/>' },
  salud: { t: 'Salud', c: 'var(--tos-marca-secundario)', claro: true, i: '<path d="M12 20S4 15 4 9.200A4.200 4.200 0 0 1 12 7a4.200 4.200 0 0 1 8 2.200C20 15 12 20 12 20Z"/><path d="M12 10v5M9.500 12.500h5"/>' },
  comida: { t: 'Comida', c: 'var(--tos-rojo-club)', claro: true, i: '<path d="M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 9h2a2.500 2.500 0 0 1 0 5h-2M8 3v2M12 3v2"/>' },
  deporte: { t: 'Deporte', c: 'var(--tos-ok)', claro: true, i: '<circle cx="12" cy="12" r="9"/><path d="m12 8 3.800 2.800-1.400 4.400H9.600l-1.400-4.400zM12 3v5M20.500 9.500l-4.700 1.300M17.500 19l-3.100-3.800M6.500 19l3.100-3.800M3.500 9.500l4.700 1.300"/>' },
  otro: { t: 'Otro', c: 'var(--tos-marca-primario)', claro: true, i: '<path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>' },
};
const uno = k => TIPOS[k] || TIPOS.otro;
export const colorTipo = k => `--k:${uno(k).c};--ki:${uno(k).claro ? 'var(--tos-tarjeta)' : 'var(--tos-noche)'}`;
export const dibujo = (k, titulo = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${k === 'salud' && /dent|diente/i.test(titulo) ? DIENTE : uno(k).i}</svg>`;
