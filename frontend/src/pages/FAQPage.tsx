import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { faqEntries } from '../data/supportContent'

export default function FAQPage() {
  const [query, setQuery] = useState('')
  const { i18n } = useTranslation()
  const language = i18n.language.startsWith('sw') ? 'sw' : 'en'
  const filtered = useMemo(() => faqEntries.filter((entry) => `${entry.category} ${entry.question[language]} ${entry.answer[language]}`.toLowerCase().includes(query.toLowerCase().trim())), [language, query])
  const categories = [...new Set(filtered.map((entry) => entry.category))]

  return (
    <section className="support-page">
      <header className="support-hero"><span className="eyebrow">Support</span><h1>{language === 'sw' ? 'Maswali yanayoulizwa mara kwa mara' : 'Frequently asked questions'}</h1><p>{language === 'sw' ? 'Tafuta majibu kuhusu akaunti, oda, malipo na usafirishaji.' : 'Find answers about accounts, orders, payments and delivery.'}</p><label className="support-search"><i className="bi bi-search" /><span className="sr-only">Search questions</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={language === 'sw' ? 'Tafuta swali…' : 'Search questions…'} /></label></header>
      <div className="faq-list">{categories.map((category) => <section key={category} className="faq-category"><h2>{category}</h2>{filtered.filter((entry) => entry.category === category).map((entry) => <details className="faq-item" key={entry.question.en}><summary>{entry.question[language]}<i className="bi bi-plus-lg" /></summary><p>{entry.answer[language]}</p></details>)}</section>)}
      {!filtered.length && <div className="support-empty"><i className="bi bi-search" /><h2>{language === 'sw' ? 'Hakuna matokeo' : 'No matching questions'}</h2><p>{language === 'sw' ? 'Jaribu maneno tofauti au wasiliana nasi.' : 'Try different words or contact our team.'}</p></div>}</div>
      <aside className="support-cta"><div><h2>{language === 'sw' ? 'Bado unahitaji msaada?' : 'Still need help?'}</h2><p>{language === 'sw' ? 'Tuma swali kupitia fomu yetu ya usaidizi.' : 'Send a question through our support form.'}</p></div><Link className="primary-btn" to="/contact-us">{language === 'sw' ? 'Wasiliana nasi' : 'Contact us'} <i className="bi bi-arrow-right" /></Link></aside>
    </section>
  )
}
