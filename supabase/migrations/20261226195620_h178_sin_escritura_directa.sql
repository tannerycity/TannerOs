-- h178 · Sin escritura directa en app (26/12/2026)
--
-- Quedaban 4 permisos sueltos de escritura para cuentas con sesión. La app no
-- los usa: Utilería y Programas guardan con v2_report_equipment_issue y
-- v2_mark_program_attendance, que validan y dejan historial.
revoke insert on app.equipment_reports from authenticated;
revoke insert, update, delete on app.program_attendance from authenticated;
;
