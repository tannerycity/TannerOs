// Hacer corte: Presidencia se sienta con la familia y repasa cargo por cargo.
//
// Pedido (22/12/2026): "a ver, papás, tengo que hacer como un corte: sí debes
// esto... perdonar o salvar, porque no se registró bien".
//   · Sí lo debe: no se toca.
//   · Mal registrado: se quita como corrección (el cargo no iba).
//   · Perdonar: se quita como condonación (sí lo debía y se le perdona).
// Nada se sobrescribe: cada cargo que se quita es un movimiento con su motivo y
// con quién lo hizo (v2_presidency_adjust_charge, la misma regla de "Cambiar lo
// que debe"). Si la familia sí pagó y falta registrar el dinero, eso es un
// cobro con su fecha real, no una corrección: si no, el dinero no entra a caja.

const OPCIONES = [['debe', 'Sí lo debe'], ['correction', 'Mal registrado'], ['waiver', 'Perdonar']];
const MOTIVOS = ['No se registró bien', 'El cargo estaba duplicado', 'Acuerdo con la familia', 'No entrenó ese periodo'];
const YA_SIN_SALDO = 'Charge has no outstanding balance';
const redondea = n => Math.round(n * 100) / 100;

// Cuánto queda, cuánto se corrige y cuánto se perdona con lo elegido.
export function resumenDelCorte(cargos, decision) {
  const suma = t => redondea(cargos.filter(c => (decision[c.id] || 'debe') === t).reduce((a, c) => a + c.saldo, 0));
  return { queda: suma('debe'), corrige: suma('correction'), perdona: suma('waiver') };
}

export function montaCorte(api) {
  const { rpc, org, playerId, money, esc, datos, cargos, recarga, avisar, amable, club } = api;
  const $ = id => document.getElementById(id);
  const llave = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const nombre = () => { const p = datos().estado?.player || {}; return [p.first_name, p.last_name].filter(Boolean).join(' '); };
  const telefono = () => { const n = String((datos().estado?.player?.guardians || []).find(g => g.phone)?.phone || '').replace(/\D/g, ''); return n.length === 10 ? `52${n}` : n; };
  let h = null;

  function asegura() {
    if ($('corteSheet')) return;
    document.body.insertAdjacentHTML('beforeend', '<div id="corteBackdrop" class="pres-backdrop hidden"></div><section id="corteSheet" class="pres-sheet corte-sheet hidden" role="dialog" aria-modal="true" aria-labelledby="corteTitle"><div class="pres-grab" aria-hidden="true"></div><div id="corteBody"></div></section>');
    $('corteBackdrop').addEventListener('click', cierra);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && h) cierra(); });
    $('corteBody').addEventListener('click', clic);
    $('corteBody').addEventListener('input', e => { if (e.target.id === 'corteMotivo') { h.motivo = e.target.value; marcaMotivos(); } });
    $('corteBody').addEventListener('submit', e => { e.preventDefault(); aplica(); });
  }
  let regresaA = null;
  function abre() {
    const lista = cargos(); if (!lista.length) return;
    asegura(); regresaA = document.activeElement;
    // Del más antiguo al más nuevo: así se platica con la familia.
    h = { cargos: lista.reverse(), decision: {}, hechos: new Set(), intentados: new Set(), motivo: '', llave: llave(), error: '', enviando: false, fin: null };
    pinta();
    $('corteSheet').classList.remove('hidden'); $('corteBackdrop').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    $('corteBody').querySelector('[data-corte-op]')?.focus();
  }
  function cierra() {
    if (!h || h.enviando) return;
    h = null;
    $('corteSheet').classList.add('hidden'); $('corteBackdrop').classList.add('hidden');
    document.body.style.overflow = '';
    (regresaA?.isConnected ? regresaA : document.querySelector('[data-corte],[data-cobrar]'))?.focus?.();
  }
  const cab = (t, sub) => `<header class="pres-head"><div><h2 id="corteTitle">${esc(t)}</h2><p>${esc(sub)}</p></div><button type="button" class="pres-close" data-corte-cerrar aria-label="Cerrar">×</button></header>`;

  function pinta() {
    if (h.fin) { pintaFin(); return; }
    const total = h.cargos.reduce((t, c) => t + c.saldo, 0), r = resumenDelCorte(h.cargos, h.decision), quita = redondea(r.corrige + r.perdona);
    const filas = h.cargos.map(c => {
      const d = h.decision[c.id] || 'debe', listo = h.hechos.has(c.id);
      return `<li class="corte-cargo" data-decision="${d}"><div class="corte-que"><span id="corte-${esc(c.id)}">${esc(c.texto)}${c.pagado > 0 ? `<small>ya abonó ${money.format(c.pagado)}</small>` : ''}</span><b>${money.format(c.saldo)}</b></div>
        ${listo ? '<p class="corte-listo">Ya se quitó ✓</p>' : `<div class="pres-seg" role="group" aria-labelledby="corte-${esc(c.id)}">${OPCIONES.map(([k, t]) => `<button type="button" aria-pressed="${d === k}" data-corte-op="${k}" data-cargo="${esc(c.id)}"${h.enviando ? ' disabled' : ''}>${t}</button>`).join('')}</div>`}</li>`;
    }).join('');
    $('corteBody').innerHTML = cab('Hacer corte', `${nombre()} · debe ${money.format(total)}`) + `<form class="pres-form" novalidate>
      <p class="pres-nota">Repasa cada cargo con la familia y marca qué pasa con él.</p>
      <ul class="corte-lista">${filas}</ul>
      ${quita > 0 ? `<label>¿Por qué se quita?<textarea id="corteMotivo" rows="2" maxlength="300" placeholder="Queda en el registro; la familia no lo ve">${esc(h.motivo)}</textarea></label>
        <div class="corte-motivos">${MOTIVOS.map(m => `<button type="button" data-corte-motivo="${esc(m)}" aria-pressed="${h.motivo.trim() === m}">${esc(m)}</button>`).join('')}</div>` : ''}
      ${datos().cobro?.canCollect ? '<p class="pres-nota">¿Sí pagó y falta registrar el dinero? <button type="button" class="corte-liga" data-corte-cobrar>Regístralo como cobro</button> con la fecha en que pagó.</p>' : ''}
      <dl class="corte-suma"><div><dt>Se corrige</dt><dd>${money.format(r.corrige)}</dd></div><div><dt>Se perdona</dt><dd>${money.format(r.perdona)}</dd></div><div data-total><dt>Queda debiendo</dt><dd>${money.format(r.queda)}</dd></div></dl>
      ${h.error ? `<div class="pres-error" role="alert">${esc(h.error)}</div>` : ''}
      <button type="submit" class="pres-primary"${h.enviando ? ' disabled' : ''}>${h.enviando ? 'Un momento…' : quita > 0 ? `Quitar ${money.format(quita)} y cerrar corte` : `Confirmar que debe ${money.format(total)}`}</button></form>`;
  }
  const mensaje = () => {
    const lineas = h.fin.deben.map(c => `• ${c.texto}: ${money.format(c.saldo)}`).join('\n');
    return h.fin.queda > 0 ? `Hola, hicimos el corte de ${nombre()} en ${club()}. Queda pendiente ${money.format(h.fin.queda)}:\n${lineas}\n\nCualquier duda, aquí estamos. ¡Gracias!`
      : `Hola, hicimos el corte de ${nombre()} en ${club()}. Está al corriente. ¡Gracias!`;
  };
  function pintaFin() {
    const f = h.fin;
    $('corteBody').innerHTML = cab('Corte listo', nombre()) + `<div class="corte-fin"><span>Queda debiendo</span><strong data-cero="${f.queda <= 0}">${money.format(f.queda)}</strong>
      ${f.quitado > 0 ? `<p class="pres-nota">Se quitaron ${money.format(f.quitado)}. El detalle está en Movimientos.</p>` : ''}
      ${telefono() ? '<button type="button" class="pres-primary corte-wa" data-corte-wa>Avisar a la familia por WhatsApp</button>' : ''}
      <button type="button" class="corte-cerrar" data-corte-cerrar>Listo</button></div>`;
    $('corteBody').querySelector('.corte-fin button')?.focus();
  }
  function marcaMotivos() { $('corteBody').querySelectorAll('[data-corte-motivo]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.corteMotivo === h.motivo.trim()))); }

  function clic(e) {
    const b = e.target.closest('button'); if (!b || !h || h.enviando) return;
    if (b.hasAttribute('data-corte-cerrar')) { cierra(); return; }
    if (b.dataset.corteOp) {
      h.decision[b.dataset.cargo] = b.dataset.corteOp; h.error = '';
      const { cargo, corteOp } = b.dataset; pinta();
      [...$('corteBody').querySelectorAll('[data-corte-op]')].find(x => x.dataset.cargo === cargo && x.dataset.corteOp === corteOp)?.focus();
    } else if (b.dataset.corteMotivo) { h.motivo = b.dataset.corteMotivo; $('corteMotivo').value = h.motivo; marcaMotivos(); }
    else if (b.hasAttribute('data-corte-cobrar')) { cierra(); document.querySelector('.tan-balance [data-cobrar]')?.click(); }
    else if (b.hasAttribute('data-corte-wa')) {
      window.open(`https://wa.me/${telefono()}?text=${encodeURIComponent(mensaje())}`, '_blank', 'noopener');
      rpc('v2_add_collection_note', { organization_id: org, player_id: playerId, kind: 'whatsapp', body: 'WhatsApp: resultado del corte' }).then(() => recarga()).catch(() => {});
    }
  }

  async function aplica() {
    if (!h || h.enviando || h.fin) return;
    const quitar = h.cargos.filter(c => (h.decision[c.id] || 'debe') !== 'debe'), motivo = h.motivo.trim();
    if (quitar.length && motivo.length < 5) { h.error = 'Escribe el motivo (al menos 5 letras) o toca uno de los de abajo.'; pinta(); $('corteMotivo')?.focus(); return; }
    h.error = ''; h.enviando = true; pinta();
    for (const c of quitar) {
      if (h.hechos.has(c.id)) continue;
      try {
        await rpc('v2_presidency_adjust_charge', { organization_id: org, charge_id: c.id, adjustment_type: h.decision[c.id], amount: c.saldo, reason: motivo, idempotency_key: `${h.llave}:${c.id}` });
      } catch (e) {
        // Se mandó, se cayó la red y al reintentar ya no hay saldo: sí entró la primera vez.
        if (!(h.intentados.has(c.id) && String(e?.message || '') === YA_SIN_SALDO)) {
          h.intentados.add(c.id); h.enviando = false;
          h.error = `${h.hechos.size ? `Se quitaron ${h.hechos.size} de ${quitar.length}. ` : ''}${c.texto}: ${amable(e)}`;
          pinta(); if (h.hechos.size) recarga(); return;
        }
      }
      h.hechos.add(c.id);
    }
    const r = resumenDelCorte(h.cargos, h.decision), quitado = redondea(r.corrige + r.perdona);
    // La constancia del corte queda en el seguimiento, para quien puede anotar.
    if (datos().cobro?.canNote) await rpc('v2_add_collection_note', { organization_id: org, player_id: playerId, kind: 'visit',
      body: `Corte: queda debiendo ${money.format(r.queda)}${quitado > 0 ? ` (se quitaron ${money.format(quitado)})` : ''}` }).catch(() => avisar('El corte quedó, pero no se pudo anotar en el seguimiento.'));
    await recarga();
    h.enviando = false;
    h.fin = { queda: r.queda, quitado, deben: h.cargos.filter(c => (h.decision[c.id] || 'debe') === 'debe') };
    pinta();
  }

  document.addEventListener('click', e => { if (e.target.closest?.('[data-corte]')) abre(); });
  return { abre };
}
