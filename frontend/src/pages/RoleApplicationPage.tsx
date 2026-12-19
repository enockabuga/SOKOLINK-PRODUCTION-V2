import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { isUploadedFile, uploadStoredFile, type PrivateFilePurpose, type StorageBucket, type UploadedFile } from '../services/fileStorage'

type ApplicationRole = 'VENDOR' | 'RIDER'
interface Application {
  id: string
  status: string
  created_at: string
  payload: Record<string, string>
}

const vendorFileOptions: Array<{ value: PrivateFilePurpose; label: string }> = [
  { value: 'vendor_registration', label: 'Business registration document' },
  { value: 'vendor_permit', label: 'Business permit' },
]
const riderFileOptions: Array<{ value: PrivateFilePurpose; label: string }> = [
  { value: 'rider_identity', label: 'Identity document' },
  { value: 'rider_license', label: 'Driving licence' },
  { value: 'vehicle_registration', label: 'Vehicle registration' },
  { value: 'vehicle_insurance', label: 'Vehicle insurance' },
]

export default function RoleApplicationPage({ role }: { role: ApplicationRole }) {
  const { i18n } = useTranslation()
  const sw = i18n.language.startsWith('sw')
  const [userId, setUserId] = useState('')
  const [approved, setApproved] = useState(false)
  const [application, setApplication] = useState<Application | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [documents, setDocuments] = useState<UploadedFile[]>([])
  const [documentPurpose, setDocumentPurpose] = useState<PrivateFilePurpose>(role === 'RIDER' ? 'rider_identity' : 'vendor_registration')
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    let active = true
    async function loadStatus() {
      if (!supabase) return
      const { data: userResult, error: userError } = await supabase.auth.getUser()
      if (!active) return
      if (userError || !userResult.user) {
        setLoading(false)
        return
      }
      setUserId(userResult.user.id)
      const { data: roles, error: roleError } = await supabase.from('user_roles')
        .select('role,approved')
        .eq('user_id', userResult.user.id)
        .eq('role', role)
      if (!active) return
      if (roleError) {
        setError(sw ? 'Hali ya ruhusa haiwezi kuthibitishwa.' : 'Your role approval could not be verified.')
        setLoading(false)
        return
      }
      setApproved(Boolean(roles?.some((item) => item.approved)))
      const { data, error: applicationError } = await supabase.from('role_applications')
        .select('id,status,created_at,payload')
        .eq('user_id', userResult.user.id)
        .eq('role', role)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (!active) return
      if (applicationError) setError(sw ? 'Hali ya ombi haiwezi kupakiwa.' : 'Your application status could not be loaded.')
      else if (data) setApplication(data as Application)
      setLoading(false)
    }
    void loadStatus().catch(() => {
      if (active) {
        setError(sw ? 'Huduma ya maombi haipatikani.' : 'The application service could not be reached.')
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [role, sw])

  useEffect(() => {
    let active = true
    async function loadDocuments() {
      if (!supabase || !application?.id) {
        setDocuments([])
        return
      }
      const { data, error: documentError } = await supabase.from('uploaded_files')
        .select('id,application_id,bucket_id,storage_path,original_filename,content_type,file_size,purpose,verification_status,created_at')
        .eq('application_id', application.id)
        .order('created_at', { ascending: false })
      if (!active) return
      if (documentError) {
        setError(sw ? 'Hati za ombi haziwezi kupakiwa.' : 'Application documents could not be loaded.')
        return
      }
      const savedDocuments: UploadedFile[] = []
      for (const document of data ?? []) {
        if (!isUploadedFile(document)) throw new Error('The saved application document record is invalid.')
        savedDocuments.push(document)
      }
      setDocuments(savedDocuments)
    }
    void loadDocuments().catch(() => {
      if (active) setError(sw ? 'Huduma ya hati haipatikani.' : 'The document service could not be reached.')
    })
    return () => { active = false }
  }, [application?.id, sw])

  const roleLabel = role === 'VENDOR' ? (sw ? 'Muuzaji' : 'Vendor') : (sw ? 'Msafirishaji' : 'Rider')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !userId) return
    const form = event.currentTarget
    setSubmitting(true)
    setError('')
    setNotice('')
    const values = new FormData(form)
    const payload = {
      business_name: role === 'VENDOR' ? String(values.get('business_name') ?? '') : '',
      business_description: role === 'VENDOR' ? String(values.get('business_description') ?? '') : '',
      service_area: String(values.get('service_area') ?? ''),
      experience: String(values.get('experience') ?? ''),
      identity_confirmation: role === 'RIDER' && values.get('identity_confirmation') === 'on',
    }
    try {
      const { data, error: submitError } = await supabase.rpc('submit_role_application', {
        p_role: role,
        p_payload: payload,
      })
      if (submitError) throw submitError
      const applicationData = data as Application
      if (!applicationData?.id) throw new Error('The server did not return an application reference.')
      setApplication(applicationData)
      setNotice(sw ? 'Ombi lako limewasilishwa kwa ukaguzi.' : 'Your application has been submitted for review.')
      form.reset()
    } catch {
      setError(sw
        ? 'Ombi halikuweza kuwasilishwa. Angalia taarifa zako na ujaribu tena.'
        : 'Your application could not be submitted. Check the details and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function uploadDocuments(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!application || !supabase) return
    const form = event.currentTarget
    const values = new FormData(form)
    const files = values.getAll('documents').filter((value): value is File => value instanceof File && value.size > 0)
    if (!files.length) {
      setError(sw ? 'Chagua angalau hati moja.' : 'Choose at least one document to upload.')
      return
    }
    if (files.length > 5) {
      setError(sw ? 'Pakia hadi hati tano kwa wakati mmoja.' : 'Upload up to five documents at a time.')
      return
    }
    const purposeValue = String(values.get('purpose'))
    const purposeOptions = role === 'VENDOR' ? vendorFileOptions : riderFileOptions
    const selectedOption = purposeOptions.find((option) => option.value === purposeValue)
    if (!selectedOption) {
      setError(sw ? 'Chagua aina sahihi ya hati.' : 'Choose a valid document type.')
      return
    }
    const purpose = selectedOption.value
    const bucket: StorageBucket = role === 'VENDOR' ? 'vendor-documents' : 'rider-documents'
    setUploading(true)
    setError('')
    setNotice('')
    try {
      const savedFiles: UploadedFile[] = []
      for (const file of files) {
        savedFiles.push(await uploadStoredFile(file, bucket, purpose, application.id))
      }
      setDocuments((current) => [...savedFiles, ...current])
      setNotice(sw ? 'Hati zimehifadhiwa kwa usalama.' : 'Your documents were securely uploaded and saved.')
      form.reset()
      setDocumentPurpose(role === 'RIDER' ? 'rider_identity' : 'vendor_registration')
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : (sw ? 'Hati hazikuweza kupakiwa.' : 'The documents could not be uploaded.'))
    } finally {
      setUploading(false)
    }
  }

  return (
    <section className="role-application-page">
      <header><span className="eyebrow">{sw ? 'Kujiunga na SokoLink' : 'Join SokoLink'}</span><h1>{sw ? `Omba akaunti ya ${roleLabel}` : `Apply for a ${roleLabel} account`}</h1><p>{sw ? 'Ombi lako litakaguliwa na msimamizi. Ruhusa ya dashibodi itatolewa baada ya kuidhinishwa.' : 'Your application will be reviewed by an administrator. Workspace access is granted only after approval.'}</p></header>
      {!isSupabaseConfigured && <div className="role-application-alert" role="alert">{sw ? 'Uthibitishaji wa Supabase haujasanidiwa katika tovuti hii.' : 'Authentication is not configured for this deployment. Applications cannot be submitted.'}</div>}
      {!userId && isSupabaseConfigured && !loading && <div className="role-application-alert"><p>{sw ? 'Ingia au fungua akaunti ya mteja kabla ya kuomba. Akaunti moja inaweza kuwa na majukumu mengi yaliyoidhinishwa.' : 'Sign in or create a customer account before applying. One account can keep multiple independently approved roles.'}</p><Link className="primary-btn" to={`/${role.toLowerCase()}/login?returnTo=${encodeURIComponent(`/${role.toLowerCase()}/apply`)}`}>{sw ? 'Ingia ili kuendelea' : `Sign in to continue as ${roleLabel}`}</Link> <Link to="/customer/register">{sw ? 'Fungua akaunti ya mteja' : 'Create a free customer account'}</Link></div>}
      {loading && <p role="status">{sw ? 'Inapakia hali ya akaunti…' : 'Loading account status…'}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-feedback" role="status">{notice}</p>}
      {approved && <div className="role-application-alert role-application-approved"><p>{sw ? 'Ombi lako limeidhinishwa.' : `Your ${roleLabel.toLowerCase()} role is approved.`}</p><Link className="primary-btn" to={`/${role.toLowerCase()}`}>{sw ? 'Fungua dashibodi' : `Open ${roleLabel.toLowerCase()} workspace`}</Link></div>}
      {application && !approved && <div className={`application-status application-status-${application.status.toLowerCase().replace(/[^a-z]+/g, '-')}`}><strong>{sw ? 'Hali ya ombi:' : 'Application status:'} {application.status}</strong><p>{application.status === 'Rejected'
        ? (sw ? 'Ombi limekataliwa. Unaweza kuwasiliana na timu ya usaidizi kwa maelezo.' : 'The application was not approved. Contact support if you need more information.')
        : application.status === 'Additional information required'
          ? (sw ? 'Timu ya ukaguzi inahitaji taarifa zaidi.' : 'The review team needs additional information.')
          : (sw ? 'Dashibodi itafunguliwa baada ya kuidhinishwa.' : 'Workspace access will become available after approval.')}</p></div>}
      {application && <section className="application-documents">
        <h2>{sw ? 'Hati za uthibitishaji' : 'Verification documents'}</h2>
        <p>{sw ? 'Hati hupakiwa kwenye hifadhi ya faragha na huonekana tu kwa akaunti yako na wakaguzi walioidhinishwa. Usitume taarifa za benki au nywila.' : 'Documents are stored in a private bucket and visible only to your account and authorized reviewers. Never upload passwords or bank credentials.'}</p>
        {documents.length > 0 && <ul>{documents.map((document) => <li key={document.id}><span>{document.original_filename} · {document.verification_status}</span><small>{(document.file_size / 1024 / 1024).toFixed(2)} MB</small></li>)}</ul>}
        {!approved && !['Rejected','Revoked','Suspended'].includes(application.status) && <form className="role-application-form" onSubmit={(event) => { void uploadDocuments(event) }}>
          <label>{sw ? 'Aina ya hati' : 'Document type'}<select name="purpose" value={documentPurpose} onChange={(event) => { const selected = (role === 'VENDOR' ? vendorFileOptions : riderFileOptions).find((option) => option.value === event.target.value); if (selected) setDocumentPurpose(selected.value) }}>{(role === 'VENDOR' ? vendorFileOptions : riderFileOptions).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          <label>{sw ? 'Chagua hati (JPG, PNG, WebP au PDF)' : 'Select documents (JPG, PNG, WebP or PDF)'}<input type="file" name="documents" accept="image/jpeg,image/png,image/webp,application/pdf" multiple required /></label>
          <p>{sw ? 'Hadi faili tano, kila moja isiyozidi MB 10. Hati za utambulisho za msafirishaji lazima zikaguliwe kabla ya kuidhinishwa.' : 'Up to five files, maximum 10 MB each. Rider identity documents must be reviewed before approval.'}</p>
          <button className="primary-btn" type="submit" disabled={uploading}>{uploading ? (sw ? 'Inapakia…' : 'Uploading…') : (sw ? 'Pakia hati kwa usalama' : 'Upload documents securely')}</button>
        </form>}
      </section>}
      {userId && !approved && (!application || ['Rejected','Revoked'].includes(application.status)) && <form className="role-application-form" onSubmit={(event) => { void submit(event) }}>
        {role === 'VENDOR' && <label>{sw ? 'Jina la duka au biashara' : 'Store or business name'}<input name="business_name" required minLength={2} maxLength={120} /></label>}
        {role === 'VENDOR' && <label>{sw ? 'Maelezo ya biashara' : 'Business description'}<textarea name="business_description" required minLength={20} maxLength={2000} rows={4} /></label>}
        <label>{sw ? 'Kaunti au eneo la huduma' : 'County or service area'}<input name="service_area" required minLength={2} maxLength={120} placeholder={sw ? 'Mfano: Nairobi' : 'For example: Nairobi'} /></label>
        <label>{sw ? 'Uzoefu husika (hiari)' : 'Relevant experience (optional)'}<textarea name="experience" rows={3} maxLength={2000} /></label>
        {role === 'RIDER' && <label className="role-identity-confirmation"><input type="checkbox" name="identity_confirmation" required /> <span>{sw ? 'Ninakubali kuwasilisha hati halali za utambulisho kwa mchakato salama wa uthibitishaji. Usiweke nambari ya kitambulisho katika fomu hii.' : 'I can provide valid identity documents through a secure verification process. Do not enter identity numbers in this form.'}</span></label>}
        <p>{sw ? 'Usiweke nambari za kitambulisho, taarifa za benki au nenosiri katika fomu hii.' : 'Do not enter identity numbers, bank details or passwords in this form.'}</p>
        <button className="primary-btn" type="submit" disabled={!userId || submitting}>{submitting ? (sw ? 'Inatuma…' : 'Submitting…') : (sw ? 'Wasilisha ombi' : 'Submit application')}</button>
      </form>}
      <p className="role-application-footer"><Link to={`/${role.toLowerCase()}/login`}>{sw ? 'Rudi kwenye kuingia' : `Back to ${roleLabel.toLowerCase()} login`}</Link> · <Link to="/customer/login">{sw ? 'Ingia kama mteja' : 'Sign in as customer'}</Link></p>
    </section>
  )
}
