/**
 * Shared client-side image metadata, multi-shop studio defaults, and fast blur pre-check.
 */

export const SUPPORTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
export const MAX_PRODUCT_IMAGE_BYTES = 12 * 1024 * 1024

export const DEFAULT_BACKGROUND_PRESETS = Object.freeze([
  { id: 'white', label: 'Trắng', description: 'Nền trắng sáng chuẩn TMĐT', swatch: '#FFFFFF' },
  { id: 'light-gray', label: 'Xám nhạt', description: 'Tông xám trung tính nổi bật chất vải', swatch: '#EEF1F4' },
  { id: 'beige', label: 'Be', description: 'Tông be ấm nhẹ kiểu lookbook', swatch: '#F4EDE2' },
  {
    id: 'minimal-studio',
    label: 'Studio tối giản',
    description: 'Nền studio có ánh sáng và bóng chân nhẹ',
    swatch: 'linear-gradient(180deg, #F9FBFA 0%, #E6ECE9 100%)',
  },
])

export const DEFAULT_LOGO_POSITIONS = Object.freeze([
  { id: 'top-left', label: 'Trên trái' },
  { id: 'top-right', label: 'Trên phải' },
  { id: 'bottom-left', label: 'Dưới trái' },
  { id: 'bottom-right', label: 'Dưới phải' },
])

export const DEFAULT_PROCESSING_OPTIONS = Object.freeze({
  sharpen: true,
  removeBackground: true,
  replaceBackground: true,
  backgroundStyle: 'white',
  addLogo: true,
  logoPosition: 'bottom-right',
})

export const DEFAULT_SHOP_CONFIGS = Object.freeze({
  tclothes: {
    shopId: 'tclothes',
    shopName: 'T-clothes',
    logoText: 'Tclothes',
    accentColor: '#0F9D7A',
    defaultBackgroundPreset: 'white',
    defaultLogoPosition: 'bottom-right',
  },
  'luma-fashion': {
    shopId: 'luma-fashion',
    shopName: 'Luma Fashion',
    logoText: 'LumaFashion',
    accentColor: '#1D4ED8',
    defaultBackgroundPreset: 'minimal-studio',
    defaultLogoPosition: 'top-right',
  },
})

export function resolveFrontendShopConfig(shopId = 'tclothes', overrides = {}) {
  const rawKey = String(shopId || 'tclothes').trim().toLowerCase()
  const key = rawKey === 't-clothes' || rawKey === 'default' ? 'tclothes' : rawKey
  const base = DEFAULT_SHOP_CONFIGS[key] || DEFAULT_SHOP_CONFIGS.tclothes
  return {
    ...base,
    shopId: key || base.shopId,
    ...(overrides?.shopName ? { shopName: String(overrides.shopName).trim() } : {}),
    ...(overrides?.logoText ? { logoText: String(overrides.logoText).trim() } : {}),
    ...(overrides?.accentColor ? { accentColor: String(overrides.accentColor).trim() } : {}),
  }
}

export function validateProductImageFile(file, maxBytes = MAX_PRODUCT_IMAGE_BYTES) {
  if (!file) return 'Vui lòng chọn tệp ảnh sản phẩm.'
  const mime = String(file.type || '').toLowerCase()
  if (mime && !SUPPORTED_IMAGE_TYPES.has(mime)) {
    return 'Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WebP.'
  }
  if (!mime && !/\.(jpe?g|png|webp)$/i.test(file.name || '')) {
    return 'Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WebP.'
  }
  if (file.size === 0) {
    return 'Tệp ảnh trống, không thể đọc nội dung.'
  }
  if (file.size > maxBytes) {
    return `Ảnh vượt quá dung lượng tối đa ${(maxBytes / (1024 * 1024)).toFixed(0)} MB.`
  }
  return ''
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

/**
 * Pure grayscale Laplacian focus analyzer usable in both Node unit tests and Canvas ImageData.
 */
export function computeRegionalLaplacianBlurScore(lumaBytes, width, height, { threshold = 45, originalWidth, originalHeight } = {}) {
  const realW = originalWidth || width
  const realH = originalHeight || height
  const lowResolution = Math.min(realW, realH) < 360

  if (width < 8 || height < 8) {
    return { isBlurry: true, score: 0, threshold, lowResolution: true }
  }

  const gridCols = 4
  const gridRows = 4
  const tileCounts = new Float64Array(gridCols * gridRows)
  const tileSum = new Float64Array(gridCols * gridRows)
  const tileSumSq = new Float64Array(gridCols * gridRows)

  for (let y = 1; y < height - 1; y += 1) {
    const rowOffset = y * width
    const tileRow = Math.min(gridRows - 1, Math.floor((y * gridRows) / height))
    for (let x = 1; x < width - 1; x += 1) {
      const idx = rowOffset + x
      const lap =
        lumaBytes[idx - width] +
        lumaBytes[idx + width] +
        lumaBytes[idx - 1] +
        lumaBytes[idx + 1] -
        4 * lumaBytes[idx]
      const tileIdx = tileRow * gridCols + Math.min(gridCols - 1, Math.floor((x * gridCols) / width))
      tileCounts[tileIdx] += 1
      tileSum[tileIdx] += lap
      tileSumSq[tileIdx] += lap * lap
    }
  }

  const variances = []
  for (let i = 0; i < tileCounts.length; i += 1) {
    const n = tileCounts[i]
    if (n <= 0) continue
    const mean = tileSum[i] / n
    variances.push(Math.max(0, tileSumSq[i] / n - mean * mean))
  }
  variances.sort((a, b) => b - a)
  const topTiles = variances.slice(0, Math.max(1, Math.ceil(variances.length * 0.35)))
  const focusVariance = topTiles.reduce((sum, val) => sum + val, 0) / topTiles.length

  return {
    isBlurry: focusVariance < threshold || lowResolution,
    score: Math.round(focusVariance * 10) / 10,
    threshold,
    lowResolution,
  }
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh từ thiết bị.'))
    reader.readAsDataURL(file)
  })
}

export async function inspectBrowserImageFile(file) {
  const dataUrl = await readFileAsDataUrl(file)
  const img = new Image()
  await new Promise((resolve, reject) => {
    img.onload = resolve
    img.onerror = () => reject(new Error('Không thể giải mã ảnh đã chọn.'))
    img.src = dataUrl
  })

  const originalWidth = img.naturalWidth || 0
  const originalHeight = img.naturalHeight || 0
  const scale = Math.min(1, 320 / Math.max(1, originalWidth, originalHeight))
  const sampleW = Math.max(8, Math.round(originalWidth * scale))
  const sampleH = Math.max(8, Math.round(originalHeight * scale))

  let blurAnalysis = { isBlurry: Math.min(originalWidth, originalHeight) < 360, score: 0, threshold: 45, lowResolution: Math.min(originalWidth, originalHeight) < 360 }
  try {
    const canvas = document.createElement('canvas')
    canvas.width = sampleW
    canvas.height = sampleH
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (ctx) {
      ctx.drawImage(img, 0, 0, sampleW, sampleH)
      const rgba = ctx.getImageData(0, 0, sampleW, sampleH).data
      const luma = new Uint8Array(sampleW * sampleH)
      for (let i = 0; i < luma.length; i += 1) {
        const p = i * 4
        luma[i] = Math.round(rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114)
      }
      blurAnalysis = computeRegionalLaplacianBlurScore(luma, sampleW, sampleH, {
        originalWidth,
        originalHeight,
      })
    }
  } catch {
    // Fallback gracefully if canvas extraction is blocked
  }

  return {
    dataUrl,
    width: originalWidth,
    height: originalHeight,
    sizeBytes: file.size,
    blurAnalysis,
    warning: blurAnalysis.isBlurry
      ? 'Ảnh đầu vào hơi mờ hoặc độ phân giải thấp — kết quả xóa nền và làm nét có thể không chính xác hoàn toàn.'
      : null,
  }
}

export function dataUrlToFile(dataUrl, baseFileName = 'product-studio', fallbackMime = 'image/png') {
  const match = String(dataUrl).match(/^data:([^;]+);base64,(.+)$/)
  if (!match) {
    throw new Error('Dữ liệu ảnh đã xử lý không hợp lệ.')
  }
  const mimeType = match[1] || fallbackMime
  const binary = atob(match[2])
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  const cleanStem = String(baseFileName || 'product-studio')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'product-studio'
  const ext = mimeType.includes('jpeg') ? 'jpg' : mimeType.includes('webp') ? 'webp' : 'png'
  return new File([bytes], `${cleanStem}-studio.${ext}`, { type: mimeType })
}
