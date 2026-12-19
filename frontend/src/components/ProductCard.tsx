import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Product } from '../types'
import { useAppStore } from '../stores/appStore'

export default function ProductCard({ product }: { product: Product }) {
  const navigate = useNavigate()
  const addToCart = useAppStore((state) => state.addToCart)
  const [added, setAdded] = useState(false)

  function handleAdd() {
    addToCart(product)
    setAdded(true)
    window.setTimeout(() => setAdded(false), 1400)
  }

  return (
    <article className="product-card">
      <button className="product-image" onClick={() => navigate(`/products/${product.slug}`)} aria-label={`View ${product.name}`}>
        <img src={product.image} alt={product.name} loading="lazy" />
        <span>{product.location}</span>
      </button>
      <div className="product-info">
        <small>{product.category} · <i className="bi bi-star-fill" /> {product.rating}</small>
        <h3>{product.name}</h3>
        <p>{product.vendor}</p>
        <div>
          <strong>KES {product.price.toLocaleString()}</strong>
          <button
            onClick={handleAdd}
            aria-label={`Add ${product.name} to cart`}
            title={added ? 'Added to cart' : 'Add to cart'}
            disabled={product.stock < 1}
          >
            <i className={`bi ${added ? 'bi-check-lg' : 'bi-plus-lg'}`} />
          </button>
        </div>
        <span className="sr-only" aria-live="polite">{added ? `${product.name} added to cart` : ''}</span>
      </div>
    </article>
  )
}
