// La Voz Tanner en Chromium, con Supabase falso y respuestas DE PRUEBA.
//   /voz/  (la familia): la encuesta completa a 390px, la firma ciega, que el
//     envío no lleve el pase, una pregunta por pantalla, regresar y cambiar,
//     se va la señal, liga usada, liga abierta, cerrada y vista previa.
//   /encuestas/voz/  (el club): reporte, áreas, mapa, mejoras y edición.
// QA_CAPTURA=carpeta guarda pantallas.
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { CUESTIONARIO } from './voz/banco.mjs';
import { ruta } from '../voz/motor.js';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname), FOTOS = process.env.QA_CAPTURA;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/encuestas\//, '/v2/encuestas/'); if (p.endsWith('/')) p += 'index.html'; const f = path.join(RAIZ, p); if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`, revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ n, ok: !!ok, d: ok ? '' : d });
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'), args: ['--no-sandbox'] });
const ORG = '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8', TOKEN = 'pase-de-prueba-123';
const C = structuredClone(CUESTIONARIO), Q = c => C.preguntas.find(q => q.codigo === c);
Q('CORE-01').opciones = ['Baby Tanner', 'T6', 'T10', 'T12'].map(v => ({ v, t: v }));
const foto = async (p, n, full = true) => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await p.waitForTimeout(350); await p.screenshot({ path: path.join(FOTOS, `${n}.png`), fullPage: full }); } };
const cabe = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

/* ---- Respuestas de prueba para el reporte (semilla fija) ---- */
let s = 7; const azar = () => (s = s * 16807 % 2147483647) / 2147483647, pesa = l => { let x = azar() * l.reduce((a, b) => a + b, 0); return l.findIndex(p => (x -= p) < 0); };
function junta(n, ajuste = 0, cat = null) {
  const preguntas = Object.fromEntries(C.preguntas.map(q => [q.codigo, { n: 0, na: 0, sin: 0, omitidas: 0, dist: {} }]));
  for (let i = 0; i < n; i++) { const r = {};
    for (const q of C.preguntas) { if (q.tipo === 'colonia') continue; const vs = q.opciones.map(o => o.v), W = { 5: 40, 4: 34, 3: 14, 2: 8, 1: 4, siempre: 48, casi_siempre: 30, a_veces: 14, casi_nunca: 5, nunca: 3, def_si: 52, prob_si: 28, no_seguro: 12, prob_no: 5, def_no: 3, 10: 40, 9: 22, 8: 14, 7: 9 };
      const w = vs.map(v => Math.max(.5, (W[v] ?? 6) + (['5', 'siempre', 'def_si'].includes(v) ? ajuste - (q.codigo === 'CORE-24' || q.codigo === 'CORE-15' ? 34 : 0) : 0))), v = vs[Math.max(0, pesa(w))]; r[q.codigo] = q.tipo === 'varias' ? [v, ...(azar() > .5 && !(q.solas || []).includes(v) ? [vs[0]] : [])].filter((x, k, l) => l.indexOf(x) === k) : v; }
    if (cat) r['CORE-01'] = cat; const vale = new Set([...ruta(C, r).principal, ...ruta(C, r).temas.flatMap(t => t.preguntas)].map(q => q.codigo));
    for (const q of C.preguntas) { const x = preguntas[q.codigo]; if (!vale.has(q.codigo) || r[q.codigo] == null) { x.omitidas++; continue; } const l = [r[q.codigo]].flat(); if ((q.na || []).includes(l[0])) { x.na++; continue; } x.n++; l.forEach(v => { x.dist[v] = (x.dist[v] || 0) + 1; }); } }
  return preguntas;
}
const PART = { elegibles: 81, participaron: 66, iniciadas: 69, completas: 66, duracion: { 180: 14, 210: 22, 240: 18, 300: 8, 390: 4 }, piloto: { iniciadas: 7, completas: 6, duracion: { 240: 4, 270: 2 } } };
const Z = [['37000', 'Centro', 21.122, -101.684, 14], ['37150', 'Panorama', 21.163, -101.69, 11], ['37290', 'Zona postal 37290', 21.098, -101.62, 9], ['37500', 'Zona postal 37500', 21.08, -101.7, 6]].map(([id, titulo, lat, lng, n]) => ({ zona: id, titulo, municipio: 'León', lat, lng, n, colonias: 1, cruces: n >= 10 ? { 'CORE-03': { instagram: 4, recomendacion: n - 4 }, 'CORE-21': { def_si: 6, prob_no: n - 6 } } : null }));
const DATOS = { C, PART, Z, buena: junta(66, 6), antes: junta(58, -12), cats: Object.fromEntries(['Baby Tanner', 'T6', 'T10', 'T12'].map((c, i) => [c, junta(12 + i * 3, 4 - i * 9, c)])) };

async function abre(ruta_, o = {}) {
  const ctx = await nav.newContext({ viewport: { width: o.ancho || 390, height: o.alto || 844 }, deviceScaleFactor: FOTOS ? 2 : 1, reducedMotion: 'reduce', colorScheme: o.oscuro ? 'dark' : 'light' }), p = await ctx.newPage();
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errores.push(`console: ${m.text()}`); });
  await ctx.addInitScript(({ o, ORG, D }) => {
    window.__l = []; let fallos = o.falla || 0; if (o.oscuro) localStorage.setItem('tos-tema', 'oscuro');
    // Llave de prueba, no la del club: firma de verdad para probar la boleta ciega.
    const P = 2n ** 521n - 1n, QQ = 2n ** 1279n - 1n, N = P * QQ, inv = (a, b) => { let x = a % b, y = b, u = 1n, v = 0n; while (x > 1n) { const c = x / y; [x, y] = [y, x % y]; [u, v] = [v, u - c * v]; } return (u % b + b) % b; }, pw = (b, e, m) => { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; };
    window.__verifica = f => pw(BigInt(f), 65537n, N).toString();
    const ed = (id, nombre, estado, x = {}) => ({ id, slug: nombre.toLowerCase().replace(' ', '-'), nombre, desde: '2026-07-01', hasta: '2026-12-31', abre: null, cierra: '2026-12-20T18:00:00Z', acceso: o.acceso || 'abierta', estado, version: 1, resumen: [{ escuchamos: 'Quieren enterarse antes de los cambios de horario.', haremos: 'Avisaremos con una semana de anticipación.' }], resumenPublico: false, participacion: D.PART, ...x });
    const eds = [ed('e2', 'Apertura 2026', o.estado || 'cerrada'), ed('e1', 'Clausura 2026', 'cerrada')];
    const R = {
      v2_public_context: () => ({ organizationId: ORG, organizationName: 'Tannery City FC', slug: 'tannery-city-fc', whatsappNumber: '4770000000', categories: [] }),
      v2_public_voz: () => o.voz === 'nada' ? { found: false } : { found: true, slug: 'apertura-2026', nombre: 'Apertura 2026', estado: o.voz === 'cerrada' ? 'cerrada' : 'publicada', pase: o.pase || 'listo', version: 1, colonias: true, llave: N.toString(), cuestionario: D.C, resumen: o.voz === 'cerrada' ? eds[0].resumen : null },
      v2_public_voz_colonias: p => [{ id: 'c1', nombre: 'León Moderno', municipio: 'León', cp: '37480' }].filter(c => c.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(p.busca.toLowerCase())),
      v2_public_voz_inicio: () => null, v2_public_voz_boleta: p => { if (fallos-- > 0) throw new Error('Failed to fetch'); return { firma: pw(BigInt(p.tapado), inv(65537n, (P - 1n) * (QQ - 1n)), N).toString() }; }, v2_public_voz_enviar: () => ({ ok: true }),
      v2_my_context: () => [{ user_id: 'u1', display_name: 'Mich', organization_id: ORG, organization_name: 'Tannery City FC', organization_slug: 'tannery-city-fc', role: o.rol || 'Presidencia', is_owner: !o.rol }],
      v2_my_navigation: () => ['inicio', 'encuestas', 'marketing', 'metricas'].map(c => ({ module_code: c, enabled: true, can_read: true, can_write: !o.lee })),
      v2_voz_panel: () => { if (o.niega) throw new Error('No tienes permiso para La Voz Tanner'); return { escribe: !o.lee, publica: !o.rol, colonias: 900, coloniasUbicadas: 800, ediciones: o.vacio ? [] : eds }; },
      v2_voz_resultados: p => ({ minimo: 5, cerrada: eds.find(e => e.id === p.edicion).estado === 'cerrada', total: o.sin ? 0 : 66, estado: 'cerrada', participacion: D.PART, cuestionario: D.C, preguntas: o.sin ? {} : p.categoria ? D.cats[p.categoria] : p.edicion === 'e1' ? D.antes : D.buena, categorias: Object.keys(D.cats), comentarios: ['Gracias por cuidar a los niños.', 'Me gustaría saber antes cuando cambia el horario.'] }),
      v2_voz_mapa: () => ({ cerrada: true, minimo: 5, total: 52, ocultas: true, zonas: D.Z }),
      v2_voz_acciones: () => [{ id: 'a1', hallazgo: 'La limpieza quedó debajo de 80%', dimension: 'Operaciones', indicador: 'limpieza', prioridad: 'alta', accion: 'Limpieza de baños antes de cada turno', responsable: 'Operaciones', fecha_objetivo: '2027-01-31', estado: 'en_curso', evidencia: '' }],
      v2_voz_cuestionario: () => ({ cuestionario: D.C, problema: null, categorias: ['Baby Tanner', 'T6'] }), v2_voz_familias: () => [{ id: 'f1', token: 'tok-1', invitada: false, nombre: 'Familia Prueba', telefono: '4771234567', hijos: 'Leo' }],
      v2_voz_estado: p => { eds[0].estado = p.estado; return {}; }, v2_voz_guardar: () => ({ id: 'e2' }), v2_voz_guarda_accion: () => ({ id: 'a2' }), v2_voz_resumen: () => null, v2_voz_invitada: () => null
    };
    window.__fake = { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (n, a) => { window.__l.push({ n, a: JSON.parse(JSON.stringify(a || {})) }); try { return { data: R[n] ? JSON.parse(JSON.stringify(R[n](a) ?? null)) : null, error: null }; } catch (e) { return { data: null, error: { message: e.message } }; } },
      from: () => ({ select() { return this; }, eq() { return this; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }), storage: { from: () => ({}) }, channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {} };
  }, { o, ORG, D: DATOS });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await ctx.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fake; }' }));
  await p.goto(BASE + ruta_, { waitUntil: 'domcontentloaded' }); return p;
}
const llamadas = (p, n) => p.evaluate(n => window.__l.filter(x => x.n === n).map(x => x.a), n);
const titulo = p => p.locator('h1').innerText(), LIGA = `/voz/?e=apertura-2026#i=${TOKEN}`;
const elige = async (p, r) => { const t = await titulo(p), q = C.preguntas.find(x => x.texto === t), v = [r[q.codigo] ?? q.opciones[0].v].flat(); for (const x of v) await p.click(`[data-v="${x}"]`); if (q.tipo === 'varias' || (q.alerta || []).includes(v[0])) await p.click('[data-a="siguiente"]'); await p.waitForFunction(t => document.querySelector('h1').innerText !== t, t); return q.codigo; };

{ // La ruta completa
  const p = await abre(LIGA, { falla: 1 }); await p.waitForSelector('[data-a="comenzar"]');
  await p.click('.vz-como summary'); revisa('[inicio] explica el anonimato fácil', /papelito sin nombre/.test(await p.innerText('.vz-como p'))); revisa('[inicio] el fondo de la página también es oscuro', await p.evaluate(() => getComputedStyle(document.documentElement).backgroundColor === getComputedStyle(document.body).backgroundColor && getComputedStyle(document.body).backgroundColor === 'rgb(7, 25, 30)'), await p.evaluate(() => getComputedStyle(document.body).backgroundColor));
  if (process.env.QA_CAPTURA) await p.screenshot({ path: `${process.env.QA_CAPTURA}/anonima.png`, fullPage: true });
  revisa('[inicio] nombre, anónima y 5 minutos', /Apertura 2026/i.test(await titulo(p)) && /anónima y voluntaria/.test(await p.innerText('main')) && /5 minutos/.test(await p.innerText('main')));
  revisa('[inicio] cabe a 390px', await cabe(p)); await foto(p, '1-inicio');
  await p.click('[data-a="comenzar"]');
  revisa('[pregunta] nada preseleccionado y 30 al empezar', await p.locator('[aria-pressed="true"]').count() === 0 && /1 de 3\d/.test(await p.innerText('.vz-barra')), await p.innerText('.vz-barra'));
  const r = { 'CORE-01': 'T10', 'CORE-02': 'pnr', 'CORE-12': 'nunca', 'CORE-13': 'regular', 'CORE-20': ['16:00', '17:00'], 'CORE-21': 'def_no', 'CORE-28': '2', 'CORE-29': 'no_seguro', 'CORE-30': '9', 'G-03': 'si', 'C-03': 'no', 'L-03': ['mensualidad'] };
  await elige(p, r); await p.fill('#vzCol', 'leon'); await p.waitForSelector('#vzCols button'); revisa('[colonia] busca sin acentos', /León Moderno/.test(await p.innerText('#vzCols'))); await foto(p, '2-colonia');
  await p.click('#vzCols button'); await p.waitForFunction(() => /conociste/.test(document.querySelector('h1').innerText));
  await p.click('[data-a="atras"]'); revisa('[regresar] conserva la colonia', /León Moderno/.test(await p.innerText('#vzCols'))); await p.click('[data-a="siguiente"]');
  const vistas = []; let ancho = true;
  for (let i = 0; i < 60; i++) {
    const t = await titulo(p); if (/platicarnos algo más/.test(t)) break; const q = C.preguntas.find(x => x.texto === t); if (!q) { revisa('[ruta] pantalla conocida', false, t); break; }
    ancho &&= await cabe(p); if (q.codigo === 'CORE-08') await foto(p, '3-pregunta', false);
    if (q.codigo === 'CORE-12') { await p.click('[data-v="nunca"]'); revisa('[seguridad] enseña el canal del club', /comunícate con Tannery City[\s\S]*Escribir por WhatsApp/.test(await p.innerText('#vzAyuda')) && !/911/.test(await p.innerText('#vzAyuda')) && /wa\.me\/524770000000$/.test(await p.getAttribute('#vzAyuda a', 'href'))); await foto(p, '4-seguridad'); await p.click('[data-v="nunca"]'); await p.click('[data-a="siguiente"]'); vistas.push(q.codigo); continue; }
    if (q.codigo === 'CORE-30') await foto(p, '5-nps', false); vistas.push(await elige(p, r));
  }
  revisa('[ruta] 28 esenciales más 8 adicionales como máximo', vistas.filter(c => c.startsWith('CORE')).length === 28 && vistas.length - 28 <= 8, vistas.join(' '));
  revisa('[ruta] no vio destinos ni anticipación', !vistas.includes('C-04') && !vistas.includes('C-05')); revisa('[ruta] todas caben a 390px', ancho);
  await foto(p, '6-mas'); revisa('[más] pregunta sí o no, sin elegir temas', await p.locator('.vz-dos button').count() === 2 && !(await p.locator('[data-tema]').count())); await p.click('[data-a="temas"]'); await p.waitForSelector('.vz-pregunta'); await foto(p, '6b-voluntaria');
  revisa('[más] van todas de corrido', (n => n >= 15 && n <= 17)(+(await p.innerText('.vz-barra span')).split(' de ')[1]), await p.innerText('.vz-barra span')); for (let i = 0; i < 25; i++) if (await elige(p, { 'D-04': 'na' }) === 'D-04') break; await p.click('.vz-pie [data-a="cerrar"]'); revisa('[más] se puede terminar en cualquiera', await p.waitForSelector('#vzTexto', { timeout: 4000 }).catch(() => null));
  await p.waitForSelector('#vzTexto'); await foto(p, '7-cierre');
  revisa('[borrador] vive en el teléfono y no trae el pase', await p.evaluate(t => { const v = JSON.stringify(localStorage); return v.includes('voz:apertura-2026') && !v.includes(t); }, TOKEN));
  await p.click('[data-a="enviar"]'); await p.waitForSelector('#vzError:not([hidden])'); revisa('[señal] avisa y deja reintentar', /siguen aquí/.test(await p.innerText('#vzError')));
  const b1 = await p.evaluate(() => window.__l.find(x => x.n === 'v2_public_voz_boleta').a.tapado); await p.click('[data-a="enviar"]'); await p.waitForFunction(() => /Gracias/i.test(document.querySelector('h1').innerText)); await foto(p, '8-fin');
  const bol = await llamadas(p, 'v2_public_voz_boleta'), [env] = await llamadas(p, 'v2_public_voz_enviar');
  revisa('[boleta] el reintento usa la misma', bol.length === 2 && bol[1].tapado === b1); revisa('[anonimato] el envío no lleva el pase ni quién es', !JSON.stringify(env).includes(TOKEN) && Object.keys(env).sort().join() === 'boleta,club_key,edicion,extra,firma,respuestas' && Object.keys(env.extra).sort().join() === 'comentario,profundizo,segundos', Object.keys(env).join());
  revisa('[anonimato] la boleta no se parece a lo que vio el club', !JSON.stringify(bol).includes(env.boleta) && !JSON.stringify(bol).includes(env.firma));
  revisa('[firma] la firma destapada vale', await p.evaluate(async e => { const h = async (b, i) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`voz-tanner:${i}:${b}`)))].map(x => x.toString(16).padStart(2, '0')).join(''); let t = ''; for (let i = 0; i < 6; i++) t += await h(e.boleta, i); return window.__verifica(e.firma) === BigInt(`0x${t.slice(0, 382)}`).toString(); }, env));
  revisa('[envío] respuestas completas y limpias', env.respuestas['CORE-02'] === 'c1' && env.respuestas['CORE-28'] === '2' && env.respuestas['D-04'] === 'na' && env.extra.profundizo === true);
  revisa('[borrador] se borra al enviar', await p.evaluate(() => !JSON.stringify(localStorage).includes('voz:apertura-2026'))); await p.context().close();
}
{ // Saltar todo: nada es obligatorio
  const p = await abre(LIGA); await p.click('[data-a="comenzar"]'); let i = 0; while (await p.locator('[data-a="saltar"]').count() && i++ < 60) await p.click('[data-a="saltar"]');
  await p.click('[data-a="cerrar"]'); await p.click('[data-a="enviar"]'); await p.waitForFunction(() => /Gracias/i.test(document.querySelector('h1').innerText)); revisa('[voluntaria] se puede saltar todo y enviar sin escribir', Object.keys((await llamadas(p, 'v2_public_voz_enviar'))[0].respuestas).length === 0); await p.context().close();
}
{ const p = await abre(LIGA); await p.click('[data-a="comenzar"]'); await p.click('[data-v="T6"]'); await p.waitForSelector('#vzCol'); await p.reload(); await p.waitForSelector('[data-a="seguir"]'); await p.click('[data-a="seguir"]'); revisa('[conexión] continúa donde se quedó', /colonia/.test(await titulo(p))); await p.context().close(); }
for (const [n, o, x] of [['usada', { pase: 'usado' }, /ya participó/], ['falta', { pase: 'falta' }, /liga de tu familia/], ['cerrada', { voz: 'cerrada' }, /ya cerró/], ['no existe', { voz: 'nada' }, /No encontramos/]]) { const p = await abre(LIGA, o); await p.waitForSelector('h1'); revisa(`[${n}] lo dice y no deja contestar`, new RegExp(x.source, 'i').test(await titulo(p)) && await p.locator('[data-a="comenzar"]').count() === 0, await titulo(p)); if (n === 'cerrada') { revisa('[cerrada] ustedes hablaron', /una semana de anticipación/.test(await p.innerText('main'))); await foto(p, '9-cerrada'); } await p.context().close(); }

{ // El club: reporte y áreas
  const p = await abre('/encuestas/voz/', { acceso: 'personal', ancho: 1360, alto: 900 }); await p.waitForSelector('.vi-calor'); await foto(p, 'a-reporte');
  const t = await p.innerText('#vzCuerpo'); revisa('[reporte] portada, NPS, continuidad y radiografía son gráficas', /66 de 81/.test(t) && await p.locator('.vi-heroe .vi-gente g').count() === 10 && await p.locator('#vzNps .vi-medidor path').count() === 3 && await p.locator('#vzCont .tb-aro').count() === 1 && await p.locator('.vi-radar').count() === 1 && await p.locator('.vi-anillos .va').count() === 4);
  revisa('[reporte] un punto por familia', await p.locator('.vi-puntos').first().evaluate(x => x.children.length > 40 && x.querySelectorAll('.si').length > 0)); revisa('[reporte] sin párrafos largos', await p.evaluate(() => [...document.querySelectorAll('#vzCuerpo p')].every(x => x.innerText.length < 95)));
  revisa('[reporte] frase ejecutiva', /familias están satisfechas/.test(t)); revisa('[reporte] comentarios sin datos al lado', /cuidar a los niños/.test(t)); revisa('[reporte] cabe', await cabe(p));
  await p.click('[data-kpi="csat"]'); revisa('[KPI] fórmula, válidas y meta', /Cómo se calcula[\s\S]*Respuestas válidas[\s\S]*Meta interna/.test(await p.innerText('#vzHoja'))); await foto(p, 'b-ficha', false); await p.click('[data-cierra]');
  for (const [k, n] of [['deportivo', 'Deportiva'], ['operaciones', 'Operaciones'], ['finanzas', 'Finanzas'], ['marketing', 'Marketing'], ['presidencia', 'Presidencia']]) { if (k === 'deportivo') await p.click('#vzVistas [data-k="areas"]'); await p.waitForSelector('#vzAreas'); await p.click(`#vzAreas [data-k="${k}"]`); revisa(`[área] ${n} trae gráficas`, await p.locator('#vzArea .tb-carta').count() > 1 && await cabe(p)); await foto(p, `c-area-${k}`); }
  await p.click('#vzVistas [data-k="mapa"]'); await p.waitForSelector('.vi-mapa'); await p.click('.vi-mapa g'); revisa('[mapa] zona con su cruce', /familias que respondieron[\s\S]*conociste/.test(await p.innerText('#vzHoja'))); await p.click('[data-cierra]'); await p.click('.vi-zonas li:last-child button'); revisa('[mapa] zona chica sin desglose', /no se desglosa/.test(await p.innerText('#vzHoja'))); await p.click('[data-cierra]'); await foto(p, 'd-mapa');
  await p.click('#vzVistas [data-k="acciones"]'); await p.waitForSelector('.vi-acciones'); await foto(p, 'e-mejoras'); await p.click('#vzAccN'); await p.fill('[name="hallazgo"]', 'x'); await p.fill('[name="accion"]', 'y'); await p.click('#vzHoja .tb-boton'); await p.waitForFunction(() => window.__l.some(x => x.n === 'v2_voz_guarda_accion')); revisa('[mejoras] guarda una acción', true); await p.context().close();
}
{ // La encuesta: abrir, mandar un link y ya
  const p = await abre('/encuestas/voz/', { estado: 'borrador' }), opc = async id => { await p.click('#vzOpc'); await p.click(id); }; await p.waitForSelector('#vzOpc'); await foto(p, 'f-encuesta');
  const t = await p.innerText('#voz'); revisa('[encuesta] sin palabras de sistema ni campos', !/borrador|revisión|piloto|prueba|catálogo/i.test(t) && await p.locator('#vzCuerpo :is(input,select,textarea)').count() === 0, t);
  revisa('[encuesta] un botón y «Opciones»', await p.locator('#vzCuerpo button').count() === 2 && await p.locator('#vzVistas').count() === 0); revisa('[encuesta] cabe', await cabe(p));
  await p.click('.vi-antes [data-ed="e1"]'); await p.waitForSelector('.vi-calor'); await foto(p, 'l-anterior'); revisa('[anteriores] abre la pasada y se puede regresar', /Clausura 2026/.test(await p.innerText('.tb-tope')) && await cabe(p)); await p.click('.vi-regresa'); await p.waitForSelector('#vzOpc'); revisa('[anteriores] arriba no hay selector', await p.locator('#voz select').count() === 0);
  await p.click('#vzOpc'); await foto(p, 'f2-opciones', false);
  const [v] = await Promise.all([p.context().waitForEvent('page'), p.click('#vzPrevia')]); await v.waitForSelector('[data-a="comenzar"]'); await v.click('[data-a="comenzar"]'); await v.click('[data-v="T6"]'); await v.waitForSelector('[data-v="pnr"]'); await v.fill('#vzCol', 'leon'); revisa('[previa] el buscador de colonias funciona', await v.waitForSelector('#vzCols button', { timeout: 4000 }).catch(() => null)); revisa('[previa] se recorre y no manda nada', !(await v.evaluate(() => window.__l.some(x => /voz/.test(x.n) && x.n !== 'v2_public_voz_colonias')))); await v.close();
  await p.click('#vzAjustes'); await foto(p, 'f3-ajustes', false); revisa('[ajustes] los campos caben en la hoja', await p.evaluate(() => { const h = document.getElementById('vzHojaC').getBoundingClientRect(), l = [...document.querySelectorAll('#vzHojaC :is(input,select)')].filter(i => i.offsetParent); return l.length === 3 && l.every(i => { const r = i.getBoundingClientRect(); return r.left >= h.left - 1 && r.right <= h.right + 1; }); })); await p.click('[data-cierra]');
  await opc('#vzPreg'); await p.evaluate(() => document.querySelectorAll('.vi-preguntas details').forEach(d => { d.open = true; })); await p.click('[data-p="C-04"]'); revisa('[condición] se ve y se edita', await p.locator('.vi-regla').count() === 2); await foto(p, 'g-pregunta', false);
  await p.click('#vzHoja .tb-boton'); await p.waitForFunction(() => window.__l.some(x => x.n === 'v2_voz_guardar')); const g = (await llamadas(p, 'v2_voz_guardar'))[0].datos.cuestionario; revisa('[condición] guardar sin cambios no altera nada', JSON.stringify(g) === JSON.stringify(C) || JSON.stringify(g.preguntas.map(x => [x.codigo, x.si, x.opciones, x.texto])) === JSON.stringify(C.preguntas.map(x => [x.codigo, x.si, x.opciones, x.texto])));
  await p.context().close();
}
{ const p = await abre('/encuestas/voz/', { estado: 'borrador' }); await p.waitForSelector('[data-estado="publicada"]'); await p.click('[data-estado="publicada"]'); await p.waitForSelector('.tosdlg'); revisa('[abrir] nada sale sin confirmar', (await llamadas(p, 'v2_voz_estado')).length === 0);
  await p.locator('.tosdlg button', { hasText: 'Abrir encuesta' }).click(); await p.waitForSelector('#vzWa'); const e = (await llamadas(p, 'v2_voz_estado')).map(x => x.estado), href = decodeURIComponent(await p.locator('#vzWa').getAttribute('href'));
  revisa('[abrir] pasa por revisión y queda abierta', e.join() === 'revision,publicada', e.join()); revisa('[abrir] siempre queda con cierre', new Date((await llamadas(p, 'v2_voz_guardar'))[0].datos.cierra) > new Date());
  revisa('[abierta] un solo link para todos, sin pase', /wa\.me\/\?text=[\s\S]*Contesta aquí:\n\S+\/voz\/\?club=tannery-city-fc&e=apertura-2026\n/.test(href) && !href.includes('#i='), href); revisa('[abierta] no pide las familias', (await llamadas(p, 'v2_voz_familias')).length === 0); revisa('[abierta] dos pestañas', await p.locator('#vzVistas button').count() === 2); revisa('[abierta] cabe', await cabe(p)); await foto(p, 'k-abierta');
  await p.click('#vzOpc'); await p.click('#vzCerrar'); await p.locator('.tosdlg button', { hasText: 'Cerrar encuesta' }).click(); await p.waitForSelector('.vi-calor'); revisa('[cerrar] pasa a resultados', (await llamadas(p, 'v2_voz_estado')).at(-1).estado === 'cerrada'); await p.context().close(); }
{ const p = await abre('/encuestas/voz/', { estado: 'publicada', acceso: 'personal' }); await p.waitForSelector('#vzFams li'); const href = decodeURIComponent(await p.locator('#vzFams a').getAttribute('href')); revisa('[por familia] el pase va después del #', href.includes('/voz/?club=tannery-city-fc&e=apertura-2026#i=tok-1'), href); await p.context().close(); }
for (const [n, o] of [['celular', {}], ['celular-oscuro', { oscuro: true }]]) { const p = await abre('/encuestas/voz/', o); await p.waitForSelector('.vi-calor'); revisa(`[${n}] cabe a 390px`, await cabe(p)); await foto(p, `i-${n}`); await p.context().close(); }
{ const p = await abre('/encuestas/voz/', { estado: 'publicada', oscuro: true }); await p.waitForSelector('#vzWa'); revisa('[oscuro] encuesta cabe', await cabe(p)); await foto(p, 'j-oscuro'); await p.context().close(); }
{ const p = await abre('/encuestas/voz/', { niega: true }); await p.waitForSelector('[role="alert"]'); revisa('[acceso] sin permiso no ve nada', /no tiene acceso/.test(await p.innerText('#voz'))); await p.context().close(); }
{ const p = await abre('/encuestas/voz/'); await p.waitForSelector('#vzNueva'); revisa('[siguiente] ofrece Clausura 2027 después de Apertura 2026', /Crear Clausura 2027/.test(await p.innerText('#vzNueva')), await p.innerText('#vzNueva'));
  await p.click('#vzNueva'); await p.locator('.tosdlg button', { hasText: /^Crear$/ }).click(); await p.waitForFunction(() => window.__l.some(x => x.n === 'v2_voz_guardar')); const d = (await llamadas(p, 'v2_voz_guardar'))[0].datos; revisa('[siguiente] un toque: nombre puesto, todas las preguntas y un solo link', d.nombre === 'Clausura 2027' && d.copiaDe === 'e2' && d.acceso === 'abierta' && d.cuestionario.preguntas.length === C.preguntas.length && !d.cuestionario.preguntas.some(q => q.nivel === 'banco'), d.nombre); await p.context().close(); }
{ const p = await abre('/encuestas/voz/', { rol: 'Marketing', lee: true, sin: true }); await p.waitForSelector('#vzVacio'); revisa('[lectura] ve el reporte, no edita', await p.locator('#vzNueva').count() === 0 && /primer grupo sale con 10/.test(await p.innerText('#vzCuerpo'))); await p.context().close(); }

await nav.close(); srv.close(); const mal = revisiones.filter(r => !r.ok);
mal.forEach(r => console.error(` - ${r.n} :: ${r.d}`)); errores.forEach(e => console.error(`   ${e}`));
if (mal.length || errores.length) { console.error(`La Voz Tanner humo FAILED · ${mal.length} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`La Voz Tanner humo OK · ${revisiones.length} revisiones`);
