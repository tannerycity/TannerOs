/* Visorías: la pantalla por momentos y el histórico (21/12/2026, h138).
 *
 * Presidencia: "siento que no está chido el UX UI de la pantalla" (mockup
 * aprobado) y "todos los jugadores que no se queden, los podamos ver en un
 * histórico". Lo que se protege, en el navegador:
 *   1. Previa: póster con la fecha, embudo, UNA acción (Compartir inscripción)
 *      con la liga de ESA visoría (?c=slug), Copiar liga y Código QR; la liga
 *      no se ve como texto; la alerta de los papás sin firmar filtra la lista.
 *   2. Día de visoría: "Abrir la puerta"; cada renglón con "Llegó" / "Evaluar";
 *      la alerta de "llegaron sin evaluar".
 *   3. Terminada: "N NUEVOS TANNERS", decidir los que faltan, la etiqueta de
 *      cada niño, e "Invitar" a los que no llegaron (con confirmar).
 *   4. Histórico: los que no se quedaron de todas las visorías, con filtros,
 *      buscador y WhatsApp con la liga de la visoría abierta.
 *   5. Sólo tres pestañas; el análisis plegado; nada se sale a 390px.
 *   Hermética: nada sale de 127.0.0.1.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
            '.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const hoy = new Intl.DateTimeFormat('en-CA', { timeZone:'America/Mexico_City' }).format(new Date());
const FECHA = { previa:'2099-01-10', dia:hoy, terminada:'2026-11-20' };
const ok = { status:'AUTORIZADO' };
const NINOS = [
  { id:'p1', photoPath:'v/p1.jpg', photoThumbPath:'v/p1-thumb.jpg', folio:'TC-1', firstName:'Aarón', lastName:'Collazo', birthDate:'2014-11-14', position:'Medio', signed:true, access:ok, arrivedAt:null, evaluations:0 },
  { id:'p2', folio:'TC-2', firstName:'Iker', lastName:'Soto', birthDate:'2015-02-01', signed:true, access:ok, arrivedAt:null, evaluations:0 },
  { id:'p3', folio:'TC-3', firstName:'Mateo', lastName:'Ruiz', birthDate:'2016-05-05', signed:false, access:{ status:'SIN_CONSENTIMIENTO' }, arrivedAt:null, evaluations:0 },
  { id:'p4', folio:'TC-4', firstName:'Leo', lastName:'Paz', birthDate:'2016-06-05', signed:true, access:ok, arrivedAt:null, evaluations:0 }
];
const conLlegadas = () => NINOS.map((x, i) => ({ ...x, arrivedAt: i < 2 ? '2026-11-20T22:00:00Z' : null, evaluations: i === 0 ? 2 : 0, verdict: i === 0 ? 'Invitar a prueba' : null }));
const CIERRE = [
  { id:'p1', firstName:'Aarón', lastName:'Collazo', arrivedAt:'2026-11-20T22:00:00Z', tanner:true, decision:null },
  { id:'p2', firstName:'Iker', lastName:'Soto', arrivedAt:'2026-11-20T22:00:00Z', tanner:false, decision:null },
  { id:'p3', firstName:'Mateo', lastName:'Ruiz', arrivedAt:null, tanner:false, decision:null },
  { id:'p4', firstName:'Leo', lastName:'Paz', arrivedAt:null, tanner:false, decision:{ k:'no_continua' } }
];
const HISTORICO = [
  { id:'h1', firstName:'Bruno', lastName:'Lara', birthDate:'2014-03-03', campaign:'Visoría noviembre', campaignSlug:'visoria-noviembre-2026', arrived:true, decision:'no_continua', guardian:'Rosa Lara', phone:'5512345678', score:3.1 },
  { id:'h2', firstName:'Dante', lastName:'Gil', birthDate:'2015-04-04', campaign:'Visoría noviembre', campaignSlug:'visoria-noviembre-2026', arrived:false, decision:'proxima', guardian:'Ana Gil', phone:'5587654321' },
  { id:'h3', firstName:'Emilio', lastName:'Vega', birthDate:'2016-05-05', campaign:'Visoría agosto', campaignSlug:'visoria-agosto-2026', arrived:true, decision:null, guardian:'Luis Vega', phone:'' }
];

const CLIENTE = modo => `
  const MODO=${JSON.stringify(modo)};
  window.__rpc=[];
  export function createClient(){return{
    auth:{getSession:async()=>({data:{session:{user:{id:'u1'},access_token:'x'}}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    storage:{from:()=>({createSignedUrls:async()=>({data:[],error:null})})},
    rpc:async(n,p={})=>{
      window.__rpc.push({n,p:JSON.parse(JSON.stringify(p))});
      const ok=d=>({data:d,error:null});
      if(n==='v2_my_context')return ok([{user_id:'u1',organization_id:'o1',organization_name:'Tannery City FC',role:'Presidencia'}]);
      if(n==='v2_visoria_can_manage')return ok(true);
      if(n==='v2_visoria_campaigns')return ok([{slug:'visoria-enero-2027',title:'Visoría enero',open:MODO!=='terminada',startsOn:'2099-01-10'},{slug:'visoria-noviembre-2026',title:'Visoría noviembre',open:false,startsOn:'2026-11-20'}]);
      if(n==='v2_visoria_board')return ok({campaign:{id:'c1',slug:'visoria-enero-2027',title:'Visoría enero',datesLabel:'9:00 a 11:00',location:'Tannery City Park',startsOn:${JSON.stringify(FECHA)}[MODO],capacity:30,open:MODO!=='terminada',signingOpen:true},
        canSeeContact:true,canWrite:true,canHealth:false,canAdmin:true,waitlist:[],items:MODO==='previa'?${JSON.stringify(NINOS)}:${JSON.stringify(conLlegadas())}});
      if(n==='v2_visoria_cierre')return ok({campaign:{slug:p.slug,title:'Visoría enero',open:false},canDecide:true,items:${JSON.stringify(CIERRE)}});
      if(n==='v2_visoria_historico')return ok(${JSON.stringify(HISTORICO)});
      if(n==='v2_visoria_setup')return ok({campaign:{location:'Tannery City Park',legal:{},insurance:'none'},missing:[],approvals:[{gate:'legal',current:true,approvedAt:'2026-11-02T20:59:00Z',note:'Aprobado'}],documents:[],audit:[],eventHash:'34cb98a27ac10e86ffff',canAdmin:true});
      if(n==='v2_visoria_arrival')return ok({arrivedAt:p.value?new Date().toISOString():null});
      return ok(null);}};}`;

const errores = []; let n = 0;
const revisa = (c, m) => { n++; if (!c) errores.push(m); };
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });
const CAPTURAS = process.env.CAPTURAS || '';

async function abre(modo) {
  const pg = await nav.newPage({ viewport:{ width:390, height:844 } });
  pg.on('pageerror', e => errores.push(`[${modo}] error de página: ${e.message}`));
  await pg.addInitScript(() => { try { localStorage.setItem('sb-pacnegivzgxpanphrnwp-auth-token', '{}'); } catch {} });
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:CLIENTE(modo) }));
  await pg.route(/\/v2\/photo-cache\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:'const px=c=>"data:image/svg+xml,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"><rect width="60" height="90" fill="${c}"/></svg>`);const de=r=>/thumb/.test(r)?px("teal"):px("navy");export async function getSignedPhotoUrls(s,b,r){return Object.fromEntries((r||[]).map(x=>[x,de(x)]));}export async function getSignedPhotoUrl(s,b,r){return de(r);}export async function getRawSignedPhotoUrl(s,b,r){return de(r);}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  await pg.goto(`${BASE}/v2/visorias/`);
  await pg.waitForSelector('#vsCampana .vs2-poster');
  await pg.waitForSelector('#vsLista .vs2-fila, #vsVacio:not(.hidden)');
  return pg;
}
const rpcs = pg => pg.evaluate(() => window.__rpc);
const sinDesborde = async (pg, m) => revisa(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${m}: se sale de la pantalla a 390px`);
const foto = async (pg, nombre) => { if (CAPTURAS) await pg.screenshot({ path:`${CAPTURAS}/${nombre}.png`, fullPage:true }); };

// 0. La foto en grande (h164): se abre desde la lista sin abrir la hoja del niño.
{
  const pg = await abre('previa');
  await pg.waitForSelector('#vsLista .vs2-ava img');
  await pg.waitForFunction(() => window.__fotosEnGrande);
  await pg.click('#vsLista .vs2-ava img');
  const llega = await pg.waitForFunction(() => /navy/.test(document.querySelector('#fotoGrande img')?.src || ''), null, { timeout:5000 }).then(() => true, () => false);
  revisa(llega && (await pg.textContent('#fotoGrande p')) === 'Aarón Collazo', 'foto: en la lista no se abre en grande con su nombre');
  await pg.keyboard.press('Escape');
  revisa(!(await pg.$('#fotoGrande')) && !(await pg.$('.vs-ev-cab')), 'foto: Escape no regresa a la lista tal cual');
  await pg.close();
}

// 1. Previa.
{
  const pg = await abre('previa');
  const cab = await pg.textContent('#vsCampana');
  revisa(cab.includes('INSCRIPCIONES ABIERTAS') && cab.includes('SÁB 10 ENE'), 'previa: el póster no dice inscripciones abiertas y la fecha');
  revisa(cab.includes('4 de 30 lugares'), 'previa: no dice cuántos lugares van');
  revisa(!cab.includes('app.tannerycity.com/visoria'), 'previa: la liga se ve como texto');
  const cta = await pg.$$('#vsCampana .vs2-cta');
  revisa(cta.length === 1 && (await cta[0].textContent()).includes('Compartir inscripción'), 'previa: no hay UNA acción principal "Compartir inscripción"');
  const wa = decodeURIComponent(await cta[0].getAttribute('href') || '');
  revisa(wa.includes('visoria?c=visoria-enero-2027'), 'previa: Compartir no trae la liga de esta visoría (?c=slug)');
  revisa(!!(await pg.$('#vsCampana [data-copia]')) && !!(await pg.$('#vsCampana [data-qr]')), 'previa: faltan Copiar liga o Código QR');
  revisa((await pg.textContent('.vs2-embudo')).includes('Firmaron'), 'previa: no hay embudo');
  revisa((await pg.textContent('.vs2-alerta')).includes('1 papá no ha firmado'), 'previa: no avisa del papá sin firmar');
  revisa((await pg.$$('.vs-pestanas [data-vista]')).length === 3, 'no son tres pestañas');
  revisa(!!(await pg.$('#vsMas details.vs2-analisis:not([open])')), 'el análisis no está plegado');
  revisa((await pg.$$eval('#vsLista .vs2-fila', f => f[0]?.textContent || '')).includes('Mateo'), 'previa: el que no ha firmado no va primero');
  await sinDesborde(pg, 'previa');
  await foto(pg, '1-previa');
  await pg.click('.vs2-alerta [data-filtro="sinfirma"]');
  revisa((await pg.$$('#vsLista .vs2-fila')).length === 1 && (await pg.inputValue('#vsVer')) === 'sinfirma', 'la alerta no filtra a los que no han firmado');
  await pg.selectOption('#vsVer', 'todos');
  revisa((await pg.$$('#vsLista .vs2-fila')).length === 4, 'el filtro Todos no regresa a los cuatro');
  await pg.click('#vsCampana [data-qr]');
  await pg.waitForSelector('#vsHoja #vsQrBaja[href^="data:image/png"]', { timeout:5000 }).catch(() => {});
  revisa(!!(await pg.$('#vsHoja #vsQrBaja[href^="data:image/png"]')), 'el código QR no se dibuja para descargar');
  revisa((await pg.textContent('#vsHoja')).includes('visoria?c=visoria-enero-2027'), 'el QR no es de la liga de esta visoría');
  await pg.close();
}

// 1b. Evento con todo aprobado (h138c): una tarjeta y el expediente plegado.
{
  const pg = await abre('previa');
  await pg.click('[data-vista="evento"]');
  await pg.waitForSelector('#vsEvento .vs2-listo', { timeout:5000 }).catch(() => {});
  revisa((await pg.textContent('#vsEvento')).includes('Lista para firmar'), 'evento aprobado: no dice "Lista para firmar"');
  revisa(!!(await pg.$('#vsEvento details.vs2-expediente:not([open])')) && !(await pg.isVisible('#vsEvento [data-retira]')), 'evento aprobado: el expediente no está plegado (se ve Retirar)');
  await pg.click('#vsEvento .vs2-expediente summary');
  revisa(await pg.isVisible('#vsEvento [data-retira]'), 'evento aprobado: al abrir el expediente no está todo');
  await sinDesborde(pg, 'evento aprobado');
  await pg.close();
}

// 2. Día de visoría.
{
  const pg = await abre('dia');
  const cab = await pg.textContent('#vsCampana');
  revisa(cab.includes('HOY · EN CURSO') && cab.includes('2 de 4 llegaron'), 'día: el póster no dice que es hoy y cuántos llegaron');
  revisa((await pg.textContent('#vsCampana .vs2-cta')).includes('Abrir la puerta'), 'día: la acción principal no es "Abrir la puerta"');
  revisa((await pg.textContent('.vs2-alerta')).includes('1 llegó y nadie lo ha evaluado'), 'día: no avisa del que llegó sin evaluar');
  revisa(!!(await pg.$('.vs2-fila[data-id="p2"] [data-evalua]')) && !!(await pg.$('.vs2-fila[data-id="p3"] [data-llego]')), 'día: los renglones no traen Evaluar / Llegó');
  await sinDesborde(pg, 'día');
  await foto(pg, '2-dia');
  await pg.click('.vs2-fila[data-id="p3"] [data-llego]');
  await pg.waitForFunction(() => window.__rpc.some(r => r.n === 'v2_visoria_arrival'));
  revisa((await rpcs(pg)).some(r => r.n === 'v2_visoria_arrival' && r.p.prospect_id === 'p3' && r.p.value === true), 'día: "Llegó" no marca la llegada');
  await pg.click('#vsCampana .vs2-cta');
  revisa(!(await pg.isHidden('#vsVista_acceso')), 'día: "Abrir la puerta" no abre la puerta');
  await pg.close();
}

// 3. Terminada + 4. Histórico.
{
  const pg = await abre('terminada');
  await pg.waitForFunction(() => document.querySelector('#vsCampana')?.textContent.includes('NUEVO TANNER'));
  const cab = await pg.textContent('#vsCampana');
  revisa(cab.includes('1 NUEVO TANNER'), 'terminada: el póster no cuenta los Tanners');
  revisa(cab.includes('Decidir al que falta'), 'terminada: la acción principal no dice cuántos faltan por decidir (los que llegaron)');
  revisa((await pg.textContent('.vs2-fila[data-id="p1"]')).includes('Tanner') && (await pg.textContent('.vs2-fila[data-id="p4"]')).includes('No sigue'), 'terminada: los renglones no traen su decisión');
  revisa((await pg.textContent('.vs2-alerta')).includes('1 no llegó'), 'terminada: no avisa del que no llegó');
  await sinDesborde(pg, 'terminada');
  await foto(pg, '3-terminada');
  await pg.click('.vs2-alerta [data-invita-faltantes]');
  const si = pg.getByRole('button', { name:'Sí, invitar' });
  await si.waitFor({ timeout:4000 }).catch(() => {});
  revisa(await si.count() === 1, 'Invitar no pide confirmar');
  await si.click();
  await pg.waitForFunction(() => window.__rpc.some(r => r.n === 'v2_visoria_decide'));
  const inv = (await rpcs(pg)).filter(r => r.n === 'v2_visoria_decide').map(r => `${r.p.prospect_id}:${r.p.decision}`);
  revisa(JSON.stringify(inv) === '["p3:proxima"]', `Invitar no mandó sólo al que faltó a la próxima (${inv})`);

  await pg.click('#vsMas [data-historico]');
  await pg.waitForSelector('#vsHoja #vsHiLista .vs2-fila');
  const h = await pg.textContent('#vsHoja');
  revisa(h.includes('3 niños de todas las visorías'), 'histórico: no abre con todas las visorías');
  revisa((await pg.$$('#vsHiLista .vs2-fila')).length === 3, 'histórico: no salen los tres');
  /* h138b: el WhatsApp al papá sale aunque no haya visoría abierta, sin liga. */
  const waSin = await pg.$$eval('#vsHiLista .vs2-wa', a => a.map(x => decodeURIComponent(x.href)));
  revisa(waSin.length === 2 && waSin[0].includes('Bruno') && waSin[0].includes('Visoría noviembre') && !waSin[0].includes('visoria?c='), `histórico sin visoría abierta: no deja escribirle al papá (${waSin.length})`);
  revisa((await pg.$$eval('#vsHiLista .vs2-fila', f => f.map(x => x.textContent).join('|'))).includes('Visoría agosto'), 'histórico: cada niño no dice a qué visoría fue');
  await pg.selectOption('#vsHiVisoria', 'visoria-agosto-2026');
  revisa((await pg.$$('#vsHiLista .vs2-fila')).length === 1 && (await pg.textContent('#vsHoja')).includes('1 niño de Visoría agosto'), 'histórico: escoger una visoría no filtra');
  await pg.selectOption('#vsHiVisoria', '');
  await pg.click('[data-hfiltro="no_continua"]');
  revisa((await pg.$$('#vsHiLista .vs2-fila')).length === 1 && (await pg.textContent('#vsHiLista')).includes('Bruno'), 'histórico: el filtro "No siguen" no filtra');
  await pg.click('[data-hfiltro="todos"]');
  await pg.fill('#vsHiBusca', 'emilio');
  revisa((await pg.$$('#vsHiLista .vs2-fila')).length === 1 && (await pg.textContent('#vsHiLista')).includes('Emilio'), 'histórico: el buscador no busca por nombre');
  await sinDesborde(pg, 'histórico');
  await pg.close();
}
// 4b. Histórico con una visoría abierta: WhatsApp con su liga.
{
  const pg = await abre('previa');
  await pg.click('#vsMas [data-historico]');
  await pg.waitForSelector('#vsHoja #vsHiLista .vs2-fila');
  const wa = await pg.$$eval('#vsHiLista .vs2-wa', a => a.map(x => decodeURIComponent(x.href)));
  revisa(wa.length === 2, `histórico: el WhatsApp sale ${wa.length} veces (2 tienen teléfono)`);
  revisa(wa[0]?.startsWith('https://wa.me/525512345678') && wa[0].includes('visoria?c=visoria-enero-2027') && wa[0].includes('Bruno'), 'histórico: el WhatsApp no lleva el número, el nombre y la liga de la visoría abierta');
  await foto(pg, '4-historico');
  await pg.close();
}

await nav.close(); srv.close();
if (errores.length) { console.error(`Visorías rediseño FALLÓ (${errores.length} de ${n}):\n- ${errores.join('\n- ')}`); process.exit(1); }
console.log(`Visorías rediseño OK · ${n} revisiones: póster por momento, una acción principal, liga ?c en compartir y QR, alertas que filtran, Llegó/Evaluar, invitar a los que faltaron e histórico con filtros y WhatsApp`);
