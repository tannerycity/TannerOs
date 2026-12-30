/* BANCO DE IDEAS (22/10/2026) en Chromium.
 *
 * Presidencia: "un banco de ideas tipo Notion, estilo kanban, para darle
 * seguimiento a tareas". Se monta la pantalla real con un Supabase falso y se
 * revisa:
 *   1. Al abrir sale lo mío, con su fecha y "Ya la hice"; al terminar, ¡Gooool!
 *      y Deshacer la deja como estaba.
 *   2. Ideas: sin dueño, en marcha y hechas; buscar, votar y tomarla; filtros
 *      en cards por área y por persona, con su conteo.
 *   3. Pasársela a alguien: equipo del club, todo el staff, fecha y aviso.
 *   4. Idea nueva: un campo, con foto y link; si la foto falla, la idea queda.
 *   5. La hoja: guardar, foto (agregar, cambiar, quitar) y archivar.
 *   6. Celular: 44 px, sin salirse; un club que no es Tannery no ve a Tano.
 *   7. Sin Marketing: sólo sus ideas, sin proponer ni votar.
 *   8. /marketing/ (Cómo vamos): la noticia de la semana con su gráfica, lo que
 *      me toca, prospectos, seguidores, Google, ideas y marcas; si algo falla o
 *      no hay permiso de Métricas, lo demás se ve.
 *   9. /marketing/crecer/: a quién escribirle hoy, en orden y con el WhatsApp hecho;
 *      sólo cuenta si se dice que se envió; el encargado se puede cambiar.
 */
import { chromium } from 'playwright-core';
import { hoyMexico } from '../v2/metricas/metricas.js';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/ideas/') p = '/v2/ideas/index.html'; if (p === '/marketing/crecer/') p = '/v2/marketing/crecer/index.html'; if (p === '/marketing/') p = '/v2/marketing/index.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const R = n => `organizations/o1/ideas/${n}/foto-1766600000000`;
const DATOS = { me:'u-zul', isPresidency:false, people:[{ id:'u-ana', name:'Ana Ruiz', role:'Marketing', team:true }, { id:'u-mich', name:'mich_enriquez', role:'Presidencia', team:true }, { id:'u-pepe', name:'Pepe Profe', role:'Formadores' }, { id:'u-zul', name:'Zul', role:'Presidencia', team:true }], ideas:[
  { id:'i1', title:'Jerseys navideños', area:'Tienda', status:'doing', priority:'alta', position:0, ownerId:'u-zul', ownerName:'Zul', dueDate:'2020-01-10',
    checklist:[{ text:'Diseño', done:true }, { text:'Precio', done:false }], createdBy:'u-mich', createdByName:'Mich' },
  { id:'i2', title:'Torneo relámpago', area:'Eventos', status:'todo', priority:'media', position:0, checklist:[], createdBy:'u-mich', notes:'Como este https://www.instagram.com/reel/x', votes:2 },
  { id:'i3', title:'Foto de Tanner con papá', area:'Redes', status:'idea', priority:'media', position:1, checklist:[], photoPath:R('i3')+'.webp', photoThumbPath:R('i3')+'-thumb.webp', votes:1, voted:true },
  { id:'i4', title:'Botellas para hacer boliche', area:'Patrocinios', status:'doing', priority:'media', position:0, checklist:[], ownerId:'u-mich', ownerName:'mich_enriquez', dueDate:'2099-01-30' }] };
const HOY = hoyMexico();
const hace = n => new Date(Date.parse(HOY) - n * 864e5).toISOString().slice(0, 10);
// 8 semanas de alcance, dos días de atraso como en la vida real; TCP casi sin alcance.
const ALC = [5200, 9100, 7300, 4100, 3500, 2900, 2300, 3654], CLICS = [41, 52, 48, 50, 60, 55, 73, 36];
const porSemana = (fuente, negocio, metrica, v) => v.flatMap((n, s) => Array.from({ length:7 }, (_, d) => ({ fuente, negocio, metrica, dia:hace(2 + (7 - s) * 7 + d), valor:Math.floor(n / 7) + (d === 0 ? n % 7 : 0) })));
const SERIE = { cuentas:[{ fuente:'instagram', negocio:'club' },{ fuente:'instagram', negocio:'tcp' },{ fuente:'facebook', negocio:'club' }], sincronizaciones:[],
  prospectos:[{ dia:hace(3), n:4 }, { dia:hace(40), n:13 }], inscripciones:[{ dia:hace(35), n:4 }],
  filas:[...porSemana('instagram', 'club', 'alcance', ALC), ...porSemana('instagram', 'tcp', 'alcance', [100, 90, 80, 60, 40, 30, 13, 7]), ...porSemana('search_console', 'club', 'clics', CLICS),
    ...Array.from({ length:52 }, (_, n) => 51 - n).flatMap(n => [{ fuente:'instagram', negocio:'club', metrica:'seguidores', dia:hace(n), valor:1004 - Math.round(n / 4) }, { fuente:'facebook', negocio:'club', metrica:'seguidores', dia:hace(n), valor:484 - Math.round(n / 3) }, { fuente:'instagram', negocio:'tcp', metrica:'seguidores', dia:hace(n), valor:358 }])] };
const MARCAS = { sponsors:[{ id:'s1', name:'Don Trapo', stage:'active' }], agreements:[] };
const HACE = n => new Date(Date.now() - n * 864e5).toISOString();
const reg = (id, name, dias, o = {}) => ({ id, name, firstName:name.split(' ')[0], guardian:'LAURA Ríos', phone:`47710000${id.slice(1).padStart(2, '0')}`, purpose:'Clase muestra', category:'T10', status:'new', createdAt:HACE(dias), step:1, ...o });
const CRECER = { me:'u-zul', canAssign:true, owner:{ id:'u-zul', name:'Zul' }, people:[{ id:'u-ana', name:'Ana Ruiz' }, { id:'u-zul', name:'Zul' }], sentToday:0,
  registros:[reg('r1', 'Mateo Prueba', 1), reg('r2', 'Sofía Prueba', 40, { phone:'4771112233' }), reg('r3', 'Leo Prueba', 40, { phone:'+52 477 111 2233' }), ...Array.from({ length:9 }, (_, n) => reg(`r${n + 10}`, `Niño${n} Prueba`, 60))],
  tanners:[{ id:'t1', name:'Iker Prueba', firstName:'Iker', category:'T6', guardian:{ name:'Carmen Paz', phone:'4772223344' }, reason:'faltas', missed:2, attended:3, of:5, coaches:['Pepe Profe'], coachTurn:false },
    { id:'t2', name:'Dana Prueba', firstName:'Dana', category:'T6', guardian:{ name:'Rosa Paz', phone:'4772223355' }, reason:'faltas', missed:2, attended:3, of:5, coaches:['Pepe Profe'], coachTurn:true }],
  recomendados:[{ referral_name:'Rosa Paz', source_channel:'Recomendación', status:'converted' }, { referral_name:'rosa paz', source_channel:'Recomendación', status:'new' }], quienes:[{ key:'rosa paz', phone:'4772223355', thankedAt:null }], resultado:{ written:6, back:4, byCoach:2 } };
const FAKE = ({ soloMias = false, falla = '', fallaFoto = false, nombre = 'Zul', rol = 'Operaciones', nav = null } = {}) => `
  window.__rpc=[];window.__st=[];const D=${JSON.stringify({ ...DATOS, seesAll: !soloMias, canWrite: !soloMias, ideas: soloMias ? DATOS.ideas.slice(0, 1) : DATOS.ideas })};const B=n=>D.ideas.find(x=>x.id===n)||{id:n,title:'x',status:'idea'};
  const st={upload:async(p)=>{window.__st.push('sube '+p);return ${fallaFoto}?{data:null,error:{message:'x'}}:{data:{path:p},error:null};},remove:async(p)=>{window.__st.push('borra '+p.join());return{data:[],error:null};},createSignedUrls:async(ps)=>({data:ps.map(p=>({path:p,signedUrl:'/icon-180.png?'+p})),error:null}),createSignedUrl:async(p)=>({data:{signedUrl:'/icon-180.png'},error:null})};
  const CR=${JSON.stringify(CRECER)};
  export function createClient(){return{storage:{from:()=>st},auth:{getSession:async()=>({data:{session:{user:{id:'u-zul'}}}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    rpc:async(n,p={})=>{window.__rpc.push({n,p:JSON.parse(JSON.stringify(p))});const ok=d=>({data:d,error:null});if(n==='${falla}')return{data:null,error:{message:'boom'}};
      if(n==='v2_crecer')return ok(CR);if(n==='v2_crecer_registro'){CR.registros=CR.registros.filter(r=>!p.prospect_ids.includes(r.id));CR.sentToday++;return ok(1);}
      if(n==='v2_crecer_tanner'){CR.tanners=CR.tanners.filter(r=>r.id!==p.player_id);CR.sentToday++;return ok(true);}if(n==='v2_crecer_encargado'){CR.owner=CR.people.find(x=>x.id===p.user_id);return ok(null);}
      if(n==='v2_my_navigation')return ok(${JSON.stringify(nav || (soloMias ? ['inicio'] : ['inicio','patrocinadores','metricas','ideas']))}.map(c=>({module_code:c,enabled:true,can_read:true,can_write:true})));
      if(n==='v2_bi_serie')return ok(${JSON.stringify(SERIE)});if(n==='v2_sponsor_admin')return ok(${JSON.stringify(MARCAS)});
      if(n==='v2_vote_idea')return ok({votes:p.voted?1:0,voted:p.voted});
      if(n==='v2_my_context')return ok([{organization_id:'o1',organization_name:'Tannery City FC',role:'${rol}',display_name:'${nombre}'}]);
      if(n==='v2_ideas')return ok(D);
      if(n==='v2_save_idea'){const i=p.idea;return ok({...i,id:i.id||'nueva-'+window.__rpc.length,createdBy:'u-zul',position:-1,checklist:i.checklist||[]});}
      if(n==='v2_move_idea')return ok({...B(p.idea_id),status:p.status});
      if(n==='v2_assign_idea')return ok({...B(p.idea_id),ownerId:p.owner_id,dueDate:p.due_date,status:'doing'});
      if(n==='v2_set_idea_photo')return ok({...B(p.idea_id),photoPath:p.photo_path,photoThumbPath:p.photo_thumb_path});
      if(n==='v2_archive_idea'){const i=B(p.idea_id);return ok({...i,status:'archived'});}
      return ok(null);}}}`;
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });
let fallos = 0, corridas = 0;
const revisa = (n, ok, d) => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d ? `\n   ${d}` : ''}`); } };
async function abre(ancho, { ruta = '/ideas/', espera = '.id-carta', marco = false, ...op } = {}) {
  const pg = await nav.newPage({ viewport:{ width:ancho, height:ancho < 500 ? 844 : 900 }, deviceScaleFactor:Number(process.env.ESCALA || 1) });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127)/, r => r.abort());
  await pg.route('**/v2/supabase-client.js', r => r.fulfill({ contentType:'text/javascript', body:FAKE(op) }));
  if (!marco) await pg.route('**/v2/branding-auto.js', r => r.fulfill({ contentType:'text/javascript', body:'' }));
  await pg.goto(`${BASE}${ruta}`, { waitUntil:'networkidle' });
  await pg.waitForSelector(espera, { state:'attached', timeout:8000 });
  return { pg, errs };
}
const llamadas = (pg, n) => pg.evaluate(x => window.__rpc.filter(r => r.n === x).map(r => r.p), n);

const visto = (pg, sel) => pg.$$eval(sel, l => l.map(c => c.dataset.id).join());
const toca = async (pg, sel) => { await pg.click(sel); await pg.waitForTimeout(150); };
const foto = async n => ({ name:n, mimeType:'image/png', buffer:PNG });
const chicos = pg => pg.$$eval('.id button,.id-hoja button,.id-hoja a,.id-hoja .id-b2,.id a.id-btn,.id-extra a', bs => bs.filter(b => { const r = b.getBoundingClientRect(); return !b.closest('#tosSeccion') && r.width && !b.closest('.topbar') && !b.classList.contains('id-abre') && (r.height < 44 || r.width < 44); }).map(b => b.className + b.textContent));
const seSale = pg => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
for (const ancho of [390, 1280]) {
  const { pg, errs } = await abre(ancho), T = `(${ancho})`;
  revisa(`1. abre en lo mío ${T}`, await pg.textContent('#idHola') === 'Zul, te toca 1' && await visto(pg, '.id-carta') === 'i1', await pg.textContent('#idHola'));
  const c1 = await pg.textContent('.id-carta');
  revisa('1. dice que ya se pasó y sus pasos', /Era para el 10 de enero/.test(c1) && /1 de 2 pasos/.test(c1) && /Tienda/.test(c1), c1);
  revisa(`1. sin salirse y se toca con el dedo ${T}`, !await seSale(pg) && !(await chicos(pg)).length, (await chicos(pg)).join('|'));
  await toca(pg, '[data-id="i1"] [data-hecha]');
  revisa('1. Ya la hice: se manda y ¡Gooool!', (await llamadas(pg, 'v2_move_idea'))[0]?.status === 'done' && await pg.isVisible('#idGol') && /Jerseys/.test(await pg.textContent('#idGol')) && /Le avisamos/.test(await pg.textContent('#idGol')));
  await toca(pg, '#idGolNo');
  const de = (await llamadas(pg, 'v2_save_idea'))[0]?.idea;
  revisa('1. Deshacer la deja como estaba', de?.status === 'doing' && de.ownerId === 'u-zul' && de.dueDate === '2020-01-10' && await visto(pg, '.id-carta') === 'i1', JSON.stringify(de));
  await toca(pg, '#idNav [data-vista="ideas"]');
  revisa('2. sin dueño: la elegida primero', await visto(pg, '.id-carta') === 'i2,i3', await visto(pg, '.id-carta'));
  revisa('2. con link, foto y votos', /Ver en Instagram/.test(await pg.textContent('[data-id="i2"]')) && await pg.isVisible('[data-id="i3"] .id-portada img') && await pg.getAttribute('[data-id="i3"] [data-voto]', 'aria-pressed') === 'true');
  revisa(`2. Ideas sin salirse y con el dedo ${T}`, !await seSale(pg) && !(await chicos(pg)).length, (await chicos(pg)).join('|'));
  await toca(pg, '[data-id="i2"] [data-voto]');
  revisa('2. Me late vota sin abrir la hoja', (await llamadas(pg, 'v2_vote_idea'))[0]?.voted === true && await pg.isHidden('#idHoja'));
  await toca(pg, '#idFiltros'); await pg.fill('#idBuscar', 'papa'); revisa('2. busca sin acentos', await visto(pg, '.id-carta') === 'i3'); await pg.fill('#idBuscar', '');
  const cards = s => pg.$$eval(s, l => l.map(b => b.innerText.replace(/\s+/g, ' ').trim()).join('|'));
  revisa('2. un área por card, con cuántas hay', await cards('#idAreas button') === 'Todas 2|Contenido y redes 1|Patrocinios 0|Tienda 0|Eventos 1', await cards('#idAreas button'));
  await toca(pg, '[data-area="Redes"]'); revisa('2. filtra por área y lo dice', await visto(pg, '.id-carta') === 'i3' && /1 idea · Contenido y redes/.test(await pg.textContent('#idCuenta')) && await pg.getAttribute('[data-area="Redes"]', 'aria-pressed') === 'true');
  revisa(`2. filtros sin salirse y con el dedo ${T}`, !await seSale(pg) && !(await chicos(pg)).length, (await chicos(pg)).join('|'));
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/ideas-filtros-${ancho}.png` });
  await toca(pg, '[data-area="Redes"]'); revisa('2. otro toque la quita', await visto(pg, '.id-carta') === 'i2,i3' && await pg.isHidden('#idCuenta'));
  await toca(pg, '[data-de="u-mich"]'); revisa('2. tocar a alguien enseña lo que tiene en marcha', await visto(pg, '.id-carta') === 'i4' && await pg.getAttribute('[data-lista="marcha"]', 'aria-pressed') === 'true' && /1 idea · Mich/.test(await pg.textContent('#idCuenta')));
  revisa('2. cada persona con las suyas', await cards('#idGente button') === 'Todos|Z Yo 1|A Ana 0|M Mich 1' || /Yo 1.*Ana 0.*Mich 1/.test(await cards('#idGente button')), await cards('#idGente button'));
  await toca(pg, '[data-area="Eventos"]'); revisa('2. área y persona juntas; sin nada lo dice', /Nada con ese filtro/.test(await pg.textContent('#idLista')));
  await toca(pg, '[data-limpia]'); revisa('2. Quitar filtros; En marcha trae también lo mío', await visto(pg, '.id-carta') === 'i1,i4', await visto(pg, '.id-carta')); await toca(pg, '[data-lista="libres"]');
  await toca(pg, '[data-lista="marcha"]'); revisa('2. en marcha dice quién y para cuándo', /Mich/.test(await pg.textContent('[data-id="i4"]')) && /30 de enero/.test(await pg.textContent('[data-id="i4"]')) && !(await pg.$('[data-id="i4"] [data-hecha]')));
  await toca(pg, '[data-lista="libres"]'); await toca(pg, '[data-id="i2"] [data-pasa]');
  revisa('3. salen las caras del equipo, yo primero', await pg.$$eval('.id-cara b', b => b.map(x => x.textContent).join()) === 'Yo,Ana,Mich');
  revisa(`3. la hoja se toca con el dedo ${T}`, !(await chicos(pg)).length, (await chicos(pg)).join('|'));
  await toca(pg, '[data-asignar]'); revisa('3. sin persona no se manda', /Elige quién/.test(await pg.textContent('#hMsg')) && !(await llamadas(pg, 'v2_assign_idea')).length);
  if (process.env.SHOTS) { await toca(pg, '[data-quien="u-ana"]'); await pg.click('[data-fecha]'); await pg.screenshot({ path:`${process.env.SHOTS}/asigna-${ancho}.png` }); }
  await toca(pg, '[data-todos]'); await toca(pg, '[data-quien="u-pepe"]'); await toca(pg, '[data-fecha]'); await toca(pg, '[data-asignar]');
  const as = (await llamadas(pg, 'v2_assign_idea'))[0];
  revisa('3. se le pasa a cualquiera del staff, con fecha', as?.owner_id === 'u-pepe' && /^\d{4}-\d\d-\d\d$/.test(as.due_date) && /le toca a Pepe/.test(await pg.textContent('#idToast')), JSON.stringify(as));
  await toca(pg, '#idToast button'); const du = (await llamadas(pg, 'v2_save_idea')).at(-1)?.idea; revisa('3. y se puede deshacer', du?.id === 'i2' && !du.ownerId && du.status === 'todo');
  await toca(pg, '[data-id="i3"] [data-mia]'); revisa('3. Yo la hago me trae elegido', await pg.getAttribute('[data-quien="u-zul"]', 'aria-pressed') === 'true');
  await pg.keyboard.press('Escape'); revisa('3. Escape cierra', await pg.isHidden('#idHoja'));
  // La hoja con foto
  await toca(pg, '[data-id="i3"] .id-abre');
  revisa('5. la hoja trae la foto, que abre en grande', await pg.getAttribute('#hFoto .id-foto', 'data-foto-grande') === R('i3') + '.webp');
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/hoja-${ancho}.png` });
  revisa('5. el área también son cards', await pg.getAttribute('[data-elige="Redes"]', 'aria-pressed') === 'true'); await toca(pg, '[data-elige="Marketing"]');
  await pg.fill('#hNotas', 'Con balón'); await pg.setInputFiles('#hFoto [data-foto]', await foto('n.png')); await pg.waitForTimeout(500);
  const f1 = (await llamadas(pg, 'v2_set_idea_photo'))[0], s1 = await pg.evaluate(() => window.__st);
  revisa('5. cambiar foto: sube, guarda y borra la anterior', /^organizations\/o1\/ideas\/i3\/foto-\d+\.\w+$/.test(f1?.photo_path || '') && s1.filter(x => /^sube/.test(x)).length === 2 && s1.at(-1).includes(R('i3') + '.webp'), JSON.stringify([f1, s1]));
  revisa('5. sin perder lo escrito', await pg.inputValue('#hNotas') === 'Con balón');
  await toca(pg, '[data-quita-foto]'); await pg.waitForSelector('.tosdlg-ok'); await pg.click('.tosdlg-ok'); await pg.waitForTimeout(250);
  revisa('5. quitar foto', (await llamadas(pg, 'v2_set_idea_photo'))[1]?.photo_path === null && /Agregar foto/.test(await pg.textContent('#hFoto')));
  await pg.fill('#hLink', 'javascript:alert(1)'); await toca(pg, '[data-guardar]'); revisa('5. un link raro no se guarda', /no se ve completo/.test(await pg.textContent('#hMsg')));
  await pg.fill('#hLink', 'tiktok.com/@x/1'); await pg.fill('#hNuevoPend input', 'Pedir permiso'); await pg.press('#hNuevoPend input', 'Enter'); await toca(pg, '[data-guardar]');
  const g = (await llamadas(pg, 'v2_save_idea')).at(-1)?.idea;
  revisa('5. guarda link, notas y pasos sin cambiarla de lugar', g?.linkUrl === 'https://tiktok.com/@x/1' && g.notes === 'Con balón' && g.area === 'Marketing' && g.checklist.length === 1 && g.status === 'idea', JSON.stringify(g));
  await toca(pg, '#idNav [data-vista="mias"]'); await toca(pg, '[data-id="i1"] .id-abre'); await toca(pg, '[data-archivar]'); await pg.waitForSelector('.tosdlg-ok'); await pg.click('.tosdlg-ok'); await pg.waitForTimeout(250);
  revisa('5. archivar confirma y sale; queda al día', (await llamadas(pg, 'v2_archive_idea'))[0]?.idea_id === 'i1' && await pg.textContent('#idHola') === 'Zul, vas al día' && await pg.isVisible('#idIr'));
  revisa(`sin errores ${T}`, !errs.length, errs.join(' | ')); await pg.close();
}
for (const fallaFoto of [false, true]) {
  const { pg, errs } = await abre(390, { ruta:'/ideas/?nueva=1', fallaFoto });
  await toca(pg, '[data-guardar-rapida]'); revisa('4. ?nueva=1 abre el campo; vacía no se guarda', /Escribe tu idea/.test(await pg.textContent('#hMsg')));
  await pg.fill('#hRapida', 'Reto de dominadas\nhttps://ejemplo.mx/reel'); await pg.setInputFiles('#idHoja [data-foto]', await foto('r.png')); await toca(pg, '[data-ver-link]');
  await pg.fill('#hRapida', 'Reto de dominadas');
  await toca(pg, '[data-guardar-rapida]'); revisa('4. sin área no se guarda y dice qué hacer', /Elige de qué área es/.test(await pg.textContent('#hMsg')) && !(await llamadas(pg, 'v2_save_idea')).length);
  await pg.fill('#hRapida', 'Reto de dominadas para un torneo\nhttps://ejemplo.mx/reel'); revisa('4. al escribir sugiere el área', await pg.getAttribute('[data-elige="Eventos"]', 'aria-pressed') === 'true');
  await toca(pg, fallaFoto ? '[data-elige="Otra"]' : '[data-elige="Marketing"]'); if (fallaFoto) await pg.fill('#hOtra', 'Porristas'); await pg.fill('#hRapida', 'Reto de dominadas\nhttps://ejemplo.mx/reel');
  revisa('4. se ve la foto elegida', await pg.isVisible('#hAdjunto img') && !(await chicos(pg)).length, (await chicos(pg)).join('|'));
  if (process.env.SHOTS && !fallaFoto) await pg.screenshot({ path:`${process.env.SHOTS}/nueva.png` });
  await toca(pg, '[data-guardar-rapida]'); await pg.waitForTimeout(500);
  const n = (await llamadas(pg, 'v2_save_idea'))[0]?.idea;
  revisa('4. título y link cada uno en su lugar', n?.title === 'Reto de dominadas' && n.linkUrl === 'https://ejemplo.mx/reel' && !n.notes && n.area === (fallaFoto ? 'Porristas' : 'Marketing'), JSON.stringify(n));
  revisa(`4. ${fallaFoto ? 'si la foto falla se dice y la idea queda' : 'y la foto se sube'}`, fallaFoto ? /la foto no subió/.test(await pg.textContent('#idToast')) && (await visto(pg, '.id-carta')).includes('nueva-') : (await llamadas(pg, 'v2_set_idea_photo')).length === 1);
  revisa('4. sin errores', !errs.length, errs.join(' | ')); await pg.close();
}
{
  const { pg } = await abre(390, { ruta:'/ideas/?nueva=1', falla:'v2_save_idea' });
  await pg.fill('#hRapida', 'No me pierdas'); await toca(pg, '[data-elige="Club"]'); await toca(pg, '[data-guardar-rapida]');
  revisa('4. si no se guarda, el texto sigue ahí', await pg.inputValue('#hRapida') === 'No me pierdas' && /sigue aquí/.test(await pg.textContent('#hMsg'))); await pg.close();
}
{
  const { pg } = await abre(390, { ruta:'/ideas/?idea=i4' }); revisa('6. la liga del aviso abre esa idea', await pg.inputValue('#hTitulo') === 'Botellas para hacer boliche');
  const arte = m => pg.evaluate(m => { window.__tosBranding = m; window.dispatchEvent(new CustomEvent('tanneros:branding')); return document.querySelector('#idHero [data-arte]').innerHTML; }, m);
  const otro = await arte({ name:'Halcones Demo', assets:{} }), nuestro = await arte({ name:'Tannery City FC', assets:{} });
  revisa('6. Tano sólo sale en Tannery', !/tano/.test(otro) && /tano/.test(nuestro), JSON.stringify([otro, nuestro])); await pg.close();
}
{
  const { pg } = await abre(390, { soloMias:true, ruta:'/ideas/?mias=1&nueva=1' });
  revisa('7. sin el módulo: sólo lo suyo, ni proponer ni votar', await pg.isHidden('#idNav') && await pg.isHidden('#idHoja') && !(await pg.$('[data-voto]')) && await visto(pg, '.id-carta') === 'i1');
  await toca(pg, '[data-hecha]'); revisa('7. pero sí la puede terminar', (await llamadas(pg, 'v2_move_idea')).length === 1); await pg.close();
}
// Un nombre largo o una cuenta compartida: el título nunca parte una palabra.
for (const [nombre, rol, espera] of [['Presidencia', 'Presidencia', 'Te toca 1'], ['Maximiliano Ruiz', 'Marketing', 'Maximiliano, te toca 1'], ['ana_lopez', 'Marketing', 'Ana, te toca 1']]) {
  const { pg } = await abre(360, { nombre, rol });
  const m = await pg.evaluate(() => { const h = document.querySelector('#idHola'), r = document.createRange(), t = h.firstChild; let i = 0; const partidas = []; for (const p of t.data.split(' ')) { r.setStart(t, i); r.setEnd(t, i + p.length); if (r.getClientRects().length > 1) partidas.push(p); i += p.length + 1; } return { t: t.data, partidas, sale: h.scrollWidth > h.clientWidth + 1 }; });
  revisa(`6. saludo de ${nombre}`, m.t === espera && !m.partidas.length && !m.sale, JSON.stringify(m)); await pg.close();
}
for (const [ancho, op] of [[390, {}], [1280, {}], [390, { falla:'v2_sponsor_admin' }], [360, { falla:'v2_bi_serie' }], [390, { nav:['inicio','patrocinadores','ideas'] }]]) {
  const redes = !op.nav && op.falla !== 'v2_bi_serie', { pg, errs } = await abre(ancho, { ruta:'/marketing/', espera:'#cvIdeas h2', marco:true, ...op }), T = `(${ancho}${op.falla || op.nav ? ', con hueco' : ''})`;
  const t = (await pg.textContent('.mk')).replace(/\s+/g, ' ');
  revisa(`8. saluda, dice qué me toca y cómo van las ideas ${T}`, /Buen[oa]s [a-zí]+, Zul/.test(t) && /Te toca 1 idea/.test(t) && /Jerseys/.test(t) && /2 ideas ya caminan/.test(t) && /Botellas/.test(t), t);
  revisa(`8. marcas ${op.falla === 'v2_sponsor_admin' ? 'fallando: se dice y lo demás sigue' : 'por atender'}`, op.falla === 'v2_sponsor_admin' ? /No se pudo cargar/.test(t) : /Don Trapo/.test(t), t);
  revisa(`8. sin salirse ${T}`, !(await seSale(pg)));
  const chico = await pg.$$eval('.mk a:not(.cv-pie a),.mk button', bs => bs.filter(b => { const r = b.getBoundingClientRect(); return !b.closest('#tosSeccion') && r.width && (r.height < 44 || (r.width < 24)); }).map(b => b.className + b.textContent)); revisa(`8. se toca con el dedo ${T}`, !chico.length, chico.join('|'));
  if (redes) {
    revisa('8. pestañas del área', (await pg.$$eval('#tosSeccion a', a => a.map(x => x.textContent).join())) === 'Cómo vamos,Crecer,Planificación anual,Beneficios,Ideas,Patrocinadores,Métricas');
    revisa('8. la noticia: Instagram subió 59%', /A Tannery lo vieron 59% más/.test(t) && await pg.textContent('#cvVistas .cv-lee strong') === '3,654' && (await pg.$$('#cvVistas .gr-col')).length === 8, t);
    revisa('8. prospectos y Google bajan, seguidores suben', /Llegan menos prospectos/.test(t) && /Te buscan menos en Google/.test(t) && /1,488/.test(t) && /▲ 16/.test(t) && /Igual que el/.test(t), t);
    await pg.focus('#cvVistas .gr-col:nth-child(2)'); revisa('8. tocar una columna dice su semana', await pg.textContent('#cvVistas .cv-lee strong') === '9,100' && /^Del /.test(await pg.textContent('#cvVistas .cv-lee span')));
    await pg.focus('.gr-linea'); await pg.keyboard.press('Home'); revisa('8. la línea también se lee con teclado', Number((await pg.textContent('.cv-seguidores strong')).replace(',', '')) < 1488);
    if (process.env.SHOTS && !op.falla) { await pg.evaluate(() => document.activeElement.blur()); const antes = pg.viewportSize(); await pg.setViewportSize({ width:ancho, height:ancho < 500 ? 2480 : 1560 }); await pg.evaluate(() => scrollTo(0, 0)); await pg.waitForTimeout(900); await pg.screenshot({ path:`${process.env.SHOTS}/marketing-${ancho}.png` }); await pg.setViewportSize(antes); }
    await toca(pg, '[data-n="tcp"]'); revisa('8. TCP con poquito: sin porcentajes', await pg.textContent('#cvTitulo') === 'Casi nadie vio a TCP esta semana' && !/%/.test(await pg.textContent('#cvVistas .cv-lee')));
  } else revisa(`8. sin redes no quedan gráficas vacías ${T}`, !(await pg.$('.gr-col')) && await pg.isHidden('#cvLlegaronC') && await pg.textContent('#cvTitulo') === 'Cómo vamos');
  revisa('8. sin errores', !errs.length, errs.join(' | ')); await pg.close();
}
for (const ancho of [390, 1280]) {
  const { pg, errs } = await abre(ancho, { ruta:'/marketing/crecer/', espera:'.cr-carta', marco:true });
  await pg.evaluate(() => { window.__wa = []; window.open = u => { window.__wa.push(u); return null; }; });
  const titulos = () => pg.$$eval('.cr-carta h2', h => h.map(x => x.textContent)), l = await titulos(), wa = async () => decodeURIComponent((await pg.evaluate(() => window.__wa)).at(-1) || '');
  if (process.env.SHOTS) { await pg.waitForTimeout(900); await pg.screenshot({ path:`${process.env.SHOTS}/crecer-${ancho}.png` }); }
  revisa('9. ocho al día: el más fresco, luego quien falta; hermanos en una', await pg.textContent('#crTitulo') === 'Hoy te tocan 8 mensajes' && l.length === 8 && l[0] === 'Mateo Prueba' && l[1] === 'Iker Prueba' && l[2] === 'Sofía Prueba y Leo Prueba', JSON.stringify(l));
  revisa('9. en las primeras 24 horas le toca al profe, no a Marketing', !l.includes('Dana Prueba'));
  revisa('9. sin salirse y botones de 44', !(await seSale(pg)) && !(await pg.$$eval('.cr button,.cr select,.cr summary', b => b.filter(x => x.getBoundingClientRect().height < 44).length)));
  await toca(pg, '[data-clave="r-r1"] [data-escribe]');
  revisa('9. abre WhatsApp a la mamá, con su nombre y el del niño', /^https:\/\/wa\.me\/524771000001\?text=Hola Laura, soy Zul, de Tannery City FC\..*Mateo/s.test(await wa()), await wa());
  revisa('9. abrir WhatsApp no cuenta como enviado', !(await llamadas(pg, 'v2_crecer_registro')).length && await pg.isVisible('[data-clave="r-r1"] [data-si]'));
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/crecer-pregunta-${ancho}.png` });
  await toca(pg, '[data-no]'); await toca(pg, '[data-clave="r-r2"] summary'); await pg.fill('[data-clave="r-r2"] textarea', 'Mi texto'); await toca(pg, '[data-clave="r-r2"] [data-escribe]'); revisa('9. manda lo que se cambió', /text=Mi texto$/.test(await wa()), await wa());
  await toca(pg, '[data-si]'); await pg.waitForTimeout(200);
  revisa('9. "Sí, lo envié" anota a los dos hermanos y baja la cuenta', JSON.stringify((await llamadas(pg, 'v2_crecer_registro'))[0]?.prospect_ids) === '["r2","r3"]' && await pg.textContent('#crTitulo') === 'Hoy te tocan 7 mensajes' && /1 enviado hoy/.test(await pg.textContent('#crAvance')), await pg.textContent('#crTitulo'));
  await toca(pg, '[data-vista="tanners"]'); revisa('9. las dos listas de faltas, con su profe', /Escríbeles tú.*Iker.*Primero le toca a su profe.*Dana/s.test(await pg.textContent('#crLista')));
  if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/crecer-faltan-${ancho}.png` });
  await toca(pg, '[data-clave="t-t1"] [data-escribe]'); revisa('9. a la familia no se le reclaman faltas', /Hola Carmen/.test(await wa()) && !/falta/i.test(await wa()), await wa());
  await toca(pg, '[data-si]'); await pg.waitForTimeout(200); revisa('9. queda anotado', (await llamadas(pg, 'v2_crecer_tanner'))[0]?.player_id === 't1');
  await toca(pg, '[data-vista="recomendaron"]'); await toca(pg, '[data-escribe]'); revisa('9. gracias con su liga', /ya son 2 familias/.test(await wa()) && /\/registro\/\?.*recomienda=Rosa/.test(await wa()), await wa());
  await pg.selectOption('#crQuien', 'u-ana'); await pg.waitForTimeout(200); revisa('9. el encargado se cambia y el título lo dice', (await llamadas(pg, 'v2_crecer_encargado')).length === 1 && /^A Ana le tocan/.test(await pg.textContent('#crTitulo')), await pg.textContent('#crTitulo'));
  revisa('9. sin errores', !errs.length, errs.join(' | ')); await pg.close();
}
{
  const { pg } = await abre(390, { ruta:'/marketing/', espera:'#cvMensajes:not([hidden])', marco:true }); revisa('9. Cómo vamos dice cuántos mensajes tocan', /Hoy te tocan 8 mensajes/.test(await pg.textContent('#cvMensajes'))); await pg.close();
  const no = await abre(390, { ruta:'/marketing/crecer/', espera:'.cr-vacio', falla:'v2_crecer' }); revisa('9. si falla, lo dice', /No se pudo cargar/.test(await no.pg.textContent('#crLista'))); await no.pg.close();
}
if (process.env.SHOTS) for (const ancho of [390, 1280]) {
  const { pg } = await abre(ancho, { marco:true }); await pg.waitForTimeout(1200); const foto2 = n => pg.screenshot({ path:`${process.env.SHOTS}/${n}-${ancho}.png` });
  await foto2('marco-mias'); await toca(pg, '#idNav [data-vista="ideas"]'); await pg.waitForTimeout(300); await foto2('marco-ideas');
  await toca(pg, '#idNav [data-vista="mias"]'); await toca(pg, '[data-hecha]'); await pg.waitForTimeout(500); await foto2('marco-gol'); await pg.close();
}
await nav.close(); srv.close();
console.log(fallos ? `Ideas humo FAILED · ${fallos} de ${corridas}` : `Ideas humo OK · ${corridas} revisiones: lo mío, sin dueño, asignar, foto, link, celular, permisos, Cómo vamos y Crecer`);
process.exit(fallos ? 1 : 0);
