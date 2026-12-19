import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { demoProducts } from '../data/demo'
import type { SearchProduct } from '../types/search'

export interface SearchPageResult {
  products: SearchProduct[]
  total: number
  vendors: Array<{ name: string; slug: string; county: string; town: string; rating: number }>
  categories: Array<{ name: string; slug: string }>
  alternatives: string[]
}

export async function searchProductsPage(params: {
  query: string
  category: string
  subcategory: string
  brand: string
  county: string
  town: string
  vendor?: string
  minPrice: number
  maxPrice: number
  sort: string
  page: number
  pageSize: number
}): Promise<SearchPageResult> {
  if (supabase && isSupabaseConfigured) {
    const { data, error } = await supabase.rpc('search_products', {
      p_query: params.query,
      p_category: params.category,
      p_subcategory: params.subcategory,
      p_brand: params.brand,
      p_county: params.county,
      p_town: params.town,
      p_vendor: params.vendor ?? '',
      p_min_price: params.minPrice,
      p_max_price: params.maxPrice,
      p_sort: params.sort,
      p_page: params.page,
      p_page_size: params.pageSize,
    })
    if (!error && data) {
      const rows = data as SearchProduct[]
      const total = rows[0]?.total_count ?? 0
      const vendors = [...new Map(rows.map((row) => [row.vendor_name, { name: row.vendor_name, slug: row.vendor_slug, county: row.county, town: row.town, rating: row.rating }])).values()]
      const categories = [...new Map(rows.map((row) => [row.category_name, { name: row.category_name, slug: row.category_slug }])).values()]
      return { products: rows, total, vendors, categories, alternatives: [] }
    }
  }

  const normalized = params.query.trim().toLowerCase()
  let filtered = demoProducts.filter((product) => {
    const searchable = `${product.name} ${product.category} ${product.vendor} ${product.location}`.toLowerCase()
    const matchesQuery = !normalized || searchable.includes(normalized)
    const categorySlug = product.category.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const matchesCategory = !params.category || params.category === 'All'
      || product.category === params.category
      || categorySlug === params.category.toLowerCase()
    const matchesCounty = !params.county || product.location.toLowerCase().includes(params.county.toLowerCase())
    const matchesTown = !params.town || product.location.toLowerCase().includes(params.town.toLowerCase())
    const matchesVendor = !params.vendor || product.vendor.toLowerCase() === params.vendor.toLowerCase()
    return matchesQuery && matchesCategory && matchesCounty && matchesTown && matchesVendor
      && product.price >= params.minPrice && product.price <= params.maxPrice
  })
  if (params.sort === 'price-low') filtered = [...filtered].sort((a, b) => a.price - b.price)
  if (params.sort === 'price-high') filtered = [...filtered].sort((a, b) => b.price - a.price)
  if (params.sort === 'rating') filtered = [...filtered].sort((a, b) => b.rating - a.rating)
  const total = filtered.length
  const start = (params.page - 1) * params.pageSize
  const products = filtered.slice(start, start + params.pageSize).map((product): SearchProduct => ({
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: product.price,
    discounted_price: null,
    stock: product.stock,
    brand: '',
    image: product.image,
    rating: product.rating,
    vendor_name: product.vendor,
    vendor_slug: '',
    county: product.location,
    town: product.location,
    category_name: product.category,
    category_slug: product.category.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  }))
  const vendors = [...new Map(products.map((product) => [product.vendor_name, { name: product.vendor_name, slug: product.vendor_slug, county: product.county, town: product.town, rating: product.rating }])).values()]
  const categories = [...new Map(products.map((product) => [product.category_name, { name: product.category_name, slug: product.category_slug }])).values()]
  return { products, total, vendors, categories, alternatives: [] }
}
