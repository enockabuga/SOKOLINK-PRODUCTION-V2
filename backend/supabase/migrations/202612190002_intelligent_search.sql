create extension if not exists pg_trgm;
create extension if not exists pgcrypto;

alter table public.products
  add column if not exists brand text not null default '',
  add column if not exists subcategory text not null default '',
  add column if not exists search_keywords text[] not null default '{}',
  add column if not exists kiswahili_keywords text[] not null default '{}',
  add column if not exists attributes jsonb not null default '{}'::jsonb,
  add column if not exists image_url text,
  add column if not exists discounted_price_kes integer,
  add column if not exists rating numeric(3,2) not null default 0,
  add column if not exists popularity_count integer not null default 0;

alter table public.vendors
  add column if not exists logo_url text,
  add column if not exists county text not null default '',
  add column if not exists town text not null default '',
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists rating numeric(3,2) not null default 0,
  add column if not exists delivery_counties text[] not null default '{}';

alter table public.categories
  add column if not exists name_sw text not null default '',
  add column if not exists icon text not null default 'bi-grid';

create table if not exists public.search_synonyms (
  term text primary key,
  synonyms text[] not null default '{}',
  is_published boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.featured_searches (
  term text primary key,
  term_sw text not null default '',
  display_order integer not null default 0,
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.search_events (
  id uuid primary key default gen_random_uuid(),
  normalized_query text not null,
  result_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists products_public_search_idx
  on public.products (published, deleted_at, stock);
create index if not exists products_name_trgm_idx
  on public.products using gin (name gin_trgm_ops);
create index if not exists products_description_trgm_idx
  on public.products using gin (description gin_trgm_ops);
create index if not exists products_brand_trgm_idx
  on public.products using gin (brand gin_trgm_ops);
create index if not exists products_search_vector_idx
  on public.products using gin (
    to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(description,'') || ' ' || coalesce(brand,'') || ' ' || coalesce(subcategory,'') || ' ' || array_to_string(search_keywords,' ') || ' ' || array_to_string(kiswahili_keywords,' '))
  );
create index if not exists vendors_name_trgm_idx
  on public.vendors using gin (name gin_trgm_ops);
create index if not exists categories_name_trgm_idx
  on public.categories using gin (name gin_trgm_ops);

alter table public.search_synonyms enable row level security;
alter table public.featured_searches enable row level security;
alter table public.search_events enable row level security;

drop policy if exists "published search synonyms read" on public.search_synonyms;
create policy "published search synonyms read" on public.search_synonyms
for select using (is_published);

drop policy if exists "enabled featured searches read" on public.featured_searches;
create policy "enabled featured searches read" on public.featured_searches
for select using (is_enabled);

drop policy if exists "search events insert anon" on public.search_events;
create policy "search events insert anon" on public.search_events
for insert with check (length(normalized_query) between 1 and 160);

insert into public.featured_searches (term, term_sw, display_order) values
  ('Electronics','Elektroniki',1),
  ('Smartphones','Simu za kisasa',2),
  ('Groceries','Mboga na vyakula',3),
  ('Laptops','Kompyuta mpakato',4),
  ('Home and Living','Nyumbani na maisha',5),
  ('Furniture','Samani',6),
  ('Poultry Products','Bidhaa za kuku',7),
  ('Auto Spares','Vipuri vya magari',8)
on conflict (term) do update set term_sw = excluded.term_sw, display_order = excluded.display_order;

create or replace function public.search_autocomplete(p_query text, p_limit integer default 8)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  normalized text := lower(btrim(p_query));
  result jsonb;
begin
  if length(normalized) < 1 or length(normalized) > 160 then
    return jsonb_build_object('terms', '[]'::jsonb, 'products', '[]'::jsonb, 'categories', '[]'::jsonb, 'vendors', '[]'::jsonb);
  end if;
  p_limit := greatest(1, least(coalesce(p_limit, 8), 12));

  select jsonb_build_object(
    'terms',
      coalesce((
        select jsonb_agg(term order by exactity desc, prefix desc, term)
        from (
          select distinct normalized as term,
                 1 as exactity,
                 1 as prefix
          union all
          select term, 0, 1
          from public.featured_searches
          where is_enabled and (
            lower(term) like normalized || '%' or lower(term_sw) like normalized || '%'
          )
          limit p_limit
        ) suggestions
      ), '[]'::jsonb),
    'products',
      coalesce((
        select jsonb_agg(to_jsonb(row) order by stock desc, rank desc)
        from (
          select product.id::text, product.name, product.slug,
                 product.price_kes as price, product.discounted_price_kes as discounted_price,
                 product.stock, product.brand, product.image_url as image,
                 product.rating,
                 vendor.name as vendor_name, vendor.slug as vendor_slug,
                 vendor.county, vendor.town,
                 category.name as category_name, category.slug as category_slug,
                 (
                   case when lower(product.name) = normalized then 100
                        when lower(product.name) like normalized || '%' then 90
                        when lower(product.name) like '%' || normalized || '%' then 70
                        else greatest(similarity(lower(product.name), normalized) * 100,
                                      similarity(coalesce(product.description,''), normalized) * 70)
                   end
                 ) as rank
          from public.products product
          join public.vendors vendor on vendor.id = product.vendor_id
          join public.categories category on category.id = product.category_id
          where product.published and product.deleted_at is null
            and vendor.status = 'Approved'
            and category.active
            and product.stock > 0
            and (
              lower(product.name) like '%' || normalized || '%'
              or lower(coalesce(product.description,'')) like '%' || normalized || '%'
              or lower(coalesce(product.brand,'')) like '%' || normalized || '%'
              or lower(coalesce(product.subcategory,'')) like '%' || normalized || '%'
              or exists (select 1 from unnest(product.search_keywords || product.kiswahili_keywords) keyword
                         where lower(keyword) like '%' || normalized || '%')
              or similarity(lower(product.name), normalized) >= 0.24
            )
          order by rank desc
          limit p_limit
        ) row
      ), '[]'::jsonb),
    'categories',
      coalesce((
        select jsonb_agg(to_jsonb(category) order by exactity desc, prefix desc)
        from (
          select category.id::text, category.name, category.name_sw, category.slug, category.icon,
                 case when lower(category.name) = normalized then 2
                      when lower(category.name) like normalized || '%' then 1
                      else 0 end as exactity,
                 case when lower(category.name) like normalized || '%' then 1 else 0 end as prefix
          from public.categories category
          where category.active
            and (lower(category.name) like '%' || normalized || '%' or lower(category.name_sw) like '%' || normalized || '%' or similarity(lower(category.name), normalized) >= 0.25)
          order by exactity desc, similarity(lower(category.name), normalized) desc
          limit p_limit
        ) category
      ), '[]'::jsonb),
    'vendors',
      coalesce((
        select jsonb_agg(to_jsonb(row) order by prefix desc, rank desc)
        from (
          select vendor.id::text, vendor.name, vendor.slug, vendor.logo_url as logo,
                 vendor.county, vendor.town, vendor.rating,
                 case when lower(vendor.name) like normalized || '%' then 1 else 0 end as prefix,
                 similarity(lower(vendor.name), normalized) as rank
          from public.vendors vendor
          where vendor.status = 'Approved'
            and (
              lower(vendor.name) like '%' || normalized || '%'
              or similarity(lower(vendor.name), normalized) >= 0.24
            )
          order by prefix desc, rank desc
          limit p_limit
        ) row
      ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke all on function public.search_autocomplete(text, integer) from public, anon;
grant execute on function public.search_autocomplete(text, integer) to anon, authenticated;

create or replace function public.search_products(
  p_query text default '',
  p_category text default '',
  p_subcategory text default '',
  p_brand text default '',
  p_county text default '',
  p_town text default '',
  p_min_price integer default 0,
  p_max_price integer default 2147483647,
  p_sort text default 'relevance',
  p_page integer default 1,
  p_page_size integer default 24
)
returns table (
  id text, name text, slug text, description text, price integer, discounted_price integer,
  stock integer, brand text, subcategory text, image text, rating numeric,
  vendor_name text, vendor_slug text, county text, town text, category_name text, category_slug text,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  normalized text := lower(btrim(p_query));
  page_number integer := greatest(coalesce(p_page, 1), 1);
  page_size integer := greatest(1, least(coalesce(p_page_size, 24), 48));
begin
  return query
  with matches as (
    select product.id::text as id, product.name, product.slug, product.description,
           product.price_kes as price, product.discounted_price_kes as discounted_price,
           product.stock, product.brand, product.subcategory,
           product.image_url as image, product.rating,
           vendor.name as vendor_name, vendor.slug as vendor_slug,
           vendor.county, vendor.town,
           category.name as category_name, category.slug as category_slug,
           (
             case when normalized = '' then 10
                  when lower(product.name) = normalized then 100
                  when lower(product.name) like normalized || '%' then 90
                  when lower(product.name) like '%' || normalized || '%' then 70
                  else greatest(similarity(lower(product.name), normalized) * 100,
                                similarity(coalesce(product.description,''), normalized) * 70)
             end
           ) as rank
    from public.products product
    join public.vendors vendor on vendor.id = product.vendor_id
    join public.categories category on category.id = product.category_id
    where product.published and product.deleted_at is null and product.stock >= 0
      and vendor.status = 'Approved' and category.active
      and (normalized = '' or
           lower(product.name) like '%' || normalized || '%'
           or lower(coalesce(product.description,'')) like '%' || normalized || '%'
           or lower(coalesce(product.brand,'')) like '%' || normalized || '%'
           or lower(coalesce(product.subcategory,'')) like '%' || normalized || '%'
           or lower(category.name) like '%' || normalized || '%'
           or lower(vendor.name) like '%' || normalized || '%'
           or exists (select 1 from unnest(product.search_keywords || product.kiswahili_keywords) keyword where lower(keyword) like '%' || normalized || '%')
           or similarity(lower(product.name), normalized) >= 0.24)
      and (p_category = '' or lower(category.slug) = lower(p_category) or lower(category.name) = lower(p_category))
      and (p_subcategory = '' or lower(product.subcategory) = lower(p_subcategory))
      and (p_brand = '' or lower(product.brand) = lower(p_brand))
      and (p_county = '' or lower(vendor.county) = lower(p_county))
      and (p_town = '' or lower(vendor.town) = lower(p_town))
      and coalesce(product.discounted_price_kes, product.price_kes) between greatest(coalesce(p_min_price,0),0) and least(coalesce(p_max_price,2147483647),2147483647)
  ),
  counted as (select count(*) as amount from matches)
  select matches.id, matches.name, matches.slug, matches.description, matches.price,
         matches.discounted_price, matches.stock, matches.brand, matches.subcategory,
         matches.image, matches.rating, matches.vendor_name, matches.vendor_slug,
         matches.county, matches.town, matches.category_name, matches.category_slug,
         counted.amount
  from matches cross join counted
  order by
    case when p_sort = 'price-low' then coalesce(matches.discounted_price, matches.price) end asc,
    case when p_sort = 'price-high' then coalesce(matches.discounted_price, matches.price) end desc,
    case when p_sort = 'rating' then matches.rating end desc,
    case when p_sort = 'newest' then matches.id end desc,
    case when p_sort not in ('price-low','price-high','rating','newest') then matches.rank end desc
  offset (page_number - 1) * page_size
  limit page_size;
end;
$$;

revoke all on function public.search_products(text,text,text,text,text,text,integer,integer,text,integer,integer) from public, anon;
grant execute on function public.search_products(text,text,text,text,text,text,integer,integer,text,integer,integer) to anon, authenticated;

create or replace function public.get_trending_searches(p_limit integer default 8)
returns table(term text, term_sw text)
language sql
stable
security definer
set search_path = public
as $$
  select featured.term, featured.term_sw
  from public.featured_searches featured
  where featured.is_enabled
  order by featured.display_order
  limit greatest(1, least(coalesce(p_limit,8),16));
$$;

revoke all on function public.get_trending_searches(integer) from public, anon;
grant execute on function public.get_trending_searches(integer) to anon, authenticated;

create or replace function public.search_categories(p_query text default '', p_limit integer default 8)
returns table(id text, name text, name_sw text, slug text, icon text)
language sql
stable
security definer
set search_path = public
as $$
  select category.id::text, category.name, category.name_sw, category.slug, category.icon
  from public.categories category
  where category.active
    and (
      btrim(p_query) = ''
      or lower(category.name) like '%' || lower(btrim(p_query)) || '%'
      or lower(category.name_sw) like '%' || lower(btrim(p_query)) || '%'
      or similarity(lower(category.name), lower(btrim(p_query))) >= 0.24
    )
  order by
    case when lower(category.name) = lower(btrim(p_query)) then 3
         when lower(category.name) like lower(btrim(p_query)) || '%' then 2
         else 1 end desc,
    category.name
  limit greatest(1, least(coalesce(p_limit,8),24));
$$;

revoke all on function public.search_categories(text, integer) from public, anon;
grant execute on function public.search_categories(text, integer) to anon, authenticated;

create or replace function public.search_vendors(p_query text default '', p_limit integer default 8)
returns table(id text, name text, slug text, logo text, county text, town text, rating numeric)
language sql
stable
security definer
set search_path = public
as $$
  select vendor.id::text, vendor.name, vendor.slug, vendor.logo_url,
         vendor.county, vendor.town, vendor.rating
  from public.vendors vendor
  where vendor.status = 'Approved'
    and (
      btrim(p_query) = ''
      or lower(vendor.name) like '%' || lower(btrim(p_query)) || '%'
      or similarity(lower(vendor.name), lower(btrim(p_query))) >= 0.24
    )
  order by
    case when lower(vendor.name) = lower(btrim(p_query)) then 3
         when lower(vendor.name) like lower(btrim(p_query)) || '%' then 2
         else 1 end desc,
    vendor.rating desc
  limit greatest(1, least(coalesce(p_limit,8),24));
$$;

revoke all on function public.search_vendors(text, integer) from public, anon;
grant execute on function public.search_vendors(text, integer) to anon, authenticated;
