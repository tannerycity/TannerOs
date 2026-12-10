// Tanner LIVE · la laptop del parque en modo "un botón" (10/12/2026).
//
// Se deja prendida. Cada 10 s le dice a Tanner LIVE "sigo aquí" y Tanner LIVE
// le contesta qué transmisiones deben estar al aire. Cuando un administrador
// toca Transmitir › YouTube:
//   1. crea un directo NO LISTADO por cámara en el canal del club,
//   2. manda cada cámara del DVR a su directo,
//   3. le pasa a Tanner LIVE los ids, y el enlace de Tanner LIVE ya se ve.
// Cuando la detienen (o la pausan, o llega la hora de fin), apaga las cámaras,
// termina los directos y, por omisión, los borra de YouTube.
//
//   node agente.mjs
//
// Antes: config.json con tanner.codigo y youtube.client_id/secret, y una vez
// "Conectar YouTube" (autoriza.mjs). Guía: docs/tanner-live/YOUTUBE.md.
//
// Si pierde contacto con Tanner LIVE más de 3 minutos, apaga todo: nunca se
// queda transmitiendo sin que alguien lo pueda detener.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargaConfig, revisaFfmpeg, arrancaCamara, tapa, hora, AQUI_YT } from './transmite.mjs';
import { creaYoutube, rutasYoutube } from './youtube.mjs';

export const VERSION = '1.0';
const LATIDO_MS = Number(process.env.TANNER_YT_LATIDO_MS || 10000);
const SIN_CONTACTO_MS = Number(process.env.TANNER_YT_SIN_CONTACTO_MS || 180000);

// --------------------------------------------------------- piezas puras ----

// Qué hacer con lo que está corriendo frente a lo que pide Tanner LIVE.
export function planifica(corriendo, pedidas, ahora = Date.now()) {
  const vivas = pedidas.filter(t => t?.id && Date.parse(t.termina) > ahora);
  const ids = new Set(vivas.map(t => t.id));
  return {
    iniciar: vivas.filter(t => !corriendo.has(t.id)),
    detener: [...corriendo.keys()].filter(id => !ids.has(id) || Date.parse(corriendo.get(id).termina) <= ahora)
  };
}

export const camarasParaTanner = cfg => cfg.camaras.map(c => ({ n: c.n, nombre: c.nombre }));
export const tituloDirecto = (titulo, cam) => `${titulo || 'Tanner LIVE'} · ${cam.nombre}`.slice(0, 100);

export function creaTanner(cfg, fetchImpl = fetch) {
  const rpc = async (fn, cuerpo) => {
    const pide = () => fetchImpl(`${cfg.tanner.url}/rest/v1/rpc/${fn}`, { method: 'POST',
      headers: { apikey: cfg.tanner.clave_publica, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    // Una conexión reusada que el servidor ya cerró falla al primer intento:
    // se reintenta una vez antes de darlo por caído.
    const r = await pide().catch(() => new Promise(ok => setTimeout(ok, 500)).then(pide));
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`Tanner LIVE respondió ${r.status}`);
    return j;
  };
  return {
    latido: () => rpc('v2_live_agente_latido', { codigo: cfg.tanner.codigo, camaras: camarasParaTanner(cfg), version: VERSION }),
    reporta: (id, estado, canales = null, error = null) => rpc('v2_live_agente_reporta', { codigo: cfg.tanner.codigo, youtube_id: id, estado, canales, error })
  };
}

// ------------------------------------------------------------- programa ----

export function creaAgente(cfg, { tanner, yt, avisa = console.log }) {
  const sesiones = new Map(); // id -> { termina, camaras: [{ n, nombre, video, vivo }], cancelada }
  const porBorrar = [];       // directos que falta borrar de YouTube (reintento)
  let ultimoContacto = Date.now();
  const t = x => tapa(x, { ...cfg, extras: yt.secretos() });

  async function iniciar(trabajo) {
    const s = { termina: trabajo.termina, camaras: [], cancelada: false };
    sesiones.set(trabajo.id, s);
    avisa(`[${hora()}] Tanner LIVE pidió transmitir${trabajo.titulo ? ` "${trabajo.titulo}"` : ''}: ${trabajo.camaras.map(c => c.nombre).join(', ')}`);
    try {
      for (const pedida of trabajo.camaras) {
        const cam = cfg.camaras.find(c => c.n === pedida.n);
        if (!cam) throw new Error(`La laptop no tiene la cámara ${pedida.n} en config.json.`);
        const stream = await yt.asegurarStream(cam);
        const video = await yt.crearDirecto({ titulo: tituloDirecto(trabajo.titulo, cam), paraNinos: cfg.youtube.hecho_para_ninos });
        s.camaras.push({ n: cam.n, nombre: cam.nombre, video, vivo: null });
        await yt.enlazar(video, stream.id);
        if (s.cancelada) break;
        s.camaras.at(-1).vivo = arrancaCamara(cfg, cam, stream.destino, x => avisa(t(x)));
      }
      if (s.cancelada) return;
      const r = await tanner.reporta(trabajo.id, 'al_aire', s.camaras.map(c => ({ nombre: c.nombre, video: c.video })));
      if (!r?.ok) { avisa(`[${hora()}] Tanner LIVE ya no quiere esta transmisión (${r?.motivo || 'sin motivo'}).`); return detener(trabajo.id); }
      avisa(`[${hora()}] Al aire en YouTube: ${s.camaras.length} cámara(s). El enlace de Tanner LIVE ya se ve.`);
    } catch (e) {
      const msg = t(e.message || String(e)).slice(0, 200);
      avisa(`[${hora()}] No se pudo prender: ${msg}`);
      try { await tanner.reporta(trabajo.id, 'error', null, msg); } catch (_) {}
      await detener(trabajo.id);
    }
  }

  async function detener(id) {
    const s = sesiones.get(id);
    if (!s) return;
    s.cancelada = true;
    sesiones.delete(id);
    for (const c of s.camaras) c.vivo?.para();
    for (const c of s.camaras) {
      try { await yt.terminar(c.video); } catch (_) {}
      if (cfg.youtube.borrar_al_terminar) porBorrar.push({ video: c.video, intentos: 0, desde: Date.now() });
    }
    if (s.camaras.length) avisa(`[${hora()}] Transmisión apagada${cfg.youtube.borrar_al_terminar ? '; los directos se borran de YouTube' : ''}.`);
  }

  // YouTube a veces tarda en cerrar un directo: se reintenta el borrado.
  async function borraPendientes() {
    for (const p of [...porBorrar]) {
      if (Date.now() - p.desde < 60000 && p.intentos === 0) continue; // dale un minuto a YouTube
      try { await yt.borrar(p.video); porBorrar.splice(porBorrar.indexOf(p), 1); }
      catch (_) { if (++p.intentos >= 10) porBorrar.splice(porBorrar.indexOf(p), 1); }
    }
  }

  async function ciclo() {
    let r;
    try { r = await tanner.latido(); }
    catch (e) {
      avisa(`[${hora()}] Sin respuesta de Tanner LIVE (${t(e.message || e)}); reintento.`);
      if (Date.now() - ultimoContacto > SIN_CONTACTO_MS && sesiones.size) {
        avisa(`[${hora()}] Sin contacto con Tanner LIVE por más de 3 minutos: apago todo por seguridad.`);
        for (const id of [...sesiones.keys()]) await detener(id);
      }
      return;
    }
    if (!r?.ok) {
      if (r?.motivo === 'codigo_invalido') avisa(`[${hora()}] El código de esta laptop no sirve (¿la desconectaron?). Conéctala otra vez en Tanner LIVE › Ajustes.`);
      for (const id of [...sesiones.keys()]) await detener(id);
      return 'fuera';
    }
    ultimoContacto = Date.now();
    const plan = planifica(sesiones, r.transmitir || []);
    for (const id of plan.detener) await detener(id);
    for (const trabajo of plan.iniciar) iniciar(trabajo); // en paralelo: el latido sigue
    await borraPendientes();
  }

  return { ciclo, detener, sesiones, porBorrar, apagaTodo: async () => { for (const id of [...sesiones.keys()]) await detener(id); } };
}

async function main() {
  let cfg;
  try { cfg = cargaConfig({ modo: 'agente' }); revisaFfmpeg(cfg); }
  catch (e) { console.error(`\n${e.message}\n`); process.exitCode = 1; return; }
  const yt = creaYoutube({ client_id: cfg.youtube.client_id, client_secret: cfg.youtube.client_secret, ...rutasYoutube(AQUI_YT) });
  try { await yt.token(); }
  catch (e) { console.error(`\n${e.message}\n`); process.exitCode = 1; return; }
  const agente = creaAgente(cfg, { tanner: creaTanner(cfg), yt });
  console.log(`Tanner LIVE · laptop del parque lista (${cfg.camaras.length} cámaras). Déjala prendida.`);
  console.log('Se transmite desde Tanner LIVE › Transmitir › YouTube. Para salir: cierra esta ventana.\n');
  let corriendo = true;
  const vuelta = async () => {
    if (!corriendo) return;
    const r = await agente.ciclo().catch(e => console.log(`[${hora()}] ${tapa(e.message, cfg)}`));
    setTimeout(vuelta, r === 'fuera' ? 60000 : LATIDO_MS);
  };
  vuelta();
  const sale = async () => { if (!corriendo) return; corriendo = false; console.log('\nApagando…'); await agente.apagaTodo(); process.exit(0); };
  process.on('SIGINT', sale);
  process.on('SIGTERM', sale);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
