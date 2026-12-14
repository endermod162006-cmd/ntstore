import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { categories, productsByCategory } from '../src/data/products.js'

test('demo products have distinct photos, descriptions and stocked SKUs', () => {
  const photos = new Set()
  const skus = new Set()
  const codes = new Set()
  for (const category of categories) {
    const products = productsByCategory[category.id]
    assert.ok(products.length >= 20)
    for (const item of products) {
      assert.ok(!codes.has(item.productCode), item.id)
      codes.add(item.productCode)
      assert.ok(item.description.trim() && item.imageAlt.trim(), item.id)
      assert.ok(item.price > 0 && (!item.originalPrice || item.originalPrice > item.price), item.id)
      const image = readFileSync(new URL('../public' + item.image, import.meta.url))
      assert.equal(image.toString('ascii', 8, 12), 'WEBP')
      const hash = createHash('sha256').update(image).digest('hex')
      assert.ok(!photos.has(hash), item.id)
      photos.add(hash)
      assert.ok(item.variants.some((v) => v.id === item.variantId))
      for (const { sku, quantity } of item.variants) {
        assert.ok(!skus.has(sku), sku)
        skus.add(sku)
        assert.ok(Number.isInteger(quantity) && quantity > 0, sku)
      }
    }
  }
})
