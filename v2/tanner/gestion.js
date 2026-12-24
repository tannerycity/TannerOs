// Lo que antes sólo se podía desde la ficha vieja: baja, pausa y alta; permiso
// de fotos; becas y apoyos; solicitudes de beca; foto y credencial.
//
// Cada hoja dice qué lee (lee), qué pinta (pinta) y cómo guarda (guarda). El
// marco —abrir, cerrar, avisar, no mandar dos veces— es el de perfil.js.
import { estadoDeImagen } from '/v2/permiso-de-imagen.js';
import { nombreDelClub } from '/v2/club.js';
import { fotoAttrs } from '/v2/foto-grande.js';
import { errorDeFoto, guardaFoto, subeFoto } from '/v2/tanner/foto.js';

const AVISO_VIGENTE = '2026-08-19-v1';
const TIPO_BECA = { scholarship_full: 'Beca total', scholarship_partial: 'Beca parcial', sibling_discount: 'Descuento por hermanos', sponsor_funded: 'La paga un patrocinador' };
const PROGRAMAS = { 'apoyo-de-ingreso': 'Apoyo de Ingreso', 'beca-de-apoyo-familiar': 'Beca de Apoyo Familiar', 'beca-academica': 'Beca Académica', 'beca-deportiva': 'Beca Deportiva',
  'beca-tanner': 'Beca Tanner', 'beca-lealtad-tanner': 'Beca Lealtad Tanner', curtibrother: 'Curtibrother' };
export const programa = s => PROGRAMAS[s] || 'Beca';
// La nota que dejó la importación no es un motivo: la escribió el script.
const motivoReal = n => (!n || /^Imported as legacy context/.test(n) ? '' : n);

export function hojasDeGestion({ rpc, supabase, org, playerId, esc, money, fmtDate, ctx, datos, campos, hoy, nombreDe, tutor, telefonoWa, avisar, fotoGrande }) {
  const { txt, area, sel, check, dos } = campos;
  const base = { organization_id: org, player_id: playerId };
  const wa = (texto, boton) => { const t = telefonoWa(tutor()?.phone); return t ? `<a class="pf-liga" href="https://wa.me/${esc(t)}?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener">${boton}</a>` : ''; };
  const debe = () => Number(datos().estado?.summary?.balance || 0);
  const masDosMeses = iso => { const d = new Date(`${iso}T12:00:00`); if (Number.isNaN(d.getTime())) return ''; d.setMonth(d.getMonth() + 2); return fmtDate(d.toISOString().slice(0, 10)); };

  return {
    /* Baja o pausa. La deuda no se borra: se dice antes de confirmar. */
    baja: {
      siempre: true,
      pinta: j => ({ titulo: 'Dar de baja', boton: 'Dar de baja', peligro: true, cuerpo:
        `<fieldset class="pf-checks pf-radios"><legend>¿Qué va a pasar?</legend>
          <label class="pf-check"><input type="radio" name="modo" value="baja" checked><span>Se va del club<small>Deja de cobrarse y de salir en listas</small></span></label>
          ${j.status === 'active' ? '<label class="pf-check"><input type="radio" name="modo" value="pausa"><span>Pausa Tanner<small>Hasta 2 meses. Si regresa a tiempo no paga inscripción</small></span></label>' : ''}</fieldset>`
        + txt('date', 'Desde qué día', hoy(), `type="date" required`)
        + txt('reason', 'Motivo', '', 'maxlength="300" required placeholder="Cambio de club, distancia, decisión familiar…"')
        + `<p class="pres-nota" id="pfPausa" hidden></p>${debe() > 0 ? `<p class="pres-nota pf-ojo">Debe ${money.format(debe())}. La baja no borra ese adeudo.</p>` : ''}` }),
      cambia: f => { const p = f.querySelector('#pfPausa'), si = f.elements.modo.value === 'pausa'; p.hidden = !si; p.textContent = si ? `Regresa antes del ${masDosMeses(f.elements.date.value)} para no pagar inscripción. La autoriza Dirección Deportiva o Presidencia.` : '';
        f.querySelector('.pres-primary').textContent = si ? 'Poner en pausa' : 'Dar de baja'; },
      guarda: v => ({ hacer: () => rpc(v.modo === 'pausa' ? 'v2_pause_player' : 'v2_withdraw_player', { ...base, withdrawn_at: v.date, reason: v.reason }), dice: () => (v.modo === 'pausa' ? `En pausa. Regresa antes del ${masDosMeses(v.date)}.` : 'Dado de baja.') })
    },
    /* Alta: con adeudo, sólo Presidencia y diciendo por qué. */
    alta: {
      siempre: true,
      lee: () => rpc('v2_player_reactivation_info', base),
      pinta: (j, pf, info) => {
        const deuda = Number(info?.balanceDue || 0), puede = deuda <= 0 || info?.isPresidency;
        const estado = deuda > 0 ? `<p class="pres-nota pf-ojo">Debe ${money.format(deuda)}. ${puede ? 'Como Presidencia puedes darlo de alta de todos modos, diciendo por qué.' : 'Cóbralo primero o pide que Presidencia lo autorice.'}</p>`
          : info?.isPauseActive ? `<p class="pres-nota">Viene de una Pausa Tanner vigente${info.pauseUntil ? ` (hasta el ${fmtDate(info.pauseUntil)})` : ''}: no paga inscripción.</p>`
            : '<p class="pres-nota">No debe nada. Al regresar paga la inscripción vigente.</p>';
        return { titulo: 'Dar de alta', boton: puede ? 'Dar de alta' : null, cuerpo: estado + (puede ? txt('date', 'Desde qué día', hoy(), 'type="date" required') : '')
          + (deuda > 0 && puede ? area('override', '¿Por qué se autoriza con adeudo?', '', 'maxlength="300" required minlength="10"') : '') };
      },
      guarda: v => ({ hacer: () => rpc('v2_reactivate_player', { ...base, reactivated_at: v.date, override_reason: v.override || null }), dice: () => 'Dado de alta. Revisa su categoría y su mensualidad.' })
    },
    /* Permisos: quién, cuándo y con qué evidencia los anota la base. */
    permisos: {
      pinta: j => { const e = estadoDeImagen(j), n = j.firstName || 'su Tanner'; return { titulo: 'Permisos de la familia', cuerpo:
        `<p class="pres-nota">${esc(e.etiqueta)}${j.imageConsent && j.imageConsentAt ? ` · desde el ${esc(fmtDate(j.imageConsentAt))}` : ''}</p><div class="pf-checks">${check('data_consent', 'Autorizan el uso de sus datos', !!j.dataConsent)}${check('image_consent', 'Autorizan fotos en redes, publicidad y su credencial', !!j.imageConsent)}</div>`
        + txt('evidence', '¿Con qué evidencia?', '', 'maxlength="160" placeholder="Carta firmada, WhatsApp de la mamá…"')
        + (j.imageConsent ? '' : wa(`Hola, en ${nombreDelClub(ctx)} queremos compartir fotos y videos de ${n} en redes del club. ¿Nos autoriza el uso de su imagen? Puede responder "Sí autorizo". Gracias.`, 'Pedir el permiso por WhatsApp')) }; },
      guarda: (v, c, j) => {
        if (v.evidence.length < 3 && ((v.data_consent && !j.dataConsent) || (v.image_consent && !j.imageConsent))) return { error: 'Escribe con qué evidencia autorizan: carta firmada, WhatsApp…' };
        return { hacer: () => rpc('v2_set_player_consent', { ...base, data_consent: v.data_consent, image_consent: v.image_consent, notice_version: AVISO_VIGENTE, evidence: v.evidence || null }), dice: () => 'Permisos guardados.' };
      }
    },
    /* Beca o apoyo. El patrocinio sí cambia lo que se cobra: fija la mensualidad
       y separa cuánto paga cada quien (v2_configure_sponsor_funding). */
    beca: {
      lee: async h => { const l = await rpc('v2_player_benefits', base) || []; h.beca = l.find(b => b.id === h.id) || null; return l; },
      pinta: (j, pf, _l, h) => {
        const b = h.beca || {}; if (h.id && !h.beca) return { cuerpo: '' };
        const pct = b.percentage != null || (!b.id && b.fixedAmount == null), cuota = Number(datos().estado?.player?.base_monthly_fee || 0);
        return { titulo: b.id ? TIPO_BECA[b.type] || 'Beca o apoyo' : 'Agregar beca o apoyo', cuerpo:
          sel('type', 'Tipo', Object.entries(TIPO_BECA), b.type || 'scholarship_partial')
          + `<div data-solo="sponsor_funded" hidden>${txt('monthly_total', 'Mensualidad completa', cuota || '', 'type="number" min="0" step="1" inputmode="numeric"')}</div>`
          + dos(sel('mode', 'Se calcula por', [['percentage', 'Porcentaje'], ['fixed', 'Monto fijo']], pct ? 'percentage' : 'fixed'), txt('value', '¿Cuánto cubre?', b.fixedAmount ?? b.percentage ?? '', 'type="number" min="1" step="1" inputmode="numeric" required'))
          + txt('source', '¿Quién lo cubre?', b.fundingSource || b.sponsorName, 'maxlength="120" placeholder="El club, un padrino…"')
          + dos(txt('starts_on', 'Desde', b.startsOn || (b.id ? '' : hoy()), 'type="date"'), txt('ends_on', 'Hasta (opcional)', b.endsOn, 'type="date"'))
          + txt('notes', 'Motivo', motivoReal(b.notes), 'maxlength="300" required placeholder="Por qué se le da"')
          + '<p class="pres-nota" id="pfBecaNota"></p>',
        pie: b.id && b.active ? `<button type="button" class="pres-link-peligro" data-pf-ir="terminar" data-id="${esc(b.id)}">${b.type === 'sponsor_funded' ? 'Terminar patrocinio' : 'Terminar este apoyo'}</button>` : '' };
      },
      cambia: (f, h) => {
        const e = f.elements, pat = e.type.value === 'sponsor_funded', total = e.type.value === 'scholarship_full';
        f.querySelector('[data-solo]').hidden = !pat;
        if (total && !h.beca && !e.value.value) { e.mode.value = 'percentage'; e.value.value = '100'; }
        e.value.max = e.mode.value === 'percentage' ? '100' : '';
        f.querySelector('#pfBecaNota').textContent = pat ? 'Esto sí cambia lo que se le cobra: separa cuánto paga el patrocinador y cuánto la familia.'
          : datos().paquete?.package ? 'Cuenta para su mensualidad mientras esté vigente.' : 'Queda registrado, pero no cambia lo que se cobra: la mensualidad se ajusta en su renglón.';
      },
      guarda: (v, c, j, h) => {
        const pat = v.type === 'sponsor_funded', valor = Math.round(Number(v.value)), fijo = v.mode === 'fixed', b = h.beca;
        if (!fijo && valor > 100) return { error: 'El porcentaje no puede pasar de 100.' };
        if (v.starts_on && v.ends_on && v.ends_on < v.starts_on) return { error: 'La fecha de fin no puede ser antes de la de inicio.' };
        if (pat && !v.source) return { error: 'Escribe quién es el patrocinador.' };
        if (pat && v.monthly_total === '') return { error: 'Escribe la mensualidad completa de este Tanner.' };
        if (pat && fijo && valor > Number(v.monthly_total)) return { error: 'El patrocinador no puede cubrir más que la mensualidad.' };
        const comun = { ...base, starts_on: v.starts_on || null, ends_on: v.ends_on || null, notes: v.notes };
        return { hacer: () => (pat
          ? rpc('v2_configure_sponsor_funding', { ...comun, benefit_id: b?.type === 'sponsor_funded' ? b.id : null, funding_source_name: v.source, monthly_total: Math.round(Number(v.monthly_total)), funding_mode: fijo ? 'fixed_amount' : 'percentage', sponsor_value: valor })
          : rpc('v2_save_player_benefit', { ...comun, benefit_id: b?.id || null, benefit_type: v.type, fixed_amount: fijo ? valor : null, percentage: fijo ? null : valor, funding_source: v.source || null })), dice: () => 'Beca guardada.' };
      }
    },
    terminar: {
      lee: async h => { h.beca = (await rpc('v2_player_benefits', base) || []).find(b => b.id === h.id) || null; },
      pinta: (j, pf, _x, h) => { const b = h.beca; if (!b) return { cuerpo: '' }; const pat = b.type === 'sponsor_funded', quien = b.sponsorName || b.fundingSource;
        return { titulo: pat ? 'Terminar patrocinio' : 'Terminar apoyo', boton: 'Terminar', peligro: true, cuerpo: `<p class="pres-nota">${pat ? `Desde hoy la familia paga la mensualidad completa${quien ? `: ${esc(quien)} deja de cubrirla` : ''}. ` : ''}El histórico se conserva.</p>` + txt('reason', '¿Por qué termina?', '', 'maxlength="200" required') }; },
      guarda: (v, c, j, h) => ({ hacer: () => rpc(h.beca.type === 'sponsor_funded' ? 'v2_end_sponsor_funding' : 'v2_end_player_benefit', { ...base, benefit_id: h.beca.id, reason: v.reason }), dice: () => 'Terminado. El histórico se conserva.' })
    },
    solicitud: {
      siempre: true,
      lee: async h => { h.sol = (await rpc('v2_benefit_requests', base) || []).find(r => r.id === h.id && r.status === 'pending') || null; },
      pinta: (j, pf, _x, h) => { const r = h.sol; if (!r) return { cuerpo: '' };
        return { titulo: programa(r.programSlug), boton: 'Guardar respuesta', cuerpo: `<p class="pres-nota">La pidió ${esc(r.guardian || 'la familia')} el ${esc(fmtDate(r.requestedAt))}.</p><blockquote class="pf-cita">${esc(r.reason)}${r.nominationDetail ? `<small>Quién la nominó: ${esc(r.nominationDetail)}</small>` : ''}</blockquote>
          <fieldset class="pf-checks pf-radios"><legend>¿Qué se decide?</legend><label class="pf-check"><input type="radio" name="status" value="approved"><span>Aprobar<small>Luego agrega la beca con su porcentaje</small></span></label><label class="pf-check"><input type="radio" name="status" value="rejected"><span>No aprobar</span></label></fieldset>` + txt('note', 'Nota (opcional)', '', 'maxlength="300"') }; },
      guarda: (v, c, j, h) => (v.status ? { hacer: () => rpc('v2_resolve_benefit_request', { organization_id: org, request_id: h.sol.id, status: v.status, note: v.note || null }), dice: () => (v.status === 'approved' ? 'Solicitud aprobada. Ya puedes agregar la beca.' : 'Solicitud respondida.') } : { error: 'Elige si se aprueba o no.' })
    },
    foto: {
      lee: () => fotoGrande(),
      pinta: (j, pf, src, h) => { h.src = src; const puede = h.permisos.cancha;
        return { titulo: 'Foto', boton: null, cuerpo: `${src ? `<img class="pf-foto"${fotoAttrs({ nombre: nombreDe(j) })} src="${esc(src)}" alt="Foto de ${esc(nombreDe(j))}">` : '<p class="pres-nota">Todavía no tiene foto.</p>'}
          ${puede ? `<label class="pf-archivo pres-primary">${src ? 'Tomar otra foto' : 'Tomar foto'}<input type="file" accept="image/*" capture="environment" data-pf-foto></label><label class="pf-archivo">Elegir de la galería<input type="file" accept="image/*" data-pf-foto></label><p class="pres-nota">Vertical, clara y de frente. Se guarda de forma privada.</p>` : ''}
          ${src ? '<button type="button" class="pf-liga" data-pf-bajar>Guardar foto en este equipo</button>' : ''}` }; },
      archivo: (file, h) => ({ hacer: () => subeFoto({ supabase, org, playerId, player: h.perfil.player, file }), dice: () => 'Foto actualizada.', amable: errorDeFoto }),
      bajar: async h => { try { await guardaFoto(h.src, nombreDe(h.perfil.player) || 'Tanner'); } catch { avisar('Deja el dedo sobre la foto y elige "Guardar imagen".'); } }
    }
  };
}

// Credencial en PDF: su QR dice si está activo; la foto sólo sale en línea con
// permiso de imagen. Los 52 KB del QR se bajan hasta que alguien la pide.
export async function descargaCredencial({ rpc, org, ctx, player, foto }) {
  const tokens = await rpc('v2_credenciales', { organization_id: org, players: [player.id] });
  const [{ credencialesPdf, fotoParaPdf }, { marcaDelClub }] = await Promise.all([import('/v2/credencial/pdf.js?v=20261201c'), import('/v2/cobro/recibo-pdf.js?v=20261113a')]);
  const marca = await marcaDelClub(); if (!marca.nombre) marca.nombre = nombreDelClub(ctx) || ctx.organization_name || '';
  const { doc, nombre } = await credencialesPdf([{ ...player, token: tokens?.[player.id] || null, foto: await fotoParaPdf(foto) }], { formato: 'individual', marca });
  doc.save(nombre);
}
