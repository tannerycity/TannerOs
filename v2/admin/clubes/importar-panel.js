/* Importar jugadores por el club desde el panel de ventas (30/12/2026).
   Presidencia: "que tú importes jugadores al cliente desde tu panel".

   El cliente manda su Excel (o la plantilla CSV llena) y desde /panel/ se
   sube por él: se lee igual que en Jugadores → Importar (leer.js), se revisa
   en el servidor SIN guardar y sólo al confirmar se guarda. El servidor deja
   hacerlo al administrador de la plataforma (h211); a nadie más. */
import { rpc } from '/v2/shell.js';
import { leeTabla, detectaColumnas, pareceEncabezado, filasParaImportar, PLANTILLA } from '/v2/jugadores/importar/leer.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ERRORES = { 'Not authorized': 'Tu cuenta no puede importar en este club.', 'Máximo 500 jugadores por archivo': 'Son más de 500 jugadores: divide la lista en dos archivos.' };
const amable = e => ERRORES[e?.message] || e?.message || 'No se pudo completar.';

async function leeArchivo(archivo) {
  if (/\.(xlsx|xls)$/i.test(archivo.name)) {
    const XLSX = await import('/vendor/xlsx.mjs');
    const libro = XLSX.read(await archivo.arrayBuffer(), { type: 'array' });
    return XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]], { header: 1, raw: true, defval: '' })
      .map(f => f.map(c => String(c ?? '').trim())).filter(f => f.some(Boolean));
  }
  return leeTabla(await archivo.text());
}

// Lista -> filas para el servidor. Sin encabezados reconocibles no se adivina.
export function filasDeTabla(tabla) {
  if (!tabla?.length) throw new Error('El archivo no trae filas.');
  if (!pareceEncabezado(tabla[0])) throw new Error('La primera fila debe traer los encabezados (usa la plantilla).');
  const mapa = detectaColumnas(tabla[0]);
  if (mapa.firstName == null && mapa.nombreCompleto == null) throw new Error('No encontramos la columna del nombre del jugador (usa la plantilla).');
  const filas = filasParaImportar(tabla.slice(1), mapa);
  if (!filas.length) throw new Error('El archivo no trae jugadores.');
  return filas;
}

function resumenHtml(r) {
  const v = (n, uno, varios) => `<b>${Number(n) || 0}</b> ${Number(n) === 1 ? uno : varios}`;
  return `<span class="pi-chip ok">${v(r.nuevos, 'entra', 'entran')}</span>`
    + (r.conAvisos ? `<span class="pi-chip aviso">${v(r.conAvisos, 'con algo por completar', 'con algo por completar')}</span>` : '')
    + (r.duplicados ? `<span class="pi-chip dup">${v(r.duplicados, 'ya existe', 'ya existen')}</span>` : '')
    + (r.errores ? `<span class="pi-chip mal">${v(r.errores, 'no entra', 'no entran')}</span>` : '');
}

export function abreImportar({ id, nombre }, { alTerminar } = {}) {
  document.getElementById('piFondo')?.remove();
  const fondo = document.createElement('div');
  fondo.id = 'piFondo'; fondo.className = 'pi-fondo';
  fondo.innerHTML = `<section class="pi" role="dialog" aria-modal="true" aria-labelledby="piTitulo">
    <header class="pi-cab"><div><p class="pf-eyebrow">Importar jugadores</p><h2 id="piTitulo">${esc(nombre)}</h2></div>
      <button type="button" class="az-cerrar" data-pi="cerrar" aria-label="Cerrar">&times;</button></header>
    <div class="pi-cuerpo">
      <label class="pi-archivo"><input id="piArchivo" type="file" accept=".xlsx,.xls,.csv,.tsv,.txt"><span><b>Sube el Excel o CSV del club</b><small>Con encabezados: nombre, nacimiento, categoría, tutor, teléfono, cuota.</small></span></label>
      <a class="pi-plantilla" href="${URL.createObjectURL(new Blob(['\ufeff' + PLANTILLA], { type: 'text/csv;charset=utf-8' }))}" download="plantilla-jugadores-mi-club-fc.csv">Descargar plantilla</a>
      <div id="piRevision" class="pi-revision" hidden></div>
      <p id="piMsg" class="inline-message hidden" role="alert"></p>
    </div>
    <footer class="az-pie"><button type="button" class="pf-sec" data-pi="cerrar">Cerrar</button><button type="button" id="piGuardar" class="pf-cta" disabled>Importar</button></footer>
  </section>`;
  document.body.appendChild(fondo);
  const $ = s => fondo.querySelector(s);
  const msg = (t, tipo = 'error') => { const e = $('#piMsg'); e.textContent = t; e.dataset.type = tipo; e.classList.toggle('hidden', !t); };
  const cierra = () => fondo.remove();
  let filas = [];
  fondo.addEventListener('click', e => { if (e.target === fondo || e.target.closest('[data-pi="cerrar"]')) cierra(); });
  document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { cierra(); document.removeEventListener('keydown', esc); } });

  $('#piArchivo').addEventListener('change', async e => {
    const f = e.target.files?.[0]; if (!f) return;
    msg(''); $('#piGuardar').disabled = true; $('#piRevision').hidden = true;
    try {
      filas = filasDeTabla(await leeArchivo(f));
      const rev = await rpc('v2_import_players', { organization_id: id, rows: filas, dry_run: true });
      const r = rev.resumen || {};
      const problemas = (rev.filas || []).filter(x => x.estado === 'error').slice(0, 6);
      $('#piRevision').innerHTML = `<div class="pi-chips">${resumenHtml(r)}</div>`
        + (problemas.length ? `<ul class="pi-problemas">${problemas.map(x => `<li><b>Fila ${Number(x.fila)}</b> ${esc(x.nombre || 'Sin nombre')}: ${esc(x.motivo || 'revisar')}</li>`).join('')}</ul>` : '');
      $('#piRevision').hidden = false;
      $('#piGuardar').disabled = !r.nuevos;
      $('#piGuardar').textContent = r.nuevos ? `Importar ${r.nuevos} ${r.nuevos === 1 ? 'jugador' : 'jugadores'}` : 'Nada que importar';
    } catch (err) { msg(amable(err)); }
    e.target.value = '';
  });

  $('#piGuardar').addEventListener('click', async () => {
    const b = $('#piGuardar'); b.disabled = true; b.textContent = 'Importando…';
    try {
      const hecho = await rpc('v2_import_players', { organization_id: id, rows: filas, dry_run: false });
      const n = Number(hecho?.resumen?.nuevos || 0);
      msg(`Listo: ${n} ${n === 1 ? 'jugador nuevo' : 'jugadores nuevos'} en ${nombre}.`, 'success');
      b.textContent = 'Importado';
      alTerminar?.();
    } catch (err) { msg(amable(err)); b.disabled = false; b.textContent = 'Reintentar'; }
  });
  $('#piArchivo').focus();
}
