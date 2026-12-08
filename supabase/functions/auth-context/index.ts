import { createClient } from 'npm:@supabase/supabase-js@2'
import { jsonResponse, requestOrigin, safeError } from '../_shared/http.ts'

Deno.serve(async (request) => {
  const origin = requestOrigin(request)
  if (!origin) return safeError('Origin không được phép.', 403, origin)
  if (request.method === 'OPTIONS') return jsonResponse({}, 204, origin)
  if (request.method !== 'GET') return safeError('Phương thức không được hỗ trợ.', 405, origin)

  const authorization = request.headers.get('Authorization')
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return safeError('Cần đăng nhập để xem quyền truy cập.', 401, origin)

  const url = Deno.env.get('SUPABASE_URL')
  const publishableKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !publishableKey) return safeError('Dịch vụ xác thực chưa được cấu hình.', 503, origin)

  const client = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data: { user }, error: userError } = await client.auth.getUser(token)
  if (userError || !user) return safeError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', 401, origin)

  const { data, error } = await client.rpc('get_my_access_context')
  if (error) return safeError('Không thể tải quyền truy cập của tài khoản.', 500, origin)
  if (!data || data.user_id !== user.id) return safeError('Tài khoản chưa có hồ sơ quyền hợp lệ.', 403, origin)
  if (data.account_status !== 'ACTIVE') return safeError('Tài khoản đã bị vô hiệu hóa.', 403, origin)

  return jsonResponse({ user: { id: user.id, email: user.email }, access: data }, 200, origin)
})
