create or replace function public.v2_online_payment_payer_email(attempt_id uuid, email text)
returns void language sql security definer set search_path to '' as $$
  update app.online_payments set payer_email = lower(btrim($2))
   where id = $1 and btrim($2) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(btrim($2)) <= 128
$$;
revoke all on function public.v2_online_payment_payer_email(uuid, text) from public, anon, authenticated;
grant execute on function public.v2_online_payment_payer_email(uuid, text) to service_role;;
