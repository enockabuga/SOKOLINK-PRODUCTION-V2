import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'

type SettingsGroup = 'marketplace_identity' | 'public_contact' | 'application_links'
type SettingsValues = Record<string, string>
interface LegalDocument {
  id: string
  slug: string
  title: string
  category: string
  language: 'en' | 'sw'
  publication_status: string
}

const settingsFields: Record<SettingsGroup, Array<{ key: string; label: string; type?: string }>> = {
  marketplace_identity: [
    { key: 'name', label: 'Public business name' },
    { key: 'description', label: 'Footer description' },
    { key: 'mission', label: 'Mission' },
    { key: 'vision', label: 'Vision' },
    { key: 'country', label: 'Country' },
    { key: 'currency', label: 'Currency code' },
  ],
  public_contact: [
    { key: 'support_email', label: 'Public support email', type: 'email' },
    { key: 'support_phone', label: 'Public support phone' },
    { key: 'business_address', label: 'Public business address' },
    { key: 'website_url', label: 'Public website URL', type: 'url' },
  ],
  application_links: [
    { key: 'android_url', label: 'Android app URL', type: 'url' },
    { key: 'ios_url', label: 'iOS app URL', type: 'url' },
  ],
}

function toSettingsValues(value: unknown): SettingsValues {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
}

export default function SuperAdminPage({ tab }: { tab: 'business' | 'legal' }) {
  const [authorized, setAuthorized] = useState(false)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [userId, setUserId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState<Record<SettingsGroup, SettingsValues>>({
    marketplace_identity: {},
    public_contact: {},
    application_links: {},
  })
  const [documents, setDocuments] = useState<LegalDocument[]>([])
  const [selectedDocument, setSelectedDocument] = useState('')

  useEffect(() => {
    let active = true
    async function initialize() {
      if (!supabase) {
        return
      }
      const { data: userResult, error: userError } = await supabase.auth.getUser()
      if (!active) return
      if (userError || !userResult.user) {
        setError('Sign in with a configured SokoLink account to manage these settings.')
        setLoading(false)
        return
      }
      setUserId(userResult.user.id)
      const { data: roles, error: roleError } = await supabase.from('user_roles')
        .select('role,approved')
        .eq('user_id', userResult.user.id)
      if (!active) return
      if (roleError) {
        setError('Administrator access could not be verified.')
        setLoading(false)
        return
      }
      if (!roles?.some((role) => role.role === 'SUPER_ADMIN' && role.approved)) {
        setLoading(false)
        return
      }
      setAuthorized(true)
      if (tab === 'business') {
        const { data, error: settingsError } = await supabase.from('business_settings')
          .select('setting_key,value')
          .in('setting_key', Object.keys(settingsFields))
        if (!active) return
        if (settingsError) setError('Business information could not be loaded.')
        else if (data) {
          setSettings((current) => {
            const next = { ...current }
            for (const row of data) {
              if (row.setting_key in next) next[row.setting_key as SettingsGroup] = toSettingsValues(row.value)
            }
            return next
          })
        }
      } else {
        const { data, error: documentsError } = await supabase.from('legal_documents')
          .select('id,slug,title,category,language,publication_status')
          .order('updated_at', { ascending: false })
        if (!active) return
        if (documentsError) setError('Legal documents could not be loaded.')
        else {
          const rows = (data ?? []) as LegalDocument[]
          setDocuments(rows)
          if (rows[0]) setSelectedDocument(`${rows[0].slug}:${rows[0].language}`)
        }
      }
      if (active) setLoading(false)
    }
    void initialize().catch(() => {
      if (active) {
        setError('The administration service could not be reached.')
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [tab])

  async function saveBusiness(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !userId) return
    setSaving(true)
    setError('')
    setNotice('')
    const formData = new FormData(event.currentTarget)
    try {
      for (const group of Object.keys(settingsFields) as SettingsGroup[]) {
        const value = Object.fromEntries(settingsFields[group].map(({ key }) => [key, String(formData.get(`${group}.${key}`) ?? '').trim()]))
        const { error: saveError } = await supabase.from('business_settings').upsert({
          setting_key: group,
          value,
          is_public: true,
          updated_by: userId,
        }, { onConflict: 'setting_key' })
        if (saveError) throw saveError
      }
      setSettings((current) => {
        const next = { ...current }
        for (const group of Object.keys(settingsFields) as SettingsGroup[]) {
          next[group] = Object.fromEntries(settingsFields[group].map(({ key }) => [key, String(formData.get(`${group}.${key}`) ?? '').trim()]))
        }
        return next
      })
      setNotice('Public business information saved.')
    } catch {
      setError('Business information could not be saved. Check your connection and permissions, then try again.')
    } finally {
      setSaving(false)
    }
  }

  async function saveLegal(form: HTMLFormElement, publish: boolean) {
    if (!supabase) return
    setSaving(true)
    setError('')
    setNotice('')
    const values = new FormData(form)
    const savedSlug = String(values.get('slug') ?? '').trim()
    const savedLanguage = String(values.get('language') ?? 'en')
    try {
      const { data, error: saveError } = await supabase.rpc('save_legal_document_version', {
        p_slug: savedSlug,
        p_title: String(values.get('title') ?? '').trim(),
        p_category: String(values.get('category') ?? '').trim(),
        p_language: savedLanguage,
        p_version: String(values.get('version') ?? '').trim(),
        p_content: String(values.get('content') ?? '').trim(),
        p_effective_at: String(values.get('effective_at') ?? '') || null,
        p_publish: publish,
        p_confirm_approval: values.get('confirm_approval') === 'on',
      })
      if (saveError) throw saveError
      const result = Array.isArray(data) ? data[0] as { document_id: string; version_id: string } | undefined : undefined
      if (!result?.version_id) throw new Error('No version was returned')
      setNotice(publish ? 'The approved legal version is published.' : 'Draft version saved. It is not in effect.')
      const { data: updated } = await supabase.from('legal_documents')
        .select('id,slug,title,category,language,publication_status')
        .order('updated_at', { ascending: false })
      if (updated) {
        setDocuments(updated as LegalDocument[])
        setSelectedDocument(`${savedSlug}:${savedLanguage}`)
      }
    } catch {
      setError('The legal version could not be saved. Check the version number, required fields and administrator permissions.')
    } finally {
      setSaving(false)
    }
  }

  if (!isSupabaseConfigured) {
    return <AdminMessage title="Super Admin settings" message="Connect a Supabase project and configure authentication before using the administration tools." />
  }
  if (loading) return <AdminMessage title="Verifying access" message="Checking your administrator session…" />
  if (!authorized) return <AdminMessage title="Super Admin access required" message={error || 'This area is restricted to an approved Super Admin account.'} />

  return (
    <main className="admin-console">
      <header className="admin-console-header">
        <div><span className="eyebrow">SokoLink administration</span><h1>{tab === 'business' ? 'Business information' : 'Legal document management'}</h1><p>Only publish public-facing information that has been verified and approved.</p></div>
        <nav aria-label="Super Admin settings"><Link className={tab === 'business' ? 'active' : ''} to="/admin/super/business-information">Business information</Link><Link className={tab === 'legal' ? 'active' : ''} to="/admin/super/legal-documents">Legal documents</Link><Link to="/admin/super/admin-access">Admin access</Link></nav>
      </header>
      {error && <p className="admin-alert admin-alert-error" role="alert">{error}</p>}
      {notice && <p className="admin-alert admin-alert-success" role="status">{notice}</p>}
      {tab === 'business'
        ? <form className="admin-form" onSubmit={(event) => { void saveBusiness(event) }}>
          {(Object.keys(settingsFields) as SettingsGroup[]).map((group) => <fieldset key={group}>
            <legend>{group === 'marketplace_identity' ? 'Company identity' : group === 'public_contact' ? 'Public contact details' : 'Application download links'}</legend>
            <p className="admin-field-help">{group === 'public_contact' ? 'Only provide contact details approved for public display.' : 'These values may appear in the public footer and company pages.'}</p>
            <div className="admin-field-grid">{settingsFields[group].map((field) => <label key={field.key}>{field.label}
              {field.key === 'description' || field.key === 'mission' || field.key === 'vision'
                ? <textarea name={`${group}.${field.key}`} rows={field.key === 'description' ? 3 : 2} value={settings[group][field.key] ?? ''} onChange={(event) => setSettings((current) => ({ ...current, [group]: { ...current[group], [field.key]: event.target.value } }))} />
                : <input name={`${group}.${field.key}`} type={field.type ?? 'text'} value={settings[group][field.key] ?? ''} onChange={(event) => setSettings((current) => ({ ...current, [group]: { ...current[group], [field.key]: event.target.value } }))} />}
            </label>)}</div>
          </fieldset>)}
          <button type="submit" className="primary-btn" disabled={saving}>{saving ? 'Saving…' : 'Save business information'}</button>
        </form>
        : <LegalDocumentEditor key={selectedDocument || 'new'} documents={documents} selectedSlug={selectedDocument} onSelect={setSelectedDocument} onSubmit={saveLegal} saving={saving} />}
    </main>
  )
}

function LegalDocumentEditor({ documents, selectedSlug, onSelect, onSubmit, saving }: {
  documents: LegalDocument[]
  selectedSlug: string
  onSelect: (slug: string) => void
  onSubmit: (form: HTMLFormElement, publish: boolean) => Promise<void>
  saving: boolean
}) {
  const selected = documents.find((document) => `${document.slug}:${document.language}` === selectedSlug)
  const selectedId = selected?.id
  const selectedLanguage = selected?.language
  const [version, setVersion] = useState('')
  const [content, setContent] = useState('')
  const [effectiveDate, setEffectiveDate] = useState('')
  const [language, setLanguage] = useState<'en' | 'sw'>(selectedLanguage ?? 'en')

  useEffect(() => {
    let active = true
    async function loadVersion() {
      if (!selectedId || !supabase) return
      const { data } = await supabase.from('legal_document_versions')
        .select('version,content_markdown,effective_at')
        .eq('document_id', selectedId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (active && data) {
        setVersion(data.version)
        setContent(data.content_markdown)
        setEffectiveDate(data.effective_at ?? '')
      }
    }
    void loadVersion()
    return () => { active = false }
  }, [selectedId, selectedLanguage])

  return (
    <form className="admin-form legal-admin-form" onSubmit={(event) => { event.preventDefault(); void onSubmit(event.currentTarget, false) }}>
      <fieldset>
        <legend>Document version</legend>
        <p className="admin-field-help">Drafts are private. Publishing requires an effective date and explicit confirmation that the text has been reviewed and approved by qualified counsel.</p>
        <label>Existing document<select value={selectedSlug} onChange={(event) => onSelect(event.target.value)}><option value="">Create a new document</option>{documents.map((document) => <option key={document.id} value={`${document.slug}:${document.language}`}>{document.title} ({document.language}, {document.publication_status})</option>)}</select></label>
        <div className="admin-field-grid">
          <label>URL slug<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={selected?.slug ?? ''} key={`slug-${selected?.id ?? 'new'}`} /></label>
          <label>Document title<input name="title" required minLength={3} maxLength={160} defaultValue={selected?.title ?? ''} key={`title-${selected?.id ?? 'new'}`} /></label>
          <label>Category<input name="category" required minLength={2} maxLength={80} defaultValue={selected?.category ?? 'Marketplace policy'} key={`category-${selected?.id ?? 'new'}`} /></label>
          <label>Language<select name="language" value={language} onChange={(event) => setLanguage(event.target.value as 'en' | 'sw')}><option value="en">English</option><option value="sw">Kiswahili</option></select></label>
          <label>Version number<input name="version" required maxLength={32} placeholder="1.0" value={version} onChange={(event) => setVersion(event.target.value)} /></label>
          <label>Effective date<input name="effective_at" type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} /></label>
        </div>
        <label>Document content (plain text / Markdown)<textarea name="content" required minLength={20} maxLength={100000} rows={16} value={content} onChange={(event) => setContent(event.target.value)} placeholder="Enter the reviewed document text. HTML is displayed as plain text." /></label>
        <label className="admin-approval"><input name="confirm_approval" type="checkbox" /> I confirm this exact version has been reviewed and approved by qualified counsel and is ready to take effect on the selected date.</label>
        <div className="admin-actions"><button type="submit" className="secondary-btn" disabled={saving}>{saving ? 'Saving…' : 'Save draft'}</button><button type="button" className="primary-btn" disabled={saving} onClick={(event) => { const form = event.currentTarget.form; if (form?.reportValidity()) void onSubmit(form, true) }}>{saving ? 'Publishing…' : 'Publish approved version'}</button></div>
      </fieldset>
    </form>
  )
}

function AdminMessage({ title, message }: { title: string; message: string }) {
  return <section className="admin-console admin-message"><span className="eyebrow">Restricted area</span><h1>{title}</h1><p>{message}</p><Link className="secondary-btn" to="/admin/login">Return to sign in</Link></section>
}
