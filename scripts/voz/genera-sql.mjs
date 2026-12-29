/* Arma supabase/pendientes/voz_tanner_v1.sql = scripts/voz/voz.sql + la semilla
 * del banco (scripts/voz/banco.mjs). Con --revisa sólo dice si está al día. */
import fs from 'node:fs';
import { BLOQUES, PREGUNTAS } from './banco.mjs';
const raiz = new URL('../../', import.meta.url), destino = new URL('supabase/pendientes/voz_tanner_v1.sql', raiz);
const lit = o => `'${JSON.stringify(o).replace(/'/g, "''")}'`;
const filas = [['META-00', 0, { bloques: BLOQUES }], ...PREGUNTAS.map((q, i) => [q.codigo, i + 1, q])];
export const sql = () => `${fs.readFileSync(new URL('scripts/voz/voz.sql', raiz), 'utf8')}
-- =========================================================== 9. Banco institucional (${PREGUNTAS.length} preguntas)
insert into app.voz_banco(organization_id, codigo, orden, pregunta)
select o.id, x.codigo, x.orden, x.pregunta::jsonb from public.organizations o, (values
${filas.map(([c, o, q]) => `  ('${c}', ${o}, ${lit(q)})`).join(',\n')}
) x(codigo, orden, pregunta) where o.slug = 'tannery-city-fc';
`;
if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (process.argv.includes('--revisa')) { if (fs.readFileSync(destino, 'utf8') !== sql()) { console.error('voz_tanner_v1.sql no está al día: corre node scripts/voz/genera-sql.mjs'); process.exit(1); } console.log('Al día'); }
  else { fs.writeFileSync(destino, sql()); console.log(`${PREGUNTAS.length} preguntas → supabase/pendientes/voz_tanner_v1.sql`); }
}
