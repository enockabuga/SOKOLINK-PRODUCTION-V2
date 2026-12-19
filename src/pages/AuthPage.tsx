import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

export default function AuthPage({ mode }: { mode: 'login' | 'register' | 'forgot' }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [submission, setSubmission] = useState<{ mode: 'login' | 'register' | 'forgot'; locationKey: string } | null>(null)
  const submitted = submission?.mode === mode && submission.locationKey === location.key
  const title = mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Create your account' : 'Reset your password'

  function submitDemo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmission({ mode, locationKey: location.key })
  }

  return (
    <section className="auth-page"><form className="auth-card" onSubmit={submitDemo}>
      <span className="brand-mark"><i className="bi bi-bag-check-fill" /></span><h1>{title}</h1><p className="demo-note"><i className="bi bi-info-circle" /> Demo mode — no real account credentials are sent.</p>
      {submitted && <p className="form-feedback" role="status">{mode === 'forgot' ? 'If this were a live account, a reset link would be sent.' : 'Account actions are disabled in this demo. No account data was sent or saved.'}</p>}
      {mode === 'register' && <label>Full name<input required placeholder="Amina Mwangi" /></label>}
      {mode !== 'forgot' && <label>Email or phone<input required autoComplete="username" placeholder="amina@example.com" /></label>}
      {mode === 'forgot' && <label>Email<input required type="email" autoComplete="email" placeholder="amina@example.com" /></label>}
      {mode === 'login' && <label>Password<input required type="password" autoComplete="current-password" placeholder="••••••••" /></label>}
      {mode === 'register' && <label>Password<input required type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" /></label>}
      <button className="primary-btn" type="submit">{mode === 'login' ? 'Log in' : mode === 'register' ? 'Create account' : 'Send reset link'}</button>
      {mode === 'login' && <div className="auth-links"><button type="button" onClick={() => navigate('/forgot-password')}>Forgot password?</button><button type="button" onClick={() => navigate('/register')}>Create account</button></div>}
    </form></section>
  )
}
