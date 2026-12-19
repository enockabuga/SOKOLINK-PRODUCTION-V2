drop policy if exists "applications own" on public.role_applications;
drop policy if exists "role applications applicant read" on public.role_applications;
drop policy if exists "role applications applicant insert" on public.role_applications;
drop policy if exists "role applications staff read" on public.role_applications;
create policy "role applications applicant read" on public.role_applications
for select using (user_id = auth.uid());
create policy "role applications staff read" on public.role_applications
for select using (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));

revoke insert, update, delete on public.role_applications from anon, authenticated;
grant select on public.role_applications to authenticated;

revoke insert, update, delete on public.user_roles from anon, authenticated;
grant select on public.user_roles to authenticated;

create or replace function public.has_role(required_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
      and role = required_role
      and approved = true
      and (
        required_role not in ('ADMIN','SUPER_ADMIN')
        or auth.jwt()->>'aal' = 'aal2'
      )
  );
$$;

create or replace function public.submit_role_application(p_role public.app_role, p_payload jsonb)
returns public.role_applications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  application public.role_applications%rowtype;
  clean_payload jsonb;
begin
  if auth.uid() is null or p_role not in ('VENDOR','RIDER') then
    raise exception 'An authenticated vendor or rider application is required';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text) > 8000 then
    raise exception 'Application details are invalid';
  end if;

  clean_payload := jsonb_strip_nulls(jsonb_build_object(
    'business_name', nullif(btrim(p_payload->>'business_name'), ''),
    'service_area', nullif(btrim(p_payload->>'service_area'), ''),
    'experience', nullif(btrim(p_payload->>'experience'), ''),
    'identity_confirmation', case when p_payload->>'identity_confirmation' = 'true' then 'true' else null end
  ));
  if (p_role = 'VENDOR' and (length(coalesce(clean_payload->>'business_name','')) not between 2 and 120
      or length(coalesce(clean_payload->>'service_area','')) not between 2 and 120))
     or (p_role = 'RIDER' and (length(coalesce(clean_payload->>'service_area','')) not between 2 and 120
      or coalesce(clean_payload->>'identity_confirmation','') <> 'true')) then
    raise exception 'Required application details are missing';
  end if;
  if public.has_role(p_role) then
    raise exception 'This role is already approved for your account';
  end if;
  if exists (
    select 1 from public.role_applications existing
    where existing.user_id = auth.uid() and existing.role = p_role
      and existing.status in ('Submitted','Under review','Additional information required','Approved')
  ) then
    raise exception 'An active application already exists for this role';
  end if;

  insert into public.role_applications (user_id, role, status, payload)
  values (auth.uid(), p_role, 'Submitted', clean_payload)
  returning * into application;
  return application;
end;
$$;

drop function if exists public.review_role_application(uuid, public.application_status);
create function public.review_role_application(
  p_application_id uuid,
  p_status public.application_status,
  p_identity_verified boolean default false
)
returns public.role_applications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  application public.role_applications%rowtype;
begin
  if auth.uid() is null or not (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN')) then
    raise exception 'Authorized administrator access is required';
  end if;
  if p_status not in ('Under review','Additional information required','Approved','Rejected','Suspended','Revoked') then
    raise exception 'Invalid application decision';
  end if;

  select * into application from public.role_applications
  where id = p_application_id
  for update;
  if not found then
    raise exception 'Role application not found';
  end if;
  if p_status = 'Approved' and application.role = 'RIDER' and not p_identity_verified then
    raise exception 'Rider identity verification is required before approval';
  end if;

  update public.role_applications
  set status = p_status,
      payload = case
        when application.role = 'RIDER' and p_status = 'Approved'
          then application.payload || jsonb_build_object('identity_verified', true, 'identity_verified_by', auth.uid())
        else application.payload
      end,
      reviewed_by = auth.uid(), updated_at = now()
  where id = p_application_id
  returning * into application;

  if p_status = 'Approved' then
    insert into public.user_roles (user_id, role, approved, granted_by)
    values (application.user_id, application.role, true, auth.uid())
    on conflict (user_id, role)
    do update set approved = true, granted_by = excluded.granted_by;
  elsif p_status in ('Rejected','Suspended','Revoked') then
    delete from public.user_roles
    where user_id = application.user_id and role = application.role;
  end if;
  return application;
end;
$$;

create or replace function public.set_admin_account_access(p_user_id uuid, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.has_role('SUPER_ADMIN') then
    raise exception 'Super Administrator access is required';
  end if;
  if p_enabled then
    insert into public.user_roles (user_id, role, approved, granted_by)
    values (p_user_id, 'ADMIN', true, auth.uid())
    on conflict (user_id, role)
    do update set approved = true, granted_by = excluded.granted_by;
  else
    delete from public.user_roles where user_id = p_user_id and role = 'ADMIN';
  end if;
end;
$$;

revoke all on function public.submit_role_application(public.app_role, jsonb) from public, anon;
grant execute on function public.submit_role_application(public.app_role, jsonb) to authenticated;
revoke all on function public.review_role_application(uuid, public.application_status, boolean) from public, anon;
grant execute on function public.review_role_application(uuid, public.application_status, boolean) to authenticated;
revoke all on function public.set_admin_account_access(uuid, boolean) from public, anon;
grant execute on function public.set_admin_account_access(uuid, boolean) to authenticated;
