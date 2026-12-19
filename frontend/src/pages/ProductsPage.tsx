import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { categories } from '../data/demo'
import ProductCard from '../components/ProductCard'
import { searchProductsPage } from '../services/searchResultsService'
import type { Product } from '../types'

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q')?.trim() ?? ''
  const category = searchParams.get('category') ?? 'All'
  const sort = searchParams.get('sort') ?? 'featured'
  const subcategory = searchParams.get('subcategory') ?? ''
  const brand = searchParams.get('brand') ?? ''
  const county = searchParams.get('county') ?? ''
  const town = searchParams.get('town') ?? ''
  const vendor = searchParams.get('vendor') ?? ''
  const parsedMinPrice = Number(searchParams.get('min_price'))
  const parsedMaxPrice = Number(searchParams.get('max_price'))
  const minPrice = Number.isFinite(parsedMinPrice) && parsedMinPrice >= 0 ? Math.floor(parsedMinPrice) : 0
  const maxPrice = searchParams.has('max_price') && Number.isFinite(parsedMaxPrice) && parsedMaxPrice >= 0
    ? Math.floor(parsedMaxPrice)
    : 2147483647
  const safeMaxPrice = Math.max(minPrice, maxPrice)
  const parsedPage = Number(searchParams.get('page'))
  const page = Number.isInteger(parsedPage) && parsedPage >= 1 ? parsedPage : 1
  const pageSize = 24
  const sortValue = sort === 'price-low' ? 'price-low' : sort === 'price-high' ? 'price-high' : sort === 'rating' ? 'rating' : 'relevance'
  const { data, isFetching } = useQuery({
    queryKey: ['search-results', query, category, subcategory, brand, county, town, vendor, minPrice, safeMaxPrice, sort, page],
    queryFn: () => searchProductsPage({ query, category: category === 'All' ? '' : category, subcategory, brand, county, town, vendor, minPrice, maxPrice: safeMaxPrice, sort: sortValue, page, pageSize }),
    staleTime: 30_000,
  })
  const products: Product[] = (data?.products ?? []).map((product) => ({
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: product.discounted_price ?? product.price,
    category: product.category_name,
    vendor: product.vendor_name,
    location: [product.town, product.county].filter(Boolean).join(', ') || 'Kenya',
    stock: product.stock,
    image: product.image || '/favicon.svg',
    rating: product.rating,
  }))
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize))

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(searchParams)
    if (value === 'All' || (key === 'sort' && value === 'featured') || !value) next.delete(key)
    else next.set(key, value)
    if (key !== 'page') next.delete('page')
    setSearchParams(next)
  }

  return (
    <section className="content-section">
      <div className="section-heading"><div><span className="eyebrow">Marketplace</span><h2>{query ? `Search results for “${query}”` : 'Browse products'}</h2><p className="muted" aria-live="polite">{isFetching ? 'Searching…' : `${data?.total ?? products.length} matching result${(data?.total ?? products.length) === 1 ? '' : 's'}`}</p></div></div>
      <div className="catalog-controls">
        <div className="filter-row" aria-label="Filter by category">
          {['All', ...categories].map((item) => <button key={item} className={category === item ? 'selected' : ''} aria-pressed={category === item} onClick={() => updateFilter('category', item)}>{item}</button>)}
        </div>
        <label className="sort-control">Sort by
          <select value={sort} onChange={(event) => updateFilter('sort', event.target.value)}>
            <option value="featured">Featured</option>
            <option value="price-low">Price: low to high</option>
            <option value="price-high">Price: high to low</option>
            <option value="rating">Top rated</option>
          </select>
        </label>
      </div>
      <div className="search-results-filters" aria-label="Search filters">
        <label>Subcategory<input value={subcategory} placeholder="Any subcategory" onChange={(event) => updateFilter('subcategory', event.target.value)} /></label>
        <label>Brand<input value={brand} placeholder="Any brand" onChange={(event) => updateFilter('brand', event.target.value)} /></label>
        <label>County<input value={county} placeholder="All counties" onChange={(event) => updateFilter('county', event.target.value)} /></label>
        <label>Town<input value={town} placeholder="All towns" onChange={(event) => updateFilter('town', event.target.value)} /></label>
        <label>Minimum KES<input type="number" min="0" value={minPrice || ''} placeholder="0" onChange={(event) => updateFilter('min_price', event.target.value)} /></label>
        <label>Maximum KES<input type="number" min="0" value={maxPrice === 2147483647 ? '' : maxPrice} placeholder="No limit" onChange={(event) => updateFilter('max_price', event.target.value)} /></label>
      </div>
      {data && (data.vendors.length > 0 || data.categories.length > 0) && <div className="search-result-context">
        {data.categories.length > 0 && <div><h3>Matching categories</h3>{data.categories.map((item) => <button type="button" key={item.slug} onClick={() => updateFilter('category', item.slug)}>{item.name}</button>)}</div>}
        {data.vendors.length > 0 && <div><h3>Matching vendors</h3>{data.vendors.map((item) => <button type="button" key={item.slug || item.name} onClick={() => item.slug ? setSearchParams({ vendor: item.slug, q: query }) : undefined}>{item.name}{item.county ? ` · ${item.county}` : ''}</button>)}</div>}
      </div>}
      {products.length ? <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div> : (
        <div className="empty-state"><i className="bi bi-search" /><h3>{query ? `No products found for “${query}”` : 'No products found'}</h3><p>Try a different keyword, spelling or browse our product categories.</p><button className="primary-btn" onClick={() => setSearchParams({})}>Clear search</button></div>
      )}
      {totalPages > 1 && <nav className="search-pagination" aria-label="Search result pages">{Array.from({ length: Math.min(totalPages, 8) }, (_, index) => index + 1).map((item) => <button type="button" key={item} aria-current={item === page ? 'page' : undefined} onClick={() => updateFilter('page', String(item))} className={item === page ? 'active' : ''}>{item}</button>)}</nav>}
    </section>
  )
}
