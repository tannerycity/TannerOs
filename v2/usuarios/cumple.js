// Cumpleaños del staff: qué hacer con lo que hay en el campo de fecha.
//
// Pedido (21/12/2026): "cuando pongo los cumpleaños de los profes, primero me
// dice que no es la fecha y luego ya deja". El navegador avisa "cambió" con
// cada tecla del año: 0001, 0019, 0199 y al final 1997. Antes se guardaba
// cada uno y la base rechazaba los tres primeros. Ahora solo se guarda una
// fecha completa y dentro del rango que acepta la base (1920-01-01 a hoy).
export const CUMPLE_MIN = '1920-01-01';

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

// hoy: 'AAAA-MM-DD' local. Regresa { estado, fecha?, mensaje? }:
//   vacio       → se borra el cumpleaños
//   escribiendo → el año aún no tiene 4 cifras reales: no se guarda ni se avisa
//   invalida    → no es una fecha del calendario
//   antigua     → antes de 1920
//   futura      → después de hoy
//   ok          → se guarda
export function revisaCumple(valor, hoy) {
  const v = String(valor ?? '').trim();
  if (!v) return { estado: 'vacio', fecha: null };
  const m = ISO.exec(v);
  if (!m) return { estado: 'invalida', mensaje: 'Esa no es una fecha. Escríbela como día, mes y año.' };
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a < 1000) return { estado: 'escribiendo' };
  const f = new Date(Date.UTC(a, mes - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d)
    return { estado: 'invalida', mensaje: 'Esa fecha no existe en el calendario.' };
  if (v < CUMPLE_MIN) return { estado: 'antigua', mensaje: 'El cumpleaños va de 1920 en adelante. Revisa el año.' };
  if (hoy && v > hoy) return { estado: 'futura', mensaje: 'Esa fecha todavía no llega. Revisa el año.' };
  return { estado: 'ok', fecha: v };
}

export function hoyLocal(ahora = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${ahora.getFullYear()}-${p(ahora.getMonth() + 1)}-${p(ahora.getDate())}`;
}
