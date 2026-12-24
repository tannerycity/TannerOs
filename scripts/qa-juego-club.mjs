/* PRETEMPORADA · el club como videojuego (v2/admin/juego.js)
 *
 * Técnicas ISTQB:
 *   · Valores frontera de nivel con 6 retos: 1→17% (Pretemporada), 2→33%
 *     (Pretemporada, justo debajo de 34), 3→50% (Fase de grupos), 4→66%
 *     (Fase de grupos, justo debajo de 67), 5→83% (Liguilla), 6→100% (Campeón).
 *   · Particiones: sin retos, todos pendientes, mezcla, todos hechos.
 *   · Tabla de decisión de la celebración: campeón × ya celebrado.
 */
import { marcadorDe, retosDe, textoSubir, tocaCelebrar, yaCelebrado, porcentaje, NIVELES } from '../v2/admin/juego.js';

let ok = 0; const fallas = [];
const revisa = (n, c, d = '') => (c ? ok++ : fallas.push(`${n}${d ? ` · ${d}` : ''}`));
const checks = (hechos, total = 6) => Array.from({ length: total }, (_, i) => ({ code: `c${i}`, label: `Reto ${i + 1}`, status: i < hechos ? 'ready' : 'warning' }));

// Fronteras de nivel con 6 retos
const esperado = ['Pretemporada', 'Pretemporada', 'Pretemporada', 'Fase de grupos', 'Fase de grupos', 'Liguilla', 'Campeón'];
for (let h = 0; h <= 6; h++) {
  const m = marcadorDe(checks(h));
  revisa(`[nivel] ${h}/6 → ${esperado[h]}`, m.nombre === esperado[h], `${m.pct}% ${m.nombre}`);
}
revisa('[frontera] 33% sigue en Pretemporada y 34% ya es Fase de grupos', NIVELES.find(n => n.nombre === 'Fase de grupos').desde === 34 && marcadorDe(checks(2)).pct === 33);
revisa('[frontera] 66% sigue en Fase de grupos (Liguilla empieza en 67)', marcadorDe(checks(4)).pct === 66 && marcadorDe(checks(4)).nombre === 'Fase de grupos');
revisa('[frontera] 99% no es Campeón', marcadorDe(checks(99, 100)).nombre === 'Liguilla' && !marcadorDe(checks(99, 100)).campeon);
revisa('[frontera] 100% es Campeón', marcadorDe(checks(100, 100)).campeon && marcadorDe(checks(100, 100)).nivel === 4);

// Puntos y siguiente reto
const m3 = marcadorDe(checks(3));
revisa('[puntos] 100 por reto hecho', m3.puntos === 300 && m3.puntosMax === 600);
revisa('[siguiente] es el primero que falta', m3.siguiente?.code === 'c3' && m3.siguiente.numero === 4);
revisa('[siguiente] solo hay uno', m3.retos.filter(r => r.estado === 'siguiente').length === 1);
const salteado = retosDe([{ status: 'ready' }, { status: 'warning' }, { status: 'ready' }, { status: 'blocker' }]);
revisa('[siguiente] con huecos, toma el primer hueco y los demás quedan pendientes', salteado.map(r => r.estado).join() === 'hecho,siguiente,hecho,pendiente');

// Cuánto falta para subir
revisa('[subir] 2/6 → 1 reto para Fase de grupos', textoSubir(marcadorDe(checks(2))) === '1 reto para Fase de grupos', textoSubir(marcadorDe(checks(2))));
revisa('[subir] 0/6 → 3 retos para Fase de grupos', textoSubir(marcadorDe(checks(0))) === '3 retos para Fase de grupos', textoSubir(marcadorDe(checks(0))));
revisa('[subir] 5/6 → 1 reto para Campeón', textoSubir(marcadorDe(checks(5))) === '1 reto para Campeón');
revisa('[subir] campeón no tiene a dónde subir', textoSubir(marcadorDe(checks(6))) === '' && marcadorDe(checks(6)).siguiente === null);

// Particiones raras
const vacio = marcadorDe([]);
revisa('[vacío] sin retos: Pretemporada, 0%, no campeón y sin división entre cero', vacio.nombre === 'Pretemporada' && vacio.pct === 0 && !vacio.campeon && vacio.proximo === null);
revisa('[vacío] null no truena', marcadorDe(null).total === 0);
revisa('[porcentaje] nunca pasa de 100', porcentaje(9, 6) === 100 && porcentaje(0, 0) === 0);

// Celebración: una sola vez por club
const mem = new Map(); const guardado = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
const camp = marcadorDe(checks(6));
revisa('[celebrar] no campeón → no', !tocaCelebrar(marcadorDe(checks(5)), 'o1', guardado));
revisa('[celebrar] campeón por primera vez → sí', tocaCelebrar(camp, 'o1', guardado));
yaCelebrado('o1', guardado);
revisa('[celebrar] campeón ya celebrado → no', !tocaCelebrar(camp, 'o1', guardado));
revisa('[celebrar] otro club sí celebra', tocaCelebrar(camp, 'o2', guardado));
revisa('[celebrar] sin almacenamiento no truena', tocaCelebrar(camp, 'o1', null) && (yaCelebrado('o1', { setItem() { throw new Error('lleno'); } }), true));

for (const f of fallas) console.error(` - ${f}`);
console.log(fallas.length ? `Juego del club FAILED · ${fallas.length} de ${ok + fallas.length}`
  : `Juego del club OK · ${ok} revisiones: niveles en sus fronteras (33/34, 66/67, 99/100), puntos, siguiente reto, cuánto falta y celebración única`);
process.exit(fallas.length ? 1 : 0);
