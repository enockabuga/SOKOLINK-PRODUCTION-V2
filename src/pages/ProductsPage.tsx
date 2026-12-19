import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { categories, demoProducts } from '../data/demo'
import ProductCard from '../components/ProductCard'

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q')?.trim() ?? ''
  const category = searchParams.get('category') ?? 'All'
  const sort = searchParams.get('sort') ?? 'featured'
  const products = useMemo(() => {
    const filtered = demoProducts.filter((product) => {
      const matchesCategory = category === 'All' || product.category === category
      const searchable = `${product.name} ${product.category} ${product.vendor} ${product.location}`.toLowerCase()
      return matchesCategory && searchable.includes(query.toLowerCase())
    })
    if (sort === 'price-low') return [...filtered].sort((a, b) => a.price - b.price)
    if (sort === 'price-high') return [...filtered].sort((a, b) => b.price - a.price)
    if (sort === 'rating') return [...filtered].sort((a, b) => b.rating - a.rating)
    return filtered
  }, [category, query, sort])

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(searchParams)
    if (value === 'All' || (key === 'sort' && value === 'featured')) next.delete(key)
    else next.set(key, value)
    setSearchParams(next)
  }

  return (
    <section className="content-section">
      <div className="section-heading"><div><span className="eyebrow">Marketplace</span><h2>Browse products</h2><p className="muted">{query ? `Results for “${query}”` : 'Shop products from local vendors.'}</p></div></div>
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
      {products.length ? <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div> : (
        <div className="empty-state"><i className="bi bi-search" /><h3>No products found</h3><p>Try a different search or category.</p><button className="primary-btn" onClick={() => setSearchParams({})}>Clear filters</button></div>
      )}
    </section>
  )
}
