export const REMEMBER_SESSION_KEY = 'tclothes:remember-session'
export const OAUTH_NEXT_KEY = 'tclothes:oauth-next'

function defaultStorage(name) {
  if (typeof window === 'undefined') return null
  try {
    return window[name]
  } catch {
    return null
  }
}

function isSupabaseAuthStorageKey(key) {
  return typeof key === 'string' && /^sb-.*-auth-token/i.test(key)
}

function listMatchingKeys(store) {
  if (!store || typeof store.length !== 'number' || typeof store.key !== 'function') return []
  const keys = []
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index)
    if (isSupabaseAuthStorageKey(key)) keys.push(key)
  }
  return keys
}

/**
 * Persist the user's "remember me" preference in sessionStorage so tokens move between local/session storage cleanly.
 */
export function setRememberSessionPreference(remember, sessionStore = defaultStorage('sessionStorage')) {
  sessionStore?.setItem(REMEMBER_SESSION_KEY, remember ? 'true' : 'false')
}

/**
 * Create a Supabase-compatible auth storage adapter respecting "Ghi nhớ đăng nhập".
 */
export function createAuthStorage(
  localStore = defaultStorage('localStorage'),
  sessionStore = defaultStorage('sessionStorage'),
) {
  return {
    getItem(key) {
      return sessionStore?.getItem(key) ?? localStore?.getItem(key) ?? null
    },
    setItem(key, value) {
      const remember = sessionStore?.getItem(REMEMBER_SESSION_KEY) !== 'false'
      const preferred = remember ? localStore : sessionStore
      const other = remember ? sessionStore : localStore
      preferred?.setItem(key, value)
      other?.removeItem(key)
    },
    removeItem(key) {
      localStore?.removeItem(key)
      sessionStore?.removeItem(key)
    },
  }
}

/**
 * Remove all Supabase auth tokens and transient OAuth/remember preferences from client storage on sign-out.
 */
export function clearClientAuthStorage({
  localStore = defaultStorage('localStorage'),
  sessionStore = defaultStorage('sessionStorage'),
} = {}) {
  try {
    sessionStore?.removeItem(OAUTH_NEXT_KEY)
    sessionStore?.removeItem(REMEMBER_SESSION_KEY)
  } catch {
    // Ignore storage access errors in restricted privacy modes.
  }

  for (const store of [localStore, sessionStore]) {
    if (!store) continue
    try {
      for (const key of listMatchingKeys(store)) {
        store.removeItem(key)
      }
    } catch {
      // Ignore storage access errors in restricted privacy modes.
    }
  }
}
