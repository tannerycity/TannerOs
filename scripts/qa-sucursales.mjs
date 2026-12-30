// Cambiar de sucursal (30/12/2026): el club elegido en el teléfono va primero
// en v2_my_context, y el selector sólo aparece con más de un club.
import { ordenaContextos, nombreCorto, clubesDistintos, sucursalElegida, eligeSucursal } from '../v2/sucursales.js';

let n = 0;
const ok = (c, m) => { if (!c) { console.error(`FALLA: ${m}`); process.exit(1); } n++; };
const memoria = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const NORTE = { user_id: 'u1', organization_id: 'o-norte', organization_name: 'Halcones FC (demo)' };
const SUR = { user_id: 'u1', organization_id: 'o-sur', organization_name: 'Halcones FC · Sur (demo)' };

const st = memoria();
ok(ordenaContextos([NORTE, SUR], 'u1', st)[0] === NORTE, 'sin elección: el orden de la base (la principal)');
st.setItem('tc-sucursal:u1', 'o-sur');
ok(sucursalElegida('u1', st) === 'o-sur', 'la elección se guarda por persona');
ok(ordenaContextos([NORTE, SUR], 'u1', st)[0] === SUR, 'con Sur elegida, Sur va primero');
ok(ordenaContextos([NORTE, SUR], 'u1', st).length === 2, 'no se pierde ningún club');
ok(ordenaContextos([NORTE, SUR], 'u2', st)[0] === NORTE, 'la elección de otra persona no cuenta');
st.setItem('tc-sucursal:u1', 'o-ajeno');
ok(ordenaContextos([NORTE, SUR], 'u1', st)[0] === NORTE, 'un club al que ya no pertenece no cambia nada');
ok(ordenaContextos([NORTE], 'u1', st).length === 1 && ordenaContextos(null, 'u1', st) === null, 'un club o nada: igual');

ok(nombreCorto(SUR.organization_name) === 'Sur', '"Halcones FC · Sur" se ve como Sur');
ok(nombreCorto(NORTE.organization_name, [NORTE.organization_name, SUR.organization_name]) === 'Principal', 'la que no lleva apellido es la Principal');
ok(nombreCorto('Club León', ['Club León', 'Academia Norte']) === 'Club León', 'clubes sin relación: su nombre');
ok(clubesDistintos([NORTE, NORTE, SUR]).length === 2, 'un club repetido cuenta una vez');

// Elegir: guarda, borra los permisos guardados del club anterior y deja el
// pase de un solo uso para entrar directo al vestidor de la otra sucursal.
const ses = memoria(); ses.setItem('tc-permisos:u1:v2_my_context:', '{}');
globalThis.sessionStorage = ses;
const guardado = memoria();
// Object.keys(sessionStorage) en el navegador da sus llaves; aquí se simula.
const originalKeys = Object.keys;
Object.keys = o => (o === globalThis.sessionStorage ? ['tc-permisos:u1:v2_my_context:'] : originalKeys(o));
eligeSucursal('o-sur', 'u1', { store: guardado, ir: '' });
Object.keys = originalKeys;
ok(guardado.getItem('tc-sucursal:u1') === 'o-sur', 'eligeSucursal guarda la sucursal');
ok(ses.getItem('tc-permisos:u1:v2_my_context:') === null, 'olvida los permisos del club anterior');
ok(ses.getItem('tc-demo-entra') === '1', 'deja el pase para entrar directo');

console.log(`Sucursales OK · ${n} revisiones: elegida primero, por persona, Principal/Sur, olvida permisos y entra directo`);
