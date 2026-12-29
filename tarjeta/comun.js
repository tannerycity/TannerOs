import { SUPABASE_LLAVE, SUPABASE_URL } from '../v2/config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { esc, escudoDe } from '/tarjeta/pase.js';
import { colorDe } from '/tarjeta/tarjeta.js';
const URL_BASE = SUPABASE_URL;
// Cuando la abre el club (?de=club) va con su sesión, para no contarla como abierta por la familia.
const delClub = new URLSearchParams(location.search).get('de') === 'club';
export const supabase = createClient(URL_BASE, SUPABASE_LLAVE, { auth: { persistSession: delClub, autoRefreshToken: false, detectSessionInUrl: false } });
export { esc };
export const tf = document.getElementById('tf');
export { escudoDe };
export const pintaMarca = marca => { const s = document.documentElement.style; s.setProperty('--tf-1', colorDe(marca?.colors?.primary, '#184159')); };
export const ICONO = { ojo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v7M12 17.5v.5"/></svg>', bien: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>', mal: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>' };
export const estado = (tono, h, p) => `<section class="tf-estado ${tono}" role="status">${ICONO[tono] || ''}<h1>${esc(h)}</h1><p>${esc(p)}</p></section>`;
