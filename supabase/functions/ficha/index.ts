import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

// La imagen de la ficha del registro (h165, 24/12/2026): GET ?c=<código>.
// La pide WhatsApp para la vista previa. El código es al azar y la base decide
// si sigue vigente (14 días, con permiso de imagen, sin archivar).
// Sin verificación de JWT: quien arma la vista previa no tiene cuenta.
Deno.serve(async (req: Request) => {
  const no = (status: number) => new Response("No disponible", { status, headers: { "Cache-Control": "no-store" } });
  if (req.method !== "GET" && req.method !== "HEAD") return no(405);
  const codigo = new URL(req.url).searchParams.get("c") || "";
  if (!/^[0-9a-f]{64}$/.test(codigo)) return no(404);
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: ficha, error } = await admin.rpc("v2_ficha_por_codigo", { codigo });
    if (error) throw error;
    if (!ficha?.ruta) return no(404);
    const { data: imagen } = await admin.storage.from("tanneros-prospect-photos").download(ficha.ruta);
    if (!imagen) return no(404);
    return new Response(req.method === "HEAD" ? null : imagen, { headers: {
      "Content-Type": "image/jpeg", "Content-Length": String(imagen.size), "Cache-Control": "private, max-age=300", "X-Robots-Tag": "noindex, noimageindex", "X-Content-Type-Options": "nosniff" } });
  } catch (_e) {
    return no(500);
  }
});
