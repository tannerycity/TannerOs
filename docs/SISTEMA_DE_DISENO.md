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
| **1** | Cargar `/fonts.css` + `/tokens.css` **primero** en todas las páginas. Quitar el `:root` de `polish.css` y de `v2/styles.css` (los alias toman su lugar) | Bajo: el shell queda en `#0b2a33` / `#087d8e` / `#c6ac5c` | Pendiente de visto bueno |
| **2** | `branding.js` escribe sólo las 4 variables de marca, y la marca blanca llega a todo | Ninguno para Tannery; corrige otros clubes | Pendiente |
| **3** | Migrar módulo por módulo, de mayor a menor peso: Jugadores (115 KB), Taquilla, Familias, Tienda, Formación, Patrocinadores… Cada PR cambia `#hex` → `var(--tos-*)`, borra su paleta y baja el tope de la barrera | Bajo, con captura antes/después por módulo | Pendiente |
| **4** | Borrar alias y nombres de letra viejos cuando tengan 0 usos | Ninguno | Pendiente |

### Checklist por PR de migración (Definition of Done)

- [ ] El módulo ya no aparece en `PALETAS_PENDIENTES` ni en `LETRAS_PENDIENTES`
- [ ] `MAX_HEX_SUELTOS` y `MAX_COLORES` (en `diseno-limpio.mjs`) bajaron al nuevo conteo
- [ ] Capturas antes/después en 390 px y 1280 px
- [ ] Se probó con la marca de un club demo (Mi Club FC) y los colores cambian en el módulo
- [ ] `node scripts/qa-static.mjs` en verde
