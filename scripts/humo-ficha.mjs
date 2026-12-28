// Completa la ficha de tu Tanner (h180, 27/12/2026). Lo corre qa-humo-familias.mjs al final
// (así no suma una suite excluida más); también se puede correr solo: node scripts/humo-ficha.mjs
//
// Lo que protege este humo, como lo pidió Presidencia:
//   · Inicio avisa por hijo ("Te faltan 5 datos de Mateo") y no molesta al
//     que ya la tiene completa.
//   · Una pregunta a la vez, con avance ("Dato 2 de 5"), sólo lo que falta y
//     primero salud.
//   · Antes de guardar, el Aviso de privacidad.
//   · "No tiene" y "No sé" cuentan como contestado; "No sé" no se manda como tipo.
//   · Hermanos: reusar contacto y dirección.
//   · Teléfono de 9 y 11 dígitos no se manda; con +52 y espacios, sí.
//   · Textos largos: el campo no deja pasar del límite.
//   · Sin señal: dice que no se guardó y deja reintentar. Doble toque: una vez.
//   · Salirse a la mitad: lo escrito sigue ahí al volver.
//   · Nombre, fecha y categoría: se piden, no se cambian.
//   · 320 px, 390 px y computadora, con botones de al menos 44 px.
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(process.env.QA_RAIZ || new URL('..', import.meta.url).pathname);
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
await new Promise(r => server.listen(4619, r));
const URL_PORTAL = 'http://127.0.0.1:4619/v2/familias/';

const SHELL = `
  const HOME = { organization:{name:'Tannery City FC'}, guardian:{name:'Laura Pérez'},
    players:[
      {id:'p1',first_name:'Mateo',last_name:'Pérez Ruiz',category:'T10',balance:0},
      {id:'p2',first_name:'Ana',last_name:'Pérez Ruiz',category:'T6',balance:0},
      {id:'p3',first_name:'Leo',last_name:'Pérez Ruiz',category:'T12',balance:0}] };
  const vacio = { nombre:null, apellidos:null, fechaNacimiento:null, categoria:null, escuela:null, direccion:null, alergias:null, sangre:null, sangreNoSabe:false, emergenciaNombre:null, emergenciaTelefono:null };
  const F = JSON.parse(sessionStorage.getItem('qa.fichas') || 'null') || {
    p1:{ datos:{...vacio, nombre:'Mateo', apellidos:'Pérez Ruiz', fechaNacimiento:'2016-05-01', categoria:'T10'}, priv:false, empezada:false, sol:[] },
    p2:{ datos:{...vacio, nombre:'Ana', apellidos:'Pérez Ruiz', fechaNacimiento:'2019-02-10', categoria:'T6', sangre:'O+', escuela:'Colegio Luz', direccion:'Españita 1305, Bugambilias', emergenciaNombre:'Lupita García', emergenciaTelefono:'4771234567'}, priv:true, empezada:false, sol:[] },
    p3:{ datos:{...vacio, nombre:'Leo', apellidos:'Pérez Ruiz', fechaNacimiento:'2014-01-03', categoria:'T12', sangre:'A+', escuela:'Colegio Luz', direccion:'Españita 1305', emergenciaNombre:'Lupita García', emergenciaTelefono:'4771234567', alergias:'Ninguna'}, priv:true, empezada:false, sol:[] } };
  const guarda = () => sessionStorage.setItem('qa.fichas', JSON.stringify(F));
  const faltan = d => ['alergias','sangre','emergencia','escuela','direccion'].filter(c =>
    c==='alergias' ? !d.alergias : c==='sangre' ? !d.sangre && !d.sangreNoSabe : c==='emergencia' ? !d.emergenciaNombre || !d.emergenciaTelefono : !d[c]);
  const ficha = id => ({ playerId:id, faltan:faltan(F[id].datos), datos:F[id].datos, empezada:F[id].empezada, confirmadaAt:F[id].conf||null,
    privacidad:{ aceptada:F[id].priv, code:'privacidad', titulo:'Aviso de privacidad', texto:'Tannery City FC es responsable de tus datos. Los de salud se tratan con acceso restringido.' },
    solicitudes:F[id].sol });
  window.__llamadas = [];
  export const supabase = { auth:{ getSession:async()=>({data:{session:{user:{id:'u1'}}}}), getUser:async()=>({data:{user:{app_metadata:{}}}}), signOut:async()=>({}) },
    functions:{ invoke:async()=>({data:null,error:null}) } };
  export const money = new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
  export const $ = id => document.getElementById(id);
  export const PUSH_PUBLIC_KEY = ''; export const urlBase64ToUint8Array = () => new Uint8Array();
  const espera = ms => new Promise(r => setTimeout(r, ms));
  export async function rpc(name, params={}){
    window.__llamadas.push({ name, params });
    if (name.startsWith('v2_portal_ficha') || name==='v2_portal_accept_consent') {
      if (window.__sinSenal) throw new TypeError('Failed to fetch');
    }
    if (name==='v2_portal_home') return HOME;
    if (name==='v2_portal_ficha') return ficha(params.player_id);
    if (name==='v2_portal_accept_consent') { F[params.player_id].priv = true; guarda(); return { ok:true }; }
    if (name==='v2_portal_ficha_guardar') {
      await espera(250);
      const f = F[params.player_id], v = params.valor, d = f.datos;
      if (!f.priv) throw new Error('Primero acepta el Aviso de privacidad');
      if (params.campo==='alergias') d.alergias = v.ninguna ? 'Ninguna' : v.texto;
      if (params.campo==='sangre') { if (v.noSabe) d.sangreNoSabe = true; else d.sangre = v.tipo; }
      if (params.campo==='emergencia') { if (!/^\\d{10}$/.test(v.telefono)) throw new Error('El teléfono debe tener 10 dígitos'); d.emergenciaNombre = v.nombre; d.emergenciaTelefono = v.telefono; }
      if (params.campo==='escuela') d.escuela = v.texto;
      if (params.campo==='direccion') d.direccion = v.texto;
      f.empezada = true; guarda(); return ficha(params.player_id);
    }
    if (name==='v2_portal_ficha_confirmar') { F[params.player_id].conf = new Date().toISOString(); guarda(); return ficha(params.player_id); }
    if (name==='v2_portal_ficha_pedir_cambio') { F[params.player_id].sol = [{ campo:params.campo, pedido:params.pedido }]; guarda(); return ficha(params.player_id); }
    if (name==='v2_portal_statement') return { summary:{balance:0}, charges:[], payments:[], orders:[], ledger:[], documents:[] };
    if (name==='v2_portal_paperwork') return { documents:[], consents:[], image_permissions:{ usos:[], pendientes:[] } };
    if (name==='v2_portal_calendar' || name==='v2_portal_avisos' || name==='v2_portal_my_orders' || name==='v2_portal_orders' || name==='v2_portal_scholarship_my_applications' || name==='v2_portal_staff') return [];
    if (name==='v2_portal_online_payment' || name==='v2_portal_family_online_payment') return { enabled:false };
    return null;
  }`;

const errores = [], fallas = [];
let n = 0;
const revisa = (nombre, ok, extra = '') => { n++; if (!ok) fallas.push(`${nombre}${extra ? ` · ${extra}` : ''}`); };
const navegador = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const SHOTS = process.env.SHOTS || '';

async function nuevaPagina(ancho, alto = 844) {
  const ctx = await navegador.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errores.push(`${ancho}px pageerror: ${e.message}`));
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errores.push(`${ancho}px console: ${m.text()}`); });
  await pg.route('**/v2/shell.js*', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: SHELL }));
  await pg.route(/supabase\.co|googleapis|gstatic/, r => r.abort());
  return { ctx, pg };
}
const foto = async (pg, nombre) => { if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `${nombre}.png`) }); };
const tamanosChicos = pg => pg.$$eval('#famFicha button', bs => bs.filter(b => b.offsetParent && b.getBoundingClientRect().height < 44)
  .map(b => `${b.textContent.trim()} (${Math.round(b.getBoundingClientRect().height)}px)`));
const llamadas = (pg, nombre) => pg.evaluate(n => window.__llamadas.filter(x => x.name === n), nombre);

// ---------- 390 px: el recorrido completo ----------
{
  const { ctx, pg } = await nuevaPagina(390);
  await pg.goto(URL_PORTAL, { waitUntil: 'networkidle' });
  await pg.waitForSelector('#famFichaInicio');
  const tarjeta = (await pg.textContent('#famFichaInicio')).replace(/\s+/g, ' ');
  revisa('[inicio] aviso por hijo: Mateo con 5', /Te faltan 5 datos de Mateo/.test(tarjeta), tarjeta);
  revisa('[inicio] aviso por hijo: Ana con 1', /Te falta 1 dato de Ana/.test(tarjeta), tarjeta);
  revisa('[inicio] Leo ya completa no sale', !/Leo/.test(tarjeta));
  revisa('[inicio] el aviso no muestra datos de salud', !/O\+|Lupita|Ninguna/.test(tarjeta));
  revisa('[inicio] la ficha va arriba, antes de las tarjetas de los hijos',
    await pg.$eval('#famBody', b => { const f = b.querySelector('#famFichaInicio'), h = b.querySelector('.fam-fichas'); return !!f && (!h || (f.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING)); }));
  await foto(pg, '01-inicio-390');

  await pg.click('[data-ficha-abrir="p1"]');
  await pg.waitForSelector('#famFicha [data-paso="privacidad"]');
  revisa('[privacidad] primero el aviso', /Antes de empezar/.test(await pg.textContent('#famFicha')));
  await foto(pg, '02-privacidad-390');
  await pg.click('[data-f="privacidad"]');
  await pg.waitForSelector('[data-paso="alergias"]');
  revisa('[orden] primero alergias: Dato 1 de 5', /Dato 1 de 5/.test(await pg.textContent('#famFicha')));
  revisa('[accesible] botones de al menos 44 px (alergias)', !(await tamanosChicos(pg)).length, (await tamanosChicos(pg)).join(', '));
  await foto(pg, '03-alergias-390');
  await pg.click('[data-f="sin-alergia"]');
  await pg.waitForSelector('[data-paso="sangre"]');
  revisa('[avance] Dato 2 de 5 en sangre', /Dato 2 de 5/.test(await pg.textContent('#famFicha')));
  revisa('[sangre] los 8 tipos y No sé', (await pg.$$('[data-f="sangre"]')).length === 8 && !!(await pg.$('[data-f="sangre-nose"]')));
  await foto(pg, '04-sangre-390');
  await pg.click('[data-f="sangre-nose"]');
  await pg.waitForSelector('[data-paso="emergencia"]');
  const sangre = (await llamadas(pg, 'v2_portal_ficha_guardar')).find(x => x.params.campo === 'sangre');
  revisa('[sangre] No sé se manda como noSabe, sin tipo', sangre?.params.valor?.noSabe === true && !sangre?.params.valor?.tipo, JSON.stringify(sangre?.params));
  revisa('[hermanos] ofrece el contacto de Ana', /Usar el mismo de Ana/.test(await pg.textContent('#famFicha')));
  await foto(pg, '05-emergencia-390');

  // Teléfonos frontera
  const antes = (await llamadas(pg, 'v2_portal_ficha_guardar')).length;
  await pg.fill('[name="nombre"]', 'Abuela Rosa');
  await pg.fill('[name="telefono"]', '477 123 456');
  await pg.click('[data-f="guardar"]');
  revisa('[teléfono] 9 dígitos: avisa y no manda', /Te falta 1 dígito: son 10/.test(await pg.textContent('.fam-ficha-error')) && (await llamadas(pg, 'v2_portal_ficha_guardar')).length === antes);
  await foto(pg, '06-telefono-9-390');
  await pg.fill('[name="telefono"]', '477 123 456 78');
  await pg.click('[data-f="guardar"]');
  revisa('[teléfono] 11 dígitos: avisa y no manda', /Sobra 1 dígito: son 10/.test(await pg.textContent('.fam-ficha-error')) && (await llamadas(pg, 'v2_portal_ficha_guardar')).length === antes);
  // Sin señal
  await pg.fill('[name="telefono"]', '+52 477 555 0101');
  await pg.evaluate(() => { window.__sinSenal = true; });
  await pg.click('[data-f="guardar"]');
  await pg.waitForSelector('.fam-ficha-error');
  revisa('[sin señal] dice que no se guardó', /Sin señal/.test(await pg.textContent('.fam-ficha-error')));
  revisa('[sin señal] lo escrito sigue en el campo', (await pg.inputValue('[name="telefono"]')) === '477 555 0101', await pg.inputValue('[name="telefono"]'));
  await foto(pg, '07-sin-senal-390');
  await pg.evaluate(() => { window.__sinSenal = false; });
  await pg.click('[data-f="guardar"]');
  await pg.waitForSelector('[data-paso="escuela"]');
  const tel = (await llamadas(pg, 'v2_portal_ficha_guardar')).filter(x => x.params.campo === 'emergencia').at(-1);
  revisa('[teléfono] +52 y espacios se manda a 10 dígitos', tel?.params.valor?.telefono === '4775550101', JSON.stringify(tel?.params));

  // Texto muy largo y salirse a la mitad
  await pg.fill('[name="texto"]', 'x'.repeat(400));
  revisa('[largo] la escuela no pasa de 160', (await pg.inputValue('[name="texto"]')).length === 160);
  await pg.fill('[name="texto"]', 'Instituto Ejemplo');
  await pg.click('[data-f="cerrar"]');
  await pg.waitForSelector('#famFicha', { state: 'detached' });
  await pg.waitForSelector('#famFichaInicio');
  revisa('[a medias] Inicio dice que va a la mitad', /Vas a la mitad/.test(await pg.textContent('#famFichaInicio')));
  await pg.click('[data-ficha-abrir="p1"]');
  await pg.waitForSelector('[data-paso="escuela"]');
  revisa('[salir] retoma donde se quedó (escuela)', true);
  revisa('[salir] lo que escribió sigue ahí', (await pg.inputValue('[name="texto"]')) === 'Instituto Ejemplo');
  await pg.click('[data-f="guardar"]');
  await pg.waitForSelector('[data-paso="direccion"]');
  revisa('[hermanos] ofrece la dirección de Ana', /La misma que Ana/.test(await pg.textContent('#famFicha')));
  await foto(pg, '08-direccion-390');

  // Doble toque
  const antesDir = (await llamadas(pg, 'v2_portal_ficha_guardar')).filter(x => x.params.campo === 'direccion').length;
  await pg.fill('[name="texto"]', 'Calle Uno 123, Centro');
  await pg.dblclick('[data-f="guardar"]');
  await pg.waitForSelector('[data-paso="resumen"]');
  revisa('[doble toque] se guarda una sola vez', (await llamadas(pg, 'v2_portal_ficha_guardar')).filter(x => x.params.campo === 'direccion').length === antesDir + 1);

  // Resumen
  const res = (await pg.textContent('#famFicha')).replace(/\s+/g, ' ');
  revisa('[resumen] trae nombre, fecha, escuela, contacto y salud',
    /Mateo Pérez Ruiz/.test(res) && /1 de mayo de 2016/.test(res) && /Instituto Ejemplo/.test(res) && /Abuela Rosa · 477 555 0101/.test(res) && /No tiene/.test(res) && /No lo sabemos/.test(res), res);
  revisa('[accesible] botones de al menos 44 px (resumen)', !(await tamanosChicos(pg)).length, (await tamanosChicos(pg)).join(', '));
  await foto(pg, '09-resumen-390');
  // Pedir corregir el nombre
  await pg.click('[data-f="corregir"][data-c="nombre"]');
  await pg.waitForSelector('[data-paso="corregir"]');
  await foto(pg, '10-corregir-390');
  await pg.fill('[name="nombre"]', 'Mateo José');
  await pg.click('[data-f="mandar"]');
  await pg.waitForSelector('[data-paso="resumen"] .fam-ficha-ok');
  const pedido = (await llamadas(pg, 'v2_portal_ficha_pedir_cambio')).at(-1);
  revisa('[corregir] se pide al club, no se cambia', pedido?.params.campo === 'nombre' && pedido.params.pedido.nombre === 'Mateo José'
    && !(await llamadas(pg, 'v2_portal_ficha_guardar')).some(x => x.params.campo === 'nombre'));
  revisa('[corregir] queda En revisión', /En revisión/.test(await pg.textContent('#famFicha')));
  await pg.click('[data-f="confirmar"]');
  await pg.waitForSelector('.fam-ficha-listo');
  revisa('[festejo] La ficha de Mateo está completa', /La ficha de Mateo está completa/.test(await pg.textContent('#famFicha')));
  revisa('[hermanos] sigue con Ana', /Seguir con Ana/.test(await pg.textContent('#famFicha')));
  await pg.waitForTimeout(900);
  await foto(pg, '11-completa-390');
  await pg.click('[data-f="otro"]');
  await pg.waitForSelector('[data-paso="alergias"]');
  revisa('[hermanos] Ana: sólo lo que le falta (Dato 1 de 1)', /Dato 1 de 1/.test(await pg.textContent('#famFicha')));
  await pg.click('[data-f="con-alergia"]');
  await pg.fill('[name="texto"]', 'Penicilina');
  await pg.click('[data-f="guardar"]');
  await pg.waitForSelector('[data-paso="resumen"]');
  await pg.click('[data-f="confirmar"]');
  await pg.waitForSelector('.fam-ficha-listo');
  await pg.click('[data-f="cerrar"]');
  await pg.waitForTimeout(400);
  revisa('[inicio] con todo completo ya no sale la tarjeta', !(await pg.$('#famFichaInicio')));

  // Cuenta › Trámites: la ficha siempre está
  await pg.goto(`${URL_PORTAL}?tab=cuenta`, { waitUntil: 'networkidle' });
  await pg.click('[data-cuenta="tramites"]');
  await pg.waitForSelector('#famFicha.fam-ficha-tramite');
  revisa('[cuenta] Trámites tiene la ficha para actualizar', /Ver y actualizar/.test(await pg.textContent('#famFicha')));
  await foto(pg, '12-tramites-390');
  await ctx.close();
}

// ---------- 320 px y computadora ----------
for (const [ancho, alto] of [[320, 640], [1280, 860]]) {
  const { ctx, pg } = await nuevaPagina(ancho, alto);
  await pg.goto(URL_PORTAL, { waitUntil: 'networkidle' });
  await pg.waitForSelector('#famFichaInicio');
  revisa(`[${ancho}px] sin desborde horizontal en Inicio`, await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await foto(pg, `20-inicio-${ancho}`);
  await pg.click('[data-ficha-abrir="p1"]');
  await pg.click('[data-f="privacidad"]');
  await pg.click('[data-f="sin-alergia"]');
  await pg.waitForSelector('[data-paso="sangre"]');
  const caben = await pg.$$eval('[data-f="sangre"]', bs => bs.every(b => { const r = b.getBoundingClientRect(); return r.right <= window.innerWidth && r.height >= 44 && r.width >= 44; }));
  revisa(`[${ancho}px] los tipos de sangre caben y miden 44 px`, caben);
  revisa(`[${ancho}px] botones de al menos 44 px`, !(await tamanosChicos(pg)).length, (await tamanosChicos(pg)).join(', '));
  revisa(`[${ancho}px] la ventana no desborda`, await pg.$eval('.fam-ficha-ventana', el => el.getBoundingClientRect().right <= window.innerWidth + 1));
  await foto(pg, `21-sangre-${ancho}`);
  await ctx.close();
}

await navegador.close(); server.close();
if (errores.length) fallas.push(...errores);
if (fallas.length) { console.error(`Ficha humo FALLA · ${fallas.length} de ${n}:\n - ${fallas.join('\n - ')}`); process.exit(1); }
console.log(`Ficha humo OK · ${n} revisiones: aviso por hijo, privacidad antes de guardar, una pregunta a la vez, No tiene / No sé, hermanos, teléfonos de 9-10-11 dígitos, textos largos, sin señal, doble toque, salirse a la mitad, corrección al club, festejo, 320/390/1280 px y 44 px`);
