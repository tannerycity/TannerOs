/* CREA TU CLUB (31/12/2026), como lo usa un dueño desde su celular.
 *
 * Presidencia: "que se inscribieran y que pagaran y ya nomás yo me metiera".
 *   1. El link se arma solo con el nombre y se revisa que esté libre.
 *   2. Un link ocupado o reservado no deja seguir.
 *   3. Cuenta nueva con confirmación: "Revisa tu correo" y el club viaja
 *      guardado en la cuenta (pendingClub), con su enlace de regreso a /crear/.
 *   4. Al volver con sesión, se crea el club y se ve "¡Listo!" con su link.
 *   5. "Ya tengo cuenta": entra con contraseña y crea el club al momento.
 *   6. Fuera de Mi Club FC (Tannery) no se puede: manda a la portada.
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
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const MOCK = `
  const S=()=>JSON.parse(sessionStorage.getItem('qaSesion')||'null');
  export function createClient(){return{
    auth:{
      getSession:async()=>({data:{session:S()}}),
      signUp:async(d)=>{window.__signUp=d;if(d.email==='existe@club.mx')return{data:{user:{identities:[]},session:null},error:null};return{data:{user:{identities:[{}]},session:null},error:null};},
      signInWithPassword:async(d)=>{if(d.password!=='secreta123')return{data:{},error:{message:'Invalid login credentials'}};sessionStorage.setItem('qaSesion',JSON.stringify({user:{email:d.email,user_metadata:{}}}));return{data:{session:S()},error:null};},
      updateUser:async(d)=>{window.__update=d;return{data:{},error:null};},
      resend:async()=>({error:null}),
      onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    rpc:async(n,p={})=>{
      (window.__rpc=window.__rpc||[]).push({n,p});
      if(n==='v2_club_slug_available'){if(p.slug==='panel')return{data:{available:false,reason:'Ese nombre está reservado'},error:null};if(p.slug==='ocupado')return{data:{available:false,reason:'Ya hay un club con ese link'},error:null};return{data:{available:true},error:null};}
      if(n==='v2_my_context')return{data:[],error:null};
      if(n==='v2_self_create_club')return{data:{organizationId:'o1',name:p.club.name,slug:p.club.slug,plan:'semilla'},error:null};
      return{data:null,error:{message:'rpc '+n}};
    }}}`;

const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
let ok = 0, mal = 0; const errs = [];
const revisa = (n, c, d = '') => { if (c) { ok++; console.log('  ✓ ' + n); } else { mal++; console.log('  ✗ ' + n + (d ? '\n     ' + d : '')); } };
async function pagina(plataforma = true) {
  const pg = await nav.newPage({ viewport: { width: 390, height: 844 } });
  pg.on('pageerror', e => errs.push(e.message));
  if (plataforma) await pg.addInitScript(() => { window.__tosDominioPlataforma = true; });
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: MOCK }));
  return pg;
}

console.log('Crea tu club');
let pg = await pagina();
await pg.goto(BASE + '/crear/', { waitUntil: 'networkidle' });
revisa('dice "Crea tu club gratis" y el paso 1 de 3', /Crea tu club gratis/.test(await pg.innerText('#paso1')) && /Paso 1 de 3/i.test(await pg.innerText('#paso1')));
await pg.fill('#clubNombre', 'Titanes de León F.C.');
await pg.waitForTimeout(500);
revisa('el link se arma solo, sin acentos ni puntos', await pg.inputValue('#clubSlug') === 'titanes-de-leon-fc', await pg.inputValue('#clubSlug'));
revisa('y dice que está libre', /✓ miclubfc\.mx\/titanes-de-leon-fc está libre/.test(await pg.innerText('#slugEstado')), await pg.innerText('#slugEstado'));
await pg.fill('#clubSlug', 'panel'); await pg.waitForTimeout(500);
revisa('un link reservado lo dice', /reservado/.test(await pg.innerText('#slugEstado')));
await pg.click('#formClub button[type=submit]');
revisa('y no deja seguir', await pg.isVisible('#paso1') && /ocupado/.test(await pg.innerText('#errorClub')), await pg.innerText('#errorClub'));
await pg.fill('#clubSlug', 'Titanes León!'); await pg.waitForTimeout(500);
revisa('el link sólo acepta minúsculas, números y guiones', await pg.inputValue('#clubSlug') === 'titanes-leon', await pg.inputValue('#clubSlug'));
await pg.fill('#clubCiudad', 'León, Gto.');
await pg.click('.cc-color[aria-label="Azul"]');
await pg.click('#formClub button[type=submit]');
revisa('pasa al paso 2 (Tú)', await pg.isVisible('#paso2') && await pg.getAttribute('#pasos li[data-paso="2"]', 'aria-current') === 'step');
await pg.click('#botonCrear');
revisa('sin datos no crea la cuenta', /Escribe tu nombre/.test(await pg.innerText('#errorDueno')));
await pg.fill('#duenoNombre', 'Juan Pérez'); await pg.fill('#duenoWhats', '477 123 4567');
await pg.fill('#duenoCorreo', 'juan@club.mx'); await pg.fill('#duenoClave', 'corta');
await pg.click('#botonCrear');
revisa('contraseña corta: lo dice', /8 caracteres/.test(await pg.innerText('#errorDueno')));
await pg.fill('#duenoClave', 'secreta123');
await pg.click('#botonCrear'); await pg.waitForTimeout(200);
const su = await pg.evaluate(() => window.__signUp);
revisa('con confirmación: "Revisa tu correo" con su correo', await pg.isVisible('#pasoCorreo') && await pg.innerText('#correoMandado') === 'juan@club.mx');
revisa('el club viaja guardado en la cuenta', su?.options?.data?.pendingClub?.slug === 'titanes-leon' && su.options.data.pendingClub.colors.primary === '#0a2a66' && su.options.data.pendingClub.owner.phone === '4771234567', JSON.stringify(su?.options?.data));
revisa('y el enlace del correo regresa a /crear/', /\/crear\/\?listo=1$/.test(su?.options?.emailRedirectTo || ''));
await pg.close();

// Regresa del correo con sesión y el club pendiente.
pg = await pagina();
await pg.addInitScript(() => sessionStorage.setItem('qaSesion', JSON.stringify({ user: { email: 'juan@club.mx', user_metadata: { pendingClub: { name: 'Titanes', slug: 'titanes', city: 'León', colors: {}, owner: { name: 'Juan', phone: '4771234567' } } } } })));
await pg.goto(BASE + '/crear/?listo=1', { waitUntil: 'networkidle' }); await pg.waitForTimeout(200);
const r1 = await pg.evaluate(() => window.__rpc.filter(x => x.n === 'v2_self_create_club'));
revisa('al volver, crea el club solo', r1.length === 1 && r1[0].p.club.slug === 'titanes');
revisa('"¡Listo!" con su link miclubfc.mx/titanes', await pg.isVisible('#paso3') && await pg.innerText('#listoLink') === 'miclubfc.mx/titanes', await pg.innerText('#paso3'));
revisa('y ya no guarda el club pendiente', (await pg.evaluate(() => window.__update))?.data?.pendingClub === null);
revisa('enseña sus primeros 3 retos', (await pg.$$('.cc-retos li')).length === 3);
revisa('ofrece empezar sus retos y ver planes', await pg.isVisible('#entrar') && await pg.getAttribute('#mejorar', 'href') === '/admin/?plan=1');
await pg.close();

// Ya tengo cuenta.
pg = await pagina();
await pg.goto(BASE + '/crear/', { waitUntil: 'networkidle' });
await pg.fill('#clubNombre', 'Leones'); await pg.waitForTimeout(500);
await pg.click('#formClub button[type=submit]');
await pg.fill('#duenoNombre', 'Ana'); await pg.fill('#duenoWhats', '4771112233');
await pg.fill('#duenoCorreo', 'existe@club.mx'); await pg.fill('#duenoClave', 'secreta123');
await pg.click('#botonCrear'); await pg.waitForTimeout(200);
revisa('correo que ya existe: pasa a "Ya tengo cuenta"', /ya tiene cuenta/.test(await pg.innerText('#errorDueno')) && await pg.isHidden('#soloNuevos'));
await pg.fill('#duenoClave', 'mala12345'); await pg.click('#botonCrear'); await pg.waitForTimeout(200);
revisa('contraseña equivocada: lo dice claro', /no coinciden/.test(await pg.innerText('#errorDueno')));
await pg.fill('#duenoClave', 'secreta123'); await pg.click('#botonCrear'); await pg.waitForTimeout(300);
revisa('con su contraseña: crea el club al momento', await pg.isVisible('#paso3') && await pg.innerText('#listoLink') === 'miclubfc.mx/leones');
if (process.env.QA_FOTO_MCFC) await pg.screenshot({ path: 'docs/evidencias/crear-club-listo.png' });
await pg.close();

// En Tannery no.
pg = await pagina(false);
await pg.goto(BASE + '/crear/'); await pg.waitForURL(u => !/crear/.test(String(u)), { timeout: 5000 }).catch(() => {});
revisa('fuera de Mi Club FC manda a la portada', !/\/crear\//.test(pg.url()), pg.url());
await pg.close();

pg = await pagina();
await pg.addInitScript(() => sessionStorage.setItem('qaSesion', JSON.stringify({ user: { email: 'z@club.mx', user_metadata: { pendingClub: { name: 'Zorros', slug: 'zorros', colors: {}, owner: {} } } } })));
await pg.goto(BASE + '/crear/?listo=1', { waitUntil: 'networkidle' }); await pg.waitForSelector('#entrar:visible');
await Promise.all([pg.waitForURL(/\/admin\/onboarding\/$/, { timeout: 5000 }).catch(() => {}), pg.click('#entrar')]);
revisa('"Empezar mis retos" lleva a Primeros pasos', /\/admin\/onboarding\/$/.test(pg.url()), pg.url());
await pg.close();

revisa('sin errores de página', errs.length === 0, errs.join('\n     '));
await nav.close(); srv.close();
console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
