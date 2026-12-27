/* UNA PANTALLA QUE NO ARRANCA SE REPARA SOLA (26/12/2026).
 * Presidencia: "no puedo entrar a ninguna pantalla más que al inicio"; en
 * privado sí abría. Un archivo guardado en el teléfono, dañado o de otra
 * versión, mataba la pantalla en cada visita. Contra la construcción real, con
 * el service worker y el cliente de verdad (sólo la API es simulada):
 *   · lo dañado que ya traía el teléfono se tira al actualizarse sw.js;
 *   · guardado de otra versión, o con una página en vez de código: se repara;
 *   · guardado que no contesta: se va a la red;
 *   · el servidor bloquea un archivo en la primera carga: se repara; siempre: se dice, sin
 *     recargar en círculo;
 *   · la sesión nunca se pierde. */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { construir } from './construir.mjs';
const REPO=path.resolve(new URL('..',import.meta.url).pathname),RAIZ=fs.mkdtempSync(path.join(os.tmpdir(),'rescate-'));construir(RAIZ);
const T={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
let swViejo=null,red=0;
// 'primera': el bloqueo dura toda la primera carga de la pantalla, la pida las veces que la pida el navegador.
let primera=false,paginas=0;const bloquea=new Map();
const V=JSON.parse(fs.readFileSync(path.join(REPO,'vercel.json')));
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(/\?v=/.test(q.url))red++;if(p==='/sw.js'&&swViejo){r.writeHead(200,{'content-type':'text/javascript'});return r.end(swViejo)}if(p==='/jugadores/'&&primera&&++paginas>1){primera=false;bloquea.clear()}if(bloquea.has(p)){const n=bloquea.get(p);if(n>0){bloquea.set(p,n-1);r.writeHead(403,{'content-type':'text/html','cache-control':'no-store'});return r.end('<!doctype html>Security Checkpoint')}}const busca=p=>{for(const c of [p,p+'/index.html',p+'index.html']){const f=path.join(RAIZ,c);if(fs.existsSync(f)&&fs.statSync(f).isFile())return f}};
 let f=busca(p);if(!f){for(const w of V.rewrites||[]){if(w.has)continue;const re=new RegExp('^'+w.source.replace(/:(\w+)\*/g,'(?<$1>.*)').replace(/:(\w+)/g,'(?<$1>[^/]+)')+'$');const m=p.match(re);if(m){f=busca(w.destination.split('?')[0].replace(/:(\w+)\*?/g,(_,k)=>m.groups?.[k]||''));if(f)break}}}
 if(!f){r.writeHead(404);return r.end('no')}const csp=V.headers[0].headers.find(h=>/Content-Security/.test(h.key)).value;
 r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream','content-security-policy':csp,'cache-control':f.endsWith('.html')?'no-store':'public,max-age=31536000,immutable'});r.end(fs.readFileSync(f))});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const B='http://127.0.0.1:'+srv.address().port;
const nav=await chromium.launch({executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium',args:['--no-sandbox']});
const rev=[];const revisa=(n,ok,d='')=>rev.push({n,ok,d});
async function telefono(){const c=await nav.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const cods=[...new Set([...fs.readFileSync(path.join(REPO,'v2/shell.js'),'utf8').matchAll(/code:'([a-z_-]+)'/g)].map(m=>m[1]))];
 const mods=cods.map(m=>({module_code:m,enabled:true,can_read:true,can_write:true}));
 await c.route(/supabase\.co/,async r=>{const u=r.request().url(),h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};if(r.request().method()==='OPTIONS')return r.fulfill({status:200,headers:h});
  const n=u.split('/').pop().split('?')[0];if(n==='v2_players'&&c.pidio)c.pidio();let d=null;if(n==='v2_my_context')d=[{user_id:'u1',display_name:'Prueba',organization_id:'o1',organization_name:'Club',role:'Presidencia',is_owner:true}];else if(n==='v2_my_navigation')d=mods;else if(n==='v2_my_modules')d=[{module_code:'players',enabled:true,can_read:true,can_write:true}];else if(n==='user')d={id:'u1',aud:'authenticated',role:'authenticated',email:'a@a.a',app_metadata:{},user_metadata:{}};
  await new Promise(x=>setTimeout(x,90));return r.fulfill({status:200,headers:h,contentType:'application/json',body:JSON.stringify(d)})});
 await c.addInitScript(()=>{const e=Math.floor(Date.now()/1000)+3000,b=o=>btoa(JSON.stringify(o)).replace(/=+$/,'');if(!localStorage.getItem('sb-pacnegivzgxpanphrnwp-auth-token'))localStorage.setItem('sb-pacnegivzgxpanphrnwp-auth-token',JSON.stringify({access_token:b({alg:'HS256',typ:'JWT'})+'.'+b({sub:'u1',exp:e,role:'authenticated'})+'.x',refresh_token:'r',token_type:'bearer',expires_in:3000,expires_at:e,user:{id:'u1',aud:'authenticated',email:'a@a.a',app_metadata:{},user_metadata:{}}}))});
 const p=await c.newPage();p.cargas=0;p.on('framenavigated',f=>{if(f===p.mainFrame()&&/jugadores/.test(f.url()))p.cargas++});
 let datos=0;c.pidio=()=>datos++;const abrio=p.abrio=async ms=>{for(let i=0;i<ms/50;i++){if(datos)return true;await p.waitForTimeout(50)}return false};p.limpia=()=>{datos=0};
 p.home=async()=>{await p.goto(B+'/');await p.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:8000}).catch(()=>{})};
 p.visita=async(ms=6000)=>{await p.home();p.cargas=0;p.limpia();await p.goto(B+'/jugadores/',{waitUntil:'commit'});return abrio(ms)};
 p.sesion=()=>p.evaluate(()=>!!localStorage.getItem('sb-pacnegivzgxpanphrnwp-auth-token'));
 p.dana=(cuerpo,tipo,cache)=>p.evaluate(async([cuerpo,tipo,cache])=>{const src=document.querySelector('script[type=module][src*="jugadores/app"]').src;const nom=cache||(await caches.keys()).find(k=>/archivos/.test(k));await (await caches.open(nom)).put(src,new Response(cuerpo,{headers:{'content-type':tipo}}));return nom},[cuerpo,tipo,cache]);
 return p}
const MALO='import {noExiste} from "/v2/shell.js";';
{ // El teléfono ya traía la versión anterior del service worker con un archivo dañado.
 const p=await telefono();
 swViejo=fs.readFileSync(path.join(RAIZ,'sw.js'),'utf8').replace('tanneros-archivos-v2','tanneros-archivos-v1');
 await p.visita();await p.visita();await p.dana(MALO,'text/javascript','tanneros-archivos-v1');
 swViejo=null;await p.home();await p.evaluate(async()=>{await (await navigator.serviceWorker.ready).update()});
 const fuera=await p.waitForFunction(async()=>!(await caches.keys()).includes('tanneros-archivos-v1'),null,{timeout:6000}).then(()=>true,()=>false);
 revisa('[actualizar] se tira lo guardado de antes',fuera);
 revisa('[actualizar] la pantalla abre sin recargar',await p.visita()&&p.cargas===1,`cargas ${p.cargas}`);
 revisa('[actualizar] la sesión sigue',await p.sesion());await p.context().close();
}
{
 const p=await telefono();await p.visita();
 revisa('[sano] abre a la primera',await p.visita()&&p.cargas===1,`cargas ${p.cargas}`);
 await p.waitForTimeout(600);red=0;await p.visita();revisa('[sano] usa lo guardado, no lo vuelve a bajar',red===0,`bajó ${red}`);
 await p.dana(MALO,'text/javascript');
 revisa('[otra versión] se repara sola con una recarga',await p.visita()&&p.cargas===2,`cargas ${p.cargas}`);
 revisa('[otra versión] la siguiente visita abre a la primera',await p.visita()&&p.cargas===1,`cargas ${p.cargas}`);
 revisa('[otra versión] la sesión sigue',await p.sesion());
 await p.dana('<!doctype html>Security Checkpoint','text/html');
 revisa('[página guardada como código] ni la usa',await p.visita()&&p.cargas===1,`cargas ${p.cargas}`);await p.context().close();
}
for(const n of ['primera carga','siempre']){const una=n==='primera carga';
 const p=await telefono();await p.home();bloquea.set('/v2/jugadores/app.js',999);primera=una;paginas=0;
 const abre=await p.visita(una?6000:2500);
 if(una)revisa('[bloqueo primera carga] se repara sola',abre&&p.cargas===2,`abre ${abre}, cargas ${p.cargas}`);
 else{revisa('[bloqueo siempre] lo dice y no recarga en círculo',!abre&&p.cargas===2&&await p.isVisible('#tosRescate'),`cargas ${p.cargas}`);
  bloquea.clear();p.limpia();await p.click('#tosRescate button',{timeout:2000}).catch(()=>{});
  revisa('[bloqueo siempre] Reintentar la abre cuando ya se puede',await p.abrio(6000))}
 bloquea.clear();primera=false;await p.context().close();
}
{ // El guardado del teléfono no contesta.
 const p=await telefono();swViejo='const _m=Cache.prototype.match;Cache.prototype.match=function(q){return /jugadores/.test(q.url||q)?new Promise(()=>{}):_m.apply(this,arguments)};\n'+fs.readFileSync(path.join(RAIZ,'sw.js'),'utf8');
 await p.home();revisa('[guardado trabado] abre por la red',await p.visita(6000));swViejo=null;await p.context().close();
}
await nav.close();srv.close();fs.rmSync(RAIZ,{recursive:true,force:true});
for(const x of rev)console.log(`${x.ok?'OK  ':'FALLA'} ${x.n}${x.ok?'':' · '+x.d}`);
console.log(`${rev.filter(x=>x.ok).length}/${rev.length}`);process.exit(rev.every(x=>x.ok)?0:1);
