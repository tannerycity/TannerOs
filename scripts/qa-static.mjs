import fs from 'node:fs';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
import path from 'node:path';

const errors=[];
const routeContract={
  '/club/':'v2/club/index.html',
  '/direccion/':'v2/direccion/index.html',
  '/finanzas/':'v2/finanzas/index.html',
  '/taquilla/':'v2/taquilla/index.html',
  '/tanner/':'v2/tanner/index.html',
  '/familias/':'v2/familias/index.html',
  '/familias/live/':'v2/familias/live/index.html',
  '/live/':'v2/live/index.html',
  '/ver/':'v2/ver/index.html',
  '/marcador/':'v2/marcador/index.html',
  '/marcador/control/':'v2/marcador/control/index.html',
  '/estacionamiento/':'v2/estacionamiento/index.html',
  '/mensajes/':'v2/mensajes/index.html',
  '/jugadores/':'v2/jugadores/index.html',
  '/asistencia/':'v2/asistencia/index.html',
  '/becas/':'v2/becas/index.html',
  '/nuevo/':'v2/nuevo/index.html',
  '/ideas/':'v2/ideas/index.html',
  '/marketing/crecer/':'v2/marketing/crecer/index.html',
  '/marketing/beneficios/':'v2/marketing/beneficios/index.html',
  '/marketing/planificacion/':'v2/marketing/planificacion/index.html',
  '/tarjeta/':'tarjeta/index.html',
  '/tarjeta/negocio/':'tarjeta/negocio/index.html',
  '/marketing/':'v2/marketing/index.html',
  '/cambios/':'v2/cambios/index.html',
  '/visorias/':'v2/visorias/index.html',
  '/cumpleanos/':'v2/cumpleanos/index.html',
  '/paquetes/':'v2/paquetes/index.html',
  '/partidos/':'v2/partidos/index.html',
  // Levantar pedido. Los links a /v2/captura/ los reescribe branding-auto a
  // /captura/, que no existía: 404 al levantar pedidos (09/10/2026).
  '/captura/':'v2/captura/index.html',
  '/calendario/':'v2/calendario/index.html',
  '/operacion/academias/':'v2/academias/index.html',
  '/prospectos/':'v2/prospectos/index.html',
  '/scouting/':'v2/scouting/index.html',
  '/pedidos/':'v2/pedidos/index.html',
  '/utileria/':'v2/utileria/index.html',
  '/patrocinadores/':'v2/patrocinadores/index.html',
  '/dinero/':'v2/dinero/index.html',
  '/preventas/':'v2/preventas/index.html',
  '/contabilidad/':'v2/contabilidad/index.html',
  '/usuarios/':'v2/usuarios/index.html',
  '/admin/':'v2/admin/index.html',
  '/qa/':'v2/qa/index.html',
  '/modulos/':'v2/modulos/index.html',
  '/produccion/':'v2/produccion/index.html',
  '/operacion/programas/':'v2/programas/index.html',
  '/admin/auditoria/':'v2/admin/auditoria/index.html',
  '/admin/branding/':'v2/admin/branding/index.html',
  '/admin/club/':'v2/admin/club/index.html',
  '/admin/suscripcion/':'v2/admin/suscripcion/index.html',
  '/admin/onboarding/':'v2/admin/onboarding/index.html',
  '/formacion/':'v2/formacion/index.html',
  '/candidatos/':'v2/candidatos/index.html',
  '/staff/':'v2/staff/index.html',
  '/invitaciones/':'v2/invitaciones/index.html',
  '/encuestas/':'v2/encuestas/index.html',
  '/encuestas/voz/':'v2/encuestas/voz/index.html',
  '/admin/fotos/':'v2/admin/fotos/index.html',
  '/admin/clubes/':'v2/admin/clubes/index.html',
  '/jugadores/importar/':'v2/jugadores/importar/index.html'
};
const required=['index.html','v2/index.html','v2/app.js','v2/shell.js','v2/production.css','public-form.js','public-form.css','vercel.json',...Object.values(routeContract),'registro/index.html','registro/scouting/index.html','pedido/index.html','demo/index.html','demo/app.js','demo/styles.css','trabaja/index.html','trabaja/app.js','trabaja/styles.css','costos/index.html','costos/app.js','costos/styles.css','visoria/index.html','visoria/app.js','visoria/styles.css','costos/tarifas.js','costos/calculo.js','costos/arranque.js','encuesta/index.html','encuesta/app.js','encuesta/styles.css','programas/index.html','academias/index.html','centro-tanner/index.html','centro-tanner/app.js','centro-tanner/styles.css','aviso-de-privacidad/index.html','aviso-de-privacidad/app.js','agenda/index.html','agenda/app.js','agenda/agenda.js','agenda/styles.css','v2/admin/centro-tanner/index.html','v2/admin/centro-tanner/app.js'];
for(const file of new Set(required))if(!fs.existsSync(file))errors.push(`Falta archivo crítico: ${file}`);

/* === Ninguna pantalla vive sólo detrás de la barra escondida ===

   experience.css trae `.tos-unified-shell .app-wrap>.topbar{display:none!important}`:
   cuando branding-auto monta el menú lateral, la .topbar vieja de cada
   pantalla desaparece. Esconderla está bien —si no, salen dos barras—, pero
   los enlaces que viven SÓLO ahí se van con ella.

   Eso ya costó caro. /v2/captura/ (levantar un pedido) y /v2/produccion/ (la
   hoja para el proveedor) sólo se enlazaban desde la .topbar de Tienda y
   Catálogo. Al montarse el shell quedaron inalcanzables, y la Tienda se
   volvió de sólo lectura durante semanas sin que nadie lo notara: el botón
   estaba en el HTML, así que al leer el código parecía que existía.

   La regla: un destino al que sólo se llega desde una .topbar no cuenta como
   alcanzable. Tiene que estar además en el contenido de alguna pantalla, en
   el menú lateral o en un hub. */
// /v2/produccion/ ya no es destino (29/10/2026): vive en la Tienda y la liga vieja redirige.
const DESTINOS_VIGILADOS=['/v2/captura/','/v2/catalogo/'];
{
  const sinTopbar=texto=>texto.replace(/<header class="topbar">[\s\S]*?<\/header>/g,'');
  const fuentes=[...walk('v2').filter(f=>/\.(js|html)$/i.test(f)),'index.html'];
  for(const destino of DESTINOS_VIGILADOS){
    const canonico=destino.replace('/v2/','/');
    const alcanzable=fuentes.some(f=>{
      if(f.startsWith(`v2${destino.slice(3)}`)||f.startsWith(destino.slice(1)))return false; // no vale que se enlace a sí misma
      const crudo=fs.readFileSync(f,'utf8');
      const texto=f.endsWith('.html')?sinTopbar(crudo):crudo;
      return texto.includes(destino)||texto.includes(`"${canonico}"`)||texto.includes(`'${canonico}'`);
    });
    if(!alcanzable)errors.push(`Ruta inalcanzable: a ${destino} sólo se llega desde una .topbar, y el shell unificado la esconde. Pon el enlace dentro del contenido, en el menú o en un hub.`);
  }
}

function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{const p=path.join(dir,e.name);return e.isDirectory()?walk(p):[p];});}

/* Un link que se pega en WhatsApp tiene que verse.

   El registro no tenia una sola etiqueta og:, asi que pegado en una
   conversacion salia como URL pelona: sin escudo, sin titulo, sin imagen. Un
   link asi compite contra fotos y audios en la misma pantalla, y pierde.

   Estas son las paginas que el club PEGA en algun lado —registro, visorias,
   tienda, programas, academias y el Centro Tanner—, no las pantallas internas
   a las que se llega ya estando adentro. Cada una tiene que traer su bloque:
   titulo, descripcion e imagen. La imagen se genera con scripts/genera-og.mjs
   a partir de los mismos assets de marca que usa la credencial, para que no
   se quede con un escudo viejo. */
const PAGINAS_QUE_SE_PEGAN=['registro/index.html','registro/jugadores/index.html','registro/porteros/index.html','registro/scouting/index.html',
  'pedido/index.html','programas/index.html','academias/index.html','centro-tanner/index.html','agenda/index.html'];
const IMAGEN_DE_PREVIEW='brand/og-registro.jpg';
{
  if(!fs.existsSync(IMAGEN_DE_PREVIEW))
    errors.push(`Falta ${IMAGEN_DE_PREVIEW}: los links publicos apuntan a una imagen que no existe. Corre: node scripts/genera-og.mjs`);
  for(const pagina of PAGINAS_QUE_SE_PEGAN){
    if(!fs.existsSync(pagina)){errors.push(`Pagina publica declarada que no existe: ${pagina}`);continue;}
    const html=fs.readFileSync(pagina,'utf8');
    for(const etiqueta of ['og:title','og:description','og:image']){
      if(!html.includes(etiqueta))
        errors.push(`Sin preview: ${pagina} no trae ${etiqueta}, asi que pegado en WhatsApp sale como URL pelona.`);
    }
    // Un dominio equivocado es peor que ninguna imagen: el preview sale roto.
    const img=html.match(/property="og:image"\s+content="([^"]+)"/);
    if(img&&!img[1].startsWith('https://app.tannerycity.com/'))
      errors.push(`Preview con dominio ajeno: ${pagina} apunta a ${img[1]}`);
    else if(img&&!fs.existsSync(img[1].replace('https://app.tannerycity.com/','')))
      errors.push(`Preview sin imagen: ${pagina} apunta a ${img[1]} y ese archivo no existe`);
  }
}

/* La carpeta de una foto es su permiso.

   El candado del bucket tanneros-private no mira quien sube: mira DONDE. Su
   politica de INSERT llama a private.storage_module_code(name), que toma el
   tercer segmento de la ruta y lo traduce a un modulo del club. Una carpeta
   que no esta en esa lista devuelve null, la politica exige que no lo sea, y
   Storage rechaza la subida.

   Eso ya paso: el catalogo subia a organizations/<org>/products/... y
   "products" no es un modulo, asi que TODAS las fotos de producto fueron
   rechazadas desde el primer dia —0 de 89 productos con foto— y en pantalla
   no se veia ningun error. Un fallo de permisos disfrazado de "no pasa nada"
   es el que mas tarda en encontrarse.

   Esta lista es copia de private.storage_module_code. Si alla se agrega una
   carpeta, se agrega aqui; y al reves, agregarla aqui sin agregarla alla no
   sirve de nada: manda la base. 'branding' no esta porque vive en otro bucket
   con su propia politica (private.branding_storage_org_id). */
const CARPETAS_DE_STORAGE=['players','guardians','billing','accounting','academies','attendance','programs','commerce','prospects','scouting','sponsors','equipment','admin','live']; // 'live': h136 (logos del marcador)
const CARPETAS_DE_OTRO_BUCKET=['branding'];
// Carpetas con su PROPIA politica, que no pasa por storage_module_code:
// 'staff' (postulaciones y fichas del staff: t4 y f5, tanneros_staff_photo_insert).
// 'chat' (fotos y archivos del vestidor: h20, tanneros_chat_file_insert; sube quien está en el chat).
// 'ideas' (foto de una idea: h167, tanneros_idea_photo_insert; la sube quien puede editar esa idea).
const CARPETAS_CON_POLITICA_PROPIA=['staff','chat','ideas'];
{
  const permitidas=new Set([...CARPETAS_DE_STORAGE,...CARPETAS_DE_OTRO_BUCKET,...CARPETAS_CON_POLITICA_PROPIA]);
  // Toda forma de armar la ruta que se usa hoy: plantilla y concatenacion.
  const patrones=[/organizations\/\$\{[^}]*\}\/([a-zA-Z0-9_-]+)/g,
                  /'organizations\/'\s*\+\s*[^+]+\+\s*'\/([a-zA-Z0-9_-]+)/g];
  for(const f of walk('v2').filter(x=>/\.js$/i.test(x))){
    const texto=fs.readFileSync(f,'utf8');
    for(const patron of patrones){
      for(const m of texto.matchAll(patron)){
        const carpeta=m[1];
        if(carpeta.startsWith('$'))continue;   // la carpeta sale de una constante: se revisa donde se define
        if(!permitidas.has(carpeta))
          errors.push(`Carpeta de Storage desconocida: ${f} sube a organizations/<org>/${carpeta}/..., y private.storage_module_code no traduce "${carpeta}" a ningun modulo. Storage va a rechazar esa subida en silencio. Usa una de: ${CARPETAS_DE_STORAGE.join(', ')}.`);
      }
    }
  }
  // Y la constante que usa el catalogo tiene que apuntar a una carpeta real.
  const catalogo=fs.readFileSync('v2/catalogo/app.js','utf8');
  const decl=catalogo.match(/const CARPETA_MODULO='([a-zA-Z0-9_-]+)'/);
  if(!decl)errors.push('v2/catalogo/app.js perdio CARPETA_MODULO: la ruta de la foto volvio a quedar suelta.');
  else if(!CARPETAS_DE_STORAGE.includes(decl[1]))
    errors.push(`v2/catalogo/app.js sube a la carpeta "${decl[1]}", que no es un modulo que Storage reconozca.`);
}
const htmlFiles=walk('v2').filter(f=>f.endsWith('index.html'));
for(const file of htmlFiles){const html=fs.readFileSync(file,'utf8');if(!/name=["']viewport["']/i.test(html))errors.push(`Sin viewport mobile-first: ${file}`);if(html.length<120)errors.push(`HTML sospechosamente pequeño: ${file}`);}

const clientFiles=['index.html',...walk('v2').filter(f=>/\.(js|html)$/i.test(f)),'public-form.js'];
for(const file of clientFiles){const text=fs.readFileSync(file,'utf8');if(/sb_secret_|service_role_key|SUPABASE_SERVICE_ROLE/i.test(text))errors.push(`Posible secreto de backend expuesto: ${file}`);}

const rootHtml=fs.readFileSync('index.html','utf8'),aliasHtml=fs.readFileSync('v2/index.html','utf8');
if(rootHtml!==aliasHtml)errors.push('index.html y v2/index.html deben ser el mismo shell; /v2 es solo compatibilidad');
{const n=(fs.readFileSync('v2/entrada-arranque.js','utf8').match(/import\('\/v2\/app\.js'\)/g)||[]).length;if(n!==1)errors.push(`v2/entrada-arranque.js debe cargar app.js exactamente una vez; encontró ${n}`);}
for(const [entry,html] of [['index.html',rootHtml],['v2/index.html',aliasHtml]]){
  // Desde el 26/12/2026 app.js no va en el HTML (un papá no la baja): la pide
  // v2/entrada-arranque.js, una sola vez. Sigue habiendo un solo arranque.
  const directos=(html.match(/\/v2\/app\.js/g)||[]).length,arranques=(html.match(/src="\/v2\/entrada-arranque\.js/g)||[]).length;
  if(directos!==0||arranques!==1)errors.push(`${entry} debe arrancar sólo con entrada-arranque.js, una vez; encontró ${arranques} y app.js directo ${directos}`);
  if(/auth-gate\.js/i.test(html.replace(/auth-gate\.css/ig,'')))errors.push(`${entry} todavía ejecuta auth-gate.js`);
  if(/branding-auto\.js/i.test(html))errors.push(`${entry} no debe ejecutar branding-auto en Inicio`);
  if(!/id=["']email["']/i.test(html)||!/id=["']password["']/i.test(html))errors.push(`${entry} no conserva el acceso canónico`);
  if(!/production\.css/i.test(html))errors.push(`${entry} no carga la capa UX de producción`);
  if((html.match(/id=["']shellNavBackdrop["']/g)||[]).length!==1)errors.push(`${entry} debe tener exactamente un backdrop móvil`);
}

const shell=fs.readFileSync('v2/shell.js','utf8'),home=fs.readFileSync('v2/app.js','utf8');
for(const file of [['v2/shell.js',shell],['v2/app.js',home]])if(/href\s*:\s*["']\/v2\//i.test(file[1]))errors.push(`Navegación visible legacy /v2 en ${file[0]}`);

const vercelRaw=fs.readFileSync('vercel.json','utf8');let vercel;
try{vercel=JSON.parse(vercelRaw);}catch(e){errors.push(`vercel.json inválido: ${e.message}`);vercel={redirects:[],rewrites:[]};}
const rewrites=vercel.rewrites||[],redirects=vercel.redirects||[];
for(const [route,destination] of Object.entries(routeContract)){
  const noSlash=route==='/'?'/':route.replace(/\/$/,'');
  const mapped=rewrites.some(r=>(r.source===route||r.source===noSlash)&&r.destination===`/${destination}`);
  if(!mapped)errors.push(`Ruta canónica sin rewrite explícito: ${route} -> /${destination}`);
}
for(const rule of redirects){if(String(rule.source||'').startsWith('/v2/')&&String(rule.source||'').includes(':path*'))errors.push(`Redirect legacy captura assets y puede provocar 404: ${rule.source}`);}
for(const header of ['Content-Security-Policy','X-Content-Type-Options','X-Frame-Options','Referrer-Policy','Permissions-Policy'])if(!vercelRaw.includes(header))errors.push(`Falta header de seguridad: ${header}`);

const qa=fs.readFileSync('v2/qa/index.html','utf8');
for(const id of ['runSmoke','runCritical','runFull','qualityScore','moduleGrid','findingList','resultRows','historyList'])if(!qa.includes(`id="${id}"`))errors.push(`Calidad incompleto: falta #${id}`);
const qaApp=fs.readFileSync('v2/qa/app.js','utf8');
for(const moduleKey of ['platform','home','public','club','players','attendance','prospects','scouting','commerce','cashier','finance','sponsors','programs','academies','equipment','calendar','users','parking','sport','admin','qa'])if(!qaApp.includes(`${moduleKey}:{name:`))errors.push(`Centro de Calidad sin mapa para ${moduleKey}`);
for(const route of Object.keys(routeContract))if(!qaApp.includes(`'${route}'`))errors.push(`Centro de Calidad no reconoce la ruta ${route}`);
if(/nextActionButton'\)\.addEventListener/.test(qaApp))errors.push('Centro de Calidad registra dos acciones posibles en #nextActionButton; debe usar un único onclick reemplazable');
const publicForm=fs.readFileSync('public-form.js','utf8');for(const route of ['/registro/porteros','/registro/jugadores','/registro/scouting','/pedido','/programas'])if(!publicForm.includes(route))errors.push(`public-form.js no reconoce ${route}`);

const centroTannerApp=fs.readFileSync('centro-tanner/app.js','utf8');
for(const marker of ["rest[0] === 'tema'","rest[0] === 'p'","rest[0] === 'documento'","rest[0] === 'cambios'"])if(!centroTannerApp.includes(marker))errors.push(`centro-tanner/app.js perdió una ruta del router: ${marker}`);
const ctRewriteOk=rewrites.some(r=>r.source==='/centro-tanner/:path*'&&r.destination==='/centro-tanner/index.html');
if(!ctRewriteOk)errors.push('vercel.json no tiene el rewrite catch-all de /centro-tanner/:path*');
const ctAdminRewriteOk=rewrites.some(r=>r.source==='/admin/centro-tanner'&&r.destination==='/v2/admin/centro-tanner/index.html');
if(!ctAdminRewriteOk)errors.push('vercel.json no tiene el rewrite de /admin/centro-tanner');

// Guardas de egress: un avatar nunca debe caer silenciosamente en la foto
// original. El pull heredado se frena en el gateway de Supabase.
for(const file of ['v2/jugadores/app.js','v2/calendario/app.js','v2/app.js']){
  const source=fs.readFileSync(file,'utf8');
  if(/photo_thumb_path\s*\|\|\s*(?:p\.)?photo_path/.test(source))errors.push(`Egress: ${file} usa foto completa como fallback de miniatura`);
}
const attendanceApp=fs.readFileSync('v2/asistencia/app.js','utf8');
if(/signRosterPhotos[\s\S]*?photo_path[\s\S]*?createSignedUrls/.test(attendanceApp))errors.push('Egress: Asistencia firma fotos completas para el roster');
const prospectsApp=fs.readFileSync('v2/prospectos/app.js','utf8');
if(/loadProspects\(\)[\s\S]{0,300}await loadProspectPhotos\(\)/.test(prospectsApp))errors.push('Egress: Prospectos descarga todas las fotos al abrir la lista');
for(const file of ['v2/app.js','v2/asistencia/app.js','v2/calendario/app.js','v2/jugadores/app.js']){
  const source=fs.readFileSync(file,'utf8');
  if(!source.includes("from '/v2/photo-cache.js'"))errors.push(`Egress: ${file} no reutiliza URLs firmadas de fotos`);
}
// Toda firma de foto pasa por el cache compartido, en lote y de a una. Una URL
// firmada por fuera trae token nuevo, y el navegador cachea por URL completa:
// token nuevo es descarga nueva aunque los bytes sean los mismos.
for(const file of [...clientFiles.filter(f=>f.endsWith('.js')),'public-form.js']){
  if(file==='v2/photo-cache.js')continue;
  let source;try{source=fs.readFileSync(file,'utf8');}catch{continue;}
  if(source.includes('.createSignedUrls('))errors.push(`Egress: ${file} firma lotes fuera del caché compartido`);
  if(source.includes('.createSignedUrl('))errors.push(`Egress: ${file} firma una foto fuera del caché compartido`);
}
// Sintaxis EN MODO MODULO, que es como el navegador los carga de verdad.
//
// `node --check` a secas parsea como script de CommonJS y deja pasar un choque
// entre un `import` y un `const` con el mismo nombre. Asi se colaron cinco
// pantallas —scouting, patrocinadores, utileria, jugadores/photos y catalogo—
// que habrian quedado EN BLANCO en produccion: al convertirlas al helper de
// imagenes entro el import y se quedo la constante vieja. Lo atrapo el CI, no
// esta verificacion. Ahora lo atrapa aqui tambien.
for(const file of [...clientFiles.filter(f=>f.endsWith('.js')),'public-form.js','centro-tanner/app.js','pedido/app.js','aviso-de-privacidad/app.js']){
  let source;try{source=fs.readFileSync(file,'utf8');}catch{continue;}
  try{new (async function(){}).constructor(''); }catch{ /* entorno raro */ }
  const r=spawnSync(process.execPath,['--input-type=module','--check'],{input:source,encoding:'utf8'});
  if(r.status!==0){
    const detalle=(r.stderr||'').split('\n').find(l=>/Error/.test(l))||'sintaxis invalida';
    errors.push(`Sintaxis de modulo: ${file} — ${detalle.trim()}`);
  }
}

// El historial de migraciones es historia: no se edita ni se borra. Estos
// archivos son la unica forma de reconstruir la base desde el repositorio, y
// hasta el 20 de septiembre de 2026 solo 11 estaban aqui: los otros 367 vivian
// nada mas dentro de Supabase.
const manifiesto=JSON.parse(fs.readFileSync('supabase/migrations/MANIFIESTO.json','utf8'));
const migraciones=fs.readdirSync('supabase/migrations').filter(f=>/^\d{14}_.*\.sql$/.test(f)).sort();
if(migraciones.length!==manifiesto.migraciones)
  errors.push(`Migraciones: el manifiesto dice ${manifiesto.migraciones} y hay ${migraciones.length}. Si aplicaste una nueva, exportala y corre scripts/manifiesto-migraciones.mjs --escribir`);
else{
  const suma=crypto.createHash('md5');
  for(const f of migraciones)suma.update(fs.readFileSync(`supabase/migrations/${f}`));
  if(suma.digest('hex')!==manifiesto.huella)
    errors.push('Migraciones: el contenido no coincide con el manifiesto. Una migracion ya aplicada se edito o se borro');
}

// Ventanas con aire arriba (30/11/2026, docs/REGLAS_UI.md). Presidencia: "no
// tiene aire arriba y cuesta cerrar; siempre dejar aire para poder cerrar".
{
  const polish = fs.readFileSync('polish.css', 'utf8');
  if (!/\.modal-backdrop\{padding:calc\(env\(safe-area-inset-top/.test(polish))
    errors.push('Ventanas: polish.css perdió el aire arriba de .modal-backdrop (docs/REGLAS_UI.md)');
  if (!/\.modal-backdrop>\*\{max-height:calc\(100dvh/.test(polish))
    errors.push('Ventanas: polish.css perdió el alto máximo de las ventanas (docs/REGLAS_UI.md)');
  if (!/\.ventana-cabeza\{position:sticky/.test(polish) || !/\.ventana-cerrar\{min-width:44px/.test(polish))
    errors.push('Ventanas: faltan .ventana-cabeza / .ventana-cerrar en polish.css (docs/REGLAS_UI.md)');
  for (const file of ['v2/calendario/index.html', 'v2/calendario/plan.js', 'v2/calendario/agregar.js']) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/<button[^>]*aria-label="Cerrar"[^>]*>/g))
      if (!/ventana-cerrar/.test(m[0])) errors.push(`Ventanas: ${file} tiene una ✕ sin .ventana-cerrar (44px)`);
  }
}

// Disponibilidad: el CDN y la versión del cliente de Supabase se nombran en UN
// solo archivo. Un `@2` flotante resuelve a la última 2.x que exista cuando un
// navegador la pide, así que el club podía amanecer con una versión que nadie
// eligió, sin haber desplegado nada — y hay una 3.0 en camino.
const clienteSupabase=fs.readFileSync('v2/supabase-client.js','utf8');
if(!/from '\/vendor\/supabase-js\.mjs'/.test(clienteSupabase))
  errors.push('Disponibilidad: v2/supabase-client.js debe tomar el cliente de /vendor/supabase-js.mjs (copia propia, versión fija)');
// Seguridad (11/11/2026): ningún código de terceros se pide a un CDN en el
// navegador. Si esm.sh se cae o lo comprometen, ese código correría con la
// sesión del staff. Las librerías viven en /vendor/ y la CSP ya no lo permite.
for(const file of walk('.').filter(f=>/\.(js|mjs|html)$/.test(f)&&!/^(node_modules|dist|scripts|docs|vendor|supabase)\//.test(f))){
  const src=fs.readFileSync(file,'utf8');
  if(/(?:import|from)\s*\(?\s*['"`]https?:\/\//.test(src))
    errors.push(`Seguridad: ${file} importa código desde otro sitio; cópialo a /vendor/`);
}
if(/script-src[^;]*esm\.sh/.test(fs.readFileSync('vercel.json','utf8')))
  errors.push('Seguridad: la CSP de vercel.json vuelve a permitir scripts de esm.sh');
for(const file of [...clientFiles,'public-form.js','centro-tanner/app.js','pedido/app.js','aviso-de-privacidad/app.js']){
  if(file==='v2/supabase-client.js')continue;
  let source;try{source=fs.readFileSync(file,'utf8');}catch{continue;}
  if(source.includes('esm.sh/@supabase'))
    errors.push(`Disponibilidad: ${file} importa el cliente del CDN por su cuenta`);
}

// Toda subida declara el mismo Cache-Control, y sale de una sola constante. Las
// rutas llevan un Date.now() y van con upsert:false, asi que son inmutables y un
// max-age largo es seguro; un literal suelto se desincroniza sin que nadie note.
for(const file of [...clientFiles.filter(f=>f.endsWith('.js')),'public-form.js']){
  if(file==='v2/image-encode.js')continue;
  let source;try{source=fs.readFileSync(file,'utf8');}catch{continue;}
  if(/cacheControl\s*:\s*['"]/.test(source))
    errors.push(`Egress: ${file} escribe su propio Cache-Control en vez de UPLOAD_CACHE_CONTROL`);
}
// Egress de Vercel: /v2/ con no-store obliga a volver a bajar todo el JS en cada
// pantalla. Con no-cache el navegador lo guarda y revalida: 304 sin cuerpo.
const cabeceraV2=(vercel.headers||[]).find(h=>h.source==='/v2/(.*)');
const valorV2=cabeceraV2?.headers?.find(h=>h.key==='Cache-Control')?.value||'';
if(!valorV2)errors.push('vercel.json no declara Cache-Control para /v2/(.*)');
else if(valorV2.includes('no-store'))errors.push('Egress: /v2/ vuelve a no-store; el navegador no puede reusar nada');

// Egress: canvas.toBlob devuelve PNG —no null— cuando el navegador no soporta
// el tipo pedido, y para PNG ignora la calidad. Pedir WebP sin verificar lo que
// volvió fue lo que metió 143 MB en PNG. Toda codificación pasa por el helper.
for(const file of [...clientFiles.filter(f=>f.endsWith('.js')),'public-form.js']){
  if(['v2/image-encode.js','welcome-card.js','v2/admin/branding/app.js'].includes(file))continue;
  let source;try{source=fs.readFileSync(file,'utf8');}catch{continue;}
  if(source.includes("'image/webp'")&&!source.includes("from '/v2/image-encode.js'"))
    errors.push(`Egress: ${file} codifica a WebP sin el helper que verifica el tipo devuelto`);
}
const academyApp=fs.readFileSync('v2/mi-academia/app.js','utf8');
for(const contract of ["const METODOLOGIA='TC_1.0'",'Guardar y siguiente','Sin evidencia','BABY_DIMENSIONES','v2_save_academy_evaluation'])if(!academyApp.includes(contract))errors.push(`Perfil Tanner: falta contrato ${contract}`);
// La evaluación vive en la pantalla única del Tanner (v2/tanner, 23/12/2026).
const fichaEval=fs.readFileSync('v2/tanner/evaluacion.js','utf8'),fichaDep=fs.readFileSync('v2/tanner/deportivo.js','utf8'),playersApp=fichaEval+fichaDep;
if(/Promedio última evaluación|cardOverall/.test(playersApp))errors.push('Perfil Tanner: no debe mostrar promedio global');
for(const contract of ['openInlineEvaluation','saveInlineEvaluation','v2_upsert_player_evaluation','profileEvalProgressBar','profileEvalRadarPolygon','PROFILE_SCALE_LABELS','openEvaluationCoach','openDimensionGuidance','Guardar y siguiente','Espíritu</text>'])if(!fichaEval.includes(contract))errors.push(`Evaluación en ficha: falta ${contract}`);
if(!fichaDep.includes("methodology_version === 'TC_1.0'"))errors.push('Perfil Tanner: la ficha vuelve a mezclar evaluaciones de prueba');
if(playersApp.includes('Evaluación histórica · escala 1–10'))errors.push('Perfil Tanner: no debe presentar evaluaciones legacy');
if(!fichaDep.includes('dep-radar')||!fichaDep.includes('TANNER_DIMENSIONS'))errors.push('Perfil Tanner: el mapa visual debe representar las cinco dimensiones');
if(!fichaEval.includes("'/v2/evaluation-guidance.js'"))errors.push('Perfil Tanner UX: la ficha no usa el catálogo configurable de coaching');
// Una sola ficha: que no vuelva a nacer la segunda ni una liga hacia ella.
for(const f of ['ficha.js','photos.js','documents.js'])if(fs.existsSync(`v2/jugadores/${f}`))errors.push(`Una sola ficha: v2/jugadores/${f} ya no va, eso vive en v2/tanner`);
for(const f of clientFiles.filter(f=>f.endsWith('.js')&&f!=='v2/jugadores/app.js'))if(/jugadores\/\?player=/.test(fs.readFileSync(f,'utf8')))errors.push(`Una sola ficha: ${f} manda a /jugadores/?player= en vez de /tanner/?id=`);
for(const [file,source] of [['la ficha',playersApp+fs.readFileSync('v2/evaluation-guidance.js','utf8')],['Mi Academia',fs.readFileSync('v2/mi-academia/app.js','utf8')]]){
  for(const label of ['En formación','Tomando ritmo','En nivel','Sobresale','Alto nivel','Sin evidencia'])if(!source.includes(label))errors.push(`Escala oficial: falta “${label}” en ${file}`);
}
const profileFixture=fs.readFileSync('v2/qa/perfil-tanner/index.html','utf8');
for(const contract of ['noindex,nofollow','TC_1.0','Sin evidencia','Guardar y siguiente'])if(!profileFixture.includes(contract))errors.push(`Captura Perfil Tanner: falta ${contract}`);
const cleanupMigration=fs.readFileSync('supabase/migrations-escritas-a-mano/202609130001_delete_legacy_player_evaluations.sql','utf8');
for(const contract of ['begin;','delete from app.player_evaluations',"not like '[TC_1.0] %'",'commit;'])if(!cleanupMigration.includes(contract))errors.push(`Limpieza de evaluaciones: falta ${contract}`);
const parkingApp=fs.readFileSync('v2/estacionamiento/app.js','utf8');
for(const contract of ["state.filtro==='por_cobrar'","state.filtro==='cancelados'",'v2_parking_express','data-cobrar','idempotency_key:h.llave','pk-ficha','park-facts','v2_delete_parking_pass',"ctx.role==='Presidencia'"])if(!parkingApp.includes(contract))errors.push(`Estacionamiento UX: falta ${contract}`);
const parkingDeleteMigration=fs.readFileSync('supabase/migrations-escritas-a-mano/202609140001_delete_parking_pass_rpc.sql','utf8');
for(const contract of ['security definer','v2_my_context','Only Presidencia','rejected','revoked','grant execute'])if(!parkingDeleteMigration.includes(contract))errors.push(`Estacionamiento delete RPC: falta ${contract}`);

// ── Las barreras viven una por archivo ─────────────────────────────────────
//
// Antes se apilaban todas aqui, cada PR anadia la suya justo antes de esta
// linea, y cada conflicto sobre este archivo se comia alguna: en tres merges
// se perdieron tres barreras, y las tres veces CI siguio en verde porque lo
// que desaparece no falla.
//
// Ahora cada una vive en scripts/barreras/ y se cargan todas. Dos PRs que
// anaden barreras ya no tocan el mismo archivo, asi que no hay conflicto que
// resolver ni nada que perder al resolverlo.
const dirBarreras = 'scripts/barreras';
const archivosBarrera = fs.readdirSync(dirBarreras).filter(f => f.endsWith('.mjs')).sort();
if (!archivosBarrera.length) errors.push('Barreras: la carpeta scripts/barreras/ quedo vacia');

// Una barrera nueva corre sola, sin tocar el inventario. Lo que el inventario
// atrapa es la desaparicion de una, que es lo unico que no falla por si mismo.
const inventario = fs.readFileSync(`${dirBarreras}/INVENTARIO.txt`, 'utf8')
  .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
for (const esperada of inventario) {
  if (!archivosBarrera.includes(esperada))
    errors.push(`Barreras: falta ${esperada}, que el inventario da por existente. `
      + 'Si se borro al resolver un conflicto, recuperala; si ya no tiene sentido, quitala del inventario');
}
for (const archivo of archivosBarrera) {
  const modulo = await import(`../${dirBarreras}/${archivo}`);
  if (typeof modulo.default !== 'function') {
    errors.push(`Barreras: ${archivo} no exporta una comprobacion por defecto`);
    continue;
  }
  errors.push(...modulo.default());
}


if(errors.length){console.error('\nTannerOS static QA FAILED');errors.forEach(e=>console.error(`- ${e}`));process.exit(1);}
console.log(`TannerOS static QA OK · ${htmlFiles.length} pantallas · ${Object.keys(routeContract).length} rutas canónicas verificadas · assets /v2 protegidos`);
