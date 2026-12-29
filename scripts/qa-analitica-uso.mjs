/* Analítica de uso de TannerOS: lo puro (29/10/2026, docs/medicion).
 *   - GA4 de TannerOS, nunca el de Marketing.
 *   - Sólo staff: jamás Tanner ni familias.
 *   - Sólo módulos y funciones de catálogos cerrados; lo demás no sale.
 *   - Cada evento lleva únicamente sus parámetros permitidos; la "página" es
 *     una ruta sintética por módulo, nunca la URL real.
 *   - Sin navegador no truena. */
import { ID_USO, GA4_STAFF_HABILITADO, CATALOGO, ERRORES, MODULOS, FUNCIONES, PARAMETROS, rolMedible, moduloValido, funcionValida, hostMedible, paginaDe, redondeaMs, limpiaEvento, iniciarUsoStaff, usaFuncion, motivoDe, limpiaMotivo } from '../v2/analitica-uso.js';
import fs from 'node:fs';

let fallas = 0, n = 0;
const revisa = (t, ok, d = '') => { n++; if (!ok) { fallas++; console.error(`MAL ${t}${d ? ` · ${d}` : ''}`); } };

revisa('GA4 de TannerOS, distinto del de Marketing', ID_USO === 'G-KJN3NJS2YJ' && ID_USO !== 'G-H485DE37EF');
revisa('staff sí; Tanner, familias y desconocidos no', rolMedible('Presidencia') && rolMedible('Taquilla') && rolMedible('Miembro', true) && !rolMedible('Tanner') && !rolMedible('Familia') && !rolMedible(undefined));
revisa('sólo el dominio oficial', hostMedible('app.tannerycity.com') && !hostMedible('tanneros-git-x.vercel.app') && !hostMedible('localhost') && !hostMedible('tcp.tannerycity.com'));
const shell = fs.readFileSync(new URL('../v2/shell.js', import.meta.url), 'utf8');
const delMenu = [...shell.slice(shell.indexOf('export const navItems=['), shell.indexOf('];', shell.indexOf('export const navItems=['))).matchAll(/\{code:'([^']+)'/g)].map(m => m[1]);
// Un módulo nuevo puede estar en el menú antes de que su migración se aplique
// (Tanner LIVE, h101): el menú sólo lo enseña cuando la base lo devuelve en
// v2_my_navigation. Se tolera SÓLO si una propuesta pendiente lo agrega a
// private.usage_modulos(). Al aplicarla y borrarla de propuestas/, esta prueba
// vuelve a exigir que el catálogo del navegador lo incluya.
const PROP = new URL('../supabase/propuestas/', import.meta.url);
const pendientes = new Set(fs.readdirSync(PROP).filter(f => f.endsWith('.sql') && !/_reverso\.sql$/.test(f)).flatMap(f => {
  const sql = fs.readFileSync(new URL(f, PROP), 'utf8'), i = sql.indexOf('function private.usage_modulos()');
  if (i < 0) return [];
  const a = sql.indexOf('select array[', i);
  return [...sql.slice(a, sql.indexOf(']', a)).matchAll(/'([^']+)'/g)].map(m => m[1]);
}));
const fuera = delMenu.filter(m => !MODULOS.includes(m));
const porAplicar = fuera.filter(m => pendientes.has(m));
if (porAplicar.length) console.log(`· en el menú con su migración por aplicar: ${porAplicar.join(', ')}`);
revisa('el catálogo cubre cada módulo del menú', delMenu.length > 20 && fuera.every(m => pendientes.has(m)), fuera.filter(m => !pendientes.has(m)).join(','));
revisa('el catálogo de h55 es el mismo que el del navegador', (() => {
  // El catálogo vigente es el de la última migración que redefine private.usage_modulos() (h55, h58…).
  const MIG = new URL('../supabase/migrations/', import.meta.url);
  const ultima = fs.readdirSync(MIG).filter(f => /^\d{14}_.*\.sql$/.test(f)).sort().filter(f => fs.readFileSync(new URL(f, MIG), 'utf8').includes('function private.usage_modulos()')).at(-1);
  const sql = fs.readFileSync(new URL(ultima, MIG), 'utf8');
  const lista = [...sql.slice(sql.indexOf('select array['), sql.indexOf(']', sql.indexOf('select array['))).matchAll(/'([^']+)'/g)].map(m => m[1]);
  return lista.length === MODULOS.length && MODULOS.every(m => lista.includes(m));
})());
revisa('módulos y funciones fuera de catálogo no pasan', moduloValido('jugadores') && !moduloValido('jugadores/123') && !moduloValido('/club/') && funcionValida('cobro_registrado') && !funcionValida('cobro de Juan'));
revisa('catálogos sin datos dinámicos', MODULOS.every(m => /^[a-zA-Z_]+$/.test(m)) && FUNCIONES.every(f => /^[a-z_]+$/.test(f)));
revisa('la página es sintética por módulo', paginaDe('taquilla') === 'https://app.tannerycity.com/m/taquilla');
revisa('tiempos redondeados a 100 ms y con tope', redondeaMs(1234) === 1200 && redondeaMs(999999) === 60000 && redondeaMs(-5) === 0);

const e1 = limpiaEvento('tanner_module_opened', { module_name: 'club', user_id: 'u1', email: 'a@b.com', player_id: 'p1' });
revisa('sólo viajan los parámetros permitidos', JSON.stringify(e1) === '{"module_name":"club"}', JSON.stringify(e1));
revisa('un módulo inventado tumba el evento', limpiaEvento('tanner_module_opened', { module_name: 'Ana López' }) === null);
revisa('una función inventada tumba el evento', limpiaEvento('tanner_feature_used', { module_name: 'taquilla', feature: 'cobro a 4771234567' }) === null);
revisa('una URL real nunca es page_location', limpiaEvento('page_view', { page_location: 'https://app.tannerycity.com/jugadores/?id=123' }) === null
  && limpiaEvento('page_view', { page_location: 'https://app.tannerycity.com/m/jugadores' }).page_location.endsWith('/m/jugadores'));
revisa('errores por tipo y gravedad, nunca el mensaje', JSON.stringify(limpiaEvento('tanner_error_observed', { module_name: 'club', error_type: 'js', severity: 'alta', message: 'Juan no tiene saldo' })) === '{"module_name":"club","error_type":"js","severity":"alta"}'
  && limpiaEvento('tanner_error_observed', { module_name: 'club', error_type: 'Juan' }) === null
  && limpiaEvento('tanner_error_observed', { module_name: 'club', error_type: 'js', severity: 'Juan' }) === null);
revisa('catálogo versionado: otra versión no pasa', limpiaEvento('tanner_module_opened', { module_name: 'club', catalog_version: CATALOGO }).catalog_version === CATALOGO
  && limpiaEvento('tanner_module_opened', { module_name: 'club', catalog_version: 'v0' }) === null && ERRORES.js === 'alta');
revisa('nombres de la especificación: tanner_page_performance y tanner_error_observed', 'tanner_page_performance' in PARAMETROS && 'tanner_error_observed' in PARAMETROS && !('tanner_screen_load' in PARAMETROS) && !('tanner_error' in PARAMETROS));
revisa('GA4 del staff apagado hasta que el aviso cubra al personal', GA4_STAFF_HABILITADO === false);
revisa('un evento desconocido no sale', limpiaEvento('login', { method: 'x' }) === null);
revisa('ningún parámetro permitido suena a dato personal', Object.values(PARAMETROS).flat().every(k => !/name$|email|phone|tel|user|player|jugador|nombre|salud|monto|amount/i.test(k) || k === 'module_name'));
revisa('sin navegador: iniciar y medir no truenan', (() => { try { iniciarUsoStaff({ role: 'Presidencia', modulo: 'club' }); usaFuncion('busqueda'); return true; } catch { return false; } })());

// 29/12/2026: el motivo de la falla, sin datos de nadie.
const sucio = limpiaMotivo('No cargó "Juan Pérez" juan@x.com https://x.mx/t?k=9 477 123 4567 11111111-1111-4111-8111-111111111111 fin');
revisa('el motivo sale sin nombres entre comillas, correos, ligas, teléfonos ni ids', !/Juan|@|https|4567|1111/.test(sucio) && /fin$/.test(sucio), sucio);
const err = Object.assign(new TypeError("Cannot read properties of undefined (reading 'x')"), { stack: 'TypeError: x\n    at f (https://app.tannerycity.com/v2/inicio/app.js?v=1:120:9)' });
revisa('el motivo dice tipo y archivo, sin la liga completa', JSON.stringify(motivoDe(err)) === '{"kind":"js","reason":"Cannot read properties of undefined (reading …)","place":"/v2/inicio/app.js:120"}', JSON.stringify(motivoDe(err)));
revisa('sin internet, promesa y vacío', motivoDe(new TypeError('Load failed'), true).kind === 'red' && motivoDe({ message: 'Not authorized' }, true).kind === 'promesa' && motivoDe(undefined) === null && motivoDe({}) === null);

// 26/12/2026: una pantalla del menú que falta en las rutas se cuenta como Inicio.
const fuente = f => fs.readFileSync(new URL(`../v2/${f}`, import.meta.url), 'utf8');
const rutas = [...fuente('branding-auto.js').matchAll(/\['(\/[^']*)','(\w+)','/g)].map(m => [m[1], m[2]]);
const pantallas = [...fuente('shell.js').matchAll(/\{code:'(\w+)',label:'[^']*',href:'([^']+)'/g)].map(m => [m[1], m[2]]).filter(([c]) => !['inicio', 'finanzas'].includes(c));
const mal = pantallas.filter(([c, h]) => rutas.find(([r]) => h.startsWith(r))?.[1] !== c || !moduloValido(c));
revisa('cada pantalla del menú se cuenta con su nombre, no como Inicio', pantallas.length > 25 && !mal.length, JSON.stringify(mal));

console.log(fallas ? `Analítica de uso: ${fallas} de ${n} fallaron` : `Analítica de uso OK · ${n} revisiones: staff, catálogo cerrado y sólo parámetros permitidos`);
process.exit(fallas ? 1 : 0);
