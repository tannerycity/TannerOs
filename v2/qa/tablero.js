/* TABLERO DE QA · la lógica, sin pantalla (26/12/2026).
 *
 * Presidencia: "un tablero de QA profesional". Un tablero sirve si contesta en
 * cinco segundos: ¿puedo publicar?, ¿qué está roto?, ¿desde cuándo? Por eso el
 * veredicto no sale de cualquier revisión: la rápida (9 pruebas) puede decir
 * que algo truena, pero nunca que todo está listo. Para "Apto" hace falta la
 * esencial o la completa, y de hoy. */
export const VIGENCIA_H = 24;
export const VEREDICTOS = Object.freeze({
  apto: { titulo: 'Apto para publicar', nivel: 'passed' },
  observado: { titulo: 'Apto con observaciones', nivel: 'warning' },
  noapto: { titulo: 'No apto para publicar', nivel: 'failed' },
  vencido: { titulo: 'Falta probar lo esencial', nivel: 'skipped' }
});
const deFondo = r => r.suite === 'critical' || r.suite === 'full';
const fecha = r => new Date(r.startedAt).getTime() || 0;
/* `corridas`: de la más nueva a la más vieja. */
export function veredicto(corridas = [], ahora = Date.now()) {
  const da = (clave, razon, run = null) => ({ clave, ...VEREDICTOS[clave], razon, run });
  const xs = [...corridas].sort((a, b) => fecha(b) - fecha(a)), fondo = xs.find(deFondo), ultima = xs[0];
  if (!ultima) return da('vencido', 'Todavía no hay revisiones guardadas.');
  // Una falla de la revisión rápida, si es más nueva, también detiene.
  const rota = [ultima, fondo].find(r => r?.status === 'failed');
  if (rota && (rota === ultima || ahora - fecha(rota) <= VIGENCIA_H * 36e5)) return da('noapto', `${Number(rota.failed || 0)} ${Number(rota.failed) === 1 ? 'bloqueante' : 'bloqueantes'} en la última revisión${rota === ultima ? '' : ' esencial'}.`, rota);
  if (!fondo) return da('vencido', 'La revisión rápida pasó, pero no cubre los flujos esenciales.', ultima);
  if (ahora - fecha(fondo) > VIGENCIA_H * 36e5) return da('vencido', `La última revisión esencial es de ${hace(fecha(fondo), ahora)}.`, fondo);
  const w = Number(fondo.warnings || 0);
  return w ? da('observado', `Sin bloqueantes; ${w} ${w === 1 ? 'punto pide' : 'puntos piden'} atención.`, fondo) : da('apto', 'Lo esencial pasó sin bloqueantes ni pendientes.', fondo);
}
export function hace(t, ahora = Date.now()) {
  const m = Math.max(0, Math.round((ahora - t) / 6e4));
  if (m < 1) return 'hace un momento'; if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60); if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24); return d === 1 ? 'hace 1 día' : `hace ${d} días`;
}
/* Las omitidas no cuentan ni a favor ni en contra. */
export function porcentaje(r) { const n = Number(r.passed || 0) + Number(r.failed || 0) + Number(r.warnings || 0); return n ? Math.floor(Number(r.passed || 0) / n * 100) : null; }

/* Las pantallas reales (menú) agrupadas en los módulos de Calidad. */
const GRUPO = Object.freeze({ inicio: 'home', club: 'club', direccion: 'club', becas: 'club', cumpleanos: 'club', staff: 'club', encuestas: 'club', jugadores: 'players', asistencia: 'attendance', prospectos: 'prospects', scouting: 'scouting', visorias: 'scouting',
  tienda: 'commerce', catalogo: 'commerce', preventas: 'commerce', taquilla: 'cashier', dinero: 'finance', contabilidad: 'finance', finanzas: 'finance', patrocinadores: 'sponsors', academias: 'academies', cursosVerano: 'programs', utileria: 'equipment',
  calendario: 'calendar', usuarios: 'users', invitaciones: 'users', candidatos: 'users', estacionamiento: 'parking', partidos: 'sport', convocatoria: 'sport', formacion: 'sport', live: 'live', admin: 'admin', cambios: 'admin', ideas: 'admin', marketing: 'admin', metricas: 'admin', qa: 'qa' });
export function saludPorModulo(filas) {
  const out = {};
  for (const f of Array.isArray(filas) ? filas : []) {
    const k = GRUPO[f.module]; if (!k) continue;
    const o = out[k] ||= { cargas: 0, suma: 0, errores: 0, lentas: 0 }, n = Number(f.loads || 0);
    o.cargas += n; o.suma += n * Number(f.avgMs || 0); o.errores += Number(f.errors || 0); o.lentas += Number(f.slow || 0);
  }
  for (const o of Object.values(out)) o.ms = o.cargas ? Math.round(o.suma / o.cargas) : null;
  return out;
}
