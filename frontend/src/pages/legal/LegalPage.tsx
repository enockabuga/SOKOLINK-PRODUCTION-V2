import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { getLegalDocument } from '../../data/legalDocuments'
import ContactForm from '../../components/support/ContactForm'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'

export default function LegalPage() {
  const { pathname } = useLocation()
  const slug = pathname.replace(/^\/+|\/+$/g, '')
  const document = getLegalDocument(slug)
  const { i18n } = useTranslation()
  const [publishedDocument, setPublishedDocument] = useState<{ slug: string; title: string; category: string; version: string; effectiveAt: string; content: string } | null>(null)
  const [failedSlug, setFailedSlug] = useState('')

  useEffect(() => {
    let active = true
    async function loadPublishedDocument() {
      if (!supabase || !document) return
      const { data: row, error } = await supabase.from('legal_documents')
        .select('title,category,current_version_id')
        .eq('slug', slug)
        .eq('language', i18n.language.startsWith('sw') ? 'sw' : 'en')
        .eq('publication_status', 'Published')
        .maybeSingle()
      if (!active) return
      if (error) {
        setFailedSlug(slug)
        return
      }
      if (!row?.current_version_id) return
      const { data: version, error: versionError } = await supabase.from('legal_document_versions')
        .select('version,effective_at,content_markdown')
        .eq('id', row.current_version_id)
        .maybeSingle()
      if (!active) return
      if (versionError) setFailedSlug(slug)
      else if (version) setPublishedDocument({
        slug,
        title: row.title,
        category: row.category,
        version: version.version,
        effectiveAt: version.effective_at ?? '',
        content: version.content_markdown,
      })
    }
    void loadPublishedDocument().catch(() => {
      if (active) setFailedSlug(slug)
    })
    return () => { active = false }
  }, [document, i18n.language, slug])

  useEffect(() => {
    if (!document) return
    const previousTitle = window.document.title
    window.document.title = `${document.title} | SokoLink`
    return () => { window.document.title = previousTitle }
  }, [document])

  if (!document) {
    return <section className="content-section empty-state"><i className="bi bi-file-earmark-text" /><h1>Policy not found</h1><p>Choose an available policy from the footer.</p><Link className="primary-btn" to="/">Return home</Link></section>
  }

  const sectionId = (title: string, index: number) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `policy-section-${index + 1}`
  const published = publishedDocument?.slug === slug ? publishedDocument : null
  const publicationError = failedSlug === slug
  const sections = published ? parseSections(published.content) : document.sections
  const title = published?.title ?? document.title
  const category = published?.category ?? document.category

  return (
    <article className="legal-page">
      <nav className="legal-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><i className="bi bi-chevron-right" aria-hidden="true" /><span>{title}</span></nav>
      <header className="legal-header">
        <span className="eyebrow">{category}</span>
        {!published && <span className="draft-badge"><i className="bi bi-exclamation-circle" /> DRAFT — NOT IN EFFECT</span>}
        <h1>{title}</h1>
        <p>{published ? 'Current published document.' : document.intro}</p>
        <div className="legal-meta"><span>Version {published?.version ?? '0.1-draft'}</span><span>{published ? `Effective date: ${published.effectiveAt}` : 'Prepared 19 December 2026'}</span>{!published && <span>Effective date: pending owner and legal approval</span>}</div>
        {!published && <p className="legal-review-notice">This working draft is for review only. It is not legal advice, has not been approved by the business or reviewed by qualified Kenyan counsel, and must not be presented as an effective policy.</p>}
        {publicationError && <p className="legal-review-notice" role="status">The published version could not be checked. The clearly marked draft is shown instead.</p>}
        <div className="legal-actions">
          <button type="button" onClick={() => window.print()}><i className="bi bi-printer" /> Print {published ? 'document' : 'draft'}</button>
          <Link to="/contact-us?category=legal"><i className="bi bi-chat-square-text" /> Ask a question</Link>
        </div>
      </header>
      <div className="legal-layout">
        <aside className="legal-toc"><h2>On this page</h2><ol>{sections.map((section, index) => <li key={`${section.title}-${index}`}><a href={`#${sectionId(section.title, index)}`}>{section.title}</a></li>)}</ol></aside>
        <div className="legal-content">
          {sections.map((section, index) => (
            <section id={sectionId(section.title, index)} key={`${section.title}-${index}`}>
              <h2><span>{String(index + 1).padStart(2, '0')}</span>{section.title}</h2>
              <p style={published ? { whiteSpace: 'pre-wrap' } : undefined}>{section.content}</p>
            </section>
          ))}
          <section className="related-policies"><h2>Related policies</h2><div>{document.related.map((relatedSlug) => {
            const related = getLegalDocument(relatedSlug)
            return related ? <Link key={relatedSlug} to={`/${relatedSlug}`}>{related.title}<i className="bi bi-arrow-up-right" /></Link> : null
          })}</div></section>
          <button className="back-to-top" type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><i className="bi bi-arrow-up" /> Back to top</button>
        </div>
      </div>
      {slug === 'privacy-policy' && <section className="privacy-request-section"><span className="eyebrow">Privacy rights</span><h2>Make a privacy request</h2><p>Use this form to ask about access, correction, deletion or another privacy request. We will not ask you to provide a password or payment PIN.</p><ContactForm privacyRequest /></section>}
      {i18n.language.startsWith('sw') && !published && <p className="translation-review-note">Tafsiri ya kisheria ya Kiswahili inasubiri uhakiki wa kitaalamu. Rasimu ya Kiingereza imeonyeshwa.</p>}
    </article>
  )
}

function parseSections(content: string): Array<{ title: string; content: string }> {
  const sections: Array<{ title: string; content: string }> = []
  let title = 'Policy'
  let paragraphs: string[] = []
  for (const line of content.split(/\r?\n/)) {
    const heading = /^#{1,3}\s+(.+)$/.exec(line)
    if (heading) {
      if (paragraphs.length) sections.push({ title, content: paragraphs.join('\n').trim() })
      title = heading[1].trim()
      paragraphs = []
    } else {
      paragraphs.push(line)
    }
  }
  if (paragraphs.length) sections.push({ title, content: paragraphs.join('\n').trim() })
  return sections.filter((section) => section.content)
}
