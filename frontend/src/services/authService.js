import { isSupabaseConfigured, setRememberSession, supabase } from './supabaseClient'
import { normalizePhone } from '../utils/authValidation'

function requireSupabase() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Ứng dụng chưa được cấu hình kết nối Supabase. Hãy thiết lập frontend/.env.local theo README.md.')
  }
  return supabase
}

const authCallbackUrl = () => `${window.location.origin}/auth/callback`

export const authService = {
  isConfigured: isSupabaseConfigured,

  async signIn({ email, password, rememberMe = true }) {
    setRememberSession(rememberMe)
    const client = requireSupabase()
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    })
    if (error) throw error
    return data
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
    setRememberSession(true)
    const client = requireSupabase()
    const safeNextPath = typeof nextPath === 'string' && nextPath.startsWith('/') && !nextPath.startsWith('//') && !nextPath.includes('\\')
      ? nextPath
      : '/'
    window.sessionStorage.setItem('tclothes:oauth-next', safeNextPath)
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: authCallbackUrl() },
    })
    if (error) throw error
    return data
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
    const { error } = await client.auth.signOut()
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

  async inviteStaff({ email, fullName }) {
    const client = requireSupabase()
    const { data, error } = await client.functions.invoke('staff-invitations', {
      body: { email: email.trim().toLowerCase(), fullName: fullName.trim() },
    })
    if (error) throw error
    if (data?.error) throw new Error(data.error)
    return data
  },
}
