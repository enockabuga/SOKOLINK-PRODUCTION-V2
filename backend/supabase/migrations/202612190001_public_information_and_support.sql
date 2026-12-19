create table public.business_settings (
  setting_key text primary key,
  value jsonb not null default '{}'::jsonb check (jsonb_typeof(value) = 'object'),
  is_public boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id)
);

insert into public.business_settings (setting_key, value, is_public) values
  ('marketplace_identity', '{"name":"SokoLink","description":"Our marketplace connects customers with independent vendors and delivery partners across Kenya, making shopping, selling and delivery more accessible, convenient and transparent.","mission":"To simplify commerce and delivery in Kenya by connecting customers, independent businesses and logistics partners through accessible, reliable and innovative digital technology.","vision":"To become a trusted digital marketplace that empowers businesses, creates economic opportunities and makes products and delivery services more accessible across Kenya.","country":"Kenya","currency":"KES"}'::jsonb, true),
  ('public_contact', '{}'::jsonb, true),
  ('application_links', '{}'::jsonb, true)
on conflict (setting_key) do nothing;

create table public.footer_sections (
  id text primary key,
  title_en text not null,
  title_sw text not null default '',
  display_order integer not null default 0,
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.footer_links (
  id uuid primary key default gen_random_uuid(),
  section_id text not null references public.footer_sections(id) on delete cascade,
  label_en text not null,
  label_sw text not null default '',
  href text not null,
  display_order integer not null default 0,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.social_media_links (
  id uuid primary key default gen_random_uuid(),
  platform text not null unique,
  url text not null,
  is_enabled boolean not null default false,
  display_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.payment_method_settings (
  id text primary key,
  display_name text not null,
  is_enabled boolean not null default false,
  display_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.business_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  partner_type text not null check (partner_type in ('delivery', 'payment', 'business')),
  public_url text,
  is_approved boolean not null default false,
  is_public boolean not null default false,
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.legal_documents (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  title text not null,
  category text not null,
  language text not null check (language in ('en', 'sw')),
  publication_status text not null default 'Draft' check (publication_status in ('Draft', 'Published', 'Archived')),
  current_version_id uuid,
  created_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slug, language),
  check (publication_status <> 'Published' or (approved_by is not null and published_at is not null))
);

create table public.legal_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.legal_documents(id) on delete restrict,
  version text not null,
  content_markdown text not null,
  effective_at date,
  publication_status text not null default 'Draft' check (publication_status in ('Draft', 'Published', 'Archived')),
  created_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (document_id, version),
  check (publication_status <> 'Published' or (approved_by is not null and published_at is not null and effective_at is not null))
);

alter table public.legal_documents
  add constraint legal_documents_current_version_fk
  foreign key (current_version_id) references public.legal_document_versions(id) on delete restrict;

create or replace function public.prevent_published_legal_version_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.publication_status = 'Published' then
    raise exception 'Published legal document versions are immutable; create a new version instead';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger legal_versions_are_immutable
before update or delete on public.legal_document_versions
for each row execute function public.prevent_published_legal_version_mutation();

create table public.legal_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_version_id uuid not null references public.legal_document_versions(id) on delete restrict,
  accepted_role public.app_role not null,
  acceptance_method text not null default 'web',
  accepted_at timestamptz not null default now(),
  unique (user_id, document_version_id, accepted_role)
);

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

  if coalesce(array_length(required_versions, 1), 0) <> 2 then
    raise exception 'Current approved Terms and Privacy documents are required before registration';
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

drop trigger if exists zz_auth_legal_acceptances_on_signup on auth.users;
create trigger zz_auth_legal_acceptances_on_signup
after insert on auth.users
for each row execute function public.record_signup_legal_acceptances();

create table public.cookie_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  consent_token_hash text,
  essential boolean not null default true check (essential),
  functional boolean not null default false,
  analytics boolean not null default false,
  marketing boolean not null default false,
  policy_version text not null,
  consented_at timestamptz not null default now(),
  check (user_id is not null or consent_token_hash is not null)
);

create table public.help_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title_en text not null,
  title_sw text not null default '',
  display_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.help_articles (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.help_categories(id) on delete restrict,
  slug text not null unique,
  title_en text not null,
  title_sw text not null default '',
  content_en text not null,
  content_sw text not null default '',
  publication_status text not null default 'Draft' check (publication_status in ('Draft', 'Published', 'Archived')),
  created_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create table public.faq_items (
  id uuid primary key default gen_random_uuid(),
  question_en text not null,
  question_sw text not null default '',
  answer_en text not null,
  answer_sw text not null default '',
  category text not null,
  display_order integer not null default 0,
  is_published boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_reference text not null unique default ('SL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null,
  subject text not null,
  status text not null default 'Open' check (status in ('Open', 'Assigned', 'In progress', 'Awaiting customer response', 'Escalated', 'Resolved', 'Closed')),
  priority text not null default 'Normal' check (priority in ('Low', 'Normal', 'High', 'Urgent')),
  assigned_to uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);

create or replace function public.normalize_customer_support_ticket()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.role() = 'authenticated'
    and not public.has_role('ADMIN')
    and not public.has_role('SUPER_ADMIN') then
    if auth.uid() is null then
      raise exception 'Authentication required';
    end if;
    new.user_id := auth.uid();
    new.status := 'Open';
    new.priority := 'Normal';
    new.assigned_to := null;
    new.closed_at := null;
  end if;
  return new;
end;
$$;

create trigger normalize_customer_support_ticket
before insert on public.support_tickets
for each row execute function public.normalize_customer_support_ticket();

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete restrict,
  body text not null check (length(body) between 1 and 10000),
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.support_attachments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  message_id uuid references public.support_messages(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  content_type text not null,
  byte_size bigint not null check (byte_size between 1 and 10485760),
  uploaded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  request_reference text not null unique default ('PR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  user_id uuid references public.profiles(id) on delete set null,
  email text not null,
  request_type text not null check (request_type in ('access', 'correction', 'deletion', 'objection', 'withdrawal', 'other')),
  details text not null check (length(details) between 10 and 10000),
  status text not null default 'Open' check (status in ('Open', 'In progress', 'Resolved', 'Closed')),
  created_at timestamptz not null default now()
);

create table public.contact_submissions (
  id uuid primary key default gen_random_uuid(),
  ticket_reference text not null unique default ('CS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  full_name text not null,
  email text not null,
  phone text,
  category text not null,
  order_reference text,
  subject text not null,
  message text not null,
  status text not null default 'Open' check (status in ('Open', 'Assigned', 'In progress', 'Resolved', 'Closed')),
  created_at timestamptz not null default now()
);

create table public.public_form_rate_limits (
  key_hash text not null,
  window_start timestamptz not null,
  request_count integer not null default 1,
  primary key (key_hash, window_start)
);

create unique index cookie_consents_token_unique_idx on public.cookie_consents (consent_token_hash);
create index legal_versions_public_idx on public.legal_document_versions (document_id, publication_status, effective_at desc);
create index help_articles_public_idx on public.help_articles (category_id, publication_status, updated_at desc);
create index faq_items_public_idx on public.faq_items (is_published, category, display_order);
create index support_tickets_user_idx on public.support_tickets (user_id, updated_at desc);
create index support_tickets_queue_idx on public.support_tickets (status, priority, created_at desc);
create index support_messages_ticket_idx on public.support_messages (ticket_id, created_at);
create index privacy_requests_status_idx on public.privacy_requests (status, created_at);
create index contact_submissions_status_idx on public.contact_submissions (status, created_at);

create or replace function public.consume_public_form_rate_limit(p_key_hash text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  bucket timestamptz;
  total integer;
begin
  if auth.role() <> 'service_role' or length(p_key_hash) <> 64 or p_limit < 1 or p_window_seconds < 1 then
    raise exception 'Invalid rate limit request';
  end if;
  bucket := to_timestamp(floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds);
  insert into public.public_form_rate_limits (key_hash, window_start)
  values (p_key_hash, bucket)
  on conflict (key_hash, window_start)
  do update set request_count = public.public_form_rate_limits.request_count + 1
  returning request_count into total;
  return total <= p_limit;
end;
$$;

create or replace function public.create_contact_submission(
  p_full_name text,
  p_email text,
  p_phone text,
  p_category text,
  p_order_reference text,
  p_subject text,
  p_message text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  reference text;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Service role required';
  end if;
  insert into public.contact_submissions (full_name, email, phone, category, order_reference, subject, message)
  values (p_full_name, p_email, nullif(p_phone, ''), p_category, nullif(p_order_reference, ''), p_subject, p_message)
  returning ticket_reference into reference;
  if not exists (
    select 1 from public.user_roles
    where role in ('ADMIN', 'SUPER_ADMIN') and approved = true
  ) then
    raise exception 'No authorized support recipient is configured';
  end if;
  insert into public.notifications (user_id, title, body)
  select roles.user_id, 'New support enquiry', 'A new enquiry is ready for authorized support review. Reference: ' || reference
  from public.user_roles roles
  where roles.role in ('ADMIN', 'SUPER_ADMIN') and roles.approved = true;
  return reference;
end;
$$;

create or replace function public.create_privacy_request(
  p_email text,
  p_request_type text,
  p_details text,
  p_user_id uuid
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  reference text;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Service role required';
  end if;
  insert into public.privacy_requests (email, request_type, details, user_id)
  values (p_email, p_request_type, p_details, p_user_id)
  returning request_reference into reference;
  if not exists (
    select 1 from public.user_roles
    where role in ('ADMIN', 'SUPER_ADMIN') and approved = true
  ) then
    raise exception 'No authorized privacy recipient is configured';
  end if;
  insert into public.notifications (user_id, title, body)
  select roles.user_id, 'New privacy request', 'A privacy request is ready for authorized review. Reference: ' || reference
  from public.user_roles roles
  where roles.role in ('ADMIN', 'SUPER_ADMIN') and roles.approved = true;
  return reference;
end;
$$;

create or replace function public.record_cookie_consent(
  p_token_hash text,
  p_user_id uuid,
  p_functional boolean,
  p_analytics boolean,
  p_marketing boolean,
  p_policy_version text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() <> 'service_role' or length(p_token_hash) <> 64 or p_policy_version <> 'v1' then
    raise exception 'Invalid cookie consent record';
  end if;
  insert into public.cookie_consents (
    user_id, consent_token_hash, essential, functional, analytics, marketing, policy_version, consented_at
  )
  values (p_user_id, p_token_hash, true, p_functional, p_analytics, p_marketing, p_policy_version, now())
  on conflict (consent_token_hash)
  do update set
    user_id = excluded.user_id,
    essential = true,
    functional = excluded.functional,
    analytics = excluded.analytics,
    marketing = excluded.marketing,
    policy_version = excluded.policy_version,
    consented_at = now();
end;
$$;

create or replace function public.save_legal_document_version(
  p_slug text,
  p_title text,
  p_category text,
  p_language text,
  p_version text,
  p_content text,
  p_effective_at date,
  p_publish boolean,
  p_confirm_approval boolean
)
returns table (document_id uuid, version_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  doc_id uuid;
  version_id_value uuid;
begin
  if auth.uid() is null or not public.has_role('SUPER_ADMIN') then
    raise exception 'Super Administrator access is required';
  end if;
  if p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or length(p_title) not between 3 and 160
    or length(p_category) not between 2 and 80
    or p_language not in ('en', 'sw')
    or length(p_version) not between 1 and 32
    or length(p_content) not between 20 and 100000 then
    raise exception 'Legal document details are invalid';
  end if;
  if p_publish and (not p_confirm_approval or p_effective_at is null) then
    raise exception 'Publication requires explicit approval and an effective date';
  end if;

  select id into doc_id from public.legal_documents where slug = p_slug and language = p_language for update;
  if doc_id is null then
    insert into public.legal_documents (slug, title, category, language, created_by)
    values (p_slug, p_title, p_category, p_language, auth.uid())
    returning id into doc_id;
  else
    update public.legal_documents
    set title = p_title, category = p_category, language = p_language, updated_at = now()
    where id = doc_id and (publication_status <> 'Published' or p_publish);
  end if;

  insert into public.legal_document_versions (
    document_id, version, content_markdown, effective_at, publication_status,
    created_by, approved_by, published_at
  )
  values (
    doc_id, p_version, p_content, p_effective_at,
    case when p_publish then 'Published' else 'Draft' end,
    auth.uid(),
    case when p_publish then auth.uid() else null end,
    case when p_publish then now() else null end
  )
  returning id into version_id_value;

  if p_publish then
    update public.legal_documents
    set current_version_id = version_id_value,
        publication_status = 'Published',
        approved_by = auth.uid(),
        published_at = now(),
        updated_at = now()
    where id = doc_id;
  elsif (select current_version_id from public.legal_documents where id = doc_id) is null then
    update public.legal_documents
    set current_version_id = version_id_value, updated_at = now()
    where id = doc_id;
  end if;
  return query select doc_id, version_id_value;
end;
$$;

create or replace function public.audit_marketplace_management_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  row_data jsonb;
  entity_key text;
begin
  row_data := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  entity_key := coalesce(row_data->>'setting_key', row_data->>'slug', row_data->>'id', row_data->>'platform', row_data->>'section_id');
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'management.' || lower(tg_op), tg_table_name, entity_key, jsonb_build_object('recorded_at', now()));
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.open_support_ticket(p_category text, p_subject text, p_body text)
returns table (ticket_id uuid, ticket_reference text)
language plpgsql
security definer
set search_path = public
as $$
declare
  created_ticket public.support_tickets%rowtype;
begin
  if auth.uid() is null
    or length(trim(p_category)) not between 2 and 80
    or length(trim(p_subject)) not between 3 and 160
    or length(trim(p_body)) not between 10 and 10000 then
    raise exception 'Valid authenticated ticket details are required';
  end if;
  insert into public.support_tickets (user_id, category, subject)
  values (auth.uid(), trim(p_category), trim(p_subject))
  returning * into created_ticket;
  insert into public.support_messages (ticket_id, sender_id, body)
  values (created_ticket.id, auth.uid(), trim(p_body));
  return query select created_ticket.id, created_ticket.ticket_reference;
end;
$$;

create or replace function public.close_own_resolved_ticket(p_ticket_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  update public.support_tickets
  set status = 'Closed', closed_at = now(), updated_at = now()
  where id = p_ticket_id and user_id = auth.uid() and status = 'Resolved';
  return found;
end;
$$;

create or replace function public.reopen_own_support_ticket(p_ticket_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  update public.support_tickets
  set status = 'Open', closed_at = null, updated_at = now()
  where id = p_ticket_id and user_id = auth.uid() and status = 'Closed';
  return found;
end;
$$;

revoke all on function public.consume_public_form_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_public_form_rate_limit(text, integer, integer) to service_role;
revoke all on function public.create_contact_submission(text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_contact_submission(text, text, text, text, text, text, text) to service_role;
revoke all on function public.create_privacy_request(text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.create_privacy_request(text, text, text, uuid) to service_role;
revoke all on function public.record_cookie_consent(text, uuid, boolean, boolean, boolean, text) from public, anon, authenticated;
grant execute on function public.record_cookie_consent(text, uuid, boolean, boolean, boolean, text) to service_role;
revoke all on function public.save_legal_document_version(text, text, text, text, text, text, date, boolean, boolean) from public, anon;
grant execute on function public.save_legal_document_version(text, text, text, text, text, text, date, boolean, boolean) to authenticated;
revoke all on function public.open_support_ticket(text, text, text) from public, anon;
grant execute on function public.open_support_ticket(text, text, text) to authenticated;
revoke all on function public.close_own_resolved_ticket(uuid) from public, anon;
grant execute on function public.close_own_resolved_ticket(uuid) to authenticated;
revoke all on function public.reopen_own_support_ticket(uuid) from public, anon;
grant execute on function public.reopen_own_support_ticket(uuid) to authenticated;

alter table public.business_settings enable row level security;
alter table public.footer_sections enable row level security;
alter table public.footer_links enable row level security;
alter table public.social_media_links enable row level security;
alter table public.payment_method_settings enable row level security;
alter table public.business_partners enable row level security;
alter table public.legal_documents enable row level security;
alter table public.legal_document_versions enable row level security;
alter table public.legal_acceptances enable row level security;
alter table public.cookie_consents enable row level security;
alter table public.help_categories enable row level security;
alter table public.help_articles enable row level security;
alter table public.faq_items enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
alter table public.support_attachments enable row level security;
alter table public.privacy_requests enable row level security;
alter table public.contact_submissions enable row level security;
alter table public.public_form_rate_limits enable row level security;

create trigger audit_business_settings after insert or update or delete on public.business_settings
for each row execute function public.audit_marketplace_management_change();
create trigger audit_footer_sections after insert or update or delete on public.footer_sections
for each row execute function public.audit_marketplace_management_change();
create trigger audit_footer_links after insert or update or delete on public.footer_links
for each row execute function public.audit_marketplace_management_change();
create trigger audit_social_media_links after insert or update or delete on public.social_media_links
for each row execute function public.audit_marketplace_management_change();
create trigger audit_payment_method_settings after insert or update or delete on public.payment_method_settings
for each row execute function public.audit_marketplace_management_change();
create trigger audit_business_partners after insert or update or delete on public.business_partners
for each row execute function public.audit_marketplace_management_change();
create trigger audit_legal_documents after insert or update or delete on public.legal_documents
for each row execute function public.audit_marketplace_management_change();
create trigger audit_legal_versions after insert or update or delete on public.legal_document_versions
for each row execute function public.audit_marketplace_management_change();
create trigger audit_support_tickets after insert or update or delete on public.support_tickets
for each row execute function public.audit_marketplace_management_change();
create trigger audit_support_messages after insert or update or delete on public.support_messages
for each row execute function public.audit_marketplace_management_change();

create policy "public business settings read" on public.business_settings
for select using (is_public or public.has_role('SUPER_ADMIN'));
create policy "super admin business settings manage" on public.business_settings
for all using (public.has_role('SUPER_ADMIN')) with check (public.has_role('SUPER_ADMIN'));

create policy "enabled footer sections public read" on public.footer_sections
for select using (is_enabled or public.has_role('SUPER_ADMIN'));
create policy "super admin footer sections manage" on public.footer_sections
for all using (public.has_role('SUPER_ADMIN')) with check (public.has_role('SUPER_ADMIN'));
create policy "enabled footer links public read" on public.footer_links
for select using (is_enabled or public.has_role('SUPER_ADMIN'));
create policy "super admin footer links manage" on public.footer_links
for all using (public.has_role('SUPER_ADMIN')) with check (public.has_role('SUPER_ADMIN'));

create policy "enabled social links public read" on public.social_media_links
for select using (is_enabled or public.has_role('SUPER_ADMIN'));
create policy "super admin social links manage" on public.social_media_links
for all using (public.has_role('SUPER_ADMIN')) with check (public.has_role('SUPER_ADMIN'));
create policy "enabled payment settings public read" on public.payment_method_settings
for select using (is_enabled or public.has_role('SUPER_ADMIN'));
create policy "super admin payment settings manage" on public.payment_method_settings
for all using (public.has_role('SUPER_ADMIN')) with check (public.has_role('SUPER_ADMIN'));
create policy "approved partners public read" on public.business_partners
for select using ((is_approved and is_public) or public.has_role('SUPER_ADMIN'));
create policy "super admin partners manage" on public.business_partners
for all using (public.has_role('SUPER_ADMIN')) with check (public.has_role('SUPER_ADMIN'));

create policy "published legal documents public read" on public.legal_documents
for select using (
  (
    publication_status = 'Published'
    and approved_by is not null
    and published_at is not null
    and current_version_id is not null
    and exists (
      select 1 from public.legal_document_versions version
      where version.id = current_version_id
        and version.publication_status = 'Published'
        and version.approved_by is not null
        and version.published_at is not null
        and version.effective_at <= current_date
    )
  )
  or public.has_role('SUPER_ADMIN')
);
create policy "super admin legal documents manage" on public.legal_documents
for all using (public.has_role('SUPER_ADMIN')) with check (public.has_role('SUPER_ADMIN'));
create policy "published legal versions public read" on public.legal_document_versions
for select using ((publication_status = 'Published' and approved_by is not null and published_at is not null and effective_at <= current_date) or public.has_role('SUPER_ADMIN'));
create policy "super admin legal versions manage" on public.legal_document_versions
for all using (public.has_role('SUPER_ADMIN')) with check (public.has_role('SUPER_ADMIN'));

create policy "legal acceptances own read" on public.legal_acceptances
for select using (user_id = auth.uid() or public.has_role('SUPER_ADMIN'));
create policy "legal acceptances own insert" on public.legal_acceptances
for insert with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.legal_document_versions version
    join public.legal_documents document on document.id = version.document_id
    where version.id = document_version_id
      and version.publication_status = 'Published'
      and document.publication_status = 'Published'
      and version.approved_by is not null
      and version.effective_at <= current_date
  )
);

create policy "cookie consent own read" on public.cookie_consents
for select using (user_id = auth.uid() or public.has_role('SUPER_ADMIN'));
create policy "cookie consent own insert" on public.cookie_consents
for insert with check (user_id = auth.uid());
create policy "cookie consent own update" on public.cookie_consents
for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "published help categories public read" on public.help_categories
for select using (is_published or public.has_role('SUPER_ADMIN'));
create policy "super admin help categories manage" on public.help_categories
for all using (public.has_role('SUPER_ADMIN')) with check (public.has_role('SUPER_ADMIN'));
create policy "published help articles public read" on public.help_articles
for select using ((publication_status = 'Published' and published_at is not null) or public.has_role('SUPER_ADMIN'));
create policy "super admin help articles manage" on public.help_articles
for all using (public.has_role('SUPER_ADMIN')) with check (public.has_role('SUPER_ADMIN'));
create policy "published faq public read" on public.faq_items
for select using (is_published or public.has_role('SUPER_ADMIN'));
create policy "super admin faq manage" on public.faq_items
for all using (public.has_role('SUPER_ADMIN')) with check (public.has_role('SUPER_ADMIN'));

create policy "support tickets own read" on public.support_tickets
for select using (user_id = auth.uid() or public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
create policy "support tickets own create" on public.support_tickets
for insert with check (user_id = auth.uid());
create policy "support tickets staff update" on public.support_tickets
for update using (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'))
with check (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
create policy "support messages visible to owner and staff" on public.support_messages
for select using (
  public.has_role('ADMIN') or public.has_role('SUPER_ADMIN')
  or (
    is_internal = false
    and exists (select 1 from public.support_tickets ticket where ticket.id = ticket_id and ticket.user_id = auth.uid())
  )
);
create policy "support message owner reply" on public.support_messages
for insert with check (
  sender_id = auth.uid()
  and is_internal = false
  and exists (
    select 1 from public.support_tickets ticket
    where ticket.id = ticket_id and ticket.user_id = auth.uid()
      and ticket.status not in ('Resolved', 'Closed')
  )
);
create policy "support message staff reply" on public.support_messages
for insert with check (
  sender_id = auth.uid()
  and (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'))
);
create policy "support attachments ticket owner or staff read" on public.support_attachments
for select using (
  public.has_role('ADMIN') or public.has_role('SUPER_ADMIN')
  or exists (select 1 from public.support_tickets ticket where ticket.id = ticket_id and ticket.user_id = auth.uid())
);
create policy "support attachment ticket owner upload" on public.support_attachments
for insert with check (
  uploaded_by = auth.uid()
  and storage_path like ticket_id::text || '/%'
  and exists (select 1 from public.support_tickets ticket where ticket.id = ticket_id and ticket.user_id = auth.uid())
);

create policy "privacy requests staff read" on public.privacy_requests
for select using (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
create policy "contact submissions staff read" on public.contact_submissions
for select using (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support-attachments', 'support-attachments', false, 10485760, array['image/jpeg','image/png','application/pdf','text/plain'])
on conflict (id) do update
set public = false, file_size_limit = 10485760, allowed_mime_types = excluded.allowed_mime_types;

create policy "support attachment owner or staff read" on storage.objects
for select using (
  bucket_id = 'support-attachments'
  and (
    public.has_role('ADMIN') or public.has_role('SUPER_ADMIN')
    or exists (
      select 1 from public.support_tickets ticket
      where ticket.id::text = (storage.foldername(name))[1]
        and ticket.user_id = auth.uid()
    )
  )
);
create policy "support attachment ticket owner upload" on storage.objects
for insert with check (
  bucket_id = 'support-attachments'
  and exists (
    select 1 from public.support_tickets ticket
    where ticket.id::text = (storage.foldername(name))[1]
      and ticket.user_id = auth.uid()
  )
);
