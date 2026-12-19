import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'

export default function AdminAccessPage() {
  const [authorized, setAuthorized] = useState(false)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [userId, setUserId] = useState('')
  const [action, setAction] = useState<'grant' | 'revoke'>('grant')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    async function verifySuperAdmin() {
      if (!supabase) return
      const { data: currentUser, error: userError } = await supabase.auth.getUser()
      if (userError || !currentUser.user) {
        if (active) {
          setError('Sign in with an authorized Super Admin account.')
          setLoading(false)
        }
        return
      }
      const { data: roles, error: roleError } = await supabase.from('user_roles')
        .select('role,approved')
        .eq('user_id', currentUser.user.id)
        .eq('role', 'SUPER_ADMIN')
      if (!active) return
      if (roleError) setError('Super Admin permissions could not be verified.')
      else setAuthorized(Boolean(roles?.some((role) => role.approved)))
      setLoading(false)
    }
    void verifySuperAdmin().catch(() => {
      if (active) {
        setError('The administrator access service could not be reached.')
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !authorized) return
    setBusy(true)
    setError('')
    setNotice('')
    const form = event.currentTarget
    const values = new FormData(form)
    const targetUserId = String(values.get('user_id') ?? '').trim()
    try {
      const { error: saveError } = await supabase.rpc('set_admin_account_access', {
        p_user_id: targetUserId,
        p_enabled: action === 'grant',
      })
      if (saveError) throw saveError
      setNotice(action === 'grant' ? 'Administrator access granted. The account must enroll in TOTP MFA before accessing admin tools.' : 'Administrator access revoked.')
      form.reset()
      setUserId('')
    } catch {
      setError('The administrator access change failed. Verify the account UUID, your Super Admin role and MFA.')
    } finally {
      setBusy(false)
    }
  }

  if (!isSupabaseConfigured) return <section className="admin-console admin-message"><span className="eyebrow">Restricted area</span><h1>Admin access management</h1><p>Connect Supabase and configure authentication before assigning administrator access.</p></section>
  if (loading) return <section className="admin-console admin-message"><span className="eyebrow">Restricted area</span><h1>Verifying access</h1><p role="status">Checking your Super Admin account…</p></section>
  if (!authorized) return <section className="admin-console admin-message"><span className="eyebrow">Restricted area</span><h1>Super Admin access required</h1><p>{error || 'Only an approved Super Admin can assign administrator access.'}</p><Link className="secondary-btn" to="/admin/login">Return to Admin sign in</Link></section>

  return (
    <main className="admin-console">
      <header className="admin-console-header"><div><span className="eyebrow">Super Admin controls</span><h1>Admin access management</h1><p>Only grant access to known accounts. Every administrator must register a TOTP authenticator before using protected tools.</p></div><nav aria-label="Super Admin settings"><Link to="/admin/super/business-information">Business information</Link><Link to="/admin/super/legal-documents">Legal documents</Link><Link className="active" to="/admin/super/admin-access">Admin access</Link></nav></header>
      {error && <p className="admin-alert admin-alert-error" role="alert">{error}</p>}
      {notice && <p className="admin-alert admin-alert-success" role="status">{notice}</p>}
      <form className="admin-form" onSubmit={(event) => { void submit(event) }}>
        <fieldset><legend>Assign or revoke an Admin role</legend><p className="admin-field-help">Enter the target account's profile UUID. This action does not affect that account's Customer, Vendor or Rider approvals.</p>
          <div className="admin-field-grid">
            <label htmlFor="admin-target-user">Account UUID<input id="admin-target-user" name="user_id" type="text" required pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}" value={userId} onChange={(event) => setUserId(event.target.value)} autoComplete="off" /></label>
            <label htmlFor="admin-access-action">Action<select id="admin-access-action" value={action} onChange={(event) => setAction(event.target.value === 'revoke' ? 'revoke' : 'grant')}><option value="grant">Grant Admin access</option><option value="revoke">Revoke Admin access</option></select></label>
          </div>
          <label className="admin-approval"><input name="confirm" type="checkbox" required /> I have verified the target account and confirm this administrator access change.</label>
          <button type="submit" className="primary-btn" disabled={busy || !userId}>{busy ? 'Saving…' : action === 'grant' ? 'Grant Admin access' : 'Revoke Admin access'}</button>
        </fieldset>
      </form>
    </main>
  )
}
