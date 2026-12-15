import { currentTabId, isSupabaseConfigured, supabase } from './supabaseClient'
import {
  clearOAuthPendingForTab,
  markOAuthPendingForTab,
  setOAuthNextPath,
} from '../utils/authStorage'
import { normalizePhone, normalizeUsername } from '../utils/authValidation'

function requireSupabase() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Ứng dụng chưa được cấu hình kết nối Supabase. Hãy thiết lập frontend/.env.local theo README.md.')
  }
  return supabase
}

async function parseFunctionError(error, fallback) {
  const response = error?.context
  if (response && typeof response.json === 'function') {
    try {
      const payload = await response.clone().json()
      if (payload?.error) return new Error(payload.error)
    } catch { /* Ignore non-JSON error bodies. */ }
  }
  return error?.message ? new Error(error.message) : new Error(fallback)
}

const authCallbackUrl = () => `${window.location.origin}/auth/callback`

export const authService = {
  isConfigured: isSupabaseConfigured,

  async signIn({ email, identifier, password }) {
    const client = requireSupabase()
    const rawIdentifier = String(identifier ?? email ?? '').trim().toLowerCase()
    if (rawIdentifier.includes('@')) {
      const { data, error } = await client.auth.signInWithPassword({
        email: rawIdentifier,
        password,
      })
      if (error) throw error
      return data
    }

    const { data, error } = await client.functions.invoke('login-with-identifier', {
      body: { identifier: normalizeUsername(rawIdentifier), password },
    })
    if (error) throw await parseFunctionError(error, 'Tên đăng nhập hoặc mật khẩu chưa chính xác.')
    if (!data?.session?.access_token || !data?.session?.refresh_token) {
      throw new Error(data?.error || 'Tên đăng nhập hoặc mật khẩu chưa chính xác.')
    }
    const { data: sessionData, error: sessionError } = await client.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    })
    if (sessionError) throw sessionError
    return sessionData
  },

  async signUp({ email, password, fullName, phone }) {
    const client = requireSupabase()
    const { data, error } = await client.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: { full_name: fullName.trim(), phone: phone.trim() ? normalizePhone(phone) : null },
        emailRedirectTo: authCallbackUrl(),
      },
    })
    if (error) throw error
    return data
  },

  async signInWithGoogle(nextPath = '/') {
    const client = requireSupabase()
    const safeNextPath = typeof nextPath === 'string' && nextPath.startsWith('/') && !nextPath.startsWith('//') && !nextPath.includes('\\')
      ? nextPath
      : '/'
    setOAuthNextPath(safeNextPath, currentTabId)
    markOAuthPendingForTab(currentTabId)
    try {
      const { data, error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: authCallbackUrl() },
      })
      if (error) throw error
      return data
    } catch (error) {
      clearOAuthPendingForTab()
      throw error
    }
  },

  async requestPasswordReset(email) {
    const client = requireSupabase()
    const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw error
  },

  async updatePassword(password) {
    const client = requireSupabase()
    const { data, error } = await client.auth.updateUser({ password })
    if (error) throw error
    return data
  },

  async signOut() {
    const client = requireSupabase()
    const { error } = await client.auth.signOut({ scope: 'local' })
    if (error) throw error
  },

  async getSession() {
    const client = requireSupabase()
    const { data, error } = await client.auth.getSession()
    if (error) throw error
    return data.session
  },

  async getAccessContext() {
    const client = requireSupabase()
    const { data, error } = await client.rpc('get_my_access_context')
    if (error) throw error
    return data
  },

  async updateProfile({ fullName, phone }) {
    const client = requireSupabase()
    const { data: { user }, error: userError } = await client.auth.getUser()
    if (userError) throw userError
    if (!user) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
    const { data, error } = await client
      .from('profiles')
      .update({ full_name: fullName.trim(), phone: phone.trim() ? normalizePhone(phone) : null })
      .eq('id', user.id)
      .select('id, full_name, phone, account_status')
      .single()
    if (error) throw error
    return data
  },

  async inviteStaff({ email, fullName, username = '', phone = '', password = '' }) {
    const client = requireSupabase()
    const { data, error } = await client.functions.invoke('staff-invitations', {
      body: {
        email: email.trim().toLowerCase(),
        fullName: fullName.trim(),
        username: normalizeUsername(username),
        phone: phone.trim() ? normalizePhone(phone) : '',
        password,
      },
    })
    if (error) throw await parseFunctionError(error, 'Không thể tạo tài khoản nhân viên.')
    if (data?.error) throw new Error(data.error)
    return data
  },
}
