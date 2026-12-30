/* ANALÍTICA DE USO DE TANNEROS (29/10/2026).
 *
 * Presidencia: "comprender el uso de la plataforma: usuarios activos, módulos
 * más y menos usados, frecuencia, tendencias, errores y rendimiento". Integra
 * y corrige los borradores #357/#358 (docs/medicion/).
 *
 * Dos capas:
 *   1. GA4 de TannerOS (G-KJN3NJS2YJ), SÓLO con "Aceptar" de la persona de
 *      staff. Nunca para el rol Tanner ni para familias. Sin Meta aquí: en las
 *      áreas privadas hay datos de menores.
 *   2. Conteo propio y agregado (v2_usage_ping, h55): módulo abierto por día,
 *      sin datos de la pantalla. Lo ve sólo Presidencia, en números.
 *
 * Qué viaja a Google, y nada más:
 *   - El módulo, de un catálogo cerrado (MODULOS): jamás la URL real, su ?query
 *     ni su #hash (pueden traer ids de jugadores, folios o tokens).
 *   - La función usada, de otro catálogo cerrado (FUNCIONES).
 *   - Errores y tiempos de carga como números o tipos fijos, sin mensajes.
 * Nunca: nombres, correos, teléfonos, ids de usuario, club, jugador, rol, salud,
 * firmas, expedientes ni montos.
 */
export const ID_USO = 'G-KJN3NJS2YJ';
/* La capa de GA4 del staff queda APAGADA hasta que el aviso de privacidad
 * publique la sección del uso por el personal aprobada por el abogado
 * (docs/medicion/PRIVACIDAD.md). El conteo propio (h55) sigue: no sale del club.
 * Para encenderla: true, con el aviso nuevo ya publicado. */
export const GA4_STAFF_HABILITADO = false;
/* Versión del catálogo de eventos y parámetros (docs/medicion/EVENTOS.md). */
export const CATALOGO = 'v2';
export const HOST_OFICIAL = 'app.tannerycity.com';
const CLAVE = 'tos_uso_analitica_v1';

// Los módulos del menú (navItems de v2/shell.js). Nada fuera de esta lista sale.
export const MODULOS = Object.freeze(['inicio', 'mensajes', 'club', 'direccion', 'taquilla', 'dinero', 'contabilidad', 'finanzas', 'jugadores',
  'asistencia', 'becas', 'partidos', 'calendario', 'centro_tanner', 'academias', 'formacion', 'prospectos', 'candidatos', 'staff',
  'cumpleanos', 'encuestas', 'scouting', 'visorias', 'cursosVerano', 'tienda', 'catalogo', 'preventas', 'utileria', 'estacionamiento',
  'marketing', 'crecer', 'planificacion', 'beneficios', 'patrocinadores', 'metricas', 'ideas', 'usuarios', 'invitaciones', 'admin', 'cambios', 'qa', 'convocatoria', 'live']);
// Lo que se cuenta como "función usada". Sólo nombres fijos, sin datos.
export const FUNCIONES = Object.freeze(['cobro_registrado', 'asistencia_guardada', 'evaluacion_guardada', 'pedido_enviado_proveedor',
  'pedido_entregado', 'llegada_visoria', 'identidad_verificada', 'aviso_publicado', 'mensaje_enviado', 'busqueda', 'exportar']);
// Staff que se mide. Fuera: Tanner (cuenta del jugador) y cualquier familia.
const ROLES_STAFF = new Set(['Presidencia', 'Dirección deportiva', 'Operaciones', 'Formadores', 'Academia', 'Contabilidad', 'Taquilla', 'Marketing', 'Scouting']);

export const rolMedible = (role, isOwner = false) => isOwner || ROLES_STAFF.has(role);
export const moduloValido = m => MODULOS.includes(m) ? m : null;
export const funcionValida = f => FUNCIONES.includes(f) ? f : null;
export const hostMedible = h => h === HOST_OFICIAL;
/* Lo que GA4 ve como "página": una ruta sintética por módulo. */
export const paginaDe = modulo => `https://${HOST_OFICIAL}/m/${modulo}`;
/* Tiempo de carga en pasos de 100 ms (no hace falta más precisión). */
export const redondeaMs = ms => Math.max(0, Math.min(60000, Math.round(Number(ms || 0) / 100) * 100));

/* Lo único que se manda a GA4: cada evento con sus parámetros permitidos. */
export const PARAMETROS = Object.freeze({
  page_view: ['page_location', 'page_title', 'page_referrer'],
  tanner_module_opened: ['module_name', 'catalog_version'],
  tanner_navigation: ['from_module', 'to_module', 'catalog_version'],
  tanner_feature_used: ['module_name', 'feature', 'catalog_version'],
  tanner_page_performance: ['module_name', 'load_ms', 'catalog_version'],
  tanner_error_observed: ['module_name', 'error_type', 'severity', 'catalog_version']
});
/* Tipo de error y su gravedad: fijos, nunca el mensaje. */
export const ERRORES = Object.freeze({ js: 'alta', promesa: 'media', red: 'media' });
export function limpiaEvento(nombre, params = {}) {
  const permitidos = PARAMETROS[nombre]; if (!permitidos) return null;
  const out = {};
  for (const k of permitidos) if (params[k] !== undefined && params[k] !== null && params[k] !== '') out[k] = params[k];
  for (const k of ['module_name', 'from_module', 'to_module']) if (k in out && !moduloValido(out[k])) return null;
  if ('feature' in out && !funcionValida(out.feature)) return null;
  if ('error_type' in out && !(out.error_type in ERRORES)) return null;
  if ('severity' in out && !['alta', 'media', 'baja'].includes(out.severity)) return null;
  if ('catalog_version' in out && out.catalog_version !== CATALOGO) return null;
  if ('load_ms' in out) out.load_ms = redondeaMs(out.load_ms);
  if ('page_location' in out && !out.page_location.startsWith(`https://${HOST_OFICIAL}/m/`)) return null;
  return out;
}

/* ---- En el navegador ---- */
let cargado = false, modulo = null, rpcPing = null, pidioPermiso = false;
const lee = () => { try { return localStorage.getItem(CLAVE); } catch { return null; } };
const guarda = v => { try { localStorage.setItem(CLAVE, v); } catch { /* se vuelve a preguntar */ } };
/* Sólo las pruebas lo encienden sin el aviso nuevo (window.__tosUsoGA4Prueba). */
const ga4Activo = () => GA4_STAFF_HABILITADO || (typeof window !== 'undefined' && window.__tosUsoGA4Prueba === true);
const host = () => (typeof window !== 'undefined' && window.__tosMedicionHost) || (typeof location !== 'undefined' ? location.hostname : '');

function manda(nombre, params) {
  if (!cargado || typeof window.gtag !== 'function') return;
  const p = limpiaEvento(nombre, nombre.startsWith('tanner_') ? { ...params, catalog_version: CATALOGO } : params); if (!p) return;
  try { window.gtag('event', nombre, p); } catch { /* la medición no detiene a nadie */ }
}

/* Al retirar el permiso: fuera las cookies de Google de este dominio. */
export function borraCookiesGoogle() {
  if (typeof document === 'undefined') return;
  for (const c of document.cookie.split(';')) {
    const k = c.split('=')[0].trim();
    if (/^_ga($|_)|^_gid$|^_gat/.test(k)) for (const d of ['', `; domain=${HOST_OFICIAL}`, '; domain=.tannerycity.com'])
      document.cookie = `${k}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d}`;
  }
}

function carga() {
  if (cargado || lee() !== 'si' || !modulo) return;
  // Si otra etiqueta de Google ya está en la página, no se duplica.
  if (window.gtag || document.querySelector('script[src*="googletagmanager.com/"]')) return;
  cargado = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', ID_USO, {
    send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
    cookie_domain: HOST_OFICIAL, page_location: paginaDe(modulo), page_referrer: '', page_title: `TannerOS · ${modulo}`
  });
  const s = document.createElement('script'); s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${ID_USO}`;
  document.head.appendChild(s);
  manda('page_view', { page_location: paginaDe(modulo), page_title: `TannerOS · ${modulo}`, page_referrer: '' });
  manda('tanner_module_opened', { module_name: modulo });
  let antes = null; try { antes = sessionStorage.getItem('tos_uso_modulo'); sessionStorage.setItem('tos_uso_modulo', modulo); } catch { /* */ }
  if (antes && antes !== modulo) manda('tanner_navigation', { from_module: antes, to_module: modulo });
  try {
    const nav = performance.getEntriesByType('navigation')[0];
    if (nav && nav.domContentLoadedEventEnd > 0) manda('tanner_page_performance', { module_name: modulo, load_ms: nav.domContentLoadedEventEnd });
  } catch { /* */ }
  // Errores: el tipo, no el mensaje (el mensaje puede traer datos).
  addEventListener('error', () => manda('tanner_error_observed', { module_name: modulo, error_type: 'js', severity: ERRORES.js }));
  addEventListener('unhandledrejection', () => manda('tanner_error_observed', { module_name: modulo, error_type: 'promesa', severity: ERRORES.promesa }));
}

const ESTILO = '.tos-cookies{position:fixed;bottom:calc(12px + env(safe-area-inset-bottom));left:12px;right:12px;max-width:520px;margin:auto;background:oklab(from #fff max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:oklab(from #07191e calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);border:1px solid oklab(from #e3e9e7 calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);border-radius:16px;box-shadow:0 18px 50px rgba(7,25,30,.22);padding:14px 16px;z-index:9999;font:14px/1.45 Inter,system-ui,sans-serif}.tos-cookies p{margin:0 0 10px}.tos-cookies a{color:oklab(from #0b3d4a calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);font-weight:700}.tos-cookie-botones{display:grid;grid-template-columns:1fr 1fr;gap:8px}.tos-cookies button{min-height:44px;border:1.5px solid #07191e;border-radius:12px;font:inherit;font-weight:700;cursor:pointer}.tos-cookie-no{background:oklab(from #fff max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:oklab(from #07191e calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)}.tos-cookie-si{background:#07191e;color:#fff}.tos-cookie-pref{display:block;margin-top:8px;background:transparent;border:0;color:inherit;opacity:.75;text-decoration:underline;font:12px Inter,system-ui,sans-serif;cursor:pointer}';
function estilos() {
  if (document.getElementById('tosUsoCss')) return;
  const s = document.createElement('style'); s.id = 'tosUsoCss'; s.textContent = ESTILO; document.head.appendChild(s);
}
/* Dos botones del mismo tamaño: decir que no es igual de fácil. */
export function preguntaUso() {
  if (typeof document === 'undefined' || document.getElementById('tosUsoConsentimiento')) return;
  estilos();
  const box = document.createElement('section');
  box.id = 'tosUsoConsentimiento'; box.className = 'tos-cookies'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Analítica de uso');
  box.innerHTML = '<p>¿Nos dejas medir qué pantallas de TannerOS se usan, con Google Analytics? Sólo el nombre del módulo: nunca nombres, teléfonos, jugadores ni lo que escribes. Es opcional. <a href="/aviso-de-privacidad/#cookies" target="_blank" rel="noopener">Aviso de privacidad</a></p><div class="tos-cookie-botones"><button class="tos-cookie-no" type="button" data-uso="no">Solo lo necesario</button><button class="tos-cookie-si" type="button" data-uso="si">Aceptar</button></div>';
  box.addEventListener('click', e => {
    const b = e.target.closest('button[data-uso]'); if (!b) return;
    const antes = lee(), nueva = b.dataset.uso;
    guarda(nueva); box.remove();
    if (nueva === 'si') carga();
    if (nueva === 'no') { borraCookiesGoogle(); if (antes === 'si' && cargado) location.reload(); }
  });
  document.body.appendChild(box);
}

/* Cuándo entró cada quien (h177): sólo lo ve Presidencia en Métricas > Equipo.
   Se avisa al abrir y al regresar a la app, máximo cada 10 minutos; la base
   decide si es otra entrada (30 minutos sin usarla). */
let visitaLista = false;
function visita(rpc, org) {
  const avisa = () => {
    const k = `tos_visita_${org}`;
    try { if (Date.now() - Number(localStorage.getItem(k) || 0) < 600000) return; localStorage.setItem(k, String(Date.now())); } catch { /* sin memoria: avisa */ }
    Promise.resolve().then(() => rpc('v2_staff_visita', { organization_id: org })).catch(() => {});
  };
  avisa();
  if (visitaLista) return; visitaLista = true;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') avisa(); });
}
/* El motivo de una falla (h199), sin datos de nadie: fuera lo que va entre
   comillas, correos, ligas y números largos. La base lo vuelve a limpiar. */
export const limpiaMotivo = t => String(t ?? '').replace(/"[^"]*"|'[^']*'|`[^`]*`|“[^”]*”|«[^»]*»/g, '…').replace(/\S+@\S+/g, '…').replace(/https?:\/\/\S+/g, '…')
  .replace(/[0-9a-f]{8}-[0-9a-f-]{20,}|\d[\d .-]{4,}\d/gi, '…').replace(/\s+/g, ' ').trim().slice(0, 160);
export function motivoDe(e, promesa = false) {
  const texto = typeof e === 'string' ? e : e?.message; if (!texto) return null;
  const lugar = /https?:\/\/[^/\s]+(\/[^?:\s)]+)(?:\?[^:\s)]*)?:(\d+)/.exec(e?.stack || '');
  const reason = limpiaMotivo(texto);
  return reason ? { kind: /failed to fetch|load failed|networkerror|importing a module|dynamically imported/i.test(texto) ? 'red' : promesa ? 'promesa' : 'js', reason, place: lugar ? `${lugar[1]}:${lugar[2]}`.slice(0, 78) : '' } : null;
}
/* Cuánto tardó la pantalla, si falló (h177) y por qué (h199): por módulo, sin
   quién. Un aviso de tiempo por pantalla, uno de error y hasta 5 motivos. */
let saludDe = null;
function salud(rpc, org, mod) {
  if (saludDe) return; saludDe = mod;
  const manda = d => Promise.resolve().then(() => rpc('v2_usage_health', { organization_id: org, module: mod, ...d })).catch(() => {});
  const tiempo = () => { const n = performance.getEntriesByType('navigation')[0]; if (n?.domContentLoadedEventEnd > 0) manda({ load_ms: redondeaMs(n.domContentLoadedEventEnd) }); };
  if (document.readyState === 'complete') tiempo(); else addEventListener('load', () => setTimeout(tiempo, 0), { once: true });
  let fallo = false; const vistos = new Set();
  const error = (e, promesa) => {
    if (!fallo) { fallo = true; manda({ errors: 1 }); }
    const m = motivoDe(e, promesa), k = m && m.reason + m.place; if (!m || vistos.has(k) || vistos.size >= 5) return; vistos.add(k);
    Promise.resolve().then(() => rpc('v2_usage_error', { organization_id: org, module: mod, ...m })).catch(() => {});
  };
  addEventListener('error', e => { if (e.error) error(e.error); }); addEventListener('unhandledrejection', e => error(e.reason, true));
}

/* Se llama en cada pantalla del staff con el rol y el módulo del menú. */
export function iniciarUsoStaff({ role, isOwner = false, modulo: m, organizationId = null, rpc = null, preguntar = true } = {}) {
  if (typeof document === 'undefined') return;
  if (rpc && organizationId && role && role !== 'Tanner') visita(rpc, organizationId);
  const mod = moduloValido(m);
  if (!mod || !rolMedible(role, isOwner)) return;
  // Conteo propio, agregado y una vez por módulo por sesión: no depende de Google.
  if (rpc && organizationId && rpcPing !== mod) {
    rpcPing = mod;
    let ya = false; try { ya = sessionStorage.getItem(`tos_ping_${mod}`) === '1'; sessionStorage.setItem(`tos_ping_${mod}`, '1'); } catch { /* */ }
    if (!ya) Promise.resolve().then(() => rpc('v2_usage_ping', { organization_id: organizationId, module: mod })).catch(() => {});
  }
  if (rpc && organizationId) salud(rpc, organizationId, mod);
  if (!ga4Activo()) { if (lee() === 'si') borraCookiesGoogle(); return; }
  if (!hostMedible(host())) return;
  modulo = mod;
  const pie = document.querySelector('.tos-sidebar-bottom');
  if (pie && !document.getElementById('tosUsoPreferencias')) {
    estilos();
    const b = document.createElement('button'); b.id = 'tosUsoPreferencias'; b.type = 'button'; b.className = 'tos-cookie-pref';
    b.textContent = 'Preferencias de analítica'; b.addEventListener('click', preguntaUso); pie.appendChild(b);
  }
  const d = lee();
  if (d === 'si') carga();
  else if (d !== 'no' && preguntar && !pidioPermiso) { pidioPermiso = true; preguntaUso(); }
}

/* "Se usó esta función": sólo nombres del catálogo, sin datos. */
export function usaFuncion(feature) { if (modulo) manda('tanner_feature_used', { module_name: modulo, feature }); }

/* Al cerrar sesión ninguna etiqueta sobrevive al siguiente usuario. */
export function apagaAlSalir() { if (cargado && typeof location !== 'undefined') location.reload(); }
