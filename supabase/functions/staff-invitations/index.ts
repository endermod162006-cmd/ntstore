import { createClient } from 'npm:@supabase/supabase-js@2'
import { isValidEmail, jsonResponse, requestOrigin, safeError } from '../_shared/http.ts'

Deno.serve(async (request) => {
  const origin = requestOrigin(request)
  if (!origin) return safeError('Origin không được phép.', 403, origin)
  if (request.method === 'OPTIONS') return jsonResponse({}, 204, origin)
  if (request.method !== 'POST') return safeError('Phương thức không được hỗ trợ.', 405, origin)

  const authorization = request.headers.get('Authorization')
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return safeError('Cần đăng nhập.', 401, origin)

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const appUrl = Deno.env.get('APP_URL')
  if (!url || !anonKey || !serviceRoleKey || !appUrl) {
    return safeError('Dịch vụ mời nhân viên chưa được cấu hình.', 503, origin)
  }

  const actorClient = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data: { user: actor }, error: actorError } = await actorClient.auth.getUser(token)
  if (actorError || !actor) return safeError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', 401, origin)

  const { data: access, error: accessError } = await actorClient.rpc('get_my_access_context')
  if (accessError || !access || access.account_status !== 'ACTIVE') {
    return safeError('Không thể xác minh quyền quản lý nhân viên.', 403, origin)
  }
  if (!Array.isArray(access.permissions) || !access.permissions.includes('staff.create') || !access.store_id) {
    return safeError('Bạn không có quyền mời nhân viên.', 403, origin)
  }

  let input: { email?: unknown; fullName?: unknown }
  try {
    input = await request.json()
  } catch {
    return safeError('Nội dung yêu cầu không hợp lệ.', 400, origin)
  }
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  const fullName = typeof input.fullName === 'string' ? input.fullName.trim() : ''
  if (!isValidEmail(email) || fullName.length < 2 || fullName.length > 120) {
    return safeError('Hãy nhập email hợp lệ và họ tên từ 2 đến 120 ký tự.', 400, origin)
  }

  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: invite, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo: `${appUrl.replace(/\/$/, '')}/auth/callback`,
  })
  if (inviteError || !invite.user) {
    return safeError('Không thể gửi lời mời. Kiểm tra email và trạng thái tài khoản rồi thử lại.', 409, origin)
  }

  const { error: roleError } = await admin.from('user_roles').upsert({
    user_id: invite.user.id,
    role_code: 'STAFF',
    store_id: access.store_id,
    assigned_by: actor.id,
    is_active: true,
  }, { onConflict: 'user_id' })

  if (roleError) {
    await admin.auth.admin.deleteUser(invite.user.id)
    return safeError('Không thể gán vai trò nhân viên. Lời mời đã bị hủy.', 500, origin)
  }

  await admin.from('audit_logs').insert({
    actor_id: actor.id,
    store_id: access.store_id,
    action: 'staff.invited',
    resource_type: 'user',
    resource_id: invite.user.id,
    new_value: { role: 'STAFF', email },
  })

  return jsonResponse({ invited: true, email }, 201, origin)
})
