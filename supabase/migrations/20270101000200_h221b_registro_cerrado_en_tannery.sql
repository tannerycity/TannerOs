-- solo-tannery
-- h221b · En la base de Tannery el registro de clubes va cerrado (31/12/2026).
-- Los clubes se registran solos en Mi Club FC; Tannery es un solo club.
insert into public.platform_settings(key, value, updated_at)
values ('selfSignup', '{"enabled": false, "maxPerHour": 20}'::jsonb, now())
on conflict (key) do update set value = public.platform_settings.value || '{"enabled": false}'::jsonb, updated_at = now();
