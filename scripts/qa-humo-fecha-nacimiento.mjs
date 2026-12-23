/* Fecha de nacimiento en tres listas (23/12/2026). Valores límite, primero en
 * las reglas y luego tocando las listas en el navegador. Hermética.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { diasDelMes, topes, motivo } from '../v2/fecha-nacimiento.js';
const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const errores = []; let n = 0;
const igual = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) errores.push(`${m}: esperaba ${JSON.stringify(b)}, salió ${JSON.stringify(a)}`); };

// 1. Último día de cada mes, y febrero en cada tipo de año.
igual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => diasDelMes(m, 2019)), [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], 'días de cada mes');
for (const [a, d] of [[2016, 29], [2020, 29], [2024, 29], [2019, 28], [2023, 28], [2025, 28], [2000, 29], [1900, 28], [2100, 28]]) igual(diasDelMes(2, a), d, `febrero de ${a}`);
igual(diasDelMes(2, 0), 29, 'febrero sin año todavía');
igual(diasDelMes(0, 0), 31, 'sin mes todavía');
// Contra el calendario, día por día, de 1920 a 2030.
let mal = 0;
for (let a = 1920; a <= 2030; a++) for (let m = 1; m <= 12; m++) for (let d = 1; d <= 31; d++) {
  const f = new Date(Date.UTC(a, m - 1, d)), existe = f.getUTCMonth() === m - 1;
  if (existe !== d <= diasDelMes(m, a) || existe !== !motivo({ dia: d, mes: m, anio: a }, '2031-12-31')) mal++;
}
igual(mal, 0, 'todas las fechas de 1920 a 2030');
// Hoy sí, mañana no.
igual(topes({ mes: 12, anio: 2026 }, '2026-12-23'), { meses: 12, dias: 23 }, 'tope: hoy');
igual(topes({ mes: 11, anio: 2026 }, '2026-12-23'), { meses: 12, dias: 30 }, 'tope: el mes pasado');
igual(topes({ mes: 1, anio: 2027 }, '2027-01-01'), { meses: 1, dias: 1 }, 'tope: 1 de enero');
igual(topes({ mes: 2, anio: 2028 }, '2028-02-29'), { meses: 2, dias: 29 }, 'tope: hoy es 29 de febrero');

// 2. En pantalla.
const T = { '.js': 'text/javascript', '.css': 'text/css' };
const PAG = '<!doctype html><html lang="es"><meta charset="utf-8"><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/public-form.css"><body><form id="f" class="form-grid"><label>Fecha de nacimiento *<input id="x" name="nace" type="date" max="2026-12-23" required></label><button>Enviar</button></form><script type="module">import{fechaNacimiento as f}from"/v2/fecha-nacimiento.js";window.ev=[];for(const e of["input","change"])x.addEventListener(e,()=>ev.push(e+":"+x.value));f(x);f(x);window.listo=1</script>';
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0], f = path.join(RAIZ, p); if (p === '/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAG); } if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const p = await nav.newPage({ viewport: { width: 390, height: 700 } });
p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
const carga = async () => { await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.listo); };
const pon = async (d, m, a) => { for (const [c, v] of [['dia', d], ['mes', m], ['anio', a]]) if (v !== undefined) await p.selectOption(`.fn-${c}`, String(v)); };
const lee = () => p.evaluate(() => ({ v: x.value, aviso: document.querySelector('.fn-aviso').textContent, d: document.querySelector('.fn-dia').value, dias: document.querySelector('.fn-dia').options.length - 1 }));
const caso = async (nombre, elige, espera) => { await carga(); for (const e of elige) await pon(...e); const r = await lee(); for (const k of Object.keys(espera)) { if (espera[k] instanceof RegExp) igual(espera[k].test(r[k]), true, `${nombre} · ${k} (${r[k]})`); else igual(r[k], espera[k], `${nombre} · ${k}`); } };
const U = undefined;
await caso('llega vacía', [], { v: '', dias: 31, aviso: '' });
await caso('15 de marzo de 2018', [[15, 3, 2018]], { v: '2018-03-15', dias: 31, aviso: '' });
await caso('29 de febrero de 2020 sí existe', [[29, 2, 2020]], { v: '2020-02-29', dias: 29, aviso: '' });
await caso('29 de febrero de 2019 no existe', [[29, 2, 2019]], { v: '', d: '', dias: 28, aviso: /En 2019 no hubo 29 de febrero/ });
await caso('28 de febrero de 2019 sí', [[28, 2, 2019]], { v: '2019-02-28', dias: 28, aviso: '' });
await caso('31 y luego febrero', [[31, 2]], { v: '', d: '', dias: 29, aviso: /El 31 de febrero no existe/ });
await caso('30 y luego febrero', [[30, 2]], { d: '', aviso: /El 30 de febrero no existe/ });
await caso('31 y luego abril', [[31, 4]], { d: '', dias: 30, aviso: /El 31 de abril no existe/ });
await caso('30 de abril sí', [[30, 4, 2018]], { v: '2018-04-30', aviso: '' });
await caso('de bisiesto a normal quita el día', [[29, 2, 2020], [U, U, 2021]], { v: '', d: '', aviso: /2021/ });
await caso('y al corregir se quita el aviso', [[29, 2, 2021], [28]], { v: '2021-02-28', aviso: '' });
await caso('hoy sí', [[23, 12, 2026]], { v: '2026-12-23', dias: 23, aviso: '' });
await caso('mañana no', [[24, 12, 2026]], { v: '', d: '', aviso: /todavía no llega/ });
// Eventos: 'change' sólo cuando ya está completa.
await carga(); await pon(15, 3); igual(await p.evaluate(() => ev), [], 'a medias no avisa nada');
await pon(U, U, 2018); igual(await p.evaluate(() => ev), ['input:2018-03-15', 'change:2018-03-15'], 'completa avisa una vez');
await pon(''); igual(await p.evaluate(() => ev.slice(2)), ['input:'], 'quitar el día no cuenta como borrar la fecha');
// Lo que ya usaba el campo sigue igual: llenarlo, limpiarlo, bloquearlo, el formulario.
await p.evaluate(() => { x.value = '2016-02-29'; }); igual((await lee()).d, '29', 'ponerle valor llena las listas');
igual(await p.evaluate(() => new FormData(f).get('nace')), '2016-02-29', 'el formulario lo manda');
await p.evaluate(() => { x.disabled = true; }); await p.waitForFunction(() => document.querySelector('.fn-anio').disabled); n++;
await p.evaluate(() => { x.disabled = false; f.reset(); }); await p.waitForTimeout(50); igual((await lee()).d, '', 'reiniciar lo limpia');
igual(await p.evaluate(() => f.checkValidity()), false, 'vacía y obligatoria: no deja enviar');
await pon(1, 1, 2020); igual(await p.evaluate(() => f.checkValidity()), true, 'completa: deja enviar');
igual(await p.$$eval('.fn', x => x.length), 1, 'no se duplica');
for (const w of [320, 390, 430]) { await p.setViewportSize({ width: w, height: 700 }); igual(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && new Set([...document.querySelectorAll('.fn select')].map(e => e.getBoundingClientRect().top)).size), 1, `en una línea y sin desborde a ${w}px`); }
await nav.close(); srv.close();

// 3. Ninguna fecha de nacimiento se queda con calendario.
const CAMPOS = { 'public-form.js': ['birthDate', 'pfBirth', 'afBirth'], 'visoria/app.js': ['viPxNace'], 'v2/scouting/app.js': ['birthDate', 'editBirthDate'], 'v2/programas/app.js': ['quickBirthDate'], 'v2/usuarios/app.js': ['memberBirth'], 'v2/app.js': ['cumpleMio'] };
for (const [a, ids] of Object.entries(CAMPOS)) { const s = fs.readFileSync(path.join(RAIZ, a), 'utf8'); for (const id of ids) igual(s.includes(`fechaNacimiento($('${id}'))`), true, `${a}: ${id} sin las tres listas`); }
igual(fs.readFileSync(path.join(RAIZ, 'v2/tanner/perfil.js'), 'utf8').includes("fechaNacimiento($('pfForm').elements.birth_date)"), true, 'ficha del Tanner sin las tres listas');
if (errores.length) { console.error(`Fecha de nacimiento FALLÓ (${errores.length} de ${n}):\n- ${errores.join('\n- ')}`); process.exit(1); }
console.log(`Fecha de nacimiento OK · ${n} revisiones: fin de cada mes, bisiestos, hoy y mañana, y los nueve formularios`);
