import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { asunto, html, texto } from "./correo.ts";
const SITIO = (Deno.env.get("SITIO_URL") || "https://app.tannerycity.com").replace(/\/+$/, ""); // Mi Club FC: su dominio (docs/mi-club-fc/LANZAMIENTO.md)

// Pago en línea con Mercado Pago: tienda (h50, 28/10/2026) y todo lo que debe
// una familia desde su portal (h112, 01/12/2026: "mensualidades, inscripción,
// arbitrajes, uniformes, todo"; la comisión la absorbe el club).
//
// Checkout Pro vía Orders API (07/12/2026): Mercado Pago descontinúa
// Preferences. Se crea una order (POST /v1/orders, type "online", processing_mode
// "manual") y la familia va a su checkout_url. El aviso llega por el Webhook del
// panel (evento "Order (Mercado Pago)", type "order", data.id ORD...) y la order
// se CONSULTA con GET /v1/orders/{id}. Docs: developers/es/docs/checkout-pro-orders.
//
// Cuatro puertas:
//
//   POST {action:"crear", orderId, folio, email?, origen}
//     La tienda, al terminar el pedido. Abre el intento en la base
//     (v2_online_payment_start valida pedido + folio y lo que falta), crea la
//     order en Mercado Pago y regresa la liga para pagar.
//
//   POST {action:"portal", playerId, folio?, chargeIds?, email?, origen}   (con la sesión de la familia)
//     El portal de familias. Sin folio paga el saldo de cargos del Tanner
//     (mensualidad, inscripción, arbitrajes, recargos...); con folio, lo que
//     falta de ese pedido. v2_online_payment_portal_start corre con la sesión de
//     la familia: el candado de que el Tanner sea suyo vive en la base.
//
//   POST {action:"liga", token, chargeIds?, email?, origen}   (h115, sin cuenta)
//     La liga de pago que Cobranza manda por WhatsApp (/pagar/?t=...). El token
//     es la llave: sólo paga la cuenta de ESE Tanner.
//
//   POST {action:"estado", attemptId, clave?}   (h115)
//     La pantalla de regreso NO cree en ?estado=ok: pregunta aquí. Con la
//     sesión de la familia (portal) o con la clave que ya tiene quien pagó (el
//     folio de su pedido o el token de su liga). Si sigue abierto, se consulta
//     a Mercado Pago en ese momento (como máximo cada 15 s por intento).
//
//   POST {action:"revisar", organizationId, attemptId?}   (Caja, con la sesión del staff)
//     "Revisar con Mercado Pago" (h114): consulta las orders abiertas (o una) y
//     registra las que sí se pagaron aunque el aviso no haya llegado.
//
//   POST ?aviso=mp   (URL del Webhook en el panel de la aplicación)
//     Mercado Pago avisa que una order cambió. Se revisa la firma y, sobre todo,
//     se CONSULTA el pago en la API de Mercado Pago: el cuerpo del aviso nunca
//     se cree. Con eso, v2_online_payment_notice registra el pago del pedido
//     (o lo marca rechazado, pendiente, reembolsado). Repetir el aviso no
//     duplica.
//
// Secretos (Supabase → Edge Functions → Secrets):
//   MP_ACCESS_TOKEN     Access Token de la aplicación (prueba o producción; en
//                       Checkout Pro los dos empiezan con APP_USR-).
//   MP_WEBHOOK_SECRET   "Firma secreta" de Webhooks de la aplicación.
//   RESEND_API_KEY      (h117, opcional) Llave de Resend para el correo "Pago
//                       recibido" del club. Sin ella sólo llega el de Mercado Pago.
//   CORREO_REMITENTE    (opcional) Default "Tannery City FC <pagos@tannerycity.com>";
//                       el dominio debe estar verificado en Resend.
//   CORREO_RESPUESTA    (opcional) A dónde llegan las respuestas al correo.
// Sin MP_ACCESS_TOKEN la función contesta "no configurado" y la tienda sigue
// con transferencia. Sin MP_WEBHOOK_SECRET los avisos se rechazan (h115): lo
// que no llegue lo levanta "Revisar con Mercado Pago" en Caja.
//
// Blindaje h115: sólo los orígenes del club (la vuelta de Mercado Pago no puede
// mandar a nadie a un sitio ajeno), un intento igual abierto se reutiliza (no
// hay doble cobro por doble clic), y los logs no llevan datos de quien paga.

// Sólo el dominio del club y SUS vistas previas de Vercel (las del equipo
// tannery-city): cualquier *.vercel.app sería una redirección abierta.
const ORIGENES = [new RegExp("^" + SITIO.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&") + "$"), /^https:\/\/tanneros-[a-z0-9-]+-tannery-city\.vercel\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const TOKEN_LIGA = /^[A-Za-z0-9_-]{20,40}$/;
const MP = "https://api.mercadopago.com";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CORREO = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
// Las cuentas de familia entran con teléfono: su correo de sesión es inventado.
const correoReal = (c: unknown) => {
  const v = String(c || "").trim().toLowerCase();
  return CORREO.test(v) && v.length <= 128 && !/@(example\.com|[a-z0-9.-]*\.invalid)$/.test(v) ? v : "";
};
// Orders API: la familia corrige el correo y lo vuelve a pedir.
class FaltaCorreo extends Error {}

function cors(origin: string | null) {
  const ok = origin && ORIGENES.some((r) => r.test(origin));
  return {
    "Access-Control-Allow-Origin": ok ? origin! : SITIO,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
    "Vary": "Origin",
  };
}
function reason(error: unknown, fallback = "No se pudo iniciar el pago") {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) return String((error as { message: unknown }).message);
  return fallback;
}
const admin = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

async function hmacHex(secret: string, texto: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(texto));
  return [...new Uint8Array(firma)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// x-signature: "ts=1704908010,v1=618c8534..." sobre "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
async function firmaValida(req: Request, dataId: string, secret: string) {
  const partes = Object.fromEntries((req.headers.get("x-signature") || "").split(",").map((p) => p.trim().split("=", 2)));
  const ts = partes.ts, v1 = partes.v1, rid = req.headers.get("x-request-id") || "";
  if (!ts || !v1) return false;
  // Lo que no venga en el aviso se quita del manifiesto (docs de Mercado Pago).
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const manifiesto = [id && `id:${id}`, rid && `request-id:${rid}`, `ts:${ts}`].filter(Boolean).join(";") + ";";
  const esperado = await hmacHex(secret, manifiesto);
  if (esperado.length !== v1.length) return false;
  let dif = 0;
  for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ v1.charCodeAt(i);
  return dif === 0;
}

const origenDe = (body: Record<string, unknown>) =>
  ORIGENES.some((r) => r.test(String(body.origen || ""))) ? String(body.origen) : SITIO;
const comoUsuario = (auth: string) => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
  global: { headers: { Authorization: auth } }, auth: { persistSession: false },
});

async function crear(body: Record<string, unknown>, token: string) {
  const orderId = String(body.orderId || ""), folio = String(body.folio || "").trim();
  const origen = origenDe(body);
  if (!UUID.test(orderId) || !folio) throw new Error("Pedido no encontrado");
  const { data: intento, error } = await admin().rpc("v2_online_payment_start", { order_id: orderId, folio });
  if (error) throw new Error(error.message);
  const gemelo = await reutiliza(intento.id);
  if (gemelo) return gemelo;
  const vuelta = (estado: string) => `${origen}/tienda/?pago=${encodeURIComponent(folio)}&i=${intento.id}&estado=${estado}`;
  // Igual que el portal: si el pedido no trae un correo real, la tienda lo pide.
  const pedido = body.email == null ? "" : correoReal(body.email);
  const email = pedido || correoReal(intento.customerEmail);
  if (!email) {
    await cancelaSinCorreo(intento.id);
    throw new FaltaCorreo(body.email != null ? "Revisa tu correo: no parece válido." : "Mercado Pago pide un correo para mandarte tu comprobante.");
  }
  return crearOrder(intento, vuelta, token, email);
}

// Un intento abierto sin correo no se queda colgado: se cancela.
const cancelaSinCorreo = (id: string) => admin().rpc("v2_online_payment_notice", { attempt_id: id, provider_payment_id: `sin-correo-${id}`,
  status: "cancelled", amount: 0, method: "", detail: "Falta el correo de quien paga" });

// El portal de familias: la base decide con la sesión de quien llama.
async function portal(req: Request, body: Record<string, unknown>, token: string) {
  const auth = req.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/.test(auth)) throw new Error("Vuelve a entrar a tu cuenta");
  const playerId = String(body.playerId || ""), folio = String(body.folio || "").trim() || null;
  if (!UUID.test(playerId)) throw new Error("Tanner no encontrado");
  // Mercado Pago pide el correo de quien paga. Si el tutor no tiene uno real, se
  // le pide antes de abrir el intento (sin dejar intentos huérfanos).
  const pedido = body.email == null ? "" : correoReal(body.email);
  if (body.email != null && !pedido) throw new FaltaCorreo("Revisa tu correo: no parece válido.");
  // Qué conceptos (h113): sin chargeIds paga todo lo que debe.
  const chargeIds = idsDeConceptos(body);
  const { data: intento, error } = await comoUsuario(auth).rpc("v2_online_payment_portal_start",
    { player_id: playerId, folio, charge_ids: chargeIds.length && !folio ? chargeIds : null });
  if (error) throw new Error(error.message === "Not authorized" ? "Vuelve a entrar a tu cuenta" : error.message);
  const gemelo = await reutiliza(intento.id);
  if (gemelo) return gemelo;
  const email = pedido || correoReal(intento.customerEmail);
  if (!email) {
    await cancelaSinCorreo(intento.id);
    throw new FaltaCorreo("Mercado Pago pide un correo para mandarte tu comprobante.");
  }
  const origen = origenDe(body);
  const vuelta = (estado: string) => `${origen}/familias/?pago=${encodeURIComponent(intento.kind)}&i=${intento.id}&estado=${estado}`;
  return crearOrder(intento, vuelta, token, email);
}

// Doble clic, dos pestañas, "regresar" del navegador: si ya hay un intento
// igual abierto con su liga de Mercado Pago, se usa ésa (h115).
async function reutiliza(id: string) {
  const { data } = await admin().rpc("v2_online_payment_twin", { attempt_id: id });
  return data?.url ? { url: data.url, amount: data.amount, attemptId: data.id, reutilizado: true } : null;
}

const idsDeConceptos = (body: Record<string, unknown>) => {
  const ids = Array.isArray(body.chargeIds) ? [...new Set(body.chargeIds.map(String))] : [];
  if (ids.length > 40 || ids.some((x) => !UUID.test(x))) throw new Error("Conceptos no válidos");
  return ids;
};

// La liga de pago sin cuenta (h115): el token decide de qué Tanner es.
async function liga(body: Record<string, unknown>, token: string) {
  const t = String(body.token || "").trim();
  if (!TOKEN_LIGA.test(t)) throw new Error("Esta liga no es válida. Pide una nueva al club.");
  const pedido = body.email == null ? "" : correoReal(body.email);
  if (body.email != null && !pedido) throw new FaltaCorreo("Revisa tu correo: no parece válido.");
  const chargeIds = idsDeConceptos(body);
  const { data: intento, error } = await admin().rpc("v2_payment_link_start", { token: t, charge_ids: chargeIds.length ? chargeIds : null });
  if (error) throw new Error(error.message);
  const gemelo = await reutiliza(intento.id);
  if (gemelo) return gemelo;
  const email = pedido || correoReal(intento.customerEmail);
  if (!email) {
    await cancelaSinCorreo(intento.id);
    throw new FaltaCorreo("Mercado Pago pide un correo para mandarte tu comprobante.");
  }
  const origen = origenDe(body);
  const vuelta = (estado: string) => `${origen}/pagar/?t=${encodeURIComponent(t)}&i=${intento.id}&estado=${estado}`;
  return crearOrder(intento, vuelta, token, email);
}

// ¿De verdad se pagó? (h115) La pantalla de regreso pregunta aquí.
async function estado(req: Request, body: Record<string, unknown>, token: string) {
  const id = String(body.attemptId || ""), clave = String(body.clave || "").trim().slice(0, 80);
  if (!UUID.test(id)) throw new Error("Pago no encontrado");
  const auth = req.headers.get("Authorization") || "";
  const lee = async (marca: boolean) => {
    const { data, error } = clave
      ? await admin().rpc("v2_online_payment_status_by_key", { attempt_id: id, clave })
      : await comoUsuario(auth).rpc("v2_portal_online_payment_status", { attempt_id: id, check_provider: marca });
    if (error || !data) throw new Error("Pago no encontrado");
    return data;
  };
  let v = await lee(true);
  if (v.consultar && v.orden) {
    try { await procesaOrder(String(v.orden), token); v = await lee(false); } catch (_) { /* se queda como estaba */ }
  }
  const e = String(v.estado || "");
  // h121: si el aviso llegó antes de poder mandar el correo, la pantalla de
  // "Pago recibido" lo reintenta (una sola vez por intento, lo cuida la base).
  if (e === "aprobado") await mandaRecibo(id, "").catch(() => {});
  return { estado: e === "aprobado" ? "ok" : e === "revision" ? "revision" : ["creado", "pendiente"].includes(e) ? "pendiente"
    : e === "reembolsado" || e === "reembolso_parcial" ? "devuelto" : "fallo", amount: v.amount,
    // h116: con el pago aplicado, el recibo (qué se pagó, folio, WhatsApp del club).
    recibo: e === "aprobado" ? v.recibo || null : null };
}

const dinero = (n: unknown) => Number(n || 0).toFixed(2);

// Lo que la familia ve en Mercado Pago: un renglón por concepto ("Mensualidad
// dic", "Inscripción"...). Si por lo que sea no cuadran con el total, uno solo.
function renglones(intento: any, titulo: string) {
  const lineas = Array.isArray(intento.lines) ? intento.lines : [];
  const items = lineas.map((l: any) => ({ title: String(l.label || "Cargo").slice(0, 120), unit_price: dinero(l.amount), quantity: 1 }));
  const suma = items.reduce((t: number, i: any) => t + Math.round(Number(i.unit_price) * 100), 0);
  return items.length && items.length <= 40 && suma === Math.round(Number(intento.amount) * 100)
    ? items : [{ title: titulo, unit_price: dinero(intento.amount), quantity: 1 }];
}

// Checkout Pro vía Orders API. La X-Idempotency-Key es el id del intento: un
// reintento no crea otra order.
async function crearOrder(intento: any, vuelta: (estado: string) => string, token: string, email: string) {
  if (!email) throw new FaltaCorreo("Mercado Pago pide un correo para mandarte tu comprobante.");
  const nombre = String(intento.customerName || "").trim().split(/\s+/);
  const titulo = `${intento.title} · ${intento.club || "Club"}`.slice(0, 120);
  const order = {
    type: "online",
    processing_mode: "manual",
    total_amount: dinero(intento.amount),
    external_reference: intento.id,
    description: titulo,
    payer: { email, first_name: nombre[0] || undefined, last_name: nombre.slice(1).join(" ") || undefined },
    items: renglones(intento, titulo),
    config: {
      statement_descriptor: "TANNERY CITY",
      online: { success_url: vuelta("ok"), pending_url: vuelta("pendiente"), failure_url: vuelta("fallo"), auto_return: "approved" },
    },
  };
  const r = await fetch(`${MP}/v1/orders`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-Idempotency-Key": intento.id },
    body: JSON.stringify(order),
  });
  const o = await r.json().catch(() => ({}));
  if (!r.ok || !o?.checkout_url || !o?.id) {
    // Sin el cuerpo: trae el correo y el nombre de quien paga.
    console.error("Mercado Pago order", r.status, (o?.errors || []).map((e: any) => e?.code).join(",") || o?.error || "");
    throw new Error("Mercado Pago no respondió. Intenta otra vez o paga por transferencia.");
  }
  // preference_id guarda el id de la order (ORD...): es lo que se consulta después.
  await admin().rpc("v2_online_payment_preference", { attempt_id: intento.id, preference_id: String(o.id), checkout_url: String(o.checkout_url) });
  // h121: Mercado Pago no regresa este correo al consultar la order; se guarda
  // aquí para mandar después el recibo del club.
  await admin().rpc("v2_online_payment_payer_email", { attempt_id: intento.id, email });
  return { url: o.checkout_url, amount: intento.amount, attemptId: intento.id };
}

// Estado de la order → el vocabulario que entiende la base (el de un pago de MP).
function estadoDeOrder(o: any) {
  const st = String(o?.status || ""), det = String(o?.status_detail || "");
  // Contracargo y disputa (h115): el banco de quien pagó le quitó / reclama el dinero.
  const pagos = (o?.transactions?.payments || []) as any[];
  const hay = (t: string) => det === t || st === t || pagos.some((p) => p?.status === t || p?.status_detail === t);
  if (hay("charged_back")) return "charged_back";
  if (hay("in_mediation") || hay("disputed")) return "in_mediation";
  if (st === "processed" && det === "partially_refunded") return "partially_refunded";
  if (st === "processed") return "approved";
  if (st === "refunded") return "refunded";
  if (st === "failed") return "rejected";
  if (st === "canceled" || st === "expired") return "cancelled";
  return "pending"; // created, processing, action_required
}

async function aviso(req: Request, token: string) {
  const url = new URL(req.url);
  const cuerpo = await req.json().catch(() => ({} as Record<string, unknown>));
  const tipo = String(url.searchParams.get("type") || url.searchParams.get("topic") || (cuerpo as any)?.type || "");
  const dataId = String(url.searchParams.get("data.id") || url.searchParams.get("id") || (cuerpo as any)?.data?.id || "");
  if (!["order", "orders_v2"].includes(tipo) || !/^[A-Za-z0-9]{6,64}$/.test(dataId)) return { ignorado: true };
  // Sin secreto no se acepta ningún aviso (h115). Aun con firma, el aviso sólo
  // dispara la consulta a Mercado Pago: su cuerpo nunca se cree.
  const secreto = Deno.env.get("MP_WEBHOOK_SECRET");
  if (!secreto || !(await firmaValida(req, url.searchParams.get("data.id") || "", secreto))) return { status: 401, error: "Firma inválida" };
  return await procesaOrder(dataId, token);
}

// La verdad: la order consultada en Mercado Pago con la llave del club. La usan
// el aviso y "Revisar con Mercado Pago" (h114).
async function procesaOrder(ordenId: string, token: string) {
  const r = await fetch(`${MP}/v1/orders/${encodeURIComponent(ordenId)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Mercado Pago ${r.status}`);
  const o = await r.json();
  if (!UUID.test(String(o.external_reference || ""))) return { ignorado: true };
  const pago = (o.transactions?.payments || [])[0] || {};
  const estado = estadoDeOrder(o);
  const { data, error } = await admin().rpc("v2_online_payment_notice", {
    attempt_id: o.external_reference, provider_payment_id: String(o.id), status: estado,
    amount: Number(estado === "approved" ? o.total_paid_amount || o.total_amount : o.total_amount || 0),
    method: String(pago.payment_method?.type || ""),
    detail: [pago.payment_method?.id, o.status_detail].filter(Boolean).join(" · ") || null,
  });
  if (error) throw new Error(error.message);
  // h117: con el pago aplicado, el correo del club. Nunca tumba el aviso.
  if (estado === "approved") await mandaRecibo(String(o.external_reference), String(o.payer?.email || "")).catch(() => {});
  return data;
}

// El correo "Pago recibido" de Tannery City (h117), una sola vez por intento.
// Sin RESEND_API_KEY no se manda nada (queda sólo el de Mercado Pago).
async function mandaRecibo(intento: string, correoMp: string) {
  const llave = Deno.env.get("RESEND_API_KEY");
  if (!llave) { console.warn("recibo por correo: falta RESEND_API_KEY"); return; }
  const { data: c, error: ec } = await admin().rpc("v2_online_payment_receipt_claim", { attempt_id: intento, payer_email: correoMp || null });
  if (ec) { console.warn("recibo por correo: claim", ec.message); return; }
  if (c?.sinCorreo) { console.warn("recibo por correo: sin correo de quien paga"); return; }
  if (!c?.para || !c?.recibo) return; // ya se mandó, o el pago no está aplicado
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json", "Idempotency-Key": `recibo-${intento}` },
    body: JSON.stringify({
      from: Deno.env.get("CORREO_REMITENTE") || "Tannery City FC <pagos@tannerycity.com>",
      to: [c.para], subject: asunto(c.recibo), html: html(c.recibo, c.tutor), text: texto(c.recibo, c.tutor),
      ...(Deno.env.get("CORREO_RESPUESTA") ? { reply_to: Deno.env.get("CORREO_RESPUESTA") } : {}),
    }),
  });
  await admin().rpc("v2_online_payment_receipt_result", { attempt_id: intento, sent_to: r.ok ? c.para : null });
  if (!r.ok) console.warn("recibo por correo: Resend", r.status); else console.log("recibo por correo: enviado");
}

// Caja (h114): "Revisar con Mercado Pago". Con la sesión de quien revisa, la base
// dice qué orders puede revisar (las abiertas, o una); cada una se consulta en
// Mercado Pago y se registra igual que si hubiera llegado el aviso.
async function revisar(req: Request, body: Record<string, unknown>, token: string) {
  const auth = req.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/.test(auth)) throw new Error("Vuelve a entrar a tu cuenta");
  const org = String(body.organizationId || ""), id = body.attemptId ? String(body.attemptId) : null;
  if (!UUID.test(org) || (id && !UUID.test(id))) throw new Error("Datos no válidos");
  const { data: lista, error } = await comoUsuario(auth).rpc("v2_online_payments_to_check", { organization_id: org, attempt_id: id });
  if (error) throw new Error(error.message === "Not authorized" ? "No tienes permiso para revisar pagos" : error.message);
  const resultados = [];
  for (const x of (lista || []).slice(0, 25)) {
    try {
      const r: any = await procesaOrder(String(x.orden), token);
      resultados.push({ id: x.id, estado: r?.estado || (r?.ignorado ? "ignorado" : "sin cambio"), registrado: !!r?.paymentId });
    } catch (e) {
      resultados.push({ id: x.id, error: reason(e) });
    }
  }
  return { revisados: resultados.length, registrados: resultados.filter((r: any) => r.registrado).length, resultados };
}

Deno.serve(async (req: Request) => {
  const headers = cors(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const token = Deno.env.get("MP_ACCESS_TOKEN");
  if (!token) return json({ error: "El pago en línea todavía no está configurado. Paga por transferencia." }, 503);
  const esAviso = new URL(req.url).searchParams.get("aviso") === "mp";
  try {
    if (esAviso) {
      const r = await aviso(req, token);
      if ((r as any)?.status === 401) return json({ error: (r as any).error }, 401);
      return json({ ok: true, ...r });
    }
    const body = await req.json().catch(() => ({}));
    if (body?.action === "crear") return json(await crear(body, token));
    if (body?.action === "portal") return json(await portal(req, body, token));
    if (body?.action === "revisar") return json(await revisar(req, body, token));
    if (body?.action === "liga") return json(await liga(body, token));
    if (body?.action === "estado") return json(await estado(req, body, token));
    return json({ error: "Acción no válida" }, 400);
  } catch (error) {
    if (error instanceof FaltaCorreo) return json({ error: error.message, falta: "correo" }, 400);
    // En un aviso, un 500 hace que Mercado Pago lo vuelva a mandar más tarde.
    return json({ error: reason(error) }, esAviso ? 500 : 400);
  }
});
