/* COSTOS PÚBLICOS · la página real en el navegador (/costos, 20/10/2026).
 *
 * Revisa lo que ve un papá sin cuenta:
 *   · /costos abre sin sesión y no le pide nada a Supabase;
 *   · los precios salen de la configuración central;
 *   · sin todas las respuestas no hay números de ejemplo;
 *   · 1, 2 y 3 hijos; Baby + Tanner; cambio de modalidad; nueva o ya inscrito;
 *   · cambiar la fecha recalcula (nunca se queda el importe anterior);
 *   · Tarifario 2027: paquetes por días; 2 + 4 días = tarifa individual;
 *   · club sin tarifario: "por confirmar" y precios capturados a mano;
 *   · copiar la cotización y mandar por WhatsApp;
 *   · celular de 390 y 320 sin scroll de lado; "‹ Inicio" regresa.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { TARIFAS } from '../costos/tarifas.js';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const TIPOS = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.woff2':'font/woff2', '.jpg':'image/jpeg' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
// Puerto libre al azar: con uno fijo chocaba con otra suite corriendo a la vez.
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
let fallos = 0, corridas = 0;
const revisa = (n, ok, d) => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d !== undefined ? `\n   ${typeof d === 'string' ? d : JSON.stringify(d)}` : ''}`); } };
const cap = async (pg, n) => { if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png', `-${n}.png`), fullPage: true }); };

// precios: lo que contesta v2_public_costos (null = nada guardado); 'cae' = sin red.
async function abre(viewport = { width: 390, height: 844 }, precios = null, ruta = '/costos/') {
  const ctx = await nav.newContext({ viewport, hasTouch: true, isMobile: viewport.width < 600, permissions: ['clipboard-read', 'clipboard-write'] });
  const pg = await ctx.newPage();
  const errs = [], ajenas = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push(m.text()); });
  pg.on('request', q => { if (!q.url().startsWith(BASE)) ajenas.push(q.url()); });
  await pg.route('**/rest/v1/rpc/v2_public_costos', r => precios === 'cae' ? r.abort()
    : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(precios) }));
  await pg.goto(`${BASE}${ruta}`, { waitUntil: 'networkidle' });
  return { pg, ctx, errs, ajenas };
}
const total = pg => pg.textContent('#coTotal').catch(() => null);
// Se toca la tarjeta, como lo haría un papá (el radio va escondido adentro).
const elige = (pg, name, value) => pg.click(`label.co-op:has(> input[name="${name}"][value="${value}"])`);
// 24/12/2026, cotizador de 3 toques: un solo toque elige categoría y días.
const plan = (pg, i, cat, op) => elige(pg, `coPlan${i}`, `${cat}|${op}`);
async function hijos(pg, n) {
  for (;;) {
    const ya = await pg.$$eval('.co-hijo', h => h.length);
    if (ya === n) return;
    if (ya < n) await pg.click('#coAgregar'); else await pg.click(`[data-quita="${ya - 1}"]`);
  }
}

/* ===== Un hijo, paso a paso (Tarifario 2027, h142) ===== */
{
  const { pg, ctx, errs, ajenas } = await abre();
  revisa('/costos abre sin sesión y se ve la página', await pg.isVisible('.co-titulo') && !(await pg.isVisible('#cargando')));
  revisa('sólo pregunta los precios públicos (una llamada, sin sesión)', ajenas.length === 1 && /\/rest\/v1\/rpc\/v2_public_costos$/.test(ajenas[0]), ajenas);
  const precios = await pg.textContent('.co-planes');
  const esperados = ['$850', '$1,100', '$550', '$700', '$1,000'];
  revisa('los precios del Tarifario 2027 aparecen en las tarjetas', esperados.every(x => precios.includes(x)) && /3 a 6 años/.test(precios) && /6 a 12 años/.test(precios) && /Formación y motricidad/.test(precios), precios);
  revisa('nunca se ven los precios con beca', !/beca/i.test(await pg.textContent('body')) && !/\$600\b|\$400\b/.test(precios));
  revisa('se ve cuál tarifario es y desde cuándo', /Tarifario 2027 · desde enero 2027/.test(await pg.textContent('#coVigencia')));
  revisa('Tanners va primero, como en el tarifario', (await pg.$$eval('.co-plan h3', h => h.map(x => x.textContent))).join() === 'Tanners,Baby Tanners');
  revisa('la inscripción ya no promete seguro ni gafete', !/seguro|gafete/i.test(await pg.textContent('main')));
  revisa('la página abre directo en el cotizador, con un hijo y sin portada larga', (await pg.$$eval('.co-hijo', h => h.length)) === 1 && await pg.isVisible('#coAgregar') && (await pg.$eval('#calculadora', e => e.getBoundingClientRect().top)) < 400);
  revisa('los precios y paquetes quedan plegados', !(await pg.isVisible('.co-planes')) && !(await pg.isVisible('.co-tabla')));
  revisa('los paquetes oficiales no dicen "Por confirmar"', !(await pg.$('#coPaqAviso')) && (await pg.$$eval('.co-tabla .co-pill', p => p.length)) === 0);
  revisa('inscripción según el mes: ene-jun $1,000, jul-sep $800, oct-dic $500 y reinscripción $800', (await pg.textContent('#coInscTabla')).replace(/\s+/g, ' ').includes('Enero a junio$1,000Julio a septiembre$800Octubre a diciembre$500 ReinscripciónFamilias actuales$800'), (await pg.textContent('#coInscTabla')).replace(/\s+/g, ' '));
  const tabla = await pg.textContent('.co-tabla');
  revisa('la tabla de hermanos es la del tarifario, con los días de cada uno',
    /Hermanos Baby Tanner\s*2 Baby Tanners de 3 días\s*\$1,200/.test(tabla) && /Tanner \+ Baby Tanner\s*1 Tanner de 4 días \+ 1 Baby Tanner de 3 días\s*\$1,500/.test(tabla)
    && /Hermanos Tanner 2 días.*\$1,600/.test(tabla) && /Hermanos Tanner 4 días.*\$1,900/.test(tabla) && /Inscripción de dos hermanos.*\$1,600/.test(tabla), tabla);
  revisa('las reglas para familias se ven (2 días + 4 días = tarifa individual)', /mismo núcleo familiar/.test(await pg.textContent('#coReglas')) && /tarifa individual/.test(await pg.textContent('#coReglas')));
  revisa('el recargo se ve como importante junto a los precios', /después del día 5 se cobra un recargo de \$100/i.test(await pg.textContent("#coRecargoNota")));
  revisa('antes de responder no hay ningún total de ejemplo', !(await pg.$('#coTotal')) && /Tu cotización aparece aquí/.test(await pg.textContent('#coResultado')));
  revisa('la nota "sólo nuevo ingreso" se ve junto a los precios', /únicamente para alumnos de nuevo ingreso/.test(await pg.textContent('#coImportante')));

  revisa('un toque por hijo: 4 tarjetas (Tanners 2 y 4 días, Baby 2 y 3 días)', (await pg.$$eval('[name="coPlan0"]', i => i.map(x => x.value))).join() === 'tanner|tanner_2,tanner|tanner_4,baby|baby_2,baby|baby_3');
  await plan(pg, 0, 'tanner', 'tanner_4');
  revisa('falta decir si es nuevo ingreso: todavía sin total ni fecha', !(await pg.$('#coTotal')) && /nuevo ingreso/.test(await pg.textContent('#coResultado')) && !(await pg.isVisible('#coFecha')));
  await elige(pg, 'coNueva', 'si');
  revisa('nuevo ingreso: aparece la fecha', await pg.isVisible('#coFecha'));
  await pg.fill('#coFecha', '2027-01-19');
  revisa('Tanner 4 días nuevo el 19 de enero: $550 + inscripción $1,000 = $1,550', await total(pg) === '$1,550', await total(pg));
  revisa('y $1,100 MXN desde febrero', /febrero 2027/.test(await pg.textContent('#coDesglose')) && (await pg.textContent('#coRegular')) === '$1,100 MXN');
  revisa('el total y WhatsApp siempre a la vista, en la barra de abajo', await pg.isVisible('.co-barra #coTotal') && await pg.isVisible('.co-barra #coWhats') && await pg.$eval('.co-barra', e => getComputedStyle(e).position === 'sticky'));
  revisa('el desglose dice que es proporcional, 2 de 4 semanas', /2 de 4 semanas/.test(await pg.textContent('.co-desglose')));
  revisa('la fecha se lee completa', /19 de enero de 2027/.test(await pg.textContent('#coFechaTxt')));
  revisa('la fecha es un renglón que cabe en su caja y abre el calendario', await pg.$eval('.co-fecha-fila', e => { const r = e.getBoundingClientRect(), s = e.closest('.co-paso').getBoundingClientRect(); return r.right <= s.right + 0.5 && r.left >= s.left - 0.5; }) && !/Dec/.test(await pg.textContent('.co-fecha-fila')));
  revisa('la cotización trae la nota de nuevo ingreso, corta', /sólo en el primer mes de nuevo ingreso/.test(await pg.textContent('[data-importante]')) && !/únicamente para alumnos/.test(await pg.textContent('#coResultado')));
  await pg.fill('#coFecha', '2027-01-01');
  revisa('cambiar la fecha al día 1 recalcula: mes completo, $2,100', await total(pg) === '$2,100' && /Mes completo/.test(await pg.textContent('.co-desglose')), await total(pg));
  await pg.fill('#coFecha', '2027-01-31');
  revisa('el último día del mes: 1 de 4 semanas, $275 + $1,000 = $1,275', await total(pg) === '$1,275', await total(pg));
  await pg.fill('#coFecha', '');
  revisa('sin fecha no queda el importe anterior', !(await pg.$('#coTotal')));
  await pg.fill('#coFecha', '2027-01-31');
  await elige(pg, 'coNueva', 'no');
  revisa('ya inscrito: mensualidad completa ($1,100) aunque la fecha diga 31, sin inscripción', await total(pg) === '$1,100' && !/Inscripción/.test(await pg.textContent('.co-desglose')), await total(pg));
  revisa('ya inscrito: se esconde la fecha y dice "cada mes"', !(await pg.isVisible('#coFecha')) && /Total a pagar cada mes/.test(await pg.textContent('.co-desglose tfoot')) && /Alumno ya inscrito/.test(await pg.textContent('.co-fecha-r')));
  await elige(pg, 'coNueva', 'si');
  await pg.fill('#coFecha', '2027-01-19');
  await plan(pg, 0, 'baby', 'baby_3');
  const tres = await total(pg);
  await plan(pg, 0, 'baby', 'baby_2');
  const dos = await total(pg);
  revisa('Baby 3 días $1,350 y 2 días $1,275 (proporcional + inscripción $1,000)', tres === '$1,350' && dos === '$1,275', [tres, dos]);
  revisa('simulación del recargo: $550 + $100 = $650 si paga después del día 5', (await pg.textContent('#coConRecargo')) === '$650' && /después del día 5/.test(await pg.textContent('[data-recargo]')));

  await pg.click('#coCopiar'); await pg.waitForTimeout(200);
  const copiado = await pg.evaluate(() => navigator.clipboard.readText());
  revisa('"Copiar mi cotización" copia conceptos y totales', /Mi cotización Tannery City/.test(copiado) && /Total del primer pago: \$1,275 MXN/.test(copiado) && /recargo/.test(copiado) && /Baby Tanners, 2 días por semana/.test(copiado), copiado);
  revisa('y avisa que se copió', /copiada/.test(await pg.textContent('#coCopiado')));
  const wa = await pg.getAttribute('#coWhats', 'href');
  revisa('WhatsApp va al 479 265 1338 con la cotización ya escrita', wa.startsWith('https://wa.me/524792651338?text=') && /Total del primer pago: \$1,275/.test(decodeURIComponent(wa)), wa.slice(0, 90));
  revisa('el botón de WhatsApp abre en otra pestaña', (await pg.getAttribute('#coWhats', 'target')) === '_blank');
  const ancho = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  revisa('sin scroll de lado en iPhone (390)', ancho <= 0, `sobran ${ancho}px`);
  const btn = await pg.$eval('#coCopiar', b => b.getBoundingClientRect().height);
  revisa('botones de al menos 44px', btn >= 44, btn);
  await cap(pg, 'uno');
  revisa('sin errores de consola (un hijo)', errs.length === 0, errs);
  await pg.click('.co-volver'); await pg.waitForURL(`${BASE}/`).catch(() => {});
  revisa('"‹ Inicio" regresa a la entrada', new URL(pg.url()).pathname === '/');
  await ctx.close();
}

/* ===== Hermanos con el Tarifario 2027 ===== */
{
  const { pg, ctx, errs } = await abre();
  await hijos(pg, 2);
  revisa('2 hijos: una tarjeta por hijo', (await pg.$$eval('.co-hijo', h => h.length)) === 2);
  await plan(pg, 0, 'tanner', 'tanner_4'); await plan(pg, 1, 'tanner', 'tanner_4');
  await elige(pg, 'coNueva', 'si'); await pg.fill('#coFecha', '2027-01-04');
  revisa('Hermanos Tanner 4 días nuevos: $1,900 + inscripción de hermanos $1,600 = $3,500', await total(pg) === '$3,500', await total(pg));
  revisa('el desglose enseña el ajuste familiar y la inscripción de 2 hermanos', /Ajuste familiar/.test(await pg.textContent('.co-desglose')) && /2 hermanos/.test(await pg.textContent('.co-desglose')) && (await pg.textContent('#coRegular')) === '$1,900 MXN');
  revisa('con el tarifario oficial no se marca como estimación', !/Estimación/.test(await pg.textContent('.co-nota')));
  revisa('el recargo es por hijo: $1,900 + $200 = $2,100', (await pg.textContent('#coConRecargo')) === '$2,100' && /\$100 por cada hijo/.test(await pg.textContent('[data-recargo]')));
  await plan(pg, 1, 'tanner', 'tanner_2');
  revisa('uno a 4 días y otro a 2: tarifa individual ($1,950), lo dice y no pide cotización', (await pg.textContent('#coRegular')) === '$1,950 MXN' && await pg.isVisible('[data-paquete="individual"]') && !(await pg.$('[data-paquete="sin_tarifa"]')));
  await plan(pg, 0, 'tanner', 'tanner_2');
  revisa('Hermanos Tanner 2 días: $1,600', (await pg.textContent('#coRegular')) === '$1,600 MXN');
  await plan(pg, 0, 'tanner', 'tanner_4'); await plan(pg, 1, 'baby', 'baby_3');
  revisa('Tanner 4 días + Baby 3 días: $1,500', (await pg.textContent('#coRegular')) === '$1,500 MXN');
  await hijos(pg, 3);
  revisa('al agregar un tercero se conservan los dos primeros', (await pg.isChecked('[name="coPlan0"][value="tanner|tanner_4"]')) && (await pg.isChecked('[name="coPlan1"][value="baby|baby_3"]')));
  revisa('el tercero sin categoría: no hay total', !(await pg.$('#coTotal')));
  await plan(pg, 2, 'tanner', 'tanner_4');
  revisa('con 3 hijos ya no se ofrece agregar otro', !(await pg.isVisible('#coAgregar')));
  revisa('3 hijos: sin paquete del tarifario, tarifa individual $2,900', (await pg.textContent('#coRegular')) === '$2,900 MXN');
  revisa('3 hijos nuevos: $2,900 + inscripción $1,600 + $1,000 = $5,500', await total(pg) === '$5,500', await total(pg));
  await hijos(pg, 1);
  revisa('quitar a los demás deja uno solo', (await pg.$$eval('.co-hijo', h => h.length)) === 1 && await total(pg) === '$2,100', await total(pg));
  await cap(pg, 'tres');
  revisa('sin errores de consola (varios hijos)', errs.length === 0, errs);
  await ctx.close();
}

/* ===== El tarifario que manda la base (v2_public_costos) ===== */
{
  const base = { fuente: 'tarifario', nombre: 'Tarifario 2028', vigenteDesde: '2028-01-01', inscripcion: { individual: 1100, hermanos: 1700 }, reglas: ['Regla de prueba'],
    categorias: TARIFAS.categorias.map(c => ({ ...c, opciones: c.opciones.map(o => ({ ...o, mensualidad: o.mensualidad + 50 })) })), paquetes: TARIFAS.paquetes };
  const { pg, ctx, errs } = await abre(undefined, base);
  revisa('[base] la página usa los precios de Paquetes, no los del archivo', /\$1,150/.test(await pg.textContent('.co-planes')) && /Tarifario 2028 · desde enero 2028/.test(await pg.textContent('#coVigencia')) && /Regla de prueba/.test(await pg.textContent('#coReglas')));
  revisa('[base] inscripción de hermanos de la base', /dos hermanos.*\$1,700/.test(await pg.textContent('.co-tabla')));
  revisa('[base] sin errores', errs.length === 0, errs);
  await ctx.close();
}

/* ===== Un club con paquetes "por confirmar" ===== */
{
  // Un club sin tarifario: sus precios capturados a mano y paquetes por cantidades.
  const LEG = [{ clave: 'p-t2', nombre: '2 Tanners', cantidades: { tanner: 2 }, mensualidad: 1500 }, { clave: 'p-t1b1', nombre: '1 Tanner + 1 Baby Tanner', cantidades: { tanner: 1, baby: 1 }, mensualidad: 1200 }];
  const sinConfirmar = { categorias: [
      { clave: 'tanner', nombre: 'Tanners', edades: 'De 6 a 12 años', inscripcion: 800, opciones: [{ clave: 'tanner-3', dias: 3, mensualidad: 800 }] },
      { clave: 'baby', nombre: 'Baby Tanners', edades: 'De 3 a 6 años', inscripcion: 500, opciones: [{ clave: 'baby-2', dias: 2, mensualidad: 550 }] }],
    paquetes: { confirmado: false, lista: LEG } };
  const { pg, ctx, errs } = await abre(undefined, sinConfirmar);
  revisa('[por confirmar] la tabla avisa "Por confirmar"', !!(await pg.$('#coPaqAviso')) && (await pg.$$eval('.co-tabla .co-pill', p => p.length)) === LEG.length && !(await pg.$('#coVigencia')));
  await hijos(pg, 2); await plan(pg, 0, 'tanner', 'tanner-3'); await plan(pg, 1, 'tanner', 'tanner-3'); await elige(pg, 'coNueva', 'no');
  revisa('[por confirmar] se cobra sin paquete ($1,600) y enseña el de $1,500 sin sumarlo', await total(pg) === '$1,600' && /2 Tanners: \$1,500 al mes, por confirmar/.test(await pg.textContent('[data-paquete="referencia"]')));
  revisa('[por confirmar] se marca como estimación', /Estimación/.test(await pg.textContent('.co-nota')));
  revisa('[por confirmar] sin errores', errs.length === 0, errs);
  await ctx.close();
}

/* ===== Precios editados en Club (h22) y red caída ===== */
{
  const { pg, ctx, errs } = await abre(undefined, { categorias: [
      { clave: 'baby', nombre: 'Baby Tanners', edades: 'De 3 a 6 años', inscripcion: 1000, opciones: [{ clave: 'baby-1', dias: 1, mensualidad: 450 }, { clave: 'baby-2', dias: 2, mensualidad: 550 }] },
      { clave: 'tanner', nombre: 'Tanners', edades: 'De 6 a 12 años', inscripcion: 1200, opciones: [{ clave: 'tanner-3', dias: 3, mensualidad: 850 }] },
      { clave: 'porteros', nombre: 'Porteros', edades: 'De 8 a 14 años', inscripcion: 500, opciones: [{ clave: 'porteros-1', dias: 1, mensualidad: 300 }] }],
    paquetes: { confirmado: true, lista: [{ clave: 'paq-1', nombre: '2 Tanners', cantidades: { tanner: 2 }, mensualidad: 1600 }] } });
  const precios = await pg.textContent('.co-planes');
  revisa('[editables] la página enseña los precios guardados en Club', /\$850/.test(precios) && /\$1,200/.test(precios) && /\$450/.test(precios) && /\$550/.test(precios), precios);
  revisa('[editables] una categoría nueva (Porteros) sale con su precio por clase', /Porteros/.test(precios) && /\$300/.test(precios) && /\$75 por clase/.test(precios), precios);
  revisa('[editables] cada opción dice días y precio por clase (Tanners 3 días: $71)', /3 días por semana/.test(precios) && /\$71 por clase/.test(precios));
  revisa('[editables] en la calculadora se puede elegir Porteros', [...new Set(await pg.$$eval('[name="coPlan0"]', i => i.map(x => x.value.split('|')[0])))].join() === 'baby,tanner,porteros');
  revisa('[editables] con paquetes confirmados ya no dice "Por confirmar"', !(await pg.$('#coPaqAviso')) && (await pg.$$eval('.co-tabla .co-pill', p => p.length)) === 0);
  await hijos(pg, 2); await plan(pg, 0, 'tanner', 'tanner-3'); await plan(pg, 1, 'tanner', 'tanner-3'); await elige(pg, 'coNueva', 'no');
  revisa('[editables] la calculadora cobra el paquete confirmado ($1,600)', await total(pg) === '$1,600', await total(pg));
  revisa('[editables] sin errores', errs.length === 0, errs);
  await ctx.close();
}
{
  const { pg, ctx, errs } = await abre(undefined, 'cae');
  revisa('[sin red] la página sale igual con el Tarifario 2027 del archivo', await pg.isVisible('.co-titulo') && /\$1,100/.test(await pg.textContent('.co-planes')));
  revisa('[sin red] sin errores en la página', errs.filter(e => !/ERR_FAILED|Failed to load/.test(e)).length === 0, errs);
  await ctx.close();
}

/* ===== Modo staff: cotizar a una familia (21/10/2026) =====
   "A veces no estoy o no está quien dice los costos": cualquiera del club
   cotiza y se lo manda al papá con el link de registro. No se guarda nada. */
{
  const { pg, ctx, errs, ajenas } = await abre(undefined, null, '/costos/?para=familia');
  revisa('[staff] regresa a Taquilla', (await pg.getAttribute('.co-volver', 'href')) === '/taquilla/' && /Taquilla/.test(await pg.textContent('.co-volver')));
  await plan(pg, 0, 'tanner', 'tanner_2'); await elige(pg, 'coNueva', 'si');
  await pg.waitForSelector('#coTelPapa');
  revisa('[staff] sin número del papá no se puede mandar', (await pg.getAttribute('#coWhats', 'aria-disabled')) === 'true');
  await pg.fill('#coTelPapa', '477 123 4567');
  const wa = await pg.getAttribute('#coWhats', 'href');
  revisa('[staff] se manda al WhatsApp del papá, no al del club', wa.startsWith('https://wa.me/524771234567?text=') && !wa.includes('524792651338'), wa.slice(0, 60));
  revisa('[staff] el mensaje lleva la cotización y el link de registro', /Total%20del%20primer%20pago/.test(wa) && /%2Fregistro%2F/.test(wa), wa.slice(0, 200));
  revisa('[staff] no le pide nada más al servidor (no se guarda)', ajenas.length === 1, ajenas);
  revisa('[staff] sin errores', errs.length === 0, errs);
  await ctx.close();
}

/* ===== Celular chico y escritorio ===== */
for (const vp of [{ width: 320, height: 640 }, { width: 1280, height: 900 }]) {
  const { pg, ctx, errs } = await abre(vp);
  await hijos(pg, 2); await plan(pg, 0, 'baby', 'baby_2'); await plan(pg, 1, 'tanner', 'tanner_4'); await elige(pg, 'coNueva', 'si');
  const ancho = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  revisa(`sin scroll de lado a ${vp.width}px`, ancho <= 0, `sobran ${ancho}px`);
  revisa(`a ${vp.width}px el total se ve`, await pg.isVisible('#coTotal'));
  revisa(`sin errores (${vp.width}px)`, errs.length === 0, errs);
  await cap(pg, String(vp.width));
  await ctx.close();
}

await nav.close(); srv.close();
console.log(fallos ? `Costos humo FAILED · ${fallos} de ${corridas}` : `Costos humo OK · ${corridas} revisiones: precios públicos, calculadora de 1 a 3 hijos, copiar y WhatsApp`);
process.exit(fallos ? 1 : 0);
