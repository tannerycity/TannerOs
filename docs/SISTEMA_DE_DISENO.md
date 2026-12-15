# TannerOS · Sistema de diseño único

09/12/2026 · Sustituye como fuente de verdad visual a `UI_UX_SYSTEM_DRAFT_2026-08-19.md` (que sigue valiendo para arquitectura de información y la definición de terminado).

**Regla de oro:** un color, una letra, un radio o una sombra que aparezca en más de un lugar vive en `/tokens.css` (o en `/fonts.css` si es una letra), con nombre. Las pantallas usan `var(--tos-*)` y nunca un `#hex`.

---

## 1. Diagnóstico: por qué se decía "tenemos 3 sistemas"

Era cierto. Además había 35 paletas de módulo encima de esos tres.

| # | Sistema | Dónde vive | Tinta | Petróleo | Oro | Letra |
|---|---|---|---|---|---|---|
| A | **TannerOS clásico** (ago-2026) | `v2/styles.css`, `public-form.css` (63 páginas) | `#07191e` | `#056c7f` | `#b8a464` | Inter |
| B | **Shell / estilo Apple** | `v2/shell.css` (`--tos-*`) + `polish.css` (59 páginas) | `#053746` y `#173d4c` | `#087d8e` y `#17677a` | `#a78e49` | Sistema (SF), con `!important` |
| C | **Tannery City marca** (rediseño de Familias, páginas públicas) | `v2/familias`, `pagar`, `costos`, `encuesta`, `trabaja`, `visoria`, `centro-tanner` (`--tc-*`, `--oro`, `--noche`) | `#0b2a33` / `#07191e` | `#087d8e` | `#c6ac5c` | Barlow Condensed + Anton |

### Los choques que más daño hacían

1. **`polish.css` reescribía al sistema A.** `v2/styles.css` dice que `--ink` es `#07191e`, pero `polish.css` (que carga después en 59 páginas) lo cambia a `#173d4c` y el oro de `#b8a464` a `#a78e49`. Dos fuentes de verdad para la misma variable: quien leía `styles.css` veía un valor y la pantalla mostraba otro.
2. **La marca blanca no llega a la mitad de la app.** `v2/branding.js` sólo cambia `--ink/--teal/--gold` y `--tos-*`. Familias, Pagar, Taquilla, Becas y otros módulos usan `--fam-*`, `--tc-*` o `#hex` sueltos, así que **otro club que contrate TannerOS ve los colores de Tannery** en esas pantallas. Es un bug de producto SaaS, no sólo de estética.
3. **25 páginas de v2 cargan `styles.css` pero no `shell.css`.** Asistencia, Becas, Jugadores, Pedidos, Calendario y otras viven en otro sistema que la pantalla de Inicio.

### Cuánto se repetía (medido en el repo)

| Qué | Hoy | Meta |
|---|---|---|
| Hojas con paleta propia (`--algo:#hex`) | **38** | 1 (`tokens.css`) |
| Usos de `#hex` sueltos en CSS | **8,225** (vs 2,988 `var()`) | < 500 |
| Colores distintos | **689** | ~40 |
| Tonos de oro distintos | **11** (`#c6ac5c`, `#b8a464`, `#c8ae62`, `#a78e49`, `#d6c27d`…) | 3 (oro, oro claro, oro tinta) |
| Hojas que declaran `@font-face` | **17** | 1 (`fonts.css`) |
| Nombres para la misma letra | **7** (Inter = `TC Text` = `AgSans`; Barlow = `TC Cond` = `AgCond`; Anton = `TC Display` = `AgDisplay`) | 3 |
| `border-radius` distintos | **100** | 5 |
| `box-shadow` distintos | **448** | 3 |
| `theme-color` distintos | **9** | 1 |

---

## 2. La fuente única

| Archivo | Qué contiene |
|---|---|
| `/tokens.css` | Colores, letra, espacio, radio, sombra y movimiento, organizados en 3 capas (abajo) |
| `/fonts.css` | Los 3 `@font-face` (Inter, Barlow Condensed, Anton) y los alias viejos mientras se migra |
| `scripts/barreras/una-sola-fuente.mjs` | Barrera en CI: ninguna hoja nueva con paleta o letras propias, y los `#hex` sueltos sólo pueden bajar |

### Capas de `tokens.css`

1. **Marca (4 variables, white-label):** `--tos-marca-primario`, `--tos-marca-secundario`, `--tos-marca-acento` y `--tos-marca-fondo`. Son las únicas que toca `branding.js`.
2. **Sistema:** todo lo demás, derivado de la marca o fijo de la plataforma: `--tos-tinta`, `--tos-acento`, `--tos-oro`, estados (`--tos-ok/aviso/peligro` con su `-suave`), `--tos-font-*`, `--tos-s-*` (espacio), `--tos-r-*` (radio), `--tos-sombra-1..3`, `--tos-ease`.
3. **Alias:** `--ink`, `--teal`, `--gold`, `--tos-ink`, `--tos-teal`, `--tc-*`, `--oro`, `--noche`, `--crema`… apuntan a la capa 2, para que migrar no rompa nada. Se borran cuando ya nadie los usa.

### Valores canónicos propuestos

| Token | Valor | Por qué ganó |
|---|---|---|
| `--tos-noche` | `#07191e` | `theme-color` en 45 páginas, 333 usos |
| `--tos-marca-primario` (tinta) | `#0b2a33` | "Azul noche del club" fijado por Presidencia en `diseno-limpio.mjs`, 298 usos |
| `--tos-marca-secundario` (petróleo) | `#087d8e` | Shell + Familias, 143 usos |
| `--tos-marca-acento` (oro) | `#c6ac5c` | Es el oro del escudo oficial (`brand/crest-gold.png` ≈ `#c8a860`) y el más usado (85) |
| `--tos-fondo` / `--tos-fondo-2` | `#f7f9f8` / `#eef2f1` | 320 y 367 usos |
| `--tos-font-texto` | Sistema (SF) → Inter | Lo que ya ve el usuario en 59 páginas por `polish.css` (estilo Apple) |
| `--tos-font-titulo` / `--tos-font-cartel` | Barlow Condensed / Anton | Identidad de club ya usada en Familias, Tienda y Visoria |

---

## 3. Plan de migración (sin romper producción)

| Fase | Qué | Riesgo visual | Estado |
|---|---|---|---|
| **0** | Crear `tokens.css`, `fonts.css`, la barrera y este documento | Ninguno (aún no se cargan) | ✅ Hecho |
| **1** | Cargar `/fonts.css` + `/tokens.css` **primero** en todas las páginas (72). Quitar el `:root` de `polish.css` y de `v2/styles.css` (los alias toman su lugar) | Bajo: en pantallas con sesión manda la marca guardada en la base (ver §4.4) | ✅ Hecho |
| **2** | `branding.js` escribe sólo las 4 variables `--tos-marca-*`; `tokens.css` hace que `--ink`, `--tos-ink`, `--tc-navy`, `--gold`… las sigan. Se quitó la paleta fija de `v2/shell.css` y `public-form.css`. Oro de Tannery en la base: `#9A9169` → `#C6AC5C` | Bajo: oro del escudo en toda la app | ✅ Hecho (14/12/2026) |
| **3** | Migrar módulo por módulo. ✅ Familias (§5). Siguen: Jugadores, Taquilla, Tienda, Formación, Patrocinadores… | Bajo, con captura antes/después por módulo | Pendiente |
| **4** | Borrar alias y nombres de letra viejos cuando tengan 0 usos | Ninguno | Pendiente |

### Checklist por PR de migración (Definition of Done)

- [ ] El módulo ya no aparece en `PALETAS_PENDIENTES` ni en `LETRAS_PENDIENTES`
- [ ] `MAX_HEX_SUELTOS` y `MAX_COLORES` (en `diseno-limpio.mjs`) bajaron al nuevo conteo
- [ ] Capturas antes/después en 390 px y 1280 px
- [ ] Se probó con la marca de un club demo (Mi Club FC) y los colores cambian en el módulo
- [ ] `node scripts/qa-static.mjs` en verde

---

## 4. Revisión de color: ¿sirven al ojo humano? (09/12/2026)

Criterios: **WCAG 2.2 AA** (texto ≥ 4.5:1; texto grande y bordes de controles ≥ 3:1), **APCA** (Lc ≥ 75 para texto de lectura, ≥ 60 para texto de contenido y ≥ 45 para títulos grandes) y simulación de **daltonismo** (Machado 2009, distancia ΔE). Es lo mismo que piden Apple (Human Interface Guidelines) y Material para apps.

### 4.1 Lo que pasa sin cambios

| Par | WCAG | APCA Lc | Uso |
|---|---|---|---|
| Tinta `#0b2a33` sobre fondo / blanco | 14.3 / 15.1 | 98 / 102 | Texto principal |
| Blanco sobre botón tinta | 15.1 | 105 | Botón principal |
| Blanco sobre petróleo `#087d8e` | 4.8 | 79 | Botón secundario |
| Oro `#c6ac5c` sobre noche `#07191e` | 8.1 | 57 | Oro sobre oscuro (títulos, escudo) |
| Noche sobre botón oro | 8.1 | 59 | Botón dorado |
| Oro tinta `#745f22` sobre blanco / crema | 6.2 / 5.5 | 81 / 73 | Oro en texto sobre claro |
| OK / Aviso / Peligro sobre su fondo suave | 6.0 / 4.8 / 5.1 | 76 / 69 / 69 | Etiquetas de estado |

### 4.2 Lo que fallaba y cómo quedó

| Problema | Antes | Corrección en `tokens.css` | Después |
|---|---|---|---|
| Texto suave en bloques grises | `#6b7c80`: 3.9:1 | `--tos-texto-suave: #5f7076` (ya tenía 109 usos) | 4.6:1 |
| Enlaces en petróleo sobre gris | 4.3:1 | `--tos-acento-texto` (petróleo 18% más oscuro) | 6.5:1 (5.8 sobre gris) |
| Bordes de campos de formulario | `#dfe7e5`: 1.3:1 (no se ve dónde escribir) | `--tos-linea-control: #7f8c91` | 3.5:1 |
| Oro como texto sobre claro | 2.2:1 | Regla: nunca; usar `--tos-oro-tinta` | 6.2:1 |
| Texto blanco en botón de WhatsApp | 2.0:1 | `--tos-whatsapp-texto` = noche | 9.1:1 |
| Texto tenue `#8a969b` | 3.0:1 | Sólo para deshabilitado o decoración (WCAG lo exime) | n/a |

### 4.3 Daltonismo (1 de cada 12 hombres)

| Par | Normal | Deuteranopía | Protanopía | Veredicto |
|---|---|---|---|---|
| Petróleo vs oro | 69 | 69 | 62 | ✅ La pareja de marca se distingue siempre |
| Tinta vs petróleo | 37 | 33 | 35 | ✅ |
| OK vs peligro | 93 | 30 | **9** | ⚠️ Con protanopía casi se confunden |
| Aviso vs peligro | 48 | **1.5** | 21 | ❌ Con deuteranopía se ven idénticos |

**Regla (WCAG 1.4.1):** un estado nunca se comunica sólo con color. Siempre lleva ícono o palabra: "Pagado ✓", "Atrasado ⚠", "Vence hoy". No se cambian los colores, porque rojo, verde y ámbar son la convención que todo mundo entiende; lo que se exige es la redundancia.

### 4.4 Hallazgo: hay una cuarta fuente de color, en la base de datos

En las pantallas con sesión, `v2/branding.js` escribe encima los colores guardados en `organizations.branding`, y esos ganan sobre cualquier CSS. Hoy Tannery City FC tiene guardado:

| Rol | En la base | Evaluación |
|---|---|---|
| Primario | `#184159` | Es el azul del escudo oficial (`crest-navy.png` ≈ `#184058`); 10.8:1 con blanco ✅ |
| Secundario | `#247C8F` | 4.8:1 con blanco ✅; 4.3:1 sobre la crema `#F5F3EB` (justo) |
| Acento | `#9A9169` | ❌ Oro apagado: no es el del escudo; 3.4:1 sobre el primario |
| Fondo | `#F5F3EB` | Crema, distinto del `#f7f9f8` del CSS |

Además, `branding.js` y la migración de marca blanca traen su propio valor por omisión (`#012A3A`). La fase 2 debe dejar **una** fuente: la marca guardada en la base alimenta sólo las 4 variables `--tos-marca-*`, y la base de Tannery se actualiza a los valores aprobados.

### 4.5 Fase 2 aplicada (14/12/2026)

| Rol | Tannery City FC en la base | `tokens.css` (sin sesión) |
|---|---|---|
| Primario (botones, barra) | `#184159` (azul del escudo) | `#184159` |
| Secundario (petróleo) | `#247C8F` | `#247c8f` |
| Acento (oro) | `#C6AC5C` (antes `#9A9169`) | `#c6ac5c` |
| Fondo | `#F5F3EB` | `#f5f3eb` |

- El texto fuerte se queda fijo en `--tos-tinta: #0b2a33` (15:1) y no cambia con la marca, para que ningún club pueda dejar el texto ilegible.
- Contraste con los valores finales: blanco sobre primario 10.8:1, blanco sobre secundario 4.8:1, enlace (`--tos-acento-texto`) 6.5:1 sobre blanco y 5.9:1 sobre crema, oro sobre primario 4.9:1, texto suave sobre crema 4.7:1.
- Pruebas: `scripts/qa-humo-marca-unica.mjs` (Chromium) comprueba que otro club cambia `--ink`, `--tos-ink`, `--tc-navy`, `--gold`, fondo y enlaces con sólo sus 4 colores. La barrera `una-sola-fuente.mjs` falla si otra hoja vuelve a fijar uno de esos nombres.
- Pendiente: los colores por omisión de clubes nuevos (`#012A3A` en `branding.js`, Brand Studio, `admin/clubes`, `jersey-mockup.js` y la función SQL) siguen siendo los de la plataforma; se unifican en una sola constante en la fase 4.

## 5. Fase 3 · Portal de Familias (14/12/2026)

**Antes:** el portal nunca pedía los colores del club (`v2_portal_home` no los trae) y además tenía dos paletas propias (`--fam-*` y `--tc-*`), 13 `@font-face` y 376 colores sueltos. Una familia de otro club veía los colores de Tannery.

| Qué | Antes | Después |
|---|---|---|
| Colores del club | Nunca se pedían | `v2_portal_marca()` (migración h126) da los 4 colores del club de la familia; `aplicaColoresDeMarca` (en `v2/branding.js`) los escribe y se guardan para la siguiente visita, para que no parpadee otro club |
| Paletas propias | `--fam-*` y `--tc-*` con `#hex` | `--fam-*` son nombres cortos de `--tos-*`; `--tc-*` viven en `tokens.css` |
| `@font-face` | 13 | 0 (`/fonts.css`) |
| `#hex` sueltos | 376 | 249 (todos los de marca y estado ya son tokens; quedan blancos y neutros) |
| Gris de texto | `#6b7c80` (3.9:1 sobre gris) | `--tos-texto-suave` (4.6:1) |

- Tokens nuevos: `--tos-linea-marca` (filete dorado que sigue al acento), `--tos-linea-tenue(-2)` y `--tos-rojo-club` (`#d6452e`, valor Curti Brother).
- Para Tannery cambia: los botones oscuros pasan de `#0b2a33` al azul del escudo `#184159` y el fondo de `#f4eedc` a la crema de marca `#f5f3eb`. La barra superior se queda en noche `#07191e`, que funciona con cualquier club.
- Pruebas: `qa-humo-familias.mjs` ahora entra como otro club y comprueba primario, oro, fondo y el guardado para la siguiente visita (se rompió a propósito: 4 fallas).
- Evidencia: `docs/evidencias/familias-marca-unica-arranque.png` y `familias-marca-unica-cuenta.png` (antes / Tannery / otro club).

## 6. Fase 3 · Jugadores (15/12/2026)

La hoja más pesada de la app (`v2/jugadores/styles.css`, 115 KB) no usaba variables: 824 `#hex` escritos a mano, así que la marca del club no llegaba a ninguna parte de Jugadores.

| Qué | Antes | Después |
|---|---|---|
| `#hex` sueltos | 824 | 404 (420 pasan a `var(--tos-*)`) |
| `@font-face` propios | 2 | 0 (`/fonts.css`) |
| Marca de otro club | No llegaba | Filtros activos, avatares, menú y botón + toman el primario del club |
| Grises de texto | `#6b7c80`, `#718386`, `#66737a`, `#68777d`, `#7a8a8e` | Uno: `--tos-texto-suave` (4.6:1) |
| Rojos de alerta | 5 tonos | Uno: `--tos-peligro` |

- Para Tannery el cambio visible es mínimo: los textos en petróleo usan `--tos-acento-texto`, el tono que pasa AA.
- Lo que queda en `#hex` son neutros (blancos, grises de fondo) sin dueño claro todavía. Se consolidan cuando haya tokens de superficie (fase 4).
- Pruebas: las 11 suites de humo que abren Jugadores en verde (lista, ficha, evaluación, posición, números, foto, fechas de ingreso, historial de pagos, importar, terminar patrocinio, uniformes).
- Evidencia: `docs/evidencias/jugadores-tokens-tannery.png`, `jugadores-tokens-ficha.png` y `jugadores-tokens-otro-club.png`.

## 7. Fase 3 · Todos los demás módulos (15/12/2026)

Se aplicó la misma migración a las 84 hojas del sitio (Taquilla, Tienda, Patrocinadores, Formación, Shell, Catálogo, Prospectos, Visorias, Usuarios, Mensajes, Cobro, Asistencia, Becas…), con una regla por propiedad:

| Propiedad | Navy del club `#0b2a33` | Petróleo `#087d8e` |
|---|---|---|
| `color` y demás que pintan letra | `--tos-tinta` (fijo, 15:1) | `--tos-acento-texto` (6.5:1) |
| Fondos, bordes, sombras, rellenos | `--tos-boton` (marca) | `--tos-acento` (marca) |
| Variables propias del módulo | `--tos-boton` | `--tos-acento-texto` |

También se unificaron: 6 grises de texto en `--tos-texto-suave`, 10 rojos en `--tos-peligro`, 5 verdes en `--tos-ok`, 3 ámbar en `--tos-aviso`, sus fondos suaves, 4 azules viejos de marca (`#053746`, `#0b3d4a`, `#0b3d5c`, `#184159`) en `--tos-boton` y 3 oros en `--tos-oro`.

Tokens nuevos de superficie: `--tos-fondo-frio` (`#f7f9f8`, el gris de las pantallas de staff) y `--tos-relleno` (`#e4ebe9`, chips y segmentados).

| Indicador | Al empezar (09/12) | Hoy |
|---|---|---|
| `#hex` sueltos en estilos | 8,225 | **3,918** (1,407 son `#fff`) |
| Colores distintos (v2 + visoria) | 488 | **426** |
| Hojas con `@font-face` propio | 17 | **0** |
| Hojas con paleta propia | 38 | 31 (ya escritas con tokens; quedan variantes por estado) |

### Lo que queda para la fase 4
- **Grises oscuros de texto secundario** (`#42575d`, `#3c4e52`, `#4b6066`, `#4a6870`, `#4f6469`, `#31525c`: unos 310 usos). Todos pasan AA; falta decidir un solo `--tos-texto-medio`.
- **Colores de sistema iOS** en Taquilla y Tienda (`#0a84ff`, `#ffd60a`, `#1c1c1e`, `#6e6e73`). Son deliberados del "estilo Apple"; decidir si se quedan o pasan a la marca.
- **Blancos** (`#fff`): se quedan como `#fff`, no tienen ambigüedad.

## 8. Fase 4 · Grises y colores de iOS siguen la marca del club (15/12/2026)

Decisión de Presidencia: **Taquilla, Tienda y el resto siguen la marca del club, no los colores de sistema de iOS.**

| Antes | Después | Por qué |
|---|---|---|
| Azul iOS `#0a84ff`, `#0a6ad8`, `#1f5fbf` (botones y enlaces) | `--tos-acento` / `--tos-acento-texto` | Un botón azul de Apple en el cobro de otro club rompe su identidad |
| Fondo azul claro `#eef6ff` | `--tos-acento-suave` | Igual |
| Amarillo iOS `#ffd60a` (acentos sobre oscuro) | `--tos-oro` | Es el papel del acento de marca |
| Naranja iOS `#ff9f0a` con letra blanca (2:1) | `--tos-oro` con letra `--tos-noche` (8:1) | Marca y contraste |
| Rojo iOS `#ff3b30` en insignias (3.5:1 con blanco) | `--tos-peligro` (5.9:1) | Contraste AA |
| 7 grises oscuros (`#42575d`, `#3c4e52`, `#4b6066`, `#4a6870`, `#4f6469`, `#31525c`, `#3a3a3c`) | `--tos-texto-medio` (`#42575d`, 7.4:1) | Un solo texto secundario |
| Grises iOS `#1c1c1e`, `#6e6e73`, `#8e8e93`, `#c7c7cc`, `#e5e5ea`, `#d1d1d6` | `--tos-texto`, `--tos-texto-suave`, `--tos-texto-tenue`, `--tos-relleno`, `--tos-linea-fuerte` | Mismo papel, una fuente. `#8e8e93` daba 3.3:1 y ahora 4.6:1 |

| Indicador | Al empezar (09/12) | Fase 3 | **Fase 4** |
|---|---|---|---|
| `#hex` sueltos | 8,225 | 3,918 | **3,303** (1,407 son `#fff`) |
| Colores distintos (v2 + visoria) | 488 | 426 | **402** |
| Hojas con paleta propia | 38 | 31 | **29** |

**Verificación fase 4:** 86 suites de navegador en verde (Mensajes ahora espera el color del club en el globito y el contador de menciones). Con capturas regeneradas en ambas versiones sólo cambian 6 pantallas, todas por el cambio buscado: botones y enlaces azules de iOS → acento del club, amarillo iOS → oro del escudo. Ver `docs/evidencias/fase4-costos-antes-despues.png` y `docs/evidencias/fase4-profes-antes-despues.png`.
