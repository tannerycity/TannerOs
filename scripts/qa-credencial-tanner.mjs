/* CREDENCIAL TANNER (01/12/2026, h110) sin navegador: las reglas de lo que se
 * imprime y de lo que dice la verificación pública, y el PDF de verdad.
 * Presidencia: "credenciales digitales... PDF... código QR"; la foto en línea
 * sólo con permiso de imagen; vale mientras el Tanner esté activo. */
import { datosDeCredencial, ligaDeVerificacion, nombreDelPdf, credencialesPdf } from '../v2/credencial/pdf.js';
import { vistaDeCredencial, codigoDeLiga, iniciales } from '../v2/credencial/verifica.js';

let fallos = 0, casos = 0;
const ok = (n, c, d) => { casos++; if (!c) { fallos++; console.error(' - ' + n + (d !== undefined ? '\n   ' + JSON.stringify(d) : '')); } };

// Lo que se imprime.
const d = datosDeCredencial({ first_name: 'Santiago', last_name: 'Hernández', category: 'T10', jersey_number: '10', player_position: 'Medio', dominant_foot: 'right', code: 'Tanner077', blood_type: 'o+', allergies: 'Penicilina', token: 'AbCdEfGhIjKlMnOpQrStUv' });
ok('nombre, categoría, dorsal, posición, pie y folio', d.nombre === 'Santiago' && d.apellido === 'Hernández' && d.categoria === 'T10' && d.dorsal === '10' && d.posicion === 'Medio' && d.pie === 'Derecho' && d.folio === 'Tanner077', d);
ok('tipo de sangre normalizado; uno inventado no se imprime', d.sangre === 'O+' && datosDeCredencial({ blood_type: 'Z9' }).sangre === null);
ok('"Ninguna" no se imprime como alergia', datosDeCredencial({ allergies: 'Ninguna' }).alergias === null && datosDeCredencial({ allergies: 'Nuez' }).alergias === 'Nuez');
ok('también lee los nombres de la ficha (camelCase)', datosDeCredencial({ firstName: 'Ana', jerseyNumber: '7', bloodType: 'AB-' }).dorsal === '7' && datosDeCredencial({ bloodType: 'AB-' }).sangre === 'AB-');
ok('el QR lleva a la verificación con el código después de #', ligaDeVerificacion('AbCdEfGhIjKlMnOpQrStUv') === 'https://app.tannerycity.com/credencial/#AbCdEfGhIjKlMnOpQrStUv');
ok('nombre del PDF individual y de categoría', nombreDelPdf([d], 'individual') === 'Credencial-Tanner077.pdf' && nombreDelPdf([d, d], 'hoja') === 'Credenciales-T10.pdf');

// Lo que dice la verificación en línea.
const act = vistaDeCredencial({ estado: 'activo', club: 'Tannery City FC', nombre: 'Santiago H', categoria: 'T10', dorsal: '10', folio: 'Tanner077', foto: 'https://x.supabase.co/storage/v1/object/sign/a.webp?token=1' });
ok('activo: nombre, categoría, dorsal, folio y foto', act.titulo === 'Tanner activo' && act.nombre === 'Santiago H' && act.dorsal === '10' && /^https:/.test(act.foto), act);
ok('sin foto del servidor (sin permiso de imagen) no se inventa una', vistaDeCredencial({ estado: 'activo', nombre: 'A' }).foto === null);
ok('una foto que no es https no se pinta', vistaDeCredencial({ estado: 'activo', nombre: 'A', foto: 'javascript:alert(1)' }).foto === null);
const baja = vistaDeCredencial({ estado: 'no_vigente', club: 'Tannery City FC', nombre: 'No debería salir', foto: 'https://x/y' });
ok('de baja: "no vigente", sin nombre ni foto', baja.titulo === 'Credencial no vigente' && !('nombre' in baja) && !('foto' in baja), baja);
ok('reemplazada y no válida', vistaDeCredencial({ estado: 'reemplazada' }).titulo === 'Credencial reemplazada' && vistaDeCredencial({ estado: 'otra-cosa' }).titulo === 'Credencial no válida');
ok('el código de la liga: sólo uno bien formado', codigoDeLiga('#AbCdEfGhIjKlMnOpQrStUv') === 'AbCdEfGhIjKlMnOpQrStUv' && codigoDeLiga('#<script>') === '' && codigoDeLiga('') === '');
ok('iniciales', iniciales('Santiago Hernández') === 'SH' && iniciales('') === 'T');

// El PDF de verdad (jsPDF y QR del vendor).
const { jsPDF } = await import('../vendor/jspdf.mjs');
const qrcode = (await import('../vendor/qrcode.mjs')).default;
const marca = { nombre: 'Tannery City FC', primario: '#012A3A', secundario: '#087D8E', acento: '#C6AC5C' };
const ind = await credencialesPdf([{ ...d, token: 'AbCdEfGhIjKlMnOpQrStUv' }], { formato: 'individual', marca, jsPDF, qrcode });
ok('individual: frente y reverso, tamaño credencial', ind.paginas === 2 && Math.abs(ind.doc.internal.pageSize.getWidth() - 153.07) < 0.5 && Math.abs(ind.doc.internal.pageSize.getHeight() - 242.65) < 0.5, { p: ind.paginas, w: ind.doc.internal.pageSize.getWidth() });
const nueve = Array.from({ length: 9 }, (_, i) => ({ first_name: 'T' + i, category: 'T10', token: 'AbCdEfGhIjKlMnOpQrSt' + i + 'x' }));
const hoja = await credencialesPdf(nueve, { formato: 'hoja', marca, jsPDF, qrcode });
ok('categoría: 4 por hoja carta (9 Tanners = 3 hojas)', hoja.paginas === 3 && Math.round(hoja.doc.internal.pageSize.getWidth()) === 792, hoja.paginas);
// Lo que de verdad se escribe en el PDF (el archivo guarda el texto codificado).
function Espia(...a) { const doc = new jsPDF(...a), orig = doc.text.bind(doc); doc.escrito = []; doc.text = (t, ...r) => { doc.escrito.push([].concat(t).join(' ')); return orig(t, ...r); }; return doc; }
const esp = await credencialesPdf([{ ...d, token: 'AbCdEfGhIjKlMnOpQrStUv' }], { formato: 'individual', marca, jsPDF: Espia, qrcode });
const txt = esp.doc.escrito.join(' | ');
ok('lo médico va en el reverso; teléfonos y pagos no', /Penicilina/.test(txt) && /Sangre O\+/.test(txt) && /FOLIO TANNER077/.test(txt) && !/\$\s?\d|tel[eé]fono|adeudo/i.test(txt), txt);
let vacio = false; try { await credencialesPdf([], { jsPDF, qrcode }); } catch { vacio = true; }
ok('sin Tanners no arma un PDF vacío', vacio);

if (fallos) { console.error(`Credencial QA: ${fallos} de ${casos} fallaron`); process.exit(1); }
console.log(`Credencial QA OK · ${casos} casos: lo que se imprime, lo que dice la verificación (foto sólo con permiso, de baja sin nombre) y el PDF individual y por hoja`);
