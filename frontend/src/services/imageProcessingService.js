import { DEFAULT_BACKGROUND_PRESETS, DEFAULT_LOGO_POSITIONS, resolveFrontendShopConfig } from '../utils/imageAnalysis'

const apiBaseUrl = (import.meta.env.VITE_IMAGE_API_URL || '').trim().replace(/\/+$/, '')

function buildApiUrl(path) {
  return apiBaseUrl ? `${apiBaseUrl}${path}` : path
}

async function parseErrorResponse(response, fallback) {
  try {
    const payload = await response.json()
    if (payload?.error) return payload.error
  } catch {
    // Ignore non-JSON error responses (e.g. proxy offline text)
  }
  return fallback
}

/**
 * Fetch shop-specific background styles, watermark settings, and upload constraints.
 */
export async function fetchShopImagePresets({ shopId = 'tclothes', shopConfig = {}, signal } = {}) {
  const resolved = resolveFrontendShopConfig(shopId, shopConfig)
  const params = new URLSearchParams()
  if (resolved.shopName) params.set('shopName', resolved.shopName)
  if (resolved.logoText) params.set('logoText', resolved.logoText)
  if (resolved.accentColor) params.set('accentColor', resolved.accentColor)

  try {
    const response = await fetch(
      buildApiUrl(`/api/shops/${encodeURIComponent(resolved.shopId)}/image-presets?${params.toString()}`),
      { signal },
    )
    if (!response.ok) throw new Error('preset_fetch_failed')
    const data = await response.json()
    if (!data?.ok) throw new Error('preset_invalid')
    return {
      shop: data.shop || resolved,
      backgroundPresets: Array.isArray(data.backgroundPresets) && data.backgroundPresets.length > 0
        ? data.backgroundPresets
        : DEFAULT_BACKGROUND_PRESETS,
      logoPositions: Array.isArray(data.logoPositions) && data.logoPositions.length > 0
        ? data.logoPositions
        : DEFAULT_LOGO_POSITIONS,
    }
  } catch {
    return {
      shop: resolved,
      backgroundPresets: DEFAULT_BACKGROUND_PRESETS,
      logoPositions: DEFAULT_LOGO_POSITIONS,
    }
  }
}

/**
 * Send product image & enhancement options to dedicated backend processing API.
 */
export async function processProductImageApi({
  file,
  shopId = 'tclothes',
  shopConfig = {},
  options = {},
  accessToken = '',
  signal,
}) {
  if (!file) {
    throw new Error('Chưa có tệp ảnh để gửi xử lý.')
  }

  const form = new FormData()
  form.append('image', file)
  form.append('shopId', shopId || 'tclothes')
  if (shopConfig?.shopName) form.append('shopName', shopConfig.shopName)
  if (shopConfig?.logoText) form.append('logoText', shopConfig.logoText)
  if (shopConfig?.accentColor) form.append('accentColor', shopConfig.accentColor)

  form.append('sharpen', String(Boolean(options.sharpen)))
  form.append('removeBackground', String(Boolean(options.removeBackground)))
  form.append('replaceBackground', String(Boolean(options.replaceBackground)))
  form.append('backgroundStyle', String(options.backgroundStyle || 'white'))
  form.append('addLogo', String(Boolean(options.addLogo)))
  form.append('logoPosition', String(options.logoPosition || 'bottom-right'))

  const headers = {
    'X-Shop-Id': shopId || 'tclothes',
  }
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }

  let response
  try {
    response = await fetch(buildApiUrl('/api/images/process'), {
      method: 'POST',
      headers,
      body: form,
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new Error(
      'Không kết nối được API xử lý ảnh backend. Hãy kiểm tra server xử lý ảnh hoặc chọn "Dùng ảnh gốc".',
    )
  }

  if (!response.ok) {
    const message = await parseErrorResponse(
      response,
      response.status === 404 || response.status >= 502
        ? 'API xử lý ảnh backend chưa sẵn sàng. Hãy khởi động backend hoặc chọn "Dùng ảnh gốc".'
        : 'Không thể xử lý ảnh. Vui lòng thử lại hoặc dùng ảnh gốc.',
    )
    throw new Error(message)
  }

  const data = await response.json()
  if (!data?.ok || !data?.imageDataUrl) {
    throw new Error(data?.error || 'Phản hồi từ API xử lý ảnh không hợp lệ.')
  }
  return data
}
