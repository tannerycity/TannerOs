/* RADIOGRAFÍA DEL CLUB (29/11/2026) · Inicio.
 * Presidencia: "imagínate que viene un club de fútbol y dice: a ver, yo
 * necesito ver tu acá... una radiografía de tu club... cosas generales, no de
 * dinero: cantidad de niños, niños y niñas, edades, asistencia".
 * Lo que sale de la lista de jugadores (v2_players) se calcula aquí; la
 * asistencia por semana y por categoría, las altas y bajas, el staff y los
 * fichajes vienen de v2_club_radiografia (h105). Si h105 no está, esas
 * tarjetas no salen y lo demás sí. Sólo conteos: ningún nombre.
 * Todo lo que es barra se puede tocar y dice su número.
 * 30/11/2026 (h107): altas y bajas y asistencia se ven por mes, trimestre o
 * año ("todo lo que se pueda ver por mes, trimestre o anual"); las altas son
 * sólo las de quien de verdad empezó, y los registros que nunca vinieron se
 * dicen aparte.
 * calculaRadiografia() no toca la pantalla: se prueba con node. */
import { cuentaEscuelas } from './escuelas.js';
const montaEscuela = (...a) => import('/v2/escuela-campo.js').then((m) => m.montaEscuela(...a)).catch(() => {});

const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => new Intl.NumberFormat('es-MX').format(n);
const pctDe = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null);

export function edadEn(nacimiento, hoyIso) {
  if (!nacimiento) return null;
  const [a, m, d] = String(nacimiento).slice(0, 10).split('-').map(Number);
  const [ha, hm, hd] = String(hoyIso).slice(0, 10).split('-').map(Number);
  let e = ha - a; if (hm < m || (hm === m && hd < d)) e -= 1;
  return e >= 0 && e < 100 ? e : null;
}

export function calculaRadiografia(players, hoyIso, catalogo = null) {
  const xs = (players || []).filter((p) => !p.status || p.status === 'active');
  const total = xs.length;
  const sexo = { M: 0, F: 0, otro: 0 };
  for (const p of xs) { const s = String(p.sex || '').toUpperCase(); if (s === 'M' || s === 'H') sexo.M += 1; else if (s === 'F') sexo.F += 1; else sexo.otro += 1; }
  const edades = xs.map((p) => edadEn(p.birth_date, hoyIso)).filter((e) => e != null);
  const porEdad = new Map(); edades.forEach((e) => porEdad.set(e, (porEdad.get(e) || 0) + 1));
  const minE = edades.length ? Math.min(...edades) : 0, maxE = edades.length ? Math.max(...edades) : -1;
  const edadesLista = []; for (let e = minE; e <= maxE; e++) edadesLista.push({ edad: e, n: porEdad.get(e) || 0 });
  const cats = new Map();
  for (const p of xs) {
    const k = p.category || 'Sin categoría', c = cats.get(k) || { nombre: k, n: 0, ninas: 0, edades: [] };
    c.n += 1; if (String(p.sex || '').toUpperCase() === 'F') c.ninas += 1;
    const e = edadEn(p.birth_date, hoyIso); if (e != null) c.edades.push(e);
    cats.set(k, c);
  }
  // Las categorías de la más chica a la más grande (por la edad promedio).
  const categorias = [...cats.values()].map((c) => ({ nombre: c.nombre, n: c.n, ninas: c.ninas, edadMedia: c.edades.length ? c.edades.reduce((s, e) => s + e, 0) / c.edades.length : 99 }))
    .sort((a, b) => a.edadMedia - b.edadMedia || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  return {
    total, sexo,
    edadPromedio: edades.length ? Math.round((edades.reduce((s, e) => s + e, 0) / edades.length) * 10) / 10 : null,
    edades: edadesLista, categorias,
    porteros: xs.filter((p) => /port/i.test(String(p.player_position || p.position || ''))).length,
    escuelas: cuentaEscuelas(xs, players || [], catalogo),
    expedientes: {
      documentos: pctDe(xs.filter((p) => Number(p.docs_missing || 0) === 0).length, total),
      imagen: pctDe(xs.filter((p) => p.image_consent === true).length, total),
      correo: pctDe(xs.filter((p) => p.has_guardian_email === true).length, total),
    },
  };
}

// Asistencia por semana: % de los que llegaron; null si esa semana no se pasó lista.
export const semanasAsistencia = (rows) => (rows || []).map((r) => ({ semana: r.semana, total: Number(r.total || 0), presentes: Number(r.presentes || 0), pct: pctDe(Number(r.presentes || 0), Number(r.total || 0)) }));
const etiquetaSemana = (iso) => { const [, m, d] = String(iso).split('-').map(Number); return d + ' ' + MES[m - 1].toLowerCase(); };
const etiquetaMes = (ym) => { const [, m] = String(ym).split('-').map(Number); return MES[m - 1]; };

/* Agrupa filas por mes ({mes:'YYYY-MM', ...}) en meses, trimestres o años,
   sumando los campos. Se quitan los periodos vacíos del principio (antes de que
   hubiera datos) y se queda con los últimos 12 meses, 8 trimestres o todos los
   años. */
export const UNIDADES = { mes: 'Mes', trimestre: 'Trimestre', anio: 'Año' };
export function agrupaPeriodo(filas, unidad, campos) {
  const tope = { mes: 12, trimestre: 8, anio: 99 }[unidad] || 12;
  const grupos = new Map();
  for (const f of filas || []) {
    const [a, m] = String(f.mes || '').split('-').map(Number);
    if (!a || !m) continue;
    const t = Math.ceil(m / 3);
    const clave = unidad === 'anio' ? String(a) : unidad === 'trimestre' ? a + '-T' + t : a + '-' + String(m).padStart(2, '0');
    const etiqueta = unidad === 'anio' ? String(a) : unidad === 'trimestre' ? 'T' + t + ' ' + a : MES[m - 1] + ' ' + String(a).slice(2);
    const corta = unidad === 'anio' ? String(a) : unidad === 'trimestre' ? 'T' + t : MES[m - 1].slice(0, 1);
    if (!grupos.has(clave)) grupos.set(clave, Object.assign({ clave, etiqueta, corta }, ...campos.map((c) => ({ [c]: 0 }))));
    const g = grupos.get(clave);
    for (const c of campos) g[c] += Number(f[c] || 0);
  }
  let xs = [...grupos.values()].sort((x, y) => (x.clave < y.clave ? -1 : 1));
  // Primero la ventana (12 meses, 8 trimestres) y luego se quitan los vacíos
  // del principio, para que no salgan meses en blanco.
  xs = xs.slice(-tope);
  const primero = xs.findIndex((g) => campos.some((c) => g[c] > 0));
  return primero < 0 ? xs.slice(-1) : xs.slice(primero);
}
const DE_UNIDAD = { mes: 'Por mes', trimestre: 'Por trimestre', anio: 'Por año', semana: 'Por semana' };
const periodoGuardado = (k, def, validas) => { try { const v = localStorage.getItem('tos-rx-' + k); return validas.includes(v) ? v : def; } catch { return def; } };
const guardaPeriodo = (k, v) => { try { localStorage.setItem('tos-rx-' + k, v); } catch { /* sin almacenamiento */ } };
function segmentos(tarjeta, opciones, actual) {
  return '<div class="rx-seg" role="group" aria-label="Ver por">' + opciones.map((o) => '<button type="button" data-rx-periodo="' + tarjeta + ':' + o + '" aria-pressed="' + (o === actual) + '">' + esc(o === 'semana' ? 'Semana' : UNIDADES[o]) + '</button>').join('') + '</div>';
}

function tarjetaAltas(ab, unidad) {
  const g = agrupaPeriodo(ab, unidad, ['altas', 'bajas', 'sinEmpezar']);
  const max = Math.max(1, ...g.flatMap((m) => [m.altas, m.bajas]));
  // 30/11/2026: "le cambio de mes, trimestre y año y me sale lo mismo". El número
  // grande es el periodo en curso (este mes, este trimestre, este año) y se
  // compara con el anterior; la gráfica enseña la historia.
  const actual = g[g.length - 1] || { altas: 0, bajas: 0, sinEmpezar: 0, etiqueta: '' }, previo = g.length > 1 ? g[g.length - 2] : null;
  const altas = actual.altas, bajas = actual.bajas;
  const enCurso = { mes: 'Este mes', trimestre: 'Este trimestre', anio: 'Este año' }[unidad];
  const antes = { mes: 'Mes pasado', trimestre: 'Trimestre pasado', anio: 'Año pasado' }[unidad];
  const neto = altas - bajas;
  const nombre = { mes: 'un mes', trimestre: 'un trimestre', anio: 'un año' }[unidad];
  return '<header><span class="rx-eyebrow">' + DE_UNIDAD[unidad] + '</span><h3>Altas y bajas</h3></header>' + segmentos('altas', ['mes', 'trimestre', 'anio'], unidad) +
    '<p class="rx-ab-cuando">' + esc(enCurso) + ' · ' + esc(actual.etiqueta) + '</p><div class="rx-ab-resumen"><span class="alta">+' + num(altas) + ' <small>' + (altas === 1 ? 'alta' : 'altas') + '</small></span><span class="baja">' + (bajas ? '−' : '') + num(bajas) + ' <small>' + (bajas === 1 ? 'baja' : 'bajas') + '</small></span><span class="neto">' + (neto > 0 ? '+' : neto < 0 ? '−' : '') + num(Math.abs(neto)) + ' <small>neto</small></span></div>' +
    (previo ? '<p class="rx-ab-antes">' + esc(antes) + ' (' + esc(previo.etiqueta) + '): ' + (previo.altas ? '+' : '') + num(previo.altas) + (previo.altas === 1 ? ' alta · ' : ' altas · ') + (previo.bajas ? '−' : '') + num(previo.bajas) + (previo.bajas === 1 ? ' baja' : ' bajas') + '</p>' : '') + '<div class="rx-ab" data-n="' + g.length + '">' +
    g.map((m, i) => '<button type="button" class="rx-ab-mes" style="--i:' + i + '" data-rx-dice="' + esc(m.etiqueta + ': ' + m.altas + (m.altas === 1 ? ' alta y ' : ' altas y ') + m.bajas + (m.bajas === 1 ? ' baja' : ' bajas') + (m.sinEmpezar ? ' · ' + m.sinEmpezar + (m.sinEmpezar === 1 ? ' registro que nunca empezó' : ' registros que nunca empezaron') : '')) + '"><span class="arriba"><i style="--h:' + Math.round((m.altas / max) * 100) + '%"></i></span><span class="abajo"><i style="--h:' + Math.round((m.bajas / max) * 100) + '%"></i></span><small>' + esc(m.corta) + '</small></button>').join('') +
    '</div>' + (g.some((m) => m.sinEmpezar) ? '<p class="rx-nota">Sólo cuenta a quien de verdad empezó. Los registros que nunca vinieron salen al tocar cada barra.</p>' : '') +
    '<p class="rx-dice" aria-live="polite">Arriba las altas, abajo las bajas. Toca ' + nombre + '.</p>';
}

/* La clave del periodo de un mes "AAAA-MM" (la misma que usa agrupaPeriodo). */
function claveDe(mes, unidad) {
  const [a, m] = String(mes || '').split('-').map(Number);
  if (!a || !m) return null;
  return unidad === 'anio' ? String(a) : unidad === 'trimestre' ? a + '-T' + Math.ceil(m / 3) : a + '-' + String(m).padStart(2, '0');
}

/* 09/12/2026, Presidencia: "la asistencia no se cambia ni por trimestre ni nada".
   Al elegir Semana, Mes, Trimestre o Año sólo cambiaban las columnas: el círculo
   era siempre "últimos 30 días" y las categorías también. Ahora el círculo es el
   periodo en curso (o el último con lista) comparado con el anterior, y las
   categorías son de ese mismo periodo (h112). Sin h112, las categorías siguen
   siendo de los últimos 30 días y lo dice. */
function tarjetaAsistencia(rx, asist, unidad) {
  const hayMeses = Array.isArray(rx?.asistenciaMeses) && rx.asistenciaMeses.length;
  const porSemana = unidad === 'semana' || !hayMeses;
  const cols = porSemana
    ? semanasAsistencia(rx?.asistenciaSemanas).map((s) => ({ clave: s.semana, corta: etiquetaSemana(s.semana).split(' ')[0], dice: 'Semana del ' + etiquetaSemana(s.semana), pct: s.pct, presentes: s.presentes, total: s.total }))
    : agrupaPeriodo(rx.asistenciaMeses, unidad, ['presentes', 'total']).map((g) => ({ clave: g.clave, corta: g.corta, dice: g.etiqueta, pct: pctDe(g.presentes, g.total), presentes: g.presentes, total: g.total }));
  // El periodo que se enseña: el último con lista (si el actual aún no tiene, el anterior).
  let iAct = -1;
  for (let k = cols.length - 1; k >= 0; k--) if (cols[k].total > 0) { iAct = k; break; }
  const act = iAct >= 0 ? cols[iAct] : null, prev = iAct > 0 ? cols.slice(0, iAct).reverse().find((c) => c.total > 0) : null;
  const u = porSemana ? 'semana' : unidad;
  const enCurso = { semana: 'Esta semana', mes: 'Este mes', trimestre: 'Este trimestre', anio: 'Este año' }[u];
  const cuando = !act ? 'sin listas todavía' : iAct === cols.length - 1 ? enCurso.toLowerCase() : (u === 'trimestre' ? act.dice : act.dice.toLowerCase());
  const pctAct = act ? act.pct : (asist != null ? Math.round(asist) : null);
  const textoAnillo = act ? cuando : 'últimos 30 días';
  // Las categorías del mismo periodo.
  const filasCat = porSemana ? rx?.asistenciaCategoriaSemanas : rx?.asistenciaCategoriaMeses;
  const tienePeriodo = Array.isArray(filasCat) && act;
  let cat;
  if (tienePeriodo) {
    const suma = new Map();
    for (const f of filasCat) {
      const clave = porSemana ? f.semana : claveDe(f.mes, unidad);
      if (clave !== act.clave) continue;
      const c = suma.get(f.categoria) || { presentes: 0, total: 0 };
      c.presentes += Number(f.presentes || 0); c.total += Number(f.total || 0); suma.set(f.categoria, c);
    }
    cat = [...suma.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'es')).map(([nombre, c]) => ({ nombre, pct: pctDe(c.presentes, c.total) })).filter((c) => c.pct != null);
  } else {
    cat = (rx?.asistenciaCategoria || []).map((c) => ({ nombre: c.categoria, pct: pctDe(Number(c.presentes || 0), Number(c.total || 0)) })).filter((c) => c.pct != null);
  }
  const comparado = act && prev && act.pct != null && prev.pct != null
    ? '<p class="rx-ab-antes">' + (act.pct - prev.pct === 0 ? 'Igual que' : (act.pct > prev.pct ? '+' : '−') + Math.abs(act.pct - prev.pct) + ' puntos vs') + ' ' + esc(u === 'trimestre' ? prev.dice : prev.dice.toLowerCase()) + ' (' + prev.pct + '%) · ' + num(act.presentes) + ' de ' + num(act.total) + ' llegaron</p>'
    : act ? '<p class="rx-ab-antes">' + num(act.presentes) + ' de ' + num(act.total) + ' llegaron</p>' : '';
  const nombre = { semana: 'Cada columna es una semana', mes: 'Cada columna es un mes', trimestre: 'Cada columna es un trimestre', anio: 'Cada columna es un año' }[u];
  return '<header><span class="rx-eyebrow">' + (hayMeses ? DE_UNIDAD[unidad] : 'Entrenamientos') + '</span><h3>Asistencia</h3></header>' +
    (hayMeses ? segmentos('asistencia', ['semana', 'mes', 'trimestre', 'anio'], unidad) : '') +
    '<div class="rx-asist">' + anillo(pctAct, textoAnillo) + comparado +
    (cols.length ? '<div class="rx-columnas semanas">' + cols.map((s, i) => '<button type="button" class="rx-col' + (s.pct == null ? ' vacia' : '') + (i === iAct ? ' actual' : '') + '" style="--i:' + i + '" data-rx-dice="' + esc(s.dice + ': ' + (s.pct == null ? 'no se pasó lista' : s.pct + '% · ' + num(s.presentes) + ' de ' + num(s.total))) + '"><span class="rx-col-barra"><i style="--h:' + (s.pct ?? 0) + '%"></i></span><small>' + esc(s.corta) + '</small></button>').join('') + '</div>' : '') + '</div>' +
    (cat.length ? '<p class="rx-nota">Por categoría · ' + esc(tienePeriodo ? cuando : 'últimos 30 días') + '</p><div class="rx-barras pct">' + cat.map((c, i) => '<div class="rx-fila" style="--i:' + i + '"><b>' + esc(c.nombre) + '</b><span class="rx-carril"><i class="m" style="--w:' + c.pct + '%"></i></span><strong>' + c.pct + '%</strong></div>').join('') + '</div>' : '') +
    '<p class="rx-dice" aria-live="polite">' + nombre + '. Toca para ver cuántos llegaron.</p>';
}

function anillo(p, txt) {
  return '<div class="rx-anillo-box"><div class="rx-anillo" style="--p:' + (p ?? 0) + '"><span><b>' + (p == null ? '—' : p + '%') + '</b></span></div><small>' + esc(txt) + '</small></div>';
}

/* Las que traen a dos o más, en barras; las de uno, juntas y a un toque. */
function tarjetaEscuelas(e, corrige) {
  const varias = e.lista.filter((x) => x.n > 1).slice(0, 6), arriba = varias.length ? varias : e.lista.slice(0, 5), resto = e.lista.slice(arriba.length), max = arriba[0]?.n || 1;
  const quien = (p) => [p.first_name, p.last_name].filter(Boolean).join(' ');
  return '<header><span class="rx-eyebrow">Comunidad</span><h3>De qué escuelas vienen</h3></header>' +
    '<div class="rx-esc-total"><strong>' + num(e.distintas) + '</strong><span>' + (e.distintas === 1 ? 'escuela' : 'escuelas') + '<small>' + num(e.con) + (e.con === 1 ? ' Tanner' : ' Tanners') + '</small></span></div>' +
    '<div class="rx-esc">' + arriba.map((x, i) => '<button type="button" class="rx-esc-fila' + (x.n === max && max > 1 ? ' top' : '') + '" style="--i:' + i + '" data-rx-dice="' + esc(x.nombre + ': ' + x.n + (x.n === 1 ? ' Tanner' : ' Tanners') + ' · ' + pctDe(x.n, e.con) + '% de los que tienen escuela') + '"><b>' + esc(x.nombre) + '</b><span><i style="--w:' + (x.n / max) * 100 + '%"></i><strong>' + x.n + '</strong></span></button>').join('') + '</div>' +
    (arriba.length ? '<p class="rx-dice" aria-live="polite">Toca una escuela.</p>' : '') + '<div class="rx-esc-mases">' +
    (resto.length ? '<details class="rx-esc-mas"><summary>' + (resto.length === 1 ? 'Ver 1 escuela más' : 'Ver ' + num(resto.length) + ' escuelas más') + '</summary><ul>' + resto.map((x) => '<li><span>' + esc(x.nombre) + '</span><b>' + x.n + '</b></li>').join('') + '</ul></details>' : '') +
    (corrige && e.nuevas.length ? '<details class="rx-esc-mas"><summary>' + (e.nuevas.length === 1 ? 'Revisar 1 escuela nueva' : 'Revisar ' + num(e.nuevas.length) + ' escuelas nuevas') + '</summary><p class="rx-nota">Escríbela bien una vez: se corrige en todas las fichas y sale en el registro.</p>' +
      e.nuevas.map((x) => '<form class="rx-esc-nueva" data-escritos="' + esc(JSON.stringify(x.escritos)) + '"><input aria-label="Nombre correcto de ' + esc(x.nombre) + '" value="' + esc(x.nombre) + '" maxlength="120" required><button type="submit">Guardar</button><p role="alert"></p></form>').join('') + '</details>' : '') +
    (e.faltan.length ? corrige ? '<details class="rx-esc-mas"><summary>' + (e.faltan.length === 1 ? 'Falta la escuela de 1 Tanner' : 'Falta la escuela de ' + num(e.faltan.length) + ' Tanners') + '</summary><ul>' + e.faltan.map((p) => '<li><a href="/tanner/?id=' + encodeURIComponent(p.id) + '">' + esc(quien(p)) + '</a><small>' + esc(p.category || '') + '</small></li>').join('') + '</ul></details>'
      : '<p class="rx-nota">' + (e.faltan.length === 1 ? 'Falta la escuela de 1 Tanner' : 'Falta la escuela de ' + num(e.faltan.length) + ' Tanners') + '</p>' : '') + '</div>' +
    (e.noVa ? '<p class="rx-nota">' + (e.noVa === 1 ? '1 no va a la escuela' : num(e.noVa) + ' no van a la escuela') + '</p>' : '');
}

export function pintaRadiografia(el, { players, executive, rx, hoyIso, nombreClub, escuelas = null, guardaEscuela = null, ve = {} }) {
  const r = calculaRadiografia(players, hoyIso, escuelas);
  if (!r.total) { el.classList.add('hidden'); return; }
  const asist = executive?.attendance?.rate30d;
  const mini = (v, t) => '<div class="rx-mini"><b>' + esc(v) + '</b><small>' + esc(t) + '</small></div>';
  const pctN = pctDe(r.sexo.M, r.total) || 0, pctF = pctDe(r.sexo.F, r.total) || 0;
  const maxCat = Math.max(1, ...r.categorias.map((c) => c.n));
  const maxEdad = Math.max(1, ...r.edades.map((e) => e.n));
  const sem = semanasAsistencia(rx?.asistenciaSemanas);
  const ab = Array.isArray(rx?.altasBajas) ? rx.altasBajas : [];
  const uAsist = periodoGuardado('asistencia', 'semana', ['semana', 'mes', 'trimestre', 'anio']);
  const uAltas = periodoGuardado('altas', 'mes', ['mes', 'trimestre', 'anio']);
  const tarjetas = [];
  /* 30/11/2026, profes: un formador sólo ve a los Tanners de su categoría, así
     que la radiografía es "Tus Tanners" y no mezcla números del club (altas y
     bajas, staff, asistencia del club) ni Fichajes, que es de Captación. Se
     sabe porque el club tiene más activos que los que esta persona ve. */
  const soloMios = Number(executive?.players?.active || 0) > r.total;

  tarjetas.push('<article class="rx-card rx-hero"><div class="rx-hero-num"><span class="rx-eyebrow">' + (soloMios ? 'Tus Tanners' : 'Tanners activos') + '</span><strong data-rx-cuenta="' + r.total + '">' + num(r.total) + '</strong></div>' +
    '<div class="rx-sexo"><div class="rx-sexo-barra" role="img" aria-label="' + r.sexo.M + ' niños y ' + r.sexo.F + ' niñas"><i class="m" style="--w:' + pctN + '%"></i><i class="f" style="--w:' + pctF + '%"></i></div>' +
    '<div class="rx-leyenda"><span><i class="m"></i>' + num(r.sexo.M) + (r.sexo.M === 1 ? ' niño · ' : ' niños · ') + pctN + '%</span><span><i class="f"></i>' + num(r.sexo.F) + (r.sexo.F === 1 ? ' niña · ' : ' niñas · ') + pctF + '%</span>' + (r.sexo.otro ? '<span class="sin">' + r.sexo.otro + ' sin dato</span>' : '') + '</div></div>' +
    '<div class="rx-minis">' + (r.edadPromedio != null ? mini(String(r.edadPromedio).replace('.', '.') + ' años', 'edad promedio') : '') + mini(String(r.categorias.length), r.categorias.length === 1 ? 'categoría' : 'categorías') +
    mini(String(r.porteros), r.porteros === 1 ? 'portero' : 'porteros') + (!soloMios && rx?.staff != null ? mini(String(rx.staff), 'en el staff') : '') +
    (!soloMios && asist != null ? mini(Math.round(asist) + '%', 'asistencia 30 días') : '') + '</div></article>');

  tarjetas.push('<article class="rx-card"><header><span class="rx-eyebrow">Plantilla</span><h3>Por categoría</h3></header>' +
    '<div class="rx-leyenda chica"><span><i class="m"></i>Niños</span><span><i class="f"></i>Niñas</span></div><div class="rx-barras">' +
    r.categorias.map((c, i) => '<button type="button" class="rx-fila" style="--i:' + i + '" data-rx-dice="' + esc(c.nombre + ': ' + c.n + ' Tanners · ' + (c.n - c.ninas) + ((c.n - c.ninas) === 1 ? ' niño y ' : ' niños y ') + c.ninas + (c.ninas === 1 ? ' niña' : ' niñas')) + '"><b>' + esc(c.nombre) + '</b>' +
      '<span class="rx-carril"><i class="m" style="--w:' + Math.round(((c.n - c.ninas) / maxCat) * 100) + '%"></i><i class="f" style="--w:' + Math.round((c.ninas / maxCat) * 100) + '%"></i></span><strong>' + c.n + '</strong></button>').join('') +
    '</div><p class="rx-dice" aria-live="polite">Toca una categoría.</p></article>');

  if (r.edades.length) tarjetas.push('<article class="rx-card"><header><span class="rx-eyebrow">Plantilla</span><h3>Edades</h3></header><div class="rx-columnas">' +
    r.edades.map((e, i) => '<button type="button" class="rx-col" style="--i:' + i + '" data-rx-dice="' + esc(e.n + (e.n === 1 ? ' Tanner de ' : ' Tanners de ') + e.edad + ' años') + '"><span class="rx-col-barra"><i style="--h:' + Math.round((e.n / maxEdad) * 100) + '%"></i></span><small>' + e.edad + '</small></button>').join('') +
    '</div><p class="rx-dice" aria-live="polite">Años cumplidos. Toca una columna.</p></article>');

  if (soloMios) {
    // Sólo la asistencia de sus categorías, últimos 30 días.
    const mias = new Set(r.categorias.map((c) => c.nombre));
    const cat = (rx?.asistenciaCategoria || []).filter((c) => mias.has(c.categoria)).map((c) => ({ nombre: c.categoria, pct: pctDe(Number(c.presentes || 0), Number(c.total || 0)), presentes: Number(c.presentes || 0), total: Number(c.total || 0) })).filter((c) => c.pct != null);
    if (cat.length) tarjetas.push('<article class="rx-card"><header><span class="rx-eyebrow">Últimos 30 días</span><h3>Asistencia de tu categoría</h3></header><div class="rx-barras pct">' +
      cat.map((c, i) => '<button type="button" class="rx-fila" style="--i:' + i + '" data-rx-dice="' + esc(c.nombre + ': ' + c.pct + '% · ' + c.presentes + ' de ' + c.total) + '"><b>' + esc(c.nombre) + '</b><span class="rx-carril"><i class="m" style="--w:' + c.pct + '%"></i></span><strong>' + c.pct + '%</strong></button>').join('') +
      '</div><p class="rx-dice" aria-live="polite">Toca una categoría.</p></article>');
  } else if (sem.length || asist != null) tarjetas.push('<article class="rx-card" data-rx-tarjeta="asistencia">' + tarjetaAsistencia(rx, asist, uAsist) + '</article>');

  if (!soloMios && ab.length) tarjetas.push('<article class="rx-card" data-rx-tarjeta="altas">' + tarjetaAltas(ab, uAltas) + '</article>');

  if (!soloMios && ve.fichajes !== false && rx?.fichajes) tarjetas.push('<a class="rx-card rx-liga" href="/prospectos/"><header><span class="rx-eyebrow">Captación</span><h3>Fichajes</h3></header><div class="rx-tres">' +
    mini(num(rx.fichajes.enProceso || 0), 'en proceso') + mini(num(rx.fichajes.nuevos30d || 0), 'nuevos en 30 días') + mini(num(rx.fichajes.convertidos30d || 0), 'ya son Tanners (30 días)') + '</div><em>Abrir Fichajes</em></a>');

  tarjetas.push('<article class="rx-card"><header><span class="rx-eyebrow">Expedientes</span><h3>Qué tan completos están</h3></header><div class="rx-anillos">' +
    anillo(r.expedientes.documentos, 'documentos completos') + anillo(r.expedientes.imagen, 'permiso de imagen') + anillo(r.expedientes.correo, 'correo del tutor') + '</div></article>');

  if (r.escuelas.distintas || (guardaEscuela && r.escuelas.faltan.length)) tarjetas.push('<article class="rx-card" data-rx-tarjeta="escuelas">' + tarjetaEscuelas(r.escuelas, !!guardaEscuela) + '</article>');

  el.innerHTML = '<header class="rx-head"><span class="rx-eyebrow">' + (soloMios ? 'Tu categoría hoy' : 'El club hoy') + '</span><h2>' + (soloMios ? 'Radiografía de tus Tanners' : 'Radiografía de ' + esc(nombreClub || 'tu club')) + '</h2></header><div class="rx-grid">' + tarjetas.join('') + '</div>';
  el.classList.remove('hidden');
  el._rxDatos = { rx, asist, guardaEscuela };
  el.querySelectorAll('.rx-esc-nueva input').forEach((i) => montaEscuela(i, escuelas));
  if (!el.dataset.rxListo) {
    el.dataset.rxListo = '1';
    el.addEventListener('submit', async (e) => {
      const f = e.target.closest('.rx-esc-nueva'); if (!f) return; e.preventDefault();
      const b = f.querySelector('button'), dice = f.querySelector('[role="alert"]'); b.disabled = true; b.textContent = 'Guardando…'; dice.textContent = '';
      try { await el._rxDatos.guardaEscuela(JSON.parse(f.dataset.escritos), f.querySelector('input').value.trim()); const d = [...el.querySelectorAll('.rx-esc-mas')].find((x) => x.querySelector('.rx-esc-nueva')); if (d) { d.open = true; d.querySelector('summary').focus({ preventScroll: true }); } }
      catch (err) { console.warn('escuela', err); b.disabled = false; b.textContent = 'Guardar'; dice.textContent = 'No se guardó. Revisa tu conexión e intenta otra vez.'; }
    });
    el.addEventListener('click', (e) => {
      const seg = e.target.closest('[data-rx-periodo]');
      if (seg) {
        const [tarjeta, unidad] = seg.dataset.rxPeriodo.split(':');
        const card = seg.closest('.rx-card'), d = el._rxDatos || {};
        guardaPeriodo(tarjeta, unidad);
        card.innerHTML = tarjeta === 'altas' ? tarjetaAltas(d.rx?.altasBajas || [], unidad) : tarjetaAsistencia(d.rx, d.asist, unidad);
        // Las barras vuelven a crecer desde abajo.
        card.classList.add('rx-crece'); void card.offsetWidth; card.classList.remove('rx-crece');
        card.querySelector('[data-rx-periodo="' + tarjeta + ':' + unidad + '"]')?.focus();
        return;
      }
      const b = e.target.closest('[data-rx-dice]'); if (!b) return;
      const card = b.closest('.rx-card');
      card.querySelectorAll('[data-rx-dice][aria-pressed="true"]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      b.setAttribute('aria-pressed', 'true');
      const d = card.querySelector('.rx-dice'); if (d) d.textContent = b.dataset.rxDice;
    });
  }
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('rx-entra')));
}
