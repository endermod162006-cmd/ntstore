import { supabase } from './supabaseClient'
import { parseVariantAttributes } from '../utils/productCode'

const productImageBucket = import.meta.env.VITE_SUPABASE_PRODUCT_BUCKET?.trim() || 'product-images'

function client() {
  if (!supabase) throw new Error('Supabase chưa được cấu hình.')
  return supabase
}

export function resolveProductImageUrl(path) {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  return client().storage.from(productImageBucket).getPublicUrl(path).data.publicUrl
}

export async function listCategories(storeId) {
  const { data, error } = await client().from('categories')
    .select('id, store_id, parent_id, name, slug, description, level, sort_order, is_active, is_fixed, created_at')
    .eq('store_id', storeId)
    .order('level', { ascending: true })
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })
  if (error) throw error
  return data || []
}

export async function saveCategory(storeId, values, categoryId = null, { fixedOnly = false } = {}) {
  const payload = fixedOnly
    ? { description: values.description.trim() }
    : {
        name: values.name.trim(),
        slug: values.slug.trim().toLowerCase(),
        description: values.description.trim(),
        is_active: values.isActive,
      }
  const result = categoryId
    ? await client().from('categories').update(payload).eq('id', categoryId)
    : await client().from('categories').insert({ ...payload, store_id: storeId })
  if (result.error) throw result.error
}

export async function listManagedProducts(storeId) {
  const api = client()
  const [{ data: store }, { data: products, error: productError }, categories] = await Promise.all([
    api.from('stores').select('id, name, slug').eq('id', storeId).maybeSingle(),
    api.from('products').select('id, store_id, category_id, product_code, name, slug, description, price, compare_at_price, status, created_at')
      .eq('store_id', storeId).order('created_at', { ascending: false }),
    listCategories(storeId),
  ])
  if (productError) throw productError
  const ids = (products || []).map((item) => item.id)
  let variants = []
  let images = []
  if (ids.length) {
    const [variantResult, imageResult] = await Promise.all([
      api.from('product_variants')
        .select('id, product_id, sku, attributes, price_override, is_active')
        .in('product_id', ids).order('sku'),
      api.from('product_images')
        .select('id, product_id, storage_path, alt_text, sort_order')
        .in('product_id', ids).order('sort_order', { ascending: true }),
    ])
    if (variantResult.error) throw variantResult.error
    if (imageResult.error) throw imageResult.error
    variants = variantResult.data || []
    images = imageResult.data || []
  }
  const categoryById = new Map(categories.map((category) => [category.id, category]))
  const formatCategoryPath = (categoryId) => {
    const names = []
    let current = categoryById.get(categoryId)
    let depth = 0
    while (current && depth < 4) {
      names.unshift(current.name)
      current = current.parent_id ? categoryById.get(current.parent_id) : null
      depth += 1
    }
    return names.join(' › ')
  }
  const variantsByProduct = new Map()
  for (const variant of variants) {
    const group = variantsByProduct.get(variant.product_id) || []
    group.push(variant)
    variantsByProduct.set(variant.product_id, group)
  }
  const imagesByProduct = new Map()
  for (const image of images) {
    const group = imagesByProduct.get(image.product_id) || []
    group.push({ ...image, url: resolveProductImageUrl(image.storage_path) })
    imagesByProduct.set(image.product_id, group)
  }
  return {
    store: store || null,
    categories,
    products: (products || []).map((product) => ({
      ...product,
      category: categoryById.get(product.category_id),
      categoryPath: formatCategoryPath(product.category_id),
      variants: variantsByProduct.get(product.id) || [],
      images: imagesByProduct.get(product.id) || [],
    })),
  }
}

export async function uploadProductImage({ storeId, productId, file, altText = '', sortOrder = 0 }) {
  const api = client()
  const safeName = String(file?.name || 'product.png')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'product.png'
  const storagePath = `${storeId}/${productId}/${Date.now()}-${safeName}`

  const { error: uploadError } = await api.storage
    .from(productImageBucket)
    .upload(storagePath, file, {
      cacheControl: '3600',
      contentType: file?.type || 'image/png',
      upsert: false,
    })

  if (uploadError) {
    const message = String(uploadError.message || '').toLowerCase()
    if (message.includes('row-level security') || message.includes('permission') || uploadError.statusCode === '403') {
      throw new Error('Bucket product-images chưa bật quyền tải ảnh (cần áp dụng migration Storage RLS).')
    }
    throw uploadError
  }

  const { data, error: rowError } = await api
    .from('product_images')
    .insert({
      product_id: productId,
      storage_path: storagePath,
      alt_text: altText.trim(),
      sort_order: sortOrder,
    })
    .select('id, product_id, storage_path, alt_text, sort_order')
    .single()

  if (rowError) {
    await api.storage.from(productImageBucket).remove([storagePath]).catch(() => {})
    throw rowError
  }
  return { ...data, url: resolveProductImageUrl(data.storage_path) }
}

export async function deleteProductImage({ imageId, storagePath }) {
  const api = client()
  const { error } = await api.from('product_images').delete().eq('id', imageId)
  if (error) throw error
  if (storagePath && !/^https?:\/\//i.test(storagePath)) {
    await api.storage.from(productImageBucket).remove([storagePath]).catch(() => {})
  }
}

export async function saveProduct(storeId, values, productId = null) {
  const payload = {
    category_id: values.categoryId,
    product_code: values.productCode?.trim().toUpperCase() || null,
    name: values.name.trim(),
    slug: values.slug.trim().toLowerCase(),
    description: values.description.trim(),
    price: Number(values.price),
    compare_at_price: values.compareAtPrice ? Number(values.compareAtPrice) : null,
    status: values.status,
  }
  const result = productId
    ? await client().from('products').update(payload).eq('id', productId).eq('store_id', storeId).select('id, store_id, category_id, product_code, name, slug, description, price, compare_at_price, status').single()
    : await client().from('products').insert({ ...payload, store_id: storeId }).select('id, store_id, category_id, product_code, name, slug, description, price, compare_at_price, status').single()
  if (result.error) throw result.error
  return result.data
}

export async function createProductVariant(productId, values) {
  const attributes = parseVariantAttributes(values.attributes)
  const { error } = await client().from('product_variants').insert({
    product_id: productId,
    sku: values.sku.trim().toUpperCase(),
    attributes,
    price_override: values.priceOverride ? Number(values.priceOverride) : null,
    is_active: true,
  })
  if (error) throw error
}

export async function listInventory(storeId) {
  const api = client()
  const [{ data: stocks, error: stockError }, { data: movements, error: movementError }] = await Promise.all([
    api.from('inventory_stock').select('variant_id, store_id, quantity, updated_at').eq('store_id', storeId),
    api.from('inventory_movements').select('id, variant_id, actor_id, delta, reason, reference_id, created_at')
      .eq('store_id', storeId).order('created_at', { ascending: false }).limit(30),
  ])
  if (stockError) throw stockError
  if (movementError) throw movementError
  const variantIds = [...new Set([...(stocks || []).map((row) => row.variant_id), ...(movements || []).map((row) => row.variant_id)])]
  let variants = []
  let products = []
  if (variantIds.length) {
    const { data, error } = await api.from('product_variants').select('id, product_id, sku, attributes').in('id', variantIds)
    if (error) throw error
    variants = data || []
    const productIds = [...new Set(variants.map((row) => row.product_id))]
    if (productIds.length) {
      const result = await api.from('products').select('id, name').in('id', productIds)
      if (result.error) throw result.error
      products = result.data || []
    }
  }
  const variantById = new Map(variants.map((row) => [row.id, row]))
  const productById = new Map(products.map((row) => [row.id, row]))
  return {
    stocks: (stocks || []).map((row) => {
      const variant = variantById.get(row.variant_id)
      return { ...row, sku: variant?.sku || '', attributes: variant?.attributes || {}, productName: productById.get(variant?.product_id)?.name || 'Sản phẩm' }
    }),
    movements: (movements || []).map((row) => ({ ...row, sku: variantById.get(row.variant_id)?.sku || '' })),
  }
}

export async function adjustInventory(variantId, delta, reason) {
  const { data, error } = await client().rpc('adjust_inventory', {
    _variant_id: variantId,
    _delta: Number(delta),
    _reason: reason,
  })
  if (error) throw error
  return data
}

export async function listOrders(reviewingCustomerId = null) {
  const api = client()
  const { data: orders, error } = await api.from('orders')
    .select('id, store_id, customer_id, status, payment_status, payment_method, subtotal, shipping_fee, total, shipping_address, customer_note, created_at')
    .order('created_at', { ascending: false })
  if (error) throw error
  const ids = (orders || []).map((item) => item.id)
  let items = []
  if (ids.length) {
    const result = await api.from('order_items').select('id, order_id, product_id, product_name, sku, quantity, unit_price')
      .in('order_id', ids).order('created_at')
    if (result.error) throw result.error
    items = result.data || []
  }
  const byOrder = new Map()
  for (const item of items) {
    const group = byOrder.get(item.order_id) || []
    group.push(item)
    byOrder.set(item.order_id, group)
  }
  const productIds = [...new Set(items.map((item) => item.product_id))]
  let reviewedProducts = new Set()
  if (reviewingCustomerId && productIds.length) {
    const { data, error: reviewError } = await api.from('reviews').select('product_id')
      .eq('user_id', reviewingCustomerId).in('product_id', productIds)
    if (reviewError) throw reviewError
    reviewedProducts = new Set((data || []).map((row) => row.product_id))
  }
  return (orders || []).map((order) => ({
    ...order,
    items: (byOrder.get(order.id) || []).map((item) => ({ ...item, alreadyReviewed: reviewedProducts.has(item.product_id) })),
  }))
}

export async function createProductReview(userId, item, rating, content) {
  const { error } = await client().from('reviews').insert({
    user_id: userId,
    product_id: item.product_id,
    order_item_id: item.id,
    rating: Number(rating),
    content: content.trim(),
  })
  if (error) throw error
}

export async function setOrderStatus(orderId, status, note = '') {
  const { error } = await client().rpc('update_order_status', {
    _order_id: orderId,
    _new_status: status,
    _note: note,
  })
  if (error) throw error
}

export async function listAddresses(userId) {
  const { data, error } = await client().from('customer_addresses')
    .select('id, user_id, recipient_name, phone, address_line, ward, district, province, is_default, created_at')
    .eq('user_id', userId).order('is_default', { ascending: false }).order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function saveAddress(userId, values, addressId = null) {
  const desiredDefault = Boolean(values.isDefault)
  const payload = {
    user_id: userId,
    recipient_name: values.recipientName.trim(),
    phone: values.phone.trim(),
    address_line: values.addressLine.trim(),
    ward: values.ward.trim(),
    district: values.district.trim(),
    province: values.province.trim(),
  }
  if (addressId && !desiredDefault) payload.is_default = false
  const result = addressId
    ? await client().from('customer_addresses').update(payload).eq('id', addressId).eq('user_id', userId).select('id').single()
    : await client().from('customer_addresses').insert({ ...payload, is_default: false }).select('id').single()
  if (result.error) throw result.error
  if (desiredDefault) await setDefaultAddress(result.data.id)
  return result.data.id
}

export async function removeAddress(userId, addressId) {
  const { error } = await client().from('customer_addresses').delete().eq('id', addressId).eq('user_id', userId)
  if (error) throw error
}

export async function setDefaultAddress(addressId) {
  const { error } = await client().rpc('set_customer_address_default', { _address_id: addressId })
  if (error) throw error
}
