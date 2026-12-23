/* DINERO · POR COBRAR (18/12/2026).
 * Presidencia: "aquí va a entrar el que va a cobrar y nomás va a ver: debe
 * este y este, tanto". Y de las bajas: "que quede como un histórico: cuando
 * te fuiste debías tanto, y que lo pueda ajustar".
 *
 * Una sola regla para armar las tarjetas del cobrador:
 *   - Una tarjeta por Tanner activo con saldo, de la deuda más grande a la más
 *     chica. La etapa (por vencer / vencido / 2 meses o más) sale de
 *     cobranza-etapas.js, la misma regla del portal de familias.
 *   - Hermanos: si dos Tanners comparten el teléfono del tutor, la tarjeta dice
 *     cuánto debe la familia junta (se cobra una vez, no dos).
 *   - Transferencias por revisar: si el Tanner tiene un pago esperando
 *     conciliación, la tarjeta lo avisa para no cobrarle dos veces.
 *   - Saldo a favor: si tiene dinero a su nombre sin aplicar, se avisa
 *     ("aplícalo antes de cobrar").
 *   - Lo que paga alguien más (payer_type distinto de la familia) va aparte:
 *     no se le cobra a la familia.
 *   - Bajas con saldo: NO suman a "nos deben". Quedan como histórico
 *     ("Se fue debiendo $X") y sólo se cierran con un ajuste que autoriza
 *     Presidencia (nunca se borra el cargo).
 * Todo en centavos enteros, sin DOM: se prueba en node
 * (scripts/qa-dinero-por-cobrar.mjs). Sirve igual para un agente de cobranza:
 * cada tarjeta trae su `frase` lista. */
import { cargosDeCobranza, etapaDeCobro } from '../cobranza-etapas.js';

const c = (v) => Math.round(Number(v || 0) * 100);
const p = (cent) => cent / 100;
const iso = (v) => String(v || '').slice(0, 10);
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const mx = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const pesos = (n) => mx.format(n);

export const GRUPOS = Object.freeze([
  { k: 'todos', t: 'Todos' },
  { k: 'dos_meses', t: '2 meses o más' },
  { k: 'vencido', t: 'Vencido' },
  { k: 'por_vencer', t: 'Por vencer' },
  { k: 'bajas', t: 'Bajas' },
]);

const esBaja = (r) => Boolean(r.player_status) && r.player_status !== 'active';
const deLaFamilia = (r) => !r.payer_type || r.payer_type === 'guardian';
const llave = (r) => r.player_id || r.player_name || '';
const soloDigitos = (t) => String(t || '').replace(/\D/g, '').slice(-10);
const primerNombre = (n) => String(n || '').trim().split(/\s+/)[0] || 'Tanner';
// La etapa que manda en una familia: la del niño que va más atrasado.
const GRAVEDAD = { por_vencer: 0, vencido: 1, dos_meses: 2 };

function cargoVisible(r) {
  return {
    id: r.charge_id || null,
    concepto: r.concept || r.charge_type || 'Cargo',
    tipo: r.charge_type || '',
    periodo: iso(r.billing_period),
    vence: iso(r.due_date || r.billing_period),
    saldo: p(c(r.balance_due)),
  };
}

function fraseDe(t) {
  const quien = t.nombre || 'Este Tanner';
  if (t.etapa === 'dos_meses') return `${quien} lleva ${t.meses} meses sin pagar: debe ${pesos(t.monto)}.`;
  if (t.etapa === 'vencido') return t.recargo > 0 ? `${quien} debe ${pesos(t.monto)}, ya con recargo.` : `${quien} debe ${pesos(t.monto)} vencido.`;
  return `${quien} tiene ${pesos(t.monto)} por pagar antes de que venza.`;
}

/* receivables: filas de v2_open_receivables.
   opciones.telefonos: { player_id: '33…' } (de v2_search_index) para juntar hermanos.
   opciones.familias: filas de v2_family_groups (h159): los hermanos con paquete
     familiar salen en un solo renglón con lo que deben juntos.
   opciones.porConciliar: filas de v2_payments_to_reconcile.rows.
   opciones.saldosAFavor: filas de v2_unresolved_credit. */
export function porCobrar(receivables, hoyIso, opciones = {}) {
  const hoy = iso(hoyIso);
  const telefonos = opciones.telefonos || {};
  const abiertos = (receivables || []).filter((r) => c(r.balance_due) > 0);

  // Transferencias en revisión y saldo a favor, por Tanner.
  const revisar = new Map();
  for (const x of opciones.porConciliar || []) {
    if (!x || x.status !== 'pending' || x.legacyApproved || !x.playerId) continue;
    revisar.set(x.playerId, (revisar.get(x.playerId) || 0) + c(x.amount));
  }
  const aFavor = new Map();
  for (const x of opciones.saldosAFavor || []) {
    if (!x || !x.player_id) continue;
    const m = c(x.held_credit ?? x.amount);
    if (m > 0) aFavor.set(x.player_id, (aFavor.get(x.player_id) || 0) + m);
  }

  const porTanner = new Map();
  for (const r of abiertos) {
    const k = llave(r);
    if (!porTanner.has(k)) porTanner.set(k, []);
    porTanner.get(k).push(r);
  }

  const activos = [];
  const bajas = [];
  let otroPaga = 0;
  for (const [k, filas] of porTanner) {
    const r0 = filas[0];
    const familia = filas.filter(deLaFamilia);
    otroPaga += filas.filter((r) => !deLaFamilia(r)).reduce((s, r) => s + c(r.balance_due), 0);
    if (!familia.length) continue;
    const montoC = familia.reduce((s, r) => s + c(r.balance_due), 0);
    const cargos = familia.map(cargoVisible).sort((a, b) => a.vence.localeCompare(b.vence));
    const base = {
      id: r0.player_id || null,
      clave: k,
      nombre: r0.player_name || 'Tanner',
      monto: p(montoC),
      montoCentavos: montoC,
      cargos,
      desde: cargos.map((x) => x.vence).filter(Boolean)[0] || null,
    };
    if (esBaja(r0)) {
      bajas.push({ ...base, etapa: 'baja', frase: `${base.nombre} se fue debiendo ${pesos(base.monto)}. Se cierra con un ajuste que autoriza Presidencia.` });
      continue;
    }
    const e = etapaDeCobro(cargosDeCobranza(familia), hoy);
    const t = {
      ...base,
      etapa: e.etapa,
      meses: e.meses,
      recargo: p(c(e.recargo)),
      vence: e.vence,
      vencidoDesde: e.desde,
      telefono: soloDigitos(r0.player_id ? telefonos[r0.player_id] : ''),
      enRevision: p(revisar.get(r0.player_id) || 0),
      aFavor: p(aFavor.get(r0.player_id) || 0),
    };
    t.frase = fraseDe(t);
    activos.push(t);
  }

  // Paquete familiar (h159): un solo renglón por familia, con la suma de lo
  // que debe cada niño y la etapa del que va más atrasado.
  const nTanners = activos.length;
  const porId = new Map(activos.filter((t) => t.id).map((t) => [t.id, t]));
  for (const f of opciones.familias || []) {
    const miembros = (f?.members || []).map((id) => porId.get(id)).filter(Boolean);
    if (miembros.length < 2) continue;
    const peor = miembros.reduce((a, b) => (GRAVEDAD[b.etapa] > GRAVEDAD[a.etapa] ? b : a));
    const minimo = (k) => miembros.map((m) => m[k]).filter(Boolean).sort()[0] || null;
    const montoC = miembros.reduce((s, m) => s + m.montoCentavos, 0);
    const t = {
      ...peor,
      id: miembros[0].id,
      clave: `familia:${f.id}`,
      nombre: f.name || 'Familia',
      monto: p(montoC),
      montoCentavos: montoC,
      cargos: miembros.flatMap((m) => m.cargos.map((x) => ({ ...x, concepto: `${primerNombre(m.nombre)} · ${x.concepto}` })))
        .sort((a, b) => a.vence.localeCompare(b.vence)),
      desde: minimo('desde'),
      vence: minimo('vence'),
      vencidoDesde: minimo('vencidoDesde'),
      meses: Math.max(...miembros.map((m) => m.meses || 0)),
      recargo: p(miembros.reduce((s, m) => s + c(m.recargo), 0)),
      enRevision: p(miembros.reduce((s, m) => s + c(m.enRevision), 0)),
      aFavor: p(miembros.reduce((s, m) => s + c(m.aFavor), 0)),
      telefono: miembros.map((m) => m.telefono).find((x) => x.length === 10) || '',
      esFamilia: true,
      tanners: miembros.map((m) => m.nombre),
      ids: miembros.map((m) => m.id),
    };
    t.frase = fraseDe(t);
    const fuera = new Set(miembros);
    const i = activos.findIndex((x) => fuera.has(x));
    activos.splice(i, 0, t);
    for (let k = activos.length - 1; k >= 0; k--) if (fuera.has(activos[k])) activos.splice(k, 1);
  }

  // Hermanos: mismo teléfono de tutor (10 dígitos), al menos dos Tanners.
  const porTel = new Map();
  for (const t of activos) if (!t.esFamilia && t.telefono.length === 10) porTel.set(t.telefono, [...(porTel.get(t.telefono) || []), t]);
  for (const grupo of porTel.values()) {
    if (grupo.length < 2) continue;
    const total = grupo.reduce((s, t) => s + t.montoCentavos, 0);
    for (const t of grupo) t.familia = { tanners: grupo.map((g) => g.nombre), monto: p(total) };
  }

  const ordena = (a, b) => b.montoCentavos - a.montoCentavos || String(a.nombre).localeCompare(String(b.nombre), 'es-MX');
  activos.sort(ordena);
  bajas.sort(ordena);

  const suma = (lista) => lista.reduce((s, t) => s + t.montoCentavos, 0);
  const totalC = suma(activos);
  const grupo = (k) => activos.filter((t) => t.etapa === k);
  const resumenGrupo = (lista) => ({ cuantos: conFamilia(lista), monto: p(suma(lista)) });
  const familias = new Set(activos.map((t) => (t.familia && t.telefono) || t.clave)).size;
  const conFamilia = (lista) => lista.reduce((n, t) => n + (t.esFamilia ? t.tanners.length : 1), 0);
  const enRevision = activos.filter((t) => t.enRevision > 0).length;

  return {
    total: p(totalC),
    tanners: nTanners,
    familias,
    grupos: {
      dos_meses: resumenGrupo(grupo('dos_meses')),
      vencido: resumenGrupo(grupo('vencido')),
      por_vencer: resumenGrupo(grupo('por_vencer')),
      bajas: resumenGrupo(bajas),
    },
    // Lo que ya está vencido (sin "por vencer"): lo que urge.
    urge: p(suma(activos.filter((t) => t.etapa !== 'por_vencer'))),
    otroPaga: p(otroPaga),
    enRevision,
    activos,
    bajas,
    frase: !activos.length
      ? 'Nadie debe. Todo al corriente.'
      : `Nos deben ${pesos(p(totalC))}: ${nTanners} ${nTanners === 1 ? 'Tanner' : 'Tanners'} de ${familias} ${familias === 1 ? 'familia' : 'familias'}.`,
  };
}

// Lo que se ve según el chip y el buscador. Bajas sólo en su propio chip.
export function filtra(resumen, grupo = 'todos', q = '') {
  const base = grupo === 'bajas' ? resumen.bajas : grupo === 'todos' ? resumen.activos : resumen.activos.filter((t) => t.etapa === grupo);
  const n = norm(q).trim();
  // Una familia se encuentra por su nombre o por el de cualquiera de sus niños.
  return n ? base.filter((t) => [t.nombre, ...(t.tanners || [])].some((x) => norm(x).includes(n))) : base;
}

// La parte de la ficha que cambia por etapa (para pintar y para un agente).
export const ETAPA = Object.freeze({
  dos_meses: { t: '2 meses o más', tono: 'peligro', accion: 'Cobrar o hablar de la baja' },
  vencido: { t: 'Vencido', tono: 'aviso', accion: 'Cobrar' },
  por_vencer: { t: 'Por vencer', tono: 'ok', accion: 'Recordar' },
  baja: { t: 'Baja · histórico', tono: 'gris', accion: 'Ajustar' },
});
