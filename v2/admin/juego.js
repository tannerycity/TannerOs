// Pretemporada: dejar listo el club como si fuera un videojuego.
//
// Pedido (24/12/2026): "que sea como un videojuego... que todavía no está a
// punto y que vayas así... con botones grandes, bien fácil, porque si no la
// gente no lo usa". Cada paso de Primeros pasos es un reto; al completarlos
// el club sube de nivel, de Pretemporada a Campeón. Lógica pura: la usan la
// Oficina del club y Primeros pasos, y la prueba qa-juego-club.mjs.
export const PUNTOS_POR_RETO = 100;

// Los niveles van por porcentaje de retos completados (umbral inclusivo).
export const NIVELES = [
  { desde: 0, nombre: 'Pretemporada', lema: 'Tu club apenas está calentando.' },
  { desde: 34, nombre: 'Fase de grupos', lema: 'Ya rueda el balón: sigue sumando.' },
  { desde: 67, nombre: 'Liguilla', lema: 'Faltan los últimos detalles.' },
  { desde: 100, nombre: 'Campeón', lema: 'Tu club está listo para jugar.' },
];

const entero = v => Math.max(0, Math.floor(Number(v) || 0));
export const porcentaje = (hechos, total) => (total > 0 ? Math.floor((100 * Math.min(hechos, total)) / total) : 0);

// Retos en el orden en que se hacen. El primero que falta es "siguiente".
export function retosDe(checks) {
  const lista = Array.isArray(checks) ? checks : [];
  const sig = lista.findIndex(c => c?.status !== 'ready');
  return lista.map((c, i) => ({
    ...c,
    numero: i + 1,
    estado: c?.status === 'ready' ? 'hecho' : i === sig ? 'siguiente' : 'pendiente',
  }));
}

// El marcador: nivel, puntos y cuántos retos faltan para subir.
export function marcadorDe(checks) {
  const retos = retosDe(checks);
  const total = retos.length, hechos = retos.filter(r => r.estado === 'hecho').length;
  const pct = porcentaje(hechos, total);
  let i = 0;
  NIVELES.forEach((n, k) => { if (pct >= n.desde) i = k; });
  // Un club sin retos no es campeón de nada: se queda en Pretemporada.
  if (!total) i = 0;
  const prox = total ? NIVELES[i + 1] : null;
  let faltanParaSubir = 0;
  if (prox) { let h = hechos; while (h < total && porcentaje(h, total) < prox.desde) h++; faltanParaSubir = h - hechos; }
  return {
    total, hechos, pct,
    nivel: i + 1, nombre: NIVELES[i].nombre, lema: NIVELES[i].lema,
    campeon: total > 0 && hechos >= total,
    puntos: hechos * PUNTOS_POR_RETO, puntosMax: total * PUNTOS_POR_RETO,
    proximo: prox ? { nombre: prox.nombre, faltan: faltanParaSubir } : null,
    siguiente: retos.find(r => r.estado === 'siguiente') || null,
    retos,
  };
}

// Texto corto de lo que falta para subir: "1 reto para Liguilla".
export function textoSubir(m) {
  if (!m?.proximo) return '';
  const n = entero(m.proximo.faltan);
  return `${n} ${n === 1 ? 'reto' : 'retos'} para ${m.proximo.nombre}`;
}

// La celebración sale una sola vez por club (se recuerda en este aparato).
export function tocaCelebrar(m, org, guardado) {
  if (!m?.campeon || !org) return false;
  return guardado?.getItem?.(`tos-campeon-${org}`) !== '1';
}
export function yaCelebrado(org, guardado) {
  try { guardado?.setItem?.(`tos-campeon-${org}`, '1'); } catch (_) {}
}

// Misiones (v2/admin/mision.js): con qué vista arranca una pantalla. Si a
// algún paso le falta algo, el recorrido empieza en ese paso; si todo está
// listo, se abre el tablero para cambiar lo que se quiera.
export function arranque(pasos) {
  const i = pasos.findIndex(p => !seguro(() => p.listo?.(), false));
  return i === -1 ? { vista: 'tablero', paso: 0 } : { vista: 'recorrido', paso: i };
}
export function cuantosListos(pasos) { return pasos.filter(p => seguro(() => p.listo?.(), false)).length; }
export function seguro(fn, defecto) { try { return fn(); } catch (_) { return defecto; } }

