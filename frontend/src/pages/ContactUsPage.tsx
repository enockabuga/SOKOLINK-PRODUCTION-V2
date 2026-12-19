import { Link } from 'react-router-dom'
import ContactForm from '../components/support/ContactForm'

const topics = [
  { icon: 'bi-bag-check', title: 'Orders and customers', body: 'Questions about a product, order, delivery or return.' },
  { icon: 'bi-shop', title: 'Vendors', body: 'Marketplace seller and product-listing enquiries.' },
  { icon: 'bi-bicycle', title: 'Riders and partners', body: 'Delivery partner and logistics enquiries.' },
  { icon: 'bi-credit-card', title: 'Payments', body: 'Payment references, reconciliation and settlement questions.' },
  { icon: 'bi-shield-exclamation', title: 'Safety, fraud and privacy', body: 'Report a concern or send a personal information request.' },
]

export default function ContactUsPage() {
  return (
    <div className="contact-page">
      <header className="company-hero contact-hero"><span className="eyebrow">Contact SokoLink</span><h1>How can we help?</h1><p>Choose the closest enquiry type and include an order reference where relevant. Never send a password, one-time code or M-Pesa PIN.</p></header>
      <section className="contact-topics">{topics.map((topic) => <article key={topic.title}><i className={`bi ${topic.icon}`} /><h2>{topic.title}</h2><p>{topic.body}</p></article>)}</section>
      <section className="contact-form-section">
        <div><span className="eyebrow">Send an enquiry</span><h2>Write to our support team</h2><p>When the secure service is connected, you’ll receive a reference number. No support phone, email or office address has been supplied for publication.</p><p>For common questions, visit the <Link to="/help-centre">Help Centre</Link> or <Link to="/faq">Frequently Asked Questions</Link>.</p></div>
        <ContactForm />
      </section>
    </div>
  )
}
