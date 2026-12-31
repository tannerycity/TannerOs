/* PAGAR EN TAQUILLA: la lógica de la pantalla nueva (24/12/2026).
 * Valores frontera del monto, el texto del botón, Hoy/Ayer y el orden de las
 * categorías. */
import assert from 'node:assert/strict';
import { faltaQuien, PIDE_QUIEN, ordenaCategorias, montoValido, textoBoton, fechaDe, conceptoSugerido, diasAtras, semanaDe, OTRA, INGRESOS_FRECUENTES } from '../v2/taquilla/pagar.js';

let n = 0; const t = (nombre, f) => { f(); n++; };

t('monto: vacío, cero, negativo y letras no sirven', () => {
  for (const v of ['', '   ', '0', '0.00', '-1', 'abc', '1.234']) assert.equal(montoValido(v), null, v);
});
t('monto: frontera 0.01 sí, 0.001 no', () => { assert.equal(montoValido('0.01'), 0.01); assert.equal(montoValido('0.001'), null); });
t('monto: con $, comas de miles y coma decimal', () => {
  assert.equal(montoValido('$1,500'), 1500); assert.equal(montoValido('649,50'), 649.5); assert.equal(montoValido('800'), 800);
});
t('botón: sin monto pide el monto', () => assert.deepEqual(textoBoton({ monto:'' }), { listo:false, texto:'Escribe cuánto pagaste' }));
t('botón: con monto y sin categoría pide qué', () => assert.equal(textoBoton({ monto:'800' }).texto, '$800.00 · elige qué pagaste'));
t('botón: sin para qué lo pide', () => assert.equal(textoBoton({ monto:'800', categoria:'Utilería' }).texto, '$800.00 · di para qué fue'));
t('botón: completo dice exactamente qué se paga', () => assert.deepEqual(textoBoton({ monto:'800', categoria:'Nómina profesores', concepto:'Nómina' }), { listo:true, texto:'Pagar $800.00 · Nómina profesores' }));
t('botón: "Otra" usa lo escrito y vacía no deja', () => {
  assert.equal(textoBoton({ monto:'50', categoria:OTRA, otra:'  ', concepto:'x' }).listo, false);
  assert.equal(textoBoton({ monto:'50', categoria:OTRA, otra:'Hielo', concepto:'x' }).texto, 'Pagar $50.00 · Hielo');
});
t('botón: concepto de puros espacios no cuenta', () => assert.equal(textoBoton({ monto:'1', categoria:'Utilería', concepto:'   ' }).listo, false));
t('fechas: hoy, ayer y cambios de mes y de año', () => {
  assert.equal(fechaDe('hoy', '2026-12-24'), '2026-12-24');
  assert.equal(fechaDe('ayer', '2026-12-24'), '2026-12-23');
  assert.equal(fechaDe('ayer', '2026-12-01'), '2026-11-30');
  assert.equal(fechaDe('ayer', '2027-01-01'), '2026-12-31');
  assert.equal(fechaDe('ayer', '2028-03-01'), '2028-02-29');
  assert.equal(fechaDe('otro', '2026-12-24'), null);
});
t('categorías: las frecuentes primero, sin inventar ni "Otra"', () => {
  const r = ordenaCategorias(['', 'Nómina profesores', 'Árbitros', 'Utilería', OTRA, 'Marketing']);
  assert.deepEqual(r, { frecuentes:['Nómina profesores', 'Utilería'], mas:['Árbitros', 'Marketing'] });
});
t('para qué sugerido: nómina con su semana; renta con el mes; otras nada', () => {
  assert.equal(conceptoSugerido('Nómina profesores', '2026-12-26'), 'Nómina · semana del 21 al 27 dic');
  assert.equal(conceptoSugerido('Profesor de porteros', '2026-12-21'), 'Profe de porteros · semana del 21 al 27 dic');
  assert.equal(conceptoSugerido('Renta cancha', '2027-01-03'), 'Renta de cancha · enero');
  assert.equal(conceptoSugerido('Utilería', '2026-12-24'), '');
  assert.equal(conceptoSugerido('Nómina profesores', ''), '');
});
t('semana: lunes a domingo, con sus fronteras', () => {
  assert.equal(semanaDe('2026-12-21'), 'semana del 21 al 27 dic');   // lunes: empieza ese día
  assert.equal(semanaDe('2026-12-27'), 'semana del 21 al 27 dic');   // domingo: es la misma semana
  assert.equal(semanaDe('2026-12-28'), 'semana del 28 dic 2026 al 3 ene 2027'); // cruza el año
  assert.equal(semanaDe('2026-09-30'), 'semana del 28 sep al 4 oct'); // cruza el mes
  assert.equal(semanaDe('2028-02-29'), 'semana del 28 feb al 5 mar'); // bisiesto
  assert.equal(semanaDe('x'), '');
});
t('otro día: empieza antes de ayer y va para atrás', () => {
  const d = diasAtras('2026-12-26', 12);
  assert.equal(d.length, 12);
  assert.deepEqual(d[0], { iso:'2026-12-24', semana:'jue', dia:24, mes:'dic' });
  assert.equal(d[11].iso, '2026-12-13');
  assert.equal(diasAtras('2027-01-02', 2).map(x => x.iso).join(), '2026-12-31,2026-12-30');
  assert.deepEqual(diasAtras('2026-12-26', 0), []);
  assert.deepEqual(diasAtras('', 3), []);
});
t('cobrar: el mismo botón con "Cobrar" y "cobraste"', () => {
  assert.equal(textoBoton({ monto:'', verbo:'Cobrar' }).texto, 'Escribe cuánto cobraste');
  assert.equal(textoBoton({ monto:'450', verbo:'Cobrar' }).texto, '$450.00 · elige qué cobraste');
  assert.deepEqual(textoBoton({ monto:'450', categoria:'Torneo', concepto:'Copa', verbo:'Cobrar' }), { listo:true, texto:'Cobrar $450.00 · Torneo' });
});
t('cobrar: las categorías de ingreso frecuentes primero', () => {
  const r = ordenaCategorias(['Tienda', 'Torneo', 'Uniforme', 'Estacionamiento', OTRA], INGRESOS_FRECUENTES);
  assert.deepEqual(r, { frecuentes:['Torneo'], mas:['Tienda', 'Uniforme', 'Estacionamiento'] });
});

// La nómina siempre lleva a quién (auditoría del cierre 2026).
t('nómina sin a quién: el botón lo pide y no deja pagar', () => {
  const r = textoBoton({ monto:'200', categoria:'Nómina profesores', concepto:'Semana', quien:'' });
  assert.equal(r.listo, false); assert.match(r.texto, /¿a quién le pagaste\?$/);
});
t('nómina con solo espacios en a quién cuenta como vacío', () => {
  assert.equal(textoBoton({ monto:'200', categoria:'Profesor de porteros', concepto:'Semana', quien:'   ' }).listo, false);
});
t('nómina con a quién: listo', () => {
  assert.equal(textoBoton({ monto:'200', categoria:'Nómina profesores', concepto:'Semana', quien:'Mafer Terrones' }).listo, true);
});
t('otros rubros no piden a quién', () => {
  assert.equal(textoBoton({ monto:'200', categoria:'Utilería', concepto:'Conos', quien:'' }).listo, true);
});
t('a quién se pide antes que el para qué', () => {
  assert.match(textoBoton({ monto:'200', categoria:'Nómina profesores', concepto:'', quien:'' }).texto, /a quién/);
});
t('Cobrar (sin campo a quién) no cambia', () => {
  assert.equal(textoBoton({ monto:'200', categoria:'Nómina profesores', concepto:'x', verbo:'Cobrar' }).listo, true);
});
t('faltaQuien: solo los 2 rubros de nómina', () => {
  assert.deepEqual([...PIDE_QUIEN], ['Nómina profesores', 'Profesor de porteros']);
  assert.equal(faltaQuien(' Nómina profesores ', ''), true); assert.equal(faltaQuien('Renta cancha', ''), false); assert.equal(faltaQuien(null, null), false);
});
console.log(`qa-pagar: ${n}/${n} pruebas`);
