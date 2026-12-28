import { createClient } from '/v2/supabase-client.js';
import { esTannery } from '/v2/plataforma.js';
import { colorDe } from '/tarjeta/tarjeta.js';
const URL_BASE = 'https://pacnegivzgxpanphrnwp.supabase.co';
// Cuando la abre el club (?de=club) va con su sesión, para no contarla como abierta por la familia.
const delClub = new URLSearchParams(location.search).get('de') === 'club';
export const supabase = createClient(URL_BASE, 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG', { auth: { persistSession: delClub, autoRefreshToken: false, detectSessionInUrl: false } });
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const tf = document.getElementById('tf');
export function escudoDe(marca, claro = false) {
  if (marca?.brand && esTannery(marca)) return claro ? '/brand/crest-navy.png' : '/brand/crest-gold.png';
  const r = marca?.assets?.mark || marca?.assets?.logo;
  return r ? `${URL_BASE}/storage/v1/object/public/tanneros-branding/${String(r).split('/').map(encodeURIComponent).join('/')}` : '';
}
export const pintaMarca = marca => { const s = document.documentElement.style; s.setProperty('--tf-1', colorDe(marca?.colors?.primary, '#184159')); };
export const ICONO = { ojo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v7M12 17.5v.5"/></svg>', bien: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>', mal: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>' };
export const estado = (tono, h, p) => `<section class="tf-estado ${tono}" role="status">${ICONO[tono] || ''}<h1>${esc(h)}</h1><p>${esc(p)}</p></section>`;
