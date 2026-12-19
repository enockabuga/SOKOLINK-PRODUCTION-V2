import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json',
}

const contactCategories = new Set([
  'general', 'order', 'vendor', 'rider', 'payment', 'technical', 'legal', 'privacy', 'partnership', 'fraud', 'accessibility',
])
const privacyRequestTypes = new Set(['access', 'correction', 'deletion', 'objection', 'withdrawal', 'other'])

function response(origin: string, status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Access-Control-Allow-Origin': origin, Vary: 'Origin' },
  })
}

function text(value: unknown, maximum: number) {
  return typeof value === 'string' ? value.trim().slice(0, maximum) : ''
}

async function readJsonBody(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) throw new RangeError('The request body is empty.')
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > 16_000) {
      await reader.cancel()
      throw new RangeError('The request is too large.')
    }
    chunks.push(value)
  }
  const content = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    content.set(chunk, offset)
    offset += chunk.byteLength
  }
  return JSON.parse(new TextDecoder().decode(content)) as unknown
}

async function hashKey(secret: string, value: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? ''
  const allowedOrigins = (Deno.env.get('PUBLIC_FORM_ALLOWED_ORIGINS') ?? '').split(',').map((item) => item.trim()).filter(Boolean)

  if (!allowedOrigins.includes(origin)) {
    return new Response(JSON.stringify({ error: 'This origin is not allowed.' }), { status: 403, headers: corsHeaders })
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...corsHeaders, 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } })
  }
  if (request.method !== 'POST') return response(origin, 405, { error: 'Method not allowed.' })
  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (contentLength > 16_000) return response(origin, 413, { error: 'The request is too large.' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) return response(origin, 503, { error: 'The secure submission service is not configured.' })

  let body: Record<string, unknown>
  try {
    const parsed = await readJsonBody(request)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return response(origin, 400, { error: 'Invalid request body.' })
    body = parsed as Record<string, unknown>
  } catch (error) {
    if (error instanceof RangeError) return response(origin, 413, { error: error.message })
    return response(origin, 400, { error: 'A valid JSON request is required.' })
  }

  const type = text(body.form_type, 30)
  const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unavailable'
  const rateSecret = Deno.env.get('PUBLIC_FORM_RATE_LIMIT_SECRET') ?? serviceRoleKey
  const limitHash = await hashKey(rateSecret, `${type}:${ip}`)
  const serviceClient = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
  const { data: permitted, error: rateError } = await serviceClient.rpc('consume_public_form_rate_limit', {
    p_key_hash: limitHash,
    p_limit: type === 'cookie_consent' ? 30 : 5,
    p_window_seconds: 3600,
  })
  if (rateError) return response(origin, 503, { error: 'The rate-limit service is unavailable. Your request was not stored.' })
  if (permitted !== true) return response(origin, 429, { error: 'Too many requests. Please try again later.' })

  if (type === 'cookie_consent') {
    const consentId = text(body.consent_id, 64)
    const preferences = body.preferences
    if (!/^[0-9a-f-]{36}$/i.test(consentId) || !preferences || typeof preferences !== 'object') {
      return response(origin, 400, { error: 'A valid cookie preference record is required.' })
    }
    const choices = preferences as Record<string, unknown>
    if (typeof choices.functional !== 'boolean' || typeof choices.analytics !== 'boolean' || typeof choices.marketing !== 'boolean') {
      return response(origin, 400, { error: 'Cookie preference values must be boolean.' })
    }
    const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    let userId: string | null = null
    if (bearer && bearer !== serviceRoleKey) {
      const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
      if (bearer !== anonKey) {
        const { data, error } = await serviceClient.auth.getUser(bearer)
        if (error) return response(origin, 401, { error: 'The sign-in session could not be verified.' })
        userId = data.user.id
      }
    }
    const consentHash = await hashKey(rateSecret, `cookie:${consentId}`)
    const { error } = await serviceClient.rpc('record_cookie_consent', {
      p_token_hash: consentHash,
      p_user_id: userId,
      p_functional: choices.functional,
      p_analytics: choices.analytics,
      p_marketing: choices.marketing,
      p_policy_version: 'v1',
    })
    if (error) return response(origin, 503, { error: 'The cookie preference record could not be synced.' })
    return response(origin, 200, { recorded: true })
  }

  if (body.company_website && text(body.company_website, 200)) return response(origin, 400, { error: 'The request could not be accepted.' })
  if (body.privacy_acknowledged !== true) return response(origin, 400, { error: 'Privacy acknowledgement is required.' })

  if (type === 'contact') {
    const fullName = text(body.full_name, 120)
    const email = text(body.email, 254).toLowerCase()
    const category = text(body.category, 30)
    const subject = text(body.subject, 160)
    const message = text(body.message, 10000)
    if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !contactCategories.has(category) || subject.length < 3 || message.length < 10) {
      return response(origin, 400, { error: 'Please provide a valid name, email, category, subject and message.' })
    }
    const { data: reference, error } = await serviceClient.rpc('create_contact_submission', {
      p_full_name: fullName,
      p_email: email,
      p_phone: text(body.phone, 40),
      p_category: category,
      p_order_reference: text(body.order_reference, 100),
      p_subject: subject,
      p_message: message,
    })
    if (error || typeof reference !== 'string') return response(origin, 503, { error: 'The enquiry could not be stored. No receipt was created.' })
    return response(origin, 201, { reference })
  }

  if (type === 'privacy_request') {
    const email = text(body.email, 254).toLowerCase()
    const requestType = text(body.request_type, 30)
    const details = text(body.details, 10000)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !privacyRequestTypes.has(requestType) || details.length < 10) {
      return response(origin, 400, { error: 'Please provide a valid email, request type and details.' })
    }
    const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    let userId: string | null = null
    if (bearer && bearer !== serviceRoleKey) {
      const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
      if (bearer !== anonKey) {
        const { data, error } = await serviceClient.auth.getUser(bearer)
        if (error) return response(origin, 401, { error: 'The sign-in session could not be verified.' })
        userId = data.user.id
      }
    }
    const { data: reference, error } = await serviceClient.rpc('create_privacy_request', {
      p_email: email,
      p_request_type: requestType,
      p_details: details,
      p_user_id: userId,
    })
    if (error || typeof reference !== 'string') return response(origin, 503, { error: 'The privacy request could not be stored. No receipt was created.' })
    return response(origin, 201, { reference })
  }

  return response(origin, 400, { error: 'Unsupported form type.' })
})
