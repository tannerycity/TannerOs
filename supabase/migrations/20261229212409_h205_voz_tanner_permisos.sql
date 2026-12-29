-- La Voz Tanner: los mismos permisos que ya dejo h203, dichos por nombre.
-- h203 los cierra en un ciclo; escritos asi los puede comprobar la barrera
-- scripts/barreras/funcion-interna-cerrada-a-anon.mjs. No cambia ningun permiso.
revoke all on function public.v2_portal_voz(), public.v2_voz_panel(uuid), public.v2_voz_cuestionario(uuid, uuid),
  public.v2_voz_guardar(uuid, jsonb), public.v2_voz_estado(uuid, uuid, text), public.v2_voz_familias(uuid, uuid),
  public.v2_voz_invitada(uuid, uuid, uuid), public.v2_voz_resultados(uuid, uuid, text), public.v2_voz_mapa(uuid, uuid),
  public.v2_voz_acciones(uuid, uuid), public.v2_voz_guarda_accion(uuid, uuid, jsonb),
  public.v2_voz_resumen(uuid, uuid, jsonb, boolean) from public, anon;
