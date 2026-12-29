-- h200 · Se enciende el resumen de los lunes (29/12/2026, autorizado por
-- Presidencia). La función decide día, hora y que salga una sola vez (h199).
select cron.schedule('tanneros-resumen-lunes', '11 * * * 1', 'select private.avisa_lunes();');
