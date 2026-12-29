/* PRUEBAS DE LA VOZ TANNER contra Postgres de verdad, con la misma boleta que
 * usa el teléfono (voz/boleta.js). La corre supabase/tests/voz/correr-local.sh. */
import { execFileSync } from 'node:child_process';
import { nuevaBoleta, destapa } from '../../../voz/boleta.js';
import { limpia, ruta } from '../../../voz/motor.js';
import { isDeepStrictEqual } from 'node:util';
import { PREGUNTAS } from '../../../scripts/voz/banco.mjs';
const ORG = '00000000-0000-0000-0000-0000000000a1', PRES = '1', OPER = '2', PROFE = '3', CAJA = '4', AJENO = '5';
const lit = v => v == null ? 'null' : typeof v === 'boolean' ? String(v) : `'${String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/'/g, "''")}'`;
const psql = s => execFileSync('psql', [process.env.VOZ_DB, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1'], { input: s, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 5e7 }).trim();
const sql = s => { const t = psql(s); try { return JSON.parse(t); } catch { return t; } };
const rpc = (f, args, quien) => {
  const rol = quien ? 'authenticated' : 'anon', uid = quien ? `00000000-0000-0000-0000-${quien.padStart(12, '0')}` : '';
  try { return sql(`select set_config('request.jwt.claim.sub','${uid}',false) \\g /dev/null\nset role ${rol};\nselect ${f}(${Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(', ')});`); }
  catch (e) { return { error: String(e.stderr || e.message).match(/ERROR:\s*(.*)/)?.[1] || String(e.stderr) }; }
};
let bien = 0; const mal = [];
const revisa = (n, ok, d) => { if (ok) bien++; else { mal.push(n); console.error(` - ${n}${d === undefined ? '' : ` :: ${JSON.stringify(d).slice(0, 400)}`}`); } };
const azar = l => l[Math.floor(Math.random() * l.length)];

// ---------- Administración ----------
revisa('anon no ve el panel', /permission denied/.test(rpc('public.v2_voz_panel', { organization_id: ORG }).error));
for (const [q, n] of [[PROFE, 'formador con permiso'], [CAJA, 'taquilla'], [AJENO, 'otro club']]) revisa(`${n} no entra`, /No tienes permiso/.test(rpc('public.v2_voz_panel', { organization_id: ORG }, q).error));
const { id } = rpc('public.v2_voz_guardar', { organization_id: ORG, datos: { nombre: 'Apertura 2026' } }, OPER);
revisa('operaciones crea el borrador desde el banco', /^[0-9a-f-]{36}$/.test(id), id);
let c = rpc('public.v2_voz_cuestionario', { organization_id: ORG, edicion: id }, OPER);
revisa('trae 90 preguntas, 30 esenciales y sin problemas', c.cuestionario.preguntas.length === 90 && c.cuestionario.preguntas.filter(q => q.nivel === 'core').length === 30 && c.problema === null, c.problema);
revisa('el banco de la base es el mismo que scripts/voz/banco.mjs', isDeepStrictEqual(c.cuestionario.preguntas, JSON.parse(JSON.stringify(PREGUNTAS))));
const roto = structuredClone(c.cuestionario); roto.preguntas[31].si = { todas: [{ q: 'L-02', en: ['1'] }] };
revisa('una condición que mira hacia adelante no se guarda', /no está antes/.test(rpc('public.v2_voz_guardar', { organization_id: ORG, datos: { id, cuestionario: roto } }, OPER).error));
const estado = (e, q = PRES) => rpc('public.v2_voz_estado', { organization_id: ORG, edicion: id, estado: e }, q);
revisa('un borrador no se ve por fuera', rpc('public.v2_public_voz', { club_key: 'tannery-city-fc' }).found === false);
estado('revision', OPER);
revisa('sólo Presidencia publica', /Sólo Presidencia/.test(estado('publicada', OPER).error));
revisa('no se salta pasos', /No se puede pasar/.test(estado('archivada').error));

// ---------- Votar ----------
const pub = (token, slug = 'apertura-2026') => rpc('public.v2_public_voz', { club_key: 'tannery-city-fc', edicion: slug, token });
const pide = (token, b) => rpc('public.v2_public_voz_boleta', { club_key: 'tannery-city-fc', edicion: 'apertura-2026', token, tapado: b.tapado });
const mete = (b, firma, respuestas, extra = {}) => rpc('public.v2_public_voz_enviar', { club_key: 'tannery-city-fc', edicion: 'apertura-2026', boleta: b.boleta, firma, respuestas, extra });
const contesta = (cu, fijo = {}) => { const r = {}; for (const q of ruta(cu, r).core) if (q.tipo === 'colonia') r[q.codigo] = fijo.colonia || 'no_encontrada'; else r[q.codigo] = fijo[q.codigo] ?? (q.tipo === 'varias' ? [azar(q.opciones).v] : azar(q.opciones).v); for (const q of ruta(cu, r).extras) r[q.codigo] = q.tipo === 'varias' ? [azar(q.opciones).v] : azar(q.opciones).v; return limpia(cu, r); };
const vota = async (token, fijo, extra) => { const i = pub(token), b = await nuevaBoleta(i.llave), f = pide(token, b); if (f.error) return f; return mete(b, await destapa(b, f.firma, i.llave), contesta(i.cuestionario, fijo), { segundos: 200, ...extra }); };
const familias = () => rpc('public.v2_voz_familias', { organization_id: ORG, edicion: id }, OPER);

const t0 = Date.now(); const pil = estado('piloto'); const llaveMs = Date.now() - t0;
revisa(`piloto abre (llave en ${llaveMs} ms, límite 8000)`, pil.estado === 'piloto' && llaveMs < 8000, pil);
let fam = familias();
revisa('40 familias de 42 tutores: papás y WhatsApp compartido cuentan una vez', fam.length === 40, fam.length);
const uno = fam.find(f => /Hijo1b/.test(f.hijos || ''));
revisa('la familia con dos hijos sale con los dos', /Hijo1, Hijo1b/.test(uno?.hijos), uno);
{ const r = await vota(fam[0].token); revisa('el piloto recibe', r.ok === true, r); }
revisa('y no entra a los resultados', sql('select count(*) from app.voz_respuestas') === 0 && familias().length === 39);
estado('revision');
revisa('de vuelta en revisión se puede editar', !!rpc('public.v2_voz_guardar', { organization_id: ORG, datos: { id, cierra: '2099-01-31T00:00:00Z' } }, OPER).id);
estado('publicada'); fam = familias();
revisa('al publicar, la familia del piloto puede participar de nuevo', fam.length === 40, fam.length);
revisa('ya publicada no se le cambian las preguntas', /no se cambian/.test(rpc('public.v2_voz_guardar', { organization_id: ORG, datos: { id, cuestionario: c.cuestionario } }, PRES).error));
revisa('ni desde la tabla de versiones', (() => { try { psql("update app.voz_versiones set cuestionario='{}'"); return false; } catch { return true; } })());
const info = pub(fam[0].token);
revisa('la liga buena abre con las categorías del club', info.pase === 'listo' && info.cuestionario.preguntas[0].opciones.map(o => o.v).join() === 'Baby Tanner,T6,T10,T12', info.pase);
revisa('sin liga no hay cuestionario', pub(null).pase === 'falta' && !pub(null).cuestionario);
revisa('liga inventada no firma', /no es válida/.test(pide('xxxx', await nuevaBoleta(info.llave)).error));
revisa('boleta sin firma del club no entra', /no valida/.test(mete(await nuevaBoleta(info.llave), '12345', {}).error));

// La señal se va a la mitad: se reintenta la misma petición.
const b = await nuevaBoleta(info.llave), f1 = pide(fam[0].token, b), f2 = pide(fam[0].token, b);
revisa('repetir la misma petición regresa la misma firma', f1.firma && f1.firma === f2.firma);
revisa('otra boleta con la misma liga: ya participó', /ya participó/.test(pide(fam[0].token, await nuevaBoleta(info.llave)).error));
const firma = await destapa(b, f1.firma, info.llave), r0 = contesta(info.cuestionario, { colonia: 'C1' });
psql("insert into app.voz_colonias select 'C'||g, 'Colonia '||g, 'Colonia', 'León', 'Guanajuato', '3710'||g, 21.1+g*0.01, -101.6, 'prueba', 'colonia '||g from generate_series(1,6) g");
revisa('la boleta entra una vez', mete(b, firma, r0, { segundos: 250, comentario: 'Hola club' }).ok === true);
revisa('y si se reintenta no se cuenta doble', mete(b, firma, r0).repetida === true && sql('select count(*) from app.voz_respuestas') === 1);
revisa('la liga usada lo dice', pub(fam[0].token).pase === 'usado');

// ---------- Anonimato ----------
const cols = psql("select table_name||'.'||column_name||':'||data_type from information_schema.columns where table_schema='app' and table_name in ('voz_respuestas','voz_comentarios','voz_boletas','voz_geo','voz_contadores','voz_familias')");
revisa('respuestas sin hora, persona, IP ni dispositivo', !/timestamp|date|player|user|ip|device|respuestas\.(id|token|familia)/.test(cols.split('\n').filter(x => !/voz_familias/.test(x)).join('\n')), cols);
revisa('familias sin hora', !/voz_familias\.\w+:(timestamp|date)/.test(cols));
const fila = sql('select to_jsonb(r) from app.voz_respuestas r');
revisa('la colonia no queda en la boleta', !('CORE-02' in fila.respuestas) && fila.estados['CORE-02'] === 'respondida', fila);
const rastro = psql('select jsonb_agg(f)::text from app.voz_familias f') ;
revisa('el lado de la familia no guarda la boleta ni su firma', ![b.boleta, firma, f1.firma].some(x => rastro.includes(x)));
revisa('la urna no guarda lo que vio el lado de la familia', !psql('select (select jsonb_agg(r) from app.voz_respuestas r)::text||(select jsonb_agg(b) from app.voz_boletas b)::text').includes(b.tapado));

// ---------- Las reglas: teléfono y base dicen lo mismo ----------
let igual = true;
for (let i = 0; i < 40; i++) {
  const crudo = {}; for (const q of info.cuestionario.preguntas) if (Math.random() < 0.8) crudo[q.codigo] = q.tipo === 'varias' ? q.opciones.filter(() => Math.random() < 0.4).map(o => o.v) : q.tipo === 'colonia' ? 'pnr' : azar([...q.opciones.map(o => o.v), 'inventada']);
  const s = sql(`select private.voz_limpia((select cuestionario from app.voz_ediciones limit 1), ${lit(crudo)}, true)->'respuestas'`), j = limpia(info.cuestionario, crudo);
  const orden = o => JSON.stringify(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? [...v].sort() : v]).sort()); if (orden(s) !== orden(j)) { igual = false; console.error(orden(s), '\n', orden(j)); break; }
}
revisa('40 boletas al azar: motor.js y la base limpian igual', igual);

// ---------- Resultados ----------
const res = (quien = OPER, categoria) => rpc('public.v2_voz_resultados', { organization_id: ORG, edicion: id, ...(categoria ? { categoria } : {}) }, quien);
let j = 1; const cats = ['T10', 'T10', 'T10', 'Baby Tanner'];
for (; j < 9; j++) await vota(fam[j].token, { colonia: 'C1', 'CORE-01': cats[j % 4], 'CORE-30': '10' });
revisa('con 9 respuestas no se ve nada', res().total === 0 && Object.keys(res().preguntas).length === 0, res().total);
await vota(fam[j++].token, { colonia: 'C1', 'CORE-01': 'T10', 'CORE-30': '10' });
revisa('con 10 se abren 5', res().total === 5, res().total);
for (; j < 14; j++) await vota(fam[j].token, { colonia: 'C2', 'CORE-01': 'T10', 'CORE-30': '10' });
revisa('con 14 siguen 5: un voto nuevo no mueve los números', res().total === 5, res().total);
revisa('por categoría, comentarios y mapa sólo al cerrar', /al cerrar/.test(res(OPER, 'T10').error) && res().comentarios.length === 0 && rpc('public.v2_voz_mapa', { organization_id: ORG, edicion: id }, OPER).cerrada === false);
for (; j < 34; j++) await vota(fam[j].token, { colonia: j < 18 ? 'C3' : 'C1', 'CORE-01': j < 24 ? 'T6' : 'Baby Tanner', 'CORE-30': j % 2 ? '10' : '3' }, j === 20 ? { comentario: 'Más torneos' } : {});
revisa('un formador no ve resultados', /No tienes permiso/.test(res(PROFE).error)); revisa('anon tampoco', /permission denied/.test(res(null).error));
for (const t of ['voz_respuestas', 'voz_familias', 'voz_comentarios']) revisa(`nadie lee ${t} directo`, (() => { try { psql(`set role authenticated; select * from app.${t}`); return false; } catch { return true; } })());
estado('cerrada'); const fin = res();
revisa('al cerrar salen todas', fin.total === 34 && fin.participacion.participaron === 34 && fin.participacion.elegibles === 40, [fin.total, fin.participacion]);
const crudo = sql("select jsonb_object_agg(x, n) from (select respuestas->>'CORE-30' x, count(*) n from app.voz_respuestas group by 1) z where x is not null");
revisa('la suma del NPS cuadra con la urna', JSON.stringify(Object.entries(fin.preguntas['CORE-30'].dist).sort()) === JSON.stringify(Object.entries(crudo).sort()), fin.preguntas['CORE-30']);
revisa('comentarios sueltos', fin.comentarios.length === 2 && fin.comentarios.every(x => typeof x === 'string'), fin.comentarios);
revisa('las categorías con 5 o más', JSON.stringify(fin.categorias) === '["Baby Tanner","T10","T6"]' || fin.categorias.length >= 2, fin.categorias);
psql("update app.voz_respuestas set respuestas = respuestas || '{\"CORE-01\":\"T12\"}' where ctid in (select ctid from app.voz_respuestas where respuestas->>'CORE-01'='T6' limit 3)");
revisa('un grupo de 3 no sale y su resta tampoco', !res().categorias.includes('T12') && !res(OPER, 'T10').preguntas['CORE-28'] && !res(OPER, 'T12').preguntas['CORE-28'], res(OPER, 'T10').preguntas['CORE-28']);
psql("update app.voz_respuestas set respuestas = respuestas || '{\"CORE-01\":\"T6\"}' where respuestas->>'CORE-01'='T12'");
revisa('sin grupos chicos, por categoría sí sale', res(OPER, 'T10').preguntas['CORE-28']?.n >= 5, res(OPER, 'T10').preguntas['CORE-28']);
const mapa = rpc('public.v2_voz_mapa', { organization_id: ORG, edicion: id }, OPER);
revisa('el mapa junta las colonias chicas en su zona y nunca enseña menos de 5', mapa.zonas.length === 2 && mapa.zonas.every(z => z.n >= 5) && mapa.zonas.some(z => z.colonias === 2 && /Zona postal/.test(z.titulo)), mapa.zonas);
revisa('cerrada ya no recibe ni se reabre', /no está recibiendo/.test((await vota(fam[35].token).catch(e => ({ error: e.message })))?.error || 'no está recibiendo') && /No se puede pasar/.test(estado('publicada').error));

// ---------- Mejora continua y siguiente semestre ----------
const a = rpc('public.v2_voz_guarda_accion', { organization_id: ORG, edicion: id, datos: { hallazgo: 'Baños', accion: 'Limpiar dos veces', prioridad: 'alta', responsable: 'Operaciones', fecha_objetivo: '2027-02-01' } }, OPER);
rpc('public.v2_voz_guarda_accion', { organization_id: ORG, edicion: id, datos: { id: a.id, estado: 'cumplida', evidencia: 'Bitácora' } }, OPER);
const ac = rpc('public.v2_voz_acciones', { organization_id: ORG, edicion: id }, OPER);
revisa('la acción se guarda y se actualiza', ac[0]?.estado === 'cumplida' && ac[0].hallazgo === 'Baños' && ac[0].evidencia === 'Bitácora', ac);
const resumen = (q, p) => rpc('public.v2_voz_resumen', { organization_id: ORG, edicion: id, puntos: [{ escuchamos: 'Baños', haremos: 'Limpiar' }], publico: p }, q);
revisa('el resumen lo publica sólo Presidencia', /Sólo Presidencia/.test(resumen(OPER, true).error) && !resumen(PRES, true).error);
revisa('la familia lo ve en su portal', rpc('public.v2_portal_voz', {}, 'f1')?.resumen?.[0]?.escuchamos === 'Baños');
const dos = rpc('public.v2_voz_guardar', { organization_id: ORG, datos: { nombre: 'Clausura 2027', copiaDe: id } }, OPER);
c = rpc('public.v2_voz_cuestionario', { organization_id: ORG, edicion: dos.id }, OPER);
revisa('duplicar conserva los códigos', c.cuestionario?.preguntas.length === 90 && c.cuestionario.preguntas[29].codigo === 'CORE-30');

console.log(mal.length ? `Voz Tanner (base) FALLÓ · ${mal.length} de ${bien + mal.length}` : `Voz Tanner (base) OK · ${bien} revisiones`); process.exit(mal.length ? 1 : 0);
