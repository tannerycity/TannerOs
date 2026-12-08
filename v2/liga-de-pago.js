// La liga de pago dentro del WhatsApp de cobranza (h115).
//
// "Recordar" ya abría WhatsApp con el mensaje. Ahora, si el club cobra en
// línea, al mensaje se le agrega una liga /pagar/?t=... con la que el papá paga
// con tarjeta SIN cuenta y sin contraseña: abre, ve cuánto, "Pagar", listo.
//
// La liga se crea en el momento del toque (no al pintar la lista): cada toque
// es una liga nueva, de 30 días, que sólo paga la cuenta de ese Tanner. Si el
// club no cobra en línea o algo falla, se manda el mensaje de siempre.

export function textoConLiga(hrefWa, ruta, origen = location.origin) {
  const u = new URL(hrefWa);
  const texto = u.searchParams.get('text') || '';
  return `${u.origin}${u.pathname}?text=${encodeURIComponent(`${texto}\n\nPuedes pagar aquí con tarjeta, en un paso: ${origen}${ruta}`)}`;
}

let montado = false;
export function conLigaDePago(rpc) {
  if (montado) return;
  montado = true;
  document.addEventListener('click', async (e) => {
    const a = e.target.closest?.('a[data-liga-pago]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    // La ventana se abre YA (en el toque) para que el navegador no la bloquee.
    const ventana = window.open('', '_blank');
    let href = a.href;
    try {
      const r = await rpc('v2_payment_link_create', { player_id: a.dataset.ligaPago });
      if (r?.enabled && r.path) href = textoConLiga(href, r.path);
    } catch (err) { console.warn('liga de pago', err); }
    // Si el navegador no dio la ventana, se pide otra vez con la liga ya armada;
    // nunca se saca al usuario de la pantalla de cobranza.
    if (ventana) ventana.location.href = href; else window.open(href, '_blank', 'noopener');
  });
}
