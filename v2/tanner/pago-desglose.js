/* ¿De qué es este pago? (24/12/2026). Presidencia: "cuando veo los pagos no
   veo de qué es, si es de mensualidad, de inscripción". Sale de
   v2_player_payment_details: a qué cargos se aplicó cada peso (`covers`) y lo
   que sobró, que queda como saldo a favor. Lógica pura, con pruebas. */
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const TIPO = { monthly_fee: 'Mensualidad', late_fee: 'Recargo', academy_fee: 'Academia', registration: 'Inscripción',
  uniform: 'Uniforme', parking_pass: 'Gafete' };
const cent = n => Math.round(Number(n || 0) * 100);

function mesDe(period, anioPago) {
  const m = /^(\d{4})-(\d{2})/.exec(String(period || ''));
  if (!m) return '';
  const mes = MESES[Number(m[2]) - 1] || '';
  return m[1] !== String(anioPago || '') ? `${mes} ${m[1]}` : mes;
}

// Renglones: lo que cubrió, del mes más viejo al más nuevo, y al final lo que sobró.
export function desglosePago(det) {
  if (!det) return [];
  const anio = String(det.date || '').slice(0, 4);
  const lineas = (det.covers || []).filter(c => cent(c.amount) > 0)
    .slice().sort((a, b) => String(a.period || '').localeCompare(String(b.period || '')))
    .map(c => {
      const nombre = TIPO[c.type] || String(c.concept || 'Otro cargo').replace(/\s*·?\s*\d{4}-\d{2}$/, '');
      const mes = mesDe(c.period, anio);
      return { tipo: c.type || 'other', titulo: mes ? `${nombre} ${mes}` : nombre, monto: cent(c.amount) / 100, periodo: c.period || null, concepto: c.concept || '' };
    });
  const resto = cent(det.amount) - lineas.reduce((s, l) => s + cent(l.monto), 0);
  if (resto > 0 && det.inAccount !== false) lineas.push({ tipo: 'favor', titulo: 'Saldo a favor', monto: resto / 100 });
  return lineas;
}

// Para el renglón de Movimientos: "Mensualidad dic + Recargo oct".
export function resumenPago(det) {
  const l = desglosePago(det);
  if (!l.length) return String(det?.concept || '').trim();
  // Lo más grande primero; el saldo a favor siempre al final.
  const orden = l.slice().sort((a, b) => (a.tipo === 'favor') - (b.tipo === 'favor') || b.monto - a.monto);
  if (orden.length <= 2) return orden.map(x => x.titulo).join(' + ');
  return `${orden[0].titulo} + ${orden.length - 1} más`;
}

/* El cargo de la cuenta al que corresponde un renglón del desglose, para poder
   "Cambiar de qué es" (mover el pago). Se busca por tipo y mes; en un cargo
   suelto, también por concepto. Si hay duda (ninguno o más de uno), null: no
   se ofrece cambiarlo antes que mover el equivocado. */
export function cargoDeLinea(linea, ledger) {
  if (!linea || linea.tipo === 'favor') return null;
  const mes = String(linea.periodo || '').slice(0, 7);
  const base = String(linea.concepto || '').replace(/\s*·?\s*\d{4}-\d{2}$/, '').trim();
  const c = (ledger || []).filter(m => m.kind === 'charge' && m.id && m.subtype === linea.tipo && m.status !== 'cancelled'
    && String(m.period || '').slice(0, 7) === mes
    && (linea.tipo !== 'other' || String(m.concept || '').trim() === base));
  return c.length === 1 ? c[0].id : null;
}
