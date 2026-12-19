create type public.app_role as enum ('CUSTOMER','VENDOR','RIDER','ADMIN','SUPER_ADMIN');
create type public.application_status as enum ('Draft','Submitted','Under review','Additional information required','Approved','Rejected','Suspended','Revoked');
create type public.order_status as enum ('Draft','Pending payment','Paid','Vendor confirmed','Packed','Assigned','Picked up','In transit','Delivered','Cancelled','Refunded');
create type public.payment_status as enum ('Initiated','Pending','Succeeded','Failed','Refunded');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  locale text not null default 'en',
  created_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.app_role not null,
  approved boolean not null default false,
  granted_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table public.role_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.app_role not null check (role in ('VENDOR','RIDER')),
  status public.application_status not null default 'Draft',
  payload jsonb not null default '{}'::jsonb,
  reviewed_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.counties (
  code integer primary key,
  name text not null unique
);

create table public.towns (
  id uuid primary key default gen_random_uuid(),
  county_code integer not null references public.counties(code),
  name text not null,
  latitude double precision,
  longitude double precision,
  unique (county_code, name)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  active boolean not null default true
);

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  name text not null,
  slug text not null unique,
  status public.application_status not null default 'Submitted',
  commission_basis_points integer not null default 700 check (commission_basis_points between 0 and 5000)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  category_id uuid references public.categories(id),
  name text not null,
  slug text not null unique,
  description text,
  price_kes integer not null check (price_kes >= 0),
  stock integer not null default 0 check (stock >= 0),
  published boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id),
  status public.order_status not null default 'Draft',
  subtotal_kes integer not null default 0,
  delivery_fee_kes integer not null default 0,
  total_kes integer not null default 0,
  delivery_address jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  vendor_id uuid not null references public.vendors(id),
  quantity integer not null check (quantity > 0),
  unit_price_kes integer not null check (unit_price_kes >= 0),
  unique(order_id, product_id)
);

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id),
  rider_id uuid references public.profiles(id),
  status text not null default 'Pending',
  pickup_lat double precision,
  pickup_lng double precision,
  dropoff_lat double precision,
  dropoff_lng double precision,
  assigned_at timestamptz,
  delivered_at timestamptz
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id),
  provider text not null,
  provider_reference text,
  status public.payment_status not null default 'Initiated',
  amount_kes integer not null check (amount_kes >= 0),
  raw_callback jsonb,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id),
  account text not null,
  debit_kes integer not null default 0 check (debit_kes >= 0),
  credit_kes integer not null default 0 check (credit_kes >= 0),
  memo text,
  created_at timestamptz not null default now(),
  check (debit_kes = 0 or credit_kes = 0)
);

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  payee_id uuid not null references public.profiles(id),
  kind text not null check (kind in ('Vendor','Rider','Refund')),
  amount_kes integer not null check (amount_kes >= 0),
  status text not null default 'Pending',
  idempotency_key text unique not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.fraud_flags (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id text not null,
  reason text not null,
  severity text not null check (severity in ('Low','Medium','High','Critical')),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.has_role(required_role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = required_role and approved = true
  );
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name','Marketplace Customer'), new.phone);
  insert into public.user_roles(user_id, role, approved) values (new.id, 'CUSTOMER', true);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.role_applications enable row level security;
alter table public.vendors enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.deliveries enable row level security;
alter table public.payments enable row level security;
alter table public.settlements enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.fraud_flags enable row level security;

create policy "profiles read own" on public.profiles for select using (id = auth.uid() or public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
create policy "profiles update own" on public.profiles for update using (id = auth.uid());
create policy "roles read own" on public.user_roles for select using (user_id = auth.uid() or public.has_role('SUPER_ADMIN'));
create policy "applications own" on public.role_applications for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "products public" on public.products for select using (published = true and deleted_at is null);
create policy "vendor owns products" on public.products for all using (exists (select 1 from public.vendors v where v.id = vendor_id and v.user_id = auth.uid()));
create policy "orders own" on public.orders for all using (customer_id = auth.uid());
create policy "order items customer" on public.order_items for select using (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
create policy "deliveries rider or customer" on public.deliveries for select using (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()) or rider_id = auth.uid());
create policy "notifications own" on public.notifications for all using (user_id = auth.uid());
create policy "settlements own" on public.settlements for select using (payee_id = auth.uid());
create policy "audit admin read" on public.audit_logs for select using (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
create policy "fraud admin read" on public.fraud_flags for select using (public.has_role('ADMIN') or public.has_role('SUPER_ADMIN'));
