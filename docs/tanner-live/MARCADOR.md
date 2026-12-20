# Tanner LIVE · marcador en vivo

Marcador estilo TV (equipos, marcador, reloj, periodo y patrocinadores) que se
maneja desde el celular. Se ve **encima del video** en el enlace de Tanner
LIVE y en **OBS** como "Fuente de navegador".

## Crear un marcador

- **Encima del video:** Tanner LIVE › transmisión de YouTube al aire ›
  **Marcador** › nombres y colores › *Crear marcador*.
- **Sólo para OBS:** Ajustes › **Marcadores** › *Nuevo marcador*.

Al crearlo salen dos enlaces:

| Enlace | Para qué | Quién |
|---|---|---|
| **Control** (`/marcador/control/#…`) | +1 gol, reloj, periodo, equipos y colores, mostrar/ocultar | Un administrador o **alguien de fuera** (árbitro, mesa): *Mandar control* por WhatsApp. No necesita cuenta |
| **OBS** (`/marcador/#…`) | Sólo ver. Fondo transparente | OBS › Fuentes › + › Navegador › pega la dirección, ancho 1920, alto 1080. `?escala=1.5` lo agranda, `?x=48&y=40` lo mueve |

Los dos dejan de servir cuando se **cierra** el marcador o a las 4 horas
(máximo 12).

## Patrocinadores

Marcador › **Patrocinadores**: elige marcas de **Patrocinios** (con su logo) o
**sube un PNG** (máximo 2 MB) con el nombre de la marca. Rotan cada 8 segundos.
Sólo un administrador los cambia; el enlace de control no.

## Reglas

- El reloj lo lleva el servidor: todos los teléfonos marcan lo mismo aunque su
  hora esté mal. Medio tiempo, penales y final paran el reloj solos.
- Los colores se validan (`#rrggbb`) y los nombres se escapan: nada de lo que
  se escribe en el control se vuelve código en la pantalla.
- Logos: sólo enlaces firmados del almacén del club (`organizations/<club>/live/…`
  o los de Patrocinios), válidos mientras dure el marcador.
- Si alguien ve el video directo en YouTube (no por el enlace de Tanner LIVE),
  no ve el marcador; para que quede "quemado" en el video hay que usar OBS.

## Código

- Base: `h136_live_marcador` (`app.live_marcadores`, `v2_live_marcador_*`).
- Pantallas: `v2/live/marcador.js` (barra y reloj), `v2/marcador/` (OBS),
  `v2/marcador/control/` (celular), Tanner LIVE (`v2/live/app.js`) y `/ver/`.
- Pruebas: `supabase/tests/tanner-live/pruebas-marcador.sql`,
  `scripts/qa-marcador.mjs`, `scripts/qa-humo-live.mjs`.
