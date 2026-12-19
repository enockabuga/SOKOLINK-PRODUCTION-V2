import { Link } from 'react-router-dom'

export default function AccessibilityPage() {
  return (
    <article className="legal-page accessibility-page">
      <nav className="legal-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><i className="bi bi-chevron-right" aria-hidden="true" /><span>Accessibility</span></nav>
      <header className="legal-header"><span className="eyebrow">Inclusive access</span><h1>Accessibility statement</h1><p>We want customers, vendors and delivery partners to be able to use SokoLink with different devices and access needs.</p></header>
      <div className="accessibility-content">
        <section><h2>Current approach</h2><p>The interface uses semantic page headings, labelled form controls, visible keyboard focus, text alternatives for product images and responsive layouts. Cookie preferences and FAQ answers can be operated with a keyboard.</p></section>
        <section><h2>Known limitations</h2><p>This marketplace demo has not undergone an independent accessibility audit. Some product, legal and support content is currently available only in English; Kiswahili legal translation is pending qualified review. We do not claim conformance with a particular accessibility standard.</p></section>
        <section><h2>Tell us about an access barrier</h2><p>Contact us with the page, task and assistive technology or device involved, if you are comfortable sharing those details. Please do not include sensitive account credentials.</p><Link className="primary-btn" to="/contact-us?category=accessibility">Report an accessibility issue</Link></section>
      </div>
    </article>
  )
}
