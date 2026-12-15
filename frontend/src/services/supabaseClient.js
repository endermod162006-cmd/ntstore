import { createClient } from '@supabase/supabase-js'
import {
  buildTabStorageKey,
  clearClientAuthStorage,
  createAuthStorage,
  getCurrentTabId,
} from '../utils/authStorage'

const env = import.meta.env || {}
const supabaseUrl = env.VITE_SUPABASE_URL?.trim()
const supabaseKey = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY)?.trim()

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey)

export const currentTabId = getCurrentTabId()
export const authStorageKey = isSupabaseConfigured
  ? buildTabStorageKey(supabaseUrl, currentTabId)
  : null

const authStorage = createAuthStorage()

export function getTabStorageKey() {
  return authStorageKey
}

export function clearAuthStorage() {
  clearClientAuthStorage({ storageKey: authStorageKey, tabId: currentTabId })
}

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
        storageKey: authStorageKey,
        storage: authStorage,
      },
    })
  : null
