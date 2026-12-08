import sharp from 'sharp'

const BLUR_WARNING_MESSAGE =
  'Ảnh đầu vào hơi mờ hoặc độ phân giải thấp — kết quả xóa nền và làm nét có thể không chính xác hoàn toàn.'

/**
 * Estimate image blurriness using regional Variance of Laplacian on grayscale luminance.
 * Dividing into a 4x4 grid avoids penalizing studio product photos with large flat backgrounds.
 */
export async function analyzeImageBlur(inputBuffer, { originalWidth, originalHeight, shopConfig }) {
  const { data, info } = await sharp(inputBuffer)
    .rotate()
    .resize({ width: 384, height: 384, fit: 'inside', withoutEnlargement: true })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const width = info.width
  const height = info.height
  const threshold = Number(shopConfig?.blurThreshold) || 45
  const minSharpSidePx = Number(shopConfig?.minSharpSidePx) || 360
  const lowResolution = Math.min(originalWidth || width, originalHeight || height) < minSharpSidePx

  if (width < 8 || height < 8) {
    return {
      isBlurry: true,
      score: 0,
      threshold,
      lowResolution: true,
      width: originalWidth || width,
      height: originalHeight || height,
      warning: BLUR_WARNING_MESSAGE,
    }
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
      const laplacian =
        data[idx - width] +
        data[idx + width] +
        data[idx - 1] +
        data[idx + 1] -
        4 * data[idx]

      const tileCol = Math.min(gridCols - 1, Math.floor((x * gridCols) / width))
      const tileIdx = tileRow * gridCols + tileCol
      tileCounts[tileIdx] += 1
      tileSum[tileIdx] += laplacian
      tileSumSq[tileIdx] += laplacian * laplacian
    }
  }

  const tileVariances = []
  for (let i = 0; i < tileCounts.length; i += 1) {
    const n = tileCounts[i]
    if (n <= 0) continue
    const mean = tileSum[i] / n
    const variance = Math.max(0, tileSumSq[i] / n - mean * mean)
    tileVariances.push(variance)
  }

  tileVariances.sort((a, b) => b - a)
  const topTiles = tileVariances.slice(0, Math.max(1, Math.ceil(tileVariances.length * 0.35)))
  const focusVariance = topTiles.reduce((sum, value) => sum + value, 0) / topTiles.length
  const roundedScore = Math.round(focusVariance * 10) / 10

  const isBlurry = focusVariance < threshold || lowResolution

  return {
    isBlurry,
    score: roundedScore,
    threshold,
    lowResolution,
    width: originalWidth || width,
    height: originalHeight || height,
    warning: isBlurry ? BLUR_WARNING_MESSAGE : null,
  }
}
