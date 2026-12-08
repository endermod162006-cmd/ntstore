/**
 * Pluggable product background removal module.
 * Supports built-in edge-aware RGBA segmentation and optional external AI segmentation providers.
 */

function colorDistance(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2
  const dg = g1 - g2
  const db = b1 - b2
  return Math.sqrt(dr * dr * 0.9 + dg * dg * 1.1 + db * db * 0.9)
}

function sampleBorderPalette(data, width, height) {
  const strip = Math.max(3, Math.min(10, Math.floor(Math.min(width, height) * 0.03)))
  const samples = []
  let transparentCount = 0
  let totalChecked = 0

  const step = Math.max(1, Math.floor(Math.min(width, height) / 120))
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const onEdge = x < strip || x >= width - strip || y < strip || y >= height - strip
      if (!onEdge) continue
      const idx = (y * width + x) * 4
      totalChecked += 1
      if (data[idx + 3] < 210) {
        transparentCount += 1
        continue
      }
      samples.push([data[idx], data[idx + 1], data[idx + 2]])
    }
  }

  const alreadyTransparent = totalChecked > 0 && transparentCount / totalChecked > 0.12
  if (alreadyTransparent || samples.length === 0) {
    return { alreadyTransparent: true, clusters: [], tolerance: 42 }
  }

  // Quantize into dominant border color clusters (up to 4) to accommodate wall/floor gradients
  const clusters = []
  for (const [r, g, b] of samples) {
    let matched = null
    for (const cluster of clusters) {
      if (colorDistance(r, g, b, cluster.r, cluster.g, cluster.b) < 26) {
        matched = cluster
        break
      }
    }
    if (matched) {
      const nextCount = matched.count + 1
      matched.r = (matched.r * matched.count + r) / nextCount
      matched.g = (matched.g * matched.count + g) / nextCount
      matched.b = (matched.b * matched.count + b) / nextCount
      matched.count = nextCount
    } else if (clusters.length < 8) {
      clusters.push({ r, g, b, count: 1 })
    }
  }

  clusters.sort((a, b) => b.count - a.count)
  const topClusters = clusters.slice(0, 4)

  // Estimate adaptive tolerance from border variance
  let varianceSum = 0
  for (const [r, g, b] of samples) {
    let minDist = Infinity
    for (const cluster of topClusters) {
      const d = colorDistance(r, g, b, cluster.r, cluster.g, cluster.b)
      if (d < minDist) minDist = d
    }
    varianceSum += minDist
  }
  const avgDeviation = varianceSum / samples.length
  const tolerance = Math.min(62, Math.max(28, 30 + avgDeviation * 1.4))

  return { alreadyTransparent: false, clusters: topClusters, tolerance }
}

function minDistanceToPalette(r, g, b, clusters) {
  let minDist = Infinity
  for (let i = 0; i < clusters.length; i += 1) {
    const cluster = clusters[i]
    const d = colorDistance(r, g, b, cluster.r, cluster.g, cluster.b)
    if (d < minDist) minDist = d
  }
  return minDist
}

/**
 * Local border-flood segmentation with soft edge feathering and color defringing.
 */
function runEdgeAwareFloodMatting(rawBuffer, width, height) {
  const output = Buffer.from(rawBuffer)
  const totalPixels = width * height
  const { alreadyTransparent, clusters, tolerance } = sampleBorderPalette(output, width, height)

  if (alreadyTransparent) {
    const bounds = computeForegroundBounds(output, width, height)
    return { buffer: output, width, height, bounds, warnings: [] }
  }

  const visited = new Uint8Array(totalPixels)
  const bgMask = new Uint8Array(totalPixels)
  const queue = new Int32Array(totalPixels)
  let head = 0
  let tail = 0

  const hardThreshold = tolerance
  const neighborStepMax = 28

  const trySeed = (pixelIdx) => {
    if (visited[pixelIdx]) return
    const offset = pixelIdx * 4
    const dist = minDistanceToPalette(output[offset], output[offset + 1], output[offset + 2], clusters)
    if (dist <= hardThreshold) {
      visited[pixelIdx] = 1
      bgMask[pixelIdx] = 1
      queue[tail] = pixelIdx
      tail += 1
    }
  }

  for (let x = 0; x < width; x += 1) {
    trySeed(x)
    trySeed((height - 1) * width + x)
  }
  for (let y = 0; y < height; y += 1) {
    trySeed(y * width)
    trySeed(y * width + (width - 1))
  }

  while (head < tail) {
    const current = queue[head]
    head += 1
    const cx = current % width
    const cy = Math.floor(current / width)
    const cOffset = current * 4
    const cr = output[cOffset]
    const cg = output[cOffset + 1]
    const cb = output[cOffset + 2]

    const neighbors = [
      cx > 0 ? current - 1 : -1,
      cx < width - 1 ? current + 1 : -1,
      cy > 0 ? current - width : -1,
      cy < height - 1 ? current + width : -1,
    ]

    for (let k = 0; k < 4; k += 1) {
      const next = neighbors[k]
      if (next < 0 || visited[next]) continue
      const nOffset = next * 4
      const nr = output[nOffset]
      const ng = output[nOffset + 1]
      const nb = output[nOffset + 2]

      const stepDiff = colorDistance(cr, cg, cb, nr, ng, nb)
      const paletteDist = minDistanceToPalette(nr, ng, nb, clusters)

      if (paletteDist <= hardThreshold || (stepDiff <= neighborStepMax && paletteDist <= hardThreshold * 1.28)) {
        visited[next] = 1
        bgMask[next] = 1
        queue[tail] = next
        tail += 1
      }
    }
  }

  // Apply transparency and 1px edge feather + subtle spill suppression
  const featherOuter = hardThreshold * 1.38
  for (let i = 0; i < totalPixels; i += 1) {
    const offset = i * 4
    if (bgMask[i] === 1) {
      output[offset + 3] = 0
      continue
    }

    const x = i % width
    const y = Math.floor(i / width)
    let adjacentBg = 0
    if (x > 0 && bgMask[i - 1] === 1) adjacentBg += 1
    if (x < width - 1 && bgMask[i + 1] === 1) adjacentBg += 1
    if (y > 0 && bgMask[i - width] === 1) adjacentBg += 1
    if (y < height - 1 && bgMask[i + width] === 1) adjacentBg += 1

    if (adjacentBg > 0) {
      const dist = minDistanceToPalette(output[offset], output[offset + 1], output[offset + 2], clusters)
      if (dist < featherOuter) {
        const ratio = Math.min(1, Math.max(0.18, (dist - hardThreshold * 0.85) / (featherOuter - hardThreshold * 0.85)))
        output[offset + 3] = Math.round(output[offset + 3] * ratio)
      }
    }
  }

  const bounds = computeForegroundBounds(output, width, height)
  const warnings = []
  if (bounds.foregroundRatio < 0.03) {
    warnings.push('Không phát hiện rõ tách biệt chủ thể và nền; kết quả xóa nền có thể bị hụt chi tiết.')
  } else if (bounds.foregroundRatio > 0.94) {
    warnings.push('Nền ảnh gốc khá phức tạp hoặc trùng màu trang phục; hãy dùng ảnh nền đơn giản để tách nền sắc nét hơn.')
  }

  return { buffer: output, width, height, bounds, warnings }
}

export function computeForegroundBounds(rgbaBuffer, width, height) {
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  let fgPixels = 0

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = rgbaBuffer[(y * width + x) * 4 + 3]
      if (alpha > 32) {
        fgPixels += 1
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      minX: Math.round(width * 0.2),
      minY: Math.round(height * 0.15),
      maxX: Math.round(width * 0.8),
      maxY: Math.round(height * 0.85),
      foregroundRatio: 0,
    }
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    foregroundRatio: fgPixels / (width * height),
  }
}

async function runExternalRemovalApi({ imageBuffer, mimeType, apiUrl, apiKey }) {
  const form = new FormData()
  form.append('image_file', new Blob([imageBuffer], { type: mimeType || 'image/png' }), 'product.png')
  const headers = {}
  if (apiKey) headers['X-Api-Key'] = apiKey

  const response = await fetch(apiUrl, { method: 'POST', headers, body: form })
  if (!response.ok) {
    throw new Error(`Dịch vụ tách nền ngoài trả về mã ${response.status}.`)
  }
  const arrayBuffer = await response.arrayBuffer()
  return Buffer.from(arrayBuffer)
}

/**
 * Remove background using configured provider per shop (local matte or external AI endpoint).
 */
export async function removeBackground({ sharpFactory, sourceBuffer, mimeType, shopConfig }) {
  const externalUrl = process.env.BG_REMOVAL_API_URL?.trim()
  const externalKey = process.env.REMOVEBG_API_KEY?.trim()

  if (shopConfig?.backgroundProvider === 'external-api' && externalUrl) {
    const cutoutBuffer = await runExternalRemovalApi({
      imageBuffer: sourceBuffer,
      mimeType,
      apiUrl: externalUrl,
      apiKey: externalKey,
    })
    const { data, info } = await sharpFactory(cutoutBuffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return {
      buffer: data,
      width: info.width,
      height: info.height,
      bounds: computeForegroundBounds(data, info.width, info.height),
      warnings: [],
    }
  }

  const { data, info } = await sharpFactory(sourceBuffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return runEdgeAwareFloodMatting(data, info.width, info.height)
}
