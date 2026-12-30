/* Panel de ventas de Mi Club FC (30/12/2026). Presidencia: "que sea un panel
   completamente administrativo de venta... no quiero que me esté metiendo y
   que diga: te metes y es mi club. Es un dashboard".

   /panel/ usa el mismo Portal (v2/admin/clubes/app.js) sin el marco de un
   club: sin menú, sin sucursal, sin "vestidor". Este archivo sólo resuelve la
   sesión: si no hay, pide correo y contraseña aquí mismo. Qué puede ver lo
   sigue decidiendo el servidor (v2_am_i_platform_admin). */
import { supabase } from '/v2/shell.js';
import { PLANTILLA } from '/v2/jugadores/importar/leer.js';

const $ = id => document.getElementById(id);

export async function entraAlPanel() {
  const plantilla = $('pnPlantilla');
  if (plantilla) plantilla.href = URL.createObjectURL(new Blob(['\ufeff' + PLANTILLA], { type: 'text/csv;charset=utf-8' }));
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    $('pnEntrar').classList.remove('hidden');
    await new Promise(listo => {
      $('pnForm').addEventListener('submit', async e => {
        e.preventDefault();
        const boton = e.submitter; if (boton) boton.disabled = true;
        $('pnMsg').classList.add('hidden');
        const { error } = await supabase.auth.signInWithPassword({ email: $('pnCorreo').value.trim(), password: $('pnClave').value });
        if (boton) boton.disabled = false;
        if (error) { $('pnMsg').textContent = 'Correo o contraseña incorrectos.'; $('pnMsg').dataset.type = 'error'; $('pnMsg').classList.remove('hidden'); return; }
        $('pnEntrar').classList.add('hidden'); listo();
      });
    });
  }
  $('pnSalir').classList.remove('hidden');
  $('pnSalir').addEventListener('click', async () => { await supabase.auth.signOut(); location.href = '/panel/'; });
  return { panel: true };
}
