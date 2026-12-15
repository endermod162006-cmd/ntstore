import { categories as defaultCategories } from '../data/products'
import { buildCategoryTreeFromRows, FIXED_CATEGORY_TREE } from '../data/categories'
import { isSupabaseConfigured, supabase } from './supabaseClient'

const imageBucket = import.meta.env.VITE_SUPABASE_PRODUCT_BUCKET?.trim() || 'product-images'

function imageUrl(path) {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  return supabase.storage.from(imageBucket).getPublicUrl(path).data.publicUrl
}

function resolveDbCategoryHierarchy(category, categoryById) {
  let current = category
  let root = null
  let group = null
  let productType = null
  let steps = 0

  while (current && steps < 4) {
    if (current.level === 3) productType = current
    else if (current.level === 2) group = current
    else if (current.level === 1 || !current.parent_id) root = current
    current = current.parent_id ? categoryById.get(current.parent_id) : null
    steps += 1
  }

  return { root, group, productType }
}

export function emptyProductsByCategory() {
  return Object.fromEntries(defaultCategories.map((category) => [category.id, []]))
}

export async function loadFavoriteIds(userId) {
  if (!supabase || !userId) return new Set()
  const { data, error } = await supabase
    .from('favorites')
    .select('product_id')
    .eq('user_id', userId)
  if (error) throw error
  return new Set((data || []).map((row) => row.product_id))
}

export async function loadFavoriteProducts(userId) {
  const ids = await loadFavoriteIds(userId)
  if (!ids.size) return []
  const { productsByCategory } = await loadStorefrontCatalog()
  return Object.values(productsByCategory).flat().filter((product) => ids.has(product.id))
}

export async function setFavorite(userId, productId, selected) {
  if (!supabase || !userId) throw new Error('Đăng nhập để lưu sản phẩm yêu thích.')
  const result = selected
    ? await supabase.from('favorites').insert({ user_id: userId, product_id: productId })
    : await supabase.from('favorites').delete().eq('user_id', userId).eq('product_id', productId)
  if (result.error) throw result.error
}

export async function loadPublicStoreInfo() {
  if (!isSupabaseConfigured || !supabase) {
    return {
      configured: false,
      store: null,
      settings: { contact_email: '', contact_phone: '', address_line: '', announcement: '' },
      branches: [],
      banners: [],
    }
  }

  const { data: store, error: storeError } = await supabase
    .from('stores')
    .select('id, name, slug')
    .eq('is_active', true)
    .order('slug', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (storeError) throw storeError
  if (!store) {
    return {
      configured: true,
      store: null,
      settings: { contact_email: '', contact_phone: '', address_line: '', announcement: '' },
      branches: [],
      banners: [],
    }
  }

  const [settingsResult, branchesResult, bannersResult] = await Promise.all([
    supabase
      .from('store_settings')
      .select('contact_email, contact_phone, address_line, announcement, updated_at')
      .eq('store_id', store.id)
      .maybeSingle(),
    supabase
      .from('branches')
      .select('id, code, name, address, phone, is_active, is_default_online, sort_order')
      .eq('store_id', store.id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('banners')
      .select('id, title, image_url, image_alt, target_url, sort_order')
      .eq('store_id', store.id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
  ])

  if (settingsResult.error) throw settingsResult.error
  if (branchesResult.error) throw branchesResult.error
  if (bannersResult.error) throw bannersResult.error

  return {
    configured: true,
    store,
    settings: settingsResult.data || {
      contact_email: '',
      contact_phone: '',
      address_line: '',
      announcement: '',
    },
    branches: branchesResult.data || [],
    banners: bannersResult.data || [],
  }
}

export async function loadStorefrontCatalog() {
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase chưa được cấu hình.')

  const { data: store, error: storeError } = await supabase
    .from('stores')
    .select('id, name, slug')
    .eq('is_active', true)
    .order('slug', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (storeError) throw storeError
  if (!store) return { store: null, productsByCategory: emptyProductsByCategory(), categories: FIXED_CATEGORY_TREE, banners: [] }

  const { data: bannerRows, error: bannerError } = await supabase.from('banners')
    .select('id, title, image_url, image_alt, target_url, sort_order')
    .eq('store_id', store.id).eq('is_active', true).order('sort_order')
  if (bannerError) throw bannerError
  const banners = bannerRows || []

  const { data: categoryRows, error: categoryError } = await supabase
    .from('categories')
    .select('id, parent_id, name, slug, description, level, sort_order, is_active, is_fixed')
    .eq('store_id', store.id)
    .eq('is_active', true)
    .order('level', { ascending: true })
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })
  if (categoryError) throw categoryError

  const categoryTree = buildCategoryTreeFromRows(categoryRows || [])
  const categoryById = new Map((categoryRows || []).map((category) => [category.id, category]))
  const { data: productRows, error: productError } = await supabase
    .from('products')
    .select('id, category_id, product_code, name, slug, description, price, compare_at_price, created_at')
    .eq('store_id', store.id)
    .eq('status', 'PUBLISHED')
    .order('created_at', { ascending: false })
  if (productError) throw productError

  const ids = (productRows || []).map((product) => product.id)
  if (!ids.length) return { store, productsByCategory: emptyProductsByCategory(), categories: categoryTree, banners }

  const [variantResult, imageResult] = await Promise.all([
    supabase.from('product_variants')
      .select('id, product_id, sku, attributes, price_override, is_active')
      .in('product_id', ids)
      .eq('is_active', true),
    supabase.from('product_images')
      .select('product_id, storage_path, alt_text, sort_order')
      .in('product_id', ids)
      .order('sort_order', { ascending: true }),
  ])
  if (variantResult.error) throw variantResult.error
  if (imageResult.error) throw imageResult.error

  const variantsByProduct = new Map()
  for (const variant of variantResult.data || []) {
    const group = variantsByProduct.get(variant.product_id) || []
    group.push(variant)
    variantsByProduct.set(variant.product_id, group)
  }
  const imagesByProduct = new Map()
  for (const image of imageResult.data || []) {
    const group = imagesByProduct.get(image.product_id) || []
    group.push(image)
    imagesByProduct.set(image.product_id, group)
  }

  const productsByCategory = emptyProductsByCategory()
  for (const row of productRows || []) {
    const dbCategory = categoryById.get(row.category_id)
    if (!dbCategory) continue
    const { root, group, productType } = resolveDbCategoryHierarchy(dbCategory, categoryById)
    if (!root || !productsByCategory[root.slug]) continue
    const variants = variantsByProduct.get(row.id) || []
    const firstVariant = variants[0] || null
    const images = imagesByProduct.get(row.id) || []
    const category = defaultCategories.find((entry) => entry.id === root.slug)
    const categoryLabel = productType && group
      ? `${group.name} · ${productType.name}`
      : group?.name || category?.title || root.name

    productsByCategory[root.slug].push({
      id: row.id,
      storeId: store.id,
      category: root.slug,
      categoryLabel,
      groupSlug: group?.slug || null,
      groupName: group?.name || null,
      productTypeSlug: productType?.slug || null,
      productTypeName: productType?.name || null,
      productCode: row.product_code || '',
      name: row.name,
      description: row.description,
      price: Number(firstVariant?.price_override ?? row.price),
      originalPrice: row.compare_at_price == null ? null : Number(row.compare_at_price),
      soldCount: 0,
      image: imageUrl(images[0]?.storage_path),
      imageAlt: images[0]?.alt_text || row.name,
      variantId: firstVariant?.id || null,
      sku: firstVariant?.sku || null,
      variants: variants.map((variant) => ({
        id: variant.id,
        sku: variant.sku,
        attributes: variant.attributes || {},
        price: Number(variant.price_override ?? row.price),
      })),
      isDemo: false,
    })
  }
  return { store, productsByCategory, categories: categoryTree, banners }
}
