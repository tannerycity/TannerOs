# Migraciones aplicadas fuera del historial

Estos archivos **ya están en producción**, pero la base no los tiene anotados
en `supabase_migrations.schema_migrations` con este nombre o esta fecha. Se
corrieron a mano, o se aplicaron con otra marca de tiempo.

**No los apliques otra vez.** Hasta el 26 de diciembre de 2026 vivían mezclados
en `supabase/migrations/`, y por eso el repositorio decía 764 migraciones y la
base 739. Ese día se comprobó que todas las funciones, tablas, índices y
columnas que crean existen en la base.

- **Con gemela:** la misma migración está en `supabase/migrations/` con la marca
  de tiempo real, tal como corrió. Esa es la que manda.
- **Sin gemela:** este archivo es el único registro de ese cambio.

Para reconstruir la base hacen falta los dos: el historial completo y, en su
fecha, los de esta carpeta que no tienen gemela.

`HUELLAS.json` guarda la huella de cada archivo y `scripts/barreras/historial-de-migraciones.mjs`
falla si uno se edita, se borra o aparece uno nuevo sin anotar.

| Archivo | Gemela en el historial |
|---|---|
| `20261013162531_b5_staff_eliminar_candidato_y_guardar_ficha` | no tiene |
| `20261021184351_h21_staff_eliminar_y_respuesta_rapida` | no tiene |
| `20261025180000_h40_acuerdo_conserva_evidencias` | no tiene |
| `202610271000_centro_tanner_catchup` | `20261027014127_centro_tanner_catchup` |
| `202611031000_becas_tannery_city` | no tiene |
| `202611031001_becas_tannery_city_funciones` | no tiene |
| `202611031002_becas_tannery_city_admin` | no tiene |
| `202611031003_becas_tannery_city_dictamen` | no tiene |
| `202611031004_becas_tannery_city_contenido` | no tiene |
| `202611031005_becas_tannery_city_faqs_y_paperwork` | no tiene |
| `202611041000_zul_puede_corregir_cobros` | no tiene |
| `202611041100_becas_cancelacion_suspension` | `20261104034007_becas_cancelacion_suspension` |
| `202611041101_becas_cancelacion_suspension_funciones` | no tiene |
| `202611041102_becas_warnings_en_portal` | no tiene |
| `202611041200_becas_fondo_interno` | no tiene |
| `202611041300_reactivar_con_candado_de_adeudo` | no tiene |
| `202611041301_detectar_sin_asistir_2_meses` | no tiene |
| `20261105120000_objetos_perdidos` | no tiene |
| `20261105123000_progreso_del_jugador_y_no_gritar` | `20261105020109_progreso_del_jugador_y_no_gritar` |
| `20261105130000_seguridad_staff_emergencias_y_link_tcp` | `20261105031628_seguridad_staff_emergencias_y_link_tcp` |
| `20261105134500_clima_canales_sana_convivencia_vocero_tanner` | `20261105035559_clima_canales_sana_convivencia_vocero_tanner` |
| `20261105140000_centro_tanner_ux_mejoras` | no tiene |
| `20261108190000_programa_de_referidos` | no tiene |
| `20261109000000_solicitud_publica_de_apoyo` | `20261109025802_solicitud_publica_de_apoyo` |
| `20261111020000_h83_numero_del_dorsal_en_pedidos` | no tiene |
| `20261111020100_h84_pago_guarda_quien_cobro` | no tiene |
| `20261111020200_h85_fecha_de_pago_hora_mexico` | no tiene |
| `20261111020300_h86_staff_y_llave_conectados` | no tiene |
| `20261111020400_h87_familia_confirma_en_un_toque` | no tiene |
| `20261112000000_estacionamiento_costos_y_responsabilidad` | `20261112131810_estacionamiento_costos_y_responsabilidad` |
| `20261112010000_gafete_estacionamiento_500` | `20261112132118_gafete_estacionamiento_500` |
| `20261112020500_h88_limite_de_intentos_en_lo_publico` | no tiene |
| `20261112020600_h89_mi_semana_evaluaciones` | no tiene |
| `20261112020700_h90_formacion_piloto_automatico` | no tiene |
| `20261116000000_privacidad_v3_ia_transferencia_veracidad` | `20261125223130_privacidad_v3_ia_transferencia_veracidad` |
| `20261116010000_h91_staff_areas` | no tiene |
| `20261116010100_h92_de_que_es_cada_pago` | no tiene |
| `20261116010200_h93_porteros_en_la_lista_de_su_categoria` | no tiene |
| `20261119100000_h94_categoria_por_edad` | no tiene |
| `20261119110000_h95_deshacer_al_momento` | no tiene |
| `20261121120000_h97_firma_y_juega` | no tiene |
| `20261121130000_h98_terminar_visoria` | no tiene |
| `20261122160000_h99_conservacion_visoria` | no tiene |
| `20261122180000_h100_demo_novedades` | no tiene |
| `20261124200000_h101_cotizador_mensual` | no tiene |
| `20261125220000_h102_beneficiarios_y_graficas` | no tiene |
| `20261126000000_codigo_jugador_y_familias_v1_1` | `20261126020704_codigo_jugador_y_familias_v1_1` |
| `20261126000000_h103_desglose_graficas` | no tiene |
| `20261126010000_contador_firmas_codigos_jugador_familias` | `20261126022846_contador_firmas_codigos_jugador_familias` |
| `20261126020000_codigo_jugador_autoriza_excepcion_uniforme` | `20261126022920_codigo_jugador_autoriza_excepcion_uniforme` |
| `20261126030000_fusion_convivencia_y_familias` | `20261126201641_fusion_convivencia_y_familias` |
| `20261126110000_h104_mes_a_mes` | no tiene |
| `20261129120000_h105_radiografia_club` | no tiene |
| `20261129190000_h106_avisos_por_rol_juntos` | no tiene |
| `20261130050000_h107_radiografia_periodos` | no tiene |
| `20261130150000_h108_altas_fecha_real` | no tiene |
| `20261130193000_h109_staff_entra_con_telefono` | no tiene |
| `20261201000000_pausa_tanner` | `20261201035514_pausa_tanner` |
| `20261201040000_h110_credencial_tanner` | no tiene |
| `20261201050000_privacidad_v4_credencial_tanner` | no tiene |
| `20261202000000_becas_solicitar_por_modalidad` | `20261203130136_becas_solicitar_por_modalidad` |
| `20261203000000_becas_familia_puede_nominacion` | `20261203131059_becas_familia_puede_nominacion` |
| `20261206000000_becas_reglamento_y_uso_de_marca` | `20261206180858_becas_reglamento_y_uso_de_marca` |
| `20261206120000_h111_recibo_mismo_folio` | no tiene |
| `20261208000000_becas_tiempos_de_resolucion` | `20261208131217_becas_tiempos_de_resolucion` |
| `20261208030000_h113_pago_en_linea_por_concepto` | `20261208120830_h113_pago_en_linea_por_concepto` |
| `20261208060000_h114_pagos_en_linea_reversa_y_caja` | `20261208130355_h114_pagos_en_linea_reversa_y_caja` |
| `20261208090000_h115_pagos_en_linea_blindaje_y_liga` | `20261208145520_h115_pagos_en_linea_blindaje_y_liga` |
| `20261208120000_h116_recibo_del_pago_en_linea` | `20261208193747_h116_recibo_del_pago_en_linea` |
| `20261209090000_h117_correo_de_pago_recibido` | `20261209041613_h117_correo_de_pago_recibido` |
| `20261209120000_h112_asistencia_por_periodo` | no tiene |
| `20261218000000_paquetes_deteccion_automatica` | `20261218183619_paquetes_deteccion_automatica` |
