import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'

const contactCategories = [
  'general', 'order', 'vendor', 'rider', 'payment', 'technical', 'legal', 'privacy', 'partnership', 'fraud', 'accessibility',
]
const privacyRequestTypes = ['access', 'correction', 'deletion', 'objection', 'withdrawal', 'other']

export default function ContactForm({ privacyRequest = false }: { privacyRequest?: boolean }) {
  const [searchParams] = useSearchParams()
  const initialCategory = searchParams.get('category')
  const [category, setCategory] = useState(privacyRequest ? 'privacy' : contactCategories.includes(initialCategory ?? '') ? initialCategory! : 'general')
  const [requestType, setRequestType] = useState('access')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [reference, setReference] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    if (!supabase || !isSupabaseConfigured) {
      setErrorMessage('Secure submissions are unavailable until the SokoLink backend is configured. Your message has not been sent.')
      return
    }
    setSubmitting(true)
    setErrorMessage('')
    const form = new FormData(event.currentTarget)
    const payload = privacyRequest
      ? {
          form_type: 'privacy_request',
          email: String(form.get('email') ?? ''),
          request_type: requestType,
          details: String(form.get('message') ?? ''),
          privacy_acknowledged: form.get('privacy_acknowledged') === 'on',
          company_website: String(form.get('company_website') ?? ''),
        }
      : {
          form_type: 'contact',
          full_name: String(form.get('full_name') ?? ''),
          email: String(form.get('email') ?? ''),
          phone: String(form.get('phone') ?? ''),
          category,
          order_reference: String(form.get('order_reference') ?? ''),
          subject: String(form.get('subject') ?? ''),
          message: String(form.get('message') ?? ''),
          privacy_acknowledged: form.get('privacy_acknowledged') === 'on',
          company_website: String(form.get('company_website') ?? ''),
        }
    try {
      const { data, error } = await supabase.functions.invoke('public-contact', { body: payload })
      if (error) {
        setErrorMessage('We could not submit your request. Please try again later; your message was not confirmed.')
        return
      }
      if (!data?.reference || typeof data.reference !== 'string') {
        setErrorMessage('The server did not confirm receipt. Please try again later.')
        return
      }
      setReference(data.reference)
      formElement.reset()
    } catch (error) {
      setErrorMessage(error instanceof Error ? `Submission failed: ${error.message}` : 'Submission failed because the server could not be reached.')
    } finally {
      setSubmitting(false)
    }
  }

  if (reference) {
    return <div className="form-confirmation" role="status"><i className="bi bi-check-circle" /><h3>Request received</h3><p>Your reference is <strong>{reference}</strong>. Keep it for follow-up.</p></div>
  }

  return (
    <form className="contact-form" onSubmit={(event) => { void submit(event) }}>
      {!privacyRequest && <>
        <div className="contact-form-grid">
          <label>Full name<input name="full_name" autoComplete="name" required maxLength={120} /></label>
          <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <label>Phone number <span>(optional)</span><input name="phone" type="tel" autoComplete="tel" maxLength={40} /></label>
          <label>Enquiry category<select value={category} onChange={(event) => setCategory(event.target.value)}>{contactCategories.map((item) => <option value={item} key={item}>{item.replace(/^\w/, (letter) => letter.toUpperCase())}</option>)}</select></label>
          <label>Order reference <span>(if relevant)</span><input name="order_reference" maxLength={100} /></label>
          <label>Subject<input name="subject" required maxLength={160} /></label>
        </div>
      </>}
      {privacyRequest && <>
        <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        <label>Privacy request<select value={requestType} onChange={(event) => setRequestType(event.target.value)}>{privacyRequestTypes.map((item) => <option value={item} key={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}</select></label>
      </>}
      <label>{privacyRequest ? 'Request details' : 'Message'}<textarea name="message" rows={6} required minLength={10} maxLength={10000} placeholder={privacyRequest ? 'Describe the personal information request. Do not include passwords or payment PINs.' : 'Tell us how we can help. Do not include passwords or payment PINs.'} /></label>
      <label className="consent-check"><input name="privacy_acknowledged" type="checkbox" required /><span>I have read the <a href="/privacy-policy">Privacy Policy draft</a> and understand this form sends my details to SokoLink for handling this request.</span></label>
      <label className="contact-honeypot" aria-hidden="true">Leave this field empty<input name="company_website" tabIndex={-1} autoComplete="off" /></label>
      {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
      <button className="primary-btn" type="submit" disabled={submitting || !isSupabaseConfigured}>
        {submitting ? 'Submitting…' : privacyRequest ? 'Submit privacy request' : 'Send message'} <i className="bi bi-arrow-right" />
      </button>
      {!isSupabaseConfigured && <p className="form-availability"><i className="bi bi-info-circle" /> The secure contact service is not configured in this environment. This form will not save a message.</p>}
    </form>
  )
}
