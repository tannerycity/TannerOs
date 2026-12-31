/* Las puertas de la entrada (13/10/2026). Vive aparte y sólo importa
   entrada-sesion.js, que no depende de nada: si la librería de Supabase tarda o no carga, las puertas igual funcionan. */
import { puertasConSesion, quienEs, sesionGuardada } from '/v2/entrada-sesion.js';
const q = sel => document.querySelector(sel);
// El lugar de Tano, listo antes de que toquen «Soy del staff». Si no carga, no pasa nada.
const lugar = typeof document === 'undefined' ? null : import('/v2/tano-lugar.js').catch(() => null);

/* Las puertas (13/10/2026): la entrada es un menú de cuatro puertas; el login
   de staff sube al tocar "Staff". Se abre directo cuando la liga lo pide
   (#staff, invitación ?alta=1, recuperar contraseña) o cuando la app ya
   escribió algo en la tarjeta (un error al entrar, el formulario de nueva
   contraseña). El "atrás" del teléfono regresa a las puertas. */
export function abreStaffDeEntrada(loc = location) {
  const p = new URLSearchParams(loc.search);
  return loc.hash === '#staff' || loc.hash === '#recuperar' || p.get('alta') === '1' || p.has('staff') || /type=recovery|access_token|error_description/.test(loc.hash);
}
export function instalaPuertas() {
  const vista = q('#authView');
  if (!vista) return;
  const pon = (ver, empuja) => {
    vista.classList.toggle('ver-staff', ver);
    // Tano acompaña el login. Es un extra: si no carga, todo sigue igual.
    if (ver) lugar?.then(m => m?.apartaLugar(q('.auth-card')));
    if (ver) import('/v2/tano-login.js').then(m => m.montaTano()).catch(() => {});
    if (empuja && ver && location.hash !== '#staff') history.pushState(null, '', `${location.pathname}${location.search}#staff`);
    // Sólo si nadie está escribiendo ya: si el foco ya está en un campo (p. ej. la
    // contraseña), no se lo robamos; si no, lo tecleado caería en el usuario.
    if (ver) setTimeout(() => { if (!document.activeElement?.matches?.('input, textarea, select')) q('#email')?.focus({ preventScroll: true }); }, 60);
  };
  if (abreStaffDeEntrada()) pon(true, false);
  q('#abreStaff')?.addEventListener('click', () => pon(true, true));
  vista.addEventListener('click', e => {
    if (!e.target.closest('#cierraStaff')) return;
    if (location.hash === '#staff') history.back(); else pon(false, false);
  });
  addEventListener('popstate', () => pon(location.hash === '#staff', false));
  // Si la app escribe en la tarjeta (mensaje, recuperar contraseña), se enseña.
  const tarjeta = q('.auth-card');
  if (tarjeta) new MutationObserver(() => {
    const habla = q('#recoveryForm') || (q('#authMessage') && !q('#authMessage').classList.contains('hidden'));
    if (habla && !vista.classList.contains('ver-staff')) pon(true, false);
  }).observe(tarjeta, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
}


if (typeof document !== 'undefined') {
  instalaPuertas();
  const guardada = sesionGuardada();
  if (guardada) puertasConSesion(quienEs(guardada));
}
