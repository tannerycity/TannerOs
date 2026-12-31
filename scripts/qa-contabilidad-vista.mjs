/* Contabilidad, lo que se calcula (v2/contabilidad/vista.js), con valores
 * frontera (ISTQB): justo en el límite, uno abajo y uno arriba. */
import * as V from '../v2/contabilidad/vista.js';

const fallas = []; let n = 0;
const eq = (nombre, real, esperado) => { n++; const a = JSON.stringify(real), b = JSON.stringify(esperado); if (a !== b) fallas.push(`${nombre}\n   real:     ${a}\n   esperado: ${b}`); };

// El mes
eq('mes válido', V.esMes('2026-12'), true);
eq('mes 00 no existe', V.esMes('2026-00'), false);
eq('mes 13 no existe', V.esMes('2026-13'), false);
eq('mes 01 sí', V.esMes('2026-01'), true);
eq('diciembre + 1 = enero del año siguiente', V.moverMes('2026-12', 1), '2027-01');
eq('enero − 1 = diciembre del año anterior', V.moverMes('2027-01', -1), '2026-12');
eq('mover 0 no cambia', V.moverMes('2026-06', 0), '2026-06');
eq('mover 12 = mismo mes del año siguiente', V.moverMes('2026-06', 12), '2027-06');
eq('mes inválido no se mueve', V.moverMes('2026-13', 1), null);
eq('etiqueta', V.etiquetaMes('2026-12'), 'Diciembre 2026');
eq('fecha corta', V.fechaCorta('2026-12-05'), '5 dic');
eq('fecha corta vacía', V.fechaCorta(''), '');

// Porcentajes: siempre suman 100
for (const vals of [[1, 1, 1], [2, 1], [1], [0, 0], [99.5, 0.5], [1, 1, 1, 1, 1, 1, 1]]) {
  const p = V.porcientos(vals); const s = p.reduce((a, b) => a + b, 0);
  eq(`% de ${JSON.stringify(vals)} suman 100 (o 0 sin datos)`, s, vals.some((v) => v > 0) ? 100 : 0);
}
eq('tres iguales: 34, 33, 33', V.porcientos([1, 1, 1]), [34, 33, 33]);

// Resumen del mes
const G = [
  { id: 'a', status: 'posted', amount: 1200, category: 'Utilería', expense_date: '2026-12-20' },
  { id: 'b', status: 'posted', amount: '800.50', category: 'Renta cancha', expense_date: '2026-12-02' },
  { id: 'c', status: 'void', amount: 5000, category: 'Utilería', expense_date: '2026-12-25' },
  { id: 'd', status: 'posted', amount: 99.5, category: 'Proveedor', expense_date: '2026-12-21' },
  { id: 'e', status: 'posted', amount: 0, category: 'Utilería', expense_date: '2026-12-22' },
];
const R = V.resumenGastos(G);
eq('total: sólo lo vigente, sin cancelados ni ceros', R.total, 2100);
eq('cuántos pagos vigentes', R.cuantos, 3);
eq('cuántos cancelados', R.cancelados, 1);
eq('rubros de mayor a menor; lo que no es rubro va a Otros', R.rubros.map((r) => r.rubro), ['Utilería', 'Renta cancha', 'Otros']);
eq('los % del mes suman 100', R.rubros.reduce((s, r) => s + r.pct, 0), 100);
eq('sin gastos: todo en cero', V.resumenGastos([]), { total: 0, cuantos: 0, cancelados: 0, rubros: [] });
eq('nulo no truena', V.resumenGastos(null).total, 0);
eq('lista: lo nuevo arriba, cancelados al final', V.listaGastos(G).map((x) => x.id), ['e', 'd', 'a', 'b', 'c']);
eq('lista filtrada por rubro', V.listaGastos(G, 'Utilería').map((x) => x.id), ['e', 'a', 'c']);
eq('filtrar por Otros junta lo que no es rubro', V.listaGastos(G, 'Otros').map((x) => x.id), ['d']);

// Montos
eq('monto con comas y signo', V.leeMonto('$1,200'), 1200);
eq('monto con centavos', V.leeMonto('800.50'), 800.5);
eq('monto 0 no vale', V.leeMonto('0'), null);
eq('monto 0.01 sí (el mínimo)', V.leeMonto('0.01'), 0.01);
eq('monto negativo no', V.leeMonto('-5'), null);
eq('monto con letras no', V.leeMonto('12a'), null);
eq('tres decimales no', V.leeMonto('1.005'), null);
eq('igual al máximo sí', V.leeMonto('650', 650), 650);
eq('un centavo arriba del máximo no', V.leeMonto('650.01', 650), null);
eq('un centavo abajo del máximo sí', V.leeMonto('649.99', 650), 649.99);
eq('vacío no', V.leeMonto(''), null);

// Descuentos
const C = [
  { charge_id: 'c1', player_id: 'p1', player_name: 'Adán', player_status: 'active', concept: 'Mensualidad', billing_period: '2026-10-01', balance_due: 650 },
  { charge_id: 'c2', player_id: 'p1', player_name: 'Adán', player_status: 'active', concept: 'Mensualidad', billing_period: '2026-09-01', balance_due: 650 },
  { charge_id: 'c3', player_id: 'p2', player_name: 'Beto', player_status: 'inactive', concept: 'Uniforme', billing_period: null, balance_due: 900 },
  { charge_id: 'c4', player_id: 'p3', player_name: 'Ciro', concept: 'Mensualidad', balance_due: 0 },
];
const D = V.deudores(C);
eq('deudores: el que más debe primero, sin los de $0', D.map((d) => [d.nombre, d.total]), [['Adán', 1300], ['Beto', 900]]);
eq('sus cargos del más viejo al más nuevo', D[0].cargos.map((c) => c.charge_id), ['c2', 'c1']);
eq('marca las bajas', D[1].baja, true);
eq('buscar sin acentos', V.busca(D, 'adan').map((d) => d.id), ['p1']);
eq('buscar vacío trae todos', V.busca(D, '  ').length, 2);
eq('descontar todo = exención', V.tipoDescuento(650, 650), 'waiver');
eq('un centavo menos = descuento', V.tipoDescuento(650, 649.99), 'discount');
eq('un centavo más que el saldo no se puede', V.tipoDescuento(650, 650.01), null);
eq('cero no se puede', V.tipoDescuento(650, 0), null);
eq('nombre del cargo con su mes', V.nombreCargo(C[0]), 'Mensualidad · oct 2026');
eq('si el concepto ya trae el mes no lo repite', V.nombreCargo({ concept: 'Mensualidad oct 2026', billing_period: '2026-10-01' }), 'Mensualidad oct 2026');
eq('cargo sin concepto', V.nombreCargo({}), 'Cargo');

// Patrocinios
eq('reparto normal', V.reparto(800, 500), { patrocinador: 500, familia: 300, mensualidad: 800 });
eq('patrocinador paga todo', V.reparto(800, 800), { patrocinador: 800, familia: 0, mensualidad: 800 });
eq('patrocinador no paga más que la mensualidad', V.reparto(800, 800.01), { patrocinador: 800, familia: 0, mensualidad: 800 });
eq('patrocinador 0 = paga la familia', V.reparto(800, 0), { patrocinador: 0, familia: 800, mensualidad: 800 });
eq('negativo cuenta como 0', V.reparto(800, -1).patrocinador, 0);
eq('porcentaje 50% de 800', V.pagaPatrocinador({ base_monthly_fee: 800, sponsor_mode: 'percentage', sponsor_value: 50 }), 400);
eq('porcentaje de más de 100 se queda en 100', V.pagaPatrocinador({ base_monthly_fee: 800, sponsor_mode: 'percentage', sponsor_value: 101 }), 800);
eq('sin definir', V.pagaPatrocinador({ base_monthly_fee: 800, sponsor_value: null }), null);
const J = [{ player_id: 'p1', player_name: 'Zoe', base_monthly_fee: 800, sponsor_benefit_id: 'b1', sponsor_source: 'Curtibrother', sponsor_mode: 'fixed_amount', sponsor_value: 500 },
  { player_id: 'p2', player_name: 'Ana', base_monthly_fee: 800, sponsor_benefit_id: 'b2', sponsor_source: 'Curtibrother', sponsor_value: null },
  { player_id: 'p3', player_name: 'Beto', base_monthly_fee: 800 }];
eq('patrocinados: sólo con patrocinio, por nombre', V.patrocinados(J).map((p) => [p.nombre, p.paga, p.familia]), [['Ana', null, null], ['Zoe', 500, 300]]);
eq('patrocinadores conocidos', V.patrocinadores(J), ['Curtibrother']);

// Pendientes
eq('nada pendiente', V.pendientes([], []).nada, true);
eq('pagos sin acomodar y descuentos por aplicar', V.pendientes([{ held_credit: 300 }, { held_credit: 0 }], [{ status: 'approved', amount: 650 }, { status: 'posted', amount: 100 }]),
  { pagos: 1, montoPagos: 300, descuentos: 1, montoDescuentos: 650, nada: false });

if (fallas.length) { console.error(fallas.map((f) => ' - ' + f).join('\n')); console.error(`Contabilidad vista FAILED · ${fallas.length} de ${n}`); process.exit(1); }
console.log(`Contabilidad vista OK · ${n} revisiones con valores frontera: mes, %, montos, descuentos, patrocinios`);
