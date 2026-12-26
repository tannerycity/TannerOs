/* QA · RENDIMIENTO: los monitores dicen la verdad.
 * Levanta /qa/ REAL con un Supabase falso de tiempos conocidos y revisa que el
 * número sea el del módulo, que mida de uno en uno y sólo al pedirlo, que
 * compare con la medición anterior y que lo real del equipo salga aparte. */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { mediana, tiempo, nivel, cambio, METAS, mide } from '../v2/qa/rendimiento.js';

const revisiones = []; const revisa = (n, ok, d = '') => revisiones.push([n, !!ok, d]);
revisa('Mediana: ignora la muestra rara', mediana([90, 4000, 100]) === 100);
revisa('Mediana sin datos no inventa un cero', mediana([]) === null && tiempo(null) === '—');
revisa('ms abajo de un segundo, s arriba', tiempo(999) === '999 ms' && tiempo(1000) === '1.0 s' && tiempo(3840) === '3.8 s');
revisa('Metas: 500 rápido, 501 aceptable, 1501 lento', nivel(500, METAS.datos) === 'bien' && nivel(501, METAS.datos) === 'medio' && nivel(1501, METAS.datos) === 'mal');
revisa('30 ms de diferencia es ruido; 400 no', cambio(130, 100).tipo === 'igual' && cambio(100, 500).tipo === 'mejor' && cambio(900, 500).tipo === 'peor');
{ let t = 0; const pasos = [10, 900, 20]; let i = 0; const r = await mide(async () => { t += pasos[i++]; }, 3, () => t); revisa('Mide 3 veces y cuenta la de en medio', r.ms === 20 && r.min === 10 && r.max === 900, JSON.stringify(r)); }

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/qa/') p = '/v2/qa/index.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, r));
const ORG = '00000000-0000-4000-8000-00000000000a';
const MODS = ['qa','players','prospects','commerce','billing','attendance','calendar','admin'].map(c => ({ module_code:c, module_name:c, enabled:true, can_read:true, can_write:false }));
const tarda = { v2_players:60, v2_orders:900, v2_prospects:1700 }; let niega = ['v2_cashier_snapshot'];
const D = { v2_my_context:[{ user_id:'u1', display_name:'Mich', organization_id:ORG, organization_name:'QA', role:'Presidencia', is_owner:true }], v2_my_modules:MODS, v2_business_rules:[], v2_qa_integrity:{ canonicalDmlLocked:true, rules:{} }, v2_qa_runs:[],
  v2_usage_health_summary:[{ module:'inicio', loads:40, avgMs:940, slow:0, errors:0 }, { module:'taquilla', loads:3, avgMs:5200, slow:2, errors:1 }, { module:'<b>x', loads:1, avgMs:10, slow:0, errors:0 }] };
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });
const c = await nav.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:2, serviceWorkers:'block' });
await c.addInitScript(() => { localStorage.setItem('tosQaLastAutoSmoke', String(Date.now())); localStorage.setItem('sb-pacnegivzgxpanphrnwp-auth-token', JSON.stringify({ access_token:'eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjQxMDI0NDQ4MDAsInN1YiI6IngifQ.x', refresh_token:'x', token_type:'bearer', expires_in:9e6, expires_at:4102444800, user:{ id:'u1', app_metadata:{}, user_metadata:{} } })); });
const p = await c.newPage(); const errores = [], pedidas = []; let vuelo = 0, tope = 0; p.on('pageerror', e => errores.push(e.message));
await c.route(/^https?:\/\/(?!localhost)/, async (r) => {
  const fn = (r.request().url().match(/rpc\/(\w+)/) || [])[1], H = { 'access-control-allow-origin':'*', 'access-control-allow-headers':'*' };
  if (r.request().method() === 'OPTIONS') return r.fulfill({ status:200, headers:H });
  if (!fn) return r.abort();
  pedidas.push(fn); vuelo++; tope = Math.max(tope, vuelo); await new Promise(x => setTimeout(x, tarda[fn] || 20)); vuelo--;
  if (niega.includes(fn)) return r.fulfill({ status:400, headers:H, json:{ message:'Not authorized' } });
  return r.fulfill({ headers:H, json:D[fn] ?? [] });
});
const PAG = `http://localhost:${srv.address().port}/qa/`;
await p.goto(PAG); await p.waitForSelector('#view:not(.hidden)');
await p.click('[data-view="performance"]'); await p.waitForSelector('[data-pantalla="inicio"]');
revisa('Abrir la pestaña no mide nada', !pedidas.includes('v2_players') && !pedidas.includes('v2_orders'));
revisa('Equipo: Inicio 940 ms, rápido', /940 ms/.test(await p.textContent('[data-pantalla="inicio"]')) && /Rápido/.test(await p.textContent('[data-pantalla="inicio"]')));
const taq = await p.textContent('[data-pantalla="taquilla"]');
revisa('Equipo: Taquilla 5.2 s, lento, y avisa que son pocas muestras', /5\.2 s/.test(taq) && /Lento/.test(taq) && /pocas muestras/.test(taq) && /1 con error/.test(taq), taq);
revisa('El nombre del módulo sale como texto', await p.locator('.rm-lista .rm-nombre b b').count() === 0);
const mideTodo = async () => { await p.click('[data-rm-medir]'); await p.waitForFunction(() => !document.querySelector('[data-rm-medir]').disabled, null, { timeout:30000 }); };
pedidas.length = 0; tope = 0; await mideTodo();
const ms = async id => p.evaluate(i => { const t = document.querySelector(`[data-monitor="${i}"] strong`).textContent; const n = parseFloat(t); return / ms$/.test(t) ? n : n * 1000; }, id);
const clase = id => p.getAttribute(`[data-monitor="${id}"]`, 'class');
const [j, t, f] = [await ms('jugadores'), await ms('tienda'), await ms('prospectos')];
revisa('Jugadores (60 ms) marca su tiempo y rápido', j >= 55 && j < 400 && /rm-bien/.test(await clase('jugadores')), j);
revisa('Tienda (900 ms) marca aceptable', t >= 890 && t < 1400 && /rm-medio/.test(await clase('tienda')), t);
revisa('Fichajes (1.7 s) marca lento', f >= 1690 && f < 2400 && /rm-mal/.test(await clase('prospectos')), f);
revisa('Sin permiso lo dice, no pone un número', /no tiene este módulo/.test(await p.textContent('[data-monitor="taquilla"]')) && /—/.test(await p.textContent('[data-monitor="taquilla"] strong')));
revisa('Cada módulo se mide 3 veces, uno por uno (sólo Inicio pide 4 juntas)', pedidas.filter(x => x === 'v2_orders').length === 3 && tope === 4, `${tope}`);
revisa('El resumen nombra al más lento', /Fichajes/.test(await p.textContent('[data-rm-cuando]')));
revisa('Medir no escribe en la base', !pedidas.some(x => /record|save|ping|health$/.test(x)), pedidas.join());
if (process.env.FOTO) await p.screenshot({ path:process.env.FOTO + '-1.png', fullPage:true });
tarda.v2_prospects = 100; niega = []; D.v2_cashier_snapshot = {}; await p.reload(); await p.waitForSelector('#view:not(.hidden)'); await p.click('[data-view="performance"]');
revisa('Al volver se ve la última medición', await ms('prospectos') === f, `${await ms('prospectos')} / ${f}`);
await mideTodo();
revisa('Fichajes ahora sale más rápido que antes, con su barra', /más rápido/.test(await p.textContent('[data-monitor="prospectos"]')) && await p.locator('[data-monitor="prospectos"] .rm-barras i').count() === 2);
revisa('En el celular nada se sale de la pantalla', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
revisa('Sin errores de página', !errores.length, errores.join());
if (process.env.FOTO) { await p.screenshot({ path:process.env.FOTO + '-2.png', fullPage:true }); await p.setViewportSize({ width:1200, height:900 }); await p.screenshot({ path:process.env.FOTO + '-3.png', fullPage:true }); }
await nav.close(); srv.close();
const mal = revisiones.filter(r => !r[1]);
if (mal.length) { mal.forEach(m => console.error('✗', m[0], m[2])); process.exit(1); }
console.log(`Rendimiento OK · ${revisiones.length} revisiones: cada monitor dice lo que tarda su módulo`);
