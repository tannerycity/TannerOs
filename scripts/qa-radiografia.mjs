/* RADIOGRAFÍA DEL CLUB (29/11/2026) sin navegador: los números que salen de la
 * lista de jugadores. Presidencia: "una radiografía de tu club... cantidad de
 * niños, niños y niñas, edades... no de dinero". */
import { calculaRadiografia, edadEn, semanasAsistencia } from '../v2/radiografia.js';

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
ok('escuelas sin repetir por espacios', r.escuelas.distintas === 2 && r.escuelas.top[0].nombre === 'Colegio Sol' && r.escuelas.top[0].n === 2, r.escuelas);
ok('expedientes en %', r.expedientes.documentos === 75 && r.expedientes.imagen === 50 && r.expedientes.correo === 50, r.expedientes);
ok('sin jugadores no truena', calculaRadiografia([], '2026-11-29').total === 0 && calculaRadiografia(null, '2026-11-29').edadPromedio === null);
const s = semanasAsistencia([{ semana: '2026-11-16', presentes: 0, total: 0 }, { semana: '2026-11-23', presentes: 40, total: 72 }]);
ok('semana sin lista: sin %, no 0%', s[0].pct === null && s[1].pct === 56, s);

if (fallos) { console.error(`Radiografía QA: ${fallos} de ${casos} fallaron`); process.exit(1); }
console.log(`Radiografía QA OK · ${casos} casos: activos, niños y niñas, edades, categorías, porteros, escuelas, expedientes y asistencia sin ceros inventados`);
