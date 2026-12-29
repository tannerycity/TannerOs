/* La marca en las páginas públicas (29/12/2026, paso 2 de separar Mi Club FC).

   Las páginas que se abren sin sesión (registro, tienda, visoría, encuesta,
   aviso de privacidad, Centro del club, portal de familias antes de entrar)
   traducían sólo la palabra "Tanner". El nombre "Tannery City", el escudo, la
   firma, el #WeAreTanners y las redes de Tannery se seguían viendo en la liga
   de otro club (?club=demo-halcones) y en la instalación de Mi Club FC.

   aplicaMarcaPublica(ctx) recibe lo que da v2_public_context y, si el club no
   es Tannery:
     - instala el vocabulario del club (nombre y palabra para "jugador"),
     - cambia escudo y firma de Tannery por el nombre del club,
     - quita las redes y el hashtag de Tannery,
   y lo sigue haciendo con lo que la página pinte después. Con Tannery no hace
   nada: su sitio se ve igual. */
import { instalaDelClub } from './vocabulario.js';
import { esTannery, esInstalacionPlataforma, PLATAFORMA } from './plataforma.js';
import { SUPABASE_LLAVE, SUPABASE_URL } from './config-supabase.js';
import { clubDeLaLiga, llaveDeLiga } from './club-publico.js';

const ESCUDO = /\/brand\/(crest-[a-z]+|wordmark-[a-z0-9-]+)\.(png|webp|svg)/;
const HASHTAG = /^#\s*we\s*are\s*tanners$/i;
const SIN_NOMBRE = /\s*\(demo\)\s*$/i;

export function nombrePublico(ctx) {
  return String(ctx?.brand || ctx?.organizationName || '').replace(SIN_NOMBRE, '').trim();
}

// ¿Esta liga es de otro club (o de la plataforma sin club)?
export function esOtroClub(ctx) {
  const nombre = String(ctx?.brand || ctx?.organizationName || '').trim();
  return !!nombre && !esTannery({ brand: nombre });
}

function limpia(root, nombre) {
  if (!root?.querySelectorAll) return;
  for (const img of root.querySelectorAll('img')) {
    if (img.dataset.marcaPublica || !ESCUDO.test(img.getAttribute('src') || '')) continue;
    img.dataset.marcaPublica = '1';
    // La firma (wordmark) se vuelve el nombre del club; el escudo se va.
    if (/wordmark/.test(img.getAttribute('src'))) {
      const p = document.createElement('span');
      p.className = 'marca-publica-nombre';
      p.textContent = nombre;
      img.replaceWith(p);
    } else img.remove();
  }
  // Redes y lemas de Tannery ("Curtimos campeones del mundo · #WeAreTanners").
  root.querySelectorAll('.tc-social, [data-redes-tannery], .vi-lema, .st-lema, .st-pie-lema, .pg-lema, .en-hash').forEach(el => el.remove());
  for (const el of root.querySelectorAll('p, span, small, div, strong, b')) {
    if (el.children.length === 0 && HASHTAG.test(el.textContent.trim())) el.remove();
  }
}

let observando = false;
export function aplicaMarcaPublica(ctx, win = globalThis.window) {
  // En la instalación de Mi Club FC, una liga sin club se ve como la plataforma.
  if (!nombrePublico(ctx) && esInstalacionPlataforma()) ctx = { ...ctx, brand: PLATAFORMA.nombre };
  if (!win?.document || !esOtroClub(ctx)) return false;
  const nombre = nombrePublico(ctx) || PLATAFORMA.nombre;
  instalaDelClub({ brand: nombre, playerNoun: ctx?.playerNoun }, win);
  const doc = win.document;
  limpia(doc, nombre);
  doc.documentElement.dataset.marcaPublica = '1';
  if (!observando) {
    observando = true;
    new win.MutationObserver(cambios => {
      for (const c of cambios) c.addedNodes.forEach(n => { if (n.nodeType === 1) limpia(n.parentElement || n, nombre); });
    }).observe(doc.body || doc.documentElement, { childList: true, subtree: true });
  }
  return true;
}

// Para las páginas que no piden el contexto del club por su cuenta (visoría,
// encuesta, aviso de privacidad): lo pide y aplica la marca.
export async function marcaDeLaLiga(win = globalThis.window) {
  const club_key = llaveDeLiga();
  let ctx = {};
  if (club_key) {
    try {
      // El mismo cliente que usan las páginas (una sola copia, /vendor/).
      const { createClient } = await import('/v2/supabase-client.js');
      const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      const { data, error } = await supabase.rpc('v2_public_context', { club_key });
      if (!error) ctx = data || {};
    } catch { /* sin red: la página sigue como está */ }
  }
  return aplicaMarcaPublica(ctx, win) ? ctx : null;
}

/* En la instalación de Mi Club FC no hay club por omisión. Una página pública
   abierta sin ?club= no sabe de quién es: antes mostraba el contenido de
   respaldo (el de Tannery). Ahora dice qué hacer. La portada, el portal de
   familias (entra con su cuenta), la demo y los precios no lo necesitan. */
const SIN_CLUB_OK = /^\/(|familias\/.*|demo\/.*|precios\/.*|v2\/.*)$/;
export function avisoSinClub(win = globalThis.window) {
  const doc = win?.document;
  if (!doc?.body || !esInstalacionPlataforma() || clubDeLaLiga(win.location.search)) return false;
  if (SIN_CLUB_OK.test(win.location.pathname)) return false;
  doc.title = `${PLATAFORMA.nombre} · Falta el club`;
  // Se esconde lo demás (no se borra: el código de la página sigue sin tropezar).
  const estilo = doc.createElement('style');
  estilo.textContent = 'body > :not(.marca-publica-sin-club){display:none !important}';
  doc.head.append(estilo);
  doc.body.insertAdjacentHTML('beforeend', `<main class="marca-publica-sin-club" style="min-height:100vh;display:grid;place-content:center;gap:12px;padding:32px;text-align:center;font-family:Inter,system-ui,sans-serif">
    <h1 style="margin:0;font-size:1.5rem">Esta liga no dice de qué club es</h1>
    <p style="margin:0;max-width:34ch;color:#5f7276">Abre el link que te mandó tu club, completo. Si no lo tienes, pídeselo por WhatsApp.</p>
    <p style="margin:8px 0 0"><a href="/">Ir a ${PLATAFORMA.nombre}</a></p></main>`);
  return true;
}
avisoSinClub();
