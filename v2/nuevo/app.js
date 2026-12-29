/* Llegó un niño nuevo (24/12/2026). Presidencia: "puede llegar un niño de la
   nada... botón bien fácil" y "no solo para Alexis, sino para cualquier profe".
   Una pantalla, cuatro tarjetas y un botón; o que lo llene su familia con el QR.
   Aquí sólo se apunta: quien lo apunta no ve Fichajes ni nada de dinero. */
import { bootstrapProtectedShell, rpc, $ } from '/v2/shell.js';
import { ligaPublica } from '/v2/club-publico.js';
import { fechaNacimiento } from '/v2/fecha-nacimiento.js';
import { edadEnAnios } from '/v2/categoria-edad.js';
import { nombreDelClub } from '/v2/club.js';
import { cuidaTelefonos, numeroDe } from '/v2/telefono.js';
import { leeNuevo, anotaNuevo } from '/v2/asistencia/tercer-tiempo.js?v=20261229p';
cuidaTelefonos();

const AVISO = '2026-08-19-v1'; // El mismo aviso de privacidad del registro público.
const boot = await bootstrapProtectedShell({ active: 'inicio', title: 'Llegó un niño nuevo', marca: ['asistencia', 'scouting', 'prospectos'] });
if (!boot) throw new Error('No access');
const { ctx } = boot;
const params = new URLSearchParams(location.search);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const celular = () => numeroDe($('nnCel'));
const nombre = () => $('nnNombre').value.trim().split(/\s+/)[0];
let es = params.get('portero') === '1' ? 'portero' : '', enviando = false;

// Desde el Tercer Tiempo: al terminar se regresa a su lista.
const sesion = /^[\w-]{1,64}$/.test(params.get('sesion') || '') ? params.get('sesion') : '';
$('nnCasa').href = sesion ? `/asistencia/?sesion=${sesion}&tercer=1` : ctx.role === 'Academia' ? '/mi-academia/' : '/';
if (sesion) {
  $('nnCasa').textContent = 'Volver a mi Tercer Tiempo';
  $('nnVuelve').href = $('nnCasa').href; $('nnVuelve').classList.remove('hidden');
  $('nnVuelve').addEventListener('click', () => { if (!leeNuevo(sesion)) anotaNuevo(sesion, 'familia'); });
}
$('nnAviso').href = ligaPublica('/aviso-de-privacidad/', ctx, {}, '');
{ const a = new Date().getFullYear() - 20; $('nnNacio').min = `${a}-01-01`; }
fechaNacimiento($('nnNacio'));

const faltan = () => [
  ['nnQuien', $('nnNombre').value.trim().length > 1 && $('nnApellidos').value.trim().length > 1, 'su nombre y apellidos', 'nnNombre'],
  ['nnEdadBox', !!$('nnNacio').value, 'cuándo nació', 'nnNacio'],
  ['nnQue', !!es, 'si es jugador o portero', 'nnQue'],
  ['nnFam', $('nnPapa').value.trim().length > 1 && !!celular() && $('nnOk').checked,
    $('nnPapa').value.trim().length < 2 ? 'quién viene con él' : !celular() ? 'un celular de 10 dígitos' : 'que su familia esté de acuerdo',
    $('nnPapa').value.trim().length < 2 ? 'nnPapa' : !celular() ? 'nnCel' : 'nnOk']
];
function pinta() {
  const f = faltan(), pend = f.filter(x => !x[1]), e = edadEnAnios($('nnNacio').value);
  f.forEach(([id, ok], i) => { $(id).classList.toggle('listo', ok); $('nnNivel').children[i].classList.toggle('lleno', f.filter(x => x[1]).length > i); });
  $('nnNivel').setAttribute('aria-valuenow', String(f.length - pend.length));
  $('nnEdad').textContent = e == null ? '' : e === 1 ? 'Tiene 1 año' : `Tiene ${e} años`;
  document.querySelectorAll('#nnOps [data-es]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.es === es)));
  $('nnFalta').textContent = pend.length ? `Falta ${pend.length === 1 ? pend[0][2] : `${pend[0][2]} y ${pend.length - 1} más`}` : '';
  $('nnGuarda').textContent = enviando ? 'Apuntando…' : nombre() ? `Apuntar a ${nombre()}` : 'Apuntarlo';
  $('nnGuarda').classList.toggle('prendido', !pend.length);
}
const error = t => { $('nnError').textContent = t || ''; $('nnError').classList.toggle('hidden', !t); };
$('nnForma').addEventListener('input', () => { error(); pinta(); });
$('nnForma').addEventListener('change', () => { error(); pinta(); });
$('nnOps').addEventListener('click', e => { const b = e.target.closest('[data-es]'); if (b) { es = b.dataset.es; error(); pinta(); } });

$('nnForma').addEventListener('submit', async ev => {
  ev.preventDefault(); if (enviando) return;
  const p = faltan().find(x => !x[1]);
  if (p) {
    error(`Falta ${p[2]}.`); $(p[0]).scrollIntoView({ block: 'center' });
    (p[3] === 'nnNacio' ? document.querySelector('#nnEdadBox select') : p[3] === 'nnQue' ? document.querySelector('#nnOps button') : $(p[3])).focus({ preventScroll: true });
    return;
  }
  enviando = true; $('nnGuarda').disabled = true; pinta(); error();
  try {
    const r = await rpc('v2_walk_in_prospect', { organization_id: ctx.organization_id, first_name: $('nnNombre').value.trim(), last_name: $('nnApellidos').value.trim(),
      birth_date: $('nnNacio').value, goalkeeper: es === 'portero', guardian_name: $('nnPapa').value.trim(), phone: celular(), data_consent: $('nnOk').checked, privacy_notice_version: AVISO });
    listo(r || {});
  } catch (e) {
    const t = String(e?.message || '');
    // Los datos se quedan escritos: con mala señal basta volver a tocar.
    error(/not authorized/i.test(t) ? 'Tu cuenta no puede apuntar niños. Pídeselo a Presidencia.' : /^(Falta|Revisa|Este club)/.test(t) ? t : 'No se pudo guardar. Revisa tu señal y vuelve a tocar; tus datos siguen aquí.');
  } finally { enviando = false; $('nnGuarda').disabled = false; pinta(); }
});

function listo(r) {
  if (sesion) anotaNuevo(sesion, 'si');
  const n = nombre();
  $('nnListoT').textContent = r.already ? `${n} ya estaba apuntado` : `¡${n} ya está apuntado!`;
  $('nnListoP').textContent = r.already ? 'El club ya tenía sus datos. No lo repetimos.' : `${r.category ? `Por su edad le toca ${r.category}. ` : ''}Presidencia y Dirección ya tienen sus datos.`;
  $('nnConfeti').innerHTML = r.already || matchMedia('(prefers-reduced-motion:reduce)').matches ? '' : Array.from({ length: 24 }, (_, i) => `<i style="left:${(i * 41) % 100}%;animation-delay:${(i % 8) * .09}s;--g:${(i * 77) % 720}deg"></i>`).join('');
  $('nnRegistro').classList.add('hidden'); $('nnListo').classList.remove('hidden'); scrollTo(0, 0); $('nnListoT').focus({ preventScroll: true });
}
$('nnOtro').addEventListener('click', () => {
  $('nnForma').reset(); $('nnNacio').value = ''; es = params.get('portero') === '1' ? 'portero' : ''; error(); pinta();
  $('nnListo').classList.add('hidden'); $('nnRegistro').classList.remove('hidden'); scrollTo(0, 0); $('nnNombre').focus({ preventScroll: true });
});

/* Que lo llene su familia: el mismo formulario público, con QR y por WhatsApp. */
const liga = ligaPublica('/registro/jugadores/', ctx);
$('nnWa').href = `https://wa.me/?text=${encodeURIComponent(`Hola, para registrar a tu hijo o hija en ${nombreDelClub(ctx)} llena esto, son dos minutos: ${liga}`)}`;
let conQr = false;
async function pintaQr() {
  if (conQr) return;
  const { default: qrcode } = await import('/vendor/qrcode.mjs');
  const qr = qrcode(0, 'M'); qr.addData(liga); qr.make();
  const c = $('nnQr'), n = qr.getModuleCount(), paso = 8, orilla = 4, lado = (n + orilla * 2) * paso, g = c.getContext('2d');
  c.width = c.height = lado; g.fillStyle = '#fff'; g.fillRect(0, 0, lado, lado); g.fillStyle = '#07191e';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + orilla) * paso, (y + orilla) * paso, paso, paso);
  conQr = true;
}
$('nnModo').addEventListener('click', e => {
  const b = e.target.closest('[data-modo]'); if (!b) return;
  const familia = b.dataset.modo === 'familia';
  document.querySelectorAll('#nnModo button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  $('nnForma').classList.toggle('hidden', familia); $('nnFamilia').classList.toggle('hidden', !familia);
  if (familia) pintaQr().catch(() => $('nnQr').classList.add('hidden'));
});
pinta();
document.body.dataset.listo = '1';
