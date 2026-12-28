/* Banco de ideas (22/10/2026): tablero tipo Notion para darle seguimiento.
 * Se prueba la lógica de v2/ideas/ideas.js sin pantalla: a quién le toca cada
 * idea, filtros, fechas de un toque, links, nombres del equipo y pendientes. */
import assert from 'node:assert/strict';
import { AREAS, SIN_AREA, areasDe, nombreDeArea, sugiereArea, filtra, reparte, vence, progreso, tonoDeArea, iniciales, avisosDeIdeas, partesDeIdea, fechasRapidas, textoFecha, linkLimpio, linkDeIdea, sitioDelLink, equipoDeIdeas, primerNombre } from '../v2/ideas/ideas.js';
import { resumenIdeas, resumenMarcas, semanas, titular, seguidores, llegaron, masDias } from '../v2/marketing/marketing.js';

let corridas = 0, fallos = 0;
const prueba = (n, f) => { corridas++; try { f(); } catch (e) { fallos++; console.error(` - ${n}: ${e.message}`); } };
const IDEAS = [
  { id: 'a', title: 'Jerseys navideños', area: 'Marketing', status: 'idea', position: 0, ownerId: 'mich', createdBy: 'zul' },
  { id: 'b', title: 'Campaña de patrocinios', area: 'Patrocinios', status: 'todo', position: 2, ownerId: 'zul', createdBy: 'mich' },
  { id: 'c', title: 'Torneo relámpago', area: 'Eventos', status: 'todo', position: 1, ownerId: null, createdBy: 'zul', notes: 'Pedir árbitros' },
  { id: 'd', title: 'Reel del partido', area: 'Redes', status: 'done', position: 0, ownerId: 'zul' }
];

prueba('cada idea en una sola lista: mías, sin dueño, en marcha o hechas', () => {
  const r = reparte([...IDEAS, { id: 'z', status: 'archived', ownerId: 'zul' }], 'zul');
  assert.deepEqual([r.mias, r.libres, r.marcha, r.hechas].map(l => l.map(i => i.id).join()), ['b', 'c', 'a', 'd']);
});
prueba('lo mío por fecha; sin dueño, primero las elegidas y luego por votos', () => {
  const r = reparte([{ id: 's', status: 'doing', ownerId: 'm' }, { id: 'f', status: 'doing', ownerId: 'm', dueDate: '2026-12-30' }, { id: 'x', status: 'idea' }, { id: 'y', status: 'idea', votes: 2 }, { id: 'e', status: 'todo' }], 'm');
  assert.deepEqual(r.mias.map(i => i.id), ['f', 's']); assert.deepEqual(r.libres.map(i => i.id), ['e', 'y', 'x']);
});
prueba('por área', () => assert.deepEqual(filtra(IDEAS, { area: 'Eventos' }).map(i => i.id), ['c']));
prueba('busca también en las notas, sin acentos', () => assert.deepEqual(filtra(IDEAS, { q: 'arbitros' }).map(i => i.id), ['c']));
prueba('fechas: vencida, pronto, a tiempo; lo hecho no vence', () => {
  assert.equal(vence('2026-10-20', '2026-10-22', 'todo'), 'vencida');
  assert.equal(vence('2026-10-24', '2026-10-22', 'todo'), 'pronto');
  assert.equal(vence('2026-11-30', '2026-10-22', 'todo'), null);
  assert.equal(vence('2026-10-20', '2026-10-22', 'done'), null);
});
prueba('avance de pendientes', () => assert.deepEqual(progreso([{ done: true }, { done: false }, { done: true }]), { hechos: 2, total: 3 }));
prueba('cada área su color, siempre el mismo', () => { assert.equal(tonoDeArea('Marketing'), tonoDeArea('Marketing')); assert.notEqual(tonoDeArea('Marketing'), tonoDeArea('Redes')); });
prueba('iniciales del responsable', () => { assert.equal(iniciales('Zul García'), 'ZG'); assert.equal(iniciales(''), '·'); });

prueba('Inicio: mis vencidas, las que vencen pronto y las que me asignaron sin ver', () => {
  const l = [
    { id: 'v', title: 'Vencida', status: 'todo', ownerId: 'zul', createdBy: 'zul', dueDate: '2026-10-20' },
    { id: 'p', title: 'Pronto', status: 'doing', ownerId: 'zul', createdBy: 'mich', dueDate: '2026-10-26' },
    { id: 'n', title: 'Nueva', status: 'idea', ownerId: 'zul', createdBy: 'mich' },
    { id: 'h', title: 'Hecha', status: 'done', ownerId: 'zul', createdBy: 'mich', dueDate: '2026-10-01' },
    { id: 'o', title: 'De otro', status: 'todo', ownerId: 'mich', createdBy: 'zul', dueDate: '2026-10-01' }
  ];
  const a = avisosDeIdeas(l, 'zul', '2026-10-25', ['p']);
  assert.deepEqual(a.vencidas.map(i => i.id), ['v']);
  assert.deepEqual(a.pronto.map(i => i.id), ['p']);
  assert.deepEqual(a.nuevas.map(i => i.id), ['n']);
  assert.deepEqual(avisosDeIdeas(l, null, '2026-10-25'), { vencidas: [], pronto: [], nuevas: [] });
});

prueba('idea rápida: primer renglón es la idea, el link a su lugar y lo demás a notas', () => {
  assert.deepEqual(partesDeIdea('  Foto con papá\ncon balón https://x.mx/1 '), { title: 'Foto con papá', notes: 'con balón', linkUrl: 'https://x.mx/1' });
  assert.equal(partesDeIdea('https://www.instagram.com/reel/1').title, 'Idea de Instagram');
  const largo = 'a'.repeat(300), r = partesDeIdea(largo);
  assert.ok(r.title.length <= 160); assert.equal(r.notes, largo); assert.equal(partesDeIdea('   ').title, '');
});
prueba('link: sólo http(s); sin https se completa; el de las notas también sirve', () => {
  assert.equal(linkLimpio('tiktok.com/@club'), 'https://tiktok.com/@club'); assert.equal(linkLimpio('javascript:alert(1)'), null); assert.equal(linkLimpio('hola'), null); assert.equal(linkLimpio(''), '');
  assert.equal(linkDeIdea({ notes: 'Ver https://youtu.be/a' }), 'https://youtu.be/a'); assert.equal(sitioDelLink('https://youtu.be/a'), 'YouTube'); assert.equal(sitioDelLink('https://www.ejemplo.mx/a'), 'ejemplo.mx');
});
prueba('fechas de un toque: el domingo y fin de mes; a fin de mes, el que sigue', () => {
  assert.deepEqual(fechasRapidas('2026-12-08').map(f => f.fecha), ['2026-12-13', '2026-12-31']);
  assert.deepEqual(fechasRapidas('2026-12-27').map(f => f.fecha), ['2027-01-03', '2027-01-31']);
  assert.equal(textoFecha('2026-12-24', '2026-12-24'), 'Para hoy'); assert.equal(textoFecha('2026-12-20', '2026-12-24'), 'Era para el 20 de diciembre'); assert.equal(textoFecha(null, '2026-12-24'), 'Sin fecha');
});
prueba('equipo: el de cada club, con nombre corto; la cuenta compartida no sale como cara', () => {
  const g = equipoDeIdeas([{ id: 1, name: 'ana_lopez', role: 'Marketing', team: true }, { id: 2, name: 'Ana Ruiz', role: 'Taquilla' }, { id: 3, name: 'Presidencia', role: 'Presidencia', team: true }]);
  assert.deepEqual(g.equipo.map(p => p.corto), ['Ana L.']); assert.deepEqual(g.otros.map(p => p.corto), ['Ana R.', 'Presidencia']); assert.equal(primerNombre(''), '');
});
prueba('cada área con texto blanco legible (4.5:1)', () => {
  const lum = h => [1, 3, 5].map(n => parseInt(h.slice(n, n + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((s, c, n) => s + c * [.2126, .7152, .0722][n], 0);
  for (const a of AREAS) assert.ok(1.05 / (lum(tonoDeArea(a)) + .05) >= 4.5, a);
});
prueba('resumen: lo mío aparte; en la tarjeta, lo de los demás y luego lo que no tiene dueño', () => {
  const r = resumenIdeas(IDEAS, 'zul'); assert.equal(r.mias, 1); assert.equal(r.primera.id, 'b'); assert.equal(r.marcha, 2); assert.deepEqual(r.primeras.map(i => i.id), ['a', 'c']);
  assert.equal(resumenIdeas(null, 'zul').primera, null);
});
const dias = (n, v, m = 'alcance', f = 'instagram') => Array.from({ length: n }, (_, i) => ({ fuente: f, negocio: 'club', metrica: m, dia: masDias('2026-12-22', -i), valor: v(i) }));
prueba('Cómo vamos: semanas que terminan en el último día medido; una con hueco queda sin dato', () => {
  const s = semanas({ filas: dias(21, i => i < 7 ? 20 : 10) }, 'instagram', 'club', 'alcance');
  assert.deepEqual(s.map(x => x.valor), [70, 70, 140]); assert.equal(s.at(-1).hasta, '2026-12-22'); assert.equal(titular(s, 'el club').t, 'A el club lo vieron más del doble');
  const h = semanas({ filas: dias(21, () => 10).filter((_, i) => i < 7 || i > 9) }, 'instagram', 'club', 'alcance'); assert.equal(h.at(-2).valor, null); assert.ok(!/%/.test(titular(h, 'X').t)); assert.deepEqual(semanas({}, 'a', 'b', 'c'), []);
});
prueba('Cómo vamos: seguidores no brincan cuando una red empieza a medirse después', () => {
  const r = seguidores({ filas: [...dias(40, () => 100, 'seguidores'), ...dias(10, i => 50 - i, 'seguidores', 'facebook')] }, 'club'); assert.equal(r.total, 150); assert.equal(r.diferencia, 9); assert.equal(r.serie.length, 10);
});
prueba('Cómo vamos: prospectos de 28 días contra los 28 anteriores', () => {
  const r = llegaron({ prospectos: [{ dia: '2026-12-24', n: 4 }, { dia: '2026-11-27', n: 1 }, { dia: '2026-11-26', n: 13 }, { dia: '2026-10-29', n: 9 }] }, '2026-12-24'); assert.deepEqual([r.filas[0].ahora, r.filas[0].antes], [5, 13]); assert.equal(r.titulo, 'Llegan menos prospectos');
});
prueba('resumen: una marca con varios avisos cuenta una vez', () => {
  const r = resumenMarcas({ sponsors: [{ id: 'm', name: 'Marca', stage: 'active' }], agreements: [{ id: 'a', sponsorId: 'm', status: 'active', endsOn: '2026-12-01', monetaryValue: 1000 }] }, '2026-12-24');
  assert.equal(r.porAtender, 1); assert.equal(r.conNosotros, 1); assert.deepEqual(resumenMarcas(null, '2026-12-24').primeras, []);
});
prueba('áreas: cuántas quedarían al tocar cada una, con la persona ya elegida', () => {
  const l = [{ title: 'a', area: 'Redes', ownerId: 'x' }, { title: 'b', area: 'Redes' }, { title: 'c', area: 'Porristas', ownerId: 'x' }, { title: 'd' }];
  assert.deepEqual(areasDe(l), { total: 4, areas: [{ area: 'Redes', n: 2 }, { area: 'Porristas', n: 1 }, { area: SIN_AREA, n: 1 }] });
  assert.deepEqual(areasDe(l, { quien: 'x', area: 'Redes' }), { total: 2, areas: [{ area: 'Redes', n: 1 }, { area: 'Porristas', n: 1 }, { area: SIN_AREA, n: 0 }] });
  assert.equal(filtra(l, { area: SIN_AREA })[0].title, 'd'); assert.equal(filtra(l, { q: 'contenido' }).length, 2); assert.equal(nombreDeArea('Redes'), 'Contenido y redes');
});
prueba('áreas: la sugiere por lo que escribió; si no sabe, no inventa', () => {
  assert.deepEqual(['Grabar un reel con Tanner', 'Patrocinio de una marca de agua', 'Torneo de papás', 'Jersey de portero', 'Pintar el baño', 'Lona en la glorieta', 'Hacer algo padre'].map(sugiereArea), ['Redes', 'Patrocinios', 'Eventos', 'Tienda', 'Instalaciones', 'Marketing', '']);
});

console.log(fallos ? `Ideas QA FAILED · ${fallos} de ${corridas}` : `Ideas QA OK · ${corridas} casos: a quién le toca, filtros, fechas, links, equipo y pendientes`);
process.exit(fallos ? 1 : 0);
