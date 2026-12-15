import { createClient } from '@supabase/supabase-js'
import {
  clearClientAuthStorage,
  createAuthStorage,
  setRememberSessionPreference,
} from '../utils/authStorage'

const env = import.meta.env || {}
const supabaseUrl = env.VITE_SUPABASE_URL?.trim()
const supabaseKey = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY)?.trim()

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey)

const authStorage = createAuthStorage()

export function setRememberSession(remember) {
  setRememberSessionPreference(remember)
}

export function clearAuthStorage() {
  clearClientAuthStorage()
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
