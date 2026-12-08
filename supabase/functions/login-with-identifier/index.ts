import { createClient } from 'npm:@supabase/supabase-js@2'
import { isValidUsername, jsonResponse, normalizeUsername, requestOrigin, safeError } from '../_shared/http.ts'

Deno.serve(async (request) => {
  const origin = requestOrigin(request)
  if (!origin) return safeError('Origin không được phép.', 403, origin)
  if (request.method === 'OPTIONS') return jsonResponse({}, 204, origin)
  if (request.method !== 'POST') return safeError('Phương thức không được hỗ trợ.', 405, origin)

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !anonKey || !serviceRoleKey) {
    return safeError('Dịch vụ đăng nhập chưa được cấu hình.', 503, origin)
  }

  let input: { identifier?: unknown; password?: unknown }
  try {
    input = await request.json()
  } catch {
    return safeError('Nội dung yêu cầu không hợp lệ.', 400, origin)
  }

  const username = normalizeUsername(input.identifier)
  const password = typeof input.password === 'string' ? input.password : ''
  if (!isValidUsername(username) || !password || password.length > 256) {
    return safeError('Tên đăng nhập hoặc mật khẩu chưa chính xác.', 401, origin)
  }

  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, account_status')
    .eq('username', username)
    .maybeSingle()

  if (profileError || !profile) {
    return safeError('Tên đăng nhập hoặc mật khẩu chưa chính xác.', 401, origin)
  }

  const { data: userData, error: userError } = await admin.auth.admin.getUserById(profile.id)
  const email = userData?.user?.email
  if (userError || !email) {
    return safeError('Tên đăng nhập hoặc mật khẩu chưa chính xác.', 401, origin)
  }

  const authClient = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: signInData, error: signInError } = await authClient.auth.signInWithPassword({
    email,
    password,
  })
  if (signInError || !signInData.session) {
    return safeError('Tên đăng nhập hoặc mật khẩu chưa chính xác.', 401, origin)
  }

  if (profile.account_status !== 'ACTIVE') {
    return safeError('Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ cửa hàng.', 403, origin)
  }

  return jsonResponse({ session: signInData.session }, 200, origin)
})
