import { supabase } from './supabaseClient'

function client() {
  if (!supabase) throw new Error('Supabase chưa được cấu hình.')
  return supabase
}

function localDateTimeToIso(value) {
  return value ? new Date(value).toISOString() : null
}

export async function listManagedStaff(storeId) {
  const { data, error } = await client().rpc('list_store_staff_admin', { _store_id: storeId })
  if (error) throw error
  return data || []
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

export async function loadRevenueReport(storeId, from, to) {
  const { data, error } = await client().rpc('get_store_revenue_report', {
    _store_id: storeId,
    _from: from,
    _to: to,
  })
  if (error) throw error
  return data || []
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
