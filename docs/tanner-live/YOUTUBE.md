# Tanner LIVE por YouTube · las 4 cámaras sin comprar servidor

Una laptop del parque manda cada cámara del DVR a un directo **no listado**
de YouTube. YouTube reparte el video (vean 5 o 500 personas, el internet del
parque sube cada cámara una sola vez). En Tanner LIVE se pegan los enlaces de
los directos y sale **un solo enlace de Tanner LIVE** donde la gente elige
Cámara 1, 2, 3 o 4.

```
DVR (usuario limitado, canales 9–12)
  → laptop del parque (gateway/youtube/transmite.mjs, ffmpeg)
  → 4 directos no listados de YouTube
  → app.tannerycity.com/ver/#… (Tanner LIVE: elige cámara, se apaga sola)
```

**Reglas:**
- Sólo se ve cuando un administrador de Tanner LIVE la activa (botón
  **Transmitir**), y se apaga sola o con **Detener**. **Pausar todo** también
  la oculta.
- La clave del DVR y las de YouTube viven **sólo** en la laptop
  (`gateway/youtube/config.json`, fuera del repo). Nunca por chat.
- El enlace de Tanner LIVE se puede reenviar, como un Facebook Live. El de
  YouTube también: por eso los directos van **no listados** y se terminan al
  acabar.

Internet: cada cámara usa ~3–6 Mbps de subida en calidad principal. Con 100
Mbps sobran para las 4.

---

## Una sola vez (≈ 1 hora)

| # | Qué | Cómo |
|---|---|---|
| 1 | **Activar directos** en el canal de YouTube del club | YouTube Studio › Crear › Emitir en directo. La primera vez pide verificar el canal por teléfono y **tarda hasta 24 h** |
| 2 | **4 claves de transmisión** | YouTube Studio › Emitir en directo › Transmisión › Clave de transmisión › *Crear clave nueva*: "Cámara 1"…"Cámara 4" (tipo **variable**, no la predeterminada) |
| 3 | **Usuario limitado del DVR** (`tannerlive`) | Lo da el instalador. Sólo vista en vivo de los canales de la cancha |
| 4 | **Laptop del parque**: instalar Node y ffmpeg | Windows (PowerShell): `winget install OpenJS.NodeJS.LTS` y `winget install Gyan.FFmpeg`. Mac: `brew install node ffmpeg`. Cerrar y volver a abrir la ventana |
| 5 | Copiar la carpeta `gateway/youtube/` a la laptop | Del repo, o te la paso en un .zip |
| 6 | Copiar `config.ejemplo.json` como **`config.json`** y llenarlo | La clave del DVR en `dvr.clave` y cada clave de YouTube en `clave_youtube`. Los canales ya están: 9, 10, 11 y 12 |
| 7 | Doble clic en **`Revisar camaras`** | Debe decir `bien · h264 …` en las 4. Si dice `OJO … H.264`, cambiar ese canal a H.264 en el DVR (Cámara › Codificar) o poner `"recodificar": true` |

En el DVR, para que YouTube no se queje: **flujo principal en H.264, imagen
completa (I-frame) cada 2 s, 25–30 fps, 2–4 Mbps**.

## Cada transmisión (≈ 3 minutos)

1. **YouTube Studio › Emitir en directo › Programar** 4 directos (o
   duplicar los de la vez pasada), cada uno:
   - Visibilidad **No listado**.
   - Clave de transmisión: la de esa cámara.
   - **Inicio automático** y **Detención automática**: activados.
   - "Hecho para niños": según el contenido.
2. En la laptop: doble clic en **`Transmitir`**. Cada cámara dice
   **AL AIRE**. Si una se corta, el programa la reconecta sola.
3. En **app.tannerycity.com › Tanner LIVE › Transmitir**:
   - ¿Por dónde? **YouTube**.
   - Pega el enlace de cada directo (YouTube › Compartir, o la dirección de
     YouTube Studio). La cámara que no transmitas, vacía.
   - Duración y nombre (ej. *Entrenamiento T10*, *Final Copa TCP*).
   - **Empezar transmisión** › Copiar / WhatsApp.
4. Al terminar: **Detener** en Tanner LIVE y **cerrar la ventana** de la
   laptop (con *Detención automática*, YouTube termina el directo solo).

## Si algo sale mal

| Pasa | Haz |
|---|---|
| `No encuentro ffmpeg` | Paso 4, y volver a abrir la ventana |
| `NO RESPONDE` al revisar | La laptop no está en la red del parque, o el usuario/clave/canal está mal |
| La cámara dice AL AIRE pero YouTube no la muestra | Ese directo no tiene la clave correcta, o le falta *Inicio automático* |
| YouTube avisa "intervalo de fotogramas clave" | I-frame cada 2 s en el DVR, o `"recodificar": true` |
| "No es de un directo de YouTube" en Tanner LIVE | Copiar el enlace otra vez desde YouTube › Compartir |
| Algo que no debe verse | **Tanner LIVE › Ajustes › Pausar todas**: el enlace deja de enseñar video en menos de un minuto. Y cerrar la ventana de la laptop |

## Para quien mantiene el código

- Base: `supabase/migrations/20261202115153_h111_live_por_youtube.sql`
  (`app.live_youtube`, `v2_live_youtube_*`). Sólo guarda el **id** de 11
  caracteres de cada directo, nunca claves.
- Pruebas: `supabase/tests/tanner-live/pruebas-youtube.sql` (local o rama),
  `scripts/qa-youtube.mjs` (laptop y enlaces), `scripts/qa-humo-live.mjs`
  (pantallas).
- La laptop se probó en local con un DVR simulado (MediaMTX con usuario y
  clave, misma URL de Dahua) y un receptor RTMP: llega H.264 + AAC, detecta
  "AL AIRE", detecta cuando el video se congela y se reconecta sola, y no
  imprime la clave del DVR ni las de YouTube.
- Más adelante: crear los 4 directos automáticamente con la API de YouTube
  para no programarlos a mano.
