/* Tanner LIVE · marcador en vivo (20/12/2026).
 * Lo que se decide sin red: el reloj con la hora del servidor, la barra (sólo
 * texto escapado y colores validados) y qué lee cada pantalla. La base se
 * prueba en supabase/tests/tanner-live/pruebas-marcador.sql y las pantallas en
 * scripts/qa-humo-live.mjs.
 */
import fs from 'node:fs';
import { segundosDe, desfaseDe, textoReloj, letraPara, barraHtml, PERIODOS } from '../v2/live/marcador.js';

let fallos = 0, n = 0;
const revisa = (t, ok, d = '') => { n++; if (!ok) { fallos++; console.error(` - ${t}${d ? ` · ${d}` : ''}`); } };

const ahora = Date.parse('2026-12-20T20:00:00Z');
const base = { ok: true, visible: true, periodo: '1t', ahora: '2026-12-20T20:00:00Z', patrocinios: [],
  local: { nombre: 'Tannery City', corto: 'TAN', color: '#0b2a33', goles: 2 }, visita: { nombre: 'Rayos', corto: 'RAY', color: '#ffcc00', goles: 1 },
  reloj: { base: 600, desde: '2026-12-20T19:58:00Z', corriendo: true } };

// Reloj.
revisa('corriendo: base + lo que lleva desde que arrancó', segundosDe(base, 0, ahora) === 720);
revisa('pausado: sólo la base', segundosDe({ ...base, reloj: { base: 600, desde: null, corriendo: false } }, 0, ahora) === 600);
revisa('un teléfono con la hora mal (10 s atrasado) marca lo mismo que el servidor',
  segundosDe(base, desfaseDe(base, ahora - 10000), ahora - 10000) === 720);
revisa('nunca negativo ni más de 9:59:59', segundosDe({ ...base, reloj: { base: 0, desde: '2026-12-20T20:05:00Z', corriendo: true } }, 0, ahora) === 0
  && segundosDe({ ...base, reloj: { base: 35990, desde: '2026-12-20T19:00:00Z', corriendo: true } }, 0, ahora) === 35999);
revisa('formato 00:00', textoReloj(0) === '00:00' && textoReloj(2705) === '45:05' && textoReloj(6000) === '100:00');
revisa('letra blanca sobre colores oscuros, negra sobre claros', letraPara('#0b2a33') === '#fff' && letraPara('#ffcc00') === '#000' && letraPara('#ffffff') === '#000' && letraPara('nada') === '#fff');

// Barra.
const h = barraHtml(base, { segundos: 720 });
revisa('la barra dice equipos, marcador y reloj', /TAN/.test(h) && /RAY/.test(h) && /<b>2<\/b>/.test(h) && /<b>1<\/b>/.test(h) && /12:00/.test(h) && /1T/.test(h));
revisa('oculto: no se dibuja nada', barraHtml({ ...base, visible: false }) === '' && barraHtml({ ok: false }) === '' && barraHtml(null) === '');
revisa('medio tiempo con el reloj parado dice "Medio tiempo"', /Medio tiempo/.test(barraHtml({ ...base, periodo: 'mt', reloj: { base: 2700, corriendo: false } }, { segundos: 2700 })));
const malo = barraHtml({ ...base, local: { ...base.local, nombre: '<img src=x onerror=alert(1)>', corto: '<b>', color: 'red;background:url(x)' } }, { segundos: 0,
  patrocinio: { nombre: '"><script>alert(1)</script>', logo: 'javascript:alert(1)" onerror="x' } });
revisa('nombres y patrocinadores van escapados (sin HTML inyectado)', !/<img src=x/.test(malo) && !/<script>/.test(malo) && !/onerror="x/.test(malo));
revisa('un color que no es #rrggbb no entra al estilo', !/red;background/.test(malo) && /background:#0b2a33/.test(malo));
const conPatro = barraHtml(base, { segundos: 0, patrocinio: { nombre: 'Red Bull', logo: 'https://x.supabase.co/storage/v1/object/sign/a.png?token=t' } });
revisa('el patrocinador sale con su logo', /<img src="https:\/\/x\.supabase\.co/.test(conPatro) && /alt="Red Bull"/.test(conPatro));
revisa('patrocinador sin logo: su nombre', /<em>Tienda TCP<\/em>/.test(barraHtml(base, { segundos: 0, patrocinio: { nombre: 'Tienda TCP', logo: null } })));
revisa('los periodos del control', Object.keys(PERIODOS).join() === 'pre,1t,mt,2t,te,pen,fin');

// Pantallas: quién lee qué.
const obs = fs.readFileSync(new URL('../v2/marcador/app.js', import.meta.url), 'utf8');
const ctl = fs.readFileSync(new URL('../v2/marcador/control/app.js', import.meta.url), 'utf8');
revisa('OBS sólo lee (v2_live_marcador_ver), sin sesión', /v2_live_marcador_ver/.test(obs) && !/v2_live_marcador_control/.test(obs) && /persistSession: false/.test(obs));
revisa('el control entra sin sesión, con su enlace', /persistSession: false/.test(ctl) && /v2_live_marcador_control/.test(ctl));
const html = fs.readFileSync(new URL('../v2/marcador/index.html', import.meta.url), 'utf8');
revisa('OBS: fondo transparente', /background:transparent/.test(html));
const vercel = fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8');
revisa('rutas /marcador/ y /marcador/control/', vercel.includes('"/marcador/control/"') && vercel.includes('"source":"/marcador/"'));

console.log(`qa-marcador · ${n - fallos}/${n}`);
if (fallos) process.exit(1);
