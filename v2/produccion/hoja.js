/* La hoja de producción, como la arma el club de verdad.

   El proveedor no produce "pedidos": produce MODELOS. Por eso la hoja que
   Tannery City usa hoy en Excel tiene una pestaña por jersey, con la imagen
   del modelo al lado y un renglón por persona: nombre, número, la talla de
   la playera y la del short. Esto arma exactamente eso a partir de las piezas
   del corte.

   Sin DOM y sin llamadas: son datos que entran y datos que salen, para poder
   probarlo sin abrir un navegador. */

/* Qué es cada pieza.

   La categoría viene del catálogo, pero en la base conviven DOS convenciones,
   porque los productos migrados del sistema viejo traen la suya y los nuevos
   la de ahora. Medido en producción, un mismo pedido puede traer:

     Jersey "Black" Edition            cat='Jersey / Playera'   (vieja)
     Jersey "Wet Blue" - Home Edition  cat='jersey'             (nueva)
     Short                             cat='shorts'
     Par de calcetas                   cat='socks'

   Así que no se compara contra una lista cerrada: se normaliza quitando
   acentos y signos, y se busca la palabra. Un producto capturado suelto viene
   sin categoría y cae en 'otra', que la hoja trata como pieza aparte en vez
   de meterla a fuerza en una columna que no le toca. */
const SIN_ACENTOS = /[̀-ͯ]/g;
export function normaliza(texto) {
  return String(texto ?? '')
    .normalize('NFD').replace(SIN_ACENTOS, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
export function tipoDePieza(categoria) {
  const c = normaliza(categoria);
  if (!c) return 'otra';
  if (/\bjersey\b|\bplayera\b|\buniforme\b|\bconjunto\b/.test(c)) return 'jersey';
  if (/\bshort\b|\bshorts\b/.test(c)) return 'short';
  if (/\bsock\b|\bsocks\b|\bcalceta\b|\bcalcetas\b/.test(c)) return 'calcetas';
  return 'otra';
}

/* El nombre del modelo.

   Es lo que encabeza cada tabla. Se prefiere el nombre del catálogo sobre la
   descripción congelada del renglón: la descripción se guardó como estaba el
   día del pedido y puede traer un nombre que el club ya cambió. Si el renglón
   no trae producto ligado, la descripción es lo único que hay. */
export function nombreDeModelo(pieza) {
  return String(pieza?.productName || pieza?.description || 'Sin producto').trim();
}

/* Quién es el dueño de la pieza, dentro de un kit.

   Un kit trae la playera, el short y las calcetas de una misma persona. Para
   armar el renglón del Excel —con sus dos columnas de talla— hay que saber
   qué short le toca a qué playera.

   El número es la llave más confiable: el short viaja SIN nombre (medido en
   el corte del club), pero sí con dorsal. El nombre entra como segunda
   opción, para el short de quien no lleva número. */
function duenoEnKit(p) {
  const num = String(p.numero || '').trim();
  if (num) return `#${num}`;
  const nom = normaliza(p.nombrePers);
  if (nom) return `n:${nom}`;
  return null; // Sin dueño: es del kit entero, no de una persona.
}

/* Agrupa las piezas de un corte en tablas por modelo.

   La forma de la hoja la manda el proveedor: produce MODELOS, no pedidos. Así
   que cada playera abre su tabla y arrastra consigo el short y las calcetas
   de su mismo kit; una pieza suelta abre la suya.

   Devuelve [{ modelo, kitName, piezas, renglones:[{nombre,numero,tallaJersey,
   tallaShort,producto,comentarios,cantidad}] }], ordenado por modelo. */
export function hojaPorModelo(items = []) {
  const piezas = Array.isArray(items) ? items : [];

  /* Primero los acompañantes: short y calcetas que viven dentro de un kit.
     No encabezan tabla —el proveedor no produce "shorts sueltos" cuando van
     en kit—, así que se guardan para colgárselos al renglón de su playera. */
  const acompanantes = new Map(); // kitKey -> { porDueno:Map, delKit:[] }
  for (const p of piezas) {
    if (!p.kitKey || tipoDePieza(p.categoria) === 'jersey') continue;
    if (!acompanantes.has(p.kitKey)) acompanantes.set(p.kitKey, { porDueno: new Map(), delKit: [] });
    const bolsa = acompanantes.get(p.kitKey);
    const dueno = duenoEnKit(p);
    if (dueno) {
      if (!bolsa.porDueno.has(dueno)) bolsa.porDueno.set(dueno, []);
      bolsa.porDueno.get(dueno).push(p);
    } else {
      // Sin dueño: acompaña a todos los renglones de ese kit.
      bolsa.delKit.push(p);
    }
  }

  const modelos = new Map();
  for (const p of piezas) {
    const tipo = tipoDePieza(p.categoria);
    // Un acompañante de kit ya se contó arriba: no abre tabla ni renglón.
    if (p.kitKey && tipo !== 'jersey') continue;

    const nombre = nombreDeModelo(p);
    if (!modelos.has(nombre)) modelos.set(nombre, { modelo: nombre, kitName: p.kitName || null, _filas: new Map(), piezas: 0 });
    const grupo = modelos.get(nombre);
    if (p.kitName && !grupo.kitName) grupo.kitName = p.kitName;

    const llave = p.kitKey ? `kit:${p.kitKey}|${duenoEnKit(p) || 'unico'}` : `pieza:${p.itemId}`;
    if (!grupo._filas.has(llave)) {
      grupo._filas.set(llave, {
        nombre: p.nombrePers || null, numero: p.numero || null,
        tallaJersey: null, tallaShort: null, manga: null,
        producto: nombre, comentarios: [], cantidad: 0
      });
    }
    const fila = grupo._filas.get(llave);
    if (!fila.nombre && p.nombrePers) fila.nombre = p.nombrePers;
    if (!fila.numero && p.numero) fila.numero = p.numero;
    fila.cantidad += Number(p.quantity || 1);
    grupo.piezas += Number(p.quantity || 1);

    if (tipo === 'jersey') fila.tallaJersey = p.talla || fila.tallaJersey;
    // La manga es del jersey; el proveedor la corta distinto (13/10/2026).
    if (p.manga && !fila.manga) fila.manga = p.manga;
    else if (tipo === 'short') fila.tallaShort = p.talla || fila.tallaShort;
    else if (p.talla) fila.comentarios.push(`${nombre} ${p.talla}`);
    if (p.obs) fila.comentarios.push(p.obs);
    if (p.tipo) fila.comentarios.push(p.tipo);
    // La nota del pedido viaja a la hoja: ahí el club escribe cosas como
    // "Las dos de manga larga" y antes se quedaba en la pantalla.
    if (p.orderNotes) fila.comentarios.push(`Nota: ${String(p.orderNotes).replace(/\s+/g, ' ').trim()}`);

    // Y ahora lo que venía con él en el kit.
    if (p.kitKey && acompanantes.has(p.kitKey)) {
      const bolsa = acompanantes.get(p.kitKey);
      const dueno = duenoEnKit(p);
      const suyos = [...(dueno ? bolsa.porDueno.get(dueno) || [] : []), ...bolsa.delKit];
      for (const a of suyos) {
        const t = tipoDePieza(a.categoria);
        const nom = nombreDeModelo(a);
        // Cuenta también aquí: si no, el encabezado diría "1 pieza" encima de
        // un resumen que lista la playera Y el short, y el papel se
        // contradice solo.
        grupo.piezas += Number(a.quantity || 1);
        if (t === 'short') fila.tallaShort = a.talla || fila.tallaShort;
        // Calcetas y demás no tienen columna: se dicen en comentarios, que es
        // donde el club las anota hoy junto a cosas como "Manga larga".
        else fila.comentarios.push(a.talla ? `${nom} ${a.talla}` : nom);
        if (a.obs) fila.comentarios.push(a.obs);
        if (!fila.numero && a.numero) fila.numero = a.numero;
      }
    }
  }

  return [...modelos.values()]
    .map(g => ({
      modelo: g.modelo, kitName: g.kitName, piezas: g.piezas,
      renglones: [...g._filas.values()].map(f => ({
        ...f,
        // Sin duplicados: un kit de cuatro playeras repetiría "Par de
        // calcetas" cuatro veces y el proveedor leería basura.
        comentarios: [...new Set(f.comentarios)].join(' · ') || null
      }))
    }))
    .sort((a, b) => a.modelo.localeCompare(b.modelo, 'es'));
}

/* El renglón, ya como texto para el papel. El "—" es del formato, no del
   dato: quien lea la hoja tiene que ver la casilla vacía, no un hueco. */
export function filaDeHoja(fila, indice) {
  return {
    id: String(indice + 1),
    nombre: fila.nombre || '—',
    numero: fila.numero ? String(fila.numero) : '—',
    tallaJersey: fila.tallaJersey || '—',
    tallaShort: fila.tallaShort || '—',
    manga: fila.manga === 'larga' ? 'LARGA' : fila.manga === 'corta' ? 'Corta' : '—',
    producto: fila.producto || '—',
    comentarios: fila.comentarios || '',
    status: ''
  };
}

export const COLUMNAS_HOJA = [
  { clave: 'id',          titulo: 'ID',          ancho: 26 },
  { clave: 'nombre',      titulo: 'NOMBRE',      ancho: 108 },
  { clave: 'numero',      titulo: 'NÚMERO',      ancho: 52 },
  { clave: 'tallaJersey', titulo: 'TALLA PLAYERA', ancho: 62 },
  { clave: 'tallaShort',  titulo: 'TALLA SHORT',   ancho: 56 },
  { clave: 'manga',       titulo: 'MANGA',       ancho: 46 },
  { clave: 'producto',    titulo: 'PRODUCTO',    ancho: 140 },
  { clave: 'comentarios', titulo: 'COMENTARIOS', ancho: 172 },
  { clave: 'status',      titulo: 'STATUS',      ancho: 50 }
];

/* Cuántas piezas cortar de cada talla, por modelo. Es el resumen que el
   maquilador mira primero: no le importa de quién es cada una, le importa
   cuántas cortar. */
export function resumenDeTallas(grupo) {
  const cuenta = new Map();
  for (const f of grupo.renglones) {
    for (const [tipo, talla] of [['playera', f.tallaJersey], ['short', f.tallaShort]]) {
      if (!talla) continue;
      const k = `${tipo} ${talla}`;
      cuenta.set(k, (cuenta.get(k) || 0) + (f.cantidad || 1));
    }
  }
  return [...cuenta.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true }))
    .map(([etiqueta, cantidad]) => ({ etiqueta, cantidad }));
}

export function nombreDeArchivoHoja(folio) {
  return `hoja-de-produccion-${String(folio || 'corte').replace(/[^\w-]+/g, '-')}.pdf`;
}

/* La hoja por prenda (22/10/2026), para el PDF que se lleva al proveedor.

   Presidencia: "estaría más interesante que saliera la playera y salieran
   los pedidos que hay de esa playera... los shorts que están ahí no son los
   correctos". La hoja por modelo colgaba el short del kit a cada playera, y
   en un kit de dos playeras lo contaba dos veces. Aquí cada prenda es su
   propia sección y cada pieza se cuenta una vez:

     - las que llevan nombre o número salen como dorsales (quién, número,
       talla, manga), que es lo que el pespuntador estampa;
     - las demás (short, calcetas) sólo se cuentan por talla.

   Devuelve { productos, tallas, total }: productos en orden (playeras,
   shorts, calcetas, lo demás); tallas = todas las del corte, en orden. */
const ORDEN_TIPO = { jersey: 0, short: 1, calcetas: 2, otra: 3 };
const ORDEN_LETRAS = ['XCH', 'XS', 'CH', 'S', 'M', 'G', 'L', 'XG', 'XL', 'XXG', 'XXL', 'UNICA', 'UNIVERSAL'];
export function ordenDeTalla(a, b) {
  const na = Number(a), nb = Number(b), ea = Number.isFinite(na) && String(a).trim() !== '', eb = Number.isFinite(nb) && String(b).trim() !== '';
  if (ea && eb) return na - nb;
  if (ea !== eb) return ea ? -1 : 1;
  const ia = ORDEN_LETRAS.indexOf(normaliza(a).toUpperCase().replace(/ /g, '')), ib = ORDEN_LETRAS.indexOf(normaliza(b).toUpperCase().replace(/ /g, ''));
  if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  return String(a).localeCompare(String(b), 'es', { numeric: true });
}
export function hojaPorProducto(items = []) {
  const prendas = new Map();
  for (const p of Array.isArray(items) ? items : []) {
    const nombre = nombreDeModelo(p);
    if (!prendas.has(nombre)) prendas.set(nombre, { nombre, tipo: tipoDePieza(p.categoria), foto: null, piezas: 0, _tallas: new Map(), dorsales: [] });
    const g = prendas.get(nombre);
    if (!g.foto && p.photoPath) g.foto = { path: p.photoPath, bucket: p.photoBucket || 'tanneros-private' };
    const cantidad = Number(p.quantity || 1), talla = String(p.talla || '').trim() || 'Sin talla';
    g.piezas += cantidad;
    g._tallas.set(talla, (g._tallas.get(talla) || 0) + cantidad);
    if (p.nombrePers || p.numero) g.dorsales.push({ nombre: p.nombrePers || '', numero: p.numero || '', talla, manga: p.manga || null,
      cantidad, folio: p.orderFolio || '', cliente: p.customerName || '', nota: [p.obs, p.orderNotes].filter(Boolean).join(' · ') });
  }
  const todas = new Set();
  const productos = [...prendas.values()].map(g => {
    const tallas = [...g._tallas.entries()].sort((a, b) => ordenDeTalla(a[0], b[0])).map(([talla, cantidad]) => { todas.add(talla); return { talla, cantidad }; });
    const dorsales = g.dorsales.sort((a, b) => ordenDeTalla(a.talla, b.talla) || (Number(a.numero) || 999) - (Number(b.numero) || 999) || a.nombre.localeCompare(b.nombre, 'es'));
    return { nombre: g.nombre, tipo: g.tipo, foto: g.foto, piezas: g.piezas, tallas, dorsales, largas: dorsales.filter(d => d.manga === 'larga').length };
  }).sort((a, b) => ORDEN_TIPO[a.tipo] - ORDEN_TIPO[b.tipo] || a.nombre.localeCompare(b.nombre, 'es'));
  return { productos, tallas: [...todas].sort(ordenDeTalla), total: productos.reduce((n, p) => n + p.piezas, 0) };
}

/* La hoja para el proveedor, formato Tremor (11/11/2026).

   Presidencia, con el Excel que hoy se llena a mano: "si le ponemos uniforme
   es el jersey con el short; si nomás le ponemos jersey, pues es el jersey...
   y que tenga el estatus. Bien fácil y sencillo". Así que:

     - una tabla por diseño de jersey (JERSEY HOME "WET BLUE", ...);
     - un renglón por playera: nombre, número, talla de playera, talla de
       short (sólo si va de uniforme), PRODUCTO = "UNIFORME <diseño>" o
       "JERSEY <diseño>", comentarios (manga larga) y STATUS para palomear;
     - nunca "talla tal" escrito en comentarios: la talla vive en su columna.

   Un kit trae menos shorts que playeras (Kit Temporada: 4 jerseys, 2 shorts).
   El short del kit no trae nombre, así que se reparte uno por playera: primero
   la Home, luego la Away, luego las demás. Las medias van implícitas en el
   uniforme. Lo que sobra (shorts o medias sin playera) sale en su tabla. */
const ORDEN_DISENO = n => (/\bhome\b/i.test(n) ? 0 : /\baway\b/i.test(n) ? 1 : 2);
export function disenoDe(nombre) {
  return String(nombre || '').replace(/^\s*(jersey|playera|uniforme)\s+/i, '').trim() || String(nombre || '').trim();
}
export function hojaProveedor(items = []) {
  const piezas = (Array.isArray(items) ? items : []).flatMap(p => {
    const n = Math.max(1, Math.round(Number(p.quantity || 1)));
    return Array.from({ length: n }, (_, k) => ({ ...p, _u: `${p.itemId || ''}:${k}` }));
  });
  const kits = new Map(), sueltas = [];
  for (const p of piezas) {
    if (!p.kitKey) { sueltas.push(p); continue; }
    if (!kits.has(p.kitKey)) kits.set(p.kitKey, []);
    kits.get(p.kitKey).push(p);
  }
  const tablas = new Map(), extras = [];
  const tabla = nombre => {
    const diseno = disenoDe(nombre);
    if (!tablas.has(diseno)) tablas.set(diseno, { diseno, titulo: `JERSEY ${diseno.toUpperCase()}`, modelo: nombre, renglones: [] });
    return tablas.get(diseno);
  };
  const renglon = (j, short) => {
    const comentarios = [];
    if (j.manga === 'larga') comentarios.push('Manga larga');
    if (j.obs) comentarios.push(String(j.obs).trim());
    if (j.orderNotes) comentarios.push(`Nota: ${String(j.orderNotes).replace(/\s+/g, ' ').trim()}`);
    const diseno = disenoDe(nombreDeModelo(j));
    return { nombre: j.nombrePers || '', numero: j.numero || '', tallaJersey: j.talla || '', tallaShort: short ? (short.talla || '') : '',
      uniforme: !!short, producto: `${short ? 'UNIFORME' : 'JERSEY'} ${diseno.toUpperCase()}`,
      comentarios: [...new Set(comentarios)].join(' · '), folio: j.orderFolio || '', cliente: j.customerName || '' };
  };
  for (const lista of kits.values()) {
    const jerseys = lista.filter(p => tipoDePieza(p.categoria) === 'jersey')
      .sort((a, b) => ORDEN_DISENO(nombreDeModelo(a)) - ORDEN_DISENO(nombreDeModelo(b)));
    const shorts = lista.filter(p => tipoDePieza(p.categoria) === 'short');
    let medias = lista.filter(p => tipoDePieza(p.categoria) === 'calcetas');
    const otras = lista.filter(p => tipoDePieza(p.categoria) === 'otra');
    // Primero el short que sí dice de quién es (mismo número o nombre).
    const usados = new Set(), asignado = new Map();
    for (const j of jerseys) {
      const s = shorts.find(x => !usados.has(x._u) && ((x.numero && String(x.numero) === String(j.numero || '')) || (x.nombrePers && normaliza(x.nombrePers) === normaliza(j.nombrePers))));
      if (s) { usados.add(s._u); asignado.set(j._u, s); }
    }
    for (const j of jerseys) {
      if (asignado.has(j._u)) continue;
      const s = shorts.find(x => !usados.has(x._u) && !x.numero && !x.nombrePers);
      if (s) { usados.add(s._u); asignado.set(j._u, s); }
    }
    for (const j of jerseys) {
      const s = asignado.get(j._u) || null;
      if (s && medias.length) medias = medias.slice(1); // las medias del uniforme
      tabla(nombreDeModelo(j)).renglones.push(renglon(j, s));
    }
    extras.push(...shorts.filter(x => !usados.has(x._u)), ...medias, ...otras);
  }
  for (const p of sueltas) {
    if (tipoDePieza(p.categoria) === 'jersey') tabla(nombreDeModelo(p)).renglones.push(renglon(p, null));
    else extras.push(p);
  }
  // Shorts, medias y demás sueltos: por prenda y talla.
  const porPrenda = new Map();
  for (const p of extras) {
    const k = nombreDeModelo(p);
    if (!porPrenda.has(k)) porPrenda.set(k, { prenda: k, tipo: tipoDePieza(p.categoria), tallas: new Map(), dorsales: [] });
    const g = porPrenda.get(k), t = String(p.talla || '').trim() || 'Sin talla';
    g.tallas.set(t, (g.tallas.get(t) || 0) + 1);
    if (p.nombrePers || p.numero) g.dorsales.push(`${p.nombrePers || ''}${p.numero ? ` #${p.numero}` : ''}`.trim());
  }
  const sueltasTabla = [...porPrenda.values()].map(g => ({ prenda: g.prenda, tipo: g.tipo,
    tallas: [...g.tallas.entries()].sort((a, b) => ordenDeTalla(a[0], b[0])).map(([talla, cantidad]) => ({ talla, cantidad })) }))
    .sort((a, b) => ORDEN_TIPO[a.tipo] - ORDEN_TIPO[b.tipo] || a.prenda.localeCompare(b.prenda, 'es'));
  const disenos = [...tablas.values()].map(t => ({ ...t,
    renglones: t.renglones.sort((a, b) => (a.nombre ? 0 : 1) - (b.nombre ? 0 : 1) || normaliza(a.nombre).localeCompare(normaliza(b.nombre), 'es') || ordenDeTalla(a.tallaJersey, b.tallaJersey)) }))
    .sort((a, b) => ORDEN_DISENO(a.modelo) - ORDEN_DISENO(b.modelo) || a.diseno.localeCompare(b.diseno, 'es'));
  const playeras = disenos.reduce((n, t) => n + t.renglones.length, 0);
  return { disenos, sueltas: sueltasTabla, playeras, uniformes: disenos.reduce((n, t) => n + t.renglones.filter(r => r.uniforme).length, 0) };
}

/* El resumen del corte (24/12/2026). Presidencia: "cuando tienen que mandar a
   producir no saben si se mandó bien, si las cantidades están bien". La
   primera página del PDF: cuántas piezas de cada prenda por talla, para que
   el club y el proveedor cuadren de un vistazo. Sin precios ni pagos. */
export function resumenDelCorte(h) {
  const filas = [];
  const cuenta = (prenda, lista) => {
    const m = new Map();
    for (const t of lista) { const k = String(t || '').trim() || 'Sin talla'; m.set(k, (m.get(k) || 0) + 1); }
    const tallas = [...m.entries()].sort((a, b) => ordenDeTalla(a[0], b[0])).map(([talla, cantidad]) => ({ talla, cantidad }));
    if (tallas.length) filas.push({ prenda, tallas, total: tallas.reduce((n, t) => n + t.cantidad, 0) });
  };
  for (const d of h?.disenos || []) cuenta(d.titulo, d.renglones.map(r => r.tallaJersey));
  const deUniforme = (h?.disenos || []).flatMap(d => d.renglones.filter(r => r.uniforme));
  cuenta('SHORT DE UNIFORME', deUniforme.map(r => r.tallaShort));
  if (deUniforme.length) filas.push({ prenda: 'MEDIAS DE UNIFORME', tallas: [], total: deUniforme.length });
  for (const s of h?.sueltas || []) {
    const total = s.tallas.reduce((n, t) => n + t.cantidad, 0);
    if (total) filas.push({ prenda: String(s.prenda).toUpperCase(), tallas: s.tallas, total });
  }
  return { filas, piezas: filas.reduce((n, f) => n + f.total, 0) };
}
