import { categories as defaultCategories } from '../data/products'
import { isSupabaseConfigured, supabase } from './supabaseClient'

const imageBucket = import.meta.env.VITE_SUPABASE_PRODUCT_BUCKET?.trim() || 'product-images'

function imageUrl(path) {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  return supabase.storage.from(imageBucket).getPublicUrl(path).data.publicUrl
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
  if (!store) return { store: null, productsByCategory: emptyProductsByCategory() }

  const { data: bannerRows, error: bannerError } = await supabase.from('banners')
    .select('id, title, image_url, image_alt, target_url, sort_order')
    .eq('store_id', store.id).eq('is_active', true).order('sort_order')
  if (bannerError) throw bannerError
  const banners = bannerRows || []

  const { data: categoryRows, error: categoryError } = await supabase
    .from('categories')
    .select('id, name, slug, is_active')
    .eq('store_id', store.id)
    .eq('is_active', true)
  if (categoryError) throw categoryError

  const categoryById = new Map((categoryRows || []).map((category) => [category.id, category]))
  const { data: productRows, error: productError } = await supabase
    .from('products')
    .select('id, category_id, product_code, name, slug, description, price, compare_at_price, created_at')
    .eq('store_id', store.id)
    .eq('status', 'PUBLISHED')
    .order('created_at', { ascending: false })
  if (productError) throw productError

  const ids = (productRows || []).map((product) => product.id)
  if (!ids.length) return { store, productsByCategory: emptyProductsByCategory(), banners }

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
    if (!dbCategory || !productsByCategory[dbCategory.slug]) continue
    const variants = variantsByProduct.get(row.id) || []
    const firstVariant = variants[0] || null
    const images = imagesByProduct.get(row.id) || []
    const category = defaultCategories.find((entry) => entry.id === dbCategory.slug)
    productsByCategory[dbCategory.slug].push({
      id: row.id,
      storeId: store.id,
      category: dbCategory.slug,
      categoryLabel: category?.title || dbCategory.name,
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
  return { store, productsByCategory, banners }
}
