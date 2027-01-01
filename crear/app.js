/* Crea tu club (31/12/2026). Presidencia: "regístrate y utiliza Mi Club FC...
   que se inscribieran y que pagaran y ya nomás yo me metiera y dijera, mira,
   una solicitud, sí, aceptar".

   1. Tu club: nombre, ciudad, link (se revisa que esté libre) y color.
   2. Tú: nombre, WhatsApp, correo y contraseña. Se crea la cuenta; el club
      viaja guardado en la cuenta mientras confirma su correo.
   3. Al confirmar (o si ya tenía cuenta y entra), el servidor crea el club en
      Semilla y lo deja como dueño (v2_self_create_club, h217).

   Sólo en Mi Club FC: en Tannery el registro está cerrado en la base y aquí
   se manda a la portada. */
import { SUPABASE_URL, SUPABASE_LLAVE } from '/v2/config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { esDominioPlataforma } from '/v2/plataforma.js';
import { slugDe, limpiaSlug, faltaClub, faltaDueno, clubPendiente, errorBonito } from '/crear/logica.js';

const $ = id => document.getElementById(id);
const WA = '524772464659';
const COLORES = [['#0b3d2e', 'Verde'], ['#0a2a66', 'Azul'], ['#7a0f1c', 'Guinda'], ['#111111', 'Negro'], ['#c2410c', 'Naranja'], ['#5b21b6', 'Morado']];

if (!esDominioPlataforma()) location.replace('/');
const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

const estado = { color: COLORES[0][0], slugTocado: false, libre: null, yaTengo: false, club: null };

function muestra(id) {
  ['paso1', 'paso2', 'pasoCorreo', 'pasoCreando', 'paso3'].forEach(s => $(s).classList.toggle('hidden', s !== id));
  const n = { paso1: 1, paso2: 2, pasoCorreo: 2, pasoCreando: 3, paso3: 3 }[id];
  document.querySelectorAll('#pasos li').forEach(li => {
    const p = Number(li.dataset.paso);
    li.dataset.estado = p < n ? 'hecho' : p === n ? 'actual' : '';
    if (p === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0 });
}

/* ===== Paso 1: el club ===== */
$('colores').innerHTML = COLORES.map(([c, n], i) =>
  `<button type="button" class="cc-color" data-color="${c}" style="--c:${c}" aria-label="${n}" aria-pressed="${i === 0}"></button>`).join('');
$('colores').addEventListener('click', e => {
  const b = e.target.closest('[data-color]'); if (!b) return;
  estado.color = b.dataset.color;
  document.querySelectorAll('.cc-color').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
});

let reloj = null, pregunta = 0;
function revisaSlug() {
  const slug = $('clubSlug').value; estado.libre = null;
  clearTimeout(reloj);
  if (!slug) { $('slugEstado').textContent = ''; $('slugEstado').dataset.tono = ''; return; }
  $('slugEstado').textContent = 'Revisando…'; $('slugEstado').dataset.tono = '';
  reloj = setTimeout(async () => {
    const mia = ++pregunta;
    const { data, error } = await supabase.rpc('v2_club_slug_available', { slug });
    if (mia !== pregunta) return;
    if (error) { $('slugEstado').textContent = ''; return; }
    estado.libre = Boolean(data?.available);
    $('slugEstado').dataset.tono = estado.libre ? 'ok' : 'mal';
    $('slugEstado').textContent = estado.libre ? `✓ miclubfc.mx/${slug} está libre` : (data?.reason || 'Ese link no se puede usar');
  }, 350);
}
$('clubNombre').addEventListener('input', () => { if (!estado.slugTocado) { $('clubSlug').value = slugDe($('clubNombre').value); revisaSlug(); } });
$('clubSlug').addEventListener('input', () => {
  estado.slugTocado = true;
  const limpio = limpiaSlug($('clubSlug').value);
  if (limpio !== $('clubSlug').value) $('clubSlug').value = limpio;
  revisaSlug();
});

$('formClub').addEventListener('submit', e => {
  e.preventDefault();
  const falta = faltaClub({ nombre: $('clubNombre').value, slug: $('clubSlug').value, libre: estado.libre });
  $('errorClub').textContent = falta;
  if (falta) return;
  muestra('paso2'); $(estado.yaTengo ? 'duenoCorreo' : 'duenoNombre').focus();
});

/* ===== Paso 2: el dueño ===== */
function modoYaTengo(si) {
  estado.yaTengo = si;
  $('soloNuevos').classList.toggle('hidden', si);
  $('paso2Titulo').textContent = si ? 'Entra con tu cuenta.' : 'Ahora tú.';
  $('paso2Sub').textContent = si ? 'Usa el correo y la contraseña con los que ya entras a Mi Club FC.' : 'Serás el dueño del club: entras con este correo y contraseña.';
  $('duenoClave').autocomplete = si ? 'current-password' : 'new-password';
  $('botonCrear').textContent = si ? 'Entrar y crear mi club' : 'Crear mi club';
  $('yaTengo').textContent = si ? 'Soy nuevo, crear mi cuenta' : 'Ya tengo cuenta';
  $('errorDueno').textContent = '';
}
$('yaTengo').addEventListener('click', () => modoYaTengo(!estado.yaTengo));
$('atras1').addEventListener('click', () => muestra('paso1'));

function datosDelClub() {
  return clubPendiente({ nombre: $('clubNombre').value, slug: $('clubSlug').value, ciudad: $('clubCiudad').value, color: estado.color,
    duenoNombre: $('duenoNombre').value, whatsapp: $('duenoWhats').value });
}

$('formDueno').addEventListener('submit', async e => {
  e.preventDefault();
  const d = { nombre: $('duenoNombre').value, whatsapp: $('duenoWhats').value, correo: $('duenoCorreo').value.trim(), contrasena: $('duenoClave').value };
  const falta = faltaDueno(d, estado.yaTengo);
  $('errorDueno').textContent = falta;
  if (falta) return;
  const boton = $('botonCrear'); boton.disabled = true; const antes = boton.textContent; boton.textContent = 'Un momento…';
  try {
    const club = datosDelClub();
    if (estado.yaTengo) {
      const { error } = await supabase.auth.signInWithPassword({ email: d.correo, password: d.contrasena });
      if (error) throw error;
      await creaClub(club);
      return;
    }
    const { data, error } = await supabase.auth.signUp({ email: d.correo, password: d.contrasena,
      options: { data: { full_name: club.owner.name, phone: club.owner.phone, pendingClub: club }, emailRedirectTo: `${location.origin}/crear/?listo=1` } });
    if (error) throw error;
    // Correo que ya existía: Supabase no lo dice para no revelar cuentas.
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      modoYaTengo(true); $('errorDueno').textContent = 'Ese correo ya tiene cuenta. Escribe tu contraseña y entra.'; return;
    }
    if (data?.session) { await creaClub(club); return; }
    $('correoMandado').textContent = d.correo; muestra('pasoCorreo');
  } catch (err) {
    $('errorDueno').textContent = errorBonito(err?.message);
  } finally { boton.disabled = false; boton.textContent = antes; }
});

$('reenviar').addEventListener('click', async () => {
  const email = $('correoMandado').textContent;
  const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${location.origin}/crear/?listo=1` } });
  $('reenviarEstado').textContent = error ? errorBonito(error.message) : 'Listo, te lo mandamos otra vez.';
});

/* ===== Paso 3: crear el club ===== */
async function creaClub(club) {
  muestra('pasoCreando'); $('errorCreando').textContent = ''; $('ayudaCreando').classList.add('hidden');
  const { data, error } = await supabase.rpc('v2_self_create_club', { club });
  if (error) {
    $('errorCreando').textContent = errorBonito(error.message);
    const ayuda = $('ayudaCreando');
    ayuda.href = `https://wa.me/${WA}?text=${encodeURIComponent(`Hola, quise crear mi club ${club.name} en Mi Club FC y me salió: ${error.message}`)}`;
    ayuda.classList.remove('hidden');
    return null;
  }
  // Ya no hace falta guardarlo en la cuenta.
  try { await supabase.auth.updateUser({ data: { pendingClub: null } }); } catch { /* no estorba */ }
  estado.club = data;
  $('listoNombre').textContent = data?.name || club.name;
  $('listoLink').textContent = `miclubfc.mx/${data?.slug || club.slug}`;
  muestra('paso3');
  return data;
}
// Directo a Primeros pasos: los retos tipo videojuego (v2/admin/juego.js).
$('entrar').addEventListener('click', () => { location.href = '/admin/onboarding/'; });

/* ===== Regresa del correo de confirmación (o ya tenía sesión) ===== */
async function alCargar() {
  const { data: { session } } = await supabase.auth.getSession();
  const pendiente = session?.user?.user_metadata?.pendingClub;
  if (session && pendiente?.slug) {
    // Si ya lo había creado (abrió el enlace dos veces), directo a su club.
    const { data: ctx } = await supabase.rpc('v2_my_context');
    if (Array.isArray(ctx) && ctx.some(c => c.organization_slug === pendiente.slug)) {
      try { await supabase.auth.updateUser({ data: { pendingClub: null } }); } catch { /* no estorba */ }
      location.replace('/'); return;
    }
    await creaClub(pendiente); return;
  }
  if (new URLSearchParams(location.search).get('listo') === '1' && !session) {
    $('errorClub').textContent = 'Tu correo quedó confirmado. Entra con tu cuenta para terminar.';
  }
  $('clubNombre').focus();
}
alCargar();
