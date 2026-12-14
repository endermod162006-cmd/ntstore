import { normalizePhone, normalizeUsername } from '../utils/authValidation'
import { supabase } from './supabaseClient'

function client() {
  if (!supabase) throw new Error('Supabase chưa được cấu hình.')
  return supabase
}

function localDateTimeToIso(value) {
  return value ? new Date(value).toISOString() : null
}

async function extractFunctionError(error, fallback) {
  try {
    const payload = await error?.context?.json()
    if (payload?.error) return new Error(payload.error)
  } catch {
    // Ignore non-JSON error bodies and use fallback message
  }
  return new Error(error?.message || fallback)
}

export async function listManagedStaff(storeId) {
  const { data, error } = await client().rpc('list_store_staff_admin', { _store_id: storeId })
  if (error) throw error
  return data || []
}

export async function inviteStaffMember({
  email,
  fullName,
  username = '',
  phone = '',
  password = '',
  roleCode = 'SALES_STAFF',
  branchId = '',
}) {
  const { data, error } = await client().functions.invoke('staff-invitations', {
    body: {
      email: email.trim().toLowerCase(),
      fullName: fullName.trim(),
      username: normalizeUsername(username),
      phone: phone.trim() ? normalizePhone(phone) : '',
      password,
      roleCode,
      branchId,
    },
  })
  if (error) throw await extractFunctionError(error, 'Không thể tạo tài khoản nhân viên.')
  if (data?.error) throw new Error(data.error)
  return data
}

export async function assignStaffBranchRole(staffId, roleCode, branchId) {
  const { error } = await client().rpc('assign_store_staff_branch_role', {
    _staff_id: staffId,
    _role_code: roleCode,
    _branch_id: branchId,
  })
  if (error) throw error
}

export async function updateManagedStaff(staffId, fullName, phone) {
  const { error } = await client().rpc('update_store_staff_profile', {
    _staff_id: staffId,
    _full_name: fullName,
    _phone: phone,
  })
  if (error) throw error
}

export async function setManagedStaffActive(staffId, active) {
  const { error } = await client().rpc('set_store_staff_active', { _staff_id: staffId, _active: active })
  if (error) throw error
}

export async function listAuditLogs(storeId) {
  const { data, error } = await client().from('audit_logs')
    .select('id, actor_id, action, resource_type, resource_id, old_value, new_value, created_at')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw error
  return data || []
}

export async function loadRevenueReport(storeId, from, to, branchId = null) {
  const { data, error } = await client().rpc('get_store_revenue_report', {
    _store_id: storeId,
    _from: from,
    _to: to,
    _branch_id: branchId || null,
  })
  if (error) throw error
  return data
}

export async function listPublicBranches(storeId) {
  const { data, error } = await client()
    .from('branches')
    .select('id, store_id, code, name, address, phone, is_active, is_default_online, sort_order')
    .eq('store_id', storeId)
    .eq('is_active', true)
    .order('sort_order')
    .order('name')
  if (error) throw error
  return data || []
}

export async function listStoreBranches(storeId) {
  const { data, error } = await client().rpc('list_store_branches', { _store_id: storeId })
  if (error) throw error
  return data || []
}

export async function createStoreBranch(storeId, values) {
  const { data, error } = await client().rpc('create_store_branch', {
    _store_id: storeId,
    _code: values.code,
    _name: values.name,
    _address: values.address || '',
    _phone: values.phone || '',
    _is_default_online: Boolean(values.isDefaultOnline),
  })
  if (error) throw error
  return data
}

export async function updateStoreBranch(branchId, values) {
  const { error } = await client().rpc('update_store_branch', {
    _branch_id: branchId,
    _code: values.code,
    _name: values.name,
    _address: values.address || '',
    _phone: values.phone || '',
    _is_default_online: Boolean(values.isDefaultOnline),
  })
  if (error) throw error
}

export async function setStoreBranchActive(branchId, active) {
  const { error } = await client().rpc('set_store_branch_active', {
    _branch_id: branchId,
    _active: Boolean(active),
  })
  if (error) throw error
}

export async function deleteOrDeactivateBranch(branchId) {
  const { data, error } = await client().rpc('delete_or_deactivate_branch', {
    _branch_id: branchId,
  })
  if (error) throw error
  return data
}

export async function allocateLegacyInventoryToBranch(variantId, branchId, quantity) {
  const { data, error } = await client().rpc('allocate_legacy_inventory_to_branch', {
    _variant_id: variantId,
    _branch_id: branchId,
    _quantity: Number(quantity),
  })
  if (error) throw error
  return data
}

export async function allocateAllLegacyInventoryToBranch(branchId, percent = 100) {
  const { data, error } = await client().rpc('allocate_all_legacy_inventory_to_branch', {
    _branch_id: branchId,
    _percent: Number(percent),
  })
  if (error) throw error
  return data
}

export async function listPosTransactions(storeId, branchId = null, status = null) {
  const { data, error } = await client().rpc('list_pos_transactions', {
    _store_id: storeId,
    _branch_id: branchId || null,
    _status: status || null,
  })
  if (error) throw error
  return data || []
}

export async function createPosTransactionDraft(storeId, payload) {
  const { data, error } = await client().rpc('create_pos_transaction_draft', {
    _store_id: storeId,
    _branch_id: payload.branchId || null,
    _customer_name: payload.customerName || 'Khách lẻ tại quầy',
    _customer_phone: payload.customerPhone || '',
    _payment_recording_method: payload.paymentRecordingMethod || 'CASH',
    _payment_reference: payload.paymentReference || '',
    _discount_amount: Number(payload.discountAmount) || 0,
    _note: payload.note || '',
    _items: payload.items || [],
  })
  if (error) throw error
  return data
}

export async function submitPosTransaction(transactionId) {
  const { error } = await client().rpc('submit_pos_transaction', { _transaction_id: transactionId })
  if (error) throw error
}

export async function approvePosTransaction(transactionId, note = '') {
  const { error } = await client().rpc('approve_pos_transaction', {
    _transaction_id: transactionId,
    _note: note,
  })
  if (error) throw error
}

export async function rejectPosTransaction(transactionId, reason) {
  const { error } = await client().rpc('reject_pos_transaction', {
    _transaction_id: transactionId,
    _reason: reason,
  })
  if (error) throw error
}

export async function cancelPosTransaction(transactionId, note = '') {
  const { error } = await client().rpc('cancel_pos_transaction', {
    _transaction_id: transactionId,
    _note: note,
  })
  if (error) throw error
}

export async function listStockRequests(storeId, branchId = null, status = null) {
  const { data, error } = await client().rpc('list_stock_requests', {
    _store_id: storeId,
    _branch_id: branchId || null,
    _status: status || null,
  })
  if (error) throw error
  return data || []
}

export async function createStockRequestDraft(storeId, payload) {
  const { data, error } = await client().rpc('create_stock_request_draft', {
    _store_id: storeId,
    _branch_id: payload.branchId || null,
    _supplier_name: payload.supplierName || '',
    _note: payload.note || '',
    _items: payload.items || [],
  })
  if (error) throw error
  return data
}

export async function submitStockRequest(requestId) {
  const { error } = await client().rpc('submit_stock_request', { _request_id: requestId })
  if (error) throw error
}

export async function approveStockRequest(requestId, note = '') {
  const { error } = await client().rpc('approve_stock_request', {
    _request_id: requestId,
    _note: note,
  })
  if (error) throw error
}

export async function rejectStockRequest(requestId, reason) {
  const { error } = await client().rpc('reject_stock_request', {
    _request_id: requestId,
    _reason: reason,
  })
  if (error) throw error
}

export async function cancelStockRequest(requestId, note = '') {
  const { error } = await client().rpc('cancel_stock_request', {
    _request_id: requestId,
    _note: note,
  })
  if (error) throw error
}

export async function directRestockBranchInventory(storeId, payload) {
  const { data, error } = await client().rpc('direct_restock_branch_inventory', {
    _store_id: storeId,
    _branch_id: payload.branchId || null,
    _supplier_name: payload.supplierName || '',
    _note: payload.note || '',
    _items: payload.items || [],
  })
  if (error) throw error
  return data
}

export async function loadStoreSettings(storeId) {
  const { data, error } = await client().from('store_settings')
    .select('contact_email, contact_phone, address_line, announcement, updated_at')
    .eq('store_id', storeId)
    .maybeSingle()
  if (error) throw error
  return data || { contact_email: '', contact_phone: '', address_line: '', announcement: '' }
}

export async function saveStoreSettings(storeId, values) {
  const { error } = await client().rpc('update_store_settings', {
    _store_id: storeId,
    _contact_email: values.contactEmail,
    _contact_phone: values.contactPhone,
    _address_line: values.addressLine,
    _announcement: values.announcement,
  })
  if (error) throw error
}

export async function listBanners(storeId) {
  const { data, error } = await client().from('banners')
    .select('id, store_id, title, image_url, image_alt, target_url, sort_order, is_active, starts_at, ends_at')
    .eq('store_id', storeId).order('sort_order').order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function saveBanner(storeId, values, bannerId = null) {
  const payload = {
    title: values.title.trim(), image_url: values.imageUrl.trim(), image_alt: values.imageAlt.trim(),
    target_url: values.targetUrl.trim() || '/', sort_order: Number(values.sortOrder) || 0,
    is_active: values.isActive, starts_at: localDateTimeToIso(values.startsAt), ends_at: localDateTimeToIso(values.endsAt),
  }
  const result = bannerId
    ? await client().from('banners').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', bannerId).eq('store_id', storeId)
    : await client().from('banners').insert({ ...payload, store_id: storeId })
  if (result.error) throw result.error
}

export async function deleteBanner(storeId, bannerId) {
  const { error } = await client().from('banners').delete().eq('id', bannerId).eq('store_id', storeId)
  if (error) throw error
}

export async function listPromotions(storeId) {
  const { data, error } = await client().from('promotions')
    .select('id, store_id, name, code, discount_type, discount_value, minimum_subtotal, max_redemptions, starts_at, ends_at, is_active')
    .eq('store_id', storeId).order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function savePromotion(storeId, values, promotionId = null) {
  const payload = {
    name: values.name.trim(), code: values.code.trim().toUpperCase(), discount_type: values.discountType,
    discount_value: Number(values.discountValue), minimum_subtotal: Number(values.minimumSubtotal) || 0,
    max_redemptions: values.maxRedemptions ? Number(values.maxRedemptions) : null,
    starts_at: localDateTimeToIso(values.startsAt), ends_at: localDateTimeToIso(values.endsAt), is_active: values.isActive,
  }
  const result = promotionId
    ? await client().from('promotions').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', promotionId).eq('store_id', storeId)
    : await client().from('promotions').insert({ ...payload, store_id: storeId })
  if (result.error) throw result.error
}

export async function deletePromotion(storeId, promotionId) {
  const { error } = await client().from('promotions').delete().eq('id', promotionId).eq('store_id', storeId)
  if (error) throw error
}
