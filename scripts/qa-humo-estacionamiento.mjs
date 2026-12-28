/* ESTACIONAMIENTO EN TRES TOQUES.
 *
 * Pedido así (05/10/2026): "estilo Apple, como si fuera una app interna de
 * estacionamiento, fácil para alguien que no sabe de tecnología… que en 3
 * clicks puedas agregar / cobrar / dar un gafete". Lo usan todos los de
 * administración, en iPad y en teléfono. Regla: primero se paga y luego se
 * entrega; sin costo sólo con motivo (patrocinio, staff…).
 *
 * Esta prueba levanta la pantalla REAL y revisa:
 *   · que dar un gafete nuevo a la familia de un Tanner sean 3 toques
 *     (Nuevo gafete → elegir Tanner → Cobrar y entregar) y viaje en UN solo
 *     movimiento (v2_parking_express) con método, quién cobró y llave;
 *   · que al terminar se vea el folio en grande;
 *   · que "Sin costo" no deje entregar sin motivo;
 *   · que la solicitud del portal se cobre y entregue en 2 toques;
 *   · que la caseta diga de un vistazo si una placa tiene gafete o no;
 *   · que la lista enseñe el NOMBRE del portador (antes decía "Tanner");
 *   · que en teléfono no haya scroll horizontal y en iPad la hoja flote al
 *     centro.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
            '.svg':'image/svg+xml','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(4741, r));

const HOY = new Date().toISOString();
const PASES = [
  { id:'g1', folio:'TC001', status:'issued', season:2026, plate:'GTO-123-A', vehicle:'CR-V gris', holder:'Matías Campos Rizo',
    holder_kind:'familia', pass_type:'tanner', is_courtesy:false, player_id:'p1', category:'T10', guardian:'Julio Campos', balance:0, issued_at:HOY },
  { id:'g2', folio:null, status:'requested', season:2026, plate:'JAL-555-B', vehicle:null, holder:'Dario Montalvo Díaz',
    holder_kind:'familia', pass_type:'tanner', is_courtesy:false, player_id:'p2', category:'T10', guardian:'Alejandro Montalvo', balance:0 },
  { id:'g3', folio:'TC002', status:'revoked', season:2026, plate:'QRO-900-C', holder:'Staff QA', holder_kind:'staff',
    pass_type:'tanner', is_courtesy:true, courtesy_reason:'Staff', balance:0 },
  { id:'g4', folio:'TC003', status:'issued', season:2026, plate:'GTO-444-I', holder:'Sofía Arenas Vela',
    holder_kind:'familia', pass_type:'tanner', is_courtesy:true, courtesy_reason:'Incluido en su inscripción', player_id:'p4', balance:0, issued_at:HOY }
];

const shell = `
  window.__rpc = [];
  export const supabase = {};
  export const money = new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:2});
  export const $ = id => document.getElementById(id);
  export async function rpc(name, params={}){
    window.__rpc.push({name, params});
    // Caseta v2: window.__bloq = { id, motivo } simula un gafete bloqueado.
    const conBloqueo0 = p => window.__bloq && window.__bloq.id === p.id ? { ...p, blocked_at:'2026-12-16T10:00:00Z', blocked_reason:window.__bloq.motivo, blocked_by:'Zul' } : p;
    const conBloqueo = p => { p = conBloqueo0(p); if (p.id !== 'g1') return p;
      if (window.__edit) p = { ...p, plate:window.__edit.plate, vehicle:window.__edit.vehicle };
      if (window.__pend === undefined) { try { window.__pend = JSON.parse(sessionStorage.getItem('qa.pend') || 'null'); } catch (e) { window.__pend = null; } }
      if (window.__pend) p = { ...p, ...window.__pend };
      return p; };
    if(name==='v2_parking_passes') return { season:2026, price:200, prices:{tanner:200,vip:200},
      summary:{requested:1,approved:0,issued:1,cortesias:0,cortesia_valor:0,por_cobrar:0}, passes:${JSON.stringify(PASES)}.map(conBloqueo) };
    // h133: editar placa y el cambio que pidió la familia.
    if(name==='v2_parking_editar'){ window.__edit = { plate:params.plate.toUpperCase(), vehicle:params.vehicle }; window.__pend = null; return null; }
    if(name==='v2_parking_cambio_pendiente'){ if(params.aplicar && window.__pend) window.__edit = { plate:window.__pend.pending_plate, vehicle:window.__pend.pending_vehicle }; window.__pend = null; sessionStorage.removeItem('qa.pend'); return null; }
    if(name==='v2_parking_bloquear'){ window.__bloq = { id:params.pass_id, motivo:params.motivo }; return null; }
    if(name==='v2_parking_desbloquear'){ window.__bloq = null; return null; }
    if(name==='v2_parking_trials'){ if(window.__muestraFalla) throw new Error('x');
      const { hoyEnLeon } = await import('/v2/estacionamiento/muestra.js'); const h=hoyEnLeon(), d=n=>new Date(Date.parse(h)+n*864e5).toISOString().slice(0,10);
      return [{placas:'GTO-123-A',vehiculo:'Moto · Rojo',nombre:'Mateo Pérez Luna',categoria:'T10',estado:'muestra_entra',total:4,usados:0,dias:[0,1,2,3].map(n=>({dia:d(n)})),entradas:[]},
        {placas:'JAL-88-K',vehiculo:'Coche · Blanco',nombre:'Sofía Ruiz',categoria:'Baby Tanner',estado:'muestra_ya_entro',total:3,usados:2,dias:[-1,0,1].map(n=>({dia:d(n)})),entradas:[{dia:d(-1),at:d(-1)+'T23:05:00Z',quien:'Don Juan'},{dia:d(0),at:d(0)+'T22:58:00Z',quien:'Don Juan'}]},
        {placas:'QRO-777-Z',vehiculo:'Coche · Gris',nombre:'Leo Gil',categoria:'T12',estado:'muestra_otro_dia',total:4,usados:0,dias:[5,6,7,8].map(n=>({dia:d(n)})),entradas:[]}]; }
    if(name==='v2_players') return [{id:'p1',first_name:'Matías',last_name:'Campos Rizo',category:'T10'},
                                    {id:'p7',first_name:'Gisele',last_name:'Sanchez Velazquez',category:'Mini Baby Tanner'}];
    // Caseta v2: un link por persona.
    window.__links = window.__links || []; window.__n = window.__n || 0;
    const estado = () => ({ links: window.__links.slice(), consultas: window.__links.length
      ? [{ at:new Date().toISOString(), placa:'GTO123A', resultado:'puede_entrar', quien:window.__links[0].nombre }] : [] });
    if(name==='v2_caseta_links') return estado();
    if(name==='v2_caseta_link_crear'){ window.__n++;
      window.__links.push({ id:'k' + window.__n, nombre:params.nombre, token:'LlaveCaseta' + window.__n + 'xxxxxxxxxx', expires_on:'2026-12-31', consultas_hoy:window.__n === 1 ? 3 : 0 });
      return estado(); }
    if(name==='v2_caseta_link_renovar'){ window.__n++;
      window.__links = window.__links.map(l => l.id === params.link_id ? { ...l, id:'k' + window.__n, token:'LlaveCaseta' + window.__n + 'xxxxxxxxxx', consultas_hoy:0 } : l);
      return estado(); }
    if(name==='v2_caseta_link_quitar'){ window.__links = window.__links.filter(l => l.id !== params.link_id); return estado(); }
    if(name==='v2_parking_pass_detail') return { ...conBloqueo(${JSON.stringify(PASES)}.find(p => p.id === params.pass_id)), events:[] };
    if(name==='v2_parking_express') return { ok:true, pass_id:'nuevo', folio:'TC007', courtesy:!!params.courtesy,
      paid: params.courtesy ? 0 : 200, method: params.courtesy ? null : params.method };
    return null;
  }
  export function moduleAccess(rows, code, write=false){ return code==='estacionamiento'; }
  export function setShellHealth(){}
  export async function bootstrapProtectedShell(){
    document.getElementById('sidebarName').textContent='Zul';
    return { ctx:{ organization_id:'o1', role:'Operaciones' }, navigation:[] };
  }
`;

const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });
let fallos = 0, corridas = 0;
const revisa = (nombre, ok, detalle) => { corridas++; if (!ok) { fallos++; console.error(` - ${nombre}${detalle ? `\n   ${detalle}` : ''}`); } };

async function abre(viewport = { width:390, height:844 }) {
  const pg = await nav.newPage({ viewport, hasTouch:true, isMobile:viewport.width < 600 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
  await pg.route('**/v2/shell.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:shell }));
  await pg.route('**/v2/branding-auto.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'' }));
  await pg.goto('http://127.0.0.1:4741/v2/estacionamiento/', { waitUntil:'networkidle' });
  await pg.waitForTimeout(300);
  let toques = 0;
  const toca = async sel => { toques++; await pg.click(sel); await pg.waitForTimeout(120); };
  return { pg, errs, toca, toques:() => toques };
}
const llamada = (pg, n) => pg.evaluate(n => window.__rpc.filter(c => c.name === n).map(c => c.params), n);

/* ===== FAMILIA DE UN TANNER, EN EL TELÉFONO: 3 TOQUES ===== */
{
  const { pg, errs, toca, toques } = await abre();
  revisa('abre en la Caseta', await pg.isVisible('#pkBusca') && await pg.isVisible('#pkNuevo'));
  const ancho = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  revisa('en teléfono no hay scroll horizontal', ancho <= 0, `sobran ${ancho}px`);
  const pend = await pg.$$eval('.pk-card', e => e.map(x => x.innerText));
  revisa('la Caseta enseña lo pendiente con el nombre del portador', pend.some(t => /Dario Montalvo/.test(t)), JSON.stringify(pend));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-caseta.png') });

  await toca('#pkNuevo');                                    // 1
  revisa('la hoja sube', await pg.isVisible('#pkSheet'));
  const antes = await pg.textContent('#pkPay');
  revisa('el botón dice qué falta en lugar de fallar', /Elige al Tanner/.test(antes), antes);
  await pg.fill('#pkTannerBusca', 'gise');
  await toca('[data-tanner="p7"]');                          // 2
  revisa('elegido el Tanner, el cursor va a las placas', await pg.evaluate(() => document.activeElement?.id) === 'pkPlaca');
  await pg.fill('#pkPlaca', 'gto-777-z');
  revisa('sin la marca no deja entregar', /Escribe la marca/.test(await pg.textContent('#pkSheetBody')));
  await pg.fill('#pkVehiculo', 'Nissan');
  const listo = await pg.textContent('#pkPay');
  revisa('Efectivo viene elegido y el botón dice cuánto', /Cobrar \$200(\.00)? y entregar/.test(listo), listo);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-hoja.png') });
  await toca('#pkPay');                                      // 3
  await pg.waitForTimeout(250);
  revisa('dar el gafete fueron 3 toques', toques() === 3, `fueron ${toques()}`);
  const env = await llamada(pg, 'v2_parking_express');
  const p = env[0] || {};
  revisa('viaja en UN solo movimiento', env.length === 1, JSON.stringify(env));
  revisa('para el Tanner elegido, como familia', p.player_id === 'p7' && p.holder_kind === 'familia', JSON.stringify(p));
  revisa('con las placas en mayúsculas', p.plate === 'GTO-777-Z', p.plate);
  revisa('cobrado en efectivo, no cortesía', p.method === 'cash' && p.courtesy === false, JSON.stringify(p));
  revisa('con quién cobró', p.collected_by_name === 'Zul', p.collected_by_name);
  revisa('y una llave para no cobrar dos veces', String(p.idempotency_key || '').length >= 8, p.idempotency_key);
  const fin = await pg.textContent('#pkSheetBody');
  revisa('al terminar se ve el folio en grande', /TC007/.test(fin) && /Entrega el gafete/.test(fin), fin);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-folio.png') });
  await pg.click('#pkListo');
  revisa('"Listo" cierra la hoja', !(await pg.isVisible('#pkSheet')));
  revisa('sin errores de consola (teléfono)', errs.length === 0, errs.join(' | '));
  await pg.close();
}

/* ===== LA CASETA DICE SÍ, TODAVÍA NO O NO (auditoría 19/10/2026) ===== */
{
  const { pg, errs } = await abre();
  const ver = async placa => { await pg.fill('#pkBusca', placa); await pg.waitForTimeout(150); return (await pg.$eval('.pk-verdict', e => e.className + ' | ' + e.innerText).catch(() => '')).replace(/\s+/g, ' '); };
  const si = await ver('gto 123 a');
  revisa('placa con gafete entregado: "Puede pasar" en verde', /pk-verdict ok/.test(si) && /Puede pasar/.test(si) && /Matías Campos Rizo/.test(si) && /TC001/.test(si), si);
  const espera = await ver('JAL555B');
  revisa('placa que lo pidió pero no ha pagado: "Todavía no tiene gafete"', /pk-verdict wait/.test(espera) && /Todavía no tiene gafete/.test(espera), espera);
  const no = await ver('QRO-900-C');
  revisa('placa con gafete cancelado: "No autorizar"', /pk-verdict no/.test(no) && /No autorizar/.test(no) && /cancelado/.test(no), no);
  const parcial = await ver('GTO');
  revisa('con media placa no hay veredicto, sólo resultados', parcial === '', parcial);
  await pg.fill('#pkBusca', 'MEX-111-Z'); await pg.waitForTimeout(150);
  revisa('placa que no está: dice que no tiene gafete y ofrece dárselo', /MEX-111-Z no tiene gafete/.test(await pg.textContent('.pk-nohit')) && await pg.isVisible('[data-nuevo-placa]'));
  const sombra = await pg.$eval('#pkBusca', e => getComputedStyle(e).boxShadow + ' ' + getComputedStyle(e).borderTopWidth);
  revisa('el buscador no se ve como caja dentro de otra caja', /^none 0px$/.test(sombra), sombra);
  await pg.fill('#pkBusca', '');
  const verTodos = await pg.$eval('[data-tab="pendientes"].pk-link', b => b.getBoundingClientRect().height);
  revisa('"Ver todos" se puede tocar con el dedo (44px)', verTodos >= 44, String(verTodos));
  revisa('sin errores de consola (caseta)', errs.length === 0, errs.join(' | '));
  await pg.close();
}

/* ===== SIN COSTO SÓLO CON MOTIVO; PERSONA QUE NO ES TANNER ===== */
{
  const { pg } = await abre();
  await pg.click('#pkNuevo');
  await pg.click('[data-quien="otro"]');
  await pg.click('[data-kind="sponsor"]');
  await pg.fill('#pkNombre', 'Llantas del Bajío');
  await pg.fill('#pkPlaca', 'GTO-100-P'); await pg.fill('#pkVehiculo', 'Honda');
  await pg.click('[data-pago="free"]');
  revisa('"Sin costo" no deja entregar sin motivo', await pg.isDisabled('#pkPay'), await pg.textContent('#pkPay'));
  await pg.click('[data-motivo="Patrocinio"]');
  revisa('con motivo, ya deja', !(await pg.isDisabled('#pkPay')) && /Entregar gafete/.test(await pg.textContent('#pkPay')));
  await pg.click('#pkPay'); await pg.waitForTimeout(250);
  const p = (await llamada(pg, 'v2_parking_express'))[0] || {};
  revisa('el patrocinio viaja como cortesía con su motivo y sin método',
    p.courtesy === true && p.courtesy_reason === 'Patrocinio' && p.method === null && p.holder_kind === 'sponsor'
    && p.holder_name === 'Llantas del Bajío' && p.player_id === null, JSON.stringify(p));
  await pg.close();
}

/* ===== SOLICITUD DEL PORTAL: 2 TOQUES ===== */
{
  const { pg, toca, toques } = await abre();
  await toca('.pk-card [data-cobrar="g2"]');
  revisa('la hoja trae al portador y no pide placas', /Dario Montalvo/.test(await pg.textContent('#pkSheetBody')) && !(await pg.$('#pkPlaca')));
  await pg.click('[data-pago="transfer"]');
  await toca('#pkPay'); await pg.waitForTimeout(200);
  revisa('cobrar y entregar una solicitud fueron 2 toques (más el método)', toques() === 2, `fueron ${toques()}`);
  const p = (await llamada(pg, 'v2_parking_express'))[0] || {};
  revisa('usa la solicitud que ya existe', p.pass_id === 'g2' && p.plate === null && p.method === 'transfer', JSON.stringify(p));
  await pg.close();
}

/* ===== LA CASETA CHECA UNA PLACA ===== */
{
  const { pg } = await abre();
  await pg.fill('#pkBusca', 'gto123'); await pg.waitForTimeout(150);
  const hit = await pg.$$eval('.pk-card', e => e.map(x => ({ t:x.innerText, tono:x.dataset.tone })));
  revisa('una placa con gafete sale en verde, sin importar guiones', hit[0]?.tono === 'ok' && /Puede entrar/.test(hit[0]?.t), JSON.stringify(hit));
  await pg.fill('#pkBusca', 'zzz-999-x'); await pg.waitForTimeout(150);
  const no = await pg.textContent('.pk-nohit').catch(() => '');
  revisa('una placa sin gafete lo dice claro y ofrece darle uno', /no tiene gafete/.test(no) && /Darle gafete/.test(no), no);
  await pg.click('[data-nuevo-placa]');
  revisa('"Darle gafete" abre la hoja con esa placa ya escrita', await pg.inputValue('#pkPlaca') === 'ZZZ-999-X');
  await pg.close();
}

/* ===== PADRÓN: NOMBRES Y FILTROS ===== */
{
  const { pg } = await abre();
  await pg.click('[data-tab="padron"]');
  const filas = await pg.$$eval('.pk-card', e => e.map(x => x.innerText));
  revisa('el padrón enseña el nombre de quien porta el gafete', filas.some(t => /Matías Campos Rizo/.test(t)), JSON.stringify(filas));
  revisa('"Vigentes" no enseña los cancelados', !filas.some(t => /QRO-900-C/.test(t)), JSON.stringify(filas));
  await pg.click('[data-f="cancelados"]');
  revisa('"Cancelados" sí', (await pg.$$eval('.pk-card', e => e.map(x => x.innerText))).some(t => /QRO-900-C/.test(t)));
  await pg.close();
}

/* ===== YA LO PAGÓ EN SU INSCRIPCIÓN (15/12/2026) =====
 * Muchas familias ya pagaron el gafete dentro de su inscripción. Un interruptor
 * lo deja en $0, viaja como cortesía con el motivo fijo y se ve en el padrón. */
{
  const { pg, errs, toca, toques } = await abre();
  await toca('#pkNuevo');                                    // 1
  revisa('el interruptor aparece para la familia de un Tanner', await pg.isVisible('#pkInsc'));
  await pg.fill('#pkTannerBusca', 'gise');
  await toca('[data-tanner="p7"]');                          // 2
  await pg.fill('#pkPlaca', 'gto-321-q'); await pg.fill('#pkVehiculo', 'Honda');
  await toca('#pkInsc');                                     // 3
  revisa('al prenderlo queda marcado', await pg.getAttribute('#pkInsc', 'aria-checked') === 'true');
  revisa('ya no pide cómo pagó', !(await pg.$('[data-pago]')));
  const recibo = (await pg.textContent('.pk-receipt').catch(() => '')).replace(/\s+/g, ' ');
  revisa('el recibo tacha el precio y deja $0', /\$200/.test(recibo) && /Incluido en su inscripción/.test(recibo) && /\$0/.test(recibo), recibo);
  const boton = await pg.textContent('#pkPay');
  revisa('el botón dice "Entregar sin costo" en verde', /Entregar sin costo/.test(boton) && await pg.$eval('#pkPay', b => b.classList.contains('ok')), boton);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-inscripcion.png') });
  await toca('#pkPay');                                      // 4
  await pg.waitForTimeout(250);
  revisa('con inscripción son 4 toques', toques() === 4, `fueron ${toques()}`);
  const p = (await llamada(pg, 'v2_parking_express'))[0] || {};
  revisa('viaja como cortesía con el motivo fijo y sin método',
    p.courtesy === true && p.courtesy_reason === 'Incluido en su inscripción' && p.method === null && p.player_id === 'p7', JSON.stringify(p));
  revisa('al terminar dice que venía en la inscripción', /Incluido en su inscripción/.test(await pg.textContent('#pkSheetBody')));
  await pg.click('#pkListo');
  await pg.click('#pkNuevo');
  await pg.click('[data-quien="otro"]');
  revisa('para otra persona (profe, proveedor) no aparece', !(await pg.$('#pkInsc')));
  await pg.click('[data-quien="tanner"]');
  await pg.click('#pkInsc'); await pg.click('#pkInsc');
  revisa('apagarlo regresa a Efectivo', await pg.getAttribute('[data-pago="cash"]', 'aria-checked') === 'true');
  const ancho = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  revisa('sin scroll horizontal con el interruptor', ancho <= 0, `sobran ${ancho}px`);
  revisa('sin errores de consola (inscripción)', errs.length === 0, errs.join(' | '));
  await pg.close();
}

/* ===== EL PADRÓN DISTINGUE LA INSCRIPCIÓN DE UNA CORTESÍA ===== */
{
  const { pg } = await abre();
  await pg.click('[data-tab="padron"]');
  await pg.click('[data-f="inscripcion"]');
  const insc = await pg.$$eval('.pk-card', e => e.map(x => x.innerText));
  revisa('"Con inscripción" enseña sólo esos', insc.length === 1 && /Sofía Arenas/.test(insc[0]) && /Inscripción/.test(insc[0]), JSON.stringify(insc));
  await pg.click('[data-f="cortesias"]');
  const cort = await pg.$$eval('.pk-card', e => e.map(x => x.innerText));
  revisa('"Sin costo" ya no los mezcla', !cort.some(t => /Sofía Arenas/.test(t)), JSON.stringify(cort));
  await pg.click('[data-tab="caseta"]');
  await pg.fill('#pkBusca', 'GTO-444-I'); await pg.waitForTimeout(150);
  revisa('la caseta dice que va incluido en la inscripción', /incluido en inscripción/.test(await pg.textContent('.pk-verdict')));
  await pg.close();
}

/* ===== PADRÓN = ¿QUIÉN PUEDE ENTRAR? (15/12/2026) =====
 * Que se entienda sin saber de sistemas: semáforo grande que filtra, lista
 * agrupada por color, cómo pagó en una palabra y la lista para la caseta. */
{
  const { pg, errs } = await abre();
  await pg.evaluate(() => { window.__compartido = null;
    navigator.share = async d => { window.__compartido = d.text; }; });
  await pg.click('[data-tab="padron"]');
  revisa('la pregunta va en grande', /¿Quién puede entrar\?/.test(await pg.textContent('.pk-padron-head h2')));
  const st = await pg.$$eval('.pk-st', e => e.map(x => x.innerText.replace(/\s+/g, ' ')));
  revisa('semáforo: 2 pueden entrar, 1 falta pagar con monto, 1 sin acceso',
    st.length === 3 && /2 Pueden entrar/.test(st[0]) && /1 Falta pagar \$200/.test(st[1]) && /1 Sin acceso/.test(st[2]), JSON.stringify(st));
  const grupos = await pg.$$eval('.pk-group h3', e => e.map(x => x.textContent));
  revisa('la lista va agrupada: primero quién entra', grupos.join('|') === 'Pueden entrar|Falta pagar', grupos.join('|'));
  const filas = await pg.$$eval('.pk-card', e => e.map(x => x.innerText.replace(/\s+/g, ' ')));
  revisa('cada auto dice cómo pagó en una palabra', filas.some(t => /Pagado/.test(t) && /GTO-123-A/.test(t)) && filas.some(t => /Inscripción/.test(t)), JSON.stringify(filas));
  revisa('desde el padrón se puede cobrar', await pg.isVisible('.pk-card [data-cobrar="g2"]'));
  await pg.click('.pk-st[data-f="pendientes"]');
  const solo = await pg.$$eval('.pk-card', e => e.map(x => x.innerText));
  revisa('tocar "Falta pagar" deja sólo a los que deben', solo.length === 1 && /JAL-555-B/.test(solo[0]), JSON.stringify(solo));
  await pg.click('.pk-st[data-f="pendientes"]');
  revisa('tocarla otra vez regresa a todos los activos', (await pg.$$('.pk-card')).length === 3);
  await pg.click('#pkCompartir'); await pg.waitForTimeout(150);
  await pg.click('#pkListaTexto'); await pg.waitForTimeout(150);
  const txt = await pg.evaluate(() => window.__compartido) || '';
  revisa('la lista para la caseta trae placas, primero las que entran', /PUEDEN ENTRAR \(2\)[\s\S]*GTO-123-A · CR-V gris · TC001[\s\S]*TODAVÍA NO \(1\)[\s\S]*JAL-555-B/.test(txt), txt);
  revisa('y no trae nombres de los niños', !/Matías|Dario|Sofía/.test(txt), txt);
  revisa('ni los cancelados', !/QRO-900-C/.test(txt), txt);
  await pg.fill('#pkPadronBusca', 'zzz999'); await pg.waitForTimeout(150);
  revisa('si no encuentra la placa, lo dice en español claro', /no tiene gafete/.test(await pg.textContent('.pk-calm')));
  await pg.fill('#pkPadronBusca', ''); await pg.waitForTimeout(150);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-padron.png'), fullPage:true });
  const ancho = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  revisa('padrón sin scroll horizontal en teléfono', ancho <= 0, `sobran ${ancho}px`);
  revisa('sin errores de consola (padrón)', errs.length === 0, errs.join(' | '));
  await pg.close();
}
if (process.env.QA_CAPTURA) {
  const { pg } = await abre({ width:1280, height:900 });
  await pg.click('[data-tab="padron"]');
  await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-padron-escritorio.png'), fullPage:true });
  await pg.close();
}

/* ===== PLACA CON DISEÑO Y FICHA DEL AUTO (15/12/2026) ===== */
{
  const { pg, errs } = await abre();
  await pg.click('[data-tab="padron"]');
  const pl = await pg.$eval('.pk-card .pk-plate', e => ({ banda:e.querySelector('i')?.textContent, num:e.querySelector('b')?.textContent, t:e.dataset.t }));
  revisa('la placa trae franja con el tipo de pase y el número', pl.banda === 'TANNER PASS' && pl.num === 'GTO-123-A' && pl.t === 'tanner', JSON.stringify(pl));
  revisa('cada fila enseña que se puede abrir', await pg.isVisible('.pk-card .pk-chev'));
  await pg.click('.pk-card [data-detail="g1"]'); await pg.waitForTimeout(200);
  revisa('tocar el auto abre su ficha', await pg.isVisible('#parkDrawer') && (await pg.textContent('#parkDrawerTitle')) === 'Ficha del auto');
  const ficha = (await pg.textContent('#parkDrawerBody')).replace(/\s+/g, ' ');
  revisa('la ficha dice en grande si puede entrar y cómo pagó', /Puede entrar/.test(ficha) && /Pagado/.test(ficha) && /GTO-123-A/.test(ficha), ficha);
  const liga = await pg.getAttribute('.pk-ficha-link', 'href');
  revisa('y lleva a la ficha del Tanner', liga === '/tanner/?id=p1', liga);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-ficha.png') });
  revisa('sin errores de consola (ficha)', errs.length === 0, errs.join(' | '));
  await pg.close();
}

/* ===== FILTROS COMO CONTROL SEGMENTADO DE iOS (15/12/2026) ===== */
{
  const { pg, errs } = await abre();
  await pg.click('[data-tab="padron"]');
  const fil = await pg.$$eval('.pk-fil', e => e.map(x => ({ t:x.innerText.replace(/\s+/g, ' '), top:Math.round(x.getBoundingClientRect().top) })));
  revisa('los filtros traen su conteo', fil.map(f => f.t).join('|') === 'Activos 3|Todos 4|Con inscripción 1|Sin costo 1', fil.map(f => f.t).join('|'));
  revisa('van en un solo renglón, no se parten', new Set(fil.map(f => f.top)).size === 1, JSON.stringify(fil));
  const desliza = await pg.$eval('.pk-filtros', e => e.scrollWidth > e.clientWidth);
  revisa('en teléfono la barra se desliza con el dedo', desliza);
  const pildora = async () => pg.evaluate(() => { const t = document.querySelector('.pk-thumb').getBoundingClientRect(), s = document.querySelector('.pk-fil[aria-selected="true"]')?.getBoundingClientRect();
    return s ? Math.abs(t.left - s.left) < 2 && Math.abs(t.width - s.width) < 2 : null; });
  await pg.waitForTimeout(400);
  revisa('la píldora está debajo de "Activos"', await pildora() === true);
  await pg.click('.pk-fil[data-f="cortesias"]'); await pg.waitForTimeout(500);
  revisa('al tocar "Sin costo" la píldora se desliza ahí', await pildora() === true);
  revisa('y la opción queda a la vista', await pg.$eval('.pk-fil[data-f="cortesias"]', e => { const r = e.getBoundingClientRect(), c = e.parentElement.getBoundingClientRect(); return r.right <= c.right + 1 && r.left >= c.left - 1; }));
  const cort = await pg.$$eval('.pk-card', e => e.map(x => x.innerText));
  revisa('y filtra: sólo la cortesía (cancelada)', cort.length === 1 && /QRO-900-C/.test(cort[0]), JSON.stringify(cort));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-filtros.png'), clip:{ x:0, y:420, width:390, height:260 } });
  await pg.click('.pk-st[data-f="issued"]'); await pg.waitForTimeout(300);
  revisa('si eliges una tarjeta del semáforo, la píldora se esconde', await pg.$eval('.pk-thumb', e => getComputedStyle(e).opacity) === '0');
  revisa('sin errores de consola (filtros)', errs.length === 0, errs.join(' | '));
  await pg.close();
}

/* ===== CASETA v2: UN LINK POR PERSONA (h132, 16/12/2026) ===== */
{
  const { pg, errs } = await abre();
  await pg.evaluate(() => { window.__abierto = []; window.open = (u) => { window.__abierto.push(u); return null; };
    window.tosConfirm = async () => true; });
  await pg.click('[data-tab="padron"]');
  revisa('el botón dice "Link de la caseta"', /Link de la caseta/.test(await pg.textContent('#pkCompartir')));
  await pg.click('#pkCompartir'); await pg.waitForTimeout(200);
  revisa('sin links, explica y pide el nombre de quien está en la caseta', /no necesita usuario/.test(await pg.textContent('#pkSheetBody')) && await pg.isVisible('#pkCsNombre'));
  await pg.click('#pkCsCrear'); await pg.waitForTimeout(150);
  revisa('sin nombre no crea nada', (await llamada(pg, 'v2_caseta_link_crear')).length === 0);
  await pg.fill('#pkCsNombre', 'Don Juan'); await pg.click('#pkCsCrear'); await pg.waitForTimeout(200);
  await pg.fill('#pkCsNombre', 'Lupita turno tarde'); await pg.click('#pkCsCrear'); await pg.waitForTimeout(200);
  const personas = await pg.$$eval('.pk-cs-persona strong', l => l.map(e => e.textContent));
  revisa('dos personas, cada una con su link', personas.join('|') === 'Don Juan|Lupita turno tarde', personas.join('|'));
  const hoja = (await pg.textContent('#pkSheetBody')).replace(/\s+/g, ' ');
  revisa('cuenta revisiones de hoy por persona', /3 revisiones hoy/.test(hoja) && /0 revisiones hoy/.test(hoja), hoja);
  revisa('dice quién revisó cada auto', /Revisado hace poco/.test(hoja) && /GTO123A/.test(hoja) && /Entra · Don Juan/.test(hoja), hoja);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-caseta-hoja.png'), fullPage:true });
  await pg.click('.pk-cs-persona:nth-child(2) [data-wa]'); await pg.waitForTimeout(100);
  const wa = decodeURIComponent((await pg.evaluate(() => window.__abierto[0])) || '');
  revisa('WhatsApp lleva SU link, su nombre y cómo usarlo', /^https:\/\/wa\.me\/\?text=/.test(wa) && /\/caseta\/#LlaveCaseta2/.test(wa) && /Lupita turno tarde, este es tu link/.test(wa) && /folio/.test(wa) && /Escanear QR/.test(wa) && /no lo compartas/.test(wa), wa);
  revisa('"Probar" abre el link de esa persona', /\/caseta\/#LlaveCaseta1/.test(await pg.getAttribute('.pk-cs-persona:nth-child(1) a', 'href')));
  await pg.click('.pk-cs-persona:nth-child(1) [data-renovar]'); await pg.waitForTimeout(200);
  revisa('"Cambiar su link" sólo cambia el de esa persona', /#LlaveCaseta3/.test(await pg.getAttribute('.pk-cs-persona:nth-child(1) a', 'href'))
    && /#LlaveCaseta2/.test(await pg.getAttribute('.pk-cs-persona:nth-child(2) a', 'href')));
  await pg.click('.pk-cs-persona:nth-child(1) [data-quitar]'); await pg.waitForTimeout(200);
  const quedan = await pg.$$eval('.pk-cs-persona strong', l => l.map(e => e.textContent));
  revisa('"Quitar" apaga a uno y los demás siguen', quedan.join('|') === 'Lupita turno tarde', quedan.join('|'));
  revisa('la lista de texto sigue como respaldo', await pg.isVisible('#pkListaTexto'));
  revisa('sin indicador "En vivo" en la hoja', !/en vivo/i.test(await pg.textContent('#pkSheetBody')));
  const ancho = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  revisa('la hoja no da scroll horizontal en teléfono', ancho <= 0, `sobran ${ancho}px`);
  revisa('sin errores de consola (caseta v2)', errs.length === 0, errs.join(' | '));
  await pg.close();
}

/* ===== BLOQUEADO: MULTA O VETO (h132) ===== */
{
  const { pg, errs } = await abre();
  await pg.evaluate(() => { window.tosPrompt = async () => 'Multa por doble fila'; window.tosConfirm = async () => true; window.tosAlert = async () => true; });
  await pg.click('[data-tab="padron"]');
  await pg.click('.pk-card [data-detail="g1"]'); await pg.waitForTimeout(250);
  revisa('la ficha ofrece "Bloquear (multa o veto)"', await pg.isVisible('[data-bloq]'));
  await pg.click('[data-bloq]'); await pg.waitForTimeout(300);
  const b = await llamada(pg, 'v2_parking_bloquear');
  revisa('bloquear manda el motivo', b.length === 1 && b[0].pass_id === 'g1' && b[0].motivo === 'Multa por doble fila', JSON.stringify(b));
  const ficha = (await pg.textContent('#parkDrawerBody')).replace(/\s+/g, ' ');
  revisa('la ficha dice "Bloqueado: no puede entrar" con el motivo y quién', /Bloqueado: no puede entrar/.test(ficha) && /Multa por doble fila/.test(ficha) && /por Zul/.test(ficha), ficha);
  revisa('la ficha ofrece quitar el bloqueo', await pg.isVisible('[data-desbloq]'));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-bloqueado.png') });
  await pg.click('#parkClose'); await pg.waitForTimeout(150);
  const tarjeta = (await pg.textContent('.pk-card:has([data-detail="g1"])')).replace(/\s+/g, ' ');
  revisa('en el padrón sale "Bloqueado" en rojo', /Bloqueado/.test(tarjeta) && await pg.getAttribute('.pk-card:has([data-detail="g1"])', 'data-tone') === 'off', tarjeta);
  const grupoRojo = await pg.$$eval('.pk-group', gs => gs.map(g => g.dataset.tone));
  revisa('en Activos, los bloqueados van al grupo rojo "Sin acceso"', grupoRojo.includes('off'), grupoRojo.join(','));
  const verdes = await pg.$eval('.pk-st[data-f="issued"] b', e => e.textContent);
  revisa('ya no cuenta como "Pueden entrar"', verdes === '1', verdes);
  await pg.evaluate(() => { window.__wa = []; window.open = u => { window.__wa.push(decodeURIComponent(u)); return null; };
    try { Object.defineProperty(navigator, 'share', { value:undefined, configurable:true }); } catch (e) {} });
  await pg.click('#pkCompartir'); await pg.waitForTimeout(150); await pg.click('#pkListaTexto'); await pg.waitForTimeout(150);
  const lista = await pg.evaluate(() => (window.__wa || [])[0] || '');
  revisa('la lista de texto los pone en "NO PUEDEN ENTRAR"', /NO PUEDEN ENTRAR \(1\)/.test(lista) && !/PUEDEN ENTRAR \(2\)/.test(lista), lista.slice(0, 400));
  await pg.evaluate(() => { document.querySelector('#pkCerrar')?.click(); });
  await pg.waitForTimeout(100);
  await pg.click('.pk-card [data-detail="g1"]'); await pg.waitForTimeout(250);
  await pg.click('[data-desbloq]'); await pg.waitForTimeout(300);
  revisa('quitar el bloqueo regresa a "Puede entrar"', (await llamada(pg, 'v2_parking_desbloquear')).length === 1 && /Puede entrar/.test(await pg.textContent('#parkDrawerBody')));
  revisa('sin errores de consola (bloqueado)', errs.length === 0, errs.join(' | '));
  await pg.close();
}

/* ===== h133: EDITAR PLACA Y AUTO, Y EL CAMBIO QUE PIDIÓ LA FAMILIA ===== */
{
  const { pg, errs } = await abre();
  await pg.evaluate(() => { window.tosAlert = async () => true; });
  await pg.click('[data-tab="padron"]');
  await pg.click('.pk-card [data-detail="g1"]'); await pg.waitForTimeout(250);
  revisa('la ficha trae "Placa y auto" con lo actual', await pg.inputValue('form[data-editar] input[name="plate"]') === 'GTO-123-A' && await pg.inputValue('form[data-editar] input[name="vehicle"]') === 'CR-V gris');
  revisa('sin cambios, "Guardar" está apagado', await pg.isDisabled('form[data-editar] button'));
  await pg.fill('form[data-editar] input[name="plate"]', 'gto-999-b');
  revisa('al escribir, la placa va en mayúsculas y "Guardar" se prende', await pg.inputValue('form[data-editar] input[name="plate"]') === 'GTO-999-B' && !(await pg.isDisabled('form[data-editar] button')));
  await pg.click('form[data-editar] button'); await pg.waitForTimeout(300);
  const ed = await llamada(pg, 'v2_parking_editar');
  revisa('guarda en un toque, al momento', ed.length === 1 && ed[0].pass_id === 'g1' && ed[0].plate === 'GTO-999-B' && ed[0].vehicle === 'CR-V gris', JSON.stringify(ed));
  revisa('la ficha ya enseña la placa nueva y lo confirma', /GTO-999-B/.test(await pg.textContent('.pk-ficha')) && /Guardado/.test(await pg.textContent('[data-editar-msg]')));
  await pg.click('#parkClose'); await pg.waitForTimeout(100);
  // La familia pidió cambiar a otra placa (se activa en 2 h).
  await pg.evaluate(() => { sessionStorage.setItem('qa.pend', JSON.stringify({ pending_plate:'NUE-777-Z', pending_vehicle:'Jetta blanco', pending_at:new Date(Date.now() + 7200000).toISOString() })); });
  await pg.reload({ waitUntil:'networkidle' }); await pg.waitForTimeout(300);
  await pg.click('[data-tab="padron"]'); await pg.waitForTimeout(150);
  const tarjetaG1 = (await pg.textContent('.pk-card:has([data-detail="g1"])')).replace(/\s+/g, ' ');
  revisa('el padrón avisa "Cambia a NUE-777-Z a las …"', /Cambia a NUE-777-Z a las/.test(tarjetaG1), tarjetaG1);
  await pg.click('.pk-card [data-detail="g1"]'); await pg.waitForTimeout(250);
  const caja = (await pg.textContent('.pk-cambio')).replace(/\s+/g, ' ');
  revisa('la ficha dice que la familia cambió y a qué hora se activa', /La familia cambió a NUE-777-Z/.test(caja) && /Se activa sola a las/.test(caja) && /sigue valiendo/.test(caja), caja);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-cambio-placa.png'), fullPage:true });
  await pg.click('[data-cambio-ya]'); await pg.waitForTimeout(300);
  const ya = await llamada(pg, 'v2_parking_cambio_pendiente');
  revisa('"Aplicar ya" lo aplica al momento', ya.length === 1 && ya[0].aplicar === true && /NUE-777-Z/.test(await pg.textContent('.pk-ficha')) && !(await pg.$('.pk-cambio')), JSON.stringify(ya));
  revisa('sin errores de consola (editar placa)', errs.length === 0, errs.join(' | '));
  await pg.close();
}

/* ===== SEMANA MUESTRA (h184) ===== */
{
  const { pg, errs } = await abre();
  revisa('la pestaña Muestra dice cuántos faltan por llegar hoy', /Muestra\s*1$/.test((await pg.textContent('[data-tab="muestra"]')).trim()));
  await pg.click('[data-tab="muestra"]'); await pg.waitForTimeout(120);
  const t = (await pg.$$eval('.pk-mu', e => e.map(x => x.textContent.replace(/\s+/g, ' '))));
  revisa('primero quien falta por llegar, con su primer día, vehículo, placa y niño', t.length === 3 && /GTO-123-A.*Primer día.*Moto · Rojo.*Mateo Pérez Luna · T10/.test(t[0]), JSON.stringify(t));
  revisa('quien ya entró trae la hora y quién lo dejó pasar, día por día', /Entró 4:58/.test(t[1]) && /5:05 p\.m.*Don Juan/.test(t[1]), t[1]);
  revisa('los que siguen dicen cuándo es su primer día', /QRO-777-Z.*Primer día/.test(t[2]), t[2]);
  const f = await pg.evaluate(async () => { const { reparte: r } = await import('/v2/estacionamiento/muestra.js'); const x = [{ estado:'muestra_otro_dia', dias:[{ dia:'2027-01-04' }, { dia:'2027-01-06' }], entradas:[] }];
    const donde = d => { const g = r(x, d); return g.hoy.length ? (g.hoy[0].primero ? 'primero' : 'hoy') : g.siguen.length ? 'siguen' : 'listos'; };
    return ['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06'].map(donde).join(); });
  revisa('frontera: víspera, primer día, entre días y último', f === 'siguen,primero,siguen,hoy', f);
  revisa('en teléfono no hay scroll horizontal (muestra)', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-muestra.png'), fullPage:true });
  revisa('sin errores de consola (muestra)', errs.length === 0, errs.join(' | '));
  await pg.close();
}

/* ===== iPAD ===== */
{
  const { pg, errs } = await abre({ width:1024, height:1366 });
  const cols = await pg.evaluate(() => getComputedStyle(document.querySelector('.pk-caseta')).gridTemplateColumns.split(' ').length);
  revisa('en iPad la caseta va a dos columnas', cols === 2, String(cols));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-ipad-caseta.png') });
  await pg.click('#pkNuevo');
  const caja = await pg.$eval('#pkSheet', e => { const r = e.getBoundingClientRect(); return { x:r.x, w:r.width, top:r.top }; });
  revisa('en iPad la hoja flota al centro', caja.w <= 560 && Math.abs(caja.x + caja.w / 2 - 512) < 4 && caja.top > 40, JSON.stringify(caja));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path: process.env.QA_CAPTURA.replace('.png','-ipad.png') });
  revisa('sin errores de consola (iPad)', errs.length === 0, errs.join(' | '));
  await pg.close();
}

await nav.close(); srv.close();
console.log(fallos
  ? `Estacionamiento humo FAILED · ${fallos} de ${corridas}`
  : `Estacionamiento humo OK · ${corridas} revisiones: gafete nuevo en 3 toques, solicitud del portal en 2, cobro y entrega en un solo movimiento`);
process.exit(fallos ? 1 : 0);
