-- r6c · Permisos de las tres funciones que r6 reescribió (30/12/2026).
-- r6 ya los trae; esta migración deja el historial igual al de producción.
revoke all on function public.v2_create_attendance_session(uuid, uuid, timestamptz, timestamptz, text, text) from public, anon;
grant execute on function public.v2_create_attendance_session(uuid, uuid, timestamptz, timestamptz, text, text) to authenticated;
revoke all on function public.v2_create_academy_session(uuid, uuid, timestamptz, timestamptz, text, text, text) from public, anon;
grant execute on function public.v2_create_academy_session(uuid, uuid, timestamptz, timestamptz, text, text, text) to authenticated;
revoke all on function public.v2_save_session_plan(uuid, uuid, jsonb) from public, anon;
grant execute on function public.v2_save_session_plan(uuid, uuid, jsonb) to authenticated;
