create or replace function public.search_products(
  p_query text default '',
  p_category text default '',
  p_subcategory text default '',
  p_brand text default '',
  p_county text default '',
  p_town text default '',
  p_vendor text default '',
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
      and (p_vendor = '' or lower(vendor.slug) = lower(p_vendor) or lower(vendor.name) = lower(p_vendor))
      and coalesce(product.discounted_price_kes, product.price_kes)
        between greatest(coalesce(p_min_price,0),0) and least(coalesce(p_max_price,2147483647),2147483647)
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

revoke all on function public.search_products(text,text,text,text,text,text,text,integer,integer,text,integer,integer) from public, anon;
grant execute on function public.search_products(text,text,text,text,text,text,text,integer,integer,text,integer,integer) to anon, authenticated;

drop function if exists public.search_products(text,text,text,text,text,text,integer,integer,text,integer,integer);
