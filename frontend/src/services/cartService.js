import { supabase } from './supabaseClient'

const guestCartKey = (storeId) => `tclothes:cart:${storeId}`

function readGuestCart(storeId) {
  try {
    const raw = window.localStorage.getItem(guestCartKey(storeId))
    const items = raw ? JSON.parse(raw) : []
    return Array.isArray(items) ? items : []
  } catch {
    return []
  }
}

function writeGuestCart(storeId, items) {
  try { window.localStorage.setItem(guestCartKey(storeId), JSON.stringify(items)) } catch { /* Private browsing may disable storage. */ }
}

function imageUrl(path) {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  const bucket = import.meta.env.VITE_SUPABASE_PRODUCT_BUCKET?.trim() || 'product-images'
  return supabase?.storage.from(bucket).getPublicUrl(path).data.publicUrl || ''
}

export async function loadCart(storeId, userId) {
  if (!storeId) return { cartId: null, items: [] }
  if (!userId || !supabase) return { cartId: null, items: readGuestCart(storeId) }

  const { data: cart, error: cartError } = await supabase.from('carts')
    .select('id')
    .eq('user_id', userId)
    .eq('store_id', storeId)
    .eq('status', 'ACTIVE')
    .maybeSingle()
  if (cartError) throw cartError
  if (!cart) return { cartId: null, items: [] }

  const { data, error } = await supabase.from('cart_items').select(`
    id, variant_id, quantity,
    product_variants (id, sku, attributes, price_override,
      products (id, name, price, product_images (storage_path, alt_text, sort_order)))
  `).eq('cart_id', cart.id)
  if (error) throw error
  const items = (data || []).map((item) => {
    const variant = item.product_variants
    const product = variant?.products
    const images = [...(product?.product_images || [])].sort((a, b) => a.sort_order - b.sort_order)
    return {
      id: item.id,
      variantId: item.variant_id,
      productId: product?.id,
      name: product?.name || 'Sản phẩm không còn bán',
      sku: variant?.sku || '',
      price: Number(variant?.price_override ?? product?.price ?? 0),
      image: imageUrl(images[0]?.storage_path),
      imageAlt: images[0]?.alt_text || product?.name || '',
      quantity: item.quantity,
    }
  })
  return { cartId: cart.id, items }
}

export async function findActiveCartForCustomer(userId) {
  if (!supabase || !userId) return null
  const { data, error } = await supabase.from('carts')
    .select('id, store_id')
    .eq('user_id', userId)
    .eq('status', 'ACTIVE')
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data || null
}

export async function mergeGuestCartIntoCustomer(storeId, userId) {
  if (!supabase || !storeId || !userId || storeId === 'preview') return loadCart(storeId, userId)
  const pending = readGuestCart(storeId)
  if (!pending.length) return loadCart(storeId, userId)
  const remaining = [...pending]
  for (const item of pending) {
    if (!/^[0-9a-f-]{36}$/i.test(item.variantId)) {
      remaining.shift()
      writeGuestCart(storeId, remaining)
      continue
    }
    const { error } = await supabase.rpc('add_cart_item', {
      _store_id: storeId,
      _variant_id: item.variantId,
      _quantity: item.quantity,
    })
    if (error) throw error
    remaining.shift()
    writeGuestCart(storeId, remaining)
  }
  return loadCart(storeId, userId)
}

export async function addCartItem({ storeId, userId, product, variantId, quantity = 1 }) {
  const selectedVariant = product.variants?.find((variant) => variant.id === variantId)
  const selectedId = variantId || product.variantId || product.id
  if (userId && supabase) {
    if (!product.storeId || !selectedVariant) throw new Error('Sản phẩm chưa có SKU đang bán.')
    const { error } = await supabase.rpc('add_cart_item', {
      _store_id: product.storeId,
      _variant_id: selectedVariant.id,
      _quantity: quantity,
    })
    if (error) throw error
    return loadCart(product.storeId, userId)
  }
  const scopedStoreId = product.storeId || storeId
  const current = readGuestCart(scopedStoreId)
  const index = current.findIndex((item) => item.variantId === selectedId)
  const line = {
    id: `guest-${selectedId}`,
    variantId: selectedId,
    productId: product.id,
    name: product.name,
    sku: selectedVariant?.sku || product.sku || '',
    price: selectedVariant?.price ?? product.price,
    image: product.image || '',
    imageAlt: product.imageAlt || product.name,
    quantity: 1,
  }
  if (index >= 0) current[index] = { ...current[index], quantity: Math.min(99, current[index].quantity + quantity) }
  else current.push({ ...line, quantity })
  writeGuestCart(scopedStoreId, current)
  return { cartId: null, items: current }
}

export async function changeCartItem({ storeId, userId, item, quantity }) {
  if (!userId || !supabase || String(item.id).startsWith('guest-')) {
    const current = readGuestCart(storeId)
    const next = quantity <= 0
      ? current.filter((row) => row.id !== item.id)
      : current.map((row) => row.id === item.id ? { ...row, quantity: Math.min(99, quantity) } : row)
    writeGuestCart(storeId, next)
    return { cartId: null, items: next }
  }
  const result = quantity <= 0
    ? await supabase.from('cart_items').delete().eq('id', item.id)
    : await supabase.from('cart_items').update({ quantity: Math.min(99, quantity) }).eq('id', item.id)
  if (result.error) throw result.error
  return loadCart(storeId, userId)
}

export async function checkoutCart(cartId, addressId, customerNote, promotionCode = '', branchId = null) {
  if (!supabase || !cartId) throw new Error('Không tìm thấy giỏ hàng đang hoạt động.')
  const { data, error } = await supabase.rpc('checkout_cart', {
    _cart_id: cartId,
    _address_id: addressId,
    _customer_note: customerNote,
    _promotion_code: promotionCode.trim() || null,
    _branch_id: branchId || null,
  })
  if (error) throw error
  return data
}
