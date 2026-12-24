// Resumen de Marketing sin pantalla (se prueba con node).
import { reparte } from '../ideas/ideas.js';
import { saludDeMarca, hoyToca } from '../patrocinadores/tablero.js';
import { comparaRedes } from '../metricas/metricas.js';

/* Lo mío va arriba, en el encabezado. En la tarjeta: lo que traen los demás y,
 * si sobra lugar, las que nadie ha tomado. */
export function resumenIdeas(ideas, me, max = 3) {
  const r = reparte(ideas, me);
  return { mias: r.mias.length, primera: r.mias[0] || null, libres: r.libres.length, marcha: r.mias.length + r.marcha.length, hechas: r.hechas.length,
    primeras: [...r.marcha, ...r.libres].slice(0, max) };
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
