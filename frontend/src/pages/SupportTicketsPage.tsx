import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

interface Ticket {
  id: string
  ticket_reference: string
  category: string
  subject: string
  status: string
  priority: string
  created_at: string
  updated_at: string
}

interface Message {
  id: string
  sender_id: string
  body: string
  created_at: string
}

const ticketCategories = ['Order', 'Payment', 'Delivery', 'Returns and refunds', 'Account', 'Privacy', 'Safety or fraud', 'Other']
const allowedAttachmentTypes = ['image/jpeg', 'image/png', 'application/pdf', 'text/plain']
const maxAttachmentBytes = 10 * 1024 * 1024

export default function SupportTicketsPage() {
  const [userId, setUserId] = useState('')
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [activeTicket, setActiveTicket] = useState<Ticket | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [notice, setNotice] = useState('')

  async function loadTickets() {
    if (!supabase) return
    const { data, error } = await supabase.from('support_tickets')
      .select('id,ticket_reference,category,subject,status,priority,created_at,updated_at')
      .order('updated_at', { ascending: false })
    if (error) {
      setErrorMessage('Your support tickets could not be loaded. Please try again later.')
      return
    }
    setTickets((data ?? []) as Ticket[])
  }

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return
    }
    let active = true
    async function initialize() {
      try {
        const { data, error } = await supabase!.auth.getUser()
        if (!active) return
        if (error) {
          setErrorMessage('We could not verify your sign-in session.')
          setLoading(false)
          return
        }
        if (!data.user) {
          setLoading(false)
          return
        }
        setUserId(data.user.id)
        const { data: rows, error: ticketError } = await supabase!.from('support_tickets')
          .select('id,ticket_reference,category,subject,status,priority,created_at,updated_at')
          .order('updated_at', { ascending: false })
        if (!active) return
        if (ticketError) setErrorMessage('Your support tickets could not be loaded.')
        else setTickets((rows ?? []) as Ticket[])
      } catch {
        if (active) setErrorMessage('The support service could not be reached.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void initialize()
    return () => { active = false }
  }, [])

  async function openTicket(ticket: Ticket) {
    if (!supabase) return
    setActiveTicket(ticket)
    setMessages([])
    setErrorMessage('')
    const { data, error } = await supabase.from('support_messages')
      .select('id,sender_id,body,created_at')
      .eq('ticket_id', ticket.id)
      .order('created_at')
    if (error) {
      setErrorMessage('The conversation could not be loaded.')
      return
    }
    setMessages((data ?? []) as Message[])
  }

  async function createTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setSubmitting(true)
    setErrorMessage('')
    setNotice('')
    const form = event.currentTarget
    const values = new FormData(form)
    const file = values.get('attachment')
    if (file instanceof File && file.size > 0 && (file.size > maxAttachmentBytes || !allowedAttachmentTypes.includes(file.type))) {
      setErrorMessage('Attachments must be JPG, PNG, PDF or plain text and no larger than 10 MB.')
      setSubmitting(false)
      return
    }
    try {
      const { data, error } = await supabase.rpc('open_support_ticket', {
        p_category: String(values.get('category') ?? ''),
        p_subject: String(values.get('subject') ?? ''),
        p_body: String(values.get('message') ?? ''),
      })
      if (error) {
        setErrorMessage('The ticket could not be created. Please check the details and try again.')
        return
      }
      const created = Array.isArray(data) ? data[0] as { ticket_id: string; ticket_reference: string } | undefined : undefined
      if (!created?.ticket_id || !created.ticket_reference) {
        setErrorMessage('The server did not confirm the ticket. No ticket reference was returned.')
        return
      }
      let attachmentNotice = ''
      if (file instanceof File && file.size > 0) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'attachment'
        const storagePath = `${created.ticket_id}/${window.crypto.randomUUID()}-${safeName}`
        const { error: uploadError } = await supabase.storage.from('support-attachments').upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        })
        if (uploadError) {
          attachmentNotice = ' The ticket was created, but the attachment could not be uploaded.'
        } else {
          const { error: metadataError } = await supabase.from('support_attachments').insert({
            ticket_id: created.ticket_id,
            storage_path: storagePath,
            file_name: safeName,
            content_type: file.type,
            byte_size: file.size,
            uploaded_by: userId,
          })
          if (metadataError) {
            const { error: cleanupError } = await supabase.storage.from('support-attachments').remove([storagePath])
            attachmentNotice = cleanupError
              ? ' The ticket was created, but attachment metadata failed and its uploaded file requires administrator cleanup.'
              : ' The ticket was created, but the attachment could not be linked.'
          }
        }
      }
      setNotice(`Ticket ${created.ticket_reference} was created.${attachmentNotice}`)
      form.reset()
      await loadTickets()
    } catch {
      setErrorMessage('The support service could not be reached. Check your connection before retrying.')
    } finally {
      setSubmitting(false)
    }
  }

  async function reply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !activeTicket) return
    setSubmitting(true)
    setErrorMessage('')
    const form = event.currentTarget
    const body = new FormData(form).get('reply')
    const { error } = await supabase.from('support_messages').insert({
      ticket_id: activeTicket.id,
      sender_id: userId,
      body: String(body ?? ''),
      is_internal: false,
    })
    setSubmitting(false)
    if (error) {
      setErrorMessage('Your reply could not be sent. The ticket may already be resolved or closed.')
      return
    }
    form.reset()
    await openTicket(activeTicket)
    await loadTickets()
  }

  async function changeTicketState(action: 'close' | 'reopen') {
    if (!supabase || !activeTicket) return
    const functionName = action === 'close' ? 'close_own_resolved_ticket' : 'reopen_own_support_ticket'
    const { data, error } = await supabase.rpc(functionName, { p_ticket_id: activeTicket.id })
    if (error || data !== true) {
      setErrorMessage(action === 'close' ? 'Only a resolved ticket can be closed.' : 'This ticket cannot be reopened.')
      return
    }
    setNotice(action === 'close' ? 'Ticket closed.' : 'Ticket reopened.')
    setErrorMessage('')
    await loadTickets()
    const updated = { ...activeTicket, status: action === 'close' ? 'Closed' : 'Open' }
    setActiveTicket(updated)
  }

  if (loading) return <section className="support-page"><p role="status">Loading your support account…</p></section>
  if (!isSupabaseConfigured) return <section className="support-page"><header className="support-hero"><span className="eyebrow">Support tickets</span><h1>Support inbox</h1><p>Ticket accounts are not connected in this demo.</p></header><Link className="primary-btn" to="/contact-us">Use the contact form</Link></section>
  if (!userId) return <section className="support-page"><header className="support-hero"><span className="eyebrow">Support tickets</span><h1>Sign in to manage tickets</h1><p>Ticket history and replies are private to the signed-in account.</p><Link className="primary-btn" to="/customer/login">Log in <i className="bi bi-arrow-right" /></Link></header></section>

  return (
    <section className="support-page ticket-page">
      <header className="support-page-heading"><span className="eyebrow">Private support inbox</span><h1>Support tickets</h1><p>Create a ticket, follow support replies and reopen a closed conversation if needed.</p></header>
      {(errorMessage || notice) && <p className={errorMessage ? 'form-error' : 'form-confirmation-message'} role={errorMessage ? 'alert' : 'status'}>{errorMessage || notice}</p>}
      <div className="ticket-layout">
        <div className="ticket-list">
          <div className="ticket-list-heading"><h2>Your requests</h2><span>{tickets.length}</span></div>
          {tickets.length ? tickets.map((ticket) => <button type="button" className={`ticket-list-item ${activeTicket?.id === ticket.id ? 'active' : ''}`} key={ticket.id} onClick={() => { void openTicket(ticket) }}><span>{ticket.ticket_reference} · {ticket.status}</span><strong>{ticket.subject}</strong><small>{ticket.category}</small></button>) : <p className="muted">You have not created a support ticket yet.</p>}
        </div>
        <div className="ticket-content">
          {!activeTicket ? <form className="contact-form" onSubmit={(event) => { void createTicket(event) }}>
            <h2>Create a support ticket</h2>
            <label>Category<select name="category" required>{ticketCategories.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>Subject<input name="subject" required minLength={3} maxLength={160} /></label>
            <label>Describe the issue<textarea name="message" rows={6} required minLength={10} maxLength={10000} /></label>
            <label>Evidence attachment <span>(optional; JPG, PNG, PDF or text, up to 10 MB)</span><input name="attachment" type="file" accept=".jpg,.jpeg,.png,.pdf,.txt,image/jpeg,image/png,application/pdf,text/plain" /></label>
            <button className="primary-btn" type="submit" disabled={submitting}>{submitting ? 'Creating ticket…' : 'Create ticket'}</button>
          </form> : <div className="ticket-conversation">
            <header><span className="eyebrow">{activeTicket.ticket_reference} · {activeTicket.category}</span><h2>{activeTicket.subject}</h2><p>Status: <strong>{activeTicket.status}</strong> · Priority: {activeTicket.priority}</p><div>
              {activeTicket.status === 'Resolved' && <button type="button" onClick={() => { void changeTicketState('close') }}>Close ticket</button>}
              {activeTicket.status === 'Closed' && <button type="button" onClick={() => { void changeTicketState('reopen') }}>Reopen ticket</button>}
            </div></header>
            <div className="ticket-messages">{messages.map((message) => <article key={message.id} className={message.sender_id === userId ? 'own-message' : ''}><small>{message.sender_id === userId ? 'You' : 'Support'} · {new Date(message.created_at).toLocaleString()}</small><p>{message.body}</p></article>)}</div>
            {!['Resolved', 'Closed'].includes(activeTicket.status) && <form className="ticket-reply" onSubmit={(event) => { void reply(event) }}><label htmlFor="ticket-reply">Reply to support</label><textarea id="ticket-reply" name="reply" required minLength={1} maxLength={10000} rows={3} /><button className="primary-btn" type="submit" disabled={submitting}>{submitting ? 'Sending…' : 'Send reply'}</button></form>}
          </div>}
        </div>
      </div>
      {errorMessage && <p className="sr-only" aria-live="assertive">{errorMessage}</p>}
    </section>
  )
}
