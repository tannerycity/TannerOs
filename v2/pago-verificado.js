// ¿De verdad se pagó? (h115)
//
// La vuelta de Mercado Pago trae ?estado=ok en la URL, y cualquiera puede
// escribir esa URL a mano y enseñar "¡Pago recibido!" en el celular. Por eso
// ninguna pantalla cree en la URL: pregunta a la función pago-en-linea, que
// lee la base y, si el pago sigue abierto, consulta a Mercado Pago en ese
// momento. El aviso puede tardar unos segundos: se pregunta hasta 3 veces (5 s en total).
//
//   'ok'        pagado y registrado
//   'revision'  Mercado Pago cobró, el club lo está revisando (monto raro, etc.)
//   'pendiente' todavía no se acredita (OXXO, banco) o no se pudo confirmar
//   'fallo'     rechazado o cancelado: no hubo cargo
//   'devuelto'  se devolvió

const ESPERAS = [0, 2000, 3000];

export async function verificaPago(invoke, { attemptId, clave } = {}) {
  if (!/^[0-9a-f-]{36}$/i.test(String(attemptId || ''))) return 'pendiente';
  let ultimo = 'pendiente';
  for (const ms of ESPERAS) {
    if (ms) await new Promise((r) => setTimeout(r, ms));
    try {
      const { data, error } = await invoke('pago-en-linea', { body: { action: 'estado', attemptId, ...(clave ? { clave } : {}) } });
      if (error || !data?.estado) continue;
      ultimo = data.estado;
      if (ultimo !== 'pendiente') return ultimo;
    } catch { /* red: se reintenta */ }
  }
  return ultimo;
}

// Los textos, iguales en el portal, la tienda y la liga.
export const TEXTO_PAGO = {
  ok: { h: '¡Pago recibido!', ok: true },
  revision: { h: 'Recibimos tu pago', p: 'El club lo está confirmando. No tienes que hacer nada más.', ok: true },
  pendiente: { h: 'Tu pago está en proceso', p: 'En cuanto Mercado Pago lo acredite, queda registrado solo. Si pagaste en OXXO, paga tu ficha antes de que venza.', ok: true },
  fallo: { h: 'El pago no se completó', p: 'No se hizo ningún cargo. Puedes intentar otra vez o pagar por transferencia.', ok: false },
  devuelto: { h: 'Este pago se devolvió', p: 'Mercado Pago regresó el dinero a tu tarjeta.', ok: false },
};
