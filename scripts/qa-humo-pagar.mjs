/* LA LIGA DE PAGO (/pagar/?t=...), h115: la manda Cobranza por WhatsApp y el
 * papá paga con tarjeta SIN cuenta. Se prueba como la usa un papá en su
 * teléfono, y como la usaría alguien tramposo:
 *
 *   1. Abre y ve de quién (sólo el nombre de pila), cuánto y UN botón "Pagar $X".
 *   2. Puede pagar sólo una parte: el monto y el botón cambian, y viajan sólo
 *      esos conceptos con el token.
 *   3. Si Mercado Pago pide correo, se pide ahí mismo, se recuerda y sigue.
 *   4. Liga vencida o mal copiada: lo dice claro, sin botón de pagar.
 *   5. Sin saldo: "¡Todo pagado!".
 *   6. BLINDAJE: ?estado=ok escrito a mano NO dice "¡Pago recibido!" si el
 *      servidor dice que no. Con el servidor diciendo ok, sí.
 *   7. Nada se sale de la pantalla a 390px y no hay errores de consola.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.startsWith('/qa-mp/')) { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>MP</title><p>Mercado Pago</p>'); return; }
  if (p === '/pagar' || p === '/pagar/') p = '/pagar/index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise((ok) => srv.listen(4611, '127.0.0.1', ok));
const BASE = 'http://127.0.0.1:4611';
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWx';
const CARGOS = [
  { chargeId: 'c0000000-0000-4000-8000-000000000001', label: 'Mensualidad oct', amount: 900 },
  { chargeId: 'c0000000-0000-4000-8000-000000000002', label: 'Mensualidad nov', amount: 900 },
  { chargeId: 'c0000000-0000-4000-8000-000000000003', label: 'Recargo nov', amount: 150 }];

const navegador = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const pg = await navegador.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const errores = [];
pg.on('pageerror', (e) => errores.push(`pageerror: ${e.message}`));
pg.on('console', (m) => { if (m.type() === 'error') errores.push(`console: ${m.text()}`); });
await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
await pg.route(/\/v2\/supabase-client\.js(\?.*)?$/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: `
  const ss = (k) => sessionStorage.getItem(k);
  const anota = (x) => { const l = JSON.parse(ss('__fn') || '[]'); l.push(x); sessionStorage.setItem('__fn', JSON.stringify(l)); };
  export function createClient(){ return {
    rpc: async (n, p) => {
      if (n !== 'v2_public_payment_link') return { data: null, error: { message: 'x' } };
      const modo = ss('qa.liga') || 'ok';
      if (modo === 'vencida') return { data: { ok: false, motivo: 'vencida' }, error: null };
      if (modo === 'pagado') return { data: { ok: true, club: 'Club QA', tanner: 'Jorge', total: 0, cargos: [] }, error: null };
      return { data: { ok: true, club: 'Club QA', tanner: 'Jorge', total: 1950, cargos: ${JSON.stringify(CARGOS)} }, error: null };
    },
    functions: { invoke: async (n, o) => {
      if (o.body.action === 'estado') { const e = ss('qa.estado') || 'pendiente';
        return { data: { estado: e, recibo: e === 'ok' ? { folio: 'P-9D4B02', fecha: '2026-12-08', tanner: 'Jorge', total: 1950, operacion: 'ORDQA1', club: 'Club QA', whatsapp: '524790000000',
          conceptos: ${JSON.stringify(CARGOS.map(({ label, amount }) => ({ label, amount })))} } : null }, error: null }; }
      anota(o.body);
      if (!o.body.email && ss('qa.pideCorreo')) return { data: null, error: { message: 'non-2xx', context: { json: async () => ({ error: 'Mercado Pago pide un correo para mandarte tu comprobante.', falta: 'correo' }) } } };
      return { data: { url: '/qa-mp/checkout' }, error: null };
    } } }; }` }));

const resultados = [];
const revisa = (n, ok, d = '') => resultados.push({ n, ok: !!ok, d });
const desborda = () => pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
const texto = async (sel) => ((await pg.textContent(sel).catch(() => '')) || '').replace(/\s+/g, ' ').trim();

// 1. Abre la liga
await pg.goto(`${BASE}/pagar/?t=${TOKEN}`);
await pg.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
await pg.goto(`${BASE}/pagar/?t=${TOKEN}`);
await pg.waitForSelector('#pgPagar', { timeout: 6000 });
revisa('[liga] dice de quién es, sólo con su nombre', /Cuenta de Jorge/.test(await texto('#pgCard')));
revisa('[liga] el total grande y UN botón "Pagar $1,950.00"', (await texto('#pgMonto')) === '$1,950.00' && (await texto('#pgPagar')) === 'Pagar $1,950.00', await texto('#pgPagar'));
revisa('[liga] el club se ve arriba', (await texto('#pgClub')) === 'Club QA');
revisa('[liga] el botón se toca con el dedo (≥ 48px)', (await pg.$eval('#pgPagar', (b) => b.getBoundingClientRect().height)) >= 48);
revisa('[liga] nada se sale a 390px', !(await desborda()));
revisa('[liga] lo que paga se ve SIN tocar nada (los 3 conceptos y el total)', (await pg.$$('.pg-lista li')).length === 3 && /Mensualidad oct/.test(await texto('.pg-ticket')) && (await texto('#pgTotal')) === '$1,950.00', await texto('.pg-ticket'));
revisa('[liga] sin casillas hasta que elige pagar una parte', !(await pg.isVisible('[data-cargo]')));

// 2. Sólo una parte
await pg.click('#pgElegir');
revisa('[parte] "Pagar sólo una parte" pone casillas', await pg.isVisible('[data-cargo]'));
await pg.click('[data-cargo="c0000000-0000-4000-8000-000000000003"]');
revisa('[parte] al quitar el recargo baja a $1,800.00', (await texto('#pgMonto')) === '$1,800.00' && (await texto('#pgPagar')) === 'Pagar $1,800.00', await texto('#pgPagar'));
revisa('[parte] y dice "2 de 3 conceptos"', (await texto('#pgSub')) === '2 de 3 conceptos', await texto('#pgSub'));
await Promise.all([pg.waitForURL(/\/qa-mp\/checkout/, { timeout: 6000 }).catch(() => {}), pg.click('#pgPagar')]);
let fn = await pg.evaluate(() => JSON.parse(sessionStorage.getItem('__fn') || '[]'));
revisa('[parte] va a Mercado Pago', /\/qa-mp\/checkout/.test(pg.url()), pg.url());
revisa('[parte] con el token y SÓLO esos dos conceptos', fn[0]?.action === 'liga' && fn[0]?.token === TOKEN
  && JSON.stringify(fn[0]?.chargeIds) === JSON.stringify([CARGOS[0].chargeId, CARGOS[1].chargeId]), JSON.stringify(fn));

// 3. Pide correo cuando hace falta
await pg.goto(`${BASE}/pagar/?t=${TOKEN}`);
await pg.evaluate(() => { sessionStorage.clear(); sessionStorage.setItem('qa.pideCorreo', '1'); localStorage.clear(); });
await pg.goto(`${BASE}/pagar/?t=${TOKEN}`);
await pg.waitForSelector('#pgPagar');
await pg.click('#pgPagar');
await pg.waitForSelector('#pgCorreo', { timeout: 4000 }).catch(() => {});
revisa('[correo] si Mercado Pago lo pide, sale el campo ahí mismo', !!(await pg.$('#pgCorreo')));
await pg.fill('#pgCorreo', 'papa.tanner@gmail.com');
await Promise.all([pg.waitForURL(/\/qa-mp\/checkout/, { timeout: 6000 }).catch(() => {}), pg.click('#pgPagar')]);
fn = await pg.evaluate(() => JSON.parse(sessionStorage.getItem('__fn') || '[]'));
revisa('[correo] sigue a Mercado Pago con ese correo, pagando todo', /\/qa-mp\/checkout/.test(pg.url()) && fn[fn.length - 1]?.email === 'papa.tanner@gmail.com' && !fn[fn.length - 1]?.chargeIds, JSON.stringify(fn));
revisa('[correo] y se recuerda para la próxima', (await pg.evaluate(() => localStorage.getItem('tanneros.correoPago'))) === 'papa.tanner@gmail.com');

// 4. Vencida / mal copiada
await pg.goto(`${BASE}/pagar/?t=${TOKEN}`);
await pg.evaluate(() => sessionStorage.setItem('qa.liga', 'vencida'));
await pg.goto(`${BASE}/pagar/?t=${TOKEN}`);
await pg.waitForSelector('.pg-estado');
revisa('[vencida] lo dice y no ofrece pagar', /ya venció/.test(await texto('#pgCard')) && !(await pg.$('#pgPagar')));
await pg.goto(`${BASE}/pagar/?t=corta`);
await pg.waitForSelector('.pg-estado');
revisa('[mal copiada] lo dice', /no funciona/.test(await texto('#pgCard')));

// 5. Sin saldo
await pg.evaluate(() => sessionStorage.setItem('qa.liga', 'pagado'));
await pg.goto(`${BASE}/pagar/?t=${TOKEN}`);
await pg.waitForSelector('.pg-estado');
revisa('[sin saldo] "¡Todo pagado!"', /Todo pagado/.test(await texto('#pgCard')) && !(await pg.$('#pgPagar')));
await pg.evaluate(() => sessionStorage.removeItem('qa.liga'));

// 6. Blindaje de la vuelta
const I = '11111111-1111-4111-8111-111111111111';
await pg.evaluate(() => sessionStorage.setItem('qa.estado', 'pendiente'));
await pg.goto(`${BASE}/pagar/?t=${TOKEN}&i=${I}&estado=ok`);
await pg.waitForSelector('.pg-estado', { timeout: 12000 });
revisa('[blindaje] ?estado=ok falso NO dice "¡Pago recibido!"', !/Pago recibido/.test(await texto('#pgCard')) && /en proceso/.test(await texto('#pgCard')), await texto('#pgCard'));
revisa('[blindaje] y limpia la barra (sin estado ni intento)', !/estado=|&i=/.test(pg.url()), pg.url());
await pg.evaluate(() => sessionStorage.setItem('qa.estado', 'ok'));
await pg.goto(`${BASE}/pagar/?t=${TOKEN}&i=${I}&estado=ok`);
await pg.waitForSelector('.pg-estado, .pg-recibo', { timeout: 12000 });
revisa('[vuelta] con el servidor diciendo ok: "¡Pago recibido!"', /Pago recibido/.test(await texto('#pgCard')));
revisa('[recibo] con folio, fecha, el total y qué se pagó', /Recibo P-9D4B02/.test(await texto('.pg-ticket-recibo')) && /8 de diciembre de 2026/.test(await texto('.pg-ticket-recibo'))
  && /Recargo nov/.test(await texto('.pg-ticket-recibo')) && /\$1,950\.00/.test(await texto('.pg-hero-monto')), await texto('#pgCard'));
const wa = await pg.getAttribute('#pgWa', 'href').catch(() => '');
const waTexto = decodeURIComponent((wa || '').split('text=')[1] || '');
revisa('[recibo] "Enviar al club por WhatsApp" va al WhatsApp del club', (wa || '').startsWith('https://wa.me/524790000000?text='), wa);
revisa('[recibo] y el mensaje lleva Tanner, folio, conceptos y total', /Tanner: Jorge/.test(waTexto) && /Recibo P-9D4B02/.test(waTexto) && /• Mensualidad oct: \$900\.00/.test(waTexto) && /Total: \$1,950\.00/.test(waTexto), waTexto);
revisa('[recibo] nada se sale a 390px', !(await desborda()));
// Descargar comprobante (13/12/2026): PNG y PDF de verdad, con el folio en el nombre.
revisa('[recibo] ya no hay "Compartir recibo"; hay "Descargar comprobante"', !/Compartir recibo/.test(await texto('#pgCard')) && /Descargar comprobante/.test(await texto('#pgDescarga')));
for (const [sel, ext, firma] of [['#pgDescarga', 'png', [0x89, 0x50, 0x4e, 0x47]], ['#pgPdf', 'pdf', [0x25, 0x50, 0x44, 0x46]]]) {
  const [bajada] = await Promise.all([pg.waitForEvent('download', { timeout: 15000 }).catch(() => null), pg.click(sel)]);
  const ruta = bajada ? await bajada.path() : null;
  const bytes = ruta ? fs.readFileSync(ruta) : Buffer.alloc(0);
  revisa(`[recibo] baja el comprobante en ${ext.toUpperCase()} (${bajada?.suggestedFilename() || 'nada'})`, bajada?.suggestedFilename() === `comprobante-p-9d4b02.${ext}` && firma.every((b, i) => bytes[i] === b) && bytes.length > 20000, `${bytes.length} bytes`);
}
if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/liga-recibo.png`, fullPage: true });
await pg.evaluate(() => sessionStorage.setItem('qa.estado', 'fallo'));
await pg.goto(`${BASE}/pagar/?t=${TOKEN}&i=${I}&estado=fallo`);
await pg.waitForSelector('.pg-estado', { timeout: 12000 });
revisa('[vuelta] si no pasó, lo dice y deja intentar otra vez', /no se completó/.test(await texto('#pgCard')) && !!(await pg.$('[data-recarga]')));
await pg.evaluate(() => sessionStorage.removeItem('qa.estado'));
await Promise.all([pg.waitForSelector('#pgPagar', { timeout: 6000 }).catch(() => {}), pg.click('[data-recarga]')]);
revisa('[vuelta] "Intentar otra vez" regresa a la liga con su botón', !!(await pg.$('#pgPagar')));
if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/liga-de-pago.png` });

revisa('sin errores de consola', errores.length === 0, errores.join(' | '));
await navegador.close();
srv.close();
const mal = resultados.filter((r) => !r.ok);
for (const r of resultados) console.log(`${r.ok ? ' ✓' : ' -'} ${r.n}${r.ok ? '' : ` :: ${r.d}`}`);
console.log(mal.length ? `Liga de pago humo FAILED · ${mal.length} de ${resultados.length}` : `Liga de pago humo OK · ${resultados.length} revisiones a 390px`);
process.exit(mal.length ? 1 : 0);
