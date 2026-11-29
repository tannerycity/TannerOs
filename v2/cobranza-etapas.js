/* En qué etapa de cobro va una familia, y qué se le dice (29/11/2026).
 *
 * Presidencia: "que siempre digan 'recuerda, el 5 es el último día de pago,
 * evita pagar recargos'; si no pagan, 'tienes un recargo de 100 pesos por no
 * pagar a tiempo', y hasta que paguen que se quite. Y 'llevas 2 meses sin
 * pagar, por favor de asistir al club o dar de baja'."
 *
 * Una sola regla para los dos lados:
 *   - El portal de familias (v2/familias/inicio.js): el aviso de "Saldo
 *     pendiente" dice lo que toca y se va solo cuando el saldo llega a cero.
 *   - El botón de WhatsApp del staff (Métricas · Cobrar): el mensaje se arma
 *     según la etapa. Nada se manda solo: lo manda una persona del club.
 *
 * Etapas, de menos a más:
 *   al_dia      nada abierto.
 *   por_vencer  hay saldo pero todavía no vence (antes del día 5).
 *   vencido     ya venció (con o sin recargo aplicado).
 *   dos_meses   dos o más mensualidades vencidas sin pagar.
 * La baja nunca es automática: el mensaje invita a ponerse al corriente o a
 * solicitarla, y la decide una persona.
 *
 * Sin DOM ni imports, para probarlo en node (scripts/qa-cobranza-etapas.mjs). */

const MENSUALIDAD = new Set(['monthly_fee', 'academy_fee']);
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const iso = (v) => String(v || '').slice(0, 10);
export function fechaCorta(d) {
  const [a, m, dd] = iso(d).split('-').map(Number);
  return a && m && dd ? `${dd} ${MES[m - 1]}` : '';
}

// Del estado de cuenta del portal (v2_portal_statement.ledger).
export function cargosDelEstado(statement) {
  return ((statement && statement.ledger) || [])
    .filter((x) => x && x.kind === 'charge')
    .map((x) => ({ tipo: x.subtype, periodo: x.period, vence: x.date, saldo: Number(x.charge_balance || 0) }));
}

// De la lista de cobranza del staff (v2_open_receivables).
export function cargosDeCobranza(rows) {
  return (rows || []).map((r) => ({ tipo: r.charge_type, periodo: r.billing_period, vence: r.due_date || r.billing_period, saldo: Number(r.balance_due || 0) }));
}

export function etapaDeCobro(cargos, hoyIso) {
  const hoy = iso(hoyIso);
  const abiertos = (cargos || []).filter((c) => Number(c.saldo) > 0.004);
  const monto = abiertos.reduce((s, c) => s + Number(c.saldo), 0);
  if (!abiertos.length) return { etapa: 'al_dia', monto: 0, recargo: 0, meses: 0, vence: null, desde: null };
  const vencidos = abiertos.filter((c) => iso(c.vence) && iso(c.vence) < hoy);
  const recargo = abiertos.filter((c) => c.tipo === 'late_fee').reduce((s, c) => s + Number(c.saldo), 0);
  const meses = new Set(vencidos.filter((c) => MENSUALIDAD.has(c.tipo)).map((c) => iso(c.periodo || c.vence).slice(0, 7))).size;
  const fechas = (lista) => lista.map((c) => iso(c.vence)).filter(Boolean).sort();
  const desde = fechas(vencidos)[0] || null;
  const vence = fechas(abiertos.filter((c) => !vencidos.includes(c)))[0] || null;
  const etapa = meses >= 2 ? 'dos_meses' : vencidos.length ? 'vencido' : 'por_vencer';
  return { etapa, monto, recargo, meses, vence, desde };
}

/* El aviso del portal. `nombre`: el nombre de pila del Tanner. `pesos`: un
   formateador de moneda (Intl.NumberFormat#format). */
export function avisoParaFamilia(e, nombre, pesos = (n) => `$${Math.round(n)}`) {
  const quien = String(nombre || '').trim() || 'tu Tanner';
  switch (e && e.etapa) {
    case 'por_vencer':
      return {
        titulo: e.vence ? `Recuerda: el ${fechaCorta(e.vence)} es el último día de pago` : 'Recuerda pagar a tiempo',
        detalle: `Mensualidad de ${quien}. Paga a tiempo y evita recargos.`,
      };
    case 'vencido':
      return {
        titulo: `Pago vencido de ${quien}`,
        detalle: e.recargo > 0
          ? `Se aplicó un recargo de ${pesos(e.recargo)} por no pagar a tiempo. Este aviso se quita en cuanto quede pagado.`
          : 'Ponte al corriente para evitar recargos. Este aviso se quita en cuanto quede pagado.',
      };
    case 'dos_meses':
      return {
        titulo: `${quien} lleva ${e.meses} meses sin pagar`,
        detalle: 'Acércate al club para ponerte al corriente o, si lo prefieres, solicitar la baja.',
      };
    default:
      return null;
  }
}

/* El WhatsApp que manda el staff. Lleva el nombre del club, no uno escrito a
   mano: esto corre en más de un club. */
export function mensajeSegunEtapa(e, { club, tanner, pesos = (n) => `$${Math.round(n)}` }) {
  const enClub = String(club || '').trim() || 'el club';
  const quien = String(tanner || '').trim() || 'su hijo';
  switch (e && e.etapa) {
    case 'por_vencer':
      return `Hola, le recordamos que ${e.vence ? `el ${fechaCorta(e.vence)}` : 'pronto'} es el último día de pago de la mensualidad de ${quien} en ${enClub}${e.monto ? ` (${pesos(e.monto)})` : ''}. Pague a tiempo y evite recargos. ¡Gracias!`;
    case 'vencido':
      return `Hola, el pago de ${quien} en ${enClub} está vencido${e.desde ? ` desde el ${fechaCorta(e.desde)}` : ''}.`
        + (e.recargo > 0 ? ` Se aplicó un recargo de ${pesos(e.recargo)} por no pagar a tiempo.` : '')
        + ` Saldo: ${pesos(e.monto)}. Le pedimos ponerse al corriente. ¡Gracias!`;
    case 'dos_meses':
      return `Hola, ${quien} lleva ${e.meses} meses sin pagar en ${enClub} (saldo ${pesos(e.monto)}). Le pedimos acercarse al club para ponerse al corriente o, si lo prefiere, solicitar la baja. Quedamos atentos.`;
    default:
      return null;
  }
}
