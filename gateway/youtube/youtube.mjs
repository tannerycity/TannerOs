// Tanner LIVE · YouTube con la cuenta del club (10/12/2026).
//
// Lo usa la laptop del parque en modo "un botón" (agente.mjs): crea los
// directos no listados, los enlaza a una transmisión por cámara y los termina.
// Autorización OAuth de Google (autoriza.mjs, una sola vez): nadie escribe la
// contraseña de Google en la laptop ni en Tanner LIVE; se guarda sólo un
// "refresh token" en youtube-token.json (fuera del repo, .gitignore).
//
// Cuota de la API de YouTube (10 000 unidades al día por proyecto): cada
// cámara cuesta ~150 al empezar (crear + enlazar + revisar) y ~100 al terminar.
// Alcanza para ~15 transmisiones de 4 cámaras al día.
import fs from 'node:fs';
import path from 'node:path';

export const API = process.env.TANNER_YT_API || 'https://www.googleapis.com/youtube/v3';
export const TOKEN_URL = process.env.TANNER_YT_TOKEN || 'https://oauth2.googleapis.com/token';
export const AUTH_URL = process.env.TANNER_YT_AUTH || 'https://accounts.google.com/o/oauth2/v2/auth';
export const ALCANCE = 'https://www.googleapis.com/auth/youtube';

// Error de YouTube -> lo que entiende Presidencia. Nunca el JSON crudo.
export function mensajeYoutube(status, cuerpo) {
  const razon = cuerpo?.error?.errors?.[0]?.reason || cuerpo?.error?.status || cuerpo?.error || '';
  const r = String(razon);
  if (/liveStreamingNotEnabled|livePermissionBlocked/i.test(r)) return 'El canal de YouTube todavía no tiene activados los directos (YouTube Studio › Emitir en directo; la primera vez tarda hasta 24 h).';
  if (/invalid_grant|unauthorized_client|invalid_client/i.test(r) || status === 401) return 'Hay que volver a conectar YouTube en la laptop (doble clic en "Conectar YouTube").';
  if (/quotaExceeded|dailyLimitExceeded|rateLimitExceeded/i.test(r)) return 'Se acabó la cuota diaria de YouTube. Vuelve a intentar mañana o pide más cuota en Google Cloud.';
  if (/insufficientPermissions|forbidden/i.test(r) || status === 403) return 'La cuenta de Google conectada no puede transmitir en ese canal. Conecta la cuenta dueña del canal.';
  if (/userRequestsExceedRateLimit|backendError/i.test(r) || status >= 500) return 'YouTube no respondió. Vuelve a intentar en un minuto.';
  return `YouTube rechazó la petición (${status}${r ? ` · ${r}` : ''}).`;
}

export class ErrorYoutube extends Error {
  constructor(status, cuerpo) { super(mensajeYoutube(status, cuerpo)); this.status = status; this.razon = cuerpo?.error?.errors?.[0]?.reason || cuerpo?.error || ''; }
}

export function creaYoutube({ client_id, client_secret, rutaToken, rutaEstado, fetchImpl = fetch }) {
  let acceso = null, vence = 0;
  const leeJson = r => { try { return JSON.parse(fs.readFileSync(r, 'utf8')); } catch (_) { return null; } };
  const guardaJson = (r, d) => { fs.writeFileSync(r, JSON.stringify(d, null, 2), { mode: 0o600 }); };

  async function token() {
    if (acceso && Date.now() < vence - 60000) return acceso;
    const t = leeJson(rutaToken);
    if (!t?.refresh_token) throw new ErrorYoutube(401, { error: 'invalid_grant' });
    const r = await fetchImpl(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id, client_secret, refresh_token: t.refresh_token, grant_type: 'refresh_token' }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new ErrorYoutube(r.status === 400 ? 401 : r.status, j);
    acceso = j.access_token; vence = Date.now() + Number(j.expires_in || 3600) * 1000;
    return acceso;
  }

  async function pide(metodo, ruta, { query = {}, cuerpo } = {}) {
    const u = new URL(API + ruta);
    for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
    const r = await fetchImpl(u, { method: metodo, headers: { Authorization: `Bearer ${await token()}`, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    if (r.status === 204) return null;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new ErrorYoutube(r.status, j);
    return j;
  }

  // Una transmisión (stream) reutilizable por cámara: su clave no cambia, así
  // que se crea una vez y se guarda en youtube-estado.json.
  async function asegurarStream(cam) {
    const estado = leeJson(rutaEstado) || { streams: {} };
    const guardado = estado.streams?.[cam.n];
    if (guardado?.id) {
      const l = await pide('GET', '/liveStreams', { query: { part: 'id', id: guardado.id } });
      if (l?.items?.length) return guardado;
    }
    const s = await pide('POST', '/liveStreams', { query: { part: 'snippet,cdn,contentDetails' }, cuerpo: {
      snippet: { title: `Tanner LIVE · ${cam.nombre}` },
      cdn: { ingestionType: 'rtmp', resolution: 'variable', frameRate: 'variable' },
      contentDetails: { isReusable: true } } });
    const info = s.cdn?.ingestionInfo || {};
    const base = (info.rtmpsIngestionAddress || info.ingestionAddress || '').replace(/\/+$/, '');
    if (!s.id || !base || !info.streamName) throw new Error('YouTube no regresó los datos de la transmisión.');
    const nuevo = { id: s.id, destino: `${base}/${info.streamName}`, clave: info.streamName };
    estado.streams = { ...(estado.streams || {}), [cam.n]: nuevo };
    guardaJson(rutaEstado, estado);
    return nuevo;
  }

  // Un directo no listado que empieza solo al llegar video y termina solo al
  // dejar de llegar. Sin DVR (no se puede regresar).
  async function crearDirecto({ titulo, paraNinos }) {
    const b = await pide('POST', '/liveBroadcasts', { query: { part: 'id,snippet,status,contentDetails' }, cuerpo: {
      snippet: { title: String(titulo).slice(0, 100), scheduledStartTime: new Date().toISOString() },
      status: { privacyStatus: 'unlisted', selfDeclaredMadeForKids: !!paraNinos },
      contentDetails: { enableAutoStart: true, enableAutoStop: true, enableDvr: false, latencyPreference: 'low' } } });
    if (!/^[A-Za-z0-9_-]{11}$/.test(b?.id || '')) throw new Error('YouTube no regresó el id del directo.');
    return b.id;
  }

  const enlazar = (id, streamId) => pide('POST', '/liveBroadcasts/bind', { query: { part: 'id', id, streamId } });

  // Termina el directo. Si nunca llegó a estar en vivo, o ya terminó, se
  // ignora: con enableAutoStop YouTube lo cierra solo al dejar de llegar video.
  async function terminar(id) {
    try { await pide('POST', '/liveBroadcasts/transition', { query: { part: 'id', id, broadcastStatus: 'complete' } }); }
    catch (e) { if (e.status !== 403 && e.status !== 400 && e.status !== 404) throw e; }
  }
  // Borra el directo (y su grabación) de YouTube.
  async function borrar(id) {
    try { await pide('DELETE', '/liveBroadcasts', { query: { id } }); }
    catch (e) { if (e.status !== 404) throw e; }
  }

  return { token, asegurarStream, crearDirecto, enlazar, terminar, borrar, secretos: () => {
    const e = leeJson(rutaEstado); const t = leeJson(rutaToken);
    return [...Object.values(e?.streams || {}).map(s => s.clave), t?.refresh_token, acceso].filter(Boolean);
  } };
}

export const rutasYoutube = aqui => ({ rutaToken: path.join(aqui, 'youtube-token.json'), rutaEstado: path.join(aqui, 'youtube-estado.json') });
