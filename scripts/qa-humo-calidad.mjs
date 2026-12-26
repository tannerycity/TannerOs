/* QA · TABLERO: el veredicto no miente.
 * Levanta /qa/ REAL con un Supabase falso y revisa que "Apto para publicar"
 * sólo salga con una revisión esencial de hoy en verde, que lo guardado se vea
 * al entrar, que lo real del equipo baje a un módulo de "En orden", y que las
 * pruebas de páginas busquen lo que esas páginas de verdad cargan. */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { veredicto, porcentaje, saludPorModulo, hace } from '../v2/qa/tablero.js';

const revisiones = []; const revisa = (n, ok, d = '') => revisiones.push([n, !!ok, d]);
const AHORA = Date.parse('2026-12-26T18:00:00Z');
const run = (suite, status, h, x = {}) => ({ suite, status, startedAt:new Date(AHORA - h * 36e5).toISOString(), passed:9, failed:status === 'failed' ? 2 : 0, warnings:status === 'warning' ? 1 : 0, ...x });
const v = (...xs) => veredicto(xs, AHORA).clave;
revisa('Sin revisiones: falta probar', v() === 'vencido');
revisa('Sólo la rápida en verde NO da Apto', v(run('smoke', 'passed', 1)) === 'vencido');
revisa('Esencial de hoy en verde: Apto', v(run('smoke', 'passed', 1), run('critical', 'passed', 2)) === 'apto');
revisa('Esencial de hace 25 h: vencida', v(run('critical', 'passed', 25)) === 'vencido' && v(run('critical', 'passed', 23)) === 'apto');
revisa('Rápida rota después de una esencial verde: No apto', v(run('smoke', 'failed', 1), run('critical', 'passed', 2)) === 'noapto');
revisa('Rápida verde no tapa una esencial rota', v(run('smoke', 'passed', 1), run('critical', 'failed', 2)) === 'noapto');
revisa('Rápida rota ya corregida por una esencial verde: Apto', v(run('critical', 'passed', 1), run('smoke', 'failed', 2)) === 'apto');
revisa('Advertencias: Apto con observaciones', v(run('full', 'warning', 1)) === 'observado');
revisa('No depende del orden en que lleguen', v(run('critical', 'passed', 2), run('smoke', 'failed', 1)) === 'noapto');
revisa('99.6% no se redondea a 100%', porcentaje({ passed:249, failed:1, warnings:0 }) === 99 && porcentaje({}) === null);
{ const s = saludPorModulo([{ module:'dinero', loads:1, avgMs:4000 }, { module:'finanzas', loads:3, avgMs:1000, errors:2 }, { module:'inventado', loads:9, avgMs:9 }]); revisa('El promedio del grupo pesa por aperturas', s.finance.ms === 1750 && s.finance.errores === 2 && Object.keys(s).length === 1, JSON.stringify(s)); }
revisa('Hace cuánto', hace(AHORA - 5 * 6e4, AHORA) === 'hace 5 min' && hace(AHORA - 26 * 36e5, AHORA) === 'hace 1 día');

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
const tarda = {}, niega = [];
const D = { v2_my_context:[{ user_id:'u1', display_name:'Mich', organization_id:ORG, organization_name:'QA', role:'Presidencia', is_owner:true }], v2_my_modules:MODS, v2_business_rules:[], v2_qa_integrity:{ canonicalDmlLocked:true, rules:{} }, v2_qa_runs:[{ id:'r1', suite:'critical', status:'failed', startedAt:new Date(Date.now() - 36e5).toISOString(), durationMs:5000, passed:25, failed:2, warnings:0, total:27, failures:[{ key:'route.pedido', name:'Pedido <img src=x onerror="window.__xss=1">', category:'Disponibilidad', status:'failed', detail:'x' }, { key:'security.dml', name:'Escritura directa', category:'Seguridad', status:'failed', detail:'y' }] }],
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
/* Las pruebas de página piden el archivo que esa página carga hoy. "Pedido" buscó
   uno viejo desde agosto y dejó en rojo todas las revisiones. */
const fuente = fs.readFileSync(path.join(RAIZ, 'v2/qa/app.js'), 'utf8');
const pares = [...fuente.matchAll(/routeTest\('[^']+','[^']+','([^']+)','[^']+',\{contains:'([^']+)'\}\)/g)];
for (const [, ruta, archivo] of pares) { const f = path.join(RAIZ, ruta, 'index.html'); if (fs.existsSync(f)) revisa(`${ruta} sí carga ${archivo}`, fs.readFileSync(f, 'utf8').includes(archivo)); }
revisa('Se revisaron las páginas públicas', pares.length >= 7, pares.length);

const PAG = `http://localhost:${srv.address().port}/qa/`;
await p.goto(PAG); await p.waitForSelector('#view:not(.hidden)');
const tx = s => p.textContent(s);
revisa('Al entrar ya se ve el veredicto guardado', /No apto/.test(await tx('#heroTitle')) && /2 bloqueantes/.test(await tx('#heroCopy')), await tx('#heroCopy'));
revisa('Cifras: 92% y 2 bloqueantes', await tx('#kpiPassRate') === '92%' && await tx('#kpiBlockers') === '2');
revisa('La pantalla más lenta es Taquilla, 5.2 s', await tx('#kpiSlow') === '5.2 s' && /Taquilla/.test(await tx('#kpiSlowDetail')));
revisa('Lo guardado sale en "Qué atender" como texto', await p.locator('#topFindings .status-failed').count() === 2 && !await p.evaluate(() => window.__xss));
revisa('Taquilla baja a Atención por lo que vive el equipo', /Atención/.test(await p.textContent('#moduleGrid tr:has([data-module="cashier"])')));
if (process.env.FOTO) await p.screenshot({ path:process.env.FOTO + '-antes.png', fullPage:true });
await p.click('#runSmoke'); await p.waitForFunction(() => document.body.classList.contains('qa-running')); await p.waitForFunction(() => !document.body.classList.contains('qa-running'), null, { timeout:30000 });
revisa('La rápida en verde no borra la esencial rota', /No apto/.test(await tx('#heroTitle')), await tx('#heroTitle') + ' ' + await tx('#heroCopy') + ' ' + await tx('#runnerStatus'));
revisa('Las cifras y "Qué atender" son de la revisión que decide: 2 bloqueantes, no 0', await tx('#kpiBlockers') === '2' && /Escritura directa/.test(await tx('#topFindings')));
revisa('Lo que ya pasó al repetirse sale de la lista', !/Pedido/.test(await tx('#topFindings')), await tx('#topFindings'));
revisa('El módulo con bloqueante abierto no sale "En orden"', /Bloqueado/.test(await tx('#moduleGrid tr:has([data-module="platform"])')));
revisa('Sin permiso de guardar, la corrida igual entra a la tendencia', await p.locator('#trend .qb-barra').count() === 2);
await p.click('[data-module-status="attention"]'); revisa('El filtro deja sólo lo que pide atención', await p.locator('#moduleGrid .status-passed').count() === 0 && await p.locator('#moduleGrid tr').count() > 0);
await p.click('[data-module-status=""]'); await p.click('[data-module="public"]'); revisa('Abrir un módulo enseña sus pruebas', /Pedido público/.test(await tx('#moduleDetailTests')));
for (const x of ['performance', 'runs', 'findings', 'rules', 'summary']) { await p.click(`.qa-tab[data-view="${x}"]`); revisa(`La pestaña ${x} abre sola`, await p.locator('.qa-view:not(.hidden)').count() === 1 && await p.isVisible(`#${x}View`)); }
revisa('En el celular nada se sale', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
revisa('Sin errores de página', !errores.length, errores.join());
if (process.env.FOTO) { await p.click('#closeModule'); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(900); await p.screenshot({ path:process.env.FOTO + '-cel.png', fullPage:true }); await p.setViewportSize({ width:1280, height:900 }); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(900); await p.screenshot({ path:process.env.FOTO + '-pc.png', fullPage:true }); }
await nav.close(); srv.close();
const mal = revisiones.filter(r => !r[1]);
if (mal.length) { mal.forEach(m => console.error('✗', m[0], m[2])); process.exit(1); }
console.log(`Tablero de Calidad OK · ${revisiones.length} revisiones: "Apto" sólo con lo esencial de hoy en verde`);
