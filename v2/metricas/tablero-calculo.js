/* LAS CUENTAS DEL TABLERO (29/12/2026), sin pantalla: scripts/qa-tablero.mjs.
 * Un día sin dato es null, nunca cero; y sólo se compara con periodos completos. */
import { haceCuanto } from './decidir-calculo.js';
import { suma, serie, ultimo, cambio, comparaRedes } from './metricas.js';
const DIA = 864e5, iso = d => new Date(d).toISOString().slice(0, 10), t12 = d => Date.parse(`${d}T12:00:00Z`);
export const masDias = (d, n) => iso(t12(d) + n * DIA);

/* Qué fuentes suman en cada número de redes. */
export const REDES = Object.freeze({ instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' });
export const DE_REDES = Object.freeze({
  seguidores: { t: 'Seguidores', partes: { instagram: 'seguidores', facebook: 'seguidores' }, ultimo: true },
  vistas: { t: 'Te vieron', partes: { instagram: 'alcance', facebook: 'visualizaciones' } },
  interacciones: { t: 'Interacciones', partes: { facebook: 'interacciones' } },
  nuevos: { t: 'Seguidores nuevos', partes: { instagram: 'nuevos_seguidores' } }
});
const partesDe = (k, red) => Object.entries(DE_REDES[k].partes).filter(([f]) => !red || f === red);

/* La suma de varias fuentes por día: si a una le falta el día, ese día no se dibuja. */
export function serieRedes(filas, negocio, k, desde, hasta, red = '') {
  const s = partesDe(k, red).map(([f, m]) => serie(filas, f, negocio, m, desde, hasta)).filter(x => x.some(p => p.valor != null));
  if (!s.length) return [];
  return s[0].map((p, i) => ({ dia: p.dia, valor: s.every(x => x[i].valor != null) ? s.reduce((n, x) => n + x[i].valor, 0) : null }));
}
export function numeroRedes(datos, negocio, k, r, { red = '', manuales = [] } = {}) {
  const filas = datos.filas || [];
  if (DE_REDES[k].ultimo) {
    const c = comparaRedes(datos, r, manuales), i = c.negocios.indexOf(negocio); if (i < 0) return { valor: null };
    const cel = c.redes.filter(x => !red || x.k === red).map(x => x.filas.find(f => /^(seguidores|tiktok_seguidores)/.test(f.k))?.celdas[i]).filter(x => x?.valor != null);
    const dif = cel.filter(x => x.diferencia != null);
    return { valor: cel.length ? cel.reduce((n, x) => n + x.valor, 0) : null, diferencia: dif.length ? dif.reduce((n, x) => n + x.diferencia, 0) : null, desde: dif.map(x => x.desde).sort().at(-1) || null };
  }
  const p = partesDe(k, red), a = p.map(([f, m]) => suma(filas, f, negocio, m, r.desde, r.hasta)).filter(x => x.valor != null), b = p.map(([f, m]) => suma(filas, f, negocio, m, r.antesDesde, r.antesHasta)).filter(x => x.valor != null);
  const tot = l => l.length ? l.reduce((n, x) => n + x.valor, 0) : null;
  return { valor: tot(a), cambio: a.length === b.length ? cambio(tot(a), tot(b), Math.min(...b.map(x => x.dias)), r.dias) : null };
}
/* Seguidores por red, para la dona. */
export function porRed(datos, negocios, r, manuales = []) {
  return Object.entries(REDES).map(([k, t]) => ({ k, t, valor: negocios.reduce((n, g) => n + (numeroRedes(datos, g, 'seguidores', r, { red: k, manuales }).valor || 0), 0) }));
}
/* Promedio por día de la semana. Con menos de 3 semanas sería casualidad. */
export const DIAS = Object.freeze(['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']);
export function porDiaDeSemana(series) {
  const con = series.filter(s => s.length); if (!con.length || con.every(s => s.filter(p => p.valor != null).length < 21)) return null;
  const v = DIAS.map((t, i) => { const m = con.map(s => s.filter(p => p.valor != null && (new Date(t12(p.dia)).getUTCDay() + 6) % 7 === i)).filter(x => x.length).map(x => x.reduce((n, p) => n + p.valor, 0) / x.length); return { t, valor: m.length ? m.reduce((a, b) => a + b, 0) : null }; });
  const max = Math.max(...v.map(x => x.valor || 0));
  return v.map(x => ({ ...x, fuerte: max > 0 && x.valor === max }));
}
export const conteo = (l, desde, hasta) => Array.isArray(l) ? l.filter(x => x.dia >= desde && x.dia <= hasta).reduce((n, x) => n + Number(x.n || 0), 0) : null;
/* Altas y prospectos: por día si son 7; si no, por semana contada hacia atrás. */
export function porTramos(lista, r, valor = 'n') {
  const paso = r.dias <= 7 ? 1 : 7, n = Math.ceil(r.dias / paso), out = [];
  for (let i = n - 1; i >= 0; i--) { const hasta = masDias(r.hasta, -i * paso), inicio = masDias(hasta, 1 - paso), desde = inicio < r.desde ? r.desde : inicio; out.push({ desde, hasta, valor: (lista || []).filter(x => x.dia >= desde && x.dia <= hasta).reduce((s, x) => s + Number(x[valor] || 0), 0) }); }
  return out;
}
export const activos = (personas, ahora = new Date()) => (personas || []).filter(p => haceCuanto(p.ultima, ahora).estado === 'activo').length;
export { ultimo };
