/* AGENDA PÚBLICA · TANNER CALENDAR (28/12/2026).
 *
 * Presidencia: "que el calendario sea el mismo, el público y el interno, en
 * el diseño; oscuro, estilo Apple, con sus filtros chidos". Levanta /agenda/
 * REAL con un Supabase falso, a 390px: vistas Mes · Semana · Lista, filtro por
 * categoría (y que se recuerde), tipos que se prenden y apagan, el día sin
 * entrenamiento en rojo y nunca cumpleaños.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(4772, r));

const hoy = new Date(); const Y = hoy.getFullYear(), M = hoy.getMonth();
const pad = v => String(v).padStart(2, '0');
const iso = (d, h = 17, m = 0) => new Date(Y, M, d, h, m).toISOString();
const ITEMS = [];
for (const d of [2, 9, 13, 16]) ITEMS.push({ source:'session', startsAt: iso(d, 17), title:'Entrenamiento', detail:'T6', family:'sport' }, { source:'session', startsAt: iso(d, 17, 30), title:'Entrenamiento', detail:'T10', family:'sport' });
ITEMS.push(
  { source:'match', startsAt: iso(13, 12), allDay:true, title:'T10 · vs Leones', detail:'Copa', family:'sport' },
  { source:'event', startsAt: iso(19, 18), title:'Posada Tanner', kind:'event', family:'community' },
  { source:'rule', startsAt: iso(5, 12), allDay:true, title:'Último día de pago', kind:'payment_deadline', family:'admin' },
  { source:'sin_entreno', startsAt: iso(24, 12), allDay:true, title:'Nochebuena', detail:'T10 · T12', family:'closed' },
  { source:'birthday', startsAt: iso(11, 12), allDay:true, title:'Cumpleaños de Gilberto', family:'birthday' });

const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ n, ok, d });
const ctxNav = await nav.newContext({ viewport: { width: 390, height: 844 } });

async function abre() {
  const pg = await ctxNav.newPage();
  pg.on('pageerror', e => errores.push('pageerror: ' + e.message));
  await pg.addInitScript(({ ITEMS }) => {
    window.__fake = { rpc: async (n) => ({ data: n === 'v2_public_calendar' ? { club:{ name:'Tannery City FC' }, published:true, items: ITEMS } : null, error: null }) };
  }, { ITEMS });
  await pg.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function createClient(){ return window.__fake; }' }));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.goto(`http://127.0.0.1:4772/agenda/?club=tannery&mes=${Y}-${pad(M + 1)}`, { waitUntil:'domcontentloaded' });
  await pg.waitForSelector('#agView:not(.hidden)', { timeout: 8000 });
  await pg.waitForTimeout(200);
  return pg;
}
const celda = (pg, d) => pg.evaluate((d) => document.querySelector(`#agMesGrid .day[data-day$="-${d}"]`)?.textContent || '', pad(d));

{
  const pg = await abre();
  revisa('[vistas] Mes · Semana · Lista y abre en Mes', (await pg.textContent('#agVistas')).replace(/\s+/g, '') === 'MesSemanaLista' && await pg.getAttribute('#agVistas [data-vista="cal"]', 'aria-pressed') === 'true' && await pg.isVisible('#agMesGrid'));
  revisa('[filtros] categorías Todas · T6 · T10 (de los entrenamientos)', (await pg.evaluate(() => [...document.querySelectorAll('.tcal-cats button')].map(b => b.textContent).join(' '))) === 'Todas T6 T10');
  revisa('[filtros] tipos sin cumpleaños en el público', (await pg.evaluate(() => [...document.querySelectorAll('.tcal-tipos button')].map(b => b.textContent).join(' '))) === 'Entrenos Partidos Eventos Pagos');
  const d13 = await celda(pg, 13);
  revisa('[mes] el día trae Partido y sus horas', /Partido/.test(d13) && /17:00/.test(d13) && /17:30/.test(d13), d13);
  revisa('[mes] el día sin entrenamiento sale en rojo', /Sin ent/.test(await celda(pg, 24)) && await pg.evaluate(() => document.querySelector('#agMesGrid .day[data-day$="-24"]').classList.contains('cerrado')));
  revisa('[privacidad] nunca cumpleaños', !/Gilberto|Cumpleaños de/.test(await pg.textContent('#agTcal')));
  revisa('[layout] nada se sale a 390px', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (process.env.QA_FOTO) await pg.screenshot({ path: process.env.QA_FOTO + '-agenda-mes.png', fullPage: true });

  await pg.click('.tcal-cats [data-cat="T6"]'); await pg.waitForTimeout(100);
  const d13t6 = await celda(pg, 13);
  revisa('[filtros] con T6: sin el partido de T10 ni su hora', /17:00/.test(d13t6) && !/17:30/.test(d13t6) && !/Partido/.test(d13t6), d13t6);
  revisa('[filtros] con T6: el aviso de T10 · T12 ya no sale', !/Sin ent/.test(await celda(pg, 24)));
  revisa('[filtros] lo del club (pago, posada) se ve con cualquier categoría', await pg.evaluate(() => !!document.querySelector('#agMesGrid .day[data-day$="-05"] .tcal-pt.fecha') && !!document.querySelector('#agMesGrid .day[data-day$="-19"] .tcal-pt.evento')));
  await pg.click('.tcal-tipos [data-tipo="entreno"]'); await pg.waitForTimeout(100);
  revisa('[filtros] apagar Entrenos quita las horas', !/17:00/.test(await celda(pg, 13)) && await pg.getAttribute('.tcal-tipos [data-tipo="entreno"]', 'aria-pressed') === 'false');
  await pg.close();
}
{
  const pg = await abre();
  revisa('[recuerda] al volver a abrir sigue en T6 y sin Entrenos', await pg.getAttribute('.tcal-cats [data-cat="T6"]', 'aria-pressed') === 'true' && await pg.getAttribute('.tcal-tipos [data-tipo="entreno"]', 'aria-pressed') === 'false');
  await pg.click('.tcal-cats [data-cat=""]'); await pg.click('.tcal-tipos [data-tipo="entreno"]'); await pg.waitForTimeout(100);
  await pg.click('#agMesGrid .day[data-day$="-13"]'); await pg.waitForTimeout(100);
  const det = (await pg.textContent('#agDetalle')).replace(/\s+/g, ' ');
  revisa('[día] tocar el 13 enseña su tarjeta: partido y horarios', /T10 · vs Leones/.test(det) && /17:00\s*T6/.test(det) && /17:30\s*T10/.test(det), det);
  await pg.click('#agVistas [data-vista="semana"]'); await pg.waitForTimeout(150);
  const sem = await pg.evaluate(() => ({ tira: document.querySelectorAll('#agSemana .tcal-semtira > *').length, sel: document.querySelector('#agSemana .tcal-sd.sel')?.dataset.day || '', tarjetas: document.querySelectorAll('#agSemana .tcal-tdia').length, mes: document.getElementById('agMesGrid').offsetParent !== null }));
  revisa('[semana] tira de 7 días con el 13 elegido y sus tarjetas, sin el mes', sem.tira === 7 && /-13$/.test(sem.sel) && sem.tarjetas >= 1 && !sem.mes, JSON.stringify(sem));
  if (process.env.QA_FOTO) await pg.screenshot({ path: process.env.QA_FOTO + '-agenda-semana.png', fullPage: true });
  await pg.click('#agVistas [data-vista="lista"]'); await pg.waitForTimeout(150);
  const n = await pg.evaluate(() => document.querySelectorAll('#agCal .tcal-tdia').length), dias = new Date(Y, M + 1, 0).getDate();
  revisa('[lista] una tarjeta por día del mes', n === dias, `${n}/${dias}`);
  const roja = (await pg.textContent(`#dia-${Y}-${pad(M + 1)}-24`)).replace(/\s+/g, ' ');
  revisa('[lista] el 24: "Sin entrenamiento · Nochebuena · T10 · T12"', /Sin entrenamiento/.test(roja) && /Nochebuena/.test(roja) && /T10 · T12/.test(roja), roja);
  revisa('[layout] nada se sale a 390px en Lista', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await pg.close();
}

await nav.close(); srv.close();
const malas = revisiones.filter(r => !r.ok);
for (const r of malas) console.error(` - ${r.n} :: ${r.d}`);
for (const e of errores) console.error(` ! ${e}`);
if (malas.length || errores.length) { console.error(`Agenda pública humo FAILED · ${malas.length} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Agenda pública humo OK · ${revisiones.length} revisiones: Mes · Semana · Lista, filtro por categoría que se recuerda, tipos, día sin entrenamiento y nunca cumpleaños`);
