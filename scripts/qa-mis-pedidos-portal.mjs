/* MIS PEDIDOS EN EL PORTAL (24/12/2026, h142).
 *   · en curso: lo no entregado y lo entregado hace menos de 7 días;
 *   · historial: todo lo entregado, lo más reciente primero;
 *   · la fecha corta en español y nada se rompe con datos vacíos.
 */
import { separaPedidos, fechaDePedido as fechaCorta, avanceDePedido } from '../v2/familias/inicio.js';

const casos = [];
const revisa = (n, ok, d = '') => casos.push({ n, ok, d });
const hoy = new Date('2026-12-24T12:00:00-06:00');
const dias = n => new Date(hoy.getTime() - n * 864e5).toISOString();
const L = [
  { id: 'a', stage: 'con_proveedor', createdAt: dias(10) },
  { id: 'b', stage: 'entregado', createdAt: dias(40), deliveredAt: dias(2) },
  { id: 'c', stage: 'entregado', createdAt: dias(90), deliveredAt: dias(60) },
  { id: 'd', stage: 'para_entregar', createdAt: dias(20) },
  { id: 'e', stage: 'entregado', createdAt: dias(30), deliveredAt: dias(20) }
];
const { enCurso, historial } = separaPedidos(L, hoy);
revisa('en curso: lo no entregado y lo recién entregado', enCurso.map(o => o.id).join() === 'a,b,d', enCurso.map(o => o.id).join());
revisa('historial: todo lo entregado, lo más reciente primero', historial.map(o => o.id).join() === 'b,e,c', historial.map(o => o.id).join());
revisa('sin pedidos: listas vacías', (r => !r.enCurso.length && !r.historial.length)(separaPedidos(null, hoy)));
revisa('entregado = último paso', avanceDePedido({ stage: 'entregado' }).paso === 4 && /Entregado/.test(avanceDePedido({ stage: 'entregado' }).titulo));
revisa('fecha corta en español', /^2\d? dic 2026$/.test(fechaCorta('2026-12-22T18:00:00Z')), fechaCorta('2026-12-22T18:00:00Z'));
revisa('fecha inválida: vacía', fechaCorta('x') === '' && fechaCorta(null) === '');

const fallas = casos.filter(c => !c.ok);
for (const c of casos) console.log(`${c.ok ? 'OK   ' : 'FALLA'} ${c.n}${c.ok ? '' : ` · ${c.d}`}`);
if (fallas.length) { console.error(`\nMis pedidos FALLÓ · ${fallas.length} de ${casos.length}`); process.exit(1); }
console.log(`\nMis pedidos OK · ${casos.length} casos: en curso, historial, recién entregado y fechas`);
