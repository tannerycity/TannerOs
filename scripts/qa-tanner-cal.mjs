// Tanner Calendar (v2/calendario/tanner-cal.js): el modelo que comparten la
// agenda pública y el calendario del staff. Sin navegador.
import assert from 'node:assert/strict';
import { preparar, filtrar, categorias, diasDelMes, semanaDe, htmlFiltros, htmlMes, htmlTarjetaDia, TIPOS } from '../v2/calendario/tanner-cal.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }
const at = (d, h = 17, m = 0) => new Date(2026, 11, d, h, m).toISOString();
const S = (d, cat, h = 17, m = 0, status = 'scheduled') => ({ source: 'session', startsAt: at(d, h, m), title: 'Entrenamiento', detail: cat, status, family: 'sport' });
const ITEMS = [
  S(1, 'T10', 17, 30), S(1, 'Baby Tanner'), S(1, 'T6'), S(1, 'T12', 17, 30),
  S(24, 'T10', 17, 0, 'cancelled'), S(24, 'T12', 17, 0, 'cancelled'),
  S(28, 'T6', 17, 0, 'cancelled'), S(28, 'T6'),
  { source: 'match', startsAt: at(9, 12), allDay: true, title: 'T10 · vs Leones', detail: 'Copa', family: 'sport' },
  { source: 'match', startsAt: at(9, 12), allDay: true, title: 'Final Copa', detail: 'Final', family: 'sport' },
  { source: 'event', startsAt: at(19, 18), title: 'Posada', kind: 'event', family: 'community' },
  { source: 'rule', startsAt: at(5, 12), allDay: true, title: 'Último día de pago', kind: 'payment_deadline', family: 'admin' },
  { source: 'birthday', startsAt: at(11, 12), allDay: true, title: 'Cumpleaños de Ana', detail: 'T6 · 7 años', family: 'birthday' },
  { source: 'event', startsAt: at(12, 9), title: 'Junta', kind: 'meeting', family: 'internal' },
  { source: 'event', startsAt: at(13, 9), title: 'Torneo cancelado', kind: 'tournament', family: 'sport', status: 'cancelled' },
];
const ym = { year: 2026, month: 12 };
const dia = (prep, d) => diasDelMes(prep, ym).dias[d - 1];

prueba('categorías en orden de edad: Baby, T6, T10, T12', () => assert.deepEqual(categorias(ITEMS), ['Baby Tanner', 'T6', 'T10', 'T12']));
prueba('cancelados: el 24 es "Sin entrenamiento · T10 · T12", sin horas', () => {
  const d = dia(preparar(ITEMS), 24);
  assert.deepEqual(d.entrenos, []); assert.equal(d.sin.length, 1); assert.equal(d.sin[0].cats, 'T10 · T12');
});
prueba('cancelado y vuelto a programar a la misma hora: sale una vez y sin aviso', () => {
  const d = dia(preparar(ITEMS), 28);
  assert.deepEqual(d.entrenos, [{ hora: '17:00', cats: ['T6'] }]); assert.equal(d.sin.length, 0);
});
prueba('público: nunca cumpleaños ni lo interno; nada cancelado que no sea entrenamiento', () => {
  const txt = JSON.stringify(preparar(ITEMS, { publico: true }).map((x) => x.title));
  assert.ok(!/Ana|Junta|Torneo cancelado/.test(txt), txt);
});
prueba('staff: el cumpleaños sí, con su categoría', () => {
  const c = preparar(ITEMS).find((x) => x.source === 'birthday');
  assert.equal(c._tipo, 'cumple'); assert.deepEqual(c._cats, ['T6']);
});
prueba('filtro T10: su partido sí, el de otra categoría no aplica a ninguna y se ve; el pago siempre', () => {
  const p = filtrar(preparar(ITEMS), { cat: 'T10' });
  const d9 = dia(p, 9), d1 = dia(p, 1);
  assert.equal(d9.partidos.length, 2); // "Final Copa" no es de ninguna categoría: se ve con todas
  assert.deepEqual(d1.entrenos, [{ hora: '17:30', cats: ['T10'] }]);
  assert.equal(dia(p, 5).fechas.length, 1);
  assert.equal(dia(p, 24).sin.length, 1);
});
prueba('filtro T6: el aviso del 24 (T10 · T12) no sale', () => assert.equal(dia(filtrar(preparar(ITEMS), { cat: 'T6' }), 24).sin.length, 0));
prueba('apagar Entrenos quita horas y avisos; apagar Partidos quita partidos', () => {
  const p = filtrar(preparar(ITEMS), { apagados: ['entreno', 'partido'] });
  assert.deepEqual(dia(p, 1).entrenos, []); assert.equal(dia(p, 24).sin.length, 0); assert.equal(dia(p, 9).partidos.length, 0);
  assert.equal(dia(p, 19).eventos.length, 1);
});
prueba('el mes: diciembre 2026 empieza en martes y trae festivos', () => {
  const { offset, dias } = diasDelMes(preparar(ITEMS), ym);
  assert.equal(offset, 1); assert.equal(dias.length, 31); assert.equal(dias[24].festivo, 'Navidad');
});
prueba('la semana del 9 de diciembre va del 7 al 13', () => {
  const { dias } = diasDelMes(preparar(ITEMS), ym);
  assert.deepEqual(semanaDe(dias, '2026-12-09').map((d) => d && d.dia), [7, 8, 9, 10, 11, 12, 13]);
  assert.deepEqual(semanaDe(dias, '2026-12-01').map((d) => d && d.dia), [null, 1, 2, 3, 4, 5, 6]);
});
prueba('filtros: Cumpleaños solo para el staff', () => {
  assert.ok(!/data-tipo="cumple"/.test(htmlFiltros({ cats: ['T6', 'T10'] })));
  assert.ok(/data-tipo="cumple"/.test(htmlFiltros({ cats: ['T6', 'T10'], staff: true })));
  assert.equal(TIPOS.length, 5);
});
prueba('HTML: el mes marca hoy, el elegido y el día en rojo; escapa los textos', () => {
  const m = diasDelMes(preparar([...ITEMS, { source: 'event', startsAt: at(20, 10), title: '<b>x</b>', family: 'community' }]), ym);
  const h = htmlMes(m, { sel: '2026-12-09', hoy: '2026-12-28' });
  assert.ok(/data-day="2026-12-24"[^>]*/.test(h) && /class="[^"]*cerrado[^"]*" data-day="2026-12-24"/.test(h));
  assert.ok(/class="[^"]*sel selected[^"]*" data-day="2026-12-09"/.test(h)); assert.ok(/aria-current="date"/.test(h));
  const t = htmlTarjetaDia(m.dias[19]);
  assert.ok(!t.includes('<b>x</b>') && t.includes('&lt;b&gt;x&lt;/b&gt;'));
});

prueba('[roadmap] evento oculto se marca para el staff y sin hora no se inventa', () => {
  const [d] = diasDelMes(preparar([{ source: 'event', startsAt: at(14, 12), allDay: true, timeTbd: true, visibility: 'staff', title: 'Copa', kind: 'anniversary', family: 'community' }]), ym).dias.filter((x) => x.dia === 14);
  const h = htmlTarjetaDia(d);
  assert.ok(h.includes('Oculto para familias') && h.includes('Horario por confirmar') && !/\d\d:\d\d/.test(h));
});

if (fallos) { console.error(`Tanner Calendar: ${fallos} de ${corridas} pruebas fallaron`); process.exit(1); }
console.log(`Tanner Calendar OK · ${corridas} pruebas: categorías, cancelados, filtros, semana y HTML`);
