import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildProductCode,
  buildSkuCode,
  isValidProductCode,
  parseVariantAttributes,
  slugFromName,
} from '../src/utils/productCode.js'

test('slugFromName and productCode helpers normalize Vietnamese characters', () => {
  assert.equal(slugFromName('Đầm linen tay phồng'), 'dam-linen-tay-phong')
  assert.equal(isValidProductCode('NU-DLT-01'), true)
  assert.equal(isValidProductCode('a'), false)
  assert.equal(isValidProductCode('INVALID CODE!'), false)
})

test('buildProductCode creates sequential category-prefixed codes avoiding duplicates', () => {
  const first = buildProductCode({
    categorySlug: 'men',
    productName: 'Áo thun basic',
    existingCodes: [],
  })
  assert.equal(first, 'NAM-ATB-01')

  const second = buildProductCode({
    categorySlug: 'men',
    productName: 'Áo thun cổ tròn',
    existingCodes: ['NAM-ATB-01', 'NAM-ATC-01'],
  })
  assert.equal(second, 'NAM-ATC-02')

  const third = buildProductCode({
    categorySlug: 'women-ao-nu-ao-thun',
    productName: 'Áo thun nữ cotton',
    existingCodes: [],
  })
  assert.equal(third, 'NU-ATN-01')

  const fourth = buildProductCode({
    categorySlug: 'baby-do-so-sinh-ao-so-sinh',
    productName: 'Áo sơ sinh cotton',
    existingCodes: [],
  })
  assert.equal(fourth, 'SS-ASS-01')
})

test('buildSkuCode combines product code and normalized color/size attributes', () => {
  assert.deepEqual(parseVariantAttributes('size: M, color: trắng'), { size: 'M', color: 'trắng' })
  assert.equal(
    buildSkuCode({
      productCode: 'NAM-ATB-01',
      attributesText: 'size: M, color: trắng',
      existingSkus: [],
    }),
    'NAM-ATB-01-TRANG-M',
  )
  assert.equal(
    buildSkuCode({
      productCode: 'NAM-ATB-01',
      attributesText: 'size: M, color: trắng',
      existingSkus: ['NAM-ATB-01-TRANG-M'],
    }),
    'NAM-ATB-01-TRANG-M-2',
  )
})
