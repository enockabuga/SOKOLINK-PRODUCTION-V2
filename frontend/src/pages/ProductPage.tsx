import { useParams, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { demoProducts } from '../data/demo'
import { useAppStore } from '../stores/appStore'
import { supabase, isSupabaseConfigured } from '../lib/supabase'
import type { Product } from '../types'

export default function ProductPage() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const { data: liveProduct } = useQuery({
    queryKey: ['public-product', slug],
    queryFn: async () => {
      if (!supabase || !isSupabaseConfigured || !slug) return null
      const { data, error } = await supabase.from('products')
        .select('id,name,slug,description,price_kes,discounted_price_kes,stock,rating,image_url,vendor:vendors(name,slug,county,town,status),category:categories(name,slug,active)')
        .eq('slug', slug)
        .eq('published', true)
        .is('deleted_at', null)
        .gt('stock', 0)
        .maybeSingle()
      if (error) return null
      if (!data) return null
      const vendor = Array.isArray(data.vendor) ? data.vendor[0] : data.vendor
      const category = Array.isArray(data.category) ? data.category[0] : data.category
      if (!vendor || vendor.status !== 'Approved' || !category?.active) return null
      return {
        id: data.id,
        name: data.name,
        slug: data.slug,
        price: data.discounted_price_kes ?? data.price_kes,
        category: category.name,
        vendor: vendor.name,
        location: [vendor.town, vendor.county].filter(Boolean).join(', ') || 'Kenya',
        stock: data.stock,
        image: data.image_url || '/favicon.svg',
        rating: Number(data.rating) || 0,
      } satisfies Product
    },
    staleTime: 30_000,
  })
  const product = liveProduct ?? demoProducts.find((item) => item.slug === slug)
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
