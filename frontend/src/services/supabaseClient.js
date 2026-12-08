import { createClient } from '@supabase/supabase-js'

const env = import.meta.env
const supabaseUrl = env.VITE_SUPABASE_URL?.trim()
const supabaseKey = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY)?.trim()

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey)

const rememberKey = 'tclothes:remember-session'

function storage(name) {
  try {
    return window[name]
  } catch {
    return null
  }
}

const authStorage = {
  getItem(key) {
    return storage('sessionStorage')?.getItem(key) ?? storage('localStorage')?.getItem(key) ?? null
  },
  setItem(key, value) {
    const remember = storage('sessionStorage')?.getItem(rememberKey) !== 'false'
    const preferred = storage(remember ? 'localStorage' : 'sessionStorage')
    const other = storage(remember ? 'sessionStorage' : 'localStorage')
    preferred?.setItem(key, value)
    other?.removeItem(key)
  },
  removeItem(key) {
    storage('localStorage')?.removeItem(key)
    storage('sessionStorage')?.removeItem(key)
  },
}

export function setRememberSession(remember) {
  storage('sessionStorage')?.setItem(rememberKey, remember ? 'true' : 'false')
}

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
        storage: authStorage,
      },
    })
  : null
