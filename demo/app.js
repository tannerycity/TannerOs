/* DEMO PÚBLICA CON PERFILES (Presidencia, 12/10/2026).
 *
 * "Un botón que diga: entra, para que veas los distintos perfiles. Una demo
 * sin datos y otra con datos."
 *
 * Sin contraseña: demo-login (edge) prepara la cuenta del perfil en el club
 * demo elegido y regresa su sesión; aquí se guarda y se entra. Los clubes demo
 * son de solo lectura (o4): se ve todo y no se guarda nada.
 */
import { SUPABASE_LLAVE, SUPABASE_URL } from '../v2/config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { PLATAFORMA } from '/v2/plataforma.js';
import { guardaPaquete } from '/v2/paquete-demo.js';
// La página de venta dice el nombre de la plataforma (v2/plataforma.js), nunca TannerOS.
document.querySelectorAll('[data-plataforma]').forEach(el => { el.textContent = PLATAFORMA.nombre; });
document.title = document.title.replace(/^[^|]+\|/, `${PLATAFORMA.nombre} |`);

const URL_SUPABASE = SUPABASE_URL;
const LLAVE = SUPABASE_LLAVE;
const supabase = createClient(URL_SUPABASE, LLAVE, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
const $ = id => document.getElementById(id);

let variante = 'datos';

// === Paquetes (30/12/2026) ===
// Presidencia: "le doy clic a un paquete y así se ve; para que vean las
// diferencias". El catálogo sale de la base (los mismos módulos que cobra el
// plan real). Sin catálogo, el paso no sale y la demo entra con todo.
const NOMBRES = { jugadores: 'Jugadores', asistencia: 'Asistencia', cobranza: 'Cobranza', taquilla: 'Taquilla', calendario: 'Calendario',
  jugadores_familia: 'Portal de familias', prospectos: 'Fichajes', contabilidad: 'Contabilidad', finanzas: 'Dinero', pago_proveedor: 'Pagos a proveedores',
  encuestas: 'Encuestas', convocatoria: 'Partidos', academias: 'Academias', utileria: 'Utilería', tienda: 'Tienda', patrocinadores: 'Patrocinadores',
  scouting: 'Scouting', cursosVerano: 'Programas y eventos', ideas: 'Marketing', metricas: 'Métricas' };
const precioDe = p => p.priceMxn == null ? 'A cotizar' : Number(p.priceMxn) === 0 ? 'Gratis' : `$${Number(p.priceMxn).toLocaleString('es-MX')}/mes`;
const cupoDe = p => p.maxPlayers ? `Hasta ${p.maxPlayers} jugadores` : 'Sin límite de jugadores';
let paquetes = [], paquete = null;
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function pintaPaquetes() {
  const caja = $('dmPaquetes'); if (!caja || !paquetes.length) return;
  caja.innerHTML = paquetes.map((p, i) => {
    const antes = new Set(i ? paquetes[i - 1].modules : []);
    const nuevos = [...new Set(p.modules.filter(m => !antes.has(m)).map(m => NOMBRES[m]).filter(Boolean))];
    const on = paquete?.code === p.code;
    return `<button type="button" class="dm-paquete${on ? ' activa' : ''}" role="radio" aria-checked="${on}" data-paquete="${esc(p.code)}">
      <span class="dm-paquete-nombre">${esc(p.name)}</span><span class="dm-paquete-precio">${esc(precioDe(p))}</span>
      <span class="dm-paquete-cupo">${esc(cupoDe(p))}</span>
      <span class="dm-paquete-mas">${i ? 'Agrega' : 'Incluye'}</span>
      <span class="dm-paquete-chips">${nuevos.length ? nuevos.slice(0, 6).map(n => `<i>${esc(n)}</i>`).join('') : '<i class="dm-mas-cupo">Más jugadores</i><i class="dm-mas-cupo">Atención prioritaria</i>'}</span>
    </button>`;
  }).join('');
}
async function cargaPaquetes() {
  try {
    const { data, error } = await supabase.rpc('v2_public_plan_catalog');
    if (error || !Array.isArray(data) || !data.length) return;
    paquetes = data.map(p => ({ ...p, modules: Array.isArray(p.modules) ? p.modules : [] }));
    const pedido = new URLSearchParams(location.search).get('paquete');
    paquete = paquetes.find(p => p.code === pedido) || paquetes.at(-1);
    $('dmPasoPaquete').hidden = false; $('dmPaquetes').hidden = false; $('dmNumPerfil').textContent = '3';
    pintaPaquetes();
    // En celular la tira se desliza sola hasta el paquete elegido.
    const sel = $('dmPaquetes').querySelector('.activa');
    if (sel) $('dmPaquetes').scrollLeft = Math.max(0, sel.offsetLeft - $('dmPaquetes').offsetLeft - 16);
    if (pedido || new URLSearchParams(location.search).get('paso') === 'paquete') $('dmPasoPaquete').scrollIntoView({ block: 'start' });
  } catch {}
}
$('dmPaquetes')?.addEventListener('click', e => {
  const b = e.target.closest('[data-paquete]'); if (!b) return;
  paquete = paquetes.find(p => p.code === b.dataset.paquete) || paquete; pintaPaquetes(); msg(); llamaPerfiles();
});

function msg(t = '', tipo = 'error') { const e = $('dmMsg'); e.textContent = t; e.dataset.type = tipo; e.classList.toggle('hidden', !t); }
function pintaVariante() {
  document.querySelectorAll('.dm-variante').forEach(b => { const on = b.dataset.variante === variante; b.classList.toggle('activa', on); b.setAttribute('aria-checked', String(on)); });
  // El club nuevo todavía no tiene familias que ver.
  const fam = document.querySelector('[data-perfil="familia"]');
  fam.disabled = variante === 'vacio';
  fam.title = fam.disabled ? 'El club nuevo todavía no tiene familias' : '';
}

export async function entra(perfil) {
  msg('Abriendo la demo…', 'info');
  document.querySelectorAll('.dm-perfil').forEach(b => { b.disabled = true; });
  try {
    const r = await fetch(`${URL_SUPABASE}/functions/v1/demo-login`, {
      method: 'POST', headers: { 'content-type': 'application/json', apikey: LLAVE }, body: JSON.stringify({ perfil, variante })
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.access_token) throw new Error(d.error || 'No se pudo abrir la demo. Intenta de nuevo.');
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    const { error } = await supabase.auth.setSession({ access_token: d.access_token, refresh_token: d.refresh_token });
    if (error) throw error;
    // Pase de un solo uso: ya tocó el perfil, que entre directo al club demo
    // y no se quede en la portada (v2/entrada-sesion.js).
    try { sessionStorage.setItem('tc-demo-entra', '1'); } catch {}
    // El menú del club demo se arma con los módulos del paquete elegido.
    guardaPaquete(paquete, d.club);
    location.href = d.landing || '/';
  } catch (e) {
    msg(e?.message || 'No se pudo abrir la demo.');
    document.querySelectorAll('.dm-perfil').forEach(b => { b.disabled = false; }); pintaVariante();
  }
}

// Elegir el club NO entra: es el paso 1. Se lleva la vista al paso 2 y los
// perfiles destellan, para que quede claro dónde se toca (08/12: "le doy
// click a club en marcha y no abre nada").
function llamaPerfiles() {
  const caja = $('dmPerfiles');
  $('dmPaso2').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  caja.classList.remove('llama'); void caja.offsetWidth; caja.classList.add('llama');
}
document.querySelectorAll('.dm-variante').forEach(b => b.addEventListener('click', () => { variante = b.dataset.variante; pintaVariante(); msg(); llamaPerfiles(); }));
document.querySelectorAll('.dm-perfil').forEach(b => b.addEventListener('click', () => entra(b.dataset.perfil)));
const pedida = new URLSearchParams(location.search).get('club');
if (pedida === 'vacio' || pedida === 'nuevo') variante = 'vacio';
pintaVariante();
cargaPaquetes();
