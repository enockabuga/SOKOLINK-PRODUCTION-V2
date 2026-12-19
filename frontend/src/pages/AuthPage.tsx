import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { isSupabaseConfigured, setAuthRememberMe, supabase } from '../lib/supabase'
import type { Role } from '../types'

type AuthMode = 'login' | 'register' | 'forgot' | 'reset'
type LoginRole = Extract<Role, 'CUSTOMER' | 'VENDOR' | 'RIDER' | 'ADMIN'>
type MfaState = { factorId: string; qrCode?: string; enrollment: boolean }

const roleDetails: Record<LoginRole, { label: string; icon: string; headline: string; description: string; image: string }> = {
  CUSTOMER: { label: 'Customer', icon: 'bi-cart3', headline: 'Your everyday finds, all in one place.', description: 'Discover trusted Kenyan sellers and shop local with confidence.', image: 'https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?auto=format&fit=crop&w=1200&q=85' },
  VENDOR: { label: 'Vendor', icon: 'bi-shop', headline: 'Bring your business to more people.', description: 'Manage your storefront and grow your reach across Kenya.', image: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1200&q=85' },
  RIDER: { label: 'Rider', icon: 'bi-bicycle', headline: 'Deliver opportunity, one trip at a time.', description: 'Access your delivery workspace after rider verification and approval.', image: '' },
  ADMIN: { label: 'Admin', icon: 'bi-shield-lock', headline: 'A marketplace built on trust.', description: 'Securely manage SokoLink operations and platform access.', image: '' },
}

const rolePaths: LoginRole[] = ['CUSTOMER', 'VENDOR', 'RIDER', 'ADMIN']

export default function AuthPage({ mode, role }: { mode: AuthMode; role?: LoginRole }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { i18n } = useTranslation()
  const sw = i18n.language.startsWith('sw')
  const [legalVersions, setLegalVersions] = useState<Record<string, string>>({})
  const [legalLoaded, setLegalLoaded] = useState(!isSupabaseConfigured)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [applicationStatus, setApplicationStatus] = useState('')
  const [mfa, setMfa] = useState<MfaState | null>(null)
  const [mfaCode, setMfaCode] = useState('')
  const roleInfo = role ? roleDetails[role] : undefined
  const dedicated = Boolean(role)
  const genericTitle = mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Create your account' : mode === 'reset' ? 'Choose a new password' : 'Reset your password'
  const title = roleInfo
    ? mode === 'forgot' ? (sw ? 'Weka upya nenosiri' : 'Reset your password')
      : mode === 'reset' ? (sw ? 'Weka nenosiri jipya' : 'Choose a new password')
        : mode === 'register' ? (sw ? 'Fungua akaunti ya mteja' : 'Create your customer account')
          : sw ? `Ingia kama ${roleInfo.label === 'Customer' ? 'Mteja' : roleInfo.label === 'Vendor' ? 'Muuzaji' : roleInfo.label === 'Rider' ? 'Msafirishaji' : 'Msimamizi'}` : `${roleInfo.label} sign in`
    : genericTitle

  const beginAdminMfa = useCallback(async (userId: string) => {
    if (!supabase) throw new Error('Authentication is unavailable.')
    const { data: roles, error: rolesError } = await supabase.from('user_roles')
      .select('role,approved')
      .eq('user_id', userId)
      .in('role', ['ADMIN', 'SUPER_ADMIN'])
    if (rolesError) throw rolesError
    if (!roles?.some((item) => item.approved)) {
      setErrorMessage(sw ? 'Akaunti hii haijaidhinishwa na Msimamizi Mkuu.' : 'This account has not been authorized by a Super Admin.')
      return
    }
    const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (assuranceError) throw assuranceError
    if (assurance.currentLevel === 'aal2') {
      navigate('/admin', { replace: true })
      return
    }
    const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors()
    if (factorsError) throw factorsError
    const verifiedFactor = factors.totp.find((factor) => factor.status === 'verified')
    if (verifiedFactor) {
      setMfa({ factorId: verifiedFactor.id, enrollment: false })
      return
    }
    const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'SokoLink administrator',
    })
    if (enrollError) throw enrollError
    setMfa({ factorId: enrolled.id, qrCode: enrolled.totp.qr_code, enrollment: true })
  }, [navigate, sw])

  useEffect(() => {
    let active = true
    async function loadCurrentPolicies() {
      if (!supabase || mode !== 'register') return
      const { data, error } = await supabase.from('legal_documents')
        .select('slug,current_version_id')
        .in('slug', ['terms-and-conditions', 'privacy-policy'])
        .eq('language', 'en')
        .eq('publication_status', 'Published')
      if (!active) return
      if (!error && data) setLegalVersions(Object.fromEntries(data.filter((row) => row.current_version_id).map((row) => [row.slug, row.current_version_id as string])))
      setLegalLoaded(true)
    }
    void loadCurrentPolicies().catch(() => { if (active) setLegalLoaded(true) })
    return () => { active = false }
  }, [mode])

  useEffect(() => {
    let active = true
    async function routeExistingSession() {
      if (!supabase || mode !== 'login' || !role) return
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      if (!active) return
      if (sessionError) throw sessionError
      if (!sessionData.session) return
      const { data: currentUser, error: userError } = await supabase.auth.getUser()
      if (!active) return
      if (userError) {
        setErrorMessage(sw ? 'Hali ya kuingia haiwezi kuthibitishwa.' : 'Your sign-in session could not be verified.')
        return
      }
      if (!currentUser.user) return
      if (role === 'ADMIN') {
        await beginAdminMfa(currentUser.user.id)
        return
      }
      const { data: roles, error: rolesError } = await supabase.from('user_roles')
        .select('role,approved')
        .eq('user_id', currentUser.user.id)
      if (!active) return
      if (rolesError) throw rolesError
      if (roles?.some((item) => item.role === role && item.approved)) {
        navigate(`/${role.toLowerCase()}`, { replace: true })
        return
      }
      if (role === 'VENDOR' || role === 'RIDER') {
        const { data: applications, error: applicationError } = await supabase.from('role_applications')
          .select('status')
          .eq('user_id', currentUser.user.id)
          .eq('role', role)
          .order('created_at', { ascending: false })
          .limit(1)
        if (!active) return
        if (applicationError) throw applicationError
        setApplicationStatus(applications?.[0]?.status ?? '')
        if (!applications?.length) setErrorMessage(sw ? 'Wasilisha ombi ili kuomba jukumu hili.' : `Submit an application to request the ${role.toLowerCase()} role.`)
      } else {
        setErrorMessage(sw ? 'Akaunti hii haijaidhinishwa kufikia eneo hili.' : 'This account is not authorized to access this workspace.')
      }
    }
    void routeExistingSession().catch(() => {
      if (active) setErrorMessage(sw ? 'Ruhusa za akaunti hazikuweza kuthibitishwa.' : 'Your account permissions could not be verified.')
    })
    return () => { active = false }
  }, [beginAdminMfa, mode, navigate, role, sw])

  async function completeMfa() {
    if (!supabase || !mfa || !mfaCode.trim()) return
    setSubmitting(true)
    setErrorMessage('')
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: mfa.factorId, code: mfaCode.trim() })
      if (error) throw error
      const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (assuranceError || assurance.currentLevel !== 'aal2') throw new Error('Second-factor verification did not establish aal2.')
      setMfa(null)
      const returnTo = searchParams.get('returnTo')
      navigate(returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/admin', { replace: true })
    } catch {
      setErrorMessage(sw ? 'Msimbo wa uthibitishaji si sahihi au muda wake umeisha. Jaribu tena.' : 'The authenticator code is invalid or expired. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')
    if (!isSupabaseConfigured || !supabase) {
      setErrorMessage(sw ? 'Huduma salama ya akaunti haijasanidiwa. Kuingia na usajili haupatikani.' : 'Secure account authentication is not configured. Sign-in and registration are unavailable.')
      return
    }
    const values = new FormData(event.currentTarget)
    const identity = String(values.get('identity') ?? '').trim()
    const password = String(values.get('password') ?? '')
    setSubmitting(true)
    try {
      if (mode === 'login') {
        setAuthRememberMe(remember)
        const credentials = identity.includes('@') ? { email: identity, password } : { phone: identity, password }
        const { data, error } = await supabase.auth.signInWithPassword(credentials)
        if (error) throw error
        if (role === 'ADMIN') {
          await beginAdminMfa(data.user.id)
          return
        }
        const { data: roles, error: rolesError } = await supabase.from('user_roles')
          .select('role,approved')
          .eq('user_id', data.user.id)
        if (rolesError) throw rolesError
        if (role) {
          const roleApproved = roles?.some((item) => item.role === role && item.approved)
          if (roleApproved) {
            const returnTo = searchParams.get('returnTo')
            navigate(returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : `/${role.toLowerCase()}`, { replace: true })
            return
          }
          if (role === 'VENDOR' || role === 'RIDER') {
            const { data: applications, error: applicationError } = await supabase.from('role_applications')
              .select('status')
              .eq('user_id', data.user.id)
              .eq('role', role)
              .order('created_at', { ascending: false })
              .limit(1)
            if (applicationError) throw applicationError
            setApplicationStatus(applications?.[0]?.status ?? '')
            if (!applications?.length) {
              const returnTo = searchParams.get('returnTo')
              if (returnTo === `/${role.toLowerCase()}/apply`) {
                navigate(returnTo, { replace: true })
                return
              }
              setErrorMessage(sw ? 'Akaunti hii haina jukumu lililoidhinishwa. Wasilisha ombi ili kuendelea.' : `This account has no approved ${role.toLowerCase()} role. Submit an application to continue.`)
            }
          } else {
            setErrorMessage(sw ? 'Akaunti hii haina ruhusa ya kufikia eneo hili.' : 'This account is not authorized to access this workspace.')
          }
        } else if (roles?.some((item) => item.role === 'CUSTOMER' && item.approved)) {
          navigate('/customer', { replace: true })
        } else {
          setErrorMessage(sw ? 'Akaunti hii haina jukumu lililoidhinishwa.' : 'This account has no approved marketplace role.')
        }
      } else if (mode === 'forgot') {
        const resetPath = role ? `/${role.toLowerCase()}/reset-password` : '/reset-password'
        const { error } = await supabase.auth.resetPasswordForEmail(identity, { redirectTo: `${window.location.origin}${resetPath}` })
        if (error) throw error
        setSuccessMessage(sw ? 'Ikiwa akaunti inatumia anwani hii, kiungo cha kuweka upya nenosiri kimetumwa.' : 'If an account exists for this address, a password reset email has been sent.')
      } else if (mode === 'reset') {
        const { error } = await supabase.auth.updateUser({ password: String(values.get('password') ?? '') })
        if (error) throw error
        setSuccessMessage(sw ? 'Nenosiri limebadilishwa. Sasa unaweza kuingia.' : 'Your password has been updated. You can now sign in.')
      } else {
        if (String(values.get('password') ?? '').length < 8) {
          setErrorMessage(sw ? 'Nenosiri lazima liwe na angalau herufi 8.' : 'Your password must contain at least 8 characters.')
          return
        }
        const publishedRequired = Object.keys(legalVersions).length > 0
        const requiredVersions = ['terms-and-conditions', 'privacy-policy'].map((slug) => legalVersions[slug]).filter(Boolean)
        if (publishedRequired && (requiredVersions.length !== 2 || values.get('terms_ack') !== 'on' || values.get('privacy_ack') !== 'on')) {
          setErrorMessage(sw ? 'Kukubaliana na matoleo ya sasa ya Masharti na Sera ya Faragha kunahitajika.' : 'Please acknowledge the current Terms and Privacy versions.')
          return
        }
        const isEmail = identity.includes('@')
        const credentials = isEmail ? { email: identity, password } : { phone: identity, password }
        const { data, error } = await supabase.auth.signUp({
          ...credentials,
          options: { data: { full_name: String(values.get('full_name') ?? '').trim(), legal_acceptances: requiredVersions } },
        })
        if (error) throw error
        if (data.session) {
          navigate('/customer', { replace: true })
        } else {
          setErrorMessage(sw
            ? 'Akaunti imeundwa lakini kuingia kiotomatiki hakukuwezekana. Zima uthibitishaji wa barua pepe kwenye mipangilio ya Supabase Auth.'
            : 'The account was created, but automatic sign-in was not available. Turn off email confirmation in Supabase Auth settings to continue directly to your dashboard.')
        }
      }
    } catch {
      setErrorMessage(mode === 'login'
        ? (sw ? 'Kuingia kumeshindikana. Hakiki taarifa zako na ujaribu tena.' : 'Sign-in failed. Check your details and try again.')
        : mode === 'register'
          ? (sw ? 'Akaunti haikuweza kufunguliwa. Hakiki taarifa au wasiliana na msimamizi.' : 'Account creation failed. Check your details or contact the site administrator.')
          : mode === 'reset'
            ? (sw ? 'Nenosiri halikuweza kubadilishwa. Fungua kiungo cha hivi karibuni na ujaribu tena.' : 'The password could not be updated. Reopen the latest reset link and try again.')
            : (sw ? 'Ombi la kuweka upya nenosiri halikuweza kutumwa. Jaribu tena.' : 'The password reset could not be requested. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const sidePanel = roleInfo && mode === 'login'
  const displayName = role === 'ADMIN' ? (sw ? 'Msimamizi' : 'Admin') : roleInfo?.label.toLowerCase()
  const loginUrl = role ? `/${role.toLowerCase()}/login` : '/login'
  const forgotUrl = role ? `/${role.toLowerCase()}/forgot-password` : '/forgot-password'
  const registerUrl = role ? '/customer/register' : '/register'

  return (
    <section className={`auth-page${dedicated ? ' auth-page-dedicated' : ''}`}>
      {sidePanel && <aside className={`auth-visual auth-visual-${role?.toLowerCase()}`} style={roleInfo.image ? { backgroundImage: `linear-gradient(180deg,rgba(15,43,29,.28),rgba(15,43,29,.88)),url("${roleInfo.image}")` } : undefined}>
        <Link className="auth-visual-brand" to="/"><span className="brand-mark"><i className="bi bi-bag-check-fill" /></span><span>SokoLink</span></Link>
        <div className="auth-visual-copy"><span className="eyebrow">{sw ? 'SokoLink · Sokoni kwako' : 'SokoLink · Marketplace'}</span><h2>{sw ? role === 'CUSTOMER' ? 'Unachohitaji kila siku, sehemu moja.' : role === 'VENDOR' ? 'Fikisha biashara yako kwa watu wengi.' : role === 'RIDER' ? 'Fikisha fursa, safari baada ya safari.' : 'Soko linalojengwa kwa uaminifu.' : roleInfo.headline}</h2><p>{sw ? `Sehemu salama ya ${displayName} katika soko la SokoLink.` : roleInfo.description}</p></div>
        <span className="auth-visual-caption"><i className={`bi ${roleInfo.icon}`} /> {sw ? 'Imeundwa Kenya, kwa Kenya' : 'Made in Kenya, for Kenya'}</span>
      </aside>}
      <div className="auth-panel">
        <form className={`auth-card${dedicated ? ' auth-card-dedicated' : ''}`} onSubmit={(event) => { void submit(event) }}>
          {!sidePanel && <span className="brand-mark"><i className="bi bi-bag-check-fill" /></span>}
          <span className="eyebrow">{roleInfo ? (sw ? 'Akaunti ya SokoLink' : `${roleInfo.label} workspace`) : 'SokoLink'}</span>
          <h1>{title}</h1>
          {role && mode === 'login' && <p className="auth-intro">{sw ? `Tumia akaunti yako iliyoidhinishwa ya ${displayName} kuendelea.` : role === 'ADMIN' ? 'Restricted to administrator accounts authorized by a Super Admin. Multi-factor authentication is required.' : `Use your ${roleInfo?.label.toLowerCase()} account to continue securely.`}</p>}
          {isSupabaseConfigured ? <p className="demo-note"><i className="bi bi-shield-check" /> {sw ? 'Mipangilio ya Supabase imepatikana; huduma huthibitishwa unapofanya kitendo cha akaunti.' : 'Supabase credentials are configured; the service is contacted when you perform an account action.'}</p> : <p className="demo-note" role="status">{sw ? 'Huduma ya akaunti haijaunganishwa. Msimamizi aweke VITE_SUPABASE_URL na VITE_SUPABASE_ANON_KEY katika mipangilio ya mazingira.' : 'Account service is not connected. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the local or deployment environment.'}</p>}
          {mode === 'register' && <label>{sw ? 'Jina kamili' : 'Full name'}<input name="full_name" required autoComplete="name" minLength={2} placeholder="Amina Mwangi" disabled={!isSupabaseConfigured} /></label>}
          {(mode === 'login' || mode === 'forgot' || mode === 'register') && <label>{sw ? 'Anwani ya barua pepe' : 'Email address'}<input name="identity" type="email" required autoComplete={mode === 'register' ? 'email' : 'username'} placeholder="amina@example.com" disabled={!isSupabaseConfigured} /></label>}
          {(mode === 'login' || mode === 'register' || mode === 'reset') && <label>{mode === 'reset' ? (sw ? 'Nenosiri jipya' : 'New password') : sw ? 'Nenosiri' : 'Password'}<span className="auth-password-wrap"><input name="password" required type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'login' ? undefined : 8} placeholder={sw ? 'Angalau herufi 8' : mode === 'login' ? 'Enter your password' : 'At least 8 characters'} disabled={!isSupabaseConfigured} /><button type="button" className="auth-password-toggle" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'} disabled={!isSupabaseConfigured}>{showPassword ? (sw ? 'Ficha' : 'Hide') : (sw ? 'Onyesha' : 'Show')}</button></span></label>}
          {mode === 'login' && <div className="auth-login-options"><label className="auth-check"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} disabled={!isSupabaseConfigured} /> <span>{sw ? 'Nikumbuke' : 'Remember me'}</span></label><Link to={forgotUrl}>{sw ? 'Umesahau nenosiri?' : 'Forgot password?'}</Link></div>}
          {mode === 'register' && <div className="auth-consents"><label><input name="terms_ack" type="checkbox" required={Object.keys(legalVersions).length > 0} /> <span>{sw ? 'Nimekubali' : 'I agree to the'} <Link to="/terms-and-conditions">{sw ? 'Sheria na Masharti' : 'Terms and Conditions'}</Link>.</span></label><label><input name="privacy_ack" type="checkbox" required={Object.keys(legalVersions).length > 0} /> <span>{sw ? 'Nimesoma' : 'I acknowledge the'} <Link to="/privacy-policy">{sw ? 'Sera ya Faragha' : 'Privacy Policy'}</Link>.</span></label>{isSupabaseConfigured && !legalLoaded && <p>{sw ? 'Inakagua matoleo ya sera…' : 'Checking current policy versions…'}</p>}{isSupabaseConfigured && legalLoaded && Object.keys(legalVersions).length > 0 && Object.keys(legalVersions).length !== 2 && <p>{sw ? 'Usajili unahitaji matoleo yote ya Masharti na Faragha yaliyoidhinishwa.' : 'Registration requires both approved Terms and Privacy versions.'}</p>}</div>}
          {applicationStatus && <div className="application-status"><strong>{sw ? 'Hali ya ombi:' : 'Application status:'} {applicationStatus}</strong><p>{['Rejected', 'Revoked'].includes(applicationStatus) ? (sw ? 'Ombi halijaidhinishwa. Unaweza kutuma ombi jipya.' : 'This application was not approved. You can submit a new application.') : applicationStatus === 'Additional information required' ? (sw ? 'Timu ya ukaguzi inahitaji taarifa zaidi.' : 'The review team needs additional information.') : (sw ? 'Dashibodi itapatikana baada ya kuidhinishwa.' : 'Workspace access will be available after approval.')}</p>{['Rejected', 'Revoked'].includes(applicationStatus) && <Link to={`/${role?.toLowerCase()}/apply`}>{sw ? 'Tuma ombi jipya' : 'Submit a new application'}</Link>}</div>}
          {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
          {successMessage && <p className="form-feedback" role="status">{successMessage}</p>}
          <button className="primary-btn" type="submit" disabled={!isSupabaseConfigured || submitting || (mode === 'register' && !legalLoaded)}>{submitting ? (sw ? 'Tafadhali subiri…' : 'Please wait…') : mode === 'login' ? (sw ? 'Ingia' : 'Sign in') : mode === 'register' ? (sw ? 'Fungua akaunti' : 'Create account') : mode === 'reset' ? (sw ? 'Hifadhi nenosiri' : 'Update password') : (sw ? 'Tuma kiungo' : 'Send reset link')}</button>
          {mode === 'login' && <div className="auth-links">{role === 'VENDOR' || role === 'RIDER' ? <Link to={`/${role.toLowerCase()}/apply`}>{sw ? `Omba akaunti ya ${displayName}` : `Apply for ${displayName} access`}</Link> : role === 'CUSTOMER' || !role ? <Link to={registerUrl}>{sw ? 'Fungua akaunti' : 'Create a free customer account'}</Link> : null}</div>}
          {role && mode === 'login' && <div className="auth-role-switch"><h2>{sw ? 'Chagua aina ya akaunti' : 'Choose your account type'}</h2><div>{rolePaths.map((item) => <Link key={item} to={`/${item.toLowerCase()}/login`} aria-current={item === role ? 'page' : undefined} className={item === role ? 'active' : ''}><i className={`bi ${roleDetails[item].icon}`} /><span>{sw ? item === 'CUSTOMER' ? 'Mteja' : item === 'VENDOR' ? 'Muuzaji' : item === 'RIDER' ? 'Msafirishaji' : 'Msimamizi' : roleDetails[item].label}</span></Link>)}</div></div>}
          {dedicated && mode !== 'login' && <p className="auth-back-link"><Link to={loginUrl}>{sw ? 'Rudi kuingia' : `Back to ${roleInfo?.label.toLowerCase()} sign in`}</Link></p>}
          {!dedicated && mode === 'login' && <div className="auth-links"><Link to="/forgot-password">Forgot password?</Link><Link to="/register">Create account</Link></div>}
        </form>
        {mfa && <form className="auth-mfa-card" onSubmit={(event) => { event.preventDefault(); void completeMfa() }}>
          <span className="brand-mark"><i className="bi bi-shield-lock" /></span>
          <h2>{mfa.enrollment ? (sw ? 'Sanidi uthibitishaji wa hatua mbili' : 'Set up two-factor authentication') : (sw ? 'Thibitisha akaunti yako' : 'Verify your administrator account')}</h2>
          <p>{mfa.enrollment ? (sw ? 'Ongeza akaunti hii katika programu yako ya uthibitishaji, kisha weka msimbo wa tarakimu 6.' : 'Add this account to your authenticator app, then enter the 6-digit code.') : (sw ? 'Weka msimbo wa tarakimu 6 kutoka programu yako ya uthibitishaji.' : 'Enter the 6-digit code from your authenticator app.')}</p>
          {mfa.qrCode && <img className="auth-mfa-qr" src={mfa.qrCode} alt="Authenticator enrollment QR code" />}
          <label>{sw ? 'Msimbo wa uthibitishaji' : 'Authenticator code'}<input value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required /></label>
          {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
          <button className="primary-btn" type="submit" disabled={submitting || mfaCode.trim().length !== 6}>{submitting ? (sw ? 'Inathibitisha…' : 'Verifying…') : mfa.enrollment ? (sw ? 'Thibitisha na kuwezesha' : 'Verify and enable') : (sw ? 'Thibitisha na uendelee' : 'Verify and continue')}</button>
        </form>}
      </div>
    </section>
  )
}
