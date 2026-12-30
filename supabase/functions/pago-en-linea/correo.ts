const SITIO = (Deno.env.get("SITIO_URL") || "https://app.tannerycity.com").replace(/\/+$/, ""); // Mi Club FC: su dominio (docs/mi-club-fc/LANZAMIENTO.md)
// El correo "Pago recibido" de Tannery City (h117).
//
// Mercado Pago ya manda su comprobante genérico. Éste es el del club: escudo,
// colores de la casa, el recibo con folio y qué se pagó, y a dónde escribir.
// Se arma con tablas y estilos en línea porque así lo leen Gmail, Outlook y el
// correo del iPhone. Sin scripts, sin fuentes externas; la única imagen es el
// escudo (si el correo la bloquea, el texto se entiende igual).

export type Recibo = {
  folio?: string | null; fecha?: string | null; tanner?: string | null; pedido?: string | null;
  conceptos?: { label: string; amount: number }[]; total?: number; operacion?: string | null;
  club?: string | null; whatsapp?: string | null;
};

const APP = SITIO;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const pesos = (n: unknown) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n || 0));
const fechaLarga = (f?: string | null) => f ? new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${f}T12:00:00Z`)) : "";

export function asunto(r: Recibo) {
  return `Pago recibido${r.tanner ? ` · ${r.tanner}` : ""} · ${pesos(r.total)}${r.folio ? ` · Recibo ${r.folio}` : ""}`;
}

export function texto(r: Recibo, tutor?: string | null) {
  const club = r.club || "Tannery City FC";
  return [
    `${tutor ? `Hola ${tutor}, r` : "R"}ecibimos tu pago con tarjeta y ya quedó registrado${r.tanner ? ` en la cuenta de ${r.tanner}` : ""}.`,
    "No necesitas mandar comprobante.", "",
    `Recibo ${r.folio || ""}${r.fecha ? ` · ${fechaLarga(r.fecha)}` : ""}`.trim(),
    ...(r.conceptos || []).map((c) => `• ${c.label}: ${pesos(c.amount)}`),
    `Total: ${pesos(r.total)} con tarjeta (Mercado Pago${r.operacion ? `, operación ${r.operacion}` : ""})`, "",
    `Tu cuenta: ${APP}/familias/`,
    r.whatsapp ? `¿Dudas? WhatsApp del club: https://wa.me/${r.whatsapp}` : "",
    "", `${club} · #WeAreTanners`,
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
}

export function html(r: Recibo, tutor?: string | null) {
  const club = esc(r.club || "Tannery City FC");
  const filas = (r.conceptos || []).map((c) => `
          <tr>
            <td style="padding:12px 0;border-bottom:1px solid #ece6d6;font:400 15px/1.4 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0b2a33">${esc(c.label)}</td>
            <td align="right" style="padding:12px 0;border-bottom:1px solid #ece6d6;font:700 15px/1.4 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0b2a33;white-space:nowrap">${pesos(c.amount)}</td>
          </tr>`).join("");
  const wa = r.whatsapp ? `
      <tr><td align="center" style="padding:4px 32px 28px">
        <p style="margin:0;font:400 14px/1.5 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#5f7276">¿Dudas con tu pago? <a href="https://wa.me/${esc(r.whatsapp)}" style="color:#087d8e;font-weight:700;text-decoration:none">Escríbenos por WhatsApp</a></p>
      </td></tr>` : "";
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${esc(asunto(r))}</title></head>
<body style="margin:0;padding:0;background:#f6f2e8">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Ya quedó registrado${r.tanner ? ` en la cuenta de ${esc(r.tanner)}` : ""}. No necesitas mandar comprobante.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f2e8">
  <tr><td align="center" style="padding:28px 12px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e4dfd1">
      <tr><td align="center" style="background:#0e3038;background-image:linear-gradient(180deg,#0e3038 0%,#0b2a33 100%);padding:36px 24px 30px">
        <img src="${APP}/brand/crest-gold.png" width="72" height="72" alt="${club}" style="display:block;border:0;width:72px;height:72px;margin:0 auto 14px">
        <p style="margin:0 0 6px;font:700 12px/1 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#c6ac5c">${club}</p>
        <h1 style="margin:0 0 10px;font:800 28px/1.2 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#ffffff">¡Pago recibido!</h1>
        <p style="margin:0;font:800 40px/1.1 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2c977">${pesos(r.total)}</p>
        ${r.tanner ? `<p style="margin:10px 0 0;font:400 15px/1.4 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#cfdcdd">Cuenta de ${esc(r.tanner)}</p>` : ""}
      </td></tr>
      <tr><td style="height:4px;background:#c6ac5c;line-height:4px;font-size:0">&nbsp;</td></tr>
      <tr><td style="padding:28px 24px 8px">
        <p style="margin:0 0 6px;font:400 16px/1.55 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0b2a33">${tutor ? `Hola ${esc(tutor)},` : "Hola,"}</p>
        <p style="margin:0;font:400 16px/1.55 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0b2a33">Recibimos tu pago con tarjeta y <strong>ya quedó registrado</strong>${r.tanner ? ` en la cuenta de ${esc(r.tanner)}` : ""}. No necesitas mandar comprobante: este correo lo es.</p>
      </td></tr>
      <tr><td style="padding:20px 24px 8px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbf9f3;border:1px solid #ece6d6;border-radius:14px">
          <tr><td style="padding:16px 20px 4px">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td style="font:700 12px/1.4 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#5f7276;white-space:nowrap">Recibo ${esc(r.folio || "")}</td>
                <td align="right" style="font:400 13px/1.4 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#5f7276">${esc(fechaLarga(r.fecha))}</td>
              </tr>
            </table>
          </td></tr>
          <tr><td style="padding:0 20px">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${filas}
              <tr>
                <td style="padding:14px 0 4px;border-top:2px solid #0b2a33;font:600 14px/1.4 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#5f7276">Pagado con tarjeta</td>
                <td align="right" style="padding:14px 0 4px;border-top:2px solid #0b2a33;font:800 20px/1.3 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0b2a33;white-space:nowrap">${pesos(r.total)}</td>
              </tr>
            </table>
          </td></tr>
          <tr><td style="padding:4px 20px 16px;font:400 12px/1.5 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#5f7276">Mercado Pago${r.operacion ? ` · Operación ${esc(r.operacion)}` : ""}</td></tr>
        </table>
      </td></tr>
      <tr><td align="center" style="padding:24px 32px 20px">
        <a href="${APP}/familias/" style="display:inline-block;background:#087d8e;color:#ffffff;text-decoration:none;font:700 16px/1 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;padding:16px 28px;border-radius:12px">Ver mi cuenta</a>
      </td></tr>${wa}
      <tr><td align="center" style="background:#0e3038;padding:20px 24px">
        <p style="margin:0 0 4px;font:800 14px/1.3 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;letter-spacing:.06em;color:#e2c977">#WeAreTanners</p>
        <p style="margin:0;font:400 12px/1.5 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#9fb1b4">${club} · El club nunca te pide datos de tu tarjeta por WhatsApp ni por correo.</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}
