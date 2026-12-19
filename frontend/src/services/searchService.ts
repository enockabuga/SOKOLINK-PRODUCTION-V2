import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { categories, demoProducts } from '../data/demo'
import type { AutocompleteResults, SearchCategory, SearchProduct, SearchVendor } from '../types/search'

function normalize(text: string) {
  return text.trim().toLowerCase()
}

export async function getAutocomplete(query: string, limit = 6): Promise<AutocompleteResults> {
  const normalized = normalize(query)
  if (!normalized) return getEmptyAutocomplete()

  if (supabase && isSupabaseConfigured) {
    const { data, error } = await supabase.rpc('search_autocomplete', { p_query: normalized, p_limit: limit })
    if (!error && data) return data as AutocompleteResults
  }

  const matchingProducts = demoProducts
    .filter((product) => normalize(`${product.name} ${product.category} ${product.vendor} ${product.location}`).includes(normalized))
    .sort((a, b) => {
      const rank = (name: string) => normalize(name) === normalized ? 100 : normalize(name).startsWith(normalized) ? 80 : normalize(name).includes(normalized) ? 50 : 0
      return rank(b.name) - rank(a.name) || b.stock - a.stock
    })
    .slice(0, limit)
    .map((product): SearchProduct => ({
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
  const matchingCategories = categories
    .filter((category) => normalize(category).includes(normalized))
    .slice(0, limit)
    .map((category, index): SearchCategory => ({ id: String(index), name: category, name_sw: category, slug: category.toLowerCase().replace(/[^a-z0-9]+/g, '-'), icon: 'bi-grid' }))
  const vendors = [...new Map(demoProducts.filter((product) => normalize(product.vendor).includes(normalized)).map((product) => [product.vendor, product])).values()]
    .slice(0, limit)
    .map((product, index): SearchVendor => ({ id: String(index), name: product.vendor, slug: '', logo: null, county: product.location, town: product.location, rating: product.rating }))
  return { terms: matchingProducts.slice(0, 3).map((product) => product.name), products: matchingProducts, categories: matchingCategories, vendors }
}

export async function getEmptyAutocomplete(): Promise<AutocompleteResults> {
  if (supabase && isSupabaseConfigured) {
    const { data, error } = await supabase.from('featured_searches')
      .select('term,term_sw')
      .eq('is_enabled', true)
      .order('display_order')
      .limit(8)
    if (!error && data) return { terms: data.map((item) => item.term), products: [], categories: [], vendors: [] }
  }
  return { terms: ['Electronics', 'Smartphones', 'Groceries', 'Laptops', 'Household Items', 'Auto Spares', 'Poultry Products', 'Furniture'], products: [], categories: [], vendors: [] }
}
