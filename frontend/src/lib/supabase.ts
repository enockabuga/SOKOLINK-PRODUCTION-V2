import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

const validUrl = (() => {
  if (!url || url.includes('your-project')) return false
  try {
    const parsedUrl = new URL(url)
    return parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:'
  } catch {
    return false
  }
})()

export const isSupabaseConfigured = Boolean(validUrl && anonKey)
const projectRef = validUrl && url ? new URL(url).hostname.split('.')[0] : ''
const storageKey = `sb-${projectRef}-auth-token`
const persistencePreferenceKey = 'sokolink-auth-persistence'

function authStorage() {
  return window.localStorage.getItem(persistencePreferenceKey) === 'session'
    ? window.sessionStorage
    : window.localStorage
}

export function setAuthRememberMe(remember: boolean) {
  if (!isSupabaseConfigured || typeof window === 'undefined') return
  window.localStorage.setItem(persistencePreferenceKey, remember ? 'local' : 'session')
  if (remember) window.sessionStorage.removeItem(storageKey)
  else window.localStorage.removeItem(storageKey)
}

const storageAdapter = {
  getItem: (key: string) => authStorage().getItem(key),
  setItem: (key: string, value: string) => authStorage().setItem(key, value),
  removeItem: (key: string) => authStorage().removeItem(key),
}

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        storage: storageAdapter,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey,
      },
    })
  : null
