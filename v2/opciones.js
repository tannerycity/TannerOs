/* Listas del navegador → botones (29/12/2026). Presidencia: "este tipo de
   cosas hace que parezca sistema y no una aplicación. Haz los botones."

   El <select> sigue ahí (guarda el valor y avisa con "change"), pero lo que
   se ve y se toca son botones: todo a la vista y un toque. */
const ESTILO = `.tos-op-oculta{position:absolute!important;width:1px!important;height:1px!important;min-height:0!important;padding:0!important;margin:-1px!important;border:0!important;opacity:0;pointer-events:none}
.tos-ops{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
.tos-op{min-height:44px;padding:0 16px;border-radius:999px;border:1px solid oklab(from var(--tos-linea) calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);background:oklab(from var(--tos-tarjeta,#fff) max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:oklab(from var(--tos-noche) calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);font:inherit;font-size:15px;font-weight:700;cursor:pointer}
.tos-op.activa{background:var(--tos-boton);border-color:var(--tos-boton);color:#fff}
.tos-op:active{transform:scale(.97)}`;
export function opcionesComoBotones(raiz) {
  if (!document.getElementById('tosOpciones')) { const st = document.createElement('style'); st.id = 'tosOpciones'; st.textContent = ESTILO; document.head.append(st); }
  raiz?.querySelectorAll('select[data-botones]:not([data-listo])').forEach(sel => {
    sel.dataset.listo = '1'; sel.classList.add('tos-op-oculta'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
    const caja = document.createElement('div');
    caja.className = 'tos-ops'; caja.setAttribute('role', 'group'); caja.setAttribute('aria-label', sel.dataset.botones);
    // Vacío no es un botón: si es opcional, tocar otra vez el elegido lo suelta.
    const opcional = sel.hasAttribute('data-opcional');
    [...sel.options].filter(o => o.value).forEach(o => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tos-op'; b.dataset.op = o.value; b.textContent = o.textContent; b.disabled = o.disabled;
      caja.append(b);
    });
    const marca = () => caja.querySelectorAll('.tos-op').forEach(b => { const s = b.dataset.op === sel.value; b.classList.toggle('activa', s); b.setAttribute('aria-pressed', String(s)); });
    caja.addEventListener('click', e => {
      const b = e.target.closest('.tos-op'); if (!b) return; e.preventDefault();
      const nuevo = b.dataset.op === sel.value ? (opcional ? '' : sel.value) : b.dataset.op;
      if (nuevo === sel.value) return;
      sel.value = nuevo; sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    sel.addEventListener('change', marca);
    sel.after(caja); marca();
  });
}
