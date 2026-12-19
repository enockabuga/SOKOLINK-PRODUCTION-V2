import { useNavigate } from 'react-router-dom'
import { useAppStore } from '../stores/appStore'

export default function CartPage() {
  const navigate = useNavigate()
  const { cart, removeFromCart, setCartQuantity } = useAppStore()
  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  return (
    <section className="content-section cart-page">
      <div className="section-heading"><div><span className="eyebrow">Your basket</span><h2>Shopping cart</h2></div></div>
      {cart.length === 0 ? <div className="empty-state"><i className="bi bi-cart-x" /><h3>Your cart is empty</h3><button className="primary-btn" onClick={() => navigate('/products')}>Browse products</button></div> :
        <div className="cart-layout"><div className="cart-items">{cart.map((item) => <article key={item.product.id}><img src={item.product.image} alt={item.product.name} /><div><h3>{item.product.name}</h3><p>{item.product.vendor}</p><strong>KES {(item.product.price * item.quantity).toLocaleString()}</strong></div><div className="quantity-control"><button aria-label={`Decrease ${item.product.name} quantity`} onClick={() => setCartQuantity(item.product.id, item.quantity - 1)}><i className="bi bi-dash" /></button><span>{item.quantity}</span><button aria-label={`Increase ${item.product.name} quantity`} disabled={item.quantity >= item.product.stock} onClick={() => setCartQuantity(item.product.id, item.quantity + 1)}><i className="bi bi-plus" /></button></div><button aria-label={`Remove ${item.product.name}`} onClick={() => removeFromCart(item.product.id)}><i className="bi bi-trash" /></button></article>)}</div><aside className="cart-summary"><h3>Order summary</h3><div><span>Subtotal</span><strong>KES {subtotal.toLocaleString()}</strong></div><div><span>Delivery</span><strong>Calculated at checkout</strong></div><button className="primary-btn" onClick={() => navigate('/checkout')}>Proceed to checkout</button><button className="text-button" onClick={() => navigate('/products')}>Continue shopping</button></aside></div>}
    </section>
  )
}
