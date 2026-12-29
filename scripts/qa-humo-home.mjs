/* HOME VIVO (26/12/2026, h173): WhatsApp según quién escribe, próximo
 * entrenamiento, patrocinadores sólo si hay, y conteo sin datos de personas. */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
let casos = 0, fallos = 0;
const revisa = (n, ok, d = '') => { casos++; if (!ok) { fallos++; console.error(` - ${n} :: ${d}`); } };
const ENTRENO = { dia: '2026-12-28', hoy: '2026-12-26', bloques: [{ hora: '17:00', categorias: ['Baby Tanner', 'T6'] }, { hora: '17:30', categorias: ['T10', 'T12'] }] };
const MARCAS = ['Marca Uno', 'Marca Dos', 'Marca Tres', 'Marca Seis'].map((nombre, i) => ({ id: `0000000${i}-0000-4000-8000-000000000000`, web: i < 3 ? `https://marca${i}.mx/` : null, nombre, logo: `organizations/o/sponsors/logos/${i}/logo-1790000000000.png` }));
const logo = (n, i) => `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="60"><circle cx="24" cy="30" r="14" fill="${['#c0392b', '#1f6f54', '#184159', '#8a5a12'][i]}"/><text x="46" y="37" font-family="Arial" font-weight="700" font-size="19" fill="#10252b">${n}</text></svg>`;

async function abre(ruta = '/', { sesion = null, home = { entreno: ENTRENO, patrocinadores: [] }, w = 390, h = 844, falla = false, mide = true, hijos = null } = {}) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: process.env.SHOTS ? 2 : 1, serviceWorkers: 'block' }), pg = await ctx.newPage();
  const errs = [], toques = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(({ s, mide, hijos }) => {
    window.__tosHomePrueba = mide; if (s) localStorage.setItem('sb-pacnegivzgxpanphrnwp-auth-token', JSON.stringify(s));
    window.__f = { auth: { getSession: async () => ({ data: { session: s } }), getUser: async () => ({ data: { user: s?.user } }), onAuthStateChange(f) { window.__sale = () => f('SIGNED_OUT', null); return { data: { subscription: { unsubscribe() {} } } }; } },
      rpc: async n => ({ data: n === 'v2_portal_entreno' ? hijos : n === 'v2_my_context' ? [] : n === 'v2_public_context' ? { brand: 'León Norte', whatsappNumber: '524771112233' } : null, error: null }) };
  }, { s: sesion, mide, hijos });
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
    const u = r.request().url(), json = b => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify(b) });
    if (/v2_public_home_toque/.test(u)) { if (r.request().method() === 'POST') toques.push(r.request().postDataJSON()); return json(null); }
    if (falla) return r.abort();
    if (/v2_public_home$/.test(u)) return json(home);
    if (/object\/sign\/tanneros-private$/.test(u)) return json(MARCAS.map((m, i) => ({ path: m.logo, signedURL: `/object/sign/logo-${i}` })));
    const l = u.match(/logo-(\d)$/); if (l) return r.fulfill({ contentType: 'image/svg+xml', body: logo(MARCAS[l[1]].nombre, +l[1]) });
    return r.abort();
  });
  await pg.route('**/v2/supabase-client.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const createClient=()=>window.__f' }));
  await pg.goto(BASE + ruta); await pg.waitForTimeout(900);
  // Los toques no salen de la página: se cuenta y se queda.
  await pg.evaluate(() => document.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); }));
  const foto = n => process.env.SHOTS && pg.screenshot({ path: `${process.env.SHOTS}/${n}.png`, fullPage: true });
  return { ctx, pg, errs, toques, foto };
}
const papa = { user: { id: 'u-papa', app_metadata: { portal: 'familias' }, user_metadata: { display_name: 'Ana López' } } };
const staff = { user: { id: 'u-mich', app_metadata: {}, user_metadata: { full_name: 'Michel' } } };
const texto = async pg => decodeURIComponent((await pg.getAttribute('.tc-whatsapp', 'href')).split('text=')[1] || '');

{ // Quien llega de Instagram y toca Inscribir sigue contando como Instagram (h177).
  const { ctx, pg } = await abre('/?utm_source=ig'); await pg.click('[data-familia="registro"]');
  revisa('el origen viaja en la liga', await pg.getAttribute('[data-familia="registro"]', 'href') === '/registro/?utm_source=instagram'); await ctx.close();
}
{ // Sin sesión.
  const { ctx, pg, errs, toques, foto } = await abre(); await foto('cel-nadie');
  revisa('WhatsApp a la vista, al número del club', await pg.isVisible('.tc-whatsapp') && /wa\.me\/524792651338/.test(await pg.getAttribute('.tc-whatsapp', 'href')));
  const e = (await pg.innerText('.tc-entreno')).replace(/\s+/g, ' ');
  revisa('próximo entrenamiento con día, hora y categorías', /lun 28 Próximo entrenamiento 5:00 p\.m\. Baby Tanner y T6 5:30 p\.m\. T10 y T12/i.test(e), e);
  // Los colores pueden venir como oklch(from …) (modo oscuro): se pasan a rgb con un canvas.
  const [tinta, papel] = await pg.$eval('.tc-dia', d => { const x = document.createElement('canvas').getContext('2d'); const rgb = c => { x.clearRect(0, 0, 1, 1); x.fillStyle = c; x.fillRect(0, 0, 1, 1); const [r, g, b] = x.getImageData(0, 0, 1, 1).data; return `rgb(${r}, ${g}, ${b})`; }; return [rgb(getComputedStyle(d.querySelector('strong')).color), rgb(getComputedStyle(d).backgroundColor)]; });
  revisa('el número del día se lee sobre su hoja', /^rgb\((\d|[1-5]\d), (\d|[1-6]\d), (\d|[1-7]\d)\)$/.test(tinta) && papel === 'rgb(255, 255, 255)', `${tinta} sobre ${papel}`);
  revisa('sin patrocinadores no hay franja', !(await pg.isVisible('.tc-apoyo')));
  await pg.click('.tc-whatsapp'); await pg.click('[data-familia="registro"]'); await pg.click('.tc-social-dot'); await pg.click('#abreStaff'); await pg.waitForTimeout(200);
  revisa('mensaje para quien pregunta por primera vez', /inscribir a mi hijo/.test(await texto(pg)), await texto(pg));
  revisa('cuenta la visita y cada toque', toques.map(t => t.evento).join() === 'visita,whatsapp,inscribir,redes,staff', JSON.stringify(toques));
  revisa('directo no ensucia la liga del registro', await pg.getAttribute('[data-familia="registro"]', 'href') === '/registro/');
  revisa('sólo manda club, botón, aparato y tipo de sesión', toques.every(t => Object.keys(t).sort().join() === 'aparato,club_key,evento,quien' && t.aparato === 'celular' && t.quien === 'sin_sesion'));
  revisa('sin errores', !errs.length, errs.join()); await ctx.close();
}
{ // Papá.
  const de = (hora, c) => ({ dia: '2026-12-28', hoy: '2026-12-26', bloques: [{ hora, categorias: [c] }] });
  const u = await abre('/', { sesion: papa, hijos: [de('17:30', 'T10')] }); await u.foto('cel-un-hijo');
  const t1 = (await u.pg.innerText('.tc-entreno')).replace(/\s+/g, ' ');
  revisa('papá con un hijo: sólo su categoría', /Tu Tanner entrena el lunes/.test(t1) && /T10/.test(t1) && !/T6|T12|Baby/.test(t1), t1);
  await u.pg.evaluate(() => window.__sale()); await u.pg.waitForTimeout(100);
  revisa('al cerrar sesión vuelve el del club', /Baby Tanner y T6/.test(await u.pg.innerText('.tc-entreno'))); await u.ctx.close();
  const { ctx, pg, toques, foto } = await abre('/', { sesion: papa, hijos: [de('17:00', 'T6'), de('17:30', 'T10')] }); await foto('cel-familia');
  const t2 = (await pg.innerText('.tc-entreno')).replace(/\s+/g, ' ');
  revisa('papá con dos hijos: los dos', /Tus Tanners entrenan el lunes 5:00 p\.m\. T6 5:30 p\.m\. T10/.test(t2) && !/T12/.test(t2), t2);
  await pg.click('.tc-whatsapp'); await pg.waitForTimeout(150);
  revisa('mensaje del papá', /tengo una duda/.test(await texto(pg)), await texto(pg));
  revisa('su visita cuenta como familia, sin su nombre ni su id', toques[0]?.quien === 'familia' && !/Ana|u-papa/.test(JSON.stringify(toques)), JSON.stringify(toques)); await ctx.close();
}
{ // Staff.
  const { ctx, pg, toques, foto } = await abre('/', { sesion: staff }); await foto('cel-staff');
  revisa('al staff no le sale WhatsApp', !(await pg.isVisible('.tc-whatsapp')) && toques[0]?.quien === 'staff'); await ctx.close();
}
for (const [w, h, n] of [[390, 844, 'cel'], [1440, 900, 'web'], [360, 640, 'chico'], [1024, 640, 'laptop']]) { // Con patrocinadores.
  const { ctx, pg, toques, foto } = await abre('/', { w, h, home: { entreno: ENTRENO, patrocinadores: MARCAS } }); await foto(`${n}-patrocinadores`);
  revisa(`${w}px: salen los logos y nada se sale`, await pg.locator('.tc-apoyo li img').count() === 4 && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  revisa(`${w}px: el título dice Patrocinadores oficiales`, /^patrocinadores oficiales$/i.test((await pg.innerText('.tc-apoyo h2')).trim()));
  await pg.locator('.tc-apoyo').scrollIntoViewIfNeeded(); await pg.waitForTimeout(200);
  revisa(`${w}px: se cuentan una vez cuando se ven`, toques.filter(t => t.evento === 'patrocinadores').length === 1);
  await pg.click('.tc-apoyo li:first-child a'); await pg.waitForTimeout(150);
  revisa(`${w}px: el logo lleva a su página y cuenta su toque`, await pg.getAttribute('.tc-apoyo li:first-child a', 'href') === 'https://marca0.mx/' && toques.at(-1)?.evento === `marca:${MARCAS[0].id}` && await pg.locator('.tc-apoyo li a').count() === 3, JSON.stringify(toques.at(-1))); await ctx.close();
}
{ // Mes en borrador y sin señal.
  const a = await abre('/', { home: { entreno: null, patrocinadores: [] } });
  revisa('sin mes publicado no hay renglón de entrenamiento', !(await a.pg.isVisible('.tc-entreno'))); await a.ctx.close();
  const b = await abre('/', { falla: true, mide: false });
  revisa('sin señal, las puertas y WhatsApp siguen', await b.pg.isVisible('.tc-puerta.principal') && await b.pg.isVisible('.tc-whatsapp') && !b.errs.length, b.errs.join());
  revisa('fuera del dominio oficial no cuenta', b.toques.length === 0); await b.ctx.close();
}
{ // Otro club.
  const { ctx, pg, toques } = await abre('/?club=leon-norte');
  revisa('otro club: su propio WhatsApp', /wa\.me\/524771112233/.test(await pg.getAttribute('.tc-whatsapp', 'href')) && await pg.isVisible('.tc-whatsapp'));
  revisa('otro club: cuenta para él', toques[0]?.club_key === 'leon-norte'); await ctx.close();
}
await nav.close(); srv.close();
if (fallos) { console.error(`Home humo FAILED · ${fallos} de ${casos}`); process.exit(1); }
console.log(`Home humo OK · ${casos} revisiones: WhatsApp, entrenamiento, patrocinadores y conteo sin personas`);
