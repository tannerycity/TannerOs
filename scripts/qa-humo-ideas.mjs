/* BANCO DE IDEAS (22/10/2026) en Chromium.
 *
 * Presidencia: "un banco de ideas tipo Notion, estilo kanban, para darle
 * seguimiento a tareas". Se monta la pantalla real con un Supabase falso y se
 * revisa:
 *   1. Las cuatro columnas con su cuenta; la tarjeta dice área, fecha
 *      vencida, pendientes y quién la tiene.
 *   2. Agregar rápido en una columna crea la idea ahí.
 *   3. La hoja de la idea: cambiar de columna, agregar un pendiente y guardar.
 *   4. Arrastrar una tarjeta a En proceso la mueve.
 *   5. Archivar pide confirmación y se manda.
 *   6. En el celular (24/12/2026): una lista a la vez, botón + con un solo
 *      campo, "Me late" y pasar a la siguiente columna con Deshacer.
 *   7. Sin Marketing: sólo sus ideas, sin proponer ni votar.
 *   8. /marketing/: resumen con ideas, marcas y seguidores; si algo falla, lo
 *      demás se ve.
 */
import { chromium } from 'playwright-core';
import { hoyMexico } from '../v2/metricas/metricas.js';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/ideas/') p = '/v2/ideas/index.html'; if (p === '/marketing/') p = '/v2/marketing/index.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const DATOS = { me:'u-zul', isPresidency:false, people:[{ id:'u-zul', name:'Zul' }, { id:'u-mich', name:'Mich Enríquez' }], ideas:[
  { id:'i1', title:'Jerseys navideños', area:'Marketing', status:'idea', priority:'alta', position:0, ownerId:'u-mich', ownerName:'Mich Enríquez', dueDate:'2020-01-10',
    checklist:[{ text:'Diseño', done:true }, { text:'Precio', done:false }], createdBy:'u-zul', createdByName:'Zul' },
  { id:'i2', title:'Torneo relámpago', area:'Eventos', status:'todo', priority:'media', position:0, checklist:[], createdBy:'u-mich' }] };
const HOY = hoyMexico();
const SERIE = { cuentas:[{ fuente:'instagram', negocio:'club' },{ fuente:'instagram', negocio:'tcp' }], sincronizaciones:[], prospectos:[],
  filas:[['club',1004],['tcp',358]].flatMap(([negocio, valor]) => [{ fuente:'instagram', negocio, metrica:'seguidores', dia:new Date(Date.parse(HOY) - 40 * 864e5).toISOString().slice(0, 10), valor:valor - 12 }, { fuente:'instagram', negocio, metrica:'seguidores', dia:HOY, valor }]) };
const MARCAS = { sponsors:[{ id:'s1', name:'Don Trapo', stage:'active' }], agreements:[] };
const FAKE = ({ soloMias = false, falla = '' } = {}) => `
  window.__rpc=[];const D=${JSON.stringify({ ...DATOS, seesAll: !soloMias })};
  export function createClient(){return{auth:{getSession:async()=>({data:{session:{user:{id:'u-zul'}}}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    rpc:async(n,p={})=>{window.__rpc.push({n,p:JSON.parse(JSON.stringify(p))});const ok=d=>({data:d,error:null});if(n==='${falla}')return{data:null,error:{message:'boom'}};
      if(n==='v2_my_navigation')return ok(${JSON.stringify(soloMias ? ['inicio'] : ['inicio','patrocinadores','metricas'])}.map(c=>({module_code:c,enabled:true,can_read:true,can_write:true})));
      if(n==='v2_bi_serie')return ok(${JSON.stringify(SERIE)});if(n==='v2_sponsor_admin')return ok(${JSON.stringify(MARCAS)});
      if(n==='v2_vote_idea')return ok({votes:p.voted?1:0,voted:p.voted});
      if(n==='v2_my_context')return ok([{organization_id:'o1',organization_name:'Tannery City FC',role:'Operaciones',display_name:'Zul'}]);
      if(n==='v2_ideas')return ok(D);
      if(n==='v2_save_idea'){const i=p.idea;return ok({...i,id:i.id||'nueva-'+window.__rpc.length,createdBy:'u-zul',position:-1,checklist:i.checklist||[]});}
      if(n==='v2_move_idea'){const i=D.ideas.find(x=>x.id===p.idea_id);return ok({...i,status:p.status,position:p.pos});}
      if(n==='v2_archive_idea'){const i=D.ideas.find(x=>x.id===p.idea_id);return ok({...i,status:'archived'});}
      return ok(null);}}}`;
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });
let fallos = 0, corridas = 0;
const revisa = (n, ok, d) => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d ? `\n   ${d}` : ''}`); } };
async function abre(ancho, { ruta = '/ideas/', espera = '.id-col', marco = false, ...op } = {}) {
  const pg = await nav.newPage({ viewport:{ width:ancho, height:ancho < 500 ? 844 : 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127)/, r => r.abort());
  await pg.route('**/v2/supabase-client.js', r => r.fulfill({ contentType:'text/javascript', body:FAKE(op) }));
  if (!marco) await pg.route('**/v2/branding-auto.js', r => r.fulfill({ contentType:'text/javascript', body:'' }));
  await pg.goto(`${BASE}${ruta}`, { waitUntil:'networkidle' });
  await pg.waitForSelector(espera, { state:'attached', timeout:8000 });
  return { pg, errs };
}
const llamadas = (pg, n) => pg.evaluate(x => window.__rpc.filter(r => r.n === x).map(r => r.p), n);

{
  const { pg, errs } = await abre(1280);
  const cols = await pg.$$eval('.id-col', cs => cs.map(c => c.querySelector('h2').textContent + c.querySelector('header>span').textContent));
  revisa('1. cuatro columnas con su cuenta', JSON.stringify(cols) === '["Ideas1","Por hacer1","En proceso0","Hecho0"]', JSON.stringify(cols));
  const carta = (await pg.textContent('.id-carta[data-id="i1"]')).replace(/\s+/g, ' ');
  revisa('1. la tarjeta dice área, vencida, pendientes y quién', /Marketing/.test(carta) && /Venció/.test(carta) && /1\/2/.test(carta) && /ME/.test(carta), carta);
  await pg.fill('[data-rapida="todo"] input', 'Pintar la banca');
  await pg.press('[data-rapida="todo"] input', 'Enter');
  await pg.waitForTimeout(200);
  const r = (await llamadas(pg, 'v2_save_idea'))[0];
  revisa('2. agregar rápido crea la idea en su columna', r?.idea?.title === 'Pintar la banca' && r?.idea?.status === 'todo', JSON.stringify(r));
  revisa('2. y aparece en Por hacer', /Pintar la banca/.test(await pg.textContent('.id-col[data-col="todo"]')));
  await pg.click('.id-carta[data-id="i1"]');
  await pg.waitForSelector('#idHoja:not(.hidden)');
  await pg.click('#idHoja [data-st="doing"]');
  await pg.fill('#hNuevoPend input', 'Mandar a Tremor'); await pg.press('#hNuevoPend input', 'Enter');
  await pg.fill('#hNotas', 'Lanzar en diciembre');
  await pg.click('[data-guardar]');
  await pg.waitForTimeout(200);
  const g = (await llamadas(pg, 'v2_save_idea'))[1]?.idea;
  revisa('3. la hoja guarda columna, pendientes y notas', g?.id === 'i1' && g?.status === 'doing' && g?.checklist?.length === 3 && g?.notes === 'Lanzar en diciembre' && g?.ownerId === 'u-mich', JSON.stringify(g));
  revisa('3. y la tarjeta pasa a En proceso', /Jerseys navideños/.test(await pg.textContent('.id-col[data-col="doing"]')));
  await pg.dragAndDrop('.id-carta[data-id="i2"]', '.id-col[data-col="done"]');
  await pg.waitForTimeout(250);
  const m = (await llamadas(pg, 'v2_move_idea'))[0];
  revisa('4. arrastrar a Hecho la mueve', m?.idea_id === 'i2' && m?.status === 'done', JSON.stringify(m));
  await pg.click('.id-carta[data-id="i1"]');
  await pg.click('[data-archivar]');
  await pg.waitForSelector('.tosdlg-ok', { timeout:3000 }); await pg.click('.tosdlg-ok');
  await pg.waitForTimeout(250);
  revisa('5. archivar se confirma y se manda', (await llamadas(pg, 'v2_archive_idea'))[0]?.idea_id === 'i1');
  revisa('5. y sale del tablero', (await pg.$('.id-carta[data-id="i1"]')) === null);
  revisa('sin errores de página', !errs.length, errs.join(' | '));
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/ideas-pc.png` });
  await pg.close();
}
{
  const { pg, errs } = await abre(390);
  revisa('6. en el celular la página no se sale', !(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  const vistas = () => pg.$$eval('.id-col', cs => cs.filter(c => c.getClientRects().length).map(c => c.dataset.col).join());
  revisa('6. se ve una sola lista', await vistas() === 'idea', await vistas());
  await pg.click('#idPestanas [data-vista="todo"]');
  revisa('6. y se cambia desde arriba', await vistas() === 'todo');
  await pg.click('#idPestanas [data-vista="idea"]');
  await pg.click('.id-carta[data-id="i1"] [data-voto]'); await pg.waitForTimeout(150);
  revisa('6. Me late vota sin abrir la hoja', (await llamadas(pg, 'v2_vote_idea'))[0]?.voted === true && /Me late · 1/.test(await pg.textContent('.id-carta[data-id="i1"]')) && await pg.isHidden('#idHoja'));
  await pg.click('.id-carta[data-id="i1"] [data-pasa]'); await pg.waitForTimeout(200);
  const pz = (await llamadas(pg, 'v2_move_idea'))[0];
  revisa('6. pasar a Por hacer queda hasta arriba', pz?.status === 'todo' && pz.pos === -1, JSON.stringify(pz));
  await pg.click('#idToast button'); await pg.waitForTimeout(200);
  const dz = (await llamadas(pg, 'v2_move_idea'))[1];
  revisa('6. Deshacer la regresa a su lugar', dz?.status === 'idea' && dz.pos === 0, JSON.stringify(dz));
  const chicos = await pg.$$eval('#idMas,#idFiltros,#idPestanas button,.id-col.vista .id-carta-acc button', bs => bs.filter(b => b.getBoundingClientRect().height < 44).map(b => b.id || b.textContent));
  revisa('6. todo se toca con el dedo (44 px)', !chicos.length, chicos.join());
  await pg.click('#idMas'); await pg.press('#hRapida', 'Enter');
  revisa('6. vacía no se guarda', /Escribe tu idea/.test(await pg.textContent('#hMsg')) && !(await llamadas(pg, 'v2_save_idea')).length);
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/ideas-rapida.png` });
  await pg.fill('#hRapida', 'Reto de dominadas\nhttps://ejemplo.mx/reel'); await pg.click('[data-guardar-rapida]'); await pg.waitForTimeout(200);
  const rz = (await llamadas(pg, 'v2_save_idea'))[0]?.idea;
  revisa('6. un campo: título y la liga a notas', rz?.title === 'Reto de dominadas' && rz.notes === 'https://ejemplo.mx/reel' && rz.status === 'idea', JSON.stringify(rz));
  revisa('6. y se ve en la lista', /Reto de dominadas/.test(await pg.textContent('.id-col.vista')) && await pg.isHidden('#idHoja'));
  if (process.env.SHOTS) { await pg.screenshot({ path:`${process.env.SHOTS}/ideas-cel.png` }); await pg.click('.id-carta[data-id="i1"]'); await pg.waitForTimeout(200); await pg.screenshot({ path:`${process.env.SHOTS}/ideas-hoja.png` }); }
  revisa('6. sin errores', !errs.length, errs.join(' | '));
  await pg.close();
}
{
  const { pg, errs } = await abre(390, { ruta:'/ideas/?nueva=1', falla:'v2_save_idea' });
  await pg.fill('#hRapida', 'No me pierdas'); await pg.click('[data-guardar-rapida]'); await pg.waitForTimeout(150);
  revisa('6. ?nueva=1 abre el campo y, si falla, no se pierde el texto', await pg.inputValue('#hRapida') === 'No me pierdas' && /sigue aquí/.test(await pg.textContent('#hMsg')));
  await pg.click('[data-detalles]');
  revisa('6. Agregar detalles se lleva lo escrito', await pg.inputValue('#hTitulo') === 'No me pierdas');
  revisa('6. sin errores (falla)', !errs.length, errs.join(' | ')); await pg.close();
}
{
  const { pg } = await abre(390, { soloMias:true, ruta:'/ideas/?mias=1&nueva=1' });
  revisa('7. sin Marketing: ni proponer ni votar', await pg.isHidden('#idMas') && await pg.isHidden('#idNueva') && await pg.isHidden('#idHoja') && !(await pg.$('[data-voto]')) && !(await pg.$('.id-rapida')));
  revisa('7. y abre donde está lo suyo', /Tus ideas/.test(await pg.textContent('.id-cab')) && await pg.isVisible('.id-carta[data-id="i2"]'));
  await pg.close();
}
for (const [ancho, op] of [[390, {}], [1280, {}], [390, { falla:'v2_sponsor_admin' }]]) {
  const { pg, errs } = await abre(ancho, { ruta:'/marketing/', espera:'#mkRedes .mk-redes', marco:true, ...op });
  const t = (await pg.textContent('.mk')).replace(/\s+/g, ' ');
  revisa(`8. resumen a ${ancho}: ideas por hacer y seguidores`, /Torneo relámpago/.test(t) && /1,004/.test(t) && /358/.test(t) && /\+12/.test(t), t);
  revisa(`8. marcas ${op.falla ? 'fallando: se dice y lo demás sigue' : 'por atender'}`, op.falla ? /No se pudo cargar/.test(t) : /Don Trapo/.test(t), t);
  revisa(`8. pestañas del área y sin salirse (${ancho})`, (await pg.$$eval('#tosSeccion a', a => a.map(x => x.textContent).join())) === 'Resumen,Ideas,Patrocinadores,Métricas' && !(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  revisa('8. sin errores', !errs.length, errs.join(' | '));
  if (process.env.SHOTS && !op.falla) await pg.screenshot({ path:`${process.env.SHOTS}/marketing-${ancho}.png` });
  await pg.close();
}
if (process.env.SHOTS) for (const ancho of [390, 1280]) { const { pg } = await abre(ancho, { marco:true }); await pg.waitForTimeout(1500); await pg.screenshot({ path:`${process.env.SHOTS}/ideas-marco-${ancho}.png` }); await pg.close(); }
await nav.close(); srv.close();
console.log(fallos ? `Ideas humo FAILED · ${fallos} de ${corridas}` : `Ideas humo OK · ${corridas} revisiones: columnas, agregar rápido, hoja, arrastrar, archivar, celular, permisos y resumen de Marketing`);
process.exit(fallos ? 1 : 0);
