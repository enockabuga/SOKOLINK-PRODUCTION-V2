alter table public.profiles
  add column if not exists avatar_path text,
  add column if not exists county_code integer references public.counties(code),
  add column if not exists town_id uuid references public.towns(id),
  add column if not exists service_area text,
  add column if not exists account_status text not null default 'Active',
  add column if not exists last_login_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.vendor_private_details (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  business_email text,
  business_phone text,
  physical_address text,
  registration_details jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  check (length(coalesce(business_email, '')) <= 320),
  check (length(coalesce(business_phone, '')) <= 32),
  check (length(coalesce(physical_address, '')) <= 1000),
  check (octet_length(registration_details::text) <= 12000)
);

alter table public.profiles
  add constraint profiles_account_status_check
  check (account_status in ('Active', 'Suspended', 'Closed'));

alter table public.vendors
  add column if not exists business_description text,
  add column if not exists county_code integer references public.counties(code),
  add column if not exists town_id uuid references public.towns(id),
  add column if not exists service_area text,
  add column if not exists logo_path text,
  add column if not exists cover_image_path text,
  add column if not exists approved_by uuid references public.profiles(id),
  add column if not exists approved_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'sw')),
  email_notifications boolean not null default true,
  sms_notifications boolean not null default false,
  push_notifications boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null check (length(btrim(label)) between 1 and 60),
  recipient_name text not null check (length(btrim(recipient_name)) between 1 and 160),
  recipient_phone text not null check (length(btrim(recipient_phone)) between 5 and 32),
  county_code integer not null references public.counties(code),
  town_id uuid references public.towns(id),
  address_line text not null check (length(btrim(address_line)) between 5 and 500),
  delivery_instructions text check (length(delivery_instructions) <= 1000),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  is_default boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists user_addresses_owner_active_idx
  on public.user_addresses(user_id, created_at desc) where archived_at is null;
create unique index if not exists user_addresses_one_default_idx
  on public.user_addresses(user_id) where is_default and archived_at is null;

create table if not exists public.rider_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  status public.application_status not null default 'Submitted',
  operating_area text not null default '',
  county_code integer references public.counties(code),
  town_id uuid references public.towns(id),
  vehicle_type text check (vehicle_type in ('Bicycle', 'Motorcycle', 'Car', 'Other')),
  vehicle_registration text,
  availability_status text not null default 'Offline'
    check (availability_status in ('Offline', 'Available', 'Busy', 'Suspended')),
  active_latitude double precision check (active_latitude between -90 and 90),
  active_longitude double precision check (active_longitude between -180 and 180),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  status text not null default 'Active' check (status in ('Invited', 'Active', 'Suspended', 'Revoked')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.role_application_history (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.role_applications(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  role public.app_role not null check (role in ('VENDOR', 'RIDER')),
  previous_status public.application_status,
  new_status public.application_status not null,
  reviewer_id uuid not null references public.profiles(id),
  review_note text check (length(review_note) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists role_application_history_application_idx
  on public.role_application_history(application_id, created_at desc);

create table if not exists public.uploaded_files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete restrict,
  application_id uuid references public.role_applications(id) on delete restrict,
  bucket_id text not null,
  storage_path text not null,
  original_filename text not null check (length(original_filename) between 1 and 255),
  content_type text not null,
  file_size bigint not null check (file_size between 1 and 10485760),
  purpose text not null check (purpose in (
    'profile_avatar', 'vendor_logo', 'vendor_cover', 'product_image',
    'vendor_registration', 'vendor_permit', 'rider_identity',
    'rider_license', 'vehicle_registration', 'vehicle_insurance',
    'delivery_proof', 'support_attachment', 'refund_evidence'
  )),
  verification_status text not null default 'Pending'
    check (verification_status in ('Pending', 'Verified', 'Rejected', 'Additional information required')),
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  review_note text check (length(review_note) <= 2000),
  created_at timestamptz not null default now(),
  unique(bucket_id, storage_path)
);
create index if not exists uploaded_files_owner_idx on public.uploaded_files(owner_id, created_at desc);
create index if not exists uploaded_files_application_idx on public.uploaded_files(application_id, created_at desc);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
for each row execute function public.touch_updated_at();

create or replace function public.validate_profile_avatar()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.avatar_path is distinct from old.avatar_path and new.avatar_path is not null
    and not exists (
      select 1 from public.uploaded_files uploaded_file
      where uploaded_file.owner_id = new.id
        and uploaded_file.bucket_id = 'avatars'
        and uploaded_file.purpose = 'profile_avatar'
        and uploaded_file.storage_path = new.avatar_path
    ) then
    raise exception 'Profile photo must be uploaded through the secure file service';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_validate_avatar on public.profiles;
create trigger profiles_validate_avatar before update of avatar_path on public.profiles
for each row execute function public.validate_profile_avatar();
drop trigger if exists user_preferences_touch_updated_at on public.user_preferences;
create trigger user_preferences_touch_updated_at before update on public.user_preferences
for each row execute function public.touch_updated_at();
drop trigger if exists user_addresses_touch_updated_at on public.user_addresses;
create trigger user_addresses_touch_updated_at before update on public.user_addresses
for each row execute function public.touch_updated_at();
drop trigger if exists vendors_touch_updated_at on public.vendors;
create trigger vendors_touch_updated_at before update on public.vendors
for each row execute function public.touch_updated_at();
drop trigger if exists vendor_private_details_touch_updated_at on public.vendor_private_details;
create trigger vendor_private_details_touch_updated_at before update on public.vendor_private_details
for each row execute function public.touch_updated_at();
drop trigger if exists rider_profiles_touch_updated_at on public.rider_profiles;
create trigger rider_profiles_touch_updated_at before update on public.rider_profiles
for each row execute function public.touch_updated_at();
drop trigger if exists admin_profiles_touch_updated_at on public.admin_profiles;
create trigger admin_profiles_touch_updated_at before update on public.admin_profiles
for each row execute function public.touch_updated_at();

create or replace function public.record_profile_last_login()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.last_sign_in_at is distinct from old.last_sign_in_at then
    update public.profiles set last_login_at = new.last_sign_in_at where id = new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists auth_user_last_login_profile_sync on auth.users;
create trigger auth_user_last_login_profile_sync after update of last_sign_in_at on auth.users
for each row execute function public.record_profile_last_login();

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.user_addresses enable row level security;
alter table public.rider_profiles enable row level security;
alter table public.admin_profiles enable row level security;
alter table public.vendor_private_details enable row level security;
alter table public.role_application_history enable row level security;
alter table public.uploaded_files enable row level security;

create or replace function public.has_role(required_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = auth.uid()
      and ur.role = required_role
      and ur.approved = true
      and p.account_status = 'Active'
      and (
        required_role not in ('ADMIN', 'SUPER_ADMIN')
        or auth.jwt()->>'aal' = 'aal2'
      )
  );
$$;

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles
for update using (id = auth.uid() and account_status = 'Active')
with check (id = auth.uid() and account_status = 'Active');
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone, locale, avatar_path, county_code, town_id)
  on public.profiles to authenticated;

create policy "user preferences owner read" on public.user_preferences
for select using (user_id = auth.uid());
create policy "user preferences owner insert" on public.user_preferences
for insert with check (user_id = auth.uid());
create policy "user preferences owner update" on public.user_preferences
for update using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.user_preferences to authenticated;
revoke delete on public.user_preferences from anon, authenticated;

create policy "user addresses owner read" on public.user_addresses
for select using (user_id = auth.uid());
create policy "user addresses owner create" on public.user_addresses
for insert with check (user_id = auth.uid());
create policy "user addresses owner update" on public.user_addresses
for update using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.user_addresses to authenticated;
revoke delete on public.user_addresses from anon, authenticated;

create or replace function public.set_default_user_address(p_address_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.user_addresses set is_default = false
  where user_id = auth.uid() and archived_at is null and is_default;
  update public.user_addresses set is_default = true
  where id = p_address_id and user_id = auth.uid() and archived_at is null;
  if not found then raise exception 'Active address not found'; end if;
end;
$$;
revoke all on function public.set_default_user_address(uuid) from public, anon;
grant execute on function public.set_default_user_address(uuid) to authenticated;

create policy "rider profile owner or staff read" on public.rider_profiles
for select using (user_id = auth.uid() or public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
create policy "rider profile owner update" on public.rider_profiles
for update using (user_id = auth.uid() and status = 'Approved')
with check (user_id = auth.uid() and status = 'Approved');
revoke insert, update, delete on public.rider_profiles from anon, authenticated;
grant update (operating_area, county_code, town_id, vehicle_type, vehicle_registration)
  on public.rider_profiles to authenticated;

create policy "admin profiles self or super admin read" on public.admin_profiles
for select using (user_id = auth.uid() or public.has_role('SUPER_ADMIN'));
revoke insert, update, delete on public.admin_profiles from anon, authenticated;
grant select on public.admin_profiles to authenticated;

create policy "vendor private details owner or staff read" on public.vendor_private_details
for select using (user_id = auth.uid() or public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
create policy "approved vendor private details update" on public.vendor_private_details
for update using (user_id = auth.uid() and public.has_role('VENDOR'))
with check (user_id = auth.uid() and public.has_role('VENDOR'));
create policy "approved vendor private details create" on public.vendor_private_details
for insert with check (user_id = auth.uid() and public.has_role('VENDOR'));
grant select, insert, update on public.vendor_private_details to authenticated;
revoke delete on public.vendor_private_details from anon, authenticated;

create policy "application history applicant or staff read" on public.role_application_history
for select using (user_id = auth.uid() or public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
revoke insert, update, delete on public.role_application_history from anon, authenticated;
grant select on public.role_application_history to authenticated;

create policy "uploaded file owner or staff read" on public.uploaded_files
for select using (owner_id = auth.uid() or public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
revoke insert, update, delete on public.uploaded_files from anon, authenticated;
grant select on public.uploaded_files to authenticated;

create or replace function public.register_uploaded_file(
  p_application_id uuid,
  p_bucket_id text,
  p_storage_path text,
  p_original_filename text,
  p_content_type text,
  p_file_size bigint,
  p_purpose text
)
returns public.uploaded_files
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uploaded_file public.uploaded_files%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if coalesce((storage.foldername(p_storage_path))[1], '') <> auth.uid()::text
    or p_file_size not between 1 and 10485760
    or length(coalesce(p_original_filename, '')) not between 1 and 255 then
    raise exception 'Uploaded file metadata is invalid';
  end if;
  if p_content_type not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
    or (p_bucket_id = 'avatars' and p_content_type not in ('image/jpeg', 'image/png', 'image/webp'))
    or (p_bucket_id in ('product-images', 'vendor-assets') and p_content_type not in ('image/jpeg', 'image/png', 'image/webp')) then
    raise exception 'The file type is not allowed for this upload';
  end if;
  if not exists (
    select 1 from storage.objects object
    where object.bucket_id = p_bucket_id and object.name = p_storage_path
  ) then raise exception 'The uploaded object was not found'; end if;
  if not (
    (p_purpose = 'profile_avatar' and p_bucket_id = 'avatars')
    or (p_purpose = 'product_image' and p_bucket_id = 'product-images' and public.has_role('VENDOR'))
    or (p_purpose in ('vendor_logo', 'vendor_cover') and p_bucket_id = 'vendor-assets' and public.has_role('VENDOR'))
    or (p_purpose in ('vendor_registration', 'vendor_permit') and p_bucket_id = 'vendor-documents')
    or (p_purpose in ('rider_identity', 'rider_license', 'vehicle_registration', 'vehicle_insurance') and p_bucket_id = 'rider-documents')
    or (p_purpose = 'delivery_proof' and p_bucket_id = 'delivery-proofs' and public.has_role('RIDER'))
    or (p_purpose = 'refund_evidence' and p_bucket_id = 'refund-evidence')
    or (p_purpose = 'support_attachment' and p_bucket_id = 'support-attachments')
  ) then raise exception 'The file purpose is not allowed for this account'; end if;
  if p_application_id is not null and not exists (
    select 1 from public.role_applications application
    where application.id = p_application_id and application.user_id = auth.uid()
      and ((p_bucket_id = 'vendor-documents' and application.role = 'VENDOR')
        or (p_bucket_id = 'rider-documents' and application.role = 'RIDER'))
  ) then raise exception 'The application does not belong to this account'; end if;
  if p_bucket_id in ('vendor-documents', 'rider-documents') and (
    p_application_id is null or not exists (
      select 1 from public.role_applications application
      where application.id = p_application_id and application.user_id = auth.uid()
        and application.status in ('Submitted', 'Under review', 'Additional information required', 'Approved')
    )
  ) then raise exception 'An active application is required to upload verification documents'; end if;

  insert into public.uploaded_files(owner_id, application_id, bucket_id, storage_path, original_filename, content_type, file_size, purpose)
  values (auth.uid(), p_application_id, p_bucket_id, p_storage_path, p_original_filename, p_content_type, p_file_size, p_purpose)
  returning * into uploaded_file;
  return uploaded_file;
end;
$$;
revoke all on function public.register_uploaded_file(uuid, text, text, text, text, bigint, text) from public, anon;
grant execute on function public.register_uploaded_file(uuid, text, text, text, text, bigint, text) to authenticated;

drop policy if exists "vendor owns products" on public.products;
create policy "approved vendor manages own products" on public.products
for all
using (
  public.has_role('VENDOR')
  and exists (
    select 1 from public.vendors vendor
    where vendor.id = products.vendor_id
      and vendor.user_id = auth.uid()
      and vendor.status = 'Approved'
  )
)
with check (
  public.has_role('VENDOR')
  and exists (
    select 1 from public.vendors vendor
    where vendor.id = products.vendor_id
      and vendor.user_id = auth.uid()
      and vendor.status = 'Approved'
  )
);

create policy "approved vendors public read" on public.vendors
for select using (status = 'Approved');
create policy "vendor owner read profile" on public.vendors
for select using (user_id = auth.uid());
create policy "staff read vendor profiles" on public.vendors
for select using (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
create policy "approved vendor update own profile" on public.vendors
for update using (user_id = auth.uid() and status = 'Approved' and public.has_role('VENDOR'))
with check (user_id = auth.uid() and status = 'Approved' and public.has_role('VENDOR'));
revoke insert, update, delete on public.vendors from anon, authenticated;
grant update (business_description, county_code, town_id, service_area, logo_path, cover_image_path)
  on public.vendors to authenticated;

drop policy if exists "orders own" on public.orders;
create policy "customer order read own" on public.orders
for select using (customer_id = auth.uid());
create policy "admin order read" on public.orders
for select using (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
drop policy if exists "order items customer" on public.order_items;
create policy "customer order items read" on public.order_items
for select using (
  exists (select 1 from public.orders order_row where order_row.id = order_items.order_id and order_row.customer_id = auth.uid())
);
create policy "admin order items read" on public.order_items
for select using (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
drop policy if exists "deliveries rider or customer" on public.deliveries;
create policy "customer or assigned rider delivery read" on public.deliveries
for select using (
  rider_id = auth.uid()
  or exists (select 1 from public.orders order_row where order_row.id = deliveries.order_id and order_row.customer_id = auth.uid())
  or public.has_role('ADMIN')
  or public.has_role('SUPER_ADMIN')
);
revoke insert, update, delete on public.orders, public.order_items, public.deliveries, public.payments, public.ledger_entries from anon, authenticated;
grant select on public.orders, public.order_items, public.deliveries to authenticated;
revoke insert, update, delete on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
drop policy if exists "notifications own" on public.notifications;
create policy "notifications owner read" on public.notifications
for select using (user_id = auth.uid());

create or replace function public.mark_notification_read(p_notification_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.notifications set read = true
  where id = p_notification_id and user_id = auth.uid();
end;
$$;
revoke all on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;

create or replace function public.reject_audit_log_mutation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'Audit records are append-only';
end;
$$;
drop trigger if exists audit_logs_append_only on public.audit_logs;
create trigger audit_logs_append_only before update or delete on public.audit_logs
for each row execute function public.reject_audit_log_mutation();

create or replace function public.set_account_status(p_user_id uuid, p_status text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.has_role('SUPER_ADMIN') then
    raise exception 'Super Administrator access is required';
  end if;
  if p_status not in ('Active', 'Suspended', 'Closed') then
    raise exception 'Invalid account status';
  end if;
  if p_user_id = auth.uid() and p_status <> 'Active' then
    raise exception 'Super Admin cannot suspend or close their own account';
  end if;
  update public.profiles set account_status = p_status where id = p_user_id;
  if not found then raise exception 'Account not found'; end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'account_status_changed', 'profile', p_user_id::text,
    jsonb_build_object('status', p_status, 'reason', nullif(left(coalesce(p_reason, ''), 1000), '')));
end;
$$;
revoke all on function public.set_account_status(uuid, text, text) from public, anon;
grant execute on function public.set_account_status(uuid, text, text) to authenticated;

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
  if p_user_id = auth.uid() and not p_enabled then
    raise exception 'Super Admin cannot revoke their own access';
  end if;
  if p_enabled then
    insert into public.user_roles (user_id, role, approved, granted_by)
    values (p_user_id, 'ADMIN', true, auth.uid())
    on conflict (user_id, role)
    do update set approved = true, granted_by = excluded.granted_by;
    insert into public.admin_profiles (user_id, status, created_by)
    values (p_user_id, 'Active', auth.uid())
    on conflict (user_id)
    do update set status = 'Active', created_by = excluded.created_by;
  else
    delete from public.user_roles where user_id = p_user_id and role = 'ADMIN';
    update public.admin_profiles set status = 'Revoked' where user_id = p_user_id;
  end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), case when p_enabled then 'admin_access_granted' else 'admin_access_revoked' end,
    'profile', p_user_id::text, '{}'::jsonb);
end;
$$;
revoke all on function public.set_admin_account_access(uuid, boolean) from public, anon;
grant execute on function public.set_admin_account_access(uuid, boolean) to authenticated;

create or replace function public.review_role_application(
  p_application_id uuid,
  p_status public.application_status,
  p_identity_verified boolean default false,
  p_review_note text default null
)
returns public.role_applications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  application public.role_applications%rowtype;
  old_status public.application_status;
  business_slug text;
begin
  if auth.uid() is null or not (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN')) then
    raise exception 'Authorized administrator access is required';
  end if;
  if p_status not in ('Under review', 'Additional information required', 'Approved', 'Rejected', 'Suspended', 'Revoked') then
    raise exception 'Invalid application decision';
  end if;
  if length(coalesce(p_review_note, '')) > 2000 then
    raise exception 'Review note is too long';
  end if;

  select * into application from public.role_applications
  where id = p_application_id for update;
  if not found then raise exception 'Role application not found'; end if;
  old_status := application.status;
  if p_status = 'Approved' and application.role = 'RIDER' and (
    not p_identity_verified
    or not exists (
      select 1 from public.uploaded_files document
      where document.application_id = application.id
        and document.purpose = 'rider_identity'
        and document.verification_status = 'Verified'
    )
  ) then
    raise exception 'A verified rider identity document is required before approval';
  end if;

  update public.role_applications
  set status = p_status,
      payload = case
        when application.role = 'RIDER' and p_status = 'Approved'
          then application.payload || jsonb_build_object('identity_verified', true, 'identity_verified_by', auth.uid())
        else application.payload
      end,
      reviewed_by = auth.uid(), updated_at = now()
  where id = p_application_id returning * into application;

  insert into public.role_application_history(application_id, user_id, role, previous_status, new_status, reviewer_id, review_note)
  values (application.id, application.user_id, application.role, old_status, p_status, auth.uid(), nullif(btrim(p_review_note), ''));

  if p_status = 'Approved' then
    insert into public.user_roles(user_id, role, approved, granted_by)
    values (application.user_id, application.role, true, auth.uid())
    on conflict (user_id, role) do update set approved = true, granted_by = excluded.granted_by;
    if application.role = 'VENDOR' then
      business_slug := trim(both '-' from regexp_replace(lower(coalesce(application.payload->>'business_name', 'vendor')), '[^a-z0-9]+', '-', 'g'));
      insert into public.vendors(user_id, name, slug, status, business_description, service_area, approved_by, approved_at)
      values (
        application.user_id,
        coalesce(nullif(btrim(application.payload->>'business_name'), ''), 'Vendor'),
        coalesce(nullif(business_slug, ''), 'vendor') || '-' || left(application.user_id::text, 8),
        'Approved',
        nullif(btrim(application.payload->>'business_description'), ''),
        nullif(btrim(application.payload->>'service_area'), ''),
        auth.uid(),
        now()
      )
      on conflict (user_id) do update
      set name = excluded.name, status = 'Approved', business_description = excluded.business_description,
          service_area = excluded.service_area, approved_by = excluded.approved_by, approved_at = excluded.approved_at;
    else
      insert into public.rider_profiles(user_id, status, operating_area, approved_by, approved_at)
      values (application.user_id, 'Approved', coalesce(application.payload->>'service_area', ''), auth.uid(), now())
      on conflict (user_id) do update
      set status = 'Approved', operating_area = excluded.operating_area, approved_by = excluded.approved_by, approved_at = excluded.approved_at;
    end if;
  elsif p_status in ('Rejected', 'Suspended', 'Revoked') then
    delete from public.user_roles where user_id = application.user_id and role = application.role;
    if application.role = 'VENDOR' then
      update public.vendors set status = p_status where user_id = application.user_id;
    else
      update public.rider_profiles set status = p_status, availability_status = 'Suspended' where user_id = application.user_id;
    end if;
  end if;

  insert into public.notifications(user_id, title, body)
  values (application.user_id, 'Application status updated',
    'Your ' || lower(application.role::text) || ' application is now ' || lower(p_status::text) || '.');
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'role_application_reviewed', 'role_application', application.id::text,
    jsonb_build_object('role', application.role, 'previous_status', old_status, 'status', p_status));
  return application;
end;
$$;

drop function if exists public.review_role_application(uuid, public.application_status, boolean);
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
  if auth.uid() is null or p_role not in ('VENDOR', 'RIDER') then
    raise exception 'An authenticated vendor or rider application is required';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text) > 12000 then
    raise exception 'Application details are invalid';
  end if;
  clean_payload := jsonb_strip_nulls(jsonb_build_object(
    'business_name', nullif(btrim(p_payload->>'business_name'), ''),
    'business_description', nullif(btrim(p_payload->>'business_description'), ''),
    'service_area', nullif(btrim(p_payload->>'service_area'), ''),
    'experience', nullif(btrim(p_payload->>'experience'), ''),
    'identity_confirmation', case when p_payload->>'identity_confirmation' = 'true' then 'true' else null end
  ));
  if (p_role = 'VENDOR' and (
        length(coalesce(clean_payload->>'business_name', '')) not between 2 and 120
        or length(coalesce(clean_payload->>'service_area', '')) not between 2 and 120
        or length(coalesce(clean_payload->>'business_description', '')) not between 20 and 2000
      ))
     or (p_role = 'RIDER' and (
        length(coalesce(clean_payload->>'service_area', '')) not between 2 and 120
        or coalesce(clean_payload->>'identity_confirmation', '') <> 'true'
      )) then
    raise exception 'Required application details are missing';
  end if;
  if public.has_role(p_role) then raise exception 'This role is already approved for your account'; end if;
  if exists (
    select 1 from public.role_applications existing
    where existing.user_id = auth.uid() and existing.role = p_role
      and existing.status in ('Submitted', 'Under review', 'Additional information required', 'Approved')
  ) then raise exception 'An active application already exists for this role'; end if;
  insert into public.role_applications(user_id, role, status, payload)
  values (auth.uid(), p_role, 'Submitted', clean_payload)
  returning * into application;
  return application;
end;
$$;
revoke all on function public.submit_role_application(public.app_role, jsonb) from public, anon;
grant execute on function public.submit_role_application(public.app_role, jsonb) to authenticated;

revoke all on function public.review_role_application(uuid, public.application_status, boolean, text) from public, anon;
grant execute on function public.review_role_application(uuid, public.application_status, boolean, text) to authenticated;

create or replace function public.review_uploaded_file(
  p_file_id uuid,
  p_status text,
  p_review_note text default null
)
returns public.uploaded_files
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  reviewed_file public.uploaded_files%rowtype;
begin
  if auth.uid() is null or not (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN')) then
    raise exception 'Authorized administrator access is required';
  end if;
  if p_status not in ('Verified', 'Rejected', 'Additional information required') then
    raise exception 'Invalid file review status';
  end if;
  update public.uploaded_files
  set verification_status = p_status, verified_by = auth.uid(),
      verified_at = now(), review_note = nullif(left(coalesce(p_review_note, ''), 2000), '')
  where id = p_file_id returning * into reviewed_file;
  if not found then raise exception 'Uploaded file not found'; end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'uploaded_file_reviewed', 'uploaded_file', reviewed_file.id::text,
    jsonb_build_object('status', p_status, 'purpose', reviewed_file.purpose));
  return reviewed_file;
end;
$$;
revoke all on function public.review_uploaded_file(uuid, text, text) from public, anon;
grant execute on function public.review_uploaded_file(uuid, text, text) to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('product-images', 'product-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('vendor-assets', 'vendor-assets', true, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('vendor-documents', 'vendor-documents', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('rider-documents', 'rider-documents', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('delivery-proofs', 'delivery-proofs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('refund-evidence', 'refund-evidence', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatar owner upload" on storage.objects;
create policy "avatar owner upload" on storage.objects for insert to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatar owner update" on storage.objects;
create policy "avatar owner update" on storage.objects for update to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatar owner delete" on storage.objects;
create policy "avatar owner delete" on storage.objects for delete to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "vendor product image upload" on storage.objects;
create policy "vendor product image upload" on storage.objects for insert to authenticated
with check (
  bucket_id = 'product-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.has_role('VENDOR')
);
drop policy if exists "vendor product image update" on storage.objects;
create policy "vendor product image update" on storage.objects for update to authenticated
using (bucket_id = 'product-images' and (storage.foldername(name))[1] = auth.uid()::text and public.has_role('VENDOR'))
with check (bucket_id = 'product-images' and (storage.foldername(name))[1] = auth.uid()::text and public.has_role('VENDOR'));
drop policy if exists "vendor product image delete" on storage.objects;
create policy "vendor product image delete" on storage.objects for delete to authenticated
using (bucket_id = 'product-images' and (storage.foldername(name))[1] = auth.uid()::text and public.has_role('VENDOR'));

drop policy if exists "vendor asset owner upload" on storage.objects;
create policy "vendor asset owner upload" on storage.objects for insert to authenticated
with check (bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = auth.uid()::text and public.has_role('VENDOR'));
drop policy if exists "vendor asset owner update" on storage.objects;
create policy "vendor asset owner update" on storage.objects for update to authenticated
using (bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = auth.uid()::text and public.has_role('VENDOR'))
with check (bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = auth.uid()::text and public.has_role('VENDOR'));
drop policy if exists "vendor asset owner delete" on storage.objects;
create policy "vendor asset owner delete" on storage.objects for delete to authenticated
using (bucket_id = 'vendor-assets' and (storage.foldername(name))[1] = auth.uid()::text and public.has_role('VENDOR'));

drop policy if exists "applicant private document upload" on storage.objects;
create policy "applicant private document upload" on storage.objects for insert to authenticated
with check (
  bucket_id in ('vendor-documents', 'rider-documents')
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.role_applications application
    where application.user_id = auth.uid()
      and application.role = case when bucket_id = 'vendor-documents' then 'VENDOR'::public.app_role else 'RIDER'::public.app_role end
      and application.status in ('Submitted', 'Under review', 'Additional information required', 'Approved')
  )
);
drop policy if exists "private documents owner or staff read" on storage.objects;
create policy "private documents owner or staff read" on storage.objects for select to authenticated
using (
  bucket_id in ('vendor-documents', 'rider-documents', 'delivery-proofs', 'refund-evidence')
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.has_role('ADMIN')
    or public.has_role('SUPER_ADMIN')
  )
);
drop policy if exists "assigned rider proof upload" on storage.objects;
create policy "assigned rider proof upload" on storage.objects for insert to authenticated
with check (
  bucket_id = 'delivery-proofs'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.has_role('RIDER')
  and exists (select 1 from public.deliveries delivery where delivery.rider_id = auth.uid())
);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
      alter publication supabase_realtime add table public.notifications;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'role_applications') then
      alter publication supabase_realtime add table public.role_applications;
    end if;
  end if;
end;
$$;

create index if not exists profiles_county_town_idx on public.profiles(county_code, town_id);
create index if not exists vendors_status_idx on public.vendors(status);
create index if not exists rider_profiles_status_idx on public.rider_profiles(status);
create index if not exists notifications_unread_idx on public.notifications(user_id, created_at desc) where read = false;
