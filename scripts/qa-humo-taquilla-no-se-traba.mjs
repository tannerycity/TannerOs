/* TAQUILLA NO SE TRABA (26/12/2026).
 * Presidencia: "si quiero entrar a distintas pantallas, se traba".
 * Levanta /v2/taquilla/ REAL con datos simulados del tamaño del club (106
 * Tanners, 438 pagos) y revisa:
 *   · con una consulta lenta o caída, las pestañas salen y Cobrar abre;
 *   · la caja caída se dice y se reintenta a un toque;
 *   · Revisar dibuja de 40 en 40, sin perder los totales ni el buscador;
 *   · /taquilla/?ver=concilia sí abre Revisar. */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const RAIZ = process.env.RAIZ || path.resolve(new URL('..', import.meta.url).pathname);
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(RAIZ,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(fs.readFileSync(f))});
async function abre(nav,{lento={},falla={},url=''}={}){
 const c=await nav.newContext({viewport:{width:390,height:844}});const p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.addInitScript(({lento,falla})=>{
  window.__ll=[];window.__lt=[];try{new PerformanceObserver(l=>l.getEntries().forEach(e=>__lt.push([Math.round(e.startTime),Math.round(e.duration)]))).observe({type:'longtask',buffered:true})}catch{}
  const hoy=new Date().toISOString().slice(0,10),N=106,nom=i=>'Tanner Prueba '+i;
  const nav=['cobranza','contabilidad','taquilla','jugadores','tienda','inicio','calendario','asistencia'].map(c=>({module_code:c,enabled:true,can_read:true,can_write:true}));
  const pl=[...Array(N)].map((_,i)=>({player_id:'p'+i,player_name:nom(i),base_monthly_fee:850}));
  const concil=[...Array(438)].map((_,i)=>({paymentId:'x'+i,playerId:'p'+i%N,playerName:nom(i%N),family:'Familia '+i,amount:850,expectedAmount:850,status:i<60?'pending':'approved',legacyApproved:i>300,method:['cash','transfer','card'][i%3],concept:'Mensualidad',period:'2026-12-01',date:hoy,createdAt:hoy+'T12:00:00Z',registeredBy:'Zul',history:[{from:null,to:'pending',at:hoy+'T12:00:00Z',by:'Zul'}]}));
  const R={v2_my_context:[{user_id:'u1',display_name:'Prueba',organization_id:'o1',organization_name:'Club',role:'Presidencia',is_owner:true}],v2_my_navigation:nav,
   v2_cashier_snapshot:{businessDate:hoy,incomeTotal:3800,expenseTotal:500,netTotal:3300,expectedCash:2350,methods:[{method:'Efectivo',income:1100,expense:500,net:600,incomeCount:1,expenseCount:1}],movements:[...Array(60)].map((_,i)=>({id:'m'+i,date:hoy,type:i%4?'income':'expense',who:nom(i),playerName:nom(i),amount:850,method:'Efectivo',category:'Mensualidad',concept:'Mensualidad',status:'posted',registeredBy:'Zul'})),canViewLedger:true,cash:{expected:2350,countDate:hoy,countAmount:1750}},
   v2_open_receivables:pl.map(p=>({id:'r'+p.player_id,player_id:p.player_id,balance_due:850,charge_type:'monthly_fee',billing_period:'2026-12-01'})),v2_orders_to_collect:[],v2_payments_to_reconcile:{rows:concil,summary:{pending:60,pendingAmount:51000,legacyApproved:137},canApprove:true,seesEverything:true},v2_payment_details:{},
   v2_billing_players:pl,v2_can_correct:true,v2_agreements_overview:[],v2_collection_board:{players:pl.map((p,i)=>({playerId:p.player_id,name:p.player_name,state:i%2?'vencido':'al_dia',overdue:i%2?850:0,upcoming:0}))},
   v2_collection_amounts:{billingPeriod:'2026-12-01',summary:{},rows:pl.map(p=>({playerId:p.player_id,name:p.player_name,categoryName:'T10',outstanding:850,finalFee:850}))},v2_club_config:{name:'Club',whatsapp:'0'},v2_online_payments:{enabled:true,items:[],resumen:{}},v2_expected_today:[],v2_my_cash_day:{rows:[]}};
  window.__fakeSupabase={auth:{getSession:async()=>({data:{session:{user:{id:'u1'}}}}),getUser:async()=>({data:{user:{id:'u1'}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
   rpc:async(n)=>{__ll.push([Math.round(performance.now()),n]);await new Promise(r=>setTimeout(r,lento[n]??lento['*']??90));if((window.__falla||falla)[n])return{data:null,error:{message:'Failed to fetch'}};return{data:structuredClone(R[n]??null),error:null}},
   from:()=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:null}),then(r){r({data:[]})}}),functions:{invoke:async()=>({data:{}})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}};
 },{lento,falla});
 await p.route('**/v2/supabase-client.js*',r=>r.fulfill({contentType:'text/javascript',body:'export function createClient(){return window.__fakeSupabase}'}));
 await p.route('**/v2/photo-cache.js*',r=>r.fulfill({contentType:'text/javascript',body:'export async function getSignedPhotoUrls(){return {}}export async function getSignedPhotoUrl(){return null}export async function getRawSignedPhotoUrl(){return null}export async function clearPhotoCache(){}export function forgetPhoto(){}'}));
 await p.route(/^https?:\/\/(?!127)/,r=>r.abort());
 await p.goto(`http://127.0.0.1:${srv.address().port}/v2/taquilla/${url}`,{waitUntil:'commit'});
 return p}

await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const nav=await chromium.launch({executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium',args:['--no-sandbox']});
const rev=[];const revisa=(n,ok,d='')=>rev.push({n,ok,d});
const sale=(p,s,ms=3500)=>p.waitForSelector(s,{timeout:ms}).then(()=>true,()=>false);
const cuantas=p=>p.locator('#conciliaList .cc').count();
for(const [n,o] of [['caja lenta',{lento:{v2_cashier_snapshot:9000}}],['acuerdos lentos',{lento:{v2_agreements_overview:9000}}],['adeudos lentos',{lento:{v2_open_receivables:9000}}],['caja caída',{falla:{v2_cashier_snapshot:1}}]]){
 const p=await abre(nav,o);
 revisa(`[${n}] las pestañas salen`,await sale(p,'#verTabs [data-vista="concilia"]'));
 await p.click('#verTabs [data-vista="montos"]',{timeout:2000}).catch(()=>{});
 revisa(`[${n}] Cuotas abre`,await sale(p,'#montosList .monto-card'));
 await p.click('#openCollect',{timeout:2000}).catch(()=>{});
 revisa(`[${n}] Cobrar abre`,await sale(p,'#collectModal:not(.hidden)'));
 if(n==='caja caída'){
  await p.keyboard.press('Escape');
  revisa('[caja caída] se dice y ofrece reintentar',await sale(p,'#cutMessage .caja-reintenta'));
  await p.evaluate(()=>{window.__falla={}});await p.click('.caja-reintenta',{timeout:2000}).catch(()=>{});
  await p.waitForTimeout(400);
  revisa('[caja caída] al reintentar entra la caja y se quita el aviso',await p.isHidden('#cutMessage')&&/3,800/.test(await p.textContent('#incomeDay')));
 }
 revisa(`[${n}] sin errores`,!p.errs.length,p.errs.join('|'));
 await p.context().close();
}
{
 const p=await abre(nav,{url:'?ver=concilia'});
 revisa('[enlace] ?ver=concilia abre Revisar',await sale(p,'#conciliaPanel:not(.hidden) #conciliaList .cc'));
 if(await p.isHidden('#conciliaPanel'))await p.click('#verTabs [data-vista="concilia"]');
 revisa('[revisar] dibuja 40 de 60',await cuantas(p)===40,String(await cuantas(p)));
 revisa('[revisar] el día cuenta los 60',/60 cobros/.test(await p.textContent('#conciliaList')));
 revisa('[revisar] aprobar en bloque cuenta los 60',/los 60 que cuadran/.test(await p.textContent('#conciliaBloque')));
 await p.click('[data-concilia-mas]',{timeout:2000}).catch(()=>{});
 revisa('[revisar] Ver más trae el resto y se quita',await cuantas(p)===60&&!await p.locator('[data-concilia-mas]').count());
 await p.fill('#conciliaSearch','Prueba 55');await p.waitForTimeout(400);
 revisa('[revisar] el buscador encuentra lo que no estaba dibujado',await cuantas(p)===1,String(await cuantas(p)));
 await p.click('#conciliaSearchClear');await p.click('#conciliaPanel [data-concilia-filter="historial"]');await p.waitForTimeout(200);
 revisa('[revisar] el historial también va de 40 en 40',await cuantas(p)===40,String(await cuantas(p)));
 revisa('[revisar] sin errores',!p.errs.length,p.errs.join('|'));
}
await nav.close();srv.close();
for(const x of rev)console.log(`${x.ok?'OK  ':'FALLA'} ${x.n}${x.ok?'':' · '+x.d}`);
console.log(`${rev.filter(x=>x.ok).length}/${rev.length}`);
process.exit(rev.every(x=>x.ok)?0:1);
