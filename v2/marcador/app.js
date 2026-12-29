import { SUPABASE_LLAVE, SUPABASE_URL } from '../config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { barraHtml, sigueMarcador } from '/v2/live/marcador.js';

// Tanner LIVE · marcador para OBS (20/12/2026).
// En OBS: Fuente › Navegador › pegar la dirección que da Tanner LIVE
// (…/marcador/#<vista>), ancho 1920 y alto 1080. El fondo es transparente.
// ?escala=1.5 lo agranda; ?x=48&y=40 lo mueve. Sólo lee: no se puede cambiar
// nada desde aquí. Entra como anónimo, sin sesión.
const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE,
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const vista = String(location.hash || '').replace(/^#/, '').trim().toLowerCase();
const lienzo = document.getElementById('mcLienzo');
const q = new URLSearchParams(location.search);
// Sin parámetro (o vacío) va el valor por omisión; Number(null) sería 0.
const num = (v, d, min, max) => { if (v === null || String(v).trim() === '') return d; const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
lienzo.style.fontSize = `${28 * num(q.get('escala'), 1, 0.4, 4)}px`;
lienzo.style.left = `${num(q.get('x'), 48, 0, 3000)}px`;
lienzo.style.top = `${num(q.get('y'), 40, 0, 3000)}px`;

if (/^[0-9a-f]{32}$/.test(vista)) {
  sigueMarcador({ supabase, vista, cadaMs: 4000,
    leer: async () => { const { data, error } = await supabase.rpc('v2_live_marcador_ver', { vista }); if (error) throw error; return data; },
    alCambiar: (estado, extra) => { const h = barraHtml(estado, extra); if (lienzo.innerHTML !== h) lienzo.innerHTML = h; } });
}
window.addEventListener('hashchange', () => location.reload());
