export const TAB_ID_SESSION_KEY = 'tclothes:tab-id'
export const TAB_NAME_PREFIX = 'tclothes:tab:'
export const OAUTH_PENDING_TAB_KEY = 'tclothes:oauth-pending-tab'
export const OAUTH_NEXT_KEY = 'tclothes:oauth-next'

function defaultWindow() {
  if (typeof window === 'undefined') return null
  return window
}

function defaultStorage(name) {
  if (typeof window === 'undefined') return null
  try {
    return window[name]
  } catch {
    return null
  }
}

function defaultCreateId() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function isSupabaseAuthStorageKey(key) {
  return typeof key === 'string' && /^sb-.*-auth-token/i.test(key)
}

function listStorageKeys(store, predicate) {
  if (!store || typeof store.length !== 'number' || typeof store.key !== 'function') return []
  const keys = []
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index)
    if (key && predicate(key)) keys.push(key)
  }
  return keys
}

function readWindowTabId(win) {
  if (!win || typeof win.name !== 'string') return null
  if (!win.name.startsWith(TAB_NAME_PREFIX)) return null
  const value = win.name.slice(TAB_NAME_PREFIX.length).trim()
  return value || null
}

export function getOAuthNextStorageKey(tabId) {
  const cleanTabId = typeof tabId === 'string' ? tabId.trim() : ''
  return cleanTabId ? `${OAUTH_NEXT_KEY}:${cleanTabId}` : OAUTH_NEXT_KEY
}

export function extractSupabaseProjectRef(supabaseUrl) {
  if (typeof supabaseUrl !== 'string' || !supabaseUrl.trim()) return 'local'
  try {
    const parsed = new URL(supabaseUrl.trim())
    const host = parsed.hostname.toLowerCase()
    if (host.endsWith('.supabase.co')) {
      return host.slice(0, -'.supabase.co'.length) || 'local'
    }
    return host.replace(/[^a-z0-9-]/gi, '-') || 'local'
  } catch {
    return 'local'
  }
}

export function buildTabStorageKey(supabaseUrl, tabId) {
  const ref = extractSupabaseProjectRef(supabaseUrl)
  const cleanTabId = typeof tabId === 'string' && tabId.trim() ? tabId.trim() : 'default'
  return `sb-${ref}-auth-token-${cleanTabId}`
}

/**
 * Wipe cloned Supabase auth tokens and OAuth transient keys inside a duplicated tab's sessionStorage.
 */
export function clearClonedAuthEntries(sessionStore = defaultStorage('sessionStorage')) {
  if (!sessionStore) return
  try {
    const keysToRemove = listStorageKeys(
      sessionStore,
      (key) => isSupabaseAuthStorageKey(key) || key.startsWith(`${OAUTH_NEXT_KEY}:`) || key === OAUTH_NEXT_KEY || key === OAUTH_PENDING_TAB_KEY,
    )
    for (const key of keysToRemove) {
      sessionStore.removeItem(key)
    }
  } catch {
    // Ignore storage access errors in restricted privacy modes.
  }
}

/**
 * Resolve a stable per-tab identifier that survives reloads and OAuth redirects
 * (including COOP window.name resets during external IdP hops), while minting a fresh
 * isolated identity when a browser tab is duplicated or spawned from a cloned sessionStorage.
 */
export function resolveTabId({
  win = defaultWindow(),
  sessionStore = defaultStorage('sessionStorage'),
  createId = defaultCreateId,
} = {}) {
  const nameId = readWindowTabId(win)
  let sessionId = null
  let pendingOAuthTab = null

  try {
    sessionId = sessionStore?.getItem(TAB_ID_SESSION_KEY)?.trim() || null
    pendingOAuthTab = sessionStore?.getItem(OAUTH_PENDING_TAB_KEY)?.trim() || null
  } catch {
    // Restricted storage mode: fall back cleanly to in-memory generated tab ID.
  }

  if (nameId && sessionId && nameId === sessionId) {
    if (pendingOAuthTab === sessionId) {
      try {
        sessionStore?.removeItem(OAUTH_PENDING_TAB_KEY)
      } catch { /* Ignore storage restrictions. */ }
    }
    return sessionId
  }

  if (!nameId && sessionId && pendingOAuthTab && pendingOAuthTab === sessionId) {
    try {
      sessionStore?.removeItem(OAUTH_PENDING_TAB_KEY)
    } catch { /* Ignore storage restrictions. */ }
    if (win) {
      try {
        win.name = `${TAB_NAME_PREFIX}${sessionId}`
      } catch { /* Ignore read-only window.name edge cases. */ }
    }
    return sessionId
  }

  // New tab, duplicated tab (sessionStorage copied while window.name reset), or mismatched window.name:
  // clear any copied auth session entries in this tab and assign a fresh tab ID.
  clearClonedAuthEntries(sessionStore)
  const freshId = createId()
  if (win) {
    try {
      win.name = `${TAB_NAME_PREFIX}${freshId}`
    } catch { /* Ignore window.name write restrictions. */ }
  }
  try {
    sessionStore?.setItem(TAB_ID_SESSION_KEY, freshId)
  } catch { /* Ignore storage write restrictions. */ }
  return freshId
}

let cachedDefaultTabId = null

/**
 * Return the resolved per-tab identifier for the current document lifecycle.
 */
export function getCurrentTabId() {
  if (cachedDefaultTabId) return cachedDefaultTabId
  const id = resolveTabId()
  cachedDefaultTabId = id
  return id
}

export function markOAuthPendingForTab(
  tabId = getCurrentTabId(),
  sessionStore = defaultStorage('sessionStorage'),
  win = defaultWindow(),
) {
  if (!tabId) return
  if (win) {
    try {
      win.name = `${TAB_NAME_PREFIX}${tabId}`
    } catch { /* Ignore window.name write restrictions. */ }
  }
  try {
    sessionStore?.setItem(TAB_ID_SESSION_KEY, tabId)
    sessionStore?.setItem(OAUTH_PENDING_TAB_KEY, tabId)
  } catch { /* Ignore storage restrictions. */ }
}

export function clearOAuthPendingForTab(sessionStore = defaultStorage('sessionStorage')) {
  try {
    sessionStore?.removeItem(OAUTH_PENDING_TAB_KEY)
  } catch { /* Ignore storage restrictions. */ }
}

export function setOAuthNextPath(
  nextPath,
  tabId = getCurrentTabId(),
  sessionStore = defaultStorage('sessionStorage'),
) {
  try {
    sessionStore?.setItem(getOAuthNextStorageKey(tabId), nextPath)
  } catch { /* Ignore storage restrictions. */ }
}

export function readOAuthNextPath(
  tabId = getCurrentTabId(),
  sessionStore = defaultStorage('sessionStorage'),
) {
  try {
    return sessionStore?.getItem(getOAuthNextStorageKey(tabId))
      ?? sessionStore?.getItem(OAUTH_NEXT_KEY)
      ?? null
  } catch {
    return null
  }
}

export function clearOAuthNextPath(
  tabId = getCurrentTabId(),
  sessionStore = defaultStorage('sessionStorage'),
) {
  try {
    sessionStore?.removeItem(getOAuthNextStorageKey(tabId))
    sessionStore?.removeItem(OAUTH_NEXT_KEY)
  } catch { /* Ignore storage restrictions. */ }
}

/**
 * Create a tab-scoped auth storage adapter backed strictly by sessionStorage (never reading or writing localStorage).
 */
export function createAuthStorage(sessionStore = defaultStorage('sessionStorage')) {
  return {
    getItem(key) {
      try {
        return sessionStore?.getItem(key) ?? null
      } catch {
        return null
      }
    },
    setItem(key, value) {
      try {
        sessionStore?.setItem(key, value)
      } catch { /* Ignore storage write restrictions. */ }
    },
    removeItem(key) {
      try {
        sessionStore?.removeItem(key)
      } catch { /* Ignore storage remove restrictions. */ }
    },
  }
}

/**
 * Remove only the active tab's Supabase auth tokens and transient OAuth state from sessionStorage.
 * Leaves other tabs' sessions and localStorage guest carts untouched.
 */
export function clearClientAuthStorage({
  sessionStore = defaultStorage('sessionStorage'),
  storageKey = null,
  tabId = null,
} = {}) {
  if (!sessionStore) return
  try {
    sessionStore.removeItem(OAUTH_PENDING_TAB_KEY)
    sessionStore.removeItem(OAUTH_NEXT_KEY)
    if (tabId) {
      sessionStore.removeItem(getOAuthNextStorageKey(tabId))
    }
  } catch {
    // Ignore storage access errors in restricted privacy modes.
  }

  try {
    const keys = listStorageKeys(sessionStore, (key) => {
      if (storageKey) {
        return key === storageKey || key.startsWith(`${storageKey}-`)
      }
      return isSupabaseAuthStorageKey(key)
    })
    for (const key of keys) {
      sessionStore.removeItem(key)
    }
  } catch {
    // Ignore storage access errors in restricted privacy modes.
  }
}

/**
 * Guard async access-context results so stale responses from a prior user session
 * or an in-progress sign-out never overwrite the active tab's permissions.
 */
export function shouldCommitAccessContext({
  requestSeq,
  latestRequestSeq,
  isSigningOut = false,
  expectedUserId = null,
  activeUserId = null,
  resolvedUserId = null,
}) {
  if (isSigningOut) return false
  if (requestSeq !== latestRequestSeq) return false
  if (!expectedUserId || !activeUserId) return false
  if (expectedUserId !== activeUserId) return false
  if (resolvedUserId && resolvedUserId !== expectedUserId) return false
  return true
}
