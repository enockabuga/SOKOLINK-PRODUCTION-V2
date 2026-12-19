import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { helpArticles, helpCategories } from '../data/supportContent'

export default function HelpCentrePage() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All topics')
  const [helpful, setHelpful] = useState<string[]>([])
  const { i18n } = useTranslation()
  const language = i18n.language.startsWith('sw') ? 'sw' : 'en'
  const categorySw: Record<string, string> = {
    'All topics': 'Mada zote', 'Getting started': 'Kuanza', 'Account management': 'Usimamizi wa akaunti',
    'Shopping and ordering': 'Ununuzi na kuagiza', 'M-Pesa payments': 'Malipo ya M-Pesa',
    'Delivery and tracking': 'Usafirishaji na ufuatiliaji', 'Returns and refunds': 'Marejesho na fidia',
    'Order cancellation': 'Kughairi oda', 'Vendor registration': 'Usajili wa wauzaji',
    'Vendor management': 'Usimamizi wa wauzaji', 'Rider registration': 'Usajili wa wasafirishaji',
    'Rider earnings': 'Mapato ya wasafirishaji', 'Security and privacy': 'Usalama na faragha',
    'Technical problems': 'Matatizo ya kiufundi', 'Fraud reporting': 'Kuripoti ulaghai',
  }
  const label = (item: string) => language === 'sw' ? categorySw[item] ?? item : item
  const articles = useMemo(() => helpArticles.filter((article) => {
    const matchesCategory = category === 'All topics' || article.category === category
    const content = `${article.category} ${article.title[language]} ${article.content[language]}`.toLowerCase()
    return matchesCategory && content.includes(query.trim().toLowerCase())
  }), [category, language, query])

  function markHelpful(id: string) {
    setHelpful((current) => {
      const next = current.includes(id) ? current : [...current, id]
      window.localStorage.setItem('sokolink-helpful-articles', JSON.stringify(next))
      return next
    })
  }

  return (
    <section className="support-page">
      <header className="support-hero"><span className="eyebrow">SokoLink support</span><h1>{language === 'sw' ? 'Kituo cha msaada' : 'Help Centre'}</h1><p>{language === 'sw' ? 'Pata mwongozo wa soko la onyesho. Malipo halisi, usajili wa wauzaji na ufuatiliaji wa oda havijawashwa.' : 'Find practical guidance for the marketplace demo. Live payments, vendor onboarding and order tracking are not enabled here.'}</p><label className="support-search"><i className="bi bi-search" /><span className="sr-only">Search help articles</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={language === 'sw' ? 'Tafuta makala za msaada' : 'Search help articles'} /></label></header>
      <div className="help-category-strip" aria-label="Help topics">{['All topics', ...helpCategories].map((item) => <button key={item} className={category === item ? 'selected' : ''} aria-pressed={category === item} onClick={() => setCategory(item)}>{label(item)}</button>)}</div>
      <div className="help-results"><div className="section-heading"><div><span className="eyebrow">{language === 'sw' ? 'Makala za msaada' : 'Knowledge base'}</span><h2>{articles.length} {language === 'sw' ? 'majibu' : `helpful ${articles.length === 1 ? 'answer' : 'answers'}`}</h2></div></div>
        {articles.length ? articles.map((article) => <article className="help-article" key={article.id}><span>{label(article.category)}</span><h3>{article.title[language]}</h3><p>{article.content[language]}</p><button type="button" className={helpful.includes(article.id) ? 'marked-helpful' : ''} onClick={() => markHelpful(article.id)} disabled={helpful.includes(article.id)}><i className="bi bi-hand-thumbs-up" /> {helpful.includes(article.id) ? (language === 'sw' ? 'Asante kwa maoni yako' : 'Thanks for your feedback') : (language === 'sw' ? 'Jibu hili limekusaidia?' : 'Was this helpful?')}</button></article>) : <div className="support-empty"><i className="bi bi-search" /><h2>{language === 'sw' ? 'Hakuna makala zinazolingana' : 'No matching articles'}</h2><p>{language === 'sw' ? 'Jaribu maneno mengine au mada tofauti.' : 'Try another phrase or choose a different topic.'}</p></div>}
      </div>
      <aside className="support-cta"><div><h2>{language === 'sw' ? 'Hujapata jibu?' : 'Couldn’t find the answer?'}</h2><p>{language === 'sw' ? 'Wasiliana na usaidizi na utuambie unachohitaji.' : 'Contact support and tell us what you need.'}</p></div><Link className="primary-btn" to="/contact-us">{language === 'sw' ? 'Wasiliana na usaidizi' : 'Contact support'} <i className="bi bi-arrow-right" /></Link></aside>
    </section>
  )
}
