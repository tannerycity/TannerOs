import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
const SITIO = (Deno.env.get("SITIO_URL") || "https://app.tannerycity.com").replace(/\/+$/, ""); // Mi Club FC: su dominio (docs/mi-club-fc/LANZAMIENTO.md)

// Credencial Tanner · verificación pública del QR (01/12/2026, h110).
//
// Presidencia: "credenciales digitales de todos los jugadores... enseñar con
// código QR". Quien escanea (árbitro, liga, otro club) abre
// app.tannerycity.com/credencial/#<código> y la página pregunta aquí.
//
//   POST { token }  ->  { estado, club, marca, nombre?, categoria?, dorsal?, folio?, foto?, verificado }
//
// - El código es aleatorio (h110) y se puede cancelar; aquí no se adivina nada.
// - Lo que se enseña lo decide la base (v2_credencial_publica, sólo service_role):
//   nunca datos médicos, teléfonos, pagos ni adeudos. De baja: "no vigente",
//   sin nombre.
// - La foto sólo con permiso de imagen; aquí se firma por 5 minutos y sólo de
//   los buckets de fotos de jugadores.
// Sin verificación de JWT: quien escanea no tiene cuenta.

const ORIGENES = [new RegExp("^" + SITIO.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&") + "$"), /^https:\/\/[a-z0-9-]+\.vercel\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const BUCKETS = new Set(["tanneros-private", "tanneros-prospect-photos"]);
const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

function cors(origin: string | null) {
  const ok = origin && ORIGENES.some((r) => r.test(origin));
  return {
    "Access-Control-Allow-Origin": ok ? origin! : SITIO,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
}

Deno.serve(async (req: Request) => {
  const headers = cors(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !service) return json({ error: "Server configuration unavailable" }, 500);
    const body = await req.json().catch(() => ({}));
    const token = String(body?.token || "");
    const verificado = new Date().toISOString();
    if (!TOKEN.test(token)) return json({ estado: "no_valida", verificado });

    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await admin.rpc("v2_credencial_publica", { token });
    if (error) throw error;
    const d = (data || {}) as Record<string, unknown>;
    const salida: Record<string, unknown> = { estado: d.estado || "no_valida", verificado };
    if (d.club) salida.club = d.club;
    if (d.marca) salida.marca = d.marca;
    if (d.estado === "activo") {
      salida.nombre = d.nombre; salida.categoria = d.categoria; salida.dorsal = d.dorsal; salida.folio = d.folio;
      const foto = d.foto as { bucket?: string; ruta?: string } | null;
      if (foto?.bucket && foto?.ruta && BUCKETS.has(foto.bucket)) {
        const { data: firmada } = await admin.storage.from(foto.bucket).createSignedUrl(foto.ruta, 300);
        if (firmada?.signedUrl) salida.foto = firmada.signedUrl;
      }
    }
    return json(salida);
  } catch (_error) {
    return json({ error: "No se pudo verificar la credencial" }, 500);
  }
});
