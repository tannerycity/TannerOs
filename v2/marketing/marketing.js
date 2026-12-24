// Resumen de Marketing sin pantalla (se prueba con node).
import { porColumna, vence } from '../ideas/ideas.js';
import { saludDeMarca, hoyToca } from '../patrocinadores/tablero.js';
import { comparaRedes } from '../metricas/metricas.js';

const PRIORIDAD = { alta: 0, media: 1, baja: 2 };

/* Lo que ya se decidió: primero lo vencido, luego lo de prioridad alta. */
export function resumenIdeas(ideas, hoy, max = 3) {
  const c = porColumna(ideas), peso = i => (vence(i.dueDate, hoy, i.status) === 'vencida' ? 0 : 10) + (PRIORIDAD[i.priority] ?? 1);
  const pendientes = [...c.doing, ...c.todo].map((i, n) => [i, n]).sort((a, b) => peso(a[0]) - peso(b[0]) || a[1] - b[1]).map(x => x[0]);
  return { porHacer: c.todo.length, enProceso: c.doing.length, sinDecidir: c.idea.length, primeras: pendientes.slice(0, max),
    vencidas: pendientes.filter(i => vence(i.dueDate, hoy, i.status) === 'vencida').length };
}

/* Un renglón por marca: su aviso más urgente. */
export function resumenMarcas(d, hoy, max = 3) {
  const salud = (d?.sponsors || []).map(s => saludDeMarca(s, { agreements: d.agreements || [], items: d.agreementItems || [], payments: d.payments || [], hoy, etapa: s.stage || s.status }));
  const vistas = new Set(), una = hoyToca(salud).filter(a => !vistas.has(a.marcaId) && vistas.add(a.marcaId));
  return { conNosotros: salud.filter(s => s.conNosotros).length, porAtender: una.length, primeras: una.slice(0, max) };
}

/* Seguidores por negocio, con lo que subió o bajó cada red en el periodo. */
export function resumenRedes(datos, r) {
  if (!datos) return [];
  const c = comparaRedes(datos, r);
  return c.negocios.map((n, i) => ({ k: n, total: c.totales[i].valor,
    redes: c.redes.map(red => ({ t: red.t, ...red.filas[0].celdas[i] })).filter(x => x.valor != null) }));
}
