// Beneficios sin pantalla (se prueba con node): agrupa, cuenta y pone en palabras
// el historial. Los permisos y los conteos por mes los decide la base (h186).
const mes = v => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(v)).slice(0, 7);
export const fechaHora = v => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(v));
export const dia = v => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Mexico_City' }).format(new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? `${v}T18:00:00Z` : v));
export function resumen(d, ahora = new Date()) {
  const usos = d.uses.filter(u => !u.voidedAt && mes(u.at) === mes(ahora));
  return { activos: d.benefits.filter(b => b.live).length, enviadas: d.cards.filter(c => c.valid && c.sentAt).length, tarjetas: d.cards.filter(c => c.valid).length, usos: usos.length };
}
export const agotado = b => !!b.total && b.uses >= b.total;
export function estadoDe(b, hoy) {
  if (!b.active) return 'Apagado';
  if (b.endsOn && b.endsOn < hoy) return 'Terminó';
  if (agotado(b)) return 'Agotado';
  if (b.startsOn > hoy) return `Empieza el ${dia(b.startsOn)}`;
  return b.live ? 'Activo' : 'No sale en la tarjeta';
}
/* Filtros como en Jugadores: marca y estado a la vista, lo demás en la hoja. */
export const ESTADOS = { activos: 'Activos', agotados: 'Agotados', terminados: 'Terminados', apagados: 'Apagados' };
export const grupoDe = (b, hoy) => ({ Apagado: 'apagados', Agotado: 'agotados', Terminó: 'terminados' })[estadoDe(b, hoy)] || 'activos';
export const pasa = (b, f, hoy, sin = '') => (sin === 'marca' || !f.marca || b.sponsorId === f.marca) && (sin === 'estado' || !f.estado || grupoDe(b, hoy) === f.estado)
  && (sin === 'tipo' || !f.tipo || (b.kind || 'otro') === f.tipo) && (sin === 'uso' || !f.uso || (f.uso === 'con') === b.uses > 0);
export const filtra = (l, f, hoy) => { const o = Object.keys(ESTADOS); return l.filter(b => pasa(b, f, hoy)).sort((a, b) => o.indexOf(grupoDe(a, hoy)) - o.indexOf(grupoDe(b, hoy))); };
export const PERIODOS = { hoy: 'Hoy', mes: 'Este mes', pasado: 'Mes pasado', antes: 'Antes' };
const diaMx = v => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(v));
/* "Hoy" también es "Este mes": son cortes para buscar, no una suma. */
export function enPeriodo(v, p, ahora = new Date()) {
  if (!p) return true; if (p === 'hoy') return diaMx(v) === diaMx(ahora);
  const m = mes(ahora), [a, n] = m.split('-').map(Number), pas = n === 1 ? `${a - 1}-12` : `${a}-${String(n - 1).padStart(2, '0')}`, x = mes(v);
  return p === 'mes' ? x === m : p === 'pasado' ? x === pas : x < pas;
}
export const PASOS = { falta: 'Falta enviar', enviada: 'Sin abrir', abierta: 'Abiertas', usada: 'Con usos' };
export const enPaso = (c, p) => !p || (p === 'falta' ? !c.sentAt : p === 'enviada' ? !!c.sentAt && !c.openedAt : p === 'abierta' ? !!c.openedAt : c.uses > 0);
export const limiteEnPalabras = (n, periodo = 'mes', por = 'familia') => { const q = por === 'nino' ? 'niño' : 'familia'; return !n ? 'Sin límite por familia' : periodo === 'siempre' ? (n === 1 ? `1 sola vez por ${q}` : `${n} veces por ${q}`) : `${n} al mes por ${q}`; };
export const ejemploLimite = (n, periodo, por) => { const c = periodo === 'siempre' ? 'y ya no se repite' : 'cada mes';
  return !n ? 'Cada familia lo usa las veces que quiera. Para regalos, mejor pon un límite.' : por === 'nino' ? `Ejemplo: una familia con 3 niños recibe ${n * 3}, ${c}.` : `Ejemplo: una familia con 3 niños recibe ${n}, no ${n * 3}, ${c}.`; };
/* Quién ya lo usó y a quién le falta. Mamá y papá del mismo jugador son una
 * familia: si uno lo usó, el otro ya no sale pendiente. */
export function quienes(d, b, ahora = new Date()) {
  const usos = d.uses.filter(u => u.benefitId === b.id && !u.voidedAt), cuentan = b.monthlyLimit && b.limitPeriod !== 'siempre' ? usos.filter(u => mes(u.at) === mes(ahora)) : usos;
  // Por niño: la familia sigue pendiente mientras le falte un hermano.
  const llevan = c => cuentan.filter(u => (c.family || [c.id]).includes(u.cardId)).length, tope = c => b.limitPer === 'nino' && b.monthlyLimit ? b.monthlyLimit * Math.max(1, c.kids || 1) : 1;
  return { usaron: usos, faltan: d.cards.filter(c => c.valid && llevan(c) < tope(c)), llevan, tope };
}
export const usosEnPalabras = n => n === 1 ? '1 uso' : `${n} usos`;
const CAMPOS = { title: 'el nombre', kind: 'el tipo', conditions: 'las condiciones', place: 'el lugar', starts_on: 'el inicio', ends_on: 'la fecha final', monthly_limit: 'el límite', limit_period: 'el límite', limit_per: 'el límite', total_limit: 'cuántos hay' };
export function cambioEnPalabras(e) {
  const x = e.data || {}, de = x.brand ? ` de ${x.brand}` : '';
  if (e.type === 'card_benefit.created') return `Agregó "${x.title}"${de}`;
  if (e.type === 'card_benefit.paused') return `Apagó "${x.title}"${de}`;
  if (e.type === 'card_benefit.resumed') return `Prendió "${x.title}"${de}`;
  if (e.type === 'card_benefit.updated') {
    const c = Object.keys(CAMPOS).filter(k => (x.before?.[k] ?? null) !== (x.after?.[k] ?? null)).map(k => CAMPOS[k]).filter((t, i, l) => l.indexOf(t) === i);
    return `Cambió ${c.length ? (c.length > 1 ? `${c.slice(0, -1).join(', ')} y ${c.at(-1)}` : c[0]) + ' de' : ''} "${x.after?.title || x.title}"${de}`.replace('  ', ' ');
  }
  if (e.type === 'family_card.sent') return `Envió la tarjeta ${x.folio}`;
  if (e.type === 'family_card.renewed') return `Hizo una liga nueva para la tarjeta ${x.folio}`;
  if (e.type === 'card_partner.branches_changed') return `Actualizó las sucursales${de}: ${x.count === 1 ? 'queda 1' : `quedan ${x.count}`}`;
  if (e.type === 'card_partner.key_changed') return `Cambió el escáner${de}`;
  return 'Hizo un cambio';
}
/* Para Excel. Una celda que empieza con = + - @ se ejecutaría como fórmula. */
export function usosCsv(usos) {
  const c = v => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  return '\ufeff' + [['Fecha', 'Marca', 'Beneficio', 'Folio', 'Titular', 'Estado', 'Motivo', 'Lo apuntó', 'Cliente nuevo', 'Sucursal', 'Atendió'], ...usos.map(u => [fechaHora(u.at), u.brand, u.benefit, u.folio, u.name, u.voidedAt ? 'Anulado' : 'Válido', u.voidReason, u.by || u.brand, u.isNew == null ? '' : u.isNew ? 'Sí' : 'No', u.branch, u.attendedBy])].map(f => f.map(c).join(',')).join('\r\n');
}
