// Beneficios sin pantalla (se prueba con node): agrupa, cuenta y pone en palabras
// el historial. Los permisos y los conteos por mes los decide la base (h186).
const mes = v => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(v)).slice(0, 7);
export const fechaHora = v => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(v));
export const dia = v => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Mexico_City' }).format(new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? `${v}T18:00:00Z` : v));
export function resumen(d, ahora = new Date()) {
  const usos = d.uses.filter(u => !u.voidedAt && mes(u.at) === mes(ahora));
  return { activos: d.benefits.filter(b => b.live).length, enviadas: d.cards.filter(c => c.valid && c.sentAt).length, tarjetas: d.cards.filter(c => c.valid).length, usos: usos.length };
}
export const porMarca = d => d.brands.map(m => ({ ...m, beneficios: d.benefits.filter(b => b.sponsorId === m.id) })).filter(m => m.beneficios.length)
  .sort((a, b) => b.beneficios.some(x => x.live) - a.beneficios.some(x => x.live) || a.name.localeCompare(b.name, 'es'));
export function estadoDe(b, hoy) {
  if (!b.active) return 'En pausa';
  if (b.startsOn > hoy) return `Empieza el ${dia(b.startsOn)}`;
  if (b.endsOn && b.endsOn < hoy) return `Terminó el ${dia(b.endsOn)}`;
  return b.live ? 'Activo' : 'No sale en la tarjeta';
}
export const limiteEnPalabras = n => !n ? 'Sin límite' : n === 1 ? '1 vez al mes por tarjeta' : `${n} veces al mes por tarjeta`;
export const usosEnPalabras = n => n === 1 ? '1 uso' : `${n} usos`;
const CAMPOS = { title: 'el nombre', conditions: 'las condiciones', place: 'el lugar', starts_on: 'el inicio', ends_on: 'la fecha final', monthly_limit: 'el límite' };
export function cambioEnPalabras(e) {
  const x = e.data || {}, de = x.brand ? ` de ${x.brand}` : '';
  if (e.type === 'card_benefit.created') return `Agregó "${x.title}"${de}`;
  if (e.type === 'card_benefit.paused') return `Pausó "${x.title}"${de}`;
  if (e.type === 'card_benefit.resumed') return `Activó otra vez "${x.title}"${de}`;
  if (e.type === 'card_benefit.updated') {
    const c = Object.keys(CAMPOS).filter(k => (x.before?.[k] ?? null) !== (x.after?.[k] ?? null)).map(k => CAMPOS[k]);
    return `Cambió ${c.length ? (c.length > 1 ? `${c.slice(0, -1).join(', ')} y ${c.at(-1)}` : c[0]) + ' de' : ''} "${x.after?.title || x.title}"${de}`.replace('  ', ' ');
  }
  if (e.type === 'family_card.sent') return `Envió la tarjeta ${x.folio}`;
  if (e.type === 'family_card.renewed') return `Hizo una liga nueva para la tarjeta ${x.folio}`;
  if (e.type === 'card_partner.key_changed') return `Cambió la clave${de}`;
  return 'Hizo un cambio';
}
/* Para Excel. Una celda que empieza con = + - @ se ejecutaría como fórmula. */
export function usosCsv(usos) {
  const c = v => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  return '\ufeff' + [['Fecha', 'Marca', 'Beneficio', 'Folio', 'Titular', 'Estado', 'Motivo'], ...usos.map(u => [fechaHora(u.at), u.brand, u.benefit, u.folio, u.name, u.voidedAt ? 'Anulado' : 'Válido', u.voidReason])].map(f => f.map(c).join(',')).join('\r\n');
}
