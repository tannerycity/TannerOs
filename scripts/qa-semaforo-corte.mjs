// El semáforo del corte del viernes (24/12/2026): qué le falta a cada pedido.
import { faltantesDePedido, semaforoDelCorte } from '../v2/pedidos/semaforo.js';

let fallos = 0, corridas = 0;
function revisa(nombre, ok, detalle) { corridas++; if (!ok) { fallos++; console.error(` - ${nombre}${detalle ? `\n   ${detalle}` : ''}`); } }

const jersey = (x = {}) => ({ description: 'Jersey "Pink Cantera" - Away Edition', talla: 'M', manga: 'corta', ...x });
revisa('un jersey con talla y manga está listo', faltantesDePedido([jersey()]).length === 0);
revisa('sin nombre ni número también está listo (son opcionales)', faltantesDePedido([jersey({ nombre: '', numero: '' })]).length === 0);
revisa('jersey sin talla: lo dice con el diseño', JSON.stringify(faltantesDePedido([jersey({ talla: '' })])) === JSON.stringify(['Falta la talla del jersey Pink Cantera']), JSON.stringify(faltantesDePedido([jersey({ talla: '' })])));
revisa('jersey sin manga: lo dice', faltantesDePedido([jersey({ manga: null })]).includes('Falta la manga del jersey Pink Cantera'));
revisa('short sin talla: "Falta la talla del short"', JSON.stringify(faltantesDePedido([{ description: 'Short', talla: '' }])) === JSON.stringify(['Falta la talla del short']));
revisa('gorra o calcetas sin talla no detienen el corte', faltantesDePedido([{ description: 'The Tanner Cap' }, { description: 'Par de calcetas' }]).length === 0);
revisa('lo repetido se dice una vez', faltantesDePedido([{ description: 'Short' }, { description: 'Short' }]).length === 1);
revisa('sin piezas o datos raros no truena', faltantesDePedido().length === 0 && faltantesDePedido(null).length === 0 && faltantesDePedido([null]).length === 0);
revisa('playera de entrenamiento con talla: lista, sin pedir manga', faltantesDePedido([{ description: 'Playera de entrenamiento', talla: 'M' }]).length === 0);
revisa('sudadera sin talla: lo dice', JSON.stringify(faltantesDePedido([{ description: 'Sudadera del club' }])) === JSON.stringify(['Falta la talla de Sudadera del club']));
revisa('número que no es número ("no a"): lo dice', faltantesDePedido([jersey({ numero: 'no a' })]).includes('El número «no a» no es un número'));
revisa('número 0 a 999 está bien', faltantesDePedido([jersey({ numero: '7' }), jersey({ numero: '100' })]).length === 0);
const s = semaforoDelCorte([{ id: 'a' }, { id: 'b' }, { id: 'c' }], o => o.id === 'b' ? [jersey({ talla: '' })] : [jersey()]);
revisa('el corte separa listos y con faltantes', s.listos.length === 2 && s.conFaltas.length === 1 && s.conFaltas[0].pedido.id === 'b' && !s.todoListo);
revisa('todo listo cuando nadie debe nada', semaforoDelCorte([{ id: 'a' }], () => [jersey()]).todoListo);

console.log(fallos ? `Semáforo del corte FAILED · ${fallos} de ${corridas}` : `Semáforo del corte OK · ${corridas} casos: talla, manga, opcionales y listos contra faltantes`);
process.exit(fallos ? 1 : 0);
