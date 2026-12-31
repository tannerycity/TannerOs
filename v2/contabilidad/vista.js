/* CONTABILIDAD, lo que se calcula (31/12/2026). Sin DOM: se prueba en
 * scripts/qa-contabilidad-vista.mjs con valores frontera.
 * Presidencia: "que la vea cualquier persona... todo sencillo, Apple, nada de
 * ajustar, nada de sincronizar... un botón, un pago, una card, y ya". */
import { RUBROS_EGRESO, OTROS } from '../rubros.js';

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const cent = (v) => { const n = Math.round(Number(v) * 100); return Number.isFinite(n) ? n : 0; };
export const normaliza = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

/* ── El mes ─────────────────────────────────────────────────────────────── */
export const esMes = (ym) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(ym || ''));
export function moverMes(ym, d) {
  if (!esMes(ym)) return null;
  const [y, m] = ym.split('-').map(Number);
  const t = y * 12 + (m - 1) + Math.trunc(Number(d) || 0);
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
export const etiquetaMes = (ym) => (esMes(ym) ? `${MESES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}` : '');
export const nombreMes = (ym) => (esMes(ym) ? MESES[Number(ym.slice(5, 7)) - 1].toLowerCase() : '');
export function fechaCorta(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${Number(m[3])} ${MESES_CORTOS[Number(m[2]) - 1]}` : '';
}

/* ── Los gastos del mes ─────────────────────────────────────────────────── */
export const rubroDe = (cat) => (RUBROS_EGRESO.includes(cat) ? cat : OTROS);

/* % enteros que suman 100 (residuo mayor), para que nunca salga 99% o 101%. */
export function porcientos(valores) {
  const t = valores.reduce((s, v) => s + Math.max(0, v), 0);
  if (t <= 0) return valores.map(() => 0);
  const crudo = valores.map((v) => (Math.max(0, v) * 100) / t);
  const base = crudo.map(Math.floor);
  let falta = 100 - base.reduce((s, v) => s + v, 0);
  crudo.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (falta > 0) { base[i]++; falta--; } });
  return base;
}

export function resumenGastos(gastos) {
  const lista = Array.isArray(gastos) ? gastos : [];
  const vivos = lista.filter((x) => x?.status === 'posted' && cent(x.amount) > 0);
  const por = new Map();
  for (const x of vivos) {
    const r = rubroDe(x.category);
    const a = por.get(r) || { rubro: r, total: 0, cuantos: 0 };
    a.total += cent(x.amount); a.cuantos++; por.set(r, a);
  }
  const rubros = [...por.values()].sort((a, b) => b.total - a.total || (a.rubro === OTROS) - (b.rubro === OTROS) || a.rubro.localeCompare(b.rubro));
  const pct = porcientos(rubros.map((r) => r.total));
  const total = vivos.reduce((s, x) => s + cent(x.amount), 0);
  return {
    total: total / 100, cuantos: vivos.length,
    cancelados: lista.filter((x) => x?.status === 'void').length,
    rubros: rubros.map((r, i) => ({ rubro: r.rubro, total: r.total / 100, cuantos: r.cuantos, pct: pct[i] })),
  };
}

/* La lista: lo más nuevo arriba; los cancelados al final. */
export function listaGastos(gastos, rubro = null) {
  const lista = (Array.isArray(gastos) ? gastos : []).filter((x) => x && (!rubro || rubroDe(x.category) === rubro));
  return lista.slice().sort((a, b) => (a.status === 'void') - (b.status === 'void')
    || String(b.expense_date || '').localeCompare(String(a.expense_date || ''))
    || String(b.created_at || '').localeCompare(String(a.created_at || '')));
}

/* ── Montos que escribe una persona ─────────────────────────────────────── */
/* "1,200", "$1200.50", " 800 " → número; vacío, cero, negativo o mayor a max → null. */
export function leeMonto(v, max = Infinity) {
  const s = String(v ?? '').replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = cent(s);
  if (n <= 0 || (Number.isFinite(Number(max)) && n > cent(max))) return null;
  return n / 100;
}

/* ── Descuentos ─────────────────────────────────────────────────────────── */
/* Quién debe, agrupado por Tanner, la deuda más grande primero. */
export function deudores(cargos) {
  const por = new Map();
  for (const c of Array.isArray(cargos) ? cargos : []) {
    if (!c?.player_id || cent(c.balance_due) <= 0) continue;
    const a = por.get(c.player_id) || { id: c.player_id, nombre: c.player_name || 'Sin nombre', baja: c.player_status && c.player_status !== 'active', total: 0, cargos: [] };
    a.total += cent(c.balance_due); a.cargos.push(c); por.set(c.player_id, a);
  }
  return [...por.values()].map((d) => ({ ...d, total: d.total / 100, cargos: d.cargos.slice().sort((x, y) => String(x.billing_period || x.due_date || '').localeCompare(String(y.billing_period || y.due_date || ''))) }))
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre));
}
export function busca(lista, q, campo = 'nombre') {
  const t = normaliza(q);
  if (!t) return lista;
  return lista.filter((x) => normaliza(x[campo]).includes(t));
}
/* Todo el saldo es exención; una parte, descuento. */
export function tipoDescuento(saldo, monto) {
  const s = cent(saldo), m = cent(monto);
  if (m <= 0 || m > s) return null;
  return m === s ? 'waiver' : 'discount';
}
export function nombreCargo(c) {
  const periodo = /^(\d{4})-(\d{2})/.exec(String(c?.billing_period || ''));
  const base = String(c?.concept || '').trim() || 'Cargo';
  return periodo && !/\b(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|20\d\d)/i.test(base) ? `${base} · ${MESES_CORTOS[Number(periodo[2]) - 1]} ${periodo[1]}` : base;
}

/* ── Patrocinios ────────────────────────────────────────────────────────── */
export function reparto(mensualidad, patrocinador) {
  const m = Math.max(0, cent(mensualidad)), p = Math.min(m, Math.max(0, cent(patrocinador)));
  return { patrocinador: p / 100, familia: (m - p) / 100, mensualidad: m / 100 };
}
/* Cuánto paga el patrocinador hoy (monto fijo o %). */
export function pagaPatrocinador(j) {
  const m = Number(j?.base_monthly_fee || 0), v = Number(j?.sponsor_value || 0);
  if (j?.sponsor_value == null) return null;
  return j.sponsor_mode === 'percentage' ? reparto(m, (m * Math.min(100, Math.max(0, v))) / 100).patrocinador : reparto(m, v).patrocinador;
}
export function patrocinados(jugadores) {
  return (Array.isArray(jugadores) ? jugadores : []).filter((j) => j?.sponsor_benefit_id)
    .map((j) => { const p = pagaPatrocinador(j); const r = reparto(j.base_monthly_fee, p ?? 0); return { id: j.player_id, nombre: j.player_name || 'Tanner', quien: j.sponsor_source || 'Patrocinador', paga: p, familia: p == null ? null : r.familia, mensualidad: r.mensualidad }; })
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
}
export function patrocinadores(jugadores) {
  const n = new Map();
  for (const j of Array.isArray(jugadores) ? jugadores : []) { const s = String(j?.sponsor_source || '').trim(); if (s) n.set(s, (n.get(s) || 0) + 1); }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([s]) => s);
}

/* ── Lo que espera una decisión ─────────────────────────────────────────── */
export function pendientes(creditos, ajustes) {
  const c = Array.isArray(creditos) ? creditos.filter((x) => cent(x?.held_credit) > 0) : [];
  const a = Array.isArray(ajustes) ? ajustes.filter((x) => x?.status === 'approved') : [];
  return { pagos: c.length, montoPagos: c.reduce((s, x) => s + cent(x.held_credit), 0) / 100, descuentos: a.length, montoDescuentos: a.reduce((s, x) => s + cent(x.amount), 0) / 100, nada: !c.length && !a.length };
}
