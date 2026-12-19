import { Link } from 'react-router-dom'

const principles = [
  { icon: 'bi-people', title: 'Opportunity', body: 'Make digital commerce more accessible to independent Kenyan businesses and delivery workers.' },
  { icon: 'bi-eye', title: 'Transparency', body: 'Show clear product, delivery and payment information before a customer commits to an order.' },
  { icon: 'bi-shield-check', title: 'Respect for privacy', body: 'Use personal information only for clear marketplace, delivery, support and security needs.' },
  { icon: 'bi-lightning', title: 'Useful technology', body: 'Build practical tools that help customers discover goods and help independent partners coordinate orders.' },
]

export default function AboutUsPage() {
  return (
    <div className="company-page">
      <header className="company-hero">
        <span className="eyebrow">About SokoLink</span>
        <h1>Local commerce, made easier to find.</h1>
        <p>SokoLink is a digital marketplace concept connecting customers with independent vendors and delivery partners across Kenya.</p>
      </header>
      <section className="company-story">
        <div><span className="eyebrow">Who we are</span><h2>A marketplace built around connection.</h2></div>
        <div><p>We bring product discovery, order coordination and delivery options together in one place. Vendors remain responsible for their listings and products; delivery choices depend on the service available for an order.</p><p>Our goal is to make it simpler to shop, sell and coordinate delivery while giving customers clear information and a direct way to ask for help.</p></div>
      </section>
      <section className="company-purpose" id="mission">
        <article><span className="purpose-icon"><i className="bi bi-compass" /></span><span className="eyebrow">Our mission</span><h2>Make commerce more accessible.</h2><p>To simplify commerce and delivery in Kenya by connecting customers, independent businesses and logistics partners through accessible, reliable and innovative digital technology.</p></article>
        <article><span className="purpose-icon"><i className="bi bi-binoculars" /></span><span className="eyebrow">Our vision</span><h2>Opportunity for every participant.</h2><p>To become a trusted digital marketplace that empowers businesses, creates economic opportunities and makes products and delivery services more accessible across Kenya.</p></article>
      </section>
      <section className="company-values"><div className="section-heading"><div><span className="eyebrow">What guides us</span><h2>Our principles</h2></div></div><div className="value-grid">{principles.map((item) => <article key={item.title}><i className={`bi ${item.icon}`} /><h3>{item.title}</h3><p>{item.body}</p></article>)}</div></section>
      <section className="how-it-works" id="how-it-works"><span className="eyebrow">How it works</span><h2>From discovery to doorstep.</h2><div className="steps-grid"><article><span>01</span><h3>Discover</h3><p>Browse products and vendor information. Confirm availability and details before ordering.</p></article><article><span>02</span><h3>Place an order</h3><p>Review items, delivery options and the full amount shown at checkout.</p></article><article><span>03</span><h3>Coordinate delivery</h3><p>The vendor prepares an accepted order and an available delivery service handles the handover.</p></article></div></section>
      <section className="coverage-section" id="coverage"><span className="eyebrow">Marketplace coverage</span><h2>Availability depends on your location.</h2><p>Our focus is Kenya. The live service area is determined by the delivery options available for a specific address; the demo product locations do not guarantee delivery to any county or town.</p><Link to="/delivery-policy">Read the draft delivery policy <i className="bi bi-arrow-right" /></Link></section>
      <section className="company-cta"><div><span className="eyebrow">Questions or feedback?</span><h2>We’re here to help.</h2></div><Link className="primary-btn" to="/contact-us">Contact the team <i className="bi bi-arrow-right" /></Link></section>
    </div>
  )
}
