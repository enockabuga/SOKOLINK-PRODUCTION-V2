import type { MutableRefObject } from 'react'
import HighlightedText from './HighlightedText'
import type { AutocompleteResults } from '../../types/search'

interface Props {
  query: string
  results: AutocompleteResults
  history: string[]
  activeIndex: number
  loading: boolean
  onSelect: (value: string) => void
  onRemoveHistory: (value: string) => void
  onClearHistory: () => void
  onClose: () => void
  itemRefs: MutableRefObject<Array<HTMLButtonElement | null>>
}

export default function SearchDropdown({ query, results, history, activeIndex, loading, onSelect, onRemoveHistory, onClearHistory, onClose, itemRefs }: Props) {
  const empty = !query.trim()
  return (
    <div className="search-dropdown" role="listbox" aria-label="Search suggestions">
      <button type="button" className="search-mobile-close" onClick={onClose} aria-label="Close search suggestions"><i className="bi bi-x-lg" /></button>
      {loading && <div className="search-loading" role="status"><span />Searching…</div>}
      {empty ? (
        <>
          {history.length > 0 && <section className="search-section"><div className="search-section-heading"><h3>Recent searches</h3><button type="button" onClick={onClearHistory}>Clear all</button></div>{history.map((term, historyIndex) => {
            const index = historyIndex
            return <div className={`search-term-row ${activeIndex === index ? 'active' : ''}`} key={term}><button ref={(element) => { itemRefs.current[index] = element }} type="button" role="option" aria-selected={activeIndex === index} onClick={() => onSelect(term)}><i className="bi bi-clock-history" /><span>{term}</span></button><button type="button" className="search-remove" onClick={() => onRemoveHistory(term)} aria-label={`Remove ${term}`}><i className="bi bi-x" /></button></div>
          })}</section>}
          {results.terms.length > 0 && <section className="search-section"><div className="search-section-heading"><h3>Popular searches</h3></div>{results.terms.map((term, termIndex) => {
            const index = history.length + termIndex
            return <button ref={(element) => { itemRefs.current[index] = element }} type="button" className={`search-term ${activeIndex === index ? 'active' : ''}`} role="option" aria-selected={activeIndex === index} key={term} onClick={() => onSelect(term)}><i className="bi bi-fire" /><span>{term}</span></button>
          })}</section>}
        </>
      ) : (
        <>
          {results.terms.length > 0 && <section className="search-section"><h3>Search suggestions</h3>{results.terms.slice(0, 4).map((term, termIndex) => {
            const index = termIndex
            return <button ref={(element) => { itemRefs.current[index] = element }} type="button" className={`search-term ${activeIndex === index ? 'active' : ''}`} role="option" aria-selected={activeIndex === index} key={term} onClick={() => onSelect(term)}><i className="bi bi-search" /><span><HighlightedText text={term} query={query} /></span></button>
          })}</section>}
          {results.products.length > 0 && <section className="search-section"><h3>Products</h3>{results.products.map((product, productIndex) => {
            const index = Math.min(results.terms.length, 4) + productIndex
            return <button ref={(element) => { itemRefs.current[index] = element }} type="button" className={`search-product ${activeIndex === index ? 'active' : ''}`} role="option" aria-selected={activeIndex === index} key={product.id} onClick={() => onSelect(`/products/${product.slug}`)}>{product.image ? <img src={product.image} alt="" /> : <span className="search-product-placeholder"><i className="bi bi-box-seam" /></span>}<span className="search-product-copy"><strong><HighlightedText text={product.name} query={query} /></strong><small>{product.vendor_name}</small><b>KES {(product.discounted_price ?? product.price).toLocaleString()} {product.discounted_price && product.discounted_price < product.price && <del>KES {product.price.toLocaleString()}</del>}</b></span><small className={product.stock > 0 ? 'in-stock' : 'out-stock'}>{product.stock > 0 ? 'In stock' : 'Out of stock'}</small></button>
          })}</section>}
          {results.categories.length > 0 && <section className="search-section"><h3>Categories</h3>{results.categories.slice(0, 4).map((category, categoryIndex) => {
            const index = Math.min(results.terms.length, 4) + results.products.length + categoryIndex
            return <button ref={(element) => { itemRefs.current[index] = element }} type="button" className={`search-category ${activeIndex === index ? 'active' : ''}`} role="option" aria-selected={activeIndex === index} key={category.id} onClick={() => onSelect(`/products?category=${encodeURIComponent(category.slug)}`)}><i className={`bi ${category.icon || 'bi-grid'}`} /><span><HighlightedText text={category.name} query={query} /></span></button>
          })}</section>}
          {results.vendors.length > 0 && <section className="search-section"><h3>Vendors</h3>{results.vendors.slice(0, 4).map((vendor, vendorIndex) => {
            const index = Math.min(results.terms.length, 4) + results.products.length + Math.min(results.categories.length, 4) + vendorIndex
            return <button ref={(element) => { itemRefs.current[index] = element }} type="button" className={`search-vendor ${activeIndex === index ? 'active' : ''}`} role="option" aria-selected={activeIndex === index} key={vendor.id} onClick={() => onSelect(vendor.slug ? `/products?vendor=${encodeURIComponent(vendor.slug)}` : '/vendor')}><span className="search-vendor-logo">{vendor.logo ? <img src={vendor.logo} alt="" /> : <i className="bi bi-shop" />}</span><span><strong><HighlightedText text={vendor.name} query={query} /></strong><small>{[vendor.town, vendor.county].filter(Boolean).join(', ')}</small></span>{vendor.rating > 0 && <b><i className="bi bi-star-fill" /> {vendor.rating}</b>}</button>
          })}</section>}
        </>
      )}
      {query.trim() && <button type="button" className="search-view-all" onClick={() => onSelect(`/products?q=${encodeURIComponent(query.trim())}`)}>View all results for <strong>{query.trim()}</strong></button>}
    </div>
  )
}
