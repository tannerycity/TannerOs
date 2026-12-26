create or replace function private.public_centro_tanner_policy(p_public_key text, p_slug text)
returns jsonb
language plpgsql security definer
set search_path to 'pg_catalog','app','public','private'
as $$
declare v_org uuid; v_policy app.policies; v_data jsonb;
begin
  perform private.enforce_public_rate_limit('centro_tanner_policy',300,interval '1 hour');
  v_org := private.public_organization(p_public_key);
  if v_org is null then raise exception 'Centro Tanner unavailable'; end if;
  select * into v_policy from app.policies where organization_id=v_org and slug=p_slug and status='published';
  if not found then raise exception 'Política no encontrada'; end if;

  select jsonb_build_object(
    'id', v_policy.id,
    'policyCode', v_policy.policy_code, 'title', v_policy.title, 'slug', v_policy.slug,
    'category', v_policy.category, 'scope', v_policy.scope, 'shortAnswer', v_policy.short_answer,
    'officialContent', v_policy.official_content, 'version', v_policy.version,
    'effectiveDate', v_policy.effective_date, 'publishedAt', v_policy.published_at,
    'requiresAcceptance', v_policy.requires_acceptance, 'consentDocumentCode', v_policy.consent_document_code,
    'relatedFaqs', coalesce((
      select jsonb_agg(jsonb_build_object('question',question,'answer',answer) order by sort_order)
      from app.faqs where policy_id=v_policy.id and status='published'
    ), '[]'::jsonb)
  ) into v_data;
  return v_data;
end $$;;
