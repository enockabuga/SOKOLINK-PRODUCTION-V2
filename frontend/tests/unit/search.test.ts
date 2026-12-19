import { describe, expect, it } from 'vitest'
import { getAutocomplete, getEmptyAutocomplete } from '../../src/services/searchService'
import { searchProductsPage } from '../../src/services/searchResultsService'

describe('demo intelligent search fallback', () => {
  it('returns relevant demo products for a partial name', async () => {
    const result = await getAutocomplete('kisii')
    expect(result.products[0]?.name).toContain('Kisii')
  })

  it('handles rapid-style single-character queries', async () => {
    const result = await getAutocomplete('a')
    expect(Array.isArray(result.categories)).toBe(true)
  })

  it('provides an empty state for configured popular searches', async () => {
    const result = await getEmptyAutocomplete()
    expect(result.terms.length).toBeGreaterThan(0)
  })

  it('returns paged demo search results and exact no-result handling', async () => {
    const found = await searchProductsPage({
      query: 'coffee', category: '', subcategory: '', brand: '', county: '',
      town: '', minPrice: 0, maxPrice: 2147483647, sort: 'relevance', page: 1, pageSize: 24,
    })
    expect(found.total).toBe(1)
    const missing = await searchProductsPage({
      query: 'not-a-real-product', category: '', subcategory: '', brand: '', county: '',
      town: '', minPrice: 0, maxPrice: 2147483647, sort: 'relevance', page: 1, pageSize: 24,
    })
    expect(missing.total).toBe(0)
  })

  it('applies demo category, town and vendor filters consistently', async () => {
    const found = await searchProductsPage({
      query: '', category: 'food-groceries', subcategory: '', brand: '', county: '',
      town: 'murang', vendor: 'Green Basket Kenya', minPrice: 400, maxPrice: 500,
      sort: 'relevance', page: 1, pageSize: 24,
    })
    expect(found.total).toBe(1)
    expect(found.products[0]?.name).toBe('Fresh Hass Avocados')
  })
})
