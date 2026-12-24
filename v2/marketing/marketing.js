// Cómo vamos (inicio de Marketing) sin pantalla: se prueba con node.
import { reparte } from '../ideas/ideas.js';
import { saludDeMarca, hoyToca } from '../patrocinadores/tablero.js';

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

/* ---------- Lo que está pasando ----------
 * Mismas reglas que Métricas: sin dato queda null (nunca 0) y sólo se compara
 * una semana con otra si las dos están medidas. */
const DIA = 864e5;
export const masDias = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10);
const num = n => new Intl.NumberFormat('es-MX').format(Math.round(n));
const filasDe = (d, fuente, negocio, metrica) => (d?.filas || []).filter(f => f.fuente === fuente && f.negocio === negocio && f.metrica === metrica).sort((a, b) => a.dia < b.dia ? -1 : 1);
export const conectado = (d, fuente, negocio) => (d?.cuentas || []).some(c => c.fuente === fuente && c.negocio === negocio);

/* Bloques de 7 días que terminan en el último día medido: Instagram y Google
 * tardan un par de días en entregar, y una semana a medias parecería caída. */
export function semanas(d, fuente, negocio, metrica, n = 8) {
  const filas = filasDe(d, fuente, negocio, metrica); if (!filas.length) return [];
  const fin = filas.at(-1).dia, out = [];
  for (let i = n - 1; i >= 0; i--) {
    const hasta = masDias(fin, -7 * i), desde = masDias(hasta, -6), xs = filas.filter(f => f.dia >= desde && f.dia <= hasta);
    out.push({ desde, hasta, valor: xs.length >= 6 ? xs.reduce((s, f) => s + Number(f.valor || 0), 0) : null });
  }
  while (out.length && out[0].valor == null) out.shift();
  return out;
}
/* Contra la semana anterior. Con muy poquito, un porcentaje engaña: no se da. */
export function contraAnterior(s) {
  const a = s.at(-1)?.valor ?? null, b = s.at(-2)?.valor ?? null;
  if (a == null || b == null) return { valor: a, antes: b, cambio: null };
  return { valor: a, antes: b, cambio: b >= 50 ? Math.round((a - b) / b * 100) : null };
}
export function titular(s, nombre) {
  const c = contraAnterior(s);
  if (c.valor == null) return { t: `Todavía no hay datos de ${nombre}`, tono: 'igual' };
  if (c.valor < 50) return { t: `Casi nadie vio a ${nombre} esta semana`, tono: 'baja' };
  if (c.cambio == null) return { t: `Así vieron a ${nombre} esta semana`, tono: 'igual' };
  if (c.cambio >= 100) return { t: `A ${nombre} lo vieron más del doble`, tono: 'sube' };
  if (c.cambio >= 5) return { t: `A ${nombre} lo vieron ${c.cambio}% más`, tono: 'sube' };
  if (c.cambio <= -5) return { t: `A ${nombre} lo vieron ${-c.cambio}% menos`, tono: 'baja' };
  return { t: `A ${nombre} lo vieron igual que la semana pasada`, tono: 'igual' };
}

/* Instagram + Facebook, día a día. Suma cuentas, no personas. Empieza cuando
 * ya se miden todas las redes conectadas, para no inventar un brinco. */
export function seguidores(d, negocio, dias = 28) {
  const redes = ['instagram', 'facebook'].map(f => filasDe(d, f, negocio, 'seguidores')).filter(x => x.length); if (!redes.length) return null;
  const inicio = redes.map(x => x[0].dia).sort().at(-1), fin = redes.map(x => x.at(-1).dia).sort().at(-1), serie = [];
  for (let dia = inicio; dia <= fin; dia = masDias(dia, 1)) serie.push({ dia, valor: redes.reduce((s, x) => s + Number(x.filter(f => f.dia <= dia).at(-1).valor), 0) });
  const base = serie.filter(p => p.dia <= masDias(fin, -dias)).at(-1) || serie[0];
  return { total: serie.at(-1).valor, diferencia: serie.length > 1 ? serie.at(-1).valor - base.valor : null, desde: base.dia, serie };
}

/* Últimos 28 días contra los 28 anteriores: el registro es del club, hoy incluido. */
export function llegaron(d, hoy, dias = 28) {
  const n = (l, a, b) => (l || []).filter(x => x.dia >= a && x.dia <= b).reduce((s, x) => s + Number(x.n || 0), 0), a = masDias(hoy, 1 - dias), b = masDias(a, -dias);
  const fila = (k, t, l) => ({ k, t, ahora: n(l, a, hoy), antes: n(l, b, masDias(a, -1)) });
  const filas = [fila('prospectos', 'Prospectos', d?.prospectos), fila('inscritos', 'Inscritos', d?.inscripciones)], p = filas[0];
  const t = !p.ahora && !p.antes ? 'Sin prospectos nuevos' : p.ahora > p.antes ? 'Llegan más prospectos' : p.ahora < p.antes ? 'Llegan menos prospectos' : 'Llegan los mismos prospectos';
  return { titulo: t, filas };
}
export function google(s) {
  const c = contraAnterior(s);
  if (c.valor == null || c.antes == null) return 'Te buscan en Google';
  return c.valor > c.antes * 1.05 ? 'Te buscan más en Google' : c.valor < c.antes * .95 ? 'Te buscan menos en Google' : 'Te buscan igual en Google';
}
export { num };
