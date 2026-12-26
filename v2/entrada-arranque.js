/* Qué carga Home y cuándo (26/12/2026).

   Mich: "el home tarda en abrir... quiero mejorar la experiencia del papá".
   Home le bajaba a cada papá TODO el vestidor del staff (v2/app.js, sus ~25
   módulos, Supabase y 7 hojas de estilo) antes de enseñarle dos botones.
   Ahora Home pinta sólo sus puertas y el vestidor llega cuando hace falta:
     · de inmediato: sesión de staff guardada, o una liga que pide el login
       (#staff, ?alta=1, recuperar contraseña, la demo);
     · en cuanto terminó de cargar Home: sesión de familia (cerrar sesión, el
       entrenamiento de sus hijos, si también es staff);
     · al tocar "Soy del staff": sin sesión.
   Los estilos del vestidor van en index.html como <link data-href>: así
   conservan su lugar en la cascada y sw.js los guarda para cuando no hay señal. */
import { PASE_DEMO, quienEs, sesionGuardada } from '/v2/entrada-sesion.js';
import { abreStaffDeEntrada } from '/v2/entrada-puertas.js';

const q = s => document.querySelector(s);

/* 'ya' | 'luego' | 'al-tocar' */
export function cuandoCargaElVestidor({ loc = location, sesion = sesionGuardada(), store = globalThis.sessionStorage } = {}) {
  const p = new URLSearchParams(loc.search);
  let demo = false;
  try { demo = store?.getItem(PASE_DEMO) === '1'; } catch { /* sin almacenamiento */ }
  if (demo || p.get('recovery') === '1' || abreStaffDeEntrada(loc)) return 'ya';
  if (!sesion) return 'al-tocar';
  return quienEs(sesion).tipo === 'familia' ? 'luego' : 'ya';
}

function estilosDelVestidor() {
  return Promise.all([...document.querySelectorAll('link[data-href]')].map(l => new Promise(listo => {
    l.onload = l.onerror = listo;
    l.href = l.dataset.href;
    l.removeAttribute('data-href');
  })));
}

let vestidor = null;
// La app marca tosAuthWired al conectar el login (wireAuth). No se espera a que
// termine de arrancar: en el iPhone leer la sesión puede tardar 6 s.
const escucha = () => document.documentElement.dataset.tosAuthWired === '1';
async function hastaQueEscuche() {
  let error = null;
  cargaVestidor().catch(x => { error = x; });
  while (!escucha()) {
    if (error) throw error;
    await new Promise(r => setTimeout(r, 50));
  }
}
export function cargaVestidor() {
  // Si la señal falla, el siguiente toque lo vuelve a intentar.
  vestidor ||= Promise.all([import('/v2/app.js'), estilosDelVestidor()])
    .catch(error => { vestidor = null; throw error; });
  return vestidor;
}
const pideVestidor = () => cargaVestidor().catch(error => console.warn('vestidor', error));

/* Hay navegadores que recuerdan un módulo que falló y ya no lo vuelven a pedir
   en esa página. Si ya hay señal y aun así no entra, sólo sirve recargar: se
   abre directo el login y se conserva el usuario (nunca la contraseña). */
const USUARIO = 'tc-entrada-usuario';
async function recargaSiHaySenal() {
  try { if (!(await fetch(`/manifest.webmanifest?senal=${Date.now()}`, { cache: 'no-store' })).ok) return false; } catch { return false; }
  try { sessionStorage.setItem(USUARIO, q('#email')?.value || ''); } catch { /* sin almacenamiento */ }
  if (q('.tc-entrada.ver-staff')) history.replaceState(null, '', `${location.pathname}${location.search}#staff`);
  location.reload();
  return true;
}
function regresaUsuario() {
  try {
    const u = sessionStorage.getItem(USUARIO); sessionStorage.removeItem(USUARIO);
    if (u && q('#email')) q('#email').value = u;
  } catch { /* sin almacenamiento */ }
}

function avisa(texto) {
  const caja = q('#authMessage');
  if (caja) { caja.textContent = texto; caja.dataset.type = 'error'; caja.classList.toggle('hidden', !texto); }
}

/* Con sesión de familia el siguiente toque casi siempre es "Ver a mi Tanner":
   mientras lee Home, el portal se va bajando. Todo lleva huella, así que al
   entrar sale de la caché. Con ahorro de datos no se adelanta nada. */
async function adelantaPortal() {
  if (navigator.connection?.saveData) return;
  try {
    const html = await (await fetch('/familias/')).text();
    const archivos = new Set([...html.matchAll(/(?:href|src)="(\/[^"?]+\.(?:css|m?js)\?v=[0-9a-f]{12})"/g)].map(m => m[1]));
    await Promise.all([...archivos].map(u => fetch(u, { priority: 'low' }).then(r => r.blob())));
  } catch { /* sólo era un adelanto */ }
}

function arranca() {
  if (!q('#authView')) return;
  const puerta = q('#abreStaff'), forma = q('#authForm');
  // El dedo apenas toca y ya se está bajando; el clic cubre teclado y lector.
  for (const tipo of ['pointerdown', 'click', 'focus']) puerta?.addEventListener(tipo, pideVestidor);

  // "Entrar al vestidor" con la sesión abierta: si la app no llegó, no se queda mudo.
  puerta?.addEventListener('click', () => { if (puerta.dataset.conSesion === '1') cargaVestidor().catch(recargaSiHaySenal); });
  regresaUsuario();

  // Quien es más rápido que su señal: su toque se guarda y se repite cuando
  // la app ya escucha. Sin esto, el formulario recargaría la página con la
  // contraseña en la dirección.
  forma?.addEventListener('submit', async e => {
    if (escucha()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const boton = q('#authSubmit');
    if (boton.disabled) return;
    const texto = boton.textContent;
    boton.disabled = true; boton.textContent = 'Entrando…'; avisa('');
    let error = null;
    try { await hastaQueEscuche(); } catch (x) { error = x; }
    if (error && await recargaSiHaySenal()) return;
    boton.disabled = false; boton.textContent = texto;
    if (error) avisa('No pudimos conectar con TannerOS. Revisa tu señal e intenta de nuevo.');
    else forma.requestSubmit();
  }, true);
  q('#signUpTab')?.addEventListener('click', () => { if (!escucha()) hastaQueEscuche().then(() => q('#signUpTab')?.click()).catch(() => {}); }, true);

  // Lo que puede esperar a que Home ya se vea.
  const despues = f => (document.readyState === 'complete' ? setTimeout(f, 0) : addEventListener('load', () => setTimeout(f, 0), { once: true }));
  const cuando = cuandoCargaElVestidor();
  if (cuando === 'ya') pideVestidor();
  else if (cuando === 'luego') despues(() => pideVestidor().then(adelantaPortal));
  // El guardado para la siguiente visita. Antes lo registraba v2/app.js.
  despues(() => { try { navigator.serviceWorker?.register('/sw.js')?.catch?.(() => {}); } catch { /* sin soporte */ } });
}
if (typeof document !== 'undefined') arranca();
