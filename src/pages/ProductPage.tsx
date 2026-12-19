import { useParams, useNavigate } from 'react-router-dom'
import { demoProducts } from '../data/demo'
import { useAppStore } from '../stores/appStore'

export default function ProductPage() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const product = demoProducts.find((item) => item.slug === slug)
  const addToCart = useAppStore((state) => state.addToCart)
  if (!product) {
    return <section className="content-section empty-state"><i className="bi bi-box-seam" /><h1>Product not found</h1><p>This listing may have been removed.</p><button className="primary-btn" onClick={() => navigate('/products')}>Browse products</button></section>
  }
  return (
    <section className="detail-page">
      <div className="detail-image"><img src={product.image} alt={product.name} /></div>
      <div className="detail-info"><span className="eyebrow">{product.category}</span><h1>{product.name}</h1><p className="muted">Sold by <strong>{product.vendor}</strong> · <i className="bi bi-geo-alt" /> {product.location}</p><div className="rating"><i className="bi bi-star-fill" /> {product.rating} <span>customer rating</span></div><h2>KES {product.price.toLocaleString()}</h2><p>{product.stock > 0 ? `In stock: ${product.stock} units` : 'Currently out of stock'}</p><button className="primary-btn" disabled={product.stock < 1} onClick={() => { addToCart(product); navigate('/cart') }}><i className="bi bi-cart-plus" /> Add to cart</button><button className="text-button" onClick={() => navigate('/products')}>Continue shopping</button></div>
    </section>
  )
}
