// Recibir el corte talla por talla, barra y racha (25/12/2026, fase 3).
import { gruposDeRecepcion, cuentaRecepcion, estadoDeGrupo, quienDe } from '../v2/pedidos/recibir.js';
import { rachaDeCortes, pasosDelCorte, lunesDe, barraDelCorte } from '../v2/pedidos/corte.js';

let fallos = 0, corridas = 0;
function revisa(nombre, ok, detalle) { corridas++; if (!ok) { fallos++; console.error(` - ${nombre}${detalle ? `\n   ${detalle}` : ''}`); } }

const it = (itemId, orderId, x = {}) => ({ itemId, orderId, productName: 'Jersey "Black Edition"', talla: 'M', quantity: 1, orderStatus: 'in_production', customerName: 'Familia', ...x });
const items = [it('a1', 'A', { nombrePers: 'LEO', numero: '7' }), it('b1', 'B'), it('b2', 'B', { talla: 'L' }), it('c1', 'C', { productName: 'Short', talla: '10', quantity: 2 }), it('d1', 'D', { orderStatus: 'ready' })];
const g = gruposDeRecepcion(items);
revisa('agrupa por prenda y talla, en mayúsculas', g.map(x => `${x.prenda}|${x.talla}|${x.pedidas}`).join(',') === 'JERSEY "BLACK EDITION"|L|1,JERSEY "BLACK EDITION"|M|2,SHORT|10|2', g.map(x => `${x.prenda}|${x.talla}|${x.pedidas}`).join(','));
revisa('lo que ya se recibió no se vuelve a contar', !g.some(x => x.piezas.some(p => p.itemId === 'd1')));
revisa('cada pieza dice de quién es: nombre y número, o la familia', quienDe(items[0]) === 'LEO #7' && quienDe(items[1]) === 'Familia' && quienDe({}) === 'Pedido');
let c = cuentaRecepcion(g, new Set());
revisa('todo llegó: 5 piezas y 3 pedidos completos', c.llegaron === 5 && c.faltan === 0 && c.completos === 3 && c.esperan === 0, JSON.stringify(c));
c = cuentaRecepcion(g, new Set(['b2']));
revisa('falta la L de B: B espera y A y C pasan', c.llegaron === 4 && c.faltan === 1 && c.completos === 2 && c.esperan === 1, JSON.stringify(c));
revisa('el renglón dice "falta 1"', JSON.stringify(estadoDeGrupo(g[0], new Set(['b2']))) === JSON.stringify({ llegaron: 0, falta: 1, completo: false }));
revisa('un renglón completo', estadoDeGrupo(g[1], ['b2']).completo === true);
c = cuentaRecepcion(g, ['c1']);
revisa('una pieza ×2 que no llegó cuenta 2', c.faltan === 2 && c.esperan === 1);
revisa('hoja sin estado por pieza (vieja): cuenta todo', gruposDeRecepcion([{ itemId: 'x', orderId: 'X', description: 'Gorra' }])[0]?.talla === 'Única');
revisa('marcada como faltante antes: lo recuerda', gruposDeRecepcion([it('z', 'Z', { falto: true })])[0].piezas[0].faltaba === true);

// Racha y barra
const E = (submitted_on, status = 'submitted', x = {}) => ({ id: submitted_on, batch_type: 'orders', status, submitted_on, ...x });
revisa('el lunes de la semana', lunesDe('2026-12-25') === '2026-12-21' && lunesDe('2026-12-21') === '2026-12-21' && lunesDe('2026-12-27') === '2026-12-21');
const tres = [E('2026-12-25', 'received'), E('2026-12-18', 'received'), E('2026-12-11', 'received'), E('2026-11-20', 'received')];
revisa('3 viernes seguidos (el hueco corta la racha)', rachaDeCortes(tres, '2026-12-25') === 3, String(rachaDeCortes(tres, '2026-12-25')));
revisa('martes sin corte todavía: no rompe la racha', rachaDeCortes(tres.slice(0, 3).map(e => ({ ...e })).slice(1), '2026-12-22') === 2);
revisa('sábado sin corte esta semana: racha en 0', rachaDeCortes(tres.slice(1), '2026-12-26') === 0);
revisa('mandado en sábado no cuenta a tiempo', rachaDeCortes([E('2026-12-26')], '2026-12-27') === 0);
revisa('cortes de garantía o cancelados no cuentan', rachaDeCortes([{ ...E('2026-12-25'), batch_type: 'warranty' }, E('2026-12-24', 'cancelled')], '2026-12-26') === 0);
let p = pasosDelCorte({ envios: [], hoy: '2026-12-23', porPedir: 3, conFaltas: 1 });
revisa('con faltantes: paso 0 de 4', p.paso === 0 && !p.corte);
p = pasosDelCorte({ envios: [], hoy: '2026-12-23', porPedir: 3, conFaltas: 0 });
revisa('todo revisado: paso 1', p.paso === 1);
p = pasosDelCorte({ envios: [E('2026-12-25')], hoy: '2026-12-25' });
revisa('mandado: paso 2', p.paso === 2 && p.corte?.id === '2026-12-25');
p = pasosDelCorte({ envios: [E('2026-12-25', 'received')], hoy: '2026-12-26', pendientesDe: () => 2 });
revisa('llegó con 2 por entregar: paso 3', p.paso === 3);
p = pasosDelCorte({ envios: [E('2026-12-25', 'received')], hoy: '2026-12-26', pendientesDe: () => 0 });
revisa('todo entregado: 4 de 4', p.paso === 4);
revisa('la barra dice el paso y la racha desde 2', /Esta semana · paso 3 de 4/.test(barraDelCorte({ ...pasosDelCorte({ envios: [E('2026-12-25')], hoy: '2026-12-25' }) }, 3)) && /3 viernes seguidos a tiempo/.test(barraDelCorte({ paso: 2, hechos: [1, 1, 0, 0], nombres: ['a', 'b', 'c', 'd'] }, 3)) && !/seguidos/.test(barraDelCorte({ paso: 2, hechos: [1, 1, 0, 0], nombres: ['a', 'b', 'c', 'd'] }, 1)));
revisa('sin nada hecho dice paso 1 de 4, nunca paso 0', /Esta semana · paso 1 de 4/.test(barraDelCorte(pasosDelCorte({ envios: [], hoy: '2026-12-23', porPedir: 3, conFaltas: 1 }))) && !/paso 0/.test(barraDelCorte(pasosDelCorte({ envios: [], hoy: '2026-12-23' }))));
revisa('corte cerrado lo celebra', /¡Semana cerrada: todo entregado!/.test(barraDelCorte({ paso: 4, hechos: [1, 1, 1, 1], nombres: ['a', 'b', 'c', 'd'] }, 0)));

console.log(fallos ? `✗ ${fallos} de ${corridas} revisiones fallaron` : `✓ Recibir el corte, barra y racha: ${corridas} revisiones`);
process.exit(fallos ? 1 : 0);
