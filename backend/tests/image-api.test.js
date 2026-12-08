import http from 'node:http'
import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { createImageApiHandler } from '../src/app.js'
import { getShopPresetsMetadata, registerShopConfig } from '../src/config/shops.js'
import { processProductImage } from '../src/processors/imagePipeline.js'

/**
 * Generate a sharp synthetic t-shirt product image (dark emerald garment centered on light backdrop).
 */
async function createSyntheticGarmentPng({ width = 480, height = 540, blurSigma = 0 } = {}) {
  const svg = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect width="${width}" height="${height}" fill="#DDE6E1" />
      <path d="M135,120 L185,95 Q240,122 295,95 L345,120 L398,195 L348,235 L324,196 L324,445 L156,445 L156,196 L132,235 L82,195 Z" fill="#16352C" />
      <rect x="200" y="190" width="80" height="8" rx="4" fill="#FFFFFF" />
      <rect x="190" y="215" width="100" height="6" rx="3" fill="#0F9D7A" />
      <circle cx="240" cy="145" r="7" fill="#FFFFFF" />
    </svg>
  `.trim())

  let pipeline = sharp(svg).png()
  if (blurSigma > 0) {
    pipeline = pipeline.blur(blurSigma)
  }
  return pipeline.toBuffer()
}

test('sharp garment image vs heavily blurred image triggers blur warning accurately', async () => {
  const sharpBuffer = await createSyntheticGarmentPng({ width: 520, height: 580, blurSigma: 0 })
  const blurryBuffer = await createSyntheticGarmentPng({ width: 520, height: 580, blurSigma: 9 })

  const sharpResult = await processProductImage({
    buffer: sharpBuffer,
    options: { sharpen: true, removeBackground: true, replaceBackground: true, backgroundStyle: 'beige' },
  })
  assert.equal(sharpResult.blurAnalysis.isBlurry, false)
  assert.equal(sharpResult.warnings.length, 0)
  assert.deepEqual(sharpResult.appliedSteps, ['sharpen', 'remove-background', 'background:beige'])

  const blurryResult = await processProductImage({
    buffer: blurryBuffer,
    options: { sharpen: true, addLogo: true, logoPosition: 'top-left' },
  })
  assert.equal(blurryResult.blurAnalysis.isBlurry, true)
  assert.ok(blurryResult.warnings.some((message) => message.includes('không chính xác hoàn toàn')))
})

test('background removal makes perimeter pixels transparent while preserving interior shirt details', async () => {
  const buffer = await createSyntheticGarmentPng({ width: 480, height: 540 })
  const result = await processProductImage({
    buffer,
    options: { removeBackground: true, replaceBackground: false },
  })

  const { data, info } = await sharp(result.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const topLeftAlpha = data[3]
  const centerIdx = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 4
  const centerAlpha = data[centerIdx + 3]

  assert.equal(topLeftAlpha, 0, 'outer background corner should become transparent')
  assert.equal(centerAlpha, 255, 'interior garment pixels should stay opaque')
})

test('new background presets composite solid and studio backdrops onto product output', async () => {
  const buffer = await createSyntheticGarmentPng({ width: 480, height: 540 })
  const beigeResult = await processProductImage({
    buffer,
    options: {
      removeBackground: true,
      replaceBackground: true,
      backgroundStyle: 'beige',
      addLogo: true,
      logoPosition: 'bottom-right',
    },
  })

  const { data } = await sharp(beigeResult.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  assert.equal(data[3], 255)
  // Corner should reflect warm beige tint (#F4EDE2 -> R~244, G~237, B~226)
  assert.ok(data[0] > 235 && data[1] > 225 && data[2] > 215 && data[0] >= data[2])
  assert.ok(beigeResult.appliedSteps.includes('background:beige'))
  assert.ok(beigeResult.appliedSteps.includes('logo:bottom-right'))
})

test('multi-shop registry resolves registered shops and accepts runtime shop registration', () => {
  registerShopConfig({
    shopId: 'atelier-99',
    shopName: 'Atelier 99',
    logoText: 'Atelier99',
    accentColor: '#7C3AED',
    allowedBackgroundPresets: ['white', 'minimal-studio'],
  })

  const meta = getShopPresetsMetadata('atelier-99')
  assert.equal(meta.shop.logoText, 'Atelier99')
  assert.deepEqual(meta.backgroundPresets.map((item) => item.id), ['white', 'minimal-studio'])
})

test('HTTP API processes multipart upload and rejects unsupported uploads cleanly', async () => {
  const server = http.createServer(createImageApiHandler())
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  const baseUrl = `http://127.0.0.1:${address.port}`

  try {
    const presetsResponse = await fetch(`${baseUrl}/api/shops/tclothes/image-presets`)
    assert.equal(presetsResponse.status, 200)
    const presetsJson = await presetsResponse.json()
    assert.equal(presetsJson.ok, true)
    assert.equal(presetsJson.shop.logoText, 'Tclothes')
    assert.equal(presetsJson.backgroundPresets.length, 4)

    const samplePng = await createSyntheticGarmentPng({ width: 480, height: 540 })
    const form = new FormData()
    form.append('image', new Blob([samplePng], { type: 'image/png' }), 'ao-polo.png')
    form.append('shopId', 'tclothes')
    form.append('sharpen', 'true')
    form.append('removeBackground', 'true')
    form.append('replaceBackground', 'true')
    form.append('backgroundStyle', 'minimal-studio')
    form.append('addLogo', 'true')
    form.append('logoPosition', 'top-right')

    const processResponse = await fetch(`${baseUrl}/api/images/process`, {
      method: 'POST',
      body: form,
    })
    assert.equal(processResponse.status, 200)
    const processJson = await processResponse.json()
    assert.equal(processJson.ok, true)
    assert.ok(processJson.imageDataUrl.startsWith('data:image/png;base64,'))
    assert.equal(processJson.backgroundPreset, 'minimal-studio')
    assert.equal(processJson.logoPosition, 'top-right')
    assert.equal(processJson.shop.logoText, 'Tclothes')

    const invalidForm = new FormData()
    invalidForm.append('image', new Blob(['not-an-image'], { type: 'text/plain' }), 'bad.txt')
    const invalidResponse = await fetch(`${baseUrl}/api/images/process`, {
      method: 'POST',
      body: invalidForm,
    })
    assert.equal(invalidResponse.status, 415)
    const invalidJson = await invalidResponse.json()
    assert.equal(invalidJson.ok, false)
    assert.ok(invalidJson.error)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
