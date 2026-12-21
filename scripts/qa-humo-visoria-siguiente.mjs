/* Visorías: la siguiente y "qué sigue" con cada niño (21/12/2026, h137).
 *
 * Presidencia: "en visorías sólo puedo hacer una... si pienso hacer otra,
 * cómo lo haría... y los niños que se registraron, cómo los mando a Fichajes
 * y luego a Tanners". Lo que se protege, en el navegador:
 *   1. Presidencia / Dirección deportiva ven "+ Nueva visoría" y
 *      "Terminar y decidir"; un visor no ve ninguno.
 *   2. La liga que se copia y comparte es la de ESA visoría (?c=<slug>).
 *   3. Nueva visoría: pide el día, manda la fecha y abre la nueva.
 *   4. Terminar y decidir: primero confirma terminar, luego abre la lista.
 *   5. Qué sigue: llegaron y no llegaron por separado; Fichar pide confirmar
 *      y dice que la cuota va aparte; Prueba pide fecha; tocar la decisión
 *      otra vez la deshace; "Invitar a la próxima" a todos los que faltaron.
 *   6. Un error del servidor se ve dentro de la hoja, no detrás.
 *   7. La liga pública sin ?c pide la visoría más reciente (slug vacío).
 *   Todo a 390px sin salirse de la pantalla. Hermética: nada sale de 127.0.0.1.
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

const NINOS = [
  { id:'p1', folio:'TC-1', firstName:'Aarón', lastName:'Collazo', birthDate:'2014-11-14', position:'Medio', arrivedAt:'2026-11-20T22:00:00Z', status:'new', tanner:false, decision:null, evaluations:2, score:7.5, verdict:'Invitar a prueba' },
  { id:'p2', folio:'TC-2', firstName:'Iker', lastName:'Soto', birthDate:'2015-02-01', arrivedAt:'2026-11-20T22:05:00Z', status:'new', tanner:false, decision:null, evaluations:0, score:null, verdict:null },
  { id:'p3', folio:'TC-3', firstName:'Mateo', lastName:'Ruiz', birthDate:'2016-05-05', arrivedAt:null, status:'new', tanner:false, decision:null, evaluations:0 },
  { id:'p4', folio:'TC-4', firstName:'Leo', lastName:'Paz', birthDate:'2016-06-05', arrivedAt:null, status:'new', tanner:false, decision:null, evaluations:0 }
];
const CLIENTE = (modo) => `
  const MODO=${JSON.stringify(modo)};
  window.__rpc=[];
  let abierta = MODO!=='terminada';
  const ninos=${JSON.stringify(NINOS)};
  export function createClient(){return{
    auth:{getSession:async()=>({data:{session:{user:{id:'u1'},access_token:'x'}}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    storage:{from:()=>({createSignedUrls:async()=>({data:[],error:null})})},
    rpc:async(n,p={})=>{
      window.__rpc.push({n,p:JSON.parse(JSON.stringify(p))});
      const ok=d=>({data:d,error:null});
      if(n==='v2_my_context')return ok([{user_id:'u1',organization_id:'o1',organization_name:'Tannery City FC',role:'Presidencia'}]);
      if(n==='v2_visoria_can_manage')return ok(MODO!=='visor');
      if(n==='v2_visoria_campaigns')return ok([{slug:'visoria-noviembre-2026',title:'Visoría Tannery City',open:abierta,registered:4}]);
      if(n==='v2_visoria_board')return ok({campaign:{id:'c1',slug:p.slug||'visoria-noviembre-2026',title:p.slug&&p.slug!=='visoria-noviembre-2026'?'Visoría enero':'Visoría Tannery City',datesLabel:'Viernes 20 de noviembre',location:'Tannery City Park',startsOn:'2026-11-20',capacity:30,open:p.slug==='visoria-2027-01-10'?true:abierta,signingOpen:true},
        canSeeContact:MODO!=='visor',canWrite:true,canHealth:false,canAdmin:MODO!=='visor',waitlist:[],items:[]});
      if(n==='v2_visoria_close'){abierta=p.open;return ok({open:p.open,registered:4});}
      if(n==='v2_visoria_create')return ok({id:'c2',slug:'visoria-2027-01-10'});
      if(n==='v2_visoria_cierre')return ok({campaign:{id:'c1',slug:p.slug,title:'Visoría Tannery City',open:abierta},canDecide:MODO!=='visor',items:ninos});
      if(n==='v2_visoria_decide'){
        if(p.prospect_id==='p2'&&p.decision==='fichar')return {data:null,error:{message:'Guardian contact required'}};
        return ok({decision:p.decision,status:'x',playerId:p.decision==='fichar'?'pl1':null});}
      return ok(null);}};}`;

const errores = []; let n = 0;
const revisa = (c, m) => { n++; if (!c) errores.push(m); };
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });

async function abre(modo, ruta = '/v2/visorias/') {
  const pg = await nav.newPage({ viewport:{ width:390, height:844 } });
  pg.on('pageerror', e => errores.push(`[${modo}] error de página: ${e.message}`));
  await pg.addInitScript(() => { try { localStorage.setItem('sb-pacnegivzgxpanphrnwp-auth-token', '{}'); } catch {} });
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.route(/\/v2\/supabase-client\.js(\?.*)?$/, r => r.fulfill({ status:200, contentType:'text/javascript', body:CLIENTE(modo) }));
  await pg.goto(BASE + ruta);
  return pg;
}
const rpcs = pg => pg.evaluate(() => window.__rpc);
const sinDesborde = async (pg, m) => revisa(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${m}: se sale de la pantalla a 390px`);

// 1-4. Presidencia con la visoría abierta.
{
  const pg = await abre('abierta');
  await pg.waitForSelector('#vsCampana .vs-mando');
  const cab = await pg.textContent('#vsCampana');
  revisa(cab.includes('+ Nueva visoría'), 'Presidencia no ve "+ Nueva visoría"');
  revisa(cab.includes('Terminar y decidir'), 'con la visoría abierta no aparece "Terminar y decidir"');
  revisa(cab.includes('visoria?c=visoria-noviembre-2026'), 'la liga no es la de esta visoría (?c=slug)');
  const wa = await pg.getAttribute('#vsCampana a[href*="wa.me"]', 'href');
  revisa(decodeURIComponent(wa).includes('visoria?c=visoria-noviembre-2026'), 'el texto para WhatsApp no trae la liga de esta visoría');
  await sinDesborde(pg, 'cabecera');

  await pg.click('[data-nueva-visoria]');
  await pg.waitForSelector('#vsHoja #vsNvDia');
  await sinDesborde(pg, 'hoja nueva visoría');
  await pg.click('[data-nv-guarda]');
  revisa(!(await pg.isHidden('#vsHoja .vs-hoja-msg')) && /día/.test(await pg.textContent('#vsHoja .vs-hoja-msg')), 'sin día no avisa dentro de la hoja');
  revisa(!(await rpcs(pg)).some(r => r.n === 'v2_visoria_create'), 'creó la visoría sin día');
  await pg.fill('#vsNvDia', '2027-01-10');
  await pg.click('[data-nv-guarda]');
  await pg.waitForFunction(() => document.querySelector('#vsCampana h1')?.textContent.includes('enero'));
  const c = (await rpcs(pg)).find(r => r.n === 'v2_visoria_create');
  revisa(c?.p.starts_on === '2027-01-10' && c?.p.capacity === 30, 'no mandó el día y el cupo');
  revisa((await pg.textContent('#vsMensaje')).includes('visoria?c=visoria-2027-01-10'), 'al crear no dice la liga nueva');
  await pg.close();
}
{
  const pg = await abre('abierta');
  await pg.waitForSelector('[data-decide-abre][data-terminar]');
  await pg.click('[data-decide-abre][data-terminar]');
  await pg.waitForSelector('.tos-dialog, [role="alertdialog"], dialog', { timeout:4000 }).catch(() => null);
  const btn = pg.getByRole('button', { name:'Sí, terminar' });
  revisa(await btn.count() === 1, '"Terminar y decidir" no pide confirmar antes de terminar');
  await btn.click();
  await pg.waitForSelector('#vsHoja .vs-dc');
  const r = await rpcs(pg), i = r.findIndex(x => x.n === 'v2_visoria_close'), j = r.findIndex(x => x.n === 'v2_visoria_cierre');
  revisa(i >= 0 && r[i].p.open === false && j > i, 'no terminó la visoría antes de abrir la lista');
  await pg.close();
}

// 5-6. Visoría terminada: qué sigue con cada niño.
{
  const pg = await abre('terminada');
  await pg.waitForSelector('[data-decide-abre]');
  revisa(!(await pg.$('[data-decide-abre][data-terminar]')), 'una visoría terminada sigue ofreciendo "Terminar"');
  await pg.click('[data-decide-abre]');
  await pg.waitForSelector('#vsHoja .vs-dc');
  const h = await pg.textContent('#vsHoja');
  revisa(h.includes('Llegaron (2)') && h.includes('No llegaron (2)'), 'no separa los que llegaron de los que faltaron');
  revisa(h.includes('7.5/10'), 'no muestra la calificación de los visores');
  await sinDesborde(pg, 'hoja qué sigue');
  await pg.screenshot({ path: process.env.CAPTURA || '/dev/null' }).catch(() => {});

  const p1 = pg.locator('.vs-dc[data-id="p1"]');
  await p1.locator('[data-decide="fichar"]').click();
  revisa((await p1.textContent()).includes('Cobranza'), 'Fichar no avisa que la cuota va por separado');
  revisa(!(await rpcs(pg)).some(r => r.n === 'v2_visoria_decide'), 'Fichar se hizo sin confirmar');
  await p1.locator('[data-dc-ok="fichar"]').click();
  await pg.waitForFunction(() => document.querySelector('.vs-dc[data-id="p1"]')?.textContent.includes('Ya es Tanner'));
  revisa(!(await pg.$('.vs-dc[data-id="p1"] [data-decide]')), 'un Tanner sigue con botones para decidir');

  const p2 = pg.locator('.vs-dc[data-id="p2"]');
  await p2.locator('[data-decide="fichar"]').click();
  await p2.locator('[data-dc-ok="fichar"]').click();
  await pg.waitForFunction(() => !document.querySelector('#vsHoja .vs-hoja-msg')?.classList.contains('hidden'));
  revisa((await pg.textContent('#vsHoja .vs-hoja-msg')).includes('teléfono'), 'el error de fichar no se ve dentro de la hoja');

  await p2.locator('[data-decide="prueba"]').click();
  await p2.locator('[data-dc-fecha]').fill('2027-01-05');
  await p2.locator('[data-dc-ok="prueba"]').click();
  await pg.waitForFunction(() => document.querySelector('.vs-dc[data-id="p2"]')?.textContent.includes('Invitado a prueba'));
  revisa((await rpcs(pg)).some(r => r.n === 'v2_visoria_decide' && r.p.decision === 'prueba' && r.p.fecha_prueba === '2027-01-05'), 'Prueba no mandó la fecha');
  await pg.locator('.vs-dc[data-id="p2"] [data-decide="prueba"]').click();
  await pg.waitForFunction(() => !document.querySelector('.vs-dc[data-id="p2"]')?.textContent.includes('Invitado a prueba'));
  revisa((await rpcs(pg)).some(r => r.n === 'v2_visoria_decide' && r.p.decision === 'pendiente' && r.p.prospect_id === 'p2'), 'tocar la decisión otra vez no la deshace');

  await pg.click('[data-todos-proxima]');
  await pg.waitForFunction(() => document.querySelectorAll('.vs-dc em').length >= 3);
  const prox = (await rpcs(pg)).filter(r => r.n === 'v2_visoria_decide' && r.p.decision === 'proxima').map(r => r.p.prospect_id).sort();
  revisa(JSON.stringify(prox) === '["p3","p4"]', 'Invitar a la próxima no tomó a los que faltaron');
  revisa((await pg.textContent('.vs-dc-resumen')).includes('1 Tanners'), 'el resumen no cuenta al Tanner');
  await pg.close();
}

// 1. Un visor no decide ni crea.
{
  const pg = await abre('visor');
  await pg.waitForSelector('#vsCampana h1');
  revisa(!(await pg.$('[data-nueva-visoria]')) && !(await pg.$('[data-decide-abre]')), 'un visor ve botones para crear o decidir');
  await pg.close();
}

// 7. La liga pública sin ?c.
{
  const pg = await nav.newPage({ viewport:{ width:390, height:844 } });
  const pedidos = [];
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
    const u = r.request().url();
    if (/\/rest\/v1\/rpc\/v2_public_visoria$/.test(u)) { pedidos.push(JSON.parse(r.request().postData() || '{}'));
      return r.fulfill({ status:200, contentType:'application/json', body:JSON.stringify({ slug:'visoria-2027-01-10', title:'Visoría enero', datesLabel:'Sábado 10 de enero', capacity:30, spotsLeft:30, open:true, closed:false, signingOpen:false }) }); }
    if (/\/rest\/v1\/rpc\//.test(u)) return r.fulfill({ status:200, contentType:'application/json', body:'{}' });
    return r.abort();
  });
  await pg.goto(`${BASE}/visoria/`);
  await pg.waitForFunction(() => document.title.includes('enero'), null, { timeout:8000 }).catch(() => {});
  revisa(pedidos.length > 0 && !pedidos[0].slug, 'la liga corta no pide la visoría más reciente (slug vacío)');
  await pg.close();
}

await nav.close(); srv.close();
if (errores.length) { console.error(`Visoría siguiente FALLÓ (${errores.length} de ${n}):\n- ${errores.join('\n- ')}`); process.exit(1); }
console.log(`Visoría siguiente OK · ${n} revisiones: nueva visoría con su liga, terminar y decidir, fichar con la cuota aparte, prueba con fecha, deshacer, próxima a los que faltaron y lo que no ve un visor`);
