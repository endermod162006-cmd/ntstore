import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { authService } from '../services/authService'
import { inviteStaffMember } from '../services/managementService'
import { isSupabaseConfigured, supabase } from '../services/supabaseClient'
import { hasAllPermissions, hasAnyPermission, hasPermission, hasRole } from './permissions'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [accessContext, setAccessContext] = useState(null)
  const [sessionState, setSessionState] = useState(isSupabaseConfigured ? 'loading' : 'unconfigured')
  const [accessState, setAccessState] = useState('idle')
  const [authError, setAuthError] = useState('')
  const requestId = useRef(0)
  const sessionRef = useRef(null)
  const registeringRef = useRef(false)

  const refreshAccessContext = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return null
    const currentRequest = ++requestId.current
    setAccessState('loading')
    setAuthError('')
    try {
      const result = await authService.getAccessContext()
      if (!result || result.account_status !== 'ACTIVE' || !result.role) {
        throw new Error('Tài khoản chưa được kích hoạt hoặc chưa được cấp quyền. Vui lòng liên hệ cửa hàng.')
      }
      if (currentRequest === requestId.current) {
        setAccessContext({ ...result, permissions: Array.isArray(result.permissions) ? result.permissions : [] })
        setAccessState('ready')
      }
      return result
    } catch (error) {
      if (currentRequest === requestId.current) {
        setAccessContext(null)
        const accountInactive = error.message?.startsWith('Tài khoản chưa được kích hoạt')
        setAccessState(accountInactive ? 'inactive' : 'error')
        setAuthError(accountInactive
          ? error.message
          : 'Không thể xác minh quyền truy cập. Hãy thử đăng nhập lại hoặc liên hệ cửa hàng.')
      }
      throw error
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setSessionState('unconfigured')
      return undefined
    }

    let mounted = true
    const subscription = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted || registeringRef.current) return
      sessionRef.current = nextSession
      setSession(nextSession)
      if (!nextSession) {
        requestId.current += 1
        setAccessContext(null)
        setAccessState('idle')
        setSessionState('anonymous')
        setAuthError('')
        return
      }
      setSessionState('authenticated')
      setAccessState('loading')
      window.setTimeout(() => {
        if (mounted) void refreshAccessContext().catch(() => {})
      }, 0)
    }).data.subscription

    void supabase.auth.getSession().then(async ({ data, error }) => {
      if (!mounted) return
      if (error) throw error
      sessionRef.current = data.session
      setSession(data.session)
      if (!data.session) {
        setSessionState('anonymous')
        setAccessState('idle')
        return
      }
      setSessionState('authenticated')
      await refreshAccessContext()
    }).catch((error) => {
      if (!mounted) return
      setSessionState('error')
      setAuthError(error.message || 'Không thể khôi phục phiên đăng nhập.')
    })

    const refreshOnReturn = () => {
      if (document.visibilityState === 'visible' && sessionRef.current) {
        void refreshAccessContext().catch(() => {})
      }
    }
    document.addEventListener('visibilitychange', refreshOnReturn)
    const refreshTimer = window.setInterval(() => {
      if (sessionRef.current) void refreshAccessContext().catch(() => {})
    }, 60_000)

    return () => {
      mounted = false
      subscription.unsubscribe()
      document.removeEventListener('visibilitychange', refreshOnReturn)
      window.clearInterval(refreshTimer)
      requestId.current += 1
    }
  }, [refreshAccessContext])

  const signIn = useCallback(async (values) => authService.signIn(values), [])
  const signUp = useCallback(async (values) => {
    registeringRef.current = true
    try {
      const data = await authService.signUp(values)
      const hadSession = Boolean(data?.session)
      if (hadSession) {
        requestId.current += 1
        await authService.signOut()
        sessionRef.current = null
        setSession(null)
        setAccessContext(null)
        setAccessState('idle')
        setSessionState('anonymous')
        setAuthError('')
      }
      return { ...data, hadSession }
    } finally {
      registeringRef.current = false
    }
  }, [])
  const signInWithGoogle = useCallback(async (nextPath) => authService.signInWithGoogle(nextPath), [])
  const requestPasswordReset = useCallback(async (email) => authService.requestPasswordReset(email), [])
  const updatePassword = useCallback(async (password) => authService.updatePassword(password), [])
  const signOut = useCallback(async () => {
    requestId.current += 1
    await authService.signOut()
    setSession(null)
    setAccessContext(null)
    setAccessState('idle')
    setSessionState('anonymous')
    setAuthError('')
  }, [])
  const updateProfile = useCallback(async (values) => {
    const profile = await authService.updateProfile(values)
    setAccessContext((current) => current ? { ...current, full_name: profile.full_name, phone: profile.phone } : current)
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
    signIn,
    signUp,
    signInWithGoogle,
    requestPasswordReset,
    updatePassword,
    signOut,
    updateProfile,
    inviteStaff,
  }), [accessContext, authError, inviteStaff, permissions, refreshAccessContext, requestPasswordReset, session, signIn, signInWithGoogle, signOut, signUp, status, updatePassword, updateProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth phải được gọi bên trong AuthProvider.')
  return context
}
