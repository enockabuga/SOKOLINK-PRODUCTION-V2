import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppStore } from '../stores/appStore'

const deliveryPrices = { standard: 250, express: 450 }

export default function CheckoutPage() {
  const navigate = useNavigate()
  const { cart, clearCart } = useAppStore()
  const [delivery, setDelivery] = useState<keyof typeof deliveryPrices>('standard')
  const [payment, setPayment] = useState('mpesa')
  const [orderNumber, setOrderNumber] = useState('')
  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  const deliveryFee = deliveryPrices[delivery]

  function placeDemoOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!cart.length) return
    setOrderNumber(`SL-${Date.now().toString().slice(-8)}`)
    clearCart()
  }

  if (orderNumber) {
    return (
      <section className="content-section">
        <div className="order-success">
          <span className="success-icon"><i className="bi bi-check-lg" /></span>
          <span className="eyebrow">Demo order confirmed</span>
          <h1>Thank you for shopping local.</h1>
          <p>Your sample order <strong>{orderNumber}</strong> has been created in this demo. No payment was collected and no delivery was booked.</p>
          <button className="primary-btn" onClick={() => navigate('/products')}>Continue shopping</button>
        </div>
      </section>
    )
  }

  if (!cart.length) {
    return (
      <section className="content-section empty-state">
        <i className="bi bi-bag" /><h1>Your basket is empty</h1>
        <p>Add a few local finds before you check out.</p>
        <button className="primary-btn" onClick={() => navigate('/products')}>Browse products</button>
      </section>
    )
  }

  return (
    <section className="content-section">
      <div className="section-heading"><div><span className="eyebrow">Almost there</span><h2>Checkout</h2></div></div>
      <div className="checkout-layout">
        <form className="checkout-form" onSubmit={placeDemoOrder}>
          <fieldset>
            <legend>Delivery details</legend>
            <div className="form-grid">
              <label>Full name<input name="name" autoComplete="name" required placeholder="Amina Mwangi" /></label>
              <label>Phone number<input name="phone" type="tel" autoComplete="tel" required placeholder="+254 7XX XXX XXX" /></label>
              <label className="form-full">Email address<input name="email" type="email" autoComplete="email" required placeholder="amina@example.com" /></label>
              <label className="form-full">Delivery address<input name="address" autoComplete="street-address" required placeholder="Street, building and apartment" /></label>
              <label>Town / city<input name="city" autoComplete="address-level2" required placeholder="Nairobi" /></label>
              <label>County<input name="county" autoComplete="address-level1" required placeholder="Nairobi County" /></label>
            </div>
          </fieldset>
          <fieldset>
            <legend>Delivery option</legend>
            <label className="choice-row"><input type="radio" name="delivery" checked={delivery === 'standard'} onChange={() => setDelivery('standard')} /><span><strong>Standard delivery</strong><small>Estimated 2–4 business days</small></span><b>KES 250</b></label>
            <label className="choice-row"><input type="radio" name="delivery" checked={delivery === 'express'} onChange={() => setDelivery('express')} /><span><strong>Express delivery</strong><small>Estimated next business day</small></span><b>KES 450</b></label>
          </fieldset>
          <fieldset>
            <legend>Payment method</legend>
            <label className="choice-row"><input type="radio" name="payment" value="mpesa" checked={payment === 'mpesa'} onChange={(event) => setPayment(event.target.value)} /><span><strong>M-Pesa</strong><small>Demo only — no STK push will be sent</small></span><i className="bi bi-phone" /></label>
            <label className="choice-row"><input type="radio" name="payment" value="cash" checked={payment === 'cash'} onChange={(event) => setPayment(event.target.value)} /><span><strong>Cash on delivery</strong><small>Demo only — no collection is arranged</small></span><i className="bi bi-cash" /></label>
          </fieldset>
          <p className="demo-note"><i className="bi bi-info-circle" /> Safe demo checkout: submitting creates a sample confirmation only. It does not process a real payment or delivery.</p>
          <button className="primary-btn checkout-submit" type="submit">Place demo order · KES {(subtotal + deliveryFee).toLocaleString()}</button>
        </form>
        <aside className="cart-summary checkout-summary">
          <h2>Order summary</h2>
          {cart.map(({ product, quantity }) => <div className="checkout-line" key={product.id}><span>{product.name} × {quantity}</span><strong>KES {(product.price * quantity).toLocaleString()}</strong></div>)}
          <div><span>Subtotal</span><strong>KES {subtotal.toLocaleString()}</strong></div>
          <div><span>Delivery</span><strong>KES {deliveryFee.toLocaleString()}</strong></div>
          <div className="total-line"><span>Total</span><strong>KES {(subtotal + deliveryFee).toLocaleString()}</strong></div>
        </aside>
      </div>
    </section>
  )
}
