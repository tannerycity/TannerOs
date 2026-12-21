/* Fichaje con paquete (h143, 21/12/2026).
 *
 * Presidencia: "Fichaje con paquete". Con el Tarifario 2027 como fuente
 * única, un Tanner nace con su paquete y la cuota sale del tarifario. En el
 * navegador, a 390px, con un Supabase falso:
 *   1. Con paquetes: ya no se escribe la cuota; se elige el paquete de su
 *      categoría (Tanner o Baby, más porteros) y dice cuánto pagará.
 *   2. Sin paquete no se ficha; cambiar de categoría cambia los paquetes.
 *   3. Beca (sólo Presidencia): nunca abajo del mínimo del tarifario ni arriba
 *      del precio, con motivo; manda paquete, beca y motivo.
 *   4. Quien no es Presidencia no ve "Con beca".
 *   5. Un club sin paquetes sigue con la cuota escrita de antes.
 *   Hermética: nada sale de 127.0.0.1.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const errores = []; let n = 0;
const revisa = (c, m) => { n++; if (!c) errores.push(m); };
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
const CAPTURAS = process.env.CAPTURAS || '';


const PAQS = { canScholarship: true,
  categories: [{ id: 'c12', name: 'T12', group: 'tanner' }, { id: 'c6', name: 'T6', group: 'baby' }],
  packages: [
    { code: 'tanner_4', name: 'Tanner 4 días', audience: 'tanner', days: 4, price: 1100, scholarshipMin: 800 },
    { code: 'tanner_2', name: 'Tanner 2 días', audience: 'tanner', days: 2, price: 850, scholarshipMin: 600 },
    { code: 'baby_3', name: 'Baby 3 días', audience: 'baby', days: 3, price: 700, scholarshipMin: 500 },
    { code: 'porteros_4', name: 'Porteros 4 días', audience: 'porteros', days: 4, price: 1100, scholarshipMin: null }] };

async function abre({ pres = true, paquetes = true } = {}) {
  const p = await nav.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  await p.addInitScript(({ pres, paq }) => {
    window.__rpc = [];
    const hace = d => new Date(Date.now() - d * 864e5).toISOString();
    const pros = [{ id: 'p5', first_name: 'Santi', last_name: 'Prueba', registration_type: 'player', guardian_name: 'Mamá Santi', phone: '4770000005',
      status: 'trial_completed', created_at: hace(3), birth_date: '2014-03-01', category_interest: 'T12' }];
    const R = {
      v2_my_context: () => [{ user_id: 'u1', display_name: 'Mich', organization_id: 'o1', organization_name: 'Tannery City FC', role: pres ? 'Presidencia' : 'Operaciones', is_owner: pres }],
      v2_my_navigation: () => ['prospectos', 'inicio'].map(c => ({ module_code: c, enabled: true, can_read: true, can_write: true })),
      v2_my_modules: () => ['prospects', 'players', 'scouting'].map(c => ({ module_code: c, enabled: true, can_read: true, can_write: true })),
      v2_prospects: () => pros.map(x => ({ ...x })),
      v2_stale_prospects: () => [], v2_prospect_messages: () => [], v2_visoria_followup: () => ({}), v2_scouting_reports: () => [],
      v2_prospect_signings: () => [],
      v2_player_categories: () => paq.categories.map(c => ({ id: c.id, name: c.name })),
      v2_fichaje_paquetes: () => paquetes(),
      v2_convert_prospect_with_package: () => 'jugador-nuevo-1', v2_convert_prospect_to_player: () => 'jugador-viejo-1'
    };
    function paquetes() { return { ...paq, canScholarship: pres && paq.canScholarship }; }
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({}) },
      rpc: async (nm, prm) => { window.__rpc.push({ n: nm, p: JSON.parse(JSON.stringify(prm || {})) }); return { data: R[nm] ? R[nm](prm) : null, error: null }; },
      from: () => ({ select() { return this; }, eq() { return this; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }),
      storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }), createSignedUrl: async () => ({ data: null, error: null }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { pres, paq: paquetes ? PAQS : { canScholarship: false, categories: PAQS.categories, packages: [] } });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  await p.goto(BASE + '/v2/prospectos/');
  await p.waitForSelector('.fx-fila[data-fx-id="p5"] .fx-abre', { timeout: 8000 });
  await p.click('.fx-fila[data-fx-id="p5"] .fx-abre');
  await p.waitForSelector('#conversionSection:not(.hidden)', { timeout: 5000 });
  await p.waitForTimeout(300);
  return p;
}
const llamadas = (p, nm) => p.evaluate(nm => window.__rpc.filter(x => x.n === nm).map(x => x.p), nm);
const texto = (p, s) => p.textContent(s).then(t => t.replace(/\s+/g, ' ').trim());
const ops = p => p.$$eval('#convertPaqs [data-paq]', b => b.map(x => x.dataset.paq));

/* 1-3. Presidencia, con tarifario */
{
  const p = await abre();
  revisa(await p.isVisible('#convertPaqBox') && await p.isHidden('#convertFeeLabel'), 'con paquetes todavía pide escribir la cuota');
  revisa(/sale del tarifario/.test(await texto(p, '#convertHint')), 'el texto no dice que la cuota sale del tarifario');
  revisa((await p.inputValue('#convertCategory')) === 'c12', 'no trae la categoría que pidió la familia');
  revisa((await ops(p)).join() === 'tanner_4,tanner_2,porteros_4', `paquetes de T12: ${(await ops(p)).join()}`);
  revisa(/Tanner 2 días\s*\$850 al mes/.test(await texto(p, '#convertPaqs')), 'cada paquete no dice su precio');
  await p.click('#convertProspect');
  revisa(/Elige su paquete/.test(await texto(p, '#convertMessage')) && (await llamadas(p, 'v2_convert_prospect_with_package')).length === 0, 'deja fichar sin paquete');
  await p.click('[data-paq="tanner_2"]');
  revisa((await p.getAttribute('[data-paq="tanner_2"]', 'aria-checked')) === 'true' && /Cuota: \$850 al mes · con beca, mínimo \$600/.test(await texto(p, '#convertPaqTxt')), 'elegir el paquete no dice la cuota');
  revisa(await p.isVisible('#convertBecaSwitch') && await p.isHidden('#convertBecaBox'), 'Presidencia no ve "Con beca"');
  await p.check('#convertBeca');
  revisa(await p.isVisible('#convertBecaBox') && (await p.getAttribute('#convertBecaFee', 'placeholder')) === 'Mínimo 600', 'la beca no dice el mínimo');
  await p.fill('#convertBecaFee', '500'); await p.fill('#convertBecaReason', 'Apoyo familiar');
  await p.click('#convertProspect');
  revisa(/mínimo del tarifario es \$600/.test(await texto(p, '#convertMessage')), 'deja fichar abajo del mínimo con beca');
  await p.fill('#convertBecaFee', '900'); await p.click('#convertProspect');
  revisa(/no puede pagar más que \$850/.test(await texto(p, '#convertMessage')), 'deja una beca más cara que el precio');
  await p.fill('#convertBecaFee', '600'); await p.fill('#convertBecaReason', 'no'); await p.click('#convertProspect');
  revisa(/por qué tiene beca/.test(await texto(p, '#convertMessage')), 'deja beca sin motivo');
  await p.fill('#convertBecaReason', 'Apoyo familiar autorizado');
  if (CAPTURAS) { await p.evaluate(() => document.getElementById('convertPaqBox').scrollIntoView({ block: 'center' })); await p.waitForTimeout(200); await p.screenshot({ path: `${CAPTURAS}/fichaje-paquete.png` }); }
  await p.click('#convertProspect');
  await p.waitForSelector('.tosdlg-backdrop', { timeout: 3000 }).catch(() => {});
  revisa(/Tanner 2 días: \$600 al mes con beca/.test(await texto(p, '.tosdlg-backdrop')), 'la confirmación no dice paquete y cuota');
  await p.click('.tosdlg-ok'); await p.waitForTimeout(400);
  const [c] = await llamadas(p, 'v2_convert_prospect_with_package');
  revisa(c && c.package_code === 'tanner_2' && c.category_id === 'c12' && c.scholarship_fee === 600 && c.scholarship_reason === 'Apoyo familiar autorizado' && c.prospect_id === 'p5', `manda mal el fichaje: ${JSON.stringify(c)}`);
  revisa((await llamadas(p, 'v2_convert_prospect_to_player')).length === 0, 'usa el fichaje viejo (cuota escrita)');
  revisa(/Tanner creado con Tanner 2 días · \$600 al mes/.test(await texto(p, '#convertMessage')), 'no avisa con qué paquete quedó');
  await p.close();
}
/* 2. Cambiar de categoría cambia los paquetes */
{
  const p = await abre();
  await p.click('[data-paq="tanner_4"]');
  await p.selectOption('#convertCategory', 'c6');
  revisa((await ops(p)).join() === 'baby_3,porteros_4', `paquetes de T6: ${(await ops(p)).join()}`);
  revisa((await p.$$eval('#convertPaqs [aria-checked="true"]', b => b.length)) === 0, 'se queda elegido un paquete de otra categoría');
  await p.click('[data-paq="baby_3"]'); await p.click('#convertProspect');
  await p.waitForSelector('.tosdlg-backdrop', { timeout: 3000 }).catch(() => {});
  await p.click('.tosdlg-ok'); await p.waitForTimeout(400);
  const [c] = await llamadas(p, 'v2_convert_prospect_with_package');
  revisa(c && c.package_code === 'baby_3' && c.scholarship_fee === null && c.scholarship_reason === null, `sin beca manda mal: ${JSON.stringify(c)}`);
  revisa(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'el fichaje se sale de lado a 390px');
  await p.close();
}
/* 4. Sin Presidencia: sin beca */
{
  const p = await abre({ pres: false });
  await p.click('[data-paq="tanner_4"]');
  revisa(await p.isHidden('#convertBecaSwitch'), 'quien no es Presidencia ve "Con beca"');
  await p.close();
}
/* 5. Club sin paquetes: como antes */
{
  const p = await abre({ paquetes: false });
  revisa(await p.isHidden('#convertPaqBox') && await p.isVisible('#convertFeeLabel'), 'un club sin paquetes ya no puede escribir la cuota');
  await p.fill('#convertFee', '750'); await p.click('#convertProspect');
  await p.waitForSelector('.tosdlg-backdrop', { timeout: 3000 }).catch(() => {});
  await p.click('.tosdlg-ok'); await p.waitForTimeout(400);
  const [c] = await llamadas(p, 'v2_convert_prospect_to_player');
  revisa(c && c.monthly_fee === 750, `sin paquetes no ficha como antes: ${JSON.stringify(c)}`);
  await p.close();
}

await nav.close(); srv.close();
if (errores.length) { console.error(errores.map(e => ' - ' + e).join('\n')); console.error(`Fichaje con paquete FAILED · ${errores.length} de ${n}`); process.exit(1); }
console.log(`Fichaje con paquete OK · ${n} revisiones: paquete por categoría, cuota del tarifario, beca con mínimo y club sin paquetes`);
