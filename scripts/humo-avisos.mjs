// Avisar falta (h197, 28/12/2026). Lo corre qa-humo-familias.mjs al final; también solo:
// node scripts/humo-avisos.mjs
//   · Tano pregunta en Inicio por el entrenamiento de hoy; con varios hijos dice de quién.
//   · Menos de 2 horas antes: ya no se puede avisar desde la app.
//   · Enfermedad/lesión/escuela/familiar: justificada (no afecta la beca). Otro: falta.
//   · Sin señal no se pierde lo elegido; doble toque manda una vez.
//   · Cambiar el motivo y quitar el aviso. 320, 390 y 1280 px con botones de 44 px.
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
await new Promise(r => server.listen(4620, r));
const URL_PORTAL = 'http://127.0.0.1:4620/v2/familias/';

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
  const H = 36e5, ahora = Date.now();
  const enHoras = h => { const d = new Date(ahora + h*H); d.setMinutes(0,0,0); return d.toISOString(); };
  const hoy17 = (() => { const d = new Date(); d.setHours(Math.max(d.getHours()+4, 17),0,0,0); return d.toISOString(); })();
  const ses = (id, inicia, cat, puede=true) => ({ sessionId:id, inicia, termina:inicia, titulo:'Entrenamiento', categoria:cat, lugar:'Cancha 1',
    limite:new Date(new Date(inicia).getTime()-2*H).toISOString(), puedeAvisar:puede, aviso:null });
  const E = JSON.parse(sessionStorage.getItem('qa.entrenos') || 'null') || {
    p1:[ses('s1', hoy17, 'T10'), ses('s2', enHoras(50), 'T10')],
    p2:[ses('s3', enHoras(1), 'T6', false)],
    p3:[] };
  const guardaE = () => sessionStorage.setItem('qa.entrenos', JSON.stringify(E));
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
    if (name==='v2_portal_proximos_entrenamientos') return E[params.player_id] || [];
    if (name==='v2_portal_avisar_falta') {
      await espera(250);
      if (window.__sinSenal) throw new TypeError('Failed to fetch');
      const s = E[params.player_id].find(x => x.sessionId===params.session_id);
      if (!s.puedeAvisar) throw new Error('Ya pasó la hora para avisar (2 horas antes). Escríbele a su profe.');
      s.aviso = { id:'a-'+s.sessionId, motivo:params.motivo, nota:params.nota, justifica:params.motivo!=='otro' };
      guardaE(); return E[params.player_id];
    }
    if (name==='v2_portal_quitar_aviso') { E[params.player_id].find(x => x.sessionId===params.session_id).aviso = null; guardaE(); return E[params.player_id]; }
    if (name==='v2_portal_ficha') return { ...ficha(params.player_id), faltan:[] };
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
  const ctx = await navegador.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Mexico_City' });
  const pg = await ctx.newPage();
  // Reloj fijo: martes 29/12/2026, 10:00 am en León ("hoy" no depende de la hora en que corra).
  await pg.clock.setFixedTime(new Date('2026-12-29T10:00:00-06:00'));
  pg.on('pageerror', e => errores.push(`${ancho}px pageerror: ${e.message}`));
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errores.push(`${ancho}px console: ${m.text()}`); });
  await pg.route('**/v2/shell.js*', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: SHELL }));
  await pg.route(/supabase\.co|googleapis|gstatic/, r => r.abort());
  return { ctx, pg };
}
const foto = async (pg, nombre, el) => { if (SHOTS) await (el ? pg.locator(el).screenshot({ path: path.join(SHOTS, `${nombre}.png`) }) : pg.screenshot({ path: path.join(SHOTS, `${nombre}.png`) })); };
const chicos = (pg, sel) => pg.$$eval(`${sel} button`, bs => bs.filter(b => b.offsetParent && b.getBoundingClientRect().height < 44)
  .map(b => `${b.textContent.trim()} (${Math.round(b.getBoundingClientRect().height)}px)`));
const llamadas = (pg, nombre) => pg.evaluate(n => window.__llamadas.filter(x => x.name === n), nombre);

// ---------- 390 px: avisar, cambiar y quitar ----------
{
  const { ctx, pg } = await nuevaPagina(390);
  await pg.goto(URL_PORTAL, { waitUntil: 'networkidle' });
  await pg.waitForSelector('#famEntrenos');
  const t = (await pg.textContent('#famEntrenos')).replace(/\s+/g, ' ');
  revisa('[inicio] Tano pregunta si Mateo va hoy', /¿Mateo va hoy a entrenar\?/.test(t), t);
  revisa('[inicio] con varios hijos dice de quién es', /Mateo · T10/.test(t) && /Ana · T6/.test(t), t);
  revisa('[inicio] menos de 2 horas: ya no se puede avisar', /Escríbele a su profe/.test(t) && !(await pg.$('[data-aviso-abrir="p2"]')));
  revisa('[inicio] va antes que la ficha y las tarjetas', await pg.$eval('#famBody', b => { const e = b.querySelector('#famEntrenos'), h = b.querySelector('.fam-fichas'); return !!e && (!h || (e.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING)); }));
  revisa('[accesible] botones de 44 px en Inicio', !(await chicos(pg, '#famEntrenos')).length, (await chicos(pg, '#famEntrenos')).join(', '));
  await foto(pg, 'a1-inicio-390');
  await foto(pg, 'a1b-tarjeta-390', '#famEntrenos');

  await pg.click('[data-aviso-abrir="p1"][data-sesion="s1"]');
  await pg.waitForSelector('#famAviso [data-motivo]');
  revisa('[hoja] pregunta por qué no va', /¿Por qué no va Mateo\?/.test(await pg.textContent('#famAviso')));
  revisa('[hoja] sin motivo no se puede mandar', await pg.$eval('[data-a="avisar"]', b => b.disabled));
  revisa('[hoja] los 5 motivos', (await pg.$$('[data-motivo]')).length === 5);
  await pg.click('[data-motivo="enfermedad"]');
  revisa('[hoja] enfermedad: justificada, no afecta la beca', /no afecta su beca/.test(await pg.textContent('.fam-aviso-efecto')));
  await pg.fill('[name="nota"]', 'Tiene fiebre desde ayer');
  revisa('[hoja] nota máximo 200 letras', await pg.$eval('[name="nota"]', el => el.maxLength === 200));
  revisa('[accesible] botones de 44 px en la hoja', !(await chicos(pg, '#famAviso')).length, (await chicos(pg, '#famAviso')).join(', '));
  await foto(pg, 'a2-hoja-390');
  // sin señal: no se manda y deja reintentar
  await pg.evaluate(() => { window.__sinSenal = true; });
  await pg.click('[data-a="avisar"]');
  await pg.waitForSelector('#famAviso .fam-ficha-error');
  revisa('[sin señal] avisa que no se mandó', /no se mandó/.test(await pg.textContent('#famAviso .fam-ficha-error')));
  revisa('[sin señal] conserva motivo y nota', await pg.$eval('[data-motivo="enfermedad"]', b => b.getAttribute('aria-pressed') === 'true') && (await pg.inputValue('[name="nota"]')) === 'Tiene fiebre desde ayer');
  await pg.evaluate(() => { window.__sinSenal = false; window.__llamadas = []; });
  await pg.dblclick('[data-a="avisar"]');
  await pg.waitForSelector('#famAviso .fam-ficha-listo');
  const av = await llamadas(pg, 'v2_portal_avisar_falta');
  revisa('[doble toque] se manda una sola vez', av.length === 1, String(av.length));
  revisa('[aviso] manda motivo y nota', av[0]?.params.motivo === 'enfermedad' && av[0]?.params.nota === 'Tiene fiebre desde ayer' && av[0]?.params.session_id === 's1');
  revisa('[festejo] su profe ya lo sabe', /Su profe ya lo sabe/.test(await pg.textContent('#famAviso')));
  await foto(pg, 'a3-listo-390');
  await pg.click('#famAviso [data-a="cerrar"]');
  await pg.waitForTimeout(200);
  const t2 = (await pg.textContent('#famEntrenos')).replace(/\s+/g, ' ');
  revisa('[inicio] queda: falta justificada · Está enfermo', /Falta justificada/.test(t2) && /Está enfermo/.test(t2), t2);
  revisa('[inicio] la nota no se muestra en Inicio', !/fiebre/.test(t2));
  await foto(pg, 'a4-avisado-390', '#famEntrenos');

  // Cambiar a "Otro": falta normal
  await pg.click('[data-aviso-abrir="p1"][data-sesion="s1"]');
  await pg.click('[data-motivo="otro"]');
  revisa('[hoja] otro: cuenta como falta normal', /falta normal/.test(await pg.textContent('.fam-aviso-efecto')));
  await pg.click('[data-a="avisar"]');
  await pg.waitForSelector('#famAviso .fam-ficha-listo');
  await pg.click('#famAviso [data-a="cerrar"]');
  await pg.waitForTimeout(200);
  revisa('[inicio] otro: Falta avisada', /Falta avisada/.test(await pg.textContent('#famEntrenos')));
  // Quitar el aviso
  await pg.click('[data-aviso-abrir="p1"][data-sesion="s1"]');
  await pg.click('[data-a="quitar"]');
  await pg.waitForSelector('#famAviso .fam-ficha-listo');
  revisa('[quitar] Mateo sí va', /sí va/.test(await pg.textContent('#famAviso')));
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(200);
  revisa('[quitar] vuelve el botón Avisar falta', !!(await pg.$('button[data-aviso-abrir="p1"][data-sesion="s1"].fam-entreno-btn')));
  await ctx.close();
}

// ---------- 320 px y computadora ----------
for (const [ancho, alto] of [[320, 640], [1280, 860]]) {
  const { ctx, pg } = await nuevaPagina(ancho, alto);
  await pg.goto(URL_PORTAL, { waitUntil: 'networkidle' });
  await pg.waitForSelector('#famEntrenos');
  revisa(`[${ancho}px] sin desborde horizontal en Inicio`, await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  revisa(`[${ancho}px] el botón cabe`, await pg.$$eval('#famEntrenos button', bs => bs.every(b => b.getBoundingClientRect().right <= window.innerWidth + 1)));
  await foto(pg, `a5-tarjeta-${ancho}`, '#famEntrenos');
  await pg.click('[data-aviso-abrir="p1"][data-sesion="s1"]');
  await pg.click('[data-motivo="escuela"]');
  await pg.waitForTimeout(400); // la ventana entra con animación
  revisa(`[${ancho}px] la hoja no desborda`, await pg.$eval('.fam-aviso', el => el.getBoundingClientRect().right <= window.innerWidth + 1));
  revisa(`[${ancho}px] botones de 44 px en la hoja`, !(await chicos(pg, '#famAviso')).length, (await chicos(pg, '#famAviso')).join(', '));
  await foto(pg, `a6-hoja-${ancho}`);
  await ctx.close();
}

await navegador.close(); server.close();
if (errores.length) fallas.push(...errores);
if (fallas.length) { console.error(`Avisar falta humo FALLA · ${fallas.length} de ${n}:\n - ${fallas.join('\n - ')}`); process.exit(1); }
console.log(`Avisar falta humo OK · ${n} revisiones: Tano pregunta, 2 horas antes, motivos y beca, sin señal, doble toque, cambiar y quitar, 320/390/1280 px y 44 px`);
