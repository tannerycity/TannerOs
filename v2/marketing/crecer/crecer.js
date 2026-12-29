// Crecer sin pantalla (se prueba con node): a quién escribirle hoy, en qué
// orden y con qué palabras. Los permisos y las listas los decide la base (h182).

/* Ocho al día. 30 pendientes de golpe espantan y no se hace ninguno. */
export const AL_DIA = 8;
const DIA = 864e5;
const sinAcentos = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const claveNombre = v => sinAcentos(v).replace(/[^a-z0-9]+/g, ' ').trim();
export const bonito = v => String(v ?? '').trim().split(/\s+/)[0].toLocaleLowerCase('es-MX').replace(/^\p{L}/u, c => c.toLocaleUpperCase('es-MX'));
const tel10 = v => String(v ?? '').replace(/\D/g, '').slice(-10);
export const juntos = l => l.length < 2 ? l[0] || '' : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`;
const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

const saludo = (tutor, yo, club, cargo = '') => `Hola${bonito(tutor) ? ` ${bonito(tutor)}` : ''}, ${yo ? `soy ${bonito(yo)}${cargo}, de ${club}` : `te escribimos de ${club}`}.`;

/* Tres mensajes, como en Fichajes. Si nadie contestó en dos semanas, primero
 * se pide una disculpa: fingir que se acaba de registrar se nota. */
export function mensajeRegistro({ ninos, tutor, paso = 1, proposito = '', dias = 0, yo = '', club = 'el club' }) {
  const n = juntos(ninos.map(bonito)) || 'tu hijo', hola = saludo(tutor, yo, club), varios = ninos.length > 1;
  if (paso === 2) return `${hola}\n\nTe escribo rápido por si se te pasó mi mensaje. ${n} ${varios ? 'tienen' : 'tiene'} su lugar para venir a conocernos.\n\n¿Les queda mejor esta semana o la próxima?`;
  if (paso >= 3) return `${hola}\n\nNo queremos ser insistentes. Te dejamos la puerta abierta para cuando ${n} ${varios ? 'quieran' : 'quiera'} venir.\n\nSólo responde este mensaje y te ayudamos.`;
  const para = /inscrip/i.test(proposito) ? 'inscribir a' : /visor/i.test(proposito) ? 'la visoría de' : /muestra/i.test(proposito) ? 'la clase muestra de' : '';
  const interes = para ? `por ${para} ${n}` : `por ${n}`;
  return dias > 14
    ? `${hola}\n\nHace unas semanas nos escribiste ${interes} y te debíamos una respuesta. Una disculpa por la demora.\n\nNos daría mucho gusto que ${n} ${varios ? 'vinieran' : 'viniera'} a conocer la cancha y a su profe. ¿Qué día les queda bien?`
    : `${hola}\n\nGracias por escribirnos ${interes}. Nos daría mucho gusto que ${varios ? 'vinieran' : 'viniera'} a conocer la cancha y a su profe.\n\n¿Qué día de esta semana les queda mejor?`;
}
/* A mamá, papá o tutor, nunca al niño. No cuenta faltas: se pregunta cómo está. */
export function mensajeTanner({ nino, tutor, motivo = 'faltas', yo = '', club = 'el club', profe = false, faltas = 0 }) {
  const n = bonito(nino) || 'tu Tanner', hola = saludo(tutor, yo, club, profe ? ', profe' : '');
  return motivo === 'ritmo'
    ? `${hola}\n\nQueremos saber cómo se ha sentido ${n} en sus primeras semanas con nosotros. ¿Le está gustando entrenar? ¿Hay algo que podamos mejorar?`
    // De la tercera falta en adelante ya no basta un "los extrañamos": se pregunta qué pasa.
    : faltas >= 3 ? `${hola}\n\nYa van ${faltas} entrenamientos sin ${n} y sus compañeros lo notan. ¿Cómo está? ¿Pasó algo?\n\nCuéntame con confianza y vemos cómo ayudar. Aquí está su lugar.`
    : `${hola}\n\nExtrañamos a ${n} en los últimos entrenamientos. ¿Todo bien?\n\nSi hay algo en lo que podamos ayudar, aquí estamos. ¿Nos vemos en el siguiente?`;
}
export function mensajeGracias({ nombre, total, liga, yo = '', club = 'el club' }) {
  return `${saludo(nombre, yo, club)}\n\nGracias por recomendarnos${total > 1 ? `: ya son ${total} familias que nos buscaron por ti` : ': una familia nos buscó por ti'}.\n\nSi conoces a alguien más, compártele tu liga y sabremos que viene de tu parte:\n${liga}`;
}

const diasDesde = (v, ahora) => Math.max(0, Math.floor((ahora - new Date(v)) / DIA));
const hace = d => d === 0 ? 'hoy' : d === 1 ? 'ayer' : d < 14 ? `hace ${d} días` : d < 60 ? `hace ${Math.round(d / 7)} semanas` : `hace ${Math.round(d / 30)} meses`;

/* Hermanos con el mismo teléfono: una sola tarjeta y un solo mensaje. */
export function registros(d, { yo = '', club = '', ahora = new Date() } = {}) {
  const m = new Map();
  for (const r of d?.registros || []) { const k = `${tel10(r.phone)}|${r.step}`; m.has(k) ? m.get(k).push(r) : m.set(k, [r]); }
  return [...m.values()].map(g => {
    const r = g[0], dias = diasDesde(r.createdAt, ahora);
    return { tipo: 'registro', clave: `r-${r.id}`, ids: g.map(x => x.id), titulo: juntos(g.map(x => x.name)), tutor: r.guardian || '', telefono: r.phone, dias, paso: r.step,
      porque: r.step > 1 ? `Mensaje ${r.step} de 3. No ha dado el siguiente paso` : `Se ${g.length > 1 ? 'registraron' : 'registró'} ${hace(dias)} y nadie ha contestado`,
      detalle: [r.purpose, r.category].filter(Boolean).join(' · '),
      mensaje: mensajeRegistro({ ninos: g.map(x => x.firstName), tutor: r.guardian, paso: r.step, proposito: r.purpose || '', dias, yo, club }) };
  });
}
export function tanners(d, { yo = '', club = '' } = {}) {
  return (d?.tanners || []).map(t => ({ tipo: 'tanner', clave: `t-${t.id}`, id: t.id, titulo: t.name, tutor: t.guardian?.name || '', telefono: t.guardian?.phone || '', esperaProfe: !!t.coachTurn, faltas: t.missed,
    porque: t.reason === 'ritmo' ? `Entró hace poco y vino a ${t.attended} de ${t.of} entrenamientos` : `Lleva ${pl(t.missed, 'falta seguida', 'faltas seguidas')}`,
    detalle: [t.category, t.coaches?.length ? `${t.coaches.length > 1 ? 'Profes' : 'Profe'}: ${juntos(t.coaches)}` : ''].filter(Boolean).join(' · '), profes: t.coaches || [],
    mensaje: mensajeTanner({ nino: t.firstName, tutor: t.guardian?.name, motivo: t.reason, yo, club }) }));
}
/* Orden del día: registro fresco (menos de 7 días), quien empieza a faltar,
 * los demás registros. Se alternan para que ninguna lista tape a la otra. */
export function cola(d, op) {
  const r = registros(d, op), t = tanners(d, op).filter(x => !x.esperaProfe && x.telefono);
  const frescos = r.filter(x => x.dias < 7), viejos = r.filter(x => x.dias >= 7), mezcla = [];
  for (let i = 0; i < Math.max(t.length, viejos.length); i++) { if (t[i]) mezcla.push(t[i]); if (viejos[i]) mezcla.push(viejos[i]); }
  return [...frescos, ...mezcla];
}
export function deHoy(d, op) {
  const c = cola(d, op), hechos = Number(d?.sentToday || 0), lugar = Math.max(0, AL_DIA - hechos);
  return { lista: c.slice(0, lugar), pendientes: c.length, hechos, meta: Math.min(AL_DIA, hechos + c.length) };
}
/* Quién recomendó: nombres ya juntados por porRecomendador (Fichajes). */
export function recomendaron(d, grupos) {
  const q = new Map((d?.quienes || []).map(x => [x.key, x]));
  return (grupos || []).filter(g => !g.sinNombre).map(g => {
    const x = [g.clave, ...(g.alias || [])].map(k => q.get(claveNombre(k))).filter(Boolean);
    return { nombre: g.nombre, total: g.total, inscritos: g.fichados, telefono: x.find(y => y.phone)?.phone || '', gracias: x.map(y => y.thankedAt).filter(Boolean).sort().at(-1) || null };
  });
}
