import { SUPABASE_LLAVE, SUPABASE_URL } from '../v2/config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { llaveDeLiga } from '/v2/club-publico.js';
import { marcaDeLaLiga } from '/v2/marca-publica.js';
marcaDeLaLiga(); // el nombre y el escudo del club de la liga, no los de Tannery (v2/marca-publica.js)
const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE);
const $ = (id) => document.getElementById(id);
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtDate(v) { if (!v) return ''; const d = new Date(`${String(v).slice(0, 10)}T12:00:00`); if (Number.isNaN(d.getTime())) return ''; return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }).format(d); }
function renderBody(text) {
  return String(text || '').split(/\n\n+/).map((block) => {
    const lines = block.split('\n').map((l) => esc(l));
    if (lines.every((l) => l.startsWith('• '))) return `<ul>${lines.map((l) => `<li>${l.slice(2)}</li>`).join('')}</ul>`;
    return `<p>${lines.join('<br>')}</p>`;
  }).join('');
}
(async () => {
  try {
    const { data, error } = await supabase.rpc('v2_public_centro_tanner_document', { club_key: llaveDeLiga(), doc_code: 'privacidad' });
    if (error) throw error;
    $('avisoVersion').textContent = data.version;
    $('avisoFecha').textContent = fmtDate(data.effectiveDate);
    $('avisoUpdated').textContent = fmtDate(data.effectiveDate);
    $('avisoBody').innerHTML = renderBody(data.body);
    $('avisoLoading').classList.add('hidden');
    $('avisoContent').classList.remove('hidden');
  } catch {
    $('avisoLoading').classList.add('hidden');
    $('avisoError').classList.remove('hidden');
  }
})();
