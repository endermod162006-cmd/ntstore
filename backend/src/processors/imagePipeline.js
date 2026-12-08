import sharp from 'sharp'
import { BACKGROUND_PRESETS, LOGO_POSITIONS, resolveShopConfig } from '../config/shops.js'
import { analyzeImageBlur } from './blurDetector.js'
import { removeBackground } from './backgroundRemoval.js'
import { applyNewBackground } from './backgroundComposer.js'
import { applySharpenFilter } from './sharpenProcessor.js'
import { buildWatermarkOverlay } from './watermarkComposer.js'

/**
 * Multi-shop product image processing pipeline:
 * validate -> analyze blur -> optional BG removal -> optional new backdrop -> optional sharpen -> optional corner watermark.
 */
export async function processProductImage({
  buffer,
  mimeType = 'image/png',
  shopId = 'tclothes',
  shopOverrides = {},
  options = {},
}) {
  const startedAt = Date.now()
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Không có dữ liệu ảnh hợp lệ để xử lý.')
  }

  const shopConfig = resolveShopConfig(shopId, shopOverrides)
  const metadata = await sharp(buffer).metadata()
  if (!metadata.width || !metadata.height) {
    throw new Error('Không thể đọc kích thước ảnh đầu vào.')
  }

  const maxDim = shopConfig.maxOutputDimension || 1600
  const normalizedPngBuffer = await sharp(buffer)
    .rotate()
    .resize({ width: maxDim, height: maxDim, fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer()

  const normalizedMeta = await sharp(normalizedPngBuffer).metadata()
  const width = normalizedMeta.width || metadata.width
  const height = normalizedMeta.height || metadata.height

  const blurAnalysis = await analyzeImageBlur(normalizedPngBuffer, {
    originalWidth: metadata.width,
    originalHeight: metadata.height,
    shopConfig,
  })

  const warnings = []
  if (blurAnalysis.isBlurry && blurAnalysis.warning) {
    warnings.push(blurAnalysis.warning)
  }

  const doSharpen = Boolean(options.sharpen)
  const doReplaceBg = Boolean(options.replaceBackground)
  const doRemoveBg = Boolean(options.removeBackground) || doReplaceBg
  const doAddLogo = Boolean(options.addLogo)

  const requestedPreset = String(options.backgroundStyle || shopConfig.defaultBackgroundPreset || 'white')
  const backgroundPreset =
    shopConfig.allowedBackgroundPresets.includes(requestedPreset) && BACKGROUND_PRESETS[requestedPreset]
      ? requestedPreset
      : shopConfig.defaultBackgroundPreset

  const requestedPosition = String(options.logoPosition || shopConfig.defaultLogoPosition || 'bottom-right')
  const logoPosition = LOGO_POSITIONS[requestedPosition] ? requestedPosition : 'bottom-right'

  const appliedSteps = []
  let workingBuffer = normalizedPngBuffer
  let hasAlphaOutput = metadata.hasAlpha || false

  // Step 1: Sharpen before or after BG removal — doing mild sharpen before matte edges keeps textures crisp
  if (doSharpen) {
    workingBuffer = await applySharpenFilter(sharp(workingBuffer)).png().toBuffer()
    appliedSteps.push('sharpen')
  }

  // Step 2: Background removal and optional studio backdrop replacement
  if (doRemoveBg) {
    const removalResult = await removeBackground({
      sharpFactory: sharp,
      sourceBuffer: workingBuffer,
      mimeType,
      shopConfig,
    })
    if (Array.isArray(removalResult.warnings) && removalResult.warnings.length > 0) {
      warnings.push(...removalResult.warnings)
    }

    if (doReplaceBg) {
      const compositedPipeline = await applyNewBackground({
        foregroundRawBuffer: removalResult.buffer,
        width: removalResult.width,
        height: removalResult.height,
        presetId: backgroundPreset,
        bounds: removalResult.bounds,
      })
      workingBuffer = await compositedPipeline.png().toBuffer()
      hasAlphaOutput = false
      appliedSteps.push('remove-background', `background:${backgroundPreset}`)
    } else {
      workingBuffer = await sharp(removalResult.buffer, {
        raw: { width: removalResult.width, height: removalResult.height, channels: 4 },
      })
        .png()
        .toBuffer()
      hasAlphaOutput = true
      appliedSteps.push('remove-background')
    }
  }

  // Step 3: Shop corner watermark
  if (doAddLogo) {
    const overlay = buildWatermarkOverlay({
      width,
      height,
      shopConfig,
      position: logoPosition,
    })
    workingBuffer = await sharp(workingBuffer)
      .composite([{ input: overlay.input, top: overlay.top, left: overlay.left }])
      .png()
      .toBuffer()
    appliedSteps.push(`logo:${logoPosition}`)
  }

  // Encode output: keep PNG for transparent cutouts so alpha is preserved, JPEG for opaque photos if desired (or PNG lossless for crisp badges/studio edges)
  const usePng = hasAlphaOutput || doRemoveBg || doAddLogo || metadata.format === 'png'
  const finalBuffer = usePng
    ? await sharp(workingBuffer).png({ compressionLevel: 8 }).toBuffer()
    : await sharp(workingBuffer).jpeg({ quality: 90, mozjpeg: true }).toBuffer()
  const outputMimeType = usePng ? 'image/png' : 'image/jpeg'

  const uniqueWarnings = [...new Set(warnings)]
  const dataUrl = `data:${outputMimeType};base64,${finalBuffer.toString('base64')}`

  return {
    buffer: finalBuffer,
    mimeType: outputMimeType,
    dataUrl,
    width,
    height,
    originalWidth: metadata.width,
    originalHeight: metadata.height,
    appliedSteps,
    warnings: uniqueWarnings,
    blurAnalysis,
    backgroundPreset: doReplaceBg ? backgroundPreset : null,
    logoPosition: doAddLogo ? logoPosition : null,
    shop: {
      shopId: shopConfig.shopId,
      shopName: shopConfig.shopName,
      logoText: shopConfig.logoText,
    },
    processingMs: Date.now() - startedAt,
  }
}
