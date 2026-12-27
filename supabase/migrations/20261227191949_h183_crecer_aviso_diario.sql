-- h183 · Crecer: el aviso diario al encargado (27/12/2026). La función decide
-- día, hora y que salga una sola vez (h182); aquí sólo se programa.
select cron.schedule('tanneros-crecer-aviso', '7 * * * *', 'select private.avisa_crecer();');
