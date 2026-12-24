/* Qué fue cada pago y la foto en grande (h164, 24/12/2026).
 *   · Movimientos dice qué cubrió cada pago; los que no son de su cuenta
 *     (inscripción, uniforme) también salen, sin mover el saldo.
 *   · Al tocarlo: qué fue, qué cubre y quién lo editó. Editar permite
 *     cambiarlo y avisa antes qué queda pendiente.
 *   · El visor de fotos: miniatura al instante, original encima, Escape,
 *     foco, y tocar la foto no dispara lo que está abajo.
 * Todo con datos falsos y sin internet. */
import { chromium } from 'playwright-core';
/* La beca del ejemplo vence en 16 días, siempre relativo a hoy (antes era una
   fecha fija, 20/11/2026, y la prueba se rompió al pasar esa fecha). Al
   renovar 3 meses termina el último día del tercer mes después de su vencimiento. */
const _fin = new Date(Date.now() + 16 * 864e5);
const FIN_BECA = `${_fin.getFullYear()}-${String(_fin.getMonth() + 1).padStart(2, '0')}-${String(_fin.getDate()).padStart(2, '0')}`;
const _base = new Date(new Date(`${FIN_BECA}T12:00:00`).getTime() + 864e5);
const NUEVO_FIN_BECA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(_base.getFullYear(), _base.getMonth() + 3, 0));
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(4797, r));

const ESTADO = (canAdjust) => ({
  canAdjust,
  player: { id:'p1', first_name:'Adan', last_name:'Ibarra', status:'active', category:'Sub-12', base_monthly_fee:800, billing_day:5, benefits:[{ source:'Beca deportiva', percentage:25 }], guardians:[{ name:'Mamá', phone:'4771234567', primary:true }] },
  summary: { balance: 1300, paid_total: 800, credit_available: 200, credit_held: 0, by_type:[{type:'monthly_fee',pending:800},{type:'other',pending:500}] },
  ledger: [
    { id:'c-oct', date:'2026-10-01', kind:'charge', subtype:'monthly_fee', concept:'Mensualidad', amount:800, charge_balance:800, period:'2026-10-01', running_balance:1300 },
    { id:'c-tor', date:'2026-09-20', kind:'charge', subtype:'other', concept:'Torneo', amount:500, charge_balance:500, period:'2026-09-01', running_balance:500 },
    { id:'pay-1', date:'2026-09-05', kind:'payment', amount:-800, status:'posted', method:'cash', running_balance:0 },
    { id:'c-sep', date:'2026-09-01', kind:'charge', subtype:'monthly_fee', concept:'Mensualidad', amount:800, charge_balance:0, allocated:800, period:'2026-09-01', running_balance:800 }
  ],
  other_payments: [], documents: [], orders: [], academies: [{ starts_on:'2026-08-01', fee:400, status:'active' }]
});

const PAGOS = [
  { id:'pay-1', date:'2026-09-05', amount:800, method:'cash', concept:'Mensualidad', type:'mensualidad', inAccount:true, locked:null,
    covers:[{ type:'late_fee', concept:'Recargo', period:'2026-08-01', amount:100 }, { type:'monthly_fee', concept:'Mensualidad', period:'2026-09-01', amount:700 }],
    edits:[{ at:'2026-12-20T18:00:00Z', by:'Mich', reason:'Se capturó mal', before:{ type:'inscripcion' }, after:{ type:'mensualidad' } }] },
  { id:'pay-i', date:'2026-09-10', amount:600, method:'transfer', concept:'Inscripción', type:'inscripcion', inAccount:false, locked:null, covers:[], edits:[] },
  { id:'pay-k', date:'2026-08-02', amount:450, method:'cash', concept:'Pedido', type:'uniforme', inAccount:false, locked:'Es de un pedido de la tienda: se corrige en Pedidos.', covers:[], edits:[] }
];
const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ nombre:n, ok, detalle:d });
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });

async function abre(canAdjust, ancho = 390, ruta = '/v2/tanner/?id=p1', rol = 'Presidencia', conPaquete = false) {
  const p = await nav.newPage({ viewport:{ width:ancho, height:844 } });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  await p.addInitScript(({ estado, rol, conPaquete, FIN_BECA, PAGOS }) => {
    window.__conPaquete = conPaquete; window.__pagos = PAGOS;
    window.__llamadas = []; window.__fallaAjuste = 1;
    const m = ['cobranza','contabilidad','taquilla','jugadores','finanzas'].map(c => ({ module_code:c, enabled:true, can_read:true, can_write:true }));
    const R = { v2_player_change_history:[
                  { kind:'adjustment', type:'waiver', amount:100, reason:'MOTIVO-SECRETO beca', at:'2026-10-05T18:00:00Z', concept:'Mensualidad', chargeType:'monthly_fee', by:'Mich' },
                  { kind:'charge_added', amount:500, concept:'Torneo', reason:'inscripción', at:'2026-09-20T18:00:00Z', by:'Mich' } ],
                v2_players:[{ id:'p1', first_name:'Adan', last_name:'Ibarra', category:'Sub-12' },{ id:'p2', first_name:'Beto', last_name:'Ruiz', category:'Sub-12' },{ id:'p3', first_name:'Caro', last_name:'Paz', category:'Sub-14' }],
                v2_presidency_bulk_charge:{ ok:true, players:1, total:350 },
                v2_my_context:[{ user_id:'u1', display_name:'Mich', organization_id:'o1', organization_name:'Tannery City FC', role:rol, is_owner:rol === 'Presidencia' }],
                v2_player_package: window.__conPaquete ? {
                  hasPackages:true, canEdit:rol === 'Presidencia', canRenew:rol === 'Presidencia', category:'T12', group:'tanner', period:'2026-12-01',
                  package:{ code:'tanner_4', name:'Tanner 4 días', audience:'tanner', days:4, goalkeeperDays:0, trainsWithCategory:true },
                  price:800, discount:300, fee:500, upcoming:[{ fee:900, from:'2027-01-01' }],
                  benefits:[{ id:'b1', type:'scholarship_partial', calculation:'fixed_amount', fixed:300, reason:'Beca deportiva por desempeño', endsOn:FIN_BECA, daysLeft:16, counts:true },
                            { id:'b2', type:'sibling_discount', calculation:'percentage', percentage:10, reason:'Hermanos Tanner', endsOn:'2027-02-28', daysLeft:116, counts:true }],
                  options:[{ code:'tanner_4', name:'Tanner 4 días', audience:'tanner', days:4, goalkeeperDays:0, trainsWithCategory:true, price:800 },
                           { code:'tanner_2', name:'Tanner 2 días', audience:'tanner', days:2, goalkeeperDays:0, trainsWithCategory:true, price:null },
                           { code:'porteros_4', name:'Porteros 4 días', audience:'porteros', days:4, goalkeeperDays:2, trainsWithCategory:true, price:800 },
                           { code:'porteros_2', name:'Porteros 2 días', audience:'porteros', days:2, goalkeeperDays:2, trainsWithCategory:false, price:500 }] } : null,
                v2_set_player_package:{ package:'porteros_4', packageName:'Porteros 4 días', price:800, fee:420, from:'2026-12-01' },
                v2_renew_benefit:{ benefitId:'b1', endsOn:'2027-02-28' },
                v2_player_profile:{ player:{ id:'p1', bloodType:'O+', allergies:'Asma: trae inhalador', emergencyContactName:'Laura Ibarra', emergencyContactPhone:'4779998877' } }, v2_set_player_fee_note:true,
                v2_my_navigation:m, v2_player_account_statement:estado,
                v2_presidency_adjust_charge:{ ok:true }, v2_presidency_add_charge:{ ok:true }, v2_correct_tanner_payment:null, v2_apply_player_credit:200,
                v2_set_charge_amount:{ ok:true }, v2_punctuality_status:{ year:2027, onTime:7, december:{ state:'en_curso', onTime:7, of:11, percent:50 }, kit:{ state:'ganado', onTime:5, of:5, percent:20 } }, v2_player_payment_details:window.__pagos, v2_reclassify_payment:{ ok:true, owedBefore:1300, owedAfter:2100, credit:0 }, v2_edit_payment:{ ok:true, lateFeesWaived:1, lateFeesAmount:100 } };
    window.__fakeSupabase = {
      auth:{ getSession:async()=>({data:{session:{user:{id:'u1'}}}}), getUser:async()=>({data:{user:{id:'u1'}}}), onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}) },
      rpc:async(n, params)=>{
        window.__llamadas.push({ n, params });
        if ((n==='v2_presidency_adjust_charge'||n==='v2_presidency_bulk_charge') && window.__fallaAjuste>0) { window.__fallaAjuste--; return { data:null, error:{ message:'Failed to fetch' } }; }
        return { data:R[n] ?? null, error:null };
      },
      channel:()=>({ on(){return this;}, subscribe(){return this;} }), removeChannel(){}
    };
  }, { estado:ESTADO(canAdjust), rol, conPaquete, FIN_BECA, PAGOS });
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status:200, contentType:'text/javascript',
    body:'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  // Playwright prueba las rutas de la última registrada a la primera: el
  // bloqueo de internet va antes que el doble de jsPDF para no taparlo.
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  // jsPDF no se descarga: un doble que graba el texto y el nombre del archivo.
  await p.route('**/vendor/jspdf.mjs*', r => r.fulfill({ status:200, contentType:'text/javascript', body:`
    export class jsPDF { constructor(){ this.t=[]; this.internal={ pageSize:{ getWidth:()=>612, getHeight:()=>792 } }; }
      setFont(){} setFontSize(){} setTextColor(){} setFillColor(){} rect(){} roundedRect(){} addPage(){}
      splitTextToSize(x){ return [String(x)]; } text(x){ this.t.push(Array.isArray(x)?x.join(' '):String(x)); }
      output(){ window.__pdf={ textos:this.t }; return new Blob(['%PDF'],{type:'application/pdf'}); }
      save(n){ window.__pdf={ nombre:n, textos:this.t }; } }` }));
  await p.addInitScript(() => { window.open = (u) => { window.__abierto = u; return null; }; });
  await p.goto(`http://127.0.0.1:4797${ruta}`, { waitUntil:'domcontentloaded' });
  if (ruta.includes('tanner')) await p.waitForSelector('.tan-balance', { timeout:8000 });
  return p;
}
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(l => l.n === n), n);


const texto = (p, s) => p.textContent(s).then(t => t.replace(/\s+/g, ' '));
const edita = async (p, id) => {
  await p.$eval(`[data-mov="${id}"]`, e => e.click());
  // Desde el 24/12/2026 se llega por "Arreglar este pago › Era de otra cosa"
  // (o "Otro día o forma de pago" si el pago no se puede reclasificar).
  await p.$eval(`#presSheet [data-arreglar="${id}"]`, e => e.click());
  await p.$eval('#presSheet [data-arreglar-que="tipo"], #presSheet [data-arreglar-que="fecha"]', e => e.click());
  await p.waitForSelector('#presForm');
};
for (const ancho of [360, 1280]) {
  const p = await abre(true, ancho);
  await p.click('[data-tan-tab="movimientos"]');
  const filas = await p.$$eval('#tanMovs [data-mov]', e => e.map(x => [x.dataset.mov, x.textContent.replace(/\s+/g, ' ')]));
  const f = Object.fromEntries(filas);
  revisa(`[${ancho}] el pago dice la mensualidad que cubrió`, /Pago · Mensualidad.*sep.*y 1 más/i.test(f['pay-1']), f['pay-1']);
  revisa(`[${ancho}] la inscripción sale y no mueve el saldo`, /Pago · Inscripción/.test(f['pay-i']) && /no mueve el saldo/.test(f['pay-i']), f['pay-i']);
  revisa(`[${ancho}] van por fecha`, filas.map(x => x[0]).join() === 'c-oct,c-tor,pay-i,pay-1,c-sep,pay-k', filas.map(x => x[0]).join());
  await p.click('[data-mov="pay-1"]');
  const d = await texto(p, '#presSheet');
  revisa(`[${ancho}] al tocarlo: qué fue, qué cubre y quién lo editó`, /Qué fue ?Mensualidad/.test(d) && /\$700\.00/.test(d) && /\$100\.00/.test(d) && /Mich/.test(d) && /Inscripción → Mensualidad/.test(d) && /Se capturó mal/.test(d), d.slice(0, 500));
  if (process.env.SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path:`${process.env.SHOTS}/pago-${ancho}.png` }); }
  await p.keyboard.press('Escape');
  await edita(p, 'pay-1');
  revisa(`[${ancho}] editar trae marcado lo que es`, await p.getAttribute('[data-que="mensualidad"]', 'aria-checked') === 'true');
  await p.click('[data-que="inscripcion"]');
  const av = await texto(p, '.mov-que-fue');
  revisa(`[${ancho}] avisa qué vuelve a quedar pendiente`, /Deja de cubrir .*Mensualidad.*\$700\.00.*pendiente/.test(av), av);
  const chicos = await p.$$eval('.mov-tipos button', b => b.filter(x => x.getBoundingClientRect().height < 44).length);
  const ancha = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  revisa(`[${ancho}] botones de 44 px y nada se sale`, chicos === 0 && !ancha);
  if (process.env.SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path:`${process.env.SHOTS}/editar-${ancho}.png` }); }
  await p.click('#presForm .pres-primary');
  revisa(`[${ancho}] sin motivo no guarda`, !(await llamadas(p, 'v2_reclassify_payment')).length && /motivo/i.test(await texto(p, '#presForm')));
  await p.fill('#presMotivo', 'Era su inscripción');
  await p.click('#presForm .pres-primary');
  await p.waitForSelector('#presSheet.hidden', { state:'attached' });
  const c = await llamadas(p, 'v2_reclassify_payment');
  revisa(`[${ancho}] manda el cambio una sola vez`, c.length === 1 && c[0].params.payment_id === 'pay-1' && c[0].params.payment_type === 'inscripcion' && c[0].params.payment_date === '2026-09-05' && !(await llamadas(p, 'v2_edit_payment')).length, JSON.stringify(c));
  revisa(`[${ancho}] dice cómo quedó la cuenta`, /inscripción.*Debe \$2,100\.00/.test(await texto(p, '#presToast')));
  await p.close();
}
{
  const p = await abre(true);
  await p.click('[data-tan-tab="movimientos"]');
  await edita(p, 'pay-1'); await p.click('[data-que="otro"]'); await p.fill('#presMotivo', 'Era arbitraje'); await p.click('#presForm .pres-primary');
  revisa('[otro] pide decir qué fue y no borra el motivo', /Escribe qué fue/.test(await texto(p, '#presForm')) && await p.inputValue('#presMotivo') === 'Era arbitraje');
  await p.fill('#presQue', 'Arbitraje'); await p.click('#presForm .pres-primary'); await p.waitForSelector('#presSheet.hidden', { state:'attached' });
  revisa('[otro] manda el concepto', (await llamadas(p, 'v2_reclassify_payment'))[0]?.params.concept === 'Arbitraje');
  await edita(p, 'pay-k');
  revisa('[tienda] un pago de pedido no se cambia aquí y dice dónde', !(await p.$('[data-que]')) && /Pedidos/.test(await texto(p, '#presForm')) && !(await p.$('[data-revertir]')));
  await p.close();
}
/* ---------- La foto en grande ---------- */
{
  const p = await abre(true);
  const r = await p.evaluate(async () => {
    const m = await import('/v2/foto-grande.js'); m.fotosEnGrande(); m.fotosEnGrande();
    const px = c => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"><rect width="60" height="90" fill="${c}"/></svg>`)}`;
    window.__abajo = 0; window.__px = px;
    const li = document.createElement('div'); li.id = 'filaQA'; li.tabIndex = 0; li.onclick = () => window.__abajo++;
    li.innerHTML = `<span id="fQA"${m.fotoAttrs({ path:'x/y.jpg', nombre:'Ana "La 10" <b>' })}><img src="${px('red')}" alt=""></span><span id="sinQA"${m.fotoAttrs({ nombre:'Sin' })}>SF</span>`;
    document.body.prepend(li);
    document.getElementById('fQA').click();
    return { dlg:document.querySelectorAll('#fotoGrande').length, abajo:window.__abajo, nombre:document.querySelector('#fotoGrande p')?.textContent, foco:document.activeElement?.className };
  });
  revisa('[foto] se abre una vez, con su nombre y sin tocar el renglón', r.dlg === 1 && r.abajo === 0 && r.nombre === 'Ana "La 10" <b>' && r.foco === 'fg-x', JSON.stringify(r));
  const arriba = await p.evaluate(() => document.elementFromPoint(195, 422)?.closest('#fotoGrande') != null);
  revisa('[foto] queda encima de todo', arriba);
  if (process.env.SHOTS) await p.screenshot({ path:`${process.env.SHOTS}/foto-grande.png` });
  await p.keyboard.press('Tab');
  revisa('[foto] el teclado no se sale', await p.evaluate(() => !!document.activeElement.closest('#fotoGrande')));
  await p.keyboard.press('Escape');
  revisa('[foto] Escape la cierra y regresa el foco', await p.evaluate(() => !document.getElementById('fotoGrande') && document.activeElement.id === 'filaQA'));
  await p.evaluate(() => document.getElementById('sinQA').click());
  revisa('[foto] sin foto, el renglón hace lo suyo', await p.evaluate(() => !document.getElementById('fotoGrande') && window.__abajo === 1));
  const g = await p.evaluate(async () => {
    const m = await import('/v2/foto-grande.js');
    m.abreFotoGrande({ src:window.__px('red'), path:'a', bucket:'b', firma:async () => window.__px('blue') });
    const antes = document.querySelector('#fotoGrande img').src; await new Promise(r => setTimeout(r, 300));
    const luego = document.querySelector('#fotoGrande img').src; document.querySelector('#fotoGrande').click();
    m.abreFotoGrande({ src:window.__px('red'), path:'a', bucket:'b', firma:async () => { throw new Error('sin red'); } }); await new Promise(r => setTimeout(r, 100));
    const sinRed = document.querySelector('#fotoGrande img').src; document.querySelector('.fg-x').click();
    return { cambia:antes.includes('red') && luego.includes('blue'), sinRed:sinRed.includes('red'), cerrada:!document.getElementById('fotoGrande'), scroll:document.body.style.overflow };
  });
  revisa('[foto] miniatura primero, original después; sin red se queda la miniatura', g.cambia && g.sinRed && g.cerrada && !g.scroll, JSON.stringify(g));
  await p.close();
}
await nav.close(); srv.close();
for (const r of revisiones) console.log(`${r.ok ? 'ok  ' : 'FALLA'} ${r.nombre}${r.ok ? '' : ' — ' + r.detalle}`);
errores.forEach(e => console.log('FALLA ' + e));
const mal = revisiones.filter(r => !r.ok).length + errores.length;
console.log(`${revisiones.length - revisiones.filter(r => !r.ok).length}/${revisiones.length} revisiones`);
process.exit(mal ? 1 : 0);
