// Cobranza sencilla (08/11/2026, h66): las cuentas y los textos, sin pantalla.
// Se prueban solos en scripts/qa-cobranza-sencilla.mjs.

const MES = new Intl.DateTimeFormat('es-MX', { month: 'long' });

// El resumen del mes: % cobrado y las cuatro cifras.
export function resumenCobranza(t) {
  if (!t) return null;
  const esperado = Number(t.expected || 0), cobrado = Number(t.collected || 0);
  const mes = t.month ? MES.format(new Date(`${String(t.month).slice(0, 10)}T12:00:00`)) : 'este mes';
  return {
    mes,
    esperado, cobrado,
    porVencer: Number(t.upcoming || 0),
    atrasado: Number(t.overdue || 0),
    pct: esperado > 0 ? Math.round((100 * cobrado) / esperado) : 0,
  };
}

// Filtros: Todos / Atrasados / Por vencer / Al día / Con acuerdo, y buscar.
// Atrasados primero (lo más viejo arriba), luego por vencer y al día.
export function filtraCobranza(players, { filtro = 'all', busca = '', norm = s => String(s || '').toLowerCase(), acuerdos = new Map() } = {}) {
  const orden = { atrasado: 0, por_vencer: 1, al_dia: 2 };
  return (players || [])
    .filter(p => !busca || norm(p.name).includes(busca) || norm(p.guardian).includes(busca))
    .filter(p => filtro === 'all' ? true : filtro === 'agreement' ? acuerdos.has(p.playerId) : p.state === filtro)
    .sort((a, b) => (orden[a.state] - orden[b.state])
      || String(a.oldestDue || '9999').localeCompare(String(b.oldestDue || '9999'))
      || String(a.name || '').localeCompare(String(b.name || ''), 'es-MX'));
}

// Una línea que dice lo que importa de cada familia.
export function textoEstado(p, fecha, money) {
  const f = d => (d ? fecha(d) : '');
  if (p.state === 'atrasado') {
    return `Debe ${money.format(Number(p.overdue || 0))}${p.oldestDue ? ` desde el ${f(p.oldestDue)}` : ''}${p.guardian ? ` · ${p.guardian}` : ''}`;
  }
  if (p.state === 'por_vencer') {
    return `${money.format(Number(p.upcoming || 0))} vence el ${f(p.nextDue)}${p.guardian ? ` · ${p.guardian}` : ''}`;
  }
  return p.lastPayment ? `Al día · último pago ${f(p.lastPayment)}` : 'Al día';
}

// Cobranza del mes como misión (26/12/2026). Cada mes quedan 13 a 15 Tanners
// sin pagar; Recordar ya existía, pero escondido en cada fila. La misión pone
// arriba cuántas familias deben, cuántas ya se recordaron hoy y un botón
// grande a la siguiente.
//   players: los del tablero (v2_collection_board).
//   recordadosHoy: Set de playerId ya recordados hoy.
//   tieneWa: p => true si se le puede mandar WhatsApp.
export function misionCobranza(players, { recordadosHoy = new Set(), tieneWa = () => true } = {}) {
  const deben = filtraCobranza(players, { filtro: 'atrasado' });
  const saldo = deben.reduce((s, p) => s + Number(p.overdue || 0), 0);
  const recordadas = deben.filter(p => recordadosHoy.has(p.playerId)).length;
  const sinWa = deben.filter(p => !tieneWa(p));
  const siguiente = deben.find(p => !recordadosHoy.has(p.playerId) && tieneWa(p)) || null;
  let estado;
  if (!deben.length) estado = 'cobrado';
  else if (siguiente) estado = 'recordar';
  else estado = 'esperar';
  return { estado, deben: deben.length, saldo, recordadas, sinWa: sinWa.length, siguiente, lista: deben };
}

// La barra: una rayita por familia que debe (hasta 20; si son más, por tramos).
export function barraCobranza(m, max = 20) {
  if (!m.deben) return [];
  const n = Math.min(m.deben, max);
  const hechas = Math.round((m.recordadas / m.deben) * n);
  return Array.from({ length: n }, (_, i) => i < hechas ? 'hecho' : (i === hechas && m.siguiente ? 'siguiente' : ''));
}
