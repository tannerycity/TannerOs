// Métricas de marketing en Chromium, con Supabase falso (02/11/2026, h58).
//
// Presidencia: "la quiero con métricas y todo... también quiero que la vea
// Zul... que la veas y puedas tomar decisiones". Revisa:
// Desde el 29/12/2026 es un tablero ("me lo mandas todo en una lista enorme"):
//   - Una sección a la vez y corta; ligas viejas siguen llegando.
//   - Cada gráfica se toca: día y valor, filtro por red, tablas que se ordenan.
//   - Lo que no se mide dice "Sin medir", nunca un cero.
//   - Un solo periodo para todo, y se recuerda. Se actualiza solo.
//   - Zul (con el permiso) ve todo menos lo cobrado y al staff; sin permiso, el aviso.
//   - Cabe a 390 px; nada sale a internet.
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { hoyMexico } from '../v2/metricas/metricas.js';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const TIPOS = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const ORG = '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';

// Fechas relativas a hoy (México), como las manda la base.
const HOY = hoyMexico();
const dia = n => new Date(Date.parse(`${HOY}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
const F = (fuente, negocio, metrica, d, valor) => ({ fuente, negocio, metrica, dia: d, valor });
const SEMANA = [7, 6, 5, 4, 3, 2, 1].map(dia);
const SERIE = {
  filas: [
    ...SEMANA.map((d, i) => F('instagram', 'club', 'alcance', d, 200 + i * 20)), F('instagram', 'club', 'nuevos_seguidores', dia(3), 8),
    F('instagram', 'club', 'seguidores', HOY, 992), F('instagram', 'tcp', 'seguidores', HOY, 360), ...SEMANA.map(d => F('instagram', 'tcp', 'alcance', d, 64)),
    ...SEMANA.map(d => F('facebook', 'club', 'visualizaciones', d, 250)), ...SEMANA.map(d => F('facebook', 'club', 'interacciones', d, 26)), F('facebook', 'club', 'seguidores', HOY, 460),
    ...SEMANA.map(d => F('facebook', 'tcp', 'visualizaciones', d, 56)), F('facebook', 'tcp', 'interacciones', dia(3), 1), F('facebook', 'tcp', 'seguidores', HOY, 427),
    F('search_console', 'club', 'clics', dia(4), 7), F('search_console', 'club', 'impresiones', dia(4), 29), F('search_console', 'club', 'posicion_ponderada', dia(4), 56)
  ],
  cuentas: [['facebook', 'club'], ['facebook', 'tcp'], ['instagram', 'club'], ['instagram', 'tcp'], ['search_console', 'compartido'], ['ga4', 'club'], ['ga4', 'compartido'], ['meta_ads', 'compartido'], ['gbp', 'club']].map(([fuente, negocio]) => ({ fuente, negocio })),
  sincronizaciones: [{ fuente: 'facebook', estado: 'ok', cuando: `${HOY}T12:15:00Z` }, { fuente: 'instagram', estado: 'ok', cuando: `${HOY}T12:15:00Z` },
    { fuente: 'search_console', estado: 'ok', cuando: `${HOY}T12:15:00Z` }, { fuente: 'ga4', estado: 'ok', cuando: `${HOY}T12:15:00Z` },
    { fuente: 'meta_ads', estado: 'ok', cuando: `${HOY}T12:15:00Z` }, { fuente: 'gbp', estado: 'bloqueada', cuando: `${HOY}T12:15:00Z`, detalle: 'Requiere acceso aprobado por Google' }],
  prospectos: [{ dia: dia(3), n: 2 }], inscripciones: [{ dia: dia(2), n: 1 }]
};
const TABLERO = kpis => ({ kpis });
const KPIS_PRES = [{ negocio: 'club', kpi: 'prospectos', valor: 2, anterior: 1 }, { negocio: 'club', kpi: 'inscripciones', valor: 1, anterior: 0 },
  { negocio: 'club', kpi: 'cobrado', valor: 18500, anterior: 15000 }, { negocio: 'club', kpi: 'costo_por_prospecto', valor: null, estado: 'no_disponible', nota: 'Sin gasto de campañas con prefijo CLUB- en el periodo.' }];

// Dos periodos completos, para ver las gráficas como en producción.
const LLENO = { ...SERIE, filas: Array.from({ length: 57 }, (_, i) => 57 - i).flatMap((n, i) => { const d = dia(n), o = Math.round(60 * Math.sin(i * .9) + 25 * Math.sin(i * 2.3)), s = [140, 40, 0, 10, 60, 30, 90][new Date(`${d}T12:00:00Z`).getUTCDay()];
  return [F('instagram', 'club', 'alcance', d, 260 + i * 3 + o + s), F('instagram', 'club', 'nuevos_seguidores', d, i % 3), F('instagram', 'club', 'seguidores', d, 950 + i), F('instagram', 'tcp', 'alcance', d, 30 + Math.round(o / 4)), F('instagram', 'tcp', 'nuevos_seguidores', d, i % 9 ? 0 : 1), F('instagram', 'tcp', 'seguidores', d, 340 + Math.round(i / 4)),
    F('facebook', 'club', 'visualizaciones', d, 280 + o + s), F('facebook', 'club', 'interacciones', d, 12 + i % 7), F('facebook', 'club', 'seguidores', d, 440 + Math.round(i * .8)), F('facebook', 'tcp', 'visualizaciones', d, 50), F('facebook', 'tcp', 'interacciones', d, 1), F('facebook', 'tcp', 'seguidores', d, 430 + Math.round(i / 8)),
    F('search_console', 'club', 'clics', d, 3 + i % 5 + Math.round(i / 12)), F('search_console', 'club', 'impresiones', d, 30 + i), F('search_console', 'club', 'posicion_ponderada', d, (30 + i) * 4.1), F('ga4', 'club', 'sesiones', d, i % 4)]; }),
  prospectos: [40, 33, 26, 22, 20, 15, 12, 9, 6, 3].map(n => ({ dia: dia(n), n: 1 + n % 3 })), inscripciones: [30, 18, 10, 4].map(n => ({ dia: dia(n), n: 1 })) };

let fallos = 0, corridas = 0;
const revisa = (n, ok, d = '') => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d ? `\n   ${d}` : ''}`); } };
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });

async function abre(opts = {}) {
  const ctx = opts.ctx || await nav.newContext({ viewport: { width: opts.ancho || 1280, height: 900 } });
  const p = await ctx.newPage();
  const errs = [], fuera = [];
  p.on('pageerror', e => errs.push(`pageerror: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(`console: ${m.text()}`); });
  await p.addInitScript(({ opts, ORG, SERIE, KPIS, HOY }) => {
    window.__llamadas = [];
    const R = {
      v2_my_context: () => [{ user_id: 'u1', display_name: opts.rol ? 'Zul' : 'Mich', organization_id: ORG, organization_name: 'Tannery City FC', organization_slug: 'tannery-city-fc', role: opts.rol || 'Presidencia', is_owner: !opts.rol }],
      v2_my_navigation: () => (opts.sinModulo ? ['inicio', 'tienda'] : opts.sinPermiso ? ['inicio', 'tienda', 'metricas'] : opts.rol ? ['inicio', 'tienda', 'metricas'] : ['inicio', 'direccion', 'metricas', 'patrocinadores', 'usuarios']).map(c => ({ module_code: c, enabled: true, can_read: true, can_write: !opts.rol })),
      v2_bi_serie: () => { if (opts.sinPermiso) throw new Error('Not authorized'); if (opts.falla) throw new Error('timeout'); return JSON.parse(JSON.stringify(SERIE)); },
      v2_home_resumen: ({ days }) => { if (opts.sinPermiso) throw new Error('Not authorized');
        const t = (evento, sin, fam, st) => [['sin_sesion', sin], ['familia', fam], ['staff', st]].flatMap(([quien, n]) => [{ evento, quien, aparato: 'celular', total: Math.round(n * .8) }, { evento, quien, aparato: 'web', total: n - Math.round(n * .8) }]);
        const dia = n => { const d = new Date(`${HOY}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
        return { desde: dia(days - 1), hasta: HOY, dias: days, midiendoDesde: dia(100), registros: 18, antes: { visita: 800, inscribir: 90, whatsapp: 40 },
          visitas: Array.from({ length: days }, (_, i) => ({ dia: dia(days - 1 - i), valor: 24 + (i * 7) % 19 })),
          toques: [...t('visita', 500, 400, 100), ...t('familias', 210, 330, 5), ...t('inscribir', 110, 10, 0), ...t('calendario', 60, 90, 5), ...t('tienda', 40, 50, 2), ...t('whatsapp', 45, 15, 0), ...t('entreno', 30, 85, 5), ...t('reglamento', 15, 10, 0), ...t('staff', 20, 0, 90), ...t('patrocinadores', 200, 120, 20)] }; },
      v2_publico_resumen: ({ lugar, days }) => { if (opts.sinPermiso) throw new Error('Not authorized'); const q = (evento, origen, total) => ({ evento, origen, aparato: 'celular', total }), P = 'p:11111111-1111-4111-8111-111111111111', K = 'k:22222222-2222-4222-8222-222222222222';
        const c = { foto: 31, tipo: 70, nombre: 68, apellidos: 67, nacimiento: 60, sexo: 60, motivo: 58, pierna: 55, escuela: 52, dia: 47, tutor: 45, telefono: 44, conocio: 42, aviso: 38 };
        return { desde: HOY, hasta: HOY, dias: days, midiendoDesde: opts.sinToques ? null : HOY, antes: {}, productos: { [P]: 'Jersey Black Edition', [K]: 'Kit de bienvenida' }, toques: opts.sinToques ? [] : lugar === 'registro'
          ? [q('abrio', 'instagram', 80), q('abrio', 'qr', 25), q('abrio', 'directo', 15), q('empezo', 'instagram', 72), q('intento', 'instagram', 40), q('termino', 'instagram', 20), q('termino', 'qr', 9), q('falta:foto', 'instagram', 11), ...Object.entries(c).map(([k, n]) => q(`campo:${k}`, 'instagram', n))]
          : [q('abrio', 'instagram', 90), q('agrego', 'instagram', 22), q('pagar', 'instagram', 12), q('pidio', 'instagram', 7), q(`ver:${P}`, 'instagram', 48), q(`ver:${K}`, 'instagram', 30), q(`agrego:${K}`, 'instagram', 12), q(`pidio:${K}`, 'instagram', 7), q(`agrego:${P}`, 'instagram', 3)] }; },
      v2_registro_a_cancha: () => ({ dias: 90, registros: 35, vinieron: 20, inscritos: 14, noContinuan: 2, sinMover: 14, medianaDias: 0, canales: [{ canal: 'Recomendación', registros: 15, inscritos: 5 }, { canal: 'Redes <b>', registros: 13, inscritos: 8 }] }),
      v2_usage_summary: ({ days }) => ({ users: 7, from: new Date(Date.parse(`${HOY}T12:00:00Z`) - (days - 1) * 864e5).toISOString().slice(0, 10), dau: Array.from({ length: days }, (_, i) => ({ day: new Date(Date.parse(`${HOY}T12:00:00Z`) - i * 864e5).toISOString().slice(0, 10), users: 1 + (i * 5) % 6 })).filter((_, i) => i % 6 !== 5),  modules: [{ module: 'inicio', opens: 156, users: 7 }, { module: 'jugadores', opens: 48, users: 6 }, { module: 'taquilla', opens: 39, users: 3 }, { module: 'asistencia', opens: 22, users: 4 }, { module: 'metricas', opens: 14, users: 2 }, { module: 'calendario', opens: 9, users: 2 }, { module: 'patrocinadores', opens: 5, users: 1 }] }),
      v2_usage_health_summary: () => [{ module: 'inicio', loads: 9, avgMs: 1400, slow: 0, errors: 0 }, { module: 'taquilla', loads: 9, avgMs: 5200, slow: 6, errors: 2 }],
      v2_staff_entradas: () => ({ mes: HOY.slice(0, 8) + '01', desde: HOY, personas: [{ nombre: 'Zul', rol: 'Presidencia', ultima: new Date().toISOString(), entradas: 12, dias: 6 }, { nombre: 'Profe Uno', rol: 'Formadores', ultima: new Date(Date.now() - 40 * 864e5).toISOString(), entradas: 0, dias: 0 }, { nombre: 'Profe Tres', rol: 'Formadores', ultima: new Date(Date.now() - 7 * 864e5).toISOString(), entradas: 0, dias: 0 }, { nombre: 'Profe Dos', rol: 'Formadores', ultima: null, entradas: 0, dias: 0 }] }),
      v2_metas: () => { if (opts.sinPermiso) throw new Error('Not authorized'); return { activos: 66, meta: opts.sinMeta ? null : window.__meta || 100, para: window.__para || null, edita: !opts.rol, meses: [{ mes: '2026-12-01', entraron: 0, seFueron: 7 }, { mes: '2026-11-01', entraron: 3, seFueron: 4 }, { mes: '2026-10-01', entraron: 9, seFueron: 5 }] }; },
      v2_set_meta: ({ target, due }) => { if (window.__noGuarda) throw new Error('timeout'); window.__meta = target; window.__para = due; return null; },
      v2_usage_errors: () => [{ module: 'taquilla', kind: 'js', reason: 'x is null <img src=x>', place: '/v2/taquilla/app.js:120', times: 2, last: `${HOY}T18:41:00Z` }, { module: 'club', kind: 'red', reason: 'Load failed', place: '', times: 9, last: `${HOY}T18:41:00Z` }],
      v2_staff_dias: () => ({ desde: HOY, filas: [{ dia: HOY, nombre: 'Zul <i>', rol: 'Presidencia', entradas: 5, ultima: `${HOY}T18:41:00Z` }, { dia: HOY, nombre: 'Mich', rol: 'Presidencia', entradas: 1, ultima: `${HOY}T17:00:00Z` }] }),
      v2_metricas_quienes: () => { const y = n => new Date(Date.parse(`${HOY}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10); return opts.rol ? { prospectos: null, inscritos: null } : { prospectos: [{ nombre: 'Niño Prueba Uno', dia: y(3), canal: 'Recomendación', estado: 'new', formulario: true, vino: true, inscrito: false }, { nombre: 'Niño Prueba Dos', dia: y(12), canal: 'Volante', estado: 'converted', formulario: true, vino: true, inscrito: true }], inscritos: [{ nombre: 'Niña Prueba Tres', dia: y(10), categoria: 'T8' }] }; },
      v2_home_marcas: () => [{ nombre: 'Marca Uno', vistas: 210, total: 34, web: true }, { nombre: 'Marca Dos', total: 12, web: true }, { nombre: 'Marca Tres', total: 0, web: false }],
      v2_sponsor_admin: () => ({ socialMetrics: opts.tiktok ? [{ entity: 'TC', channel: 'TikTok', metric: 'seguidores_total', value: 150, validation: 'CONFIRMADO', periodEnd: HOY }] : [] }),
      v2_bi_tablero: () => { if (opts.sinPermiso) throw new Error('Not authorized'); return { kpis: JSON.parse(JSON.stringify(KPIS)).filter(k => !(opts.rol && k.kpi === 'cobrado')) }; }
    };
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (n, prm) => { window.__llamadas.push({ n, prm: JSON.parse(JSON.stringify(prm || {})) }); try { return { data: R[n] ? R[n](prm) : null, error: null }; } catch (e) { return { data: null, error: { message: e.message } }; } },
      from: () => ({ select() { return this; }, eq() { return this; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }),
      storage: { from: () => ({}) }, channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { opts, ORG, SERIE: opts.lleno ? LLENO : SERIE, KPIS: KPIS_PRES, HOY });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => { fuera.push(r.request().url()); return r.abort(); });
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.goto(BASE + '/v2/metricas/index.html' + (opts.liga || ''), { waitUntil: 'domcontentloaded' });
  if (opts.sinModulo) await p.waitForURL(u => new URL(u).pathname === '/', { timeout: 8000 });
  else if (!opts.sinPermiso) await p.waitForSelector('#tbCuerpo > *', { timeout: 8000 });
  else await p.waitForSelector('#metDenied:not(.hidden)', { timeout: 8000 });
  return { p, ctx, errs, fuera };
}
const textos = (p, sel) => p.$$eval(sel, xs => xs.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(x => x.n === n).map(x => x.prm), n);

const foto = async (p, n, sel) => { if (!process.env.SHOTS) return; await p.waitForTimeout(450); const o = { path: `${process.env.SHOTS}/${n}.png` }; if (sel) await p.locator(sel).screenshot(o); else await p.screenshot({ ...o, fullPage: true }); };
const T = async (p, s) => (await textos(p, s)).join(' ').replace(/\s+/g, ' ');
const kpi = async (p, t) => (await textos(p, '.tb-kpi')).find(x => x.startsWith(t)) || '';
const ve = async (p, k) => { await p.click(`#tbSecciones [data-vista="${k}"]`); await p.waitForFunction(k => { const c = document.getElementById('tbCuerpo'); return c.dataset.vista === k && !c.hasAttribute('aria-busy'); }, k, { timeout: 5000 }); };
const cierra = p => p.click('#tbHoja [data-cierra]');

// Presidencia, con pocos datos: nada se inventa
{
  const { p, ctx, errs, fuera } = await abre();
  revisa('[secciones] seis, sin «Todo», y abre en Resumen', (await textos(p, '#tbSecciones button')).join() === 'Resumen,Redes sociales,Marketing,Registro,Tienda,TannerOS' && await p.getAttribute('#tbSecciones [data-vista="resumen"]', 'aria-pressed') === 'true');
  revisa('[dinero] vive en /dinero/: no se pide aquí', (await llamadas(p, 'v2_finance_analytics')).length === 0);
  revisa('[resumen] lo que te ven suma Instagram y Facebook', /3,570/.test(await kpi(p, 'Te vieron en redes')), await kpi(p, 'Te vieron en redes'));
  revisa('[resumen] sin periodo anterior no se inventa el cambio', !/%/.test(await kpi(p, 'Te vieron en redes')) && !/[▲▼]/.test(await kpi(p, 'Seguidores')), await kpi(p, 'Seguidores'));
  revisa('[resumen] prospectos, inscritos y lo cobrado', /Prospectos 2/.test(await kpi(p, 'Prospectos')) && /Inscritos 1/.test(await kpi(p, 'Inscritos')) && /18,500/.test(await kpi(p, 'Cobrado')));
  const h = await textos(p, '.tb-hacer > *');
  revisa('[resumen] qué hacer: máximo 3 y primero los registros sin respuesta', h.length >= 1 && h.length <= 3 && /^14 registros siguen sin respuesta/.test(h[0]), JSON.stringify(h));
  revisa('[resumen] dice a qué hora se actualizó', /^Actualizado a las \d/.test(await p.innerText('#tbHora')));
  await p.click('.tb-kpi[data-ir="tienda"]'); await p.waitForFunction(() => document.getElementById('tbCuerpo').dataset.vista === 'tienda');
  revisa('[resumen] tocar un número lleva a su sección', new URL(p.url()).hash === '#tienda');
  await ve(p, 'redes');
  revisa('[redes] club y TCP lado a lado', /1,452/.test(await kpi(p, 'Seguidores')) && /787/.test(await kpi(p, 'Seguidores')), await kpi(p, 'Seguidores'));
  revisa('[redes] lo que no hay dice "Sin medir", nunca 0', /TCP Sin medir/.test(await kpi(p, 'Seguidores nuevos')), await kpi(p, 'Seguidores nuevos'));
  revisa('[redes] con una semana de datos no se dice qué día es mejor', /Hacen falta 3 semanas/.test(await T(p, '#gSemana')));
  await p.click('[data-a="seguidores"]');
  revisa('[redes] con un solo día medido no se dibuja la tendencia', /no hay suficientes días/.test(await T(p, '#gRedes')));
  await ve(p, 'marketing');
  revisa('[marketing] el sitio sin visitas medidas dice "Sin medir"', /Sin medir/.test(await kpi(p, 'Visitas al sitio web')), await kpi(p, 'Visitas al sitio web'));
  revisa('[marketing] el camino: seis pasos, los que no se miden lo dicen', (await p.$$('.tb-camino li')).length === 6 && /Sin medir/.test((await textos(p, '.tb-camino li'))[2]) && /Inscritos 1/.test((await textos(p, '.tb-camino li'))[5]), JSON.stringify(await textos(p, '.tb-camino li')));
  revisa('[sin errores] pocos datos', !errs.length, errs.join(' | '));
  revisa('[red] nada sale a internet', !fuera.length, fuera.join(' '));
  await ctx.close();
}

// Presidencia, con dos periodos: el tablero completo
{
  const { p, ctx, errs } = await abre({ lleno: true, tiktok: true });
  await foto(p, 'tb-resumen-web');
  const alto = async () => p.evaluate(() => document.querySelector('#tbTablero').getBoundingClientRect().height);
  const altos = { resumen: await alto() };
  revisa('[resumen] con periodo anterior completo sí dice el cambio', /[▲▼] [+-]\d+% contra antes/.test(await kpi(p, 'Te vieron en redes')), await kpi(p, 'Te vieron en redes'));
  revisa('[resumen] una línea por negocio, con su nombre', (await p.$$('#gVistas .tb-trazo')).length === 2 && /TCP/.test(await T(p, '#gVistas .tb-leyenda')));
  // Se toca con mouse y con teclado
  await p.hover('#gVistas .tb-lienzo', { position: { x: 200, y: 60 } });
  revisa('[gráfica] al pasar el dedo dice el día y el valor de cada uno', /^\d+ \w+ .*\d.*TCP \d/.test(await T(p, '#gVistas .tb-globo')), await T(p, '#gVistas .tb-globo'));
  await p.focus('#gVistas .tb-lienzo'); await p.keyboard.press('Home');
  revisa('[gráfica] también con teclado', await p.getAttribute('#gVistas .tb-lienzo', 'aria-valuenow') === '0' && /\d/.test(await p.getAttribute('#gVistas .tb-lienzo', 'aria-valuetext')));

  await ve(p, 'redes'); await foto(p, 'tb-redes-web'); altos.redes = await alto();
  revisa('[redes] TikTok capturado a mano suma y sale en la dona', /TikTok 150/.test(await T(p, '#gDona')), await T(p, '#gDona'));
  revisa('[redes] las partes de la dona suman lo que dice el centro', await p.evaluate(() => { const n = t => Number(t.replace(/\D/g, '')); return n(document.querySelector('#gDona .tb-aro strong').textContent) === [...document.querySelectorAll('#gDona .tb-parte b')].reduce((s, b) => s + n(b.textContent), 0); }));
  revisa('[redes] dice qué día te ven más', /^El \p{L}+ es cuando más te ven$/u.test(await p.innerText('#gSemanaT')) && (await p.$$('#gSemana .tb-cols button')).length === 7, await p.innerText('#gSemanaT'));
  const antesRed = await kpi(p, 'Te vieron');
  await p.click('#gDona .tb-parte[data-k="facebook"]');
  revisa('[redes] tocar una red filtra todo', /Sólo Facebook/.test(await T(p, '#rQuita')) && await kpi(p, 'Te vieron') !== antesRed && /Sin medir/.test(await kpi(p, 'Seguidores nuevos')));
  await p.click('#rQuita');
  await p.click('#rNegocio [data-k="club"]');
  revisa('[redes] un solo negocio: se compara contra su periodo anterior', /Los 28 días anteriores/.test(await T(p, '#gRedes .tb-leyenda')) && (await p.$$('#gRedes .tb-trazo.antes')).length === 1);
  await p.click('[data-a="seguidores"]');
  revisa('[redes] tocar un número cambia la gráfica', await p.innerText('#gRedesT') === 'Seguidores' && await p.getAttribute('[data-a="seguidores"]', 'aria-pressed') === 'true');
  await p.click('#rNegocio [data-k="ambos"]'); await p.click('#rTabla');
  revisa('[redes] todo en una tabla, en una hoja', /Instagram Seguidores/.test(await T(p, '#tbHoja tbody tr')) && await p.$eval('#tbHoja', d => d.open));
  await cierra(p);

  await ve(p, 'marketing'); await foto(p, 'tb-marketing-web'); altos.marketing = await alto();
  revisa('[marketing] visitas a la app con su cambio', /1,000/.test(await kpi(p, 'Visitas a la app')) && /\+25%/.test(await kpi(p, 'Visitas a la app')));
  revisa('[marketing] lo más tocado va primero', /^Ya soy familia Tanner/.test((await textos(p, '#gBuscan li'))[0] || ''));
  await p.click('#mQuien [data-k="staff"]');
  revisa('[marketing] el filtro de staff cambia la lista', /^Staff/.test((await textos(p, '#gBuscan li'))[0] || ''));
  revisa('[marketing] patrocinadores: vistas y toques del logo', /Marca Uno 210 34 toques/.test(await T(p, '#gMarcas')), await T(p, '#gMarcas'));
  await p.click('[data-a="prospectos"]');
  revisa('[marketing] prospectos en columnas por semana, sumando el total', (await p.$$('#gMk .tb-cols button')).length === 4 && await p.evaluate(() => [...document.querySelectorAll('#gMk .tb-col-n')].reduce((s, b) => s + Number(b.textContent), 0) === Number(document.querySelector('[data-a="prospectos"] strong').textContent)));
  await p.click('#mFuentes');
  revisa('[marketing] fuentes: al día y la bloqueada con su motivo', /Instagram.*Al día/.test(await T(p, '.tb-fuentes')) && /acceso aprobado.*Bloqueada/.test(await T(p, '.tb-fuentes')), await T(p, '.tb-fuentes'));
  await cierra(p); await p.click('#mTabla');
  revisa('[marketing] todos los números: lugar en Google, gasto real en $0 y costo sin medir', /Posición promedio en Google/.test(await T(p, '#tbHoja')) && /Gasto en anuncios de Meta Club \$0/.test(await T(p, '#tbHoja')) && /Costo por prospecto Club Sin medir/.test(await T(p, '#tbHoja')), await T(p, '#tbHoja'));
  await cierra(p);

  await ve(p, 'registro'); await foto(p, 'tb-registro-web'); altos.registro = await alto();
  revisa('[registro] abrieron, terminaron y dónde se atoran', /120/.test(await kpi(p, 'Abrieron')) && /29 24 de cada 100/.test(await kpi(p, 'Lo terminaron')) && await p.innerText('#gCamposT') === 'Se atoran en Foto' && /Foto 43%/.test((await textos(p, '#gCampos li'))[0]), JSON.stringify(await textos(p, '#gCampos li')));
  revisa('[registro] canales sin meter HTML ajeno', /Redes <b> 13/.test(await T(p, '#gCanales')) && !(await p.$('#gCanales span b')), await T(p, '#gCanales'));
  await p.click('#gCamposMas'); revisa('[registro] los 14 campos, en la hoja', (await p.$$('#tbHoja li')).length === 14); await cierra(p);
  await p.click('#gLigas'); await p.click('[data-liga="qr"]'); await p.waitForSelector('#regLigaCaja img', { timeout: 4000 }).catch(() => {});
  revisa('[registro] liga por lugar, con QR para imprimir', /\/registro\/\?club=tannery-city-fc&utm_source=qr$/.test(await p.inputValue('#regLigaCaja input')) && !!(await p.$('#regLigaCaja [download]')));
  await cierra(p);

  await ve(p, 'tienda'); await foto(p, 'tb-tienda-web'); altos.tienda = await alto();
  revisa('[tienda] el producto que ven y nadie pide', /Lo ven y nadie lo pide: Jersey Black Edition\./.test(await T(p, '.tb-aviso')) && /Kit de bienvenida 30 12 7/.test(await T(p, '#gProd tbody')), await T(p, '#gProd tbody'));
  await p.click('#gProd thead [data-k="pidio"]');
  revisa('[tienda] la tabla se ordena tocando el título', /^Kit/.test((await textos(p, '#gProd tbody tr'))[0]) && await p.$eval('#gProd [aria-sort="descending"]', e => /Piden/.test(e.textContent)));

  await ve(p, 'tanneros'); await foto(p, 'tb-tanneros-web'); altos.tanneros = await alto();
  revisa('[TannerOS] cuántos entraron esta semana', /2 de 4 entraron en 7 días 1 nunca ha entrado/.test(await T(p, '#gActivos')), await T(p, '#gActivos'));
  revisa('[TannerOS] personas por día: los 28, con los días sin nadie', (await p.$$('#gDau .tb-cols button')).length === 28);
  revisa('[TannerOS] lo más usado y lo que tarda', /Inicio 156/.test(await T(p, '#gMods')) && /Taquilla 5\.2 s Tarda y falló 2 veces/.test(await T(p, '#gSalud')), await T(p, '#gSalud'));
  revisa('[TannerOS] última vez y entradas por persona', /Zul Presidencia Hoy .* 12 6/.test(await T(p, '#gGente tbody')) && /Hace 40 días/.test(await T(p, '#gGente tbody')) && /Hace 7 días .* – –/.test(await T(p, '#gGente tbody')) && /Nunca ha entrado/.test(await T(p, '#gGente tbody')), await T(p, '#gGente tbody'));
  await p.evaluate(() => window.scrollTo(0, 500)); const y0 = await p.evaluate(() => scrollY);
  await p.$eval('#eGente [data-k="nunca"]', b => b.click()); await p.waitForTimeout(100);
  revisa('[TannerOS] filtrar personas no te manda hasta arriba', y0 > 200 && await p.evaluate(() => scrollY) >= y0 - 60 && await p.getAttribute('#eGente [data-k="nunca"]', 'aria-pressed') === 'true', `${y0} → ${await p.evaluate(() => scrollY)}`);
  revisa('[TannerOS] filtrar a quien nunca entró', (await textos(p, '#gGente tbody tr')).length === 1 && /Profe Dos/.test(await T(p, '#gGente tbody')));
  await p.click('#gSin'); revisa('[TannerOS] lo que nadie abrió', /Utilería/.test(await T(p, '.tb-sin')) && !/Taquilla/.test(await T(p, '.tb-sin'))); await cierra(p);
  revisa('[corto] ninguna sección pasa de dos pantallas en computadora', Object.values(altos).every(a => a < 1800), JSON.stringify(altos));

  // Un periodo para todo, y se recuerda
  await p.click('#tbPeriodo [data-periodo="7"]'); await p.waitForFunction(() => window.__llamadas.some(l => l.n === 'v2_usage_summary' && l.prm.days === 7));
  await ve(p, 'redes');
  const ult = (await llamadas(p, 'v2_bi_serie')).at(-1);
  revisa('[periodo] 7 días: pide desde el periodo anterior hasta hoy', ult.desde === dia(14) && ult.hasta === HOY && ult.organization_id === ORG, JSON.stringify(ult));
  await p.click('#rNegocio [data-k="tcp"]');
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('#rNegocio');
  revisa('[periodo] se recuerdan sección, periodo y negocio', await p.getAttribute('#tbPeriodo [data-periodo="7"]', 'aria-pressed') === 'true' && await p.getAttribute('#rNegocio [data-k="tcp"]', 'aria-pressed') === 'true');
  revisa('[privacidad] a la base sólo se le piden totales', (await llamadas(p, 'v2_bi_serie')).every(x => Object.keys(x).sort().join() === 'desde,hasta,organization_id'));
  // Se actualiza solo
  const n0 = (await llamadas(p, 'v2_bi_serie')).length;
  await p.evaluate(() => { const r = Date.now; Date.now = () => r() + 6 * 60e3; document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForFunction(n => window.__llamadas.filter(x => x.n === 'v2_bi_serie').length > n, n0, { timeout: 4000 }).catch(() => {});
  revisa('[solo] a los 5 minutos vuelve a pedir los números sin tocar nada', (await llamadas(p, 'v2_bi_serie')).length === n0 + 1 && await p.isVisible('#rNegocio'));
  revisa('[menú] Métricas sigue en Marketing', (await p.$$eval('#sidebarNav a', as => as.map(a => a.textContent.trim()))).some(t => /Métricas/.test(t)));
  revisa('[sin errores] tablero completo', !errs.length, errs.join(' | '));
  await ctx.close();
}

// Ligas de antes, y una base que falla a medias
{
  const a = await abre({ liga: '#equipo' }); revisa('[ligas] #equipo llega a TannerOS', await a.p.getAttribute('#tbCuerpo', 'data-vista') === 'tanneros'); await a.ctx.close();
  const b = await abre({ falla: true }); revisa('[falla] si algo no carga se dice, y lo demás sale', /no cargaron/.test(await T(b.p, '.tb-aviso')) && /Pedidos en la tienda 7/.test(await kpi(b.p, 'Pedidos'))); 
  revisa('[falla] lo que no cargó no se vuelve cero', !/\b0\b/.test(await kpi(b.p, 'Prospectos')) && !/\b0\b/.test(await kpi(b.p, 'Te vieron')), await kpi(b.p, 'Prospectos')); await b.ctx.close();
}

// Todo lo que se toca abre su detalle, y nada queda sin respuesta
{
  const { p, ctx, errs } = await abre({ lleno: true, tiktok: true });
  const H = () => T(p, '#tbHoja'), sel = ['.tb-lienzo', '.tb-cols button', '.tb-dona button.tb-parte', 'button.tb-anillo', '.tb-mosaico>button', 'button.tb-f', '.tb-kpi[data-det]', '.tb-meta'];
  let tocadas = 0; const mudas = [];
  for (const k of ['resumen', 'redes', 'marketing', 'registro', 'tienda', 'tanneros']) {
    await ve(p, k);
    const m = await p.evaluate(async ({ sel, k }) => {
      const malas = [], l = [...document.querySelectorAll(sel.map(s => `#tbCuerpo ${s}`).join())].filter(e => !(k === 'redes' && e.classList.contains('tb-parte'))), h = document.getElementById('tbHoja');
      for (const e of l) { const c = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: c.left + c.width / 2, clientY: c.top + 5 })); await new Promise(r => setTimeout(r, 5));
        const t = h.innerText; if (!h.open || t.replace(/\s+/g, ' ').length < 25 || /NaN|undefined|Infinity|Invalid|\[object/.test(t)) malas.push(`${e.className}: ${t.slice(0, 80)}`); if (h.open) h.close(); }
      const quietas = [...document.querySelectorAll('#tbCuerpo .tb-graf')].filter(g => !g.querySelector('button,.se-toca,.tb-nada')).map(g => g.id);
      return { n: l.length, malas, quietas };
    }, { sel, k });
    tocadas += m.n; mudas.push(...m.malas, ...m.quietas.map(x => `${x} no se toca`));
  }
  revisa('[tocar] cada parte de cada gráfica abre su detalle, sin NaN ni vacíos', tocadas > 80 && !mudas.length, `${tocadas} · ${mudas.slice(0, 6).join(' | ')}`);
  await p.click('#gDau .tb-cols button:last-child'); await p.waitForFunction(() => /Mich/.test(document.getElementById('tbHoja').innerText), null, { timeout: 3000 }).catch(() => {});
  revisa('[quiénes] un día de la app dice quiénes entraron y a qué hora', /Quiénes Zul <i> Presidencia · última vez a las 12:41/.test(await H()) && /5 entradas/.test(await H()), await H()); await foto(p, 'tb-hoja-dia', '#tbHoja'); await cierra(p);
  await p.click('#gDau .tb-cols button:nth-child(4)'); await p.waitForTimeout(80);
  revisa('[quiénes] de antes de guardar nombres lo dice', /De antes sólo se sabe cuántos fueron/.test(await H()), await H()); await cierra(p);
  await p.click('#gActivos button'); revisa('[quiénes] el anillo separa quién entró y quién falta', /Entraron: 2 Zul .* Faltan: 2 Profe/.test(await H()), await H()); await cierra(p);
  await p.click('#gSalud button.tb-f'); await p.waitForTimeout(80);
  revisa('[fallas] dice qué pasó en palabras claras y sólo de esa pantalla', /Qué pasó La pantalla esperaba un dato que no llegó .*pm\. Para soporte: x is null <img src=x> \(\S*taquilla\/app.js:120\) 2 veces/.test(await H()) && !/internet/.test(await H()), await H()); await foto(p, 'tb-hoja-falla', '#tbHoja'); await cierra(p);
  await ve(p, 'resumen');
  revisa('[meta] cuánto falta y lo que mueve el número', /66 de 100 Tanners Faltan 34\. Este mes entraron 0 y se fueron 7\./.test(await T(p, '#tbMeta')), await T(p, '#tbMeta')); await foto(p, 'tb-meta-cel');
  await p.click('#tbMeta'); await foto(p, 'tb-hoja-meta', '#tbHoja'); await p.fill('#metaForma [name=target]', '120'); await p.evaluate(() => { document.querySelector('#metaForma [name=due]').value = new Date(Date.now() + 180 * 864e5).toISOString().slice(0, 10); window.__noGuarda = true; });
  await p.click('#metaForma button'); await p.waitForTimeout(80); revisa('[meta] si no se guarda lo dice y deja reintentar', /No se guardó/.test(await H()) && await p.isEnabled('#metaForma button'), await H());
  await p.evaluate(() => { window.__noGuarda = false; }); await p.click('#metaForma button'); await p.waitForFunction(() => !document.getElementById('tbHoja').open && /120/.test(document.getElementById('tbMeta').innerText), null, { timeout: 3000 }).catch(() => {});
  revisa('[meta] al guardar se cierra, se actualiza y dice cuántos al mes', /66 de 120 Tanners Faltan 54, \d+ más al mes para llegar el/.test(await T(p, '#tbMeta')), await T(p, '#tbMeta'));
  await ve(p, 'registro'); await p.click('#gCancha li:last-child button'); await p.waitForTimeout(80);
  revisa('[quiénes] inscritos del registro, con nombre y canal', /Niño Prueba Dos .*Volante Inscrito/.test(await H()) && !/Prueba Uno/.test(await H()), await H()); await cierra(p);
  await ve(p, 'marketing'); await p.click('[data-paso="inscritos"]'); await p.waitForTimeout(80); revisa('[quiénes] inscritos con su categoría', /Niña Prueba Tres .*T8/.test(await H()), await H()); await cierra(p);
  await ve(p, 'redes'); await p.evaluate(() => window.scrollTo(0, 300)); await p.$eval('[data-a="interacciones"]', b => b.click()); await p.waitForTimeout(60);
  revisa('[quieto] cambiar de número en Redes no mueve la página', Math.abs(await p.evaluate(() => scrollY) - 300) < 5, String(await p.evaluate(() => scrollY)));
  await p.focus('#gRedes .tb-lienzo'); await p.keyboard.press('Enter'); revisa('[tocar] la línea abre el día también con teclado', /Una semana antes/.test(await H()), await H()); await foto(p, 'tb-hoja-redes', '#tbHoja'); await cierra(p);
  revisa('[sin errores] tocar todo', !errs.length, errs.join(' | ')); await ctx.close();
}

// Zul: Operaciones con el permiso de Métricas
{
  const { p, ctx, errs } = await abre({ rol: 'Operaciones', lleno: true });
  revisa('[Zul] ve el tablero, sin TannerOS ni lo cobrado', (await textos(p, '#tbSecciones button')).join() === 'Resumen,Redes sociales,Marketing,Registro,Tienda' && !(await kpi(p, 'Cobrado')) && !(await kpi(p, 'Staff')));
  await ve(p, 'redes');
  revisa('[Zul] sin Patrocinadores: ni liga a Audiencia ni consulta de marcas', !(await p.$('a[href*="audiencia"]')) && !(await llamadas(p, 'v2_sponsor_admin')).length);
  revisa('[Zul] no se pide quién entró', !(await llamadas(p, 'v2_staff_entradas')).length && !(await llamadas(p, 'v2_usage_summary')).length);
  await ve(p, 'resumen'); await p.click('#tbMeta'); revisa('[Zul] ve la meta pero no la cambia', /Mes por mes Diciembre/.test(await T(p, '#tbHoja')) && !await p.$('#metaForma'), await T(p, '#tbHoja')); await cierra(p);
  await ve(p, 'marketing'); await p.click('[data-paso="prospectos"]'); await p.waitForTimeout(80);
  revisa('[Zul] sin permiso de Fichajes: cuántos sí, nombres no', /13 personas/.test(await T(p, '#tbHoja')) && /no sus nombres/.test(await T(p, '#tbHoja')) && !(await llamadas(p, 'v2_staff_dias')).length, await T(p, '#tbHoja')); await cierra(p);
  revisa('[sin errores] Zul', !errs.length, errs.join(' | '));
  await ctx.close();
}

// Sin el módulo: el shell lo regresa a Inicio. Con el módulo en el menú pero
// sin permiso en la base: el aviso, sin números.
{
  const { p, ctx } = await abre({ rol: 'Taquilla', sinModulo: true });
  revisa('[permiso] sin el módulo: regresa a Inicio', new URL(p.url()).pathname === '/');
  await ctx.close();
  const b = await abre({ rol: 'Taquilla', sinPermiso: true });
  revisa('[permiso] la base niega: el aviso y ningún número', await b.p.isVisible('#metDenied') && !(await b.p.$$('.tb-kpi')).length && !(await b.p.isVisible('#tbTablero')));
  await b.ctx.close();
}

// Teléfono: las seis secciones
{
  const { p, ctx, errs } = await abre({ ancho: 390, lleno: true, tiktok: true });
  for (const k of ['resumen', 'redes', 'marketing', 'registro', 'tienda', 'tanneros']) {
    await ve(p, k); await foto(p, `tb-${k}-cel`);
    const m = await p.evaluate(() => {
      const malos = [];
      for (const e of document.querySelectorAll('#tbTablero :is(span,b,strong,small,p,h2,li,a,button,td,th,em)')) {
        if (!e.offsetParent || e.closest('.tos-seg,.tb-tabla-caja,.tb-lienzo,.al-tocar,.tb-mosaico')) continue;
        const c = e.closest('.tb-carta,.tb-kpi,.tb-aviso')?.getBoundingClientRect(), r = e.getBoundingClientRect(); if (c && r.width && (r.right > c.right + 1 || r.left < c.left - 1)) malos.push(e.textContent.trim().slice(0, 40));
      }
      const pieza = [...document.querySelectorAll('#tbTablero .tb-mosaico>button')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map(e => e.textContent), t = document.querySelector('#tbSecciones').getBoundingClientRect();
      return { malos, pieza, ancho: document.documentElement.scrollWidth <= innerWidth + 1, nav: t.right <= innerWidth, alto: Math.round(document.querySelector('#tbTablero').getBoundingClientRect().height) };
    });
    revisa(`[390] ${k}: cabe, sin textos salidos y corto`, m.ancho && m.nav && !m.malos.length && !m.pieza.length && m.alto < 3400, JSON.stringify(m));
  }
  await p.evaluate(() => window.scrollTo(0, 900)); await p.waitForTimeout(150);
  await p.waitForTimeout(100); const sec = await p.evaluate(() => { const a = document.querySelector('#tbSecciones').getBoundingClientRect(), b = document.querySelector('.tos-topbar').getBoundingClientRect(); return { a: Math.round(a.top), b: Math.round(b.bottom) }; });
  revisa('[390] al bajar, las secciones siguen a la vista debajo de la barra', sec.a >= sec.b && sec.a < sec.b + 20, JSON.stringify(sec));
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(150);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/tb-fondo-cel.png` });
  revisa('[sin errores] teléfono', !errs.length, errs.join(' | '));
  await ctx.close();
}

await nav.close(); srv.close();
console.log(fallos ? `Métricas humo FAILED · ${fallos} de ${corridas}` : `Métricas humo OK · ${corridas} revisiones: seis secciones, gráficas que se tocan, sin ceros inventados, periodo, se actualiza solo, Zul, sin permiso, 390 px`);
process.exit(fallos ? 1 : 0);
