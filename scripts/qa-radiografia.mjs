/* RADIOGRAFÍA DEL CLUB (29/11/2026) sin navegador: los números que salen de la
 * lista de jugadores. Presidencia: "una radiografía de tu club... cantidad de
 * niños, niños y niñas, edades... no de dinero". */
import { calculaRadiografia, edadEn, semanasAsistencia, agrupaPeriodo } from '../v2/radiografia.js';

let fallos = 0, casos = 0;
const ok = (n, c, d) => { casos++; if (!c) { fallos++; console.error(' - ' + n + (d ? '\n   ' + JSON.stringify(d) : '')); } };

ok('edad: el día del cumpleaños ya cuenta, un día antes no', edadEn('2016-11-29', '2026-11-29') === 10 && edadEn('2016-11-30', '2026-11-29') === 9);
ok('edad: sin fecha no se inventa', edadEn(null, '2026-11-29') === null);

const P = [
  { status: 'active', sex: 'M', birth_date: '2016-05-10', category: 'T10', player_position: 'Portero', school: 'Colegio Sol', docs_missing: 0, image_consent: true, has_guardian_email: true },
  { status: 'active', sex: 'F', birth_date: '2020-01-02', category: 'Baby Tanner', school: ' Colegio Sol ', docs_missing: 2, image_consent: false, has_guardian_email: true },
  { status: 'active', sex: 'F', birth_date: '2016-02-01', category: 'T10', school: 'Instituto Luna', docs_missing: 0, image_consent: true, has_guardian_email: false },
  { status: 'active', sex: null, birth_date: '2018-08-08', category: 'T8', docs_missing: 0 },
  { status: 'withdrawn', sex: 'M', birth_date: '2015-01-01', category: 'T12' },
];
const r = calculaRadiografia(P, '2026-11-29');
ok('sólo cuenta a los activos', r.total === 4, r.total);
ok('niños, niñas y sin dato', r.sexo.M === 1 && r.sexo.F === 2 && r.sexo.otro === 1, r.sexo);
ok('edad promedio con un decimal', r.edadPromedio === 8.5, r.edadPromedio);
ok('edades seguidas, también las que no tienen a nadie', JSON.stringify(r.edades.map((e) => e.edad)) === '[6,7,8,9,10]' && r.edades.find((e) => e.edad === 7).n === 0, r.edades);
ok('categorías de la más chica a la más grande, con sus niñas', JSON.stringify(r.categorias.map((c) => c.nombre)) === '["Baby Tanner","T8","T10"]' && r.categorias.find((c) => c.nombre === 'T10').ninas === 1, r.categorias);
ok('porteros', r.porteros === 1);
ok('escuelas sin repetir por espacios', r.escuelas.distintas === 2 && r.escuelas.lista[0].nombre === 'Colegio Sol' && r.escuelas.lista[0].n === 2, r.escuelas);
const esc = (...n) => calculaRadiografia(n.map((school) => ({ status: 'active', school })), '2026-12-26').escuelas;
const real = esc('Benito juarez', 'Benito Juarez', 'Benito Juárez', 'Lux', 'Lux', 'Instituto Lux', 'Instituto Leones', 'Instituto Leonés', 'olaville', 'La salle Peñitas', 'SALLE PEÑITAS', 'Prof. Luis Chávez Orozco', 'Todavía no entra a la escuela', 'Home School', 'Kinder', '..', '');
ok('escuelas: junta acentos, mayúsculas e "Instituto"', JSON.stringify(real.lista.map((e) => [e.nombre, e.n])) === '[["Benito Juárez",3],["Instituto Lux",3],["Instituto Leonés",2],["La salle Peñitas",2],["Olaville",1],["Prof. Luis Chávez Orozco",1]]', real.lista);
ok('escuelas: lo que no es escuela no cuenta y se dice', real.distintas === 6 && real.con === 12 && real.noVa === 2 && real.sin === 3, real);
ok('escuelas: con Instituto y Colegio del mismo nombre no adivina', esc('Lux', 'Instituto Lux', 'Colegio Lux').distintas === 3 && esc('Lomas de León', 'Instituto Leonés').distintas === 2);
const conCat = calculaRadiografia([['a', 'JASSA'], ['b', 'Instituto Jassá Teresiano'], ['c', 'Colegio Nuevo'], ['d', ''], ['e', 'Kinder'], ['f', 'Home School']].map(([id, school]) => ({ id, status: 'active', school })), '2026-12-26', [{ name: 'Instituto Jassá Teresiano', keys: ['jassa', 'institutojassateresiano'] }]).escuelas;
ok('escuelas: el catálogo manda, lo nuevo se revisa y se sabe a quién le falta', conCat.lista[0].nombre === 'Instituto Jassá Teresiano' && conCat.lista[0].n === 2 && conCat.nuevas.map((e) => e.escritos.join()).join() === 'Colegio Nuevo' && conCat.faltan.map((p) => p.id).join() === 'd,e' && conCat.noVa === 1, conCat);
ok('expedientes en %', r.expedientes.documentos === 75 && r.expedientes.imagen === 50 && r.expedientes.correo === 50, r.expedientes);
ok('sin jugadores no truena', calculaRadiografia([], '2026-11-29').total === 0 && calculaRadiografia(null, '2026-11-29').edadPromedio === null);
const s = semanasAsistencia([{ semana: '2026-11-16', presentes: 0, total: 0 }, { semana: '2026-11-23', presentes: 40, total: 72 }]);
ok('semana sin lista: sin %, no 0%', s[0].pct === null && s[1].pct === 56, s);

// 30/11/2026 (h107): por mes, trimestre o año.
const AB = ['2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
  .map((mes, i) => ({ mes, altas: i < 7 ? 0 : [7, 43, 30, 7, 9, 3][i - 7], bajas: i < 7 ? 0 : [0, 0, 1, 11, 5, 4][i - 7], sinEmpezar: mes === '2026-07' ? 60 : mes === '2026-08' ? 22 : 0 }));
const C = ['altas', 'bajas', 'sinEmpezar'];
const pm = agrupaPeriodo(AB, 'mes', C), pt = agrupaPeriodo(AB, 'trimestre', C), pa = agrupaPeriodo(AB, 'anio', C);
ok('periodos: los meses vacíos de antes de que hubiera datos no salen', pm.length === 6 && pm[0].etiqueta === 'Jun 26' && pm[0].corta === 'J', pm.map((g) => g.etiqueta));
ok('periodos: trimestres suman sus meses', JSON.stringify(pt.map((g) => [g.etiqueta, g.altas, g.bajas, g.sinEmpezar])) === '[["T2 2026",7,0,0],["T3 2026",80,12,82],["T4 2026",12,9,0]]', pt);
ok('periodos: el año suma todo', pa.length === 1 && pa[0].etiqueta === '2026' && pa[0].altas === 99 && pa[0].bajas === 21, pa);
const largo = Array.from({ length: 30 }, (_, i) => ({ mes: `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, altas: 1 }));
ok('periodos: tope de 12 meses y 8 trimestres; años todos', agrupaPeriodo(largo, 'mes', ['altas']).length === 12 && agrupaPeriodo(largo, 'trimestre', ['altas']).length === 8 && agrupaPeriodo(largo, 'anio', ['altas']).length === 3);
ok('periodos: sin datos no truena', agrupaPeriodo(null, 'mes', ['altas']).length === 0 && agrupaPeriodo([{ mes: '2026-11', altas: 0 }], 'trimestre', ['altas']).length === 1);

const ventana = [{ mes: '2025-11', altas: 2 }, ...['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05'].map((mes) => ({ mes, altas: 0 })), { mes: '2026-06', altas: 7 }, { mes: '2026-07', altas: 3 }, { mes: '2026-08', altas: 1 }, { mes: '2026-09', altas: 1 }, { mes: '2026-10', altas: 1 }, { mes: '2026-11', altas: 1 }];
ok('periodos: los meses en blanco al principio de los 12 no salen aunque haya datos de antes', agrupaPeriodo(ventana, 'mes', ['altas'])[0].etiqueta === 'Jun 26', agrupaPeriodo(ventana, 'mes', ['altas']).map((g) => g.etiqueta));

if (fallos) { console.error(`Radiografía QA: ${fallos} de ${casos} fallaron`); process.exit(1); }
console.log(`Radiografía QA OK · ${casos} casos: activos, niños y niñas, edades, categorías, porteros, escuelas, expedientes, asistencia sin ceros inventados y periodos (mes, trimestre, año)`);
