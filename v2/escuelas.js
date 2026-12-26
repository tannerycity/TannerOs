/* ESCUELAS (26/12/2026) · cuenta escuelas, no maneras de escribirlas.
 * Cada familia la captura a mano: "Lux" e "Instituto Lux", "Benito juarez" y
 * "Benito Juárez". Aquí se juntan al leer; la ficha del jugador no se toca.
 *   - No importan mayúsculas, acentos ni "la", "de", "prof.".
 *   - "Lux" se junta con "Instituto Lux" sólo si no hay también un "Colegio
 *     Lux": con dos posibles no se adivina.
 *   - "Todavía no entra", "Kinder" o ".." no son una escuela. */
export const llano = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const pegado = (s) => llano(s).replace(/ /g, '');
const TIPOS = new Set(['instituto', 'colegio', 'primaria', 'secundaria', 'preparatoria', 'preescolar', 'kinder', 'guarderia', 'liceo']);
const RELLENO = new Set(['la', 'el', 'los', 'las', 'de', 'del', 'y', 'prof', 'profesor', 'profesora', 'escuela', 'esc']);
const NO_VA = /\b(todavia|aun) no\b|\bno (va|entra|asiste|estudia|aplica)\b|^(ninguna|na|n a)$|\bhome ?school\b|\ben casa\b/;

export function leeEscuela(texto) {
  const t = llano(texto).replace(/\bjardin de ninos\b/g, 'kinder');
  if (!/[a-z]{2}/.test(t)) return { clase: 'sin' };
  if (NO_VA.test(t)) return { clase: 'noVa' };
  const p = t.split(' '), base = p.filter((x) => !TIPOS.has(x) && !RELLENO.has(x)).join(' ');
  return base ? { clase: 'escuela', base, tipo: p.find((x) => TIPOS.has(x)) || '' } : { clase: 'sinNombre' };
}
const limpio = (s) => { const t = String(s).trim().replace(/\s+/g, ' '); return t === t.toLowerCase() || t === t.toUpperCase() ? t.toLowerCase().replace(/(^|\s)(\S)(?=\S{3,})/g, (_, a, b) => a + b.toUpperCase()).replace(/^\S/, (b) => b.toUpperCase()) : t; };
// La mejor escrita: con su tipo, con acentos y con mayúsculas.
const puntos = (s) => (leeEscuela(s).tipo ? 100 : 0) + (s.match(/[áéíóúñÁÉÍÓÚÑ]/g) || []).length * 10 + (s.match(/(^|\s)[A-ZÁÉÍÓÚÑ]/g) || []).length;

/* `activos` son los que se cuentan; `todos` sólo ayuda a escoger el nombre. */
/* `catalogo` ([{name, keys}] de v2_schools) manda sobre todo lo anterior; lo que
 * no está ahí sale en `nuevas`, para que el club lo escriba bien una vez. */
export function cuentaEscuelas(activos, todos = activos, catalogo = null) {
  if (catalogo) {
    const buena = new Map(catalogo.flatMap((c) => [c.name, ...(c.keys || [])].map((k) => [pegado(k), c.name])));
    const conNombre = (p) => ({ ...p, escrito: p.school, school: buena.get(pegado(p.school)) || p.school });
    activos = activos.map(conNombre); todos = todos.map(conNombre);
  }
  const tipos = new Map(), nombres = new Map();
  const lee = (p) => leeEscuela(p.school);
  for (const p of todos) { const e = lee(p); if (e.tipo && e.base) tipos.set(e.base, (tipos.get(e.base) || new Set()).add(e.tipo)); }
  const clave = (e) => { const t = tipos.get(e.base); return `${e.tipo || (t?.size === 1 ? [...t][0] : '')}|${e.base}`; };
  for (const p of todos) { const e = lee(p); if (e.clase !== 'escuela') continue; const k = clave(e), n = limpio(p.school), a = nombres.get(k); if (!a || puntos(n) > puntos(a)) nombres.set(k, n); }
  const n = new Map(), escritos = new Map(), r = { sin: 0, noVa: 0, sinNombre: 0 };
  for (const p of activos) { const e = lee(p); if (e.clase !== 'escuela') { r[e.clase] += 1; continue; } const k = clave(e); n.set(k, (n.get(k) || 0) + 1); escritos.set(k, (escritos.get(k) || new Set()).add(p.escrito || p.school)); }
  const lista = [...n].map(([k, c]) => ({ nombre: nombres.get(k), n: c, escritos: [...escritos.get(k)] })).sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, 'es'));
  const oficiales = new Set((catalogo || []).map((c) => c.name));
  return { nuevas: catalogo ? lista.filter((e) => !oficiales.has(e.nombre)) : [], faltan: activos.filter((p) => ['sin', 'sinNombre'].includes(lee(p).clase)), sin: r.sin + r.sinNombre, noVa: r.noVa, distintas: lista.length, con: lista.reduce((s, e) => s + e.n, 0), lista };
}
