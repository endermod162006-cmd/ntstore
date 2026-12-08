import { createClient } from 'npm:@supabase/supabase-js@2'
import { isValidEmail, jsonResponse, safeError as corsResponseError } from '../_shared/http.ts'

function safeError(message: string, status = 400) {
  return corsResponseError(message, status, '')
}

function constantTimeEqual(left: string, right: string) {
  const encoder = new TextEncoder()
  const a = encoder.encode(left)
  const b = encoder.encode(right)
  if (a.length !== b.length) return false
  let mismatch = 0
  for (let index = 0; index < a.length; index += 1) mismatch |= a[index] ^ b[index]
  return mismatch === 0
}

function slugify(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 72)
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return safeError('Phương thức không được hỗ trợ.', 405)
  const expectedSecret = Deno.env.get('OWNER_BOOTSTRAP_SECRET') || ''
  const suppliedSecret = request.headers.get('x-bootstrap-token') || ''
  if (expectedSecret.length < 32 || !constantTimeEqual(suppliedSecret, expectedSecret)) {
    return safeError('Không được phép khởi tạo Owner.', 401)
  }

  const url = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const appUrl = Deno.env.get('APP_URL')
  if (!url || !serviceRoleKey || !appUrl) return safeError('Dịch vụ khởi tạo Owner chưa được cấu hình.', 503)

  let input: { email?: unknown; fullName?: unknown; storeName?: unknown }
  try {
    input = await request.json()
  } catch {
    return safeError('Nội dung yêu cầu không hợp lệ.', 400)
  }
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  const fullName = typeof input.fullName === 'string' ? input.fullName.trim() : ''
  const storeName = typeof input.storeName === 'string' ? input.storeName.trim() : ''
  if (!isValidEmail(email) || fullName.length < 2 || fullName.length > 120 || storeName.length < 2 || storeName.length > 120) {
    return safeError('Hãy nhập email, họ tên và tên cửa hàng hợp lệ.', 400)
  }

  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: claim, error: claimError } = await admin.rpc('claim_owner_bootstrap')
  if (claimError || claim !== true) return safeError('Quy trình khởi tạo Owner đã được sử dụng hoặc đang chạy.', 409)

  const releaseClaim = async () => { await admin.rpc('release_owner_bootstrap') }
  const { count, error: ownerCheckError } = await admin
    .from('user_roles')
    .select('user_id', { count: 'exact', head: true })
    .eq('role_code', 'OWNER')
    .eq('is_active', true)
  if (ownerCheckError) {
    await releaseClaim()
    return safeError('Không thể xác minh trạng thái khởi tạo Owner.', 500)
  }
  if ((count || 0) > 0) {
    await admin.rpc('complete_owner_bootstrap')
    return safeError('Owner đầu tiên đã được khởi tạo; endpoint này đã khóa.', 409)
  }

  const baseSlug = slugify(storeName) || 't-clothes'
  const storeSlug = `${baseSlug}-${crypto.randomUUID().slice(0, 8)}`
  const { data: store, error: storeError } = await admin.from('stores')
    .insert({ name: storeName, slug: storeSlug })
    .select('id')
    .single()
  if (storeError || !store) {
    await releaseClaim()
    return safeError('Không thể tạo cửa hàng.', 500)
  }

  const { error: categorySeedError } = await admin.from('categories').insert([
    { store_id: store.id, name: 'Thời trang nữ', slug: 'women' },
    { store_id: store.id, name: 'Thời trang nam', slug: 'men' },
    { store_id: store.id, name: 'Dành cho trẻ em', slug: 'kids' },
    { store_id: store.id, name: 'Đồ sơ sinh', slug: 'baby' },
  ])
  if (categorySeedError) {
    await admin.from('stores').delete().eq('id', store.id)
    await releaseClaim()
    return safeError('Không thể tạo danh mục cửa hàng ban đầu.', 500)
  }

  const { data: invite, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo: `${appUrl.replace(/\/$/, '')}/auth/callback`,
  })
  if (inviteError || !invite.user) {
    await admin.from('stores').delete().eq('id', store.id)
    await releaseClaim()
    return safeError('Không thể mời Owner. Email có thể đã được đăng ký hoặc chưa được cấu hình gửi thư.', 409)
  }

  const { error: creatorError } = await admin.from('stores').update({ created_by: invite.user.id }).eq('id', store.id)
  if (creatorError) {
    await admin.auth.admin.deleteUser(invite.user.id)
    await admin.from('stores').delete().eq('id', store.id)
    await releaseClaim()
    return safeError('Không thể lưu chủ cửa hàng khởi tạo. Lời mời đã được hủy.', 500)
  }

  const { error: assignmentError } = await admin.from('user_roles').upsert({
    user_id: invite.user.id,
    role_code: 'OWNER',
    store_id: store.id,
    assigned_by: null,
    is_active: true,
  }, { onConflict: 'user_id' })
  if (assignmentError) {
    await admin.auth.admin.deleteUser(invite.user.id)
    await admin.from('stores').delete().eq('id', store.id)
    await releaseClaim()
    return safeError('Không thể gán quyền Owner. Tài khoản mời đã được hủy.', 500)
  }

  await admin.from('audit_logs').insert({
    actor_id: invite.user.id,
    store_id: store.id,
    action: 'owner.bootstrapped',
    resource_type: 'user',
    resource_id: invite.user.id,
    new_value: { role: 'OWNER', email },
  })

  const { data: completed, error: completionError } = await admin.rpc('complete_owner_bootstrap')
  if (completionError || completed !== true) {
    return safeError('Owner đã được tạo, nhưng không thể hoàn tất trạng thái khởi tạo. Liên hệ quản trị Supabase.', 500)
  }

  return jsonResponse({ ownerInvited: true, storeId: store.id, email }, 201, '')
})
