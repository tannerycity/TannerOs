/* Llegó un niño nuevo (h172, 24/12/2026).
 *
 * Presidencia: "puede llegar un niño de la nada... bien fácil" y "no solo para
 * Alexis, sino para cualquier profe". /nuevo/ REAL a 390 px con un Supabase
 * falso: pide lo básico, dice qué falta, no pierde lo escrito si falla la
 * señal, no duplica y también sirve para que lo llene su familia.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p.startsWith('/nuevo/') ? `v2${p}` : p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`, fallas = []; let n = 0;
const revisa = (ok, m) => { n++; if (!ok) fallas.push(m); };
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const CAP = process.env.CAPTURAS || '';

async function abre(rol = 'Formadores', ruta = '/nuevo/') {
  const c = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: CAP ? 2 : 1, hasTouch: true, isMobile: true });
  const p = await c.newPage(); p.setDefaultTimeout(6000);
  p.on('pageerror', e => fallas.push(`pageerror: ${e.message}`));
  await p.addInitScript(rol => {
    const db = window.__db = { l: [], falla: null, ya: false };
    const R = {
      v2_my_context: () => [{ user_id: 'u', display_name: 'Alexis', organization_id: 'o', organization_name: 'Tannery City FC', organization_slug: 'tannery-city-fc', role: rol, is_owner: false }],
      v2_my_navigation: () => [['inicio', 0], ['asistencia', 1]].map(([c, w]) => ({ module_code: c, enabled: true, can_read: true, can_write: !!w })),
      v2_walk_in_prospect: () => ({ id: 'p1', folio: 'TC-1', category: 'T10', already: db.ya })
    };
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }), getUser: async () => ({ data: { user: { id: 'u' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (nm, x) => { if (nm === 'v2_walk_in_prospect') db.l.push(x); if (nm === 'v2_walk_in_prospect' && db.falla) { const m = db.falla; db.falla = null; return { data: null, error: { message: m } }; } return { data: R[nm] ? R[nm](x) : null, error: null }; },
      storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, rol);
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.goto(BASE + ruta, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('body[data-listo]');
  return p;
}
const txt = (p, s) => p.textContent(s).then(t => t.replace(/\s+/g, ' ').trim());
const foto = async (p, x, todo) => { if (CAP) { await p.waitForTimeout(300); await p.screenshot({ path: `${CAP}/${x}.png`, fullPage: !!todo }); } };
const manda = p => p.evaluate(() => window.__db.l);
const A = new Date().getFullYear() - 9;

{
  const p = await abre();
  await foto(p, 'n1-vacio');
  await p.click('#nnGuarda');
  revisa(/Falta su nombre y apellidos/.test(await txt(p, '#nnError')) && (await p.evaluate(() => document.activeElement.id)) === 'nnNombre' && !(await manda(p)).length, 'deja mandar vacío o no lleva a lo que falta');
  await p.fill('#nnNombre', 'Adrián'); await p.fill('#nnApellidos', 'Soto Luna');
  const s = await p.$$('#nnEdadBox select'); await s[2].selectOption(String(A)); await s[1].selectOption('1'); await s[0].selectOption('1');
  revisa(/Tiene 9 años/.test(await txt(p, '#nnEdad')), `no dice su edad: ${await txt(p, '#nnEdad')}`);
  await p.click('[data-es="portero"]');
  await p.fill('#nnPapa', 'Laura Luna'); await p.fill('#nnCel', '477 123');
  await p.click('#nnGuarda');
  revisa(/celular de 10 dígitos/.test(await txt(p, '#nnError')) && !(await manda(p)).length, 'acepta un celular incompleto');
  await p.fill('#nnCel', '+52 477 123 4567'); await p.click('#nnGuarda');
  revisa(/esté de acuerdo/.test(await txt(p, '#nnError')) && !(await manda(p)).length, 'guarda sin el permiso de su familia');
  await p.check('#nnOk');
  revisa(await p.$$eval('#nnNivel i', x => x.every(i => i.classList.contains('lleno'))) && (await txt(p, '#nnGuarda')) === 'Apuntar a Adrián' && !(await txt(p, '#nnFalta')), 'la barra no se llena o el botón no dice a quién');
  await foto(p, 'n2-lleno', true);
  revisa(await p.$$eval('.nn button, .nn input:not(.fn-real):not([type=checkbox]), .nn select, .nn-ok, .nn a', x => x.filter(e => e.offsetParent).every(e => e.getBoundingClientRect().height >= 44)), 'hay botones de menos de 44 px');
  revisa(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'se desborda a lo ancho');
  await p.evaluate(() => { window.__db.falla = 'Failed to fetch'; }); await p.click('#nnGuarda'); await p.waitForSelector('#nnError:not(.hidden)');
  revisa(/tus datos siguen aquí/.test(await txt(p, '#nnError')) && (await p.inputValue('#nnNombre')) === 'Adrián' && await p.isEnabled('#nnGuarda'), 'sin señal pierde lo escrito');
  await p.evaluate(() => { const b = document.querySelector('#nnGuarda'); b.click(); b.click(); }); await p.waitForSelector('#nnListo:not(.hidden)');
  const l = await manda(p), x = l.at(-1);
  revisa(l.length === 2, `dos toques lo mandan dos veces: ${l.length}`);
  revisa(x.first_name === 'Adrián' && x.last_name === 'Soto Luna' && x.birth_date === `${A}-01-01` && x.goalkeeper === true && x.phone === '4771234567' && x.guardian_name === 'Laura Luna' && x.data_consent === true && x.privacy_notice_version, `manda mal: ${JSON.stringify(x)}`);
  revisa(/¡Adrián ya está apuntado!/.test(await txt(p, '#nnListo')) && /le toca T10/.test(await txt(p, '#nnListo')) && (await p.getAttribute('#nnCasa', 'href')) === '/', 'no confirma');
  await foto(p, 'n3-listo');
  await p.click('#nnOtro');
  revisa((await p.inputValue('#nnNombre')) === '' && (await p.inputValue('#nnNacio')) === '' && !(await p.isChecked('#nnOk')) && (await p.$$('[aria-checked="true"]')).length === 0 && await p.isVisible('#nnForma'), 'el siguiente niño trae datos del anterior');
  await p.context().close();
}
{
  const p = await abre('Academia', '/nuevo/?portero=1');
  revisa((await p.getAttribute('[data-es="portero"]', 'aria-checked')) === 'true' && (await p.getAttribute('#nnCasa', 'href')) === '/mi-academia/', 'al profe de porteros no le sale ya puesto Portero');
  await p.click('[data-modo="familia"]'); await p.waitForTimeout(400);
  revisa(await p.isHidden('#nnForma') && await p.evaluate(() => { const c = document.querySelector('#nnQr'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 60) k++; return c.width > 200 && k > 2000; }), 'no pinta el QR');
  const wa = decodeURIComponent(await p.getAttribute('#nnWa', 'href'));
  revisa(/registro\/jugadores\/\?club=tannery-city-fc/.test(wa), `la liga no lleva el club: ${wa}`);
  await foto(p, 'n4-familia');
  await p.evaluate(() => { window.__db.ya = true; });
  await p.click('[data-modo="yo"]'); await p.fill('#nnNombre', 'Leo'); await p.fill('#nnApellidos', 'Paz');
  const s = await p.$$('#nnEdadBox select'); await s[2].selectOption(String(A)); await s[1].selectOption('1'); await s[0].selectOption('1');
  await p.fill('#nnPapa', 'Ana Paz'); await p.fill('#nnCel', '4771234567'); await p.check('#nnOk'); await p.click('#nnGuarda'); await p.waitForSelector('#nnListo:not(.hidden)');
  revisa(/Leo ya estaba apuntado/.test(await txt(p, '#nnListo')), 'no avisa que ya estaba');
  await p.context().close();
}
{ // Desde el Tercer Tiempo (29/12/2026): al terminar regresa a su lista.
  const p = await abre('Formadores', '/nuevo/?sesion=s1'), tt = () => p.evaluate(() => localStorage.getItem('tercerTiempo:s1'));
  await p.click('[data-modo="familia"]');
  revisa(await p.isVisible('#nnVuelve') && (await p.getAttribute('#nnVuelve', 'href')) === '/asistencia/?sesion=s1&tercer=1' && !(await tt()), 'con el QR no hay cómo volver a su lista');
  await foto(p, 'n5-vuelve');
  await p.click('[data-modo="yo"]'); await p.fill('#nnNombre', 'Leo'); await p.fill('#nnApellidos', 'Paz');
  const s = await p.$$('#nnEdadBox select'); await s[2].selectOption(String(A)); await s[1].selectOption('1'); await s[0].selectOption('1');
  await p.click('#nnOps [data-es]:not([data-es="portero"])'); await p.fill('#nnPapa', 'Ana Paz'); await p.fill('#nnCel', '4771234567'); await p.check('#nnOk'); await p.click('#nnGuarda'); await p.waitForSelector('#nnListo:not(.hidden)');
  revisa((await tt()) === 'si' && (await txt(p, '#nnCasa')) === 'Volver a mi Tercer Tiempo' && (await p.getAttribute('#nnCasa', 'href')) === '/asistencia/?sesion=s1&tercer=1', 'apuntado, no regresa a su Tercer Tiempo');
  await p.context().close();
}
{
  const p = await abre('Formadores', '/nuevo/?sesion=' + encodeURIComponent('s1&x=//mal'));
  revisa((await p.getAttribute('#nnCasa', 'href')) === '/', 'acepta una sesión rara en la liga'); await p.context().close();
}
await nav.close(); srv.close();
if (fallas.length) { fallas.forEach(f => console.log(` - ${f}`)); console.log(`Niño nuevo FAILED · ${fallas.length} de ${n}`); process.exit(1); }
console.log(`Niño nuevo humo OK · ${n} revisiones: lo apunta cualquier profe, sin perder datos ni duplicar, o lo llena su familia`);
