// Listas de hoy (26/12/2026): la misión diaria de Asistencia, sin navegador.
// Particiones (sin listas / pendiente / atrasadas / completo), fronteras de
// los 7 días hacia atrás y de la medianoche, y qué cuenta como "pasada".
import assert from 'node:assert/strict';
import { listasDeHoy, barraDeHoy, estaPasada, diaLocal, plural } from '../v2/asistencia/listas-hoy.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const HOY = '2027-01-12';
// Horas locales: diaLocal usa la zona del proceso, igual que el navegador.
const at = (dia, hora = '17:00') => new Date(`${dia}T${hora}:00`).toISOString();
const S = (id, dia, extra = {}) => ({ session_id: id, category_id: 'c1', category_name: 'T10', starts_at: at(dia, extra.hora), status: 'scheduled', present_count: 0, ...extra });

// --- Qué cuenta como pasada (tabla de decisión) ---
ok(!estaPasada(S('a', HOY)), 'programada sin presentes: no pasada');
ok(estaPasada(S('a', HOY, { present_count: 1 })), 'un presente basta (frontera 0/1)');
ok(estaPasada(S('a', HOY, { status: 'completed' })), 'guardada con todos ausentes: completed cuenta');
ok(!estaPasada(null), 'sin sesión, no pasada');

// --- Particiones de estado ---
ok(listasDeHoy([], { hoy: HOY }).estado === 'sin_listas', 'sin sesiones: no se muestra');
ok(listasDeHoy(null, { hoy: HOY }).estado === 'sin_listas', 'null no truena');
const p1 = listasDeHoy([S('a', HOY), S('b', HOY, { hora: '18:30', present_count: 9 })], { hoy: HOY });
ok(p1.estado === 'pendiente' && p1.total === 2 && p1.hechas === 1, 'pendiente: 1 de 2');
ok(p1.siguiente.session_id === 'a' && p1.siguienteEsDeHoy, 'la siguiente es la de hoy que falta');
const p2 = listasDeHoy([S('a', HOY, { present_count: 3 }), S('v', '2027-01-10')], { hoy: HOY });
ok(p2.estado === 'atrasadas' && !p2.siguienteEsDeHoy && p2.siguiente.session_id === 'v', 'hoy completo pero quedó una pasada');
const p3 = listasDeHoy([S('a', HOY, { present_count: 3 }), S('b', HOY, { status: 'completed' })], { hoy: HOY });
ok(p3.estado === 'completo' && p3.hechas === 2, 'completo: todas las de hoy');
const p4 = listasDeHoy([S('v', '2027-01-11')], { hoy: HOY });
ok(p4.estado === 'atrasadas' && p4.total === 0, 'hoy no se entrena pero ayer quedó pendiente');

// --- Orden ---
const o = listasDeHoy([S('tarde', HOY, { hora: '19:00' }), S('temprano', HOY, { hora: '16:00' })], { hoy: HOY });
ok(o.siguiente.session_id === 'temprano', 'hoy: la más temprana primero');
const o2 = listasDeHoy([S('viejo', '2027-01-04'), S('dom', '2027-01-10'), S('mar', '2027-01-06')], { hoy: HOY });
ok(o2.atrasadas.map(s => s.session_id).join() === 'dom,mar', 'días pasados: la más reciente primero (y fuera de la ventana no)');

// --- Fronteras de la ventana de 7 días (6, 7, 8 días atrás) ---
ok(listasDeHoy([S('x', '2027-01-06')], { hoy: HOY }).atrasadas.length === 1, '6 días atrás: cuenta');
ok(listasDeHoy([S('x', '2027-01-05')], { hoy: HOY }).atrasadas.length === 1, '7 días atrás: cuenta (frontera)');
ok(listasDeHoy([S('x', '2027-01-04')], { hoy: HOY }).atrasadas.length === 0, '8 días atrás: ya no');
ok(listasDeHoy([S('x', '2027-01-04')], { hoy: HOY, diasAtras: 8 }).atrasadas.length === 1, 'la ventana se puede ampliar');
// Cruce de año
ok(listasDeHoy([S('x', '2026-12-31')], { hoy: '2027-01-02' }).atrasadas.length === 1, 'cruza el año sin perderse');

// --- Fronteras de la medianoche (hora local) ---
ok(diaLocal(at(HOY, '00:00')) === HOY, '00:00 es de hoy');
ok(diaLocal(at(HOY, '23:59')) === HOY, '23:59 es de hoy');
ok(listasDeHoy([S('m', '2027-01-13', { hora: '00:00' })], { hoy: HOY }).estado === 'sin_listas', 'mañana 00:00 no cuenta ni como hoy ni como atrasada');

// --- Exclusiones ---
ok(listasDeHoy([S('c', HOY, { status: 'cancelled' })], { hoy: HOY }).estado === 'sin_listas', 'cancelada (vacaciones, lluvia) no cuenta');
ok(listasDeHoy([S('c', '2027-01-10', { status: 'cancelled' })], { hoy: HOY }).atrasadas.length === 0, 'cancelada pasada tampoco es atrasada');
ok(listasDeHoy([S('c', '2027-01-10', { present_count: 5 })], { hoy: HOY }).atrasadas.length === 0, 'pasada de otro día no es atrasada');
ok(listasDeHoy([{ ...S('s', HOY), starts_at: null }], { hoy: HOY }).estado === 'sin_listas', 'sin hora no truena');
const cats = new Set(['c1']);
ok(listasDeHoy([S('a', HOY), S('z', HOY, { category_id: 'c9' })], { hoy: HOY, categorias: cats }).total === 1, 'solo las categorías del profe');
ok(listasDeHoy([S('z', HOY, { category_id: 'c9' })], { hoy: HOY, categorias: cats }).estado === 'sin_listas', 'de otra categoría: no le toca');

// --- La barra ---
const b = listasDeHoy([S('a', HOY, { hora: '16:00', present_count: 2 }), S('b', HOY, { hora: '17:00' }), S('c', HOY, { hora: '18:00' })], { hoy: HOY });
ok(barraDeHoy(b).join() === 'hecho,siguiente,', 'barra: hecha, la que sigue parpadea, la otra vacía');
ok(barraDeHoy(p2).join() === 'hecho', 'si lo que sigue es de otro día, ninguna de hoy parpadea');
ok(barraDeHoy(p4).length === 0, 'sin listas de hoy, sin barra');

// --- Textos ---
ok(plural(1, 'lista', 'listas') === '1 lista' && plural(2, 'lista', 'listas') === '2 listas' && plural(0, 'lista', 'listas') === '0 listas', 'plural en 0, 1 y 2');

console.log(`Listas de hoy OK · ${n} revisiones: estados, ventana de 7 días, medianoche, canceladas, categorías y barra`);
