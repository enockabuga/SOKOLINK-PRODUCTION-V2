import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { getStoredFileUrl, isUploadedFile, type UploadedFile } from '../../services/fileStorage'

interface RoleApplication {
  id: string
  user_id: string
  role: 'VENDOR' | 'RIDER'
  status: string
  payload: Record<string, string>
  created_at: string
}

const reviewStatuses = ['Under review', 'Additional information required', 'Approved', 'Rejected', 'Suspended', 'Revoked']

export default function RoleApplicationsPage() {
  const [applications, setApplications] = useState<RoleApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [identityVerified, setIdentityVerified] = useState<Record<string, boolean>>({})
  const [filesByApplication, setFilesByApplication] = useState<Record<string, UploadedFile[]>>({})
  const [fileUrls, setFileUrls] = useState<Record<string, string>>({})
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({})
  const [busyFileId, setBusyFileId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) {
        setLoading(false)
        return
      }
      const { data, error: loadError } = await supabase.from('role_applications')
        .select('id,user_id,role,status,payload,created_at')
        .order('created_at', { ascending: false })
        .limit(100)
      if (!active) return
      if (loadError) setError('Role applications could not be loaded. Complete administrator MFA and verify database permissions.')
      else {
        const loadedApplications = (data ?? []) as RoleApplication[]
        setApplications(loadedApplications)
        if (loadedApplications.length) {
          const { data: fileRows, error: filesError } = await supabase.from('uploaded_files')
            .select('id,application_id,bucket_id,storage_path,original_filename,content_type,file_size,purpose,verification_status,created_at')
            .in('application_id', loadedApplications.map((application) => application.id))
            .order('created_at', { ascending: false })
          if (filesError) throw filesError
          const grouped: Record<string, UploadedFile[]> = {}
          for (const row of fileRows ?? []) {
            if (!isUploadedFile(row) || !row.application_id) throw new Error('An application document record is invalid.')
            grouped[row.application_id] ??= []
            grouped[row.application_id].push(row)
          }
          setFilesByApplication(grouped)
        }
      }
      setLoading(false)
    }
    void load().catch(() => {
      if (active) {
        setError('The role application service could not be reached.')
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [])

  async function review(application: RoleApplication, status: string) {
    if (!supabase) return
    setBusyId(application.id)
    setError('')
    setNotice('')
    const { data, error: reviewError } = await supabase.rpc('review_role_application', {
      p_application_id: application.id,
      p_status: status,
      p_identity_verified: application.role === 'RIDER' && status === 'Approved' && identityVerified[application.id] === true,
      p_review_note: reviewNotes[application.id] ?? null,
    })
    if (reviewError || !data) {
      setError('The decision could not be saved. Confirm your Admin or Super Admin role and MFA.')
      setBusyId('')
      return
    }

    setApplications((current) => current.map((item) => item.id === application.id ? { ...item, status } : item))
    setNotice(`${application.role} application updated: ${status}.`)
    setBusyId('')
  }

  async function createDocumentLink(file: UploadedFile) {
    try {
      const url = await getStoredFileUrl(file)
      setFileUrls((current) => ({ ...current, [file.id]: url }))
    } catch {
      setError('A secure document link could not be created. Check Storage permissions and try again.')
    }
  }

  async function reviewFile(file: UploadedFile, status: 'Verified' | 'Rejected' | 'Additional information required') {
    if (!supabase) return
    setBusyFileId(file.id)
    setError('')
    const { data, error: fileError } = await supabase.rpc('review_uploaded_file', {
      p_file_id: file.id,
      p_status: status,
      p_review_note: reviewNotes[file.application_id ?? ''] ?? null,
    })
    if (fileError || !isUploadedFile(data)) {
      setError('The document review could not be saved. Confirm your Admin or Super Admin role and MFA.')
      setBusyFileId('')
      return
    }
    setFilesByApplication((current) => ({
      ...current,
      [data.application_id ?? '']: (current[data.application_id ?? ''] ?? []).map((item) => item.id === data.id ? data : item),
    }))
    setNotice(`Document review saved: ${status}.`)
    setBusyFileId('')
  }

  return (
    <section className="role-applications-page">
      <header><span className="eyebrow">Administrator workspace</span><h1>Role applications</h1><p>Review vendor and rider applications. Approval grants the requested role without changing any other approved roles on the account.</p></header>
      {(error || notice) && <p className={error ? 'form-error' : 'form-feedback'} role={error ? 'alert' : 'status'}>{error || notice}</p>}
      {loading ? <p role="status">Loading applications…</p> : error && !applications.length ? <p>Applications are not available.</p> : applications.length === 0 ? <p className="role-applications-empty">There are no applications to review.</p> : <div className="role-applications-list">
        {applications.map((application) => <article key={application.id}>
          <div className="role-application-card-heading"><div><span className="eyebrow">{application.role} · {application.status}</span><h2>{application.payload.business_name || (application.role === 'RIDER' ? 'Rider application' : 'Vendor application')}</h2></div><time dateTime={application.created_at}>{new Date(application.created_at).toLocaleDateString()}</time></div>
          <p>Applicant account: <code>{application.user_id}</code></p>
          <p>Service area: {application.payload.service_area || 'Not provided'}</p>
          {application.payload.experience && <p className="role-application-experience">{application.payload.experience}</p>}
          {application.payload.business_description && <p>{application.payload.business_description}</p>}
          <section className="admin-application-documents"><h3>Secure documents</h3>
            {(filesByApplication[application.id] ?? []).length === 0 ? <p>No documents have been uploaded.</p> : <ul>{filesByApplication[application.id].map((file) => <li key={file.id}>
              <div><strong>{file.original_filename}</strong><span>{file.purpose.replaceAll('_', ' ')} · {file.verification_status}</span><small>{(file.file_size / 1024 / 1024).toFixed(2)} MB</small></div>
              {fileUrls[file.id] ? <a href={fileUrls[file.id]} target="_blank" rel="noreferrer">Open secure document</a> : <button type="button" onClick={() => { void createDocumentLink(file) }}>Create secure review link</button>}
              {file.verification_status === 'Pending' && <div className="role-application-review-actions">{(['Verified', 'Rejected', 'Additional information required'] as const).map((status) => <button key={status} type="button" disabled={busyFileId === file.id} onClick={() => { void reviewFile(file, status) }}>{busyFileId === file.id ? 'Saving…' : status}</button>)}</div>}
            </li>)}</ul>}
          </section>
          {application.role === 'RIDER' && <p>Rider identity documents must be marked Verified above and attested before activation.</p>}
          {!['Approved','Rejected','Revoked'].includes(application.status) && <label className="role-review-note">Review note<textarea maxLength={2000} rows={2} value={reviewNotes[application.id] ?? ''} onChange={(event) => setReviewNotes((current) => ({ ...current, [application.id]: event.target.value }))} /></label>}
          {application.role === 'RIDER' && !['Approved','Rejected','Revoked'].includes(application.status) && <label className="role-identity-confirmation"><input type="checkbox" checked={identityVerified[application.id] ?? false} onChange={(event) => setIdentityVerified((current) => ({ ...current, [application.id]: event.target.checked }))} /> <span>I confirm I verified the rider's identity documents through the approved secure process. Do not approve before verification.</span></label>}
          {!['Approved','Rejected','Revoked'].includes(application.status) && <div className="role-application-review-actions">{reviewStatuses.map((status) => <button key={status} type="button" className={status === 'Approved' ? 'primary-btn' : 'secondary-btn'} disabled={busyId === application.id || (application.role === 'RIDER' && status === 'Approved' && !identityVerified[application.id])} onClick={() => { void review(application, status) }}>{busyId === application.id ? 'Saving…' : status}</button>)}</div>}
        </article>)}
      </div>}
      <p className="role-application-footer"><Link to="/admin">Back to admin workspace</Link></p>
    </section>
  )
}
