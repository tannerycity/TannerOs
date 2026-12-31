import { SUPABASE_LLAVE, SUPABASE_URL } from '../config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { pegaSelector } from '/v2/beneficiarios.js';
const supabase=createClient(SUPABASE_URL,SUPABASE_LLAVE,{auth:{persistSession:true,autoRefreshToken:true}});
const $=id=>document.getElementById(id);let ctx=null,canWrite=false,isPresidency=false,expenses=[],billingPlayers=[],receivables=[],adjustments=[],credits=[];const money=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:2});const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function show(id){['loadingView','deniedView','view'].forEach(v=>$(v)?.classList.toggle('hidden',v!==id));}function msg(id,t='',type='error'){const e=$(id);if(!e)return;e.textContent=t;e.dataset.type=type;e.classList.toggle('hidden',!t);}async function rpc(n,p={}){const {data,error}=await supabase.rpc(n,p);if(error)throw error;return data;}function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}function monthValue(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;}function periodDate(){return `${$('period').value||monthValue()}-01`;}function idem(prefix='expense'){return globalThis.crypto?.randomUUID?`${prefix}:${ctx.organization_id}:${crypto.randomUUID()}`:`${prefix}:${ctx.organization_id}:${Date.now()}:${Math.random()}`;}
function friendly(e){const t=String(e?.message||e||'Error');const map={'Not authorized':'No tienes permiso para registrar este movimiento.','Expense amount must be greater than zero':'El monto debe ser mayor a cero.','Expense concept required':'Escribe el concepto del egreso.','Void reason required':'Escribe el motivo de anulación.','Only Presidencia can authorize debt adjustments':'Solo Presidencia puede autorizar un ajuste de deuda.','Accounting permission required':'Se requiere permiso de Contabilidad para aplicar el ajuste.','Adjustment exceeds outstanding balance':'El ajuste supera el saldo pendiente.','Authorized amount now exceeds outstanding balance':'El saldo cambió y ya es menor al monto autorizado.','Financial configuration requires Presidencia or Contabilidad':'Solo Presidencia o Contabilidad pueden configurar financiamiento.'};return map[t]||t;}
async function boot(){const {data:{session}}=await supabase.auth.getSession();if(!session){location.href='/v2';return;}const rows=await rpc('v2_my_context');if(!rows?.length){$('deniedText').textContent='Sin organización.';show('deniedView');return;}ctx=rows[0];const mods=await rpc('v2_my_modules',{organization_id:ctx.organization_id}),mod=mods.find(m=>m.module_code==='accounting');if(!mod?.enabled||!mod?.can_read){$('deniedText').textContent='Tu rol no tiene acceso a Contabilidad.';show('deniedView');return;}canWrite=!!mod.can_write;isPresidency=ctx.role==='Presidencia';pegaSelector($('who'),{rpc,org:ctx.organization_id,puedeAgregar:canWrite});$('orgName').textContent=ctx.organization_name||'';$('roleBadge').textContent=ctx.is_owner?'Propietario':ctx.role;$('date').value=today();$('period').value=monthValue();$('fundingStart').value=today();$('saveExpense').disabled=!canWrite;$('saveFunding').disabled=!canWrite;$('authorizeAdjustment').classList.toggle('hidden',!isPresidency);await loadAll();show('view');}
async function loadAll(){const tasks=[rpc('v2_expenses',{organization_id:ctx.organization_id,period:periodDate()}),rpc('v2_billing_players',{organization_id:ctx.organization_id}),rpc('v2_open_receivables',{organization_id:ctx.organization_id}),rpc('v2_adjustment_authorizations',{organization_id:ctx.organization_id,status_filter:null})];tasks.push(rpc('v2_unresolved_credit',{organization_id:ctx.organization_id}).catch(()=>[]));const [e,p,r,a,c]=await Promise.all(tasks);expenses=Array.isArray(e)?e:[];billingPlayers=Array.isArray(p)?p:[];receivables=Array.isArray(r)?r:[];adjustments=Array.isArray(a)?a:[];credits=Array.isArray(c)?c:[];renderAccountingOverview();renderExpenses();renderFunding();renderReceivables();renderAdjustments();renderCredits();}
async function loadExpenses(){expenses=await rpc('v2_expenses',{organization_id:ctx.organization_id,period:periodDate()})||[];renderExpenses();}
function renderExpenses(){const posted=expenses.filter(x=>x.status==='posted'),voided=expenses.filter(x=>x.status==='void'),total=posted.reduce((s,x)=>s+Number(x.amount||0),0),byCat={};posted.forEach(x=>byCat[x.category||'Sin categoría']=(byCat[x.category||'Sin categoría']||0)+Number(x.amount||0));const top=Object.entries(byCat).sort((a,b)=>b[1]-a[1])[0];$('kpiTotal').textContent=money.format(total);$('kpiCount').textContent=posted.length;$('kpiVoided').textContent=voided.length;$('kpiCategory').textContent=top?top[0]:'—';const box=$('expenseList');box.innerHTML='';$('empty').classList.toggle('hidden',expenses.length>0);expenses.forEach(x=>{const linked=x.metadata?.productionBatchId||x.production_batch_id;const row=document.createElement('article');row.className=`expense-card ${x.status==='void'?'voided':''}`;row.dataset.id=x.id;row.innerHTML=`<div><div class="expense-title"><strong>${esc(x.concept||x.category||'Egreso')}</strong><span class="status-chip">${x.status==='void'?'Anulado':'Publicado'}</span></div><span>${esc(x.expense_date||'')} · ${esc(x.category||'Sin categoría')} · ${esc(x.method||'Sin método')}${x.supplier_name?` · ${esc(x.supplier_name)}`:' · <em>sin beneficiario</em>'}</span>${x.reference?`<small>Ref: ${esc(x.reference)}</small>`:''}${linked?`<small>Ligado a corte de producción</small>`:''}${x.status==='void'&&x.void_reason?`<small>Motivo: ${esc(x.void_reason)}</small>`:''}</div><div class="expense-side"><b>${money.format(Number(x.amount||0))}</b><span class="expense-actions">${isPresidency&&x.status==='posted'?`<button class="secondary mini edit-expense" data-id="${x.id}" type="button">Editar</button>`:''}${canWrite&&x.status==='posted'?`<button class="secondary mini void-expense" data-id="${x.id}" type="button">Anular</button>`:''}</span></div>`;box.appendChild(row);});box.querySelectorAll('.void-expense').forEach(b=>b.addEventListener('click',()=>voidExpense(b.dataset.id)));box.querySelectorAll('.edit-expense').forEach(b=>b.addEventListener('click',()=>openEditExpense(b.dataset.id)));}
// === Editar egreso (solo Presidencia): sobre todo para poner/corregir el
// beneficiario sin tener que anular y volver a capturar el movimiento. ===
function openEditExpense(id){
  const x=expenses.find(e=>e.id===id);if(!x)return;
  const row=document.querySelector(`.expense-card[data-id="${CSS.escape(id)}"]`);if(!row)return;
  if(row.querySelector('.expense-edit-form'))return;
  row.insertAdjacentHTML('beforeend',`<form class="expense-edit-form form-grid" id="expenseEditForm-${esc(id)}">
    <label>Monto<input id="eeAmount-${esc(id)}" type="number" min="1" step="1" inputmode="numeric" value="${Math.round(Number(x.amount||0))}"></label>
    <label>Fecha<input id="eeDate-${esc(id)}" type="date" value="${esc(x.expense_date||'')}"></label>
    <label>Categoría<input id="eeCategory-${esc(id)}" value="${esc(x.category||'')}"></label>
    <label>Método<select id="eeMethod-${esc(id)}"><option value="Efectivo"${x.method==='Efectivo'?' selected':''}>Efectivo</option><option value="Transferencia"${x.method==='Transferencia'?' selected':''}>Transferencia</option><option value="Tarjeta"${x.method==='Tarjeta'?' selected':''}>Tarjeta</option><option value="Otro"${!['Efectivo','Transferencia','Tarjeta'].includes(x.method)?' selected':''}>Otro</option></select></label>
    <label class="span-2">Concepto<input id="eeConcept-${esc(id)}" value="${esc(x.concept||'')}"></label>
    <label class="span-2">A quién se le pagó<input id="eeWho-${esc(id)}" value="${esc(x.supplier_name||'')}" placeholder="A quién le pagaste" autocomplete="off"></label>
    <label class="span-2">Referencia<input id="eeReference-${esc(id)}" value="${esc(x.reference||'')}"></label>
    <div id="eeMessage-${esc(id)}" class="inline-message hidden span-2"></div>
    <div class="waiver-actions span-2"><button type="submit" class="primary mini">Guardar cambios</button>
      <button type="button" class="secondary mini" data-eecancel="${esc(id)}">Cancelar</button></div>
  </form>`);
  pegaSelector(document.getElementById(`eeWho-${id}`),{rpc,org:ctx.organization_id,puedeAgregar:canWrite});
  row.querySelector(`[data-eecancel="${CSS.escape(id)}"]`).addEventListener('click',()=>row.querySelector('.expense-edit-form')?.remove());
  document.getElementById(`expenseEditForm-${id}`).addEventListener('submit',async e=>{
    e.preventDefault();
    const box=document.getElementById(`eeMessage-${id}`);box.classList.add('hidden');
    const amount=Math.round(Number(document.getElementById(`eeAmount-${id}`).value));
    if(!Number.isFinite(amount)||amount<=0){box.textContent='El monto debe ser mayor a cero.';box.classList.remove('hidden');return;}
    const btn=e.target.querySelector('[type="submit"]');btn.disabled=true;
    try{
      await rpc('v2_update_expense',{organization_id:ctx.organization_id,expense_id:id,amount,
        method:document.getElementById(`eeMethod-${id}`).value,
        category:document.getElementById(`eeCategory-${id}`).value.trim(),
        concept:document.getElementById(`eeConcept-${id}`).value.trim(),
        supplier_name:document.getElementById(`eeWho-${id}`).value.trim()||null,
        expense_date:document.getElementById(`eeDate-${id}`).value||null,
        reference:document.getElementById(`eeReference-${id}`).value.trim()||null});
      await loadExpenses();
    }catch(err){box.textContent=friendly(err);box.classList.remove('hidden');btn.disabled=false;}
  });
}
function renderFunding(){const s=$('fundingPlayer'),selected=s.value;s.innerHTML='<option value="">Selecciona Tanner</option>';billingPlayers.forEach(p=>{const o=document.createElement('option');o.value=p.player_id;o.textContent=`${p.player_name} · ${money.format(Number(p.base_monthly_fee||0))}${p.sponsor_source?` · ${p.sponsor_source}`:''}`;s.appendChild(o);});if(selected&&billingPlayers.some(p=>p.player_id===selected))s.value=selected;const list=$('fundingList');list.innerHTML='';const rows=billingPlayers.filter(p=>p.sponsor_benefit_id);$('fundingEmpty').classList.toggle('hidden',rows.length>0);rows.forEach(p=>{const configured=!!p.sponsor_configured_at,unit=p.sponsor_mode==='percentage'?`${Number(p.sponsor_value||0)}%`:p.sponsor_value!=null?money.format(Number(p.sponsor_value)):'Sin definir';const card=document.createElement('button');card.type='button';card.className=`funding-card ${configured?'configured':'needs-config'}`;card.innerHTML=`<div><strong>${esc(p.player_name)}</strong><span>${esc(p.sponsor_source||'Patrocinador')} · ${configured?`cubre ${unit}`:'apoyo pendiente de configurar'}</span></div><b>${money.format(Number(p.base_monthly_fee||0))}</b>`;card.onclick=()=>{$('fundingPlayer').value=p.player_id;$('fundingPlayer').dispatchEvent(new Event('change',{bubbles:true}));};list.appendChild(card);});}
function fillFundingForm(){const p=billingPlayers.find(x=>x.player_id===$('fundingPlayer').value);if(!p)return;$('fundingMonthlyTotal').value=Number(p.base_monthly_fee||0).toFixed(2);$('fundingSource').value=p.sponsor_source||'Curtibrother';$('fundingMode').value=['fixed_amount','percentage'].includes(p.sponsor_mode)?p.sponsor_mode:'fixed_amount';$('fundingValue').value=p.sponsor_value==null?'':Number(p.sponsor_value);$('fundingStart').value=today();$('fundingEnd').value='';$('fundingNotes').value='';updateFundingHint();}
function updateFundingHint(){const total=Number($('fundingMonthlyTotal').value||0),value=Number($('fundingValue').value||0),mode=$('fundingMode').value,sponsor=mode==='percentage'?total*Math.min(100,Math.max(0,value))/100:value,family=Math.max(0,total-sponsor);$('fundingHint').textContent=`Patrocinador: ${money.format(Math.max(0,sponsor))} · Familia: ${money.format(family)} · Total: ${money.format(total)}`;}
async function saveFunding(e){e.preventDefault();msg('fundingMessage');const p=billingPlayers.find(x=>x.player_id===$('fundingPlayer').value);if(!p){msg('fundingMessage','Selecciona un Tanner.');return;}const total=Number($('fundingMonthlyTotal').value),value=Number($('fundingValue').value);if(!Number.isFinite(total)||total<0||!Number.isFinite(value)||value<0){msg('fundingMessage','Revisa total mensual y cobertura del patrocinador.');return;}const btn=$('saveFunding');btn.disabled=true;try{await rpc('v2_configure_sponsor_funding',{organization_id:ctx.organization_id,player_id:p.player_id,benefit_id:p.sponsor_benefit_id||null,funding_source_name:$('fundingSource').value.trim(),monthly_total:total,funding_mode:$('fundingMode').value,sponsor_value:value,starts_on:$('fundingStart').value||today(),ends_on:$('fundingEnd').value||null,notes:$('fundingNotes').value.trim()||null});billingPlayers=await rpc('v2_billing_players',{organization_id:ctx.organization_id})||[];renderFunding();$('fundingPlayer').value=p.player_id;fillFundingForm();msg('fundingMessage','Financiamiento configurado. Los próximos cargos separarán patrocinador y familia.','success');}catch(err){msg('fundingMessage',friendly(err));}finally{btn.disabled=!canWrite;}}
function renderReceivables(){const s=$('waiverCharge'),selected=s.value;s.innerHTML='<option value="">Selecciona cargo pendiente</option>';receivables.forEach(r=>{const o=document.createElement('option');o.value=r.charge_id;o.textContent=`${r.player_name||'Sin Tanner'} · ${r.concept} · saldo ${money.format(Number(r.balance_due||0))}${r.payer_type==='sponsor'?` · ${r.payer_name||'Patrocinador'}`:''}`;s.appendChild(o);});if(selected&&receivables.some(r=>r.charge_id===selected))s.value=selected;}
function fillAdjustment(){const r=receivables.find(x=>x.charge_id===$('waiverCharge').value);if(r){$('waiverAmount').value=Math.round(Number(r.balance_due||0));$('waiverBalance').textContent=`Saldo actual: ${money.format(Number(r.balance_due||0))}`;}else{$('waiverAmount').value='';$('waiverBalance').textContent='';}}
async function authorizeAdjustment(e){e.preventDefault();if(!isPresidency)return;msg('waiverMessage');const r=receivables.find(x=>x.charge_id===$('waiverCharge').value),amount=Math.round(Number($('waiverAmount').value)),reason=$('waiverReason').value.trim();if(!r||!Number.isFinite(amount)||amount<=0||!reason){msg('waiverMessage','Selecciona cargo, monto y escribe el motivo.');return;}const btn=$('authorizeAdjustment');btn.disabled=true;try{await rpc('v2_authorize_charge_adjustment',{organization_id:ctx.organization_id,charge_id:r.charge_id,adjustment_type:$('waiverType').value,amount,reason,idempotency_key:idem('adjustment-auth')});$('waiverReason').value='';await refreshFinancialQueues();msg('waiverMessage','Ajuste autorizado por Presidencia. Contabilidad ya puede aplicarlo.','success');}catch(err){msg('waiverMessage',friendly(err));}finally{btn.disabled=false;}}
async function refreshFinancialQueues(){[receivables,adjustments,credits]=await Promise.all([rpc('v2_open_receivables',{organization_id:ctx.organization_id}),rpc('v2_adjustment_authorizations',{organization_id:ctx.organization_id,status_filter:null}),rpc('v2_unresolved_credit',{organization_id:ctx.organization_id}).catch(()=>[])]);renderReceivables();renderAdjustments();renderCredits();}
function renderAdjustments(){const box=$('waiverQueue');box.innerHTML='';$('waiverQueueEmpty').classList.toggle('hidden',adjustments.length>0);adjustments.forEach(a=>{const card=document.createElement('article');card.className=`waiver-card ${a.status}`;card.innerHTML=`<div><strong>${esc(a.player_name||'Sin Tanner')} · ${money.format(Number(a.amount||0))}</strong><span>${esc(a.charge_concept||'Cargo')} · ${esc(a.adjustment_type)} · ${esc(a.status)}</span><small>${esc(a.reason)} · autorizado ${new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short'}).format(new Date(a.authorized_at))}</small></div><div class="waiver-actions"></div>`;const acts=card.querySelector('.waiver-actions');if(a.status==='approved'&&canWrite){const apply=document.createElement('button');apply.className='primary mini';apply.type='button';apply.textContent='Aplicar';apply.onclick=()=>postAdjustment(a.id);acts.appendChild(apply);}if(a.status==='approved'&&isPresidency){const revoke=document.createElement('button');revoke.className='secondary mini';revoke.type='button';revoke.textContent='Revocar';revoke.onclick=()=>revokeAdjustment(a.id);acts.appendChild(revoke);}box.appendChild(card);});}
async function postAdjustment(id){
  const ok=await tosConfirm({kicker:'CONTABILIDAD',title:'¿Aplicar este ajuste?',
    message:'Ya está autorizado. El cargo original se conserva y el ajuste queda aparte.',
    confirmText:'Sí, aplicar'});
  if(!ok)return;
  try{await rpc('v2_post_authorized_adjustment',{organization_id:ctx.organization_id,authorization_id:id});await refreshFinancialQueues();}
  catch(err){await tosAlert({kicker:'CONTABILIDAD',title:'No se pudo aplicar',message:friendly(err)});}}
async function revokeAdjustment(id){
  const reason=await tosPrompt({kicker:'CONTABILIDAD',title:'¿Por qué se revoca?',
    message:'La autorización queda cancelada y el ajuste no se aplica.',
    required:true,requiredText:'Escribe el motivo.',maxlength:200,
    confirmText:'Revocar',danger:true});
  if(reason===null)return;
  try{await rpc('v2_revoke_charge_adjustment_authorization',{organization_id:ctx.organization_id,authorization_id:id,reason});await refreshFinancialQueues();}
  catch(err){await tosAlert({kicker:'CONTABILIDAD',title:'No se pudo revocar',message:friendly(err)});}}
async function saveExpense(e){e.preventDefault();msg('expenseMessage');const amount=Math.round(Number($('amount').value));if(!Number.isFinite(amount)||amount<=0){msg('expenseMessage','El monto debe ser mayor a cero.');return;}const who=$('who').value.trim()||null;const btn=$('saveExpense');btn.disabled=true;try{await rpc('v2_post_expense',{organization_id:ctx.organization_id,amount,expense_date:$('date').value,category:$('category').value,method:$('method').value,reference:$('reference').value.trim()||null,concept:$('concept').value.trim(),metadata:who?{who}:{source:'v2_accounting_console'},supplier_name:who,idempotency_key:idem()});e.target.reset();$('who').dataset.libre='';$('date').value=today();$('category').value='Proveedor';$('method').value='Efectivo';await loadExpenses();msg('expenseMessage','Egreso registrado.','success');}catch(err){msg('expenseMessage',friendly(err));}finally{btn.disabled=!canWrite;}}
async function voidExpense(id){
  const reason=await tosPrompt({kicker:'CONTABILIDAD',title:'¿Por qué se anula el gasto?',
    message:'El gasto se conserva en el histórico, marcado como anulado.',
    required:true,requiredText:'Escribe el motivo.',maxlength:200,
    confirmText:'Anular gasto',danger:true});
  if(reason===null)return;
  try{await rpc('v2_void_expense',{organization_id:ctx.organization_id,expense_id:id,reason});await loadExpenses();}
  catch(err){await tosAlert({kicker:'CONTABILIDAD',title:'No se pudo anular',message:friendly(err)});}}
$('expenseForm').addEventListener('submit',saveExpense);$('fundingForm').addEventListener('submit',saveFunding);$('fundingPlayer').addEventListener('change',fillFundingForm);['fundingMonthlyTotal','fundingMode','fundingValue'].forEach(id=>$(id).addEventListener('input',updateFundingHint));$('waiverForm').addEventListener('submit',authorizeAdjustment);$('waiverCharge').addEventListener('change',fillAdjustment);$('refresh').addEventListener('click',loadExpenses);$('period').addEventListener('change',loadExpenses);boot().catch(e=>{$('deniedText').textContent=friendly(e);show('deniedView');});
let __contaPeriod=null;
async function renderAccountingOverview(){
  // Los egresos se registran en Taquilla › Pagar. Los números del mes viven en
  // Dinero (18/12/2026): aquí sólo queda lo que espera una decisión.
  try{const ef=$('expenseForm');if(ef){const sec=ef.closest('.accounting-grid')||ef.closest('.panel');if(sec)sec.style.display='none';}}catch(e){}
  const box=$('accountingOverview');if(!box)return;
  // Mandar p_period:null (en vez de omitirlo) pisa el default de la función en
  // Postgres con NULL real — todo el rango de fechas queda NULL y ningún
  // movimiento hace match, así se veía todo en $0.00 hasta que alguien tocaba
  // el selector de mes. Por eso aquí siempre se manda una fecha válida.
  let ov;try{ov=await rpc('v2_accounting_overview',{p_organization_id:ctx.organization_id,p_period:(__contaPeriod||monthValue())+'-01'});}catch(e){return;}
  if(!ov)return;
  const m=v=>money.format(Number(v||0));
  const cb=ov.clubBalance||{},mo=ov.month||{},q=ov.quality||{},be=ov.breakEven||{};
  const rec=Number(q.recurrent||0),ext=Number(q.extraordinary||0),qt=rec+ext,recPct=qt?Math.round(rec/qt*100):0;
  const per=ov.period||__contaPeriod||'';__contaPeriod=per;
  // Mismos nombres que ya se han usado para pagar, para no volver a escribir
  // "Brandon" un día y "DT Brandon" al siguiente.
  const dl=$('payeeDatalist');
  if(dl)dl.innerHTML=(ov.payeesAll||[]).map(x=>x.payee).filter(p=>p&&p!=='(sin beneficiario)').sort((a,b)=>a.localeCompare(b,'es-MX')).map(p=>`<option value="${esc(p)}">`).join('');
  const P=(t,inner,sub)=>`<section style="background:oklab(from #fff max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);border:1px solid oklab(from #e4ebe9 calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);border-radius:18px;padding:18px;margin-bottom:14px"><div style="margin-bottom:12px"><strong style="font-size:16px;color:oklab(from #0b1418 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">${t}</strong>${sub?`<div style="font-size:12px;color:#8a969b">${sub}</div>`:''}</div>${inner}</section>`;
  const card=(l,v,c)=>`<div style="flex:1;min-width:150px;background:oklab(from #fff max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);border:1px solid oklab(from #e4ebe9 calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);border-radius:16px;padding:16px"><div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:oklab(from #68737a calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">${l}</div><div style="font-size:24px;font-weight:900;color:${c||'#0b1418'};margin-top:4px">${v}</div></div>`;
  const rowList=(arr,c,k,itemFn)=>`<div style="display:flex;flex-direction:column">${(arr||[]).slice(0,25).map(x=>`<details style="border-bottom:1px solid oklab(from #f1f0ea calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b)"><summary style="display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:13.5px;padding:9px 2px;cursor:pointer;list-style:none"><span style="color:oklab(from #40595f calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)"><span style="color:#b8c2c0;margin-right:5px">&#9656;</span>${esc(x[k])} <span style="color:#9aa4a8;font-size:12px">(${x.count})</span></span><b style="color:${c}">${m(x.amount)}</b></summary><div style="padding:2px 2px 9px 18px">${(x.items||[]).map(itemFn).join('')||'<span style="color:#9aa4a8;font-size:12px">Sin detalle</span>'}</div></details>`).join('')||'<span style="color:#9aa4a8;font-size:13px">Sin movimientos</span>'}</div>`;
  const incItem=it=>`<div style="display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:4px 0;border-top:1px solid oklab(from #f6f5ef calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b)"><span style="color:oklab(from #66737a calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">${(it.date||'').slice(5)} &middot; ${esc(it.concept||'—')}${it.who&&it.who!=='—'?' &middot; '+esc(it.who):''} <span style="color:#9aa4a8">(${esc(it.method||'')})</span></span><b style="color:oklab(from #0b1418 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);white-space:nowrap">${m(it.amount)}</b></div>`;
  const expItem=it=>`<div style="display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:4px 0;border-top:1px solid oklab(from #f6f5ef calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b)"><span style="color:oklab(from #66737a calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">${(it.date||'').slice(5)} &middot; ${esc(it.who||it.category||'—')}${it.concept&&it.concept!=='—'?' &middot; '+esc(it.concept):''}</span><b style="color:oklab(from #0b1418 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);white-space:nowrap">${m(it.amount)}</b></div>`;
  const payItem=it=>`<div style="display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:4px 0;border-top:1px solid oklab(from #f6f5ef calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b)"><span style="color:oklab(from #66737a calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">${(it.date||'').slice(5)} &middot; ${esc(it.category||'—')}${it.concept&&it.concept!=='—'?' &middot; '+esc(it.concept):''}</span><b style="color:oklab(from #0b1418 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);white-space:nowrap">${m(it.amount)}</b></div>`;
  const trend=ov.trend||[],maxT=Math.max(1,...trend.map(t=>Math.max(Number(t.income||0),Number(t.expense||0))));
  const trendBars=trend.map(t=>{const ih=Math.round(Number(t.income||0)/maxT*60),eh=Math.round(Number(t.expense||0)/maxT*60);return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px"><div style="display:flex;gap:2px;align-items:flex-end;height:62px"><div style="width:11px;height:${ih}px;background:#087d8e;border-radius:3px 3px 0 0"></div><div style="width:11px;height:${eh}px;background:#d9a441;border-radius:3px 3px 0 0"></div></div><span style="font-size:12px;color:#8a969b">${(t.month||'').slice(5)}</span></div>`;}).join('');
  const pnl=ov.pnlBySource||[],pnlTot=pnl.reduce((s,x)=>s+Number(x.amount||0),0);
  const pnlRows=pnl.map(x=>{const pct=pnlTot?Math.round(Number(x.amount)/pnlTot*100):0;return `<div style="margin-bottom:9px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>${esc(x.source)}</span><b style="color:oklab(from #087d8e calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">${m(x.amount)} <span style="color:#9aa4a8;font-weight:600">${pct}%</span></b></div><div style="height:6px;background:oklab(from #eef1ee max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);border-radius:3px;margin-top:3px"><div style="height:6px;width:${pct}%;background:#c6ac5c;border-radius:3px"></div></div></div>`;}).join('');
  const meth=(cb.byMethod||[]).map(x=>`<tr><td style="padding:8px 4px;font-weight:700">${esc(x.method)}</td><td style="padding:8px 4px;text-align:right;color:oklab(from #0b2a33 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">${m(x.in)}</td><td style="padding:8px 4px;text-align:right;color:oklab(from #d23829 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">${Number(x.out)?m(x.out):'—'}</td><td style="padding:8px 4px;text-align:right;font-weight:800">${m(x.balance)}</td></tr>`).join('');
  const picker=`<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap"><label style="font-size:12px;font-weight:800;text-transform:uppercase;color:oklab(from #68737a calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">Mes</label><input type="month" id="periodPicker" value="${esc(per)}" style="border:1px solid oklab(from #dfe6e4 calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);border-radius:12px;padding:9px 12px;font:inherit;font-size:14px;background:oklab(from #fff max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b)"></div>`;
  const payeeBlock=P('Pagos por beneficiario',`<div style="display:flex;gap:6px;margin-bottom:10px"><button type="button" id="payeeMesBtn" style="border:1px solid #087d8e;background:oklab(from #e7f2f4 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:oklab(from #0c6270 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);border-radius:10px;padding:6px 13px;font-weight:800;font-size:12.5px;cursor:pointer">Este mes</button><button type="button" id="payeeAllBtn" style="border:1px solid oklab(from #dce5e3 calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);background:oklab(from #fff max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:oklab(from #68737a calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);border-radius:10px;padding:6px 13px;font-weight:800;font-size:12.5px;cursor:pointer">Histórico</button></div><div id="payeeMesList">${rowList(ov.payeesMonth,'#d23829','payee',payItem)}</div><div id="payeeAllList" style="display:none">${rowList(ov.payeesAll,'#d23829','payee',payItem)}</div>`,'A quién le pagaste (profes, proveedores…)');
  box.innerHTML=
    '<style>#accountingOverview details summary::-webkit-details-marker{display:none}#accountingOverview details[open] summary span span:first-child{transform:rotate(90deg);display:inline-block}</style>'
    +picker
    +`<div style="display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap">${card('Ingresos del mes',m(mo.income),'#0b2a33')}${card('Egresos del mes',m(mo.expense),'#d23829')}${card('Resultado del mes',m(mo.result),Number(mo.result)>=0?'#0b2a33':'#d23829')}</div>`
    +P('Calidad del ingreso',`<div style="height:10px;border-radius:5px;overflow:hidden;background:#c6ac5c;display:flex;margin-bottom:10px"><div style="width:${recPct}%;background:#087d8e"></div></div><div style="display:flex;justify-content:space-between;font-size:13px;flex-wrap:wrap;gap:6px"><span><b style="color:oklab(from #087d8e calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">Recurrente</b> ${m(rec)} (${recPct}%)</span><span><b style="color:oklab(from #a9791b calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">Extraordinario</b> ${m(ext)} (${100-recPct}%)</span></div><p style="font-size:12px;color:#8a969b;margin:8px 0 0">Entre más alto el recurrente (mensualidades y academias), más estable el club.</p>`,'Recurrente vs extraordinario · este mes')
    +P('Punto de equilibrio',`<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center"><div><div style="font-size:12px;font-weight:800;text-transform:uppercase;color:oklab(from #68737a calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">Costo fijo mensual</div><div style="font-size:22px;font-weight:900;color:oklab(from #0b1418 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">${m(be.fixedMonthly)}</div></div><div style="font-size:20px;color:#cbd3d0">vs</div><div><div style="font-size:12px;font-weight:800;text-transform:uppercase;color:oklab(from #68737a calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">Ingreso recurrente</div><div style="font-size:22px;font-weight:900;color:oklab(from #087d8e calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">${m(be.recurrentMonth)}</div></div><div style="margin-left:auto;padding:8px 14px;border-radius:12px;font-weight:800;font-size:13px;background:${be.covered?'#e7f5ec':'#fdeceb'};color:${be.covered?'#0b2a33':'#d23829'}">${be.covered?'Cubierto':'No cubierto'}</div></div><p style="font-size:12px;color:#8a969b;margin:10px 0 0">Necesitas ${m(be.fixedMonthly)} al mes en ingresos recurrentes para cubrir nómina, renta y servicios.</p>`,'¿Cubres tus costos fijos con lo recurrente?')
    +P('Ingresos por categoría',rowList(ov.incomeByCategory,'#0b2a33','category',incItem),'Del mes · toca para ver el detalle')
    +P('Egresos por categoría',rowList(ov.expenseByCategory,'#d23829','category',expItem),'Del mes · toca para ver el detalle')
    +payeeBlock
    +`<div style="display:flex;align-items:center;gap:10px;margin:18px 2px 12px"><span style="font-size:12px;font-weight:900;text-transform:uppercase;letter-spacing:.08em;color:#9aa4a8">Histórico</span><div style="flex:1;height:1px;background:oklab(from #e4ebe9 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b)"></div></div>`
    +P('Saldo del club',`<div style="font-size:30px;font-weight:900;color:oklab(from #0b2a33 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)">${m(cb.total)}</div><div style="font-size:12px;color:#8a969b;margin-top:2px">${m(cb.income)} entradas − ${m(cb.expense)} salidas</div>`)
    +P('Saldo por método',`<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="color:#8a969b;font-size:12px;text-transform:uppercase"><th style="text-align:left;padding:4px">Método</th><th style="text-align:right;padding:4px">Entró</th><th style="text-align:right;padding:4px">Salió</th><th style="text-align:right;padding:4px">Saldo</th></tr></thead><tbody>${meth}</tbody></table>`,'Histórico · todos los métodos')
    +P('Tendencia · 6 meses',`<div style="display:flex;gap:6px;align-items:flex-end">${trendBars}</div><div style="display:flex;gap:16px;margin-top:8px;font-size:12px;color:oklab(from #68737a calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)"><span><i style="display:inline-block;width:9px;height:9px;background:#087d8e;border-radius:2px"></i> Ingresos</span><span><i style="display:inline-block;width:9px;height:9px;background:#d9a441;border-radius:2px"></i> Egresos</span></div>`)
    +P('P&L por fuente',pnlRows,'De dónde viene el dinero · histórico');
  const pk=box.querySelector('#periodPicker');if(pk)pk.onchange=()=>{__contaPeriod=pk.value;renderAccountingOverview();};
  const pm=box.querySelector('#payeeMesBtn'),pa=box.querySelector('#payeeAllBtn'),pml=box.querySelector('#payeeMesList'),pal=box.querySelector('#payeeAllList');
  if(pm&&pa){pm.onclick=()=>{pml.style.display='';pal.style.display='none';pm.style.background='#e7f2f4';pm.style.color='#0c6270';pm.style.borderColor='#087d8e';pa.style.background='#fff';pa.style.color='#68737a';pa.style.borderColor='#dce5e3';};pa.onclick=()=>{pml.style.display='none';pal.style.display='';pa.style.background='#e7f2f4';pa.style.color='#0c6270';pa.style.borderColor='#087d8e';pm.style.background='#fff';pm.style.color='#68737a';pm.style.borderColor='#dce5e3';};}
}

// === Saldo a favor por resolver ===
// Dinero cobrado que no se aplicó a ningún cargo. Mientras vive aquí es invisible:
// no baja la deuda de nadie y tampoco aparece como algo que devolver.
const SIT={
  sin_tanner:{etiqueta:'Sin dueño',tono:'danger',ayuda:'Nadie sabe de quién es este pago.'},
  aplicable:{etiqueta:'Se puede aplicar',tono:'warn',ayuda:'Este Tanner debe: su propio dinero cubre su deuda.'},
  tanner_de_baja:{etiqueta:'Tanner de baja',tono:'warn',ayuda:'Ya no está en el club: se devuelve o se da por cerrado.'},
  a_favor:{etiqueta:'A favor',tono:'',ayuda:'Está al corriente. Queda a cuenta del próximo mes.'}
};
function renderCredits(){
  const box=$('creditList');if(!box)return;
  const total=credits.reduce((a,c)=>a+Number(c.held_credit||0),0);
  $('creditTotal').textContent=credits.length?`${money.format(total)} en ${credits.length}`:'Todo aplicado';
  $('creditEmpty').classList.toggle('hidden',credits.length>0);
  box.innerHTML='';
  credits.forEach(c=>{
    const s=SIT[c.situation]||SIT.a_favor;
    const quien=c.player_name?`${esc(c.player_name)}${c.player_code?` · ${esc(c.player_code)}`:''}`:'<em>Sin Tanner asignado</em>';
    const card=document.createElement('article');
    card.className=`credit-card ${s.tono}`;
    card.innerHTML=`<div class="credit-main"><strong>${money.format(Number(c.held_credit||0))} · ${quien}</strong>`+
      `<span>${esc(c.concept||'Movimiento')} · ${esc(c.method||'')} · ${esc(c.payment_date||'')}</span>`+
      `<small>${esc(s.ayuda)}${Number(c.player_open_debt||0)>0?` Debe ${money.format(Number(c.player_open_debt))}.`:''}</small></div>`+
      `<div class="credit-actions"><span class="credit-tag">${esc(s.etiqueta)}</span></div>`;
    const acts=card.querySelector('.credit-actions');
    if(c.situation==='sin_tanner'&&isPresidency){
      const sel=document.createElement('select');sel.className='credit-picker';
      sel.innerHTML='<option value="">Asignar a…</option>'+billingPlayers
        .map(p=>`<option value="${esc(p.player_id)}">${esc(p.player_name||'Tanner')}</option>`).join('');
      sel.onchange=()=>{if(sel.value)assignCredit(c.payment_id,sel.value,sel);};
      acts.appendChild(sel);
    }
    if(c.situation==='aplicable'&&canWrite){
      const b=document.createElement('button');b.className='primary mini';b.type='button';
      b.textContent=`Aplicar a su deuda`;b.onclick=()=>applyCredit(c.player_id,b);
      acts.appendChild(b);
    }
    box.appendChild(card);
  });
}
async function assignCredit(paymentId,playerId,el){
  msg('creditMessage');el.disabled=true;
  try{
    const aplicado=await rpc('v2_assign_payment_player',{organization_id:ctx.organization_id,payment_id:paymentId,player_id:playerId});
    await refreshFinancialQueues();
    msg('creditMessage',Number(aplicado)>0
      ?`Pago asignado y ${money.format(Number(aplicado))} aplicados a su deuda.`
      :'Pago asignado. Ese Tanner no debe nada, así que queda a su favor.','success');
  }catch(err){msg('creditMessage',friendly(err));el.disabled=false;}
}
async function applyCredit(playerId,btn){
  msg('creditMessage');btn.disabled=true;btn.textContent='Aplicando…';
  try{
    const aplicado=await rpc('v2_apply_player_credit',{organization_id:ctx.organization_id,player_id:playerId});
    await refreshFinancialQueues();
    msg('creditMessage',`${money.format(Number(aplicado||0))} aplicados a su deuda.`,'success');
  }catch(err){msg('creditMessage',friendly(err));btn.disabled=false;btn.textContent='Aplicar a su deuda';}
}

// Jalar para actualizar (v2/jalar.js): vuelve a pedir los datos sin recargar.
window.tosAlActualizar=()=>loadAll();

/* Pestañas (31/12/2026). Presidencia: "como si fuera un programa... que esté
   bien acomodada la info, fácil de llegar por el celular". Una cosa a la vez:
   Gastos · Por resolver · Ajustes · Patrocinios. #ajustes y #saldoAFavor (las
   ligas de Dinero) abren su pestaña; ?ver= deja la liga directa. */
{
  const PEST=['mov','resolver','ajustes','patro'],vista=$('view');
  const pon=(t,{guarda=true}={})=>{
    if(!PEST.includes(t))t='mov';vista.dataset.ver=t;
    $('ctTabs').querySelectorAll('[data-ct]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.ct===t)));
    if(guarda){const u=new URL(location.href);u.hash='';if(t==='mov')u.searchParams.delete('ver');else u.searchParams.set('ver',t);history.replaceState(null,'',u);}
    window.scrollTo({top:0});
  };
  $('ctTabs').addEventListener('click',e=>{const b=e.target.closest('[data-ct]');if(b)pon(b.dataset.ct);});
  const porHash={'#ajustes':'ajustes','#saldoAFavor':'resolver'};
  pon(porHash[location.hash]||new URLSearchParams(location.search).get('ver')||'mov',{guarda:false});
  // Los gastos se registran en Taquilla › Pagar (un solo lugar): el botón grande lleva ahí.
  // Lo que espera una decisión, contado en su pestaña.
  const cuenta=(lista,vacio,id,uno,varios)=>{const n=$(lista).children.length,v=$(vacio);const hay=n&&!(v&&!v.classList.contains('hidden'));$(id).textContent=hay?`${n} ${n===1?uno:varios}`:'al día';$(id).dataset.pendiente=String(!!hay);};
  const pinta=()=>{cuenta('creditList','creditEmpty','ctTabResolver','pendiente','pendientes');cuenta('waiverQueue','waiverQueueEmpty','ctTabAjustes','en cola','en cola');};
  new MutationObserver(pinta).observe($('creditList'),{childList:true});new MutationObserver(pinta).observe($('waiverQueue'),{childList:true});pinta();
}
