import test from 'node:test'
import assert from 'node:assert/strict'
import {
  computeRegionalLaplacianBlurScore,
  formatFileSize,
  resolveFrontendShopConfig,
  validateProductImageFile,
} from '../src/utils/imageAnalysis.js'

test('validateProductImageFile accepts valid JPG/PNG/WebP and rejects invalid type or oversized file', () => {
  assert.equal(validateProductImageFile({ name: 'shirt.jpg', type: 'image/jpeg', size: 250_000 }), '')
  assert.equal(validateProductImageFile({ name: 'dress.png', type: 'image/png', size: 120_000 }), '')
  assert.match(validateProductImageFile({ name: 'doc.pdf', type: 'application/pdf', size: 50_000 }), /JPG, PNG hoặc WebP/)
  assert.match(validateProductImageFile({ name: 'huge.png', type: 'image/png', size: 20 * 1024 * 1024 }), /vượt quá/)
})

test('computeRegionalLaplacianBlurScore distinguishes sharp edges from uniform blurry regions', () => {
  const width = 64
  const height = 64
  const sharp = new Uint8Array(width * height)
  const blurry = new Uint8Array(width * height)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      sharp[y * width + x] = (x + y) % 2 === 0 ? 220 : 40
      blurry[y * width + x] = 128 + (x % 3)
    }
  }

  const sharpResult = computeRegionalLaplacianBlurScore(sharp, width, height, {
    originalWidth: 800,
    originalHeight: 900,
  })
  const blurryResult = computeRegionalLaplacianBlurScore(blurry, width, height, {
    originalWidth: 800,
    originalHeight: 900,
  })
  const lowResResult = computeRegionalLaplacianBlurScore(sharp, width, height, {
    originalWidth: 240,
    originalHeight: 240,
  })

  assert.equal(sharpResult.isBlurry, false)
  assert.equal(blurryResult.isBlurry, true)
  assert.equal(lowResResult.lowResolution, true)
  assert.equal(lowResResult.isBlurry, true)
})

test('resolveFrontendShopConfig maps aliases and supports multi-shop customization', () => {
  assert.equal(resolveFrontendShopConfig('t-clothes').logoText, 'Tclothes')
  const custom = resolveFrontendShopConfig('partner-shop', {
    shopName: 'Partner Boutique',
    logoText: 'PartnerStudio',
    accentColor: '#111827',
  })
  assert.equal(custom.shopId, 'partner-shop')
  assert.equal(custom.shopName, 'Partner Boutique')
  assert.equal(custom.logoText, 'PartnerStudio')
  assert.equal(formatFileSize(1536), '2 KB')
})
