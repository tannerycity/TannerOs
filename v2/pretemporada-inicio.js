/* Pretemporada en el Inicio (30/12/2026). Presidencia: "que tenga como un
   onboarding de decir: a ver, primero entra acá para que configures todo".

   Los retos de Primeros pasos (escudo, aviso, cuotas, cobro, jugadores,
   equipo, sistema anterior) vivían escondidos en Administración. Ahora:
   - el dueño ve hasta arriba del Inicio una tarjeta con su avance y el
     siguiente reto, hasta que el club es campeón (entonces desaparece);
   - un club recién creado (0 retos) entra directo a Primeros pasos la primera
     vez, una sola vez por club en este dispositivo.
   Sólo pinta: los retos y sus permisos los decide el servidor. */
import { marcadorDe, textoSubir } from '/v2/admin/juego.js';
import { shellIcon } from '/v2/shell.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LLAVE = org => `tos-pretemporada-vista:${org}`;

export function esDueno(ctx) { return Boolean(ctx?.is_owner || ctx?.role === 'Presidencia'); }

export function htmlPretemporada(m) {
  if (!m || !m.total || m.campeon) return '';
  const sig = m.siguiente;
  return `<a class="pt-tarjeta" href="${esc(sig?.href || '/admin/onboarding/')}">
    <span class="pt-ico" aria-hidden="true">${shellIcon('ball')}</span>
    <span class="pt-texto"><small>PRETEMPORADA · ${m.hechos} DE ${m.total} RETOS</small>
      <strong>${sig ? esc(sig.label) : 'Deja listo tu club'}</strong>
      <span>${esc(textoSubir(m) || 'Termina los retos y tu club queda operando.')}</span>
      <span class="pt-barra" aria-hidden="true">${m.retos.map(r => `<i data-estado="${esc(r.estado)}"></i>`).join('')}</span></span>
    <span class="pt-ir" aria-hidden="true">›</span></a>
    <a class="pt-todos" href="/admin/onboarding/">Ver todos los retos</a>`;
}

export async function pintaPretemporada({ rpc, ctx, box = document.getElementById('pretemporadaInicio'), win = window }) {
  if (!box || !esDueno(ctx)) return null;
  let d = null;
  try { d = await rpc('v2_onboarding_readiness', { organization_id: ctx.organization_id }); } catch { return null; }
  const m = marcadorDe(d?.checks);
  // Club nuevo de verdad (no demo): la primera vez entra directo a los retos.
  const demo = String(ctx.organization_slug || '').startsWith('demo-');
  try {
    if (m.total && m.hechos === 0 && !demo && !win.localStorage.getItem(LLAVE(ctx.organization_id))) {
      win.localStorage.setItem(LLAVE(ctx.organization_id), '1');
      win.location.href = '/admin/onboarding/';
      return m;
    }
  } catch { /* sin almacenamiento: sólo la tarjeta */ }
  const html = htmlPretemporada(m);
  box.innerHTML = html;
  box.classList.toggle('hidden', !html);
  return m;
}
