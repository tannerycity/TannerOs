// Métricas de marketing en Chromium, con Supabase falso (02/11/2026, h58).
//
// Presidencia: "la quiero con métricas y todo... también quiero que la vea
// Zul... que la veas y puedas tomar decisiones". Revisa:
//   - Presidencia: recomendaciones (máx. 4, con su tipo en palabra), embudo
//     del club con dónde se pierde la pista, indicadores, lo cobrado, fuentes.
//   - Lo que no se mide dice "Sin medir", nunca un cero.
//   - TCP: su embudo y su alerta de Facebook; sin lo cobrado.
//   - Periodo: pide la serie del rango nuevo y se recuerda.
//   - Zul (Operaciones con el permiso): ve todo menos lo cobrado; el menú trae Métricas.
//   - Sin permiso: el aviso, sin números.
//   - Tendencia con el día y el valor al pasar el dedo; cabe a 390 px; nada sale a internet.
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { hoyMexico } from '../v2/metricas/metricas.js';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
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
      v2_bi_serie: () => { if (opts.sinPermiso) throw new Error('Not authorized'); return JSON.parse(JSON.stringify(SERIE)); },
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
      v2_usage_summary: () => ({ users: 7, modules: [{ module: 'inicio', opens: 156, users: 7 }, { module: 'jugadores', opens: 48, users: 6 }, { module: 'taquilla', opens: 39, users: 3 }] }),
      v2_usage_health_summary: () => [{ module: 'inicio', loads: 9, avgMs: 1400, slow: 0, errors: 0 }, { module: 'taquilla', loads: 9, avgMs: 5200, slow: 6, errors: 2 }],
      v2_staff_entradas: () => ({ mes: HOY.slice(0, 8) + '01', desde: HOY, personas: [{ nombre: 'Zul', rol: 'Presidencia', ultima: new Date().toISOString(), entradas: 12, dias: 6 }, { nombre: 'Profe Uno', rol: 'Formadores', ultima: new Date(Date.now() - 40 * 864e5).toISOString(), entradas: 0, dias: 0 }, { nombre: 'Profe Dos', rol: 'Formadores', ultima: null, entradas: 0, dias: 0 }] }),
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
  }, { opts, ORG, SERIE, KPIS: KPIS_PRES, HOY });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => { fuera.push(r.request().url()); return r.abort(); });
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.goto(BASE + '/v2/metricas/index.html', { waitUntil: 'domcontentloaded' });
  if (opts.sinModulo) await p.waitForURL(u => new URL(u).pathname === '/', { timeout: 8000 });
  else if (!opts.sinPermiso) await p.waitForSelector('.met-idea', { timeout: 8000 });
  else await p.waitForSelector('#metDenied:not(.hidden)', { timeout: 8000 });
  return { p, ctx, errs, fuera };
}
const textos = (p, sel) => p.$$eval(sel, xs => xs.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(x => x.n === n).map(x => x.prm), n);

// Presidencia, club
{
  const { p, ctx, errs, fuera } = await abre();
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/metricas-club.png`, fullPage: true });
  // 18/12/2026: el dinero vive en /dinero/. Métricas es Crecimiento y, desde el 26/12/2026, Home; sin pedir números de dinero.
  revisa('[una hoja] Crecimiento, Home, Registro, Tienda y Equipo: sin Dinero ni Cobranza', await p.$eval('#secCrecimiento', e => !e.hidden) && !(await p.$('#secDinero')) && !(await p.$('#secCobranza')) && (await textos(p, '#metSecciones button')).join() === 'Todo,Crecimiento,Home,Registro,Tienda,Equipo' && (await llamadas(p, 'v2_finance_analytics')).length === 0);
  // Home (h173): visitas, ranking y embudo, y el filtro por quién.
  const T = async s => (await textos(p, s)).join(' ').replace(/\s+/g, ' ');
  const reg = await T('#secRegistro');
  revisa('registro: abrieron, terminaron y dónde se atoran', /Abrieron el registro 120/.test(reg) && /Terminaron 29 24 de cada 100/.test(reg) && /Donde más se atoran: Foto\. 41 de 72/.test(reg) && (await p.$$('#regCamposL li')).length === 14, reg.slice(0, 300));
  revisa('registro: de dónde llegan y la cancha', /Instagram 80 20 terminaron/.test(reg) && /Se inscribieron 14 40 de cada 100/.test(reg) && /14 siguen como «Nuevo»/.test(reg) && !(await p.$('#secRegistro li b')), reg.slice(-900));
  await p.click('[data-liga="qr"]'); await p.waitForSelector('#regLigaCaja img', { timeout: 4000 }).catch(() => {});
  revisa('registro: liga por lugar, con QR para imprimir', /\/registro\/\?club=tannery-city-fc&utm_source=qr$/.test(await p.inputValue('#regLigaCaja input')) && !!(await p.$('#regLigaCaja img')) && !!(await p.$('#regLigaCaja [download]')));
  revisa('tienda: el producto que ven y nadie pide', /Lo ven y nadie lo pide: Jersey Black Edition\./.test(await T('#secTienda')) && /Kit de bienvenida 30 12 lo agregaron · 7 lo pidieron/.test(await T('#tieProdL')));
  const eq = await T('#secEquipo');
  revisa('equipo: última vez y entradas del mes por persona', /1 de 3 entraron en los últimos 7 días/.test(eq) && /Zul Presidencia Hoy .* 12 entradas este mes, en 6 días/.test(eq) && /Hace 40 días/.test(eq) && /Nunca ha entrado/.test(eq), eq.slice(0, 500));
  revisa('equipo: qué usan, qué nadie abre y qué tarda', /Jugadores 48 6 personas/.test(eq) && /Utilería/.test(await T('#eqSin')) && !/Taquilla/.test(await T('#eqSin')) && /Taquilla 5\.2 s 2 pantallas con error/.test(await T('#eqSaludL')), eq.slice(-400));
  await p.click('#registroPeriodo [data-dias="7"]'); await p.waitForTimeout(100);
  revisa('registro: cambiar el periodo vuelve a pedir', await p.evaluate(() => window.__llamadas.some(l => l.n === 'v2_publico_resumen' && l.prm.lugar === 'registro' && l.prm.days === 7)) && await p.getAttribute('#registroPeriodo [data-dias="7"]', 'aria-pressed') === 'true');
  if (process.env.SHOTS) for (const s of ['Registro', 'Tienda', 'Equipo']) await p.locator(`#sec${s}`).screenshot({ path: `${process.env.SHOTS}/met-${s}-web.png`, style: '.tos-topbar,.met-secciones,.fab,[class*=fab]{visibility:hidden!important}' });
  const home = (await textos(p, '#secHome')).join(' ').replace(/\s+/g, ' ');
  revisa('home: visitas, celular, cambio y toques por cada 100', /1,000/.test(home) && /80% en celular/.test(home) && /\+25%/.test(home) && /12 de cada 100 visitas/.test(home), home.slice(0, 400));
  revisa('home: toques por marca, y avisa a cuál le falta liga', /Marca Uno\s*34/.test((await textos(p, '#homeMarcas li'))[0]) && /Falta su página/.test((await textos(p, '#homeMarcas li'))[2]));
  revisa('home: el botón más tocado va primero', /Ya soy familia Tanner/.test((await textos(p, '.met-home-lista li'))[0] || ''));
  if (process.env.SHOTS) await p.locator('#secHome').screenshot({ path: `${process.env.SHOTS}/metricas-home-web.png`, style: '.v2-topbar,header.topbar,.fab,[class*=fab],[class*=topbar]{visibility:hidden!important}' });
  revisa('home: los filtros sin elegir se leen sobre fondo claro', await p.$eval('#homeQuien [aria-pressed="false"]', b => getComputedStyle(b).color.match(/\d+/g).slice(0, 3).every(c => +c < 110)));
  await p.click('#homeQuien [data-quien="staff"]');
  revisa('home: con el filtro de staff, lo más tocado es Staff', /^Staff/.test(((await textos(p, '.met-home-lista li'))[0] || '').trim()));
  await p.click('#homeQuien [data-quien="todos"]');
  // 24/12/2026: las redes del club y de TCP lado a lado, antes que todo.
  const fila = async (pg, k) => (await textos(pg, `#metRedes tr[data-fila="${k}"]`))[0] || '';
  revisa('0. redes: el total de cada negocio suma sus redes', /1,452.*787/.test((await textos(p, '#metRedes .met-total'))[0] || ''), (await textos(p, '#metRedes .met-total'))[0]);
  revisa('0. redes: Instagram y Facebook, club y TCP en la misma fila', /992.*360/.test(await fila(p, 'seguidores_ig')) && /1,750.*392/.test(await fila(p, 'vistas_fb')), await fila(p, 'vistas_fb'));
  revisa('0. redes: con un solo día medido no se inventa el crecimiento', !/desde el/.test(await fila(p, 'seguidores_ig')), await fila(p, 'seguidores_ig'));
  revisa('0. redes: lo que no hay dice "Sin medir"', /Sin medir/.test(await fila(p, 'nuevos_ig')), await fila(p, 'nuevos_ig'));
  revisa('0. TikTok sin datos: no hay fila y la liga lleva a capturarlo', !(await p.$('#metRedes [data-red="tiktok"]')) && await p.$eval('#metRedes .met-ir', a => a.getAttribute('href')) === '/patrocinadores/?vista=audiencia');
  {
    const t = await abre({ tiktok: true }); await t.p.waitForSelector('#metRedes [data-red="tiktok"]', { timeout: 5000 }).catch(() => {});
    revisa('0. TikTok capturado: sale con su fecha y suma al total', /150 Capturado al.*Sin medir/.test(await fila(t.p, 'tiktok_seguidores_total')) && /1,602/.test((await textos(t.p, '#metRedes .met-total'))[0]), await fila(t.p, 'tiktok_seguidores_total'));
    await t.ctx.close();
  }
  const ideas = await textos(p, '.met-idea');
  revisa('1. recomendaciones: entre 1 y 4, cada una dice su tipo en palabra', ideas.length >= 1 && ideas.length <= 4 && ideas.every(t => /^(Atención|Oportunidad|Va bien|Dato)/i.test(t)), JSON.stringify(ideas));
  revisa('1. club: el sitio sin medir sale como oportunidad', ideas.some(t => /^Oportunidad Tu sitio todavía no mide visitas/i.test(t)), JSON.stringify(ideas));
  const pasos = await textos(p, '#metEmbudo li');
  revisa('2. embudo del club: seis pasos de "te ven" a "inscritos"', pasos.length === 6 && /Te ven en redes/.test(pasos[0]) && /Inscritos/.test(pasos[5]), JSON.stringify(pasos));
  revisa('2. el embudo suma lo que te ven en redes (alcance IG + vistas FB)', /3,570/.test(pasos[0]), pasos[0]);
  revisa('2. el embudo marca dónde se pierde la pista', /se pierde la pista en «Entran a tus sitios»/.test(await p.innerText('#metEmbudoSub')) && (await p.$$('#metEmbudo li.corte')).length === 1);
  revisa('2. prospectos e inscritos del periodo', /Prospectos 2/.test(pasos[4]) && /Inscritos 1/.test(pasos[5]), JSON.stringify(pasos.slice(4)));
  const kpis = await textos(p, '.met-kpi');
  const kpi = t => kpis.find(x => x.startsWith(t)) || '';
  revisa('3. seguidores de Instagram = último valor (992)', /992/.test(kpi('Seguidores en Instagram')), kpi('Seguidores en Instagram'));
  revisa('3. lo que no se mide dice "Sin medir", nunca 0', /Sin medir/.test(kpi('Visitas a tus sitios')) && !/^Visitas a tus sitios.*\b0\b/.test(kpi('Visitas a tus sitios')), kpi('Visitas a tus sitios'));
  revisa('3. sin semana anterior no se inventa la flecha', !/vs 28 días antes/.test(kpi('Alcance en Instagram')) && /Sin periodo anterior/.test(kpi('Alcance en Instagram')), kpi('Alcance en Instagram'));
  revisa('3. posición de Google con su ayuda (más bajo es mejor)', /Posición promedio en Google.*1 es el primer resultado.*1\.9/.test(kpi('Posición promedio en Google')), kpi('Posición promedio en Google'));
  revisa('3. Presidencia ve lo cobrado', /Cobrado.*18,500/.test(kpi('Cobrado')), kpi('Cobrado'));
  revisa('3. sin anuncios: gasto en $0 real (la fuente está al día)', /\$0/.test(kpi('Gasto en anuncios')), kpi('Gasto en anuncios'));
  const fuentes = await textos(p, '#metFuentes li');
  revisa('4. fuentes: al día y la bloqueada con su motivo', fuentes.some(t => /Al día Instagram/.test(t)) && fuentes.some(t => /Bloqueada Perfil de Google.*acceso aprobado/.test(t)), JSON.stringify(fuentes));
  revisa('4. dice cuándo se actualizó', /Actualizado/.test(await p.innerText('#metActualizado')));
  // Tendencia: el día y el valor al pasar el mouse.
  const sp = await p.$('.met-kpi .met-spark');
  await sp.scrollIntoViewIfNeeded();
  const box = await sp.boundingBox();
  await p.mouse.move(box.x + box.width - 2, box.y + box.height / 2);
  const tip = await p.$eval('.met-kpi .met-spark .met-spark-tip', t => ({ visible: !t.hidden, texto: t.textContent }));
  revisa('5. tendencia: al pasar el mouse dice el día y el valor', tip.visible && /: \d/.test(tip.texto), JSON.stringify(tip));
  revisa('6. el menú trae Métricas en Marketing', (await p.$$eval('#sidebarNav a', as => as.map(a => a.textContent.trim()))).some(t => /Métricas/.test(t)));

  // TCP
  await p.click('#metNegocio [data-negocio="tcp"]');
  const ideasT = await textos(p, '.met-idea');
  revisa('7. TCP: lo primero es que Facebook casi no conversa', /^Atención Facebook de TCP casi no conversa/i.test(ideasT[0] || ''), JSON.stringify(ideasT));
  const pasosT = await textos(p, '#metEmbudo li');
  revisa('7. TCP: el embudo termina en reservas sin conectar', /Quieren reservar Sin medir/.test(pasosT.at(-1) || ''), JSON.stringify(pasosT));
  revisa('7. TCP: sin lo cobrado del club y con su operación sin conectar', !(await textos(p, '.met-kpi')).some(t => /^Cobrado/.test(t)) && (await textos(p, '.met-kpi')).some(t => /Operación de TCP.*Sin medir/.test(t)));

  // Periodo
  const antes = (await llamadas(p, 'v2_bi_serie')).length;
  await p.click('#metPeriodo [data-periodo="7"]');
  await p.waitForFunction(n => window.__llamadas.filter(x => x.n === 'v2_bi_serie').length > n, antes);
  const ult = (await llamadas(p, 'v2_bi_serie')).at(-1);
  const esperado = new Date(Date.parse(`${HOY}T12:00:00Z`) - 14 * 864e5).toISOString().slice(0, 10);
  revisa('8. 7 días: pide la serie desde el inicio del periodo anterior hasta hoy', ult.desde === esperado && ult.hasta === HOY && ult.organization_id === ORG, JSON.stringify(ult));
  const pagina2 = await ctx.newPage();
  await pagina2.close();
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('.met-idea');
  revisa('8. se recuerdan el negocio y el periodo', await p.getAttribute('#metNegocio [data-negocio="tcp"]', 'aria-pressed') === 'true' && await p.getAttribute('#metPeriodo [data-periodo="7"]', 'aria-pressed') === 'true');
  revisa('9. sólo agregados: nada de personas en lo que se pidió', (await llamadas(p, 'v2_bi_serie')).every(x => Object.keys(x).sort().join() === 'desde,hasta,organization_id'));
  revisa('sin errores de página (Presidencia)', !errs.length, errs.join(' | '));
  revisa('nada sale a internet', !fuera.length, fuera.join(' '));
  await ctx.close();
}

// Zul: Operaciones con el permiso de Métricas
{
  const { p, ctx, errs } = await abre({ rol: 'Operaciones' });
  revisa('10. Zul ve las métricas', (await p.$$('.met-kpi')).length > 5);
  revisa('10. sin Patrocinadores: ni liga a Audiencia ni consulta de marcas', !(await p.$('#metRedes .met-ir')) && (await llamadas(p, 'v2_sponsor_admin')).length === 0);
  revisa('10. Zul no ve lo cobrado', !(await textos(p, '.met-kpi')).some(t => /^Cobrado/.test(t)));
  revisa('10. a Zul el menú le muestra Métricas', (await p.$$eval('#sidebarNav a', as => as.map(a => a.textContent.trim()))).some(t => /Métricas/.test(t)));
  revisa('sin errores de página (Zul)', !errs.length, errs.join(' | '));
  await ctx.close();
}

// Sin el módulo: el shell lo regresa a Inicio. Con el módulo en el menú pero
// sin permiso en la base (por ejemplo, se lo quitaron): el aviso, sin números.
{
  const { p, ctx } = await abre({ rol: 'Taquilla', sinModulo: true });
  revisa('11. sin el módulo: regresa a Inicio', new URL(p.url()).pathname === '/');
  await ctx.close();
  const b = await abre({ rol: 'Taquilla', sinPermiso: true });
  revisa('11. la base niega: el aviso y ningún número', await b.p.isVisible('#metDenied') && !(await b.p.$$('.met-kpi')).length);
  await b.ctx.close();
}

// Teléfono
{
  const { p, ctx, errs } = await abre({ ancho: 390 });
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/metricas-390.png`, fullPage: true });
  const bs = await p.$$eval('#metSecciones button', l => l.map(b => ({ t: b.textContent.trim(), corta: b.scrollWidth > b.clientWidth + 1, d: Math.round(b.getBoundingClientRect().right), h: Math.round(b.getBoundingClientRect().height) })));
  const nav = await p.$eval('#metSecciones', n => ({ sw: n.scrollWidth, cw: n.clientWidth, ox: getComputedStyle(n).overflowX, der: Math.round(n.getBoundingClientRect().right) }));
  revisa('celular: las seis pestañas caben o se recorren, sin cortar texto', bs.length === 6 && bs.every(b => !b.corta) && nav.der <= 390 && (nav.sw <= nav.cw + 1 || nav.ox === 'auto'), JSON.stringify({ bs, nav }));
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/met-pestanas-cel.png` });
  if (process.env.SHOTS) for (const s of ['Registro', 'Tienda', 'Equipo']) await p.locator(`#sec${s}`).screenshot({ path: `${process.env.SHOTS}/met-${s}-cel.png`, style: '.tos-topbar,.met-secciones,.fab,[class*=fab]{visibility:hidden!important}' });
  if (process.env.SHOTS) await p.locator('#secHome').screenshot({ path: `${process.env.SHOTS}/metricas-home-cel.png`, style: '.v2-topbar,header.topbar,.fab,[class*=fab],[class*=topbar]{visibility:hidden!important}' });
  const ancho = await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
  revisa('12. cabe a 390 px sin scroll horizontal', ancho);
  // Ningún texto se sale de su tarjeta (26/11/2026: "checa que no se vea así en todos los textos").
  const salidos = await p.evaluate(() => {
    const malos = [];
    for (const el of document.querySelectorAll('.met-page span,.met-page b,.met-page strong,.met-page small,.met-page p,.met-page h2,.met-page h3,.met-page li,.met-page a')) {
      if (!el.offsetParent || el.closest('.tos-seg,.met-secciones,.met-spark,[hidden]')) continue;
      const caja = el.parentElement.closest('.met-tarjeta,.met-idea,.met-bloque,.met-seccion-head,.met-hero,article,li'); if (!caja) continue;
      const r = el.getBoundingClientRect(), c = caja.getBoundingClientRect();
      if (r.width && (r.right > c.right + 1 || r.left < c.left - 1)) malos.push((el.className || el.tagName) + ': ' + el.textContent.trim().slice(0, 40));
    }
    return malos;
  });
  revisa('12. ningún texto se sale de su tarjeta (390 px)', salidos.length === 0, salidos.slice(0, 6).join(' | '));
  revisa('sin errores de página (390 px)', !errs.length, errs.join(' | '));
  await ctx.close();
}

await nav.close(); srv.close();
console.log(fallos ? `Métricas humo FAILED · ${fallos} de ${corridas}` : `Métricas humo OK · ${corridas} revisiones: recomendaciones, embudo, sin ceros inventados, TCP, periodo, Zul sin lo cobrado, sin permiso, 390 px`);
process.exit(fallos ? 1 : 0);
