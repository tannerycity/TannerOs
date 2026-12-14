# Tanner LIVE por YouTube · las 4 cámaras sin comprar servidor

Una laptop del parque toma las cámaras del DVR y las manda a directos **no
listados** de YouTube. YouTube reparte el video (vean 5 o 500 personas, el
internet del parque sube cada cámara una sola vez). La gente entra por **un
solo enlace de Tanner LIVE** y elige Cancha 1, 2, 3 o 4.

**Modo un botón (recomendado, 10/12/2026):** la laptop se queda prendida. Un
administrador toca **Tanner LIVE › Transmitir › YouTube**, elige canchas y
listo: la laptop crea los directos sola, Tanner LIVE recibe los enlaces y
**Detener** apaga todo y borra los directos de YouTube.

```
DVR (usuario limitado, canales 9–12)
  → laptop del parque: "Tanner LIVE (dejar prendido)" (gateway/youtube/agente.mjs)
      ⇄ Tanner LIVE: cada 10 s "¿hay que transmitir?" (código propio de la laptop)
      → YouTube con la cuenta del club: crea directos no listados, manda video
  → app.tannerycity.com/ver/#… (Tanner LIVE: elige cancha, se apaga sola)
```

**Reglas:**
- Sólo se ve cuando un administrador lo activa, y se apaga sola, con
  **Detener** o con **Pausar todo**. Aplica igual a entrenamientos, partidos y
  rentas.
- Si la laptop pierde contacto con Tanner LIVE más de 3 minutos, apaga todo.
- La clave del DVR, el código de la laptop y el permiso de Google viven
  **sólo** en la laptop (`config.json`, `youtube-token.json`,
  `youtube-estado.json`, fuera del repo). Nunca por chat.
- Por omisión los directos van **no listados**, marcados **"para niños"** (sin
  chat ni comentarios) y **se borran de YouTube al terminar**. Se puede cambiar
  en `config.json` (`hecho_para_ninos`, `borrar_al_terminar`).
- El enlace de Tanner LIVE se puede reenviar, como un Facebook Live.

Internet: cada cámara usa ~3–6 Mbps de subida en calidad principal. Con 100
Mbps sobran para las 4.

---

## Una sola vez (≈ 1 hora)

### A. YouTube y Google (en cualquier computadora, con la cuenta dueña del canal)

| # | Qué | Cómo |
|---|---|---|
| 1 | **Activar directos** en el canal del club | YouTube Studio › Crear › Emitir en directo. La primera vez pide verificar el canal por teléfono y **tarda hasta 24 h** |
| 2 | **Proyecto de Google** | console.cloud.google.com › Seleccionar proyecto › **Proyecto nuevo** › nombre *Tanner LIVE* |
| 3 | **Activar la API** | APIs y servicios › Biblioteca › **YouTube Data API v3** › Habilitar |
| 4 | **Pantalla de consentimiento** | APIs y servicios › Pantalla de consentimiento de OAuth › **Externo** › nombre *Tanner LIVE*, correo del club. Al final, **Publicar app** (si se queda "en prueba", el permiso vence cada 7 días) |
| 5 | **Cliente para la laptop** | APIs y servicios › Credenciales › Crear credenciales › **ID de cliente de OAuth** › tipo **App de escritorio** › nombre *Laptop del parque*. Copia el **ID de cliente** y el **secreto** (van en `config.json`, no por chat) |

### B. Tanner LIVE

| # | Qué | Cómo |
|---|---|---|
| 6 | **Código de la laptop** | Tanner LIVE › Ajustes (engrane) › **Laptop del parque** › Conectar una laptop. Sale un código de 64 letras **una sola vez**: cópialo |

### C. La computadora del parque (conectada al internet del parque)

**Con instalador (Windows, recomendado):** copia la carpeta `gateway/youtube/`
(o el .zip *TannerLIVE-parque*) a la computadora del parque, *Extraer todo* y
doble clic en **`Instalar en esta compu`**. Instala Node y ffmpeg, pide los
datos una vez (IP, usuario y clave del DVR, canales, código de la laptop y el
`client_secret_….json` de Google), revisa las cámaras, conecta YouTube, la
deja arrancando sola al prender y sin dormirse, y la prende. Todo queda en
`C:\TannerLIVE`. Equivale a los pasos 7 a 13 de abajo.

**A mano:**

| # | Qué | Cómo |
|---|---|---|
| 7 | Instalar **Node** y **ffmpeg** | Windows (PowerShell): `winget install OpenJS.NodeJS.LTS` y `winget install Gyan.FFmpeg`. Mac: `brew install node ffmpeg`. Cerrar y volver a abrir la ventana |
| 8 | Copiar la carpeta `gateway/youtube/` a la laptop | Del repo, o te la paso en un .zip |
| 9 | Copiar `config.ejemplo.json` como **`config.json`** y llenarlo | `dvr.usuario` y `dvr.clave` (el usuario del DVR), `tanner.codigo` (paso 6), `youtube.client_id` y `youtube.client_secret` (paso 5). Las canchas ya están: canales 9, 10, 11 y 12 |
| 10 | Doble clic en **`Revisar camaras`** | Debe decir `bien · h264 …` en las 4. Si dice `OJO … H.264`, cambiar ese canal a H.264 en el DVR (Cámara › Codificar) o poner `"recodificar": true` |
| 11 | Doble clic en **`Conectar YouTube`** | Se abre Google: entra con la cuenta **dueña del canal** y acepta. Como la app es del club y no está "verificada" por Google, sale un aviso: *Configuración avanzada › Ir a Tanner LIVE*. Al final dice "Listo" |
| 12 | Doble clic en **`Tanner LIVE (dejar prendido)`** | Dice "laptop del parque lista". En Tanner LIVE › Ajustes › Laptop del parque aparece **En línea** |
| 13 | Que arranque sola al prender la laptop | Windows: Win+R › `shell:startup` › pegar ahí un acceso directo a `Tanner LIVE (dejar prendido).bat`. Configurar la laptop para **no suspenderse** |

En el DVR, para que YouTube no se queje: **flujo principal en H.264, imagen
completa (I-frame) cada 2 s, 25–30 fps, 2–4 Mbps**.

## Cada transmisión (10 segundos)

1. **app.tannerycity.com › Tanner LIVE › Transmitir**.
2. ¿Por dónde? **YouTube** › elige las canchas › duración y nombre (ej.
   *Entrenamiento T10*, *Final Copa TCP*) › **Empezar transmisión**.
3. **Copiar / WhatsApp**: el enlace sirve de inmediato. Unos segundos dice
   "está por empezar" y luego aparece el video solo.
4. Al terminar: **Detener** (o se apaga sola a la hora que elegiste).

### Sin laptop prendida: modo manual

Si la laptop del parque no está en línea, Transmitir › YouTube pide pegar los
enlaces de directos creados a mano: YouTube Studio › Programar (no listado,
inicio y detención automáticos, una clave por cámara en `clave_youtube`) y en
la laptop doble clic en **`Transmitir`**.

## Si algo sale mal

| Pasa | Haz |
|---|---|
| Tanner LIVE dice "La laptop del parque no está conectada" | ¿Está prendida, con internet y con "Tanner LIVE (dejar prendido)" abierto? |
| "No se pudo prender YouTube: … no tiene activados los directos" | Paso 1 (tarda hasta 24 h la primera vez) |
| "Hay que volver a conectar YouTube" | Paso 11. Si pasa cada semana, falta **Publicar app** (paso 4) |
| "Se acabó la cuota diaria de YouTube" | Alcanza para ~15 transmisiones de 4 canchas al día; espera a mañana |
| `No encuentro ffmpeg` | Paso 7, y volver a abrir la ventana |
| `NO RESPONDE` al revisar | La laptop no está en la red del parque, o el usuario/clave/canal está mal |
| YouTube avisa "intervalo de fotogramas clave" | I-frame cada 2 s en el DVR, o `"recodificar": true` |
| "El código de esta laptop no sirve" | La desconectaron en Tanner LIVE: paso 6 con un código nuevo |
| Algo que no debe verse | **Tanner LIVE › Ajustes › Pausar todas**: la laptop apaga en ~10 s y el enlace deja de enseñar video |

## Para quien mantiene el código

- Base: `h111_live_por_youtube` (`app.live_youtube`, `v2_live_youtube_*`) y
  `h121_live_un_boton` (`app.live_agentes`, `v2_live_agente_*`,
  `v2_live_youtube_automatico`). Sólo se guarda el **id** de 11 caracteres de
  cada directo y la huella sha256 del código de la laptop, nunca claves.
- La laptop entra a Tanner LIVE como anónima (clave pública) y sólo puede
  latir y reportar con su código; no lee datos del club.
- Pruebas: `supabase/tests/tanner-live/pruebas-youtube.sql` (local o rama),
  `scripts/qa-youtube.mjs`, `scripts/qa-humo-live.mjs`, y la de punta a punta
  `gateway/youtube/prueba-agente.mjs` (DVR simulado + YouTube simulado + base
  local: prende, llega H.264 + audio, Detener apaga y borra, errores en
  palabras, sin claves en la bitácora).
- Cuota de la API de YouTube: ~250 unidades por cancha por transmisión (de
  10 000 al día).
