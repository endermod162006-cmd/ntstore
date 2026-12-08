import sharp from 'sharp'
import { getShopPresetsMetadata, listRegisteredShops, resolveShopConfig } from './config/shops.js'
import { processProductImage } from './processors/imagePipeline.js'

const SUPPORTED_FORMATS = new Set(['jpeg', 'png', 'webp'])
const DEFAULT_MAX_BODY_BYTES = 16 * 1024 * 1024

class HttpError extends Error {
  constructor(status, message, code = 'BAD_REQUEST') {
    super(message)
    this.status = status
    this.code = code
  }
}

function resolveCorsOrigin(req) {
  const origin = req.headers.origin
  if (!origin) return '*'
  const configured = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  const allowList = configured.length > 0
    ? configured
    : [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:4173',
        'http://127.0.0.1:4173',
      ]
  if (allowList.includes('*') || allowList.includes(origin)) return origin
  return ''
}

function sendJson(req, res, status, payload) {
  const corsOrigin = resolveCorsOrigin(req)
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Shop-Id',
    Vary: 'Origin',
  }
  if (corsOrigin) {
    headers['Access-Control-Allow-Origin'] = corsOrigin
  }
  if (status === 204) {
    res.writeHead(204, headers)
    res.end()
    return
  }
  res.writeHead(status, headers)
  res.end(JSON.stringify(payload))
}

function readRawBody(req, maxBytes = DEFAULT_MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const contentLength = Number(req.headers['content-length'])
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      reject(new HttpError(413, 'Kích thước ảnh vượt quá giới hạn cho phép (tối đa 12 MB).', 'PAYLOAD_TOO_LARGE'))
      req.resume()
      return
    }
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > maxBytes) {
        reject(new HttpError(413, 'Kích thước ảnh vượt quá giới hạn cho phép (tối đa 12 MB).', 'PAYLOAD_TOO_LARGE'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', () => reject(new HttpError(400, 'Không thể đọc dữ liệu tải lên.', 'STREAM_ERROR')))
  })
}

function toBoolean(value, fallback = false) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true
    if (normalized === 'false' || normalized === '0' || normalized === 'no' || normalized === '') return false
  }
  return fallback
}

function parseJsonDataUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const trimmed = raw.trim()
  const match = trimmed.match(/^data:([^;]+);base64,(.+)$/i)
  if (match) {
    return { mimeType: match[1].toLowerCase(), buffer: Buffer.from(match[2], 'base64') }
  }
  return { mimeType: '', buffer: Buffer.from(trimmed, 'base64') }
}

async function parseProcessRequest(req, routeShopId) {
  const contentType = String(req.headers['content-type'] || '')
  const rawBuffer = await readRawBody(req, DEFAULT_MAX_BODY_BYTES)

  if (contentType.toLowerCase().includes('multipart/form-data')) {
    let formData
    try {
      formData = await new Response(rawBuffer, {
        headers: { 'content-type': contentType },
      }).formData()
    } catch {
      throw new HttpError(400, 'Dữ liệu multipart tải ảnh không hợp lệ.')
    }

    const fileEntry = formData.get('image')
    if (!fileEntry || typeof fileEntry === 'string' || typeof fileEntry.arrayBuffer !== 'function') {
      throw new HttpError(400, 'Vui lòng gửi tệp ảnh trong trường "image".')
    }

    const fileBuffer = Buffer.from(await fileEntry.arrayBuffer())
    let parsedOptions = {}
    const optionsRaw = formData.get('options')
    if (typeof optionsRaw === 'string' && optionsRaw.trim()) {
      try {
        parsedOptions = JSON.parse(optionsRaw)
      } catch {
        throw new HttpError(400, 'Trường options không đúng định dạng JSON.')
      }
    }

    const shopId = routeShopId || formData.get('shopId') || req.headers['x-shop-id'] || 'tclothes'
    const shopOverrides = {
      shopName: formData.get('shopName') || undefined,
      logoText: formData.get('logoText') || undefined,
      accentColor: formData.get('accentColor') || undefined,
    }

    return {
      buffer: fileBuffer,
      mimeType: fileEntry.type || 'image/png',
      fileName: fileEntry.name || 'product-image',
      shopId: String(shopId),
      shopOverrides,
      options: {
        sharpen: formData.has('sharpen') ? toBoolean(formData.get('sharpen')) : Boolean(parsedOptions.sharpen),
        removeBackground: formData.has('removeBackground')
          ? toBoolean(formData.get('removeBackground'))
          : Boolean(parsedOptions.removeBackground),
        replaceBackground: formData.has('replaceBackground')
          ? toBoolean(formData.get('replaceBackground'))
          : Boolean(parsedOptions.replaceBackground),
        backgroundStyle: String(formData.get('backgroundStyle') || parsedOptions.backgroundStyle || 'white'),
        addLogo: formData.has('addLogo') ? toBoolean(formData.get('addLogo')) : Boolean(parsedOptions.addLogo),
        logoPosition: String(formData.get('logoPosition') || parsedOptions.logoPosition || 'bottom-right'),
      },
    }
  }

  if (contentType.toLowerCase().includes('application/json')) {
    let payload
    try {
      payload = JSON.parse(rawBuffer.toString('utf8'))
    } catch {
      throw new HttpError(400, 'Body JSON không hợp lệ.')
    }
    const decoded = parseJsonDataUrl(payload?.imageBase64 || payload?.imageDataUrl)
    if (!decoded || decoded.buffer.length === 0) {
      throw new HttpError(400, 'Vui lòng cung cấp dữ liệu ảnh hợp lệ (imageBase64).')
    }
    const shopId = routeShopId || payload?.shopId || req.headers['x-shop-id'] || 'tclothes'
    return {
      buffer: decoded.buffer,
      mimeType: payload?.mimeType || decoded.mimeType || 'image/png',
      fileName: payload?.fileName || 'product-image',
      shopId: String(shopId),
      shopOverrides: payload?.shopOverrides || {},
      options: payload?.options || {},
    }
  }

  throw new HttpError(415, 'API chỉ hỗ trợ multipart/form-data hoặc application/json.', 'UNSUPPORTED_MEDIA_TYPE')
}

async function validateImageBuffer(buffer, shopConfig) {
  if (!buffer || buffer.length === 0) {
    throw new HttpError(400, 'Tệp ảnh trống, không thể xử lý.')
  }
  if (buffer.length > shopConfig.maxUploadBytes) {
    throw new HttpError(413, 'Kích thước ảnh vượt quá giới hạn cho phép của cửa hàng.', 'PAYLOAD_TOO_LARGE')
  }
  let metadata
  try {
    metadata = await sharp(buffer).metadata()
  } catch {
    throw new HttpError(415, 'Tệp tải lên không phải ảnh hợp lệ (hỗ trợ JPG, PNG, WebP).', 'INVALID_IMAGE')
  }
  if (!metadata.format || !SUPPORTED_FORMATS.has(metadata.format) || !metadata.width || !metadata.height) {
    throw new HttpError(415, 'Chỉ hỗ trợ định dạng ảnh JPG, PNG hoặc WebP.', 'UNSUPPORTED_IMAGE_FORMAT')
  }
  return metadata
}

/**
 * Create the Node HTTP request handler (decoupled from listen() for easy testing or serverless hosting).
 */
export function createImageApiHandler() {
  return async function handleRequest(req, res) {
    const corsOrigin = resolveCorsOrigin(req)
    if (req.headers.origin && !corsOrigin) {
      sendJson(req, res, 403, { ok: false, error: 'Origin không được phép gọi API xử lý ảnh.' })
      return
    }

    if (req.method === 'OPTIONS') {
      sendJson(req, res, 204, {})
      return
    }

    const requestUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
    const pathname = requestUrl.pathname.replace(/\/+$/, '') || '/'

    try {
      if (req.method === 'GET' && (pathname === '/api/health' || pathname === '/health')) {
        sendJson(req, res, 200, {
          ok: true,
          service: 't-clothes-image-api',
          shops: listRegisteredShops(),
        })
        return
      }

      const presetShopMatch = pathname.match(/^\/api\/shops\/([^/]+)\/image-presets$/)
      if (req.method === 'GET' && (pathname === '/api/image-processing/presets' || presetShopMatch)) {
        const shopId = presetShopMatch?.[1] || requestUrl.searchParams.get('shopId') || 'tclothes'
        const overrides = {
          shopName: requestUrl.searchParams.get('shopName') || undefined,
          logoText: requestUrl.searchParams.get('logoText') || undefined,
          accentColor: requestUrl.searchParams.get('accentColor') || undefined,
        }
        sendJson(req, res, 200, {
          ok: true,
          ...getShopPresetsMetadata(decodeURIComponent(shopId), overrides),
        })
        return
      }

      const processShopMatch = pathname.match(/^\/api\/(?:v1\/)?shops\/([^/]+)\/images\/process$/)
      if (req.method === 'POST' && (pathname === '/api/images/process' || processShopMatch)) {
        const routeShopId = processShopMatch?.[1] ? decodeURIComponent(processShopMatch[1]) : null
        const parsed = await parseProcessRequest(req, routeShopId)
        const shopConfig = resolveShopConfig(parsed.shopId, parsed.shopOverrides)
        await validateImageBuffer(parsed.buffer, shopConfig)

        const result = await processProductImage({
          buffer: parsed.buffer,
          mimeType: parsed.mimeType,
          shopId: parsed.shopId,
          shopOverrides: parsed.shopOverrides,
          options: parsed.options,
        })

        sendJson(req, res, 200, {
          ok: true,
          imageDataUrl: result.dataUrl,
          mimeType: result.mimeType,
          width: result.width,
          height: result.height,
          originalWidth: result.originalWidth,
          originalHeight: result.originalHeight,
          appliedSteps: result.appliedSteps,
          warnings: result.warnings,
          blurAnalysis: result.blurAnalysis,
          backgroundPreset: result.backgroundPreset,
          logoPosition: result.logoPosition,
          shop: result.shop,
          processingMs: result.processingMs,
        })
        return
      }

      sendJson(req, res, 404, { ok: false, error: 'Không tìm thấy endpoint xử lý ảnh.' })
    } catch (error) {
      if (error instanceof HttpError) {
        sendJson(req, res, error.status, { ok: false, code: error.code, error: error.message })
        return
      }
      sendJson(req, res, 500, {
        ok: false,
        code: 'IMAGE_PROCESS_FAILED',
        error: 'Hệ thống chưa xử lý được ảnh lúc này. Vui lòng thử lại hoặc dùng ảnh gốc.',
      })
    }
  }
}
