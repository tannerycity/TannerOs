# Reglas de UI de la casa

Reglas que pidió Presidencia y que valen para **toda** pantalla nueva o rediseñada.
Si una pantalla rompe una de estas reglas, es un bug.

## 1. Ventanas: siempre aire arriba para poder cerrar (30/11/2026)

> "No tiene aire arriba y cuesta cerrar. Déjalo como una guía: siempre dejar
> aire para poder cerrar arriba."

Toda ventana (`.modal-backdrop` con su tarjeta adentro):

| # | Regla | Cómo se cumple |
|---|---|---|
| 1 | **Aire arriba**: la zona segura del celular (notch, hora, batería) + 24px | Lo pone `polish.css` en `.modal-backdrop` con `env(safe-area-inset-top)` |
| 2 | **Nunca más alta que la pantalla**: si no cabe, se desplaza por dentro | `polish.css`: `max-height` de la tarjeta = alto de la pantalla − zonas seguras − 48px |
| 3 | **La ✕ siempre a la vista**: el encabezado queda pegado arriba al desplazar | Clase `ventana-cabeza` en el encabezado; la tarjeta define su relleno en `--v-pad` |
| 4 | **La ✕ se toca fácil**: mínimo 44 × 44 px | Clase `ventana-cerrar` en el botón de cerrar |

Ejemplo:

```html
<div class="modal-backdrop">
  <div class="mi-tarjeta" style="--v-pad:20px; padding:20px" role="dialog" aria-modal="true">
    <div class="ventana-cabeza">
      <h2>Título</h2>
      <button class="ventana-cerrar" aria-label="Cerrar">✕</button>
    </div>
    …
  </div>
</div>
```

No hacer:

- Centrar con `place-items:center` una tarjeta sin `max-height`: si es más alta que
  el celular, la parte de arriba (con la ✕) se corta y no se alcanza.
- Darle `margin:0` a la tarjeta en celular para "ganar espacio": queda pegada a la hora.
- Botones de cerrar de menos de 44px.

`scripts/qa-static.mjs` revisa que la regla siga en `polish.css` y que las ventanas del
Calendario usen `ventana-cabeza` y `ventana-cerrar`.
