// Inicio del portal de familias: las reglas (v2/familias/inicio.js), sin navegador.
import assert from 'node:assert/strict';
import { formaDe, rachaDe, suFuerte, tonoAsistencia, arcoDe, acentoDe } from '../v2/familias/metricas.js';
import { tiempoEnClub, resultadoProtocolo, PROTOCOLO_PARTIDO, PASOS_BECA, CONDUCTA_TANNER, nombreDeBeca } from '../v2/familias/guia.js';
import { estadoDelPase, ligaDelPase, qrSvg } from '../v2/familias/gafete.js';
import { vistaDeGafete, codigoDeLiga as codigoDeGafete } from '../v2/gafete/verifica.js';
import qrcode from '../vendor/qrcode.mjs';
import { escalaDe, puntosDe, comparar, nivelDe, radarSvg } from '../v2/familias/valoracion.js';
import { VALORES_TANNER, valorDeLaSemana, semanaIso, TRIFUERZA, INDICE_IDENTIDAD, INDICE_REGLAS, ICONOS, icono } from '../v2/familias/adn.js';
import { TANNER_DIMENSIONS } from '../v2/evaluation-guidance.js';
import { pendientesDe, proximoEvento, cuandoEs, saludo, avisosSinLeer, PASOS_PEDIDO, avanceDePedido, piezaTexto, misionesDe, temporadaDe, versionParaNino } from '../v2/familias/inicio.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }

const P1 = { id: 'p1', first_name: 'Jorge Alfonso' }, P2 = { id: 'p2', first_name: 'Sofía', balance: 300 };

prueba('pendientes en orden: pagar, firmar, fotos, documentos', () => {
  const r = pendientesDe([P1], { p1: { summary: { balance: 1250 }, documents: [{ type: 'curp', received: false }, { type: 'acta', received: true }] } },
    { p1: { image_consent: { status: 'sin_preguntar' }, consents: [{ code: 'reglamento', title: 'Reglamento', required: true, accepted_at: null }] } });
  assert.deepEqual(r.map(x => x.tipo), ['pago', 'firma', 'fotos', 'docs']);
  assert.equal(r[0].monto, 1250); assert.equal(r[0].ancla, 'famSaldo');
  assert.equal(r[0].titulo, 'Saldo pendiente de Jorge');
  assert.equal(r[1].titulo, 'Firmar: Reglamento');
  assert.equal(r[3].titulo, 'Falta 1 documento de Jorge');
});

prueba('con dos hijos se juntan y van por prioridad', () => {
  const r = pendientesDe([P1, P2], { p1: {}, p2: {} }, { p1: { image_consent: { status: 'sin_preguntar' } }, p2: {} });
  assert.deepEqual(r.map(x => [x.tipo, x.player]), [['pago', 'p2'], ['fotos', 'p1']]);
});

prueba('lo firmado, lo opcional y el permiso ya contestado no son pendientes', () => {
  const r = pendientesDe([P1], { p1: { summary: { balance: 0 } } }, { p1: { image_consent: { status: 'autoriza' }, consents: [
    { code: 'reglamento', title: 'R', required: true, accepted_at: '2026-10-01' },
    { code: 'opcional', title: 'O', required: false, accepted_at: null },
    { code: 'uso_de_imagen', title: 'Imagen', required: true, accepted_at: null }] } });
  assert.deepEqual(r, []);
});

prueba('un papel que el club actualizó vuelve a pedirse', () => {
  const r = pendientesDe([P1], {}, { p1: { consents: [{ code: 'reglamento', title: 'Reglamento', required: true, accepted_at: '2026-01-01', outdated: true }] } });
  assert.deepEqual(r.map(x => x.tipo), ['firma']);
});

prueba('lo próximo: el primer entrenamiento que no ha pasado, sin cumpleaños', () => {
  const ahora = Date.parse('2026-10-18T12:00:00Z');
  const e = proximoEvento([
    { kind: 'session', title: 'Ayer', starts_at: '2026-10-17T17:00:00Z' },
    { kind: 'birthday', title: 'Cumple', starts_at: '2026-10-18T13:00:00Z' },
    { kind: 'session', title: 'Pasado mañana', starts_at: '2026-10-20T17:00:00Z' },
    { kind: 'session', title: 'Mañana', starts_at: '2026-10-19T17:00:00Z' }], ahora);
  assert.equal(e.title, 'Mañana');
  assert.equal(proximoEvento([], ahora), null);
});

prueba('cuándo es: hoy, mañana o el día', () => {
  const ahora = new Date(2026, 9, 18, 9, 0);
  assert.match(cuandoEs(new Date(2026, 9, 18, 17, 0), ahora), /^Hoy · /);
  assert.match(cuandoEs(new Date(2026, 9, 19, 17, 0), ahora), /^Mañana · /);
  assert.match(cuandoEs(new Date(2026, 9, 25, 17, 0), ahora), /^domingo 25 de oct · /);
});

prueba('saludo según la hora y avisos sin leer', () => {
  assert.equal(saludo(new Date(2026, 9, 18, 8)), 'Buenos días');
  assert.equal(saludo(new Date(2026, 9, 18, 15)), 'Buenas tardes');
  assert.equal(saludo(new Date(2026, 9, 18, 21)), 'Buenas noches');
  assert.equal(avisosSinLeer([{ unread: true }, { unread: false }, { unread: true }]), 2);
  assert.equal(avisosSinLeer(null), 0);
});

// Mi pedido (22/10/2026): el papá ve en qué paso va el pedido de su hijo.
prueba('mi pedido: cinco pasos, del recibido al entregado', () => {
  assert.deepEqual(PASOS_PEDIDO, ['Recibido', 'Confirmado', 'Con el proveedor', 'Listo', 'Entregado']);
  assert.equal(avanceDePedido({ stage: 'por_validar' }).paso, 0);
  assert.equal(avanceDePedido({ stage: 'para_proveedor' }).paso, 1);
  assert.equal(avanceDePedido({ stage: 'con_proveedor' }).paso, 2);
  assert.equal(avanceDePedido({ stage: 'para_entregar' }).titulo, '¡Ya llegó! Pasa por él');
  assert.equal(avanceDePedido({ stage: 'entregado' }).paso, 4);
});
prueba('mi pedido: si falta pagar dice cuánto y ofrece pagar', () => {
  const a = avanceDePedido({ stage: 'por_cobrar', total: 1299, paid: 500 });
  assert.equal(a.titulo, 'Falta pagar $799.00'); assert.equal(a.pagar, true);
});
prueba('mi pedido: cada pieza se lee como la pidió', () => {
  assert.equal(piezaTexto({ description: 'Jersey Home', talla: '10', manga: 'larga', nombre: 'JULIÁN', numero: '17', quantity: 1 }), 'Jersey Home · Talla 10 · manga larga · JULIÁN · #17');
  assert.equal(piezaTexto({ description: 'Calcetas', quantity: 2 }), '2 × Calcetas');
});

/* Temporada Tanner (08/12/2026): los trámites como juego. */
const PW = { image_consent: { status: 'sin_preguntar' }, consents: [
  { code: 'privacidad', title: 'Aviso de privacidad', body: 'T', required: true, accepted_at: null },
  { code: 'reglamento', title: 'Reglamento', body: 'T', required: true, accepted_at: '2026-10-01', outdated: true },
  { code: 'visorias', title: 'Términos para visorías', body: 'T', required: false, accepted_at: null },
  { code: 'uso_de_imagen', title: 'Imagen', required: false, accepted_at: null }] };
prueba('misiones: papeles uno por uno, luego fotos, documentos y el pago al final', () => {
  const m = misionesDe([P1, P2], { p1: { summary: { balance: 0 }, documents: [{ type: 'curp', received: false }] }, p2: { summary: { balance: 300 } } }, { p1: PW, p2: {} });
  assert.deepEqual(m.map(x => x.tipo + (x.code ? ':' + x.code : '')), ['firma:privacidad', 'firma:reglamento', 'firma:visorias', 'fotos', 'docs', 'pago']);
  assert.equal(m[1].actualizado, true); assert.equal(m[2].opcional, true);
  assert.equal(m.at(-1).monto, 300);
});
prueba('misiones: sin pendientes no hay misiones', () => {
  assert.deepEqual(misionesDe([P1], { p1: { summary: { balance: 0 } } }, { p1: { image_consent: { status: 'autoriza' } } }), []);
});
prueba('temporada: cuenta logros, puntos y rango', () => {
  const t = temporadaDe([P1], { p1: { summary: { balance: 0 }, documents: [{ type: 'curp', received: true }] } }, { p1: PW });
  // privacidad(no) + reglamento(actualizado: sigue contando, no baja) + fotos(no) + curp(sí) = 2 de 4; el saldo no cuenta
  assert.deepEqual([t.hechos, t.total, t.pct, t.xp, t.rango, t.siguiente], [2, 4, 50, 100, 'Titular', 'Capitán']);
  const debe = temporadaDe([P1], { p1: { summary: { balance: 5000 }, documents: [{ type: 'curp', received: true }] } }, { p1: { image_consent: { status: 'autoriza' } } });
  assert.equal(debe.rango, 'Leyenda', 'deber dinero no baja la insignia');
  const todo = temporadaDe([P1], { p1: { summary: { balance: 0 } } }, { p1: { image_consent: { status: 'no_autoriza' }, consents: [{ code: 'r', required: true, accepted_at: '2026-10-01' }] } });
  assert.equal(todo.rango, 'Leyenda'); assert.equal(todo.pct, 100); assert.equal(todo.siguiente, null);
});

/* Guía Tanner (08/12/2026): tiempo en el club, beca y el juego del Jugador 12. */
prueba('tiempo en el club: meses completos, texto y cuánto falta para Lealtad', () => {
  const hoy = new Date('2026-12-08T12:00:00');
  assert.deepEqual(tiempoEnClub('2025-03-10', hoy), { meses: 20, anios: 1, texto: '1 año y 8 meses', faltanLealtad: 0 });
  assert.deepEqual(tiempoEnClub('2026-02-15', hoy), { meses: 9, anios: 0, texto: '9 meses', faltanLealtad: 9 });
  assert.equal(tiempoEnClub('2026-11-20', hoy).texto, 'Recién llegado');
  assert.equal(tiempoEnClub('2024-12-08', hoy).texto, '2 años');
  assert.equal(tiempoEnClub(null), null);
});
prueba('beca: nombre por modalidad o por tipo', () => {
  assert.equal(nombreDeBeca({ modality: 'lealtad', type: 'scholarship_partial' }), 'Beca Lealtad Tanner');
  assert.equal(nombreDeBeca({ type: 'sibling_discount' }), 'Beneficio Hermanos Tanners');
  assert.equal(nombreDeBeca(null), '');
});
prueba('Jugador 12: cada situación tiene 3 opciones, una correcta y su regla', () => {
  assert.ok(PROTOCOLO_PARTIDO.length >= 5);
  for (const q of PROTOCOLO_PARTIDO) {
    assert.equal(q.opciones.length, 3, q.id);
    assert.ok(q.correcta >= 0 && q.correcta < 3, q.id);
    assert.match(q.politica, /^[a-z0-9-]+$/, q.id);
  }
  assert.ok(new Set(PROTOCOLO_PARTIDO.map(q => q.correcta)).size > 1, 'la correcta no siempre está en el mismo lugar');
  assert.ok([...PASOS_BECA, ...CONDUCTA_TANNER].every(x => /^[a-z0-9-]+$/.test(x.politica)));
  assert.equal(resultadoProtocolo(7, 7).titulo, 'Jugador 12 de élite');
  assert.equal(resultadoProtocolo(5, 7).titulo, 'Jugador 12 en forma');
  assert.equal(resultadoProtocolo(2, 7).perfecto, false);
});

prueba('leer con el niño: el Código del Jugador va al final de los papeles, antes del pago', () => {
  const pw = { image_consent: { status: 'sin_preguntar' }, consents: [
    { code: 'codigo_jugador', title: 'Código del Jugador Tanner', body: 'Versión para el niño (60 segundos): «Soy Tanner.»', required: true, accepted_at: null },
    { code: 'reglamento', title: 'Reglamento', body: 'T', required: true, accepted_at: null }] };
  const m = misionesDe([P1, P2], { p1: { summary: { balance: 100 } }, p2: {} }, { p1: pw, p2: { consents: [{ code: 'privacidad', title: 'P', required: true, accepted_at: null }] } });
  assert.deepEqual(m.map(x => x.tipo + (x.code ? ':' + x.code : '')), ['firma:reglamento', 'fotos', 'firma:privacidad', 'firma:codigo_jugador', 'pago']);
  assert.equal(m[3].conTanner, true); assert.equal(m[3].paraNino, 'Soy Tanner.');
  assert.equal(versionParaNino('sin versión'), null);
});

prueba('métricas: forma, racha, su fuerte, tono y color por hermano', () => {
  const recent = [{ status: 'present' }, { status: 'late' }, { status: 'absent' }, { status: 'present' }, { status: 'excused' }, { status: null }];
  assert.deepEqual(formaDe(recent), ['just', 'si', 'no', 'tarde', 'si']);
  assert.equal(rachaDe(recent), 2);
  assert.equal(rachaDe([]), 0);
  assert.deepEqual(suFuerte([{ date: '2026-07-07', scores: { tecnica: 7, valores: 9, goalkeeper: {} } }]), { clave: 'valores', nombre: 'Espíritu', valor: 4.5, nivel: 'Alto nivel' });
  assert.equal(suFuerte([{ date: '2026-10-05', scores: {} }, { date: '2026-09-21', scores: { tecnica: 3, mentalidad: 4 } }]).nombre, 'Mentalidad');
  assert.equal(suFuerte([]), null);
  assert.deepEqual([tonoAsistencia(85), tonoAsistencia(85, true), tonoAsistencia(60), tonoAsistencia(null)], ['ok', 'atencion', 'bajo', 'sindato']);
  assert.ok(Math.abs(arcoDe(50).lleno * 2 - arcoDe(50).total) < 0.05); assert.equal(arcoDe(150).lleno, arcoDe(150).total);
  assert.deepEqual([0, 1, 2, 3].map(acentoDe), ['oro', 'teal', 'crema', 'oro']);
});

prueba('ADN Tanner: 8 valores del Once Ideal, uno por semana, todo con ícono y liga', () => {
  assert.equal(VALORES_TANNER.length, 8);
  assert.deepEqual(VALORES_TANNER.map(v => v.n), ['02', '03', '04', '05', '06', '07', '08', '09']);
  for (const v of VALORES_TANNER) { assert.ok(v.frase && v.cancha && v.forma && v.pregunta, v.id); assert.ok(ICONOS[v.id], v.id); }
  assert.equal(semanaIso(new Date(2026, 11, 8)), 50); assert.equal(semanaIso(new Date(2027, 0, 1)), 53);
  // Lunes a domingo es el mismo valor; el lunes siguiente cambia.
  assert.equal(valorDeLaSemana(new Date(2026, 11, 7)), valorDeLaSemana(new Date(2026, 11, 13)));
  assert.notEqual(valorDeLaSemana(new Date(2026, 11, 13)), valorDeLaSemana(new Date(2026, 11, 14)));
  // Perfil Tanner: cada dimensión del profe tiene ícono y cae en la trifuerza.
  for (const d of TANNER_DIMENSIONS) { assert.ok(ICONOS[d.key], d.key); assert.ok(TRIFUERZA.some(t => t.dims.includes(d.key)), d.key); }
  for (const x of [...INDICE_IDENTIDAD, ...INDICE_REGLAS]) { assert.match(x.href, /^\/centro-tanner\//); assert.ok(ICONOS[x.icono], x.icono); }
  assert.match(icono('amor'), /^<svg[^>]+aria-hidden="true"/); assert.equal(icono('no-existe'), '');
});

prueba('valoración: dos escalas a 1-5, sube o baja contra la anterior y radar', () => {
  const vieja = { date: '2026-07-07', scores: { tecnica: 8, valores: 8, intensidad: 3, mentalidad: 7, inteligencia: 8 } };
  const nueva = { date: '2026-10-05', scores: { tecnica: 3, valores: 5, intensidad: 1, mentalidad: 0, inteligencia: 3 } };
  const sinMayorA5 = { date: '2026-07-29', scores: { valores: 5, tecnica: 0 } };
  assert.deepEqual([escalaDe(vieja), escalaDe(nueva), escalaDe(sinMayorA5)], [10, 5, 10]);
  assert.deepEqual(puntosDe(vieja), { tecnica: 4, inteligencia: 4, intensidad: 1.5, mentalidad: 3.5, valores: 4 });
  assert.equal(puntosDe(nueva).mentalidad, null, '0 es sin evidencia');
  const c = comparar(nueva, vieja);
  assert.deepEqual([c.tecnica.tendencia, c.valores.tendencia, c.inteligencia.tendencia, c.mentalidad], ['baja', 'sube', 'baja', null]);
  assert.equal(c.valores.delta, 1);
  assert.equal(comparar({ date: '2026-10-05', scores: { tecnica: 4 } }, { date: '2026-09-21', scores: { tecnica: 3.6 } }).tecnica.tendencia, 'igual');
  assert.deepEqual([nivelDe(3), nivelDe(4.5), nivelDe(null)], ['En nivel', 'Alto nivel', 'Sin evidencia']);
  const svg = radarSvg(nueva, vieja);
  assert.equal((svg.match(/rad-ahora/g) || []).length, 1); assert.equal((svg.match(/rad-antes/g) || []).length, 1);
  assert.equal((svg.match(/rad-punto/g) || []).length, 4); assert.match(svg, /ESPÍRITU/);
});

prueba('gafete: vigente solo pagado o de cortesía, QR a la verificación y la verificación no dice de quién es', () => {
  const hoy = new Date(2026, 11, 9);
  assert.equal(estadoDelPase({ status: 'issued', balance: 0, expires_on: '2026-12-31' }, hoy), 'vigente');
  assert.equal(estadoDelPase({ status: 'approved', balance: 0, expires_on: '2026-12-31' }, hoy), 'vigente');
  assert.equal(estadoDelPase({ status: 'approved', balance: 500, is_courtesy: true }, hoy), 'vigente');
  assert.equal(estadoDelPase({ status: 'issued', balance: 500 }, hoy), 'por_pagar');
  assert.equal(estadoDelPase({ status: 'requested' }, hoy), 'en_revision');
  assert.equal(estadoDelPase({ status: 'issued', balance: 0, expires_on: '2026-12-08' }, hoy), 'vencido');
  assert.equal(estadoDelPase({ status: 'revoked' }, hoy), 'vencido');
  assert.equal(ligaDelPase({ verify_token: 'Abc_123-xyzABCDEFGHIJ' }, 'https://app.tannerycity.com/'), 'https://app.tannerycity.com/gafete/#Abc_123-xyzABCDEFGHIJ');
  assert.equal(ligaDelPase({}, 'https://x'), '');
  assert.match(qrSvg(qrcode, 'https://app.tannerycity.com/gafete/#Abc'), /^<svg viewBox="0 0 \d+ \d+"[^>]*role="img"/);
  assert.equal(codigoDeGafete('#Abc_123-xyzABCDEFGHIJ'), 'Abc_123-xyzABCDEFGHIJ'); assert.equal(codigoDeGafete('#corto'), '');
  const v = vistaDeGafete({ estado: 'vigente', club: 'Club', placas: 'abc123', vehiculo: 'Honda', folio: 'TC002', temporada: 2026, vence: '2026-12-31', nombre: 'Niño' });
  assert.deepEqual([v.titulo, v.placas, v.temporada, v.nombre], ['Puede entrar', 'ABC123', '2026', undefined]);
  assert.deepEqual(Object.keys(vistaDeGafete({ estado: 'vencido', club: 'C', placas: 'X' })).sort(), ['club', 'estado', 'texto', 'titulo', 'tono']);
  assert.equal(vistaDeGafete({ estado: 'lo-que-sea' }).estado, 'no_valido');
});

if (fallos) { console.error(`Inicio familias QA FAILED · ${fallos} de ${corridas}`); process.exit(1); }
console.log(`Inicio familias QA OK · ${corridas} casos: pendientes, lo próximo, cuándo es, saludo, avisos sin leer, mi pedido, la temporada (misiones y rango) la Guía Tanner, las métricas y el ADN Tanner`);
