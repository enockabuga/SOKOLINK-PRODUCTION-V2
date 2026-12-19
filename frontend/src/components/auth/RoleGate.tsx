import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'
import type { Role } from '../../types'

type DashboardRole = Extract<Role, 'CUSTOMER' | 'VENDOR' | 'RIDER' | 'ADMIN'>

export default function RoleGate({ role, children }: { role: DashboardRole; children: ReactNode }) {
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [authorized, setAuthorized] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    async function checkAccess() {
      if (!supabase) return
      const { data: userResult, error: userError } = await supabase.auth.getUser()
      if (!active) return
      if (userError || !userResult.user) {
        setMessage('Sign in to an approved account to access this workspace.')
        setLoading(false)
        return
      }
      const { data: roles, error: roleError } = await supabase.from('user_roles')
        .select('role,approved')
        .eq('user_id', userResult.user.id)
      if (!active) return
      if (roleError) {
        setMessage('Your account permissions could not be verified.')
        setLoading(false)
        return
      }
      const allowedRoles = role === 'ADMIN' ? ['ADMIN', 'SUPER_ADMIN'] : [role]
      const approved = roles?.some((userRole) => allowedRoles.includes(userRole.role) && userRole.approved)
      if (approved && role === 'ADMIN') {
        const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
        if (!active) return
        if (assuranceError || assurance.currentLevel !== 'aal2') {
          setMessage('Administrator access requires a verified authenticator challenge. Sign in again to complete MFA.')
          setLoading(false)
          return
        }
      }
      setAuthorized(Boolean(approved))
      if (!approved) setMessage(role === 'ADMIN'
        ? 'This account has not been authorized by a Super Admin.'
        : `This account does not have an approved ${role.toLowerCase()} role yet.`)
      setLoading(false)
    }
    void checkAccess().catch(() => {
      if (active) {
        setMessage('The authorization service could not be reached.')
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [role])

  if (authorized) return children
  const loginPath = `/${role.toLowerCase()}/login`
  return (
    <section className="role-gate">
      <span className="eyebrow">Protected workspace</span>
      <h1>{loading ? 'Verifying access…' : role === 'ADMIN' ? 'Administrator access required' : 'Approved account required'}</h1>
      <p role={loading ? 'status' : 'alert'}>{loading ? 'Checking your signed-in account and permissions.' : !isSupabaseConfigured ? 'Authentication is not configured for this deployment. No demo sign-in is available.' : message}</p>
      {!loading && isSupabaseConfigured && <Link className="primary-btn" to={loginPath}>Continue to {role.toLowerCase()} login</Link>}
      {!loading && isSupabaseConfigured && (role === 'VENDOR' || role === 'RIDER') && <Link className="role-gate-apply" to={`/${role.toLowerCase()}/apply`}>Apply for {role.toLowerCase()} access</Link>}
    </section>
  )
}
