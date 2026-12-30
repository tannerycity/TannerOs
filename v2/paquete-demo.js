/* PAQUETE EN LA DEMO (30/12/2026).
 *
 * Presidencia: "si le doy clic a un ejemplo de cómo se ve un paquete, así se
 * ve. Paquete semilla, así se ve. Para que vean las diferencias". En /demo/ se
 * elige el paquete; aquí se guarda (sólo esta pestaña) con el club demo al que
 * se entró. El menú de ESE club demo se arma con los módulos del paquete. Sólo
 * recorta: nunca da un módulo que el club no tenga. Un club real no se toca
 * (el slug guardado es el del club demo).
 */
const LLAVE = 'mcfc-paquete-demo';

export function guardaPaquete(paquete, slug) {
  try {
    if (!paquete || !slug) { sessionStorage.removeItem(LLAVE); return; }
    sessionStorage.setItem(LLAVE, JSON.stringify({ slug, code: paquete.code, name: paquete.name, modules: paquete.modules || [] }));
  } catch {}
}

export function paqueteDe(ctx) {
  try {
    const p = JSON.parse(sessionStorage.getItem(LLAVE) || 'null');
    const slug = String(ctx?.organization_slug || '');
    // Cualquier club demo (Halcones y su sucursal): el usuario demo puede estar en
    // varios. Un club real nunca se recorta.
    if (!p || !slug.startsWith('demo-') || !String(p.slug || '').startsWith('demo-') || !Array.isArray(p.modules)) return null;
    return p;
  } catch { return null; }
}

// Inicio, Mensajes y Staff no son módulos de paquete: siempre se quedan.
export function recortaAlPaquete(ctx, navigation) {
  const p = paqueteDe(ctx);
  if (!p || !Array.isArray(navigation)) return navigation;
  const deja = new Set([...p.modules, 'inicio']);
  return navigation.filter(r => deja.has(r.module_code));
}
