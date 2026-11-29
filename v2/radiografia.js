/* RADIOGRAFÍA DEL CLUB (29/11/2026) · Inicio.
 * Presidencia: "imagínate que viene un club de fútbol y dice: a ver, yo
 * necesito ver tu acá... una radiografía de tu club... cosas generales, no de
 * dinero: cantidad de niños, niños y niñas, edades, asistencia".
 * Lo que sale de la lista de jugadores (v2_players) se calcula aquí; la
 * asistencia por semana y por categoría, las altas y bajas, el staff y los
 * fichajes vienen de v2_club_radiografia (h105). Si h105 no está, esas
 * tarjetas no salen y lo demás sí. Sólo conteos: ningún nombre.
 * Todo lo que es barra se puede tocar y dice su número.
 * calculaRadiografia() no toca la pantalla: se prueba con node. */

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

export function calculaRadiografia(players, hoyIso) {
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
  const escuelas = new Map();
  for (const p of xs) { const s = String(p.school || '').trim(); if (s) escuelas.set(s, (escuelas.get(s) || 0) + 1); }
  return {
    total, sexo,
    edadPromedio: edades.length ? Math.round((edades.reduce((s, e) => s + e, 0) / edades.length) * 10) / 10 : null,
    edades: edadesLista, categorias,
    porteros: xs.filter((p) => /port/i.test(String(p.player_position || p.position || ''))).length,
    escuelas: { distintas: escuelas.size, top: [...escuelas.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).slice(0, 5).map(([nombre, n]) => ({ nombre, n })) },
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

function anillo(p, txt) {
  return '<div class="rx-anillo-box"><div class="rx-anillo" style="--p:' + (p ?? 0) + '"><span><b>' + (p == null ? '—' : p + '%') + '</b></span></div><small>' + esc(txt) + '</small></div>';
}

export function pintaRadiografia(el, { players, executive, rx, hoyIso, nombreClub }) {
  const r = calculaRadiografia(players, hoyIso);
  if (!r.total) { el.classList.add('hidden'); return; }
  const asist = executive?.attendance?.rate30d;
  const mini = (v, t) => '<div class="rx-mini"><b>' + esc(v) + '</b><small>' + esc(t) + '</small></div>';
  const pctN = pctDe(r.sexo.M, r.total) || 0, pctF = pctDe(r.sexo.F, r.total) || 0;
  const maxCat = Math.max(1, ...r.categorias.map((c) => c.n));
  const maxEdad = Math.max(1, ...r.edades.map((e) => e.n));
  const sem = semanasAsistencia(rx?.asistenciaSemanas);
  const ab = Array.isArray(rx?.altasBajas) ? rx.altasBajas : [];
  const maxAB = Math.max(1, ...ab.flatMap((m) => [Number(m.altas || 0), Number(m.bajas || 0)]));
  const tarjetas = [];

  tarjetas.push('<article class="rx-card rx-hero"><div class="rx-hero-num"><span class="rx-eyebrow">Tanners activos</span><strong data-rx-cuenta="' + r.total + '">' + num(r.total) + '</strong></div>' +
    '<div class="rx-sexo"><div class="rx-sexo-barra" role="img" aria-label="' + r.sexo.M + ' niños y ' + r.sexo.F + ' niñas"><i class="m" style="--w:' + pctN + '%"></i><i class="f" style="--w:' + pctF + '%"></i></div>' +
    '<div class="rx-leyenda"><span><i class="m"></i>' + num(r.sexo.M) + (r.sexo.M === 1 ? ' niño · ' : ' niños · ') + pctN + '%</span><span><i class="f"></i>' + num(r.sexo.F) + (r.sexo.F === 1 ? ' niña · ' : ' niñas · ') + pctF + '%</span>' + (r.sexo.otro ? '<span class="sin">' + r.sexo.otro + ' sin dato</span>' : '') + '</div></div>' +
    '<div class="rx-minis">' + (r.edadPromedio != null ? mini(String(r.edadPromedio).replace('.', '.') + ' años', 'edad promedio') : '') + mini(String(r.categorias.length), r.categorias.length === 1 ? 'categoría' : 'categorías') +
    mini(String(r.porteros), r.porteros === 1 ? 'portero' : 'porteros') + (rx?.staff != null ? mini(String(rx.staff), 'en el staff') : '') +
    (asist != null ? mini(Math.round(asist) + '%', 'asistencia 30 días') : '') + '</div></article>');

  tarjetas.push('<article class="rx-card"><header><span class="rx-eyebrow">Plantilla</span><h3>Por categoría</h3></header>' +
    '<div class="rx-leyenda chica"><span><i class="m"></i>Niños</span><span><i class="f"></i>Niñas</span></div><div class="rx-barras">' +
    r.categorias.map((c, i) => '<button type="button" class="rx-fila" style="--i:' + i + '" data-rx-dice="' + esc(c.nombre + ': ' + c.n + ' Tanners · ' + (c.n - c.ninas) + ((c.n - c.ninas) === 1 ? ' niño y ' : ' niños y ') + c.ninas + (c.ninas === 1 ? ' niña' : ' niñas')) + '"><b>' + esc(c.nombre) + '</b>' +
      '<span class="rx-carril"><i class="m" style="--w:' + Math.round(((c.n - c.ninas) / maxCat) * 100) + '%"></i><i class="f" style="--w:' + Math.round((c.ninas / maxCat) * 100) + '%"></i></span><strong>' + c.n + '</strong></button>').join('') +
    '</div><p class="rx-dice" aria-live="polite">Toca una categoría.</p></article>');

  if (r.edades.length) tarjetas.push('<article class="rx-card"><header><span class="rx-eyebrow">Plantilla</span><h3>Edades</h3></header><div class="rx-columnas">' +
    r.edades.map((e, i) => '<button type="button" class="rx-col" style="--i:' + i + '" data-rx-dice="' + esc(e.n + (e.n === 1 ? ' Tanner de ' : ' Tanners de ') + e.edad + ' años') + '"><span class="rx-col-barra"><i style="--h:' + Math.round((e.n / maxEdad) * 100) + '%"></i></span><small>' + e.edad + '</small></button>').join('') +
    '</div><p class="rx-dice" aria-live="polite">Años cumplidos. Toca una columna.</p></article>');

  if (sem.length || asist != null) {
    const cat = (rx?.asistenciaCategoria || []).map((c) => ({ nombre: c.categoria, pct: pctDe(Number(c.presentes || 0), Number(c.total || 0)) })).filter((c) => c.pct != null);
    tarjetas.push('<article class="rx-card"><header><span class="rx-eyebrow">Entrenamientos</span><h3>Asistencia</h3></header><div class="rx-asist">' + anillo(asist != null ? Math.round(asist) : null, 'últimos 30 días') +
      (sem.length ? '<div class="rx-columnas semanas">' + sem.map((s, i) => '<button type="button" class="rx-col' + (s.pct == null ? ' vacia' : '') + '" style="--i:' + i + '" data-rx-dice="' + esc('Semana del ' + etiquetaSemana(s.semana) + ': ' + (s.pct == null ? 'no se pasó lista' : s.pct + '% · ' + s.presentes + ' de ' + s.total)) + '"><span class="rx-col-barra"><i style="--h:' + (s.pct ?? 0) + '%"></i></span><small>' + esc(etiquetaSemana(s.semana).split(' ')[0]) + '</small></button>').join('') + '</div>' : '') + '</div>' +
      (cat.length ? '<div class="rx-barras pct">' + cat.map((c, i) => '<div class="rx-fila" style="--i:' + i + '"><b>' + esc(c.nombre) + '</b><span class="rx-carril"><i class="m" style="--w:' + c.pct + '%"></i></span><strong>' + c.pct + '%</strong></div>').join('') + '</div>' : '') +
      '<p class="rx-dice" aria-live="polite">Cada columna es una semana. Toca para ver cuántos llegaron.</p></article>');
  }

  if (ab.length) {
    const altas = ab.reduce((s, m) => s + Number(m.altas || 0), 0), bajas = ab.reduce((s, m) => s + Number(m.bajas || 0), 0);
    tarjetas.push('<article class="rx-card"><header><span class="rx-eyebrow">Últimos 12 meses</span><h3>Altas y bajas</h3></header>' +
      '<div class="rx-ab-resumen"><span class="alta">+' + num(altas) + ' <small>altas</small></span><span class="baja">−' + num(bajas) + ' <small>bajas</small></span></div><div class="rx-ab">' +
      ab.map((m, i) => '<button type="button" class="rx-ab-mes" style="--i:' + i + '" data-rx-dice="' + esc(etiquetaMes(m.mes) + ' ' + String(m.mes).slice(2, 4) + ': ' + m.altas + ' altas y ' + m.bajas + ' bajas') + '"><span class="arriba"><i style="--h:' + Math.round((Number(m.altas || 0) / maxAB) * 100) + '%"></i></span><span class="abajo"><i style="--h:' + Math.round((Number(m.bajas || 0) / maxAB) * 100) + '%"></i></span><small>' + esc(etiquetaMes(m.mes).slice(0, 1)) + '</small></button>').join('') +
      '</div><p class="rx-dice" aria-live="polite">Arriba las altas, abajo las bajas. Toca un mes.</p></article>');
  }

  if (rx?.fichajes) tarjetas.push('<a class="rx-card rx-liga" href="/prospectos/"><header><span class="rx-eyebrow">Captación</span><h3>Fichajes</h3></header><div class="rx-tres">' +
    mini(num(rx.fichajes.enProceso || 0), 'en proceso') + mini(num(rx.fichajes.nuevos30d || 0), 'nuevos en 30 días') + mini(num(rx.fichajes.convertidos30d || 0), 'ya son Tanners (30 días)') + '</div><em>Abrir Fichajes</em></a>');

  tarjetas.push('<article class="rx-card"><header><span class="rx-eyebrow">Expedientes</span><h3>Qué tan completos están</h3></header><div class="rx-anillos">' +
    anillo(r.expedientes.documentos, 'documentos completos') + anillo(r.expedientes.imagen, 'permiso de imagen') + anillo(r.expedientes.correo, 'correo del tutor') + '</div></article>');

  if (r.escuelas.top.length) tarjetas.push('<article class="rx-card"><header><span class="rx-eyebrow">Comunidad</span><h3>De qué escuelas vienen</h3></header><p class="rx-nota">' + num(r.escuelas.distintas) + (r.escuelas.distintas === 1 ? ' escuela' : ' escuelas distintas') + '</p><ol class="rx-escuelas">' +
    r.escuelas.top.map((s) => '<li><span>' + esc(s.nombre) + '</span><b>' + s.n + '</b></li>').join('') + '</ol></article>');

  el.innerHTML = '<header class="rx-head"><span class="rx-eyebrow">El club hoy</span><h2>Radiografía de ' + esc(nombreClub || 'tu club') + '</h2></header><div class="rx-grid">' + tarjetas.join('') + '</div>';
  el.classList.remove('hidden');
  if (!el.dataset.rxListo) {
    el.dataset.rxListo = '1';
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rx-dice]'); if (!b) return;
      const card = b.closest('.rx-card');
      card.querySelectorAll('[aria-pressed="true"]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      b.setAttribute('aria-pressed', 'true');
      const d = card.querySelector('.rx-dice'); if (d) d.textContent = b.dataset.rxDice;
    });
  }
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('rx-entra')));
}
