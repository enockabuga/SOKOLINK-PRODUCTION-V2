import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'

interface Ticket {
  id: string
  ticket_reference: string
  user_id: string
  category: string
  subject: string
  status: string
  priority: string
  assigned_to: string | null
  created_at: string
  updated_at: string
}

interface TicketMessage {
  id: string
  sender_id: string
  body: string
  is_internal: boolean
  created_at: string
}

interface TicketAttachment {
  id: string
  file_name: string
  storage_path: string
  content_type: string
}

const ticketStatuses = ['Open', 'Assigned', 'In progress', 'Awaiting customer response', 'Escalated', 'Resolved', 'Closed']
const ticketPriorities = ['Low', 'Normal', 'High', 'Urgent']

export default function SupportQueuePage() {
  const [authorized, setAuthorized] = useState(false)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [userId, setUserId] = useState('')
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [activeTicket, setActiveTicket] = useState<Ticket | null>(null)
  const [messages, setMessages] = useState<TicketMessage[]>([])
  const [attachments, setAttachments] = useState<TicketAttachment[]>([])
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({})
  const [internalNote, setInternalNote] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    async function initialize() {
      if (!supabase) return
      const { data: userResult, error: userError } = await supabase.auth.getUser()
      if (!active) return
      if (userError || !userResult.user) {
        setError('Sign in with an authorized support account to open the queue.')
        setLoading(false)
        return
      }
      setUserId(userResult.user.id)
      const { data: roles, error: roleError } = await supabase.from('user_roles')
        .select('role,approved')
        .eq('user_id', userResult.user.id)
      if (!active) return
      if (roleError) {
        setError('Support staff access could not be verified.')
        setLoading(false)
        return
      }
      if (!roles?.some((role) => ['ADMIN', 'SUPER_ADMIN'].includes(role.role) && role.approved)) {
        setLoading(false)
        return
      }
      setAuthorized(true)
      const { data, error: ticketsError } = await supabase.from('support_tickets')
        .select('id,ticket_reference,user_id,category,subject,status,priority,assigned_to,created_at,updated_at')
        .order('updated_at', { ascending: false })
      if (!active) return
      if (ticketsError) setError('The support queue could not be loaded.')
      else {
        const rows = (data ?? []) as Ticket[]
        setTickets(rows)
        if (rows[0]) setActiveTicket(rows[0])
      }
      setLoading(false)
    }
    void initialize().catch(() => {
      if (active) {
        setError('The support service could not be reached.')
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!activeTicket || !supabase) return
    let active = true
    const ticketId = activeTicket.id
    async function loadConversation() {
      const { data: messageRows, error: messageError } = await supabase!.from('support_messages')
        .select('id,sender_id,body,is_internal,created_at')
        .eq('ticket_id', ticketId)
        .order('created_at')
      if (!active) return
      if (messageError) {
        setError('The ticket conversation could not be loaded.')
        return
      }
      setMessages((messageRows ?? []) as TicketMessage[])
      const { data: attachmentRows, error: attachmentError } = await supabase!.from('support_attachments')
        .select('id,file_name,storage_path,content_type')
        .eq('ticket_id', ticketId)
      if (!active) return
      if (attachmentError) {
        setError('Ticket attachment details could not be loaded.')
        return
      }
      const rows = (attachmentRows ?? []) as TicketAttachment[]
      setAttachments(rows)
      const signedUrls = await Promise.all(rows.map(async (attachment) => {
        const { data, error: urlError } = await supabase!.storage.from('support-attachments')
          .createSignedUrl(attachment.storage_path, 60)
        if (urlError) throw urlError
        return [attachment.id, data.signedUrl] as const
      }))
      if (active) setAttachmentUrls(Object.fromEntries(signedUrls))
    }
    void loadConversation().catch(() => {
      if (active) setError('Private ticket attachments could not be opened.')
    })
    return () => { active = false }
  }, [activeTicket])

  async function reloadTickets() {
    if (!supabase) return
    const { data, error: queryError } = await supabase.from('support_tickets')
      .select('id,ticket_reference,user_id,category,subject,status,priority,assigned_to,created_at,updated_at')
      .order('updated_at', { ascending: false })
    if (queryError) {
      setError('Ticket changes were saved, but the queue did not refresh.')
      return
    }
    setTickets((data ?? []) as Ticket[])
  }

  async function updateTicket(patch: Partial<Pick<Ticket, 'status' | 'priority' | 'assigned_to'>>) {
    if (!supabase || !activeTicket) return
    setBusy(true)
    setError('')
    setNotice('')
    const { data: updatedRow, error: updateError } = await supabase.from('support_tickets').update({
      ...patch,
      updated_at: new Date().toISOString(),
      ...(patch.status ? { closed_at: patch.status === 'Closed' ? new Date().toISOString() : null } : {}),
    }).eq('id', activeTicket.id).select('id').maybeSingle()
    if (updateError || !updatedRow) {
      setError('Ticket changes could not be saved.')
      setBusy(false)
      return
    }
    const updated = { ...activeTicket, ...patch, updated_at: new Date().toISOString() }
    setActiveTicket(updated)
    setTickets((current) => current.map((ticket) => ticket.id === updated.id ? updated : ticket))
    setNotice('Ticket updated.')
    setBusy(false)
  }

  async function reply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !activeTicket || !userId) return
    setBusy(true)
    setError('')
    setNotice('')
    const form = event.currentTarget
    const body = String(new FormData(form).get('reply') ?? '').trim()
    const { error: messageError } = await supabase.from('support_messages').insert({
      ticket_id: activeTicket.id,
      sender_id: userId,
      body,
      is_internal: internalNote,
    })
    if (messageError) {
      setError('The reply or internal note could not be saved.')
      setBusy(false)
      return
    }
    form.reset()
    setInternalNote(false)
    setNotice(internalNote ? 'Internal note added.' : 'Reply sent to the customer.')
    const { data, error: refreshError } = await supabase.from('support_messages')
      .select('id,sender_id,body,is_internal,created_at')
      .eq('ticket_id', activeTicket.id)
      .order('created_at')
    if (refreshError) setError('The message was saved, but the conversation could not be refreshed.')
    else setMessages((data ?? []) as TicketMessage[])
    setBusy(false)
    await reloadTickets()
  }

  if (!isSupabaseConfigured) return <QueueMessage title="Support queue unavailable" message="Connect Supabase and configure staff accounts to manage customer tickets." />
  if (loading) return <QueueMessage title="Verifying staff access" message="Loading the private support queue…" />
  if (!authorized) return <QueueMessage title="Support staff access required" message={error || 'This queue is restricted to approved Admin and Super Admin accounts.'} />

  return (
    <section className="support-page ticket-page">
      <header className="support-page-heading"><span className="eyebrow">Staff workspace</span><h1>Support queue</h1><p>Customer conversations, assignment, priorities and private internal notes.</p></header>
      {(error || notice) && <p className={error ? 'form-error' : 'form-confirmation-message'} role={error ? 'alert' : 'status'}>{error || notice}</p>}
      <div className="ticket-layout">
        <div className="ticket-list">
          <div className="ticket-list-heading"><h2>All tickets</h2><span>{tickets.length}</span></div>
          {tickets.length ? tickets.map((ticket) => <button type="button" className={`ticket-list-item ${activeTicket?.id === ticket.id ? 'active' : ''}`} key={ticket.id} onClick={() => { setError(''); setMessages([]); setAttachments([]); setAttachmentUrls({}); setActiveTicket(ticket) }}><span>{ticket.ticket_reference} · {ticket.status}</span><strong>{ticket.subject}</strong><small>{ticket.category} · {ticket.priority}</small></button>) : <p className="muted">There are no support tickets yet.</p>}
        </div>
        <div className="ticket-content">
          {!activeTicket ? <p className="muted">Select a ticket to review it.</p> : <div className="ticket-conversation">
            <header><span className="eyebrow">{activeTicket.ticket_reference} · Customer {activeTicket.user_id.slice(0, 8)}</span><h2>{activeTicket.subject}</h2><p>{activeTicket.category} · Created {new Date(activeTicket.created_at).toLocaleString()}</p>
              <div className="admin-field-grid">
                <label>Status<select value={activeTicket.status} disabled={busy} onChange={(event) => { void updateTicket({ status: event.target.value }) }}>{ticketStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
                <label>Priority<select value={activeTicket.priority} disabled={busy} onChange={(event) => { void updateTicket({ priority: event.target.value }) }}>{ticketPriorities.map((priority) => <option key={priority}>{priority}</option>)}</select></label>
              </div>
              <p>Assigned to: {activeTicket.assigned_to === userId ? 'you' : activeTicket.assigned_to ? activeTicket.assigned_to.slice(0, 8) : 'unassigned'}</p>
              <button type="button" className="secondary-btn" disabled={busy || activeTicket.assigned_to === userId} onClick={() => { void updateTicket({ assigned_to: userId, status: activeTicket.status === 'Open' ? 'Assigned' : activeTicket.status }) }}>Assign to me</button>
            </header>
            {attachments.length > 0 && <section className="ticket-attachments"><h3>Private attachments</h3>{attachments.map((attachment) => <a key={attachment.id} href={attachmentUrls[attachment.id]} target="_blank" rel="noreferrer">{attachment.file_name} <i className="bi bi-box-arrow-up-right" /></a>)}</section>}
            <div className="ticket-messages">{messages.map((message) => <article key={message.id} className={`${message.sender_id === userId ? 'own-message' : ''} ${message.is_internal ? 'internal-message' : ''}`}><small>{message.is_internal ? 'Private staff note' : message.sender_id === userId ? 'You' : 'Customer'} · {new Date(message.created_at).toLocaleString()}</small><p>{message.body}</p></article>)}</div>
            {activeTicket.status !== 'Closed' && <form className="ticket-reply" onSubmit={(event) => { void reply(event) }}><label htmlFor="staff-reply">Reply or note</label><textarea id="staff-reply" name="reply" required minLength={1} maxLength={10000} rows={3} /><label><input type="checkbox" checked={internalNote} onChange={(event) => setInternalNote(event.target.checked)} /> Internal note — visible only to staff</label><button className="primary-btn" type="submit" disabled={busy}>{busy ? 'Saving…' : internalNote ? 'Add internal note' : 'Send reply'}</button></form>}
          </div>}
        </div>
      </div>
      <p className="admin-queue-back"><Link to="/admin">Back to administration</Link></p>
    </section>
  )
}

function QueueMessage({ title, message }: { title: string; message: string }) {
  return <section className="admin-console admin-message"><span className="eyebrow">Restricted area</span><h1>{title}</h1><p>{message}</p><Link className="secondary-btn" to="/admin/login">Return to sign in</Link></section>
}
