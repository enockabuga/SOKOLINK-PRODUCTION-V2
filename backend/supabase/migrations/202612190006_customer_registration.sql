create or replace function public.record_signup_legal_acceptances()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  required_versions uuid[];
  accepted_versions uuid[];
begin
  select array_agg(version.id order by document.slug)
  into required_versions
  from public.legal_documents document
  join public.legal_document_versions version
    on version.id = document.current_version_id
  where document.slug in ('terms-and-conditions', 'privacy-policy')
    and document.language = 'en'
    and document.publication_status = 'Published'
    and version.publication_status = 'Published'
    and version.effective_at <= current_date;

  if coalesce(array_length(required_versions, 1), 0) = 0 then
    return new;
  end if;

  if coalesce(array_length(required_versions, 1), 0) <> 2 then
    raise exception 'Both current Terms and Privacy documents are required before registration';
  end if;

  select array_agg(value::uuid)
  into accepted_versions
  from jsonb_array_elements_text(coalesce(new.raw_user_meta_data->'legal_acceptances', '[]'::jsonb)) as supplied(value)
  where value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  if not required_versions <@ coalesce(accepted_versions, '{}'::uuid[]) then
    raise exception 'Explicit acceptance of the current Terms and Privacy documents is required';
  end if;

  insert into public.legal_acceptances (user_id, document_version_id, accepted_role, acceptance_method)
  select new.id, version_id, 'CUSTOMER', 'registration'
  from unnest(required_versions) as accepted(version_id)
  on conflict (user_id, document_version_id, accepted_role) do nothing;
  return new;
end;
$$;
