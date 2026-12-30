// Mi Club FC · las migraciones van a las dos bases (30/12/2026).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { plan, migracionesDelRepo } from './plataforma/aplica-migraciones.mjs';
import barrera from './barreras/migraciones-para-dos-bases.mjs';

let n = 0;
const ok = (c, m) => { if (!c) { console.error(`FALLA: ${m}`); process.exit(1); } n++; };
const m = v => ({ version: v, nombre: `m${v}`, soloTannery: false });

let p = plan([m('1'), m('2'), m('3')], ['1', '2']);
ok(p.faltan.map(x => x.version).join() === '3' && !p.huecos.length, 'aplica sólo la que falta');
p = plan([m('1'), m('2'), m('3')], ['1', '2', '3']);
ok(!p.faltan.length, 'al día: nada');
p = plan([m('1'), m('2'), m('3')], ['1', '3']);
ok(p.huecos.length === 1 && p.huecos[0].version === '2', 'una vieja que falta es un hueco: no se adivina');
p = plan([m('1'), { ...m('2'), repetible: true }, m('3'), m('4')], ['1', '3']);
ok(!p.huecos.length && p.faltan.map(x => x.version).join() === '2,4', 'una vieja marcada repetible se aplica primero, no es hueco');
p = plan([m('1'), { ...m('2'), repetible: true }, m('3'), m('4'), m('5')], ['1', '4']);
ok(p.huecos.map(x => x.version).join() === '3', 'una repetible no abre la puerta a otra vieja sin marca');
p = plan([m('1'), m('2'), m('3'), m('9')], ['1|m1', '5|m2', '7|m3']);
ok(!p.huecos.length && p.faltan.map(x => x.version).join() === '9', 'la misma migración con otra versión (aplicada en Tannery con la hora del momento) ya cuenta');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
fs.writeFileSync(path.join(dir, '20270101000000_a.sql'), 'select 1;');
fs.writeFileSync(path.join(dir, '20270102000000_b.sql'), '-- Algo de Tannery\n-- solo-tannery\nupdate x set y = 1;');
const repo = migracionesDelRepo(dir);
ok(repo.length === 2 && repo[0].version === '20270101000000', 'lee el repositorio en orden');
ok(!repo[0].soloTannery && repo[1].soloTannery, 'reconoce -- solo-tannery');

const errores = barrera();
ok(Array.isArray(errores) && errores.length === 0, `el repositorio pasa la barrera: ${errores.join(' | ')}`);

const json = JSON.parse(fs.readFileSync('supabase/plataforma/funciones.json', 'utf8'));
for (const f of Object.keys(json).filter(k => !k.startsWith('_'))) ok(fs.existsSync(`supabase/functions/${f}`), `funciones.json: ${f} existe`);
ok(!('bi-recolector' in json), 'la analítica interna de Tannery no va a Mi Club FC');
ok(json['staff-access'].verify_jwt === true && json['demo-login'].verify_jwt === false, 'piden sesión igual que en Tannery');

console.log(`Plataforma OK · ${n} revisiones: migraciones en orden, huecos, solo-tannery, funciones`);
