/* LIGAS PÚBLICAS POR CLUB, probadas como las abre una familia sin cuenta.
 *
 * TannerOS da de alta otros clubes desde el portal (10/10/2026). Las páginas
 * públicas mandaban siempre la llave de Tannery: el registro de otro club
 * habría inscrito a sus niños en Tannery. Lo que se protege:
 *
 *   1. Con ?club=<slug>, registro, tienda, Centro Tanner y aviso de
 *      privacidad le preguntan al servidor por ESE club, no por Tannery.
 *   2. La página dice el nombre de ese club, no "Tannery City".
 *   3. Las ligas propias (Centro Tanner, privacidad) se llevan el ?club=:
 *      navegar no regresa a nadie a Tannery.
 *   4. Sin ?club= sigue siendo Tannery: los QR impresos no se rompen.
 *   5. Un club que no existe lo dice y no enseña el formulario: nadie se
 *      registra en otro club por error.
 *   6. El club habla con SU palabra para los jugadores ("Jugador", no
 *      "Tanner"), también en lo que sale por WhatsApp.
 *   7. La entrada con ?club=&alta=1 enseña el nombre del club, sin el
 *      escudo de Tannery, y abre "Tengo invitación".
 *
 * Se espía la llamada RPC: lo que importa es A QUIÉN se le pregunta.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
            '.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const CLUBES = {
  '1850TC1850': { organizationId:'o-tc', organizationName:'Tannery City FC', brand:'Tannery City', slug:'tannery-city-fc', playerNoun:{ singular:'Tanner', plural:'Tanners' }, categories:['Mini Baby Tanner','Baby Tanner','T8','T10','T12'] },
  'leon-norte': { organizationId:'o-leon', organizationName:'Club León Norte', brand:'León Norte', slug:'leon-norte', playerNoun:{ singular:'Jugador', plural:'Jugadores' }, categories:['Sub-8','Sub-10'] }
};
const llamadas = [];
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });
const pg = await nav.newPage({ viewport:{ width:390, height:844 } });
const errs = [];
pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
pg.on('console', m => { if (m.type()==='error' && !/favicon|Club unavailable|404/.test(m.text())) errs.push('console: ' + m.text()); });
await pg.exposeFunction('__anota', (n, p) => { llamadas.push({ n, p }); });
await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => /\/rpc\/v2_public_home/.test(r.request().url()) ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: '{}' }) : r.abort());
await pg.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:`
  const CLUBES=${JSON.stringify(CLUBES)};
  export function createClient(){return{
    auth:{getSession:async()=>({data:{session:null}}),resetPasswordForEmail:async(e,o)=>{window.__reset={e,o};return{error:null};},onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    storage:{from:()=>({createSignedUrls:async(ps)=>({data:[],error:null})})},
    rpc:async(n,p={})=>{
      await window.__anota(n, JSON.parse(JSON.stringify(p)));
      const club=CLUBES[p.club_key];
      if(n==='v2_public_context')return club?{data:club,error:null}:{data:null,error:{message:'Club unavailable'}};
      if(!club)return{data:null,error:{message:'Club unavailable'}};
      if(n==='v2_public_offerings')return{data:{products:[],bundles:[]},error:null};
      if(n==='v2_public_centro_tanner_home')return{data:{faqs:[],groups:[],documents:[{code:'reglamento',title:'Reglamento'}]},error:null};
      if(n==='v2_public_centro_tanner_document')return{data:{version:'1',effectiveDate:'2026-01-01',body:'Texto',title:'Aviso'},error:null};
      return {data:null,error:null};}};}` }));
await pg.route('**/vendor/libphonenumber-js.mjs*', r => r.fulfill({ status:200, contentType:'text/javascript', body:`
  export function AsYouType(){return{input:v=>v}}
  export function getCountries(){return['MX','US']}
  export function getCountryCallingCode(c){return c==='MX'?'52':'1'}
  export function parsePhoneNumberFromString(v){return{isValid:()=>true,formatInternational:()=>v,number:v};}` }));

let fallos = 0, corridas = 0;
const revisa = (nombre, ok, detalle) => { corridas++; if (!ok) { fallos++; console.error(` - ${nombre}${detalle ? `\n   ${detalle}` : ''}`); } };
const llaves = n => llamadas.filter(c => c.n === n).map(c => c.p.club_key);
const limpia = () => { llamadas.length = 0; };

/* ===== Registro de otro club ===== */
limpia();
await pg.goto(BASE + '/registro/?club=leon-norte', { waitUntil:'networkidle' });
await pg.waitForSelector('#regForm', { timeout: 5000 });
revisa('[registro] pregunta por León Norte, no por Tannery', llaves('v2_public_context').every(k => k === 'leon-norte') && llaves('v2_public_context').length > 0, JSON.stringify(llamadas));
const textoReg = await pg.evaluate(() => document.body.innerText);
revisa('[registro] dice el nombre del club', /LEÓN NORTE/i.test(textoReg));
revisa('[registro] la bienvenida lleva el nombre del club', /¡Bienvenidos a Club León Norte!/i.test(textoReg) && !/semana gratis|Guanajuato/i.test(textoReg));
revisa('[registro] Tano es sólo de Tannery: otro club ve el dibujo', await pg.$$eval('.photo-example svg', e => e.length) === 1 && await pg.$$eval('.photo-field img', e => e.length) === 0);
revisa('[registro] no dice Tannery en ningún lado', !/Tannery/i.test(textoReg), textoReg.match(/.{0,40}Tannery.{0,40}/i)?.[0]);
revisa('[registro] el título de la pestaña es del club', /León Norte/.test(await pg.title()), await pg.title());
const catsLeon = await pg.$$eval('#category option', os => os.map(o => o.textContent));
revisa('otro club conserva "Academia / otra actividad"', (await pg.$$eval('#registrationType option', x => x.map(o => o.textContent))).includes('Academia / otra actividad'));
revisa('[registro] ofrece las categorías del club', JSON.stringify(catsLeon) === JSON.stringify(['Por definir','Sub-8','Sub-10']), JSON.stringify(catsLeon));
revisa('[registro] habla de jugadores, no de Tanners', !/\bTanners?\b/.test(textoReg) && /jugador/i.test(textoReg), textoReg.match(/.{0,40}\bTanners?\b.{0,40}/)?.[0]);
const waLiga = await pg.evaluate(() => {
  const a = document.createElement('a'); a.href = 'https://wa.me/524771112233?text=' + encodeURIComponent('Hola, su Tanner Leo'); document.body.appendChild(a);
  let visto = ''; a.addEventListener('click', e => { visto = a.href; e.preventDefault(); }); a.click(); a.remove();
  return new URL(visto).searchParams.get('text');
});
revisa('[registro] lo que sale por WhatsApp también dice jugador', waLiga === 'Hola, su jugador Leo', waLiga);
const ligasReg = await pg.$$eval('a[href^="/"]', as => as.map(a => a.getAttribute('href')));
revisa('[registro] Centro Tanner y privacidad se llevan el club', ligasReg.length > 0 && ligasReg.every(h => /club=leon-norte/.test(h)), ligasReg.join(' '));

/* ===== Sin ?club= sigue siendo Tannery ===== */
limpia();
await pg.goto(BASE + '/registro/', { waitUntil:'networkidle' });
await pg.waitForSelector('#regForm', { timeout: 5000 });
revisa('[QR viejo] sin club pregunta por Tannery', llaves('v2_public_context')[0] === '1850TC1850');
const ligasTc = await pg.$$eval('a[href^="/"]', as => as.map(a => a.getAttribute('href')));
revisa('[QR viejo] las ligas de Tannery no cambian', ligasTc.every(h => !/club=/.test(h)), ligasTc.join(' '));

const textoTc = await pg.evaluate(() => document.body.innerText);
revisa('[QR viejo] da la bienvenida a Tannery City FC', /¡Bienvenidos\s+a Tannery City!/i.test(textoTc) && /Club de fútbol de la ciudad de León, Guanajuato/i.test(textoTc) && /semana gratis/i.test(textoTc) && !/TannerOS\./.test(textoTc));
revisa('[foto] Tano enseña cómo tomar la foto y qué evitar', await pg.$$eval('.photo-example svg', e => e.length) === 0 && await pg.$$eval('.photo-example img, .photo-avoid img', e => e.length === 4 && e.every(i => i.complete && i.naturalWidth > 0)));
const catsTc = await pg.$$eval('#category option', os => os.map(o => o.textContent));
revisa('[QR viejo] Tannery conserva sus categorías', catsTc.includes('Mini Baby Tanner') && catsTc.includes('T12'), JSON.stringify(catsTc));
revisa('[QR viejo] Tannery sigue diciendo Tanner', /\bTanner\b/.test(textoTc));

/* ===== Club que no existe ===== */
limpia();
await pg.goto(BASE + '/registro/?club=no-existe', { waitUntil:'networkidle' });
await pg.waitForTimeout(300);
revisa('[club inexistente] lo dice', /No encontramos este club/.test(await pg.evaluate(() => document.body.innerText)));
revisa('[club inexistente] no enseña el formulario', (await pg.$('#regForm')) === null);
revisa('[club inexistente] no cae a Tannery', !llaves('v2_public_context').includes('1850TC1850'));

/* ===== Tienda ===== */
limpia();
await pg.goto(BASE + '/pedido/?club=leon-norte', { waitUntil:'networkidle' });
await pg.waitForTimeout(300);
revisa('[tienda] el catálogo es de León Norte', llaves('v2_public_offerings')[0] === 'leon-norte', JSON.stringify(llaves('v2_public_offerings')));
const textoTienda = await pg.evaluate(() => document.body.innerText);
revisa('[tienda] dice el club y no Tannery', /León Norte/.test(textoTienda) && !/Tannery/i.test(textoTienda), textoTienda.match(/.{0,40}Tannery.{0,40}/i)?.[0]);
const ligasTienda = await pg.$$eval('a[href^="/"]', as => as.map(a => a.getAttribute('href')));
revisa('[tienda] sus ligas se llevan el club', ligasTienda.every(h => /club=leon-norte/.test(h)), ligasTienda.join(' '));

/* ===== Centro Tanner ===== */
limpia();
await pg.goto(BASE + '/centro-tanner/?club=leon-norte', { waitUntil:'networkidle' });
await pg.waitForTimeout(300);
revisa('[centro] pregunta por León Norte', llaves('v2_public_centro_tanner_home')[0] === 'leon-norte', JSON.stringify(llamadas.map(c => c.n + ':' + c.p.club_key)));
const textoCentro = await pg.evaluate(() => document.querySelector('#ctContent')?.innerText || '');
revisa('[centro] dice el club y no Tannery', /León Norte/i.test(textoCentro) && !/Tannery/i.test(textoCentro), textoCentro.slice(0, 200));
const ligasCentro = await pg.$$eval('a[href^="/centro-tanner"]', as => as.map(a => a.getAttribute('href')));
revisa('[centro] navegar se lleva el club', ligasCentro.length > 0 && ligasCentro.every(h => /club=leon-norte/.test(h)), ligasCentro.join(' '));
// 24/12/2026: el cotizador es el de Tannery; otro club no lo ve en su Centro Tanner.
revisa('[centro] otro club no ve el cotizador de Tannery', !(await pg.$('#ctCotiza')));
limpia();
await pg.goto(BASE + '/centro-tanner/', { waitUntil:'networkidle' });
await pg.waitForTimeout(300);
revisa('[centro] en Tannery sale "¿Quieres saber cuánto vas a pagar?" y lleva al cotizador', /cuánto vas a pagar/.test(await pg.textContent('#ctCotiza').catch(() => '')) && (await pg.getAttribute('#ctCotiza', 'href')) === '/costos/');

/* ===== Aviso de privacidad ===== */
limpia();
await pg.goto(BASE + '/aviso-de-privacidad/?club=leon-norte', { waitUntil:'networkidle' });
await pg.waitForTimeout(300);
revisa('[privacidad] el aviso es el de León Norte', llaves('v2_public_centro_tanner_document')[0] === 'leon-norte');

/* ===== La capa de vocabulario por sí sola (la usan todas las pantallas) ===== */
await pg.goto(BASE + '/aviso-de-privacidad/', { waitUntil:'networkidle' });
const capa = await pg.evaluate(async () => {
  const abiertas = [];
  window.open = url => { abiertas.push(url); return null; };
  document.body.insertAdjacentHTML('beforeend', '<section id="qaVoc"><h2>Tanners activos</h2><input id="qaIn" placeholder="Buscar Tanner" value="Tanner escrito"><p data-sin-vocabulario>Tanner Smith</p><span>Tanner010</span></section>');
  document.title = 'Ficha Tanner';
  const { instalaVocabulario } = await import('/v2/vocabulario.js');
  instalaVocabulario({ singular: 'Jugador', plural: 'Jugadores' });
  document.getElementById('qaVoc').insertAdjacentHTML('beforeend', '<p id="qaTarde">Cobrar al Tanner</p>');
  await new Promise(r => setTimeout(r, 50));
  window.open('https://wa.me/1?text=' + encodeURIComponent('Hola, su Tanner'));
  return { h2: document.querySelector('#qaVoc h2').textContent, ph: document.getElementById('qaIn').placeholder,
    valor: document.getElementById('qaIn').value, marcado: document.querySelector('[data-sin-vocabulario]').textContent,
    codigo: document.querySelector('#qaVoc span').textContent, tarde: document.getElementById('qaTarde').textContent,
    titulo: document.title, wa: new URL(abiertas[0]).searchParams.get('text') };
});
revisa('[capa] cambia texto, placeholder y título', capa.h2 === 'Jugadores activos' && capa.ph === 'Buscar jugador' && capa.titulo === 'Ficha jugador', JSON.stringify(capa));
revisa('[capa] lo que aparece después también', capa.tarde === 'Cobrar al jugador', capa.tarde);
revisa('[capa] no toca lo escrito, lo marcado ni los códigos', capa.valor === 'Tanner escrito' && capa.marcado === 'Tanner Smith' && capa.codigo === 'Tanner010', JSON.stringify(capa));
revisa('[capa] la ventana a WhatsApp sale traducida', capa.wa === 'Hola, su jugador', capa.wa);

/* ===== Entrada del dueño de un club nuevo ===== */
limpia();
await pg.goto(BASE + '/?club=leon-norte&alta=1', { waitUntil:'networkidle' });
await pg.waitForTimeout(400);
revisa('[entrada] pregunta por León Norte', llaves('v2_public_context')[0] === 'leon-norte', JSON.stringify(llamadas.map(c => c.n)));
revisa('[entrada] enseña el nombre del club', (await pg.$eval('.tc-club-nombre', e => e.textContent).catch(() => '')) === 'León Norte');
revisa('[entrada] sin escudo ni firma de Tannery', (await pg.$('.tc-escudo')) === null && (await pg.$('.tc-wordmark')) === null);
revisa('[entrada] la bajada es del club', /León Norte/.test(await pg.$eval('.tc-bajada', e => e.textContent).catch(() => '')));
revisa('[entrada] abre "Tengo invitación"', await pg.$eval('#signUpTab', e => e.classList.contains('active')).catch(() => false));
const salidas = await pg.$$eval('.tc-familias a', a => a.map(x => x.getAttribute('href')));
revisa('[entrada] otro club no ve la puerta de Costos (son precios de Tannery)', !salidas.some(h => h.startsWith('/costos')), JSON.stringify(salidas));
revisa('[entrada] las puertas llevan a portal, tienda, registro, calendario, Centro Tanner y bolsa de trabajo de SU club',
  JSON.stringify(salidas) === JSON.stringify(['/familias/?club=leon-norte', '/registro/?club=leon-norte', '/agenda/?club=leon-norte', '/tienda/?club=leon-norte', '/centro-tanner/?club=leon-norte', 'https://wa.me/524792651338?text=Hola%2C%20quiero%20informaci%C3%B3n%20para%20inscribir%20a%20mi%20hijo.', '/agenda/?club=leon-norte', '/trabaja/?club=leon-norte']), JSON.stringify(salidas));
revisa('[entrada] con ?alta=1 el login de staff ya está abierto', await pg.isVisible('#authForm') && !(await pg.isVisible('.tc-puertas')));
await pg.goto(BASE + '/', { waitUntil:'networkidle' });
await pg.waitForTimeout(300);
revisa('[entrada] sin club sigue siendo Tannery', (await pg.$('.tc-wordmark')) !== null && (await pg.$('.tc-club-nombre')) === null);
revisa('[entrada] sin club, la tienda es la de Tannery', (await pg.getAttribute('.tc-familias a[data-familia="tienda"]', 'href')) === '/tienda/');
await pg.setViewportSize({ width: 390, height: 844 });
revisa('[entrada] el botón de tienda se ve en el teléfono y nada se sale', await pg.isVisible('.tc-familias a[data-familia="tienda"]')
  && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
// Las puertas (13/10/2026): puertas grandes y el login sólo al tocar Staff.
// Costos (20/10/2026) sigue en /costos/, pero Presidencia pidió que aún no
// salga en la entrada (21/10/2026).
// Tanner LIVE (25/11/2026): abajo, "muy pronto", sin abrir todavía.
// Calendario (30/11/2026): "aquí no veo el calendario"; la agenda pública del mes.
revisa('[puertas] primero familia e inscribir; luego Calendario, Tienda y Reglamento; WhatsApp; al pie, staff y trabajo',
  JSON.stringify(await pg.$$eval('.tc-puertas b', b => b.map(x => x.textContent))) === JSON.stringify(['Ya soy familia Tanner', 'Quiero inscribir a mi hijo', 'Calendario', 'Tienda', 'Reglamento', '¿Dudas? Escríbenos por WhatsApp', '', 'Soy del staff', 'Trabaja en Tannery']));
revisa('[puertas] Calendario lleva a la agenda pública', /^\/agenda\/(\?|$)/.test(await pg.getAttribute('.tc-familias a[data-familia="calendario"]', 'href') || ''));
revisa('[puertas] Centro Tanner lleva al Centro Tanner', /^\/centro-tanner\/(\?|$)/.test(await pg.getAttribute('.tc-familias a[data-familia="centro"]', 'href') || ''));
revisa('[puertas] Costos aún no sale en la entrada', !(await pg.$('.tc-familias a[data-familia="costos"]')));
revisa('[puertas] el login no se ve hasta tocar Staff', !(await pg.isVisible('#authForm')));
revisa('[puertas] "¿Quieres trabajar en Tannery?" lleva a la bolsa de trabajo', (await pg.getAttribute('.tc-trabaja', 'href')) === '/trabaja/');
revisa('[puertas] sin el foquito verde', (await pg.$eval('.preview-pill', e => getComputedStyle(e, '::before').display)) === 'none');
await pg.click('#abreStaff');
revisa('[puertas] tocar Staff abre el login y esconde las puertas', await pg.isVisible('#authForm') && !(await pg.isVisible('.tc-puertas')) && new URL(pg.url()).hash === '#staff');
await pg.goBack(); await pg.waitForTimeout(200);
revisa('[puertas] el "atrás" del teléfono regresa a las puertas', await pg.isVisible('.tc-puertas') && !(await pg.isVisible('#authForm')));
await pg.click('#abreStaff'); await pg.click('#cierraStaff'); await pg.waitForTimeout(200);
revisa('[puertas] "‹ Inicio" también regresa', await pg.isVisible('.tc-puertas'));
if (process.env.QA_FOTO) await pg.screenshot({ path: process.env.QA_FOTO, fullPage: true });

revisa('sin errores de consola', errs.length === 0, errs.join('\n   '));
/* ===== Dominio de Mi Club FC (22/11/2026): entrada de la plataforma ===== */
await pg.addInitScript(() => { window.__tosDominioPlataforma = true; });
await pg.goto(BASE + '/', { waitUntil:'networkidle' });
await pg.waitForTimeout(300);
const ent = await pg.evaluate(() => ({ nombre: document.querySelector('.tc-club-nombre')?.textContent, escudo: !!document.querySelector('.tc-escudo'),
  firma: !!document.querySelector('.tc-wordmark'), familias: document.querySelectorAll('.tc-familias [data-familia]').length,
  demo: document.querySelector('[data-puerta="demo"]')?.getAttribute('href'), staff: !!document.querySelector('#abreStaff'),
  titulo: document.title, texto: document.querySelector('#authView')?.innerText || '' }));
revisa('[plataforma] la entrada dice Mi Club FC, sin escudo ni firma de Tannery', ent.nombre === 'Mi Club FC' && !ent.escudo && !ent.firma && /^Mi Club FC/.test(ent.titulo), JSON.stringify(ent));
revisa('[plataforma] sólo Staff y Ver la demo (sin puertas de familias de Tannery)', ent.familias === 0 && ent.demo === '/demo/' && ent.staff, JSON.stringify(ent));
// Portada de Mi Club FC (31/12/2026): Iniciar sesión, demo, precios y "¿Olvidaste tu contraseña?" a la vista.
revisa('[plataforma] cuatro puertas: Iniciar sesión, Crea tu club gratis, Ver la demo, Planes y precios', JSON.stringify(await pg.$$eval('.tc-puertas .tc-puerta b', b => b.map(x => x.textContent))) === JSON.stringify(['Iniciar sesión', 'Crea tu club gratis', 'Ver la demo', 'Planes y precios']), JSON.stringify(await pg.$$eval('.tc-puertas .tc-puerta b', b => b.map(x => x.textContent))));
revisa('[plataforma] "Crea tu club gratis" lleva a /crear/', await pg.getAttribute('[data-puerta="crear"]', 'href') === '/crear/');
revisa('[plataforma] dice Bienvenido a Mi Club FC', /Bienvenido a\s*Mi Club FC/.test(await pg.innerText('.tc-titular')));
revisa('[plataforma] "¿Olvidaste tu contraseña?" se ve sin abrir nada', await pg.isVisible('#olvideEntrada'));
revisa('[plataforma] y el WhatsApp de ventas', /wa\.me\/524772464659/.test(await pg.getAttribute('.tc-plataforma-ligas a', 'href')));
await pg.click('#abreStaff'); await pg.waitForSelector('#forgotPassword', { timeout: 8000 }).catch(() => {});
revisa('[plataforma] la tarjeta dice "Inicia sesión", sin vestidor ni Presidencia', /Inicia sesión/.test(await pg.innerText('.auth-card')) && !/vestidor|Presidencia/i.test(await pg.innerText('.auth-card')), await pg.innerText('.auth-card'));
await pg.click('#cierraStaff'); await pg.waitForTimeout(200);
await pg.click('#olvideEntrada'); await pg.waitForTimeout(400);
revisa('[recuperar] abre la tarjeta en modo recuperar, sin contraseña ni pestañas', await pg.isVisible('.auth-card.modo-recuperar') && !(await pg.isVisible('#password')) && !(await pg.isVisible('.auth-card .tabs')) && /Recupera tu contraseña/.test(await pg.innerText('.auth-card h2')));
revisa('[recuperar] el botón dice "Mándame el enlace"', (await pg.textContent('#forgotPassword'))?.trim() === 'Mándame el enlace');
await pg.fill('#email', 'Dueno@Club.mx'); await pg.click('#forgotPassword'); await pg.waitForTimeout(300);
const reset = await pg.evaluate(() => window.__reset);
revisa('[recuperar] manda el enlace al correo, de regreso a la app', reset?.e === 'dueno@club.mx' && /\/\?recovery=1$/.test(reset?.o?.redirectTo || ''), JSON.stringify(reset));
revisa('[recuperar] y avisa que ya se mandó', /Te enviamos un correo/.test(await pg.innerText('#authMessage')));
await pg.click('#volverLogin'); await pg.waitForTimeout(200);
revisa('[recuperar] "Ya me acordé" regresa al login con contraseña', await pg.isVisible('#password') && !(await pg.$('.auth-card.modo-recuperar')));
await pg.goto('about:blank'); await pg.goto(BASE + '/#recuperar', { waitUntil:'networkidle' }); await pg.waitForTimeout(400);
revisa('[recuperar] la liga /#recuperar abre directo en recuperar', await pg.isVisible('.auth-card.modo-recuperar'));
if (process.env.QA_FOTO_MCFC) { await pg.goto(BASE + '/', { waitUntil:'networkidle' }); await pg.waitForTimeout(400); await pg.screenshot({ path: process.env.QA_FOTO_MCFC + '-inicio.png', fullPage: true }); await pg.click('#olvideEntrada'); await pg.waitForTimeout(800); await pg.screenshot({ path: process.env.QA_FOTO_MCFC + '-recuperar.png', fullPage: true }); }
revisa('[plataforma] ni Tannery ni Tanner en lo que se ve', !/Tannery|Tanner\b|TannerOS|WEARETANNERS/i.test(ent.texto), ent.texto.slice(0, 300));
await nav.close(); srv.close();
console.log(fallos
  ? `Ligas por club humo FAILED · ${fallos} de ${corridas}`
  : `Ligas por club humo OK · ${corridas} revisiones: registro, tienda, Centro Tanner y privacidad preguntan por su club; vocabulario del club, entrada del dueño y los QR viejos siguen en Tannery`);
process.exit(fallos ? 1 : 0);
