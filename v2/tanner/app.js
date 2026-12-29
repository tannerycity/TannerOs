import {supabase,bootstrapProtectedShell,rpc,money,$,moduleAccess,setShellHealth,shellIcon} from '/v2/shell.js';
import { nombreDelClub } from '/v2/club.js';
import {getSignedPhotoUrl} from '/v2/photo-cache.js';
import {estadoDeImagen} from '/v2/permiso-de-imagen.js';
import {abrirCobro,folioTexto,esCuentaCompartida} from '/v2/cobro/hoja.js';
import {montaCobranza} from '/v2/tanner/cobranza.js';
import {montaCorte} from '/v2/tanner/corte.js';
import {seccionParches} from '/v2/parches/parches.js';
import {amable as amableFicha,montaPerfil} from '/v2/tanner/perfil.js';
import {montaDeportivo} from '/v2/tanner/deportivo.js?v=20261228b';
import {desglosePago,cargoDeLinea} from '/v2/tanner/pago-desglose.js';
import {debe as seDebe,resumenMes,estadoCargo,seleccionRapida,totalSeleccion,maximoMover,validaMover,MOTIVOS_CONDONAR,MOTIVOS_MOVER} from '/v2/tanner/mes.js';
import {repartoMayorCompleto,repartoIgual,sumaPartes,ahorro,validaReparto,nombreSugerido,deudaFamilia,ordenMayorPrimero} from '/v2/tanner/familia.js';

// La pantalla única del Tanner (23/12/2026): su cuenta, su expediente y lo
// deportivo. La abre quien ve Jugadores, Cobranza o Contabilidad; cada quien ve
// sus pestañas. Se entra con 'inicio' (que el shell exceptúa) y
// el permiso real lo impone el RPC, que exige billing o accounting (desde n2).
const boot=await bootstrapProtectedShell({active:'inicio',title:'Tanner',marca:['jugadores','dinero','taquilla']});
if(!boot)throw new Error('No access');
const {ctx,navigation}=boot;
const can=(code,write=false)=>moduleAccess(navigation,code,write);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const playerId=new URLSearchParams(location.search).get('id');
// Lo que hace falta para cobrar aquí (cargos con id, pedidos, folios). Si no
// carga, la pantalla sigue siendo el estado de cuenta de siempre.
let cobro=null;
// Qué fue cada pago, qué cubre y quién lo corrigió (h164), por id.
let pagos=new Map();
// El expediente (v2_player_profile): sólo lo carga quien puede ver Jugadores.
let perfil=null;
// Su historia y hermanos, las becas con su detalle y las que pidió la familia.
let historia=null,becas=[],solicitudes=[];
// Su familia (h159): con quién paga junto y cuánto le toca a cada uno.
let familia=null;
const puedeCobrar=()=>!!cobro?.canCollect;
const cobranza=montaCobranza({rpc,org:ctx.organization_id,playerId,money,esc,shellIcon,
  datos:()=>({estado:ultimo,cobro}),recarga:()=>render(),avisar:t=>avisar(t),club:()=>nombreDelClub(ctx)});

const corte=montaCorte({rpc,org:ctx.organization_id,playerId,money,esc,
  datos:()=>({estado:ultimo,cobro}),cargos:()=>cargosAbiertos().filter(c=>c.saldo>0),recarga:()=>render(),avisar:t=>avisar(t),amable:e=>amable(e),club:()=>nombreDelClub(ctx)});

const ficha=montaPerfil({rpc,org:ctx.organization_id,playerId,esc,fila:o=>fila(o),grupo:(...a)=>grupo(...a),fmtDate:d=>fmtDate(d),docLabel:t=>docLabel(t),
  supabase,ctx,money,fotoGrande:()=>fotoGrande(),club:()=>nombreDelClub(ctx),datos:()=>({estado:ultimo,perfil,historia,solicitudes,paquete:paq}),recarga:()=>render(),avisar:t=>avisar(t)});
const deportivo=montaDeportivo({rpc,ctx,org:ctx.organization_id,playerId,esc,fila:o=>fila(o),grupo:(...a)=>grupo(...a),fmtDate:d=>fmtDate(d),
  datos:()=>({perfil,historia}),puedeEvaluar:()=>ficha.permisos().evaluar&&perfil?.player?.status==='active',asistencia:()=>ficha.permisos().asistencia,
  avisar:t=>avisar(t),amable:e=>amableFicha(e),irA:u=>{location.href=u;},muestra:()=>eligePestana('deportivo')});
// Qué puede editar se pregunta una vez; el primer pintado lo espera.
const permisosFicha=can('jugadores')?ficha.carga():Promise.resolve();

const CHARGE_LABEL={monthly_fee:'Mensualidad',late_fee:'Recargo',academy_fee:'Academia',registration:'Inscripción',uniform:'Uniforme',parking_pass:'Gafete',other:'Otro cargo'};
const DOC_LABEL={birth_certificate:'Acta de nacimiento',curp:'CURP',studies:'Constancia de estudios',photo:'Fotografía',id:'Identificación'};
const STATUS_LABEL={active:'Activo',withdrawn:'Baja',paused:'En pausa',archived:'Archivado'};
const chargeLabel=t=>CHARGE_LABEL[t]||'Cargo';
// Un cargo suelto se llama por su concepto ("Torneo"), no "Otro cargo".
const tituloCargo=m=>`${m.subtype==='other'&&m.concept?m.concept:chargeLabel(m.subtype)}${m.period?` · ${fmtDate(m.period).replace(/^\d+ /,'')}`:''}`;
const METODO_PAGO={cash:'Efectivo',transfer:'Transferencia',card:'Tarjeta',deposit:'Depósito',other:'Otro'};
const docLabel=t=>DOC_LABEL[t]||String(t||'').replace(/_/g,' ');

function fmtDate(value){
  if(!value)return '';
  const d=new Date(`${String(value).slice(0,10)}T12:00:00`);
  if(Number.isNaN(d.getTime()))return String(value);
  return new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric'}).format(d);
}
function initials(p){
  return [p.first_name,p.last_name].filter(Boolean).map(s=>String(s).trim()[0]||'').join('').toUpperCase().slice(0,2)||'T';
}
// Una foto por Tanner: se firma sola, sin lote, y se prefiere la miniatura.
async function signPhoto(p){
  const path=p.photo_thumb_path||p.photo_path;
  if(!path)return '';
  try{
    return await getSignedPhotoUrl(supabase,p.photo_bucket||'tanneros-private',path)||'';
  }catch(e){return '';}
}

// La foto completa, sólo cuando alguien la pide. Las que vienen del sistema
// anterior todavía no están en el bucket: traen la imagen adentro.
async function fotoGrande(){
  const j=perfil?.player,p=ultimo?.player||{},path=j?.photoPath||p.photo_path;
  if(path){try{return await getSignedPhotoUrl(supabase,j?.photoBucket||p.photo_bucket||'tanneros-private',path)||'';}catch(e){return '';}}
  const vieja=String(j?.legacyPhotoData||'').trim();
  return /^(data:image\/|https?:\/\/)/i.test(vieja)?vieja:'';
}
const cara=(p,url)=>url?`<img src="${esc(url)}" alt="">`:`<b aria-hidden="true">${esc(initials(p))}</b>`;

function headBlock(p,photoUrl){
  const name=[p.first_name,p.last_name].filter(Boolean).join(' ');
  const chips=[];
  if(p.category)chips.push(`<span class="tan-chip">${esc(p.category)}</span>`);
  chips.push(`<span class="tan-chip" ${p.status!=='active'?'data-tone="off"':''}>${esc(STATUS_LABEL[p.status]||p.status||'')}</span>`);
  if(p.jersey_number)chips.push(`<span class="tan-chip">#${esc(p.jersey_number)}</span>`);
  if(paq?.package)chips.push(`<span class="tan-chip" data-tone="paquete">${esc(paq.package.name)}</span>`);
  // La fecha de ingreso al club que capturó Presidencia manda. La primera
  // inscripción sólo cubre mientras no haya una: en los migrados es el día de
  // la migración, no el día en que entraron.
  const desde=p.joined_at||p.enrolled_on;
  if(desde)chips.push(`<span class="tan-chip">En el club desde ${esc(fmtDate(desde))}</span>`);
  const dorsal=p.jersey_number?`<span class="tan-dorsal" aria-hidden="true">${esc(p.jersey_number)}</span>`:'';
  // Lo único que un profe tiene que saber antes de tomarle una foto.
  const img=perfil?.player&&estadoDeImagen(perfil.player);
  if(img&&!img.publicable)chips.push(`<span class="tan-chip" data-tone="alerta">${esc(img.corto)}</span>`);
  const foto=perfil?.player
    ?`<button type="button" class="tan-face" data-pf="foto" aria-label="${ficha.permisos().cancha?'Ver o cambiar la foto':'Ver la foto'}">${cara(p,photoUrl)}</button>`
    :`<div class="tan-face">${cara(p,photoUrl)}</div>`;
  return `<section class="tan-head">${dorsal}${foto}<div class="tan-id"><h1>${esc(name)}</h1><div class="tan-meta">${chips.join('')}</div></div></section>`;
}

function balanceBlock(data){
  const s=data.summary||{},p=data.player||{};
  const saldo=Number(s.balance||0),aFavor=Number(s.credit_available||0),retenido=Number(s.credit_held||0);
  // Un saldo a favor no es deuda: se muestra como tal en vez de "$0".
  const neto=saldo>0?saldo:aFavor>0?-aFavor:0;
  const state=saldo>0?'due':aFavor>0?'credit':'clear';
  const titulo=saldo>0?'Saldo pendiente':aFavor>0?'Saldo a favor':'Sin adeudo';
  const cifra=money.format(Math.abs(neto));
  // Los cuadritos por concepto sólo cuando no hay tarjetero "Por mes": si no,
  // dicen dos veces lo mismo (04/11/2026).
  const hayMeses=(data.ledger||[]).some(m=>m.kind==='charge'&&m.period);
  const partes=hayMeses?'':(s.by_type||[]).map(t=>`<div class="tan-split-item"><span>${esc(chargeLabel(t.type))}</span><b>${money.format(Number(t.pending||0))}</b></div>`).join('');
  const sub=saldo>0
    ? `${(s.by_type||[]).length} concepto${(s.by_type||[]).length===1?'':'s'}${s.oldest_due?` · el más antiguo desde ${fmtDate(s.oldest_due)}`:''}`
    : aFavor>0?'Pagado por adelantado, se aplicará al próximo cargo':'Todo al corriente';

  // Como un contacto del iPhone (22/12/2026, Presidencia: "¿cómo lo hacemos
  // estilo Apple?"): una acción grande y tres chicas. Lo ocasional queda a un
  // toque, adentro de Enviar o de Ajustar.
  const op=cobranza.opciones(),rapidas=[];
  const cobrar=puedeCobrar()?`<button type="button" class="tan-btn" data-kind="pay" data-cobrar="${saldo>0?'todo':''}">${shellIcon('cashier')}<span>${saldo>0?`Cobrar ${money.format(saldo)}`:'Cobrar'}</span></button>`:'';
  if(data.canAdjust&&saldo>0)rapidas.push(rapida('list','Corte','data-corte aria-label="Hacer corte"'));
  rapidas.push(rapida('chat','Enviar',op.whatsapp?'data-wa-menu aria-haspopup="dialog"':'data-enviar-edo'));
  if(opcionesDeAjuste(data).length)rapidas.push(rapida('settings','Ajustar','data-ajustes aria-haspopup="dialog"'));

  // Explica de dónde sale un saldo que parece no cuadrar tras un cobro.
  const notas=[];
  if(aFavor>0&&saldo>0&&!data.canAdjust)notas.push({t:`${money.format(aFavor)} a favor sin aplicar`,d:'Hay un pago con saldo sobrante que todavía no cubre ningún cargo abierto.'});
  if(retenido>0)notas.push({t:`${money.format(retenido)} de crédito retenido`,d:'Pago migrado que requiere conciliación manual antes de aplicarse.'});
  const notasHtml=notas.map(n=>`<div class="tan-note"><span class="tan-dot" style="background:oklab(from #d9e9ec max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:oklab(from #0c5163 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">${shellIcon('wallet')}</span><span><strong>${esc(n.t)}</strong><span>${esc(n.d)}</span></span></div>`).join('');

  return `<section class="tan-balance" data-state="${state}"><div class="tan-balance-top"><span>${titulo}</span><strong>${cifra}</strong><small>${esc(sub)}</small>${partes?`<div class="tan-split">${partes}</div>`:''}${notasHtml}</div><div class="tan-actions">${cobrar}<div class="tan-rapidas">${rapidas.join('')}</div></div></section>`;
}

// Un saldo corriente negativo es dinero a favor del Tanner, no un número roto.
function saldoTexto(v){
  if(v>0.004)return `saldo ${money.format(v)}`;
  if(v<-0.004)return `${money.format(Math.abs(v))} a favor`;
  return 'al corriente';
}
// Tarjetero por mes: la pregunta "¿de qué meses debe este niño?" no se contesta
// leyendo movimientos uno por uno. Se arma agrupando los cargos que ya trae el
// estado de cuenta, sin pedirle nada más al servidor.
function monthsBlock(data){
  const hoy=new Date().toISOString().slice(0,10);
  const meses=new Map();
  (data.ledger||[]).filter(m=>m.kind==='charge'&&m.period).forEach(m=>{
    const k=String(m.period).slice(0,7);
    const acc=meses.get(k)||{key:k,cargado:0,saldo:0,vence:'',conceptos:[]};
    acc.cargado+=Number(m.amount||0);
    acc.saldo+=Number(m.charge_balance||0);
    if(m.date&&String(m.date)>acc.vence)acc.vence=String(m.date).slice(0,10);
    if(Number(m.charge_balance||0)>0)acc.conceptos.push({l:chargeLabel(m.subtype),v:Number(m.charge_balance||0)});
    meses.set(k,acc);
  });
  const filas=[...meses.values()].sort((a,b)=>b.key.localeCompare(a.key));
  if(!filas.length)return '';
  const conSaldo=filas.filter(f=>f.saldo>0.004);
  const nombre=k=>{
    const d=new Date(`${k}-01T12:00:00`);
    return Number.isNaN(d.getTime())?k:new Intl.DateTimeFormat('es-MX',{month:'short'}).format(d).replace('.','');
  };
  const cards=filas.map(f=>{
    const debe=f.saldo>0.004,vencido=debe&&f.vence&&f.vence<hoy;
    const estado=!debe?'pagado':vencido?'vencido':'pendiente';
    const quitado=!debe&&f.cargado<0.005; // perdonado o corregido completo: nadie lo pagó
    const pie=quitado?'No se cobra':!debe?'Pagado':vencido?'Vencido':'Por vencer';
    const cifra=debe?money.format(f.saldo):money.format(f.cargado);
    const titulo=debe?`Debe ${money.format(f.saldo)} de ${[...new Set(f.conceptos.sort((a,b)=>b.v-a.v).map(c=>c.l))].join(' y ').toLowerCase()||'mensualidad'}`:quitado?'No se cobra':`Pagado · ${money.format(f.cargado)}`;
    // Cada mes se toca y abre su detalle (23/12/2026): cuándo se pagó, con
    // qué, qué se condonó; y desde ahí se cobra, se condona o se mueve un pago.
    const anio=f.key.slice(0,4)!==String(new Date().getFullYear())?`<small>${esc(f.key.slice(0,4))}</small>`:'';
    return `<button type="button" class="tan-mes" data-state="${estado}" data-mes="${esc(f.key)}" aria-haspopup="dialog" title="${esc(titulo)} · tocar para ver el detalle"><span class="tan-mes-nom">${esc(nombre(f.key))}</span><b>${cifra}</b><span class="tan-mes-pie">${pie}</span>${anio}</button>`;
  }).join('');
  const resumen=conSaldo.length
    ? `debe ${conSaldo.length} mes${conSaldo.length===1?'':'es'}`
    : 'sin meses pendientes';
  return `<section class="tan-section"><div class="tan-section-head"><h2>Por mes</h2><span>${esc(resumen)}</span></div><div class="tan-meses">${cards}</div></section>`;
}

/* ===== Paquete familiar (h159, 23/12/2026) =====
   Presidencia: "a mí se me hace más fácil que paguen por familia... que le
   pongamos cuánto paga cada niño y así ya nosotros decidimos". Arriba de los
   meses: con quién paga, cuánto le toca a cada uno y lo que deben juntos, con
   un solo botón para cobrarle a la familia (el cobro ya junta a los hermanos).
   Si tiene hermanos y nadie ha armado la familia, se sugiere. */
const primerNombre=n=>String(n||'').trim().split(/\s+/)[0]||'';
function familiaBlock(){
  const f=familia?.family;
  if(!f){
    const herm=(familia?.candidates||[]).filter(c=>c.id!==playerId&&!c.otherFamily);
    if(!familia?.canEdit||!herm.length)return '';
    return `<section class="tan-section fam-sugiere"><div class="fam-sugiere-txt"><strong>¿Paga junto con ${esc(herm.map(c=>primerNombre(c.name)).join(' y '))}?</strong><span>Arma su paquete familiar: un precio para los hermanos y un solo recargo si pagan tarde.</span></div><button type="button" class="fam-btn" data-familia="abrir">Armar paquete familiar</button></section>`;
  }
  const deuda=deudaFamilia(f.members);
  const filas=ordenMayorPrimero(f.members||[]).map(m=>{
    const yo=m.id===playerId,debe=Number(m.balance)>0.004;
    const quien=yo?`<strong>${esc(m.name)}</strong>`:`<a href="/tanner/?id=${encodeURIComponent(m.id)}">${esc(m.name)}</a>`;
    return `<li${yo?' data-yo':''}>${famCara(m)}<span class="fam-quien">${quien}<small>${esc([m.category,yo?'este Tanner':''].filter(Boolean).join(' · '))}</small></span><span class="fam-parte">${money.format(Number(m.share))}<small>al mes</small></span><b class="fam-debe"${debe?' data-debe':''}>${debe?`debe ${money.format(Number(m.balance))}`:'al corriente'}</b></li>`;
  }).join('');
  const cobrar=deuda>0&&puedeCobrar()?`<button type="button" class="tan-btn" data-kind="pay" data-cobrar="todo">${shellIcon('cashier')}<span>Cobrar a la familia ${money.format(deuda)}</span></button>`:'';
  const editar=familia.canEdit?`<button type="button" class="fam-btn" data-familia="abrir">Cambiar reparto</button>`:'';
  return `<section class="tan-section fam-card"><div class="tan-section-head"><h2>${esc(f.name)}</h2><span>${esc(f.packageName||'Precio especial')}</span></div>
    <div class="fam-marcador"><div><span>Pagan juntos</span><strong>${money.format(Number(f.total))}</strong><small>al mes</small></div><div${deuda>0?' data-debe':''}><span>La familia debe</span><strong>${money.format(deuda)}</strong><small>${deuda>0?'entre todos':'todo al corriente'}</small></div></div>
    <ul class="fam-lista">${filas}</ul>${cobrar||editar?`<div class="fam-acciones">${cobrar}${editar}</div>`:''}</section>`;
}

// Un pago que se cobró junto con otros (inscripción + mensualidad...) lleva
// el folio del cobro: así se sabe que fue un solo dinero.
function folioDe(m){
  const t=cobro?.tickets?.[m.id||m.ref_id];
  if(!t)return '';
  return ` · Folio ${esc(folioTexto(t.folio))}${Number(t.parts)>1?` (${t.parts} partes)`:''}`;
}
// Un mes que no cuadra con la cuota casi siempre es proporcional: empezó a
// pagar a medio mes. Se dice ahí mismo ("$493 de Luis Reyes", 08/11/2026).
function proporcional(m,p){
  const ini=p?.billing_start;
  if(m.subtype!=='monthly_fee'||!m.period||!ini||Number(ini.slice(8,10))<=1)return '';
  if(String(m.period).slice(0,7)!==String(ini).slice(0,7))return '';
  const d=new Date(`${ini}T12:00:00`);
  return ` · proporcional: empezó el ${new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short'}).format(d).replace('.','')}`;
}
/* El historial con el corte contable (h147). El 1 de agosto el club cerró el
   saldo a favor de pagos anteriores: sin ese renglón, el saldo de Movimientos y
   del PDF salía menor a lo que de verdad se debe. Los renglones vienen del más
   nuevo al más viejo; de esa fecha en adelante el saldo ya incluye el cierre. */
function historial(data){
  const rows=(data.ledger||[]).filter(m=>m.kind!=='payment'||m.status==='posted');
  const cierre=Number(data.summary?.closed_credit||0),dia=String(data.summary?.closed_on||'');
  if(!(cierre>0.004)||!dia)return rows;
  const despues=rows.filter(m=>String(m.date)>=dia).map(m=>({...m,running_balance:Number(m.running_balance||0)+cierre}));
  const antes=rows.filter(m=>String(m.date)<dia);
  return [...despues,{kind:'closing',date:dia,amount:cierre,running_balance:Number(antes[0]?.running_balance||0)+cierre},...antes];
}
/* Qué fue un pago (h164). Presidencia: "no puedo saber qué le puse, si fue
   inscripción o mensualidad". Si está en su cuenta, manda lo que cubre; si no
   (inscripción, uniforme, torneo), su concepto. */
const TIPO_PAGO={mensualidad:'Mensualidad',inscripcion:'Inscripción',uniforme:'Uniforme o tienda',torneo:'Torneo',academia:'Academia',curso:'Curso',otro:'Otro'};
const TIPOS_PAGO=['mensualidad','inscripcion','uniforme','torneo','otro'];
const cubrePago=c=>tituloCargo({subtype:c.type,concept:c.concept,period:c.period});
const aFavorDe=d=>d?.inAccount?Math.max(0,Math.round((Number(d.amount)-(d.covers||[]).reduce((s,c)=>s+Number(c.amount),0))*100)/100):0;
function tituloPago(d){
  if(!d)return 'Pago recibido';
  if(!d.inAccount)return `Pago · ${d.type==='otro'?(d.concept||'Otro'):TIPO_PAGO[d.type]}`;
  // Primero la mensualidad que cubre: el recargo es lo de menos.
  const cs=[...(d.covers||[])].sort((a,b)=>(a.type==='late_fee')-(b.type==='late_fee'));
  return `Pago · ${cs.length?cubrePago(cs[0])+(cs.length>1?` y ${cs.length-1} más`:''):TIPO_PAGO[d.type]}`;
}
// Los pagos que no son de su cuenta también se ven, sin mover el saldo.
function conPagosAparte(rows){
  const vistos=new Set(rows.map(m=>m.id||m.ref_id));
  const aparte=[...pagos.values()].filter(d=>!d.inAccount&&!vistos.has(d.id)&&Number(d.amount)>0)
    .map(d=>({id:d.id,kind:'payment',status:'posted',aparte:true,date:d.date,amount:-Number(d.amount),method:d.method,reference:d.reference,concept:d.concept}));
  if(!aparte.length)return rows;
  const out=[...rows];
  for(const a of aparte){const i=out.findIndex(m=>String(m.date).slice(0,10)<=String(a.date).slice(0,10));out.splice(i<0?out.length:i,0,a);}
  return out;
}
const movDe=id=>conPagosAparte(ultimo?.ledger||[]).find(x=>(x.id||x.ref_id)===id);
// Lo que se ve al tocar un pago: cómo se registró, qué cubre y quién lo corrigió.
function detallePago(d){
  if(!d)return '';
  const favor=aFavorDe(d),renglon=(t,v)=>`<div><dt>${esc(t)}</dt><dd>${v}</dd></div>`;
  const cubre=(d.covers||[]).map(c=>`<span>${esc(cubrePago(c))} <b>${money.format(Number(c.amount))}</b></span>`).join('')+(favor>0?`<span>Quedó sin usar <b>${money.format(favor)}</b></span>`:'');
  const cambios=(d.edits||[]).map(e=>{
    const a=e.before||{},b=e.after||{},que=[];
    if(a.type&&b.type&&a.type!==b.type)que.push(`${TIPO_PAGO[a.type]||a.type} → ${TIPO_PAGO[b.type]||b.type}`);
    if(a.date&&b.date&&a.date!==b.date)que.push(`${fmtDate(a.date)} → ${fmtDate(b.date)}`);
    if(b.method&&a.method!==b.method)que.push(METODO_PAGO[b.method]||b.method);
    if(a.amount!=null&&b.amount!=null&&Number(a.amount)!==Number(b.amount))que.push(`${money.format(Number(a.amount))} → ${money.format(Number(b.amount))}`);
    return `<li><b>${esc(e.by||'El sistema')}</b> · ${esc(fmtDate(e.at))}${que.length?`<span>${esc(que.join(' · '))}</span>`:''}${e.reason?`<span>“${esc(e.reason)}”</span>`:''}</li>`;
  }).join('');
  return `<dl class="mov-que">${renglon('Qué fue',esc(TIPO_PAGO[d.type]||'Otro')+(d.concept&&d.concept!==TIPO_PAGO[d.type]?`<small>${esc(d.concept)}</small>`:''))}${d.inAccount?renglon('Cubre',cubre||'Nada todavía'):renglon('En su cuenta','No mueve su saldo')}</dl>${cambios?`<div class="mov-cambios"><strong>Quién lo editó</strong><ul>${cambios}</ul></div>`:''}`;
}
// Un movimiento en palabras: lo mismo en el renglón que en su detalle.
function leeMovimiento(m,jugador){
  const monto=Number(m.amount||0),cargo=m.kind==='charge';
  const titulo=cargo?tituloCargo(m):tituloPago(pagos.get(m.id||m.ref_id));
  const detalle=cargo
    ? `${fmtDate(m.date)}${m.charge_balance>0?` · quedan ${money.format(Number(m.charge_balance))}`:m.status==='waived'?' · ya no se cobra':' · liquidado'}${proporcional(m,jugador)}`
    : `${fmtDate(m.date)}${m.method?` · ${esc(METODO_PAGO[m.method]||m.method)}`:''}${m.reference&&m.reference!==METODO_PAGO[m.method]?` · ${esc(m.reference)}`:''}${folioDe(m)}`;
  return {monto,cargo,titulo,detalle};
}
function ledgerBlock(data){
  const rows=conPagosAparte(historial(data));
  if(!rows.length)return '';
  const html=rows.map(m=>{
    if(m.kind==='closing')return `<div class="tan-mov" data-kind="closing"><span class="tan-dot">${shellIcon('settings')}</span><span class="tan-mov-body"><strong>Corte contable</strong><span>${fmtDate(m.date)} · se cerró el saldo a favor anterior</span></span><span class="tan-mov-nums"><b>+${money.format(m.amount)}</b><span>${saldoTexto(m.running_balance)}</span></span></div>`;
    const {monto,cargo,titulo,detalle}=leeMovimiento(m,data.player),id=m.id||m.ref_id;
    const cuerpo=`<span class="tan-dot">${shellIcon(cargo?'ledger':'check')}</span><span class="tan-mov-body"><strong>${esc(titulo)}</strong><span>${detalle}</span></span><span class="tan-mov-nums"><b>${cargo?'+':'−'}${money.format(Math.abs(monto))}</b><span>${m.aparte?'no mueve el saldo':saldoTexto(Number(m.running_balance||0))}</span></span>`;
    const tipo=`class="tan-mov" data-kind="${cargo?'charge':'payment'}"`;
    return id?`<button type="button" ${tipo} data-mov="${esc(id)}" aria-haspopup="dialog">${cuerpo}${shellIcon('chevronRight')}</button>`:`<div ${tipo}>${cuerpo}</div>`;
  }).join('');
  return `<section class="tan-section"><div class="tan-section-head"><h2>Movimientos</h2><span>${rows.filter(m=>m.kind!=='closing').length} en total</span></div><div class="tan-ledger">${html}</div></section>`;
}

/* En la hoja del pago: a qué se fue cada peso, con su color por tipo. */

// Sólo quien puede ver el libro puede preguntar por su autor. A quien no, ni
// se le enseña el botón: un botón que siempre falla es peor que no tenerlo.
const puedeAuditar=can('taquilla')||can('contabilidad');

/* ¿Quién cobró este pago, de verdad?

   `collected_by_name` se teclea y no prueba nada; `created_by_user_id` es la
   cuenta desde la que se guardó y no se puede teclear. v2_movement_audit
   devuelve las dos por separado, y el detalle dice cuándo no coinciden. */
async function quienLoCobro(id){
  const esta=hoja;let html;
  try{
    const a=await rpc('v2_movement_audit',{organization_id:ctx.organization_id,movement_id:id});
    const cuenta=a?.audited?.account||'—';
    const rol=a?.audited?.role?` · ${a.audited.role}`:'';
    const escrito=a?.declared?.name;
    const lineas=[`Se guardó desde la cuenta ${cuenta}${rol}`];
    if(a?.audited?.at)lineas.push(`El ${fmtDate(a.audited.at)}`);
    if(escrito)lineas.push(`${a.declared.label||'Cobró'} (texto escrito a mano): ${escrito}`);
    if(a?.declared?.counterparty)lineas.push(`Pagador (texto): ${a.declared.counterparty}`);
    if(a?.audited?.reconciledByAccount)lineas.push(`Conciliado por: ${a.audited.reconciledByAccount}`);
    if(a?.declaredDiffersFromAccount)lineas.push('Ojo: el nombre escrito no es la cuenta que lo guardó.');
    html=`<span class="tan-audit-detalle${a?.declaredDiffersFromAccount?' alerta':''}">${lineas.map(l=>`<span>${esc(l)}</span>`).join('')}</span>`;
  }catch(err){html='<span class="tan-audit-detalle">No se pudo ver quién lo cobró.</span>';}
  // Si ya cerró o abrió otro movimiento, la respuesta llega tarde y no se pinta.
  if(hoja===esta&&$('movQuien'))$('movQuien').innerHTML=html;
}

/* ===== Cambios al saldo (sólo en pantalla) =====
   Quién ajustó qué, cuándo y por qué: descuentos, condonaciones, cargos que
   agregó Presidencia y pagos revertidos. Es información interna: NO va en el
   PDF que se le manda a la familia (pedido de Presidencia, 06/10/2026). */
let cambios=null,fotoActual='';
const TIPO_CAMBIO={discount:'Descuento',waiver:'Condonación',correction:'Corrección',late_fee_waiver:'Recargo perdonado',benefit:'Apoyo'};
function cambiosBlock(){
  if(!Array.isArray(cambios)||!cambios.length)return '';
  const fecha=v=>v?new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(v)):'';
  const filas=cambios.map(c=>{
    const titulo=c.kind==='adjustment'?`${TIPO_CAMBIO[c.type]||'Ajuste'} · ${c.concept||chargeLabel(c.chargeType)}`
      :c.kind==='charge_added'?`Cargo agregado · ${c.concept||''}`
      :`Pago revertido${c.paymentDate?` del ${fmtDate(c.paymentDate)}`:''}`;
    const signo=c.kind==='charge_added'?'+':'−';
    return `<div class="tan-mov" data-kind="cambio"><span class="tan-dot">${shellIcon('settings')}</span><span class="tan-mov-body"><strong>${esc(titulo)}</strong><span>${esc(fecha(c.at))}${c.by?` · ${esc(c.by)}`:''}</span>${c.reason?`<span class="tan-motivo">“${esc(c.reason)}”</span>`:''}</span><span class="tan-mov-nums"><b>${signo}${money.format(Math.abs(Number(c.amount||0)))}</b></span></div>`;
  }).join('');
  return `<section class="tan-section tan-cambios"><div class="tan-section-head"><h2>Cambios al saldo</h2><span>Sólo interno · no sale en el PDF</span></div><div class="tan-ledger">${filas}</div></section>`;
}
async function cargaCambios(){
  try{cambios=await rpc('v2_player_change_history',{organization_id:ctx.organization_id,player_id:playerId});}catch(e){cambios=null;return;}
  const caja=$('tanCambios');if(caja)caja.innerHTML=cambiosBlock();
}

/* ===== Estado de cuenta para la familia: PDF y WhatsApp =====
   Lo que se le manda al papá: saldo, qué meses debe y sus movimientos. Nada
   interno (ni quién cobró, ni el historial de cambios, ni motivos). En el
   teléfono se comparte el PDF directo (WhatsApp, correo...) con la hoja de
   compartir del sistema; donde no se puede, se descarga y se abre WhatsApp
   con el resumen escrito. */
async function generaPdf(data){
  const {jsPDF}=await import('/vendor/jspdf.mjs');
  const doc=new jsPDF({unit:'pt',format:'letter'});
  const ancho=doc.internal.pageSize.getWidth(),alto=doc.internal.pageSize.getHeight(),m=40;
  let y=m;
  const p=data.player||{},s=data.summary||{};
  const nombre=[p.first_name,p.last_name].filter(Boolean).join(' ');
  const pesos=v=>money.format(Number(v||0));
  const club=ctx.organization_name||'';
  const hoy=new Intl.DateTimeFormat('es-MX',{dateStyle:'long'}).format(new Date());
  const salto=n=>{if(y+n>alto-m-20){doc.addPage();y=m;}};
  doc.setFillColor(5,55,70);doc.rect(0,0,ancho,74,'F');
  doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text('Estado de cuenta',m,36);
  doc.setFont('helvetica','normal');doc.setFontSize(10);doc.text(`${club} · ${hoy}`,m,54);
  y=104;doc.setTextColor(7,25,30);doc.setFont('helvetica','bold');doc.setFontSize(15);doc.text(nombre,m,y);y+=15;
  doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(100,118,123);
  doc.text([p.category,p.code].filter(Boolean).join(' · ')||' ',m,y);y+=26;
  const saldo=Number(s.balance||0),favor=Number(s.credit_available||0);
  const cajas=[['Saldo pendiente',pesos(saldo)],['Total pagado',pesos(s.paid_total)],['Saldo a favor',pesos(favor)]];
  const w=(ancho-m*2-20)/3;
  cajas.forEach(([t,v],i)=>{const x=m+i*(w+10);doc.setFillColor(243,246,245);doc.roundedRect(x,y,w,48,6,6,'F');
    doc.setFontSize(8.5);doc.setTextColor(100,118,123);doc.text(t.toUpperCase(),x+10,y+16);
    doc.setFont('helvetica','bold');doc.setFontSize(14);doc.setTextColor(i===0&&saldo>0?170:7,i===0&&saldo>0?45:25,i===0&&saldo>0?30:30);doc.text(v,x+10,y+36);doc.setFont('helvetica','normal');});
  y+=70;
  // Meses con saldo
  const meses=new Map();
  (data.ledger||[]).filter(x=>x.kind==='charge'&&Number(x.charge_balance||0)>0).forEach(x=>{
    const k=x.subtype==='other'?(x.concept||'Otro cargo'):`${chargeLabel(x.subtype)} ${x.period?fmtDate(x.period).replace(/^\d+ /,''):''}`.trim();
    meses.set(k,(meses.get(k)||0)+Number(x.charge_balance));
  });
  if(meses.size){
    doc.setTextColor(7,25,30);doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text('Pendiente de pago',m,y);y+=16;
    doc.setFont('helvetica','normal');doc.setFontSize(10);
    for(const [k,v] of meses){salto(16);doc.text(k,m,y);doc.text(pesos(v),ancho-m,y,{align:'right'});y+=15;}
    y+=10;
  }
  // Movimientos
  salto(40);doc.setFont('helvetica','bold');doc.setFontSize(11);doc.setTextColor(7,25,30);doc.text('Movimientos',m,y);y+=12;
  const cab=()=>{doc.setFillColor(238,242,241);doc.rect(m,y,ancho-m*2,18,'F');doc.setFontSize(8.5);doc.setTextColor(60,80,86);
    doc.text('FECHA',m+6,y+12);doc.text('CONCEPTO',m+90,y+12);doc.text('CARGO',ancho-m-150,y+12,{align:'right'});doc.text('PAGO',ancho-m-80,y+12,{align:'right'});doc.text('SALDO',ancho-m-6,y+12,{align:'right'});y+=26;doc.setTextColor(7,25,30);doc.setFont('helvetica','normal');doc.setFontSize(9.5);};
  doc.setFont('helvetica','bold');cab();
  const movs=historial(data);
  if(!movs.length){doc.text('Sin movimientos.',m+6,y);y+=14;}
  for(const x of movs){
    if(y>alto-m-30){doc.addPage();y=m;doc.setFont('helvetica','bold');cab();}
    const cierre=x.kind==='closing',cargo=cierre||x.kind==='charge';
    const concepto=cierre?'Corte contable (saldo a favor anterior)':cargo?(x.subtype==='other'?(x.concept||'Otro cargo'):`${chargeLabel(x.subtype)}${x.period?` ${fmtDate(x.period).replace(/^\d+ /,'')}`:''}`):`Pago${x.method?` · ${({cash:'Efectivo',transfer:'Transferencia',card:'Tarjeta'})[x.method]||x.method}`:''}`;
    const sc=Number(x.running_balance||0);
    doc.text(fmtDate(x.date),m+6,y);
    doc.text(doc.splitTextToSize(concepto,ancho-m*2-330)[0]||'',m+90,y);
    doc.text(cargo?pesos(Math.abs(x.amount)):'',ancho-m-150,y,{align:'right'});
    doc.text(cargo?'':pesos(Math.abs(x.amount)),ancho-m-80,y,{align:'right'});
    doc.text(sc<-0.004?`${pesos(-sc)} a favor`:pesos(sc),ancho-m-6,y,{align:'right'});
    y+=15;
  }
  salto(40);y+=16;doc.setFontSize(8.5);doc.setTextColor(120,135,140);
  doc.text(`Para cualquier aclaración, comunícate con ${club}. Documento informativo generado el ${hoy}.`,m,y);
  const archivo=`estado-de-cuenta-${nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'tanner'}.pdf`;
  return {doc,archivo};
}
function textoWhatsapp(data){
  const p=data.player||{},s=data.summary||{};
  const nombre=[p.first_name,p.last_name].filter(Boolean).join(' ');
  const saldo=Number(s.balance||0);
  const pendientes=(data.ledger||[]).filter(x=>x.kind==='charge'&&Number(x.charge_balance||0)>0)
    .map(x=>`• ${x.subtype==='other'?(x.concept||'Otro cargo'):`${chargeLabel(x.subtype)}${x.period?` ${fmtDate(x.period).replace(/^\d+ /,'')}`:''}`}: ${money.format(Number(x.charge_balance))}`);
  return saldo>0
    ?`Hola, le compartimos el estado de cuenta de ${nombre} en ${ctx.organization_name||'el club'}.\n\nSaldo pendiente: ${money.format(saldo)}\n${pendientes.join('\n')}\n\nCualquier duda, aquí estamos. Gracias.`
    :`Hola, le compartimos el estado de cuenta de ${nombre} en ${ctx.organization_name||'el club'}. Está al corriente. Gracias por su puntualidad.`;
}
document.addEventListener('click',async e=>{
  const b=e.target.closest?.('[data-enviar-edo]');if(!b||!ultimo)return;
  const rotulo=b.querySelector('strong')||b,antes=rotulo.textContent;b.disabled=true;rotulo.textContent='Preparando…';
  try{
    const {doc,archivo}=await generaPdf(ultimo);
    const texto=textoWhatsapp(ultimo);
    const blob=doc.output('blob');
    const file=typeof File==='function'?new File([blob],archivo,{type:'application/pdf'}):null;
    if(file&&navigator.canShare?.({files:[file]})){
      try{await navigator.share({files:[file],text:texto,title:'Estado de cuenta'});}catch(err){if(err?.name!=='AbortError')throw err;}
    }else{
      doc.save(archivo);
      const tel=(ultimo.player?.guardians||[]).find(g=>g.phone)?.phone;
      const num=String(tel||'').replace(/\D/g,'');
      window.__ultimoEnvio={archivo,texto,num};
      if(num)window.open(`https://wa.me/${num.length===10?'52'+num:num}?text=${encodeURIComponent(texto)}`,'_blank','noopener');
      avisar(num?'PDF descargado. Adjúntalo en el chat de WhatsApp que se abrió.':'PDF descargado. Esta familia no tiene teléfono registrado.');
    }
  }catch(err){console.warn('estado de cuenta pdf',err);avisar('No se pudo generar el PDF. Revisa tu conexión e intenta de nuevo.');}
  finally{b.disabled=false;rotulo.textContent=antes;if(b.isConnected&&b.closest('#cbSheet'))cobranza.cierra();}
});

/* ===== Renglones estilo Ajustes del iPhone (04/11/2026) =====
   Presidencia: "siento que ahorita todos los botones están así como
   aventados... que lleve un flujito". Cada cosa es un renglón: ícono, qué es,
   una línea que explica, y a la derecha el valor o la flecha. */
const flecha='<span class="tan-fila-flecha" aria-hidden="true">›</span>';
function fila({icono,tono='gris',titulo,sub='',valor='',attrs='',href='',accion=true,extra='',vacio=false}){
  const cuerpo=`<span class="tan-fila-ico" data-tono="${tono}">${shellIcon(icono)}</span><span class="tan-fila-txt"><strong>${esc(titulo)}</strong>${sub?`<small>${esc(sub)}</small>`:''}</span>${valor?`<span class="tan-fila-valor"${vacio?' data-vacio':''}>${esc(valor)}</span>`:''}${extra}${accion&&!extra?flecha:''}`;
  if(href)return `<a class="tan-fila" href="${esc(href)}" ${attrs}>${cuerpo}</a>`;
  if(accion&&!extra)return `<button type="button" class="tan-fila" ${attrs}>${cuerpo}</button>`;
  return `<div class="tan-fila" ${attrs}>${cuerpo}</div>`;
}
// Las formas de moverle a la cuenta, según lo que la persona puede hacer.
function opcionesDeAjuste(data){
  const s=data.summary||{},favor=Number(s.credit_available||0),out=[];
  if(data.canAdjust){
    out.push({icono:'settings',titulo:'Cambiar un cargo',sub:'El monto está mal o hay que bajarlo',attrs:'data-pres="ajustar"'});
    if(Number(s.balance||0)>0)out.push({icono:'check',titulo:'Condonar varios',sub:'Marca los cargos que no debe y quítalos de un jalón',attrs:'data-pres="condonar"'});
    out.push({icono:'plus',titulo:'Agregar un cargo',sub:'Torneo, uniforme, viaje…',attrs:'data-pres="cargo"'});
    if(familia?.canEdit)out.push({icono:'users',titulo:'Paquete familiar',sub:familia.family?'Cambiar cuánto paga cada hermano':'Un precio para los hermanos',attrs:'data-familia="abrir"'});
    if(Number(s.balance||0)>0&&favor>0)out.push({icono:'wallet',titulo:`Usar ${money.format(favor)} a favor`,sub:'Paga su cargo más antiguo',attrs:'data-pres="favor"'});
  }
  if(cobranza.opciones().acuerdo)out.push({icono:'calendar',titulo:'Pagar en partes',sub:'Acuerdo de pago con fechas',attrs:'data-acuerdo="nuevo"'});
  return out;
}
const rapida=(icono,titulo,attrs)=>`<button type="button" class="tan-rapida" ${attrs}>${shellIcon(icono)}<strong>${titulo}</strong></button>`;
// Una opción dentro de una hoja: ícono, qué hace y cuándo se usa.
function accion({icono,titulo,sub='',attrs='',href=''}){
  const cuerpo=`<span class="tan-accion-ico">${shellIcon(icono)}</span><span class="tan-accion-txt"><strong>${esc(titulo)}</strong><small>${esc(sub)}</small></span>`;
  return href?`<a class="tan-accion" href="${esc(href)}" ${attrs}>${cuerpo}</a>`:`<button type="button" class="tan-accion" ${attrs}>${cuerpo}</button>`;
}
function grupo(titulo,filas,{pie='',clase='',accion=''}={}){
  if(!filas.length)return '';
  return `<section class="tan-grupo ${clase}"><div class="tan-grupo-cab"><h2 class="tan-grupo-tit">${esc(titulo)}</h2>${accion}</div><div class="tan-lista">${filas.join('')}</div>${pie?`<p class="tan-grupo-pie">${pie}</p>`:''}</section>`;
}
const esPresidencia=()=>ctx.role==='Presidencia'||!!ctx.is_owner;

/* Premios por puntualidad (h64, Centro Tanner TC-146): mensualidad completa
   a más tardar el día 5. Enero-noviembre: 50% en diciembre (beca parcial
   entra, completa no). Enero-mayo: 20% en el kit de agosto (sin beca). */
function puntualidadFila(){
  if(!punt?.december)return null;
  const d=punt.december,k=punt.kit||{};
  if(d.state==='no_vigente')return fila({icono:'star',tono:'gris',titulo:'Premio por puntualidad',sub:'Empieza en enero de 2027: pagar a más tardar el día 5',accion:false});
  const dic={ganado:'Ganó 50% en diciembre',en_curso:`${d.onTime} de 11 meses a tiempo · va por 50% en diciembre`,perdido:'Diciembre: este año ya no, hubo un mes tarde',beca_completa:'Con beca completa no aplica'}[d.state]||'';
  const kit={ganado:'Kit de agosto: 20% ganado',en_curso:`Kit de agosto: ${k.onTime} de 5 a tiempo`,perdido:'Kit de agosto: ya no'}[k.state]||'';
  const bien=d.state==='ganado'||d.state==='en_curso';
  return fila({icono:'star',tono:bien?'verde':'gris',titulo:'Premio por puntualidad',sub:[dic,kit].filter(Boolean).join(' · '),valor:bien?`${d.onTime}/11`:'',accion:false});
}

// Qué tiene contratado: su cuota (se ajusta aquí mismo), academias y apoyos.
function planesBlock(data){
  const p=data.player||{},filas=[];
  if(p.base_monthly_fee!=null||p.is_exempt){
    const cuota=p.is_exempt?'Exento':`${money.format(Number(p.base_monthly_fee||0))}/mes`;
    const sub=p.billing_day?`Se carga el día ${p.billing_day} de cada mes`:'Cuota mensual del club';
    filas.push(esPresidencia()
      ?fila({icono:'wallet',tono:'azul',titulo:'Mensualidad',sub,valor:cuota,attrs:'data-cuota'})
      :fila({icono:'wallet',tono:'azul',titulo:'Mensualidad',sub,valor:cuota,accion:false}));
  }
  // Academias: sólo las que se cobran aparte. La de porteros ya va en su paquete ($0).
  (data.academies||[]).filter(a=>Number(a.fee||0)>0&&a.status==='active').slice().sort((x,y)=>(x.status==='active'?0:1)-(y.status==='active'?0:1)).forEach(a=>{
    const vigente=a.status==='active'&&!(a.ends_on&&String(a.ends_on).slice(0,10)<new Date().toISOString().slice(0,10));
    filas.push(fila({icono:'academy',tono:vigente?'morado':'gris',titulo:vigente?'Academia':'Academia (terminó)',
      sub:vigente?(a.starts_on?`Desde ${fmtDate(a.starts_on)}`:''):(a.ends_on?`Hasta ${fmtDate(a.ends_on)}`:'Ya no está inscrito'),
      valor:`${money.format(Number(a.fee||0))}/mes`,accion:false}));
  });
  if(becas.length)becas.forEach(b=>{const c=b.percentage!=null?`${Number(b.percentage)}%`:b.fixedAmount!=null?money.format(Number(b.fixedAmount)):'';
    filas.push(fila({icono:'star',tono:b.blocksBilling?'rojo':'verde',titulo:TIPO_BECA[b.type]||'Beca o apoyo',sub:[b.fundingSource||b.sponsorName,faltaEnBeca(b.id)].filter(Boolean).join(' · '),valor:c?`−${c}`:'',accion:ficha.permisos().beca,attrs:ficha.permisos().beca?`data-pf="beca" data-id="${esc(b.id)}"`:''}));});
  else (p.benefits||[]).forEach(b=>{
    const cubre=b.percentage?`${b.percentage}%`:b.fixed!=null?money.format(Number(b.fixed)):'';
    filas.push(fila({icono:'star',tono:'verde',titulo:b.source||b.label||'Beca o apoyo',sub:'Beca o apoyo',valor:cubre?`−${cubre}`:'',accion:false}));
  });
  if(ficha.permisos().beca)filas.push(agregarBeca());
  {const pz=puntualidadFila();if(pz)filas.push(pz);}
  (data.orders||[]).forEach(o=>{
    const falta=Number(o.total||0)-Number(o.paid||0);
    filas.push(fila({icono:'bag',tono:'naranja',titulo:`Pedido ${o.folio||''}`.trim(),sub:falta>0?`Faltan ${money.format(falta)}`:'Pagado',valor:money.format(Number(o.total||0)),accion:false}));
  });
  (data.other_payments||[]).forEach(x=>filas.push(fila({icono:'moneyIn',tono:'gris',titulo:x.concept||'Otro pago',sub:fmtDate(x.date),valor:money.format(Number(x.amount||0)),accion:false})));
  if(!filas.length)return '';
  return grupo('Planes',filas);
}

/* ===== Paquete y becas (h62, 04/11/2026) =====
   Presidencia: "en enero vamos a tener 6 paquetes"; "que se sepa qué beca
   tienen y por qué motivo"; "las becas duran 3 meses y nosotros las tenemos
   que renovar". Un renglón dice el paquete y cuánto paga; debajo, cada beca
   con su motivo y cuándo vence. Se cambia con un toque. */
let paq=null,punt=null;
const MES=d=>d?new Intl.DateTimeFormat('es-MX',{month:'long'}).format(new Date(`${String(d).slice(0,7)}-01T12:00:00`)):'';
function detallePaquete(k){
  if(!k)return '';
  if(k.audience==='porteros')return k.trainsWithCategory?`${k.goalkeeperDays} con porteros + ${k.days-k.goalkeeperDays} con su categoría`:`${k.days} días con porteros`;
  return `${k.days} días con su categoría`;
}
const TIPO_BECA={scholarship_full:'Beca completa',scholarship_partial:'Beca parcial',sibling_discount:'Hermanos',sponsor_funded:'Patrocinio',custom:'Apoyo'};
// Lo que le falta a una beca para poder auditarla después.
function faltaEnBeca(id){
  const b=becas.find(x=>x.id===id);if(!b)return '';
  if(b.blocksBilling)return 'Falta decir cuánto cubre: sin eso no se genera su mensualidad';
  return b.percentage==null&&b.fixedAmount==null&&b.type!=='scholarship_full'?'Falta anotar de cuánto es':'';
}
const agregarBeca=()=>fila({icono:'plus',tono:'verde',titulo:'Agregar beca o apoyo',sub:'Beca, hermanos o patrocinador',attrs:'data-pf="beca"'});
const becaCompleta=b=>b.type==='scholarship_full'||b.calculation==='full_waiver'||Number(b.percentage)>=100;
function becaCuanto(b){
  if(becaCompleta(b))return '100%';
  if(b.percentage!=null)return `−${Number(b.percentage)}%`;
  if(b.fixed!=null&&Number(b.fixed)>0)return `−${money.format(Number(b.fixed))}`;
  return '';
}
// Lo mismo que calcula la base (private.package_discount), para enseñar en la
// hoja cuánto pagaría antes de guardar.
function descuentoBecas(precio){
  const bs=(paq?.benefits||[]).filter(b=>b.counts);
  if(!(precio>0))return 0;
  if(bs.some(becaCompleta))return precio;
  const d=bs.reduce((t,b)=>t+(b.percentage!=null?Math.round(precio*Number(b.percentage))/100:Number(b.fixed||0)),0);
  return Math.min(precio,Math.max(0,d));
}
function paqueteBlock(data){
  if(!paq?.hasPackages)return planesBlock(data);
  const filas=[],k=paq.package,editar=!!paq.canEdit,puedeBeca=ficha.permisos().beca;
  if(k){
    const sub=[detallePaquete(k),Number(paq.discount)>0?`${money.format(Number(paq.price))} − becas ${money.format(Number(paq.discount))}`:''].filter(Boolean).join(' · ');
    filas.push(fila({icono:k.audience==='porteros'?'shield':'users',tono:'azul',titulo:k.name,sub,valor:`${money.format(Number(paq.fee||0))}/mes`,attrs:editar?'data-paquete':'',accion:editar}));
  }else{
    const gk=paq.goalkeeperAcademy&&Number(paq.goalkeeperAcademy.fee)>0?` + porteros ${money.format(Number(paq.goalkeeperAcademy.fee))}`:'';
    filas.push(fila({icono:'wallet',tono:'naranja',titulo:'Sin paquete',sub:`Hoy paga ${money.format(Number(paq.fee||0))}/mes${gk}`,valor:editar?'Elegir':'',attrs:editar?'data-paquete':'',accion:editar}));
  }
  (paq.benefits||[]).forEach(b=>{
    const dias=b.daysLeft==null?null:Number(b.daysLeft);
    const vence=!b.endsOn?'Sin fecha de fin':dias<0?`Venció el ${fmtDate(b.endsOn)}`:dias===0?'Vence hoy':`Vence el ${fmtDate(b.endsOn)} · faltan ${dias} día${dias===1?'':'s'}`;
    const urge=dias!=null&&dias<=21;
    const renovar=paq.canRenew&&b.type!=='sponsor_funded'&&b.endsOn&&dias<=30
      ?`<button type="button" class="tan-pill" data-kind="renovar" data-renovar="${esc(b.id)}" data-fin="${esc(b.endsOn)}">Renovar</button>`:'';
    const cuanto=becaCuanto(b);
    filas.push(fila({icono:'star',tono:urge?'rojo':'verde',titulo:[TIPO_BECA[b.type]||'Beca',cuanto&&cuanto!=='100%'?cuanto:''].filter(Boolean).join(' '),
      sub:[faltaEnBeca(b.id),b.reason,vence].filter(Boolean).join(' · '),accion:false,attrs:urge?'data-urge':'',
      extra:`${renovar||(cuanto&&!puedeBeca?`<span class="tan-fila-valor">${esc(cuanto)}</span>`:'')}${puedeBeca?`<button type="button" class="tan-pill" data-pf="beca" data-id="${esc(b.id)}" aria-label="Editar ${esc(TIPO_BECA[b.type]||'Beca')}">Editar</button>`:''}`||' '}));
  });
  if(puedeBeca)filas.push(agregarBeca());
  {const pz=puntualidadFila();if(pz)filas.push(pz);}
  // Lo demás que paga aparte: pedidos y otros pagos.
  (data.orders||[]).forEach(o=>{
    const falta=Number(o.total||0)-Number(o.paid||0);
    filas.push(fila({icono:'bag',tono:'naranja',titulo:`Pedido ${o.folio||''}`.trim(),sub:falta>0?`Faltan ${money.format(falta)}`:'Pagado',valor:money.format(Number(o.total||0)),accion:false}));
  });
  const prox=(paq.upcoming||[])[0];
  const pie=[paq.period&&k?`Cuenta así desde ${MES(paq.period)}.`:'',prox?`Desde ${MES(prox.from)} el paquete cuesta ${money.format(Number(prox.fee))}.`:'',
    (paq.benefits||[]).some(b=>b.daysLeft!=null&&b.daysLeft<=21&&b.type!=='sponsor_funded')?'Una beca que no se renueva deja de descontar el mes siguiente.':''].filter(Boolean).join(' ');
  return grupo('Paquete',filas,{pie:esc(pie)});
}

/* ===== Pestañas del Tanner (22/12/2026) =====
   Son de este jugador: tocarlas nunca saca de la pantalla. La que estás viendo
   va en la liga (#movimientos), así que recargar o compartirla regresa ahí. */
// Quien no ve dinero (los profes) entra directo a Deportivo; quien no ve
// Jugadores se queda con la cuenta.
const TODAS=[['cuenta','Cuenta'],['movimientos','Movimientos'],['perfil','Perfil'],['deportivo','Deportivo']];
const puedeDinero=can('taquilla')||can('cobranza')||can('contabilidad');
let PESTANAS=TODAS.filter(([k])=>k==='perfil'||(k==='deportivo'?can('jugadores'):puedeDinero));
const inicial=()=>PESTANAS[0][0]==='cuenta'?'cuenta':PESTANAS.at(-1)[0];
// Paquete y becas vive en Perfil; una liga vieja con #paquete llega ahí.
const deLaLiga=()=>{const h=location.hash.slice(1).replace(/^paquete$/,'perfil');return PESTANAS.some(([k])=>k===h)?h:inicial();};
let pestana=deLaLiga();
function pintaPestanas(paneles,arriba){
  const tabs=PESTANAS.map(([k,t])=>`<button type="button" role="tab" id="tanTab-${k}" aria-controls="tanPanel-${k}" data-tan-tab="${k}">${t}${paneles[k].n?`<b>${paneles[k].n}</b>`:''}</button>`).join('');
  $('tannerBody').innerHTML=`${arriba}<div class="tan-tabs" style="--n:${PESTANAS.length}" role="tablist" aria-label="Secciones del Tanner">${tabs}</div>${PESTANAS.map(([k])=>`<div class="tan-panel" role="tabpanel" id="tanPanel-${k}" aria-labelledby="tanTab-${k}">${paneles[k].html}</div>`).join('')}`;
  ponPestana(pestana);
}
function ponPestana(k){
  pestana=k;
  document.querySelectorAll('[data-tan-tab]').forEach(b=>{const si=b.dataset.tanTab===k;b.setAttribute('aria-selected',String(si));b.tabIndex=si?0:-1;});
  PESTANAS.forEach(([x])=>{const p=$(`tanPanel-${x}`);if(p)p.hidden=x!==k;});
  // Los parches viven fuera del cuerpo (se recargan solos) y van con lo deportivo.
  const par=$('tanParches');if(par)par.hidden=k!==(can('jugadores')?'deportivo':'perfil');
}
function eligePestana(k){ponPestana(k);history.replaceState(history.state,'',`${location.pathname}${location.search}${k===inicial()?'':`#${k}`}`);}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-tan-tab]');if(b)eligePestana(b.dataset.tanTab);});
document.addEventListener('keydown',e=>{
  const b=e.target.closest?.('[data-tan-tab]');if(!b)return;
  const i=PESTANAS.findIndex(([k])=>k===b.dataset.tanTab),n=PESTANAS.length;
  const j=e.key==='ArrowRight'?(i+1)%n:e.key==='ArrowLeft'?(i+n-1)%n:e.key==='Home'?0:e.key==='End'?n-1:-1;
  if(j<0)return;e.preventDefault();eligePestana(PESTANAS[j][0]);$(`tanTab-${PESTANAS[j][0]}`)?.focus();
});
window.addEventListener('hashchange',()=>ponPestana(deLaLiga()));

// ?evaluar=1 abre la evaluación (viene de la lista); "sigue", el siguiente de su
// categoría. Se quita de la liga: recargar no la vuelve a abrir.
let evaluarAlAbrir='';
{const u=new URL(location.href),v=u.searchParams.get('evaluar');if(v){evaluarAlAbrir=v;u.searchParams.delete('evaluar');history.replaceState(history.state,'',u.pathname+u.search+u.hash);}}
// Lo mismo que trae el estado de cuenta del Tanner, pero sin dinero.
function desdeExpediente({player:j,guardians,activeEnrollment},docs){
  return {sinDinero:true,summary:{},ledger:[],documents:docs.map(d=>({...d,received_at:d.receivedAt})),
    player:{id:j.id,first_name:j.firstName,last_name:j.lastName,code:j.code,status:j.status,category:activeEnrollment?.categoryName||j.category,jersey_number:j.jerseyNumber,birth_date:j.birthDate,joined_at:j.joinedAt,enrolled_on:activeEnrollment?.startsOn,
      photo_bucket:j.photoBucket,photo_path:j.photoPath,photo_thumb_path:j.photoThumbPath,guardians:(guardians||[]).map(g=>({name:[g.firstName,g.lastName].filter(Boolean).join(' '),phone:g.phone,primary:g.isPrimary,relationship:g.relationship}))}};
}

async function render(){
  if(!playerId){$('tannerBody').innerHTML='<div class="tos-empty">Falta indicar el Tanner.</div>';return;}
  let data;
  const pide=(n,si=true,falla=null)=>si?rpc(n,{organization_id:ctx.organization_id,player_id:playerId}).catch(()=>falla):falla;
  const jug=can('jugadores');
  try{
    // Sin permiso de dinero no hay estado de cuenta: la pantalla se arma con el
    // expediente. El permiso de verdad lo impone el RPC (billing o accounting).
    const cuenta=!puedeDinero&&jug?null:rpc('v2_player_account_statement',{organization_id:ctx.organization_id,player_id:playerId}).catch(e=>{if(jug&&/not authorized/i.test(e?.message))return null;throw e;});
    let docs;
    // La familia (h159) llega junto con lo demás; si falla, no sale la tarjeta.
    const pFam=pide('v2_family_group',puedeDinero);
    // Sin este detalle los movimientos dicen "Pago recibido", como antes.
    const pPagos=pide('v2_player_payment_details',puedeDinero,[]);
    // Lo que no es la cuenta puede fallar: se ve lo demás, sin esa parte.
    [data,cobro,perfil,paq,punt,historia,becas,solicitudes,docs]=await Promise.all([cuenta,pide('v2_player_collection',puedeDinero),
      jug?rpc('v2_player_profile',{organization_id:ctx.organization_id,player_id:playerId}).catch(e=>{if(!puedeDinero)throw e;return null;}):null,
      // Paquete y becas (h62). Si no hay o falla, se ve la cuota como antes.
      pide('v2_player_package',puedeDinero),
      // Premios por puntualidad (h64). Si falla, simplemente no sale el renglón.
      pide('v2_punctuality_status',puedeDinero),pide('v2_player_story',jug),
      pide('v2_player_benefits',jug&&puedeDinero,[]),pide('v2_benefit_requests',jug&&puedeDinero,[]),pide('v2_player_documents',jug&&!puedeDinero,[]),permisosFicha]);
    familia=await pFam;
    pagos=new Map((await pPagos||[]).map(x=>[x.id,x]));
    becas=(becas||[]).filter(b=>b.active);solicitudes=solicitudes||[];
    if(!data&&perfil?.player){data=desdeExpediente(perfil,docs||[]);PESTANAS=TODAS.slice(2);pestana=deLaLiga();}
  }catch(error){
    console.warn('tanner',error);
    $('tannerBody').innerHTML='<div class="tos-empty">No pudimos abrir a este Tanner. Revisa tus permisos o vuelve a intentar.</div>';
    return;
  }
  if(!data||!data.player){$('tannerBody').innerHTML='<div class="tos-empty">No encontramos a este Tanner.</div>';return;}
  ultimo=data;
  const p=data.player;
  const nombre=[p.first_name,p.last_name].filter(Boolean).join(' ');
  document.title=nombre;
  const titulo=$('shellTitle');if(titulo)titulo.textContent=nombre;

  // Se pinta una sola vez. La foto y los cambios al saldo llegan después y sólo
  // tocan su pedazo: antes se repintaba todo y un clic a la mitad se perdía.
  const nMovs=conPagosAparte(data.ledger||[]).filter(m=>m.kind!=='payment'||m.status==='posted').length;
  const vacio=t=>`<section class="tan-section"><p class="tan-nota-vacia">${t}</p></section>`;
  const dinero=!data.sinDinero;
  pintaPestanas({
    ...(dinero?{cuenta:{html:`${familiaBlock()}${cobranza.acuerdoBlock()}${monthsBlock(data)}${cobranza.seguimientoBlock()}`||vacio('Todavía no tiene cargos.')},
    movimientos:{n:nMovs,html:`<div id="tanMovs">${ledgerBlock(data)||vacio('Todavía no tiene movimientos.')}</div><div id="tanCambios">${cambiosBlock()}</div>`}}:{}),
    perfil:{html:ficha.bloques(dinero?paqueteBlock(data)||vacio('Sin paquete ni mensualidad registrados.'):'')},
    deportivo:{html:deportivo.html()}
  },`${headBlock(p,fotoActual)}${ficha.baja()}${dinero?balanceBlock(data):''}`);
  if(jug){deportivo.pinta();deportivo.carga();}
  if(evaluarAlAbrir){const x=evaluarAlAbrir;evaluarAlAbrir='';eligePestana('deportivo');deportivo.evalua(x==='sigue'?`Evaluación guardada. Sigue ${nombre}.`:'');}
  if(dinero)cargaCambios();
  const saldo=Number(data.summary?.balance||0);
  if(dinero)setShellHealth(saldo>0?{state:'attention',label:`Debe ${money.format(saldo)}`}:{state:'ok',label:'Al corriente'});
  // Parches (09/11/2026): la historia del Tanner en el club. Sólo lo ve
  // quien trabaja con Formación o los otorga; a los demás no se les enseña.
  seccionParches($('tanParches'),{rpc,org:ctx.organization_id,playerId,nombre:[p.first_name,p.last_name].filter(Boolean).join(' ')});
  if(p.photo_thumb_path||p.photo_path){const url=await signPhoto(p);if(url&&url!==fotoActual){fotoActual=url;const c=document.querySelector('.tan-face');if(c)c.innerHTML=cara(p,url);}}
  else if(perfil?.player?.legacyPhotoData&&!fotoActual){const url=await fotoGrande();if(url){fotoActual=url;const c=document.querySelector('.tan-face');if(c)c.innerHTML=cara(p,url);}}
}

/* ===== Presidencia ajusta el saldo aquí mismo =====
   Pedido del club (06/10/2026): no ir hasta Taquilla o Contabilidad para
   corregir un saldo. Un saldo nunca se sobrescribe: cada acción es un
   movimiento con motivo y con el nombre de quien lo hizo.
     · Cambiar lo que debe (08/11/2026): se escribe cuánto debe quedar.
       Si sube, v2_set_charge_amount; si baja, descuento, condonación o
       corrección con v2_presidency_adjust_charge.
     · Agregar cargo: torneo, uniforme, etc. (v2_presidency_add_charge).
     · Editar pago (08/11/2026): fecha, método y referencia
       (v2_edit_payment); si con la fecha buena pagó a tiempo, el recargo se
       quita solo. Revertirlo sigue ahí, abajo (v2_correct_tanner_payment).
     · Aplicar saldo a favor (v2_apply_player_credit).
   La llave de idempotencia se crea al abrir la hoja y se reusa si se reintenta:
   un doble toque o una red lenta no duplican nada. */
let ultimo=null,hoja=null;
document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-cobrar]');if(!b||!ultimo)return;
  const p=ultimo.player||{};
  abrirCobro({club:ctx.organization_name||'',rpc,org:ctx.organization_id,playerId,nombre:[p.first_name,p.last_name].filter(Boolean).join(' '),
    telefono:(p.guardians||[]).find(g=>g.phone)?.phone||'',nacimiento:p.birth_date,preseleccion:b.dataset.cobrar||null,
    quien:ctx.display_name||'',compartida:esCuentaCompartida(ctx),
    foto:{bucket:p.photo_bucket,path:p.photo_path,thumbPath:p.photo_thumb_path},
    alTerminar:()=>render()});
});
const llave=()=>(crypto.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random().toString(16).slice(2)}`);
const TIPOS_AJUSTE=[['discount','Descuento'],['waiver','Condonación'],['correction','Corrección']];
function cargosAbiertos(){
  const todos=(ultimo?.ledger||[]).filter(m=>m.kind==='charge'&&m.id&&m.status!=='cancelled')
    .map(m=>{const saldo=Number(m.charge_balance||0),pagado=Number(m.allocated||0);
      return {id:m.id,saldo,pagado,neto:Math.round((saldo+pagado)*100)/100,texto:tituloCargo(m),tipo:m.subtype,periodo:m.period};});
  return [...todos.filter(c=>c.saldo>0),...todos.filter(c=>c.saldo<=0).slice(0,6)];
}
const METODOS_EDITAR=[['cash','Efectivo'],['transfer','Transferencia'],['card','Tarjeta']];
function asegurarHoja(){
  if($('presSheet'))return;
  document.body.insertAdjacentHTML('beforeend','<div id="presBackdrop" class="pres-backdrop hidden"></div><section id="presSheet" class="pres-sheet hidden" role="dialog" aria-modal="true" aria-labelledby="presTitle"><div class="pres-grab" aria-hidden="true"></div><div id="presBody"></div></section>');
  $('presBackdrop').addEventListener('click',()=>{if(!hoja?.enviando)cerrarHoja();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&hoja&&!hoja.enviando)cerrarHoja();});
}
function cerrarHoja(){const de=hoja?.regreso;hoja=null;if(de)document.querySelector(de)?.focus({preventScroll:true});$('presSheet')?.classList.add('hidden');$('presBackdrop')?.classList.add('hidden');document.body.style.overflow='';}
function abrirHoja(tipo,datos={}){
  asegurarHoja();
  // Al cerrar, el foco regresa a donde empezó, aunque haya pasado por un menú.
  hoja={tipo,llave:llave(),enviando:false,error:'',regreso:hoja?.regreso,...datos};
  pintarHoja();
  $('presSheet').classList.remove('hidden');$('presBackdrop').classList.remove('hidden');document.body.style.overflow='hidden';
  // Si ya está escribiendo en la hoja, no se le quita el cursor: en un equipo
  // lento lo tecleado caía en otro campo.
  setTimeout(()=>{const s=$('presSheet');if(!s.contains(document.activeElement))(s.querySelector('select,input,textarea,.tan-accion')||s.querySelector('.pres-close'))?.focus();},60);
}
function pintarHoja(){
  const b=$('presBody');if(!b||!hoja)return;
  const nombre=[ultimo?.player?.first_name,ultimo?.player?.last_name].filter(Boolean).join(' ');
  const cab=(t,sub)=>`<header class="pres-head"><div><h2 id="presTitle">${esc(t)}</h2><p>${esc(sub)}</p></div><button type="button" class="pres-close" data-pres-cerrar aria-label="Cerrar">×</button></header>`;
  const err=hoja.error?`<div class="pres-error" role="alert">${esc(hoja.error)}</div>`:'';
  const motivo=`<label>Motivo<textarea id="presMotivo" rows="2" maxlength="300" placeholder="Queda en el registro: por qué se hace">${esc(hoja.motivo||'')}</textarea></label>`;
  const boton=t=>`<button type="submit" class="pres-primary"${hoja.enviando?' disabled':''}>${hoja.enviando?'Un momento…':esc(t)}</button>`;
  let html='';
  if(hoja.tipo==='ajustar'){
    const cargos=cargosAbiertos();
    if(!cargos.length){html=cab('Cambiar lo que debe',nombre)+'<p class="pres-nota">Todavía no tiene cargos.</p>';}
    else{
      const elegido=cargos.find(c=>c.id===hoja.charge)||cargos[0];hoja.charge=elegido.id;
      const quede=hoja.monto??elegido.saldo;
      html=cab('Cambiar lo que debe',nombre)+`<form id="presForm" class="pres-form">
        <label>Cargo<select id="presCargo">${cargos.map(c=>`<option value="${esc(c.id)}"${c.id===elegido.id?' selected':''}>${esc(c.texto)} · ${c.saldo>0?`debe ${money.format(c.saldo)}`:'liquidado'}</option>`).join('')}</select></label>
        <div class="pres-cuota"><span>Cargo de ${money.format(elegido.neto)}${elegido.pagado>0?` · pagó ${money.format(elegido.pagado)}`:''}</span><b>Debe ${money.format(elegido.saldo)}</b></div>
        <label>¿Cuánto debe quedar debiendo?<input id="presMonto" type="number" inputmode="decimal" min="0" step="1" value="${esc(String(quede))}"></label>
        <div id="presCambio">${cambioHtml(elegido,quede)}</div>
        ${motivo}${err}${boton('Guardar')}</form>`;
    }
  }else if(hoja.tipo==='cargo'){
    const hoy=new Date().toISOString().slice(0,10);
    html=cab('Agregar cargo',nombre)+`<form id="presForm" class="pres-form">
      <label>Concepto<input id="presConcepto" type="text" maxlength="120" placeholder="Ej. Torneo de Navidad" value="${esc(hoja.concepto||'')}"></label>
      <div class="pres-row"><label>Monto<input id="presMonto" type="number" inputmode="decimal" min="1" step="1" value="${esc(hoja.monto??'')}"></label><label>Fecha límite<input id="presFecha" type="date" value="${esc(hoja.fecha||hoy)}"></label></div>
      <p class="pres-nota">No genera recargo por atraso. Si tiene saldo a favor, se le aplica solo.</p>
      ${motivo}${err}${boton('Agregar cargo')}</form>`;
  }else if(hoja.tipo==='editar'){
    const pago=movDe(hoja.payment)||{},det=pagos.get(hoja.payment);
    hoja.fecha??=String(pago.date||'').slice(0,10);hoja.metodo??=pago.method;
    hoja.referencia??=pago.reference&&pago.reference!==METODO_PAGO[pago.method]?pago.reference:'';
    hoja.que??=det?.type;hoja.detalle??=det?.type==='otro'?det.concept||'':'';
    const hoyL=new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
    html=cab('Editar pago',`${money.format(Math.abs(Number(pago.amount||0)))} · ${METODO_PAGO[pago.method]||'pago'}`)+`<form id="presForm" class="pres-form">
      ${queFue(det)}
      <label>¿Qué día pagó?<input id="presFecha" type="date" max="${hoyL}" value="${esc(hoja.fecha)}"></label>
      <div class="pres-seg" role="radiogroup" aria-label="Método">${METODOS_EDITAR.map(([v,l])=>`<button type="button" role="radio" aria-checked="${hoja.metodo===v}" data-metodo-ed="${v}">${l}</button>`).join('')}</div>
      <label>Referencia<input id="presRef" type="text" maxlength="80" placeholder="Opcional" value="${esc(hoja.referencia||'')}"></label>
      <p class="pres-nota">Si con la fecha buena pagó a tiempo, el recargo se quita solo. La fecha cambia en todo el cobro (mismo folio).</p>
      ${motivo}${err}${boton('Guardar cambios')}
      ${pago.aparte?'':'<button type="button" class="pres-link-peligro" data-revertir>Revertir este pago</button>'}</form>`;
  }else if(hoja.tipo==='arreglar'){
    html=hojaArreglar();
  }else if(hoja.tipo==='corregir'&&hoja.paso){
    html=hojaEliminar(err);
  }else if(hoja.tipo==='corregir'){
    const pago=(ultimo?.ledger||[]).find(m=>m.id===hoja.payment)||{};
    html=cab('Eliminar pago',`${fmtDate(pago.date)} · ${money.format(Math.abs(Number(pago.amount||0)))}`)+`<form id="presForm" class="pres-form">
      <p class="pres-nota">El pago se quita y lo que cubría vuelve a quedar pendiente. Sale de la caja del día. <b>No se borra del historial</b>: queda en Cambios al saldo con quién, cuándo y por qué. Si el dinero sí entró pero se capturó mal, mejor usa <b>Cambiar</b> en «¿De qué es este pago?».</p>
      ${motivo}${err}${boton('Sí, eliminar este pago')}</form>`;
  }else if(hoja.tipo==='paquete'){
    const ops=paq?.options||[];
    const elegido=ops.find(o=>o.code===hoja.codigo);
    const precio=elegido?Number(elegido.price):null,desc=precio!=null?descuentoBecas(precio):0;
    const resumen=elegido&&precio!=null
      ?`Pagará <b>${money.format(Math.max(0,precio-desc))}</b> al mes desde ${esc(MES(paq.period))}${desc>0?` (${money.format(precio)} − becas ${money.format(desc)})`:''}. Lo ya cobrado no cambia.`
      :'Elige un paquete.';
    html=cab('Paquete',nombre)+`<form id="presForm" class="pres-form">
      <div class="pq-opciones" role="radiogroup" aria-label="Paquete">${ops.map(o=>{
        const sin=o.price==null,act=o.code===hoja.codigo,es=paq?.package?.code===o.code;
        return `<button type="button" role="radio" class="pq-op" aria-checked="${act}" data-pq="${esc(o.code)}"${sin?' disabled':''}><span class="pq-radio" aria-hidden="true"></span><span class="pq-txt"><strong>${esc(o.name)}${es?' <em>actual</em>':''}</strong><small>${esc(sin?'Sin precio todavía':detallePaquete(o))}</small></span><span class="pq-precio">${sin?'—':`${money.format(Number(o.price))}`}</span></button>`;}).join('')}</div>
      <p class="pres-nota" id="pqResumen">${resumen}</p>
      <label>Motivo<textarea id="presMotivo" rows="2" maxlength="300" placeholder="Ej. Homologamos porteros a $800">${esc(hoja.motivo||'')}</textarea></label>
      ${err}${boton('Guardar paquete')}</form>`;
  }else if(hoja.tipo==='renovar'){
    const b=(paq?.benefits||[]).find(x=>x.id===hoja.beca)||{};
    const fin=b.endsOn?new Date(`${b.endsOn}T12:00:00`):new Date();
    const hoyD=new Date();const base=fin<hoyD?hoyD:new Date(fin.getTime()+864e5);
    const nuevoFin=new Date(base.getFullYear(),base.getMonth()+3,0);
    html=cab('Renovar beca',nombre)+`<form id="presForm" class="pres-form">
      <div class="pres-cuota"><span>${esc([TIPO_BECA[b.type]||'Beca',becaCuanto(b)].filter(Boolean).join(' '))}</span><b>3 meses</b></div>
      <p class="pres-nota">${b.reason?`“${esc(b.reason)}”. `:''}Hoy vence el ${esc(fmtDate(b.endsOn))}. Renovada, vence el <b>${esc(new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric'}).format(nuevoFin))}</b> y sigue descontando sola.</p>
      ${err}${boton('Renovar 3 meses')}</form>`;
  }else if(hoja.tipo==='cuota'){
    const pl=ultimo?.player||{},actual=Number(pl.base_monthly_fee||0);
    const nueva=hoja.monto??actual;
    html=cab('Ajustar mensualidad',nombre)+`<form id="presForm" class="pres-form">
      <div class="pres-cuota"><span>Hoy paga</span><b>${pl.is_exempt?'Exento':money.format(actual)}</b></div>
      <label>Nueva mensualidad<input id="presMonto" type="number" inputmode="decimal" min="0" step="1" value="${esc(String(nueva))}"></label>
      <p class="pres-nota">Cuenta desde la próxima mensualidad. Lo que ya se cargó no cambia: para eso usa <b>Cambiar lo que debe</b>. Queda como su cuota personal, ya no la de su categoría.</p>
      <label>¿Por qué paga esto?<textarea id="presMotivo" rows="2" maxlength="300" placeholder="Ej. Hermanos: 10% de descuento acordado con Presidencia">${esc(hoja.motivo||'')}</textarea></label>
      ${err}${boton('Guardar mensualidad')}</form>`;
  }else if(hoja.tipo==='ajustes'){
    html=cab('Ajustar cuenta',`${nombre} · ¿qué necesitas hacer?`)+`<div class="tan-ajustes">${opcionesDeAjuste(ultimo).map(accion).join('')}</div>`;
  }else if(hoja.tipo==='mov'){
    const m=movDe(hoja.mov);if(!m){cerrarHoja();return;}
    const {monto,cargo,titulo,detalle}=leeMovimiento(m,ultimo.player);
    const acc=!ultimo.canAdjust?''
      :cargo?accion({icono:'settings',titulo:'Cambiar monto',sub:'Subirlo, bajarlo o quitarlo, con motivo',attrs:`data-pres="ajustar" data-charge="${esc(hoja.mov)}"`})
      :`<button type="button" class="pago-arreglar" data-arreglar="${esc(hoja.mov)}">Arreglar este pago<small>Si se capturó mal: te pregunto paso a paso</small></button>`;
    html=cab(titulo,nombre)+`<div class="tan-ajustes"><div class="mov-cifra" data-kind="${cargo?'charge':'payment'}"><strong>${cargo?'+':'−'}${money.format(Math.abs(monto))}</strong><span>${detalle}</span></div>${cargo?'':detallePago(pagos.get(hoja.mov))}${!cargo&&puedeAuditar?'<div id="movQuien"><span class="tan-audit-detalle">Buscando quién lo cobró…</span></div>':''}${acc}</div>`;
  }else if(hoja.tipo==='mes'){
    html=cab(mesLargo(hoja.mes),nombre)+hojaMes();
  }else if(hoja.tipo==='condonar'){
    html=hojaCondonar(nombre,err);
  }else if(hoja.tipo==='mover'){
    html=hojaMover(err);
  }else if(hoja.tipo==='familia'){
    html=hojaFamilia(err);
  }else if(hoja.tipo==='favor'){
    const favor=Number(ultimo?.summary?.credit_available||0);
    html=cab('Aplicar saldo a favor',nombre)+`<form id="presForm" class="pres-form">
      <p class="pres-nota">Tiene ${money.format(favor)} a favor. Se aplica a sus cargos pendientes, del más antiguo al más nuevo.</p>
      ${err}${boton('Aplicar saldo a favor')}</form>`;
  }
  b.innerHTML=html;
  b.querySelector('[data-pres-cerrar]')?.addEventListener('click',()=>{if(!hoja?.enviando)cerrarHoja();});
  b.querySelector('#presCargo')?.addEventListener('change',e=>{guardaCampos();hoja.charge=e.target.value;hoja.monto=undefined;pintarHoja();});
  b.querySelectorAll('[data-ajuste]').forEach(engancharAjuste);
  b.querySelector('#presMonto')?.addEventListener('input',e=>{const q=$('presCambio');if(q&&hoja.tipo==='ajustar'){const c=cargosAbiertos().find(c=>c.id===hoja.charge);if(c){hoja.monto=e.target.value;q.innerHTML=cambioHtml(c,e.target.value);q.querySelectorAll('[data-ajuste]').forEach(engancharAjuste);}}});
  b.querySelectorAll('[data-metodo-ed]').forEach(x=>x.addEventListener('click',()=>{guardaCampos();hoja.metodo=x.dataset.metodoEd;pintarHoja();}));
  b.querySelectorAll('[data-que]').forEach(x=>x.addEventListener('click',()=>{guardaCampos();hoja.que=x.dataset.que;hoja.error='';pintarHoja();b.querySelector(`[data-que="${x.dataset.que}"]`)?.focus();}));
  b.querySelector('[data-revertir]')?.addEventListener('click',()=>{guardaCampos();hoja.tipo='corregir';hoja.error='';pintarHoja();});
  b.querySelectorAll('[data-pq]').forEach(x=>x.addEventListener('click',()=>{guardaCampos();hoja.codigo=x.dataset.pq;pintarHoja();}));
  b.querySelector('#presForm')?.addEventListener('submit',enviarHoja);
  b.querySelectorAll('[data-sel]').forEach(x=>x.addEventListener('click',()=>{guardaCampos();hoja.sel=seleccionRapida(cargosAbiertos(),x.dataset.sel);hoja.error='';pintarHoja();b.querySelector(`[data-sel="${x.dataset.sel}"]`)?.focus();}));
  b.querySelectorAll('[data-cond]').forEach(x=>x.addEventListener('click',()=>{
    guardaCampos();const id=x.dataset.cond,sel=new Set(hoja.sel||[]);
    if(sel.has(id))sel.delete(id);else sel.add(id);
    hoja.sel=[...sel];hoja.error='';pintarHoja();b.querySelector(`[data-cond="${CSS.escape(id)}"]`)?.focus();
  }));
  b.querySelectorAll('[data-hacia]').forEach(x=>x.addEventListener('click',()=>{hoja.hacia=x.dataset.hacia;hoja.monto=undefined;irAPaso(2);}));
  b.querySelectorAll('[data-cuanto]').forEach(x=>x.addEventListener('click',()=>{guardaCampos();hoja.cuanto=x.dataset.cuanto;if(x.dataset.cuanto==='todo')hoja.monto=undefined;hoja.error='';pintarHoja();if(hoja.cuanto==='otro')$('presMonto')?.focus();}));
  b.querySelector('[data-cond-desde]')?.addEventListener('click',()=>{guardaCampos();hoja.condonarDesde=!hoja.condonarDesde;pintarHoja();b.querySelector('[data-cond-desde]')?.focus();});
  b.querySelectorAll('[data-motivo-chip]').forEach(x=>x.addEventListener('click',()=>{$('presMotivo')?.remove();hoja.motivo=x.dataset.motivoChip;hoja.otro=false;irAPaso(pasoFinal());}));
  b.querySelector('[data-motivo-otro]')?.addEventListener('click',()=>{hoja.otro=true;hoja.motivo=MOTIVOS_TODOS.includes(hoja.motivo)?'':hoja.motivo;hoja.error='';pintarHoja();$('presMotivo')?.focus();});
  b.querySelectorAll('[data-ir]').forEach(x=>x.addEventListener('click',()=>irAPaso(Number(x.dataset.ir))));
  b.querySelectorAll('[data-fam-quien]').forEach(x=>x.addEventListener('click',()=>{
    if(x.getAttribute('aria-disabled')==='true')return;
    guardaCampos();const id=x.dataset.famQuien,sel=new Set(hoja.ids||[]);
    if(sel.has(id))sel.delete(id);else sel.add(id);
    hoja.ids=[...sel];hoja.partes=undefined;hoja.error='';pintarHoja();b.querySelector(`[data-fam-quien="${CSS.escape(id)}"]`)?.focus();
  }));
  b.querySelectorAll('[data-fam-paq]').forEach(x=>x.addEventListener('click',()=>{
    guardaCampos();const v=x.dataset.famPaq;
    if(v!==hoja.paquete)hoja.partes=undefined;
    hoja.paquete=v;hoja.error='';
    if(v==='especial'){pintarHoja();$('famTotal')?.focus();return;}
    hoja.total=Number(famPaquete()?.fee||0);irAPaso(3);
  }));
  b.querySelectorAll('[data-fam-rep]').forEach(x=>x.addEventListener('click',()=>{
    guardaCampos();hoja.partes=(x.dataset.famRep==='igual'?repartoIgual:repartoMayorCompleto)(famElegidos(),hoja.total);hoja.error='';pintarHoja();
    b.querySelector(`[data-fam-rep="${x.dataset.famRep}"]`)?.focus();
  }));
  b.querySelectorAll('[data-fam-parte]').forEach(x=>x.addEventListener('input',()=>{
    hoja.partes={...(hoja.partes||{}),[x.dataset.famParte]:x.value};hoja.error='';
    b.querySelector('.flujo .pres-error')?.remove();famActualiza();
  }));
  b.querySelector('[data-fam-listo]')?.addEventListener('click',()=>cerrarHoja());
  b.querySelector('[data-fam-deshacer]')?.addEventListener('click',()=>{guardaCampos();hoja.deshacer=true;hoja.error='';pintarHoja();});
  b.querySelector('[data-fam-no-deshacer]')?.addEventListener('click',()=>{hoja.deshacer=false;hoja.error='';pintarHoja();});
  b.querySelector('#famTotal')?.addEventListener('input',()=>{if(hoja)hoja.error='';b.querySelector('.flujo .pres-error')?.remove();});
  // Al corregir, el aviso de error se va: ya no aplica a lo que se escribe.
  b.querySelectorAll('.flujo :is(#presMonto,#presMotivo)').forEach(x=>x.addEventListener('input',()=>{if(hoja)hoja.error='';b.querySelector('.flujo .pres-error')?.remove();}));
}

/* ===== El detalle de un mes (23/12/2026) =====
   Presidencia: "si le das clic al mes, que puedas ver cuándo se hizo ese pago
   y que tenga el botón de condonar". Cada cargo del mes con sus pagos (día,
   método, monto) y lo que ya se quitó. Quien ajusta ve "Condonar" en rojo y
   "¿Era de otro mes?" en cada pago; quien cobra, "Cobrar". */
const mesLargo=k=>{const d=new Date(`${k}-01T12:00:00`);if(Number.isNaN(d.getTime()))return k;const t=new Intl.DateTimeFormat('es-MX',{month:'long',year:'numeric'}).format(d);return t[0].toUpperCase()+t.slice(1);};
const MES_CORTO=p=>p?new Intl.DateTimeFormat('es-MX',{month:'short'}).format(new Date(`${String(p).slice(0,10)}T12:00:00`)).replace('.',''):'';
function nombreDeCargo(c,todos=[]){
  if(c.type==='other'&&c.concept)return c.concept;
  if(c.type==='late_fee'){const padre=todos.find(x=>x.id===c.parentId);return padre&&padre.type!=='monthly_fee'?`Recargo de ${chargeLabel(padre.type).toLowerCase()}`:'Recargo';}
  return chargeLabel(c.type);
}
const ESTADO_CARGO={pagado:'Pagado',debe:'Debe',parcial:'Debe una parte',quitado:'Condonado'};
/* ===== Condonar y Mover pago, paso a paso (23/12/2026) =====
   Presidencia: "botones grandes siguiendo una secuencia, que sea muy
   intuitivo". Una pregunta por pantalla y un botón grande para seguir:
     Condonar:   1 Qué → 2 Por qué → 3 Confirmar
     Mover pago: 1 A dónde → 2 Cuánto → 3 Por qué → 4 Confirmar
   Elegir un motivo ya avanza; "Otro motivo" deja escribirlo. Nada se guarda
   hasta el botón del último paso. */
const AYUDA_MOTIVO={
  'Error del sistema anterior':'Viene mal desde el sistema viejo',
  'Recargo por error: pagó a tiempo':'Pagó antes del día límite',
  'Mal configurado (paquete o academia)':'Se le cobró algo que no le toca',
  'Acuerdo con Presidencia':'Se le perdonó por acuerdo',
  'El pago era de otro mes':'Se aplicó al mes equivocado',
  'Se aplicó a la academia y era la mensualidad':'La academia no se cobra aparte'
};
const MOTIVOS_TODOS=[...MOTIVOS_CONDONAR,...MOTIVOS_MOVER];
const pasoFinal=()=>hoja?.tipo==='mover'||hoja?.tipo==='familia'?4:hoja?.tipo==='corregir'?2:3;
const PASOS={corregir:['Por qué','Confirmar'],condonar:['Qué','Por qué','Confirmar'],mover:['A dónde','Cuánto','Por qué','Confirmar'],familia:['Quiénes','Precio','Reparto','Confirmar']};
function pasosHtml(){
  const lista=PASOS[hoja.tipo],p=hoja.paso||1;
  return `<ol class="flujo-pasos" aria-label="Paso ${p} de ${lista.length}">${lista.map((t,i)=>`<li${i+1===p?' aria-current="step"':''}${i+1<p?' data-hecho':''}><span>${i+1<p?'✓':i+1}</span>${esc(t)}</li>`).join('')}</ol>`;
}
/* ===== Arreglar un pago, paso a paso (24/12/2026) =====
   Presidencia: "que sea estilo iOS, 1, 2, 3, 4, que no tenga que andar
   adivinando". Del pago sale un solo botón y una pregunta por pantalla:
     1 ¿Qué está mal?
       · Era de otra cosa (inscripción, uniforme…) → Editar pago, "Qué fue" (h164)
       · Era de otro mes o cargo → 2 ¿Qué parte? → Mover pago
       · Otro día o forma de pago → Editar pago
       · Este pago no existió → Eliminar: por qué → confirmar */
const MOTIVOS_ELIMINAR=['Se registró dos veces','Se capturó a otro Tanner','El dinero no entró','Fue una prueba'];
Object.assign(AYUDA_MOTIVO,{'Se registró dos veces':'Ya estaba capturado','Se capturó a otro Tanner':'Hay que registrarlo en su ficha','El dinero no entró':'No llegó a la caja ni al banco','Fue una prueba':'No era un pago de verdad'});
MOTIVOS_TODOS.push(...MOTIVOS_ELIMINAR);
function lineasArreglables(){
  const det=pagos.get(hoja.payment);
  return desglosePago(det).map(x=>({...x,cargo:cargoDeLinea(x,ultimo?.ledger)})).filter(x=>x.cargo);
}
function hojaArreglar(){
  const pago=movDe(hoja.payment)||{},det=pagos.get(hoja.payment);
  const head=`<header class="pres-head"><div><h2 id="presTitle">Arreglar pago</h2><p>${esc(fmtDate(pago.date))} · ${money.format(Math.abs(Number(pago.amount||0)))}</p></div><button type="button" class="pres-close" data-pres-cerrar aria-label="Cerrar">×</button></header>`;
  const lineas=pago.aparte?[]:lineasArreglables(),hayOtros=cargosAbiertos().some(c=>seDebe(c.saldo));
  const op=(attr,ico,t,sub,extra='')=>`<button type="button" class="flujo-opcion arreglar-op${extra}" ${attr}><span class="arreglar-ico" aria-hidden="true">${ico}</span><strong>${t}</strong><small>${sub}</small></button>`;
  if(hoja.paso===2){
    return head+`<div class="flujo">${pregunta('¿Qué parte está mal?','Toca lo que no era.')}<div class="flujo-opciones">${lineas.map(x=>`<button type="button" class="flujo-opcion" data-arreglar-linea="${esc(x.cargo)}"><strong>${esc(x.titulo)}</strong><small>${money.format(x.monto)} de este pago</small></button>`).join('')}</div>${pie('',1)}</div>`;
  }
  const opciones=[
    det&&!det.locked?op('data-arreglar-que="tipo"',shellIcon('ledger'),'Era de otra cosa','Inscripción, mensualidad, uniforme, torneo…'):'',
    lineas.length&&hayOtros?op('data-arreglar-que="otra"',shellIcon('list'),'Era de otro mes o cargo','Se aplicó a un mes o cargo que no era'):'',
    op('data-arreglar-que="fecha"',shellIcon('calendar'),'Otro día o forma de pago','Pagó otro día, o con transferencia o tarjeta'),
    pago.aparte?'':op('data-arreglar-que="eliminar"',shellIcon('moneyOut'),'Este pago no existió','Se capturó doble, a otro Tanner o no entró',' arreglar-peligro')];
  return head+`<div class="flujo">${pregunta('¿Qué está mal?','Toca lo que pasó. Nada se guarda hasta el final.')}<div class="flujo-opciones">${opciones.join('')}</div></div>`;
}
// "Atrás" en el primer paso de Mover o Eliminar, si se llegó desde Arreglar.
const volverArreglar=()=>hoja?.desdeArreglar?`<div class="flujo-pie"><button type="button" class="flujo-atras" data-arreglar="${esc(hoja.desdeArreglar)}">Atrás</button></div>`:'';
function hojaEliminar(err){
  const pago=movDe(hoja.payment)||{},monto=money.format(Math.abs(Number(pago.amount||0)));
  const head=`<header class="pres-head"><div><h2 id="presTitle">Eliminar pago</h2><p>${esc(fmtDate(pago.date))} · ${monto}</p></div><button type="button" class="pres-close" data-pres-cerrar aria-label="Cerrar">×</button></header>`;
  const cuerpo=hoja.paso===1?motivosHtml(MOTIVOS_ELIMINAR,0)+volverArreglar()
    :`<div class="flujo-resumen flujo-resumen-eliminar" tabindex="-1"><span>Vas a eliminar</span><strong>${monto}</strong>
        <ul><li><span>Pago del</span><b>${esc(fmtDate(pago.date))}</b></li><li><span>Lo que cubría</span><b>Vuelve a quedar pendiente</b></li></ul>
        <p class="flujo-motivo">“${esc(hoja.motivo)}”</p>
        <p class="flujo-queda">No se borra del historial: queda en Cambios al saldo con tu nombre.</p></div>
      <form id="presForm" class="pres-form" novalidate>${err}${pie(`<button type="submit" class="pres-primary flujo-sigue flujo-peligro"${hoja.enviando?' disabled':''}>${hoja.enviando?'Un momento…':`Sí, eliminar ${monto}`}</button>`,1)}</form>`;
  return head+pasosHtml()+`<div class="flujo">${cuerpo}</div>`;
}
const pregunta=(t,sub='')=>`<div class="flujo-pregunta"><h3>${esc(t)}</h3>${sub?`<p>${sub}</p>`:''}</div>`;
const pie=(principal,atras=0)=>`<div class="flujo-pie">${principal}${atras?`<button type="button" class="flujo-atras" data-ir="${atras}">Atrás</button>`:''}</div>`;
function motivosHtml(lista,atras){
  const otro=hoja.otro||(!!hoja.motivo&&!lista.includes(hoja.motivo));
  return pregunta(hoja.tipo==='mover'?'¿Por qué se mueve?':hoja.tipo==='corregir'?'¿Por qué se elimina?':'¿Por qué se condona?','Toca uno: queda en el registro con tu nombre.')
    +`<div class="flujo-opciones">${lista.map(m=>`<button type="button" class="flujo-opcion" data-motivo-chip="${esc(m)}" aria-pressed="${hoja.motivo===m}"><strong>${esc(m)}</strong><small>${esc(AYUDA_MOTIVO[m]||'')}</small></button>`).join('')}
      <button type="button" class="flujo-opcion" data-motivo-otro aria-pressed="${otro}"><strong>Otro motivo</strong><small>Escríbelo tú</small></button></div>`
    +(otro?`<label class="flujo-campo">Escribe el motivo<textarea id="presMotivo" rows="2" maxlength="300" placeholder="Ej. Beca acordada en junta">${esc(MOTIVOS_TODOS.includes(hoja.motivo)?'':hoja.motivo||'')}</textarea></label>`:'')
    +(hoja.error?`<div class="pres-error" role="alert">${esc(hoja.error)}</div>`:'')
    +pie(otro?`<button type="button" class="flujo-sigue" data-ir="${pasoFinal()}">Siguiente</button>`:'',atras);
}
// Avanzar revisa el paso en el que va; regresar nunca se detiene.
function irAPaso(n){
  if(!hoja)return;
  guardaCampos();hoja.error='';
  const p=hoja.paso||1;
  if(n>p){
    if(hoja.tipo==='condonar'&&p===1&&!totalSeleccion(cargosAbiertos(),hoja.sel||[]).n){hoja.error='Marca al menos un cargo.';pintarHoja();return;}
    if(hoja.tipo==='mover'&&p===1&&!hoja.hacia){hoja.error='Elige a qué cargo va el pago.';pintarHoja();return;}
    if(hoja.tipo==='mover'&&p===2){
      const hacia=cargosAbiertos().find(c=>c.id===hoja.hacia);
      if(hoja.monto===undefined||hoja.cuanto!=='otro')hoja.monto=maximoMover(hoja.cubre,hacia?.saldo);
      const e=validaMover({monto:hoja.monto,cubre:hoja.cubre,saldoDestino:hacia?.saldo,desde:hoja.desde,hacia:hoja.hacia,motivo:'xxxxx'});
      if(e){hoja.error=e;pintarHoja();return;}
    }
    if(hoja.tipo==='familia'){
      if(p===1&&famElegidos().length<2){hoja.error='Elige al menos dos Tanners.';pintarHoja();return;}
      if(p<=2&&n>=3){
        const t=Number(hoja.total);
        if(!(t>0)){hoja.error='Escribe cuánto paga la familia al mes.';pintarHoja();return;}
        if(t>100000){hoja.error='El total es demasiado alto.';pintarHoja();return;}
        const ids=famElegidos().map(c=>c.id);
        if(!hoja.partes||ids.some(id=>hoja.partes[id]===undefined)||Math.abs(sumaPartes(Object.fromEntries(ids.map(id=>[id,hoja.partes[id]])))-t)>0.004)hoja.partes=repartoMayorCompleto(famElegidos(),t);
      }
      if(p===3&&n>=4){const e=validaReparto(famElegidos().map(c=>c.id),hoja.partes||{},hoja.total);if(e){hoja.error=e;pintarHoja();return;}}
    }
    if(hoja.tipo!=='familia'&&n===pasoFinal()&&String(hoja.motivo||'').trim().length<5){hoja.error='Escribe el motivo (al menos 5 letras): queda en el registro.';pintarHoja();return;}
  }
  hoja.paso=n;pintarHoja();
  const s=$('presSheet');if(s)s.scrollTop=0;
  setTimeout(()=>($('presSheet')?.querySelector('.fam-pregunta,.flujo-pregunta h3,.flujo-resumen'))?.focus?.(),30);
}
function hojaCondonar(nombre,err){
  const lista=cargosAbiertos().filter(c=>seDebe(c.saldo));
  const cab=`<header class="pres-head"><div><h2 id="presTitle">Condonar</h2><p>${esc(nombre)}</p></div><button type="button" class="pres-close" data-pres-cerrar aria-label="Cerrar">×</button></header>`;
  if(!lista.length)return cab+'<p class="pres-nota">No debe nada: no hay qué condonar.</p>';
  hoja.sel??=seleccionRapida(lista,'todo');hoja.paso??=1;
  const {n,total}=totalSeleccion(lista,hoja.sel),debeHoy=lista.reduce((t,c)=>t+c.saldo,0);
  const queda=Math.max(0,Math.round((debeHoy-total)*100)/100),marcado=new Set(hoja.sel);
  let cuerpo='';
  if(hoja.paso===1){
    cuerpo=pregunta('¿Qué vas a condonar?','Toca los cargos que no debe.')
      +`<div class="cond-rapidos" role="group" aria-label="Marcar">${[['todo','Todo'],['recargos','Sólo recargos'],['nada','Ninguno']].map(([k,l])=>`<button type="button" data-sel="${k}">${l}</button>`).join('')}</div>
      <div class="flujo-opciones">${lista.map(c=>`<button type="button" class="flujo-opcion flujo-check" role="checkbox" aria-checked="${marcado.has(c.id)}" data-cond="${esc(c.id)}"><span class="flujo-caja" aria-hidden="true">${marcado.has(c.id)?'✓':''}</span><strong>${esc(c.texto)}</strong><b>${money.format(c.saldo)}</b></button>`).join('')}</div>`
      +(hoja.error?`<div class="pres-error" role="alert">${esc(hoja.error)}</div>`:'')
      +pie(`<button type="button" class="flujo-sigue"${n?'':' disabled'} data-ir="2">${n?`Siguiente · ${n} cargo${n===1?'':'s'} · ${money.format(total)}`:'Marca al menos un cargo'}</button>`);
  }else if(hoja.paso===2){
    cuerpo=motivosHtml(MOTIVOS_CONDONAR,1);
  }else{
    const elegidos=lista.filter(c=>marcado.has(c.id));
    cuerpo=`<div class="flujo-resumen" tabindex="-1"><span>Vas a condonar</span><strong>${money.format(total)}</strong>
        <ul>${elegidos.map(c=>`<li><span>${esc(c.texto)}</span><b>${money.format(c.saldo)}</b></li>`).join('')}</ul>
        <p class="flujo-motivo">“${esc(hoja.motivo)}”</p>
        <p class="flujo-queda">Queda debiendo <b>${money.format(queda)}</b></p></div>
      <form id="presForm" class="pres-form">${err}${pie(`<button type="submit" class="pres-primary pres-primary-peligro flujo-sigue"${hoja.enviando?' disabled':''}>${hoja.enviando?'Un momento…':`Sí, condonar ${money.format(total)}`}</button>`,2)}</form>`;
  }
  return cab+pasosHtml()+`<div class="flujo">${cuerpo}</div>`;
}
function hojaMover(err){
  const destinos=cargosAbiertos().filter(c=>seDebe(c.saldo)&&c.id!==hoja.desde);
  const cab=`<header class="pres-head"><div><h2 id="presTitle">Mover pago</h2><p>Pago del ${esc(fmtDate(hoja.fecha))} · hoy cubre ${esc(hoja.desdeTexto)}</p></div><button type="button" class="pres-close" data-pres-cerrar aria-label="Cerrar">×</button></header>`;
  if(!destinos.length)return cab+'<p class="pres-nota">No hay otro cargo pendiente a dónde pasar este pago.</p>';
  hoja.paso??=1;hoja.cuanto??='todo';
  const hacia=destinos.find(c=>c.id===hoja.hacia);
  const max=hacia?maximoMover(hoja.cubre,hacia.saldo):0;
  let cuerpo='';
  if(hoja.paso===1){
    cuerpo=pregunta('¿A qué cargo va este pago?',`Hoy cubre <b>${esc(hoja.desdeTexto)}</b> con ${money.format(hoja.cubre)}.`)
      +`<div class="flujo-opciones">${destinos.map(c=>`<button type="button" class="flujo-opcion flujo-destino" data-hacia="${esc(c.id)}" aria-pressed="${c.id===hoja.hacia}"><strong>${esc(c.texto)}</strong><small>Debe ${money.format(c.saldo)}</small></button>`).join('')}</div>`
      +(hoja.error?`<div class="pres-error" role="alert">${esc(hoja.error)}</div>`:'')+volverArreglar();
  }else if(hoja.paso===2){
    const otro=hoja.cuanto==='otro';
    cuerpo=pregunta('¿Cuánto se pasa?',`A <b>${esc(hacia?.texto||'')}</b>.`)
      +`<div class="flujo-opciones flujo-dos"><button type="button" class="flujo-opcion" data-cuanto="todo" aria-pressed="${!otro}"><strong>${money.format(max)}</strong><small>Lo más que se puede</small></button>
        <button type="button" class="flujo-opcion" data-cuanto="otro" aria-pressed="${otro}"><strong>Otra cantidad</strong><small>Escríbela</small></button></div>`
      +(otro?`<label class="flujo-campo">¿Cuánto?<input id="presMonto" type="number" inputmode="decimal" min="0.01" step="0.01" value="${esc(String(hoja.monto??''))}" placeholder="${max}"></label>`:'')
      +`<button type="button" class="flujo-opcion flujo-check" role="checkbox" aria-checked="${!!hoja.condonarDesde}" data-cond-desde><span class="flujo-caja" aria-hidden="true">${hoja.condonarDesde?'✓':''}</span><strong>Y condonar lo que quede de ${esc(hoja.desdeTexto)}</strong><small>Úsalo si ese cargo nunca debió existir</small></button>`
      +(hoja.error?`<div class="pres-error" role="alert">${esc(hoja.error)}</div>`:'')
      +pie(`<button type="button" class="flujo-sigue" data-ir="3">Siguiente</button>`,1);
  }else if(hoja.paso===3){
    cuerpo=motivosHtml(MOTIVOS_MOVER,2);
  }else{
    cuerpo=`<div class="flujo-resumen flujo-resumen-mover" tabindex="-1"><span>Vas a mover</span><strong>${money.format(Number(hoja.monto))}</strong>
        <ul><li><span>Deja de cubrir</span><b>${esc(hoja.desdeTexto)}</b></li><li><span>Pasa a</span><b>${esc(hacia?.texto||'')}</b></li>${hoja.condonarDesde?`<li><span>Y se condona lo que quede de</span><b>${esc(hoja.desdeTexto)}</b></li>`:''}</ul>
        <p class="flujo-motivo">“${esc(hoja.motivo)}”</p>
        <p class="flujo-queda">El dinero es el mismo: sólo cambia a qué cargo cubre.</p></div>
      <form id="presForm" class="pres-form" novalidate>${err}${pie(`<button type="submit" class="pres-primary flujo-sigue"${hoja.enviando?' disabled':''}>${hoja.enviando?'Un momento…':`Sí, mover ${money.format(Number(hoja.monto))}`}</button>`,3)}</form>`;
  }
  return cab+pasosHtml()+`<div class="flujo">${cuerpo}</div>`;
}
/* El paquete familiar, paso a paso (rediseño 23/12/2026).
   Presidencia: "es bien difícil para la gente usar sistemas... primero punto
   1, punto 2, punto 3, punto 4. Así, bien fácil". Cada paso es UNA pregunta
   con su número grande, tarjetas grandes para tocar y un botón abajo:
     1 ¿Quiénes pagan juntos?   tarjetas con la cara (iniciales) de cada niño
     2 ¿Cuánto pagan al mes?    el precio grande y cuánto se ahorran
     3 ¿Cuánto paga cada uno?   una barra que se llena con la parte de cada uno
     4 ¿Todo bien?              el antes y el después, y qué cambia
   Al guardar, una pantalla de "¡Listo!" en vez de cerrar de golpe. */
const famNormal=c=>Number(c.previousFee??c.fee??0);
function famElegidos(){
  const ids=new Set(hoja?.ids||[]);
  return ordenMayorPrimero((familia?.candidates||[]).filter(c=>ids.has(c.id)&&!c.otherFamily).map(c=>({...c,normal:famNormal(c)})));
}
const famPaquete=()=>(familia?.packages||[]).find(p=>p.id===hoja?.paquete);
// Cada niño con su color, siempre el mismo en los cuatro pasos y en la tarjeta.
const FAM_TONOS=['oro','acento','ok','tinta'];
const famTono=id=>FAM_TONOS[Math.max(0,ordenMayorPrimero(familia?.candidates||[]).findIndex(c=>c.id===id))%FAM_TONOS.length];
// Nombre y apellido paterno: "Adan Alonso Ibarra Acevedo" → AI.
const famIniciales=n=>{const a=String(n||'').trim().split(/\s+/).filter(Boolean);return ((a[0]?.[0]||'')+(a.length>=3?a[a.length-2][0]:a[1]?.[0]||'')).toUpperCase()||'T';};
const famCara=c=>`<span class="fam-cara" data-tono="${famTono(c.id)}" aria-hidden="true">${esc(famIniciales(c.name))}</span>`;
const famCorto=n=>{const a=String(n||'').trim().split(/\s+/);return a.length>2?`${a[0]} ${a[a.length-2]}`:a.join(' ');};
function famPregunta(n,t,sub){
  return `<div class="fam-pregunta" tabindex="-1"><span class="fam-num" aria-hidden="true">${n}</span><div><p class="fam-eyebrow">Paso ${n} de 4</p><h3>${esc(t)}</h3>${sub?`<p>${sub}</p>`:''}</div></div>`;
}
function famAhorroChip(separado,total){
  const d=Math.round((separado-total)*100)/100;
  if(!(total>0))return '';
  return d>0?`<span class="fam-chip" data-tono="ok">Ahorran ${money.format(d)}</span>`:d<0?`<span class="fam-chip" data-tono="aviso">${money.format(-d)} más que por separado</span>`:'<span class="fam-chip">Igual que por separado</span>';
}
// La barra del reparto: cada niño un pedazo de su color; se llena hasta el total.
function famBarra(sel,total){
  const t=Number(total)||0;
  const seg=sel.map(c=>{const v=Math.max(0,Number(hoja.partes?.[c.id])||0);return {c,v,pct:t>0?Math.min(100,v/t*100):0};});
  return `<div class="fam-barra" role="img" aria-label="Reparto de la familia">${seg.map(x=>`<i data-tono="${famTono(x.c.id)}" data-fam-seg="${esc(x.c.id)}" style="width:${x.pct.toFixed(2)}%"></i>`).join('')}</div>`;
}
function famSumaTexto(){
  const ids=famElegidos().map(c=>c.id),t=Number(hoja.total);
  const s=sumaPartes(Object.fromEntries(ids.map(id=>[id,Number(hoja.partes?.[id])||0])));
  const e=validaReparto(ids,hoja.partes||{},t);
  return e?`Suman ${money.format(s)}. ${e}`:`✓ Suman ${money.format(s)}: justo el total.`;
}
// Al escribir una parte se actualizan la barra y el medidor sin repintar (no se pierde el cursor).
function famActualiza(){
  const b=$('presBody');if(!b||!hoja)return;
  const t=Number(hoja.total)||0,ok=!validaReparto(famElegidos().map(c=>c.id),hoja.partes||{},t);
  b.querySelectorAll('[data-fam-seg]').forEach(x=>{const v=Math.max(0,Number(hoja.partes?.[x.dataset.famSeg])||0);x.style.width=`${t>0?Math.min(100,v/t*100).toFixed(2):0}%`;});
  const q=$('famSuma');if(q){q.textContent=famSumaTexto();q.toggleAttribute('data-ok',ok);}
}
function abrirFamilia(regreso){
  const f=familia?.family,cands=familia?.candidates||[];
  const ids=f?f.members.map(m=>m.id):cands.filter(c=>!c.otherFamily).map(c=>c.id);
  abrirHoja('familia',{ids,paso:f?3:1,familyId:f?.id||null,
    partes:f?Object.fromEntries(f.members.map(m=>[m.id,Number(m.share)])):undefined,
    total:f?Number(f.total):undefined,paquete:f?(f.packageId||'especial'):undefined,
    nombre:f?.name||nombreSugerido([ultimo?.player?.last_name]),regreso});
}
function hojaFamilia(err){
  const f=familia?.family,cands=familia?.candidates||[];
  const cab=`<header class="pres-head"><div><h2 id="presTitle">${hoja.deshacer?'Deshacer la familia':'Paquete familiar'}</h2><p>${esc(f?.name||hoja.nombre||'Un precio para los hermanos')}</p></div><button type="button" class="pres-close" data-pres-cerrar aria-label="Cerrar">×</button></header>`;
  const error=hoja.error?`<div class="pres-error" role="alert">${esc(hoja.error)}</div>`:'';
  if(hoja.hecho){
    const h=hoja.hecho;
    return `<div class="flujo fam-listo" tabindex="-1"><span class="fam-listo-check" aria-hidden="true">✓</span>
      <h3>${h.deshecha?'Listo: se deshizo la familia':`¡Listo! ${esc(h.nombre)}`}</h3>
      <p>${h.deshecha?'Cada niño regresa a lo que pagaba desde su próxima mensualidad.':`Pagan <b>${money.format(h.total)}</b> al mes desde su próxima mensualidad.`}</p>
      ${h.deshecha?'':`<ol class="fam-pasos-listo"><li>Cada mes, a cada niño se le carga su parte.</li><li>Se les cobra junto, en un solo folio.</li><li>Si pagan tarde, un solo recargo para la familia.</li></ol>`}
      <button type="button" class="pres-primary flujo-sigue" data-fam-listo>${h.deshecha?'Cerrar':'Ver la familia'}</button></div>`;
  }
  if(hoja.deshacer){
    return cab+`<div class="flujo"><div class="flujo-resumen fam-resumen" tabindex="-1"><span>Cada niño regresa a lo que pagaba</span><strong>${esc(f?.name||'')}</strong>
      <ul>${ordenMayorPrimero(f?.members||[]).map(m=>`<li><span class="fam-fila-nombre">${famCara(m)}${esc(m.name)}</span><b>${money.format(Number(m.previousFee??m.share))} al mes</b></li>`).join('')}</ul>
      <p class="flujo-queda">Rige desde su próxima mensualidad. Lo ya cobrado no cambia.</p></div>
      <form id="presForm" class="pres-form">${err}${pie(`<button type="submit" class="pres-primary pres-primary-peligro flujo-sigue"${hoja.enviando?' disabled':''}>${hoja.enviando?'Un momento…':'Sí, deshacer la familia'}</button>`)}<button type="button" class="flujo-atras" data-fam-no-deshacer>No, regresar</button></form></div>`;
  }
  if(cands.filter(c=>!c.otherFamily).length<2)return cab+'<p class="pres-nota">No encontramos hermanos de este Tanner en el club. Para juntarlos, registra al mismo papá, mamá o tutor en los dos perfiles.</p>';
  hoja.paso??=1;
  const sel=famElegidos(),separado=sel.reduce((t,c)=>t+c.normal,0);
  let cuerpo='';
  if(hoja.paso===1){
    const marcados=new Set(hoja.ids);
    cuerpo=famPregunta(1,'¿Quiénes pagan juntos?','Toca a cada hermano. Salen los que tienen el mismo papá, mamá o tutor.')
      +`<div class="flujo-opciones">${ordenMayorPrimero(cands).map(c=>{
        const yo=c.id===playerId,otra=!!c.otherFamily,on=marcados.has(c.id)&&!otra;
        const sub=otra?`Ya está en ${c.otherFamily}`:[c.category,yo?'este Tanner':''].filter(Boolean).join(' · ');
        return `<button type="button" class="flujo-opcion fam-nino" role="checkbox" aria-checked="${on}" data-fam-quien="${esc(c.id)}"${otra?' aria-disabled="true"':''}>${famCara(c)}<span class="fam-nino-txt"><strong>${esc(famCorto(c.name))}</strong><small>${esc(sub)}</small></span><span class="fam-nino-precio"><b>${money.format(famNormal(c))}</b><small>al mes</small></span><span class="fam-palomita" aria-hidden="true">${on?'✓':''}</span></button>`;
      }).join('')}</div>`
      +(sel.length>=2?`<p class="fam-total-hoy">Hoy pagan <b>${money.format(separado)}</b> al mes por separado.</p>`:'')
      +error+pie(`<button type="button" class="flujo-sigue"${sel.length>=2?'':' disabled'} data-ir="2">${sel.length>=2?`Siguiente · ${sel.length} Tanners`:'Elige al menos dos Tanners'}</button>`);
  }else if(hoja.paso===2){
    const esp=hoja.paquete==='especial';
    cuerpo=famPregunta(2,'¿Cuánto pagan al mes entre todos?',`Por separado pagan <b>${money.format(separado)}</b>. Elige un paquete o escribe un precio especial.`)
      +`<div class="flujo-opciones">${(familia.packages||[]).map(p=>`<button type="button" class="flujo-opcion fam-precio" data-fam-paq="${esc(p.id)}" aria-pressed="${hoja.paquete===p.id}"><span class="fam-precio-txt"><strong>${esc(p.name)}</strong>${famAhorroChip(separado,Number(p.fee))}</span><b class="fam-precio-monto">${money.format(Number(p.fee))}</b></button>`).join('')}
        <button type="button" class="flujo-opcion fam-precio" data-fam-paq="especial" aria-pressed="${esp}"><span class="fam-precio-txt"><strong>Precio especial</strong><small>Un trato con esta familia</small></span><b class="fam-precio-monto">✎</b></button></div>`
      +(esp?`<label class="flujo-campo fam-total-campo">¿Cuánto pagan entre todos al mes?<span class="fam-peso fam-peso-grande">$<input id="famTotal" type="number" inputmode="decimal" min="0.01" step="0.01" value="${esc(String(hoja.total??''))}" placeholder="1100"></span></label>`:'')
      +error+pie(esp?'<button type="button" class="flujo-sigue" data-ir="3">Siguiente</button>':'',1);
  }else if(hoja.paso===3){
    const total=Number(hoja.total),ok=!validaReparto(sel.map(c=>c.id),hoja.partes||{},total);
    cuerpo=famPregunta(3,'¿Cuánto paga cada uno?',`Entre todos, <b>${money.format(total)}</b> al mes. Usa un atajo o escribe lo que acordaron.`)
      +`<div class="fam-atajos" role="group" aria-label="Repartir"><button type="button" data-fam-rep="mayor"><strong>El mayor completo</strong><small>El descuento va al menor</small></button><button type="button" data-fam-rep="igual"><strong>${sel.length===2?'Mitad y mitad':'Partes iguales'}</strong><small>Todos pagan lo mismo</small></button></div>
        ${famBarra(sel,total)}
        <div class="fam-reparto">${sel.map(c=>`<label class="fam-parte-campo">${famCara(c)}<span class="fam-parte-txt"><strong>${esc(famCorto(c.name))}</strong><small>Pagaba ${money.format(c.normal)}</small></span><span class="fam-peso">$<input data-fam-parte="${esc(c.id)}" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(String(hoja.partes?.[c.id]??''))}" aria-label="Cuánto paga ${esc(c.name)}"></span></label>`).join('')}</div>
        <p class="fam-suma" id="famSuma" aria-live="polite"${ok?' data-ok':''}>${esc(famSumaTexto())}</p>`
      +error+pie('<button type="button" class="flujo-sigue" data-ir="4">Siguiente</button>',2);
  }else{
    const total=Number(hoja.total),ah=ahorro(sel,total);
    cuerpo=famPregunta(4,'¿Todo bien?','Revisa y guarda. Puedes cambiarlo cuando quieras.')
      +`<div class="fam-ticket" tabindex="-1">
        <label class="fam-ticket-nombre"><span>Nombre de la familia</span><input id="famNombre" maxlength="80" value="${esc(hoja.nombre||'')}"></label>
        <div class="fam-ticket-total"><span>La familia paga</span><strong>${money.format(total)}</strong><small>al mes</small>${ah>0?`<span class="fam-chip" data-tono="ok">Se ahorran ${money.format(ah)} al mes</span>`:''}</div>
        <ul class="fam-ticket-lista">${sel.map(c=>`<li>${famCara(c)}<span class="fam-fila-nombre">${esc(famCorto(c.name))}</span><span class="fam-antes-ahora"><s>${money.format(c.normal)}</s><b>${money.format(Number(hoja.partes?.[c.id]||0))}</b></span></li>`).join('')}</ul>
        <ol class="fam-pasos-listo"><li>Empieza en su próxima mensualidad; lo ya cobrado no cambia.</li><li>Se les cobra junto, en un solo folio.</li><li>Si pagan tarde, un solo recargo para la familia.</li></ol>
      </div>
      <form id="presForm" class="pres-form" novalidate>${err}
        ${pie(`<button type="submit" class="pres-primary flujo-sigue"${hoja.enviando?' disabled':''}>${hoja.enviando?'Un momento…':'Sí, guardar la familia'}</button>`,3)}
        ${f?'<button type="button" class="fam-deshacer" data-fam-deshacer>Deshacer la familia</button>':''}</form>`;
  }
  return cab+pasosHtml()+`<div class="flujo">${cuerpo}</div>`;
}
async function enviarFamilia(){
  const org=ctx.organization_id,f=familia?.family;
  if(hoja.deshacer){
    hoja.enviando=true;pintarHoja();
    try{await rpc('v2_dissolve_family_group',{organization_id:org,family_id:f?.id});}
    catch(e){hoja.enviando=false;hoja.error=amable(e);pintarHoja();return;}
    hoja.hecho={deshecha:true};
  }else{
    const ids=famElegidos().map(c=>c.id),nombre=String(hoja.nombre||'').trim();
    const e=validaReparto(ids,hoja.partes||{},hoja.total)||(nombre.length<3?'Ponle nombre a la familia.':'');
    if(e){hoja.error=e;pintarHoja();return;}
    hoja.enviando=true;pintarHoja();
    try{
      await rpc('v2_save_family_group',{organization_id:org,family_id:hoja.familyId||null,name:nombre,
        package_id:hoja.paquete&&hoja.paquete!=='especial'?hoja.paquete:null,
        members:ids.map(id=>({playerId:id,share:Math.round(Number(hoja.partes[id])*100)/100}))});
    }catch(e){hoja.enviando=false;hoja.error=amable(e);pintarHoja();return;}
    hoja.hecho={nombre,total:Number(hoja.total)};
  }
  // La pantalla de "¡Listo!" se queda; la ficha se actualiza detrás.
  hoja.enviando=false;pintarHoja();
  setTimeout(()=>$('presBody')?.querySelector('.fam-listo')?.focus(),30);
  const esta=hoja;
  await render();
  if(hoja===esta)pintarHoja();
}
function hojaMes(){
  const det=hoja.detalle;
  if(hoja.cargando)return '<p class="pres-nota mes-cargando">Cargando el mes…</p>';
  if(!det)return `<div class="pres-error" role="alert">${esc(hoja.error||'No se pudo cargar el mes.')}</div>`;
  const cargos=det.charges||[];
  if(!cargos.length)return '<p class="pres-nota">Este mes no tiene cargos.</p>';
  const r=resumenMes(cargos),ajusta=!!det.canAdjust&&!!ultimo?.canAdjust;
  const abiertos=cargosAbiertos().filter(c=>seDebe(c.saldo));
  const caja=(t,v,extra='')=>`<div${extra}><span>${t}</span><b>${money.format(v)}</b></div>`;
  const tarjetas=cargos.map(c=>{
    const est=estadoCargo(c),nom=nombreDeCargo(c,cargos);
    const pagos=(c.payments||[]).map(p=>{
      const otros=ajusta&&abiertos.some(x=>x.id!==c.id);
      const de=Number(p.paymentTotal)>Number(p.amount)+0.004?` · de un pago de ${money.format(Number(p.paymentTotal))}`:'';
      return `<div class="mes-pago">${shellIcon('check')}<span><strong>Pagó ${money.format(Number(p.amount))}</strong><small>${esc(fmtDate(p.date))}${p.method?` · ${esc(METODO_PAGO[p.method]||p.method)}`:''}${p.reference&&p.reference!==METODO_PAGO[p.method]?` · ${esc(p.reference)}`:''}${de}</small></span>${otros?`<button type="button" class="mes-link" data-mover="${esc(p.paymentId)}" data-desde="${esc(c.id)}" data-cubre="${esc(String(p.amount))}" data-fecha="${esc(String(p.date||''))}" data-texto="${esc(`${nom} · ${MES_CORTO(det.period)}`)}">¿Era de otro mes?</button>`:''}</div>`;
    }).join('');
    const quitas=(c.adjustments||[]).map(a=>`<div class="mes-ajuste">${shellIcon('settings')}<span><strong>${esc(TIPO_CAMBIO[a.type]||'Ajuste')} ${money.format(Number(a.amount))}</strong>${a.reason?`<small>“${esc(a.reason)}”</small>`:''}</span></div>`).join('');
    const nada=!pagos&&!quitas&&seDebe(c.balance)?`<p class="mes-sin">Sin pagos todavía${c.dueDate?` · vencía el ${esc(fmtDate(c.dueDate))}`:''}</p>`:'';
    const condonar=ajusta&&seDebe(c.balance)?`<button type="button" class="pres-peligro" data-condonar-uno="${esc(c.id)}">Condonar ${money.format(Number(c.balance))}</button>`:'';
    return `<article class="mes-cargo" data-estado="${est}"><header><strong>${esc(nom)}</strong><b>${money.format(Number(c.amount))}</b></header><span class="mes-chip">${esc(ESTADO_CARGO[est])}${est==='debe'||est==='parcial'?` ${money.format(Number(c.balance))}`:''}</span>${pagos}${quitas}${nada}${condonar}</article>`;
  }).join('');
  const cobrar=seDebe(r.saldo)&&puedeCobrar()?`<button type="button" class="pres-primary" data-cobrar="${esc(hoja.mes)}">Cobrar ${money.format(r.saldo)}</button>`:'';
  const todo=ajusta&&r.porCondonar.length>1?`<button type="button" class="pres-peligro pres-peligro-lleno" data-condonar-mes>Condonar todo el mes · ${money.format(r.saldo)}</button>`:'';
  return `<div class="mes-hoja"><div class="mes-resumen" data-estado="${r.estado}">${caja('Cargado',r.cargado)}${caja('Pagado',r.pagado)}${r.quitado>0?caja('Condonado',r.quitado):''}${caja(seDebe(r.saldo)?'Debe':'Al corriente',r.saldo,' class="mes-debe"')}</div>${tarjetas}${cobrar||todo?`<div class="mes-acciones">${cobrar}${todo}</div>`:''}</div>`;
}
async function abreMes(key){
  abrirHoja('mes',{mes:key,cargando:true,detalle:null,regreso:`.tan-mes[data-mes="${CSS.escape(key)}"]`});
  const esta=hoja;
  try{esta.detalle=await rpc('v2_player_month_detail',{organization_id:ctx.organization_id,player_id:playerId,period:`${key}-01`});}
  catch(e){esta.error=amable(e);}
  esta.cargando=false;
  if(hoja===esta)pintarHoja();
}
/* "¿Qué fue este pago?" en Editar pago (h164). Cambiarlo mueve la cuenta, así
   que se dice antes de guardar qué va a pasar con lo que cubría. */
function queFue(d){
  if(!d)return '';
  if(d.locked)return `<p class="pres-nota"><b>${esc(TIPO_PAGO[d.type]||'Pago')}.</b> ${esc(d.locked)}</p>`;
  const ops=TIPOS_PAGO.includes(d.type)?TIPOS_PAGO:[d.type,...TIPOS_PAGO],cambia=hoja.que!==d.type;
  const cubria=(d.covers||[]).map(c=>`${cubrePago(c)} (${money.format(Number(c.amount))})`).join(', ');
  const aviso=!cambia?'':hoja.que==='mensualidad'?`Los ${money.format(Number(d.amount))} entran a su cuenta y cubren lo más viejo que deba.`
    :`${d.inAccount?(cubria?`Deja de cubrir ${cubria}: eso vuelve a quedar pendiente.`:'Sale de su cuenta.'):'Su saldo no cambia.'}${hoja.que==='inscripcion'?' Si tiene una inscripción por pagar, la cubre.':''}`;
  return `<div class="mov-que-fue"><span id="queFueT">¿Qué fue este pago?</span><div class="mov-tipos" role="radiogroup" aria-labelledby="queFueT">${ops.map(t=>`<button type="button" role="radio" aria-checked="${hoja.que===t}" data-que="${t}">${esc(TIPO_PAGO[t])}</button>`).join('')}</div>${cambia&&hoja.que==='otro'?`<label>¿Qué fue?<input id="presQue" type="text" maxlength="120" placeholder="Ej. Arbitraje" value="${esc(hoja.detalle||'')}"></label>`:''}${aviso?`<p class="pres-nota pres-sube" role="status">${esc(aviso)}</p>`:''}</div>`;
}
function engancharAjuste(x){x.addEventListener('click',()=>{guardaCampos();hoja.ajuste=x.dataset.ajuste;pintarHoja();});}
// Lo que pasa al guardar, dicho antes: sube el cargo, o se quita como
// descuento, condonación o corrección.
function cambioHtml(c,valor){
  const v=String(valor??'').trim()===''?NaN:Number(valor);
  if(!(v>=0))return '<p class="pres-nota">Escribe cuánto debe quedar (puede ser 0).</p>';
  const dif=Math.round((v-c.saldo)*100)/100;
  if(Math.abs(dif)<0.005)return '<p class="pres-nota">Escribe un monto distinto al que debe hoy.</p>';
  if(dif>0)return `<p class="pres-nota pres-sube">Sube <b>${money.format(dif)}</b>: el cargo queda en ${money.format(c.neto+dif)}.</p>`;
  return `<div class="pres-seg" role="radiogroup" aria-label="Cómo se quita">${TIPOS_AJUSTE.map(([k,l])=>`<button type="button" role="radio" aria-checked="${(hoja.ajuste||'discount')===k}" data-ajuste="${k}">${l}</button>`).join('')}</div>
    <p class="pres-nota">Se quitan <b>${money.format(-dif)}</b> y queda debiendo ${money.format(v)}.</p>`;
}
function guardaCampos(){
  if(!hoja)return;
  if($('presRef'))hoja.referencia=$('presRef').value;
  if($('presQue'))hoja.detalle=$('presQue').value;
  if($('presMotivo'))hoja.motivo=$('presMotivo').value;
  if($('presMonto'))hoja.monto=$('presMonto').value;
  if($('presConcepto'))hoja.concepto=$('presConcepto').value;
  if($('presFecha'))hoja.fecha=$('presFecha').value;
  if($('famTotal'))hoja.total=$('famTotal').value;
  if($('famNombre'))hoja.nombre=$('famNombre').value;
}
const ERRORES={
  'Adjustment exceeds outstanding balance':'No se puede quitar más de lo que se debe de ese cargo.',
  'Adjustment reason required':'Escribe el motivo (al menos 5 letras).',
  'Charge has no outstanding balance':'Ese cargo ya no tiene saldo pendiente.',
  'Amount must be greater than zero':'El monto debe ser mayor a cero.',
  'Not authorized':'No tienes permiso para hacer este cambio.',
  'Billing profile not found':'Este Tanner todavía no tiene cuota registrada. Dale de alta su cuota en Taquilla.'
};
// Sólo se quita un prefijo técnico ("Error: ..."); los mensajes del servidor
// ya vienen en español y pueden llevar dos puntos.
const amable=e=>{const m=String(e?.message||e||'');return ERRORES[m]||m.replace(/^(?:[A-Za-z]*Error|P\d{4})\b[^:]*:\s*/,'')||'No se pudo guardar. Intenta de nuevo.';};
async function enviarHoja(ev){
  ev.preventDefault();if(!hoja||hoja.enviando)return;
  guardaCampos();
  if(hoja.tipo==='familia'){hoja.error='';await enviarFamilia();return;}
  const motivo=String(hoja.motivo||'').trim(),monto=Number(hoja.monto);
  hoja.error='';
  if(hoja.tipo==='paquete'&&!hoja.codigo){hoja.error='Elige un paquete.';pintarHoja();return;}
  if(hoja.tipo==='paquete'&&hoja.codigo===paq?.package?.code){hoja.error='Ya tiene ese paquete.';pintarHoja();return;}
  if(hoja.tipo!=='favor'&&hoja.tipo!=='renovar'&&motivo.length<5){hoja.error='Escribe el motivo (al menos 5 letras): queda en el registro.';pintarHoja();return;}
  if(hoja.tipo==='cargo'&&!(monto>0)){hoja.error='Escribe un monto mayor a cero.';pintarHoja();return;}
  const cAj=hoja.tipo==='ajustar'?cargosAbiertos().find(c=>c.id===hoja.charge):null;
  if(hoja.tipo==='ajustar'&&!(String(hoja.monto??'').trim()!==''&&monto>=0)){hoja.error='Escribe cuánto debe quedar (puede ser 0).';pintarHoja();return;}
  if(hoja.tipo==='ajustar'&&cAj&&Math.abs(monto-cAj.saldo)<0.005){hoja.error='Es lo mismo que ya debe.';pintarHoja();return;}
  const cambiaQue=hoja.tipo==='editar'&&pagos.has(hoja.payment)&&!pagos.get(hoja.payment).locked&&hoja.que!==pagos.get(hoja.payment).type;
  if(cambiaQue&&hoja.que==='otro'&&String(hoja.detalle||'').trim().length<3){hoja.error='Escribe qué fue el pago.';pintarHoja();return;}
  if(hoja.tipo==='editar'&&!hoja.fecha){hoja.error='Elige la fecha del pago.';pintarHoja();return;}
  if(hoja.tipo==='cuota'&&!(String(hoja.monto??'').trim()!==''&&monto>=0)){hoja.error='Escribe la nueva mensualidad (puede ser 0).';pintarHoja();return;}
  if(hoja.tipo==='cuota'&&monto===Number(ultimo?.player?.base_monthly_fee||0)&&!ultimo?.player?.is_exempt){hoja.error='Es la misma mensualidad que ya tiene.';pintarHoja();return;}
  if(hoja.tipo==='cargo'&&String(hoja.concepto||'').trim().length<3){hoja.error='Escribe el concepto del cargo.';pintarHoja();return;}
  const lista=hoja.tipo==='condonar'?cargosAbiertos().filter(c=>seDebe(c.saldo)):[];
  const sel=hoja.tipo==='condonar'?totalSeleccion(lista,hoja.sel||[]):null;
  if(hoja.tipo==='condonar'&&!sel.n){hoja.error='Marca al menos un cargo.';pintarHoja();return;}
  if(hoja.tipo==='mover'){
    const hacia=cargosAbiertos().find(c=>c.id===hoja.hacia);
    const e=validaMover({monto:hoja.monto,cubre:hoja.cubre,saldoDestino:hacia?.saldo,desde:hoja.desde,hacia:hoja.hacia,motivo});
    if(e){hoja.error=e;pintarHoja();return;}
  }
  hoja.enviando=true;pintarHoja();
  const org=ctx.organization_id;let aviso='';
  try{
    if(hoja.tipo==='ajustar'){
      const dif=Math.round((monto-cAj.saldo)*100)/100;
      if(dif>0){
        await rpc('v2_set_charge_amount',{organization_id:org,charge_id:hoja.charge,new_amount:Math.round((cAj.neto+dif)*100)/100,reason:motivo,idempotency_key:hoja.llave});
        aviso=`Listo: ahora debe ${money.format(monto)} de ese cargo (subió ${money.format(dif)}).`;
      }else{
        await rpc('v2_presidency_adjust_charge',{organization_id:org,charge_id:hoja.charge,adjustment_type:hoja.ajuste||'discount',amount:-dif,reason:motivo,idempotency_key:hoja.llave});
        aviso=`Listo: se quitaron ${money.format(-dif)}; debe ${money.format(monto)} de ese cargo.`;
      }
    }else if(cambiaQue){
      const r=await rpc('v2_reclassify_payment',{organization_id:org,payment_id:hoja.payment,payment_type:hoja.que,concept:hoja.que==='otro'?String(hoja.detalle).trim():null,payment_date:hoja.fecha,method:hoja.metodo||null,reference:String(hoja.referencia??''),reason:motivo});
      const debe=Number(r?.owedAfter||0),favor=Number(r?.credit||0);
      aviso=`Listo: ahora es ${TIPO_PAGO[hoja.que].toLowerCase()}. ${debe>0?`Debe ${money.format(debe)}.`:favor>0?`Tiene ${money.format(favor)} a favor.`:'Queda al corriente.'}`;
    }else if(hoja.tipo==='editar'){
      const r=await rpc('v2_edit_payment',{organization_id:org,payment_id:hoja.payment,payment_date:hoja.fecha,method:hoja.metodo||null,reference:String(hoja.referencia??''),reason:motivo});
      aviso=Number(r?.lateFeesAmount)>0?`Pago editado. Se quitó el recargo de ${money.format(Number(r.lateFeesAmount))}: pagó a tiempo.`:'Pago editado.';
    }else if(hoja.tipo==='cargo'){
      await rpc('v2_presidency_add_charge',{organization_id:org,player_id:playerId,concept:String(hoja.concepto).trim(),amount:monto,due_date:hoja.fecha||null,reason:motivo,idempotency_key:hoja.llave});
      aviso=`Cargo agregado: ${String(hoja.concepto).trim()} por ${money.format(monto)}.`;
    }else if(hoja.tipo==='corregir'){
      await rpc('v2_correct_tanner_payment',{organization_id:org,payment_id:hoja.payment,reason:motivo});
      aviso='Pago revertido. Lo que cubría volvió a quedar pendiente.';
    }else if(hoja.tipo==='paquete'){
      const r=await rpc('v2_set_player_package',{organization_id:org,player_id:playerId,package_code:hoja.codigo,reason:motivo});
      aviso=`Paquete guardado: ${r?.packageName||''}, ${money.format(Number(r?.fee||0))} al mes desde ${MES(r?.from)}.`;
    }else if(hoja.tipo==='renovar'){
      const r=await rpc('v2_renew_benefit',{organization_id:org,benefit_id:hoja.beca,reason:null});
      aviso=`Beca renovada hasta el ${fmtDate(r?.endsOn)}.`;
    }else if(hoja.tipo==='cuota'){
      // La nota es el "por qué paga lo que paga" que también ve Taquilla.
      await rpc('v2_set_player_fee_note',{organization_id:org,player_id:playerId,note:motivo,monthly_fee:monto});
      aviso=`Mensualidad guardada: ${money.format(monto)} al mes.`;
    }else if(hoja.tipo==='condonar'){
      const ids=lista.filter(c=>(hoja.sel||[]).includes(c.id)).map(c=>c.id);
      const r=await rpc('v2_waive_charges',{organization_id:org,player_id:playerId,charge_ids:ids,reason:motivo,idempotency_key:hoja.llave});
      const n=r?.count??sel.n;
      aviso=`Listo: se condonaron ${money.format(Number(r?.amount??sel.total))} (${n} cargo${n===1?'':'s'}).`;
    }else if(hoja.tipo==='mover'){
      const r=await rpc('v2_move_payment',{organization_id:org,payment_id:hoja.pago,from_charge_id:hoja.desde,to_charge_id:hoja.hacia,amount:monto,reason:motivo});
      aviso=`Listo: se pasaron ${money.format(Number(r?.amount??monto))} al cargo correcto.`;
      if(hoja.condonarDesde&&seDebe(r?.fromBalance)){
        await rpc('v2_waive_charges',{organization_id:org,player_id:playerId,charge_ids:[hoja.desde],reason:motivo,idempotency_key:`${hoja.llave}-c`});
        aviso+=` Y se condonó lo que quedaba de ${hoja.desdeTexto}.`;
      }
    }else if(hoja.tipo==='favor'){
      const aplicado=await rpc('v2_apply_player_credit',{organization_id:org,player_id:playerId});
      aviso=Number(aplicado)>0?`Se aplicaron ${money.format(Number(aplicado))} del saldo a favor.`:'No había cargos donde aplicar el saldo a favor.';
    }
  }catch(e){hoja.enviando=false;hoja.error=amable(e);pintarHoja();return;}
  // Si vino del detalle de un mes, regresa a ese mes ya corregido.
  const volver=hoja.volverMes;
  cerrarHoja();
  await render();
  avisar(aviso);
  if(volver)abreMes(volver);
}
function avisar(t){
  if(!t)return;let el=$('presToast');
  if(!el){document.body.insertAdjacentHTML('beforeend','<div id="presToast" class="pres-toast" role="status"></div>');el=$('presToast');}
  el.textContent=t;el.classList.add('visible');clearTimeout(avisar.t);avisar.t=setTimeout(()=>el.classList.remove('visible'),3800);
}
document.addEventListener('click',e=>{
  if(!ultimo)return;
  if(e.target.closest?.('[data-ajustes]'))abrirHoja('ajustes',{regreso:'[data-ajustes]'});
  // El detalle de un movimiento: quién lo cobró y cómo corregirlo.
  const m=e.target.closest?.('[data-mov]')?.dataset.mov;if(!m)return;
  abrirHoja('mov',{mov:m,regreso:`[data-mov="${CSS.escape(m)}"]`});
  if($('movQuien'))quienLoCobro(m);
});
// El acuerdo abre su propia hoja: antes se cierra ésta (en captura, para que
// cerrar no le quite a la otra el bloqueo de la página).
document.addEventListener('click',e=>{
  if(hoja?.tipo==='ajustes'&&e.target.closest?.('#presSheet [data-acuerdo]'))cerrarHoja();
},true);
document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-pres]');if(!b||!ultimo?.canAdjust)return;
  const t=b.dataset.pres;
  if(t==='ajustar')abrirHoja('ajustar',{charge:b.dataset.charge||null});
  else if(t==='cargo')abrirHoja('cargo');
  else if(t==='corregir')abrirHoja('corregir',{payment:b.dataset.payment});
  else if(t==='editar')abrirHoja('editar',{payment:b.dataset.payment});
  else if(t==='favor')abrirHoja('favor');
  else if(t==='condonar')abrirHoja('condonar',{regreso:'[data-ajustes]'});
});
// Arreglar un pago: del recibo a la pregunta, y de ahí a su flujo.
document.addEventListener('click',e=>{
  if(!ultimo?.canAdjust)return;
  const abre=e.target.closest?.('#presSheet [data-arreglar]');
  if(abre){abrirHoja('arreglar',{payment:abre.dataset.arreglar,paso:1,regreso:hoja?.regreso||`[data-mov="${abre.dataset.arreglar}"]`});return;}
  if(hoja?.tipo!=='arreglar')return;
  const pago=hoja.payment,regreso=hoja.regreso;
  const mover=cargo=>{
    const x=lineasArreglables().find(l=>l.cargo===cargo);if(!x)return;
    const p=movDe(pago)||{};
    abrirHoja('mover',{pago,desde:cargo,cubre:x.monto,fecha:String(p.date||''),desdeTexto:x.titulo,regreso,desdeArreglar:pago});
  };
  const que=e.target.closest?.('#presSheet [data-arreglar-que]')?.dataset.arreglarQue;
  const linea=e.target.closest?.('#presSheet [data-arreglar-linea]')?.dataset.arreglarLinea;
  if(que==='fecha'||que==='tipo')abrirHoja('editar',{payment:pago,regreso});
  else if(que==='eliminar')abrirHoja('corregir',{payment:pago,paso:1,regreso,desdeArreglar:pago});
  else if(que==='otra'){const l=lineasArreglables();if(l.length===1)mover(l[0].cargo);else{hoja.paso=2;pintarHoja();}}
  else if(linea)mover(linea);
});
// El mes: se abre su detalle; desde ahí se condona, se mueve un pago o se cobra.
document.addEventListener('click',e=>{
  if(!ultimo)return;
  const t=e.target.closest?.('.tan-mes[data-mes]');
  if(t){abreMes(t.dataset.mes);return;}
  if(hoja?.tipo!=='mes'||!ultimo.canAdjust)return;
  const uno=e.target.closest?.('#presSheet [data-condonar-uno]');
  const todo=e.target.closest?.('#presSheet [data-condonar-mes]');
  const mov=e.target.closest?.('#presSheet [data-mover]');
  const mes=hoja.mes,regreso=hoja.regreso;
  if(uno||todo){
    const ids=uno?[uno.dataset.condonarUno]:resumenMes(hoja.detalle?.charges||[]).porCondonar;
    abrirHoja('condonar',{sel:ids,paso:2,volverMes:mes,regreso});
  }else if(mov){
    abrirHoja('mover',{pago:mov.dataset.mover,desde:mov.dataset.desde,cubre:Number(mov.dataset.cubre),fecha:mov.dataset.fecha,desdeTexto:mov.dataset.texto,volverMes:mes,regreso});
  }
});
// "Cobrar" dentro del mes abre la hoja de cobro: antes se cierra ésta.
document.addEventListener('click',e=>{
  if(hoja?.tipo==='mes'&&e.target.closest?.('#presSheet [data-cobrar]'))cerrarHoja();
},true);
// El paquete familiar: desde su tarjeta o desde Ajustar.
document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-familia]');if(!b||!ultimo||!familia?.canEdit)return;
  abrirFamilia(hoja?.tipo==='ajustes'?hoja.regreso:'[data-familia]');
});
document.addEventListener('click',e=>{
  if(!e.target.closest?.('[data-cuota]')||!ultimo||!esPresidencia())return;
  abrirHoja('cuota');
});
document.addEventListener('click',e=>{
  if(!e.target.closest?.('[data-paquete]')||!ultimo||!paq?.canEdit)return;
  abrirHoja('paquete',{codigo:paq.package?.code||null});
});
document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-renovar]');if(!b||!ultimo||!paq?.canRenew)return;
  abrirHoja('renovar',{beca:b.dataset.renovar});
});

await render();
