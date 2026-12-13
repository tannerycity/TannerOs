# Portal de Familias: el recorrido del papá en pocos toques

Fecha: 09/12/2026. Objetivo: que un papá vea todo el recorrido de su hijo en el club con 1 o 2 toques desde que abre el portal.

## 1. Diagnóstico

| Lo que el papá quiere saber | Dónde está hoy | Toques |
|---|---|---|
| ¿Debo algo? ¿Falta firmar? | Inicio (misión del día) | 0 |
| ¿Cuándo entrena / juega? | Inicio (lo próximo) y Club › Calendario | 0–2 |
| ¿Cómo va mi hijo? | Mi Tanner (valoración, asistencia, fuerte) | 1 |
| ¿Quién lo entrena? | Mi Tanner › Sus profes | 1 + scroll |
| ¿Qué valores aprende? | Club › ADN Tanner o Mi Tanner › Lo que aprende | 2 |
| Uniforme | Tienda (vitrina + tienda oficial) | 1 |
| Entrar al estacionamiento | Club › Parking | 2 |
| Reglas, becas, trámites | Club › Guía y Cuenta › Trámites | 2 |

Lo que sobra:
1. **Dos lugares para lo mismo**: trámites en Cuenta y en Guía; valores en Club y en Mi Tanner.
2. **El gafete está a 2 toques**, justo cuando se usa: en la pluma del estacionamiento, con prisa.
3. **No hay una línea de tiempo**: el papá ve fotos sueltas (asistencia, valoración, pagos), no "su historia en el club".

## 2. Propuesta: 4 secciones + accesos rápidos

| Barra inferior | Qué contiene | Por qué |
|---|---|---|
| **Inicio** | Misión del día (lo pendiente), lo próximo, avisos y accesos rápidos | Lo urgente en 0 toques |
| **Mi Tanner** | Su recorrido: línea de tiempo, valoración tipo futbolista, asistencia, profes, lo que aprende | Todo lo del niño en un solo lugar |
| **Club** | Calendario, ADN Tanner, Guía (reglas, becas, trámites) y Tienda | Lo del club, no lo del niño |
| **Cuenta** | Pagos, movimientos, documentos y gafete | Lo administrativo |

Fuera de la barra:
- **Accesos rápidos en Inicio** (4 botones con icono): Mi gafete, Pagar, Calendario, Tienda. Cada uno abre directo, en 1 toque.
- **Gafete en la pantalla de bloqueo**: botón "Guardar pase" (ya existe) y, en una segunda fase, Apple/Google Wallet.

## 3. La pieza nueva: "Su camino en el club" (línea de tiempo)

En Mi Tanner, una línea vertical con los hitos del niño, el más reciente arriba:

- Ingreso al club y categoría (T6 → T12)
- Cada valoración: "Subió en Cuerpo", con el radar al tocarla
- Rachas de asistencia y partidos jugados
- Insignias y Retos logrados
- Fotos oficiales (cuando el club cambia la foto)
- Cambios de categoría y torneos

Todo sale de datos que ya existen (asistencia, valoraciones, partidos, insignias). Solo hace falta juntarlos en una función de la base de datos (`v2_portal_timeline`).

## 4. Plan por fases

| Fase | Qué | Esfuerzo |
|---|---|---|
| A | Accesos rápidos en Inicio (gafete en 1 toque) | 1 sesión |
| B | Unificar trámites (Guía manda a Cuenta) y valores (un solo lugar) | 1 sesión |
| C | Barra de 4 secciones: Tienda entra a Club, gafete a Cuenta | 1 sesión + avisar a familias |
| D | Línea de tiempo "Su camino en el club" | 2 sesiones + 1 función nueva en la base de datos |
| E | Apple/Google Wallet para el gafete | Requiere cuentas de desarrollador |

## 5. Cómo medir que funcionó

- Toques promedio para llegar al gafete: meta 1.
- % de familias que abren Mi Tanner cada semana.
- Preguntas por WhatsApp de "¿cuánto debo?" o "¿a qué hora entrena?": deben bajar.

## 3. Segunda pasada (10/12/2026): un lugar para cada cosa

Regla: cada cosa se hace en un solo lugar, con un botón y poco texto.

| Qué | Un solo lugar | Toques |
|---|---|---|
| Pagar | Cuenta › Pagos: un botón grande "Pagar $X" (Inicio sólo avisa y lleva ahí) | 1–2 |
| Beca | Cuenta › Beca: "Pagas $X al mes" o "Pide tu beca" | 2 |
| Trámites | Inicio: "Completar ahora", una pantalla por paso | 1 |
| Gafete | Club › Parking | 2 |

Qué se quitó de Inicio: los trámites repetidos en Pendientes (ya están en "Completar ahora"), el nombre del club repetido en el saludo y textos largos (fotos, avisos en el celular, sin avisos).

Siguiente paso recomendado: accesos rápidos en Inicio (Gafete, Pagar, Calendario, Tienda) para dejar todo a 1 toque.
