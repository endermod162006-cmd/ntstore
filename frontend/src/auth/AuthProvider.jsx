import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { authService } from '../services/authService'
import { inviteStaffMember } from '../services/managementService'
import { clearAuthStorage, isSupabaseConfigured, supabase } from '../services/supabaseClient'
import { hasAllPermissions, hasAnyPermission, hasPermission, hasRole } from './permissions'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const navigate = useNavigate()
  const [session, setSession] = useState(null)
  const [accessContext, setAccessContext] = useState(null)
  const [sessionState, setSessionState] = useState(isSupabaseConfigured ? 'loading' : 'unconfigured')
  const [accessState, setAccessState] = useState('idle')
  const [authError, setAuthError] = useState('')
  const [isSigningOut, setIsSigningOut] = useState(false)
  const requestId = useRef(0)
  const sessionRef = useRef(null)
  const accessContextRef = useRef(null)
  const registeringRef = useRef(false)
  const inFlightContextRef = useRef(null)
  const signingOutRef = useRef(false)
  const signingOutPromiseRef = useRef(null)

  const resetAuthState = useCallback(() => {
    sessionRef.current = null
    accessContextRef.current = null
    inFlightContextRef.current = null
    setSession(null)
    setAccessContext(null)
    setAccessState('idle')
    setSessionState(isSupabaseConfigured ? 'anonymous' : 'unconfigured')
    setAuthError('')
  }, [])

  const refreshAccessContext = useCallback(async ({ silent = false, force = false } = {}) => {
    if (!isSupabaseConfigured || !supabase) return null
    const userId = sessionRef.current?.user?.id || null
    if (!force && inFlightContextRef.current && inFlightContextRef.current.userId === userId) {
      return inFlightContextRef.current.promise
    }

    const currentRequest = ++requestId.current
    if (!silent || !accessContextRef.current) {
      setAccessState('loading')
      setAuthError('')
    }

    const runPromise = (async () => {
      try {
        const result = await authService.getAccessContext()
        if (!result || result.account_status !== 'ACTIVE' || !result.role) {
          throw new Error('Tài khoản chưa được kích hoạt hoặc chưa được cấp quyền. Vui lòng liên hệ cửa hàng.')
        }
        const normalized = {
          ...result,
          permissions: Array.isArray(result.permissions) ? result.permissions : [],
        }
        if (currentRequest === requestId.current) {
          accessContextRef.current = normalized
          setAccessContext(normalized)
          setAccessState('ready')
          setAuthError('')
        }
        return normalized
      } catch (error) {
        if (currentRequest === requestId.current) {
          const accountInactive = error.message?.startsWith('Tài khoản chưa được kích hoạt')
          if (accountInactive || !silent || !accessContextRef.current) {
            accessContextRef.current = null
            setAccessContext(null)
            setAccessState(accountInactive ? 'inactive' : 'error')
            setAuthError(accountInactive
              ? error.message
              : 'Không thể xác minh quyền truy cập. Hãy thử lại hoặc đăng nhập lại.')
          } else {
            // Silent background poll hit a transient error: clear local UI only if session is no longer valid.
            void supabase.auth.getSession().then(({ data }) => {
              if (!data?.session && currentRequest === requestId.current) {
                resetAuthState()
                clearAuthStorage()
              }
            }).catch(() => {})
          }
        }
        throw error
      } finally {
        if (inFlightContextRef.current?.promise === runPromise) {
          inFlightContextRef.current = null
        }
      }
    })()

    inFlightContextRef.current = { userId, promise: runPromise }
    return runPromise
  }, [resetAuthState])

  const retryVerification = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return null
    setAuthError('')
    setSessionState('loading')
    try {
      const { data, error } = await supabase.auth.getSession()
      if (error) throw error
      sessionRef.current = data.session
      setSession(data.session)
      if (!data.session) {
        resetAuthState()
        return null
      }
      setSessionState('authenticated')
      return await refreshAccessContext({ silent: false, force: true })
    } catch (error) {
      setSessionState('error')
      setAuthError(error.message || 'Không thể khôi phục phiên đăng nhập. Vui lòng thử lại.')
      return null
    }
  }, [refreshAccessContext, resetAuthState])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setSessionState('unconfigured')
      return undefined
    }

    let mounted = true
    const subscription = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted || registeringRef.current) return
      if (!nextSession && signingOutRef.current) return
      const previousUserId = sessionRef.current?.user?.id || null
      sessionRef.current = nextSession
      setSession(nextSession)
      if (!nextSession) {
        requestId.current += 1
        resetAuthState()
        return
      }
      setSessionState('authenticated')
      const sameReadyUser = Boolean(
        accessContextRef.current &&
        accessContextRef.current.user_id === nextSession.user?.id &&
        previousUserId === nextSession.user?.id,
      )
      const silent = event === 'TOKEN_REFRESHED' || sameReadyUser
      window.setTimeout(() => {
        if (mounted) void refreshAccessContext({ silent }).catch(() => {})
      }, 0)
    }).data.subscription

    void supabase.auth.getSession().then(async ({ data, error }) => {
      if (!mounted) return
      if (error) throw error
      sessionRef.current = data.session
      setSession(data.session)
      if (!data.session) {
        resetAuthState()
        return
      }
      setSessionState('authenticated')
      await refreshAccessContext({ silent: Boolean(accessContextRef.current) })
    }).catch((error) => {
      if (!mounted) return
      setSessionState('error')
      setAuthError(error.message || 'Không thể khôi phục phiên đăng nhập.')
    })

    const verifyActiveSessionOnResume = (event) => {
      if (event?.type === 'visibilitychange' && document.visibilityState !== 'visible') return
      if (event?.type === 'pageshow' && !event.persisted && !sessionRef.current) return
      void supabase.auth.getSession().then(({ data }) => {
        if (!mounted) return
        if (!data?.session) {
          if (sessionRef.current || accessContextRef.current) {
            requestId.current += 1
            resetAuthState()
            clearAuthStorage()
          }
          return
        }
        sessionRef.current = data.session
        setSession(data.session)
        void refreshAccessContext({ silent: true }).catch(() => {})
      }).catch(() => {})
    }

    document.addEventListener('visibilitychange', verifyActiveSessionOnResume)
    window.addEventListener('pageshow', verifyActiveSessionOnResume)
    const refreshTimer = window.setInterval(() => {
      if (sessionRef.current) void refreshAccessContext({ silent: true }).catch(() => {})
    }, 60_000)

    return () => {
      mounted = false
      subscription.unsubscribe()
      document.removeEventListener('visibilitychange', verifyActiveSessionOnResume)
      window.removeEventListener('pageshow', verifyActiveSessionOnResume)
      window.clearInterval(refreshTimer)
      requestId.current += 1
    }
  }, [refreshAccessContext, resetAuthState])

  const signIn = useCallback(async (values) => authService.signIn(values), [])
  const signUp = useCallback(async (values) => {
    registeringRef.current = true
    try {
      const data = await authService.signUp(values)
      const hadSession = Boolean(data?.session)
      if (hadSession) {
        requestId.current += 1
        try {
          await authService.signOut()
        } catch {
          // Ensure auto-created registration session never remains active.
        } finally {
          resetAuthState()
          clearAuthStorage()
        }
      }
      return { ...data, hadSession }
    } finally {
      registeringRef.current = false
    }
  }, [resetAuthState])
  const signInWithGoogle = useCallback(async (nextPath) => authService.signInWithGoogle(nextPath), [])
  const requestPasswordReset = useCallback(async (email) => authService.requestPasswordReset(email), [])
  const updatePassword = useCallback(async (password) => authService.updatePassword(password), [])
  const signOut = useCallback(async ({ redirectTo = '/' } = {}) => {
    if (signingOutPromiseRef.current) return signingOutPromiseRef.current
    const promise = (async () => {
      signingOutRef.current = true
      setIsSigningOut(true)
      requestId.current += 1
      try {
        await authService.signOut()
      } catch {
        // Guarantee local session and tokens are cleared even if the remote logout call fails.
      } finally {
        resetAuthState()
        clearAuthStorage()
        if (redirectTo) {
          navigate(redirectTo, { replace: true })
        }
        window.setTimeout(() => {
          signingOutRef.current = false
          setIsSigningOut(false)
          signingOutPromiseRef.current = null
        }, 60)
      }
    })()
    signingOutPromiseRef.current = promise
    return promise
  }, [navigate, resetAuthState])
  const updateProfile = useCallback(async (values) => {
    const profile = await authService.updateProfile(values)
    setAccessContext((current) => {
      const next = current ? { ...current, full_name: profile.full_name, phone: profile.phone } : current
      accessContextRef.current = next
      return next
    })
    return profile
  }, [])
  const inviteStaff = useCallback(async (values) => inviteStaffMember(values), [])

  const status = !isSupabaseConfigured
    ? 'unconfigured'
    : sessionState === 'loading'
      ? 'loading'
      : sessionState === 'error'
        ? 'error'
        : !session
          ? 'anonymous'
          : accessState === 'loading'
            ? 'loading'
            : accessState === 'inactive'
              ? 'inactive'
              : accessState === 'error'
                ? 'error'
                : accessState === 'ready'
                ? 'authenticated'
                : 'loading'

  const permissions = accessContext?.permissions || []
  const value = useMemo(() => ({
    isConfigured: isSupabaseConfigured,
    status,
    isSigningOut,
    session,
    user: session?.user || null,
    role: accessContext?.role || null,
    storeId: accessContext?.store_id || null,
    branchId: accessContext?.branch_id || null,
    branchName: accessContext?.branch_name || '',
    branchCode: accessContext?.branch_code || '',
    branchActive: accessContext?.branch_active ?? null,
    needsBranchAssignment: Boolean(accessContext?.needs_branch_assignment),
    profile: accessContext ? {
      id: accessContext.user_id,
      fullName: accessContext.full_name || '',
      username: accessContext.username || '',
      phone: accessContext.phone || '',
      accountStatus: accessContext.account_status,
    } : null,
    permissions,
    authError,
    hasPermission: (permission) => hasPermission(permissions, permission),
    hasAnyPermission: (required) => hasAnyPermission(permissions, required),
    hasAllPermissions: (required) => hasAllPermissions(permissions, required),
    hasRole: (required) => hasRole(accessContext?.role, required),
    refreshAccessContext,
    retryVerification,
    signIn,
    signUp,
    signInWithGoogle,
    requestPasswordReset,
    updatePassword,
    signOut,
    updateProfile,
    inviteStaff,
  }), [accessContext, authError, inviteStaff, isSigningOut, permissions, refreshAccessContext, requestPasswordReset, retryVerification, session, signIn, signInWithGoogle, signOut, signUp, status, updatePassword, updateProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth phải được gọi bên trong AuthProvider.')
  return context
}
