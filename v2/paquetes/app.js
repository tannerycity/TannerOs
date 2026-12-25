/* Paquetes del club (h62, 04/11/2026).

   Presidencia: "que tenga un área de porteros... que le ponga clic y ver
   todos los que son porteros"; "en enero vamos a tener 6 paquetes"; "dejes
   listo porque en enero vamos a cambiarles costos de todo".

   Tres pestañas:
     · Porteros: todos (por posición, por paquete o inscritos con Alexis),
       con su paquete y su saldo. Los que no están en la academia, aparte.
     · Precios: el tarifario del club (h142, una sola fuente): los paquetes
       con su precio de hoy, el que viene y el mínimo con beca; los paquetes
       de hermanos, la inscripción y las reglas. /costos sale de aquí.
     · Asignar (Presidencia): ponerle paquete a todos de una vez. Los que
       quedan igual van juntos; los que cambiarían de monto se eligen uno por
       uno. Nada se aplica sin tocar "Aplicar". */
import {bootstrapProtectedShell,rpc,money,$,shellIcon,setShellHealth} from '/v2/shell.js';

const boot=await bootstrapProtectedShell({active:'inicio',title:'Paquetes',marca:['jugadores','dinero','taquilla']});
if(!boot)throw new Error('No access');
const {ctx}=boot;
const org=ctx.organization_id;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pesos=v=>money.format(Number(v||0));
const SOLO_MES=d=>d?new Intl.DateTimeFormat('es-MX',{month:'long'}).format(new Date(`${String(d).slice(0,7)}-01T12:00:00`)):'';
const DIA_UNO=d=>d?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'long',year:'numeric'}).format(new Date(`${String(d).slice(0,7)}-01T12:00:00`)):'';
/* El precio que viene va en grande: el de hoy queda chico abajo (24/12/2026). */
function valorPrecio(k){
  const prox=(k.upcoming||[])[0];
  if(!prox)return k.price==null?'<span class="pq-sin">Sin precio</span>':`${esc(pesos(k.price))}/mes`;
  const hoy=k.price==null?'paquete nuevo':`hoy ${pesos(k.price)}`;
  return `<span class="pq-prox"><b>${esc(pesos(prox.fee))}/mes</b><small>desde ${esc(SOLO_MES(prox.from))} · ${esc(hoy)}</small></span>`;
}
const MES=d=>d?new Intl.DateTimeFormat('es-MX',{month:'long',year:'numeric'}).format(new Date(`${String(d).slice(0,7)}-01T12:00:00`)):'';
const iniciales=n=>String(n||'').split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0]).join('').toUpperCase()||'T';
const flecha='<span class="tan-fila-flecha" aria-hidden="true">›</span>';
const AUD={tanner:'Tanners',baby:'Baby Tanner y T6',porteros:'Porteros'};

let vista=new URLSearchParams(location.search).get('ver')||'porteros';
let porteros=null,catalogo=null,propuesta=null,elegidos=new Set(),hoja=null,academiaPorteros=null;

function detalle(k){
  if(k.audience==='porteros')return k.trainsWithCategory?`${k.goalkeeperDays} días con Alexis + ${k.days-k.goalkeeperDays} con su categoría`:`${k.days} días con Alexis (no entrena con su categoría)`;
  return `${k.days} días con su categoría`;
}
function fila({ico='users',tono='gris',titulo,sub='',valor='',href='',attrs='',extra='',accion=true,avatar=''}){
  const icono=avatar?`<span class="pq-avatar" aria-hidden="true">${esc(avatar)}</span>`:`<span class="tan-fila-ico" data-tono="${tono}">${shellIcon(ico)}</span>`;
  const cuerpo=`${icono}<span class="tan-fila-txt"><strong>${esc(titulo)}</strong>${sub?`<small>${esc(sub)}</small>`:''}</span>${valor?`<span class="tan-fila-valor">${valor}</span>`:''}${extra}${accion&&!extra?flecha:''}`;
  if(href)return `<a class="tan-fila" href="${esc(href)}" ${attrs}>${cuerpo}</a>`;
  if(accion&&!extra)return `<button type="button" class="tan-fila" ${attrs}>${cuerpo}</button>`;
  return `<div class="tan-fila" ${attrs}>${cuerpo}</div>`;
}
const grupoFichas=(...a)=>grupo(...a).replace('class="tan-lista"','class="tan-lista pq-fichas"');
const grupo=(t,filas,pie='')=>filas.length?`<section class="tan-grupo"><h2 class="tan-grupo-tit">${esc(t)}</h2><div class="tan-lista">${filas.join('')}</div>${pie?`<p class="tan-grupo-pie">${pie}</p>`:''}</section>`:'';

/* ---------- Porteros ---------- */
function vistaPorteros(){
  if(!porteros)return '<div class="tos-empty">Cargando porteros…</div>';
  if(!porteros.length)return '<div class="tos-empty">Todavía no hay porteros: márcalos como "Portero" en su ficha o ponles un paquete de porteros.</div>';
  const fil=g=>fila({avatar:iniciales(g.name),titulo:g.name,href:`/tanner/?id=${encodeURIComponent(g.id)}`,
    sub:[g.category,g.packageName||(g.inAcademy?'Entrena con Alexis, sin paquete':'No está con Alexis')].filter(Boolean).join(' · '),
    valor:Number(g.balance)>0?`<b class="pq-debe">Debe ${esc(pesos(g.balance))}</b>`:'<span class="pq-ok">Al corriente</span>'});
  const con=porteros.filter(g=>g.inAcademy||g.package?.startsWith?.('porteros')),sin=porteros.filter(g=>!(g.inAcademy||g.package?.startsWith?.('porteros')));
  /* "Portero + T10" (13/11/2026). Presidencia: los porteros siguen en su
     categoría y además entrenan con Alexis. Inscribirlo en la Academia de
     porteros es un toque: sigue en su categoría y en la lista de ella sale
     "Con porteros" el día que le toca con Alexis. */
  const filSin=g=>academiaPorteros?.id?fila({avatar:iniciales(g.name),titulo:g.name,sub:[g.category,'No está con Alexis'].filter(Boolean).join(' · '),accion:false,
      extra:`<button type="button" class="pq-inscribe" data-inscribe="${esc(g.id)}" data-nombre="${esc(g.name)}">Inscribir con Alexis</button>`}):fil(g);
  const debe=porteros.filter(g=>Number(g.balance)>0).length;
  return `<div class="pq-resumen"><div><b>${porteros.length}</b><span>portero${porteros.length===1?'':'s'}</span></div><div><b>${con.length}</b><span>con Alexis</span></div><div data-tono="${debe?'mal':''}"><b>${debe}</b><span>${debe===1?'debe':'deben'}</span></div></div>
    ${grupo(`Con Alexis · ${con.length}`,con.map(fil))}
    ${academiaPorteros?.id?`<p class="pq-academia">${academiaPorteros.schedule?.days?`${esc(academiaPorteros.schedule.days)}${academiaPorteros.schedule.time?` ${esc(academiaPorteros.schedule.time)}`:''} · `:''}<a href="/operacion/academias/">Horario y lista de Alexis</a></p>`:''}
    ${grupo(`Sin Alexis · ${sin.length}`,sin.map(filSin),sin.length?'Son porteros por posición, pero no entrenan con Alexis. Ofréceles <b>Porteros 4 días</b>: mismo precio que el club.':'')}`;
}

/* ---------- Precios: el tarifario del club (h142) ----------
   Una sola fuente: lo que se edita aquí es lo que cobra el club y lo que ven
   las familias en /costos (sin los precios con beca). */
const nombreDe=code=>(catalogo?.packages||[]).find(k=>k.code===code)?.name||code;
const llevaFamilia=f=>{const c=new Map();(f.members||[]).forEach(m=>c.set(m,(c.get(m)||0)+1));return [...c].map(([m,n])=>`${n>1?`${n} × `:''}${nombreDe(m)}`).join(' + ');};
function vistaTarifario(t){
  if(!t)return '';
  const ins=t.enrollment||{},fam=t.families||[],reglas=t.rules||[],ed=!!catalogo.canEdit;
  const cab=`<div class="pq-tarifario"><div><b>${esc(t.name||'Tarifario')}</b><span>Desde ${esc(MES(t.month))} · es lo que cobra el club y lo que ven las familias</span></div><a href="/costos/" target="_blank" rel="noopener">Ver como familia</a></div>`;
  const familias=grupo(`Paquetes de hermanos · ${fam.length}`,fam.map(f=>fila({ico:'users',tono:'morado',titulo:f.name,
    sub:[llevaFamilia(f),f.individual!=null?`Sin paquete: ${pesos(f.individual)}`:''].filter(Boolean).join(' · '),
    valor:`${esc(pesos(f.fee))}/mes`,attrs:ed?`data-familia="${esc(f.code)}"`:'',accion:ed})),'Aplican para hermanos del mismo núcleo familiar. Otra combinación paga tarifa individual.');
  const inscripcion=grupo('Inscripción',[
    fila({ico:'userPlus',tono:'verde',titulo:'Individual',valor:ins.individual!=null?esc(pesos(ins.individual)):'<span class="pq-sin">Sin precio</span>',attrs:ed?'data-inscripcion="1"':'',accion:ed}),
    fila({ico:'users',tono:'verde',titulo:'Dos hermanos',valor:ins.hermanos!=null?esc(pesos(ins.hermanos)):'<span class="pq-sin">Sin precio</span>',attrs:ed?'data-inscripcion="1"':'',accion:ed})]);
  const rg=grupo('Reglas',reglas.map(r=>fila({ico:r.publica?'book':'shield',tono:r.publica?'gris':'azul',titulo:r.texto,sub:r.publica?'La ven las familias':'Uso interno',accion:false})));
  return {cab,familias,inscripcion,rg};
}
/* Misión "Tu tarifario" (24/12/2026): marcador con cuántos precios faltan y un
   solo botón grande al siguiente. Los paquetes van como fichas grandes. */
function misionTarifario(cat){
  const ks=(cat?.packages||[]).filter(k=>k.active!==false),ins=cat?.tariff?.enrollment||{};
  const retos=ks.map(k=>({tipo:'precio',code:k.code,nombre:k.name,listo:k.price!=null||(k.upcoming||[]).length>0}));
  if(cat?.tariff)retos.push({tipo:'inscripcion',nombre:'la inscripción',listo:ins.individual!=null});
  const listos=retos.filter(r=>r.listo).length;
  return {retos,listos,total:retos.length,siguiente:retos.find(r=>!r.listo)||null};
}
function marcadorTarifario(){
  if(!catalogo?.canEdit)return '';
  const m=misionTarifario(catalogo);if(!m.total)return '';
  const barra=m.retos.map(r=>`<i data-estado="${r.listo?'hecho':r===m.siguiente?'siguiente':'pendiente'}"></i>`).join('');
  const sig=m.siguiente;
  return `<section class="pq-mision" aria-label="Misión: tu tarifario">
    <div class="juego-nivel"><span class="juego-nivel-ico" aria-hidden="true">${shellIcon(sig?'star':'trophy')}</span>
      <div><small>MISIÓN</small><strong>${sig?'Tu tarifario':'Tarifario completo'}</strong></div>
      <div class="juego-puntos"><strong>${m.listos}/${m.total}</strong><small>CON PRECIO</small></div></div>
    <div class="juego-barra" role="img" aria-label="${m.listos} de ${m.total} con precio">${barra}</div>
    ${sig?`<button type="button" class="juego-boton" ${sig.tipo==='precio'?`data-precio="${esc(sig.code)}"`:'data-inscripcion="1"'}><span class="juego-boton-ico" aria-hidden="true">${shellIcon('play')}</span><span><small>SIGUIENTE RETO</small><strong>Ponle precio a ${esc(sig.nombre)}</strong></span></button>`
      :'<p class="juego-lema">Todo tiene precio. Toca cualquier ficha para cambiarlo desde el mes que tú digas.</p>'}
  </section>`;
}
function vistaPrecios(){
  if(!catalogo)return '<div class="tos-empty">Cargando precios…</div>';
  const ks=catalogo.packages||[];
  if(!ks.length)return '<div class="tos-empty">Este club todavía no tiene paquetes.</div>';
  const tf=vistaTarifario(catalogo.tariff);
  const out=['tanner','baby','porteros'].map(a=>grupoFichas(AUD[a],ks.filter(k=>k.audience===a).map(k=>{
    const beca=k.tariffScholarshipMin??k.scholarshipMin;
    const sub=[detalle(k),`${k.players} Tanner${k.players===1?'':'s'}`,beca!=null?`Con beca, mínimo ${pesos(beca)}`:'',k.public===false?'No sale en /costos':''].filter(Boolean).join(' · ');
    return fila({ico:a==='porteros'?'shield':a==='baby'?'star':'users',tono:a==='porteros'?'azul':a==='baby'?'naranja':'verde',titulo:k.name,sub,
      valor:valorPrecio(k),attrs:catalogo.canEdit?`data-precio="${esc(k.code)}"`:'',accion:!!catalogo.canEdit});
  }))).join('');
  const fechas=ks.flatMap(k=>(k.upcoming||[]).map(u=>String(u.from).slice(0,10))).sort();
  const aviso=fechas.length?`<p class="pq-aviso" role="status">Los precios nuevos entran solos el <b>${esc(DIA_UNO(fechas[0]))}</b>. No tienes que hacer nada.</p>`:'';
  return marcadorTarifario()+(tf?tf.cab:'')+aviso+out+`<p class="tan-grupo-pie pq-nota">${catalogo.canEdit?'Toca un paquete para ponerle precio nuevo desde el mes que tú digas. ':''}El precio nuevo cuenta desde el cobro de ese mes; lo ya cobrado no cambia. Las becas se descuentan solas del precio y nunca salen en /costos.</p>`
    +(tf?tf.familias+tf.inscripcion+tf.rg:'');
}

/* ---------- Asignar ---------- */
const cambia=x=>x.fee!=null&&Math.abs(Number(x.fee)-Number(x.current||0))>0.004;
function vistaAsignar(){
  if(!catalogo?.canEdit)return '<div class="tos-empty">Sólo Presidencia asigna paquetes.</div>';
  if(!propuesta)return '<div class="tos-empty">Armando la propuesta…</div>';
  const pend=propuesta.filter(x=>!x.alreadySet);
  const igual=pend.filter(x=>!x.blocked&&!cambia(x)),cambian=pend.filter(x=>!x.blocked&&cambia(x)),no=pend.filter(x=>x.blocked),ya=propuesta.filter(x=>x.alreadySet);
  const filaIgual=x=>fila({avatar:iniciales(x.name),titulo:x.name,sub:`${x.category} · ${x.packageName}${Number(x.discount)>0?` − beca ${pesos(x.discount)}`:''}`,valor:`${esc(pesos(x.fee))}`,accion:false});
  const filaCambia=x=>{
    const sube=Number(x.fee)>Number(x.current||0),on=elegidos.has(x.playerId);
    return `<label class="tan-fila pq-check"><input type="checkbox" data-elige="${esc(x.playerId)}"${on?' checked':''}><span class="tan-fila-txt"><strong>${esc(x.name)}</strong><small>${esc(`${x.category} · ${x.packageName}${Number(x.discount)>0?` − beca ${pesos(x.discount)}`:''}`)}</small></span><span class="pq-cambio" data-sube="${sube?1:0}"><s>${esc(pesos(x.current))}</s> ${esc(pesos(x.fee))}</span></label>`;
  };
  const n=igual.length+elegidos.size;
  return `<p class="pq-intro">Cada Tanner queda en su paquete y sus becas se descuentan solas. <b>Cuenta desde el próximo cobro</b>; lo ya cobrado no cambia.</p>
    ${grupo(`Quedan igual · ${igual.length}`,igual.map(filaIgual),igual.length?'Pagan lo mismo que hoy: sólo quedan ordenados.':'')}
    ${grupo(`Cambiaría lo que pagan · ${cambian.length}`,cambian.map(filaCambia),cambian.length?'Pagan distinto al precio de su paquete y no tienen beca registrada que lo explique. Marca sólo los que sí deben cambiar; los demás se quedan como están hasta que les registres su beca.':'')}
    ${grupo(`No se pueden todavía · ${no.length}`,no.map(x=>fila({avatar:iniciales(x.name),titulo:x.name,sub:`${x.category||'Sin categoría'} · ${x.blocked}`,accion:false})))}
    ${ya.length?`<p class="tan-grupo-pie pq-nota">${ya.length} ya tienen paquete.</p>`:''}
    ${n?`<div class="pq-aplicar"><label>Motivo<textarea id="pqMotivo" rows="2" maxlength="300" placeholder="Ej. Paquetes 2026: ordenamos cuotas y becas"></textarea></label><div id="pqError" class="pres-error hidden" role="alert"></div><button type="button" class="pres-primary" id="pqAplicar">Poner paquete a ${n} Tanner${n===1?'':'s'}</button></div>`:''}`;
}

/* ---------- Pantalla ---------- */
function pinta(){
  const tabs=[['porteros','Porteros'],['precios','Precios']].concat(catalogo?.canEdit?[['asignar','Asignar']]:[]);
  // Mientras carga no se sabe si es Presidencia: no se le cambia la pestaña.
  if(catalogo&&!tabs.some(t=>t[0]===vista))vista='porteros';
  if(!catalogo&&vista==='asignar')tabs.push(['asignar','Asignar']);
  const cuerpo=vista==='porteros'?vistaPorteros():vista==='precios'?vistaPrecios():vistaAsignar();
  $('pqBody').innerHTML=`<div class="pres-seg pq-tabs" role="tablist" style="grid-template-columns:repeat(${tabs.length},1fr)">${tabs.map(([v,l])=>`<button type="button" role="tab" aria-checked="${v===vista}" aria-selected="${v===vista}" data-vista="${v}">${l}</button>`).join('')}</div><div class="pq-cuerpo">${cuerpo}</div>`;
}
async function carga(){
  const [p,c,a]=await Promise.all([rpc('v2_goalkeepers',{organization_id:org}).catch(()=>[]),rpc('v2_club_packages',{organization_id:org}).catch(()=>null),rpc('v2_academies',{organization_id:org}).catch(()=>[])]);
  academiaPorteros=(a||[]).find(x=>x.academy_type==='goalkeeper'&&x.status==='active')||null;
  porteros=p||[];catalogo=c||{packages:[],canEdit:false};
  if(catalogo.canEdit&&vista==='asignar')await cargaPropuesta();
  const debe=porteros.filter(g=>Number(g.balance)>0).length;
  setShellHealth(debe?{state:'attention',label:`${debe} portero${debe===1?'':'s'} con saldo`}:{state:'ok',label:'Todo en orden'});
  pinta();
}
async function cargaPropuesta(){propuesta=await rpc('v2_package_proposal',{organization_id:org}).catch(()=>[]);}

document.addEventListener('click',async e=>{
  const t=e.target.closest?.('[data-vista]');if(!t)return;
  vista=t.dataset.vista;history.replaceState(null,'',`?ver=${vista}`);
  if(vista==='asignar'&&!propuesta){pinta();await cargaPropuesta();}
  pinta();
});
document.addEventListener('change',e=>{
  const c=e.target.closest?.('[data-elige]');if(!c)return;
  if(c.checked)elegidos.add(c.dataset.elige);else elegidos.delete(c.dataset.elige);
  const motivo=$('pqMotivo')?.value||'';pinta();if($('pqMotivo'))$('pqMotivo').value=motivo;
});
document.addEventListener('click',async e=>{
  const b=e.target.closest?.('#pqAplicar');if(!b)return;
  const motivo=String($('pqMotivo')?.value||'').trim(),err=$('pqError');
  if(motivo.length<5){err.textContent='Escribe el motivo (al menos 5 letras): queda en el registro de cada Tanner.';err.classList.remove('hidden');return;}
  const items=propuesta.filter(x=>!x.alreadySet&&!x.blocked&&(!cambia(x)||elegidos.has(x.playerId))).map(x=>({playerId:x.playerId,package:x.package}));
  b.disabled=true;b.textContent='Aplicando…';
  try{
    const r=await rpc('v2_apply_package_proposal',{organization_id:org,items,reason:motivo});
    elegidos.clear();propuesta=null;await carga();await cargaPropuesta();pinta();
    avisar(`Listo: ${r?.applied??items.length} Tanners con paquete. Cuenta desde el próximo cobro.`);
  }catch(x){b.disabled=false;b.textContent='Reintentar';err.textContent=String(x?.message||'No se pudo aplicar. Intenta de nuevo.').replace(/^.*?:\s*/,'');err.classList.remove('hidden');}
});

/* ---------- Hoja: precio nuevo ---------- */
function asegurarHoja(){
  if($('presSheet'))return;
  document.body.insertAdjacentHTML('beforeend','<div id="presBackdrop" class="pres-backdrop hidden"></div><section id="presSheet" class="pres-sheet hidden" role="dialog" aria-modal="true" aria-labelledby="presTitle"><div class="pres-grab" aria-hidden="true"></div><div id="presBody"></div></section>');
  $('presBackdrop').addEventListener('click',()=>{if(!hoja?.enviando)cerrar();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&hoja&&!hoja.enviando)cerrar();});
}
function cerrar(){hoja=null;$('presSheet')?.classList.add('hidden');$('presBackdrop')?.classList.add('hidden');document.body.style.overflow='';}
function meses(){
  const out=[],h=new Date();
  for(let i=1;i<=12;i++){const d=new Date(h.getFullYear(),h.getMonth()+i,1);out.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`);}
  return out;
}
function pintaHoja(){
  const k=(catalogo?.packages||[]).find(x=>x.code===hoja.code);if(!k)return;
  const ms=meses();if(!hoja.desde)hoja.desde=ms.find(m=>m.endsWith('-01-01'))||ms[0];
  $('presBody').innerHTML=`<header class="pres-head"><div><h2 id="presTitle">${esc(k.name)}</h2><p>${esc(detalle(k))}</p></div><button type="button" class="pres-close" data-cerrar aria-label="Cerrar">×</button></header>
    <form id="pqForm" class="pres-form">
      <div class="pres-cuota"><span>Hoy cuesta</span><b>${k.price==null?'Sin precio':esc(pesos(k.price))}</b></div>
      <div class="pres-row"><label>Precio nuevo<input id="pqPrecio" type="number" inputmode="decimal" min="0" step="1" value="${esc(hoja.precio??'')}" placeholder="$ al mes"></label>
      <label>Desde<select id="pqDesde">${ms.map(m=>`<option value="${m}"${m===hoja.desde?' selected':''}>${esc(MES(m))}</option>`).join('')}</select></label></div>
      <label>Precio con beca (mínimo)<input id="pqBeca" type="number" inputmode="decimal" min="0" step="1" value="${esc(hoja.beca??(k.tariffScholarshipMin??k.scholarshipMin??''))}" placeholder="$ lo mínimo con beca"></label>
      <p class="pres-nota">Lo toman solos los ${k.players} Tanner${k.players===1?'':'s'} de este paquete desde el cobro de ese mes, menos sus becas. Lo ya cobrado no cambia. El precio con beca es de uso interno: no sale en /costos.</p>
      <label>Nota (opcional)<input id="pqNota" type="text" maxlength="200" placeholder="Ej. Precios 2027" value="${esc(hoja.nota||'')}"></label>
      ${hoja.error?`<div class="pres-error" role="alert">${esc(hoja.error)}</div>`:''}
      <button type="submit" class="pres-primary"${hoja.enviando?' disabled':''}>${hoja.enviando?'Un momento…':'Guardar precio'}</button></form>`;
  $('presBody').querySelector('[data-cerrar]').addEventListener('click',()=>{if(!hoja?.enviando)cerrar();});
  $('pqForm').addEventListener('submit',guardaPrecio);
}
async function guardaPrecio(ev){
  ev.preventDefault();if(!hoja||hoja.enviando)return;
  hoja.precio=$('pqPrecio').value;hoja.desde=$('pqDesde').value;hoja.nota=$('pqNota').value;hoja.beca=$('pqBeca').value;hoja.error='';
  const v=Number(hoja.precio),b=String(hoja.beca).trim()===''?null:Number(hoja.beca);
  if(String(hoja.precio).trim()===''||!(v>=0)){hoja.error='Escribe el precio (puede ser 0).';pintaHoja();return;}
  if(b!=null&&!(b>=0&&b<=v)){hoja.error='El precio con beca va de $0 al precio público.';pintaHoja();return;}
  hoja.enviando=true;pintaHoja();
  try{
    catalogo=await rpc('v2_set_package_price',{organization_id:org,package_code:hoja.code,monthly_fee:v,effective_from:hoja.desde,note:hoja.nota||null,scholarship_min_fee:b});
    const t=`${(catalogo.packages||[]).find(x=>x.code===hoja.code)?.name||'Paquete'}: ${pesos(v)} desde ${MES(hoja.desde)}.`;
    cerrar();propuesta=null;pinta();avisar(t);
  }catch(x){hoja.enviando=false;hoja.error=String(x?.message||'No se pudo guardar.').replace(/^.*?:\s*/,'');pintaHoja();}
}
document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-precio]');if(!b||!catalogo?.canEdit)return;
  asegurarHoja();hoja={code:b.dataset.precio,enviando:false,error:''};pintaHoja();
  $('presSheet').classList.remove('hidden');$('presBackdrop').classList.remove('hidden');document.body.style.overflow='hidden';
  setTimeout(()=>{if(!$('presBody').contains(document.activeElement))$('pqPrecio')?.focus();},60);
});
/* ---------- Hojas del tarifario: hermanos e inscripción ---------- */
function abreHoja(h){asegurarHoja();hoja=h;pintaHojaTarifa();$('presSheet').classList.remove('hidden');$('presBackdrop').classList.remove('hidden');document.body.style.overflow='hidden';setTimeout(()=>{const body=$('presBody');if(!body.contains(document.activeElement))body.querySelector('input')?.focus();},60);}
function pintaHojaTarifa(){
  const t=catalogo.tariff||{},f=hoja.tipo==='familia'?(t.families||[]).find(x=>x.code===hoja.code):null,ins=t.enrollment||{};
  const titulo=f?f.name:'Inscripción',sub=f?llevaFamilia(f):'Lo que paga una familia al inscribir';
  const campos=f?`<div class="pres-cuota"><span>Sin paquete pagarían</span><b>${f.individual!=null?esc(pesos(f.individual)):'—'}</b></div>
      <label>Nombre<input id="pqfNombre" type="text" maxlength="80" value="${esc(hoja.nombre??f.name)}"></label>
      <label>Precio del paquete al mes<input id="pqfPrecio" type="number" inputmode="decimal" min="0" step="1" value="${esc(hoja.precio??f.fee)}"></label>`
    :`<div class="pres-row"><label>Individual<input id="pqiInd" type="number" inputmode="decimal" min="0" step="1" value="${esc(hoja.ind??ins.individual??'')}"></label>
      <label>Dos hermanos<input id="pqiHer" type="number" inputmode="decimal" min="0" step="1" value="${esc(hoja.her??ins.hermanos??'')}"></label></div>`;
  $('presBody').innerHTML=`<header class="pres-head"><div><h2 id="presTitle">${esc(titulo)}</h2><p>${esc(sub)}</p></div><button type="button" class="pres-close" data-cerrar aria-label="Cerrar">×</button></header>
    <form id="pqtForm" class="pres-form">${campos}
      <p class="pres-nota">Sale así en /costos desde que guardas. No cambia ningún cobro ya hecho.</p>
      ${hoja.error?`<div class="pres-error" role="alert">${esc(hoja.error)}</div>`:''}
      <button type="submit" class="pres-primary"${hoja.enviando?' disabled':''}>${hoja.enviando?'Un momento…':'Guardar'}</button></form>`;
  $('presBody').querySelector('[data-cerrar]').addEventListener('click',()=>{if(!hoja?.enviando)cerrar();});
  $('pqtForm').addEventListener('submit',guardaTarifa);
}
async function guardaTarifa(ev){
  ev.preventDefault();if(!hoja||hoja.enviando)return;hoja.error='';
  const t=catalogo.tariff||{},num=v=>String(v??'').trim()===''?null:Number(v);let cambio,aviso;
  if(hoja.tipo==='familia'){
    hoja.nombre=$('pqfNombre').value;hoja.precio=$('pqfPrecio').value;const v=num(hoja.precio);
    if(!String(hoja.nombre).trim()){hoja.error='Ponle nombre al paquete.';pintaHojaTarifa();return;}
    if(v==null||!(v>=0)||!Number.isInteger(v)){hoja.error='El precio va en pesos enteros.';pintaHojaTarifa();return;}
    cambio={familias:(t.families||[]).map(f=>({code:f.code,name:f.code===hoja.code?hoja.nombre.trim():f.name,members:f.members,fee:f.code===hoja.code?v:Number(f.fee)}))};
    aviso=`${hoja.nombre.trim()}: ${pesos(v)} al mes.`;
  }else{
    hoja.ind=$('pqiInd').value;hoja.her=$('pqiHer').value;const i=num(hoja.ind),h=num(hoja.her);
    if(i==null||!(i>=0)||!Number.isInteger(i)){hoja.error='Escribe la inscripción individual en pesos enteros.';pintaHojaTarifa();return;}
    if(h!=null&&(!(h>=0)||!Number.isInteger(h))){hoja.error='La de dos hermanos va en pesos enteros.';pintaHojaTarifa();return;}
    cambio={inscripcion:{individual:i,hermanos:h}};aviso=`Inscripción: ${pesos(i)}${h!=null?` · dos hermanos ${pesos(h)}`:''}.`;
  }
  hoja.enviando=true;pintaHojaTarifa();
  try{catalogo=await rpc('v2_save_tariff',{organization_id:org,tariff:cambio});cerrar();pinta();avisar(aviso);}
  catch(x){hoja.enviando=false;hoja.error=String(x?.message||'No se pudo guardar.').replace(/^.*?:\s*/,'');pintaHojaTarifa();}
}
document.addEventListener('click',e=>{
  if(!catalogo?.canEdit)return;
  const f=e.target.closest?.('[data-familia]'),i=e.target.closest?.('[data-inscripcion]');
  if(f)abreHoja({tipo:'familia',code:f.dataset.familia,enviando:false,error:''});
  else if(i)abreHoja({tipo:'inscripcion',enviando:false,error:''});
});
function avisar(t){
  let el=$('presToast');
  if(!el){document.body.insertAdjacentHTML('beforeend','<div id="presToast" class="pres-toast" role="status"></div>');el=$('presToast');}
  el.textContent=t;el.classList.add('visible');clearTimeout(avisar.t);avisar.t=setTimeout(()=>el.classList.remove('visible'),4200);
}

pinta();
await carga();

/* Inscribir con Alexis desde la lista de Porteros (13/11/2026). */
document.addEventListener('click',async e=>{
  const ins=e.target.closest('[data-inscribe]');
  if(ins){
    const ok=await window.tosConfirm({kicker:'PORTEROS',title:`¿Inscribir a ${ins.dataset.nombre} con Alexis?`,message:'Sigue en su categoría. En la lista de ella saldrá "Con porteros" el día que le toque con Alexis.',confirmText:'Sí, inscribir'});
    if(!ok)return;
    ins.disabled=true;ins.textContent='Inscribiendo…';
    try{await rpc('v2_enroll_academy',{organization_id:org,academy_id:academiaPorteros.id,player_id:ins.dataset.inscribe,starts_on:null,agreed_fee:null,notes:'Portero: entrena con su categoría y con la academia'});
      porteros=await rpc('v2_goalkeepers',{organization_id:org}).catch(()=>porteros);pinta();}
    catch(err){ins.disabled=false;ins.textContent='Inscribir con Alexis';await window.tosAlert({kicker:'PORTEROS',title:'No se pudo inscribir',message:/already enrolled/i.test(err?.message||'')?'Ya estaba inscrito.':/Not authorized/i.test(err?.message||'')?'Tu usuario no puede inscribir porteros.':(err?.message||String(err))});}
    return;
  }
});
