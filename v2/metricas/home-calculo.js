/* Los números de Home (h173), sin pantalla: se prueban solos en
   scripts/qa-home-metricas.mjs. Cuenta visitas y toques, nunca personas. */
export const BOTONES = Object.freeze([
  ['familias', 'Ya soy familia Tanner'], ['inscribir', 'Quiero inscribir a mi hijo'], ['calendario', 'Calendario'], ['tienda', 'Tienda'],
  ['reglamento', 'Reglamento'], ['whatsapp', 'WhatsApp'], ['entreno', 'Próximo entrenamiento'], ['staff', 'Staff'], ['trabaja', 'Trabaja en Tannery'], ['redes', 'Redes sociales']
]);
export const QUIENES = Object.freeze([['todos', 'Todos'], ['sin_sesion', 'Sin sesión'], ['familia', 'Familias'], ['staff', 'Staff']]);
export const total = (d, evento, { quien = 'todos', aparato = null } = {}) => (d?.toques || [])
  .filter(t => t.evento === evento && (quien === 'todos' || t.quien === quien) && (!aparato || t.aparato === aparato))
  .reduce((s, t) => s + Number(t.total || 0), 0);
export const porCien = (n, visitas) => visitas > 0 ? Math.round((n / visitas) * 100) : null;
export function ranking(d, quien = 'todos') {
  const visitas = total(d, 'visita', { quien });
  return BOTONES.map(([k, t]) => { const n = total(d, k, { quien }); return { k, t, n, porCien: porCien(n, visitas) }; }).sort((a, b) => b.n - a.n);
}
/* Sólo se compara si el periodo anterior se midió completo. */
export function cambioHome(d, evento) {
  if (!d?.midiendoDesde) return null;
  const antesDesde = new Date(`${d.desde}T12:00:00Z`); antesDesde.setUTCDate(antesDesde.getUTCDate() - d.dias);
  if (d.midiendoDesde > antesDesde.toISOString().slice(0, 10)) return null;
  const antes = Number(d.antes?.[evento] || 0);
  return antes ? Math.round(((total(d, evento) - antes) / antes) * 100) : null;
}
/* Un valor por día; los días medidos sin visitas son 0, los de antes de medir no existen. */
export function serieVisitas(d) {
  if (!d?.midiendoDesde) return [];
  const m = new Map((d.visitas || []).map(v => [v.dia, Number(v.valor)])), out = [];
  for (let f = new Date(`${d.desde > d.midiendoDesde ? d.desde : d.midiendoDesde}T12:00:00Z`); f.toISOString().slice(0, 10) <= d.hasta; f.setUTCDate(f.getUTCDate() + 1)) {
    const dia = f.toISOString().slice(0, 10); out.push({ dia, valor: m.get(dia) || 0 });
  }
  return out;
}
